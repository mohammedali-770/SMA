# DBT-12 findings: SQL test suites (loyalty item exclusion, multipliers, pickup-only, reason history)

Package files, each read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `supabase/tests/loyalty_item_exclusion_test.sql` (1-390),
`supabase/tests/loyalty_multipliers_test.sql` (1-409),
`supabase/tests/loyalty_pickup_only_test.sql` (1-394),
`supabase/tests/loyalty_reason_history_safe_test.sql` (1-211).

For context, not as part of this package: the effective bodies of
`place_order` (544 lines), `compute_order_snapshot` (349),
`preview_loyalty_points` (29), `loyalty_multiplier_for` (29),
`set_loyalty_safe_reason` (16), `loyalty_safe_reason` (18) and
`import_lazywait_catalog` (308), dumped with `pg_get_functiondef` from
`sma_chain_template`; the CHECK constraints and policies on
`public.loyalty_multipliers`; `.github/sql-ci/run.sh:1-200` (how suites run,
seed loaded at :115-122); `.github/sql-ci/known-failing.txt` (in full; none of
these four suites is quarantined); `apps/mobile/src/services/api.ts:505-548`
(the only client caller of `preview_loyalty_points`).

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_12_<x>`, all dropped afterwards. The
template was not modified. Nothing live was read or written.

- Each suite run as `run.sh` runs it (`psql -X -q -v ON_ERROR_STOP=1 -f`): all
  four exit 0 with every case notice printed.
- `compute_order_snapshot` was called on a clone to list its keys, so the
  `snap ->> '<key>'` comparisons in the pickup-only suite were checked against
  real key names (all present: `loyalty_points_earned`,
  `loyalty_points_redeemed`, `loyalty_discount_amount`, `total`).
- Mutation testing: each mutant is the effective body with textual
  substitutions, each asserted to match exactly once and applied cumulatively
  per function, loaded into a fresh clone, then the suites run on further
  clones of it. 13 mutants. Results:

| Mutant                                                        | This package                                            | Siblings run                                                                                                                                                                                                        |
| ------------------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1 drop `not v_is_comp` from the earn branch (both functions) | survives all four                                       | survives comp_members, checkout_preview_parity, loyalty_earn_snapshot_path, loyalty_earn_on_settlement, order_read_contracts, place_order_variants; "killed" only by the hash pin in cancelled_orders_guard CASE 14 |
| M11 drop the `least(v_earn_base, v_total)` clamp              | survives all four                                       | same as M1                                                                                                                                                                                                          |
| M12 M1 and M11 together                                       | killed by all three loyalty suites                      | killed by comp_members, loyalty_earn_snapshot_path                                                                                                                                                                  |
| M13 comp guard applies to pickup only, clamp dropped          | survives all three loyalty suites                       | survives comp_members, loyalty_earn_snapshot_path, checkout_preview_parity, loyalty_earn_on_settlement                                                                                                              |
| M2 multiplier applied before the clamp                        | killed by multipliers **case 3** (line 119), not case 4 | survives the others                                                                                                                                                                                                 |
| M3 `preview_loyalty_points` reads key `loyalty_points_earn`   | survives all four                                       | no other suite calls the RPC                                                                                                                                                                                        |
| M4 `preview_loyalty_points` returns NULL                      | survives all four                                       | no other suite calls the RPC                                                                                                                                                                                        |
| M5 snapshot key `loyalty_points_earned` renamed               | survives all four                                       | killed by loyalty_earn_snapshot_path CASE 1                                                                                                                                                                         |
| M6 resolver: branch weight 1 to 0                             | survives                                                | survives advisor_fixes                                                                                                                                                                                              |
| M7 resolver: tie order `multiplier desc` to `asc`             | survives                                                | survives advisor_fixes                                                                                                                                                                                              |
| M10 resolver: `ends_at >= p_at` to `>`                        | survives                                                | survives advisor_fixes                                                                                                                                                                                              |
| M9 multiplier CHECK upper bound 10 to 15                      | survives                                                | survives advisor_fixes                                                                                                                                                                                              |
| M8 trigger nulls `reason` on an unrelated update              | killed by reason-history case 2; case 1 misses it       | not run                                                                                                                                                                                                             |

Siblings were chosen by `grep -l` over `supabase/tests/*.sql` for
`preview_loyalty_points`, `compute_order_snapshot`, `place_order`,
`comp_members` and `loyalty_multiplier`. Positive control for each grep: it
returns the package's own suites that use the name.

### F-DBT-12-001 The preview-parity assertions cannot fail when the preview returns NULL, so the checkout figure these suites exist to pin is unguarded

- Severity: medium
- Aspect: tests, correctness, money (loyalty display), truth of comments
- Where: supabase/tests/loyalty_item_exclusion_test.sql:282-303 (case 6); supabase/tests/loyalty_multipliers_test.sql:312-315 (case 9); supabase/tests/loyalty_pickup_only_test.sql:236-247, :265-282 (case 4), :328 (case 5); effective objects `public.preview_loyalty_points`, `public.compute_order_snapshot`
- Effective: yes
- What is wrong: every comparison of a preview or snapshot figure with the placed order is written `(prev ->> 'k')::int <> o.k`. If the preview value is NULL the comparison is NULL and the `raise` is skipped. The four-key check in item-exclusion case 6 is also `v_keys <> '...'`, which is NULL when the preview itself is NULL. The only non-NULL guards in these cases read the ORDER (`o.loyalty_points_earned = 0 or ...` at item_exclusion:294, `o.loyalty_points_earned <> 128` at multipliers:316, `o.loyalty_points_redeemed = 0` at pickup_only:250), never the preview. The files' headers call preview/actual parity "the reason this file exists" (pickup_only:13-14) and "the assertion that keeps the two that DO exist honest" (item_exclusion:17-18).
- Evidence: mutants M3 (preview reads a mistyped key), M4 (preview returns NULL) and M5 (snapshot renames `loyalty_points_earned`) each leave all four suites passing. `preview_loyalty_points` is referenced by exactly two suites, item_exclusion and multipliers (grep of `supabase/tests/*.sql`), so M3 and M4 survive the whole SQL suite set. The client maps a missing figure to zero: `earned: Number(row.loyalty_points_earned ?? 0)` (apps/mobile/src/services/api.ts:540).
- How to reproduce or confirm: clone the template; replace `v_snapshot -> 'loyalty_points_earned'` with `v_snapshot -> 'loyalty_points_earn'` in the dumped `preview_loyalty_points`; load it; run both suites with `ON_ERROR_STOP=1`; both exit 0.
- Impact: a regression that blanks the preview's earned figure would ship green, and the checkout would tell a customer they earn 0 points on an order that earns them. Display only: the order itself still records the right figure.
- Confidence: confirmed by execution.
- Suggested fix: compare with `is distinct from`, and assert the preview value is not NULL before comparing, in all five places.
- Live step implied: none.

### F-DBT-12-002 The comp cases do not prove the comp guard they claim to, and their delivery legs are zeroed by the channel gate

- Severity: low
- Aspect: tests, money (comp and loyalty), truth of comments
- Where: supabase/tests/loyalty_item_exclusion_test.sql:8-12, :231-263 (case 5); supabase/tests/loyalty_pickup_only_test.sql:352-388 (case 6, comment :371); supabase/tests/loyalty_multipliers_test.sql:281-292 (case 8); effective `public.place_order` earn branch (`if v_loyalty_on and v_loyalty_channel_ok and not v_is_comp then`) and clamp (`v_earn_base := greatest(0, least(v_earn_base, v_total));`)
- Effective: yes
- What is wrong: (a) item_exclusion:233-234 says case 5 "is the case that proves the replacement guard is real". It does not: removing `not v_is_comp` (M1) passes every suite listed above, because the clamp to `v_total`, which is zero for a comped order, still holds the base at zero. Only removing both (M12) fails. (b) The delivery legs of item_exclusion case 5 (:252-259) and pickup_only case 6 (:378-385) run with `loyalty_pickup_only = true` (set at item_exclusion:55 and pickup_only:56, restored before these cases), so the channel gate zeroes them whatever the comp logic does. Mutant M13, where the comp guard covers pickup only and the clamp is gone, so a comped delivery order would earn, passes all three loyalty suites and comp_members, loyalty_earn_snapshot_path, checkout_preview_parity and loyalty_earn_on_settlement. No suite places a comped delivery order with pickup-only off (grep: only item_exclusion and pickup_only set it false, and neither comps an order while it is false). The headers' "on both channels" (item_exclusion:12, pickup_only:353) is therefore not tested. (c) pickup_only:371 explains the zero as `floor(0 * rate) = 0`. Since 20260908120000 earning is line-based, and the zero comes from the guard and the clamp.
- Evidence: mutation results M1, M12, M13 in the table above.
- How to reproduce or confirm: apply M13 (substitute the earn-branch condition with `not (v_is_comp and p_order_type = 'pickup')` and drop the clamp, in both functions) to a clone; run the three loyalty suites and comp_members_test; all pass.
- Impact: if pickup-only is switched off, a regression that lets comped delivery orders earn points (points have cash value at redemption) would not be caught by any suite. Today the gate is on, so this is a test gap rather than live exposure.
- Confidence: confirmed by execution.
- Suggested fix: add a comped delivery case with `loyalty_pickup_only = false`, and assert each guard separately or reword the claim; update the stale comment.
- Live step implied: none.

### F-DBT-12-003 The multiplier resolver's ordering below product-over-category, its window end and its upper bound are untested, though the header says they are covered

- Severity: medium
- Aspect: tests, money (loyalty multipliers), truth of comments, authorization
- Where: supabase/tests/loyalty_multipliers_test.sql:20, :152-189 (case 5), :191-229 (case 6), :231-255 (case 7), :323-367 (case 10), :369-382 (case 11); effective `public.loyalty_multiplier_for` (ordering by weights 4/2/1, then `m.multiplier desc`, `m.created_at asc`); constraint `loyalty_multipliers_multiplier_check` (`multiplier >= 1 and multiplier <= 10`)
- Effective: yes
- What is wrong: the header says "specificity, ties, windows, bounds -- is ordinary coverage" (:20) and case 5's title says "product beats category beats branch beats house-wide" (:152). Case 5 never creates a branch-scoped rule, and case 7 creates one with no house-wide rule beside it, so "branch beats house-wide" is never exercised. No case creates two rules of equal weight, so the tie order is never exercised. Case 6 tests windows a day either side of now, so whether `ends_at` is inclusive is not pinned. Case 10 rejects 20.00, so any upper bound from 10 to 19.99 passes. The admin-only INSERT/UPDATE/DELETE policies are not exercised as a customer (a local probe confirmed a customer insert is refused by RLS, so the policy is right but unpinned).
- Evidence: mutants M6 (branch weight 0), M7 (smaller multiplier wins a tie), M10 (`ends_at > p_at`) and M9 (upper bound 15) each pass this suite and `advisor_fixes_test.sql`, the only other suite that names the multiplier objects.
- How to reproduce or confirm: in the dumped `loyalty_multiplier_for` replace `m.multiplier desc,` with `m.multiplier asc,`; load it into a clone; run the suite; exit 0.
- Impact: the resolver decides how many points every eligible line earns while a campaign is live. A regression in ordering would award the wrong campaign's multiplier, and a loosened bound would let a typo through, without any suite failing.
- Confidence: confirmed by execution.
- Suggested fix: add a branch-scoped and a house-wide rule together, two equal-weight rules, a window ending exactly at the probe time, an insert at 10.01, and a customer write attempt; or narrow the header claim.
- Live step implied: none.

### F-DBT-12-004 Multipliers case 4 repeats case 3 and its comment claims nothing else would notice the bug it targets

- Severity: low
- Aspect: tests, dead and duplicate code, truth of comments
- Where: supabase/tests/loyalty_multipliers_test.sql:14-18, :126-149 (case 4), :111-120 (case 3)
- Effective: yes
- What is wrong: case 4 places the identical cart under the identical campaign as case 3 and asserts the same figure, 64. Its comment (:127-129) and the header (:17-18) say that if the multiplier were applied before the clamp "nothing else in this file would notice". Case 3 notices first, and case 9 (128 on a 64.00 order) would too.
- Evidence: mutant M2 (multiply inside the clamp) fails with `FAIL 3: earned 38 under a x2 campaign, expected 64` at line 119-120 of the suite; case 4 is never reached.
- How to reproduce or confirm: apply M2 to a clone and run the suite.
- Impact: none on coverage; the comment misleads a reader about which assertion guards the ordering, and a later edit to case 3 could be made in the belief that case 4 still covers it alone.
- Confidence: confirmed by execution.
- Suggested fix: merge case 4's "points exceed the total" guard into case 3, or reword the comments.
- Live step implied: none.

### F-DBT-12-005 Reason-history suite: one NULL-blind check, a stale fixture comment, and a case 7 that asserts only its own insert

- Severity: low
- Aspect: tests, truth of comments
- Where: supabase/tests/loyalty_reason_history_safe_test.sql:69-71 (case 1 b), :181-209 (case 7, comment :190-192); effective `public.set_loyalty_safe_reason`, `public.loyalty_safe_reason`
- Effective: yes
- What is wrong: (a) case 1(b) checks `v_reason <> '<historical text>'`; a trigger that nulls the reason on an unrelated update makes it NULL and silent. Case 2 catches it through `has_sm_number`, so coverage holds, but case 1(b) alone cannot fail that way. (b) The comment at :190-192 says replica mode is used "exactly as the other fixtures in this suite do"; every other fixture disables the named trigger instead (:50, :87, :111, :148). (c) Case 7's title says "points are still awarded exactly once". It inserts one row directly and counts one row: no award path runs, and a BEFORE row trigger cannot duplicate a row. It also does not read the `reason` it inserted with an `order_id`, so the fixed-wording branch of `loyalty_safe_reason` (`'Points earned from an order'`) is not asserted here. The suite also does not cover the `earn_pending` type that `place_order` now writes; for that type `loyalty_safe_reason` falls to the strip branch.
- Evidence: mutant M8 (`new.reason := null` on the unchanged-reason path) passes case 1 and fails at case 2 (`history was laundered after repeated updates (<NULL>)`).
- How to reproduce or confirm: apply M8 to a clone and run the suite; note that the failure is case 2.
- Impact: small; the suite's stated guarantees are partly carried by a different case than the one named, and case 7 gives false comfort about awarding.
- Confidence: confirmed by execution for (a); by reading for (b) and (c).
- Suggested fix: use `is distinct from` in case 1(b), correct the comment, and make case 7 assert the stored reason or drop the awarding claim.
- Live step implied: none.
