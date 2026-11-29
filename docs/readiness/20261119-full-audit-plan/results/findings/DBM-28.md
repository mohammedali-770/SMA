# DBM-28 findings

Package: `supabase/migrations/20260924120000_place_order_variant_availability.sql`,
read in full in four consecutive ranges (1-260, 261-510, 511-760, 761-1110).
Execution was done on a clone of `sma_chain_template` (`audit_dbm_28_1`); every
probe ran inside a transaction that was rolled back, and the clone was dropped
afterwards. Scratch scripts were kept outside the repository.

This file holds the **effective** definitions of both `place_order` and
`compute_order_snapshot`: a grep of every migration for
`function public.place_order(` and `function public.compute_order_snapshot(`
lists this file last (19 and 9 definitions respectively), and the three later
files that mention the pair (`20261003120000`, `20261013120000`,
`20261016120000`) only assert its hash. On the clone both hash to the values
`CLAUDE.md` §8 records as the current pair (`12b6816d256c` / `22e2d4293545`).

Every fingerprint the file and `docs/MIGRATIONS.md` row 98 / §45 record
reproduces (details in `results/notes/claims/DBM-28.md`). The three worked
orders §5.2 asks for, plus a delivery order and a stale-client order, were run
through both functions and agree with hand arithmetic to the halala (in
`results/notes/schema-state/DBM-28.md`).

No critical or high findings. One medium: the card path does not refuse a
modifier the branch has closed.

### F-DBM-28-001 The card-payment path (`compute_order_snapshot`) accepts a modifier the branch has closed; only the cash path refuses it

- Severity: medium
- Aspect: correctness, money, duplicate rules (parity)
- Where: supabase/migrations/20260924120000_place_order_variant_availability.sql:857-873 (`public.compute_order_snapshot` modifier loop, no `branch_modifier_availability` check); compare :377-389 (`public.place_order`, same loop, with the check); header admission :35-37
- Effective: yes (this is the last of nine definitions of `compute_order_snapshot`; its callers `begin_checkout_session` and `preview_loyalty_points` were found by `prosrc ilike '%compute_order_snapshot(%'` on the clone)
- What is wrong: `place_order` refuses an order line carrying a modifier with `branch_modifier_availability.is_available = false` at the branch (unexpired); `compute_order_snapshot`, which prices the card checkout and whose snapshot `insert_order_from_snapshot` turns into the order after payment, has no such check. This migration added the tier check to both functions but deliberately left the modifier asymmetry in place (":36 That asymmetry is pre-existing and is not widened here"). No other server object enforces it on the card path: `select proname from pg_proc ... where prosrc ilike '%branch_modifier_availability%'` on the clone returns only `branch_availability_sweep`, `clear_modifier_snooze`, `operations_health_snapshot_internal`, `place_order`, `set_modifier_snooze` (the same search for `branch_variant_availability` returns both money-path functions, so the search finds a known positive). No Edge Function reads the table: `grep -rln "branch_modifier_availability\|modifier_availability" supabase/functions apps/mobile/src` returns only `apps/mobile/src/services/api.ts`, a client read; the card checkout function that calls `begin_checkout_session` (`supabase/functions/payment-initiate/index.ts`, found by `grep -rln begin_checkout_session supabase/functions`) contains no match.
- Evidence: on the clone, with an untimed closure of modifier "Volcano (+2)" at the seed branch, the same cart (Spicy Double Beef x1 with that modifier) gave `snapshot=[ok] place_order=[An option in your cart is not available at the selected branch]`.
- How to reproduce or confirm: clone the template; insert a `branch_modifier_availability` row with `is_available = false, snoozed_until = null` for a modifier attached to a product; call `compute_order_snapshot(<customer>, <branch>, 'pickup', <cart with that modifier_id>, null, null, 0)` and `place_order(...)` as that customer (`request.jwt.claim.sub`). Script kept at the scratchpad path `dbm28/asym.sql`.
- Impact: once card payments are switched on (`app_settings.online_payment_enabled`, false on the clone and documented false at the pinned commit, `docs/PAYMENTS.md:68`, not verified live here), a customer whose app has a stale menu, or who checks out in the window after an operator closes an option, pays by card for an option the branch said it cannot make. The order reaches the kitchen with it; the branch must call the customer or cancel, and a paid cancellation enters the refund path. The client filters closed modifiers when it has fresh data, so this is a stale-data and race gap rather than a routine one.
- Confidence: confirmed on the local chain.
- Suggested fix: add the same `branch_modifier_availability` lazy-expiry check to `compute_order_snapshot`'s modifier loop, and a paired case in a suite that calls the snapshot path; consider factoring the per-line availability rules into one helper both functions call.
- Live step implied: a money-path migration apply (owner approval, both hashes would move for `compute_order_snapshot` only).

