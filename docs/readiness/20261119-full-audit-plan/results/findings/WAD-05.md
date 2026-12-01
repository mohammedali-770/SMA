# WAD-05 findings: console menu panel and Moyasar panel test

Package files (3): `src/components/admin/MenuManagementPanel.tsx` (890 lines),
`src/components/admin/MenuManagementPanel.test.tsx` (376), `src/components/admin/MoyasarPaymentPanel.test.tsx` (249). All read from line 1 to the last line in the pinned tree. Blobs equal `ledger.tsv`.

To judge the panel and its tests I also read, as context only and not as coverage: `src/components/admin/MoyasarPaymentPanel.tsx`, `src/lib/menuOrdering.ts`, `src/lib/api.ts` (`menuOrder`, `productImages`, `wrapInsert/wrapUpdate/wrapDelete`), `src/lib/mappers.ts` (`productToDbInsert/Update`), `src/lib/productImages.ts`, the admin-write parts of `src/context/AppContext.tsx`, `supabase/migrations/20260707xxxxxx_catalog.sql`, `20260827xxxxxx_menu_display_order.sql`, `20260924xxxxxx_place_order_variant_availability.sql`, the mobile `ProductCard.tsx` and `cartSchema.ts`.

Every finding was compared with the current tree (`auditcur3`, 50a2241). Nothing was executed: the local Postgres socket `/var/run/postgresql` did not exist when this package was audited, so no database clone could be made. No finding here needs one; each rests on quoted source and migration text.

Server-side authorization of every write this panel makes is sound: `catalog.sql:122-126` creates `<table>_admin_write` policies `for all to authenticated using (public.is_admin()) with check (public.is_admin())` on `products` and `categories`, and `reorder_categories`/`reorder_products` call `is_admin()` first (`20260827xxxxxx_menu_display_order.sql`). The `isAccountant` checks in the panel are convenience, not the barrier, and the barrier holds. No later migration changes those policies (searched `categories` and `category_id` across all migrations; only SELECT policies and grants move).

### F-WAD-05-001 Replacing or cancelling an image can delete a photo another product still uses

- Severity: medium
- Aspect: data loss, failure, authorization-adjacent (storage delete)
- Where: `src/components/admin/MenuManagementPanel.tsx:213-218` (`closeProductModal`), `:190-192` (save cleanup), `src/lib/api.ts:1295-1299` (`productImages.removeByUrl`), `src/lib/productImages.ts:69-76`
- Effective: yes
- What is wrong: The panel deletes a stored object whenever the URL in the form differs from the URL the row held when the modal opened. It never asks whether any other row also points at that object. The "Image URL" field accepts any text, so an administrator can paste the bucket URL of another product to reuse its photo. Cancelling then deletes that other product's live image.
- Evidence: `:214` `if (prodImg && prodImg !== persistedImg) void productImageApi.removeByUrl(prodImg);` and `:190-192` `if (persistedImg && persistedImg !== pData.imageUrl) { void productImageApi.removeByUrl(persistedImg); }`. `api.ts:1295-1299`: `const path = productImagePathFromUrl(url); if (!path) return; try { await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove([path]); }`. `productImages.ts:71-75` returns a path for any string that contains `/storage/v1/object/public/<bucket>/products/...`. No reference check anywhere on the path.
- How to reproduce or confirm: In the pinned build, open Edit on product A. Paste the public URL of an image uploaded for product B into "Image URL". Press Escape. `closeProductModal` runs with `prodImg` (B's URL) different from `persistedImg` (A's), so B's file is removed from the bucket and B's card shows a broken image. The save path does the same one step later: save A with B's URL, then replace A's image again, and B's file is removed.
- Impact: Admin-only action, but silent and not undoable: the object is gone from the bucket. The administrator must re-upload from a copy they still hold. Customers see a missing dish photo until then.
- Confidence: confirmed by reading; not run in a browser.
- Suggested fix: Look for other rows (`products`, `homepage_banners`) holding the same path before removing, and keep the file when the look fails.
- Live step implied: console deploy only.
- Fixed since the pinned commit: yes. `src/lib/api.ts:1348-1365` now checks `products` and `homepage_banners` with a `like` on the path and keeps the file when either count is above zero or either query errors. The panel now also waits for the save to succeed: `MenuManagementPanel.tsx:180-196`. The cancel path (`:220-225`) is unchanged but is now safe because `removeByUrl` guards itself.

