# EFA-03 second read: auth, OTP, WhatsApp, account deletion, staff, shared core

Second, independent read of package EFA-03 (14 files, every line read from 1 to the last, ranges in `results/coverage/EFA-03.second.tsv`). Lenses: PLAN section 5.1 on every line and section 5.4 (Edge Functions, auth area). Pinned tree: `fe53628` plus the plan. Current tree compared: `50a2241` (2026-11-24 tip).

## Records of the read

- **Independence.** I did not open any finding or coverage file under `results/`. One slip: while looking up the ledger I ran `ls results` once and saw the three top-level names `INTERIM.md`, `coverage` and `cross`. I read nothing inside them and no first-reader finding reached me.
- **Context files read, not audited.** To judge the package I read, without claiming coverage of them: `_shared/authHook.ts`, `_shared/secrets.ts`, `_shared/apiKeys.ts`, `_shared/accountDeletion.ts`, `_shared/cors.ts`, `_shared/supabaseClient.ts`, `staff-accounts/index.ts`, `supabase/config.toml`, and the SQL objects named in each finding.
- **What I executed.** `whatsapp.ts` was imported and run under Node 22 (`--experimental-strip-types`) on edge inputs; its HMAC output was compared with `node:crypto`. SQL behaviour was run on a throwaway clone of `sma_chain_template` (`audit_efa_03_1`), inside transactions that were rolled back; the clone is dropped at the end of this read.
- **What I could not execute.** Deno is not installed here, so no Edge Function, and not `handler_test.ts`, was run. The Edge Function claims below rest on reading the code and on the SQL it calls. Live state (secrets present, `integration_settings` values, order statuses, deployed versions) is **unknown** to me; I used no live tool.

## Edge Function facts observed (input for the matrix)

| Function | verify_jwt | Caller authentication | Client | Tables and RPCs | Outbound | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `auth-send-sms-whatsapp` | false (`config.toml:71-72`) | Standard Webhooks HMAC, timing-safe compare, 300 s tolerance (`_shared/authHook.ts:103-141`) | service role | `integration_settings` (read; write of `otp_hmac_secret` on first use), RPC `otp_reserve_send`, `otp_release_send`, `record_whatsapp_message` | `graph.facebook.com`, host fixed, path pieces from config, 3 s timeout, no retry | Secrets: `SEND_SMS_HOOK_SECRET` or `secret_config.send_sms_hook_secret`, `access_token`, `WHATSAPP_OTP_HMAC_SECRET`. Saudi numbers only. Per-phone budget 60 s, 5 per hour, 10 per day; no per-IP or global budget. Errors returned as HTTP 200 with a hook-shaped body. No CORS. Logs only an error code and message of the limiter. |
| `account-delete-request` | true | `auth.getUser()` on the forwarded JWT; no role, no AAL | user client for `getUser` and `signInWithPassword`; service role for the rest | `account_deletion_requests` (read), RPC `otp_begin_send` (via `whatsappSend`), `otp_get_active_challenge`, `otp_increment_attempt`, `otp_consume`, `create_account_deletion_request`, `auth.admin.signOut` | Meta (via `whatsappSend`), own `account-delete-process` URL from `SUPABASE_URL` | CORS `*`. OTP bound to the auth-owned phone. Rate limit only through `otp_begin_send`. |
| `account-delete-process` | false | secret key on `apikey` (`_shared/apiKeys.ts:123-133`, constant time) or `x-process-secret` checked by RPC `verify_account_deletion_process_secret` | service role | `orders`, `checkout_sessions` (counts), `account_deletion_requests` (fenced updates), RPC `claim_due_account_deletions`, `anonymize_account_data`, `auth.admin.deleteUser` | none | Logs nothing; error bodies are fixed codes and counts. Lease 300 s, batch 5. |
| `account-delete-scheduler` | false | `x-process-secret` checked by the same RPC | service role | RPC `verify_account_deletion_process_secret` | own `account-delete-process` URL, no timeout | Relays upstream status and body. CORS `*`. |

Findings follow, most severe first.

### F-EFA-03-S001  Self-service deletion accepts every role: an administrator or staff account can queue and complete deletion of itself on AAL1 re-verification

