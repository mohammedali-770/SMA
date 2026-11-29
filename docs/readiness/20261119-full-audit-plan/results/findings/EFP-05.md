# EFP-05 findings: payment shared modules `paymentSync.ts`, `paymentTestCheckout.ts` and seven payment suites

Package files, read in full from disk at the pinned tree. Each blob was recomputed with `git hash-object` and equals
`ledger.tsv`:

- `supabase/functions/_shared/paymentInitiateGuards.test.ts`, lines 1-179.
- `supabase/functions/_shared/paymentPosTiming.test.ts`, lines 1-160.
- `supabase/functions/_shared/paymentRefundQueue.test.ts`, lines 1-172.
- `supabase/functions/_shared/paymentSync.ts`, lines 1-72.
- `supabase/functions/_shared/paymentSyncDisclosure.test.ts`, lines 1-169.
- `supabase/functions/_shared/paymentSyncKick.test.ts`, lines 1-91.
- `supabase/functions/_shared/paymentTestCheckout.test.ts`, lines 1-222.
- `supabase/functions/_shared/paymentTestCheckout.ts`, lines 1-34.
- `supabase/functions/_shared/paymentVerifyTerminal.test.ts`, lines 1-240, 241-473.

Method. I applied the §5.1 lenses to every line, and the §5.4 payments lens to the two modules and to what each suite
claims to guard. I read each export against its callers and dependencies (outside this package, read for context
only, not covered here):

- `payment-initiate/index.ts:20-45`, `:345-400`, `:441`, `:457`, `:521`, `:537`;
- `_shared/moyasarVerify.ts:325-360`, `:495-530`;
- `_shared/secrets.ts:20-37`, `_shared/apiKeys.ts:96-130`, `_shared/functionRegion.ts:1-22`;
- `_shared/posPaidFlag.ts:111-143`, `lazywait-sync/index.ts:100-110`, `:236-245`, `:526-535`;
- `_shared/lazywaitApi.ts:621-642`, `:926`;
- `_shared/__fixtures__/paymentRuntime.ts:1-115`, `_shared/paymentAfterResponse.test.ts`;
- `docs/PAYMENTS.md:405-440` and `docs/OWNER_ACTIONS.md:5680-5740`.

Everything was executed locally only:

- `npx vitest run` over the seven suites in this package: 7 files, 92 tests, all passed.
- `git show 8df5408:apps/mobile/src/features/checkout/pendingSession.ts`: its `decidePendingAction` matches the copy
  frozen at `paymentVerifyTerminal.test.ts:36-43`.
- A node probe of the removed-call regex, quoted in F-EFP-05-002.
- No local database was needed. No SQL object is defined in this package.

What I confirmed, and did not raise as a finding:

- Since #511 the payment path does not call the POS itself. `paymentSync.ts:64` posts only to our own
  `lazywait-sync`. The regex `/update-online-payment|pushLazywaitOnlinePayment/` finds the known positive at
  `lazywaitApi.ts:642` and finds nothing in `paymentSync.ts` or `moyasarVerify.ts` except the comment at
  `moyasarVerify.ts:509`. `paymentPosTiming.test.ts:77-97` executes the confirmation and counts zero non-Moyasar
  requests.
- The kick URL is built from the `SUPABASE_URL` environment value and a constant function name
  (`paymentSync.ts:61`, `functionRegion.ts:20-21`). A caller cannot influence it, so there is no SSRF.
- The sync secret travels only in `x-sync-secret` to our own function. The kick sends no `Authorization` header,
  which `paymentSyncKick.test.ts:67` pins. It never sends the legacy anon key (`:70-75`).
- `runAfterResponse` starts the work before it hands it off (`paymentSync.ts:49`). It degrades to awaiting, never
  to skipping, as its comment says. `paymentAfterResponse.test.ts` covers all three branches. The parity claim with
  `lazywait-sync/index.ts:109-110` holds.
- `allowTestModeCheckout` accepts only the exact string `true`. It is read on every call and fails closed when the
  environment read throws (`paymentTestCheckout.ts:23-29`). The suite kills the likely mutants: `TRUE`, `1`, an
  empty value, ` true`, `yes`, unset and a throwing env.
- The `logTestModeAllowed` line carries only `fn`, `flow` and a 36-character attempt id. Its callers are
  `payment-initiate/index.ts:457,537` and `moyasarVerify.ts:352`. It carries no personal data.
