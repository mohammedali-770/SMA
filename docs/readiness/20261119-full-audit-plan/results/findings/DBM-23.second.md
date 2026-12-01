# DBM-23 second read: findings

Second, independent read of package DBM-23 (the loyalty item-exclusion migration and the loyalty expiry migration), against the pinned tree and the current default-branch tree (tip 50a2241). Both files are byte-identical in the current tree (checked with `cmp`), so "present today" below means the same lines still define the same behaviour, or that a later migration leaves the defect in the effective object.

Independence note: while recomputing fingerprints I ran one recursive `grep` over `docs/` that also matched under `results/`. It printed three lines from `results/notes/schema-state/` (two lines of hash values in the DBM-22 note and one in the DBM-23 note). They carried body hashes only, no findings, and no finding file was opened. Every finding below was made from the SQL, the local chain database and the current tree.

Method, in short. Every line of both files read in consecutive ranges. A clone of `sma_chain_template` was used for execution (dropped afterwards). The item-exclusion file was re-applied inside rolled-back transactions to run worked orders, three mutants of its own verification block, and an out-of-order apply. The expiry driver, the schedule trigger and the date function were called directly, including a two-session lock test. Recorded fingerprints were recomputed (see the end).

### F-DBM-23-S001 The item-exclusion migration cannot enforce the apply order it documents; applied without the pickup-only step it lands, passes its own checks, then fails at the first call

- Severity: medium
- Aspect: Migration file, verification block, stored versus executed
- Where: supabase/migrations/20260908120000_loyalty_item_exclusion.sql:985-994 (check c), :400-401 and :813-814 (the gate expression), :944-1038 (whole block); function objects public.place_order and public.compute_order_snapshot
- Effective: yes (the file text); the objects it defines are superseded, see S010
- What is wrong: Check (c) counts `v_loyalty_channel_ok` in the bodies this same file has just written (`create or replace` runs before the `do` block), so it can never fail for a missing predecessor. The file contains no precondition on the previous step (no check that `app_settings.loyalty_pickup_only` exists). The bodies read `v_settings.loyalty_pickup_only`, and a plpgsql body is not name-resolved at creation, so the file applies cleanly. `CLAUDE.md` section 8 says the file's own self-verification refuses an out-of-order apply by asserting the gate count; that is not what the check does. The header (line 40) says "section 4 verifies parity", which is true, but nothing verifies the dependency.
- Evidence: Line 987-994: `select count(*) into v_place_gate from regexp_matches((select prosrc from pg_proc where proname = 'place_order'), 'v_loyalty_channel_ok', 'g'); ... if v_place_gate <> 4 or v_snap_gate <> 4 then raise exception 'the pickup-only gate was lost ...'`. Local run: in a rolled-back transaction I dropped `app_settings.loyalty_pickup_only`, applied the whole file, and it printed `LOYALTY ITEM EXCLUSION OK (...)`. The next call, `compute_order_snapshot(<user>, <branch>, 'pickup', <one item>)`, failed with `record "v_settings" has no field "loyalty_pickup_only"` (context: the assignment at function line 220).
- How to reproduce or confirm: Clone the chain template. In one transaction: `alter table public.app_settings drop column loyalty_pickup_only;`, run the migration file, then call `public.compute_order_snapshot` for any seeded user, branch and product. Roll back.
- Impact: If a fresh environment or a replay ever applies this file before the pickup-only file, both pricing functions are broken for every cart (cash `place_order` and the card snapshot), while the apply reports success. Production applied the files in order on 2026-09-09, so no incident occurred; the risk is replay, restore or branch databases.
- Confidence: confirmed
- Suggested fix: Direction only: assert the predecessor directly (the settings column exists, or the previous marker is present in the live bodies) in a block that runs before the `create or replace`, and correct the sentence in CLAUDE.md section 8 that credits this check with enforcing order.
- Live step implied: none for the file (already applied); a documentation correction only.
- Fixed since the pinned commit: no. The file is unchanged at the same lines in the current tree.

### F-DBM-23-S002 Self-verification of both files is weaker than their headers and the project notes say (count-based parity, one-role privilege checks)

