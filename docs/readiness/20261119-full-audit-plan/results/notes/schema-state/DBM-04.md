# Schema state: DBM-04

Every object the nine DBM-04 files create, alter, drop or grant on, with the
migration that holds the effective definition. "Effective" was decided by
grepping all of `supabase/migrations/` for later definitions
(`grep -ln "function public.<name>\s*(" supabase/migrations/*.sql`, plus
`drop function if exists public.<name>`) and by reading the object on a clone
of `sma_chain_template` (`audit_dbm_04_1`, since dropped). The chain template
contains every repository file, including ones not applied in Production
(`20260929120000_db_advisor_hardening`, Moyasar files): effective here means
"last definition in the repository", not "live".

## Tables, columns, constraints, indexes

| Kind | Name | Defined at | Effective |
| --- | --- | --- | --- |
| table | `public.checkout_sessions` | 20260712160000:28 | yes (columns unchanged here; later files add indexes) |
| FK | `checkout_sessions.customer_id -> profiles` on delete cascade | 20260712160000:30 | yes |
| FK | `checkout_sessions.address_id -> addresses` | 20260712160000:36 | no: effective is on delete set null (later file; `checkout_session_address_fk_test.sql`) |
| FK | `checkout_sessions.order_id -> orders` on delete set null | 20260712160000:50 | yes |
| index | `checkout_sessions_customer_idx` | 20260712160000:56 | yes |
| index | `checkout_sessions_status_idx` | 20260712160000:57 | yes |
| unique index | `checkout_sessions_idem_idx` (customer_id, idempotency_key) where pending_payment | 20260712160000:59 | yes |
| trigger | `set_checkout_sessions_updated_at` | 20260712160000:63-66 | yes |
| RLS | enabled on `checkout_sessions` | 20260712160000:68 | yes |
| grant | revoke all from anon, authenticated; grant select to authenticated | 20260712160000:69-70 | yes (clone: authenticated SELECT only) |
| policy | `checkout_sessions_select_own` (authenticated, select, own or is_staff) | 20260712160000:73-76 | yes, rewritten for initplan (`(select auth.uid())`) by a later file |
| column | `payment_records.order_id` drop not null | 20260712160000:83 | yes |
| column + FK | `payment_records.checkout_session_id -> checkout_sessions` on delete cascade | 20260712160000:84-85 | yes (see F-DBM-04-001) |
| check | `payment_records_owner_ck` | 20260712160000:86-88 | yes |
| index | `payment_records_session_idx` | 20260712160000:89 | yes |
| unique index | `payment_records_one_active_session_idx` | 20260712160000:93 | yes |
| index | `orders_lazywait_ref_idx` | 20260712170000:395 | yes (present on clone) |
| columns | `app_settings.support_*` (10) | 20260714070000:12-22 | yes (10 present; table-level SELECT for anon and authenticated) |
| table | `public.push_devices` | 20260714090000:17 | yes |
| index | `push_devices_customer_idx`, `push_devices_active_promos_idx` | 20260714090000:30-31 | yes |
| trigger | `set_push_devices_updated_at` | 20260714090000:33-36 | yes |
| policy | `push_devices_select_own` (no role, select) | 20260714090000:49-51 | no: scoped to authenticated by 20260929120000 (unapplied in Production per CLAUDE.md §8) |
| policy | drop `push_devices_insert_own`, `push_devices_update_own` | 20260714090000:55-56 | yes (absent on clone) |
| policy | `push_devices_admin_select` | 20260714090000:59-61 | no: dropped later (absent on clone) |
| table | `public.notification_log` | 20260714090000:65 | yes (kind CHECK widened later; `notification_log_pos_sync_uq` added later) |
| trigger | `set_notification_log_updated_at` | 20260714090000:90-93 | yes |
| unique index | `notification_log_order_status_uq` | 20260714090000:98 | yes |
| policy | `notification_log_admin_select` (no role) | 20260714090000:106-108 | rewritten later; clone shows role authenticated |
| data | `integration_settings` push row sandbox -> expo | 20260714090000:209-252 | data write, one-time |
| check | `otp_challenges_purpose_check` (adds account_deletion) | 20260715120000:32-34 | yes (only definition; clone matches) |
| table | `public.account_deletion_requests` | 20260715120000:40 | yes |
| unique index | `account_deletion_requests_one_active` | 20260715120000:78 | yes |
| index | `account_deletion_requests_due_idx` | 20260715120000:86 | yes |
| trigger | `set_account_deletion_requests_updated_at` | 20260715120000:89-92 | yes |
| grant | revoke all from anon, authenticated; select to authenticated | 20260715120000:96-97 | yes |
| policy | `account_deletion_requests_select_own`, `..._staff_read` | 20260715120000:103-112 | yes (select_own rewritten for initplan) |
| trigger | `enforce_deletion_lock_orders`, `_checkout_sessions`, `_addresses`, `_push_devices` (before insert) | 20260715130000:68-86 | yes (all enabled `O`) |
| extension | `pg_net` (schema extensions), `pg_cron` | 20260716170000:10-11 | yes |

Table grants on the clone (information_schema.role_table_grants):
`push_devices` and `notification_log`: anon SELECT; authenticated SELECT,
INSERT, UPDATE, DELETE (no write policies, so RLS refuses writes). TRUNCATE,
TRIGGER and REFERENCES are absent on the clone because 20260929120000 revoked
them; that file is unapplied in Production, so the live grants are unknown
here and belong to that package and to §7.2.

## Functions

