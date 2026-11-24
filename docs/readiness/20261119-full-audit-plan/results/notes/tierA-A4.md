# A4

## Files read

All files read whole, in the audit worktree. Line counts as listed.

- `src/components/admin/MenuManagementPanel.tsx` (890) - findings. Product/category CRUD, image upload, reorder, CSV import. Checked the confirm texts against the FKs, the image-delete ordering, and the import path (`parseCSVMenu` in `src/utils/calculations.ts`, `bulkUploadMenu` in `AppContext.tsx`).
- `src/components/admin/ReportsPanel.tsx` (618) - findings. Ranged report plus CSV export. Server gate `admin_list_orders_for_range` is `is_staff()` (role and AAL2), `supabase/migrations/20260806130000_admin_ranged_orders_and_stats.sql:78`. Export escaping, product/discount aggregation checked.
- `src/components/admin/BranchDataImportPanel.tsx` (505) - findings (F-TAA4-009). Paste, parse, preview, apply for hours and areas. Both RPCs are `is_admin()`-gated (`20260820120500_branch_delivery_rpcs.sql:195`, `:250`).
- `src/lib/branchImport.ts` (468) - findings (F-TAA4-009). Parsing and template generation. The template download is formula-safe: `FORMULA_LEAD` plus `STRUCTURAL` guards, the id fallback for unsafe names, and a collapsed, trimmed `note` column. No gap found there.
- `src/components/admin/BannerManagementPanel.tsx` (366) - findings (F-TAA4-010, -013). Server: `homepage_banners` insert/update/delete require `is_admin()` (`20260712130000_homepage_banners.sql:76-92`), and the bucket policies are admin-only (`:107-118`). The server enforces it.
- `src/components/admin/LegalDocumentsPanel.tsx` (329) - findings (F-TAA4-002, -003). Server: `legal_documents` update requires `is_admin()` (`20260712140000_legal_documents.sql:62-64`). The server enforces it.
- `src/components/admin/MoyasarPaymentPanel.tsx` (355) - findings (info, F-TAA4-014). Read-only readiness plus a sandbox checkout, all through `payment-test-config`. No payment behaviour touched (CLAUDE.md section 6 freeze). Admin gate is `is_admin()` per the section 6 exception.
- `src/components/ops/branchReference.ts` (131) - clean. `safeHref` allowlists http/https. `telHref` strips to digits and `+`. The mask is a constant.
- `src/components/ops/BranchReferenceCard.tsx` (159) - info only (F-TAA4-015). The reveal fires only from `onClick`. Server: `branch_reference_reveal` requires `is_admin() or is_branch_operator`, the call centre is excluded, and the audit row is written before the value returns (`20260917120000_branch_reference_entries.sql:128-175`). The server enforces it. The link is `target="_blank"` with `rel="noreferrer noopener"`.
- `src/components/admin/view/orders/OrderReceiptModal.tsx` (366) - findings (F-TAA4-001, -012). Server: `admin_set_order_status` requires `is_admin()` and mirrors the transition table (`20260918120000_loyalty_earn_on_settlement.sql:618-650`). The server enforces it. The maps link is built from numeric-validated coordinates (`src/lib/maps.ts`). Customer name, notes and item notes render as React text, so there is no injection sink.

## Findings

### F-TAA4-001 The cancel-order confirmation does not say that cancelling a paid card order now refunds the customer automatically, nor that the customer is pushed "Order cancelled"

- Severity: high
- Where: `src/components/admin/view/orders/OrderReceiptModal.tsx:90-98`
- Effective: unknown. It depends on whether `20261018120000_refund_cancelled_paid_orders` is applied in Production. `docs/OWNER_ACTIONS.md` section 61 records the apply as a separate owner step. If it is applied, yes.
- What is wrong: the dialog describes only loyalty and coupon compensation. The migration makes the write that sets a paid online order to `cancelled` enrol one full refund (`order_refunds`, reason `order_cancelled`). The refund job then sends it to Moyasar. Nothing in the console copy was updated. `docs/OWNER_ACTIONS.md` 47.20 and 61 tell staff to stop refunding cancelled orders by hand. An operator who reads only this dialog has no way to learn that, so they are likely to refund by hand in the Moyasar dashboard as well. That produces a refused second refund and a critical R14 `REFUND_FAILED` incident, or a real double refund if Moyasar accepts it. A refund cannot be recalled once sent.
- Evidence:
  - `'Cancel this order? Loyalty movements and any consumed coupon usage will be compensated by the server.'` (Arabic equivalent at `:94`, same scope)
  - `grep order_cancelled src` finds no console copy about refunds.
  - `20261018120000_refund_cancelled_paid_orders.sql` header: "a paid card order that is cancelled is refunded automatically, in full".
  - `push-dispatch/index.ts:107-109` sends a customer push, "Order cancelled", on this status.
