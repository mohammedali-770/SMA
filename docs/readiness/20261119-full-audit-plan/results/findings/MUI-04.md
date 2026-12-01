# MUI-04 findings: mobile dev fixtures (gate, orders, safety test), i18n, theme provider

Package files, all read in full from disk at the pinned tree, each blob
recomputed with `git hash-object` and equal to `ledger.tsv` (11 of 11):
`dev/fixtureGate.ts` 1-104, `dev/fixtureOrders.ts` 1-206,
`dev/fixtureSafety.test.ts` 1-145, `i18n/I18nProvider.tsx` 1-82,
`i18n/documentLang.test.ts` 1-56, `i18n/documentLang.ts` 1-35,
`i18n/rtl.test.ts` 1-17, `i18n/rtl.ts` 1-17, `i18n/strings.test.ts` 1-120,
`i18n/strings.ts` 1-400 and 401-790, `theme/ThemeProvider.tsx` 1-77.

Current tree (`auditcur3`, `50a2241`): ten of the eleven files are
byte-identical to the pinned blobs. Only `strings.ts` changed (blob
`06f955c07087`): it gained `errOrderPointsReserved` and three
`checkout*` keys in both languages, each marked as needing a native Arabic
read. No line this package's findings cite was changed; current line numbers
are given in each finding.

Method. Lenses §5.1 on every line and §5.5. Calls out of the package were
followed and read at the cited lines: `app/dev-fixture.tsx:55-120`,
`dev/FixtureProvider.tsx:130-245` (handler lines), `dev/OrderFixtures.tsx:22`,
`:68`, `features/orders/orderConfirmation.ts:55-100`, `:128-175`, `:200-216`,
`features/orders/view/ReceiptBody.tsx:140-170`, `features/checkout/pendingSession.ts:110-150`,
`features/cart/CartScreen.tsx:94`, `features/checkout/CheckoutScreen.tsx:1205-1220`,
`features/account/DeleteAccountScreen.tsx` (call sites of the `del*` keys),
`services/api.ts:678-700`, `app/_layout.tsx:20-53`, `lib/storageKeys.ts:14`,
`features/cart/quantityLimit.ts:13`, the latest `anonymize_account_data`
(`supabase/migrations/20260919120000_security_audit_db_hardening.sql:56-100`,
the last of four files defining it), `set_lazywait_initial_sync`
(`20260827120000_lazywait_delivery_sync.sql`), and `CLAUDE.md` §6, §7 and §8 at
the pinned commit.

Executed locally only:

- The package's four test files, on a scratch copy of `apps/mobile/src`
  (the pinned tree has no `apps/mobile/node_modules`, so vitest could not
  resolve `expo/tsconfig.base` in place): 4 files, 31 tests, all pass.
- Mutation of `fixtureSafety.test.ts` on that scratch copy (F-MUI-04-004).
- A key-usage scan of all 325 English keys across `apps/mobile/src` and
  `apps/mobile/app` (F-MUI-04-005). Positive control: `payFailed` is found in
  three consumer files before an empty result was trusted.

Nothing here touches the database, so no local clone was made.

Trust boundary (§5.5). This package computes no price. `fixtureOrders.ts`
holds display constants only, never sent anywhere (its consumers are the
presentational receipt and order-card components). The i18n and theme code
carry no money. Points and VAT shown on real receipts come from the order
row (`ReceiptBody.tsx:143`, `:165`).

Notifications (§5.5, `CLAUDE.md` §7 at the pinned commit). Copy checked
against the opt-in model of 2026-11-18: `notifConsentBody` (EN `:125`, AR
`:521`) asks for order updates only and says offers stay off unless turned on
in Profile › Notifications; `notifConsentNoticeBody` (EN `:127`, AR `:523`) says
offers are on, which §7 says is shown only for a row with
`promos_enabled = true`; `notifPromosSub` (EN `:116`, AR `:518`) says offers are
off unless turned on. All three match §7. Their Arabic has not been checked by
a native speaker here.

Development routes (§5.5). `resolveFixtureGate` returns `not-dev` before
reading the flag (`fixtureGate.ts:97`), and its only caller passes `__DEV__`
(`app/dev-fixture.tsx:97`). In a release build `__DEV__` is a compile-time
`false`. The route side is MUI-01's package.

### F-MUI-04-001 The order fixtures reach the "no POS channel" state with an invented blocked reason, not with real inputs as their docblock claims

