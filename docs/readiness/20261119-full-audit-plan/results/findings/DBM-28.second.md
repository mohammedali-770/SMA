# DBM-28 second read: findings

Package DBM-28 is one file, `supabase/migrations/20260924120000_place_order_variant_availability.sql` (1110 lines, blob 4234221d0b17, sha256 53c433d9cf82). This is the independent second read. Lenses: PLAN 5.1 on every line and 5.2.

Independence note: I did not open any results file for DBM-28. By accident, a recorded-fingerprint grep over `docs/` also printed single lines from two other packages' result notes (`results/notes/schema-state/DBM-26.md` and `results/findings/DBM-14.md`). Neither concerns DBM-28's findings and none of my findings use them. `ls results/coverage` also showed that a `DBM-28.tsv` exists; I did not open it.

Method: every line read from disk; both function bodies extracted and hashed; a clone of the chain template (`audit_dbm_28_sec1`, dropped at the end) used to re-apply the file twice, run `supabase/tests/branch_variant_availability_test.sql`, run mutants and run probes. All probe transactions were rolled back.

Verified true (no finding):

- The file's blob and sha256 prefix match `ledger.tsv` and the `docs/MIGRATIONS.md` row 98 record (`53c433d9cf82`).
- The extracted bodies hash to the header's figures: `place_order` prosrc md5 33468a7638e0, 26288 chars; `compute_order_snapshot` prosrc md5 ca2c2a1c3a24, 16859 chars. Their pre-images (the bodies from `20260918120000` and `20260910120000`) hash to 1c854febfa23 (24827 chars) and 52490fe4d9b6 (15398 chars). A line diff of old against new is one hunk of +26 lines and 0 removed in each, and the anchor occurs once in each body.
- `md5(pg_get_functiondef)` after apply is 12b6816d256c / 22e2d4293545, the pair CLAUDE.md records as the post-apply baseline.
- Re-applying the file twice succeeds (idempotent). Afterwards `anon` and `authenticated` cannot execute either function and `service_role` can.
- The paired suite passes (8 cases).
- Worked orders recomputed by hand and matched by `place_order` and `compute_order_snapshot` (cash, VAT 15 percent inclusive, 1 point per riyal, 0.10 riyal per point, pickup-only loyalty on):
  1. Pickup, Large 41.00 plus Volcano 2.00, x2: subtotal 86.00; VAT 86 - 86/1.15 = 11.2174, rounds to 11.22; earned 86; payment pending. Both functions match.
  2. Delivery, 2 x 32.00 with fee 15.00 and 300 points requested: total 79.00; VAT 10.30; earned 0 and redeemed 0 because loyalty is pickup-only. Both match.
  3. Pickup, Small 27.00 + 32.00 = 59.00, coupon 15 percent (8.85), 300 points of a 500 balance (30.00): total 20.15; VAT 2.63; earn base 59 - 38.85 = 20.15, so 20 points. `place_order` matched. The snapshot, run afterwards, saw the already-debited balance of 200 and returned total 30.15, VAT 3.93, 30 points redeemed 200, which equals the hand figure for a 200 balance.
  4. Comp member, same cart plus coupon plus points: total 0.00, VAT 0.00, earned 0, redeemed 0, payment paid. Both match.

### F-DBM-28-S001 compute_order_snapshot never checks per-branch modifier availability, so a closed option can be sold on the card path

- Severity: medium
- Aspect: correctness, parity of the two order-creating paths, availability, access to the money path
- Where: `supabase/migrations/20260924120000_place_order_variant_availability.sql:857-873` (modifier loop in `public.compute_order_snapshot`), against `:381-389` (the check in `public.place_order`).
- Effective: yes. `compute_order_snapshot` is last defined in this file, both in the pinned tree and in the current tree.
- What is wrong: `place_order` refuses a modifier closed at the branch through `branch_modifier_availability`. The snapshot function, which prices every card checkout, resolves a modifier only by `m.is_active` and group membership and has no availability read. The header (`:35-41`) admits the asymmetry as pre-existing and declines to widen it, while the same header claims the order path "refuse[s] ... a closed modifier".
- Evidence: `:861-867` reads `from public.modifiers m join public.product_modifier_groups pmg ... where m.id = v_mod_id and m.is_active and pmg.product_id = v_product.id; if not found then raise ... 'An invalid modifier was supplied for a product'`. There is no `branch_modifier_availability` reference between `:857` and `:873`. The file references that table once, at `:382`. Local probe on the chain clone with the migration's bodies installed: modifier 80..03 closed untimed at branch 1, same cart. `place_order` returned `P0001 An option in your cart is not available at the selected branch`; `compute_order_snapshot` returned `ok`.
- How to reproduce or confirm: clone the chain template, re-apply this file, insert a `branch_modifier_availability` row with `is_available = false` for a modifier of a product, then call both functions as `service_role` with a cart naming that modifier.
- Impact: once card payment is on (`app_settings.online_payment_enabled`; `place_customer_order` refuses `online`, so every card order goes through the snapshot), a customer can pay for an option the cashier has closed as out of stock. The order then reaches the kitchen with an option it cannot make. The mobile app's pre-check (`CheckoutScreen.tsx:726-743`) lowers the chance but the client is not the authority. Cash orders are unaffected.
- Confidence: confirmed (local probe).
- Suggested fix: add the same `branch_modifier_availability` read, with lazy expiry, to the snapshot's modifier loop, and add a test for it.
- Live step implied: a new migration, a Production apply after owner approval (section 5 of CLAUDE.md). No deploy.
- Fixed since the pinned commit: no. `supabase/migrations/20260924120000_place_order_variant_availability.sql:857-873` in the current tree is identical, and no later migration redefines `compute_order_snapshot`.

