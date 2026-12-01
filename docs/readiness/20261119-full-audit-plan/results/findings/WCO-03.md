# WCO-03 findings: console context, initial load, bundled defaults, design-system tests

Package files (pinned commit `fe53628`): `src/context/AppContext.tsx`, `src/context/consoleLoadWiring.test.ts`, `src/context/staffInitialLoad.test.ts`, `src/context/staffInitialLoad.ts`, `src/data/initialData.ts`, `src/design-system/buttonState.test.ts`, `src/design-system/contrastContract.test.ts`, `src/design-system/fieldState.test.ts`.

Current tree (`50a2241`, `auditcur3`): `consoleLoadWiring.test.ts`, `staffInitialLoad.ts`, `staffInitialLoad.test.ts`, `buttonState.test.ts` and `fieldState.test.ts` are byte-identical (`diff -q` printed nothing). `AppContext.tsx` differs in three places: the integration-save conflict path, `updateProduct` now returns a boolean, and `signOut` no longer shows the guest screen when the server call fails (fixes 002). `initialData.ts` dropped the brand fields that had no column (fixes 007). `contrastContract.test.ts` adds three ink rows to the CSS-mirror check.

What was executed: the four design-system and initial-load test files ran locally through a scratch vitest config whose `cacheDir` is in the scratchpad (5 files, 96 tests, all pass; `money.test.ts` came along by glob). `consoleLoadWiring.test.ts` could not run in this worktree: it imports `LazywaitPanel`, which reaches `apps/mobile` code whose `tsconfig.json` extends `expo/tsconfig.base`, not installed here (environmental, not a product defect). Finding 002 was reproduced with a local auth-js 2.110.0 script and no network. Finding 001 was confirmed in library source and in the effective schema of the local chain, but not against a running Realtime server.

Earlier tiered reads of `AppContext.tsx` (`notes/tierA-A3.md`) recorded F-TA3-001, -002, -006, -007 and -008. Where a finding here is the same defect it says so; 002 and 004 are restated with my own evidence, and F-TA3-002 and -006 are not repeated.

## Summary

| ID  | Severity | Title                                                                                                        | Effective today |
| --- | -------- | ------------------------------------------------------------------------------------------------------------ | --------------- |
| 001 | medium   | The admin live-orders channel keeps its AAL1 token after TOTP, so it gets no events while showing "realtime" | yes             |
| 002 | medium   | A failed sign-out shows the sign-in screen while the (AAL2) session stays stored (same as F-TA3-001)         | no (fixed)      |
| 003 | low      | An old unsettled order that settles drops out of the feed and stays on the board with its stale status       | yes             |
| 004 | low      | A successful status change is rolled back on screen when the follow-up poll fails (same as F-TA3-007)        | yes             |
| 005 | low      | The staff context carries a dead customer cart and checkout surface, and loads a customer's own data for nothing | yes          |
| 006 | low      | Comments say the order merge preserves "the full history the reports need"; nothing does                     | yes             |
| 007 | low      | `initialData.ts` ships placeholder contact numbers and legal text that the Brand tab shows as real           | no (fixed)      |
| 008 | info     | Contrast and button-state tests: hierarchy and alias guards are weaker than their comments, one name contradicts its assertion | yes |
| 009 | low      | `validateShortAddress` rejects Arabic-Indic digits, and no test feeds it non-ASCII input                     | yes             |

No critical or high finding.

### F-WCO-03-001 The admin live-orders channel keeps its AAL1 token after TOTP verification, so it receives no events while reporting "realtime"

