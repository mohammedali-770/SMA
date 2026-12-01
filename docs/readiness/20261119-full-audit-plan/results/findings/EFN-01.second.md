# EFN-01 second read: Edge Functions, push and alert dispatch

Second, independent read of the eight files in package EFN-01 (all under `supabase/functions/_shared/`), every line, against PLAN.md section 5.1 and section 5.4 (push and alerts). No file under `results/` other than the two this read writes was opened. The handlers the wiring tests read (`admin-push-dispatch`, `operations-alert-dispatch`, `email-test-config`, `push-dispatch`), their helpers (`webPush.ts`, `publicHost.ts`, `smtpTarget.ts`, `__fixtures__/handlerFakes.ts`), `public/sw.js` and the two migrations the tests parse were read for context, because a source-shape test can only be judged against the source it pins.

Executed locally, outside the repository, in a scratch copy: the seven test files (199 tests, all pass at the pinned commit), ten mutant or substitution runs against them (three of them pass unnoticed: see S004, S005 and S007), `tsc` and `esbuild` on the test file, and a bundle of `adminPush.ts` and `webPush.ts` driven in Node. Nothing live was touched and no local database was needed.

No critical, high or medium finding. The security-relevant decisions in `adminPush.ts` (scope, queue-drain refusal, endpoint containment, delivery classification) are correct and the tests that pin them fail when mutated. The eight findings below are all low: five are tests that cannot fail for a realistic regression, one is a size-guard gap on the queue path, one is a failure-budget claim that is weaker than documented, and one is stale comments on a live customer channel.

Not verified: that `DEFAULT_PUSH_SERVICE_HOSTS` names every endpoint host a real browser hands out (checked against recall of Chromium, Firefox, Safari and Windows behaviour only; no browser was run), that Chromium returns `jmt17.google.com` for non-stable channels (cited from Chromium source by the file, not fetched), and whether any admin console input bounds the length of branch, product or size names (searched the migrations only).

### F-EFN-01-S001 Duplicate import specifiers in `adminPush.test.ts` are a TypeScript error that no gate compiles

- Severity: low
- Aspect: X12 Tests; X20 Dead code and drift
- Where: `supabase/functions/_shared/adminPush.test.ts:9-14` (import list from `./adminPush`; `mayDrainQueue` at 10 and 13, `parseDispatchMode` at 11 and 14)
- Effective: yes. The file is the one vitest runs, and it passes.
- What is wrong: The named-import list repeats `mayDrainQueue` and `parseDispatchMode`. In an ES module a repeated binding is an early error, and TypeScript reports it as TS2300. Vitest transforms with esbuild, which silently merges the duplicates, so the suite runs. Nothing in CI typechecks this file: the root `tsconfig.json` excludes `supabase/functions` (line 22), `npm run lint` is only `tsc --noEmit` over that config, and `deno check` in `production-gates.yml:113` is pointed at `supabase/functions/*/index.ts`, which never reaches a `_shared/*.test.ts`.
- Evidence: Lines 9-14 read `classifyDelivery, mayDrainQueue, parseDispatchMode, parseNotificationRequest, mayDrainQueue, parseDispatchMode,`. `tsc --noEmit --skipLibCheck --moduleResolution bundler --module esnext --target es2022 supabase/functions/_shared/adminPush.test.ts` printed `adminPush.test.ts(10,3): error TS2300: Duplicate identifier 'mayDrainQueue'.` and the same for lines 11, 13 and 14. Known positive: the same command on `adminPush.ts` prints no TS2300. `esbuild` on the test file emits one copy of each name and no error, and a scratch run of the whole file passes.
- How to reproduce or confirm: from the repository root run `node_modules/.bin/tsc --noEmit --skipLibCheck --moduleResolution bundler --module esnext --target es2022 supabase/functions/_shared/adminPush.test.ts` and read the first four lines of output (output only, nothing is written).
- Impact: None at runtime. It shows that test files under `supabase/functions` are never compiled by a type checker, so a wrong argument type or a misspelt export in any of them is found only if esbuild happens to choke. A runtime that enforces module rules (Deno running the file, a bundler other than esbuild) would refuse it outright.
- Confidence: confirmed
- Suggested fix: Delete lines 13 and 14. Separately decide whether `supabase/functions/**/*.test.ts` should be typechecked by something.
- Live step implied: none
- Fixed since the pinned commit: no. The same duplicate is at `supabase/functions/_shared/adminPush.test.ts:10-14` in the current tree (50a2241).

