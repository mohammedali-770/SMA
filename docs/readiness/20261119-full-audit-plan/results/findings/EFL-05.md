# EFL-05 findings: Lazywait Edge Functions and order intake

Package files, read in full from disk at the pinned tree:

- `supabase/functions/lazywait-catalog/index.ts` 1-128
- `supabase/functions/lazywait-sync/index.ts` 1-280, 281-560, 561-828
- `supabase/functions/lazywait-webhook/index.ts` 1-110
- `supabase/functions/order-intake/index.ts` 1-250, 251-484

Method. Lenses §5.1 on every line and §5.4 (POS). Read for context, not
audited here: `supabase/config.toml` (verify_jwt rows), `_shared/secrets.ts`,
`_shared/cors.ts`, `_shared/syncLog.ts`, `_shared/posPaidFlag.ts`,
`push-dispatch/index.ts:138-185` and `:553-690`, and the function definitions
of `claim_lazywait_sync_batch`, `claim_lazywait_sync_one`,
`reap_stale_lazywait_syncs`, `begin_lazywait_create_attempt`,
`record_lazywait_sync`, `pos_sync_status_matches`,
`normalize_manual_pos_sync_notification`, `lazywait_requeue_eligibility`,
`customer_manual_pos_resend_eligibility` and `order_integrity_watchdog`, read
with `pg_get_functiondef` from the local chain template (read only).

Executed, local only:

- `npx vitest run` over the ten suites that read these files
  (`adminAuthWiring`, `lazywaitBaseUrlWiring`, `lazywaitCancelledGate`,
  `lazywaitGateLogWiring`, `lazywaitOrderPayments`, `orderIntakeSyncWiring`,
  `webhookReliabilityWiring`, `restNoSupabaseJs`, `rest`, `functionRegion`):
  10 files, 157 tests, all passed.
- A scratch vitest probe outside the repository that drives the real
  `lazywait-sync` handler through `_shared/__fixtures__/handlerFakes.ts`, with
  one table's read made to return `{ data: null, error }` (F-EFL-05-001).
- A clone `audit_efl_05_1` of `sma_chain_template`: one synthetic order, the
  worker's 429 patch through `record_lazywait_sync`, all inside a transaction
  that was rolled back (F-EFL-05-003). The clone was dropped afterwards.

Checked and found true: the sync secret compare is constant-time and fails
closed (`lazywait-sync/index.ts:42-52`); the base URL is resolved fail-closed
before the reaper and the claim (`:64-68`); the `order_payments` line is built
only when `posIsPaidFlag` returns true, which needs an online order marked paid
and a `payment_records` row with `status = 'paid'` and a lookup that did not
fail (`:241-250`, `posPaidFlag.ts:48-54`, `:119`); the one-time resend without
it fires only on `res.status === 400` (`:545`); order-intake runs both
customer-facing calls as the caller and derives the kicked order id from
`place_customer_order`'s return (`order-intake/index.ts:308-328`, `:382`,
`:421-426`); the catalog gate uses `is_admin()` (role and AAL2) through the
caller's client (`lazywait-catalog/index.ts:36-39`). No payment function code
is in this package.

Nothing live was touched. No critical or high findings.

### F-EFL-05-001 A failed branch or order-items read blocks the order permanently under a false reason

