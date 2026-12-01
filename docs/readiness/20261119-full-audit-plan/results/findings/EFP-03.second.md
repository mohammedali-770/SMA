# EFP-03 second read: findings

Package EFP-03, Edge Functions: payments (`supabase/functions/_shared/moyasar.ts`, 1186 lines; `supabase/functions/_shared/moyasarDuplicatePayment.test.ts`, 710 lines). Second, independent read. Lenses: PLAN 5.1 on every line and 5.4 (payments).

Independence: nothing under `results/` was opened except the two files this read writes. While diffing the current tree I saw an audit finding id quoted in product code comments (`moyasarVerify.ts`, `moyasar.ts`, `moyasarDuplicatePayment.test.ts` of the current tree). That text is product code, not a first-reader record, and S001 below was found and reproduced from the pinned code before that diff was made.

How it was checked: both files read from line 1 to the last line in full; every exported function of `moyasar.ts` executed under `node --experimental-strip-types` on a scratch copy (outside the repository) with probe inputs; the test file run under vitest on a scratch copy of `supabase/functions` (28 of 28 pass), then two mutants applied to a scratch copy of `moyasarVerify.ts` (both killed, see the test note below); every non-test caller of each export searched, after the search term was first proved on a known positive (`olderInvoiceVerdict` found in `payment-verify/index.ts`). Nothing was run against Production and no product file was changed. Current tree = `auditcur3` at 50a2241.

Lens 5.4 items confirmed clean in these two files: the amount sent to Moyasar is built by `toMinorUnits` from the server's order total (`buildInvoicePayload`, 345); `checkPaymentBinding` binds on `invoice_id`, amount in minor units, currency and (when the envelope has it) mode, not on metadata; paid status comes only from a server-to-server fetch (the webhook body is never evidence); `customerCheckoutUrl` refused every look-alike host, port, credential and backslash trick tried; a key filed under the wrong mode is refused (`keyMatchesMode`); the webhook token comparison is constant time over the content. Whether the payment functions call the POS was not part of these two files (they contain no POS code).

### F-EFP-03-S001 A transient database error after Moyasar captured the money is answered as a terminal failure, the webhook is acknowledged so it is never redelivered, and the older-invoice check lets the app drop the checkout

