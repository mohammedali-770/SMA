# WAD-04 findings: console admin panels (legal documents, live orders, loyalty campaigns, loyalty ledger)

Package files (all seven read in full, line 1 to the last, at the pinned commit; blobs recomputed with `git hash-object` on disk and equal to `ledger.tsv`):
`src/components/admin/LegalDocumentsPanel.tsx`, `LiveOrdersPanel.tsx`, `LiveOrdersPanel.test.tsx`, `LoyaltyCampaignsPanel.tsx`, `LoyaltyCampaignsPanel.test.tsx`, `LoyaltyLedgerSection.tsx`, `LoyaltyLedgerSection.test.tsx`.

Method. Every line read against PLAN.md §5.1 and §5.6. Each finding was then checked three ways where it could be: the effective server object read in the migration chain (last definition); a scratch test that renders the real component against a mocked data layer (scratch files live outside the repository, none was added to it); and, for the database half, a disposable clone of `sma_chain_template` (`audit_wad_04_1`, dropped). The three existing test files pass as shipped (30 tests; run with a scratch Vitest config that bypasses the per-file `tsconfig` lookup, because `apps/mobile/node_modules` is not installed here and `apps/mobile/tsconfig.json` extends `expo/tsconfig.base`; that is an environment limit, not a repository defect). Twelve mutants were applied to scratch copies of the three panels and run against the shipped tests; the result is in F-WAD-04-012.

The panels are reached only through `StaffMfaGate` (admin and accountant, AAL2); that is covered by X01 and not re-audited here. The server gates each write path in this package: `legal_documents` writes by `is_admin()` policies (`20260712140000_legal_documents.sql:58-68`), `loyalty_multipliers` writes by `is_admin()` policies (`20260910120000_loyalty_multipliers.sql:131-141`), and `adjust_loyalty_points` by `is_admin()` inside the body (`20260707120900_loyalty_audit.sql:318-320`). No finding here is an access-control bypass; none of the seven files contains `dangerouslySetInnerHTML` (`grep -c` prints 0 for each; the pattern matches a scratch line containing it), builds a URL from data or exports CSV, and the mobile screen that shows legal text renders it as plain `<Text>` (`apps/mobile/src/features/legal/LegalDocScreen.tsx:61`). The ledger read selects six named columns, not `*` (`src/lib/api.ts:396`).

No critical and no high findings. Four findings are medium.

Also checked and found clean (so a later reader need not repeat it): a customer with a null name does not crash the ledger (`mapProfile` returns an empty string; run, row rendered); `loyaltyCampaigns.create` trims both names (`src/lib/loyaltyCampaignsApi.ts:73-74`); `campaignState` boundaries match `loyalty_multiplier_for` (`starts_at <= p_at`, `ends_at >= p_at`, `20260910120000_loyalty_multipliers.sql:160-163`); the server clamps a deduction at zero and records the applied delta (run: 20 points, deduct 50, balance 0, ledger row -20); an accountant cannot reach the adjust buttons (`SettingsPanel.tsx:71` `pointsLocked = isAccountant || !loyaltyMutationsEnabled`, and the RPC refuses a non-admin); the receipt's VAT fallback of 15 is dead for stored orders because `vat_amount` is persisted (`OrderReceiptModal.tsx:85-88`).

### F-WAD-04-001 Loyalty point adjustments commit on one click with no confirmation, no reason and no upper bound

