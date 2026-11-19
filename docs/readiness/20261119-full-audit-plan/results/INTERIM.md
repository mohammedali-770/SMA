# Interim report: serious findings after Phase 2

Audit of commit `fe53628` (the default branch when the audit started), per
`docs/readiness/20261119-full-audit-plan/PLAN.md` §4 Phase 2. Written
2026-11-19.

## Where the audit stands

- **Phase 1 is done.** All 69 critical-tier packages have their first
  line-by-line read: governance, CI, scripts, the SQL harness, config, all 39
  database migration packages and all Edge Function packages. Their records are
  in `results/coverage/`, `results/units/` and `results/findings/`. Second,
  independent reads (Phase 4) have not started, so the verifier still reports
  every critical-tier package as outstanding. That is expected at this point.
- **Phase 2 is done.** The five risk-first cross-cutting checks are in
  `results/cross/`: X01 access control, X02 money path, X03 payments and
  refunds, X04 order lifecycle and POS, X07 secrets. The X07 history scan
  covered all 500 refs and 7,268 blobs. It found **no live server credential**
  in git history; only public-by-design client keys and test fixtures.
- **Every high finding was re-checked by a separate reviewer** whose only job
  was to refute it, on its own clone of the local database and with its own
  script. Twelve were confirmed as high. One (F-DBM-17-001) was confirmed but
  downgraded to medium. One (F-DBM-18-001) was not re-checked separately,
  because it is the same root cause as F-DBM-27-001, which was confirmed.
- **Nothing live was read or changed.** All execution was on disposable local
  copies of `sma_chain_template`.
- **Totals so far** (counted from the records): 14 reported high, of which 13
  stand after re-check (12 confirmed, plus F-DBM-18-001) and one was
  downgraded; 67 medium (58 from Phase 1, 9 from Phase 2); 317 low; 157 info.
  No critical.

## Reachability: the repository is behind Production

Most re-checkers rated these findings "not reachable today", because the
repository's documents (`docs/PAYMENTS.md`, `docs/GO_LIVE_READINESS.md` G1)
record `online_payment_enabled = false`. **That is out of date.** Card orders
were placed in Production on 2026-11-19 and reached the branch POS, for
example ticket #11 (Apple Pay, mada, 222.00 paid). So the card-payment findings
below (groups A to D, and F-DBM-04-001) apply **today**. This audit did not read
the live switches itself: that is Phase 7, which needs your approval. The
documents' stale switch state is itself a documentation finding for Phase 3.

## Summary

| # | Finding | Short version | Applies today? |
| - | ------- | ------------- | -------------- |
| A1 | F-X02-001 | Changing order type, branch, address, coupon or points within 30 minutes of opening card payment keeps the old session: the customer is charged the old total and the kitchen gets the old order | Yes, card payments |
| B1 | F-DBM-04-002 | Points spent on a cash order while a card checkout is open are still discounted on the card order | Yes, card + loyalty |
| B2 | F-DBM-27-001 / F-DBM-18-001 | Cancelling that card order refunds points that were never taken | Yes |
| B3 | F-DBM-32-001 | The same points can pay for two card orders, because the guard forgets a session after 30 minutes while its payment can run for 60 | Yes |
| C1 | F-EFP-07-001 | Two overlapping "open payment" calls create two invoices; paying the orphan one charges the customer with no order | Yes |
| C2 | F-X03-001 | Hard-deleting a product, size or option while a customer is paying for it leaves the payment captured with no order | Yes, if admins hard-delete |
| C3 | F-EFP-05-001 | The test-checkout switch admits every customer, not just you | Only while `PAYMENT_ALLOW_TEST_CHECKOUT` is on with the gateway in TEST |
| D1 | F-X04-001 | After Lazywait refuses an order, the customer's Resend still works even after the order was made or delivered, giving a second kitchen ticket | Yes, cash and card |
| D2 | F-X03-002 | An admin Retry sends an already-refunded order to the kitchen, marked paid | Yes, card |
| D3 | F-X04-002 | A refund is queued for a card order that failed at the POS even if it was then delivered, and the refund worker would pay it back | Yes, once the refund worker runs |
| E1 | F-DBM-04-001 | Deleting an account deletes the payment records of that customer's paid card orders | Yes |
| E2 | F-DBM-02-001 | Order numbers break after 999,999 (about 1 million refused calls to force it) | Not in practice |
| F1 | F-DBM-17-001 | An item note over 140 characters, sent by a hand-made request, is refused only after the card is charged | Downgraded to medium; the app caps notes |

## Suggested fix order

Fixes are not part of the audit (PLAN.md §1). This is the order suggested for
when you ask for them:

1. **B1-B3 together.** One migration: take the points when the card session
   is opened (a hold that `place_order` respects), not when the payment
   settles. Write `orders.loyalty_points_redeemed` only from what was actually
   debited. Make cancellation refund the `redeem` ledger rows, as the earn side
   already does. Money path, so its hashes move.
2. **A1.** The server reuses a session only when every input matches. The
   app's checkout key covers every input, and the app compares the returned
   total with its preview. This needs a migration plus an EAS build.
3. **C1 and C2.** Make the invoice write in `payment-initiate` conditional and
   cancel the loser. Refuse a hard delete of catalogue rows that an open
   session references, or make finalize tolerate it. This needs a function
   deploy plus a migration.
4. **D1-D3.** Refuse Resend and Retry once the order has progressed or a
   refund exists, and refuse enrolling a refund for a delivered order. This
   needs a migration.
5. **E1.** Change `payment_records.checkout_session_id` to `on delete set
   null`, and keep consumed sessions on erasure. A read-only Production count
   tells whether any real record was already lost.
6. **C3.** Before go-live, make sure `PAYMENT_ALLOW_TEST_CHECKOUT` is unset, or
   tie it to your account.
7. **E2, F1** whenever convenient.

Each fix is a live step under CLAUDE.md §5: a migration apply, a function
deploy or a build, and each needs its own approval.

## Notable medium findings from Phase 2

| ID | Statement |
| -- | --------- |
| F-X02-002 | The card path does not reserve a coupon's limited uses, so the count can pass its limit unreported |
| F-X02-003 | A card order refunded because it never reached the kitchen keeps the customer's spent points and its coupon use, and stays "paid" |
| F-X02-004 | Sales reports and CSV exports count refunded orders as sales and VAT |
| F-X03-003 | A refunded order can still be marked Delivered, which credits its points |
| F-X04-003 | Cancelling an order that has reached the POS never reaches the POS; the console does not say so |
| F-X04-004 | What the POS reports about an order is stored and read by nothing |
| F-X07-002 | The Lazywait token recorded as compromised has no record of being rotated |
| F-X01-001 | Some direct admin writes leave no audit row: add-on prices, delivery fees, campaigns, multipliers, legal documents, banners, profiles |
| F-X01-002 | A customer can make their profile look like a staff candidate in the console's role/comp search |

## A process incident during Phase 2, and its effect

The `functions` part of X01 accidentally ran the code formatter over the whole
audit working copy, reformatting 471 tracked TypeScript, JSON and YAML files
for about 25 minutes. They were restored to the committed versions before this
report was written; no audit result is committed in a reformatted file.
Agents running in that window could have cited line numbers from the
reformatted copies, so every `file:line` citation into an affected file in
`results/cross/` was checked mechanically. The formatted copies were
regenerated, and each cited line was compared in both versions against the
quote next to it. Of 289 citations, none matched only the reformatted text
once read by hand. The one the script flagged is correct against the original
file. Phase 4's second reads re-check citations anyway.

## The findings in full

### A. A card checkout charges for the order the customer started, not the one on screen

#### F-X02-001 A card checkout reuses the old session for the same cart even when the order type, branch, address, coupon or points changed, so the customer pays and receives the old order