### F-WAD-05-002 Importing a menu sheet twice adds every product a second time

- Severity: medium
- Aspect: correctness, concurrency and idempotency, data
- Where: `src/components/admin/MenuManagementPanel.tsx:298-310` (parse), `:359-382` (file parse), `:319-356` (commit); `src/utils/calculations.ts:332-338` (`parseCSVMenu` takes only `existingCategories`); `src/context/AppContext.tsx:1214-1240` (`bulkUploadMenu`)
- Effective: yes
- What is wrong: The importer matches existing categories by name but has no notion of existing products. Re-importing a sheet, or importing the starter template, inserts all of its rows again as new live products. The panel's own header comment says the write "is not idempotent" and guards only the double-click.
- Evidence: `MenuManagementPanel.tsx:303` `const result = parseCSVMenu(rawCsvText, categories, adminLang);` (no products argument). `calculations.ts:332-335` `export function parseCSVMenu(csvText: string, existingCategories: Category[], lang...`. `AppContext.tsx:1222-1223` `const existingByName = new Map(categories.map(c => [c.nameEn.toLowerCase(), c]));` is applied to categories only; the product loop at `:1233-1238` inserts each parsed product unconditionally. A search for `already exists` and `duplicate` in `calculations.ts` at the pinned commit finds no product duplicate check (the same search finds the new message at `calculations.ts:311-318` in the current tree, so the term works).
- How to reproduce or confirm: Import the same two-row sheet twice on a local database; the second import yields two more live rows with identical names in the same category.
- Impact: Duplicate items appear on the customer menu until someone deletes them one by one. Deleting is a hard delete (see F-WAD-05-004).
- Confidence: confirmed by reading.
- Suggested fix: Pass existing products to the parser and skip name-and-category matches with a visible warning.
- Live step implied: console deploy only.
- Fixed since the pinned commit: partly. `MenuManagementPanel.tsx:310` and `:379` now call `parseCSVMenu(..., adminLang, products)`, and `calculations.ts:311-318` skips a row with "already exists on the menu". Residual: after a partial import failure the panel keeps the parsed result and the Commit button stays enabled (`:349-350` in the current tree, "keep rawCsvText and csvResult"), and the duplicate check ran at parse time. Pressing Commit again inserts the first N products a second time. The alert text warns about exactly this, so it is an informed choice, not a silent one.

### F-WAD-05-003 Editing the price of a product that has size tiers changes the card but not the charge

- Severity: medium
- Aspect: money, truth of names, data
- Where: `src/components/admin/MenuManagementPanel.tsx:142-155` and `:813` (price field), `src/lib/mappers.ts:394-413` (`productToDbUpdate` sends `price`); charge side `supabase/migrations/20260924xxxxxx_place_order_variant_availability.sql:363` and `:854`; display side `apps/mobile/src/design-system/ui/ProductCard.tsx:46` and the `<Price amount={product.price} ... prefix={pricePrefix}>` line
- Effective: yes
- What is wrong: For a product with price tiers the table shows the tiers and labels `products.price` as "from". The edit modal, however, offers one "Price (SAR)" field for every product and writes it to `products.price`. The server prices an order line from the chosen tier, and uses `products.price` only when no tier is resolved. So the edit changes what the mobile card shows as "from X" and changes nothing that is charged.
- Evidence: `MenuManagementPanel.tsx:813` `<Field label="Price (SAR)" type="number" step="0.01" required numeric ... />`; `:501-504` the table labels the product price `from` when `tiers.length > 1`. `20260924xxxxxx_place_order_variant_availability.sql:363` `v_unit_price := coalesce(v_variant.price, v_product.price);`. `cartSchema.ts:26` `cheapestVariant` picks the tier by price for a one-tap add, so a card reading "from 5" and an add that charges the cheapest tier (say 20) disagree.
- How to reproduce or confirm: On a local database take a tiered product, edit its price from 20 to 5 in the console, then read the mobile card (shows "from 5") and place an order for the cheapest tier (priced 20 by `place_order`).
- Impact: An administrator who wants to change a tiered product's price edits the wrong thing and sees no effect on sales. If they lower it, customers are shown a price the server will not honour. The server stays authoritative, so no money is taken at a price the customer was not shown at checkout; the damage is a wrong menu price and confused staff. A later Lazywait catalog import may also overwrite the value; that was not checked.
- Confidence: likely. Reading of the money path is confirmed; the on-screen mismatch was not run.
- Suggested fix: Make the price field read-only (or hidden) for a product with tiers and say where tier prices are owned.
- Live step implied: console deploy only.
- Fixed since the pinned commit: no. Current `MenuManagementPanel.tsx:820` is the same field, and no tier guard was added.

