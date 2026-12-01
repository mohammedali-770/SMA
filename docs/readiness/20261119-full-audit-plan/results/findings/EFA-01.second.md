# EFA-01 second read: auth, OTP, WhatsApp, account deletion, staff, shared core

Second, independent read of package EFA-01 (12 files, 173 units in `units.tsv`)
against PLAN.md section 5.1 on every line and section 5.4 for the `EFA`
functions. Pinned commit `fe53628`; current tree `50a2241` (`auditcur3`).

Method, so the findings can be judged:

- Every file was read line 1 to last. The six test files were then executed from
  a scratch copy outside the repository (112 tests, all pass at the pinned
  commit), and 15 hand-made mutants were applied to three production modules (`authHook.ts`, `apiKeys.ts`, `accountDeletion.ts`; `adminAuth.ts` was read and traced but not mutated)
  in that copy to see which the tests catch. The mutants that survive are the
  basis of S002 and S003. The scratch copy lacks files outside
  `supabase/functions`, so 18 unrelated suites fail in it both before and after
  every mutation; those failures are identical in both runs and are not findings.
- Each cross-reference in a comment was opened (`adminAuth.ts` cites
  `lazywait-catalog/index.ts:36-39`, the 2026-08-10 `remove_anon_role_helper_rpcs` migration, line 92,,
  `anon_role_helper_exposure_test.sql:25-28`, `docs/SUPABASE_API_KEYS.md`,
  `legacyKeyGuard.test.ts`, `paymentSync.ts`). All exist; one line number is off
  by one (S005).
- Searches were validated on a known positive first: `rpc('is_admin')` finds
  eleven non-test sources; `SUPABASE_SERVICE_ROLE_KEY` finds five tests; the
  `decideAdminAuthorization` callers were found both by name and by
  `profile?.role` and `role !==` sweeps.
- No section 5.4 matrix row was written by this read; the matrix is the first
  reader's deliverable. The EFA-01 facts recorded here that a later package
  needs: `isServiceCall` is the only service-call gate for the
  `verify_jwt = false` receivers, and `verifyStandardWebhook` discards its
  `reason` at its only caller (`auth-send-sms-whatsapp/index.ts:59`).
- No file of the first reader was opened or read. The independence rule held.
- Process note: one `vitest` command was started by mistake with the pinned
  working copy as its directory. It found no test files and exited. It may have
  touched the empty, ignored folder `node_modules/.vite-temp`. No tracked file
  was changed.

Not found: no critical or high finding in this package. The shared admin
decision (`adminAuth.ts`), the key helper (`apiKeys.ts`), the hook verifier
(`authHook.ts`) and the deletion decisions (`accountDeletion.ts`) are correct
as written; the findings are about tests that would not catch their removal,
leniency in the hook verifier, and stale or incomplete text.

### F-EFA-01-S001  The admin-gate tripwire suite omits `lazywait-catalog`, so nothing fails if its `is_admin()` gate is deleted

