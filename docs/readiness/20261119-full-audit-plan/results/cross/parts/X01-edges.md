# X01 access control, part "edges"

- Check: X01 (PLAN.md §6), part "edges": every Edge Function by caller type,
  every staff console action by role, and every path by which a database
  session acts outside the database.
- Pinned commit: `fe53628`. Every `path:line` below was read from
  `git show fe53628:<path>` or from a `git archive fe53628` extract, not from
  the working copy (see "Working-copy state observed").
- Date: 2026-11-19. Everything executed ran on a local clone of
  `sma_chain_template` (`x01e_1`, dropped at the end). Nothing live was read
  or written; no request left the machine (the harness `net.http_post` only
  inserts into a local table).

## Method

1. Edge Functions. `ls supabase/functions` gives 24 function directories plus
   `_shared`; `supabase/config.toml` has exactly 24 `[functions.*]` blocks,
   one per directory (11 `verify_jwt = true`, 13 `false`). For each function
   the entry point was searched for every authentication construct
   (`Authorization`, `getUser`, `is_admin`, `isServiceCall`, `x-*-secret`,
   `x-*-signature`, `timingSafeEqual`, `verifyWebhook*`, `hmac`), the lines
   were read, and the result was checked against the Phase 1 rows in
   `results/notes/edge-function-matrix/*.md` (EFA-01..04, EFL-01..05,
   EFN-01..03, EFP-01..08, CIW-01). Outbound calls were enumerated with
   `grep -rnE "fetch\(" supabase/functions` (non-test files) and
   `grep -rn "functions/v1"`.
2. Console. All non-test `src/**/*.ts(x)` files were scanned for
   `.rpc('<name>'` (67 distinct RPCs), `.from('<table>')` followed by
   `insert/update/upsert/delete` (a script that reads up to the next `;` or
   `.from(`), the generic `wrapInsert/wrapUpdate/wrapDelete` helpers
   (`src/lib/api.ts:1134-1142`), `storage.from(` and `functions.invoke(`.
   Server gates were read from the clone's catalog (`pg_proc.prosrc` for the
   predicates each RPC calls; `pg_policies` for every table the console
   writes). The UI audience was read from `src/lib/roles.ts:32-47`,
   `src/App.tsx:116-175` (`StaffMfaGate` around the admin console),
   `src/components/ops/OpsConsole.tsx:20-37` and the `isAccountant` /
   `isAdmin` gates in the panels.
3. Outside the database. `grep -n "net\.http_" results/dynamic/effective-schema.sql`
   (five call sites, all inside five functions); the same regex extended with
   `supabase_functions|dblink|http_get|lo_export` found nothing else, and its
   `net\.http_` branch is the known positive. Extensions created by the
   chain: `pg_cron`, `pg_net`, `pgcrypto`, `postgis` only
   (`grep -hoiE "create extension[^;]*" supabase/migrations/*.sql`). Cron
   jobs were read from `cron.job` on the clone (12). Triggers and functions
   that feed the drivers' queues were found with a catalog search for bodies
   that `insert into` an outbox table.
4. Boundary attempts on the clone (probes P1-P5 below). The harness
   overrides were replaced by the migration definitions first, as part
   "tables" did: `auth.uid()` (claim only), `public.current_app_role()`
   (`select role from public.profiles where id = auth.uid()`) and
   `public.jwt_has_aal2()` (`aal_claim_satisfies_staff_mfa(auth.jwt() ->> 'aal')`).
   Fixture: five `auth.users` rows (customer, branch staff assigned to one
   seed branch, call centre, admin, accountant). Impersonation by
   `set_config('request.jwt.claims', '{"sub":…,"role":"authenticated","aal":"aal1|aal2"}', true); set local role authenticated`.
   Vault and `secret_config` were seeded with sentinel strings; outputs below
   show only whether a sentinel appeared, never a value.

## Harness limits (stated, not findings)

- `net`, `vault` and `cron` are bootstrap stubs. `net.http_post` writes a row
  to `net.http_request_queue` and sends nothing, which is what lets the probes
  record what request **would** be made. The real extension's grants, worker
  and `net._http_response` are not modelled (F-SQH-01-001; X07 L7).
- Edge Functions were not executed (no Deno runtime invocation of the
  handlers here). Their caller checks are confirmed by reading the pinned
  source; where Phase 1 executed a handler under Vitest fakes, that is cited.
- Which Edge Function versions are deployed, and whether the hosted gateway
  honours `config.toml`'s `verify_jwt`, is dashboard state: **unknown** from
  here (§7.2).

## Enumeration 1: every Edge Function by caller type

