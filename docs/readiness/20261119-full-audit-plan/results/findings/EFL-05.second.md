# EFL-05 second read: Edge Functions, POS (Lazywait) and order intake

Second, independent read of `lazywait-catalog`, `lazywait-sync`, `lazywait-webhook` and `order-intake` (pinned tree `fe53628`), lenses PLAN 5.1 on every line plus 5.4 (POS). Nothing under `results/` other than the two files written for this read was opened. Current code means the tree at `50a2241`.

Verified clean, so the first reader is not asked to repeat it: the base-URL allowlist (`resolveLazywaitBaseUrl`, HTTPS only, IP literals refused, `lazywait.com` suffix) is applied by `lazywaitFetch` and again before the worker claims anything; the worker's shared-secret gate fails closed and compares in constant time (`timingSafeEqual`, length only is observable); the webhook HMAC check precedes every write; the catalog function gates on `is_admin()` (role and AAL2) through the caller's own client; `order-intake` calls `place_customer_order` as the caller and re-reads as the caller; `order_payments` is attached only when `posIsPaidFlag` returned `true`, and the single re-send fires only on `res.status === 400`; the claim RPCs refuse a cancelled order (`20261012120000` lines 266 and 297) and `begin_lazywait_create_attempt` parks one (`20261015120000`).

### F-EFL-05-S001 A failed item or branch read is discarded and becomes a terminal "blocked" order with a misleading reason

- Severity: medium
- Aspect: X09 Concurrency and reliability; X04 Order lifecycle and POS; X16 Observability
- Where: `supabase/functions/lazywait-sync/index.ts:235-246` (the four reads), `:256` (`items ?? []`), `:336` (`branchId ... ?? null`), `:376-385` (blocked path); `supabase/functions/_shared/lazywait.ts:941-942` (`buildCreateOrderPayload` reasons)
- Effective: yes
- What is wrong: The branch read and the `order_items` read are destructured as `{ data: branch }` and `{ data: items }`, so their `error` is never inspected. A PostgREST error (timeout, 5xx, a column the select no longer matches) yields `data: null`. The order is then built with no branch id and no items, which `buildCreateOrderPayload` refuses with `missing_branch_mapping` or `no_items`, and the worker records that as `blocked`, a terminal state the claim never takes again. The reason shown to the admin is about the order's mapping or contents, not about a failed read.
- Evidence: `index.ts:235` `const [{ data: branch }, { data: items }, profileRow, capturedPaymentRead] = await Promise.all([`; `:256` `mapOrderItemRows((items ?? []) as unknown as ...)`; `lazywait.ts:941-942` `if (!input.branchId) return { ok: false, blockedReason: 'missing_branch_mapping' }; if (!input.items.length) return { ok: false, blockedReason: 'no_items' };`; `:376-384` `if (!built.ok) { summary.blocked++; await admin.rpc('record_lazywait_sync', { ... lazywait_sync_state: 'blocked', sync_blocked_reason: built.blockedReason ... p_log_status: 'skipped' ...` with no `p_notify_status`. The repository already records the consequence for one cause: CLAUDE.md section 8 says that redeploying before a migration "would have made PostgREST reject the select, and the handler does not check that error, so every order would have been blocked from the kitchen under a misleading `no_items` reason". That was fixed by ordering the apply and deploy, not by checking the error. The claim predicate is `lazywait_sync_state = 'pending'` only (`20261012120000:265-266`, trigger `aa_normalize_known_pos_failure_for_manual_resend` clears the schedule), so a blocked row is never retried automatically.
- How to reproduce or confirm: Not executed. On the local harness used by `supabase/functions/_shared/lazywaitOrderPayments.test.ts`, make the fake `order_items` select answer `{ data: null, error: { message: 'x' } }` and observe `lazywait_sync_state = 'blocked'`, `sync_blocked_reason = 'no_items'` and no POST.
- Impact: A transient database read error on one order, or a persistent one (schema drift, a bad deploy) on every order, stops the order from reaching the kitchen. It is recoverable by an admin Retry or a customer resend, but the log and the blocked reason point away from the cause, and no customer message is queued by this call.
- Confidence: likely. The code path is certain; how often a read errors in production is unknown.
- Suggested fix: Treat a read error on the branch or item select like the payment lookup: release the claim to `pending` with a short delay, count no attempt, and log the error text.
- Live step implied: a function deploy (`lazywait-sync`), owner-approved.
- Fixed since the pinned commit: no. Same destructuring at `lazywait-sync/index.ts:270` in the current tree.

