# DBM-18 findings

Package: four migrations, `20260824130000_place_order_variants`,
`20260826050000_place_order_variant_fallback`,
`20260826060000_compute_order_snapshot_variant_fallback` and
`20260826070000_place_order_single_tier_resolution`. Read in full, line 1 to the
last, from the pinned working copy. Executed on two local databases:
`audit_dbm_18_1` (a clone of `sma_chain_template`, the whole chain, for the
effective definitions) and `audit_dbm_18_2` (a clone with each package file
re-applied on top, in turn, to run each superseded definition as it was). Both
were dropped afterwards.

None of the package's own definitions is effective: `place_order` and
`compute_order_snapshot` are last defined in `20260924120000`,
`insert_order_from_snapshot` in `20260921120000`, and
`admin_list_orders_with_items` in `20261006120000`. Findings 001 to 003
describe defects that these files carry and that survive, unchanged in
substance, into the effective definitions; each was confirmed against the
effective body on the chain clone.

One high finding (001). Worked orders for every money-path definition in the
package are in `results/notes/schema-state/DBM-18.md`; all matched the hand
arithmetic.

### F-DBM-18-001 A paid snapshot order keeps its loyalty discount when the points are gone, and cancelling it later mints the points
- Severity: high
- Aspect: money, concurrency, correctness, data
- Where: supabase/migrations/20260824130000_place_order_variants.sql:706-718 (`public.insert_order_from_snapshot`, the clamp `v_redeemed := least(v_redeemed, v_bal_start)` and the conditional `update public.orders set loyalty_points_redeemed`); effective in supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:197 and :212. Related: the cash path's redemption, supabase/migrations/20260924120000_place_order_variant_availability.sql:455 (`public.place_order`, which reads `v_bal_start` from the profile and ignores points held by open checkout sessions); the only reservation check, supabase/migrations/20261003120000_moyasar_only_payments.sql:273-287 (`public.begin_session_attempt`), which runs once when the charge is opened; and the cancellation refund, supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:665 (`public.admin_set_order_status`, `v_redeemed := greatest(0, coalesce(v_order.loyalty_points_redeemed, 0))`).
- Effective: yes
- What is wrong: `insert_order_from_snapshot` writes the order with the snapshot's `loyalty_discount_amount`, `total` and `loyalty_points_redeemed`, then clamps the points it actually debits to the live balance. When the balance no longer covers them, the customer keeps the full discount, is debited fewer points (or none), and, when the clamp reaches 0, the order row still records the snapshot's redemption because the correcting `update` runs only `if v_redeemed > 0`. A cancellation then restores `orders.loyalty_points_redeemed` points that were never taken. The balance can fall between the charge being opened and the payment being written, because a cash order through `place_customer_order` → `place_order` redeems from the same balance without consulting open checkout sessions.
- Evidence: 20260824130000:707-708 `select coalesce(loyalty_points, 0) into v_bal_start ... for update;` / `v_redeemed := least(v_redeemed, v_bal_start);`; :713-718 `if v_redeemed > 0 then ... update public.orders set loyalty_points_redeemed = v_redeemed`. Local run on `audit_dbm_18_1` with the effective functions (customer balance 500, `discount_per_point` 0.10): `compute_order_snapshot(..., p_loyalty_points => 150)` → total 42.00, loyalty discount 15.00, redeemed 150; then `place_order(..., p_loyalty_points => 500, p_payment_method => 'cash')` → loyalty discount 50.00, balance 0; then `insert_order_from_snapshot(snapshot, 'online', 'paid', ...)` → order row `total 42.00 | loyalty_discount_amount 15.00 | loyalty_points_redeemed 150`, balance still 0, no `redeem` ledger row for that order. Then `admin_set_order_status(<that order>, 'cancelled')` as an admin → balance 150, ledger row `adjustment +150 'Cancelled order redemption refund: restored=150'`. The search for a test of this case found the snapshot-path suite `supabase/tests/loyalty_earn_snapshot_path_test.sql` (known positive for `insert_order_from_snapshot`) but no case with a balance below the snapshot's redemption.
- How to reproduce or confirm: clone `sma_chain_template`; seed a customer with 500 points, a branch and a product; run the three calls above in one transaction, then cancel the online order as an admin (`test.auth_uid`, `test.is_admin`), and read `profiles.loyalty_points` and `loyalty_transactions`.
- Impact: a customer who opens a card charge for an order that redeems points, then spends the same points on a cash order before paying, gets both discounts for one set of points (15.00 SAR free in the run above). If the card order is then cancelled, the customer is credited points that were never debited, which are spendable value. Online payment is off today (`app_settings.online_payment_enabled` false per `docs/PAYMENTS.md:68`), so this is reachable once card payment is switched on. Finance figures that read `orders.loyalty_points_redeemed` will also count a redemption that never happened.
- Confidence: confirmed (executed locally on the effective definitions). The interleaving needs a second client or tab; whether the app makes it easy is not tested here.
- Suggested fix: when the live balance does not cover the snapshot's redemption, do not silently clamp: either reserve the points when the charge is opened (debit at `begin_session_attempt`, release on expiry or failure), or make `place_order` count points held by the customer's live checkout sessions. At minimum, write `loyalty_points_redeemed` from the clamped value unconditionally and record the shortfall, so cancellation cannot restore points that were not taken.
- Live step implied: a migration apply; an owner decision on how a shortfall on a paid order is handled.

