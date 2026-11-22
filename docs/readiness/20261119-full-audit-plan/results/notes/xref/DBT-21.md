# DBT-21 cross-references: suite to function map

Read from the template (`sma_chain_template`) definitions at the pinned tree,
with `pg_get_functiondef` and `pg_policy`. Detail and mutant results are in
`results/findings/DBT-21.md`.

| Suite | Functions and objects it exercises | Branches not exercised by this suite |
| --- | --- | --- |
| `platform_rollup_suppression_test.sql` | `operations_alerts_derive`, `operations_alerts_apply_rollup_correlation` (last defined in `20260914120000_platform_rollup_suppression.sql`) | `database_jobs` as a rollup driver, in this or any rollup suite (F-DBT-21-001); case 3 returns at the no-driver early exit, so the severity filter is guarded by case 11c only (F-DBT-21-002) |
| `product_variants_guest_read_test.sql` | `product_variants` policies `product_variants_select_*` as `anon`, the `products` join, a generic anon-read sweep over policy-admitted tables | the AAL2 half of `is_staff()` (harness stubs `current_app_role` and `jwt_has_aal2`); views, and tables where anon lacks `SELECT` (F-DBT-21-003) |
| `promo_disclosure_test.sql` | `validate_coupon(text, numeric)`, `compute_campaign_discount(text, uuid, numeric, numeric, uuid)`, policy `campaigns_select_public` | null message and null valid-path discount (F-DBT-21-004); the `is_active`, `starts_at` and `ends_at` conjuncts of `campaigns_select_public` (pinned instead by `discounts_campaigns_test.sql`, F-DBT-21-005) |
| `prune_operational_run_history_test.sql` | `prune_operational_run_history(integer)` (last defined in `20261001120000_prune_operational_run_history.sql`), `operations_health_summary`, its cron schedule and grants | the two integrity "newest success" keeper arms are each redundant in the fixture (F-DBT-21-006) |
| `refund_cancelled_paid_orders_test.sql` | `set_order_refund_enrollment`, `open_order_refund_record()` (last defined in `20261018120000_refund_cancelled_paid_orders.sql`), grants, money-path hashes | refund amount source and the choice among several paid rows, in this and the nine other suites naming `order_refunds` (F-DBT-21-007) |

Other notes for later packages:

- F-DBT-21-007 relies on two upstream invariants read from the template body of
  `confirm_order_payment(uuid,text,text,numeric,jsonb)`: the paid amount must
  equal `orders.total`, and a second payment on a paid order is refused
  (`order_already_paid_by_another_payment`). Whether every Edge Function writer
  of `payment_records` (Moyasar functions) keeps both was not traced here; for
  the EFP packages.
- The rollup correlation's literal driver list must mirror the five arguments of
  `operations_health_overall_state`; no suite asserts that parity. For the DBM
  package owning `20260914120000`.
- No suite in this package is in `.github/sql-ci/known-failing.txt`.
