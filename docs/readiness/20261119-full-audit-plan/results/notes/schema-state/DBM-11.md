# Schema state: DBM-11

Every object the eight files create, alter, drop or grant on. "Effective" was
decided by grepping all of `supabase/migrations/` for later definitions of the
same object and then reading the catalog on a clone of `sma_chain_template`
(`audit_dbm_11_1`).

## 20260728120000_discounts_campaigns.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| table | `public.campaigns` | 29 | yes; later only gains index `campaigns_updated_by_idx` (20260810130000:90) |
| unique index | `campaigns_code_key` (partial, code not null) | 76 | yes |
| index | `campaigns_active_idx` | 79 | yes |
| index | `campaigns_branch_idx` | 81 | yes |
| trigger | `set_campaigns_updated_at` (BEFORE UPDATE, `set_updated_at`) | 84-87 | yes |
| table | `public.campaign_redemptions` | 93 | yes; later gains `campaign_redemptions_order_id_idx` (20260810130000:87) |
| index | `campaign_redemptions_campaign_idx`, `campaign_redemptions_user_idx` | 105, 107 | yes |
| unique index | `campaign_redemptions_order_uniq` | 111 | yes |
| RLS | enabled on both tables | 117, 161 | yes |
| grant | `revoke all` from anon, authenticated; `select` to anon, authenticated; `insert, update, delete` to authenticated (campaigns) | 119-121 | yes; clone shows no TRUNCATE, TRIGGER or REFERENCES for either role |
| grant | `revoke all`; `select` to authenticated (campaign_redemptions) | 163-166 | yes |
| policy | `campaigns_select_public` (anon, authenticated, select) | 126 | yes |
| policy | `campaigns_select_staff` | 137 | yes |
| policy | `campaigns_admin_insert`, `_update`, `_delete` | 143, 148, 154 | yes |
| policy | `campaign_redemptions_select_own_or_staff` | 169 | no: altered by 20260810130000:51 and 20261006120000 (initplan form `(select auth.uid())`) |
| function | `public.compute_campaign_discount(text, uuid, numeric, numeric, uuid)`, SECURITY DEFINER, STABLE, `search_path=public` | 191 | no: redefined by 20260920120000:121 |
| grant | revoke from public, anon; execute to authenticated | 322-325 | re-issued identically by 20260920120000:251-253; clone ACL authenticated, service_role |

