# MLB-07 findings: customer app store (catalog, order context, address book, profile cache)

Package files, read in full from disk at the pinned tree, each in one range
(blobs recomputed with `git hash-object`, all eleven equal to `ledger.tsv`):
`CatalogProvider.tsx` 1-363, `OrderContextProvider.tsx` 1-49,
`addressBook.ts` 1-242, `addressBook.test.ts` 1-308, `cartSchema.test.ts`
1-80, `catalogLanguage.test.tsx` 1-162, `catalogMapping.ts` 1-39,
`catalogMapping.test.ts` 1-62, `index.tsx` 1-49, `profileCache.ts` 1-60,
`profileCache.test.ts` 1-71, all under `apps/mobile/src/store/`.

Method. Lenses §5.1 on every line and §5.5. Calls out of the package were
followed and read at the cited lines: `apps/mobile/src/services/api.ts:70-72`,
`:100-268`; `apps/mobile/src/lib/mappers.ts:40-230`, `:430-446`;
`apps/mobile/src/features/order/orderContext.ts:25-43`, `:69-125`, `:160-166`;
`apps/mobile/src/store/AddressProvider.tsx:20-28`, `:60-150`;
`apps/mobile/src/store/AuthProvider.tsx:95-158`;
`apps/mobile/src/features/checkout/CheckoutScreen.tsx:487-506`, `:715-840`;
`apps/mobile/src/features/checkout/checkoutGuards.ts:270-285`;
`apps/mobile/src/features/cart/cartSchema.ts:26-45`;
`apps/mobile/src/features/cart/repriceCart.test.ts:255-280`;
`apps/mobile/src/features/order/OrderTypeSelectScreen.tsx:31-60`, `:140-180`, `:300-312`;
`apps/mobile/src/app/_layout.tsx:13-53`, `apps/mobile/src/app/(auth)/login.tsx`;
`supabase/functions/order-intake/index.ts:16`, `:180`;
`supabase/migrations/20260820120000_branch_delivery_control.sql:79-100`.

Executed locally only:

- A clone of the chain template, `audit_mlb_07_1`, read-only queries, dropped
  afterwards: `app_settings` payment defaults (`online_payment_enabled` false,
  `cash_payment_enabled` true, `default_payment_method` no default), every
  `public` column whose name contains `open` or `hours` (finds
  `branch_working_hours.opens_at`), the triggers and indexes on `addresses`
  (`trg_addresses_single_default`, unique `addresses_one_default_per_customer`
  where `is_default`), the body of `enforce_single_default_address`, and the
  tier, branch and availability lines of the single `place_order` overload.
- The five test files with vitest 4.1.12: 5 files, 67 tests, all pass.
- Mutation testing of `addressBook.ts` and `profileCache.ts` on scratch copies
  outside the repository (nine mutants: eight killed, one survivor that is
  equivalent for every context the app builds, recorded on the coverage row).
  `CatalogProvider.tsx` was not mutated, because its imports would have to be
  copied or the source edited; each `catalogLanguage` case was instead traced
  to the line whose removal fails it.

Verified and not a finding: `CatalogContext` and the other exported contexts
are consumed only by `src/dev/FixtureProvider.tsx` (`index.tsx:20-28`,
`CatalogProvider.tsx:119-123`); `I18nProvider` wraps `AppStoreProvider`
(`_layout.tsx:51`), as `CatalogProvider.tsx:127` says; `catalog.all()` issues
twelve reads, as `catalogLanguage.test.tsx:9-10` says; `buildMatrix` keeps
exception rows for ids it did not seed (`mappers.ts:224-227`), so a product,
option or branch added after launch cannot lose a closure; `withSingleDefault`
matches the trigger (demote siblings only when the row is or becomes default;
no promotion on delete); `isBranchOpen` (`orderContext.ts:31-33`) is
character-for-character the rule at `CatalogProvider.tsx:342`; the client tier
fallback and the server's (`order by price asc, sort_order asc, id asc`)
choose the same price in every case. No string in the package is shown to a
customer except the translated error key (`CatalogProvider.tsx:132-133`).

### F-MLB-07-001 The submission-time refresh re-reads prices but returns only availability, so a price change that lands at submit is charged without being shown

