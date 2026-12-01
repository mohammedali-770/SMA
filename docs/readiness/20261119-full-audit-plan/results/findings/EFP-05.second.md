# EFP-05 second read: Edge Functions, payments (shared helpers and payment tests)

Second, independent reader. Lenses: PLAN section 5.1 on every line, and 5.4
(payments).

## Scope, method and independence

- Pinned tree: the auditplan working copy. Current tree: the auditcur3 copy at
  default-branch tip 50a2241. All nine files were read from line 1 to the last
  line; the ranges are in `results/coverage/EFP-05.second.tsv`.
- **Independence.** I opened nothing under `results/` except my own two files.
  One disclosure: while diffing the pinned files against the current tree I
  saw code comments in `paymentTestCheckout.ts` and its test (current tree)
  that cite an earlier finding id about the TEST switch admitting every
  customer. That came from the source tree, not from `results/`. I then
  re-derived finding S001 from the pinned code and a local probe (below) rather
  than from the comment.
- **Executed, locally only.** I copied `supabase/`, `apps/mobile/src`, and the
  two documents the disclosure test reads into a scratch directory outside the
  repository, with its own Vitest config and cache directory, and ran every
  `payment*.test.ts` suite (the seven test files of this package plus two
  neighbours): 9 files, 185 tests, all pass on the pinned tree. In that copy I
  ran eleven experiments (mutations and probes). They are cited in the findings
  as "experiment E1" to "E9". Nothing under the working copy was changed.
- **Not verified.** Whether the secret `PAYMENT_ALLOW_TEST_CHECKOUT` is set in
  Production, and what the gateway mode is today (live state is out of bounds).
  Whether `lazywaitOrderPayments.test.ts` (another package) also pins the POS
  payment line fields.

## Edge Function matrix: what these files contribute (PLAN 5.4)

None of the nine files is a handler. The two production files are
`paymentSync.ts` and `paymentTestCheckout.ts`; the rest are tests.

| Item                   | `triggerLazywaitSyncOnce` (`paymentSync.ts:57-72`)                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Outbound host          | `${SUPABASE_URL}/functions/v1/lazywait-sync` with a region query string (`functionRegion.ts:20-22`). The base is an environment value; no caller input. |
| SSRF                   | None: no part of the URL comes from a request or a database row.                                                                                        |
| Secrets read           | `sync_trigger_secret` from the `lazywait` integration row, and the publishable key (`apiKeys.ts:96-98`). Sent as `x-sync-secret` and `apikey`.          |
| Timeout, retry         | 11 s, no retry; the once-a-minute worker is the backstop (stated in the file).                                                                          |
| Logged                 | Nothing at all, on success or failure (see S002).                                                                                                       |
| Error body to a caller | None: it never throws and returns nothing.                                                                                                              |

**Confirmed: the payment functions do not call the POS.** The only outbound
request any payment code makes to anything other than Moyasar is the kick above,
to the project's own `lazywait-sync`. Evidence: `grep` for imports of the POS
client wrappers (`lazywait.ts`, `rest.ts`, `lazywaitApi.ts`) in
`payment-*/index.ts`, `moyasar*.ts`, `paymentSync.ts`, `paymentTestCheckout.ts`
and `posPaidFlag.ts` returned nothing; the same search over all functions found
its known positives (`lazywait-sync`, `lazywait-webhook`, `order-intake`,
`lazywait-catalog`, `whatsapp.ts`, `lazywaitApi.ts`). The only `fetch(` calls in
the payment code are `moyasarHttp.ts:170`, `moyasarHttp.ts:179` and
`paymentSync.ts:64`. A mutation that re-adds a POS call inside the confirmation
fails six existing tests (experiment E4), and a variant that hides the URL by
joining string parts still fails five (E5), so the tests do guard it.

## Files with no finding

`paymentInitiateGuards.test.ts`, `paymentRefundQueue.test.ts` and
`paymentVerifyTerminal.test.ts` (apart from S007) are clean. Checks made:

