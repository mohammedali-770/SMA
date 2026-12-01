# MLB-06 second read: findings

Package MLB-06 (customer app: `rpcContractParity.test.ts`, `AddressProvider.tsx`, `AuthProvider.tsx`, `CartProvider.tsx`). Second, independent read of every line against PLAN.md 5.1 and 5.5, at the pinned commit. Every finding was checked against the current tree (`auditcur3`, default-branch tip 50a2241 of 2026-11-24). Where I could run something locally I did (a copy of the test and of the providers in a scratch directory outside the repository; the real files were not touched). No critical or high finding.

Independence note: while checking the verifier's heading rules I ran one `ls` on the `results/` directory with `head -3`. It printed three entry names (`INTERIM.md`, `coverage`, `cross`). I opened no file there and saw no finding content, so no first-read finding shaped this report.

### F-MLB-06-S001 Sign-out clears the app's signed-in state even when the server call failed, so the session survives in storage

- Severity: medium
- Aspect: X05 Authentication and session; X06 Privacy and data protection (shared phone)
- Where: apps/mobile/src/store/AuthProvider.tsx:149-157 (`signOut`); apps/mobile/src/services/api.ts:93-95 (`auth.signOut`, outside this package, same defect)
- Effective: yes (at the pinned commit)
- What is wrong: `auth.signOut()` awaits `supabase.auth.signOut()` and discards its result. supabase-js does not throw on a network failure: it returns `{ error }` and, in that case, does NOT remove the stored session. `AuthProvider.signOut` then sets `userId`, `status` and the profile cache to signed-out regardless. The UI shows a guest, while the keystore still holds the previous customer's session and the supabase client keeps sending its token. On the next cold start `getSession()` restores that customer as signed in.
- Evidence: AuthProvider.tsx:149-150 `const signOut = useCallback(async () => { await auth.signOut();` then :154-156 `dispatch({ type: 'signed_out' }); setUserId(null); setStatus('signed_out');`. api.ts:93-95 `async signOut() { await supabase.auth.signOut(); }`. Library: node_modules/@supabase/auth-js/src/GoTrueClient.ts:3972-3989 returns `{ error }` for any failure that is not a 401, 403 or 404 BEFORE `_removeSession()` at :3987-3990. Local run against an unreachable loopback URL with a seeded unexpired session: `signOut returned error: AuthRetryableFetchError | threw: no`, then `session still present after signOut: true`. The callers rely on the state being cleared: DeleteAccountScreen.tsx:149-150 (apps/mobile/src/features/account) `try { await deactivateThisDevice(); } catch {} await signOut(); router.replace('/(auth)/login');` and its comment "safety must not depend on the customer pressing Done ... this closes the local access window".
- How to reproduce or confirm: in a scratch directory, seed an in-memory storage with a session blob under key `sb-127-auth-token`, build `createClient('http://127.0.0.1:9', ...)` with that storage, call `auth.signOut()`, then `auth.getSession()`. The script I used is at scratchpad/mlb06s_probe/probe.mjs. In the app: sign in, turn the network off (or stall it), tap Sign out, close and reopen the app.
- Impact: a customer who signs out on a shared or handed-on phone without a working connection believes the account is closed; the next person who opens the app is the previous customer, with their orders, addresses, points and the ability to place an order. The account-deletion flow does not close the local window it says it closes (the server-side lock still blocks the account). Needs a failed sign-out request, which is realistic on mobile data.
- Confidence: confirmed (the library behaviour and the dropped result were both executed and read)
- Suggested fix: direction only. Make the API wrapper throw on `{ error }` and let the provider clear state only on success (or force a local sign-out with scope `local` when the server call fails), and show the customer a message when it fails.
- Live step implied: none for the repository fix; it ships only in a new EAS build, which is an owner action under CLAUDE.md section 5.
- Fixed since the pinned commit: yes. Current tree apps/mobile/src/services/api.ts:93-101 throws `if (error) throw new Error(error.message)` with a comment citing F-TA3-001; ProfileScreen.tsx:88-99 and DeleteAccountScreen.tsx:150-158 now catch it and keep the user signed in with an alert. AuthProvider.tsx is unchanged, which is correct because the throw happens before it clears state. Effective in the current tree: no.