- Severity: medium
- Aspect: destructive or immediate action, money, authorization, data, failure, concurrency and idempotency
- Where: `src/components/admin/LoyaltyLedgerSection.tsx:122-141` (`setPoints`), `:256-269` (`handleAddPoints`, `handleDeductPoints`), `:339-359` (the +50, -50 and +100 buttons); `src/lib/api.ts:430-436` (`adjustPoints` never sends a reason); `supabase/migrations/20260707120900_loyalty_audit.sql:310-336` (`public.adjust_loyalty_points`)
- Effective: yes. `adjust_loyalty_points(uuid, integer, text)` appears only in `20260707120800_loyalty.sql` (superseded) and `20260707120900_loyalty_audit.sql`, and the console calls the three-argument form.
- What is wrong: each of the three quick buttons calls `setPoints` directly, and the typed "Add" and "Deduct" buttons do the same after one `parseInt`. There is no confirmation, no field for a reason, no ceiling on the typed amount and no confirmation that states what the amount is worth. The RPC applies the delta relative to the live balance (so a stale row cannot corrupt it), but it has no upper bound other than the `integer` range, and it stores the reason `Admin adjustment` for every console call because the console passes none. A points balance is redeemable at checkout at `discount_per_point` (default 0.10 riyal per point), so a typed 5000 instead of 500 is a 450-riyal credit, and one typed digit more is ten times that.
- Evidence: `LoyaltyLedgerSection.tsx:340` `onClick={() => setPoints(customer, currentPoints + 50)}`; `:256-261` `const val = parseInt(adjustmentValue) || 0; if (val > 0) { setPoints(customer, currentPoints + val);`. `src/lib/api.ts:430-433` `async adjustPoints(customerId: string, delta: number, reason?: string)` with the console never passing `reason`. Executed on a clone as an admin at aal2: `adjust_loyalty_points(c, -50)` on a balance of 20 gives balance 0 and a ledger row of -20; `adjust_loyalty_points(c, 2e9)` (two billion points) is accepted (balance two billion, 200 million riyal at the default rate) and a second identical call fails only with SQLSTATE 22003 `integer out of range`; both ledger rows read `adjustment | ... | Admin adjustment`. A rendered test (`scratch/ledger.test.tsx`) clicked `+100` with `window.confirm` spied: `adjustPoints` was called with `["c1",100]` and `confirm` was called 0 times.
- How to reproduce or confirm: clone the template, insert an admin and a customer profile, set `request.jwt.claims` to the admin at `aal2`, call `public.adjust_loyalty_points` with a delta of two billion; render `LoyaltyLedgerSection` with the data layer mocked, click `+100`, observe no prompt.
- Impact: an administrator (the only role that reaches the control) can create an unbounded redeemable liability by a slip of the keyboard, with nothing on screen that states the effect and no recorded reason when the audit question is asked later. The actor is recorded (`created_by`), which is the control that exists. A lost response followed by a second click applies the delta twice because the call has no idempotency key; the screen then shows the balance from the second call only.
- Confidence: confirmed (rendered and executed). Whether Production has any ceiling outside the migration chain is unknown (not read).
- Suggested fix: a confirmation that states the delta, the resulting balance and its riyal value, a required reason passed through `reason`, and a server-side ceiling per call.
- Live step implied: a ceiling in the RPC would be a migration (owner-approved apply); the console part needs none.
- Fixed since the pinned commit: no. Current tree `src/components/admin/LoyaltyLedgerSection.tsx:122-141` and `src/lib/api.ts:441-445` are unchanged in substance, and no newer migration redefines the function (`grep -l adjust_loyalty_points supabase/migrations/*.sql` returns the same two files).

### F-WAD-04-002 The legal-documents editor saves live customer-facing text on one click, accepts blank text, and can switch a policy off

- Severity: medium
- Aspect: destructive or immediate action, inputs, data, truth of comments
- Where: `src/components/admin/LegalDocumentsPanel.tsx:93-111` (`save`), `:278-289` (the Active select), `:309-314` (the Save button); `src/lib/api.ts:1326-1327` (`legalDocs.update`); `supabase/migrations/20260712140000_legal_documents.sql:18-32` (only `not null` on the text columns)
- Effective: yes. `legal_documents` is defined in `20260712140000_legal_documents.sql` and gains only an index in `20260810130000_security_performance_hardening.sql`; no later file adds a length or non-empty check.
- What is wrong: Save writes the row immediately, and the customer app reads active rows (`legal_documents_select_public`, `using (is_active)`), so the change is live for every customer at once, in both languages. The panel states "active ones show in the app" in its subtitle but asks for no confirmation and says nothing at the point of saving. It lets an administrator save an empty title or empty content on an active document, and lets them set an active document inactive (privacy policy, terms), which removes it from the app. Nothing keeps the previous text (F-DBM-03-004), so a blanked document cannot be restored from the database.
- Evidence: `LegalDocumentsPanel.tsx:97-103` `await legalApi.update(selected.id, { title_en: draft.title_en, ... content_ar: draft.content_ar, version: draft.version.trim() || '1.0', ... is_active: draft.is_active, requires_acceptance: ...})`; `:312` `disabled={saving || !dirty}`, which is the only gate. `20260712140000_legal_documents.sql:21-24` `title_ar text not null, title_en text not null, content_ar text not null, content_en text not null`. Rendered test (`scratch/legal.test.tsx`) with the data layer mocked: clearing the English title left the Save button enabled (`SAVE-DISABLED-WITH-EMPTY-TITLE false`) and the update call carried `title_en: ""`; a normal save made 0 `window.confirm` calls.
- How to reproduce or confirm: render the panel against a mocked `legalDocs`, clear a title, click Save, read the payload; or, on a clone, `update public.legal_documents set content_en = ''` as an admin and observe it succeeds.
- Impact: CLAUDE.md §7 and §8 treat edits to the live legal documents as owner-approved writes; in the console the same edit needs no second step. A mistaken blank or deactivation of the privacy policy removes it from the app immediately (the store listings link to it) with no history to restore from.
- Confidence: confirmed for the console and the schema; whether any Production trigger or check exists that the chain lacks is unknown (not read).
- Suggested fix: a confirmation that states "this is live for customers now", refuse blank title or content on an active row, and warn before deactivating a document the stores rely on; keep previous versions (see F-DBM-03-004).
- Live step implied: none for the console; a non-empty check would be a migration (owner-approved apply).
- Fixed since the pinned commit: no. Current `src/components/admin/LegalDocumentsPanel.tsx:93-111` and `:321` are the same code; only the Requires acceptance label and caption changed (current `:291-311`, the fix for F-TAA4-002).