- Severity: low
- Aspect: Migration file, verification block, tests
- Where: supabase/migrations/20260908120000_loyalty_item_exclusion.sql:968-983 (parity), :1029-1035 (check f); supabase/migrations/20260909120000_loyalty_expiry.sql:363-367 (check d)
- Effective: yes (file text)
- What is wrong: (1) The parity check compares how many times `v_earn_base` and `v_eligible` appear in each body, so any edit that keeps the token counts equal passes, including a sign change in the pro-rata formula. The header (lines 940-942) says the check exists so that the preview cannot promise points the order does not grant. (2) Check (f) asserts that `compute_order_snapshot` is closed to `authenticated` only; `anon` is not asserted, and this project's default privileges grant functions to `anon` directly (the exact history the project notes record). (3) Expiry check (d) asserts `authenticated` cannot execute `run_loyalty_expiry()` and says nothing about `anon`; the `revoke` statement does name `anon`, so the outcome is right, but the assertion that exists to catch a regression would not catch an `anon` one. (4) The counts include comment text (line 452 and line 860 mention `v_eligible` in comments), so the numbers are not a measure of code.
- Evidence: Mutants applied to a copy of the file and run through its own `do` block on the clone: removing the `not v_is_comp` guard in the snapshot only (line 847), removing the clamp in the snapshot only (line 862), and flipping the pro-rata `- round(` to `+ round(` at line 855: all three still print `LOYALTY ITEM EXCLUSION OK`. A fourth mutant that replaced `v_eligible` with `v_subtotal` at line 852 was caught (`eligible 7/6`), which shows the check works only for count changes. By construction the sign-flip mutant makes the snapshot (and so the preview) earn more than `place_order` whenever a discount is present (not executed beyond the apply).
- How to reproduce or confirm: `sed '855s/- round/+ round/'` on the file, apply the copy to a clone inside a transaction, observe the notice, roll back.
- Impact: A future edit or a replay could ship divergent twin functions with a green apply. The real protection is the paired suite `supabase/tests/loyalty_item_exclusion_test.sql`, which at the pinned commit tests the final chain (its case 2 expects an `earn_pending` ledger row, which this file does not write), so it no longer exercises this file's own text.
- Confidence: confirmed (mutants run); the `anon` gaps are by reading plus `has_function_privilege` output on the clone, where both roles are false.
- Suggested fix: Direction only: assert behaviour (call both functions on one fixture and compare), assert both client roles for every closed function, and strip comments before counting.
- Live step implied: none.
- Fixed since the pinned commit: no (same lines in the current tree).

### F-DBM-23-S003 Comments on the comp guard, the clamp and the delivery fee say things that are not true (two guards that each cannot be pinned, fee described backwards)

- Severity: low
- Aspect: Truth of comments, dead code
- Where: supabase/migrations/20260908120000_loyalty_item_exclusion.sql:25-27 and :30-31 (header); :436-438 and :450-453 (place_order); :844-846 and :858-861 (snapshot)
- Effective: yes (text); the objects are superseded
- What is wrong: The header says the `not v_is_comp` guard and the `least(..., v_total)` clamp "protect different mistakes, and the suite pins each one separately", and that the delivery fee "can only ever LOWER the clamp". Measured: removing either one alone changes no output for any input I tried, so neither can be pinned separately. For a non-comp order `earn_base <= eligible * (1 - (discount + loyalty) / subtotal) <= subtotal - discount - loyalty <= total`, so the clamp never binds; for a comp order the guard and the clamp each independently give zero. The delivery fee is part of `v_total`, so it raises the clamp ceiling, never lowers it; the fee stays out of the earning base because the base starts from `v_eligible`, not because of the clamp.
- Evidence: Line 25-27 quoted above; line 30-31 `it remains in v_total and therefore can only ever LOWER the clamp, never raise the base`. Executed on the clone with each guard removed in the snapshot (mutants of S002): comp order total 0.00, earn 0; non-comp coupon-and-redeem order (2 x 32.00, 10 percent coupon, 300 points redeemed) total 27.60, earn 27, equal to the hand figure (64.00 - 36.40 = 27.60).
- How to reproduce or confirm: As S002, then call `compute_order_snapshot` for a comp member and for a coupon-plus-redemption cart.
- Impact: A reader trusting the comments would keep two guards believing each is tested and would misunderstand why delivery does not earn. No customer effect.
- Confidence: confirmed
- Suggested fix: Direction only: state that the two are redundant belt-and-braces, and describe the fee correctly.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DBM-23-S004 Points expiry has no minimum lead time: the first wipe can be the next day, and editing the anchor or period while enabled pulls the next wipe closer

