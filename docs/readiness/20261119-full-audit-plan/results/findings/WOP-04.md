# WOP-04 findings: call-centre board logic, refresh queue, console copy

Package files, all read in full from disk at the pinned tree; blobs recomputed
with `git hash-object` and equal to `ledger.tsv`:
`src/components/ops/callCentre.ts` (1-606),
`src/components/ops/callCentre.test.ts` (1-420, 421-836),
`src/components/ops/opsRefreshQueue.ts` (1-56),
`src/components/ops/opsRefreshQueue.test.ts` (1-90),
`src/components/ops/opsStrings.ts` (1-471),
`src/components/ops/opsStrings.test.ts` (1-35).

Method. Lenses 5.1 on every line, and 5.6. To resolve what the lines call or
feed, I also read, without recording them as coverage:
`src/components/ops/branchConsole.ts` (`formatRemaining`, `groupsForProduct`,
`requiredCount`, `productBlockedByOptions`), `CallCentreConsole.tsx` 150-215 and
295-395, `BranchDetailPanel.tsx` 240-260, `useOpsChangeFeed.ts` 50-110,
`useOpsLang.ts`, `src/lib/api.ts:783`, `src/context/AppContext.tsx:482`, and the
`products`, `product_variants` and `branch_*_availability` policies and
`is_staff()` in `results/dynamic/effective-schema.sql`.

Execution. `callCentre.ts` was bundled with the repository's own esbuild into
my scratch directory (outside the repository) and run against hand-built
inputs; the outputs are quoted below. The vitest suites were not run, because
vitest writes a cache inside the repository. No database was needed and nothing
live was touched.

Lens 5.6. These three source files hold no screen, action, URL, HTML injection
or network call: `callCentre.ts` is pure functions over data the console has
already read, `opsRefreshQueue.ts` sequences a caller-supplied refresh, and
`opsStrings.ts` is a constant table. A grep for `dangerouslySetInnerHTML`,
`href=` and `window.open` over the three files returns nothing; the same grep
over `src/components/ops/BranchReferenceCard.tsx` finds `href={href}` at line 96,
so the search term works. Authorization for the board's reads and actions belongs to
`opsApi.ts` and the RPCs, which are other packages.

Current tree. `diff` against the default-branch tip `50a2241` (`auditcur3`):
`callCentre.ts`, `callCentre.test.ts`, `opsRefreshQueue.ts`,
`opsRefreshQueue.test.ts` and `opsStrings.test.ts` are byte-identical.
`opsStrings.ts` differs only by 36 added keys (console shell, role names,
appearance), so lines after 35 (Arabic) and 260 (English) move. Every finding
below is still present today.

### F-WOP-04-001 A size-blocked product's predicted return is the LAST size's timer, though one size returning makes it orderable