### F-MLB-06-S002 The cart's idempotency key is regenerated on every cold start that has a saved cart, so it never survives a restart

- Severity: medium
- Aspect: X02 Money path; X04 Order lifecycle and POS; X09 Concurrency and reliability
- Where: apps/mobile/src/store/CartProvider.tsx:31, :42-48, :53-57; consumed at apps/mobile/src/features/checkout/CheckoutScreen.tsx:323, :830, :868, :888 and apps/mobile/src/features/checkout/pendingSession.ts:63-65 (`cartChangedSince`)
- Effective: yes
- What is wrong: the key is held only in memory (`useState(() => uuidv4())`, line 31) and is not written with the cart (line 47 stores `{ v, items }` only). The comment at lines 49-52 says it rotates "when the body place_order would receive changes". But hydration itself changes that body: `setItems(parsePersistedCart(raw))` (line 43) moves `orderSignature` from the empty cart to the saved one, and the effect at lines 54-57, which runs once `hydrated.current` is true, calls `setIdempotencyKey(uuidv4())`. So whenever a non-empty cart was saved, the key a customer sees on screen after launch is never the key an earlier launch used.
- Evidence: CartProvider.tsx:43 `AsyncStorage.getItem(CART_KEY).then((raw) => { if (raw) setItems(parsePersistedCart(raw)); }).catch(() => {}).finally(() => { hydrated.current = true; setHydrationDone(true); });` and :54-57 `useEffect(() => { if (!hydrated.current) return; setIdempotencyKey(uuidv4()); }, [orderSignature]);`. I rendered the real CartProvider (React 19, jsdom, AsyncStorage and the catalog stubbed) and recorded the key seen by a consumer: empty storage gave 1 distinct key; a stored v2 cart with one line gave 2 distinct keys, first differing from last. The server replays only on the same key: supabase/migrations/20260924…_place_order_variant_availability.sql:185-190 `select * into v_existing from public.orders where customer_id = v_customer and idempotency_key = p_idempotency_key; if found then return v_existing;`.
- How to reproduce or confirm: the harness is scratchpad/mlb06s_x/probe/cartKey.test.tsx, run with `vitest run -c vitest.probe.config.ts` in scratchpad/mlb06s_x. By hand: place a cash order and drop the response (or kill the app right after tapping Place Order), reopen with the cart still full, tap Place Order again.
- Impact: (1) The protection the key exists for ("a retry after a lost response would place a second order") holds only inside one process. If the first request committed, the reply was lost and the app was killed or restarted, the retry goes out under a new key and creates a second order and a second kitchen ticket. I found no other duplicate guard in `place_order` (searched for idempotency handling only). (2) After a restart `cartChangedSince` (pendingSession.ts:63-65) is true for every saved checkout, because the saved `cartKey` is the old key, so recovery calls the server's `abandon` instead of resuming (pendingSession.ts:222-236). The server abandons only a checkout nobody has started paying, so no money is at risk, but the documented "resume THAT session after an app kill" path (pendingSession.ts header lines 6-14) runs only for sessions the customer had begun to pay.
- Confidence: likely (the mechanism is executed; the duplicate-order outcome needs the lost-response-plus-restart sequence, which I did not drive end to end)
- Suggested fix: direction only. Persist the key with the cart and rotate it only when the order body changes after hydration, or derive the key from the stored signature so hydration does not count as a change; add a behavioural test that renders the provider across a simulated restart.
- Live step implied: none for the repository fix; it reaches customers only through a new EAS build (owner action).
- Fixed since the pinned commit: no. Current tree apps/mobile/src/store/CartProvider.tsx is byte-identical to the pinned file (lines 31, 42-57). The checkout side was extended (`checkoutChangedSince`, pendingSession.ts:85-95 in the current tree) but the key still regenerates at hydration. Effective in the current tree: yes.

### F-MLB-06-S003 AddressProvider shares one epoch counter between loads and writes, so a reload started during a write discards the write's result