- Severity: high
- Aspect: money, client and server contracts, order lifecycle
- Where: supabase/migrations/20260826110000_checkout_zero_total_idempotency.sql:77-98 (`public.begin_checkout_session`, the idempotent lookup); apps/mobile/src/features/cart/cartOrderBody.ts:44-46 (`cartOrderSignature`, items only); apps/mobile/src/store/CartProvider.tsx:51-57 (key rotates only on that signature); apps/mobile/src/features/checkout/pendingSession.ts:63-65 (`cartChangedSince` compares the same key); apps/mobile/src/features/checkout/CheckoutScreen.tsx:823-833 and 868-888 (resumes the saved session, then begins with `idempotencyKey: cart.idempotencyKey`)
- Effective: yes (last definition of `begin_checkout_session`; the app code is the pinned tree)
- What is wrong: the server returns any `pending_payment` session inside its 30-minute window for the same customer and key, without comparing branch, order type, address, coupon, points or notes with the call in hand. The app's key stands only for the item list, so changing anything else keeps the key. Either the app's recovery resumes the saved session (`cartChangedSince` is false because the key did not change), or, once that session's attempts were closed, `checkout.begin` gets the old session back from the server. The customer is then invoiced the old total and the order is created from the old snapshot, while the checkout screen shows the new choices and the new total. The app never compares `session.total` with its preview.
- Evidence: on the clone as one customer with key `K`: `begin_checkout_session(branch 1, 'pickup', cart, no address, no coupon, 0 points, K)` returned `3c08c22f | pickup | branch 1 | 82.90 | 0.00 | 0.00`. The same call with `'delivery'`, an address and `SEEDFIX10` returned `second | 3c08c22f | pickup | branch 1 | 82.90 | 0.00 | 0.00 |` (no address, no fee, no discount). With branch 2, pickup and 300 points it returned `third | 3c08c22f | pickup | branch 1 | 82.90 | 0.00`. `select count(*) from checkout_sessions where idempotency_key = K` gave 1. In the app, `cartOrderSignature(items)` is `JSON.stringify(cartOrderItems(items))` (cartOrderBody.ts:44-45) and the key is rotated only in `useEffect(() => setIdempotencyKey(uuidv4()), [orderSignature])` (CartProvider.tsx:55-57); `grep -n "\.total\b"` over `features/checkout/*.tsx` finds only `TotalsCard.tsx:84`, the preview total (known positive: the same grep finds it).
- How to reproduce or confirm: on a clone, as a customer, call `begin_checkout_session` twice with the same `p_idempotency_key` and different `p_order_type`, `p_branch_id`, `p_coupon_code` or `p_loyalty_points`; compare the returned rows. In the app: start a card payment for a pickup order, close the payment page, switch to delivery (or apply a coupon, or turn points on), and pay; the hosted page shows the old amount and the receipt shows a pickup order.
- Impact: a customer who changes how or where they want the order within 30 minutes of opening a card payment is charged for, and the kitchen receives, the order they first started: a delivery customer gets a pickup ticket at the first branch, a coupon or points the screen showed are not applied, and the charge is higher than the figure on screen. Reachable once card payments are on (`online_payment_enabled`, off according to docs/PAYMENTS.md; live value not read).
- Confidence: confirmed for the server (executed); likely for the app flow (read, not run on a device). The "cart changed" fix of 2026-11-18 (`abandonSession`, payment-verify/index.ts:147-171) covers only an item change, because it keys on the same signature.
- Suggested fix: reuse a session only when its inputs match (store a fingerprint of branch, type, address, coupon, points, notes and items, and refuse or replace on mismatch), and make the app's key, or a second checkout key, cover every input it sends; have the app compare the returned `total` with its preview before opening payment.
- Live step implied: a migration apply and an EAS build (both owner actions under §5).

**Independent re-check** (`results/cross/verdicts/F-X02-001.md`): verdict **confirmed**, severity after re-check **high**. Reachability as the re-checker read it from the repository: Not reachable today if `docs/PAYMENTS.md` §1 is still true: `app_settings.online_payment_enabled` is false (read 2026-11-13 and not re-read by me), and `payment-initiate` refuses customer checkout while Moyasar is in TEST mode. Even with payment off, the lookup returns an existing pending session, because it runs before the gate. But no new session can be created while payment is off, so nothing exists to return.

### B. One points balance can be spent twice, and cancelling can mint points

#### F-DBM-04-002 insert_order_from_snapshot keeps the loyalty discount when it cannot deduct the points
- Severity: high
- Aspect: money, concurrency, truth of comments
- Where: supabase/migrations/20260712160000_checkout_sessions.sql:373-388 (`public.insert_order_from_snapshot`); supabase/migrations/20260712170000_checkout_sessions_hardening.sql:103-115 (same function, six arguments); effective definition supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql
- Effective: yes (effective body read on the clone, lines 75-76: `select coalesce(loyalty_points, 0) into v_bal_start ... for update;` / `v_redeemed := least(v_redeemed, v_bal_start);`)
- What is wrong: the order is inserted first with the snapshot's `loyalty_discount_amount` and `total`. Only afterwards is the redemption clamped to the live balance. When the balance has fallen since checkout, fewer points (possibly none) are deducted, but the discount, the total charged and the order's `loyalty_points_redeemed` keep the snapshot's figures. The comment calls the clamp a safety ("so a balance spent elsewhere between checkout and payment can never drive it negative", 20260712160000:373-375); it is in fact the point where the shortfall becomes a free discount. The only cross-path guard, the attempt-time check in `begin_session_attempt`, counts other card sessions but not cash orders, and `place_order` does not count points reserved by open card sessions.
- Evidence: local run on the effective chain. Customer balance 150, loyalty on, 0.10 SAR per point. `begin_checkout_session(... pickup, 2 x 25.00, p_loyalty_points 150 ...)` gave total 35.00, `loyalty_discount_amount` 15.00, redeemed 150. `begin_session_attempt` passed (balance 150 covers 150). The same customer then called `place_order(... 150 points ..., 'cash')`: total 35.00, discount 15.00, balance 0. `finalize_checkout_session(<session>, 'moyasar', 'pay_leak1', 35.00, 'SAR')` then created the card order. Stored rows: `SM-2026-000003|cash|35.00|15.00|150` and `SM-2026-000004|online|35.00|15.00|150`; final balance 0; ledger `redeem -150` once (plus two `earn_pending 35`). 150 points bought 30.00 SAR of discount, and the second order records a redemption with no ledger row. No suite exercises the clamp branch (`grep -rn "spent elsewhere\|least(v_redeemed" supabase/tests/` finds nothing; the term `clamp` finds `admin_lazywait_sync_monitor_test.sql:12`, so grep works there).
- How to reproduce or confirm: as above on a clone of the template, with `app_settings.online_payment_enabled = true`, using `set_config('test.auth_uid', <user>, false)` to act as the customer.
- Impact: a customer can spend one points balance twice, once in cash and once by card, inside one card session's lifetime: the second order is discounted for points it never takes. The loss per cycle equals the points balance's value. Needs card payments and loyalty enabled. Reports that sum `orders.loyalty_points_redeemed` overstate redemptions against the ledger.
- Confidence: confirmed (executed locally on the effective chain).
- Suggested fix: decide at finalize, under the profile lock, before inserting the order: either reserve points at session start (a ledger hold `place_order` respects), or, when the live balance no longer covers the redemption, record the shortfall and do not treat the snapshot as settled (for example route it to manual review), rather than clamping silently.
- Live step implied: a migration apply; possibly an Edge Function change if finalize must refuse.

**Independent re-check** (`results/cross/verdicts/F-DBM-04-002.md`): verdict **confirmed**, severity after re-check **high**. Reachability as the re-checker read it from the repository: Not reachable today, according to the repository's own records. I did not read
Production.

#### F-DBM-27-001 A card order whose points were spent elsewhere keeps the unclamped redemption on the order row, so cancelling it credits points that were never debited