- Severity: low
- Aspect: correctness; truth of comments; tests
- Where: src/components/ops/callCentre.ts:110-114 (`SizeBlockedProduct.earliestReturn` doc), src/components/ops/callCentre.ts:353-363 (`buildClosureSummaries`)
- Effective: yes
- What is wrong: `sizeBlockedProducts` holds products whose every active size is closed. Such a product becomes orderable again as soon as ANY one size reopens, because a customer can then pick that size. The code instead takes the latest of the closed sizes' timers, and returns null as soon as any one size is untimed even when another size has a timer. The comment at 358-359 states the wrong rule as the reason: "the item returns when the LAST size does". That is the rule for required option groups (every group must be satisfiable, so `laterOf` is right there at 468-469), wrongly carried over to sizes, where only one is needed.
- Evidence: callCentre.ts:358-362 reads `// Null if ANY is untimed: the item returns when the LAST size does, and` / `earliestReturn: times.some((t) => !t) ? null : times.reduce((a2, b2) => (Date.parse(a2 as string) > Date.parse(b2 as string) ? a2 : b2), times[0])`. An esbuild probe with product p1 and sizes v1 and v2 both closed at branch a: with timers 10:10 and 16:00 it printed `P1 sizeBlocked earliestReturn 2026-09-20T16:00:00Z`; with v1 at 10:10 and v2 untimed it printed `P1b null`. In both cases the item is orderable from 10:10. No test asserts this field: `grep -n "sizeBlockedProducts" callCentre.test.ts` matches lines 137, 145, 158 and 170, which check membership, and 700, 733 and 781, which are empty fixture defaults.
- How to reproduce or confirm: build a `buildClosureSummaries` input with one product, two active variants, and two closed `variantAvailability` rows with different `snoozedUntil`; read `sizeBlockedProducts[0].earliestReturn`.
- Impact: none rendered today. No component reads `sizeBlockedProducts[].earliestReturn` at the pinned commit or at `50a2241` (searched `earliestReturn` in `src/components/ops/*.tsx`: the only hits are blocked incidents and blocked products, in CallCentreConsole.tsx:378-383 and BranchDetailPanel.tsx:62, 152 and 163). It is a wrong value waiting for a consumer. If one is added, an operator would tell a caller the item is back hours later than it is, or that there is no return time when there is one.
- Confidence: confirmed by execution
- Suggested fix: take the earliest timed size (null only when no size has a timer), correct the doc comment at 112-113 and the inline comment at 358-359, and add a test; or delete the field until something reads it.
- Live step implied: none (web console code ships on merge)
- Fixed since the pinned commit: no, src/components/ops/callCentre.ts:353-363 is unchanged at `50a2241`

### F-WOP-04-002 One product can be counted twice: closed tiers of a product closed outright, and options-blocked plus size-blocked

- Severity: low
- Aspect: correctness; truth of comments; tests
- Where: src/components/ops/callCentre.ts:141-146 (doc), 338-364 and 404-406 (`buildClosureSummaries` severity); consumer src/components/ops/CallCentreConsole.tsx:303-304
- Effective: yes
- What is wrong: the code takes care that a product closed outright is not ALSO listed as blocked (459) or size-blocked (349), and the comment at 143-144 says "a product already closed outright is one disappointment, not two". But `closedTiers` is not filtered the same way, and `severity` adds `closedTiers.length` on top of `closedProducts.length`. So a product closed outright whose sizes are also closed weighs 1 + its number of sizes. Separately, `blockedAtBranch` does not skip size-blocked products and the size-blocked loop does not skip option-blocked ones, so one product can sit in both lists. The tile then adds both lists into its single "items unavailable" number.
- Evidence: callCentre.ts:404-406 `severity: closedProducts.length + blockedProducts.length + closedTiers.length + sizeBlockedProducts.length + ...`. CallCentreConsole.tsx:303-304 `const unavailable = s.closedProducts.length + s.blockedProducts.length + s.sizeBlockedProducts.length;`. Probe output, product p1 with two sizes. Closed outright and both sizes closed: `P2 closed= 1 tiers= 2 sizeBlocked= 0 severity 3 band warning`. The same product closed outright with nothing else is severity 1, band info (test at callCentre.test.ts:356-367 asserts `severity` 1 for the analogous options case). Required group fully closed AND both sizes closed: `P3 blocked= 1 sizeBlocked= 1 tile unavailable= 2 severity 4`. The test "never double-counts a product that is ALSO closed outright" (callCentre.test.ts:161-171) checks only `sizeBlockedProducts`, not `severity` or `closedTiers`.
- How to reproduce or confirm: run `buildClosureSummaries` on the two inputs above and read `severity`, `severityBand` and the three list lengths.
- Impact: the tile shows "2 items unavailable" for one item. A branch with one item closed outright is coloured amber instead of info, and is sorted and alerted as if it had three problems. An operator acting on the board over-reports degradation. Nothing is lost, and the detail panel still names the right product.
- Confidence: confirmed by execution
- Suggested fix: drop `closedTiers` of products already in `closedProducts` from the severity term (or from the list), and choose one home for a product that is both option-blocked and size-blocked; add tests on `severity` for both cases.
- Live step implied: none
- Fixed since the pinned commit: no, src/components/ops/callCentre.ts:338-406 and src/components/ops/CallCentreConsole.tsx:303-304 are unchanged at `50a2241`

