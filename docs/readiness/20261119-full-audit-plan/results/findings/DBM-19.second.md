# DBM-19 second read: findings

Package DBM-19: `20260826080000_import_lazywait_addon_groups.sql`, `20260826090000_comp_members.sql`, `20260826100000_comp_order_totals.sql`. Pinned tree: `fe53628` (working copy `auditplan`). Current tree compared: default-branch tip `50a2241` (`auditcur3`).

## Method and independence

- Every line of the three files was read from disk in consecutive ranges (see `coverage/DBM-19.second.tsv`), against PLAN 5.1 and 5.2.
- Dynamic checks ran on throw-away clones of `sma_chain_template` (all dropped afterwards). That template is built from the CURRENT tree, so where a superseded function body from this package was tested, the file's own `create or replace` statements were applied to the clone first. Hand arithmetic for the three worked orders matched the executed results (below).
- Independence: I did not open anything under `results/` except my two files. Two disclosures: (1) I ran one `ls` of `results/` and saw only the top-level names `INTERIM.md`, `coverage`, `cross`; I opened nothing. (2) While checking the current tree for "fixed since", I read migration headers there (`20261019120000_loyalty_points_reservation.sql`, `20261024120000_cash_order_input_match_expired_session_lookup.sql`, `20261124130000_catalog_image_url_checks.sql`) that cite other packages' finding ids. This happened after I had derived S001, S004 and S007 from the code and the executed runs; the ids concern other packages' copies of the same defects.

## Worked orders (PLAN 5.2 money path), this package's `place_order` and `compute_order_snapshot`

Seed: product 32.00, branch delivery fee 15.00, VAT 15 percent (inclusive), 0.10 per point, 1 point per riyal, coupon `SEEDPCT15` at 15 percent. Executed on a clone with this file's functions installed.

| Case | Hand arithmetic | Executed |
| --- | --- | --- |
| Pickup, 2 x 32.00, cash | subtotal 64.00; VAT = 64 - 64/1.15 = 8.35; earn floor(64) = 64 | 64.00 / 8.35 / 64 |
| Delivery, 2 x 32.00 + fee | total 79.00; VAT = 79 - 79/1.15 = 10.30; earn 79 | 79.00 / 10.30 / 79 |
| Pickup, coupon 15 percent + 200 points | discount 9.60; pre-loyalty 54.40; 200 points = 20.00; total 34.40; VAT = 34.40 - 34.40/1.15 = 4.49; earn 34 | 34.40 / 4.49 / 34 |
| Comp member, delivery 2 x 32.00 + coupon + 200 points | coupon and redemption skipped; total zeroed before VAT; comp amount 64 + 15 = 79.00 | total 0.00, VAT 0.00, comp 79.00, paid, `paid_at` set, 0 earned, 0 redeemed, balance unchanged |
| Comp member, snapshot path | same | snapshot total 0.00, VAT 0.00, `comp_discount_amount` 79.00, `is_comped` true |

No arithmetic defect found. The defects below are about what surrounds the arithmetic.

## Recorded fingerprints (PLAN 5.2 last bullet), recomputed from the files

- `place_order` body: `b3d00f382d44`, 20186 chars; `compute_order_snapshot`: `e98d309a9b3a`, 11372; `insert_order_from_snapshot`: `da8c457bade0`, 4911; helper `import_lazywait_addon_groups`: `ed5e10237e45`, 8109; `import_lazywait_catalog`: `8ccdc8cf8230`, 14816. All five match `docs/MIGRATIONS.md` lines 1720 and 5206-5208 (md5 of the text between the dollar quotes).
- The pre-image hashes the headers cite (`58d2b732f11c`, 14387; `8bcc3354ac57`, 17937; `f99ed9f7c3bb`, 10229; `60b753bc57ef`, 4617) match the last prior definitions in `20260824120000`, `20260826070000`, `20260826060000` and `20260824130000`. A diff of old against new bodies shows exactly the edits the headers describe and nothing else.
- No sha256 for these three files is recorded in the documents I searched, so none was compared. File sha256 prefixes at the pinned commit: `aba32e8b9b55`, `53509e5d0eab`, `824153cf6a53`.

### F-DBM-19-S001  insert_order_from_snapshot clamps the points it debits but keeps the discount the snapshot already granted

