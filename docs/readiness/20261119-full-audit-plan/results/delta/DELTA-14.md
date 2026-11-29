# DELTA-14: console shell, sign-out, status inks, confirmation copy, small lib fixes

Thirty files, at tip 6220ee3 (earlier pin fe53628). Almost all of this slice is the repair of earlier findings: the console frame follows the console language (F-X14-001, F-X14-002), status text uses ink colours (F-X14-004), sign-out tells the truth (F-TA3-001), the integration save refuses a stale form (F-X09-004), the deletion-review screen finally calls its RPC (F-X11-001), and the destructive confirmations say what the action does (F-TAA4-001, F-TAA4-004).

Method. I read every diff in full, the current file around each hunk (the whole file for every added file, and for the shell, the toggle, `initialData.ts`, `confirmCopy.ts`, `branchDeletion.ts`, `productImages.ts`), and the callers and callees that decide whether a change is safe (`IntegrationCard`, `MenuManagementPanel`, `LoyaltyLedgerSection`, `LiveOrdersPanel`, `useOpsLang`, `opsStrings`, `AccountDeletionReviewPanel`). Claims in new comments and in `confirmCopy.ts` were checked against code and against a clone of `sma_chain_template` (dropped afterwards, the template untouched).

Checked and found true:

- Contrast. Recomputed with the WCAG formula: mint ink 4.85, sky ink 5.02, danger ink 5.52 on their tints; 4.86 or better on cream, white and the second cream surface; dark values 8.84, 6.07, 7.33. `src/index.css` and `design-system/tokens.ts` agree, and `contrastContract.test.ts` pins the mirror.
- `statusInkWiring.test.ts`. I re-ran its icon-only scan in node: 31 hits of a bare hue class across all non-test tsx, every one on a lucide icon, zero offenders.
- `auth.signOut`. `@supabase/auth-js` 2.110.0 `_signOut` (`GoTrueClient.ts:3962-3993`) returns the error and keeps the session unless the status is 404, 401 or 403, exactly as the new comment says. The four regexes in `signOutWiring.test.ts` all match the tip sources.
- `productImages`. `new URL` removes dot segments, so a `..` path cannot slip past the `products/` prefix; the origin test rejects a look-alike subdomain. `removeByUrl` runs only after `updateProduct` resolves true (`MenuManagementPanel.tsx:180-195`), and an admin sees every product and banner row (`products_select_inactive_staff`, `homepage_banners_select_staff`), so the reference count cannot undercount for RLS.
- `BRANCH_CASCADE_TABLES`. `pg_constraint` in the clone: 14 foreign keys to `branches` with `ON DELETE CASCADE`; `orders` restrict, `checkout_sessions` no action, `admin_push_outbox` set null.
- `accountDeletionReviewApi`. Columns and the staff-read policy exist; `authenticated` has no UPDATE on the table; `anon` cannot execute `resolve_account_deletion_request`; its retry guard equals `canRetry`; `has_active_account_deletion` counts `manual_review` as active, so the lock described in the header is real.
- `confirmCopy`. Cancel: the refund-enrolment migration enrols paid, online, non-zero orders on the cancelling UPDATE (`cancelRefundsCard` mirrors it, and overstates only when no captured payment row exists, as its comment says); `admin_set_order_status` reverses points and the coupon usage (`usage_count - 1`). Status moves: `ORDER_STATUS_TRANSITIONS` is forward-only. Product delete: `product_variants`, availability and `loyalty_multipliers` cascade, `order_items.product_id` is set null. Category: `products.category_id` is RESTRICT. `legal_documents` has no history table. `run_loyalty_expiry` sets `loyalty_points = 0`. `adjust_loyalty_points` has no cap (the 1,000 ceiling is console-only, and the file says so). `validate_coupon` applies `max_discount_amount` to both coupon types.

## Findings

### F-DELTA-14-001 A failed catalogue refresh after a successful product save is shown under "Save failed", against the comment that says it must not be

- Severity: low
- Aspect: truth of comments, failure visibility
- Where: `src/context/AppContext.tsx:1125-1132` (`updateProduct`); `src/App.tsx:137-153` (`WriteErrorBanner`, heading `shellSaveFailed`)
- Effective: yes
- What is wrong: `updateProduct` writes the row, then runs `refreshCatalog()` in its own try. Line 1129 says "The row is saved; a failed refresh must not read as a failed save." The catch on line 1130 nevertheless calls `setWriteError(...)`. `WriteErrorBanner` renders every `writeError` under the heading "Save failed" (Arabic: "تعذّر الحفظ"). So a network drop between the write and the refresh shows the administrator a "Save failed" banner for a product that was saved, while the function resolves `true` and the old image is removed.
- Evidence: `AppContext.tsx:1129` `// The row is saved; a failed refresh must not read as a failed save.` and `:1130` `try { await refreshCatalog(); } catch (e) { setWriteError(e instanceof Error ? e.message : String(e)); }`; `App.tsx:145` `{opsT(lang, 'shellSaveFailed')}` over `{writeError}`; `opsStrings.ts` `shellSaveFailed: 'Save failed'`. Read, not run in a browser.
- How to reproduce or confirm: in a console session, edit a product and make the catalogue read fail (offline after the write is sent, or a refused `catalog.all`): the banner reads "Save failed" with the network message, and the row is saved.
- Impact: an administrator may re-enter the edit or believe the price change did not apply. No data loss; the stale table is refreshed by the next poll or reload.
- Confidence: confirmed (static); the browser rendering was not observed.
- Suggested fix: use a separate message ("Saved, but the list could not be refreshed") or leave the refresh error out of `writeError`, so the comment and the banner agree.
- Live step implied: none

