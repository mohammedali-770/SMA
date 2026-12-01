# MLB-03 findings: mobile lib (web routes, directions, order select, orderability, payment, phone, read timeout, session storage, Sentry mapping, storage keys, Supabase client)

Package files, read in full from disk at the pinned tree (blobs recomputed with
`git hash-object`, all 19 equal to `ledger.tsv`), each from line 1 to its last
line in the ranges recorded in `results/coverage/MLB-03.tsv`. `orderSelect.ts`
(classed compressed) was read in place in two ranges, 1-140 and 141-147; its
only long line is line 141, a 611-character select literal, readable without
pretty-printing.

Method. Lenses §5.1 on every line and §5.5. Calls out of the package were
followed and read at their counterparts: `observability/webCore.ts:140-180`
(the only caller of the route templater); every route file under
`apps/mobile/src/app` and every `router.push` to a dynamic route;
`features/orders/ReceiptScreen.tsx:220-235` (the only caller of
`openDirections`); `lib/maps.ts:24-46`, `lib/mapsLink.ts`; `app.json:24-25`;
`i18n/strings.ts:424-426`, `:783-785`;
`supabase/migrations/20260922120000_orders_comp_columns_customer_grant.sql:1-125`;
`supabase/tests/order_read_contracts_test.sql:137-145`, `:269-291`;
`supabase/migrations/20260826090000_comp_members.sql:126-128`;
`store/CatalogProvider.tsx:315-340`; `features/product/ProductDetailScreen.tsx:94-109`;
`src/lib/payment.ts` (web copy) and `src/components/admin/SettingsPanel.tsx:425-525`;
`features/orders/view/ReceiptBody.tsx:30-80`; `supabase/functions/_shared/whatsapp.ts:22-68`
and `whatsapp.test.ts:1-40`; `components/SaudiPhoneInput.tsx:42`,
`features/auth/PhoneOtpLogin.tsx:71`; `lib/errors/userMessage.ts:100-120`;
`node_modules/@supabase/postgrest-js` 2.119.0 (`dist/index.cjs:181-230`);
`node_modules/react-native/Libraries/Network/fetch.js` and
`node_modules/whatwg-fetch/dist/fetch.umd.js:546-561`;
`lib/chunkedSecureStorage.ts:176-198`; `lib/env.ts:25-28`; `apps/mobile/eas.json`
(the two `SENTRY_DISABLE_AUTO_UPLOAD` profiles); `app.config.js:39-53`; every
`AsyncStorage` call in `apps/mobile/src`.

Executed locally only:

- `vitest run` on the nine package suites: 9 files, 129 tests, all pass.
- A clone of the chain template, `audit_mlb_03_1` (dropped afterwards):
  existence and `has_column_privilege` for `authenticated` and `anon` on all 27
  columns of `CUSTOMER_ORDER_COLUMNS` (0 missing, 0 ungranted for
  authenticated; anon has no table or column select on `orders`) and on all 28
  of `INTERNAL_ONLY_ORDER_COLUMNS` (all exist, none selectable by
  authenticated); the two lists together cover all 55 columns of `orders` (a
  query for columns in neither list returned 0 rows; a fake column reads as
  absent, the known positive). The 12 item and modifier columns exist and are
  selectable. The full customer select (orders, items, modifiers) ran as
  `authenticated` with a JWT claim set, and `select order_number` in the same
  session failed with `permission denied for table orders`: the outcome, not
  only the predicate. RLS is on for all three tables; their SELECT policies
  were read. The effective `assert_order_item_modifier_contract`,
  `compute_order_snapshot` and `place_order` payment-method block were read.
- Two scratch node scripts importing the real modules: route templating of
  every real route shape and of edge cases (F-MLB-03-004), and phone
  normalization of edge inputs (F-MLB-03-007).
- Two mutations in a scratch copy outside the repository (deleted afterwards):
  `blockingGroups` `<` to `<=` fails three orderability cases; letting
  `rememberedPreselection` return `cash` fails the cash case. Both suites can
  fail.

No critical or high finding.

### F-MLB-03-001 The keystore session survives an app deletion on iOS, and nothing clears it on a fresh install