| Function | Defined here | Effective definition | SECURITY DEFINER / search_path | EXECUTE (clone) |
| --- | --- | --- | --- | --- |
| `compute_order_snapshot(uuid,uuid,order_type,jsonb,uuid,text,integer)` | 20260712160000:103 | 20260924120000_place_order_variant_availability | definer, public | service_role only |
| `insert_order_from_snapshot(uuid,jsonb,text,text,uuid)` | 20260712160000:298 | dropped 20260712170000:25 | definer, public | n/a |
| `insert_order_from_snapshot(uuid,jsonb,text,text,uuid,text)` | 20260712170000:27 | 20260921120000_loyalty_earn_snapshot_path | definer, public | service_role only |
| `begin_checkout_session(8 args)` | 20260712160000:406, 20260712170000:130 | 20260826110000_checkout_zero_total_idempotency | definer, public | authenticated, service_role (anon revoked with `public, anon`) |
| `tap_begin_session_attempt(uuid,text,integer)` | 20260712160000:489, 20260712170000:213 | dropped by 20261004120000_drop_tap_payment_rpcs | n/a | absent |
| `finalize_checkout_session(8 args)` | 20260712160000:576, 20260712170000:313 | **20260712170000** (this package; body diffed on clone, identical) | definer, public | service_role only |
| `register_push_device(text,text,text,boolean,boolean)` | 20260714090000:123 | **20260714090000** | definer, public | authenticated, service_role |
| `deactivate_push_device(text)` | 20260714090000:172 | 20260919120000 (owner-scoped) | definer, public | authenticated, service_role |
| `create_account_deletion_request(uuid,text)` | 20260715120000:124 | **20260715120000** | definer, public | service_role only |
| `claim_due_account_deletions(integer,integer)` | 20260715120000:181 | **20260715120000** | definer, public | service_role only |
| `anonymize_account_data(uuid)` | 20260715120000:228 | 20260919120000 | definer, public | service_role only |
| `has_active_account_deletion(uuid)` | 20260715130000:29 | **20260715130000** | definer, public, `language sql stable` | service_role only |
| `enforce_account_deletion_lock()` | 20260715130000:46 | **20260715130000** | definer, public | service_role only (trigger) |
| `verify_account_deletion_process_secret(text)` | 20260716160000:9 | **20260716160000** | definer, `public, vault, extensions` | service_role only |
| `handle_auth_user_phone_confirmed()` | revoke only, 20260714130000:38 | 20260827100000 (ACL kept) | definer, public | service_role only |
| `set_lazywait_initial_sync()` | revoke only, 20260714130000:41 | 20260827120000 (ACL kept) | invoker, public | service_role only |
| `stamp_payment_record_ts()` | revoke only, 20260714130000:44 | 20260712120000 (ACL kept) | invoker, public | service_role only |

## Worked orders

Settings for all three: `loyalty_enabled` true, `points_per_riyal` 1,
`discount_per_point` 0.10, `min_points_to_redeem` 100, `vat_percentage` 15.
Product 25.00 SAR. Branch delivery fee 10.00, minimum 0, one active zone
covering the address. Customer balance 200 points. Coupon `TEN`, percentage 10,
no minimum, no cap. Functions: this package's `compute_order_snapshot`
(20260712160000:103-288, run as `cos_dbm04`) and the hardening
`insert_order_from_snapshot` (20260712170000:27-124, run as `iofs_dbm04`).

1. **Pickup, 2 x 25.00, no coupon, no points.** Subtotal 2 x 25.00 = 50.00.
   Delivery 0. Coupon 0. Pre-loyalty 50.00. Total 50.00. VAT inclusive:
   50.00 - 50.00 / 1.15 = 50.00 - 43.478 = 6.52. Earned floor(50.00 x 1) = 50.
   Function: subtotal 50.00, fee 0.00, discount 0.00, loyalty 0.00, VAT 6.52,
   total 50.00, earned 50, redeemed 0. **Match.**
2. **Delivery, 1 x 25.00.** Subtotal 25.00, fee 10.00, total 35.00. VAT
   35.00 - 35.00 / 1.15 = 35.00 - 30.435 = 4.57 (rounded half up from 4.565).
   Earned 35 (this version earns on delivery; pickup-only came in
   20260907120000). Function: 25.00, 10.00, 0.00, 0.00, 4.57, 35.00, 35, 0.
   **Match.**
3. **Pickup, 2 x 25.00, coupon `ten`, 150 points requested.** Subtotal 50.00.
   Coupon 10% = 5.00. Pre-loyalty 50.00 - 5.00 = 45.00. Redeemed
   least(150, 200, floor(45.00 / 0.10) = 450) = 150; 150 >= 100 minimum.
   Loyalty discount least(150 x 0.10 = 15.00, 45.00) = 15.00. Total
   50.00 - 5.00 - 15.00 = 30.00. VAT 30.00 - 26.087 = 3.91. Earned 30. Code
   stored upper-cased `TEN`. Function: 50.00, 0.00, 5.00, 15.00, 3.91, 30.00,
   30, 150, `TEN`. **Match.** Inserting it: balance 200 - 150 + 30 = 80;
   redeem row -150 with balance_after 80 - 30 = 50; earn row +30 with
   balance_after 80; coupon usage 0 -> 1. Function: balance 80, ledger
   `redeem -150 / 50`, `earn 30 / 80`, usage 1, order `paid` with `paid_at`.
   **Match.** Comp member leg: not applicable, comp members do not exist in
   these versions (added 20260826090000).

Shortfall case (effective chain, F-DBM-04-002): balance 150, session redeems
150 (discount 15.00, total 35.00); a cash order then spends the 150; finalize
clamps the card order's deduction to least(150, 0) = 0 while its discount stays
15.00. Expected by the comment's own intent: deduction 150 or no discount.
Observed: deduction 0, discount 15.00.
