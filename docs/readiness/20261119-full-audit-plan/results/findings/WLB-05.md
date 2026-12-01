# WLB-05 findings: console lib (mappers, maps, menu ordering, mirrors, Moyasar helpers, numeric fields, observability, online-payment gate, alerts API test)

Package files (pinned commit `fe53628`): `src/lib/mappers.ts`, `maps.ts`, `maps.test.ts`, `menuOrdering.ts`, `menuOrdering.test.ts`, `mirrorParity.test.ts`, `moyasarAdminTest.ts`, `moyasarAdminTest.test.ts`, `moyasarWebhookVerification.ts`, `moyasarWebhookVerification.test.ts`, `numericField.ts`, `numericField.test.ts`, `observability/devTest.ts`, `observability/devTest.test.ts`, `observability/index.ts`, `onlinePaymentGate.ts`, `onlinePaymentGate.test.ts`, `operationsAlertsApi.test.ts`. Every file was read in full, line 1 to the last.

Current tree (`50a2241`, `auditcur3`): 17 of the 18 files are byte-identical to the pinned tree (`cmp -s`). The eighteenth, `src/lib/mappers.ts`, differs only at `:308-309`, where the brand-settings comment was rewritten (F-X20-001). Every line number from `:310` on moves down by two in the current tree.

Execution: the nine test files in this package (plus `mappers.test.ts`, owned by WLB-04) were run in a scratch copy of the tree outside the repository (vitest 4.1.12). All 96 tests in this package pass. A scratch probe test ran `parseNumericCommit`, `mapModifierGroup`, `productBlockedByOptions` and `sortRows`. A local clone of `sma_chain_template` (`audit_wlb_05_1`, dropped afterwards) ran two probes inside a rolled-back transaction: the modifiers read policies, and `set_payment_settings`. Nothing live was touched. The payment freeze (CLAUDE.md §6) was respected: no payment function was called and no provider setting was changed outside the rolled-back local transaction.

## Summary

| ID  | Severity | Title                                                                                                                      | Effective today      |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| 001 | low      | Withdrawn (inactive) modifiers reach the console as live options, so the branch and call-centre boards miss a blocked item | yes                  |
| 002 | low      | Console category order tie-breaks by name; the app does not, so tied ranks show in a different order                       | yes                  |
| 003 | low      | Numeric commit accepts more decimals than the column keeps, and exponent notation; Arabic-Indic digits are refused         | yes                  |
| 004 | low      | The online-payment "can turn on" rule exists only in the console; the settings RPC enables online payment for any provider | yes                  |
| 005 | low      | Mirror parity test guards two of the six modules that call themselves mirrors; the pure `legal.ts` lists are unguarded     | yes                  |
| 006 | low      | Comments that disagree with the code, and small test gaps, in this package                                                 | yes (one part fixed) |

No critical or high finding.

### F-WLB-05-001 Withdrawn (inactive) modifiers reach the console as live options, so the branch and call-centre boards miss a blocked item