- Severity: low
- Aspect: X09 Concurrency and reliability; X04 (address used by delivery orders)
- Where: apps/mobile/src/store/AddressProvider.tsx:99-101 (`load` bumps `loadSeq`), :162 and :166-170 (`mutate` captures and checks it); reducer apps/mobile/src/store/addressBook.ts:77-92
- Effective: yes
- What is wrong: `mutate` captures `loadSeq.current` before the write and applies the result only if it is unchanged afterwards. `load` (exposed as `reload`, used by pull-to-refresh and the retry button) does `++loadSeq.current`. So a reload begun while a create, update, remove or set-default is in flight makes `apply(result)` and the failure dispatch both skip. The write has already happened on the server. If the reload then answers from a snapshot taken before the commit, `load_success` replaces the list and the new or changed address is missing. If the reload fails, `load_failure` leaves `pending` set.
- Evidence: AddressProvider.tsx:101 `const seq = ++loadSeq.current;`, :162 `const seq = loadSeq.current;`, :166 `if (mounted.current && seq === loadSeq.current) apply(result);`. addressBook.ts:84 `pending: null` is set only by `load_success`; :92 `return { ...state, status: 'error', error: event.message };` keeps `pending`. Executed with the real provider (api and auth stubbed): create resolved during a reload, then the reload answered with an empty list: `AFTER WRITE: addresses= 0 pending= new`, `AFTER RELOAD: addresses= 0 pending= null` (the saved address is not in the book). With the reload failing instead: `addresses= 0 pending= new status= error`.
- How to reproduce or confirm: scratchpad/mlb06s_x/probe/addr.test.tsx (same runner as S002).
- Impact: a customer who saves a delivery address while a refresh or retry is under way is told it saved, but the list lacks it and a spinner can stay on that row (`pending` stuck) until a later load succeeds; they may save it again and create a duplicate. Needs two overlapping actions, so rare.
- Confidence: confirmed (executed)
- Suggested fix: direction only. Use a separate epoch for the session (sign-out and user change) and let writes and loads each guard their own state; merge a load result with writes that completed after the load began.
- Live step implied: none (client change; EAS build to ship).
- Fixed since the pinned commit: no. AddressProvider.tsx and addressBook.ts are byte-identical in the current tree. Effective in the current tree: yes.

### F-MLB-06-S004 A direct switch from one signed-in user to another keeps the previous user's addresses on screen

- Severity: low
- Aspect: X06 Privacy and data protection; X05 Authentication and session
- Where: apps/mobile/src/store/AddressProvider.tsx:132-141; apps/mobile/src/store/addressBook.ts:72-75 and :88-92
- Effective: unknown (depends on whether any path signs a second user in without a signed-out event in between)
- What is wrong: the provider clears the book only on `signed_out`. For a changed `userId` while still signed in, the effect calls `void load()`; `load_start` keeps the current list on purpose and `load_failure` keeps it too. During the load, and for good if the loads fail, user B sees user A's saved addresses (with landmarks) in Profile and Checkout. The provider's own header and the effect comment promise "reload on a user switch" and `AuthProvider` handles the same case for the profile (`profileCache.ts:49-52` drops the old profile at once), so the two providers disagree.
- Evidence: AddressProvider.tsx:132-141 `if (authStatus === 'signed_out' || !userId) { ... dispatch({ type: 'signed_out' }); return; } void load();`; addressBook.ts:72-75 "Keeps the current list on purpose"; profileCache.ts:49-52 `event.userId === state.userId ? state : { userId: event.userId, profile: null }`. The signed-out branch above is the only reducer path to `EMPTY_ADDRESS_BOOK` (addressBook.ts:128-131).
- How to reproduce or confirm: render the provider with a mocked `useAuth` that changes `userId` from one id to another with `status` staying signed_in and make `listMine` hang or reject; the first user's rows stay in `addresses`. I did not execute this; it follows from the reducer cases above.
- Impact: shared phone, only if a user-to-user switch without sign-out can happen. supabase-js emits only SIGNED_IN when `verifyOtp` succeeds over an existing session. I found no screen that reaches sign-in while signed in, so I treat it as a latent inconsistency, not a live exposure.
- Confidence: likely (code reading; reachability unproven)
- Suggested fix: direction only. Dispatch the reset on any `userId` change, not only on sign-out.
- Live step implied: none.
- Fixed since the pinned commit: no. Both files are byte-identical in the current tree. Effective in the current tree: unknown, as above.

### F-MLB-06-S005 The cart, including free-text item notes, is not scoped to a user and is never cleared on sign-out