### F-WAD-05-004 The delete confirmations did not say what the delete does

- Severity: medium
- Aspect: destructive actions, truth of comments and names
- Where: `src/components/admin/MenuManagementPanel.tsx:557` (`confirm('Delete product?')`) and `:627` (`confirm('Delete Category? All associated products will be disabled.')`)
- Effective: yes
- What is wrong: A product delete is a permanent hard delete that cascades. The product confirmation said only "Delete product?", in English even in the Arabic console. The category confirmation promised that products would be "disabled". They are not: `products.category_id` is `on delete restrict`, so deleting a category that still has products is refused by the database, and an empty category deletes outright (including any points campaign scoped to it, which cascades).
- Evidence: `catalog.sql:38` `category_id uuid not null references public.categories(id) on delete restrict`. Cascades on a product delete: `catalog.sql:80` and `:92` (`on delete cascade`), `20260824xxxxxx_product_variants.sql:68` (size tiers), `20260910xxxxxx_loyalty_multipliers.sql:88` (`product_id ... on delete cascade`); order lines keep their history with `orders.sql:50` `product_id ... on delete set null`. No later migration alters the category foreign key (searched `category_id` with `alter`, `constraint` and `drop` across all migrations; no hit, and the same search style finds the `20260707xxxxxx` and `20260708xxxxxx` lines it should).
- How to reproduce or confirm: Local database: insert a category and a product in it, delete the category as an admin; Postgres raises a foreign-key violation. The panel surfaces it only through the global write-error banner.
- Impact: An operator is told products are "disabled" and relies on that, or deletes a product thinking it can be restored. A product delete removes its tiers, branch availability and campaigns with no undo.
- Confidence: confirmed by reading; the database was not available to run the foreign-key case.
- Suggested fix: State the true effect in the confirmation, in both languages.
- Live step implied: console deploy only.
- Fixed since the pinned commit: yes. `MenuManagementPanel.tsx:564` and `:634` now call `deleteProductConfirmMessage(isRTL)` and `deleteCategoryConfirmMessage(isRTL)`, and `src/lib/confirmCopy.ts:60-70` says "Permanently delete this product? Its sizes and prices, its branch availability and any points campaign for it are deleted too" and that a category with products "cannot be deleted". The tests still only assert that the confirm gate works, not its text (see F-WAD-05-012).

### F-WAD-05-005 Cancelling a product or category dialog leaves its fields filled for the next one