- The expiry fixtures reach the branches their titles name: with
  `INVOICE_EXPIRY_MARGIN_MS` 60 000 and `MIN_INVOICE_LIFETIME_MS` 120 000
  (`moyasar.ts:399`, `:406`), an attempt with five minutes left yields an
  invoice ending four minutes out, and one with 90 seconds left yields none.
  The minimum test boundary (0.99 refused, 1.00 accepted) matches
  `MOYASAR_MIN_INVOICE_MINOR_UNITS = 100` (`moyasar.ts:124`).
- The refund-queue fake `claim_order_refund` was compared with the real function
  in the 2026-10-13 refund-visibility migration: same order
  (`updated_at, created_at, id`), same `pending` re-check, same exclusion of
  claimed ids, same `attempt_count` increment and `refund_state` move. The fake
  clock (`paymentFakes.ts:241-244`) is strictly increasing, so the "in turn"
  ordering test cannot flake on equal timestamps.
- `shippedDecidePendingAction` is described as frozen verbatim from an earlier
  commit. I read `git show 8df5408:apps/mobile/src/features/checkout/pendingSession.ts`
  and the logic matches line for line.
- Mutation experiments the suite caught: exact-string switch loosened (E6, four
  tests fail); the "configured mode must be TEST" narrowing removed from
  `testAttemptAllowed` (E7, two fail); confirmation exception widened (E8, six
  or more fail).

### F-EFP-05-S001 The TEST-checkout switch is global: with it on, any signed-in customer can pay a real order with public test cards

- Severity: high
- Aspect: authorization (5.1 lens 3), money (lens 7), tests (lens 10)
- Where: `supabase/functions/_shared/paymentTestCheckout.ts:23-29` (`allowTestModeCheckout()` takes no argument); callers `supabase/functions/payment-initiate/index.ts:378-380`, `:441`, `:456`, `:521`, `:536` and `supabase/functions/_shared/moyasarVerify.ts:341-353`; tests `supabase/functions/_shared/paymentTestCheckout.test.ts:66-74`, `:95-106`
- Effective: yes. This is the code that runs at the pinned commit. Whether the secret is set in Production today is unknown (not read).
- What is wrong: the exception to the two TEST-mode refusals depends only on the environment secret `PAYMENT_ALLOW_TEST_CHECKOUT` being the string `true`. It does not ask who the customer is. While it is on and the gateway is in TEST mode, `payment-initiate` opens a TEST invoice for any signed-in customer's checkout, and `validateAndConfirmMoyasarPayment` then confirms it as a paid order, which `lazywait-sync` sends to the branch POS. The file's own comment at `moyasarVerify.ts:329-335` names exactly this danger as the reason for the refusal ("a published test card would mark a real order paid and send it to the kitchen"). The tests pin the exact-string rule and the refusals, and none of them varies the customer, so the gap is unguarded.
- Evidence: `paymentTestCheckout.ts:23-25`: `export function allowTestModeCheckout(): boolean { try { return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true';`. `payment-initiate/index.ts:441`: `if (m.mode !== 'live' && !allowTestModeCheckout()) return refuseTestModeCheckout('order', 'configured');`. `moyasarVerify.ts:342`: `if (!(attempt.mode === 'test' && allowTestModeCheckout())) {`. Experiment E10 (scratch copy): gateway in TEST, switch `true`, a session owned by a customer id other than the fixtures' default, then the sandbox payment and Moyasar's webhook: `init=200 webhook={"status":"paid","outcome":"paid"} orders=1 pay=paid`, the order carrying that customer's id. `docs/PAYMENTS.md:439-442` confirms the consequence: "A test order is a real order. It is created paid, goes to the branch POS like any card order (a real kitchen ticket), earns loyalty points on delivery".
- How to reproduce or confirm: copy `supabase/`, `apps/mobile/src` and the two documents to a scratch directory with its own Vitest `cacheDir`; add a test that sets `setEnv('PAYMENT_ALLOW_TEST_CHECKOUT','true')`, `db.paymentRow({ ...LIVE_PUBLIC, mode: 'test' }, SECRETS)`, creates `db.session({ total: 64, customer_id: <any other id> })`, calls `payment-initiate`, pays the invoice with `moyasar.pay(..., 'paid')` and posts the webhook with `live: false`. Local only.
- Impact: while the owner's testing switch is on (planned in `OWNER_ACTIONS.md` section 60, step 2, with Online Payment turned on in the console in step 4), any registered customer holding Moyasar's published test card numbers gets real food made and loyalty points credited without any money moving, and the orders appear in reports. Exposure is limited to the testing window, and the account needed is an ordinary WhatsApp-verified customer.
- Confidence: confirmed for the code path (probe). Exploitability in Production depends on three live facts I could not read: the secret, the gateway mode, and the Online Payment toggle.
- Suggested fix: bind the exception to named tester accounts, decided server-side from the owner of the order or session (never from the request), consulted at both initiation and confirmation, and failing closed when the list is unset.
- Live step implied: a new Edge Function secret and a redeploy of `payment-initiate`, `payment-verify`, `payment-webhook` and `payment-test-config` (owner approval under section 5); and an owner decision on whether the existing secret stays on until then.
- Fixed since the pinned commit: yes. Current `supabase/functions/_shared/paymentTestCheckout.ts:51-56` requires the switch and a listed customer UUID (`:32` names `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS`); it is applied at initiation (`payment-initiate/index.ts:518`, `:534`, `:602`, `:618`) and again at confirmation for the attempt's owner (`moyasarVerify.ts:366-367`). Whether that code is deployed is unknown.