- Severity: low
- Aspect: X06 Privacy and data protection
- Where: apps/mobile/src/store/CartProvider.tsx:42-48 (single global AsyncStorage key `spicymeal.cart`, apps/mobile/src/lib/storageKeys.ts:13); no call to `cart.clear()` on sign-out
- Effective: yes
- What is wrong: the persisted cart is keyed by the device, not the customer, and nothing clears it when the customer signs out or another account signs in. Per-line notes (up to 140 characters of customer text, `ITEM_NOTE_MAX_LENGTH`) are stored in it.
- Evidence: CartProvider.tsx:47 `AsyncStorage.setItem(CART_KEY, JSON.stringify({ v: CART_SCHEMA_VERSION, items }))`. Search `\.clear()|clearCart|cart.clear` over apps/mobile/src: every hit is after an order (CheckoutScreen.tsx:327, :833, :883, :893, :924, :993, :1014; app/payment/return.tsx:59, :73), none on sign-out; the search found known positives, so the empty result for sign-out is meaningful. ProfileScreen.tsx:84-87 documents that a signed-out customer keeps browsing.
- How to reproduce or confirm: add a line with a note, sign out, sign in as someone else, open the cart.
- Impact: low. A guest cart carried into sign-in is probably intended (the menu is browsable as a guest), but the next account on a shared phone sees the previous person's lines and notes, and can place them. The server prices the items itself, so there is no money effect.
- Confidence: confirmed
- Suggested fix: direction only. Decide whether a cart should survive sign-out; if only guest-to-signed-in carry-over is wanted, clear on sign-out of a signed-in user and say so in the comment.
- Live step implied: none.
- Fixed since the pinned commit: no (CartProvider.tsx identical; no clear on sign-out in the current tree either). Effective in the current tree: yes.

### F-MLB-06-S006 AuthProvider startup sequence does not match its comments: status goes signed-in before the profile is fetched, the final `setStatus` is unconditional, and the header names the wrong session store

- Severity: low
- Aspect: X05 Authentication and session; X17 Documentation truth
- Where: apps/mobile/src/store/AuthProvider.tsx:1-3, :63-68, :99-114, :122-133
- Effective: yes
- What is wrong: (a) the comment at lines 63-68 says the first fetch is awaited so "callers like the startup gate keep their existing timing", and the file header promises no downgrade to Guest or 0 points. But supabase-js calls the `onAuthStateChange` callback with SIGNED_IN and INITIAL_SESSION before `getSession()` resolves, and that callback runs `setStatus('signed_in')` at once (line 126) while the profile is still null. The startup gate (`status === 'loading'`, app/index.tsx:93) is therefore released before the profile arrives. Screens read `profile?.loyaltyPoints ?? 0` (CheckoutScreen.tsx:459, ProfileScreen.tsx:81, :127), so a customer can briefly see 0 points. (b) Line 107 `if (mounted.current) setStatus('signed_in');` runs after `await loadProfile()` without checking that the session still exists. A SIGNED_OUT delivered during that await leaves `status: 'signed_in'` with `userId: null`. (c) Lines 2-3 say the session lives in "the RN AsyncStorage session store"; lib/supabase.ts:46 uses `secureSessionStorage` (keystore), and its header says the session is "no longer in AsyncStorage".
- Evidence: AuthProvider.tsx:122-126 `const { data: sub } = auth.onChange((uid) => { if (!mounted.current) return; setUserId(uid); if (uid) { setStatus('signed_in');`. Local run of supabase-js with a persisted unexpired session, subscribing right after calling `getSession()` exactly as the effect does: output order `onChange SIGNED_IN`, `onChange INITIAL_SESSION`, `getSession resolved, session=true` (script scratchpad/mlb06s_probe/order.mjs). The profile fetch uses `/auth/v1/` through `getUser()`, which `readTimeoutFetch` leaves without a timeout (lib/readTimeoutFetch.ts header), so a stalled network leaves the profile null while the status is already signed_in. AuthProvider.tsx:107 and lib/supabase.ts:46 quoted above.
- How to reproduce or confirm: run the order script above; for (b), make `getUser()` resolve late and emit a sign-out in between.
- Impact: a brief or, on a stalled connection, long period of "signed in with no profile": 0 loyalty points offered at checkout, name field empty. (b) is a narrow race. (c) is a stale comment that points a reviewer at the wrong store.
- Confidence: confirmed for (a) and (c); suspected for (b) (not executed)
- Suggested fix: direction only. Drive `status` from one place, set signed_in only after the first profile attempt settles, guard line 107 with the current user id, and correct the header.
- Live step implied: none.
- Fixed since the pinned commit: no. AuthProvider.tsx is byte-identical in the current tree. Effective in the current tree: yes.

