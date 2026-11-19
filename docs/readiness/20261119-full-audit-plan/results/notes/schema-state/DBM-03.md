# Schema state: DBM-03

Every object the eleven DBM-03 migrations create, alter, drop or grant on.
"Effective" was decided by grepping all of `supabase/migrations/*.sql` for later
definitions (`grep -ln "function public.<name>\s*(" supabase/migrations/*.sql`,
plus `drop function[^;]*public.<name>`), and for tables, policies, indexes and
triggers by reading the object back from a clone of `sma_chain_template`
(`audit_dbm_03_1`, dropped afterwards).

Prefix `M/` is `supabase/migrations/`.

## Functions

| Name | Defined here | Security, search_path | EXECUTE here | Effective definition |
| --- | --- | --- | --- | --- |
| `point_in_active_delivery_zone(uuid,float8,float8)` | `M/20260710120000_delivery_zones.sql:77` | definer, stable, `public, extensions` | revoke `public, anon`; grant `authenticated` | **Effective here** (only definition). Clone: anon NO, authenticated YES. |
| `set_branch_delivery_zone(uuid,jsonb,text,boolean)` | `M/20260710120000_delivery_zones.sql:103` | definer, `public, extensions`, gate `is_admin()` first | revoke `public, anon`; grant `authenticated` | **Effective here**. Executed on clone (accepts Polygon, rejects Feature and a collinear ring, repairs a bowtie). |
| `clear_branch_delivery_zone(uuid)` | `M/20260710120000_delivery_zones.sql:164` | definer, `public`, gate `is_admin()` first | revoke `public, anon`; grant `authenticated` | **Effective here**. No SQL test references it (grep of `supabase/tests`). |
| `place_order(uuid,order_type,jsonb,uuid,text,text,integer,uuid,text)` | `M/20260710120100_place_order_delivery_zone.sql:27` | definer, `public` | revoke `public, anon`; grant `authenticated` | Last defined `M/20260924120000_place_order_variant_availability.sql`; clone ACL `service_role` only. Not effective. |
| `upsert_integration_settings(text,text,boolean,jsonb,jsonb)` | `M/20260710140000_whatsapp_otp.sql:81`, `M/20260710160000_fix_whatsapp_login_review.sql:20`, `M/20260710170000_email_integration.sql:16` | definer, `public`, gate `is_admin()` first | revoke `public, anon`; grant `authenticated` | **Effective: `20260710170000`** (merge `secret_config`, six provider types). |
| `otp_begin_send(13 args)` | `M/20260710140000_whatsapp_otp.sql:156` | definer, `public` | revoke `public, anon, authenticated`; grant `service_role` | `M/20260831130000_otp_login_rate_limit.sql` (advisory lock, shared reservations). Not effective (F-DBM-03-002). |
| `otp_get_active_challenge(text,text,text)` | `M/20260710140000_whatsapp_otp.sql:202` | definer, `public` | service_role only | **Effective here** (F-DBM-03-001). |
| `otp_consume(uuid)` | `M/20260710140000_whatsapp_otp.sql:220` | definer, `public` | service_role only | **Effective here** (F-DBM-03-001). |
| `otp_increment_attempt(uuid)` | `M/20260710140000_whatsapp_otp.sql:231` | definer, `public` | service_role only | **Effective here** (F-DBM-03-001). |
| `mark_phone_verified(uuid,text)` | `M/20260710140000_whatsapp_otp.sql:247` | definer, `public` | service_role only | `M/20260827100000_comp_members_by_phone.sql` (adds `claim_comp_membership`). Not effective. |
| `record_whatsapp_message(8 args)` | `M/20260710140000_whatsapp_otp.sql:261` | definer, `public` | service_role only | **Effective here** (F-DBM-03-007). |
| `handle_new_user()` | `M/20260710150000_whatsapp_login.sql:22` | definer, `public` | none here | `M/20261005120000_server_input_bounds.sql`. Not effective. Clone ACL still includes anon and authenticated; a trigger function cannot be called directly, so no exposure (xref). |
| `handle_auth_user_phone_confirmed()` | `M/20260710150000_whatsapp_login.sql:46` | definer, `public` | none here | `M/20260827100000_comp_members_by_phone.sql`; EXECUTE hardened by `20260714130000`. Not effective. |
| `whatsapp_login_enabled()` | `M/20260710150100_whatsapp_login_status_rpc.sql:10`, `M/20260710160000_fix_whatsapp_login_review.sql:89` | definer, stable, `public` | revoke `public`; grant `anon, authenticated` | **Effective: `20260710160000`**. Clone ACL anon and authenticated YES (intended pre-login flag). |
| `claim_lazywait_sync_one(uuid)` | `M/20260710180000_lazywait_sync_one.sql:12` | definer, `public` | service_role only | `M/20261012120000_cancelled_orders_guard.sql`. Not effective. |
| `stamp_payment_record_ts()` | `M/20260712120000_tap_payments.sql:50` | invoker, `public` | none here | `M/20260714130000_trigger_function_execute_hardening.sql`. Not effective. |
| `tap_begin_payment_attempt(uuid,text,integer)` | `M/20260712120000_tap_payments.sql:71` | definer, `public` | service_role only | Redefined `20260724180000`, dropped `M/20261004120000_drop_tap_payment_rpcs.sql:92`. Not effective (F-DBM-03-008). |