Worked discount examples (executed on the clone as `authenticated`, effective
body; this file's body has identical arithmetic):

1. Pickup, percentage 15 percent, cap 20, subtotal 150.00, fee 0:
   150.00 x 15 / 100 = 22.50; least(22.50, cap 20.00) = 20.00; least(20.00,
   150.00) = 20.00. Returned 20.00, free_delivery false.
2. Delivery, free_delivery, minimum 50, subtotal 60.00, fee 12.00: discount =
   fee = 12.00, free_delivery true. With subtotal 40.00 it refuses ("below the
   campaign minimum"), discount 0.
3. Code ` fix30 ` (normalised to `FIX30`), fixed 30, subtotal 25.00:
   least(30.00, 25.00) = 25.00. Rounding check: percentage 12.5 on 33.333 ->
   subtotal rounded to 33.33 -> 33.33 x 12.5 / 100 = 4.16625 -> 4.17.

A combined coupon, loyalty and comp order cannot be built: the function does
not compose with coupons, loyalty or comp, and no order path calls it.

## 20260729090000_payment_refund_scheduler.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| extension | `pg_net` (schema extensions), `pg_cron` | 112-113 | yes |
| do block | refuses if `payment-refund-worker` exists | 115-122 | n/a (pre-check) |
| function | `public.expire_stale_order_refund_claims(interval)`, SECURITY DEFINER, `search_path=public` | 125 | yes (only definition) |
| update | `public.order_refunds` processing -> failed / lease_expired | 151 | inside the reaper |
| update | `public.orders.refund_state` processing -> failed (allowed by `enforce_refund_state_transition`) | 162 | inside the reaper |
| grant | reaper: revoke from public, anon, authenticated; execute to service_role | 177-180 | yes |
| function | `public.invoke_payment_refund_processor()`, SECURITY DEFINER, `search_path=public, vault, extensions, net` | 186 | no: redefined by 20261003120000 (provider gate `moyasar`) |
| grant | driver: revoke from public, anon, authenticated; execute to service_role | 264-267 | yes |
| cron | `payment-refund-worker`, `*/5 * * * *`, `select public.invoke_payment_refund_processor();` | 274 (unit the generator missed; the generator's line 106 is the rollback comment) | yes (clone `cron.job` shows it active) |
| do block | post-schedule verification | 283-313 | n/a |

Outbound request: `net.http_post` to `<lazywait_sync_project_url>/functions/v1/payment-refund`,
header `x-refund-secret` read from `integration_settings.secret_config`, body
`{"limit":5}`, timeout 100 s. Only service_role (and pg_cron as owner) can
cause it. Vault secret read: `lazywait_sync_project_url`.

## 20260729091000_caller_can_read_order_anon_revoke.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| grant | revoke execute on `public.caller_can_read_order(uuid)` from anon | 43 | yes; clone ACL authenticated, service_role; no later grant |
| do block | verification (anon no, authenticated yes) | 48-56 | n/a |

## 20260801120000_address_single_default.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| update | one-time normalisation of `public.addresses.is_default` | 45-55 | data write, ran once |
| function | `public.enforce_single_default_address()`, invoker, `search_path=public, pg_temp` | 60 | yes (only definition) |
| update | sibling demotion inside the trigger | 79 | runs under the caller's RLS |
| trigger | `trg_addresses_single_default` BEFORE INSERT OR UPDATE OF is_default | 92-97 | yes; fires last of six BEFORE triggers on addresses (alphabetical) |
| unique index | `addresses_one_default_per_customer` (partial) | 102 | yes |

## 20260801120100_checkout_session_address_fk_set_null.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| do block | drop and recreate the address FK as ON DELETE SET NULL; may drop NOT NULL | 100-203 | yes; clone shows `FOREIGN KEY (address_id) REFERENCES addresses(id) ON DELETE SET NULL` |
| alter table | `checkout_sessions` drop not null / add constraint (conditional) | 159, 166 | branch not taken on a clean chain |
| do block | column comment | 208-214 | yes |
| function | `public.guard_address_delete_live_checkout()`, invoker, `search_path=public, pg_temp` | 230 | yes (only definition) |
| trigger | `trg_addresses_guard_live_checkout` BEFORE DELETE | 275-280 | yes |
| index | `checkout_sessions_address_idx` (partial) | 285 | yes |

## 20260802120000_address_description_trim_all_whitespace.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.address_description_is_usable(text)`, SQL, IMMUTABLE | 51 | no: redefined by 20261005120000 (F-DBM-11-001) |

## 20260806120000_erasure_phone_normalization.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.normalize_ksa_e164(text)`, SQL, IMMUTABLE | 70 | yes (only definition) |
| grant | revoke from public, anon, authenticated; execute to service_role | 108-109 | yes |
| function | `public.anonymize_account_data(uuid)`, SECURITY DEFINER, `search_path=public` | 114 | no: redefined by 20260827110000 and 20260919120000 (phone logic kept) |
| update / delete | orders, addresses, push_devices, checkout_sessions, loyalty_transactions, otp_challenges, whatsapp_message_logs | 143-176 | inside the function |
| grant | revoke from public, anon, authenticated; execute to service_role | 196-197 | yes; clone ACL service_role only |
| grant | revoke update (phone_number) on `public.profiles` from authenticated | 210 | yes; clone `has_column_privilege` false, table-level UPDATE false |

## 20260806130000_admin_ranged_orders_and_stats.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.admin_list_orders_for_range(timestamptz, timestamptz, uuid, integer)`, SECURITY DEFINER, STABLE | 61 | yes (only definition) |
| grant | revoke from public, anon; execute to authenticated | 151-152 | yes |
| function | `public.admin_order_stats()`, SECURITY DEFINER, STABLE | 173 | yes (only definition) |
| grant | revoke from public, anon; execute to authenticated | 215-216 | yes |
| function | `public.admin_list_orders_with_items(integer)` | 247 | no: redefined by 20260821170000, 20260824130000 and 20261006120000 |

Gate: `is_staff()` is `current_app_role() in ('admin','accountant') and
jwt_has_aal2()` on the clone (last defined 20260810142000). All references in
the SECURITY DEFINER bodies of this package are schema-qualified, so the
`search_path=public` without `pg_temp` exposes no unqualified relation.