- Severity: high
- Aspect: 4 failure and retry (5.1), 5 concurrency and idempotency, money path, payments (5.4)
- Where: `supabase/functions/_shared/moyasar.ts:1177` (`olderInvoiceVerdict`, retryable set is only `stamp_failed` and `readback_failed`); `supabase/functions/_shared/moyasar.ts:1137-1141` (`verifyAnswerStatus` maps outcome `failed` to the terminal answer `failed`); the producing lines are in `supabase/functions/_shared/moyasarVerify.ts:402-411` (`finalize_failed`) and `:481-491` (`confirm_failed`), and the acknowledgement is `supabase/functions/payment-webhook/index.ts:204-210`; the test that pins the behaviour is `supabase/functions/_shared/moyasarDuplicatePayment.test.ts:593-595`
- Effective: yes in the pinned code (the code runs; online payment is switched off in Production, so no customer has met it)
- What is wrong: `validateAndConfirmMoyasarPayment` answers `{outcome:'failed', paid:false, reason:'finalize_failed'}` or `'confirm_failed'` for ANY error from `finalize_checkout_session` or `confirm_order_payment`, including a statement timeout, a deadlock or a dropped connection, after Moyasar has already reported the payment captured and bound to the invoice. `payment-webhook` retries (HTTP 503) only for `stamp_failed` and `readback_failed`, so for these two reasons it returns 200 `acknowledged` and Moyasar stops redelivering. `payment-verify` answers `failed`, which every shipped build treats as terminal, so the app drops its saved checkout. `olderInvoiceVerdict` has the same blind spot: its comment says "only OUR read failed ... never a reason to let the app drop the session", but it applies that only to the two read-back reasons, so an older invoice whose payment is captured but whose finalize failed returns `ignore`.
- Evidence: `moyasar.ts:1177`: `if (result.reason === 'stamp_failed' || result.reason === 'readback_failed') return 'pending';`. `moyasarVerify.ts:411`: `return { outcome: 'failed', paid: false, reason: 'finalize_failed' };` under `if (error || !data) {`. `payment-webhook/index.ts:204-205`: `if (result.reason === 'stamp_failed' || result.reason === 'readback_failed') { return json({ status: 'retry', ... }, 503);`, otherwise line 210 returns 200. The existing test asserts the defect as the expected result: `moyasarDuplicatePayment.test.ts:593-595`: `db.failNext('rpc.confirm_order_payment'); const first = await webhook(moyasar.pay(inv1, 'pay_ONE', 'paid')); expect(first.body).toEqual({ status: 'acknowledged', outcome: 'failed' });`. Executed probe on a scratch copy: `olderInvoiceVerdict({outcome:'failed',paid:false,reason:'finalize_failed'}, true)` returns `ignore`, and the same for `confirm_failed`. A scratch vitest case on the real handlers and fakes: a payment captured, `finalize_checkout_session` failing once with code 57014 gives webhook result `{status:200, body:{status:'acknowledged', outcome:'failed'}}`, and a payment-verify call that hits a second transient failure answers `failed` with 0 orders and the session still `pending_payment`.
- How to reproduce or confirm: copy `supabase/functions` and `vitest.config.ts` to a scratch directory, link `node_modules`, and add a case that calls `db.failNext('rpc.finalize_checkout_session', { message: 'canceling statement due to statement timeout', code: '57014' })` before `webhook(moyasar.pay(invoiceId, 'pay_1', 'paid'))`. Expect 200 acknowledged. For the older-invoice path call `olderInvoiceVerdict` with `reason: 'finalize_failed'`.
- Impact: when online payment is on, a customer who paid on the hosted page and hit one transient database fault at the confirm moment has been charged, has no order, and nothing redelivers the webhook. Recovery depends on the customer reopening the app and payment-verify succeeding on a later try, or on staff acting on the `finalize_failed` sync-log row (the watchdog reads it). In the session flow the app can also drop the checkout and place a cash order, the same double-order shape the 2026-11-12 review recorded. Not money lost permanently, but money taken without an order until a human acts.
- Confidence: confirmed on the in-memory fakes and the real handlers. Not settled: how often a transient fault occurs in a real Supabase project, and whether the real RPCs surface such faults with the codes the fake uses. A local Postgres run would not add to this, because the defect is in how the handler classifies any error.
- Suggested fix: classify only a deliberately raised refusal (SQLSTATE P0001) as terminal; answer every other error as pending, return 503 from the webhook so Moyasar redelivers, and extend the retryable set that `olderInvoiceVerdict` reads. Change the test at 593-595 to use a P0001 refusal for the terminal case and add a transient-error case.
- Live step implied: a deploy of the payment functions (`payment-webhook`, `payment-verify`), which is a section 5 action and is frozen under section 6 until the owner lifts it. No migration.
- Fixed since the pinned commit: yes. Current `supabase/functions/_shared/moyasar.ts:1034-1059` adds `isDeliberateRefusal`, `RETRYABLE_CONFIRM_REASONS` and `isRetryableConfirmReason`; `:1203` uses it in `olderInvoiceVerdict`; `moyasarVerify.ts:440-441` and `:522-523` return `pending` with `finalize_unknown` and `confirm_unknown` for a non-refusal; the test file was changed to a P0001 refusal and gained the transient cases. Whether the deployed functions carry it is not known (live state not read).

### F-EFP-03-S002 `closedInvoiceOutcome` ignores payments that are still in flight, so `abandonInvoiceVerdict` and `invoiceCancelConfirmed` return the opposite of what their comments promise

