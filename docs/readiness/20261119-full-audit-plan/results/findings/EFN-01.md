# EFN-01 findings: admin push decisions and the push/alert wiring tests

Package files, all read in full from disk (blobs recomputed with
`git hash-object`, all equal to `ledger.tsv`): `_shared/adminPush.ts` (1-357),
`_shared/adminPush.test.ts` (1-250, 251-496), `_shared/adminPushWiring.test.ts`
(1-220, 221-431), `_shared/alertDispatchWiring.test.ts` (1-228),
`_shared/emailTestConfigWiring.test.ts` (1-129),
`_shared/pushDispatchTimeoutWiring.test.ts` (1-157),
`_shared/pushPosSyncCancelled.test.ts` (1-217) and
`_shared/pushReadyCopyWiring.test.ts` (1-81).

Only `adminPush.ts` is product code. The other seven are tests: four of them
read handler source as text, and one (`pushPosSyncCancelled.test.ts`) runs the
real `push-dispatch` handler. For each test, the question was whether it can
fail when the code it names is wrong.

Method. Lenses §5.1 on every line, and §5.4 (push and alerts). Local only:

- `npx vitest run` on the seven test files: 7 files, 199 tests, all pass.
- Each wiring assertion checked against the handler it reads:
  `admin-push-dispatch/index.ts`, `operations-alert-dispatch/index.ts`,
  `email-test-config/index.ts` and `push-dispatch/index.ts` (owned by EFN-02
  and EFN-03; read only far enough to confirm what each assertion matches),
  plus `public/sw.js`, `_shared/publicHost.ts`, `_shared/webPush.ts` and both
  admin-push migrations.
- A Node probe (`--experimental-strip-types`) of `adminPush.ts` for endpoint
  edge cases and the queue-row size (F-EFN-01-002).
- A Node replica of `alertDispatchWiring.test.ts`'s `code()` run on a mutated
  copy of the handler, held in scratch (F-EFN-01-003).
- A scratch Vitest file, outside the repository, that loads
  `admin-push-dispatch` through `__fixtures__/handlerFakes.ts` (F-EFN-01-005).
- One clone of `sma_chain_template` (`audit_efn_01_1`, dropped afterwards) to
  read the name-column types, the `notification_log` status constraint, and
  the bodies of `save_admin_push_subscription` and
  `validate_pos_sync_notification_before_send`.

What held, so later packages need not repeat it:

- `scopeFor('admin')` is `self` and every other caller is `all`
  (`adminPush.ts:35-37`). The handler derives scope only from it, filters on
  `admin_id = callerId` and refuses a null `callerId`
  (`admin-push-dispatch/index.ts:253-262`). The target-endpoint filter is
  ANDed with the scope.
- `refusePushEndpoint` (`adminPush.ts:308-326`) checks, in this order: https,
  no userinfo, no explicit port (`:443` normalises to empty), a lexically public
  host, then a suffix allowlist with a dot boundary (`publicHost.ts:82`). Probed:
  upper case, an empty userinfo `@` and a backslash-path trick all parse to the
  real push host, and a full-width-dot IDN look-alike is refused. A blank
  operator list falls back to the default list (`:273-276`). Weakness, by design
  and documented: an operator list such as `com` admits every `.com` host. That
  is operator configuration, not a code defect.
- Only 404 and 410 delete a subscription (`webPush.ts:415-417`). Status 0, 3xx,
  401 and 403 count as failures, and pruning starts at 20 consecutive failures.
- The direct-request size check (`adminPush.ts:186-189`) measures both
  languages at a 13-digit `at`. TTL is not range-checked here (`ttl: -5` parses
  to -5), but `webPush.ts:397` clamps it to 0-86400.
- The `sw.js` contract test executes `buildPayload` and compares its keys with
  every `payload.<key>` that `public/sw.js:95-111` reads: title, body, url, lang,
  dir, tag and at.
- The claim-RPC column test (`adminPushWiring.test.ts:358-380`) parses the only
  `returns table` in the `admin_push_closure_notifications` migration (dated 2026-09-28)
  (line 419), so it compares against the right function.
- The CLAUDE.md §7 claim that `adminPushWiring.test.ts` fails if the handler
  names `push_devices` or `promos_enabled` holds (`:57-63`, comments stripped).

No critical or high findings.

### F-EFN-01-001 `adminPush.test.ts` imports two bindings twice, which is a type error and an ES syntax error that only Vitest tolerates

