# MOR-02 findings: mobile order and orders

Package files, each read in full from disk at the pinned tree, in one range per
file: `apps/mobile/src/features/order/variantSelection.test.ts` (1-115),
`apps/mobile/src/features/orders/OrdersScreen.tsx` (1-39, compressed, read
as-is), `ReceiptScreen.tsx` (1-282), `branchNumberCard.test.ts` (1-98),
`cancelledOrderWiring.test.ts` (1-91), `loyaltyEarnState.test.ts` (1-63),
`loyaltyEarnState.ts` (1-50), `orderConfirmation.test.ts` (1-329),
`orderConfirmation.ts` (1-216), `orderConfirmationSqlParity.test.ts` (1-281),
`ordersRefresh.test.ts` (1-160).

Method. I applied lens §5.1 to every line and §5.5 to both screens. All seven
test files ran locally with `vitest run --no-cache`: 7 files, 84 tests, all
passed. I compared the TypeScript state machine clause by clause with the
newest SQL definitions: `customer_order_state`
(`20260828090000_customer_order_state_inflight.sql:55-`),
`pos_confirmation_channel_active` (`20260724120000…:175-193`),
`lazywait_pos_ref_is_usable` (`20260721120000…:153-167`) and
`customer_pos_resend_limit` (`20260724120000…:93-94`). I compared the loyalty
mirror with `admin_set_order_status` (`20260918120000…:760-790`) and its SQL
test.

I ran four mutants against `orderConfirmation.ts`. They ran in a scratch copy
under the session scratchpad, with `strings.ts` and `quantityLimit.ts` copied
next to it and the migrations directory symlinked read-only. Mutants M2 (drop
the `skipped` channel rule) and M3 (drop the `trim()` in `hasUsablePosRef`) were
killed. M1 and M4 survived; see 002 and 003. The scratch copy was compared back
to the original with `cmp`, and nothing in the worktree was edited. No database
was needed and nothing live was touched. Prettier was not run on the compressed
`OrdersScreen.tsx`, because this run forbids it outside `results/`. The file was
readable as-is.

No critical or high findings.

### F-MOR-02-001 The receipt reports loyalty points as credited for an online order paid after delivery, which the server never credits

- Severity: low
- Aspect: correctness, mirror parity, loyalty
- Where: `apps/mobile/src/features/orders/loyaltyEarnState.ts:44-49` (`loyaltyEarnState`); comment claim at `:21-23`; test gap in `apps/mobile/src/features/orders/loyaltyEarnState.test.ts:37-41`
- Effective: yes (shipped client code); the triggering data shape is believed rare (see Confidence)
- What is wrong: the server decides once, inside the `delivered` transition. `admin_set_order_status` promotes `earn_pending` only `if p_status = 'delivered' … and (v_order.payment_method is distinct from 'online' or v_order.payment_status = 'paid')` (`supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:760-763`). `delivered` is terminal, and the latest `confirm_order_payment` (`20261003120000_moyasar_only_payments.sql:2170-2229`) contains no loyalty promotion. So an online order that is delivered unpaid and paid afterwards never earns. The server test pins exactly that: `supabase/tests/loyalty_earn_on_settlement_test.sql:237` "CASE 5b — AND PAYING AFTER DELIVERY IS TOO LATE", and `:263` raises if it credits. The client reads payment state at render time instead: `if (order.paymentMethod !== 'online') return 'credited'; return order.paymentStatus === 'paid' ? 'credited' : 'pending';` (`loyaltyEarnState.ts:48-49`). For that order it says `credited`. The header says the two suites "are written to the same four cases so a divergence shows up as a disagreement" (`:22-23`). The server suite has a CASE 5b that the client suite lacks, so this divergence shows up nowhere.
- Evidence: the lines above. `grep -c "v_order.payment_status"` over the latest `confirm_order_payment` body returns 1, so the search is a known positive. A grep for `earn` and `loyalty` in the same body returns nothing.
- How to reproduce or confirm: `loyaltyEarnState({status:'delivered',paymentMethod:'online',paymentStatus:'paid',loyaltyPointsEarned:64})` returns `'credited'`. In a cloned local database, follow `loyalty_earn_on_settlement_test.sql` CASE 5b: the balance stays unchanged and no `earn` row is written.
- Impact: the customer's receipt claims points were credited when their balance did not move. No points are minted. Reachability is narrow. `customer_order_state`'s own comment says the session flow "does not even create an order until the charge is CAPTURED, so this only ever matches a legacy order-first row" (`20260828090000…:79-81`). That leaves legacy order-first online orders.
- Confidence: confirmed for the logic divergence. Reachability for new orders is suspected to be nil. A read-only count of delivered online orders with `paid_at` later than their delivered transition would settle it.
- Suggested fix: carry a server-derived fact for the earn state, such as the existence of the `earn` ledger row, instead of re-deriving it. Or add the CASE 5b shape to the client suite and model it. Separately, the owner may want to decide whether late payment should earn at all; that is a server rule.
- Live step implied: none for the display fix beyond an EAS build. Any server rule change is a migration apply.

