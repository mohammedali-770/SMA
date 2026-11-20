# Cross-references from DBT-12

- **DBT, every package with a mutation pass.** `cancelled_orders_guard_test.sql`
  CASE 14 (line 689) pins the hashes of `place_order` and
  `compute_order_snapshot`, so it fails on ANY edit to either body
  (`CASE 14 FAILED: place_order moved`). It "kills" every money-path mutant
  without testing behaviour. Exclude it when measuring behavioural coverage.
- **DBM (20260908120000 and later, `place_order` / `compute_order_snapshot`).**
  The effective `place_order` comment before the VAT line still says
  "v_points_earned needs no special case either - floor(0 \* rate) is 0". Since
  the line-based base, the zero comes from `not v_is_comp` and the
  `least(v_earn_base, v_total)` clamp, and each alone is sufficient (mutants M1
  and M11 both pass every suite; only both together fail). The same stale
  explanation is in `loyalty_pickup_only_test.sql:371`.
- **DBM / DBT-13 (loyalty reasons).** `loyalty_safe_reason` gives fixed wording
  only for `earn` and `redeem` with an `order_id`. `place_order` now writes
  `earn_pending` rows with reason "Pending on order SM-... (credited on
  delivery)", which fall to the strip branch and keep the "Pending" wording;
  `admin_set_order_status` inserts a separate `earn` row on promotion. The
  number is stripped, so no leak, but check DBT-13's
  `loyalty_reason_no_order_number_test.sql` for `earn_pending` and `expire`.
- **MCA (checkout).** `apps/mobile/src/services/api.ts:540` maps a missing
  preview figure to 0 (`Number(row.loyalty_points_earned ?? 0)`), so a NULL
  from `preview_loyalty_points` displays as "earn 0" rather than hiding the
  line. Only two SQL suites call the RPC, and neither is NULL-safe
  (F-DBT-12-001).
- **DBT, comped delivery.** No SQL suite places a comped delivery order with
  `loyalty_pickup_only = false` (F-DBT-12-002, mutant M13).