### F-MLB-06-S007 A persisted cart is trusted without per-item validation, so a same-version payload with the wrong shape crashes the root provider

- Severity: low
- Aspect: X09 Concurrency and reliability
- Where: apps/mobile/src/features/cart/cartSchema.ts:52-64 (`parsePersistedCart`, outside this package) as consumed at apps/mobile/src/store/CartProvider.tsx:43, :53
- Effective: yes (latent: needs a payload whose shape does not match the code, with the schema version unchanged)
- What is wrong: `parsePersistedCart` checks only the envelope (`v === 2` and `items` is an array) and returns `env.items as CartItem[]`. `CartProvider` then runs `cartOrderSignature(items)` during render and `repriceCart` in an effect, both of which dereference `it.product.id`. A shape change to `CartItem` without a `CART_SCHEMA_VERSION` bump (the only guard, cartSchema.ts:46-51) throws inside the provider at the app root, and because the bad payload stays in storage the failure repeats on each launch.
- Evidence: cartSchema.ts:63-64 `if (env.v !== CART_SCHEMA_VERSION || !Array.isArray(env.items)) return []; return env.items as CartItem[];`. Executed with the real provider: stored `{"v":2,"items":[{"cartItemId":"x","quantity":1}]}` produced `Cannot read properties of undefined (reading 'id')` out of the render. A related minor point: `setItems(parsePersistedCart(raw))` at line 43 replaces, not merges, so lines added before the read completes are lost.
- How to reproduce or confirm: scratchpad/mlb06s_x/probe/cartBad.test.tsx.
- Impact: no known trigger today; the app has no test that changes `CartItem` and the version together. When one occurs, every installed build with an old payload would crash at launch until storage is cleared. Cost of the guard is small.
- Confidence: confirmed (the throw), suspected (that it is reachable in production)
- Suggested fix: direction only. Validate each item's required fields on read and drop what does not match.
- Live step implied: none.
- Fixed since the pinned commit: no (cartSchema.ts and CartProvider.tsx unchanged). Effective in the current tree: yes.

### F-MLB-06-S008 The RPC contract test checks two of the three trees that call RPCs, and says so only for "a shipped client"

- Severity: low
- Aspect: X11 Client and server contracts; X12 Tests
- Where: apps/mobile/src/services/rpcContractParity.test.ts:1078-1089 (`trees`), :8-28 (header scope); supabase/functions/**/index.ts
- Effective: yes
- What is wrong: only `apps/mobile/src` and `src` are scanned. The Edge Functions call `.rpc(` 73 times in 20 non-test files (38 distinct function names), all with named argument objects, and none of these is checked against the migration chain by this test. A migration that renames or drops a parameter of, for example, `claim_lazywait_sync_batch`, `finalize_order_refund` or `record_lazywait_sync` passes every gate; it fails only when the function runs. The reader also skips a `.schema('x')` client held in a variable (lines 594-599 test only the receiver text), though no code uses `.schema(` today.
- Evidence: test.ts:1078-1089 `const trees = [ { tree: 'apps/mobile/src', ... }, { tree: 'src', ... } ].map((t) => ({ ...t, ...readTree(t.tree) }));`. `grep -rn "\.rpc(" supabase/functions --include=*.ts` minus tests and fixtures: 73 lines, 20 files. A search for another generic check (`rpcContractParity|PGRST202` outside this test) found only per-function wiring tests (for example supabase/functions/_shared/adminAuthWiring.test.ts), none that replays the chain. Positive control: the same grep finds the known call `request_customer_pos_resend` in apps/mobile/src/services/api.ts:423. I ran the test as-is: 112 pass in under one second, so what it does cover works. I also read the SQL and TypeScript readers against the header's list of refused cases and found each implemented as claimed, and the header's factual claims (no expo-updates, `src/lib/campaigns.ts` imported only by its test, the by-name calls in `discounts_campaigns_test.sql` and `promo_disclosure_test.sql`) all check out.
- How to reproduce or confirm: add `supabase/functions` to `trees` in a scratch copy and run it; failures would list the calls it cannot read.
- Impact: the parity guarantee the test advertises does not extend to the server-side callers of the same functions. Edge Functions are redeployed on owner action rather than frozen in installed builds, so the blast radius is smaller than the app's, but the order of apply and deploy then carries the whole risk (CLAUDE.md section 8 already records such a case).
- Confidence: confirmed
- Suggested fix: direction only. Extend the trees, or add a Deno-side equivalent, and state the scope in the header.
- Live step implied: none.
- Fixed since the pinned commit: no. The test file is byte-identical in the current tree. Effective in the current tree: yes.

