# DBM-18 second read: findings

Package DBM-18: `20260824130000_place_order_variants`, `20260826050000_place_order_variant_fallback`, `20260826060000_compute_order_snapshot_variant_fallback`, `20260826070000_place_order_single_tier_resolution`.

Method: every line of the four files read from the pinned tree; the effective schema was the local chain template, cloned and rolled back. Where I executed something I say so. Nothing under `results/` was read except my own two files.

Independence notes, stated so the reconciler can weigh them:

- One search I ran over `docs/` to look for recorded hashes also traversed the `results/` folder. Its output was filtered to non-`results` lines and printed nothing at all, so no first-reader text reached me.
- After I had found F-DBM-18-S001 myself (reading file 1, then executing it), I read a comment in the newer migration `20261019120000_loyalty_points_reservation.sql` that cites a first-read finding id (`F-DBM-18-001`) for the same defect. That is repository code, not `results/`. It did not shape the finding.
- The local chain template is built from a newer tree than the pinned commit (it contains `20261019120000`, which the pinned tree lacks). I used it only where the pinned definition is identical, and I say so per finding.

Verified clean, so the reconciler does not have to repeat it:

- The four recorded `prosrc` md5 values (`dcd117de`, `a37ee893`, `60b753bc`, `4d2b5d10`) and their char counts in `docs/MIGRATIONS.md:4711-4714`, the `080be48e` / 16915 and `a37ee893` / 8631 values in the headers of files 3 and 4, and `f99ed9f7` / 10229 and `8bcc3354` / 17937 recorded at `docs/MIGRATIONS.md:5111-5112`, all recompute from the files exactly (body = text between `as $$` and the closing `$$`).
- The header claim that file 2 differs from file 1 only in two tier blocks, and file 3 from file 1 only in one block, holds (diff hunks inspected).
- Hand-recomputed worked orders against an execution of file 4's `place_order` on a clone (tier 45.00, modifier 2.00, VAT 15 percent, delivery fee 15.00, loyalty 0.10 per point): pickup 2 x 47.00 gives subtotal 94.00, VAT 12.26, total 94.00; delivery 45.00 plus 15.00 gives VAT 7.83, total 60.00; delivery 2 x 45.00 with a 15 percent coupon (13.50) and 150 points (15.00) gives total 76.50, VAT 9.98, 76 points earned, ledger rows redeem balance_after 154 and earn 230 from a start of 304. All match the function's output. File 4 has no comp-member logic, so the comp case belongs to `20260826100000`.
- Refusals executed: tier of another product, retired tier and malformed uuid are refused; empty-string `variant_id` and no `variant_id` fall back to the cheapest active tier with ties broken by `sort_order`; an untiered product keeps `products.price` and records no tier.
- Out-of-order apply fails loudly: file 1 applied to a clone with `product_variants` dropped aborts at creation (`type "public.product_variants" does not exist`), because the `declare` section names the rowtype. So the missing dependency guard is not a defect.
- `compute_order_snapshot` ACL claim of file 3 holds on the chain (anon no, authenticated no, service_role yes); `begin_checkout_session` refuses with `Online payment is not available` before it calls the snapshot (`20260712160000_checkout_sessions.sql:445-449`).
- File 4's claims about `order_items` triggers hold: one BEFORE trigger (`trg_enforce_order_item_note`) and two deferrable-initially-deferred AFTER constraint triggers.
- No `\u` escapes, no carriage returns; non-ASCII characters appear only in comments (ellipsis, em dash).
- Object-level checks: all functions `security definer` with `search_path = public` and every relation reference schema-qualified; `admin_list_orders_with_items` gates on `is_staff()` before any read and `is_staff()` matches the `orders` select policy.

### F-DBM-18-S001 Online snapshot finalisation clamps the points debit but keeps the full loyalty discount, so one balance can fund several paid orders