- Severity: medium
- Aspect: failure, correctness, tests
- Where: `supabase/functions/lazywait-sync/index.ts:235-237`, `:256`, `:336`, `:376-384`
- Effective: yes
- What is wrong: the worker destructures only `data` from the `branches` and `order_items` reads and never looks at `error`. A read that fails (statement timeout, network fault, schema drift) yields `null`, the builder then refuses the order as `no_items` or `missing_branch_mapping`, and the order is written `blocked` with that reason. Nothing is sent, nothing is retried automatically, and the reason given to operators names a mapping problem that does not exist.
- Evidence: `:235-237` `const [{ data: branch }, { data: items }, profileRow, capturedPaymentRead] = await Promise.all([ admin.from('branches')…, admin.from('order_items').select(ORDER_ITEM_SELECT)…`; `:256` `mapOrderItemRows((items ?? []) …)`; `:376-383` `if (!built.ok) { … lazywait_sync_state: 'blocked', sync_blocked_reason: built.blockedReason …`. The fourth read's error is checked (`:249` `lookupFailed: Boolean(capturedPaymentRead.error)`), so the pattern is known in this file. Probe output, real handler, one read failing: `{"failTable":"order_items","creates":0,…"blocked":1,…"p_patch":{"lazywait_sync_state":"blocked","sync_blocked_reason":"no_items"…}` and `{"failTable":"branches","creates":0,…"sync_blocked_reason":"missing_branch_mapping"…}`; control with no failure: `"creates":1,…"synced":1`. `CLAUDE.md` §8 records the same mechanism for a rejected select ("the handler does not check that error, so every order would have been blocked from the kitchen under a misleading `no_items` reason") as a deploy-order trap; the code still has it.
- How to reproduce or confirm: run a vitest file that mocks `supabaseClient.ts` so `adminClient().from('order_items')` resolves `{ data: null, error: { message: 'x' } }` and otherwise delegates to `handlerFakes.ts`; POST the handler with the trigger secret; read `record_lazywait_sync` from `rpcLog`.
- Impact: an order the kitchen could have received does not reach it. Operators are alerted (watchdog R12 covers unpaid `blocked` orders after 15 minutes) and the customer may resend from the app (`customer_manual_pos_resend_eligibility` allows `blocked`), but the false reason sends whoever investigates to the menu mappings, and `lazywait_requeue_eligibility` refuses an admin requeue once the 10-minute deadline has passed. No push tells the customer anything (F-EFL-05-002). The read-error path has no test: the handler fakes cannot return an error from a table read.
- Confidence: confirmed by execution of the real handler with an injected error; how often PostgREST reads fail in production is unknown.
- Suggested fix: treat an error from either read as proven-not-sent and route it to the same path as the catch block's pre-send branch, or leave the row `syncing` for the reaper, never to `blocked`; add a fake that can fail a table read and a test for it.
- Live step implied: a `lazywait-sync` deploy (§5).

### F-EFL-05-002 A pre-send block sends the customer no message, while a POS refusal does

- Severity: low
- Aspect: failure, customer messaging
- Where: `supabase/functions/lazywait-sync/index.ts:376-384` against `:661-674`; `order-intake/index.ts:401-409`
- Effective: yes
- What is wrong: when the payload cannot be built (unsupported type, missing delivery address, missing branch or item mapping, no items, add-on price above line price) the worker records `blocked` with no `p_notify_status`, so `record_lazywait_sync` enqueues nothing. The terminal POS-refusal branch, which also ends `blocked`, passes `p_notify_status: 'pos_failed'`. Order-intake's comment says the POS outcome "now owns the customer's first message" and lists four outcomes; this fifth one has none.
- Evidence: `:378-383` patch and log only, no notify argument; `:673` `p_error: outcome.reason, p_notify_status: 'pos_failed'`. `record_lazywait_sync` inserts into `notification_log` only `if v_effective_notify is not null` (chain definition). `order-intake/index.ts:390-391` "NO 'order received' push is sent from here".
- How to reproduce or confirm: the F-EFL-05-001 probe's `recorded` rows for both blocked cases carry no `p_notify_status`.
- Impact: since 2026-08-27 a customer whose order is blocked before sending receives no push at all; the in-app receipt shows the state if they open it.
- Confidence: confirmed from the code; whether silence is intended for mapping blocks is not stated anywhere found.
- Suggested fix: pass `pos_failed` on the pre-send block too, or record why not.
- Live step implied: a `lazywait-sync` deploy (§5); it changes live customer messaging (§7).

### F-EFL-05-003 Comments describe automatic retry with backoff and a "retrying" push that the database turns off

