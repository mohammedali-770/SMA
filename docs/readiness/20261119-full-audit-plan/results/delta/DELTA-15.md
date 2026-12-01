# DELTA-15: console report, CSV import, dark ink tokens and type cleanup

Slice of the delta audit (pinned commit fe53628 to tip 6220ee3), 7 files under `src/`. Every diff was read in full. Current files were read as follows: `reports.ts`, `reports.test.ts`, `theme-dark.css` and `productImagesRemove.test.ts` whole; `calculations.ts` lines 255-497 (all hunks); `calculations.test.ts` lines 195-260 (the new block and its surroundings); `types.ts` lines 235-304. The callers were read too (`ReportsPanel.tsx`, `MenuManagementPanel.tsx`, `AppContext.tsx` `bulkUploadMenu`, `mappers.ts`, `api.ts` `removeByUrl`). The changes arrived in two commits: `cbf4108` (#525) for the report, CSV and image-test files, and `50a2241` (#543) for `theme-dark.css` and `types.ts`.

Execution: the test files that cover this slice (`productImagesRemove`, `reports`, `calculations`, `mappers`, `src/design-system/ui/statusInkWiring`) were run in a `git archive` copy of the tip outside the repository: 127 tests passed. Mutants were then applied to that copy; the results are under F-DELTA-15-004 and in the file notes. The local chain database (a clone of the template, dropped afterwards) was used to evaluate the `products_image_url_safe` constraint.

### F-DELTA-15-001 The CSV import does not check the image cell against the https rule the catalog constraint enforces, and the import is not transactional

- Severity: low
- Aspect: 5.1 items 2 and 4 (inputs, failure), 5.6 (destructive and half-written actions)
- Where: `src/utils/calculations.ts:425` (`const imageUrl = cells[8] ?? '';`) and `:488`; consumer `src/context/AppContext.tsx:1252-1258` (`bulkUploadMenu`, one `createProduct` per row); constraint `supabase/migrations/20261124…_catalog_image_url_checks.sql` (`products_image_url_safe`)
- Effective: unknown (the constraint exists in the repository and on the local chain; whether it is applied in Production was not read)
- What is wrong: the delta makes an empty image cell stay empty, and an empty string is accepted by the constraint. A non-empty cell is passed through unchanged, with no check of scheme or length. If the sheet holds an `http://` URL, a bare filename or a pasted path, the database refuses that row on insert. The import writes one row at a time, so the rows before it are already live, the rows after it are never written, and the administrator gets the generic write error and a count.
- Evidence: `calculations.ts:425` `const imageUrl = cells[8] ?? '';` (no further check before `:488` `imageUrl,`). `AppContext.tsx:1257` `await adminApi.createProduct(productToDbInsert({ ...p, categoryId: realCatId }, count + 1));` inside a `try` whose `catch` returns `{ success: false, count, skipped }` (`:1262-1269`). On the local chain database: `select public.is_https_image_url('http://x.example/a.jpg'), public.is_https_image_url('https://x.example/a.jpg'), public.is_https_image_url('')` returned `f|t|f`, and the constraint is `CHECK (((image_url IS NULL) OR (image_url = ''::text) OR is_https_image_url(image_url)))`.
- How to reproduce or confirm: on a local database with the chain applied, import a three-row sheet whose second row has `http://cdn.example/a.jpg` in the ninth column; the first row is live, the second raises, the third is never written.
- Impact: an administrator importing a mixed sheet gets a half-imported menu after a typo in one image cell. The parser's per-row warning list, which exists to catch exactly this class of row problem, says nothing. No customer data or money is involved.
- Confidence: likely (the local behaviour of the constraint is measured; the Production apply state and the console's handling of the error text are not).
- Suggested fix: validate a non-empty image cell in `parseCSVMenu` with the same rule as the constraint (https, no spaces, at most 2048 characters) and report the row as skipped in both languages, as the duplicate check does.
- Live step implied: console deploy only.

### F-DELTA-15-002 The three dark status-ink values are pinned only for existence, so the contrast the comment claims is not tested

- Severity: low
- Aspect: 5.1 items 8 and 10 (truth of comments, tests); accessibility
- Where: `src/theme-dark.css:21-25`; test `src/design-system/ui/statusInkWiring.test.ts:46-55` (`the ink variables exist in both themes`)
- Effective: yes
- What is wrong: the new comment states that mint, sky and danger on their dark tints measure 8.84, 6.07 and 7.33:1 and that "darkening them would FAIL on dark". The numbers are right (recomputed below). But the only test that reads `theme-dark.css` checks that each variable matches `--color-<name>:\s*#[0-9A-Fa-f]{6}`. It would pass if the dark values were replaced by the light inks, which measure 2.84:1 for mint on the dark tint. `contrastContract.test.ts:100-101` says the dark half is pinned in `apps/mobile/src/theme/darkContrastContract.test.ts`, which covers the mobile theme, not this console file.
- Evidence: WCAG relative-luminance ratios computed from the file's own values: `#4ADE80` on `#13291E` 8.84, `#60A5FA` on `#16253A` 6.07, `#FF8B99` on `#2E1A1E` 7.33, and the light ink `#0E7A3E` on `#13291E` 2.84. `statusInkWiring.test.ts:53` `expect(css, ...).toMatch(new RegExp(\`--color-${n}:\\s*#[0-9A-Fa-f]{6}\`))`.
- How to reproduce or confirm: change `--color-mint-ink` in `theme-dark.css` to `#0E7A3E`; `statusInkWiring.test.ts` still passes.
- Impact: a later edit to the dark palette (the tints or the inks) can drop status pill text below AA in the console's dark theme with no failing test. Nothing is wrong today.
- Confidence: confirmed.
- Suggested fix: add the three dark pairs to a contrast test that reads the CSS values, as `contrastContract.test.ts` does for the light half.
- Live step implied: none.

### F-DELTA-15-003 `BrandSettings` still carries `instagram` and `twitter`, which nothing reads, with a placeholder handle that differs from the real link

- Severity: low
- Aspect: 5.1 item 9 (dead and duplicate code), 5.1 item 8
- Where: `src/types.ts:260-266`; `src/data/initialData.ts:20-21`; test `src/lib/mappers.test.ts:200-204` (pins the five keys)
- Effective: yes
- What is wrong: the delta removes eight fields that had no backend (the fix for F-X20-001) and its test asserts the type "models only what app_settings backs". Two of the five fields left do not fit that sentence: `instagram` and `twitter` have no column, no patch in `brandPatchToDb`, and no reader. They are filled from the bundled default `'spicymeal_sa'`, while the customer app links `https://www.instagram.com/spicymeal/`. The mapper comment names only colour and VAT as modelled.
- Evidence: `grep -rniE "brandSettings\.(instagram|twitter)|\.instagram|\.twitter" src apps/mobile/src` finds nothing (the pattern was first run on the known positive `ProfileScreen.tsx:24`, where `key: 'instagram'` matches the looser form). `mappers.ts:353-358` `brandPatchToDb` writes only `primary_color`, `secondary_color`, `vat_percentage`. `mappers.test.ts:204` `['instagram', 'primaryColor', 'secondaryColor', 'twitter', 'vatPercentage']`.
- How to reproduce or confirm: the grep above; read `brandPatchToDb`.
- Impact: a future screen that reads these would show a handle that is not the real one, and the test now treats the dead fields as part of the contract. No current effect.
- Confidence: confirmed.
- Suggested fix: remove the two fields and the two keys from the test, or give them a column and a patch.
- Live step implied: none.

### F-DELTA-15-004 The `removeByUrl` test passes when the reference query, its column or the bucket is wrong

- Severity: low
- Aspect: 5.1 item 10 (tests), 5.6 (destructive actions)
- Where: `src/lib/productImagesRemove.test.ts:11-20` (mock) and `:37-58` (cases); code under test `src/lib/api.ts:1358-1365`
- Effective: yes
- What is wrong: the mock's `like` ignores its arguments and `storage.from` ignores the bucket, so the test cannot see what is asked. Three mutants of `removeByUrl` all leave the five tests green: the pattern `%${path}%` changed to `${path}%` (which would never match a stored full URL, so the check would always find nothing and the file would be deleted while another product still uses it); the `products` query on `name_en` instead of `image_url`; and the bucket changed to `'other'`. This is the data-loss path that F-WAD-05-001 and F-TAA4-005 are about; the test pins the branches (own object, product reference, banner reference, failed check, foreign host) but not the query that decides them. The `error` mock is also shared, so a failure of the banner read alone is not distinguished from the product read.
- Evidence: in a `git archive` copy of the tip, `vitest run src/lib/productImagesRemove.test.ts` printed `Tests 5 passed (5)` for each of the three mutants; deleting the banner count check (`|| (banner.count ?? 0) > 0`) fails one test, so the suite does catch that mutant. The mock lines: `like: async () => ({ count: counts[table], error: counts.error })` and `storage: { from: () => ({ remove }) }`.
- How to reproduce or confirm: in a scratch copy, change `api.ts:1358` to `const pattern = \`${path}%\`;` and run the file.
- Impact: a later edit to the query could re-open the delete-while-shared defect with a green test. Nothing is wrong today; the code reads correctly.
- Confidence: confirmed (mutants executed).
- Suggested fix: record the arguments of `like` and `storage.from` in the mock and assert `('image_url', '%products/a.jpg%')` and the bucket name.
- Live step implied: none.

## Earlier findings touched

- F-WAD-07-007 (deleted products collapse into one report row, "Sides & Burgers" fallback): fixed. `src/lib/reports.ts:164` keys `deleted:${snapshot}` and `:142` supplies `UNKNOWN_CATEGORY_LABEL`; `reports.test.ts:67-107` pins both. A key-by-name mutant fails a test. A live line whose `productId` is set but absent from `products` keeps an `id:` key and the unknown label; that branch has no test (run in a scratch test: two such lines gave two rows).
- F-WAD-07-008 (aggregations recomputed per render): not fixed. `ReportsPanel.tsx:138` calls `buildProductSales` on every render and `reports.ts:162,167` still do a linear `find` per line.
- F-WAD-05-002 (importing a sheet twice duplicates products): partly fixed, as the earlier record says. `calculations.ts:353-359` and `:465-470` skip a same-name same-category row from the menu or earlier in the file, with both-language messages; both callers pass `products` (`MenuManagementPanel.tsx:310`, `:379`). Residual unchanged: the check runs at parse time only.
- F-WCO-05-001 (CSV empty image cell becomes a stock burger photo): fixed. `calculations.ts:425` and `:488`; the tests at `calculations.test.ts:205-225` fail when the default is restored (two tests failed under that mutant).
- F-WCO-05-003 (dark palette does not lift `--color-ember`): not fixed; `theme-dark.css` adds only the three ink variables.
- F-X20-001 and F-WAD-08-003 (Brand tab fields that save nothing): fixed on the type side. `types.ts:260-266` drops the eight fields and `mappers.test.ts:201-207` pins their absence. Two dead fields remain (F-DELTA-15-003).
- F-X14-004 (status text under AA): the dark half is added at `theme-dark.css:21-25`; the values are correct and unpinned (F-DELTA-15-002).
- F-WAD-05-001 and F-WLB-07-002 (`removeByUrl` deletes a shared or foreign object): the fix is in `api.ts` and `productImages.ts`, outside this slice; the new test pins its branches but not the query (F-DELTA-15-004).
- F-DBM-18-S007 (report feed has no variant fields): unchanged. `buildProductSales` still groups by product id and so merges size tiers of one product.
- F-WLB-07-005 (`lazywaitRefOf` blank number hides a real ref): not touched; `reports.ts:129-131` is unchanged.

## Not verified

- Whether `20261124…_catalog_image_url_checks` is applied in Production (no live read was made), which decides whether F-DELTA-15-001 is reachable today.
- Whether `products` in the console context includes inactive products. `parseCSVMenu` can only skip a duplicate of a product it is given; `AppContext.tsx:493` maps the whole catalog fetch, and I did not read that fetch's filter.
- The dark-theme ratios were computed with the standard WCAG formula; no browser render was made, and the Tailwind classes that consume the inks were not checked against a built stylesheet.
- `apps/mobile/src/design-system/ui/statusInkWiring.test.ts` could not be loaded in the scratch copy (it needs the Expo tsconfig); it is a mobile file outside this slice.
- The Arabic duplicate message (`calculations.ts:315-317`) was checked for shape and the row-number prefix only; it has not had a native read.
