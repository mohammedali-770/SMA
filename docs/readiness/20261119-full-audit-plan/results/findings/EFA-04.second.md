# EFA-04 second read: findings

Second, independent read of package EFA-04 (`staff-accounts`, `whatsapp-send-otp`,
`whatsapp-test-config`, `whatsapp-verify-otp`, `whatsapp-webhook`), pinned commit
`fe53628`. Lenses: PLAN.md 5.1 on every line and 5.4. No critical or high finding.

Method. Every line of the five files was read in full. The helpers they call were
read to judge the behaviour (`_shared/adminAuth.ts`, `cors.ts`, `supabaseClient.ts`,
`secrets.ts`, `syncLog.ts`, `whatsapp.ts`, `whatsappSend.ts`,
`staff-accounts/guards.ts`, `staff-accounts/audit.ts`) together with the SQL they
call (`20260710140000_whatsapp_otp.sql`, `20260831130000_otp_login_rate_limit.sql`,
`20260827100000_comp_members_by_phone.sql`, `20260810140000_staff_role_administration.sql`).
All five files, their helpers and the tests named below are byte-identical in the
current tree (`auditcur3`, `50a2241`), except `auditTrailWiring.test.ts`, whose only
difference is an unrelated push-dispatch hunk. Every finding is therefore "Effective:
yes" and "Fixed since the pinned commit: no" unless stated.

The independence rule was kept: nothing under `results/` other than the two files
this read writes was opened.

Checked and found sound (no finding): the admin gate (`decideAdminAuthorization`
fails closed on every branch; `is_admin()` asked as the caller; placed after
`getUser()`); the allow-list `MANAGEABLE_ROLES`; the self-target guard; the
re-authorization before each service-role mutation; the audit row written after the
Admin API call; `verify_jwt = true` for the four JWT functions and `false` only for
the webhook, which authenticates by HMAC; the webhook fails closed on a missing app
secret (503) and on a bad signature (401), and compares in constant time apart from
the length; the ownership binding of both customer endpoints to `auth.users.phone`
before any provider work; the OTP hash binds phone, purpose, code and salt;
`otp_get_active_challenge`, `otp_increment_attempt`, `otp_consume`,
`mark_phone_verified`, `otp_begin_send` and `record_whatsapp_message` are all
`service_role`-only (`revoke ... from public, anon, authenticated`); the Graph host
is a constant, so no caller can steer the outbound URL.

### F-EFA-04-S001 OTP attempt cap in whatsapp-verify-otp is a read-then-write check and does not hold under parallel requests

- Severity: low
- Aspect: concurrency, correctness, authorization
- Where: `supabase/functions/whatsapp-verify-otp/index.ts:40-52` (read at 40-46, increment at 50); SQL `otp_increment_attempt` in `supabase/migrations/20260710140000_whatsapp_otp.sql:231-243`
- Effective: yes
- What is wrong: The handler reads the active challenge, tests `attempt_count >= max_attempts` in TypeScript, computes the hash, and only then calls `otp_increment_attempt`. The cap is enforced only against the value read at the start of the request. `otp_increment_attempt` itself has no cap (it sets `status = 'blocked'` at the limit but still increments and returns), and nothing locks the row between the read and the write. N parallel requests started before the first increment lands all pass the check.
- Evidence: `index.ts:46` `if (Number(ch.attempt_count) >= Number(ch.max_attempts)) return json(...)`, `index.ts:50` `await admin.rpc('otp_increment_attempt', { p_id: ch.id });` and SQL line 236 `status = case when attempt_count + 1 >= max_attempts then 'blocked' else status end`. Local emulation (clone of `sma_chain_template`, clone dropped afterwards): one pending challenge with `max_attempts = 5`; 40 parallel workers released at the same instant each ran the handler's sequence (read the active challenge, test the cap, wait 50 ms for the hash and round trip, call `otp_increment_attempt`). Output: `40 passed_cap_check`, final row `attempt_count = 40, max_attempts = 5, status = blocked`.
- How to reproduce or confirm: On a clone of the chain template, insert one `otp_challenges` row with `max_attempts = 5`, start 40 psql workers on a shared start time, each doing the read, the cap test, a short sleep and `select otp_increment_attempt(id)`. The cap test passes in every worker. The real handler's window (HMAC plus one RPC round trip) is wider than the emulated 50 ms only in the attacker's favour.
- Impact: A signed-in customer can try far more than five codes against the live challenge for their own phone. Bounded: the endpoint only verifies the caller's own confirmed `auth.users.phone`, the code space is 10^6, a new challenge costs one slot of the shared 5-per-hour budget, and the result is only `profiles.phone_verified` plus a comp-membership claim for a number Auth has already confirmed. The endpoint also has no caller (see S008). The same read-check-write shape deserves a look in `account-delete-request`, which the `whatsappSend.ts` header says uses the same challenge machinery (outside this package; not read here).
- Confidence: confirmed (the logic and the emulation); the real network race width is not measured.
- Suggested fix: Make the check and the increment one statement in SQL (increment first with `returning`, refuse when the post-increment count exceeds the cap), or take a row lock in `otp_get_active_challenge`.
- Live step implied: a new migration to apply (owner action), and a redeploy only if the function body changes.
- Fixed since the pinned commit: no (same code at `supabase/functions/whatsapp-verify-otp/index.ts:40-52` in `50a2241`).

