# EFN-03 second read: push and alert dispatch

Second, independent read of package EFN-03 (six files, 1,302 lines), against
the pinned tree and compared with the current tree (default branch tip of
2026-11-24, `auditcur3`). Lenses: PLAN 5.1 on every line and 5.4 (push and
alerts). No critical or high finding. Three medium, five low, two info.

## Independence and method notes

- I did not open `results/` on purpose. Two accidental contacts, both stated so
  the reconciler can discount them:
  1. One `grep` over `docs/` returned a single line from
     `results/cross/X01-access-control.md` (about `admin_list_orders_for_range`).
     It has nothing to do with this package and shaped nothing.
  2. While diffing the pinned tree against the current tree (done after reading
     the pinned files) I saw code comments in the current tree that cite earlier
     finding labels (`F-EFN-03-012` in `_shared/smtpTarget.ts`, `F-X08-002`,
     `F-X08-003` and `F-X08-004` in `push-dispatch/index.ts`). I did not look the
     labels up. S005 below overlaps the first of them; I verified it
     independently against the denomailer source rather than adopting the comment.
- Outside sources, fetched read-only by `GET`: the denomailer 1.6.0 source from
  deno.land (`client/mod.ts`, `client/basic/client.ts`, `client/basic/connection.ts`,
  `config/mail/*.ts`) and the Expo push documentation page. Nothing live was
  touched. Local database work used a clone of `sma_chain_template`
  (`audit_efn_03_s1`), dropped afterwards.
- The six files had no change between the pinned and current tree except
  `push-dispatch/index.ts` (account-deletion filter on broadcast, stale
  `pos_confirmed` closure, pickup `delivered` copy). `operations-alert-dispatch`,
  `broadcastLog*`, `expoHeaders*` are byte-identical.
- Clean on the lens "customer channel never shares a code path with the admin
  web-push channel": `push-dispatch/*.ts` and `operations-alert-dispatch` contain
  one reference to the admin channel, a comment at `push-dispatch/index.ts:56`;
  `admin-push-dispatch/index.ts` imports `cors`, `adminAuth`, `supabaseClient`,
  `webPush` and `apiKeys` only. Positive control: the same grep for
  `push_devices` finds 5 hits in `push-dispatch/index.ts`.
- Clean on the broadcast gate: all four admin-capable arms call
  `callingAdmin` (`index.ts:347`, `481`, `506`, `557`), which asks Postgres
  `is_admin()` and feeds `decideAdminAuthorization` (fail-closed, strict `=== true`).
  The scheduler signature path of `operations-alert-dispatch` treats a partial
  header set as a denial and the verifying RPC uses a double-HMAC compare
  (migration 2026-09-03 alert dispatch scheduler, lines 104-132).

### F-EFN-03-S001 An SMTP outage of about 25 minutes permanently strands every queued alert email, and the release path that should prevent it cannot run

- Severity: medium
- Aspect: failure, concurrency and idempotency, truth of comments
- Where: `supabase/functions/operations-alert-dispatch/index.ts:233-253`
  (constructor `try/catch`), `:255-284` (send loop), `:219-226` (claim);
  SQL `claim_operations_alert_emails` and `release_operations_alert_email` in
  `supabase/migrations/20260903…_operations_alert_email_dispatch.sql`
  (the `attempt_count < greatest(p_max_attempts, 1)` predicate and the claim's
  `attempt_count = o.attempt_count + 1`)