- Severity: high
- Aspect: money, concurrency, state machines, truth of comments
- Where: supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:129 (`v_redeemed` read from the snapshot), :158 (`v_earned, v_redeemed,` inserted into `orders.loyalty_points_redeemed` before any balance check), :196-197 (`select ... for update; v_redeemed := least(v_redeemed, v_bal_start);`), :206-213 (the row is corrected only `if v_redeemed > 0`), all in `public.insert_order_from_snapshot`; the refund it feeds, supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql, `public.admin_set_order_status` body lines 65 and 107-121 (`v_redeemed := greatest(0, coalesce(v_order.loyalty_points_redeemed, 0));` then `v_balance := v_balance + v_redeemed;`)
- Effective: yes (20260921120000 is the last of six definitions of `insert_order_from_snapshot`; 20260918120000 is the last of three of `admin_set_order_status`; the callers `begin_checkout_session` (20260826110000) and `finalize_checkout_session` (20260712170000) are their last definitions; chain body md5 `0a3dcc0c6c6e`)
- What is wrong: the order is inserted with the snapshot's redemption, then the redemption is clamped to the live balance. When the clamp lands on 0, the `if v_redeemed > 0` branch is skipped, so no `redeem` ledger row is written, no point is debited, and `orders.loyalty_points_redeemed` keeps the snapshot figure. `admin_set_order_status` refunds `orders.loyalty_points_redeemed` on cancellation, without checking the ledger for a matching `redeem` row, so it credits points the order never took. (With a partial clamp the row is corrected to the clamped figure, so only the full-shortfall case mints.) The cancellation code itself says it reverses "only what was ACTUALLY CREDITED" for the earn side, reading the ledger; the redemption side still reads the order row.
- Evidence: on the clone, customer balance 100, `loyalty_enabled`, `min_points_to_redeem = 0`, `online_payment_enabled = true`. `begin_checkout_session(pickup, 2 x 32.00, 100 points)` gave `pending_payment|64.00|10.00|54.00|100`. `begin_session_attempt(<session>, 'moyasar', 'test', 30)` opened an attempt (the multi-session guard passed, balance 100 covers 100). The same customer then called `place_customer_order(..., 100, ..., 'cash')`: `cash|100|10.00|54.00`, balance 0. `finalize_checkout_session(<session>, 'moyasar', 'pay_race_1', 54.00, 'SAR')` created the card order: `online|100|10.00|54.00|paid`, balance still 0. Ledger: `cash|redeem|-100|0`, `cash|earn_pending|54|0`, `online|earn_pending|54|0`, no `redeem` row for the card order. An admin then cancelled the card order: `bal_after_cancel|100`, ledger `online|adjustment|100|100`. Cancelling the cash order too: `bal_after_both_cancel|200`. The customer started with 100 points, received two 10.00 SAR discounts, and ends with 200 points. No suite exercises the clamp branch: `grep -rn "least(v_redeemed\|spent elsewhere" supabase/tests/` returns one line, `moyasar_begin_attempt_test.sql:481` ("Points spent elsewhere also block a REUSE of that open attempt"), which tests the attempt-time guard in `begin_session_attempt`, not the clamp in `insert_order_from_snapshot`; no suite cancels an order whose redemption was clamped.
- How to reproduce or confirm: clone the template; run the sequence above inside a transaction, acting as the customer with `set_config('request.jwt.claim.sub', <id>, true)` or `test.auth_uid`, and as admin with `test.is_admin = true`; read `profiles.loyalty_points` and `loyalty_transactions` after each step. Script kept at the scratchpad path `dbm27/race2.sql` (not in the repository).
- Impact: with card payments and loyalty on, a customer who opens a card checkout, spends the same points on a cash order while the card page is open, and then pays, gets a second discount for no points; if either order is then cancelled (a customer request, a kitchen problem, the cancelled-paid-order refund path), the balance is credited with points that were never taken. Repeated, the balance grows without bound. Reports summing `orders.loyalty_points_redeemed` overstate redemptions against the ledger. Requires `online_payment_enabled`, which the repository's documents say is false today (`docs/PAYMENTS.md:68`, not verified live here), so this is high rather than critical; it becomes reachable the moment card payments are switched on.
- Confidence: confirmed on the local chain. Whether Production holds `online_payment_enabled = true` at the pinned commit is unknown (live state not read in this package).
- Suggested fix: settle the redemption before inserting the order, under the profile lock; when the live balance no longer covers the snapshot, do not silently clamp (route to manual review or refund); write `orders.loyalty_points_redeemed` only from the amount actually debited; and make the cancellation refund read the `redeem` ledger rows for the order, as the earn reversal already does. Points reserved by an open card session also need to be respected by `place_order` (F-DBM-04-002).
- Live step implied: a migration apply (money path, owner approval); possibly an Edge Function change if finalize must refuse; data review of any existing order whose `loyalty_points_redeemed` has no matching `redeem` row.

**Independent re-check** (`results/cross/verdicts/F-DBM-27-001.md`): verdict **confirmed**, severity after re-check **high**. Reachability as the re-checker read it from the repository: It needs card checkout to work in Production: `app_settings.online_payment_enabled = true`,
`20260824100000` and `20261003120000` applied (otherwise `begin_session_attempt`
does not exist), and the Moyasar payment functions deployed. The repository
says this is off today. `docs/PAYMENTS.md:58` and `:68` say
`online_payment_enabled` is false (read 2026-11-11), and `docs/APP_STORE_SUBMISSION.md:900`
lists card payment as "off ... Dormant". Later work in this repository's
history (Moyasar go-live applies and deploys) means the migration and deploy
state may have moved since. I did not read live state, so whether it is
reachable today is unknown until someone reads Production. Once the flag is on,
any signed-in customer with points can reach it without help. An admin
cancellation, or any path that calls `admin_set_order_status(..., 'cancelled')`,
mints the points. Existing Production orders where `loyalty_points_redeemed > 0`
has no matching `redeem` ledger row would show whether it has already happened.
That is an aggregate read, and nothing here authorises it.

#### F-DBM-18-001 A paid snapshot order keeps its loyalty discount when the points are gone, and cancelling it later mints the points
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

**Independent re-check:** not run separately; it is the same root cause as F-DBM-27-001, which was confirmed.

#### F-DBM-32-001 The loyalty multi-spend guard stops counting a session when the session expires, while its payment can still be captured

- Severity: high
- Aspect: X02 money path, X03 payments and refunds, X09 concurrency
- Where: supabase/migrations/20261003120000_moyasar_only_payments.sql:281-283 (`public.begin_session_attempt`, the `v_other` sum), with :253 (`v_expires` from `now()`, not bounded by the session) and :266-269; consequence in `public.finalize_checkout_session` (accepts `expired`, effective body) and `public.insert_order_from_snapshot` (effective body from 20260921120000_loyalty_earn_snapshot_path.sql)
- Effective: yes (no later definition of `begin_session_attempt`; the effective body on the clone hashes `49fd86c5433c`, this file's)
- What is wrong: the guard counts another session's points only while that session is `pending_payment` and `expires_at > now()` (:283). A session's window is fixed at 30 minutes from creation (`checkout_sessions.expires_at` default `now() + 30 min`), but the attempt this function opens lives for `now() + clamp(p_expiry_minutes, 5, 60)` from the moment payment starts (:253), and payment-initiate bounds the Moyasar invoice by the attempt's `expires_at`, not the session's (`supabase/functions/payment-initiate/index.ts:235-249`, `invoiceExpiryForAttempt` in `_shared/moyasar.ts:427-441`). `finalize_checkout_session` deliberately accepts an `expired` session ("A captured payment must never be refused", effective body). So from the session's expiry until its attempt's expiry (up to about 30 minutes at the default, up to 60 with `invoice_expiry_minutes = 60`), the session's invoice is payable but its points are invisible to the guard. A second session redeeming the same points opens its own attempt, both are paid, and `insert_order_from_snapshot` clamps the second deduction (`v_redeemed := least(v_redeemed, v_bal_start)`) while keeping the second discount. Header item 1 (:14-29) says the guard closes exactly this ("two live checkout sessions can each be paid with the same points"); it closes it only while both sessions are inside their 30-minute windows.
- Evidence: script `dbm32_repro1.sql` (scratchpad) on a clone of `sma_chain_template`. Customer balance 100. Session B (snapshot `loyalty_on` true, 80 points, `loyalty_discount_amount` 8, total 42) opens its attempt with `p_expiry_minutes` 60; B's `expires_at` is then set 1 second in the past and its status `expired` (what 30 minutes and `begin_checkout_session`'s sweep would do); session A with the same 80 points then calls `begin_session_attempt`. Output: `B attempt 7c57380a expires t, A attempt fc46a0f7 opened (guard passed)`, then after `finalize_checkout_session` on both: `order1 redeemed 80 discount 8.00, order2 redeemed 20 discount 8.00, balance now 0`. 100 points held bought 16.00 SAR of discount priced at 160 points; 60 of the points redeemed were never held. The paired suite does not catch it: `moyasar_begin_attempt_test.sql` case 11 sets the other session `expired` and asserts the first may then pay, with no attempt on the expired one. `grep -rln -i "abandon" supabase/functions apps/mobile/src`, then `grep -n -i abandon` on the hits, shows the only thing that closes an old session's invoice is the app calling `action: 'abandon'` (`payment-verify/index.ts:52`, `apps/mobile/src/services/api.ts:498`), which a second device or a direct API caller does not do.
- How to reproduce or confirm: `createdb -T sma_chain_template <clone>`, then `psql -d <clone> -f dbm32_repro1.sql` (it rolls back). To confirm on the real flow, run two checkouts for one account on two devices: start card payment on the first in its last minutes, build and pay a second cart with the same points, then pay the first invoice.
- Impact: a customer can spend one points balance on two card orders. Loss per cycle is the value of the points redeemed (0.10 SAR per point live, per docs/readiness/20261113-card-payments-gaps.md PG-31), uncapped by anything but the balance; the second order records `loyalty_points_redeemed` 20 against a discount priced at 80. Reachable only once online payment is on (`online_payment_enabled` was off live on 2026-11-13 per docs/GO_LIVE_READINESS.md G1; current live value not read). The same clamp is reached from a cash order: see F-DBM-04-002, which is the root cause in `insert_order_from_snapshot`; this finding is the separate gap in the guard this file adds.
- Confidence: confirmed for the database behaviour (executed locally on the effective chain); that the Moyasar hosted page still takes a payment after the session window, up to the invoice's `expired_at`, is likely from the code but not exercised against Moyasar.
- Suggested fix: count another session's points while it has a live `initiated` attempt (`payment_records.expires_at > now()`), not only while the session itself is live; or cap the attempt's `expires_at` at the session's `expires_at`; and fix the root clamp per F-DBM-04-002.
- Live step implied: a migration apply (money path, §5), named by version; possibly a payment-initiate deploy if the invoice bound changes.

