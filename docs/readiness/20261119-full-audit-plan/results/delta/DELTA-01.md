# DELTA-01: supabase/migrations/20261019120000_loyalty_points_reservation.sql

Read lines 1-1454 of the file at tip 6220ee3 (blob 0f3e10a548be). Method: each of
the four redefined bodies was extracted from this file and from its stated source
(`20260924120000` place_order, `20261003120000` begin_session_attempt,
`20260921120000` insert_order_from_snapshot, `20260918120000`
admin_set_order_status) and diffed; every difference is an anchored addition or
the one-line substitutions the header describes. The bodies stored in
`sma_chain_template` hash identically to this file (`md5(prosrc)` of all four
matches). The recorded sha256 `62d2d1c04498` matches the file, and the recorded
`place_order` md5(pg_get_functiondef) `7078c7ddc36e` and unchanged
`compute_order_snapshot` `22e2d4293545` match the clone. The paired suite
`supabase/tests/loyalty_points_reservation_test.sql` runs to completion (CASES 1
to 10) on a clone of the template.

### F-DELTA-01-001 A concurrent same-key retry of a points-covered checkout now fails with a wrong error instead of returning the settled session

- Severity: low
- Aspect: concurrency, idempotency, failure, truth of messages
- Where: supabase/migrations/20261019120000_loyalty_points_reservation.sql:942-964 (`public.insert_order_from_snapshot`, the settle block and its zero-total refusal); caller `public.begin_checkout_session` (last definition supabase/migrations/20261024120000_cash_order_input_match_expired_session_lookup.sql:237-470, the call at about :400 and its `exception when unique_violation` recovery)
- Effective: yes (last definition of `insert_order_from_snapshot`; `begin_checkout_session` redefined later does not change the call)
- What is wrong: before this file the order insert came first, so two overlapping calls with one idempotency key collided on `orders_idempotency_idx` and the loser took the `unique_violation` recovery in `begin_checkout_session`, which hands back the winner's settled session. Now the profile lock and the balance read come before the insert. The loser blocks on the winner's profile lock, wakes to a balance the winner already spent, and `v_redeemed < v_snap_redeemed` (line 956) raises P0001 with hint `loyalty_points_reserved` before it ever reaches the insert. The recovery path is no longer reachable for a points-covered checkout, and the message ("held by a card payment that is still open") is false: no card payment is open. `begin_checkout_session`'s own comment (about :330-345 of the later file) names this exact race as the case the order-level index exists for, and says the suite does not cover it.
- Evidence: two psql sessions on a clone, customer with 120 points, loyalty on, online payment on, one cart of 12.00 SAR redeemed with 120 points, one idempotency key. Session 1 called `begin_checkout_session(...)` inside a transaction and slept 4 s before commit; session 2 called it 1.5 s later. New body: session 1 returned `consumed|t`; session 2 failed with `ERROR: Some of your loyalty points are held by a card payment that is still open ... HINT: loyalty_points_reserved ... insert_order_from_snapshot line 42`. Final state: 1 order, balance 0, 1 session. The same run with the previous `insert_order_from_snapshot` body (extracted from `20260921120000`, md5 `0a3dcc0c6c6e`) loaded into a second clone: session 2 returned the winner's session `consumed|t`, no error.
- How to reproduce or confirm: `createdb -T sma_chain_template x`; set `loyalty_enabled`, `online_payment_enabled` true and `min_points_to_redeem` 0; give a customer 120 points; run the two sessions above with `set_config('test.auth_uid', <customer>, false)`; a single-connection suite cannot produce the interleaving.
- Impact: a customer whose points cover the whole cart who double-submits (the case the idempotency key exists for) can see an error for an order that was in fact placed once and correctly. Nothing is lost: no second order, no extra debit. A retry returns the settled session. The wrong message points at a card payment that does not exist. Reachable now: card payment is live and loyalty is pickup-only, so only a pickup cart fully covered by points.
- Confidence: confirmed (executed, and compared against the previous body).
- Suggested fix: in the zero-total arm, look for an existing order for `(p_customer, p_idempotency_key)` before refusing, or run the refusal after the insert so the unique index answers first; separate the "balance changed" refusal from the "held by an open card payment" refusal so each carries its own text.
- Live step implied: a migration apply (money path, owner approval); no deploy.

### F-DELTA-01-002 The file header still says "WRITTEN, AWAITING APPROVAL. NOT APPLIED."

