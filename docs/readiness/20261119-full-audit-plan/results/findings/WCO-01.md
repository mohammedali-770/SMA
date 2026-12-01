# WCO-01 findings: console shell, dashboard frame, sign-in, notices, map search, error boundary, Price tests

Package files (pinned commit `fe53628`): `src/App.test.tsx`, `src/App.tsx`, `src/components/AccessNotices.tsx`, `AdminDashboard.tsx`, `AppearanceToggle.tsx`, `AuthScreen.test.tsx`, `AuthScreen.tsx`, `DatabasePlayground.tsx`, `MapSearchBox.tsx`, `ObservabilityErrorBoundary.test.tsx`, `ObservabilityErrorBoundary.tsx`, `Price.contract.test.tsx`, `Price.test.tsx`. Every file was read in full, line 1 to last.

Current tree (`50a2241`, `auditcur3`), compared with `cmp -s`: identical for `AccessNotices.tsx`, `AuthScreen.test.tsx`, `MapSearchBox.tsx`, `ObservabilityErrorBoundary.tsx`, its test, both Price tests and `Price.tsx`. Changed: `App.tsx` and `AppearanceToggle.tsx` (shell language, F-X14-001/002), `AdminDashboard.tsx` (one import at `:31` and the account-deletion review panel inside the health tab, `:354-361`), `AuthScreen.tsx` and `DatabasePlayground.tsx` (status inks only), `App.test.tsx`.

Execution: the five test files were run in a scratch copy of the tree outside the repository (vitest 4.1.12, jsdom): 5 files, 42 tests, all pass. Four mutants were run in that copy; three survived (F-WCO-01-004). The local Postgres template was not needed: the only SQL claim used here (the coupons policy) is read from the migration file. Nothing in the pinned worktree was edited.

## Summary

| ID  | Severity | Title                                                                                                     | Effective today |
| --- | -------- | --------------------------------------------------------------------------------------------------------- | --------------- |
| 001 | low      | An accountant restored to `#coupons` gets a blank dashboard pane; the tab-reset effect skips coupons      | yes             |
| 002 | low      | Map search reports a refused key, quota or server error as "No results"; an aborted search hides the spinner | yes          |
| 003 | low      | Map search comment says Mapbox is biased to Saudi Arabia "without hard-restricting"; `country=sa` restricts | yes           |
| 004 | low      | Three tests cannot fail on the property they are named for (glyph position, capture once, trimmed email)  | yes             |
| 005 | low      | No render test for the dashboard's tab gating and hash routing, nor for the map search box                | yes             |
| 006 | low      | DEV-only "emulated" database console shows real loaded data, including phones and addresses, under false labels | yes (DEV only) |
| 007 | low      | Console frame English-only (header, loaders, errors, Sign out, theme toggle); Sign out unnamed under 640px | no              |
| 008 | low      | Error fallback always says the team was notified and no data was lost; retry remounts the whole app      | yes             |
| 009 | info     | Dashboard copy and comments: raw role id in the header, stale tab comments, a dated subtitle              | yes             |
| 010 | info     | Removing the Create Account tab does not close email sign-up at the Auth API; that is dashboard state     | unknown         |

No critical or high finding.

### F-WCO-01-001 An accountant restored to `#coupons` gets a blank dashboard pane; the tab-reset effect skips coupons