### F-DBM-28-S002 compute_order_snapshot's product check has no lazy expiry, unlike place_order and unlike its own new tier check

- Severity: low
- Aspect: correctness, truth of comments, parity
- Where: `supabase/migrations/20260924120000_place_order_variant_availability.sql:774-781` against `:285-291`; comment at `:833-836`.
- Effective: yes (same function, still last defined here in the current tree).
- What is wrong: `place_order` ignores a product snooze whose `snoozed_until` has passed (`and (bpa.snoozed_until is null or bpa.snoozed_until > now())`). The snapshot checks only `bpa.is_available = false`. The tier check this file adds to the snapshot does use lazy expiry, and its comment (`:835-836`) says "Same lazy-expiry rule as products and modifiers", which is not true inside this function (products have no lazy expiry and modifiers have no check).
- Evidence: `:778-779` reads `and bpa.product_id = v_product.id and bpa.is_available = false`, then `) then raise ... 'A product in your cart is not available at the selected branch'`. Probe: product a0..01 snoozed with `snoozed_until = now() - 5 minutes`. `place_order` returned `ok`; `compute_order_snapshot` returned `P0001 A product in your cart is not available at the selected branch`.
- How to reproduce or confirm: as in S001, with a product row in `branch_product_availability` whose timer has lapsed.
- Impact: a card customer is refused for an item that is back, until the sweeper reopens it (the file says up to one tick). Cash customers are not. It fails in the safe direction, so the harm is a lost sale and an unexplained error, not a wrong charge.
- Confidence: confirmed (local probe).
- Suggested fix: use the same predicate as `place_order` at `:774-781`, and correct the comment at `:835`.
- Live step implied: a new migration and apply (owner approval).
- Fixed since the pinned commit: no. Identical at the same lines in the current tree.

### F-DBM-28-S003 Nothing pins the branch scope of the new tier check; a mutant that drops it survives the file's own verification and the paired suite

- Severity: medium
- Aspect: tests, money path, concurrency of branches
- Where: `supabase/migrations/20260924120000_place_order_variant_availability.sql:354-359` and `:845-850` (the `exists` blocks); verification `:1044-1066`; `supabase/tests/branch_variant_availability_test.sql:157-171` and `:246-256`.
- Effective: yes (the code runs; the gap is in the tests).
- What is wrong: the verification block asserts that the table name appears once (`:1047-1052`), that the refusal text is present (`:1055-1058`) and that the lazy-expiry clause is present (`:1063-1066`). It never asserts the `bva.branch_id = p_branch_id` or `bva.variant_id = v_variant.id` predicates. The suite closes a tier at branch 1 only and orders at branch 1 only, so it cannot tell a branch-scoped check from a global one. The snapshot's fallback arm (a cart naming no tier) and the snapshot's lazy-expiry clause also have no test; Case 5 (`:246-256`) uses a named tier with a future timer only.
- Evidence: mutant built with `sed 's/where bva.branch_id = p_branch_id/where true/'` (two lines changed, shown by diff at `:355` and `:846`). Result on the clone: the migration applied with exit 0 including its verification block, and all 8 suite cases printed OK. With that defect, a size closed at one branch would be refused at every branch.
- How to reproduce or confirm: the sed command above on a copy of the file, apply the copy to a clone of the chain template, then run the suite file with `psql -f`.
- Impact: a regression in the one predicate that scopes a closure to a branch would pass CI and the Production apply, and would switch a size off chain-wide the first time any branch closed it. That is a missing test on a money-path access rule (PLAN 3.3, medium).
- Confidence: confirmed (mutant run).
- Suggested fix: add a suite case that closes a tier at branch 2 and orders at branch 1 through both functions, plus a snapshot case for the fallback arm and a lapsed timer; add statement-shaped assertions for the two predicates to the verification block.
- Live step implied: none for tests. A source-level assertion would need a new migration only if it is meant to run in Production.
- Fixed since the pinned commit: no. `supabase/tests/branch_variant_availability_test.sql` is byte-identical in the current tree and no other suite references the table except `health_card_variant_coverage_test.sql`.