- Impact: an irreversible money movement and a customer notification, triggered behind a confirmation that does not name either. This is a wrong "what the confirm says vs what happens", on a money path.
- Confidence: confirmed for the copy gap. The live effect is unknown (apply state).
- Suggested fix: make the confirm state the order's payment state. For a paid online order it should say that the full amount is refunded to the card automatically and that the customer is notified. Only a paid-card order should show that line.

### F-TAA4-002 "Requires acceptance" is a live admin control with no consumer anywhere

- Severity: medium
- Where: `src/components/admin/LegalDocumentsPanel.tsx:290-301`
- Effective: yes (the control is inert).
- What is wrong: the panel lets an admin set `requires_acceptance = Yes` per legal document. The mobile app never selects the column (`apps/mobile/src/services/api.ts:293-300` selects id, type, titles, contents, version, effective_date, is_active). No acceptance table or column exists (`grep requires_acceptance` finds only the panel, the DB type and the table DDL). An admin can reasonably believe customers must now accept a revised T&C or privacy version. Nothing prompts, records or blocks.
- Evidence: the mobile select list above; `LegalDocScreen.tsx:64-65` shows only version and effective date.
- Impact: a false compliance assumption (consent to a revised privacy policy or terms), with no record that anyone accepted anything.
- Confidence: confirmed (repo-wide grep). The mobile side checked at `apps/mobile/src`.
- Suggested fix: remove or disable the control until acceptance is implemented, or label it "not enforced".

### F-TAA4-003 Publishing a legal document is a go-live-at-once overwrite with no confirm, no history, no author, and an effective date that gates nothing

- Severity: medium
- Where: `src/components/admin/LegalDocumentsPanel.tsx:93-111`, `src/lib/api.ts:1313-1322` (`legalDocs.update`), `supabase/migrations/20260712140000_legal_documents.sql:48-51`
- Effective: yes.
- What is wrong:
  1. "Save Changes" updates the single row in place. The public policy is `using (is_active)` (`:48-51`), so the app serves the new text at once. There is no confirm, no draft/publish step, no revision table, and `updated_by` is never set. The panel patch does not send it, and `set_updated_at` only sets `updated_at`. Which admin changed a privacy policy or terms, and what it said before, is not recoverable.
  2. `effective_date` is cosmetic. RLS ignores it. An admin who sets a future effective date and Active = Yes publishes immediately. The mobile screen merely prints the date (`LegalDocScreen.tsx:65`).
  3. Content can be saved with the version and effective date unchanged. The panel does not require a bump. The repo's own audit (`docs/LEGAL_DOCUMENTS_AUDIT.md` item 6) notes the date also lives in the body text, and drifted once.
  4. `docs/LEGAL_DOCUMENTS_AUDIT.md` item 7: the static `legal.html` that store policy checkers read reflects the edit only after a site rebuild. The panel says "active ones show in the app" and nothing about this.
- Evidence: the `save` function (version defaults to `'1.0'` via `draft.version.trim() || '1.0'`, so clearing the version field silently resets it to 1.0); the RLS policy `legal_documents_select_public ... using (is_active)`; `grep updated_by` in the panel and mapper finds no write.
- Impact: unaudited, unrecallable edits to legal documents that are live to every customer. A cleared version field becomes "1.0".
- Confidence: confirmed.
- Suggested fix: add a confirm that states "live to customers now". Record author and prior text (a revision table or audit trigger). Gate display on `effective_date`, or relabel the field. Refuse to save changed content under an unchanged version.

### F-TAA4-004 The two delete confirmations are wrong or silent about the real effect

- Severity: medium
- Where: `src/components/admin/MenuManagementPanel.tsx:557` (product), `:627` (category)
- Effective: yes.
- What is wrong:
  - Category: the dialog says "Delete Category? All associated products will be disabled." The FK is `products.category_id ... on delete restrict` (`20260707120200_catalog.sql:38`), so deleting a category that has products fails. It disables nothing, and the raw Postgres error surfaces through `writeError`. The sentence is false for the only case it describes.
  - Product: `confirm('Delete product?')` is English-only in the Arabic console. It does not say the delete is a permanent hard delete. `deleteProduct` is `wrapDelete('products')` (`api.ts:1063`). That cascades to `product_variants` (`20260824120000_product_variants.sql:68`), the availability rows (`20260707120200_catalog.sql:80,92`) and `loyalty_multipliers` rows scoped to the product (`20260910120000_loyalty_multipliers.sql:88`). It nulls `order_items.product_id` (`20260707120500_orders.sql:50`). The edit modal has no active/inactive control (`mappers.ts:404-409` omits `is_active` by design). So permanent deletion is the only way this panel can take an item off the menu.
