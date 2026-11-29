# WLB-02 findings: console lib (banners, branch config, branch deletion, branch import, campaigns, comped customers, audit and bundle gate tests)

Package files (pinned commit `fe53628`): `src/lib/auditGate.test.ts`, `banners.test.ts`, `banners.ts`, `branchConfigApi.ts`, `branchDeletion.test.ts`, `branchDeletion.ts`, `branchImport.test.ts`, `branchImport.ts`, `bundleForbiddenLibs.test.ts`, `campaigns.test.ts`, `campaigns.ts`, `compMembersApi.ts`. Every file was read in full, line 1 to the last.

Current tree (`50a2241`, `auditcur3`): all twelve files are byte-identical to the pinned tree (`cmp -s` for each printed nothing). So every finding below is "Fixed since the pinned commit: no" and the line numbers are the same in both trees.

How it was checked:

- Server side on a local clone of the migration chain (`createdb -T sma_chain_template audit_wlb_02_1`, dropped afterwards): foreign keys to `branches` from `pg_constraint`, RLS policies from `pg_policy`, the storage bucket row, and the bodies, signatures, `SECURITY DEFINER` flag and `anon`/`authenticated` EXECUTE of every RPC these wrappers call. Nothing was run against Production.
- Client side in a scratch copy of `src/` and `scripts/` outside the repository (vitest 4.1.12, cache directed to the scratchpad): the six test files here ran, 117 passed and 15 skipped (the skips and two failures are the bundle test without a mobile tree, see F-WLB-02-005). Behaviour probes for the importer ran in the same scratch copy. Nothing under the pinned worktree was edited.

Observed, not caused by this package: `git status --porcelain` in the pinned worktree already lists modified files under `.agents/skills/expo-native-ui/` before any action here. Nothing in this package touched them.

## Summary

| ID  | Severity | Title                                                                                                                    | Effective today |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------ | --------------- |
| 001 | low      | Branch-deletion module says two tables cascade; fourteen do, including three audit tables                                | yes             |
| 002 | low      | The importer guesses where its own rule says refuse: short rows, blank cells, duplicate day columns, extra CSV cells     | yes             |
| 003 | low      | `campaigns.ts` says the client cannot dictate the discount; the RPC computes it from a client-supplied subtotal          | no              |
| 004 | low      | Comments and messages that disagree with the code: reason validation, the "Close Branch" control, banner edge            | yes             |
| 005 | info     | Bundle-signature test: `installed()` is satisfied by the web tree and the "hoisted mobile copy" comment can be untrue    | yes             |

No critical or high finding. No secret or personal data found in these files.

### F-WLB-02-001 Branch-deletion module says two tables cascade; fourteen do, including three audit tables

- Severity: low
- Aspect: truth of comments, data, destructive actions
- Where: `src/lib/branchDeletion.ts:4-6` (header), `:29-30` (doc comment of `branchHasBlockingDependencies`); the same claim in `src/lib/api.ts:1071` (`deleteBranch` doc, WAD territory)
- Effective: yes (the comment describes the delete path that runs, and that path cascades as measured below)
- What is wrong: the header says the FK graph "CASCADES a branch's delivery zone (`branch_delivery_zones`) and its product-availability rows (`branch_product_availability`)", and the predicate's doc says "cascade-only tables (delivery zones, product availability) are intentionally NOT counted here — they are allowed to be removed with a branch". On the chain there are seventeen foreign keys to `branches`: fourteen cascade, `admin_push_outbox` sets null, and only `orders` (restrict) and `checkout_sessions` (no action) block. Among the cascades are the append-only `branch_delivery_events` and `branch_availability_events` and the credential-reveal audit `branch_reference_reveals`; one level further, `campaign_redemptions` cascades from `campaigns`. The part of the comment the code relies on is correct: orders and checkout sessions are the only blocking references, so mapping every `23503` from this delete to the blocked message is sound.
- Evidence: `branchDeletion.ts:4-6` `Deleting a branch is destructive: the FK graph CASCADES a branch's delivery` / `zone (`branch_delivery_zones`) and its product-availability rows` / `(`branch_product_availability`), but it is HARD-BLOCKED for any branch that`. Query on the local clone: `select conrelid::regclass, a.attname, confdeltype from pg_constraint c join pg_attribute a on ... where contype='f' and confrelid='public.branches'::regclass` returned `checkout_sessions|a`, `orders|r`, `admin_push_outbox|n`, and `c` for `branch_product_availability`, `branch_delivery_zones`, `campaigns`, `staff_branch_assignments`, `branch_availability_events`, `branch_delivery_areas`, `branch_working_hours`, `branch_delivery_events`, `branch_modifier_availability`, `loyalty_multipliers`, `branch_delivery_requests`, `branch_reference_entries`, `branch_reference_reveals`, `branch_variant_availability`. The same query on the children returned `campaigns|campaign_redemptions|c`, `branch_reference_entries|branch_reference_reveals|c`, `branch_delivery_areas|branch_delivery_events|n`.
- How to reproduce or confirm: run the query above on a clone of `sma_chain_template`.
- Impact: a developer or reviewer relying on this module believes a branch delete loses two kinds of row; it loses fourteen, including audit history. The user-facing prompt with the same error is F-WAD-01-005 (medium), which this finding does not repeat; this one is the source-of-truth comment that the prompt and `api.ts` were written from.
- Confidence: confirmed (catalog query executed on the local chain)
- Suggested fix: direction only: list the real cascade set in the comment, or better, state the rule ("everything except orders and checkout sessions cascades") so it cannot go stale again; fix with F-WAD-01-005.
- Live step implied: none for the comment
- Fixed since the pinned commit: no. Current path `src/lib/branchDeletion.ts:4-6,29-30`, identical; `src/lib/api.ts:1124` in the current tree carries the same sentence.

