# WOP-03 findings: console, branch operations (helpers, items tab, sheet)

Package files, all read in full from disk at the pinned tree, blobs recomputed
with `git hash-object` and equal to `ledger.tsv`:
`src/components/ops/branch/ItemsTab.tsx` (1-265),
`src/components/ops/branch/VariantSheet.tsx` (1-242),
`src/components/ops/branchConsole.ts` (1-379),
`src/components/ops/branchConsole.test.ts` (1-481),
`src/components/ops/branchReference.ts` (1-131),
`src/components/ops/branchReference.test.ts` (1-181).

Method. Lenses 5.1 on every line and 5.6. To resolve what the lines call or
claim I also read, without recording them as coverage: the call sites in
`src/components/ops/BranchConsole.tsx` (155-210, 295-320, 380-470),
`src/components/ops/DeliveryRequestCard.tsx` (36-110),
`src/components/ops/OpsConsole.tsx` (20-80), `src/lib/opsApi.ts` (78-98,
144-310, 440-520), `src/lib/mappers.ts` (63-160), `src/lib/api.ts` (778-800),
the relevant keys of `src/components/ops/opsStrings.ts`, and, in
`results/dynamic/effective-schema.sql`, the bodies of `set_product_snooze`,
`clear_product_snooze`, `set_modifier_snooze`, `clear_modifier_snooze`,
`set_variant_snooze`, `clear_variant_snooze`, `request_branch_delivery_pause`,
`set_branch_delivery_pause`, `place_order` (tier and option checks),
`branch_availability_sweep`, `is_staff` and the `bpa_`/`bma_`/`bva_`/
`branch_delivery_requests_` reason CHECK constraints.

Execution. The pure helpers import types only, so they were executed with
`node --experimental-strip-types` from two probe scripts in the session
scratchpad (outside the repository); outputs are quoted below. The vitest
suites were NOT run, because vitest writes a cache inside the tree. No local
database clone was needed or created. Nothing live was touched.

Current-tree comparison. `cmp` of all six package files, and of
`BranchConsole.tsx`, `DeliveryRequestCard.tsx` and `opsApi.ts`, between the
pinned tree and the default-branch tip (`auditcur3`, `50a2241`) shows them
byte-identical, so every finding below is still present with the same line
numbers. `opsStrings.ts` differs, but every key cited here carries the same
text today; the current line numbers are given where cited.

Authorization reading (5.6). The branch console is rendered only for a
non-call-centre ops user (`OpsConsole.tsx:37`, `:75`), deliberately outside
the MFA gate (`OpsConsole.tsx:20-23`). Every write these files trigger goes to
an RPC that gates on `public.is_admin() or public.is_branch_operator(p_branch_id)`
(effective schema, all six snooze RPCs and `request_branch_delivery_pause`),
so a tampered client is bounded to its own branch. The one control hidden in
the UI but open in the API is the per-size switch (F-WOP-03-005). Branch
operators read only active products, categories and modifiers, because the
inactive-row policies require `is_staff()`, which is admin or accountant at
AAL2 (effective schema `is_staff`, and `20260810143000_remove_anon_role_helper_rpcs.sql:45-50`);
so the comment at `branchConsole.ts:363-375` about a deactivated product being
invisible holds for the only role that reaches this screen.

Injection reading (5.6). No `dangerouslySetInnerHTML` in `src` (the same
`grep -rln` finds it in three results documents, so the term works). Links are
allowlisted to `http:`/`https:` (`branchReference.ts:109-119`); probed with
`javascript:`, `data:`, `vbscript:` and `file:` in the suite and returning
null. `tel:` targets are built from `[0-9+]` only (but see F-WOP-03-006).

No critical or high findings.

### F-WOP-03-001 A required option group emptied takes an item off the menu while the items strip says "Everything is available", and the item sheet gives no warning

- Severity: medium
- Aspect: correctness, truth of UI, failure visibility
- Where: `src/components/ops/branch/ItemsTab.tsx:128-130`, `:149-157`,
  `:160-166`; `src/components/ops/branch/VariantSheet.tsx:180-183`, `:196-238`;
  props passed at `src/components/ops/BranchConsole.tsx:384-391`
