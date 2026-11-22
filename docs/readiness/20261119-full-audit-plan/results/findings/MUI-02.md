# MUI-02 findings: mobile shared components, location control, state views, design-system smoke test

Package files, all read in full from disk at the pinned tree (each blob
recomputed with `git hash-object` and equal to `ledger.tsv`), every range
recorded in `results/coverage/MUI-02.tsv`: the 23 files under
`apps/mobile/src/components/` and `apps/mobile/src/design-system/designSystem.test.ts`
listed for MUI-02 in `PACKAGES.md`.

Method. Lenses §5.1 on every line and §5.5. The two compressed files
(`SaudiRiyalSymbol.tsx`, `SocialIcons.tsx`) were read with `cat -n` and `fold`
from the original file, every line complete, with no formatter run on any
file outside `results/`. Dependencies followed and read at the point used:
`components/LocationPickerMap.tsx:130-200` (native twin), `lib/map.ts:1-25`,
`lib/env.ts:34,47`, `lib/phone.ts:19-102`, `lib/payment.ts:50-54`,
`lib/observability/classify.ts:76-78`, `lib/observability/index.ts:80-100,223-231`,
`lib/observability/index.web.ts:1-40,128-130`, `lib/observability/config.ts:89-98`,
`app/_layout.tsx:51-53`, `i18n/rtl.ts:1-17`, `design-system/ui/Button.tsx:45-80`,
`design-system/generated/buttonState.ts:60-84`, `features/cart/quantityLimit.ts`
(head) and `quantityLimit.test.ts:55-80`, the three `QtyStepper` and six
`ErrorView` call sites, `features/profile/AddressListScreen.tsx:98-112`,
`features/orders/ReceiptScreen.tsx:61-73,195-206`, `store/addressBook.ts`
(error lines), `theme/paletteBinding.test.ts:1-60`,
`features/checkout/paymentWebViewWiring.test.ts:80-124`, `app.json` and both
`locales/*.json` (purpose strings), `assets/saudi-riyal-symbol.svg` (whole),
and `supabase/migrations/20261005…_server_input_bounds.sql:430-470`.

Executed locally only:

- `node_modules/.bin/vitest run apps/mobile/src/components/ apps/mobile/src/design-system/designSystem.test.ts`:
  7 files, 72 tests, all pass.
- `node --experimental-strip-types` probe of `looksTechnical` (F-MUI-02-001).
- On a clone of `sma_chain_template` (`audit_mui_02_1`, dropped afterwards):
  coordinate column types in `public`, quantity constraints, triggers and
  functions matching `bound|input`, and a scan of every `public` function body
  for `round(` near a coordinate (F-MUI-02-005). The search was first shown to
  find positives: 9 functions contain `round(`, 4 mention `latitude`.

No critical or high finding. Nothing in this package computes a price, total,
discount, loyalty figure or availability that the server relies on: `Price`
only formats a riyal amount it is given, `QtyStepper` caps at the same 50 the
server refuses above, and `OpenClosedBadge` only displays a flag.

### F-MUI-02-001 The "technical message" heuristic demotes ordinary customer sentences, against its own comment

