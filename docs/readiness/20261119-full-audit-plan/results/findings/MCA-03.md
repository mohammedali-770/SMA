# MCA-03 findings: menu category focus, menu sections, product detail

Package files, all read in full from disk at the pinned tree, each blob
recomputed with `git hash-object` and equal to `ledger.tsv`:
`apps/mobile/src/features/menu/categoryFocus.test.ts` (1-196),
`categoryFocus.ts` (1-107), `menuSections.test.ts` (1-250),
`menuSections.ts` (1-147),
`apps/mobile/src/features/product/ProductDetailScreen.tsx` (1-255).

Method. Lenses §5.1 on every line and §5.5. Callers and counterparts read at
the cited lines: `features/menu/HomeMenuScreen.tsx:40-60`, `:108-245` (the
only user of the reducer and of `buildMenuSections`), `app/product/[id].tsx`
(route, not behind AuthGate), `store/CartProvider.tsx:60-120`
(`addItem`, `updateItem`, the reprice effect), `features/cart/repriceCart.ts:1-130`,
`features/cart/cartSchema.ts:26-32` (`cheapestVariant`),
`features/cart/CartScreen.tsx:60-100` (the Edit entry point),
`features/cart/quantityLimit.ts`, `lib/orderability.ts:1-92`,
`lib/useNavigationLatch.ts`, `lib/navigationLatch.test.ts:73-110`,
`lib/mappers.ts:95-145`, `store/CatalogProvider.tsx:96-115`, `:300-338`,
`utils/format.ts:49-80`, `features/order/orderNote.ts:1-60`,
`i18n/strings.ts` (all 13 `t()` keys the screen uses exist in both `en` and
`ar`), `services/api.ts:430-450`, and on the local chain the live definitions
of `compute_order_snapshot` (tier resolution, modifier check) and
`order_item_note_is_acceptable`.

Executed locally only:

- `vitest run --root apps/mobile src/features/menu/categoryFocus.test.ts src/features/menu/menuSections.test.ts`:
  2 files, 44 tests, all pass.
- Six mutants, built on copies in the session scratchpad (outside the
  repository): rescroll null guard removed (killed), drag resetting the chip
  (killed), name tie-break removed (killed), `hasPriceRange` always true
  (killed), `.slice()` removed (survived), `categories` sorted in place
  (survived). See F-MCA-03-006.
- Read-only catalog queries on `sma_chain_template` (no clone needed, nothing
  written): column nullability of `products`, `categories`,
  `product_variants`, `modifier_groups`; `pg_policies` on `products`;
  `prosrc` of `compute_order_snapshot`.
- JSON surrogate behaviour on the local server's `postgres` database with
  literal SELECTs only (F-MCA-03-001).
- `git status` confirmed nothing outside `results/` changed.

Trust boundary (§5.5). Client-side calculations in this package, all display
only:

- the footer total, `ProductDetailScreen.tsx:119`
  `Number((computeUnitPrice(product, selected, activeTier) * qty).toFixed(2))`;
- the header price `activeTier?.price ?? product.price` (`:136`) and each
  tier's and option's price (`:185`, `:211`);
- the "from" price flag, `menuSections.ts:78-87`;
- the preselected cheapest tier, `:74-75`, `:115-116`.

