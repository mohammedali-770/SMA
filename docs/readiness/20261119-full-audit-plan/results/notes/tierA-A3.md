# A3

## Files read

All read whole unless stated. Worktree is the audit baseline; no mismatch noticed.

- `src/components/StaffMfaGate.tsx` (314) — findings. TOTP enrol/challenge gate in front of the admin/accountant console. Checked the AAL read, the revalidate-on-auth-event path (a thrown read leaves the console up, correct), the enrol/verify sequence, the QR data URI (SVG in an `<img>`, inert) and that the gate is a UI explanation only: the boundary is `is_admin()`/`is_staff()` (role AND AAL2) in `supabase/migrations/*_staff_mfa_aal2.sql:90-100`.
- `src/context/AppContext.tsx` (1410) — findings. Session bootstrap, data loads, realtime/poll, every admin write. Server enforcement checked for each write (see Cross-references and F-TA3-002/-007): catalog tables `_admin_write` policy `is_admin()` (`*_catalog.sql:122-126`); `app_settings` update policy `is_admin()` (`*_app_settings.sql:42-46`); `admin_set_order_status` gates on `is_admin()`, re-validates the transition table and treats a same-status write as a no-op (`*_loyalty_earn_on_settlement.sql:618-655`); the other RPCs state an `is_admin()` re-check.
- `src/components/AdminDashboard.tsx` (382) — clean. Tab shell. Its three mount-time probes call `operations_health_summary`, `order_integrity_admin_summary`, `operations_alerts_admin_summary`, all `is_staff()`-gated server-side (`*_smart_operations_alerts_digest.sql:816`, `*_order_integrity_watchdog.sql:816`). Accountant hiding of Coupons is UI; the server gate is `coupons_admin_all` / `is_admin()`. Hash tab parsing is a closed whitelist (`adminNav.ts:245`).
- `src/components/AccessNotices.tsx` (159) — clean. Two static notices; the only link is a fixed `/app`; `dataError` rendered as text.
- `src/App.tsx` (214) — clean. Routing by `chooseConsoleAudience`; MFA gate wraps only the admin/accountant audience, ops roles are deliberately outside it (a role-design decision recorded elsewhere, not a defect of this file). Dev-only data console is behind `import.meta.env.DEV`.
- `src/components/admin/view/AdminSidebar.tsx` (490) — clean. Presentation only, no server call.
- `src/lib/staleAssetRecovery.ts` (165) — findings. Reloads the page once per minute on `vite:preloadError`. Fetches only same-origin URLs (checked `failedAssetUrl`).
- `src/legal/main.ts` (207) — clean. Anonymous GET of `legal_documents` with the publishable key; every field written with `textContent`; links are `/legal/<slug>` so no scheme injection; policy `legal_documents_select_public` limits to active rows.
- `vercel.json` (99) — clean. CSP has no `unsafe-inline` for scripts; the single inline-script hash was recomputed from `index.html` and matches. `frame-ancestors 'none'`, HSTS, nosniff present. Static files (`sw.js`, manifest) win over the catch-all rewrite.
- `index.html` (34), `legal.html` (184) — clean. One inline theme script (hash-pinned), none in `legal.html`.
- `public/sw.js` (151) — clean. No `fetch` handler, caches nothing; the push target is parsed and origin-checked, `/app` excluded, every push ends in `showNotification`.
- `public/manifest.webmanifest` (18) — clean. Scope `/` also covers `/app`; harmless, and `sw.js` already filters on it.
- `src/utils/calculations.ts` (469) — clean for security. Date and format helpers, plus the menu CSV importer. The import path is parse-only (no export, so no spreadsheet formula injection here); price and calories are strict regexes. The image URL cell is taken as typed (admin-only, `img-src https:` in CSP). `generateId` (`:48`) builds local keys only; see the answer below.

### The Math.random question

