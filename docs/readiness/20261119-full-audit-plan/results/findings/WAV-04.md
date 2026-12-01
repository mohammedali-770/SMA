# WAV-04 findings: Live Orders view pieces (POS-verification card, orders table, receipt payment block, money-owed card, view helpers, AdminModal)

Package files, all read in full, line 1 to last (twelve files): under `src/components/admin/view/orders/`
`OrdersRequiringVerificationCard.tsx` (110), `OrdersTable.tsx` (145), `PaymentDetails.test.tsx` (135),
`PaymentDetails.tsx` (172), `PaymentsNeedingAttentionCard.test.tsx` (303), `PaymentsNeedingAttentionCard.tsx` (279),
`ordersView.test.ts` (234), `ordersView.ts` (210), `paymentsAttentionView.test.ts` (113), `paymentsAttentionView.ts` (117);
under `src/components/admin/view/shared/` `AdminModal.tsx` (81) and `ModalShell.test.tsx` (287).

Pinned tree: `wt/auditplan` (fe53628). Current tree: `wt/auditcur3` (50a2241). `diff` of every package file against the
current tree: only `OrdersRequiringVerificationCard.tsx` changed (a `canRead` prop, see F-WAV-04-001); the other eleven
files, and `ModalShell.tsx`, are byte-identical.

Supporting code read to judge the package: `src/lib/api.ts:585-730` (`paymentGateway`, `RpcError`, attention types) and
`:1000-1012` (`posConfirmationRequired`); `src/lib/payment.ts:64-80` (`paymentDisplayState`); `src/lib/mappers.ts:247-274`;
`src/components/admin/LiveOrdersPanel.tsx` (render sites, role gates); `src/components/AdminDashboard.tsx:107-316`;
`src/components/admin/view/shared/ModalShell.tsx` (whole file); `list_pos_confirmation_required`
(`20260721120000_lazywait_confirmation_lifecycle.sql:1075-1121`, never redefined later);
`payments_needing_attention_internal` and `list_payments_needing_attention` (`20261013120000_payment_refund_visibility.sql:2141-2310`,
never redefined later); `admin_set_order_status` (`20260918120000_loyalty_earn_on_settlement.sql:600-770`);
`supabase/functions/payment-test-config/index.ts:18-71,174`; failure-code producers in `_shared/moyasarRefund.ts`,
`_shared/moyasarVerify.ts`, `_shared/lazywait.ts:303-347`, `lazywait-sync/index.ts:463,652,691`.

Access control summary (no finding, stated so it is not re-derived). Every server call this package makes is enforced on
the server: `list_pos_confirmation_required` raises 42501 unless `is_admin()` (`:1093-1095`); `list_payments_needing_attention`
the same (`:2303-2304`), and its ungated core is revoked from both client roles (`:2289-2290`); the Verify button calls
`payment-test-config` `verify_order`, which checks `is_admin` (role and AAL2) at `index.ts:71`; the payment record read is
the `payment_records_staff_read` policy (`20260707121300_payments_and_sync.sql:42-43`). The `isAccountant` and
`currentUser.role === 'admin'` checks in the console are presentation only. The console itself requires AAL2 before it renders
(`StaffMfaGate.tsx:40-44`). No critical or high finding.

Observation, not a finding: the "advance an unpaid online order" confirmation (`ordersView.ts:184-187`) is a UI prompt only.
The server deliberately allows the move (`20260918120000_loyalty_earn_on_settlement.sql:737-763` says so in its own comment);
`admin_set_order_status` is `is_admin()`-gated (`:619`), so only an admin at AAL2 can bypass the prompt.

Method note: the two node-environment suites (`ordersView.test.ts`, `paymentsAttentionView.test.ts`) were run with vitest
and passed. The three jsdom suites could not be executed in this checkout: vitest fails to transform them with
`TSConfckParseError: failed to resolve "extends":"expo/tsconfig.base" in .../apps/mobile/tsconfig.json`, because the mobile
workspace's dependencies are not installed. Their assertions were traced by reading, and what that leaves unverified is said in
F-WAV-04-005. No database was needed.

### F-WAV-04-001 The POS-verification card hides itself on any failed read, so an outage looks the same as "nothing to verify"

