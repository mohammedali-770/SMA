# DOC-10 findings

Package: `docs/LOYALTY.md` (995 lines), `docs/MAPS.md` (238 lines) and `docs/NODE_VERSION.md` (65 lines), each read in full from line 1 to the last line in consecutive ranges. Checked against the pinned tree (`fe53628`) and compared with the current tree (`50a2241`): `MAPS.md` and `NODE_VERSION.md` are byte-identical in both; `LOYALTY.md` differs only by two inserted passages (a new section 3b on points held by an open card checkout, and a paragraph on campaigns cascading on delete) plus one added test row. None of the findings below is touched by those insertions, and none is fixed in the current tree. The claims register is `results/notes/claims/DOC-10.md`.

No critical or high finding. Eight findings: one medium, seven low. The package has no code units (`units.tsv` has no DOC-10 rows), so there is no units file content. Local execution was not possible: the Postgres socket refused connections and `sma_chain_template` was not reachable, so the two numeric examples in `LOYALTY.md` (the 212-point example and the two expiry dates) were recomputed by hand in Python from the migration logic instead.

### F-DOC-10-001 LOYALTY.md says points are credited when an order is placed, that the code and the customer terms agree, and that points are being earned today; the same file's last section, the migrations and the card-payment gaps register say otherwise

