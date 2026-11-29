# EFP-06 second read: findings

Package EFP-06 (payments, wiring tests and POS paid-flag helpers). Second, independent read of
`supabase/functions/_shared/paymentWiring.test.ts` (1-1062), `posPaidFlag.test.ts` (1-216),
`posPaidFlag.ts` (1-186) and `payment-admin-test-return/index.ts` (1-75), against the pinned tree
and against the current tree (`50a2241`).

Independence note: while searching for a leftover name I ran one `grep -l` across `docs/` that
listed the PATHS of some files under `results/notes/`. I did not open them and saw no finding
text. Nothing else under `results/` was read.

Method: every line read; `paymentWiring.test.ts` and `posPaidFlag.test.ts` run in a scratch copy
outside the repository (125 tests pass at the pinned commit) and mutation-tested there; the real
`posPaidFlag.ts` executed for odd inputs; the only caller (`lazywait-sync/index.ts`) read for
what it feeds the helpers.

Not verified: whether the Production secret `PAYMENT_ALLOW_TEST_CHECKOUT` is set, and which
`lazywait-sync` version is deployed (both are live state; no live reads were made).

### F-EFP-06-S001 A failed lookup of the captured payment sends a card-paid order to the POS as unpaid, once, with no retry

- Severity: high
- Aspect: Failure; Money and time; Correctness; Truth of comments
- Where: `supabase/functions/_shared/posPaidFlag.ts:43-46` and `:48-55` (`posIsPaidFlag`); caller `supabase/functions/lazywait-sync/index.ts:240-249`
- Effective: yes (source); the deployed version is unknown
- What is wrong: `posIsPaidFlag` answers `undefined` when `capturedPayment.lookupFailed` is true, and the file documents that as the safe direction ("shown unpaid, never shown paid"). For an order whose own row says `online` and `paid` the customer HAS been charged, so "shown unpaid" is the harmful direction. The worker does not treat a lookup error specially: it passes `lookupFailed: Boolean(capturedPaymentRead.error)` and goes on to create the ticket without `is_paid` and without the `order_payments` line. Create Order has no idempotency key, and the separate update-online-payment call that could have corrected the ticket was removed (`posPaidFlag.ts:76-78`), so nothing repairs it afterwards.
- Evidence: `posPaidFlag.ts:43-46` "Anything else -- a cash order, an unpaid order, a comped order with no captured payment, or a payment lookup that failed -- returns undefined ... The failure direction is "shown unpaid", never "shown paid"." `posPaidFlag.ts:53` `if (capturedPayment.lookupFailed || !(capturedPayment.rows > 0)) return undefined;`. `lazywait-sync/index.ts:247-250` `posIsPaidFlag(order ..., { rows: ..., lookupFailed: Boolean(capturedPaymentRead.error) })`. `grep -n capturedPaymentRead` on the pinned worker shows only lines 235, 242, 247-249 and 535-536: no other handling of `.error`. Executed: `posIsPaidFlag({payment_method:'online',payment_status:'paid'},{rows:0,lookupFailed:true})` returns `undefined`. The test at `posPaidFlag.test.ts:25-29` pins exactly this answer.
- How to reproduce or confirm: run the call above with `node --experimental-strip-types` on `posPaidFlag.ts`; read `lazywait-sync/index.ts:235-250` and `:526-538` to see that no branch inspects the error. To see a real trigger, make the `payment_records` select fail (for example a renamed column among `id, provider_ref, card_scheme, card_last_four, raw`) on the local harness: every paid card order would then be handed over unpaid.
- Impact: a customer charged online has an order on the branch screen and receipt that shows unpaid; staff may collect again at the counter or door. Triggers are a transient database or network error on that one read, or schema drift in the five selected columns (which would hit every paid card order, silently). The failure is visible only as a missing `order_payments` marker in the sync log.
- Confidence: likely (the code path is certain; I did not execute the worker). A local run with a forced select error would settle it.
- Suggested fix: when the order is online and paid and the lookup errored, do not send; release the claim and retry within the deadline (the current tree does this). Keep `lookupFailed -> undefined` only as a last guard.
- Live step implied: redeploy `lazywait-sync` (owner-approved section 5 action) if the deployed version predates the fix.
- Fixed since the pinned commit: yes. Current tree `posPaidFlag.ts:65-82` adds `posPaidLookupMustDefer`, and `lazywait-sync/index.ts:293` defers before sending. Effective in the current tree: no.