Caller types: **A** anonymous internet caller; **C** customer user JWT;
**S** staff user JWT; **AD** admin JWT that must pass `is_admin()` (role and
AAL2) through `_shared/adminAuth.ts:98-129`; **K** Supabase secret key on
`apikey`, checked by `isServiceCall` (`_shared/apiKeys.ts:123-133`: any key in
`SUPABASE_SECRET_KEYS`, constant-time, publishable keys never match); **SS**
shared secret in a header compared with a stored value; **H** HMAC over nonce
and timestamp verified inside Postgres; **P** provider signature or token.
"Service-role reach" is what the function does with `adminClient()` /
`serviceTarget()` (RLS bypassed).

| Function | `verify_jwt` (config.toml) | Accepted callers and where checked | Service-role reach |
| --- | --- | --- | --- |
| `order-intake` | true (`:13-14`) | C: `Authorization` required `index.ts:211-212`, forwarded as the caller to `place_customer_order` `:308-321`; no `getUser`, ownership is `auth.uid()` in SQL | reads `integration_settings` row `lazywait` only (`:293`), then sends its `sync_trigger_secret` as `x-sync-secret` to `lazywait-sync` (`:362-371`) |
| `payment-initiate` | true (`:22-23`) | C (and S at AAL2 through RLS, F-EFP-07-005): `Authorization` `:45`, caller client `:55` | `checkout_sessions`, `orders`, `payment_records`, `integration_settings` (Moyasar secret key), `begin_payment_attempt`, `begin_session_attempt`; POST to Moyasar |
| `payment-verify` | true (`:93-94`) | C (and S at AAL2, F-EFP-08-002): `:37`, `:46` | `payment_records` read and write, `finalize_checkout_session`, `confirm_order_payment`, kick of `lazywait-sync` |
| `payment-webhook` | false (`:29-30`) | P: body `secret_token` against stored webhook secret `:115-121`; configuration answered before that `:38-52`, `:113` (F-EFP-08-004) | `integration_sync_logs` insert, `payment_records`, `finalize_checkout_session`, `confirm_order_payment`, `lazywait-sync` kick |
| `payment-refund` | false (`:106-107`) | SS: `x-refund-secret` vs `secret_config.refund_trigger_secret` `:66-68`; enabled/provider answered first `:56` (F-EFP-07-004) | `claim_order_refund`, `finalize_order_refund`, `payment_records`, `integration_sync_logs`; POST refunds to Moyasar |
| `payment-return` | false (`:99-100`) | A: public redirect page `index.ts:35` | none |
| `payment-admin-test-return` | false (`:117-118`) | A: public page `index.ts:62` | none (F-EFP-06-007 headers) |
| `payment-test-config` | true (`:111-112`) | AD: `getUser` then `decideAdminAuthorization` `:67-73` | Moyasar config with forced TEST key, `payment_records`, `confirm_order_payment` via `verify_order` (CLAUDE.md §6 exception) |
| `lazywait-sync` | false (`:32-33`) | SS: `x-sync-secret` vs `secret_config.sync_trigger_secret` `:42-52`; disabled state answered first `:35` (D-edges-1) | claims and sends POS orders with the stored Lazywait token; `record_lazywait_sync`; `orders`, `profiles.lazywait_customer_id`; calls `push-dispatch` with K (`:809`) |
| `lazywait-webhook` | false (`:41-42`) | P: HMAC of body `:48-63`; 503 when no secret `:52` | `orders` status update by `lazywait_ref`, `integration_sync_logs` |
| `lazywait-catalog` | true (`:37-38`) | AD: `Authorization` `:34`, `is_admin()` via caller `:37` | `lazywait_catalog_items` upsert and prune, `lazywait_catalog_pulls`; GET catalog from Lazywait with the token |
| `push-dispatch` | false (`:47-48`) | `order_status` `:343-344` and `pos_sync` `:553-554`: K or AD; `test` `:480` and `broadcast` `:505`: AD only (`callingAdmin` `:292`) | `push_devices`, `notification_log`, `orders`, `profiles`, Expo token; POST to Expo |
| `admin-push-dispatch` | false (`:149-150`) | H (`x-admin-push-*` `:141-160`), else K `:163`, else AD `:166-183`; queue mode refused to callers that may not drain it `:198` | `admin_push_subscriptions`, VAPID key, `claim_/finalize_admin_push_notification`; POST to push services |
| `operations-alert-dispatch` | false (`:138-139`) | H `:137-151`, else K, else AD `:154-170` | SMTP password from `integration_settings`; `claim_/finalize_/release_operations_alert_email`; mail to admin recipients |
| `whatsapp-send-otp` | true (`:54-55`) | C: `getUser` `:24-27`, phone must equal `auth.users.phone` | `otp_begin_send`, `record_whatsapp_message`, Meta token (no caller in the tree, F-EFA-04-003) |
| `whatsapp-verify-otp` | true (`:57-58`) | C: `getUser` `:16-19` | `otp_*`, `mark_phone_verified` |
| `whatsapp-webhook` | false (`:61-62`) | P: GET verify token `:27`, POST `x-hub-signature-256` `:44-47`; 503 when no app secret | `record_whatsapp_message` (F-EFA-04-008) |
| `whatsapp-test-config` | true (`:64-65`) | AD `:17-33` | sends a real OTP to any phone (F-EFA-04-011) |
| `auth-send-sms-whatsapp` | false (`:71-72`) | P: Standard Webhooks HMAC from Supabase Auth `:53-60` | `otp_reserve_send`, Meta token, `record_whatsapp_message` |
| `email-test-config` | true (`:76-77`) | AD `:36-52` | SMTP password to the admin-set host (F-X07-001) |
| `staff-accounts` | true (`:83-84`) | AD, re-checked before each Auth admin call (EFA-04 row) | Auth admin create, password reset, delete for `branch_staff` and `call_center`; `record_admin_action` |
| `account-delete-request` | true (`:123-124`) | C: `getUser` `:72-76`; id never from the body | `create_account_deletion_request`, `auth.admin.signOut`; kicks `account-delete-process` with K (`:152`) |
| `account-delete-process` | false (`:128-129`) | K `:43`, or SS `x-process-secret` checked in Postgres `:45-50` | `claim_due_account_deletions`, `anonymize_account_data`, `auth.admin.deleteUser` |
| `account-delete-scheduler` | false (`:132-133`) | SS `x-process-secret` checked in Postgres (`handler.ts:33-42`) | relays to `account-delete-process` with K (`handler.ts:47`) |