The order body carries ids, quantity and note only (`CartProvider.tsx:21`
type of `toOrderItems`), and the server reprices from rows:
`compute_order_snapshot` sets `v_unit_price := coalesce(v_variant.price,
v_product.price)` and refuses an inactive tier ("The selected option is no
longer available for a product in your cart") or an unlinked modifier ("An
invalid modifier was supplied for a product"). Availability shown here
(`isAvailable`, `isModifierAvailable`, `isVariantAvailable`, absent row means
on sale) is re-checked by the server's branch availability blocks.

Bilingual. Hardcoded `pick()` pairs at `:150`, `:223`, `:226`, `:235` all have
both languages. `:150` "Choose your option" is rendered as «اختر الحجم أو
النوع» ("choose the size or type"), which is narrower than the English; a
native read should confirm it suits flavour tiers such as Cola/Pepsi.

No critical or high finding.

### F-MCA-03-001 Truncating the item note can split an emoji and make the order request fail

- Severity: low
- Aspect: inputs, failure
- Where: `apps/mobile/src/features/product/ProductDetailScreen.tsx:225`;
  server side `begin_checkout_session` / `place_order` / `preview_loyalty_points`
  parameter `p_items jsonb`
- Effective: yes
- What is wrong: the note field caps input with
  `v.slice(0, ITEM_NOTE_MAX_LENGTH)`, which cuts at a UTF-16 code unit. When
  an emoji (two code units) straddles position 140, the kept string ends in a
  lone high surrogate. `JSON.stringify` encodes it as `\ud83d`, and Postgres
  refuses to convert that to `jsonb`, so the whole order call fails before the
  function body runs. The screen gives no counter, so the truncation is also
  silent.
- Evidence: `:225`
  `onChangeText={(v) => setNote(v.slice(0, ITEM_NOTE_MAX_LENGTH))}`;
  `orderNote.ts:41` `export const ITEM_NOTE_MAX_LENGTH = 140;`.
  `node -e` on `"a".repeat(139)+"😀"` sliced to 140 gives length 140 and JSON
  ending `aaaa\ud83d"}`. On local Postgres 16:
  `select * from json_to_record('{"p_items":[{"product_id":"x","note":"ab\ud83d"}]}'::json) as x(p_items jsonb);`
  returns `ERROR: invalid input syntax for type json` /
  `DETAIL: Unicode low surrogate must follow a high surrogate.`; the same
  statement with the full pair `😀` succeeds. The repository
  already handles this case elsewhere: `lib/chunkedSecureStorage.ts:81`
  "Split on CODE POINT boundaries, never inside a surrogate pair."
- How to reproduce or confirm: type 139 characters and then an emoji in the
  note, add to cart, check out; or run the two SELECTs above.
- Impact: a customer who fills the note to the limit with an emoji at the
  boundary cannot place the order and sees a generic error; editing the note
  fixes it. Uncommon.
- Confidence: likely. The client and Postgres halves are confirmed; that
  PostgREST forwards the raw body to `json_to_record` rather than repairing
  the escape first was not executed here (no local PostgREST).
- Suggested fix: truncate on code-point boundaries (or drop a trailing lone
  surrogate), and consider showing the remaining-count as Checkout does.
- Live step implied: next EAS build.

### F-MCA-03-002 Editing a flagged cart line keeps the withdrawn size or option, clears the flag, and moves the refusal to checkout

- Severity: medium
- Aspect: correctness, failure, state
- Where: `apps/mobile/src/features/product/ProductDetailScreen.tsx:50-57`,
  `:74-75`, `:115-116`, `:121-124`; `store/CartProvider.tsx:97-108`,
  `:65-71`
- Effective: yes
- What is wrong: when the menu withdraws a cart line's tier or option,
  `repriceCart` flags the line (`repriceCart.ts:58-66`, `:73-80`) and the cart
  still offers Edit (`CartScreen.tsx:79-80`). The product screen then seeds
  its state from the stale line without checking it against the current
  product. The tier state is `editingLine?.variant`, and `tierAvailable` of an
  id the catalog no longer has returns true (`CatalogProvider.tsx:318`
  `variantAvailability[variantId]?.[branchId] ?? true`), so the stale tier
  stays `activeTier`: no tier in the picker is shown selected, the header and
  footer show the old price, and with a single remaining tier there is no
  picker at all (`:103`), so the customer cannot replace it here. Initial
  `selected` is filtered only by branch availability (`:54`), so an option
  removed from its group stays selected, invisible (only current
  `g.modifiers` render) and counted toward the group's minimum (`:94`).
  Saving calls `updateItem`, which rebuilds the line without its
  `unavailable` flag (`CartProvider.tsx:108`), and the reprice effect does
  not re-run on that write (its dependencies are `hydrationDone, products,
modifierGroupsById`, `:71`). The cart therefore shows the line as fine until
  the next catalog refresh, and checkout is refused by the server.
- Evidence: `:74-75`
  `useState<ProductVariant | null>(() => editingLine?.variant ?? cheapestVariant(product?.variants ?? []))`;
  `:115-116` `(variant && tierAvailable(variant.id) ? variant : null) ?? cheapestVariant(openTiers) ?? cheapestVariant(tiers)`;
  server, `compute_order_snapshot` on the local chain:
  `where id = (v_item ->> 'variant_id')::uuid and product_id = v_product.id and is_active; if not found then raise exception 'The selected option is no longer available for a product in your cart'`.
  A flagged `product` line takes the same Edit path and lands on the generic
  `t('somethingWentWrong')` screen (`:83`), because RLS withholds inactive
  products (`products_select_active_public` qual `is_active`).
- How to reproduce or confirm: on a local stack, add a two-tier product, then
  deactivate the chosen tier; open the cart (line flagged), tap Edit, tap Save
  without touching the picker; the flag disappears and checkout fails.
  Not executed: the screen needs a native or web runtime.
- Impact: a customer trying to repair a flagged line by editing it is told it
  is fixed, and meets a refusal at the payment step instead. Workaround:
  remove the line and add the item again. No wrong charge (the server
  refuses).
- Confidence: likely, from a full code trace through the cited lines; not
  run on a device. No test covers the edit path of a flagged line.
- Suggested fix: when editing, resolve the line's tier and options against
  the current product (drop ids the product no longer offers) before seeding
  state, and keep the line flagged until a valid choice is made.
- Live step implied: next EAS build.

### F-MCA-03-003 The Add button is not latched: a double tap adds the item twice and pops two screens

- Severity: low
- Aspect: navigation, double-submit
- Where: `apps/mobile/src/features/product/ProductDetailScreen.tsx:121-126`,
  `:234`
- Effective: yes
- What is wrong: `save` calls `cart.addItem` and then `router.back()` with no
  guard. A second press before the screen unmounts runs both again.
  `addItem` merges an identical line, so the quantity doubles silently
  (`CartProvider.tsx:91-92`, `mergeQuantities(it.quantity, quantity)`), and
  the second `router.back()` pops the screen underneath (the cart, when the
  page was opened from it). Edit is idempotent on a second press because the
  old id is gone (`CartProvider.tsx:103`).
- Evidence: `:234` `<Pressable onPress={save} ...>`; the double-press wiring
  test lists latched offenders and does not include this screen
  (`lib/navigationLatch.test.ts:73-110`).
- How to reproduce or confirm: double-tap "Add to Cart" quickly on a device;
  the cart shows quantity 2.
- Impact: a customer may order twice the food if they do not notice the
  cart quantity. Visible before checkout.
- Confidence: likely; a Pressable delivers two quick presses before an
  unmount, as the latch's own history records for other screens. Not run on a
  device here.
- Suggested fix: guard the save with a one-shot latch, as the menu screen
  does for navigation.
- Live step implied: next EAS build.

### F-MCA-03-004 The `rescroll` comment says it does nothing without a hold; the code and its test arm one

- Severity: low
- Aspect: truth of comments
- Where: `apps/mobile/src/features/menu/categoryFocus.ts:49-51`, code
  `:91-94`
- Effective: no (comment only)
- What is wrong: the comment says "Only meaningful while a tap is being
  honoured: with no hold in place there is no destination to protect, and
  arming one would mute the spy for nothing." The code returns
  `{ ...state, awaitingSettle: true }` exactly when no hold is in place and a
  chip is set, and `categoryFocus.test.ts:157` ("re-arms even when the hold
  had already lapsed — the whole point") asserts that. The test at `:145-151`
  records that an earlier version had the semantics wrong; the source comment
  was not updated.
- Evidence: lines quoted above.
- How to reproduce or confirm: read `:49-51` against `:92-94`.
- Impact: a maintainer following the comment would "fix" the reducer back
  into the build-26 first-tap bug.
- Confidence: confirmed.
- Suggested fix: reword the comment to "ignored only when nothing is
  selected".
- Live step implied: none.

### F-MCA-03-005 Arabic search matches only exact spelling, and the Arabic description is not searched

- Severity: low
- Aspect: inputs, bilingual
- Where: `apps/mobile/src/features/menu/menuSections.ts:90-94`, `:112`,
  `:118`
- Effective: yes
- What is wrong: the index is `` `${p.nameEn}\n${p.nameAr}\n${p.descriptionEn}`.toLowerCase() ``
  and the query is `query.trim().toLowerCase()`. Lower-casing does nothing to
  Arabic, and nothing folds hamza forms (أ إ آ ا), ى/ي, ة/ه, tatweel or
  diacritics, so a customer typing «برغر» or «احمر» does not find «برجر» or
  «أحمر». `descriptionAr` is not indexed although `descriptionEn` is, so an
  Arabic-language customer has a narrower search than an English one. The
  file header says this keeps "the same fields the screen always matched",
  so it is deliberate parity with old behaviour rather than a design for
  Arabic.
- Evidence: lines quoted; the only Arabic test (`menuSections.test.ts:82-86`)
  searches an exact substring. A scratch vitest file (outside the repository,
  deleted afterwards) against a copy of `menuSections.ts`, product
  `nameAr: 'أحمر'`, `descriptionAr: 'حار'`: query `'أحمر'` gives 1 section,
  `'احمر'` gives 0, `'حار'` gives 0 (3 assertions, all pass).
- How to reproduce or confirm: `buildMenuSections` with `nameAr: 'أحمر'` and
  query `'احمر'` returns no sections.
- Impact: Arabic-speaking customers miss items in search; they can still
  scroll the menu.
- Confidence: confirmed by the scratch run above.
- Suggested fix: normalise both index and query with a small Arabic folding
  step and index `descriptionAr`.
- Live step implied: next EAS build.

### F-MCA-03-006 The "does not mutate the caller's array" test cannot fail on the code it describes

- Severity: low
- Aspect: tests, dead code
- Where: `apps/mobile/src/features/menu/menuSections.test.ts:220-230`;
  `apps/mobile/src/features/menu/menuSections.ts:120`, `:137`
- Effective: yes
- What is wrong: the `.slice()` at `:137` is applied to the result of
  `visible.filter(...)`, which is already a new array, so it is dead and
  removing it changes nothing. The test only checks `products`, which no line
  could sort in place. The copy that does matter, `[...categories]` at
  `:120`, is not covered: sorting the caller's `categories` in place (which is
  CatalogProvider state) passes every test.
- Evidence: mutants on scratch copies: `.slice()` removed, 44/44 pass;
  `return [...categories]` changed to `return categories`, 44/44 pass. The
  other four mutants listed in the method section were killed.
- How to reproduce or confirm: apply either edit to a scratch copy and run
  the suite.
- Impact: a future refactor could reorder the app's category state on every
  keystroke with no test failing.
- Confidence: confirmed.
- Suggested fix: assert the caller's `categories` order is unchanged; drop
  the redundant `.slice()`.
- Live step implied: none.

### F-MCA-03-007 Live-menu counts quoted in comments disagree with one another

- Severity: info
- Aspect: truth of comments
- Where: `apps/mobile/src/features/menu/menuSections.ts:22-23`;
  `apps/mobile/src/features/product/ProductDetailScreen.tsx:68-70`
- Effective: no (comment only)
- What is wrong: `menuSections.ts:22-23` says "30 of 59 active products carry
  more than one tier, one carries eleven"; `ProductDetailScreen.tsx:68` says
  "on the live menu 14 of 27 multi-tier products". The two totals of
  multi-tier products (30 and 27) differ, neither is dated, and the server
  comment in `compute_order_snapshot` speaks of "all 55 active ones". They
  were presumably measured at different times.
- Evidence: lines quoted.
- How to reproduce or confirm: a catalog-and-aggregate read of Production
  (§7.2), not performed here.
- Impact: none on behaviour; a reader cannot tell which figure is current.
- Confidence: confirmed that they disagree; which, if any, is current is
  unknown (no live read in this package).
- Suggested fix: date such figures or drop them.
- Live step implied: none.

### F-MCA-03-008 Closed size and option rows set an accessibility label on a View that is not marked accessible

- Severity: info
- Aspect: accessibility
- Where: `apps/mobile/src/features/product/ProductDetailScreen.tsx:162-170`,
  `:203-207`
- Effective: unknown
- What is wrong: the closed rows are plain `View`s carrying
  `accessibilityLabel` ("Large — Unavailable") but no `accessible` prop. On
  iOS a View is an accessibility element only when `accessible` is true, so
  VoiceOver most likely reads the child texts separately and never the
  composed label. The children still say the name and "Unavailable", so the
  information is not lost.
- Evidence: lines quoted; the open rows (`:174-180`) are Pressables, which
  are accessible by default.
- How to reproduce or confirm: VoiceOver on a device, focus a closed size.
- Impact: small; announcement differs from the design intent stated in the
  comment at `:155-159`.
- Confidence: suspected; needs a device check.
- Suggested fix: add `accessible` to those Views.
- Live step implied: next EAS build.

### F-MCA-03-009 The product screen says `place_order` refuses a tiered product sent without a tier; it now falls back to the cheapest

- Severity: info
- Aspect: truth of comments
- Where: `apps/mobile/src/features/product/ProductDetailScreen.tsx:62-64`
- Effective: no (comment only)
- What is wrong: the comment reads "place_order REFUSES a tiered product sent
  without a tier, so an empty default would build a line that fails at
  checkout." On the local chain both `place_order` and
  `compute_order_snapshot` take the else branch "The cart named no tier. Fall
  back to the CHEAPEST active one." and only raise when a named tier is
  missing or inactive. The preselection is still right (it shows the price
  that will be charged), but the stated reason is out of date.
- Evidence: `prosrc` of both functions on `sma_chain_template`, the
  fallback block quoted above; `CartProvider.tsx:82-86` carries the same
  outdated reason.
- How to reproduce or confirm: `select prosrc from pg_proc where proname = 'place_order'`
  on the local chain and read the tier block.
- Impact: none on behaviour.
- Confidence: confirmed against the migration chain; the live bodies were
  not read (no live access in this package).
- Suggested fix: reword to "the server would pick the cheapest tier; showing
  it here keeps the screen and the charge in agreement".
- Live step implied: none.
