# EFP-02 findings: `supabase/functions/_shared/moyasar.test.ts`

Package file, read in full from disk at the pinned tree (blob recomputed with
`git hash-object`: `e1121dd75353…`, equal to `ledger.tsv`):
`supabase/functions/_shared/moyasar.test.ts`, lines 1-349, 350-699, 700-1026.

Method. Lenses §5.1 on every line, §5.4 (payments) for what the suite claims to
guard. The module under test, `supabase/functions/_shared/moyasar.ts` (EFP-03),
was read in full as context (not as its audit), and each of its 64 exports was
mapped to this suite and to the other `_shared` suites by a word-boundary grep
(the grep was first checked on a known positive: `checkPaymentBinding`, 19 hits
here). Executed locally only:

- `npx vitest run supabase/functions/_shared/moyasar.test.ts` in the worktree:
  1 file, 130 tests, all passed.
- A scratch copy of the tree (outside the repository; `node_modules` linked) to
  run mutants. Baseline on the copy: `npx vitest run supabase/functions/_shared`
  46 files, 1,232 tests, all passed. Mutant set fixed before running, 20
  mutants of `moyasar.ts`, each anchored to exactly one match:

| Mutant | Change                                                          | This suite | All `_shared` suites              |
| ------ | --------------------------------------------------------------- | ---------- | --------------------------------- |
| M01    | `isOrderAlreadyPaidByAnother` always false                      | survived   | killed (2 tests elsewhere)        |
| M02    | `isOrderAlreadyPaidByAnother` ignores the `P0001` code          | survived   | survived                          |
| M03    | binding drops `currencyMatch`                                   | killed     | killed                            |
| M04    | binding drops `hasId`                                           | killed     | killed                            |
| M05    | config drops the `key_mode_mismatch` refusal                    | killed     | killed                            |
| M06    | checkout URL allows a port                                      | killed     | killed                            |
| M07    | `authorized` mapped to paid                                     | killed     | killed                            |
| M08    | sanitiser keeps the cardholder name                             | killed     | killed                            |
| M09    | `closedInvoiceOutcome` ignores a settled payment                | killed     | killed                            |
| M10    | cancel confirmed on any close                                   | killed     | killed                            |
| M11    | `decideSessionVerify` uses `<` for the expiry boundary          | survived   | survived                          |
| M12    | `verifyAnswerStatus` passes `refunded` through                  | killed     | killed                            |
| M13    | preferred payment ignored in `selectInvoicePayment`             | killed     | killed                            |
| M14    | `verifyWebhookSecretToken` drops the blank-configured check     | survived   | survived (equivalent, see below)  |
| M15    | invoice expiry drops the margin                                 | killed     | killed                            |
| M16    | `matchesAnyWebhookSecret` drops the shared slot                 | killed     | killed                            |
| M17    | `timingSafeEqual` exits on first difference                     | survived   | survived (timing, not observable) |
| M18b   | blank mode-specific webhook secret falls back to the shared one | survived   | survived                          |
| M19    | `isGenuineConfirmation` drops the order link                    | killed     | killed                            |
| M20    | `isSessionLive` ignores expiry                                  | killed     | killed                            |

(M18 as first written mixed `??` and `||` and failed to compile; it was
replaced by M18b before being counted.) M14 is equivalent: with an empty
configured secret, an empty token is refused by the `if (!got)` check and any
other token by the length check in `timingSafeEqual`, so removing the guard
changes no result. M17 changes timing only, which a functional test cannot
observe.

- One further probe on the scratch copy, for F-EFP-02-001: the order-path
  `description` in `payment-initiate/index.ts:482` changed to interpolate
  `order.order_number`; `npx vitest run supabase/functions`: 1,273 tests, all
  passed.

Nothing live was touched. The scratch copy was outside the repository; the
worktree was not modified. No critical or high findings.

### F-EFP-02-001 The "never leaks the SM-… order number" test cannot fail for the defect it names