Counts: A-only 2 (`payment-return`, `payment-admin-test-return`, no data
access); P 4 (`payment-webhook`, `lazywait-webhook`, `whatsapp-webhook`, `auth-send-sms-whatsapp`); SS 4 (`lazywait-sync`, `payment-refund`, `account-delete-process`,
`account-delete-scheduler`); H 2; K accepted by 4 (`push-dispatch`,
`admin-push-dispatch`, `operations-alert-dispatch`, `account-delete-process`);
AD-only 5; C 6. Every `verify_jwt = false` function has its own check before
any write; three of them (`lazywait-sync`, `payment-refund`, `payment-webhook`)
read the provider row with the service role and answer its state to an
unauthenticated caller before checking (D-edges-1).

### Function-to-function edges

| Caller | Callee | Credential sent | Who can make it happen |
| --- | --- | --- | --- |
| `order-intake` `:362-371` | `lazywait-sync` | `x-sync-secret` (raw) | any customer who places an order, including an idempotent replay |
| `_shared/paymentSync.ts:64` (from `payment-verify`, `payment-webhook`, `payment-test-config`) | `lazywait-sync` | `x-sync-secret` | a customer completing or re-verifying a card payment; Moyasar; an AAL2 admin |
| `lazywait-sync` `:809` | `push-dispatch` (`pos_sync`) | K | the POS sync outcome of any order |
| `account-delete-request` `:152` | `account-delete-process` | K | a customer who passes re-verification |
| `account-delete-scheduler` `handler.ts:47` | `account-delete-process` | K | holder of the process secret (pg_cron) |
| `src/lib/api.ts:993` (console) | `push-dispatch` (`order_status`) | admin JWT | an AAL2 admin changing an order status |

No customer-controlled value chooses a callee or a host: every internal URL is
`internalFunctionUrl(SUPABASE_URL, <literal name>)` or a `SUPABASE_URL` literal.

## Enumeration 2: every staff console action by role

Who reaches which console: `isAdminConsoleRole` = `admin`, `accountant`
(`src/lib/roles.ts:32-33`), rendered inside `StaffMfaGate`
(`src/App.tsx:167-175`), which requires an AAL2 session;
`isOpsConsoleRole` = `branch_staff`, `call_center` (`roles.ts:42`), deliberately
not MFA-gated (`OpsConsole.tsx:20`). Inside the admin console the write
controls are disabled for the accountant (`isAccountant` in
`IntegrationsPanel.tsx:33`, `SettingsPanel.tsx:68`, `BranchPoliciesPanel.tsx:35`,
`MenuManagementPanel.tsx:65`, `BannerManagementPanel.tsx:53`,
`LiveOrdersPanel.tsx:43`, `LegalDocumentsPanel.tsx:57`), and triage is
admin-only (`src/lib/orderIntegrityTriage.ts:12`).

### RPCs (67), with the predicate each body calls

All 67 are `SECURITY DEFINER`, one overload each, not executable by `anon`,
executable by `authenticated` (catalog query on the clone).

