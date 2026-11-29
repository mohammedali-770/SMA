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

## Reconciliation

Reconciled by the third reader on 2026-11-26. The three files are byte-identical
at the pinned tree and at the current tip `50a2241` (`cmp` on all three: same),
so every "still present" answer for a defect inside them is "yes"; only code in
later migrations differs. Executed on a throw-away clone of
`sma_chain_template` (current-tree chain; dropped afterwards). Nothing was
refuted. One severity pointer is explained below, and two statements inside
findings are corrected.

| id            | made by                                | outcome                                              | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------- | -------------------------------------- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-19-001  | first                                  | confirmed                                            | `20260826090000:125-129` adds `is_comped`, `comp_discount_amount`; the file's `grant` lines (:67, :110, :206, :238, :269) are none on `orders`; `20260724200000:53` revokes table SELECT then grants a column list; fixed by `20260922120000:59`, and on the clone `has_column_privilege('authenticated','public.orders','is_comped','SELECT')` is true. Fixed at the tip: yes                                                                             |
| F-DBM-19-002  | first                                  | confirmed                                            | helper reads only `a.active` (:189, :197); `g.active`, `g.show_online`, `a.show_online` absent while the catalog function uses both flags (:352-353, :407-408, :461); file identical at the tip, so still present                                                                                                                                                                                                                                          |
| F-DBM-19-003  | both (second: S006)                    | confirmed, severity agrees (low)                     | `v_min`/`v_max` copied at :135-139 with no `min <= max` or option-count check; `LazywaitImportResult` (`src/lib/api.ts:289-293`) has no `addons`; both reads executed the same three shapes; present at the tip                                                                                                                                                                                                                                            |
| F-DBM-19-004  | both (second: S001, S002, S005)        | confirmed as a pointer; severity differs, see below  | `:613-620` has no `snoozed_until`, `:670-686` no `branch_modifier_availability`, `:420-423` bare `unique_violation`, `:856-867` clamp; present, the three defects carried by DBM-18                                                                                                                                                                                                                                                                        |
| F-DBM-19-005  | first                                  | confirmed                                            | `:372-377` zeroes `v_total` before `v_vat`; the same two lines remain at `20260924120000:478-479` and `20261019120000:608-609`; no document at the tip states a tax position (searched `docs` for the wording, known positive `docs/OWNER_ACTIONS.md:1360` for "comped")                                                                                                                                                                                   |
| F-DBM-19-006  | first (part b also second: S009)       | confirmed; part (b) corrected, see below             | (a) `:645-648` cites a header that is silent on `begin_checkout_session` (header :1-53 mentions it only as a precedent, :38); (c) `:32-33` against `on delete cascade` at :35; (d) clone lists `comp_members_active_idx` beside `comp_members_profile_uidx`                                                                                                                                                                                                |
| F-DBM-19-007  | first                                  | confirmed                                            | on the clone as an admin, `admin_set_comp_member(<own id>, true, 'self comp', null)` returned `is_active: true`; audit row `target_user_id = changed_by` is true; no self check in `20260827100000:279-412`                                                                                                                                                                                                                                                |
| F-DBM-19-S001 | second (first covers it as F-004)      | confirmed, high retained                             | `:857` `v_redeemed := least(v_redeemed, v_bal_start);` with the snapshot's `loyalty_discount_amount` already written at :796-806; `:866` update does not refresh `v_order`, which :875 returns. Fixed since the pinned commit: yes, `20261019120000_loyalty_points_reservation.sql` (header closes F-DBM-18-001) was applied 2026-11-22 per `docs/MIGRATIONS.md` row 125; a shortfall is now recorded rather than prevented (:80-83)                       |
| F-DBM-19-S002 | second (first covers it as F-004)      | confirmed, medium retained, one claim corrected      | on the clone, a branch-closed modifier: `compute_order_snapshot` priced it (total 13.00 for a 12.00 product plus a 1.00 option); `place_order` refuses at `20261019120000:495-505`. Fixed at the tip: no. Correction: S002 says the later copy has the product lazy-expiry clause; `20260924120000:774-779` has none, as F-DBM-18-002 records, so the snooze half is also still present                                                                    |
| F-DBM-19-S003 | second                                 | confirmed, medium retained                           | clone: cart with no option from a required min 1 / max 1 group priced 12.00; three options from it priced 15.00; `20260810132000:53-55` returns early unless cash. Fixed at the tip: no (reachable only with online payment on, which is frozen)                                                                                                                                                                                                           |
| F-DBM-19-S004 | second                                 | confirmed, medium retained                           | `:126-132` returns the stored order on a key match with no comparison; the mobile cart holds one key for the cart's life (`CartProvider.tsx:31`), so an edited cart retried after a lost reply reuses it. Fixed since: yes, `20261024120000` (`place_customer_order`, header :8, lines :347-348) applied 2026-11-24 per `docs/MIGRATIONS.md` row 129                                                                                                       |
| F-DBM-19-S005 | second (first covers it as F-004)      | confirmed, low                                       | `:420-424` re-selects by key and returns `v_existing` whatever was found; the same handler is at `20261019120000:690-694`. Fixed at the tip: no                                                                                                                                                                                                                                                                                                            |
| F-DBM-19-S006 | second (first: F-003)                  | confirmed, low                                       | see F-003                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| F-DBM-19-S007 | second                                 | confirmed server-side; effect narrowed, low retained | `:555-587` deactivates every product and category outside the cache with no empty-cache guard (the helper has one at :246); clone: `import_lazywait_catalog()` on an empty cache returned products 4 and categories 3 deactivated, 0 active afterwards. Narrowing: the console disables Import when its loaded cache has no rows (`LazywaitCatalogMapping.tsx:236`), so the harm needs a direct call, a stale screen or a cache holding only non-item rows |
| F-DBM-19-S008 | second                                 | confirmed, low                                       | no suite calls the parent and reads `addons`, none checks the helper's ACL; the only suite reading the parent's source checks `earns_loyalty_points` (`loyalty_item_exclusion_test.sql:370-381`); the apply-time check at `20261124130000:105` is not in CI                                                                                                                                                                                                |
| F-DBM-19-S009 | both (second: S009; first: F-006 b, c) | confirmed; stands under its own id                   | `:176-196` unlocked read then upsert overwriting `note` and `added_by`. Executed on the clone against the effective function: two sessions deactivating one existing member both succeeded and wrote two `true to false` audit rows (ids 3 and 4). Fixed at the tip: no                                                                                                                                                                                    |
| F-DBM-19-S010 | second                                 | confirmed, low                                       | `20260826100000` holds three `create or replace function` statements and no top-level `do` block (the other two files have none either); the bodies read `comp_members` and the new `orders` columns                                                                                                                                                                                                                                                       |
| F-DBM-19-S011 | second                                 | confirmed, info                                      | clone: `has_sequence_privilege('anon', 'public.comp_member_audit_id_seq', 'USAGE')` true and `('authenticated', ..., 'UPDATE')` true; table SELECT only for `authenticated`                                                                                                                                                                                                                                                                                |