- Severity: medium
- Aspect: correctness, authorization, failure, observability
- Where: `src/context/AppContext.tsx:667-775` (admin live-orders effect; channel at `:742-755`, `setMode('realtime')` and `stopFastPoll()` at `:749-750`, 60 s backstop at `:735`); `src/components/StaffMfaGate.tsx:187-205` (verify, then `reload()`); policy `order_change_events_staff_read` (`is_staff()`), `public.is_staff()` and `public.jwt_has_aal2()` (`supabase/migrations/*_staff_mfa_aal2.sql:23-30`, `:38-61`)
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/context/AppContext.tsx:746` (backstop), `:754` (`.channel(\`admin-orders-${currentUser.id}\`)`), `:760` (`setMode('realtime')`) are the same code, `auditcur3/src/components/StaffMfaGate.tsx` has no `setAuth` call, and the lockfile still pins `@supabase/supabase-js` 2.110.0.
- What is wrong: for an admin or accountant, the effect opens the `order_change_events` channel as soon as the profile has loaded, which is while the session is still AAL1, before the TOTP gate. supabase-js passes the SIGNED_IN token to Realtime as a manual token: `if ((event === "TOKEN_REFRESHED" || event === "SIGNED_IN") && this.changedAccessToken !== token) { this.changedAccessToken = token; this.realtime.setAuth(token); }` (`node_modules/@supabase/supabase-js/dist/index.mjs:846-849`). Verifying the TOTP code emits only `MFA_CHALLENGE_VERIFIED` (`node_modules/@supabase/auth-js/dist/module/GoTrueClient.js:4746-4747`), which that handler ignores, and the heartbeat refresh is skipped for a manual token (`node_modules/@supabase/realtime-js/dist/module/RealtimeClient.js:516-519`, `if (!this._isManualToken()) { this.setAuth()...`). The effect's dependencies (`isAuthenticated`, role, id) do not change on verify, so the channel is not re-created either. The channel therefore keeps AAL1 claims, and `order_change_events` is readable only when `is_staff()` is true, which requires `jwt_has_aal2()`. Realtime filters every event out. The channel itself still reaches `SUBSCRIBED`, so the effect reports `realtime` and stops the 12 s fast poll. Only the 60 s backstop and the visibility catch-up remain, until the next `TOKEN_REFRESHED` pushes an AAL2 token. Refocusing the tab does not help: in 2.110.0 `_recoverAndRefresh` emits `SIGNED_IN` only for a proxy user (`GoTrueClient.js` main build `:4022-4030`).
- Evidence: local chain, `select polname, pg_get_expr(polqual, polrelid) from pg_policy where polrelid='public.order_change_events'::regclass` returns `order_change_events_staff_read|is_staff()`; `is_staff()` is `public.current_app_role() in ('admin', 'accountant') and public.jwt_has_aal2()`; the migration's `jwt_has_aal2()` is `select public.aal_claim_satisfies_staff_mfa(auth.jwt() ->> 'aal');` (the harness stubs it to `true`, so the template cannot show the AAL1 case). `grep -rn "MFA_CHALLENGE_VERIFIED\|realtime.setAuth\|setAuth(" src` finds only `StaffMfaGate.tsx:124,127`, which ignore the event; the same search finds the known positive in the library.
- How to reproduce or confirm: against a local Supabase stack with Realtime, sign in to the console as an admin with a fresh password sign-in, complete TOTP, then insert an `order_change_events` row (or place an order). With the defect the board updates only at the next 60 s backstop while the badge says realtime. Then call `supabase.realtime.setAuth(<AAL2 access token>)` in the console and repeat: the update arrives within the 3 s floor.
- Impact: every fresh admin or accountant sign-in. For up to one access-token lifetime after TOTP (the hosted JWT expiry, not in the repository; 3600 s by default), the live board learns of new orders and status changes up to 60 s late, and the mode badge claims realtime, so nobody knows to refresh. Orders still reach the kitchen through the POS; this is the monitoring view. Page reloads with a stored AAL2 session are not affected, because `INITIAL_SESSION` does not set a manual token.
- Confidence: likely. Each link is in source; what would settle it is the reproduction above against a running Realtime server.
- Suggested fix: after a successful verify, push the upgraded token to Realtime (`supabase.realtime.setAuth(session.access_token)`) or re-create the channel; or do not open the channel until the session is AAL2.
- Live step implied: none for the fix itself beyond the normal web deploy on merge (`CLAUDE.md` §13).

### F-WCO-03-002 A failed sign-out shows the sign-in screen while the (AAL2) session stays stored

