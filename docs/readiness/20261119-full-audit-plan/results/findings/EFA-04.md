# EFA-04 findings: Edge Functions staff-accounts, whatsapp-send-otp, whatsapp-test-config, whatsapp-verify-otp, whatsapp-webhook

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object`, all equal to `ledger.tsv`):
`supabase/functions/staff-accounts/index.ts` (1-244),
`supabase/functions/whatsapp-send-otp/index.ts` (1-61),
`supabase/functions/whatsapp-test-config/index.ts` (1-72),
`supabase/functions/whatsapp-verify-otp/index.ts` (1-60),
`supabase/functions/whatsapp-webhook/index.ts` (1-84).

Method. Lenses §5.1 on every line and §5.4. The modules these handlers import
were read for context and belong to other packages: `_shared/cors.ts`,
`_shared/supabaseClient.ts`, `_shared/adminAuth.ts`, `_shared/whatsapp.ts`,
`_shared/whatsappSend.ts`, `_shared/secrets.ts`, `_shared/syncLog.ts`,
`staff-accounts/guards.ts`, `staff-accounts/audit.ts`. Their callers in the web
console (`src/lib/staffAccountsApi.ts`, `src/lib/api.ts:480-500`,
`src/components/admin/StaffAccountsSection.tsx`) and the mobile app
(`apps/mobile/src/services/api.ts:675-697`) were read at the cited lines.
Executed locally only:

- `npx vitest run` on the seven test files that touch these handlers or their
  helpers (`staff-accounts/guards.test.ts`, `staff-accounts/audit.test.ts`,
  `_shared/adminAuthWiring.test.ts`, `_shared/webhookReliabilityWiring.test.ts`,
  `_shared/whatsapp.test.ts`, `_shared/adminAuth.test.ts`,
  `_shared/auditTrailWiring.test.ts`): 7 files, 103 tests, all passed.
- One clone of `sma_chain_template` (`audit_efa_04_1`, dropped afterwards) to
  read the definitions, grants and foreign keys of every RPC and table these
  handlers touch (`pg_get_functiondef`, `proacl`, `pg_constraint`, `cron.job`).
- `node -e "new Response('null').json().then(p => p.action)"` to confirm the
  null-body crash in F-EFA-04-004: `TypeError: Cannot read properties of null (reading 'action')`.

No Deno runtime is installed here, so no handler was executed end to end; the
statements about control flow come from the source. Nothing live was touched.
No critical or high findings.

### F-EFA-04-001 whatsapp-verify-otp enforces the attempt limit by check-then-act, so concurrent guesses each get a try

- Severity: low
- Aspect: OTP, concurrency, authorization
- Where: `supabase/functions/whatsapp-verify-otp/index.ts:40-52`; SQL `public.otp_get_active_challenge`, `public.otp_increment_attempt` (latest definitions from `20260710140000_whatsapp_otp.sql` as built in the chain template)
- Effective: unknown (the function is deployed per `apps/mobile/src/services/api.ts:692-693`, but has no caller in the repository; see F-EFA-04-003)
- What is wrong: the handler reads the challenge (`otp_get_active_challenge`), checks `attempt_count >= max_attempts` in TypeScript, compares the hash, and only then calls `otp_increment_attempt` on a mismatch. Nothing serialises a phone's guesses: N requests that read the challenge before any increment commits all pass the limit check and all get a comparison. The increment's return value is ignored, so the handler never learns that the row became `blocked`. A correct guess then calls `mark_phone_verified`, which also calls `claim_comp_membership(p_user_id, p_phone)` and binds any unclaimed comp-by-phone row to the caller.
- Evidence: `whatsapp-verify-otp/index.ts:46`: `if (Number(ch.attempt_count) >= Number(ch.max_attempts)) return json(...)`; `:49-50`: `if (!timingSafeEqual(candidate, String(ch.otp_hash))) { await admin.rpc('otp_increment_attempt', { p_id: ch.id });`. Local catalog: `otp_get_active_challenge` is a plain `select ... where c.consumed_at is null and c.status = 'pending' ... limit 1` with no `for update`; `otp_increment_attempt` sets `status = case when attempt_count + 1 >= max_attempts then 'blocked' else status end`; `mark_phone_verified` ends `perform public.claim_comp_membership(p_user_id, p_phone);`.
- How to reproduce or confirm: on a local stack, create a `phone_verification` challenge with `max_attempts = 5`, then fire 50 concurrent POSTs with distinct wrong codes as the owning user; count `otp_increment_attempt` calls (or responses) beyond five. Not executed here: no Deno runtime.
- Impact: small. The phone must equal `auth.users.phone` (`:30`), which Supabase Auth set after its own OTP, so in the normal configuration the caller is proving ownership of a phone Auth already proved. The window is the time to the fifth committed increment, the code space is 10^6 and sends are capped at 10 a day per phone (`otp_begin_send`). It matters only if an account can hold a phone Auth did not confirm (dashboard state, unknown) and a pending comp row exists for that phone.
- Confidence: likely for the race (read from code, not executed); suspected for any exploit chain, settled by reading the live Auth phone-confirmation settings.
- Suggested fix: make the attempt check and increment one atomic step in SQL (increment first, refuse when the new count exceeds the limit), or retire the function (F-EFA-04-003).
- Live step implied: a function redeploy or a function deletion, both owner actions (CLAUDE.md §5).

### F-EFA-04-002 whatsapp-verify-otp reports success without checking the consume and mark results, and answers `session: true` though it issues no session

- Severity: low
- Aspect: failure handling, truth of names
- Where: `supabase/functions/whatsapp-verify-otp/index.ts:54-56`, header `:4`
- Effective: unknown (no caller, see F-EFA-04-003)
- What is wrong: `otp_consume` and `mark_phone_verified` are awaited without reading `{ error }`, and supabase-js resolves with `{ error }` rather than throwing (`_shared/supabaseClient.ts:36-39` says so), so the `catch` at `:57` never sees an RPC failure. A failed `mark_phone_verified` still returns `verified: true`. `otp_increment_attempt` at `:50` is likewise unchecked, so a failed increment is a free guess. The success body carries `session: true` while the header says "This endpoint never issues a login session".
- Evidence: `:54-56`: `await admin.rpc('otp_consume', { p_id: ch.id }); await admin.rpc('mark_phone_verified', {...}); return json({ verified: true, session: true, message: 'Phone verified successfully' }, 200);`; `:4`: `// This endpoint never issues a login session.`
- How to reproduce or confirm: on a local stack, revoke EXECUTE on `mark_phone_verified` from `service_role`, verify a correct code, observe `verified: true` and `profiles.phone_verified` unchanged.
- Impact: a customer told their phone is verified when it is not; no money or access effect found.
- Confidence: confirmed from code.
- Suggested fix: read each RPC's `error` and fail the request on it; drop `session` from the body.
- Live step implied: function redeploy (owner action), or deletion with F-EFA-04-003.

### F-EFA-04-003 whatsapp-send-otp and whatsapp-verify-otp have no caller, and the comment that says send-otp keeps one is wrong

- Severity: low
- Aspect: dead code, attack surface, truth of comments
- Where: `supabase/functions/whatsapp-send-otp/index.ts:1-61`, `supabase/functions/whatsapp-verify-otp/index.ts:1-60`; the claim at `apps/mobile/src/services/api.ts:692-693`
- Effective: yes (both are listed in `supabase/config.toml:54-58` with `verify_jwt = true`; the repository records them as deployed)
- What is wrong: a repository-wide search for the two names finds only `config.toml`, the files themselves, `_shared/whatsappSend.ts:9-11` and comments. `apps/mobile/src/services/api.ts:692-693` says "`whatsapp-send-otp` keeps a caller in the admin console's test-send (src/lib/api.ts)", but `src/lib/api.ts:490` invokes `whatsapp-test-config`, which calls `sendOtpViaWhatsApp` directly (`whatsapp-test-config/index.ts:47`). Both functions are reachable by every signed-in customer and each send spends the phone's shared OTP budget (`otp_begin_send` takes the same per-phone advisory lock and counts the same `otp_send_reservations` rows as the login path's `otp_reserve_send`).
- Evidence: `grep -rn "whatsapp-send-otp\|whatsapp-verify-otp" --include=*.ts --include=*.tsx --include=*.toml .` (outside node_modules and this plan) returns only those lines; the same search finds the known positive `src/lib/api.ts:490` for `whatsapp-test-config`.
- How to reproduce or confirm: rerun the search above.
- Impact: unused, customer-reachable code that carries F-EFA-04-001 and F-EFA-04-002; a misleading comment for whoever decides whether to delete it. A customer can only spend their own phone's budget (ownership binding at `whatsapp-send-otp/index.ts:44`).
- Confidence: confirmed in the repository; deployment state is the repository's record, not re-read live.
- Suggested fix: correct the comment; decide whether to delete both functions.
- Live step implied: deleting a deployed function is an owner action (CLAUDE.md §5).

