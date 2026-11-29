# EFP-03 findings: `supabase/functions/_shared/moyasar.ts` and `moyasarDuplicatePayment.test.ts`

Package files, read in full from disk at the pinned tree. Blobs were recomputed
with `git hash-object` and equal `ledger.tsv` (`0eda02431...` and `cef47026d44a...`):

- `supabase/functions/_shared/moyasar.ts`, lines 1-300, 301-620, 621-905, 906-1186.
- `supabase/functions/_shared/moyasarDuplicatePayment.test.ts`, lines 1-280, 281-500, 501-710.

Method. I applied the §5.1 lenses to every line and the §5.4 payments lens to the module and to what the suite
claims to guard. I read each export against its callers:

- `payment-initiate/index.ts`, `payment-verify/index.ts`, `payment-webhook/index.ts`, `payment-refund/index.ts` and `payment-test-config/index.ts`;
- `_shared/moyasarVerify.ts`;
- `confirm_order_payment`, `begin_session_attempt` and `begin_payment_attempt` in `supabase/migrations/…_moyasar_only_payments.sql`;
- `finalize_checkout_session` in `supabase/migrations/…_checkout_sessions_hardening.sql`.

Everything was executed locally only:

- `npx vitest run supabase/functions/_shared/moyasarDuplicatePayment.test.ts supabase/functions/_shared/moyasar.test.ts`: 2 files, 158 tests, all passed. The duplicate suite alone has 28 tests.
- Two probe files in a scratch directory outside the repository, run with
  `npx vitest run --root <scratch>/efp03 --disableConsoleIntercept`. They imported the worktree modules and fixtures
  by absolute path. The worktree was not modified. Their outputs are quoted in the findings below.
- Mutation coverage of `moyasar.ts` comes from EFP-02 (20 mutants, `findings/EFP-02.md`). It was not repeated. Its
  three surviving mutants (M02, M11, M18b) are F-EFP-02-003 and are not raised again here.

What I confirmed, and did not raise as a finding:

- Amounts are converted to minor units here and nowhere inline: `toMinorUnits(45.55)` = 4555 and `toMinorUnits(1.005)`
  = 101, which is half-up on the decimal intent, as the comment at `:71-77` says.
- `amountsMatch` compares integers and refuses 0 (`:111`). The binding coerces a string `amount` with `Number()` and
  upper-cases the currency (`:950-951`).
- The amount the invoice carries is the caller's `amount` (`:345`). The callers pass the server-read order or session
  total (`payment-initiate/index.ts:429`, `:510`).
- Mode is bound through the attempt's stored mode. The webhook's `live` flag is compared only when it is present
  (`:952`, `:681`).
- The checkout-URL allowlist refuses look-alikes, credentials, ports and a trailing-dot host. The probe gave `null` for
  `https://moyasar.com./x` and for `https://evil.com\@checkout.moyasar.com/x`. It normalised `:443` and `http://...:80`.
- The webhook token check refuses a blank or unconfigured secret (`:648-651`). The comparison XORs every character and
  leaks only the length (`:159-163`).
- The sanitisers drop the BIN, the cardholder name, tokens and the payer IP (`:783-825`). The verification code goes
  only to `response` (`:756-757`). `integration_sync_logs` is staff-read only
  (`…_payments_and_sync.sql:62-66`).
- `ORDER_ALREADY_PAID_BY_ANOTHER` and P0001 match the effective `confirm_order_payment`, which decides under
  `for update` (`…_moyasar_only_payments.sql:2185`, `:2200-2202`).
- The 1.00 SAR floor in SQL matches `MOYASAR_MIN_INVOICE_MINOR_UNITS` (`…_moyasar_only_payments.sql:271`, `:386`).
- The module makes no POS call. `grep -n "console\.\|lazywait\|Deno\|fetch("` on `moyasar.ts` hits only comments
  (`:2`, `:144`, `:1015`). That grep was first checked on a known positive: `moyasarVerify.ts:72`, `moyasarFetch(`.