- Refund amounts in the refund suite are minor units (`paymentRefundQueue.test.ts:43`). The 1.00 SAR floor is sent
  as 100 halalas (`paymentInitiateGuards.test.ts:138-144`).

### F-EFP-05-001 The test-checkout switch admits every customer, so while it is on anyone can pay real orders with published test cards

- Severity: high
- Aspect: money, authorization, payments
- Where: `supabase/functions/_shared/paymentTestCheckout.ts:23-29` (`allowTestModeCheckout`); call sites
  `supabase/functions/payment-initiate/index.ts:379`, `:441`, `:521`, and `supabase/functions/_shared/moyasarVerify.ts:342`;
  POS payment line `supabase/functions/lazywait-sync/index.ts:242`, `supabase/functions/_shared/posPaidFlag.ts:111-143`
- Effective: unknown (the code is what runs once deployed; whether the secret is set in Production cannot be read
  from the tree, and this audit reads no secrets)
- What is wrong: The switch is a single global boolean. `allowTestModeCheckout()` takes no caller, account or order
  argument: `return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true';`. Every call site combines it only
  with modes. Initiate checks `attemptMode === 'test' && configuredMode === 'test' && allowTestModeCheckout()`.
  Confirmation checks `attempt.mode === 'test' && allowTestModeCheckout()`. So while the secret is `true`, the
  gateway is in TEST and the console's Online Payment switch is on (which `docs/OWNER_ACTIONS.md` §60 steps 2-4 tell
  the owner to do), every signed-in customer of the public app can pay any order with Moyasar's published test
  cards. `docs/OWNER_ACTIONS.md:5720-5722` lists them, and Moyasar publishes them too (numbers not repeated here,
  per §2.2). The order is then created
  paid, and the payment line the branch POS receives does not say it was a test. `lazywait-sync` reads the paid
  record as `select('id, provider_ref, card_scheme, card_last_four, raw')`, with no `mode`. `posOrderPayments`
  writes `status: 'approved'` unconditionally. The documentation frames the switch as the owner testing ("Tell the
  branch before you test, or use a branch whose POS you can ignore", `docs/OWNER_ACTIONS.md` §60). Nothing in the
  code confines it to the owner.
- Evidence: `paymentTestCheckout.ts:25` `return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true';`.
  `payment-initiate/index.ts:379` `return attemptMode === 'test' && configuredMode === 'test' && allowTestModeCheckout();`.
  `moyasarVerify.ts:342` `if (!(attempt.mode === 'test' && allowTestModeCheckout())) {`.
  `lazywait-sync/index.ts:242` `admin.from('payment_records').select('id, provider_ref, card_scheme, card_last_four, raw')`.
  `posPaidFlag.ts:136` `status: 'approved',`.
  `docs/PAYMENTS.md` §3: "A test order is a real order. It is created paid, goes to the branch POS like any card
  order (a real kitchen ticket), earns loyalty points on delivery". `paymentTestCheckout.test.ts:181-192`, run
  locally, shows a test card creating an order with `payment_status: 'paid'` for the ordinary customer the runtime
  signs in as (`paymentRuntime.ts:86`, `Bearer customer-jwt`). No allowlist is consulted.
- How to reproduce or confirm: run `npx vitest run supabase/functions/_shared/paymentTestCheckout.test.ts`. The case
  "switch 'true': the webhook confirms it and the order is created paid" passes for an arbitrary customer. Read the
  four call sites above: none takes or checks a caller identity.
- Impact: while the testing-phase configuration is in place, any customer who knows Moyasar's public test numbers can
  obtain real food for no money. Branch staff see an approved card payment on the ticket. Loyalty points accrue on
  delivery, and reports count the order. Only `payment_records.mode = 'test'` records the difference, and only the
  console shows it. The customer app is live to real customers (`CLAUDE.md` §7), so the exposure is not limited to
  the owner's device.
- Confidence: confirmed for the code path. Whether it is reachable today is unknown: that needs read-only
  confirmation of whether the `PAYMENT_ALLOW_TEST_CHECKOUT` secret exists (Supabase lists secret names without values),
  the payment row's `public_config.mode` and the Online Payment switch.
- Suggested fix: bind the exception to an allowlist of accounts, for example staff or a named test-customer list
  checked server-side from the authenticated caller in `payment-initiate` and from the order's customer at
  confirmation. Separately, carry `mode` into the POS payment line or the ticket notes so a test payment is never
  shown to a branch as approved.
- Live step implied: an owner decision. While the secret is set and the gateway is in TEST, either unset the secret
  (§5 action) or accept the exposure explicitly. Any fix is a deploy of `payment-initiate`, `payment-verify`,
  `payment-webhook` and `payment-test-config`, plus `lazywait-sync` for the POS line.

### F-EFP-05-002 The "removed call stays removed" guard cannot see the client method that would bring it back

- Severity: low
- Aspect: tests, data disclosure, dead code
- Where: `supabase/functions/_shared/paymentSyncDisclosure.test.ts:111-115`; dead code at
  `supabase/functions/_shared/lazywaitApi.ts:621-642` (`UpdateOnlinePaymentRequest`,
  `buildUpdateOnlinePaymentRequest`) and `:926` (`updateOnlinePayment`)
- Effective: yes (the suite runs in CI; the dead builder is shipped in every bundle that imports `lazywaitApi.ts`)
- What is wrong: The test's header promises "the removed call stays removed: nothing posts update-online-payment"
  (`:25`). The check scans only `paymentSync.ts`, `moyasarVerify.ts` and `lazywait-sync/index.ts`, for the regex
  `/update-online-payment|pushLazywaitOnlinePayment/`. The Lazywait client still exports the request builder and a
  ready client method, `updateOnlinePayment: (req: UpdateOnlinePaymentRequest) => run(buildUpdateOnlinePaymentRequest(req), …)`.
  A future `await client.updateOnlinePayment({...})` in any of the three scanned files does not match the regex.
  Nothing calls the method today. The only references are its definition and `lazywaitApi.test.ts`.
- Evidence: the node probe
  `/update-online-payment|pushLazywaitOnlinePayment/.test('await client.updateOnlinePayment({ clientId, branchId, orderRef, transAmount, approvalNo });')`
  printed `false`. The same regex against `lazywaitApi.ts:642`'s
  `path: '/pos/orders/update-online-payment'` printed `true`, the known positive.
  `grep -rn "updateOnlinePayment\b\|buildUpdateOnlinePaymentRequest"` over `supabase src apps scripts` finds only
  `lazywaitApi.ts:631,926` and `lazywaitApi.test.ts:8,110,643`.
- How to reproduce or confirm: add a line calling `updateOnlinePayment` to a scratch copy of `lazywait-sync/index.ts`
  and run the disclosure suite. It still passes. `paymentPosTiming.test.ts` would catch the call only on the
  confirmation path. It does not drive `lazywait-sync`.
- Impact: the payment data the POS receives could grow a second channel, which the record of processing would not
  name, with this guard still green. Today nothing reaches it.
- Confidence: confirmed.
- Suggested fix: remove the dead builder and client method, or widen the guard to every file under
  `supabase/functions/` and add `updateOnlinePayment` to the pattern.
- Live step implied: none.

### F-EFP-05-003 Two comments no longer describe the code beside them

- Severity: low
- Aspect: truth of comments
- Where: `supabase/functions/_shared/paymentSync.ts:19-33` and `supabase/functions/_shared/paymentPosTiming.test.ts:38-39`
- Effective: yes (comments only)
- What is wrong:
  - In `paymentSync.ts`, the JSDoc for `triggerLazywaitSyncOnce` (`:19-33`, "Kick the existing lazywait-sync worker
    once …") sits directly above the second JSDoc block (`:34-47`), which belongs to `runAfterResponse`. Tooling
    attaches the nearest block, so the kick's documentation is orphaned. `triggerLazywaitSyncOnce` at `:57` has
    none.
  - The `paymentPosTiming.test.ts` fixture comment says "No sync trigger secret, so the only POS request a
    confirmation can make is the online-payment update". That request was removed on 2026-11-19, as the same file
    says at `:15-22`. With no secret, the confirmation makes no POS request at all, which is what `:83` and `:95`
    assert.
- Evidence: the quoted lines.
- How to reproduce or confirm: read the two locations. Hover `triggerLazywaitSyncOnce` in an editor: it shows no
  documentation.
- Impact: a reader is misled about what a confirmation can still send.
- Confidence: confirmed.
- Suggested fix: move the first block to `:56`, and reword the fixture comment.
- Live step implied: none.

### F-EFP-05-004 A failing POS kick is invisible: its response is discarded and every error is swallowed without a log line

- Severity: low
- Aspect: failure, observability
- Where: `supabase/functions/_shared/paymentSync.ts:57-72` (`triggerLazywaitSyncOnce`)
- Effective: yes (reached on every confirmed payment, `moyasarVerify.ts:512-516`)
- What is wrong: The `fetch` result is never read. A 401 from the gateway, a 403 from `lazywait-sync`'s secret
  check or a 5xx reads the same as success. The surrounding `catch { /* background worker retries … */ }` drops
  timeouts, network errors and configuration-read errors without writing anything. The kick is also skipped
  silently when the publishable key, the URL or the sync secret is missing (`:63`). A configuration drift, for
  example a publishable key rotated in the gateway but not in `SUPABASE_PUBLISHABLE_KEYS`, or a changed
  `sync_trigger_secret`, therefore turns off the fast handoff for every card order, and nothing records it. The
  documented fallback is the once-a-minute cron, so orders still arrive. The latency the change was made to remove
  comes back unseen.
- Evidence: `paymentSync.ts:64-69` `await fetch(internalFunctionUrl(url, 'lazywait-sync'), {...});`, with no
  binding of the result. `:71` `} catch { /* background worker retries — never fail the payment on a POS hiccup */ }`.
- How to reproduce or confirm: in `paymentSyncKick.test.ts`'s setup, make `recordFetch` return
  `new Response('', { status: 401 })`. `triggerLazywaitSyncOnce` resolves exactly as on success, with no console
  output.
- Impact: slower kitchen handoff for paid orders, up to the cron interval, with no signal to an operator. The order
  is not lost.
- Confidence: confirmed.
- Suggested fix: on a non-2xx response or a caught error, write one structured `console.warn` line carrying only
  the status and an error class, never the secret.
- Live step implied: none for the finding. A fix is a deploy of the functions that import `moyasarVerify.ts`.

## What I could not verify

- Whether `PAYMENT_ALLOW_TEST_CHECKOUT` is set in Production, the live payment mode, and the Online Payment switch.
  These decide whether F-EFP-05-001 is reachable today. They are live state, and this package reads nothing live.
- Whether the deployed `payment-*` bundles match the pinned tree. That is §7.2.
- `claim_order_refund` ordering against migration `20261013…` itself. The refund suite tests a fake that models
  it. The SQL belongs to the DBM packages.
- No mutation run was made against `paymentSync.ts`. Its branches are pinned by `paymentSyncKick.test.ts`,
  `paymentAfterResponse.test.ts` and `paymentPosTiming.test.ts`, which I read for that purpose. The non-2xx path is
  not pinned (F-EFP-05-004).

## Reconciliation

Reconciled by a third reader who re-opened the code for every finding in both reads, at the pinned tree and at the
current tip (`auditcur3`, 50a2241). Nothing was refuted and no first-read finding changed severity. Four findings were
made by both readers, none by the first reader alone, and three by the second reader alone. All three of those stand
under their `F-EFP-05-S` ids, and all three are confirmed below.

| id            | made by | outcome   | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------- | ------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-EFP-05-001  | both    | confirmed | Both rate it high and describe the same effect. Pinned `paymentTestCheckout.ts:25` is `return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true';`, with no caller argument, and the four call sites (`payment-initiate/index.ts:379,441,521`, `moyasarVerify.ts:342`) pass none. Fixed at the current tip: `paymentTestCheckout.ts:51-56` also needs a listed customer UUID, and `moyasarVerify.ts:367` reads the attempt's owner.                                              |
| F-EFP-05-S001 | both    | confirmed | Same defect as 001, same call sites, same high rating. The second read adds a local probe in which an arbitrary customer's TEST payment created a paid order, and it records the fix at `paymentTestCheckout.ts:51-56`, which I re-read. Whether the allowlist secret is deployed is unknown.                                                                                                                                                                                          |
| F-EFP-05-002  | both    | confirmed | Pinned `paymentSyncDisclosure.test.ts:112-113` scans three files for `/update-online-payment\|pushLazywaitOnlinePayment/`. A node probe of that regex on `client.updateOnlinePayment(...)` printed `false` (known positive `path: '/pos/orders/update-online-payment'` printed `true`). The dead export is still at `lazywaitApi.ts:631,926` (current `:631,928`). Severity: first read low, second info. Low stands (PLAN 3.3 rates dead code low). Still present at the current tip. |
| F-EFP-05-S006 | both    | confirmed | Same finding as 002. The grep of `updateOnlinePayment\b\|buildUpdateOnlinePaymentRequest` finds only `lazywaitApi.ts` and its own test, at both trees. The severity disagreement is resolved to low, as under 002.                                                                                                                                                                                                                                                                     |
| F-EFP-05-003  | both    | confirmed | Both low. Pinned `paymentSync.ts:19-33` and `:34-47` are two stacked JSDoc blocks, with none on `triggerLazywaitSyncOnce` at `:57`. `paymentPosTiming.test.ts:38-39` still names "the online-payment update". `paymentSync.ts` and that test are byte-identical in the current tree.                                                                                                                                                                                                   |
| F-EFP-05-S003 | both    | confirmed | Same two comments as 003. The second read adds a third: the block says "just-paid online pickup order" (`paymentSync.ts:21`) while `moyasarVerify.ts:512-516` kicks with no order-type test, which is true. It extends 003 and does not contradict it.                                                                                                                                                                                                                                 |
| F-EFP-05-004  | both    | confirmed | Both low. `paymentSync.ts:64-69` awaits `fetch(...)` without binding the result, and `:71` is an empty `catch`. `grep -n "console\." paymentSync.ts` finds no line. Byte-identical in the current tree.                                                                                                                                                                                                                                                                                |
| F-EFP-05-S002 | both    | confirmed | Same defect as 004. The second read also notes that the timeout, method and body are unpinned. Static check: `paymentSyncKick.test.ts` has no `signal`, `limit` or `method` assertion (the grep's known positives are in `paymentPosTiming.test.ts`). I did not re-run the second reader's mutations E2 and E3.                                                                                                                                                                        |
| F-EFP-05-S004 | second  | confirmed | `paymentSyncDisclosure.test.ts:74` reads `entry.X =` only, and the literal pass reads `name:` or shorthand only. Re-running those two regexes on a body with `...extraFields`, `entry['Customer_Email']` and `Object.assign(entry, {...})` found only the literal-spread control (`...{ Customer_Phone }`). Present at the current tip (only line 108 differs). Low.                                                                                                                   |
| F-EFP-05-S005 | second  | confirmed | Pinned `moyasarVerify.ts:342` tests only `attempt.mode === 'test' && allowTestModeCheckout()`, with no configured-mode check. `paymentTestCheckout.test.ts:147-156` covers only the initiate side. `docs/PAYMENTS.md:435-437` documents it. At the current tip `moyasarVerify.ts:367` still has no configured-mode check but now needs a listed owner, so partly narrowed. Info.                                                                                                       |
| F-EFP-05-S007 | second  | confirmed | `paymentVerifyTerminal.test.ts:270-272` asserts the exact source text of `CheckoutScreen.tsx` and two `return;`. The current tree had to edit these lines (`:271-275`, three `return;`), which shows the coupling. Info.                                                                                                                                                                                                                                                               |

Counts: both 4, first only 0, second only 3, refuted 0. No severity was changed. The one severity disagreement
(002 low against S006 info) is settled at low.

One addition to the first read, from the current tree. F-EFP-05-001's second suggestion was to carry the payment mode to
the POS line. That is now done: `lazywait-sync/index.ts:277` selects `mode`, and `posPaidFlag.ts:159-160` prefixes
"TEST - " on a test payment's label. So at the current tip F-EFP-05-001 is fixed in both halves. Whether those
bundles and the new allowlist secret are deployed, and whether `PAYMENT_ALLOW_TEST_CHECKOUT` is set in Production, is
unknown and unread.

What the disagreements say about the package. The two reads agree on every substantive point, including the only high
finding, and that agreement is on the code as written, not on the live state. The first read found the structural
defects in the two production modules and stopped at the level of what the module does. The second read ran
mutations and probes, so it found what the first read could not see by reading: weaknesses in what the tests actually
pin (S004, the unpinned kick parameters in S002), the confirmation-side gap (S005) and the source-text coupling
(S007). None of those three is a defect in the shipped behaviour. They are weak guards around payment code that is itself
sound, which suggests the package's real risk is in what its tests would fail to notice, not in a hidden payment bug.
The first read's "clean" verdict on `paymentSyncKick.test.ts`, `paymentTestCheckout.test.ts` and
`paymentVerifyTerminal.test.ts` was too generous, since each carries a second-read finding. Neither read found an
issue in the two files both call clean (`paymentInitiateGuards.test.ts`, `paymentRefundQueue.test.ts`), and I saw
nothing there to dispute.