### F-EFA-04-004 A JSON body of `null` throws an uncaught TypeError in four handlers

- Severity: low
- Aspect: inputs, failure handling
- Where: `supabase/functions/staff-accounts/index.ts:100-101`; `supabase/functions/whatsapp-test-config/index.ts:37,43`; `supabase/functions/whatsapp-send-otp/index.ts:30,34`; `supabase/functions/whatsapp-verify-otp/index.ts:22,24`
- Effective: yes
- What is wrong: each handler guards `req.json()` with `try/catch` for unparseable bodies but then reads a property of the result. `null` is valid JSON, so `payload` is `null` and `payload.action` (or `.purpose`, `.phone`) throws. In `whatsapp-verify-otp` the read at `:24` is outside the `try` that starts at `:36`; in the others there is no `try` at all. The runtime answers 500 with no JSON body and no CORS headers, so the console shows a generic network error.
- Evidence: `staff-accounts/index.ts:100-101`: `try { payload = await req.json(); } catch { payload = {}; } const action = str(payload.action);`. Local run: `node -e "new Response('null').json().then(p=>{try{p.action}catch(e){console.log('TypeError:',e.message)}})"` printed `TypeError: Cannot read properties of null (reading 'action')`.
- How to reproduce or confirm: on a local stack, POST the body `null` as an authorised caller to each function.
- Impact: only a hand-built request reaches it, and only after authentication; no state is written before the throw. Cosmetic.
- Confidence: confirmed (property access on null; not executed in the Deno handler).
- Suggested fix: treat a non-object body as `{}`.
- Live step implied: redeploy of each function (owner action).

