# WCO-05 findings: console entry, dark palette, shared types, legal page, calculations

Package files (pinned commit `fe53628`): `src/legal/legalPage.ts`, `src/legal/main.ts`, `src/legal/prerender.ts`, `src/legal/prerender.test.ts`, `src/main.tsx`, `src/theme-dark.css`, `src/types.ts`, `src/utils/calculations.ts`, `src/utils/calculations.test.ts`.

Current tree (`50a2241`, `auditcur3`): the four `src/legal/*` files and `src/main.tsx` are byte-identical (`diff -q` printed nothing). `theme-dark.css` only adds three status-ink tokens. `types.ts` drops nine unused `BrandSettings` fields. `calculations.ts` drops the stock-photo default and adds a duplicate-product check, with new tests.

Executed locally: a clone of `sma_chain_template` (`audit_wco_05_1`, dropped afterwards) for the `legal_documents` schema, its policies and an anon read inside a rolled-back transaction, and the `orders` enums and CHECK constraints. WCAG ratios were computed with a short Node script using the WCAG 2.1 luminance formula. Vitest was not run, because it writes a cache under `node_modules`, outside `results/`.

## Summary

| ID  | Severity | Title                                                                                                   | Effective today |
| --- | -------- | ------------------------------------------------------------------------------------------------------- | --------------- |
| 001 | low      | CSV import turns an empty image cell into a stock burger photo on the live menu                          | no (fixed)      |
| 002 | low      | `modifierGroupIds: ['mg-heat-level']` claims to assign a heat-level group and does nothing               | yes             |
| 003 | low      | The dark palette does not lift `--color-ember`, so ember label and caption text falls below AA in dark mode | yes             |
| 004 | low      | "The ONLY place contact details are hardcoded" is false: there are three copies                          | yes             |
| 005 | low      | `prerender.ts` header describes a hiding mechanism the page no longer uses                               | yes             |
| 006 | low      | `Order` comments state a seven-value sync-state list and a total formula without the comp discount       | yes             |
| 007 | low      | Most CSV row errors stay English in the Arabic console                                                   | yes             |
| 008 | low      | The public legal page's fetch has no timeout, so a hung request leaves "Loading…" up with no retry       | yes             |
| 009 | info     | `calculateDistance` has no caller outside its own test                                                   | yes             |
| 010 | info     | The static snapshot titles and meta line follow different rules from the live page                       | yes             |

No critical or high finding.

### F-WCO-05-001 CSV import turns an empty image cell into a stock burger photo on the live menu

- Severity: low
- Aspect: correctness, data, duplicate rule
- Where: `src/utils/calculations.ts:404` and `:460` (`parseCSVMenu`); persisted by `src/context/AppContext.tsx:1214-1236` (`bulkUploadMenu`) through `src/lib/mappers.ts:379-391` (`productToDbInsert`, `image_url: p.imageUrl`)
- Effective: no (fixed since the pinned commit)
- Fixed since the pinned commit: yes. `auditcur3/src/utils/calculations.ts:420-425` now reads `const imageUrl = cells[8] ?? '';`, and `auditcur3/src/utils/calculations.test.ts:205-253` adds cases for it, including the template's orange-juice row.
- What is wrong: at the pinned commit an empty or absent ninth cell becomes `https://images.unsplash.com/photo-15689…`, a burger photo. The hand-edit path removed the same default on purpose (`src/components/admin/MenuManagementPanel.tsx:156-160`: "This used to persist an Unsplash BURGER into image_url for any product saved without one … a confidently wrong photo is not"). So the two ways of creating a product disagree. The shipped template's third row (`calculations.ts:255`, orange juice) has an empty image cell, so importing the template unchanged puts a burger photo on a juice.
- Evidence: `calculations.ts:404` `const imageUrl = cells[8] || 'https://images.unsplash.com/photo-15689…';`; `:460` repeats the fallback. `mappers.ts:388` `image_url: p.imageUrl,`. Also recorded as F-TAA4-007 (`notes/tierA-A4.md:98`) and in `cross/X10-input-handling.md:120`.
- How to reproduce or confirm: in a pinned-tree test, `parseCSVMenu(header + '\nDrinks,مشروبات,Juice,عصير,d,و,10,100,', [])` gives `products[0].imageUrl` starting with `https://images.unsplash.com/photo-15689…`.
- Impact: customers see a burger photo on items that are not burgers, until an administrator replaces each image. No money or data effect.
- Confidence: confirmed (code path read end to end to the insert)
- Suggested fix: already done on the default branch.
- Live step implied: none for the code. Products already imported this way still carry the URL in Production; finding them is a read-only query, and changing them is a §5 live write.