- Severity: high
- Aspect: Authorization; Failure; Data (irreversible deletion)
- Where: `supabase/functions/account-delete-request/index.ts:72-104,106-162` (no role read anywhere); `supabase/functions/account-delete-process/index.ts:91-171` (`processOne`: anonymise at `:134`, `deleteAuthUser` at `:139`); DB side: `profiles.id references auth.users(id) on delete cascade` (`20260707…_profiles.sql:6`); the only last-administrator guard is in `admin_set_user_role` (`20260810…_staff_role_administration.sql:99`).
- Effective: yes at the pinned commit; no in the current tree (see Fixed since).
- What is wrong: the request function checks only that the JWT belongs to a real user, then accepts either a WhatsApp code to the account's own phone or the account's own password as re-verification. Neither is AAL2, and neither depends on the account's role. The processor then anonymises and hard-deletes the Auth user without reading `profiles.role`. Every other administrator-grade action in this repository asks `is_admin()` (role and AAL2), and `staff-accounts` refuses to touch an administrator at all. The profile cascades from the Auth row and nothing on that path protects the last administrator.
- Evidence: `account-delete-request/index.ts:76` `const { data: { user } } = await userClient(authHeader).auth.getUser();` then `:89` `const factors = authOwnedFactors(user);`. `grep -n -i "role\|aal\|is_admin"` over the request function finds no line; over the processor it finds only the comment lines 1, 2, 33 and 42 (about the service role). `account-delete-process/index.ts:134` `await admin.rpc('anonymize_account_data', { p_user_id: userId })` and `:139` `await deleteAuthUser(admin, userId);`. Local clone: triggers on `public.profiles` are `set_profiles_updated_at` and `trg_profiles_text_bounds` only. In a rolled-back transaction I inserted an Auth user, set its profile role to `admin`, ran `anonymize_account_data` (returned a summary) and then `delete from auth.users where id = ...`: the count of administrator profiles went from 1 to 0 and the profile row was gone, with no error. The role enum is `customer, admin, accountant, branch_staff, call_center`.
- How to reproduce or confirm: on a local chain clone, run the transaction above. For the function path: sign in as an administrator with a password and no TOTP step (AAL1), call `account-delete-request` with `action: 'submit', method: 'reauth', password: <own password>` (Deno needed; not run here), then run `account-delete-process`. The first call needs no role and the processor then deletes the user.
- Impact: any administrator, branch or call-centre account whose password, or whose WhatsApp number, is held by an attacker with a session can destroy its own account without the second factor every admin RPC demands, and the sole administrator can remove the last way into the console; recovery is a direct database change by the owner. For branch and call-centre staff it deletes their access and branch assignment (cascade) outside the audited `staff-accounts` path. It affects staff only; customers are the intended users of this path.
- Confidence: confirmed for the database outcome (executed) and for the code path (read, no role check present); the Edge Function was not run end to end because Deno is unavailable.
- Suggested fix: refuse non-customer roles in the request function and hold them in the processor for a human; route staff leaving through `staff-accounts` or an administrator; add a database guard so the last administrator profile cannot be removed by any path.
- Live step implied: deploy `account-delete-request` and `account-delete-process`; any database guard is a migration (owner approval, CLAUDE.md section 5).
- Fixed since the pinned commit: yes. Current tree: `account-delete-request/index.ts:83-94` (`decideDeletionAccountGuard`, returns 403 `staff_account`, 500 on a failed role read) and `account-delete-process/index.ts:110-128` (`isCustomerRoleForDeletion`; a staff row goes to `manual_review` with `STAFF_DELETION_HOLD_REASON`), helpers at `_shared/accountDeletion.ts:191-225`. I did not check whether a database-level last-administrator guard exists in the current tree, and I do not know whether the fixed functions are deployed.

### F-EFA-03-S002  A deletion request waits on any order that is not delivered or cancelled, and orders rarely reach either, so self-service deletion stalls for 30 days and then goes to manual review while the app promises automatic completion