- Severity: low
- Aspect: correctness, bilingual, truth of comments
- Where: apps/mobile/src/components/stateHierarchy.ts:16-18, 26; apps/mobile/src/components/StateViews.tsx:58, 66; apps/mobile/src/features/orders/ReceiptScreen.tsx:202
- Effective: yes
- What is wrong: `looksTechnical` is documented as "Deliberately conservative: a false negative just keeps today's behaviour, while a false positive would hide a good message behind a generic one" (lines 16-18), but its pattern at line 26 matches any whole-word ASCII three-digit number and the plain words `failed`, `error`, `failure`, `timeout`, `null`. Any human sentence containing one of these is demoted under the fallback heading. When a caller passes no `fallbackTitle` (ReceiptScreen does not), that heading is the hard-coded English `"That didn't load"` (StateViews.tsx:58) whatever the customer's language.
- Evidence: stateHierarchy.ts:26 `/(\b(error|exception|failed|failure|fetch|network request|timeout|timed out|null|undefined|status code|econn[a-z]*|\d{3})\b|[{}[\]<>]|https?:\/\/|_[a-z]+_)/i`. Probe output: `"Payment failed. Please try again." true`, `"The minimum order is 100 SAR" true`, `"Loading failed — check your connection" true`, `"Delivery is unavailable at 2am" false`. ReceiptScreen.tsx:202 `<ErrorView message={error ?? t('somethingWentWrong')} onRetry={load} retryLabel={t('retry')} icon={<AlertIcon />} />` (no `fallbackTitle`). The current `i18n/strings.ts` has one English value that would trip it (`payStatusFailed: 'Failed'`, line 234), so today's exposure is small.
- How to reproduce or confirm: import `looksTechnical` under `node --experimental-strip-types` and call it with the sentences above.
- Impact: a customer can see a generic heading (in English, on the receipt screen) above the real, more useful sentence. The sentence is not lost: it is shown as quiet detail.
- Confidence: confirmed for the predicate; likely that real copy rarely reaches it, since few localized strings contain the trigger words.
- Suggested fix: drop the bare `\d{3}` and plain-English words from the heuristic or key it on known transport shapes; make `fallbackTitle` required so no caller can fall back to English.
- Live step implied: none beyond a normal app build.

### F-MUI-02-002 legacyButtonBehaviour.test.ts pins a deleted component, and its double-submit case tests a local variable

- Severity: low
- Aspect: tests, truth of comments, dead code
- Where: apps/mobile/src/components/legacyButtonBehaviour.test.ts:1-15, 20-28, 43-45, 53-59, 83-99
- Effective: yes (the test runs in CI and passes)
- What is wrong: the file says it proves that "all 42 legacy call sites are pixel- and behaviour-unchanged" and mirrors "What apps/mobile/src/components/Button.tsx computed BEFORE this change". That component no longer exists: `ls apps/mobile/src/components/Button.tsx` fails, and `git log --all -- apps/mobile/src/components/Button.tsx` shows it deleted with the rest of the legacy UI in `b62ffcf` ("delete all legacy mobile UI"). The comment at 43-44 ("`isDisabled` drives the grey background") is false for the shipping `design-system/ui/Button.tsx`, which greys on `state.muted` (`muted: disabled && !loading`, buttonState.ts:66; Button.tsx:64-65), so a loading button is not grey. The case "repeated presses while loading cannot double-submit" (83-99) sets its own `loading` variable synchronously inside its own `press` function; it does not exercise the component's `handlePress`, whose `state` comes from props and only changes after the caller re-renders.
- Evidence: lines quoted above; `grep -n "state.muted" design-system/ui/Button.tsx` gives lines 64, 65 and 80.
- How to reproduce or confirm: delete `shouldInvokePress` from `design-system/ui/Button.tsx:60` in a scratch copy; this file still passes, because it never reads the component.
- Impact: a reader is told a double-submit guard is proven that is not tested against any shipping code; the protection actually depends on each caller setting `loading` before the next tap.
- Confidence: confirmed for the stale claims and the untested path; the real double-tap behaviour was not measured on a device.
- Suggested fix: retire the legacy-equivalence half; replace the double-submit case with one that asserts the real component's guard by source, or with a caller-level latch test.
- Live step implied: none.

### F-MUI-02-003 QtyStepper declares an adjustable role it cannot fulfil, and the cart's steppers do not name their item

- Severity: low
- Aspect: accessibility
- Where: apps/mobile/src/components/QtyStepper.tsx:34-39; apps/mobile/src/features/checkout/view/CheckoutLines.tsx:93-102; apps/mobile/src/features/cart/CartScreen.tsx:117
- Effective: yes
- What is wrong: when `itemLabel` is passed (checkout), the container gets `accessibilityRole="adjustable"` with a label and value, but no `accessibilityActions` or `onAccessibilityAction`, so a screen reader's increment/decrement gesture on that element does nothing. In the cart no `itemLabel` is passed, so each line's buttons are announced only as the bare decrease/increase strings, identical on every line.
- Evidence: QtyStepper.tsx:36 `accessibilityRole={itemLabel ? 'adjustable' : undefined}`; `grep -rn "accessibilityActions\|onAccessibilityAction" apps/mobile/src` returns nothing (the same grep finds `adjustable` at QtyStepper.tsx:36, so the search works). CartScreen.tsx:117 `<QtyStepper value={item.quantity} onIncrement={onInc} onDecrement={onDec} small />`.
- How to reproduce or confirm: VoiceOver or TalkBack on the checkout lines (swipe up/down on the stepper) and on the cart.
- Impact: screen-reader customers get a control that advertises adjustment and ignores it, and ambiguous quantity buttons in the cart; the separate buttons still work.
- Confidence: likely; not checked on a device, and how RN merges a non-`accessible` container with its children differs by platform.
- Suggested fix: add increment/decrement accessibility actions when the role is adjustable, and pass `itemLabel` from the cart.
- Live step implied: none beyond a normal app build.

