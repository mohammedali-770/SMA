# WAV-03 findings: console admin views (health, integrity, order receipt)

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object` and equal to `ledger.tsv`):
`view/health/HealthSystemCard.tsx` (1-302), `view/health/healthView.test.ts`
(1-241), `view/health/healthView.ts` (1-200),
`view/integrity/IntegrityFilters.tsx` (1-88),
`view/integrity/IntegritySummary.tsx` (1-85),
`view/integrity/IntegrityTable.tsx` (1-210),
`view/integrity/integrityRuleParity.test.ts` (1-93),
`view/integrity/integrityView.test.ts` (1-175),
`view/integrity/integrityView.ts` (1-142), `view/orders/DetailRow.tsx` (1-25),
`view/orders/OrderReceiptModal.test.tsx` (1-140),
`view/orders/OrderReceiptModal.tsx` (1-366), all under `src/components/admin/`.

Method. Lenses 5.1 on every line, plus 5.6. To judge the lines I also read,
without recording them as coverage: `src/lib/operationsHealthApi.ts` (1-237),
`src/components/admin/OrderIntegrityPanel.tsx` (1-177), the relevant parts of
`src/components/admin/LiveOrdersPanel.tsx`, `src/lib/api.ts` (1425-1470),
`src/lib/orderIntegrityTriage.ts`, `src/lib/maps.ts`, `src/lib/mappers.ts`,
`src/context/AppContext.tsx` (`ORDER_STATUS_TRANSITIONS`), the latest
`operations_health_snapshot_internal` body
(`supabase/migrations/20261016120000_refund_retry_backoff.sql`), the
order-integrity RPCs (`20260721170000_order_integrity_watchdog.sql`,
`20260810113000_order_integrity_stranded_orders_health.sql`),
`admin_set_order_status` (`20260918120000_loyalty_earn_on_settlement.sql`) and
the header of `20261018120000_refund_cancelled_paid_orders.sql`. Vitest was not
run (it writes a cache outside `results/`); test claims are from reading the
assertions. One local execution, on a clone of `sma_chain_template`
(`audit_wav_03_1`, rolled back and dropped): F-WAV-03-007.

Wire contract. Every `details` key the health card reads exists in the latest
snapshot body or in the two health functions it embeds (lazywait
`cron_active`, `latest_success.responded_at`, `due_pending_failed_orders`;
integrity `open_critical_count`, `open_warning_count`,
`latest_successful_run_at`; and the keys at `20261016120000…:2046-2180`). Every
key `IntegritySummary` reads exists in `order_integrity_health_summary`
(`20260810113000…:141-164`). `RULE_CODES` equals the 18 guarded codes in the
latest watchdog definition (recomputed with `sed 's/--.*//' | grep -o
"v_rules->>'[A-Z_]*'"`, 18 distinct codes, set-equal).

Authorization. The health RPC and the integrity read RPCs are `is_staff()`
(admin or accountant, at AAL2). Acknowledge, suppress and
`admin_set_order_status` are `is_admin()` on the server; the hidden or disabled
controls here are defence in depth only. No `dangerouslySetInnerHTML`; all
customer text (name, address, notes, item notes) is rendered as React text; the
maps link is built only from validated numeric coordinates
(`src/lib/maps.ts:40-44`).

Current-tree comparison (`auditcur3`, 50a2241): ten of the twelve files are
byte-identical. `IntegritySummary.tsx` gained the stranded-order line
(F-X11-004); `OrderReceiptModal.tsx` replaced the cancel prompt with
`cancelOrderConfirmMessage` (lines shift by -3 after line 92).
`OrderIntegrityPanel.tsx`, `operationsHealthApi.ts`, `OperationsHealthPanel.tsx`
and `LiveOrdersPanel` callers used below are unchanged.

### F-WAV-03-001 The status select commits a terminal "Delivered" (and "Out for Delivery") on one change event with no confirmation, though the file excludes cancel from the same select for exactly that reason

- Severity: medium
- Aspect: Correctness; Destructive and unrecallable actions (§5.6); Money and time
- Where: `src/components/admin/view/orders/OrderReceiptModal.tsx:37-46` (rationale and options), `:168-185` (select, `onChange` at `:171`); caller `src/components/admin/LiveOrdersPanel.tsx:99-114`; server `supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql` (`admin_set_order_status`, `when 'delivered' then false`)
- Effective: yes
- What is wrong: the comment at `:37-39` says cancellation is kept out of the select because it "has financial side effects ... and deserves a distinct, destructive confirmation instead of being one stray select movement away". `delivered` is in the select and has the same shape: it is terminal (`ORDER_STATUS_TRANSITIONS.delivered = []`, and the server refuses any move out of it), it promotes the order's `earn_pending` loyalty row to spendable points (20260918120000), and it sends a live customer push (CLAUDE.md §7). `onChange` calls `onStatusChange` directly; the only prompt in the caller is the unpaid-online check (`LiveOrdersPanel.tsx:106-112`), so a paid or cash order moves on the first change event. In Chromium on Windows, arrow keys on a focused closed `<select>` change its value and fire `change` per step, so keyboard navigation also commits.
- Evidence: `OrderReceiptModal.tsx:171` `onChange={(e) => onStatusChange(order.id, e.target.value as OrderStatus)}`; `:45` `{ value: 'delivered', label: 'Delivered' },`; `LiveOrdersPanel.tsx:114` `updateOrderStatus(orderId, status);` reached without a prompt when `needsPaymentConfirm` is false; `AppContext.tsx:261` `delivered: [],`.
- How to reproduce or confirm: local console against a local stack, as an AAL2 admin, open a paid pickup order at `ready`, change the select to "Delivered": the order is delivered at once with no prompt and cannot be moved back.
- Impact: a mis-selection on a busy Live Orders screen irreversibly completes an order, credits its loyalty points and tells the customer it was delivered. No workaround inside the product: the transition cannot be undone.
- Confidence: confirmed by code trace; the keyboard behaviour is browser-documented, not executed here.
- Suggested fix: direction: confirm terminal transitions (at least `delivered`) as cancel is confirmed, or move them to explicit buttons; consider a pending choice plus an Apply button for the select.
- Live step implied: none for the fix (console deploys on merge).
- Fixed since the pinned commit: no. `auditcur3/src/components/admin/view/orders/OrderReceiptModal.tsx:168` is the same `onChange`.

### F-WAV-03-002 The cancel confirmation did not state that a paid card order is refunded automatically, nor that the customer is notified

- Severity: medium
- Aspect: Destructive and unrecallable actions (§5.6); Truth of comments and names; Money and time
- Where: `src/components/admin/view/orders/OrderReceiptModal.tsx:90-98`; `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:1-40`
- Effective: yes (the prompt is what ships with the console; whether the refund half also applies depends on whether 20261018120000 is applied live, which is unknown here)
- What is wrong: the prompt reads "Cancel this order? Loyalty movements and any consumed coupon usage will be compensated by the server." (Arabic equivalent at `:94`). In the pinned tree, 20261018120000 makes cancelling a paid online order enrol an automatic full refund ("A paid card order that is cancelled is refunded automatically, in full"), and the cancel status is pushed to the customer. The confirmation names neither, so the operator confirms a money movement and a customer message the dialog does not mention.
- Evidence: `OrderReceiptModal.tsx:95` `: 'Cancel this order? Loyalty movements and any consumed coupon usage will be compensated by the server.'`; `20261018120000…:4-5` `A paid card order that is cancelled is refunded automatically, in full, by the existing refund machinery.`
- How to reproduce or confirm: read the two lines; in the current tree compare with `src/lib/confirmCopy.ts:28-53`, which now names both effects.
- Impact: an operator cancelling a paid order to correct a mistake (for example, to re-place it) triggers a full card refund they were not warned about. Money is not lost by the platform, but an unintended refund cannot be recalled.
- Confidence: confirmed for the wording; the live refund effect is unknown (depends on the apply state).
- Suggested fix: direction: state the refund and the notification in the prompt, conditioned on payment method and status (as the current tree does).
- Live step implied: none.
- Fixed since the pinned commit: yes. `auditcur3/src/components/admin/view/orders/OrderReceiptModal.tsx:93` `window.confirm(cancelOrderConfirmMessage(order, isRTL))`, copy at `auditcur3/src/lib/confirmCopy.ts:28-53`.

### F-WAV-03-003 A system id or state the client does not know crashes the whole Health Center, and the comment that says TypeScript prevents this overstates it

- Severity: low
- Aspect: Failure; Truth of comments and names
- Where: `src/components/admin/view/health/HealthSystemCard.tsx:32-39` (comment), `:252` and `:258`, `:264`, `:270` (`text.*`), `:275`, `:277` (`STATE_LABELS[system.state][lang]`); `src/components/admin/view/health/healthView.ts:62`; `src/lib/operationsHealthApi.ts:235` (`return data as OperationsHealthSummary;`, an unchecked cast); `src/components/admin/OperationsHealthPanel.tsx:157-158` (maps every server system with no filter)
- Effective: yes
- What is wrong: `SYSTEM_TEXT` and `STATE_LABELS` are total only over the client's own unions. The server payload is cast, not validated, so a card or state added on the server (applied before the console that knows it, or a console rolled back) makes `SYSTEM_TEXT[system.id]` undefined and `text.ar` throw a TypeError during render. The only error boundary is the top-level one in `src/main.tsx`, so the whole console goes to the error screen. The comment says the total Record means "TypeScript now forces this map to be updated before the frontend can compile", which protects only the case where the client's type was updated; the incident it cites (`order_flow`, a server card the client lacked) is not prevented by it.
- Evidence: `HealthSystemCard.tsx:252` `const text = SYSTEM_TEXT[system.id];`, `:258` `aria-label={isAr ? text.ar : text.en}`; `operationsHealthApi.ts:235` `return data as OperationsHealthSummary;`; `grep -rln "componentDidCatch\|ErrorBoundary" src` finds only `ObservabilityErrorBoundary.tsx`, its test and `main.tsx`.
- How to reproduce or confirm: in a component test, render `HealthSystemCard` with `system.id = 'new_card'` (cast) and observe the TypeError.
- Impact: the panel an operator opens when something is wrong goes blank during a backend-first rollout of a new card. Rare and visible, hence low.
- Confidence: confirmed by reading; not executed.
- Suggested fix: direction: fall back to the raw id and a neutral label for unknown ids and states (as `attentionText` already does for codes), and correct the comment.
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/admin/view/health/HealthSystemCard.tsx:252`.