- Effective: yes
- Fixed since the pinned commit: no (`ItemsTab.tsx:149-166` and
  `VariantSheet.tsx:180-238` byte-identical in the current tree)
- What is wrong: the strip's tone and headline depend only on `closed.length`,
  `anySizeBlocked` and `closedTierCount` (`ItemsTab.tsx:128`, `:151-157`).
  Nothing about closed options reaches `ItemsTab`: `BranchConsole.tsx:384-391`
  passes `closed`, `closedTierCount`, `anySizeBlocked` and `blockedIds`, and
  `blockedIds` is used only for the tile state (`ItemsTab.tsx:227`). So when
  the only closures are options, and they empty a required group
  (`productBlockedByOptions` true), the strip renders the neutral
  `border-con-line bg-con-surface` tone, the headline `t('closedNoneTitle')`
  and the body `t('closedNoneBody')`: English "Everything is available" and
  "No item is closed at your branch right now." (`opsStrings.ts:263-264`,
  current `:300-301`), Arabic «كل الأصناف متاحة» (`:38-39`, current `:57-58`).
  The tile directly below reads "Partly closed". This is the same contradiction
  the panel's own comment says it must not make: "zero closed products no
  longer licenses the claim that nothing is off" (`ItemsTab.tsx:145-147`),
  fixed for sizes on #408 (`:42-51`) but not for options. The sheet has the
  same gap: it warns when every size is closed (`VariantSheet.tsx:180-183`,
  "Every size is closed — a customer cannot order this item.") but renders
  option groups with no equivalent notice when the last option of a required
  group is closed (`:196-238`).
