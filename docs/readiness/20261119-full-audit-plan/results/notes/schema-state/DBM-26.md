# Schema state: DBM-26

Every object the three files create, alter, drop or grant on. "Effective" was
decided by grepping all of `supabase/migrations/*.sql` for later definitions
(`grep -ln "function public.<name>(" supabase/migrations/*.sql`; the same
command finds the known positive 20260924120000 for `place_order`), then
checked on a clone of `sma_chain_template` (`pg_proc.proacl`, `proconfig`,
`pg_policies`, `information_schema.role_table_grants`).

| Kind | Name | File:line | Effective here? |
| --- | --- | --- | --- |
| check constraint | `loyalty_transactions_type_check` (earn, redeem, adjustment, expire, earn_pending) | 20260918120000:58-62 | Yes. Earlier: 20260909120000:77-80. Later files only assert it (20260921120000:77). |
| comment | on that constraint | 20260918120000:64-65 | Yes. |
| function (plpgsql) | `public.place_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)`, SECURITY DEFINER, search_path pinned | 20260918120000:70-596 | No. Superseded by 20260924120000:101, which keeps the `earn_pending` write (:643-648). ACL on the chain: service_role and owner only. prosrc md5 `1c854febfa23` (24 827 chars), functiondef md5 `bfd3f1f423e6`, both as ledger row 92 records. |
| function (plpgsql) | `public.admin_set_order_status(uuid, order_status)`, SECURITY DEFINER, search_path pinned, gate `is_admin()` first | 20260918120000:601-798 | Yes, last of three definitions (20260724200000, 20260810100000, this). ACL: authenticated, service_role, owner; no anon. prosrc md5 `4d8b428ae290` (8 326 chars), as row 92. |
| do block | self-verification | 20260918120000:806-906 | Ran once at apply. See F-DBM-26-002. |
| function (plpgsql) | `public.anonymize_account_data(uuid)`, SECURITY DEFINER, search_path pinned | 20260919120000:27-141 | Yes, last of four (20260715120000, 20260806120000, 20260827110000, this). ACL: service_role and owner only. prosrc md5 `c44b5c79be74` (4 504), as row 94. |
| function (plpgsql) | `public.deactivate_push_device(text)`, SECURITY DEFINER, search_path pinned | 20260919120000:162-181 | Yes, last of two (20260714090000, this). ACL: authenticated, service_role. prosrc md5 `1836af394523` (450). |
| revoke | INSERT, UPDATE, DELETE from anon on branches, categories, products, product_variants, modifiers, modifier_groups, product_modifier_groups, branch_product_availability, branch_modifier_availability, notification_log, push_devices | 20260919120000:195-205 | Yes. On the chain anon holds only SELECT on these (and on seven other catalog tables). |
| alter function | `public.loyalty_next_expiry_on(date, integer, integer, integer)` set search_path = public | 20260919120000:215 | Yes. Invoker; ACL still includes PUBLIC and anon (pure date helper). |
| alter function | `public.set_loyalty_expiry_next_run()` set search_path = public | 20260919120000:216 | Yes. Invoker trigger function; ACL includes PUBLIC and anon on the chain (`grep` of 20260929120000 finds no reference to it). Calling a trigger function directly raises, so the grant is inert. |
| function (plpgsql) | `public.admin_coupon_usage_counts()`, SECURITY DEFINER, search_path pinned, gate `is_admin()` first | 20260919120000:238-263 | Yes, only definition. prosrc md5 `dcc0e74f83fe` (459). |
| revoke / grant | ALL from public, anon; EXECUTE to authenticated | 20260919120000:265-266 | Yes. Measured: anon `42501 permission denied`, non-admin authenticated `42501 Only admins may read coupon usage`. |
| comment | on `admin_coupon_usage_counts` | 20260919120000:268-269 | Yes. |
| do block | self-verification | 20260919120000:277-364 | Ran once. Source-level only (F-DBM-26-007). |
| function (plpgsql) | `public.validate_coupon(text, numeric)` returns table(valid, code, type, value, discount_amount, message), stable, SECURITY DEFINER, search_path pinned | 20260920120000:55-116 | Yes, last of two (20260707120400, this). prosrc md5 `0e9c1d0f364f` (2 196), as row 95. Called with `select * into` by the effective `place_order` and `compute_order_snapshot` (20260924120000:434, :907), which read only `valid`, `message`, `discount_amount`. |
| revoke / grant | ALL from public, anon; EXECUTE to authenticated | 20260920120000:118-119 | Yes. anon refused on the clone. |
| function (plpgsql) | `public.compute_campaign_discount(text, uuid, numeric, numeric, uuid)`, stable, SECURITY DEFINER, search_path pinned | 20260920120000:121-249 | Yes, last of two (20260728120000, this). prosrc md5 `ae56104124a9` (4 670), as row 95. |
| revoke / grant | ALL from public, anon; EXECUTE to authenticated | 20260920120000:251-254 | Yes. |
| do block | self-verification with rolled-back coupon fixtures | 20260920120000:273-365 | Ran once. Writes `ZZPROMOVERIFY`/`ZZPROMOFUTURE` inside a sub-transaction aborted by `ROLLBACK_PROBE`; survival checked after. Sound. |

