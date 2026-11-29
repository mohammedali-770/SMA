# EFP-08 second read: payment-verify and payment-webhook

Second, independent read of `supabase/functions/payment-verify/index.ts` (383 lines) and
`supabase/functions/payment-webhook/index.ts` (210 lines) at the pinned commit, lenses PLAN.md 5.1 and 5.4.
Both files read from line 1 to the last line in one pass each. The shared code they call
(`_shared/moyasar.ts`, `_shared/moyasarVerify.ts`, `_shared/paymentSync.ts`, `_shared/paymentTestCheckout.ts`,
`_shared/secrets.ts`, `_shared/supabaseClient.ts`, `_shared/cors.ts`) was read where a decision in these two files
depends on it; its own audit belongs to other packages. Current tree compared: `auditcur3` at `50a2241`.
`payment-verify/index.ts` is byte-identical in the current tree; `payment-webhook/index.ts` changed
(#526, `907d6be`).

Independence: the `results/` folder was not opened, listed or searched except for the two files this read writes.

Local checks made, none against a live system: a clone of the chain template database (dropped afterwards)
for RLS, column grants, constraints and indexes; the pure functions of `moyasar.ts` executed under Node with
type stripping. Deno is not installed, so the two handlers themselves were not executed. The claims below that
depend on handler control flow are from reading, and say so.

Not verifiable offline: whether `PAYMENT_ALLOW_TEST_CHECKOUT` is set in Production, Moyasar's behaviour for a
payment in flight when an invoice expires (the repository itself lists it as open question Q6,
`docs/PAYMENTS.md` section 11), and the platform wall-clock limit of an Edge Function.

## Findings

### F-EFP-08-S001 Webhook answers 200 and drops the only delivery for three states the owner can correct

- Severity: medium
- Aspect: Failure, Money, Truth of comments
- Where: `supabase/functions/payment-webhook/index.ts:52` (provider row disabled), `:112-114` (no webhook secret for the event's mode), `:191-193` (no secret key for the attempt's mode); header comment `:26-30`
- Effective: yes (pinned commit); no in the current tree
- What is wrong: Moyasar stops redelivering on any 2xx. Three states that a human can fix in minutes are answered `200 ignored` or `200 acknowledged`, so a captured payment's webhook is thrown away. The header comment justifies it with "the app's own call to payment-verify still confirms a genuine payment", which holds only if the customer's app returns and calls verify. A customer who completes 3-D Secure and closes the app, or whose device lost connectivity, depends on the webhook alone. The disabled-row case is realistic: invoices stay payable at Moyasar for their lifetime (default 30 minutes) after an administrator switches the provider off.
- Evidence: `payment-webhook/index.ts:52` `if (!cfg.enabled) return json({ status: 'ignored', reason: 'payment provider not configured' }, 200);`; `:112-114` `if (!m.webhookSecret) { return json({ status: 'ignored', reason: 'webhook secret for mode not configured' }, 200); }`; `:191-193` `if (!mAttempt.secretKey || !paymentId) { return json({ status: 'acknowledged', reason: 'cannot verify' }, 200); }`. In payment-verify the same states do not block verification: `payment-verify/index.ts:133-135` uses the configuration without testing `cfg.enabled`, and `resolveMoyasarConfig` returns `secretKey` even when `ok` is false (`_shared/moyasar.ts:218-270`), so the app path would confirm while the webhook path silently cannot. Current tree: `payment-webhook/index.ts:59,181,301` call `answerUnprocessable(...)`, which answers 503 and writes a log row (#526, audit finding F-X09-001 per its own comment).
- How to reproduce or confirm: read the three lines above in the pinned file and in the current file; with a fake database set `integration_settings.enabled = false` and post a signed `payment_paid` event, expecting 200 and no state change.
- Impact: a customer is charged by Moyasar and no order is created, with no automatic retry, when the webhook is the only path that arrives. Recovery needs the rule R17 watchdog row (only written for `finalize_failed` and `confirm_failed`, not for these three) or a manual re-verify. The "unknown payment" and "cannot verify" log rows are not read by any rule found.
- Confidence: confirmed (code reading); impact frequency depends on how often the provider row is switched off while invoices are open, which is unknown.
- Suggested fix: answer 503 for these states for an event that is provably ours (token matches), as the current tree does.
- Live step implied: redeploy `payment-webhook` (owner approval under CLAUDE.md section 5). Already done in source in the current tree.
- Fixed since the pinned commit: yes, `payment-webhook/index.ts:59` (provider_disabled), `:181` (webhook_secret_missing), `:301` (secret_key_missing) in the current tree. Whether it is deployed is unknown.

### F-EFP-08-S002 A transient failure of the confirming RPC is answered as a terminal failure and acknowledged

- Severity: medium
- Aspect: Failure, Money, Concurrency and idempotency
- Where: `_shared/moyasarVerify.ts:402-412` (`finalize_failed`) and `:486-492` (`confirm_failed`) as reached from `payment-webhook/index.ts:204-209` and `payment-verify/index.ts:366-383`, `:127-145`
- Effective: yes (pinned commit); no in the current tree
- What is wrong: any error from `finalize_checkout_session` or `confirm_order_payment`, including a statement timeout, a deadlock or a dropped connection, returns `{ outcome: 'failed', reason: 'finalize_failed' | 'confirm_failed' }`. The webhook retries only for `stamp_failed` and `readback_failed`, so this case is acknowledged with 200 and Moyasar stops. payment-verify maps the same result through `verifyAnswerStatus` to `failed`, which is in `SESSION_TERMINAL_STATUSES`, so the app clears its saved checkout. At that point the attempt already carries the payment id (stamped first), the money is captured and no order exists. The error code is never examined, so a deliberate refusal (SQLSTATE P0001, "amount does not match") and a transient fault look the same.
- Evidence: `moyasarVerify.ts:402-411` `if (error || !data) { ... error: 'finalize_failed', ... return { outcome: 'failed', paid: false, reason: 'finalize_failed' };`; `payment-webhook/index.ts:204-206` `if (result.reason === 'stamp_failed' || result.reason === 'readback_failed') { return json({ status: 'retry', ... }, 503);` and `:209` `return json({ status: result.paid ? 'paid' : 'acknowledged', outcome: result.outcome }, 200);`; `_shared/moyasar.ts:1137-1144` `verifyAnswerStatus` returns `failed` for `failed`, and `SESSION_TERMINAL_STATUSES = failed, cancelled, expired`. Mitigation present: rule R17 `PAYMENT_CONFIRMATION_FAILED` reads exactly these two log errors (`supabase/migrations/20261013120000_payment_refund_visibility.sql:278,789`), and the customer copy for this path is `payUnknown` ("contact support if an amount was deducted"). Current tree: `moyasarVerify.ts:440-441,522-523` return `finalize_unknown` / `confirm_unknown` (pending) for anything that is not a P0001 refusal, and `payment-webhook/index.ts:325` retries on `isRetryableConfirmReason`.
- How to reproduce or confirm: with the fake runtime, make `finalize_checkout_session` return a non-P0001 error once and post a signed `payment_paid` webhook; the pinned code answers 200 and the next payment-verify call answers `failed`.
- Impact: a customer is charged, told the payment could not be confirmed, and has no order, until staff act on the R17 alert. Frequency is low (needs a transient database fault inside one RPC) but the effect is money held without goods.
- Confidence: confirmed by reading; not executed (Deno unavailable).
- Suggested fix: classify by SQLSTATE and treat anything but a deliberate refusal as pending and retryable (done in the current tree).
- Live step implied: redeploy `payment-webhook`, `payment-verify`, `payment-initiate` and any other function importing `moyasarVerify.ts`.
- Fixed since the pinned commit: yes, `_shared/moyasarVerify.ts:440-441,522-523` and `payment-webhook/index.ts:325` (current tree).

### F-EFP-08-S003 A failed read of `payment_records` in the webhook is treated as "unknown payment" and acknowledged

- Severity: medium
- Aspect: Failure, Money
- Where: `supabase/functions/payment-webhook/index.ts:163-173` (both lookups), `:174-182` (the acknowledgement)
- Effective: yes
- What is wrong: both attempt lookups destructure only `data`, never `error`. The service-role client resolves with `{ error }` and does not throw (the repository says so in `_shared/supabaseClient.ts:21-24`). A transient read error therefore leaves `rec` null, the code logs "unknown payment" (that insert is also unchecked) and answers `200 acknowledged`, which tells Moyasar to stop. The same file returns 503 for the neighbouring failure (`:195-199`, retrieve failed), so the intent is clear and this path is the exception.
- Evidence: `:164-167` `const { data } = await admin.from('payment_records').select(select) ... .limit(1); rec = (Array.isArray(data) ? data[0] : null) ...`; `:170-172` `const { data } = await ... .maybeSingle(); rec = (data ?? null) ...`; `:174-181` `if (!rec) { ... error: 'unknown payment' ... return json({ status: 'acknowledged', reason: 'unknown payment' }, 200);`. Current tree: same pattern at `payment-webhook/index.ts:231-239` and `:279-281`. No test mentions it: a search of `supabase/functions` test files for `unknown payment` returns nothing, while the same kind of search for `invalid secret token` finds `paymentWiring.test.ts:578`, so the search itself works.
- How to reproduce or confirm: with the fake database make the `payment_records` select return `{ data: null, error: {...} }` and post a valid signed `payment_paid` webhook; expect 200 `unknown payment` instead of 503.
- Impact: the payment is captured; the webhook never comes back; recovery needs the customer's app to call payment-verify or staff to notice. The `open_unverified_24h` count in the operations snapshot counts such attempts but does not alert (`20261013120000_payment_refund_visibility.sql`, comment near line 1441).
- Confidence: confirmed (code reading); frequency unknown.
- Suggested fix: check `error` on both reads and answer 503 with a log row.
- Live step implied: redeploy `payment-webhook`.
- Fixed since the pinned commit: no. Still present at `payment-webhook/index.ts:231-239,279-281` in the current tree.

### F-EFP-08-S004 Every unauthenticated request with a wrong token writes a row to `integration_sync_logs`, which has no retention

- Severity: low
- Aspect: Inputs, Authorization, Data, Failure
- Where: `supabase/functions/payment-webhook/index.ts:115-121`; also `:36-41` (a configuration read per request before any authentication)
- Effective: yes
- What is wrong: `verify_jwt = false` (`supabase/config.toml:29-30`) and the token check happens after the body is read, the configuration is loaded and the mode is chosen from attacker-supplied `live`. A request with a bad token inserts a `failed` row. The sibling path for `webhook_verification` writes nothing on a mismatch (`:74-76`), so the two paths are inconsistent. The table has no purge: a search of all migrations for a delete from `integration_sync_logs` finds none, and the local clone's cron jobs list only `otp-retention-sweep` as a retention job.
- Evidence: `:115-120` `await admin.from('integration_sync_logs').insert({ provider: 'moyasar', ... status: 'failed', request: { event: evt.id.slice(0, 64), type: evt.type.slice(0, 40), body_bytes: rawBody.length }, error: 'secret token mismatch' })`. Measured on the clone: 1000 such rows occupy about 266 kB, so one million requests add roughly 266 MB. The table's CHECK constraints (`direction`, `status`) accept the row. Read access to those rows is `is_staff()` (admin or accountant at AAL2), so the console log fills with attacker noise.
- How to reproduce or confirm: post 1000 bodies with a wrong `secret_token` to a local instance and count rows with `error = 'secret token mismatch'`.
- Impact: unbounded storage growth and log noise that can bury real failures; no data exposure. Platform-level request limits may reduce it; unknown.
- Confidence: confirmed for the write path; the rate an attacker can sustain is unknown.
- Suggested fix: log a counter or a rate-limited sample, or write nothing on mismatch as the verification path does; add retention for the table.
- Live step implied: redeploy `payment-webhook`; a retention job would be a migration.
- Fixed since the pinned commit: no. `payment-webhook/index.ts:183-188` in the current tree.

### F-EFP-08-S005 A holder of the webhook token can force any open attempt to `failed`; the comments say a forged webhook "would still confirm nothing"

- Severity: low
- Aspect: Authorization, Truth of comments, Concurrency and idempotency
- Where: `supabase/functions/payment-webhook/index.ts:94-98` (comment), `:163-168` (the attempt is chosen by the body's `invoice_id`), `:194-201`; `_shared/moyasarVerify.ts:522-535`
- Effective: yes, requires the bearer token
- What is wrong: the attempt is found from the body's invoice id, while the payment fetched from Moyasar is the one named by the body's payment id. Nothing ties the two before `validateAndConfirmMoyasarPayment`. If the attacker pairs a victim's invoice id with the id of any payment that is `paid` (their own small genuine payment), the binding fails (`invoiceMatch` false) and the failure branch writes `status = 'failed'`, `failure_code = 'verification_mismatch'` on the victim's open attempt and a log row. The text "A forged webhook that guessed the token would still confirm nothing" is true of confirmation but not of writes.
- Evidence: `payment-webhook/index.ts:164-167` lookup by `provider_checkout_ref = invoiceId`; `:194` `retrieveMoyasarPayment(mAttempt.secretKey, paymentId)`; `moyasarVerify.ts:531-535` `await touch({ status: 'failed', failure_code: 'verification_mismatch', ... })` with `.neq('status', 'paid')`. Executed locally: `checkPaymentBinding({provider_checkout_ref:'inv_victim', ...}, {id:'pay_attacker', invoice_id:'inv_attacker', amount:2500, ...}, {liveMode:true})` returns `invoiceMatch:false, allMatch:false`.
- How to reproduce or confirm: with the fake runtime post a webhook with the right token, victim `invoice_id` and a settled payment on another invoice; the victim's attempt row becomes `failed`.
- Impact: a customer mid-checkout has the attempt closed, so `begin_session_attempt` may open a second invoice and the customer can pay both (recorded as a duplicate, refunded by hand). A later genuine payment on the first invoice still confirms, because the stamp updates `provider_ref` regardless of status and finalize selects by `provider_ref`. Needs the token, which Moyasar's dashboard, logs or a proxy could expose.
- Confidence: likely (read plus executed binding function; the handler was not executed).
- Suggested fix: require `retrieved.body.invoice_id` to equal the body's `invoice_id` before choosing the attempt, and do not write `failed` on a mismatch that came from an event rather than from the attempt's own invoice.
- Live step implied: redeploy `payment-webhook`.
- Fixed since the pinned commit: no. Same flow at `payment-webhook/index.ts:229-241,311-322` in the current tree.

### F-EFP-08-S006 In-flight and authorized payments are ignored when an invoice is judged closed; the abandon documentation says "nothing in flight"

- Severity: low
- Aspect: Correctness, Money, Truth of comments, Tests
- Where: `_shared/moyasar.ts:565-585` (`closedInvoiceOutcome`), `:602-618` (`abandonInvoiceVerdict`, `invoiceCancelConfirmed`); used at `payment-verify/index.ts:210-217` and, through `verifyMoyasarAttempt`, at `:133-134`, `:277`, `:347`, `:366`; documentation `docs/PAYMENTS.md` section on abandon ("must show it `canceled` with nothing in flight")
- Effective: yes, under conditions Moyasar has not documented
- What is wrong: `closedInvoiceOutcome` returns a terminal result for an `expired` or `canceled` invoice unless a payment is `paid` or `captured`. A payment that is `initiated` (3-D Secure under way) or `authorized` (funds reserved, in this repository's own words "the cardholder is not charged yet" but reserved) does not stop it. `invoiceCancelConfirmed` therefore returns true for a cancelled invoice carrying an `initiated` payment, although its comment says "closed with nothing settled or in flight" (`moyasar.ts:608-614`). So a payment started between the verdict read and the cancel is accepted as confirmed-closed, and the attempt is closed.
- Evidence: executed locally with Node type stripping: `closedInvoiceOutcome({status:'expired', payments:[{status:'initiated'}]})` returns `{"outcome":"expired",...}`; the same for `authorized`; `abandonInvoiceVerdict({status:'canceled', payments:[{status:'initiated'}]})` returns `closed` and `invoiceCancelConfirmed(...)` returns `true`. `moyasar.test.ts:433-437` pins the expired case on purpose ("closes it whatever unsettled attempts it carries"); no test covers `invoiceCancelConfirmed` with an `initiated` payment (`moyasar.test.ts:1019-1024` lists `canceled` with no payments, `failed`, `paid` only). The repository lists the underlying Moyasar behaviour as unresolved (`docs/PAYMENTS.md` section 11, Q6).
- How to reproduce or confirm: run the three calls above.
- Impact: if Moyasar lets a payment that was initiated before expiry or cancel complete afterwards, payment-verify answers `expired` or `cancelled` and the app drops its checkout; the customer may place a second order while the late payment finalizes the session (`finalize_checkout_session` accepts an `expired` session, local clone) and creates a paid order for the old cart. The window is narrow and the trade-off against a permanent lock-out is documented, so this is a documentation and test gap more than a defect.
- Confidence: suspected; Moyasar's behaviour would settle it.
- Suggested fix: make the comment and the document say what the code checks (no settled payment), or treat `authorized` and a fresh `initiated` payment as in progress in `invoiceCancelConfirmed`; add the missing test.
- Live step implied: none for a documentation fix; redeploy if behaviour changes.
- Fixed since the pinned commit: no. `closedInvoiceOutcome` and `abandonInvoiceVerdict` are identical in the current tree (`_shared/moyasar.ts:565`, `:615`).

### F-EFP-08-S007 A JSON body of `null` makes payment-verify throw before any validation

- Severity: low
- Aspect: Inputs, Failure
- Where: `supabase/functions/payment-verify/index.ts:40-43`
- Effective: yes
- What is wrong: `body = await req.json()` accepts the literal `null`; the next line reads `body.orderId` and throws a `TypeError`. The handler has no outer `try`, so the platform answers 500 without CORS headers, which a browser client sees as a network error rather than the intended 400.
- Evidence: `:40-42` `let body: Record<string, unknown>; try { body = await req.json(); } catch { return json({ error: 'Invalid JSON body' }, 400); } const orderId = String(body.orderId ?? body.order_id ?? '');`. Executed: `JSON null` followed by `body.orderId` throws `TypeError: Cannot read properties of null (reading 'orderId')`. Non-object values such as `5`, `"x"` and `[]` do not throw.
- How to reproduce or confirm: POST `null` with a valid user JWT.
- Impact: none beyond a 500 for a malformed request from an authenticated caller; no state is touched.
- Confidence: confirmed.
- Suggested fix: reject a body that is not a plain object.
- Live step implied: redeploy `payment-verify`.
- Fixed since the pinned commit: no. File identical in the current tree (`payment-verify/index.ts:40-43`).

### F-EFP-08-S008 Unauthenticated callers can read the provider's configuration state from the webhook's answers

- Severity: low
- Aspect: Data, Authorization
- Where: `supabase/functions/payment-webhook/index.ts:38`, `:41`, `:52`, `:112-114`, `:191-192`
- Effective: yes
- What is wrong: before any token check the function answers differently for: no payment row configured, the configured provider's name (`provider is 'tap'`), disabled, and whether a webhook secret exists for the mode the caller names with its own `live` flag. An outsider learns which provider is configured, whether payments are enabled and which of the two modes have webhook secrets, with no credential.
- Evidence: `:41` `return json({ status: 'ignored', reason: \`provider is '${providerName}'\` }, 200);`; `:112-114`the secret-for-mode answer is reached for any body, because the token is compared only afterwards at`:115`.
- How to reproduce or confirm: POST `{}` and `{"live":true}` and compare the answers.
- Impact: reconnaissance only. The timing-safe comparison (`_shared/moyasar.ts:159-166`) returns early on a length difference, so the token's length is also observable; the standard trade-off.
- Confidence: confirmed.
- Suggested fix: answer identically before the token is verified, and move detail into the log.
- Live step implied: redeploy `payment-webhook`.
- Fixed since the pinned commit: no. The current tree keeps these answers, and its new 503 answer `webhook_secret_missing` (`payment-webhook/index.ts:181`) is returned before any token check, so it adds one more detail an outsider can read (for a handled event type in the mode the gateway runs).

### F-EFP-08-S009 payment-verify makes sequential, unbudgeted Moyasar calls and has no per-caller limit

- Severity: low
- Aspect: Failure, Concurrency and idempotency
- Where: `supabase/functions/payment-verify/index.ts:138-144`, `:252-302` (up to five older invoices, one 12-second call each), `:174-240` (`abandonSession` runs the whole verify twice around a GET and a PUT); `_shared/moyasarVerify.ts:51` (`FETCH_TIMEOUT_MS = 12_000`)
- Effective: yes
- What is wrong: each call is awaited in turn with its own 12-second timeout and there is no overall deadline. During a Moyasar outage one verify can take about 72 seconds (one newest-attempt call plus five older ones) and an abandon about 170 seconds (two verifies plus one GET and one PUT; `payment_records_one_active_session_idx` limits open attempts to one per session, so the open loop is one iteration). An authenticated customer can repeat the calls without limit, each fanning out to Moyasar with the merchant's secret key.
- Evidence: the loop at `:271-294`; `OLDER_INVOICE_LIMIT = 5` at `:243`; no rate-limit code in either file (a case-insensitive search for `rate.limit`, `throttle`, `rateLimit` and `too many` finds nothing in them, while the same search finds `account-delete-request/index.ts`, `auth-send-sms-whatsapp/index.ts` and `_shared/moyasarRefund.ts`, so the search term works).
- How to reproduce or confirm: with a fake Moyasar that never answers, time one session verify.
- Impact: slow answers during an outage, a possible platform timeout in the middle of an abandon (the design says each step fails safe), and a way for one account to consume Moyasar's API allowance. The platform's wall-clock limit was not verifiable offline.
- Confidence: likely.
- Suggested fix: run the older-invoice calls in parallel with an overall deadline and add a per-user throttle.
- Live step implied: redeploy `payment-verify`.
- Fixed since the pinned commit: no. File identical in the current tree.

### F-EFP-08-S010 The legacy order-id flow of payment-verify has no caller

- Severity: info
- Aspect: Dead and duplicate code
- Where: `supabase/functions/payment-verify/index.ts:58-73`, `:335-355` (`verifyMoyasarOrder`)
- Effective: yes (reachable by any authenticated caller, used by none)
- What is wrong: the comment says "No shipped build calls it". The repository's only two calls are `apps/mobile/src/services/api.ts:491` and `:499`, both with `checkoutSessionId`. It remains an exposed path that must be kept correct (and is exercised by `paymentVerifyTerminal.test.ts:467`).
- Evidence: a search of `apps` for `payment-verify` finds those two invocations (the same search finds the session call, so the search works).
- How to reproduce or confirm: `grep -rn "payment-verify" apps`.
- Impact: attack surface and maintenance only.
- Confidence: confirmed for this repository; installed builds are unknown.
- Suggested fix: remove it once no installed build can call it.
- Live step implied: redeploy `payment-verify`.
- Fixed since the pinned commit: no.

## Checked and found sound

- Authorization of payment-verify: `verify_jwt = true` (`supabase/config.toml:93-94`); both the session and the order are read through the caller's own client first, and the policies on `checkout_sessions` and `orders` are "own customer or `is_staff()`" (local clone). `is_staff()` is admin or accountant at AAL2, so a customer verifies only their own, and no other role can. The service client reads `payment_records` only after that gate. All columns the handlers select or update exist on the clone.
- Amount, currency and ownership of payment: the confirmed amount is bound against the stored attempt in minor units, and the invoice id is bound against the stored invoice id (`checkPaymentBinding`); a body-supplied amount is never used. Paid status is always fetched from Moyasar; the webhook body only selects what to look up.
- Replays and ordering: because the payment is re-fetched and confirmation is idempotent on the stamp plus the two RPCs, a replayed or reordered event (including `payment_failed` after `payment_paid`, which `touch` cannot overwrite because of `.neq('status','paid')`) converges.
- TEST against live: the refusal of a non-live attempt is in `_shared/moyasarVerify.ts:341-353`; `PAYMENT_ALLOW_TEST_CHECKOUT` is read only in `paymentTestCheckout.ts` and only the exact string `true` enables it. Whether it is set in Production is unknown.
- POS (PLAN 5.4 "confirm it"): neither file contains a POS call, and neither imports Lazywait code. The statement is true only for direct POS calls: `moyasarVerify.ts:512-516` still triggers the sync worker through `paymentSync.ts`, which posts to the project's own `lazywait-sync` function with the stored trigger secret. It never sends the payment to the POS itself.
- SSRF: the Moyasar host is a constant and ids are passed through `encodeURIComponent` (`moyasarVerify.ts:86-104`).
- Logging: log lines carry only sliced ids and fixed event names; no token, card number or customer detail was found in either file.
- CORS: wildcard origin on both functions, with a bearer header and no cookies; the webhook has no use for it. No finding.
