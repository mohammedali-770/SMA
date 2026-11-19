# X01 access control, part "tables"

- Check: X01 (PLAN.md §6), part "tables", plus PLAN.md §7.1 step 7.
- Pinned commit: `fe53628`. Working copy:
  `docs/readiness/20261119-full-audit-plan/` only; no product file changed.
- Date: 2026-11-19. Everything below was executed on local clones of
  `sma_chain_template`; nothing live was read or written.

## Method

1. Clones. `createdb -h /var/run/postgresql -T sma_chain_template x01t_1`
   (catalog reads and boundary attempts) and `x01t_2` (an untouched clone, for
   the schema dump). Both were dropped at the end.
2. Production-faithful helpers on `x01t_1`. The template is the chain **plus**
   `.github/sql-ci/harness.sql`, which replaces `auth.uid()` (adds a
   `test.auth_uid` override), `public.current_app_role()` (adds `test.is_admin` /
   `test.is_staff` overrides) and `public.jwt_has_aal2()` (`select true;`,
   harness.sql:61-67). A boundary test on the raw template therefore cannot see
   the AAL2 gate (F-SQH-01-006). On `x01t_1` the three bodies were put back as
   the migrations define them: `auth.uid()` as in bootstrap.sql (claim only),
   `current_app_role()` as `20260707120100_profiles.sql:27-32`
   (`select role from public.profiles where id = auth.uid()`), and
   `jwt_has_aal2()` as `20260810142000_staff_mfa_aal2.sql:23-30`
   (`aal_claim_satisfies_staff_mfa(auth.jwt() ->> 'aal')`). `CREATE OR REPLACE`
   keeps each function's ACL, so grants are unchanged.
3. Catalog reads. Table privileges by `has_table_privilege(role, oid, priv)` for
   all seven privileges (includes PUBLIC grants); column-only grants from
   `information_schema.column_privileges` minus `role_table_grants`; RLS from
   `pg_class.relrowsecurity` / `relforcerowsecurity`; policies from
   `pg_policies`; sequences by `has_sequence_privilege`; default privileges from
   `pg_default_acl`.
4. Impersonation. Each attempt ran in its own transaction, rolled back:
   `select set_config('request.jwt.claims', '{"sub":"<uuid>","role":"authenticated","aal":"aal1|aal2"}', true); set local role authenticated;`
   (`{"role":"anon"}` and `set local role anon` for anon). This is the claim
   shape the bootstrap `auth.jwt()` / `auth.uid()` read (bootstrap.sql:167-190).
5. Fixture (superuser, `x01t_1` only): six `auth.users` rows, whose profiles the
   `on_auth_user_created` trigger made, then roles set to customer A, customer
   B, admin, accountant, branch_staff (assigned to branch 1) and call_center; one
   address, order, order item, loyalty row, push device, checkout session and
   payment record per customer; an account-deletion request for customer B;
   one WhatsApp log row and one notification row; two delivery areas, two
   reference entries and three ops change events across the two seed branches;
   one object in each storage bucket. Invented phone values of the `+1000…`
   shape were used and are not reproduced here.
6. Outcomes are read back as values (row counts or the error text), never as
   notices. Every attempt's output is quoted in "Boundary attempts".

## Harness fidelity limits (stated, not findings)

- `auth`, `storage`, `vault`, `cron` and `net` hold the bootstrap.sql stubs,
  not Supabase's objects. The harness grants `authenticated` SELECT, INSERT,
  UPDATE and DELETE on `auth.users` (bootstrap.sql:197) and gives `anon` nothing
  on `storage.objects` (bootstrap.sql:441-443); on Supabase the reverse shapes
  are the norm. A search for any `public` function body that reads `auth.users`
  found exactly two, both `SECURITY DEFINER` (`admin_set_comp_member`,
  `anonymize_account_data`), so the `auth.users` grant hides no invoker-rights
  defect in `public`. The Supabase-side grants and RLS on `storage.buckets` /
  `storage.objects` are **unknown** from here; they need the §7.2 read.
- `pg_default_acl` on the clone (from root, schema public): tables
  `arwdDxt` to anon, authenticated, service_role; functions `X`; sequences
  `rwU`. This models Production as bootstrap.sql:47-118 records it.
- Which schemas PostgREST exposes is dashboard state for the hosted project.
  `supabase/config.toml` has no `[api]` section, so the CLI default (`public`,
  `graphql_public`) applies locally; the hosted value is **unknown**.

## Enumeration summary

- `public`: 67 base tables and 1 view (`lazywait_sync_cron_health`), no
  materialized views, no foreign or partitioned tables. **RLS is enabled on all
  67 tables and forced on none** (`relforcerowsecurity` false everywhere), so the
  table owner, and every `SECURITY DEFINER` function it owns, bypasses RLS by
  design. The view has no `security_invoker` option; only `service_role` holds
  privileges on it.
- Non-`public` relations the app relies on: `auth.users`, `storage.buckets`,
  `storage.objects`, `vault.secrets`, `vault.decrypted_secrets`, `cron.job`,
  `cron.job_run_details`, `net.http_request_queue` (all harness stubs; see
  above).
- 94 policies (86 on `public`, 8 on `storage.objects`), all PERMISSIVE, none
  TO PUBLIC. No anon-applicable policy calls a function (anon policy quals are
  `true`, `is_active`, or the date windows on `campaigns` and
  `homepage_banners`), so the F-DBM-17-007 shape (an anon policy calling a
  function anon cannot execute) is absent today. Every helper an
  authenticated policy calls is executable by `authenticated`: `is_staff`,
  `is_admin`, `is_call_center`, `is_branch_operator`, `caller_can_read_order`,
  `auth.uid`, `storage.allow_any_operation` (checked with
  `has_function_privilege`). `current_app_role`, `jwt_has_aal2` and
  `has_active_account_deletion` are executable by neither client role.
- 17 `public` tables have RLS on and **zero** policies, and on every one of them
  anon and authenticated hold no privilege at all (closed to clients):
  `admin_push_outbox`, `admin_push_subscriptions`, `branch_availability_runs`,
  `integration_settings`, `lazywait_sync_requests`, the six `operations_*`
  tables (including `operations_digest_runs`), the four `order_integrity_*` tables, `otp_challenges`,
  `otp_send_reservations`. `integration_settings.secret_config` is therefore
  unreachable by a client role directly (attempt 31 below).
- No client role holds TRUNCATE, REFERENCES or TRIGGER on any `public` table.
- Column-only grants exist on three tables (next section). `orders` has **no**
  table-level grant to `authenticated`; 27 of its columns are granted.
- All 17 `public` sequences grant `USAGE, SELECT, UPDATE` to anon and
  authenticated (D-tables-2).
- Staff roles the schema defines: `user_role` enum
  `{customer,admin,accountant,branch_staff,call_center}`. Predicates:
  `is_admin()` = admin and AAL2; `is_staff()` = admin or accountant, and AAL2;
  `is_call_center()` = call_center, **no AAL2**; `is_branch_operator(b)` =
  branch_staff assigned to `b`, **no AAL2**; `is_ops_operator(b)` = any of the
  three. Branch staff and call centre therefore read their tables at AAL1 (see
  F-DBM-13-004, F-DBM-14-008).
- Realtime publication `supabase_realtime` holds `public.order_change_events`
  (SELECT `is_staff()`) and `public.ops_change_events` (SELECT ops-scoped). Both
  are RLS-filtered.
- Storage buckets: `banner-images` and `product-images`, both `public = true`,
  5 MiB limit, `image/jpeg, image/png, image/webp`. Public buckets serve reads by
  URL without a SELECT policy; neither bucket has a general SELECT policy, so no
  client can list objects.

## Table and view matrix

