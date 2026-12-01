# WAD-02 findings: console admin panels (comped customers, promo codes, delivery-zone modal)

Package files (pinned commit `fe53628`): `src/components/admin/CompMembersPanel.tsx`, `CouponsPanel.test.tsx`, `CouponsPanel.tsx`, `DeliveryZoneModal.tsx`.

Current tree (`50a2241`, `auditcur3`): all four files are byte-identical to the pinned tree (`diff -q` printed no difference for each), and so are `src/lib/compMembersApi.ts` and `src/lib/couponsApi.ts`. So every finding below is "Fixed since the pinned commit: no" unless a line says otherwise.

Local database: the Postgres cluster on `/var/run/postgresql` was down for the whole session (`psql -l`: "No such file or directory"; `pg_lsclusters`: `16 main 5432 down`). Nothing in this package was executed against SQL. Every server-side claim below is read from the migration files; where a claim would need execution it says so. One component behaviour was executed (finding 004).

## Summary

| ID  | Severity | Title                                                                                       | Effective today |
| --- | -------- | ------------------------------------------------------------------------------------------- | --------------- |
| 001 | medium   | Comped Customers shows "No comped customers." beside a failed load                          | yes             |
| 002 | medium   | Delivery-zone Save and Clear change the live zone at once, with no confirmation             | yes             |
| 003 | low      | Clear wipes the drawing before the server call and does not restore it on failure           | yes             |
| 004 | medium   | Mapbox provider cannot re-save an existing zone, and silently drops it beside a new one     | unknown         |
| 005 | medium   | The delivery-zone modal has no test of any kind                                             | yes             |
| 006 | low      | Google branch marker passes the branch name to `InfoWindow` as HTML                         | yes             |
| 007 | low      | Promo "Bounds" editor skips validation and allows a cap on a fixed code                     | yes             |
| 008 | low      | Start and bound-clearing re-expose an unbounded code with none of the creation-time warning | yes             |
| 009 | low      | `CouponsPanel.test.tsx` has one test that cannot fail and leaves destructive paths unrun    | yes             |
| 010 | low      | Text and comments that disagree with the code                                               | yes             |
| 011 | low      | English strings in the Arabic console, and a table with no header row                       | yes             |
| 012 | low      | Comped Customers: contradictory "Saved" plus error, and unordered search responses          | yes             |
| 013 | info     | Promo bounds write a stale full snapshot; expiry fields are in the browser's zone           | yes             |
| 014 | info     | Mapbox view-only mode still lets the viewer drag the saved zone locally                     | unknown         |

No critical or high finding.

### F-WAD-02-001 Comped Customers shows "No comped customers." and "No comp changes recorded." beside a failed load

