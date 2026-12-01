# MOR-01 findings: Mobile order selection, order context, notes and descriptions

Package files, all read in full from disk at the pinned tree (each blob
recomputed with `git hash-object` and equal to `ledger.tsv`):
`apps/mobile/src/features/order/LaunchOrderTypeModal.tsx` (1-35, compressed),
`OrderTypeSelectScreen.tsx` (1-260, 261-523), `brandMarkPriority.test.ts`
(1-47), `cartValidation.test.ts` (1-160), `cartValidation.ts` (1-84),
`itemNote.test.ts` (1-76), `locationDescription.test.ts` (1-204),
`locationDescription.ts` (1-155), `orderContext.test.ts` (1-164),
`orderContext.ts` (1-166), `orderNote.test.ts` (1-134), `orderNote.ts`
(1-139), `stackedTabsWiring.test.ts` (1-77).

Method. Lenses §5.1 on every line and §5.5. `LaunchOrderTypeModal.tsx` was
read with `cat -n` from the original file, every line complete, rather than
pretty-printed, because the orchestrator forbids running a formatter on any
file outside `results/`. Dependencies followed and read at the point used:
`app/select.tsx:1-37`, `app/(tabs)/_layout.tsx:1-79`,
`store/OrderContextProvider.tsx:1-49`, `store/AddressProvider.tsx:140-200`,
`store/addressBook.ts:225-242`, `services/api.ts:617-630`,
`services/addressPayload.ts:55-65`, `store/CatalogProvider.tsx:100-117,300-343`,
`features/menu/HomeMenuScreen.tsx:100-127,355-372`,
`features/checkout/CheckoutScreen.tsx:490,559-560,738-741,850,866,1239` (by
grep), `features/auth/returnPath.ts:43,70`, `design-system/ui/Button.tsx:26-80`
(props and press handling), `utils/format.ts:63-77`, `types/models.ts:20-38`,
`i18n/strings.ts` (all 22 keys the screen uses, both languages),
`docs/lazywait-delivery-open-questions.md:1-30,80-83`, and
`supabase/migrations/20260801…_address_single_default.sql:1-60`.

Executed locally only:

