# D1

## Scope and method

Independent adversarial read of the five migrations written after the audit baseline (20261019120000 to 20261023120000), against the default-branch tip code (fd97108). I read each file whole, then enumerated the sibling code:

- Latest definition of every redefined function, by grepping `supabase/migrations` for the last `create [or replace] function`: `place_order`, `begin_session_attempt`, `insert_order_from_snapshot`, `admin_set_order_status` (all last redefined by 20261019), `begin_checkout_session` (20261020), `begin_lazywait_create_attempt`, `requeue_lazywait_order`, `request_customer_pos_resend`, `claim_order_refund` (20261022), `anonymize_account_data`, `set_order_number` (20261023). No later file redefines any of them. Overloads of `place_order` and `insert_order_from_snapshot` were dropped by earlier files; `begin_session_attempt` has only the one four-argument signature.
- Other writers and readers of the same tables: every place that writes `loyalty_points` or `loyalty_transactions`, every writer of `order_refunds`, every reader of `payment_records.checkout_session_id`, every delete of `checkout_sessions`, every delete of `products`, `modifiers` and `product_variants` (SQL and Edge Functions), every update of `orders.status`.
- Edge Function consumers: `lazywait-sync` (gate answers), `payment-refund`, `payment-initiate`, `moyasarVerify.ts` (when `provider_ref` is stamped), `account-delete-process` (blockers).
- App half: `checkoutSessionKey.ts`, `CheckoutScreen.tsx` key use, `userMessage.ts` classification of the new refusals.
- The five paired SQL suites, read for tests that cannot fail (swallowed errors, vacuous guards, mutants that would pass).

No live reads. Anything about Production state is marked unknown.

## Files / objects covered

| Object | Verdict |
| --- | --- |
| 20261019 `loyalty_points_reserved` | Predicate matches the columns `begin_session_attempt` and `finalize_checkout_session` act on; revoked from clients. Sound. One release-valve gap (F-D1-002). |
| 20261019 `place_order` | Reservation check runs under the profile lock, after the clamp, refused rather than clamped. Cash path correct. Idempotency replay still ignores inputs (F-D1-001, pre-existing, same class as F-X02-001). |
| 20261019 `begin_session_attempt` | Guard now counts every capturable session; lock order session then profile matches finalize. Sound. |
| 20261019 `insert_order_from_snapshot` | Profile locked before the order is written; charged order never refused, shortfall recorded; zero-total arm honours the reservation. Sound; shortfall has no alert (F-D1-006, info). |
| 20261019 `admin_set_order_status` | Refund read from the `redeem` ledger rows, netted against earlier refund adjustments; row lock plus terminal status still the fence. Sound. |
| 20261019 `loyalty_redemption_shortfalls` | RLS on, one admin policy, append-only triggers, client writes revoked. Sound. |
| 20261020 `begin_checkout_session` + `input_fingerprint` | Fingerprint covers branch, order type, items, address id, coupon, notes, points. Mismatch handling and locking correct. Residual: expired-with-live-attempt sessions are outside the lookup (F-D1-003), stale server-side inputs (F-D1-004). |
| 20261021 catalog delete guard (3 triggers, 2 helpers) | Predicate correct, cascades covered, bounded block (about 25.5 h worst case, never permanent). Known unlocked race documented. Non-idempotent `create function` (F-D1-007, info). |
| 20261022 `begin_lazywait_create_attempt` | Parks refund-started and progressed orders under the row lock, in the same statement; worker treats unknown answers as not ready (read in `lazywait-sync/index.ts`). Sound. |
| 20261022 `request_customer_pos_resend`, `requeue_lazywait_order` | New refusals sit after the eligibility check and before the update. Sound. |
| 20261022 `claim_order_refund` | Status filter in both the scan and the locked re-check; refunds on progressed orders are left pending for a human (visible to R18). No refund path creates a row on a status outside received/cancelled after this file. Sound. |
| 20261022 `guard_order_progress_refund` + trigger `set_orders_refund_progress_guard` | Fires after `set_orders_refund_enrollment` (name order). Reverts only a fresh POS-failure enrolment on a progressed order; blocks forward moves while refund is pending, processing or refunded; cancel stays open. Sound. |
| 20261023 FK `payment_records_checkout_session_id_fkey` SET NULL + `checkout_session_drop_attempt_records` | Retained orders keep their paid record; order-less records still go with the session; owner CHECK stays satisfiable on both erasure routes. Export and watchdog readers tolerate a NULL session link. Sound; one known open hole (F-D1-005). |
| 20261023 `anonymize_account_data` | Detach step before the session delete; every earlier cleanup kept. Sound. |
| 20261023 `set_order_number` | Pad never truncates; no code or constraint assumes six digits (checked CHECKs, column type, regexes in SQL and TS). Sound. |
| 20261023 `enforce_checkout_session_item_notes` | Same normalise-then-measure predicate as `order_items`; snapshot stores the normalised note. Sound. |
| Paired suites (5) | Read for vacuity. Error-swallowing handlers are all value-capturing or catch a specific SQLSTATE after an explicit `raise exception` of a different code, so they can fail. No test that cannot fail found. Concurrency cases are not testable in one connection and the files say so. |

