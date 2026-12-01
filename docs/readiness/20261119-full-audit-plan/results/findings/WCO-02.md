# WCO-02 findings: console shared components (Price, riyal symbol, MFA gate, theme, map picker) and the AppContext unit tests

Package files (pinned commit `fe53628`): `src/components/Price.tsx`, `src/components/PriceMigration.test.tsx`, `src/components/SaudiRiyalSymbol.tsx`, `src/components/StaffMfaGate.tsx`, `src/components/StaffMfaGate.test.tsx`, `src/components/ThemeProvider.tsx`, `src/components/mobile/LocationPicker.tsx`, `src/context/AppContext.test.ts`.

Current tree (`50a2241`, `auditcur3`): all eight files are byte-identical to the pinned commit (`diff` printed nothing), and so are `src/lib/map.ts` and `src/lib/theme.ts`. Every finding below is therefore still present today.

What was executed, all locally and outside the repository: (1) a scratch HTML page in headless Chrome that loads `node_modules/mapbox-gl/dist/mapbox-gl.js` and constructs a map with an empty token (F-001); (2) a Playwright page in headless Chrome that renders the exact markup `Price` produces and reads the accessibility tree (F-002); (3) one read of the upstream Supabase Auth source on GitHub (F-004). Vitest was not run, because it writes a cache under `node_modules`. The local database was not needed; nothing in this package reaches SQL directly.

## Summary

| ID  | Severity | Title                                                                                                     | Effective today |
| --- | -------- | --------------------------------------------------------------------------------------------------------- | --------------- |
| 001 | medium   | The branch map picker builds a Mapbox map even under the Google provider, and with no Mapbox token that throws | unknown         |
| 002 | low      | `Price`'s spoken label is on a generic span, which is not exposed; the riyal SVG is exposed as an unnamed image | yes             |
| 003 | low      | Enter in the MFA code field ignores the busy guard, so a double press runs two challenge/verify sequences | yes             |
| 004 | low      | A failed assurance read on mount offers enrolment instead of a retry                                       | yes             |
| 005 | low      | The theme preference has no test, and `index.html` holds an unpinned copy of its storage key and rule      | yes             |
| 006 | low      | The client and server order-status ladders are kept equal by a comment, not by a test                    | yes             |
| 007 | info     | `SaudiRiyalSymbol.tsx` is a compressed file, and its header states a height the code does not use          | yes             |

No critical or high finding.

### F-WCO-02-001 The branch map picker builds a Mapbox map even under the Google provider, and with no Mapbox token that throws