- Severity: low
- Aspect: correctness, authorization (console UI)
- Where: `src/components/AdminDashboard.tsx:66-68` (hash-seeded `activeTab`), `:82-93` (hashchange listener), `:196-206` (reset effect), `:300` (sidebar visibility), `:343-345` (coupons panel)
- Effective: yes
- What is wrong: `activeTab` is seeded from the URL hash and follows `hashchange`. `parseTabFromHash` accepts every known tab including `coupons` (`src/components/admin/view/adminNav.ts:245-249`). For an accountant the coupons item is hidden (`:300` `coupons: !isAccountant`) and its panel is not rendered (`:343` `activeTab === 'coupons' && !isAccountant`), but the effect that returns a hidden tab to Stats covers only `health`, `alerts` and `integrity` (`:197-205`). An accountant whose URL carries `#coupons` (a link from an admin, a shared bookmark, a hand-edited hash) therefore sees an empty viewport with no sidebar item highlighted and no message.
- Evidence: `:343` `{activeTab === 'coupons' && !isAccountant && (`; `:197-205` contains three `if (activeTab === '…' && !…Visible …) setActiveTab('stats')` arms and none for `coupons`. Server side is correct: `supabase/migrations/2026-07-07-1204 …_coupons.sql:36-38` `create policy coupons_admin_all … using (public.is_admin())`, the table's only policy (grep for `policy` over migrations naming `coupons` returns this one; the same grep finds it, so it is a known positive).
- How to reproduce or confirm: sign in to a local console as an accountant at `/#coupons`; the pane is blank. Or render `AdminDashboard` with a mocked context, role `accountant`, `window.location.hash = '#coupons'`.
- Impact: an accountant sees a blank screen and may read it as a broken console. No data is exposed: the server refuses the table and the panel does not mount.
- Confidence: confirmed by reading the four sites; not executed.
- Suggested fix: treat `coupons && isAccountant` like the capability-gated tabs in the reset effect, or derive visibility in one place for both the sidebar and the reset.
- Live step implied: none (console deploy only).
- Fixed since the pinned commit: no (current `src/components/AdminDashboard.tsx:197-207` still has the three arms only; `:344` unchanged).

### F-WCO-01-002 Map search reports a refused key, quota or server error as "No results"; an aborted search hides the spinner

- Severity: low
- Aspect: failure visibility, concurrency
- Where: `src/components/MapSearchBox.tsx:51-67` (Google), `:95-96` (Mapbox), `:117-121` (catch/finally), `:168-172` (empty state)
- Effective: yes
- What is wrong: neither branch checks `res.ok`. A Google `403` (key not allowed for the referrer, API not enabled) or `429` returns a JSON `error` object with no `places`, and a Mapbox `401` returns `{ message }` with no `features`; both map to an empty array, `setOpen(true)`, and the dropdown says "No results" / «لا توجد نتائج». The operator is told the address does not exist when the provider refused the call. Separately, a second search aborts the first (`:41`), and the first's `finally` (`:119-121`) then runs `setLoading(false)` while the second is still in flight, so the spinner disappears early.
- Evidence: `:67` `const data = await res.json();` followed directly by `Array.isArray(data?.places) ? data.places : []`; `:96` `const data = await res.json();` then `Array.isArray(data?.features) ? data.features : []`; `:118` `if ((e as Error).name !== 'AbortError') { setResults([]); setOpen(true); }`; `:119-121` `finally { setLoading(false); }` runs for the aborted call too.
- How to reproduce or confirm: in a local console with a deliberately wrong `VITE_GOOGLE_MAPS_KEY`, search any address: "No results". Not executed here (needs a network call to the provider).
- Impact: an administrator placing a branch or delivery zone, or a web customer using the location picker, cannot tell a misconfigured key from a bad query; a key that lost its referrer allowance would look like an empty map search everywhere.
- Confidence: confirmed by reading; provider error shapes are from provider documentation, not measured.
- Suggested fix: check `res.ok` and show a distinct "search unavailable" state; clear `loading` only when the controller that finishes is the current one.
- Live step implied: none.
- Fixed since the pinned commit: no (file byte-identical in the current tree; same lines).

### F-WCO-01-003 Map search comment says Mapbox is biased to Saudi Arabia "without hard-restricting"; `country=sa` restricts

- Severity: low
- Aspect: truth of comments, correctness
- Where: `src/components/MapSearchBox.tsx:21-25` (header), `:91-94`
- Effective: yes
- What is wrong: the comment says the query is biased "without hard-restricting, so branches outside KSA still resolve", and sets `country=sa`. In the Mapbox Geocoding API the `country` parameter limits results to the listed countries; only `proximity` biases. The Google branch does bias only (`regionCode` and `locationBias`, `:62-64`), so the two providers behave differently for the same input while the header says both are "biased toward Saudi Arabia".
- Evidence: `:91-93` `// Bias toward Saudi Arabia and the default centre without hard-restricting, // so branches outside KSA still resolve.` / `url.searchParams.set('country', 'sa');`.
- How to reproduce or confirm: with the Mapbox provider configured locally, search a well-known address outside Saudi Arabia; nothing returns, while Google returns it.
- Impact: small today (branches are in Saudi Arabia), but the comment states the opposite of the behaviour.
- Confidence: likely; rests on the Mapbox documentation for `country`, not fetched or executed in this session.
- Suggested fix: either drop `country` and rely on `proximity`, or correct the comment to say results are restricted.
- Live step implied: none.
- Fixed since the pinned commit: no (current `src/components/MapSearchBox.tsx:91-93`).