- Effective: yes. The migration defines both functions once; nothing later
  redefines them (checked by `grep -l` over the current tree's migrations).
- What is wrong: the attempt budget is spent at CLAIM time (incremented in the
  claim statement) and is never given back, not even by
  `release_operations_alert_email`. The handler claims up to 20 rows before it
  opens any SMTP connection. denomailer's `SMTPClient` constructor does not
  throw on a bad connection: it starts an async connect and stores the promise
  (`this.#ready = (async () => { ... await Deno.connect(...) })()`), and
  `send()` awaits it. So the `catch` at `index.ts:243-253`, whose comment says
  "Could not even connect: release every claim", is unreachable for any connect
  failure. A connect failure surfaces at the first `client.send`, the same
  rejected promise makes every following `send` fail at once, and each of the
  20 rows is finalized `failed` with its attempt spent. After five cron ticks
  (every five minutes, so about 25 minutes) every queued row has
  `attempt_count = 5` and is never claimed again. There is no connect timeout
  either: `Deno.connect` against a black-holed address waits for the platform
  to kill the function, leaving 20 claims spent.
- Evidence: `index.ts:234-243` `client = new SMTPClient({ connection: {...} });`
  inside `try { ... } catch (e) { for (const row of claimed) { await
admin.rpc('release_operations_alert_email', ...` ; denomailer 1.6.0
  `client/basic/client.ts`: `constructor(private config) { this.#ready = (async
() => { ... conn = await Deno.connect({hostname, port}) ...` and
  `async send(config) { await this.#ready; ...`. Local run on the cloned chain
  database (3 pending email rows, `claim` then `finalize(... 'failed' ...)` per
  tick, seven ticks): `tick 1..5 claimed 3 rows`, `tick 6 claimed 0`,
  `tick 7 claimed 0`, final state `failed | 5 | 3`. Same with the release path
  (one row, six ticks of claim then `release`): `tick 1..5 claimed 1`,
  `tick 6 claimed 0`, final state `pending | 5`.
- How to reproduce or confirm: create the clone, insert `email` / `pending`
  rows into `operations_alert_outbox` (set `session_replication_role = replica`
  to skip the digest FK), loop `claim_operations_alert_emails(gen_random_uuid(),
20)` then `finalize_operations_alert_email(id, token, 'failed', 'x')` six
  times and read back `status, attempt_count`. For the connector half, read the
  denomailer source quoted above.
- Impact: the alert subsystem exists so that a human hears about an incident
  (header lines 10-18). A relay outage, expired relay credential or blocked
  egress lasting 25 minutes, which is the same kind of event that produces
  alerts, drops every alert queued during it, silently and for good, even after
  the relay recovers. The header's own principle (lines 53-58: "a duplicate is
  noise while a loss is an outage nobody hears about") is violated by the
  retry budget. Rows left `pending` at attempt 5 (release path) also keep
  `invoke_operations_alert_dispatch` firing every five minutes for ever, since
  it counts `pending` and `processing` rows (scheduler migration, lines
  174-180), and it never reaches the stuck rows. Whether any health card
  surfaces rows stuck at five attempts is unknown (outside this package).
- Confidence: confirmed for the database half (executed); likely for the
  connector half (read from the library source of the pinned version, not run
  against a real relay).
- Suggested fix: treat connect and transport failures as "did not leave":
  release without spending an attempt (or refund it in `release`), stop the
  loop on the first connect-class error instead of failing all 20 rows, add a
  connect and per-send timeout, and make an exhausted row visible (a counter in
  the health snapshot or an alert of its own). Remove or repair the
  unreachable catch.
- Live step implied: a migration for the claim or release change and a
  redeploy of `operations-alert-dispatch` (both owner actions under §5).
- Fixed since the pinned commit: no. `operations-alert-dispatch/index.ts` is
  byte-identical in the current tree and the claim and release functions are
  unchanged.

### F-EFN-03-S002 Broadcasts and device lookups are not paginated, so past the API row cap only part of the audience is reached while the console promises all of it

- Severity: medium
- Aspect: correctness, inputs (scale), failure
- Where: `supabase/functions/push-dispatch/index.ts:519-522` (broadcast
  audience query), `:244-247` (`.in('expo_push_token', deadTokens)`); the
  console's count comes from `src/components/admin/PushToolsPanel.tsx:154-155`
  (`customer_push_device_counts`)
- Effective: yes
- What is wrong: the broadcast reads every opted-in device with one
  `admin.from('push_devices').select(...).eq(...).eq(...)`: no `order`, no
  `range`, no loop. PostgREST truncates a response at the project's row cap
  (the Supabase hosted default is 1,000; `supabase/config.toml` sets no
  `max_rows`). The function would then send to an arbitrary 1,000 devices,
  report `targeted: 1000`, log that as the audience and return success, while
  the confirm dialog showed the true count from a SQL count. Separately,
  `.in('expo_push_token', deadTokens)` puts every dead token in the URL; a few
  hundred (each is about 40 characters plus encoding) exceeds common URL limits,
  the update errors, `deactivated` stays 0 and the dead rows are retried on the
  next broadcast.
- Evidence: `index.ts:519-522` `const { data: devices, error: devicesError } =
await admin.from('push_devices').select('id, expo_push_token, lang')
.eq('is_active', true).eq('promos_enabled', true);` and no `.range(` /
  `.limit(` anywhere in the file (grep, with `.eq(` as positive control). The
  admin console panel line 154 confirms the number shown is `counts?.promoOptIns`.
- How to reproduce or confirm: against a local PostgREST with `db-max-rows`
  set low (or the live API Settings page, read-only), insert more
  `push_devices` rows than the cap and call the broadcast with a stubbed Expo.
  Not executed here: no PostgREST in the local harness, and the live cap is
  unknown to me.
- Impact: today there are about five devices, so nothing is lost. Once
  registered, opted-in devices pass the cap (the opt-out model means nearly all
  of them), a promotion silently reaches a fraction of customers, the audit row
  records the truncated count as if it were the audience, and the admin has no
  signal. Paginating without more care brings the next problem: one invocation
  would run many sequential 10-second chunks, long enough to hit the gateway's
  idle timeout, after which the admin sees an error and re-sends an unrecallable
  broadcast. So the fix needs batching or a queue, not only `range`.
- Confidence: likely (the cap is a platform default I could not read live).
- Suggested fix: page the audience query in a deterministic order, compare the
  count with the console's, refuse or warn when they differ, and move large
  sends to a queued, resumable job; chunk the dead-token update.
- Live step implied: redeploy of `push-dispatch` (§5).
- Fixed since the pinned commit: no. The current tree adds a deletion filter
  after the query (`index.ts:576` onward) but no pagination.

### F-EFN-03-S003 Expo messages carry no `ttl`, so a stale order update or an expired offer can be delivered up to four weeks late

- Severity: medium
- Aspect: correctness, failure, truth of customer copy
- Where: `supabase/functions/push-dispatch/index.ts:211-218` (message object),
  `:220-225` (the one send)
- Effective: yes
- What is wrong: each message is `{ to, title, body, data, sound, channelId }`.
  No `ttl`, `expiration` or `priority`. Expo's documentation (fetched
  2026-11-26): "ttl ... the number of seconds for which the message may be kept
  around for redelivery if it hasn't been delivered yet. Omit this field to use
  each provider's own default - 4 weeks." Order-status and POS messages are only
  true for minutes; promotions are only true for the offer's life.