- Severity: medium
- Aspect: authorization, failure, data
- Where: `src/context/AppContext.tsx:781-787` (`signOut`); `src/lib/api.ts:363` (`async signOut() { await supabase.auth.signOut(); },`)
- Effective: no (fixed); it was effective at the pinned commit
- Fixed since the pinned commit: yes. `auditcur3/src/lib/api.ts:371-374` now throws on the returned error, and `auditcur3/src/context/AppContext.tsx:796-806` catches it, alerts "Could not sign out…" in both languages and returns without calling `resetToGuest()`. The fix cites F-TA3-001, the same defect.
- What is wrong: `auth.signOut()` discarded the result of `supabase.auth.signOut()`, and `AppContext.signOut` then called `resetToGuest()` unconditionally. auth-js removes the stored session only when the logout call succeeds or fails with 401/403/404; any other failure returns before `_removeSession()`.
- Evidence: `node_modules/@supabase/auth-js/dist/module/GoTrueClient.js:3335-3347`. Reproduced locally with a scratch script that builds a `GoTrueClient` over an in-memory storage holding a non-expired session and a `fetch` that fails: output `network signOut error: AuthRetryableFetchError 0 | session still stored: true` and `http500 signOut error: AuthRetryableFetchError 500 | session still stored: true`.
- How to reproduce or confirm: the script above (no network), or in a browser go offline and press Sign out, then reload: the console reopens as the same user, past the TOTP gate.
- Impact: on shared branch hardware, a staff member who signs out during a connectivity blip sees the sign-in form, but the next person to reload gets their account, an admin one at AAL2 included.
- Confidence: confirmed
- Suggested fix: already applied in the current tree. A local-scope sign-out fallback would also clear the device when the server cannot be reached.
- Live step implied: none (the fix shipped with the web build).

### F-WCO-03-003 An old unsettled order that settles drops out of the feed and stays on the board with its stale status

- Severity: low
- Aspect: correctness, state machines
- Where: `src/context/AppContext.tsx:437-453` (`pollRecentOrders`, merge into `prev` then `trimOrderWindow`), `:77-85` (`trimOrderWindow` keeps every unsettled row); server `public.admin_list_orders_with_items` (recent `p_limit` window `union` every row whose status is not delivered or cancelled)
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/context/AppContext.tsx:77` and `:438` are the same code.
- What is wrong: the feed returns the newest 500 orders plus every unsettled order. An unsettled order older than that window is shown because of the second arm. When it settles anywhere other than this tab (another admin, the POS webhook), the next poll no longer returns it, because it is now old and settled. The merge keeps the copy already in `prev`, still unsettled, and `trimOrderWindow` never evicts an unsettled row. It stays on the board in its old status until a full `refreshOrders()` (sign-in, Retry, or `reload()`).
- Evidence: local chain, `pg_get_functiondef` of `admin_list_orders_with_items` shows `where o.id in ( … order by r.created_at desc limit greatest(1, p_limit)) union … where p_limit is null or s.status not in ('delivered', 'cancelled'))`. `AppContext.tsx:443-444` `const byId = new Map<string, Order>(prev.map(...)); for (const o of fresh) byId.set(o.id, o);` keeps rows absent from `fresh`.
- How to reproduce or confirm: unit-level: call the merge with `prev` holding an old `preparing` order and `fresh` without it; it survives. End to end on a local stack: create 501 orders, leave the oldest in `preparing`, open the board, set it `delivered` from a second session, wait for a poll.
- Impact: needs an unsettled order more than 500 orders old, which the code itself calls an operational emergency. The board then shows a finished order as still owed, inviting a second action on it (refused by the server's terminal-state check).
- Confidence: confirmed (code and the effective server definition read)
- Suggested fix: have the poll replace rather than merge rows the server feed is authoritative for, for example drop from `prev` any unsettled id not present in `fresh`.
- Live step implied: none

### F-WCO-03-004 A successful status change is rolled back on screen when the follow-up poll fails

- Severity: low
- Aspect: failure, correctness
- Where: `src/context/AppContext.tsx:1058-1066` (`updateOrderStatus`)
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/context/AppContext.tsx:1072-1086` is the same code. Same defect as F-TA3-007.
- What is wrong: `await ordersApi.setStatus(orderId, status); await pollRecentOrders();` share one `try`. If the write succeeds and the poll throws, the `catch` restores `previousStatus` and sets `writeError`, so the console says the change failed when the database made it. The comment at `:1047-1049` says the rollback restores "the status the row actually had", which is not true on this path.
- Evidence: the quoted lines; `api.ts:983-996` `setStatus` throws only on the RPC error, then fires `push-dispatch`, so the customer is pushed while the console shows failure.
- How to reproduce or confirm: unit test with `setStatus` resolving and `adminListWithItems` rejecting; the order reverts and the banner shows.
- Impact: staff may press again. The server treats a same-status write as a no-op and push is idempotent per order and status, so no duplicate effect; the cost is a confusing screen until the next poll.
- Confidence: confirmed
- Suggested fix: roll back only when `setStatus` rejects; treat a refresh failure as a stale view.
- Live step implied: none

