# MUI-03 findings: mobile design system and dev fixtures

Package files, all read in full from disk at the pinned tree, each blob
recomputed with `git hash-object` and equal to `ledger.tsv` (23 of 23):
`design-system/fonts.ts` 1-61, `index.ts` 1-32, the four generated mirrors
(`buttonState.ts` 1-84, `fieldState.ts` 1-125, `money.ts` 1-133, `tokens.ts`
1-237), `ui/Button.tsx` 1-109, `Card.tsx` 1-42, `Chip.tsx` 1-82,
`ContentColumn.tsx` 1-48, `Field.tsx` 1-130, `Notice.tsx` 1-71,
`ProductCard.tsx` 1-107, `Text.tsx` 1-78, `a11yState.ts` 1-38,
`a11yState.test.ts` 1-110, `productCardA11y.ts` 1-22,
`productCardA11y.test.ts` 1-56, `statusInkWiring.test.ts` 1-85, and under
`apps/mobile/src/dev/`: `FixtureProvider.tsx` 1-259, `OrderFixtures.tsx` 1-84,
`fixtureData.ts` 1-257, `fixtureGate.test.ts` 1-80.

Method. Lenses §5.1 on every line and §5.5. Calls out of the package were
followed to their targets and read there: `scripts/sync-design-system.mjs`
1-80 (the generator), `design-system/money.ts` (canonical source, bidi lines),
`src/design-system/ui/Field.tsx:81-82` and `src/design-system/money.test.ts:108-118`
(the web mirror and its test), `apps/mobile/src/app/dev-fixture.tsx` 1-140
(the only mount site of the fixture provider), `features/checkout/CheckoutScreen.tsx:43`,
`:311-337`, `:415-425`, `:525-545`, `:855-895`,
`features/checkout/pendingSession.ts:196-240`, `services/api.ts:330-353`,
`:441-449`, `:498-499`, `dev/fixtureSafety.test.ts:1-60`, `apps/mobile/eas.json:1-20`,
`scripts/test-phone-allowlist.json` (its comments and the one entry this package
uses) and `scripts/check-test-phone-numbers.mjs:1-40`.

Executed locally only:

- `node scripts/sync-design-system.mjs --check` printed
  `design-system: 4 module(s) in sync across 2 app(s).`, exit 0. Independently,
  each mirror was rebuilt from banner plus canonical source in the scratchpad
  and diffed against the mobile copy: all four identical. So the four
  `generated/*` files are recorded "regenerated and diffed: identical"; they
  were also read in full.
- `npx vitest run apps/mobile/src/design-system/ui apps/mobile/src/dev`:
  5 files, 51 tests, all pass.
- `apps/mobile/node_modules/.bin/tsc --noEmit -p apps/mobile/tsconfig.json --noUnusedLocals`,
  filtered to this package: nine unused-import errors (F-MUI-03-008).

Nothing in this package touches the database, so no local clone was made.

Positive controls for negative searches. The barrel-import search
(`from '[./]*design-system'`) matched a synthetic positive line before it was
trusted to find nothing in `apps/mobile/src`; the `Field.tsx` search for
`accessibility.(required|invalid)` matched the web mirror's
`src/design-system/ui/Field.tsx:81-82` before its empty result on the mobile
file was trusted.

Trust boundary (§5.5). The only money this package shows is `product.price`
(`ProductCard.tsx:56`), a Notice `amount` passed in by callers
(`Notice.tsx:24`) and the fixture constants. All are display only;
`generated/money.ts:12-13` says so and contains no arithmetic beyond formatting.
Units are riyals with two decimals (`money.ts:34`, `:63-70`). The order total is
re-priced on the server by `order-intake` and `place_order`, which are other
packages.

### F-MUI-03-001 The fixture provider's "nothing can write anywhere" guarantee does not hold for the checkout scenes it is mounted under