- Severity: medium
- Aspect: trust boundary; money; correctness
- Where: `apps/mobile/src/store/CatalogProvider.tsx:67-78` (`CatalogValue.refreshAvailability` contract), `:233-248` (price refresh), `:259-266` (snapshot), `:282-283`; consumer `apps/mobile/src/features/checkout/CheckoutScreen.tsx:736-747`, `:487-506`, `:809-816`
- Effective: yes (every build of this commit)
- What is wrong: the contract says the refresh "also re-reads PRICES ... Without that ... the cart ... previewed an old total that place_order did not charge" (`:67-71`), and that it "Returns the freshly built matrix so a caller can act on it immediately — React state set inside this call is not visible to the awaiting closure" (`:73-75`). The prices it reads are only written to React state (`:241-242`); the returned `AvailabilitySnapshot` carries `products`, `modifiers` and `variants` availability and nothing priced (`:259-266`). Checkout calls it just before submitting (`CheckoutScreen.tsx:736`), uses the snapshot for availability only (`:737-747`), and its only total re-check compares the render-time `previewInput`, built from the old `cart.items` (`:487-489`), against fresh loyalty settings (`:809-812`, `checkoutGuards.ts:280`). So when a price changed since the last refresh, the same tap submits; `place_order` prices from the rows (`order-intake/index.ts:16`), and the new total appears only after the order exists.
- Evidence: the quoted lines. A search for a client-sent expected total (`expected_total|expectedTotal|displayed_total|client_total`) over `supabase/functions` and `apps/mobile/src` found nothing; the same tree search for `total` finds `order-intake/index.ts:180` (`subtotal, delivery_fee, ... total`), so the search reaches the files.
- How to reproduce or confirm: on a local stack, open checkout with one item, raise that product's `price` in `products`, tap Place order. Expected per the contract: the screen shows the new total and stops. Observed by reading: the order is placed at the new price while the screen showed the old one.
- Impact: a customer can be charged more than the summary they confirmed, which the code base elsewhere treats as the one unacceptable direction (`CheckoutScreen.tsx:750-755`). Window: a price edit between the last foreground or menu-focus refresh and the tap. For card payment the Moyasar sheet shows the server amount, which is a workaround; for cash it is seen at the counter.
- Confidence: likely; by reading. Settled by the local reproduction above.
- Suggested fix: return the fresh priced rows (or a re-priced cart total) in the snapshot, and have checkout stop and show the new figures when any line price moved, as the loyalty guard does.
- Live step implied: EAS build of the customer app.

### F-MLB-07-002 The availability and branch write of `refreshAvailability` is not sequenced, so an older refresh can overwrite a newer reload or refresh

- Severity: low
- Aspect: concurrency; correctness
- Where: `apps/mobile/src/store/CatalogProvider.tsx:255-274`; compare `:149-151`, `:161-163`, `:236`
- Effective: yes
- What is wrong: the full load writes only while `seq === loadSeq.current` (`:175`), and the price half of the refresh only while `seq === priceSeq.current` (`:236`; "Only the newest price refresh may write. Bumped by a full load too", `:161-162`). The availability half checks `if (mounted.current)` alone (`:267`) before replacing availability, option availability, tier availability and branches (`:268-273`). A refresh started before a reload, or before a second refresh (foreground at `:290`, menu focus at `HomeMenuScreen.tsx:102`, checkout at `CheckoutScreen.tsx:736`), that answers last writes its older rows.
- Evidence: the quoted lines; no sequence variable is read between `:255` and `:274`.
- How to reproduce or confirm: in a jsdom test, mock `catalog.availability` to resolve slowly once with a closure row and quickly afterwards without it; call `refreshAvailability()` twice; the slower, older answer is the final state.
- Impact: the menu can show stale availability or a stale branch flag (for example a lifted delivery pause) until the next refresh. Checkout decides with its own returned snapshot and `place_order` re-checks, so no wrong order follows.
- Confidence: confirmed by reading; not executed.
- Suggested fix: guard the availability write with the same kind of sequence counter as prices, bumped by the full load.
- Live step implied: EAS build of the customer app.

### F-MLB-07-003 The address-book reducer has no owner, so a user switch without an intervening sign-out shows, and on failure keeps, the previous customer's addresses