### F-WCO-03-005 The staff context carries a dead customer cart and checkout surface, and loads a signed-in customer's own data for nothing

- Severity: low
- Aspect: dead code, data
- Where: `src/context/AppContext.tsx:138-166` and `:219-220`, `:236-240` (type), `:381-405` (state), `:803-841` (coupon effect and `applyCoupon`), `:865-1027` (cart, addresses, `placeOrder`), `:515-521` (customer arm of `loadEverything`)
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/context/AppContext.tsx:403`, `:405`, `:526` and `:966` are the same code.
- What is wrong: no console component reads `cart`, `addToCart`, `removeFromCart`, `updateCartQuantity`, `clearCart`, `cartTotal`, `cartCount`, `checkoutType`, `selectedAddressId`, `couponCode`, `discountAmount`, `applyCoupon`, `mobileLang`, `addAddress`, `deleteAddress`, `placeOrder`, `selectedPaymentMethod`, `loyaltyPointsRedeemed`, `loyaltyDiscountAmount`, `walletCreditEnabled` or `selectedBranch`. The customer app lives in `apps/mobile`. Meanwhile a customer who signs in to the console is shown only `NonStaffNotice` (`App.tsx`, `chooseConsoleAudience` returns `non-staff`), yet `loadEverything` downloads the catalog, their 500 most recent orders with items and their saved addresses into the page. The dead code also holds a money rule nobody checks: `loyaltyDiscountAmount` uses `loyaltySettings?.discountPerPoint || 0.1`, so a configured 0 would read as 0.10 (`:402`). F-TA3-008 records the `placeOrder` part only.
- Evidence: for each name, `grep -rlw <name> src` over non-test files that call `useApp`, excluding `AppContext.tsx`, returns no file. The same search returns files for `reload`, `signOut` and `ordersLiveMode`, so it finds known positives.
- How to reproduce or confirm: the search above; sign in to the console as a customer on a local stack and watch the network panel.
- Impact: none functional. Unused checkout, coupon and order-placement code ships in the staff bundle, and a customer's own orders and addresses are fetched into a page that never shows them.
- Confidence: confirmed
- Suggested fix: delete the customer surface and make the customer arm of `loadEverything` load nothing.
- Live step implied: none

### F-WCO-03-006 Comments say the order merge preserves "the full history the reports need"; nothing in the code does, and nothing needs it

- Severity: low
- Aspect: truth of comments
- Where: `src/context/AppContext.tsx:431-436` ("Merging (not replacing) preserves the full history the reports need"), `:692-693` ("without truncating the full history the reports read"), `:211-213` (payment settings are "read-only mirrors for the UI")
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/context/AppContext.tsx:214`, `:435` and `:704` carry the same text.
- What is wrong: the same file says at `:412-421` that ReportsPanel and StatsPanel now fetch their own data, and `trimOrderWindow` (`:450`) evicts settled orders beyond 500, so the list is neither full history nor read by the reports. `:211-213` calls the payment settings read-only mirrors, while `updatePaymentSettings` (`:1279-1291`) writes them through `set_payment_settings`.
- Evidence: the quoted lines.
- How to reproduce or confirm: read the lines.
- Impact: a maintainer may keep or "fix" the merge for a reports requirement that no longer exists.
- Confidence: confirmed
- Suggested fix: rewrite the three comments to say what the code does.
- Live step implied: none

### F-WCO-03-007 `initialData.ts` ships placeholder contact numbers and legal text that the Brand tab shows as real values

- Severity: low
- Aspect: data, truth of the UI, dead code
- Where: `src/data/initialData.ts:16-30` (`INITIAL_BRAND_SETTINGS`: `logoUrl`, `vatIncluded`, `supportPhone`, `whatsappNumber`, `privacyPolicyEn/Ar`, `termsEn/Ar`); used permanently by `src/lib/mappers.ts:307-316` (`...INITIAL_BRAND_SETTINGS`) and rendered by `src/components/admin/SettingsPanel.tsx:225-351`
- Effective: no (fixed); it was effective at the pinned commit
- Fixed since the pinned commit: yes. `auditcur3/src/data/initialData.ts:16-22` keeps only the colours, VAT percentage and the two social handles.
- What is wrong: two invented Saudi phone numbers (a Riyadh landline and a mobile, `:22-23`) and one-sentence placeholder privacy and terms texts in both languages were bundled as defaults. No `app_settings` column exists for them, so the console showed them permanently as the business's support line, WhatsApp hotline and legal text, and edits were discarded. F-X20-001 records the discarded edits on the Brand tab; this finding is the source of the fake values.
- Evidence: `mappers.ts:308-309` `// Only colour + VAT are modelled server-side; the rest (logo, socials, legal text, support numbers) have no backend yet, so keep the bundled defaults.`
- How to reproduce or confirm: open Settings, Brand at the pinned commit.
- Impact: an operator could take the shown number or text as the real one and pass it on. No customer surface reads these fields (`grep` of `apps/mobile/src` for `supportPhone` finds nothing).
- Confidence: confirmed
- Suggested fix: already applied.
- Live step implied: none