### F-EFP-06-S002 A TEST-mode payment becomes a normal "paid" ticket with an approved card line at the POS

- Severity: medium
- Aspect: Correctness; Money and time; Truth of comments
- Where: `supabase/functions/_shared/posPaidFlag.ts:29-55` (`posIsPaidFlag`) and `:111-143` (`posOrderPayments`); the select at `lazywait-sync/index.ts:242`
- Effective: yes (source); only reachable while `PAYMENT_ALLOW_TEST_CHECKOUT` is `true`, whose Production state is unknown
- What is wrong: the file says a ticket is created paid "only when the payment is certain", defined as a paid order plus a `payment_records` row with status `paid`. A row written for a Moyasar TEST card satisfies both, because `validateAndConfirmMoyasarPayment` confirms a test attempt when the testing switch is on (`moyasarVerify.ts:341-342`). No money moved, yet the worker never reads `payment_records.mode` (the select is `id, provider_ref, card_scheme, card_last_four, raw`) and `posOrderPayments` builds `status: 'approved'`, `Card_Type: 'VISA'`, a masked number and an approval number from the test record. The branch cannot tell it from a real card payment.
- Evidence: `posPaidFlag.ts:35-39` "Certain means BOTH: ... payment_records row for it has status 'paid'". `moyasarVerify.ts:341-342` `if (attempt.mode !== 'live') { if (!(attempt.mode === 'test' && allowTestModeCheckout())) {` (refuses only when the switch is off). `lazywait-sync/index.ts:242` selects no `mode`. Executed: `posOrderPayments(true, 10, {provider_ref:'pay_test', card_scheme:'visa', card_last_four:'4242', mode:'test'})` returns the same line as for a live record (`names` VISA, `status` approved). `paymentTestCheckout.ts` says the switch "MUST be unset before card payments go live".
- How to reproduce or confirm: the call above; then read `paymentTestCheckout.ts` and `moyasarVerify.ts:341-356`. Settling Production exposure needs a live read of the function secret list, which this audit does not do.
- Impact: while the switch is on, an order paid with a published test card reaches the kitchen and prints as paid with a real-looking card payment. If the switch were left on after go-live, the POS would show nothing that tells the cashier the money never arrived.
- Confidence: confirmed for the code behaviour; the exposure depends on the switch (unknown).
- Suggested fix: carry `mode` into the helpers and label or withhold the paid flag for a test payment; keep the label in both languages.
- Live step implied: redeploy `lazywait-sync`; unsetting the switch before go-live is an owner action.
- Fixed since the pinned commit: partly. Current `posPaidFlag.ts:129-138` and `:158-163` prefix the payment name with `TEST - ` for `mode === 'test'`, and `lazywait-sync/index.ts:277` now selects `mode`. `is_paid` is still sent true for such an order (`posIsPaidFlag` unchanged), so only the label distinguishes it.

### F-EFP-06-S003 "Leaves no second way to a confirmation" checks three handlers and one module, not the tree