- Evidence: the two `confirm(...)` strings above and the FK lines cited.
- Impact: an admin can destroy price tiers, branch availability and loyalty campaigns of a product while believing they are "removing" it. It also feeds F-TAA4-006.
- Confidence: confirmed.
- Suggested fix: add a deactivate path. Say plainly what delete removes, in both languages. Fix the category sentence.

### F-TAA4-005 The old product image is deleted before the product save is known to have succeeded, and `removeByUrl` trusts any host and does not check whether another row still uses the file

- Severity: medium
- Where: `src/components/admin/MenuManagementPanel.tsx:176-192`, `:213-218`; `src/lib/api.ts:1295-1299`; `src/lib/productImages.ts:69-76`
- Effective: yes (failure and shared-URL paths).
- What is wrong:
  - The comment at `:185-189` says the old object is retired only after the row has been told to point elsewhere. `updateProduct(...)` is fire-and-forget: it runs inside `void (async () => ...)` and a failure only sets `writeError` (`AppContext.tsx:1103-1111`). `handleSaveProduct` calls `productImageApi.removeByUrl(persistedImg)` immediately after, unconditionally. If the write is refused or the network drops, the live product still references a file that has been deleted. That is exactly the failure the comment says it prevents.
  - `productImagePathFromUrl` matches `/storage/v1/object/public/product-images/` anywhere in any URL, with no host check. The Image URL text field accepts a pasted URL. If an admin pastes another product's stored image URL (reusing a photo) and then replaces it or cancels, the file is deleted out from under the other product. `closeProductModal` (`:214`) deletes `prodImg` whenever it differs from the persisted value. There is no reference check across products, banners or variants.
- Evidence: `if (persistedImg && persistedImg !== pData.imageUrl) { void productImageApi.removeByUrl(persistedImg); }` directly after the un-awaited `updateProduct`. The storage delete policy is `is_admin()` (`20260827140000_product_images_bucket.sql:60-61`), so only admins can trigger it.
- Impact: customer-visible broken images, recoverable only by re-uploading. Not a money issue.
- Confidence: confirmed for the ordering. The shared-URL case needs a manual paste.
- Suggested fix: await the product write and delete only on success. Check that no other product row references the path before deleting.

### F-TAA4-006 After a product is deleted, the product-sales report merges every deleted product's lines into one row

- Severity: medium
- Where: `src/components/admin/ReportsPanel.tsx:138-153`, `src/lib/reports.ts:86`
- Effective: yes, once any ordered product is deleted (the delete is available, see F-TAA4-004).
- What is wrong: `order_items.product_id` becomes null when its product is deleted. The report keys on `item.productId`, so `map[null]` is one bucket, "null". Quantity and revenue for every deleted product combine into one row, which takes its name from the first line seen. The category falls back to a hard-coded "Sides & Burgers" / "مقبلات وأطباق" label (`:146`). The totals stay correct. The per-product attribution and CSV export are wrong.
- Evidence: `const pId = item.productId; ... if (!map[pId]) map[pId] = {...}`; the RPC projects `i.product_id` unchanged (`20260806130000_admin_ranged_orders_and_stats.sql`, the `jsonb_build_object('product_id', ...)` projection).
- Impact: wrong product-level sales figures in a financial report after any menu clean-up.
- Confidence: confirmed by reading. Not run.
- Suggested fix: key on `productId ?? name_en`. Use a neutral "unknown category" label.

### F-TAA4-007 CSV menu import: empty image cell becomes a stock burger photo, imported products go live at once, nothing is checked against existing products

- Severity: medium
- Where: `src/utils/calculations.ts:404`, `:460`, `:255`; `src/components/admin/MenuManagementPanel.tsx:319-356`, `src/context/AppContext.tsx` (`bulkUploadMenu`, inserts `is_active: true`)
- Effective: yes.
- What is wrong:
  1. `cells[8] || 'https://images.unsplash.com/photo-1568901346375-...'` reintroduces the stock burger photo that the hand-edit path deliberately removed (`MenuManagementPanel.tsx:156-160`: "a confidently wrong photo is not [honest]"). The shipped template's third row, orange juice, has an empty image cell, so the template itself yields a burger-photo juice.
  2. Imported rows are `isActive: true`, so the Commit button publishes the whole sheet to customers at once. There is no confirm. The only success text is "loaded N products to the active menu database".
  3. Rows are never matched against existing products (only categories are matched by English name). Re-importing the same file, or a sheet overlapping Lazywait-imported items, duplicates the menu. The warning about re-running appears only after a partial failure (`:334-340`).