### F-WCO-05-002 `modifierGroupIds: ['mg-heat-level']` claims to assign a heat-level group and does nothing

- Severity: low
- Aspect: truth of comments, dead code
- Where: `src/utils/calculations.ts:462` (`parseCSVMenu`); the same literal at `src/components/admin/MenuManagementPanel.tsx:170`
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/utils/calculations.ts:490` and `auditcur3/src/components/admin/MenuManagementPanel.tsx:171` are unchanged.
- What is wrong: the line reads `modifierGroupIds: ['mg-heat-level'] // default heat level modifier group assigned`. No group is assigned. `productToDbInsert` (`src/lib/mappers.ts:379-391`) does not write modifier links, and `mg-heat-level` is a prototype id: it is not a uuid, so it could not be a `modifier_groups` id. The id appears in no migration, mapper or seed.
- Evidence: `grep -rn "mg-heat-level" --include=*.ts --include=*.tsx src` returns only `calculations.ts:462` and `MenuManagementPanel.tsx:170`. The same search for `modifierGroupIds` finds the known positive `src/lib/mappers.ts:107` (the read mapping from `product_modifier_groups`), so the search works. `productToDbInsert` lists `category_id, name_en, name_ar, description_en, description_ar, price, calories, image_url, is_active, sort_order`, and nothing else.
- How to reproduce or confirm: import any CSV row on a local stack, then query `product_modifier_groups` for the new product. It has no rows.
- Impact: an administrator who reads the code, or the parsed preview object, would expect imported items to carry a heat-level choice. They carry none. There is no customer-facing effect.
- Confidence: confirmed
- Suggested fix: set `modifierGroupIds: []` and delete the comment, in both places.
- Live step implied: none

### F-WCO-05-003 The dark palette does not lift `--color-ember`, so ember label and caption text falls below AA in dark mode

- Severity: low
- Aspect: accessibility (contrast), design-system parity, tests
- Where: `src/theme-dark.css:3-37` (no `--color-ember` override; only `--color-ember-deep` at `:36`); `src/design-system/ui/Text.tsx:37` (`ember: 'text-ember'`); for example `src/components/admin/MenuManagementPanel.tsx:396`, `src/components/admin/LazywaitPanel.tsx:98`, `:177`, `src/components/admin/OrderIntegrityPanel.tsx:118`
- Effective: yes (dark mode is a console option: `src/lib/theme.ts:37`, `index.html:25`)
- Fixed since the pinned commit: no. `auditcur3/src/theme-dark.css` adds only `--color-mint-ink`, `--color-sky-ink` and `--color-danger-ink` (`:21-25`), and `auditcur3/src/design-system/ui/Text.tsx:37` still maps `ember` to `text-ember`.
- What is wrong: the file's own comment (`:35`) says "Brand text is lifted on the dark ground while red fills remain unchanged", but it lifts `--color-ember-deep`, while the design system's `Text` tone `ember` draws `text-ember`, the unlifted fill colour `#E02D3D` (`src/index.css:46`). Text tone `ember` is used for sub-tab labels, Refresh and Retry captions and download links: 23 uses, 21 of them at `label` (13px) or `caption` (11.5px) size.
- Evidence: computed WCAG 2.1 contrast of `#E02D3D` on the dark grounds: con-bg `#100C1C` 4.23:1, con-surface `#1E1A2E` 3.71:1, con-surface-2 `#252040` 3.39:1, all under 4.5:1. Every ink the file does override clears AA, for example con-text-3 on con-surface 7.12:1 and danger-ds on danger-tint 7.33:1. `src/design-system/contrastContract.test.ts:100-101` states "The dark half is pinned in apps/mobile/src/theme/darkContrastContract.test.ts". No test reads `theme-dark.css` at the pinned commit (`grep -rln "theme-dark" src scripts .github` → only `src/main.tsx`). The same light-mode pairing is already below AA (4.08:1 on con-bg). That is the reason `emberText` exists (`generated/tokens.ts:52`), but the console tone does not use it.
- How to reproduce or confirm: switch the console to dark mode, open Menu, and measure the active sub-tab label against its ground in devtools.
- Impact: low-vision staff using dark mode read small red labels and action captions at 3.4-4.2:1. They remain legible to most users.
- Confidence: confirmed for the ratios; "23 uses" is from `grep -rn "tone=\"ember\"\|tone={[^}]*'ember'"` over non-test `.tsx` files
- Suggested fix: map tone `ember` to an ink token (`emberText` in light, a lifted value in dark), and extend the console contrast test to the dark palette.
- Live step implied: none (the web console deploys on merge, §13)

