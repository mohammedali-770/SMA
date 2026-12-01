# WAD-07 findings

Package: Console admin panels, part 1: `OperationsHealthPanel.tsx`, `OrderIntegrityPanel.tsx`, `PushToolsPanel.tsx` and its test, `ReportsPanel.tsx` and its test, `SettingsPanel.payments.test.tsx` (7 files, 1,859 lines). Every file was read from line 1 to its last line in the pinned working copy. Each file was then diffed against the current default-branch tip (`50a2241`, the `auditcur3` tree): `OperationsHealthPanel.tsx`, `OrderIntegrityPanel.tsx`, `ReportsPanel.test.tsx` and `SettingsPanel.payments.test.tsx` are byte-identical there; `PushToolsPanel.tsx`, `PushToolsPanel.test.tsx` and `ReportsPanel.tsx` changed. Every finding below says whether it is still present today.

No critical or high findings.

Executed locally: the three tests that bear on this package (`ReportsPanel.test.tsx`, `PushToolsPanel.test.tsx`, `SettingsPanel.payments.test.tsx`) were run in a scratch copy of the pinned `src/` tree outside the repository (38 tests, all green), and then re-run against seven mutant runs of the source (one to two one-line edits each). Results are in F-WAD-07-005, F-WAD-07-014 and F-WAD-07-021. The scratch copy was deleted afterwards. The effective `place_order` body was read from the template database (`sma_chain_template`, read-only, nothing modified) for F-WAD-07-001.

### F-WAD-07-001 The "coupon" discount figures are `(subtotal + delivery fee) - total`, so they also contain loyalty redemptions and the full value of comped orders, and disagree with the Coupon Usage report

- Severity: medium
- Aspect: correctness, money, truth of comments and names
- Where: `src/components/admin/ReportsPanel.tsx:97` (`repDiscounts`), `:108` (day report `disc`), `:125` (branch report `disc`), headline card `:398-406` ("Total Coupon Savings"), table labels `:442` ("Coupons Deduct") and `:471` ("Promo Deduct"), CSV `:202` and `:205` ("Discounts (SAR)"). Contrast `src/lib/reports.ts:109-123` (`buildCouponUsage` sums `discountAmount`) and `src/lib/reports.ts:64-93` (`mapReportOrder` keeps `discount_amount`, drops `loyalty_discount_amount`).
- Effective: yes
- What is wrong: three of the six reports and the headline card derive "discount" as the gap between what the order lines plus delivery would cost and what the order total says. The server's total is `subtotal + delivery_fee - coupon discount - loyalty discount`, and a comped order is then forced to zero. The gap therefore contains the coupon discount, the loyalty-points discount, and the whole value of any comped order. The panel labels the sum "Total Coupon Savings" and "Coupons Deduct". The Coupon Usage report uses the persisted coupon-only `discount_amount`. The feed already carries `loyalty_discount_amount`, but `mapReportOrder` discards it, so the panel cannot split the two.
- Evidence: `ReportsPanel.tsx:97`: `const repDiscounts = deliveredOrders.reduce((sum, o) => sum + Math.max(0, (o.subtotal + o.deliveryFee) - o.total), 0);`. Effective `place_order` in the chain template, read with `select ... from pg_proc where proname = 'place_order'`: the body contains `greatest(0, v_subtotal + v_delivery_fee - v_discount - v_loyalty_discount)` (the same statement is at `supabase/migrations/20260924*_place_order_variant_availability.sql:940`), and then `if v_is_comp then v_comp_amount := v_total; v_total := 0; end if;` (same file `:945-949`). So for a comped order the panel's "discount" equals `subtotal + delivery_fee`, and for a loyalty redemption it equals the points value. `src/lib/reports.ts:116`: `const savings = Number(o.discountAmount) || 0;`.
- How to reproduce or confirm: render `ReportsPanel` with one delivered order that has `subtotal 100, delivery_fee 10, discount_amount 0, loyalty_discount_amount 10, total 100`. "Total Coupon Savings" shows 10 while the Coupon Usage report is empty.
- Impact: an owner or accountant reading "Total Coupon Savings" is told how much was given away in coupons, and gets coupons plus loyalty plus comps. Loyalty redemption is live (pickup only) and the comp feature is built, so the figures differ as soon as either is used. The two reports on one screen then fail to reconcile with no explanation.
- Confidence: confirmed (formula read in both tiers; the effective SQL body checked on the local chain). The size of the gap on real data is unknown, because Production was not read.
- Suggested fix: carry `loyalty_discount_amount` (and a comp marker) through `mapReportOrder`, show coupon, loyalty and comp as separate columns, or rename the totals to "Total discounts".
- Live step implied: none (console change). Renaming CSV headers is a machine-contract change, see F-WAD-07-002.
- Fixed since the pinned commit: no (`src/components/admin/ReportsPanel.tsx:97`, `:108`, `:125`, `:385-387`, `:427`, `:456`, CSV `:187` are unchanged).

### F-WAD-07-002 English labels call VAT-inclusive totals "Net", and "Gross" names two different numbers; the CSV headers that say so are pinned by a test