### F-WAV-03-004 Missing or unknown details render as confident readings ("Inactive", "No", 0), including on cards whose data could not be read at all

- Severity: low
- Aspect: Correctness; Failure; Truth of comments and names
- Where: `src/components/admin/view/health/HealthSystemCard.tsx:118`, `:125`, `:133-134`, `:147-149`, `:190-191`, `:216`, `:227-228`, `:235`; `src/components/admin/view/health/healthView.ts:89-102`; fallback payloads `src/lib/operationsHealthApi.ts:169-175` and `supabase/migrations/20261016120000_refund_retry_backoff.sql:1294-1310`
- Effective: yes
- What is wrong: `numberValue` returns 0 for a missing key and the card shows it; `booleanValue` returns null for "we do not know" (its own test says so, `healthView.test.ts:104`), but the card maps null to "Inactive" and "No". When a card's source fails, the server replaces its details with `{overall_state, safe_error_code}` and the client fallback with `{safe_error_code}`, so an unavailable Order Integrity card reads "Critical 0, Warnings 0", Lazywait "Cron Inactive, Due orders 0", Push "Active devices 0". The file's own comment at `:141-144` names this hazard ("would otherwise make a typo look like a real zero-activity reading").
- Evidence: `HealthSystemCard.tsx:118` `booleanValue(d, 'cron_active') ? ... : (isAr ? 'غير فعال' : 'Inactive')`; `healthView.ts:91` `... ? value : 0;`; `operationsHealthApi.ts:174` `details: { safe_error_code: 'client_fetch_failed' },`.
- How to reproduce or confirm: render the panel with `unavailableOperationsHealthSummary()`; each card shows the state pill "Unavailable" beside zeros.
- Impact: during an outage the state pill says "Unavailable" while the metrics say nothing is wrong. The pill and the attention item mitigate it; an operator scanning numbers can be misled.
- Confidence: confirmed by reading.
- Suggested fix: direction: render a dash for absent keys and for null booleans, or hide metrics when the state is `unavailable`.
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/admin/view/health/HealthSystemCard.tsx:118`.

### F-WAV-03-005 The Branch Availability card promises delivery closures but does not show the paused-delivery or disabled-area counters, and its comment points to the wrong test

- Severity: low
- Aspect: Correctness; Truth of comments and names; Tests
- Where: `src/components/admin/view/health/HealthSystemCard.tsx:99` (description), `:154-185` (metrics and comment), `:171-172`; server keys `supabase/migrations/20261016120000_refund_retry_backoff.sql` (`'paused_branches'`, `'disabled_areas'`, `'untimed_closures'` in the `branch_availability` details)
- Effective: yes
- What is wrong: the description says "Whether timed item, size, option and delivery closures actually reopen", and the comment at `:161-166` states the rule "A counter added to the snapshot and not added here is invisible, and silently so". The snapshot emits `paused_branches`, `disabled_areas` and `untimed_closures`; the card renders none of them, so a paused delivery is not visible on the card (it still feeds `overdue_restores` and the state). The comment also says "`healthView.test.ts` now pins the set"; that file has no branch-availability metric test (the pin is in `HealthSystemCard.test.tsx`, outside this package).
- Evidence: `grep -n "closed_sizes" healthView.test.ts` finds nothing, while the same grep over `HealthSystemCard.test.tsx` finds lines 6, 41, 72, 80, 83 (positive control).
- How to reproduce or confirm: read the details object in the snapshot body and the four `HealthMetric` rows.
- Impact: an operator cannot see from the card how many branches have delivery paused. Low; the call-centre console names them.
- Confidence: confirmed.
- Suggested fix: direction: add a delivery-paused counter or narrow the description; point the comment at `HealthSystemCard.test.tsx`.
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/admin/view/health/HealthSystemCard.tsx:177-184`.