### F-EFN-01-S002 A queued notice is never size-checked, so over-long copy fails at encryption and is charged to every subscription as a delivery failure

- Severity: low
- Aspect: X09 Concurrency and reliability; X10 Input handling; X08 Notifications
- Where: `supabase/functions/_shared/adminPush.ts:85-95` (`requestFromQueueRow`), `supabase/functions/admin-push-dispatch/index.ts:204-209` (parse only in direct mode), `:329-358` (encrypt inside the send `try`), `:380-391` (failure counted, prune at the threshold), `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:232-233` (copy built by concatenating names)
- Effective: yes in mechanism; reachable only if a branch, product or size name is several thousand bytes long
- What is wrong: `parseNotificationRequest` measures the largest encoded payload so a direct request that cannot be encrypted is refused with a sentence (adminPush.ts:175-190). The queue path builds its request with `requestFromQueueRow`, which does no measurement, and the handler skips the parse in queue mode. The copy is concatenated in SQL from `branches`, `products` and `product_variants` names with no `left()` or length check. A notice over the 3993-byte ceiling therefore throws inside `buildPushRequest`, the `catch` sets `status = 0`, `classifyDelivery(0)` returns `failed`, and every subscription's `failure_count` goes up once per attempt. The comment at adminPush.ts:179-185 names exactly this outcome ("counted as a failure, and looking like a flaky push service") as the reason the direct path measures.
- Evidence: Scratch bundle of the pinned `adminPush.ts` and `webPush.ts`, driven in Node with a generated subscription and VAPID pair: a queue row whose body carries a 2100-character Arabic name gives `payload bytes: 4376 limit: 3993`; `parseNotificationRequest` on the same copy returns `{"ok":false,"reason":"payload is 4348 bytes, over 3993"}`; `buildPushRequest` throws `web push: payload is 4376 bytes, over the 3993-byte limit`; `classifyDelivery(0)` is `failed` and `shouldPruneAfterFailure(20)` is true. Known positive: a normal queue row in the same script encrypts to a 278-byte body. A search of `supabase/migrations` for `char_length(` or `length(` on name columns found only `20260920120000_promo_disclosure_hardening.sql`, so no database bound on those names was found.
- How to reproduce or confirm: build the two files with `esbuild --bundle --format=esm` into a scratch directory, call `requestFromQueueRow` with an over-long `body_ar`, then `buildPushRequest` with any valid subscription. To settle reachability, read whether the admin console limits name length (not examined).
- Impact: A single over-long notice cannot be delivered and is retried three times (`p_max_attempts` default 3), so it adds three failures to every admin subscription; seven such notices reach the prune threshold and delete every registration silently (see S003). Likelihood is very low because the names would have to be thousands of bytes. The consequence when it happens is the alert channel going dark without a visible error.
- Confidence: likely. The mechanism is executed; reachability depends on name-length limits that were not found.
- Suggested fix: Direction only: run the same size probe on a queue row before sending and finalize an unsendable notice as terminal failure without touching `failure_count`; or truncate the composed copy in SQL.
- Live step implied: none for a code fix; a SQL change would be a migration apply under CLAUDE.md section 5.
- Fixed since the pinned commit: no. `adminPush.ts` and `admin-push-dispatch/index.ts` are byte-identical to the pinned versions in the current tree (50a2241); the same lines apply.

### F-EFN-01-S003 The "afternoon of 5xx" tolerance is stated per attempt in the code but sold as per time, and a refused endpoint is never pruned at all