- `node_modules/.bin/vitest run apps/mobile/src/features/order/`: 8 files
  (the package's 7 plus `variantSelection.test.ts`), 122 tests, all pass.
- On a clone of `sma_chain_template` (`audit_mor_01_1`, dropped afterwards):
  read `pg_get_functiondef` of `address_description_is_usable`,
  `enforce_address_description`, `enforce_address_bounds`,
  `order_note_normalized`, `order_note_is_acceptable`,
  `order_item_note_is_acceptable`, `place_order`, `compute_order_snapshot`;
  the `addresses` grants, policies, constraints and triggers; and ran the
  parity probes quoted in F-MOR-01-003.
- Two mutants in scratch copies outside the repository (F-MOR-01-007).

Trust boundary (§5.5). No money figure is computed in this package. The
client-side decisions and the server rule each mirrors:

| Client decision | Where | Server re-check |
| --- | --- | --- |
| Branch "open" = `isActive` | `orderContext.ts:31-33` | `place_order` `if not found or not v_branch.is_active` (line 119 of the live body) |
| Pickup allowed (`pickupEnabled ?? true`) | `orderContext.ts:45,79` | `if not coalesce(v_branch.pickup_enabled, true)` (line 154) |
| Delivery allowed, not paused | `orderContext.ts:84` | `coalesce(delivery_enabled, true)`, `coalesce(delivery_temporarily_closed, false)` (lines 125-126) |
| Point inside an active zone | `orderContext.ts:86-88`, `lib/geo` | `branch_delivery_zones z where z.branch_id = p_branch_id and z.is_active` (lines 143-144); same in `compute_order_snapshot` (64-95) |
| Cart line orderable at branch | `cartValidation.ts:53-66` | `place_order` product/modifier/variant `is_active` and availability checks (lines 167-263) |
| Description 5..500 | `locationDescription.ts:89-93` | `address_description_is_usable` (`char_length(btrim(…)) >= 5 and <= 500`) via trigger `trg_addresses_require_description` |
| Order note <= 280, item note <= 140 | `orderNote.ts:26,41` | `order_note_is_acceptable`, `order_item_note_is_acceptable` |
| Delivery fee and minimum shown | `orderContext.ts:141-142` | display only; see F-MOR-01-006 |

The only write this package causes is `addresses.insert` (via
`addressBook.create`): `customer_id` comes from `supabase.auth.getUser()`
(`services/api.ts:622-626`) and policy `addresses_own_all` checks
`customer_id = (select auth.uid())` for every command, so a caller cannot write
another customer's row. Session and storage: the order context is in memory
only (`OrderContextProvider.tsx:1,20-21`) and a delivery context is dropped on
any user change, sign-out included (`orderContext.ts:160-166`, provider lines
27-33). Location is requested only on the pickup tab
(`OrderTypeSelectScreen.tsx:70-85`), matching `CLAUDE.md` §7 ("Location is
asked only where it is used"), and the coordinates are used only for sorting.

## Findings

### F-MOR-01-001 Busy state does not block a second tap, so one confirm can save the same address twice

- Severity: low
- Aspect: concurrency, correctness
- Where: `apps/mobile/src/features/order/OrderTypeSelectScreen.tsx:104-117,154-178,398-403,418-419,134-149`
- Effective: yes
- What is wrong: `commit` sets `busy` (`:106`) but nothing reads `busy` to refuse input. The overlay shown while busy is `pointerEvents="none"` (`:419`), so touches pass through it, and the Confirm button is disabled only on a missing pin (`:401`), never on `busy`; `runSelection` and `confirmNewAddress` have no in-flight guard. A second tap while `addressBook.create` is awaiting issues a second insert. `AddressProvider.create` and `api.addresses.create` do not de-duplicate (`store/AddressProvider.tsx:176-182`, `services/api.ts:621-627`), and `addresses` has no uniqueness rule beyond one default per customer. The same pass-through lets the customer switch to Pickup and choose a branch while the delivery save is pending; when the save resolves, `setDelivery` (`:176`) overwrites the pickup choice. Separately, choosing a saved address whose stored description is no longer valid (`:140-148`) switches to new-address mode and later inserts a new row instead of updating the old one, leaving the invalid address in the book.
- Evidence: `<View style={styles.overlay} pointerEvents="none">` (`:419`); `disabled={pickedLat == null || pickedLng == null}` (`:401`); `const created = await addressBook.create({` (`:169`). `Button` supports `loading` and `disabled` (`design-system/ui/Button.tsx:29-30,52,60`) and neither is passed from `busy`. Constraints on `public.addresses` read on the clone: only the primary key, the customer foreign key and `addresses_national_short_address_check`; triggers `trg_addresses_single_default` demotes rather than refuses (`20260801…_address_single_default.sql:21-26`).
- How to reproduce or confirm: on a device or the web export, sign in, open Delivery, drop a pin, type guidance, and tap Confirm twice quickly on a throttled network; the address book then lists two identical rows.
- Impact: duplicate saved addresses for the customer; in the interleaving case, the customer leaves the screen with delivery selected after having chosen pickup. No money or cross-account effect; the server still validates the order.
- Confidence: likely; the code path is confirmed by reading, the double insert was not executed on a device.
- Suggested fix: pass `disabled`/`loading` from `busy` to every action on the screen and return early from `runSelection` while busy; update an existing address in the invalid-description path.
- Live step implied: EAS build for the customer app; web deploy for `/app`.

### F-MOR-01-002 "Remove and continue" deletes cart lines before the new selection has succeeded

- Severity: low
- Aspect: failure, data
- Where: `apps/mobile/src/features/order/OrderTypeSelectScreen.tsx:179-185,104-117`
- Effective: yes
- What is wrong: `removeConflictAndContinue` removes the conflicting cart lines first (`:181`) and only then runs the selection (`:184`). When the selection's `apply` throws (for a new delivery address, `addressBook.create` failing on the network, the description trigger or the label bound), `commit` shows an error and stays on the screen (`:110-111`), but the lines are already gone and the order context is unchanged, so the customer is still on the branch at which those lines were orderable.
- Evidence: `conflict.invalid.forEach((it) => cart.removeLine(it.cartItemId));` (`:181`) precedes `void commit(apply);` (`:184`); `commit` catches and only sets `resolveError` (`:110-111`).
- How to reproduce or confirm: with a cart line unavailable at branch B, add a new delivery address resolving to B while offline; choose "Remove unavailable items and continue"; the save fails and the line is no longer in the cart.
- Impact: the customer loses cart lines they could still have ordered and must re-add them. No money effect.
- Confidence: likely; confirmed by reading, not executed.
- Suggested fix: remove the lines only after `apply` resolves, inside the success branch of `commit`.
- Live step implied: EAS build; web deploy.

### F-MOR-01-003 Client length rules count UTF-16 units while the server counts code points, and the parity comments overstate it

- Severity: low
- Aspect: inputs, correctness, truth of comments
- Where: `apps/mobile/src/features/order/locationDescription.ts:89-92`; `apps/mobile/src/features/order/OrderTypeSelectScreen.tsx:170`; `apps/mobile/src/features/order/orderNote.ts:68-69,83`; `apps/mobile/src/features/order/orderNote.test.ts:48-49`; server `public.address_description_is_usable`, `public.order_note_normalized`
- Effective: yes
- What is wrong: `checkDescription` measures `value.length` (UTF-16 code units); the server measures `char_length` (code points). For text outside the Basic Multilingual Plane (emoji) the client counts two per character, so the minimum is weaker on the client: a description the client accepts can be refused by the trigger, and the save then fails with a generic error. The new-address label is `desc.value.slice(0, 60)` (`OrderTypeSelectScreen.tsx:170`), which can cut an emoji in half and leave a lone high surrogate; `JSON.stringify` sends it as `\ud83c`, which PostgreSQL's JSON input rejects. In the other direction the client is stricter (notes and descriptions with emoji are refused before the server limit), so nothing over-long reaches the database. The comments claim more than this: `orderNote.ts:83` says "The server normalizes identically" (JS `trim()` strips all Unicode white space, `order_note_normalized` strips space, tab, LF, VT, FF, CR and NBSP only), and `orderNote.test.ts:49` says JS length "is also characters".
- Evidence: on the clone, `select public.address_description_is_usable('🏠🏠x'), char_length('🏠🏠x')` returned `f|3`; `node -e "console.log('🏠🏠x'.length)"` printed `5`, so `checkDescription` returns valid. `node` on `('x'.repeat(59)+'🏠 near the gate').slice(0,60)` gave length 60 ending in `\ud83c`; on the clone, `select * from json_to_recordset('[{"label":"a\ud83c"}]'::json) as x(label text)` raised `invalid input syntax for type json … Unicode low surrogate must follow a high surrogate`. Whitespace: `order_note_normalized` trims `' ' || chr(9) || chr(10) || chr(11) || chr(12) || chr(13) || chr(160)`; `char_length(public.order_note_normalized(E'　abc　'))` returned `5`, while JS `'　abc　'.trim()` is `abc`.
- How to reproduce or confirm: the queries and `node` one-liners above on a local clone.
- Impact: rare save failures with a generic message for emoji-heavy input; no data corruption, no over-long note reaching the kitchen. Whether PostgREST forwards the lone surrogate to PostgreSQL or replaces it first was not tested (no local PostgREST), so the exact failure of the label case is unknown.
- Confidence: confirmed for the description minimum and the comment claims; likely for the label case.
- Suggested fix: measure with code points (`[...value].length`) on the client, slice the label by code points, and correct the two comments.
- Live step implied: EAS build; web deploy.

### F-MOR-01-004 Six comments in this package describe behaviour the code or the records no longer have

- Severity: low
- Aspect: truth of comments
- Where: `apps/mobile/src/features/order/cartValidation.ts:8-9`; `apps/mobile/src/features/order/orderContext.ts:66-67,93,99`; `apps/mobile/src/features/order/locationDescription.ts:22`; `apps/mobile/src/features/order/orderNote.ts:21-24`
- Effective: yes
- What is wrong:
  1. `cartValidation.ts:8-9`: "mirrors HomeMenuScreen's menu filter exactly: the product must be active AND present in the branch availability matrix". The menu filters on `isOrderable` (`HomeMenuScreen.tsx:122`), which also requires every required option group to be satisfiable and a size to be open (`CatalogProvider.tsx:322-337`), and "present in the matrix" is the opposite of the rule, since a missing entry means available (`cartValidation.ts:75-83`, `CatalogProvider.tsx:307-309`). The branch-switch screen calls the three-argument form (`OrderTypeSelectScreen.tsx:120`), so a line whose option or size is closed at the new branch passes the switch and is caught only by the checkout pre-check or the server.
  2. `orderContext.ts:66-67`: "a change in branch hours … can never leave a silently-invalid context". There is no hours model; `CatalogProvider.tsx:339` says "There is no opening-hours schema yet".
  3. `orderContext.ts:93,99`: "the persisted context has been hydrated" / "persisted context hydrated". The context is session-only and `ready` is the constant `true` (`OrderContextProvider.tsx:1,21`); already noted as dead input in F-MLB-07-004.
  4. `locationDescription.ts:22`: "Column width in `public.addresses.description`". The column is `text` with no width; 500 is the trigger rule `address_description_is_usable`.
  5. `orderNote.ts:21-24`: "whether Lazywait accepts an order note at all is still open question Q5". The questions document records Q5 answered: "**ANSWERED** — Can we send delivery instructions or order notes? Yes" (`docs/lazywait-delivery-open-questions.md:80-83`).
- Evidence: the quoted lines; `information_schema.columns` on the clone returned `description|text|` for `public.addresses`.
- How to reproduce or confirm: read the cited lines side by side.
- Impact: a maintainer trusting item 1 would believe the branch switch already catches closed options and sizes; the rest mislead only readers.
- Confidence: confirmed.
- Suggested fix: correct each comment; for item 1, either pass the option and size lookups at the branch switch or state that it checks products only.
- Live step implied: none.

### F-MOR-01-005 The delivery tab treats a fully paused delivery service as a location problem

- Severity: low
- Aspect: correctness, failure
- Where: `apps/mobile/src/features/order/OrderTypeSelectScreen.tsx:186-191,136-138,163-165,388-397,236`
- Effective: yes
- What is wrong: `deliveryPossible` checks for an active zone and an open, delivery-enabled branch, but not `deliveryTemporarilyClosed`. When every delivery branch is paused, the tab still offers saved addresses and the map; each attempt then fails with `otDeliveryUnavailable` ("Sorry, delivery is not available for your selected location right now.") and, in new-address mode, the action "Move the pin to a location we deliver to." No pin can succeed. Separately, when no branch is pickup-enabled, the pickup tab renders only its title (`:235-236`), with no empty-state message.
- Evidence: `branches.some((b) => (b.deliveryEnabled ?? true) && isBranchOpen(b))` (`:189`) has no `deliveryTemporarilyClosed` term, while `resolveDeliveryBranch` excludes paused branches (`orderContext.ts:53-55`, test `orderContext.test.ts:79`).
- How to reproduce or confirm: in the dev fixture, set `deliveryTemporarilyClosed: true` on every branch and open the Delivery tab.
- Impact: during a delivery pause the customer is told to move the pin instead of being told delivery is paused, and may abandon instead of choosing pickup.
- Confidence: confirmed by reading.
- Suggested fix: include the pause in `deliveryPossible` (or reuse `deliveryEligibleBranches` semantics) and add an empty state for the pickup list.
- Live step implied: EAS build; web deploy.

### F-MOR-01-006 The order context snapshots the delivery fee and branch names, and two of its fields are never read

- Severity: low
- Aspect: correctness, dead code
- Where: `apps/mobile/src/features/order/orderContext.ts:18-19,24-27,139-143`; reader `apps/mobile/src/features/menu/HomeMenuScreen.tsx:360,366-367`
- Effective: yes
- What is wrong: `makeDeliveryContext` copies `deliveryFee` and `minDeliveryOrder` (and `branchNameEn/Ar`) from the branch at selection time. The catalog refreshes branches on focus and on return to the foreground (`CatalogProvider.tsx:273,289`), and `isOrderContextValid` re-checks validity but never refreshes these fields. The Home header shows `orderCtx.context.deliveryFee` (`HomeMenuScreen.tsx:366-367`) while checkout uses the live `selectedBranch?.deliveryFee` (`CheckoutScreen.tsx:490`), so after an admin changes a fee the two screens show different fees until the customer re-selects. `lastValidatedAt` is written (`:27,121,143`) and `deliveryLandmark` is always null ("reserved"), and neither is read anywhere outside `dev/fixtureData.ts`.
- Evidence: `grep -rn "\.deliveryFee\|\.minOrder\b\|lastValidatedAt\|deliveryLandmark"` over `apps/mobile/src` outside tests and this module returns only the Home header, checkout, receipt, totals and the dev fixture; no reader of `lastValidatedAt` or `deliveryLandmark`.
- How to reproduce or confirm: select delivery, change the branch's delivery fee in the console, return to the app: Home shows the old fee and checkout the new one.
- Impact: a display inconsistency of the delivery fee within one session. The charged fee is the server's, so no money is taken wrongly by this code.
- Confidence: confirmed by reading; not executed on a device.
- Suggested fix: read fee, minimum and names from the live branch by `branchId` instead of storing them; drop the unused fields.
- Live step implied: EAS build; web deploy.

### F-MOR-01-007 Some tests cannot fail on the behaviour they name, and some rules have no test

- Severity: low
- Aspect: tests
- Where: `apps/mobile/src/features/order/locationDescription.test.ts:164-168`; `apps/mobile/src/features/order/orderContext.test.ts:100-106,124-134`; `apps/mobile/src/features/order/itemNote.test.ts:71-75`; `apps/mobile/src/features/order/cartValidation.test.ts:19-52`; `apps/mobile/src/features/order/OrderTypeSelectScreen.tsx` (no behavioural test)
- Effective: yes
- What is wrong:
  1. The case "ignores Arabic diacritics and tatweel" decorates only with tatweel. A mutant that deletes the diacritics strip (`locationDescription.ts:36`) passes the whole suite (26 tests).
  2. `isOrderContextValid`'s `deliveryTemporarilyClosed` check (`orderContext.ts:84`) is untested: a mutant removing ` || (branch.deliveryTemporarilyClosed ?? false)` passes all 21 tests.
  3. The cases at `orderContext.test.ts:124` ("fresh launch with NO context") and `:130` ("a persisted context that became INVALID") run the identical input `s({ valid: false })`, so the second adds nothing.
  4. "matches the bound the database enforces" asserts the literal `140`; it fails only if the constant changes, never if the database rule does.
  5. `validateCartForBranch`'s `it.unavailable` branch (`cartValidation.ts:64`) is not exercised: no fixture sets `unavailable`.
  6. Nothing exercises `OrderTypeSelectScreen` behaviour (busy guard, conflict ordering, invalid saved description); `stackedTabsWiring.test.ts` only counts `dismissTo` calls.
- Evidence: mutants run in scratch copies outside the repository with the root `vitest` binary: diacritics-strip deletion, "Test Files 1 passed, Tests 26 passed"; paused-branch check deletion, "Test Files 1 passed, Tests 21 passed". `grep -n unavailable cartValidation.test.ts` finds only the test name at `:26`.
- How to reproduce or confirm: copy the module and its test outside the tree, apply the one-line deletion, run `vitest run --root <copy>`.
- Impact: regressions in the echo rule for Arabic text and in the paused-delivery gate would ship green.
- Confidence: confirmed.
- Suggested fix: add a diacritics case, a paused-branch case, an `unavailable` case; replace the duplicate; read the 140 from the migration or a shared constant.
- Live step implied: none.

### F-MOR-01-008 Copy: "under N" accepts N, and the Arabic counter needs a native read

- Severity: info
- Aspect: bilingual, truth of copy
- Where: `apps/mobile/src/features/order/locationDescription.ts:132,141`; `apps/mobile/src/features/order/orderNote.ts:102,112-114`
- Effective: yes
- What is wrong: "Keep it under 500 characters" and "Keep the note under 280 characters" (and the Arabic «أقل من») describe a strict bound, but exactly 500 and 280 are accepted (`checkDescription` refuses `> 500`; `checkOrderNote` refuses `> 280`). The Arabic counter `بقي {n} حرفاً` is used for every n from 0 to 40 except 1; standard Arabic uses a dual for 2 and «أحرف» for 3 to 10, so most values the customer sees near the limit read ungrammatically. This needs a native read rather than an engineering rewrite.
- Evidence: the quoted lines; `ORDER_NOTE_COUNTER_THRESHOLD = 40` (`orderNote.ts:48`).
- How to reproduce or confirm: type 275 characters into the checkout note with the app in Arabic.
- Impact: cosmetic.
- Confidence: confirmed for the wording; the Arabic grammar point is likely and wants a native reader.
- Suggested fix: "up to N" / «بحد أقصى»; per-count Arabic forms after a native read.
- Live step implied: EAS build; web deploy.

### F-MOR-01-009 LaunchOrderTypeModal.tsx is machine-compressed source

- Severity: info
- Aspect: quality
- Where: `apps/mobile/src/features/order/LaunchOrderTypeModal.tsx:29,30,34,35`
- Effective: yes
- What is wrong: four lines are over 200 characters, the longest 939 (`:35`, the whole style sheet), and `:34` holds the entire `Choice` component (513 characters). §2.1 requires the compression to be recorded; it makes review of the chooser's accessibility labels and press handling harder.
- Evidence: `awk '{ if (length($0)>200) print NR": "length($0)}'` on the file printed `29: 224`, `30: 239`, `34: 513`, `35: 939`.
- How to reproduce or confirm: the command above.
- Impact: maintainability only.
- Confidence: confirmed.
- Suggested fix: format the file with the repository's formatter in its own change.
- Live step implied: none.

### F-MOR-01-010 Exported helpers documented as gates are used only by tests

- Severity: info
- Aspect: dead code
- Where: `apps/mobile/src/features/order/locationDescription.ts:97-103,105-116`; `apps/mobile/src/features/order/orderNote.ts:75-78`
- Effective: no
- What is wrong: `isDescriptionValid` ("Convenience predicate for gating a Confirm/Place button"), `normalizeDescription` ("so callers can never persist…") and `isOrderNoteValid` ("for gating a Place-order button") have no caller outside tests; every screen calls `checkDescription` or `checkOrderNote` directly.
- Evidence: `grep -rlw <name> apps/mobile/src src` excluding tests and the defining module returned 0 files for each of the three.
- How to reproduce or confirm: the grep above.
- Impact: none at run time; the comments suggest a gate that does not exist.
- Confidence: confirmed.
- Suggested fix: remove them or route the screens through them.
- Live step implied: none.

## Could not verify

- On-device behaviour: the double tap of F-MOR-01-001, the Android hardware-back swallowing on `/select` (`OrderTypeSelectScreen.tsx:86-95`) and in the launch modal (`LaunchOrderTypeModal.tsx:16`), screen-reader output for the branch and address cards, and font scaling of the two-column chooser. No device or simulator was run.
- Whether PostgREST forwards a lone surrogate to PostgreSQL or replaces it first (F-MOR-01-003 label case): no local PostgREST.
- That the iOS and Android location permission strings match the pickup-tab use: belongs to `MCF-01`.
- That `place_order` refuses a delivery `addressId` belonging to another customer: the address id is passed on from this package but checked in the checkout and database packages.
