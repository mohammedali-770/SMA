# WAV-05 findings: console admin views (modal shell, toggle chip, branch sales and availability)

Package files (pinned commit `fe53628`): `src/components/admin/view/shared/ModalShell.tsx`, `ToggleChip.tsx`, and under `src/components/admin/view/stats/`: `BranchAvailability.tsx`, `BranchSalesSection.tsx`, `BranchSalesTable.tsx`, `branchSales.test.ts`, `branchSales.ts`, `statsCopy.ts`.

Current tree (`50a2241`, `auditcur3`): all eight files are byte-identical to the pinned tree (`cmp -s` for each printed nothing), and so are the out-of-package files the findings cite (`StatsPanel.tsx`, `AdminModal.tsx`, `BranchConsole.tsx`, `CallCentreConsole.tsx`, `BranchCard.tsx`, `LiveModeBadge.tsx`, and `BranchEditModal.tsx:193-195`). `admin_order_stats` is still defined only in `20260806130000_admin_ranged_orders_and_stats.sql`. So every finding below is "Fixed since the pinned commit: no", with the same line numbers in both trees.

How it was checked: every file was read in full. The three suites that cover these files (`branchSales.test.ts`, `ModalShell.test.tsx`, `StatsPanel.test.tsx`) were run in a scratch copy of `src/` outside the repository (vitest 4.1.12): 83 passed. A scratch test file (not in the tree) drove chained and stacked dialogs and rendered `ToggleChip`; its outputs are quoted below. No SQL was executed: `admin_order_stats` is read from its migration file. Nothing under the pinned worktree outside `results/` was edited.

Authorization (§5.6): these views are display only. The figures come from `admin_order_stats`, which raises `42501` unless `is_staff()` (`20260806130000_admin_ranged_orders_and_stats.sql:184-186`), and `is_staff()` is admin or accountant at AAL2 (`20260810143000_remove_anon_role_helper_rpcs.sql:99-100`). No action in this package writes anything. No `dangerouslySetInnerHTML`, no URL built from data, no export; branch names render as text.

## Summary

| ID  | Severity | Title                                                                                                               | Effective today |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------- | --------------- |
| 001 | medium   | "Branch Sales" and per-branch "Avg ticket" count cancelled and unpaid orders, beside a revenue tile that does not  | yes             |
| 002 | low      | Branch status ignores the delivery and pickup switches; "Temporarily unavailable" and "for maintenance" overstate | yes             |
| 003 | low      | ModalShell loses focus when one dialog replaces another, and stacked dialogs share one inert flag and one Escape  | yes             |
| 004 | low      | ToggleChip's state words default to English: the Arabic branch editor shows "التوصيل ON"                          | yes             |
| 005 | low      | The branch-sales card shows a constant "Realtime Sync" pill whatever the live mode, and its Arabic says otherwise | yes             |
| 006 | low      | Smaller display defects: zero-sales line while loading, "1 branches closed", language drift, Arabic search        | yes             |
| 007 | low      | Comments that disagree with the code, test-only production code, and a parity test that cannot see the SQL        | yes             |

No critical or high finding.

### F-WAV-05-001 "Branch Sales" and per-branch "Avg ticket" count cancelled and unpaid orders, beside a revenue tile that does not