### F-DELTA-14-002 The delete-category confirmation does not say that a points campaign scoped to the category is deleted with it

- Severity: low
- Aspect: destructive actions, truth of text
- Where: `src/lib/confirmCopy.ts:67-75` (`deleteCategoryConfirmMessage`); `public.loyalty_multipliers.category_id` (`ON DELETE CASCADE`)
- Effective: yes
- What is wrong: the product confirmation names the points campaign that goes with it; the category confirmation names only the products rule. `loyalty_multipliers.category_id` references `categories(id)` with `ON DELETE CASCADE`, and a category with no products can be deleted, so an administrator confirming "Delete this category?" also deletes any points multiplier scoped to it, running or scheduled, with no mention. This is the same class as F-TAA4-004, which the file was written to close, on the one object it did not cover.
- Evidence: `confirmCopy.ts:71-74` `'Delete this category? A category that still has products cannot be deleted; move or delete its products first.'`. In a clone of the chain: `confdeltype` for the foreign key `loyalty_multipliers` to `categories` is `c`; in a rolled-back transaction I inserted a category and a multiplier scoped to it, deleted the category, and the multiplier count went from 1 to 0.
- How to reproduce or confirm: the rolled-back transaction above, local clone only.
- Impact: an active x2 points campaign scoped to an emptied category disappears without a prompt. Customers stop earning the multiplier; the campaign must be recreated.
- Confidence: confirmed.
- Suggested fix: add one sentence to both languages ("any points campaign scoped to it is deleted too"), or have the panel list the campaigns before the confirm.
- Live step implied: none

### F-DELTA-14-003 `instagram` and `twitter` remain on `BrandSettings` with bundled placeholder handles that nothing reads

- Severity: info
- Aspect: dead code, truth of defaults
- Where: `src/data/initialData.ts:20-21`; `src/types.ts:264-265`; `src/lib/mappers.ts:307-318`; `src/lib/mappers.test.ts:197-207`
- Effective: yes (dead data, no behaviour)
- What is wrong: F-X20-001 removed the eight brand fields that had no backend. The two social handles have no backend either, are produced only by spreading `INITIAL_BRAND_SETTINGS`, and are read nowhere: a search of `src` outside types, defaults and tests finds no `.instagram` or `.twitter`. The comment in `mapBrandSettings` says the fields without a backend "were removed ... rather than left to show bundled placeholders", and the new test then pins these two keys as the type's intended content.
- Evidence: `initialData.ts:20` `instagram: 'spicymeal_sa',` and `:21` `twitter: 'spicymeal_sa',`; a search for `\.instagram\|\.twitter` over `src` returned only declarations (known positive: `grep -n instagram src/types.ts` returns line 264). `mappers.test.ts:197-207` expects exactly `['instagram', 'primaryColor', 'secondaryColor', 'twitter', 'vatPercentage']`.
- How to reproduce or confirm: the search above.
- Impact: none today. If a future screen reads them it will show a handle that is not the brand's (the customer app links `instagram.com/spicymeal`).
- Confidence: confirmed.
- Suggested fix: remove both fields and adjust the pinned key list, or give them a column.
- Live step implied: none

## Earlier findings touched