- Severity: medium
- Aspect: correctness, failure visibility, authorization (console)
- Where: `src/components/admin/CompMembersPanel.tsx:74-85` (`refresh`), `:211-215` (empty line), `:408-414` (empty audit row); gate at `src/components/AdminDashboard.tsx:329-334`; nav at `src/components/admin/view/adminNav.ts:58,141` and `adminNav.test.ts:81`
- Effective: yes
- What is wrong: when `compMembers.list()` or `listAudit()` rejects, `refresh` sets `error` but leaves `members` and `audit` as `[]`, and clears `loading`. The render then prints the definitive statement "No comped customers." and the table row "No comp changes recorded." next to the error notice. This is the same false all-clear that `CouponsPanel.tsx:144-152` records as defect and fixed with a separate `loadOk` flag (#358). `CompMembersPanel` has no such flag. It is reachable by design: the Comped Customers tab is deliberately ungated ("Ungated: the RPCs it calls refuse a non-admin themselves", `AdminDashboard.tsx:329-333`) and the Finance group shows it to an accountant (`adminNav.test.ts:81`: `tabsOf('finance', NONE_VISIBLE)` equals `['reports', 'comps']`). Every one of the three read RPCs starts with `if not public.is_admin() then raise exception ... errcode '42501'` (`supabase/migrations/20260827100000_comp_members_by_phone.sql:439,473`), and `is_admin()` is role AND AAL2 (`20260810142000_staff_mfa_aal2.sql:38-50`). So an accountant, or an admin who has not completed TOTP, always lands in this state.
- Evidence: `CompMembersPanel.tsx:211` `{!loading && members.length === 0 ? (`, `:213` `{isRTL ? 'لا يوجد عملاء ضيافة.' : 'No comped customers.'}`; `:80-81` `} catch (e) { setError(e instanceof Error ? e.message : String(e));` with no flag recording that the load failed. Contrast `CouponsPanel.tsx:272` `{loadOk ? (`. The existing test file for this panel (`CompMembersPanel.test.tsx`, WAD-01) has no case where `list` rejects (read in full: cases are listing, reason gate, confirmation text, cancel, already-comped, remove, server refusal on write, phone add, short phone, pending row, empty search, 2-char search, audit time zone).
- How to reproduce or confirm: render `<CompMembersPanel lang="en" />` with `compMembers.list` mocked to reject `new Error('Only admins may read comped membership')`; the output contains both that message and "No comped customers.". Not executed here (running vitest writes a cache under `node_modules`, outside `results/`).
- Impact: an accountant or an AAL1 admin opens the one screen whose job is to show who eats free without limit, and is told, under an error banner, that nobody does. The panel itself says a wrongly added member is "unlimited free food" (`:202`). The error text is visible, so this is a reassurance defect rather than a hidden one.
- Confidence: confirmed (code read; behaviour follows directly from the render conditions)
- Suggested fix: track a successful load as `CouponsPanel` does and render the empty lines only when it succeeded; consider hiding the tab, or showing a read-only explanation, for roles whose RPCs refuse.
- Live step implied: none (console deploy only)
- Fixed since the pinned commit: no. Current `src/components/admin/CompMembersPanel.tsx:211-215` and `:408-414` are identical.

### F-WAD-02-002 Delivery-zone Save and Clear change the live zone at once, with no confirmation and no sanity bound

- Severity: medium
- Aspect: destructive actions, correctness, failure
- Where: `src/components/admin/DeliveryZoneModal.tsx:258-271` (`handleSave`), `:273-286` (`handleClear`), `:312-323` (buttons); server `supabase/migrations/20260710120000_delivery_zones.sql:103-181` (`set_branch_delivery_zone`, `clear_branch_delivery_zone`), consumer `supabase/migrations/20260924120000_place_order_variant_availability.sql:256` and `:750`
- Effective: yes
- What is wrong: "Clear delivery area" is a `danger` button that calls `onClear` directly. `clear_branch_delivery_zone` sets `is_active = false` on the branch's active zone, and the current `place_order` then refuses every delivery order for that branch with `Delivery area is not configured for this branch.` Nothing asks the operator to confirm, nothing states that delivery stops for that branch at that moment, and the modal closes on success (`:279-280`). Every other console action of this weight in this package (comped member change, promo delete) asks first; this one does not. "Save delivery area" is the same shape: it deactivates the old zone and inserts the new one immediately. The server's only checks are a valid, non-empty geometry of at least 4 points (`:136-139`): there is no area limit and no check that the zone contains the branch, so a polygon covering the whole country or one that misses the branch is accepted and goes live. There is no UI to restore the previous zone (rows are kept as inactive history, but nothing in the console lists them).
- Evidence: `DeliveryZoneModal.tsx:312-317` `<Button label={isRTL ? 'مسح منطقة التوصيل' : 'Clear delivery area'} onClick={() => { void handleClear(); }} ... variant="danger"`; `:279` `await onClear(branch.id);`; SQL `:176` `set is_active = false, updated_by = auth.uid(), updated_at = now()`; `place_order` `:256` `raise exception 'Delivery area is not configured for this branch.' using errcode = 'P0001';`. `grep -n "confirm" src/components/admin/DeliveryZoneModal.tsx` finds nothing (known-positive check: the same pattern finds `window.confirm` at `CompMembersPanel.tsx:133`).
- How to reproduce or confirm: static. Open a branch with an active zone, press Clear: no dialog; the next delivery `place_order` for that branch raises the P0001 above. The server RPCs are admin-gated (`is_admin()`, `:117`, `:170`), so the accountant view-only path is enforced on the server, not only by hiding the buttons.
- Impact: one slip by an administrator stops delivery sales at a branch, with customers seeing an English checkout error, until somebody redraws a zone. The same slip on Save can open delivery to addresses the branch cannot serve.
- Confidence: confirmed for the missing confirmation and the server behaviour (migration text read; `place_order` last defined in `20260924120000`, verified by listing every migration containing the message). Whether the customer apps hide delivery when no zone exists before checkout is unknown (not read in this package).
- Suggested fix: a confirmation that names the branch and says delivery orders stop (Clear) or that the live area is replaced (Save); consider a server-side plausibility bound and keeping the branch point inside the zone.
- Live step implied: none for the confirmation; an area bound would be a migration.
- Fixed since the pinned commit: no. Current `DeliveryZoneModal.tsx:312-323` and `:273-286` are identical.

### F-WAD-02-003 Clear wipes the drawing before the server call and does not restore it on failure

- Severity: low
- Aspect: failure, correctness
- Where: `src/components/admin/DeliveryZoneModal.tsx:213-221` (`clearDrawing`), `:273-286` (`handleClear`)
- Effective: yes
- What is wrong: `handleClear` calls `clearDrawing()` first (Google: removes every polygon from the map and empties `gPolysRef`; Mapbox: `draw.deleteAll()`), and only then calls `onClear`. If the server refuses or the network fails, the catch sets the error but the map now shows no zone while the branch still has its saved zone. A following Save reports "Draw a delivery area first." The operator's picture of the branch is wrong until the modal is reopened.
- Evidence: `:275` `clearDrawing();` then `:276` `if (!existingZone) return;` then `:279` `await onClear(branch.id);` and `:282` `setError(e instanceof Error ? e.message : String(e));`.
- How to reproduce or confirm: static; mock `onClear` to reject and observe that nothing re-adds the removed shapes.
- Impact: confusing state after a failed clear; no data loss, the saved zone is untouched.
- Confidence: confirmed
- Suggested fix: clear the local drawing only after the server call succeeds.
- Live step implied: none
- Fixed since the pinned commit: no (identical in `auditcur3`).

### F-WAD-02-004 Mapbox provider cannot re-save an existing zone, and silently drops it beside a newly drawn one

- Severity: medium
- Aspect: correctness, data
- Where: `src/components/admin/DeliveryZoneModal.tsx:156-158` (preload with `draw.add`), `:247-255` (`collectGeometry`); server normalization `supabase/migrations/20260710120000_delivery_zones.sql:130` and `:151`
- Effective: unknown (only on the Mapbox provider; `.env.example:33` sets `VITE_MAP_PROVIDER="google"` and `docs/MAPS.md` says the provider is Google, but Production's Vercel variable is dashboard state that was not read)
- What is wrong: the server stores every zone as a MultiPolygon, even when one polygon was drawn (`v_geom := ST_Multi(...)` at `:130`, `ST_AsGeoJSON(v_geom)::jsonb` at `:151`). The Mapbox path preloads that MultiPolygon with `draw.add(...)`, and `collectGeometry` then keeps only features whose geometry type is `'Polygon'`. The Draw library reports a multi feature back as type `MultiPolygon`, so the preloaded zone matches nothing. Two consequences: editing the saved zone and pressing Save returns `null`, so the operator is told "Draw a delivery area first." and cannot save the edit; and if the operator also draws a new polygon, the saved MultiPolygon is dropped from the payload and the zone shrinks to the new shape without a warning.
- Evidence: `DeliveryZoneModal.tsx:249` `const polys = draw.getAll().features.filter(f => f.geometry?.type === 'Polygon');` and `:250` `if (polys.length === 0) return null;`. Executed check (copy of `@mapbox/mapbox-gl-draw` 1.5.1 `src` in the scratch area, `MultiFeature` constructed with a one-ring MultiPolygon, then `toGeoJSON()`): output `geometry.type = MultiPolygon` and `features passing collectGeometry Polygon filter = 0`. The library source agrees: `feature_types/feature.js:33-42` returns `type: this.type`, and `api.js:18` maps `MultiPolygon` to `MultiFeature`.
- How to reproduce or confirm: set `VITE_MAP_PROVIDER=mapbox` with a public token, open the zone of a branch that already has one, drag a vertex, press Save. This path was not run in a browser; only the library behaviour was run.
- Impact: only if the console is switched to the Mapbox provider (the documented fallback): zone editing is broken, and a zone can lose a part without notice. Under Google the preload uses `geometryToPolygons`, which was not read in this package (`src/lib/googleMaps.ts` belongs to another package).
- Confidence: confirmed for the filter and library behaviour; the end-to-end editor behaviour is likely, not run
- Suggested fix: accept `MultiPolygon` features in `collectGeometry` (flatten their coordinates) or split a MultiPolygon into Polygon features when preloading.
- Live step implied: none (console deploy)
- Fixed since the pinned commit: no. Current `DeliveryZoneModal.tsx:249-255` is identical.

### F-WAD-02-005 The delivery-zone modal has no test of any kind

- Severity: medium
- Aspect: tests, access and money path (delivery eligibility)
- Where: `src/components/admin/DeliveryZoneModal.tsx` (whole file); no `DeliveryZoneModal.test.*` exists
- Effective: yes
- What is wrong: the modal decides which addresses a branch will deliver to, branches on two map providers, extracts geometry for the server, and issues an immediate destructive RPC. `grep -rln "DeliveryZoneModal" src --include=*.test.*` returns only `src/lib/vercelConfig.test.ts` and `src/lib/staleAssetRecovery.test.ts`, which mention the lazy-chunk file name `DeliveryZoneModal-OLDHASH0.css`, not the component. The `BranchPoliciesPanel` test (WAD-01) was not read here. Findings 002, 003 and 004 would each be caught by an ordinary component test.
- Evidence: the search above (known positive: the same command finds `CouponsPanel` in `CouponsPanel.test.tsx` when pointed at that name).
- How to reproduce or confirm: run the search.
- Impact: regressions in zone saving, view-only handling and geometry extraction reach production unseen.
- Confidence: confirmed
- Suggested fix: tests for `collectGeometry` on both providers (including a MultiPolygon preload), the view-only footer, the failed-clear path, and the confirmation once it exists.
- Live step implied: none
- Fixed since the pinned commit: no. `auditcur3` has the same two test mentions and no component test.

### F-WAD-02-006 Google branch marker passes the branch name to `InfoWindow` as HTML

- Severity: low
- Aspect: injection (console, map popups)
- Where: `src/components/admin/DeliveryZoneModal.tsx:80-82`
- Effective: yes (Google provider, which is the documented one)
- What is wrong: `new g.InfoWindow({ content: isRTL ? branch.nameAr : branch.nameEn })` hands a plain string to Google's `InfoWindow`, which treats a string `content` as HTML. The Mapbox branch of the same file uses `new mapboxgl.Popup().setText(...)` (`:152`), which is safe. A branch name containing markup would execute in an administrator's console session. Only an administrator can write `branches.name_en`/`name_ar` (policy `branches_admin_write`, created for `branches` among seven tables in a loop at `supabase/migrations/20260707120200_catalog.sql:112-126`, `is_admin()` in using and with check), so this is one administrator acting on another, not a privilege gain.
- Evidence: `:81` `const info = new g.InfoWindow({ content: isRTL ? branch.nameAr : branch.nameEn });`. Branch names can also arrive through the branch data import panel (not read here); if that path accepts file content it widens the writer set. Unknown.
- How to reproduce or confirm: set a branch name to `<img src=x onerror=...>` as an administrator, open that branch's zone modal on the Google provider. Not run (no browser, no Google key).
- Impact: low, stored XSS between administrators; the console is behind AAL2 and an administrator can already do everything the injected script could.
- Confidence: likely (Google documents string content as HTML; not run)
- Suggested fix: pass a DOM text node or escape the string.
- Live step implied: none
- Fixed since the pinned commit: no (identical at `auditcur3` `DeliveryZoneModal.tsx:81`).

### F-WAD-02-007 Promo "Bounds" editor skips validation and allows a cap on a fixed code

- Severity: low
- Aspect: inputs, correctness
- Where: `src/components/admin/CouponsPanel.tsx:662-678` (cap input, no `disabled` for fixed), `:680-692` (save); `src/lib/couponsApi.ts` `updateBounds`; server rule `supabase/migrations/20260920120000_promo_disclosure_hardening.sql:110-113`
- Effective: yes
- What is wrong: the create form runs `validateDraft` and disables and clears the cap for a fixed code (`CouponsPanel.tsx:396`, `:318-322`), with the comment that `validate_coupon` applies `max_discount_amount` to fixed coupons too, so a stale cap "would silently turn a fixed 50 into a 10". The Bounds editor for an existing code has none of that. Its cap field is always enabled, so an operator can set a cap on a fixed code and silently lower what customers receive. It also never calls `validateDraft`, so a negative minimum, cap or limit, a non-integer usage limit (the column is integer) and an expiry earlier than the code's start reach the database as raw constraint or type errors (`new row ... violates check constraint`, `invalid input syntax for type integer`), shown under the title "Could not save". An expiry before the start is accepted by the database (no such check) and leaves a code that can never be redeemed.
- Evidence: `CouponsPanel.tsx:396` `disabled={busy || draft.type === 'fixed'}` (create form) against `:676` `disabled={busy}` (editor cap). SQL `:110-111` `if c.max_discount_amount is not null then v_discount := least(v_discount, c.max_discount_amount);` applies to both types (`:105-109` branch on type before it).
- How to reproduce or confirm: static; open Bounds on a fixed code, enter a cap below its value, save, then call `validate_coupon` for a large subtotal and read `discount_amount`.
- Impact: small. Admin-only, visible in the list afterwards ("Bounded"), but the displayed value no longer matches what a customer gets.
- Confidence: confirmed (source read; not executed against a database)
- Suggested fix: reuse `validateDraft`-style checks for the editor and disable the cap for fixed codes.
- Live step implied: none
- Fixed since the pinned commit: no (identical at `auditcur3`).

### F-WAD-02-008 Start and bound-clearing re-expose an unbounded code with none of the creation-time warning

- Severity: low
- Aspect: destructive actions, correctness (control weaker than the panel's own design)
- Where: `src/components/admin/CouponsPanel.tsx:539-544` (Stop/Start), `:683-691` (Save bounds), compared with `:440-453` (draft warning)
- Effective: yes
- What is wrong: the panel's stated design (header, `:17-24`) is that "the draft is priced before it is saved" so the operator sees every way a code is open-ended at the moment of decision. That only applies to Create. "Start" on a stopped code makes it redeemable by anyone who knows it, in one click, with no confirmation and no risk summary. "Save bounds" can blank the expiry, usage limit and cap of a bounded code, turning it into exactly the shape the screen exists to prevent, with no warning. The row badges show the exposure only after the write.
- Evidence: `:543` `onClick={() => void act(() => couponsApi.setActive(c.id, !c.is_active))}` with no confirm; `:689` `await couponsApi.updateBounds(c.id, bounds, c.ends_at);` with no risk check. `:440` is the only place `draftRisks` is rendered.
- How to reproduce or confirm: static.
- Impact: low; admin-only and the result is visible immediately. The 2026-09-10 incident this screen answers was an unbounded code nobody noticed, not a deliberate click.
- Confidence: confirmed
- Suggested fix: show `couponRisks` for the would-be state before Start and Save bounds, as Create does.
- Live step implied: none
- Fixed since the pinned commit: no.

### F-WAD-02-009 `CouponsPanel.test.tsx` has one test that cannot fail and leaves destructive paths unrun

- Severity: low
- Aspect: tests
- Where: `src/components/admin/CouponsPanel.test.tsx:221-232` (arity test), `:175-219` (delete tests), `:129-139`
- Effective: yes
- What is wrong: (a) The test titled "is asserted where the decision lives — the nav gate" asserts `expect(CouponsPanel.length).toBe(1)`. That checks only that the function takes one parameter; it passes whether or not the tab is hidden for accountants, and it does not touch `AdminDashboard.tsx:344` (`activeTab === 'coupons' && !isAccountant`). The real gate is pinned elsewhere (`adminNav.test.ts:81`), but this test is named as if it were the proof. (b) No test performs a delete: "offers Delete only when no order refers" only looks for the button; the confirm dialog and the `couponsApi.remove(c, referenced)` call (`CouponsPanel.tsx:587-597`) never run, and `confirm` is not stubbed anywhere in the file. (c) The "refuses to create a percentage above 100" test clicks a button that is `disabled` while `problems.length > 0` (`:457`), so `expect(api.create).not.toHaveBeenCalled()` would also pass if the `if (problems.length > 0) return;` guard at `CouponsPanel.tsx:211` were deleted; only one of two guards is exercised. (d) `lang="ar"` is never rendered, so `PROBLEM_TEXT`, `RISK_TEXT`, `STATE_TEXT` and the Arabic confirm text have no check. (e) The error paths of `setActive`, `create` and `updateBounds` are not tested.
- Evidence: `:230` `expect(CouponsPanel.length).toBe(1);`; `grep -nE "confirm|lang=\"ar\"" src/components/admin/CouponsPanel.test.tsx` finds one line, a comment at `:187` that says "confirmation", and no stub or call of `confirm` and no Arabic render (known positive: `grep -n "lang=\"en\"" ...` finds line 62).
- How to reproduce or confirm: delete the guard at `CouponsPanel.tsx:211` and the test at `:129` still passes (reasoned; not run, since vitest writes outside `results/`).
- Impact: low; `couponsApi.test.ts` (WLB-03) covers `remove` and `updateBounds` at the API layer.
- Confidence: confirmed for (a), (b), (d); likely for (c)
- Suggested fix: replace (a) with a render test of the dashboard gate or drop it; add a delete test with a stubbed `confirm`, one Arabic render, and one failing-write case.
- Live step implied: none
- Fixed since the pinned commit: no (identical at `auditcur3`).

### F-WAD-02-010 Text and comments that disagree with the code

- Severity: low
- Aspect: truth of comments and names
- Where: `src/components/admin/CompMembersPanel.tsx:14-16`; `src/components/admin/CouponsPanel.tsx:92,263`
- Effective: yes
- What is wrong: (a) `CompMembersPanel.tsx:14-16` says "removal is one click with no reason-free path — the fast action is the safe one". Removal needs a reason of 3 or more characters (`:125-130`) and then a native confirmation (`:133-140`); it is the same two-step gate as adding. (b) The percentage error text says "A percentage must be between 1 and 100" (`CouponsPanel.tsx:92`; label "Percent (1-100)" at `:334`) but `validateDraft` accepts any value above 0 up to 100 (`src/lib/couponsApi.ts` `value <= 0 || value > 100`), so 0.5 is accepted. (c) The error notice is titled "Could not save" (`:263`) for every error, including a failed load from `refresh` (`:175-178`).
- Evidence: the quoted lines.
- How to reproduce or confirm: static.
- Impact: negligible; an operator is told a stricter rule than the one enforced.
- Confidence: confirmed
- Suggested fix: align the wording with the rule, and give load errors their own title.
- Live step implied: none
- Fixed since the pinned commit: no.

### F-WAD-02-011 English strings in the Arabic console, and a table with no header row

- Severity: low
- Aspect: inputs (Arabic), accessibility
- Where: `src/components/admin/CompMembersPanel.tsx:166`; `:158`, `:100`; `src/components/admin/CouponsPanel.tsx:470-472`, `:218-219`
- Effective: yes
- What is wrong: (a) every reason input is labelled `aria-label={`${id} reason`}` (`CompMembersPanel.tsx:166`) in both languages, where `id` is the database id or a customer UUID, so an Arabic screen-reader user hears an English word and an opaque identifier. (b) Server errors are shown verbatim (`CompMembersPanel.tsx:81,100,158`, `CouponsPanel.tsx:176,218,231`), so refusals such as "That customer is already comped" appear in English on the Arabic screen. (c) The promo table has a `<tbody>` and no `<thead>` (`CouponsPanel.tsx:470-472`), so its seven columns (code, value, dates, usage, risks, state, actions) are unlabelled for sighted and assistive users alike. (d) The Arabic delete confirmation interpolates a Latin code next to Arabic punctuation (`:591`), which can render in a different visual order.
- Evidence: the quoted lines.
- How to reproduce or confirm: static.
- Impact: low; the console is operated by a small known group.
- Confidence: confirmed
- Suggested fix: localized labels, an error-code-to-text map for known refusals, and a header row.
- Live step implied: none
- Fixed since the pinned commit: no.

### F-WAD-02-012 Comped Customers: contradictory "Saved" plus error after a successful write, and unordered search responses

- Severity: low
- Aspect: failure, concurrency
- Where: `src/components/admin/CompMembersPanel.tsx:142-161` (`apply`), `:74-85` (`refresh`), `:89-104` (`doSearch`)
- Effective: yes
- What is wrong: (a) after `compMembers.set` succeeds, `apply` sets the success notice and then awaits `refresh()`. If that refresh fails, `refresh` sets `error`, and the screen shows "Saved" and "Action could not be completed" together, though the write did land. The list below it is the pre-write list. (b) `doSearch` has no ordering guard: a slow response for an earlier query can overwrite the results of a later one, so the Comp button may be offered next to a person the operator did not just search for. The server confirms the identity of what is written (it takes the id), so the harm is a wrong-row click, and the confirmation names the person (`:133`).
- Evidence: `:149-156` `setSaved(...)` then `await refresh();`; `:74-76` `setLoading(true); setError(null); try {`; `:98` `setResults(await compMembers.search(q, 20));`.
- How to reproduce or confirm: static.
- Impact: low.
- Confidence: confirmed for (a); likely for (b)
- Suggested fix: separate the notices by origin; discard responses that are not for the latest query.
- Live step implied: none
- Fixed since the pinned commit: no.

### F-WAD-02-013 Promo bounds write a stale full snapshot; expiry fields are in the browser's zone

- Severity: info
- Aspect: concurrency, money and time
- Where: `src/components/admin/CouponsPanel.tsx:562-579`, `:683-691`; `src/lib/couponsApi.ts` `updateBounds`, `toIso`, `toLocalInputValue`
- Effective: yes
- What is wrong: (a) "Save bounds" writes all four bound columns from the values loaded when the editor opened. If a second administrator changed the usage limit in between, the first save restores the old value. `usage_count` is not written, so redemptions are not lost. (b) The `datetime-local` fields (create form `:403-423`, editor `:620-631`) are read and shown in the browser's zone, with no label, while the list shows Riyadh calendar dates (`:507-508`). In Riyadh the two agree (the tests pin this with `TZ=Asia/Riyadh`); an operator on another zone sets an expiry in their own zone and sees a different date in the list. The code and tests state the operator is expected to be in Riyadh.
- Evidence: `:689` `await couponsApi.updateBounds(c.id, bounds, c.ends_at);`; `CouponsPanel.test.tsx:268-273` `process.env.TZ = 'Asia/Riyadh';`.
- How to reproduce or confirm: static. For (a), open Bounds in two sessions, change the usage limit in one and save, then save the other; the older value returns. For (b), set the browser zone to another zone and compare the editor value with the list date.
- Impact: none today with a handful of administrators in Riyadh.
- Confidence: confirmed
- Suggested fix: none required; optionally label the zone on the fields.
- Live step implied: none
- Fixed since the pinned commit: no.

### F-WAD-02-014 Mapbox view-only mode still lets the viewer drag the saved zone locally

- Severity: info
- Aspect: authorization (console)
- Where: `src/components/admin/DeliveryZoneModal.tsx:140-144`, `:296-298`
- Effective: unknown (Mapbox provider only, see finding 004)
- What is wrong: for an accountant (`disabled`) the Mapbox Draw toolbar is empty (`controls: disabled ? {} : {...}`) and the footer shows "View only", but the preloaded zone is still a selectable, editable Draw feature, so vertices can be dragged on screen. Nothing can be saved, because the Save button is not rendered and `set_branch_delivery_zone` requires `is_admin()` (`20260710120000_delivery_zones.sql:117`). This is cosmetic, and the server enforcement is the real control.
- Evidence: the quoted lines.
- How to reproduce or confirm: not run; needs the Mapbox provider and a public token. Open a zone as an accountant and drag a vertex.
- Impact: none.
- Confidence: likely (library mode behaviour not run)
- Suggested fix: none required.
- Live step implied: none
- Fixed since the pinned commit: no.