- Evidence: `index.ts:211-218`
  `const messages = chunk.map((d) => ({ to: d.expo_push_token, title: ..., body: ..., data, sound: 'default', channelId: 'default' }));`
  and `grep -n "ttl\|expiration\|priority"` over the file finds nothing
  (positive control: `grep -n "channelId"` finds line 216).
- How to reproduce or confirm: send to a device with the network off for a day,
  then reconnect; the queued message is displayed on arrival. Not executed here
  (no device, and the rule against live sends).
- Impact: a customer whose phone was offline overnight receives "Order ready",
  "On the way" and "Delivered" for an order finished hours or days earlier, in
  sequence; a pickup customer may travel for a "ready" that was true yesterday.
  A promotion arrives after it ended, which is a consumer-protection problem
  for a marketing channel that is opt-out by default. The Android first release
  is the large exposure (customers are iOS only today, and APNs behaves
  differently).
- Confidence: likely: the omission is certain; the redelivery behaviour rests on
  Expo's documentation rather than on a device test.
- Suggested fix: set a short `ttl` per message class (minutes for order and POS
  copy, the offer's remaining life for promotions) and `priority: 'high'` for
  order updates.
- Live step implied: redeploy of `push-dispatch` (§5); no migration. Changing
  customer-visible delivery behaviour is a live customer-messaging change under
  §7.
- Fixed since the pinned commit: no (`index.ts:266` in the current tree still
  ends the object at `channelId`).

### F-EFN-03-S004 An order whose `customer_id` is null is treated as a failed device lookup, not as having no audience

- Severity: low
- Aspect: inputs (null), failure, queues
- Where: `supabase/functions/push-dispatch/index.ts:432-436`
  (`order_status`), `:618-622` (`pos_sync`); schema
  `supabase/migrations/20260707…_orders.sql:15`
  (`customer_id uuid references public.profiles(id) on delete set null`)
- Effective: yes
- What is wrong: `.eq('customer_id', order.customer_id)` with a null value is
  serialised by postgrest-js as `customer_id=eq.null`, which PostgREST casts to
  uuid and Postgres rejects (`invalid input syntax for type uuid: "null"`). The
  code reads any lookup error as transient: `order_status` marks the log row
  `failed` and returns 500 (reclaimed, spending its five attempts);
  `pos_sync` calls `release_pos_sync_notification`, returning the event to
  `pending`, where the minute-by-minute drain will pick it up again and fail
  again. The correct outcome for a customer who no longer exists is
  `no_targets`, terminal.
- Evidence: probe with the repository's postgrest-js 2.110.0:
  `.from('push_devices').select('id').eq('customer_id', null).eq('is_active', true)`
  requests `.../push_devices?select=id&customer_id=eq.null&is_active=eq.true`.
  `psql: select 'null'::uuid` gives `ERROR: invalid input syntax for type uuid:
"null"`. Comment at `index.ts:604-608` states why a row left `pending` is
  harmful (the drain re-sends it every minute and can hold back newer messages).
- How to reproduce or confirm: local only. Not executed end to end (no
  PostgREST locally); the two halves above are executed.
- Impact: small. Account erasure waits for open orders, so a null customer
  normally has no live event. It happens through a race or an admin status
  change on an old order of an erased customer; the consequence is a 500 loop
  for that event, not customer harm.
- Confidence: likely (PostgREST's handling of `eq.null` on a uuid column is
  standard behaviour but I did not run PostgREST).
- Suggested fix: when `order.customer_id` is null, finalize as `no_targets`
  without querying.
- Live step implied: redeploy of `push-dispatch` (§5).
- Fixed since the pinned commit: no (`index.ts:483` and `:712` in the current
  tree are unchanged).

### F-EFN-03-S005 The sender display name is written raw into the alert mail's `From:` header, so a line break in `from_name` injects headers

- Severity: low
- Aspect: inputs (control characters), data
- Where: `supabase/functions/operations-alert-dispatch/index.ts:258`
  (`from: \`${fromName} <${fromEmail}>\``), values from
`_shared/smtpTarget.ts` `parseSmtpTarget`(pinned: only`.trim() || 'Spicy Meal'`)
- Effective: yes in the pinned tree
- What is wrong: `fromName` comes from `integration_settings.public_config.from_name`
  and was not checked for control characters. denomailer 1.6.0 parses `from`
  with `/^([^<]*)<([^>]+)>\s*$/` (the name group matches line breaks), passes
  the name through `quotedPrintableEncodeInline`, which for an ASCII name
  returns it unchanged and for a non-ASCII name keeps CR and LF (`encLB` false),
  and writes `"From: " + name + " <" + mail + ">"` through `writeCmd`
  (`args.join(" ") + "\r\n"`). Its own `validateConfig` only checks the address
  part. A name containing `\r\n` therefore adds header lines (a forged
  `Reply-To:` or `Subject:`), and `\r\n\r\n` ends the headers early, letting the
  setting author write the visible start of every alert mail.
- Evidence: denomailer source quoted above; `index.ts:258`.
- How to reproduce or confirm: call denomailer's `resolveSendConfig` with
  `from: "x\r\nReply-To: a@b.example <c@d.example>"` and read the `From:` line
  `writeCmd` would emit. Not executed (no Deno runtime here); read from source.
- Impact: low. The field is written under `is_admin()` (role and AAL2) or with
  the service key, and delivery recipients come from the RCPT list, so no new
  recipient can be added. It lets a compromised admin session shape what other
  administrators read in trusted alert mail.
- Confidence: confirmed by reading the pinned library.
- Suggested fix: refuse control characters and angle brackets in the name and
  the addresses where the target is parsed.
- Live step implied: redeploy of the functions that import `smtpTarget.ts`.
- Fixed since the pinned commit: yes. Current `_shared/smtpTarget.ts:120-126`
  and `:154` (`CONTROL_CHARS`, `senderFieldsValid`, reason
  `SMTP_SENDER_INVALID`) are applied in `parseSmtpTarget`, which this handler
  calls at `index.ts:197`. Not yet confirmed deployed (unknown).

### F-EFN-03-S006 Comments rule out a duplicate push that two code paths still allow

- Severity: low
- Aspect: truth of comments, concurrency and idempotency, failure
- Where: `supabase/functions/push-dispatch/index.ts:374-377` (comment),
  `:464-466` (comment), `:393-411` (expired lease reclaim), `:472-475`
  (unchecked final write), `:52-66` (header on timeouts)
- Effective: yes
- What is wrong: the comment says that, because only total failures are
  retried, "no device can ever receive the same status twice" and that a
  `failed` row is "safe to retry: nobody received anything". Two paths break
  that. (a) The header itself (lines 60-64) says a timed-out request may have
  been accepted by Expo, "'failed' here means 'not confirmed', not 'not
  delivered'", and a total timeout writes `failed`, which `order_status`
  reclaims, so a second push goes to every device. (b) The final bookkeeping
  `update` at `:472-475` is not checked (`const { error }` is never read); if it
  fails after a successful send the row stays `processing`, and the next call
  after the ten-minute lease reclaims it (`:393-411`) and sends again, up to
  five times in all.
- Evidence: the quoted lines above; `:472-475` has no `error` binding.
- How to reproduce or confirm: stub Expo to answer after the timeout, or make
  the final update fail, and call `order_status` twice. Not executed (the
  handler cannot be loaded outside Deno; only `pos_sync` has an executing test,
  `_shared/pushPosSyncCancelled.test.ts`).
- Impact: low (a duplicate notification in a rare window) but a reader relying
  on the comment will believe the guarantee, and the same belief is repeated in
  `docs/` and tests.
- Confidence: confirmed by reading; behaviour not run.
- Suggested fix: correct the comments to the real guarantee (at least once, up
  to five), and check the final write, logging when it fails.
- Live step implied: none for a comment fix; a code change needs a redeploy.
- Fixed since the pinned commit: no (comment still at `index.ts:426` and `:520`
  in the current tree).

### F-EFN-03-S007 A broadcast leaves no record until it has finished, has no duplicate guard, and its content is unbounded

- Severity: low
- Aspect: failure, concurrency and idempotency, inputs, data
- Where: `supabase/functions/push-dispatch/index.ts:510-541`;
  `supabase/functions/push-dispatch/broadcastLog.ts:92-107`
- Effective: yes
- What is wrong: (a) the audit row (`sent_by`, content, counts) is written only
  after every chunk has been sent, so a function killed or timed out mid-send
  (the case that most needs a record) leaves none; a failed log write is only a
  `console.error` (`index.ts:538-540`). (b) Nothing stops the same broadcast
  being sent twice (a second click, a retry after an error, two admins): there
  is no key and no recent-duplicate check, on a send documented as unrecallable.
  (c) The four strings are only trimmed and checked non-empty; there is no
  length cap, so an oversized body makes Expo refuse the chunk and the whole
  audience counts as failed with no useful message to the admin. Non-string
  values are coerced by `String(...)`.
- Evidence: `index.ts:510-516` (`String(body.titleEn ?? '').trim()` ... only the
  empty check); `:532-540`. `broadcastLog.ts:98-106` writes after the fact by
  design (header lines 11-17 explain why the log must not fail the request, which
  is sound; the gap is that nothing is recorded before sending).
- How to reproduce or confirm: read. A stub test of the broadcast arm is not
  present in the tree.
- Impact: low at the current audience size; grows with it (see S002). The console's
  two-step confirm is the only duplicate guard.
- Confidence: confirmed by reading.
- Suggested fix: write a `processing` row first and finalize it; reject
  identical content from the same admin within a window; cap lengths.
- Live step implied: redeploy of `push-dispatch`; a migration only if the audit
  table needs a status column.
- Fixed since the pinned commit: no.

### F-EFN-03-S008 `push-dispatch` does a service-role database read and parses the body before any caller check, and answers unauthenticated callers with the master-flag state

- Severity: low
- Aspect: authorization, data
- Where: `supabase/functions/push-dispatch/index.ts:329-340`;
  `supabase/functions/_shared/secrets.ts` `getProviderConfig`
- Effective: yes
- What is wrong: with `verify_jwt = false`, any caller reaches line 329, which
  runs a service-role `select enabled, provider_name, public_config,
secret_config` for the push row, then parses the JSON body, and only inside
  each action decides who the caller is. An unauthenticated request therefore
  (a) costs one database read per request, (b) learns whether push is on
  (`push integration disabled` versus other responses) and (c) loads the push
  row's `secret_config` into the function for no use (the Expo token is read
  from the environment). A database error in `getProviderConfig` throws and is
  not caught, so the answer is a bare 500.