- F-X14-001 (shell English-only): fixed. `src/App.tsx:30-50` `useShellLang` follows `adminLang` for administrators and the ops language otherwise (including a toggle made in the ops console, through `useOpsLangFollower`); role ids map through `ROLE_KEYS` (`:52-58`, used at `:85-89`); `AppearanceToggle.tsx:9-25` takes `lang`. Pinned by `App.test.tsx:193-286`.
- F-X14-002 (Sign out unnamed under 640 px, small target): fixed. `src/App.tsx:104-111` `aria-label`, `title`, `min-h-11 min-w-11`; `App.test.tsx:277-286`. The test checks the class string, not a measured size.
- F-X14-004 (status text below AA): fixed. `index.css:73-82`, `Text.tsx:38-41`, `Field.tsx:70,119`, `App.tsx:143-148`, and no bare hue on any text element at tip (scan above). The dark ink values were recomputed; `theme-dark.css` is outside this slice.
- F-TA3-001 and F-WCO-03-002 (failed sign-out looks successful): fixed on the console. `api.ts:371-374` throws; `AppContext.tsx:792-807` alerts and returns before `resetToGuest`. Residual, not a finding: while offline a staff member cannot end the session at all, and there is no `scope: 'local'` fallback, which the mobile finding F-MLB-05-001 suggested.
- F-X09-004 and F-WAD-03-005 (stale integration form overwrites another admin's change): partly. `api.ts:505-518` refuses a save whose `updated_at` differs from a fresh read, `AppContext.tsx:469-486` and `IntegrationCard.tsx` resync on the conflict, and `integrationsUpsertStale.test.ts` pins six cases. The server RPC still takes no version, so a millisecond window remains, as the code comment states. Any other writer of `updated_at` (for example the one-time OTP secret write in `whatsappSend.ts:90`) makes the next save from an open card fail once with a conflict, which is the safe direction.
- F-X20-001 and F-WCO-03-007 (Brand tab fields that save nothing, placeholder contact text): fixed for the eight named fields (`initialData.ts`, `types.ts:260-266`, `mappers.test.ts:197-207`); the two social handles remain (F-DELTA-14-003 above).
- F-X11-001 (`resolve_account_deletion_request` has no caller): fixed. `accountDeletionReviewApi.ts:68-77` is the only call and `AdminDashboard.tsx:353-360` mounts the panel for admins only. Residual: the panel is inside the Health tab, so it appears only when `healthVisible` is true.
- F-TAA4-001 and F-WAV-03-002 (cancel confirmation silent on refund and push): fixed. `confirmCopy.ts:25-54`; `confirmCopy.test.ts:11-38`. The live effect depends on the refund-enrolment migration being applied, which I did not read from Production.
- F-TAA4-004 and F-WAD-05-004 (delete confirmations): partly. Product and category sentences are now true and bilingual (`confirmCopy.ts:61-75`); no deactivate path was added (the finding's first suggestion), and the category text omits the campaign cascade (F-DELTA-14-002).
- F-TAA4-005, F-WAD-05-001 and F-WLB-01-007 (image deleted before the save is known; any host; shared file): fixed. `productImages.ts:60-93` origin-bound and fail-closed; `api.ts:1350-1366` reference check on products and banners and keep-on-error; `MenuManagementPanel.tsx:180-195` awaits the write result.
- F-WLB-03-001 (Bounds editor writes a cap on a fixed code): fixed on the panel path. `couponsApi.ts:377-395` nulls the cap for `type === 'fixed'` and `CouponsPanel.tsx:692` passes the type. The parameter is optional, so a caller that omits it keeps the old behaviour; rows already carrying a cap are untouched.
- F-WLB-01-003, F-WLB-02-001 and F-WLB-02-004 (branch delete says two tables cascade; the Arabic names a button that does not exist): fixed. `branchDeletion.ts:29-54` lists the 14 tables (matches the catalog), `BRANCH_CLOSE_LABEL` is rendered by `BranchCard` and pinned by test. Not fixed: the message still says "existing orders" when only checkout sessions block the delete.
- F-WAD-01-005 (branch delete cascades through audit tables and orphans Vault secrets): partly. The prompt side is addressed in `branchDeletion.ts:1-27`; the file itself records the Vault orphaning as open.
- F-WAD-03-002 (integration enable checkbox switches live systems without a confirm): fixed for lazywait, push and whatsapp. `confirmCopy.ts:247-292` supplies the text and `IntegrationCard.tsx:187-193` asks before saving.
- F-WCO-01-007 (console frame, Sign out, danger ink): fixed; F-WCO-01-009 (raw role id): partly, because the dashboard header's own role value is outside this slice and unchanged.
- F-WCO-03-008 (contrast test guards weaker than their comments): not changed; the three added mirror rows are sound and the hierarchy and alias gaps remain.
- F-X03-001 (catalogue delete during an open checkout): this slice only adds `api.test.ts:121-158`, which pins that the server refusal text reaches the console; the guard itself is DELTA-02.

## Not verified

- Whether the refund-enrolment migration, the catalogue delete guard and the stranded-order health fields are applied in Production: I read a local chain clone, not the live database.
- Rendering and screen-reader output of the shell, the toggle and the ink colours: no browser or assistive technology was run. The vitest suites were not executed (no installed dependencies in the delta tree, and the rules forbid writing there); I replicated the two source-level scans and the four signOut regexes in node instead.
- Arabic wording in `confirmCopy.ts` and `opsStrings.ts` (marked engineering-drafted by the file; no native read).
- Whether a component test pins the wording of each of the other ten message builders in `confirmCopy.ts` (order status, branch service, delivery zone, loyalty adjust, legal save and deactivate, loyalty programme, expiry, integration switches); `confirmCopy.test.ts` names only the cancel and delete ones.
- Whether any live fixed coupon already carries a `max_discount_amount` written by the old Bounds editor.
- Whether cancelling an order that already reached the POS needs a line in the cancel confirmation; the POS cancel behaviour is outside this slice.