- Severity: low
- Aspect: correctness, truth of comments, tests, development routes
- Where: `apps/mobile/src/dev/FixtureProvider.tsx:10-14`, `:199-200`; mount site `apps/mobile/src/app/dev-fixture.tsx:134-139`; `features/checkout/CheckoutScreen.tsx:43`, `:315-325`, `:420-424`, `:533-536`, `:860-892`; `features/checkout/pendingSession.ts:222-225`; `services/api.ts:345-346`, `:498-499`
- Effective: yes in development builds only. `FixtureProvider` renders nothing of its own outside `__DEV__` (`:109`), and the route redirects unless `__DEV__` (`dev-fixture.tsx:97-104`).
- What is wrong: the docblock states as "hard guarantees, by construction" that "every mutator is a no-op — nothing can create an order, start a payment session, or write anywhere" (`:10-14`), and `:199` says of the fixed cart key "Nothing can submit it". The guarantee covers only what flows through the five contexts the provider replaces. The checkout scenes mount the real `CheckoutScreen` (`dev-fixture.tsx:136`), which imports `catalog`, `checkout`, `compMembership`, `coupons`, `loyaltyPreview`, `orders` and `payments` straight from `services/api` (`CheckoutScreen.tsx:43`) and uses the real Supabase client and session. On mount it runs `recoverPendingSession` with the real AsyncStorage reader, `payments.verifySession` and `payments.abandonSession` (`:319-325`). The fixture cart key is the constant `'fixture-idempotency-key'` (`FixtureProvider.tsx:200`), so a pending session stored with a real cart key satisfies `cartChangedSince` and reaches `deps.abandon` (`pendingSession.ts:222-225`), a `payment-verify` call with `action: 'abandon'` (`api.ts:498-499`). The mount also calls `compMembership.isComped()` (`:422`) and `loyaltyPreview.points` (`:533`). Place Order builds an order from the fixture (`:860-869`) and sends it to `checkout.begin` or `orders.placeAndSync` (`:880`, `:892`), which invokes `order-intake` (`api.ts:345-346`). Whether that request is refused depends on the server, not on the fixture: its branch id is `'br-fixture-olaya'`, not a uuid, and `toOrderItems` returns `[]` (`FixtureProvider.tsx:201`). `fixtureSafety.test.ts` scans only the five fixture files (`:30-36`), so it cannot see any of this. The same mechanism is recorded from the route's side as F-MUI-01-003. This finding is the provider's own claim, plus the order-placement and read paths that one does not list.
- Evidence: `grep -n "services/api" apps/mobile/src/dev/FixtureProvider.tsx` returns nothing, so the provider itself is clean. `CheckoutScreen.tsx:43`: `import { catalog as catalogApi, checkout, compMembership, coupons, loyaltyPreview, orders, payments } from '../../services/api';`. `pendingSession.ts:222`: `if (deps.abandon && cartChangedSince(pending, deps.currentCartKey)) {`. `eas.json` lines 7-16: the development profile sets `EXPO_PUBLIC_SUPABASE_URL` to the hosted project (host elided here).
- How to reproduce or confirm: in a development build signed in to a test account that holds a saved pending card session, open `/dev-fixture?fixture=checkout` with network logging on. Expect a `payment-verify` request, then one with `action: 'abandon'`. Pressing Place Order should show an `order-intake` request.
- Impact: limited to developers' devices. A visual-review route can make authenticated calls against the configured backend, can drop the developer's own unpaid checkout, and depends on server validation to refuse an order built from fixture data. No customer is affected.
- Confidence: likely. Read from code, with every call site quoted; not run on a device. Running the steps above would settle it.
- Suggested fix: inject the API dependencies the checkout screen uses through a context the fixture can replace, or render checkout scenes only with an empty pending-session store and a blocked API client. Correct the docblock. Extend `fixtureSafety.test.ts` to the screens each scene mounts.
- Live step implied: none.

### F-MUI-03-002 The mobile Field computes required and invalid state but never exposes either to assistive technology