### F-EFP-03-001 A closed invoice writes off a payment still in flight, against three of the module's own comments

- Severity: medium
- Aspect: payments, correctness, concurrency, truth of comments
- Where: `supabase/functions/_shared/moyasar.ts:565-577` (`closedInvoiceOutcome`), `:602-607` (`abandonInvoiceVerdict`) and `:615-618` (`invoiceCancelConfirmed`). Callers: `supabase/functions/_shared/moyasarVerify.ts:592-601`, and `supabase/functions/payment-verify/index.ts:210-217`.
- Effective: yes
- What is wrong: `closedInvoiceOutcome` treats only a `paid` or `captured` payment as settled (`:567`). Any other
  payment on an `expired` or `canceled` invoice is written off. That includes `initiated`, which is a 3-D Secure
  challenge under way, and `authorized`, which holds funds. The verdict is used three ways:
  1. `verifyMoyasarAttempt` marks the attempt `failed`/`invoice_expired` and answers a terminal `expired`. Every app
     build clears the saved session on that answer (`pendingSession.ts:90`, `:103`).
  2. `abandonInvoiceVerdict` returns `closed` before it looks at the payments (`:603`). Its own comment says an
     `initiated` or `authorized` payment means `in_progress` and "the checkout must NOT be dropped" (`:591-594`).
  3. `invoiceCancelConfirmed` is documented as reading the cancel answer again "because a payment could have started
     between the read that judged it cancellable and the cancel" (`:610-613`). A payment that started in that window
     is `initiated`, and the function still returns true for it.

  The module also says, at `:1150-1152`, that "A payment made in time on the first invoice can settle after that
  invoice expired (a slow 3-D Secure), and the webhook then finalizes the session from it". If that is true, the
  newest attempt's invoice can be answered `expired` while its payment still settles. `validateAndConfirmMoyasarPayment`
  does not refuse a `failed` attempt: its writes use `.neq('status', 'paid')`. `finalize_checkout_session` accepts a
  session in `pending_payment` or `expired` (`…_checkout_sessions_hardening.sql`, function body line 32).
  The late webhook would therefore create a paid order for a checkout the app has already dropped. The app may by then
  have placed the same food as a cash order, or as a new card checkout. That is the double-order shape the comment at
  `:1153-1156` records from the 2026-11-12 review, reached through a different path.

- Evidence: `:567`
  `if (payments.some((p) => mapMoyasarPaymentStatus(p?.status).outcome === 'paid')) return null;` and `:603`
  `if (closedInvoiceOutcome(invoice)) return 'closed';`. The scratch probe printed `"cancelInflight": true`
  (`invoiceCancelConfirmed({status:'canceled',payments:[{status:'initiated'}]})`), `"cancelAuthorized": true`,
  `"abandonExpiredInit": "closed"`, `"abandonExpiredAuth": "closed"` and `"closedExpiredInit": {"outcome":"expired",...}`.
  The test named "a cancel counts only when its answer shows the invoice cancelled with nothing in flight"
  (`moyasar.test.ts:1018-1025`) has no in-flight case. `docs/integrations/Moyasar_API_Reference.md:685-687` lists the
  Moyasar behaviour as open question 13.
- How to reproduce or confirm: locally, call the three helpers with the invoices above and read the results. To settle
  reachability, open a TEST-mode invoice with a 5-minute expiry, start a 3-D Secure challenge just before
  `expired_at`, finish it after, and record the final payment and invoice status. The owner runs that in the sandbox.
- Impact: this needs Moyasar to settle, or keep holding, a payment that was in flight when its invoice closed. If it
  does, a customer can be charged for a checkout that the server has already answered as expired. The kitchen then gets
  two orders, or the customer pays twice; nothing marks the earlier payment as a duplicate to refund. If Moyasar never
  settles in that case, the only defect is the comments. This is high under §3.3 if open question 13 is answered yes.