### F-EFL-05-S002 The worker's retry and backoff code is dead, and its header and comments still promise automatic retry

- Severity: low
- Aspect: X17 Documentation truth; X20 Dead code and drift; X04 Order lifecycle and POS
- Where: `lazywait-sync/index.ts:19-22` (header), `:603-640` (`safe_retry` branch), `:697-713` (exception before send), `:607` and `:700` (`computePosNextAttempt`); `supabase/migrations/20260813143000_manual_only_pos_resend.sql:25,73-75,226-244`; `docs/LAZYWAIT.md:919-921` at the pinned commit
- Effective: yes
- What is wrong: The header says a failure "is retried with backoff, blocked (config/mapping), or dead-lettered", and the 429 branch is labelled "Bounded auto-retry". Since `20260813143000` the claim selects only `pending`, a BEFORE trigger sets `sync_next_attempt_at` to null for `failed`, `dead_letter` and `blocked`, and a `pos_retrying` notification for such a row is rewritten to `pos_failed`. The `failed` rows that the 429 branch, the exception path and the stale reaper produce are therefore never claimed again. The computed `nextAttemptAtMs` is written and discarded by the database.
- Evidence: `index.ts:603` `// ---- SAFE RETRY: explicit not-processed (429). Bounded auto-retry -----`; `:629` `sync_next_attempt_at: new Date(dec.nextAttemptAtMs as number).toISOString(),`; migration `:74-75` `if new.lazywait_sync_state in ('failed','dead_letter','blocked') then new.sync_next_attempt_at := null;`; `:25` `where lazywait_sync_state = 'pending'`; `:240` rewrites `pos_retrying` to `pos_failed`. The reaper requeues a stale ref-less row to `failed` (`20260721120000:612-618`), so it is inert too.
- How to reproduce or confirm: Read-only. Search all migrations for a statement that sets `lazywait_sync_state = 'pending'` other than the enrol triggers, `confirm_order_payment`, `requeue_lazywait_order` and the customer resend: none re-queues a `failed` row.
- Impact: Behaviour is what the owner chose (manual-only resend), and the customer is told the truth by the rewritten push. The harm is to anyone reading the worker or the pinned doc: they will believe a 429 is retried within the ten-minute window, when it needs a human.
- Confidence: confirmed
- Suggested fix: Remove or relabel the backoff arithmetic and correct the header and the `safe_retry` comment, or restore a real retry for the provably-not-sent cases.
- Live step implied: none for a comment fix; a deploy if code changes.
- Fixed since the pinned commit: partly. `docs/LAZYWAIT.md:962-975` now carries "Correction 2026-11-24: there is no automatic retry"; the code comment and the dead backoff remain (`lazywait-sync/index.ts:683`).

### F-EFL-05-S003 A TEST-mode payment is sent to the POS as an ordinary approved card payment

- Severity: medium
- Aspect: X03 Payments and refunds; X02 Money path
- Where: `lazywait-sync/index.ts:241-245` (select without `mode`), `:532-539`; `supabase/functions/_shared/posPaidFlag.ts:133-136` (`posOrderPayments` entry, `status: 'approved'` at `:136`)
- Effective: yes while the testing-phase switch `PAYMENT_ALLOW_TEST_CHECKOUT` is on; the code path is unconditional
- What is wrong: `posIsPaidFlag` treats any `payment_records` row with status `paid` as certain payment, and `posOrderPayments` builds an approved card line from it. Neither reads `payment_records.mode`. `payment-initiate` and `moyasarVerify` let a listed customer pay a real order with a Moyasar test card when the switch is on, and that settles the order as paid. The POS ticket is then created with `is_paid: true` and an approved VISA, MADA or MASTERCARD payment line for money that never moved.
- Evidence: `index.ts:242` `admin.from('payment_records').select('id, provider_ref, card_scheme, card_last_four, raw')`; `posPaidFlag.ts` entry `status: 'approved'`, `payment_amount: amount`; `payment-initiate/index.ts:422-423` describes the switch and `_shared/moyasarVerify.ts:341-342` `if (attempt.mode !== 'live') { if (!(attempt.mode === 'test' && allowTestModeCheckout())) {` shows test attempts can confirm when it is on.
- How to reproduce or confirm: Read-only. In `lazywaitOrderPayments.test.ts` style, return a paid record with `mode: 'test'` and observe the POST body carries `order_payments[0].names` with no test marking.
- Impact: The branch cannot tell a test payment from a real one on the ticket or the POS list, so a cashier or driver collects nothing. Bounded by who is on the test list and by the switch being on.
- Confidence: confirmed in code; whether the switch is on in Production is unknown to me.
- Suggested fix: Select `mode`, and either refuse `is_paid` for a non-live payment or mark the label unmistakably.
- Live step implied: a function deploy (`lazywait-sync`).
- Fixed since the pinned commit: partly. Current `posPaidFlag.ts:130-160` prefixes the label `TEST - ` and `lazywait-sync/index.ts:277` selects `mode`; `is_paid: true` is still sent for a test payment.