## Findings

### F-D1-001  Cash `place_order` replays an old order for a retry whose inputs changed

- Severity: medium
- Where: supabase/migrations/20261019120000_loyalty_points_reservation.sql:298-304 (same lines in every earlier `place_order`); app key at apps/mobile/src/features/checkout/CheckoutScreen.tsx:901
- Effective: yes (code); how often it fires is unknown
- What is wrong: 20261020 made `begin_checkout_session` reuse a session only when the inputs match, because the app key stood for the item list only. The cash path has the identical shape and was not touched. `place_order` returns the existing order for `(customer, idempotency_key)` without comparing branch, order type, address, coupon, notes or points, and the app sends `cart.idempotencyKey` (rotates on item changes only) for cash.
- Evidence: `if p_idempotency_key is not null then select * into v_existing from public.orders where customer_id = v_customer and idempotency_key = p_idempotency_key; if found then return v_existing;` and `idempotencyKey: paymentMethod === 'online' ? checkoutKey : cart.idempotencyKey`.
- Impact: a customer whose cash order was written but whose response was lost, who then changes pickup to delivery (or branch, address, notes, points) and taps Confirm again, is shown success for the first order. The kitchen has the first version. No money is taken wrongly (cash), but the customer gets food or a pickup they did not just choose, and any points choice is silently the old one.
- Confidence: confirmed (code); trigger condition is narrow
- Suggested fix: derive the cash key the same way as the card key (inputs hashed in), or store and compare a fingerprint on the order.

### F-D1-002  A stamped attempt on an unfinalizable session reserves points forever

- Severity: low
- Where: supabase/migrations/20261019120000_loyalty_points_reservation.sql:186-196
- Effective: unknown (needs a captured payment whose finalize keeps failing)
- What is wrong: an `initiated` attempt carrying `provider_ref` reserves the session's points with no time bound (`pr.provider_ref is not null` is an OR arm that ignores `expires_at`), and the session stays `pending_payment`/`expired` with `order_id` null for as long as finalize cannot land. Nothing in the repository moves such a session to `cancelled` or marks the attempt, so the reservation has no release valve other than a person resolving the money.
- Evidence: `or (pr.status = 'initiated' and (pr.expires_at is null or pr.expires_at > now() or pr.provider_ref is not null))`. `stampPaymentRef` stamps before finalize runs (`supabase/functions/_shared/moyasarVerify.ts:145-165`, callers at 401 and 485).
- Impact: while it persists, the customer cannot redeem points on a cash order (P0001 hint `loyalty_points_reserved`) or open another card attempt that redeems points. The underlying incident (money captured, no order) is already one a person must handle; the reservation just adds a symptom nobody is told to clear.
- Confidence: likely
- Suggested fix: cap the stamped arm (for example 24 hours after `expires_at`, the same grace the catalog guard uses) or have the manual resolution step cancel the session.

### F-D1-003  `begin_checkout_session` does not reuse, or block on, an expired session whose attempt can still be paid

- Severity: medium
- Where: supabase/migrations/20261020120000_checkout_session_input_match.sql:207-212
- Effective: unknown (depends on whether online payment is enabled in Production, and on how the app resumes a pending payment)
- What is wrong: the lookup returns only `order_id is not null` or `pending_payment and expires_at > now()`. A session 30 minutes old is swept to `expired` at the top of the function, but its attempt (up to 60 minutes) and Moyasar invoice stay payable, and `finalize_checkout_session` accepts `expired`. The same key with the same inputs therefore creates a second session with its own invoice while the first can still be paid. The new mismatch rules ("dead attempt" test) are never applied to it because the lookup never finds it.
- Evidence: lookup predicate above; sweep at lines 181-183; `finalize_checkout_session` accepts `('pending_payment','expired')`; invoice bounded by the attempt, not the session (`payment-initiate/index.ts:297-304`, `invoiceExpiryForAttempt`).
- Impact: two payable invoices for one cart; a customer who pays both is charged twice and gets two orders (finalize passes no idempotency key). The duplicate-payment recorder exists, but only for a second payment on the same attempt or order. With points in the cart the loyalty guard refuses the second attempt; with none nothing does.
- Confidence: suspected
- Suggested fix: include `expired` sessions that still pass `checkout_session_may_still_capture`-style conditions in the lookup, so the same inputs reuse them and different inputs hit the existing payment_open refusal.

### F-D1-004  Same inputs reuse a stale snapshot; the fingerprint ignores server-side state the price was built from