### F-EFA-04-S002 whatsapp-verify-otp ignores the error of four RPC calls and reports success regardless

- Severity: low
- Aspect: failure, correctness, data
- Where: `supabase/functions/whatsapp-verify-otp/index.ts:40`, `50`, `54`, `55`
- Effective: yes
- What is wrong: supabase-js resolves with `{ error }` and does not throw. The handler destructures only `data` from `otp_get_active_challenge` and drops the result of `otp_increment_attempt`, `otp_consume` and `mark_phone_verified`. If `mark_phone_verified` fails (for example the `claim_comp_membership` call it now makes raises), the code has already been consumed and the handler still returns `verified: true, message: 'Phone verified successfully'`. If `otp_increment_attempt` fails, a wrong guess is not counted. If `otp_consume` fails, the code stays usable. The `catch` at 57 cannot see any of this.
- Evidence: `index.ts:54` `await admin.rpc('otp_consume', { p_id: ch.id });`, `index.ts:55` `await admin.rpc('mark_phone_verified', { p_user_id: user.id, p_phone: requested.e164 });`, `index.ts:56` `return json({ verified: true, session: true, ... })`. The repository documents this exact trap and pins it for the webhooks only: `_shared/syncLog.ts:1-12` and `_shared/webhookReliabilityWiring.test.ts:88-103`. `mark_phone_verified` now ends in `perform public.claim_comp_membership(p_user_id, p_phone)` (`20260827100000_comp_members_by_phone.sql:254-269`), so it has a real failure mode.
- How to reproduce or confirm: Read the five lines above; no destructured `error` exists for those calls. Behaviour on failure is by inspection of the supabase-js contract (`_shared/supabaseClient.ts:22-26` states it).
- Impact: A customer is told the phone is verified when the profile was not updated and the code is gone. Low because the endpoint has no caller today and `phone_verified` is also set by the Auth trigger at login (`apps/mobile/src/services/api.ts:688-690`).
- Confidence: confirmed (code reading); the failure rate is unknown.
- Suggested fix: Destructure `error` on all four calls; return the generic failure on `get`, `consume` and `mark`, and treat a failed increment as a refusal.
- Live step implied: redeploy of `whatsapp-verify-otp` (owner action).
- Fixed since the pinned commit: no (same lines in `50a2241`).

### F-EFA-04-S003 No test pins the target-role guard of staff-accounts reset and delete, the self-target guard, or the role check on create