- Severity: medium
- Aspect: Tests (section 5.1 lens 10; X12); Authorization (X01)
- Where: `supabase/functions/_shared/adminAuthWiring.test.ts:22-26` (the `FUNCTIONS` list); the ungated-by-test gate is `supabase/functions/lazywait-catalog/index.ts:36-39`
- Effective: yes
- What is wrong: `adminAuthWiring.test.ts` is the suite that exists so that "someone could delete the four lines in a refactor" cannot pass CI (its own header, lines 7-11). Its list is `staff-accounts`, `email-test-config` and `whatsapp-test-config`, plus separate blocks for `push-dispatch` and `payment-test-config`. `lazywait-catalog` is an admin-only function that reads the POS provider secret with the service-role client and calls the POS. Its gate is five lines of its own, not `decideAdminAuthorization`, and no test pins it. Nothing checks that every function with an admin gate is in some suite, so the next admin function has the same exposure.
- Evidence: `adminAuthWiring.test.ts:22-26` reads `const FUNCTIONS = [ 'staff-accounts', 'email-test-config', 'whatsapp-test-config', ] as const;`. Gate to be pinned, `lazywait-catalog/index.ts:36-39`: `const asUser = userClient(authHeader); const { data: isAdmin, error: adminErr } = await asUser.rpc('is_admin'); if (adminErr) return json(... 500); if (isAdmin !== true) return json({ error: 'admin only' }, 403);`. Search `grep -rln "rpc('is_admin')" supabase/functions` lists eleven files; the only test files among them are `adminAuthWiring.test.ts`, `adminPushWiring.test.ts` and `alertDispatchWiring.test.ts`, and none names `lazywait-catalog`. The only test that mentions `lazywait-catalog` is `lazywaitBaseUrlWiring.test.ts:42`, which is about the base URL. Mutation run in a scratch copy: delete line 39 (`if (isAdmin !== true) return json({ error: 'admin only' }, 403);`) and run the whole `supabase/functions` suite. The set of failing suites is identical before and after (18 each, all caused by files missing from the scratch copy), so the mutant survives.
- How to reproduce or confirm: copy `supabase/functions` to a scratch directory with the repository's `node_modules` and a `vitest.config.ts` whose `cacheDir` is in that directory; run `vitest run`; remove line 39 of `lazywait-catalog/index.ts`; run again; compare the failing names. Local only.
- Impact: a refactor of `lazywait-catalog` that drops or reorders the gate would leave any signed-in customer able to call it (it is `verify_jwt = true`, which proves only that someone signed in). The function then reads POS credentials with the service-role client. CI would stay green. Today the code is correct, so this is exposure to a future regression, not a live hole.
- Confidence: confirmed (the surviving mutant was run). What would change it: a test elsewhere that pins this gate; none was found by the search above.
- Suggested fix: add `lazywait-catalog` to a gate-wiring test with the same data-flow assertions, and add a completeness test that lists every `supabase/functions/*/index.ts` containing `rpc('is_admin')` and fails when one is in no suite's list.
- Live step implied: none.
- Fixed since the pinned commit: no. The current tree has the same `FUNCTIONS` list, the same `lazywait-catalog/index.ts:36-39` and the same eleven `rpc('is_admin')` files.

### F-EFA-01-S002  `isServiceCall`'s length guard is unpinned: removing it makes the bare prefix `sb_secret_` a service credential and every test still passes