| Server predicate | RPCs | Console file |
| --- | --- | --- |
| `is_admin()` (admin, AAL2) | `adjust_loyalty_points`, `admin_add_delivery_area`, `admin_coupon_usage_counts`, `admin_delete_delivery_area`, `admin_list_comp_member_audit`, `admin_list_comp_members`, `admin_list_role_change_audit`, `admin_list_staff`, `admin_push_state`, `admin_search_role_candidates`, `admin_set_comp_member`, `admin_set_order_status`, `admin_set_user_role`, `admin_update_delivery_area`, `admin_upsert_branch_working_hours`, `clear_branch_delivery_zone`, `clear_lazywait_mapping`, `customer_push_device_counts`, `delete_admin_push_subscription`, `import_lazywait_catalog`, `list_integration_settings`, `list_payments_needing_attention`, `list_pos_confirmation_required`, `operations_alert_settings_update`, `order_integrity_acknowledge_incident`, `order_integrity_suppress_incident`, `reorder_categories`, `reorder_products`, `requeue_lazywait_order`, `save_admin_push_subscription`, `set_branch_delivery_zone`, `set_lazywait_mapping`, `set_payment_settings`, `upsert_integration_settings` (34) | `api.ts`, `branchConfigApi.ts`, `compMembersApi.ts`, `couponsApi.ts`, `staffAccessApi.ts`, `adminPushApi.ts`, `operationsAlertsApi.ts` |
| `is_staff()` (admin or accountant, AAL2), all read-only | `admin_lazywait_sync_monitor`, `admin_list_orders_for_range`, `admin_list_orders_with_items`, `admin_loyalty_stats`, `admin_order_stats`, `lazywait_mapping_status`, `operations_alert_settings_get`, `operations_alert_timeline`, `operations_alerts_admin_summary`, `operations_alerts_list`, `operations_digest_list`, `operations_digest_preview`, `operations_health_summary`, `order_integrity_admin_summary`, `order_integrity_incident_timeline`, `order_integrity_list_incidents` (16) | `api.ts`, `operationsAlertsApi.ts`, `operationsHealthApi.ts` |
| `is_admin()` or `is_branch_operator(branch)` (AAL1) | `set_/clear_product_snooze`, `set_/clear_modifier_snooze`, `set_/clear_variant_snooze`, `request_branch_delivery_pause`, `cancel_branch_delivery_request`, `branch_reference_reveal` (9) | `opsApi.ts` |
| `is_admin()` or `is_call_center()` (AAL1) | `set_/clear_branch_delivery_pause`, `set_/clear_delivery_area_disabled`, `resolve_branch_delivery_request` (5) | `opsApi.ts` |
| `auth.uid()` only (customer-facing) | `place_customer_order`, `compute_campaign_discount` (2) | `api.ts`, `campaigns.ts` |
| none | `validate_coupon` (1) | `api.ts` |

The 16 `is_staff()` RPCs were checked for writes: none has `provolatile = 'v'`
except `lazywait_mapping_status`, and none matches
`insert into|update … set|delete from` in its body (the same regex matches
`set_payment_settings`, a known writer).

### Direct table and storage writes from the console

| Table | Operations (pinned `file:line`) | Write policy (`pg_policies`) |
| --- | --- | --- |
| `products` | insert, update, delete (`api.ts:1052-1063`) | `products_admin_write`: `is_admin()` |
| `categories` | insert, update, delete (`api.ts:1064-1066`) | `categories_admin_write`: `is_admin()` |
| `branches` | update (`api.ts:1067`), delete (`api.ts:1090`) | `branches_admin_write`: `is_admin()` |
| `branch_product_availability` | upsert (`api.ts:1097`) | `branch_product_availability_admin_write`: `is_admin()` |
| `app_settings` | update any column (`api.ts:1102`) | `app_settings_admin_update`: `is_admin()` |
| `coupons` | insert, update, delete (`api.ts:1041-1045`, `couponsApi.ts:304,315,382,406`) | `coupons_admin_all`: `is_admin()` |
| `campaigns` | insert, update, delete (`campaigns.ts:150-157`) | `campaigns_admin_*`: `is_admin()` |
| `loyalty_multipliers` | insert, update, delete (`loyaltyCampaignsApi.ts:79-93`) | `loyalty_multipliers_admin_*`: `is_admin()` |
| `homepage_banners` | insert, update, delete (`api.ts:1195-1199`) | `homepage_banners_admin_*`: `is_admin()` |
| `legal_documents` | update (`api.ts:1327`) | `legal_documents_admin_*`: `is_admin()` |
| `addresses` | insert, update, delete (`api.ts:1017-1030`, customer-owned) | `addresses_own_all`: `customer_id = auth.uid()` |
| `storage.objects` (`banner-images`, `product-images`) | upload, remove (`api.ts:1216-1224`, `:1279-1298`) | `*_admin_insert/update/delete`: bucket and `is_admin()` |

### Edge Functions invoked by the console

`whatsapp-test-config` (`api.ts:490`), `email-test-config` (`:525`),
`payment-test-config` (`:658`), `lazywait-catalog` (`:745`), `push-dispatch`
(`:993` order status, `:1347` test and broadcast), `staff-accounts`
(`staffAccountsApi.ts:34`), `admin-push-dispatch` (`adminPushApi.ts:120`).
Each requires AD server-side (Enumeration 1), matching the admin-only UI.

### P4: each representative write as each principal (clone)