- Severity: medium
- Aspect: correctness, failure, tests, truth of comments
- Where: `src/components/mobile/LocationPicker.tsx:61-105` (the Mapbox `useEffect` in `LocationPicker`); `:17-23` (header); caller `src/components/admin/BranchEditModal.tsx:18-19`, `:182-184`
- Effective: unknown. It depends on the Vercel build variables, which are dashboard state and were not read. The repository documents the failing configuration as the production one.
- Fixed since the pinned commit: no. `auditcur3/src/components/mobile/LocationPicker.tsx:61-63` is the same code, and `auditcur3/src/components/admin/BranchEditModal.tsx:183` still renders it.
- What is wrong: the component has two map effects. The Google one is guarded by the provider (`:33` `if (mapConfig.provider !== 'google' || !mapConfig.isConfigured || !container.current) return;`). The Mapbox one is not: `:62` `if (!mapConfig.isConfigured || !container.current) return;`. Under the Google provider, `isConfigured` is true when the Google key is set (`src/lib/map.ts:30` `isConfigured: provider === 'mapbox' ? (...) : Boolean(googleKey)`). So the Mapbox effect also runs. It sets `mapboxgl.accessToken = mapConfig.publicToken` (`:63`), which is `''` when no Mapbox token exists (`map.ts:15`), and calls `new mapboxgl.Map({ style: mapConfig.styleUrl, ... })` (`:72-80`) on the same container the Google map uses. mapbox-gl 3.25.0 throws synchronously in that constructor when the token is empty. The throw leaves the effect, so React passes it to the nearest error boundary, which is the root `ObservabilityErrorBoundary` (`src/main.tsx:34`). If a Mapbox token is set as well, nothing throws, but two maps are drawn into one `div` and both are billed. The sibling component already has the right guard: `src/components/admin/DeliveryZoneModal.tsx:120` `if (mapConfig.provider !== 'mapbox' || !mapConfig.isConfigured || !mapContainer.current) return;`. The header calls this a "Customer delivery-location picker"; its only caller is the admin branch editor.
- Evidence: the documented production setup is Google with no Mapbox token. `.env.example:26-29` says "The current provider is Google (docs/MAPS.md) ... src/lib/map.ts falls back to mapbox, which has no token configured", and `:33` sets `VITE_MAP_PROVIDER="google"`. `docs/MAPS.md:39-40` says "Mapbox remains supported in the code as an alternative but is not configured". The throw was measured: a scratch page loading the package's own `mapbox-gl.js` and running `mapboxgl.accessToken=''; new mapboxgl.Map({container:'c',style:'mapbox://styles/mapbox/streets-v12',...})` in `google-chrome --headless=new` (SwiftShader WebGL) printed `THREW: An API access token is required to use Mapbox GL. ... version=3.25.0`. The bundle shows the path: `loadURL(e,t={}){...e=this.map._requestManager.normalizeStyleURL(e,t.accessToken)...` and `_makeAPIURL` has `if(!t)throw new Error("An API access token is required to use Mapbox GL. ...")`. The search for a provider guard (`provider !== 'mapbox'`) found the known positive in `DeliveryZoneModal.tsx:120` and nothing in `LocationPicker.tsx`. No test renders `LocationPicker` with a configured map: `grep -n "LocationPicker\|mapbox" src/components/admin/BranchEditModal.test.tsx` returns nothing, and in tests `isConfigured` is false, so only the setup hint at `:123-130` is reached.
- How to reproduce or confirm: local only. Build with `VITE_MAP_PROVIDER=google`, any non-empty `VITE_GOOGLE_MAPS_API_KEY` and no `VITE_MAPBOX_PUBLIC_TOKEN`. Sign in as an administrator, open Branches, and open a branch's edit or view modal. The expected result is the root fallback "Something unexpected went wrong" instead of the modal. This was not run in the full app. Only the library behaviour was run.
- Impact: if production matches its documentation, an administrator or accountant who opens any branch's editor loses the whole console to the error fallback. That blocks map-pin and branch-detail edits through this modal. If production also has a Mapbox token, the picker shows two maps in one box and makes Mapbox requests nobody intended.
- Confidence: likely. The library throw is confirmed and the code path is confirmed by reading. Whether production crashes depends on the Vercel variables. Reading them, or opening a branch editor on the production console, would settle it.
- Suggested fix: guard the Mapbox effect with `mapConfig.provider === 'mapbox'`, as `DeliveryZoneModal` does. Add a render test with a mocked configured provider for each branch. Correct the header.
- Live step implied: none for the fix itself. It reaches production with the next merge (CLAUDE.md §13).

### F-WCO-02-002 `Price`'s spoken label is on a generic span, which is not exposed; the riyal SVG is exposed as an unnamed image