- Severity: low
- Aspect: correctness, data
- Where: `src/components/admin/MenuManagementPanel.tsx:213-218` (`closeProductModal`), `:421` (Add Product click), `:582` (Add Category click), `:757` (category `onClose`)
- Effective: yes
- What is wrong: The two close paths reset only the image state. The Add buttons reset `editingProduct`/`editingCategory` but not the text, price, calories or category. Open Edit on product A, cancel, press Add Product: the new-product form holds A's names, description, price, calories and category, with `editingProduct` null, so Save creates a second product.
- Evidence: `:213-218` closes by clearing `persistedImg`, `prodImg`, `imgError`, the file input and the open flag, and nothing else. `:421` `onClick={() => { setEditingProduct(null); setPersistedImg(''); setIsProductModalOpen(true); }}`. Only `handleSaveProduct` (`:194-204`) clears the text fields.
- How to reproduce or confirm: Render the panel, Edit a product, press Escape, press Add Product and read the fields. No existing test does this (F-WAD-05-012).
- Impact: A convenient mistake: an administrator who skims the form saves a near-duplicate product with another dish's description and price. The fields are visible, so it is easy to catch.
- Confidence: confirmed by reading.
- Suggested fix: Reset all fields when opening the Add dialog.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `MenuManagementPanel.tsx:220-225` and `:428` are unchanged.

### F-WAD-05-006 The dialog closes and clears before the write outcome is known

- Severity: low
- Aspect: failure, concurrency and idempotency
- Where: `src/components/admin/MenuManagementPanel.tsx:112-126` (`handleSaveCategory`), `:136-205` (`handleSaveProduct`); `src/context/AppContext.tsx:1070-1128`
- Effective: yes
- What is wrong: `addCategory`, `updateCategory`, `addProduct` and `updateProduct` are fire-and-forget in the pinned build, and the handlers reset every field and close the dialog on the next line. If the write is refused (check constraint, network, a lapsed session), the administrator has lost what they typed, and the only signal is the global dismissible banner. The old image is also deleted in that case (see F-WAD-05-001).
- Evidence: `:176-183` `updateProduct({...}) ... addProduct(pData);` with no await, then `:194-204` the resets and `setIsProductModalOpen(false)`. `AppContext.tsx:1096-1102` `addProduct` wraps the call in `void (async () => { try {...} catch (e) { setWriteError(...) } })()`.
- How to reproduce or confirm: Save a product with a value the database refuses, for example `calories` below zero (`catalog.sql:44` `check (calories is null or calories >= 0)`), and watch the dialog close with the entry gone.
- Impact: Lost typing and a moment of false success. Not data loss on the server.
- Confidence: confirmed by reading.
- Suggested fix: Keep the dialog open until the write resolves, and show the error in it.
- Live step implied: none.
- Fixed since the pinned commit: partly. `AppContext.tsx:1125-1133` now makes `updateProduct` return a boolean and the panel uses it only to decide about the old image (`:180-196`); the dialog still closes and resets unconditionally (`:200-211`), and `addProduct`/category writes are unchanged.

### F-WAD-05-007 An image upload that finishes after the dialog closed, or a replaced upload, is orphaned or leaks into the next form

- Severity: low
- Aspect: concurrency, data
- Where: `src/components/admin/MenuManagementPanel.tsx:269-296` (`onPickProductImage`), `:213-218`, `:861-869` ("Remove image")
- Effective: yes
- What is wrong: The upload has no cancel and no check that the dialog is still the same one. If the administrator closes the dialog while the upload runs, `closeProductModal` runs first (deleting nothing, since `prodImg` is still empty), and then the upload completes and writes its URL into `prodImg` for a closed dialog. The file stays in the bucket, and the next Add Product dialog opens with that image already in its preview. Uploading a second picture replaces `prodImg` without deleting the first, and "Remove image" clears the field without deleting a just-uploaded file.
- Evidence: `:285-290` `const { publicUrl } = await productImageApi.upload(file); ... setProdImg(publicUrl);` with no guard; `:421` the Add click does not reset `prodImg`; `:864` `onClick={() => { setProdImg(''); ...}}` with no `removeByUrl`.
- How to reproduce or confirm: Choose a large image, press Escape at once, press Add Product after the upload ends.
- Impact: Small orphaned files, and an unintended photo pre-filled on a new product, which is the "photo of the wrong dish" outcome the panel's comments set out to avoid.
- Confidence: likely; timing path read, not run.
- Suggested fix: Tie the upload to a dialog token and discard late results; delete superseded uploads that the row never saw.
- Live step implied: none.
- Fixed since the pinned commit: no (`MenuManagementPanel.tsx:297` and `:428` in the current tree).