Outcome `refused` = SQLSTATE 42501 at the gate; `passed` = the gate let the
call through (each attempt rolled back; a later `P0002` means "row not
found" after the gate).

| Action | customer aal1 | branch aal1 | call centre aal1 | accountant aal2 | admin aal1 | admin aal2 |
| --- | --- | --- | --- | --- | --- | --- |
| `set_product_snooze`, own branch | refused | passed | refused | refused | refused | passed |
| `set_product_snooze`, other branch | refused | refused | refused | refused | refused | passed |
| `set_branch_delivery_pause` | refused | refused | passed | refused | refused | passed |
| `request_branch_delivery_pause`, other branch | refused | refused | refused | refused | refused | passed |
| `branch_reference_reveal`, own-branch secret entry | refused | revealed | refused | refused | refused | revealed |
| `branch_reference_reveal`, other-branch entry | refused | refused | refused | refused | refused | revealed |
| `admin_set_order_status` | refused | refused | refused | refused | refused | passed (P0002) |
| `set_payment_settings` | refused | refused | refused | refused | refused | passed |
| `upsert_integration_settings` | refused | refused | refused | refused | refused | passed |
| `reorder_categories` | refused | refused | refused | refused | refused | passed |
| `requeue_lazywait_order` | refused | refused | refused | refused | refused | passed (P0002) |
| `adjust_loyalty_points` | refused | refused | refused | refused | refused | passed (P0001) |
| `operations_alert_settings_update` | refused | refused | refused | refused | refused | passed |
| `update products` (direct) | 0 rows | 0 rows | 0 rows | 0 rows | 0 rows | updated |
| `update app_settings` (direct) | 0 rows | 0 rows | 0 rows | 0 rows | 0 rows | updated |

Decision for item (2): **no console action has a server gate weaker than the
console's own UI gate.** Every admin-console write is `is_admin()` (role and
AAL2) on the server, which equals the UI's admin-only control behind the AAL2
`StaffMfaGate`; accountant writes are refused server-side as well as disabled
in the UI. The ops console's AAL1 access is the same on both sides, by design
(already recorded as F-DBM-13-004 and F-DBM-14-008). Two places where the
server is a convention rather than a barrier, both already recorded: the
per-size closing flag gates the console, not the RPC (CLAUDE.md §8 and
`set_variant_snooze` above), and `app_settings` is writable column by column
by an admin, so `set_payment_settings`'s stamp of `payment_updated_by` /
`payment_updated_at` can be overwritten directly (measured: an AAL2 admin set
both to another profile and a 2020 date; `audit_admin_table_change` still
records the real actor; the console never displays the field, and the mobile
app never selects it, `apps/mobile/src/lib/catalogSelect.ts:154`). Same class
as F-DBM-11-008; not raised again.

## Enumeration 3: every path out of the database

### The five functions that call `net.http_post`

| Function (effective definer) | Secrets read | Request it makes | Executable by |
| --- | --- | --- | --- |
| `invoke_lazywait_sync_processor` (`20260720120000_lazywait_sync_scheduler.sql:131-272`) | `integration_settings.secret_config->>'sync_trigger_secret'` (`lazywait` row) and Vault `lazywait_sync_project_url` | POST `<url>/functions/v1/lazywait-sync`, header `x-sync-secret` = the raw secret, body `{"limit":5}`, 140 s | owner, `service_role` |
| `invoke_payment_refund_processor` (`20261003120000_moyasar_only_payments.sql:449-…`) | `secret_config->>'refund_trigger_secret'` (`payment` row, only if enabled and provider `moyasar`), Vault `lazywait_sync_project_url` | POST `<url>/functions/v1/payment-refund`, header `x-refund-secret` raw, `{"limit":5}`, 100 s | owner, `service_role` |
| `invoke_account_deletion_processor` (`20260716180000_account_deletion_scheduler_job.sql`) | Vault `account_deletion_project_url`, `account_deletion_process_secret` | POST `<url>/functions/v1/account-delete-scheduler`, header `x-process-secret` raw, 10 s | owner, `service_role` |
| `invoke_admin_push_dispatch` (`20260928120000_admin_push_closure_notifications.sql:613-721`) | `app_settings.admin_push_enabled`; Vault `admin_push_dispatch_project_url`, `admin_push_dispatch_secret` (signs only) | POST `<url>/functions/v1/admin-push-dispatch`, headers nonce, timestamp, HMAC; body `{"mode":"queue"}`, 60 s; only when enabled and the queue holds work | owner, `service_role` |
| `invoke_operations_alert_dispatch` (`20260903130000_operations_alert_dispatch_scheduler.sql`) | `operations_alert_settings.external_dispatch_enabled`; Vault `operations_alert_dispatch_project_url`, `operations_alert_dispatch_secret` (signs only) | POST `<url>/functions/v1/operations-alert-dispatch`, nonce, timestamp, HMAC, 60 s; only when enabled and email rows are pending | owner, `service_role` |