- Severity: medium
- Aspect: Data loss, business rule, access
- Where: supabase/migrations/20260909120000_loyalty_expiry.sql:118-154 (`loyalty_next_expiry_on`), :182-212 (trigger), :245-297 (driver); function objects public.loyalty_next_expiry_on, public.set_loyalty_expiry_next_run, public.run_loyalty_expiry
- Effective: yes (the three objects are unchanged in the effective chain; only search_path was pinned later)
- What is wrong: "Strictly in the future" is the only guard. Nothing requires a notice period between enabling expiry and the first wipe, or between changing the schedule and the wipe. The driver zeroes every positive balance when `current_date >= next_run_on`. The project's own notes record that the published terms promise advance notice before a reduction in the value of held points and that giving the actual notice is still outstanding (docs/LOYALTY.md, around line 357 in the current tree), but the mechanism lets one admin save produce a wipe within a day.
- Evidence: On the clone: `loyalty_next_expiry_on(date '2026-12-31', 1, 1, 12)` returns 2027-01-01. With today 2026-11-26 and expiry enabled (next run 2027-01-01), `update app_settings set loyalty_expiry_period_months = 1` moved next run to 2026-12-01, and `set loyalty_expiry_anchor_day = 28` then moved it to 2026-11-28 (two days away). Enabling with the next run forced due and calling the driver wrote an `expire` ledger row of -120 with `balance_after` 0 and set the profile to 0.
- How to reproduce or confirm: Clone the chain, seed one profile with points, run the updates above as the owning role, call the driver after forcing the date with `session_replication_role = replica` (test only).
- Impact: Every customer's balance can be zeroed on the next nightly tick after a configuration change, with at most the profile-screen date as notice (and that screen needs a new build and an open app). Recovery is possible from the ledger (each expiry row records the points) but is a manual adjustment per customer. Reachable only after an admin (AAL2) turns the switch on or edits the schedule, and the switch is documented as not to be enabled before notice is given, so the control is a convention.
- Confidence: confirmed for the mechanism; likely for the harm
- Suggested fix: Direction only: enforce a minimum interval between the schedule being set and the first run (in the date function and the trigger), and refuse to bring an already-scheduled date forward.
- Live step implied: a new migration (separate owner approval, not a payment-frozen area).
- Fixed since the pinned commit: no. Same objects and lines in the current tree; the audit trigger added by 20261007120000_audit_trail.sql records settings changes but does not delay the wipe.

### F-DBM-23-S005 The date shown to customers is the moment the points are removed, not the last day they can be used

- Severity: low
- Aspect: Time and money units, customer-facing truth
- Where: supabase/migrations/20260909120000_loyalty_expiry.sql:264 (`current_date < v_due`), :301-311 (cron at 00:20 UTC); apps/mobile/src/i18n/strings.ts:197 (English) and :583 (Arabic) at the pinned commit (:199 and :593 in the current tree)
- Effective: yes
- What is wrong: The driver acts when the UTC date reaches the stored date, and cron runs at 00:20 UTC, which is 03:20 in Riyadh on that same date. The app tells the customer "Your points expire on {date}", which reads as usable through that date. A customer opening the app on that day finds the balance already zero. The file never says which day is the first day without points.
- Evidence: `'20 0 * * *'` at line 308; `if current_date < v_due then return ... 'not due'` at line 264-265; string `pointsExpireOn: 'Your points expire on {date}.'`.
- How to reproduce or confirm: Read the three locations; on the clone the forced-due run on the stored date zeroes the balance in that same run.
- Impact: Possible complaints and a consumer-notice question for the legal text; no data defect.
- Confidence: likely (depends on how the terms define the date)
- Suggested fix: Direction only: either word it as "expire at the start of {date}" or run the reset a day later, and make the terms say the same.
- Live step implied: a client string change (EAS build) or a migration; owner decision.
- Fixed since the pinned commit: no.

### F-DBM-23-S006 The loyalty-expiry cron job is not in the health monitor's list of expected jobs, so a dead or failing job is silent

