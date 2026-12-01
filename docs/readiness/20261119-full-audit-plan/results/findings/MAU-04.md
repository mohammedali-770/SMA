# MAU-04 findings: mobile profile hub, address form, name, email, data export, loyalty expiry

Package files, all read in full from disk at the pinned tree (13 of 13, ranges
in `results/coverage/MAU-04.tsv`): `apps/mobile/src/features/profile/`
`ProfileScreen.tsx` (1-370), `addressForm.ts` (1-203), `addressForm.test.ts`
(1-254), `customerName.ts` (1-175), `customerName.test.ts` (1-213),
`dataExport.ts` (1-169), `dataExport.test.ts` (1-315), `loyaltyExpiry.ts`
(1-83), `loyaltyExpiry.test.ts` (1-53), `profileEdit.ts` (1-41),
`profileEdit.test.ts` (1-10), `profileService.ts` (1-16), `view/AddressCard.tsx`
(1-127).

Method. Lenses §5.1 on every line and §5.5. Calls out of the package were
followed to their counterparts: `services/api.ts` (`readLoyaltyExpiry` :238-247,
`dataExport.mine` :750-756), `services/addressPayload.ts` (1-150),
`components/locationControl.ts` (`isUsableFix` :64-70),
`design-system/generated/fieldState.ts` (`SHORT_ADDRESS` :102,
`validateShortAddress` :104-112), `store/AuthProvider.tsx` (`AuthStatus` :20,
`signOut` :149-157), `store/AddressProvider.tsx` (55-60),
`components/AuthGate.tsx` (40-50), `features/profile/EditableName.tsx` (the
compressed caller, lines 2-7), `features/profile/AccountSettingsScreen.tsx`
(20-51), `20260707120100_profiles.sql:80-82`,
`20260707120300_addresses.sql:1-30`,
`20261005120000_server_input_bounds.sql:122-313`,
`20260909120000_loyalty_expiry.sql:14-60,105-115,300-320` and
`20261014120000_export_my_data_payments.sql` (top-level keys).

Executed locally only:

- `vitest run` on the five test files of this package: 5 files, 96 tests, all
  pass.
- `tsc --noEmit -p apps/mobile/tsconfig.json --noUnusedLocals`, filtered to this
  package: three errors, all in `view/AddressCard.tsx` (F-MAU-04-005).
- On a clone `audit_mau_04_1` of `sma_chain_template` (dropped afterwards), as
  `authenticated` with `request.jwt.claims` for a synthetic user: the exact
  update `profileService.ts` sends (`full_name`, `email`, returning the row)
  succeeds and returns the normalised name; a name holding U+202E is refused
  with "Your name contains characters that cannot be used."; a 255-character
  email is refused. `has_column_privilege` shows `authenticated` may update
  `full_name` and `email` but not `role` or `loyalty_points`, and both `anon`
  and `authenticated` may select `app_settings.loyalty_expiry_enabled` and
  `loyalty_expiry_next_run_on`, which `readLoyaltyExpiry` needs on the guest
  path.
- `select '"\ud83d"'::json` and `json_populate_record(null::public.addresses,
'{"label":"x\ud83d"}'::json)` on the same clone (F-MAU-04-006).

Trust boundary (§5.5). The only figures this package shows are the loyalty
balance (`profile.loyaltyPoints`, read from `profiles.loyalty_points`, which the
customer cannot update: grant checked) and the expiry date
(`app_settings.loyalty_expiry_next_run_on`, written by the system). No price,
total or discount is computed here. The address form's client rules each have a
server counterpart (short-address CHECK, 60-character label bound, coordinate
bounds, landmark trigger), which is where the server re-checks them.

Nothing in this package persists to device storage, holds a token or reaches a
development route. No critical or high finding.

### F-MAU-04-001 The tested name-save orchestrator is dead code; the save that ships is a separate, untested copy