- Severity: low
- Aspect: session and storage; data
- Where: `apps/mobile/src/store/addressBook.ts:72-75` (`load_start` keeps the list), `:88-92` (`load_failure` keeps the list), `:128-131`; `apps/mobile/src/store/AddressProvider.tsx:130-138`; `apps/mobile/src/store/AuthProvider.tsx:122-133`; `apps/mobile/src/app/(auth)/login.tsx`
- Effective: yes; reachability unknown (see Confidence)
- What is wrong: the reducer promises that "on a shared phone the next account must never see the previous customer's addresses, not even for one frame" (`:129-130`), but it holds no user id and clears only on `signed_out`. The provider dispatches `signed_out` only when the status is signed out or the id is null; for a new id it calls `load()` (`AddressProvider.tsx:132-138`), whose `load_start` keeps the old list "on purpose" and whose `load_failure` keeps it through the bounded retries. `AuthProvider`'s `onChange` sets a new id with status still `signed_in` (`:124-126`) and no `signed_out` in between. The profile cache handles exactly this case with `auth_user` (`profileCache.ts:49-52`); the address book has no equivalent.
- Evidence: the quoted lines. `app/(auth)/login.tsx` renders `LoginScreen` with no signed-in guard, so on the web export `/login` can be opened while signed in.
- How to reproduce or confirm: on a local web build, sign in as A with a saved address, open `/login`, sign in as B with the network to `addresses` blocked; A's address list stays in B's session.
- Impact: small: the person switching already held A's session on that device, and RLS scopes any write or order to B. It is still a gap against the stated rule, and the first frames after a successful switch show A's book.
- Confidence: likely for the state transition (by reading); suspected for reachability, because whether `LoginScreen` completes a second sign-in while one is active was not run.
- Suggested fix: carry the owner in the state (as the profile cache does) or dispatch `signed_out` before loading for a different user.
- Live step implied: EAS build of the customer app.

### F-MLB-07-004 Several comments and one test name in the package state things the code does not do

- Severity: low
- Aspect: truth of comments and names; dead code
- Where: `apps/mobile/src/store/CatalogProvider.tsx:4-5`, `:152-153`, `:165-169`, `:243-244`, `:340-341`; `apps/mobile/src/store/OrderContextProvider.tsx:1`, `:21`; `apps/mobile/src/store/index.tsx:2-4`; `apps/mobile/src/store/addressBook.ts:141-143`; `apps/mobile/src/store/addressBook.test.ts:200`; `apps/mobile/src/store/cartSchema.test.ts:57-59`
- Effective: yes (comments only, plus one constant)
- What is wrong:
  1. `CatalogProvider.tsx:4-5` calls the order context "the persisted pickup/delivery decision", and `:165-169` says OrderContextProvider "owns the persisted pickup/delivery decision and mirrors its (re-validated) branch into this provider on launch". `OrderContextProvider.tsx:1` says "Session-only", the context starts as `useState<OrderContext | null>(null)` (`:20`) and nothing in the file reads or writes storage. `const ready = true;` (`:21`) is the leftover of hydration (`orderContext.ts:93`, `:99` "persisted context hydrated").
  2. `CatalogProvider.tsx:340-341`: "There is no opening-hours schema yet". `branch_working_hours` exists since `20260820120000_branch_delivery_control.sql:84`, documented there as advisory and unenforced. The conclusion (open means `is_active`, which `place_order` re-checks) is still right.
  3. `CatalogProvider.tsx:152-153` says the refresh "needs the same id lists the full load used", and `:243-244` that a new product "needs its seed entry, or the matrices below would treat it as unknown". Every reader defaults an absent entry to true (`:308`, `:313`) and `buildMatrix` keeps exception rows for unseeded ids (`mappers.ts:224-227`); `mappers.ts:205-207` itself says "the seed changes no answer". The refresh also builds from `seed` captured at `:226`, before the update at `:245`.
  4. `index.tsx:2-4`: "all three are independent here; none depends on another's context at construction time". The file composes five providers, OrderContextProvider calls `useCatalog()` and `useAuth()` (`OrderContextProvider.tsx:19`, `:27`), and the same file says so at `:31-37`.
  5. `addressBook.ts:141-143` says `preselectAddress` was lifted out "so the order-type gate and Checkout cannot drift apart", and the test suite is named "the rule Checkout and the order-type gate share" (`addressBook.test.ts:200`). Its only caller is `CheckoutScreen.tsx:44`; the gate lists every saved address and sets the one tapped (`OrderTypeSelectScreen.tsx:151`, `:305-310`), including 0/0 rows the rule skips.
  6. `cartSchema.test.ts:57-59`: "place_order refuses any product that has active tiers but no chosen tier". The effective `place_order` falls back: "The cart named no tier. Fall back to the CHEAPEST active one", `order by price asc, sort_order asc, id asc limit 1`. `CatalogProvider.tsx:105-107` states the fallback correctly, so the package contradicts itself. Dropping a v1 cart is still sensible; the reason given is not the reason.
