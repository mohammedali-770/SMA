# EFP-06 findings: `paymentWiring.test.ts`, `posPaidFlag.ts` and its suite, `payment-admin-test-return`

Package files, read in full from disk at the pinned tree. Each blob was recomputed with `git hash-object` and equals
`ledger.tsv`:

- `supabase/functions/_shared/paymentWiring.test.ts`, lines 1-340, 341-700, 701-1062.
- `supabase/functions/_shared/posPaidFlag.test.ts`, lines 1-216.
- `supabase/functions/_shared/posPaidFlag.ts`, lines 1-186.
- `supabase/functions/payment-admin-test-return/index.ts`, lines 1-75.

Method. I applied the §5.1 lenses to every line and the §5.4 payments lens to the two modules and to what the two
suites claim to guard. Read for context only, not covered here:

- `lazywait-sync/index.ts:180-345` and `:500-640` (the only caller of `posPaidFlag.ts`);
- `_shared/lazywait.ts:317-352` (`classifyCreateOrderResult`);
- `payment-initiate/index.ts:41-96`, `payment-test-config/index.ts` (grep of `verify_order`, `:243-244`, `:280`);
- `payment-verify/index.ts` (grep of `checkout_sessions` and `.update(`), `_shared/moyasarVerify.ts:392`, `:472`;
- `_shared/__fixtures__/paymentRuntime.ts:1-69`, `_shared/cors.ts:1-13`, `supabase/config.toml:114-118`;
- `docs/LAZYWAIT.md:470-540`, `docs/integrations/Lazywait_API_Reference.md:80-96`.

Executed, all locally:

- `npx vitest run supabase/functions/_shared/paymentWiring.test.ts supabase/functions/_shared/posPaidFlag.test.ts`:
  2 files, 125 tests, all passed.
- A scratch vitest probe of `posPaidFlag.ts` (outside the repository), outputs quoted below as T1-T8.
- Ten mutants, each applied alone to a scratch copy of `supabase/`, `CheckoutScreen.tsx` and `api.ts`, and the two
  suites re-run. Killed: M1 (`new URL(req.url)` added to the return page), M2 (`lookupFailed` check removed), M3
  (language taken from the body unchecked), M4 (`text/html` lower case), M5 (`payment_amount` dropped), M9 (`paid`
  check removed from `posOrderPayments`), M10 (`posCardType` regex removed). Survived: M6, M7, M8 (F-EFP-06-001).
  The survivors were re-run against every suite under `supabase/functions`; they survived there too. In that wider
  run five suites fail before and after mutation because the scratch copy lacks `docs/` and `.github/`; none of the
  five mentions `posWarnings` (grep: only `posPaidFlag.test.ts` and `lazywaitOrderPayments.test.ts` do, and both
  ran).
- Local clones of `sma_chain_template` (`audit_efp_06_1`, `audit_efp_06_2`, both dropped): `has_table_privilege` on
  `public.payment_records` is false for `anon` and `authenticated` on INSERT, UPDATE, DELETE, TRUNCATE (SELECT true
  for `authenticated`, one policy `payment_records_staff_read`, RLS on). The functions whose bodies insert or update
  `payment_records` are `begin_payment_attempt`, `begin_session_attempt`, `confirm_order_payment` and
  `finalize_checkout_session`, all `SECURITY DEFINER`, none executable by `anon` or `authenticated`.

Confirmed, not raised:

- `posIsPaidFlag`'s premise holds: the caller reads `payment_records` with `.eq('status', 'paid')`
  (`lazywait-sync/index.ts:240-243`) and only server-side definer functions can write that table (above).