- Severity: low
- Aspect: truth of comments, tests, development routes
- Where: `apps/mobile/src/dev/fixtureOrders.ts:8-12`, `:83-86` (`ORDER_PAID_NO_POS`), `:89-92` (`ORDER_CASH_NO_POS`), `:157-160` (`ORDER_CANCELLED`), `:168-173` (`ORDER_COMPED`); state machine `apps/mobile/src/features/orders/orderConfirmation.ts:60-64`, `:78-80`
- Effective: yes, in development builds only (the fixtures are reachable only through the `__DEV__`-gated route)
- What is wrong: the docblock says each order "sets the RAW inputs the real state machine reads … and `orderConfirmationState` derives the state exactly as it does in production" (`:8-11`). Four fixtures set `syncBlockedReason: 'no_channel'` and no `lazywaitSyncState`. No such blocked reason exists anywhere in the schema or the server code, and the value plays no part: `posConfirmationChannelActive` returns false at `if (!syncState) return false;` (`orderConfirmation.ts:61`) before the reason is read. In production every order is inserted with `lazywait_sync_state` set to `pending` or `awaiting_payment` (`set_lazywait_initial_sync`, `20260827120000_lazywait_delivery_sync.sql`), so the inputs these fixtures use never occur. The only real inputs that reach this state are `skipped` (a 2026-07 backfill) and `blocked`/`delivery_schema_unconfirmed` (the four parked delivery orders).
- Evidence: `fixtureOrders.ts:85`: `syncBlockedReason: 'no_channel',`. `git grep -l "no_channel" supabase/migrations` returns nothing (0 files); the same search for `delivery_schema_unconfirmed` returns 12 files. A repository-wide grep for `no_channel` finds only the four fixture lines. `orderConfirmation.ts:61-64`: `if (!syncState) return false; if (syncState === 'blocked' && blockedReason === 'delivery_schema_unconfirmed') return false; if (syncState === 'skipped') return false; return true;`.
- How to reproduce or confirm: `git grep -n "no_channel"` at the pinned commit; read `orderConfirmation.ts:55-80`.
- Impact: none for customers. A reviewer reading the fixture believes it describes a real order shape, and a change to how the state machine treats a real `skipped` or `delivery_schema_unconfirmed` row is not shown by these scenes.
- Confidence: confirmed from source.
- Suggested fix: set `lazywaitSyncState: 'skipped'` (or `blocked` with `delivery_schema_unconfirmed`) and drop the invented reason, or narrow the docblock's claim.
- Live step implied: none.
- Fixed since the pinned commit: no (`fixtureOrders.ts` is byte-identical at `50a2241`; `orderConfirmation.ts:62` in the current tree still reads `if (!syncState) return false;`).

### F-MUI-04-002 Fixture receipts show figures production cannot produce: pickup orders with the delivery order's VAT and points, and delivery orders earning points

- Severity: low
- Aspect: money and time, tests, development routes
- Where: `apps/mobile/src/dev/fixtureOrders.ts:45-63` (`BASE`), `:143-147` (`ORDER_COMPLETED`), `:150-154` (`ORDER_READY`); rendered by `features/orders/view/ReceiptBody.tsx:143`, `:161-168`
- Effective: yes, in development builds only
- What is wrong: `BASE` carries `vatAmount: 12.13`, `total: 93`, `loyaltyPointsEarned: 93`. `ORDER_COMPLETED` and `ORDER_READY` override only `orderType: 'pickup', deliveryFee: 0, total: 78`, so each still shows VAT 12.13 and +93 points on a 78.00 total. The VAT included in 78.00 at 15% is 78 × 15 / 115 = 10.17. Every delivery fixture also shows +93 points, while loyalty is pickup-only in production (`CLAUDE.md` §8: "`loyalty_pickup_only` defaults TRUE, so a delivery order stopped earning"). The receipt renders both figures straight from the order (`ReceiptBody.tsx:143`: `amount={order.vatAmount}`; `:165`: `+{order.loyaltyPointsEarned}`).
- Evidence: `fixtureOrders.ts:59-61`: `vatAmount: 12.13, total: 93, loyaltyPointsEarned: 93,`; `:144`: `orderType: 'pickup', deliveryFee: 0, total: 78,`. The docblock at `:45` checks only the subtotal arithmetic ("2 × 34.50 + 9.00 = 78.00, + 15.00 delivery").
- How to reproduce or confirm: in a development build, open `/dev-fixture?fixture=receipt-completed`. Expect "VAT (included) 12.13" under a total of 78.00, and "+93".
- Impact: the route exists for visual review of receipts. A reviewer sees a VAT line that does not belong to the total and points on delivery orders, so a real rendering defect in either line would not stand out. No customer is affected.
- Confidence: confirmed from source; not rendered on a device.
- Suggested fix: give the pickup fixtures their own VAT (10.17) and points, and set delivery fixtures' `loyaltyPointsEarned` to 0.
- Live step implied: none.
- Fixed since the pinned commit: no (file byte-identical at `50a2241`).