- Severity: low
- Aspect: correctness, truth of comments, data (§5.1 items 1, 8)
- Where: `src/lib/mappers.ts:125-138` (`mapModifierGroup`); `src/lib/api.ts:790` (catalog `modifiers` fetch, no `is_active` filter); `src/types.ts:131-137` (`Modifier` has no `isActive`); consumer `src/components/ops/branchConsole.ts:278-286` (`productBlockedByOptions`), used by `src/components/ops/BranchConsole.tsx:182` and, through `boardInput`, `src/components/ops/CallCentreConsole.tsx:171-184`; policies `supabase/migrations/20260810…_remove_anon_role_helper_rpcs.sql:56-61`; deactivation `supabase/migrations/20260826…_import_lazywait_addon_groups.sql:208-211`
- Effective: yes
- Fixed since the pinned commit: no (current `src/lib/mappers.ts:125-138` unchanged; `branchConsole.ts` byte-identical)
- What is wrong: the comment at `:125` says the mapper "Nests each group's active modifiers", but `:136` filters on `group_id` only. A staff session reads inactive modifiers (`modifiers_select_inactive_staff`, `using (not is_active and public.is_staff())`), and the Lazywait addon import deactivates withdrawn addons rather than deleting them. So the console's modifier groups carry withdrawn options, and the domain type has no field that would let a screen tell them apart. `productBlockedByOptions` counts them as open: a required group whose only active option is closed at a branch, but which also holds a withdrawn option, is reported as not blocked. The customer app reads modifiers under the customer role, sees only active ones, and treats the same product as out of stock. `place_order` also accepts only active modifiers (`20260924…_place_order_variant_availability.sql:373`, `where m.id = v_mod_id and m.is_active`).
- Evidence: `mappers.ts:125` `/** Nests each group's active modifiers under it (the app renders them together). */`; `:136` `modifiers: modifiers.filter(m => m.group_id === g.id).map(mapModifier),`. `api.ts:790` `supabase.from('modifiers').select('*').order('sort_order')`. `branchConsole.ts:284` `(g) => g.modifiers.filter((m) => !closed.has(m.id)).length < requiredCount(g),`. `import_lazywait_addon_groups.sql:208-211` `update public.modifiers set is_active = false ... where group_id = v_group_id and lazywait_addon_id is not null`. Local clone, one inactive modifier inserted, rolled back: read as an AAL2 admin `staff_sees_inactive = 1`; read as `anon` `anon_sees_inactive = 0`. Scratch probe: `mapModifierGroup` over one active and one inactive modifier returned `[ 'a', 'w' ]`. `productBlockedByOptions` with the active one closed returned `false`. The only test (`mappers.test.ts:67-76`, "nests a group's active modifiers") passes two active modifiers, so it cannot catch this.
- How to reproduce or confirm: in a scratch test, call `mapModifierGroup` for a required group (min 1) with one active and one `is_active: false` modifier. Then call `productBlockedByOptions(product, [group], new Set([activeId]))`. It returns `false`. On a local clone, insert an inactive modifier and select it as an admin (it is returned) and as `anon` (it is not).
- Impact: branch staff and call-centre agents. After a Lazywait addon is withdrawn, closing the last remaining active option of a required group at a branch leaves the item shown as available on the branch console and the call-centre board, while the app shows it out of stock and the server refuses it. An agent can tell a caller an item is orderable when it is not. The menu screens also list withdrawn options as current. No money or data is at risk.
- Confidence: confirmed (local clone and scratch probe). Whether Production holds inactive modifiers today is unknown: no Production read was made.
- Suggested fix: direction only. Filter `is_active` in `mapModifierGroup`, or carry `isActive` on `Modifier` and have the orderability helpers skip inactive options. Add a test with an inactive modifier.
- Live step implied: none (console change, ships with the console deploy)

### F-WLB-05-002 Console category order tie-breaks by name; the app does not, so tied ranks show in a different order

- Severity: low
- Aspect: correctness, duplicate rule / parity claim, tests (§5.1 items 1, 9, 10)
- Where: `src/lib/menuOrdering.ts:8-10` (claim), `:33-37` (`sortRows`); `apps/mobile/src/features/menu/menuSections.ts:120-121` (categories), `:137-138` (products); tie source `src/context/AppContext.tsx:1073` (`categories.length + 1`) and `:1223` (imported `c.sortOrder`)
- Effective: yes
- Fixed since the pinned commit: no (`menuOrdering.ts` and `menuSections.ts` byte-identical; current `AppContext.tsx:1094` still `categories.length + 1`)
- What is wrong: the header says `sortRows` "must agree with the mobile app's `buildMenuSections`". The console then uses `sortRows` for categories as well as products (`MenuManagementPanel.tsx:237`). The app sorts categories by `sortOrder` alone, while `sortRows` also tie-breaks on `nameEn`. Two categories with the same rank therefore show in name order in the console and in fetch order in the app. Ties are reachable. A new category gets `categories.length + 1`, which repeats an existing rank once any category has been deleted, and an imported category keeps its file's rank. No test compares the two implementations. `menuOrdering.test.ts` tests only the console copy, and `menuSections.test.ts` tests only the app copy.
- Evidence: `menuOrdering.ts:36` `.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.nameEn.localeCompare(b.nameEn));`. `menuSections.ts:121` `.sort((a, b) => a.sortOrder - b.sortOrder)`. Scratch probe with two categories at rank 3 (`Zebra` first in input, `Apple` second): console order `[ 'a', 'z' ]`, app-style order `[ 'z', 'a' ]`. `grep -rln menuOrdering apps src supabase` finds only `MenuManagementPanel.tsx` and `menuOrdering.test.ts`. The same grep for `buildMenuSections` finds its definition (known positive).
- How to reproduce or confirm: create categories A, B, C, delete A, then create D. D gets rank 3, the same as C. Compare the console menu order with the app.
- Impact: an administrator arranging the menu sees an order that is not the customer's until one move rewrites every rank (the RPCs renumber 1..N from array position). The effect is cosmetic, but the module exists to prevent exactly this disagreement.
- Confidence: confirmed (code and scratch probe). Whether Production holds tied category ranks is unknown.
- Suggested fix: direction only. Make the app tie-break categories as well, or give `sortRows` a category mode. Add one parity test that runs both on the same input. Insert new categories at `max(sortOrder) + 1`.
- Live step implied: an app change ships only with an EAS build. A console-only fix needs none.