### F-EFL-05-S004 A failed payment lookup sends a card-paid order to the POS as unpaid, with nothing to correct it afterwards

- Severity: medium
- Aspect: X02 Money path; X03 Payments and refunds
- Where: `lazywait-sync/index.ts:241-250`; `posPaidFlag.ts` `posIsPaidFlag` (`lookupFailed` returns `undefined`)
- Effective: yes at the pinned commit
- What is wrong: For an online order the row says is paid, the worker reads the captured payment. If that read returns an error, `posIsPaidFlag` returns `undefined` and the ticket is created without `is_paid`. Create Order has no idempotency key and the update-online-payment call was removed, so the unpaid state is permanent on the branch screen. The header of `posPaidFlag.ts` presents "shown unpaid" as the safe direction.
- Evidence: `index.ts:247-250` `posIsPaidFlag(order, { rows: Array.isArray(capturedPaymentRead.data) ? ... : 0, lookupFailed: Boolean(capturedPaymentRead.error) })`; `posPaidFlag.ts` `if (capturedPayment.lookupFailed || !(capturedPayment.rows > 0)) return undefined;`. The current tree's own comment names the same defect (audit F-D2-001).
- How to reproduce or confirm: Read-only. Return `{ data: null, error: {...} }` for the `payment_records` select in the order-payments test harness and observe a POST with no `is_paid`.
- Impact: A customer who paid by card is shown as unpaid at the till; for delivery a driver may collect again.
- Confidence: confirmed in code; frequency unknown (needs a read error on one query).
- Suggested fix: Defer the handoff on a lookup error, as the current tree does.
- Live step implied: a function deploy (already in the tree).
- Fixed since the pinned commit: yes. `lazywait-sync/index.ts:293` `posPaidLookupMustDefer(...)` releases the claim to `pending` for 30 s; `posPaidFlag.ts:75-80`.

### F-EFL-05-S005 The webhook can be replayed and applied out of order, and a failed write is acknowledged

- Severity: low
- Aspect: X09 Concurrency and reliability; X10 Input handling
- Where: `lazywait-webhook/index.ts:59-63` (signature over body only), `:83-88` (unconditional update), `:104-109` (200 after a failed write)
- Effective: yes
- What is wrong: The signature covers the body alone. There is no timestamp, nonce, event id or monotonic status check, so a captured valid delivery can be replayed at any time, and two events arriving in the wrong order leave the older status in `orders.lazywait_status`. When the lookup or the update errors, the handler logs a `failed` row and still returns 200, so the POS does not redeliver and the status is lost.
- Evidence: `:62` `const valid = await verifyWebhookSignature(candidates, signature, secret);`; `:84-86` `.update({ lazywait_status: posStatus, updated_at: ... }).eq('id', localOrderId)`; `:109` `return json({ status: 'accepted', event, matched: !!localOrderId }, 200);`. The header (lines 36-39) states the 200 is deliberate.
- How to reproduce or confirm: Read-only. Two signed bodies for one `order_ref` with different `order_status_id`, delivered newest first, leave the older value.
- Impact: Small. `lazywait_status` is display only (`src/lib/mappers.ts:275`, the mobile order select); nothing branches on it.
- Confidence: confirmed
- Suggested fix: Record the event time from the payload and ignore an older one; consider a 5xx on a write error since the POS retries on non-2xx.
- Live step implied: a function deploy.
- Fixed since the pinned commit: no (file identical in the current tree).

### F-EFL-05-S006 A signed body that is the JSON literal null makes the webhook throw