- `src/utils/calculations.ts:48` `generateId`: used only at `:434` and `:444` for the temporary category/product ids of a CSV preview. `productToDbInsert` drops the id (`src/lib/mappers.ts:379-391`) and categories are re-resolved by name (`AppContext.tsx:1226-1233`), so the database assigns the real ids. Not a secret, token or key.
- `AppContext.tsx:976-981`: `crypto.randomUUID()` first, `Date.now()-Math.random()` only if it is missing. The key is the `place_order` idempotency key. The server scopes it per customer: `where customer_id = v_customer and idempotency_key = p_idempotency_key` (`supabase/migrations/*_place_order_variant_availability.sql:187`, `:562`, and every earlier definition). So a guessed key can never return another customer's order. Not a security issue. And `placeOrder` has no caller (F-TA3-008).

## Findings

### F-TA3-001 A failed sign-out call leaves the (AAL2) session stored while the console shows the sign-in screen

- Severity: medium
- Where: `src/lib/api.ts:363`, `src/context/AppContext.tsx:781-787`
- Effective: yes (when the sign-out request fails)
- What is wrong: `auth.signOut()` discards the result of `supabase.auth.signOut()`, and `AppContext.signOut` then calls `resetToGuest()` unconditionally. supabase-js removes the local session only after the server call succeeds, or fails with 401/403/404. Any other failure (offline, timeout, 5xx) returns `{ error }` before the local session is removed.
- Evidence: `api.ts:363` `async signOut() { await supabase.auth.signOut(); },` and `AppContext.tsx:785-786` `await auth.signOut(); resetToGuest();`. In `node_modules/@supabase/auth-js/src/GoTrueClient.ts:3972-3984` the error is returned unless it is a 404/401/403 AuthApiError, and `_removeSession()` at `:3988` is never reached. The client is created with `persistSession: true` (`src/lib/supabase.ts:38`).
- Impact: this console is used on shared branch hardware. A user who taps Sign out during a connectivity blip sees the sign-in form, but the access and refresh tokens stay in `localStorage`. On the next reload `INITIAL_SESSION` restores the session and `bootstrap` reopens the console as that user. The stored token carries `aal2`, so the TOTP gate is skipped as well. The next person on the device gets the previous staff account without a password or code.
- Confidence: confirmed (library source read; the trigger is a failed network call)
- Suggested fix: check the returned error. On failure fall back to a local-scope sign-out, which removes the stored session without the server call. Only show the signed-out state once the stored session is gone. The StaffMfaGate "Sign out" button goes through the same function.

### F-TA3-002 Live-customer switches in Settings save by themselves 600 ms after one change, with no confirmation, and a failed save leaves the screen showing the unsaved value

- Severity: medium
- Where: `src/context/AppContext.tsx:1254-1259`, `:1270-1273`, `:320-342`; caller `src/components/admin/SettingsPanel.tsx:765-766`, `:836-837`
- Effective: yes
- What is wrong: `updateLoyaltySettings` sets local state and queues a debounced direct `app_settings` update. Choosing "Yes (periodic reset)" in the Points Expiry select arms a reset of every customer's points, and "Restrict Points to Pickup Orders" changes live earning rules. Each is one `<select>` change with no confirm step. Nothing on the server checks that the customer-facing terms were updated first. The expiry migration's own header says expiry "cannot be switched on lawfully without updated terms" (`*_loyalty_expiry.sql:62`), and the only server guard is the AAL2 admin policy.
- Evidence: `onChange={(e) => updateLoyaltySettings({ expiryEnabled: e.target.value === 'true' })}` (`SettingsPanel.tsx:766`); `settingsFlushT.current = setTimeout(flushSettings, SETTINGS_FLUSH_MS)` (`:1258`); on a failed write only `setWriteError(...)` (`:341`), and `loyaltySettings` is never rolled back. The panel text does state the true effect ("EVERY customer's points are zeroed on the date below"), so the wording is fine; the missing piece is a deliberate step.
- Impact: a slip, or a keyboard change on a focused select, arms a destructive reset for all customers without the legal notice the project's own record says must come first (reversible by switching it off before the date). Separately, when a save fails (network, or AAL dropped) the banner appears but the control keeps showing the new value, which reads as saved until the next catalog reload.
- Confidence: confirmed
- Suggested fix: put the expiry enable and the other behaviour-changing loyalty switches behind an explicit confirm that restates the effect, and write them through a dedicated RPC instead of the debounced patch. Roll local state back to the server value on a failed flush.