### F-WAV-03-006 The watchdog summary shows a green "healthy" pill when no health has been read, and did not show the stranded-order cause of "failing"

- Severity: low
- Aspect: Correctness; Failure
- Where: `src/components/admin/view/integrity/IntegritySummary.tsx:44`, `:51`; caller `src/components/admin/OrderIntegrityPanel.tsx:39`, `:56-71`; server `supabase/migrations/20260810113000_order_integrity_stranded_orders_health.sql:128-137`, `:161-164`
- Effective: yes
- What is wrong: `const state = health?.overall_state ?? 'healthy';` shows "healthy" with the success tone while the first load is in flight and after a first load that failed (`setHealth` is not called on error, so `health` stays null). `watchdog_cron_active` null reads "cron inactive". At the pinned commit the tiles also omitted `stranded_order_count`, which alone sets `failing`, so the card could read "failing" with zero open criticals and no stated cause.
- Evidence: `IntegritySummary.tsx:44` as quoted; `OrderIntegrityPanel.tsx:66-67` the catch sets only `error`; server `:134-135` `or v_open_crit > 0 or v_stranded > 0 then 'failing'`.
- How to reproduce or confirm: render `IntegritySummary` with `health={null}`.
- Impact: a brief or, on failure, persistent green pill next to the blocking error notice. The notice mitigates it.
- Confidence: confirmed by reading.
- Suggested fix: direction: show a neutral "unknown" pill when `health` is null.
- Live step implied: none.
- Fixed since the pinned commit: partly. The stranded line was added (`auditcur3/src/components/admin/view/integrity/IntegritySummary.tsx:49-71`, F-X11-004); the `'healthy'` default remains at `:48`.