- Severity: medium
- Aspect: Correctness; Truth of comments and copy; Failure
- Where: `supabase/functions/account-delete-process/index.ts:27-28` (`MAX_WAIT_MS`, `TERMINAL_ORDER_STATES`), `:109-130` (blocker counts, wait, escalation); `_shared/accountDeletion.ts:58-62` (`classifyBlockers`); `apps/mobile/src/i18n/strings.ts:355-356`.
- Effective: yes (the code runs as written); how many real customers are affected depends on live order statuses, which I did not read.
- What is wrong: the blocker is `status not in ('delivered','cancelled')` for any order of the customer, plus any `payment_method = 'online'` order with `payment_status = 'pending'` (cancelled or not), plus any `pending_payment` checkout session with no expiry test. The Lazywait webhook updates only `lazywait_status` and says it does "NOT auto-flip the customer-facing local order status" (`lazywait-webhook/index.ts:15-17`), and `admin_set_order_status` needs an administrator, so an order nobody advanced blocks deletion for ever; after `MAX_WAIT_MS` (30 days from the request) the row goes to `manual_review`. The app tells the customer "We'll complete your deletion automatically once your current order is finished."
- Evidence: `:28` `const TERMINAL_ORDER_STATES = ['delivered', 'cancelled'];`, `:110-111` `.eq('customer_id', userId).not('status', 'in', ...)`, `:112-113` `.eq('payment_method', 'online').eq('payment_status', 'pending')`, `:114-115` `.eq('status', 'pending_payment')`, `:121-123` `if (Date.now() - requestedAt > MAX_WAIT_MS) { ... status: 'manual_review', manual_review_reason: ...blocked_${blocker}_over_sla`. The order enum is `received, preparing, ready, out_for_delivery, delivered, cancelled` (`20260707…_extensions_enums_helpers.sql:15-16`), so the terminal set is complete and no other state ends an order. `docs/readiness/20261113-card-payments-gaps.md` (PG-21, PG-23) records that live orders stay at Received and that all accounts that ordered would wait; I did not verify those live counts.
- How to reproduce or confirm: on a local clone, create a customer with one `received` order, queue a request, run the processor logic (or its three counts): the blocker is `active_order` on every pass until 30 days after the request.
- Impact: a customer who ordered once cannot have the account deleted without staff action, against the app text, and the repository's own readiness notes call deletion a legal and store requirement (PG-23). Medium rather than high because the request is not lost: it ends in a queue a human can resolve.
- Confidence: confirmed for the code; likely for the live effect (documents claim it, not measured by me).
- Suggested fix: stop treating a POS-accepted or aged order as active, ignore cancelled and expired unpaid items, and correct the copy until then; keep the 30-day escalation.
- Live step implied: deploy `account-delete-process`; possibly a copy change in the next app build.
- Fixed since the pinned commit: no. Current tree `account-delete-process/index.ts:30` (`TERMINAL_ORDER_STATES`), `:132`, `:142` are unchanged apart from the staff hold added at `:110-128`.

### F-EFA-03-S003  The OTP attempt cap on deletion is read, compare, then increment, and a blocked newest challenge revives an older one

- Severity: medium
- Aspect: Concurrency and idempotency; Inputs; Authorization
- Where: `supabase/functions/account-delete-request/index.ts:31-49` (`verifyDeletionOtp`); SQL `otp_get_active_challenge`, `otp_increment_attempt` (`20260710…_whatsapp_otp.sql:202-243`). The same shape is in `whatsapp-verify-otp/index.ts:49` (outside this package).
- Effective: yes.
- What is wrong: (1) the attempt budget is evaluated on a value read before the guess is compared and written back after it, with no lock between the three steps, so N parallel `submit` calls all read `attempt_count` below the cap and each tests a different code. The cap bounds sequential guesses only. (2) `otp_get_active_challenge` returns the newest challenge whose `status = 'pending'`; once five misses set the newest to `blocked`, the same call returns the next older unexpired challenge with a fresh count of zero.
- Evidence: `:41` `if (Number(ch.attempt_count) >= Number(ch.max_attempts)) return false;`, `:43-45` compare then `await admin.rpc('otp_increment_attempt', { p_id: ch.id });`. SQL `otp_get_active_challenge` has no `for update`. Local clone, rolled back: two challenges for one phone and purpose (older one 2 minutes old, newer one now); before any miss the call returned the newer id with attempt_count 0 of 5; after five `otp_increment_attempt` calls the newer row was `blocked` with attempt_count 5, and the next `otp_get_active_challenge` returned the older id with attempt_count 0 of 5.
- How to reproduce or confirm: the SQL half is the transaction above. For the race, send many concurrent `submit` requests with distinct 6-digit codes; the Edge Function was not run here, so the parallel yield per challenge is an estimate (the number of requests that arrive before the fifth increment commits).
- Impact: the guess limit is weaker than the documented five. An attacker needs a valid session JWT of the victim (otherwise `submit` is refused) and gains roughly the number of in-flight requests per challenge, which is small against 1,000,000 codes (order of 0.1 percent per challenge at a few hundred in flight), bounded by 10 sends per day per phone; the victim receives each code on WhatsApp. It weakens the second factor that protects an irreversible deletion.
- Confidence: likely (structure and older-challenge revival executed; parallel yield not measured).
- Suggested fix: make verify atomic in one RPC that locks the challenge row, increments first and compares in SQL, and invalidate older pending challenges when a new one is created or the newest is blocked.
- Live step implied: a migration for the RPC (owner approval) and redeploy of the verify and deletion functions.
- Fixed since the pinned commit: no. Current tree `account-delete-request/index.ts:35,41,44,47` unchanged.