- Severity: info
- Aspect: X10 Input handling
- Where: `lazywait-webhook/index.ts:65-67`
- Effective: yes
- What is wrong: `JSON.parse('null')` succeeds, `payload` becomes `null`, and `payload.order` throws a `TypeError` after the signature check. The header says unknown events return 200 and "never throw".
- Evidence: `:66` `try { payload = JSON.parse(rawBody) as Record<string, unknown>; } catch { payload = {}; }` then `:67` `const order = ((payload.order ?? payload) as ...)`. Run locally: `JSON.parse('null').order` raises `TypeError: Cannot read properties of null (reading 'order')`; `[]`, a string, a number and `true` do not throw.
- How to reproduce or confirm: the one-line Node check above, local only.
- Impact: Only the POS can send a validly signed body, so this needs the vendor to emit `null`; the result is a 500 and a redelivery.
- Confidence: confirmed
- Suggested fix: Default a non-object payload to `{}`.
- Live step implied: a function deploy.
- Fixed since the pinned commit: no.

### F-EFL-05-S007 The catalog pull prunes the cache with no sanity bound, and the cache drives the menu "replace" step

- Severity: low
- Aspect: X09 Concurrency and reliability; X02 Money path (menu availability)
- Where: `lazywait-catalog/index.ts:72-107`; `supabase/migrations/20260824120000_product_variants.sql:516-537` (products and categories deactivated when absent from the cache)
- Effective: yes
- What is wrong: After a successful upsert the function deletes every row of that entity with an older `pulled_at`, whatever the size of the response. A response that is truncated, filtered or partly un-normalisable (`normalizeCatalogPayload` drops records that fail extraction without a note) shrinks the cache and reports `success`. The import's REPLACE step then deactivates local products and categories absent from the cache. Separately `counts[ep.key]` is set before the upsert, so a failed upsert still reports a positive count next to its error, and the prune result and the `lazywait_catalog_pulls` insert are not checked. Two overlapping pulls can also wipe an entity: the older pull's upsert resets `pulled_at` after the newer pull's upsert and before its prune.
- Evidence: `:73` `counts[ep.key] = records.length;`; `:105-106` `await admin.from('lazywait_catalog_items').delete().eq('entity_type', ep.entity).lt('pulled_at', pulledAt);`; `product_variants.sql:531-532` `where is_active = true and (lazywait_item_id is null or lazywait_item_id not in (select lazywait_id from public.lazywait_catalog_items where entity_type = 'item'));`.
- How to reproduce or confirm: Not executed. Feed the function a payload with half the items and watch the cache lose the rest; then run the import on a local copy.
- Impact: A reversible menu outage (deactivation never deletes) after an admin runs both steps on a bad pull. Admin-initiated only.
- Confidence: suspected for the truncated-response case (depends on how the POS behaves); likely for the count and unchecked-result points.
- Suggested fix: Refuse to prune when the new set is much smaller than the cache, record dropped records, and check the prune and log results.
- Live step implied: a function deploy.
- Fixed since the pinned commit: no (file identical in the current tree).

### F-EFL-05-S008 order-intake: a null body throws, and every server-side failure is returned as 400

- Severity: low
- Aspect: X10 Input handling; X09 Concurrency and reliability
- Where: `order-intake/index.ts:215-216` and `:312-319` (body use), `:308-324` (`place_customer_order` call and error mapping)
- Effective: yes
- What is wrong: `await req.json()` is accepted for any JSON value. A body of `null` makes `body.branchId` throw outside any handler, so the caller gets a platform 500 with no CORS headers. Separately, `restRpc` turns a transport failure and a PostgREST 4xx or 5xx into the same `error`, and the handler answers `json({ error: error.message }, 400)` for all of them.
- Evidence: `:216` `try { body = await req.json(); } catch { return json({ error: 'Invalid JSON body' }, 400); }` then `:312` `p_branch_id: body.branchId,`; `:324` `if (error) return json({ error: error.message }, 400);`. Local check: `JSON.parse('null').branchId` raises `TypeError`.
- How to reproduce or confirm: POST `null` to the local function with a valid token; local only.
- Impact: Authenticated callers only. A database outage or statement timeout during placement reads to the app as a validation failure, not as a retryable fault; the stable idempotency key limits the damage.
- Confidence: confirmed for the null body; likely for the status mapping.
- Suggested fix: Reject a non-object body with 400; map `status === 0` or `>= 500` to 502 or 503.
- Live step implied: a function deploy (`order-intake`).
- Fixed since the pinned commit: no (file identical in the current tree).

### F-EFL-05-S009 lazywait-sync never checks the result of `record_lazywait_sync`, and its response can report work that did not happen