**Independent re-check** (`results/cross/verdicts/F-DBM-32-001.md`): verdict **confirmed**, severity after re-check **high**. Reachability as the re-checker read it from the repository: What decides whether this can happen today:

### C. A card payment can be captured with no order, or paid with test cards

#### F-EFP-07-001 Two concurrent payment-initiate calls open two invoices and the later write orphans one, so a customer can pay an invoice no order or session will ever match

- Severity: high
- Aspect: money, concurrency
- Where: `supabase/functions/payment-initiate/index.ts:188-195` (persist update), `:217-233` (reconcile on a reused attempt), `:274-281` (create); effective `public.begin_session_attempt` and `public.begin_payment_attempt` (reuse branch); `supabase/functions/payment-webhook/index.ts:163-181` (lookup by `provider_checkout_ref`)
- Effective: yes
- What is wrong: `begin_*_attempt` commits the attempt before the invoice is created, and returns it to a second concurrent caller as `reused = true` with `provider_checkout_ref` null. That caller reconciles with `findInvoiceByReference`; if the first caller's create has not yet landed at Moyasar the list is empty, so it creates a second invoice. Both callers then persist with an unconditional `update(...).eq('id', attemptId)`, so the row keeps only the last invoice id, while each caller has already been handed (or is about to hand out) its own checkout URL. The other invoice belongs to no row. Its payment is acknowledged by the webhook as an unknown payment, `payment-verify` never asks it (it reads only `provider_checkout_ref` of attempt rows), and the session gets no order.
- Evidence: `:188-195` `await admin.from('payment_records').update({ provider_checkout_ref: invoiceId, checkout_url: invoiceUrl, ... }).eq('id', attemptId);` (no `.is('provider_checkout_ref', null)` guard). Clone, `begin_session_attempt`: `select * into v_existing from public.payment_records where checkout_session_id = p_session_id and provider = v_provider and status = 'initiated' ... return query select v_existing.id, ..., true;`. `payment-webhook/index.ts:165` `.eq('provider', 'moyasar').eq('provider_checkout_ref', invoiceId)` then `:174-181` `error: 'unknown payment'` and `return json({ status: 'acknowledged', reason: 'unknown payment' }, 200)`. Scratch run on the repository fakes, call A held before its POST reaches Moyasar, call B started 300 ms later: `["before-post","A",200,"inv_2","B",200,"inv_1","posts",2,...,"attempts",1,"stored",["inv_2"]]`, then paying `inv_1` and delivering its webhook: `["webhook for orphan invoice","inv_1",200,{"status":"acknowledged","reason":"unknown payment"},"session order_id",null]`. With A's invoice already created before B runs, B adopts it correctly (`"posts",1`), so the window is A's create latency.
- How to reproduce or confirm: in a scratch Vitest file that mocks `_shared/supabaseClient.ts` as `paymentInitiateGuards.test.ts:7-10` does, wrap `globalThis.fetch` so the first `POST /v1/invoices` waits on a promise; start `call('payment-initiate', { checkoutSessionId })`, wait, run a second identical call, release the first; then `moyasar.pay(<the invoice id not stored on the attempt>, 'pay_x', 'paid')` and `webhook(payment)`.
- Impact: a customer charged with no order created, visible only as a `skipped` `integration_sync_logs` row with `error = 'unknown payment'`. The server has no guard; the app's guard is a per-component ref (`apps/mobile/src/features/checkout/CheckoutScreen.tsx:913-914`). A remount of the checkout screen or a cold start while the first initiate is in flight goes through recovery, which answers `resume` for an unresolved session and calls `runOnlinePayment` again (`CheckoutScreen.tsx:319-328`, `pendingSession.ts:239`), which is a second concurrent initiate. The window is the invoice create latency, up to the 15 s timeout (`:280`), longer through a slow static-IP proxy. Reachable only while online payment is enabled.
- Confidence: confirmed for the server mechanism (executed on the repository's fakes, which model the RPC reuse and the webhook lookup); likely for the client trigger, which was read and not executed. Settled by a device test that backgrounds or leaves the checkout during "opening".
- Suggested fix: make the persist conditional (`.is('provider_checkout_ref', null)`) and, when it matches no row, cancel the invoice just created and answer with the stored one; or serialise invoice creation per attempt (a claim column set by the RPC). Also consider having the webhook fall back to `metadata.reference_transaction` to find the attempt.
- Live step implied: Edge Function deploy of `payment-initiate` (owner action, §5; payment freeze §6 if still in force).

**Independent re-check** (`results/cross/verdicts/F-EFP-07-001.md`): verdict **confirmed**, severity after re-check **high**. Reachability as the re-checker read it from the repository: Reachable only while online payment is switched on, with the payment
`integration_settings` row enabled, naming Moyasar, in live mode (or in TEST
mode with test checkout allowed), and with a deployed `payment-initiate` that
matches this source. The repository's last recorded live reading is
`online_payment_enabled = false`, read live on 2026-11-18
(`docs/OWNER_ACTIONS.md:3924-3925`). The 2026-11-18 TEST-mode phase
(`docs/PAYMENTS.md:391-393`) could let a sandbox charge hit the same path.
Today's live value of `app_settings.online_payment_enabled`, the payment row's
`enabled` and `mode`, and the deployed `payment-initiate` version decide it.
None of these can be read from the repository.

#### F-X03-001 Deleting a product while a customer is paying for it leaves the payment captured and no order

- Severity: high
- Aspect: payments, order lifecycle, money path
- Where: `public.insert_order_from_snapshot` (insert into `order_items`, body line 54) called from
  `public.finalize_checkout_session` (body line 31); FK `order_items_product_id_fkey`;
  `src/lib/api.ts:1063` (`deleteProduct: (id) => wrapDelete('products', id)`) and `:1140-1142`;
  `src/components/admin/MenuManagementPanel.tsx:557`; policy `products_admin_write` (`ALL`, `is_admin()`);
  `supabase/functions/_shared/moyasarVerify.ts:402-411`
- Effective: yes
- What is wrong: a checkout session freezes product ids in its snapshot, and the order is written
  only after Moyasar captures the payment. Nothing stops an administrator from hard-deleting a
  product (or, by `product_variants_product_id_fkey` CASCADE, its sizes) in that window: the
  console's Delete calls a plain `delete` on `products`, no trigger guards it, and the order-history
  FK is `ON DELETE SET NULL`, so the delete succeeds even for a product that was ordered before. The
  later insert of a line naming the deleted id fails the FK, `finalize_checkout_session` rolls back,
  and the captured payment has no order. The same class was handled for addresses
  (`trg_addresses_guard_live_checkout`) but not for products, variants or modifiers.
- Evidence: probe on clone `x03_1`, one transaction: customer `begin_checkout_session` for a probe
  product (session total 20.00); `begin_session_attempt(..., 'live', 30)` as `service_role` →
  `attempt_opened t | 20.00 | live`; admin with `aal2` claims, `is_admin()` → `t`,
  `delete from public.products where id = <probe>` → `DELETE 1`; then
  `finalize_checkout_session(<session>, 'moyasar', 'pay_x03probe', 20.00, 'SAR', ...)` →
  `ERROR: insert or update on table "order_items" violates foreign key constraint "order_items_product_id_fkey"`
  with context `insert_order_from_snapshot ... line 49` / `finalize_checkout_session ... line 26`;
  afterwards the session is `pending_payment` with no order and the attempt `initiated`. FK delete
  actions read from `pg_constraint`: `order_items_product_id_fkey|n`, `order_items_variant_id_fkey|n`,
  `order_item_modifiers_modifier_id_fkey|n`, `product_variants_product_id_fkey|c`. Triggers on
  `products`: only `set_products_updated_at` and `audit_admin_action`. No SQL function deletes
  catalog rows (every `delete from` in `public` listed; the same query lists the known positive
  `begin_checkout_session|delete from public.checkout_sessions`). In TypeScript the RPC error becomes
  `finalize_failed`, which F-EFP-04-001 shows is acknowledged and never retried; here a retry could
  not succeed anyway, because the product is gone.
- How to reproduce or confirm: as above on a clone of `sma_chain_template`, inside `begin ... rollback`.
- Impact: once card payments are on, a customer is charged and receives nothing; the only signal is
  R17 (logged `finalize_failed`) in the console, which reaches nobody outside it (PG-10), and the
  money goes back only by a hand refund (M4). The window is the whole checkout (session up to 30
  minutes, invoice up to 60), so an ordinary menu clean-up during service is enough.
- Confidence: confirmed on the local chain; whether administrators hard-delete products in practice
  (rather than deactivate) is unknown and would be settled by a Production count of audit rows for
  deletes on `products`.
- Suggested fix: refuse a hard delete of a product, size or option referenced by a live
  `pending_payment` session (as the address guard does), or soft-delete only; and make
  `insert_order_from_snapshot` tolerate a vanished catalog row for an already-captured payment,
  since the snapshot already carries the names and prices.
- Live step implied: a migration apply (owner approval, named by version); a console change ships
  on merge.

**Independent re-check** (`results/cross/verdicts/F-X03-001.md`): verdict **confirmed**, severity after re-check **high**. Reachability as the re-checker read it from the repository: Not reachable today, according to the repository's own records. `docs/PAYMENTS.md:68` and the worktree's `CLAUDE.md` say that `app_settings.online_payment_enabled` is false and the Moyasar row is in TEST mode. `begin_checkout_session` refuses every card checkout while the switch is off, and a TEST attempt never confirms. I did not verify those live values, because live reads are out of scope.

#### F-EFP-05-001 The test-checkout switch admits every customer, so while it is on anyone can pay real orders with published test cards

- Severity: high
- Aspect: money, authorization, payments
- Where: `supabase/functions/_shared/paymentTestCheckout.ts:23-29` (`allowTestModeCheckout`); call sites
  `supabase/functions/payment-initiate/index.ts:379`, `:441`, `:521`, and `supabase/functions/_shared/moyasarVerify.ts:342`;
  POS payment line `supabase/functions/lazywait-sync/index.ts:242`, `supabase/functions/_shared/posPaidFlag.ts:111-143`
- Effective: unknown (the code is what runs once deployed; whether the secret is set in Production cannot be read
  from the tree, and this audit reads no secrets)
- What is wrong: The switch is a single global boolean. `allowTestModeCheckout()` takes no caller, account or order
  argument: `return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true';`. Every call site combines it only
  with modes. Initiate checks `attemptMode === 'test' && configuredMode === 'test' && allowTestModeCheckout()`.
  Confirmation checks `attempt.mode === 'test' && allowTestModeCheckout()`. So while the secret is `true`, the
  gateway is in TEST and the console's Online Payment switch is on (which `docs/OWNER_ACTIONS.md` §60 steps 2-4 tell
  the owner to do), every signed-in customer of the public app can pay any order with Moyasar's published test
  cards. `docs/OWNER_ACTIONS.md:5720-5722` lists them, and Moyasar publishes them too (numbers not repeated here,
  per §2.2). The order is then created
  paid, and the payment line the branch POS receives does not say it was a test. `lazywait-sync` reads the paid
  record as `select('id, provider_ref, card_scheme, card_last_four, raw')`, with no `mode`. `posOrderPayments`
  writes `status: 'approved'` unconditionally. The documentation frames the switch as the owner testing ("Tell the
  branch before you test, or use a branch whose POS you can ignore", `docs/OWNER_ACTIONS.md` §60). Nothing in the
  code confines it to the owner.
- Evidence: `paymentTestCheckout.ts:25` `return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true';`.
  `payment-initiate/index.ts:379` `return attemptMode === 'test' && configuredMode === 'test' && allowTestModeCheckout();`.
  `moyasarVerify.ts:342` `if (!(attempt.mode === 'test' && allowTestModeCheckout())) {`.
  `lazywait-sync/index.ts:242` `admin.from('payment_records').select('id, provider_ref, card_scheme, card_last_four, raw')`.
  `posPaidFlag.ts:136` `status: 'approved',`.
  `docs/PAYMENTS.md` §3: "A test order is a real order. It is created paid, goes to the branch POS like any card
  order (a real kitchen ticket), earns loyalty points on delivery". `paymentTestCheckout.test.ts:181-192`, run
  locally, shows a test card creating an order with `payment_status: 'paid'` for the ordinary customer the runtime
  signs in as (`paymentRuntime.ts:86`, `Bearer customer-jwt`). No allowlist is consulted.
- How to reproduce or confirm: run `npx vitest run supabase/functions/_shared/paymentTestCheckout.test.ts`. The case
  "switch 'true': the webhook confirms it and the order is created paid" passes for an arbitrary customer. Read the
  four call sites above: none takes or checks a caller identity.
- Impact: while the testing-phase configuration is in place, any customer who knows Moyasar's public test numbers can
  obtain real food for no money. Branch staff see an approved card payment on the ticket. Loyalty points accrue on
  delivery, and reports count the order. Only `payment_records.mode = 'test'` records the difference, and only the
  console shows it. The customer app is live to real customers (`CLAUDE.md` §7), so the exposure is not limited to
  the owner's device.
- Confidence: confirmed for the code path. Whether it is reachable today is unknown: that needs read-only
  confirmation of whether the `PAYMENT_ALLOW_TEST_CHECKOUT` secret exists (Supabase lists secret names without values),
  the payment row's `public_config.mode` and the Online Payment switch.
- Suggested fix: bind the exception to an allowlist of accounts, for example staff or a named test-customer list
  checked server-side from the authenticated caller in `payment-initiate` and from the order's customer at
  confirmation. Separately, carry `mode` into the POS payment line or the ticket notes so a test payment is never
  shown to a branch as approved.
- Live step implied: an owner decision. While the secret is set and the gateway is in TEST, either unset the secret
  (§5 action) or accept the exposure explicitly. Any fix is a deploy of `payment-initiate`, `payment-verify`,
  `payment-webhook` and `payment-test-config`, plus `lazywait-sync` for the POS line.

**Independent re-check** (`results/cross/verdicts/F-EFP-05-001.md`): verdict **confirmed**, severity after re-check **high**. Reachability as the re-checker read it from the repository: The code path is certain. Whether it is reachable today depends on live state that the repository cannot show. All of the following must hold:

### D. The POS and refunds can contradict each other

#### F-X04-001 A customer Resend is accepted on an order the branch has already made or delivered, creating a second kitchen ticket; the receipt and pushes ignore the order's progress

- Severity: high
- Aspect: order lifecycle, POS, idempotency, notifications, client and server contracts
- Where: `supabase/migrations/20261012120000_cancelled_orders_guard.sql:178-237` (`public.request_customer_pos_resend`, only status test at `:194`); `supabase/migrations/20260813143000_manual_only_pos_resend.sql:104-129` (`public.customer_manual_pos_resend_eligibility`, no status argument) and `:76-82` (`public.normalize_known_pos_failure_for_manual_resend`, clears the marker); `supabase/migrations/20261015120000_cancelled_order_followups.sql:253` (`public.requeue_lazywait_order`, same gap for the admin Retry); `supabase/functions/_shared/lazywait.ts:345-351`; `supabase/functions/lazywait-sync/index.ts:662-674`; `apps/mobile/src/features/orders/orderConfirmation.ts:205-213`; `apps/mobile/src/features/orders/view/ConfirmationHero.tsx:18-19`
- Effective: yes (effective bodies read from the clone)
- What is wrong: every POS-outcome decision reads the sync columns and treats `orders.status` only as "cancelled or not". When a Create Order is refused with any 4xx other than 429, the worker writes `blocked` with `sync_last_error`, and the BEFORE trigger then clears the may-have-sent marker, so the order becomes resendable. If the branch meanwhile takes the order by hand and staff move it to `preparing`, `ready` or `delivered`, the customer receipt still says the order was not sent and offers Resend, the server accepts the Resend, the worker sends a new Create Order, and a "confirmed" push follows. The admin Retry has the same gap. The server holds the signal that the order is being or has been fulfilled and does not consult it.
- Evidence: `scenarios.sql` case A on clone `x04_1`. A cash order recorded `blocked`/`client_error_409` after the gate (`marker = f` afterwards); an AAL2 admin moved it `preparing → ready → delivered`; then as the customer `request_customer_pos_resend` returned `{"state": "sending_to_branch", "outcome": "accepted"}`, the row read `delivered | pending`, and a second claim and gate returned `sent`, ending `delivered | synced` with `pos_confirmed/pending` queued. Eligibility source: `when p_sync_state not in ('failed','dead_letter','blocked') then 'not_failed'` (`20260813143000_manual_only_pos_resend.sql:127`), no status term. Client: `if(o.status==='cancelled'){` is the only status branch before `deriveCustomerOrderState` (`orderConfirmation.ts:206`).
- How to reproduce or confirm: run `scenarios.sql` case A (the script is reproduced in method step 4) on a fresh clone of `sma_chain_template`.
- Impact: a second ticket for food already made or handed over, and a "confirmed" message for an order that is finished. The realistic trigger is a period of POS refusals (a licence 403, a mapping 400 or 422) during which the branch works from the console, after which customers press the Resend their receipt offers. That is §3.3's "reaching it twice". Every 4xx is also read as proof that no ticket exists, which widens F-EFL-04-005's assumption from the 400 retry to every client error.
- Confidence: confirmed for the mechanism (executed); likely for occurrence, since it needs a POS refusal followed by manual handling.
- Suggested fix: refuse Resend and Retry once `status` has left `received` (or once staff record manual handling), say so in the receipt, and keep the marker on a 4xx whose meaning Lazywait has not confirmed.
- Live step implied: a migration apply, a `lazywait-sync` deploy if the classifier changes, an EAS build and a web deploy for the receipt.

**Independent re-check** (`results/cross/verdicts/F-X04-001.md`): verdict **confirmed**, severity after re-check **high**. Reachability as the re-checker read it from the repository: Reachable today on the pinned code for any cash or paid order once Lazywait
answers a Create Order with a non-429 4xx (licence 403, mapping 400/422,
409). Whether it happens in Production depends on live state the repository
cannot show: how often Lazywait returns 4xx refusals; whether branches, during
such a period, fulfil orders by hand and an AAL2 administrator advances their
status in the console; and whether customers then press the Resend their
receipt still offers (or an administrator presses Retry). Unknown from here
because it needs live order and sync-log aggregates, which this verification
did not read.

#### F-X03-002 An admin Retry sends an order to the kitchen after its refund was enrolled or completed, so the customer gets the food and the money

- Severity: high
- Aspect: payments, refunds, order lifecycle and POS
- Where: `public.requeue_lazywait_order` (refuses only `status = 'cancelled'`, body line 20; then sets
  `lazywait_sync_state = 'pending'`, lines 43-49); `public.lazywait_requeue_eligibility` (no refund
  input); `public.claim_lazywait_sync_batch` and `claim_lazywait_sync_one` (`prosrc ~* 'refund'`
  false); `public.claim_order_refund` (does not re-read the order's sync state);
  `supabase/functions/lazywait-sync/index.ts` (no `refund` match); `supabase/functions/_shared/posPaidFlag.ts:47-55`;
  `src/components/admin/LazywaitPanel.tsx:30`, `:64-76`, `:133`
- Effective: yes
- What is wrong: when a paid order provably fails to reach the POS after three customer resends, the
  refund is enrolled (`order_refund_due`). Nothing then takes the order out of the POS path. Its
  state is `dead_letter`, which the console's Retry offers whenever `lazywait_requeue_eligibility`
  answers `requeued`, and that function and `requeue_lazywait_order` look at the POS fields only.
  A Retry puts the order back in the queue; the worker claims it and creates the ticket, marked
  paid because `payment_status` is still `paid` and the payment row still `paid` (no path ever
  writes `refunded` there, Enumeration 2). The refund is not cancelled and is not cancellable: the
  worker claims it regardless, and if it already succeeded, the ticket is printed paid for money
  already returned. The customer resend extends the deadline by five minutes
  (`customer_pos_resend_window()` = `00:05:00`), so after the third failed resend the Retry stays
  offered while the five-minute refund job runs.
- Evidence: probes on `x03_1`, rolled back. Pending case: after failure
  `dead_letter | pending | paid`; admin (`aal2`) `requeue_lazywait_order` → `pending`;
  `claim_lazywait_sync_batch(10)` returns the order (count 1); ticket recorded (`synced`, ref set);
  `claim_order_refund('tok_x03', '{}')` still returns the refund (`t | 32.00`);
  `finalize_order_refund(..., 'succeeded', ...)` → `t`; end state
  `received | synced | LW-X03-1 | paid | refunded`. Completed case: refund claimed and finalized
  `succeeded`, then admin Retry → `pending`, worker claim count 1, state `syncing | paid | refunded`,
  `count(*)` of `paid` payment rows for the order = 1, which is the input `posIsPaidFlag` needs to
  send `is_paid: true`. The ticket write was simulated by setting `lazywait_sync_state` and
  `lazywait_ref` directly; every other step is the real function.
- How to reproduce or confirm: on a clone, create an online order as `service_role` with
  `place_order(..., 'online')`, open an attempt, confirm it, set the order to `dead_letter` with
  `pos_customer_retry_count = 3`, no ref, no marker and a future `pos_sync_deadline_at`; then call
  `requeue_lazywait_order` as an admin at AAL2 and `claim_lazywait_sync_batch` and
  `claim_order_refund` as `service_role`, inside `begin ... rollback`.
- Impact: once card payments are on, the business hands over food it has refunded in full, with a
  ticket that says paid. The Retry is the action the console offers for exactly these orders.
- Confidence: confirmed on the local chain for the database; the console showing Retry for such an
  order follows from `canRetry = !disabled && elig === 'requeued'` (`LazywaitPanel.tsx:133`) and was
  not rendered.
- Suggested fix: make every path back into the POS queue (`requeue_lazywait_order`, the eligibility
  function, both claims, the customer resend) refuse an order whose `refund_state` is not `none`, and
  decide whether a refund that has not yet been claimed should be withdrawn when an order does reach
  the kitchen.
- Live step implied: a migration apply (owner approval, named by version).

**Independent re-check** (`results/cross/verdicts/F-X03-002.md`): verdict **confirmed**, severity after re-check **high**. Reachability as the re-checker read it from the repository: This is decided by live state that I did not read (§1, nothing live):

#### F-X04-002 The POS-failure refund is enrolled whatever the order's progress, and a delivered order keeps or gains a pending refund

- Severity: high
- Aspect: money path, refunds, order lifecycle
- Where: `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:193-219` (`public.set_order_refund_enrollment`, `if new.status <> 'cancelled'` at `:199`); `supabase/migrations/20260724120000_order_confirmation_state_machine.sql:462` (`public.order_refund_due`, no status argument); `supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:601-648` (`public.admin_set_order_status`, no refund test); `supabase/migrations/20261016120000_refund_retry_backoff.sql:264` (`public.claim_order_refund`); `supabase/functions/payment-refund/index.ts:88-306`
- Effective: yes for the enrolment and the status change; the refund itself runs only when the refund worker runs (its cron is off per `docs/INCIDENT_RESPONSE.md:172`)
- What is wrong: the trigger fires on every insert and update of `orders`. It opens a refund for a paid order whenever the POS sync is `blocked` or `dead_letter` with the customer's resends exhausted, unless the order is cancelled. A delivered order qualifies. `admin_set_order_status` lets staff deliver an order whose refund is pending, and neither the claim nor the worker re-reads the order's status. A card order the branch fulfils by hand during a POS failure is therefore both delivered and refunded.
- Evidence: `scenarios.sql` case B: a paid card order with three resends recorded `blocked`/`client_error_422`, giving `received | blocked | refund pending | 1 refund row`; the admin then moved it to `delivered` without error, ending `delivered | blocked | pending | 1`. Case C: an order delivered first, then failing at the POS with three resends, was enrolled at that moment: `delivered | blocked | pending | 1`. `grep -n "delivered" payment-refund/index.ts` returns nothing; `grep -c "status"` in the same file returns 13, so the term search works. Continuing the same transaction, `claim_order_refund` called repeatedly (excluding each claimed id) printed `claim 2: order status delivered, amount 25.00` and `claim 4: order status delivered, amount 25.00` (cases B and C), and case B then read `delivered | processing`.
- How to reproduce or confirm: run cases B and C of `scenarios.sql` on a fresh clone without the final rollback, then call `claim_order_refund(<token>, <ids already claimed>)` until it returns the delivered orders' rows.
- Impact: the business refunds the full amount of an order the customer received. The receipt also shows "refund pending" on a delivered order. Reachable once the refund worker is switched back on, which is a planned owner action; the enrolment itself is reachable today.
- Confidence: confirmed (executed) through the claim; the Moyasar refund POST was not executed.
- Suggested fix: make the POS-failure enrolment, the claim and the worker refuse an order whose status has left `received`, and make `admin_set_order_status` refuse `delivered` while a refund is pending or done, or require an explicit staff decision.
- Live step implied: a migration apply and a `payment-refund` deploy; the payment freeze in CLAUDE.md §6 governs both.

**Independent re-check** (`results/cross/verdicts/F-X04-002.md`): verdict **confirmed**, severity after re-check **high**. Reachability as the re-checker read it from the repository: - **Decided by live state.** Two things decide whether this is reachable today. The first is whether card payment is live and taking real paid orders: `payment_status = 'paid'` with a `payment_records` row is required. The second is whether the `payment-refund-worker` cron is enabled. `docs/INCIDENT_RESPONSE.md:172` says it "stays off until the owner re-enables it as `OWNER_ACTIONS.md` §47.16". I did not read either fact live, because the audit forbids it.
- **Today, with the worker off.** Enrolment and the `pending` `order_refunds` row happen at once for any paid card order that fails at the POS, whatever its status. A staff member can deliver such an order. The money moves only when the worker runs and claims the row.
- **Once the worker is on.** Every such delivered order is refunded in full, and nothing in the database, the Edge Function or the console stops it.

### E. Records and limits

#### F-DBM-04-001 Erasing a customer deletes the paid payment records of their card orders
- Severity: high
- Aspect: data, money, failure (financial record retention)
- Where: supabase/migrations/20260712160000_checkout_sessions.sql:84-85 (`payment_records.checkout_session_id ... references public.checkout_sessions(id) on delete cascade`) and :30 (`checkout_sessions.customer_id ... on delete cascade`); supabase/migrations/20260715120000_account_deletion.sql:270 (`delete from public.checkout_sessions where customer_id = p_user_id;` in `public.anonymize_account_data`); the effective `anonymize_account_data` (supabase/migrations/20260919120000_security_audit_db_hardening.sql) still deletes checkout_sessions
- Effective: yes (effective FK read on the chain clone: `payment_records_checkout_session_id_fkey ... ON DELETE CASCADE`; effective `anonymize_account_data` body line 57: `delete from public.checkout_sessions where customer_id = p_user_id;`)
- What is wrong: `finalize_checkout_session` attaches the paid payment record to BOTH the order and its checkout session (20260712170000:362-381). When the customer's account is erased, `anonymize_account_data` deletes all their checkout sessions, and the FK cascade deletes every payment record that carries one of those session ids, including the `paid` record of every retained card order. Deleting the Auth user would do the same through `profiles -> checkout_sessions -> payment_records`, even without the explicit delete. The file's own header promises the opposite: "completed orders + their items, amounts, tax, order numbers and operational refs are RETAINED" (20260715120000:10-12) and "Never alters monetary/tax/operational values" (:304).
- Evidence: local run on the chain clone: profile + pickup session (total 50.00) + `initiated` Moyasar record; `finalize_checkout_session(sid,'moyasar','pay_abc123',50.00,'SAR')` created SM-2026-000001 `paid`; `payment_records` before = 1 row `paid:pay_abc123:order linked`; `select public.anonymize_account_data(<user>)` returned `"checkout_sessions_deleted": 1`; `payment_records` after = 0 rows; the order is still `paid:50.00`. A refund opened later reads its charge reference from that record (effective `open_order_refund_record`: `select * into v_pay from public.payment_records where order_id = new.id and status = 'paid'` ... `v_pay.provider_ref`), so it would carry a null `charge_ref` and `payment-refund` finalizes it as `missing_charge_reference` (supabase/functions/payment-refund/index.ts:145-151). No suite asserts retention: `grep -ln payment_records supabase/tests/account_deletion*.sql supabase/tests/erasure*.sql` returns nothing (the same grep over `supabase/tests/*.sql` finds `checkout_session_address_fk_test.sql`, so the term is a known positive).
- How to reproduce or confirm: clone `sma_chain_template`; insert an `auth.users` row, a branch, a category and a product; insert a checkout session from `compute_order_snapshot` and an `initiated` payment record; call `finalize_checkout_session`; count `payment_records`; call `anonymize_account_data`; count again.
- Impact: every customer who paid by card and later deletes their account loses the database record of that payment: provider reference, amount, currency, card scheme and last four, raw provider payload and mode. Reconciliation against Moyasar settlements, any later refund or dispute on those orders, and the webhook lookup by provider reference all lose their anchor. The provider keeps its own copy, so the data is recoverable from Moyasar but not from this database. Reachable whenever card payments are enabled; live state of that switch not verified here.
- Confidence: confirmed (executed locally on the effective chain).
- Suggested fix: make `payment_records.checkout_session_id` `on delete set null` (the `payment_records_owner_ck` check still holds for records that have an `order_id`), and either keep consumed sessions during erasure or delete only sessions that never produced an order.
- Live step implied: a migration apply; no deploy.

**Independent re-check** (`results/cross/verdicts/F-DBM-04-001.md`): verdict **confirmed**, severity after re-check **high**. Reachability as the re-checker read it from the repository: The deciding live state is whether any card-paid order exists that went
through the session-first flow. That flow is
`payment-initiate`/`payment-verify` -> `finalize_checkout_session`. It is used
by the mobile checkout (`apps/mobile/src/features/checkout/*`) and the payment
functions (`supabase/functions/payment-verify/index.ts:54`, `_shared/moyasarVerify.ts:366`).
Such orders are created only while `app_settings.online_payment_enabled` is
true and the Moyasar integration row is enabled.

#### F-DBM-02-001 Order numbers wrap at six digits, and place_order turns the collision into a silent empty result; failed customer calls burn numbers, so any customer can force it

- Severity: high
- Aspect: correctness, failure, concurrency and idempotency, availability, money path
- Where: `supabase/migrations/20260709120000_sec_trigger_search_path.sql:36-38` (`public.set_order_number`, same `lpad` in the effective `20261006120000_rls_initplan_live_board_order_year.sql`); `supabase/migrations/20260707121400_order_idempotency.sql:214-219`, `20260708160000_sec_coupon_usage_race.sql:214-219`, `20260709140000_payment_methods.sql:309-312` (`public.place_order` handler; effective copy `20260924120000_place_order_variant_availability.sql:560-563`); `public.insert_order_from_snapshot` (effective `20260921120000`) has no handler and raises.
- Effective: yes. `set_order_number` effective body is `20261006120000` with the same `lpad(..., 6, '0')`; the `place_order` handler is unchanged in the effective `20260924120000` definition (read back from the clone with `pg_get_functiondef`).
- What is wrong: (1) `lpad(nextval('public.order_number_seq')::text, 6, '0')` truncates on the right once the sequence passes 999,999, so ten consecutive values (1000000-1000009) all produce `SM-YYYY-100000`, and `orders.order_number` is `unique`. (2) `place_order` wraps the insert in `exception when unique_violation then select ... where customer_id = v_customer and idempotency_key = p_idempotency_key; return v_existing;`. That handler was written for the idempotency index but catches the order-number collision too; the select finds nothing (key null, or a key with no order) and the function returns a composite whose every field is NULL, with no error and no log. (3) The sequence is not transactional, so every `place_customer_order` call that reaches the insert and then fails (for example the modifier-contract trigger on `order_items`) consumes a number while creating nothing, and the 20261005120000 abuse limits count committed orders only.
- Evidence: `20260709120000_sec_trigger_search_path.sql:37-38` `'SM-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.order_number_seq')::text, 6, '0');`. Local clone: `select lpad('1000000',6,'0'), lpad('1000001',6,'0')` returned `100000|100000`. With the sequence set to 2999999, twelve consecutive `place_order` calls for a valid pickup cart returned: call 1 `SM-2026-300000`, calls 2-10 an all-NULL row, call 11 `SM-2026-300001`, call 12 NULL; `last_value` 3000011. With `p_idempotency_key` supplied the result was also an all-NULL row. Burn test as role `authenticated` through `place_customer_order` with a cart missing a required modifier: three refused calls moved `order_number_seq.last_value` 5000 to 5003 and left the order count unchanged. `supabase/functions/order-intake/index.ts:326-327` maps the NULL row to `400 'Order was not created.'`. A search for the defect in docs (`lpad|999999|six digits`) found only the known positive `docs/SECURITY_REVIEW.md:326` (which names `lpad` without the wrap) and no test pins the width.
- How to reproduce or confirm: `createdb -T sma_chain_template x`; create an `auth.users` row, set `test.auth_uid`; `select setval('public.order_number_seq', 2999999)`; call `public.place_order('b0000000-0000-0000-0000-000000000001','pickup','[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":1}]', p_payment_method=>'cash')` twelve times and inspect `id is null`.
- Impact: once the sequence passes 999,999, about nine of every ten orders fail for every customer, permanently and in every later year (the sequence never resets, so the truncated numbers keep repeating within each year), with a generic message and nothing in the database log. On the online path the same collision raises inside `insert_order_from_snapshot`, which runs after the card is captured, so a paid checkout can fail to produce an order (the payment path's recovery was not traced here; X03). Natural growth reaches it after one million orders; deliberate abuse reaches it sooner, since one phone-verified account can draw numbers with refused calls without hitting the order limits. Recovery needs a migration.
- Confidence: confirmed for the truncation, the NULL return and the burn on the local chain; likely for exhaustion by abuse in Production (the request volume needed, about one million calls, and any gateway rate limit in front of PostgREST were not measured).
- Suggested fix: make the number width grow (no `lpad` truncation, or a wider pad), narrow the `place_order` handler to the idempotency constraint (check `constraint_name`, or re-raise when no existing order is found), and count refused attempts in the abuse limit or draw the number only after validation.
- Live step implied: a migration redefining `set_order_number` and `place_order` (owner-approved apply under CLAUDE.md §5 and §8); a read-only check of `order_number_seq.last_value` in Production.

**Independent re-check** (`results/cross/verdicts/F-DBM-02-001.md`): verdict **confirmed**, severity after re-check **high**. Reachability as the re-checker read it from the repository: Live state decides this, and I did not read it (no Production access in this audit). It depends on `public.order_number_seq.last_value` in Production. Repository records put the order count in the tens to about a hundred (CLAUDE.md §8 cites order SM-2026-000059 and counts of 72 to 76 orders in September), so the sequence is presumably far below 999,999 and the wrap is not reachable through normal trade today. Deliberate exhaustion needs about one million refused `place_customer_order` calls from one phone-verified account. No database-side limit counts those calls. Whether a Supabase or PostgREST request rate limit sits in front of `/rest/v1/rpc` is unknown. The cost of each call in Production was not measured. A read-only check of `order_number_seq.last_value` settles where the sequence is today.

### F. Downgraded to medium on re-check (kept here because Phase 1 reported it as high)

#### F-DBM-17-001 The card checkout accepts a per-item note over the limit and refuses it only after the payment is captured

- Severity: high
- Aspect: money, inputs, failure, tests
- Where: `supabase/migrations/20260821170000_order_item_notes.sql:110-131` (`enforce_order_item_note`, `trg_enforce_order_item_note`, on `order_items` only), `:594-598` (`compute_order_snapshot` stores the note unbounded), `:711-715` (`insert_order_from_snapshot` writes it); effective `supabase/migrations/20260924120000_place_order_variant_availability.sql:893` (`compute_order_snapshot`), `supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:174` (`insert_order_from_snapshot`), `supabase/migrations/20260826110000_checkout_zero_total_idempotency.sql:106-107` (`begin_checkout_session` stores the snapshot), `supabase/migrations/20260712170000_checkout_sessions_hardening.sql:198` (`finalize_checkout_session`)
- Effective: yes
- What is wrong: the 140-character bound exists only as a BEFORE INSERT trigger on `order_items`. On the card path nothing inserts into `order_items` until `finalize_checkout_session` runs, and that runs after Moyasar has captured the payment. `begin_checkout_session` stores whatever note the caller sent inside `checkout_sessions.snapshot`, so an over-long note is accepted at checkout, the customer pays, and finalize then raises `Item note is too long` every time it is retried. Two days earlier `20260819120000_order_note_length_limit.sql:34-45` named exactly this failure for the order note ("Guarding only `orders` would move the failure to the worst possible moment: `finalize_checkout_session` runs AFTER the provider has captured") and added `trg_checkout_sessions_note_length` (`:172`) to refuse it before money moves. This file adds the item bound without the matching guard.
- Evidence: on `audit_dbm_17_1` (effective chain), with `online_payment_enabled` set true inside the transaction, as `authenticated` with a phone-verified customer: `begin_checkout_session(Olaya, 'pickup', [{product_id: Beef, quantity: 1, note: repeat('x', 200)}])` returned a session, read back as `pending_payment | snapshot note length 200 | total 32.00`. As the service role, `finalize_checkout_session(session, 'moyasar', 'pay_probe', 32.00, 'SAR')` then failed with `ERROR: Item note is too long`, context `enforce_order_item_note() line 8` called from `insert_order_from_snapshot ... line 49` called from `finalize_checkout_session ... line 26`. In Moyasar's verify path that error is logged as `finalize_failed` and answered `outcome: 'failed'` (`supabase/functions/_shared/moyasarVerify.ts:392-411`); the captured payment stays with no order. `supabase/tests/order_item_notes_test.sql` covers the bound only through direct `order_items` writes (CASE D, `:189-241`) and textual checks of the three bodies (CASE C); no case drives the session path.
- How to reproduce or confirm: on a clone, create a phone-verified customer, set `app_settings.online_payment_enabled = true`, call `begin_checkout_session` with a 141-character `note` on one line, then call `finalize_checkout_session` with the session total. The first succeeds and the second raises.
- Impact: none while card payment is off, which `docs/GO_LIVE_READINESS.md:175` records as the state on 2026-11-13 (live state not read here, §1 rule 3). Once it is on, any signed-in customer who sends an over-long note through PostgREST is charged with no order created, and no refund starts on its own, because the refund stack keys on an order. The mobile client trims the note and caps it at 140 UTF-16 units before sending (`apps/mobile/src/features/order/orderNote.ts:41,67-68`), and that count is never below the server's `char_length`, so the shipped app cannot produce this. The trigger is a request the client never sends, or a future client whose limit differs. The cost is a stuck card payment to find and refund by hand, plus a customer told the payment failed after being charged.
- Confidence: confirmed by execution on the local chain; the Production flag was not read.
- Suggested fix: bound item notes before payment, either in `compute_order_snapshot`'s item loop with the same `order_item_note_is_acceptable` check (it already normalises the note there) or in a trigger on `checkout_sessions` that walks `snapshot->'items'`, mirroring `trg_checkout_sessions_note_length`. Add a suite case that drives `begin_checkout_session` with an over-long item note and expects a refusal.
- Live step implied: a money-path migration redefining `compute_order_snapshot` (its hash will move) or a new checkout-session trigger, on owner approval, before online payment is enabled.

**Independent re-check** (`results/cross/verdicts/F-DBM-17-001.md`): verdict **confirmed**, severity after re-check **medium**. Reachability as the re-checker read it from the repository: Not reachable while card payment is off. Four pieces of live state decide whether it is reachable, and I read none of them (no Production reads, §1 rule 3):