### F-WCO-01-004 Three tests cannot fail on the property they are named for

- Severity: low
- Aspect: tests
- Where: `src/components/Price.contract.test.tsx:77-85`; `src/components/ObservabilityErrorBoundary.test.tsx:44-56`; `src/components/AuthScreen.test.tsx:58-64`
- Effective: yes
- What is wrong: (a) "puts the SAMA glyph before the digits" checks that an `svg` exists and that `textContent` starts with `93`; an `svg` contributes no text, so the glyph's position is never tested. (b) "captures a render error once" asserts `toHaveBeenCalled()` and that the first call passed `false`; it never asserts a second capture is refused. (c) "signs in with the trimmed email" types `'  staff@example.test '` into an `input type="email"`, whose value jsdom sanitizes by stripping surrounding whitespace, so the component's own `.trim()` is never exercised.
- Evidence: mutants run in a scratch copy of the tree, outside the repository: moving `<SaudiRiyalSymbol title="" />` after `{value}` in `Price.tsx:48-49` gave "Tests 19 passed (19)" across both Price files; replacing `this.captured = true;` at `ObservabilityErrorBoundary.tsx:33` with a comment gave "Tests 4 passed (4)"; changing `signIn(email.trim(), password)` to `signIn(email, password)` at `AuthScreen.tsx:41` gave "Tests 7 passed (7)". A fourth mutant, sending the account-loading error arm of `App.tsx:185` to `DataErrorPanel`, was killed ("1 failed | 11 passed"), so the harness does detect breaks.
- How to reproduce or confirm: apply each mutant in a scratch copy and run `npx vitest run <test file>`.
- Impact: the right-to-left glyph placement (the property `Price.tsx:2-3` exists for) and the boundary's no-capture-loop guarantee can regress with these suites green. The trim case is harmless in browsers, which sanitize email values the same way.
- Confidence: confirmed (executed).
- Suggested fix: assert the svg's position among the span's child nodes; render a second failure after retry and assert the third argument is `true`; drive the trimmed-email case through a `type="text"` fixture or delete the test name's claim.
- Live step implied: none.
- Fixed since the pinned commit: no (all three test files and the three components are byte-identical in the current tree).

### F-WCO-01-005 No render test for the dashboard's tab gating and hash routing, nor for the map search box

- Severity: low
- Aspect: tests
- Where: `src/components/AdminDashboard.tsx:54-382`; `src/components/MapSearchBox.tsx:29-191`
- Effective: yes
- What is wrong: no test renders `AdminDashboard`. A search of `src` test files for `AdminDashboard` finds only asset-name fixtures (`src/lib/vercelConfig.test.ts:57`, `src/lib/staleAssetRecovery.test.ts:15`) and a source-text wiring check (`src/lib/documentLang.test.ts:61-62`). The hash routing, the capability-reset effect, the coupons role gate (F-WCO-01-001), the health badge poll and `isAdmin={canTriage}` on the alerts panel are untested as behaviour. No test file under `src` or `apps` mentions `MapSearchBox` (the same search finds `AdminDashboard` above, so the term set was proven on a positive).
- Evidence: `grep -rln "AdminDashboard" src --include=*.test.*` printed the three files above; `grep -rln "MapSearchBox" src apps --include=*.test.*` printed nothing.
- How to reproduce or confirm: the two greps.
- Impact: role-dependent console behaviour can change without a failing test; the server checks remain the boundary.
- Confidence: confirmed.
- Suggested fix: a jsdom test of `AdminDashboard` per role (admin, accountant) covering the hash seed and each gated tab; a `MapSearchBox` test with `fetch` stubbed for ok, error and abort.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-WCO-01-006 DEV-only "emulated" database console shows real loaded data, including phones and addresses, under false labels

