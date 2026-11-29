# EFP-02 second read: `supabase/functions/_shared/moyasar.test.ts`

Second, independent read. The package is one file, 1026 lines: the unit suite
for `_shared/moyasar.ts`. Read in full against PLAN.md 5.1 and 5.4 (payments).
The pinned tree is `fe53628`; the current tree is `50a2241` (`auditcur3`).

Method beyond reading: the suite was run on a scratch copy outside the
repository (130 of 130 pass; run with vitest from a copy under the scratchpad,
not in the audit worktree), then single-line mutations of `moyasar.ts` were
applied to the scratch copy and the suite re-run. 28 were attempted, 27
applied (one matched its search text twice and did not apply), 20 were killed
and 7 survived. One survivor (A1, removing `Number.isInteger` in `amountsMatch`)
is equivalent, because the expected value is already an integer. The other six
are the basis of S001, S002 and S005.

The test file is byte-identical in the current tree (`diff` empty). `moyasar.ts`
differs from the pinned file only from line 1034 on (new
`isDeliberateRefusal`, `RETRYABLE_CONFIRM_REASONS`, `isRetryableConfirmReason`)
and in `olderInvoiceVerdict`.

Independence note: while checking that the output directories existed, one
`ls` of `results/` printed its first entries (`INTERIM.md`, `coverage`). No
findings or coverage content was opened or seen.

### F-EFP-02-S001 The suite cannot detect a `timingSafeEqual` that accepts a prefix, and that function gates the webhook and the refund trigger

- Severity: medium
- Aspect: X12 Tests; X03 Payments and refunds; X01 Access control
- Where: `supabase/functions/_shared/moyasar.test.ts:92-99` (the only direct test), `:507-525` (`verifyWebhookSecretToken`); code under test `supabase/functions/_shared/moyasar.ts:159-164`; callers `supabase/functions/payment-refund/index.ts:68`, `supabase/functions/_shared/moyasar.ts:647-653` (reached from `payment-webhook/index.ts:74` and `:115`)
- Effective: yes (the code is correct today; the missing test is the defect)
- What is wrong: every unequal-length case in the suite puts the longer string first (`timingSafeEqual('abc', 'ab')`, line 96). The length guard `a.length !== b.length` is therefore never the only thing standing between a short input and acceptance. The comparison loop runs to `a.length` only, so without the guard `timingSafeEqual('ab', 'abc')` is `true`, and `timingSafeEqual('', secret)` is `true` because the loop body never runs. No test asserts the short-first direction, and the `verifyWebhookSecretToken` tests (lines 507-525) never pass a prefix of the configured secret either.
- Evidence: `moyasar.ts:160` reads `if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;` and `:161-163` loops `for (let i = 0; i < a.length; i++) diff |= ...`. Mutation M7 (delete the `a.length !== b.length` clause) on a scratch copy: `Tests 130 passed (130)`, identical to the unmutated run. Callers pass the request-supplied value as `a`: `payment-refund/index.ts:68` is `if (!timingSafeEqual(req.headers.get('x-refund-secret') ?? '', triggerSecret))`, so a missing header is the empty string, which the mutated function accepts. The refund function "moves money" (comment at `:64-65`).
- How to reproduce or confirm: copy `moyasar.ts`, `moyasar.test.ts`, `apps/mobile/src/i18n/strings.ts` and the two mobile files the test imports to a scratch directory, delete the length clause on line 160, and run vitest there; all 130 tests pass. Then evaluate `timingSafeEqual('', 'x')`: `true`.
- Impact: a future edit (a "simplification", a switch to a different compare) that drops or reorders the length guard would make an empty `x-refund-secret` header, or a one-character webhook token, authenticate, and CI would stay green. Nothing is wrong in production today. The payment-refund gate is the only caller whose request header is attacker-controlled and unauthenticated before this check.
- Confidence: confirmed (mutation run; the mutated function was not deployed anywhere)
- Suggested fix: direction only. Assert both argument orders and the empty-versus-non-empty case in `timingSafeEqual`, and add a prefix-of-the-secret case to `verifyWebhookSecretToken` and `matchesAnyWebhookSecret`.
- Live step implied: none
- Fixed since the pinned commit: no. The test file is identical at `50a2241` (`moyasar.test.ts:92-99`) and `moyasar.ts:159-164` and `payment-refund/index.ts:68` are unchanged.

### F-EFP-02-S002 `invoiceCancelConfirmed` treats a cancelled invoice with an in-flight payment as confirmed, and the test names a stronger property than it checks

