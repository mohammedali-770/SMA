# MUI-01 findings: mobile routes, AuthGate, Header, Icons, LocationPickerMap

Package files, all read in full from disk at the pinned tree, each blob
recomputed with `git hash-object` and equal to `ledger.tsv` (29 of 29):
the 25 route files under `apps/mobile/src/app/` (`(auth)/_layout.tsx` 1-6,
`(auth)/login.tsx` 1-15, `(tabs)/_layout.tsx` 1-79, `(tabs)/index.tsx` 1-3,
`(tabs)/orders.tsx` 1-44, `(tabs)/profile.tsx` 1-7, `_layout.tsx` 1-56,
`account/delete.tsx` 1-10, `cart.tsx` 1-12, `checkout.tsx` 1-12,
`dev-fixture.tsx` 1-195, `dev-preview.tsx` 1-115, `dev-sentry.tsx` 1-103,
`index.tsx` 1-120, `legal/[type].tsx` 1-7, `legal/index.tsx` 1-7,
`payment/checkout.tsx` 1-262, `payment/return.tsx` 1-117, `product/[id].tsx`
1-8, `profile/account.tsx` 1, `profile/address/[id].tsx` 1-13,
`profile/addresses.tsx` 1-12, `profile/notifications.tsx` 1, `receipt/[id].tsx`
1-14, `select.tsx` 1-37) and `apps/mobile/src/components/AuthGate.tsx` 1-60,
`Header.tsx` 1-80, `Icons.tsx` 1-20 (compressed), `LocationPickerMap.tsx`
1-180, 180-352.

Method. Lenses §5.1 on every line and §5.5. Each call out of the package was
followed to its target and read there: `features/auth/returnPath.ts` 1-92 (the
allow-list every `loginHref`/`returnTo` in this package passes through),
`components/headerBack.ts` 1-17, `store/AuthProvider.tsx:20` (the three
`AuthStatus` values AuthGate branches on), `lib/observability/index.ts:153-183`
and `index.web.ts:90-104`, `components/PaymentWebView.web.tsx` 1-37,
`features/checkout/pendingSession.ts` 1-240, `pendingSessionStore.ts` 1-48,
`CheckoutScreen.tsx:311-335`, `:819-834`, `:909-1000`, `:1040-1087`,
`view/PaymentStatusDialog.tsx:131-137`, `services/api.ts:475-500`,
`supabase/functions/payment-verify/index.ts:95-115`,
`supabase/functions/payment-return/index.ts:9-40`, `dev/fixtureGate.ts` 1-80,
`dev/FixtureProvider.tsx:1-30`, `:200`, `dev/fixtureSafety.test.ts` (its
assertions), `apps/mobile/eas.json` (build profiles), and the last
`place_order` definition `20260924120000_place_order_variant_availability.sql:248-259`
for the map's "validated server-side" claim.

Executed locally only: `npx tsc --noEmit -p apps/mobile/tsconfig.json
--noUnusedLocals` (filtered to this package); `npx vitest run` over the 12
suites that reference this package's files (`headerInset`, `headerBack`,
`locationControl`, `fixtureGate`, `fixtureSafety`, the `dev` folder,
`guestBrowsingWiring`, `ordersTabGate`, `returnPath`, `brandMarkPriority`,
`paymentUxWiring`, `paymentWebViewWiring`, `permissionPromptsWiring`): 12 files,
162 tests, all pass; and a scratch esbuild probe, outside the repository, that
calls the real `recoverPendingSession` with a verify and abandon that both
reject with `Checkout session not found` (output under F-MUI-01-001). No
database clone was needed: nothing in this package defines SQL. `Icons.tsx`
and the two one-line routes were read with `cat -n` from the original file
(every line complete) rather than pretty-printed, because the orchestrator's
rules forbid running a formatter on any file outside `results/`.

No critical or high findings.

### F-MUI-01-001 The payment-return route writes any well-formed session id from a link into the single device-wide pending slot before checking it, which locks the device out of ordering

