# EFA-03 findings: WhatsApp helpers and sender, the login SMS hook, account deletion (request, process, scheduler) and the staff-accounts guards

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object`, all equal to `ledger.tsv`):
`_shared/whatsapp.test.ts` (1-146), `_shared/whatsapp.ts` (1-223),
`_shared/whatsappLoginSendWiring.test.ts` (1-230), `_shared/whatsappSend.ts`
(1-217), `account-delete-process/index.ts` (1-206),
`account-delete-request/index.ts` (1-165), `account-delete-scheduler/handler.ts`
(1-65), `account-delete-scheduler/handler_test.ts` (1-264),
`account-delete-scheduler/index.ts` (1-9), `auth-send-sms-whatsapp/index.ts`
(1-156), `staff-accounts/audit.test.ts` (1-53), `staff-accounts/audit.ts`
(1-65), `staff-accounts/guards.test.ts` (1-74), `staff-accounts/guards.ts`
(1-50).

Method. Lenses §5.1 on every line and §5.4. Database objects these functions
call were read at their effective definitions (named in each finding) but are
audited in DBM packages. Executed, local only:

- `npx vitest run` on the four Vitest files here: 4 files, 41 tests, all pass.
- A scratch copy of `whatsapp.ts` run under `node --experimental-strip-types`
  to probe normaliser inputs and the `num()` coercion (outputs quoted below).
- One clone of `sma_chain_template` (`audit_efa_03_1`, dropped afterwards) to
  run the OTP read/increment interleaving.
- Not executed: `account-delete-scheduler/handler_test.ts` (no `deno` binary
  here; CI runs it at `.github/workflows/production-gates.yml:121`), and no
  Edge handler was run end to end (no local Edge runtime).

Already recorded elsewhere and not duplicated: the cancelled-unpaid-online
deletion blocker and the fail-open count coercion that feed
`account-delete-process` (F-EFA-01-001, F-EFA-01-002); the OTP attempt-cap race
at the database layer and its `whatsapp-verify-otp` caller (F-DBM-03-001).

Nothing live was touched. No critical or high findings.

### F-EFA-03-001 The account-deletion OTP cap does not bound guesses: concurrent submits each get one, on an irreversible action

- Severity: medium
- Aspect: authorization, concurrency and idempotency, account deletion, tests
- Where: `supabase/functions/account-delete-request/index.ts:31-49` (`verifyDeletionOtp`), reached from `:123-124`; database side `supabase/migrations/20260710140000_whatsapp_otp.sql` (`public.otp_get_active_challenge`, `public.otp_increment_attempt`, `public.otp_consume`)
- Effective: yes (the deployed shape of this function at the pinned commit; each RPC has exactly one definition in `supabase/migrations/*.sql`, the file above)
- What is wrong: the cap is checked from the row the request read, and the miss is recorded afterwards. `otp_get_active_challenge` is a plain select with no lock or reservation, so every submit whose read lands before the fifth `otp_increment_attempt` passes `attempt_count >= max_attempts` and gets a guess. A correct guess whose read preceded the block still calls `otp_consume`, which has no `status = 'pending'` condition, and returns true. So on this path the number of guesses per challenge is bounded by how many requests an attacker can have in flight, not by `max_attempts` (5). The deletion endpoint is the one place where this matters most: a successful submit enqueues an irreversible erasure (`:131-133`) and signs out every session (`:142-145`).
- Evidence: `account-delete-request/index.ts:35-47`: `const { data: rows } = await admin.rpc('otp_get_active_challenge', ...)` then `if (Number(ch.attempt_count) >= Number(ch.max_attempts)) return false;` then the hash compare, then `await admin.rpc('otp_increment_attempt', { p_id: ch.id });` on a miss and `await admin.rpc('otp_consume', { p_id: ch.id });` on a match, neither result read. Executed on clone `audit_efa_03_1`: inserted one `account_deletion` challenge with `max_attempts 5`; six calls of `otp_get_active_challenge` made before any increment each returned the row as `0/5`; six `otp_increment_attempt` calls then returned 1 to 6 and left `attempt_count 6, status blocked`; `otp_consume` on that blocked id still succeeded. No test exercises `verifyDeletionOtp`: `grep -rn "verifyDeletionOtp" supabase apps` finds only its definition and call site (the same grep for `verifyPassword` finds its definition and call, so the search works), and `grep -rl "otp_increment_attempt" supabase/tests` returns nothing (F-DBM-03-001 records the same search with a known positive).
- How to reproduce or confirm: the database half as above on a clone. The concurrency half needs `account-delete-request` served locally with a test user who holds a session and a pending `account_deletion` challenge, and N parallel `submit` requests with distinct wrong codes: count the requests that reached the compare (all N) against `max_attempts`.
- Impact: an attacker who already holds a customer's access token (a stolen or leaked session) but not their phone can try to delete the account. Per challenge they get as many guesses as they can have in flight; `send_otp` mints a new challenge within the shared budget (cooldown 60 s, 5 an hour, 10 a day). With, for example, 500 requests in flight per challenge, ten challenges a day give about 5,000 guesses against 1,000,000 codes, about 0.5 percent a day. Low probability, but the outcome is unrecoverable erasure, and the re-verification exists precisely to stop a session holder. No exposure without a stolen session.
- Confidence: confirmed for the read/compare/increment ordering and the database behaviour (executed); likely for the concurrent bypass end to end (follows from the code; not run against a served function).
- Suggested fix: make check, compare-count and consume one atomic database step (an RPC that locks the row `for update`, increments, and returns whether the attempt is still within the cap, or that compares the hash itself), make `otp_consume` require `status = 'pending'` and report whether it consumed, and add a test for the deletion path.
- Live step implied: a migration apply and a redeploy of `account-delete-request` (and `whatsapp-verify-otp`, which shares the pattern), each an owner action under CLAUDE.md §5.

### F-EFA-03-002 The login hook delivers to the normalised number, but Supabase Auth keys the account on the raw phone, so one WhatsApp number can hold several accounts

- Severity: low
- Aspect: authentication, inputs, truth of documents
- Where: `supabase/functions/auth-send-sms-whatsapp/index.ts:63-69,117-118,144`; `supabase/functions/_shared/whatsapp.ts:53-68`; claim in `docs/WHATSAPP_LOGIN.md:16-30`
- Effective: yes
- What is wrong: the hook normalises the payload phone and sends the code to `norm.e164`, but it never checks that the payload phone already is that canonical form. Supabase Auth creates and signs in the account under the phone it was given. Its validator strips a leading `+` and accepts `^[1-9][0-9]{1,14}$` (`supabase/auth` `internal/api/phone.go`, public master, read 2026-11-19: `var e164Format = regexp.MustCompile("^[1-9][0-9]{1,14}$")` and `formatPhoneNumber` = `strings.ReplaceAll(strings.TrimPrefix(phone, "+"), " ", "")`). So a direct call to `/auth/v1/otp` with `+5XXXXXXXX` (9 digits) or `+96605XXXXXXXX` passes Auth, reaches the hook, and the hook sends the code to `+9665XXXXXXXX`. Verifying that code signs in an account whose `auth.users.phone` is `5XXXXXXXX` or `96605XXXXXXXX`, distinct from the canonical `9665XXXXXXXX` account. The same mapping sends a code meant for a 9-digit foreign number beginning with 5 (for example a `+508` Saint Pierre number) to an unrelated Saudi number. The document says "Every number resolves to `+9665XXXXXXXX` or is rejected", which is true of the delivery address and not of the account identity.
- Evidence: `index.ts:68`: `const norm = normalizeSaudiPhoneE164(parsed.data.phone);` and `:144`: `deliverOtpTemplate(admin, cfg, norm.e164, parsed.data.otp, 'auth_login')`; `parsed.data.phone` is never compared to `norm.e164`. Probe of `normalizeSaudiPhoneE164` on a scratch copy (digits shown as X here): `"5XXXXXXXX"` and `"96605XXXXXXXX"` both return the canonical `+9665XXXXXXXX`, and both `"+508XXXXXX"` and `"508XXXXXX"` return `+966508XXXXXX`; the suite pins the first two as accepted (`whatsapp.test.ts:38-40`). `handle_new_user` copies `new.phone` unchanged into `profiles.phone_number` (`supabase/migrations/20260827100000_comp_members_by_phone.sql:197-203`, redefined later at `20261005120000_server_input_bounds.sql:250`). The app always sends the canonical form (`apps/mobile/src/lib/phone.ts:11-15`), so only a caller that bypasses the app reaches this.
- How to reproduce or confirm: on a local Supabase stack with the hook wired to a stub Graph API, call `signInWithOtp` with `+5XXXXXXXX` and then with `+9665XXXXXXXX` (the same eight digits): both stub sends go to `9665XXXXXXXX`, and `auth.users` holds two rows. Not run here (no local Auth stack); the deployed Auth version's validator was not read.
- Impact: the person who controls one Saudi WhatsApp number can open up to three accounts (`9665…`, `5…`, `96605…`). Controls keyed on the account rather than the phone are multiplied by three, for example per-customer order limits; comp membership binds to the first claimant only (`claim_comp_membership`, `20260827100000_comp_members_by_phone.sql:147-179`) and the send budget is per normalised phone, so neither is multiplied. A Saudi number can receive unsolicited codes when a foreign 9-digit number beginning with 5 is entered, no worse than entering the Saudi number directly. No account of another person can be reached.
- Confidence: likely. The hook code is confirmed; that the deployed Supabase Auth accepts the 9-digit and 13-digit forms is taken from its public source, not measured.
- Suggested fix: in the hook, refuse unless the payload phone, with any leading `+` removed, equals `norm.e164` without its `+`; keep the folding in the app.
- Live step implied: a redeploy of `auth-send-sms-whatsapp` (owner action).

### F-EFA-03-003 The pepper fallback rewrites all of `secret_config` from a stale copy and ignores the write's result

- Severity: low
- Aspect: concurrency, failure, secrets
- Where: `supabase/functions/_shared/whatsappSend.ts:83-93` (`resolvePepper`), reached from `:97-101` (`getOtpPepper`) and `:116` (`resolveWhatsAppConfig`, so on every login hook call)
- Effective: unknown. The fallback runs only when `WHATSAPP_OTP_HMAC_SECRET` is unset (or shorter than 16) and `secret_config.otp_hmac_secret` is absent; whether either is set in Production was not read.
- What is wrong: when no pepper exists, each caller generates its own and writes `secret_config: { ...secretConfig, otp_hmac_secret: generated }`, where `secretConfig` is the copy read earlier in that request. Two first calls at once persist two different peppers, last writer wins, and a challenge hashed under the losing pepper can never verify. The write also replaces every other key with the request's snapshot, so an admin's concurrent change to `access_token` or `send_sms_hook_secret` can be reverted. The update's error is not read: if it fails, the function returns a pepper that was never stored, the next request generates another, and every phone-verification and deletion code fails to verify with no signal.
- Evidence: `whatsappSend.ts:88-92`: `const generated = randomSalt(32); await admin.from('integration_settings') .update({ secret_config: { ...secretConfig, otp_hmac_secret: generated } }) .eq('provider_type', 'whatsapp'); return generated;`.
- How to reproduce or confirm: with the env pepper unset and the key removed, call `getOtpPepper` twice concurrently against a local database and read `secret_config` back; or make the update fail (revoke UPDATE) and observe two calls returning different values.
- Impact: a one-time window at first configuration, or a silent total failure of WhatsApp phone verification and OTP deletion re-verification if the write fails. Login itself does not use the pepper.
- Confidence: confirmed in code; effect in Production unknown (depends on configuration not read).
- Suggested fix: require the env pepper (fail closed without it), or set the key with a single conditional JSON update that only adds it when absent, and check the error.
- Live step implied: possibly setting `WHATSAPP_OTP_HMAC_SECRET` (an owner secret action) and a redeploy of the five functions that bundle the module.

### F-EFA-03-004 `num()` reads a null or empty configuration value as 0, which removes the resend cooldown or expires every code at creation

- Severity: low
- Aspect: inputs, correctness
- Where: `supabase/functions/_shared/whatsappSend.ts:60` (`num`), used at `:122-124`
- Effective: yes (reachable only through admin-edited `integration_settings.public_config`)
- What is wrong: `num(v, d)` returns `Number(v)` when finite, and `Number(null)` and `Number('')` are both 0, so the default is used only for `undefined` and non-numeric strings. A `public_config` with `"resend_cooldown_seconds": null` gives a cooldown of 0, which `otp_reserve_send` accepts (`greatest(0, coalesce(p_cooldown_seconds, 60))` is 0); `"otp_ttl_minutes": null` sets `expires_at` to now, so every verification code is already expired; `"max_attempts": null` stores `max_attempts` 0 (`coalesce(0, 5)` is 0), so every verify is refused at `attempt_count >= max_attempts`.
- Evidence: probe on a scratch copy: `num(null,60)= 0  num("",60)= 0  num(undefined,60)= 60`. `otp_reserve_send` and `otp_begin_send` bodies in `supabase/migrations/20260831130000_otp_login_rate_limit.sql` (the only definitions).
- How to reproduce or confirm: the probe above; then set the key to null in a local `integration_settings` row and send twice within a minute.
- Impact: an admin clearing a field in the console (if it saves null) silently weakens the cooldown to the hourly cap of 5, or breaks phone verification and OTP deletion. The hourly and daily caps are hard-coded (`:125-126`) and unaffected.
- Confidence: confirmed for the coercion; whether the admin console can store null for these keys was not checked (owned by the console packages).
- Suggested fix: treat null and empty as missing, and clamp each value to a sane range (for example TTL 1 to 15 minutes, attempts 1 to 10).
- Live step implied: redeploy of the bundling functions.

### F-EFA-03-005 Two comments say something the code does not

- Severity: low
- Aspect: truth of comments
- Where: `supabase/functions/account-delete-scheduler/index.ts:3-6`; `supabase/functions/_shared/whatsapp.test.ts:23`
- Effective: yes (the comments are in the shipped source; nothing executes them)
- What is wrong: the scheduler entry point says it "invokes the existing account-delete-process function with the built-in service-role bearer". The handler it serves sends the secret key on `apikey` and no bearer (`handler.ts:50-52`: `// apikey only: the secret key is not a JWT`), and the suite asserts exactly that (`handler_test.ts:211-212,220-246`). The test comment `// stripped → still valid? ensure sanitized` is an open question left in a test whose assertion is that the input is rejected.
- Evidence: quoted above.
- How to reproduce or confirm: read the three files.
- Impact: a reader of the entry point is told the legacy bearer path is in use, the opposite of the key migration this handler was moved to enforce.
- Confidence: confirmed.
- Suggested fix: reword both comments.
- Live step implied: none.

### F-EFA-03-006 The login hook would send without a reservation if the limiter returned no row, and no test pins that branch

- Severity: info
- Aspect: failure, tests
- Where: `supabase/functions/auth-send-sms-whatsapp/index.ts:134-140`; `supabase/functions/_shared/whatsappLoginSendWiring.test.ts:205-215`
- Effective: no (unreachable today)
- What is wrong: `const gate = Array.isArray(gateRows) ? gateRows[0] : gateRows;` then `if (gate && gate.allowed === false)` refuses. An empty result makes `gate` undefined, the refusal is skipped and the code is delivered with no budget consumed, which is fail-open on the one per-phone throttle the step 6 comment says must fail closed. `otp_reserve_send` returns exactly one row on every path today (`20260831130000_otp_login_rate_limit.sql`, each branch ends in `return query select ...`), so it cannot happen now; the wiring test checks for the `allowed === false` refusal but would pass a future signature change that returns zero rows.
- Evidence: quoted above.
- How to reproduce or confirm: replace the RPC with one returning no rows on a local stack and call the hook.
- Impact: none today.
- Confidence: confirmed.
- Suggested fix: refuse unless `gate?.allowed === true`, and pin that in the wiring test.
- Live step implied: redeploy of `auth-send-sms-whatsapp` if changed.