- Severity: high
- Aspect: Money path; Concurrency and reliability
- Where: `supabase/migrations/20260826100000_comp_order_totals.sql:855-873` (`insert_order_from_snapshot`, object `public.insert_order_from_snapshot`), especially 857 and 866; the snapshot side is `compute_order_snapshot` 718-731, which neither locks the profile nor reserves points. The same clamp is at `20260921120000_loyalty_earn_snapshot_path.sql:197`.
- Effective: yes. This copy ran from 2026-08-26 until `20260921120000` replaced it; that file keeps the same clamp and is the effective definition at the pinned commit.
- What is wrong: the card path prices a cart (redeeming N points, granting `loyalty_discount_amount`) when the checkout session is created, and debits the points only when payment settles. At settlement line 857 reads `v_redeemed := least(v_redeemed, v_bal_start);` against the CURRENT balance, so if the customer spent the same points meanwhile, fewer points (possibly none) are debited, yet the order row keeps the full `loyalty_discount_amount` and `total` that was charged. The discount is therefore granted without the points that pay for it. The function also returns `v_order` read before the line-866 update, so the caller sees the unclamped `loyalty_points_redeemed` while the stored row says otherwise.
- Evidence: line 857 `v_redeemed := least(v_redeemed, v_bal_start);`, line 866 `update public.orders set loyalty_points_redeemed = v_redeemed where id = v_order.id;`, line 875 `return v_order;`. Executed on a clone with this file's functions: balance 200; snapshot redeems 200 points for a 20.00 discount (total 44.00); a cash `place_order` then redeems the same 200 points (20.00 discount); replaying the snapshot through `insert_order_from_snapshot` left two orders both carrying a 20.00 loyalty discount, the second debiting 44 points (the 44 earned at creation by the first order in this version), and the function's returned row said 200 redeemed while the stored row said 44.
- How to reproduce or confirm: clone `sma_chain_template`, apply `20260826100000_comp_order_totals.sql`, give a customer 200 points, enable loyalty and cash, call `compute_order_snapshot(..., 200)`, call `place_order(..., 200)` as that customer, then call `insert_order_from_snapshot(customer, snapshot, 'online', 'paid', null, 'moyasar')` and read `orders` and `loyalty_transactions`. With the later effective definitions (earning deferred) the second debit would be 0 points; I did not execute that variant, so that part is by source reading.
- Impact: one set of points buys the discount twice (cash during an open card checkout, or two card checkouts). Bounded per cycle by balance times the per-point value, and only reachable when online payment is enabled (frozen today, CLAUDE.md section 6). A later cancellation of the card order can also refund points that were never debited.
- Confidence: confirmed on this file's copy by execution; likely for the `20260921120000` copy by source reading.
- Suggested fix: reserve the points at snapshot time, or refuse (or re-price) at settlement when the balance no longer covers the redemption; record what was actually debited and the discount that follows from it.
- Live step implied: a migration redefining the functions (owner-approved apply), no deploy.
- Fixed since the pinned commit: partly. `supabase/migrations/20261019120000_loyalty_points_reservation.sql` (current tree) adds a reservation and a shortfall table; its own header says "WRITTEN, AWAITING APPROVAL. NOT APPLIED", so the live state is unknown to me.

### F-DBM-19-S002  The online path accepts options a branch has closed; the cash path refuses them

- Severity: medium
- Aspect: Money path; Dead and duplicate code (two copies of one rule); Order lifecycle
- Where: `20260826100000_comp_order_totals.sql:670-686` (`compute_order_snapshot` modifier loop) against `:292-304` (`place_order`); also `:613-620` against `:226-234` for the product snooze.
- Effective: yes. `compute_order_snapshot` in `20260924120000_place_order_variant_availability.sql` (the effective definition at the pinned commit) still has zero references to `branch_modifier_availability`; this file's copy additionally lacks the lazy-expiry clause on products (`bpa.snoozed_until is null or bpa.snoozed_until > now()`), which the later copy has.
- What is wrong: the header says the cart is priced in three places and a rule applied to one is a bug. The per-branch modifier closure check exists in `place_order` and not in `compute_order_snapshot`, which prices every online order.
- Evidence: `place_order` 296-303 raises "An option in your cart is not available at the selected branch" for a closed modifier; `compute_order_snapshot` 674-684 only checks `m.is_active` and the product link. Executed on a clone of the chain (current tree): a branch-closed modifier gave `place_order REFUSED: An option in your cart is not available at the selected branch` and `compute_order_snapshot` ACCEPTED, total 32.00. Same result on the clone with this file's functions installed. A search for the setting's table name across all functions in the chain found it only in `place_order` and the snooze/sweeper/health functions.
- How to reproduce or confirm: insert a `branch_modifier_availability` row with `is_available = false` for a seeded modifier, then call both functions with that modifier id.
- Impact: when online payment is on, a customer can pay for an option the branch has switched off; the kitchen receives a ticket it cannot make and the order needs a manual cancel and refund.
- Confidence: confirmed.
- Suggested fix: one shared validation helper used by both functions, or the check copied and a paired test asserting parity.
- Live step implied: a migration redefining `compute_order_snapshot` (owner-approved apply).
- Fixed since the pinned commit: no. `compute_order_snapshot` is unchanged in the current tree (last defined in `20260924120000_place_order_variant_availability.sql`).