### F-WCO-05-004 "The ONLY place contact details are hardcoded" is false: there are three copies

- Severity: low
- Aspect: truth of comments, duplicate code
- Where: `src/legal/main.ts:182-186` (comment) and `:67`, `:78` (the strings); `src/legal/prerender.ts:115`; `legal.html:178`
- Effective: yes
- Fixed since the pinned commit: no. All three files are identical in `auditcur3` (`main.ts:182`, `prerender.ts:115`, `legal.html:178`).
- What is wrong: the comment says "The ONLY place contact details are hardcoded … Everywhere else the list links to that document, so there is nothing here to drift out of step with the database." The same email and phone line is also written into the static snapshot by `renderStaticLegal` and into the no-JavaScript notice in `legal.html`. If the support number changes in the `contact_support` document, three copies in source must change too, and the comment tells the next editor there is only one.
- Evidence: `grep -n "info@spicymeal.com.sa" src/legal/*.ts legal.html` → `main.ts:67`, `main.ts:78`, `prerender.ts:115`, `legal.html:178`.
- How to reproduce or confirm: run the grep above.
- Impact: a stale support number on the store-review page and its no-JavaScript fallback after a change. Low.
- Confidence: confirmed
- Suggested fix: one exported constant used by both modules, and the comment corrected. `legal.html` is static, so either note it or have the plugin write it.
- Live step implied: none

### F-WCO-05-005 `prerender.ts` header describes a hiding mechanism the page no longer uses

- Severity: low
- Aspect: truth of comments
- Where: `src/legal/prerender.ts:27-33`
- Effective: yes
- Fixed since the pinned commit: no (`auditcur3/src/legal/prerender.ts:28` is the same text)
- What is wrong: point 2 says "a browser hides it the moment the module boots and renders live rows". The module does not hide anything. `main.ts` never touches `#prerendered`. The snapshot is hidden by CSS from the first paint and revealed only by a `<noscript><style>` (`legal.html:156-158` `#prerendered { display: none; }`, revealed at `:160-166`). `legal.html:128-142` records that the script-based hiding was dropped because CSP blocks inline script. `prerender.test.ts:133-139` pins the CSS mechanism. So the header describes the first, rejected design.
- Evidence: `grep -n "prerendered" src/legal/main.ts` returns nothing. The same grep on `legal.html`, the known positive, returns its rules.
- How to reproduce or confirm: read the lines cited.
- Impact: a maintainer could "restore" a script-based hide that CSP blocks in production, which is exactly the defect `legal.html:130-136` describes.
- Confidence: confirmed
- Suggested fix: reword point 2 to the CSS-hidden, noscript-revealed mechanism.
- Live step implied: none

### F-WCO-05-006 `Order` comments state a seven-value sync-state list and a total formula without the comp discount