Disagreements, in detail.

1. F-004 against S001, S002 and S005. The first read recorded the three
   money-path defects as one info pointer to F-DBM-18-001, -002 and -003; the
   second read stated each in full. The severities of the underlying defects are
   the DBM-18 ones (high, medium, low) and are carried by S001, S002 and S005,
   which stand under those ids. F-004 stays info because it is only a pointer.
2. F-006 part (b). It says the effective `admin_set_comp_member` "fails the
   second caller" and is "confirmed safe". That holds only for a first-time add
   (the partial unique index at `20260827100000:92-93` stops the second
   insert). For an existing member the update path takes no lock before reading
   `was_active`, and the clone run above wrote two audit rows. S009 is right
   and stands; the "safe" wording in F-006 is withdrawn, its severity (low)
   unchanged.
3. S002's remark that the later `compute_order_snapshot` has the product
   lazy-expiry clause is wrong (see the table); the finding itself stands.
4. S001's "fixed since" says the live state of the reservation file is unknown;
   `docs/MIGRATIONS.md` row 125 records it applied on 2026-11-22.

Real findings the first read lacked, which stand under their F-DBM-19-S ids: S001
(high, fixed at the tip), S002, S003, S004 (fixed), S005, S007, S008, S009,
S010 and S011. Findings the second read lacked: F-001 (the missing column
grant on `orders`, the one customer-facing outage in the package), F-002 (the
importer ignoring the active and show-online flags), F-005 (VAT on comped
orders) and F-007 (self-comp).

What this says about the package: the two reads agree on the arithmetic (every
worked order matched hand figures in both) and disagree on what sits around it.
The first read found the changes this file made to its neighbours and to
policy (a missed grant, a flag the importer skips, tax and self-approval); the
second found where this file copies a rule that lives elsewhere (cash against
online, snapshot against settlement, idempotency, importer against its console).
Neither alone was enough. The high finding is the second read's, and it comes
from a defect the first read had only cross-referenced.