- Severity: low
- Aspect: session and storage, data, truth of comments
- Where: `apps/mobile/src/lib/secureSessionStorage.ts:15-24`, `:37-45`, `:53-56`; `apps/mobile/src/lib/chunkedSecureStorage.ts:176-198`
- Effective: yes (iOS builds)
- What is wrong: the session is kept in the iOS keychain with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` (`:38`). That class keeps the item out of backups and iCloud Keychain, which the header explains (`:15-18`), but iOS does not delete an app's keychain items when the app is deleted. The previous store, AsyncStorage, was deleted with the app. Nothing in the adapter or its caller detects a fresh install and clears the keychain: the only removal paths are sign-out (`chunkedSecureStorage.ts:176-178`) and the one-time legacy migration (`:182-198`). The header lists the visible consequence of the backup choice (`:22-24`, "restoring a phone from a backup signs the customer out") but not this one.
- Evidence: `grep -rni "uninstall\|reinstall" apps/mobile/src` finds one line, `lib/maps.ts:39`, about Google Maps detection, and nothing about the keychain or session (the same term finds `docs/ZERO_TAP_SIGN_IN.md:109`, so the search works). The only keystore deletes are the two paths quoted above.
- How to reproduce or confirm: on an iOS device, sign in, delete the app without signing out, reinstall from TestFlight, and open it. Expected under this reading: the app opens signed in as the previous customer, provided the refresh token has not been revoked.
- Impact: a customer who deletes the app instead of signing out, and then hands the phone to someone else (sale, family member), leaves their account open to whoever installs the app next on that device: order history, saved addresses, loyalty balance, and ordering in their name. Needs physical possession of the same device. Android is not affected (uninstall clears the app's keystore and preferences).
- Confidence: likely. The keychain persistence across app deletion is documented platform behaviour, but it was not observed on a device in this audit.
- Suggested fix: write an install marker to AsyncStorage (which is deleted with the app); when it is absent at startup, clear the keychain session keys before supabase-js reads them, then write the marker. Mention the behaviour in the header.
- Live step implied: EAS build of the customer app.

### F-MLB-03-002 The storage-key registry is not the one place it claims to be, and one of its four keys has no user

- Severity: low
- Aspect: dead code, truth of comments, tests
- Where: `apps/mobile/src/lib/storageKeys.ts:1-12`, `:15`; `apps/mobile/src/lib/storageKeys.test.ts:9-22`
- Effective: yes (the comment governs how keys are added)
- What is wrong: the header says the AsyncStorage keys are kept "in one place so no two features can collide" (`:2-3`) and lists as exceptions only the pending checkout-session key and the GoTrue keys (`:8-11`). Six keys are defined elsewhere: `spicymeal.notifConsent.seen.v1:` (`features/notifications/consentNoticeStore.ts:17`), `spicymeal.firstRun.permissionsRequested.v1` and `spicymeal.firstRun.reviewAsked.v1` (`features/onboarding/firstRunStore.ts:14-15`), `spicymeal.lastPaymentMethod.` (`features/checkout/lastPaymentMethodStore.ts:14`), `sm.appearance` (`theme/ThemeProvider.tsx:10`) and `sm.pendingCheckoutSession` (`features/checkout/pendingSession.ts:20`), two of them under an `sm.` prefix rather than `spicymeal.`. `ORDER_CONTEXT_STORAGE_KEY` (`:15`) is imported only by its test: no module reads or writes it. The test pins the value of three keys and checks only distinctness for the fourth, and its namespacing assertion (`test.ts:21`) covers only these four.
- Evidence: `grep -rn "AsyncStorage\.\(getItem\|setItem\|removeItem\|multi\)" apps/mobile/src` lists every call (the cart, language and suggestion calls through these constants are the known positives); `grep -rn ORDER_CONTEXT_STORAGE_KEY apps/mobile src` finds only `storageKeys.ts:15` and `storageKeys.test.ts:3`, `:19`.
- How to reproduce or confirm: the two greps above.
- Impact: none today, as the existing keys do not collide. The registry no longer prevents a collision or an accidental rename of the keys it does not hold, and an unused key suggests the order context is persisted when it is not (or orphans data an older build wrote).
- Confidence: confirmed.
- Suggested fix: move every key into the registry (keeping each existing value), drop or reuse `ORDER_CONTEXT_STORAGE_KEY`, and pin every value in the test.
- Live step implied: none.

### F-MLB-03-003 The `Alert` chooser in `openDirections` cannot run

- Severity: info
- Aspect: dead code
- Where: `apps/mobile/src/lib/openDirections.ts:19-20`, `:54`, `:62-78`
- Effective: no (unreachable)
- What is wrong: `googleMapsInstalled` returns `false` whenever `Platform.OS !== 'ios'` (`:20`), so `openDirections` returns at `:54` on every other platform. Execution reaches `:62` only on iOS, where the `ActionSheetIOS` branch returns at `:71`. The `Alert.alert` chooser at `:74-78` is never reached.
- Evidence: the lines quoted.
- How to reproduce or confirm: read the control flow; no platform value passes both `:54` and `:62`.
- Impact: none.
- Confidence: confirmed.
- Suggested fix: remove the `Alert` branch, or state why it is kept.
- Live step implied: none.

### F-MLB-03-004 The route templater's patterns over-template some route words and pass some dynamic shapes through

- Severity: info
- Aspect: data, correctness, tests
- Where: `apps/mobile/src/lib/observability/webRoutes.ts:21-36`, `:38-42`
- Effective: yes (web build only; `webCore.ts:153`, `:159`, `:171-172`)
- What is wrong: the provider-prefix pattern `/^[a-z]{2,10}_[A-Za-z0-9-]{4,}$/` (`:29`) also matches route words with one underscore, so `/legal/terms_conditions` and `/legal/privacy_policy` become `/legal/[id]`, while `/legal/offers_loyalty_terms` (two underscores) stays as it is. In the other direction, short mixed identifiers (`a1b2c3d4`), hyphenated order numbers (`SM-2026-000057`) and non-ASCII path segments are not templated. The header promises that order ids, customer ids and tokens "must never appear" (`:5-7`).
- Evidence: scratch script importing the module: `/legal/terms_conditions => /legal/[id]`, `/legal/offers_loyalty_terms => /legal/offers_loyalty_terms`, `/receipt/SM-2026-000057 => /receipt/SM-2026-000057`, `/u/a1b2c3d4 => /u/a1b2c3d4`. Every dynamic route the app actually pushes (`/product/<id>`, `/receipt/<id>`, `/profile/address/<id>`) carries a UUID, which is templated.
- How to reproduce or confirm: `normalizeWebRoute('/legal/terms_conditions')` and `normalizeWebRoute('/receipt/SM-2026-000057')`.
- Impact: no leak today, because no route carries a short or hyphenated id. Legal-page transactions group inconsistently. A future route keyed by order number or a short code would leak it into transaction names.
- Confidence: confirmed for the outputs; no current route is affected.
- Suggested fix: template by the known route table (`src/app`) instead of guessing from the segment's shape, or add the order-number shape and exclude known route words.
- Live step implied: none.

### F-MLB-03-005 On the web build the read timeout covers the time to response headers, not the body

- Severity: info
- Aspect: failure, truth of comments
- Where: `apps/mobile/src/lib/readTimeoutFetch.ts:1-10`, `:83-107`
- Effective: yes (web build only)
- What is wrong: the timer is cleared as soon as the underlying `fetch` promise resolves (`:98-101`). On native, React Native's `fetch` is the `whatwg-fetch` polyfill (`react-native/Libraries/Network/fetch.js`), which resolves at `xhr.onload` (`whatwg-fetch/dist/fetch.umd.js:546-561`), after the whole body, so the claim holds there. In a browser, `fetch` resolves when the headers arrive; postgrest-js then reads the body, and a stall after the headers is no longer timed, so the header's "pending for ever" case (`:6-10`) can still occur on `/app`.
- Evidence: the lines quoted; the suite's stalled fetch never resolves at all, so no case covers a stall after headers.
- How to reproduce or confirm: in a browser, point the client at a server that sends headers and then holds the body open; the read stays pending past 20 seconds.
- Impact: on the web build only, a catalogue read stalled mid-body still leaves the first screen on a spinner without Retry. The motivating Android defect is fully covered.
- Confidence: likely; depends on a mid-body stall, which was not reproduced.
- Suggested fix: keep the timer running until the body is read (for example by wrapping `res.text`/`res.json`), or note the limit in the header.
- Live step implied: none (web deploys on merge).

### F-MLB-03-006 The payment display helpers are an untested second copy of the console's, and `outageMode` is carried but never read

- Severity: info
- Aspect: dead and duplicate code, tests
- Where: `apps/mobile/src/lib/payment.ts:34-44`, `:114-135`; `src/lib/payment.ts:71-end`
- Effective: yes (`ReceiptBody.tsx:40`, `:50`)
- What is wrong: `paymentDisplayState` and `paymentMethodLabel` are byte-identical to the console's `src/lib/payment.ts` (diffed: no output). The console copy is tested (`src/lib/payment.test.ts:75` onward); the mobile copy, which the customer receipt renders, has no test, and `src/lib/mirrorParity.test.ts` does not cover this pair. `PaymentMethodSettings.outageMode` (`:43`) is mapped (`mappers.ts:443`) but no customer-app code reads it. That matches the console's own label for the switch, "informational for staff" (`SettingsPanel.tsx:511`), so it is unused data rather than a missed rule.
- Evidence: `grep -rn "paymentDisplayState\|paymentMethodLabel" apps/mobile/src --include=*.test.ts` finds nothing (the same grep over `src/lib/payment.test.ts` finds line 4, a known positive); `grep -rn outageMode apps/mobile/src` finds only the type, the mapper, the default and fixtures.
- How to reproduce or confirm: the greps and the diff above.
- Impact: none today; a later edit to one copy would not be caught.
- Confidence: confirmed.
- Suggested fix: test the mobile copy or add it to the mirror parity test; drop `outageMode` from the mobile type if it stays staff-only.
- Live step implied: none.

### F-MLB-03-007 Two Saudi phone inputs fail closed where the customer meant a valid number

- Severity: info
- Aspect: inputs, tests
- Where: `apps/mobile/src/lib/phone.ts:25-28`, `:84-90`; the server copy `supabase/functions/_shared/whatsapp.ts:22-25`
- Effective: yes
- What is wrong: the invisible-mark list (`:26-27`) omits U+061C ARABIC LETTER MARK, so `toSaudiE164` returns `null` for a valid local-form number with that mark in front. The keystroke sanitizer strips it (`\D`, `:85`), and the login screen validates the sanitized national part (`PhoneOtpLogin.tsx:71`), so the app's own flow is not affected, only a direct `toSaudiE164` call and the server copy. Separately, `sanitizeSaudiNationalInput` given a valid number written as `0` + `966` + the national part returns `966` followed by the first six national digits: the trunk zero is removed after the country-code checks (`:86-88`), so such a paste becomes a wrong nine-digit number that then fails validation. Both fail closed; neither lets a non-Saudi or malformed number through. The client and server rules were diffed with comments stripped and are identical apart from return shapes; they are kept in step by duplicated test cases, not by a test comparing them.
- Evidence: scratch script over the suite's own canonical test number (`phone.test.ts:12`): with U+061C prefixed, `toSaudiE164` gives `null` and the sanitizer gives the correct national part; with the `0966` prefix, `toSaudiE164` gives `null` and the sanitizer gives `966` plus six digits; with U+200F or no-break spaces both give the canonical form.
- How to reproduce or confirm: call both functions on `phone.test.ts:12`'s number with each prefix.
- Impact: a customer who pastes a `0966…` number sees an invalid-number state and has to retype it. Rare.
- Confidence: confirmed for the outputs.
- Suggested fix: add U+061C to both mark lists; in the sanitizer, also strip a leading `0` before the `966` checks; add both cases to both suites.
- Live step implied: EAS build and an Edge Function deploy, if the server copy changes.

### F-MLB-03-008 Comments on the order select and the Supabase client state things that are not so

- Severity: low
- Aspect: truth of comments
- Where: `apps/mobile/src/lib/orderSelectGrantParity.test.ts:18-20`; `apps/mobile/src/lib/orderSelect.ts:43-47`, `:81-84`; `apps/mobile/src/lib/supabase.ts:20-21`
- Effective: yes (comments that guide the next deploy)
- What is wrong: (1) The grant-parity header says `20260826100000_comp_order_totals.sql` "added `orders.is_comped` and `orders.comp_discount_amount`"; both columns are added by `20260826090000_comp_members.sql:126-128`. The same claim is in the grant migration's header (`20260922120000…sql:14-15`). (2) `orderSelect.ts:43-47` says a build carrying the comp columns "must not reach customers before 20260826090000_comp_members.sql is applied". That was not enough: the columns were unreadable until the column grant in `20260922120000`, which is the outage the parity test describes. The deploy-order note names the wrong precondition. (3) `orderSelect.ts:81-84` says the column grant on `variant_name_*` "is required"; `authenticated` holds a table-level `GRANT SELECT ON TABLE public.order_items` (effective schema), so new item columns are readable without one. (4) `supabase.ts:20-21` says the app holds "only the anon key"; `env.ts:25` accepts only an `sb_publishable_` key.
- Evidence: `grep -n "add column.*is_comped" supabase/migrations/20260826*.sql` gives `20260826090000_comp_members.sql:126`; `comp_discount_amount` is at `:128`; `results/dynamic/effective-schema.sql` has `GRANT SELECT ON TABLE public.order_items TO authenticated`.
- How to reproduce or confirm: the grep and the lines quoted.
- Impact: a reader following (2) for the next column added to the customer contract would apply the column migration and ship the build, and repeat the outage. (1), (3) and (4) mislead about history and grants without harm.
- Confidence: confirmed.
- Suggested fix: correct the migration name; make the deploy-order note say "the column and its grant to authenticated"; drop "required" for item columns; say "publishable key".
- Live step implied: none.

### F-MLB-03-009 Two grant-parity assertions rest on text a comment can satisfy

- Severity: info
- Aspect: tests
- Where: `apps/mobile/src/lib/orderSelectGrantParity.test.ts:86-92`, `:156-158`
- Effective: yes (CI)
- What is wrong: `asserts RLS is still enabled on orders` passes when the migration text contains the word `relrowsecurity` anywhere (`:157`), so a comment alone satisfies it. The check it stands for is the migration's own `do` block (grant migration `:118-120`), which does fail on a database without RLS. The first case's marker, `customer read contract`, first matches a header comment (grant migration `:16`), and the case works only because the next `array[` after that comment happens to be the assertion's list (`:83`). An `array[` added to the header would make it read the wrong list.
- Evidence: the lines quoted.
- How to reproduce or confirm: in a scratch copy, delete the RLS assertion block but keep a comment mentioning `relrowsecurity`; the case still passes.
- Impact: none today, because the migration is history and will not change.
- Confidence: confirmed by reading; the scratch mutation was not run.
- Suggested fix: anchor on the assertion statements (`select relrowsecurity from pg_class`, `from unnest(array[` after `select string_agg`) rather than on comment text.
- Live step implied: none.

### F-MLB-03-010 `orderSelect.ts` is classed as compressed because one select literal is 611 characters

- Severity: info
- Aspect: maintainability
- Where: `apps/mobile/src/lib/orderSelect.ts:141` (`CUSTOMER_ORDER_SELECT`)
- Effective: yes
- What is wrong: the plan records machine-compressed files as a finding (§2.1). Here the long line is a single string literal kept on one line on purpose: `:137-139` says supabase-js infers the row type from the literal type and a computed string collapses it.
- Evidence: `awk 'length($0)>400'` gives only line 141, 611 characters. `orderSelect.test.ts:22-26` pins it to the arrays.
- How to reproduce or confirm: the command above.
- Impact: none beyond reading width.
- Confidence: confirmed.
- Suggested fix: none needed.
- Live step implied: none.

## Bilingual and accessibility

The only user-visible strings in the package are the directions sheet labels,
passed in by the caller and present in both languages (`strings.ts:424-426`,
`:783-785`); the Arabic was not given a native read. No other file renders UI.

## What could not be verified

- F-MLB-03-001 was not observed on an iOS device; it rests on the documented
  keychain behaviour.
- F-MLB-03-005 was not reproduced in a browser.
- Whether the `comgooglemaps://` URL opens Google Maps with directions on a
  device was not tested.
- Whether Android maps apps handle the label that `directionsUrl` builds is
  MLB-01's F-MLB-01-009, not re-tested here.

## Reconciliation

Reconciled against the pinned tree (`fe53628`) and the current tree
(`auditcur3`, `50a2241`). Every package file under `apps/mobile/src/lib`, and
`supabase/functions/_shared/whatsapp.ts`, is byte-identical between the two
trees (`cmp`), so every finding below is still present at the current tip at
the same path and line ("Effective" and "Fixed since: no" for all of them).
Each finding was checked against the code, not against the other reader's
account of it. Executed here: the phone functions and the route templater
imported from the real files in a scratch directory, and a throwaway clone of
the chain template (`audit_mlb_03_r1`, dropped) for the `order_items` grants.

| id                  | made by                   | outcome                             | evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------- | ------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-MLB-03-001        | first                     | confirmed                           | `secureSessionStorage.ts:38` `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`; the only keystore deletes are `:44` (sign-out path) and the legacy adoption in `chunkedSecureStorage.ts:176-198`; grep for an install marker finds only `maps.ts:39` in both trees. Not run on a device.                                                                                                                                                                                           |
| F-MLB-03-002 / S003 | both                      | confirmed (both low, agree)         | `ORDER_CONTEXT_STORAGE_KEY` is referenced only at `storageKeys.ts:15` and `storageKeys.test.ts:3,19`; six keys live elsewhere (`consentNoticeStore.ts:17`, `firstRunStore.ts:14-15`, `lastPaymentMethodStore.ts:14`, `pendingSession.ts:20`, `ThemeProvider.tsx:10`).                                                                                                                                                                                                  |
| F-MLB-03-003 / S006 | both                      | upgraded: first info to low         | Same defect: `openDirections.ts:20` returns false off iOS, `:54` returns, so the `Alert` at `:74` is unreachable. The plan (§3.3) lists dead code under low. The first read's "Effective: no" is right; the second's title ("Android Alert branch") misplaces it.                                                                                                                                                                                                      |
| F-MLB-03-004 / S009 | both                      | confirmed (both info, agree)        | Run: `/legal/terms_conditions` gives `/legal/[id]`, `/receipt/SM-2026-000057` and `/u/a1b2c3d4` pass through. The second read adds two more shapes, also run: `/x/[secret123]` passes (`webRoutes.ts:18`) and `//evil.com/orders/42` keeps its host. No real route is hit.                                                                                                                                                                                             |
| F-MLB-03-005 / S005 | both                      | S005 downgraded: second low to info | Timer cleared at headers (`readTimeoutFetch.ts:84-101`). The first read's narrowing holds: React Native's `fetch` is the whatwg polyfill, which resolves at `xhr.onload` after the body (`fetch.umd.js:546-561`), so only the web build is exposed. Web deploys on merge, not an EAS build, so S005's "customer build" step is wrong.                                                                                                                                  |
| F-MLB-03-006        | first                     | confirmed                           | `paymentDisplayState` and `paymentMethodLabel` diff empty against `src/lib/payment.ts`; no mobile test names either (the console's `payment.test.ts:4` is the known positive); `outageMode` has no reader outside type, mapper, default and fixtures; `mirrorParity.test.ts` lists no payment pair.                                                                                                                                                                    |
| F-MLB-03-007        | first                     | confirmed                           | Run on the real file: the test number written with a leading U+061C mark gives `toSaudiE164` null; the same number written as `0` + `966` + national part gives null and the sanitizer returns `966` plus the first six national digits (wrong); U+200F and `+966` forms are fine. The server copy (`whatsapp.ts:20-24`) has the same mark list, so both fail alike.                                                                                                   |
| F-MLB-03-008 / S001 | both (S001 covers part 1) | confirmed (both low, agree)         | Part 1: `is_comped` is added at `20260826090000_comp_members.sql:126`, `comp_discount_amount` at `:128`, not by the 100000 file. Parts 2, 4: `orderSelect.ts:43-47` and `supabase.ts:20-21` read as quoted; `env.ts:25` accepts only `sb_publishable_`. Part 3: in the chain clone `authenticated` holds table-level SELECT on `order_items` and the two `variant_name_*` columns exist, so no column grant is needed. Parts 2-4 are the first read's alone and stand. |
| F-MLB-03-009 / S002 | both                      | upgraded: first info to low         | `orderSelectGrantParity.test.ts:147-158` read a frozen migration, and `:157` `toMatch(/relrowsecurity/)` is satisfied by a comment; the marker at migration `:16` is a comment, the real block is at `:68`, and the first `array[` after it is `:83`. A check a comment can satisfy is PLAN §3.2's pattern; the live checks are in the migration `do` block (`:118`) and the SQL suite, so no exposure.                                                                |
| F-MLB-03-010 / S010 | both                      | confirmed (both info, agree)        | Only `orderSelect.ts:141` is long, one deliberate string literal (comment `:137-140`).                                                                                                                                                                                                                                                                                                                                                                                 |
| F-MLB-03-S004       | second                    | confirmed                           | `CartProvider.tsx:43-48` hydrates and writes `spicymeal.cart` with no user in the key; `AuthProvider.signOut` (`:149-157`) and `DeleteAccountScreen.finish` only sign out; the only `cart.clear()` calls follow an order or return. `suggestionStore.ts` has no removal. Cart lines carry free-text `note`. Low, shared phone.                                                                                                                                         |
| F-MLB-03-S007       | second                    | confirmed                           | `orderability.ts:34` `requiredCount` says it is "the one place it is written down"; `suggestionScoring.ts:140` writes `Math.max(g.minSelection ?? 0, g.isRequired ? 1 : 0)`. Equivalent today, no test ties them.                                                                                                                                                                                                                                                      |
| F-MLB-03-S008       | second                    | confirmed                           | `phone.ts:57-61` and `whatsapp.ts:46-50` are line-for-line the same algorithm, both say "keep in sync", and only `whatsapp.test.ts` imports the server copy. No drift today; this does not conflict with 007, whose edge cases fail identically on both sides. The IDD-then-nine-digits acceptance (`00` followed directly by the nine-digit national part is accepted) is real and symmetric.                                                                         |

Counts: 7 findings made by both readers (002/S003, 003/S006, 004/S009,
005/S005, 008/S001, 009/S002, 010/S010), 3 by the first only (001, 006, 007),
3 by the second only (S004, S007, S008), 0 refuted. Severity changes: 003
info to low, 009 info to low, S005 low to info (merged with 005, which stays
info). No critical, high or medium finding in either read, and none after
reconciliation.

Real second-read findings the first lacked, which stand under their own ids:
F-MLB-03-S004 (cart and suggestion profile are not cleared on sign-out or
account deletion), F-MLB-03-S007 (the required-group rule is written twice)
and F-MLB-03-S008 (no cross-test between the client and server phone
normalizers). F-MLB-03-S001, S002, S003, S005, S006, S009 and S010 duplicate
first-read findings and are recorded under the merged ids above.

What the disagreements say about the package. The two readers found the same
core of small defects (comments that misstate history, an inert registry, dead
code, a templater that guesses from shape), so the package is well covered and
holds nothing serious. The differences are of kind, not of correctness: the
first read followed calls out to the dependency and the database (the
whatwg-fetch resolution point, the table-level grant, the phone edge cases run
against the real file) and so scoped its findings tightly; the second read
looked outward to consumers (cart persistence, the duplicate rule in the
suggestion scorer) and caught the one finding with a privacy angle. Where the
severities differed, the lower reading was the one that had measured the
effect (005), and the higher reading was the one that applied the plan's
table (003, 009). Nothing here needs a live step; the cart and keychain items
need a customer build.