- Severity: medium
- Aspect: money and time, truth of names, correctness
- Where: `src/components/admin/view/stats/BranchSalesSection.tsx:101-103` (bar amount), `:139-140` (heading "Branch Sales", "Ranked by sales"); `src/components/admin/view/stats/BranchSalesTable.tsx:80-88` (Sales and Avg ticket columns); `src/components/admin/view/stats/branchSales.ts:9-12`, `:91-110`; `src/components/admin/StatsPanel.tsx:94-102`, `:127-133`; `supabase/migrations/20260806130000_admin_ranged_orders_and_stats.sql:196-204` (`public.admin_order_stats`)
- Effective: yes. Fixed since the pinned commit: no (all cited files unchanged; same lines in `auditcur3`).
- What is wrong: the per-branch figure labelled "Sales" (Arabic «المبيعات») is `sum(o.total)` over every order of the branch, of every status, with no filter: cancelled orders, unpaid online orders and orders the POS never accepted all count as sales, and the ranking and "Avg ticket" are computed from the same set. The revenue tile two rows above is filtered to delivered orders and says so ("From delivered orders", `StatsPanel.tsx:131`). Nothing on the branch card tells the reader its "Sales" is a different, larger quantity, so the branch figures do not add up to the revenue figure and a branch with many cancellations ranks as a top seller. The code comments know this (`branchSales.ts:9-12`: "this is not the delivered-only figure the revenue KPI shows, and the two were never the same number"), and a test pins it (`branchSales.test.ts:43-54`, cancelled 50 counted in sales 175), but the screen does not say it.
- Evidence: `20260806130000_admin_ranged_orders_and_stats.sql:197-203` `select o.branch_id, coalesce(sum(o.total), 0) as sales, count(*) as order_count from public.orders o where o.branch_id is not null group by o.branch_id`; compare `:191` `coalesce(sum(o.total) filter (where o.status = 'delivered'), 0) as delivered_revenue`. `StatsPanel.tsx:98` `(stats?.branches ?? []).map(b => [b.branch_id, { sales: b.sales, orderCount: b.order_count }])`. `statsCopy.ts:24-25,39-40` `branchSales: 'Branch Sales'`, `ranked: 'Ranked by sales'`, `colSales: 'Sales'`, `colAvgTicket: 'Avg ticket'`. The suite passes with the cancelled order counted: `branchSales.test.ts:52` `expect(rows[0].sales).toBe(175);`.
- How to reproduce or confirm: on a local clone of the chain, as an admin at AAL2, place two orders at one branch, cancel one, deliver the other; `select public.admin_order_stats()` returns `delivered_revenue` equal to the delivered total and `branches[0].sales` equal to both totals. Not executed here (static reading of the function body); the client side was run in `branchSales.test.ts`.
- Impact: an administrator or accountant reading the dashboard sees branch "sales" and average tickets inflated by cancelled and unpaid orders, inconsistent with the revenue tile, and may report or compare branches on them. No money moves; the Reports panel is the workaround.
- Confidence: confirmed (the SQL filter is absent in the only definition; the client passes the value through unchanged)
- Suggested fix: direction only: either aggregate per-branch sales on the same basis as the revenue tile (delivered, or paid), or relabel the figure and its average as "order value, all statuses" in both languages.
- Live step implied: a server-side change is a migration redefining `admin_order_stats` (owner-approved apply, §5/§8); a relabel ships with the console deploy only.

### F-WAV-05-002 Branch status ignores the delivery and pickup switches; "Temporarily unavailable" and "for maintenance" overstate

- Severity: low
- Aspect: correctness, truth of comments and names
- Where: `src/components/admin/view/stats/branchSales.ts:26-34`, `:48-51` (`branchStatusOf`); `src/components/admin/view/stats/statsCopy.ts:16-18`, `:43-46`, `:73-76`; `src/components/admin/view/stats/BranchSalesTable.tsx:27-44`; `src/components/admin/view/stats/BranchAvailability.tsx:9-13`, `:99-157`
- Effective: yes. Fixed since the pinned commit: no.
- What is wrong: status is derived from `isActive` and `deliveryTemporarilyClosed` only. The `Branch` type also carries `deliveryEnabled` and `pickupEnabled` (`src/types.ts:39-41`), and `BranchCard` toggles all four (`BranchCard.tsx:174-190` Delivery and Pickup chips, `:194` the delivery pause, `:276` open/close). So: (a) an active branch with both channels switched off is listed "Open" and counted operational; (b) an active branch whose delivery is paused is "Temporarily unavailable" with reason "Delivery paused", although pickup still takes orders; on a pickup-only branch the pause changes nothing for customers; (c) every inactive branch gets the reason "Closed for maintenance" / «مغلق للصيانة», whatever the reason was. The comments claim the opposite of (c) and miscount the flags: `branchSales.ts:29` "These are exactly the two booleans `BranchCard` toggles", `statsCopy.ts:16-18` and `BranchAvailability.tsx:12-13` "the model has no free-text reason, so none is invented". The maintenance wording does match the console's own button (`BranchCard.tsx:281` "Close Branch Maintenance"), so it is a convention, not data.
- Evidence: `branchSales.ts:48-51` `if (!branch.isActive) return 'closed'; return branch.deliveryTemporarilyClosed ? 'temporarily_unavailable' : 'open';`. `statsCopy.ts:45-46` `reasonTemporary: 'Delivery paused', reasonClosed: 'Closed for maintenance',`. The tests pin only the two flags (`branchSales.test.ts:111-128`); none passes `deliveryEnabled` or `pickupEnabled`.
- How to reproduce or confirm: `branchStatusOf({ isActive: true, deliveryTemporarilyClosed: false })` returns `'open'` and the function cannot see `deliveryEnabled: false, pickupEnabled: false`; render `StatsPanel` with such a branch and open the availability breakdown: it is listed under Open.
- Impact: the availability breakdown, whose purpose is "which branches are closed?", can list a branch that accepts no orders as open, and describe a delivery pause as the branch being unavailable. An operator acting on it checks the wrong branch. Display only.
- Confidence: confirmed (static; the derivation has no input for the two channel flags)
- Suggested fix: direction only: derive status from all four flags (no channel enabled reads as closed or unavailable; a delivery pause on a branch still taking pickup reads as "delivery paused", not unavailable), drop the asserted maintenance reason or make it the console's actual term in both places, and correct the comments.
- Live step implied: none (client change, console deploy)