### F-EFA-03-S004  Auth user deletion treats any error whose message contains "not found" as already deleted

- Severity: low
- Aspect: Correctness; Failure; Data
- Where: `supabase/functions/account-delete-process/index.ts:82-89` (`deleteAuthUser`).
- Effective: yes.
- What is wrong: `if (msg.includes('not found') || (error as { status?: number }).status === 404) return; // already gone`. The substring test is not tied to a 404 or to a user, so an unrelated upstream failure whose text contains "not found" (a missing function, relation or key) makes `deleteAuthUser` return, the processor goes on to `transition(... 'completed' ...)`, and the request is recorded as completed while the Auth user, with its phone and email, still exists.
- Evidence: `:85-86` `const msg = (error.message ?? '').toLowerCase(); if (msg.includes('not found') || ...status === 404) return;`. I could not trigger a real GoTrue 5xx here; the logic is read from the code.
- How to reproduce or confirm: stub `admin.auth.admin.deleteUser` to return `{ error: { message: 'schema "auth" not found', status: 500 } }` and run `processOne`; it reports `completed`.
- Impact: an erasure recorded as done that was not, on a rare upstream error; the retry and manual-review safety net is bypassed.
- Confidence: suspected (needs a stubbed or real upstream error to settle).
- Suggested fix: accept only a 404 or the GoTrue `user_not_found` code.
- Live step implied: deploy `account-delete-process`.
- Fixed since the pinned commit: no. Current tree `account-delete-process/index.ts:88` unchanged.

### F-EFA-03-S005  The staff audit helper says the log line is the record when the audit write fails, but the log lines carry no actor or target

- Severity: low
- Aspect: Failure (visibility); Truth of comments; Data
- Where: `supabase/functions/staff-accounts/audit.ts:11-18`; log lines at `supabase/functions/staff-accounts/index.ts:223` and `:239` (outside this package).
- Effective: yes.
- What is wrong: `audit.ts` explains that when the Admin API call succeeds and the audit write fails, "the handler still returns the real outcome and logs a line ... The row is lost in that case, and the log line is the record." The lines are `console.error('staff-accounts: password reset done; audit row not written');` and `console.error('staff-accounts: account deleted; audit row not written');`. Neither names the acting administrator, the target id or the target role, so if the write fails the record of who deleted or reset which account is not reconstructible from the log.
- Evidence: the quotes above; `staffAuditArgs` holds `p_actor`, `p_target_id`, `p_detail.target_role` and `recordStaffAction` returns only a boolean (`audit.ts:54-65`).
- How to reproduce or confirm: make `record_admin_action` refuse (revoke execute from the service role on a clone, or deploy before `20261007…`, which the header names) and perform a reset: the only trace is the fixed sentence.
- Impact: an administrative deletion or password reset can leave no audit row and no attributable log, in the cases the helper was written for.
- Confidence: confirmed.
- Suggested fix: log the actor and target ids and the action (ids only, no password) on the failure path, as the comment promises.
- Live step implied: deploy `staff-accounts`.
- Fixed since the pinned commit: no. Current tree `staff-accounts/index.ts:223,239` unchanged.