### F-WAV-03-007 An incident can be suppressed for any length of time; neither the console nor the RPC has a ceiling

- Severity: low
- Aspect: Inputs; Authorization; Data
- Where: `src/components/admin/view/integrity/integrityView.ts:78-81` (`clampSuppressHours`), `:64-67`; `src/components/admin/view/integrity/IntegrityTable.tsx:172-181`; server `supabase/migrations/20260721170000_order_integrity_watchdog.sql:921-947` (`order_integrity_suppress_incident`)
- Effective: yes
- What is wrong: the hours field has `min={1}` and the clamp has a floor only; the server checks only `p_until > now()`. A typo (`2400` for `24`) or a deliberate value mutes a critical payment incident for years. An out-of-range number (`1e20`) makes `toISOString()` throw `RangeError`, which the panel catches and shows as "Invalid time value".
- Evidence: local clone `audit_wav_03_1`, as an AAL2 admin (`request.jwt.claims` with `aal2`), `select public.order_integrity_suppress_incident(<id>, now() + interval '100 years', 'x')->>'suppression_until'` returned `2126-11-25T05:46:22…`, and the row read back `suppressed | 2126-11-25` (transaction rolled back, clone dropped).
- How to reproduce or confirm: as above on a fresh clone of `sma_chain_template`.
- Impact: bounded: suppressed incidents still count in `open_critical_count` (the health query counts `status <> 'resolved'`, `20260810113000…:74-79`), so the health state stays failing. What is muted is the incident's own alerting. Admin-only, with a recorded reason.
- Confidence: confirmed (executed).
- Suggested fix: direction: cap suppression (for example 7 days) in the RPC and the field.
- Live step implied: a server cap is a migration apply, an owner action under CLAUDE.md §5.
- Fixed since the pinned commit: no. `auditcur3/src/components/admin/view/integrity/integrityView.ts:79-81` unchanged.