### F-DBM-19-S003  The online path does not enforce modifier-group cardinality; the importer in this package creates required groups

- Severity: medium
- Aspect: Money path; Input handling
- Where: `20260826100000_comp_order_totals.sql:670-686` (`compute_order_snapshot`) and `:281-312` (`place_order`); the only enforcement is `assert_order_item_modifier_contract` in `20260810132000_order_modifier_contract.sql:53-55` (`if v_payment_method is distinct from 'cash' then return;`). Related: `20260826080000_import_lazywait_addon_groups.sql:133-139`, which sets `is_required`, `min_select` and `max_select` from Lazywait.
- Effective: yes (the contract function and the effective `compute_order_snapshot` are unchanged at the pinned commit).
- What is wrong: minimum, maximum and duplicate-selection limits are enforced by a deferred trigger for cash orders only. `compute_order_snapshot` checks that each modifier is active and linked to the product, nothing about counts. A comp member whose method resolves to online is in the same position (case 4 of `comp_members_test.sql` exercises exactly that method).
- Evidence: executed on the current-tree clone, online snapshot for the seeded product (one required group, min 1, max 1): no modifier gave total 32.00; three modifiers from the max-1 group gave 34.00; the same priced modifier twice gave 36.00. The identical three-modifier cart through cash `place_order` raised "Too many modifiers selected from one group". A `prosrc ilike` search over the functions in `public` finds `min_select`/`max_select` in exactly two: `assert_order_item_modifier_contract` (reads them) and the importer helper (writes them).
- How to reproduce or confirm: as above, with `app_settings.online_payment_enabled = true`.
- Impact: when online payment is on, a required choice can be omitted (ticket without it) and a "choose one free option" group can yield several free options. Cash is protected, card is not; the client is the only guard.
- Confidence: confirmed.
- Suggested fix: validate cardinality in `compute_order_snapshot` (before payment, where it can still refuse), keeping the post-capture trigger lenient for catalog drift.
- Live step implied: a migration redefining `compute_order_snapshot`.
- Fixed since the pinned commit: no.

### F-DBM-19-S004  place_order replays the first order for a reused idempotency key without comparing the request

- Severity: medium
- Aspect: Concurrency and reliability; Inputs
- Where: `20260826100000_comp_order_totals.sql:126-132` and `:420-424` (`place_order`).
- Effective: yes at the pinned commit (the check is unchanged in every later `place_order`).
- What is wrong: any call with a key the customer already used returns the stored order, whatever branch, items, coupon, points or notes the new call carries.
- Evidence: lines 126-131 `select * into v_existing ... where customer_id = v_customer and idempotency_key = p_idempotency_key; if found then return v_existing;`. Executed: first call, one item, total 32.00; second call with the same key and a different cart (5 of another option) returned the first order's id and total 32.00; the customer still has one order.
- How to reproduce or confirm: call `place_order` twice with the same key and different carts.
- Impact: a customer who edits the cart and retries after a lost response is shown success for the first version. Cash only, so no wrong charge, but the kitchen prepares a different order from the one confirmed.
- Confidence: confirmed on this file's definition.
- Suggested fix: store a fingerprint of the inputs and refuse a mismatch.
- Live step implied: migration (apply).
- Fixed since the pinned commit: yes, in the wrapper, not in `place_order`: `20261024120000_cash_order_input_match_expired_session_lookup.sql` (`place_customer_order`, header lines 1-50, not re-verified by me).

### F-DBM-19-S005  The unique_violation handler in place_order swallows any unique violation and can return an all-null order

