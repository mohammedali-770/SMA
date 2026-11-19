# EFN-03 findings: customer push sender and alert email dispatcher

Six files, each read in full from disk at the pinned tree, line 1 to the last,
in the ranges recorded in `results/coverage/EFN-03.tsv`. Lenses: §5.1 on every
line, §5.4 (push and alerts).

Method. Helpers, callers and SQL these files depend on were read at the lines
cited. They belong to other packages and were not audited here:
`_shared/secrets.ts:20-37`, `_shared/smtpTarget.ts:95-122`,
`lazywait-sync/index.ts:795-830`, `lazywait-webhook/index.ts` (whole file, 110
lines, searched), `order-intake/index.ts:405-414`, `src/lib/api.ts:980-1000`
and `:1331-1380`, `src/context/AppContext.tsx:256-268`,
`src/components/admin/PushToolsPanel.tsx` (searched), `supabase/config.toml:47-48`
and `:137-139`.

Executed, local only:

- `npx vitest run supabase/functions/push-dispatch/`: 2 files, 17 tests, all
  passed. The tree outside `results/` was unchanged afterwards
  (`git status --porcelain`).
- A clone `audit_efn_03_1` of `sma_chain_template`: read the signatures and
  bodies of `claim_operations_alert_emails` (defaults `p_limit 20`,
  `p_lease_minutes 10`, `p_max_attempts 5`), `finalize_operations_alert_email`,
  `release_operations_alert_email`,
  `verify_operations_alert_dispatch_signature`,
  `operations_alerts_dispatch_recipients` (`SETOF text`), the four pos_sync
  RPCs and `admin_set_order_status`; read `\d public.notification_log`; called
  `claim_pos_sync_notification(gen_random_uuid(),'toString','t1')`, which
  returned `no_event`. The clone was dropped.
- Downloaded the public source of `denomailer@1.6.0` (`mod.ts`,
  `client/mod.ts`, `client/basic/client.ts`, `client/basic/connection.ts`,
  `config/mail/email.ts`, `config/mail/mod.ts`, `config/mail/encoding.ts`) into
  the scratchpad to check connection, timeout and header behaviour.

Nothing live was touched. **No critical or high findings.**

Lens §5.4 (push) items this package can answer:

- **Channel separation.** `grep -in "admin_push\|webPush\|vapid"` over the
  three `push-dispatch` source files and `operations-alert-dispatch/index.ts`
  finds nothing; the same term finds 14 lines in `admin-push-dispatch/index.ts`,
  so it works. Every `.from(` / `.rpc(` call in `push-dispatch/index.ts`
  (`:245, :308-309, :364, :382, :385, :403, :420, :432, :442, :451, :472, :485,
:500, :519, :533, :571, :582, :611, :618, :626, :635, :651, :662, :683`) names
  `push_devices`, `profiles`, `orders`, `notification_log`, `is_admin` or a
  pos_sync RPC. Confirmed.
- **Broadcast gate.** `broadcast` (`:505-508`) and `test` (`:480-483`) call
  `callingAdmin`, which resolves the user first and then asks Postgres for
  `is_admin()` through the caller's own client (`:303-314`), decided by
  `decideAdminAuthorization`. There is no service-role branch on either arm,
  unlike `order_status` (`:344`) and `pos_sync` (`:554`). Confirmed by reading.
- **Targeting.** Broadcast: `is_active = true AND promos_enabled = true`
  (`:519-522`). Order and POS pushes: the order's `customer_id`, `is_active`,
  `order_updates_enabled` (`:432-436`, `:618-622`). Matches CLAUDE.md §7.
- **Token handling.** Expo tokens leave only in the request body to the fixed
  `EXPO_PUSH_URL` (`:52`, `:220-225`); dead tokens are deactivated by value
  (`:244-249`); no token is logged. `EXPO_ACCESS_TOKEN` is read only at `:222`.
- **SMTP target validation.** `operations-alert-dispatch/index.ts:197` passes
  `public_config` through `parseSmtpTarget` with `SMTP_ALLOWED_HOSTS` before any
  connection; the guard itself is EFN-02's. The from-name is not covered by it
  (F-EFN-03-012).
- **VAPID.** Not used by any file in this package (search above).

### F-EFN-03-001 An unreachable SMTP relay burns an attempt on every claimed alert, because the "could not connect: release every claim" branch never sees a connection failure