### F-WAV-05-003 ModalShell loses focus when one dialog replaces another, and stacked dialogs share one inert flag and one Escape

- Severity: low
- Aspect: correctness (accessibility), failure
- Where: `src/components/admin/view/shared/ModalShell.tsx:78-82` (opener captured at render), `:105-116` (inert set and cleared unconditionally), `:119-138` (restore), `:141-150` (document-level Escape); reachable callers `src/components/ops/BranchConsole.tsx:528-541` (item sheet closes and a close dialog opens in one handler) and `src/components/ops/CallCentreConsole.tsx:427` (detail panel closes and the pause dialog opens)
- Effective: yes for the chained case; the stacked case is latent (no caller found that keeps two dialogs open at once; each pair needs a click on the inert page). Fixed since the pinned commit: no.
- What is wrong: (a) the opener is read from `document.activeElement` during the new dialog's first render. When a handler inside dialog A closes A and opens B in the same update, that element is a button inside A, which is then removed. When B closes, `opener.focus()` targets a detached node and focus falls to `<body>`, which is exactly the outcome the file's own comment at `:90-93` calls "losing their place on the page entirely". (b) Each shell sets `inert` on `#root` on mount and removes it on unmount without counting, so closing an inner dialog while an outer one stays open makes the page behind interactive again; and each shell adds its own `document` keydown listener, where `e.stopPropagation()` does not stop the other listener, so one Escape closes both.
- Evidence: scratch test (outside the repository) with `AdminModal`: a sheet whose button runs `setSheet(false); setDialog(true)`, then Escape on the second dialog, printed `ACTIVE AFTER CHAIN CLOSE: BODY`. Two dialogs mounted together, one Escape, printed `STATE AFTER ONE ESCAPE: false/false` (both `onClose` called). Closing only the inner of two printed `ROOT INERT WITH OUTER STILL OPEN: false outer present: true`. Code: `:80-81` `if (openerRef.current === null && typeof document !== 'undefined') { openerRef.current = document.activeElement as HTMLElement | null; }`; `:112-114` `root.removeAttribute('inert');`; `:145-146` `e.stopPropagation(); onClose();`.
- How to reproduce or confirm: in the branch console, open an item tile's sheet, choose "close item", then cancel the close dialog with Escape; `document.activeElement` is `body`. The existing suite has no chained or stacked case (`ModalShell.test.tsx` `describe` blocks at `:57`, `:92`, `:112`, `:163`, `:195`, `:250`).
- Impact: a keyboard or screen-reader cashier loses their place after every close-item and pause-from-detail flow. The stacked case would expose the page behind a still-open dialog if a future caller nests dialogs.
- Confidence: confirmed for (a) and for the mechanism of (b) by the scratch test in jsdom (which does not enforce `inert`, so the inert-attribute result is exact and the focus result is if anything optimistic); the stacked case's reachability in production is suspected-absent, settled by listing every simultaneous dialog pair.
- Suggested fix: direction only: let a chained dialog inherit the replaced dialog's opener (or capture the opener from the last element outside any dialog), and keep a module-level stack so only the top dialog handles Escape and `#root` is released when the stack empties.
- Live step implied: none