### F-MOR-02-002 The SQL/TS parity tripwire pins only the SQL side; a TS-only divergence passed every suite

- Severity: low
- Aspect: tests, mirror parity, truth of comments
- Where: `apps/mobile/src/features/orders/orderConfirmationSqlParity.test.ts:27-34` (claim), `:230-249` (SQL-only pin); mirror at `apps/mobile/src/features/orders/orderConfirmation.ts:115-117`
- Effective: yes
- What is wrong: the header claims that "a TS-only change that diverges from the SQL goes red". The test pins the full SQL clause sequence. It checks the TypeScript only at five sampled inputs, at `:188`, `:195`, `:202`, `:212` and in the clause-order tests. Mutant M1 replaced `if (o.syncState === 'pending' || o.syncState === 'awaiting_payment') {` with `if (o.syncState === 'pending') {`. The SQL still says `when p_sync_state in ('pending','awaiting_payment') then 'sending_to_branch'` (pinned at `:244`). Both `orderConfirmation.test.ts` and this file passed: "Tests 34 passed (34)". Under M1 a paid order at `awaiting_payment` derives `branch_failed_retry_available` and offers Resend. The helper bodies `pos_confirmation_channel_active` and `lazywait_pos_ref_is_usable` are also unpinned. A later migration changing either would move the SQL side silently. They match today: I compared them by hand, and the SQL trim set equals the JS `trim()` whitespace set.
- Evidence: the mutant run output above. `orderConfirmation.test.ts` exercises `awaiting_payment` only inside the cancelled-order shapes (`:240`), where the status short-circuits before it is reached.
- How to reproduce or confirm: apply M1 to a scratch copy and run both suites. Both stay green.
- Impact: low today. `confirm_order_payment` moves `awaiting_payment` to `pending` in the same update that sets `paid` (`20261003120000…:2216-2224`), so the paid + `awaiting_payment` shape is not normally reachable. The tripwire is weaker than documented, though, and that weakness hides exactly the drift it exists to catch.
- Confidence: confirmed (mutant survived).
- Suggested fix: drive the TS function over a shared table of the SQL clauses' inputs, one row per clause, and assert each result. Pin the two helper bodies as well.
- Live step implied: none.

### F-MOR-02-003 The presentation invariants skip the three cancelled-refund states; a cancelled order rendered as a success passed

- Severity: low
- Aspect: tests
- Where: `apps/mobile/src/features/orders/orderConfirmation.test.ts:16-30` (`ALL`), used by `:64-90`; table rows at `apps/mobile/src/features/orders/orderConfirmation.ts:180-182`
- Effective: yes
- What is wrong: `ALL` is typed as `CustomerOrderState[]` but is not exhaustive. It lists 13 states and omits `cancelled_refund_pending`, `cancelled_refunded` and `cancelled_refund_failed`. The invariant "claims success only after a usable branch confirmation", the branch-number-card rule and the resend rule therefore never run over those three. Mutant M4 changed `cancelled_refunded` to `tone:'success',success:true,…,showBranchNumber:true`, and all 34 tests passed. The only checks on those states (`:270-281`) assert title, body and `canResend`.
- Evidence: mutant output "Tests 34 passed (34)". `grep -c "cancelled_refunded:{.*success:true"` returned 1 on the mutated copy, so the mutation applied.
- How to reproduce or confirm: apply M4 to a scratch copy and run the suite.
- Impact: a regression could put the green "Order confirmed" hero on a cancelled, refunded order with no failing test.
- Confidence: confirmed.
- Suggested fix: derive `ALL` from `Object.keys` of the presentation table, or make it a `satisfies Record<CustomerOrderState, …>` so a new state cannot be left out.
- Live step implied: none.

### F-MOR-02-004 A collected pickup order is labelled "Delivered" / «تم التوصيل» in the order history

- Severity: low
- Aspect: bilingual copy, correctness
- Where: `apps/mobile/src/features/orders/OrdersScreen.tsx:23` (`STATUS_KEY`), `:32` (filter label `pick('Delivered','تم التوصيل')`), `:36` (`statusLabel={t(STATUS_KEY[item.status])}`); strings at `apps/mobile/src/i18n/strings.ts:370` (`status_delivered: 'Delivered'`) and `:738` (`'تم التوصيل'`)
- Effective: yes
- What is wrong: `order_status` has one completion value, `delivered`, for both fulfilment types. A pickup order completes `ready` → `delivered` (`20260918120000…:645`, `when 'ready' then p_status in ('out_for_delivery', 'delivered', 'cancelled')`). The history screen maps it to "Delivered" / «تم التوصيل» (literally "delivery done") with no `orderType` branch, both in the status pill and in the filter chip. Loyalty is pickup-only, so most loyalty orders are pickup orders. `CLAUDE.md` §7 records the same kind of defect fixed for the `ready` push (pickup copy sent to delivery orders).
- Evidence: the lines quoted. `OrderCard.tsx:59` renders `statusLabel` unchanged.
- How to reproduce or confirm: render `OrdersScreen` with a mapped order `{orderType:'pickup',status:'delivered'}`. The pill reads "Delivered".
- Impact: a pickup customer is told their order was delivered. The copy is wrong in both languages, and nothing operational is lost.
- Confidence: confirmed.
- Suggested fix: choose the completion label by `orderType`, for example "Collected" / «تم الاستلام», and name the filter neutrally ("Completed" / «مكتمل»). The Arabic needs a native read.
- Live step implied: EAS build.