- Severity: low
- Aspect: X09 Concurrency and reliability; X17 Documentation truth
- Where: `supabase/functions/_shared/adminPush.ts:344-357` (`MAX_CONSECUTIVE_FAILURES = 20`), `supabase/functions/_shared/adminPush.test.ts:491-495`, `supabase/functions/admin-push-dispatch/index.ts:297-302` and `:380-391` (count per attempt), `:310-325` (refusal branch), `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:417` and `:514` (three attempts, retryable failure goes back to `pending`)
- Effective: yes
- What is wrong: The comments and the test title say the threshold of 20 is "deliberately generous", "an afternoon of 5xx", "one closure notice every few minutes". The counter is per delivery attempt per subscription, not per unit of time. In queue mode one notice is claimed up to three times and a failed attempt returns to `pending` for the next one-minute tick, so one notice that fails everywhere adds 3 failures within three minutes, and one tick can send up to 10 notices (`CLAIM_LIMIT`), each adding 1. Seven notices reaching a push service that is down is enough to delete every subscription on that service. The only test (`adminPush.test.ts:491-495`) asserts the constant is at least 10, which does not check the claim in its title. Separately, the refusal branch (`index.ts:310-325`) increments `failure_count` and returns without ever calling `shouldPruneAfterFailure`, although its comment says "A refusal is terminal for the row", so a stored endpoint that fails the host check stays in the table, is counted as a failure on every notice, and never leaves.
- Evidence: adminPush.ts:347-352 "deliberately generous, because a wrongly deleted subscription is silent and only the admin can restore it"; migration :514 `when o.attempt_count < p_max_attempts then 'pending'` with the default at :417 and :482; index.ts:381-391 `const nextCount = nextFailureCount(row.id); ... if (shouldPruneAfterFailure(nextCount)) { ... .delete()`. Arithmetic: 20 failures / 3 attempts per notice = 7 notices.
- How to reproduce or confirm: read the three locations together; or on the local chain database claim a queued notice three times with `claim_admin_push_notifications` and finalize it `failed` each time, counting attempts. The handler itself is Deno-only and was not executed.
- Impact: During a regional outage of one push service that coincides with seven closure events (several branches closing items at peak), every administrator on that service silently loses their subscription and must re-enable the console bell. Closure notices are an internal convenience, so the cost is a quiet gap in alerting, not customer harm.
- Confidence: likely. Derived from the code and migration; the handler was not run end to end.
- Suggested fix: Direction only: count a failure once per tick or per notice rather than per attempt, or raise the threshold and add a time component; make the refusal branch prune or mark the row so it is visible; correct the comments to say what is counted.
- Live step implied: none for a code fix.
- Fixed since the pinned commit: no. Handler and migration are unchanged in the current tree (50a2241), same lines.

### F-EFN-01-S004 `adminPushWiring.test.ts` has three assertions that cannot fail for the regression they name, one of them a real surviving mutant on a capability-URL leak

- Severity: low
- Aspect: X12 Tests; X07 Secrets
- Where: `supabase/functions/_shared/adminPushWiring.test.ts:219-225` (log assertion), `:85-91` (scope assertion), `:328-338` (audience-before-claim assertion)
- Effective: yes
- What is wrong: (1) The test "never logs a push endpoint whole" forbids `/console\.(log|error|warn)\([^)]*endpoint:\s*row\.endpoint/`. `[^)]*` cannot cross the `)` of `endpointOrigin(row.endpoint)`, which the handler's log object already contains, so adding `endpoint: row.endpoint` after it, or logging the whole row, is not seen. (2) The scope assertion forbids `/body\.scope|source\.scope|request\.scope/`, but the handler's body variable is `rawBody`, which none of the three names matches, so the pattern is dead; the regression is in fact caught by the neighbouring `toContain("if (scope === 'self')")` and `query.eq('admin_id', callerId)` assertions, so no mutant escapes through it. (3) `expect(claim === -1 || claim > audience).toBe(true)` is always true, because the handler writes `admin.rpc('claim_admin_push_notifications', {` on one line and the needle contains a newline, so `claim` is -1; the assertion on the next line is the one that works.
- Evidence: Mutant M3, in a scratch copy: the refusal log object in `admin-push-dispatch/index.ts` changed to carry `origin: endpointOrigin(row.endpoint), endpoint: row.endpoint, reason: refusal`. All 7 files and 199 tests still pass. Known positive for the regex: it matches `console.error('x', { endpoint: row.endpoint })`. Mutant M4 (`if (scope === 'self' && rawBody.scope !== 'all')`) is killed, by the callerId assertion at :93-100, not by the regex. In the handler code with comments stripped, `indexOf("rpc(\n    'claim_admin_push_notifications'")` returned -1.
- How to reproduce or confirm: copy `supabase/functions` and the two migrations, `public/sw.js` and `scripts/generate-vapid-keys.mjs` to a scratch directory, apply the edit above, and run vitest there with a config naming the seven EFN-01 test files.
- Impact: A later change that logs a push endpoint (a capability URL, CLAUDE.md section 9) would pass CI. Today no such log exists.
- Confidence: confirmed
- Suggested fix: Direction only: assert on the log call as a whole (every argument), not on a `[^)]*` window; drop or correct the dead regex and the `claim === -1` disjunct.
- Live step implied: none
- Fixed since the pinned commit: no. The test file is byte-identical in the current tree (50a2241), same lines.

