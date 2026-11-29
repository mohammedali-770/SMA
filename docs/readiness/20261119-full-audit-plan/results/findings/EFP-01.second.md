# EFP-01 second read: Edge Functions payments, test fixtures

Independent second read of `supabase/functions/_shared/__fixtures__/handlerFakes.ts` (172 lines), `paymentFakes.ts` (930 lines) and `paymentRuntime.ts` (115 lines), in the pinned tree, every line, against PLAN 5.1 and 5.4. The three files are test code: nothing here is imported by a deployed function (`paymentWiring.test.ts:56` skips `__fixtures__` when it scans deployable sources, and no handler imports them). Their risk is that they make a payment test green when production would behave differently. Each fake RPC was compared with the effective SQL in `supabase/migrations/` of the pinned tree; findings marked "ran" were executed against the fixture with `node --experimental-transform-types` from a scratch directory outside the repository.

Independence note: while locating the output folder I listed `results/` once (names only; I saw `INTERIM.md`, `coverage`, `cross` and one coverage file name, `BIN-01.tsv`). I opened no file there and saw no EFP-01 finding.

Migration identifiers are written as the first eight digits plus the name, to keep this file free of long digit runs.

### F-EFP-01-S001 The refund-queue fakes model superseded SQL: no back-off, no 10-attempt cap

- Severity: medium
- Aspect: Tests; Money and time; Truth of comments and names; Concurrency and idempotency
- Where: `supabase/functions/_shared/__fixtures__/paymentFakes.ts:21-22`, `:614-665` (`RPCS.claim_order_refund`, `RPCS.finalize_order_refund`); effective SQL `supabase/migrations/20261016_refund_retry_backoff.sql:264-444` (`claim_order_refund`, `finalize_order_refund`, `refund_retry_delay`)
- Effective: yes (test fixture only; it is what every refund-worker test runs against)
- What is wrong: the header says the refund RPCs are modelled "from the SQL that defines it" and names `20261013_payment_refund_visibility` as the source. That migration is no longer the definition. `20261016_refund_retry_backoff` redefines both functions: `claim_order_refund` takes only refunds with `next_attempt_at is null or next_attempt_at <= now()`, and `finalize_order_refund` stamps `next_attempt_at = now() + refund_retry_delay(attempt_count)` (5 minutes, doubling, 6 hours cap) on a release and, on the tenth release, writes `failed` with `retry_limit_reached` instead of `pending`. The fake has neither: no `next_attempt_at` column, no due filter, no cap. A released refund is immediately claimable again and stays `pending` for ever.
- Evidence: `paymentFakes.ts:21` "attempt counter, and [the 2026-10-13 migration]'s queue order (least recently" (migration id shortened here); `:617-628` the candidate filter is only `r.status === 'pending' && !exclude.has(String(r.id))`; `:651-657` `finalize_order_refund` writes `status` as given. Real: `20261016_refund_retry_backoff.sql` "and (next_attempt_at is null or next_attempt_at <= now())" and "if v_attempts >= c_max_attempts then v_status := 'failed';". Ran: seeded one pending refund and looped claim then release as `pending` twelve times; the fake allowed 12 claims and ended `status pending`, `attempt_count 12`, with no `next_attempt_at` key. Production would have refused the second claim for 5 minutes and marked the refund `failed` after the tenth release. `grep -rn "next_attempt_at\|retry_limit_reached\|refund_retry_delay" supabase/functions/_shared/__fixtures__ supabase/functions/payment-refund` returns nothing (positive control: the same grep finds those names in `lazywait-sync/index.ts`).
- How to reproduce or confirm: compare `paymentFakes.ts:614-665` with the migration above; run the claim/release loop described in Evidence against `FakePaymentDb`.
- Impact: any worker test that depends on retry pacing or on what happens when the DB converts a release into a terminal failure (the worker's response counts, the order's `refund_state`, what staff are told) cannot fail here, so a regression in the worker's handling of a capped refund would not be caught by the TypeScript suite. The SQL side is covered by `supabase/tests/refund_retry_backoff_test.sql`; the handler's reaction to it is not. The per-run exclusion list the fake models is now partly redundant in production, and nothing here shows that.
- Confidence: confirmed
- Suggested fix: bring the two fake RPCs up to the effective definition (due filter, back-off stamp, cap), and add a check that fails when a migration newer than the one named in the fixture header redefines a function the fixture models.
- Live step implied: none
- Fixed since the pinned commit: no. In the current tree the same two functions are at `paymentFakes.ts:617` and `:641`, header unchanged (`:21`), and the gap has widened: `supabase/migrations/20261022_pos_resend_refund_guards.sql` (header item 4) redefines `claim_order_refund` again so it hands out a refund only while its order is `received` or `cancelled`, which the fake does not model either.