### F-WAD-05-008 A write that the database refuses by row security reports success

- Severity: low
- Aspect: failure, authorization
- Where: `src/lib/api.ts:1137-1142` (`wrapUpdate`, `wrapDelete`) as used by `src/components/admin/MenuManagementPanel.tsx` through `AppContext.updateProduct`, `deleteProduct`, `setProductEarnsPoints`
- Effective: yes
- What is wrong: Row-level security that denies an `update` or `delete` returns no error and zero rows. `wrapUpdate` and `wrapDelete` read only `error`, never the affected count. When the caller is not `is_admin()` (a role changed mid-session, a lapsed second factor, a concurrent delete), the console treats the write as done, refreshes, and shows the old values with no message.
- Evidence: `api.ts:1137-1139` `const { error } = await supabase.from(table).update(patch).eq('id', id); if (error) throw new Error(error.message);`. In the current tree `AppContext.tsx:1125-1133` returns `true` from `updateProduct` after such a call, and `MenuManagementPanel.tsx:187-195` then deletes the old photo as if the save had landed.
- How to reproduce or confirm: Not run (no local database). The behaviour of PostgREST on a row-security-filtered update is that it returns an empty result without an error; this is documented behaviour but was not exercised here, so confidence is limited.
- Impact: Silent no-op with a misleading success. Reach is narrow because `StaffMfaGate` holds the console at AAL2 and the buttons are disabled for accountants.
- Confidence: suspected; settled by a local run as a non-admin role.
- Suggested fix: Request the changed rows (`.select('id')`) and treat zero as a failure.
- Live step implied: none.
- Fixed since the pinned commit: no (`src/lib/api.ts:1190-1195` unchanged). Cross-reference note written for the other console panels that use the same wrappers.

### F-WAD-05-009 Dead branch and dead values: the "No Category" warning cannot show, and two product fields are never saved

- Severity: low
- Aspect: dead code, truth of comments
- Where: `src/components/admin/MenuManagementPanel.tsx:444` and `:486-491`; `:170` and `:173`
- Effective: yes
- What is wrong: The table is built with `orderedCategories.flatMap((cat) => productsInCategory(products, cat.id))`, so a product whose category is not in `categories` is not rendered at all, and the `catMatch ? ... : <StatusPill label="No Category" .../>` branch can never run. The comment above it says an orphaned product "reads as a warning". The database makes an orphan impossible anyway (`category_id` is `not null`, `on delete restrict`). Separately `modifierGroupIds: ['mg-heat-level']` and `variants: []` are put in the object handed to `addProduct/updateProduct`, but `productToDbInsert` and `productToDbUpdate` read neither.
- Evidence: `:444` the `flatMap`; `:489-491` `{catMatch ? <Text .../> : <StatusPill label="No Category" tone="warning" />}`; `mappers.ts:379-413` has no `modifier`, `group` or `variant` key.
- How to reproduce or confirm: Render the panel with a product whose `categoryId` matches no category and look for the "No Category" pill; none appears and the row is absent.
- Impact: None today. A hidden hazard if the data model ever allows a null category: those products would vanish from the console rather than being flagged.
- Confidence: confirmed.
- Suggested fix: Render products with no known category in a separate group, or remove the branch and the comment.
- Live step implied: none.
- Fixed since the pinned commit: no (`MenuManagementPanel.tsx:451` and `:498` in the current tree).

### F-WAD-05-010 Arabic console shows English labels, uses blocking browser dialogs, and has small or doubled-up controls