- Severity: medium
- Aspect: tests, authorization
- Where: `supabase/functions/staff-accounts/index.ts:142-144` (create role check), `193-195` (self target), `197-202` (target must exist and hold a manageable role)
- Effective: yes (the guards run; what is missing is the test)
- What is wrong: The file header names the allow-list as the control that stops the function minting an administrator or resetting or deleting a colleague's administrator login (`index.ts:23-27`, `187-189`). The handler cannot be loaded by Vitest, so that guard is pinned only by source-text tests. The four test files that mention `staff-accounts` were read assertion by assertion: `guards.test.ts` tests the pure `isManageableRole`, `adminAuthWiring.test.ts` pins the `authorize()` gate and its re-assertion before `updateUserById` and `deleteUser(targetId)`, and `auditTrailWiring.test.ts` pins the audit call order. None asserts that `isManageable(target.role)`, `targetId === user.id` or `isManageable(role)` appear in the handler or precede the mutations. Deleting lines 193-202 would leave every test green and let an AAL2 administrator reset the password of any other administrator, which is account takeover of the highest role.
- Evidence: `adminAuthWiring.test.ts:105-133` and `auditTrailWiring.test.ts:116-158` (the only staff-accounts-specific assertions); `grep -rn "target\.role\|isManageable\|MANAGEABLE\|targetId === user" --include=*.test.ts supabase/functions` returns only `guards.test.ts` (pure functions) and two lines of `auditTrailWiring.test.ts` that quote `String(target.role)` as an audit argument, not as a guard. The search term was validated by finding those known positives.
- How to reproduce or confirm: Remove `index.ts:197-202` in a scratch copy and run the Vitest files above; nothing in them reads those lines. (Not run here: the read-only rule forbids editing the tree, so this is by reading every assertion, not by executing the mutant.)
- Impact: A future refactor can silently remove the guard that keeps the function from touching administrators. The gate that would still be in force is the caller being an AAL2 administrator, so the exposure is an administrator acting on another administrator, not an outsider.
- Confidence: confirmed by reading all tests that name the function; a mutation run would settle it fully.
- Suggested fix: Add source-shape assertions in the style of `adminAuthWiring.test.ts` for the three guards and their position before the first mutation, or move the decision into `guards.ts` as a pure function and test it.
- Live step implied: none.
- Fixed since the pinned commit: no (`staff-accounts` tests unchanged in `50a2241`; the only diff in the related test files is an unrelated push hunk).

### F-EFA-04-S004 The create rollback never notices that deleteUser failed

