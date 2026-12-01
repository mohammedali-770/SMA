# MLB-07 second read: mobile store (`apps/mobile/src/store`)

Second, independent read of all eleven files (every line, lenses 5.1 and 5.5). No critical or high finding. Seven low findings below. The first reader's results folder was not opened. Current tree checked: `auditcur3` (default branch, 50a2241); every MLB-07 file is byte-identical there, so each finding is still present unless stated.

### F-MLB-07-S001 A failed size-availability read is treated as "no sizes closed" by the foreground refresh and by the checkout pre-check

- Severity: low
- Aspect: failure handling, trust boundary (availability), correctness
- Where: apps/mobile/src/store/CatalogProvider.tsx:255-270 (refreshAvailability); apps/mobile/src/services/api.ts:181-187 (catalog.variantAvailability, outside the package)
- Effective: yes
- What is wrong: `catalog.variantAvailability()` is the one catalog read that swallows its error and returns `[]`. `refreshAvailability` puts it in the same `Promise.all` as three reads that throw, then builds `variants: buildVariantAvailabilityMatrix(varRows)` and writes it to state and into the returned snapshot as authoritative. If only that request fails (timeout, 5xx, RLS refusal) while the other three succeed, every size closure the customer already knew about is erased from state and from the snapshot, and `null` (the "could not check" signal) is not returned. The comment at 276-280 promises that a failed refresh keeps a working menu, which holds for the three throwing reads and not for this one.
- Evidence: api.ts:185 `if (error) return [];` (pinned) and CatalogProvider.tsx:255-258 `const [rows, modRows, varRows, freshBranches] = await Promise.all([ catalog.availability(), catalog.modifierAvailability(), catalog.variantAvailability(), catalog.branches(), ]);` then 265 `variants: buildVariantAvailabilityMatrix(varRows),` and 270 `setVariantAvailability(next.variants);`. CheckoutScreen.tsx:736-745 passes `availabilityLookup(fresh.variants)` to `validateCartForBranch`, so an empty matrix reports no closed size. `buildVariantAvailabilityMatrix([])` returns `{}` (mappers.ts loop over rows; test lib/variantAvailabilityMatrix.test.ts:42 asserts an empty list means nothing is closed).
- How to reproduce or confirm: in a vitest with the api mocked, make `catalog.variantAvailability` return `[]` after a first call returned a closed row, call `refreshAvailability`, and read `isVariantAvailable`. Not executed here (no test harness run); read from source only.
- Impact: a customer with a closed size in the cart passes the pre-check and meets the server refusal at order time. The server stays the authority, so no wrong charge; the message there is a generic key rather than the named-item message the pre-check produces. Needs a partial failure, so it is rare.
- Confidence: likely (source-only; the one unverified step is whether a single-request failure occurs in practice).
- Suggested fix: direction only. Return `null` or keep the previous variant matrix when this read fails, for example by having the read report failure to the caller instead of an empty list.
- Live step implied: none (client change; reaches customers in the next EAS build).
- Fixed since the pinned commit: no. Current tree: apps/mobile/src/services/api.ts:191 `if (error) return [];` and apps/mobile/src/store/CatalogProvider.tsx:255-270 unchanged.

### F-MLB-07-S002 `parsePersistedCart` does not validate its items, and the test that claims it "never throws" checks the envelope only