- Severity: medium
- Aspect: correctness, inputs, session and storage, failure
- Where: `apps/mobile/src/app/payment/return.tsx:61-71`, `:77`; root cause shared with F-MCO-02-001 (`features/checkout/pendingSession.ts:199-204`, `pendingSessionStore.ts:21-31`)
- Effective: yes (the shipped route; whether the store build is this exact revision is unknown)
- What is wrong: the route is reachable from outside the app by the `spicymeal://payment/return` deep link and, on the web export, by `/app/payment/return`, and is deliberately not behind AuthGate (`AuthGate.tsx:20-21`). Its only check on `session` is the UUID shape (`uuidParam`, `:41-44`). It then persists that id as the device's in-flight checkout — "`if (sid) await savePendingSession(sid, Date.now());`" (`:65`) — into the one slot `sm.pendingCheckoutSession` that every later order consults, overwriting whatever was there. For an id the signed-in customer does not own (or that does not exist), payment-verify reads through the customer's RLS and answers `404 'Checkout session not found'` (`payment-verify/index.ts:105-108`); `invokePaymentFn` throws on that (`services/api.ts:477-481`); recovery treats a thrown verify as transient and keeps the record (`pendingSession.ts:203`). The route then sends the customer to `/checkout` (`:77`), whose recovery resumes that session, fails the same way, and offers only "Try again" on the `error` state (`PaymentStatusDialog.tsx:131-132`). Because recovery runs before every order, cash included (`CheckoutScreen.tsx:819-834`), the device can place no order until app data is cleared.
- Evidence: scratch probe (esbuild bundle of the real `pendingSession.ts`, verify and abandon both rejecting with `Error('Checkout session not found')`, a stored record with `cartKey: null` and current cart key `cart-A`), three consecutive calls: `attempt 0 {"kind":"resume","sessionId":"11111111-…"} stored: kept`, and identical output for attempts 1 and 2. The same mechanism is recorded from the checkout side, with the local RLS check, in F-MCO-02-001; it is recorded here because the entry point that accepts an outside value lives in this package.
- How to reproduce or confirm: the probe above; on a simulator against a local stack, open `spicymeal://payment/return?session=<any well-formed UUID>` while signed in, then try to place a cash order.
- Impact: anyone who gets a customer to tap one link (message, web page) leaves that phone or browser unable to order, card or cash, with a generic payment message and no in-app way out; a genuine saved session is also overwritten, so recovery of a real in-flight card payment on that device is lost (the server-side webhook still finalises that payment). No money moves wrongly and no data crosses accounts.
- Confidence: likely. Recovery behaviour confirmed by the probe; the deep-link-to-lock-out path read from code, not run on a device.
- Suggested fix: verify the session for the current user first and persist it only on a non-404 answer; treat a definite 404 as terminal for the local record (see F-MCO-02-001 for the shared part).
- Live step implied: EAS build of the customer app; web export redeploy on merge.

### F-MUI-01-002 A return link carrying any well-formed `order` id empties the customer's cart without checking anything

