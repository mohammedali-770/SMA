# Schema state: DBM-01 (migrations 20260707120000 to 20260707121300)

Method. For every object these fourteen files create, alter, drop or grant on,
all 162 files in `supabase/migrations/` were searched for a later definition
(`create or replace function public.<name>(`, `drop function`, `policy <name>`,
`trigger <name>`, `index <name>`, `alter|drop table public.<name>`,
`type public.<name>`). The result was then checked against the catalog of
`audit_dbm_01_1`, a clone of `sma_chain_template` (the whole chain applied
locally). "Effective here" means the definition in this package is still the
one in force at the end of the chain. The chain includes the unapplied
`20260824100000_moyasar_payment_provider.sql`, so the local end state can differ
from Production wherever that file touches an object.

## Functions

| Function | Defined at | Effective here? | Last definition / note |
| --- | --- | --- | --- |
| `set_updated_at()` | 20260707120000:35 | no | 20260709120000 pins `search_path = public`; invoker, trigger-only |
| `current_app_role()` | 20260707120100:69 | yes (body) | body unchanged; EXECUTE revoked from public, anon, authenticated at 20260810143000:89 (clone ACL: `service_role` only) |
| `is_admin()` | 20260707120100:76 | no | 20260810142000: role `admin` **and** `jwt_has_aal2()` (read with `pg_get_functiondef`) |
| `is_staff()` | 20260707120100:84 | no | 20260810142000 (AAL2 added) |
| `handle_new_user()` | 20260707120100:94 | no | 20261005120000_server_input_bounds |
| `validate_coupon(text, numeric)` | 20260707120400:46 | no | 20260920120000; grant still `authenticated` only (F-DBM-01-011, F-DBM-01-012) |
| `set_order_number()` | 20260707120500:73 | no | 20261006120000 (Riyadh year) (F-DBM-01-007) |
| `place_order` 6 args | 20260707120700:15 | no | dropped 20260707120800:19 |
| `place_order` 7 args | 20260707120800:21 | no | dropped and recreated 20260707120900:58-59 |
| `place_order` 7 args (ledger) | 20260707120900:59 | no | dropped 20260707121400:19; effective is the 9-arg body last written by 20260924120000; its ACL in the clone is `service_role` only |
| `adjust_loyalty_points(uuid, integer)` | 20260707120800:256 | no | dropped 20260707120900:307 |
| `adjust_loyalty_points(uuid, integer, text)` | 20260707120900:310 | **yes** | no later definition anywhere; ACL `authenticated`, `service_role`; gate `is_admin()` is now AAL2 (F-DBM-01-013 on live drift) |
| `list_integration_settings()` | 20260707121000:55 | **yes** | no later definition; ACL `authenticated`; gate `is_admin()` before the read |
| `upsert_integration_settings(...)` | 20260707121000:87 | no | 20260710170000 (secret merge `old || new`; `public_config` still replaced whole, and the only caller, `src/lib/api.ts:458-464`, always sends it) |
| `confirm_order_payment(...)` | 20260707121300:75 | no | 20261003120000 (already-paid refusal added; F-DBM-01-001 and -002 persist) |
| `record_order_sync(...)` | 20260707121300:130 | **yes** | no later definition; ACL `service_role` only; no call site (F-DBM-01-008) |

All SECURITY DEFINER functions here pin `search_path = public`. Every client
grant names `public, anon` in the revoke (20260707120400:106,
20260707120700:197-198, 20260707120800:247-248 and :278,
20260707120900:301-302 and :341, 20260707121000:141-143,
20260707121300:123 and :158), so the `revoke ... from public` trap in
CLAUDE.md §8 does not apply.

## Types

| Type | Defined at | Effective state (clone) |
| --- | --- | --- |
| `user_role` | 20260707120000:12 | `customer, admin, accountant, branch_staff, call_center` (values added 20260820100000) |
| `order_status` | :15 | unchanged |
| `order_type` | :19 | unchanged |
| `payment_status` | :23 | unchanged, still `pending, paid` only |
| `sync_status` | :27 | unchanged; superseded in use by `orders.lazywait_sync_state` |
| `coupon_type` | :30 | unchanged |

## Tables, RLS, grants