### F-EFA-04-005 staff-accounts create rollback does not check whether the delete worked

- Severity: low
- Aspect: failure handling, authorization
- Where: `supabase/functions/staff-accounts/index.ts:166-169`
- Effective: yes
- What is wrong: the comment at `:162-165` says every failure after `createUser` deletes the user again, because a leftover account is "a login with no console and no audit trail". The rollback is `await admin.auth.admin.deleteUser(newUserId).catch(() => undefined)`, which catches a throw only; supabase-js Auth admin calls resolve with `{ error }` (the same trap `_shared/supabaseClient.ts:36-39` describes for queries). A failed delete is silent and the caller sees only the role or branch error, while an email-confirmed account with the admin-chosen password and role `customer` remains.
- Evidence: `:167`: `await admin.auth.admin.deleteUser(newUserId).catch(() => undefined);`; `:154`: `email_confirm: true,`.
- How to reproduce or confirm: on a local stack, make `admin_set_user_role` fail (for example a two-character `reason`, which it refuses with 22023) and make the delete fail; observe the remaining user and the 400 that does not mention it.
- Impact: needs two failures in a row. The leftover login is a customer account whose password the admin knows; it reaches no staff surface. The admin may retry with the same email and get "already registered".
- Confidence: likely (supabase-js resolving rather than throwing is documented in this repository; not executed).
- Suggested fix: read `{ error }` from the rollback and say in the response that the account could not be removed, with its id.
- Live step implied: redeploy (owner action).

### F-EFA-04-006 staff-accounts list hides a failed branch read and create echoes a branch it did not assign

