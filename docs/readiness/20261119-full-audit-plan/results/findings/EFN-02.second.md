# EFN-02 second read: push and alert dispatch

Second, independent read of package EFN-02 (six files, 1,981 lines) against PLAN.md §5.1 and §5.4.
Every file was read from line 1 to its last line from the pinned tree. Context files read to
resolve names, not audited here: `_shared/adminPush.ts`, `_shared/publicHost.ts`,
`_shared/apiKeys.ts`, `_shared/adminAuth.ts`, `_shared/cors.ts`, `_shared/secrets.ts`, the
`admin_push` closure migration (claim, finalize, verify and driver functions), and the
`email-test-config` wiring test.

Independence: nothing under `results/` other than the two files this reader wrote was opened. One
`ls` of the `results/coverage` directory was issued by mistake inside a compound command that
timed out; its output was never returned to this reader and was not read.

Current tree: `auditcur3` (default branch as of 2026-11-24). Compared file by file: `webPush.ts`,
`webPush.test.ts`, `admin-push-dispatch/index.ts`, `adminPush.ts`, `publicHost.ts` and the closure
migration are byte-identical to the pinned tree. `smtpTarget.ts`, `smtpTarget.test.ts` and
`email-test-config/index.ts` differ, which matters for F-EFN-02-S001 only.

Executed locally: a probe under Node 22 (`--experimental-strip-types`) on copies of
`smtpTarget.ts` and `publicHost.ts` in the scratchpad, no database, no network. Not executed:
anything under Deno (`deno check`, the handlers, denomailer), because no Deno runtime or denomailer
source is available here.

Verified as correct, so the reader does not have to repeat it: the HKDF derivation order, info
strings, the 0x02 last-record delimiter, record size and header framing in `webPush.ts` match RFC
8291 §3 and the RFC's own published vector, which the paired suite reproduces byte for byte
(`webPush.test.ts:64-73`); a fresh salt and ephemeral key pair are drawn per message
(`webPush.ts:300`, `:315-323`); the VAPID token uses the raw `r||s` signature that ES256 needs and
the test verifies it (`webPush.test.ts:277-297`); only 404 and 410 delete a subscription
(`webPush.ts:415-417`); the redirect is not followed (`index.ts:345`); an admin's send is scoped to
their own devices and may not drain the queue (`index.ts:187`, `:198`, `:258-267`); the scheduler
gate fails closed on any partial header set and on a missing RPC (`index.ts:145-162`); the
`email-test-config` gate asks Postgres for `is_admin()` (role and AAL2) after `getUser()`
(`index.ts:43-53`); no secret, endpoint capability URL or remote error text is logged by either
handler.

### F-EFN-02-S001 The SMTP guard lets CR and LF through the From name, From address and Reply-To, which denomailer writes into the header block