### F-MUI-04-003 The comped receipt fixture is defined but no scene can open it

- Severity: low
- Aspect: dead and duplicate code, development routes, money (a 0.00 total display is not reviewable)
- Where: `apps/mobile/src/dev/fixtureOrders.ts:162-173` (`ORDER_COMPED`), `:200` (`comped: ORDER_COMPED`), `:206` (`ReceiptSceneKey`); `apps/mobile/src/dev/fixtureGate.ts:53-66` (receipt scenes); `apps/mobile/src/app/dev-fixture.tsx:62-75`, `:112-113`
- Effective: yes, in development builds only
- What is wrong: the route opens a receipt by stripping `receipt-` from the scene name and indexing `FIXTURE_RECEIPTS` (`dev-fixture.tsx:112-113`). `FIXTURE_SCENES` lists fourteen receipt scenes and no `receipt-comped`, and the route's scene table has no entry for it either, so the gate refuses `?fixture=receipt-comped` as `unknown-scene`. The docblock at `:162-167` describes exactly what that receipt is meant to show (subtotal and fee at full value, VAT 0.00, total 0.00, the comp row), so the intent was a reviewable scene.
- Evidence: `grep -n "comped" apps/mobile/src/dev/*.ts* apps/mobile/src/app/dev-fixture.tsx` returns only `fixtureOrders.ts:163`, `:168` and `:200`. `fixtureGate.ts:53-66` lists `'receipt-payment-pending'` to `'receipt-cancelled'`.
- How to reproduce or confirm: `resolveFixtureGate(true, 'receipt-comped')` returns `{ allowed: false, reason: 'unknown-scene' }`.
- Impact: the one receipt with a zero total and a comp row cannot be reviewed through the fixture route. No customer effect.
- Confidence: confirmed from source.
- Suggested fix: add `receipt-comped` to `FIXTURE_SCENES` and the route's table, or delete the fixture.
- Live step implied: none.
- Fixed since the pinned commit: no (`fixtureGate.ts` and `fixtureOrders.ts` byte-identical at `50a2241`).

### F-MUI-04-004 The fixture safety test checks handlers by an allowlist of names, so a real handler under any other name passes

