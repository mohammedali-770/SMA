# MLB-06 findings: customer app RPC parity test and the auth, address and cart providers

Package files, read in full from disk at the pinned tree (blobs recomputed with
`git hash-object`, all four equal to `ledger.tsv`):

- `apps/mobile/src/services/rpcContractParity.test.ts`: 1-450, 451-850, 851-1129
- `apps/mobile/src/store/AddressProvider.tsx`: 1-233
- `apps/mobile/src/store/AuthProvider.tsx`: 1-171
- `apps/mobile/src/store/CartProvider.tsx`: 1-124

Method. Lenses §5.1 on every line and §5.5. Calls out of the package were
followed and read at the cited lines: `store/addressBook.ts:60-135`,
`store/profileCache.ts:1-60`, `store/index.tsx:1-60`,
`services/api.ts:70-99`, `:618-661`, `services/addressPayload.ts:175-220`,
`lib/supabase.ts:1-50`, `lib/secureSessionStorage.ts:1-30`,
`features/cart/cartSchema.ts:40-65`, `features/cart/CartScreen.tsx:26-31`,
`features/cart/quantityLimit.test.ts:50-73`, `features/cart/repriceCart.test.ts:235-275`,
`features/profile/AddressListScreen.tsx:55-175`, `features/profile/ProfileScreen.tsx:84-90`,
`features/account/DeleteAccountScreen.tsx:140-152`,
`features/checkout/CheckoutScreen.tsx:855-890`, `app/(auth)/login.tsx`,
`supabase/functions/order-intake/index.ts:300-325`,
`supabase/functions/_shared/rest.ts:475-491`,
`supabase/migrations/20261012120000_cancelled_orders_guard.sql:345-448`,
`vitest.config.ts`, `.github/workflows/design-system.yml:1-155`, and
`apps/mobile/node_modules/@supabase/auth-js/dist/main/GoTrueClient.js:3700-3740`
(auth-js 2.119.0).

Executed locally only:

- `npx vitest run apps/mobile/src/services/rpcContractParity.test.ts`: 112
  passed (9 customer-app calls, 69 staff-console calls). `git status` showed no
  change outside `results/` afterwards.
- Mutation in a scratch copy of `supabase/migrations` (outside the worktree):
  `request_customer_pos_resend(p_order_id uuid)` in
  `20261012120000_cancelled_orders_guard.sql:178` renamed to `p_id`. The call
  `api.ts:423` then fails (1 failed, 111 passed), so the header claim at
  `rpcContractParity.test.ts:25-28` holds.
- A scratch copy of the test with a third tree, `supabase/functions`, added
  (F-MLB-06-001).
- A scratch probe of `replay` and a clone of the chain template,
  `audit_mlb_06_1`, on PostgreSQL 16.15, dropped afterwards (F-MLB-06-002).
- A Node probe of auth-js 2.119.0 with an in-memory store and a failing fetch
  (F-MLB-06-007).

Checked and clean, recorded so later packages need not repeat it:

- The header's factual claims: `manual_only_pos_resend_test.sql:30` calls
  `request_customer_pos_resend(v_id)` positionally;
  `discounts_campaigns_test.sql:233` and `promo_disclosure_test.sql:153` call
  `compute_campaign_discount` by name; `src/lib/campaigns.ts` is imported only
  by its own test. "No migration used CASCADE on a drop" (`:84`) holds today,
  because any implicit drop fails the suite whatever is called, and it passes.
- The suite runs on every pull request in `design-system.yml` (`npm test`, no
  `paths:` filter), whose `design-system` context is required (CLAUDE.md §12).
- `CartProvider` sends no price: `cartOrderItems` produces ids, quantities,
  modifier ids and notes (`CartProvider.tsx:21`, `:118`). `subtotal`
  (`:120`) and `unitPrice` (`:88`, `:102`) are display values;
  `place_customer_order` reprices. The quantity cap is applied on every growth
  path (`:92`, `:93`, `:106`, `:108`, `:112`).
- `AuthProvider` ignores a profile result that raced a user switch
  (`profileCache.ts:52-54`), and its onChange handler stays synchronous as its
  comment at `:116-121` requires.