- Confidence: suspected for the impact, which depends on Moyasar open question 13. The code behaviour is confirmed by the probe.
- Suggested fix: treat a closed invoice that carries any payment other than `failed` (and `voided` or `refunded`) as
  still open for verify and abandon. Keep the attempt `initiated` and answer `pending` while the session can still be
  paid. Make `invoiceCancelConfirmed` require that no non-failed payment is present. Settle open question 13 and record
  the answer. See F-EFP-02-002 for the `authorized` case in the tests.
- Live step implied: a deploy of payment-verify, payment-webhook and payment-initiate after the fix (§5), and a
  TEST-mode sandbox run to answer open question 13.

### F-EFP-03-002 A refused config resolution still returns the secret key, and most verify paths use it without checking `ok`

- Severity: low
- Aspect: payments, configuration, authorization
- Where: `supabase/functions/_shared/moyasar.ts:238-269` (`resolveMoyasarConfig`). Callers that gate on `.secretKey` and not on `.ok`: `supabase/functions/payment-verify/index.ts:203-209`, `:272-276`, `:341-345` and `:360-364`, and `supabase/functions/payment-webhook/index.ts:187-191`. Callers that gate on `.ok`: `payment-initiate/index.ts:331-335` and `payment-refund/index.ts:163-172`.
- Effective: yes
- What is wrong: the docstring calls the resolution "Fail-closed" (`:202-212`). It says a live key filed in the test
  slot must be refused "outright" (`:209-212`). The module header says "Nothing here logs or returns a secret"
  (`:3`). But every refusal spreads `...base`, which carries `secretKey` and `webhookSecret` (`:262-268`). So a result
  with `ok: false` can still hold the key. That happens for `disabled`, `not_moyasar`, `key_mode_mismatch` and
  `missing_webhook_secret`. payment-refund names this trap and gates on `.ok`. Five verify and webhook call sites do
  not. They retrieve invoices, confirm payments, and on the abandon path cancel invoices with a key that the resolver
  has refused.
- Evidence: `:264`
  `if (!enabled) return { ok: false, reason: 'disabled', ...base };`, and `:267`
  `if (!keyMatchesMode(secretKey, mode, 'secret')) return { ok: false, reason: 'key_mode_mismatch', ...base };`.
  `payment-refund/index.ts:163-166`:
  "Gate on `.ok`, not on `.secretKey`. resolveMoyasarConfig() reads the key slot before it decides, so `.secretKey`
  can be non-empty for a key filed under the wrong mode". `payment-verify/index.ts:209`:
  `if (!m.secretKey) return keep('no_key');`.
- How to reproduce or confirm: call
  `resolveMoyasarConfig(false, 'moyasar', {mode:'test'}, {moyasar_test_secret_key:'sk_test_x', moyasar_test_webhook_secret_token:'w'})`.
  It returns `ok: false, reason: 'disabled', secretKey: 'sk_test_x'`.
- Impact: turning the payment row off does not stop verify, webhook confirmation or cancelling an invoice on abandon
  for existing attempts. A key in the wrong slot is still used for those calls. That may be intended, because
  confirming money already taken after a switch-off is desirable. It is not documented as a choice, and it differs
  between callers. In practice the harm is small: Moyasar's namespaces are disjoint, so a mismatched key gets a 404,
  which answers `pending`. The finding is that the fail-closed contract lives in each caller, not in this module.
- Confidence: confirmed (code read and probe). Whether verify after switch-off is intended is unknown: neither
  `docs/PAYMENTS.md` nor the callers say so.
- Suggested fix: return empty `secretKey` and `webhookSecret` on refusal, plus a separate flag for "the key may be used
  to verify existing attempts". Or record the intended verify-after-disable behaviour and make all callers gate the same
  way.
- Live step implied: a deploy of the payment functions if the code changes (§5). An owner decision on whether a
  switched-off gateway may still confirm.

