# EFA-01 findings: Edge Functions shared core (auth hook, API keys, admin gate, account-deletion decisions, CORS) and the functions README

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object`, all equal to `ledger.tsv`):
`supabase/functions/README.md` (1-143), `_shared/accountDeletion.test.ts`
(1-143), `_shared/accountDeletion.ts` (1-172), `_shared/adminAuth.test.ts`
(1-114), `_shared/adminAuth.ts` (1-129), `_shared/adminAuthWiring.test.ts`
(1-268), `_shared/apiKeys.test.ts` (1-177), `_shared/apiKeys.ts` (1-148),
`_shared/auditTrailWiring.test.ts` (1-158), `_shared/authHook.test.ts` (1-109),
`_shared/authHook.ts` (1-170), `_shared/cors.ts` (1-13).

Method. Lenses §5.1 on every line and §5.4. Callers of each shared module were
read at the call sites named in the notes (they belong to other packages and
were not audited here). Executed locally only:

- `npx vitest run` on the six test files in this package: 6 files, 112 tests,
  all passed.
- Scratch copies of `accountDeletion.ts` and `authHook.ts` run under
  `node --experimental-strip-types` to probe edge inputs (outputs quoted
  below).
- Two clones of `sma_chain_template` (`audit_efa_01_1`, `audit_efa_01_2`, both
  dropped afterwards) to perform `is_admin()` as `authenticated` and `anon`.
  The harness replaces `jwt_has_aal2()` with `select true`, so in the second
  clone it was recreated from `20260810142000_staff_mfa_aal2.sql:23-30` before
  the probe.

Nothing live was touched. No critical or high findings.

### F-EFA-01-001 Account deletion never clears the financial blocker for a customer who holds a cancelled, unpaid online order

- Severity: medium
- Aspect: account deletion, data rights, state machines
- Where: `supabase/functions/account-delete-process/index.ts:112-113` (the count); `supabase/functions/_shared/accountDeletion.ts:34` (the contract it documents) and `:60` (the classification); `supabase/functions/account-delete-process/index.ts:27,121-123` (the 30-day escalation)
- Effective: yes (the code that runs in `account-delete-process`; this package owns the shared half, the query is in another EFA package)
- What is wrong: the "pending online order" blocker counts `orders` with `payment_method = 'online'` and `payment_status = 'pending'` and no condition on `orders.status`. `payment_status` has only two values, `pending` and `paid` (`supabase/migrations/20260707120000_extensions_enums_helpers.sql:23`, never extended: a search for `set payment_status = '<value>'` across all migrations finds only `'paid'`, 5 times). So a cancelled online order that was never paid stays `pending` for ever, `classifyBlockers` returns `financial` on every run, the request waits in `waiting_for_financial_process`, and after 30 days it moves to `manual_review` with reason `blocked_financial_over_sla`. The helper's own comment, "online orders still awaiting payment", is not what the query selects: a cancelled order is not awaiting payment, and since `20261012120000` `begin_payment_attempt` refuses to open an invoice for one (`supabase/migrations/20261012120000_cancelled_orders_guard.sql:49-53`).
- Evidence: `account-delete-process/index.ts:112-113`: `countOrThrow(admin.from('orders').select('id', { count: 'exact', head: true }) .eq('customer_id', userId).eq('payment_method', 'online').eq('payment_status', 'pending')),`. `accountDeletion.ts:60`: `if (n(c.pendingOnlineOrders) > 0 || n(c.pendingCheckoutSessions) > 0) return 'financial';`. The repository's own record of live state: "Three cancelled online orders from 2026-07-12 are still unpaid (live, read 2026-11-14)" (`20261012120000_cancelled_orders_guard.sql:18-20`) and "3 unpaid online orders (cancelled) on 1 account" (`docs/readiness/20261113-card-payments-gaps.md:159`, gap PG-23, which names this exact cause and is still open at the pinned commit).
- How to reproduce or confirm: on a local stack, create a customer with one order `payment_method='online'`, `payment_status='pending'`, `status='cancelled'`, enqueue a deletion request and run `account-delete-process`: the row moves to `waiting_for_financial_process` with `next_attempt_at` six hours out, and repeats. Not executed here, because the processor is a Deno handler and no local Edge runtime is set up; the decision itself is the pure function above.
- Impact: the customer whose account holds those three orders, and any future customer with a cancelled unpaid card order, cannot complete self-service deletion; it takes 30 days and then a person. The app tells the customer the deletion completes automatically (`docs/readiness/20261113-card-payments-gaps.md:159` quotes `strings.ts:336`). The broader active-order blocker in PG-23 (orders never reach `delivered`) has the same effect and is larger; this finding is the part that card payment adds and the part a status filter would fix.
- Confidence: confirmed in code; the live count is the repository's recorded read, not re-measured here (no live access).
- Suggested fix: count only online pending orders that are not `cancelled` (and, if the intent is "a payment could still arrive", only those with an open payment attempt); add a test case for a cancelled unpaid online order.
- Live step implied: deploy of `account-delete-process` after the change (owner approval, §5).

### F-EFA-01-002 `classifyBlockers` treats any count it cannot read as zero, so an unreadable count means "safe to delete"

- Severity: low
- Aspect: account deletion, failure handling, inputs
- Where: `supabase/functions/_shared/accountDeletion.ts:51` (`n`), `:58-61` (`classifyBlockers`); pinned as intended by `supabase/functions/_shared/accountDeletion.test.ts:36-38`
- Effective: yes, but not reachable from today's caller
- What is wrong: `const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0)` maps `NaN`, `Infinity`, `null`, `undefined` and any string to 0. `classifyBlockers` then returns `'none'`, which the caller reads as "proceed to anonymisation and delete the Auth user". For an irreversible step the safe reading of an unknown count is "blocked", not "no blocker". The test names this "ignores negative / NaN noise defensively".
- Evidence: scratch run of the file's own code: `Infinity active -> none`, `string "2" active -> none`.
- How to reproduce or confirm: `classifyBlockers({ activeOrders: '2' as any, pendingOnlineOrders: 0, pendingCheckoutSessions: 0 })` returns `'none'`.
- Impact: none today. The only caller passes values from `countOrThrow` (`account-delete-process/index.ts:54-57`), which throws on a query error and otherwise returns supabase-js's numeric `count ?? 0`. A future caller that passes a string (for example a count read from JSON or a `bigint` column) would delete an account with an active order.
- Confidence: confirmed for the mechanism; unreachable through the current caller.
- Suggested fix: treat a non-finite or non-number count as a blocker (or throw), and change the NaN test to expect that.
- Live step implied: none until deployed with another change.

### F-EFA-01-003 `verifyStandardWebhook` claims to fail closed on oversized input, and nothing bounds the body

- Severity: low
- Aspect: truth of comments, inputs
- Where: `supabase/functions/_shared/authHook.ts:99-102`; caller `supabase/functions/auth-send-sms-whatsapp/index.ts:40` (`const raw = await req.text();`, before verification at `:59`)
- Effective: yes
- What is wrong: the doc comment says the verifier "Fails closed on any missing/oversized/mis-shaped input". There is no size check in the function (lines 103-141 test presence, secret, timestamp and signature only), and its only caller reads the whole body unbounded before calling it. The function is `verify_jwt = false` (`supabase/config.toml:71-72`), so anyone can send it a large body and have it HMACed.
- Evidence: the lines cited; a search for `length` in `authHook.ts` finds only base64 loops (`:31-39`), the string compare (`:59-61`), the prefix slice (`:74`) and the empty-key check (`:125`), none on `rawBody`.
- How to reproduce or confirm: read `authHook.ts:103-141`; no branch inspects `rawBody.length`.
- Impact: the comment overstates a control. The practical exposure is bounded by the Edge runtime's own request-size limit (not verified here) and is CPU cost only; an unsigned body is still refused.
- Confidence: confirmed.
- Suggested fix: either add a body-size cap (the hook body is a few hundred bytes) in the caller before `req.text()` finishes, or remove "oversized" from the comment.
- Live step implied: deploy of `auth-send-sms-whatsapp` if a cap is added.

### F-EFA-01-004 The hook verifier ignores the signature's version tag and keeps no memory of `webhook-id`

- Severity: info
- Aspect: authentication, replay
- Where: `supabase/functions/_shared/authHook.ts:133-139` (version tag), `:115-120` (replay window only)
- Effective: yes
- What is wrong: Standard Webhooks defines `v1,<sig>` for the symmetric scheme. The loop drops everything up to the first comma and also accepts a bare signature, so `v2,<sig>`, `x,<sig>` and `<sig>` all pass when the HMAC is right. A captured, validly signed request can be replayed for up to 300 seconds, because `webhook-id` is signed but never recorded.
- Evidence: scratch run with a correct HMAC: `v1, true`, `v2, true`, bare `true`, `x,5 true`; a timestamp with surrounding spaces also passes (`padded ts true`) because it is inside the signed content and `Number()` of a space-padded seconds value is finite.
- How to reproduce or confirm: the scratch probe described in the method section.
- Impact: none found. Every accepted variant still needs the secret, and a replay re-sends the same Auth-generated OTP to the same phone, which the per-phone send budget in `auth-send-sms-whatsapp` (other package) also limits. Recorded so the second reader does not have to rediscover it.
- Confidence: confirmed.
- Suggested fix: optional: require the `v1,` tag; optionally refuse a repeated `webhook-id` inside the tolerance window.
- Live step implied: none.

### F-EFA-01-005 `supabase/functions/README.md` is stale on three points an operator would act on

- Severity: low
- Aspect: documentation, truth of claims
- Where: `supabase/functions/README.md:17-61` (inventory), `:73` (refund scheduling), `:77` (migration prerequisites)
- Effective: yes (the document as it stands at the pinned commit)
- What is wrong: (1) the "Current function inventory" lists 21 of the 24 functions; `staff-accounts`, `operations-alert-dispatch` and `admin-push-dispatch` are absent, though all three have a `[functions.*]` entry in `supabase/config.toml` (`:83`, `:138`, `:149`) and an `index.ts`. (2) `:73` says automated refund scheduling, the `payment-refund-worker` cron job, "is off"; `docs/PAYMENTS.md:709-711` records it switched on 2026-11-19 at 04:47 UTC on the owner's approval. (3) `:77` says the payment functions "need two migrations, applied in this order ... before any of them is deployed", in the present tense; `docs/PAYMENTS.md:52-55` records all three payment migrations applied and all seven functions deployed on 2026-11-13.
- Evidence: `ls supabase/functions/` lists 24 function directories plus `_shared`; the README tables name 4 + 5 + 3 + 2 + 7 = 21. Quotes as cited above.
- How to reproduce or confirm: compare the README tables with `grep -n '^\[functions\.' supabase/config.toml`.
- Impact: a reader of the README (the function directory's own index) would not know a staff-account or admin web-push function exists, and would believe a cancelled paid card order is not refunded automatically, which can lead to a manual refund on top of the automatic one. Both `PAYMENTS.md` statements are themselves repository claims; the live cron state was not read.
- Confidence: confirmed against the other documents; live state unknown.
- Suggested fix: add the three functions, mark the refund job's current state with a date, and move the migration-order paragraph into history.
- Live step implied: none.

### F-EFA-01-006 `adminAuth.ts` header names a payment call that no longer exists and cites the wrong line

- Severity: low
- Aspect: truth of comments
- Where: `supabase/functions/_shared/adminAuth.ts:17-23`
- Effective: yes (the comment as it stands at the pinned commit; no runtime effect)
- What is wrong: the header says `payment-test-config`'s `verify_order` action "reaches `validateAndConfirmTapCharge`" and that the function "calls `decideAdminAuthorization` at index.ts:73". Tap was removed: `validateAndConfirmTapCharge` appears nowhere in the tree except this comment and a test that asserts its absence (`supabase/functions/_shared/paymentWiring.test.ts:110`, the known positive for the search). The call is at `supabase/functions/payment-test-config/index.ts:72`. The action now calls `verifyMoyasarAttempt` (pinned by `adminAuthWiring.test.ts:253`).
- Evidence: `grep -rn validateAndConfirmTapCharge` returns exactly those two lines; `grep -n decideAdminAuthorization supabase/functions/payment-test-config/index.ts` returns lines 2 and 72.
- How to reproduce or confirm: the two searches above.
- Impact: a reviewer following the comment looks for a Tap path that is gone. The security point the comment makes (that action can write payment state on real orders) still holds for the Moyasar call.
- Confidence: confirmed.
- Suggested fix: name the Moyasar call and drop the line number.
- Live step implied: none.

### F-EFA-01-007 `lazywait-catalog`'s admin gate is pinned by no test

- Severity: low
- Aspect: tests, authorization
- Where: `supabase/functions/lazywait-catalog/index.ts:34-39`; `supabase/functions/_shared/adminAuthWiring.test.ts:22-26` (the function list it covers)
- Effective: yes
- What is wrong: every other admin-gated function is pinned by a source-shape test: `staff-accounts`, `email-test-config`, `whatsapp-test-config`, `push-dispatch` and `payment-test-config` here, `admin-push-dispatch` in `adminPushWiring.test.ts:78-79`, `operations-alert-dispatch` in `alertDispatchWiring.test.ts:223-224`. `lazywait-catalog` checks `is_admin()` inline (`if (adminErr) return json(...500)`, `if (isAdmin !== true) return json(...403)`) and is cited by `adminAuth.ts:25-26,50` as the precedent, but no test reads that gate. The only test that opens its source checks the base-URL guard (`lazywaitBaseUrlWiring.test.ts:42`).
- Evidence: searching every `*.test.ts` for `is_admin` finds hits only in `adminAuth.test.ts`, `adminAuthWiring.test.ts`, `adminPushWiring.test.ts` and `alertDispatchWiring.test.ts`; searching for `lazywait-catalog` in test files finds only `lazywaitBaseUrlWiring.test.ts`.
- How to reproduce or confirm: delete lines 37-39 of `lazywait-catalog/index.ts` in a scratch copy and run the function-shared test suite: nothing fails (not run; inferred from the searches above).
- Impact: low. The function is `verify_jwt = true`, so a signed-in customer would still need to call it, and the actions it performs (catalog pull and mapping writes with the service role) are admin-only by intent. A refactor that dropped the gate would pass CI.
- Confidence: confirmed for the absence of a test; the mutation run was not performed.
- Suggested fix: add `lazywait-catalog` to a wiring test, ideally by moving it onto `decideAdminAuthorization` and the `FUNCTIONS` list.
- Live step implied: none (deploy only if the handler changes).

## What could not be verified

- Whether any Edge runtime request-size limit bounds the hook body (F-EFA-01-003): Supabase platform state, not in the tree.
- The live count of cancelled unpaid online orders and of deletion requests stuck in `waiting_for_financial_process` (F-EFA-01-001): needs a read-only Production query, out of scope for a line pass.
- The live state of the `payment-refund-worker` cron job (F-EFA-01-005).
- `is_admin()` was performed on a local clone whose `current_app_role()` is the harness override (test settings in place of `profiles`), so the role half of the predicate was exercised through the harness, the AAL half through the real migration body.

## Reconciliation

Reconciled by a third reader who opened the code for every finding rather than
accepting either report. Pinned tree `fe53628` is what was audited; the current
tree is `auditcur3` (`50a2241`). Verification was local only: the pure helpers
`accountDeletion.ts`, `authHook.ts` and `apiKeys.ts` were run under
`node --experimental-strip-types` from scratch copies, and four `authHook.ts`
mutants plus one `apiKeys.ts` mutant were run against their own test files with
`vitest` in a scratch directory outside the repository. `payment_status` was
read from the local chain template (`enum_range` returns `{pending,paid}`). No
critical or high finding exists in this package; no finding was refuted.

| id                                                                   | made by | outcome                                         | one-line evidence                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------- | ------- | ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-EFA-01-001 cancelled unpaid online order blocks deletion for good  | first   | confirmed (medium)                              | `account-delete-process/index.ts:112-113` counts `payment_method = 'online'` and `payment_status = 'pending'` with no status filter; the enum has only `pending`/`paid` and no migration alters it, so a cancelled unpaid order stays `pending`; `classifyBlockers` (`accountDeletion.ts:60`) returns `financial`. Current tree: same query at `index.ts:134`, not fixed.               |
| F-EFA-01-002 unreadable count coerces to "no blocker"                | first   | confirmed (low)                                 | Probe on the pinned file: `Infinity`, `'2'` and `NaN` for `activeOrders` all return `none`; the only caller's `countOrThrow` (`index.ts:54-58`) returns `count ?? 0`, so unreachable today. `accountDeletion.ts:1-172` is byte-identical at the current tip.                                                                                                                            |
| F-EFA-01-003 "oversized" fail-closed claim, no body bound            | first   | confirmed (low)                                 | `authHook.ts:101` says "missing/oversized/mis-shaped"; lines 103-141 never read `rawBody.length`; `auth-send-sms-whatsapp/index.ts:40` does `await req.text()` before verification at `:59`, and `config.toml:71-72` is `verify_jwt = false`. `authHook.ts` is identical at the current tip and the caller still reads the body at `:40`.                                               |
| F-EFA-01-004 / F-EFA-01-S004 version tag and replay of `webhook-id`  | both    | confirmed, severity agrees (info, info)         | Probe with a correct HMAC: `v1`, `v2`, `x,` and bare signature all `ok: true`; hexadecimal, fractional and space-padded timestamps `ok: true`; the same id and signature accepted a second time; one hour ahead refused. The second read adds the hexadecimal and fractional timestamps; the first adds the padded one. Effect described the same way.                                  |
| F-EFA-01-005 / F-EFA-01-S005 (a, d) README inventory and refund line | both    | confirmed, severity agrees (low, low)           | The README tables name 21 functions; `supabase/config.toml` has 24 `[functions.*]` entries and 24 folders with an `index.ts` (25 directories with `_shared`); `staff-accounts`, `operations-alert-dispatch`, `admin-push-dispatch` each count 0 in the README. Refund line: `docs/PAYMENTS.md:709` records the cron switched on 2026-11-19, so it was stale at the pin.                 |
| F-EFA-01-006 / F-EFA-01-S005 (b, c) `adminAuth.ts` header            | both    | confirmed, severity agrees (low, low)           | `adminAuth.ts:19` names `validateAndConfirmTapCharge`, `:21` cites `index.ts:73`; the call is at `payment-test-config/index.ts:72`; the name survives only in this comment, a test that asserts its absence and a migration comment (`20260724180000_tap_reference_order_opaque.sql:27`). `adminAuth.ts` is identical at the current tip.                                               |
| F-EFA-01-007 / F-EFA-01-S001 `lazywait-catalog` gate unpinned        | both    | upgraded: low to medium (S001 stands at medium) | `adminAuthWiring.test.ts:22-26` lists three functions; `lazywait-catalog/index.ts:36-39` is the inline `is_admin()` gate; no test file contains `admin only`, and the only test naming the function is `lazywaitBaseUrlWiring.test.ts:42` (base URL). PLAN 3.3 puts "a missing test on a money or access path" at medium. Same at the current tip.                                      |
| F-EFA-01-S002 `sameSecret` length guard unpinned                     | second  | confirmed (medium)                              | With `apiKeys.ts:110` deleted, `apiKeys.test.ts` still passes 16 of 16; against that mutant `isServiceCall` returns true for `apikey: sb_secret_` and for a strict prefix of the configured key, and false against the real code. `apiKeys.ts` and its test are byte-identical at the current tip.                                                                                      |
| F-EFA-01-S003 replay window and key decode unpinned                  | second  | confirmed (low)                                 | Each of four mutants alone leaves `authHook.test.ts` at 14 of 14: dropping `Math.abs`, deleting the `Number.isFinite` check, deleting the `keyBytes.length === 0` check, making a bare signature unacceptable. Kept at low: the signature still has to verify and each mutant only weakens a second line of defence. Test file identical at the current tip.                            |
| F-EFA-01-S006 `NaN` attempt count gives a retry with a `NaN` delay   | second  | confirmed (info)                                | `decideAfterFailure(NaN)` returns `retry_scheduled` and `computeBackoffMs(NaN)` is `NaN`; the caller (`index.ts:163`, now `:184`) would then call `new Date(NaN).toISOString()` inside the `catch`. `attempt_count` is `integer not null default 0` (`20260715120000_account_deletion.sql:63`), so it cannot arise today; `isTerminal` has no non-test caller. Same at the current tip. |
| F-EFA-01-S007 five comparers, wildcard CORS, unused `isOpaqueKey`    | second  | confirmed (info)                                | Five length-guarded XOR comparers: `apiKeys.ts:109`, `authHook.ts:58`, `moyasar.ts:159`, `whatsapp.ts:156`, `lazywait.ts:1049` (`:1090` now). `cors.ts:3` is `'Access-Control-Allow-Origin': '*'`; `isOpaqueKey` appears only in its definition and `apiKeys.test.ts`. Unchanged at the current tip.                                                                                    |

Notes on the table:

- Both readers' ids pair as 004 with S004, 007 with S001, and S005 covering
  both 005 (inventory, refund line) and 006 (`adminAuth.ts` header), so there
  are four agreements on three second-read ids plus S005 spanning two first-read
  ids. The first read's 005 point (3), the migration-order paragraph at
  `README.md:77`, was not made by the second reader. It reads as a standing
  dependency note and is misleading only if taken as pending work; it stays
  inside 005 at low and does not change that finding's severity.
- Small errors in the reports, none of which changes a verdict: S005 says the
  directory holds 25 function folders, which counts `_shared` (the first read's
  24 is right); S005 (d) left the refund line as "unknown", and the pinned
  `PAYMENTS.md:709` settles it as stale at the pin; 006 says the Tap name
  appears nowhere else, and one migration comment still mentions it.
- Fixed since the pinned commit: partly for the README only (the current
  `supabase/functions/README.md:73` now says the refund cron was switched on
  2026-11-19 and read active 2026-11-24; the three missing functions are still
  absent and the `:77` paragraph is unchanged). Nothing else in this package has
  changed at `50a2241`: every finding above is still present there.

Counts: both 4 (004 with S004, 005 and 006 with S005, 007 with S001), first
only 3 (001, 002, 003), second only 4 (S002, S003, S006, S007), refuted 0,
upgraded 1 (007).

What the disagreements say about the package. The two reads found almost
disjoint sets and neither was wrong, which is the argument for reading twice.
The first reader followed the shared helpers to their callers and the live data
and found the one defect that changes behaviour (001), plus two overclaims in
comments and a pure-function weakness (002, 003). The second reader mutated the
modules and found that the shared code is correct as written but that the tests
guarding its two most sensitive branches, the service-key comparison and the
replay window, would not notice a change (S002, S003), and that the admin-gate
tripwire has the same hole the first reader noted for `lazywait-catalog`. The
first reader called `apiKeys.ts`, `apiKeys.test.ts` and `authHook.test.ts`
clean; mutation shows they are weaker than they read. The second reader did not
look at the account-deletion caller, so it missed 001. The remaining overlap
(stale README and comment pointers, the lenient webhook verifier) is
documentation and information-level and agrees on every fact. All second-read
findings that the first lacked are real and stand under their `F-EFA-01-S` ids:
S002, S003, S006 and S007. Not verified: the Edge runtime's own request-size
limit (003), the live count of stuck deletion requests (001), and whether the
refund cron was active at the pinned date beyond the repository's own record.