- Severity: low
- Aspect: dead code, truth of names, data
- Where: `src/components/DatabasePlayground.tsx:11-29`, `:41-42`, `:69-77`, `:228-241`, `:263-266`; gated at `src/App.tsx:116-117`
- Effective: yes in a development build only (`showDbConsole = isAdmin && import.meta.env.DEV`); never rendered in production
- What is wrong: the component is the prototype's emulator panel. It is titled "SUPABASE DATABASE CONSOLE (EMULATED)" and shows a fake connection string with a password-shaped segment (`postgresql://postgres:spicymeal-db@localhost:5432/main`), a fixed "Row Fetch Time: 0.001s" and fixed RLS prose ("UPDATE is restricted to role = 'admin'", "Admin bypassing overrides RLS"). None of it is emulated: the rows are the live AppContext collections, so in a dev build pointed at a real project it lists customer names, phone numbers (`:232`) and addresses (`:224-225`), and the RLS prose does not describe the real policies (writes are gated on `is_admin()`, role and AAL2; nothing "bypasses" RLS for an admin). `CLAUDE.md` §14 names the prototype emulator described as current as stale material.
- Evidence: quoted lines above; `App.tsx:117` `const showDbConsole = isAdmin && import.meta.env.DEV;`.
- How to reproduce or confirm: `npm run dev`, sign in as an admin; the panel appears under the dashboard.
- Impact: a developer misreads both the data source and the access model; personal data shown on screen during development. Whether the lazily imported chunk is still emitted in the production bundle is unknown (no build was run).
- Confidence: confirmed by reading.
- Suggested fix: delete the component, or relabel it truthfully and drop the RLS prose and fake connection details.
- Live step implied: none.
- Fixed since the pinned commit: no (current `src/components/DatabasePlayground.tsx:41-42`, `:75`; only status ink classes changed).

### F-WCO-01-007 Console frame English-only; Sign out unnamed under 640px; low-contrast danger ink

- Severity: low
- Aspect: i18n, accessibility
- Where: `src/App.tsx:27-38`, `:40-76`, `:78-112`, `:159-185`; `src/components/AppearanceToggle.tsx:10-18`
- Effective: no (fixed in the current tree)
- What is wrong: at the pinned commit the frame around every console was English whatever the surface: "Loading…", "Starting…", "Loading branch data…", "Couldn't load your data", "Retry", "Save failed", "Dismiss", "Sign out", and the theme toggle's accessible name. The ops consoles default to Arabic for cashiers, so the controls needed when something fails were in the other language. The Sign out text is `hidden sm:inline` (`:70`) with no `aria-label`, so below 640px the button had no accessible name. The save-failure banner set `text-danger-ds` text on `bg-danger-tint` (`:100-106`), the status-ink pair later replaced. The header role label is the raw role id capitalised (`:49`), for example "Branch_staff".
- Evidence: the quoted literals at `App.tsx:29`, `:36`, `:70`, `:83`, `:89`, `:103`, `:106`, `:159`, `:171`, `:180`, `:185`; `AppearanceToggle.tsx:17` `` aria-label={`Appearance: ${label}. Activate to change.`} ``. Already recorded cross-cuttingly as F-X14-001 and F-X14-002.
- How to reproduce or confirm: at the pinned commit, open the ops console in Arabic with a failing load; the panel and Sign out are English.
- Impact: a cashier who reads only Arabic meets English at the error and sign-out moments; screen-reader users on phones met an unnamed button.
- Confidence: confirmed.
- Suggested fix: done in the current tree.
- Live step implied: none.
- Fixed since the pinned commit: yes (current `src/App.tsx:40-48` `useShellLang`, `:51-57` `ROLE_KEYS`, `:107` Sign out `aria-label`, `:142-148` `text-danger-ink`; `src/components/AppearanceToggle.tsx:9-25` takes `lang`).

### F-WCO-01-008 Error fallback always says the team was notified and no data was lost; retry remounts the whole app

