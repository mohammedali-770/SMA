# MUI-05 findings: mobile theme, types and utils

Package files, all read in full from disk at the pinned tree, each blob
recomputed with `git hash-object` and equal to `ledger.tsv` (12 of 12):
`theme/darkContrastContract.test.ts` 1-192, `theme/makeStyles.ts` 1-27,
`theme/palette.ts` 1-70, `theme/paletteBinding.test.ts` 1-106, `types/db.ts`
1-253, `types/models.ts` 1-291, `types/react-native-webview.d.ts` 1-36,
`types/webviewTypeShim.test.ts` 1-72, `utils/format.ts` 1-127,
`utils/formatSAR.test.ts` 1-62, `utils/orderLineLabel.test.ts` 1-60,
`utils/uuid.ts` 1-33 (all under `apps/mobile/src/`).

Method. Lenses §5.1 on every line and §5.5. Calls out of the package were
followed: `lib/mappers.ts:80-140`, `:262-300`; `lib/orderSelect.ts` (column
lists); `services/api.ts:90-100`, `:280`, `:345-358`, `:436-452`;
`features/cart/cartOrderBody.ts:13-27`; `store/CartProvider.tsx:6-56`;
`components/Price.tsx:1-45`; `components/SaudiRiyalSymbol.tsx:1-50`;
`features/orders/view/confirmationTone.ts:1-29`; `ConfirmationHero.tsx:24`,
`:60-67`, `:75`; `features/checkout/view/CheckoutFooter.tsx:71-130`;
`components/Header.tsx:71`; `components/QtyStepper.tsx:85`;
`design-system/ui/Text.tsx:46-53`; `design-system/generated/tokens.ts` and
`money.ts`; `src/design-system/contrastContract.test.ts` (the light contract).

Executed, local only:

- A clone `audit_mui_05_1` of `sma_chain_template`: every column named in
  `types/db.ts` (207 references, 21 tables) exists (a deliberately absent column
  returns 0, the positive control); enum and CHECK values read from
  `pg_enum`/`pg_constraint`; unique indexes on `orders` and
  `checkout_sessions` for the idempotency key; return projection of
  `place_customer_order`.
- The package's three runnable suites copied into a scratch directory outside
  the repository (the in-tree run fails before any assertion with
  `Cannot find module 'expo/tsconfig.base/tsconfig.json'`, because mobile
  dependencies are not installed here; CI installs them first): 3 files, 65
  tests pass. `paletteBinding.test.ts` run with cwd at the pinned tree: 2 pass.
  An instrumented copy reporting every `color.` read it classifies, a contrast
  probe over both palettes, and a label probe for `format.ts`.
- `react-native-webview@14.0.1` fetched from the npm registry into its own
  directory: `index.d.ts:8` reads `declare class WebView<P = undefined>`, so
  the shim's premise holds.

Not verifiable here: the `@expo/cli` resolver behaviour the shim header
relies on and React Native 0.88's removal of `StyleSheet.NamedStyles` (no
mobile `node_modules`); which RNG branch of `uuidv4` runs under Hermes; the
output of `toLocaleDateString('en-CA')` on Hermes.

All twelve package files and the two out-of-package files the findings rest on
(`confirmationTone.ts`, `CheckoutFooter.tsx`) are byte-identical in the
current tree (`50a2241`), so every finding below is still present today.

### F-MUI-05-001 The dark contrast contract says only large `ember` text survives, but the checkout consent links draw `ember` at 11.5px and measure 3.49:1 in dark mode

