# MCA-01 findings: mobile cart screen, suggestion strip, cart helpers

Package files, all read in full from disk at the pinned tree (each blob
recomputed with `git hash-object` and equal to `ledger.tsv`):
`apps/mobile/src/features/cart/CartScreen.tsx` (1-127, compressed),
`SuggestionStrip.tsx` (1-123), `cartOrderBody.ts` (1-46), `cartSchema.ts`
(1-65), `quantityLimit.test.ts` (1-74), `quantityLimit.ts` (1-33),
`repriceCart.test.ts` (1-286), `repriceCart.ts` (1-119),
`suggestionScoring.test.ts` (1-495), `suggestionScoring.ts` (1-347).

Method. Lenses §5.1 on every line and §5.5. `CartScreen.tsx` was read with
`cat -n` from the original file, every line complete, rather than
pretty-printed, because the orchestrator forbids running a formatter on any
file outside `results/`. Each dependency the package leans on was followed and
read at the point used: `store/CartProvider.tsx:28-124` (hydration,
persistence, add, increment, decrement), `components/QtyStepper.tsx:1-75`,
`features/checkout/view/CheckoutLines.tsx:85-105`, `utils/format.ts:49-56,95-127`,
`features/menu/menuSections.ts:69-71,141`, `features/order/cartValidation.ts:64`,
`lib/mappers.ts:96-146`, `services/api.ts:132-145`, `i18n/strings.ts` (every key
CartScreen uses, both languages), `supabase/migrations/20261005120000_server_input_bounds.sql:105-118,440-458,565-580`,
`20261012120000_cancelled_orders_guard.sql:345,386-391`,
`20260810132000_order_modifier_contract.sql:96-113`,
`20260810143000_remove_anon_role_helper_rpcs.sql:52-61`, and the #449 commit
(`git show 30dd9af`).

Executed locally only:

- `npx vitest run` on `quantityLimit.test.ts`, `repriceCart.test.ts` and
  `suggestionScoring.test.ts`: 3 files, 80 tests, all pass.
- On a clone of `sma_chain_template` (`audit_mca_01_1`, dropped afterwards):
  `select count(*), bool_and(prosrc like '%> 50) then%'), bool_and(prosrc like '%order_items_quantity_max%') from pg_proc where proname='place_customer_order'`
  returned `1|t|t`, and the count of constraints named
  `order_items_quantity_max` on `public.order_items` returned `0`.

Trust boundary (§5.5). Every money figure in this package is client display
only: `lineAmount = it.unitPrice * it.quantity` (`CartScreen.tsx:77`),
`cart.subtotal` (`CartScreen.tsx:93`, from `cartSubtotal`), the suggestion card
price `s.product.price` (`CartScreen.tsx:39`), and `computeUnitPrice` in
`repriceCart.ts:91`. None is sent: `cartOrderItems` (`cartOrderBody.ts:20-31`)
sends product, quantity, variant, modifier ids and note only, and `place_order`
prices every line from current rows (`20260924120000_place_order_variant_availability.sql:366-395`).
The quantity cap mirrors the server guard in `place_customer_order` (see
F-MCA-01-001). The scoring module computes no money.

No critical or high findings.

### F-MCA-01-001 The quantity cap's comment names a CHECK constraint that does not exist, and its drift test reads a superseded definition