- Severity: medium
- Aspect: money, truth of comments and names, VAT
- Where: `src/components/admin/ReportsPanel.tsx:202` (CSV `Net Sales (SAR)` = `r.total`), `:443` (English `Net Revenue`, Arabic `صافي المبيعات (شامل الضريبة)`), `:440` (`Sales (Gross)` = subtotal), `:469` (`Revenue Gross` = `totalRevenue` = `Σ o.total`, line `:123`), `:495` (`Net Sales Revenue` = `Σ item.price × quantity`, line `:149`). Pinned by `src/components/admin/ReportsPanel.test.tsx:203-204`, `:240-245`.
- Effective: yes
- What is wrong: order totals are VAT-inclusive: `v_vat := round(v_total - (v_total / (1 + rate)))` (effective `place_order`; `20260924*_place_order_variant_availability.sql:950`). The Arabic day-report header says so ("شامل الضريبة", including VAT). The English header, the CSV header and the product report say "Net". In the same panel "Gross" means the pre-discount subtotal in the day report (`:440`) and the after-discount total including delivery and VAT in the branch report (`:469`). The product report's "Net Sales Revenue" is line price times quantity before any order-level discount and without delivery, so the product rows do not add up to the day report's total. A reader who treats "Net Sales" as ex-VAT, as accounting does, over-reports by 15 percent.
- Evidence: `ReportsPanel.tsx:202`: `"Date,Orders Count,Subtotal (SAR),Delivery Fees (SAR),Discounts (SAR),Net Sales (SAR),VAT Amount (SAR)\n"`; `:203` writes `r.total.toFixed(2)` in that column. Test `ReportsPanel.test.tsx:276` expects the Arabic branch row `العليا,1,110.00,10.00,110.00,0.00` while the day report's subtotal for the same order is 100.00 (`:230`), so "Total Revenue" and "Subtotal" differ by the delivery fee for the same order. The footnote at `:606-613` says the figures are not tax invoices and not for VAT filing, which limits but does not remove the confusion.
- How to reproduce or confirm: render the panel in English with one delivered order (subtotal 100, fee 10, total 110) and read the day table, the branch table and the product table.
- Impact: accountants working from the English console or the CSV can mistake VAT-inclusive totals for net sales. The CSV is explicitly a machine interface (test header comment, `ReportsPanel.test.tsx:6-11`), so a fix has to be coordinated with whoever imports it.
- Confidence: confirmed.
- Suggested fix: label VAT-inclusive columns as such in English and in the CSV (adding a column rather than renaming where an importer may match on names), and use "Gross" for one meaning only.
- Live step implied: none.
- Fixed since the pinned commit: no (`src/components/admin/ReportsPanel.tsx:187`, `:428`, `:425`, `:454`, `:480`).

### F-WAD-07-003 The report is a one-shot snapshot presented as "Realtime", with no refresh and no timestamp, and the export carries neither the branch nor the time it was made

- Severity: low
- Aspect: correctness, truth of comments, data
- Where: `src/components/admin/ReportsPanel.tsx:271` (English "Realtime financial audits and cashier reconciliation logs"; Arabic "تقارير فورية ودقيقة"), the effect at `:60-87` (dependencies are only the range and the branch), `:230` (filename `spicymeal_${selectedReport}_${reportStartDate}_to_${reportEndDate}.csv`).
- Effective: yes
- What is wrong: orders are fetched when the range, branch or validity of the range changes and never again. The panel no longer reads the live order list (`ReportsPanel.test.tsx:33-35`), so an order that reaches `delivered` after the fetch is absent until the operator changes a filter. There is no refresh button and no "as of" time. The CSV name omits the branch, so exports for two branches over the same dates have the same name, and nothing inside the file records the scope or the time of generation (the header row is pinned by tests).
- Evidence: `:87` `}, [rangeIsComplete, reportStartDate, reportEndDate, reportBranchId]);`; no `setInterval`, no refresh control anywhere in the file (read in full).
- How to reproduce or confirm: open the report for the current month, advance an order to delivered in another tab, return: the figures are unchanged.
- Impact: a month-end figure read from a console tab left open is stale, and a per-branch export is indistinguishable from an all-branch export by name.
- Confidence: confirmed.
- Suggested fix: drop "Realtime", add a refresh action and an as-of time, and put the branch in the filename.
- Live step implied: none.
- Fixed since the pinned commit: no (`src/components/admin/ReportsPanel.tsx:256`, `:215`, `:60-87`).

### F-WAD-07-004 The spreadsheet-formula guard misses leading TAB and CR, and nothing tests it

