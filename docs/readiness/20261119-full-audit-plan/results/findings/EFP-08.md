# EFP-08 findings: payment Edge Functions (verify, webhook)

Package files, both read in full from disk at the pinned tree (blobs recomputed
with `git hash-object`, both equal to `ledger.tsv`):
`supabase/functions/payment-verify/index.ts` (1-200, 201-383),
`supabase/functions/payment-webhook/index.ts` (1-210).

Method. Lenses §5.1 on every line, and §5.4 (payments). What each file imports
was read where the handler's behaviour depends on it, but is owned and recorded
by other packages: `_shared/moyasar.ts` (EFP-03: `resolveMoyasarConfig`
`:218-268`, webhook helpers `:595-760`, binding `:900-975`, session verdicts
`:1060-1200`), `_shared/moyasarVerify.ts` (EFP-04: `:100-660`),
`_shared/secrets.ts`, `_shared/supabaseClient.ts`, `_shared/cors.ts`, and
`supabase/config.toml:22-30`, `:86-118`. The app's decision table was read in
`apps/mobile/src/features/checkout/pendingSession.ts:60-130`. Executed, local
only:

- `npx vitest run` on `_shared/paymentVerifyTerminal.test.ts`,
  `_shared/moyasarDuplicatePayment.test.ts`, `_shared/paymentWiring.test.ts`:
  3 files, 150 tests, all pass.