- Severity: low
- Aspect: truth of comments and copy, failure
- Where: `src/components/ObservabilityErrorBoundary.tsx:31-40`, `:52-57`; mounted at `src/main.tsx:34-36` around the entire app
- Effective: yes
- What is wrong: the fallback states, in both languages, "Our team has been notified automatically — no data was lost." Neither part is conditional. `captureWebRenderError` returns `true` and the copy shows whether or not Sentry is initialised (`apps/mobile/src/lib/observability/webCore.ts:261-276` calls `Sentry.captureException` without checking initialisation), and `beforeSend` drops events it classifies as expected (`webCore.ts:145-150`). "No data was lost" is not knowable: the boundary sits above `AppProvider`, so any unsaved input (a branch edit in progress, a typed broadcast or legal text) is destroyed by the crash and by "Try again", which remounts the whole tree.
- Evidence: `:53` `Our team has been notified automatically — no data was lost.`; `:56` the Arabic equivalent; `:37-40` `retry` resets state, rendering `this.props.children` afresh.
- How to reproduce or confirm: throw from any panel in a local dev build without `VITE_SENTRY_DEV=1`; the fallback claims notification although Sentry is disabled.
- Impact: an operator may assume a half-finished change survived and not re-enter it.
- Confidence: confirmed by reading; whether Production always has a DSN is outside this package.
- Suggested fix: say that unsaved changes may have been lost and drop or condition the notification sentence.
- Live step implied: none.
- Fixed since the pinned commit: no (file byte-identical in the current tree).

### F-WCO-01-009 Dashboard copy and comments: raw role id in the header, stale tab comments, a dated subtitle

- Severity: info
- Aspect: truth of comments, i18n
- Where: `src/components/AdminDashboard.tsx:232-236`, `:312-328`, `:370`
- Effective: yes
- What is wrong: the dashboard header shows `(${currentUser.role})`, the raw database role id (`:236`), the same defect the shell fixed for its own header. Tab comments carry prototype numbering and wording ("LIVE ORDERS STEAM", "PHASE 8 NEW FEATURE", "TAB 7: SYSTEM SETTINGS (brand, payment methods, maps, loyalty)"). The English subtitle "Real-time synchronization console connected to live Fast-Food branches" (`:234`) is placeholder copy.
- Evidence: the quoted lines.
- How to reproduce or confirm: read the lines.
- Impact: cosmetic.
- Confidence: confirmed.
- Suggested fix: map role ids to labels as `App.tsx` now does; prune the stale comments.
- Live step implied: none.
- Fixed since the pinned commit: partly (the shell header in current `src/App.tsx:83-87` maps roles; the dashboard's `roleValue` at current `src/components/AdminDashboard.tsx:237` is unchanged).

### F-WCO-01-010 Removing the Create Account tab does not close email sign-up at the Auth API; that is dashboard state

- Severity: info
- Aspect: authorization, truth of comments
- Where: `src/components/AuthScreen.tsx:12-25`; `src/components/AuthScreen.test.tsx:105-113`
- Effective: unknown
- What is wrong: the comment and the source-guard test establish that the console no longer offers sign-up. Anyone holding the public key can still call GoTrue's sign-up endpoint directly unless email sign-up is disabled in the Supabase Auth settings, which are not in source: `supabase/config.toml` has no `[auth]` section (grep for `auth` in it finds only comment lines and `[functions.auth-send-sms-whatsapp]`, so the search does match text). The comment rightly names the server control, the `phone_verified` refusal in `supabase/migrations/2026-10-05-1200 …_server_input_bounds.sql:471-477`, which is what actually closes S02#1 for orders.
- Evidence: `AuthScreen.tsx:21-24` "The server now refuses an order from an account without a verified phone (the 2026-10-05 migration), and this screen no longer offers the account."
- How to reproduce or confirm: read-only check of the project's Auth settings in the dashboard (an owner read, not done here).
- Impact: an email account made through the API cannot place an order, by the server rule; it can still exist and receive whatever `authenticated` may read.
- Confidence: suspected; settled by reading the Auth provider setting.
- Suggested fix: confirm email sign-up is disabled in Auth settings and record that in the owning document.
- Live step implied: a read of dashboard state; any change is an owner action (Auth configuration, `CLAUDE.md` §5).
- Fixed since the pinned commit: no (files unchanged apart from the ink class at current `src/components/AuthScreen.tsx:105`).