- Severity: low
- Aspect: inputs, tests, session and storage
- Where: apps/mobile/src/store/cartSchema.test.ts:69-73 (the test); apps/mobile/src/features/cart/cartSchema.ts:63-64 (the function, outside the package)
- Effective: yes
- What is wrong: after the version and `Array.isArray(env.items)` checks the function returns `env.items as CartItem[]` with no element check. The test is named "never throws on anything a device could hold" but feeds only envelope-level garbage. A payload such as `{"v":2,"items":[null]}` is returned as is, and the first reader of an element (`line.product.id` in repriceCart.ts, the subtotal) throws a TypeError inside the app-wide provider tree.
- Evidence: cartSchema.test.ts:70 `for (const raw of ['', 'not json', '{', 'null', '3', '"str"', '{"v":2}', '{"v":2,"items":{}}'])`. Mirrored the function in node: `parsePersistedCart(JSON.stringify({v:2,items:[null,5,{}]}))` returned `[null,5,{}]`; `null.product` and `({}).product.id` both raise TypeError. CartProvider.tsx:43 `if (raw) setItems(parsePersistedCart(raw))`; CartProvider.tsx:60-64 reprices on hydration.
- How to reproduce or confirm: add `'{"v":2,"items":[null]}'` to the loop in cartSchema.test.ts and expect `[]`; it fails today. Not run here.
- Impact: needs a cart payload this app did not write, or a future change of the item shape without a version bump. Then every launch re-reads the same bad payload (the key is rewritten only after hydration). Very unlikely today; the test gives a stronger guarantee than the code does.
- Confidence: likely.
- Suggested fix: direction only. Keep only elements that have the fields the app reads, and extend the test with element-level cases.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree: apps/mobile/src/features/cart/cartSchema.ts:63 and apps/mobile/src/store/cartSchema.test.ts:70 unchanged.

### F-MLB-07-S003 Comments say the order context is persisted; it is session-only, and `ready` is a constant

- Severity: low
- Aspect: truth of comments, dead code
- Where: apps/mobile/src/store/CatalogProvider.tsx:4-6, 165-169, 216-218; apps/mobile/src/store/OrderContextProvider.tsx:1, 20-21; apps/mobile/src/lib/storageKeys.ts:15 and apps/mobile/src/features/order/orderContext.ts:93-99 (outside the package)
- Effective: yes (documentation and dead code only)
- What is wrong: CatalogProvider describes "the persisted pickup/delivery decision" that OrderContextProvider "mirrors ... on launch". OrderContextProvider's own header says "Session-only", holds the context in `useState`, and never reads or writes storage. `ORDER_CONTEXT_STORAGE_KEY` is defined and used only by a test. `const ready = true;` makes the `ready` input of `shouldForceSelection` ("persisted context hydrated") always true. Behaviour that follows: every cold launch starts with no context and shows the blocking selection screen.
- Evidence: CatalogProvider.tsx:165-166 `// NOTE: the branch itself is not persisted here — OrderContextProvider owns the persisted pickup/delivery decision`; OrderContextProvider.tsx:1 `/** Session-only order type + branch/address context. */` and 21 `const ready = true;`. `grep -rn ORDER_CONTEXT_STORAGE_KEY src` finds only storageKeys.ts:15 and storageKeys.test.ts.
- How to reproduce or confirm: the grep above; read OrderContextProvider.tsx whole (49 lines).
- Impact: a maintainer may rely on persistence that does not exist, or add persistence of a delivery address without the sign-out rules the "session-only" design currently gives for free.
- Confidence: confirmed.
- Suggested fix: direction only. Make the comments say session-only; remove the unused key and the constant `ready`, or implement the persistence the comments describe.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree: CatalogProvider.tsx:5, 165-166, 216; OrderContextProvider.tsx:1, 21 unchanged.

### F-MLB-07-S004 `index.tsx` header says the providers are independent; its own body says order matters

- Severity: low
- Aspect: truth of comments
- Where: apps/mobile/src/store/index.tsx:2-4 against 31-37
- Effective: yes (documentation only)
- What is wrong: the header reads "Order matters only in that all three are independent here; none depends on another's context at construction time". There are five providers; OrderContextProvider calls `useCatalog()` and `useAuth()` at render, CartProvider calls `useCatalog()`, and AddressProvider calls `useAuth()`. Rendering them in another order throws "must be used within ..." errors. The comment at 31-37 states the dependencies correctly.
- Evidence: index.tsx:2-4 quoted above; OrderContextProvider.tsx:19 `useCatalog()`, :27 `useAuth()`.
- How to reproduce or confirm: read both comments; swap two providers in a scratch copy and render.
- Impact: a maintainer who trusts the header reorders providers and breaks startup.
- Confidence: confirmed.
- Suggested fix: direction only. Delete the header sentence.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree: apps/mobile/src/store/index.tsx:2-4 unchanged.

### F-MLB-07-S005 The address-book reducer has no user-switch event, so a direct account change keeps the previous customer's addresses on screen