### F-WOP-04-003 Delisted products are reported as closed or size-blocked, and only on an admin's board

- Severity: low
- Aspect: correctness; authorization (data visibility by role); truth of comments
- Where: src/components/ops/callCentre.ts:266-273 (`closedByBranch`), 296-307 (comment and `variantOwner`), 348-364 (size-blocked loop); contrast 456
- Effective: yes
- What is wrong: `blockedAtBranch` skips delisted products (`if (!product.isActive) continue; // delisted; not something to explain`, 456). The closed-product map and the size-blocked loop do not check `product.isActive`. The tier map filters on the TIER's `isActive` only, although its comment says it is scoped "to the catalog the board holds and to ACTIVE tiers, the same two filters `closedProducts` and `closedOptions` apply". Whether a delisted product reaches this code depends on who is signed in. `products` comes unfiltered from `AppContext` (`src/lib/api.ts:783` `supabase.from('products').select('*')`). RLS then returns inactive rows only under `products_select_inactive_staff ... USING (((NOT is_active) AND public.is_staff()))`, and `is_staff()` is `current_app_role() in ('admin', 'accountant') and jwt_has_aal2()` (effective-schema.sql:23030 and 7440-7442).
- Evidence: probe with product p9, `isActive: false`, one active size closed: `P4 inactive product sizeBlocked= 1 closedTiers= 1`. The same product with a closed availability row: `P4b inactive product closedProducts= 1`. Both put the branch on the board. A call-centre account (not `is_staff`) never receives p9, so its board omits the same branch.
- How to reproduce or confirm: run `buildClosureSummaries` with a product whose `isActive` is false and a closed availability or variant row for it, as above.
- Impact: an admin at AAL2 sees a branch pinned to the board by an item no customer can see, while the call centre sees no problem at that branch. Two staff looking at "the same" board disagree. Leftover closure rows on delisted items are plausible, because delisting does not clear branch availability rows (not verified here; it belongs to the catalog packages).
- Confidence: confirmed for the function's behaviour; the role difference is from reading the policies, not executed as each role
- Suggested fix: skip `!product.isActive` in the closed-product map and the size-blocked loop (and when building `variantOwner`), as `blockedAtBranch` already does, and add a test.
- Live step implied: none
- Fixed since the pinned commit: no, src/components/ops/callCentre.ts:266-364 is unchanged at `50a2241`

### F-WOP-04-004 Arabic copy collapses the "prediction lapsed" and "timer lapsed" wording that the board deliberately separates

- Severity: low
- Aspect: i18n; truth of comments; tests
- Where: src/components/ops/opsStrings.ts:95 (`ar.reopeningNow`) and 107 (`ar.returnLapsed`); comment at src/components/ops/CallCentreConsole.tsx:380-382; test src/components/ops/opsStrings.test.ts:4-35
- Effective: yes
- What is wrong: the board shows `reopeningNow` when a timer a person set has run out, and `returnLapsed` when a derived prediction has. The console says why they must differ: "`reopeningNow` is what a branch timer says when it lapses. A prediction gets its own word for the same moment, or it starts sounding like a promise." English keeps them apart ('Reopening now' at 300, 'Returning now' at 360). Arabic gives both the identical string 'يعود الآن'. Arabic is the consoles' default (`useOpsLang(fallback: OpsLang = 'ar')`, useOpsLang.ts:60), so most operators never see the distinction.
- Evidence: opsStrings.ts:95 `reopeningNow: 'يعود الآن',` and opsStrings.ts:107 `returnLapsed: 'يعود الآن',`. A duplicate-value listing of the Arabic table (lines 21-247) returns 'يعود الآن' among ten repeated phrases; the other nine are shared plain words, such as 'السبب' and 'إيقاف'. The suite checks key parity, blank values and Arabic script on four sampled keys; nothing in it fails when two keys meant to differ share a value.
- How to reproduce or confirm: compare `opsT('ar','reopeningNow')` with `opsT('ar','returnLapsed')`.
- Impact: in Arabic, a lapsed prediction reads exactly like a branch timer that has expired. That is the misreading the code comment says it avoids: an operator may tell a caller the item is back when only a prediction expired.
- Confidence: confirmed by reading; whether an Arabic reader takes 'يعود الآن' as a promise is a native-reader judgement
- Suggested fix: give `returnLapsed` its own Arabic wording, reviewed by a native reader, and add a test that the pairs the UI relies on to differ are distinct in both languages.
- Live step implied: none
- Fixed since the pinned commit: no, still identical at `50a2241` (src/components/ops/opsStrings.ts:114 and :126)