- Severity: low
- Aspect: truth of comments, tests
- Where: `apps/mobile/src/features/cart/quantityLimit.ts:4-8`; `apps/mobile/src/features/cart/quantityLimit.test.ts:10-26`; `supabase/migrations/20261012120000_cancelled_orders_guard.sql:345,386-391` (`public.place_customer_order`)
- Effective: yes (the comment and test ship; the effective server guard is the 20261012120000 body)
- What is wrong: `quantityLimit.ts:4-5` says "The database refuses more: `order_items_quantity_max`, a CHECK of `quantity <= 50`". The migration it cites says the opposite: "Enforced in place_customer_order ... NOT as a CHECK on order_items" (`20261005120000_server_input_bounds.sql:108-110`), and its own verification refuses to land if such a CHECK exists (`:570-580`). Separately, the drift test (`quantityLimit.test.ts:15`) reads only `20261005120000_server_input_bounds.sql`, while `place_customer_order` was redefined afterwards by `20261012120000_cancelled_orders_guard.sql:345`. If a later migration changed the number in the running definition, the test would still pass against the superseded file.
- Evidence: `quantityLimit.ts:5` `` * The database refuses more: `order_items_quantity_max`, a CHECK of ``; migration `:109-110` "NOT as a CHECK on order_items: a constraint there would also bind insert_order_from_snapshot". Local clone: zero constraints named `order_items_quantity_max` on `public.order_items`; one `place_customer_order` whose body contains `> 50) then` and the constraint name. `grep -rln place_customer_order supabase/migrations | sort | tail -1` gives `20261012120000_cancelled_orders_guard.sql`.
- How to reproduce or confirm: in a scratch copy, change `> 50` to `> 60` in `20261012120000_cancelled_orders_guard.sql:386` only, and run `npx vitest run apps/mobile/src/features/cart/quantityLimit.test.ts`: it still passes.
- Impact: today both files say 50, so no customer is affected. A reader trusting the comment would look for a table constraint and misunderstand why the frozen snapshot path is unbounded; and the parity test can no longer catch the drift it exists to catch.
- Confidence: confirmed for the comment (local catalog); likely for the test gap (by reading; the mutation above was not run, to keep the tree clean).
- Suggested fix: correct the comment to name the wrapper guard; make the test read the latest migration that defines `place_customer_order` (or assert against a built database).
- Live step implied: none (source only; the mobile comment reaches devices only with an EAS build, which is not needed for a comment).

### F-MCA-01-002 The cart's quantity stepper is not wired like checkout's: per-line buttons carry no item name, and the "remove on minus" branch is unreachable

- Severity: low
- Aspect: accessibility, dead code, truth of comments
- Where: `apps/mobile/src/features/cart/CartScreen.tsx:117` (`CartLine`), `:82-85` (`onDec`); `apps/mobile/src/components/QtyStepper.tsx:23,29,31,36-38`
- Effective: yes
- What is wrong: `CartLine` renders `<QtyStepper value={item.quantity} onIncrement={onInc} onDecrement={onDec} small />` with no `itemLabel` and no `min`. With no `itemLabel`, QtyStepper gives the group no role, label or value and its buttons read only "Decrease quantity" / "Increase quantity" (`withItem` returns the bare string, `QtyStepper.tsx:31`), so a screen-reader user hears identical controls on every line with no item name. With the default `min = 1`, `decDisabled = busy || value <= min` (`QtyStepper.tsx:29`) disables minus at quantity 1, so `onDec`'s `if (it.quantity === 1) noteRemoved(it.product.id);` (`CartScreen.tsx:85`) and its three-line justification (`:82-84`) can never run. Checkout wires the same stepper with `min={0}` and `itemLabel={name}` (`CheckoutLines.tsx:97-100`).
- Evidence: the three `<QtyStepper` call sites (`grep -rn "<QtyStepper" apps/mobile/src`): CartScreen passes neither prop; CheckoutLines passes both; ProductDetailScreen passes neither (a single control on its page, so naming matters less there).
- How to reproduce or confirm: in a dev build with VoiceOver or TalkBack, put two items in the cart and swipe through the steppers: both announce "Decrease quantity" with no item. Visually, minus is greyed at quantity 1.
- Impact: screen-reader customers cannot tell which line a stepper changes (they can still use Remove, which is also unnamed per line: `accessibilityLabel={removeLabel}`). The dead branch is harmless but misleads a maintainer about how lines leave the cart.
- Confidence: confirmed by reading both components; the announcement itself not run on a device.
- Suggested fix: pass `itemLabel={name}` to the cart stepper and name the Remove button per item; either pass `min={0}` (as checkout does) or delete the unreachable branch and comment.
- Live step implied: EAS build for the customer app (the web export ships on merge).