### F-DBM-28-002 `compute_order_snapshot` refuses a product whose snooze timer has already run out, while `place_order` accepts it; §45 says both carry the lazy-expiry rule

- Severity: low
- Aspect: correctness, duplicate rules (parity), truth of comments, tests
- Where: supabase/migrations/20260924120000_place_order_variant_availability.sql:774-781 (`public.compute_order_snapshot`: `and bpa.is_available = false` with no `snoozed_until` clause); compare :285-293 (`public.place_order`: `and (bpa.snoozed_until is null or bpa.snoozed_until > now())`); the claim, docs/MIGRATIONS.md §45 ("Same lazy-expiry clause as the product and modifier checks above and below it")
- Effective: yes (last definition of `compute_order_snapshot`)
- What is wrong: for a timed product snooze whose `snoozed_until` has passed but which the sweeper has not yet reopened, the card path refuses the product and the cash path accepts it. The §45 sentence is true for `place_order` and false for `compute_order_snapshot`, which has neither a lazy-expiry product check nor any modifier check. The new tier check itself does lazy-expire in both functions (probe below), so the inconsistency is in the pre-existing product line this file re-emitted unchanged.
- Evidence: with a `branch_product_availability` row `is_available = false, snoozed_until = now() - 5 minutes` for Spicy Fries, the probe returned `snapshot=[A product in your cart is not available at the selected branch] place_order=[ok]`. A lapsed tier timer on the snapshot path returned `lapsed timer snapshot total|41.00` (accepted, correct). The paired suite's lazy-expiry case (`supabase/tests/branch_variant_availability_test.sql:177-191`, CASE 3) calls only `pg_temp.order_tier`, i.e. `place_order`; CASE 5 (:245-256) tests the snapshot path with a 30-minute future timer only, so no test covers lazy expiry on the snapshot path.
- How to reproduce or confirm: as above, scratch scripts `dbm28/asym.sql` and `dbm28/lazy.sql`.
- Impact: the sweeper runs every minute (`cron.job` `branch-availability-sweep`, `* * * * *`, on the clone), so a card customer can be refused for up to about a minute after an item is back; no money is affected. Once card payments are on.
- Confidence: confirmed on the local chain.
- Suggested fix: add the `snoozed_until` clause to the snapshot product check; correct the §45 sentence; add a snapshot-path lapsed-timer case to the suite.
- Live step implied: a money-path migration apply for the code change; a documentation PR for the claim.

### F-DBM-28-003 `place_order` returns an all-null order, without an error, when the insert hits any unique violation other than the caller's idempotency key

- Severity: low
- Aspect: failure, correctness
- Where: supabase/migrations/20260924120000_place_order_variant_availability.sql:560-563 (`exception when unique_violation then select * into v_existing ... where customer_id = v_customer and idempotency_key = p_idempotency_key; return v_existing;`) in `public.place_order`; inherited unchanged from supabase/migrations/20260707121400_order_idempotency.sql
- Effective: yes (last definition of `place_order`)
- What is wrong: the handler assumes every `unique_violation` on the insert is the `orders_idempotency_idx` race. `orders` also has `orders_order_number_key UNIQUE (order_number)` and AFTER ROW triggers that insert into other tables. If any of those raises `unique_violation`, the lookup finds no row (or, with a null key, cannot match at all), `v_existing` is a row of nulls, and the function returns it as if it had succeeded. `place_customer_order` then returns a JSON object with `id` null and no error.
- Evidence: on the clone, one cash order was placed, the sequence was set back by one (`setval('public.order_number_seq', last_value - 1)`) to force an `order_number` collision, and a second call with a null idempotency key returned `second|t|t` (`id is null`, `total is null`), with `orders for customer|1`: no order, no error.
- How to reproduce or confirm: scratch script `dbm28/uv.sql` on a clone.
- Impact: needs a collision that should not happen in normal running (the order number comes from `nextval` and the year; a sequence reset, a manual `order_number`, or a future trigger with a unique target would do it). If it happens, the customer is shown a success with no order behind it, and nothing alerts anyone. Small likelihood, silent failure.
- Confidence: confirmed on the local chain for the order-number case; other triggering paths not enumerated.
- Suggested fix: inside the handler, re-raise unless `p_idempotency_key is not null` and the lookup found a row (or check `constraint_name` via `get stacked diagnostics`).
- Live step implied: a money-path migration apply.

### F-DBM-28-004 The ordering guard and the self-verification contain checks that cannot fail in the cases they name