### F-TA3-003 Stale-asset recovery reloads the page without checking connectivity or pending edits

- Severity: low
- Where: `src/lib/staleAssetRecovery.ts:109-116`, `:139-141`; wired at `src/main.tsx:30`
- Effective: yes
- What is wrong: `vite:preloadError` fires for any failed dynamic import, including a plain network failure. The handler refetches, waits at most 4 s, then calls `reload()` whether or not any refetch succeeded.
- Evidence: `await Promise.race([Promise.allSettled(refetches), timeout]); deps.reload();` (`:114-115`). `AdminDashboard.tsx:276-278` tells an offline operator "Do not reload the page — wait for the connection to return", and the page itself caches nothing (`sw.js` has no fetch handler).
- Impact: with the connection down, opening a not-yet-loaded lazy chunk (the lazy imports are `AdminDashboard`, `OpsConsole` and the modals) reloads into the browser's offline error page, which is the state the notice warns against. A settings edit made in the last 600 ms is also lost, because the debounced write is flushed on React unmount, not on a reload. The once-a-minute guard bounds it. Narrow in practice.
- Confidence: likely
- Suggested fix: skip the reload when `navigator.onLine === false` or when every refetch failed; flush pending settings before reloading.

### F-TA3-004 The MFA gate offers enrolment when the assurance read merely fails, and does not re-check for a verified factor before enrolling another

- Severity: low
- Where: `src/components/StaffMfaGate.tsx:61-65`, `:141-173`
- Effective: unknown
- What is wrong: if `inspect()` throws (network, auth lock), the gate sets `needs_enrollment` and shows "Authenticator setup required" to an administrator who already has a verified factor. `beginEnrollment` removes unverified factors only and then calls `mfa.enroll`, with no check that a verified factor now exists.
- Evidence: `setError(...); setMode('needs_enrollment');` (`:63-64`); `for (const factor of factors.data.totp.filter((f) => f.status !== 'verified'))` then `mfa.enroll` (`:148-153`).
- Impact: a second TOTP factor can be created from an AAL1 session in the same UI path. Whether Supabase Auth allows that depends on hosted Auth settings that are not in the repository: `supabase/config.toml` has no `[auth.mfa]` section and no test covers it. If the hosted service allows it, a holder of a staff password alone could enrol their own authenticator and reach AAL2, and the whole second-factor control would be moot. If the service refuses it, the effect is only a misleading screen after a network error.
- Confidence: suspected
- Suggested fix: after a failed read show a retry, not enrolment; in `beginEnrollment` refuse when a verified factor exists. Confirm the hosted Auth behaviour (cross-reference below).

### F-TA3-005 The staff console and the customer web app share one origin, and so one stored session

- Severity: low
- Where: `src/components/AccessNotices.tsx:11-22` (states it), `vercel.json` rewrites for `/app`, `src/lib/supabase.ts:38`
- Effective: yes (architecture)
- What is wrong: `/` (console) and `/app` (customer export) are the same origin, so they share the same `localStorage` key and one cross-tab session. Script injection in any page on that origin can read an admin's refresh token, which the AAL2 gate does not protect.
- Evidence: `AccessNotices.tsx:11-14` "supabase-js derives the same `localStorage` key for both, so ONE session is shared". The CSP keeps scripts to `'self'` plus one hash, which is the real mitigation.
- Impact: the customer bundle takes customer-supplied and admin-supplied text (names, notes, banners, links). One injection bug there becomes a staff-session theft, not just a customer one.
- Confidence: likely
- Suggested fix: serve the console on its own origin, or keep the CSP strict and review the customer app's rendering of data and URLs as a staff-session risk.