### F-DBM-18-002 The online snapshot skips per-branch option availability and ignores snooze expiry, so it disagrees with place_order on the same cart
- Severity: medium
- Aspect: correctness, money path parity, truth of comments, tests
- Where: supabase/migrations/20260824130000_place_order_variants.sql:508-515 and :539-555 (`public.compute_order_snapshot`); supabase/migrations/20260826060000_compute_order_snapshot_variant_fallback.sql:150-157 and :207-223 (same function); effective in supabase/migrations/20260924120000_place_order_variant_availability.sql:775-780 (product check without `snoozed_until`) and the modifier loop that follows it, with the comment at :835 "Same lazy-expiry rule as products and modifiers".
- Effective: yes
- What is wrong: `place_order` refuses an option the branch has switched off (`branch_modifier_availability`) and treats a product snooze whose timer has passed as open. `compute_order_snapshot`, the only pricing step on the card path (`begin_checkout_session` → snapshot → `finalize_checkout_session` → `insert_order_from_snapshot`), has no modifier-availability check at all and blocks a product whose snooze has already expired. The gap was opened deliberately by `20260820140500_place_order_modifier_availability.sql:26-32` ("modifier availability is enforced for cash orders and NOT for online checkout sessions until that freeze lifts"); this package's files re-emit the function twice without closing it, and their comments (20260824130000:517-519, 20260826060000:159-164) say the online path "MUST agree with the cash path". The effective comment at 20260924120000:835 states a parity that does not exist.
- Evidence: on `audit_dbm_18_1` (effective definitions) with option "Mild" marked `is_available = false` at the branch: `compute_order_snapshot` returned subtotal 21.00 with modifiers `["Mild"]`; `place_order` on the same cart raised `An option in your cart is not available at the selected branch`. With `online_payment_enabled` set true inside a rolled-back transaction, `begin_checkout_session` called as role `authenticated` created a `pending_payment` session containing "Mild". With a product snoozed until one hour ago, `compute_order_snapshot` raised `A product in your cart is not available at the selected branch` while `place_order` returned total 9.99. A catalog search found `branch_modifier_availability` only in `place_order`, the snooze RPCs, the sweeper and the health snapshot (`select proname from pg_proc where prosrc like '%branch_modifier_availability%'`; known positive `place_order`). No test asserts option availability on the snapshot path; `supabase/tests/place_order_modifier_availability_test.sql` covers the cash path only.
- How to reproduce or confirm: clone the template, mark an option unavailable at a branch, call `compute_order_snapshot` and `place_order` with the same cart.
- Impact: once card payment is on, a customer can pay for an option the branch has switched off, and the kitchen receives it; the branch then cancels and refunds, or makes something else. A product whose snooze has expired cannot be bought by card until the sweeper runs, though it can be bought in cash. Not reachable while `online_payment_enabled` is false.
- Confidence: confirmed (executed locally).
- Suggested fix: give `compute_order_snapshot` the same product lazy-expiry predicate and the same `branch_modifier_availability` check as `place_order`, and add a parity test that runs one cart through both functions.
- Live step implied: a migration apply, which redefines a money-path function and moves its fingerprint.

