# DELTA-12: staff console panels and their tests (25 files)

Files, at tip 6220ee3: the staff console panels, views and tests listed in `DELTA-12.tsv`. Every diff between fe53628 and 6220ee3 was read whole, and each changed hunk was read in the context of the current file. Files under 400 lines were read whole; of the large files, `MenuManagementPanel.tsx` and `SettingsPanel.tsx` were read whole, and `ReportsPanel.tsx` only at its two hunks and the two places that use the changed value.

Method. For each changed claim I went to the artifact: the confirm texts in `src/lib/confirmCopy.ts` against the chain database (clone of `sma_chain_template`, dropped afterwards; the template was only read), the branch-delete prompt against `pg_constraint`, the stats labels against `admin_order_stats`, the integrity line against `order_integrity_health_summary`, the cancel text against `set_order_refund_enrollment`, and the broadcast confirm against the `push-dispatch` broadcast arm and `customer_push_device_counts`. I did not run the vitest suites: the delta tree is read-only and a run writes caches into it. Test claims were checked by reading each assertion against the code under test and asking what input makes it fail.

What held. The old product image is removed only after `updateProduct` resolves true (`MenuManagementPanel.tsx:177-195`, with `removeByUrl` skipping a file another product or banner still uses, `src/lib/api.ts:1350-1366`). The CSV import now passes the live product list so a repeat row is refused (`MenuManagementPanel.tsx:310`, `:379`; `calculations.ts:358-359`, `:465-469`). The branch-delete prompt names the true cascade: the chain catalog shows fourteen cascading foreign keys to `branches` (the same fourteen as `BRANCH_CASCADE_TABLES`), `orders` restrict, `checkout_sessions` no action, `admin_push_outbox` set null, and campaign redemptions and credential reveals cascade one level down. The three branch switches ask only in the turning-off direction, and `place_order` does refuse an inactive branch (`if not found or not v_branch.is_active then raise exception 'The selected branch is not available'`). The stats labels match the SQL: `delivered_revenue` filters `status = 'delivered'`, while `total_amount` and the branch sums span every order. The stranded-orders line uses the four field names the health function returns, and `stranded > 0` is one of the conditions that makes the state `failing`. `NumericCommitField` has no double write on Enter and no write on Escape (traced by hand; the new tests focus the input, which the older test did not). No critical or high finding.

### F-DELTA-12-001 The pickup-only switch still writes the moment it changes; the confirmation fix covers two of the three switches the earlier finding named

- Severity: low
- Aspect: destructive and live settings (§5.6), truth of tests and comments
- Where: src/components/admin/SettingsPanel.tsx:774 (pickup-only select); the two that now ask are at :611-617 and :697-703; src/components/admin/SettingsPanel.loyalty.test.tsx:1-6 and :82-147
- Effective: yes
- What is wrong: F-WAD-08-005 named three loyalty selects that write on `onChange`: programme enabled, expiry enabled and pickup only. The delta adds a confirmation to the first two and leaves the third. The select "Restrict Points to Pickup Orders" still calls `updateLoyaltySettings` directly, which queues a write 600 ms later. Both money-path functions read `loyalty_pickup_only`, so the change decides at once whether a delivery order earns or redeems points for every customer. The new test file's header describes the fix as covering "the programme switch and the points-expiry switch", so a reader of the tests would not see the gap.
- Evidence: `SettingsPanel.tsx:774` `onChange={(e) => updateLoyaltySettings({ pickupOnly: e.target.value === 'true' })}`, beside `:611-616` `if (window.confirm(loyaltyProgrammeConfirmMessage(next, isRTL))) updateLoyaltySettings({ isEnabled: next });`. `AppContext.tsx:314` `const SETTINGS_FLUSH_MS = 600;` and `:1279` `settingsFlushT.current = setTimeout(flushSettings, SETTINGS_FLUSH_MS);`. On the chain database, `select count(*) from pg_proc where proname in ('place_order','compute_order_snapshot') and prosrc like '%loyalty_pickup_only%'` returned 2. The test file has `describe` blocks only for the programme switch and the expiry switch.
- How to reproduce or confirm: render `SettingsPanel` with the pattern in `SettingsPanel.loyalty.test.tsx`, open the Loyalty tab, change the "Restrict Points to Pickup Orders" select; `updateLoyaltySettings` is called with no `confirm` call.
- Impact: a mis-click on a select changes who can earn and spend points on delivery orders until someone flips it back. No balance changes and the flip is reversible, so the harm is bounded; the loyalty terms treat a reduction in what held points are worth as notice-bearing, which is why the confirmation was added to the other two.
- Confidence: confirmed (code read; test shape read)
- Suggested fix: direction only: a confirmation for the restricting direction, with a test beside the other two.
- Live step implied: none (console deploy)

