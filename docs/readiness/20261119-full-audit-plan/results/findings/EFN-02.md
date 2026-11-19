# EFN-02 findings: admin web push, SMTP guard and email test

Six files, each read in full from disk at the pinned tree, line 1 to the last,
in the ranges recorded in `results/coverage/EFN-02.tsv`. Lenses: §5.1 on every
line, §5.4 (push and alerts).

Method. Callers, helpers and SQL that these files depend on were read at the
lines cited. They belong to other packages and were not audited here:
`_shared/adminPush.ts` (EFN-01), `_shared/adminAuth.ts`, `_shared/apiKeys.ts`,
`_shared/cors.ts` (EFA-01), `_shared/publicHost.ts`,
`_shared/supabaseClient.ts` (EFA-02), `public/sw.js`,
`supabase/config.toml`,
`supabase/migrations/…_admin_push_closure_notifications.sql`
(lines 414-537 and 545-720), `adminPushWiring.test.ts` and
`emailTestConfigWiring.test.ts`.

Executed, local only:

- `npx vitest run` over `smtpTarget.test.ts`, `webPush.test.ts`,
  `adminPushWiring.test.ts` and `emailTestConfigWiring.test.ts`: 4 files, 152
  tests, all passed.
- A clone `audit_efn_02_1` of `sma_chain_template`. Inside a transaction that
  was rolled back, a Vault secret was created and one signature was checked
  twice with `verify_admin_push_dispatch_signature`. It returned `t|t`. The
  clone was dropped afterwards.

Nothing live was touched. **No critical or high findings.**

Lens §5.4 (push) items this package can answer:

- **Channel separation.** `admin-push-dispatch/index.ts` reads and writes only
  `admin_push_subscriptions`, `app_settings` and `profiles`, and calls only
  `verify_admin_push_dispatch_signature`, `is_admin`,
  `claim_admin_push_notifications` and `finalize_admin_push_notification`.
  `grep -in "push_devices\|promos_enabled\|expo"` on the file finds only the
  header comment (`:32-38`), which describes the separation. Every `.from(`
  and `.rpc(` call (`:148, :174-175, :236, :256, :318, :368, :377, :389, :393,
  :426, :445`) names one of the objects above. The same grep on
  `push-dispatch/index.ts` finds `push_devices` 5 times, so the search term
  works. Confirmed.
- **Admin gate.** Role and AAL2 go through `decideAdminAuthorization`
  (`index.ts:173-183`), with `is_admin` asked through the caller's own client.
  An admin is scoped to `admin_id = callerId` (`:258-264`) and may not drain
  the queue (`:198-200`). Confirmed.
- **VAPID handling.** The private key is read only from the environment
  (`:122-127`). The pair is checked to belong together (`:229-234`) and the
  public half is compared with `app_settings` (`:241-251`) before any send.
  Nothing logs a key. Confirmed.
- **Token handling.** An endpoint is logged as its origin only (`:114-120`).
  `p256dh` and `auth` are never logged.
- **SMTP target validation.** `email-test-config` runs `parseSmtpTarget` with
  `SMTP_ALLOWED_HOSTS` before it builds the client (`:66-74`), and returns only
  classified sentences (`:103-113`). The wildcard-DNS gap is documented and
  pinned (`smtpTarget.test.ts:156-160`). It stays open until
  `SMTP_ALLOWED_HOSTS` is set, and whether it is set in Production is unknown
  here.

### F-EFN-02-001 The scheduler signature proves a ten-minute window, not one request, and the scheduler caller may send arbitrary text to every admin