- Severity: low
- Aspect: accessibility, tests, truth of comments
- Where: `apps/mobile/src/theme/darkContrastContract.test.ts:30-32`, `:100-108`; `apps/mobile/src/features/checkout/view/CheckoutFooter.tsx:99`, `:119`, `:129`
- Effective: yes
- Fixed since the pinned commit: no: `apps/mobile/src/features/checkout/view/CheckoutFooter.tsx:99` and `apps/mobile/src/theme/darkContrastContract.test.ts:100-108` are unchanged at `50a2241`
- What is wrong: the contract states "the 28pt chevron, the 72pt confirmation number and the quantity signs are all `ember` and all legitimate at that size" (`:30-32`) and "The three surviving `color.ember` text sites are 28pt, 72pt and title size" (`:101-102`). It pins palette pairs only, so it cannot see call sites. A search for text styles drawing `.ember` finds five sites, not three: `Header.tsx:71` (28pt), `QtyStepper.tsx:85` (title size), `ConfirmationHero.tsx:75` (72pt), `OrderWaitingView.tsx:190` (44pt, large, fine) and `CheckoutFooter.tsx:99`, the Terms and Privacy links in the checkout consent line: "`style={[styles.link, { fontFamily: linkFamily, color: colors.ember }]}`" with `link: { fontSize: typeScale.caption.size }` (`:129`, caption is 11.5) on the footer's `backgroundColor: colors.appSurface` (`:119`). That is normal-size text in the fill colour the contract itself says is "NOT AN INK" (`:13`).
- Evidence: contrast probe over `palette.ts`: dark `ember` on `appSurface` 3.49, light 4.55. So the links clear AA in light and fail it in dark. Search `grep -rnoE "color: *[a-zA-Z]+\.ember\b"` over `apps/mobile/src` returns the five sites; the same pattern finds the known `Header.tsx:71` positive.
- How to reproduce or confirm: the grep above; the contrast formula in `darkContrastContract.test.ts:39-49` on `#D63245` against `#201D23`.
- Impact: in dark mode the links to the documents the customer is agreeing to at checkout are below WCAG AA (3.49 of 4.5). Readable for most, harder for low-vision users. Nothing else is affected.
- Confidence: confirmed for the ratio and the call site; that this footer renders on `appSurface` is read from code, not from a device.
- Suggested fix: draw the links in `colors.emberText`; correct the contract's comment; consider a source assertion that `.ember` is used as text only at large sizes.
- Live step implied: EAS build of the customer app; the web export redeploys on merge.

### F-MUI-05-002 The dark-mode palette guard cannot see `.ts` modules, aliased imports or raw hex, and one shipped `.ts` map freezes the light palette past it

- Severity: low
- Aspect: tests, accessibility, truth of comments
- Where: `apps/mobile/src/theme/paletteBinding.test.ts:4-8`, `:22-29` (`walk`), `:66-92` (`offenders`), `:95-101`; evaded by `apps/mobile/src/features/orders/view/confirmationTone.ts:12-21` and `apps/mobile/src/components/SaudiRiyalSymbol.tsx:15`, `:30`
- Effective: yes
- Fixed since the pinned commit: no: `apps/mobile/src/theme/paletteBinding.test.ts:26`, `:87-88` and `apps/mobile/src/features/orders/view/confirmationTone.ts:12-21` are unchanged at `50a2241`
- What is wrong: the header says "Any React component or module-scope StyleSheet that reads it directly freezes a light colour … Runtime surfaces must resolve colours through `useThemeColors()`" (`:4-8`). The scan cannot enforce that. (1) `walk` collects only files ending `.tsx` (`:26`), so a `.ts` module is never read: `confirmationTone.ts` builds `TONE_COLOR` from the generated `color` at module scope (`:16-21`) and `ConfirmationHero` and `OrderWaitingView` draw with it. That is recorded as F-MOR-03-002. (2) The pattern is the literal identifier `\bcolor\.` (`:76`), so `import { color as token }` passes. `SaudiRiyalSymbol` defaults its fill to `token.appText` (`:30`), the light ink. Dormant today because the only caller, `Price.tsx:40`, always passes a colour. (3) Raw hex inside a factory passes (F-MUI-02-007). (4) A read at module scope that is not inside `StyleSheet.create` is skipped outright, "`if (enclosing === undefined) continue;`" (`:87`), although the header names module scope as the danger. So `confirmationTone.ts` would pass even as a `.tsx`. (5) The exemption at `:88` accepts any `color.x` read after a `const colors = useThemeColors();` line, though `color.x` there is still the light object.
- Evidence: an instrumented copy of the scan, run with cwd at the pinned tree, walked 112 `.tsx` files. It classified 81 reads as factory-parameter reads, 0 as module-scope and 0 as hook-exempt, and the unmodified test passes ("Tests 2 passed"). A second copy pointed at a scratch directory holding only `confirmationTone.ts` renamed to `.tsx` reports no offender: the output file is 0 bytes, so blind spot (4) is real and independent of (1).
- How to reproduce or confirm: the rename run above, locally.
- Impact: the guard's green result gives more confidence than it earns. The concrete harm is F-MOR-03-002's: receipt status pills in dark mode are light-palette patches whose labels use the hue colours.
- Confidence: confirmed for all five blind spots by reading, and by execution for (1), (4) and the unmodified pass.
- Suggested fix: walk `.ts` as well as `.tsx`; report module-scope token reads outside the deliberate exemption; match imports from `generated/tokens` by binding name rather than by the literal `color`; drop or tighten the hook exemption.
- Live step implied: none for the test; the `confirmationTone.ts` fix needs an EAS build.