- Severity: low
- Aspect: tests, data (customer-visible text), truth of test names
- Where: `supabase/functions/_shared/moyasar.test.ts:213-218`; guard actually relied on: `supabase/functions/payment-initiate/index.ts:482`, `:558` (constant `description`), `:81` (order number not selected)
- Effective: yes (the suite runs in CI as part of `supabase/functions/**/*.test.ts`)
- What is wrong: the test passes a safe description itself (`buildInvoicePayload({ ...base, description: 'Spicy Meal order' })`) and checks that the serialised body has no `SM-\d`. `buildInvoicePayload` copies `description` through verbatim (`moyasar.ts:347`, `description: p.description,`), so the only way this test fails is if the builder invented the number itself. The defect the test names, the internal order number reaching Moyasar's hosted page (Issue #94), can only come from a caller, and no test pins the caller.
- Evidence: test lines 213-218 quoted above. Mutation on a scratch copy: `payment-initiate/index.ts:482` changed from `description: 'Spicy Meal order',` to a template interpolating `order.order_number`; every Edge Function suite still passed (1,273 tests). What does hold today is two caller-side facts: both call sites use the literal `'Spicy Meal order'` (`payment-initiate/index.ts:482`, `:558`), and `payment-initiate/index.ts:81` records that `order_number` is deliberately not selected, so an interpolation would print `undefined`, not the number.
- How to reproduce or confirm: on a scratch copy, make the change above and run `npx vitest run supabase/functions`; nothing fails.
- Impact: none today. A future edit to the description at the caller would not be caught by the test that appears to guard it; the real protection is a code comment and a column list.
- Confidence: confirmed (mutation run).
- Suggested fix: pin the property at the caller (a wiring test that the description passed to `createMoyasarInvoice` is a constant with no interpolation, and that `order_number` stays out of the select), or rename this test to what it checks.
- Live step implied: none.

### F-EFP-02-002 The closed-invoice test's comment says "declined or abandoned", but it pins an `authorized` hold as written off, against the module's own rule

- Severity: low
- Aspect: payments, tests, truth of comments
- Where: `supabase/functions/_shared/moyasar.test.ts:433-438`; behaviour in `supabase/functions/_shared/moyasar.ts:565-577` (`closedInvoiceOutcome`) and its use at `supabase/functions/_shared/moyasarVerify.ts:592-601`
- Effective: yes
- What is wrong: the comment reads "A declined card, or a 3-D Secure page abandoned half way, is not money held", but the loop it introduces is `['failed', 'initiated', 'authorized', 'voided']` and asserts an expired invoice carrying any of them is closed as `expired`. `authorized` is neither a decline nor an abandonment: the module says seeing it "is a reason to hold, not to feed an order to the kitchen" (comment above `mapMoyasarPaymentStatus`, `moyasar.ts:466-470`) and the reference says "a reason to hold, not to proceed" (`docs/integrations/Moyasar_API_Reference.md:351,358-360`). `closedInvoiceOutcome` only spares `paid`/`captured`, so `verifyMoyasarAttempt` marks such an attempt `failed` with `failure_code = 'invoice_expired'` and the message "Payment session expired" (`moyasarVerify.ts:592-599`). The same input is treated two ways: on an `initiated` invoice an `authorized` payment blocks abandonment (`abandonInvoiceVerdict` returns `in_progress`, test line 1000-1004), but on an `expired` invoice it is written off.
- Evidence: test line 435 `for (const status of ['failed', 'initiated', 'authorized', 'voided']) {` and line 436 `...toBe('expired')`; `moyasar.ts:567` `if (payments.some((p) => mapMoyasarPaymentStatus(p?.status).outcome === 'paid')) return null;`.
- How to reproduce or confirm: `closedInvoiceOutcome({ status: 'expired', payments: [{ status: 'authorized' }] })` returns `{ outcome: 'expired', … }` (asserted by the suite itself, which passes).
- Impact: reachable only if Moyasar ever reports `authorized` on an invoice payment, which the module says should not happen because no manual-capture invoice is placed. If it does, the attempt is closed as an ordinary expiry: the "something is configured differently" signal the module wants is not raised (no distinct failure code), and the customer's reserved funds depend on Moyasar releasing the authorisation. Whether Moyasar auto-voids an uncaptured invoice authorisation is not documented in the repository's reference: unknown.
- Confidence: confirmed for the code and the comment mismatch; the real-world reachability is suspected and would be settled by Moyasar's documentation on authorisation expiry for invoice payments.
- Suggested fix: decide whether `authorized` on a closed invoice should be closed or held for staff; give it its own failure code if closed, and correct the test comment to name the statuses it covers.
- Live step implied: a deploy of the payment functions if the behaviour changes (owner approval, §5; payment work is under the §6 freeze unless excepted).

### F-EFP-02-003 Three mutants of payment-path helpers survive every `_shared` suite