- Severity: low
- Aspect: accessibility, tests, truth of comments
- Where: `src/components/Price.tsx:41-49` (`Price`); `src/components/SaudiRiyalSymbol.tsx:13-16` (`SaudiRiyalSymbol`, `role="img"` `aria-label={title}`); `src/components/PriceMigration.test.tsx:72-76`
- Effective: yes
- Fixed since the pinned commit: no. Both components are identical in `auditcur3`.
- What is wrong: `Price` puts `aria-label={priceAccessibilityLabel(...)}` on a plain `<span>` with no role. In WAI-ARIA 1.2 the `generic` role prohibits naming, so assistive technology is not given that label. Inside the span, `<SaudiRiyalSymbol title="" />` renders `<svg role="img" aria-label="">`, which is an image with no name. So the currency is not spoken, although it is the reason the label exists: `design-system/generated/money.ts` explains that "Screen readers get the amount and the currency spelled out, because the visible mark is an SVG with no text equivalent", and `Price.tsx:26-31` explains that Arabic users should hear «ريال سعودي».
- Evidence: the exact markup was rendered in headless Chrome through Playwright. `ariaSnapshot()` of `<p>Total <span dir="ltr" aria-label="48200.00 ريال سعودي" ...><svg role="img" aria-label="">…</svg>48200.00</span></p>` returned `- paragraph: - text: Total - img - text: "48200.00"`. The label is absent and an unnamed `img` is present. Chrome's raw tree (`Accessibility.getFullAXTree`) does hold `generic "48200.00 ريال سعودي"` and `image ""`. Whether a given screen reader reads a prohibited name varies, which is why this is "likely" rather than confirmed per reader. The test asserts only the attribute: `PriceMigration.test.tsx:75` `expect(el.getAttribute('aria-label')).toBe('48200.00 ريال سعودي');`.
- How to reproduce or confirm: render `<Price amount={48200} lang="ar" />` and inspect the accessibility tree in Chrome DevTools. Or listen with VoiceOver or NVDA in browse mode.
- Impact: screen-reader users of the staff console hear amounts without the currency, and may hear "image" or "graphic" next to every price. The mobile twin (`apps/mobile/src/components/Price.tsx`) is a separate React Native implementation and was not assessed here.
- Confidence: likely. The accessibility tree measurement is confirmed. A test with VoiceOver and NVDA would settle the behaviour of each reader.
- Suggested fix: give the wrapper `role="img"` (or `role="text"`, where supported) so the name is permitted, and mark the inner SVG `aria-hidden="true"` when `title` is empty. Assert the computed accessible name, not the attribute.
- Live step implied: none

### F-WCO-02-003 Enter in the MFA code field ignores the busy guard, so a double press runs two challenge/verify sequences