- Severity: medium
- Aspect: Inputs, Data, Authorization (containment of an admin or service-key holder)
- Where: `supabase/functions/_shared/smtpTarget.ts:106-108` (`fromEmail`, `fromName` and `username` are only `trim()`med) and `:122` (returned unchanged); `supabase/functions/email-test-config/index.ts:79` (`replyTo = str(pub.reply_to).trim()`, never passed through the guard) and `:92-94` (`from: ${target.fromName} <${target.fromEmail}>`, `replyTo`); test gap at `supabase/functions/_shared/smtpTarget.test.ts:36-161` (no case contains a control character).
- Effective: yes. This is the code that runs for the test button; `parseSmtpTarget` is also the guard the alert dispatcher uses (that handler is outside this package and was not read).
- What is wrong: `parseSmtpTarget` validates host, port and name shape in detail but treats the three sender fields as free text. `String(...).trim()` removes only leading and trailing whitespace, so a value such as `Spicy\r\nBcc: x@y.example` passes with `reason: null`. `email-test-config` then builds `from` and `replyTo` from those strings and hands them to denomailer. The guard's header says its job is containment for a compromised admin session or a leaked service key, which is exactly the actor who can write `integration_settings.public_config`; with `SMTP_ALLOWED_HOSTS` pinning the relay, the host rules do not stop that actor from adding a `Bcc:` header to every message the legitimate relay sends.
- Evidence: `smtpTarget.ts:106` `const fromEmail = String(publicConfig.from_email ?? '').trim();`, `:107` `const fromName = String(publicConfig.from_name ?? '').trim() || 'Spicy Meal';`, `email-test-config/index.ts:92` ``from: `${target.fromName} <${target.fromEmail}>`,``. Local probe on a copy of the pinned `smtpTarget.ts`: `parseSmtpTarget({host:'mail.spicymeal.com.sa', port:'465', secure:true, username:'u', from_name:'Spicy\r\nBcc: x@y.example', from_email:'a@b.sa\r\nBcc: z@y.example'})` returned `fromName` `"Spicy\r\nBcc: x@y.example"`, `fromEmail` `"a@b.sa\r\nBcc: z@y.example"` and `reason: null`. Whether denomailer 1.6.0 then writes those bytes as new header lines could not be executed here (no Deno, no denomailer source); the current tree's own comment at `smtpTarget.ts` (the block above `CONTROL_CHARS`) states it does not refuse a line break.
- How to reproduce or confirm: on the pinned tree, run the probe above; then, under Deno on a throwaway SMTP listener (loopback is refused by the guard, so call `SMTPClient` directly with the same strings), capture the DATA section and look for a `Bcc:` line. Local only.
- Impact: an actor who can already change the email settings (admin at AAL2, or a service-key holder) can add recipients or headers to every outbound alert and test message, which would copy operations alerts to an outside address through the company's own relay. Not reachable by a customer or an unauthenticated caller.
- Confidence: likely. The guard behaviour is confirmed by execution. The denomailer half is corroborated only by the current tree's comment, not independently verified.
- Suggested fix: refuse any control character in the three sender fields and require the addresses to look like one address, inside `parseSmtpTarget`, so that every caller gets it; return `reply_to` from the guard so the handler cannot bypass it; add test cases with CR, LF and angle brackets.
- Live step implied: redeploy `email-test-config` and `operations-alert-dispatch` (Edge Function deployments, CLAUDE.md §5). No migration.
- Fixed since the pinned commit: yes. Current `_shared/smtpTarget.ts:53` (`SMTP_SENDER_INVALID`), `:120-127` (`CONTROL_CHARS`, `SENDER_ADDRESS`, `senderFieldsValid`), `:149` and `:154` (`reply_to` read and refused), `:165` (`replyTo` returned); current `email-test-config/index.ts:93` uses `target.replyTo`. Current `smtpTarget.test.ts` adds the matching cases.

### F-EFN-02-S002 The scheduler signature covers only the nonce and timestamp, is replayable for ten minutes, and does not bind the request body