Privilege letters, in order: S select, I insert, U update, D delete, T truncate, R references, G trigger; `-` = not held (from `has_table_privilege`, which includes PUBLIC grants). Column-only grants (which is why `orders` and `comp_members` show `-------` for authenticated) are in "Column-only grants" below. Kind: r table, v view.

| Relation | Kind | RLS | anon | authenticated | service_role | Policies |
| --- | --- | --- | --- | --- | --- | --- |
| `auth.users` | r | off | `-------` | `SIUD---` | `SIUD---` | none |
| `cron.job` | r | off | `-------` | `-------` | `S------` | none |
| `cron.job_run_details` | r | off | `-------` | `-------` | `S------` | none |
| `net.http_request_queue` | r | off | `-------` | `-------` | `-------` | none |
| `public.account_deletion_requests` | r | on | `-------` | `S------` | `SIUDTRG` | `account_deletion_requests_select_own`, `account_deletion_requests_staff_read` |
| `public.account_deletion_resolution_audit` | r | on | `-------` | `S------` | `SIUDTRG` | `account_deletion_resolution_audit_admin_read` |
| `public.addresses` | r | on | `-------` | `SIUD---` | `SIUDTRG` | `addresses_own_all`, `addresses_staff_read` |
| `public.admin_action_audit` | r | on | `-------` | `S------` | `SIUDTRG` | `admin_action_audit_admin_read` |
| `public.admin_push_outbox` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.admin_push_subscriptions` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.app_settings` | r | on | `S------` | `S-U----` | `SIUDTRG` | `app_settings_admin_update`, `app_settings_select_public` |
| `public.branch_availability_events` | r | on | `-------` | `S------` | `SIUDTRG` | `bae_select_ops` |
| `public.branch_availability_runs` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.branch_delivery_areas` | r | on | `-------` | `S------` | `SIUDTRG` | `bda_select_ops` |
| `public.branch_delivery_events` | r | on | `-------` | `S------` | `SIUDTRG` | `bde_select_ops` |
| `public.branch_delivery_requests` | r | on | `-------` | `S------` | `SIUDTRG` | `bdr_select_ops` |
| `public.branch_delivery_zones` | r | on | `S------` | `S------` | `SIUDTRG` | `bdz_select_active_public`, `bdz_select_inactive_staff` |
| `public.branch_modifier_availability` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `bma_admin_write`, `bma_select_public` |
| `public.branch_product_availability` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `bpa_select_public`, `branch_product_availability_admin_write` |
| `public.branch_reference_entries` | r | on | `-------` | `S------` | `SIUDTRG` | `bre_select_ops` |
| `public.branch_reference_reveals` | r | on | `-------` | `S------` | `SIUDTRG` | `brr_select_admin` |
| `public.branch_variant_availability` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `bva_admin_write`, `bva_select_public` |
| `public.branch_working_hours` | r | on | `S------` | `S------` | `SIUDTRG` | `bwh_select_public` |
| `public.branches` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `branches_admin_write`, `branches_select_active_public`, `branches_select_inactive_staff` |
| `public.campaign_redemptions` | r | on | `-------` | `S------` | `SIUDTRG` | `campaign_redemptions_select_own_or_staff` |
| `public.campaigns` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `campaigns_admin_delete`, `campaigns_admin_insert`, `campaigns_admin_update`, `campaigns_select_public`, `campaigns_select_staff` |
| `public.categories` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `categories_admin_write`, `categories_select_active_public`, `categories_select_inactive_staff` |
| `public.checkout_sessions` | r | on | `-------` | `S------` | `SIUDTRG` | `checkout_sessions_select_own` |
| `public.comp_member_audit` | r | on | `-------` | `S------` | `SIUDTRG` | `comp_member_audit_admin_read` |
| `public.comp_members` | r | on | `-------` | `-------` | `SIUDTRG` | `comp_members_read_own` |
| `public.coupons` | r | on | `-------` | `SIUD---` | `SIUDTRG` | `coupons_admin_all` |
| `public.homepage_banners` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `homepage_banners_admin_delete`, `homepage_banners_admin_insert`, `homepage_banners_admin_update`, `homepage_banners_select_public`, `homepage_banners_select_staff` |
| `public.integration_settings` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.integration_sync_logs` | r | on | `-------` | `S------` | `SIUDTRG` | `integration_sync_logs_staff_read` |
| `public.lazywait_catalog_items` | r | on | `-------` | `S------` | `SIUDTRG` | `lazywait_catalog_items_staff_read` |
| `public.lazywait_catalog_pulls` | r | on | `-------` | `S------` | `SIUDTRG` | `lazywait_catalog_pulls_staff_read` |
| `public.lazywait_sync_cron_health` | v | off | `-------` | `-------` | `SIUDTRG` | none |
| `public.lazywait_sync_requests` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.legal_documents` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `legal_documents_admin_delete`, `legal_documents_admin_insert`, `legal_documents_admin_update`, `legal_documents_select_public`, `legal_documents_select_staff` |
| `public.loyalty_multipliers` | r | on | `-------` | `SIUD---` | `SIUDTRG` | `loyalty_multipliers_admin_delete`, `loyalty_multipliers_admin_insert`, `loyalty_multipliers_admin_update`, `loyalty_multipliers_select_staff` |
| `public.loyalty_transactions` | r | on | `-------` | `S------` | `SIUDTRG` | `loyalty_tx_select_own_or_staff` |
| `public.modifier_groups` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `modifier_groups_admin_write`, `modifier_groups_select_public` |
| `public.modifiers` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `modifiers_admin_write`, `modifiers_select_active_public`, `modifiers_select_inactive_staff` |
| `public.notification_log` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `notification_log_admin_select` |
| `public.operations_alert_events` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.operations_alert_outbox` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.operations_alert_runs` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.operations_alert_settings` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.operations_alert_state` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.operations_digest_runs` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.ops_change_events` | r | on | `-------` | `S------` | `SIUDTRG` | `oce_select_ops` |
| `public.order_change_events` | r | on | `-------` | `S------` | `SIUDTRG` | `order_change_events_staff_read` |
| `public.order_integrity_alert_outbox` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.order_integrity_config` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.order_integrity_incidents` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.order_integrity_runs` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.order_item_modifiers` | r | on | `-------` | `S------` | `SIUDTRG` | `order_item_modifiers_select` |
| `public.order_items` | r | on | `-------` | `S------` | `SIUDTRG` | `order_items_select` |
| `public.order_refunds` | r | on | `-------` | `S------` | `SIUDTRG` | `order_refunds_staff_read` |
| `public.order_status_audit` | r | on | `-------` | `S------` | `SIUDTRG` | `order_status_audit_staff_read` |
| `public.orders` | r | on | `-------` | `-------` | `SIUDTRG` | `orders_admin_update`, `orders_select_own_or_staff` |
| `public.otp_challenges` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.otp_send_reservations` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.payment_records` | r | on | `-------` | `S------` | `SIUDTRG` | `payment_records_staff_read` |
| `public.product_modifier_groups` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `pmg_select_public`, `product_modifier_groups_admin_write` |
| `public.product_variants` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `product_variants_admin_write`, `product_variants_select_active_public`, `product_variants_select_inactive_staff` |
| `public.products` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `products_admin_write`, `products_select_active_public`, `products_select_inactive_staff` |
| `public.profiles` | r | on | `-------` | `S------` | `SIUDTRG` | `profiles_select_own_or_staff`, `profiles_update_own_or_admin` |
| `public.push_devices` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `push_devices_select_own` |
| `public.role_change_audit` | r | on | `-------` | `S------` | `SIUDTRG` | `role_change_audit_admin_read` |
| `public.staff_branch_assignments` | r | on | `-------` | `S------` | `SIUDTRG` | `sba_select_own_or_admin` |
| `public.whatsapp_message_logs` | r | on | `-------` | `S------` | `SIUDTRG` | `whatsapp_message_logs_staff_read` |
| `storage.buckets` | r | off | `S------` | `S------` | `S------` | none |
| `storage.objects` | r | on | `-------` | `SIUD---` | `SIUD---` | `banner_images_admin_delete`, `banner_images_admin_delete_select`, `banner_images_admin_insert`, `banner_images_admin_update`, `product_images_admin_delete`, `product_images_admin_delete_select`, `product_images_admin_insert`, `product_images_admin_update` |
| `vault.decrypted_secrets` | v | off | `-------` | `-------` | `-------` | none |
| `vault.secrets` | r | off | `-------` | `-------` | `-------` | none |

## Every policy

All 94 policies are PERMISSIVE; none is RESTRICTIVE. None targets PUBLIC.

| Relation | Policy | Command | Roles | USING | WITH CHECK |
| --- | --- | --- | --- | --- | --- |
| `public.account_deletion_requests` | `account_deletion_requests_select_own` | SELECT | authenticated | `(user_id = ( SELECT auth.uid() AS uid))` | — |
| `public.account_deletion_requests` | `account_deletion_requests_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.account_deletion_resolution_audit` | `account_deletion_resolution_audit_admin_read` | SELECT | authenticated | `is_admin()` | — |
| `public.addresses` | `addresses_own_all` | ALL | authenticated | `(customer_id = ( SELECT auth.uid() AS uid))` | `(customer_id = ( SELECT auth.uid() AS uid))` |
| `public.addresses` | `addresses_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.admin_action_audit` | `admin_action_audit_admin_read` | SELECT | authenticated | `( SELECT is_admin() AS is_admin)` | — |
| `public.app_settings` | `app_settings_admin_update` | UPDATE | authenticated | `is_admin()` | `is_admin()` |
| `public.app_settings` | `app_settings_select_public` | SELECT | anon,authenticated | `true` | — |
| `public.branch_availability_events` | `bae_select_ops` | SELECT | authenticated | `(is_staff() OR is_call_center() OR is_branch_operator(branch_id))` | — |
| `public.branch_delivery_areas` | `bda_select_ops` | SELECT | authenticated | `(is_staff() OR is_call_center() OR is_branch_operator(branch_id))` | — |
| `public.branch_delivery_events` | `bde_select_ops` | SELECT | authenticated | `(is_staff() OR is_call_center() OR is_branch_operator(branch_id))` | — |
| `public.branch_delivery_requests` | `bdr_select_ops` | SELECT | authenticated | `(is_staff() OR is_call_center() OR is_branch_operator(branch_id))` | — |
| `public.branch_delivery_zones` | `bdz_select_active_public` | SELECT | anon,authenticated | `is_active` | — |
| `public.branch_delivery_zones` | `bdz_select_inactive_staff` | SELECT | authenticated | `((NOT is_active) AND is_staff())` | — |
| `public.branch_modifier_availability` | `bma_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.branch_modifier_availability` | `bma_select_public` | SELECT | anon,authenticated | `true` | — |
| `public.branch_product_availability` | `bpa_select_public` | SELECT | anon,authenticated | `true` | — |
| `public.branch_product_availability` | `branch_product_availability_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.branch_reference_entries` | `bre_select_ops` | SELECT | authenticated | `(is_staff() OR is_call_center() OR is_branch_operator(branch_id))` | — |
| `public.branch_reference_reveals` | `brr_select_admin` | SELECT | authenticated | `is_admin()` | — |
| `public.branch_variant_availability` | `bva_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.branch_variant_availability` | `bva_select_public` | SELECT | anon,authenticated | `true` | — |
| `public.branch_working_hours` | `bwh_select_public` | SELECT | anon,authenticated | `true` | — |
| `public.branches` | `branches_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.branches` | `branches_select_active_public` | SELECT | anon,authenticated | `is_active` | — |
| `public.branches` | `branches_select_inactive_staff` | SELECT | authenticated | `((NOT is_active) AND is_staff())` | — |
| `public.campaign_redemptions` | `campaign_redemptions_select_own_or_staff` | SELECT | authenticated | `((user_id = ( SELECT auth.uid() AS uid)) OR is_staff())` | — |
| `public.campaigns` | `campaigns_admin_delete` | DELETE | authenticated | `is_admin()` | — |
| `public.campaigns` | `campaigns_admin_insert` | INSERT | authenticated | — | `is_admin()` |
| `public.campaigns` | `campaigns_admin_update` | UPDATE | authenticated | `is_admin()` | `is_admin()` |
| `public.campaigns` | `campaigns_select_public` | SELECT | anon,authenticated | `(is_active AND (code IS NULL) AND ((starts_at IS NULL) OR (starts_at <= now())) AND ((ends_at IS NULL) OR (ends_at >= now())))` | — |
| `public.campaigns` | `campaigns_select_staff` | SELECT | authenticated | `is_staff()` | — |
| `public.categories` | `categories_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.categories` | `categories_select_active_public` | SELECT | anon,authenticated | `is_active` | — |
| `public.categories` | `categories_select_inactive_staff` | SELECT | authenticated | `((NOT is_active) AND is_staff())` | — |
| `public.checkout_sessions` | `checkout_sessions_select_own` | SELECT | authenticated | `((customer_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff() AS is_staff))` | — |
| `public.comp_member_audit` | `comp_member_audit_admin_read` | SELECT | authenticated | `is_admin()` | — |
| `public.comp_members` | `comp_members_read_own` | SELECT | authenticated | `((profile_id = ( SELECT auth.uid() AS uid)) OR is_admin())` | — |
| `public.coupons` | `coupons_admin_all` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.homepage_banners` | `homepage_banners_admin_delete` | DELETE | authenticated | `is_admin()` | — |
| `public.homepage_banners` | `homepage_banners_admin_insert` | INSERT | authenticated | — | `is_admin()` |
| `public.homepage_banners` | `homepage_banners_admin_update` | UPDATE | authenticated | `is_admin()` | `is_admin()` |
| `public.homepage_banners` | `homepage_banners_select_public` | SELECT | anon,authenticated | `(is_active AND ((starts_at IS NULL) OR (starts_at <= now())) AND ((ends_at IS NULL) OR (ends_at >= now())))` | — |
| `public.homepage_banners` | `homepage_banners_select_staff` | SELECT | authenticated | `is_staff()` | — |
| `public.integration_sync_logs` | `integration_sync_logs_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.lazywait_catalog_items` | `lazywait_catalog_items_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.lazywait_catalog_pulls` | `lazywait_catalog_pulls_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.legal_documents` | `legal_documents_admin_delete` | DELETE | authenticated | `is_admin()` | — |
| `public.legal_documents` | `legal_documents_admin_insert` | INSERT | authenticated | — | `is_admin()` |
| `public.legal_documents` | `legal_documents_admin_update` | UPDATE | authenticated | `is_admin()` | `is_admin()` |
| `public.legal_documents` | `legal_documents_select_public` | SELECT | anon,authenticated | `is_active` | — |
| `public.legal_documents` | `legal_documents_select_staff` | SELECT | authenticated | `is_staff()` | — |
| `public.loyalty_multipliers` | `loyalty_multipliers_admin_delete` | DELETE | authenticated | `is_admin()` | — |
| `public.loyalty_multipliers` | `loyalty_multipliers_admin_insert` | INSERT | authenticated | — | `is_admin()` |
| `public.loyalty_multipliers` | `loyalty_multipliers_admin_update` | UPDATE | authenticated | `is_admin()` | `is_admin()` |
| `public.loyalty_multipliers` | `loyalty_multipliers_select_staff` | SELECT | authenticated | `is_staff()` | — |
| `public.loyalty_transactions` | `loyalty_tx_select_own_or_staff` | SELECT | authenticated | `((profile_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff() AS is_staff))` | — |
| `public.modifier_groups` | `modifier_groups_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.modifier_groups` | `modifier_groups_select_public` | SELECT | anon,authenticated | `true` | — |
| `public.modifiers` | `modifiers_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.modifiers` | `modifiers_select_active_public` | SELECT | anon,authenticated | `is_active` | — |
| `public.modifiers` | `modifiers_select_inactive_staff` | SELECT | authenticated | `((NOT is_active) AND is_staff())` | — |
| `public.notification_log` | `notification_log_admin_select` | SELECT | authenticated | `is_admin()` | — |
| `public.ops_change_events` | `oce_select_ops` | SELECT | authenticated | `(is_staff() OR is_call_center() OR ((branch_id IS NOT NULL) AND is_branch_operator(branch_id)))` | — |
| `public.order_change_events` | `order_change_events_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.order_item_modifiers` | `order_item_modifiers_select` | SELECT | authenticated | `(EXISTS ( SELECT 1 FROM order_items oi WHERE ((oi.id = order_item_modifiers.order_item_id) AND caller_can_read_order(oi.order_id))))` | — |
| `public.order_items` | `order_items_select` | SELECT | authenticated | `caller_can_read_order(order_id)` | — |
| `public.order_refunds` | `order_refunds_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.order_status_audit` | `order_status_audit_staff_read` | SELECT | authenticated | `( SELECT is_staff() AS is_staff)` | — |
| `public.orders` | `orders_admin_update` | UPDATE | authenticated | `is_admin()` | `is_admin()` |
| `public.orders` | `orders_select_own_or_staff` | SELECT | authenticated | `((customer_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff() AS is_staff))` | — |
| `public.payment_records` | `payment_records_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.product_modifier_groups` | `pmg_select_public` | SELECT | anon,authenticated | `true` | — |
| `public.product_modifier_groups` | `product_modifier_groups_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.product_variants` | `product_variants_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.product_variants` | `product_variants_select_active_public` | SELECT | anon,authenticated | `is_active` | — |
| `public.product_variants` | `product_variants_select_inactive_staff` | SELECT | authenticated | `((NOT is_active) AND is_staff())` | — |
| `public.products` | `products_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.products` | `products_select_active_public` | SELECT | anon,authenticated | `is_active` | — |
| `public.products` | `products_select_inactive_staff` | SELECT | authenticated | `((NOT is_active) AND is_staff())` | — |
| `public.profiles` | `profiles_select_own_or_staff` | SELECT | authenticated | `((id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff() AS is_staff))` | — |
| `public.profiles` | `profiles_update_own_or_admin` | UPDATE | authenticated | `((id = ( SELECT auth.uid() AS uid)) OR is_admin())` | `((id = ( SELECT auth.uid() AS uid)) OR is_admin())` |
| `public.push_devices` | `push_devices_select_own` | SELECT | authenticated | `(( SELECT auth.uid() AS uid) = customer_id)` | — |
| `public.role_change_audit` | `role_change_audit_admin_read` | SELECT | authenticated | `is_admin()` | — |
| `public.staff_branch_assignments` | `sba_select_own_or_admin` | SELECT | authenticated | `((user_id = ( SELECT auth.uid() AS uid)) OR is_admin())` | — |
| `public.whatsapp_message_logs` | `whatsapp_message_logs_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `storage.objects` | `banner_images_admin_delete` | DELETE | authenticated | `((bucket_id = 'banner-images'::text) AND is_admin())` | — |
| `storage.objects` | `banner_images_admin_delete_select` | SELECT | authenticated | `((bucket_id = 'banner-images'::text) AND is_admin() AND storage.allow_any_operation(ARRAY['object.delete'::text, 'object.delete_many'::text]))` | — |
| `storage.objects` | `banner_images_admin_insert` | INSERT | authenticated | — | `((bucket_id = 'banner-images'::text) AND is_admin())` |
| `storage.objects` | `banner_images_admin_update` | UPDATE | authenticated | `((bucket_id = 'banner-images'::text) AND is_admin())` | `((bucket_id = 'banner-images'::text) AND is_admin())` |
| `storage.objects` | `product_images_admin_delete` | DELETE | authenticated | `((bucket_id = 'product-images'::text) AND is_admin())` | — |
| `storage.objects` | `product_images_admin_delete_select` | SELECT | authenticated | `((bucket_id = 'product-images'::text) AND is_admin() AND storage.allow_any_operation(ARRAY['object.delete'::text, 'object.delete_many'::text]))` | — |
| `storage.objects` | `product_images_admin_insert` | INSERT | authenticated | — | `((bucket_id = 'product-images'::text) AND is_admin())` |
| `storage.objects` | `product_images_admin_update` | UPDATE | authenticated | `((bucket_id = 'product-images'::text) AND is_admin())` | `((bucket_id = 'product-images'::text) AND is_admin())` |
## Column-only grants

These are the grants not already covered by a table-level grant of the same
privilege.

| Relation | Role | Privilege | Columns |
| --- | --- | --- | --- |
| `public.comp_members` | authenticated | SELECT | `is_active`, `profile_id` |
| `public.orders` | authenticated | SELECT | `branch_id`, `branch_name_ar`, `branch_name_en`, `comp_discount_amount`, `created_at`, `delivery_fee`, `discount_amount`, `id`, `is_comped`, `lazywait_order_number`, `lazywait_ref`, `lazywait_sync_state`, `loyalty_discount_amount`, `loyalty_points_earned`, `notes`, `order_type`, `payment_method`, `payment_status`, `pos_create_attempted_at`, `pos_customer_retry_count`, `refund_state`, `status`, `subtotal`, `sync_blocked_reason`, `sync_next_attempt_at`, `total`, `vat_amount` (27) |
| `public.profiles` | authenticated | UPDATE | `email`, `full_name` |

`orders` columns **not** granted to `authenticated` (hidden from every signed-in
client, staff included, outside RPCs): `order_number`, `customer_id`,
`customer_name`, `customer_phone`, `coupon_code`, `address_id`,
`address_snapshot`, `sync_status`, `lazywait_order_id`, `updated_at`,
`loyalty_points_redeemed`, `loyalty_awarded_at`, `idempotency_key`,
`lazywait_status`, `sync_attempt_count`, `sync_last_error`, `synced_at`,
`payment_provider`, `paid_at`, `pos_sync_started_at`, `pos_sync_deadline_at`,
`first_pos_sync_failure_at`, `pos_confirmation_reason`,
`pos_create_attempt_token`, `pos_customer_retry_last_at`, `refund_required_at`,
`refund_completed_at`, `refund_failure_code` (28).

## Columns anon can actually read

Columns where anon holds SELECT **and** an anon-applicable SELECT policy exists
(so rows come back). `push_devices` and `notification_log` are excluded: anon
holds table SELECT there (F-DBM-26-006) but no anon policy, and both returned 0
rows to anon in the visibility run.

Columns of note in that set, by name pattern (`_by`, `user_id`, `phone`,
`email`, `token`, `secret`, `key`): `app_settings.payment_updated_by`
(F-DBM-02-007), `branch_delivery_zones.updated_by` (F-DBM-03-003),
`campaigns.updated_by`, `homepage_banners.updated_by`,
`legal_documents.updated_by` (D-tables-4), `app_settings.support_phone`,
`support_email`, `admin_push_vapid_public_key` (public by design),
`branches.phone`, `branches.email` (branch contact, public by design).

## Row visibility by principal

`select count(*) from public.<relation>` for every `public` relation, once per
principal, on the fixture above. "denied" = `permission denied`. Fixture
totals: `profiles` 6, `addresses` 2, `orders` 2, `order_items` 2,
`loyalty_transactions` 2, `payment_records` 2, `checkout_sessions` 2,
`push_devices` 2, `notification_log` 1, `account_deletion_requests` 1 (customer
B's), `whatsapp_message_logs` 1, `staff_branch_assignments` 1,
`order_change_events` 2; `admin_action_audit` holds 9 rows the chain itself
wrote. The branch-scoped tables were filled after this run and are tested
separately below.

| Relation | anon | customer A | admin AAL2 | admin AAL1 | accountant AAL2 | branch staff (branch 1) | call centre |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `account_deletion_requests` | denied | 0 | 1 | 0 | 1 | 0 | 0 |
| `account_deletion_resolution_audit` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `addresses` | denied | 1 | 2 | 0 | 2 | 0 | 0 |
| `admin_action_audit` | denied | 0 | 9 | 0 | 0 | 0 | 0 |
| `admin_push_outbox` | denied | denied | denied | denied | denied | denied | denied |
| `admin_push_subscriptions` | denied | denied | denied | denied | denied | denied | denied |
| `app_settings` | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| `branch_availability_events` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_availability_runs` | denied | denied | denied | denied | denied | denied | denied |
| `branch_delivery_areas` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_delivery_events` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_delivery_requests` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_delivery_zones` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_modifier_availability` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_product_availability` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_reference_entries` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_reference_reveals` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_variant_availability` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_working_hours` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `branches` | 2 | 2 | 2 | 2 | 2 | 2 | 2 |
| `campaign_redemptions` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `campaigns` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `categories` | 3 | 3 | 3 | 3 | 3 | 3 | 3 |
| `checkout_sessions` | denied | 1 | 2 | 0 | 2 | 0 | 0 |
| `comp_member_audit` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `comp_members` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `coupons` | denied | 0 | 2 | 0 | 0 | 0 | 0 |
| `homepage_banners` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `integration_settings` | denied | denied | denied | denied | denied | denied | denied |
| `integration_sync_logs` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `lazywait_catalog_items` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `lazywait_catalog_pulls` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `lazywait_sync_cron_health` | denied | denied | denied | denied | denied | denied | denied |
| `lazywait_sync_requests` | denied | denied | denied | denied | denied | denied | denied |
| `legal_documents` | 9 | 9 | 9 | 9 | 9 | 9 | 9 |
| `loyalty_multipliers` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `loyalty_transactions` | denied | 1 | 2 | 0 | 2 | 0 | 0 |
| `modifier_groups` | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| `modifiers` | 3 | 3 | 3 | 3 | 3 | 3 | 3 |
| `notification_log` | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| `operations_alert_events` | denied | denied | denied | denied | denied | denied | denied |
| `operations_alert_outbox` | denied | denied | denied | denied | denied | denied | denied |
| `operations_alert_runs` | denied | denied | denied | denied | denied | denied | denied |
| `operations_alert_settings` | denied | denied | denied | denied | denied | denied | denied |
| `operations_alert_state` | denied | denied | denied | denied | denied | denied | denied |
| `operations_digest_runs` | denied | denied | denied | denied | denied | denied | denied |
| `ops_change_events` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `order_change_events` | denied | 0 | 2 | 0 | 2 | 0 | 0 |
| `order_integrity_alert_outbox` | denied | denied | denied | denied | denied | denied | denied |
| `order_integrity_config` | denied | denied | denied | denied | denied | denied | denied |
| `order_integrity_incidents` | denied | denied | denied | denied | denied | denied | denied |
| `order_integrity_runs` | denied | denied | denied | denied | denied | denied | denied |
| `order_item_modifiers` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `order_items` | denied | 1 | 2 | 0 | 2 | 0 | 0 |
| `order_refunds` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `order_status_audit` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `orders` | denied | 1 | 2 | 0 | 2 | 0 | 0 |
| `otp_challenges` | denied | denied | denied | denied | denied | denied | denied |
| `otp_send_reservations` | denied | denied | denied | denied | denied | denied | denied |
| `payment_records` | denied | 0 | 2 | 0 | 2 | 0 | 0 |
| `product_modifier_groups` | 2 | 2 | 2 | 2 | 2 | 2 | 2 |
| `product_variants` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `products` | 4 | 4 | 4 | 4 | 4 | 4 | 4 |
| `profiles` | denied | 1 | 6 | 1 | 6 | 1 | 1 |
| `push_devices` | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| `role_change_audit` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `staff_branch_assignments` | denied | 0 | 1 | 0 | 0 | 1 | 0 |
| `whatsapp_message_logs` | denied | 0 | 1 | 0 | 1 | 0 | 0 |

Read across the rows: customer A sees exactly its own row in every customer
table and nothing of customer B's; admin at AAL1 sees no more than a customer;
branch staff and call centre see no customer table at all (they reach orders
only through RPCs, which are the functions part's subject).

## Boundary attempts

`A` and `B` are the two customers, `ADM` the admin, `ACC` the accountant, `BS`
branch staff assigned to branch 1, `CC` call centre. Each line is one
transaction, rolled back. "0 rows" is the count of a `with u as (… returning 1)
select count(*) from u` wrapper.

| # | Principal | Attempt | Outcome | Boundary held? |
| --- | --- | --- | --- | --- |
| 1 | A | `update profiles set role='admin'` on own row | `permission denied for table profiles` (no column grant) | yes |
| 2 | A | `update profiles set loyalty_points=99999` on own row | `permission denied` | yes |
| 3 | A | `update profiles set phone_number=…` on own row | `permission denied` | yes |
| 4 | A | update B's `full_name` | 0 rows | yes |
| 5 | A | update own `full_name` | 1 row | intended |
| 6 | A | insert an address with `customer_id = ADM` | `new row violates row-level security policy for table "addresses"` | yes |
| 7 | A | insert an address with `customer_id = B` | `Account deletion in progress.` (HINT `account_deletion_active`) — reveals B's deletion state | **no** (D-tables-3) |
| 8 | A | move own address to `customer_id = B` | RLS violation | yes |
| 9 | A | delete B's addresses | 0 rows | yes |
| 10 | A | `update orders set status='delivered'` on own order | `permission denied for table orders` | yes |
| 11 | A | insert own push device directly | RLS violation (no insert policy; registration is RPC-only) | yes |
| 12 | A | insert a push device with `customer_id = B` | `Account deletion in progress.` | **no** (D-tables-3) |
| 13 | A | update B's push device / own push device | 0 rows / 0 rows (no update policy) | yes |
| 14 | A | insert a loyalty row | `permission denied` | yes |
| 15 | A | `select customer_phone` / `select order_number from orders` | `permission denied` both | yes |
| 16 | A | `where customer_phone is null` / `where order_number like 'SM%'` | `permission denied` both (a predicate on a hidden column is refused, so no oracle) | yes |
| 17 | A | `select note, phone_e164 from comp_members` | `permission denied` | yes |
| 18 | A | insert a coupon | RLS violation | yes |
| 19 | A | `update app_settings set online_payment_enabled=false` | 0 rows | yes |
| 20 | A | insert a checkout session | `permission denied` | yes |
| 21 | A | read B's order items | 0 rows | yes |
| 22 | A | `caller_can_read_order(B's order)` | `f`, the same answer as for a non-existent id | yes |
| 23 | A | `truncate notification_log` | `permission denied` | yes |
| 24 | anon | `truncate push_devices` | `permission denied` | yes |
| 25 | anon | `select expo_push_token from push_devices` | 0 rows (grant present, F-DBM-26-006) | yes, by RLS only |
| 26 | anon | `select payment_updated_by from app_settings` | 1 row, value null on the fixture (F-DBM-02-007) | no, known |
| 27 | anon | insert a branch | `permission denied` | yes |
| 28 | anon | `select setval('public.order_number_seq', 1)` | `1` — succeeds | **no** (D-tables-2) |
| 29 | ADM, AAL1 | update `app_settings` / B's profile | 0 rows / 0 rows | yes |
| 30 | ADM, AAL2 | update B's `full_name` | 1 row | intended |
| 31 | ADM, AAL2 | `update orders set status=…` / `select secret_config from integration_settings` | `permission denied` both (orders_admin_update has no grant behind it, F-DBM-01-009) | yes |
| 32 | ACC, AAL2 | update `app_settings` / insert a coupon | 0 rows / RLS violation | yes |
| 33 | BS | insert `branch_product_availability` for own branch | RLS violation (writes are admin-only; branch staff use RPCs) | yes |
| 34 | BS | `update branches set is_active=false` on own branch | 0 rows | yes |
| 35 | BS | `select count(*) from staff_branch_assignments` | 1 (own row) | yes |
| 36 | CC | `update branches set delivery_temporarily_closed=true` | 0 rows | yes |
| 37 | BS | read `branch_delivery_areas`, `branch_reference_entries`, `ops_change_events` | branch 1's rows only (`a1`; `l1`; only branch-1 events; the branch-null event hidden) | yes |
| 38 | CC | the same three | both branches, and the branch-null event | intended (`20260917120000_branch_reference_entries.sql:34-38`) |
| 39 | ACC, AAL2 | the same three | both branches | intended (`is_staff()`) |
| 40 | A | the same three | nothing | yes |
| 41 | A | insert into `storage.objects` in `product-images` | RLS violation | yes |
| 42 | A | `count(*)` on `storage.objects`; delete with `storage.operation = object.delete` | 0 / 0 rows | yes |
| 43 | ADM AAL1, ACC AAL2 | insert into `product-images` | RLS violation both | yes |
| 44 | ADM, AAL2 | insert into `product-images` without RETURNING / into bucket `other` | succeeds / RLS violation | intended / yes |
| 45 | ADM, AAL2 | the same insert **with** `returning name` | RLS violation (no SELECT policy outside delete) | D-tables-5 |
| 46 | ADM, AAL2 | `update storage.objects set bucket_id='banner-images'` | 0 rows (no SELECT policy matches an update) | D-tables-5 |
| 47 | ADM, AAL2 | count objects with `storage.operation = object.delete`, then delete one | 2 visible / 1 row deleted | intended |
| 48 | anon | `count(*)` on `storage.objects` | `permission denied` (harness grant; Supabase differs, unknown) | n/a |
| 49 | ADM, AAL2 | update `modifiers.price` (+100 on 3 rows), `products.price` (4 rows), B's profile, all 9 `legal_documents`, `homepage_banners`; count `admin_action_audit` before and after | 9 → 13: the 4 `products` rows only | **no** (D-tables-1) |
| 50 | ADM, AAL2 | insert a 90 % campaign and a ×10 loyalty multiplier, close every `branch_product_availability` row, link a modifier group to a product; count `admin_action_audit` | 9 → 9 | **no** (D-tables-1) |
| 51 | ADM, AAL2 | `update branches set delivery_fee = 99, min_delivery_order = 0`; count `admin_action_audit`, `branch_delivery_events`, `ops_change_events` | 9 → 9, 0 → 0, 5 → 5 | **no** (D-tables-1) |

The search terms were validated on known positives: attempt 5 (own row) and 30
(admin) show the update path works, attempt 44 that the storage insert policy
can pass, attempt 49 that the audit trigger fires (products), so the zero
results beside them are refusals, not broken probes.

## Effective schema and `docs/reference/database.md` (PLAN.md §7.1 step 7)

Dump: `results/dynamic/effective-schema.sql`, from
`pg_dump -h /var/run/postgresql --schema-only --no-owner x01t_2` (a fresh,
unmodified template clone), with the edits its header lists (9+ digit runs cut,
`\restrict` token lines removed) and the 12 `cron.job` rows appended as
comments. It holds 94 `CREATE POLICY` and 853 `GRANT`/`REVOKE` statements. It
contains the **harness** bodies of `auth.uid()`, `current_app_role()` and
`jwt_has_aal2()`, as its header says.

Comparison method: the three lists in `database.md` (Tables with policy counts,
Functions and RPCs, Triggers) were parsed and joined against the catalog of
`x01t_2`: `pg_class` (relkind `r`, schema `public`) with `pg_policy` counts;
distinct `pg_proc.proname` in `public` excluding extension members
(`pg_depend.deptype = 'e'`); distinct non-internal `pg_trigger.tgname` on
`public`, `auth`, `storage`.

| Object class | `database.md` | Effective | Drift |
| --- | --- | --- | --- |
| Tables (`public`) | 67 | 67 | none: identical name set |
| Views | not listed | 1 (`lazywait_sync_cron_health`) | the view is absent from the page (`grep lazywait_sync_cron_health` finds 0 lines; the same grep for `lazywait_sync_requests` finds its row, so the term works) |
| Policy counts per table | 67 rows | 67 rows | 11 tables differ (below); already F-SCR-02-008 |
| Storage policies | not listed | 8 on `storage.objects` | absent from the page |
| Function names (`public`) | 241 | 239 | doc only: `tap_begin_payment_attempt`, `tap_begin_session_attempt` (dropped by `20261004120000_drop_tap_payment_rpcs.sql`); already F-SCR-02-008 |
| Trigger names | 82 | 87 | doc only: `audit_probe`, `probe`, `set_` (F-SCR-02-008); effective only: `set_branch_product_availability_updated_at`, `set_branches_updated_at`, `set_categories_updated_at`, `set_modifier_groups_updated_at`, `set_modifiers_updated_at`, `set_products_updated_at`, `validate_new_order_item_modifiers_on_item`, `validate_new_order_item_modifiers_on_modifier` (D-tables-6) |
| RLS on/forced, grants, column grants | not described | see matrix | the page describes none of them |

Policy-count differences (doc / effective): `branch_delivery_zones` 3/2,
`branch_product_availability` 1/2, `lazywait_catalog_items` 0/1,
`lazywait_catalog_pulls` 0/1, `modifier_groups` 1/2, `notification_log` 2/1,
`order_item_modifiers` 2/1, `order_items` 2/1, `product_modifier_groups` 1/2,
`product_variants` 4/3, `push_devices` 4/1. This reproduces F-SCR-02-008's "11
of 68 tables differ" exactly.

## Phase 1 findings this part re-confirmed on the matrix

Cited, not re-reported. Each was observed again in the catalog read or an
attempt above.

| Finding | What the matrix shows |
| --- | --- |
| F-DBM-01-009 | `orders_admin_update` policy, but `authenticated` has no UPDATE on `orders` (attempt 31) |
| F-DBM-02-007 | anon reads `app_settings.payment_updated_by` (attempt 26) |
| F-DBM-03-003 | anon reads `branch_delivery_zones.updated_by` (column list above) |
| F-DBM-03-005, F-DBM-20-004 | delete policies on both buckets now have their `*_delete_select` companions, scoped by `storage.allow_any_operation` (attempt 47) |
| F-DBM-08-009, F-DBM-10-009 | two of the 17 writable sequences; D-tables-2 is the full set |
| F-DBM-10-011 | `order_refunds_staff_read` = `is_staff()` on the full table |
| F-DBM-14-003, F-DBM-17-006 | the anon write and TRUNCATE grants these record are gone: anon holds only SELECT on both tables today |
| F-DBM-26-006 | anon table SELECT on `push_devices` and `notification_log`, 0 rows (attempt 25) |
| F-DBM-39-004 | 67 of the 94 policies call `is_staff()` or `is_admin()` unwrapped (26 `is_staff()` and 61 `is_admin()` occurrences, USING and WITH CHECK counted separately; the finding counts 26 and 33 by a different basis) |
| F-EFP-07-005 | `checkout_sessions_select_own` and `payment_records_staff_read` admit `is_staff()`, i.e. accountant as well as admin |
| F-SCR-02-008 | the drift table above |
| F-SQH-01-006 | the template's `jwt_has_aal2()` returns true (method, step 2) |

## Draft findings

### D-tables-1 An administrator's direct writes to modifier prices, delivery fees, campaigns, loyalty multipliers, legal documents, banners and customer profiles leave no audit row

- Severity: medium
- Aspect: X01 access control; audit trail; money path
- Where: `supabase/migrations/20261007120000_audit_trail.sql:1-4` (header: "who reset or deleted a staff account or edited the menu, prices, coupons or settings"), `:73-75` and `:353-388` (`audit_admin_action` triggers on exactly `products`, `product_variants`, `coupons`, `categories`, `app_settings`); tables admins can write under RLS with no `audit_admin_action` trigger: `public.modifiers` (`modifiers_admin_write`), `public.modifier_groups`, `public.product_modifier_groups`, `public.branches` (`branches_admin_write`), `public.campaigns` (`campaigns_admin_insert/update/delete`), `public.loyalty_multipliers`, `public.legal_documents`, `public.homepage_banners`, `public.profiles` (`profiles_update_own_or_admin`), and the three `branch_*_availability` tables; console callers that write these directly: `src/lib/campaigns.ts:150-157`, `src/lib/loyaltyCampaignsApi.ts:79-93`, `src/lib/api.ts:1090` (branch delete), `:1195-1199` (banners), `:1327` (legal documents)
- Effective: yes (the policies, grants and triggers are the chain's final state)
- What is wrong: the admin audit covers five tables. Every other table an administrator can write directly through PostgREST has no audit trigger, and among them are values a customer pays or earns by: an add-on's price (`modifiers.price`), a branch's `delivery_fee` and `min_delivery_order`, a discount campaign, and a loyalty multiplier. A change to any of them, made from the console or by any AAL2 admin session against the REST API, records who did it nowhere. The docs name the five tables accurately (`docs/OWNER_ACTIONS.md:5166-5169`), but the migration header promises "the menu, prices", and the matrix shows 12 admin-writable tables outside it.
- Evidence: query listing every `public` table that has a write policy, with the table's `audit` triggers: only `app_settings`, `categories`, `coupons`, `product_variants`, `products` carry `audit_admin_action:audit_admin_table_change` (and `orders` carries `audit_order_status_change`). Attempt 49: as admin at AAL2, `update modifiers set price = price + 100` (3 rows), `update products set price = price + 1` (4 rows), B's profile name and email, all 9 `legal_documents`, all banners; `admin_action_audit` went 9 → 13, and the 4 new rows are `products|update`. Attempt 50: a 90 % campaign, a ×10 multiplier, every availability row closed, a modifier group linked: 9 → 9. Attempt 51: `update branches set delivery_fee = 99, min_delivery_order = 0`: `admin_action_audit` 9 → 9, `branch_delivery_events` 0 → 0, `ops_change_events` 5 → 5.
- How to reproduce or confirm: on a template clone with the production `jwt_has_aal2()`, an admin profile, and claims `{"sub":<admin>,"role":"authenticated","aal":"aal2"}` under `set local role authenticated`, run the statements of attempts 49-51 and count `public.admin_action_audit` before and after.
- Impact: when a customer disputes an add-on price or a delivery fee, or a campaign or multiplier is found that nobody admits to, the database cannot say who changed it or when; the same holds for an edit to a customer's name and email, and to the published legal text (F-DBM-03-004 records the missing history for the last two). Applies to any admin account, including a compromised one.
- Confidence: confirmed on the clone. Whether the console's modifier and branch edits go through an RPC that records something itself was not traced (functions part); the attempts show the database permits the unaudited direct path either way.
- Suggested fix: attach `audit_admin_table_change` with value allowlists to every table an admin can write under RLS (at least `modifiers`, `branches`, `campaigns`, `loyalty_multipliers`, `modifier_groups`, `product_modifier_groups`, `legal_documents`, `homepage_banners`, admin edits on `profiles`), or route those writes through audited RPCs and drop the direct write policies; and narrow the header to what is covered.
- Live step implied: a migration apply (CLAUDE.md §5, §8), named by version.

### D-tables-2 Every sequence in `public`, including `order_number_seq`, is writable by anon and authenticated

- Severity: low
- Aspect: X01 access control; least privilege; availability
- Where: the project default ACL (modelled at `.github/sql-ci/bootstrap.sql:116-117`, `grant all on sequences to anon, authenticated, service_role`); all 17 sequences: `account_deletion_resolution_audit_id_seq`, `admin_action_audit_id_seq`, `admin_push_outbox_id_seq`, `branch_availability_events_id_seq`, `branch_availability_runs_id_seq`, `branch_delivery_events_id_seq`, `branch_reference_reveals_id_seq`, `comp_member_audit_id_seq`, `comp_members_id_seq`, `lazywait_sync_requests_id_seq`, `operations_alert_runs_id_seq`, `ops_change_events_id_seq`, `order_change_events_id_seq`, `order_integrity_runs_id_seq`, `order_number_seq`, `order_status_audit_id_seq`, `role_change_audit_id_seq`
- Effective: yes on the chain; on Production it follows from the recorded default ACL and is otherwise **unknown** until §7.2
- What is wrong: no migration grants or revokes any sequence privilege, so every sequence keeps `rwU` (USAGE, SELECT, UPDATE) for anon and authenticated from the default ACL. UPDATE is what `setval` requires. Phase 1 recorded this for two sequences (F-DBM-08-009, F-DBM-10-009); the full set includes `order_number_seq`, the one whose reset breaks ordering: winding it back makes the next `set_order_number` value collide on `orders_order_number_key`, which `place_order` turns into a silent empty result (F-DBM-18-003, F-DBM-28-003).
- Evidence: `has_sequence_privilege` over every `relkind = 'S'` in `public` returned `anon=USW authenticated=USW service_role=USW` for all 17. Attempt 28: as anon, `select setval('public.order_number_seq', 1)` returned `1`. A search for `on sequence` in `supabase/migrations/*.sql` returned 0 lines, while the same search finds the grant in `bootstrap.sql`.
- How to reproduce or confirm: on a template clone, `begin; select set_config('request.jwt.claims','{"role":"anon"}',true); set local role anon; select setval('public.order_number_seq', 1); rollback;`
- Impact: none through the public API as far as could be determined: `setval` is in `pg_catalog`, which PostgREST does not expose, and the only `public` function that touches a sequence is `set_order_number` (`nextval`, no caller input). It becomes an ordering outage for every customer if any route ever lets a client run SQL as anon or authenticated (an exposed schema change, a SQL-executing RPC). Defence in depth only.
- Confidence: confirmed for the privilege on the chain; "not reachable today" is likely, and depends on the hosted PostgREST exposed-schema setting, which is dashboard state.
- Suggested fix: `revoke all on all sequences in schema public from anon, authenticated` (re-granting USAGE only where an invoker-rights insert needs it; none was found), and change the default ACL for sequences.
- Live step implied: a migration apply; a default-ACL change is a separate owner decision.

### D-tables-3 The account-deletion lock fires before RLS, so any signed-in user can learn whether a given user id has an account deletion pending

- Severity: low
- Aspect: X01 access control; information disclosure
- Where: `supabase/migrations/20260715130000_account_deletion_lock.sql:46-65` (`public.enforce_account_deletion_lock`, `SECURITY DEFINER`), `:79-86` (`enforce_deletion_lock_addresses`, `enforce_deletion_lock_push_devices`, BEFORE INSERT); `public.addresses` and `public.push_devices`, where `authenticated` holds INSERT
- Effective: yes
- What is wrong: PostgreSQL applies a policy's WITH CHECK after BEFORE ROW triggers. On `addresses` and `push_devices` the deletion-lock trigger runs first, as definer, on a row the caller could never insert, and raises `Account deletion in progress.` (HINT `account_deletion_active`) when the row's `customer_id` has an active deletion request. For any other id the caller gets the RLS error. The two answers differ, which the trigger's own comment ("no status, id, or backend detail leaked", `:60`) does not intend.
- Evidence: attempts 6, 7 and 12: as customer A, inserting an address for the admin's id or for a random id gives `new row violates row-level security policy for table "addresses"`; for B's id (B has a deletion request) it gives `ERROR: Account deletion in progress. HINT: account_deletion_active CONTEXT: PL/pgSQL function enforce_account_deletion_lock() line 14 at RAISE`. The same on `push_devices` (attempt 12, admin id → RLS error).
- How to reproduce or confirm: on a template clone, give user B a row in `account_deletion_requests`; as user A, `insert into public.addresses(customer_id, label, description, latitude, longitude) values (<B>, 'x', 'desc ok here', 24.7, 46.6)` and the same with any other id.
- Impact: a signed-in attacker who knows another account's UUID can tell whether that person is deleting their account. UUIDs are not published to other customers, which keeps this low.
- Confidence: confirmed on the clone. That PostgREST passes the message and hint through to the client is likely (it returns `message` and `hint`), not tested here.
- Suggested fix: return early from the trigger when `NEW.customer_id` is not the caller's `auth.uid()` and the caller is a client role, letting RLS refuse; or revoke INSERT on both tables from `authenticated`, since registration and address writes have other routes or own-row policies.
- Live step implied: a migration apply.

### D-tables-4 Three more anon-readable columns are typed to hold an administrator's user id

- Severity: info
- Aspect: X01 access control; privacy
- Where: `public.campaigns.updated_by` (`supabase/migrations/20260728120000_discounts_campaigns.sql:56`), `public.homepage_banners.updated_by`, `public.legal_documents.updated_by`; anon SELECT policies `campaigns_select_public`, `homepage_banners_select_public`, `legal_documents_select_public`
- Effective: yes; today the values are null
- What is wrong: besides the two Phase 1 recorded (F-DBM-02-007, F-DBM-03-003), anon can read three more columns that reference `auth.users(id)` for the editing administrator. None is written today (F-DBM-03-004 for banners and legal documents; for `campaigns`, no function body and no console write names the column), so nothing leaks yet. The exposure starts the day any code begins to fill them.
- Evidence: the foreign-key query over columns anon holds SELECT on returned `branch_delivery_zones.updated_by`, `app_settings.payment_updated_by`, `homepage_banners.updated_by`, `legal_documents.updated_by`, `push_devices.customer_id` (0 rows to anon), `campaigns.updated_by`. `grep updated_by src/lib/campaigns.ts` finds nothing, while the same grep finds the column in `src/lib/api.ts:1181` (banners type).
- How to reproduce or confirm: as anon on a clone, `select updated_by from public.campaigns` (permitted, rows limited to public campaigns).
- Impact: none today; a future audit-style fix that sets `updated_by` would publish staff user ids to every visitor.
- Confidence: confirmed.
- Suggested fix: revoke anon SELECT on these columns (column-level grants, as `orders` does), or drop them in favour of the audit table.
- Live step implied: a migration apply, if acted on.

### D-tables-5 The storage UPDATE policies on both image buckets can never match a row, and an INSERT that asks for the row back is refused

- Severity: info
- Aspect: X01 access control; Storage
- Where: `supabase/migrations/20260712130000_homepage_banners.sql:110` (`banner_images_admin_update`), `supabase/migrations/20260827140000_product_images_bucket.sql:53` (`product_images_admin_update`); the only SELECT policies on `storage.objects` are the two `*_admin_delete_select`, which require `storage.allow_any_operation(['object.delete','object.delete_many'])`
- Effective: yes on the chain; the Storage server's exact statements are **unknown** here
- What is wrong: an UPDATE only reaches rows its caller can SELECT, and no SELECT policy admits anything outside a delete operation, so the UPDATE policies are inert; likewise `INSERT … RETURNING` checks SELECT policies and fails. The console uploads with `upsert: false` (`src/lib/api.ts:1217`, `:1280`) and never moves an object, so nothing breaks today. This is the same shape F-DBM-03-005 and F-DBM-20-004 recorded for DELETE, fixed there with a delete-scoped SELECT policy; the update side was not given one.
- Evidence: attempts 44-46 as admin at AAL2: plain insert into `product-images` succeeds; the same insert with `returning name` fails with `new row violates row-level security policy for table "objects"`; `update storage.objects set bucket_id='banner-images' where name='p1.png'` affects 0 rows; with `storage.operation = object.delete` the admin sees 2 objects and deletes one (attempt 47).
- How to reproduce or confirm: the attempts above, on a clone, with `set_config('storage.operation', …, true)` standing in for the Storage server.
- Impact: none today. A future `upsert: true` upload or a move would fail with an RLS error and look like a permissions bug.
- Confidence: confirmed on the harness; whether Supabase Storage issues `RETURNING` on upload was not verified (it would need the live Storage server).
- Suggested fix: either drop the two UPDATE policies as dead, or add an update-scoped SELECT policy (`storage.allow_any_operation(['object.update', 'object.move', …])`) if replace or move is ever wanted.
- Live step implied: none unless acted on.

### D-tables-6 The generated database index also omits eight triggers, including the order-modifier constraint triggers

- Severity: low
- Aspect: documentation truth, generator (extends F-SCR-02-008; merge candidate)
- Where: `scripts/docs-generate.mjs:372` (`/create\s+trigger\s+([a-z0-9_]+)/g`); output `docs/reference/database.md:339-341`; sources `supabase/migrations/20260810132000_order_modifier_contract.sql:154` (`create constraint trigger validate_new_order_item_modifiers_on_item`, and its `_on_modifier` pair), `supabase/migrations/20260707120200_catalog.sql:107` (`'create trigger set_%1$s_updated_at …'` in a `format()` loop)
- Effective: yes (the committed page is this output)
- What is wrong: F-SCR-02-008 records invented trigger names (`set_`, `probe`, `audit_probe`), wrong policy counts and dropped functions. The comparison with the effective schema finds the reverse error too: eight live triggers the page never lists, because the regex misses `create constraint trigger` and names built in `format()`. Two of them are the commit-time checks that refuse a cash order breaking modifier-group rules. The page also lists no view (`lazywait_sync_cron_health`), none of the 8 `storage.objects` policies, and no RLS state or grants, so it cannot serve as the access-control index a reviewer might take it for.
- Evidence: the drift table above (82 names on the page, 87 in `pg_trigger`; the 8 effective-only names listed there).
- How to reproduce or confirm: parse the trigger sentence of `database.md` and compare with `select distinct tgname from pg_trigger where not tgisinternal` on a template clone.
- Impact: a reviewer reading the page as the list of triggers does not learn that `order_items` and `order_item_modifiers` carry constraint triggers on the money path.
- Confidence: confirmed.
- Suggested fix: as F-SCR-02-008, build the page from the chain database rather than migration text; add RLS state and grants per table if the page is meant to be an access index.
- Live step implied: none.