### F-EFP-03-003 Three comments in `moyasar.ts` claim more than the code does

- Severity: low
- Aspect: truth of comments
- Where: `supabase/functions/_shared/moyasar.ts:443-453` (`isAdminTestInvoice`), `:246-257` (webhook-secret fallback) and `:3` (module header)
- Effective: yes
- What is wrong:
  1. `isAdminTestInvoice` says it is "Recognised by our own metadata so the webhook can ignore it and never touch
     order or payment state". The webhook applies it to the PAYMENT and says so itself:
     `payment-webhook/index.ts:136-145` reads "this will usually not fire. What actually keeps an admin test payment
     away from order state is that no `payment_records` row exists for it". The module comment states the defence that
     the caller calls defence in depth.
  2. The fallback comment (`:246-250`) says a mode-specific secret is preferred "when the operator has configured one".
     The code uses `??`, so a blank configured slot does not fall back. This is fail-closed, and the console cannot
     produce it today (F-EFP-02-003 item 3, F-EFP-02-004). It is listed here because this package owns the code.
  3. The header (`:3`) says nothing here "returns a secret". `resolveMoyasarConfig` returns `secretKey` and
     `webhookSecret` (F-EFP-03-002).
- Evidence: the quoted lines.
- How to reproduce or confirm: read `moyasar.ts:443-453` beside `payment-webhook/index.ts:136-152`. Read `:251-257`
  beside `IntegrationCard.tsx:183-188`.
- Impact: a reader may count on the metadata check as the admin-test barrier, or take the fallback to cover a blank
  slot. Neither leads to a harmful action today.
- Confidence: confirmed.
- Suggested fix: reword the three comments to match the code and the webhook's own account.
- Live step implied: none.

### F-EFP-03-004 The "collision with a PAID row" test leaves its result unasserted, and the result names the genuine payment a duplicate

- Severity: low
- Aspect: tests, payments
- Where: `supabase/functions/_shared/moyasarDuplicatePayment.test.ts:689-709`
- Effective: yes
- What is wrong: the case calls `validateAndConfirmMoyasarPayment` for `pay_TWO`, the payment that paid the order. It
  asserts only that the paid row is unchanged (`:708`). It does not check the returned result, the extra paid row
  `pay_X` that it inserts (`:695-702`), or the sync log. A probe that reproduced the fixture exactly got
  `{"outcome":"failed","paid":false,"reason":"duplicate_payment"}` for the genuine payment, with no row changed and no
  duplicate log written. The suite's own header (`:20-22`) says a genuine payment "must all still come back paid. A
  false duplicate is money taken and an order refused." The fixture is unreachable in Production in two ways: an
  attempt id `not-this-row` that exists nowhere, and two paid rows on one order. `confirm_order_payment` prevents the
  second, although no unique index forbids it (only `payment_records_provider_ref_idx`, `_one_active_idx` and
  `_one_active_session_idx` exist). So nothing here shows a live defect. The case just cannot fail if a code change
  starts reporting genuine payments as duplicates on this path.
- Evidence: the probe printed
  `{"logs":[],"r":{"outcome":"failed","paid":false,"reason":"duplicate_payment","orderId":"00000000-..."},"rows":[["pay_ONE","failed","expired"],["pay_TWO","paid",null],["pay_X","paid",null]]}`.
  Without the `pay_X` row the same stale call returned `{"outcome":"pending","paid":false,"reason":"stamp_failed"}`.
- How to reproduce or confirm: copy lines 589-623 and 689-707 into a scratch test that imports the fixtures by
  absolute path, and log the return value.
- Impact: small. The weakness is the assertion, on the payment path where §3.3 asks for tests that can fail.
- Confidence: confirmed (probe).
- Suggested fix: assert the result the case expects, build the fixture from a state Production can reach, and assert
  that `pay_X` and the log are unchanged.
- Live step implied: none.

### F-EFP-03-005 `selectInvoicePayment` orders by a string compare of `created_at`, which misorders mixed precision