- Severity: low
- Aspect: truth of comments, contracts, money (display)
- Where: `src/types.ts:223` (`lazywaitSyncState`), `src/types.ts:216` (`total`), `src/types.ts:195-242` (`Order`, no comp fields)
- Effective: yes
- Fixed since the pinned commit: no (`auditcur3/src/types.ts:216` and `:223` are unchanged)
- What is wrong: (a) `:223` says `// pending|syncing|synced|failed|blocked|dead_letter|skipped`. The column's CHECK allows nine values. `awaiting_payment` and `confirmation_required` are missing, and they are the two that F-WAD-03-007 and F-WAV-04-002 found rendered wrongly. (b) `:216` gives `total` as `subtotal + deliveryFee - discountAmount - loyaltyDiscountAmount`. Since the comp migrations, the server also subtracts `comp_discount_amount` (the 2026-08-26 `…_comp_order_totals.sql` migration), and `Order` has no field to carry it. A comped order's receipt then does not add up. That consequence is recorded as F-X02-005, which covers the feed and the receipt; this finding is the type and its comment.
- Evidence: on `audit_wco_05_1`: `orders_lazywait_sync_state_check | CHECK ((lazywait_sync_state = ANY (ARRAY['pending', 'syncing', 'synced', 'failed', 'blocked', 'dead_letter', 'skipped', 'awaiting_payment', 'confirmation_required'])))`. `grep -rn "comp_discount\|compDiscount" src --include=*.ts --include=*.tsx` (non-test) returns nothing; the same search over `supabase/migrations` finds 11 files, so the term is right.
- How to reproduce or confirm: the query `select pg_get_constraintdef(oid) from pg_constraint where conrelid='public.orders'::regclass and contype='c'` on a chain clone.
- Impact: misleading reference for anyone writing a new state mapping or a receipt line. The money effect is display-only, as F-X02-005 records.
- Confidence: confirmed
- Suggested fix: type `lazywaitSyncState` as the nine-value union, so a missing case fails compilation. Add `compDiscountAmount`/`isComped` with the F-X02-005 fix.
- Live step implied: F-X02-005's fix needs a migration to return the comp fields (a §5 apply). The type change alone needs none.

### F-WCO-05-007 Most CSV row errors stay English in the Arabic console