- Severity: low
- Aspect: Authorization, Concurrency and idempotency
- Where: `supabase/functions/admin-push-dispatch/index.ts:139-162` (caller proof), `:196-209` (body read and parsed after the proof, with `mode` and the copy chosen by the caller); `supabase/migrations/20260928120000_admin_push_closure_notifications.sql` function `public.verify_admin_push_dispatch_signature`, around `:551-604` (outside this package; read to resolve the call).
- Effective: yes.
- What is wrong: the handler treats a true result from `verify_admin_push_dispatch_signature` as proof of the scheduler. That function recomputes `HMAC(nonce || '.' || timestamp)` and accepts any timestamp within 600 seconds either side of `now()`; it does not record a used nonce, and the body is not part of the signed string. The handler then takes `mode` and, for `direct`, the notification title, body, url and tag from the body, with scope `all` for a scheduler caller (`scopeFor`, `adminPush.ts:35-37`). The function's header lists the nonce as if it gave replay protection; nothing consumes it.
- Evidence: `index.ts:148-152` `await admin.rpc('verify_admin_push_dispatch_signature', { p_nonce: nonce, p_timestamp: stamp, p_signature: signature })`; migration `:596` `v_expected := encode(extensions.hmac(p_nonce || '.' || p_timestamp, v_secret, 'sha256'), 'hex');` and `:583-585` the 600-second window at `:585`; no table or write of the nonce anywhere in the function (grep `nonce` in that migration returns only the argument, the driver's generation, and the comments). The driver sends `body := jsonb_build_object('mode', 'queue', ...)` (migration `:709`) but the handler would accept any body with the same headers.
- How to reproduce or confirm: local database from the template: call the driver's signing expressions by hand to get one header set, call the verify function twice with it (both return true), and with a different body the handler's logic is unchanged, since the body is not an input to the RPC. The handler itself cannot run here (Deno).
- Impact: whoever obtains one valid set of the three headers can, for up to ten minutes, make the function send arbitrary text to every subscribed admin's lock screen, or drain the queue. The headers live in the pg_net request and the TLS request to the gateway; obtaining them needs a database-level or network-level position that would already be serious. Hence low.
- Confidence: likely for the property (read from code, not executed end to end); suspected for exploitation, which needs the header capture.
- Suggested fix: include a hash of the request body, or at least the mode, in the signed string; keep a short-lived used-nonce table or narrow the window; and drop the claim of replay protection from the comments.
- Live step implied: a migration for the verify function and a redeploy of `admin-push-dispatch` and the driver together (both are CLAUDE.md §5 actions); order matters because a signed body the old function does not know would be refused.
- Fixed since the pinned commit: no. `admin-push-dispatch/index.ts` and the migration are byte-identical in the current tree (`index.ts:145-162` unchanged; verify function unchanged at the same lines; no later migration references `verify_admin_push_dispatch_signature`).

### F-EFN-02-S003 The consecutive-failure count is per notification, so a short push-service outage or a locally failing send can delete a subscription silently

- Severity: low
- Aspect: Failure, Data
- Where: `supabase/functions/admin-push-dispatch/index.ts:297-302` (`nextFailureCount`), `:327-358` (any exception, including a local `buildPushRequest` throw, becomes `status = 0`), `:380-395` (`shouldPruneAfterFailure` then `delete`); `_shared/adminPush.ts:353-357` (limit 20, outside this package); `index.ts:93` (`CLAIM_LIMIT = 10`).
- Effective: yes.
- What is wrong: in queue mode one invocation sends up to ten notices to every subscription, and each failed send adds one to that subscription's count, which is deleted at 20. The limit is described as "deliberately generous" for a flaky service, but it is generous only per notice, not per tick: two ticks of ten failing notices delete every subscription on the affected push service, and the rows are only reachable again by each admin re-enabling the bell. A deterministic local failure is counted the same way: `requestFromQueueRow` (`adminPush.ts:85-95`) does no size check, unlike `parseNotificationRequest`, so a queue row whose encoded copy exceeds `MAX_PLAINTEXT_BYTES` makes `encryptPayload` throw for every subscription on every send.
- Evidence: `index.ts:298-302` `const next = (failureCounts.get(id) ?? 0) + 1; failureCounts.set(id, next); return next;`; `:353-357` the catch sets `status = 0`; `:387-391` `if (shouldPruneAfterFailure(nextCount)) { pruned += 1; await admin.from('admin_push_subscriptions').delete().eq('id', row.id);`. Arithmetic: 10 claimed rows x 1 failure each = 10 per tick; second tick reaches 20 on its last notice.
- How to reproduce or confirm: reasoning from the code; to execute, run the handler under Deno against a local database with a stub push service returning 503 and ten queued rows, two ticks. Not executed here.
- Impact: an admin's closure alerts stop without any signal other than the `pruned` counter in a response the cron driver discards. Needs a burst of closure notices (a bulk closure by one admin is enough) coinciding with a push-service fault of a couple of minutes, so low.
- Confidence: likely.
- Suggested fix: count failures per invocation (or per elapsed time) rather than per notice, and do not count a local construction failure against the subscription.
- Live step implied: redeploy `admin-push-dispatch`.
- Fixed since the pinned commit: no. `admin-push-dispatch/index.ts` is byte-identical in the current tree (same lines).

### F-EFN-02-S004 The queue outcome and the per-device updates are not checked, so a failed finalize silently re-sends the notice and the response still says ok

- Severity: low
- Aspect: Failure, Concurrency and idempotency
- Where: `supabase/functions/admin-push-dispatch/index.ts:445-450` (`finalize_admin_push_notification` result discarded), `:317-323`, `:367-370`, `:377`, `:389-395` (subscription updates and deletes ignore their errors), `:453-466` (always `200 ok`); lease length in the migration function `claim_admin_push_notifications` (five minutes, outside this package); sequential work at `:438-451` and `:402-406`.
- Effective: yes.
- What is wrong: the handler awaits `admin.rpc('finalize_admin_push_notification', ...)` and drops both the error and the boolean it returns (false means another dispatcher owns the row). If the call fails, the row stays `processing` until the five-minute lease lapses, is claimed again and is sent again to every device that already received it, with one attempt of its budget spent. Separately, the handler works through up to ten rows one after another and each row fans out in batches of six with a ten-second per-request timeout, so with many subscriptions the invocation can outlast the lease while still running, and a second dispatcher then claims the same rows. The response gives the cron driver no way to see either.
- Evidence: `index.ts:445` `await admin.rpc('finalize_admin_push_notification', {` with no destructuring of the result; migration `claim_admin_push_notifications`: `or (o.status = 'processing' and o.claimed_at < now() - interval '5 minutes')`. Worst case for N subscriptions is 10 x ceil(N/6) x 10 s: 100 s for six devices, 400 s for twenty.
- How to reproduce or confirm: local database: claim a row, do not finalize, wait out the lease (or move `claimed_at` back by hand on a clone), call the claim function again and observe the same row returned. The handler's discard of the result is visible by reading.
- Impact: duplicate lock-screen notices on a transient database error or with a large subscriber count. For "a handful of phones" it is rare, so low.
- Confidence: confirmed for the discarded result (read); suspected for the lease overrun, which needs many devices or slow endpoints.
- Suggested fix: check the finalize result and log or return a non-200 status when it fails or returns false; bound the per-invocation work by elapsed time or lower the claim limit.
- Live step implied: redeploy `admin-push-dispatch`.
- Fixed since the pinned commit: no. `index.ts` byte-identical in the current tree (`:445-450`).

### F-EFN-02-S005 `email-test-config` reports a sent test email as failed if `close()` throws, has no connection timeout, and an uncaught error leaves a bare 500

- Severity: low
- Aspect: Failure, Correctness
- Where: `supabase/functions/email-test-config/index.ts:91-100` (`await client.send(...)` then `await client.close()` inside the same `try`), `:101-113` (the catch turns any throw into `ok: false`), `:58` (`getProviderConfig` throws on a database error and is not wrapped), `:83-90` (no timeout option).
- Effective: yes. Unchanged in the current tree apart from the `reply_to` line.
- What is wrong: after the message has been accepted by the relay, a throw from `close()` (the QUIT exchange on a connection the server has already dropped) goes to the catch, which answers "Send failed" with a classification such as `smtp_connect_failed`, so an admin retries or reconfigures a working relay. A relay that accepts the connection and never answers holds the request until the platform's own limit, and nothing here aborts it. A database error from `getProviderConfig` is not caught, so the platform returns its own 500, without the CORS headers the browser needs, and the console shows a network error rather than a message.
- Evidence: `:99` `await client.close();` directly after `:91` `await client.send({`; `:102` `try { await client?.close(); } catch { /* ignore */ }` shows the author expected `close()` to throw in the failure path.
- How to reproduce or confirm: under Deno, point `SMTPClient` at a loopback listener that accepts DATA, replies 250 and then resets the socket; observe `send` resolve and `close` reject. Not executed here (no Deno).
- Impact: misleading admin feedback only; the email is delivered.
- Confidence: suspected (needs the denomailer `close()` behaviour on a dropped socket).
- Suggested fix: treat the send as the outcome and close in a `finally` whose errors are ignored; wrap the handler body so a thrown error returns a JSON body with the CORS headers; pass a connect timeout.
- Live step implied: redeploy `email-test-config`.
- Fixed since the pinned commit: no. Current `email-test-config/index.ts:98` is still `await client.close();` inside the `try`.

### F-EFN-02-S006 The refused-endpoint branch is described as terminal but never prunes, so such a row is retried by every notice and counted failed for ever

- Severity: low
- Aspect: Truth of comments and names, Dead and duplicate code
- Where: `supabase/functions/admin-push-dispatch/index.ts:305-325` (comment and branch), compare `:387-391` (the only branch that calls `shouldPruneAfterFailure`).
- Effective: yes.
- What is wrong: the comment says "A refusal is terminal for the row: no host check is going to pass on a later tick, so retrying would only repeat it." The code increments `failure_count` and writes `last_failure_at`, then returns false without ever testing the count against the pruning limit, so the row is neither removed nor skipped: every later notice fans out to it again, refuses it again and adds one more failure. The row is only removed if the admin disables the bell. One consequence is that a closure notice whose only subscription is refused is marked failed after three attempts with a log line per attempt, and the count grows past 20 with no effect.
- Evidence: `:308-309` the comment quoted above; `:317-324` `update({ last_failure_at: ..., failure_count: nextFailureCount(row.id) })` then `return false;`.
- How to reproduce or confirm: read; or run the handler with a stored endpoint on a host outside the allowlist and call it twice, checking `failure_count` keeps rising.
- Impact: low. Only misleading text and wasted work; the real risk of a closed host list (a browser vendor's push host that is not listed) shows up as a permanently failing device that no one is told about.
- Confidence: confirmed.
- Suggested fix: either prune a refused row (as the comment says) or reword the comment and skip refused rows before fan-out; surface a refused endpoint to the admin who owns it.
- Live step implied: redeploy `admin-push-dispatch`.
- Fixed since the pinned commit: no. Byte-identical in the current tree (`:305-325`).

### F-EFN-02-S007 Minor observations: numeric port strings are coerced, and the test button can send to any well-formed address without a limit

- Severity: info
- Aspect: Inputs, Correctness
- Where: `supabase/functions/_shared/smtpTarget.ts:113-116` (`Number(portRaw)`); `supabase/functions/email-test-config/index.ts:76-77` and `:91-98` (recipient and fixed body).
- Effective: yes.
- What is wrong: `Number()` accepts hexadecimal, binary and leading-zero decimal spellings, so a stored port of `0x1d1` or `0465` is treated as 465 while the status action returns the raw string. The result is always a number from the mail-port list, so the guard's purpose holds; the displayed port can differ from the connected one. Separately, any admin at AAL2 can send the fixed test message from the company's relay to any address that matches `EMAIL_RE`, with no rate limit; the content is fixed and the sender is attributed, so this is noted only.
- Evidence: local probe on a copy of the pinned `smtpTarget.ts`: ports `'0x1d1'`, `'0465'`, `'0b111010001'` and `' 465 '` each returned port 465 with `reason: null`; `'1e3'` returned `smtp_port_not_allowed`.
- How to reproduce or confirm: the probe above.
- Impact: none beyond the displayed value; no action needed.
- Confidence: confirmed.
- Suggested fix: optional: require `/^\d+$/` for the port string.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `smtpTarget.ts:157` keeps the same `Number(portRaw)` parse.