### F-DBM-28-S004 The precondition guard on the sweeper cannot fail when the sweeper is missing, and the self-verification never executes or name-resolves the new reads

- Severity: low
- Aspect: failure, tests, migration as a file
- Where: `supabase/migrations/20260924120000_place_order_variant_availability.sql:94-98` (guard) and `:1015-1110` (verification block); columns `bva.branch_id`, `bva.variant_id`, `bva.is_available`, `bva.snoozed_until` used at `:354-358` and `:845-849`.
- Effective: yes on every chain build or re-apply. The Production run already happened (row 98 of `docs/MIGRATIONS.md`).
- What is wrong: (a) `if position('branch_variant_availability' in (select p.prosrc ... where p.proname='branch_availability_sweep')) = 0 then raise` is a NULL comparison. If the function does not exist, the scalar subquery is NULL, `position` returns NULL, `NULL = 0` is NULL and the `if` does not raise. The guard that says "the sweeper must already reopen tiers" therefore passes when there is no sweeper at all. (b) The verification block reads function text with `position`/`replace` only. It does not call either function, and the first block checks the existence of the table and of columns on other tables, not the four columns of `branch_variant_availability` that the new bodies name. A plpgsql body is not name-resolved at creation (PLAN 3.2).
- Evidence: query on the clone: `position('x' in (select prosrc ... proname='no_such_sweep'))=0` is NULL (`absent_is_null = t`), while with the real sweeper and a term it lacks the same expression is true (positive control `t`) and with the real term the value is 2431. Mutant `sed 's/and bva.is_available = false/and bva.is_availible = false/'` applied with exit 0 and its verification block passed; the suite then failed at Case 1 with `42703`.
- How to reproduce or confirm: the SQL above and the sed mutant, on a clone.
- Impact: the file relies on CI's suite and on a manual post-apply call, not on its own block, to catch a misspelled column. A misspelling would apply cleanly and raise `42703` on the first order that has a tier, which is every product. Low because the suite does catch it and the file was verified live when applied.
- Confidence: confirmed.
- Suggested fix: wrap the sweeper guard in `coalesce(... , 0) = 0` (or `is not distinct from`), assert the four columns through `information_schema` in the precondition block, and have the verification call each function once in a rolled-back probe where a probe is affordable.
- Live step implied: none for the already-applied file; applies only to future files of this shape.
- Fixed since the pinned commit: no. The file is byte-identical in the current tree.

### F-DBM-28-S005 place_order swallows any unique violation on the order insert and returns an all-null row

- Severity: low
- Aspect: failure, correctness
- Where: `supabase/migrations/20260924120000_place_order_variant_availability.sql:560-563`.
- Effective: yes in the pinned tree. In the current tree the same handler is at `supabase/migrations/20261019120000_loyalty_points_reservation.sql:690-693`.
- What is wrong: `exception when unique_violation then select * into v_existing from public.orders where customer_id = v_customer and idempotency_key = p_idempotency_key; return v_existing;` assumes the violation was the idempotency index. `orders` has two other unique indexes (`orders_pkey` and `orders_order_number_key`). If the violation came from one of them, or the key is null, the select finds nothing and `v_existing` is a row of NULLs, which is returned as if it were the order.
- Evidence: probe on the clone: after one `place_order`, `setval` rewound `order_number_seq` by one and `place_order` was called again with a null key. It returned a row where `id is null` and `order_number = NULL`, with no error. The wrapper `place_customer_order` builds its jsonb from the returned row without a null check, so a caller with no idempotency key would receive a success shaped answer with a null id.
- How to reproduce or confirm: the probe above (sequence rewind is a stand-in for any collision).
- Impact: reachable only if an order number collides (sequence reset, restore, or manual row), which is unlikely today. If it happens a customer sees success for an order that does not exist and nothing is written, and nothing is logged.
- Confidence: confirmed that the code path returns a null row; the trigger condition is rare.
- Suggested fix: re-raise unless a row was found (`if not found then raise; end if;`), and keep the replay only for the idempotency index.
- Live step implied: a new migration and apply (owner approval); no deploy.
- Fixed since the pinned commit: no (same handler at `20261019120000_loyalty_points_reservation.sql:690-693`).