- Severity: medium
- Aspect: X03 Payments and refunds; X12 Tests; truth of names
- Where: `supabase/functions/_shared/moyasar.test.ts:1018-1025` (title "with nothing in flight"); code `supabase/functions/_shared/moyasar.ts:565-577` (`closedInvoiceOutcome`), `:602-607`, `:615-618`; caller `supabase/functions/payment-verify/index.ts:217`
- Effective: yes
- What is wrong: the doc comment at `moyasar.ts:609-613` says the answer is re-read "because a payment could have started between the read that judged it cancellable and the cancel", and the test title says a cancel counts only "with nothing in flight". `closedInvoiceOutcome` returns non-null for a cancelled invoice whenever no payment is `paid` or `captured`, so a payment in `initiated` (a 3-D Secure challenge under way) or `authorized` does not stop `abandonInvoiceVerdict` returning `closed`, and `invoiceCancelConfirmed` returns `true`. The test's counter-example uses only a `paid` payment (line 1023); `initiated` and `authorized` on a cancelled invoice are untested. The same function treats `initiated`/`authorized` as blocking `cancellable` (test line 1000-1004), so the two verdicts disagree about the same payment depending on the invoice status.
- Evidence: scratch run of the pinned `moyasar.ts`: `invoiceCancelConfirmed({status:'canceled',payments:[{status:'initiated'}]})` is `true`; `payments:[{status:'authorized'}]` is `true`; `abandonInvoiceVerdict` of the first is `closed`. Mutation M19 (make `invoiceCancelConfirmed` return false when a payment is `initiated`) leaves `Tests 130 passed (130)`. `payment-verify/index.ts:217-224` then marks the attempt `failed` with `failure_code: 'invoice_canceled'` and lets the app drop the checkout.
- How to reproduce or confirm: as above on the scratch copy; the probe is three lines.
- Impact: customer changes the cart while a card payment is mid-challenge. If Moyasar lets that payment complete after the cancel (not documented either way in the repository's API reference; unknown), the money is taken, the attempt row says `failed` / `invoice_canceled`, and the app has dropped the session, so a later `payment_paid` event would meet a failed attempt. If Moyasar fails such a payment on cancel, nothing happens. The race window is the time between the read and the cancel call.
- Confidence: likely for the code behaviour (executed); suspected for the money impact, which depends on how Moyasar treats an initiated payment on a cancelled invoice. Reading the provider's cancel documentation or a TEST-mode trial would settle it, and neither was done (no network, payment freeze).
- Suggested fix: direction only. Decide whether an `initiated` or `authorized` payment on a cancelled invoice counts as in flight for `invoiceCancelConfirmed`; either way, add both cases to the test and rename the test to what it asserts.
- Live step implied: none for the test. A behaviour change in `payment-verify` would be a payment-code change under the section 6 freeze and a function deploy.
- Fixed since the pinned commit: no. `moyasar.ts:602-618` and `moyasar.test.ts:1018-1025` are unchanged at `50a2241`.

### F-EFP-02-S003 `olderInvoiceVerdict` test covers two of the four "our own step failed" reasons; the other two dropped a paid session

- Severity: medium
- Aspect: X12 Tests; X03 Payments and refunds; X09 Concurrency and reliability
- Where: `supabase/functions/_shared/moyasar.test.ts:968-978`; code `supabase/functions/_shared/moyasar.ts:1167-1180` (pinned), `supabase/functions/_shared/moyasarVerify.ts:411` and `:491` (pinned), `supabase/functions/payment-webhook/index.ts:204-206` (pinned)
- Effective: no in the current tree (see fixed-since); yes at the pinned commit
- What is wrong: the test is titled "a captured payment whose only failure was OUR read stays pending, even past the session" and loops over `['stamp_failed', 'readback_failed']`. At the pinned commit the verifier has two more reasons for the same situation: any error from the `finalize_checkout_session` RPC returned `{ outcome: 'failed', reason: 'finalize_failed' }` (`moyasarVerify.ts:411`) and any error from `confirm_order_payment` returned `confirm_failed` (`:491`), including a timeout, deadlock or dropped connection. `olderInvoiceVerdict` mapped both to `ignore` (outcome `failed`), and the webhook acknowledged them with 200 so Moyasar stopped redelivering (`payment-webhook/index.ts:204` retries only `stamp_failed` and `readback_failed`). The test named the property for the whole class and exercised two members.
- Evidence: scratch run of the pinned `moyasar.ts`: `olderInvoiceVerdict({outcome:'failed',paid:false,reason:'finalize_failed'}, true)` is `ignore`, same for `confirm_failed`. Current tree: `moyasarVerify.ts:440-441` returns `finalize_unknown` (pending) unless `isDeliberateRefusal(error)`, and `moyasarDuplicatePayment.test.ts:643-653` asserts all four retryable reasons.
- How to reproduce or confirm: run the probe above against the pinned `moyasar.ts`; read `payment-webhook/index.ts:204-209` in the pinned tree.
- Impact: at the pinned commit, a transient database fault after Moyasar captured the money was answered as a final failure and acknowledged; the customer is charged and the app may drop the saved checkout. The code defect belongs to the EFP-04 verifier; this finding records that the unit test that was meant to guard the class did not reach it.
- Confidence: confirmed (executed against the pinned file)
- Suggested fix: direction only. Done upstream: the fix and its tests are in the current tree.
- Live step implied: the code fix needs a deploy of `payment-webhook` and `payment-verify`; whether that deploy has happened is unknown from the repository.
- Fixed since the pinned commit: yes. `moyasar.ts:1203` (`isRetryableConfirmReason`), `moyasarVerify.ts:440-441` and `:522-523`, `payment-webhook/index.ts:325`; test `moyasarDuplicatePayment.test.ts:643-653`. The old test at `moyasar.test.ts:968-978` is unchanged and still covers only two reasons.

### F-EFP-02-S004 Two comments in the test file are false

- Severity: low
- Aspect: truth of comments and names; X12 Tests
- Where: `supabase/functions/_shared/moyasar.test.ts:25-31` and `:407-418`
- Effective: yes
- What is wrong: (a) the docblock says "45.55 * 100 is 4554.99 followed by more nines in IEEE-754, so a truncating implementation charges a halala less". In JavaScript `45.55 * 100` is `4555` exactly, and so is `8.15 * 100` (`815`), the other two-decimal example in the test (line 35). The same false example is in the comment of `moyasar.ts:72-76`. The cases that actually fail a naive implementation are the three-decimal `1.005` and `1.115`, which cannot occur in an order total (`orders.total` is `numeric(10,2)`, per `moyasar.ts:83`). A truncating implementation does fail real two-decimal totals such as `0.29`, `1.13`, `2.01`, none of which are in the test. (b) the large docblock at lines 407-418 describes message keys and `t()` falling back to the key name, but sits above `describe('closedInvoiceOutcome')`; it belongs to `describe('message keys the app can show')` at line 466.
- Evidence: `node -e "console.log(45.55*100, 8.15*100, 1.005*100, 0.29*100, 1.13*100)"` prints `4555 815 100.4999... 28.9999... 112.9999...` (each of the last three is just below the whole number, digits cut here). A scan of every two-decimal value from 0.01 to 200.00 found 1145 where `Math.trunc(v*100)` is wrong and none where `Math.round(v*100)` is wrong.
- How to reproduce or confirm: the command above.
- Impact: the suite still fails truncating and unrounded implementations, but only through unreachable three-decimal inputs; it does not show the defect on a value a customer can owe, and the stated reason is wrong. Misleading to a maintainer deciding whether the `toFixed(6)` step is needed (for two-decimal totals `Math.round` alone is sufficient, as measured).
- Confidence: confirmed
- Suggested fix: direction only. Replace the examples with real two-decimal values that truncation gets wrong, correct the comment in both files, move the docblock.
- Live step implied: none
- Fixed since the pinned commit: no (`moyasar.test.ts:25-31`, `:407-418` and `moyasar.ts:72-76` unchanged at `50a2241`).

### F-EFP-02-S005 Four weak assertions: mutations survive

- Severity: low
- Aspect: X12 Tests
- Where: `supabase/functions/_shared/moyasar.test.ts:101-116` (`keyMatchesMode`), `:331-347` (`invoiceExpiryForAttempt`), `:661-667` (`sanitizeMoyasarPayment`), `:517-524` (`verifyWebhookSecretToken`)
- Effective: yes
- What is wrong: single-line mutations of `moyasar.ts` that no test notices. (M21) `keyMatchesMode` using `includes(prefix)` instead of `startsWith(prefix)` (line 198): every key in the suite starts with its prefix, so a key with the prefix in the middle passes unnoticed. (M20) `invoiceExpiryForAttempt` treating an empty-string expiry as "not a date" instead of "no expiry" (line 434): only `null` is tested, `''` is not. (M25) `sanitizeMoyasarPayment` dropping the 200-character cap on `source.message` (line 801): the fixture message is 8 characters. (M8) `verifyWebhookSecretToken` without its `!expected` guard (line 649): the unconfigured-secret tests at lines 522-523 still pass because `timingSafeEqual` rejects the length mismatch and `!got` rejects the empty token, so the stated "empty secret is a universal key" protection is covered only by accident. The comment at lines 517-520 claims the test guards it.
- Evidence: each mutation applied alone to the scratch copy: `Tests 130 passed (130)`. Of the 27 mutations that applied, 20 were killed by at least one test.
- How to reproduce or confirm: apply the quoted edit to a scratch copy and run vitest there.
- Impact: low. None changes behaviour a customer sees today; each leaves a guard unguarded.
- Confidence: confirmed
- Suggested fix: direction only. Add one case per mutation.
- Live step implied: none
- Fixed since the pinned commit: no (test file identical at `50a2241`).