- Severity: low
- Aspect: session and storage, data
- Where: apps/mobile/src/store/addressBook.ts:72-75 (`load_start`), 88-92 (`load_failure`), 128-131 (`signed_out`); trigger path apps/mobile/src/store/AuthProvider.tsx:124 and apps/mobile/src/store/AddressProvider.tsx (outside the package)
- Effective: unknown
- What is wrong: only a `signed_out` event clears the book. When the signed-in user id changes from A to B with no intermediate sign-out, the provider calls `load()`, whose `load_start` deliberately keeps the current list and whose `load_failure` keeps it too. B therefore sees A's saved addresses (labels, landmarks, coordinates) until B's list arrives, and indefinitely if B's load keeps failing. The profile cache and the order context both handle this case (`auth_user` with a different id; `shouldResetOnUserChange`); the address book does not. The `signed_out` comment promises the next account never sees the previous customer's addresses "not even for one frame".
- Evidence: AuthProvider.tsx:124 `setUserId(uid);` inside `auth.onChange` with no reset when `uid` is non-null and different; addressBook.ts:75 `return { ...state, status: 'loading', error: null };` (list kept). addressBook.test.ts covers `signed_out` (189-198) and no user-switch case.
- How to reproduce or confirm: in a test, render AddressProvider, sign in as A, then make `auth.onChange` emit B and make `listMine` hang or fail; read `useAddressBook().addresses`. Whether the app ever emits A then B directly (a sign-in completed over a live session) was not established; the login screens are outside this package.
- Impact: another account's personal location data on a shared phone, shown read-only; place_order and RLS would refuse use of A's address id for B.
- Confidence: suspected; what would settle it is whether any flow can deliver a new session while another is live.
- Suggested fix: direction only. Key the book by user id like the profile cache, or clear on a user-id change.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree: addressBook.ts:72-75 and AuthProvider.tsx:124 unchanged.

### F-MLB-07-S006 A reload during an address write skips the write's result, and `load_failure` leaves `pending` set

- Severity: low
- Aspect: concurrency, failure handling
- Where: apps/mobile/src/store/addressBook.ts:88-92 (`load_failure` keeps `pending`), 77-86 (`load_success` clears it); apps/mobile/src/store/AddressProvider.tsx (`mutate`, outside the package)
- Effective: yes
- What is wrong: `mutate` captures `seq = loadSeq.current`, and `load()` increments the same counter. If a reload (pull-to-refresh, retry button) starts while a write is in flight, the write's `apply` and its failure dispatch are both skipped, yet the caller still gets the result and navigates on. The book then relies on the reload's list, which may have been read before the write committed. If the reload fails, `load_failure` does not reset `pending`, so the row spinner stays set until a later success.
- Evidence: addressBook.ts:92 `return { ...state, status: 'error', error: event.message };` (no `pending: null`) against 98 `return { ...state, pending: null, error: event.message };`; AddressProvider.tsx `if (mounted.current && seq === loadSeq.current) apply(result);` and `const seq = ++loadSeq.current;` in `load`.
- How to reproduce or confirm: with the reducer alone, `applyAddressEvent(applyAddressEvent(READY, {type:'mutation_start', id:'a2'}), {type:'load_failure', message:'x'}).pending` is `'a2'`. Interleaving with the provider not executed.
- Impact: a created address may not appear until the next reload, so a customer may create it twice; a spinner can stick. Needs a reload during a write, so rare.
- Confidence: likely for the reducer behaviour, suspected for the provider interleaving.
- Suggested fix: direction only. Do not tie a write's apply to the load epoch, only to the sign-out epoch; clear `pending` on load failure when no write is in flight.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree: addressBook.ts:88-92 and AddressProvider.tsx unchanged.

### F-MLB-07-S007 Every availability refresh replaces `branches`, which re-runs checkout's loyalty-preview request