### F-DELTA-12-002 The test that keeps the branch-delete prompt honest scans migrations for one single-line shape and misses three others

- Severity: low
- Aspect: tests, truth of names
- Where: src/components/admin/branchDeletion.test.ts:63-80 (scan at :67-75, assertions at :77-79); src/lib/branchDeletion.ts:25-44 (comment and `BRANCH_CASCADE_TABLES`)
- Effective: yes (it is the test that runs)
- What is wrong: the comment says the test "fails if a migration adds or drops one without this list moving with it", and the case is named "is exactly the set of tables whose foreign key to branches cascades". The scan takes the table name from the last `create table public.<name>` line it saw in the same file and records it when a later line matches `references public.branches(id) on delete cascade`. It therefore misses a cascade added by `alter table ... add column`, one written across two lines, one in a quoted `"public"."name"` create, and in a file with no earlier `create table public.` line it skips the line silently. A future table hung off `branches` in any of those shapes would leave the prompt incomplete with a green suite, which is the defect the test exists to prevent. `toHaveLength(14)` pins only today's count.
- Evidence: the scan logic copied into a throwaway node snippet printed, for synthetic migration text: the single-line create case `["t_ok"]` (positive control), an `alter table ... add column branch_id ... references public.branches(id) on delete cascade` case `[]`, a two-line `references public.branches(id)` newline `on delete cascade` case `[]`, a quoted `create table if not exists "public"."t_quoted"` case `[]`, and an alter after an unrelated create `["t_first"]` (wrong table, so it would at least fail loudly). The real set is right today: on a clone of the chain database `select conrelid::regclass, confdeltype from pg_constraint where contype='f' and confrelid='public.branches'::regclass` lists fourteen `c` rows equal to `BRANCH_CASCADE_TABLES`.
- How to reproduce or confirm: run the scan regexes from `branchDeletion.test.ts:70-73` over the four synthetic strings above.
- Impact: none today. A later migration in one of the missed shapes would make the confirmation under-report what the delete removes, with no failing check.
- Confidence: confirmed (executed on synthetic text; live catalog agrees today)
- Suggested fix: direction only: read the set from a database catalog in a SQL suite, or widen the scan to statement level.
- Live step implied: none

### F-DELTA-12-003 Text left behind by the delta still states what the delta removed or disproved

- Severity: low
- Aspect: truth of comments and names
- Where: src/components/admin/SettingsPanel.tsx:219 (Arabic Brand header); src/components/admin/MenuManagementPanel.test.tsx:9-12 and :163; src/components/admin/SettingsPanel.tsx:289-301 (VAT comment, already F-WAD-08-010)
- Effective: yes (copy and comments)
- What is wrong: (a) the Brand tab no longer has any terms-of-use field, but its Arabic heading still reads "تخصيص الهوية وشروط الاستخدام والضريبة" ("brand identity, terms of use and tax"); the English heading was left as "Brand Corporate Design & VAT Rules", so the two languages disagree about what the tab holds. (b) The menu panel test header says category delete is where "the blast radius is larger (every product in the category is disabled)", and an inline comment says "deleting a category disables every product in it". The same delta replaced the confirm text with the true rule: a category that still has products cannot be deleted (`products.category_id` is `on delete restrict`, `20260707120200_catalog.sql:38`). (c) The VAT comment still says receipts "recompute tax from the LIVE rate", while `OrderReceiptModal.tsx:85-88` says historical receipts do not once `vatAmount` is stored (the earlier finding, unchanged).
- Evidence: `SettingsPanel.tsx:219` `{isRTL ? 'تخصيص الهوية وشروط الاستخدام والضريبة' : 'Brand Corporate Design & VAT Rules'}`; `MenuManagementPanel.test.tsx:163` `// Larger blast radius: deleting a category disables every product in it.`; `src/lib/confirmCopy.ts` `deleteCategoryConfirmMessage`: "A category that still has products cannot be deleted; move or delete its products first."
- How to reproduce or confirm: read the lines above.
- Impact: small: an Arabic-reading operator is told the tab holds terms it no longer holds; a maintainer reading the test is told a behaviour that does not exist. The new tests do not assert the confirm text for products or categories, so nothing catches the drift.
- Confidence: confirmed
- Suggested fix: direction only: align the Arabic heading and the two test comments with the new behaviour; assert the confirm text.
- Live step implied: none

### F-DELTA-12-004 The broadcast confirmation quotes a count that can be larger than the audience the server will send to

