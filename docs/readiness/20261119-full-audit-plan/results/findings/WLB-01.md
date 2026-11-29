# WLB-01 findings: console lib (`api.ts`, `adminPushApi.ts` and their tests)

Package files (pinned commit `fe53628`): `src/lib/adminPushApi.test.ts`, `src/lib/adminPushApi.ts`, `src/lib/api.test.ts`, `src/lib/api.ts`.

Current tree (`50a2241`, `auditcur3`): `adminPushApi.ts` and `adminPushApi.test.ts` are byte-identical (`cmp -s`). `api.ts` differs in four places (signOut now throws, integrations.upsert compare-then-write, `removeByUrl` reference check, stranded counters on `OrderIntegrityHealth`), which shifts later line numbers by about +53; `api.test.ts` gains an `admin.deleteProduct` block. Each finding gives the current line.

Execution: a clone of `sma_chain_template` (`audit_wlb_01_1`, dropped afterwards). On it: every RPC this file calls was listed with `pg_get_function_identity_arguments`, its result type and its `anon`/`authenticated` EXECUTE; ten jsonb RPCs were called as an admin (`test.is_admin`) and their keys compared with the client interfaces; every direct table read in the file was run as its intended role (anon for the catalog, admin for profiles/coupons/banners/legal/Lazywait cache/payment records/sync logs, a customer for the 24-column order select) and all succeeded. The two test files were run in a scratch copy of `src/` outside the repository (vitest 4.1.12): 13 tests pass. Four mutants were run (results in the findings).

## Summary

| ID  | Severity | Title                                                                                                                            | Effective today |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| 007 | medium   | Four defects in this file already recorded by other packages (sign-out, stale integration save, image delete, stranded counters) | no (all fixed)  |
| 001 | low      | A console status change's customer push is fire-and-forget: every refusal or failure is discarded and nothing retries it         | yes             |
| 002 | low      | The admin push confirmation's diagnosis is thrown away: "not configured", "key mismatch" and "no subscription" never reach the admin | yes             |
| 003 | low      | Branch delete: comment and test say two tables cascade; fourteen do, including audit records, and a failed count reads as zero  | yes             |
| 004 | low      | Comments that contradict the code: "full load intentionally UNBOUNDED", "mirrors the column grant EXACTLY", the header's role model | yes             |
| 005 | low      | Dead exports and four copies of the Edge Function error unwrap                                                                    | yes             |
| 006 | low      | Test gaps: `setStatus` (the live push trigger) and three of four admin-push calls are unexercised; two mutants survive           | yes             |
| 008 | info     | `requeueLazywait` receives the whole `orders` row, including `pos_create_attempt_token`, through `requeue_lazywait_order`         | yes             |

No critical or high finding.

### F-WLB-01-007 Four defects in this file already recorded by other packages (sign-out, stale integration save, image delete, stranded counters)

- Severity: medium
- Aspect: failure, concurrency, data, correctness
- Where: `src/lib/api.ts:363` (`auth.signOut`); `:454-467` (`integrations.upsert`); `:1295-1299` (`productImages.removeByUrl`); `:1397-1411` (`OrderIntegrityHealth`)
- Effective: no
- What is wrong: recorded here so this package's coverage is complete, not as new findings. (a) `async signOut() { await supabase.auth.signOut(); }` discards the `{ error }` result, so a failed sign-out leaves the AAL2 session stored (F-TA3-001). (b) `integrations.upsert` sends the whole form to `upsert_integration_settings` with no version check, so a stale tab overwrites another admin's `enabled`, push master flag or Moyasar mode (F-X09-004). (c) `removeByUrl` deletes the stored object without checking whether another product or banner still points at it (F-WAD-05-001, F-TAA4-005). (d) `OrderIntegrityHealth` omits `stranded_order_count` and its siblings, which the live `order_integrity_admin_summary` returns and which alone set `overall_state = 'failing'` (called locally: `"overall_state": "failing"` with `"stranded_order_count": 0`, `"open_critical_count": 0` on an empty run history), so the card could read failing with no stated cause (F-WAV-03 records the panel side).
- Evidence: pinned `api.ts:363` `async signOut() { await supabase.auth.signOut(); },`; `:457-466` no `updated_at` comparison; `:1296-1298` `const path = productImagePathFromUrl(url); if (!path) return; try { await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove([path]); }`; `:1397-1411` no stranded field. Current tree: `:371-374` throws on error; `:470` `expectedUpdatedAt` and `:506-510` compare-then-write; `:1348-1365` looks for other references first; `:1483-1486` `stranded_order_count?` and siblings.
- How to reproduce or confirm: `diff` the pinned and current `src/lib/api.ts`; the four hunks are the fixes.
- Impact: as recorded in the cited findings.
- Confidence: confirmed (diff read; the summary shape executed locally)
- Suggested fix: none; already fixed.
- Live step implied: none beyond the console deploy that shipped the fixes.
- Fixed since the pinned commit: yes. Current paths `src/lib/api.ts:371-374`, `:464-510`, `:1348-1365`, `:1477-1486`. Note (b) is closed client-side only; the current comment at `:497-504` states the remaining millisecond window needs a server-side `p_expected_updated_at`.