- Severity: medium
- Aspect: Tests; Money and time
- Where: `supabase/functions/_shared/paymentWiring.test.ts:440-446`
- Effective: yes
- What is wrong: the case is named "leaves no second way to a confirmation" and sits under "a TEST-mode attempt never confirms an order", whose whole premise is that `validateAndConfirmMoyasarPayment` is "the one function every confirmation passes through". It counts the two RPC calls only inside `moyasarVerify.ts` and greps only `payment-verify`, `payment-webhook` and `payment-test-config`. A call to `confirm_order_payment` or `finalize_checkout_session` anywhere else (`payment-refund`, `payment-initiate`, `payment-return`, `order-intake`, any new `_shared` file) bypasses the test-mode refusal and the amount binding and is not detected. The neighbouring Moyasar-fetch test already shows the right pattern: it walks every file with `functionSources()` and compares an exact list.
- Evidence: `paymentWiring.test.ts:441-445` `expect(count(verify, "admin.rpc('finalize_checkout_session'")).toBe(1); ... for (const fn of ['payment-verify', 'payment-webhook', 'payment-test-config']) { expect(code(fn), fn).not.toMatch(/confirm_order_payment|finalize_checkout_session/);`. Mutation in a scratch copy: appending `async function rogue(admin: any){ await admin.rpc('confirm_order_payment', {}); }` to `payment-refund/index.ts` left all 90 tests passing; adding `_shared/rogue.ts` with an `admin.rpc('finalize_checkout_session', {})` call also passed. A control (reading `req.url` in the admin return page) failed its case, so the harness can fail.
- How to reproduce or confirm: copy `supabase/` and the two mobile files the suite reads to a scratch folder, apply either mutation, run `vitest run supabase/functions/_shared/paymentWiring.test.ts`.
- Impact: the structural guard that is supposed to make a second confirmation path a deliberate edit does not cover most of the tree. Both RPCs are service-role only, so a new caller needs service-role code, but that is the code this test exists to watch.
- Confidence: confirmed
- Suggested fix: scan `functionSources()` for both RPC names and compare against an exact allowed list, as the Moyasar-endpoint test does.
- Live step implied: none
- Fixed since the pinned commit: no. Same lines in the current tree (`paymentWiring.test.ts:469-475`).

### F-EFP-06-S004 The minimum-amount test pins a superseded copy of `begin_payment_attempt`

- Severity: low
- Aspect: Tests; Truth of comments
- Where: `supabase/functions/_shared/paymentWiring.test.ts:762-776`
- Effective: yes
- What is wrong: the case "the database refuses below MOYASAR_MIN_INVOICE_MINOR_UNITS, in both attempt RPCs" reads `20261003..._moyasar_only_payments.sql`. `begin_payment_attempt` is redefined later by `20261012..._cancelled_orders_guard.sql` (the file the test comment at `:221-225` itself cites), so the effective order-flow RPC is the later one. Dropping the minimum from the later definition leaves the test green. (`begin_session_attempt` is not redefined later, so that half is right.)
- Evidence: `paymentWiring.test.ts:763-764` reads only the `20261003..._moyasar_only_payments.sql` migration. `grep -n "create or replace function" 20261012..._cancelled_orders_guard.sql` lists `public.begin_payment_attempt` at line 506 and the minimum check at line 547. Mutation: deleting that line 547 in a scratch copy, all 90 tests still passed.
- How to reproduce or confirm: the mutation above.
- Impact: a regression of the 1.00 SAR guard in the live definition would reach Moyasar as an invoice it refuses, and the app would show a generic failure.
- Confidence: confirmed
- Suggested fix: resolve the last migration that defines each function (or assert in the SQL chain suite) instead of naming one file.
- Live step implied: none
- Fixed since the pinned commit: no (current tree `paymentWiring.test.ts:793` still names the 20261003 file; the 20261012 definition exists there too).

### F-EFP-06-S005 The "verification code stays out of every log line" check reads one line at a time