- Severity: low
- Aspect: Failure; Correctness
- Where: `20260826100000_comp_order_totals.sql:420-424`.
- Effective: yes (same handler in the current tree, `20261019120000_loyalty_points_reservation.sql:690-694`).
- What is wrong: `exception when unique_violation` is meant for the `(customer_id, idempotency_key)` index. It also catches `orders_order_number_key`. With a null key the follow-up select matches nothing, `v_existing` is a composite of nulls, and the function returns it as if it were an order, with no exception.
- Evidence: lines 420-423 quoted; unique indexes on `orders` in the chain are `orders_pkey`, `orders_order_number_key` and `orders_idempotency_idx` (queried from `pg_indexes`); `set_order_number` takes the number from a sequence, so a collision needs a manual number or a reset sequence. I did not trigger it.
- How to reproduce or confirm: reset `order_number_seq` below an existing number and call with a null key.
- Impact: low and unlikely; the failure would be silent (a null order returned) instead of loud.
- Confidence: likely.
- Suggested fix: re-raise unless the key is not null and the existing row is found.
- Live step implied: migration (apply).
- Fixed since the pinned commit: no.

### F-DBM-19-S006  The importer can attach groups no customer can satisfy, and nothing tells the admin

- Severity: low
- Aspect: Correctness; Failure; Observability
- Where: `20260826080000_import_lazywait_addon_groups.sql:133-139` (limits), `:160-203` (members), `:218-225` (attach); result shape `:263-270`; console `src/components/admin/LazywaitCatalogMapping.tsx` (`runImport`, the success message names products and categories only) and `src/lib/api.ts:288-293` (`LazywaitImportResult` has no `variants` or `addons`).
- Effective: yes (the helper is not redefined in the current tree).
- What is wrong: `modifier_groups` constrains only `min_select >= 0` and `max_select >= 1 or null`. The importer copies Lazywait's numbers without checking `min <= max` or that enough active options exist.
- Evidence: executed on the current-tree clone with three cached groups: `G_BAD` min 2 / max 1, `G_ALLOFF` required with zero active options (its only real add-on inactive, the other missing from the cache), `G_ZEROMAX` max 0 with multi_max 3. All three imported and were attached to the active product: `G_ALLOFF|1|1|t|0`, `G_BAD|2|1|t|1`, `G_ZEROMAX|1||t|1` (id, min, max, required, active options). The result reported `missing_from_cache` 1; the console does not display it.
- How to reproduce or confirm: the fixture in the test file plus those three groups.
- Impact: such a product cannot be ordered (the cash contract needs at least 2 and at most 1, or at least 1 of nothing); the customer finds out at the last step. Depends on Lazywait sending inconsistent data.
- Confidence: confirmed that it is accepted; the Lazywait data shape is unknown.
- Suggested fix: skip or report a group whose limits cannot be met, and surface the helper's counts in the console.
- Live step implied: migration (apply) and an admin console deploy.
- Fixed since the pinned commit: no.

### F-DBM-19-S007  import_lazywait_catalog hides the whole menu when the cache is empty; the helper beside it is guarded