- Evidence: `index.ts:329-331`
  `const cfg = await getProviderConfig(admin, 'push'); if (!cfg || !cfg.enabled) return json({ status: 'disabled', reason: 'push integration disabled' }, 200);`
  and `secrets.ts` `.select('enabled, provider_name, public_config, secret_config')`.
- How to reproduce or confirm: `POST {}` with no credentials to the function
  locally and observe the 200 `disabled` or 400 `unknown action`.
- Impact: low: a small amplification and a state disclosure the owner would
  probably not mind, but it is the reverse of the pattern in
  `operations-alert-dispatch`, which authenticates first.
- Confidence: confirmed by reading.
- Suggested fix: select only the columns needed and authenticate (or at least
  rate-limit) before the database read; catch the throw.
- Live step implied: redeploy of `push-dispatch`.
- Fixed since the pinned commit: no (`index.ts:378` and `:389` in the current
  tree).

### F-EFN-03-S009 Tests that cannot fail for the case they name, and small dead or duplicate code

- Severity: info
- Aspect: tests, dead and duplicate code, truth of names
- Where: `supabase/functions/push-dispatch/expoHeaders.test.ts:62-67`;
  `push-dispatch/index.ts:353` and `:563` (`in` operator),
  `:345,349,555,559` (`adminId`); `operations-alert-dispatch/index.ts:87-93`
  (`language`, `attempt_count`), `:154-173` against `push-dispatch/index.ts:292-319`
  (`callingAdmin`)