- Severity: low
- Aspect: tests, correctness
- Where: supabase/functions/\_shared/adminPush.test.ts:10-14
- Effective: yes
- What is wrong: The import list names `mayDrainQueue` and `parseDispatchMode`
  twice: lines 10-11 and again at 13-14. Duplicate import bindings are an
  early `SyntaxError` under the ECMAScript module rules and `TS2300` in
  TypeScript. The suite runs only because Vitest's transform drops the
  duplicate. No gate type-checks this file: `tsconfig.json:21-22` includes
  `src` and excludes `supabase/functions`, and CI's Deno check covers only
  `supabase/functions/*/index.ts` (`.github/workflows/production-gates.yml:113`).
  The duplicate arrived in #399 (`68daf1f`).
- Evidence: lines 10-14 read `mayDrainQueue,` / `parseDispatchMode,` /
  `parseNotificationRequest,` / `mayDrainQueue,` / `parseDispatchMode,`.
  Running `npx tsc --noEmit --strict --allowImportingTsExtensions --moduleResolution bundler --module esnext --target es2022 --skipLibCheck --types node supabase/functions/_shared/adminPush.test.ts`
  gives four lines, all `error TS2300: Duplicate identifier` for those two
  names, and no other error. A Node control file with `import { a, a } from "./m.mjs"`
  fails with `SyntaxError: Identifier 'a' has already been declared`.
- How to reproduce or confirm: run the `tsc` command above, or run the file
  under `deno test`.
- Impact: none at runtime. The suite would fail to load under any runner that
  follows the specification (Deno, Node's own test runner, a future Vitest
  transform). It also shows that the test tree is not type-checked at all, so
  type errors in other tests go unnoticed in the same way.
- Confidence: confirmed (tsc output and the Node control).
- Suggested fix: delete lines 13-14, and consider a `tsc --noEmit` gate over
  `supabase/functions/**/*.test.ts`.
- Live step implied: none.

### F-EFN-01-002 Queued closure notices skip the payload size check, so an oversized one fails on every device and counts towards pruning every admin's subscription

- Severity: low
- Aspect: correctness, failure, inputs
- Where: supabase/functions/\_shared/adminPush.ts:85-95 (`requestFromQueueRow`),
  :186-189 (the only size check, inside `parseNotificationRequest`);
  consumer `supabase/functions/admin-push-dispatch/index.ts:439`; copy composed
  by `public.admin_push_availability_copy` and
  `public.admin_push_delivery_copy` in
  the `admin_push_closure_notifications` migration (dated 2026-09-28), lines 196-302
- Effective: yes
- What is wrong: The comment at `:75-77` says both modes "share one send path".
  They share the send, but only a direct request is measured against
  `MAX_PLAINTEXT_BYTES`. A queued row is mapped straight into a request. Its copy
  concatenates branch, product and variant names, and those are unbounded
  `text` columns: on the clone, `information_schema.columns` shows
  `name_ar`/`name_en` as `text` with no length on `products`,
  `product_variants` and `branches`, and none of those tables has a CHECK on a
  name. When the copy is too long, `encryptPayload` throws inside the handler's
  `try` (`admin-push-dispatch/index.ts:329-348`). The handler records status 0,
  so every subscription in scope gets `failure_count + 1`. The claim RPC allows
  3 attempts (`p_max_attempts integer default 3`, migration line 417), so one
  such notice adds up to 3 to every admin's count. The row is then finalized
  with "no subscription accepted the notification", which blames the push
  services.
- Evidence: a Node probe built the row a 2,000-character Arabic product name
  would give
  (`body_ar = 'تم إغلاق «' + name + '» لمدة ساعة.'`) and ran
  `requestFromQueueRow` then `buildPayload(…, 'ar', Date.now())`. It printed
  `queue payload bytes 4160 limit 3993 direct parse ok? false`. Calling
  `encryptPayload` on it printed
  `encrypt threw: web push: payload is 4160 bytes, over the 3993-byte limit`.
  The same text sent as a direct request is refused with a 400.
- How to reproduce or confirm: on a local clone, set a product's `name_ar` to
  2,000 characters, close it at a branch, and inspect the `admin_push_outbox`
  row's `body_ar` byte length. Then run the probe above on that row.
- Impact: admins only. That closure notice never arrives. Since successes reset
  the count, pruning needs about seven such notices with no successful send
  between them. A pruned admin then stops getting closure notices with no sign
  of it, and only re-enabling the bell restores them. Product names that long
  are unrealistic, so the risk is small.