- Severity: low
- Aspect: failure handling, correctness
- Where: `supabase/functions/staff-accounts/index.ts:112-116`, `:183`
- Effective: yes
- What is wrong: the `staff_branch_assignments` read at `:112-113` discards its `error`, so on failure every branch account is listed with `branchId: null` and the console shows "No branch" (`src/components/admin/StaffAccountsSection.tsx:268-269`). The create response returns `branchId: branchId || null` for any role, but the branch is written only when `requiresBranch(role)` (`:176`), so a `call_center` request that carries a `branchId` is answered with a branch that was never assigned. The console sends `null` for call-centre accounts (`StaffAccountsSection.tsx:93`), so only a hand-built request sees the second case.
- Evidence: `:112-113`: `const { data: assignments } = await admin.from('staff_branch_assignments').select('user_id, branch_id');`; `:183`: `return json({ id: newUserId, email, role, branchId: branchId || null }, 200);`.
- How to reproduce or confirm: read the lines; locally, revoke SELECT on `staff_branch_assignments` from `service_role` and call `list`.
- Impact: an admin may believe a branch account is unpinned and re-pin it; no access effect.
- Confidence: confirmed from code.
- Suggested fix: return 500 when the assignment read fails; echo the branch only when it was written.
- Live step implied: redeploy (owner action).

### F-EFA-04-007 staff-accounts reset_password probably leaves the target's existing sessions signed in

- Severity: low
- Aspect: staff accounts, session handling
- Where: `supabase/functions/staff-accounts/index.ts:215`
- Effective: yes
- What is wrong: the reset is `admin.auth.admin.updateUserById(targetId, { password })` and nothing else. No call signs the user out or revokes refresh tokens. If GoTrue's admin update does not end sessions (not verified here), a reset made because a shop-floor login leaked does not lock out whoever holds it; only `delete` does.
- Evidence: `:215`: `const { error } = await admin.auth.admin.updateUserById(targetId, { password });` is the only mutation on the `reset_password` path (`:204-225`). The repository describes these accounts as "handed out and revoked by an administrator" (`docs/ARCHITECTURE.md:199-200`).
- How to reproduce or confirm: on a local Supabase stack, sign a branch account in, reset its password through the function, and refresh the old session.
- Impact: a compromised branch or call-centre session keeps branch-scoped access after a reset, until its refresh token is revoked or the account is deleted.
- Confidence: suspected; settled by the local test above or by GoTrue's admin-update source.
- Suggested fix: after a reset, revoke the user's sessions, or tell the admin in the console that a reset does not sign the person out.
- Live step implied: redeploy (owner action).

### F-EFA-04-008 whatsapp-webhook stores a phone number for every delivery callback with no retention and no de-duplication

- Severity: low
- Aspect: data retention, idempotency
- Where: `supabase/functions/whatsapp-webhook/index.ts:58-69`; SQL `public.record_whatsapp_message`, table `public.whatsapp_message_logs`
- Effective: yes
- What is wrong: each status in each signed callback becomes one `insert` with `phone_e164` (`p_phone` from `recipient_id`). Meta sends several statuses per message (sent, delivered, read) and may redeliver, and the signature has no timestamp, so a replayed body inserts again. The table has only a primary key (no unique key on `provider_message_id` and status) and no job deletes from it: in the local catalog only `record_whatsapp_message` and `anonymize_account_data` reference it, while the same search for `otp_challenges` finds the known positive `purge_expired_otp_records` (scheduled as `otp-retention-sweep`). Rows are removed only when a customer deletes their account.
- Evidence: `:61`: `p_phone: st?.recipient_id ? \`+${String(st.recipient_id).replace(/^\+/, '')}\` : null,`. Local: `select proname from pg_proc ... where prosrc ilike '%whatsapp_message_logs%'`returned`record_whatsapp_message`, `anonymize_account_data`; `cron.job` lists no job for the table.
- How to reproduce or confirm: run the two catalog queries above on a clone of the template.
- Impact: phone numbers of everyone who received a code accumulate indefinitely, including people who never finished signing in. Whether a live policy promises a period for this table was not established here.
- Confidence: confirmed for the code and the local schema; the legal promise is unknown.
- Suggested fix: add this table to a retention sweep; optionally de-duplicate on provider message id and status.
- Live step implied: a migration apply (owner action).

### F-EFA-04-009 whatsapp-send-otp stores an unsalted hash of a client-suppliable IP