- The payment path makes no POS call (§5.4, since #511). `grep -rln "lazywaitFetch\|/pos/orders\|update-online-payment\|lazywaitApi"`
  over `supabase/functions` finds the known positives `lazywait-sync/index.ts` and `lazywait-catalog/index.ts`, and in
  the payment modules only comments (`moyasarVerify.ts:509`, `paymentSync.ts:10`, `posPaidFlag.ts`).
- `posOrderPayments` amounts are riyals rounded to halalas; probe T6: `'1.005'` gives `1.01`, `0.004` and `Infinity`
  give no line.
- The retry without `order_payments` fires only on 400 (`lazywait-sync/index.ts:537`), and Lazywait documents 400 for
  a validation refusal (`Lazywait_API_Reference.md:89`). Any other 4xx is terminal (`lazywait.ts:351`), so the claim
  at `posPaidFlag.ts:71-72` rests on that vendor convention; the line has since been accepted on POS #8 to #10
  (`docs/LAZYWAIT.md:491-510`).
- `paymentWiring.test.ts`: `fnBody` stops at the next top-level `function`, `async function`, `const` or `Deno.serve(`;
  I measured every declaration it is called with and none over-runs into another function. `stripComments` keeps
  trailing `//` comments, so a `toContain` could in principle be satisfied by one; I found no pinned string that
  appears only in a comment. No scanned source has `/*` inside a string (grep), so the block-comment regex cannot eat
  code. The `checkout_sessions` update regex at `:963` has a known positive (`payment-initiate/index.ts`).

### F-EFP-06-001 The digit-masking boundary and the 1 000-character cut in `posWarnings` are not tested

- Severity: low
- Aspect: tests, data
- Where: `supabase/functions/_shared/posPaidFlag.ts:166`, `:169`, `:182` (`posWarnings`);
  `supabase/functions/_shared/posPaidFlag.test.ts:121-125`, `:140-146`
- Effective: yes (the suite runs in the vitest include `supabase/functions/**/*.test.ts`, `vitest.config.ts:13-18`)
- What is wrong: three mutants of `posWarnings` survive every suite under `supabase/functions`: M6 (`>= 1e11` to
  `>= 1e12`), M7 (`/\d{12,}/g` to `/\d{13,}/g`) and M8 (`text.length > 1000 ? text.slice(0, 1000) : kept` to `kept`).
  The masking cases use 13- and 16-digit values, so the 12-digit boundary the comment promises (`:149-150`) is never
  checked. The bound case pads one string to 2 000 characters, but `clean` already clips strings to 300 (`:166`), so
  the output is a 330-character object and the cut at `:182` never runs.
- Evidence: probe T1, `posWarnings([{ note: <16 digits>, pad: 'y'.repeat(2000) }])` gives `object 330`; probe T2, five
  entries of thirty 300-character values, gives `string 1000`, so the branch is reachable but only from untested
  input. Mutation results in the Method section.
- How to reproduce or confirm: copy `supabase/` to a scratch directory, apply M6, M7 or M8 alone, run
  `npx vitest run --root <copy> supabase/functions`; the pass count does not change.
- Impact: a later edit can loosen the masking or remove the size bound on what reaches `integration_sync_logs` with no
  test failing.
- Confidence: confirmed.
- Suggested fix: add a 12-digit number and a 12-digit string to the masking cases, and a case whose output exceeds 1
  000 characters that asserts a string of exactly 1 000.
- Live step implied: none.

### F-EFP-06-002 `posWarnings` lets 9-11 digit runs and Arabic-Indic digits through unmasked

- Severity: low
- Aspect: data, personal data
- Where: `supabase/functions/_shared/posPaidFlag.ts:166`, `:169`; logged via `lazywait-sync/index.ts:565`
  (`p_response` of `record_lazywait_sync`)
- Effective: yes
- What is wrong: only runs of 12 or more ASCII digits are masked. A Saudi mobile number in local form (10 digits) or
  bare national form (9 digits), as a string or a number, passes through, and `\d` without the `u` flag does not match
  Arabic-Indic digits at all. This repository treats 9 or more digits as phone-shaped (PLAN.md §2.2; the
  phone-number allowlist gate).
- Evidence: probe T4, `posWarnings([{ phone: <10-digit local mobile>, intl: <12-digit international>, n: <9-digit number> }])`
  returns the 10-digit and 9-digit values unchanged and only the 12-digit one as `[digits]`. Probe T5, a 15-digit run
  of Arabic-Indic digits, is returned unchanged.
- How to reproduce or confirm: call `posWarnings` in a vitest file with the inputs above.
- Impact: if Lazywait ever echoes a customer phone in a Create Order warning (the payload carries one,
  `lazywait.test.ts:808`), it is stored in the sync log, readable by staff. No evidence that Lazywait does this: its
  documented warning is `ORDER_TOTAL_MISMATCH` with money figures (`posPaidFlag.ts:147-148`).
- Confidence: suspected for exposure (needs a sample of real warnings, read as aggregates); confirmed for the
  masking behaviour.
- Suggested fix: mask runs of 9 or more digits, including Arabic-Indic and Eastern Arabic-Indic digits, or keep only
  known keys of known warning codes.
- Live step implied: a `lazywait-sync` deploy (§5) if changed.

### F-EFP-06-003 Two comments in `posPaidFlag.ts` no longer match the code

- Severity: low
- Aspect: truth of comments
- Where: `supabase/functions/_shared/posPaidFlag.ts:57-79` and `:80-88` (`posOrderPayments`, `BRAND_NAMES`);
  `:38-41` (`posIsPaidFlag`)
- Effective: yes
- What is wrong: (a) the doc block for `posOrderPayments` is followed directly by a second doc block, for the brand
  table, so it documents nothing: `posOrderPayments` at `:111` and `posPaymentNames` at `:97` carry no attached
  comment, and an editor shows the `order_payments` rationale on nothing. (b) `posIsPaidFlag`'s doc names
  "payment-verify / payment-webhook" as the writers of a paid `payment_records` row. The admin `verify_order` action
  in `payment-test-config` also reaches the confirmation (`payment-test-config/index.ts:174`, `:201`
  `verifyMoyasarAttempt(admin, rec, m.secretKey)`).
- Evidence: `posPaidFlag.ts:79` ` */` then `:80` `/**`; `:40` `it paid (payment-verify / payment-webhook); nothing the app reports can`.
- How to reproduce or confirm: read the lines cited.
- Impact: small. The safety argument (only the server writes the row, after fetching from Moyasar) still holds for
  the third writer, but a reader enumerating confirmation paths from this comment misses one.
- Confidence: confirmed.
- Suggested fix: move the `posOrderPayments` block to sit above `:111`; name all three callers or say "the
  server's Moyasar confirmation (`validateAndConfirmMoyasarPayment`)".
- Live step implied: none.

### F-EFP-06-004 `posWarnings` reports any repeated object as `[cycle]`

- Severity: info
- Aspect: correctness, failure visibility
- Where: `supabase/functions/_shared/posPaidFlag.ts:164`, `:173`
- Effective: yes
- What is wrong: `seen` is never cleared when a branch returns, so an object that appears twice without a cycle is
  logged in full the first time and as `[cycle]` the second.
- Evidence: probe T3, `const shared = { a: 1 }; posWarnings([{ x: shared, y: shared }])` gives
  `[{"x":{"a":1},"y":"[cycle]"}]`.
- How to reproduce or confirm: as above.
- Impact: a log reader may think the warning was malformed. Parsed JSON from Lazywait has no shared references, so this
  is unreachable from the real caller today.
- Confidence: confirmed.
- Suggested fix: track the ancestor path rather than every object seen, or label it `[repeated]`.
- Live step implied: none.

### F-EFP-06-005 `paymentWiring.test.ts` says more than it checks in its header and two test names

- Severity: low
- Aspect: tests, truth of comments
- Where: `supabase/functions/_shared/paymentWiring.test.ts:5-9`, `:961-964`, `:1033-1036`
- Effective: yes
- What is wrong: (a) the header says the handlers "call `Deno.serve` and import Deno-only modules, so Vitest cannot
  load them". They are loaded: `__fixtures__/paymentRuntime.ts:64-67` imports all four customer handlers under
  vitest, and this file itself names those suites at `:756-758`. (b) "a failed read is pending, and nothing here
  writes the session" and "never writes the session row" check only for a direct
  `from('checkout_sessions')…update(` in `payment-verify/index.ts`. The verify and abandon paths do write the session
  row, through `finalize_checkout_session` (`moyasarVerify.ts:392`) when a payment is confirmed.
- Evidence: `paymentWiring.test.ts:6-7` `The handlers call` / `` `Deno.serve` and import Deno-only modules, so Vitest cannot load them``;
  `:963` `expect(src).not.toMatch(/from\('checkout_sessions'\)[^;]*\.update\(/);`; `paymentRuntime.ts:64`
  `if (name === 'payment-initiate') await import('../../payment-initiate/index.ts');`.
- How to reproduce or confirm: read the cited lines.
- Impact: a reviewer may believe structural pins are the only guard and skip the handler suites, or read the test
  names as a guarantee that no session write happens on that path.
- Confidence: confirmed.
- Suggested fix: reword the header to say the handler suites exist and what this file adds; name the two cases "no
  direct session update in payment-verify".
- Live step implied: none.

### F-EFP-06-006 A Mastercard line says `MASTERCARD` in `names` and `MASTER` in `Card_Type`

- Severity: info
- Aspect: correctness, external contract
- Where: `supabase/functions/_shared/posPaidFlag.ts:15` (`posCardType`), `:92` (`BRAND_NAMES.master`)
- Effective: yes
- What is wrong: `posCardType` upper-cases the stored scheme, so Moyasar's `master` becomes `MASTER`, while the
  label beside it says `MASTERCARD`. Which form Lazywait expects in `Card_Type` is not documented here.
- Evidence: probe T7, `posCardType('master')` gives `MASTER`, `posCardType('mastercard')` gives `MASTERCARD`;
  `posPaidFlag.test.ts:207` pins `MASTER`.
- How to reproduce or confirm: as above.
- Impact: cosmetic, or a mismatched card-type report at the branch.
- Confidence: likely; settled by Lazywait's expected `Card_Type` values.
- Suggested fix: derive both from one table, once the expected value is known.
- Live step implied: none.

### F-EFP-06-007 The admin return page works around the platform's HTML rewrite and sets no protective headers

- Severity: info
- Aspect: platform dependence, CORS, headers
- Where: `supabase/functions/payment-admin-test-return/index.ts:17-23`, `:62-75`
- Effective: yes (deployed, `verify_jwt = false`, `config.toml:117-118`)
- What is wrong: the page sends `text/HTML` so that the Supabase functions domain does not rewrite `text/html` to
  `text/plain` with a sandbox CSP, an anti-phishing control. It sets no `Content-Security-Policy`,
  `X-Content-Type-Options` or frame restriction of its own, sends `Access-Control-Allow-Origin: *`, and answers 200
  to every method. The content is a constant, so nothing is reflected and the page cannot be turned into a phishing
  page by its URL.
- Evidence: `:71` `'Content-Type': 'text/HTML; charset=utf-8',`; `cors.ts:3` `'Access-Control-Allow-Origin': '*'`;
  no `req.method` check besides `OPTIONS` at `:63`.
- How to reproduce or confirm: read the file; every path except `OPTIONS` reaches the one `return new Response(PAGE_BYTES, …)` at `:65`.
- Impact: none today. If the platform closes the cased-type gap, the admin sees raw source after a sandbox test (the
  test itself is unaffected, its result is read by `test_checkout_result`).
- Confidence: confirmed for the code; the platform behaviour is as the comment states, not verified.
- Suggested fix: add `default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'` and `nosniff`; limit to
  GET.
- Live step implied: a function deploy (§5) if changed.

## What I could not verify

- How the Supabase functions domain treats `text/HTML` today (needs a live request, not made).
- Whether Lazywait warnings ever carry customer data (needs a read of real `integration_sync_logs` responses; not
  done, Production is not read in this package).
- Which `Card_Type` values Lazywait expects.

## Reconciliation

Reconciled by a third reader who re-opened the code in the pinned tree (`fe53628`) and the current tree
(`auditcur3`, `50a2241`), and re-ran the helper probes locally (scratch copy of `posPaidFlag.ts` outside the repository,
removed afterwards). Neither read was accepted on its own word. Second-read ids are written without the leading `F-EFP-06-`,
so `S001` is `F-EFP-06-S001`.

| id                     | made by | outcome   | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ---------------------- | ------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-EFP-06-001           | first   | confirmed | `posPaidFlag.test.ts:121-125` uses a 16-digit string and `pad` of 2 000 characters; my probe gives `object 330`, so the 1 000 cut is never reached. `posWarnings` is byte-identical at the current tip (`posPaidFlag.ts:200-`); the second read's S008(c) overlaps only the caps. Still present.                                                                                                                                                                                             |
| F-EFP-06-002 / S008(a) | both    | confirmed | Probe: 10-digit and 9-digit values and a spaced 16-digit number and Arabic-Indic digits come back unchanged; 12-digit becomes `[digits]`. Severity differs (low vs info) and the examples differ (phone lengths vs spaced card number); effect agrees. I keep **low**: the repository treats 9+ digits as phone-shaped, but exposure needs real warnings and is unproven. Still present (`posPaidFlag.ts:205`).                                                                              |
| F-EFP-06-003 / S007    | both    | confirmed | `posPaidFlag.ts:79` ends one doc block and `:80` opens another; `:40` names only "payment-verify / payment-webhook" while `payment-test-config/index.ts:201` calls `verifyMoyasarAttempt`. The first read's part (b) has no counterpart in the second. Both low. Still present in the current tree (`posPaidFlag.ts:40`, adjacent blocks at `:82-113`).                                                                                                                                      |
| F-EFP-06-004 / S008(b) | both    | confirmed | Probe `posWarnings([{x:s,y:s}])` gives `[{"x":{"a":1},"y":"[cycle]"}]`. Info in both. Still present.                                                                                                                                                                                                                                                                                                                                                                                         |
| F-EFP-06-005           | first   | confirmed | `paymentWiring.test.ts:6-7` says Vitest cannot load the handlers; `__fixtures__/paymentRuntime.ts:64-67` imports `payment-initiate`, `payment-verify`, `payment-refund` and `payment-webhook`; `:963` and `:1035` test only a direct `.update(`; `moyasarVerify.ts:367` calls `finalize_checkout_session`. Still present (header unchanged, names at `:990`, `:1062`).                                                                                                                       |
| F-EFP-06-006           | first   | confirmed | Probe: `posCardType('master')` is `MASTER` while `posPaymentNames('master',…)` is `MASTERCARD`. Effect on Lazywait unknown, so it stays info. Still present (`posPaidFlag.ts` `posCardType` unchanged).                                                                                                                                                                                                                                                                                      |
| F-EFP-06-007 / S009    | both    | confirmed | `index.ts:71` `'Content-Type': 'text/HTML; charset=utf-8'`, `:63` only `OPTIONS` checked, `cors.ts:3` wildcard origin; `:47` heads the page "Test checkout complete" and `payment-test-config/index.ts:243-244` uses one URL for success and back. The two reads cover different halves (headers vs wording); both info. File identical at the current tip.                                                                                                                                  |
| F-EFP-06-S001          | second  | confirmed | `posPaidFlag.ts:53` returns `undefined` on `lookupFailed`; `lazywait-sync/index.ts:249` passes `Boolean(capturedPaymentRead.error)` and `grep` shows no other use of the error before send. Probe returns `undefined`. High fits section 3.3 ("uncommon but realistic condition", an order shown unpaid after a charge). **Fixed since the pinned commit: yes**, `posPaidLookupMustDefer` at `posPaidFlag.ts:65-82`, deferral at `lazywait-sync/index.ts:293-316`. Effective at the tip: no. |
| F-EFP-06-S002          | second  | confirmed | `moyasarVerify.ts:341-342` confirms a test attempt when the switch is on; pinned select at `lazywait-sync/index.ts:242` has no `mode`. **Partly fixed:** tip selects `mode` (`:277`) and prefixes `TEST - ` (`posPaidFlag.ts:129-163`), but `posIsPaidFlag` is unchanged, so `is_paid` is still sent. Medium stands for the pinned tree.                                                                                                                                                     |
| F-EFP-06-S003          | second  | confirmed | `paymentWiring.test.ts:440-446` counts the two RPC names only in `moyasarVerify.ts` and greps three handlers; any other file is unchecked. Identical at the tip (`:469-475`). Medium fits ("a missing test on a money path"). Still present.                                                                                                                                                                                                                                                 |
| F-EFP-06-S004          | second  | confirmed | Test reads only `20261003120000_moyasar_only_payments.sql` (`:763-764`); `20261012120000_cancelled_orders_guard.sql:506` redefines `begin_payment_attempt` and `:547` holds `v_order.total < 1.00`. Still present at the tip (`:793`).                                                                                                                                                                                                                                                       |
| F-EFP-06-S005          | second  | confirmed | `paymentWiring.test.ts:586` keeps only lines matching `/console\.\|return json\(/`, so a multi-line call's argument line is never checked. Same code at the tip (`:613-618`). Still present.                                                                                                                                                                                                                                                                                                 |
| F-EFP-06-S006          | second  | confirmed | `BRAND_NAMES` is a plain object (`posPaidFlag.ts:89`); probe: `posPaymentNames('constructor','creditcard')` gives `{}`, and with `applepay` gives `APPLE PAY - undefined`. Input is Moyasar's own `source.company`, so low. Still present (no `hasOwn` in the tip's file).                                                                                                                                                                                                                   |