- Severity: low
- Aspect: tests, payments
- Where: `supabase/functions/_shared/moyasar.test.ts` (no case for `isOrderAlreadyPaidByAnother`; `:865-915` for `decideSessionVerify`; `:161-166` for webhook-secret precedence); code in `supabase/functions/_shared/moyasar.ts:1027-1031`, `:1106-1121`, `:246-257`
- Effective: yes
- What is wrong: three behaviours are not pinned by any test in `supabase/functions/_shared`:
  1. `isOrderAlreadyPaidByAnother` is never called by this suite. Its message half is pinned elsewhere (M01 killed by 2 tests in other suites), but its `P0001` code half is pinned nowhere (M02 survives everything). The caller turns a match into a recorded duplicate payment (`moyasarVerify.ts:479-485`).
  2. `decideSessionVerify` treats a session whose `expires_at` equals now as over (`expiresAt <= input.nowMs`). The suite's "over" fixture is `now - 1` (line 868), so `<` and `<=` are indistinguishable (M11 survives everything). `isSessionLive` does test the equal case (line 984), so the two helpers' agreement at the boundary is untested.
  3. The webhook-secret fallback uses `??`, so a blank mode-specific slot does not fall back to the shared slot; the comment says it falls back when the operator has not "configured one". No test covers a blank slot (M18b survives everything). See F-EFP-02-004 for why this is unreachable from the console today.
- Evidence: mutation table in this file's method section; `moyasar.ts:1029-1030` `return String(error.code ?? '') === 'P0001' && String(error.message ?? '').includes(ORDER_ALREADY_PAID_BY_ANOTHER);`; `moyasar.ts:1117` `|| (Number.isFinite(expiresAt) && expiresAt <= input.nowMs);`; test line 868 `const over = { ...open, sessionExpiresAt: new Date(now - 1).toISOString() };`.
- How to reproduce or confirm: on a scratch copy, apply M02, M11 or M18b from the table and run `npx vitest run supabase/functions/_shared`; all 1,232 tests pass.
- Impact: small. M02 matters only if some other error carried the same message text without `P0001`; only `confirm_order_payment` raises it. M11 shifts one millisecond. M18b is fail-closed (the provider reports `missing_webhook_secret`). The value of the finding is that these are on the payment path, where §3.3 asks for tests that can fail.
- Confidence: confirmed (mutation runs).
- Suggested fix: add direct cases for `isOrderAlreadyPaidByAnother` (right message with a different code, right code with a different message, null), an equal-instant case for `decideSessionVerify`, and a blank-slot case for the webhook secret once its intended behaviour is decided.
- Live step implied: none (tests only).

### F-EFP-02-004 The suite's base config uses a webhook-secret slot the admin console cannot write, and the fallback comment does not match the code

- Severity: info
- Aspect: tests, truth of comments, configuration
- Where: `supabase/functions/_shared/moyasar.test.ts:118-129` (fixture `sec` uses `moyasar_webhook_secret_token`); `supabase/functions/_shared/moyasar.ts:246-257`; `src/components/admin/IntegrationCard.tsx:59-66`, `:183-188`
- Effective: yes
- What is wrong: the fixture behind "resolves a complete test config" authenticates webhooks only through the shared slot `moyasar_webhook_secret_token`. The admin card offers only the two mode-specific slots (`IntegrationCard.tsx:65-66`) and sends only fields the admin typed with non-blank text (`:183-188`), so a console-configured gateway never has the shared slot and never has a blank mode-specific one. The production configuration shape is covered (lines 161-166 and 594-603), so this is a fixture-realism note rather than a gap. Separately, the comment at `moyasar.ts:246-250` says the shared value is used when no mode-specific secret is configured, while `??` falls back only on null/undefined (F-EFP-02-003 item 3).
- Evidence: test line 120 `const sec = { moyasar_test_secret_key: 'sk_test_abc', moyasar_webhook_secret_token: 'wh_secret' };`; `IntegrationCard.tsx:186` `if (v.trim() !== '') typed[k] = v;`.
- How to reproduce or confirm: read the cited lines.
- Impact: none today. A reader may take the shared slot to be the normal configuration.
- Confidence: confirmed.
- Suggested fix: base the fixture on a mode-specific slot; keep one case for the shared fallback; align the comment and the operator with each other.
- Live step implied: none.

## What could not be verified