### F-WOP-04-005 Fifteen console strings are defined in both languages and used nowhere

- Severity: low
- Aspect: dead code
- Where: src/components/ops/opsStrings.ts, keys `callCentreScope`, `itemsClosedCount`, `openBranch`, `closePanel`, `optionsLabel`, `showOptions`, `hideOptions`, `noOptions`, `blockedByGroup`, `authWorking`, `referenceCopy`, `referenceCopied`, `requestsNoneTitle`, `sizesTitle`, `sizesClosedOf` (for example `itemsClosedCount` at 120 and 306, `sizesTitle` at 240 and 456)
- Effective: no (never rendered)
- What is wrong: of the 178 keys, these 15 have no quoted occurrence anywhere under `src` except the table itself. The search was a per-key grep for the key inside quotes or backticks across `*.ts` and `*.tsx` under `src`, excluding opsStrings.ts. It found the other 163 keys, which is the known positive. A separate grep for a template-built `t(` key in `src/components/ops` found only the `newClosure` toast, so no key is built dynamically. Some are leftovers of removed UI, such as `showOptions`/`hideOptions` and `sizesTitle`/`sizesClosedOf` from the variant sheet; others duplicate a used key (`closedSizes`/`closedSizesLabel`).
- Evidence: the loop above printed exactly the 15 names `UNUSED callCentreScope` … `UNUSED sizesClosedOf`; the same loop at `50a2241` gives a count of 0 for each.
- How to reproduce or confirm: for each key of `OPS_STRINGS.en`, `grep -rn -E "['\"\`]<key>['\"\`]" src` excluding opsStrings.ts.
- Impact: translation effort spent on dead copy, and a reviewer may believe a screen says something it does not.
- Confidence: confirmed
- Suggested fix: delete the unused keys, or add a test that every key has a reader.
- Live step implied: none
- Fixed since the pinned commit: no, all 15 are still defined and unused at `50a2241`

## Checked and clean

- `opsRefreshQueue.ts`: `running` is cleared in `finally` and `pending` read with no `await` between them, so no event can be lost in that gap. A failing refresh is swallowed and the trailing run still happens. Disposal is checked at the top of every `run`, including the trailing one. The comment at 43-45 is accurate. All five tests in `opsRefreshQueue.test.ts` assert call counts that a mutant dropping `pending`, keeping one run per event, or ignoring `dispose` would fail. A queued `run()` resolves before its refresh executes, but the only caller (`useOpsChangeFeed.ts:62-63`) is fire-and-forget.
- `callCentre.ts`: `groupEarliestReturn` correctly picks the Nth-soonest timer where N is `required - remaining`. The blocking rule matches `productBlockedByOptions` (branchConsole.ts:278-286) except that it also requires the branch to have closed an option in the group, a difference documented at 421-426 and tested at callCentre.test.ts:412-432. `compareSummaries` sorts by band, then severity, then English name. `newlyClosedBranchIds` alerts on either axis worsening, as its comment says.
- `opsStrings.ts`: every one-line Arabic value contains Arabic script, apart from `ar.language: 'English'`, which is the deliberate toggle label. The key sets are equal (tested). `opsT` falls back to English and then to the key.