### F-WAV-03-008 The timeline shown under an incident can belong to a different incident

- Severity: low
- Aspect: Concurrency and idempotency; Correctness
- Where: `src/components/admin/view/integrity/IntegrityTable.tsx:195-203`; `src/components/admin/OrderIntegrityPanel.tsx:51`, `:92-97`
- Effective: yes
- What is wrong: one untagged `timeline` state serves whichever row is expanded. `toggleTimeline` sets `expanded = B` and clears the timeline, but a still-pending response for A then calls `setTimeline(A's data)` with no check that `expanded` is still A, so B's row shows A's JSON. The table cannot detect it because the timeline carries no incident id check.
- Evidence: `OrderIntegrityPanel.tsx:95` `try { setTimeline(await orderIntegrity.timeline(id)); }`; `IntegrityTable.tsx:199` `{timeline ? JSON.stringify(timeline, null, 2) : 'Loading timeline…'}`.
- How to reproduce or confirm: throttle the network, open A's timeline, immediately open B's.
- Impact: an operator reads the wrong incident's history (the JSON does contain its own `id`, which limits the confusion).
- Confidence: confirmed by code trace; not executed.
- Suggested fix: direction: key timelines by incident id, or drop a response whose id is no longer expanded.
- Live step implied: none.
- Fixed since the pinned commit: no (both files identical in `auditcur3`).

### F-WAV-03-009 Large parts of these views are English only in the bilingual console, and one Arabic label puts its colon on the wrong side

- Severity: low
- Aspect: Inputs (Arabic and bidi text); Correctness
- Where: `src/components/admin/view/integrity/IntegrityFilters.tsx:46-83`; `IntegritySummary.tsx:48-80`; `IntegrityTable.tsx:78`, `:88`, `:100-101` (raw `severity`/`status` values as labels), `:126`, `:140`, `:152`, `:165-183`; `src/components/admin/view/orders/OrderReceiptModal.tsx:40-46` (status labels, shown in both languages), `:197`, `:200`, `:281`, `:287`, `:308`, `:322`, `:325`, `:333`, `:337`, `:246`; `src/components/admin/view/health/HealthSystemCard.tsx:118` (`label="Cron"`)
- Effective: yes
- What is wrong: the integrity views take no language at all; the receipt translates some rows and not others (the order-status options, "Customer", "Phone", "Subtotal", "Grand Total (VAT Inclusive)", "Payment method", "Payment status", "POS sync status", "Reason"); the Health card's Cron label is English in Arabic mode. `':الأصناف المطلوبة'` (`OrderReceiptModal.tsx:246`) starts with the colon, so in right-to-left text it renders before the label; every other Arabic label in the file ends with it (`'ملاحظة العميل:'`, `:236`).
- Evidence: the quoted literals at the lines listed.
- How to reproduce or confirm: switch the console to Arabic and open the Integrity tab and an order receipt.
- Impact: an Arabic-reading operator meets English controls on the status selector of every order and across the integrity tab. Annoyance, no data effect.
- Confidence: confirmed.
- Suggested fix: direction: pass `lang` to the integrity views and translate the remaining receipt rows; move the colon to the end.
- Live step implied: none.
- Fixed since the pinned commit: no. Same literals in `auditcur3` (receipt `:243` for the colon; integrity files identical).