- Severity: low
- Aspect: Failure visibility, observability
- Where: supabase/migrations/20260909120000_loyalty_expiry.sql:307-311; supabase/migrations/20261016120000_refund_retry_backoff.sql:1328-1335 (the effective expected-jobs list)
- Effective: yes
- What is wrong: `operations_health_snapshot_internal` names six cron jobs in a `values` list and the loyalty job is not among them; no migration other than this one mentions `loyalty-expiry`. If the job is unscheduled, deactivated or fails each night, nothing on the health card or the alert evaluator changes. The cron command discards the driver's jsonb result, so the only record of a run is the cron run log and the ledger.
- Evidence: Effective list on the clone and in the migration: account-deletion-processor, lazywait-sync, order-integrity-watchdog, operations-alerts-evaluator, operations-digest-generator, branch-availability-sweep. A search for `loyalty-expiry` across the current tree's migrations other than its own file returned nothing; the same search for `branch-availability-sweep` finds its entry, which is the known positive.
- How to reproduce or confirm: `select prosrc from pg_proc where proname = 'operations_health_snapshot_internal'` and read the `expected` list.
- Impact: The failure direction is benign (customers keep points, an overdue reset catches up), but an operator cannot see that the reset did not run, or that it ran. Low because expiry is off today.
- Confidence: confirmed
- Suggested fix: Direction only: add the job as a non-critical expected job with a stale window of about 26 hours when expiry is enabled.
- Live step implied: a new migration; owner approval.
- Fixed since the pinned commit: no (same list in the current tree).

### F-DBM-23-S007 The card-checkout snapshot never checks per-branch modifier availability, although the cash path does

- Severity: medium
- Aspect: Correctness, parity between twin functions, money path
- Where: supabase/migrations/20260908120000_loyalty_item_exclusion.sql:751-767 (snapshot modifier loop) against :335-343 (place_order check); persists in supabase/migrations/20260924120000_place_order_variant_availability.sql:855-870 (the effective snapshot); function objects public.compute_order_snapshot, public.place_order
- Effective: yes (the effective snapshot, from the later file, has the same omission)
- What is wrong: `place_order` refuses a modifier that is snoozed at the branch (`branch_modifier_availability`, with lazy expiry). `compute_order_snapshot` resolves the same modifiers without that check, so an online checkout can charge for an option the branch has marked unavailable. The comment at line 331-334 says nothing else enforces this because the deferred contract trigger returns early for non-cash orders. The project's owner-actions notes state the same gap ("enforced for cash orders and not yet for online checkout sessions").
- Evidence: Line 335-343 quoted in the cash path; lines 751-767 contain only the `product_modifier_groups` join and `is_active`. On the clone, `compute_order_snapshot` source mentions `snoozed_until` (product and variant closures) but not `branch_modifier_availability`; the functions that do mention it are branch_availability_sweep, clear_modifier_snooze, operations_health_snapshot_internal, place_order and set_modifier_snooze.
- How to reproduce or confirm: Snooze a modifier at a branch, then call `compute_order_snapshot` with that modifier; it returns a priced snapshot, while `place_order` raises the "not available at the selected branch" error.
- Impact: Applies once online payment is on (it is frozen today): a customer can pay for an unavailable option and the kitchen receives it. The preview (which wraps the snapshot) also shows a total for such a cart.
- Confidence: confirmed
- Suggested fix: Direction only: add the same check to the snapshot and add an assertion to the 20260924 style parity test.
- Live step implied: a migration touching a money-path function, and payment-frozen reasoning applies (section 6), so it needs owner approval.
- Fixed since the pinned commit: no. The current tree's last definition of the snapshot is still 20260924120000_place_order_variant_availability.sql.

### F-DBM-23-S008 `place_order` returns an all-null order row, instead of raising, when the unique violation is not the idempotency key

- Severity: low
- Aspect: Failure handling, idempotency
- Where: supabase/migrations/20260908120000_loyalty_item_exclusion.sql:495-499; persists at supabase/migrations/20261019120000_loyalty_points_reservation.sql:690-693
- Effective: yes
- What is wrong: The `exception when unique_violation` handler assumes the violated index is the per-customer idempotency index. It selects by `idempotency_key = p_idempotency_key`; if the violation came from `orders_order_number_key`, or the key is null, the select finds nothing and `return v_existing` returns a composite of NULLs. The caller sees a successful call with no order, and nothing was written.
- Evidence: On the clone with the effective function: placed one order (`SM-2026-000002`), moved `order_number_seq` back one step, placed a second order with a null key: the call returned a row with `id` null and no order number, no exception, and `orders` still held one row for the customer.
- How to reproduce or confirm: As described; needs a sequence behind the data (for example after a manual restore or import).
- Impact: Improbable (the sequence only goes backwards after an operational mistake), but the failure would be silent and the client might show an empty confirmation.
- Confidence: confirmed (forced), likelihood in production low
- Suggested fix: Direction only: re-raise when no row is found for the key, and only return an existing row when the key is non-null.
- Live step implied: a money-path migration; owner approval.
- Fixed since the pinned commit: no.

