# MLB-05 findings: customer app data layer (`services/api.ts`) and its variant-availability test

Package files, read in full from disk at the pinned tree (blobs recomputed with
`git hash-object`, both equal to `ledger.tsv`): `apps/mobile/src/services/api.ts`
in two ranges (1-400, 401-788) and
`apps/mobile/src/services/catalogVariantAvailability.test.ts` in one (1-65).

Method. Lenses §5.1 on every line and §5.5. Calls out of the package were
followed and read at the cited lines: `apps/mobile/src/store/AuthProvider.tsx:95-157`,
`apps/mobile/src/features/profile/ProfileScreen.tsx:84-90`,
`apps/mobile/src/features/account/DeleteAccountScreen.tsx:140-152`,
`apps/mobile/src/features/notifications/pushRegistration.ts:78-160`,
`apps/mobile/src/lib/supabase.ts:1-65`, `apps/mobile/src/lib/secureSessionStorage.ts:20-56`,
`apps/mobile/src/lib/orderSelect.ts:141`, `apps/mobile/src/lib/catalogSelect.ts:155-170`,
`apps/mobile/src/lib/mappers.ts:150-215`, `apps/mobile/src/features/checkout/CheckoutScreen.tsx:370-385`, `:877-892`,
`apps/mobile/src/features/checkout/view/CouponRow.tsx:1-50`,
`apps/mobile/src/features/legal/LegalListScreen.tsx:25`,
`apps/mobile/src/store/CartProvider.tsx:31`, `:56`,
`supabase/functions/order-intake/index.ts:312-320`,
`supabase/functions/payment-initiate/index.ts:38-90`, `:200-210`, `:360-400`, `:500-560`,
`supabase/functions/payment-verify/index.ts:40-55`,
`supabase/functions/account-delete-request/index.ts:70-164`,
`src/lib/supabase.ts:20-28`, `vercel.json:7-15`, `apps/mobile/app.json:117`,
and the sign-out implementation of the auth-js the mobile lockfile pins
(`apps/mobile/package-lock.json:3131-3133`, auth-js 2.119.0,
`apps/mobile/node_modules/@supabase/auth-js/dist/main/GoTrueClient.js:3452-3520`).

Executed locally only:

- A clone of the chain template, `audit_mlb_05_1` (dropped afterwards).
  Signatures read from `pg_proc` for all eight RPCs this file calls; every
  argument name in `api.ts` matches a declared parameter and every parameter
  without a default is sent (`begin_checkout_session` 8 of 8,
  `preview_loyalty_points` 6 of 6, `validate_coupon` 2, `register_push_device`
  5, `deactivate_push_device` 1, `request_customer_pos_resend` 1,
  `export_my_data` 0, `whatsapp_login_enabled` 0). `place_order` is not
  executable by `authenticated` (it is reached only through `order-intake`),
  which matches the removal of `orders.place()` recorded at `api.ts:325-336`.
- Every select in the file was executed in a rolled-back transaction as the
  role that issues it (`anon` for the catalog, legal and login flag;
  `authenticated` with a synthetic `sub` for profile, orders with nested
  items and modifiers, comp, addresses, push devices, deletion requests and
  both settings re-reads). All resolved without a privilege or name error;
  per-column `has_column_privilege` agrees (every `CUSTOMER_ORDER_SELECT`
  column of `orders` is granted; `comp_members` grants only `profile_id` and
  `is_active`, exactly the two selected at `api.ts:589`).
- `vitest run apps/mobile/src/services/catalogVariantAvailability.test.ts`:
  5 tests pass. Mutation in a scratch copy of `apps/mobile/src` (deleted
  afterwards): throwing on error kills 2 cases, dropping `?? []` kills 1,
  reading another table kills 1. `git status` unchanged afterwards.
- A local Node probe of auth-js 2.119.0 with an in-memory store and a fake
  fetch (F-MLB-05-001).