- Severity: low
- Aspect: accessibility, dead and duplicate code (mirror parity)
- Where: `apps/mobile/src/design-system/ui/Field.tsx:54`, `:66`, `:70-100`; `generated/fieldState.ts:71-76`; web mirror `src/design-system/ui/Field.tsx:81-82`
- Effective: yes (native and the web export)
- What is wrong: `resolveFieldState` returns `accessibility.required` and `accessibility.invalid` (`fieldState.ts:71-76`), and the shared docblock says these are the semantics both apps must share. The mobile `Field` forwards only `disabled` (`:85`) and `liveRegion` (`:105`). A required field is marked only by a visual red asterisk (`:66`), and an error is exposed only as `accessibilityValue` text (`:86`), not as an invalid state. The web mirror forwards both: `required={state.accessibility.required}` and `aria-invalid={state.accessibility.invalid}` (`src/design-system/ui/Field.tsx:81-82`). React Native 0.88 accepts `aria-required` and `aria-invalid`, which react-native-web turns into DOM attributes. This is the same mechanism `a11yState.ts` uses for checked and selected.
- Evidence: `grep -n "accessibility\.\(required\|invalid\)" apps/mobile/src/design-system/ui/Field.tsx` returns nothing. The same pattern matches two lines in the web mirror.
- How to reproduce or confirm: on the web export, inspect a required Field's `<input>`. Expect no `aria-required` and no `aria-invalid` while an error shows. On iOS with VoiceOver, a required field is announced without "required".
- Impact: screen-reader customers are not told that a field is required or that its value was rejected, beyond hearing the error text as a value (WCAG 3.3.2 / 4.1.2 on the web export). It has a workaround and no money or data effect.
- Confidence: confirmed for the source. The announcement on a device is not checked.
- Suggested fix: pass `aria-required` and `aria-invalid` from `state.accessibility`, and pin the change at source level the way `a11yState.test.ts` does.
- Live step implied: an EAS build to reach native customers; a web deploy (on merge) for the web export.

### F-MUI-03-003 The payment-method radios still use accessibilityState, so the web export does not report which method is chosen, and the test pins that exception

- Severity: low
- Aspect: accessibility, tests
- Where: `apps/mobile/src/design-system/ui/a11yState.test.ts:35-40`, `:65-72`, `:105-109`; the defect itself is in `features/checkout/view/PaymentMethodPicker.tsx` (another package)
- Effective: yes on the web export (`/app`); native is unaffected
- What is wrong: `a11yState.ts:4-8` records that react-native-web 0.21 ignores `accessibilityState`, so a radio drawn with it reports no checked state on the web (WCAG 4.1.2, Level A). The test exempts `PaymentMethodPicker.tsx` from the sweep (`:40`). It also asserts that the file still uses `accessibilityState` with checked or selected (`:105-109`), so a fix to the picker fails this test until the list is edited. That is deliberate (the comment at `:35-39` defers it to an on-device check), but it leaves the one choice on the checkout path between cash and card unannounced on the web.
- Evidence: `:40`: `const NOT_YET_CONVERTED = new Set(['features/checkout/view/PaymentMethodPicker.tsx']);`. `:107`: `expect(code(rel)).toMatch(/accessibilityState=\{\{[^}]*\b(checked|selected)\b/);`. The test passes locally, which confirms the picker still matches.
- How to reproduce or confirm: on the web export's checkout, inspect the payment-method radios. Expect no `aria-checked`.
- Impact: a screen-reader customer on the web cannot tell whether cash or card is selected before placing an order. A wrong selection is corrected by the payment step that follows, so this is not a money risk.
- Confidence: confirmed that the exemption exists and holds. The picker's rendering on the web was not run.
- Suggested fix: convert the picker to `selectedRadioState`, run the on-device check the comment names, and empty the exception list.
- Live step implied: a web deploy (on merge); an EAS build for parity.