### F-WAD-04-003 The receipt shows a status the database never reached, and never refreshes while open

- Severity: medium
- Aspect: correctness, concurrency, failure, truth of comments
- Where: `src/components/admin/LiveOrdersPanel.tsx:50` (the receipt is a copy held in state), `:99-119` (`handleUpdateStatus`), especially `:115-118`; `src/context/AppContext.tsx:1051-1070` (`updateOrderStatus`, silent return at `:1052-1053`); `src/components/admin/view/orders/OrderReceiptModal.tsx:168-171` (the select is driven by the copy's `status`)
- Effective: yes
- What is wrong: `LiveOrdersPanel` keeps the opened order as `activeReceiptOrder`, a snapshot copy taken at click time. It is never re-read from `orders`, so the receipt does not follow the realtime list. After a status choice, `handleUpdateStatus` writes `{ ...match, status }` into that copy regardless of whether `updateOrderStatus` did anything. `updateOrderStatus` returns silently with no error when `canTransitionOrder` refuses (the order moved on elsewhere), and rolls the list back on a server rejection, but the copy is not rolled back. Both leave the receipt showing a status the order does not hold.
- Evidence: `LiveOrdersPanel.tsx:114-118` `updateOrderStatus(orderId, status); if (activeReceiptOrder?.id === orderId) { const match = orders.find((o) => o.id === orderId); if (match) setActiveReceiptOrder({ ...match, status }); }`; `AppContext.tsx:1052-1053` `const target = orders.find(o => o.id === orderId); if (!target || !canTransitionOrder(target.status, status)) return;`. Rendered tests (`scratch/live.test.tsx`), real `canTransitionOrder`: (A) a receipt opened on a `received` order, the list then delivers `cancelled`; the select still showed `received` (`RECEIPT-SELECT-BEFORE received`), the operator chose Preparing, no update reached the context (`canTransition(cancelled->preparing) false`), and the receipt now showed `preparing` for a cancelled order (`RECEIPT-SELECT-AFTER preparing`); (B) the update is rejected and the list stays `received`, the receipt showed `delivered` (`B-RECEIPT-STATUS delivered`).
- How to reproduce or confirm: run the two scratch tests, or open a receipt in two console tabs and cancel the order in one.
- Impact: in a kitchen with more than one console open, an operator can read "preparing" or "delivered" on the receipt of an order that was cancelled or never advanced. The case-A path raises no error at all; the case-B path raises the global write-error banner but the receipt still contradicts it. The server stays correct, so the harm is a wrong instruction to staff, not a wrong state of record.
- Confidence: confirmed (rendered). How often two consoles are open on one order in Production is unknown.
- Suggested fix: derive the receipt from `orders` by id and drop the optimistic copy; if a copy is kept, roll it back when the context rejects or ignores the change.
- Live step implied: none (console only).
- Fixed since the pinned commit: no. Current `src/components/admin/LiveOrdersPanel.tsx:99-123` (`handleUpdateStatus`, `setActiveReceiptOrder({ ...match, status })` at `:117`) and `src/context/AppContext.tsx:1074` are the same code.

### F-WAD-04-004 Advancing an order's status commits on the select's change event, and each advance messages the customer and cannot be undone

- Severity: medium
- Aspect: destructive or immediate action, failure, data, truth of comments
- Where: `src/components/admin/view/orders/OrderReceiptModal.tsx:168-171` (`onChange={(e) => onStatusChange(...)}`; this file belongs to another package, cited for the control); `src/components/admin/LiveOrdersPanel.tsx:99-114` (the only confirmation, for an unsettled online payment); `src/lib/api.ts:983-996` (`setStatus` fires `push-dispatch` after the RPC); `src/context/AppContext.tsx:254-261` (`ORDER_STATUS_TRANSITIONS`, `delivered: []`)
- Effective: yes
- What is wrong: choosing an option in the native select calls `onStatusChange` immediately. For a paid or cash order there is no confirmation. `setStatus` then calls `admin_set_order_status` and, fire-and-forget, `push-dispatch`, which sends a real push to the customer (CLAUDE.md §7: order-status pushes are live). The transition table is forward-only and `delivered` and `cancelled` are terminal, so a wrong advance cannot be reverted, and `admin_set_order_status` promotes the order's pending loyalty points to spendable on `delivered` (`20260918120000_loyalty_earn_on_settlement.sql:4-5`). Cancelling has its own confirmation in the modal (`OrderReceiptModal.tsx:91-97`), so the two terminal outcomes are treated unequally. The one confirmation that exists says "Online payment for this order has not completed" and does not mention the customer message; it also fires for the `unpaid` state, where no online payment was ever chosen (`needsPaymentConfirm` treats `unpaid` as unsettled, `ordersView.ts:184-187`).
- Evidence: `OrderReceiptModal.tsx:171` `onChange={(e) => onStatusChange(order.id, e.target.value as OrderStatus)}`; `ordersView.ts:184-187` `const unsettled = paymentState === 'pending_online' || paymentState === 'unpaid'; return unsettled && ONLINE_GUARDED_STATUSES.includes(target);` The shipped test "does NOT prompt for a paid order" asserts `updateOrderStatus` is called with `confirm` not called (`LiveOrdersPanel.test.tsx:166-175`), i.e. the missing confirmation is pinned as intended.
- How to reproduce or confirm: open a paid pickup order's receipt and pick Delivered; the change goes straight to the RPC and the push. Whether a closed select in Chrome or Firefox fires `change` on each arrow-key press was not run here (jsdom does not model it); if it does, two key presses advance two statuses and send two messages.
- Impact: a slip on a control that sits in the busiest screen of the console sends an unrecallable customer message and, for Delivered, finalises loyalty earning, with no undo. The server's `push-dispatch` is idempotent per (order, status), which stops a repeat, not a mistaken first send.
- Confidence: likely (the code path is confirmed; the keyboard behaviour is unverified in a real browser).
- Suggested fix: confirm before the terminal Delivered, or give every status change an undo window; state the customer message in the confirmation.
- Live step implied: none (console only).
- Fixed since the pinned commit: no. Current `src/components/admin/view/orders/OrderReceiptModal.tsx:168` and `src/components/admin/LiveOrdersPanel.tsx:99-114` are unchanged in substance.

### F-WAD-04-005 View on the money-owed and verification cards does nothing when the order is not in the in-memory list

- Severity: low
- Aspect: failure, correctness
- Where: `src/components/admin/LiveOrdersPanel.tsx:94-97` (`viewById`); the list is bounded by `src/lib/api.ts:826` (`ORDERS_POLL_LIMIT = 500`) and `src/context/AppContext.tsx:425-426`
- Effective: yes
- What is wrong: both attention cards open a receipt through `viewById`, which resolves the order from the 500 most recent orders held in memory and does nothing when there is no match: no message, no fetch. A failed refund or an unconfirmed payment on an order older than that window shows a View Receipt button that does nothing.
- Evidence: `LiveOrdersPanel.tsx:94-97` `const match = orders.find((o) => o.id === id); if (match) setActiveReceiptOrder(match);`. Rendered test (`scratch/view.test.tsx`): the attention feed returned a failed refund for an order id not in `orders`; clicking View Receipt left no dialog and no alert (`DIALOG-AFTER-VIEW NOTHING HAPPENED alerts 0`). The shipped tests only cover the case where the order is in memory (`LiveOrdersPanel.test.tsx:206-223`, `:257-278`).
- How to reproduce or confirm: run `scratch/view.test.tsx`.
- Impact: the card still prints the order number, amount and payment reference, so the operator is not blind, but the one route to the receipt from a money-owed row silently fails for older orders, and the Live Orders table cannot show them either.
- Confidence: confirmed (rendered). Whether Production volume ever pushes an owed row outside 500 orders is unknown.
- Suggested fix: fetch the order by id when it is not in the list, or say that it is older than the window.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `src/components/admin/LiveOrdersPanel.tsx:94-97` is unchanged (only `OrdersRequiringVerificationCard` gained a `canRead` prop, F-X11-006).

### F-WAD-04-006 The campaign form offers combinations the database refuses, and shows the raw constraint text

- Severity: low
- Aspect: inputs, failure, truth of comments
- Where: `src/components/admin/LoyaltyCampaignsPanel.tsx:278-340` (three independent selects), `:125-164` (`create`), `:202-206` (error notice), `:55-59` and `:72` (the "(deleted)" marker); `supabase/migrations/20260910120000_loyalty_multipliers.sql:84-100` (`loyalty_multipliers_window_ordered`, `loyalty_multipliers_one_scope`, `on delete cascade`)
- Effective: yes
- What is wrong: (1) the comment says the three scope controls are "three independent narrowings", and the form lets an operator choose both a category and a product; the table refuses that (`check (product_id is null or category_id is null)`), so the create fails with the Postgres constraint name. (2) The form accepts an end earlier than the start; the table refuses that too (`ends_at >= starts_at`). (3) The validation helper checks only the multiplier and the names. (4) The error panel is titled "Could not save" for every error, including a failed list read. (5) The comment on `scopeLabel` says a scope whose target was deleted falls back to "(deleted)", but all three foreign keys are `on delete cascade`, so deleting a product, category or branch deletes the campaign; the marker can appear only while the console's catalog has not loaded yet.
- Evidence: `LoyaltyCampaignsPanel.tsx:278-283` "Three independent narrowings, each optional". Rendered test (`scratch/camp.test.tsx`): category and product both chosen, the create was sent with both (`"category_id":"c1","product_id":"p1"`); an end of 1 Dec with a start of 10 Dec was sent unchanged. Executed on a clone (rolled back): `product+category | 23514 ... violates check constraint "loyalty_multipliers_one_scope"` and `end before start | 23514 ... "loyalty_multipliers_window_ordered"`. `20260910120000_loyalty_multipliers.sql:84-86` `branch_id uuid references public.branches(id) on delete cascade, ...`.
- How to reproduce or confirm: as in Evidence.
- Impact: an operator who builds "double points on burgers, only this item" gets a database error naming a constraint they cannot act on. Nothing wrong is stored.
- Confidence: confirmed (rendered and executed).
- Suggested fix: make the product and category selects exclusive, check the window order in `create`, and word the error title by cause.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `src/components/admin/LoyaltyCampaignsPanel.tsx` is byte-identical to the pinned file (`git hash-object` equal); `diff` against the current tree prints nothing.

### F-WAD-04-007 Campaigns go live on creation, can be deleted without a trace, and the claim that a stopped campaign stays next to its orders has no link behind it

- Severity: low
- Aspect: destructive or immediate action, data, truth of comments, auditability
- Where: `src/components/admin/LoyaltyCampaignsPanel.tsx:10-18` (the header claim), `:340-347` (Create), `:416-440` (Stop, Start, Delete); `src/lib/loyaltyCampaignsApi.ts:92-95` (`remove`); `supabase/migrations/20261007120000_audit_trail.sql:350-382` (the five audited tables)
- Effective: yes
- What is wrong: Create has no confirmation, `is_active` defaults to true and `starts_at` may be empty, so a new "x10 on everything" campaign applies to the next order placed. The header says deactivating is preferred because "a stopped campaign that stays visible next to the orders it affected is worth more than a tidy list", but no order or ledger row records which campaign applied: earn rows carry a fixed reason (`'Pending on order ... (credited on delivery)'`, `20260918120000_loyalty_earn_on_settlement.sql:590-591`), and no table references `loyalty_multipliers`. Delete is one click away (with a confirm) and removes the only record. The campaign table is not among the five tables the audit trigger covers (`products`, `product_variants`, `coupons`, `categories`, `app_settings`), and `updated_by` is never set by the console, so neither creation nor deletion is attributed.
- Evidence: `grep -ln "references public.loyalty_multipliers" supabase/migrations/*.sql` prints nothing; the trigger list at `20261007120000_audit_trail.sql:354-380` names five tables; `LoyaltyCampaignsPanel.tsx:342-346` `<Button onClick={() => void create()} disabled={busy} label=...>` with no prompt.
- How to reproduce or confirm: read the greps; create and delete a campaign on a clone and read `loyalty_transactions` for any reference to it.
- Impact: low. The multiplier is capped at 10 and admin-only, and the design note argues the risk is bounded. What is missing is the ability to answer afterwards which campaign paid which points, and who made it.
- Confidence: confirmed for the schema and the console; whether Production has extra audit triggers is unknown (not read).
- Suggested fix: record the applied multiplier on the earn row, add the table to the audit trigger, and prefer deactivation by removing the Delete control or restricting it to never-live rows.
- Live step implied: a migration (owner-approved apply).
- Fixed since the pinned commit: no (file byte-identical; of the migrations that name the table, only `20261017120000_advisor_fixes.sql:215-217` adds anything, three indexes, and `grep -l audit_admin_action supabase/migrations/*.sql` still prints only `20261007120000_audit_trail.sql`).

### F-WAD-04-008 The loyalty tiles show a points value at the default rate when the configured rate is zero

- Severity: low
- Aspect: money, correctness, truth of names
- Where: `src/components/admin/LoyaltyLedgerSection.tsx:58` (`const rate = discountPerPoint || 0.1`); `src/lib/loyaltyStats.ts:44` (`const rate = discountPerPoint || DEFAULT_DISCOUNT_PER_POINT`); `supabase/migrations/20260707120600_app_settings.sql:19` (`check (discount_per_point >= 0)`); `src/components/admin/SettingsPanel.tsx:675` (`parseFloat(e.target.value) || 0`)
- Effective: yes
- What is wrong: the database allows a rate of 0 and `place_order` honours it (`coalesce(v_settings.discount_per_point, 0.10)` replaces only null, `20260707120900_loyalty_audit.sql:193` and every later copy). The console treats 0 as "unset" and substitutes 0.10, so with a rate of 0 the "liability value" tile and the per-customer value show points as worth money that checkout will not give. The settings input produces 0 whenever the field is cleared.
- Evidence: rendered test (`scratch/ledger.test.tsx`): `discountPerPoint={0}` with 100 points held, the value tile read `10.00` (`TILE-VALUE-RATE-0 10.00`), where the server's value is 0.
- How to reproduce or confirm: run the scratch test or render the section with a rate of 0.
- Impact: low. A rate of 0 is unusual, but the tile is the console's only statement of the programme's liability and would be wrong in that case.
- Confidence: confirmed (rendered).
- Suggested fix: treat only null or undefined as unset (`??`), in both places.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `LoyaltyLedgerSection.tsx:58` and `src/lib/loyaltyStats.ts:44` are unchanged. Mutant 7 in F-WAD-04-012 shows no shipped test notices.

### F-WAD-04-009 Three of the four loyalty tiles are labelled as something they are not

- Severity: low
- Aspect: truth of comments and names, money
- Where: `src/components/admin/LoyaltyLedgerSection.tsx:166-212` (the four tiles); `src/lib/loyaltyStats.ts:21-24` (what the figures are); `supabase/migrations/20261008120000_admin_loyalty_stats.sql:46-50` (`admin_loyalty_stats`)
- Effective: yes
- What is wrong: `admin_loyalty_stats` returns two figures: the number of profiles with role `customer` and the sum of their held points. The value tile is `points_total * rate`, i.e. what the outstanding balances are worth. It is labelled "Deducted Points Discount Value", with the Arabic caption "مستقطعة من قيمة الفواتير المكتملة" (deducted from completed invoices) and the English caption "Calculated at active conversions"; nothing in it measures points that were redeemed. The average tile is the same value divided by members, labelled "Average Cashback per User". The members tile is labelled "Active Loyalty Members" in English, but it counts every customer profile whether or not they ever earned a point.
- Evidence: `loyaltyStats.ts:21-24` `/** What those points are worth at the current discount per point. */ value: number | null;`. The shipped test confirms the arithmetic: 1,000,079 points at 0.10 reads `100007.90` (`LoyaltyLedgerSection.test.tsx:65`). Labels at `LoyaltyLedgerSection.tsx:191` `'Deducted Points Discount Value'`, `:197` `'مستقطعة من قيمة الفواتير المكتملة'`, `:169` `'Active Loyalty Members'`, `:203` `'Average Cashback per User'`.
- How to reproduce or confirm: read the migration body and the tile code side by side.
- Impact: a reader of the tile takes outstanding liability for money already given away, or the reverse. Low because the figure beside the caption "Accumulated Point Balances" is right and the value is arithmetic on it.
- Confidence: confirmed.
- Suggested fix: relabel as "Value of outstanding points" and "Average balance value", and "Registered customers".
- Live step implied: none.
- Fixed since the pinned commit: no. Current `LoyaltyLedgerSection.tsx:169`, `:191`, `:197`, `:203` unchanged.

### F-WAD-04-010 Arabic and English strings in these panels: a truncated Arabic word, untranslated headlines and a mislabelled confirmation

- Severity: low
- Aspect: truth of names, internationalisation
- Where: `src/components/admin/LoyaltyLedgerSection.tsx:303` (`'نقب'`), `:148-152`, `:174`, `:315` (`placeholder="Pts"`); `src/components/admin/LiveOrdersPanel.tsx:72` (`'PAID'`), `:170-172` (filter chips print the raw status key); `src/components/admin/LoyaltyCampaignsPanel.tsx:81` (`parts.join(ctx.isRTL ? ' · ' : ' · ')`); `LiveOrdersPanel.tsx:107-111` (confirmation wording)
- Effective: yes
- What is wrong: the Arabic abbreviation for "points" beside every customer's balance is `نقب`, which is not the word for points (`نقطة`) and reads as a different word; the English headline "Corporate Customer Loyalty Metrics (Real-time Live Audit)" and the "● Live Database" tag are shown in Arabic mode unchanged; the paid badge prints `PAID` in Arabic mode while its sibling states are translated; the status filter chips print `received`, `preparing`, `out_for_delivery` and so on, in English in both languages. The `scopeLabel` join has two identical branches, so the language test is dead code. The unpaid-order confirmation says "Online payment for this order has not completed" for any `unpaid` order, including one that never had an online method.
- Evidence: `LoyaltyLedgerSection.tsx:303` `{isRTL ? 'نقب' : 'pts'}` (the string `نقب` appears once in `src` and `apps/mobile`; the search found it in this file, which is its own known positive, and the correct plural `نقاط` appears at `:150`, `:179` and `:191` of the same file); `LoyaltyCampaignsPanel.tsx:81` both separators are U+00B7 (`od -c`: `302 267` twice); `LiveOrdersPanel.tsx:170-172` `: st}` renders the raw filter key. The rendered ledger test found one `نقب` span in Arabic mode.
- How to reproduce or confirm: open the Loyalty tab with the console in Arabic.
- Impact: cosmetic and mildly misleading; class already recorded as F-X14-006 (the `Live Database` tag is named there).
- Confidence: confirmed.
- Suggested fix: use `نقطة` or a localised key from `ADMIN_LOCALES`; localise the filter chips and the paid badge; delete the dead conditional.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `LoyaltyLedgerSection.tsx:303` still reads `'نقب'`.

### F-WAD-04-011 The legal editor writes every field on save, with no version check, and loses unsaved edits silently

- Severity: low
- Aspect: concurrency, data, failure
- Where: `src/components/admin/LegalDocumentsPanel.tsx:89` (the draft reset effect), `:93-111` (`save`), `:162` (selecting another document)
- Effective: yes
- What is wrong: three related behaviours. (1) `save` sends all eight editable fields, not the changed ones, and `legalDocs.update` has no `updated_at` precondition, so two administrators editing different languages of one document overwrite each other: the second save restores the first's stale text. (2) Selecting another document in the list discards a dirty draft without asking. (3) The "Saved" caption does not stay: `save` sets it, then reloads, and the effect keyed on `selected?.updated_at` clears it as soon as the trigger-updated timestamp arrives, so the final state shows no confirmation. In the rendered test the caption appeared in one intermediate render and the final DOM did not contain it (`FINAL textContains Saved: false`).
- Evidence: `LegalDocumentsPanel.tsx:89` `useEffect(() => { setDraft(selected ? toDraft(selected) : null); setSavedOk(false); setPreview(false); }, [selectedId, selected?.updated_at])`; `:97-103` the full-row payload. Rendered test (`scratch/legal.test.tsx`): `SEQ no,SAVED,no`.
- How to reproduce or confirm: run the scratch test; open one document in two tabs, edit English in one and Arabic in the other, save both, and read the row.
- Impact: low (two administrators on one legal document is rare), but the overwrite is silent and the previous text is not kept (F-DBM-03-004).
- Confidence: confirmed for (1) and (3) by reading and by the rendered test; (2) by reading.
- Suggested fix: send only changed fields with `.eq('updated_at', selected.updated_at)` and report a stale save; warn on a dirty switch; keep the caption until the next edit.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `LegalDocumentsPanel.tsx:89` and `:93-111` are unchanged.

### F-WAD-04-012 The shipped tests leave the money-adjacent behaviour of these panels unpinned; seven of twelve mutants survived

- Severity: medium
- Aspect: tests, money, authorization
- Where: `src/components/admin/LoyaltyLedgerSection.test.tsx:128-139` (the only adjustment test), `src/components/admin/LoyaltyCampaignsPanel.test.tsx:46-66` (dates only), `src/components/admin/LiveOrdersPanel.test.tsx:113-346`; `src/components/admin/LegalDocumentsPanel.tsx` has no component test at the pinned commit (`grep -rln "LegalDocumentsPanel" src --include=*.test.*` prints nothing; `src/lib/legal.test.ts` covers the helpers only)
- Effective: yes
- What is wrong: twelve single-line mutants were applied, one at a time, to scratch copies of the three panels (the repository tree was not touched; the copies were restored and compared byte for byte) and run against the three shipped test files plus `loyaltyCampaignState.test.ts`. The baseline is 40 passing tests.
- Evidence: the mutant and its result, one per line:
  - M1 the accountant guard in `handleUpdateStatus` removed: killed (1 failed).
  - M2 the declined confirmation ignored: killed.
  - M3 `viewById` never opens the receipt: killed (2 failed).
  - M4 the `+50` button adds 60: killed.
  - M5 the typed Deduct button adds instead of subtracting: survived.
  - M6 the `+100` button ignores `pointsLocked`: survived.
  - M7 the rate treats 0 as set (`??` for `||`): survived.
  - M8 the ledger row is not updated after an adjustment: survived (the test asserts the tile total and the call arguments, not the row's balance).
  - M9 the multiplier ceiling 10 raised to 100 in the form check: survived.
  - M10 `toIso` returns the raw local string, the defect the file's own comment says review caught on #338: survived.
  - M11 the list shows the UTC date slice: killed (2 failed).
  - M12 Delete without the confirmation: survived.
- How to reproduce or confirm: copy `src`, `design-system` and `apps/mobile/src` to a scratch directory, link `node_modules`, apply a mutant and run Vitest with a root there.
- Impact: the typed Deduct path, the lock that keeps an accountant off the adjust buttons (UI side), the campaign form's validation and its time-zone conversion, and the delete confirmation can each be broken with the suite still green. The server remains the guard for the admin-only rule.
- Confidence: confirmed.
- Suggested fix: add tests for the typed deduction, `pointsLocked`, the row refresh, `toIso` (exported), the campaign validation and delete confirmation, and a first component test for the legal editor.
- Live step implied: none.
- Fixed since the pinned commit: partly. The current tree has `src/components/admin/LegalDocumentsPanel.test.tsx` (one `describe`, the requires-acceptance control only) and adds a `canRead` test in `LiveOrdersPanel.test.tsx:225-242`; the ledger and campaign tests are byte-identical to the pinned ones.

### F-WAD-04-013 Campaign windows are entered in the browser's zone and judged against the browser clock, while the list shows Riyadh dates

- Severity: info
- Aspect: money and time
- Where: `src/components/admin/LoyaltyCampaignsPanel.tsx:50` (`toIso`), `:178` (`const now = new Date()`), `:380-381` (`riyadhDateOnly`)
- Effective: yes, only when the administrator's browser is not on Riyadh time
- What is wrong: this is the defect recorded as F-X14-014, repeated here so the package's reader finds it. The input is read in the browser's zone, the list prints Riyadh dates, and the Live/Scheduled/Ended pill uses the browser clock. The server compares in absolute time, so the pill and the real effect agree only for a browser on Riyadh time.
- Evidence: `LoyaltyCampaignsPanel.tsx:50` `const toIso = (v: string): string | null => (v ? new Date(v).toISOString() : null);`; `:380` `{c.starts_at ? riyadhDateOnly(c.starts_at) : '—'}`. Mutant 10 (F-WAD-04-012) shows no shipped test covers `toIso`.
- How to reproduce or confirm: see F-X14-014.
- Impact: a campaign scheduled from outside Saudi Arabia starts or ends hours off.
- Confidence: confirmed (by reading); see F-X14-014 for the run.
- Suggested fix: as in F-X14-014.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-WAD-04-014 The loyalty ledger has no search, and its "neither repeats nor skips" comment holds only for a static table

- Severity: info
- Aspect: correctness, truth of comments
- Where: `src/components/admin/LoyaltyLedgerSection.tsx:7-12`, `:89-110`; `src/lib/api.ts:396-420` (`loyaltyLedgerPage`)
- Effective: yes
- What is wrong: to adjust one named customer an operator must page through the whole list ordered by name, 50 at a time. The header comment says paging by name then id means "Show more neither repeats nor skips a row between pages"; that holds only while no row is inserted or renamed. The read is offset-based (`.range(from, from + pageSize - 1)`), so a customer who signs up or is renamed during the session shifts every later row by one: a repeat is hidden by the id de-duplication, but a row moved earlier past the offset is skipped for that session.
- Evidence: `api.ts:408-418` `.order('full_name').order('id').range(from, from + pageSize - 1)`; `LoyaltyLedgerSection.tsx:96-102` de-duplicates by id only.
- How to reproduce or confirm: by reading; not run.
- Impact: an adjustment target can be hard to find, and a skipped row cannot be found without reloading. The totals tiles are server-side and unaffected.
- Confidence: likely (by reading).
- Suggested fix: add a name or phone search to the read and use keyset paging.
- Live step implied: none.
- Fixed since the pinned commit: no.

## Reconciliation

This package is not in the critical tier (family `WAD`), so no second independent read is required and none was made. The findings are the first reader's own.