### F-EFA-03-S006  The login hook claims to fail closed, but a missing gate row passes straight to delivery, and the wiring test pins that shape

- Severity: low
- Aspect: Failure; Truth of comments; Tests
- Where: `supabase/functions/auth-send-sms-whatsapp/index.ts:134-140`; `supabase/functions/_shared/whatsappLoginSendWiring.test.ts:205-215` (regex at `:211`).
- Effective: yes (latent: the SQL function always returns one row today).
- What is wrong: the comment block at `:100-116` argues the reservation must fail closed. The code is `const gate = Array.isArray(gateRows) ? gateRows[0] : gateRows;` then `if (gate && gate.allowed === false) { return hookError(429, ...) }`. If `gateRows` is `null`, empty or has `allowed` null, the condition is false and `deliverOtpTemplate` runs with no reservation. The test requires exactly the pattern `if (...<gate>.allowed === false) {` and so would reject a safer `!gate?.allowed` rewrite.
- Evidence: the lines quoted above; local clone, `otp_reserve_send` returns exactly one row in both the allowed and the refused case (`allowed t, reason ok, reservation_id` set; then `allowed f, reason cooldown, reservation_id` null), so today the path is unreachable.
- How to reproduce or confirm: stub the RPC to return `{ data: [], error: null }` against the handler; delivery proceeds.
- Impact: none while the RPC keeps its shape; if it is altered, replaced or returns no row, the only per-phone throttle on a billable channel silently disappears, which is the failure the comment says was removed.
- Confidence: confirmed for the code, no live effect today.
- Suggested fix: refuse unless `gate?.allowed === true`, and change the test to match.
- Live step implied: deploy `auth-send-sms-whatsapp`.
- Fixed since the pinned commit: no. Current tree `auth-send-sms-whatsapp/index.ts:134,138` unchanged.

### F-EFA-03-S007  `num()` turns null, empty string and false into 0, so a blank numeric setting zeroes the OTP lifetime, attempt cap or cooldown

- Severity: low
- Aspect: Inputs; Correctness
- Where: `supabase/functions/_shared/whatsappSend.ts:60` (`num`), `:122-124` (`otp_ttl_minutes`, `max_attempts`, `resend_cooldown_seconds`).
- Effective: yes (latent; the admin console form does not expose these three keys, and the seeded values are numbers).
- What is wrong: `function num(v: unknown, d: number): number { const n = Number(v); return Number.isFinite(n) ? n : d; }`. `Number(null)`, `Number('')`, `Number(false)` and `Number([])` are 0, which is finite, so the default `d` is used only for non-numeric text and `undefined`. A stored `null` or blank gives a TTL of 0 minutes (`expiresAt` equals now, every code is dead on arrival), `maxAttempts` 0 (every attempt refused) or a cooldown of 0 (the 60 s cooldown disappears). Negative values are accepted too.
- Evidence: node: `Number(null), Number(''), Number(false), Number([]), Number(undefined), Number('abc')` print `0 0 0 0 NaN NaN`. Local clone: `otp_reserve_send(phone, 'auth_login', 0, 5, 10)` called straight after a successful reservation returned `allowed t, reason ok`, while the same call with a 60 s cooldown returned `cooldown`.
- How to reproduce or confirm: set `public_config.resend_cooldown_seconds` to `null` through the settings RPC on a clone and call the hook logic.
- Impact: a mistaken or API-written blank breaks phone verification and deletion codes (TTL, attempts) or removes the login cooldown (the hourly and daily caps still hold). Needs an administrator write.
- Confidence: confirmed (semantics executed); no trigger known.
- Suggested fix: treat null and blank as missing and clamp to sane bounds.
- Live step implied: deploy the five functions that bundle `whatsappSend.ts`.
- Fixed since the pinned commit: no. Current tree `_shared/whatsappSend.ts:60` unchanged.

### F-EFA-03-S008  The generated OTP pepper is written without a lock or a result check, so concurrent first use or a failed write leaves codes that cannot verify