- `AddressProvider` error copy exists in both languages
  (`addressPayload.ts:176-194`).

### F-MLB-06-001 The RPC argument-name parity check stops at the two client trees, so Edge Function RPC calls on the payment and POS paths are unchecked

- Severity: medium
- Aspect: tests, correctness, failure
- Where: `apps/mobile/src/services/rpcContractParity.test.ts:1078-1089` (the
  `trees` list: `apps/mobile/src` and `src` only), `:653` (`.ts`/`.tsx` only);
  uncovered calls in `supabase/functions/**` (for example
  `payment-initiate/index.ts:443` `begin_payment_attempt`,
  `_shared/moyasarVerify.ts:392` `finalize_checkout_session`, `:472`
  `confirm_order_payment`, `lazywait-sync/index.ts:178-179`
  `claim_lazywait_sync_one`/`_batch`, `:202` `record_lazywait_sync`), and the
  raw `restRpc` helper `supabase/functions/_shared/rest.ts:483-491`
- Effective: yes
- What is wrong: the header frames the defect class as any migration that
  renames, drops or adds a required parameter of a called function
  (`:11-16`), but only the customer app and the console are scanned. Edge
  Functions make 74 `.rpc(` calls in non-test source
  (`grep -rn "\.rpc(" supabase/functions --include=*.ts | grep -v "\.test\.ts" | wc -l`),
  none of them checked. `restRpc` builds `/rest/v1/rpc/${fn}` by URL, which
  this reader refuses only inside the trees it scans (`:633-637`).
  `place_customer_order` happens to be covered, because the console sends the
  same nine keys (`src/lib/api.ts:884`) that `order-intake/index.ts:310-320`
  sends.
- Evidence: a scratch copy of the test with
  `{ tree: 'supabase/functions', anchor: { fn: 'claim_lazywait_sync_batch', keys: ['p_limit'] } }`
  added: 181 passed, 1 failed. Every readable Edge Function call is accepted
  today; the failure lists six unreadable shapes, among them
  `_shared/rest.ts:488` (raw `/rpc/` URL), `staff-accounts/index.ts:220` and
  `:236` (`record_admin_action` with a non-literal argument object). So there
  is no mismatch now; the gap is that one would not be caught.
- How to reproduce or confirm: in a scratch copy of the suite, add the tree
  above and run it; then rename a parameter of `record_lazywait_sync` in a
  scratch copy of the migrations and observe that the unmodified suite still
  passes.
- Impact: a migration that renames a parameter of a function only an Edge
  Function calls passes CI. Once applied, the deployed function gets PGRST202
  on that call: for `record_lazywait_sync` or the claim RPCs, orders stop
  reaching the kitchen; for `confirm_order_payment` or
  `finalize_checkout_session`, paid card orders are not confirmed. Migrations
  and function deploys are separate owner actions, so the window is real.
- Confidence: confirmed for the gap; no current mismatch.
- Suggested fix: add `supabase/functions` (excluding tests and fixtures) as a
  third tree, and teach the reader `restRpc(target, 'fn', { ... })`, or
  replace that call with the SDK.
- Live step implied: none.

### F-MLB-06-002 An ALTER FUNCTION RENAME or SET SCHEMA that matches no replayed definition is ignored silently, though the file says it fails rather than guesses

- Severity: low
- Aspect: tests, truth of comments
- Where: `apps/mobile/src/services/rpcContractParity.test.ts:534-535`
  (`replay`); claims at `:48-49` and `:319-324`
- Effective: yes
- What is wrong: for an `alter function … (args) rename to …` whose argument
  list does not normalise to a replayed signature, `affected` is empty and the
  loop does nothing. No problem is recorded, unlike an unmatched drop
  (`:514-524`). The `%TYPE` comment says such a function's later drop or
  replacement surfaces as a failure, but a rename does not, and Postgres does
  perform it.