### F-MUI-05-003 `types/db.ts` unions lag the schema, two types are dead, and one doc comment sits on the wrong type

- Severity: low
- Aspect: correctness, dead code, truth of comments
- Where: `apps/mobile/src/types/db.ts:10`, `:14`, `:35-36`, `:243-247`, `:249-253`
- Effective: no (nothing in the customer app branches on the affected values today)
- Fixed since the pinned commit: no: `apps/mobile/src/types/db.ts:10`, `:35`, `:249-253` are unchanged at `50a2241`
- What is wrong: `UserRole` is `'customer' | 'admin' | 'accountant'` (`:10`), but the enum `user_role` has five values, `customer,admin,accountant,branch_staff,call_center` (added by the `…_ops_roles_enum.sql` migration, lines 32-33). A staff member signing in to the customer app gets a `role` the type says is impossible. `DbLoyaltyTransaction.type` is `'earn' | 'redeem' | 'adjustment'` (`:251`), but `loyalty_transactions_type_check` also allows `expire` and `earn_pending`. `DbLoyaltyTransaction` and `DbSyncStatus` have no consumer outside this file. The doc comment "Legal/policy document (RLS returns only active rows to customers)." (`:35`) sits above `DbPushDevice`. `DbLegalDocument` at `:48` has none. `DbCustomerOrderWithItems` omits `variant_name_en`/`_ar` from its item type (`:244-246`), though `CUSTOMER_ORDER_ITEM_COLUMNS` fetches them, so `lib/mappers.ts:273-274` re-declares its own item type to read them.
- Evidence: `select string_agg(enumlabel…)` on the clone gives `user_role|customer,admin,accountant,branch_staff,call_center`. `pg_get_constraintdef` gives `CHECK ((type = ANY (ARRAY['earn'::text, 'redeem'::text, 'adjustment'::text, 'expire'::text, 'earn_pending'::text])))`. A usage search over `apps/mobile/src` finds 0 files for `DbLoyaltyTransaction` and `DbSyncStatus` outside `db.ts`, and 5 for `DbPushDevice` (positive control). Role is mapped (`mappers.ts:238`) and never compared; `AuthProvider.tsx:5` says the app "does not gate on it".
- How to reproduce or confirm: the queries above on a clone of `sma_chain_template`.
- Impact: none at runtime today. The types cannot warn the next reader of loyalty history or of `role` about values that occur.
- Confidence: confirmed.
- Suggested fix: widen both unions from the schema, delete or use the dead types, move the comment, and reuse one customer item type in `db.ts` and `mappers.ts`.
- Live step implied: none.

### F-MUI-05-004 Four comments in the package describe something other than the code