### F-MUI-03-004 The one-tap Add button on a menu card is named "Add to cart" without the product, and the sold-out label sits on a View that is not an accessibility element

- Severity: low
- Aspect: accessibility
- Where: `apps/mobile/src/design-system/ui/ProductCard.tsx:45`, `:67`, `:84`
- Effective: yes
- What is wrong: when a product needs no choice, the card is a plain View and the Add button's accessible name is `actionLabel`, which is `t('addToCart')` (`:45`, `:67`). Every such card on the menu therefore offers an identically named button. A screen-reader user who moves by buttons, or a voice-control user saying "tap Add to cart", cannot tell which product it adds. The choice-card branch was fixed for the same class of problem: R07#3 gave it the name plus the price (`productCardA11y.ts`). The sold-out card sets `accessibilityLabel` on a View that does not set `accessible` (`:84`). On iOS the label is then not an element of its own, and the children are read separately. The "out of stock" text is still read as a child, so nothing is lost there, but the combined label the code intends never reaches VoiceOver.
- Evidence: `:67`: `<Pressable onPress=... hitSlop={6} accessibilityRole="button" accessibilityLabel={actionLabel}`. `:84`: `<View style={[styles.card, styles.cardUnavailable, rtlRow]} accessibilityLabel={...}>` with no `accessible` prop.
- How to reproduce or confirm: with VoiceOver's rotor set to buttons on the menu, step through: each one-tap card reads "Add to cart, button".
- Impact: assistive-technology customers can add the wrong item, and the cart shows the mistake before checkout. Low.
- Confidence: likely. The code is confirmed; behaviour on a device was not run.
- Suggested fix: name the button with the product, for example "Add Golden Fries to cart", and mark the sold-out card `accessible` or drop its label.
- Live step implied: an EAS build.

### F-MUI-03-005 money.ts says the bidi controls are written as escapes, but they are literal invisible characters

- Severity: low
- Aspect: truth of comments
- Where: `apps/mobile/src/design-system/generated/money.ts:120-124`, `:132`; the same text in `design-system/money.ts:116-117`, `:125` and the web mirror
- Effective: yes (the code runs; the comment is what is wrong)
- What is wrong: the comment says "Written as escapes on purpose: these characters are invisible and a literal would be silently destroyed by an editor or a bad merge." Lines 123-124 and the regex at 132 hold the literal code points U+2066 and U+2069, not `⁦`/`⁩`. This is exactly the fragility the comment says was avoided. The web mirror's `src/design-system/money.test.ts:109` pins `charCodeAt(0) === 0x2066`, so a destroyed character would fail that test. The protection rests on the test, not on the escapes.
- Evidence: `od -c` over lines 120-133 shows `c o n s t   L R I   =   ' 342 201 246 '` and `[ 342 201 246 - 342 201 251 ]`. `grep -n 'u2066\|u2069'` over the canonical file and the mirror returns nothing; the same file's em dashes show the encoding as `342 200 224`, a known positive for the dump.
- How to reproduce or confirm: `sed -n '123,124p' apps/mobile/src/design-system/generated/money.ts | od -c`.
- Impact: none at run time. A maintainer trusting the comment could normalise or strip "nothing" between the quotes. The web test would catch that, but no mobile test does.
- Confidence: confirmed.
- Suggested fix: write `'⁦'`, `'⁩'` and `/[⁦-⁩]/g` in `design-system/money.ts` and re-sync. That is also the plan's §5.2 concern about `\u` escapes in inline transport; here the reverse has already happened.
- Live step implied: none.

### F-MUI-03-006 The tokens header still says src/theme.ts is authoritative and that screens migrate in a follow-up