### F-EFN-01-S005 `alertDispatchWiring.test.ts` lets a finalize call lose its fencing token without failing

- Severity: low
- Aspect: X12 Tests; X09 Concurrency and reliability
- Where: `supabase/functions/_shared/alertDispatchWiring.test.ts:77-89`
- Effective: yes
- What is wrong: The test "fences every completion write with that same token" counts `p_claim_token: claimToken` and requires at least 3. The handler has four (claim, release, finalize `sent`, finalize `failed`), so one finalize can lose its token and the count is still 3. The loop above it (`for (const call of ... ) expect(call.length).toBeGreaterThan(0)`) filters to lines that matched a name and asserts they are non-empty, which is always true. The comment says a finalize that dropped the token "would let a dispatcher whose lease was reclaimed overwrite the new owner's outcome"; that is not what would happen, because `p_claim_token uuid` has no default in `finalize_operations_alert_email`, so the call would fail as a missing-function error and the claim would be stranded until the lease expired and the mail was re-sent.
- Evidence: Mutant M2 in a scratch copy: `p_claim_token: claimToken,` removed from the `p_status: 'failed'` finalize in `operations-alert-dispatch/index.ts`. All 199 tests pass. Count of `p_claim_token: claimToken` in the handler: 4 before, 3 after. Signature at `supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:700-705`: `p_id uuid, p_claim_token uuid, p_status text, p_error_safe text default null`.
- How to reproduce or confirm: as for S004, with the edit above.
- Impact: A regression of this shape would show up as alert mail stuck in `processing` and re-sent after the lease, with CI green. Today the handler is correct.
- Confidence: confirmed
- Suggested fix: Direction only: assert one `p_claim_token: claimToken` inside each of the four RPC calls, or compare the token count with the number of calls.
- Live step implied: none
- Fixed since the pinned commit: no. Test and handler are byte-identical in the current tree (50a2241); the four token lines are `operations-alert-dispatch/index.ts:221,249,268,279`.

### F-EFN-01-S006 `emailTestConfigWiring.test.ts` forbids raw config fields but omits `pub.reply_to`, which the pinned handler passes to the SMTP client unvalidated

- Severity: low
- Aspect: X10 Input handling; X12 Tests
- Where: `supabase/functions/_shared/emailTestConfigWiring.test.ts:80-95`; `supabase/functions/email-test-config/index.ts:79` and `:94` (pinned)
- Effective: yes at the pinned commit; no in the current tree
- What is wrong: The test is titled "connects only to the validated target, never to raw config fields" and lists six forbidden raw reads (`pub.host`, `pub.port`, `pub.secure`, `pub.username`, `pub.from_email`, `pub.from_name`). The handler's `test_send` branch also reads `str(pub.reply_to).trim()` and gives it to `client.send({ replyTo })`, a header value taken straight from `integration_settings.public_config`. The SMTP guard validated every other field and not this one.
- Evidence: pinned `email-test-config/index.ts:79` `const replyTo = str(pub.reply_to).trim();` and `:94` `replyTo: replyTo || undefined,`. Current tree: `email-test-config/index.ts:93` `replyTo: target.replyTo || undefined,` with validation at `_shared/smtpTarget.ts:123-126` and `:149-154` (`senderFieldsValid`, reason `SMTP_SENDER_INVALID`), and the current test adds `expect(branch).toContain('replyTo: target.replyTo');` and `'pub.reply_to'` to the forbidden list. Whether denomailer 1.6.0 strips line breaks from a Reply-To value was not examined, so header injection is not confirmed.
- How to reproduce or confirm: diff the test and the handler between the pinned and current trees; the hunks are the three lines above.
- Impact: At the pinned commit, a value an AAL2 administrator stored as `reply_to` reaches the outgoing test message unchecked. The writer is already an administrator, so this is hardening rather than an escalation.
- Confidence: confirmed for the test gap; suspected for any injection effect
- Suggested fix: Already made in the current tree.
- Live step implied: none for the repository; the function would need a redeploy to carry the fix (CLAUDE.md section 5), which cannot be read from source.
- Fixed since the pinned commit: yes. `email-test-config/index.ts:93`, `_shared/smtpTarget.ts:149-154`, `_shared/emailTestConfigWiring.test.ts:85-86,94`.

### F-EFN-01-S007 `pushReadyCopyWiring.test.ts` is titled "and only for ready" but asserts nothing about "only", and the handler has since gone past it