Checked and clean, recorded so later packages need not repeat it: the
`order-intake` body keys (`api.ts:348-356`) are the ones the function reads
(`order-intake/index.ts:312-320`); `payment-verify` accepts `action: 'abandon'`
(`payment-verify/index.ts:52`); `place_order` and `compute_order_snapshot` read
comp membership by `profile_id` exactly as `readComped` does, so a
phone-only comp row is invisible to both; the lazy-expiry predicate the
comment at `api.ts:159-163` claims is present in both money-path functions
(`bva.snoozed_until is null or bva.snoozed_until > now()`); the
`account_deletion_requests` active-status list at `api.ts:764` is the
server's list (`account-delete-request/index.ts:107-114`) and the CHECK's eight
values minus `completed` and `failed`; `payment_status` has only `pending`
and `paid`, so the My Orders filter at `api.ts:387` cannot hide a refunded
paid order; `legal_documents.document_type` is unique, so `maybeSingle()` at
`api.ts:302` cannot fail on duplicates.

### F-MLB-05-001 Sign-out ignores a failed logout, so an offline sign-out leaves the customer signed in

- Severity: medium
- Aspect: session and storage; failure; authorization
- Where: `apps/mobile/src/services/api.ts:93-95` (`auth.signOut`); consumers
  `apps/mobile/src/store/AuthProvider.tsx:149-157`, `apps/mobile/src/features/profile/ProfileScreen.tsx:88-90`
- Effective: yes (every native and web build of this commit; auth-js 2.119.0 is what `apps/mobile/package-lock.json:3131-3133` pins)
- What is wrong: `auth.signOut` is `await supabase.auth.signOut();` and
  discards the returned `{ error }`. With the default `global` scope, auth-js
  removes the stored session only after the server logout succeeds, or fails
  with 401, 403 or 404; any other failure, including a network error, returns
  the error and keeps the session (`GoTrueClient.js:3488-3517`: the
  `return finish(this._returnResult({ error }))` precedes
  `if (scope === 'global') { await removeCurrentSession(); }`). AuthProvider
  then sets `signed_out` unconditionally (`AuthProvider.tsx:150-156`), so the
  screen says the customer is a guest while the keystore still holds a valid
  refresh token that was not revoked.
- Evidence: probe output with auth-js from `apps/mobile/node_modules`,
  logout request failing with `TypeError('Network request failed')`:
  `signOut() error: AuthRetryableFetchError: Network request failed`,
  `session still in storage: true`, `getSession() user after signOut: u-1`,
  events `INITIAL_SESSION,SIGNED_IN` (no `SIGNED_OUT`). With the network
  restored, the same call returns `error: null` and the session is removed.
  On the next launch `AuthProvider.tsx:101-107` reads `auth.getSession()` and
  sets `signed_in`; within the same run, the next `TOKEN_REFRESHED` event
  reaches `onChange` with the old user id and `AuthProvider.tsx:124-133` sets
  `signed_in` again.
- How to reproduce or confirm: run a script that constructs `GoTrueClient`
  from `apps/mobile/node_modules/@supabase/auth-js` with a memory storage and
  a fetch that answers `/user` and throws for `/logout`, call `setSession`
  with an unexpired unsigned JWT, then `signOut()`, and read storage. On a
  device: enable airplane mode, sign out from Profile, relaunch the app.
- Impact: a customer who signs out on a poor connection (or during an Auth
  outage) is not signed out. On a shared or handed-over phone the next person
  gets the previous customer's orders, addresses, phone and the ability to
  place cash orders on that account, after a relaunch or the next token
  refresh. Account deletion is not affected in practice: the server revokes
  the user's sessions first (`account-delete-request/index.ts:136-146`), so
  the client's logout then gets an answer auth-js treats as signed out.
- Confidence: confirmed for the library behaviour and for `api.ts` discarding
  the error; likely for the device-level re-sign-in, inferred from
  `AuthProvider.tsx:101-133` rather than run on a device.
- Suggested fix: check the error from `signOut()`, and on failure fall back to
  `signOut({ scope: 'local' })` (which removes the local session before the
  request) and tell the customer the server-side revoke did not complete.
- Live step implied: a new EAS build to reach installed apps; the web `/app`
  ships on merge (`CLAUDE.md` §13).

### F-MLB-05-002 Own-row reads rely on RLS alone, and on the web export an admin session makes them return every customer's rows

- Severity: low
- Aspect: authorization; data; session and storage
- Where: `apps/mobile/src/services/api.ts:383-389` (`orders.listWithItems`),
  `:618` (`addresses.listMine`), `:760-770` (`accountDeletion.current`);
  policies `orders_select_own_or_staff`, `addresses_staff_read`,
  `account_deletion_requests_staff_read`