- Severity: low
- Aspect: Concurrency and idempotency; Failure
- Where: `supabase/functions/_shared/whatsappSend.ts:83-93` (`resolvePepper`), reached from `getOtpPepper` (`:97-101`) and `resolveWhatsAppConfig` (`:116`).
- Effective: yes while neither `WHATSAPP_OTP_HMAC_SECRET` (16 characters or more) nor `secret_config.otp_hmac_secret` exists; unknown for live.
- What is wrong: with no stored pepper the function generates one, issues an `update` and returns the new value without reading the update's `error` or affected rows, and without serialising callers. Two concurrent first calls produce two different peppers and the last write wins, so a challenge hashed with the losing pepper can never verify. If the update fails, the in-memory pepper is used for that challenge, the verifying request generates yet another, and verification fails. The update also writes back the whole `secretConfig` snapshot it read, so a concurrent administrator save of other secrets can be overwritten. The login hook also reaches this write through `resolveWhatsAppConfig` although it never uses the pepper.
- Evidence: `:88-92` `const generated = randomSalt(32); await admin.from('integration_settings').update({ secret_config: { ...secretConfig, otp_hmac_secret: generated } }).eq('provider_type', 'whatsapp'); return generated;`. `upsert_integration_settings` merges (`coalesce(s.secret_config, '{}'::jsonb) || p_secret_config`, `20260710…_email_integration.sql:58`), so ordinary admin saves keep the pepper; only the race above can lose it.
- How to reproduce or confirm: with no pepper configured, fire two parallel first sends on a clone; or make the update fail (revoke update) and send then verify.
- Impact: a one-time window at first use or after a rotation; a few codes fail to verify. No security loss: a lost pepper only invalidates codes.
- Confidence: likely.
- Suggested fix: provision the pepper once, check the update result, and update only the one key atomically (`jsonb_set` or a set-if-absent RPC).
- Live step implied: deploy the five bundling functions.
- Fixed since the pinned commit: no. Current tree `_shared/whatsappSend.ts:83-93` unchanged.

### F-EFA-03-S009  Every WhatsApp send record, with the recipient number and the provider error text, is kept until the account is deleted

- Severity: low
- Aspect: Data (retention); Failure (silent log write)
- Where: `supabase/functions/_shared/whatsappSend.ts:209-214` (`record_whatsapp_message`); retention gap: `20260911…_otp_retention_sweep.sql:78-87` sweeps `otp_challenges` and `otp_send_reservations` only.
- Effective: yes.
- What is wrong: each login attempt for any Saudi number, customer or not, writes a `whatsapp_message_logs` row with the number, template, status and up to 300 characters of provider error text (`whatsapp.ts:221`; the text is whatever Meta returns and could contain the recipient). Nothing deletes the row except `anonymize_account_data` for a known account. The write's result is also not inspected, so a failing log write is silent.
- Evidence: `:209-214` the `await admin.rpc('record_whatsapp_message', { ... p_raw: sanitized })` call with no destructured `error`; the sweep migration lines named above; `docs/RECORD_OF_PROCESSING.md:106-114` records the same gap ("Sign-in send records have no time limit").
- How to reproduce or confirm: read the two retention functions; on a clone, call the hook path for a number that never registers and inspect the table after the sweep.
- Impact: indefinite retention of numbers of people who started sign-in and never finished, against the stated short retention for sign-in data; a failed log write removes the evidence the hook's timeout design relies on.
- Confidence: confirmed for the code; the same gap is already documented by the owner side.
- Suggested fix: a retention period and sweep for the table (owner decision on the period), and log the failed insert with its code.
- Live step implied: a migration for the sweep (owner approval); redeploy of the bundling functions for the logging line.
- Fixed since the pinned commit: no. Current tree: `whatsapp_message_logs` is touched only by erasure migrations, and `_shared/whatsappSend.ts:209` is unchanged.

### F-EFA-03-S010  The invisible-character set misses U+061C and similar marks, so some pasted Arabic numbers are refused