- Confidence: confirmed for the mechanism (probe). The threshold arithmetic is
  read from the code and was not executed end to end.
- Suggested fix: run the queued request through the same byte measurement and
  truncate the body in SQL or in `requestFromQueueRow`. Treat a size refusal as
  a row error, not a device failure.
- Live step implied: an Edge Function deploy of `admin-push-dispatch`, or a
  migration if the copy is truncated in SQL.

### F-EFN-01-003 The "fences every completion write" test in `alertDispatchWiring.test.ts` passes when a completion write drops its token

- Severity: low
- Aspect: tests, concurrency and idempotency
- Where: supabase/functions/\_shared/alertDispatchWiring.test.ts:77-89; handler
  supabase/functions/operations-alert-dispatch/index.ts:220-281
- Effective: yes
- What is wrong: The loop at `:81-85` only asserts `call.length > 0` for lines
  already selected by a non-empty regex, so it can never fail. The real check
  is `p_claim_token: claimToken` occurring at least 3 times (`:88`). The handler
  has 4 occurrences: the claim at `:221`, the release at `:249`, and two
  finalizes at `:268` and `:279`. Dropping the token from any one completion
  write leaves 3, and the test still passes. The comment at `:79-80` names
  exactly that regression.
- Evidence: a Node replica of the test's `code()` on the handler with line 279
  (`        p_claim_token: claimToken,`) removed printed
  `orig count 4 mutant count 3 -> test passes on mutant: true`.
- How to reproduce or confirm: copy the handler into scratch, delete line 279,
  then apply the test's comment-strip and its three assertions.
- Impact: none today, because the handler carries the token on every write.
  The guarantee is weaker than the test claims. Whether a dropped token would
  overwrite a newer owner's outcome or simply fail depends on whether the SQL
  functions require the argument (DBM packages). Either way this test would
  not catch it.
- Confidence: confirmed (mutation).
- Suggested fix: match each `finalize_`/`release_` call block and assert the
  token inside each one, or assert the count equals the number of claim plus
  completion calls.
- Live step implied: none.

### F-EFN-01-004 Two assertions in `adminPushWiring.test.ts` cannot fail

- Severity: info
- Aspect: tests
- Where: supabase/functions/\_shared/adminPushWiring.test.ts:334-337, :385-387
- Effective: yes
- What is wrong: (a) `claim` searches for the multi-line spelling
  `rpc(\n    'claim_admin_push_notifications'`. The handler writes it on one
  line (`admin-push-dispatch/index.ts:425`), so `claim` is -1 and
  `claim === -1 || claim > audience` is always true. The ordering is still
  pinned by `:336`, which uses the plain name, so nothing is unguarded. (b) The
  loop at `:385-387` checks that `p_claim_token ` and `p_limit ` appear anywhere
  in the migration, comments included. A renamed SQL argument with an
  unchanged comment would pass. The handler half (`:388-389`) and
  `finalize_…`'s names (`:390-393`) are equally weak on the SQL side.
- Evidence: the Node replica of `code()` printed `claim multi-line index -1`.
- How to reproduce or confirm: evaluate the `indexOf` at `:334` against the
  stripped handler.
- Impact: none beyond false confidence. Line 336 guards (a). The live
  signature of (b) is DBM's to check.
- Confidence: confirmed.
- Suggested fix: delete the dead `claim` expression, and parse the
  `create or replace function … (` argument list instead of searching the
  whole file.
- Live step implied: none.

### F-EFN-01-005 "Vitest cannot load the handler" is stale for `admin-push-dispatch` and `push-dispatch`, so the admin-push access rules are pinned only by source text

- Severity: low
- Aspect: truth of comments, tests, authorization
- Where: supabase/functions/\_shared/adminPush.ts:5-6;
  supabase/functions/\_shared/adminPushWiring.test.ts:12-13;
  supabase/functions/\_shared/pushDispatchTimeoutWiring.test.ts:9-13;
  supabase/functions/\_shared/pushReadyCopyWiring.test.ts:8-12