### F-MLB-06-S009 The three providers' behaviour is tested only by source-text assertions, which is why S002, S003 and S007 passed CI

- Severity: low
- Aspect: X12 Tests
- Where: apps/mobile/src/features/cart/repriceCart.test.ts:240-262 ("wiring" tests); no test imports `AddressProvider`, `AuthProvider` or `CartProvider` for execution
- Effective: yes
- What is wrong: the pure reducers (`addressBook.ts`, `profileCache.ts`, `cartOrderBody.ts`) are well tested. The provider code that wires them (epoch counters, hydration, retry timers, key rotation, sign-out) is covered by assertions that read the provider's source text. Example: `expect(cart).toMatch(/setIdempotencyKey\(uuidv4\(\)\);\s*\}, \[orderSignature\]\);/)` passes whatever hydration does. Such a check cannot fail on the defect in S002.
- Evidence: repriceCart.test.ts:255-259 `it('CartProvider rotates the key on the order body, and only there', ...)` with the regex above; a search for test files naming the providers (`AddressProvider|AuthProvider|CartProvider` in `*.test.ts(x)`) returned only quantityLimit.test.ts (reads CartProvider.tsx as text, line 55), repriceCart.test.ts (reads it as text) and addressBook.test.ts (a comment); none renders or calls a provider. The harness that exposed S002, S003 and S007 needed only the real provider, jsdom and three module stubs, all of which the root vitest config and its installed packages already support.
- How to reproduce or confirm: apply any of the three scratch harnesses named above to the repository's test tree.
- Impact: the two medium-and-low defects above shipped through a green pipeline and a pull-request review.
- Confidence: confirmed
- Suggested fix: direction only. Render each provider under jsdom with stubbed api and storage and assert key stability across hydration, write-versus-reload and sign-out behaviour.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree repriceCart.test.ts and the providers are unchanged. Effective in the current tree: yes.

### F-MLB-06-S010 `addresses.listMine()` has no owner filter and relies on RLS alone

- Severity: info
- Aspect: X01 Access control
- Where: apps/mobile/src/services/api.ts:618 (`listMine`), consumed at apps/mobile/src/store/AddressProvider.tsx:106
- Effective: no (not reachable today)
- What is wrong: `select('*').order('created_at')` carries no `customer_id` condition. The policy `addresses_staff_read` (supabase/migrations/20260707…_addresses.sql:42-45, `using (public.is_staff())`) lets a staff session read every customer's addresses, so a staff session using the customer app would load all of them into the book and offer them as its own saved addresses. `is_staff()` requires admin or accountant role and AAL2 (supabase/migrations/20260810…_staff_mfa_aal2.sql:52-64, `current_app_role() in ('admin', 'accountant') and public.jwt_has_aal2()`), and the customer app signs in by WhatsApp code and has no second factor, so a staff account cannot reach AAL2 there.
- Evidence: api.ts:618 `listMine: ... supabase.from('addresses').select('*').order('created_at')`; addresses.sql:43-45 quoted above; staff_mfa_aal2.sql:59-63 `public.current_app_role() in ('admin', 'accountant') and public.jwt_has_aal2()`.
- How to reproduce or confirm: on the local chain database, `set role authenticated` with claims for an admin at aal1 and at aal2, and select from `public.addresses`; I did not run this.
- Impact: none today. The function's name states an intention that only the policy set enforces.
- Confidence: likely
- Suggested fix: direction only. Add `.eq('customer_id', <session user>)`, which costs nothing.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree api.ts still has no owner filter on `listMine`. Effective in the current tree: no.
