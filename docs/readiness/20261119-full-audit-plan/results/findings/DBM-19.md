# DBM-19 findings

Package: `20260826080000_import_lazywait_addon_groups`,
`20260826090000_comp_members` and `20260826100000_comp_order_totals`. Read in
full, line 1 to the last, from the pinned working copy. Executed on two local
databases cloned from `sma_chain_template`: `audit_dbm_19_2` (the whole chain,
for the effective importer and the effective comp tables) and
`audit_dbm_19_1` (the chain with `20260826100000` re-applied on top, to run
the superseded money-path bodies as written). Both were dropped afterwards.

The two importer functions are effective (no later definition). The three
comp RPCs are superseded by `20260827100000`, and the three money-path
functions by `20260924120000` and `20260921120000`; the comp behaviour they
introduce survives unchanged in substance in the effective bodies. Worked
orders, fingerprints and access probes are in
`results/notes/schema-state/DBM-19.md`; every worked order matched the hand
arithmetic and every recorded hash recomputed.

No critical or high finding.

### F-DBM-19-001 The comp columns were added to orders without the customer column grant, breaking every customer order read for three weeks
- Severity: medium
- Aspect: authorization, failure, tests
- Where: supabase/migrations/20260826090000_comp_members.sql:125-129 (`alter table public.orders add column ... is_comped`, `... comp_discount_amount`); the allowlist it had to extend is supabase/migrations/20260724200000_order_read_contracts.sql:53-68; fixed by supabase/migrations/20260922120000_orders_comp_columns_customer_grant.sql:59.
- Effective: no
- What is wrong: since 20260724200000, `authenticated` holds a column-level SELECT allowlist on `public.orders` rather than a table grant, so a new column is not readable by customers until it is granted. This file adds two columns and grants neither, while the client read contract asked for both from the same day. PostgREST refuses the whole query when one requested column is not granted. The same lesson had already been applied once, five days earlier, for `orders.notes` (20260821170000_order_item_notes.sql:67-80), and this file's own header (20260826090000:55-66) discusses column grants for `comp_members` without applying the rule to `orders`.
- Evidence: 20260724200000:53 `revoke select on public.orders from authenticated;` then :59-68 `grant select ( id, status, ... refund_state ) on public.orders to authenticated;`. 20260826090000:125-129 adds the columns and the file contains no `grant` on `orders` (`grep -n "grant" 20260826090000_comp_members.sql` → statements at :67, :110, :206, :238, :269 and comments at :63, :66, :70; none on `orders`). On `audit_dbm_19_1`, with the later fix revoked inside a transaction (`revoke select (is_comped, comp_discount_amount) on public.orders from authenticated`), as `authenticated`: `select id, total from public.orders` succeeds; `select id, is_comped, comp_discount_amount from public.orders` → `ERROR: permission denied for table orders`. The fix's header (20260922120000:3-5) records the live outage: "My Orders" and the receipt failed "for every client built after 2026-08-26".
- How to reproduce or confirm: clone the template; in a transaction revoke the two column grants from `authenticated`, `set local role authenticated`, and run both selects above.
- Impact: every customer on the web build and on any binary built after 2026-08-26 could not list orders or see a receipt until 2026-09-16. No data exposure; the failure was closed, not open.
- Confidence: confirmed (executed locally; the live outage is recorded by the fix's header and docs/MIGRATIONS.md row 96).
- Suggested fix: already fixed. Directionally, a test or CI check that every `orders` column named in the client's `CUSTOMER_ORDER_SELECT` is selectable by `authenticated` would catch the next column added the same way.
- Live step implied: none (fix applied 2026-09-16 per docs/MIGRATIONS.md row 96).

### F-DBM-19-002 The add-on importer ignores Lazywait's active and show-online flags for groups, and show-online for add-ons
- Severity: low
- Aspect: correctness, inputs, truth of comments
- Where: supabase/migrations/20260826080000_import_lazywait_addon_groups.sql:123-156 (group loop and upsert, `public.import_lazywait_addon_groups`), :189 and :197 (`is_active = coalesce(a.active, true)`), :218-225 (link insert).
- Effective: yes
- What is wrong: every other entity the importer handles is visible only when Lazywait says both `active` and `show_online` (categories :352-353, items :407-409, price tiers :460-461). The add-on path reads neither flag on the group and only `active` on the add-on. A group switched off in Lazywait, or hidden from online ordering, is still imported, keeps its options active, and is attached to every product whose item lists it; an add-on marked not-for-online is offered in the app. If such a group is required (`min_selection >= 1`), customers are made to choose from options the restaurant has withdrawn. The parser stores both flags for every entity (`supabase/functions/_shared/lazywaitCatalog.ts:297`, `active: pickBool(raw, ['active', 'is_active'])`), so the data is there.
- Evidence: on `audit_dbm_19_2`, a cached item listing groups G1-G4, with G2 `active=false, show_online=false` and add-on A1 `active=true, show_online=false`, then `import_lazywait_catalog()` as admin: G2 created, its modifier A1 `is_active = t`, and `product_modifier_groups` holds G2 → Burger; A1 also `is_active = t` in G1. No line of the function reads `g.active`, `g.show_online` or `a.show_online` (`grep -n "show_online\|\.active" 20260826080000_import_lazywait_addon_groups.sql` → :189 and :197, both `a.active`, in this function; :352-353, :407-408 and :461 in the catalog function, which are the known positive). `supabase/tests/lazywait_addon_group_import_test.sql` has no case with an inactive group or a hidden add-on.
- How to reproduce or confirm: clone the template, seed `lazywait_catalog_items` as above, run `import_lazywait_catalog()` with `test.is_admin = 'true'`, and read `modifier_groups`, `modifiers` and `product_modifier_groups`.
- Impact: customers see and can order options the restaurant withdrew from online ordering; what the POS does with an inactive add-on on a ticket was not checked (unknown). Depends on the restaurant using these flags in Lazywait.
- Confidence: confirmed for the importer's behaviour (executed); the POS effect is unknown.
- Suggested fix: apply the same `active and show_online` rule to groups (skip or detach the group, deactivate its options) and to add-ons, and add suite cases for both.
- Live step implied: a migration apply, then a catalog import.

### F-DBM-19-003 The importer accepts group shapes no order can satisfy, leaving an orderable-looking product that every checkout refuses
- Severity: low
- Aspect: correctness, inputs, failure
- Where: supabase/migrations/20260826080000_import_lazywait_addon_groups.sql:135-139 (`v_min`, `v_max`, `v_required`), :160-172 (missing add-ons skipped), :218-225 (link insert), all in `public.import_lazywait_addon_groups`.
- Effective: yes
- What is wrong: the group is imported and attached whatever its shape. A required group (`min_selection >= 1`) whose add-ons are all missing from the cache ends up with zero options, and a group with `min_selection` above `max_selection` can never be satisfied; in both cases the product stays active on the menu while the modifier-contract trigger refuses every order of it. The only signal is the `missing_from_cache` count in the RPC result, which the console's result type does not declare (`src/lib/api.ts:289-293`). Separately, `coalesce(g.max_selection, g.multi_max, 0)` at :138 lets an explicit `max_selection = 0` hide a positive `multi_max`, so the "alternate spelling" is ignored and the group is uncapped.
- Evidence: on `audit_dbm_19_2`, item I1 listing only G3 (`min_selection 1`, `addons_ids ["AX"]`, AX absent from the cache): import result `missing_from_cache: 1`, G3 `is_required = t` with 0 active options, linked to Burger; with the product active and `set constraints all immediate`, `place_order(... Burger x1, 'cash')` → `ERROR: Required modifier selection is missing or below minimum`. Item listing only G4 (`min 2, max 1`, two options): with no option and with both options selected, the same refusal. G1 with `max_selection 0, multi_max 3` imported with `max_select` null.
- How to reproduce or confirm: seed the cache as above in a rolled-back transaction, run the import as admin, activate the product and call `place_order` after `set constraints all immediate`.
- Impact: a product silently becomes unorderable after an import until an admin notices and edits the group. No money effect.
- Confidence: confirmed (executed locally). Whether Lazywait ever sends these shapes is unknown.
- Suggested fix: refuse or detach a group with `min_select > max_select` or with fewer active options than `min_select`, report it in the result, and surface the add-on counts in the console.
- Live step implied: a migration apply; a console change for the counts.

### F-DBM-19-004 The three money-path bodies re-emit F-DBM-18-001, -002 and -003 unchanged
- Severity: info
- Aspect: money path parity, failure, truth of comments
- Where: supabase/migrations/20260826100000_comp_order_totals.sql:613-620 and :670-686 (`compute_order_snapshot`: product check without `snoozed_until`, no `branch_modifier_availability` check) against :226-234 and :296-304 (`place_order`); :420-423 (`place_order` unique-violation handler); :856-867 (`insert_order_from_snapshot` loyalty clamp and conditional correction).
- Effective: yes (carried into 20260924120000 and 20260921120000, as F-DBM-18-001 to -003 record)
- What is wrong: this file regenerated all three bodies from their predecessors and changed only the comp lines (confirmed by body diff), so the defects recorded in DBM-18 pass through. Its comment at :622-627 repeats that "the online path MUST agree with the cash path"; the two still differ on option availability and expired snoozes. Recorded here so the units in this file point at a finding; the analysis and evidence are in F-DBM-18-001, F-DBM-18-002 and F-DBM-18-003.
- Evidence: body diffs in `results/notes/schema-state/DBM-19.md`; `compute_order_snapshot` in this file contains no `branch_modifier_availability` (`grep -n branch_modifier_availability 20260826100000_comp_order_totals.sql` → :297 only, inside `place_order`; known positive).
- How to reproduce or confirm: see F-DBM-18-001 to -003.
- Impact: as stated there. Comped customers are not affected by the loyalty half (loyalty is skipped for them).
- Confidence: confirmed (by diff; the behaviour is confirmed in DBM-18).
- Suggested fix: as in F-DBM-18-001 to -003.
- Live step implied: as there.

### F-DBM-19-005 A comped order records zero VAT; whether a free supply to staff, family and investors is VAT-free in Saudi Arabia is not established
- Severity: info
- Aspect: money, data
- Where: supabase/migrations/20260826100000_comp_order_totals.sql:372-377 (`place_order`), :739-743 (`compute_order_snapshot`).
- Effective: yes (same ordering in 20260924120000:477 and :946)
- What is wrong: the comp zeroes `v_total` before VAT is derived, so the order carries `vat_amount = 0.00` and only `comp_discount_amount` (the VAT-inclusive value) records what was given away. Saudi VAT rules treat some supplies made without consideration as deemed supplies on which output VAT is due; the code and its documents treat "free" as "no VAT" without citing a tax position. This is a question for the owner's accountant, not a code defect that can be confirmed here.
- Evidence: :368-377 "THE COMP. Zeroed here, BEFORE the VAT line ... makes VAT fall out at 0"; worked order Ck on `audit_dbm_19_1`: `vat_amount 0.00`, `comp_discount_amount 66.73`. No document in the tree states the tax treatment (`grep -rni "deemed suppl" docs/` → only this results file; known positive: `grep -rn "VAT" docs/` finds VAT text, e.g. docs/MIGRATIONS.md:1722).
- How to reproduce or confirm: ask the accountant; the data needed (comp value per order) is already stored.
- Impact: if output VAT is due on comped orders, reports built from `vat_amount` understate it. The comp feature has no cap (20260826090000:21-26).
- Confidence: suspected; settled by a tax opinion.
- Suggested fix: record the accountant's position; if VAT is due, report it from `comp_discount_amount` rather than changing the order arithmetic.
- Live step implied: an owner decision.

### F-DBM-19-006 Comments and mirror claims that the code does not meet
- Severity: low
- Aspect: truth of comments, concurrency, dead code
- Where: supabase/migrations/20260826100000_comp_order_totals.sql:645-648; supabase/migrations/20260826090000_comp_members.sql:137-139 and :174-196 (`public.admin_set_comp_member`), :32-35, :44-45.
- Effective: yes (parts a, c and d are in force; part b's function, `admin_set_comp_member(uuid, boolean, text)`, was dropped by 20260827100000:277)
- What is wrong: (a) `compute_order_snapshot`'s comment says the missed tier fallback "has not bitten anyone only because begin_checkout_session refuses ... see the header of this migration"; this file's header (:1-53) says nothing about `begin_checkout_session` refusing, the sentence having been copied from 20260826060000. (b) "Mirrors admin_set_user_role" (:137-139), but `admin_set_user_role` takes `pg_advisory_xact_lock` and `select ... for update` on the target (20260810140000), while this function reads `comp_members.is_active` with a plain select (:176) and decides on it; two concurrent activations of one customer would both pass the `v_was = p_active` check and both write a `false → true` audit row, the second upserting over the first. Not executed: this 3-argument body cannot run against the current table, whose `profile_id` unique index is partial (20260827100000:92-93). The effective version fails the second caller on that index instead (measured: one audit row, second session `duplicate key value violates unique constraint "comp_members_profile_uidx"`). (c) "Deactivated, never deleted" (:32-33) while `profile_id ... on delete cascade` (:35) deletes the row with the profile, and the erasure function deletes it explicitly (20260919120000:97); the audit row survives with `target_user_id` set null. (d) `comp_members_active_idx` on `(profile_id) where is_active` (:44-45) duplicates the primary key's lookup, and later `comp_members_profile_uidx`; it is still present on the clone.
- Evidence: quotes above; `select indexname from pg_indexes where tablename = 'comp_members'` on `audit_dbm_19_2` lists both `comp_members_active_idx` and `comp_members_profile_uidx`.
- How to reproduce or confirm: read the cited lines; for (b) on the effective version, two sessions calling `admin_set_comp_member` for one customer, the first holding its transaction open.
- Impact: misleading comments for the next editor; a duplicate audit row possible for one day under a race; one redundant index write per membership change.
- Confidence: confirmed for (a), (c), (d); likely for (b) on the superseded body (by reading), confirmed safe on the effective one.
- Suggested fix: correct the comments when these functions are next touched; drop the redundant index.
- Live step implied: a migration apply for the index; none for comments.

### F-DBM-19-007 An administrator can comp their own customer account with no second approval
- Severity: info
- Aspect: authorization, money
- Where: supabase/migrations/20260826090000_comp_members.sql:155-196 (`public.admin_set_comp_member`); effective 20260827100000:279-412.
- Effective: yes
- What is wrong: the only gate is `is_admin()` (role and AAL2). The target may be any profile, including the caller: neither version refuses `p_user_id = auth.uid()`; in the effective body `auth.uid()` appears only in the writes at 20260827100000:382, :390 and :399. One admin can therefore grant themselves unlimited free orders, and the audit row records it with `changed_by` equal to the target.
- Evidence: the gate at 20260826090000:155-157 and no self check in either body. On `audit_dbm_19_2`, as an admin, `admin_set_comp_member(<own id>, true, 'self comp')` returned `is_active: true, was_active: false`, and the audit row has `target_user_id = changed_by` (true). The header (20260826090000:21-26) accepts that "One wrongly-added member is unlimited free food".
- How to reproduce or confirm: as above, in a rolled-back transaction with `test.is_admin = 'true'`.
- Impact: none beyond the trust already placed in admins, who can change roles and settings; recorded because the feature has no cap and the reviewer of the audit is the same population.
- Confidence: confirmed (executed locally on the effective function).
- Suggested fix: an owner decision: refuse self-comp, or surface self-changes in the alert digest.
- Live step implied: an owner decision.