- Effective: yes on the web export (`/app`); no on native builds, which have
  no MFA step and so never hold an AAL2 session
- What is wrong: these three reads carry no `customer_id` / `user_id` filter
  and rely on RLS to mean "mine". RLS also admits `is_staff()` (admin or
  accountant at AAL2). The web export stores its session in `localStorage`
  (`secureSessionStorage.ts:54-56` uses AsyncStorage on web, which writes
  `window.localStorage`) under supabase-js's default key
  `sb-<project-ref>-auth-token`, the same key the console uses
  (`src/lib/supabase.ts:26-28` sets no `storageKey`), and `/app` is served
  from the console's origin (`vercel.json:7-15`, `app.json:117`). An
  administrator signed in to the console who opens `/app` in the same browser
  is therefore an AAL2 staff session there: My Orders lists the latest 20
  orders of all customers, the address book lists every customer's
  addresses, and the delete-account screen reads the newest in-flight
  deletion request of any customer as the admin's own.
- Evidence: on the local clone (where `jwt_has_aal2()` is stubbed to
  `select true;`, so AAL is not exercised), with an admin profile A and a
  customer B owning one address and one queued deletion request, as
  `authenticated` with `sub` A: `select count(*), bool_and(customer_id <> auth.uid()) from public.addresses` returned `1|t`, and the
  `accountDeletion.current` predicate over `account_deletion_requests`
  returned `1|t`. `pg_policies` shows `addresses_staff_read ... is_staff()`,
  `account_deletion_requests_staff_read ... is_staff()`,
  `orders_select_own_or_staff ... (customer_id = auth.uid()) OR is_staff()`.
  `grep -rln "mfa\.\|challengeAndVerify\|aal2" apps/mobile/src` finds
  nothing; the same search over `src` finds `src/components/StaffMfaGate.tsx`.
- How to reproduce or confirm: local clone as above; in a browser, sign in to
  the console with TOTP, open `/app` on the same origin, open My Orders.
- Impact: no privilege is gained (staff can read these rows in the console),
  but customer addresses and other customers' orders appear in a customer
  surface as the admin's own, and the delete-account flow can show a state
  that belongs to someone else. place_order still refuses another customer's
  address (`where id = p_address_id and customer_id = v_customer`). Signing
  out of either surface also signs out the other.
- Confidence: confirmed for the query results on the local harness; likely
  for the shared browser session, inferred from the storage key and origin
  and not run in a browser.
- Suggested fix: filter each own-row read by the session's user id as well,
  and give the web export its own `storageKey`.
- Live step implied: none for the filter beyond a web deploy (ships on merge)
  and an EAS build for native.

### F-MLB-05-003 Push-device comments describe a registration and deactivation model the code no longer has

- Severity: low
- Aspect: truth of comments; notifications
- Where: `apps/mobile/src/services/api.ts:698-701`, `:727`
- Effective: yes (comments in shipped source)
- What is wrong: `:699-701` says registration "happens ONLY after the
  customer turns a notification toggle on (clear-context permission flow)".
  Registration is also made by the first-run consent screen and by the
  sign-in claim (`registerThisDevice` callers include
  `features/onboarding/useFirstRunPermissions.ts` and
  `features/notifications/usePushDeviceSync.ts`, matching `CLAUDE.md` §7).
  `:727` says `deactivateToken` is the "sign-out path; works across owners".
  Sign-out no longer deactivates (§7), the only callers are the Profile
  opt-out and account deletion (`pushRegistration.ts:149`,
  `DeleteAccountScreen.tsx:149`), and the RPC is owner-scoped: its body ends
  `where expo_push_token = trim(p_token) and customer_id = auth.uid();`.
- Evidence: the quoted lines; `pg_proc.prosrc` of `deactivate_push_device`
  on the local clone. The `:727` half was already recorded as part of
  F-DBM-26 (results/findings/DBM-26.md line 66); the `:699-701` half is new.
- How to reproduce or confirm: read the cited lines against
  `grep -rln "registerThisDevice" apps/mobile/src`.
- Impact: a maintainer reading the data layer gets the pre-2026-08-20 consent
  model and believes the RPC can silence a device another account owns; both
  matter on the live customer push channel.
- Confidence: confirmed.
- Suggested fix: rewrite both comments to the current model.
- Live step implied: none.

