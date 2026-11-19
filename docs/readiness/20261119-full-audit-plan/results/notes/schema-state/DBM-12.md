# Schema state: DBM-12

Every object the five files create, alter, drop or grant on. Effective was
decided by grepping all of `supabase/migrations/` for `function public.<name>(`
(each file's own definition was found as the known positive), then by comparing
`md5(prosrc)` on a clone of `sma_chain_template` (`audit_dbm_12_1`) with the
body between the `$$` delimiters in the file.

## 20260807150000_order_flow_health_card.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.operations_health_overall_state(text,text,text,text,text)`, `language sql immutable`, invoker, `search_path=public` | 78 | yes, only definition; prosrc md5 `be06761d28b0` matches the clone |
| grant | revoke all from public, anon, authenticated; execute to service_role | 108-111 | yes; clone ACL `service_role` only |
| comment | on the 5-arg overload | 113 | yes |
| function | `public.operations_health_snapshot_internal()`, plpgsql, stable, SECURITY DEFINER, `search_path=public` | 119 | no: redefined by 20260820150000, 20260820160000, 20260925120000, 20261003120000, 20261013120000, and last by 20261016120000 (effective). The order-flow block, including `where c > 0`, is unchanged in the effective body (20261016120000:1886-1911). |
| grant | revoke all from public, anon, authenticated; execute to service_role | 1047-1050 | re-issued by later files; clone ACL `service_role` only |
| comment | on the snapshot | 1052 | no, replaced by 20261016120000 |

The 4-argument `operations_health_overall_state` from 20260722100000 is left in
place and has no effective caller (F-DBM-12-006).

## 20260807170000_order_flow_alert_condition.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.operations_alerts_derive(jsonb, jsonb)`, plpgsql, stable, invoker, `search_path=public` | 68 | no: redefined by 20260810113500, 20260820160000, and last by 20260914120000 (effective; the order_flow arm survives there) |
| grant | revoke all from public, anon, authenticated; execute to service_role | 385-387 | clone ACL `service_role` only |
| comment | on derive | 389 | no |
| function | `public.operations_alerts_render_event(text,text,text,text,text)`, plpgsql, immutable, invoker | 413 | no: redefined by 20260820160000 and last by 20261003120000 (effective; it keeps `order_flow` and relabels payment `Payment / Moyasar`) |
| grant | revoke all from public, anon, authenticated; execute to service_role | 487-490 | clone ACL `service_role` only |

## 20260810100000_order_status_cancellation_integrity.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.admin_set_order_status(uuid, public.order_status)`, plpgsql, SECURITY DEFINER, `search_path=public`, gate `is_admin()` before any read | 17 | no: redefined by 20260918120000:601 (effective). The transition table and coupon return are unchanged there; the earn reversal reads `loyalty_transactions` type `earn` instead of `orders.loyalty_points_earned`, and a delivery-time promotion of `earn_pending` was added. |
| writes | `update public.profiles` (loyalty_points) | 98, 120 | as above |
| writes | `insert into public.loyalty_transactions` (type `adjustment`) | 105, 124 | as above |
| writes | `update public.coupons` (usage_count - 1, floor 0) | 138 | as above |
| writes | `update public.orders` (status, updated_at) | 144 | as above |
| grant | revoke all from public, anon; execute to authenticated | 150-153 | clone ACL `authenticated`, `service_role` |
| comment | on the function | 155 | no |

### Worked cancellations (money path, this definition)

Executed on `audit_dbm_12_1` inside a rolled-back transaction. This file's body
(lines 17-148) was re-created on the clone first, and the calls were made as an
AAL2 admin through `set local role authenticated`. One customer started at a
balance of 5 points. Coupon `AUDZ` started at `usage_count` 3.

1. **Pickup, earn 12, no redemption** (status `received`). Reverse
   min(balance 5, earn 12) = 5. Balance 5 - 5 = 0. Shortfall 12 - 5 = 7.
   Ledger row `-5`, balance_after 0, reason `requested=12 reversed=5 shortfall=7`.
   Read back: 0.
2. **Delivery, subtotal 40 + fee 10 - loyalty discount 5 = 45, earn 3,
   redeemed 50** (status `preparing`). Reverse min(0, 3) = 0, so the shortfall
   is 3 and a zero-point audit row is written. Then the redemption refund:
   0 + 50 = 50. Ledger rows `0` and `+50`. Read back: 50.
3. **Pickup with coupon and loyalty: subtotal 100 - coupon 10 - loyalty 2 = 88,
   earn 8, redeemed 20, coupon `AUDZ`** (status `ready`). Reverse min(50, 8) = 8,
   giving 42. Refund 20, giving 62. Coupon usage goes from 3 to 2. A second
   identical call returned without effect (the no-op fence at :52-54). Read
   back: balance 62, usage_count 2.

**Comp member (reasoned, not executed).** The effective `place_order` skips
the coupon (`if not v_is_comp and p_coupon_code …`), redemption
(`if not v_is_comp and v_loyalty_on …`) and earning (`… and not v_is_comp`)
for a comped customer, and stores `coupon_code` only when `v_discount > 0`. A
comped order therefore carries earn 0, redeemed 0 and a null coupon, and both
compensation branches are skipped. Cancelling it moves nothing. This function
reads none of `is_comped` or `comp_discount_amount`.

Symmetry with order creation: the effective `place_order` stores `coupon_code`
only when `v_discount > 0` and increments `usage_count` under
`v_discount > 0 and p_coupon_code is not null`. The decrement condition here,
`coupon_code is not null and discount_amount > 0`, matches it.
`discount_amount` is the coupon discount only, because loyalty is in
`loyalty_discount_amount` and comp in `comp_discount_amount`.

## 20260810100500_coupon_code_identity_guard.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.guard_used_coupon_identity()`, trigger function, SECURITY DEFINER, `search_path=public` | 16 | yes, only definition; prosrc md5 `d41c74853c4d` matches |
| grant | revoke all from public, anon, authenticated | 49 | clone ACL `service_role` only |
| trigger | `guard_used_coupon_identity` dropped if it exists, then created BEFORE UPDATE OF code OR DELETE, FOR EACH ROW on `public.coupons` | 51-54 | yes, enabled (`O`) on the clone |
| comment | on the function | 56 | yes |

Coupons constraints on the clone: `code = upper(code)`, length 3-32, and
`UNIQUE (code)`. The guard's `upper(btrim(...))` comparison and the
cancellation's `code = upper(trim(coupon_code))` therefore agree. TRUNCATE on
`coupons` (which bypasses row triggers) is not granted to anon or
authenticated on the clone.

## 20260810113000_order_integrity_stranded_orders_health.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.order_integrity_health_summary()`, plpgsql, stable, SECURITY DEFINER, `search_path=public` | 17 | yes; the last definition (earlier one 20260721170000); prosrc md5 `e3364d882410` matches |
| grant | revoke all from public, anon, authenticated; execute to service_role | 168-170 | clone ACL `service_role` only |
| comment | on the function | 172 | yes |

Index support: `orders_stranded_sync_health_idx`, a partial index on exactly
this predicate, exists on the clone. It was added by the next migration,
20260810113500, which is not in this package.