- Effective: yes
- What is wrong: `adminPush.ts:5-6` says the handler "imports Deno-only modules,
  so CI can never execute it". `adminPushWiring.test.ts:12-13` says "Vitest
  cannot load it and nothing here executes its control flow". The two
  `push-dispatch` tripwires say the same. Since #478 (`0dd6a20`, 2026-11-17),
  `__fixtures__/handlerFakes.ts` stubs `Deno.serve` and `Deno.env` and runs a
  real handler. `pushPosSyncCancelled.test.ts` in this same package does so for
  `push-dispatch`. `admin-push-dispatch` imports only relative `_shared`
  modules (`index.ts:1-20`; no URL or `npm:` import besides
  `supabaseClient.ts`, which the fakes mock), so it can be executed the same
  way. The two SMTP handlers really cannot be loaded, because they import
  `https://deno.land/x/denomailer@1.6.0/mod.ts`, so the headers of
  `alertDispatchWiring.test.ts` and `emailTestConfigWiring.test.ts` are
  correct. As a result, the admin channel's access rules (admin is
  self-scoped, an admin may not drain the queue, a null `callerId` fails
  closed, the scheduler signature fails closed) are proven only by string
  matching. An executable test is possible.
- Evidence: a scratch Vitest file outside the repository mocked
  `supabaseClient.ts`, loaded the handler with
  `loadHandler('admin-push-dispatch', () => import('…/admin-push-dispatch/index.ts'))`
  and sent a service-role `{ mode: 'queue' }` POST. The response was
  `200 {"status":"not_configured","reason":"no VAPID key configured"}`.
- How to reproduce or confirm: as above. Any test using `handlerFakes.ts`
  works.
- Impact: reviewers and later sessions read the headers as a statement that
  behavioural tests are impossible, and do not write them. A source-text check
  can be satisfied by a refactor that keeps the strings and changes the
  control flow. None of these properties is currently broken.
- Confidence: confirmed (the handler executed).
- Suggested fix: correct the four headers, and add executable cases for
  `scopeFor`, queue refusal and the null-`callerId` refusal through
  `handlerFakes.ts`. `.delete()` would need adding to the fake.
- Live step implied: none.

### F-EFN-01-006 The cancelled-order skip for POS pushes is checked before the claim and not again at the pre-send fence, and the test cannot see the gap

- Severity: low
- Aspect: state machines, concurrency, tests, live customer messaging
  (CLAUDE.md §7)
- Where: supabase/functions/\_shared/pushPosSyncCancelled.test.ts:68-73 (the
  pre-send RPC modelled as always current) and :22-26 (the header saying so);
  handler supabase/functions/push-dispatch/index.ts:571-572 (the `orders.status`
  read), :609-615 (the skip), :652-675 (the pre-send fence);
  `public.validate_pos_sync_notification_before_send`
- Effective: yes
- What is wrong: The handler reads `orders.status` once, before the claim. The
  token-fenced pre-send RPC that runs just before the Expo call decides through
  `pos_sync_status_matches(p_status, v_state, v_ref, v_next, v_dead)`, which
  reads the sync state and never `orders.status`. This test header says so
  (`:14-17`, `:22-26`), and the clone body confirms it: the `orders` read at
  body line 16 feeds only the sync-state variables. A cancellation that commits
  after the handler's read (the window spans the claim RPC, the device read and
  the pre-send RPC) still gets "confirmed" or "could not send". The test models
  the pre-send RPC as `ready_to_send` whenever the claim is held (`:68-73`), so
  it covers only a cancellation made before dispatch.
- Evidence: the handler at `:571-572` runs
  `.select('id, customer_id, status').eq('id', orderId)`, then `:609` checks
  `if (order.status === 'cancelled')`. Nothing between `:616` and the send
  re-reads it. On the clone, the body of
  `validate_pos_sync_notification_before_send` mentions `status` only as the
  `notification_log` event status and the `superseded` write (body lines
  23-39).
- How to reproduce or confirm: locally, make the fake
  `validate_pos_sync_notification_before_send` flip the order to `cancelled`
  before it returns `ready_to_send`. The test then sends.
- Impact: in a window of tens of milliseconds, an order cancelled just as its
  POS outcome is dispatched can still get the POS push. This is the same wrong
  message #478 fixed, now only in a narrow race. It reaches real customers.
- Confidence: likely. The mechanism is read from code and SQL. The race was not
  executed.
- Suggested fix: make the pre-send RPC (or `pos_sync_status_matches`'s caller)
  return `superseded` for a cancelled order, so the decision sits inside the
  fence. Add a case to this test where the order is cancelled between claim and
  send.
- Live step implied: a migration for the RPC and an Edge Function deploy if the
  handler changes.