- Evidence: the quoted lines; `grep -rln preselectAddress apps/mobile/src` returns `CheckoutScreen.tsx`, `addressBook.ts` and `addressBook.test.ts` only; the `place_order` text was read from `pg_proc` on the local clone (one overload).
- How to reproduce or confirm: read the cited lines beside the cited code.
- Impact: a maintainer trusting item 1 would look for persistence that does not exist; item 3 keeps an id list alive for no effect; item 6 misstates the server rule on a money path.
- Confidence: confirmed.
- Suggested fix: correct the comments and the test name, and drop `ready` (and the `ready` argument of `shouldForceSelection`) or document it as always true.
- Live step implied: none.

### F-MLB-07-005 `refreshAvailability` and `OrderContextProvider` have no behavioural test

- Severity: low
- Aspect: tests
- Where: `apps/mobile/src/store/CatalogProvider.tsx:225-293`; `apps/mobile/src/store/OrderContextProvider.tsx:18-48`; `apps/mobile/src/store/catalogLanguage.test.tsx:40`, `:47`, `:63-76`
- Effective: yes
- What is wrong: the refresh carries the guard against stale prices and the checkout pre-check's input (null on failure, a snapshot otherwise, branches replaced, the price sequence), and the order-context provider carries the delivery reset on a user change and the branch mirroring. The only render test of the provider mocks `catalog` with `all` alone (`catalogLanguage.test.tsx:47`) and loads an empty catalog, so `refreshAvailability` returns at `CatalogProvider.tsx:227` in every case. The remaining coverage is source text: `repriceCart.test.ts:262-277` and `readTimeoutFetch.test.ts:205-206` match strings in the file. No test file imports `OrderContextProvider` (search for `OrderContextProvider` over test files finds none, while the same search for `CatalogProvider` finds six).
- Evidence: the quoted lines and the two searches.
- How to reproduce or confirm: remove the `seq !== priceSeq.current` check at `:236`, or swap `return next` for `return null` at `:275`; the full mobile suite still passes (by reading the tests above; not run).
- Impact: F-MLB-07-001 and F-MLB-07-002 sit in this untested code.
- Confidence: likely; the mutants were not run, for the reason given in Method.
- Suggested fix: a jsdom test of `refreshAvailability` with a non-empty catalog, and one of the provider's user-change reset.
- Live step implied: none.

## Could not verify

- Whether `LoginScreen` completes a second sign-in while a session is active (F-MLB-07-003 reachability).
- Mutation results for `CatalogProvider.tsx` (not run, to avoid editing source).
- Device behaviour of `AppState` foreground refresh on iOS and Android (no device in this audit).

## Reconciliation

Reconciled against the pinned tree and the current tip (`auditcur3`, 50a2241). `CatalogProvider.tsx`, `addressBook.ts`, `AddressProvider.tsx`, `AuthProvider.tsx` and `cartSchema.ts` are byte-identical there (`cmp`); `services/api.ts` and `CheckoutScreen.tsx` differ, and the differing hunks were read. No severity was changed. Nothing was refuted, so no "Refuted at reconciliation" line was added above. No critical or high finding in either read.