- Severity: medium
- Aspect: 1 correctness, 8 truth of comments, 5 concurrency, money path (5.4 payments)
- Where: `supabase/functions/_shared/moyasar.ts:565-577` (`closedInvoiceOutcome`), `:602-607` (`abandonInvoiceVerdict`), `:615-618` (`invoiceCancelConfirmed`); callers `supabase/functions/payment-verify/index.ts:210-217` and `supabase/functions/_shared/moyasarVerify.ts` (`verifyMoyasarAttempt`, the `closed` branch that marks the attempt failed)
- Effective: yes
- What is wrong: `closedInvoiceOutcome` returns null only when a payment on the invoice is `paid` or `captured`; an `initiated` payment (a 3-D Secure challenge under way) or an `authorized` one does not stop it. `abandonInvoiceVerdict` calls it first, so an invoice whose own status is `canceled` or `expired` returns `closed` even with such a payment, although its own doc (591-595) says any payment other than `failed` makes the verdict `in_progress` because "the customer may yet complete it". `invoiceCancelConfirmed` is documented as "closed with nothing settled or in flight ... because a payment could have started between the read that judged it cancellable and the cancel", but it returns true for a cancelled invoice that carries an `initiated` payment, which is exactly that race.
- Evidence: executed on a scratch copy: `canceled + initiated` gives `verdict=closed cancelConfirmed=true`; `canceled + authorized` the same; `canceled + failed` the same (correct); `canceled + paid` gives `in_progress`, false (correct). `expired + initiated` gives `closed` with `{outcome:'expired', failureCode:'invoice_expired'}`. The suite `moyasar.test.ts:1019-1024` covers `canceled` with no payment, `failed` and `paid` but never `initiated` or `authorized` on a closed invoice, so no test could fail on this.
- How to reproduce or confirm: run `invoiceCancelConfirmed({status:'canceled', payments:[{status:'initiated'}]})`; it returns true.
- Impact: in the cart-change path the attempt is recorded as `failed` / `invoice_canceled`, and in the verify path an attempt is closed as `expired` and the customer answered `expired`, while a 3-D Secure payment may still settle. The late payment is then recovered only through the late-confirmation and duplicate-recording design (a failed or expired attempt still confirms, the second payment becomes a duplicate for a manual refund), so the cost is a confusing "expired" screen and possibly a manual refund, not a lost payment. Whether Moyasar lets an invoice be cancelled or expire with a payment mid-challenge is not documented in the repository, so the real frequency is unknown.
- Confidence: confirmed that the functions behave as shown and contradict their comments; suspected on the real-world frequency (what would settle it: Moyasar sandbox behaviour for cancel and expiry with an `initiated` payment).
- Suggested fix: make `closedInvoiceOutcome` return null when any payment is `initiated` or `authorized` (or add that check to `abandonInvoiceVerdict` and `invoiceCancelConfirmed`), and add the two cases to the unit tests.
- Live step implied: a deploy of `payment-verify` (frozen under section 6). No migration.
- Fixed since the pinned commit: no. Current tree `supabase/functions/_shared/moyasar.ts:565`, `:602`, `:615` are unchanged (the only differences between the pinned and current file are the added block at 1034-1059 and the one-line change at 1203).

### F-EFP-03-S003 `paymentFailureMessage` is a dead export whose comment calls provider text "customer-safe"

- Severity: low
- Aspect: 9 dead and duplicate code, 8 truth of comments
- Where: `supabase/functions/_shared/moyasar.ts:853-864`
- Effective: yes (the function exists; nothing calls it)
- What is wrong: the function returns `source.message` from Moyasar's payment, trimmed and cut to 200 characters, and its doc calls the result "A short, customer-safe reason for a failed payment". It has no caller outside tests. The text is whatever the issuing bank or Moyasar returns, so it is not customer-safe by construction; only length is bounded.
- Evidence: `moyasar.ts:859`: `export function paymentFailureMessage(payment: unknown): string | null {`. Search `grep -rlw paymentFailureMessage supabase apps src` excluding `_shared/moyasar.ts` and test files returns nothing; the same search for a used export (`olderInvoiceVerdict`) returns `payment-verify/index.ts`, so the search works. Two test files reference it.
- How to reproduce or confirm: the search above.
- Impact: none today. A later caller that shows the string to a customer on the strength of the comment would put raw issuer text, possibly in another language or containing card details the issuer echoes, on screen.
- Confidence: confirmed.
- Suggested fix: delete it, or change the comment to say the text is raw provider text and must not be shown to customers unreviewed.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `supabase/functions/_shared/moyasar.ts:859` still defines it with no non-test caller.