**The database never calls a provider itself.** Every request goes to one of
the project's own Edge Functions at a URL held in Vault, which no client role
and not `service_role` can read (`vault.decrypted_secrets`: no privilege for
any of the three, part "tables"). The Lazywait token, Moyasar secret key,
Expo token, VAPID private key and SMTP password are used only inside Edge
Functions. What the database sends outward is a trigger credential: three raw
secrets and two HMACs (F-X07-004).

Callers of the drivers: only `cron.job` (12 jobs on the clone; the five
drivers are jobs 1, 2, 6, 8, 11, at every minute or every five minutes). A
catalog search for any function body that names `invoke_lazywait|payment|admin_push|operations_alert|account_deletion`
other than the drivers themselves returned no rows; no trigger calls a driver.
No database webhook (`supabase_functions`), `dblink` or `http` extension
exists in the chain.

### What a client can do to make the database reach out

Indirect only: a client writes a row that a cron-driven driver later acts on.

| Chain | Who can start it | Provider reached, with which stored key |
| --- | --- | --- |
| `orders` insert → trigger `set_orders_lazywait_initial_sync` → `claim_lazywait_sync_batch` → driver → `lazywait-sync` | any phone-verified customer, through `place_customer_order` (order caps `order_limit_open`, `order_limit_per_hour`, 1-100) | Lazywait, with `secret_config.api_token`; the customer's name, phone, address text and notes are in the payload (F-DBM-33-002) |
| `order_refunds` due → refund driver → `payment-refund` | a refund becomes due (`order_refund_due`), e.g. a cancelled paid order | Moyasar refund API, with the secret key |
| `branch_availability_events` / `branch_delivery_events` insert → triggers `admin_push_enqueue_availability` / `_delivery` → `admin_push_outbox` → driver | branch staff (snooze, AAL1), call centre (delivery pause, AAL1), admin | browser push services, with the VAPID private key, to every subscribed admin device (D-edges-3) |
| alert evaluator (cron) → `operations_alerts_outbox_for_event` → driver | no client directly; conditions such as failed POS syncs are caused by ordinary orders | the admin-configured SMTP host, with the stored password (F-X07-001) |
| `account_deletion_requests` → driver → scheduler → processor | a customer who passes re-verification | Supabase Auth admin API only |

### Probes

- **P1, drivers by client roles.** As `anon` and as `authenticated`, each of
  the five drivers: `refused 42501` (10 of 10).
- **P2, drivers as the cron owner, with the Lazywait row disabled.** With
  `integration_settings` `lazywait.enabled = false` and the Vault URLs and
  secrets seeded: `lazywait t`, `refund t`, `deletion t`, `adminpush_off f`,
  `alert_off f`. The queue then held exactly three requests:
  `…/functions/v1/lazywait-sync` (`Content-Type,x-sync-secret`, sentinel in
  header: `t`), `…/payment-refund` (`x-refund-secret`, `t`),
  `…/account-delete-scheduler` (`x-process-secret`, `t`). Neither the
  Lazywait-token sentinel nor the Moyasar-key sentinel appeared in any queued
  header or body (`f`, `f`). The first line is D-edges-2.