- Whether the app strings this suite checks (`STRINGS.en`/`STRINGS.ar`) match the strings in installed builds: the suite says itself (lines 413-417) that the repository is a proxy for shipped builds. Unknown without the build artifacts.
- Whether Moyasar sends `payment_faild`, `payment_failed` or both, and whether it releases an `authorized` hold on an expired invoice: not in the repository's reference; needs Moyasar's documentation or a test-mode observation (F-EFP-02-002).
- Constant-time behaviour of `timingSafeEqual` (M17) cannot be shown by a functional test; it was checked by reading `moyasar.ts:159-164` only (XOR over every character, early return on length mismatch, which leaks length only).

## Reconciliation

Method. Every finding of both reads was re-checked against the pinned tree
(`auditplan`) and the current tree (`auditcur3`, `50a2241`). I rebuilt a scratch
copy of the tree outside the repository (`node_modules` linked), ran the whole
`supabase/functions` tree there (1,273 tests; the only failure,
`legacyKeyGuard.test.ts`, is an artefact of the partial copy and fails
identically with no mutation), and applied nine single-line mutants of
`moyasar.ts`, each anchored to exactly one match. Mutants M02, M11, M18b,
S001-M7 (delete the `a.length !== b.length` clause), S002-M19, S005-M21,
S005-M8, S005-M25 and S005-M20 all left the 130 tests of `moyasar.test.ts`
passing, and none was caught by any other Edge Function suite either (every
whole-tree run showed only the one artefact failure). Direct probes of the
pinned `moyasar.ts` gave the values the second read quoted. The test file is
byte-identical in the current tree (`diff` empty). No finding is refuted; no
severity is changed. Nothing is critical or high.

| id            | made by | outcome   | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------- | ------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-EFP-02-001  | first   | confirmed | `moyasar.test.ts:214` passes the safe description itself and `moyasar.ts:347` copies `description: p.description,` through. Callers use the literal `'Spicy Meal order'` (`payment-initiate/index.ts:482`, `:558`; `:560`, `:640` at the current tip) and `order_number` stays out of the select (`:81-82`). No other suite names the string. Still present.                                                                                                                                                                                                                                                                                                                 |
| F-EFP-02-002  | first   | confirmed | Test `:435` loops `['failed','initiated','authorized','voided']` under a comment about declines and abandonment. Probe: `closedInvoiceOutcome({status:'expired',payments:[{status:'authorized'}]})` is `expired`, while `abandonInvoiceVerdict` of an `initiated` invoice with an `authorized` payment is `in_progress`. Code unchanged at `moyasar.ts:565-577`. Still present.                                                                                                                                                                                                                                                                                              |
| F-EFP-02-003  | first   | confirmed | Re-ran M02 (drop the `P0001` check, `moyasar.ts:1029`), M11 (`<=` to `<`, `:1143` current) and M18b (`??` to `\|\|` on the shared slot, `:255` current): all three pass the whole `supabase/functions` tree. Rated low; see the note on severity below. Still present.                                                                                                                                                                                                                                                                                                                                                                                                       |
| F-EFP-02-004  | first   | confirmed | Fixture `moyasar.test.ts:120` uses only `moyasar_webhook_secret_token`; the admin card lists only the two mode-specific slots (`IntegrationCard.tsx:65-66`) and sends only non-blank typed values (`:190` at the current tip). The comment at `moyasar.ts:246-250` still says "when the operator has configured one" over a `??`. Still present.                                                                                                                                                                                                                                                                                                                             |
| F-EFP-02-S001 | second  | confirmed | Every unequal-length case in `:92-99` has the longer string first. S001-M7 on the scratch copy: 130 of 130 pass, and no other suite fails. The loop runs to `a.length` only (`moyasar.ts:161-163`), so `timingSafeEqual('', x)` would be `true` without the guard. Caller `payment-refund/index.ts:68` (same line at the tip) passes `req.headers.get('x-refund-secret') ?? ''` as `a`; no test mentions `x-refund-secret`. Medium is consistent with PLAN 3.3 ("a missing test on a money or access path"). Still present.                                                                                                                                                  |
| F-EFP-02-S002 | second  | confirmed | Probe of `moyasar.ts`: `invoiceCancelConfirmed({status:'canceled',payments:[{status:'initiated'}]})` is `true` (verdict `closed`), same for `authorized`; only `paid` gives `false`. Test `:1018-1025` is titled "with nothing in flight" and tries only `failed` and `paid`. S002-M19 (refuse on `initiated`) passes everything. Caller `payment-verify/index.ts:217` marks the attempt failed (same line at the tip). Code behaviour is confirmed; the money impact depends on what Moyasar does with an in-flight payment on a cancelled invoice, which is unknown, so medium stands as a wrong-behaviour/missing-test rating, not as a money-loss rating. Still present. |
| F-EFP-02-S003 | second  | confirmed | Pinned probe: `olderInvoiceVerdict` returns `ignore` for `finalize_failed` and `confirm_failed` (`moyasarVerify.ts:411`, `:491`), and the webhook retried only `stamp_failed`/`readback_failed` (`payment-webhook/index.ts:204-206`). Current tip: `isRetryableConfirmReason` (`moyasar.ts:1203`), `finalize_unknown` at `moyasarVerify.ts:440-441`, webhook `:325`, and `moyasarDuplicatePayment.test.ts:643-653` covers all four reasons. The old test (`:968-978`) still checks two. Fixed since the pinned commit: yes; the suite gap remains.                                                                                                                           |
| F-EFP-02-S004 | second  | confirmed | `45.55*100` is `4555`, `8.15*100` is `815`; `1.005*100`, `0.29*100`, `1.13*100` fall just under the whole number. Of two-decimal values 0.01-200.00, 1,145 fail `Math.trunc(v*100)` and none fail `Math.round`. The false example is at `moyasar.test.ts:25-31` and `moyasar.ts:72-76` (unchanged at the tip). The docblock at `:407-418` is about message keys and sits above `describe('closedInvoiceOutcome'`; `describe('message keys the app can show')` is at `:466`. Still present.                                                                                                                                                                                   |
| F-EFP-02-S005 | second  | confirmed | Four mutants applied and each passes all 130 tests and every other suite: `startsWith` to `includes` in `keyMatchesMode`, `''` expiry in `invoiceExpiryForAttempt`, the 200-character cap removed from the `source.message` of `sanitizeMoyasarPayment`, and the `!expected` guard removed from `verifyWebhookSecretToken`. Test file identical at the tip. The `!expected` mutant is the same mutation the first read called M14 and judged equivalent: both reads agree no result changes, the second adds that the stated protection is covered only by accident.                                                                                                         |