- Severity: low
- Aspect: X16 Observability; X09 Concurrency and reliability; X20 Dead code
- Where: `lazywait-sync/index.ts:202, 378, 441, 458, 475, 512, 584, 610, 624, 645, 663` (unchecked RPC calls), `:576-581` (direct update, unchecked), `:104-108` (`deferred` never read), `:143-162` and `:743` (`reaped` reported)
- Effective: yes
- What is wrong: Every outcome is recorded with `await admin.rpc('record_lazywait_sync', ...)` and the returned `error` is dropped, with no log line. After a successful POS Create Order, a failing record leaves the order `syncing` with the ticket already in the kitchen; the stale reaper repairs it only after ten minutes, and nothing is logged to say why. `summary.synced++` is incremented before the RPC, so the cron response counts success regardless. In targeted mode the reaper runs off the awaited path and the response is built from the initial all-zero `reaped` object, so the returned `reaped` is not what the sweep did. `deferred` is pushed to and never read.
- Evidence: `:583-584` `summary.synced++; await admin.rpc('record_lazywait_sync', {` (no destructuring); `:104` `const deferred: Promise<unknown>[] = [];`; `:743` `return json({ status: 'ok', ...summary, reaped, notified, targeted }, 200);`.
- How to reproduce or confirm: Read-only. Make the RPC return an error after a 2xx POST and observe no log and no change to the response.
- Impact: A recording fault is invisible until the reaper acts; the customer sees "syncing" for at least ten minutes on an order the kitchen already holds. The reaper's recovery (usable ref to `synced`) relies on the direct update at `:576`, whose result is also unchecked.
- Confidence: confirmed
- Suggested fix: Destructure and log `error` on every record call, count a synced order only after a clean record, and drop or use `deferred`.
- Live step implied: a function deploy.
- Fixed since the pinned commit: no. The current tree checks only the new defer call (`lazywait-sync/index.ts:298`); the others are unchanged (`:449, :512, :529, ...`).

### F-EFL-05-S010 order-intake loads the POS token it does not use, and a comment overstates what the customer projection hides

- Severity: info
- Aspect: X07 Secrets; X17 Documentation truth
- Where: `order-intake/index.ts:292-295`, `:355-356`; `_shared/rest.ts:520-536` (columns at `:527`); comment at `order-intake/index.ts:164-166` against `:178-185`
- Effective: yes
- What is wrong: `restProviderConfig` selects `enabled, provider_name, public_config, secret_config`, so the customer-facing function holds the Lazywait API token in memory on every order though it reads only `sync_trigger_secret`. The comment on `ORDER_SELECT` says every operational column "including the POS fencing token" is never sent to a device, yet the projection includes `lazywait_ref`, `sync_blocked_reason`, `sync_next_attempt_at`, `pos_create_attempted_at` and `refund_state`. The grants and `place_customer_order` agree on that list, so only the comment is wrong.
- Evidence: `rest.ts:527` `'enabled, provider_name, public_config, secret_config',`; `order-intake/index.ts:181-183` `'lazywait_sync_state, lazywait_ref, sync_blocked_reason, sync_next_attempt_at, ' + 'pos_create_attempted_at, ...'`.
- How to reproduce or confirm: read both lines.
- Impact: None observed; the token is not logged or returned (checked every `console` and `json` call in the file).
- Confidence: confirmed
- Suggested fix: Select only the needed key; fix the comment.
- Live step implied: a function deploy for the first part.
- Fixed since the pinned commit: no.

### F-EFL-05-S011 The sync worker reveals whether the integration is enabled to an unauthenticated caller

- Severity: info
- Aspect: X05 Authentication; X01 Access control
- Where: `lazywait-sync/index.ts:34-35` (before the secret check at `:42-52`)
- Effective: yes at the pinned commit
- What is wrong: `verify_jwt = false`, and the worker answers `{ status: 'disabled' }` with 200 before it asks for the shared secret, after a service-role configuration read. Any caller can learn the switch's state and cause that read; there is no rate limit on secret guesses either.
- Evidence: `:35` `if (!cfg || !cfg.enabled) return json({ status: 'disabled', reason: 'lazywait not enabled' }, 200);`.
- How to reproduce or confirm: read-only; an unauthenticated POST to a deployment with the integration off returns the 200 body.
- Impact: Information only.
- Confidence: confirmed
- Suggested fix: Authenticate first.
- Live step implied: a function deploy.
- Fixed since the pinned commit: yes. Current `lazywait-sync/index.ts:35-52` returns `disabled` before the secret check only when no secret is configured; with a secret set, an unauthenticated caller gets 401.