### F-WAV-05-004 ToggleChip's state words default to English: the Arabic branch editor shows "التوصيل ON"

- Severity: low
- Aspect: correctness (bilingual UI), inputs
- Where: `src/components/admin/view/shared/ToggleChip.tsx:20-21` (`onLabel = 'ON'`, `offLabel = 'OFF'`), `:50-52`; caller without labels `src/components/admin/BranchEditModal.tsx:193-195` (WAD-01's package)
- Effective: yes. Fixed since the pinned commit: no (`ToggleChip.tsx` identical; `BranchEditModal.tsx:193-195` identical in `auditcur3` after the bilingual-shell merge #543).
- What is wrong: the chip's state words have English defaults and no language input, so any caller that forgets them shows mixed-language state in the Arabic console. `BranchEditModal` passes Arabic labels but no state words for Delivery, Pickup and Open. The other callers pass both (`BranchCard.tsx:179-180,187-188`, `WorkingHoursEditor.tsx:85-86`).
- Evidence: scratch render `render(<ToggleChip on label="التوصيل" onToggle={() => {}} />)` printed `TOGGLE TEXT: التوصيل ON`. `BranchEditModal.tsx:193` `<ToggleChip on={deliveryEnabled} ... label={label('Delivery', 'التوصيل')} />`.
- How to reproduce or confirm: open the branch editor with the console in Arabic; the three channel chips read "… ON"/"… OFF".
- Impact: Arabic-reading administrators see English state words on the branch editor's three channel switches, including the branch Open switch. Cosmetic, but on a control whose state matters.
- Confidence: confirmed
- Suggested fix: direction only: make the state words required, or take the console language and default per language.
- Live step implied: none

### F-WAV-05-005 The branch-sales card shows a constant "Realtime Sync" pill whatever the live mode, and its Arabic says otherwise

- Severity: low
- Aspect: truth of names, failure visibility
- Where: `src/components/admin/view/stats/BranchSalesSection.tsx:142`; compare `src/components/admin/view/LiveModeBadge.tsx:36-39`, `src/context/AppContext.tsx:223,377`
- Effective: yes. Fixed since the pinned commit: no.
- What is wrong: the pill is a literal: `label={lang === 'ar' ? 'تحديث تلقائي' : 'Realtime Sync'}` with `tone="info"`. It shows when the console is polling, when live mode is `off`, and beside a failed stats read. The console has a real indicator that distinguishes these (`LiveModeBadge`: "Live" in mint for realtime, "Auto-refreshing" «تحديث تلقائي» in amber for polling). The Arabic here is that badge's polling wording, so the two languages make different claims, and the English claims realtime. The card's figures are re-read only when `ordersLastUpdated` changes (`StatsPanel.tsx:65-78`), which is the order feed's refresh, not a subscription to the aggregate.
- Evidence: the quoted line `:142`; `LiveModeBadge.tsx:37-39` `const label = isRealtime ? (lang === 'ar' ? 'مباشر' : 'Live') : (lang === 'ar' ? 'تحديث تلقائي' : 'Auto-refreshing');`.
- How to reproduce or confirm: render `StatsPanel` with `ordersLiveMode: 'polling'` or with `ordersApi.stats` rejecting; the pill still reads "Realtime Sync".
- Impact: an operator is told the branch figures are live when they may be stale or failed. Small.
- Confidence: confirmed
- Suggested fix: direction only: drive it from `ordersLiveMode` through `LiveModeBadge`, or remove it.
- Live step implied: none

### F-WAV-05-006 Smaller display defects: zero-sales line while loading, "1 branches closed", language drift, Arabic search

- Severity: low
- Aspect: correctness, inputs (Arabic text), failure visibility
- Where: `src/components/admin/view/stats/BranchSalesSection.tsx:179-220` with `src/components/admin/StatsPanel.tsx:94-102`; `src/components/admin/view/stats/BranchAvailability.tsx:82-89`; `src/components/admin/view/stats/branchSales.ts:128-134`
- Effective: yes. Fixed since the pinned commit: no.
- What is wrong: (a) while `admin_order_stats` is loading, and after it fails, `stats` is null, every row gets zero sales (`StatsPanel.tsx:98` `stats?.branches ?? []`), and the card states as fact "23 branches have no sales" (`statsCopy.ts:51`) instead of a loading or unavailable state; on failure that line sits under the error card. (b) The KPI line is hard-coded outside `STATS_COPY`: English `{closedCount} branches closed` reads "1 branches closed", and the Arabic «فروع مغلقة للصيانة» says "branches closed for maintenance" where the English does not (`:88`). (c) Search lower-cases and matches substrings only; Arabic letter forms are not folded, so «الاحساء» does not find «الأحساء» and a typed diacritic or tatweel defeats the match (`:129-133`); the comment at `:123-127` claims only case-insensitivity, which is true.
- Evidence: the cited lines; `BranchAvailability.tsx:88` `{closedCount} {isRTL ? 'فروع مغلقة للصيانة' : 'branches closed'}`; `branchSales.ts:132` `row.nameEn.toLowerCase().includes(q) || row.nameAr.toLowerCase().includes(q)`.
- How to reproduce or confirm: render `StatsPanel` with `ordersApi.stats` pending: the zero-sales line appears with the full branch count; with one inactive branch the tile reads "1 branches closed"; `filterBranchRows(rows, 'الاحساء')` on a row named «الأحساء» returns nothing.
- Impact: brief or persistent misreporting on the dashboard and missed search hits for Arabic names. Display only.
- Confidence: confirmed (static reading; each follows directly from the quoted expressions)
- Suggested fix: direction only: render a loading/unavailable state when `stats` is null, move the KPI line into `STATS_COPY` with plural handling and matching meaning, normalise Arabic forms before matching.
- Live step implied: none

### F-WAV-05-007 Comments that disagree with the code, test-only production code, and a parity test that cannot see the SQL

- Severity: low
- Aspect: truth of comments, dead code, tests
- Where: `src/components/admin/view/shared/ModalShell.tsx:27-35`, `:56-61`; `src/components/admin/view/stats/branchSales.ts:4-7`, `:19-22`, `:65-74`; `src/components/admin/view/stats/statsCopy.ts:10-14`, `:85`; `src/components/admin/view/stats/branchSales.test.ts:315-334`; `src/components/admin/view/shared/ToggleChip.tsx` (no test)
- Effective: yes. Fixed since the pinned commit: no.
- What is wrong: (a) `ModalShell.tsx:28-29` says "`[data-focus-guard]` is excluded so the trap's own sentinels never become a tab stop", but the selector `:31-35` has no such exclusion and the shell has no sentinels (`grep -rn "focus-guard" src` finds only that comment). (b) `:57` documents `dismissable` as governing "Escape and the scrim", but no scrim click handler exists in the shell (`:179-183`) or in `AdminModal`; only Escape and the ✕ close. (c) `branchSales.ts:19-22` and `statsCopy.ts:10-12` say a branch's sales are "every order the console currently holds", but the figures now come from `admin_order_stats`, which sums every order in the database for all time. (d) `buildBranchSalesRows` (`:65-74`) has no production caller (only `branchSales.test.ts`; `StatsPanel.tsx:18` names it in a comment while calling `buildBranchSalesRowsFromTotals`), and the exported type `StatsCopy` (`statsCopy.ts:85`) has no user (`grep -rn "StatsCopy\b" src` outside the file: no result; the same grep finds the definition, so the term works). (e) The parity test "produces exactly the rows the in-memory pass produces" (`branchSales.test.ts:327-334`) compares two client functions on hand-typed totals; it cannot fail if `admin_order_stats` diverges from the in-memory rule, which is the drift its comment (`:316-319`) says it guards. (f) `ToggleChip`'s handler-side disabled guard (`ToggleChip.tsx:39-41`) and `aria-pressed` have no test.
- Evidence: the quoted lines; greps as stated.
- How to reproduce or confirm: read the cited lines; change the SQL `sum(o.total)` to a filtered sum and the suite stays green, because no test reads the SQL.
- Impact: a maintainer trusting these comments misjudges what the trap excludes, what closes a dialog and what period the figures cover; dead code invites a second, divergent copy of the sum rule.
- Confidence: confirmed
- Suggested fix: direction only: correct the comments, delete `buildBranchSalesRows` and `StatsCopy` or use them, move the parity assertion to a SQL suite against the function, and add a small `ToggleChip` test.
- Live step implied: none