### F-EFP-01-S002 The fixtures cannot tell the caller's client from the service-role client: ownership and RLS are not executable in the handler tests

- Severity: medium
- Aspect: Tests; Authorization
- Where: `paymentRuntime.ts:10-14` (the documented mock), `:81-91` (`call` always sends one fixed bearer), `paymentFakes.ts:415-421` (`client()` returns the same object for every caller), `handlerFakes.ts:11-14`, `:134-144`; consumers `paymentInitiateGuards.test.ts:8-9` and the other payment tests (`adminClient: () => currentDb().client()`, `userClient: () => currentDb().client()`)
- Effective: yes (fixtures at the current tip behave the same)
- What is wrong: both `userClient` and `adminClient` are mocked to the same in-memory client, there is no customer identity in the request (`Authorization: 'Bearer customer-jwt'` for everyone) and no Row Level Security. `payment-initiate` relies on exactly that boundary: `supabase/functions/payment-initiate/index.ts:58-69` reads `checkout_sessions` and `orders` through `supaUser` so "RLS scopes the session read to its owner", and everything after it runs on the service-role client. `payment-verify` does the same (`payment-verify/index.ts:46-47`). In the fixtures `owned` is truthy for any existing session whoever asks, so no test can express "customer B asks about customer A's session or order". If the user-client read were swapped for the admin client, or the gate dropped, every behavioural test would stay green.
- Evidence: `payment-initiate/index.ts:67-69` "const { data: owned } = await supaUser .from('checkout_sessions').select('id').eq('id', sessionId).maybeSingle(); if (!owned) return json({ error: 'Checkout session not found' }, 404);". `paymentFakes.ts:416-420` `client() { return { from: ..., rpc: ... }; }` with no role parameter. The only protection in the TypeScript suite is source-text pinning: `paymentWiring.test.ts:215-219` asserts the `if (!owned)` line exists and that `adminClient()` appears after it. That does not prove the read before it uses the user client, and the legacy order-flow read (`index.ts:79`) and the `payment-verify` reads have no equivalent pin. `grep -n "another customer\|other customer" ` over the six payment test files finds nothing (positive control: `grep -c "userClient"` finds the mock lines in each).
- How to reproduce or confirm: read `paymentFakes.ts:415-421` and the mock lines in the test files (one client for both roles); there is no customer identity anywhere in `paymentRuntime.ts:81-91`. I did not run a mutation of the handler, so "the suites would stay green" is inferred from that structure, not measured; the one text pin that exists (`paymentWiring.test.ts:215-219`) is described above.
- Impact: a regression of that kind, which would let one customer start or verify a payment against another customer's checkout session or order (the check is the only thing between a guessed UUID and service-role work) would not be caught by a behavioural handler test. The database's RLS policies are exercised by the SQL suites, so the two halves are tested separately, but the handler's choice of client is the join between them.
- Confidence: confirmed (a fact about the fixtures; the regression itself is hypothetical)
- Suggested fix: give `FakePaymentDb.client()` a role or customer-id argument, make `userClient` return a client that filters rows by `customer_id` the way the policies do, and add cross-customer cases for initiate and verify.
- Live step implied: none
- Fixed since the pinned commit: no. `paymentRuntime.ts` is byte-identical in the current tree (`:10-14`, `:81-91`) and `paymentFakes.ts:416-420` is unchanged.

### F-EFP-01-S003 The fake Moyasar refund endpoint accepts what Moyasar refuses