### F-WLB-05-003 Numeric commit accepts more decimals than the column keeps, and exponent notation; Arabic-Indic digits are refused

- Severity: low
- Aspect: inputs, money (§5.1 items 2, 7), tests
- Where: `src/lib/numericField.ts:49-69` (`parseNumericCommit`); caller `src/components/admin/view/NumericCommitField.tsx:56,76-77`; columns `supabase/migrations/20260707…_catalog.sql:17-18` (`delivery_fee`, `min_delivery_order` `numeric(10,2)`), `supabase/migrations/20260707…_app_settings.sql:16` (`vat_percentage numeric(5,2)`)
- Effective: yes
- Fixed since the pinned commit: no (both files byte-identical)
- What is wrong: the module promises to commit only "a real, in-range number". It uses `Number(trimmed)`, which also accepts `12.345` (committed as 12.345 and silently rounded to 12.35 by the column), `1e3` (1000), and hex, binary and octal literals. For integer fields (ETA minutes), `1e1` passes as 10. The browser's `type="number"` input blanks hex before it reaches the parser, but exponent and extra decimals pass the input. The field shows the unrounded value until the next catalog read. The VAT field rounds a typed rate the same way, and VAT is re-split onto every receipt. Separately, Arabic-Indic digits (`٢٥`) return `not-a-number`. Whether a browser's number input lets them through is unknown; if it does, an Arabic keyboard user gets a silent revert.
- Evidence: scratch probe output `{"0x10":{"ok":true,"value":16},"1e3":{"ok":true,"value":1000},"0b11":{"ok":true,"value":3},"0o7":{"ok":true,"value":7},"٢٥":{"ok":false,"reason":"not-a-number"},"12.345":{"ok":true,"value":12.345},"1e-7":{"ok":true,"value":1e-7}}`. `numericField.ts:62` `const parsed = Number(trimmed);`. `NumericCommitField.tsx:76` `type="number"`. The test file has no case with more than two decimals or with an exponent (`numericField.test.ts:13-85`).
- How to reproduce or confirm: in the console, type `12.345` into a branch delivery fee and press Enter. After a reload the fee reads 12.35. Run `parseNumericCommit('1e3')` and it returns `{ ok: true, value: 1000 }`.
- Impact: administrators editing fees, minimum order or VAT. A typed third decimal is stored rounded without notice. An exponent form commits a value the operator may not have meant. The amounts are small and visible after reload.
- Confidence: confirmed for the parser (executed). Browser input behaviour for Arabic-Indic digits is unknown, because no browser was driven.
- Suggested fix: direction only. Accept only a plain decimal pattern with a per-field scale (2 for money and VAT, 0 for minutes). Normalise Arabic-Indic digits before parsing. Add tests for both.
- Live step implied: none

### F-WLB-05-004 The online-payment "can turn on" rule exists only in the console; the settings RPC enables online payment for any provider