### F-EFP-05-S002 The post-payment POS kick can fail every time without any signal, and its timeout and body are untested

- Severity: low
- Aspect: failure and visibility (lens 4), data (lens 6), tests (lens 10)
- Where: `supabase/functions/_shared/paymentSync.ts:57-72` (the `fetch` at `:64-69`, the `catch` at `:71`); `supabase/functions/_shared/paymentSyncKick.test.ts:57-90`
- Effective: yes
- What is wrong: the kick discards the response, so a 401 (wrong `x-sync-secret`), a 5xx or a region misconfiguration looks identical to success, and the empty `catch` logs nothing. Nothing tells an operator that the fast path is dead; the order is then created in the POS only when the once-a-minute worker finds it. The tests assert the URL, the `apikey`, the sync secret and the absence of an `Authorization` header, but not the 11-second timeout, the method, or the body.
- Evidence: `paymentSync.ts:64-71`: `await fetch(internalFunctionUrl(url, 'lazywait-sync'), { ... signal: AbortSignal.timeout(11_000), }); } } catch { /* background worker retries — never fail the payment on a POS hiccup */ }`. Experiment E2 (delete the `signal` line) and E3 (`limit: 5` changed to `limit: 500`): all 185 tests still pass.
- How to reproduce or confirm: in a scratch copy, apply E2 or E3 and run the package's tests; or stub `fetch` to resolve a 401 and observe that `triggerLazywaitSyncOnce` resolves with no output.
- Impact: a rotated or mistyped sync secret would delay every online-paid order's kitchen ticket by up to a minute with no log line saying why. The response body is also never consumed.
- Confidence: confirmed.
- Suggested fix: log one structured line carrying the HTTP status or the error name (never the secret) and cancel the body; assert timeout, method and body in the kick test.
- Live step implied: none beyond the next redeploy of the functions that import `moyasarVerify.ts`.
- Fixed since the pinned commit: no. `paymentSync.ts` and `paymentSyncKick.test.ts` are byte-identical in the current tree.

### F-EFP-05-S003 Misplaced and out-of-date comments in `paymentSync.ts` and `paymentPosTiming.test.ts`