### F-MLB-05-004 Three other comments in `api.ts` contradict the code

- Severity: low
- Aspect: truth of comments
- Where: `apps/mobile/src/services/api.ts:9-10`, `:159-160`, `:233`
- Effective: yes (comments in shipped source)
- What is wrong: (1) `:9-10` says "orders are created ONLY via the
  place_order RPC". Card and zero-total orders are created by
  `insert_order_from_snapshot`, called from `begin_checkout_session` and
  `finalize_checkout_session`; `checkout.begin` at `:441-451` is in this file.
  (2) `:159-160` says `snoozed_until` "is selected, unlike the two above",
  but the two above select `*` (`:147`, `:154`), which includes
  `snoozed_until` for both tables; what differs is that only the variant
  matrix applies it (the product/option side is F-MLB-01-003). (3) `:233`
  says "Same shape and same reason as `readLoyaltyPickupOnly` above"; that
  function no longer exists (renamed, per `:205-206`), and
  `features/checkout/loyaltySettingsReread.test.ts:279` asserts the name is
  gone from the checkout screen.
- Evidence: on the local clone, `select proname from pg_proc where prosrc ilike '%insert_order_from_snapshot(%'` returns `begin_checkout_session`
  and `finalize_checkout_session`; `grep -rln readLoyaltyPickupOnly apps/mobile/src`
  finds only the test that asserts its absence.
- How to reproduce or confirm: as above.
- Impact: the header is the first thing a reader of the trust boundary sees,
  and it omits the path that creates every card order.
- Confidence: confirmed.
- Suggested fix: correct the three comments.
- Live step implied: none.

### F-MLB-05-005 Three different Edge Function error conventions in one file

- Severity: info
- Aspect: dead and duplicate code; failure
- Where: `apps/mobile/src/services/api.ts:315-322` (`functionErrorText`),
  `:475-484` (`invokePaymentFn`), `:774-786` (`accountDeletion.sendOtp`, `.submit`)
- Effective: yes
- What is wrong: `invokePaymentFn` re-implements `functionErrorText` inline,
  with a weaker check (`if (b?.error) msg = b.error` accepts a non-string
  body field, which would become `"[object Object]"`), and the two
  account-deletion calls read neither, throwing supabase-js's generic
  "Edge Function returned a non-2xx status code" and dropping the server's
  `code` (`verification_required`, `request_failed`,
  `account-delete-request/index.ts:120`, `:134`).
- Evidence: the quoted lines. Today every account-deletion outcome a customer
  can trigger is a 200 except those two, and the screen shows a generic error
  for both, so nothing is lost now.
- How to reproduce or confirm: read the cited lines.
- Impact: none today; a future server refusal on those paths would reach the
  customer as an untranslatable generic message.
- Confidence: confirmed.
- Suggested fix: one helper for every `functions.invoke` in the file.
- Live step implied: none.

### F-MLB-05-006 `variantAvailability` swallows every error silently, and its test cannot see the selected columns

- Severity: info
- Aspect: failure; tests
- Where: `apps/mobile/src/services/api.ts:181-187`;
  `apps/mobile/src/services/catalogVariantAvailability.test.ts:28-30`, `:47-50`
- Effective: yes
- What is wrong: any error, not only the missing-table case the comment
  justifies, returns `[]` with no log, Sentry event or counter, and the test
  pins that for `permission denied` too. A permanent fault (a revoked grant,
  a renamed column) would therefore show every closed size as on sale with
  nothing reporting it; `place_order` and `compute_order_snapshot` still
  refuse at checkout. Separately, the test's mock is
  `{ select: () => Promise.resolve(result) }`, so dropping `snoozed_until`
  from the select list would pass every case, and the matrix would then treat
  every timed closure as permanent (stricter than the server).
- Evidence: mutants run in a scratch copy: throw-on-error killed by `:41` and
  `:47`, removing `?? []` killed by `:52`, reading another table killed by
  `:59`. The column-list mutant was not run; by construction the mock ignores
  the argument.
- How to reproduce or confirm: as above.
- Impact: diagnosis only; no money or access effect, since the server is the
  authority.
- Confidence: confirmed.
- Suggested fix: report the swallowed error to telemetry, and assert the
  select argument in the test.
- Live step implied: none.

## Reconciliation