### F-DBM-18-003 place_order turns any unique violation into a silent empty result
- Severity: low
- Aspect: failure, correctness
- Where: supabase/migrations/20260824130000_place_order_variants.sql:326-330, supabase/migrations/20260826050000_place_order_variant_fallback.sql:327-331, supabase/migrations/20260826070000_place_order_single_tier_resolution.sql:389-393 (`public.place_order`); effective at supabase/migrations/20260924120000_place_order_variant_availability.sql (the same handler, line 445 of the stored body).
- Effective: yes
- What is wrong: the handler meant for a concurrent retry on `orders_idempotency_idx` catches every `unique_violation` raised by the `orders` insert or its triggers, looks up `(customer_id, idempotency_key)` and returns whatever it finds. With no key, or when the violation came from another index, the lookup finds nothing and the function returns a row of nulls instead of raising. `place_customer_order` then returns a success-shaped object with `id` null, and no order exists.
- Evidence: local run on `audit_dbm_18_1`: with `order_number_seq` set so the next number collides with an existing order (`orders_order_number_key`), `place_order(..., p_payment_method => 'cash')` returned `id is null = t`, `total` null, no error; `place_customer_order` with the same cart returned `->>'id'` null, and the customer's order count did not change.
- How to reproduce or confirm: as above, with `setval('public.order_number_seq', n)` where `SM-<year>-<n+1>` already exists.
- Impact: needs an order-number collision (a sequence reset or restore) or a future unique constraint written by an `orders` trigger. The customer's app would receive "success" with no order and no error to show. Uncommon.
- Confidence: confirmed (executed locally); reachability in Production depends on the sequence never being reset, which was not checked.
- Suggested fix: in the handler, re-raise unless `p_idempotency_key` is not null and the lookup found the row, as `begin_checkout_session` already does for its own zero-total branch.
- Live step implied: a migration apply.

### F-DBM-18-004 Superseded: the write pass re-resolved the catalog and could store lines that disagree with the order's totals
- Severity: info
- Aspect: money, concurrency
- Where: supabase/migrations/20260824130000_place_order_variants.sql:332-372 and supabase/migrations/20260826050000_place_order_variant_fallback.sql:333-383 (`public.place_order`, pass 2).
- Effective: no (fixed by 20260826070000, whose header at lines 5-23 describes this defect)
- What is wrong: pass 2 re-queried the product, the tier and each modifier under READ COMMITTED. A catalog write committed between the passes could make `order_items` disagree with `orders.subtotal` and `total`; a tier deactivated in the window left `variant_id` null and priced the line at `products.price`. The same re-query of the product price existed in every earlier `place_order`, so the window was open from the first definition until 2026-08-26.
- Evidence: the diff of 20260826050000 against 20260826070000 shows pass 2's `select * into v_product`, `select * into v_variant` and the modifier `select m.* into v_modifier` removed and replaced by a replay of `v_lines`. The race itself was not reproduced; it needs two sessions.
- How to reproduce or confirm: a read-only aggregate on Production would settle whether any order was affected: count orders created before live version `20260826065228` whose `subtotal` differs from the sum of their `order_items.line_total`.
- Impact: unknown for the period these definitions ran. No effect today.
- Confidence: likely (the mechanism is in the code and the fixing migration states it); whether it ever happened is unknown.
- Suggested fix: none for the code. Run the aggregate above in the live phase (§7.2).
- Live step implied: a read-only Production aggregate, under the owner's approval for the live phase.