- Severity: low
- Where: supabase/migrations/20261020120000_checkout_session_input_match.sql:167-176, 213-217
- Effective: yes
- What is wrong: the fingerprint covers what the caller sends, not what the server read (address row contents behind an unchanged address id, the customer's balance, delivery fee, coupon validity). A retry within 30 minutes with the same inputs returns the old session and its frozen snapshot.
- Evidence: fingerprint object lists `address_id`, not the address; `if v_existing.input_fingerprint is not distinct from v_fingerprint then return v_existing`.
- Impact: an address edited in place keeps the old address snapshot on the order; a balance that fell below the session's redemption makes `begin_session_attempt` refuse ("balance changed, please rebuild") and an identical rebuild returns the same session until it lapses unless the app changes the points figure. Availability and staleness, not money loss.
- Confidence: confirmed (code); likelihood low
- Suggested fix: accept as designed and document, or retire the reused session when the balance no longer covers its redemption.

### F-D1-005  Erasure still deletes live order-less attempt records (F-DBM-04-003 stays open, now explicit in a trigger)

- Severity: low
- Where: supabase/migrations/20261023120000_payment_records_retention_and_limits.sql:188-199; supabase/functions/account-delete-process/index.ts:114-118
- Effective: yes (code)
- What is wrong: the blocker check counts only `status = 'pending_payment'` sessions. A session already `expired` (30 minutes) whose attempt is still open (up to 60) is not a blocker, and the new BEFORE DELETE trigger deletes its order-less payment record together with the session. A payment captured after that finds no attempt row.
- Evidence: `delete from public.payment_records where checkout_session_id = old.id and order_id is null`; `.eq('status', 'pending_payment')`. The migration header states this is left unfixed.
- Impact: money captured with no record or order for a customer who started a card payment and requested deletion within the same hour (there is no grace period in the deletion flow). Narrow.
- Confidence: confirmed (code)
- Suggested fix: count unconsumed sessions with a live or stamped attempt as a blocker (Edge Function change, outside this file's remit).

### F-D1-006  The shortfall record has no alert or review surface

- Severity: info
- Where: supabase/migrations/20261019120000_loyalty_points_reservation.sql:85-93
- Effective: yes
- What is wrong: a charged card order whose balance no longer covers the snapshot keeps the discount and writes a `loyalty_redemption_shortfalls` row; the header says staff review it, and also says a watchdog rule over it is a follow-up. Nothing reads the table today.
- Evidence: no other file references `loyalty_redemption_shortfalls` outside the migration and its suite (grep).
- Impact: the unfunded discount is recorded but nobody is told. Bounded by the residual race (late settlement after attempt expiry, admin adjustment, expiry run).
- Confidence: confirmed
- Suggested fix: the follow-up watchdog rule, or an admin view.

### F-D1-007  20261021 is not idempotent, and the replay check is report-only

- Severity: info
- Where: supabase/migrations/20261021120000_catalog_delete_open_checkout_guard.sql:134, 170, 200, 259-268
- Effective: no (affects only a replay of the chain)
- What is wrong: `create function` and `create trigger` without `or replace` or `drop ... if exists`, while 20261019 states its own guards exist so the CI replay lands cleanly. `.github/sql-ci/run.sh:85` marks the replay REPORT ONLY, so it will not block.
- Evidence: see lines above; run.sh "Idempotence ... (REPORT ONLY)".
- Impact: noise in the replay report; none in Production.
- Confidence: confirmed
- Suggested fix: add `or replace` and `drop trigger if exists`.

## Questions settled

- Loyalty points spent twice or lost: no path found across cancel, refund, comp, concurrent checkouts, expiry or account deletion. Lock order is consistent (place_order: profile; begin_session_attempt and finalize: session then profile; admin cancel: order then profile). The only double-spend left is the documented late-settlement race, which lands in the shortfall table (F-D1-006). Two sessions each redeeming the whole balance block each other until one lapses; this predates the change and the app's abandon call usually clears it.
- Fingerprint bypass: items, address id, coupon, notes, points, branch and order type are all in it, so changing any produces a mismatch. Delivery fee and tier are derived from branch and items, so they are covered through those. Bypass is only possible for server-side state (F-D1-004) and for sessions the lookup never finds (F-D1-003).
- Catalog guard: cannot be dodged by role, cascade or `UPDATE OF id` as far as the code shows; cannot block a delete for more than about 25.5 hours (30 min session + 60 min attempt + 24 h grace). A customer can keep a product undeletable only by continually opening new checkouts naming it.
- Refund created twice, skipped, or sent for a resent or cancelled order: no. The refund identity is one row per order (`order_refunds_idem_uq`, `order_refunds_one_active_uq`, deterministic key), the gate and worker both re-read under the row lock, and the claim now refuses any order outside received/cancelled. Refunds that already exist on progressed orders stay pending for a person.
- Retention changes: order numbering, erasure and reporting are not broken (export, watchdog and all readers tolerate a NULL session link; no six-digit assumption exists).

## Not covered

- Live Production state: whether the five files were applied byte-identical to the repository, whether online payment is on, and live row counts. The Edge Function bodies deployed live were not compared.
- Concurrency behaviour was reasoned from lock order and the code; no two-connection run was made.
- The app's pending-payment resume logic (`pendingSession.ts`) was not read in full, so F-D1-003 is graded suspected.
- Package-wide test suites were not run, per the brief.