- Severity: low
- Aspect: i18n, accessibility
- Where: `src/components/admin/MenuManagementPanel.tsx:144` (price `alert`), `:300` and `:334-347` (`alert`), `:432` (`'Photo'`), `:593` (`'Category Name (EN)'`), `:716` (`'Parsed Name (EN)'`, `'Price'`, `'Calories'`), `:491` (`No Category`), `:671` (`supports raw text sheets`), `:755` and `:791` (dialog titles), `:765-777` and `:797-877` (field labels), `:24-28` (`size-8` icon buttons), `:534-545` (star toggle)
- Effective: yes
- What is wrong: Many labels, both dialog titles and every product-form label are English only, with no `isRTL` branch, even though neighbouring strings are bilingual. Errors and results go through `window.alert`. The row icon buttons are 32 px square. The loyalty star toggle sets `aria-pressed` and also changes its `aria-label` between two opposite sentences, which a screen reader announces as a contradiction.
- Evidence: `:432` `[isRTL ? 'الترتيب' : 'Order', 'Photo', t.product_name_en, ...]`; `:755` `title={editingCategory ? 'Edit Menu Category' : 'Create Menu Category'}`; `:542-544` `aria-label={p.earnsLoyaltyPoints ? ... 'Stop this item earning loyalty points' : ... 'Let this item earn loyalty points'}` beside `:538` `aria-pressed={p.earnsLoyaltyPoints}`.
- How to reproduce or confirm: Switch the console to Arabic, open Add Product and read the dialog title and labels; run an accessibility check on the row icon buttons and the star toggle.
- Impact: An Arabic-only administrator reads English field names in the product form. Low.
- Confidence: confirmed.
- Suggested fix: Move the strings into `adminLocales`, keep a fixed label with `aria-pressed`, raise touch targets.
- Live step implied: none.
- Fixed since the pinned commit: partly. The two delete confirmations are bilingual now (F-WAD-05-004); the labels, dialog titles, alerts and controls above are unchanged in the current tree (`MenuManagementPanel.tsx:439`, `:762`, `:798`).

### F-WAD-05-011 Names are not trimmed and a price has no sanity ceiling

- Severity: low
- Aspect: inputs, money
- Where: `src/components/admin/MenuManagementPanel.tsx:114` (category), `:138` (product), `:142-146` (price), `:155` (calories)
- Effective: yes
- What is wrong: The guards are `!catNameEn`, `!prodNameEn` and `!prodNameAr`, so a name of spaces passes. The product image URL is trimmed (`:161`) but the names are saved as typed. The price must be above zero and finite but may be any size up to the column limit (`numeric(10,2)`), and takes effect on the live menu at once with no confirmation, so `2450` instead of `24.50` is accepted. An emptied calories field is saved as `0`.
- Evidence: `:114` `if (isAccountant || !catNameEn || !catNameAr) return;`; `:143` `if (!Number.isFinite(parsedPrice) || parsedPrice <= 0)`; `:155` `calories: parseInt(prodCalories) || 0`.
- How to reproduce or confirm: On a local console, save a category named with spaces only, and a product at 2450 instead of 24.50; both save.
- Impact: An all-space or mistyped value reaches customers. Customer charges still come from the server, but the listed price would be wrong until fixed.
- Confidence: confirmed.
- Suggested fix: Trim names, add a plausible upper bound or a confirm above a threshold, send null for empty calories.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-WAD-05-012 The menu panel tests leave the reorder, loyalty-toggle, edit, image and confirm-text paths unexercised, and overstate the accountant check