### F-WLB-02-002 The importer guesses where its own rule says refuse: short rows, blank cells, duplicate day columns, extra CSV cells

- Severity: low
- Aspect: inputs, correctness, truth of comments, tests
- Where: `src/lib/branchImport.ts:23-25` (the stated rule); `:156-160` (`parseDayCell`, blank is closed); `:267` (`cells[...] ?? ''` for a missing cell); `:226-230` (first weekday column wins); `:143-146` with `src/components/admin/view/branches/workingHours.ts:41` (equal times); `:77-81` (`splitRows`, no CSV quoting) and `:367` (cells beyond the header ignored); test pin at `src/lib/branchImport.test.ts:105-112`
- Effective: yes
- What is wrong: the module's design rule is "refuse rather than guess. An import that silently picks a branch, or silently skips a malformed row, is worse than one that fails — a wrong trading hour is invisible until a customer is turned away." Branch resolution follows it. The rest does not, in four ways. (a) A row with fewer cells than the header, or an empty cell, becomes "closed" for that day with no error, so a paste where a spreadsheet dropped trailing empty cells, or a row with only Sunday filled in, closes the other days. (b) A header with the same day twice (`sun` and `sunday`) silently uses the first column and ignores the second. (c) `11:00-11:00` is accepted; the editor treats equal times as crossing midnight (`closesAt <= opensAt`), so a typo becomes "open 24 hours". (d) In comma mode there is no quoting, and cells beyond the header are dropped, so `Sulaimaniyah, North` is stored as `Sulaimaniyah`.
- Evidence: `branchImport.ts:158-159` `if (cell === '' || CLOSED_TOKENS.has(cell.toLocaleLowerCase())) {` / `return { isClosed: true, opensAt: null, closesAt: null, message: null };`; `:267` `const cell = cells[columnFor.get(key) as number] ?? '';`; `:229` `if (key && !columnFor.has(key)) columnFor.set(key, index);`; `:79-80` `const delimiter = text.includes('\t') ? '\t' : ',';` / `return lines.map((line) => line.split(delimiter).map((c) => c.trim()));`. Probe run in the scratch copy, output verbatim: `SHORT {"errors":[],"closed":6,"n":1}` for a full header and the row `Olaya<TAB>11:00-23:00`; `DUPCOL {"errors":[],"sun":{"dayOfWeek":0,"isClosed":true,...}}` for a header with `sun` and `sunday` and `11:00-23:00` under `sunday`; `EQUAL {"isClosed":false,"opensAt":"11:00","closesAt":"11:00","message":null}`; `CSV {"rows":[{...,"nameEn":"Sulaimaniyah",...}],"errors":[]}` for `Olaya,السليمانية,Sulaimaniyah, North`. A quoted CSV row is refused (`no branch matches ""Olaya""`), which is the safe outcome.
- How to reproduce or confirm: call `parseHours` and `parseAreas` with the inputs above, local only.
- Impact: small, because working hours are advisory only (the hours table comment says no order path reads it; see F-WAD-01-010), so the harm is wrong hours or a truncated area name shown to call-centre staff and on the branch screens, not a refused order. The preview shows "N day(s) closed", which can catch case (a) if the operator reads it. The test at `branchImport.test.ts:105-112` pins blank-is-closed, and no test covers cases (a) short row, (b), (c) or (d).
- Confidence: confirmed (executed probes)
- Suggested fix: direction only: refuse a row whose cell count is short of the header, require an explicit closed marker rather than an empty cell, refuse duplicate day columns and equal times, and refuse a comma-mode row with more cells than the header.
- Live step implied: none (client change, ships with the console deploy)
- Fixed since the pinned commit: no. Current path `src/lib/branchImport.ts`, identical.