- Severity: medium
- Aspect: Failure; Truth of comments and names; Staff console (§5.6)
- Where: `src/components/admin/view/orders/OrdersRequiringVerificationCard.tsx:38-48` (load, `catch { if (alive) setData(null); }` at `:42`), `:55-57` (`if (!loading && total === 0) return null;`); render site `src/components/admin/LiveOrdersPanel.tsx:151` (no role gate in the pinned tree); RPC `list_pos_confirmation_required` (`20260721120000_lazywait_confirmation_lifecycle.sql:1082-1118`)
- Effective: yes
- What is wrong: any failure of the RPC sets `data` to null and `loading` to false, so `total` becomes 0 and the card returns null, exactly as for an empty queue. A timeout, a network failure, an RLS or grant regression, or a missing function makes the queue of orders whose POS outcome is unknown vanish without a word. The header says only that the card "self-hides once the queue is empty" (`:12`). The sibling card was built on the opposite rule: `PaymentsNeedingAttentionCard.tsx:18-19` "Any other failed read is SHOWN, because an empty card must never mean 'nothing to refund' when it really means 'could not look'". In the pinned tree there is a second defect on the same path: the card is rendered for every Live Orders viewer, the accountant included (`AdminDashboard.tsx:107,316`), and the RPC refuses everyone but an admin, so an accountant's open tab sent a refused request every 60 seconds and hid the card on the refusal.
- Evidence: `OrdersRequiringVerificationCard.tsx:41-43` `try { const d = await ordersApi.posConfirmationRequired(POS_VERIFY_LIMIT); if (alive) setData(d); } catch { if (alive) setData(null); } finally { if (alive) setLoading(false); }`; `:55` `const total = data?.total ?? 0;`; `:57` `if (!loading && total === 0) return null;`. Server: `20260721120000_lazywait_confirmation_lifecycle.sql:1093-1094` `if not public.is_admin() then raise exception 'Only admins may view orders requiring verification' using errcode = '42501';`. `LiveOrdersPanel.tsx:150-151` renders the card with no condition, while the money card beside it is wrapped in `currentUser.role === 'admin'` (`:146`).
- How to reproduce or confirm: local only. Render the card with `ordersApi.posConfirmationRequired` mocked to reject with any error; `container.textContent` is `''` after the rejection settles, the same as for `{ total: 0, items: [] }`. There is no test of the failure path in this package.
- Impact: an order the POS may or may not have taken (the customer may be waiting for food the kitchen never saw) can sit unseen on the board while the feed is broken; the admin reads the absence of the card as "all clear". The watchdog alerts are a second channel, which is why this is medium rather than high.
- Confidence: confirmed by reading; the code path is short and unambiguous.
- Suggested fix: distinguish a failed read from an empty queue and say it, as the money card does (hide only on 42501 or PGRST202, show anything else).
- Live step implied: console deploy only.
- Fixed since the pinned commit: partly. The non-admin half is fixed: current `src/components/admin/view/orders/OrdersRequiringVerificationCard.tsx:47` `if (!canRead) return undefined;` sends no request and `:64-71` shows an "administrators only" note. The admin half is not: current `:51` `catch { if (alive) setData(null); }` and `:75` `if (!loading && total === 0) return null;` still hide the card on any failure.

### F-WAV-04-002 The orders table prints raw status, POS-state and blocked-reason codes, in English, in the Arabic console

- Severity: low
- Aspect: Correctness; Inputs (non-ASCII and bilingual display)
- Where: `src/components/admin/view/orders/OrdersTable.tsx:218` (`label={order.status}`), `:222` (`label={sync}`), `:223-227` (`{order.syncBlockedReason}`)
- Effective: yes
- What is wrong: every other cell is localised through `ADMIN_LOCALES` or a caller-supplied label function (`paymentBadgeText`, `methodLabelText`, `phoneLabel`), but the order status pill, the POS sync pill and the blocked-reason caption render the stored codes: `out_for_delivery`, `confirmation_required`, `dead_letter`, `delivery_schema_unconfirmed` and the like. With `adminLang === 'ar'` the column headers are Arabic and these three values are English identifiers.
- Evidence: `OrdersTable.tsx:218` `<StatusPill label={order.status} tone={orderStatusTone(order.status)} />`; `:222` `<StatusPill label={sync} tone={syncTone(sync)} />`; `:224-225` `<Text variant="caption" tone="danger" ...>{order.syncBlockedReason}</Text>`. `syncStateOf` returns the raw column value (`ordersView.ts:86`).
- How to reproduce or confirm: render `OrdersTable` with `adminLang="ar"` and one order whose status is `out_for_delivery` and `lazywaitSyncState` is `confirmation_required`; both strings appear verbatim.
- Impact: an Arabic-reading operator has to decode identifiers; a blocked reason such as `delivery_schema_unconfirmed` tells them nothing actionable. No data or money effect.
- Confidence: confirmed by reading.
- Suggested fix: map status, sync state and blocked reason through locale keys, with the raw code as a fallback for an unknown value, as `attentionReasonKey` does.
- Live step implied: console deploy only.
- Fixed since the pinned commit: no. Current `src/components/admin/view/orders/OrdersTable.tsx` is byte-identical (`:218`, `:222`, `:224-225`).

### F-WAV-04-003 The receipt's payment block is English-only in Arabic, shows raw provider and server codes, and a failed read looks like "no payment"