- Severity: low
- Aspect: truth of comments, dead code
- Where: `supabase/functions/lazywait-sync/index.ts:20-21`, `:116-119`, `:130-133`, `:603`, `:629`, `:635-636`; `supabase/functions/order-intake/index.ts:407`
- Effective: yes (comments on running code; `:629`'s value is overwritten)
- What is wrong: since the 2026-08-13 migration `…_manual_only_pos_resend` a `failed` row is inert: the BEFORE trigger `aa_normalize_known_pos_failure_for_manual_resend` nulls `sync_next_attempt_at` for `failed`, `dead_letter` and `blocked`, both claim RPCs take only `pending`, and `normalize_manual_pos_sync_notification` rewrites a `pos_retrying` event to `pos_failed`. The worker still says a failure "is retried with backoff", labels the 429 branch "Bounded auto-retry", writes a next-attempt time, and says the customer is told "we're retrying". Separately, `:130-133` says a cash order stuck in `syncing` "is invisible to the watchdog too"; rule R12 `UNPAID_ORDER_NOT_SYNCED` covers unpaid orders in `syncing` and `blocked`.
- Evidence: `:603` "SAFE RETRY: explicit not-processed (429). Bounded auto-retry"; `:635` "First safe retryable failure -> \"we're retrying\""; `order-intake/index.ts:407` "retryable failure -> pos_retrying \"we are retrying, do not reorder\"". On the clone, after `record_lazywait_sync(…'failed', 'sync_next_attempt_at', now()+1 min …, 'pos_retrying')`: `failed | (null) | t`; `pos_sync_status_matches('pos_retrying', …)` = `f`; `notification_log` row `pending | pos_failed`; `claim_lazywait_sync_batch(10)` returned 0 rows for it. Watchdog definition: `and o.lazywait_sync_state in ('syncing','blocked')` under `R12 UNPAID_ORDER_NOT_SYNCED`.
- How to reproduce or confirm: the transaction above on a clone of `sma_chain_template`, rolled back.
- Impact: none at runtime; behaviour is coherent (customer is told "not confirmed" and can resend). A maintainer reading the worker would believe a 429 retries itself and might "fix" the claim filter that `:173-176` warns against restoring.
- Confidence: confirmed by execution on the local chain.
- Suggested fix: rewrite the comments to the manual-only model; drop the dead next-attempt write or say it is overwritten.
- Live step implied: none for comments; a deploy only if code changes.

### F-EFL-05-004 The one-time resend after a 400 skips the deadline checks that guard the first send

- Severity: low
- Aspect: correctness, time
- Where: `supabase/functions/lazywait-sync/index.ts:392-393`, `:507-524`, `:545-551`
- Effective: yes
- What is wrong: the comment states "no Create Order may begin after pos_sync_deadline_at"; the RPC gate and a local clock check enforce that before the first POST. The second POST (sent when the first, carrying `order_payments`, returns 400) is issued with neither check, after a first call that may itself have taken up to its 15 s timeout.
- Evidence: `:510` `if (deadlineMsGuard != null && Date.now() >= deadlineMsGuard) {` precedes only the first `lazywaitFetch` (`:542`); `:545-550` `if (orderPayments && res.status === 400) { … res = await lazywaitFetch(…'/pos/orders/create'…` with no clock test between.
- How to reproduce or confirm: in `lazywaitOrderPayments.test.ts`'s harness, set `pos_sync_deadline_at` a few milliseconds ahead and delay the first 400 reply past it; two creates are recorded.
- Impact: a ticket can begin after the absolute deadline by at most one Create Order duration; only paid card orders carry `order_payments`.
- Confidence: confirmed from the code; not executed.
- Suggested fix: re-run the local deadline guard before the resend.
- Live step implied: a `lazywait-sync` deploy (§5).

### F-EFL-05-005 The webhook handles every event the same way, with no replay or ordering check, while its comments describe per-event handling

- Severity: low
- Aspect: truth of comments, authorization, concurrency
- Where: `supabase/functions/lazywait-webhook/index.ts:12-13`, `:67-69`, `:83-88`, `:108`
- Effective: yes
- What is wrong: the header says unknown events are verified, logged and accepted, and `:108` says "Known events get status handling above". The handler never reads `event` except to log it: any signed body with an `order_status_id` overwrites `orders.lazywait_status`. There is no timestamp, nonce or event id, so a captured signed callback can be replayed indefinitely, and an older callback that arrives late overwrites a newer status.
- Evidence: `:50` `const event = req.headers.get('x-lazywait-event') ?? 'unknown';` is used only at `:98` and `:109`; `:84-86` `.update({ lazywait_status: posStatus, … }).eq('id', localOrderId)` with no event or ordering condition. `docs/LAZYWAIT.md:1113-1117` repeats the per-event claim.
- How to reproduce or confirm: read the handler; send two signed bodies for one ref with different `order_status_id` in reverse order to a local run; the last one wins.
- Impact: `lazywait_status` is read only by `admin_list_orders` and `admin_list_orders_with_items` (and written by `record_lazywait_sync`) in the chain, so a stale or replayed value misleads staff, not customers. A replay needs a previously captured signed request.
- Confidence: confirmed from the code; whether Lazywait sends an event id or timestamp is unknown (not in `docs/integrations/Lazywait_API_Reference.md`).
- Suggested fix: correct the comments; if Lazywait supplies a timestamp or event id, reject stale or repeated ones.
- Live step implied: a `lazywait-webhook` deploy (§5) for a code change.

### F-EFL-05-006 The catalog pull ignores its prune and log write results, and two concurrent pulls can empty an entity

- Severity: low
- Aspect: failure, concurrency
- Where: `supabase/functions/lazywait-catalog/index.ts:95-106`, `:114-117`
- Effective: yes
- What is wrong: the prune `delete … lt('pulled_at', pulledAt)` and the `lazywait_catalog_pulls` insert are awaited without reading `error`, so a failed prune leaves removed POS items cached while the run reports `success`, and a failed log insert is invisible. Each run stamps its own `pulledAt` and prunes everything older; if two pulls interleave (run B upserts, run A then re-upserts the same rows with its older stamp, run B prunes), B deletes the rows A just wrote and the entity's cache is empty until the next pull.
- Evidence: `:105-106` `await admin.from('lazywait_catalog_items').delete().eq('entity_type', ep.entity).lt('pulled_at', pulledAt);`; `:117` `await admin.from('lazywait_catalog_pulls').insert({ status, counts, errors });` with no destructuring; `:114-115` status depends only on `errors`.
- How to reproduce or confirm: read the handler; the interleaving needs two admin pulls within one run's duration.
- Impact: the admin mapping screen shows stale or missing catalog rows until the next pull; no order path reads this cache directly as far as this package shows.
- Confidence: confirmed from the code; the concurrency case is reasoned, not executed.
- Suggested fix: check both results and add them to `errors`; prune by a per-run id rather than a timestamp, or serialise pulls.
- Live step implied: a `lazywait-catalog` deploy (§5).

### F-EFL-05-007 The CRM link takes the first result of a free-text phone search and keeps it on the profile

- Severity: low
- Aspect: data, correctness
- Where: `supabase/functions/lazywait-sync/index.ts:292-303`, `:310-320`
- Effective: yes
- What is wrong: the worker searches `/crm/customers/search?query=<phone>`, takes `crm.data[0]` without checking that its phone equals the customer's, writes that id to `profiles.lazywait_customer_id`, and sends it as `customer_id` on later tickets. If the vendor search is substring or fuzzy, another person's CRM record can be linked to this customer.
- Evidence: `:298` `const match = Array.isArray(crm.data) ? crm.data[0] : null;` and `:300` `.update({ lazywait_customer_id: match.id }).eq('id', customerId)`. `/crm/customers/search` does not appear in the endpoint table of `docs/integrations/Lazywait_API_Reference.md` (searched for `crm/customers/search`: no hit; the same search pattern style finds `/pos/orders/search` at line 43).
- How to reproduce or confirm: needs the vendor's search semantics; not reproducible locally.
- Impact: a POS ticket attributed to the wrong CRM customer. The comments at `:271-273` say the link has never been set for any profile, so nothing is affected today.
- Confidence: suspected; settled by the vendor's definition of the search or by comparing the returned record's phone.
- Suggested fix: accept a match only when its normalised phone equals the customer's.
- Live step implied: a `lazywait-sync` deploy (§5).

### F-EFL-05-008 A JSON `null` body crashes order-intake and the webhook with an unhandled TypeError

- Severity: info
- Aspect: inputs
- Where: `supabase/functions/order-intake/index.ts:215-216`, `:312`; `supabase/functions/lazywait-webhook/index.ts:65-67`
- Effective: yes
- What is wrong: `req.json()` / `JSON.parse` accept `null`, after which `body.branchId` and `payload.order` throw. The runtime answers 500 instead of the 400 the code intends.
- Evidence: `order-intake/index.ts:216` `try { body = await req.json(); } catch { return json({ error: 'Invalid JSON body' }, 400); }` then `:312` `p_branch_id: body.branchId`; webhook `:66-67` `payload = JSON.parse(rawBody) …; const order = ((payload.order ?? payload) …`.
- How to reproduce or confirm: `node -e "const b = JSON.parse('null'); b.branchId"` throws `TypeError: Cannot read properties of null`.
- Impact: none beyond the status code: no order is placed; the webhook case needs a valid signature.
- Confidence: confirmed.
- Suggested fix: reject a non-object body with 400.
- Live step implied: deploys only if changed.

### F-EFL-05-009 The webhook bumps `orders.updated_at`, the reaper's staleness clock, and runs while the integration is disabled

- Severity: info
- Aspect: concurrency, configuration
- Where: `supabase/functions/lazywait-webhook/index.ts:45-47`, `:84-86`
- Effective: yes
- What is wrong: every matched callback sets `updated_at = now()`; `reap_stale_lazywait_syncs` selects `syncing` rows by `o.updated_at < v_cutoff`, so callbacks for a ref-bearing row left `syncing` keep deferring its recovery. The handler also never checks `cfg.enabled`, unlike `lazywait-sync:35`.
- Evidence: `:85` `.update({ lazywait_status: posStatus, updated_at: new Date().toISOString() })`; chain reaper "where o.lazywait_sync_state = 'syncing' and o.updated_at < v_cutoff".
- How to reproduce or confirm: read both definitions.
- Impact: delayed recovery only for a row whose ref was stored but whose finalise failed; rare.
- Confidence: confirmed from the code.
- Suggested fix: stop writing `updated_at` here, or give the reaper its own timestamp.
- Live step implied: none unless changed.

### F-EFL-05-010 An `order_cancelled` gate result is counted and logged as "not ready"

- Severity: info
- Aspect: truth of comments, observability
- Where: `supabase/functions/lazywait-sync/index.ts:488-499`
- Effective: yes
- What is wrong: `begin_lazywait_create_attempt` returns `order_cancelled` after itself writing `blocked` and a sync-log row. The worker has no branch for it, so it counts a `skipped`, logs `outcome: 'not_ready'`, and the comment lists only `invalid_state` / `not_found` as reasons for this branch.
- Evidence: chain definition `return 'order_cancelled';`; worker `:488` `if (gateStatus !== 'ready_to_send') { // 'invalid_state' / 'not_found' / anything unexpected`.
- How to reproduce or confirm: `lazywaitCancelledGate.test.ts` drives this path.
- Impact: the run summary under-reports blocks; the order itself is handled correctly by the RPC.
- Confidence: confirmed.
- Suggested fix: name the case and count it as blocked.
- Live step implied: none unless changed.