### F-WLB-02-003 `campaigns.ts` says the client cannot dictate the discount; the RPC computes it from a client-supplied subtotal

- Severity: low
- Aspect: money, truth of comments
- Where: `src/lib/campaigns.ts:5-8` (header), `:123-127` and `:136-142` (`campaignsApi.validate`); server body `compute_campaign_discount` in `supabase/migrations/20260920…_promo_disclosure_hardening.sql:148` (assignment) and `:200` (comment)
- Effective: no (nothing outside `campaigns.test.ts` imports this module, confirmed by search, and `place_order` does not call the RPC)
- What is wrong: the header says the RPC "recomputes and clamps the discount server-side against the real campaign rules and product subtotal", and the `validate` doc says it "Returns the SERVER-computed discount for a server-known subtotal; the client cannot dictate the amount". The wrapper sends `p_subtotal: input.subtotal` from the caller, and the RPC uses that number as-is for the minimum-order test and the percentage. So any signed-in caller decides the subtotal, and with it whether the minimum is met and how large a percentage discount is. The SQL comment "Minimum order, against the SERVER-computed merchandise subtotal" has the same error. `docs/DISCOUNTS_CAMPAIGNS.md:264-268` states it correctly: a direct client call "is only a PREVIEW", and the guarantee comes only when `place_order` recomputes the subtotal and calls the RPC itself.
- Evidence: `campaigns.ts:125-126` `Returns the SERVER-computed discount for a` / `server-known subtotal; the client cannot dictate the amount.`; `:139` `p_subtotal: input.subtotal,`. Body read from the local clone: `v_sub numeric(10,2) := round(greatest(0, coalesce(p_subtotal, 0)), 2);` then `-- Minimum order, against the SERVER-computed merchandise subtotal.` / `if v_sub < c.min_order_amount then` and `v_discount := round(v_sub * c.value / 100.0, 2);`. Grants on the clone: `anon` cannot execute, `authenticated` can, `SECURITY DEFINER`.
- How to reproduce or confirm: read-only, as above.
- Impact: none today, because no discount from this RPC reaches an order. The risk is the next change: the file says it is kept "ON PURPOSE" as "the finished client half of a live server contract", so someone wiring campaigns into checkout from this comment could trust a client-computed discount. The accurate statement exists only in the document.
- Confidence: confirmed (code and body read; the RPC was not called)
- Suggested fix: direction only: say in the module what the document says, that `validate` is a preview over a client-chosen subtotal and that only a `place_order` integration is binding; correct the SQL comment in the next migration that touches the function.
- Live step implied: none for the comments; the SQL comment would ride in a later migration, its own owner-approved apply
- Fixed since the pinned commit: no. Current path `src/lib/campaigns.ts:5-8,123-127`, identical.

### F-WLB-02-004 Comments and messages that disagree with the code: reason validation, the "Close Branch" control, banner edge

- Severity: low
- Aspect: truth of comments and names, tests
- Where: `src/lib/compMembersApi.ts:97-99`; `src/lib/branchDeletion.ts:73-76,78-81` with `src/components/admin/view/branches/BranchCard.tsx:281`; `src/lib/branchDeletion.test.ts:51-65`; `src/lib/banners.ts:38`
- Effective: yes
- What is wrong: (a) `compMembers.set` says the reason "is validated here too so the operator is told before a round trip"; the function passes `p_reason: reason` straight through. The check exists in `CompMembersPanel.tsx:123-125` (minimum 3 characters only, not the 500 maximum), not in this module. (b) The blocked-delete message tells the administrator to use the "Close Branch" toggle and, in Arabic, «إغلاق الفرع». The console's button reads `Close Branch Maintenance` and is English in both languages, so the Arabic text names a control that is never shown. The English test passes only because `Close Branch` is a substring; the Arabic test pins the non-existent label. The message also says "existing orders" when the block is checkout sessions alone. (c) `BANNER_MAX_EDGE` is commented "390 pt at 3x", which is 1170, beside a value of 1200; the test at `banners.test.ts:101-103` repeats the phrase.
- Evidence: `compMembersApi.ts:97-99` `it is validated here too so the operator is told before a round trip, not` / `after one.`; `:110` `p_reason: reason,`. `branchDeletion.ts:80` `'لا يمكن حذف هذا الفرع لوجود طلبات مرتبطة به. أوقِف تفعيله بدلاً من ذلك (استخدم زر «إغلاق الفرع») ...'`; `BranchCard.tsx:281` `{branch.isActive ? 'Close Branch Maintenance' : 'Open Branch Operational'}`; a search of `src/**/*.tsx` outside tests for `إغلاق الفرع` found no match, after the same search for `Close Branch` found the `BranchCard.tsx:281` line. `banners.ts:38-39` `/** Longest edge of a stored banner: a full-width home banner, 390 pt at 3x. */` / `export const BANNER_MAX_EDGE = UPLOAD_IMAGE_MAX_EDGE;` and `imageUpload.ts:17` `export const UPLOAD_IMAGE_MAX_EDGE = 1200;`.
- How to reproduce or confirm: read-only.
- Impact: small. An Arabic-language administrator told to press «إغلاق الفرع» has to guess which English button is meant. A future caller of `compMembers.set` other than the panel would get no client-side check despite the comment. The banner comment is cosmetic.
- Confidence: confirmed
- Suggested fix: direction only: move or drop the "validated here too" sentence; name the real control in both languages (or localise the button and quote it); say "orders or unfinished checkouts"; state the banner bound as 1200 px.
- Live step implied: none
- Fixed since the pinned commit: no. `src/lib/compMembersApi.ts`, `src/lib/branchDeletion.ts`, `src/lib/banners.ts` identical; current `src/components/admin/view/branches/BranchCard.tsx:281` unchanged.