- Severity: low
- Aspect: truth of comments and names (lens 8)
- Where: `supabase/functions/_shared/paymentSync.ts:19-33`, `:34-47`, `:57`; `supabase/functions/_shared/paymentPosTiming.test.ts:38-39`
- Effective: yes (comments only)
- What is wrong: (a) the doc block that describes `triggerLazywaitSyncOnce` (lines 19-33: "Kick the existing lazywait-sync worker once...") sits directly above the doc block for `runAfterResponse` (34-47), so two doc blocks stack on `runAfterResponse` and `triggerLazywaitSyncOnce` at line 57 has none. (b) That block says the kick is for "a just-paid online pickup order", while the call at `moyasarVerify.ts:512-514` kicks for every confirmed order whatever its type. (c) `paymentPosTiming.test.ts:38-39` says "No sync trigger secret, so the only POS request a confirmation can make is the online-payment update", describing a call that was removed on 2026-11-19; the sentence is true only as a statement of what the test would catch.
- Evidence: the quoted lines above; `moyasarVerify.ts:512-516` calls `triggerLazywaitSyncOnce(admin)` with no order-type test.
- How to reproduce or confirm: read the three line ranges.
- Impact: a maintainer reading the editor tooltip for `runAfterResponse` sees the kick's documentation; low.
- Confidence: confirmed.
- Suggested fix: move the first block to line 56 and replace "pickup" with "just-paid online"; reword the test comment in the past tense.
- Live step implied: none.
- Fixed since the pinned commit: no (same bytes in the current tree).

### F-EFP-05-S004 The "exactly the classified fields" disclosure test cannot see a field added by spread, bracket assignment or `Object.assign`

- Severity: low
- Aspect: tests (lens 10), data (lens 6)
- Where: `supabase/functions/_shared/paymentSyncDisclosure.test.ts:64-78` (`lineFields`), `:89-94`; guarded code `supabase/functions/_shared/posPaidFlag.ts:123-142`
- Effective: yes
- What is wrong: the test is meant to make any new field in the POS payment line fail until the record of processing names it (header lines 18-22). `lineFields` finds fields only as `name:` or shorthand inside the `entry` literal and as `entry.X =` afterwards. A field added with `...someVariable` in the literal, `entry['X'] = ...`, or `Object.assign(entry, {...})` is not seen.
- Evidence: experiment E1b, adding to `posPaidFlag.ts` in the scratch copy `...extraFields` (a variable holding `Customer_Phone`), `entry['Customer_Email'] = 'x'` and `Object.assign(entry, { Customer_Name: 'y' })`: all 185 tests pass. Control E1, adding `...{ Customer_Phone: ... }` as a literal spread, fails the test as intended. `paymentSyncDisclosure.test.ts:74`: `.matchAll(/\bentry\.([A-Za-z_][A-Za-z0-9_]*)\s*=/g)`.
- How to reproduce or confirm: apply E1b in a scratch copy and run `paymentSyncDisclosure.test.ts`.
- Impact: a customer field could reach the POS payment line without a record-of-processing update, which this test exists to force. Another suite (`lazywaitOrderPayments.test.ts`, other package) may also pin the line; I did not check.
- Confidence: confirmed.
- Suggested fix: assert on the object returned by calling `posOrderPayments` with a full record and compare its keys with the classified set.
- Live step implied: none.
- Fixed since the pinned commit: no (only line 108 of the file differs in the current tree).

### F-EFP-05-S005 A TEST attempt still confirms after the gateway goes live if the switch is left on; documented, but not pinned by a test