### F-MUI-02-004 The web map picker's "lockstep" with native is untested, and the zoom geometry test reads a constant no component uses

- Severity: low
- Aspect: tests, observability, parity
- Where: apps/mobile/src/components/LocationPickerMap.web.tsx:35-38, 95, 111, 174-180; apps/mobile/src/components/locationControl.ts:163-168; apps/mobile/src/components/locationControl.test.ts:186-192; apps/mobile/src/components/LocationPickerMap.tsx:155-167
- Effective: yes
- What is wrong: (a) the web picker says it "Must stay in lockstep" with native so Checkout's read-only preview cannot become editable, but no test reads `LocationPickerMap.web.tsx` (the only test naming a picker is `features/onboarding/permissionPromptsWiring.test.ts:55`, for the native file). (b) `ZOOM_CONTROL_POSITION` is exported for the geometry test, but both components hard-code `ControlPosition.RIGHT_CENTER` (web :95, native :98) and never read the constant, so "does not share a row with the zoom cluster" cannot fail when a component changes. (c) a script-load failure on web sets `failed` silently (:111) and shows the "setup required" text (:174-180), where native reports the first failure to Sentry (`reportFailure`, LocationPickerMap.tsx:155-167); a network failure on web therefore looks like a configuration problem and is never seen.
- Evidence: `grep -rln "LocationPickerMap" --include=*.test.ts apps/mobile/src` returns only `features/onboarding/permissionPromptsWiring.test.ts`; `grep -rn "ZOOM_CONTROL_POSITION\|RIGHT_CENTER"` outside locationControl finds only the two hard-coded uses and two comments.
- How to reproduce or confirm: in a scratch copy set `draggable: true` unconditionally at LocationPickerMap.web.tsx:99, or move the zoom control; run the mobile tests; nothing fails.
- Impact: a regression in the web picker (an editable checkout preview, overlapping controls) or a broken map load on web would ship unnoticed.
- Confidence: confirmed.
- Suggested fix: pin the web file's readOnly wiring by source as the native one is pinned, have both components read `ZOOM_CONTROL_POSITION`, and report the web load failure the way native does.
- Live step implied: none.

### F-MUI-02-005 roundCoord's comment says place_order stores 6 decimals; the database stores double precision and place_order stores no coordinate

- Severity: info
- Aspect: truth of comments, data
- Where: apps/mobile/src/components/locationControl.ts:72-75; apps/mobile/src/components/locationControl.test.ts:88-92
- Effective: no (comment and test name only)
- What is wrong: `/** Round to 6 decimals (~0.1 m) — the precision place_order stores. */` and the test name `rounds to the 6 decimals place_order stores`. On the migration chain, `addresses.latitude/longitude` are `double precision`, `orders` has no coordinate column (only `address_id` and `address_snapshot jsonb`), and `place_order` only reads `v_address.latitude/longitude` for the zone check; no `public` function rounds a coordinate.
- Evidence: clone query `information_schema.columns`: `addresses|latitude|double precision|53|`, `addresses|longitude|double precision|53|`; `orders` columns matching lat/lng/address: `address_id|uuid`, `address_snapshot|jsonb`; `pg_get_functiondef('public.place_order')` lines 138 and 149 read the coordinates; the regex scan for `round(` near `lat|lng` returned no rows while `round(` alone matched 9 functions.
- How to reproduce or confirm: the same queries on a fresh clone of `sma_chain_template`.
- Impact: none today; the 6-decimal rounding is harmless. A reader may wrongly assume server-side precision.
- Confidence: confirmed on the local chain; Production catalog not read.
- Suggested fix: reword the comment to say the app rounds for stability, not that the server stores this precision.
- Live step implied: none.

