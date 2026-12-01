# WLB-03 findings: console lib (audience, coupons, document language, geo, Google Maps, test files)

Package files (pinned commit `fe53628`), each read in full from line 1 to its last line: `src/lib/consoleAudience.ts` (1-92), `consoleAudience.test.ts` (1-106), `consoleLoadApi.test.ts` (1-182), `couponsApi.ts` (1-409), `couponsApi.test.ts` (1-441), `documentLang.ts` (1-41), `documentLang.test.ts` (1-72), `e2eServeDist.test.ts` (1-47), `geo.ts` (1-107), `geo.test.ts` (1-96), `googleMaps.ts` (1-137), `googleMaps.test.ts` (1-94), `imageUpload.test.ts` (1-173).

Current tree (`50a2241`, `auditcur3`): all thirteen files are byte-identical to the pinned tree (`cmp -s` for each printed "same"). The caller `src/components/admin/CouponsPanel.tsx` is also unchanged at the lines cited below (same line numbers in both trees).

Executed:

- `vitest run` on the package's eight test files plus `src/lib/mirrorParity.test.ts` in the pinned tree: 9 files, 163 tests, all passed.
- Local clone `audit_wlb_03_1` of `sma_chain_template` (dropped afterwards): read `validate_coupon`, `admin_coupon_usage_counts`, `point_in_active_delivery_zone` and `\d public.coupons`; inserted one probe coupon and called `validate_coupon`.
- A scratch esbuild probe outside the repository (`scratchpad/wlb03probe`) bundling `couponsApi.ts` (with a stub Supabase client that records calls) and `googleMaps.ts` from both trees.

## Summary

| ID  | Severity | Title                                                                                                  | Effective today |
| --- | -------- | ------------------------------------------------------------------------------------------------------ | --------------- |
| 001 | low      | The Bounds editor writes a discount cap on a FIXED code, which the create path says must never happen  | yes             |
| 002 | low      | An unparseable optional bound becomes "no bound" with no draft problem, and the risk preview disagrees | yes             |
| 003 | low      | `documentLang.ts` says "Three callers" and names, and has, two                                         | yes             |
| 004 | info     | `polygonsToGeometry` promotes a hole to the outer boundary when the outer ring is degenerate           | yes             |

No critical or high finding.

### F-WLB-03-001 The Bounds editor writes a discount cap on a FIXED code, which the create path says must never happen

- Severity: low
- Aspect: correctness, money, truth of comments, tests
- Where: `src/lib/couponsApi.ts:375-384` (`couponsApi.updateBounds`), compare `:293-298` (`couponsApi.create`); caller `src/components/admin/CouponsPanel.tsx:662-677` (Bounds "Discount cap" input), `:689`; database `public.validate_coupon`; tests `src/lib/couponsApi.test.ts:244-317`
- Effective: yes
- Fixed since the pinned commit: no (current `src/lib/couponsApi.ts:378` and `src/components/admin/CouponsPanel.tsx:676` unchanged)
- What is wrong: `create` refuses to store a cap on a fixed code, and its comment explains why: "`validate_coupon` applies `max_discount_amount` to both types, so a fixed 50 carrying a leftover cap of 10 would silently become a 10 … this is the half that cannot be bypassed by a caller". `updateBounds` writes `max_discount_amount` for every code regardless of type, and the Bounds editor shows the "Discount cap" field enabled for fixed codes (`disabled={busy}`), unlike the create form (`disabled={busy || draft.type === 'fixed'}` at `:396`). So the invariant the module states is bypassed by the module itself. A fixed code given a cap then discounts the cap, not its value, and `couponRisks` (`:258-266`) still reports nothing for it because it only looks at caps on percentage codes.
- Evidence: `couponsApi.ts:298` `max_discount_amount: draft.type === 'fixed' ? null : optionalNumber(draft.maxDiscountAmount),`; `:378` `max_discount_amount: optionalNumber(bounds.maxDiscountAmount),`; `CouponsPanel.tsx:676` `disabled={busy}` on the input with `id={\`cb-cap-${c.id}\`}` (`:667`). Probe (both trees identical): `couponsApi.updateBounds('c1', { minOrderAmount: '', maxDiscountAmount: '10', usageLimit: '5', endsAt: '' }, null)`sent`{"min_order_amount":0,"max_discount_amount":10,"usage_limit":5,"ends_at":null}`; `updateBounds`does not know the type and has no way to drop it. Local chain:`insert into public.coupons(code,type,value,max_discount_amount) values ('PROBEFIX','fixed',50,10); select valid, discount_amount, message from public.validate_coupon('probefix', 200);`returned`t|10.00|OK`. The tests pin the create half only (`couponsApi.test.ts:244-265`); the `updateBounds` cases (`:267-317`) never pass a type.
- How to reproduce or confirm: on a local chain clone, create a fixed coupon of 50 through the panel against a local Supabase, open Bounds, enter 10 in "Discount cap", save, then call `validate_coupon` with a subtotal above 50: the discount is 10.
- Impact: an administrator who types a cap on a fixed code (for example believing it limits total spend) silently cuts every customer's discount from the advertised value to the cap. Customers are under-discounted against what the code promises; the business does not lose money. Needs an admin at AAL2 to do it, and the row then shows nothing unusual.
- Confidence: confirmed (executed on both trees and on the local chain)
- Suggested fix: pass the coupon's type to `updateBounds` and write `null` for a fixed code, and disable or hide the cap field in the Bounds editor for fixed codes; add the matching test. A CHECK (`type = 'percentage' or max_discount_amount is null`) would make it a database rule.
- Live step implied: a client fix ships with the next console deploy (merge). A CHECK would be a migration apply, an owner action under CLAUDE.md §5, and would first need a read of how many live fixed codes carry a cap.