| Table | Created at | RLS | Effective grants to anon / authenticated (clone) | Later changes |
| --- | --- | --- | --- | --- |
| `profiles` | 20260707120100:5 | on | authenticated: SELECT; UPDATE (`full_name`, `email`) | `phone_number` UPDATE revoked 20260806120000:210; altered later (latest by grep 20260710140000) |
| `branches`, `categories`, `products`, `modifier_groups`, `modifiers`, `product_modifier_groups`, `branch_product_availability` | 20260707120200:8-97 | on (loop :113-128) | anon: SELECT; authenticated: SELECT, INSERT, UPDATE, DELETE; no TRUNCATE (checked for `profiles`, `coupons`, `app_settings`) | `*_select_public` policies on four tables replaced by `*_select_active_public` + `*_select_inactive_staff` (20260810143000); `*_admin_write` (FOR ALL, `is_admin()`) still effective from :122-126 |
| `addresses` | 20260707120300:5 | on | authenticated: SELECT, INSERT, UPDATE, DELETE | `addresses_own_all` rewritten for initplan (20260810130000); `addresses_staff_read` effective from :43 |
| `coupons` | 20260707120400:7 | on | authenticated: all four (policy `coupons_admin_all`, effective from :36) | none found |
| `orders` | 20260707120500:12 | on | authenticated: column SELECT only (27 columns; no `customer_phone`, `customer_name`, `coupon_code`, `customer_id`) | table grant replaced by column grants (20260724200000, 20260922120000); UPDATE(status) revoked 20260724200000:57; `orders_admin_update` still listed (F-DBM-01-009); `orders_select_own_or_staff` rewritten (20261006120000) |
| `order_items`, `order_item_modifiers` | :47, :60 | on | authenticated: SELECT | policies now use `caller_can_read_order` (20260724200000) |
| `app_settings` | 20260707120600:8 | on | anon: SELECT; authenticated: SELECT, UPDATE (policy `app_settings_admin_update`, effective from :43) | many columns added later (latest by grep 20261005120000) |
| `loyalty_transactions` | 20260707120900:21 | on | authenticated: SELECT | type CHECK widened later (20260909120000, 20260918120000); select policy rewritten 20261006120000 |
| `integration_settings` | 20260707121000:17 | on, **0 policies** | none | rows and columns extended 20260710140000, 20260710170000 |
| `payment_records` | 20260707121300:13 | on | authenticated: SELECT (policy `payment_records_staff_read`, effective from :43) | columns added by later payment migrations |
| `integration_sync_logs` | 20260707121300:47 | on | authenticated: SELECT (policy effective from :66) | none to the table definition found |

Sequence `order_number_seq` (20260707120500:10): still used by the effective
`set_order_number`. It is not transactional, so a rolled-back order still
consumes a number (seen locally: numbers 4-9 used by three rolled-back runs).

## Triggers

All created here and still present in the clone: `set_profiles_updated_at`,
`on_auth_user_created` (on `auth.users`), `set_addresses_updated_at`,
`set_coupons_updated_at`, `set_orders_number`, `set_orders_updated_at`,
`set_app_settings_updated_at`, `set_integration_settings_updated_at`,
`set_payment_records_updated_at`, and the six `set_<t>_updated_at` triggers
created by the loop at 20260707120200:100-110. All are BEFORE ROW except
`on_auth_user_created` (AFTER INSERT); none recurse.

## Indexes

Still present in the clone: `products_category_id_idx`, `modifiers_group_id_idx`,
`pmg_group_id_idx`, `bpa_product_id_idx`, `addresses_customer_id_idx`,
`orders_created_at_idx`, `order_items_order_id_idx`,
`order_item_modifiers_item_idx`, `loyalty_tx_profile_idx`, `loyalty_tx_order_idx`,
`loyalty_tx_one_earn_per_order` (partial unique, `type = 'earn'`),
`orders_branch_created_idx`, `orders_status_created_idx`,
`orders_customer_created_idx`, `orders_lazywait_order_id_idx`,
`products_active_sort_idx`, `categories_active_sort_idx`,
`payment_records_order_idx`, `payment_records_status_idx`,
`payment_records_provider_ref_idx` (partial unique), and the three
`integration_sync_logs_*` indexes.