## Tables, columns and constraints

| Object | Where | Effective state (clone) |
| --- | --- | --- |
| extension `postgis` in `extensions` | `delivery_zones.sql:16` | present |
| `branches.delivery_enabled`, `pickup_enabled`, `delivery_temporarily_closed`, `estimated_delivery_minutes` (+ CHECK) | `delivery_zones.sql:22-27` | present; read by every later `place_order` / `compute_order_snapshot` |
| `branch_delivery_zones` (FK `branch_id` cascade, `updated_by` → profiles set null; per-zone fee/min/ETA columns unread) | `delivery_zones.sql:30-47` | present; RLS on; anon and authenticated SELECT (table-level, includes `updated_by`, F-DBM-03-003); zone `delivery_fee`/`min_order`/`estimated_delivery_minutes` read by no migration (grep for `z.delivery_fee`, `z.min_order` returns nothing) |
| `profiles.phone_verified`, `phone_verified_at` | `whatsapp_otp.sql:12-13` | present; not in the authenticated UPDATE column list (clone: only `full_name`, `email`) |
| `otp_challenges` | `whatsapp_otp.sql:19-37` | present; RLS on, zero policies, no anon/authenticated grants; purpose CHECK widened by `20260715120000:32-33`; aged rows swept by `20260911120000` |
| `whatsapp_message_logs` | `whatsapp_otp.sql:52-63` | present; RLS on; authenticated SELECT via `is_staff()`; no age-based sweep (F-DBM-03-007) |
| `integration_settings_provider_type_check` | `whatsapp_otp.sql:75-77`, then `email_integration.sql:10-12` | **effective: `email_integration.sql`** (`payment, sms, push, lazywait, whatsapp, email`) |
| seed row `integration_settings('whatsapp')` | `whatsapp_otp.sql:135-147`, merged `whatsapp_login.sql:72-78` | clone: present, disabled |
| seed row `integration_settings('email')` | `email_integration.sql:74-80` | clone: present, disabled |
| `payment_records` Tap columns (`mode` + CHECK, `reference_*`, `checkout_url`, timestamps, `failure_*`, `card_scheme`, `card_last_four`) | `tap_payments.sql:19-33` | present |
| `homepage_banners` | `homepage_banners.sql:17-32` | present; RLS on; anon SELECT; authenticated SELECT/INSERT/UPDATE/DELETE; `updated_by` never written (F-DBM-03-004) |
| storage bucket `banner-images` (public, 5 MB, jpeg/png/webp) | `homepage_banners.sql:89-95` | not modelled in the harness; later referenced by `20261005120000:99` |
| `legal_documents` + nine seed rows | `legal_documents.sql:18-32`, `:74-268` | present; clone holds the nine rows at version `1.0` (F-DBM-03-004, F-DBM-03-006) |

## Indexes

All present on the clone as written: `bdz_branch_active_idx`, `bdz_polygon_gist`,
`bdz_one_active_per_branch` (partial unique `where is_active`),
`otp_challenges_lookup_idx`, `otp_challenges_expires_idx`,
`whatsapp_message_logs_phone_idx`, `whatsapp_message_logs_created_idx`,
`payment_records_one_active_idx` (partial unique `where status = 'initiated'`),
`payment_records_ref_txn_idx`, `homepage_banners_active_idx`. Later
`20260810130000` adds `*_updated_by_idx` on the three `updated_by` columns.

## Policies