- Severity: low
- Aspect: Tests; Data
- Where: `supabase/functions/_shared/paymentWiring.test.ts:584-589`
- Effective: yes
- What is wrong: the case keeps only lines matching `/console\.|return json\(/` and rejects `evt.data`, `verification_code` or a bare `evt` on those lines. A logging call split over several lines puts the argument on a line that does not contain `console.`, so it is never inspected.
- Evidence: `paymentWiring.test.ts:586-588` `const said = v.split('\n').filter((line) => /console\.|return json\(/.test(line)); ... for (const line of said) expect(line).not.toMatch(...)`. Mutation: inserting `console.log(JSON.stringify({\n    leaked: evt.data,\n  }));` into `recordWebhookVerification` passed; the single-line form `console.log(JSON.stringify({ leaked: evt.data }));` failed the case.
- How to reproduce or confirm: the two mutations above.
- Impact: the webhook verification code, which the function deliberately stores in `integration_sync_logs` but promises to keep out of logs and responses, could be logged by a multi-line call without any test failing.
- Confidence: confirmed
- Suggested fix: parse call expressions (or match the balanced parentheses after `console.`) instead of lines.
- Live step implied: none
- Fixed since the pinned commit: no (`paymentWiring.test.ts:613-618` in the current tree).

### F-EFP-06-S006 A card scheme named like an object property returns an empty or "undefined" payment name

- Severity: low
- Aspect: Inputs; Correctness
- Where: `supabase/functions/_shared/posPaidFlag.ts:89-102` (`BRAND_NAMES`, `posPaymentNames`)
- Effective: yes
- What is wrong: `BRAND_NAMES` is a plain object literal and the lookup is `BRAND_NAMES[scheme.trim().toLowerCase()]`. The values `constructor` and `__proto__` resolve to inherited properties, which are truthy, so the generic fallback is skipped. The result is `{}` for a card (names without `en` or `ar`) and `APPLE PAY - undefined` / `Apple Pay - undefined` for Apple Pay.
- Evidence: executed against the real module: `posPaymentNames('constructor','creditcard')` returns `{}`; `posPaymentNames('constructor','applepay')` returns `{"en":"APPLE PAY - undefined","ar":"Apple Pay - undefined"}`; `posOrderPayments(true, 10, {provider_ref:'p', card_scheme:'constructor'})` carries `"names":{}`. `posPaidFlag.test.ts:171-179` tries unknown brands but not these keys.
- How to reproduce or confirm: run the calls above with `node --experimental-strip-types`.
- Impact: low in practice. The value is `source.company` of a payment Moyasar returned to our own server-side fetch (`moyasarVerify.ts:356`), not user input. If it ever occurred, Lazywait would get an entry without a usable name, the 400 retry would drop the whole payment line, and the order would still reach the kitchen.
- Confidence: confirmed
- Suggested fix: use `Object.hasOwn`, a `Map`, or `Object.create(null)` for the table.
- Live step implied: none
- Fixed since the pinned commit: no (current `posPaidFlag.ts:114` and `:123` unchanged).

### F-EFP-06-S007 The `posOrderPayments` documentation block is detached from its function

- Severity: low
- Aspect: Truth of comments; Dead and duplicate code
- Where: `supabase/functions/_shared/posPaidFlag.ts:57-88` (two adjacent doc blocks), function at `:111`
- Effective: yes
- What is wrong: the long block that begins "The payment line attached to a ticket created paid" (`:57-79`) is followed directly by a second block about the payment-type label (`:80-88`), then `const BRAND_NAMES`. The first block therefore documents nothing: `posOrderPayments`, the function it describes, has no doc comment, and editor tooling attaches the second block (or neither) to the wrong symbol. `posPaymentNames` has no doc either.
- Evidence: `posPaidFlag.ts:79` ` */` followed on `:80` by `/**` and on `:89` by `const BRAND_NAMES`; `:111` `export function posOrderPayments(` has nothing above it but a blank line and a helper.
- How to reproduce or confirm: open the file at lines 55-112.
- Impact: documentation only. The block records the measured POS behaviour and the "shape is not documented" warning, which is exactly what a maintainer of the function needs to see.
- Confidence: confirmed
- Suggested fix: move the first block above `posOrderPayments` and give `posPaymentNames` its own comment.
- Live step implied: none
- Fixed since the pinned commit: no (current `posPaidFlag.ts:82-113` has the same two adjacent blocks).