- Severity: medium
- Aspect: failure, correctness, truth of comments
- Where: supabase/functions/operations-alert-dispatch/index.ts:233-253 and :255-285
- Effective: unknown (the code is deployed as v1 per CLAUDE.md §8; whether
  `external_dispatch_enabled` is on in Production was not read; while it is off
  the branch is unreachable)
- What is wrong: the handler expects `new SMTPClient(...)` to throw when the
  relay cannot be reached, and releases every claim in that case so no attempt
  is consumed. denomailer 1.6.0 does not connect in its constructor: it starts
  the connection in an un-awaited promise and awaits it inside `send`. A
  refused, unresolvable or TLS-failing relay therefore surfaces in the per-row
  `catch` at `:273-284`, which finalizes each of the up-to-20 claimed rows as
  `failed` with its attempt already consumed by the claim. After five such runs
  (`p_max_attempts` default 5, cron every five minutes) every alert queued in
  that window is terminal and is never mailed.
- Evidence: `index.ts:243-245` "`} catch (e) { // Could not even connect:
release every claim. Nothing left for SMTP, so a later attempt cannot
double-deliver.`". denomailer `client/basic/client.ts:21-40`: "`constructor(private
config: ResolvedClientOptions) { this.#ready = (async () => { ... conn = await
Deno.connectTls({`" and `:56-57` "`async send(config: ResolvedSendConfig) {
await this.#ready;`". `client/mod.ts:79-106`: the public constructor only
  resolves options and instantiates the client. Claim function on the clone:
  `attempt_count = o.attempt_count + 1` at claim time and
  `o.attempt_count < greatest(p_max_attempts, 1)` as the candidate filter.
- How to reproduce or confirm: run the handler locally under Deno against a
  local Postgres clone with one `pending` email row, `external_dispatch_enabled`
  true and `public_config.host` set to a public name on an allowed port that
  refuses connections (or an allowlisted name pointed at a closed port via the
  local resolver); observe the row moves to `failed` with `attempt_count` 1 and
  `release_operations_alert_email` is never called.
- Impact: operators lose alert email for any SMTP outage longer than about 20-25
  minutes, which is the case the comment says is protected. In-app alerts are
  unaffected. The comment misstates the behaviour to the next maintainer.
- Confidence: likely: established from the library source; not executed under
  Deno against a closed port.
- Suggested fix: probe the connection before the loop (for example await a
  first `send` failure classification, or open the socket explicitly) and treat
  a connection-level failure as release, not finalize; correct the comment.
- Live step implied: a deploy of `operations-alert-dispatch` (§5).

### F-EFN-03-002 No timeout on the SMTP connection or on any send

- Severity: low
- Aspect: failure, concurrency
- Where: supabase/functions/operations-alert-dispatch/index.ts:235-262
- Effective: unknown (as F-EFN-03-001)
- What is wrong: the handler sets no timeout and denomailer 1.6.0 has none. A
  relay that accepts the TCP connection and never sends a greeting, or stalls
  mid-`DATA`, holds the invocation until the platform kills it. The claimed
  rows stay `processing` until the 10-minute lease expires and are then
  re-claimed; any message the relay had accepted before the stall is re-sent.
- Evidence: `grep -n -i "timeout"` over the downloaded `client/basic/client.ts`
  and `client/basic/connection.ts` returns nothing; the same search finds
  `timeout: 60000` at `client/mod.ts:61` (pool docs), so the term works. The
  handler passes no `signal` or timer (`index.ts:235-242`, `:257-262`).
- How to reproduce or confirm: point a local run at a listener that accepts and
  never answers; the request does not return.
- Impact: delayed alert mail (at least the lease), overlapping cron invocations,
  and possible duplicate alerts. Bounded by `CLAIM_LIMIT` 20.
- Confidence: likely: from source; not executed.
- Suggested fix: race each send against a timer and treat a timeout as a
  connection failure for the rest of the batch.
- Live step implied: a deploy of `operations-alert-dispatch` (§5).

### F-EFN-03-003 `order_status` names service-role callers that do not exist, so its retry path is never driven and a failed order push is final and silent

- Severity: low
- Aspect: truth of comments, failure, dead code
- Where: supabase/functions/push-dispatch/index.ts:14-20, :344-350, :381-430,
  :467-475; CLAUDE.md §7 ("The service-role path used by `order-intake` and
  `lazywait-webhook` is unchanged")
- Effective: yes
- What is wrong: the header says the `order_status` caller is "service role
  (internal — order-intake / lazywait-webhook) OR an authenticated ADMIN". At
  the pinned tree neither function calls `push-dispatch`. The only caller is
  the console's fire-and-forget `setStatus` (`src/lib/api.ts:993-995`, error
  swallowed by `.catch(() => {})`). The bounded reclaim of `failed` rows and of
  expired `processing` leases (`:393-429`) runs only when a second call for the
  same order and status arrives, and nothing makes one: the console calls once
  per transition and `admin_set_order_status` cannot re-enter a status. A total
  send failure, including the 10-second Expo timeout (`:62-64`), is therefore
  final, and nobody is told.
- Evidence: `grep -rn "internalFunctionUrl("` over `supabase/functions/*/index.ts`
  finds only `lazywait-sync/index.ts:809` (to `push-dispatch`, action
  `pos_sync`, `:812`) and `order-intake/index.ts:366` (to `lazywait-sync`).
  `grep -n "push-dispatch\|order_status\|fetch("` over
  `lazywait-webhook/index.ts` finds only `:69` (`order.order_status_id`), so
  the term matches that file and the function has no push call.
  `order-intake/index.ts:412-414`: "`STATUS_COPY.received` is retained in
  push-dispatch for the admin status path". No migration calls
  `push-dispatch` through `net.http_post` (the two matches are comments).
- How to reproduce or confirm: the greps above at `fe53628`.
- Impact: a customer can miss a preparing, ready, out-for-delivery, delivered or
  cancelled push with no retry and no operator signal; the retry machinery is
  untested dead weight (F-EFN-03-007). Documentation (header and CLAUDE.md §7)
  misleads a reader about which paths send customer pushes.
- Confidence: confirmed for the callers; the consequence follows from the code.
- Suggested fix: correct the header and §7; either add a driver for `failed`
  rows (as lazywait-sync does for `pos_sync`) or remove the reclaim path.
- Live step implied: none for the comment; a deploy if behaviour changes.

### F-EFN-03-004 "No device can ever receive the same status twice" is false for `order_status`

- Severity: low
- Aspect: truth of comments, concurrency and idempotency
- Where: supabase/functions/push-dispatch/index.ts:374-377, :70-76, :62-64,
  :464-467
- Effective: yes (reachable only on a repeated call, see F-EFN-03-003)
- What is wrong: the claim comment says only total failures are retryable "so
  no device can ever receive the same status twice". Two paths break it. A
  chunk that timed out is counted failed although "Expo may still have accepted
  a request that timed out" (`:62-64`), so a single-device order records
  `failed` and is reclaimable. An owner that dies after Expo accepted the send
  but before `:472-475` leaves `processing`, which `:396-411` reclaims after the
  lease as "provably a dead owner" (`:75-76`) and re-sends. `pos_sync` avoids
  both by making every post-send outcome terminal (`:678-687`); `order_status`
  does not.
- Evidence: the lines quoted above.
- How to reproduce or confirm: read the two branches; no test executes them.
- Impact: a duplicate order-status push to a customer on a retried call. Rare
  today because nothing retries.
- Confidence: confirmed from the code.
- Suggested fix: state the at-least-once behaviour, or treat a timeout and an
  expired post-send lease as terminal as `pos_sync` does.
- Live step implied: none for the comment.

### F-EFN-03-005 Broadcast strings have no length bound and the broadcast has no server-side idempotency

- Severity: low
- Aspect: inputs, idempotency
- Where: supabase/functions/push-dispatch/index.ts:510-541
- Effective: yes
- What is wrong: the four strings are only trimmed and checked non-empty. No
  maximum length, no control-character check. An oversized message makes Expo
  refuse every ticket (counted `failed`), and the full text is still stored in
  `notification_log.content`. There is no idempotency key: two submissions
  (a second tab, a retried request) send two unrecallable broadcasts. The
  console guards one tab with `busy` and a two-step confirm
  (`PushToolsPanel.tsx:36-40, :142-163`), which is a client convention only.
- Evidence: `:510-516` "`const titleEn = String(body.titleEn ?? '').trim(); ...
if (!titleEn || !titleAr || !bodyEn || !bodyAr) {`".
- How to reproduce or confirm: read; no local Expo.
- Impact: admin-only (AAL2). A duplicate promotional push to the whole opted-in
  base, or a broadcast that silently reaches nobody.
- Confidence: confirmed from the code.
- Suggested fix: bound lengths server-side to Expo's payload limit and accept a
  client-generated idempotency key recorded on the log row.
- Live step implied: a deploy of `push-dispatch` (§5); push is live (§7).

### F-EFN-03-006 The `received` copy still says the order was "sent to the kitchen", and it is reachable only through a no-op status write

- Severity: low
- Aspect: truth of customer copy, correctness
- Where: supabase/functions/push-dispatch/index.ts:83-86; CLAUDE.md §7
  ("`received` remains reachable from the admin status path, which is a real
  transition made by a human")
- Effective: yes
- What is wrong: `admin_set_order_status` has no transition into `received`
  (`when 'received' then p_status in ('preparing', 'cancelled')`, and no other
  arm lists `received`); `received` is the column default. A push with status
  `received` is therefore reachable only when an admin re-selects the status an
  order already has (`p_status = v_order.status` returns without error, and
  `canTransitionOrder` allows `from === to`, `AppContext.tsx:266-267`), or by
  calling the function directly. The copy then says "We received your order
  and sent it to the kitchen." — the claim `order-intake` stopped making
  because it was untrue before the POS outcome.
- Evidence: `admin_set_order_status` body on the clone, lines 27-41 of its
  `prosrc`; `orders.status` default `'received'::order_status`.
- How to reproduce or confirm: on a clone, the transition table above; whether
  the console offers a same-status write was not checked (WAD package).
- Impact: a customer may be told the kitchen has an order it does not have.
- Confidence: likely; the console path is unverified.
- Suggested fix: neutral `received` copy, or refuse `received` in
  `order_status`; correct CLAUDE.md §7.
- Live step implied: a deploy of `push-dispatch` (§5); live customer copy (§7).

### F-EFN-03-007 The `order_status` claim, lease and reclaim lifecycle is executed by no test, and the "never logs the token" check misses an alias

- Severity: low
- Aspect: tests
- Where: supabase/functions/push-dispatch/index.ts:381-476;
  supabase/functions/push-dispatch/expoHeaders.test.ts:62-67
- Effective: yes
- What is wrong: no test runs the `order_status` claim (insert, conflict,
  lease, reclaim, fenced finalize). `grep -rn "PROCESSING_LEASE_MS\|MAX_SEND_ATTEMPTS\|stale processing lease\|retry attempts exhausted\|claim race"`
  over test files finds only `pushDispatchTimeoutWiring.test.ts:154-155`,
  which pins two source strings. Separately, `expoHeaders.test.ts:64` matches
  `console.x(` followed by `EXPO_ACCESS_TOKEN` before the first `)`, so
  `const t = Deno.env.get('EXPO_ACCESS_TOKEN'); console.log(t)` passes it.
- Evidence: the grep above; `expoHeaders.test.ts:64`
  "`expect(src).not.toMatch(/console\.[a-z]+\([^)]*EXPO_ACCESS_TOKEN/);`".
- How to reproduce or confirm: the grep; insert the aliased log in a scratch
  copy and run the suite.
- Impact: a regression in the dedupe or fence logic of a live customer channel
  would not fail CI. See also F-EFN-01-005.
- Confidence: confirmed.
- Suggested fix: extract the claim decision into a pure module and execute it
  with a scripted client, as `broadcastLog.ts` does.
- Live step implied: none.

### F-EFN-03-008 The alert dispatcher's caller comment still calls the scheduler "a future scheduler" on the service-role path

- Severity: low
- Aspect: truth of comments
- Where: supabase/functions/operations-alert-dispatch/index.ts:59-62
- Effective: yes
- What is wrong: "CALLERS: the service role (a future scheduler) or an
  authenticated ADMIN". The scheduler exists and authenticates by signature
  (`:20-31`, `:135-152`), not as the service role; the comment omits the path
  most calls take.
- Evidence: the lines quoted.
- How to reproduce or confirm: read.
- Impact: misleads a reviewer of the gate.
- Confidence: confirmed.
- Suggested fix: list the three callers as `:126-129` does.
- Live step implied: none.

### F-EFN-03-009 The scheduler signature can be replayed for ten minutes

- Severity: info
- Aspect: authorization
- Where: supabase/functions/operations-alert-dispatch/index.ts:135-152;
  `verify_operations_alert_dispatch_signature` (migration 20260903130000)
- Effective: yes
- What is wrong: the RPC accepts any nonce whose timestamp is within ±600 s and
  stores no nonce, so a captured header set can trigger further drains in that
  window. Same shape as F-EFN-02-001.
- Evidence: function body on the clone: "`if abs(extract(epoch from (now() -
v_when))) > 600 then return false;`"; no insert anywhere in the body.
- How to reproduce or confirm: on a clone, create the Vault secret in a rolled
  back transaction and verify one signature twice.
- Impact: an extra drain of the same queue under the same flag; no new content
  and no new recipients. Capturing the header needs the pg_net request.
- Confidence: confirmed from the body; not executed here.
- Suggested fix: none needed beyond recording it; a nonce table if ever wanted.
- Live step implied: none.

### F-EFN-03-010 Status validation uses `in`, which accepts prototype keys

- Severity: info
- Aspect: inputs
- Where: supabase/functions/push-dispatch/index.ts:353, :563
- Effective: yes
- What is wrong: `status in STATUS_COPY` is true for `toString`,
  `constructor`, `__proto__` (node: `toString:true constructor:true
__proto__:true hasOwnProperty:true`). Harmless: `order_status` then returns
  `status mismatch` at `:367`, and `claim_pos_sync_notification(...,'toString',...)`
  returned `no_event` on the clone, so `POS_SYNC_COPY[status]` at `:677` is
  never reached.
- Evidence: the node and SQL outputs above.
- How to reproduce or confirm: as above.
- Impact: none today.
- Confidence: confirmed.
- Suggested fix: `Object.hasOwn`.
- Live step implied: none.

### F-EFN-03-011 `adminId` is assigned and never read in the `order_status` and `pos_sync` arms

- Severity: info
- Aspect: dead code
- Where: supabase/functions/push-dispatch/index.ts:345, :349, :555, :559
- Effective: yes
- What is wrong: `grep -n "adminId"` lists those four lines plus `:483, :487,
:508, :534` in the other two arms; no read follows in either arm.
- Evidence: the grep.
- How to reproduce or confirm: the grep.
- Impact: none; reads as if the admin were recorded.
- Confidence: confirmed.
- Suggested fix: drop the variable or record it.
- Live step implied: none.

### F-EFN-03-012 The alert email's From display name is not checked for line breaks, and denomailer writes it raw

- Severity: low
- Aspect: inputs, containment
- Where: supabase/functions/operations-alert-dispatch/index.ts:205, :258;
  supabase/functions/_shared/smtpTarget.ts:107
- Effective: unknown (as F-EFN-03-001)
- What is wrong: `fromName` is `String(publicConfig.from_name ?? '').trim()` and
  is interpolated as `` `${fromName} <${fromEmail}>` ``. denomailer accepts a
  name containing CR/LF (`isSingleMail` uses `[^<>]+` for the name), leaves it
  unencoded because CR and LF are ASCII (`quotedPrintableEncodeInline` encodes
  only non-ASCII or `=?` input), and writes `From: ${name} <${mail}>` into the
  DATA stream. A `from_name` with a line break injects headers (for example
  `Bcc:`) into every alert mail.
- Evidence: node:
  `re.test("Spicy Meal <a@b.com>"), re.test("Evil\r\nBcc: x@y.com <a@b.com>")`
  printed `true true` with denomailer's regex; `config/mail/encoding.ts:77-83`;
  `client/basic/client.ts:100-103`.
- How to reproduce or confirm: as above; not sent through an SMTP server.
- Impact: `public_config` is written only through `upsert_integration_settings`
  under `is_admin()`, so this is the same compromised-admin or leaked-key
  containment case the handler cites at `:191-196` for the host; within that
  case, alert mail (which carries operational detail) could be copied to an
  outside address.
- Confidence: likely; not executed end to end.
- Suggested fix: refuse control characters in `from_name` and `from_email` in
  `parseSmtpTarget`.
- Live step implied: a deploy of `operations-alert-dispatch` (§5).