Dropped: `orders_customer_id_idx`, `orders_branch_id_idx`, `orders_status_idx`
(20260707121200:25-27, prefixes of the composites); `orders_sync_queue_idx`
(20260902120000:90).

## Data written by these files

- `app_settings` singleton row (20260707120600:30, `on conflict do nothing`).
- Four `integration_settings` placeholder rows (20260707121000:41-46, `on conflict do nothing`).
- `orders` added to publication `supabase_realtime` when it exists (20260707121100:11-21); a no-op locally.

## Recorded fingerprints

docs/MIGRATIONS.md:1654-1667 record a `skel` fingerprint (MD5, first 12 hex, of
the SQL with `--` comments, all whitespace and semicolons removed, lowercased;
definition at docs/MIGRATIONS.md:1628-1633). Recomputed on that basis for all
fourteen files: every value matches (`01a3c9ac0bcd`, `4dc9d2ad19fc`,
`acd08850cca1`, `64c077d4657d`, `e13b80a53a31`, `73feb7b2d8b9`,
`fa291a8ee930`, `7058bd13c211`, `f2f4ee1bbbfa`, `91c01c701245`,
`19a5efeb35a0`, `20ad6abf51b4`, `ca6c3c095d24`, `1db8e3d07cf3`). The live-side
columns (rows 8-10: no live row for 120700 and 120800, a different edition for
120900) were not checked; that is Phase 7.

## Worked orders (§5.2 money path)

Fixtures on `audit_dbm_01_2` (bootstrap plus these files only): branch with
delivery fee 15.00 and delivery minimum 30.00; product A 25.00; product B 12.50
with one modifier +3.00; VAT 15 (default); `points_per_riyal` 1,
`discount_per_point` 0.10, `min_points_to_redeem` 100 (defaults); customer
balance 500; coupon `PCT10` (percentage 10, max 20.00, limit 100). Each run in a
transaction rolled back afterwards, as `authenticated` with the customer's id
in `request.jwt.claim.sub`.

- **W1 pickup**: 2 x A + 1 x (B + modifier). Subtotal 2 x 25.00 + 15.50 = 65.50.
  Fee 0. Total 65.50. VAT = round(65.50 - 65.50 / 1.15, 2) = round(65.50 -
  56.9565, 2) = 8.54. Points earned (v2, v3) floor(65.50 x 1) = 65.
- **W2 delivery**: 1 x A + 1 x B. Subtotal 37.50, at least the 30.00 minimum.
  Fee 15.00. Total 52.50. VAT = round(52.50 - 45.6522, 2) = 6.85. Earned 52.
- **W3 delivery, coupon and loyalty** (same cart as W1, code typed `pct10`):
  coupon discount round(65.50 x 10 / 100, 2) = 6.55 (under the 20.00 cap).
  Pre-loyalty 65.50 + 15.00 - 6.55 = 73.95. v1 has no loyalty: total 73.95,
  VAT round(73.95 - 64.3043, 2) = 9.65. v2 and v3, 200 points requested:
  redeemed = least(200, 500, floor(73.95 / 0.10) = 739) = 200, at least the
  minimum of 100; discount 200 x 0.10 = 20.00. Total 73.95 - 20.00 = 53.95.
  VAT round(53.95 - 46.9130, 2) = 7.04. Earned floor(53.95) = 53. Coupon code
  stored upper-cased as `PCT10`; `usage_count` 0 to 1.
- **Comp member**: not applicable to these definitions; `comp_members` is
  created by 20260826090000.

Observed, all three definitions: W1 65.50 / 8.54, W2 52.50 / 6.85, item
`line_total` sums 65.50 and 37.50. W3: v1 73.95 / 9.65; v2 and v3 53.95 / 7.04
with loyalty discount 20.00. Balance after W1-W3 in one transaction: 500 + 65 +
52 - 200 + 53 = 470 (v2 and v3). v3 ledger rows: `earn 65` (after 565),
`earn 52` (617), `redeem -200` (417), `earn 53` (470), which reconcile row to
row. Every observed figure matched the hand arithmetic.

`validate_coupon` (20260707120400): exercised inside W3 (percentage branch,
6.55). Fixed branch by hand: a `fixed` 5.00 coupon on 65.50 gives
least(5.00, 65.50) = 5.00; on a 3.00 subtotal it gives least(5.00, 3.00) = 3.00
(line 101).