- Severity: low
- Aspect: failure, data
- Where: `supabase/functions/staff-accounts/index.ts:166-169`
- Effective: yes
- What is wrong: `rollback` is `await admin.auth.admin.deleteUser(newUserId).catch(() => undefined)`. The Admin API resolves with `{ data, error }` for every API failure and only throws for a non-Auth error, so the `.catch` almost never fires and the returned `error` is discarded. The comment at 162-165 says every failure path deletes the user again. If the delete fails, a confirmed-email `customer` account whose password the administrator chose remains, while the response tells the administrator the creation failed (so they retry with the same email and get "already registered").
- Evidence: `node_modules/@supabase/auth-js/src/GoTrueAdminApi.ts:839-857` (version 2.110.0 in this tree): `deleteUser` returns `{ data: { user: null }, error }` when `isAuthError(error)` and rethrows otherwise. Function runtime uses `npm:@supabase/supabase-js@2` unpinned (`_shared/supabaseClient.ts:1`), so the exact version at runtime is not known here.
- How to reproduce or confirm: Make `deleteUser` fail (for example revoke the service key's access in a local stack) after `admin_set_user_role` is made to fail; the response is 400 and the user remains.
- Impact: An orphaned, unaudited login with an administrator-known password, in the same state the comment says the rollback prevents. Requires two independent failures (role RPC, then delete), so the likelihood is small.
- Confidence: likely (the library behaviour is read; the double failure was not driven).
- Suggested fix: Destructure `error` from the delete, log it with the new user id, and return a message that says the account may exist.
- Live step implied: redeploy of `staff-accounts` (owner action).
- Fixed since the pinned commit: no (same lines in `50a2241`).

### F-EFA-04-S005 When the audit write for a reset or deletion fails, the log line that is documented as "the record" names neither the actor nor the account

- Severity: medium
- Aspect: failure, truth of comments, data
- Where: `supabase/functions/staff-accounts/index.ts:223` and `239`; claim at `supabase/functions/staff-accounts/audit.ts:16-18`
- Effective: yes
- What is wrong: `audit.ts` explains that if the audit row cannot be written after the account really changed, "the row is lost in that case, and the log line is the record". The log lines are `console.error('staff-accounts: password reset done; audit row not written')` and `console.error('staff-accounts: account deleted; audit row not written')`: static strings with no actor id, target id or role. After a deletion the target's profile is gone as well, so nothing can reconstruct who was deleted or by whom. The audit write also fails in a documented case (RPC missing before `20261007120000`, PGRST202, `audit.ts:20-22`).
- Evidence: `index.ts:223` and `index.ts:239` quoted above; `audit.ts` header comment.
- How to reproduce or confirm: Call the handler with `record_admin_action` made to fail (rename the RPC on a local stack) and read the function log; it carries the static string only. Edge function platform logs record the invocation but not the request body.
- Impact: The control is weaker than documented. A credential reset or an account deletion can complete with no durable trace of target or actor. Rare (needs the audit write to fail) but it is the one situation the fallback exists for.
- Confidence: confirmed for the code and the comment; likelihood of the failure unknown.
- Suggested fix: Include `user.id`, `targetId` and the action in the log line (ids only, no email), or retry the audit write once.
- Live step implied: redeploy of `staff-accounts` (owner action).
- Fixed since the pinned commit: no (same lines in `50a2241`).

### F-EFA-04-S006 reset_password changes the password but does not revoke the target's existing sessions

- Severity: low
- Aspect: authorization, failure
- Where: `supabase/functions/staff-accounts/index.ts:215`
- Effective: unknown
- What is wrong: The reset is one call, `admin.auth.admin.updateUserById(targetId, { password })`. The code contains no sign-out or refresh-token revocation for the target. Whether GoTrue invalidates other sessions on an administrator password update is not established by anything in this repository, and the repository's own docs do not say that a reset ends existing sessions. If it does not, an administrator who resets a staff password because the credential was compromised leaves the attacker's session alive until it expires or is refreshed. Deletion does not have the problem (the cascade removes the sessions, and the profile role no longer resolves).
- Evidence: `index.ts:215`; a grep of `docs/STAFF_MANUAL.md` and `docs/ARCHITECTURE.md:196-205` for the reset action and session behaviour finds nothing. GoTrue server behaviour could not be verified offline.
- How to reproduce or confirm: On a local Supabase stack, sign in as a staff account, reset its password through the function, then call `getUser` and a refresh with the old session.
- Impact: Only matters where a reset is used to evict a possibly compromised session. `docs/STAFF_MANUAL.md` does not describe the reset action, so the intended use is not documented.
- Confidence: suspected; a local stack test settles it.
- Suggested fix: If sessions survive, follow the reset with an admin sign-out of that user (or document that delete is the way to evict).
- Live step implied: possible redeploy of `staff-accounts`.
- Fixed since the pinned commit: no (same line in `50a2241`).

### F-EFA-04-S007 A JSON body of `null` makes four handlers throw before any validation

- Severity: low
- Aspect: inputs, failure
- Where: `supabase/functions/whatsapp-send-otp/index.ts:29-35`; `supabase/functions/whatsapp-verify-otp/index.ts:21-27`; `supabase/functions/whatsapp-test-config/index.ts:36-43`; `supabase/functions/staff-accounts/index.ts:99-101`
- Effective: yes
- What is wrong: Each handler wraps `req.json()` in try/catch, which only catches a parse failure. The body `null` parses successfully, so `payload` is `null` and the next line (`payload.purpose`, `payload.phone`, `payload.action`) throws a `TypeError` outside any try block. The platform answers with its own 500, which carries none of this function's CORS headers and none of its generic messages.
- Evidence: `index.ts:29-30` in send-otp: `try { payload = await req.json(); } catch { return ... }` then `index.ts:34` `String(payload.purpose ?? ...)`. Confirmed with node: `JSON.parse('null').purpose` throws `TypeError`.
- How to reproduce or confirm: POST the body `null` with a valid session to each function.
- Impact: Customer-reachable only after sign-in (two functions) or as an administrator (two functions); a 500 and a browser CORS error instead of the documented generic reply. No data effect.
- Confidence: confirmed.
- Suggested fix: Treat a non-object payload as `{}` after parsing.
- Live step implied: redeploy of the four functions.
- Fixed since the pinned commit: no (same code in `50a2241`).

### F-EFA-04-S008 whatsapp-send-otp and whatsapp-verify-otp have no caller anywhere, stay deployed to every signed-in customer, and a code comment names a caller that does not exist

- Severity: low
- Aspect: dead code, truth of comments
- Where: `apps/mobile/src/services/api.ts:692-693` (pinned; `:718-719` in `50a2241`); `supabase/functions/whatsapp-verify-otp/index.ts:56`; `supabase/functions/whatsapp-verify-otp/index.ts:1-4`
- Effective: yes
- What is wrong: The mobile comment says "`whatsapp-send-otp` keeps a caller in the admin console's test-send (src/lib/api.ts)". The console's test-send invokes `whatsapp-test-config` (`src/lib/api.ts:490`, `503-504`); the string `whatsapp-send-otp` does not appear anywhere under `src/`, `apps/` code, `e2e/` or `scripts/` except in comments. The only references to the two functions are `supabase/config.toml`, their own files, `_shared/whatsappSend.ts` comments and the comments in the mobile app. Both remain deployed and reachable by any customer holding a session. In addition, `whatsapp-verify-otp` returns `session: true` (line 56) while its header says it "never issues a login session" and no client reads the field.
- Evidence: `grep -rn "whatsapp-send-otp\|whatsapp-verify-otp" src apps e2e scripts` returns only the comments cited; `src/lib/api.ts:490` `supabase.functions.invoke('whatsapp-test-config', { body })`. The search was validated by the known positive of the same pattern for `whatsapp-test-config` in `src/lib/api.ts`.
- How to reproduce or confirm: Run the grep above on the pinned and the current tree.
- Impact: Two extra authenticated attack surfaces (and the weaknesses in S001 and S002) with no product use; a maintainer reading the comment would believe `whatsapp-send-otp` is exercised by the console and leave it. `docs/WHATSAPP_LOGIN.md:570` calls the feature "still disabled", but both functions only check the `whatsapp` integration row's `enabled` flag, which the live login also needs, so they are not disabled by any switch of their own (whether the row is enabled in Production is not verified here).
- Confidence: confirmed.
- Suggested fix: Correct the comment; the owner decides whether to retire both functions (deleting a deployed function is a CLAUDE.md section 5 action).
- Live step implied: function deletion, if chosen, is an owner-approved action.
- Fixed since the pinned commit: no (comment still present at `apps/mobile/src/services/api.ts:718-719` in `50a2241`).

### F-EFA-04-S009 whatsapp-webhook's authentication logic is covered by no test that could fail

- Severity: low
- Aspect: tests, authorization
- Where: `supabase/functions/whatsapp-webhook/index.ts:21-31` (GET verify), `40-48` (signature gate)
- Effective: yes (the gate exists; the test does not)
- What is wrong: This is an unauthenticated endpoint (`verify_jwt = false`, `config.toml:61-62`) whose only gate is the verify-token comparison and the HMAC check. The sole tests naming it are in `webhookReliabilityWiring.test.ts`: the `rpcError` handling (88-103) and `expect(code('whatsapp-webhook')).toContain('503')` (53), which any `503` anywhere in the code satisfies. The "still rejects a bad signature with 401" test at line 82-84 belongs to the `lazywait-webhook` block. Nothing pins the signature check, its constant-time compare, or that it runs before parsing, so deleting lines 44-48 leaves every test green. `hmacSha256Hex` itself is only tested through `lazywait.test.ts:853`; `timingSafeEqual` is exercised by no `whatsapp` test.
- Evidence: `webhookReliabilityWiring.test.ts:52-54, 82-84, 88-103`; `grep -rn "x-hub-signature" supabase/functions --include=*.test.ts` returns nothing (known positive: the same grep without the filter finds the handler line `whatsapp-webhook/index.ts:44`).
- How to reproduce or confirm: Delete lines 44-48 in a scratch copy and run Vitest; nothing fails (by reading each assertion; not executed here).
- Impact: A regression could accept unsigned bodies. The write surface is `record_whatsapp_message`, an append-only log row with sanitized fields, so the consequence is log pollution, not money or access.
- Confidence: confirmed by reading.
- Suggested fix: Source-shape tests for the verify-token branch and for the signature gate before `JSON.parse`, as the sibling webhook already has.
- Live step implied: none.
- Fixed since the pinned commit: no (`webhookReliabilityWiring.test.ts` unchanged in `50a2241`).

### F-EFA-04-S010 whatsapp-webhook does a service-role read of the provider secrets for every request before any authentication, and reads an unbounded body before the signature check

- Severity: low
- Aspect: failure, data, concurrency
- Where: `supabase/functions/whatsapp-webhook/index.ts:15-18`, `36`
- Effective: yes
- What is wrong: `adminClient()` and `getProviderConfig(admin, 'whatsapp')` (a select of `secret_config` from `integration_settings`) run on every request of any method, including requests that will be rejected for method, token or signature. `req.text()` at line 36 buffers the whole body before the HMAC is checked, with no size limit in the function. Any internet caller can therefore cause one authenticated database read per request.
- Evidence: `index.ts:15-18` runs before the method branches at 21 and 33; `index.ts:36` `const raw = await req.text();` precedes `index.ts:44-47`.
- How to reproduce or confirm: Send `PUT` requests to the endpoint and watch `integration_settings` reads.
- Impact: Cheap load amplification against the database; the platform's own request limits are the only brake. The secrets are not returned to the caller.
- Confidence: confirmed (code); the real cost is not measured.
- Suggested fix: Reject unsupported methods first, and bound the body (`content-length`) before reading it.
- Live step implied: redeploy of `whatsapp-webhook`.
- Fixed since the pinned commit: no (same lines in `50a2241`).

### F-EFA-04-S011 The IP "hash" stored with an OTP challenge is an unsalted SHA-256 of a possibly spoofed address

- Severity: low
- Aspect: data
- Where: `supabase/functions/whatsapp-send-otp/index.ts:13-16`, `49-50`
- Effective: yes
- What is wrong: The IP is hashed with plain SHA-256 and no key. The IPv4 space is about 4.3 billion values, so the hash can be reversed by enumeration; it pseudonymises but does not anonymise. The address is taken from the left-most `x-forwarded-for` entry, which is the part a client can set; it is only used for this stored value, not for any limit.
- Evidence: `index.ts:49` `req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()` and `index.ts:50` `await sha256Hex(ip)`. `docs/RECORD_OF_PROCESSING.md:55` lists "a hash of the IP address" among the data held for sign-in.
- How to reproduce or confirm: Hash any address with SHA-256 and compare with the stored `otp_challenges.ip_hash` (local data only).
- Impact: Personal data is kept as a reversible token until the 24-hour sweep; the stored value may not be the caller's address. Small.
- Confidence: confirmed.
- Suggested fix: Key the hash with the server secret (HMAC) and take the right-most trusted forwarded entry.
- Live step implied: redeploy of `whatsapp-send-otp`.
- Fixed since the pinned commit: no (same lines in `50a2241`).

### F-EFA-04-S012 The OTP pepper is resolved with a read-modify-write of the whole secret_config from a customer-reachable path

- Severity: low
- Aspect: concurrency, data
- Where: `supabase/functions/whatsapp-verify-otp/index.ts:37` calling `supabase/functions/_shared/whatsappSend.ts:306-324`
- Effective: unknown
- What is wrong: `getOtpPepper` calls `resolvePepper`. When neither the environment secret `WHATSAPP_OTP_HMAC_SECRET` nor `secret_config.otp_hmac_secret` is present, it generates a pepper and writes `secret_config = { ...secretConfig, otp_hmac_secret }` back from a snapshot read earlier in the request, and does not check the update's error. Two consequences: a concurrent administrator edit of the provider credentials between the read and the write is overwritten with the stale snapshot; and if the update fails, each call returns a different freshly generated pepper, so every verification fails with the generic message and every send hashes with a pepper that no later request will have. A signed-in customer can trigger it by calling `whatsapp-verify-otp` with their own phone and a six-digit code.
- Evidence: `whatsappSend.ts:312-314` `await admin.from('integration_settings').update({ secret_config: { ...secretConfig, otp_hmac_secret: generated } }).eq('provider_type', 'whatsapp');`; no `error` destructured.
- How to reproduce or confirm: On a clone with the environment secret unset and no `otp_hmac_secret` in `secret_config`, run two concurrent calls; both generate and the last write wins. Whether Production has the environment secret set is not verifiable from the repository (`whatsapp-test-config` reports it as `pepper_set`).
- Impact: Only when the pepper is not provisioned out of band. The exposure is a lost credential edit or an unusable pepper, not a disclosure.
- Confidence: likely; Production configuration unknown.
- Suggested fix: Provision the pepper explicitly and make the resolve path read-only for customers, or write with a conditional update and check its error.
- Live step implied: redeploy of every function bundling `whatsappSend.ts`.
- Fixed since the pinned commit: no (`whatsappSend.ts` unchanged in `50a2241`).

### F-EFA-04-S013 The staff list silently drops branch assignments when that query fails, and the reset and delete role check can be raced

- Severity: info
- Aspect: failure, concurrency
- Where: `supabase/functions/staff-accounts/index.ts:112-116`; `197-202` against `215` and `233`
- Effective: yes
- What is wrong: (a) The `staff_branch_assignments` select ignores `error`, so a failed read shows every branch account as unassigned (`branchId: null`) with no sign of failure. (b) The target's role is read at 197 and the mutation happens at 215 or 233. The re-authorization in between re-checks only the caller, so another administrator promoting that account to `admin` in the gap would let the reset or delete run against an administrator. The window is small and needs two administrators acting at once.
- Evidence: `index.ts:112` `const { data: assignments } = await admin.from('staff_branch_assignments')...` (no `error`); `index.ts:213-215`.
- How to reproduce or confirm: By reading; (b) needs two concurrent administrator sessions.
- Impact: (a) a misleading list that could prompt an administrator to re-pin branches; (b) theoretical.
- Confidence: confirmed (code); (b) not driven.
- Suggested fix: Return 500 on the assignments error; check the role again inside the same statement as the mutation, or accept the window and note it.
- Live step implied: redeploy of `staff-accounts`.
- Fixed since the pinned commit: no.

### F-EFA-04-S014 Smaller observations on the admin test send and the webhook

- Severity: info
- Aspect: money and cost, data, dead code
- Where: `supabase/functions/whatsapp-test-config/index.ts:44-47`; `supabase/functions/whatsapp-webhook/index.ts:58-69`
- Effective: yes
- What is wrong: (a) `test_send` uses the country-agnostic `normalizePhoneE164`, so an AAL2 administrator can send an authentication-template message to any international number; it also creates a real `phone_verification` challenge and takes a slot of the per-phone budget shared with customer login, so a test to a customer's number can delay that customer's next login code (cooldown 60 seconds, 5 per hour). (b) The webhook inserts one log row per status callback with no de-duplication key; Meta's own retries, and any replay of a captured signed body (the signature carries no timestamp), add duplicate rows. (c) Inbound customer messages in the same callback are ignored; only `statuses` are read.
- Evidence: `whatsapp-test-config/index.ts:44` `normalizePhoneE164(payload.phone)`; `20260831130000_otp_login_rate_limit.sql:173-228` (shared reservation table); `whatsapp-webhook/index.ts:57-69`.
- How to reproduce or confirm: By reading; no live send was made.
- Impact: Administrator-only cost and a short login delay; log-table duplicates.
- Confidence: confirmed (code).
- Suggested fix: Restrict the test send to Saudi numbers or an allow-list, label it as sharing the budget, and add a unique index on `(provider_message_id, provider_status)` if duplicates matter.
- Live step implied: none for (a); a migration for the index if chosen.
- Fixed since the pinned commit: no.

## What could not be verified

- Production configuration: whether `WHATSAPP_OTP_HMAC_SECRET` is set, and whether the `whatsapp` integration row is enabled.
- GoTrue's behaviour on an administrator password update (S006), and the exact runtime version of supabase-js (S004), because the Edge runtime imports `npm:@supabase/supabase-js@2` unpinned.
- The wall-clock width of the verify race over the real network (S001); the emulation fixes the window at 50 ms.
- No Vitest mutant was executed (S003, S009): the read-only rule forbids editing the tree, so both are by reading every assertion that names the function.
- `account-delete-request` was outside the package and was not read; S001 notes it only as a place to look.