- Effective: yes
- What is wrong: (1) `never logs the access token` asserts
  `not.toMatch(/console\.[a-z]+\([^)]*EXPO_ACCESS_TOKEN/)`. Executed against
  three snippets it catches `console.log(Deno.env.get('EXPO_ACCESS_TOKEN'))`
  but not `const t = Deno.env.get('EXPO_ACCESS_TOKEN'); console.log('token', t);`
  nor `console.log(String(1), Deno.env.get('EXPO_ACCESS_TOKEN'))` (the `[^)]*`
  stops at the first `)`). (2) `status in STATUS_COPY` / `in POS_SYNC_COPY`
  accepts inherited keys (`'constructor' in {}` is true). Harmless here: the
  `order_status` arm then fails the status-equals-order check, and
  `claim_pos_sync_notification(uuid,'constructor',text)` answered `no_event`
  when I called it on the clone; `Object.hasOwn` would say what is meant.
  (3) `adminId` is assigned and never read in `order_status` and `pos_sync`.
  (4) `ClaimedRow.language` and `.attempt_count` are never read. (5) The admin
  gate block in `operations-alert-dispatch` is a second copy of `callingAdmin`.
- Evidence: the executed regex probe printed `direct caught by test regex: true`,
  `viaVariable ... false`, `nestedParen ... false`; the RPC call printed
  `no_event` for both `constructor` and `__proto__`.