- Severity: low
- Aspect: authorization (§5.6: a control hidden in the UI but open in the API), payment (frozen area, read only)
- Where: `src/lib/onlinePaymentGate.ts:14-16,28-33`; caller `src/components/admin/SettingsPanel.tsx:90`; `supabase/migrations/20260709…_payment_methods.sql:50-84` (`public.set_payment_settings`)
- Effective: yes
- Fixed since the pinned commit: no (both files byte-identical; `set_payment_settings` has no later definition in either tree)
- What is wrong: `canEnableOnlinePayment` allows the switch only for an enabled Moyasar row in `live` or `test` mode. The server function that writes the switch checks `is_admin()` and nothing about the provider. An administrator calling the RPC directly can therefore turn customer online payment on with the provider disabled, or still set to `tap`. The file says so itself ("THIS GATES THE CONSOLE CONTROL, NOT THE SETTING"), so this is a known convention rather than a hidden one. It is still the shape §5.6 names, and it is the only barrier between the setting and customers being offered a method that fails at the payment step.
- Evidence: `onlinePaymentGate.ts:14-16` `THIS GATES THE CONSOLE CONTROL, NOT THE SETTING. The settings RPC does not consult it, so a direct call can still turn online payment on`. `payment_methods.sql:64-71` `if not public.is_admin() then raise ... end if; ... update public.app_settings set online_payment_enabled = coalesce(p_online_enabled, false),`. Local clone, in a rolled-back transaction: the payment `integration_settings` row was set to `provider_name = 'tap', enabled = false`, the caller was an `authenticated` admin with `aal = aal2` (`is_admin = t`), and `set_payment_settings(true, true, 'online', false)` returned `online_payment_enabled = t`.
- How to reproduce or confirm: as above, on a local clone of `sma_chain_template`, in a transaction that is rolled back.
- Impact: needs an AAL2 administrator acting outside the console. Customers would then be offered online payment that `payment-initiate` refuses, according to the gate's own header (not re-verified here). No money moves. Severity stays low because the actor is already fully trusted.
- Confidence: confirmed (executed locally)
- Suggested fix: direction only. Have `set_payment_settings` refuse `p_online_enabled = true` unless the payment integration row is enabled and names the selected provider. Any such change is payment work under the CLAUDE.md §6 freeze and needs the owner's decision.
- Live step implied: a migration apply (§5) and owner approval under the §6 freeze

### F-WLB-05-005 Mirror parity test guards two of the six modules that call themselves mirrors; the pure `legal.ts` lists are unguarded

- Severity: low
- Aspect: dead and duplicate code, "check every mirror and parity claim" (§5.1 item 9), tests
- Where: `src/lib/mirrorParity.test.ts:62-70` (`MIRRORS`), `:8` (mentions legal.ts), `:120`; `apps/mobile/src/lib/legal.ts:1-6` ("Mirrors the web app's src/lib/legal.ts"); `src/lib/legal.ts:1-50`
- Effective: yes
- Fixed since the pinned commit: no (`mirrorParity.test.ts` and `src/lib/legal.ts` byte-identical in the current tree)
- What is wrong: the test exists because hand-kept mirrors "quietly stop being true", and it quotes the old header that held the pair together "same pattern as legal.ts". The legal.ts pair is not in `MIRRORS`, and `:120` (`expect(MIRRORS.length).toBe(2)`) fixes the count at two. The mobile `legal.ts` calls itself a mirror. The two files differ (the web copy has `ActiveLegalRow` and an active-only filter; the mobile copy is 41 lines against 50), so they cannot be added as-is. But the shared part, `LEGAL_DOCUMENT_TYPES` and the fallback titles, is held identical by nothing. Today both lists name the same nine document types in the same order (compared by extracting the arrays).
- Evidence: enumerating same-named modules under `src/lib` and `apps/mobile/src/lib` gives `geo.ts`, `legal.ts`, `map.ts`, `mappers.ts`, `maps.ts`, `payment.ts`, `supabase.ts`, `supportContact.ts`. Of those, only `geo.ts` and `supportContact.ts` are in `MIRRORS`. `grep -rn -i mirror apps/mobile/src/lib/*.ts` (known positive: it finds `geo.ts:2` and `supportContact.ts:7`) also finds `legal.ts:2`, `map.ts:2` ("Mirrors the web app's src/lib/map.ts"), `mappers.ts:3` and `payment.ts:2` ("Started as a mirror"). `map.ts`, `mappers.ts` and `payment.ts` are environment-specific by design (Vite against Expo environment variables, different domain types), so a code-identity test cannot hold them. They have also drifted in substance: the web `map.ts` treats a Mapbox token that does not start with `pk.` as invalid (`src/lib/map.ts`, `tokenLooksPublic`), and the mobile copy has no such check (cross-reference for the mobile package). `legal.ts` is different: its shared part is a pure constant list that could be guarded and is not. `maps.ts` is two unrelated modules sharing a name (the mobile one builds Apple Maps, `geo:` and Google directions links).
- How to reproduce or confirm: add a tenth type to `src/lib/legal.ts` only and run `vitest run src/lib/mirrorParity.test.ts`. It still passes.
- Impact: a legal document type added on one side shows in the console but not in the app's Legal & Support list or link labels, or the other way round, with no failing check. No money or data is at risk.
- Confidence: confirmed (reading and enumeration; the mutation in the reproduction step was not executed). The `map.ts` drift is recorded here only as a cross-reference; its impact belongs to the mobile package.
- Suggested fix: direction only. Move the shared constants into a block or file both sides import, or add a parity assertion over `LEGAL_DOCUMENT_TYPES` and the title map only.
- Live step implied: none