- Severity: low
- Aspect: tests
- Where: `src/components/admin/MenuManagementPanel.test.tsx:3-13` (header contract), `:180-197` (accountant gate), `:147-178` (confirmations)
- Effective: yes
- What is wrong: The header says the tests cover "the contracts where a silent change costs money or data" and that "an accountant must not be able to create, edit or delete anything here". The accountant tests check only the Add, Edit and Delete buttons of each tab. They do not check the loyalty star toggle, the reorder arrows, or the CSV commit. There is no test for: the edit save path (`updateProduct` receives the id and no tier data), moving a product or category (`menuOrder`, `reload`, the error notice), the loyalty toggle writing one column, the image cleanup ordering the component describes as "exactly one of the pair is ever deleted" (F-WAD-05-001), or the stale-form behaviour (F-WAD-05-005). The confirmation tests drive the confirm with true and false only, so they could not have caught the false category text (F-WAD-05-004). `mockContext` does not supply `reload` or `setProductEarnsPoints`, so such a test would fail with a runtime TypeError before it started.
- Evidence: the `describe('accountant permission gate')` block at `:180-197` contains two tests with three assertions each; the file contains no occurrence of `moveProduct`, `Move up`, `Move down`, `earnsLoyaltyPoints`, `removeByUrl` or `productImages` (a combined search for those terms returned zero hits; the same search finds `Move up` in the component at `:461`, so the term works).
- How to reproduce or confirm: Search the test file for `Move up`, `earnsLoyaltyPoints`, `removeByUrl`; remove the accountant guard on the star toggle and run the file; it still passes.
- Impact: Regressions in these paths would pass CI.
- Confidence: confirmed.
- Suggested fix: Add tests for those paths, and one that asserts the confirm text.
- Live step implied: none.
- Fixed since the pinned commit: partly. The current test file adds one duplicate-row test (`MenuManagementPanel.test.tsx:240-252`); the gaps above remain.

### F-WAD-05-013 The Moyasar panel test has an overstated name, a timing-sensitive case and unexercised states

- Severity: low
- Aspect: tests
- Where: `src/components/admin/MoyasarPaymentPanel.test.tsx:155-161` and `:198-207`; panel `MoyasarPaymentPanel.tsx:110-157`, `:278-348`
- Effective: yes
- What is wrong: (1) The test named "reports a missing webhook secret as blocking" asserts only that the sentence is on screen; the "blocking" tone is never read, so a change to a warning tone would pass. (2) "takes the code away when the 30 minutes run out" builds a code that expires 300 ms after the test's own clock read (`:201` `Date.now() - 30 * 60_000 + 300`) and then waits for the status call, the render and `findByText`; on a slow runner the code can lapse before it is found and the test fails for the wrong reason. (3) The panel's other branches are not exercised here: the `disabled` prop that hides the Test and Run sections for an accountant, the `not_moyasar`, `disabled`, `no_key` and `key_prefix` notices, a failing status call, the `testConnection` result, the failure and provider-error branch of the sandbox checkout. Live-mode refusal is covered, but in `src/lib/moyasarAdminTest.test.ts:27-28`, not here.
- Evidence: `:159-160` `expect(await screen.findByText(/No webhook secret token is set/)).toBeTruthy();` in the test named `:155`; `:201` the 300 ms margin. The "shows nothing for a code older than 30 minutes" test is sound: the verification read is started before the status read in `load()` (`MoyasarPaymentPanel.tsx:75-77`), so it has settled by the time the readiness rows appear.
- How to reproduce or confirm: Change the tone of the missing-webhook-secret notice to `warning` and run the file; it still passes. Run the file on a loaded machine and watch the 300 ms expiry case.
- Impact: None to customers. The panel only reads configuration and starts a sandbox invoice; payment behaviour stays frozen under CLAUDE.md section 6.
- Confidence: confirmed.
- Suggested fix: Assert the tone, use fake timers for the expiry test, add the missing states.
- Live step implied: none.
- Fixed since the pinned commit: no. The current test file is identical (`diff` against the pinned copy is empty).

## What was checked and found sound

- Price validation test cases (`:94-145`) fail if the guard at `MenuManagementPanel.tsx:143` is removed (a zero or negative price would reach `addProduct`), and the no-category test fails if the `!prodCatId` guard at `:138` is removed.
- The CSV commit reports the count the server wrote, keeps the parsed result after a failure and disables the button in flight (`:319-356`); the three matching tests assert those outcomes.
- The reorder RPC refuses an incomplete or foreign id list, so the panel's whole-list calls cannot renumber a stale picture silently (`20260827xxxxxx_menu_display_order.sql`, `incomplete_order` and `ids_not_in_category`), and the panel surfaces the refusal through `orderError` (`:413`).
- Moyasar panel tests: the July-bundle cases, Arabic rendering, code window, and the "100 minor units reads 1.00 SAR" case all match the panel and `formatMoyasarMinorAmount` (`moyasarAdminTest.ts:132-138`).
