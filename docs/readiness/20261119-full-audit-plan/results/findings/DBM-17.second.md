# DBM-17 second read: findings

Package DBM-17 is four migrations: `20260821170000_order_item_notes.sql` (833 lines), `20260822090000_branch_availability_retention.sql` (204), `20260824100000_moyasar_payment_provider.sql` (274) and `20260824120000_product_variants.sql` (572). This is the second, independent read, in the pinned tree. Each finding was also checked in the current-code tree (default-branch tip 50a2241, 2026-11-24).

Method. Every line was read in consecutive ranges. Each redefined function body was extracted and diffed against the definition it claims to copy (place_order against `20260820140500`, compute_order_snapshot against `20260712160000`, insert_order_from_snapshot against `20260712170000`, admin_list_orders_with_items against `20260806130000`, branch_availability_sweep against `20260820140000`). The Tap pair that the Moyasar functions claim to mirror was diffed against them. Behaviour was exercised on a local clone of `sma_chain_template` (clone dropped afterwards, template untouched). Where the file's own body is superseded, the effective definition at the pinned commit was run instead and the file's body was applied in the clone only when that was the point (begin_payment_attempt, begin_session_attempt, the product_variants policy).

Independence. Nothing under `results/` was opened. While looking for the current-code tree's later fixes I did read the headers of `20261019120000_loyalty_points_reservation.sql` and `20261124130000_catalog_image_url_checks.sql` in the current tree, which cite first-pass finding IDs for other packages (DBM-04, DBM-18, DBM-27, DBM-32, X10). None of those IDs is a DBM-17 finding. I found S001, S002, S004, S005 and S013 from my own reading and local runs before I saw those headers; they gave me only the "fixed since" paths. S003 is the exception: I had read the opening of `20261003120000_moyasar_only_payments.sql` (an in-tree migration, not under `results/`) while checking whether the Tap RPCs had been dropped, and its header states the missing loyalty guard. I then confirmed S003 independently by diffing the bodies and executing the file's version.