File fingerprints recomputed on the pinned tree: sha256 `19a2fb4978c5`
(20260918120000, 906 lines / 43 355 bytes), `4c030fa13924` (20260919120000),
`45f8ee28461f` (20260920120000); all three match ledger rows 92, 94, 95.

## Money path: worked orders against 20260918120000's `place_order`

Installed this file's `place_order` in a rolled-back transaction on the clone.
Settings from the seed: `discount_per_point` 0.10, `points_per_riyal` 1,
`min_points_to_redeem` 100, `vat_percentage` 15 (VAT-inclusive),
`loyalty_pickup_only` true, cash only. Products: Beef 32.00, Chicken 27.00,
Fries 12.00, Cola 6.00. Branch 001: fee 15.00, delivery minimum 40.00.
Customer balance 200 before each.

**A. Pickup, cash, nothing else.** 2 x 32.00 + 1 x 12.00 = 76.00 subtotal;
fee 0; discount 0; total 76.00; VAT = round(76 - 76/1.15, 2) = round(9.913, 2)
= 9.91. Eligible 76.00, multiplier 1, earn base 76.00, clamp 76.00, points
floor(76.00) = 76, recorded `earn_pending 76`, balance unchanged at 200.
Clone: 76.00 / 0.00 / 9.91 / 76.00 / 76 earned. Matches.

**B. Delivery, cash, 150 points requested.** 27.00 + 12.00 + 6.00 = 45.00
(above the 40.00 minimum); fee 15.00; channel gate false (pickup only), so no
redemption and no earn; total 60.00; VAT = round(60 - 60/1.15, 2) =
round(7.826, 2) = 7.83; points 0; request silently ignored. Clone: 45.00 /
15.00 / 0 / 0 / 7.83 / 60.00 / 0 earned / 0 redeemed. Matches.

**D. Pickup, coupon SEEDPCT15 (15%), 150 points, not comped.** Subtotal 76.00;
coupon = round(76 x 15 / 100, 2) = 11.40; pre-loyalty 64.60; redeemed =
least(150, 200, floor(64.60 / 0.10) = 646) = 150 (at least 100); loyalty
discount = least(15.00, 64.60) = 15.00; total = 76.00 - 11.40 - 15.00 =
49.60; VAT = round(49.60 - 49.60/1.15, 2) = round(6.4696, 2) = 6.47. Earn
base = 76.00 - round(26.40 x 76/76, 2) = 49.60, clamp least(49.60, 49.60),
points floor(49.60) = 49. Balance 200 - 150 = 50; ledger `redeem -150 (50)`,
`earn_pending 49 (50)`; coupon usage 0 -> 1. After preparing, ready,
delivered as an AAL2 admin: `earn 49 (99)`, balance 99. Clone: all identical.

**C. Pickup, comp member, coupon SEEDPCT15 and 150 points requested.** 2 x
32.00 = 64.00; comped, so the coupon is skipped (no usage burned) and so is
redemption; total 64.00 becomes comp amount 64.00 and total 0.00; VAT 0.00;
points 0 (`not v_is_comp` guard and clamp to 0); `payment_status 'paid'`,
`paid_at` set, `coupon_code` null; balance unchanged at 200. Clone: 64.00 /
0 / 0 / 0.00 / 0.00 / paid / comped / 64.00 / no coupon / 0 / 0. Matches.

## Money path: validate_coupon arithmetic (20260920120000)

Percentage: round(subtotal x value / 100, 2), capped by `max_discount_amount`,
then by the subtotal (order D: 11.40). Fixed: value, capped likewise. A NULL
`min_order_amount` makes `subtotal < NULL` NULL, so the minimum is skipped,
which is the intended "no minimum" reading. Unchanged from 20260707120400 on
the success path.

## Reason text

`loyalty_safe_reason` (20260724130000, the only definition) has fixed wording
for `earn` and `redeem` only; an `earn_pending` reason falls through to regex
redaction and is stored as "Pending on order [order] (credited on delivery)"
(seen on the clone). No order number reaches the customer-readable column.