- Evidence: scratch probe of `replay` on
  `create function public.f(p_a public.orders.id%type) …; alter function public.f(uuid) rename to f_old;`
  printed `LIVE [ 'public.f(orders.id%type)' ] UNMATCHED 0 PROBLEMS []` and
  `judge` accepted a call to `f`. On a clone of the chain template
  (PostgreSQL 16.15) the same two statements gave
  `NOTICE: type reference public.orders.id%TYPE converted to uuid`,
  `ALTER FUNCTION`, and `pg_proc` then held only `f_old(uuid)`.
- How to reproduce or confirm: the probe above against a copy of the file;
  the SQL on any local clone.
- Impact: small. The tree holds two files with `%TYPE` and five top-level or
  block `alter function` statements, none renaming a called function, so
  nothing is missed today. A future rename of a called function written with
  a type this reader normalises differently would pass.
- Confidence: confirmed.
- Suggested fix: record an unmatched ALTER RENAME/SET SCHEMA the way an
  unmatched drop is recorded, and fail it for a called function.
- Live step implied: none.

### F-MLB-06-003 The cart's idempotency key lives only in memory, so a relaunch after a lost order response gives the same persisted cart a new key

- Severity: medium
- Aspect: concurrency and idempotency, money
- Where: `apps/mobile/src/store/CartProvider.tsx:31` (key created with
  `useState(() => uuidv4())`), `:42-48` (only `items` are persisted),
  `:49-57` (rotation); consumer `features/checkout/CheckoutScreen.tsx:868`
- Effective: yes
- What is wrong: the comment at `:49-52` gives the key's purpose: "otherwise a
  retry after a lost response would place a second order". That holds within
  one process. The cart is written to `spicymeal.cart` but the key is not, so
  after the app is killed or crashes the hydrated cart gets a fresh key (`:31`,
  then rotated again by `:54-57` once hydration changes `orderSignature`).
  `place_customer_order` deduplicates only on `(customer_id, idempotency_key)`
  (`20261012120000_cancelled_orders_guard.sql:400-403`).
- Evidence: the quoted lines; `JSON.stringify({ v: CART_SCHEMA_VERSION, items })`
  at `:47` is the only write. The online path has its own resume slot
  (`pendingSessionStore`, recorded under MCO-02); a cash order has none.
- How to reproduce or confirm: on a device, place a cash order with the
  network cut after the request leaves (or kill the app while "Placing"),
  relaunch, and place again from the restored cart: two orders exist.
- Impact: a customer who was not shown a result, relaunches and taps Place
  again sends a second order to the kitchen. It needs a lost response and a
  relaunch, and the customer may check My Orders first, so it is uncommon.
- Confidence: likely; the client and server code are read, the device run was
  not done.
- Suggested fix: persist the key with the cart (same envelope) and keep the
  existing rotation rule.
- Live step implied: a new EAS build.

### F-MLB-06-004 The persisted cart, notes included, survives sign-out and account deletion

- Severity: low
- Aspect: session and storage, data
- Where: `apps/mobile/src/store/CartProvider.tsx:42-48`; `AuthProvider.tsx:149-157`;
  `features/account/DeleteAccountScreen.tsx:145-152`
- Effective: yes
- What is wrong: `spicymeal.cart` is device-wide and nothing removes it.
  Keeping the cart through sign-in is intended (`CartScreen.tsx:28-29`).
  Keeping it through sign-out and deletion means the next account on the
  phone sees the previous customer's lines and free-text notes and can order
  them.
- Evidence: `CART_STORAGE_KEY` is referenced only at `CartProvider.tsx:4`,
  `:43`, `:47` and in two key-pinning tests (`grep -rn CART_STORAGE_KEY
  apps/mobile/src`, which finds the known import, so the search works).
  `signOut` does not touch the cart, and `clear()` (`:115`) has no sign-out
  caller.
- How to reproduce or confirm: add items with a note, sign out, sign in as a
  different account, open the cart.
- Impact: small; notes can carry personal text. Same class as F-MCA-02-007.
- Confidence: confirmed.
- Suggested fix: clear the cart on sign-out and deletion, or at least on
  deletion and on a sign-in by a different user.
- Live step implied: a new EAS build.

### F-MLB-06-005 A direct switch from one account to another keeps the previous account's addresses on screen