### F-WLB-01-001 A console status change's customer push is fire-and-forget: every refusal or failure is discarded and nothing retries it

- Severity: low
- Aspect: failure, truth of comments, tests
- Where: `src/lib/api.ts:983-996` (`orders.setStatus`); server side `supabase/functions/push-dispatch/index.ts:343-474`
- Effective: yes
- What is wrong: after `admin_set_order_status` succeeds, the push is sent with `void supabase.functions.invoke('push-dispatch', {...}).catch(() => {})`. `functions.invoke` resolves with `{ error }` rather than rejecting on a non-2xx, so the `.catch` catches almost nothing, and the resolved value is never read. push-dispatch answers several outcomes that need a second call: `{ status: 'retry', reason: 'claim race, call again' }` (`index.ts:389`), a send failure released as `failed` and "retryable via the bounded reclaim" (`:439-453`). A reclaim only happens when push-dispatch is called again for the same order and status. Nothing calls it again: the console does not, and no cron or database driver invokes push-dispatch (searched `supabase/migrations/*.sql` for `push-dispatch` together with `net.http`/`cron`/`url`; the same search finds the admin-push-dispatch driver at `20260928120000_admin_push_closure_notifications.sql:702`, a known positive). So a transient Expo or database failure on a console status change means that customer gets no push for that transition, and the administrator is not told. The comment (`:988-992`) is accurate about anti-spoofing and idempotency; it is silent on the fact that "retryable" never happens on this path.
- Evidence: `api.ts:993-995` `void supabase.functions.invoke('push-dispatch', { body: { action: 'order_status', orderId, status }, }).catch(() => {});`. `push-dispatch/index.ts:367` `if (order.status !== status) return json({ status: 'skipped', reason: 'status mismatch' }, 200);`, `:389` `if (!existing) return json({ status: 'retry', reason: 'claim race, call again' }, 200);`, `:413-427` bounded reclaim on a later call. Mutant M4 (status removed from the push body) failed no test that covers this function: no test file under `src/` mentions `setStatus` or `'order_status'` (the grep's only hits were `CouponsPanel.test.tsx` and `couponsApi.test.ts`, on the word `setStatus` in another sense).
- How to reproduce or confirm: local only: mock `supabase.functions.invoke` to resolve `{ data: { status: 'retry' }, error: null }` and call `orders.setStatus`; it resolves and makes one call.
- Impact: customers whose order is moved by an administrator in the console (preparing, ready, out for delivery, delivered) can miss that notification after a transient failure. The order state itself is correct and visible in the app; only the push is lost. Automated transitions from the POS path go through service-role callers, not this code.
- Confidence: confirmed (static reading of both sides; the absence of a retry driver is from the migration search above)
- Suggested fix: direction only: read the response and retry once on `retry`/`failed`, or have the server enqueue the push so a driver can retry it; at least surface a "customer not notified" note.
- Live step implied: none for a client retry; a server-side queue would be a migration and a deploy (§5).
- Fixed since the pinned commit: no. Current path `src/lib/api.ts:1036-1049`, text unchanged.

### F-WLB-01-002 The admin push confirmation's diagnosis is thrown away: "not configured", "key mismatch" and "no subscription" never reach the admin

- Severity: low
- Aspect: failure, truth of comments, tests
- Where: `src/lib/adminPushApi.ts:92-135` (`sendAdminPushConfirmation`); its only caller `src/components/admin/useAdminPush.ts:144-156`; `supabase/functions/admin-push-dispatch/index.ts:220-272`; test `src/lib/adminPushApi.test.ts:91-94`
- Effective: yes
- What is wrong: the doc comment says the confirmation exists because each of the sender's prerequisites "fails silently" and the notification is "the only end-to-end evidence". The sender does diagnose those failures, but as HTTP 200 bodies: `{ status: 'not_configured', reason: 'no VAPID key configured' }`, `{ status: 'misconfigured', reason: 'VAPID key pair mismatch' }`, `{ status: 'misconfigured', reason: 'VAPID key does not match app_settings' }`, `{ status: 'no_subscriptions', ... }`, and per-device failure counts. `sendAdminPushConfirmation` ignores `data` and throws only on `error`; its only caller then discards even that throw with `.catch(() => undefined)`. The test "throws when the sender refuses" pins a contract no production caller uses. An administrator whose notification does not arrive is left to guess which of the prerequisites failed, though the server said which.
- Evidence: `adminPushApi.ts:120` `const { error } = await supabase.functions.invoke('admin-push-dispatch', {`; `:134` `if (error) throw error;` (no read of `data`). `useAdminPush.ts:156` `await sendAdminPushConfirmation(serialized.endpoint).catch(() => undefined);` and its comment `:151-154` "What the admin gets instead is the diagnostic: a notification arrives, or the sending half is not configured." `admin-push-dispatch/index.ts:226`, `:233`, `:250`, `:272` (the 200 bodies quoted above).
- How to reproduce or confirm: local only: mock `functions.invoke` to resolve `{ data: { status: 'not_configured' }, error: null }`; `sendAdminPushConfirmation` resolves and nothing in the hook records the status.
- Impact: an administrator enabling closure notifications gets no notification and no explanation when the sender is not configured or its key does not match. Staff-only, and no customer is affected.
- Confidence: confirmed (static reading of client, hook and sender)
- Suggested fix: direction only: return the sender's `status`/`reason` and show it next to the toggle when it is not a send.
- Live step implied: none (console deploy).
- Fixed since the pinned commit: no. `src/lib/adminPushApi.ts` is byte-identical in the current tree; `useAdminPush.ts:156` unchanged.

### F-WLB-01-003 Branch delete: comment and test say two tables cascade; fourteen do, including audit records, and a failed count reads as zero

- Severity: low
- Aspect: truth of comments, data, failure, tests
- Where: `src/lib/api.ts:1068-1095` (`admin.deleteBranch` and its comment), `:1144-1160` (`countBranchDependencies`); `src/lib/api.test.ts:72-78`
- Effective: yes
- What is wrong: the comment says "The delete CASCADES the branch's delivery zone + product-availability rows", and the test restates "the cascade tables are intentionally not counted (they go away with the branch)", naming two. On the local chain fourteen foreign keys to `branches` are `ON DELETE CASCADE`, and they include history the product treats as an audit trail: `branch_reference_reveals` (each credential reveal "audited", per CLAUDE.md §8 row 91), `branch_delivery_events`, `branch_availability_events`, and `staff_branch_assignments`, `campaigns`, `loyalty_multipliers`, `branch_reference_entries`; `admin_push_outbox` is set null. Only `orders` (RESTRICT) and `checkout_sessions` (NO ACTION) block. Separately, `countBranchDependencies` reads `ordersRes.count ?? 0` and never checks `error`, so a failed count is read as "no dependants"; the FK backstop still refuses the delete for those two tables, so this costs a clearer message, not data.
- Evidence: `api.ts:1071` `The delete CASCADES the branch's delivery zone + product-availability rows,`; `:1157-1158` `orders: ordersRes.count ?? 0, checkoutSessions: sessionsRes.count ?? 0,`. Query on `audit_wlb_01_1`: `select conrelid::regclass, confdeltype from pg_constraint where contype='f' and confrelid='public.branches'::regclass` returned `checkout_sessions|a`, `orders|r`, `admin_push_outbox|n` and `c` for `branch_product_availability, branch_delivery_zones, campaigns, staff_branch_assignments, branch_availability_events, branch_delivery_areas, branch_working_hours, branch_delivery_events, branch_modifier_availability, loyalty_multipliers, branch_delivery_requests, branch_reference_entries, branch_reference_reveals, branch_variant_availability`. Mutant M3 (checkout count forced to 0) was killed by `api.test.ts:59`, so the two counted tables are tested.
- How to reproduce or confirm: the query above on a clone of the template.
- Impact: an administrator deleting a branch that has taken no order (a new or mistaken branch) also erases its reveal audit, its delivery and availability event history and its staff assignments, with no prompt that says so. Admin-only, and only for branches without orders. F-WAD-01-005 records the console confirmation that names only two things deleted.
- Confidence: confirmed (catalog query executed)
- Suggested fix: direction only: correct the comment and test; decide whether audit tables should RESTRICT or be preserved, and count them in the pre-check if so; treat a count error as "cannot check".
- Live step implied: a change to the FK actions would be a migration (§5).
- Fixed since the pinned commit: no. Current paths `src/lib/api.ts:1121-1148` (comment `:1124`), `:1197-1213`; `src/lib/api.test.ts:72-78`; text unchanged.

### F-WLB-01-004 Comments that contradict the code: "full load intentionally UNBOUNDED", "mirrors the column grant EXACTLY", the header's role model

- Severity: low
- Aspect: truth of comments and names
- Where: `src/lib/api.ts:823-826`; `:858-870`; `:1-10`
- Effective: yes
- What is wrong: (a) `ORDERS_POLL_LIMIT`'s comment says "The full load (which the reports read from) is intentionally UNBOUNDED so no delivered order is ever dropped from a report." Twelve lines on, `adminListWithItems` says "ALWAYS pass a limit … the reports fetch their own date range through `listForRange`", and every call site passes `ORDERS_POLL_LIMIT` (`AppContext.tsx:425-426`, `:439-440`, `:1005-1006`). The first comment describes a design that was removed. (b) `CUSTOMER_ORDER_COLUMNS` is said to mirror the customer column grant "EXACTLY" and to omit "every operational column". The grant on the local chain is 27 columns; the list is 24 and lacks `notes`, `is_comped` and `comp_discount_amount`, and it does carry operational columns (`lazywait_sync_state`, `sync_blocked_reason`, `sync_next_attempt_at`, `pos_create_attempted_at`, `pos_customer_retry_count`). A subset is safe, so nothing fails; the comment is what is wrong. (c) The file header says "Orders are created only via the place_order RPC" (the client calls `place_customer_order`; `place_order` is revoked from `authenticated`) and describes the roles as admins and accountants, while `user_role` also has `branch_staff` and `call_center`.
- Evidence: `api.ts:824-825` and `:940-944` as quoted; `:859` `Mirrors the column grant EXACTLY.`; `:861-862` `The internal \`SM-…\` order number and every operational column are absent.`; `:884` `supabase.rpc('place_customer_order'`. Local query: `information_schema.column_privileges` for `authenticated` SELECT on `orders` returned 27 names including `notes, is_comped, comp_discount_amount`. Enum `user_role`: `customer,admin,accountant,branch_staff,call_center`.
- How to reproduce or confirm: the queries above on a clone.
- Impact: a maintainer reading (a) may remove the limit to "fix" reports, re-creating the every-order download the file's other comments warn against; (b) misstates the security contract the next grant review will lean on.
- Confidence: confirmed
- Suggested fix: direction only: delete or rewrite the three comments.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `src/lib/api.ts:876-879`, `:911-923`, `:1-10`.

### F-WLB-01-005 Dead exports and four copies of the Edge Function error unwrap

- Severity: low
- Aspect: dead and duplicate code
- Where: `src/lib/api.ts:1040-1045` (`coupons.list/create/update/remove`), `:974-975` (`orders.items`), `:1022-1025` (`addresses.update`), `:828-840` and `:883-895` (`PlaceOrderInput`, `orders.place`); `:489-498`, `:524-533`, `:657-666`, `:744-753` (error unwrap)
- Effective: yes
- What is wrong: `coupons.list/create/update/remove` have no caller: the Coupons panel imports its own `couponsApi` from `../../lib/couponsApi` (`CouponsPanel.tsx:45-58`). `orders.items` and `addresses.update` have no caller in `src/` (grep of `src` and `apps/mobile/src`; the same grep found `adjustPoints` in `LoyaltyLedgerSection.tsx`, a known positive). `orders.place` is called only from `AppContext.placeOrder` (`AppContext.tsx:984`), and `placeOrder` itself has no consumer outside the context's own value object (`:945`, `:1348`). Its `items` shape has no variant field, so it could not order a tiered product if it were revived. The `error.context.json()` unwrap is written out four times (WhatsApp, email, payment, Lazywait pull) beside a fifth, better-factored version for push (`pushErrorMessage`), which also reads `reason`.
- Evidence: quoted lines; grep results recorded in the coverage note.
- How to reproduce or confirm: `grep -rn "couponsApi.list\|coupons.list" src` lists only `CouponsPanel.tsx`, whose import is from `couponsApi.ts`.
- Impact: dead write paths to `coupons` bypass the validation `couponsApi.ts` adds (they are admin-only by RLS, `coupons_admin_all` on `is_admin()`); a future caller would pick the unvalidated one. Maintenance only otherwise.
- Confidence: confirmed (static)
- Suggested fix: direction only: delete the unused exports; share one unwrap helper.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `src/lib/api.ts:1088-1098`, `:1027-1028`, `:1075-1078`, `:881-893`, `:936-948`, `:542`, `:577`, `:710`, `:797`.

### F-WLB-01-006 Test gaps: `setStatus` (the live push trigger) and three of four admin-push calls are unexercised; two mutants survive

- Severity: low
- Aspect: tests
- Where: `src/lib/adminPushApi.ts:44-90`; `src/lib/api.ts:983-996`; `src/lib/adminPushApi.test.ts`; `src/lib/api.test.ts`
- Effective: yes
- What is wrong: `adminPushApi.test.ts` exercises `sendAdminPushConfirmation` and only the error path of `fetchAdminPushState`; `saveAdminPushSubscription`, `deleteAdminPushSubscription` and the success mapping are not tested. Mutant M1 (`subscribed: true` regardless of the row) and mutant M2 (save returns instead of throwing on error, the property its comment calls "owed a truthful answer") both passed all 13 tests. `api.test.ts` tests only `admin.deleteBranch`; `orders.setStatus`, which sends live customer pushes, has no test anywhere in `src/` (F-WLB-01-001).
- Evidence: scratch copy runs: M1 `Tests 13 passed (13)`, M2 `Tests 13 passed (13)`, M3 `1 failed | 12 passed`.
- How to reproduce or confirm: apply the mutants in a scratch copy and run `vitest run src/lib/api.test.ts src/lib/adminPushApi.test.ts`.
- Impact: a regression in the save path would show the admin a toggle as on with nothing stored.
- Confidence: confirmed (executed)
- Suggested fix: direction only: add cases for save/delete throwing and for the success mapping; a `setStatus` case asserting the push body.
- Live step implied: none.
- Fixed since the pinned commit: no. Both test files unchanged in these areas (the current `api.test.ts` adds only `admin.deleteProduct`).

### F-WLB-01-008 `requeueLazywait` receives the whole `orders` row, including `pos_create_attempt_token`, through `requeue_lazywait_order`

- Severity: info
- Aspect: data
- Where: `src/lib/api.ts:997-1000`; RPC `public.requeue_lazywait_order(uuid)`
- Effective: yes
- What is wrong: the RPC `returns orders` (`pg_get_function_result` on the local chain) and ends `returning * into v_order; return v_order;`, so the admin's browser receives every column, including `pos_create_attempt_token` and the customer's name and phone. `20260724200000_order_read_contracts.sql:268-273` revoked `place_order` from `authenticated` for exactly this whole-row shape. The caller (`LazywaitPanel.tsx:69`) discards the result. Admin-only (`is_admin()` first), so this is wider than needed rather than an exposure.
- Evidence: local catalog: `requeue_lazywait_order|p_order_id uuid|orders|authenticated`; body lines `select * into v_order … for update`, `returning * into v_order`, `return v_order`.
- How to reproduce or confirm: as above on a clone.
- Impact: none today; a payload larger than needed.
- Confidence: confirmed
- Suggested fix: direction only: return void or a narrow projection.
- Live step implied: a migration (§5) if the RPC is changed.
- Fixed since the pinned commit: no. Current `src/lib/api.ts:1051-1053`.

## What could not be verified

- Production state of any grant, policy or function: nothing live was read (§1 rule 2). Everything above is the local chain at the pinned migrations.
- The Edge Functions were read, not run; their behaviour under a real Expo or browser push service is unknown.
- Whether Vercel's own Git integration ships these files on merge (CLAUDE.md §13) was not checked.