- Severity: low
- Aspect: X12 Tests; X08 Notifications
- Where: `supabase/functions/_shared/pushReadyCopyWiring.test.ts:52-56`
- Effective: yes
- What is wrong: The test `selects delivery copy for ready, and only for ready` has two `toContain` assertions: that the source contains `status === 'ready' && order.order_type === 'delivery'` and `READY_DELIVERY_COPY`. Neither proves exclusivity. The header (lines 4-23) presents the file as the thing that makes a rewrite of live customer messaging "look at this file and decide deliberately", but a second fulfilment branch does not trip it.
- Evidence: With the current tree's `push-dispatch/index.ts` copied into the scratch run, the pinned `pushReadyCopyWiring.test.ts` passes 5 of 5. That handler selects copy for `delivered` as well (`push-dispatch/index.ts:512-514`, `status === 'delivered' && order.order_type === 'pickup'`, introduced as `DELIVERED_PICKUP_COPY`). Mutant M5 (a plain rename of the condition) is killed only because the exact `toContain` string disappears.
- How to reproduce or confirm: scratch copy of the pinned tests with `auditcur3`'s `push-dispatch/index.ts` swapped in; run vitest on the file.
- Impact: The title now states something false about the current handler, and the file would not have flagged the change. Customer copy for `delivered` is live messaging (CLAUDE.md section 7), so an unflagged addition is the case the file exists to catch. The behaviour added is reviewed elsewhere; this finding is about the guard.
- Confidence: confirmed
- Suggested fix: Direction only: assert the set of statuses that have a fulfilment-specific branch, or rename the test to say what it checks.
- Live step implied: none
- Fixed since the pinned commit: no. The test is byte-identical in the current tree (50a2241), same title at line 52, while the handler now has two such branches.

### F-EFN-01-S008 Comments in `push-dispatch` still say a retried `order_status` can never reach a device twice, and `pushDispatchTimeoutWiring.test.ts` pins the behaviour that makes that untrue

- Severity: low
- Aspect: X08 Notifications; X17 Documentation truth
- Where: `supabase/functions/_shared/pushDispatchTimeoutWiring.test.ts:146-156` (pins `failed` + reclaim for `order_status`); `supabase/functions/push-dispatch/index.ts:374-377` and `:464-466` (stale comments); `:59-64` (the file's own caveat)
- Effective: yes
- What is wrong: Since the 10-second Expo timeout (`EXPO_SEND_TIMEOUT_MS`), a timed-out or body-stalled request counts its whole chunk as failed (index.ts:238-241), though Expo may have accepted it. For `order_status`, zero sends means `send_status = 'failed'`, which the bounded reclaim (up to 5 attempts) re-sends. The header at index.ts:59-64 admits this ("'failed' here means 'not confirmed', not 'not delivered'"). Two comments inside the handler were not updated and still assert the opposite: "only TOTAL failures are retryable, so no device can ever receive the same status twice" and "zero deliveries -> 'failed' (safe to retry: nobody received anything)". The `pos_sync` path was deliberately made at-most-once for exactly this reason (test lines 133-144); `order_status` was left at-least-once, and the test pins that without saying the two now differ on purpose.
- Evidence: pinned `push-dispatch/index.ts:376-377` "only TOTAL failures are retryable, so no device can ever receive the same status twice"; `:466` "zero deliveries → 'failed' (safe to retry: nobody received anything)"; `:59-61` "order_status records 'failed' (reclaimable within MAX_SEND_ATTEMPTS)"; test :146-156 asserts `".lt('attempt_count', MAX_SEND_ATTEMPTS)"` is present in the block.
- How to reproduce or confirm: read the four locations together. Whether a second `order_status` call for the same status ever happens in production was not traced: a search of `supabase/functions` found no caller of the action other than a comment in `order-intake`, and the console code that calls it was not located.
- Impact: A customer on a live channel could get the same "preparing" or "ready" push up to five times only if a timed-out send was accepted by Expo and the same status is dispatched again. The two comments would lead a maintainer to treat a retry as safe. Likelihood is low and unproven.
- Confidence: likely for the false comments; suspected for any duplicate delivery
- Suggested fix: Direction only: correct the two comments to the header's wording; decide and record whether `order_status` should be at-most-once like `pos_sync` after a timeout, and pin the choice in the test.
- Live step implied: none for comments; a behaviour change would be a function deploy under CLAUDE.md section 5.
- Fixed since the pinned commit: no. The comments are at `push-dispatch/index.ts:425` and `:520` in the current tree (50a2241), unchanged in wording.