### F-WLB-02-005 Bundle-signature test: `installed()` is satisfied by the web tree and the "hoisted mobile copy" comment can be untrue

- Severity: info
- Aspect: tests, truth of comments
- Where: `src/lib/bundleForbiddenLibs.test.ts:24-26`, `:29-39` (`installed`), `:62-66` and `:119-123` (`beforeAll`), `:111-112`
- Effective: yes (the test runs in CI), but it does not weaken the CI result today
- What is wrong: `installed()` resolves `<lib>/package.json` with `createRequire` anchored in `apps/mobile/node_modules`, and Node's lookup walks up to the repository root's `node_modules`. So a copy in the web tree counts as installed in the mobile tree. Two consequences, both seen when run: with no `apps/mobile/node_modules` at all, `picomatch` (present in the web tree) is reported installed, esbuild cannot resolve from the missing directory, and both `beforeAll` hooks throw, so the suite fails rather than skipping "with that reason" as `:24-26` says; with an empty `apps/mobile/node_modules`, the `picomatch` tests pass against the web tree's 4.0.5, while `:111-112` says "this is the hoisted mobile copy". In CI the mobile tree is installed first (`design-system.yml:103-104`) and its lockfile holds all five libraries (`node-forge` 1.4.3, `micromatch` 4.0.8, `braces` 3.0.3, `picomatch` 4.0.7, `fill-range` 7.1.1), so every positive control runs against the mobile copy there.
- Evidence: `:30` `const mobileRequire = createRequire(join(MOBILE_MODULES, 'noop.js'));`, `:34` `mobileRequire.resolve(`${lib}/package.json`);`. Scratch run without a mobile tree: `FAIL ... positive control` / `Error: Build failed with 1 error` (`Could not resolve "picomatch/lib/parse"`), `Tests 7 passed | 15 skipped (22)`. With an empty mobile `node_modules`: `✓ ... detects picomatch in a real minified bundle of it`, the other four libraries skipped "is not installed, so it cannot ship". Lockfile versions read with `node -e` from `apps/mobile/package-lock.json` and `package-lock.json` (web holds only `picomatch` 4.0.5).
- How to reproduce or confirm: run the suite in a copy with and without an empty `apps/mobile/node_modules`.
- Impact: none on CI. Locally, a developer without the mobile install sees a red suite with an esbuild error rather than the documented skip, and could in principle get a positive control satisfied by the wrong tree.
- Confidence: confirmed (executed both ways)
- Suggested fix: direction only: resolve with `paths: [MOBILE_MODULES]` only (or check the directory exists first) so a missing mobile tree skips as documented.
- Live step implied: none
- Fixed since the pinned commit: no. Current path `src/lib/bundleForbiddenLibs.test.ts`, identical.

## What could not be verified

- Live state: the dated claims in comments (`branchImport.ts:11-16` "across 40 branches there are zero working-hours rows and zero delivery areas"; `:90-93` duplicate branch rows; `campaigns.ts:21-22` that the campaigns schema and RPC are applied to Production) were not checked; Production is outside this package's reach. Unknown.
- The `apply` side of the importer (sequential RPC calls, partial failure) lives in `BranchDataImportPanel.tsx`, which is WAD-01's; this package checked only the parser and planner.
- The RPCs were read, not called as `authenticated` with an AAL2 claim; their gates were confirmed by body text (`if not public.is_admin() then raise ... 42501`) and the `is_admin()` body (role `admin` and `jwt_has_aal2()`).