### F-DBM-23-S009 The cart arrays are unbounded in the snapshot and the preview, and the work is quadratic in the number of lines

- Severity: low
- Aspect: Inputs, failure, cost
- Where: supabase/migrations/20260908120000_loyalty_item_exclusion.sql:634-636 and :682-788 (snapshot loop, `v_items_out := v_items_out || ...`); :899-933 (`preview_loyalty_points`); current tree supabase/migrations/20261019120000_loyalty_points_reservation.sql:294
- Effective: yes (`preview_loyalty_points` is still this file's definition; the snapshot is a later body with the same loop)
- What is wrong: The only check on `p_items` is "non-empty array". `preview_loyalty_points` is executable by every `authenticated` caller and performs the whole snapshot with no cap on the number of lines or the quantity (the per-line cap of 50 exists only in `place_customer_order`). Appending to a jsonb array in a loop makes the cost grow quadratically.
- Evidence: On the clone as an authenticated-equivalent caller, a preview of 1 000 one-unit lines took 0.33 s and 20 000 lines (a 1.4 MB body) took 124 s. The effective `place_order` accepted `quantity: 1000000` of a 6.00 item (total 6000000.00) when called directly.
- How to reproduce or confirm: Generate the array with `generate_series` and call the preview with `test.auth_uid` set; time it.
- Impact: One signed-in user can hold a backend for as long as the role's statement timeout allows. Whether Supabase's role timeout applies is not verified here (a later migration comment refers to an 8 s timeout for another path, so it is likely); PostgREST's request-body limit also bounds it. Unknown for production.
- Confidence: confirmed locally; production bound unknown
- Suggested fix: Direction only: cap the array length (and quantity) at the top of the snapshot and the preview.
- Live step implied: a migration; owner approval.
- Fixed since the pinned commit: no.

### F-DBM-23-S010 Historical: this file's `place_order` and snapshot credit spendable points at order creation (superseded)

- Severity: info
- Aspect: Money path, history
- Where: supabase/migrations/20260908120000_loyalty_item_exclusion.sql:561-577 (the profile update and the `'earn'` ledger row), :251-255 (no quantity bound)
- Effective: no (superseded for `place_order` by 20260918120000_loyalty_earn_on_settlement.sql and for the snapshot-path insert by 20260921120000_loyalty_earn_snapshot_path.sql; confirmed on the chain: the suite for this file now expects an `earn_pending` row)
- What is wrong: The version this file installed wrote `loyalty_points = greatest(0, v_bal_start - redeemed + earned)` and an `earn` row at creation, before payment or delivery. It was the live definition from the apply on 2026-09-09 until the later migrations were applied on 2026-09-14, so unpaid cash orders could mint points that were immediately spendable (the project's audit finding 1.1). It also had no per-line quantity bound in the database function.
- Evidence: Lines 561-577. The effective chain keeps `earn_pending` and `place_customer_order` caps quantity at 50.
- How to reproduce or confirm: Re-apply the file on a clone inside a transaction and place a cash order; the ledger gets an `earn` row immediately.
- Impact: Historical only; recorded because the definition ran against real data during those days.
- Confidence: confirmed
- Suggested fix: None needed for the file; ledger reconciliation of points earned in that window is a separate question for the owner.
- Live step implied: none.
- Fixed since the pinned commit: yes (the two later migrations named above).

## Fingerprints recomputed

- File 1: sha256 prefix 5e7fd42da422, 1038 lines, 49965 bytes, git blob 4218de9fdd05; matches the figures recorded in the project notes.
- File 2: sha256 prefix 7606d27a05e7, 384 lines, 18546 bytes, git blob a4d06a46db6a; matches.
- Function bodies of this file's `place_order` and `compute_order_snapshot`, installed on a clone and hashed as `md5(pg_get_functiondef(oid))`: ed2ced01871e and 6c667b4b8301, equal to the pair the project notes record after this step. Preview function: 03a90e675953 (unchanged in the effective chain).
- No `\u` escapes in either file.

## What I could not verify

- Production behaviour of `statement_timeout` for the `authenticated` role (S009), and the live constraint name on the production ledger (the apply is recorded as successful, so it matched).
- Whether the console or the legal text defines the expiry date semantics (S005).