- Severity: low
- Aspect: tests, the migration as a file
- Where: supabase/migrations/20260924120000_place_order_variant_availability.sql:94-98 (ordering guard on `branch_availability_sweep`), :1071-1074 (assertion 4, pickup-only gate)
- Effective: no (both blocks ran once, at apply)
- What is wrong: (a) the guard is `if position('branch_variant_availability' in (select p.prosrc ... where p.proname='branch_availability_sweep')) = 0`. If the sweeper does not exist, the subquery is NULL, `position` is NULL, `NULL = 0` is not true, and the guard passes; it also passes when the name appears only in a comment. (b) assertion 4 checks `position('v_loyalty_channel_ok' in v_po)`, which the declaration (:153) and the assignment (:453) satisfy, so a body with every use of the gate removed passes. §45 says the mutant for this assertion was "rebuilt to remove the gate cleanly — declaration, assignment and every use"; the narrower mutant that keeps the declaration was not tried.
- Evidence: on the clone, the guard block (lines 59-99 verbatim) printed `guard passed with sweeper absent` after `drop function public.branch_availability_sweep()`, and `guard passed with comment-only sweeper` after replacing the sweeper with `select 0::bigint /* branch_variant_availability */`; dropping the table instead raised `apply 20260923120000_branch_variant_availability first; missing: table public.branch_variant_availability` (the guard's other arm works). Lines 101-1110 with the four occurrences of ` and v_loyalty_channel_ok` removed (both earn and both redeem conditions) applied and printed `mutant applied: channel gate uses removed`: delivery orders would earn and redeem again and the block would not notice.
- How to reproduce or confirm: scratch scripts `dbm28/guard_t1.sql`, `dbm28/guard_t2.sql`, `dbm28/guard_t3.sql`, `dbm28/mut1.sql`.
- Impact: none today (the chain applied in order and the bodies are correct, measured). The cost is that the file's own claim that "every assertion is a value that can be false" (:1014) is not true of these two, and later files copy this pattern.
- Confidence: confirmed on the local chain.
- Suggested fix: use `coalesce(position(...), 0) = 0` or an explicit `not found`; assert gate uses by statement shape (for example `and v_loyalty_channel_ok` counted at 2 per function), as assertion 4's earn check already does.
- Live step implied: none.

### F-DBM-28-005 Four comments in the file no longer describe the code or the system

- Severity: info
- Aspect: truth of comments
- Where: supabase/migrations/20260924120000_place_order_variant_availability.sql:806-809, :1100-1101, :46-48, :314-315
- Effective: yes for :806-809 and :314-315 (inside the effective `compute_order_snapshot` and `place_order` bodies); no for :46-48 and :1100-1101 (header and apply-time block)
- What is wrong: (1) :806-809, copied from `20260826060000`, says the snapshot gap "has not bitten anyone only because begin_checkout_session refuses ... — see the header of this migration"; this file's header (:1-52) says nothing about that. (2) :1100-1101 says both functions "take a caller-supplied customer id"; `place_order` does not, it reads `auth.uid()` (:118). (3) :46-48 says "the only things that can write it are two RPCs no shipped client calls"; on the clone policy `bva_admin_write` (`is_admin()`, all commands, `authenticated`) lets an administrator write the table directly, and at the pinned commit the console calls `set_variant_snooze` (`src/lib/opsApi.ts:405`) behind `app_settings.variant_closing_enabled`. (4) :314-315 "every one of the 55 active products" is a dated count stored in a function body.
- Evidence: the lines quoted; `select polname, polcmd, pg_get_expr(polqual, polrelid) ... from pg_policy where polrelid = 'public.branch_variant_availability'::regclass` returned `bva_admin_write|*|is_admin()|is_admin()|{authenticated}`.
- How to reproduce or confirm: read the cited lines; run the policy query on a clone.
- Impact: misleads a reader about where the snapshot path is guarded and who can close a tier.
- Confidence: confirmed.
- Suggested fix: correct the two in-body comments when the functions are next re-emitted; leave the header as history.
- Live step implied: none (a body comment changes the function hash, so fold it into the next money-path apply rather than applying for it alone).

## Reconciliation

Reconciled by re-reading the pinned file (`supabase/migrations/20260924120000_place_order_variant_availability.sql`) and the current tree (`auditcur3`, 50a2241). The file is byte-identical in the current tree (`cmp` clean), and so is `supabase/tests/branch_variant_availability_test.sql`. `compute_order_snapshot` has no later `create or replace`: the only later migrations that name it assert its hash or call it. `place_order` is re-emitted once, in `20261019120000_loyalty_points_reservation.sql`. The first read carries no "Fixed since the pinned commit" lines; the table below supplies them.

| id                                    | made by | outcome                                | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------- | ------- | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-28-001 = F-DBM-28-S001          | both    | confirmed (medium, both agree)         | `:857-873` modifier loop selects `m.is_active and pmg.product_id = v_product.id` with no `branch_modifier_availability` read; `place_order` has it at `:377-389`. Both probed `ok` vs refusal. Still present: no later definition of `compute_order_snapshot`. Fixed since: no.                                                                                                                                                                            |
| F-DBM-28-002 = F-DBM-28-S002          | both    | confirmed (low, both agree)            | `:774-781` snapshot product check is `and bpa.is_available = false` only; `place_order` `:285-291` adds `(bpa.snoozed_until is null or bpa.snoozed_until > now())`. Same probe result in both reads. Still present; fixed since: no.                                                                                                                                                                                                                       |
| F-DBM-28-003 = F-DBM-28-S005          | both    | confirmed (low, both agree)            | `:560-563` `exception when unique_violation then select * into v_existing ... return v_existing;` returns an all-null row. Current tree: the same handler at `20261019120000_loyalty_points_reservation.sql:690-693`. Still present; fixed since: no.                                                                                                                                                                                                      |
| F-DBM-28-004 = F-DBM-28-S004          | both    | confirmed (low, both agree)            | `:94-98` guard is `position(...) = 0` over a scalar subquery, NULL when the sweeper is absent. First read adds assertion 4 (`:1071-1074`, satisfied by the declaration); second adds that no new column is name-resolved. The two "Effective" values differ (no vs yes); both are true: the block ran once in Production, and it runs on every fresh chain build. Fixed since: no (file identical).                                                        |
| F-DBM-28-005 (part 1) = F-DBM-28-S007 | both    | confirmed; severity differs, see below | `:804-809` says "see the header of this migration"; the header `:1-52` does not discuss `begin_checkout_session` or `online_payment_enabled` gating. First read rated the group info, second read rated this one comment low.                                                                                                                                                                                                                              |
| F-DBM-28-005 (parts 2-4)              | first   | confirmed (info)                       | `:1100-1101` says "These functions take a caller-supplied customer id", but `place_order` has `v_customer uuid := auth.uid()` (`:118`); `:46-48` says only two RPCs write the table, but the policy `bva_admin_write` exists; `:314-315` quotes a dated count of 55 products. Comments only; fixed since: no.                                                                                                                                              |
| F-DBM-28-S007 severity                | second  | downgraded low to info                 | A comment has no runtime effect; PLAN 3.3 puts a stale document at low, but this one is a single in-body comment inside a function already applied, and the same file's other comment defects are info. The pointer misleads a reader and does nothing else. It now stands as info, merged with F-DBM-28-005.                                                                                                                                                                                                                                                  |
| F-DBM-28-S003                         | second  | confirmed (medium)                     | Reproduced: `sed 's/where bva.branch_id = p_branch_id/where true/'` changes `:355` and `:846`; the mutant applied with exit 0 and its verification block passed, and the paired suite printed 8 `OK` and no error. The suite orders at branch 1 only (`order_tier`, line 14 of the helper) and the verification block never asserts either predicate. Fixed since: no (suite byte-identical in the current tree).                                          |
| F-DBM-28-S006                         | second  | confirmed (medium)                     | `:185-191` returns `v_existing` for (customer, key) with no comparison of branch, type, address, coupon or points. The current tree's `20261024120000_cash_order_input_match_expired_session_lookup.sql:4-19` describes this exact defect as F-D1-001, rated medium there. Fixed since: partly. The wrapper compares a fingerprint; `place_order` is still input-blind (`20261019120000...:690-693`). Whether `20261024120000` is applied live is unknown. |
| F-DBM-28-S008                         | second  | confirmed (info)                       | `:115` and `:667` read `set search_path = public` with no `pg_temp`. Both functions are service_role-only, so there is no reachable effect. Fixed since: no.                                                                                                                                                                                                                                                                                               |

Nothing was refuted, so no "Refuted at reconciliation" line was added above. The only severity change is S007, low to info; every other pair agrees on severity and on the described effect.

Findings the second read has that the first lacked, all of which stand under their ids: F-DBM-28-S003 (medium, unpinned branch scope of the new check, mutant reproduced here), F-DBM-28-S006 (medium, replay of an existing order for the same key without comparing inputs; read and corroborated by the later fix, not executed here) and F-DBM-28-S008 (info). The first read has nothing the second lacks except the extra comment defects in F-DBM-28-005 and the assertion-4 weakness in F-DBM-28-004; both are confirmed and stand.

What the disagreements say: the two readers agree on every code-behaviour defect (the card-path asymmetries and the null-row handler), found by independent probes with the same results. They differ only in what each treated as a defect in the tests and in how the call path above `place_order` was read. The first read stayed inside the migration's own arithmetic and parity; the second also followed the idempotency replay into the later fix and mutated the branch predicate. Both of the second read's medium findings are gaps in what the file and its suite pin, not wrong arithmetic: the money figures matched hand calculation in both reads. The package has no critical or high finding.