- Severity: high
- Aspect: X02 Money path; X09 Concurrency and reliability
- Where: `supabase/migrations/20260824130000_place_order_variants.sql:651-677` (order inserted with the snapshot's `v_redeemed` and loyalty discount), `:706-717` (`insert_order_from_snapshot`: `v_redeemed := least(v_redeemed, v_bal_start)`, row updated only `if v_redeemed > 0`), and the pricing side `:590-596` (`compute_order_snapshot` prices the redemption against the live balance with no reservation). Same logic persists in the last pinned definition `supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:197-212` (and `20260826100000_comp_order_totals.sql:857-866`).
- Effective: yes (at the pinned commit the last definition of `insert_order_from_snapshot` is `20260921120000`, which carries this logic unchanged)
- What is wrong: `compute_order_snapshot` lets every checkout session redeem up to the whole current balance, and nothing holds those points while a session is open. `insert_order_from_snapshot` then writes the order with the snapshot's `loyalty_discount_amount` and `loyalty_points_redeemed`, and only afterwards clamps the debit to whatever balance is left. The discount the customer already paid less for is never clawed back, and when the clamp reaches 0 the order row keeps the unfunded `loyalty_points_redeemed` with no ledger row.
- Evidence: `:708` `v_redeemed := least(v_redeemed, v_bal_start);` then `:713-718` `if v_redeemed > 0 then ... update public.orders set loyalty_points_redeemed = v_redeemed where id = v_order.id; end if;`. Executed on a clone with file 1 installed and a balance of 150: two snapshots of the same cart both came back `redeemed 150 points, loyalty discount 15.00, total 66.00`; after both were written as online/paid orders, order 1 showed `discount 15.00 redeemed 150`, order 2 showed `discount 15.00 redeemed 66` (earn-at-creation in this version had credited 66 back), and total points debited were 216 against 300 priced. A single-order run with balance 0 gave `order says redeemed=100 discount=10.00 ; ledger rows=0 ; profile balance=0`.
- How to reproduce or confirm: clone `sma_chain_template`, insert a customer with `loyalty_points = 150`, `\i` file 1, call `public.compute_order_snapshot(<customer>, <branch>, 'pickup', <items>, null, null, 150)` twice, then `public.insert_order_from_snapshot(<customer>, <snapshot>, 'online', 'paid', null, 'moyasar')` for each, and compare `orders.loyalty_discount_amount`, `orders.loyalty_points_redeemed` and `loyalty_transactions`. Roll back.
- Impact: when online payment is on and loyalty is on, a customer who opens several checkout sessions (nothing in the database stops two being open at once) pays each at the full-balance discount and is debited once. At the pinned commit earning is deferred to delivery, so the second and later orders get the discount against a balance of 0. Exposure per extra session is the value of the balance (0.10 per point), repeatable. Whether online payment is on is unknown from here: the pinned `docs/PAYMENTS.md:68` says false, the current tree's `docs/PAYMENTS.md:42-44` says true on 2026-11-24.
- Confidence: confirmed for the finalisation behaviour (executed); likely for the two-session path (the two snapshots were computed by calling `compute_order_snapshot` directly, `begin_checkout_session` was not driven)
- Suggested fix: settle the redemption under the profile lock before the order row exists, and either refuse or reduce the discount when the balance is short; reserve points while a session is open.
- Live step implied: a migration apply (CLAUDE.md section 5) and, because it is the checkout path, an owner exception under section 6. Whether `20261019120000` has been applied is unknown to me.
- Fixed since the pinned commit: yes in the repository: `supabase/migrations/20261019120000_loyalty_points_reservation.sql:905` redefines `insert_order_from_snapshot` to settle the redemption first and record a shortfall (executed against the chain template: order says `redeemed=0 discount=10.00`, still no ledger row, shortfall recorded). Live apply status unknown.

### F-DBM-18-S002 The online snapshot ignores per-branch option closures and snooze expiry that `place_order` enforces

- Severity: medium
- Aspect: X02 Money path; X04 Order lifecycle and POS; X20 Dead code and drift
- Where: `supabase/migrations/20260824130000_place_order_variants.sql:508-515` and `:539-555` (`compute_order_snapshot`); `supabase/migrations/20260826060000_compute_order_snapshot_variant_fallback.sql:150-157` and `:207-223`. Effective copy: `supabase/migrations/20260924120000_place_order_variant_availability.sql:774-780` and `:857-870`. Compare `20260826070000_place_order_single_tier_resolution.sql:219-231` and `:289-301`.
- Effective: yes (`compute_order_snapshot` was last defined in `20260924120000`, which keeps both gaps; the local chain's body equals it)
- What is wrong: `place_order` refuses an option that the branch has closed (`branch_modifier_availability`, with lazy expiry of a timed snooze) and honours snooze expiry on products. `compute_order_snapshot`, which prices what the customer pays online, has no option-availability check at all, and its product check has no `snoozed_until` clause, so an expired snooze still blocks online while it does not block cash. Both file headers say the online path "MUST agree with the cash path"; it agrees only on the tier.
- Evidence: `:508-513` `where bpa.branch_id = p_branch_id and bpa.product_id = v_product.id and bpa.is_available = false` (no `snoozed_until`), against `20260826070000...sql:223-229` which adds `and (bpa.snoozed_until is null or bpa.snoozed_until > now())`. Executed on a clone with one option closed at the branch: `place_order` raised `P0001 An option in your cart is not available at the selected branch`; `compute_order_snapshot` returned a snapshot with total 47.00 including that option.
- How to reproduce or confirm: on a clone insert one `branch_modifier_availability` row with `is_available = false`, then call `place_order` (cash) and `compute_order_snapshot` with that modifier id.
- Impact: when card checkout is on, a customer can pay for an option the branch has closed, using a normal client with a stale menu (no forging needed). The order reaches the kitchen and cannot be made as ordered. `docs/OWNER_ACTIONS.md:944-945` records that option availability is "not yet" enforced for online sessions, so it is known; it is not recorded as a live risk now that the current tree's `docs/PAYMENTS.md:42` reports online payment on.
- Confidence: confirmed (executed on a local clone)
- Suggested fix: carry the two checks into `compute_order_snapshot` in the same shape as `place_order`.
- Live step implied: migration apply and an owner exception under section 6 (checkout path), with `20260924120000` as the base.
- Fixed since the pinned commit: no. The current tree's `20260924120000_place_order_variant_availability.sql:774-780` and `:857-870` are unchanged.

### F-DBM-18-S003 The online path enforces no modifier contract and no quantity cap

- Severity: medium
- Aspect: X10 Input handling and injection; X04 Order lifecycle and POS
- Where: `supabase/migrations/20260824130000_place_order_variants.sql:539-555` and `supabase/migrations/20260826060000_compute_order_snapshot_variant_fallback.sql:207-223` (no required, minimum, maximum or duplicate check, no quantity bound); the cash-only exemption is `supabase/migrations/20260810132000_order_modifier_contract.sql:53`; `begin_checkout_session` last pinned definition `supabase/migrations/20260826110000_checkout_zero_total_idempotency.sql` has no quantity reference.
- Effective: yes
- What is wrong: for cash orders a deferred trigger rejects a missing required group, too many from a group and a repeated modifier. For an online order that trigger returns at once (`payment_method is distinct from 'cash'`), and `compute_order_snapshot` does not check any of it either, so nobody does. `20260810132000` explains the exemption as protecting a captured payment from later catalog changes; that reasoning does not apply to a check made before the charge. The quantity cap of 50 lives only in `place_customer_order`, and `20261005120000_server_input_bounds.sql:63-70` states the online path is deliberately not covered.
- Evidence: `20260810132000...sql:53` `if v_payment_method is distinct from 'cash' then return;`. Executed on a clone: cash `place_order` refused all three (`22023 Required modifier selection is missing or below minimum`, `The same modifier cannot be selected more than once`, `Too many modifiers selected from one group`); `compute_order_snapshot` accepted the cart with the required group missing, priced a duplicated option twice (subtotal 49.00 for a 45.00 tier plus 2 x 2.00), and accepted quantity 2,000,000 of a 6.00 item (total 12000000.00). Writing that duplicated snapshot through `insert_order_from_snapshot` as online/paid, with `set constraints all immediate`, created the order with 2 identical modifier rows and no error.
- How to reproduce or confirm: on a clone, call `compute_order_snapshot` with a product whose group is required and omit its modifiers, repeat one modifier id, and set a very large `quantity`; then pass the snapshot to `insert_order_from_snapshot` with payment method `online`.
- Impact: when card checkout is on, a forged client can create a paid order that the kitchen's rules say cannot exist (missing required choice, impossible quantity), and send the POS a ticket built from it. The customer is charged for what they asked, so the direct money loss is small; the harm is orders staff cannot make and refunds. A normal client cannot reach it.
- Confidence: confirmed (executed on a local clone); reachability depends on the live online switch, which is unknown from here
- Suggested fix: validate the same contract inside `compute_order_snapshot` before any charge, including a quantity bound; leave the post-capture write unchecked as designed.
- Live step implied: migration apply and an owner exception under section 6.
- Fixed since the pinned commit: no. `compute_order_snapshot` is unchanged in the current tree (`20260924120000...sql:655` onward, no cardinality or quantity reference).

### F-DBM-18-S004 The cheapest-tier fallback charges a price that the "never above the displayed price" comment only guarantees by convention

- Severity: low
- Aspect: X02 Money path; X17 Documentation truth
- Where: `supabase/migrations/20260826050000_place_order_variant_fallback.sql:207-230`, `supabase/migrations/20260826060000_compute_order_snapshot_variant_fallback.sql:175-201`, `supabase/migrations/20260826070000_place_order_single_tier_resolution.sql:249-272`
- Effective: yes (the fallback is present in the current `place_order` and `compute_order_snapshot` bodies on the chain)
- What is wrong: the comments justify the fallback by saying `products.price` "is maintained by the importer as the cheapest tier ... so charging it matches what the customer saw and preserves 'the price charged may never exceed the price displayed'". Nothing in the database keeps that true: `product_variants` has no trigger that syncs `products.price`, and the console's product form lets an administrator save any `products.price` (RLS `products_admin_write`, `src/components/admin/MenuManagementPanel.tsx:226` loads the price into the edit form for every product). If the product price is set below the cheapest active tier, an install that sends no `variant_id` is charged the higher tier price.
- Evidence: `\d public.product_variants` triggers on the chain are `set_product_variants_updated_at`, `audit_admin_action`, `trg_product_variants_guard_open_checkout` only; `20260826050000...sql:216-219` quotes the invariant.
- How to reproduce or confirm: on a clone set `products.price` below the cheapest active tier of a tiered product and order it without `variant_id`; the line is priced at the tier.
- Impact: only a stale client (no tier picker) on a product whose price was edited by hand; the charge can exceed the card price. It also shows the invariant is a convention only.
- Confidence: likely (mechanism read; the price edit path was not driven in the console)
- Suggested fix: derive or check `products.price` from the tiers, or say in the comment that it holds only until a manual edit.
- Live step implied: none for the comment; a trigger would be a migration apply.
- Fixed since the pinned commit: no (fallback lines unchanged in the current tree's `place_order`/`compute_order_snapshot`).

### F-DBM-18-S005 A unique violation in the order insert returns an all-NULL order row when no idempotency key was sent

- Severity: low
- Aspect: X09 Concurrency and reliability; X04 Order lifecycle and POS
- Where: `supabase/migrations/20260824130000_place_order_variants.sql:326-329`, `supabase/migrations/20260826050000_place_order_variant_fallback.sql:327-330`, `supabase/migrations/20260826070000_place_order_single_tier_resolution.sql:389-392`; current tree `supabase/migrations/20261019120000_loyalty_points_reservation.sql:690-693`
- Effective: yes
- What is wrong: `exception when unique_violation then select * into v_existing ... where customer_id = v_customer and idempotency_key = p_idempotency_key; return v_existing;`. The handler assumes the violation was the idempotency index. With `p_idempotency_key` null the select matches nothing, `v_existing` stays NULL, and the function returns a composite whose every field is NULL as if it were an order. The handler also swallows a unique violation raised by any trigger fired inside that insert.
- Evidence: executed on a clone with a synthetic BEFORE INSERT trigger on `orders` raising `unique_violation`: `returned_row_is_all_null | t`. The real unique indexes on `orders` are `orders_pkey`, `orders_order_number_key` (sequence-fed by `set_order_number`) and `orders_idempotency_idx`, so organic reach is remote.
- How to reproduce or confirm: as above (trigger created inside a rolled-back transaction).
- Impact: a caller that does not check for a NULL id would show an order as placed when none exists. Reaching it needs a real collision on `order_number` or a trigger-level unique violation; none known.
- Confidence: confirmed mechanism; suspected reachability
- Suggested fix: re-raise unless the violated constraint is `orders_idempotency_idx` and a row was found.
- Live step implied: migration apply.
- Fixed since the pinned commit: no (still present at `20261019120000...sql:690-693`).

### F-DBM-18-S006 The paired suite's "resolve once" pins count source tokens, so a regression to second-pass resolution passes them

- Severity: low
- Aspect: X12 Tests
- Where: `supabase/tests/place_order_variants_test.sql:323-349` (section 9) against `supabase/migrations/20260826070000_place_order_single_tier_resolution.sql:395-443`
- Effective: yes
- What is wrong: section 9 states a property ("the write pass issues no catalog query") and checks it with five textual pins: `v_lines := v_lines ||` present, `jsonb_array_elements(v_lines)` present, and exactly one occurrence each of `order by price asc, sort_order asc, id asc`, `into v_product from public.products` and `into v_modifier`. The behavioural half runs in one transaction, where the race cannot occur, so it cannot fail for this reason either. The pinned race is the one file 4 exists to remove.
- Evidence: I added to the write loop `select * into v_variant from public.product_variants where id = (v_line ->> 'variant_id')::uuid;` and `v_unit_price := coalesce(v_variant.price, v_unit_price);` and re-ran the pin counts on the mutated body: `original {records True, replays True, cheapest 1, product 1, modifier 1}` and `mutant {records True, replays True, cheapest 1, product 1, modifier 1}`. The first pin is also satisfiable by a comment alone (`-- v_lines := v_lines ||`).
- How to reproduce or confirm: extract the body of file 4, apply the one-line mutation, run the same `like`/`regexp_matches` checks on it.
- Impact: the one property file 4 adds has no test that would fail on its regression; a later `create or replace place_order` could reintroduce the two-pass price/ticket divergence unnoticed.
- Confidence: confirmed
- Suggested fix: assert the property by behaviour with a catalog change between passes (an `after insert` hook on `orders` that edits the tier), or pin that no `product_variants` or `modifiers` read follows the order insert.
- Live step implied: none.
- Fixed since the pinned commit: no (suite identical in the current tree).

### F-DBM-18-S007 File 1's "four functions" list is incomplete: the staff report feed omits the tier

- Severity: info
- Aspect: X17 Documentation truth; X11 Client and server contracts
- Where: `supabase/migrations/20260824130000_place_order_variants.sql:9-16`; `supabase/migrations/20260806130000_admin_ranged_orders_and_stats.sql:130-132` (`admin_list_orders_for_range`)
- Effective: yes
- What is wrong: the header says four functions write or project an order line and all four must carry the tier. A fifth, `admin_list_orders_for_range`, projects `name_en`, `name_ar`, `unit_price`, `quantity` and no tier, so the console's reports (`src/components/admin/ReportsPanel.tsx:141-146`, grouped by product) cannot separate Small from Large. `export_my_data` and the customer order select do carry the tier.
- Evidence: the `jsonb_build_object` at `20260806130000...sql:130-132` lists only those five keys; on the chain `admin_list_orders_for_range` does not mention `variant_name_en` while `admin_list_orders_with_items`, `export_my_data`, `place_order` and `insert_order_from_snapshot` do.
- How to reproduce or confirm: `select prosrc from pg_proc where proname = 'admin_list_orders_for_range'` and search for `variant`.
- Impact: reports blend tiers. No order or charge is wrong.
- Confidence: confirmed
- Suggested fix: decide whether reports should split by tier; if not, amend the header.
- Live step implied: none unless reports change.
- Fixed since the pinned commit: no.

### F-DBM-18-S008 None of the four money-path migrations asserts anything about itself

- Severity: info
- Aspect: X02 Money path; X12 Tests
- Where: all four files, end of file (`20260824130000_place_order_variants.sql:798`, `20260826050000_place_order_variant_fallback.sql:414`, `20260826060000_compute_order_snapshot_variant_fallback.sql:288`, `20260826070000_place_order_single_tier_resolution.sql:474`)
- Effective: yes
- What is wrong: each file ends at `end $$;` with no verification block. The repository's later money-path migrations assert body markers, overload count and grants; these do not. The fidelity proof (body hashes of the applied text) exists only in `docs/MIGRATIONS.md:4703-4714` and `:5100-5112`, produced by hand after the apply. File 3's ACL claim ("revoked from public/anon/authenticated, execute granted to service_role") is also unchecked in the file, although it is true on the chain.
- Evidence: the last statement of each file is the closing of the function; no `do $$` block follows. `create or replace` keeps the ACL, so an ACL regression would need a drop-and-create, which none of these does.
- How to reproduce or confirm: read the last lines of the four files.
- Impact: none today; the applied bodies matched. It is the reason the transcription check had to be manual for a 700-line inline apply.
- Confidence: confirmed
- Suggested fix: none for applied history; keep the practice of pre-computing body hashes from the merged file.
- Live step implied: none.
- Fixed since the pinned commit: not applicable (history).
