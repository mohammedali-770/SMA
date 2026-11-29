# DELTA-08 findings

Slice: 14 files changed between fe53628 and 6220ee3 (payment tests, POS paid flag, SMTP target guard, push tests, account-delete-process).

Method: every diff read in full; every changed hunk read with its context; the three small modified test files and all added files read whole. The ten test files of the slice were run in a scratch copy of the tip made with `git archive` (outside the repository, node_modules linked from the audit tree): 10 files, 437 tests, all passed. Five mutants were applied to that scratch copy only, to ask whether the new tests can fail (results in the findings and the file notes). Postgres was not needed: nothing in this slice is SQL.

### F-DELTA-08-001 The on-entry resume of an interrupted card checkout still reopens the old session without comparing its total, and a test pins that

- Severity: medium
- Aspect: money; inputs; failure (lens 5.1 items 1, 2, 4)
- Where: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:310-331` (the mount effect, line 329); pinned by `supabase/functions/_shared/paymentWiring.test.ts:1090`; the guarded sibling is `CheckoutScreen.tsx:853-863`; the recovery contract is `apps/mobile/src/features/checkout/pendingSession.ts:241-246`
- Effective: yes (card payment is live; the code is in the current tree)
- What is wrong: F-X02-001 (a reused idempotency key returned the earlier session and its older total) was fixed in two places. Place Order now reads the resumed session's total and refuses unless it equals the total on screen (`CheckoutScreen.tsx:858-863`), and recovery abandons an unpaid session when the saved card checkout key differs from the current one. Both guards sit only on the Place Order path. The screen-entry effect calls `recoverPendingSession` without `currentCheckoutKey` (the doc says "never on screen entry, where the screen's defaults are not a choice") and, on `resume`, calls `runOnlinePayment(rec.sessionId)` directly, with no `sessionTotal` read and no comparison. A checkout begun with other order details, with the same cart items, is therefore reopened automatically when the customer returns to the checkout screen, and its page charges the older stored total.
- Evidence: `CheckoutScreen.tsx:329` `else if (rec.kind === 'resume') { void runOnlinePayment(rec.sessionId); }`; the same call at `:853-863` is preceded by `const resumedTotal = await checkout.sessionTotal(rec.sessionId); if (!sessionTotalMatchesShown(resumedTotal, totals.total)) {`. `pendingSession.ts:241-246` "Passed only where the customer has chosen them (Place Order), never on screen entry". `paymentWiring.test.ts:1090` `expect(screen).toContain("else if (rec.kind === 'resume') { void runOnlinePayment(rec.sessionId); }");` asserts the unguarded line is present. `runOnlinePayment` (`CheckoutScreen.tsx:955-969`) saves the pending record and calls `payments.initiateSession(sessionId, ...)`, which invoices the stored session total; it compares nothing.
- How to reproduce or confirm: not run (React Native, no device). On a build with card payments on: begin a pickup card checkout, leave the payment page without paying, change the order to delivery with an address, open checkout again. Expected from the code: the pickup page opens by itself at the pickup total, before Place Order is touched. A device test settles it.
- Impact: a customer who changed order type, branch, address or coupon after an interrupted card checkout, with unchanged cart items, is shown a payment page for the earlier total. If they pay, the earlier order is created (for example pickup at the first branch) while they believe the later details apply. It needs an interrupted checkout and changed details, so it is not the common case. The Place Order path shows the customer a message instead.
- Confidence: likely. The code and the pinning test were read; the behaviour was not executed. The comment in `pendingSession.ts` shows the omission is deliberate, but the stated reason (defaults are not a choice) does not cover a session begun with details the customer had chosen.
- Suggested fix: apply the same total comparison, and the checkout-key comparison where a key is known, to the entry path, or open nothing on entry and let Place Order resume it. Change the test to pin the guarded behaviour.
- Live step implied: a mobile build (EAS), an owner action under section 5.

### F-DELTA-08-002 The SMTP address pattern's rule "no quote" is stated in the header and no test pins it

- Severity: low
- Aspect: tests (lens 10); truth of comments (lens 8)
- Where: `supabase/functions/_shared/smtpTarget.ts:105-107` (header) and `:121` (`SENDER_ADDRESS`); `supabase/functions/_shared/smtpTarget.test.ts:121-179`
- Effective: yes
- What is wrong: the header says the addresses "must look like one address: no whitespace, no angle brackets, no quote". The pattern `/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/` does exclude the double quote, but the new test table has cases for space, angle bracket, control characters and "not an address", and none for a quote. Removing `"` from the three character classes leaves the whole file passing.
- Evidence: in a scratch copy, `SENDER_ADDRESS` rewritten as `/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/`; `vitest run smtpTarget.test.ts` printed `Tests 159 passed (159)`. The same run with the control-character or angle-bracket rule removed fails, so the other rules are pinned. Known positive: the table row `from_email with a space` fails when the pattern drops `\s`.
- How to reproduce or confirm: apply the rewrite above in a scratch copy and run the file.
- Impact: small. A quote inside an address does not break a header line, so a regression would not be a header injection; it would only make the header comment untrue and let an address the guard meant to refuse through.
- Confidence: confirmed (mutant survived).
- Suggested fix: add `from_email` and `reply_to` rows containing a double quote, or drop "no quote" from the header.
- Live step implied: none.

### F-DELTA-08-003 The header of `pushStaleAudienceCopy.test.ts` says every POS-outcome message older than 30 minutes is closed; only `pos_confirmed` is

- Severity: info
- Aspect: truth of comments (lens 8)
- Where: `supabase/functions/_shared/pushStaleAudienceCopy.test.ts:10-11`; `supabase/functions/push-dispatch/index.ts:652-664`
- Effective: yes (comment only)
- What is wrong: the header reads "F-X08-002 a queued POS-outcome message older than 30 minutes is closed as superseded instead of sent when the master flag comes back". The handler closes by age only when `status === 'pos_confirmed'`; the three other POS messages are deliberately sent whatever their age, and the test at `:211-220` pins exactly that.
- Evidence: `push-dispatch/index.ts:652` `if (status === 'pos_confirmed' && Number.isFinite(queuedAt) && Date.now() - queuedAt > POS_SYNC_MAX_AGE_MS) {`; the production comment at `:92-101` says "ONLY `pos_confirmed` IS CLOSED BY AGE"; the test title `a %s message that waited out an outage is still sent`. A mutant that removes the `pos_confirmed` condition from the age guard (`false && ...`) fails three tests, so the tests themselves are right.
- How to reproduce or confirm: read the three locations.
- Impact: a reader of the header alone would believe an old "Order not confirmed" is suppressed.
- Confidence: confirmed.
- Suggested fix: say "a queued `pos_confirmed` message" in the header.
- Live step implied: none.

## Earlier findings touched

- F-EFP-05-001 (test-checkout switch admits every customer): fixed. `paymentTestCheckout.ts:51-60` requires the exact switch string and a listed UUID; callers take the owner from the row (`payment-initiate/index.ts:448-454`, `moyasarVerify.ts:290-299`); the list is consulted again at confirmation (`moyasarVerify.ts:367`); the POS payment line is labelled TEST for a test-mode record (`posPaidFlag.ts:158-161`). A mutant that skips the list check fails 8 tests.
- F-EFP-07-001 (two concurrent initiates orphan an invoice): fixed as far as this slice shows. `paymentInitiateSingleInvoice.test.ts:121-164, 220-302` holds the first invoice POST in transit and shows one stored invoice, the loser's invoice cancelled, a paid order from the shared page, and the webhook adopting a sibling invoice. The fix itself is in `payment-initiate/index.ts`, outside this slice, and was exercised only through these tests.
- F-X09-001 (webhook answers 200 where Moyasar will not retry): partly fixed. Provider disabled, no webhook secret and no secret key now answer 503 with one log row (`paymentWebhookDeferral.test.ts:64-193`; `payment-webhook/index.ts:59,181,301`); an unknown payment stays 200 by design. The first half of the finding, that no job reconciles captured payments against Moyasar, is not touched here.
- F-D2-001 (card-paid order sent to the POS as unpaid when the lookup fails): fixed. `posPaidFlag.ts:75-80` and `lazywait-sync/index.ts:293-318` defer the send and release the claim; the new tests at `posPaidFlag.test.ts:44-59` fail when the `payment_status` condition is dropped.
- F-X12-003 (push-dispatch admin gate removable with every test green): fixed. `pushAdminGateBehaviour.test.ts` calls the real handler as no-one, a customer and an AAL1 administrator for three actions; a mutant replacing the gate condition with `false` fails 12 tests.
- F-X08-002, F-X08-003, F-X08-004 (stale POS messages, broadcast to accounts being deleted, pickup "delivered" copy): fixed in `push-dispatch` and pinned by `pushStaleAudienceCopy.test.ts`; mutants on the age guard and on the audience filter are killed. F-X08-002's second half (the drain counted every 200) is pinned at `:399-417` against `lazywait-sync/index.ts:906-908`.
- F-EFN-03-012 and F-X10-003 (header injection through From name, `from_email`, `reply_to`): fixed. `smtpTarget.ts:123-128, 154`; `email-test-config/index.ts:93` now passes `target.replyTo`. Measured: the class `[\p{Cc}\p{Zl}\p{Zp}]` with the `u` flag matches exactly 67 code points over the whole range, as the header says. Related: F-EFN-01-S006 is fixed by the same change.
- F-X05-001 (staff account can delete itself): fixed in the processor half, `account-delete-process/index.ts:110-127`. The request-side refusal is in another file and was not read here.
- F-EFP-05-S007 (a Deno-side test pins the exact text of a mobile screen): not fixed. `paymentVerifyTerminal.test.ts:271-274` now also hard-codes the indentation of the resume block (`'await runOnlinePayment(rec.sessionId);\n        return;\n      }'`), so a reformat fails it.
- F-EFP-05-002 (the removed-call guard cannot see the client method): not touched; `paymentSyncDisclosure.test.ts:111-115` is unchanged.

## Not verified

- Live state: whether `PAYMENT_ALLOW_TEST_CHECKOUT` or `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` are set in Production, and which function versions are deployed. Nothing live was read.
- That the Lazywait POS accepts a payment name beginning `TEST - ` or the Arabic prefix; the Arabic prefix is engineering-drafted (as the code says) and has had no native read.
- `account-delete-process` behaviour was read, not executed; it has no behavioural test, only the text pins in `accountDeletionStaffWiring.test.ts` (outside this slice).
- denomailer 1.6.0 behaviour for header values with no CR or LF (for example a double quote in a display name): not read.
- F-DELTA-08-001 was not run on a device or simulator. The production code behind the payment, webhook and push tests (payment-initiate, payment-webhook, moyasarVerify, push-dispatch, lazywait-sync) was read only where a test or comment in this slice makes a claim about it; those files belong to other slices.
- Parts of the three large test files not changed by the delta (`paymentWiring.test.ts` outside the hunk contexts, `paymentVerifyTerminal.test.ts` outside 250-285, `smtpTarget.test.ts` lines 61-99 and 186-339) were not re-read.