- Evidence: `ItemsTab.tsx:153-157` "`: anySizeBlocked ? t('sizeBlockedTitle') : closedTierCount > 0 ? t('closedSizesOnlyTitle') : t('closedNoneTitle')`";
  `BranchConsole.tsx:179-186` builds `optionBlocked` from
  `productBlockedByOptions(...) || productBlockedBySizes(...)` and passes it
  as `blockedIds`; `BranchConsole.test.tsx:271-287` (WOP-01's file) sets both
  options of a required group closed and asserts the tile text but never the
  headline. The server refuses such an order: `place_order` raises "An option
  in your cart is not available at the selected branch" for a closed option,
  and the mobile app treats an unsatisfiable required group as out of stock
  (`apps/mobile/src/lib/orderability.ts:34`).
- How to reproduce or confirm: in `BranchConsole.test.tsx`'s harness, mock
  `branchModifierAvailability` with both `m1` and `m2` closed and no product or
  tier rows, render, and assert `screen.queryByText(/Everything is available/)`
  is null; it is found.
- Impact: a cashier glancing at the strip mid-rush is told every item is
  available while one cannot be ordered by any customer; the closed-options
  card further down and the tile ribbon are the only counter-signals.
- Confidence: confirmed by reading every branch of the headline expression;
  the render was not executed (vitest not run, see Method).
- Suggested fix: pass an "any product blocked by options" signal (or the
  closed-option count) to `ItemsTab` and give it its own headline and warn
  tone; add a sheet notice when a required group has no open option.
- Live step implied: none beyond the ordinary merge (the console deploys on
  merge, CLAUDE.md §13).

### F-WOP-03-002 The delivery-request card reports an older answered request as the current answer when the newest request expired or was withdrawn

- Severity: medium
- Aspect: correctness, truth of UI
- Where: `src/components/ops/branchReference.ts:38-52` (`lastAnswered`);
  data from `src/lib/opsApi.ts:490-499` (newest first, `limit 5`, no age
  bound); rendered at `src/components/ops/DeliveryRequestCard.tsx:40`, `:81-86`;
  tests `src/components/ops/branchReference.test.ts:84-93`
- Effective: yes
- Fixed since the pinned commit: no (`branchReference.ts:46-52` and
  `DeliveryRequestCard.tsx:81-86` byte-identical in the current tree)
- What is wrong: `lastAnswered` returns
  `requests.find((r) => r.status === 'accepted' || r.status === 'declined')`
  (`:51`) over a newest-first list. It skips any newer row whose status is
  `cancelled` or `expired`, and any newer `pending` row whose `expires_at` has
  passed. So the card shows "Your request was accepted" (or "not accepted"),
  with that old request's resolution note, after the cashier's latest request
  went unanswered. The doc comment claims the opposite: "an expired one is
  reported by its absence" (`:43-44`) and "an answered request the cashier has
  probably not seen yet" (`:40`); with five rows and no age bound, the reported
  answer can be days old.
- Evidence: probe with two rows, newest a `pending` request whose window ended
  an hour ago, older an `accepted` one from a week earlier, `now` = 12:00 UTC:
  output `awaiting null lastAnswered lastweek canRequest true`. Card copy
  `requestAccepted: 'Your request was accepted'` (`opsStrings.ts:402`,
  current `:439`). The suite's cases (`branchReference.test.ts:84-93`) never
  put an unanswered row above an answered one.
- How to reproduce or confirm: `node --experimental-strip-types` on a script
  importing `branchReference.ts` with the two rows above; or add that case to
  `branchReference.test.ts`.
- Impact: a cashier who asked the call centre to close delivery, got no answer,
  and comes back to the screen reads "Your request was accepted" and may tell
  drivers or customers that delivery is closed while orders keep arriving. The
  delivery state shown elsewhere in the console is the workaround.
- Confidence: confirmed (executed).
- Suggested fix: report only the newest row, and only when it is answered (or
  report "your last request expired unanswered"); bound the report by age.
- Live step implied: none.

### F-WOP-03-003 "They reopen by themselves when the timer runs out" is shown over closures that have no timer

- Severity: low
- Aspect: truth of UI
- Where: `src/components/ops/branch/ItemsTab.tsx:160-161`; badge logic
  `:106-110`
- Effective: yes
- Fixed since the pinned commit: no (byte-identical; copy unchanged at
  current `opsStrings.ts:478` and `:338`)
- What is wrong: whenever `closed.length > 0` the caption is
  `t('autoReopenNote')`, "They reopen by themselves when the timer runs out"
  (`opsStrings.ts:441`). `closed` includes untimed rows, and the same tab
  badges each of them "Closed with no timer" (`:108`, `opsStrings.ts:301`)
  because, per its own comment, an untimed row "never comes back on its own"
  (`:100-103`). With only untimed closures the caption is simply false; with a
  mix it is true of some and false of others.
- Evidence: the lines quoted; untimed rows exist because only the cashier RPC
  requires a duration (`set_product_snooze` raises on null `p_minutes`), while
  the admin toggle upserts `is_available` alone, with no `snoozed_until`
  (`src/lib/api.ts:1096-1099`), and the column is nullable (effective schema,
  `branch_product_availability.snoozed_until`).
- How to reproduce or confirm: render with one row
  `{ isAvailable: false, snoozedUntil: null }`; the strip shows the auto-reopen
  caption beside a tile badged "Closed with no timer".
- Impact: small; the tile badge is correct.
- Confidence: confirmed by reading.
- Suggested fix: show the caption only when every closed item is timed, or
  name the untimed ones.
- Live step implied: none.

### F-WOP-03-004 The closed-set helpers ignore the server's lazy-expiry rule, so a timer that has run out still blocks an item in the console

- Severity: low
- Aspect: correctness, duplicate rule (5.1 item 9)
- Where: `src/components/ops/branchConsole.ts:116-118` (`closedProductIds`),
  `:157-159` (`closedModifierIds`), `:194-196` (`closedVariantIds`), and the
  rules built on them, `:245-248` (`productBlockedBySizes`), `:278-286`
  (`productBlockedByOptions`)
- Effective: yes
- Fixed since the pinned commit: no (byte-identical)
- What is wrong: each helper treats every `isAvailable === false` row as
  closed. `place_order` treats a row as a closure only while
  `snoozed_until is null or snoozed_until > now()` (effective schema,
  `place_order` tier and option checks: "a timer that has run out is not a
  closure, an untimed closure still blocks"). Between a timer running out and
  the per-minute sweeper (`20260820111000_branch_availability_sweeper.sql:144-147`,
  `'* * * * *'`) plus the console's 15 s re-read, the console marks a product
  "Partly closed" and the headline can say "Some items cannot be ordered" for
  an item customers can order. If the sweeper stops, that persists
  indefinitely while the server sells the item.
- Evidence: probe with two tiers whose rows are closed with `snoozedUntil` ten
  minutes in the past: `blockedBySizes with both timers expired true`; one
  required option likewise: `blockedByOptions with expired timer true`.
- How to reproduce or confirm: the probe above, or a vitest case with a past
  `snoozedUntil`; no current test covers an expired row in any of these
  helpers (`branchConsole.test.ts:94-123`, `:185-264`, `:409-481`).
- Impact: brief false "unavailable" signals; a stalled sweeper turns them into
  a lasting disagreement between the console and checkout.
- Confidence: confirmed (executed); severity rests on the sweeper normally
  running every minute.
- Suggested fix: apply the same expiry predicate as the server (take `now`).
- Live step implied: none.

### F-WOP-03-005 The per-size closing switch hides the Close control; the API it calls does not read the switch

- Severity: low
- Aspect: authorization (5.6: control hidden in the UI but open in the API)
- Where: `src/components/ops/branch/VariantSheet.tsx:30-38`, `:166-174`;
  server `set_variant_snooze` in
  `supabase/migrations/20260923120000_branch_variant_availability.sql`
  (effective schema body)
- Effective: yes
- Fixed since the pinned commit: no (`VariantSheet.tsx` byte-identical; the
  current tree still defines `set_variant_snooze` only in `20260923120000`
  and `20260924120000`, and neither mentions `variant_closing_enabled`)
- What is wrong: `perSizeEnabled` (`app_settings.variant_closing_enabled`)
  removes the Close button (`:166`), but `set_variant_snooze` authorizes on
  `is_admin() or is_branch_operator(p_branch_id)` and never reads the flag. A
  branch operator calling the RPC directly closes a tier while the switch is
  off, which is the state the switch exists to prevent (a generic payment-step
  error in older customer builds, `VariantSheet.tsx:31-35`). The column comment
  and CLAUDE.md §8 already say the flag "hides the control"; this records it
  under the 5.6 lens rather than as new information.
- Evidence: `grep -c variant_closing_enabled` on the effective-schema
  `set_variant_snooze` body returns 0; the same term returns 15 in
  `20260926120000_variant_closing_flag.sql`, so the search works.
- How to reproduce or confirm: on a clone of `sma_chain_template`, as a branch
  operator with the flag false, call `set_variant_snooze`; it succeeds. Not
  executed here.
- Impact: bounded to the operator's own branch; requires deliberate API use.
- Confidence: confirmed from the function body; the call was not executed.
- Suggested fix: have `set_variant_snooze` refuse while the flag is false, or
  keep documenting it as a convention.
- Live step implied: a migration apply if the server is changed (§5).

### F-WOP-03-006 `telHref` drops Arabic-Indic digits, so mixed input dials a different number

- Severity: low
- Aspect: inputs (non-ASCII), correctness
- Where: `src/components/ops/branchReference.ts:121-126`
- Effective: yes
- Fixed since the pinned commit: no (byte-identical)
- What is wrong: `replace(/[^\d+]/g, '')` uses `\d` without the `u` flag,
  which matches ASCII 0-9 only. A phone entry typed with Arabic-Indic digits
  yields no link (harmless), but a mixed entry keeps only its ASCII digits and
  produces a valid-looking `tel:` link to a different number. A `+` is kept
  anywhere, not only in front.
- Evidence: probe outputs: all Arabic-Indic digits gives `null`; a plus sign,
  three Arabic-Indic digits, then ASCII digits gives `tel:+12345` (the three
  country-code digits silently dropped); `12+34` gives `tel:12+34`.
- How to reproduce or confirm: the probe, or a vitest case on `telHref`.
- Impact: a cashier tapping a reference phone link could ring the wrong
  number; depends on how an administrator typed it.
- Confidence: confirmed (executed); how often entries are typed with
  Arabic-Indic digits is unknown.
- Suggested fix: normalise Arabic-Indic and Eastern Arabic digits to ASCII
  first, keep `+` only in leading position, and refuse a link when any digit
  was dropped.
- Live step implied: none.

### F-WOP-03-007 Item-sheet and strip counts: "0 sizes" and "No matching items." for an option-only product, and one/many plurals in Arabic

- Severity: low
- Aspect: truth of UI, i18n
- Where: `src/components/ops/branch/VariantSheet.tsx:115`, `:134-137`;
  `src/components/ops/branch/ItemsTab.tsx:152`
- Effective: yes
- Fixed since the pinned commit: no (byte-identical; `noResults` still
  "No matching items." at current `opsStrings.ts:308`)
- What is wrong: the sheet opens for a product with option groups and no tiers
  (`BranchConsole.tsx:400-401`). Its subtitle then reads "0 sizes" and the body
  shows `t('noResults')`, "No matching items." (`opsStrings.ts:271`), the
  search-empty copy, although nothing was searched. Counts choose between two
  forms with `=== 1` (`VariantSheet.tsx:115`, `ItemsTab.tsx:152`), which is
  English plural logic; Arabic uses distinct forms for 2, 3-10 and 11 and up,
  so «2 أحجام» and «11 أصناف موقوفة» are grammatically off.
- Evidence: the lines quoted.
- How to reproduce or confirm: open the sheet for a product with a modifier
  group and no variants.
- Impact: cosmetic, but on the screen cashiers use most.
- Confidence: confirmed by reading.
- Suggested fix: omit the size section and subtitle when there are no tiers;
  use `Intl.PluralRules('ar')` categories for the counts.
- Live step implied: none.

### F-WOP-03-008 The vocabulary tests compare the client list to a copy of itself, and two reason-key helpers have no test

- Severity: low
- Aspect: tests (5.1 item 10)
- Where: `src/components/ops/branchConsole.test.ts:58-66`;
  `src/components/ops/branchConsole.ts:35`, `:53-55`, `:295-307`
- Effective: yes
- Fixed since the pinned commit: no (byte-identical)
- What is wrong: "matches the reason_code vocabulary the database accepts"
  (`test.ts:62-66`) asserts `REASON_OPTIONS` against a literal array in the
  test; it fails only if the client list changes, never if the database
  vocabulary changes, which is what its name claims to guard. The same holds
  for "stays inside the server-side 1..1440 minute bound" (`:58-60`). The
  vocabularies match today (verified against `bpa_`/`bma_`/`bva_reason_code_check`,
  `branch_delivery_requests_reason_code_check`, and the literal lists in
  `set_product_snooze`, `set_modifier_snooze`, `set_variant_snooze`,
  `request_branch_delivery_pause` and `set_branch_delivery_pause`), so this is
  a gap, not a defect in behaviour. `DELIVERY_REASON_OPTIONS`, `reasonKey` and
  `deliveryReasonKey` have no unit test at all (`grep -rln` over `src` test
  files finds none; the same grep finds `REASON_OPTIONS` in
  `branchConsole.test.ts`).
- Evidence: the lines quoted.
- How to reproduce or confirm: add a reason to a CHECK constraint on a local
  clone; this suite stays green.
- Impact: drift would surface only as a 22023 error at the counter.
- Confidence: confirmed by reading.
- Suggested fix: a source-level test that reads the vocabularies from the
  migration that last defines each, or from the generated schema.
- Live step implied: none.

### F-WOP-03-009 Comments carry dated catalog counts and one misleading ordering word

- Severity: info
- Aspect: truth of comments
- Where: `src/components/ops/branchConsole.ts:89`, `:316`;
  `src/components/ops/branch/VariantSheet.tsx:20-21`
- Effective: no (comments only)
- Fixed since the pinned commit: no (byte-identical)
- What is wrong: "FOUR OF FIFTY-FIVE active products carry an image"
  (`branchConsole.ts:316`) and "Fifty-nine products carry tiers and one carries
  a modifier group" (`VariantSheet.tsx:20-21`) are catalog snapshots stated as
  present fact; this audit did not read Production, so their current truth is
  unknown. "newest-expiring first" (`branchConsole.ts:89`) describes an
  ascending sort, that is soonest-expiring first, as the rest of the sentence
  and the test at `branchConsole.test.ts:103-106` show.
- Evidence: the lines quoted.
- How to reproduce or confirm: read the lines.
- Impact: none at runtime.
- Confidence: confirmed for the wording; the counts are unknown.
- Suggested fix: date the counts or drop them; say "soonest-expiring".
- Live step implied: none.