- Severity: info
- Aspect: correctness, time
- Where: `supabase/functions/_shared/moyasar.ts:993-996`
- Effective: yes
- What is wrong: when nothing is settled, the "most recent" payment is chosen with
  `String(b?.created_at).localeCompare(String(a?.created_at))`. The ISO strings `...T00:00:01Z` and `...T00:00:01.5Z`
  compare `Z` against `.`, so the earlier one sorts as newer. The probe picked `c` (`...01Z`) over `b` (`...01.5Z`).
- Evidence: the probe output `"sel": {"id":"c","status":"failed","created_at":"2026-01-01T00:00:01Z"}`.
- How to reproduce or confirm: the probe described in the method section.
- Impact: none expected. Moyasar's examples use one fixed precision, and the choice only decides which non-settled
  payment's status and message are reported. It never decides confirmation.
- Confidence: confirmed for mixed precision. Unknown whether Moyasar ever mixes precision.
- Suggested fix: compare `Date.parse` values.
- Live step implied: none.

### F-EFP-03-006 Dead and duplicated helpers: `paymentFailureMessage` is unused, and `timingSafeEqual` exists four times

- Severity: info
- Aspect: dead and duplicate code
- Where: `supabase/functions/_shared/moyasar.ts:859-864` and `:159-164`. The other copies are `supabase/functions/_shared/authHook.ts:58`, `lazywait.ts:1049` and `whatsapp.ts:156`.
- Effective: yes
- What is wrong: `git grep -lw paymentFailureMessage` finds only `moyasar.ts`, `moyasar.test.ts` and
  `paymentWiring.test.ts`. The last one asserts that the confirm path does NOT use it (`:841`). The grep was first
  checked on a known positive: `git grep -lw mapMoyasarInvoiceStatus` finds its two production callers. The constant-
  time compare has four copies. Three are byte-identical. The `moyasar.ts` copy adds a type check (md5 of the six-line
  bodies: three equal, one different).
- Evidence: the commands above.
- How to reproduce or confirm: run the greps.
- Impact: none. A future fix to one copy will not reach the others.
- Confidence: confirmed.
- Suggested fix: remove the unused export, or keep it and say why. Share one compare helper.
- Live step implied: none.

## What could not be verified

- Moyasar's behaviour for a payment in flight when its invoice expires or is cancelled (open question 13), which
  decides F-EFP-03-001's severity. The repository does not establish it. Settling it needs a TEST sandbox run by the
  owner.
- Whether Production's `integration_sync_logs` or `payment_records` hold any case of F-EFP-03-001 (an
  `invoice_expired` or `invoice_canceled` attempt whose invoice later held a paid payment). That needs a §7.2 read of
  aggregates, which this package may not make.
- Whether verify after switch-off is intended (F-EFP-03-002). No document says.
- The local Postgres template was not needed: both files are TypeScript, and no SQL was executed. The SQL cited was
  read, not run.
- The comment that Production "already stores `moyasar_test_publishable_key`" (`:237`) is a live claim. It is not
  checked here.

## Reconciliation

Reconciled by a third reader. I opened the pinned tree (`auditplan`) and the current tree (`auditcur3`, 50a2241) and
checked every finding against the code, not against either reader's account. Where a probe was needed I ran one in a
scratch copy outside the repository: the duplicate-payment suite with its return value logged, and a Node run of
`selectInvoicePayment` and `timingSafeEqual`. Nothing in the repository was changed. No finding is refuted, so no
"Refuted at reconciliation" line was added above.

Counts: found by both readers 2 (001 with S002, and the dead export in 006 with S003); first read only 4 (002, 003,
004, 005, plus the `timingSafeEqual` half of 006); second read only 3 (S001, S004, S005); refuted 0.