- Severity: medium
- Aspect: documents (§5.8: contradictions inside one document; claims about live state; legal promises)
- Where: `docs/LOYALTY.md:3-5` ("Points are being earned and spent by real customers today"), `:602` ("v2.2 IS LIVE and the code and the document now agree"), `:676-680` ("They are added when the order is **placed** — `place_order` writes the ledger row in the same transaction as the order"), against `:831-927` (section "Points are earned at DELIVERY, not at order creation (2026-09-14)")
- Effective: yes for the document. Whether the live terms text is still v2.2 is a Phase 7 read.
- What is wrong: Three passages describe a behaviour that `20260918120000` (applied 2026-09-14) and `20260921120000` removed. Since then both creation paths write an `earn_pending` ledger row and the balance does not move at creation; only `admin_set_order_status` credits a real `earn` row, and only on the `delivered` transition. The document records this itself in its last section but leaves the earlier passages unqualified. Section 7 tells an operator that "the code and the document now agree" and quotes the v2.2 terms as correct, while the repository's own card-payments register (`docs/readiness/20261113-card-payments-gaps.md`, PG-22) records that the live v2.2 sentence "Points are added when you place the order, and your balance updates immediately" is already wrong, and that no order has been credited since 2026-09-14 because nobody advances orders to Delivered (PG-21). `LOYALTY.md` records neither PG-21 nor PG-22, and its header still describes a programme in which points are credited to real customers (section 7 also says the five accounts holding points "are all owner test accounts", `:639-642`, which sits oddly with "real customers today").
- Evidence: `docs/LOYALTY.md:676` "1. **"Points are added when the order is completed."** They are added when the" and `:677-678` "order is **placed** — `place_order` writes the ledger row in the same transaction as the order." Against `supabase/migrations/20260924120000_place_order_variant_availability.sql:645-648` "'earn_pending', not 'earn': recorded, visible, and NOT in the spendable balance. admin_set_order_status promotes it on delivery." and `supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:785-789` (the only `insert ... 'earn'` among the effective definitions: `grep -n "'earn'," supabase/migrations/2026092*.sql supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql` returns only that file's line 788, with the same search over the later migrations returning nothing). `supabase/functions/lazywait-webhook/index.ts` contains no `delivered` transition (`grep -n "status.*delivered"` finds nothing there; the same search is positive in `push-dispatch`, so the term is searchable).
- How to reproduce or confirm: On a clone of the chain, place a pickup order for a customer with loyalty on and read `profiles.loyalty_points` and `loyalty_transactions`: one `earn_pending` row, balance unchanged. Then call `admin_set_order_status(order, 'delivered')` as an administrator at AAL2 and see the `earn` row appear. Not executed here (database unavailable); read from the effective function bodies.
- Impact: An operator or counsel reading section 7 would conclude that the customer terms and the behaviour match and that points arrive at once. They do not, and (per PG-22) in practice no points have been credited since 2026-09-14. The document is the one that `docs/ownership.json` routes loyalty changes to, so it is where a maintainer looks first. It also feeds the store listing claims in `docs/store/LISTING_COPY.md`.
- Confidence: confirmed for the contradiction and the code; likely for "no order credited since 2026-09-14", which is taken from the register (live data, Phase 7).
- Fixed since the pinned commit: no. Current tree `docs/LOYALTY.md:3`, `:649` and `:723-725` carry the same text (line numbers shifted by the inserted section 3b).
- Suggested fix: Add one banner under the header and one under section 7 stating that terms v2.2 describe crediting at placement, which has been false since 2026-09-14, link PG-21 and PG-22, and amend `:676-680` to say that it describes what the terms said then. The terms themselves are an owner decision (a live legal-document write; see `F-DLG-05-001`).
- Live step implied: none for the documentation fix. Correcting the live terms is a §5 write needing the owner's approval and a rebuild of the policy pages.

### F-DOC-10-002 LOYALTY.md lists three ledger types where the constraint admits five, and its test table omits the suites that the later sections rely on

- Severity: low
- Aspect: documents (stale), tests
- Where: `docs/LOYALTY.md:35-36` ("`loyalty_transactions` is the append-only ledger behind it (`earn`, `redeem`, `adjustment`)"), `:565-578` (section 6 table)
- Effective: yes
- What is wrong: `loyalty_transactions_type_check` now admits `'earn', 'redeem', 'adjustment', 'expire', 'earn_pending'`. The section 1 description predates expiry and deferred earning, and a reader building a balance report from it would miss `earn_pending` (a promise, not balance) and `expire`. "Append-only" is a grant-level property (customers hold `select` only), not enforced by a trigger. Separately, the section 6 table of suites does not list `loyalty_earn_on_settlement_test.sql`, `loyalty_earn_snapshot_path_test.sql` or `loyaltyEarnState.test.ts`, which the later sections cite by name (`:897`, `:926-927`, `:979`), so a reader following the table believes the delivery-time earning rule has no suite.
- Evidence: `supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:62` `check (type in ('earn', 'redeem', 'adjustment', 'expire', 'earn_pending'));`. `supabase/migrations/20260707120900_loyalty_audit.sql:46-48` `revoke all on public.loyalty_transactions from anon, authenticated;` then `grant select ... to authenticated;`. The suites exist: `supabase/tests/loyalty_earn_on_settlement_test.sql:237` "CASE 5b", `supabase/tests/loyalty_earn_snapshot_path_test.sql:292` "CASE 6".
- How to reproduce or confirm: `grep -n "loyalty_earn_on_settlement_test\|loyalty_earn_snapshot_path_test" docs/LOYALTY.md` shows them only in the later sections, not in the section 6 table.
- Impact: Minor. A maintainer could miss two suites when judging coverage, and a data analyst could misread a balance.
- Confidence: confirmed
- Fixed since the pinned commit: partly. Current tree `docs/LOYALTY.md:613-625` adds one test row (`loyalty_points_reservation_test.sql`) but the line 35 list and the missing rows are unchanged.
- Suggested fix: Name all five types in section 1 and add the missing suites to section 6.
- Live step implied: none

### F-DOC-10-003 LOYALTY.md presents work as in flight on branches that are already in the pinned tree, and uses future tense for a migration that was applied

- Severity: low
- Aspect: documents (stale)
- Where: `docs/LOYALTY.md:66-69` ("This is on branch `fix/checkout-points-preview-20261114`... the web checkout at `/app` gets it when the branch is merged"), `:94-95` ("On branch `fix/checkout-loyalty-settings-reread-20261117`"), `:810-813` ("**The migration ships first:** #457 is merged and applied before this console change merges")
- Effective: yes (document)
- What is wrong: The code these passages describe is present in the pinned commit: `apps/mobile/src/features/checkout/checkoutGuards.ts:222` (`effectiveLoyaltyRedemption`), `:271` (`decideLoyaltyRedemptionChange`), `apps/mobile/src/services/api.ts:217` (`readLoyaltyRedemption`), `apps/mobile/src/features/checkout/previewParity.test.ts` with a 23-case fixture, so both branches have merged. `20261008120000_admin_loyalty_stats` is recorded as applied on 2026-11-13 (`docs/MIGRATIONS.md` ledger row 105). A reader cannot tell what is live on `/app` today from these sentences, and "app customers get it only with the §47.17 build" is a dated statement with no date.
- Evidence: `docs/LOYALTY.md:66-69` and `:94-95` quoted above; `grep -n "decideLoyaltyRedemptionChange\|effectiveLoyaltyRedemption" apps/mobile/src/features/checkout/checkoutGuards.ts` returns lines 222 and 271 in the pinned tree.
- How to reproduce or confirm: `git log` on the two named branches would show the merge; here the presence of the code in the pinned tree is the evidence.
- Impact: Low. It misleads about delivery state, not behaviour.
- Confidence: confirmed
- Fixed since the pinned commit: no. Same text in the current tree at `:66`, `:94` and `:857`.
- Suggested fix: Replace branch names with "merged" and a date, or delete the sentences once the build ships.
- Live step implied: none

### F-DOC-10-004 MAPS.md's list of Google APIs the key must allow omits the Geocoding API that the web picker calls

- Severity: low
- Aspect: documents (runbook step that cannot work as written); configuration
- Where: `docs/MAPS.md:77-84` ("the key must allow **both**: Maps JavaScript API ... Places API (New)"), against `apps/mobile/src/components/LocationPickerMap.web.tsx:126-136`
- Effective: yes
- What is wrong: The web variant of the picker reverse-geocodes the pin with `new g.Geocoder().geocode(...)`, which the Maps JavaScript API serves through the Geocoding API. A key restricted to the two APIs listed, as the runbook instructs and as the root `.env.example` also says ("the map and the address search need Maps JavaScript API and Places API (New)"), would answer `REQUEST_DENIED`. The code treats any status other than `OK` as "no address" and returns silently, so the only symptom is that the location description is never prefilled on web. The native app uses the OS geocoder (`Location.reverseGeocodeAsync`), which needs no key, so this affects only `/app`.
- Evidence: `LocationPickerMap.web.tsx:128-135` `new g.Geocoder().geocode({ location: ..., language: lang }, (results, status) => { if (status !== 'OK' || !results?.[0]) return; ...` and `docs/MAPS.md:83-84` "Restricting to Maps JavaScript API alone **breaks the dashboard's delivery zone and branch address search**." The search `grep -rn "Geocoder" src apps/mobile/src` is positive for exactly this file (and the dashboard has no `Geocoder` use), so the term was tested.
- How to reproduce or confirm: Needs the real key and a browser; not done. Google's Maps JavaScript API documentation for the Geocoding service says the Geocoding API must be enabled in the same project. Settle by calling the Geocoder from `/app` with the production key restricted to the two listed APIs.
- Impact: Web customers who press "use my location" get a pin but no street name in the description field, and nothing reports it.
- Confidence: likely (depends on how the live key is restricted, which is Phase 7 and dashboard state)
- Fixed since the pinned commit: no. Current `docs/MAPS.md` is byte-identical, and `LocationPickerMap.web.tsx:126-128` is unchanged.
- Suggested fix: Add the Geocoding API to the list, or drop the web reverse geocode and say so.
- Live step implied: possibly a Google Cloud key restriction change, an owner dashboard action.

### F-DOC-10-005 MAPS.md's "Diagnosing a blank or missing map" describes only the native picker; the web picker reports nothing and cannot see a rejected key

- Severity: low
- Aspect: documents (overclaim); failure visibility
- Where: `docs/MAPS.md:16-18` ("both variants ... must stay in lockstep") and `:214-229` ("`LocationPickerMap` reports failures to Sentry as `MAP_LOAD_FAILED`"), against `apps/mobile/src/components/LocationPickerMap.web.tsx:85-111`
- Effective: yes
- What is wrong: Only `LocationPickerMap.tsx` installs `window.gm_authFailure`, posts `__mapError`, and calls `captureMessage(... code: 'MAP_LOAD_FAILED' ...)` (`LocationPickerMap.tsx:91`, `:156-168`). The web file has none of that: a script load error sets `failed` and shows the "setup required" hint with no report, and a key rejected for referrer or billing (the common failure the page itself lists) still resolves the script callback, so the map draws as a grey canvas with no signal at all. The reason table also omits two reasons the native code emits (`script_error: ...` from `window.onerror`, and `mapbox_error: ...` for the Mapbox provider, `LocationPickerMap.tsx:92`, `:125`). The two variants are therefore not in lockstep on failure handling, and the diagnosing table is silent on which build it describes. The Vercel `/app` web export is a live customer surface.
- Evidence: `grep -n "gm_authFailure\|captureMessage\|MAP_LOAD" apps/mobile/src/components/LocationPickerMap.tsx` returns lines 30, 77, 91, 161 and 164; the same search over `LocationPickerMap.web.tsx` returns none (the term is positive on the native file, so the negative on the web file is meaningful).
- How to reproduce or confirm: Build the web export with a key whose referrer list excludes the origin and open the delivery location screen: blank map, no Sentry event. Not run here.
- Impact: A broken web map after a key change would go unreported, and an operator following the page would look for Sentry events that cannot exist.
- Confidence: confirmed for the code difference; the production effect is likely
- Fixed since the pinned commit: no. Current `LocationPickerMap.web.tsx` has the same `Geocoder`, no `gm_authFailure` and no `captureMessage`.
- Suggested fix: State in the doc that the table covers native only, and add the missing reasons; separately, give the web picker the same `gm_authFailure` hook and report.
- Live step implied: a web deploy for the code half only.

### F-DOC-10-006 MAPS.md says no pull-request job reads app.json; several do, though none guards the iOS query scheme

- Severity: low
- Aspect: documents (false claim, correct conclusion)
- Where: `docs/MAPS.md:196-198` ("**No pull-request job reads `app.json`** — the EAS workflow is `workflow_dispatch` plus tag-push — so this key is first exercised at build time")
- Effective: yes
- What is wrong: `apps/mobile/src/components/iosPurposeStrings.test.ts:37` and `apps/mobile/src/lib/webExportConfig.test.ts:21` read `../../app.json`, and `vitest.config.ts` includes `apps/mobile/src/**/*.test.ts`, which the unit gate runs on every pull request; `apps/mobile/scripts/export-web.js:43` also requires `../app.json` when source maps upload. What is true is the narrower claim: nothing asserts `ios.infoPlist.LSApplicationQueriesSchemes`. `grep -rln "LSApplicationQueriesSchemes" --include=*.ts --include=*.js --include=*.mjs --include=*.sh --include=*.yml .` finds only `maps.ts`, `openDirections.ts` (comments) and `app.json`, and the same search over a file that does contain the term (`app.json`) is positive.
- Evidence: `docs/MAPS.md:196-198` quoted above; `iosPurposeStrings.test.ts:37` `const appJson = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8'))`.
- How to reproduce or confirm: Delete the `LSApplicationQueriesSchemes` entry and run `npm test`: it still passes.
- Impact: The practical warning stands (a missing scheme would silently give every iOS customer Apple Maps), but the stated reason is wrong, and the cheapest fix, a one-line assertion in an existing app.json test, is dismissed by it.
- Confidence: confirmed
- Fixed since the pinned commit: no (file identical).
- Suggested fix: Reword to "no test asserts this key" and add the assertion beside the existing `app.json` couplings.
- Live step implied: none

### F-DOC-10-007 Documentation ownership does not cover the web picker, the directions code, app.json or eas.json for maps, and not at all for the Node version

- Severity: low
- Aspect: documents (ownership gate), configuration
- Where: `docs/ownership.json:228-236` (rule `maps`: sources are `apps/mobile/src/lib/map.ts`, `maps.ts`, `mapsLink.ts`, `LocationPickerMap.tsx`); no rule names `docs/NODE_VERSION.md` (`grep -n "NODE_VERSION" docs/ownership.json` returns nothing, while `docs/README.md:73` links it)
- Effective: yes
- What is wrong: `MAPS.md` states that the two picker variants must move in lockstep, yet an edit to `LocationPickerMap.web.tsx`, `openDirections.ts`, `apps/mobile/app.json` (the `LSApplicationQueriesSchemes` entry) or `apps/mobile/eas.json` (the `environment` pins the doc depends on) does not require a `MAPS.md` change. A change to `.nvmrc` or `package.json` `engines.node` likewise needs no change to `NODE_VERSION.md`, although the doc's last section says to change them together. The positive control: the rule exists and names `docs/MAPS.md` (`ownership.json:237`), so the search is valid.
- Evidence: `docs/ownership.json:230-236` lists four sources and one doc.
- How to reproduce or confirm: Edit only `LocationPickerMap.web.tsx` on a branch and run `npm run docs:check`: no ownership failure is expected from this rule.
- Impact: The drift in F-DOC-10-004 and F-DOC-10-005 is the kind this gate exists to stop.
- Confidence: likely (the rule evaluator was read in outline only, not executed)
- Fixed since the pinned commit: no
- Suggested fix: Add the missing sources to the `maps` rule and add a rule for `.nvmrc`, `package.json` engines and `.github/workflows/*.yml` node setup.
- Live step implied: none

### F-DOC-10-008 NODE_VERSION.md overstates that the version cannot drift between workflows, lists six of the surfaces, and quotes a stale stack trace line

- Severity: low
- Aspect: documents (overclaim, stale)
- Where: `docs/NODE_VERSION.md:5-7` ("Every GitHub workflow that sets up Node reads it ... so the version cannot drift between workflows"), `:35-44` (surface table), `:29` (`src/lib/supabase.ts:19:25`)
- Effective: yes
- What is wrong: (a) The sentence is true as worded but the conclusion is not: `.github/workflows/change-control.yml:119` runs `node scripts/check-workflow-pins.mjs` with no `setup-node` step, so that gate runs on whatever Node the `ubuntu-latest` image carries, and the guard test suite (`change-control.yml:96-108`) deliberately uses the runner's Node as one of its parsers. (b) The table lists `eas-build.yml`, `eas-status.yml` and `deploy-functions.yml` but not `design-system.yml`, `docs.yml`, `production-gates.yml` (three jobs) or `dependency-audit-weekly.yml`, of which `design-system.yml:152` is the job that runs `npm test`, the suite the page explains. (c) `apps/mobile/eas.json` has no `node` key, so the Node version used by EAS cloud builds is the EAS default, not `.nvmrc`; the page does not say so, and says "Node 22 is therefore a floor". I could not establish what the EAS default is today (unknown). (d) The quoted trace points to `src/lib/supabase.ts:19:25`, which in the pinned file is the `console.warn` line; `createClient` is at line 26. The claim itself is true: `@supabase/realtime-js` 2.110.0 ships `engines: node >=22.0.0` and the string "Node.js detected but native WebSocket not found." is at `dist/main/lib/websocket-factory.js:51`.
- Evidence: `grep -n "setup-node" .github/workflows/*.yml` lists eight uses, all with `node-version-file: .nvmrc`; `grep -n "node " .github/workflows/change-control.yml` shows line 119; `.nvmrc` is `22` and `package.json:6-8` is `"engines": { "node": "22.x" }`.
- How to reproduce or confirm: Read the files named; for (c), run an EAS build log check or read the EAS Build documentation for the default Node version.
- Impact: Low. It could mislead someone reasoning about why a gate behaves differently on the runner than locally, or about native build tooling.
- Confidence: confirmed for (a), (b), (d); suspected for (c)
- Fixed since the pinned commit: no (file identical)
- Suggested fix: Say "every `setup-node` step", list the remaining jobs or point at `grep`, note that change-control uses the runner's Node, and say how EAS cloud builds choose theirs (or pin `node` in `eas.json`).
- Live step implied: none for the doc; pinning EAS Node would be a build-configuration change for the owner.