- Severity: low
- Aspect: personal data, inputs
- Where: `supabase/functions/whatsapp-send-otp/index.ts:13-16,49-50`
- Effective: yes (deployed; no caller, F-EFA-04-003)
- What is wrong: `ip_hash` is `sha256` of the leftmost `x-forwarded-for` entry, with no key. The IPv4 space is small enough to reverse such a hash by enumeration, so it is pseudonymous rather than anonymous. The leftmost entry is also the one a client can set itself, so the value is not trustworthy for abuse analysis. It is not used for rate limiting (`otp_begin_send` ignores it), and `purge_expired_otp_records` deletes the challenge 24 hours after expiry.
- Evidence: `:49-50`: `const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || null; const ipHash = ip ? await sha256Hex(ip) : null;`.
- How to reproduce or confirm: read the lines; hash a known IPv4 address and compare.
- Impact: small: a short-lived, reversible IP record per send.
- Confidence: confirmed from code.
- Suggested fix: use an HMAC with a server secret, or drop the field.
- Live step implied: redeploy (owner action).

### F-EFA-04-010 Comments in staff-accounts and whatsapp-test-config no longer match their code

- Severity: info
- Aspect: truth of comments
- Where: `supabase/functions/staff-accounts/index.ts:14`; `supabase/functions/whatsapp-test-config/index.ts:22`
- Effective: no (comments only)
- What is wrong: `staff-accounts/index.ts:14` says "SECURITY BOUNDARIES — all four matter" and lists five (`:16-44`). `whatsapp-test-config/index.ts:22` says the gate is "confirm their profile role is 'admin'"; the gate at `:31-34` also requires `is_admin()` (role and AAL2), as the comment at `:26-27` says.
- Evidence: the quoted lines.
- How to reproduce or confirm: read the lines.
- Impact: none on behaviour; a reader of `:22` alone would think the role-only defect is still there.
- Confidence: confirmed.
- Suggested fix: update the two comments.
- Live step implied: none (a comment change still redeploys only if bundled with other work).

### F-EFA-04-011 An admin test send spends the target phone's login budget and leaves a pending challenge

- Severity: info
- Aspect: OTP, rate limits
- Where: `supabase/functions/whatsapp-test-config/index.ts:43-51`
- Effective: yes
- What is wrong: `test_send` accepts any E.164 number (`normalizePhoneE164`, not the Saudi-only rule) and calls `sendOtpViaWhatsApp`, which goes through `otp_begin_send`: it inserts an `otp_send_reservations` row counted by the login path's `otp_reserve_send` (same table, same per-phone advisory lock) and a pending `phone_verification` challenge. A test send to a customer's number therefore starts that number's 60-second cooldown and counts toward its 5-an-hour and 10-a-day login limits.
- Evidence: `:47`: `const outcome = await sendOtpViaWhatsApp(admin, norm.e164, 'phone_verification', language);`; local `otp_reserve_send` body: `perform pg_advisory_xact_lock(hashtext(p_phone)::bigint);` and counts `from public.otp_send_reservations`.
- How to reproduce or confirm: on a local clone, call `otp_begin_send` for a phone, then `otp_reserve_send` for the same phone within 60 s; the second is refused with `cooldown`.
- Impact: an admin (AAL2) testing on a real customer's number briefly blocks that customer's sign-in. No other effect.
- Confidence: confirmed from code and the local catalog.
- Suggested fix: document it in the console next to the test-send box, or exempt test sends from the shared budget.
- Live step implied: none for a note; a redeploy for a code change.

### F-EFA-04-012 The "cannot reset an admin's password" boundary is a lexical guard an admin can step around

- Severity: info
- Aspect: staff accounts, authorization
- Where: `supabase/functions/staff-accounts/index.ts:23-27,187-202`
- Effective: yes
- What is wrong: the guard reads the target's role once (`:197-202`) and acts after two further awaits. An admin can demote another (non-last) admin with `admin_set_user_role` (it allows any change except demoting the last admin), reset the password here, and promote them back. Every role change is written to `role_change_audit` and the reset to `admin_action_audit`, and the target's TOTP factor still stands between the new password and AAL2.
- Evidence: `:200`: `if (!isManageable(target.role)) {`; local `admin_set_user_role` body: the only refusal on demotion is `if v_admin_count <= 1 then raise exception 'The last administrator cannot be demoted'`.
- How to reproduce or confirm: on a local clone with two admins, call `admin_set_user_role` to demote one, then the function's `reset_password`.
- Impact: none beyond what an admin can already do; recorded so the header's claim is not read as a hard barrier.
- Confidence: confirmed from code.
- Suggested fix: none needed; optionally reword the header.
- Live step implied: none.