- A scratch probe outside the repository
  (`scratchpad/efp08/probe.test.ts`, run with its own vitest config against the
  repository's fakes `__fixtures__/paymentFakes.ts` and `paymentRuntime.ts`).
  Output quoted under each finding. Nothing in the repository was changed.
- Read-only catalog queries on `sma_chain_template` (no clone was needed, no
  write): `pg_policies` for `orders` and `checkout_sessions`, the `is_staff()`
  body, and `payment_records` columns (`expires_at` exists, which
  `abandonSession` selects at `payment-verify/index.ts:185`).

Payments lens, as far as these two files decide it:

- **Amount and currency.** Neither file takes an amount from the caller.
  payment-verify reads only ids from the body (`:42-43`); the webhook body
  supplies only an invoice id and a payment id (`:132-133`), and the amount
  compared is Moyasar's own, against the stored attempt
  (`moyasar.ts:950-951`).
- **Ownership.** payment-verify reads the session or order through the
  caller's client first (`:63-64`, `:105-106`) and only then reads attempts
  with the service role, filtered by that id. The policy also admits staff
  (F-EFP-08-002).
- **Paid status is fetched, never trusted.** Both files confirm only through
  `verifyMoyasarAttempt` or `validateAndConfirmMoyasarPayment` on a payment
  retrieved with our key (`payment-webhook/index.ts:194-201`). A replayed
  `payment_paid` converges on the idempotent RPCs; a `payment_refunded` or
  `payment_failed` arriving after `paid` only touches rows with
  `.neq('status', 'paid')` (`moyasarVerify.ts:325-329`), so out-of-order
  events cannot undo a confirmation.
- **Webhook token.** Timing-safe bearer compare (`:115`), fails closed when the
  mode's secret is unset (`:112-114`). No event-id de-duplication; none is
  needed for correctness because the body never decides the outcome, but see
  F-EFP-08-005.
- **TEST against live.** `PAYMENT_ALLOW_TEST_CHECKOUT` is not read in either
  file (grep for the name in both files: nothing; the same grep finds 3 lines
  in `_shared/paymentTestCheckout.ts`). The decision is in
  `moyasarVerify.ts:342`, recorded by EFP-04 and EFP-05.
- **POS.** Neither file calls the POS: `grep -n "lazywait\|fetch("` finds only
  the comment at `payment-verify/index.ts:62`; the same grep finds the kick in
  `moyasarVerify.ts` and three `fetch(` in `moyasarHttp.ts`. The only
  POS-adjacent effect is the `lazywait-sync` kick after a confirmation, inside
  `moyasarVerify.ts`.

### F-EFP-08-001 A failed attempt lookup acknowledges a genuine paid webhook as "unknown payment", so Moyasar never redelivers it

- Severity: medium
- Aspect: payments, failure handling
- Where: `supabase/functions/payment-webhook/index.ts:163-182`
- Effective: yes
- What is wrong: both attempt lookups discard the query error. `:164`
  `const { data } = await admin.from('payment_records').select(select)` and
  `:170` `const { data } = await admin.from('payment_records').select(select)`
  never read `error`, so a failed read leaves `rec` null and falls through to
  `:174-181`, which inserts an `unknown payment` row and answers `200`
  `acknowledged`. The same file's contract elsewhere is that an outcome we could
  not determine gets a non-2xx so Moyasar redelivers: `:196-198` ("Return a
  non-2xx so their retry schedule brings the event back rather than dropping it
  after we changed nothing") and `:202-205` for `stamp_failed` and
  `readback_failed`.
- Evidence: scratch probe over the repository's fakes: open a session through
  `payment-initiate`, pay its invoice at the fake Moyasar, then
  `db.failNext('payment_records.select')` before delivering the webhook. Output:
  `RESULT 200 {"status":"acknowledged","reason":"unknown payment"}`,
  `LOGS ["unknown payment"]`, `ATTEMPT ["initiated"]`. Control without the
  injected failure: `CONTROL 200 {"status":"paid","outcome":"paid"}`. Nothing
  in the migration chain reads these rows: `grep -rn "unknown payment"` over
  `*.sql`, `*.ts`, `*.tsx` finds only `payment-webhook/index.ts:143,179,181`;
  and no migration that mentions both `integration_sync_logs` and `moyasar`
  filters on `'skipped'` (the same grep finds `'skipped'` in
  `20261012…_cancelled_orders_guard.sql:196`, so the search works).
- How to reproduce or confirm: the probe above (local, fakes only). On a real
  stack, make the `payment_records` read fail once (for example a statement
  timeout) during a webhook for a paid invoice.
- Impact: a customer's card is charged and the server-side backup path is lost.
  The order (session flow) is still created if the customer's app later calls
  payment-verify, which it does on return and before any later order
  (`pendingSession.ts` keeps an unresolved session). If the app never comes
  back, nothing confirms the payment and no watchdog rule reads the
  `unknown payment` row, so the money is held without an order until someone
  notices.
- Confidence: likely. Code path confirmed on the fakes; how often PostgREST
  returns a transient read error here is not measured, and Moyasar's retry
  policy on non-2xx is taken from the code's own comments, not verified.
- Suggested fix: read `error` on both lookups and answer 503 when either fails;
  reserve `unknown payment` for a successful read that found no row.
- Live step implied: a deploy of payment-webhook; payment code is under the §6
  freeze, so an owner decision first.

### F-EFP-08-002 Admin and accountant at AAL2 can verify, and abandon, any customer's checkout; the header says a customer can only reach their own

- Severity: low
- Aspect: authorization, truth of comments
- Where: `supabase/functions/payment-verify/index.ts:20-21`, `:52`,
  `:105-106`, `:174-240`; policies `checkout_sessions_select_own`,
  `orders_select_own_or_staff`
- Effective: yes
- What is wrong: the header says "the order is read via the user's RLS, so a
  customer can only ever verify their OWN order". The effective select
  policies are `(customer_id = auth.uid()) OR is_staff()`, and `is_staff()` is
  `current_app_role() in ('admin', 'accountant') and jwt_has_aal2()`. Such a
  caller passes the only ownership gate (`sessionVerifyAnswer`'s caller-client
  read, `:105-108`) and can then send `action: 'abandon'` (`:52`), which
  cancels the session's open invoices at Moyasar (`:215-217`) and writes the
  attempts `failed` with the service role (`:218-232`). The log line records
  neither who abandoned nor whose session it was (`:236-238`).
- Evidence: template catalog:
  `checkout_sessions|checkout_sessions_select_own|SELECT|{authenticated}|((customer_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff() AS is_staff))`
  and the same predicate on `orders_select_own_or_staff`; `is_staff()` body
  `public.current_app_role() in ('admin', 'accountant') and public.jwt_has_aal2()`.
  This is the payment-verify counterpart of F-EFP-07-005 (payment-initiate).
- How to reproduce or confirm: on a clone, sign a JWT for an `accountant` with
  `aal2`, select another customer's `checkout_sessions` row (returned), then
  drive `abandonSession` on the fakes with that session.
- Impact: small. Staff at AAL2 are trusted, and abandon refuses while a payment
  is in flight (`:211`). An accountant can nonetheless cancel a customer's
  payable invoice at Moyasar, which is not an accountant's job, with no
  attributable trace. The comment overstates a guarantee a later change may
  rely on.
- Confidence: confirmed by reading the policies and the function; the select
  was not executed as that role.
- Suggested fix: restrict to the session's own customer in the function
  (`customer_id = auth user id`), at least for `abandon`, or correct the
  comment and log the caller.
- Live step implied: a deploy if the function changes; none for the comment.

### F-EFP-08-003 payment-verify returns raw PostgREST error text, crashes on a JSON `null` body, and turns a configuration read error into a 500

- Severity: low
- Aspect: failure handling, data, truth of comments
- Where: `supabase/functions/payment-verify/index.ts:41-43`, `:65`, `:69-72`,
  `:107`; also `:132`, `:191`, `:268` (each calls `getProviderConfig`)
- Effective: yes
- What is wrong: (1) `:65` `return json({ error: orderErr.message }, 400)` and
  `:107` `return { error: sErr.message, httpStatus: 400 }` hand the database's
  message to the caller. (2) `:41` accepts any JSON value, so a body of `null`
  reaches `:42` `body.orderId` and throws `TypeError`, which the runtime answers
  as an unhandled 500. (3) `getProviderConfig` throws on a read error
  (`_shared/secrets.ts`: `if (error) throw error;`), so every call site returns
  an unhandled 500; the comment at `:69-70` says the guard exists so "the app
  keeps polling 'pending' rather than seeing a crash", which holds only for a
  missing row.
- Evidence: scratch probe: a bad session id with an injected read error gave
  `ERRTEXT 400 {"error":"invalid input syntax for type uuid: \"x\""}`; a `null`
  body gave `NULLBODY threw "TypeError: Cannot read properties of null (reading 'orderId')"`.
- How to reproduce or confirm: the probe above; locally, POST `null` to a
  served payment-verify.
- Impact: small. The text reveals column types and constraint names, not data.
  The app treats any non-answer as "keep the session"
  (`pendingSession.ts` `decidePendingAction`: `if (!res) return { kind: 'keep' }`),
  so a 500 strands nothing; the defect is a noisy error path and a comment that
  claims more than the code does. Same class as F-EFP-07-006.
- Confidence: confirmed on the fakes for (1) and (2); (3) by reading.
- Suggested fix: answer a fixed error string and log the detail; reject a
  non-object body with 400; catch the configuration read and answer `pending`.
- Live step implied: a deploy of payment-verify (§6 freeze applies).

### F-EFP-08-004 payment-webhook tells an unauthenticated caller the payment configuration, and writes a log row for every wrong-token request

- Severity: low
- Aspect: authorization, data, rate limiting
- Where: `supabase/functions/payment-webhook/index.ts:37-41`, `:52`, `:112-121`
- Effective: yes
- What is wrong: before any token is checked, the answer distinguishes "payment
  provider not configured" (missing row or disabled, `:38`, `:52`), the
  configured provider's name (`:41` `` reason: `provider is '${providerName}'` ``)
  and "webhook secret for mode not configured" (`:113`), each with 200. After
  that, every request with a wrong token inserts an `integration_sync_logs` row
  carrying up to 64 characters of the caller's `id` and 40 of its `type`
  (`:116-120`); there is no rate limit and no size limit on the body read at
  `:46`.
- Evidence: the lines quoted; payment-refund has the same pre-auth disclosure
  (F-EFP-07-004).
- How to reproduce or confirm: POST `{}` to a served payment-webhook with each
  configuration state and read the reason; POST repeatedly with a wrong
  `secret_token` and count `integration_sync_logs` rows.
- Impact: small. The provider and its state are not secret in themselves, but
  they tell a prober when the endpoint is live. The log writes let anyone grow a
  staff-readable table with text they choose; the console renders it as text,
  so no script runs, but it can bury real rows and fill storage.
- Confidence: confirmed by reading.
- Suggested fix: answer one fixed body for every unauthenticated outcome;
  sample or rate-limit the mismatch log, or log a counter instead of a row.
- Live step implied: a deploy of payment-webhook (§6 freeze applies).

### F-EFP-08-005 A token-bearing webhook can still decide a write: a `live` flag or invoice id that disagrees with the attempt marks a genuinely paid attempt `verification_mismatch`

- Severity: info
- Aspect: payments, truth of comments
- Where: `supabase/functions/payment-webhook/index.ts:21-23`, `:97-98`,
  `:184-189`, `:201`; consumer `_shared/moyasarVerify.ts:520-536`,
  `_shared/moyasar.ts:950-952`
- Effective: yes, but needs the webhook secret
- What is wrong: the comments say the token "gates whether we look — never
  what we conclude" and that a wrong-mode claim "cannot steer us". The key is
  indeed taken from the attempt's stored mode (`:187-190`), but the envelope's
  `live` flag is passed on as `liveMode: evt.live` (`:201`) and compared by
  `checkPaymentBinding` (`modeMatch = opts.liveMode == null || opts.liveMode === (attempt.mode === 'live')`).
  A paid, correctly bound payment delivered with a flag that disagrees therefore
  ends in `verification_mismatch`, and the attempt is written
  `status: 'failed'`. The invoice-and-payment pairing variant is EFP-04's
  F-EFP-04-006; this is the same effect through the mode flag, decided in this
  file.
- Evidence: the lines quoted. Moyasar itself sends the correct flag, so only a
  holder of a configured webhook secret can do this.
- How to reproduce or confirm: on the fakes, deliver a `payment_paid` for a
  live attempt with `live: false` and a token valid for the test slot (or the
  shared slot); the attempt ends `failed` / `verification_mismatch`.
- Impact: none from Moyasar. A token holder can push a paid attempt to
  `failed` before the genuine webhook or the app's verify confirms it; whether
  a later verify still confirms it was not traced through
  `finalize_checkout_session`.
- Confidence: likely by reading; not executed.
- Suggested fix: do not pass the envelope flag as a binding input, or treat a
  flag mismatch as "ignore this event" rather than as a verdict on the attempt;
  correct the comments.
- Live step implied: none unless the code changes.

## Not verified, and why

- Moyasar's redelivery behaviour on a non-2xx answer, which F-EFP-08-001's
  impact and the file's own 503 branches rely on, is from the code's comments;
  Moyasar's documentation was not fetched. Unknown.
- Whether a `verification_mismatch` attempt (F-EFP-08-005) can still be
  confirmed by a later verify depends on `finalize_checkout_session`'s row
  picker in the effective migration, owned by the DBM packages; not traced.
  Unknown.
- The accountant select (F-EFP-08-002) was not executed as that role on a
  clone; the conclusion rests on the policy text and the `is_staff()` body.
- Production configuration (which webhook slots are filled, whether the
  shared slot is used, whether payment is enabled) is live state and was not
  read (§1 rule 2).
- The handler-level fakes give the caller's client and the service-role client
  one RLS-free database (F-EFP-01-002), so no repository test can fail on an
  ownership regression in payment-verify; the abandon action's tests are in
  `paymentVerifyTerminal.test.ts` and `paymentWiring.test.ts`, which pass.

## Reconciliation

Reconciler's own reading, at the pinned tree (`auditplan`) and the current tree
(`auditcur3`, tip `50a2241`). Both handlers were re-read in full where a
finding rests on them; shared code was opened only at the lines cited. Nothing
was executed against a database except read-only catalog queries on
`sma_chain_template` (policies, `is_staff()` body). No first-read finding is
refuted, so no "Refuted at reconciliation" line was added above. No severity
was changed. `payment-verify/index.ts` is byte-identical in the current tree
(`cmp`); `payment-webhook/index.ts` and `_shared/moyasarVerify.ts` changed.

| id                          | made by                          | outcome   | one-line evidence                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------- | -------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F-EFP-08-001 / F-EFP-08-S003 | both (same defect, same medium) | confirmed | `payment-webhook/index.ts:164` and `:170` destructure only `{ data }`; a null `rec` reaches `:174-181` and answers 200 `unknown payment`. `_shared/supabaseClient.ts:21-24` says the client resolves with `{ error }`. Still present: current `:231-239`, `:267-281`. Fixed since: no.                                                                                    |
| F-EFP-08-002                | first only                       | confirmed | Catalog on the template: `checkout_sessions_select_own` and `orders_select_own_or_staff` are `(customer_id = auth.uid()) OR is_staff()`; `is_staff()` is `current_app_role() in ('admin','accountant') and jwt_has_aal2()`. `abandonSession` (`payment-verify/index.ts:174-240`) has no ownership check beyond that read. Low stands. Present in the current tree (file identical, no later migration touches the policies). The second read's "no other role can" (Checked and found sound) is wrong for staff; its own premise (`is_staff()` admits admin and accountant) contradicts it. |
| F-EFP-08-003                | first (three parts); part 2 also second as F-EFP-08-S007 | confirmed | (1) `payment-verify/index.ts:65` `json({ error: orderErr.message }, 400)` and `:107` `{ error: sErr.message, httpStatus: 400 }`; (2) `:41-43` `body = await req.json()` then `body.orderId`, and `JSON.parse("null").orderId` throws `Cannot read properties of null` (run in node); (3) `_shared/secrets.ts:29` `if (error) throw error;` with unguarded callers (`:132`, `:191`, `:268`) against the comment at `:69-70`. Low stands. Present: file and `secrets.ts` both identical in the current tree. |
| F-EFP-08-S007               | second (part 2 of F-EFP-08-003)  | confirmed | Same null-body throw at `payment-verify/index.ts:40-43`; agrees with the first read on severity (low) and effect (500 from an unhandled `TypeError`). Present in the current tree at `:40-43`.                                                                                                                                                                         |
| F-EFP-08-004 / F-EFP-08-S004 / F-EFP-08-S008 | both (the second split it in two) | confirmed | Pre-auth answers at `payment-webhook/index.ts:38`, `:41` (`provider is '<name>'`), `:52`, `:112-114`; wrong-token insert at `:116-120` with no limit. `grep -il "integration_sync_logs"` over the current migrations finds 15 files (known positive), `grep -il "delete from[^;]*integration_sync_logs"` finds 0, so the table has no purge. All three are low and describe the same effects. Present: current `:42-46`, `:183-188` (the current tree adds one more pre-auth answer, `webhook_secret_missing`, as S008 says). |
| F-EFP-08-005 / F-EFP-08-S005 | both, related, different input   | confirmed | First: the envelope `live` flag reaches `checkPaymentBinding` via `liveMode: evt.live` (`payment-webhook/index.ts:201`; `moyasar.ts:950` `modeMatch`), and a mismatch writes `failed`/`verification_mismatch` (`moyasarVerify.ts:520-536`, `touch` with `.neq('status','paid')`). Second: the same write is reachable by pairing a victim invoice id with another settled payment id (`invoiceMatch` is false). Same mechanism, same precondition (a configured webhook token). Severity disagrees: first info, second low. I leave both as written: the effect is identical and token-gated, and the downstream consequence the second read states (a second invoice may open, a later genuine confirm still works because `stampPaymentRef` is status-blind at `moyasarVerify.ts:146-150`) rests on `begin_session_attempt` and `finalize_checkout_session`, which are DBM-owned and which I did not trace. Present in the current tree at `:322` and `:229-241`. |
| F-EFP-08-S001              | second only                      | confirmed | Pinned `payment-webhook/index.ts:52` `if (!cfg.enabled) return json({ status: 'ignored', ... }, 200)`, `:112-114` and `:191-193` answer 200 for three owner-correctable states; `payment-verify/index.ts:130-135` builds its answer from `getProviderConfig` without testing `enabled`, so the app path would confirm. Medium stands. Fixed since: yes, current `:59`, `:181`, `:301` call `answerUnprocessable`, which answers 503 and writes one log row. Deployment unknown. |
| F-EFP-08-S002              | second only (also made by both readers of EFP-04) | confirmed | Pinned `_shared/moyasarVerify.ts:402-411` and `:486-492` return `outcome: 'failed'` for any RPC error; webhook retries only `stamp_failed`/`readback_failed` (`payment-webhook/index.ts:204-206`); `moyasar.ts:1137-1144` maps `failed` to a terminal status. Medium stands. Fixed since: yes, current `moyasarVerify.ts:440-441`, `:522-523` return pending `finalize_unknown`/`confirm_unknown`, and `payment-webhook/index.ts:325` retries via `isRetryableConfirmReason` (`moyasar.ts:1055`). The code sits in EFP-04's file; it stands here because the handler's 200 answer is half of the effect. |
| F-EFP-08-S006              | second only                      | confirmed | `mapMoyasarPaymentStatus` maps `initiated`/`authorized` to `pending` (`moyasar.ts:479-482`), so `closedInvoiceOutcome` (`:565-577`) ignores them and `invoiceCancelConfirmed` (`:615-618`) returns true for a cancelled invoice that carries one, while its comment says "nothing settled or in flight". `docs/PAYMENTS.md:555` repeats "nothing in flight". Low, suspected: whether Moyasar lets such a payment settle is open question Q6, not checkable offline. Present: identical bodies in the current tree (`moyasar.ts:565`, `:602`). |
| F-EFP-08-S009              | second only                      | confirmed | `payment-verify/index.ts:271-294` awaits one Moyasar call per older invoice, `OLDER_INVOICE_LIMIT = 5` at `:243` region, and `moyasarVerify.ts:51` `FETCH_TIMEOUT_MS = 12_000`; no deadline or per-caller limit in either file. Low stands; the platform wall-clock limit is not verifiable offline. Present: file identical. |
| F-EFP-08-S010              | second only                      | confirmed | The legacy order-id branch at `payment-verify/index.ts:58-73` is reachable by any authenticated caller; the only app invocations are `apps/mobile/src/services/api.ts:491` and `:499`, both with `checkoutSessionId` (the grep also finds the session call, so it works). Info stands. Present: file identical. |

Counts: findings made by both readers: 4 (001/S003, the null body in
003/S007, 004/S004/S008, 005/S005); first only: 2 (002, and parts 1 and 3 of
003); second only: 5 (S001, S002, S006, S009, S010); refuted: 0; severity
changes: 0. Severity disagreement worth recording: 005 (info) against S005
(low), left as written for the reason in its row.

What the disagreements say about the package. The two reads agree on every
defect that is visible inside the two handler files: the discarded lookup
error, the pre-auth disclosure and log write, the null body, the token-holder
write. They differ at the edge where the handlers hand off to shared code and
to policy. The first read scoped `_shared/moyasarVerify.ts` as another
package's and so missed the two most consequential findings, which are both
the same fault seen from outside: the handler answers 200 for a state it
cannot yet judge (S001 for configuration, S002 for a transient RPC error) and
Moyasar stops redelivering. Both are medium and both were fixed after the
pinned commit, which is why the second read, which also compared against the
current tree, could say so. The second read in turn waved the ownership gate
through as sound while its own premise (`is_staff()` admits admin and
accountant) makes F-EFP-08-002 true. Every second-only finding stands under
its F-EFP-08-S id. The one finding that is still open in both trees and is
money-relevant is 001/S003: a failed `payment_records` read acknowledges a
paid webhook as unknown. Nothing here is critical or high.