- Severity: medium
- Aspect: Tests (X12); Authorization (X01); Secrets (X07)
- Where: `supabase/functions/_shared/apiKeys.ts:109-114` (`sameSecret`) and `:123-133` (`isServiceCall`); tests `supabase/functions/_shared/apiKeys.test.ts:112-153`
- Effective: yes
- What is wrong: `isServiceCall` is the only service-call gate of every `verify_jwt = false` receiver that accepts calls from sibling functions or the scheduler (the file's own header, lines 16-19). It rests on `sameSecret`, whose first line, `if (a.length !== b.length) return false;`, is what stops a short value from matching. The loop runs to `a.length` only, so without the guard any prefix of a real key compares equal. `apiKeys.test.ts` tries a longer value (`${SECRET}x`, line 138), a wrong equal-length value (line 137), a publishable key, and a legacy key, but never a value shorter than a real key. A mutant without the guard passes all 16 tests.
- Evidence: `apiKeys.ts:109-114`: `function sameSecret(a, b) { if (a.length !== b.length) return false; let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i); return diff === 0; }`. Mutant with line 110 deleted: `apiKeys.test.ts`, `authHook.test.ts`, `accountDeletion.test.ts` and `adminAuth.test.ts` all pass (72 tests). Probe against the mutant with a configured key `sb_secret_abcdefghijklmnop`: `isServiceCall` returned `true` for `apikey: sb_secret_` and for `apikey: sb_secret_abcdefgh`; against the real code both return `false`, and the full key returns `true` in both. The matching guard in `authHook.ts:59` is caught (mutant M5 fails `authHook.test.ts`, which has `timingSafeEqual('abc','abcd')`); only the `apiKeys.ts` copy is unpinned.
- How to reproduce or confirm: in a scratch copy delete `apiKeys.ts:110`, run `apiKeys.test.ts` (passes), then call `isServiceCall` with a configured key and `apikey: sb_secret_` (returns true). Local only.
- Impact: nobody can use this today. A later edit of this helper (for example a rewrite to a different comparison, or removing the guard as "redundant" because the loop already compares) would hand service authority to any caller who sends `sb_secret_`, with all CI green. Those receivers include `push-dispatch`, whose broadcast cannot be recalled, and the account-deletion processor.
- Confidence: confirmed (mutant run and probe).
- Suggested fix: add cases for a strict prefix of a configured key, the bare prefix, and an empty value after the prefix; keep the existing longer-value case.
- Live step implied: none.
- Fixed since the pinned commit: no. `apiKeys.ts` and `apiKeys.test.ts` are byte-identical in the current tree.

### F-EFA-01-S003  `authHook.test.ts` leaves the replay window and the secret decode largely unpinned (four surviving mutants)

- Severity: low
- Aspect: Tests (X12); Authentication and session (X05)
- Where: `supabase/functions/_shared/authHook.ts:116-128` (tolerance, timestamp, key checks) and `:134-139` (signature list); tests `supabase/functions/_shared/authHook.test.ts:31-83`
- Effective: yes
- What is wrong: `verifyStandardWebhook` is the only gate on the customer login code sender (`auth-send-sms-whatsapp`, `verify_jwt = false`). The suite has one replay case, an old timestamp one hour in the past. Four mutants survive: M1 dropping `Math.abs` (so a timestamp in the future is never refused); M3 deleting the `Number.isFinite` check (a `NaN` timestamp makes `Math.abs(NaN) > tolerance` false, so the window check is skipped); M4 deleting the empty-key check; M7 making a bare signature (no `v1,` prefix) unacceptable. There is no test for `bad_timestamp`, `bad_secret`, the future side of the window, the exact tolerance edge, or the `Headers` case-insensitivity of a plain record.
- Evidence: `authHook.ts:117-120`: `const ts = Number(timestamp); if (!Number.isFinite(ts)) return { ok: false, reason: 'bad_timestamp' }; const now = ...; if (Math.abs(now - ts) > tolerance) return {...}`. Each of M1, M3, M4, M7 applied alone to a scratch copy leaves `authHook.test.ts` passing; M2 (tolerance times 1000), M5, M6 and M8 are killed. A probe against the real code shows a timestamp one hour ahead is refused as `timestamp_out_of_tolerance`, so the code is right and only the test is missing.
- How to reproduce or confirm: apply each mutant to a scratch copy and run `authHook.test.ts`. Local only.
- Impact: a later edit that weakens the replay guard would not be caught. The signature still has to verify, so this does not by itself let an outsider send codes; it removes the second line of defence against a replayed signed request.
- Confidence: confirmed.
- Suggested fix: add tests for a future timestamp, a non-numeric timestamp, the tolerance boundary, an empty decoded key, and a bare signature (whichever behaviour the owner wants to keep, see S004).
- Live step implied: none.
- Fixed since the pinned commit: no (`authHook.ts` and its test are identical in the current tree).

### F-EFA-01-S004  The hook verifier is more lenient than the Standard Webhooks scheme it claims to implement, and nothing records the choice

- Severity: info
- Aspect: Authentication and session (X05); Truth of comments (lens 8)
- Where: `supabase/functions/_shared/authHook.ts:133-139` (signature list), `:117` (timestamp parse), `:96-141` as a whole
- Effective: yes
- What is wrong: the header (lines 16-22) describes `v1,<sig>` values. The code takes everything after the first comma whatever the version label, and accepts a value with no comma at all. The timestamp is parsed with `Number()`, so a hexadecimal (`0x...`), fractional or space-padded value is accepted if the signature was made over the same string. There is also no `webhook-id` memory, so a signed request replayed inside the 300-second window is accepted again. A probe on the pinned code shows `v2,<valid sig>`, a bare valid signature, a hexadecimal timestamp and a fractional timestamp all return `ok: true`.
- Evidence: `authHook.ts:136-137`: `const comma = part.indexOf(','); const sig = comma >= 0 ? part.slice(comma + 1) : part;`. Probe output for the four inputs above: `{"ok":true}` each; `+1h` gives `{"ok":false,"reason":"timestamp_out_of_tolerance"}`.
- How to reproduce or confirm: call `verifyStandardWebhook` with a correctly computed HMAC under each variant label. Local only.
- Impact: none exploitable on its own, because the HMAC must still match over the exact id, timestamp and body, which only the project's Supabase Auth can produce. A captured signed request can be replayed for five minutes; the consumer's per-phone send budget (the 2026-08-31 OTP rate-limit migration, per `CLAUDE.md` section 8) is what limits the cost, and this read did not verify that budget's wiring (it sits in another package).
- Confidence: confirmed for the behaviour; the replay cost is likely, not verified.
- Suggested fix: decide deliberately. Either require the `v1,` label and a decimal-integer timestamp and say so, or keep the leniency and document it in the header.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-EFA-01-S005  `supabase/functions/README.md` lists the function inventory as current but omits three deployed functions, and `adminAuth.ts` carries stale pointers

- Severity: low
- Aspect: Documentation truth (X17); Truth of comments (lens 8)
- Where: `supabase/functions/README.md:17-61` (inventory); `supabase/functions/_shared/adminAuth.ts:17-21`
- Effective: yes
- What is wrong: (a) The README heading is "Current function inventory", but the directory holds 25 function folders and the README never names `staff-accounts`, `admin-push-dispatch` or `operations-alert-dispatch`. `staff-accounts` is the function that creates, resets and deletes staff logins with the service-role client; a reader following the README's three invocation models would not learn it exists or that it is admin-only and AAL2-gated. (b) `adminAuth.ts:21` says `payment-test-config` calls the decision "at index.ts:73"; the call is on line 72 of `payment-test-config/index.ts`. (c) `adminAuth.ts:19` names `validateAndConfirmTapCharge`, which no longer exists anywhere under `supabase/functions` (Tap was removed on 2026-11-11 per the README itself, line 65); the sentence is historical and now points at nothing. (d) README line 73 says the `payment-refund-worker` cron job "is off"; the current README says it was switched on 2026-11-19. Whether it was on at the pinned commit is not known from the tree, so (d) is stated as "unknown".
- Evidence: `grep -c staff-accounts supabase/functions/README.md` returns 0, as do the other two names, while `grep -c push-dispatch` returns 2 (known positive). `ls supabase/functions` lists all 25. `payment-test-config/index.ts:72`: `const gate = decideAdminAuthorization(...)`. `grep -rn validateAndConfirmTapCharge supabase/functions` finds only `adminAuth.ts:19` and a test that asserts its absence.
- How to reproduce or confirm: the three commands above. Local only.
- Impact: an operator or a new agent builds a wrong picture of the admin surface and of which functions are `verify_jwt = false`. No behaviour changes.
- Confidence: confirmed for (a), (b), (c); unknown for (d).
- Suggested fix: add the three functions to the inventory with their `verify_jwt` value and their gate; correct or drop the line pointers; in comments, say "formerly" for removed code.
- Live step implied: none.
- Fixed since the pinned commit: partly. The current README changed the refund-cron line, the checkout test-switch text and added the `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` paragraph, but still names none of the three functions (grep in `auditcur3` returns 0 for each). `adminAuth.ts` is unchanged.

### F-EFA-01-S006  `decideAfterFailure` and `computeBackoffMs` turn a `NaN` attempt count into an unbounded retry with a `NaN` delay

- Severity: info
- Aspect: Correctness (lens 1); Failure (lens 4)
- Where: `supabase/functions/_shared/accountDeletion.ts:77-81` and `:94-99`
- Effective: no
- What is wrong: the module promises "never infinite-retry" (line 90-93) and defends other inputs against `NaN` (`n()`, line 51, tested at `accountDeletion.test.ts:36-38`). The failure path does not: `Math.floor(NaN) >= Math.floor(max)` is false, so the decision is `retry_scheduled`, and `computeBackoffMs(NaN)` returns `NaN`. The caller then builds `new Date(Date.now() + NaN).toISOString()` (`account-delete-process/index.ts:162`), which throws `RangeError`, inside the `catch` block, so the failure transition is never written and `attempt_count` never advances. A probe shows `decideAfterFailure(NaN)` gives `{"status":"retry_scheduled","nextAttemptMs":null}` after JSON encoding and `computeBackoffMs(NaN)` gives `NaN`.
- Evidence: `accountDeletion.ts:78-80`: `const a = Math.max(1, Math.floor(attempt)); const raw = RETRY_BASE_MS * 2 ** (a - 1); return Math.min(RETRY_CAP_MS, raw);` (`Math.max(1, NaN)` is `NaN`). The caller computes the count as `Number(row.attempt_count ?? 0)` (`index.ts:95`) from a column declared `attempt_count integer not null default 0` (the 2026-07-15 `account_deletion` migration, line 63), so a `NaN` cannot arise from the database today. `isTerminal` (line 102) is exported and tested but has no production caller (only `ordersRefresh.ts` defines an unrelated name), so it is dead code.
- How to reproduce or confirm: call `decideAfterFailure(Number.NaN)`. Local only.
- Impact: none today. It matters only if the caller's input handling changes.
- Confidence: confirmed (probe); effective only under a changed caller.
- Suggested fix: treat a non-finite count as the cap (escalate to manual review), and either use or remove `isTerminal`.
- Live step implied: none.
- Fixed since the pinned commit: no. The current `accountDeletion.ts` adds a staff-account guard after line 172 and leaves these functions unchanged.

### F-EFA-01-S007  Five copies of one constant-time comparer, and the shared CORS helper allows every origin on admin and destructive endpoints

- Severity: info
- Aspect: Dead and duplicate code (lens 9); Input handling (X10)
- Where: `supabase/functions/_shared/apiKeys.ts:109`, `authHook.ts:58`, `moyasar.ts:159`, `whatsapp.ts:156`, `lazywait.ts:1049`; `supabase/functions/_shared/cors.ts:2-6`
- Effective: yes
- What is wrong: (a) Five functions implement the same length-guarded XOR comparison. `apiKeys.ts:108` claims "same contract as `whatsapp.ts`'s", and today all five are equivalent, but nothing compares them, and S002 shows one copy's guard can lose its test while another keeps it. `isOpaqueKey` (`apiKeys.ts:58`) has no production caller. (b) `corsHeaders` sets `Access-Control-Allow-Origin: *` for every function, including `staff-accounts`, `push-dispatch` and the account-deletion request. These endpoints are authorised by a bearer token in a header and not by cookies, so a foreign origin cannot ride a victim's session; the wildcard widens only what a page can read of a response it has a token for.
- Evidence: the five definitions read in full: each starts with `if (a.length !== b.length) return false;` (`moyasar.ts:160` adds a `typeof` check) followed by the same loop. `cors.ts:3`: `'Access-Control-Allow-Origin': '*'`. `grep -rn isOpaqueKey supabase/functions` finds the definition and `apiKeys.test.ts` only.
- How to reproduce or confirm: `grep -rnE "function (timingSafeEqual|sameSecret)" supabase/functions`. Local only.
- Impact: maintenance risk only. No exploit.
- Confidence: confirmed.
- Suggested fix: one shared comparer with one test; consider an allow-list of origins for the admin functions if the staff console has fixed origins.
- Live step implied: none (a CORS change would need a deploy of every function that imports it, an owner action).
- Fixed since the pinned commit: no.