- Severity: info
- Aspect: correctness (lens 1), tests (lens 10), money (lens 7)
- Where: `supabase/functions/_shared/moyasarVerify.ts:341-353`; `supabase/functions/_shared/paymentTestCheckout.test.ts:147-156`
- Effective: yes
- What is wrong: initiation narrows the exception to "gateway still configured in TEST" (`payment-initiate/index.ts:378-380`), but confirmation does not: it only asks whether the attempt's stored mode is `test` and the switch is on. The test at `:147-156` covers only the initiation side. `docs/PAYMENTS.md:435-437` says this openly ("A TEST attempt that already has an invoice can still be confirmed until the switch is unset").
- Evidence: experiment E9 (scratch copy): TEST attempt opened with switch on, gateway then re-saved as live, switch left on, `payment-verify` answered `{"status":"paid", ... "orderId": ...}` and an order existed.
- How to reproduce or confirm: as in S001, then call `db.paymentRow(LIVE_PUBLIC, SECRETS)` before `payment-verify`.
- Impact: bounded by the attempt's own lifetime (about 30 minutes) and by the switch having been left on against the checklist; and for S001 the pinned version needs no list. Recorded for completeness.
- Confidence: confirmed.
- Suggested fix: either accept it and add a test that pins the documented behaviour, or refuse a TEST confirmation while the gateway is configured live.
- Live step implied: none for the test; a redeploy for a behaviour change.
- Fixed since the pinned commit: partly. The current `moyasarVerify.ts:366-367` still does not look at the configured mode, but now needs a listed customer.

### F-EFP-05-S006 The "removed call stays removed" static check does not cover the still-exported POS client method

- Severity: info
- Aspect: dead and duplicate code (lens 9), tests (lens 10)
- Where: `supabase/functions/_shared/paymentSyncDisclosure.test.ts:111-115`; `supabase/functions/_shared/lazywaitApi.ts:621-642`, `:926` (outside this package)
- Effective: yes
- What is wrong: `buildUpdateOnlinePaymentRequest` and the client method `updateOnlinePayment` are still exported, with no caller outside their own test (a search for `updateOnlinePayment` outside `lazywaitApi.ts` found nothing, and it finds its own definition inside the file, so the search works). The static check looks for the literal `update-online-payment` or `pushLazywaitOnlinePayment` in three files only (`paymentSync.ts`, `moyasarVerify.ts`, `lazywait-sync/index.ts`). A revival through `client.updateOnlinePayment(...)` would carry neither string.
- Evidence: `paymentSyncDisclosure.test.ts:112-113`: `for (const url of [SYNC, VERIFY, WORKER]) { expect(code(url)).not.toMatch(/update-online-payment|pushLazywaitOnlinePayment/);`. The runtime tests in `paymentPosTiming.test.ts` do catch a revival on the confirmation path (E4, E5), so the residual is small.
- How to reproduce or confirm: read the two locations; run the search described above.
- Impact: none today; a maintenance trap. Owned by the POS package for the dead code itself.
- Confidence: confirmed.
- Suggested fix: delete the unused builder and client method, or extend the static check to import sites of the client.
- Live step implied: none.
- Fixed since the pinned commit: no (`lazywaitApi.ts:631` and `:928` in the current tree).

### F-EFP-05-S007 A Deno-side test pins the exact text of a mobile screen

- Severity: info
- Aspect: tests (lens 10)
- Where: `supabase/functions/_shared/paymentVerifyTerminal.test.ts:262-273`
- Effective: yes
- What is wrong: the last test of the lock-out group slices `CheckoutScreen.tsx` by string search and asserts the exact text `if (rec.kind === 'resume') { await runOnlinePayment(rec.sessionId); return; }` and that the slice has two `return;`. It passes for any behaviour-preserving text and fails for harmless reformatting, and it ties the Edge Function suite to the mobile source: the current tree had to edit these lines when the mobile code legitimately changed.
- Evidence: `paymentVerifyTerminal.test.ts:270-272`. Current tree `:271-275` carries the edited expectations (three `return;`).
- How to reproduce or confirm: read the lines; compare with the current file.
- Impact: noise and false confidence; the behaviour is covered by the neighbouring tests that run the real `recoverPendingSession`.
- Confidence: confirmed.
- Suggested fix: move the check to the mobile test suite as a behavioural test of the screen's branch, or drop it.
- Live step implied: none.
- Fixed since the pinned commit: partly (expectations updated in the current tree; the text-pin remains).