- Evidence: the lines cited.
- Impact: wrong photos and duplicate live menu items, with each item an order target.
- Confidence: confirmed.
- Suggested fix: no default image (null, as in the edit path). Confirm count and "goes live now" before commit. Flag likely duplicates in the preview.

### F-TAA4-008 Report CSV export neutralises `= + - @` but not a leading tab or carriage return

- Severity: low
- Where: `src/components/admin/ReportsPanel.tsx:189-197`
- Effective: yes, for any field that begins with a tab or CR.
- What is wrong: `csvCell` prefixes `'` only when `/^[=+\-@]/`. The standard formula-injection set also includes `\t` and `\r` as leading characters. Excel and Sheets can treat a cell that starts with them as a formula after the whitespace is stripped. Exported text fields are branch, product and category names, coupon codes, `lazywait_ref` and the Lazywait `sync_last_error` or blocked reason. The last two are third-party POS text. A leading CR also trips the quoting rule but not the prefix rule. No customer-typed text is exported (no names, phones or notes), which keeps this low. `branchImport.ts` is clean here: its note column collapses structural characters and trims first.
- Evidence: `if (/^[=+\-@]/.test(s)) s = \`'${s}\`;`
- Impact: spreadsheet formula injection from admin-entered, CSV-imported or POS-supplied text.
- Confidence: likely.
- Suggested fix: include `\t` and `\r` in the leading-character test.

### F-TAA4-009 Branch hours import: a missing or empty day cell silently means "closed", an apply overwrites existing hours without showing them, and the template default is all-closed

- Severity: low
- Where: `src/lib/branchImport.ts:156-160`, `:263-281`, `:452-460`; `src/components/admin/BranchDataImportPanel.tsx:121-137`
- Effective: yes.
- What is wrong: `parseDayCell('')` returns `isClosed: true`. A row that is short (a trimmed trailing tab, a ragged paste) reads the missing cells as `''`, so its days become closed with no error. That contradicts the file's own rule, "refuse rather than guess". The downloaded template pre-fills every day `closed`, so pasting it back unchanged applies all-closed to every listed branch. The preview shows only "N day(s) closed" and never the current stored hours, so an overwrite is not visible before Apply. The apply loop is per-branch sequential and non-atomic across branches. A mid-run failure leaves some branches changed (the outcome notice does report this).
- Evidence: `if (cell === '' || CLOSED_TOKENS.has(...)) return { isClosed: true, ... }`; `const cell = cells[columnFor.get(key) as number] ?? '';`.
- Impact: low today. `branch_working_hours` has no consumer in `place_order` or the mobile app (grep finds it only in the migrations and these files), so the data is informational. It becomes risky if hours later gate ordering.
- Confidence: confirmed.
- Suggested fix: treat an absent cell as an error. Show the current hours beside the plan.

### F-TAA4-010 Banner "Category" tap action is accepted, stored and shown as a choice, but the customer app does nothing with it; the product id is unvalidated free text

- Severity: low
- Where: `src/components/admin/BannerManagementPanel.tsx:283-304`; `apps/mobile/src/features/menu/BannerCarousel.tsx:122-124`, `:170`
- Effective: yes.
- What is wrong: only `actionType === 'product'` navigates. Category and none are inert (the code comment says "kept intentionally simple"). The admin UI offers Category as a working option. The action value is a free text field with no UUID check. The mobile app builds `router.push(\`/product/${b.actionValue}\`)`from it, so a typo or a deleted product opens a broken screen. A value such as`../x` changes the route. Admin-only input, so this is not an attack path.
- Impact: a dead banner or a broken deep link on the customer home screen.
- Confidence: confirmed.
- Suggested fix: remove the Category option or implement it. Validate the id as a UUID that exists.

### F-TAA4-011 Report "discounts" and "Total Coupon Savings" include loyalty and any other price reduction, so they will not match the coupon report

- Severity: low
- Where: `src/components/admin/ReportsPanel.tsx:97`, `:108`, `:125`, `:400-405` vs `src/lib/reports.ts` `buildCouponUsage`
- Effective: yes.
- What is wrong: the card "Total Coupon Savings" and the "Discounts" columns compute `(subtotal + deliveryFee) - total`. That includes loyalty redemption, which the RPC returns as `loyalty_discount_amount` but `mapReportOrder` drops. The coupon-usage report sums `discountAmount` only (coupon). The same period shows two different "coupon" figures.
- Impact: an accountant reconciling coupon cost sees a mismatch with no label explaining it.
- Confidence: confirmed.
- Suggested fix: carry `loyalty_discount_amount` through and label the columns.