### F-EFP-03-S004 `selectInvoicePayment` says it returns the most recent attempt but returns the first array element when `created_at` is absent

- Severity: low
- Aspect: 1 correctness, 8 truth of comments
- Where: `supabase/functions/_shared/moyasar.ts:993-996`
- Effective: yes
- What is wrong: the comment reads "Most recent by created_at, falling back to array order". The sort key is `String(b?.created_at ?? '')` compared with `localeCompare`; when no payment has `created_at`, every key is the empty string, the stable sort keeps array order, and `sorted[0]` is the FIRST element. If Moyasar lists payments oldest first, that is the oldest, not the most recent, so the reason shown for a failed invoice is the first decline rather than the last.
- Evidence: executed on a scratch copy: `selectInvoicePayment({payments:[{id:'a',status:'failed'},{id:'b',status:'failed'}]})` returns `{"id":"a",...}`. `moyasar.ts:994-996`: `const sorted = [...payments].sort((a, b) => String(b?.created_at ?? '').localeCompare(String(a?.created_at ?? ''))); return sorted[0] ?? null;`
- How to reproduce or confirm: the probe above.
- Impact: small. Real Moyasar payments carry `created_at`, so the path needs a payload without it; the result would only change which failure reason is recorded.
- Confidence: confirmed for the behaviour; real payload shape not checked against live data.
- Suggested fix: fall back to the last array element when no `created_at` is present, or correct the comment.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `supabase/functions/_shared/moyasar.ts:993-996` is unchanged.

### F-EFP-03-S005 `timingSafeEqual` returns early on a length difference

- Severity: info
- Aspect: 3 authorization (webhook token), 6 data
- Where: `supabase/functions/_shared/moyasar.ts:159-163`; used by `verifyWebhookSecretToken` (647-653) and `matchesAnyWebhookSecret` (738-744)
- Effective: yes
- What is wrong: `a.length !== b.length` returns false before any comparison, so the time taken reveals whether a guess has the right length. The comment says the function avoids "secret-token timing oracles". The content comparison itself is constant time over the common length.
- Evidence: `moyasar.ts:160`: `if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;`. Executed: `timingSafeEqual('ab','abc')` is false.
- How to reproduce or confirm: read the line; a timing measurement over a network is not meaningful at this scale.
- Impact: negligible. The leak is the token's length only, over a remote call with network jitter, and the webhook token is by its own comment (621-646) never the sole evidence of a payment, because every confirmation re-fetches from Moyasar.
- Confidence: confirmed as a property of the code; no exploitability claimed.
- Suggested fix: none needed; optionally hash both sides to a fixed length before comparing.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `supabase/functions/_shared/moyasar.ts:159` is unchanged.

**Test note (no finding).**

`moyasarDuplicatePayment.test.ts` runs against in-memory fakes (`__fixtures__/paymentFakes.ts`, `paymentRuntime.ts`, outside this package), so it proves the handlers' logic and the row-lock behaviour only as far as the fake models them; the real `confirm_order_payment` lock is exercised by `supabase/tests/moyasar_only_payments_test.sql`. The suite is strong where it was probed: removing the `.neq('status', 'paid')` guard in `recordDuplicatePayment` fails "a collision with a PAID row is never rewritten", and disabling the `isOrderAlreadyPaidByAnother` branch fails the two lock-path tests. Its one weak assumption is S001: `:593-595` makes a non-refusal error the expected terminal case.