- Severity: low
- Aspect: X20 dead code and drift, X12 tests
- Where: `apps/mobile/src/features/profile/customerName.ts:4-8` (docblock), `:73` `isCustomerNameValid`, `:81-108` `nameCopy` (keys `edit`, `save`, `cancel`, `saved`, `failed`), `:118-175` `SaveNameDeps`, `SaveNameOutcome`, `saveCustomerName`; `apps/mobile/src/features/profile/EditableName.tsx:5` (`submit`); `customerName.test.ts:119-213`
- Effective: yes (the code that runs is `EditableName.tsx:5`, not `saveCustomerName`)
- What is wrong: the docblock says "This is the single validator and the single save orchestration for the one place that can now change it". The one place that changes the name, `EditableName.tsx`, imports only `checkCustomerName, nameCopy, nameMessage, normalizeCustomerName, type NameProblem` and performs its own validate, compare, write and refresh sequence in `submit`. `saveCustomerName` and `isCustomerNameValid` have no caller outside their test, and of `nameCopy` only `label` and `placeholder` are read (`nameText.label`, `nameText.placeholder`). The ten `saveCustomerName` cases therefore test a decision table the app does not execute, and the shipped save (which also writes email) has no behavioural test.
- Evidence: positive control first, `grep -rln checkCustomerName apps` finds `customerName.ts`, `customerName.test.ts` and `EditableName.tsx`; the same search for `saveCustomerName` and for `isCustomerNameValid` finds only `customerName.ts` and `customerName.test.ts`. `grep -o "nameText\.[a-z_]*" EditableName.tsx` gives only `nameText.label` and `nameText.placeholder`. `EditableName.tsx:5` text: `try{await updateCustomerProfile(nc.value,ec.value);try{await refreshProfile();}catch{}setSaved(true);...}catch{setFailed(true);}`.
- How to reproduce or confirm: run the two searches above at the pinned tree; in a scratch copy delete `saveCustomerName` and the `describe('saveCustomerName')` block of its test, then run `tsc --noEmit -p apps/mobile/tsconfig.json`, which still passes because nothing else imports it.
- Impact: no customer impact today, because `submit` reproduces the same rules (normalise, unchanged short-circuit, refresh failure kept as saved). The risk is drift: a change made to `saveCustomerName` and proven by its tests would not reach customers, and a regression in `submit` would not be caught.
- Confidence: confirmed by search with a positive control.
- Suggested fix: either make `EditableName` call a shared orchestrator (extended for email) or delete `saveCustomerName`, `isCustomerNameValid` and the unused copy keys and correct the docblock; add a behavioural test for whichever save runs.
- Live step implied: none for removal; an EAS build to ship any change to the native app, `/app` deploys on merge.

### F-MAU-04-002 The export summary line prints wrong grammatical number in both languages, and the test pins the English form

- Severity: low
- Aspect: X14 internationalisation
- Where: `apps/mobile/src/features/profile/dataExport.ts:131-138` (`summaryLine`); `dataExport.test.ts:61`, `:107`
- Effective: yes (shown after every successful export, `AccountSettingsScreen.tsx:47`)
- What is wrong: counts are interpolated into fixed plural English nouns and fixed singular Arabic nouns. English gives "1 addresses" and "1 devices"; the test asserts exactly that string: `expect(summaryLine(s, 'en')).toBe('2 orders · 1 addresses · 5 loyalty entries · 1 devices')`. Arabic uses one form for every number (`${s.orders} طلب`, `${s.loyaltyEntries} حركة نقاط`, `${s.payments} سجل دفع`), while Arabic number agreement needs a dual for 2 and a plural for 3-10 (for example 5 orders is not "5 طلب"). The Arabic needs a native read.
- Evidence: `dataExport.ts:134` `` `${s.orders} طلب · ${s.addresses} عنوان · ${s.loyaltyEntries} حركة نقاط · ${s.devices} جهاز` ``; `:135` `` `${s.orders} orders · ${s.addresses} addresses · ...` ``.
- How to reproduce or confirm: `summaryLine({orders:1,addresses:1,loyaltyEntries:1,devices:1}, 'en')` returns "1 orders · 1 addresses · 1 loyalty entries · 1 devices".
- Impact: cosmetic; the counts are correct, the sentence is not. It is the line the customer is told to "sanity-check before they send the file anywhere".
- Confidence: confirmed for English; likely for Arabic, settled by a native reader.
- Suggested fix: plural-aware formatting (Intl.PluralRules is unreliable on Hermes, so a small hand table per language), or a label: value layout that avoids agreement.
- Live step implied: EAS build for the native app.

### F-MAU-04-003 "Your points expire on {date}" names the day the reset runs, at 03:20 Riyadh, so the points are already gone for almost all of that day

- Severity: low
- Aspect: X14 internationalisation (copy truth), X19 store and legal (customer notice)
- Where: `apps/mobile/src/features/profile/loyaltyExpiry.ts:70-83` (`expiryNotice` returns `formatExpiryDate(input.nextRunOn, ...)`); `apps/mobile/src/i18n/strings.ts:197` `pointsExpireOn: 'Your points expire on {date}.'` and `:583`; `ProfileScreen.tsx:133-137`; `supabase/migrations/20260909120000_loyalty_expiry.sql:264` (`if current_date < v_due then`) and `:300-310` (cron `'20 0 * * *'`, "00:20 UTC is 03:20 in Riyadh")
- Effective: no in the repository default (`loyalty_expiry_enabled` defaults false, read false on the chain clone); live value unknown (Production not read by this package; `CLAUDE.md` §8 records it false at the 2026-09-09 apply)
- What is wrong: `loyalty_expiry_next_run_on` is the date the job acts, and it acts at 00:20 UTC, which is 03:20 on that same date in Riyadh. A customer told "Your points expire on 1 January 2027" can reasonably plan to spend them on 1 January; by breakfast that day the balance is zero. The last day the points can be used is the day before the date shown.
- Evidence: the quoted lines; the run test is `current_date >= next_run_on` (migration header item 5), so the reset fires on the first tick of the shown date.
- How to reproduce or confirm: on a clone, enable expiry, set the schedule so `loyalty_expiry_next_run_on` is today, give a profile points, call `select public.run_loyalty_expiry()`; the ledger row is dated today, the same date the Profile screen would have shown.
- Impact: once expiry is enabled, customers who wait until the stated date lose their whole balance with a notice that read as if that day were still usable. This is the only expiry notice shipped (migration header: "the customer-facing date ... is the notice this step ships").
- Confidence: likely; whether "expire on D" is read as inclusive is a wording question for the owner and counsel, the timing itself is confirmed from the migration.
- Suggested fix: show the last usable day ("Use your points by 31 December 2026") by subtracting one day from `nextRunOn` in `formatExpiryDate`'s caller, or move the run to the end of the day before; align the loyalty terms wording either way.
- Live step implied: EAS build for the copy change; a migration and its apply if the run time moves; the terms text is a §5 live write.