- Severity: low
- Aspect: Correctness; Failure; Inputs (bilingual display)
- Where: `src/components/admin/view/orders/PaymentDetails.tsx:46-55` (load), `:71` (`if (!rec) return null;`), `:97`, `:109`, `:116`, `:124`, `:132` (labels), `:118` (`label={rec.status}`), `:84-86` and `:165-169` (result text)
- Effective: yes
- What is wrong: three things on one block. (1) The five row labels "Payment provider", "Payment ID", "Provider status", "Card", "Note" are hard-coded English although the component takes `isRTL` and localises its other strings (`:66`, `:142`, `:150`, `:159`, `:167`). (2) The provider status pill and the Verify result print raw values: `rec.status` (`initiated`, `paid`, `failed`) and `r.status` or the thrown `e.message` from `invokePaymentTestConfig`, which is the server's English error text. (3) A failed read of `payment_records` is caught and stored as `null`, and `null` renders nothing, the same as an online order with no attempt; staff cannot tell "the read failed" from "no payment was ever attempted".
- Evidence: `PaymentDetails.tsx:50-51` `} catch { setRec(null);`; `:71` `if (!rec) return null;`; `:97` `<DetailRow label="Payment provider">`; `:116-118` `<DetailRow label="Provider status"> <StatusPill label={rec.status}`; `:85` `setResult(e instanceof Error ? e.message : 'error');`; `:167` `{isRTL ? 'النتيجة' : 'Result'}: {result}`.
- How to reproduce or confirm: render with `isRTL` true and a record; the five labels are English. Mock `paymentGateway.record` to reject: `container.textContent` is `''`, identical to the existing "renders nothing when there is no payment record" case (`PaymentDetails.test.tsx:130-134`).
- Impact: an Arabic-reading admin sees an English block, and on a read failure may conclude an online order was never paid for or attempted when the record exists. The Verify action is unaffected, and it can only confirm a genuine paid payment.
- Confidence: confirmed by reading.
- Suggested fix: localise the labels and the status and result values; render a short "could not load payment details" line on a failed read instead of nothing.
- Live step implied: console deploy only.
- Fixed since the pinned commit: no. Current `src/components/admin/view/orders/PaymentDetails.tsx` is byte-identical (`:50-51`, `:71`, `:97-132`, `:167`).

### F-WAV-04-004 Live Orders phone search is a raw substring over a phone stored as `9665...` or `+9665...`, so the local `05...` form finds nothing, and the test pins a shape no stored row has

- Severity: low
- Aspect: Inputs; Correctness; Tests
- Where: `src/components/admin/view/orders/ordersView.ts:153-159` (`matchesOrderSearch`, `o.customerPhone.includes(query)` at `:158`); test `src/components/admin/view/orders/ordersView.test.ts:131-158` (fixture `customerPhone` at `:136`, a local `05…` shape)
- Effective: yes
- What is wrong: the order's phone is copied from `profiles.phone_number` at placement (`20260924120000_place_order_variant_availability.sql:993` `'customer_phone', v_profile.phone_number`), and that column is stored without a leading 0 and with or without a `+`: `20260827090000_admin_search_phone_normalization.sql:11-12` "live Production held five profiles with a phone: FOUR as `9665…` and ONE as `+9665…`", and `:21`, which records that the local `05…` form typed by a person matched 0 of 5. That migration fixed the same trap for the server-side admin search by normalising both sides; the Live Orders search is client-side and was not given the treatment. The search box invites a phone (`LiveOrdersPanel.tsx:183` "Search by order#, client, phone..."). The test asserts matches against a local `05…` fixture, the one shape the measured data does not contain, so it passes while the real case fails. The test comment's reasoning ("Lower-casing a phone number does nothing") is true and not the issue.
- Evidence: quoted above. A stored `9665…` phone searched with the same number written `05…` returns false by inspection of `:158`; Arabic-Indic digits typed into the box also never match.
- How to reproduce or confirm: local only; call `matchesOrderSearch` with a `966...` phone and a `05...` query, or with `+966...` stored and `966...` typed.
- Impact: staff searching for a calling customer by the number as people say it get "No orders" and may conclude the customer has no order. A workaround exists (type the last nine digits).
- Confidence: confirmed for the matching logic; the stored shapes are the 2026-08-27 measurement quoted in the migration header, not re-read live by this audit (Production is out of scope here).
- Suggested fix: compare on a digits-only normalised form of both sides, mapping a leading `0` or `966` to one canonical form and Arabic-Indic digits to ASCII; change the test fixture to a stored shape.
- Live step implied: console deploy only.
- Fixed since the pinned commit: no. Current `src/components/admin/view/orders/ordersView.ts:153-159` and `ordersView.test.ts:136` are byte-identical.