- Severity: low
- Aspect: session and storage, data
- Where: `apps/mobile/src/store/AddressProvider.tsx:130-141`;
  `store/addressBook.ts:72-75` (`load_start` keeps the list), `:88-92`
  (`load_failure` keeps it)
- Effective: yes
- What is wrong: the effect says it will "reload on a user switch", and does,
  but it never dispatches `signed_out` when `userId` changes from one id to
  another. The reducer keeps the current list on `load_start` and on
  `load_failure`, so the previous account's addresses stay visible while the
  new load runs, and for the whole session if it fails four times. The
  profile cache drops the old profile at once in the same situation
  (`profileCache.ts:49-51`).
- Evidence: the quoted lines. A switch without a sign-out is reachable:
  `LoginScreen` has no signed-in guard (no `useAuth` or `status` in
  `features/auth/LoginScreen.tsx`; the same grep finds `useAuth` in
  `ProfileScreen.tsx`), and on the web export `/login` can be opened directly.
- How to reproduce or confirm: on the web export signed in as A, open
  `/login`, sign in as B with the network throttled, and open Saved
  addresses.
- Impact: small. The person who switches already had A's session on this
  device. An address id of A sent in B's order should be refused by the
  server.
- Confidence: likely; the reducer and effect are read, the device run was not
  done.
- Suggested fix: when `userId` changes to a different non-null id, dispatch
  `signed_out` before `load()`.
- Live step implied: a new EAS build; the web `/app` ships on merge.

### F-MLB-06-006 A reload started during an address write discards the write's local result, and can leave the row busy

- Severity: low
- Aspect: concurrency, failure
- Where: `apps/mobile/src/store/AddressProvider.tsx:63-67`, `:101`,
  `:162-173`; caller `features/profile/AddressListScreen.tsx:60-64`
- Effective: yes
- What is wrong: `load()` increments `loadSeq` (`:101`), the same epoch a
  write checks before applying (`:166`, `:169`). A pull-to-refresh during a
  delete or set-default therefore drops the write's `removed`/`upserted`
  event. If the reload's `listMine()` was answered before the write
  committed, the book shows the old state until the next reload. If the
  reload fails, `load_failure` does not clear `pending`
  (`addressBook.ts:88-92`), and the write's own success or failure is never
  dispatched, so the row stays `busy` (`AddressListScreen.tsx:156`). The
  comment at `:144-151` explains the guard only for sign-out.
- Evidence: the quoted lines.
- How to reproduce or confirm: in Saved addresses, delete an address and pull
  to refresh before the delete returns, with the network slow.
- Impact: small: a stale list or a stuck spinner until the next refresh. The
  server stays the authority for whether an address exists.
- Confidence: likely (code read; not run).
- Suggested fix: give writes their own guard keyed on the user, not on the
  load cycle, or clear `pending` on `load_success` and `load_failure`.
- Live step implied: a new EAS build.

### F-MLB-06-007 A cold start runs up to three profile fetch cycles and reports signed-in before the profile has loaded, contrary to the comments

- Severity: low
- Aspect: correctness, truth of comments
- Where: `apps/mobile/src/store/AuthProvider.tsx:63-67`, `:99-114`,
  `:122-133`
- Effective: yes
- What is wrong: the comments say the first attempt is awaited so "callers
  like the startup gate keep their existing timing" (`:64-65`), with
  `setStatus('signed_in')` after `await loadProfile()` (`:106-107`). With a
  stored session, auth-js delivers `SIGNED_IN` and then `INITIAL_SESSION` to
  the handler before `getSession()` resolves. The handler sets `signed_in` at
  once (`:126`), and both events start a deferred `loadProfile` (`:131-133`:
  first the user changed, then `!prev.profile`), on top of the initial path's
  own. Each new cycle cancels the previous one, so up to three `getUser` plus
  profile requests are sent and the status is `signed_in` with no profile
  until the last one returns.
- Evidence: Node probe with auth-js 2.119.0 from `apps/mobile/node_modules`, a
  stored unexpired session, and calls made in the provider's order
  (`getSession()` first, then `onAuthStateChange`). Output:
  `onChange SIGNED_IN: u-1`, `onChange INITIAL_SESSION: u-1`,
  `getSession resolved: u-1`.