No finding was refuted and none changed severity, so no "Refuted at reconciliation" lines were added above.

**What the disagreements say.** The two reads agree on the helper module's small defects (comments, cycle marker, digit masking, admin page) and
differ in where they looked past it. The first read stayed inside the files and found test-strength gaps in the `posWarnings`
suite and honesty problems in the test header, but treated the lookup-failure branch as the documented safe direction. The
second read followed `posIsPaidFlag` into its only caller and found that the "safe" direction is the harmful one for a card
order that was charged (S001, high, since fixed), and that a TEST-mode record is handed to the POS as an approved card payment
(S002, partly fixed). It also mutation-tested the structural pins in `paymentWiring.test.ts` and found that the confirmation-path
pin and the minimum-amount pin read less of the tree than their names say (S003, S004, S005). All six second-only
findings are real and stand under their `F-EFP-06-S` ids. The first-only findings (001, 005, 006) are also real. The pattern:
this package's weaknesses are claims that read wider than the code behind them, in comments and in the test pins, and the
one serious defect sat at the border with the worker, outside the package's own files, where only the second read looked.
The tip fixes S001 and half of S002; the test-pin and comment findings remain.

Not verified at reconciliation: the live `PAYMENT_ALLOW_TEST_CHECKOUT` value and deployed `lazywait-sync` version (no live reads), the
platform's handling of `text/HTML`, and what `Card_Type` value Lazywait expects. I did not re-run the mutation sets; I checked each
claim by reading the lines and re-running the pure-function probes.