### F-WAV-04-005 The money-owed card's "not shown" tests cannot tell the hidden state from the loading state, so they would pass if hiding broke

- Severity: low
- Aspect: Tests
- Where: `src/components/admin/view/orders/PaymentsNeedingAttentionCard.test.tsx:228-234` ("nothing is owed") and `:236-245` (PGRST202 and 42501); component `PaymentsNeedingAttentionCard.tsx:109-110`
- Effective: yes
- What is wrong: the component returns null both while loading (`state.kind === 'loading'`) and when hidden or empty. Each of these tests waits only until the mock has been called, which happens synchronously in the effect, then yields one microtask, and asserts `container.textContent === ''`. The state update from the resolved or rejected mock is made outside `act`, and nothing in the test waits for a re-render, so the assertion can be satisfied by the loading state. A mutation that rendered the card for an empty result, or for 42501, would plausibly still pass. The refresh-count tests (`:247-294`) and the "said, not hidden" test (`:296-302`, which waits with `findByRole`) are sound.
- Evidence: `:231-233` `await vi.waitFor(() => expect(gateway.attention).toHaveBeenCalled()); await Promise.resolve(); expect(container.textContent).toBe('');`. The same pattern is at `:242-244`. The decision logic is unit-tested separately (`paymentsAttentionView.test.ts:21-44`), but the component branch that applies it is not.
- How to reproduce or confirm: in a scratch copy, change `PaymentsNeedingAttentionCard.tsx:110` to render the card when the total is 0 and run the suite; if "nothing is owed" still passes, the test is vacuous. Not executed: the jsdom suites do not transform in this checkout (method note).
- Impact: the test that is meant to stop the card disappearing wrongly, or appearing wrongly, gives weaker protection than its name says. No runtime effect.
- Confidence: likely. Settled by the mutation run above.
- Suggested fix: wait for a settled state that differs from loading (for example, assert the mock's promise settled inside `act`, or expose a `data-state` attribute and wait for it), then assert emptiness.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `src/components/admin/view/orders/PaymentsNeedingAttentionCard.test.tsx` is byte-identical (`:231-233`, `:242-244`).

### F-WAV-04-006 A ModalShell test is named for the ✕ button but presses Escape

- Severity: info
- Aspect: Truth of comments and names; Tests
- Where: `src/components/admin/view/shared/ModalShell.test.tsx:250-256`
- Effective: yes
- What is wrong: the test "the ✕ still calls onClose exactly once" renders a bare `ModalShell`, which has no ✕ (the close button belongs to `AdminModal.tsx:173-182`), and fires `keyDown` Escape. It checks that Escape calls `onClose` once, which `:163-169` already covers. The ✕ calling `onClose` exactly once is asserted nowhere; `:207-214` clicks it but checks only focus restoration.
- Evidence: `:251` `it('the ✕ still calls onClose exactly once', () => {`; `:253` `withRoot(<ModalShell label="T" ...>`; `:254` `fireEvent.keyDown(document, { key: 'Escape' });`.
- How to reproduce or confirm: read the test.
- Impact: none at runtime; a reader trusting the name believes a path is covered that is not.
- Confidence: confirmed.
- Suggested fix: render `AdminModal`, click the Close button, assert one call; or rename the test.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `src/components/admin/view/shared/ModalShell.test.tsx:251-256` is byte-identical.

### F-WAV-04-007 The POS-verification card lists at most 10 orders and gives no "more not shown" line

- Severity: info
- Aspect: Correctness; Failure (visibility)
- Where: `src/components/admin/view/orders/ordersView.ts:64` (`POS_VERIFY_LIMIT = 10`); `OrdersRequiringVerificationCard.tsx:67-71` (badge), `:78-104` (list)
- Effective: yes
- What is wrong: the RPC returns the total and the oldest N rows. The badge shows the total, but the list stops at 10 with nothing to say that more exist. Its sibling card prints `+N more not shown` (`PaymentsNeedingAttentionCard.tsx:268-272`, `hiddenCount`). Because the list is oldest-first, the newest ambiguous orders, the ones still worth a phone call to the branch, are the ones left off.
- Evidence: quoted lines; RPC ordering `order by coalesce(o.first_pos_sync_failure_at, o.created_at) asc limit ...` (`20260721120000_lazywait_confirmation_lifecycle.sql:1112-1114`).
- How to reproduce or confirm: render with `{ total: 14, items: [10 rows] }`; the badge reads 14 and ten rows show, with no further text.
- Impact: small; the badge does show the true count.
- Confidence: confirmed.
- Suggested fix: reuse `hiddenCount` and the same "+N more" line.
- Live step implied: console deploy only.
- Fixed since the pinned commit: no. Current `ordersView.ts:64` is unchanged and current `OrdersRequiringVerificationCard.tsx` has no "more" line.