### F-MCA-01-003 The cart line's edit button label replaces its children, so the line price, options, note and the "no longer on the menu" warning are never announced

- Severity: low
- Aspect: accessibility, bilingual
- Where: `apps/mobile/src/features/cart/CartScreen.tsx:110-115` (`CartLine`)
- Effective: yes
- What is wrong: the whole left area of a cart line is one `Pressable` with `accessibilityLabel={`${editLabel}: ${name}`}`. A Pressable is a single accessible element, so its label replaces its children for VoiceOver and TalkBack: the `Price` of the line, the modifier summary, the note and the red `unavailableLabel` ("No longer on the menu. Remove it to continue.") are not read. The same file states this rule for the suggestion card: "The card is one accessibility element, so this label REPLACES the Price and kcal children" (`CartScreen.tsx:40-42`), and folds the price into that label; the cart line does not. `accessibilityHint={editLabel}` repeats the label instead of adding information.
- Evidence: `CartScreen.tsx:110` `<Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={`${editLabel}: ${name}`} accessibilityHint={editLabel}`; children at `:112-115` include `<Price amount={lineAmount} ...>` and `{unavailableLabel ? <Text ...>{unavailableLabel}</Text> : null}`.
- How to reproduce or confirm: deactivate a product locally so `repriceCart` flags its line, open the cart with a screen reader and focus the line: only "Edit item: <name>, button" is announced.
- Impact: a blind customer is not told a line's price or that a line cannot be ordered until checkout refuses it by name. No money risk (server prices and refuses).
- Confidence: likely (standard React Native accessibility behaviour, and the file's own comment asserts it); not run on a device.
- Suggested fix: build the line's label from name, options, spoken price and the unavailable notice, as the suggestion card does, and give the hint a distinct "opens item options" text.
- Live step implied: EAS build for the customer app.

### F-MCA-01-004 A line flagged for a missing size or option is told it is "no longer on the menu" and to remove it, though the product is still sold and Edit would fix it

- Severity: low
- Aspect: correctness of copy, bilingual
- Where: `apps/mobile/src/features/cart/CartScreen.tsx:79`; `apps/mobile/src/i18n/strings.ts:76,481` (`cartLineUnavailable`); `apps/mobile/src/features/cart/repriceCart.ts:61,66,73,80`
- Effective: yes
- What is wrong: `repriceCart` flags three different issues, `'product' | 'tier' | 'option'` (`types/models.ts:252`), and the cart shows one string for all of them: `unavailableLabel={it.unavailable ? t('cartLineUnavailable') : null}`. The string says "No longer on the menu. Remove it to continue." / «لم يعد ضمن القائمة. احذفه للمتابعة.». For `tier` (a size withdrawn, or tiers added to a product after the line was saved) and `option` (an add-on withdrawn), the product is still on the menu, and tapping the line's edit area (`onEdit`, `:80`) to choose a current size or option would make it orderable again.
- Evidence: the three issue kinds at `repriceCart.ts:56,61,66,73,80`; the single key at `CartScreen.tsx:79`; English at `strings.ts:76`, Arabic at `:481`.
- How to reproduce or confirm: `repriceCart.test.ts:153-170` already produce `'tier'` and `'option'` flags; render those lines in the cart and read the caption.
- Impact: the customer is told to delete a dish they can still order, and may abandon it. Workaround: tap the line and re-choose.
- Confidence: confirmed by reading.
- Suggested fix: one message per issue kind, with "choose another size/option" for `tier` and `option`; the new Arabic needs a native read.
- Live step implied: EAS build for the customer app.

### F-MCA-01-005 The cart screen's navigation presses are not latched, though #449 says the latch was added there

- Severity: low
- Aspect: navigation, double-submit, truth of claims
- Where: `apps/mobile/src/features/cart/CartScreen.tsx:30` (`goToCheckout`), `:66` (configure suggestion), `:80` (`onEdit`), `:69` and `:95` (`router.dismissTo`)
- Effective: yes
- What is wrong: the merge commit for #449 (`30dd9af`) says "Navigation latch. New lib/navigationLatch.ts and useNavigationLatch.ts, used in HomeMenuScreen, CartScreen, LoginScreen and SignInPrompt. A double press navigates once." The commit's own diff of `CartScreen.tsx` adds only `unavailableLabel`, and the file at the pinned commit has no `useNavigationLatch`: every press calls `router.push` directly. `grep -rn useNavigationLatch apps/mobile/src` finds exactly LoginScreen, SignInPrompt and HomeMenuScreen (known positives) and not CartScreen. `docs/RELEASE_CHECKLIST.md:334-337` lists the device check as "the cart bar" (the menu's bar), not the cart screen's buttons, so the gap is not tested either.
- Evidence: `CartScreen.tsx:30` `const goToCheckout = () => router.push(status === 'signed_in' ? '/checkout' : loginHref('/checkout'));`; `git show 30dd9af -- apps/mobile/src/features/cart/CartScreen.tsx` shows no latch import.
- How to reproduce or confirm: on the web build, double-click "Go to Checkout" (or a cart line): expect two stacked screens and a Back that lands on the first copy.
- Impact: a doubled checkout screen. Order creation itself is protected by the cart's shared idempotency key (`cartOrderBody.ts:35-43`), so no duplicate order is expected; the effect is a confusing stack. A stale record overstates where the latch applies.
- Confidence: likely. That `router.push` stacks on a double press is expo-router's documented behaviour and the reason the latch exists; not run here.
- Suggested fix: use `useNavigationLatch` for the cart's pushes and add them to the release check.
- Live step implied: EAS build for the customer app.

### F-MCA-01-006 Re-pricing does not detect a line whose options no longer satisfy its groups, so a newly required option surfaces only as a refusal at checkout

- Severity: low
- Aspect: correctness, failure
- Where: `apps/mobile/src/features/cart/repriceCart.ts:69-84` (`repriceLine`); `apps/mobile/src/features/order/cartValidation.ts:64`; server `supabase/migrations/20260810132000_order_modifier_contract.sql:96-113`
- Effective: yes
- What is wrong: `repriceLine` flags a line only when its product, tier or a selected option is missing. It iterates the line's own `selectedModifiers` keys, so a modifier group newly linked to the product, or a group whose `minSelection`/`isRequired` was raised, is never examined, and the line stays unflagged. `validateCartForBranch` also does not check group cardinality (`cartValidation.ts:64` checks `unavailable`, `isActive` and branch availability). The server enforces it in the deferred contract trigger: `raise exception 'Required modifier selection is missing or below minimum'` (`:107-108`) and `'Too many modifiers selected from one group'` (`:112-113`).
- Evidence: the loop at `repriceCart.ts:70` is `for (const [groupId, mods] of Object.entries(line.selectedModifiers))`; nothing reads `product.modifierGroupIds` groups that the line lacks, or `group.minSelection`/`maxSelection`.
- How to reproduce or confirm: in `repriceCart.test.ts` style, save a line with no options, then reprice against the same product with a linked group `{ isRequired: true, minSelection: 1 }`: `unavailable` stays undefined.
- Impact: the customer reaches checkout and the order is refused with a server message (whether it is mapped to their language is in the checkout packages). Workaround: edit the line. No money risk.
- Confidence: confirmed by reading; the reproduction was not added to the tree.
- Suggested fix: in `repriceLine`, check every resolved group of the product against the line's selection count and flag `'option'` when the floor or ceiling is not met.
- Live step implied: EAS build for the customer app.

### F-MCA-01-007 Two eligibility tests are byte-identical, so the "orderability, not availability" claim is not tested by this suite

- Severity: info
- Aspect: tests
- Where: `apps/mobile/src/features/cart/suggestionScoring.test.ts:101-107` and `:109-120`
- Effective: yes
- What is wrong: "a product unavailable at the selected branch is never suggested" and "asks ORDERABILITY, not the product row" run the same input (`isOrderable: (id) => id !== 'a'`) and assert the same output. `eligibleCandidates` takes the predicate as a parameter, so which catalog function is passed (orderable or available) is decided by the caller, `useCartSuggestions.ts` (package MCA-02), and cannot be tested here. The second test's name claims a property its body cannot fail on.
- Evidence: both bodies call `eligibleCandidates({ ...base, products: [product({ id: 'a' }), product({ id: 'b' })], branchId: 'b1', isOrderable: (id) => id !== 'a' })` and expect `['b']`.
- How to reproduce or confirm: swap `isOrderable` for `isAvailable` in the caller; neither test fails.
- Impact: none today; a regression in the caller would not be caught by this file.
- Confidence: confirmed by reading.
- Suggested fix: delete the duplicate and pin the caller's choice in a wiring test where the hook is audited.
- Live step implied: none.

### F-MCA-01-008 The checkout bar's item count uses a two-form plural, which reads wrongly in Arabic

- Severity: info
- Aspect: bilingual
- Where: `apps/mobile/src/features/cart/CartScreen.tsx:94`; `apps/mobile/src/i18n/strings.ts:164-165,558-559`
- Effective: yes
- What is wrong: `{cart.count} {cart.count === 1 ? t('item') : t('items')}` gives "2 عناصر" and "11 عناصر". Arabic uses a dual for 2 (عنصران) and the singular accusative for 11 and above (عنصرًا), so only counts 1 and 3 to 10 read naturally.
- Evidence: `strings.ts:558` `item: 'عنصر'`, `:559` `items: 'عناصر'`; the selector at `CartScreen.tsx:94`.
- How to reproduce or confirm: put two items in the cart in Arabic and read the checkout bar.
- Impact: cosmetic; needs a native read.
- Confidence: likely (grammar rule); a native read settles it.
- Suggested fix: use plural categories (`Intl.PluralRules('ar')`) for the count string.
- Live step implied: EAS build for the customer app.

### F-MCA-01-009 CartScreen.tsx is machine-compressed source

- Severity: info
- Aspect: quality
- Where: `apps/mobile/src/features/cart/CartScreen.tsx:69,94,95,110,111,112,117,122,123,125,126`
- Effective: yes
- What is wrong: eleven lines are over 200 characters, the longest 416 (`:117`), with several statements per line (`:26` holds five declarations). §2.1 requires the compression to be recorded. It makes review and diffs of the cart's money display harder: for example, the stepper and Remove wiring of F-MCA-01-002 sit inside one 416-character line.
- Evidence: `awk '{ if (length($0)>200) print NR": "length($0)}'` on the file lists lines 69, 94, 95, 110, 111, 112, 117, 122, 123, 125, 126.
- How to reproduce or confirm: the command above.
- Impact: maintainability only.
- Confidence: confirmed.
- Suggested fix: format the file with the repository's formatter in its own change.
- Live step implied: none.

## Could not verify

- On-device screen-reader behaviour (F-MCA-01-002, -003) and double-press stacking (F-MCA-01-005): no device or simulator was run.
- How checkout presents the server's modifier-contract refusal (F-MCA-01-006): belongs to the checkout packages.
- That `products.price` equals the cheapest active tier for every tiered product (the one-tap suggestion price for a single-tier product relies on it): a data property, not checkable from source; only a Production read would settle it, which this package does not make.