Third step of PLAN section 4, Phase 4. Reconciler: a session that had read both
finding files and both coverage files, then opened the code itself. Pinned tree
`fe53628`; current tree `auditcur3` at `50a2241`. Nothing outside `results/` was
changed and nothing live was touched. Executed locally only: a probe of the
mobile lockfile's auth-js 2.119.0 (in-memory storage, a `fetch` that throws
`TypeError('Network request failed')`), `pg_policies`, `pg_proc` and
`information_schema` reads on `sma_chain_template`, and one rolled-back
transaction on a clone (`audit_mlb_05_r2`, dropped afterwards). No refutations,
so no "Refuted at reconciliation" line was added above.

Line numbers below are the pinned tree's unless a `tip` path is given. At the
tip `api.ts` is six lines longer in the region after `signOut`.

| id            | made by                                                      | outcome                          | one-line evidence                                                                                                                                                                                                                                                                                                                                                                              |
| ------------- | ------------------------------------------------------------ | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-MLB-05-001  | both (same defect as S002)                                   | confirmed, medium both           | `api.ts:93-95` is `await supabase.auth.signOut();`. The probe on auth-js 2.119.0 returned `signOut err AuthRetryableFetchError stored true`. Fixed at tip: `api.ts:98-101` throws on error and both callers catch (`ProfileScreen.tsx:88-99`, `DeleteAccountScreen.tsx:148-158`).                                                                                                              |
| F-MLB-05-002  | first only                                                   | confirmed, low                   | `pg_policies`: `orders_select_own_or_staff`, `addresses_staff_read`, `account_deletion_requests_staff_read` all admit `is_staff()`. Clone: user A sees 0 addresses, then with `test.is_admin` sees 1 owned by B. Neither Supabase client sets `storageKey` (`src/lib/supabase.ts:26-28`, `apps/mobile/src/lib/supabase.ts:41-53`). Shared browser session not run. Present at tip (`api.ts:389-395`, `:644`, `:786-793`). |
| F-MLB-05-003  | both (same as S005 a, b)                                     | confirmed, low both              | `api.ts:699-701` and `:727` quoted; `pg_proc` body of `deactivate_push_device` ends `where expo_push_token = trim(p_token) and customer_id = auth.uid();`; `registerThisDevice` is also called from `useFirstRunPermissions.ts` and `usePushDeviceSync.ts`. Present at tip (`:725`, `:753`).                                                                                                    |
| F-MLB-05-004  | both for item 3 (S005 c); first only for items 1 and 2      | confirmed, low                   | `api.ts:9-10` says orders are created only via `place_order`; `pg_proc` search for `insert_order_from_snapshot(` returns `begin_checkout_session` and `finalize_checkout_session`. `:159-160` says "unlike the two above" while `:147` and `:154` select `*` and the tables carry `snoozed_until`. `:233` names `readLoyaltyPickupOnly`, which has no definition. All present at tip (`:9`, `:165`, `:239`). |
| F-MLB-05-005  | both (second read covers the `invokePaymentFn` half in S004) | confirmed, info                  | `api.ts:315-322` checks `typeof body.error === 'string'`; `:475-484` checks `if (b?.error)`; `:774-786` read neither. `account-delete-request/index.ts:120` and `:134` return a `code` that the client drops. Present at tip (`:501-506`).                                                                                                                                                      |
| F-MLB-05-006  | both (same site as S003; the test-mock half is first only)   | confirmed, info                  | `api.ts:181-187` `if (error) return [];`. The test mock is `from.mockReturnValue({ select: () => Promise.resolve(result) })` (`catalogVariantAvailability.test.ts:29`), so the column list is never asserted. The consumer effect the first read missed is S003. Test file unchanged at tip; swallow at `api.ts:191`.                                                                            |
| F-MLB-05-S001 | second only                                                  | confirmed, medium                | Probe: `getUser {"user":null,"err":"AuthRetryableFetchError:Network request failed"}`. `api.ts:96-99` then returns `null`; `AuthProvider.tsx:75-77` dispatches `fetch_success` with `profile: null`, which `profileCache.ts` applies as authoritative, and the `catch` retry path is never reached. `CheckoutScreen.tsx:448` calls `refreshProfile` expecting the balance to be kept. Unchanged at tip (`api.ts:102-105`; `AuthProvider.tsx` and `profileCache.ts` byte-identical). |
| F-MLB-05-S002 | both (same defect as 001)                                    | confirmed, duplicate of 001      | Same probe and same lines as 001. Count once. The sentence "the session of an account queued for deletion also stays usable" is overstated: `account-delete-request/index.ts:136-146` revokes globally first and the database lock applies at once. Only the local stored session is at stake.                                                                                                 |
| F-MLB-05-S003 | both (same site as 006; effect described by second only)     | downgraded, medium to low        | Mechanism confirmed: `CatalogProvider.tsx:256-272` puts `catalog.variantAvailability()` inside `Promise.all`; a lone failure gives `[]`, `setVariantAvailability(next.variants)` clears closed sizes and `next` is returned as a fresh snapshot. Downgraded because the swallow is the documented, accepted direction (`api.ts:170-180`), it needs one of four requests to fail alone and per-size closing to be in use, and `place_order` still refuses. Present at tip (`CatalogProvider.tsx` identical). |
| F-MLB-05-S004 | second only for `note` drift, duplicate shape and `DbOrder`; `invokePaymentFn` half overlaps 005 | confirmed, low                   | `PlaceOrderInput.items` (`api.ts:280`) omits `note`; `cartOrderBody.ts:9-15` and `CartProvider.tsx:21` include it; `placeAndSync` forwards `input.items` whole (`:350`), so runtime is correct. `grep -n "DbOrder\b"` returns `:32` (import) and `:327` (comment). Present at tip (`:286`, `:32`).                                                                                          |
| F-MLB-05-S005 | both for a, b, c (= 003, 004 item 3); second only for d      | confirmed, low                   | Item d: `api.ts:578` says `refreshAvailability` is "a few lines earlier in the same function"; `grep -n refreshAvailability api.ts` returns only that comment, and the function is in `CatalogProvider.tsx`. Present at tip (`:604`).                                                                                                                                                         |
| F-MLB-05-S006 | second only                                                  | confirmed, low, scope narrowed   | `information_schema.columns`: `branch_product_availability` and `branch_modifier_availability` carry `reason_code`, `changed_at`, `source`; `anon` holds SELECT and the policies are `using (true)`. `product_modifier_groups` has only `product_id`, `group_id`, `sort_order`, so the third table leaks nothing today. Reads at `api.ts:147` and `:154` (the report's `:153` is the tip numbering). Present at tip (`:151`, `:153`, `:160`). |

Counts. Distinct defects: 11. Made by both readers: 5 (sign-out, push comments,
the `:233` comment, the error-convention duplication, the `variantAvailability`
swallow). First read only: 2 (F-MLB-05-002, and comment items 1 and 2 of
F-MLB-05-004). Second read only: 4 (S001, the S004 type drift and unused import,
S005 item d, S006). Refuted: 0. Severity changed: 1 (S003, medium to low).

Findings the second read made that the first lacked, which stand under their
S ids: **F-MLB-05-S001** (medium), **F-MLB-05-S003** (now low), **F-MLB-05-S004**
(low), **F-MLB-05-S006** (low), and item d of **F-MLB-05-S005** (low). S002 is
the first read's 001 and is not a new finding. No critical or high finding
exists in this package after reconciliation.

What the disagreements say. The two reads agree on every defect they both
reached and disagree on none of the facts; the only judgement difference is the
`variantAvailability` swallow, which the first read rated info as a diagnosis
gap and the second rated medium for its effect on the foreground refresh. The
second is the better read of that site, and the middle rating (low) fits the
code's own stated fail-open direction. The first read went deeper on
authorization (F-MLB-05-002, a whole class of unfiltered own-row reads that the
second read never raised). The second
read went deeper on consumers: it followed `myProfile` into `AuthProvider` and
`variantAvailability` into `CatalogProvider`, and found the two defects that
only show in the caller, which is where a data-layer file hides most of its
risk. Neither read alone was complete, so a package of this shape needs both
the callee view and the caller view. Both found the same fixed-since defect
(sign-out), and it is the only one fixed at the tip; the other ten are present
there. Unverified: the shared-browser session in F-MLB-05-002 and the on-device
symptoms in S001 and 001 were not run in a browser or on a device. The
harness stubs `jwt_has_aal2()` to true, so the AAL claim itself was not exercised.