- Severity: info
- Aspect: truth of comments
- Where: supabase/migrations/20261019120000_loyalty_points_reservation.sql:8
- Effective: no (a comment)
- What is wrong: the file was applied to Production on 2026-11-22 (docs/MIGRATIONS.md:1971, ledger row 125; :147 records the supersession) and its sha256 `62d2d1c04498` is the recorded fingerprint of the applied text, so the header cannot be edited without breaking the record.
- Evidence: line 8 `-- WRITTEN, AWAITING APPROVAL. NOT APPLIED. A MONEY-PATH CHANGE: it redefines`; docs/MIGRATIONS.md:147 `*Superseded history (note added 2026-11-26): 20261019120000 is APPLIED ...*`.
- How to reproduce or confirm: `grep -n "NOT APPLIED" supabase/migrations/20261019120000_loyalty_points_reservation.sql`; `grep -n 20261019120000 docs/MIGRATIONS.md`.
- Impact: a reader who opens only the file would think the money-path change is pending. The repository's convention (a note in the ledger, the file left alone) already handles this.
- Confidence: confirmed.
- Suggested fix: none needed beyond the existing ledger note; state the convention once in docs/MIGRATIONS.md if it is not already.
- Live step implied: none.

### F-DELTA-01-003 A reservation has no release other than time, and the `cancelled` status it relies on is never written

- Severity: info
- Aspect: failure, usability, dead code
- Where: supabase/migrations/20261019120000_loyalty_points_reservation.sql:184 (`s.status in ('pending_payment', 'expired')`), :186-197 (the attempt conditions)
- Effective: yes
- What is wrong: a customer who opens a card checkout that redeems points and abandons it cannot spend those points on a cash order until the session window (30 minutes) ends, or, once an attempt exists, until the attempt's `expires_at` (up to 60 minutes after it opens). Nothing sets a checkout session to `cancelled`: a search for writers of that status finds none (the same search finds the `expired` writers at 20261003120000:267 and 20261019120000:833, so the search term works). The test (CASE 4) and the header treat `cancelled` as a release that exists. The refusal is by design and documented (docs/LOYALTY.md:338); the cost is a customer-visible wait.
- Evidence: `grep -rn "update public.checkout_sessions" supabase/migrations/*.sql` shows only `expired` and `consumed` writes after the first two migrations; `status in ('pending_payment','consumed','expired','cancelled')` is the column's check at 20260712160000:32.
- How to reproduce or confirm: CASE 2 of the suite shows the refusal during an open session; no call sets `cancelled`.
- Impact: low; the customer is told to order without points or wait.
- Confidence: likely (a search over migrations and Edge Functions; the app's own calls were not read in this slice).
- Suggested fix: a customer-callable way to abandon an unpaid session (only one with no live or stamped attempt) would release the points sooner.
- Live step implied: a migration apply if added.

## Earlier findings touched

- F-DBM-04-002: fixed. The cash path now refuses points an open card checkout holds (file:588-597, `place_order`; helper :170-198), and `insert_order_from_snapshot` settles the redemption before it writes the order (:942-1002). Suite CASE 2 and CASE 5 pass on the clone. The residual the file keeps by design (a charged order whose balance fell for another reason keeps the discount and gets a `loyalty_redemption_shortfalls` row, :1031-1038) is recorded for staff, not silent.
- F-DBM-18-001: fixed. The order now records the debited figure (`v_redeemed`, :994) and cancellation refunds from the ledger (:1155-1164). Suite CASE 8 passes.
- F-DBM-27-001: fixed. Same lines; a clamp to 0 no longer leaves the snapshot figure on the row, and the refund no longer reads `orders.loyalty_points_redeemed`. CASE 6, 8 and 9 pass.
- F-DBM-32-001: fixed. `begin_session_attempt` now sums `loyalty_points_reserved` for other sessions (:853), which counts a session while its attempt is live, stamped or authorized (:186-197). CASE 3 and CASE 4 pass.

## Not verified

- Live state: nothing live was read. That the file is applied is taken from docs/MIGRATIONS.md; its sha256 and the `place_order` md5 were recomputed and match the ledger row.
- The header's claim that the watchdog would auto-resolve an incident before a warning alert is eligible (15 minutes): the two-clean-scan resolution was found (20260721170000:597); the 15-minute eligibility was not checked.
- That the Moyasar hosted page cannot take a payment after the invoice's expiry was not exercised; the reservation relies on `invoiceExpiryForAttempt` (supabase/functions/_shared/moyasar.ts:427) and the stamp-before-finalize order in `moyasarVerify.ts`, both read only.
- Only the zero-total same-key race was run with two real sessions. Other overlaps (a cash order against a finalize, an attempt against a cash order) were judged from the lock order (session, then profile, in `begin_session_attempt` and `finalize_checkout_session`; profile only in `place_order`), not run in parallel.
- A captured payment whose finalize never lands keeps its points reserved indefinitely (stamped attempt, `provider_ref` not null); whether any job resolves such a row was not traced.
- Client behaviour for the new error (mobile copy `errOrderPointsReserved`) was not read.