### F-MOR-02-005 Three comments in the receipt path no longer describe the code

- Severity: low
- Aspect: truth of comments
- Where: `apps/mobile/src/features/orders/ReceiptScreen.tsx:4-5`, `:117-126`; `apps/mobile/src/features/orders/orderConfirmation.ts:147-150`
- Effective: yes (comments only)
- What is wrong: (1) `ReceiptScreen.tsx:4-5` says the screen "renders from ONE server-derived state — `deriveCustomerOrderState`". It actually calls `orderConfirmationState` (`:45`, `:192`), and so does `ConfirmationHero`. That function adds four client-only states keyed on `orders.status`, which are not server-derived. Its own doc says `customer_order_state` "takes no status" (`orderConfirmation.ts:202-203`). (2) The JSDoc for the Resend handler (`ReceiptScreen.tsx:117-126`) sits directly above the Directions JSDoc (`:127-136`) and the `branch` lookup, about 45 lines from `resend` (`:169`), so it documents nothing near it. (3) `orderConfirmation.ts:147-150` says that for sending and verifying states "'it will appear here once the branch issues it' is a true statement". That copy was removed: `branchNumberCard.test.ts:145-170` asserts no such phrase exists. The card renders only when `p.showBranchNumber && branchNumber` (`:135`), so the flag no longer means "a number is still expected" on its own.
- Evidence: the lines quoted.
- How to reproduce or confirm: read the cited lines side by side.
- Impact: a maintainer could reason about a "pure server mirror" that is not one. That is relevant because `orderConfirmationSqlParity.test.ts` deliberately covers only the status-blind half.
- Confidence: confirmed.
- Suggested fix: correct the three comments and move the Resend JSDoc above `resend`.
- Live step implied: none.

### F-MOR-02-006 Two unused imports in ReceiptScreen

- Severity: low
- Aspect: dead code
- Where: `apps/mobile/src/features/orders/ReceiptScreen.tsx:24` (`StyleSheet`), `:29` (`color`)
- Effective: yes
- What is wrong: `StyleSheet` and the `color` token are imported and never referenced. `grep -n "StyleSheet\|\bcolor\b"` finds only the import lines and the JSX attribute `color={colors.ember}` (`:237`), which is the prop name, not the token. The same grep finds `colors.ember` as a known positive.
- Evidence: the grep above.
- How to reproduce or confirm: run `tsc --noUnusedLocals` on the mobile project, or the grep.
- Impact: none at run time.
- Confidence: confirmed.
- Suggested fix: remove both imports.
- Live step implied: none.

### F-MOR-02-007 OrdersScreen.tsx is machine-compressed

- Severity: info
- Aspect: maintainability
- Where: `apps/mobile/src/features/orders/OrdersScreen.tsx:23-39`
- Effective: yes
- What is wrong: the ledger lists the file as `compressed`. Lines 28, 29, 31, 35, 36 and 39 each carry a whole component section, for example the entire `load` callback on line 29. Reviewing a diff to it is hard, and `path:line` citations cover whole functions. Recorded as the plan requires (§2.1).
- Evidence: `ledger.tsv` kind `compressed`. Line 36 alone holds the loading, error, empty, filtered-empty and list branches.
- How to reproduce or confirm: open the file.
- Impact: review quality only.
- Confidence: confirmed.
- Suggested fix: format it with the repository's Prettier config in a dedicated change.
- Live step implied: none.

### F-MOR-02-008 A failed refresh of the order history is silent, and the stale list stays up with no notice

- Severity: low
- Aspect: failure visibility
- Where: `apps/mobile/src/features/orders/OrdersScreen.tsx:29`
- Effective: yes
- What is wrong: `catch(e){if(!hasData.current)setError(failureMessage(e,t,{subsystem:'orders',op:'load_orders'}));}`. Once one load has succeeded, a later failure on focus or pull-to-refresh is swallowed. The spinner stops, and the old statuses stay on screen with no error, toast or timestamp. The failure is not reported either. `failureMessage` is the call that reports (`apps/mobile/src/lib/errors/reportFailure.ts:65-71` returns `t(reportFailure(err, options).messageKey)`), and it is skipped once data exists. In-flight loads are also unordered, so a slow focus load can overwrite a newer refresh.
- Evidence: the line quoted.
- How to reproduce or confirm: load the screen online, go offline, then pull to refresh. The list stays the same and no message appears.
- Impact: a customer can read an out-of-date status, such as "Preparing" for an order that is ready, believing the refresh worked. The receipt screen polls on its own, so the effect is limited to the list.
- Confidence: confirmed by reading; not executed on a device.
- Suggested fix: on failure with data present, show a non-blocking notice and still report the failure.
- Live step implied: EAS build.