### F-MAU-04-004 The Profile screen hard-codes "v1.0.0", a second copy of the app version that goes stale on the next bump and omits the build number

- Severity: low
- Aspect: X20 dead code and drift, X16 observability (support)
- Where: `apps/mobile/src/features/profile/ProfileScreen.tsx:255`; `apps/mobile/app.json:6`
- Effective: yes
- What is wrong: `{pick('Spicy Meal · v1.0.0', 'سبايسي ميل · الإصدار 1.0.0')}` is a literal. The version lives in `app.json:6` (`"version": "1.0.0"`) and `package.json:4`; nothing ties the label to either, and no build number is shown. Today the three agree.
- Evidence: the quoted line; `grep -rn "nativeApplicationVersion\|expo-application\|Constants.expoConfig" apps/mobile/src` finds only `pushRegistration.ts:67` (project id), so no code reads the version.
- How to reproduce or confirm: bump `app.json` `version` and build; the Profile screen still says v1.0.0.
- Impact: support and incident triage are told the wrong version by every build after the first bump, and cannot tell two 1.0.0 builds apart.
- Confidence: confirmed.
- Suggested fix: read the version (and build number) from `expo-constants`/`expo-application`, or add a check that fails when the literal and `app.json` differ.
- Live step implied: EAS build.

### F-MAU-04-005 AddressCard imports React, StyleSheet and color and uses none of them

- Severity: low
- Aspect: X20 dead code and drift
- Where: `apps/mobile/src/features/profile/view/AddressCard.tsx:16`, `:17`, `:19`
- Effective: no (unused imports have no runtime effect beyond bundling)
- What is wrong: `import React from 'react'`, `StyleSheet` from `react-native` and `color` from tokens are never read; styles come from `makeStyles`. The same pattern in the two address screens was recorded as F-MAU-03-005.
- Evidence: `tsc --noUnusedLocals` output: `AddressCard.tsx(16,1): error TS6133: 'React' is declared but its value is never read.`, `(17,10): ... 'StyleSheet' ...`, `(19,10): ... 'color' ...`.
- How to reproduce or confirm: the command in the method section.
- Impact: none for customers; noise that hides real unused symbols.
- Confidence: confirmed.
- Suggested fix: remove the three imports; consider `noUnusedLocals` in the mobile tsconfig.
- Live step implied: none.

### F-MAU-04-006 The label fallback is cut at 60 UTF-16 units and can split an emoji, which the database refuses as invalid JSON

- Severity: low
- Aspect: X10 input handling, X14 internationalisation
- Where: `apps/mobile/src/features/profile/addressForm.ts:142-144` (`toAddressInput`: `const label = values.label.trim() || desc.value; ... label: label.slice(0, LABEL_MAX_LENGTH)`)
- Effective: yes (every save from the profile address editor with a blank name)
- What is wrong: when the customer leaves the name blank, the label becomes the landmark (up to 500 characters) cut with `String.prototype.slice`, which counts UTF-16 code units. An emoji or other astral character straddling unit 60 leaves a lone high surrogate. `JSON.stringify` emits it as `\ud83d`, and PostgreSQL's `json` input refuses an unpaired surrogate escape.
- Evidence: `node -e` with `"x".repeat(59) + "\u{1F600}" + " more text here"`: `slice(0,60)` has length 60, last code point `d83d`, stringified tail `xxx\ud83d"`. On the clone: `json_populate_record(null::public.addresses, '{"label":"x\ud83d"}'::json)` gives `ERROR: invalid input syntax for type json DETAIL: Unicode low surrogate must follow a high surrogate.`
- How to reproduce or confirm: in the address editor, leave the name blank and enter a landmark whose 60th UTF-16 unit is the first half of an emoji; save. Whether PostgREST forwards the escape to PostgreSQL unchanged or replaces it first was not tested here (no PostgREST in the harness).
- Impact: rare; the save fails with a generic error (`classifyAddressError` has no case for `22P02`) and retrying cannot succeed until the customer types a name or edits the landmark. The migration comment at `20261005120000_server_input_bounds.sql:270-272` says `OrderTypeSelectScreen` cuts the same way, so the inline-create path likely shares it (not in this package).
- Confidence: likely for the client behaviour (confirmed) and the PostgreSQL refusal (confirmed); suspected for the end-to-end failure, settled by one save against a local Supabase stack.
- Suggested fix: cut by code point (`Array.from(label).slice(0, 60).join('')`) or by grapheme, and trim the result.
- Live step implied: EAS build.