- Severity: low
- Aspect: Failure; Data
- Where: `20260826080000_import_lazywait_addon_groups.sql:545-587` (REPLACE step), against the guard at `:246` in the helper.
- Effective: yes at the pinned commit. The current-tree redefinition (`20261124130000_catalog_image_url_checks.sql:195`) has no such guard either (searched for it by text; the search term was validated against the helper's guard in this file).
- What is wrong: the helper refuses to detach when the cache holds no item ("a failed or partial pull must never be read as Lazywait dropped everything"); the parent function applies the identical reading to variants, products and categories without that check.
- Evidence: executed on the current-tree clone: `lazywait_catalog_items` count 0, then `import_lazywait_catalog()` as admin returned `products.deactivated` 4 and `categories.deactivated` 3; every product and category was inactive afterwards.
- How to reproduce or confirm: call the function as admin against a database whose cache is empty.
- Impact: an administrator who runs Import before a successful pull, or after the cache was cleared, hides the entire customer menu until the next good pull. Admin-only and confirmed by a dialog that does not mention the cache state.
- Confidence: confirmed.
- Suggested fix: refuse when the cache holds no item, as the helper does.
- Live step implied: migration (apply).
- Fixed since the pinned commit: no.

### F-DBM-19-S008  No test pins the importer's wiring or its privileges

- Severity: low
- Aspect: Tests
- Where: `supabase/tests/lazywait_addon_group_import_test.sql` (calls the helper directly), `lazywait_variant_import_test.sql:98,164,174` (calls the parent, never inspects `addons`); source: `20260826080000_import_lazywait_addon_groups.sql:592` and `:275`.
- Effective: yes.
- What is wrong: nothing fails if the parent stops calling the helper, or if the helper becomes callable by clients.
- Evidence: mutation: replaced `v_addons := public.import_lazywait_addon_groups();` with `v_addons := null;` in a clone, then ran `lazywait_addon_group_import_test`, `lazywait_variant_import_test` and `loyalty_item_exclusion_test` (the only suites naming the importers): all three passed. A search of `.ts`, `.mjs`, `.sh` and workflow files for the helper's name found nothing. Neither suite calls `has_function_privilege` on the helper (searched; the same search finds the call in `comp_members_test.sql`, so the term works).
- How to reproduce or confirm: as above.
- Impact: a regression would drop every imported option from the menu, or open an unguarded SECURITY DEFINER writer, with CI green.
- Confidence: confirmed.
- Suggested fix: assert `addons` in the parent's result and the helper's ACL.
- Live step implied: none.
- Fixed since the pinned commit: partly. `20261124130000_catalog_image_url_checks.sql` asserts the call's presence in the function source at apply time only (lines 105 and 640), not in CI.

### F-DBM-19-S009  comp_members keeps only the last toggle's note and actor; concurrent toggles are not serialised

- Severity: low
- Aspect: Truth of comments; Concurrency; Data
- Where: `20260826090000_comp_members.sql:32-33` (comment), `:176-196` (`admin_set_comp_member`).
- Effective: no for this copy (replaced by `20260827100000_comp_members_by_phone.sql`), but the effective 4-argument version still sets `note = nullif(v_reason, '')` and `added_by = auth.uid()` on conflict.
- What is wrong: the header says "`added_by`/`note` are the explanation" for a stamped order; the upsert (189-193) overwrites both on every toggle, so after a deactivation they hold the deactivating admin and reason. The audit table does keep the history. The function reads `v_was` without locking the row, so two admins acting together can both pass and write two audit rows with the same `was_active`/`now_active`.
- Evidence: lines 176-196 quoted; the effective function body (from the chain) contains the same two assignments and no `for update`.
- How to reproduce or confirm: toggle a member twice; read `comp_members.note`. The race I did not execute.
- Impact: small; the audit trail stays authoritative.
- Confidence: likely (race by reading), confirmed (overwrite).
- Suggested fix: lock the membership row first; correct the comment or keep the original adder separately.
- Live step implied: migration (apply).
- Fixed since the pinned commit: no.

### F-DBM-19-S010  comp_order_totals does not check that its dependency is in place

- Severity: low
- Aspect: Migration as a file
- Where: `20260826100000_comp_order_totals.sql:55-505, 507-768, 770-876` (the whole file; it has no verification block).
- Effective: yes.
- What is wrong: all three bodies read `public.comp_members` and write `is_comped` and `comp_discount_amount`, created by `20260826090000_comp_members.sql`. The header says that file comes first. A `plpgsql` body is not name-resolved at creation, so applying this file without that one succeeds and every order then fails at run time. The file also asserts nothing about its own result (hashes, the comp rule, grants preserved).
- Evidence: the file contains only three `create or replace function` statements. `create or replace` keeps the existing ACL, which I confirmed in the chain: `place_order`, `compute_order_snapshot` and `insert_order_from_snapshot` are executable by `service_role` only.
- How to reproduce or confirm: apply the file to a database without `comp_members`, then place an order.
- Impact: only on an out-of-order or partial apply; nothing in the repository enforces the order.
- Confidence: confirmed by reading.
- Suggested fix: a leading block asserting the table and columns, and a trailing block asserting the three bodies.
- Live step implied: none (the file is already applied).
- Fixed since the pinned commit: no.

### F-DBM-19-S011  Identity sequence of comp_member_audit stays open to anon and authenticated

- Severity: info
- Aspect: Access control
- Where: `20260826090000_comp_members.sql:91-110` (`comp_member_audit` created with `generated always as identity`; the `revoke all` at 109 is table-level).
- Effective: yes.
- What is wrong: the project's default privileges grant sequences in `public` to `anon` and `authenticated`; revoking the table does not revoke the sequence.
- Evidence: `has_sequence_privilege` on the chain returns true for USAGE (anon and authenticated) and UPDATE (authenticated) on `comp_member_audit_id_seq`, while the table's only client privilege is SELECT for `authenticated` (from `information_schema.role_table_grants`).
- How to reproduce or confirm: query `has_sequence_privilege('authenticated', 'public.comp_member_audit_id_seq', 'UPDATE')`.
- Impact: none through the REST API as far as I know (`nextval` and `setval` are not exposed as RPCs); I could not test PostgREST locally, so that is unverified. Only a direct SQL connection could burn or move the counter.
- Confidence: suspected harmless.
- Suggested fix: revoke on the sequence in the same statement as the table.
- Live step implied: migration (apply).
- Fixed since the pinned commit: no.