- Severity: low
- Aspect: inputs, correctness
- Where: `apps/mobile/src/app/payment/return.tsx:56-59`; `supabase/functions/payment-return/index.ts:39`; `supabase/functions/payment-return/returnLink.ts:34-39`; `supabase/functions/payment-initiate/index.ts:483`
- Effective: yes
- What is wrong: the legacy order-first branch runs first and acts on the UUID shape alone: "`if (orderId) { cart.clear(); router.replace(`/receipt/${orderId}`); return; }`" (`:59`). No verify call and no ownership check precede the cart wipe. The branch is still live: payment-initiate builds `returnQuery: order=<id>` for the order-first flow (`payment-initiate/index.ts:483`), and the payment-return Edge Function forwards whatever `order` its own URL carries into the deep link (`buildReturnDeepLink(url.searchParams.get('order'), url.searchParams.get('session'))`, `payment-return/index.ts:39`; `returnLink.ts:38`), so the parameter can be supplied by anyone who writes the link.
- Evidence: the lines quoted. A search of non-test app source for `[?&]order=` finds nothing (the app never builds such a link itself); the same style of search for `session=` finds `webviewPolicy.test.ts:37`, a known positive, so the term works.
- How to reproduce or confirm: open `spicymeal://payment/return?order=<any well-formed UUID>` with items in the cart; the cart is emptied and the receipt screen shows not found (RLS refuses another customer's order).
- Impact: a nuisance only: the on-device cart is lost. No other account's data is shown, because the receipt read is still the customer's own.
- Confidence: likely. Read from code; not run on a device.
- Suggested fix: clear the cart only after the receipt for that order loads for this customer, or drop the legacy branch if no order-first flow remains.
- Live step implied: EAS build of the customer app.

### F-MUI-01-003 The dev fixture route renders the real checkout screen, whose mount effect calls the live payment-verify and abandon endpoints, against the route's "no network, no backend, never touches a payment session" claim

- Severity: low
- Aspect: correctness, truth of comments, tests, development routes
- Where: `apps/mobile/src/app/dev-fixture.tsx:2-5`, `:17-21`, `:132-139`; `features/checkout/CheckoutScreen.tsx:43`, `:315-329`; `dev/FixtureProvider.tsx:5-13`, `:200`; `dev/fixtureSafety.test.ts:64-70`; `apps/mobile/eas.json:7-16`
- Effective: yes in development builds only (`resolveFixtureGate(__DEV__, fixture)`, `dev-fixture.tsx:97`); unreachable in release builds by the `__DEV__` gate
- What is wrong: the route says it renders the screens "WITHOUT a WhatsApp OTP, a network, or a backend" (`:4-5`) and that "the fixture must never touch a payment session. Every handler passed here is a no-op" (`:20-21`). The checkout and payment scenes mount the real `CheckoutScreen` (`:136`). FixtureProvider replaces the store contexts, but `CheckoutScreen` imports `payments` from `services/api` directly (`CheckoutScreen.tsx:43`) and on mount runs `recoverPendingSession` with the real AsyncStorage reader, `payments.verifySession` and `payments.abandonSession` (`:319-325`). The fixture cart carries `idempotencyKey: 'fixture-idempotency-key'` (`FixtureProvider.tsx:200`), so any pending session left on the developer's device with a real cart key satisfies `cartChangedSince` and reaches `abandon`, which asks the server to cancel that invoice at Moyasar. The development EAS profile points at the Production project (`eas.json:12`, `EXPO_PUBLIC_SUPABASE_URL` set to the production host). `fixtureSafety.test.ts` scans only the fixture files for forbidden imports, so it cannot see this.
- Evidence: the lines quoted; `grep -n "services/api" apps/mobile/src/dev/FixtureProvider.tsx` returns nothing (the provider's own guarantee holds), while `CheckoutScreen.tsx:43` imports `payments`.
- How to reproduce or confirm: in a development build with a saved pending session, open `/dev-fixture?fixture=checkout` with network logging on; expect a `payment-verify` request and, with a differing cart key, an `abandon` request.
- Impact: limited to developers' devices: a visual-review route can make authenticated Production payment calls and drop the developer's own unpaid checkout. No customer is affected.
- Confidence: likely. Read from code; not run.
- Suggested fix: inject the recovery dependencies through the fixture context, or render checkout scenes only with an empty pending-session store; correct the comments; extend `fixtureSafety.test.ts` to the screens a scene mounts.
- Live step implied: none.

### F-MUI-01-004 The map WebView has no navigation gate, so links in the map page can replace the map, and any page loaded in it can post a pin position

- Severity: low
- Aspect: correctness, inputs, navigation
- Where: `apps/mobile/src/components/LocationPickerMap.tsx:261-298`, `:272-295`, `:72-108`, `:111-129`
- Effective: yes
- What is wrong: the map WebView sets `originWhitelist={['*']}` (`:263`) but, unlike the payment WebView (`payment/checkout.tsx:179`), no `onShouldStartLoadWithRequest`. The Google Maps JS page keeps its logo and footer links even with `disableDefaultUI: true` (`:97`), and Mapbox renders its attribution link. A tap on one navigates this WebView (in place, or out to the browser depending on platform) and there is no back control or reload, so the customer is left without the map until they leave the screen. `onMessage` (`:272-295`) accepts `{lat, lng}` from whatever document is loaded and passes it to `onChange`; it never checks that the message came from the map page.
- Evidence: the props block `:261-298` contains no navigation handler (`grep -n "onShouldStartLoadWithRequest" apps/mobile/src/components/LocationPickerMap.tsx` returns nothing; the same search finds `payment/checkout.tsx:179`, a known positive).
- How to reproduce or confirm: on an iOS build, open the delivery location picker and tap the Google logo or "Terms" at the map's foot.
- Impact: a customer loses the map mid-selection and must back out and re-enter. The posted-coordinate path only matters if a non-map page is loaded, which needs the navigation above; server-side the address still goes through `point_in_active_delivery_zone` in `place_order` (`20260924120000_place_order_variant_availability.sql:248-259`).
- Confidence: suspected. The missing gate is confirmed; the on-device behaviour of the footer links was not run.
- Suggested fix: add an `onShouldStartLoadWithRequest` that allows only the initial document and the provider's tile and script hosts and opens anything else externally; ignore messages once the WebView has left the map document.
- Live step implied: EAS build of the customer app.

### F-MUI-01-005 A programmatic pin move made before the map is ready, or a slow reverse-geocode, can leave the pin, the published coordinate and the prefilled description disagreeing

- Severity: low
- Aspect: correctness, concurrency
- Where: `apps/mobile/src/components/LocationPickerMap.tsx:177-196`, `:105`, `:128`, `:198-243`
- Effective: yes
- What is wrong: (a) `applyFix` publishes the coordinate with `onChange` whether or not the map moved (`:181-185`), and in the Google page `window.recenter` is a silent no-op until the async script has called `__init` (`if (map && marker) {...}`, `:105`). Tapping "use my location" while the map is still loading therefore saves the GPS point while the pin stays where the HTML was built. The comment at `:181-182` acknowledges the missing echo but not the mismatch. (b) The reverse-geocode for a fresh fix (`:188-195`) is applied when it resolves, with no check that the pin is still at that point, so a customer who drags the pin before it resolves gets a description of the GPS point, not the chosen one. (c) `lastAppliedRef` is cleared only by an echo (`:289`), so when no echo comes it stays armed and would swallow a later genuine drag that lands on exactly those coordinates.
- Evidence: the lines quoted.
- How to reproduce or confirm: on a slow network, open the picker and tap the locate control before tiles draw; compare the saved coordinate with the pin. For (b), tap locate and drag at once.
- Impact: small. The last action the customer takes wins for the coordinate, so a customer who adjusts the pin saves what they see; the risk is a description pointing at a different street, which a driver reads.
- Confidence: likely for (a) and (c), read from code; (b) depends on whether callers overwrite a description already typed, which this package does not show.
- Suggested fix: queue the recenter until `__mapReady`, and drop a geocode result when the pin has moved since it was requested.
- Live step implied: EAS build of the customer app.

### F-MUI-01-006 Two comments describe the development routes as they are not

- Severity: low
- Aspect: truth of comments, development routes
- Where: `apps/mobile/src/components/AuthGate.tsx:29`; `apps/mobile/src/app/dev-preview.tsx:17-20`
- Effective: yes (comments only)
- What is wrong: `AuthGate.tsx:29` says "`dev-*` — dev-only routes, excluded from production builds". Nothing excludes them: `apps/mobile/metro.config.js`, `app.json` and `app.config.js` carry no block list or route filter for them (`grep -n "dev-\|blockList\|ignore"` over the three returns nothing), so they are bundled and registered in release builds and protected only by their runtime `__DEV__` redirect (`dev-fixture.tsx:97-104`, `dev-preview.tsx:81`, `dev-sentry.tsx:31`). `dev-preview.tsx:17-20` says whole-screen fixtures for checkout and payment "need the catalog and cart React contexts exported from `src/store`", tracked as the next step; that step was taken — `dev/FixtureProvider.tsx` imports `CartContext`, `CatalogContext` and the others from the store, and `dev-fixture.tsx` renders the whole checkout screen.
- Evidence: the lines quoted.
- How to reproduce or confirm: read the files named.
- Impact: a reader could rely on build-time exclusion that does not exist when judging what a release bundle contains.
- Confidence: confirmed for the source; whether the minifier strips the dead bodies from a release bundle was not measured (no export was built).
- Suggested fix: say "redirect home in release builds (runtime `__DEV__` gate)"; delete the stale limitation note.
- Live step implied: none.

### F-MUI-01-007 Unused imports of `color` and `StyleSheet` in five files

- Severity: low
- Aspect: dead code
- Where: `apps/mobile/src/app/dev-preview.tsx:31`; `apps/mobile/src/app/dev-sentry.tsx:22`, `:27`; `apps/mobile/src/app/payment/checkout.tsx:21`, `:30`; `apps/mobile/src/app/payment/return.tsx:21`, `:23`; `apps/mobile/src/components/LocationPickerMap.tsx:26`, `:31`
- Effective: yes
- What is wrong: each file imports the static `color` token map or `StyleSheet` and never reads it; colours come from `useThemeColors()`/`makeStyles`. The leftovers invite a later edit to use the static light-theme `color` by mistake.
- Evidence: `tsc --noEmit -p apps/mobile/tsconfig.json --noUnusedLocals` reports, among others: `dev-preview.tsx(31,10): 'color' is declared but its value is never read`, `dev-sentry.tsx(22,17): 'StyleSheet' …`, `dev-sentry.tsx(27,1): 'color' …`, `payment/checkout.tsx(21,53): 'StyleSheet' …`, `payment/checkout.tsx(30,10): 'color' …`, `payment/return.tsx(21,29): 'StyleSheet' …`, `payment/return.tsx(23,10): 'color' …`, `LocationPickerMap.tsx(26,40): 'StyleSheet' …`, `LocationPickerMap.tsx(31,10): 'color' …`. (The `React` reports in the same run are expected with the automatic JSX runtime and are not findings.)
- How to reproduce or confirm: the command above.
- Impact: none at runtime.
- Confidence: confirmed.
- Suggested fix: remove them; consider `noUnusedLocals` for non-React imports in the mobile lint.
- Live step implied: none.

### F-MUI-01-008 `Icons.tsx` is machine-compressed, two routes are one-liners, and icons default to fixed light-theme hex colours

- Severity: low
- Aspect: quality, accessibility (contrast), tests
- Where: `apps/mobile/src/components/Icons.tsx:5-20`; `apps/mobile/src/app/profile/account.tsx:1`; `apps/mobile/src/app/profile/notifications.tsx:1`; default-colour callers `features/orders/ReceiptScreen.tsx:202`, `features/menu/HomeMenuScreen.tsx:395`, `:469`, `features/cart/CartScreen.tsx:69`
- Effective: yes
- What is wrong: `Icons.tsx` holds fourteen components on single lines of 410 to 1,303 characters (line 20 is 1,303), which defeats review and line-level diffs; `profile/account.tsx` (255 bytes) and `profile/notifications.tsx` (287 bytes) are whole route modules on one line. Each icon defaults its colour to a fixed hex value (`#6b6580`, `#e02d3d`, `#c9c4d6`, `#1f9d55`, …) rather than a theme token, and four call sites rely on the default (`<AlertIcon />`, `<DishIcon />`, `<BagIcon size={48} />`), so those icons do not follow the dark theme.
- Evidence: `awk '{print NR": "length($0)}' Icons.tsx` gives 475, 643, 646, 619, 588, 520, 629, 828, 788, 713, 410 for lines 5-15, 654 and 889 for lines 17-18, and 1303 for line 20 (16 and 19 are short comments); `grep -rn "<\(AlertIcon\|DishIcon\|BagIcon\)" --include=*.tsx apps/mobile/src | grep -v "color="` lists the four call sites.
- How to reproduce or confirm: the commands above.
- Impact: review cost; a pale grey (`#c9c4d6`) or brand red on a dark surface may fall short of contrast. No test renders these icons.
- Confidence: confirmed for the format and the defaults; contrast in dark mode not measured.
- Suggested fix: format the files; default the colours from the theme or require the prop.
- Live step implied: none.