### F-MUI-02-006 Two files are machine-compressed onto single long lines (SVG path literals)

- Severity: info
- Aspect: maintainability
- Where: apps/mobile/src/components/SaudiRiyalSymbol.tsx:17 (522 characters); apps/mobile/src/components/SocialIcons.tsx:37 (1,993), 40 (1,371), 43 (602), 46 (1,109)
- Effective: yes
- What is wrong: recorded as the plan requires for every compressed file. Each long line is one SVG path string and nothing else.
- Evidence: every long line was printed in full; stripping the path alphabet (`MmCcLlHhVvSsQqTtAaZz0-9., -`) from each left zero characters. Both riyal paths are byte-identical to `assets/saudi-riyal-symbol.svg` (`grep -cF` of each path string gives 1), and the viewBox `0 0 1124.14 1256.39` matches the asset, so the "used VERBATIM" claim holds.
- How to reproduce or confirm: the commands above.
- Impact: none functionally; long literals are hard to diff in review.
- Confidence: confirmed.
- Suggested fix: optional: move path data to asset files or wrap literals.
- Live step implied: none.

### F-MUI-02-007 The web payment stand-in hard-codes light colours, which the palette guard cannot see

- Severity: info
- Aspect: theming, tests
- Where: apps/mobile/src/components/PaymentWebView.web.tsx:26-37; apps/mobile/src/theme/paletteBinding.test.ts:1-60
- Effective: no (normally unreachable on web: `lib/payment.ts:54` returns false for `platform === 'web'`, hiding online payment)
- What is wrong: `backgroundColor: '#fff'`, `color: '#1e293b'`, `color: '#64748b'` inside a `makeStyles(() => …)` factory. The dark-mode guard only flags reads of the generated `color` token, so raw hex in a factory passes it.
- Evidence: lines quoted; paletteBinding.test.ts:4-8 describes the guard as catching token reads only.
- How to reproduce or confirm: reach `/payment/checkout` in the web export with the dark palette active.
- Impact: a white card in dark mode if the route is ever reached.
- Confidence: confirmed for the code; reachability is believed nil.
- Suggested fix: use `colors.*` from the factory argument.
- Live step implied: none.

### F-MUI-02-008 The crash screen always says the team was notified

- Severity: info
- Aspect: truth of copy, observability
- Where: apps/mobile/src/components/ObservabilityErrorBoundary.tsx:55-56
- Effective: yes
- What is wrong: «فريقنا تم إشعاره تلقائيًا» / "our team has been notified" is shown unconditionally, but `isSentryEnabled` (lib/observability/config.ts:95-97) returns false in a test runner, without a DSN, and in development without `EXPO_PUBLIC_SENTRY_DEV=1`. Production builds have a default DSN (config.ts:15-19), so the sentence is true where customers see it.
- Evidence: lines quoted.
- How to reproduce or confirm: read the two files; no runtime needed.
- Impact: none for customers; misleading only in development.
- Confidence: confirmed.
- Suggested fix: none needed; optionally soften the copy.
- Live step implied: none.

### F-MUI-02-009 Dead imports and unused style-factory parameters

- Severity: info
- Aspect: dead code
- Where: apps/mobile/src/components/LocationPickerMap.web.tsx:17 (`color` imported, never read; the file uses `colors` from `useThemeColors`); apps/mobile/src/components/Price.tsx:46; apps/mobile/src/components/Screen.tsx:30; apps/mobile/src/components/StateViews.tsx:99 (each `makeStyles((colors) => …)` never reads `colors`)
- Effective: no
- What is wrong: unused identifiers. The unused `color` import in a component is the pattern the palette guard exists to catch; it is harmless only because the token is never read.
- Evidence: `grep -n "\bcolor\b"` on LocationPickerMap.web.tsx shows the import at line 17 and only `colors.` reads afterwards.
- How to reproduce or confirm: `tsc --noUnusedLocals` or eslint `no-unused-vars` on these files.
- Impact: none.
- Confidence: confirmed.
- Suggested fix: remove them.
- Live step implied: none.