- Severity: low
- Aspect: concurrency and idempotency, tests
- Where: `src/components/StaffMfaGate.tsx:286` (`onKeyDown`), `:175-212` (`verify`), `:290-295` (the button's guard) — `StaffMfaGate`
- Effective: yes
- Fixed since the pinned commit: no. The file is identical in `auditcur3`.
- What is wrong: the button is disabled while `busy` (`:293` `disabled={busy || code.length !== 6}`). The input's Enter handler calls `verify()` unconditionally (`:286` `onKeyDown={(e) => { if (e.key === 'Enter') void verify(); }}`), and `verify` does not check `busy` before it starts (`:175-186`). Two quick presses of Enter, or Enter followed by a click before the first call sets `busy`, start two `mfa.challenge` and `mfa.verify` sequences for the same code and two `reload()` calls. Whichever finishes second decides what the admin sees. If the second verify is refused, its `setError` lands after the first set `mode='ready'`. The console is then up, and a stale "MFA action failed" error is held in state, ready to show the next time the gate renders.
- Evidence: the quoted lines. No test presses Enter: `grep -n "keyDown\|Enter" src/components/StaffMfaGate.test.tsx` returns nothing, while the same search finds the handler at `StaffMfaGate.tsx:286`.
- How to reproduce or confirm: in a jsdom test, make `mocks.challenge` resolve after a delay, fire `keyDown` with `Enter` twice on the code input, and assert that `challenge` is called once. Today it is called twice.
- Impact: duplicate Auth requests and a duplicate full data reload for an admin. The session is upgraded either way. No escalation.
- Confidence: confirmed (by reading). Auth's answer to the second verify of the same code was not tested.
- Suggested fix: return early from `verify` when `busy`, or keep the in-flight state in a ref.
- Live step implied: none

### F-WCO-02-004 A failed assurance read on mount offers enrolment instead of a retry

- Severity: low
- Aspect: failure, authorization
- Where: `src/components/StaffMfaGate.tsx:59-67` (mount effect), `:141-173` (`beginEnrollment`) — `StaffMfaGate`; `src/components/StaffMfaGate.test.tsx:134-141`
- Effective: yes
- Fixed since the pinned commit: no. Both files are identical in `auditcur3`.
- What is wrong: when `inspect()` throws (a network error, or the auth lock timing out), the gate sets `needs_enrollment` (`:63-64`). An administrator who already has a verified factor is then told "Authenticator setup required" and offered "Set up authenticator", with no retry control. `beginEnrollment` removes only unverified factors and then calls `mfa.enroll` (`:148-153`) without checking for a verified factor first. Tier-A finding F-TA3-004 asked whether this lets someone who holds only a staff password enrol a second factor from an AAL1 session. Upstream Supabase Auth refuses it: its `validateFactors`, called by `enrollTOTPFactor`, contains `if numVerifiedFactors > 0 && session != nil && !session.IsAAL2() {` and returns `NewForbiddenError(apierrors.ErrorCodeInsufficientAAL, "AAL2 required to enroll a new factor")` (`supabase/auth`, `internal/api/mfa.go`, default branch, read 2026-11-25). The defect left is a misleading screen and a dead end: the enrol attempt fails with that error, and the only way out is Sign out.
- Evidence: the quoted lines. The test pins the behaviour: `:134-141` "fails closed when the MFA assurance check errors", which expects the error text and the Sign out button, not a retry.
- How to reproduce or confirm: in the existing test harness, make `getAal` reject once and then resolve `aal1`/`aal2` with a verified factor. The screen offers enrolment, and nothing re-reads the session.
- Impact: after a transient error, an administrator sees an enrolment prompt they do not need, and has to sign out and back in. No bypass, as long as the hosted Auth version matches upstream.
- Confidence: confirmed for the screen. Likely for the Auth refusal: the upstream source was read, but the hosted Auth version was not, and nothing in the repository pins it. A local call against the Auth version the project runs would settle it.
- Suggested fix: on a read error, show "Try again" (re-run `inspect`) rather than enrolment. In `beginEnrollment`, refuse when a verified factor exists.
- Live step implied: none

### F-WCO-02-005 The theme preference has no test, and `index.html` holds an unpinned copy of its storage key and rule

- Severity: low
- Aspect: tests, dead and duplicate code
- Where: `src/components/ThemeProvider.tsx:23-53` (`ThemeProvider`); `src/lib/theme.ts:5`, `:7-9`, `:11-13`, `:35-38`; `index.html:19-28`
- Effective: yes
- Fixed since the pinned commit: no. All three files are identical in `auditcur3`.
- What is wrong: the provider, `resolveTheme`, `nextPreference`, `parsePreference` and the storage helpers have no test. `index.html` repeats the same rule before React mounts, to avoid a flash of the wrong theme: `localStorage.getItem('sm-admin-theme')`, the same three-value parse, the same `system` resolution, and `setAttribute('data-theme', 'dark')`. `src/lib/vercelConfig.test.ts:195-211` pins that script's CSP hash, so editing it without updating `vercel.json` fails. Nothing pins that the two copies agree. A key rename in `theme.ts:5` would pass CI, and every dark-mode user would get a light first paint and then flip to dark.
- Evidence: `grep -rln "ThemeProvider\|sm-admin-theme\|AppearanceToggle\|resolveTheme\|nextPreference" --include=*.test.* src e2e` returns nothing. The same search without the test filter finds `src/lib/theme.ts` and `index.html`, so it does match. `ls src/lib/theme*` lists only `theme.ts`.
- How to reproduce or confirm: change `THEME_STORAGE_KEY` and run the web test suites. Nothing fails.
- Impact: a cosmetic regression (wrong first paint, or a preference that is not remembered) can ship unnoticed. No data or access effect.
- Confidence: confirmed
- Suggested fix: unit-test `lib/theme.ts`, and add a test that reads `index.html` and asserts it uses `THEME_STORAGE_KEY` and the same three values.
- Live step implied: none

### F-WCO-02-006 The client and server order-status ladders are kept equal by a comment, not by a test

- Severity: low
- Aspect: tests, dead and duplicate code
- Where: `src/context/AppContext.test.ts:7-62`; `src/context/AppContext.tsx:256-263` (`ORDER_STATUS_TRANSITIONS`); `supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:640-649` (`public.admin_set_order_status`)
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/context/AppContext.test.ts` is identical.
- What is wrong: the server's case table carries the comment `-- Mirror src/context/AppContext.tsx ORDER_STATUS_TRANSITIONS on the server.`. The two tables are equal today (read side by side: `received → preparing|cancelled`, `preparing → ready|cancelled`, `ready → out_for_delivery|delivered|cancelled`, `out_for_delivery → delivered|cancelled`, both terminals empty). But `AppContext.test.ts` tests only the client table against itself. Its second case builds `valid` from `Object.keys(ORDER_STATUS_TRANSITIONS)`, which the type system already guarantees. No test compares the client table with the SQL. If either side changes alone, the console offers a transition the server refuses with `22023`, or greys out one it would accept. This matters now because F-DBM-12-003 recommends making the `ready` arm depend on the order type on both sides, which is exactly the kind of change that drifts.
- Evidence: `grep -rln "ORDER_STATUS_TRANSITIONS\|canTransitionOrder" src supabase scripts apps` returns two migrations, `AppContext.tsx`, `AppContext.test.ts`, `LiveOrdersPanel.test.tsx` and `OrderReceiptModal.tsx`. None of the tests reads a migration. `AppContext.test.ts:119-126` pins `ORDERS_BUMP_FLOOR_MS` to `3_000`. That is a constant echo, not a behaviour test.
- How to reproduce or confirm: remove `'delivered'` from the client `ready` list. `AppContext.test.ts:26` fails, but no test notices that the server still allows it. Change the SQL instead, and nothing in the web suite fails.
- Impact: a future edit to one side leaves the console and the database disagreeing about allowed status moves. Today there is no defect beyond the type-blind ladder that F-DBM-12-003 already records.
- Confidence: confirmed
- Suggested fix: a source-level parity test that extracts the `case v_order.status` arms from the latest migration that defines `admin_set_order_status` and compares them with `ORDER_STATUS_TRANSITIONS`.
- Live step implied: none

### F-WCO-02-007 `SaudiRiyalSymbol.tsx` is a compressed file, and its header states a height the code does not use

- Severity: info
- Aspect: truth of comments, quality
- Where: `src/components/SaudiRiyalSymbol.tsx:9` (522 characters); `:3-4` versus `:18` — `SaudiRiyalSymbol`
- Effective: yes
- Fixed since the pinned commit: no. The file is identical in `auditcur3`.
- What is wrong: the file is in the ledger's `compressed` kind. Line 9 holds the whole second path on one 522-character line. §2.1 asks that the compression itself be recorded. The path data matches the official asset: the md5 of each path string is identical in `assets/saudi-riyal-symbol.svg`, this file and `apps/mobile/src/components/SaudiRiyalSymbol.tsx`, and the viewBox `0 0 1124.14 1256.39` matches. The header says "`height: 1em` aligns it with the price text", but the style sets `height: '0.92em'` with `verticalAlign: '-0.06em'`.
- Evidence: `awk '{print length($0)}' src/components/SaudiRiyalSymbol.tsx | sort -n | tail -1` printed `522`. `:18` `style={{ height: '0.92em', width: 'auto', ...`.
- How to reproduce or confirm: the commands above.
- Impact: none at run time. A reader trusting the comment mis-sizes a sibling glyph.
- Confidence: confirmed
- Suggested fix: correct the comment. Leave the path data as it is, since it is verbatim data.
- Live step implied: none