| id                            | made by | outcome   | evidence (pinned path:line; current tip)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------- | ------- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-MLB-07-001                  | first   | confirmed | `CatalogProvider.tsx:259-266` snapshot has only products/modifiers/variants availability; checkout uses it for availability only (`CheckoutScreen.tsx:736-747`) and then submits. Partly fixed at tip: the online path now stops on a server/shown total mismatch (`CheckoutScreen.tsx:918`, `sessionTotalMatchesShown`); the cash path (`:899-909`) has no price check, and `refreshAvailability` still returns no prices. Effective at tip for cash only. Stays medium.                                               |
| F-MLB-07-002                  | first   | confirmed | `CatalogProvider.tsx:267` `if (mounted.current) {` writes availability, option availability, variants and branches with no sequence check, unlike `:175` and `:236`. Unchanged at tip.                                                                                                                                                                                                                                                                                                                                  |
| F-MLB-07-003 / F-MLB-07-S005  | both    | confirmed | `addressBook.ts:75` `load_start` and `:92` `load_failure` keep the list; only `signed_out` (`:128-131`) clears; `AddressProvider.tsx:130-138` calls `load()` for a new id. Both readers: low, reachability unknown (the `(auth)` layout has no signed-in redirect, `login.tsx` is 15 lines; whether a second sign-in completes was not run). Effect and severity agree. Unchanged at tip.                                                                                                                               |
| F-MLB-07-004 item 1 / S003    | both    | confirmed | `CatalogProvider.tsx:165-166` "owns the persisted pickup/delivery decision" against `OrderContextProvider.tsx:1` "Session-only" and `:21` `const ready = true;`. The second read's extra point holds: `ORDER_CONTEXT_STORAGE_KEY` is used only in `storageKeys.test.ts:3,19`. Both low.                                                                                                                                                                                                                                 |
| F-MLB-07-004 item 4 / S004    | both    | confirmed | `index.tsx:2-4` "all three are independent" against five providers and `useCatalog()` at `OrderContextProvider.tsx:19`. Both low.                                                                                                                                                                                                                                                                                                                                                                                       |
| F-MLB-07-004 items 2, 3, 5, 6 | first   | confirmed | Item 2: `CatalogProvider.tsx:340` "no opening-hours schema yet" against `branch_working_hours` at `20260820120000_branch_delivery_control.sql:84`. Item 3: `:152-153` comment, `mappers.ts:224-227` keeps unseeded rows. Item 5: `preselectAddress` is referenced only in `CheckoutScreen.tsx`, `addressBook.ts`, `addressBook.test.ts`; `OrderTypeSelectScreen.tsx` has no match. Item 6: `cartSchema.test.ts:57-59` against "Fall back to the CHEAPEST active one" (`20260908120000_loyalty_item_exclusion.sql:291`). |
| F-MLB-07-005 / S008           | both    | confirmed | `catalogLanguage.test.tsx:47` mocks `catalog` with `all` only; the only test file mentioning `refreshAvailability` is `repriceCart.test.ts` (source-text matches); no test imports `OrderContextProvider` (grep, pinned and tip). Both low; the first read adds the untested `OrderContextProvider`.                                                                                                                                                                                                                    |
| F-MLB-07-S001                 | second  | confirmed | `services/api.ts:185` `if (error) return [];` (tip `:191`) while `CatalogProvider.tsx:255-258` batches it with three throwing reads and `:265,270` write the empty matrix as authoritative; the `api.ts` comment justifies `[]` for a missing table, not for a failed read inside a refresh. Low. Not fixed at tip.                                                                                                                                                                                                     |
| F-MLB-07-S002                 | second  | confirmed | `cartSchema.ts:63-64` `return env.items as CartItem[]` after an envelope check only; test loop `cartSchema.test.ts:70` has envelope cases only; `repriceCart.ts:53` reads `line.product.id` on a hydrated element (`CartProvider.tsx:43`, `:60-64`). Needs a payload this app did not write. Low. Unchanged at tip.                                                                                                                                                                                                     |
| F-MLB-07-S006                 | second  | confirmed | `addressBook.ts:92` `load_failure` has no `pending: null` (cf. `:98`, `mutation_failure`); `AddressProvider.tsx:162-170` `mutate` applies or reports only while `seq === loadSeq.current`, and `load()` bumps that counter. Reducer behaviour certain; provider interleaving by reading only. Low. Unchanged at tip.                                                                                                                                                                                                    |
| F-MLB-07-S007                 | second  | confirmed | `CatalogProvider.tsx:273` `setBranches(freshBranches.map(mapBranch))` makes new objects each refresh, so `selectedBranch` (memo, `:295-298`) changes; `CheckoutScreen.tsx:545` effect depends on `selectedBranch` and sets `pointsEarned` to null. Display only. Low. Unchanged at tip.                                                                                                                                                                                                                                 |

The second read's findings S001, S002, S006 and S007 are real and the first read lacked them; they stand under their F-MLB-07-S ids. The first read's F-MLB-07-001 (medium) and F-MLB-07-002 are real and the second read lacked them; they stand. The overlap was three findings (address owner, stale comments, missing refresh tests), with the same severity and effect on both sides. The disagreements say the package is small but dense in one place: `refreshAvailability` carries five of the nine distinct findings (001, 002, S001, S007, and the missing test), each found by only one or two readers, because each reader traced a different consumer (checkout totals, availability writes, the variant read, branch identity). The first read was more complete on comment truth (six items against two) and the second on failure paths and reducer details; neither read alone would have covered the package.