| Policy | Where | Effective |
| --- | --- | --- |
| `bdz_select_public` (`is_active or is_staff()`, anon + authenticated) | `delivery_zones.sql:66-67` | Dropped by `20260810143000:64`, replaced by `bdz_select_active_public` (`is_active`) and `bdz_select_inactive_staff` (`not is_active and is_staff()`, authenticated). Not effective. |
| `whatsapp_message_logs_staff_read` | `whatsapp_otp.sql:71-72` | **Effective here** |
| `homepage_banners_select_public`, `_select_staff`, `_admin_insert`, `_admin_update`, `_admin_delete` | `homepage_banners.sql:54-83` | **Effective here** (clone listing matches) |
| `banner_images_admin_insert`, `_admin_update`, `_admin_delete` on `storage.objects` | `homepage_banners.sql:105-118` | Not readable in the harness; `20261005120000:374-381` adds `banner_images_admin_delete_select` beside them (F-DBM-03-005). Effective as written, presumably. |
| `legal_documents_select_public`, `_select_staff`, `_admin_insert`, `_admin_update`, `_admin_delete` | `legal_documents.sql:49-68` | **Effective here** |

## Triggers

All present on the clone: `set_branch_delivery_zones_updated_at`,
`set_otp_challenges_updated_at`, `set_homepage_banners_updated_at`,
`set_legal_documents_updated_at` (all `set_updated_at()`),
`stamp_payment_record_ts` on `payment_records`, and `on_auth_user_phone_confirmed`
on `auth.users` (`after update of phone_confirmed_at`, `when old is null and new
is not null`).

## Money path: worked orders for `place_order` as defined in `20260710120100`

Method: the body at `20260710120100_place_order_delivery_zone.sql:27-331` was
installed on the clone as `public.place_order_dbm03` and called as a customer
(`test.auth_uid`). Settings on the clone: VAT 15, `discount_per_point` 0.10,
`points_per_riyal` 1, loyalty on, `min_points_to_redeem` 100, cash only.
Branch 1: `delivery_fee` 15.00, `min_delivery_order` 40.00, one active zone
drawn through `set_branch_delivery_zone` (lng 46.6-46.8, lat 24.6-24.8).
Products: P3 12.00, P4 6.00. VAT is extracted from a VAT-inclusive total:
`vat = round(total - total / 1.15, 2)`.

1. **Pickup**, 2 x P3 + 1 x P4. Subtotal 24.00 + 6.00 = 30.00; fee 0; no
   discount; total 30.00; VAT 30.00 - 26.0870 = 3.9130 → 3.91; points earned
   floor(30.00 x 1) = 30. **Returned:** subtotal 30.00, VAT 3.91, total 30.00,
   earned 30, method `cash`. Match.
2. **Delivery**, 4 x P3, address inside the zone. Subtotal 48.00 ≥ minimum
   40.00; fee 15.00; total 63.00; VAT 63.00 - 54.7826 = 8.2174 → 8.22; earned
   63 (15 of them on the fee, F-DBM-03-009). **Returned:** 48.00 / 15.00 /
   VAT 8.22 / 63.00 / 63. Match. A point on the zone's south edge (lat 24.6)
   was accepted (ST_Covers, boundary inclusive); a point at lat 21.5 raised
   `outside this branch delivery area`; 3 x P3 (36.00) raised `below the
   branch delivery minimum of 40.00`; branch 2 (no zone) raised `Delivery area
   is not configured`.
3. **Pickup with coupon and loyalty**, 4 x P3 + 2 x P4, coupon `AUDIT10`
   (percentage 10, limit 5), 200 points requested, balance 150. Subtotal 48.00
   + 12.00 = 60.00; coupon 10% = 6.00; pre-loyalty 54.00; redeemable
   min(200, 150, floor(54.00 / 0.10) = 540) = 150 ≥ 100; loyalty discount
   min(round(150 x 0.10, 2) = 15.00, 54.00) = 15.00; total 60 - 6 - 15 = 39.00;
   VAT 39.00 - 33.9130 = 5.0870 → 5.09; earned floor(39.00) = 39; new balance
   150 - 150 + 39 = 39; redeem row `balance_after` 39 - 39 = 0, earn row
   `balance_after` 39. **Returned:** 60.00 / 6.00 / 15.00 / VAT 5.09 / 39.00,
   `coupon_code AUDIT10`, earned 39, redeemed 150; profile balance 39; ledger
   rows `redeem -150 → 0`, `earn 39 → 39`; coupon `usage_count` 1. Match.

**Comp member:** not applicable to this definition. Comp members were
introduced by `20260826090000`/`20260826100000`; this body has no comp branch,
so a comped customer paid the full total under it.