- **P3, who can feed the admin push queue.** With `admin_push_enabled = true`:
  branch staff at AAL1, five `set_product_snooze` / `clear_product_snooze`
  cycles on one product of its own branch: `admin_push_outbox rows|5|1` (five
  rows, one distinct text: "Item closed — <branch>" / "<product> was closed for
  30 minutes."). Call centre at AAL1, pause, clear, pause: 7 rows in all. Tags
  `product:<id>` ×5, `delivery:<id>` ×2. The customer at AAL1 was refused on
  every write that could arm or feed a driver: `admin_push_outbox` insert
  (no privilege; the probe's literal failed type checking first, 42804, and
  part "tables" shows `authenticated` holds nothing on the table),
  `app_settings.admin_push_enabled` (0 rows, 42501 raised by the probe),
  `branch_availability_events` and `branch_delivery_events` insert (42501),
  `operations_alert_settings` update (42501), `operations_alert_outbox` insert
  (42501), `integration_settings` update (42501), `set_product_snooze`
  (42501). The admin-push driver then queued one request with the three
  signature headers and no raw secret (`raw_secret_in_header f`).
- **P5, a customer order reaches the POS queue.** A phone-verified customer
  called `place_customer_order` (pickup, cash): the order row has
  `lazywait_sync_state = pending`; `claim_lazywait_sync_batch(5)` claimed 1;
  the driver then queued `…/functions/v1/lazywait-sync` with
  `Content-Type,x-sync-secret`. Rolled back.

## Phase 1 findings this part re-confirmed or rests on

| ID | How it shows up here |
| --- | --- |
| F-EFP-07-005, F-EFP-08-002 | `payment-initiate` and `payment-verify` accept staff JWTs through RLS; the only Edge Functions where a staff role reaches a customer's money path |
| F-EFP-07-004, F-EFP-08-004 | pre-authentication disclosure; D-edges-1 adds the third instance |
| F-X07-004, F-DBM-11-007, F-DBM-32-002 | three drivers send raw secrets (P2) |
| F-EFN-02-001, F-EFN-03-009 | the HMAC drivers' ten-minute replay window |
| F-DBM-13-004, F-DBM-14-008 | ops roles act at AAL1, including reveal (P4) |
| F-EFA-04-003 | `whatsapp-send-otp` and `-verify-otp` have no caller |
| F-X07-001 | the SMTP password follows an admin-set host |
| F-DBM-30 (catalog comment on `invoke_admin_push_dispatch`) | the driver comment says it raises on incomplete Vault; it records and returns |

## Draft findings

### D-edges-1 `lazywait-sync` tells an unauthenticated caller whether the POS integration is on and whether its trigger secret is set, before checking the secret

- Severity: low
- Aspect: X01 access control; X07 secrets (configuration disclosure)
- Where: supabase/functions/lazywait-sync/index.ts:33-52 (at `fe53628`); supabase/config.toml:32-33
- Effective: yes for the pinned source; the deployed version is unknown
- What is wrong: the function is `verify_jwt = false`. Before reading `x-sync-secret` it builds the service-role client, reads the `lazywait` row of `integration_settings` (secret columns included), and answers `200 {"status":"disabled","reason":"lazywait not enabled"}` when the row is missing or disabled, then `503 {"error":"sync trigger secret not configured"}` when the secret is blank, and only then `401`. Any internet caller can therefore tell three configuration states apart with one POST, and every anonymous POST costs a service-role read of the provider row. It is the same pattern Phase 1 recorded for `payment-refund` (F-EFP-07-004) and `payment-webhook` (F-EFP-08-004); this is the third shared-secret or token function with it, and the only one guarding the POS.
- Evidence: `:33` `const admin = adminClient();` `:34` `const cfg = await getProviderConfig(admin, 'lazywait');` `:35` `if (!cfg || !cfg.enabled) return json({ status: 'disabled', reason: 'lazywait not enabled' }, 200);` `:42-45` `if (!triggerSecret) { return json({ error: 'sync trigger secret not configured' }, 503); }` `:49-52` the constant-time compare and `401`. By contrast `lazywait-webhook/index.ts:52` and `whatsapp-webhook` answer 503 only for a missing secret, which the provider needs for its retry.
- How to reproduce or confirm: a Vitest case over the handler fakes with the `lazywait` row disabled, calling with no `x-sync-secret`: expect 401, observe 200 `disabled`. Or locally with `supabase functions serve`.
- Impact: reconnaissance only: an outsider learns whether orders are currently flowing to the POS and whether the trigger is configured. No order, token or secret is exposed, and no work is done without the secret.
- Confidence: confirmed by reading the pinned handler; not executed here.
- Suggested fix: check `x-sync-secret` first and answer one indistinguishable 401 for every unauthenticated state; consider the same ordering for the other two functions in the class.
- Live step implied: deploy of `lazywait-sync` (owner action, CLAUDE.md §5).

### D-edges-2 The POS cron driver ignores the integration's on/off switch, so a disabled Lazywait integration still receives the raw trigger secret every minute and the run ledger reads as healthy

- Severity: low
- Aspect: X01 paths out of the database; X09 reliability; X16 observability
- Where: supabase/migrations/20260720120000_lazywait_sync_scheduler.sql:131-272 (`public.invoke_lazywait_sync_processor`, the effective body); cron job `lazywait-sync` (`* * * * *`); supabase/functions/lazywait-sync/index.ts:35
- Effective: yes (the effective-schema body is the one queried on the clone)
- What is wrong: the driver's preflight checks that exactly one `lazywait` row exists, that `sync_trigger_secret` is non-blank and that the Vault URL exists, but never reads `enabled`. With the integration switched off it still POSTs to `lazywait-sync` every minute with the raw secret in `x-sync-secret`, where the function answers 200 `disabled`. The refund driver, written later in the same pattern, does check the switch (`20261003120000_moyasar_only_payments.sql`, `invoke_payment_refund_processor`: `if not coalesce(v_enabled, false) then return null;`). The ledger reconcile maps every 2xx to `success_2xx`, so `lazywait_sync_requests` records a disabled integration as a successful tick.
- Evidence: P2 on the clone: `select provider_type, provider_name, enabled from public.integration_settings` showed `lazywait|lazywait|f`; `select public.invoke_lazywait_sync_processor() is not null` returned `t`; `net.http_request_queue` row 1: `https://project.example/functions/v1/lazywait-sync|Content-Type,x-sync-secret|t`. The effective body reads `secret_config` (`select secret_config into v_secret_config from public.integration_settings where provider_type = 'lazywait';`) and no `enabled` column (searched: `enabled` does not occur in the function body; the same search finds it in `invoke_payment_refund_processor`).
- How to reproduce or confirm: on a clone, seed `sync_trigger_secret` and the Vault URL, leave `lazywait.enabled = false`, run the driver, read `net.http_request_queue`.
- Impact: while the POS integration is off (for example during an incident, or before go-live in a new project), 1,440 requests a day carry the reusable trigger secret into `net.http_request_queue` and the function logs, adding exposure to F-X07-004 for no work, and the cron health view reports success when nothing is being sent. No order is sent: the function stops at `:35`.
- Confidence: confirmed on the clone for the queued request; the ledger outcome follows from the reconcile `CASE` (`status_code between 200 and 299 then 'success_2xx'`) and was not executed, because the harness has no `net._http_response`.
- Suggested fix: add the `enabled` check to the driver's preflight, recording a distinct outcome such as `preflight_failed` / `integration_disabled`.
- Live step implied: a migration apply (owner action, named by version, CLAUDE.md §8).

### D-edges-3 A password-only branch or call-centre account can make every subscribed admin device alert again and again, with no rate limit

- Severity: low
- Aspect: X01 access control (AAL1 role reaching admin devices); X08 notifications
- Where: supabase/migrations/20260928120000_admin_push_closure_notifications.sql:304-357 (`admin_push_enqueue_availability`, trigger at :355), :359-402 (`admin_push_enqueue_delivery`, trigger at :403-405), :341 and :392 (`on conflict (source_table, source_id) do nothing`); public/sw.js:107-110
- Effective: yes (effective-schema bodies; reach today depends on `admin_push_enabled` and on admins having subscribed)
- What is wrong: each `closed` availability event and each `delivery_paused` event enqueues one admin push. The only de-duplication is per source row, and every close/reopen or pause/clear cycle creates a new source row, so the number of notices is bounded only by how fast the operator clicks. The service worker shows them with the subject `tag` and `renotify: true`, so each one re-alerts the device rather than silently replacing the last. The roles that can cause them, `branch_staff` (`is_branch_operator`) and `call_center` (`is_call_center`), sign in with email and password and no second factor.
- Evidence: P3 on the clone with `admin_push_enabled = true`: branch staff at AAL1 ran five snooze/clear cycles on one product of its own branch, giving `admin_push_outbox rows|5|1` (five rows, one distinct text, all tag `product:<id>`); call centre at AAL1 ran pause, clear, pause, giving 7 rows in all (two with tag `delivery:<id>`). `public/sw.js:109-110`: `tag: typeof payload.tag === 'string' ? payload.tag : undefined, renotify: typeof payload.tag === 'string' ? true : undefined,`. The driver drains the queue every minute (`cron.job` 11, `* * * * *`).
- How to reproduce or confirm: the P3 block in this file's method, on a clone.
- Impact: alert fatigue for administrators, and a nuisance channel for anyone holding a branch or call-centre password: every admin device buzzes for every cycle, and a real closure notice can be lost among repeats. The text is fixed copy built from branch and product names, so no free text reaches the lock screen by this path (unlike the scheduler path, F-EFN-02-001).
- Confidence: confirmed for the enqueue on the clone; how each browser treats `renotify` is from the Web Notifications API, not measured.
- Suggested fix: coalesce per `tag` within a window in the enqueue triggers (skip, or update the pending row, when one for the same subject is already pending or was sent in the last few minutes).
- Live step implied: a migration apply (owner action).

## What could not be verified

- Whether the hosted gateway enforces `verify_jwt` as `config.toml` says, and
  whether a still-valid legacy anon JWT (F-X07-007) would pass it: dashboard
  state, unknown. It would not reach data: every `verify_jwt = true`
  function either calls `getUser` or forwards the header to SQL that refuses
  `anon` (`place_customer_order` and the payment reads are not executable by
  or not visible to `anon`).
- Real `pg_net` grants and whether `service_role` can call `net.http_post`
  directly in Production (X07 Enumeration 3). Through the five drivers it
  can make the database send to the fixed Vault URLs only.
- Behaviour of the Edge Functions under real Supabase: handlers were read,
  not executed, in this part.

## Working-copy state observed

Between 21:50:41 and 21:50:50 UTC, while this part was running, 471 tracked
files in the working copy changed on disk (`git status --short | wc -l`
gives 472 including one untracked results file; `git diff --stat` reports
471 files, 22,957 insertions and 9,728 deletions). The diff is Prettier-style
reformatting (for example `.vscode/settings.json` collapses an array onto one
line), and it covers `src/`, `supabase/functions/`, `supabase/migrations/` and
`.github/workflows/`. This part made none of those changes: its only writes
were to the scratchpad, the clone `x01e_1` and this file. Nothing was reverted
here. Every citation above was therefore taken from `fe53628` itself (`git
show` or `git archive`), and `verify-coverage.mjs` will report `STALE LEDGER`
until the working copy is restored to the pinned tree.