- Severity: info
- Aspect: truth of messages, push (CLAUDE.md §7)
- Where: src/components/admin/PushToolsPanel.tsx:62-77 and :196-200 (count shown); src/lib/api.ts:1453-1458 (`deviceCounts`); supabase/functions/push-dispatch/index.ts:573-597
- Effective: yes
- What is wrong: the number in "Send now to N device(s) with promotions on?" comes from `customer_push_device_counts`, which counts every row with `is_active and promos_enabled` in `push_devices`. Since #535 the broadcast arm also drops devices whose owner has an account deletion in flight (`audience = devices.filter(... !leavingIds.has(d.customer_id))`). The confirmation was reworked in this delta to be the truthful figure, but it still reads the older definition, so it can overstate by the number of such devices. It can only overstate: the server filter only shrinks the audience.
- Evidence: the function body on a chain clone: `count(*) filter (where d.is_active and d.promos_enabled) ... from public.push_devices d`. `push-dispatch/index.ts:586-596` `.in('status', DELETION_IN_FLIGHT)` and `.filter((d) => !d.customer_id || !leavingIds.has(d.customer_id))`. The result line after the send prints the true `targeted` count.
- How to reproduce or confirm: on a local database, give one opted-in device an owner with an in-flight deletion request, call the RPC (counts it) and compare with the broadcast's `targeted`.
- Impact: an operator may be told a few more devices than will receive it; the direction is the safe one and the result line shows the real figure. Recorded because the delta's stated aim is that the number belongs in the sentence you click.
- Confidence: confirmed by reading both bodies; not executed end to end
- Suggested fix: direction only: have the RPC apply the same exclusion, or word the line as an upper bound.
- Live step implied: a migration if the RPC changes (owner approval, named by version)

## Earlier findings touched

Ids are from `results/findings/`. "Fixed" means the defect the finding describes is gone at the tip; evidence is in the current tree.