- Severity: low
- Aspect: correctness, efficiency
- Where: apps/mobile/src/store/CatalogProvider.tsx:271-273 and 295-298; apps/mobile/src/features/checkout/CheckoutScreen.tsx:530-545 (outside the package)
- Effective: yes
- What is wrong: the refresh calls `setBranches(freshBranches.map(mapBranch))` unconditionally ("Replaced wholesale rather than merged"), so `selectedBranch` (a `useMemo` over `branches`) is a new object after every refresh even when nothing changed. CheckoutScreen lists `selectedBranch` in the dependencies of its loyalty-preview effect, which sets `pointsEarned` to null and sends a request. Refresh runs on every foreground, every menu focus and at the start of every place-order attempt.
- Evidence: CatalogProvider.tsx:273 `setBranches(freshBranches.map(mapBranch));`; CheckoutScreen.tsx:544 `}, [selectedBranch, orderType, cart.items, addressId, couponResult, couponCode, redeemingPoints, comped]);` with 533 `setPointsEarned(null);`.
- How to reproduce or confirm: open checkout with points shown, background and foreground the app, watch the "you will earn" line clear and the request repeat. Not run here.
- Impact: one extra request and a flicker per refresh, including during order submission. No wrong amount; the figure is a preview.
- Confidence: likely.
- Suggested fix: direction only. Keep the old array when the mapped rows are equal, or key the effect on `selectedBranch.id`.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree: CatalogProvider.tsx:273 and CheckoutScreen.tsx:545 unchanged.

### F-MLB-07-S008 `refreshAvailability`, the contract checkout depends on, is exercised by no test

- Severity: low
- Aspect: tests
- Where: apps/mobile/src/store/CatalogProvider.tsx:225-284; apps/mobile/src/store/catalogLanguage.test.tsx:47 and apps/mobile/src/features/cart/repriceCart.test.ts:262-273 (outside the package)
- Effective: yes
- What is wrong: nothing executes `refreshAvailability`. catalogLanguage.test.tsx mocks `catalog` with only `all`. repriceCart.test.ts checks the function by regular expressions over its source text. So nothing would fail if a failed read stopped returning `null`, if the price-refresh sequence guard were removed, or if branches stopped being refreshed (see S001, S007). The stale-write guard of the price refresh (`priceSeq`) is likewise untested.
- Evidence: catalogLanguage.test.tsx:47 `vi.mock('../services/api', () => ({ catalog: { all: api.all } }));`; `grep -rln refreshAvailability --include=*.test.*` lists only repriceCart.test.ts; its assertions are `expect(refresh).toMatch(/catalog\.products\(\), ...` and `toContain('setProducts(menu.products);')`.
- How to reproduce or confirm: delete the `.catch` at CatalogProvider.tsx:246 or the `return null` at 280 in a scratch copy and run the mobile tests; the suites that exist stay green (reasoned from the assertions, not run).
- Impact: regressions in the check that stops a customer paying for a closed item go unnoticed.
- Confidence: confirmed (the gap), not run.
- Suggested fix: direction only. Add a behavioural test with a mocked `catalog` covering null on failure, the snapshot contents and the seq guard.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree: same files, unchanged.

## What was checked and found sound

- `mapPricedMenu` is the single mapping used by the full load and the refresh (CatalogProvider.tsx:183 and 237); inactive tiers are filtered in `mapProduct`.
- A product that appears after the full load is not lost from the availability matrix: `buildMatrix` adds a row for an unseeded id (mappers.ts, `if (!matrix[r.id]) matrix[r.id] = {}`), so the stale seed in `refreshAvailability` does not hide a closure. This search was first checked against a known positive.
- The full-load race guard (`loadSeq`) and `mounted` handling are correct and covered by catalogLanguage.test.tsx:136-151.
- `profileCache.ts` and `applyProfileEvent` behave as their tests state; `profileRetryDelayMs` returns null for attempt 0 and negatives because the array index is undefined.
- `addressBook.ts` single-default logic, `preselectAddress` (0/0 and NaN skipped) and `contextNeedsReset` match their tests. Latitude and longitude range is not checked (only finite and not 0/0); out-of-range values would come from the server, which constrains them.
- No secret, token or personal-data logging in any file; the only report call sends `subsystem` and `op`.
- Not verified: behaviour on a device (AppState, AsyncStorage), anything in AuthProvider, CartProvider or AddressProvider beyond the lines cited, and whether any sign-in flow can replace a live session.