| id            | made by                                                                                                         | outcome                                     | evidence (pinned tree; current tree 50a2241 in brackets)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F-EFP-03-001  | both (second: S002)                                                                                             | confirmed, medium both                      | `moyasar.ts:567` returns null only for `paid`/`captured`, and `mapMoyasarPaymentStatus` maps `initiated` and `authorized` to `pending` (`:474-486`), so `:603` `if (closedInvoiceOutcome(invoice)) return 'closed';` fires with a payment in flight. Callers `moyasarVerify.ts:592-601`, `payment-verify/index.ts:210-217`. [Still present: `moyasar.ts:565-618` byte-identical.]                                                                                                                                                                                                                                                                                                                                                                                                    |
| F-EFP-03-002  | first only                                                                                                      | confirmed, low                              | `moyasar.ts:264` `if (!enabled) return { ok: false, reason: 'disabled', ...base };` and `:267`; `base` holds `secretKey`. `payment-verify/index.ts:207`, `:276`, `:345`, `:364` and `payment-webhook/index.ts:191` test `.secretKey`; `payment-initiate/index.ts:336` and `payment-refund/index.ts:171` test `.ok`. [Still present: verify lines unchanged, webhook now `:300`.]                                                                                                                                                                                                                                                                                                                                                                                                     |
| F-EFP-03-003  | first only                                                                                                      | confirmed, low                              | `moyasar.ts:443-446` says the check lets the webhook "never touch order or payment state"; `payment-webhook/index.ts:136-145` says it "will usually not fire" and is "defence in depth, not the defence". `:251-257` uses `??`, so a blank configured slot does not fall back. `:3` says nothing "returns a secret". [Still present: `payment-webhook/index.ts:214` and the module comments unchanged.]                                                                                                                                                                                                                                                                                                                                                                              |
| F-EFP-03-004  | first only                                                                                                      | confirmed, low                              | Re-run in a scratch copy with the return value logged: `PROBE {"r":{"outcome":"failed","paid":false,"reason":"duplicate_payment"}}` for the genuine `pay_TWO`, and the test still passes, so it asserts only `:708`. [Still present: the case at `moyasarDuplicatePayment.test.ts:767-786` is unchanged.]                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| F-EFP-03-005  | first only                                                                                                      | confirmed, info                             | Run: mixed-precision `...01.5Z` and `...01Z` payments return `c` (`...01Z`). Same sort at `moyasar.ts:994-995`. Note: the reported payment's status feeds the outcome (`moyasarVerify.ts:606-607`), so a misorder could answer failed for pending, not only change a message. It still needs mixed precision, which is unproven. [Still present, unchanged.]                                                                                                                                                                                                                                                                                                                                                                                                                         |
| F-EFP-03-006  | both for the dead export (second: S003); first only for the `timingSafeEqual` copies                            | confirmed; upgraded info to low             | `grep -rlw paymentFailureMessage` finds only `moyasar.ts`, `moyasar.test.ts` and `paymentWiring.test.ts` (`:841` asserts it is not used). The `timingSafeEqual` copy bodies hash `32d46a17...` in `authHook.ts`, `lazywait.ts` and `whatsapp.ts`, and `05bb8458...` in `moyasar.ts`. PLAN 3.3 lists dead code under low, so I raised it. [Still present; `lazywait.ts` copy now at `:1090`.]                                                                                                                                                                                                                                                                                                                                                                                         |
| F-EFP-03-S001 | second only                                                                                                     | confirmed, high                             | `moyasarVerify.ts:402-411` and `:481-491` return `{outcome:'failed', reason:'finalize_failed'/'confirm_failed'}` for any `error`; `payment-webhook/index.ts:204-210` retries only `stamp_failed` and `readback_failed`, else answers 200; `moyasar.ts:1177` has the same two-reason set; `verifyAnswerStatus` (`:1137-1141`) passes `failed` through and `:1145` makes it terminal for every shipped build. The test at `moyasarDuplicatePayment.test.ts:593-595` pins it. [Fixed since the pinned commit: yes. `moyasar.ts:1034-1059` adds `isDeliberateRefusal` and `isRetryableConfirmReason`; `moyasarVerify.ts:440-441` and `:522-523` answer pending for a non-refusal; webhook `:325` and `moyasar.ts:1203` use the set. Whether the deployed functions carry it is unknown.] |
| F-EFP-03-S002 | both (first: 001)                                                                                               | confirmed, medium both                      | Same code as 001. The readers agree on severity and on the behaviour; they differ on impact (see below).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| F-EFP-03-S003 | both for the dead export (first: 006)                                                                           | confirmed, low                              | `moyasar.ts:853-858` calls the result "A short, customer-safe reason" and the body returns `source.message` cut to 200 characters (`:859-864`). Not called outside tests. [Still present at `:855-862`, no non-test caller.]                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| F-EFP-03-S004 | second only                                                                                                     | confirmed behaviour; downgraded low to info | `selectInvoicePayment({payments:[{id:'a'},{id:'b'}]})` returns `a`. But the comment at `:993` already says "falling back to array order", so it does not contradict the code, and `created_at` is a documented payment field (`Moyasar_API_Reference.md:397`). Whether Moyasar lists oldest first is undocumented. Same lines as 005, a different defect; both stand. [Still present, unchanged.]                                                                                                                                                                                                                                                                                                                                                                                    |
| F-EFP-03-S005 | second only (the first read recorded the length leak as a confirmed property, `:159-163`, and did not raise it) | confirmed, info                             | `moyasar.ts:160` returns false on `a.length !== b.length` before comparing; `timingSafeEqual('ab','abc')` is false. The comparison over equal lengths is constant time. Leak is the token length only. [Still present at `:159-160`.]                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