Arithmetic recorded for the money functions (lens 5.2, three worked orders, hand-computed from the file's formulas, then confirmed on the effective chain definition where it still applies). Product price 32.00 VAT-inclusive, quantity 2, VAT 15 percent, 1 point per riyal, 0.10 per point.

1. Pickup, no coupon, no loyalty. Subtotal 64.00, delivery 0, total 64.00. VAT is round(64 - 64/1.15, 2) = 64 - 55.6522 = 8.35. Points earned floor(64 x 1) = 64. The chain returned subtotal 64.00, total 64.00, vat 8.35, earned 64.
2. Delivery with a flat branch fee of 10.00 (the minimum-order test uses the subtotal 64.00, not the total). Total 74.00. VAT is round(74 - 74/1.15, 2) = 74 - 64.3478 = 9.65. Not run: needs an address and zone fixture; formula identical to order 1 plus the fee.
3. Coupon 6.40 (10 percent of 64.00), 100 points redeemed against a balance of 100. Pre-loyalty value is greatest(0, 64.00 + 0 - 6.40) = 57.60. Redeemed is least(100, 100, floor(57.60/0.10) = 576) = 100. Loyalty discount is least(round(100 x 0.10, 2), 57.60) = 10.00. Total is greatest(0, 64.00 - 6.40 - 10.00) = 47.60. VAT is round(47.60 - 47.60/1.1500, 2) = 47.60 - 41.3913 = 6.21. Earned floor(47.60) = 47; balance at creation (this file's body) = 100 - 100 + 47 = 47. The coupon leg was not executed (validate_coupon fixture not built); the same cart without the coupon, run on the chain, gave loyalty discount 10.00, total 54.00, VAT 7.04, which matches 64 - 10 = 54 and 54 - 54/1.15 = 7.04.

No comp-member arm exists in these three bodies (comp members arrive in `20260826090000`).

Recorded fingerprints. `docs/MIGRATIONS.md` records one sha256 for this package, `4c0123c91969` for the Moyasar file (row 114). Recomputed from the pinned file: `4c0123c91969`, 274 lines, 14529 bytes. It matches. Rows 58 and 59 record no file hash. Row 58's claim that `order_note_normalized` is called in five places was recounted: lines 102, 119, 407, 597 and 714. Row 59's "12 columns, 2 policies, 3 indexes" was recounted against lines 66 to 91 and 104 to 112 and matches.

### F-DBM-17-S001 insert_order_from_snapshot clamps the points debit but keeps the points discount, so one balance buys two discounts

- Severity: high
- Aspect: X02 Money path; Concurrency and idempotency
- Where: supabase/migrations/20260821170000_order_item_notes.sql:732-744 (function public.insert_order_from_snapshot, defined 655-753); discount written at :695-696; same lines carried into 20260824130000_place_order_variants.sql:708, 20260826100000_comp_order_totals.sql:857 and, last at the pinned commit, 20260921120000_loyalty_earn_snapshot_path.sql:197
- Effective: no for this body (superseded). The defect itself is yes at the pinned commit, because the effective definition at 20260921120000:197 has the identical clamp.
- What is wrong: the order row is inserted with the snapshot's `loyalty_discount_amount` and `total` (lines 695-696). Only afterwards does the function read the live balance and clamp the debit with `v_redeemed := least(v_redeemed, v_bal_start);` (line 734). If the balance was spent between checkout creation and payment capture, the points actually debited fall (down to 0) while the discount and the already charged total stay at the snapshot figure. The order is never refused, so the customer keeps a discount for points they no longer hold. Nothing at checkout-creation time reserves the points (begin_checkout_session prices each session against the balance it sees).
- Evidence: line 734 `v_redeemed := least(v_redeemed, v_bal_start);`, line 695 `(p_snapshot->>'loyalty_discount_amount')::numeric`, line 743 `update public.orders set loyalty_points_redeemed = v_redeemed where id = v_order.id;` (the discount column is not touched). Local run on a clone of the chain, profile with 100 points, two snapshots built before either insert (compute_order_snapshot with 100 points each), then two insert_order_from_snapshot calls with status paid: snapshot 1 and 2 both redeemed=100 discount=10.00 total=54.00; order 1 stored redeemed=100 discount=10.00; order 2 stored redeemed=0 discount=10.00 total=54.00; balance afterwards 0. So 100 points bought two 10.00 SAR discounts.
- How to reproduce or confirm: clone sma_chain_template; insert an auth.users row and a customer profile with loyalty_points=100; set app_settings loyalty_enabled=true, min_points_to_redeem=0; call public.compute_order_snapshot(customer, branch, 'pickup', cart, null, null, 100) twice; call public.insert_order_from_snapshot(customer, snapshot, 'online', 'paid', gen_random_uuid(), 'test') once per snapshot; read orders.loyalty_points_redeemed and loyalty_discount_amount for each.
- Impact: any customer who can hold two open card checkouts (card plus card), or a card checkout and a cash order, can redeem the same points twice. The loss is bounded by balance x 0.10 per extra checkout and is paid by the restaurant. Reachable only once card payments are live (payment-initiate refuses TEST mode customer checkouts in the pinned tree), hence high rather than critical.
- Confidence: confirmed (reproduced locally on the effective definition; this file's body is textually identical for these lines, checked by diff against 20260712170000).
- Suggested fix: settle the redemption under the profile lock before inserting the order, and either refuse or re-price when the live balance is short; reserve points while a card checkout is open.
- Live step implied: none now. The fix is a migration (a function redefinition, no deploy). Fixed since the pinned commit: yes. The current tree's `20261019120000_loyalty_points_reservation.sql` redefines insert_order_from_snapshot (line 905) and settles the redemption before the order insert (lines 938-948), and `docs/MIGRATIONS.md` row 125 in the current tree records it applied 2026-11-22 07:06:59 UTC. I did not verify the live state.

### F-DBM-17-S002 compute_order_snapshot, the online price check, enforces neither per-branch modifier availability nor modifier cardinality, and checks product snoozes without lazy expiry

- Severity: medium
- Aspect: X02 Money path; Client and server contracts; Input handling
- Where: supabase/migrations/20260821170000_order_item_notes.sql:551-599 (function public.compute_order_snapshot; product check 563-570, modifier loop 575-591); header comment 313-316 of the same file; carried into the effective body, 20260924120000_place_order_variant_availability.sql:774-870 (availability check at 774-781, variant check at 845-849, no modifier availability anywhere in the function)
- Effective: no for this body (superseded); yes for the gap, which the effective definition at the pinned commit and in the current tree still has.
- What is wrong: place_order refuses a modifier that the branch has closed (lines 317-325) and treats an expired product snooze as open (lines 290-298). compute_order_snapshot, which prices every card checkout, has neither: the product test is `bpa.is_available = false` with no `snoozed_until` clause (563-570), and the modifier loop (575-591) checks only that the modifier is active and belongs to the product. The deferred modifier-contract trigger that enforces group min/max/required returns early for anything that is not a cash order (header lines 313-316, and `20260810132000_order_modifier_contract.sql:13-19` says online snapshots are deliberately not revalidated after payment). So no layer on the card path enforces modifier availability or cardinality before the customer is charged.
- Evidence: local run on the effective chain definitions, branch closed modifier 80000000-...-01 (untimed). compute_order_snapshot accepted the cart and returned total 32.00; place_order for the same cart raised `An option in your cart is not available at the selected branch`. A cart that omits the required modifier group (min 1, max 1): compute_order_snapshot returned total 32.00; place_order, with `set constraints all immediate`, raised `Required modifier selection is missing or below minimum`.
- How to reproduce or confirm: clone the chain; insert into branch_modifier_availability (branch, modifier, is_available=false, snoozed_until=null) for a modifier in a required group; call compute_order_snapshot with and without that modifier, then place_order with the same carts and `set constraints all immediate` before the call.
- Impact: with card payment on, a customer with a stale menu can pay for an option the branch has switched off, and a forged client can pay for an order that skips a required choice. Money is taken before any staff check, and the refund path is manual. An elapsed product snooze blocks card customers until the sweeper runs (up to one tick). The cash path is unaffected.
- Confidence: confirmed (reproduced locally; the file's own comment documents the trigger gap).
- Suggested fix: apply the same availability rules and the cardinality contract inside compute_order_snapshot, before the snapshot is signed, since the post-payment finalize step must not re-validate.
- Live step implied: a migration redefining compute_order_snapshot (money path; its recorded hash will move). Fixed since the pinned commit: no. The current tree's latest definition is the same file, and `20261024120000` records compute_order_snapshot as unmoved.

### F-DBM-17-S003 begin_session_attempt (provider-generic) was written without the loyalty multi-spend guard its Tap twin had, while its header says the logic is the same

- Severity: medium
- Aspect: X03 Payments and refunds; Documentation truth; Money path
- Where: supabase/migrations/20260824100000_moyasar_payment_provider.sql:186-268 (the guard would sit between lines 228 and 230); header claim at 33-38; compare supabase/migrations/20260712170000_checkout_sessions_hardening.sql:253-266 (the guard) in tap_begin_session_attempt
- Effective: no. Superseded by `20261003120000_moyasar_only_payments.sql:225`, which restores the guard (that file refuses to apply until this one is applied, and says why).
- What is wrong: the header says the generic pair has "Same locking, same reuse-or-expire logic, same one-active-attempt double-charge guard" as the Tap pair. The Tap session RPC, as hardened on 2026-07-12, refuses to open a payment unless the live balance covers this session's points plus those reserved by the customer's other live sessions, under a lock on the profile row (lines 253-266 of the hardening file). The generic version was copied from the pre-hardening body and has no such block: `position('loyalty' in prosrc)` is 0 for it.
- Evidence: local run with the file's body applied to a clone: a customer with 100 points and two live sessions each redeeming 100; begin_session_attempt opened an attempt on both (2 payment_records rows, no refusal). Diff of the two bodies shows the variables v_redeem, v_other, v_balance and the whole guard block absent.
- How to reproduce or confirm: apply this file to a clone, insert two checkout_sessions rows for one customer with snapshot `{"loyalty_points_redeemed":100}` and a profile with 100 points, call begin_session_attempt on each.
- Impact: had this body stayed live, two card checkouts could each be paid with the same points (the second insert then clamps the debit and keeps the discount, see S001). In practice the window was seven minutes: docs/MIGRATIONS.md row 114 records this file applied 2026-11-13 17:19:42 UTC and row 115 records `20261003120000` applied 17:26:09 UTC, with payments inert in that window. The false header sentence is the lasting defect.
- Confidence: confirmed.
- Suggested fix: none needed for the code (already replaced). The header's equivalence claim should be corrected or marked superseded.
- Live step implied: none. Fixed since the pinned commit: yes, 20261003120000_moyasar_only_payments.sql:225 and, in the current tree, 20261019120000_loyalty_points_reservation.sql:791.

### F-DBM-17-S004 the product_variants read policy calls is_staff(), which anon cannot execute, so every signed-out read of price tiers fails

- Severity: medium
- Aspect: Access control; Client and server contracts
- Where: supabase/migrations/20260824120000_product_variants.sql:109-112 (policy product_variants_select_public); header claim at 98-99
- Effective: no. Replaced by `20260930120000_product_variants_guest_read.sql`.
- What is wrong: `create policy product_variants_select_public on public.product_variants for select to anon, authenticated using (is_active or public.is_staff());`. anon has no EXECUTE on is_staff(), and PostgreSQL checks EXECUTE on functions in a policy expression before it evaluates a row, so the `is_active` half never helps. The comment at 98-99 says "identical posture to products — everyone reads active rows", which was already false for anon.
- Evidence: in the clone, `has_function_privilege('anon','public.is_staff()','execute')` is false; with this policy recreated, `set local role anon; select count(*) from public.product_variants;` fails with `ERROR: permission denied for function is_staff` (the authenticated role does hold EXECUTE on is_staff, per has_function_privilege; I did not separately run the authenticated read, because the aborted transaction skipped it).
- How to reproduce or confirm: as above, local only.
- Impact: any signed-out client reading a product's tiers is refused (HTTP 401 through PostgREST). It stayed latent because the app sends a signed-out user to the login screen first. It would have broken guest browsing.
- Confidence: confirmed.
- Suggested fix: split into an `is_active` policy for anon and authenticated and a staff-only policy for inactive rows (what the later migration does).
- Live step implied: none now. Fixed since the pinned commit: yes, 20260930120000_product_variants_guest_read.sql:42-48, applied 2026-11-11 04:58:33 UTC per docs/MIGRATIONS.md row 103.

### F-DBM-17-S005 begin_payment_attempt opens a payment on a cancelled order

- Severity: medium
- Aspect: X03 Payments and refunds; Order lifecycle
- Where: supabase/migrations/20260824100000_moyasar_payment_provider.sql:129-133 (function public.begin_payment_attempt; the status guard list)
- Effective: no. Superseded by `20261003120000_moyasar_only_payments.sql:346` and then `20261012120000_cancelled_orders_guard.sql:506`, which adds `if v_order.status = 'cancelled' then raise exception 'Order is cancelled'` (line 543).
- What is wrong: the function refuses an order that is paid, is not an online order, or has a total of 0 or less. It never looks at `orders.status`. confirm_order_payment (as redefined at 20260827120000_lazywait_delivery_sync.sql:207-259) does not either, so a cancelled online order can be given an invoice and then marked paid.
- Evidence: local run with the file's body applied: after `update public.orders set status='cancelled'` and failing the earlier attempt, `begin_payment_attempt(order, 'moyasar', 'test', 30)` returned a new attempt (reused false).
- How to reproduce or confirm: insert an online order, cancel it, call the function, as above.
- Impact: a customer who still holds a cancelled online order, or who is on a hosted checkout page when staff cancel, can pay for an order that will never be made. the header of `20261012120000_cancelled_orders_guard.sql` reports three cancelled, unpaid online orders from July still in the table when read live on 2026-11-14 (not verified by me).
- Confidence: confirmed.
- Suggested fix: refuse any order whose status is cancelled before reuse or insert (done later).
- Live step implied: none now. Fixed since the pinned commit: yes (already in the pinned tree, 20261012120000_cancelled_orders_guard.sql:543, applied 2026-11-14 17:27:37 UTC per docs row 117).

### F-DBM-17-S006 this file's place_order and insert_order_from_snapshot credit spendable loyalty points at order creation

- Severity: medium
- Aspect: X02 Money path; Order lifecycle
- Where: supabase/migrations/20260821170000_order_item_notes.sql:440-456 (place_order: `set loyalty_points = greatest(0, v_bal_start - v_loyalty_redeemed + v_points_earned)` then an `'earn'` ledger row) and :732-750 (insert_order_from_snapshot, same pattern)
- Effective: no. Superseded by 20260918120000_loyalty_earn_on_settlement.sql (place_order) and 20260921120000_loyalty_earn_snapshot_path.sql (snapshot path), which record `earn_pending` and promote it on delivery.
- What is wrong: points are added to the balance, and a spendable `earn` row is written, in the same transaction that creates the order, before the order is paid (online) or delivered (cash). A cancelled or never collected order keeps its points, and the points can be redeemed on the next order.
- Evidence: line 442 `set loyalty_points = greatest(0, v_bal_start - v_loyalty_redeemed + v_points_earned)`, line 453 `values (v_customer, v_order.id, 'earn', v_points_earned, v_bal_new, ...)`. Not executed: the body is superseded, and the later migrations' own tests pin the replacement.
- How to reproduce or confirm: read the lines above; the replacement behaviour is covered by `supabase/tests/loyalty_earn_on_settlement_test.sql` and `loyalty_earn_snapshot_path_test.sql`.
- Impact: this body ran against real data from 2026-08-22 until the later migrations; CLAUDE.md section 8 records 5409 points across 5 customers at the time the later fix was applied, with no points minted by the gap measured. Listed because a superseded definition may have run against real data (PLAN 5.2).
- Confidence: confirmed by reading; behaviour of the superseded body not re-executed.
- Suggested fix: none now (replaced).
- Live step implied: none. Fixed since the pinned commit: yes (20260918120000 and 20260921120000, applied 2026-09-14).

### F-DBM-17-S007 product_variants was created without revoking the default privileges, so anon and authenticated held TRUNCATE, TRIGGER and REFERENCES, and anon held INSERT, UPDATE and DELETE

- Severity: low
- Aspect: Access control
- Where: supabase/migrations/20260824120000_product_variants.sql:100-102 (`enable row level security; grant select ... to anon, authenticated; grant insert, update, delete ... to authenticated;`)
- Effective: no. Revoked by `20260919120000_security_audit_db_hardening.sql:198` (insert, update, delete from anon) and `20260929120000_db_advisor_hardening.sql:88` (truncate, trigger, references from anon, authenticated).
- What is wrong: the file only adds grants. This project's default privileges give anon and authenticated every privilege on a new public table, so the explicit grants state an intent the table did not have. RLS blocks INSERT, UPDATE and DELETE for anon (no write policy), but TRUNCATE is not subject to RLS.
- Evidence: in the clone, a fresh `create table public.zz_probe (id int)` shows anon and authenticated holding DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. The final chain shows product_variants with anon SELECT only.
- How to reproduce or confirm: as above, local only.
- Impact: low. TRUNCATE is not reachable through PostgREST, only through a direct SQL connection as those roles, which clients do not have.
- Confidence: confirmed.
- Suggested fix: revoke all, then grant the minimum, in the creating migration (done later).
- Live step implied: none. Fixed since the pinned commit: yes (0919 applied 2026-09-14, 0929 applied 2026-11-13 12:57:02 UTC per docs row 109).

### F-DBM-17-S008 variants of a hidden (POS-only) item stay active and are readable by anyone with the anon key

- Severity: low
- Aspect: Privacy and data protection; Access control; Client and server contracts
- Where: supabase/migrations/20260824120000_product_variants.sql:434-436 (v_var_visible ignores the item's own visibility) and 488-494 (the product is settled inactive, its variants are not); policy 109-112, and after 20260930120000 `using (is_active)`; header claim at 261-264 ("anything hidden upstream is hidden here")
- Effective: yes. The import body at 20260826080000_import_lazywait_addon_groups.sql has the same logic, and the current import at 20261124130000_catalog_image_url_checks.sql:372-374 does too.
- What is wrong: item-level `show_online=false` or `active=false` only sets the product inactive. `v_var_visible` is built from the price row's own flags and `v_amount > 0`. The variants stay `is_active = true`, and the variant policy checks only the variant's own flag, not the product's or category's visibility. The header says POS-only records "must never reach a customer".
- Evidence: local run of the file's import body (gate removed in a scratch function, rolled back) on an item with raw show_online=false: product is_active=f, its one variant is_active=t. With the effective policy, `set local role anon`: `select count(*) from products where lazywait_item_id=...` returns 0, while product_variants returns the variant including lazywait_price_id and lazywait_price_ref.
- How to reproduce or confirm: as above.
- Impact: low. Names, prices and Lazywait price ids of POS-only tiers (offers, extras, upgrades) are readable through the public API. The stored price object is the normalised shape from lazywaitCatalog.ts (price_id, name, prices, calories, flags); I found no cost field in the parser, but the live catalog's real content was not read (unknown).
- Confidence: confirmed (mechanics); live exposure unknown.
- Suggested fix: derive variant visibility from the item and category as well, or have the variant policy join to an active product.
- Live step implied: a migration redefining import_lazywait_catalog and/or the policy, plus a one-off backfill. Fixed since the pinned commit: no.

### F-DBM-17-S009 a price_id repeated on two items silently moves the variant to the later item and leaves the earlier item active with no tiers

- Severity: low
- Aspect: Data integrity; Concurrency and reliability
- Where: supabase/migrations/20260824120000_product_variants.sql:440-461 (the variant lookup is global by lazywait_price_id and the update rewrites `product_id`), 488-494 (product settled per item), 548-552 (the recheck covers only products that still have variants)
- Effective: yes (same logic in 20260826080000 and in the current 20261124130000 import).
- What is wrong: the match on `lazywait_price_id` is not scoped to the item being processed, and the update at line 452 sets `product_id = v_product_id`. If two items in one pull carry the same price_id, the variant moves from the first item to the second. The first item was already settled active at its tier price and keeps `lazywait_price_id`, but has zero variants, so place_order reads it as untiered and prices it from `products.price` while sending a price id that now belongs to the other item. The step-4b recheck does not catch it because it requires the product to have some variant.
- Evidence: local run of the file's import body, two items sharing `PDUP` (net 10 and net 20): product A active, price 11.50, 0 variants; product B price 23.00, 1 variant. Counts reported created 2, updated 1.
- How to reproduce or confirm: as above.
- Impact: low and conditional on the POS emitting a repeated price_id, which I could not check (unknown). If it happened, one item would be ticketed at another item's price id.
- Confidence: confirmed (mechanics reproduced locally); likelihood in real data suspected only.
- Suggested fix: scope the match to the item, or fail the import on a duplicate price_id inside one pull.
- Live step implied: migration redefining the import. Fixed since the pinned commit: no.

### F-DBM-17-S010 one malformed or fractional field aborts the whole catalog import

- Severity: low
- Aspect: Input handling; Failure
- Where: supabase/migrations/20260824120000_product_variants.sql:456 and :467 (`nullif(v_price->>'calories', '')::int`); also :332 and :341 (`(v_row.raw->>'sort_id')::int`) and :326-327, 381-382 (`(...->>'active')::boolean`)
- Effective: yes (identical casts at 20260826080000:482 and :493, and in the current 20261124130000_catalog_image_url_checks.sql:394 and :405).
- What is wrong: the parser (supabase/functions/_shared/lazywaitCatalog.ts:78-86 and :180) passes calories as a JavaScript number with no rounding. A value such as 250.5 is stored in the price JSON, and the importer casts its text to integer.
- Evidence: local run of the file's import body, two items, one with calories 250.5: `ERROR: invalid input syntax for type integer: "250.5"`, nothing imported (the function is one transaction).
- How to reproduce or confirm: as above.
- Impact: the admin sees a raw cast error and the menu stays stale until the data or the function is fixed. Cosmetic fields can block pricing updates.
- Confidence: confirmed (mechanics); a real fractional calories value is unknown.
- Suggested fix: round or null-on-invalid for non-money fields, or import per row with a recorded skip.
- Live step implied: migration redefining the import. Fixed since the pinned commit: no.

### F-DBM-17-S011 the one-active-attempt double-charge guard is per (order, provider) and the provider is free text

- Severity: info
- Aspect: X03 Payments and refunds
- Where: supabase/migrations/20260824100000_moyasar_payment_provider.sql:122 (`v_provider := nullif(btrim(lower(coalesce(p_provider, ''))), '')`), 136-138, 230-232; header 44-57
- Effective: yes (kept by 20261012120000_cancelled_orders_guard.sql:534 and the later session version).
- What is wrong: the unique indexes are on (order_id, provider) and (checkout_session_id, provider). The function accepts any provider string, so two calls with different strings open two live attempts for one order. The header presents the database guard as "the protection" for the invoice path.
- Evidence: local run: begin_payment_attempt(order, 'moyasar') then begin_payment_attempt(order, 'moyasar-x') returned two attempts, both reused=false, and two `initiated` rows existed for one order.
- How to reproduce or confirm: as above.
- Impact: info. Only service_role can call it and payment-initiate passes a literal, so this needs a code change or a caller bug. `20261003120000_moyasar_only_payments.sql:89-92` records this as a deliberate decision (no allow-list, because the service role can write payment_records directly), so it is listed for completeness, not as a defect.
- Confidence: confirmed.
- Suggested fix: none required; if wanted, validate p_provider against the known set or index on order_id alone for `initiated`.
- Live step implied: none. Fixed since the pinned commit: no (accepted by design).

### F-DBM-17-S012 begin_session_attempt writes `status = 'expired'` and then raises, so the write is rolled back

- Severity: low
- Aspect: Correctness; Truth of comments and names
- Where: supabase/migrations/20260824100000_moyasar_payment_provider.sql:224-227 (carried by 20261003120000:267 and 20261019120000:833)
- Effective: yes (still in the effective definition).
- What is wrong: `update public.checkout_sessions set status = 'expired' where id = p_session_id; raise exception 'Checkout session expired'`. The exception aborts the function's transaction, so the update never persists.
- Evidence: local run: after the call raised, the session row still read `pending_payment`. payment-initiate marks the session expired itself (supabase/functions/payment-initiate/index.ts:413), which is why nothing breaks.
- How to reproduce or confirm: as above.
- Impact: low. A dead statement that reads as if it expires the session.
- Confidence: confirmed.
- Suggested fix: remove the update or return an outcome instead of raising.
- Live step implied: none until a migration touches the function. Fixed since the pinned commit: no.

### F-DBM-17-S013 the importer prefers the POS photo over an administrator-set image and stores any string as image_url

- Severity: low
- Aspect: Input handling and injection; Data
- Where: supabase/migrations/20260824120000_product_variants.sql:393 and :406 (`image_url = coalesce(nullif(v_row.raw->>'photo', ''), image_url)`)
- Effective: no for this body; the same expression ran in the effective body until `20261124130000`.
- What is wrong: a re-import replaced an image an administrator had uploaded, and the stored value was never checked for scheme or length.
- Evidence: the two lines above. The current-tree migration's header describes the same defect and its fix.
- How to reproduce or confirm: read the lines; not re-run.
- Impact: low. Customer devices fetch the stored URL; the source is the vendor's catalog.
- Confidence: confirmed by reading.
- Suggested fix: keep the administrator's image and accept only https URLs of bounded length.
- Live step implied: none now. Fixed since the pinned commit: yes, 20261124130000_catalog_image_url_checks.sql, applied 2026-11-24 10:21:05 UTC per docs in the current tree.

### F-DBM-17-S014 place_order's unique_violation handler returns an all-null row when no idempotency key was given

- Severity: info
- Aspect: Failure; Concurrency and idempotency
- Where: supabase/migrations/20260821170000_order_item_notes.sql:394-397 (carried to the latest place_order, 20261019120000_loyalty_points_reservation.sql:690-693)
- Effective: no for this body; the handler is still in the effective one.
- What is wrong: `exception when unique_violation` catches every unique violation on orders, then selects by `idempotency_key = p_idempotency_key`. With a null key that matches nothing, and `return v_existing` returns a row of NULLs as if it were an order.
- Evidence: unique indexes on orders are orders_pkey, orders_order_number_key and orders_idempotency_idx (queried in the clone). Only an order_number collision could reach it with a null key; order numbers come from a monotonic sequence, so I could not make it fire without resetting the sequence.
- How to reproduce or confirm: reset order_number_seq below an existing number, call place_order without a key. Not run.
- Impact: info. Unreachable in normal operation.
- Confidence: suspected (read only).
- Suggested fix: re-raise when the key is null or the lookup finds nothing.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DBM-17-S015 the test that pins the sweeper's untimed-closure guard can be satisfied by a comment

- Severity: info
- Aspect: Tests; Truth of comments and names
- Where: supabase/migrations/20260822090000_branch_availability_retention.sql:34-40 (header relies on the pin) and :122 (the comment that contains the pinned literal); the pin is supabase/tests/branch_availability_snooze_test.sql:397-402
- Effective: yes (test, not code).
- What is wrong: the test asserts `position('snoozed_until is not null' in pg_get_functiondef(...)) > 0`. The function body contains that literal in a comment at line 122 as well as in the two code guards at 127 and 138, so removing both guards leaves the assertion passing.
- Evidence: in the clone, the function definition contains the literal 4 times; with the two `and snoozed_until is not null` code guards removed from a copy of the text, the position test still returns true. Behavioural cases in the same suite still cover the untimed closure, so the exposure is limited to this one pin.
- How to reproduce or confirm: as above.
- Impact: info.
- Confidence: confirmed.
- Suggested fix: strip comments before the position test or assert behaviour only.
- Live step implied: none. Fixed since the pinned commit: no.

## Checked and not a finding

- branch_availability_sweep (retention file): body diff against `20260820140000` shows only the prune block, `rows_pruned` and the two ledger updates; the prune is inside the advisory lock, outside the guarded inner block, and survives an inner failure as the header says; `bar_started_idx` exists at `20260820111000:65`; ACL after the chain is service_role only; the cron job is untouched.
- Moyasar file: both begin functions match the Tap bodies apart from the provider argument, `provider_checkout_ref` and (for the session function) the missing guard, see S003; return types match payment_records columns (checked by running them); both are service_role only, anon and authenticated revoked, in the final chain; applying the file twice is clean (idempotent), though re-applying it after `20261003120000` would revert begin_session_attempt to the guard-less body (confirmed in the clone, prosrc length 5062 to 3384).
- order_item_notes: the three money-path body diffs show exactly the one edit the header claims (checked by diff), admin_list_orders_with_items differs from `20260806130000` only by `'note', i.note`. The note trigger runs as invoker and calls a function that authenticated cannot execute, but authenticated has no INSERT or UPDATE privilege on order_items in the chain, so it cannot fire for a client. The header says "three functions" while four are redefined (the fourth is explained in section 6 of the file); cosmetic.
- product_variants: row counts of columns, policies and indexes match docs row 59; set_lazywait_mapping and clear_lazywait_mapping gate on is_admin() before any write and are revoked from anon; `get diagnostics v_hit = row_count` into a boolean works only because every update is by primary key (at most one row).