### F-WLB-05-006 Comments that disagree with the code, and small test gaps, in this package

- Severity: low
- Aspect: truth of comments and names (§5.1 item 8), tests (§5.1 item 10)
- Where: `src/lib/mappers.ts:413-414`, `:308-309`; `src/lib/observability/devTest.ts:13` and `:20-25`; `src/lib/moyasarAdminTest.ts:56-58`; `src/lib/observability/devTest.test.ts:15-45`; `src/lib/operationsAlertsApi.test.ts:202-221`; `src/lib/moyasarAdminTest.test.ts:172-176`
- Effective: yes (part b is fixed)
- Fixed since the pinned commit: partly. (b) is fixed at current `src/lib/mappers.ts:308-311`. (a), (c), (d) and the test gaps are unchanged; (a) is now at current `src/lib/mappers.ts:415-416`.
- What is wrong:
  - (a) `mappers.ts:413-414` says "`mappers.test.ts` pins this omission" (the `is_active` and `earns_loyalty_points` omission from `productToDbUpdate`). `mappers.test.ts` never calls `productToDbUpdate`. The pin is in `src/lib/productEditMapper.test.ts:24-38`, so a reader following the pointer finds nothing.
  - (b) `mappers.ts:308-309` said support numbers "have no backend yet". `DbAppSettings` already carried `support_phone`, `support_whatsapp` and others (`api.ts:117-122`), and `brand_name_en`/`brand_name_ar` (`api.ts:94`) are not mapped at all. Fixed in the current tree, where the placeholder fields were removed (F-X20-001).
  - (c) `devTest.ts:13` documents `__spicySentryTest.render() — throws on next render (exercises the boundary)`. `DevSentryTestApi` (`:20-25`) has `status`, `message`, `exception` and `rejection` only, so the documented hook does not exist. This is development-only; `main.tsx:16-20` loads the module only under `import.meta.env.DEV`, as the header says.
  - (d) `moyasarAdminTest.ts:57-58` says the reason is null "when the provider is ready to take a live-mode payment". It is also null for a ready TEST-mode status (`moyasarAdminTest.test.ts:58-59`, where `ready.mode` is `'test'`). The panel shows no notice for null (`MoyasarPaymentPanel.tsx:154-155`), so nothing misleads on screen; only the comment is wrong.
  - Test gaps: `devTest.test.ts` does not exercise `rejection()` or `registerDevSentryTest`. `operationsAlertsApi.test.ts:202-221` passes a valid `digest_local_time` and never asserts what comes back. The currency-exponent parity check (`moyasarAdminTest.test.ts:173`) iterates a hard-coded list, so a currency added only to the server table would not be compared.
- Evidence: `grep -rn productToDbUpdate src apps supabase` finds the definition, `AppContext.tsx:1107`, comments, and the test in `productEditMapper.test.ts:3,25`, but nothing in `mappers.test.ts`. The same grep for `productToDbInsert` finds `mappers.test.ts:5,290` (known positive). `grep -rn "render()"` over `src/lib/observability` finds only `devTest.ts:13`.
- How to reproduce or confirm: read the cited lines. For (c), in a dev build, `window.__spicySentryTest.render` is `undefined`.
- Impact: a maintainer is misled about where a safety pin lives, or tries a hook that does not exist. No runtime effect.
- Confidence: confirmed
- Suggested fix: direction only. Correct the four comments, and add the three small tests.
- Live step implied: none