- Severity: low
- Aspect: authorization, replay, integrity
- Where: supabase/functions/admin-push-dispatch/index.ts:145-162, :187, :196-209, :410-415; supabase/migrations/…_admin_push_closure_notifications.sql:584-602 (`verify_admin_push_dispatch_signature`)
- Effective: yes
- What is wrong: The scheduler is authenticated by HMAC-SHA256 over `nonce.timestamp`. The body is not signed, and the nonce is never recorded. Any copy of the three headers is therefore accepted again for up to 600 seconds either side of its timestamp, with any body. The handler then gives the caller `scheduler` the scope `all` (`scopeFor`) and accepts `mode: 'direct'` from it. The pg_cron driver only ever sends `mode: 'queue'`. So a replayed header set can deliver caller-chosen title and body text to every subscribed admin device.
- Evidence: SQL `:596` `v_expected := encode(extensions.hmac(p_nonce || '.' || p_timestamp, v_secret, 'sha256'), 'hex');` and `:584` `if abs(extract(epoch from (now() - v_when))) > 600 then`. No table holds used nonces (`grep -n nonce` on the migration shows only parameters and the driver). Handler `:198` `if (mode === 'queue' && !mayDrainQueue(caller))` restricts only queue mode. `adminPush.ts:35-36` `return caller === 'admin' ? 'self' : 'all';`. Driver `:709` `body := jsonb_build_object('mode', 'queue', ...)`. Local clone: the same signature verified twice in one transaction, `t|t`.
- How to reproduce or confirm: On a clone of `sma_chain_template`, run `begin;`, then `select vault.create_secret('x','admin_push_dispatch_secret');`, then call `verify_admin_push_dispatch_signature(n, t, hmac(n||'.'||t))` twice with the same arguments. Both return true. Then `rollback;`.
- Impact: Exploiting it needs one captured header set, for example from request instrumentation or logs, or from `net.http_request_queue` while the request waits. A reader of that table already holds Postgres access, so this is a narrow gap. The payload is only a notification on staff phones: `public/sw.js:56-59` keeps a click on the same origin, so it cannot open an outside link. The header comment (`index.ts:41-45`) presents the HMAC as proof of the scheduler. It is a time-bounded bearer token.
- Confidence: confirmed for the mechanism (code and local execution). Whether Supabase logs these custom request headers is unknown.
- Suggested fix: Include a hash of the body in the signed string. Store used nonces for the 600-second window and refuse a repeat. Refuse `direct` mode from the `scheduler` caller. `operations-alert-dispatch` (EFN-03) uses the same shape and should be checked for the same thing.
- Live step implied: migration apply and a redeploy of `admin-push-dispatch` (owner actions under CLAUDE.md §5).

### F-EFN-02-002 A refused endpoint is said to be "terminal for the row" but is retried and counted for ever and never pruned

- Severity: low
- Aspect: correctness, comment truth, failure handling
- Where: supabase/functions/admin-push-dispatch/index.ts:305-325
- Effective: yes
- What is wrong: The comment says `A refusal is terminal for the row: no host check is going to pass on a later tick, so retrying would only repeat it.` The code does not end anything. It bumps `failure_count`, returns false, and leaves the row in place. `shouldPruneAfterFailure` is consulted only on the delivery-failure path (`:387`), never on the refusal path. So a row whose endpoint fails `refusePushEndpoint` is re-selected on every direct send and every queue tick, logged each time, and its `failure_count` grows without bound.
- Evidence: `:317-324`, an update that sets `failure_count: nextFailureCount(row.id)` followed by `return false;`. `grep -n shouldPruneAfterFailure` on the file finds only `:17` and `:387`.
- How to reproduce or confirm: Read `:310-325` against `:380-396`. The two paths differ only in that the second can prune.
- Impact: Log noise and a row that never leaves the table. No notification is sent to the refused address, so this does not break containment. If every device an admin owns is refused, each queued notice for them still counts as `failed` through `delivered === 0`.
- Confidence: confirmed by reading.
- Suggested fix: Apply the same `shouldPruneAfterFailure` rule on the refusal path, or delete the row at once on a refusal, or reword the comment to say what happens.
- Live step implied: redeploy of `admin-push-dispatch`.

### F-EFN-02-003 Queue mode keeps sending to subscriptions it deleted earlier in the same run, and double-counts `pruned`; finalize outcome is unchecked

- Severity: low
- Aspect: correctness, idempotency
- Where: supabase/functions/admin-push-dispatch/index.ts:270, :373-379, :387-391, :400-408, :438-451
- Effective: yes
- What is wrong: The subscription list is read once (`:268-270`). `fanOut` then iterates it for each of up to 10 claimed notices. When a row is deleted as `gone` or after 20 failures, later notices in the same invocation still POST to it. A gone endpoint answers 404/410 again, so it is deleted again and `pruned` is incremented again. Separately, the result and error of `finalize_admin_push_notification` (`:445-450`) are ignored. If finalize fails or the fencing token was lost, the row stays `processing` until the 5-minute lease (`SQL :450`) lets it be claimed and sent again, while the response has already counted it as `notified`.
- Evidence: `:404` `const results = await Promise.all(batch.map((row) => deliver(row, request)));` iterates the unchanged `subscriptions`. `:377` `await admin.from('admin_push_subscriptions').delete().eq('id', row.id);` does not remove the row from the array. `:445` `await admin.rpc('finalize_admin_push_notification', {` has no destructuring of its result.
- How to reproduce or confirm: Read the loop. A unit test could stub `fetch` to return 410 for one endpoint with two claimed rows: it expects `pruned: 2` and two POSTs to that endpoint.
- Impact: An extra request to a dead endpoint and an inflated `pruned` figure in the response. A failed finalize can make a closure notice arrive twice. No customer impact.
- Confidence: confirmed by reading for the re-send and the counter. The duplicate after a failed finalize is likely and depends on the RPC failing.
- Suggested fix: Keep a set of deleted ids and skip them in `fanOut`. Check the finalize result and log a lost fence.
- Live step implied: redeploy of `admin-push-dispatch`.