- Severity: low
- Aspect: Inputs (Arabic and bidi text); Truth of comments
- Where: `supabase/functions/_shared/whatsapp.ts:21-25,32-41` (mirrored in `apps/mobile/src/lib/phone.ts:24-44`).
- Effective: yes.
- What is wrong: the comment says the function drops "zero-width and bidi control marks that RTL keyboards wrap around numbers". The list covers U+200B to U+200F, U+202A to U+202E, U+2066 to U+2069 and U+FEFF. It omits U+061C (Arabic letter mark, the bidi mark Arabic text most often carries), U+2060, U+00AD and fullwidth digits. Such a character survives into the `^[\d+\s().-]+$` test and the number is rejected.
- Evidence: Node run of `normalizeSaudiPhoneE164`: U+200E in front of a valid mobile is accepted; U+061C, U+2060 and U+00AD give `{"ok":false}`; Arabic-Indic and Persian digits are folded and accepted. The SQL normaliser `normalize_ksa_e164` accepted the U+061C form on the clone, so the two do not agree.
- How to reproduce or confirm: call the function with a U+061C character followed by a Saudi mobile written `05` plus 8 digits.
- Impact: fail-closed and cosmetic: a customer pasting such a number sees "Enter a Saudi mobile number" and must retype it. No bypass.
- Confidence: confirmed.
- Suggested fix: strip the Unicode format characters (`\p{Cf}`) in both copies and add them to the test lists.
- Live step implied: redeploy the bundling functions and ship the mobile copy in the next build.
- Fixed since the pinned commit: no. Current tree `_shared/whatsapp.ts:22` and `apps/mobile/src/lib/phone.ts` unchanged.

### F-EFA-03-S011  `timingSafeEqual` and `hmacSha256Hex` in `whatsapp.ts` have no test, although the Meta webhook signature check and every OTP comparison use them

- Severity: medium
- Aspect: Tests; Authorization
- Where: `supabase/functions/_shared/whatsapp.ts:147-161`; users `whatsapp-webhook/index.ts:45-46`, `whatsapp-verify-otp/index.ts:49`, `account-delete-request/index.ts:43`; suite `_shared/whatsapp.test.ts:1-5` (imports).
- Effective: yes.
- What is wrong: the suite imports `normalizePhoneE164, normalizeSaudiPhoneE164, generateOtp, hashOtp, randomSalt, buildOtpTemplateMessage, sanitizeProviderResponse` and nothing else. No other test imports `_shared/whatsapp`. The same names exist and are tested in `lazywait.ts` and `authHook.ts`, which proves nothing about these copies. The header also says the normaliser "must stay behaviourally identical" to the app's, yet no test runs both.
- Evidence: `grep` of every `*.test.ts` and `*_test.ts` for imports of the module returns only `whatsapp.test.ts`. I ran both functions: `hmacSha256Hex` equals `node:crypto` HMAC-SHA256 on an Arabic body, and `timingSafeEqual` returns true, false, false and true for equal, different, different-length and empty inputs, so the code is correct today.
- How to reproduce or confirm: change `timingSafeEqual` to always return true and run the suite; it stays green.
- Impact: a regression in the webhook authenticator or the OTP comparator would pass CI; the app-versus-server phone parity is unguarded.
- Confidence: confirmed.
- Suggested fix: add direct cases for both helpers and a parity test that runs the server and mobile normalisers over one list.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `_shared/whatsapp.test.ts` unchanged.

### F-EFA-03-S012  Header comments name the old service-role bearer, and one test comment misdescribes its case

- Severity: low
- Aspect: Truth of comments
- Where: `supabase/functions/account-delete-process/index.ts:1-3`; `supabase/functions/account-delete-scheduler/index.ts:5-6`; `supabase/functions/_shared/whatsapp.test.ts:23`.
- Effective: yes.
- What is wrong: the processor header says it is "authenticated by the service-role bearer or a Vault-backed shared secret", and the scheduler header says it calls the processor "with the built-in service-role bearer". Since the legacy key was removed the code accepts only a secret key on `apikey` (`_shared/apiKeys.ts:123-133`), the same file says at `:41-42` that "The legacy `Bearer <service_role>` form is no longer accepted", and `handler_test.ts:238-243` asserts that no bearer is sent. The test comment `// stripped → still valid? ensure sanitized` describes input that is rejected, not stripped.
- Evidence: quotes above.
- How to reproduce or confirm: read the lines.
- Impact: an operator following the header would look for the wrong credential during an incident.
- Confidence: confirmed.
- Suggested fix: correct the three comments.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `account-delete-process/index.ts:1-3` and `account-delete-scheduler/index.ts:5-6` unchanged.

### F-EFA-03-S013  There are five copies of the constant-time string comparison

