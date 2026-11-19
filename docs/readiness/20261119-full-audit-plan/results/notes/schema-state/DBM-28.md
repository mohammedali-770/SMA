# Schema state: DBM-28

File: `supabase/migrations/20260924120000_place_order_variant_availability.sql`.

## Objects created, altered, dropped or granted

| Kind | Name | file:line | Effective? |
| --- | --- | --- | --- |
| do block (ordering guard) | reads `branch_variant_availability`, `set_variant_snooze(uuid,uuid,integer,text,text)`, `clear_variant_snooze(uuid,uuid)`, `branch_availability_events.variant_id`, `branch_availability_runs.variants_reopened`, `branch_availability_sweep` body | :59-99 | ran once at apply |
| function (create or replace) | `public.place_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)` returns `public.orders`, plpgsql, SECURITY DEFINER, `search_path = public`, volatile | :101-653 | **yes**: last of 19 definitions (grep of `function public.place_order(` over all migrations) |
| function (create or replace) | `public.compute_order_snapshot(uuid, uuid, order_type, jsonb, uuid, text, integer)` returns jsonb, plpgsql, SECURITY DEFINER, `search_path = public`, volatile | :655-1010 | **yes**: last of 9 definitions |
| do block (self-verification) | asserts overload count, tier check, refusal text, lazy expiry, earlier loyalty markers, fallback, and that `anon`/`authenticated` cannot execute either function | :1015-1110 | ran once at apply |

No table, policy, trigger, index, grant or cron job is created or changed. `create
or replace` keeps the existing ACL; measured on the clone: `place_order` and
`compute_order_snapshot` are executable by `service_role` only (`anon` f,
`authenticated` f). The customer entry point is `place_customer_order`
(executable by `authenticated` and `service_role`, not `anon`), which calls
`place_order`; the card path is `begin_checkout_session` and
`preview_loyalty_points`, which call `compute_order_snapshot`.

Writes performed by `place_order` (units at :524, :592, :607, :617, :627, :637,
:644): one `orders` row (`status = 'received'`, `payment_status` `paid` only for
a comped customer, else `pending`), its `order_items` and `order_item_modifiers`
from the pass-1 snapshot, `coupons.usage_count + 1` guarded by
`usage_count < usage_limit` (raises `P0001` when exhausted, rolling the whole
order back), `profiles.loyalty_points` debited by the redemption only, a
`redeem` ledger row and an `earn_pending` ledger row. The profile row is locked
`for update` (:193) before the balance is read, so two concurrent orders by one
customer serialise on it. `compute_order_snapshot` writes nothing.

## Hashes on the clone (pinned chain)

| Function | md5(pg_get_functiondef) | md5(prosrc) | chars |
| --- | --- | --- | --- |
| `place_order` | `12b6816d256c` | `33468a7638e0` | 26288 |
| `compute_order_snapshot` | `22e2d4293545` | `ca2c2a1c3a24` | 16859 |

Pre-images rebuilt on the clone by swapping in the bodies extracted from
`20260918120000` (`place_order`) and `20260910120000`
(`compute_order_snapshot`), inside a rolled-back transaction:
`bfd3f1f423e6` / `1c854febfa23` (24827 chars) and `ca276a84424e` /
`52490fe4d9b6` (15398 chars). `diff` of pre and post bodies: one hunk each,
`221a222,247` and `160a161,186`, 26 lines added, none removed.

## Worked orders (§5.2), executed on the clone, both functions

Settings: `loyalty_enabled` true, `loyalty_pickup_only` true,
`discount_per_point` 0.10, `points_per_riyal` 1, `min_points_to_redeem` 100,
`vat_percentage` 15, no live multiplier. Product Crispy Chicken with tiers Small
27.00 and Large 41.00 (fixture). Customer balance 500. Coupon `AUDIT10`, 10
percent, no cap. Branch delivery fee 15.00, minimum 40.00. VAT is inclusive:
`round(total - total / 1.15, 2)`.

1. **Pickup, Large x2, nothing else.** subtotal 2 x 41.00 = 82.00; fee 0;
   total 82.00; VAT 82.00 - 71.3043 = 10.6957 → 10.70; eligible 82.00, earn
   base 82.00, points floor(82.00 x 1 x 1) = 82 (`earn_pending`, balance
   unchanged 500). Both functions: `82.00|0.00|0.00|0.00|10.70|82.00|82|0`.
2. **Delivery, Large + Small, 200 points asked.** subtotal 68.00 (≥ 40.00);
   fee 15.00; channel gate off for delivery, so redeemed 0 and earned 0; total
   83.00; VAT 83.00 - 72.1739 = 10.8261 → 10.83. Both:
   `68.00|15.00|0.00|0.00|10.83|83.00|0|0`, balance unchanged.
3. **Pickup, Large x3, coupon 10 percent, 300 points.** subtotal 123.00;
   coupon 12.30; pre-loyalty 110.70; redeemed least(300, 500, floor(110.70 /
   0.10) = 1107) = 300 (≥ 100); loyalty discount 30.00; total 123.00 - 12.30 -
   30.00 = 80.70; VAT 80.70 - 70.1739 = 10.5261 → 10.53; earn base 123.00 -
   round(42.30 x 123/123, 2) = 80.70, clamp least(80.70, 80.70) = 80.70, points
   80. Both: `123.00|0.00|12.30|30.00|10.53|80.70|80|300`; `place_order` debited
   to 200 and wrote `redeem -300` and `earn_pending 80`.
4. **Comp member, same cart, coupon and 300 points.** The comp skips the coupon
   and the redemption by design (:430-433, :458); subtotal 123.00, comp amount
   123.00, total 0, VAT 0, earned 0, `payment_status = paid`, balance unchanged
   500. Both: `123.00|0.00|0.00|0.00|0.00|0.00|0|0|t|123.00`.
5. **Stale client, no tier named.** Falls back to the cheapest active tier,
   Small 27.00; VAT 27.00 - 23.4783 = 3.5217 → 3.52; points 27. Both agree.

All figures match hand arithmetic to the halala. Coupon `usage_count` moved
once (order 3 only; the comp order did not consume it).