- How to reproduce or confirm: as above, local.
- Impact: none today; the first item means a future token leak by variable would
  pass the suite.
- Confidence: confirmed (executed).
- Suggested fix: assert on the token source (any reference to `EXPO_ACCESS_TOKEN`
  outside `expoPushHeaders(...)`), use `Object.hasOwn`, remove the dead names,
  share one admin-gate helper.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-EFN-03-S010 `safeError` does not do what its comment says, and the SMTP host pin the header calls mandatory is not enforced

- Severity: info
- Aspect: truth of comments, data, failure
- Where: `supabase/functions/operations-alert-dispatch/index.ts:110-118`
  (`safeError`), `:95-103` and `:197` (`SMTP_ALLOWED_HOSTS`)
- Effective: yes
- What is wrong: the comment says "Strip anything that could carry
  configuration detail into a stored string"; the function only collapses
  whitespace and truncates to 200 characters. denomailer errors are built from
  the far end's reply (`<code>: <reply>`), so up to 200 characters of server
  text are written to `operations_alert_outbox.last_error_safe` and, on the
  (unreachable, see S001) constructor path, returned in the HTTP body. The
  repository already has `classifySmtpFailure` (fixed sentences, used by
  `email-test-config`) for exactly this. I found no client read of the column,
  so the exposure is database-only. Separately the header says
  `SMTP_ALLOWED_HOSTS` must be set before dispatch is enabled, because the host
  rules are lexical; with it unset (`:103`, `isAllowedHost` returns true on an
  empty list) the function connects to any public name on a mail port, and
  nothing in code refuses to run unpinned.
- Evidence: `index.ts:111-117`; `_shared/publicHost.ts` `isAllowedHost`
  (`if (raw === '') return true;`).
- How to reproduce or confirm: read.
- Impact: low; both need an admin-level or service-key holder to exploit, and
  the allowlist is an operational step the owner is told about.
- Confidence: confirmed by reading.
- Suggested fix: store `classifySmtpFailure(...).reason`; optionally refuse to
  dispatch while the allowlist is empty.
- Live step implied: redeploy; setting the secret is an owner action.
- Fixed since the pinned commit: no.