- Severity: low
- Aspect: Tests; Money and time
- Where: `paymentFakes.ts:907-914` (`FakeMoyasar.fetch`, `POST /payments/{id}/refund`)
- Effective: yes
- What is wrong: the fake refunds any payment whatever its status and any amount. `p.refunded = Number(p.refunded ?? 0) + Number(body.amount ?? p.amount)` has no ceiling, so a second or larger refund is simply added, and the status flips to `refunded` once the sum reaches the amount. `docs/integrations/Moyasar_API_Reference.md:238` says the amount is "≤ the payment (or captured) amount" and `:250` says "a refund can be made only from a `paid` or `captured` payment". PLAN 5.4 asks for refund amount bounds and double-refund behaviour to be checked.
- Evidence: `paymentFakes.ts:911-912` "p.refunded = Number(p.refunded ?? 0) + Number(body.amount ?? p.amount); if (Number(p.refunded) >= Number(p.amount)) p.status = 'refunded';". The fake never reads `p.status` before refunding.
- How to reproduce or confirm: call the fake with a refund body larger than the payment, or for a payment created with status `failed`; it answers 200.
- Impact: a worker defect that refunds too much, or refunds an unpaid payment, is answered as success by the fake, so a test relying on Moyasar to refuse would pass. The worker's own bounds are tested elsewhere (EFP-04); the fake just provides no second line.
- Confidence: confirmed
- Suggested fix: answer 400 for a non-`paid`/`captured` payment and for a cumulative amount above the payment, as the reference document states.
- Live step implied: none
- Fixed since the pinned commit: no. Current `paymentFakes.ts:921-928` is unchanged in this respect.

### F-EFP-01-S004 The fake Moyasar discards the Authorization header, so which secret key a handler used is unobservable

- Severity: low
- Aspect: Tests; Secrets; Authorization
- Where: `paymentFakes.ts:864-870` (`fetch` reads only URL, method and body), `:832-833` (`requests` stores `METHOD path` only), `:925-930` (`SECRETS` holds both a live and a test key)
- Effective: yes
- What is wrong: the fixture provides a live and a test secret key and a mode switch in the configuration, but the fake never reads `init.headers`, never checks that a key was sent, and never checks that the key's mode matches the request. A handler that signed a live request with the test key, or sent no key, would be answered normally. PLAN 5.4 names "TEST against live mode and every use of `PAYMENT_ALLOW_TEST_CHECKOUT`" as a check.
- Evidence: `paymentFakes.ts:866-870` the only things read from `init` are `init.method` and `init.body`; `:870` `this.requests.push(`${method} ${url.pathname}`)`. Of the six payment test files, the only mention of a key value is `paymentRefundQueue.test.ts:149` (it sets `moyasar_test_secret_key: 'sk_test_fixture'`); none asserts what was sent in a header. Key selection is unit-tested in `moyasar.test.ts` (EFP-02), which I did not re-read here, so end-to-end it is covered only indirectly.
- How to reproduce or confirm: read `FakeMoyasar.fetch`; there is no code path that inspects `init.headers`.
- Impact: low. A wrong-key regression would show up first as a real 401 from the provider in production, with no money moved, but the handler-level tests give no protection for the live-versus-test separation.
- Confidence: confirmed
- Suggested fix: record the Authorization value (as a label, not the key) per request and let the fake refuse a key whose mode does not match.
- Live step implied: none
- Fixed since the pinned commit: no. Current `paymentFakes.ts:872` still records only method and path.

### F-EFP-01-S005 The `confirm_order_payment` fake is more lenient on the amount than the SQL

- Severity: low
- Aspect: Money and time; Tests
- Where: `paymentFakes.ts:777` (`RPCS.confirm_order_payment`); effective SQL `supabase/migrations/20261003_moyasar_only_payments.sql`, `confirm_order_payment`, "if p_amount is distinct from v_order.total then"
- Effective: yes
- What is wrong: the SQL compares the numeric amount with the order total exactly. The fake compares `round2(a.p_amount) !== round2(o.total)`, i.e. after rounding both to two decimals. An amount that differs by less than half a halala is refused in production and accepted by the fake. `finalize_checkout_session` is different: its SQL also rounds to two decimals (`round(coalesce(p_amount,0), 2) <> round(v_session.total, 2)`), so that fake is faithful.
- Evidence: ran: `confirm_order_payment` with `p_amount 64.004` against an order of total 64 returned no error in the fake. The handler normally passes `fromMinorUnits(...)` (`moyasar.ts:97-102`, which rounds with `toFixed`), so the divergence is hidden today rather than reachable.
- How to reproduce or confirm: as above, or read the two comparisons side by side.
- Impact: only if the minor-to-major conversion in the handler regresses (float noise in the amount); the fake would not reveal it, production would refuse every such confirmation of a genuine payment.
- Confidence: confirmed
- Suggested fix: compare exactly (after the same string-to-numeric conversion) in the fake's `confirm_order_payment`.
- Live step implied: none
- Fixed since the pinned commit: no. Current `paymentFakes.ts:777` is unchanged.