- How to reproduce or confirm: the probe; on a device, count `/auth/v1/user`
  and `profiles` requests at cold start.
- Impact: small: extra requests at every launch, and screens that read
  `status === 'signed_in'` see `profile === null` briefly.
- Confidence: confirmed for event order; the request count is inferred from
  the code.
- Suggested fix: rely on one path (the event handler or the initial
  `getSession`), and correct the comments.
- Live step implied: a new EAS build.

### F-MLB-06-008 AuthProvider says the session is stored in AsyncStorage; on native it is in the keystore

- Severity: low
- Aspect: truth of comments
- Where: `apps/mobile/src/store/AuthProvider.tsx:2-3`, `:98`
- Effective: yes
- What is wrong: "the RN AsyncStorage session store configured in
  lib/supabase.ts" and "reads the persisted AsyncStorage session".
  `lib/supabase.ts:5-7` says the session is in the device keystore "and no
  longer in AsyncStorage", with `storage: sessionStorage` at `:46` from
  `secureSessionStorage.ts`, where AsyncStorage is the web backend only.
- Evidence: the quoted lines.
- How to reproduce or confirm: read the three files.
- Impact: a reader judging what survives a backup or a second account is
  pointed at the wrong store.
- Confidence: confirmed.
- Suggested fix: say keystore on native, AsyncStorage on web.
- Live step implied: none.

### F-MLB-06-009 The three providers' lifecycle logic has no executed test; only reducers and source-text pins are tested

- Severity: medium
- Aspect: tests, concurrency, session and storage
- Where: `apps/mobile/src/store/AddressProvider.tsx:63-174`,
  `AuthProvider.tsx:43-157`, `CartProvider.tsx:31-71`; the tests
  `store/addressBook.test.ts`, `store/profileCache.test.ts`,
  `features/cart/quantityLimit.test.ts:50-59`,
  `features/cart/repriceCart.test.ts:245-263`
- Effective: yes
- What is wrong: the epoch guards that keep one customer's addresses or
  profile from landing in the next session (`AddressProvider.tsx:135`,
  `:166`, `:169`; `AuthProvider.tsx:135`, `:152`), the cart hydration, and
  the idempotency-key rotation are exercised by no test that runs them. The
  reducers are tested, but the provider decides when they are called. The
  cart wiring tests assert substrings of the source; `quantityLimit.test.ts:8`
  reads the file without removing comments, so a comment holding the expected
  text satisfies `toContain` (`repriceCart.test.ts:241` does strip comments).
- Evidence: `grep -rln "AuthProvider\|AddressProvider\|CartProvider"` over
  test files finds only the two source-pin suites and `addressBook.test.ts`,
  which mentions the provider in a comment. `vitest.config.ts:10-12` says
  mobile suites must not import React Native, which is why.
- How to reproduce or confirm: delete the `seq === loadSeq.current` check at
  `AddressProvider.tsx:166` and run `npm test`: nothing fails.
- Impact: a regression of a cross-account guard, or of the key rotation
  behind order deduplication, would pass CI.
- Confidence: confirmed that no test runs the providers; the mutation was not
  run.
- Suggested fix: move each provider's effect logic into a framework-free
  controller with the timers and API injected, and test sign-out during a
  load or write, user switch, and key rotation.
- Live step implied: none.

### F-MLB-06-010 Items added before the cart finishes hydrating are overwritten and not persisted

- Severity: info
- Aspect: correctness
- Where: `apps/mobile/src/store/CartProvider.tsx:42-48`
- Effective: yes
- What is wrong: hydration calls `setItems(parsePersistedCart(raw))`, which
  replaces anything already added, and the persist effect returns early while
  `hydrated.current` is false.
- Evidence: the quoted lines.
- How to reproduce or confirm: add an item before AsyncStorage answers (only
  feasible with a slow storage read).
- Impact: practically none: the read is local and the menu loads over the
  network first.
- Confidence: confirmed for the code; reachability suspected.
- Suggested fix: merge on hydration, or block adds until it finishes.
- Live step implied: none.