- Severity: low
- Aspect: injection, tests
- Where: `src/components/admin/ReportsPanel.tsx:189-197` (`csvCell`, regex at `:193`).
- Effective: yes
- What is wrong: the guard is `/^[=+\-@]/`. The OWASP CSV-injection list also includes a leading TAB (0x09) and CR (0x0D). No test calls the guard: the only tests anywhere that mention formula injection are in `src/lib/branchImport.test.ts:386-429`, for a different export.
- Evidence: `ReportsPanel.tsx:193`: `if (/^[=+\-@]/.test(s)) s = `'${s}`;`. A search for `csvCell` and `formula injection` in all `src/**/*.test.*` files finds no test of this function (the search term was first checked against a known positive: `branchImport.test.ts:386` contains `'=HYPERLINK(`). Mutant M4 (the guard line deleted) was run in the scratch copy: all 24 tests in `ReportsPanel.test.tsx` still pass.
- How to reproduce or confirm: apply mutant M4 and run `ReportsPanel.test.tsx`.
- Impact: small today. The exported strings are branch, product and category names, coupon codes, order numbers, POS references and sync error text. All are set by administrators, the system or the POS; no customer-entered text (name, phone, note, address) reaches these exports. A name written with a leading tab would pass through. Removing the guard entirely would pass the suite.
- Confidence: confirmed (mutant executed).
- Suggested fix: extend the guard to TAB and CR, and add a test that exports a cell beginning with each of the six characters.
- Live step implied: none.
- Fixed since the pinned commit: no (`src/components/admin/ReportsPanel.tsx:174-181`).

### F-WAD-07-005 The report tests contain checks that cannot fail, and the money columns are never exercised with non-zero data

- Severity: medium
- Aspect: tests, money
- Where: `src/components/admin/ReportsPanel.test.tsx:59-87` (fixture: `items: []`, `vat_amount: 0`, `loyalty_discount_amount: 0`, no coupon), `:290-296` ("counts only DELIVERED orders"), `:225-231` (row values), `:195-278` (CSV contract).
- Effective: yes
- What is wrong: (a) The cancelled-order test asserts `screen.queryByText(/999/)` is null. If the cancelled order were wrongly counted, the headline would read 1,109.00 (110 plus 999), which does not contain the substring `999`, so the assertion passes either way. (b) The fixture has no line items, no coupon, no VAT and no loyalty discount, so the product, coupon and delivery tables, the VAT column and the discount column are never given a number to get wrong. (c) The row-value test checks only the first six columns of the day row (`:230` ends at the VAT separator).
- Evidence: mutants run in the scratch copy of the pinned tree, each followed by `vitest run ReportsPanel.test.tsx` (24 tests): M1 `deliveredOrders = filteredOrders` (cancelled orders counted as sales): 24 passed; M4 guard deleted: 24 passed; M7/M8 VAT and discount doubled in the day report: 24 passed; M9 coupon report emptied: 24 passed. All four survive.
- How to reproduce or confirm: the mutants are one-line edits in a copy of `ReportsPanel.tsx`; run the test file against each.
- Impact: a regression that counts cancelled orders as revenue, doubles VAT, or drops the coupon table would ship green. These are the figures an owner quotes in meetings (the test's own header says so, `:13-15`).
- Confidence: confirmed (executed).
- Suggested fix: add a fixture with items, a coupon, non-zero VAT and a loyalty discount; assert exact cells for every report and CSV; make the cancelled-order test assert an exact total.
- Live step implied: none.
- Fixed since the pinned commit: no (`src/components/admin/ReportsPanel.test.tsx` is identical in the current tree).

### F-WAD-07-006 The Lazywait audit report cannot tell a queued order from "not scheduled", shows raw status codes in both languages, and ignores the sync state it is given

- Severity: low
- Aspect: correctness, truth of names
- Where: `src/components/admin/ReportsPanel.tsx:171-187` (`syncStatusLabel`, `lazywaitReport`), `:578` (`r.status.toUpperCase()`), `src/lib/mappers.ts:205-212` (`mapSyncStatus`), `src/lib/reports.ts:64-93` (`mapReportOrder`), `src/lib/api.ts:205` (the feed's `lazywait_sync_state`).
- Effective: yes
- What is wrong: the report maps the coarse legacy `sync_status` only. The server derives that enum from the real sync state: `pending` and `skipped` become `not_synced`; `awaiting_payment` leaves it unchanged (`supabase/migrations/20260721*_lazywait_confirmation_lifecycle.sql:382-387`: `when v_state in ('pending','skipped') then 'not_synced'`). With no error text, the panel then labels such an order "Not scheduled" (`:174`). An order that is queued, retrying or held for payment is scheduled. The pill shows `NOT_SYNCED`, `PENDING_SYNC` and `SYNC_FAILED` as raw codes in the Arabic console too. `mapReportOrder` drops `lazywait_sync_state` although the report feed returns it.
- Evidence: `ReportsPanel.tsx:174`: `: (isRTL ? 'غير مجدول' : 'Not scheduled');`. Failed, blocked, dead-letter and confirmation-required orders do map to `sync_failed` (`:385` of the migration), so the worst states are not hidden; this is the finding's limit.
- How to reproduce or confirm: render a row whose `sync_status` is `not_synced` and whose `lazywait_sync_state` is `pending`: the error column reads "Not scheduled".
- Impact: reconciling the POS against the app, an operator sees "Not scheduled" for orders that are waiting to be sent. Small.
- Confidence: confirmed.
- Suggested fix: carry `lazywait_sync_state` into the report row and label from it, with translated labels.
- Live step implied: none.
- Fixed since the pinned commit: no (`src/components/admin/ReportsPanel.tsx:156-172`, `:563`).

### F-WAD-07-007 A deleted product's sales collapse into one row under the key "null", and any product the console cannot find is labelled "Sides & Burgers"

- Severity: low
- Aspect: correctness, truth of names
- Where: `src/components/admin/ReportsPanel.tsx:138-153` (pinned `productReport`), especially `:142`, `:146-147`.
- Effective: yes (in the pinned tree)
- What is wrong: `order_items.product_id` is NULL for a deleted product (`ReportOrderItem.productId: string | null`, `src/lib/reports.ts:21`). The report keys a plain object on it, so every deleted product's lines share the key `"null"` and carry the name and category of whichever line came first. The category fallback is a hard-coded `'Sides & Burgers'` (`:146`), so any product the context cannot find, including the whole `null` bucket, is shown in that category. This is the same defect `F-CFG-01-001` reported from `tsc --strict`.
- Evidence: `ReportsPanel.tsx:147`: `if (!map[pId]) map[pId] = { name, category: catName, qty: 0, rev: 0 };`. `node -e "const m={}; m[null]={n:'X'}; console.log(Object.keys(m), !!m[null])"` prints `[ 'null' ] true`.
- How to reproduce or confirm: two delivered orders containing two different deleted products, then the product report: one row.
- Impact: product sales and the product CSV mis-attribute revenue for deleted products; totals of quantity and revenue are unaffected.
- Confidence: confirmed.
- Suggested fix: key a missing product by its name snapshot and use an honest "unknown category" label.
- Live step implied: none.
- Fixed since the pinned commit: yes (`src/lib/reports.ts:153-184` `buildProductSales`, key `deleted:<name>`, and `:142` `UNKNOWN_CATEGORY_LABEL`; called at `src/components/admin/ReportsPanel.tsx:138`). Effective: no today.

### F-WAD-07-008 Every report aggregation is recomputed on every render, over up to 10,000 orders

- Severity: low
- Aspect: performance
- Where: `src/components/admin/ReportsPanel.tsx:96-169` (all aggregations except `deliveredOrders`), `:138-153` (pinned `productReport`, a `products.find` per line item).
- Effective: yes
- What is wrong: only `deliveredOrders` is memoised. The day, branch, product, coupon, delivery and Lazywait aggregations run again on every render, for example on each keystroke in a date field or each change of the report selector, and the product report does a linear `products.find` and `categories.find` per line. The server ceiling is 10,000 orders (`supabase/migrations/20260806*_admin_ranged_orders_and_stats.sql:83`).
- Evidence: code read; not profiled.
- How to reproduce or confirm: profile the panel with a 10,000-order window.
- Impact: a sluggish console on a large window. Not measured.
- Confidence: suspected; a profile with a full window would settle it.
- Suggested fix: memoise the aggregations on `deliveredOrders` and the selected report, and index products by id.
- Live step implied: none.
- Fixed since the pinned commit: partly (`src/lib/reports.ts:153` indexes nothing either; `buildProductSales` is still called per render at `src/components/admin/ReportsPanel.tsx:138`).

### F-WAD-07-009 The report feed carries no payment or refund state, so every delivered order counts as revenue

- Severity: low
- Aspect: money, correctness
- Where: `src/components/admin/ReportsPanel.tsx:91-94` (`deliveredOrders`), `src/lib/reports.ts:38-61` (`ReportOrder`), `src/lib/api.ts:197-209` (`DbReportOrder`), `supabase/migrations/20260806*_admin_ranged_orders_and_stats.sql:118-141` (the projection).
- Effective: unknown (no online-paid revenue exists while online payment is off)
- What is wrong: "revenue" is `status = 'delivered'`, whatever the payment state. The projection selects no `payment_status`, `payment_method` or `refund_state`. For cash orders that is the intended meaning. If online payment is enabled, a delivered order whose payment later fails or is refunded would still be counted, and the panel cannot distinguish it.
- Evidence: the select list at `...admin_ranged_orders_and_stats.sql:120-127` (`o.id, ... o.total, o.coupon_code, o.created_at, o.sync_status, ...`) contains no payment column. `orders.refund_state` exists (`supabase/migrations/20260724*_order_confirmation_state_machine.sql:86-88`: `check (refund_state in ('none','pending','processing','refunded','failed'))`). Whether a refunded order also leaves `delivered` was not established.
- How to reproduce or confirm: on a local clone, set `refund_state = 'refunded'` on a delivered order and call `admin_list_orders_for_range`.
- Impact: dormant while online payment is off and refunds are frozen (`CLAUDE.md` §6). It becomes a revenue overstatement once online payment is live.
- Confidence: suspected; reading `admin_set_order_status` and the refund path for the status a refunded order ends in would settle it.
- Suggested fix: add payment and refund state to the feed and exclude or show refunded orders.
- Live step implied: a migration if the feed changes.
- Fixed since the pinned commit: no (the migration and `src/lib/reports.ts` are unchanged in the current tree).

### F-WAD-07-010 `ReportsPanel.tsx` is classified "compressed" only because of two long string literals

- Severity: info
- Aspect: truth of names
- Where: `src/components/admin/ReportsPanel.tsx:611` (697 characters) and `:612` (429 characters).
- Effective: yes
- What is wrong: nothing in the file is minified. The ledger's rule (`build-ledger.mjs:252`, any line over 400 characters) classified the file as compressed because the Arabic and English footnote paragraphs are single-line string literals. The file was read in full, in place, line by line; no pretty-printing was needed.
- Evidence: `awk 'length($0)>300 {print NR": "length($0)}' ReportsPanel.tsx` prints `611: 697` and `612: 429` and no other line.
- How to reproduce or confirm: run the awk line above.
- Impact: none; recorded because the plan asks that the compressed classification be recorded.
- Confidence: confirmed.
- Suggested fix: none, or wrap the two literals.
- Live step implied: none.
- Fixed since the pinned commit: no (same literals at `src/components/admin/ReportsPanel.tsx:596-597` in the current tree).

### F-WAD-07-011 The broadcast confirmation quoted a count read once at mount, and allowed an unrecallable send with the audience shown as "?"

- Severity: medium
- Aspect: destructive actions, truth of comments, authorization (waste)
- Where: `src/components/admin/PushToolsPanel.tsx:42-44` (counts read once, on mount), `:153-155` (`counts?.promoOptIns ?? '?'`), `:157-165` (Confirm disabled only by `busy`), comment `:27-29`.
- Effective: yes in the pinned tree
- What is wrong: the comment says the confirm sentence "still names the live opt-in count", and `CLAUDE.md` §7 says to read it before clicking. The count is the value read when the panel mounted, which can be hours old on a console left open. When that read failed (`.catch(() => setCounts(null))`), the sentence reads "Send now to ? device(s) with promotions on?" and the red Confirm button is still enabled. The broadcast is immediate and cannot be recalled (`supabase/functions/push-dispatch/index.ts:504-543`). For an accountant (`disabled`), the mount effect still called an RPC the server refuses for non-admins (`customer_push_device_counts` is `is_admin()`-gated).
- Evidence: `PushToolsPanel.tsx:155`: ``: `Send now to ${counts?.promoOptIns ?? '?'} device(s) with promotions on?`)``; `:162`: `disabled={busy !== null}`. The audience definition (`is_active and promos_enabled`) matches the count's, checked at `supabase/migrations/20261010*_customer_push_device_counts.sql:64-66` against `push-dispatch/index.ts:519-522`.
- How to reproduce or confirm: make `deviceCounts` reject, fill the four fields, click "Broadcast promotion…": the confirm line shows "?" and Confirm is clickable.
- Impact: an administrator can send a promotion to the whole opted-in base, which `CLAUDE.md` §7 says is now close to every active device, without seeing how many that is.
- Confidence: confirmed.
- Suggested fix: re-read the count when the confirm opens and block sending while it is loading or failed.
- Live step implied: none.
- Fixed since the pinned commit: yes (`src/components/admin/PushToolsPanel.tsx:62-81` `openConfirm`, `:91-94` `runBroadcast` returns unless `confirmCount.state === 'ready'`, `:196-221`, and `:56-60` skips the read when `disabled`). Effective: no today.

### F-WAD-07-012 A broadcast whose response is lost can be sent twice: the server has no idempotency and the form is kept on error

- Severity: medium
- Aspect: concurrency and idempotency, failure, destructive actions
- Where: `src/components/admin/PushToolsPanel.tsx:54-61` (pinned `runBroadcast`), `src/lib/api.ts:1346-1355` (`invokePush`), `supabase/functions/push-dispatch/index.ts:504-543` (broadcast arm).
- Effective: yes
- What is wrong: `runBroadcast` closes the confirmation, calls the function, and on any thrown error shows the message and leaves the four fields filled and the "Broadcast promotion…" button enabled. A network drop, a browser timeout or a 5xx after the server has already pushed to Expo is indistinguishable from a failure, and the natural reaction is to send again. The function has no idempotency key and no duplicate check; its own comment shows the authors know the hazard for the log write (`index.ts:529-531`: "an admin told it failed would send it again") but the client/network path is not covered. In the pinned tree a successful send also left the form filled.
- Evidence: `PushToolsPanel.tsx:57-60`: `void pushAdmin.broadcast(form).then(setResult).catch((e) => setError(...)).finally(() => setBusy(null));`. `push-dispatch/index.ts:517-543` selects the audience, sends, logs, returns; there is no dedupe on `(titleEn, bodyEn)` or on a client token.
- How to reproduce or confirm: local only: stub `supabase.functions.invoke` to reject after the handler has run, and click Confirm twice. A live reproduction would send a real broadcast and is not permitted.
- Impact: every opted-in customer receives the same promotion twice, an unrecallable customer-visible error on a live channel (`CLAUDE.md` §7). The condition is uncommon but realistic.
- Confidence: likely; measuring the function's duration for the full audience and the invoke timeout would settle how reachable it is.
- Suggested fix: send a client-generated broadcast id and have the function refuse a repeat; keep the failed state visible and label retry as "may already have been sent".
- Live step implied: a function deploy if the function changes.
- Fixed since the pinned commit: partly (`src/components/admin/PushToolsPanel.tsx:97-101` clears the form after an `ok` result; the error path at `:102` is unchanged, and the new comment at `:31-34` states "the server has no idempotency").

### F-WAD-07-013 The four message fields stay editable while the confirmation is showing, and the confirmation does not show the text

- Severity: low
- Aspect: destructive actions
- Where: `src/components/admin/PushToolsPanel.tsx:113-140` (fields disabled only by the `disabled` prop), `:142-172` (confirm row).
- Effective: yes
- What is wrong: the confirm sentence states the audience but not the message, and the message fields remain editable until Confirm is clicked. `runBroadcast` sends `form` as it is at the click (`:57`). Opening the confirm, editing a field, and confirming sends the edited text under a confirmation that was shown for different text.
- Evidence: `Field ... disabled={disabled}` at `:118`, `:124`, `:131`, `:137`; the confirm row at `:151-171` has no reference to `form`.
- How to reproduce or confirm: open the confirm, change the English title, click Confirm: the new title is sent.
- Impact: low; the administrator is looking at the form. The failure mode is a typo corrected "after" confirming, sent live.
- Confidence: confirmed.
- Suggested fix: lock the fields while the confirm is open, or echo the title and body in the confirm.
- Live step implied: none.
- Fixed since the pinned commit: no (`src/components/admin/PushToolsPanel.tsx:156-182` fields, `:193-228` confirm row in the current tree).

### F-WAD-07-014 The pinned push tests do not exercise the broadcast at all

- Severity: low
- Aspect: tests, destructive actions
- Where: `src/components/admin/PushToolsPanel.test.tsx:34-48` (two tests, both about the header counts); the mock `broadcast: vi.fn()` at `:23`.
- Effective: yes in the pinned tree
- What is wrong: the file's header says the line that matters is the broadcast confirmation (`:3-7`), but neither test opens it. The mocked `broadcast` is never asserted on.
- Evidence: mutant M10 in the scratch copy: the "Broadcast promotion…" button's `onClick` changed from `() => setConfirmBroadcast(true)` to `runBroadcast`, so a click sends immediately with no confirmation: `PushToolsPanel.test.tsx`, 2 passed.
- How to reproduce or confirm: apply M10 and run the file.
- Impact: the two-step confirm on an unrecallable action could be removed without any test failing.
- Confidence: confirmed (executed).
- Suggested fix: tests for the confirm, the count, the refusal and the form handling.
- Live step implied: none.
- Fixed since the pinned commit: yes (`src/components/admin/PushToolsPanel.test.tsx` in the current tree adds a "broadcast confirm" suite: fresh count quoted, Confirm disabled while loading or failed, Try again, and an accountant view that asks for no counts).

### F-WAD-07-015 `OperationsHealthPanel`'s error branch is unreachable, and a single failed poll replaces the last good reading with a client-made "unavailable" summary stamped as generated just now

- Severity: low
- Aspect: failure, truth of comments
- Where: `src/components/admin/OperationsHealthPanel.tsx:56-69` (`load`, the `catch`), `:137-140` (comment and `Notice`), `:35-39` (comment on never blanking), `:119` ("Generated"); `src/lib/operationsHealthApi.ts:232-236` (`summary`), `:156-175` (`unavailableOperationsHealthSummary`).
- Effective: yes
- What is wrong: `operationsHealth.summary()` never throws on an RPC error. It returns `unavailableOperationsHealthSummary()`, whose `generated_at` defaults to `new Date().toISOString()`. So the panel's `catch` and its "Fail-visible: a failed poll is shown, never swallowed" `Notice` do not run for a failed poll. Instead one failed poll overwrites the last good reading with a fabricated "degraded" summary where every system is `unavailable` and the header reads "Generated: 0s ago". The comment at `:35-39` says a failing subsystem "must not … disappear every sixty seconds", but a single transient failure blanks all of them. The fabricated summary does not report healthy, which is the right direction (`operationsHealthApi.ts:153-154`).
- Evidence: `operationsHealthApi.ts:234`: `if (error || !data) return unavailableOperationsHealthSummary();`; `:158`: `generatedAt = new Date().toISOString(),`. `OperationsHealthPanel.tsx:119` renders `relativeAge(summary?.generated_at, lang)`.
- How to reproduce or confirm: mock `supabase.rpc` to return `{ error }` once after a good read; the cards flip to unavailable and "Generated" shows the current time.
- Impact: a transient network error looks like every system being down, and the staleness line says the data is fresh. Operators lose the last good state. Dead code and a comment that no longer matches.
- Confidence: confirmed for the RPC-error path (code read); whether a network exception also arrives as `{ error }` depends on the supabase-js version and was not run.
- Suggested fix: keep the last good summary on failure, show its true age, and flag the poll as failed.
- Live step implied: none.
- Fixed since the pinned commit: no (`src/components/admin/OperationsHealthPanel.tsx` and `src/lib/operationsHealthApi.ts` are identical in the current tree).

### F-WAD-07-016 `OrderIntegrityPanel` is English only inside a bilingual console

- Severity: low
- Aspect: correctness, accessibility (language)
- Where: `src/components/admin/OrderIntegrityPanel.tsx:67`, `:78`, `:83`, `:89`, `:96`, `:105-107`, `:118`, `:137`, `:171-173`; `src/components/AdminDashboard.tsx:368` (`<OrderIntegrityPanel canTriage={canTriage} />`, no language passed).
- Effective: yes
- What is wrong: the heading, caption, button, affected-branches line, footer and every success and error message are fixed English strings. Its sibling `OperationsHealthPanel` takes `lang` and is fully bilingual, and the same dashboard passes `adminLang` to it (`AdminDashboard.tsx:353`).
- Evidence: `OrderIntegrityPanel.tsx:105`: `<Text variant="heading" as="h4">Order Integrity Watchdog</Text>`; the component's props are `{ canTriage?: boolean }` (`:38`).
- How to reproduce or confirm: switch the console to Arabic and open Order Integrity.
- Impact: Arabic-reading staff get English-only text on the screen that shows orders at risk of not reaching the kitchen. Small.
- Confidence: confirmed.
- Suggested fix: pass `adminLang` and translate the panel.
- Live step implied: none.
- Fixed since the pinned commit: no (`src/components/AdminDashboard.tsx:376`; the panel is identical).

### F-WAD-07-017 The panel says "Alerts are not dispatched in v1", which stops being true when operations-alert email dispatch is turned on

- Severity: low
- Aspect: truth of comments and names
- Where: `src/components/admin/OrderIntegrityPanel.tsx:107`.
- Effective: yes (displayed text)
- What is wrong: the caption reads "Observe-only shadow mode — no automatic remediation. Alerts are not dispatched in v1." Order-integrity incidents feed the operations alert system (`supabase/migrations/20260723*_smart_operations_alerts_digest.sql:144-145`, `:395`), which has had an email dispatcher since the 2026-09-07 deployment recorded in `CLAUDE.md` §8, held back only by `external_dispatch_enabled`. Whether that flag is on was not read (no live access), so the sentence is true or false depending on an owner setting, and nothing in the panel reads it.
- Evidence: the caption text above; `CLAUDE.md` §8 ("X3 is one step from closed … Only enabling `external_dispatch_enabled` remains").
- How to reproduce or confirm: read `operations_alert_settings.external_dispatch_enabled` live (read-only), which this audit did not do.
- Impact: low; an operator may think a suppressed or acknowledged incident cannot generate mail.
- Confidence: suspected; the live flag value would settle it.
- Suggested fix: reword to name what is true of this panel only, or read the setting.
- Live step implied: none.
- Fixed since the pinned commit: no (`src/components/admin/OrderIntegrityPanel.tsx:107`).

### F-WAD-07-018 Order Integrity's asynchronous loads have no sequencing, so a late answer can show the wrong list or the wrong incident's timeline

- Severity: low
- Aspect: concurrency, correctness
- Where: `src/components/admin/OrderIntegrityPanel.tsx:56-72` (`load`), `:92-97` (`toggleTimeline`), `src/components/admin/view/integrity/IntegrityTable.tsx:195-199` (the timeline is rendered from `timeline` with no id check).
- Effective: yes
- What is wrong: (a) Changing the severity, status or rule filter starts a new `load` while an earlier one may be in flight, and whichever finishes last wins, so the table can show filter A's rows under filter B. (b) `toggleTimeline` stores the timeline with no incident id and the table shows it for whichever row is expanded. Opening A and then B before A's answer arrives, with A answering after B, leaves B displaying A's history. (c) After Acknowledge or Suppress, `load` refreshes the list but the open timeline is not refetched. (d) If the timeline request fails, the row stays on "Loading timeline…" and the error appears only at the top.
- Evidence: `OrderIntegrityPanel.tsx:94-95`: `setExpanded(id); setTimeline(null); try { setTimeline(await orderIntegrity.timeline(id)); }`; `IntegrityTable.tsx:199`: `{timeline ? JSON.stringify(timeline, null, 2) : 'Loading timeline…'}`.
- How to reproduce or confirm: with `orderIntegrity.timeline` mocked to resolve A after B, expand A then B.
- Impact: low probability, but the wrong audit history shown against an incident is misleading on a screen used for triage.
- Confidence: confirmed by reading; not executed.
- Suggested fix: tag the response with the request id or incident id and ignore stale ones.
- Live step implied: none.
- Fixed since the pinned commit: no (`src/components/admin/OrderIntegrityPanel.tsx:56-97` unchanged; `IntegrityTable.tsx` unchanged).

### F-WAD-07-019 Suppressing an incident has no upper bound, in the console or in the RPC

- Severity: low
- Aspect: destructive actions, inputs
- Where: `src/components/admin/view/integrity/integrityView.ts:79` (`clampSuppressHours`: `Math.max(1, Number(raw))`), `src/components/admin/view/integrity/IntegrityTable.tsx:172-179` (`min={1}`, no `max`), `supabase/migrations/20260721*_order_integrity_watchdog.sql:929-931` (only `p_until <= now()` is refused).
- Effective: yes
- What is wrong: an administrator can suppress a payment- or order-integrity incident for any number of hours that the date type can hold, with a free-text reason. The server accepts any future instant and truncates the reason to 500 characters. The incident still counts in the health totals (`...order_integrity_watchdog.sql:697-701`, 749-756), which limits the harm, but it is hidden from the open list and from alert derivation for the whole period, with no reminder.
- Evidence: the three locations above.
- How to reproduce or confirm: local only, as admin AAL2: call `order_integrity_suppress_incident` with a date years ahead.
- Impact: low; a mistyped number of hours can silence an incident for years. Requires an administrator.
- Confidence: confirmed.
- Suggested fix: a sensible maximum on both sides, and show the end time in the confirmation.
- Live step implied: a migration apply if the RPC changes.
- Fixed since the pinned commit: no (same lines in the current tree).

### F-WAD-07-020 `OrderIntegrityPanel` has no test of its own

- Severity: low
- Aspect: tests, authorization
- Where: `src/components/admin/OrderIntegrityPanel.tsx` (the whole component); helper tests exist at `src/lib/orderIntegrityTriage.test.ts` and `src/components/admin/view/integrity/integrityView.test.ts`.
- Effective: yes
- What is wrong: the role gate (`canTriage`) is tested only as a pure function. Nothing renders the panel to prove that an accountant sees no Acknowledge or Suppress control, that a failed load is shown as blocking, or that a suppression without a reason is refused. A search for `OrderIntegrityPanel` in every `*.test.*` file finds no match (the search was run against a term known to match a source file, `OperationsHealthPanel`, which finds `OperationsHealthPanel.test.tsx`).
- Evidence: `grep -rln "OrderIntegrityPanel" src --include=*.test.*` returns nothing.
- How to reproduce or confirm: the grep above.
- Impact: the server enforces `is_admin()` (`...order_integrity_watchdog.sql:926`), so this is defence in depth, but a regression in the wiring would not be noticed.
- Confidence: confirmed.
- Suggested fix: a render test for the three behaviours above.
- Live step implied: none.
- Fixed since the pinned commit: no (no test of the panel exists in the current tree).

### F-WAD-07-021 The payments test pins the console control only; it never varies the stored credential, and it selects the control by position

- Severity: low
- Aspect: tests, money
- Where: `src/components/admin/SettingsPanel.payments.test.tsx:35-45` (`paymentRow` fixture, `has_secret: true`), `:92` (`screen.getAllByRole('combobox')[0]`), `:123-170`; `src/lib/onlinePaymentGate.ts:14-16` and `:28-33`.
- Effective: yes
- What is wrong: the gate allows "online payment ON" for an enabled Moyasar row in live or test mode, and does not consult `has_secret`. The test fixture hard-codes `has_secret: true` and no case varies it, so the question "may online be switched on when no credential is stored" is neither answered nor pinned. The gate's own header states it gates the console control and not the setting: "The settings RPC does not consult it, so a direct call can still turn online payment on". The control is found as the first combobox on the tab, which silently retargets if another select is added above it.
- Evidence: `onlinePaymentGate.ts:28-33` reads `row.enabled`, `row.provider_name`, `row.public_config.mode` only. Mutants in the scratch copy: removing the provider check fails 1 of 12 tests; removing the `enabled` check fails 4 of 12. So the cases that exist are effective.
- How to reproduce or confirm: set `has_secret: false` in the fixture; the switch is still allowed.
- Impact: with online payment on, no stored credential and the provider enabled, customers would see the method fail at the payment step (checkout refuses server-side). Payment is frozen (`CLAUDE.md` §6) and turning it on is an owner action, so reach is limited.
- Confidence: suspected for the credential case (depends on what the server does with a missing key); confirmed that the test cannot tell.
- Suggested fix: decide whether the gate should require a stored credential, test it either way, and select the control by label.
- Live step implied: none.
- Fixed since the pinned commit: no (`src/components/admin/SettingsPanel.payments.test.tsx` and `src/lib/onlinePaymentGate.ts` are identical in the current tree).

### F-WAD-07-022 The payments test and gate record a payment-behaviour change dated 2026-11-18 under the freeze; `CLAUDE.md` §6 records no such exception

- Severity: info
- Aspect: truth of comments, governance
- Where: `src/components/admin/SettingsPanel.payments.test.tsx:5-8` ("test mode allowed since 2026-11-18, testing phase"), `src/lib/onlinePaymentGate.ts:4-10`; `CLAUDE.md` §6.
- Effective: unknown
- What is wrong: `CLAUDE.md` §6 says the provider has not been selected, that `provider_name` is not `moyasar`, and lists only one exception (2026-08-24, `payment-test-config`'s admin gate). The test and the gate describe Moyasar as the named gateway and say that TEST-mode switching was allowed on 2026-11-18. Either the freeze text is stale or the change had an owner exception that is not written where §6 says exceptions are recorded. Nothing in the repository settles which.
- Evidence: the cited lines.
- How to reproduce or confirm: ask the owner; compare with `docs/PAYMENT_POSTPONEMENT.md` and `docs/PAYMENTS.md` (other packages).
- Impact: governance and documentation only; no code defect in this package.
- Confidence: suspected.
- Suggested fix: record the exception, or update §6.
- Live step implied: owner decision.
- Fixed since the pinned commit: no (both files identical in the current tree).