- F-WAD-05-001 (replacing an image can delete a photo another product uses): fixed. Panel half at `MenuManagementPanel.tsx:177-195` (delete only after `updateProduct` resolves true); the reference check is `src/lib/api.ts:1350-1366`. Tests: `MenuManagementPanel.image.test.tsx:70-119`.
- F-WAD-05-002 (importing a sheet twice duplicates every product): fixed. `MenuManagementPanel.tsx:310`, `:379` pass `products`; `src/utils/calculations.ts:358-359` and `:465-469`. Test: `MenuManagementPanel.test.tsx:240-250`.
- F-WAD-05-004 (delete confirmations did not say what the delete does): fixed. `MenuManagementPanel.tsx:564`, `:634` call the two confirm builders; the cascade claims match the chain catalog (variants and availability cascade, `category_id` restrict).
- F-WAD-05-006 (dialog closes and clears before the write outcome is known): partly. The boolean from `updateProduct` now decides the image cleanup, but the dialog still closes and resets at `:197-211` whatever the outcome.
- F-WAD-05-012 (menu panel tests leave paths unexercised): partly. Image-cleanup and duplicate-row cases are added; the confirm text is still not asserted.
- F-WAD-07-007 (deleted product's sales collapse to one "null" row, unknown category labelled "Sides & Burgers"): fixed. `ReportsPanel.tsx:138` calls `buildProductSales` (`src/lib/reports.ts:153-184`, `UNKNOWN_CATEGORY_LABEL`).
- F-WAD-07-011 (broadcast confirm quoted a count read once at mount, allowed send with "?"): fixed. `PushToolsPanel.tsx:62-81`, `:91-93`, `:196-215`; tests `PushToolsPanel.test.tsx:62-143`. See F-DELTA-12-004 for the remaining definition gap.
- F-WAD-07-012 (a broadcast whose response is lost can be sent twice): partly. A send with status ok now clears the form (`PushToolsPanel.tsx:96-101`); a thrown error or a non-ok status keeps the text (`:102`) and the server still has no idempotency, so a lost response followed by a second click can still send twice. The test at `PushToolsPanel.test.tsx:162-180` pins the kept-text behaviour.
- F-WAD-07-013 (message fields stay editable while the confirmation shows, and it does not show the text): not fixed. The four `Field`s are `disabled={disabled}` only (`PushToolsPanel.tsx:161`, `:167`, `:174`, `:180`).
- F-WAD-07-014 (pinned push tests do not exercise the broadcast): fixed. Seven cases at `PushToolsPanel.test.tsx:62-180`.
- F-WAD-08-001 (loyalty rate and expiry-date inputs turn a blank into 0 or 1 and persist it): not fixed. Same expressions at `SettingsPanel.tsx:578`, `:589`, `:601`, `:718`, `:730`, `:741`.
- F-WAD-08-003 (Brand tab showed eight fields that saved nothing): fixed. `SettingsPanel.tsx:222-242` and the test file. The "saved automatically" line (`:321-323`) is still unconditional.
- F-WAD-08-005 (loyalty switches take effect with no confirmation): partly. See F-DELTA-12-001.
- F-WAD-08-010 (stale comments and copy in SettingsPanel): partly. The VAT comment is still at `:289-301`; see F-DELTA-12-003.
- F-WAD-08-012 (brand colour text boxes persist partial values): not fixed. `SettingsPanel.tsx:254`, `:261`, `:274`, `:281`.
- F-WAD-09-001 (first tile says "Today's Gross Sales" but is all-time delivered revenue): fixed. `adminLocales.ts:9` and the Arabic line; `StatsPanel.test.tsx:363-376`.
- F-WAD-09-002 (average ticket and branch sales count cancelled and unpaid orders without saying so): fixed for the labels (`StatsPanel.tsx:150`; `statsCopy.ts:26`). The figures still span every status, as the labels now say.
- F-WAD-09-003 and F-WAD-09-004 (branch-delete prompt names two cascades and a button by the wrong name): fixed. `branchDeletion.ts:18-39`; `BRANCH_CLOSE_LABEL` at `src/lib/branchDeletion.ts:50-53`.
- F-WAD-09-005 (branch delete leaves vault secrets behind): not fixed, now disclosed in the prompt (`branchDeletion.ts:36`).
- F-WAD-01-005 (branch delete confirmation names two things deleted): partly. The prompt now lists the cascade; the orphaned vault secrets remain, and the prompt says so.
- F-WAV-01-001 and F-WAV-01-002 (Escape writes; Enter commits twice): fixed. `NumericCommitField.tsx:50-54`, `:66-85`, `:105-114`; tests at `NumericCommitField.test.tsx:94-123`.
- F-WAV-01-003 (a server change while focused is never shown): not fixed. The re-sync effect is still gated on `focused.current` (`NumericCommitField.tsx:57-63`, gate at `:59`).
- F-WAV-02-003 (Close Branch, Delivery and Pickup on one click): fixed for the turning-off direction. `BranchCard.tsx:76-87`, `:190-214`, `:296-302`.
- F-WAV-03-002 (cancel confirmation did not state the card refund or the notification): fixed. `OrderReceiptModal.tsx:93` and `confirmCopy.ts` `cancelOrderConfirmMessage`; the refund claim matches `set_order_refund_enrollment`.
- F-WAV-03-001 and F-WAD-04-004 (status select commits on change with no confirmation): fixed outside this slice, in `LiveOrdersPanel.tsx:116` (`window.confirm(orderStatusChangeConfirmMessage(...))`). The modal's select still reports upward at once.
- F-WAV-03-006 (summary did not show the stranded-order cause of "failing"): fixed. `IntegritySummary.tsx:49-70`; test file `IntegritySummary.test.tsx`.
- F-WAV-03-009 (large parts of these views are English only): worsened by one line. The new stranded-orders text is English only (`IntegritySummary.tsx:63-70`).
- F-WAV-04-001 (verification card hides on any failed read): not fixed for administrators. `OrdersRequiringVerificationCard.tsx:51` still sets `data` to null on error and `:75` returns null when the total is zero. For an accountant the card now states the queue is admin-only instead of polling a refused RPC (the F-X11-006 case).
- F-WAV-05-001 (branch sales and average ticket count cancelled and unpaid orders): partly. Labels corrected as above; the basis is unchanged.
- F-WAV-01-008 (accessibility): not fixed; the two files in this slice changed only text-colour tokens, which exist and are covered by the contrast tests.

## Not verified

- I did not run the vitest suites (the delta tree is read-only and a run writes caches into it). Every new test was read against the code under test; none was executed.
- Whether the card-refund job is configured in Production, so whether the cancel confirmation's "refunded automatically" is true there: `invoke_payment_refund_processor` returns without sending unless the payment integration row is enabled for Moyasar and holds a refund trigger secret, and Production state was not read.
- The Arabic wording of every new confirmation and notice (marked in `confirmCopy.ts` and `branchDeletion.ts` as engineering-drafted, awaiting a native read, `docs/OWNER_ACTIONS.md` section 35).
- Live values behind the stats tiles, the push opt-in count and the loyalty switches (no Production read was made).
- `ReportsPanel.tsx` lines outside the two hunks and their uses were not read in this slice; they are unchanged since the pinned commit and were covered in the line pass.