### F-WCO-03-008 Contrast and button-state tests: the hierarchy and alias guards are weaker than their comments, and one test name contradicts its assertion

- Severity: info
- Aspect: tests, truth of comments
- Where: `src/design-system/contrastContract.test.ts:131-137` (hierarchy), `:20-23` and `:146-155` (`disabledFg` "close to text-3 by coincidence", only `not.toBe(conText3)`); `src/design-system/buttonState.test.ts:53-58`
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/design-system/contrastContract.test.ts` differs only by three added CSS-mirror rows; `buttonState.test.ts` is identical.
- What is wrong: (a) the hierarchy test exists so text-3 cannot "collapse into text-2", but it asserts only `luminance(text3) > luminance(text2)`. Today the two inks (`#746886`, `#6E6280`) measure 1.09:1 against each other, so the levels are already nearly indistinguishable and the guard passes. (b) `disabledFg` is `#6E6280`, byte-identical to `conText2`, not close to text-3; the alias guard tests only text-3. (c) the test named "mutes a button that is both disabled and loading only via disabled rules" asserts `muted` is `false`.
- Evidence: `src/design-system/generated/tokens.ts:80-81,89-91,147`; recomputed with the test's own formula: text-3 vs text-2 `1.093`, text-3 worst ground `dangerTint 4.52` (so the named worst-case claim at `:89-94` is true).
- How to reproduce or confirm: recompute the ratios; read the test name against `:57`.
- Impact: none today; the guards would not catch the regressions they are named for.
- Confidence: confirmed
- Suggested fix: assert a minimum ratio between adjacent inks, assert `disabledFg` is not aliased to text-2 either (or say it is deliberately the same), and rename the button test.
- Live step implied: none

### F-WCO-03-009 `validateShortAddress` rejects Arabic-Indic digits, and no test feeds it non-ASCII input

- Severity: low
- Aspect: inputs, tests, i18n
- Where: `src/design-system/fieldState.test.ts:83-97`; validator `src/design-system/generated/fieldState.ts:102-112` (`/^[A-Za-z]{4}\d{4}$/`); caller `apps/mobile/src/features/profile/addressForm.ts:102`, input `apps/mobile/src/features/profile/AddressEditScreen.tsx:241-242`
- Effective: yes
- Fixed since the pinned commit: no. The test and the generated validator are byte-identical in `auditcur3`.
- What is wrong: without the `u` flag `\d` matches only ASCII 0-9, and nothing on the path converts Arabic-Indic digits: `onChangeText={(v) => setValues((s) => ({ ...s, nationalShortAddress: v }))}` stores the raw text. A customer on an Arabic keyboard who types the four digits in Arabic-Indic form gets «رمز غير صحيح» for a valid address. The test covers case, length and order only.
- Evidence: the quoted regex and input handler; `grep -n "u066\|0660\|u06F" apps/mobile/src/features/profile/addressForm.ts apps/mobile/src/features/profile/AddressEditScreen.tsx src/design-system/generated/fieldState.ts` returns nothing, while the same search finds `apps/mobile/src/lib/phone.ts:39` `if (c >= 0x0660 && c <= 0x0669) out += String(c - 0x0660);` (known positive: phone input is normalised, short-address input is not).
- How to reproduce or confirm: `/^[A-Za-z]{4}\d{4}$/.test('RRBB' + '١٢٣٤')` is `false`.
- Impact: the short address is optional, so the customer can clear it or retype in Latin digits; it is friction on the Arabic path, not a block.
- Confidence: confirmed for the validator; whether customers do type Arabic-Indic digits there is unknown.
- Suggested fix: normalise Arabic-Indic and Eastern Arabic-Indic digits before validating and storing, and add those cases to the test.
- Live step implied: a mobile build (EAS) to reach customers, an owner action under `CLAUDE.md` §5.