### F-TAA4-012 Forward order-status changes fire immediately from a bare select, with no confirm, though they are irreversible and customer-visible

- Severity: low
- Where: `src/components/admin/view/orders/OrderReceiptModal.tsx:168-185`
- Effective: yes.
- What is wrong: `onChange` goes straight to `onStatusChange`. The only prompt is for an unpaid online order (`LiveOrdersPanel.tsx:99-113`). The transition table is forward-only (`delivered` and `cancelled` are terminal, `ready` can jump to `delivered`), so a mis-pick cannot be undone. Per CLAUDE.md section 7 each status change pushes live to the customer. `delivered` also promotes pending loyalty points to spendable (`20260918120000...`: "promotes `earn_pending` on DELIVERY"). Cancel has its own confirm; delivered, out_for_delivery and ready do not.
- Impact: a misclick can send a wrong customer push and credit loyalty points that cannot be recalled by the console.
- Confidence: confirmed.
- Suggested fix: confirm terminal and customer-visible steps, at least `delivered`.

### F-TAA4-013 Banner start and end times are interpreted in the browser's time zone, not Riyadh

- Severity: info
- Where: `src/components/admin/BannerManagementPanel.tsx:41`
- Effective: yes, only if the admin's browser is not on Riyadh time.
- What is wrong: `new Date(datetime-local).toISOString()` uses the browser zone. Elsewhere the console deliberately uses Riyadh time (`ReportsPanel` uses `riyadhRangeToUtc`). There is no check that the end is after the start.
- Confidence: confirmed.
- Suggested fix: convert with the Riyadh helper and validate the order.

### F-TAA4-014 Payment panel: server-supplied checkout URL is opened without a scheme check; webhook verification code is readable by any `is_staff()`

- Severity: info
- Where: `src/components/admin/MoyasarPaymentPanel.tsx:164-166`, `:68-73`; `src/lib/api.ts:699-707`
- Effective: no known exploit.
- What is wrong:
  - `window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer')` uses a value from the edge function with no http/https check. With `noopener` a `javascript:` value would not run in this origin, so it is only hygiene.
  - `latestWebhookVerification` reads `integration_sync_logs` directly. The policy is staff read (`20260707121300_payments_and_sync.sql:64-66`, `is_staff()` = admin or accountant at AAL2). The accountant is "view-only" but can read this code (via the panel, which still calls `load()` when `disabled`). The code is a one-time Moyasar activation value. It matters only to someone who also holds Moyasar dashboard access. The same table's other rows are visible to accountants too.
- No payment behaviour was touched. Cross-reference only.
- Confidence: likely.

### F-TAA4-015 Revealed branch credentials stay on screen until the operator presses Hide or leaves the page

- Severity: info
- Where: `src/components/ops/BranchReferenceCard.tsx:36`, `:47-49`
- Effective: yes.
- What is wrong: a revealed secret is kept in component state with no timeout and no hide on blur or visibility change. The audit row is written only at reveal time. On a shared cashier terminal a revealed password can sit on screen. The server side is sound (see Files read).
- Confidence: confirmed.
- Suggested fix: auto-hide after a short interval or on tab hide.

## Cross-references

- `docs/OWNER_ACTIONS.md` section 61 and `MIGRATIONS.md` section 70: whether `20261018120000` is applied decides whether F-TAA4-001 is live. This needs a read-only live check by the area that owns migration state.
- `integration_sync_logs` staff-read policy (`20260707121300_payments_and_sync.sql:64-66`): its request and response columns are readable by accountants. Whoever audits payment tables should check what those columns hold (F-TAA4-014).
- `loyalty_multipliers.product_id/category_id ... on delete cascade`: deleting a product or an empty category silently deletes the campaigns scoped to it (it does not widen them). Relevant to the loyalty area.
- `src/lib/productImages.ts:69` `productImagePathFromUrl` is host-agnostic. Anything that calls `removeByUrl` with a data-controlled URL should be checked, for example the banner image removal path using `storage_path`.
- `apps/mobile/src/features/menu/BannerCarousel.tsx:123` builds a route from `action_value`. The mobile area should confirm the product route validates its id.
- The server-input-bounds migration (`20261005120000_server_input_bounds.sql`) was not checked for `legal_documents`, `homepage_banners` or `products` length caps. The DB area should confirm.