### F-EFN-02-004 smtpTarget.ts says `alertDispatchWiring` pins the absence of `allowUnsecure`; that file does not

- Severity: low
- Aspect: comment truth, tests
- Where: supabase/functions/_shared/smtpTarget.ts:40-42
- Effective: no
- What is wrong: The header says `alertDispatchWiring` pins the absence of `allowUnsecure`. `grep -rn allowUnsecure supabase/functions` finds the pin in `smtpTarget.test.ts:316` (for `operations-alert-dispatch`) and in `emailTestConfigWiring.test.ts:126` (for `email-test-config`). It finds nothing in `alertDispatchWiring.test.ts`. The same grep finds the comment itself, so the term works.
- Evidence: `smtpTarget.ts:40-41` `` `alertDispatchWiring` pins the absence of `allowUnsecure` instead ``. Grep output: 5 hits, none in `alertDispatchWiring.test.ts`.
- How to reproduce or confirm: `grep -rn allowUnsecure supabase/functions`.
- Impact: Someone who edits or deletes the real pins, believing another file holds them, could remove the only guard against cleartext SMTP AUTH.
- Confidence: confirmed.
- Suggested fix: Name `smtpTarget.test.ts` and `emailTestConfigWiring.test.ts` in the comment.
- Live step implied: none.

### F-EFN-02-005 admin-push-dispatch says the default push-service list has four entries; it has five

- Severity: info
- Aspect: comment truth
- Where: supabase/functions/admin-push-dispatch/index.ts:84-86
- Effective: no
- What is wrong: The comment says `Unset or blank means the four browser push services in DEFAULT_PUSH_SERVICE_HOSTS`. `adminPush.ts:260-266` lists five: `fcm.googleapis.com`, `jmt17.google.com`, `updates.push.services.mozilla.com`, `web.push.apple.com`, `notify.windows.com`. `adminPush.ts:320` repeats "four" (EFN-01's file).
- Evidence: the quoted lines.
- How to reproduce or confirm: Read `adminPush.ts:260-266`.
- Impact: none at run time. An operator who writes an `ADMIN_PUSH_ALLOWED_HOSTS` replacement from the comment would miss one service.
- Confidence: confirmed.
- Suggested fix: Say "the browser push services" without a count.
- Live step implied: none.

### F-EFN-02-006 webPush.test.ts puts the "surviving mutant" note above the wrong test

- Severity: info
- Aspect: comment truth, tests
- Where: supabase/functions/\_shared/webPush.test.ts:200-217
- Effective: no
- What is wrong: The block at `:200-209` explains that the crossed-key case cannot reach `if (!ok) throw mismatch;` under Node. It sits above `rejects a public key of the wrong length` (`:210`), which fails inside `privateJwk` and never reaches verification under any runtime. The crossed-key test it describes is at `:193-198`.
- Evidence: the quoted lines. `webPush.ts:136-138` throws for a public key that is not 65 bytes, inside the `try` at `:169-186`.
- How to reproduce or confirm: Read `:193-217`.
- Impact: Misleads a reader about which test covers which line. `webPush.ts:190` is still not executed by any test in Node, which the comment does say correctly.
- Confidence: confirmed.
- Suggested fix: Move the comment above the crossed-key test.
- Live step implied: none.

## Could not verify

- Whether `SMTP_ALLOWED_HOSTS` and `ADMIN_PUSH_ALLOWED_HOSTS` are set in Production. That is live secret state, and reading it is out of scope.
- Whether Supabase Edge request logs record the `x-admin-push-*` headers. This decides how reachable F-EFN-02-001 is.
- The Deno-runtime branch of `assertVapidKeyPair` (`webPush.ts:190`). Deno is not run here, and Node rejects a crossed key at import, as the suite records.
- How denomailer 1.6.0 handles CR or LF in `from_name`, `from_email` and `reply_to`. These come from admin-written config and are passed through unescaped (`email-test-config/index.ts:79`, `:92-94`). The library was not fetched.
- SMTP connect timeout. `email-test-config` sets none, and whether denomailer applies a default was not checked. A silent relay would hold the request until the Edge wall-clock limit.