Overlaps worth stating. F-EFP-02-002 and F-EFP-02-S002 are two branches of the
same function (`closedInvoiceOutcome`): one for an `expired` invoice carrying an
`authorized` payment, the other for a `canceled` invoice carrying an `initiated`
or `authorized` payment. They are distinct findings with different callers and
both stand. The first read's M14 and the second read's M8 are one mutation and
one verdict. The first read's F-EFP-02-003 item 3 and F-EFP-02-004 and the
second read's S005 share no finding.

Severity note. The two reads rate "missing test on a payment path" differently:
the first read rated F-EFP-02-003 low, the second read rated S001 medium, and
PLAN 3.3 lists a missing test on a money or access path as medium. I kept both.
The three F-EFP-02-003 survivors are narrow (M02 needs another error carrying
the same message text, M11 moves one millisecond, M18b is fail-closed), while
S001 guards the only check that stands between an unauthenticated caller and
the refund function. If a single rule is wanted, F-EFP-02-003 item 1 (the
`P0001` half of the duplicate-payment test) is the one that comes closest to
medium.

What the disagreements say about the package. There are no refuted findings and
no disagreement on any fact; the reads differ in what they found, not in what
is true. The two reads used different mutant sets (20 and 27) with almost no
overlap in the lines they targeted, and each found survivors the other did not
(first: duplicate-payment error code, session-expiry boundary, blank
webhook slot; second: short-first string compare, in-flight payment on a
cancelled invoice, the 2 of 4 retry reasons, four weak assertions). That is
the signal for this package: a 1,026-line suite that reads as thorough and
passes 130 of 130 has a long tail of single-line mutants that no test notices,
and the number found grows with the number of mutants tried, so neither list
should be read as complete. The real findings the first read lacked are
F-EFP-02-S001 to F-EFP-02-S005, and they stand under those ids; the first
read's four findings all stand under theirs. The code defect behind S003 was
fixed after the pinned commit; the other eight findings are all present at the
current tip.

Could not verify. What Moyasar does with an in-flight payment on a cancelled
invoice, or with an `authorized` payment on an expired one (S002, F-EFP-02-002):
no network and the payment freeze, and the repository's reference does not say.
Whether the payment functions are deployed with the pinned `olderInvoiceVerdict`
behaviour (S003): repository-only reading cannot show it.