### F-EFP-01-S006 A failed RPC replaces the table objects, leaving any row a test is holding detached

- Severity: low
- Aspect: Tests; Correctness
- Where: `paymentFakes.ts:394` (`const snapshot = clone(this.tables)`) and `:406` (`this.tables = snapshot`); also `writeRows` `:290-299` (`this.tables[table] = before`)
- Effective: yes
- What is wrong: atomic rollback is implemented by swapping in a clone. Every row object returned earlier by `db.order()`, `db.session()`, `db.refund()` or `db.attempts()` then belongs to the discarded tables. Writes made through `db.rows(...)` after the failure are not visible through the held reference, and a test that asserts on the held object reads stale data.
- Evidence: ran: held `const o = db.order(...)`; one `begin_payment_attempt` call for an unknown order id returned an error; then `o.payment_status = 'paid'` while `db.rows('orders')[0].payment_status` stayed `'pending'`. The tests I inspected (`moyasarDuplicatePayment.test.ts:221-246`) re-read through `db.rows(...)`, so no current test is known to be affected; I did not read every assertion of the six files.
- How to reproduce or confirm: the script described in Evidence.
- Impact: a hazard for future tests: an assertion through a held reference can pass or fail for the wrong reason after any erroring RPC in the same test.
- Confidence: confirmed (mechanism); likely harmless today
- Suggested fix: roll back by restoring field values in place, or have the helpers return ids only, and document that rows must be re-read.
- Live step implied: none
- Fixed since the pinned commit: no. Current `paymentFakes.ts:394` and `:406` are unchanged.

### F-EFP-01-S007 Smaller divergences between the fakes and PostgREST or the SQL

- Severity: info
- Aspect: Tests; Truth of comments and names
- Where: `paymentFakes.ts:193-197` and `handlerFakes.ts:101-104` (sort); `paymentFakes.ts:670`, `:682`, `:694`, `:762` (error codes); `paymentFakes.ts:667-677` (session attempt); `paymentFakes.ts:760-799` (confirm); `handlerFakes.ts:118` (embed projection); `handlerFakes.ts:67-69` (`in`)
- Effective: yes
- What is wrong: observations, none of which affects a current test as far as I could tell.
  1. Sorting is `String(a ?? '').localeCompare(...)`. Nulls sort first ascending (PostgREST and Postgres put them last ascending) and numbers sort as text. Every `.order` in the payment handlers is on `created_at` (`payment-refund/index.ts:160`, `payment-verify/index.ts:262`, `:330`, `payment-webhook/index.ts:166`), which is never null and sorts correctly as ISO text.
  2. "Not found" is raised as `P0002` in `begin_payment_attempt`, `begin_session_attempt`, `finalize_checkout_session` and `confirm_order_payment`; the SQL uses a plain `raise exception` (`P0001`). Only `isOrderAlreadyPaidByAnother` inspects a code (`moyasar.ts:1029`, `P0001`), and the fake does raise `P0001` for that case.
  3. Not modelled and not named in the header's list of exclusions: the 50-per-line quantity refusal in the real `begin_session_attempt`, and the POS-queue release (`lazywait_sync_state`, `sync_next_attempt_at`) in the real `confirm_order_payment`. The header names the loyalty guard only.
  4. `handlerFakes.project` returns the whole row when the select contains `(`, so for an embedded select a column the handler forgot cannot be detected (the file's own comment says so). The `order_items` read in `lazywait-sync/index.ts:237` uses such a select.
  5. `handlerFakes` `.in` has no null guard (`String(undefined)` equals `'undefined'`); `paymentFakes` `.in` has one.
- Evidence: the cited lines; the SQL for items 2 and 3 is `begin_session_attempt` (`20261003_moyasar_only_payments.sql:225-330`) and `confirm_order_payment` (`:2170`).
- How to reproduce or confirm: read the cited lines.
- Impact: none today; worth knowing when a new test depends on one of these behaviours.
- Confidence: confirmed
- Suggested fix: list item 3 in the header's "not modelled" sentence; the rest can be left unless a test starts to depend on it.
- Live step implied: none
- Fixed since the pinned commit: no. The current files carry the same lines (shifted by two after the added cancel route).