- Severity: low
- Aspect: truth of comments, stale document
- Where: `apps/mobile/src/design-system/generated/tokens.ts:20-25` (from `design-system/tokens.ts`)
- Effective: yes (comment only)
- What is wrong: "ADDITIVE BY DESIGN. `apps/mobile/src/theme.ts` … remain the authoritative tokens for every EXISTING screen … Only components under `design-system/ui` consume these tokens today; screens migrate in a follow-up PR." `apps/mobile/src/design-system/index.ts:10-13` already records that this is stale: "that file no longer exists (theming is `src/theme/`), and the migration happened". 69 files outside `design-system/` import from `ui/` or `generated/`.
- Evidence: `ls apps/mobile/src/theme.ts` fails, and `index.ts:10-13` is quoted above.
- How to reproduce or confirm: read the two headers side by side.
- Impact: misleads a maintainer about which token set is canonical. No behavioural effect.
- Confidence: confirmed.
- Suggested fix: update the canonical header and re-sync.
- Live step implied: none.

### F-MUI-03-007 The dev profile fixture pairs a realistic full name with a realistic Saudi mobile number in a public repository, and nothing shows the number is invented

- Severity: low
- Aspect: data, personal data
- Where: `apps/mobile/src/dev/fixtureData.ts:43`, `:252-253`; `scripts/test-phone-allowlist.json` (the entry whose `used_in` is this file)
- Effective: no (dev fixture data; it ships in no request)
- What is wrong: the branch phone and `FIXTURE_PROFILE.phoneNumber` are one mobile number in an ordinary, real-looking form, not an obviously reserved one. The profile's `fullName` is a real-looking Saudi name. The allowlist's own comment says "Every entry must be INVENTED". This entry was added in the bulk allowlisting of #370 (`e43dfe8`), which allowed 55 numbers at once, after the number arrived in `0abfcdd`. That commit removed one real customer number that had "arrived as a realistic-looking fixture" (`check-test-phone-numbers.mjs:10-16`). Nothing in the tree records that this number was checked against real customers.
- Evidence: `git log -S` on the digits limits the number to those two commits. The number is not repeated here (§2.2 format rules).
- How to reproduce or confirm: the owner confirms the number is invented. Alternatively, an owner-approved aggregate-only count of customer and branch rows carrying it, which is a live read and not done here.
- Impact: if the number belongs to a real person, a public repository associates it with a name and a "verified" profile. If invented, nothing.
- Confidence: suspected. Settled only by the owner's confirmation.
- Suggested fix: use one of the repository's reserved test-number forms, already allowlisted, and a name that is plainly a placeholder.
- Live step implied: none for the fix. The confirmation is an owner decision.

### F-MUI-03-008 Unused imports in five files

- Severity: info
- Aspect: dead code
- Where: `apps/mobile/src/design-system/ui/Button.tsx:6` (`StyleSheet`), `Chip.tsx:3` (`StyleSheet`), `Field.tsx:2`, `:4` (`React`, `StyleSheet`), `Notice.tsx:2-3` (`React`, `StyleSheet`), `apps/mobile/src/dev/OrderFixtures.tsx:13-16` (`React`, `StyleSheet`, `color`)
- Effective: yes (compiled but unused)
- What is wrong: nine imported names are never read. Styles moved to `makeStyles` and the imports stayed.
- Evidence: `tsc --noEmit -p apps/mobile/tsconfig.json --noUnusedLocals`, filtered to this package, printed nine TS6133 errors at exactly those positions.
- How to reproduce or confirm: the command above.
- Impact: none. Noise for readers.
- Confidence: confirmed.
- Suggested fix: remove them. Consider enabling `noUnusedLocals` for the mobile app.
- Live step implied: none.

## Not verified

- Device behaviour of the accessibility findings (VoiceOver, TalkBack, the web
  export's DOM). Read from code only.
- Whether `order-intake` refuses the fixture's order input (non-uuid branch, empty
  items). It was not executed, because that would be a call to a live function.
- Whether the fixture phone number belongs to a real person (F-MUI-03-007). Only
  the owner can settle it, without a live read.
- WCAG contrast ratios the token comments state (for example `appText3` on its
  grounds) were not recomputed here. They are pinned by `contrastContract.test.ts`,
  which is another package.