- Severity: low
- Aspect: i18n
- Where: `src/utils/calculations.ts:359` (empty file), `:383` (insufficient columns), `:407` (missing required fields), `:416` (invalid price)
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/utils/calculations.ts:375`, `:399`, `:428` and `:437` are still English-only. The new duplicate message is bilingual.
- What is wrong: `parseCSVMenu` takes `lang` and translates four refusals (`MENU_CSV_TEXT`). The four commonest row errors ignore it, so an Arabic-language administrator gets a mixed list in which the invalid-price error, the one that stops a wrong price going live, is in English. The comment at `:283-285` acknowledges it ("The older row messages below are still English-only").
- Evidence: `:416` `errors.push(\`Row ${i + 1} has an invalid price: "${priceRaw}".\`);` is pushed whatever `lang` is. The test pins the English text (`calculations.test.ts:245`, `:367`, `:375`).
- How to reproduce or confirm: `parseCSVMenu(header + '\nX,س,A,أ,d,و,free,1,', [], 'ar').errors` returns the English sentence.
- Impact: Arabic-reading staff may not understand why a row was skipped. The row is still refused, so no wrong data lands.
- Confidence: confirmed
- Suggested fix: move the four messages into `MENU_CSV_TEXT` with Arabic copy.
- Live step implied: none

### F-WCO-05-008 The public legal page's fetch has no timeout, so a hung request leaves "Loading…" up with no retry

- Severity: low
- Aspect: failure, tests
- Where: `src/legal/main.ts:115-134` (`load`), `:187-189` (the loading branch, which has no retry button)
- Effective: yes
- Fixed since the pinned commit: no (`auditcur3/src/legal/main.ts` is identical)
- What is wrong: `fetch(...)` has no `signal`. The Retry button is rendered only when `failed` is true (`:175-181`). If the request neither resolves nor rejects, for example on a stalled mobile connection or a proxy that holds the socket, the page shows "Loading…" until the browser's own network timeout, which in common browsers is minutes, and offers no way to retry. The build-time plugin bounds the same request (`vite.config.ts:61-63`, `AbortSignal.timeout(20_000)`), so the runtime path is the less protected one. `legalPage.ts:38-42` states the very concern this leaves open: a page stuck on "Loading…" is "indistinguishable from a broken policy URL". No test covers `main.ts`; `legalPage.test.ts` and `prerender.test.ts` test the pure modules only.
- Evidence: `:125-127` `const res = await fetch(\`${SUPABASE_URL}/rest/v1/legal_documents?...\`, { headers: publicRestHeaders(SUPABASE_PUBLIC_KEY), });`.
- How to reproduce or confirm: serve `legal.html` with a devtools request-blocking rule that stalls the request rather than failing it, and watch the page stay on "Loading…".
- Impact: a reviewer or customer on a poor connection sees an apparently broken policy page. JavaScript-enabled visitors never see the static snapshot (CSS hides it), so it does not help them.
- Confidence: likely. The code path is certain; how long a real browser waits depends on the network stack.
- Suggested fix: `AbortSignal.timeout(...)` on the request, so a timeout falls into the existing failed/retry branch.
- Live step implied: none (deploys with the web build)

### F-WCO-05-009 `calculateDistance` has no caller outside its own test

- Severity: info
- Aspect: dead code
- Where: `src/utils/calculations.ts:13-28` (`calculateDistance`, `deg2rad`)
- Effective: yes
- Fixed since the pinned commit: no (`auditcur3/src/utils/calculations.ts:13`)
- What is wrong: the exported haversine helper is used only by `calculations.test.ts:89-105`. It also rounds to 0.1 km (`:23`), which would be the wrong primitive for any coverage decision. Delivery coverage uses polygons (`DeliveryZone`).
- Evidence: `grep -rlw calculateDistance src apps/mobile/src scripts vite.config.ts e2e`, excluding the two calculations files, finds 0 files. The same command finds 5 files for the known-used `formatSAR`.
- How to reproduce or confirm: the grep above.
- Impact: none at runtime.
- Confidence: confirmed
- Suggested fix: delete it with its tests, or record why it is kept.
- Live step implied: none

### F-WCO-05-010 The static snapshot titles and meta line follow different rules from the live page

- Severity: info
- Aspect: duplicate rule, correctness
- Where: `src/legal/prerender.ts:90-92` (`section`) versus `src/legal/legalPage.ts:122-127` (`docTitle`) and `:143-150` (`metaLine`)
- Effective: yes
- Fixed since the pinned commit: no (both files identical in `auditcur3`)
- What is wrong: the snapshot heading is `title ?? doc.document_type`. Only `null` falls back, and it falls back to the raw type. The live page treats a blank title as missing and falls back to the canonical registry title (`LEGAL_DOC_TITLES`). The schema makes titles `NOT NULL` (`audit_wco_05_1`, `\d public.legal_documents`), so the only reachable case is an empty or blank title, which produces an empty `<h2>` in the snapshot. The meta line is `v2.1 · 2026-09-08` in the snapshot and `Version 2.1 · Effective 2026-09-08` (localised) live.
- Evidence: `prerender.ts:90` `escapeHtml(title ?? doc.document_type)`; `legalPage.ts:124-126` `if (stored.trim().length > 0) return stored; const canonical = LEGAL_DOC_TITLES[...]`.
- How to reproduce or confirm: `renderStaticLegal([{...doc, title_en: ''}], 'x')` contains `<h2 lang="en" dir="ltr"></h2>`.
- Impact: cosmetic, and only in the no-JavaScript snapshot.
- Confidence: confirmed
- Suggested fix: reuse `docTitle` and `metaLine` in `section`.
- Live step implied: none