- Severity: low
- Aspect: truth of comments
- Where: `apps/mobile/src/theme/palette.ts:236-238`; `apps/mobile/src/utils/format.ts:58-62`; `apps/mobile/src/utils/uuid.ts:3-5`; `apps/mobile/src/types/db.ts:232-234`
- Effective: yes (as documentation)
- Fixed since the pinned commit: no: all four files are unchanged at `50a2241` (`palette.ts:236-238`, `format.ts:58-62`, `uuid.ts:3-5`, `db.ts:232-234`)
- What is wrong: (1) `palette.ts:236-238` says the dark `emberText` value is "Pinned by `contrastContract.test.ts`". That file (`src/design-system/contrastContract.test.ts:30`) imports only the light `color` and cannot pin a dark value. The pin is `darkContrastContract.test.ts:79-81`. (2) `format.ts:58-62` says cart identity is "product id + sorted selected modifier ids". The function also folds in the tier and the note (`:81`, `:84`), and its own parameter comments say so. (3) `uuid.ts:3-5` says "Used only for the place_order idempotency key". The same key is also sent as `p_idempotency_key` to `begin_checkout_session` (`services/api.ts:450`). (4) `db.ts:232-234` says the fallback projection is "the same 24 scalar columns". `place_customer_order` returns 24, but `DbCustomerOrder` and the customer select carry 27; `is_comped`, `comp_discount_amount` and `notes` are absent from the RPC's object.
- Evidence: the lines quoted; `pg_get_functiondef`-derived `prosrc` of `place_customer_order` lines 148-172 list 24 keys.
- How to reproduce or confirm: read the cited lines; count keys in the RPC's `jsonb_build_object`.
- Impact: misleads a maintainer; no runtime effect (the three missing fields are optional in the type).
- Confidence: confirmed.
- Suggested fix: correct the four comments.
- Live step implied: none.

### F-MUI-05-005 The cart and receipt line labels are two copies of one rule that disagree on whitespace

- Severity: low
- Aspect: correctness, dead and duplicate code, bilingual
- Where: `apps/mobile/src/utils/format.ts:95-103` (`cartLineLabel`), `:114-122` (`orderLineLabel`)
- Effective: yes, only for a tier name with leading, trailing or only whitespace
- Fixed since the pinned commit: no: `apps/mobile/src/utils/format.ts:101` and `:120` are unchanged at `50a2241`
- What is wrong: `orderLineLabel` trims the tier (`:120`, `.trim()`), and `cartLineLabel` does not (`:101`). A catalog tier named `"Large "` reads `Wings — Large ` in the cart and `Wings — Large` on the receipt. A tier of only spaces reads `Wings —   ` in the cart and `Wings` on the receipt. `product_variants.name_en`/`name_ar` are `NOT NULL` with no non-blank CHECK on the chain, so nothing upstream prevents it.
- Evidence: label probe on the real `format.ts`: `["Wings — Large ","Wings — Large","Wings —   ","Wings"]`. The catalog shows only `product_variants_calories_check` and `product_variants_price_check` as CHECKs.
- How to reproduce or confirm: call both functions with a padded tier name.
- Impact: cosmetic: a dangling dash in the cart, checkout and remove dialogs (`CheckoutScreen.tsx:689`, `:744`, `:1250`) for a badly entered tier name.
- Confidence: confirmed for the functions; whether any live tier name is padded is unknown (no Production read).
- Suggested fix: one shared label helper that trims, used by both.
- Live step implied: EAS build.

### F-MUI-05-006 `formatRiyadhDateTime` has no test and relies on engine locale formats

- Severity: info
- Aspect: tests, money and time
- Where: `apps/mobile/src/utils/format.ts:27-35`; callers `features/orders/view/OrderCard.tsx:56`, `ReceiptBody.tsx:73`
- Effective: yes
- Fixed since the pinned commit: no: `apps/mobile/src/utils/format.ts:27-35` is unchanged at `50a2241`
- What is wrong: the receipt and order-card timestamp depends on `toLocaleDateString('en-CA')` producing `YYYY-MM-DD` and on `en-GB` with `hour12: false` producing 00-23 hours, on whatever engine the device runs. No test pins either, and an unparseable input renders `Invalid Date Invalid Date`. On Node 22 (ICU 78) the output is correct, midnight included: `2026-11-24T21:05:00Z` gives `2026-11-25 00:05`, and `hourCycle` resolves to `h23`.
- Evidence: a search for `formatRiyadhDateTime` finds the two callers and no test file. The Node run is quoted above.
- How to reproduce or confirm: run the function on Hermes on both platforms with a time just after Riyadh midnight.
- Impact: none observed; a Hermes locale difference would show a wrong-looking timestamp on receipts.
- Confidence: suspected (engine behaviour unknown).
- Suggested fix: format from `Intl.DateTimeFormat#formatToParts` and add a unit test including the midnight boundary.
- Live step implied: none.