### F-WLB-03-002 An unparseable optional bound becomes "no bound" with no draft problem, and the risk preview disagrees

- Severity: low
- Aspect: inputs, correctness, money, duplicate rule, tests
- Where: `src/lib/couponsApi.ts:155-160` (`optionalNumber`), `:185-219` (`validateDraft`), `:292-299` (`create`), `:375-384` (`updateBounds`); caller `src/components/admin/CouponsPanel.tsx:196-208` (`draftRisks`); tests `src/lib/couponsApi.test.ts:85-141`
- Effective: yes (in the API; not reachable through today's panel inputs, see Impact)
- Fixed since the pinned commit: no (current `src/lib/couponsApi.ts:155-160` and `src/components/admin/CouponsPanel.tsx:203` unchanged)
- What is wrong: `optionalNumber` returns `null` for any text that is not a finite number, and `null` means "no bound" (unlimited uses, no cap) or, for the minimum, `?? 0` means "no minimum". `validateDraft` has no problem code for a non-numeric optional field, and `updateBounds` validates nothing. So a malformed bound fails open, in the direction the module's own risk list warns about. The panel's preview of risks computes the same fields a second way, `Number(draft.usageLimit)` (`CouponsPanel.tsx:203`), which gives `NaN` (not `null`) and so shows no "no usage limit" risk for exactly the input that `create` stores as unlimited: two implementations of "is this unbounded", which the panel's own comment at `:189-194` says must not exist.
- Evidence: `couponsApi.ts:158-159` `const n = Number(t); return Number.isFinite(n) ? n : null;`. Probe (both trees identical): `validateDraft({ code: 'TEST10', type: 'fixed', value: '50', minOrderAmount: 'abc', maxDiscountAmount: '', startsAt: '', endsAt: '', usageLimit: 'abc' })` returned `[]`, and `create` on it inserted `"min_order_amount":0,"max_discount_amount":null,"usage_limit":null`. No case in `couponsApi.test.ts:85-141` passes a non-numeric optional field.
- How to reproduce or confirm: the probe above, or a vitest case calling `validateDraft` with `usageLimit: 'abc'` and asserting a problem is returned.
- Impact: today every one of these fields in `CouponsPanel.tsx` is `<input type="number">`, whose value a browser sanitizes to `''` when the text is not a valid number, so the panel never passes `'abc'`; a mistyped limit there arrives as blank, which is also "no bound", without a message. The risk badges on the saved row do then show "no usage limit", which is the workaround. A future caller or a text input would fail open silently.
- Confidence: confirmed for the API behaviour (executed); the browser sanitization point is from the HTML specification's number-input value sanitization, not executed here
- Suggested fix: make a non-blank, non-numeric optional field a `DraftProblem`, validate bounds in `updateBounds` the same way, and build the panel's preview from the same parser.
- Live step implied: none beyond the console deploy that a merge performs.

### F-WLB-03-003 `documentLang.ts` says "Three callers" and names, and has, two

- Severity: low
- Aspect: truth of comments
- Where: `src/lib/documentLang.ts:15-17`
- Effective: yes (comment only)
- Fixed since the pinned commit: no (current `src/lib/documentLang.ts:15`)
- What is wrong: the header reads "Three callers, one per language source: `useOpsLang` (sign-in, access notices, branch and call-centre consoles) and `AdminDashboard` (`adminLang`). Only one of those surfaces is mounted at a time." It names two callers, and there are two.
- Evidence: search `applyDocumentLang|documentElement.lang` over `src` and `apps/mobile/src` (non-test): `src/components/ops/useOpsLang.ts:68 applyDocumentLang(lang);`, `src/components/AdminDashboard.tsx:104 applyDocumentLang(adminLang);`, the definition at `documentLang.ts:32`, plus `src/legal/main.ts:162`, which sets `document.documentElement.lang` directly and is a separate page, and the mobile app's own copy. The search was validated on the known positive `useOpsLang.ts:68`. Current tree: same two callers (`useOpsLang.ts:77`, `AdminDashboard.tsx:105`) and the same sentence at `documentLang.ts:15`.
- How to reproduce or confirm: run the search above in either tree.
- Impact: a maintainer looks for a third caller that does not exist, or assumes a surface is covered that is not.
- Confidence: confirmed
- Suggested fix: say "Two callers".
- Live step implied: none.

### F-WLB-03-004 `polygonsToGeometry` promotes a hole to the outer boundary when the outer ring is degenerate

- Severity: info
- Aspect: correctness, inputs, tests
- Where: `src/lib/googleMaps.ts:47-56` (`polygonsToGeometry`, the `rings.filter(r => r.length >= 3)` at `:51`); caller `src/components/admin/DeliveryZoneModal.tsx:239-245`
- Effective: yes, but not known to be reachable
- Fixed since the pinned commit: no (current `src/lib/googleMaps.ts:51`)
- What is wrong: rings with fewer than three points are dropped per ring, so when a polygon's outer ring (ring 0) is degenerate but an inner ring is not, the inner ring becomes ring 0 and is saved as the zone's outer boundary. The zone then covers the hole instead of the area around it.
- Evidence: probe (both trees identical): `polygonsToGeometry([[[[0,0],[1,1]], [[0.2,0.2],[0.8,0.2],[0.8,0.8]]]])` returned `{"type":"Polygon","coordinates":[[[0.2,0.2],[0.8,0.2],[0.8,0.8],[0.2,0.2]]]}`. `googleMaps.test.ts:36-44` covers a wholly degenerate input and a valid outer ring with a hole, not this combination.
- How to reproduce or confirm: the probe call above.
- Impact: holes reach the Google editor only from a preloaded saved zone (`DeliveryZoneModal.tsx:85-99`), and the editor would have to reduce that zone's outer path below three vertices. Not shown to be possible with the default Google Maps polygon editing; recorded so the converter's rule is known.
- Confidence: confirmed for the function; reachability suspected-unlikely, settled by trying to delete outer vertices in the Google editor
- Suggested fix: drop the whole polygon when ring 0 is degenerate, rather than filtering rings individually.
- Live step implied: none.

## Checked and clean (no finding)

- `consoleAudience.ts`: every arm checked against `roles.ts` and its one caller `App.tsx:150-196`. `non-staff` renders `NonStaffNotice`; the header's "redirected the browser to `/app`" is stated as past behaviour. Server RLS stays the boundary.
- `couponsApi.ts` header claims checked on the local chain: the CHECK list at `:22-24` matches `\d public.coupons` exactly; `validate_coupon` clamps to the subtotal (`least(v_discount, coalesce(p_subtotal, 0))`) and applies the cap to both types; `couponState` (`:231-240`) follows the server's rejection order and boundaries (`now() < starts_at`, `now() > ends_at`, `usage_count >= usage_limit`); `admin_coupon_usage_counts` returns a jsonb object keyed by `upper(btrim(code))`, so `Object.keys` at `:349` is the right reading; the effective schema shows `place_order` calling `validate_coupon` and incrementing `usage_count`.
- `geo.ts` is code-identical to `apps/mobile/src/lib/geo.ts` (the diff is comment lines only). The server check is `ST_Covers` over every active zone of the branch; client ray casting can differ only for a point exactly on an edge, which is a UX-only difference.
- `googleMaps.ts` loader: the URL is built with `URLSearchParams` from `mapConfig.googleKey`; a script error clears the cached promise so a retry is possible. The `language` parameter is fixed at first load, so a later language toggle does not relocalize the map controls. That is a minor UX observation, not a finding.
- Test files: every assertion relied on was checked for a way to fail. The source-level regexes in `documentLang.test.ts:66` and `imageUpload.test.ts:163-171` match real code at `AdminDashboard.tsx:104` and `api.ts:1210-1217,1273-1280`; a comment could satisfy the `toContain` checks at `imageUpload.test.ts:170-171`, but none does today.