- Severity: low
- Aspect: tests, development routes
- Where: `apps/mobile/src/dev/fixtureSafety.test.ts:81-91`, `:121-135`; handlers in `apps/mobile/src/dev/FixtureProvider.tsx:142-152`, `:222-223`
- Effective: yes (the test runs in CI's vitest suite)
- What is wrong: the file's stated purpose is to make "the fixture cannot reach a real API … or an account deletion" a checked property (`:6-9`). The mutator test collects only lines whose key is one of eleven names (`:86`) and asserts there is more than zero of them. `FixtureProvider` supplies other handlers that are never checked: `signOut` and `refreshProfile` (`:222-223`), `refreshAvailability` (`:149`). The order-type scene test reads scenes with a regex that requires the object to contain no inner braces (`:130`), and asserts only that it found at least one, so a scene written with a nested object is silently skipped.
- Evidence: mutation on a scratch copy of `apps/mobile/src`, running only the dev tests (12 tests). Unmodified: 12 pass. `signOut: noop` → `signOut: realSignOut`: 12 pass (survives). `refreshProfile: noop` → `refreshProfile: realRefresh`: 12 pass (survives). `'order-type-delivery': { noDeliveryZones: true }` → `{ context: { pickup: false } }`: 12 pass (survives). Positive controls: `reload: noop` → `reload: realReload` fails "every fixture mutator is a no-op"; the scene changed to `{}` or to a multi-line object without the flag fails "every order-type scene injects noDeliveryZones".
- How to reproduce or confirm: apply each one-line change above to a copy and run `vitest run apps/mobile/src/dev`.
- Impact: a later edit can wire a real auth or availability call into a fixture context without this test noticing. Today every such handler is inert (read at `FixtureProvider.tsx:142-152`, `:222-223`).
- Confidence: confirmed by mutation.
- Suggested fix: assert that every function-valued property of each fixture context value is `noop`, `fixtureWriteBlocked` or a named pure lookup, rather than scanning an allowlist of names; compare the count of order-type scenes with `FIXTURE_SCENES`.
- Live step implied: none.
- Fixed since the pinned commit: no (`fixtureSafety.test.ts` byte-identical at `50a2241`).

### F-MUI-04-005 Ten string keys in both languages, and the `dir` context field, have no consumer; the bilingual test pins copy for two of them

- Severity: low
- Aspect: dead and duplicate code, tests
- Where: `apps/mobile/src/i18n/strings.ts` EN `:175` `noSavedAddress`, `:238` `payScreenTitle`, `:254` `paymentNotConfigured`, `:297` `addrSaved`, `:308-313` `verifyPhoneTitle`, `verifyPhoneSub`, `sendCodeWhatsapp`, `enterVerificationCode`, `verifyBtn`, `:317` `whatsappNotAvailable`, and the matching AR lines (`:568`, `:618`, `:629`, `:666`, `:677-686`); `apps/mobile/src/i18n/strings.test.ts:52-72`; `apps/mobile/src/i18n/I18nProvider.tsx:22`, `:65`
- Effective: yes
- What is wrong: no file under `apps/mobile/src` or `apps/mobile/app` other than the strings and their test names these keys. Six belong to the profile WhatsApp verification card, whose component was deleted on 2026-09-02 (`services/api.ts:679-684`: "the component was deleted on 2026-09-02, leaving these two wrappers with no caller"). `payScreenTitle` and `paymentNotConfigured` start with `pay`, so `isPayKey` (`pendingSession.ts:118-120`) would render them if the server sent them as a `messageKey`; no Edge Function sends either (a grep of `supabase/functions` finds `payBelowMinimum`, `payCancelled`, `payDeclined`, `payExpired`, `payPending`, `paySuccess`, `payUnavailable`, `payUnknown` only). `strings.test.ts` asserts that `noSavedAddress` no longer mentions the web app (`:67-72`) and lists `addrSaved` in its required set (`:55`): both pin copy that no customer sees. `I18nValue.dir` is computed (`I18nProvider.tsx:65`) and read by nothing.
- Evidence: a script over all 325 English keys reported these ten as unused; each was re-checked by `grep -rn <key> src app` (0 consumer files). Positive control `payFailed`: found in `CheckoutScreen.tsx`, `dev-fixture.tsx` and `paymentUxWiring.test.ts`. For `dir`: no `useI18n()` destructuring line in `apps/mobile/src` names it (the same search finds `pick` in 26 lines).
- How to reproduce or confirm: run the greps above at the pinned commit.
- Impact: translators and reviewers maintain copy that is never shown, and a test passes on copy whose fix reaches no screen. No customer effect.
- Confidence: confirmed from source, with the dynamic-key path checked.
- Suggested fix: remove the dead keys and the `dir` field, and drop the two test pins (or point them at copy a screen renders).
- Live step implied: none.
- Fixed since the pinned commit: no. In `50a2241` the same keys are present at `strings.ts:177`, `:246`, `:262`, `:305`, `:316-325` (EN) and `:578`, `:633`, `:644`, `:692-701` (AR), still with no consumer outside `strings.ts` and `strings.test.ts`.

### F-MUI-04-006 Two comments in the strings table are stale: a reference to a web module that does not exist, and "delivery today" for the no-POS states

- Severity: low
- Aspect: truth of comments and names
- Where: `apps/mobile/src/i18n/strings.ts:3-5`; `:379-385` (`oc_no_pos_channel_body`, AR `:749`)
- Effective: yes (the copy at `:384` is what customers read in that state)
- What is wrong: `:4` says the table "Extends the web app's mobileLocales"; no file in the repository defines or names `mobileLocales` except this comment. `:379` says the no-POS-channel states are "(delivery today)". Delivery orders have been sent to the POS since 2026-08-27 (`CLAUDE.md` §8, "delivery orders now reach the POS"), and the trigger now queues both order types alike. The states are reachable only for legacy rows (`skipped`, and the four delivery orders parked at `delivery_schema_unconfirmed`). Their body copy, "Your order is being processed through the delivery channel.", is shown for every order in those states, a `skipped` pickup order included (`orderConfirmation.ts:63`, `:164-165`).
- Evidence: `git grep -n "mobileLocales"` returns only `apps/mobile/src/i18n/strings.ts:4` (positive control for the search: `git grep -l resolveTheme -- src` finds `src/lib/theme.ts`). `strings.ts:379`: `// No-POS-channel states (delivery today). Neutral by design: payment`.
- How to reproduce or confirm: the two greps above; read `20260827120000_lazywait_delivery_sync.sql`, `set_lazywait_initial_sync`.
- Impact: a maintainer reads that delivery orders still bypass the POS. A legacy pickup order would tell its customer it went through a "delivery channel". No money effect.
- Confidence: confirmed for the comments; how many legacy `skipped` pickup rows exist is unknown (no Production read was made).
- Suggested fix: delete the `mobileLocales` clause; reword `:379-381` to name the legacy cases, and make the body neutral about the channel.
- Live step implied: an EAS build to change the copy on phones.
- Fixed since the pinned commit: no (`50a2241` `strings.ts:4` and `:387`, body `:392` and AR `:764`).

### F-MUI-04-007 Counts are joined to a fixed singular or a binary item/items word, which is ungrammatical in Arabic for most numbers

- Severity: low
- Aspect: bilingual, i18n
- Where: `apps/mobile/src/i18n/strings.ts` `item`/`items` (EN `:164-165`, AR `:558-559`), `pointsAvailable` (EN `:183`, AR `:576`), `pointsEarnedNote` (EN `:196`, AR `:582`), `kcal` (AR `:483`); call sites `features/cart/CartScreen.tsx:94`, `features/checkout/CheckoutScreen.tsx:1209-1218`, `design-system/ui/ProductCard.tsx:44`
- Effective: yes
- What is wrong: `CartScreen.tsx:94` renders `{cart.count} {cart.count === 1 ? t('item') : t('items')}`, an English two-form rule. Arabic counted nouns take different forms for 1, 2, 3-10 and 11 and over, so "2 عناصر" and "11 عناصر" are both wrong (expected عنصران and عنصراً). `pointsAvailable` is the singular «نقطة متاحة» for every balance, and `pointsEarnedNote` is «ستحصل على {points} نقطة» for every value, so 3 to 10 points read as singular. English "You'll earn 1 points" has the same issue at 1. No pluralisation helper exists in the i18n layer.
- Evidence: the lines quoted above; `CheckoutScreen.tsx:1210`: `` `${availablePoints} ${t('pointsAvailable')}` ``.
- How to reproduce or confirm: switch to Arabic with three items in the cart; the checkout button reads «3 عناصر» (correct only for 3-10), and with two «2 عناصر».
- Impact: noticeable grammar errors on the cart button and the points line for Arabic readers. No money effect.
- Confidence: confirmed in code; the expected forms need a native read.
- Suggested fix: use `Intl.PluralRules('ar')` categories (zero, one, two, few, many, other) with one string per category, and have a native speaker review the count phrases.
- Live step implied: an EAS build.
- Fixed since the pinned commit: no (`50a2241` `strings.ts:166-167`, `:185`, `:198`, AR `:568-569`, `:586`, `:592`; `CartScreen.tsx:94` and `CheckoutScreen.tsx:1255-1264` unchanged in substance).

### F-MUI-04-008 The account-deletion screen says loyalty points "may be lost"; erasure always deletes them

- Severity: low
- Aspect: truth of copy, data, store and legal
- Where: `apps/mobile/src/i18n/strings.ts:326` (EN `delBulletLoyalty`), `:695` (AR); compare `:334` (`delAck`); erasure `supabase/migrations/20260919120000_security_audit_db_hardening.sql:91`
- Effective: yes
- What is wrong: the bullet reads "Loyalty points and access to loyalty history may be lost." The effective `anonymize_account_data` (the last of the four migrations defining it) runs `delete from public.loyalty_transactions where profile_id = p_user_id;` with no condition, and the profile itself is removed with the auth user. The acknowledgement on the same screen says the deletion "will remove access to … loyalty points". The bullet understates a certain loss on the screen where the customer consents to it.
- Evidence: `strings.ts:326`: `delBulletLoyalty: 'Loyalty points and access to loyalty history may be lost.',`; `:334`: `'I understand that deleting my account will remove access to my account data, saved addresses, and loyalty points, …'`; migration `:91` quoted above.
- How to reproduce or confirm: read both lines and the function body; no execution needed.
- Impact: a customer with a points balance may believe some of it survives. Points have money value at checkout (`loyaltyDiscount`). The consent text as a whole is not false, because the acknowledgement is definite.
- Confidence: confirmed for the code path; whether the hedge was deliberate legal wording is unknown.
- Suggested fix: say "will be deleted" in both languages, after checking the live `account_data_deletion` document says the same.
- Live step implied: an EAS build; a matching legal-document edit, if needed, is a §5 write.
- Fixed since the pinned commit: no (`50a2241` `strings.ts:334`, AR `:710`; in the current tree the effective erasure body is `20261023120000_payment_records_retention_and_limits.sql:301`, still an unconditional delete).

### F-MUI-04-009 Language and theme are read from storage after the first render, and first launch ignores the device language

- Severity: low
- Aspect: bilingual, accessibility, correctness
- Where: `apps/mobile/src/i18n/I18nProvider.tsx:37-45`; `apps/mobile/src/theme/ThemeProvider.tsx:34-44`; `apps/mobile/src/app/_layout.tsx:20-24`
- Effective: yes
- What is wrong: both providers start from a fixed default (`useState<Lang>('en')`, `useState<ThemePreference>('system')`) and apply the stored value only when an AsyncStorage read resolves. The splash screen is hidden when fonts are ready (`_layout.tsx:23`: `if (fontsReady) void SplashScreen.hideAsync();`), not when the stored language or theme is applied, so an Arabic or dark-preference user can see an English or light first frame on each cold start. On first launch nothing consults the device locale (no `expo-localization` or `getLocales` in `apps/mobile/src` or `package.json`), so a customer whose phone is in Arabic gets English sign-in and the English notification consent text until they find the language toggle. Separately, if the read resolves after the user has already changed the value, the stored old value overwrites the new choice (neither effect checks for an intervening write); this needs a very fast tap and is unlikely.
- Evidence: the lines quoted; `grep -rn "expo-localization\|getLocales" apps/mobile/src apps/mobile/package.json` finds only a comment in `iosPurposeStrings.test.ts:118`.
- How to reproduce or confirm: on a device set to Arabic, install fresh and launch: the sign-in screen is English. Choose Arabic, kill and relaunch with a slow storage read: English may show for a frame.
- Impact: Arabic-first customers meet the first screens, including the notification consent text, in English. Workaround: the language toggle on the start and home screens.
- Confidence: confirmed in code for the default and the splash gate; the visible flash on a device is likely but not observed.
- Suggested fix: seed the first-launch language from the device locale, and hold the splash until both stored preferences are read.
- Live step implied: an EAS build.
- Fixed since the pinned commit: no (`I18nProvider.tsx` and `ThemeProvider.tsx` byte-identical at `50a2241`).

### F-MUI-04-010 The mobile theme's pure helpers have no test

- Severity: info
- Aspect: tests
- Where: `apps/mobile/src/theme/ThemeProvider.tsx:12-21` (`parseThemePreference`, `resolveTheme`)
- Effective: yes
- What is wrong: both functions are exported pure helpers with branches (invalid stored value, `null` device scheme), and no test in `apps/mobile` imports them. The web app's own `resolveTheme` in `src/lib/theme.ts:11` is a different function with a different signature, so its tests do not cover this one.
- Evidence: `grep -rn "parseThemePreference\|resolveTheme" apps/mobile` finds only `ThemeProvider.tsx`. The same search over `src` finds `src/components/ThemeProvider.tsx:8` and `src/lib/theme.ts:11`, which shows the search works.
- How to reproduce or confirm: run the grep.
- Impact: a regression in the fallback (for example, treating an unknown stored value as `dark`) would not be caught. The logic is three lines and is correct as read.
- Confidence: confirmed.
- Suggested fix: a small framework-free test like `rtl.test.ts`.
- Live step implied: none.
- Fixed since the pinned commit: no (file byte-identical at `50a2241`).

## Not verified

- On-device rendering of any fixture scene, the launch flash in F-MUI-04-009, and VoiceOver or TalkBack reading of the Arabic strings.
- Arabic quality: every Arabic value in `strings.ts` needs a native read. Those most worth one: the count phrases in F-MUI-04-007, `errOrderQuantityLimit` (AR `:440`, «يمكنك طلب 50 قطعة كحد أقصى»), the consent and notice bodies (`:521`, `:523`) and the deletion bullets (`:692-703`).
- How many Production orders sit in the no-POS states (F-MUI-04-006): no Production read was made.
