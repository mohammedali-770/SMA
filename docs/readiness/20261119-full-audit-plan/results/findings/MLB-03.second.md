# MLB-03 second read: findings

Package MLB-03, mobile lib, services and store (19 files under `apps/mobile/src/lib`). Second, independent read against PLAN.md 5.1 (every line) and 5.5. Read in the pinned tree (`fe53628`); every finding was then re-opened in the current tree (`auditcur3`, `50a2241`). All 19 files are byte-identical between the two trees (checked with `cmp`), so every finding below is still present today at the same path and line.

I did not open anything else under `results/`. No critical or high finding. Nine low and one info.

### F-MLB-03-S001 The grant-parity test header blames the wrong migration for adding the comp columns

- Severity: low
- Aspect: documentation truth (X17), truth of comments (5.1 lens 8)
- Where: apps/mobile/src/lib/orderSelectGrantParity.test.ts:18-19
- Effective: yes (comment only)
- What is wrong: the header says the 2026-08-26 `comp_order_totals` migration "added `orders.is_comped` and `orders.comp_discount_amount` without granting them". Those two columns were added by the earlier `comp_members` migration (the 0826 file numbered 090000). `comp_order_totals` only stamps them from `place_order`. The same misattribution is in the header of the grant migration it points at (`…orders_comp_columns_customer_grant.sql:14`), which is outside this package. `orderSelect.ts:45` names the right file.
- Evidence: `orderSelectGrantParity.test.ts:18` quotes "`20260826…_comp_order_totals.sql` (the 100000 file) added `orders.is_comped`". `grep -n "add column if not exists is_comped" supabase/migrations/20260826…_comp_members.sql (the 090000 file)` returns line 126, and the `comp_discount_amount` column at lines 128-129 of the same file. In `20260826…_comp_order_totals.sql` (the 100000 file) the only hits are comments and the order insert (lines 29, 392, 766), no `add column`. The known positive for the search is the 090000 hit itself.
- How to reproduce or confirm: run the two greps above in the pinned tree.
- Impact: a maintainer tracing the three-week outage lands on the wrong migration and may conclude the comp-order migration needs a grant, when the column-adding migration is the one that omitted it. No runtime effect.
- Confidence: confirmed
- Suggested fix: correct the file name in the test header (and in the grant migration's header via a new forward note, since applied migrations are not edited).
- Live step implied: none
- Fixed since the pinned commit: no (orderSelectGrantParity.test.ts:18-19 unchanged in the current tree)

### F-MLB-03-S002 Two parity tests inspect a frozen migration and cannot fail, and the first one finds its marker by coincidence

- Severity: low
- Aspect: tests (5.1 lens 10), check that cannot fail (PLAN 3.2)
- Where: apps/mobile/src/lib/orderSelectGrantParity.test.ts:147-158 (`never grants anything to anon`, `asserts RLS is still enabled on orders`), and 54-62 / 87 (`columnsFromArrayLiteral(sql, 'customer read contract')`)
- Effective: yes
- What is wrong: (a) both tests at 147-158 read `20260922…orders_comp_columns_customer_grant.sql`, which the file's own header (lines 67-85) says must never be edited. They can only fail if history is rewritten, so they protect nothing about the live grant. `expect(sql).toMatch(/relrowsecurity/)` is satisfied by any occurrence of the word, including a comment, which is the "position() check a comment can satisfy" pattern of PLAN 3.2. The live checks for both properties are in the SQL suite, not here. (b) the marker `'customer read contract'` first occurs in the migration's comment at line 16, not at the assertion block (line 68). `indexOf('array[', start)` then lands on the right literal at line 83 only because no `array[` appears in lines 17-82. A reworded header or an added example would silently change which list the test extracts.
- Evidence: test lines 147-149 `expect(sql).not.toMatch(/grant\s+select[^;]*\bto\s+anon\b/i)` and 156-158 `expect(sql).toMatch(/relrowsecurity/)`. Migration line 16 contains "customer read contract" and line 118 contains `relrowsecurity` inside the real check. Marker search: `grep -n "customer read contract" <migration>` returns lines 16 and 68 only (the first hit is a comment); `grep -n "array\[" <migration>` returns lines 83 and 100 only. The same grep confirms no `array[` before line 83.
- How to reproduce or confirm: run the grep above; in a scratch copy of the migration delete the real `relrowsecurity` check and keep the word in a comment, then run the regex.
- Impact: the file reads as five-way protection of the customer contract; two of the five are inert and one depends on comment layout. The load-bearing assertion (line 140, SQL suite equals client contract) is sound, so no exposure follows.
- Confidence: confirmed
- Suggested fix: drop or relabel the two inert tests as documentation, and anchor the extraction on a marker that only occurs in the assertion block.
- Live step implied: none
- Fixed since the pinned commit: no (same lines in the current tree)

### F-MLB-03-S003 `ORDER_CONTEXT_STORAGE_KEY` is dead, and the registry claim is untrue

- Severity: low
- Aspect: dead code (5.1 lens 9), truth of comments (lens 8), X20
- Where: apps/mobile/src/lib/storageKeys.ts:1-12, 15; apps/mobile/src/lib/storageKeys.test.ts:9-22
- Effective: yes
- What is wrong: the header says these are "AsyncStorage keys used by the mobile app, in one place so no two features can collide". `ORDER_CONTEXT_STORAGE_KEY` ('spicymeal.orderContext') is exported but has no importer outside this file and its test; the order context is not persisted. Meanwhile the app persists at least six other AsyncStorage keys that live elsewhere: `spicymeal.notifConsent.seen.v1:` (consentNoticeStore.ts:17), `spicymeal.lastPaymentMethod.` (lastPaymentMethodStore.ts:14), the two first-run flags (firstRunStore.ts:14-15), the pending payment session, and the theme key `sm.appearance` (ThemeProvider.tsx:10). The header exempts only the pending-session and GoTrue keys. The test pins three literals as stable but not this one, so the "NEVER change" rule is enforced on a key that is unused and not on the real set.
- Evidence: `grep -rn "ORDER_CONTEXT_STORAGE_KEY" apps/mobile/src` returns only storageKeys.ts:15 and storageKeys.test.ts (known positive: the same search for `SUGGESTIONS_STORAGE_KEY` returns suggestionStore.ts:18,57,94). `grep -rnE "'spicymeal\." apps/mobile/src` lists the keys above outside storageKeys.ts.
- How to reproduce or confirm: the two greps above.
- Impact: low. A future author trusts the file as the registry and reuses a prefix or collides with an unlisted key. Nothing breaks today.
- Confidence: confirmed
- Suggested fix: remove the dead export, or list every persisted key and extend the stable-value test to all of them.
- Live step implied: none
- Fixed since the pinned commit: no (storageKeys.ts:15 is still exported with no importer in the current tree)

### F-MLB-03-S004 Cart and suggestion profile are not user-scoped and survive sign-out and account deletion

- Severity: low
- Aspect: privacy (X06), session and storage (PLAN 5.5), data (5.1 lens 6)
- Where: apps/mobile/src/lib/storageKeys.ts:13, 21 (keys); consumers apps/mobile/src/store/CartProvider.tsx:43-48 and apps/mobile/src/features/cart/suggestionStore.ts:57, 94 (outside this package)
- Effective: yes
- What is wrong: `spicymeal.cart` and `spicymeal.suggestions` carry no user id and no code path clears them on sign-out. `AuthProvider.signOut` (store/AuthProvider.tsx:149-157) and `DeleteAccountScreen.finish` (features/account/DeleteAccountScreen.tsx:144-152) only sign out. By contrast the two other per-person stores are keyed by user id (`lastPaymentMethodKey(userId)`, `KEY_PREFIX + userId`), which shows the distinction was understood. A second customer who signs in on the same phone inherits the first customer's basket, including each line's free-text kitchen note, and a behaviour profile that drives the cart suggestion strip. After an account deletion the device still holds the deleted customer's basket and profile.
- Evidence: `CartProvider.tsx:43` `AsyncStorage.getItem(CART_KEY).then((raw) => { if (raw) setItems(parsePersistedCart(raw)); })`; `CartItem.note` in types/models.ts:240; `grep -n "useAuth\|userId" apps/mobile/src/store/CartProvider.tsx` returns nothing; `grep -n "AsyncStorage\|cart.clear" store/AuthProvider.tsx features/account/DeleteAccountScreen.tsx` returns only a comment. The cart is cleared only after an order or return (`cart.clear()` in CheckoutScreen and payment/return).
- How to reproduce or confirm: on a device or the web build, add an item with a note while signed in as customer A, sign out, sign in as customer B, open the cart.
- Impact: no cross-account server data, but a shared-phone customer sees another person's basket and notes, and the privacy position on deletion ("erases against what docs/legal promises", PLAN 5.4) is weaker on-device. Low because the content is a basket, not identity.
- Confidence: likely (confirmed by reading; the sign-in behaviour was not run on a device)
- Suggested fix: clear or user-scope the cart and the suggestion profile on sign-out and on deletion.
- Live step implied: a customer build (EAS) to reach native users; the web build deploys on merge
- Fixed since the pinned commit: no (CartProvider.tsx has no auth dependency and AuthProvider/DeleteAccountScreen have no storage clearing in the current tree)

### F-MLB-03-S005 The read timeout stops at the response headers, so a stalled body still hangs

- Severity: low
- Aspect: failure and timeout (5.1 lens 4), reliability (X09)
- Where: apps/mobile/src/lib/readTimeoutFetch.ts:83-107 (header 4-10)
- Effective: unknown
- What is wrong: `settle()` clears the timer as soon as `fetch` resolves, which is when headers arrive. The header comment promises to turn "pending for ever" into an error. If a connection stalls while the body is streaming, the promise from `res.json()` is not covered by the abort and can still pend. Whether React Native's networking stack can deliver headers and then stall indefinitely was not measured here.
- Evidence: lines 98-101 `return pending.then((res) => { settle(); return res; }, ...)`; `settle` at 84-87 `clearTimeout(timer)`. The test `readTimeoutFetch.test.ts:67-85` covers only a fetch that never answers.
- How to reproduce or confirm: a local server that sends headers for a catalogue GET and then withholds the body, against the wrapper with fake or real timers; unknown on-device behaviour.
- Impact: a rare variant of the spinner-without-Retry defect the file exists to fix, limited to reads whose body stalls after headers.
- Confidence: suspected (needs a body-stall test on the RN stack)
- Suggested fix: keep the timer alive until the body is consumed, or document the limit in the header.
- Live step implied: customer build
- Fixed since the pinned commit: no (readTimeoutFetch.ts unchanged)

### F-MLB-03-S006 The Android `Alert` branch in `openDirections` is unreachable

- Severity: low
- Aspect: dead code (5.1 lens 9)
- Where: apps/mobile/src/lib/openDirections.ts:19-21, 54, 74-78
- Effective: yes
- What is wrong: `googleMapsInstalled()` returns false for every platform except iOS (line 20), and line 54 returns after `open(native)` whenever it is false. The code after that point therefore runs only on iOS, so the `Alert.alert(...)` chooser at 74-78 can never run. The header (9-12) says Android is left to the OS picker, which matches behaviour, but the dead branch contradicts it and would show a second chooser if `googleMapsInstalled` were ever widened.
- Evidence: `if (Platform.OS !== 'ios') return false;` (line 20); `if (!(await googleMapsInstalled())) { open(native); return; }` (54); `if (Platform.OS === 'ios') { ... return; }` (62-72) followed by the `Alert.alert` call.
- How to reproduce or confirm: read the three lines; no test imports this file.
- Impact: none today. There is no test for this module (it imports react-native).
- Confidence: confirmed
- Suggested fix: delete the `Alert` fallback or move the platform decision into one place.
- Live step implied: none
- Fixed since the pinned commit: no (same lines in the current tree)

### F-MLB-03-S007 `requiredCount` is not the only place the required-group rule is written

- Severity: low
- Aspect: duplicate code (5.1 lens 9), mirror claims
- Where: apps/mobile/src/lib/orderability.ts:28-35; apps/mobile/src/features/cart/suggestionScoring.ts:140
- Effective: yes
- What is wrong: the comment on `requiredCount` says "this is now the one place it is written down". `suggestionScoring.ts:140` writes the same rule again: `Math.max(g.minSelection ?? 0, g.isRequired ? 1 : 0)`. It is equivalent today (including for a missing `minSelection`), so nothing is wrong yet, but the two copies are not tied by a test.
- Evidence: `grep -rn "isRequired ? 1" apps/mobile/src` returns suggestionScoring.ts:140 (and `grep -rn "requiredCount" ...` shows the product screen using the shared function). Known positive: the same grep finds the line.
- How to reproduce or confirm: the greps above.
- Impact: if the data-model rule changes, the cart suggestion strip can offer a one-tap add for a product the menu now refuses, or the reverse.
- Confidence: confirmed
- Suggested fix: have `suggestionScoring` import `requiredCount`.
- Live step implied: none
- Fixed since the pinned commit: no (suggestionScoring.ts:140 unchanged)

### F-MLB-03-S008 The client and server phone normalizers are hand copies with no cross test

- Severity: low
- Aspect: duplicate code and mirror claims (5.1 lens 9), X05
- Where: apps/mobile/src/lib/phone.ts:12-15, 50-66; supabase/functions/_shared/whatsapp.ts (`normalizeSaudiPhoneE164`, `toAsciiDigits`)
- Effective: yes
- What is wrong: `phone.ts` states the server "mirrors this ... keep the two in sync". Both are copied algorithms; no test imports both, and the two suites hold separate hand-copied form lists. I compared the two on 200,020 inputs (20 hand-picked edge cases plus 200,000 pseudo-random strings over digits, `+`, space, dash and an Arabic-Indic digit) in a scratch directory: zero differences at the pinned commit. So there is no drift today, only no guard against drift. Both also accept an IDD prefix followed directly by a nine-digit national part (the `00` branch is stripped before the `966` check), so a string that is not a valid international number normalises to a real Saudi mobile; both sides agree, so it is consistent rather than exploitable.
- Evidence: phone.ts:59-61 `else if (d.startsWith('00')) d = d.slice(2); if (d.startsWith('966')) d = d.slice(3); if (d.startsWith('0')) d = d.slice(1);`, identical to whatsapp.ts lines 48-50 of the same function. `grep -rln "lib/phone" apps supabase` shows no file that also imports the server module.
- How to reproduce or confirm: copy the two functions into a scratch module and run both over a generated corpus (what I did, with `node --experimental-strip-types`).
- Impact: login uses the client string for `signInWithOtp` and the hook re-derives it server side; a future one-sided edit would reject real customers at sign-in.
- Confidence: confirmed (equality today), likely (drift risk)
- Suggested fix: one shared corpus asserted against both implementations.
- Live step implied: none (a server change would be a function deploy, an owner action)
- Fixed since the pinned commit: no

### F-MLB-03-S009 Route normalisation passes some shapes through and over-templates others

- Severity: info
- Aspect: privacy in observability (X06, X16), inputs (5.1 lens 2)
- Where: apps/mobile/src/lib/observability/webRoutes.ts:18, 29, 38-42, 59-73
- Effective: yes
- What is wrong: observations from running `normalizeWebRoute` on adversarial paths in a scratch copy. (1) Any segment shaped `[...]`, `(...)` or `:x` is trusted as already templated (line 18) and passes through unredacted. (2) A short mixed id with a digit but under 20 characters and no underscore is kept (`/receipt/` plus an eight-character code). Real ids are UUIDs, so this is theoretical. (3) The provider-reference pattern (line 29) collapses static snake_case slugs: the app links `/legal/terms_conditions` and `/legal/privacy_policy` (LoginScreen.tsx:86, 90) and both normalise to `/legal/[id]`. (4) A protocol-relative `//host/path` keeps the host in the route. None leaks a real value today.
- Evidence: scratch run: `/legal/privacy_policy` returned `/legal/[id]`; `//evil.com/orders/42` returned `//evil.com/orders/[id]`; `/receipt/` plus an eight-character code was unchanged. Known positive: `/orders/42` returned `/orders/[id]`.
- How to reproduce or confirm: import the module under `node --experimental-strip-types` and call it.
- Impact: none today; some loss of grouping on legal pages.
- Confidence: confirmed
- Suggested fix: none required; optionally add negative tests for static slugs.
- Live step implied: none
- Fixed since the pinned commit: no

### F-MLB-03-S010 `orderSelect.ts` is classed as compressed, but only one deliberate line is long

- Severity: info
- Aspect: compressed-file record (PLAN 2.1), dead and duplicate code
- Where: apps/mobile/src/lib/orderSelect.ts:141
- Effective: yes
- What is wrong: the ledger marks the file `compressed`. It is hand-written and fully readable; the only line over 400 characters is line 141, a 611-character string literal that is kept on one line on purpose (supabase-js infers the row type from a literal; comment at 137-140). I read the whole file as written and rebuilt the literal from the three arrays in a scratch script: identical (27 order columns, 8 item columns, 4 modifier columns), and the 27 order columns equal the grant list in the SQL suite. The classification itself is the observation.
- Evidence: `awk 'length>400' orderSelect.ts` prints only line 141; the rebuilt string equals the literal (`true`).
- How to reproduce or confirm: the awk command and the pinned test `orderSelect.test.ts:22-26`.
- Impact: none.
- Confidence: confirmed
- Suggested fix: none; consider excluding it from the compressed rule.
- Live step implied: none
- Fixed since the pinned commit: no
