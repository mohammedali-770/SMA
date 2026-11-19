# EFP-01 findings: payment and handler test fakes

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object`, all equal to `ledger.tsv`):
`supabase/functions/_shared/__fixtures__/handlerFakes.ts` (1-172),
`supabase/functions/_shared/__fixtures__/paymentFakes.ts` (1-469, 470-930),
`supabase/functions/_shared/__fixtures__/paymentRuntime.ts` (1-115).

All three are test-only. None is deployed: nothing outside `*.test.ts` and the
fixtures themselves imports them (grep of `paymentFakes|paymentRuntime|handlerFakes`
over every `.ts` file returned the three fixtures and nine test files), and
`paymentWiring.test.ts:56` skips `__fixtures__` when it scans deployable
sources. So the audit question is fidelity: does each fake answer the way the
effective SQL and the real Moyasar API would, so that a test built on it can
fail when the handler is wrong?

Method. Lenses §5.1 on every line, and §5.4 (payments) applied to what the
fakes let a test prove. Executed, local only:

- `npx vitest run` on the nine test files that import these fixtures: 9 files,
  144 tests, all pass.
- One clone of `sma_chain_template` (`audit_efp_01_1`, dropped afterwards) to
  read the real column lists, CHECK constraints and unique indexes of
  `payment_records`, `order_refunds` and `integration_sync_logs`, and to call
  `claim_order_refund`, `finalize_order_refund` and `confirm_order_payment`
  (outputs quoted below).
- Each fake RPC compared line by line with its effective definition:
  `begin_payment_attempt` (`20261012120000_cancelled_orders_guard.sql:506`),
  `begin_session_attempt` (`20261003120000_moyasar_only_payments.sql:225`),
  `finalize_checkout_session` (`20260712170000_checkout_sessions_hardening.sql:313`),
  `confirm_order_payment` (`20261003120000_moyasar_only_payments.sql:2170`),
  `claim_order_refund` and `finalize_order_refund`
  (`20261016120000_refund_retry_backoff.sql:264` and `:344`).

What matched, so it is not re-examined later: the 25 `payment_records` columns
and 9 `integration_sync_logs` columns in `COLUMNS` (`paymentFakes.ts:504-543`)
equal the clone's `information_schema` lists exactly; the status, mode and
owner CHECKs and the three partial unique indexes are modelled with the right
predicates (`:354-383`); the `finalize_checkout_session` row picker (`:708-722`)
orders exactly as `order by (pr.provider_ref = p_provider_ref) desc nulls last,
pr.created_at desc`; the refusal order in both `begin_*` fakes follows the SQL,
including the cancelled-order refusal first; the "already paid by another
payment" refusal in `confirm_order_payment` (`:773-776`) carries the same
message and `P0001` that `isOrderAlreadyPaidByAnother` (`moyasar.ts:1028-1030`)
tests for.

### F-EFP-01-001 The refund-queue fake models the superseded claim and finalize, so two refund tests assert behaviour production no longer has

- Severity: medium
- Aspect: tests, correctness, money
- Where: `supabase/functions/_shared/__fixtures__/paymentFakes.ts:19-22` (header), `:469-493` (`refund()` fixture), `:613-665` (`claim_order_refund`, `finalize_order_refund`); consumed by `supabase/functions/_shared/__fixtures__/paymentRuntime.ts:105-115` (`refundRun`) and `supabase/functions/_shared/paymentRefundQueue.test.ts:105-116`, `:131-144`
- Effective: yes (the fake is what every handler-level refund test runs against; the SQL it should mirror is the last definition in the chain, `20261016120000`; whether that file is applied live is not checked here)
- What is wrong: The header says the refund RPCs model "20261013120000's queue order (least recently touched first) and per-run exclusion list" (`:20-22`). That is no longer the effective definition. `20261016120000_refund_retry_backoff.sql` redefines both: `claim_order_refund` takes only refunds that are due (`and (next_attempt_at is null or next_attempt_at <= now())`, in the scan and again under the lock), and `finalize_order_refund` stamps `next_attempt_at = case when v_status = 'pending' then now() + public.refund_retry_delay(attempt_count) else null end` and turns the tenth release into `failed` (`c_max_attempts constant integer := 10;` ... `v_status := 'failed'; v_failure_code := coalesce(nullif(p_failure_code, ''), 'retry_limit_reached');`). The fake has neither: its claim filters only `r.status === 'pending' && !exclude.has(...)` (`:626`), its finalize writes `status` as passed (`:651-658`), and the `refund()` fixture has no `next_attempt_at` column although the real table does. #481 (`902cd1a`), which made the change, did not touch the fixture.
- Evidence: real behaviour on the clone (`efp01_probe.sql`, one transaction, rolled back): `run1 claim|…0e0f01|1`, `run1 release|t`, `after release|pending|1|00:05:00`, `run2 claim rows|0`; with `attempt_count` set to 9 and claimed again: `run10 claim|…|10`, `after cap|failed|provider_no_answer|Automatic refund stopped after 10 attempts. Last reason: No answer`, `order|failed|provider_no_answer`. Against that, `paymentRefundQueue.test.ts:110-115` runs `refundRun` twice back to back and expects `db.claims()` to equal `[a, b, a, b]` with `attempt_count` 2 for both, and `:134-140` expects the second immediate run to reconcile and release with `attempt_count: 2`. On the effective SQL the second run claims nothing for five minutes. Both tests pass (144/144) only because the fake omits the back-off. No handler-level test drives a tenth release, so the worker's handling of a capped refund is never exercised.
- How to reproduce or confirm: on a clone of `sma_chain_template`, run the probe above (insert a branch, an order and one `pending` `order_refunds` row; claim; `finalize_order_refund(..., 'pending', ...)`; claim again). Then compare `paymentFakes.ts:617-665` with `20261016120000_refund_retry_backoff.sql:264-342` and `:344-430`.
- Impact: No customer or money effect by itself; the deployed worker is unchanged by #481. The cost is that the handler-level refund suite describes a queue that production does not have ("serves two stuck refunds in turn across runs"), so a reader or a later change can be misled about retry timing, and the cap outcome reaches the worker untested. One consequence that a faithful fake would surface is recorded in the xref note: `payment-refund` reports `outcome: 'pending'` for a release the database has just written `failed` by the cap.
- Confidence: confirmed (both behaviours executed: the real SQL on the clone, the fake through the passing tests).
- Suggested fix: model `next_attempt_at`, `refund_retry_delay` and the 10-attempt cap in the fake, cite `20261016120000` in the header, and rewrite the two cross-run tests to advance the clock or seed `next_attempt_at`; add one test that drives a tenth release through the handler.
- Live step implied: none.

### F-EFP-01-002 The fakes give the caller's client and the service-role client the same RLS-free database, so a handler-level test cannot fail on an ownership regression

- Severity: low
- Aspect: tests, authorization
- Where: `supabase/functions/_shared/__fixtures__/paymentRuntime.ts:11-14`, `:80-91` (`call`); `supabase/functions/_shared/__fixtures__/handlerFakes.ts:10-13`, `:134-144`; `supabase/functions/_shared/__fixtures__/paymentFakes.ts:416-421`
- Effective: yes
- What is wrong: Both runtimes are used with `userClient: () => currentDb().client()` and `adminClient: () => currentDb().client()`, and `call()` always sends `Authorization: 'Bearer customer-jwt'`, which nothing checks. The payment handlers' ownership gates are RLS reads through the caller's client: `payment-initiate/index.ts:67-69` (`await supaUser.from('checkout_sessions').select('id').eq('id', sessionId).maybeSingle(); if (!owned) return json({ error: 'Checkout session not found' }, 404);`) and `:79-86` for orders, and `payment-verify/index.ts:63-66`. In the fake every read returns every row, so swapping `supaUser` for `admin` in any of those gates, or dropping the gate, leaves every behavioural test green. The fake client also has no `auth` member, and `profiles` and `is_admin` are not modelled, so `payment-test-config` (whose admin gate is `caller.auth.getUser()` then `caller.rpc('is_admin')`, `payment-test-config/index.ts:68-71`) cannot be driven at all.
- Evidence: the quoted lines; `paymentFakes.ts:234-237` throws `table ${table} not modelled` for `profiles`. The only guard on the session gate is source-shaped: `paymentWiring.test.ts:215-219` asserts the 404 line exists and precedes the first `adminClient()`, which does not pin that the read uses `supaUser`.
- How to reproduce or confirm: in a scratch copy, change `supaUser` to `admin0` in the session ownership read of `payment-initiate/index.ts` (after moving `adminClient()` above it, or leave the order and change only the client) and run the nine test files; then confirm which, if any, fail.
- Impact: none today; the gates are correct as written (read in full in the payment-function packages). The gap is that the strongest payment tests cannot detect a cross-customer regression, so that property rests on the source-shape test and on the SQL RLS suites.
- Confidence: likely (the mechanism is certain from the code; the mutation run above was not executed, because it needs an edit outside `results/`).
- Suggested fix: give the fakes a caller identity, scope `userClient` reads to rows whose `customer_id` matches it, and add one test per gate in which another customer's session or order is refused; or extend the source test to pin the client used by each gate.
- Live step implied: none.

### F-EFP-01-003 Several fake RPC answers differ from the effective SQL: rounded amount match, not-found SQLSTATE, the 50-per-line cap and the amount CHECK

- Severity: low
- Aspect: tests, money, truth of comments
- Where: `supabase/functions/_shared/__fixtures__/paymentFakes.ts:14-17` (header), `:61-63` (`round2`), `:354-383` (`checkPaymentRecords`), `:667-689` (`begin_*`), `:760-799` (`confirm_order_payment`)
- Effective: yes
- What is wrong: (a) `confirm_order_payment` in the fake refuses only when `round2(a.p_amount) !== round2(o.total)` (`:777`); the SQL refuses on `if p_amount is distinct from v_order.total then` (`20261003120000_moyasar_only_payments.sql`, the definition at `:2170`), an exact numeric comparison. (b) A missing order or session is raised with `P0002` in the fake (`:670`, `:682`, `:693`, `:762`); the SQL uses `raise exception 'Order % not found', p_order_id;` with no errcode, which is `P0001`. (c) `begin_session_attempt` in the SQL refuses a snapshot line of more than 50 of one item with `23514` (`20261003120000:272`); the fake does not, and the header names only the loyalty guard as unmodelled. (d) The real `payment_records_amount_check` (`CHECK ((amount >= (0)::numeric))`, read from the clone) is not modelled in `checkPaymentRecords`.
- Evidence: on the clone, `confirm_order_payment(order, 'moyasar', 'pay_round', 50.004, null)` against a 50.00 order raised `Payment amount 50.004 does not match order total 50.00`, while the fake's `round2(50.004)` is `50` and would accept it. A missing order inside a `do` block reported `sqlstate P0001`.
- How to reproduce or confirm: the two calls above on a clone; then read `paymentFakes.ts:670-777`.
- Impact: small. Handler amounts come from Moyasar minor units divided by 100, so a third decimal does not arise from the real verify path, and no payment handler branches on `P0002` (grep of `error.code` across `payment-*/index.ts` and `_shared/moyasar*.ts` finds only the `P0001` check at `moyasar.ts:1029`). But a test that relies on either difference would pass against the fake and fail against Postgres, and the header's list of what is not modelled is incomplete.
- Confidence: confirmed.
- Suggested fix: compare amounts exactly, raise `P0001` for not-found, model the line cap and the amount CHECK, and list every unmodelled rule in the header.
- Live step implied: none.

### F-EFP-01-004 The Moyasar fake refunds any payment by any amount, every time, and never sets `refunded_at`

- Severity: low
- Aspect: tests, money
- Where: `supabase/functions/_shared/__fixtures__/paymentFakes.ts:907-914`
- Effective: yes
- What is wrong: `POST /v1/payments/{id}/refund` in the fake adds `body.amount ?? p.amount` to `p.refunded` and answers 200 for a payment in any status, including `initiated` or `failed`, for any amount, and again for a payment already `refunded`. It sets `status = 'refunded'` once the total reaches the amount but never sets `refunded_at`. The repository's own API record says the opposite on the first two points: `docs/integrations/Moyasar_API_Reference.md:238` (`amount` ... "≤ the payment (or captured) amount") and `:250` ("a refund can be made only from a `paid` or `captured` payment"). The refund classifier reads `refunded_at` (`Moyasar_API_Reference.md:308-317`: "`refunded_at` set but the amount does not reconcile | **parked**").
- Evidence: the quoted lines.
- How to reproduce or confirm: read `paymentFakes.ts:907-914` against the two document lines; Moyasar's exact error body for an over-refund or a second refund is unknown here (not checked against the live API, which the audit may not call).
- Impact: a handler regression that refunded twice, refunded too much, or refunded an unpaid payment would get a success answer from the fake instead of Moyasar's refusal; tests that count `POST` requests (`paymentRefundQueue.test.ts:143`) still catch a second send, which limits the gap. The "parked" branch can be reached only by a test that sets `refunded_at` by hand.
- Confidence: confirmed for the fake's behaviour; the exact real error shape is unknown.
- Suggested fix: refuse a refund unless the payment is `paid` or `captured` and the amount is within what remains, set `refunded_at`, and answer a second full refund with an error.
- Live step implied: none.

### F-EFP-01-005 The query fakes diverge from PostgREST in small ways that fail quietly: `update().select()` returns nothing in handlerFakes, and nulls sort the opposite way

- Severity: info
- Aspect: tests
- Where: `supabase/functions/_shared/__fixtures__/handlerFakes.ts:54-57`, `:93-109`, `:117-122`; `supabase/functions/_shared/__fixtures__/paymentFakes.ts:190-197`
- Effective: yes
- What is wrong: In handlerFakes, `select()` after `update()` is ignored (`if (this.op === 'select') this.cols = cols;`) and an update always answers `{ data: null, error: null }`, so a handler that reads the changed rows back (as `push-dispatch/index.ts:403-409` and `:420-426` do with `.update(...).select('id').maybeSingle()`) would read "not claimed"; those two paths also use `.lt`, which the fake lacks, so today they would throw rather than answer quietly. A column not in the row is silently omitted, where paymentFakes throws `select of unknown column`. Both fakes sort with `String(a[col] ?? '').localeCompare(...)`, which puts nulls first when ascending and last when descending, the reverse of Postgres defaults, and compares numbers as text. No stamping trigger exists in handlerFakes, so `confirmed_at` is whatever a test writes.
- Evidence: the quoted lines. The `.order` calls in the handlers that use these fakes are on timestamps (`created_at` six times, `confirmed_at` once at `lazywait-sync/index.ts:244`, filtered to `status = 'paid'`), so the null and numeric differences do not change any current result.
- How to reproduce or confirm: read the lines above.
- Impact: none today; a trap for a future test.
- Confidence: confirmed.
- Suggested fix: return the changed rows from `update().select()` and match Postgres null ordering, or document both limits in the header.
- Live step implied: none.

## What could not be verified

- Whether `20261016120000_refund_retry_backoff.sql` is applied in Production (no live read in this package). F-EFP-01-001 is about the fake against the repository chain either way.
- The mutation in F-EFP-01-002 was not run, because it needs an edit outside `results/`.
- Moyasar's real error body for an over-refund or a repeated refund (F-EFP-01-004); only the repository's own API record was read.
- The Deno runtime: the fixtures were exercised only under Vitest, as CI runs them.