### F-TA3-006 Bootstrap and the data load have no cancellation token, unlike the mobile app's `fetchSeq`

- Severity: low
- Where: `src/context/AppContext.tsx:560-592`, `:493-544`, `:546-557`
- Effective: unknown
- What is wrong: `bootstrap`/`loadEverything` continue after sign-out; `resetToGuest` does not stop them, and role-dependent fetches read `currentUserRef.current` live (`:424`).
- Evidence: the mobile equivalent guards this (`apps/mobile/src/store/AuthProvider.tsx:132`, `fetchSeq.current += 1`); nothing like it exists here.
- Impact: a load that resolves after a sign-out, or after a different user signs in, can write the previous user's catalog, orders and profile into state. The consoles that render orders are admin-only, and a different user signing in reloads everything, so the visible effect is small and short.
- Confidence: suspected
- Suggested fix: a generation counter checked before each state write, bumped by `resetToGuest`.

### F-TA3-007 A successful status change is shown as failed when the follow-up refresh fails

- Severity: low
- Where: `src/context/AppContext.tsx:1058-1066`
- Effective: yes
- What is wrong: `setStatus` and `pollRecentOrders` share one `try`. If the write succeeds and the refresh throws, the catch restores the old status locally and shows "Save failed".
- Evidence: `await ordersApi.setStatus(orderId, status); await pollRecentOrders();` then `setOrders(... status: previousStatus)` in the catch.
- Impact: the screen disagrees with the database until the next poll, and staff may press the button again. That is harmless, because the server treats a same-status call as a no-op (`*_loyalty_earn_on_settlement.sql:636-638`) and push is idempotent per order and status.
- Confidence: confirmed
- Suggested fix: roll back only when `setStatus` itself fails; treat a refresh failure separately.

### F-TA3-008 Dead `placeOrder` in the admin context would create a duplicate order if a post-success read failed

- Severity: info
- Where: `src/context/AppContext.tsx:945-1027`
- Effective: no (no caller anywhere)
- What is wrong: after `ordersApi.place` succeeds the idempotency key is cleared (`:995`); if the following refetch or profile read throws, the catch returns `success: false` with the cart intact, so a retry makes a second order under a fresh key.
- Evidence: `grep placeOrder` finds only the definition and the context export. The customer flow lives in `apps/mobile`.
- Impact: none today. Customer checkout code is also carried in the staff bundle for no reason.
- Confidence: confirmed
- Suggested fix: delete it. Check the mobile `CheckoutScreen.placeOrder` for the same shape (cross-reference).

## Cross-references

- Mobile sign-out has the same pattern (`apps/mobile/src/services/api.ts:93-95`, `apps/mobile/src/store/AuthProvider.tsx:149-157`): result ignored, UI cleared unconditionally. Whoever owns the mobile auth files should apply F-TA3-001 there; on a customer phone it matters less.
- Hosted Supabase Auth: can an AAL1 session that already holds a verified TOTP factor enrol another? This needs the dashboard or a test, not repo reading (F-TA3-004).
- `apps/mobile` `CheckoutScreen.placeOrder`: confirm a read failure after a committed `place_order` cannot be reported as a failed checkout with the key discarded (F-TA3-008).
- `SettingsPanel.tsx`: other debounced controls routed through `updateBrandSettings`/`updateLoyaltySettings` (pickup-only, points rate, enable) share F-TA3-002; the panel owner should review each for a confirm.
- Loyalty expiry: the project's own record says terms and notice must precede enabling; no server precondition exists (F-TA3-002).
- Menu CSV import publishes every row as active with no draft state and takes `image_url` unvalidated (`calculations.ts:422-446`, `MenuManagementPanel.tsx:303`); owner of that panel should confirm the preview step is mandatory.