### F-WAV-03-010 Two statements about the POS and permissions are stale or wrong

- Severity: low
- Aspect: Truth of comments and names
- Where: `src/components/admin/view/orders/OrderReceiptModal.tsx:341-349` and `:11-14`; `:6-7`
- Effective: yes
- What is wrong: (a) for `sync_blocked_reason = 'delivery_schema_unconfirmed'` the receipt says "Delivery Lazywait sync is blocked pending Lazywait delivery payload confirmation." That reason is retired: delivery orders reach the POS since 2026-08-27, and the four orders carrying it are parked permanently and `not_retryable` (CLAUDE.md §8). "Pending" tells staff the ticket will still print. (b) The header says accountants' view-only status is "also enforced by RLS"; the server check is `is_admin()` inside the `SECURITY DEFINER` RPC `admin_set_order_status`, not row-level security.
- Evidence: `:347` the quoted English string; `20260918120000…` `if not public.is_admin() then raise exception 'Only admins may change order status'`.
- How to reproduce or confirm: read both against CLAUDE.md §8 and the RPC.
- Impact: low; an operator may wait for a ticket that will never print.
- Confidence: confirmed.
- Suggested fix: direction: reword to "parked permanently; not sent to the POS" and correct the comment.
- Live step implied: none.
- Fixed since the pinned commit: no. `auditcur3/src/components/admin/view/orders/OrderReceiptModal.tsx:338-346`.

### F-WAV-03-011 The receipt offers "Out for Delivery" on pickup orders and lets a delivery order skip it (console half of F-DBM-12)

- Severity: low
- Aspect: Correctness; Data (customer push copy)
- Where: `src/components/admin/view/orders/OrderReceiptModal.tsx:40-46`, `:176-184`; `src/context/AppContext.tsx:256-263`
- Effective: yes
- What is wrong: options are enabled by `canTransitionOrder`, which ignores `order.orderType`; for a pickup order at `ready`, "Out for Delivery" is enabled, and choosing it sends the customer "Your order is out for delivery". The server permits the same (recorded with execution evidence as F-DBM-12-…, `results/findings/DBM-12.md:72-77`).
- Evidence: `AppContext.tsx:259` `ready: ['out_for_delivery', 'delivered', 'cancelled'],`; `OrderReceiptModal.tsx:180` `disabled={!canTransitionOrder(order.status, o.value)}`.
- How to reproduce or confirm: open a pickup order at `ready`; the option is enabled.
- Impact: wrong customer message on a mis-selection. Recorded here so the console fix is not missed when the server is fixed.
- Confidence: confirmed by reading.
- Suggested fix: direction: make the transition map depend on order type on both sides.
- Live step implied: server half is a migration apply (owner action).
- Fixed since the pinned commit: no.

### F-WAV-03-012 The rule-parity test's extraction is looser than its comment says

- Severity: info
- Aspect: Tests; Truth of comments and names
- Where: `src/components/admin/view/integrity/integrityRuleParity.test.ts:23-26`, `:35`, `:42-54`
- Effective: yes
- What is wrong: the comment says codes are extracted from the guard `coalesce((v_rules->>'CODE'), 'true') <> 'false'` so that "a mismatched guard" cannot pass; the regex matches any `v_rules->>'CODE'` anywhere in the whole file (not only the function body), so a guard written `= 'false'` or a read outside the function still counts. The resolver also matches only the exact text `create or replace function public.order_integrity_watchdog()`, so a later redefinition written differently would leave the test reading an older file. Today the result is correct: 18 codes, set-equal to `RULE_CODES`.
- Evidence: `:52` `/v_rules->>'([A-Z_]+)'/g`; recomputed set equality described in the header.
- How to reproduce or confirm: change one guard in a scratch copy of 20261016120000 to `= 'false'`; the test still passes.
- Impact: none today; a weaker check than documented.
- Confidence: confirmed by reading.
- Suggested fix: direction: match the full guard pattern and scope the scan to the function body.
- Live step implied: none.
- Fixed since the pinned commit: no (file identical).