### F-EFP-06-S008 The POS-warning masking is narrower than its description, and shared references are reported as cycles

- Severity: info
- Aspect: Data; Inputs; Correctness; Tests
- Where: `supabase/functions/_shared/posPaidFlag.ts:145-186` (`posWarnings`)
- Effective: yes
- What is wrong: three small gaps against the stated contract ("any run of 12+ digits in a string ... is masked"). (a) The pattern `\d{12,}` matches contiguous ASCII digits only, so a card number written with spaces or dashes, or in Arabic-Indic digits, is stored unmasked; keys are cut to 60 characters but never masked. (b) The `WeakSet` records every visited object and never removes it, so an object referenced twice without any cycle is reported as `[cycle]`. (c) The depth cap (4), array cap (20) and key cap (30) are not exercised by any test: raising them in a scratch copy left all 35 cases green.
- Evidence: executed: `posWarnings([{ n: '<16 digits in four groups of four>', <a key made of 16 digits>: 1 }])` returns both unchanged; `posWarnings([{a: shared, b: shared}])` returns `{"a":{"x":1},"b":"[cycle]"}`. Mutation of `depth > 4`, `slice(0, 20)`, `slice(0, 30)` and `k.slice(0, 60)` all survived.
- How to reproduce or confirm: the calls above, and the mutations.
- Impact: negligible today. Warnings come from the POS about its own totals and codes, not from customers; the worker's comment says they carry no customer data.
- Confidence: confirmed
- Suggested fix: mask digit runs after removing spaces and dashes and after mapping Arabic-Indic digits; remove an object from `seen` on the way out; add one case per cap.
- Live step implied: none
- Fixed since the pinned commit: no (current `posPaidFlag.ts:203-213` unchanged).

### F-EFP-06-S009 The admin sandbox return page says the test is "complete" for any return, and depends on a platform content-type quirk

- Severity: info
- Aspect: Truth of comments and names; Failure
- Where: `supabase/functions/payment-admin-test-return/index.ts:46-49`, `:62-74`; `supabase/functions/payment-test-config/index.ts:243-244`
- Effective: yes
- What is wrong: `payment-test-config` sends the same URL as `successUrl` and `backUrl`, so an admin who presses Back or abandons the hosted page also lands on a page headed "Test checkout complete" and "sandbox test complete". It does tell the admin to check the result on the dashboard, and it marks nothing, so it cannot cause a wrong state. Separately, the page is only readable because `text/HTML` (cased) avoids the platform's rewrite of `text/html` to `text/plain`; that is undocumented platform behaviour, the same one `payment-return` relies on to redirect customers back into the app.
- Evidence: `index.ts:46-47` `<div class="tag">SANDBOX &middot; TEST</div> <h1>Test checkout complete</h1>`; `index.ts:71` `'Content-Type': 'text/HTML; charset=utf-8',`; `payment-test-config/index.ts:243-244` both URLs are `.../payment-admin-test-return`. Checked clean: no request data is read, no client or `fetch` is used, `config.toml:117-118` registers `verify_jwt = false`, the old `tap-admin-test-return` directory is gone, and the file is identical in the current tree. `paymentWiring.test.ts:742-746` pins the cased type.
- How to reproduce or confirm: read the three locations; a behaviour change on the platform side cannot be tested locally and is unknown.
- Impact: a mildly misleading word on an admin-only page; a platform change would make this page, and `payment-return`, show raw source instead of redirecting.
- Confidence: confirmed (wording); suspected (platform dependence, no way to test locally)
- Suggested fix: neutral wording such as "Returned from the sandbox checkout"; keep a live check of the content type in the release checklist.
- Live step implied: none for the wording. The old `tap-admin-test-return` function may still be deployed in Production (unknown; no live read), and removing it is an owner-approved section 5 action.
- Fixed since the pinned commit: no change (file identical in `50a2241`).
