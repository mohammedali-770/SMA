# DRF-01 findings: decision records and the 2026-08-10 readiness notes

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object` and equal to `ledger.tsv`): `docs/decisions/0000-template.md`
(1-44), `docs/decisions/0001-documentation-system.md` (1-71),
`docs/decisions/0002-consent-ledger.md` (1-114), `docs/decisions/README.md`
(1-45), `docs/readiness/20260810-pr183-live-data-correctness.md` (1-14),
`docs/readiness/20260810-pr185-stranded-order-health.md` (1-12),
`docs/readiness/20260810-pr186-account-deletion-review.md` (1-13),
`docs/readiness/20260810-server-modifier-contract.md` (1-17). The package has no
code units (`units.tsv` holds no DRF-01 row), so the units file is header-only.

Method. Lenses §5.1 on every line and §5.8. Every factual claim was entered in
`results/notes/claims/DRF-01.md` and checked against the code, migration, test or
workflow it names. Executed locally on a clone of `sma_chain_template`
(`audit_drf_01_1`, dropped afterwards; the template was not touched): the
modifier-contract triggers with a cash and an online order, and
`compute_order_snapshot` with a repeated modifier id. `node
scripts/docs-generate.mjs --check` was run read-only in the pinned tree and
printed "Generated documentation is up to date." Nothing live was touched.

Current tree. All eight files are byte-identical in
`/tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/wt/auditcur3`
(default-branch tip 50a2241): `cmp` reports no difference for any of them, so
none of these findings is fixed by a document edit since the pinned commit.
Seven migrations were added after the pinned commit
(`20261019120000` to `20261124130000`); none redefines `compute_order_snapshot`,
`admin_set_order_status`, `order_integrity_health_summary` or the modifier
contract.

No critical or high findings. One medium (F-DRF-01-001), five low, one info.

### F-DRF-01-001 The modifier-contract note says every new order item is validated; the database only validates cash orders

- Severity: medium
- Aspect: Documentation truth (§5.8); input handling (X10); client and server contracts (X11)
- Where: `docs/readiness/20260810-server-modifier-contract.md:3` and `:5`; code `supabase/migrations/20260810132000_order_modifier_contract.sql:53`; online path `supabase/migrations/20260924120000_place_order_variant_availability.sql:857-872` (function `compute_order_snapshot`)
- Effective: yes
- What is wrong: The note states the rule for "every newly inserted order item with a current `product_id`" and says it holds "at the database boundary, not only in the customer UI". The migration enforces it for orders with `payment_method = 'cash'` only, and returns early for everything else. The online path is also not checked anywhere else. `compute_order_snapshot`, which prices every online order, checks only that each modifier id is active and linked to the product. It does not reject a repeated id, a missing required group, or a selection above `max_select`. A forged online client can therefore create an order that the app's UI would never allow, which is exactly the case the note says is closed.
- Evidence: Note, line 3: "New order items must satisfy the menu's modifier-group rules at the database boundary, not only in the customer UI." Line 5: "For every newly inserted order item with a current `product_id`:". Migration line 53: `if v_payment_method is distinct from 'cash' then`, followed by `return;`. The migration header (lines 14-18) and the test header (`supabase/tests/order_modifier_contract_test.sql:3`, "Online checkout snapshots are deliberately excluded from live revalidation.") both say so, so the exclusion is deliberate; the note leaves it out. `compute_order_snapshot` lines 861-864 select `where m.id = v_mod_id and m.is_active and pmg.product_id = v_product.id` and nothing else. Local execution on the cloned chain database: (a) a cash item with a required group and no selection, then `set constraints all immediate`, raised "Required modifier selection is missing or below minimum" from `enforce_new_order_item_modifier_contract()`; (b) an online (`payment_method = 'online'`) item carrying the same modifier twice in a group with `max_select = 1`, then `set constraints all immediate`, raised nothing; (c) `public.compute_order_snapshot(<profile>, <branch>, 'pickup', '[{"product_id":..., "quantity":1, "modifier_ids":[M, M, M]}]')` for a group with `min_select = 1, max_select = 1` returned three modifier rows and `unit_price` 26.00 for a 20.00 product with a 2.00 modifier.
- How to reproduce or confirm: Clone `sma_chain_template`. Insert one branch, category, product, a required group (`min_select = 1, max_select = 1`) with one active modifier, and the product-group link. Run the three statements above inside a transaction and roll back. Seed a profile by inserting one row into `auth.users (id, email)` (the harness has the handle_new_user trigger).
- Impact: Applies when online payment is switched on, and to any customer who can call the checkout RPCs with a hand-built payload. They can order a free modifier above its group's maximum, omit a required choice, or repeat a modifier (each repeat is priced, so no loss on paid ones). The kitchen ticket then shows a combination the menu forbids. Price integrity is not affected: prices come from the server. A reader who trusts the note will not look for this gap.
- Confidence: confirmed (executed). What would settle the intended design: the owner's call on whether online snapshots should be validated at `begin_checkout_session` time, before any capture, which the migration header does not consider.
- Suggested fix: Correct the note to say "cash orders" and to name the online exclusion. Separately, consider validating cardinality and duplicates inside `compute_order_snapshot`, where it runs before payment and so cannot strand a captured payment.
- Live step implied: A fix to `compute_order_snapshot` would be a money-path migration (owner approval, §5, hash pair moves). The note correction is documentation only.
- Fixed since the pinned commit: no. Same text at `docs/readiness/20260810-server-modifier-contract.md:3,5` in the current tree; `compute_order_snapshot` last defined by `20260924120000` in both trees.

### F-DRF-01-002 The modifier-contract test calls the checker directly and never proves that the deferred triggers abort a violating transaction

- Severity: low
- Aspect: Tests (§5.1 lens 10)
- Where: `supabase/tests/order_modifier_contract_test.sql:71`, `:82`, `:100`, `:118`, `:136`, `:152`, `:166`, `:173-180`, `:187`; note bullets `docs/readiness/20260810-server-modifier-contract.md:12` and `:13`
- Effective: yes
- What is wrong: The note says validation is deferred to commit and that violations abort the containing transaction. Every violation case in the suite invokes `assert_order_item_modifier_contract(...)` by hand and expects SQLSTATE 22023. The only use of the real triggers is the closing `set constraints all immediate` at line 187, and by then every invalid row has been deleted, so it can only pass. If both constraint triggers were dropped, the suite still passes. The pg_trigger metadata check at lines 169-180 counts only the BAD rows among triggers that exist (`select count(*) ... where ... and (not t.tgdeferrable or ...)`, then `if v_bad <> 0`), so when both triggers are absent the count is 0 and the check passes: it cannot fail for the case it exists to catch. It also does not check that a trigger calls the function. Also untested: `is_required = true` with `min_select = 0`, which the note names at line 9 and the function handles at its `greatest(...)` line.
- Evidence: Test line 82: `perform public.assert_order_item_modifier_contract('11000000-0000-0000-0000-00000000d002');` and the matching `raise exception 'missing required modifier unexpectedly passed'`. Test lines 184-187: the delete statements followed by `set constraints all immediate;`. The suite's only group with `is_required = true` has `min_select = 1` (line 21). The audit's own execution (see F-DRF-01-001, case a) shows the trigger does fire today, so this is a coverage gap rather than a live defect.
- How to reproduce or confirm: Executed. On a clone of `sma_chain_template`, the suite was run with `psql -v ON_ERROR_STOP=1 -f supabase/tests/order_modifier_contract_test.sql` (exit 0), then `drop trigger validate_new_order_item_modifiers_on_item on public.order_items; drop trigger validate_new_order_item_modifiers_on_modifier on public.order_item_modifiers;` and the suite was run again: exit 0, no error. The mutant survives.
- Impact: A future edit that detaches the trigger would pass CI while the cash-order guarantee silently disappears.
- Confidence: confirmed (mutant executed and survived).
- Suggested fix: Add a case that inserts a violating cash item and expects `set constraints all immediate` to raise 22023, and a case with `is_required = true, min_select = 0`.
- Live step implied: none.
- Fixed since the pinned commit: no. `supabase/tests/order_modifier_contract_test.sql` is unchanged in the current tree.

### F-DRF-01-003 The PR 183 note promises CSV formula neutralisation; the guard misses tab and carriage return and no test pins it

- Severity: low
- Aspect: Input handling and injection (X10); tests
- Where: `docs/readiness/20260810-pr183-live-data-correctness.md:10`; code `src/components/admin/ReportsPanel.tsx:189-197`; test file `src/components/admin/ReportsPanel.test.tsx`
- Effective: yes
- What is wrong: The note lists as an invariant "CSV cells neutralize spreadsheet formulas and use syntax-correct escaping". The guard is `if (/^[=+\-@]/.test(s)) s = \`'${s}\`;`. Spreadsheet guidance (OWASP's CSV-injection list) also names a leading tab (0x09) and carriage return (0x0D). A branch, product or category name that begins with one of those is exported unchanged. No test exercises the guard at all, so the invariant the note lists has no regression test.
- Evidence: `ReportsPanel.tsx:192-193`: "if (/^[=+\-@]/.test(s)) s = \`'${s}\`;". A search of `src/components/admin/ReportsPanel.test.tsx` for `formula`, `=SUM`, `=HYPER`, `injection` and `csvCell` returned nothing; the same search term `formula` finds hits in `src/lib/branchImport.test.ts:386-428`, so the term works. The test file's CSV cases (lines 195-278) pin headers, the byte-order mark and row values only. The same character set is used by `src/lib/branchImport.ts:384-395`, so the two copies agree with each other and share the gap.
- How to reproduce or confirm: Render the export with a branch named `\t=1+1` or `=1+1` and read the CSV; the second is prefixed, the first is not. No test fails if the prefix line is deleted.
- Impact: Low. Names are admin- or POS-supplied, and Excel's handling of a leading tab is client-dependent. The risk is an admin opening a crafted export.
- Confidence: confirmed for the missing test and for the character set; likely (not executed in a spreadsheet) for exploitability.
- Suggested fix: Add `\t` and `\r` to the lead set in both copies, share one helper, and add a test.
- Live step implied: none (a web deploy, which is the ordinary merge path).
- Fixed since the pinned commit: no. Present at `src/components/admin/ReportsPanel.tsx:174-178` in the current tree.

### F-DRF-01-004 The decision-records README still names a superseded document as the authoritative payment decision

- Severity: low
- Aspect: Documentation truth (§5.8)
- Where: `docs/decisions/README.md:36`; superseding text `docs/PAYMENT_POSTPONEMENT.md:3-13`, `CLAUDE.md:130` (pinned) and `CLAUDE.md:139` (current)
- Effective: yes
- What is wrong: README line 36 says `PAYMENT_POSTPONEMENT.md` "is the authoritative payment decision and should stay that way". That document opens with "SUPERSEDED 2026-11-11. This document is now history." and sends the reader to `PAYMENTS.md`. `CLAUDE.md` says the same ("superseded on 2026-11-11 by the decision above and `docs/PAYMENTS.md`"). The decisions README is the page a reader uses to learn which record is authoritative, and it points to the retired one.
- Evidence: README line 36: "[`PAYMENT_POSTPONEMENT.md`](../PAYMENT_POSTPONEMENT.md) is the authoritative payment decision and should stay that way." `PAYMENT_POSTPONEMENT.md` line 3: "> **SUPERSEDED 2026-11-11. This document is now history.**" Line 10: "**Start at [`PAYMENTS.md`](PAYMENTS.md)**".
- How to reproduce or confirm: Open both files.
- Impact: A reader lands on a page whose banner corrects the README at once, so the harm is small. It is the one sentence that tells people which payment record to trust.
- Confidence: confirmed.
- Suggested fix: Point the sentence at `PAYMENTS.md` and call the postponement note history.
- Live step implied: none.
- Fixed since the pinned commit: no. `docs/decisions/README.md:36` is unchanged in the current tree.

### F-DRF-01-005 Decision record 0001 states that `docs:check` runs two scripts and is a blocking gate; it runs four and does not block merge

- Severity: low
- Aspect: Documentation truth (§5.8); change control (X18)
- Where: `docs/decisions/0001-documentation-system.md:48` and `:18`; `package.json:28`; `CLAUDE.md:2120` (pinned) / `CLAUDE.md:2165` (current); `.github/workflows/function-drift.yml:30`
- Effective: yes (as a present-tense claim)
- What is wrong: Line 48: "`npm run docs:check` runs both and is a blocking CI gate." `package.json:28` now chains four commands (`docs-generate --check`, `docs-check-ownership`, `check-recorded-hashes`, `check-test-phone-numbers`). And per the repository's own `CLAUDE.md` §12 the `Documentation (generated + ownership)` context is not a required check ("A pull request whose `npm run docs:check` fails can therefore still be merged"). Line 18 also says `function-drift.yml` compares names "on a schedule"; the schedule was removed on 2026-09-02. `decisions/README.md` bans editing an accepted record apart from its status line, so a stale sentence of this kind has no sanctioned way to be marked.
- Evidence: Record line 48 as quoted. `package.json:28`: `"docs:check": "node scripts/docs-generate.mjs --check && node scripts/docs-check-ownership.mjs && node scripts/check-recorded-hashes.mjs && node scripts/check-test-phone-numbers.mjs"`. `CLAUDE.md:2120`: "**The divergence, stated rather than smoothed over: five of the six intended contexts are required. `Documentation (generated + ownership)` is NOT.**" `function-drift.yml`: "THE SCHEDULE WAS REMOVED ON 2026-09-02".
- How to reproduce or confirm: Read the four lines. Whether the ruleset has changed since 2026-08-25 is dashboard state: unknown here, marked for Phase 7.
- Impact: Someone relying on this record would believe a failed documentation check blocks a merge.
- Confidence: confirmed for the script count and the schedule; likely for "not blocking", which rests on CLAUDE.md's own live reading of 2026-08-25.
- Suggested fix: A dated "Update" line under Status (the README allows the status line to change), or a short superseding record.
- Live step implied: none.
- Fixed since the pinned commit: no. Text identical at `docs/decisions/0001-documentation-system.md:48,18` in the current tree.

### F-DRF-01-006 Decision record 0002 contradicts itself on whether marketing consent is opt-in or still undecided, and cites one article differently from OWNER_ACTIONS

- Severity: low
- Aspect: Documentation truth (§5.8); store and legal compliance (X19)
- Where: `docs/decisions/0002-consent-ledger.md:4`, `:12-14`, `:23`, `:28-30`, `:44-48`, `:110`; compare `docs/OWNER_ACTIONS.md:4056-4089`
- Effective: yes
- What is wrong: (1) Lines 28-30 say marketing has been opt-in since 2026-11-18, yet lines 44-48 still present "opt-out versus opt-in" as an open question for the owner and counsel, and line 110 lists "Counsel's answer on opt-out versus opt-in" as the trigger to revisit. OWNER_ACTIONS §44 item 6 records that the owner decided opt-in on 2026-11-18, and that only counsel's reading of whether the toggle alone meets IR Art 11 remains open. (2) Lines 12-14 call `promos_enabled` "one boolean per device". `push_devices` also carries `order_updates_enabled` (`20260714090000_push_notifications.sql:24`), and the sentence is about marketing consent, so it is true in spirit but loosely worded. (3) Line 23 cites "IR Art 12" for "withdrawal must be as easy as giving it"; OWNER_ACTIONS §44 item 6 cites "IR Arts 28-29" for "an opt-out as easy as opting in". The two documents give different articles for what reads as one rule. The SDAIA text was not checked here. (4) The Date field (2026-11-10) predates the 2026-11-18 edit that added the opt-in sentences. This is allowed for a Proposed record but the date hides that the content moved.
- Evidence: Quoted lines above; `git log` for the file shows commits `b15f7a4` (2026-11-11) and `f24ebf2` (2026-11-18).
- How to reproduce or confirm: Read lines 28-30 against 44-48 and 108-114; read OWNER_ACTIONS §44 item 6.
- Impact: A reader (the owner, counsel, a store reviewer) can take the record to mean the opt-in decision is still open. It is a Proposed record about legal evidence, so precision matters.
- Confidence: confirmed for (1), (2) and (4); unverifiable for the article numbers without the SDAIA text.
- Suggested fix: Reword 44-48 and 110 to "decided opt-in 2026-11-18; counsel's read of the toggle as documented consent remains open", and settle the article reference against the published Implementing Regulation.
- Live step implied: none.
- Fixed since the pinned commit: no. The file is byte-identical in the current tree.

### F-DRF-01-007 The PR 185 note calls the `delivery_schema_unconfirmed` exclusion a deliberate product safety gate; nothing can produce that reason any more

- Severity: info
- Aspect: Documentation truth (§5.8); dead code (X20)
- Where: `docs/readiness/20260810-pr185-stranded-order-health.md:6`; `supabase/migrations/20260810113000_order_integrity_stranded_orders_health.sql:12-13,123`; `supabase/migrations/20261016120000_refund_retry_backoff.sql:782-785` (the sentence is at 783); `CLAUDE.md` §8 (pinned lines 227-256)
- Effective: yes (the exclusion still runs)
- What is wrong: The note says "The deliberate `delivery_schema_unconfirmed` safety gate remains excluded". On 2026-08-27 the trigger and worker that produced that reason were retired. What remains are four parked historical orders, which the later migration comment at `20261016120000:782-785` states ("four historical orders are deliberately parked with that reason"). The exclusion is therefore harmless and still needed, but it is no longer a live gate and the word "deliberate" describes a state that ended. The note is point-in-time, so this is a record for the operator, not a defect.
- Evidence: Note line 6 as quoted. Migration line 123: `and sync_blocked_reason is distinct from 'delivery_schema_unconfirmed'`. `20261016120000` lines 782-783: "The delivery_schema_unconfirmed exclusion is load-bearing and is the same one R1 carries: four historical orders are deliberately parked with that reason". The PR 185 test still covers the exclusion (`order_integrity_stranded_health_test.sql`, Case 1).
- How to reproduce or confirm: Read the lines. Whether the four orders are still parked is live state, for Phase 7.
- Impact: None today. If a future code path writes that reason, its orders would be silently excluded from stranded-order health.
- Confidence: confirmed (by reading); the live count of parked orders is unknown.
- Suggested fix: Leave as history; consider a dated note that the reason is retired.
- Live step implied: none.
- Fixed since the pinned commit: no. Unchanged in the current tree.