Disagreements. Severity: 001 and S002 agree (medium). The first reader called dead code info and the second called it
low; I used the PLAN 3.3 table and made 006 low. The second reader rated the repeated sort expression low; I made S004
info because its comment claim does not hold. Impact: for 001 and S002 the readers describe different results of the
same code. The first says a late payment finalizes a session the app already dropped, giving a second paid order. The
second says the late payment is recovered by the duplicate-recording design and costs a confusing "expired" screen
and perhaps a manual refund. The code supports the first reader's mechanism on the verify path:
`validateAndConfirmMoyasarPayment` does not refuse a `failed` attempt (its writes use `.neq('status', 'paid')`, `moyasarVerify.ts:325`),
and `finalize_checkout_session` accepts `pending_payment` and `expired` sessions
(`20260712170000_checkout_sessions_hardening.sql:344`). On the cancel-on-cart-change path the replaced session may be
refused instead, which leaves money taken and no order. Which one happens depends on Moyasar open question 13, so I
keep the shared medium and do not upgrade it.

Findings the first read lacked, which stand under their own ids: F-EFP-03-S001 (high; fixed in the current tree),
F-EFP-03-S004 (info after my downgrade) and F-EFP-03-S005 (info). F-EFP-03-S001 matters most. The first reader read
the very test that pins it (`moyasarDuplicatePayment.test.ts:593-595`) and still treated it as intended behaviour.
Findings the second read lacked: F-EFP-03-002 (the refused-config contract), 003 (comments that overstate the code), 004
(the unasserted result in the PAID-collision test) and the `timingSafeEqual` duplication in 006.

What this says about the package. The two reads were complementary, not repeated. The first read tested each helper
against its own comments and its own header claims, and so found the contract and truth-of-comment problems. The second
read followed error classes through the callers, and so found the retry gap that decides whether paid money gets an
order. Neither alone covered the package. Both reached the closed-invoice defect independently, which suggests that
area is well covered, and neither found a defect in amount handling, mode binding, URL allowlisting or webhook-token
handling. Nothing was refuted, so the readers' claims were reliable where I could re-run them. The one point I could
not settle is Moyasar's behaviour for a payment in flight at invoice expiry (open question 13), which still decides
the true weight of 001 and S002.