### F-DBM-28-S006 place_order replays the existing order for the same idempotency key without looking at what this call asks for

- Severity: medium
- Aspect: idempotency, correctness, money path
- Where: `supabase/migrations/20260924120000_place_order_variant_availability.sql:185-191` and `:560-563`.
- Effective: yes in the pinned tree, where nothing in the caller compares inputs. In the current tree the wrapper is the guard.
- What is wrong: `select * into v_existing from public.orders where customer_id = v_customer and idempotency_key = p_idempotency_key; if found then return v_existing; end if;` returns the earlier order whatever branch, order type, address, coupon, notes or points this call carries. The mobile cart key rotates only when the cart contents change (`apps/mobile/src/features/checkout/CheckoutScreen.tsx:670`), so a customer whose first response was lost and who then changes address, branch, order type or coupon and resubmits is told "done" for the old order.
- Evidence: the lines above. In the pinned tree `rg order_input_fingerprints supabase/migrations` finds no file; in the current tree it is created by `20261024120000_cash_order_input_match_expired_session_lookup.sql`, whose header (`:4-19`) describes this exact defect as F-D1-001.
- How to reproduce or confirm: place a cash order with key K, then call again with key K and a different address or branch; the first order is returned with no error. I did not run this probe; it follows from the quoted lines and from the later fix's own description.
- Impact: the customer believes the changed order was placed; the kitchen holds the old one (wrong branch or address for delivery). Cash only, and only after a retry with changed inputs.
- Confidence: likely (read and corroborated by the later fix; not executed).
- Suggested fix: compare a stored input fingerprint before replaying, as the current wrapper now does.
- Live step implied: none further; the fix is already a migration (`20261024120000`) whose apply state I cannot see from here.
- Fixed since the pinned commit: yes for customers who go through `place_customer_order` (`20261024120000_cash_order_input_match_expired_session_lookup.sql`, fingerprint compare under the per-customer lock). `place_order` itself is still input-blind at `20261019120000_loyalty_points_reservation.sql:690-693`, which is acceptable only because the function is service_role-only.

### F-DBM-28-S007 A comment in compute_order_snapshot points at a header that does not say what it claims

- Severity: low
- Aspect: truth of comments
- Where: `supabase/migrations/20260924120000_place_order_variant_availability.sql:804-809`.
- Effective: no (a comment).
- What is wrong: the comment says the missing-tier arm "has not bitten anyone only because begin_checkout_session refuses on app_settings.online_payment_enabled before it ever gets here — see the header of this migration." This migration's header (`:1-52`) does not discuss `online_payment_enabled` gating of `begin_checkout_session`. The sentence was carried over from `20260826060000_compute_order_snapshot_variant_fallback.sql:184`, where it referred to that file's own header.
- Evidence: the comment lines quoted; the header's only related sentence is `:38-41`, which says a gap in this function matters "the moment online payment is enabled".
- How to reproduce or confirm: read `:1-52` and `:804-809`.
- Impact: a reader chasing the pointer finds nothing, and may conclude the gate is documented when it is only claimed.
- Confidence: confirmed.
- Suggested fix: reword to cite `20260826060000` or state the gate in this header.
- Live step implied: none.
- Fixed since the pinned commit: no (file identical in the current tree).

### F-DBM-28-S008 Both functions pin `search_path = public` without `pg_temp` last

- Severity: info
- Aspect: authorization, hardening consistency
- Where: `supabase/migrations/20260924120000_place_order_variant_availability.sql:115` and `:667`.
- Effective: yes.
- What is wrong: for a `SECURITY DEFINER` function, `set search_path = public` leaves the session's temporary schema searched first for relations. Other helpers in this chain pin `public, pg_temp` (`order_note_normalized` reports `{"search_path=public, pg_temp"}` on the clone).
- Evidence: `select proconfig` on the clone shows `{search_path=public}` for both functions after this file.
- How to reproduce or confirm: query `pg_proc.proconfig`.
- Impact: none today. Both functions are service_role-only and are reached by customers only through definer wrappers, and a customer cannot create temp tables through the REST API. It matters only for a holder of a direct SQL connection.
- Confidence: confirmed as a fact; suspected as a risk.
- Suggested fix: use `public, pg_temp` when these bodies are next re-emitted.
- Live step implied: none by itself.
- Fixed since the pinned commit: no (`20261019120000_loyalty_points_reservation.sql` re-emits `place_order`; `compute_order_snapshot` is unchanged).