- Severity: info
- Aspect: Dead and duplicate code
- Where: `supabase/functions/_shared/whatsapp.ts:156`, `_shared/authHook.ts:58`, `_shared/apiKeys.ts:109` (`sameSecret`), `_shared/moyasar.ts:159`, `_shared/lazywait.ts:1049`.
- Effective: yes.
- What is wrong: the same loop (`diff |= a.charCodeAt(i) ^ b.charCodeAt(i)`) with the same early return on a length difference is repeated five times, each with its own tests or none (S011). A fix to one copy, for example a code-point or length-hiding change, does not reach the others.
- Evidence: `grep -n "diff |= "` over `supabase/functions` lists the five files.
- How to reproduce or confirm: run the grep.
- Impact: maintenance risk only; the copies are equivalent today.
- Confidence: confirmed.
- Suggested fix: one shared module with one test file.
- Live step implied: redeploy of every function that bundles a changed copy.
- Fixed since the pinned commit: no (same five definitions in the current tree, not rechecked line by line).

### F-EFA-03-S014  The public secret-gated endpoints do service-role database work before the caller is authenticated, and the processor has a second copy of the scheduler's gate

- Severity: low
- Aspect: Authorization; Failure (abuse cost)
- Where: `supabase/functions/auth-send-sms-whatsapp/index.ts:40-48` (config read before the signature check at `:59`); `supabase/functions/account-delete-scheduler/handler.ts:33-44` (RPC for any non-empty `x-process-secret`); `supabase/functions/account-delete-process/index.ts:45-51` (second gate for the same secret).
- Effective: yes.
- What is wrong: all three functions are `verify_jwt = false` and, with no rate limit of their own, any anonymous caller causes a service-role `integration_settings` read (hook) or a Vault digest RPC (scheduler, processor) per request. The cron path goes through the scheduler only, so the processor's own `x-process-secret` branch is a second public door to the same secret that the schedule never uses.
- Evidence: `index.ts:41,46` `const admin = adminClient();` `try { providerCfg = await getProviderConfig(admin, 'whatsapp'); }` before `:59` `verifyStandardWebhook`; `handler.ts:41` `await admin.rpc('verify_account_deletion_process_secret', { p_secret: candidate })`; `process/index.ts:45-50`.
- How to reproduce or confirm: post garbage to each function and watch the database calls.
- Impact: low-cost load amplification and a larger guessing surface. The scheduler secret is compared by SHA-256 digest inside Postgres, so timing leaks nothing useful, and its entropy is unknown to me.
- Confidence: confirmed for the ordering; the abuse cost is not measured.
- Suggested fix: verify the signature before the config read in the hook, remove the processor's `x-process-secret` branch if the scheduler stays the only caller, and rely on gateway limits for the rest.
- Live step implied: deploy the affected functions.
- Fixed since the pinned commit: no. Current tree `auth-send-sms-whatsapp/index.ts:41-48`, `account-delete-process/index.ts:45-52` unchanged.

### F-EFA-03-S015  The hook awaits after its first guarded read are not wrapped, so a thrown error is an HTTP 500 rather than a hook-shaped answer

- Severity: info
- Aspect: Failure
- Where: `supabase/functions/auth-send-sms-whatsapp/index.ts:80,117,144,150`.
- Effective: yes.
- What is wrong: the first config read is in a `try`/`catch` (`:46`); `resolveWhatsAppConfig` (which calls `getProviderConfig`, and that `throw`s on a database error, `_shared/secrets.ts:29`), the reservation, delivery and release are not. A transient database error between the two reads makes the handler reject and the runtime answers 500, which Supabase Auth surfaces as a generic hook error, while every other failure is a 200 with `{ error: { http_code, message } }`.
- Evidence: the lines named above and `_shared/secrets.ts:29` `if (error) throw error;`.
- How to reproduce or confirm: stub the second `integration_settings` read to throw.
- Impact: only a less specific error for the customer; no reservation is leaked on that path (the throw comes before the reservation, and the later calls do not throw in supabase-js).
- Confidence: likely.
- Suggested fix: one outer `try`/`catch` returning `hookError(503, ...)`.
- Live step implied: deploy `auth-send-sms-whatsapp`.
- Fixed since the pinned commit: no. Current tree `auth-send-sms-whatsapp/index.ts:80,117,144` unchanged.
