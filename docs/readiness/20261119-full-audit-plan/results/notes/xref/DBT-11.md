# DBT-11 cross-references (Lazywait variant import and loyalty suites)

Suite to function map, from the calls in each file, against the effective
definitions on a template clone.

| Suite                                  | Functions called                                                                                                                                 | Untested here                                                                                                                                                                       |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lazywait_variant_import_test.sql`     | `import_lazywait_catalog` (as admin only)                                                                                                        | the `is_admin()` refusal (F-DBT-11-005); mixed id-less plus real tier (F-DBT-11-004, defect F-DBM-17-002); branches step 3; add-on groups; untiered side of step 4b                |
| `loyalty_earn_on_settlement_test.sql`  | `place_order`, `admin_set_order_status` (preparing, ready, delivered, cancelled)                                                                 | `out_for_delivery` path; delivery-type orders (all cases are pickup); the promotion's own `not exists` guard (F-DBT-11-001); what happens to an `earn_pending` row after cancellation |
| `loyalty_earn_snapshot_path_test.sql`  | `compute_order_snapshot` (4 and 7 arguments), `insert_order_from_snapshot`, `admin_set_order_status`                                             | snapshot redemption larger than the live balance (see F-DBM-18 / F-DBM-27-001); unpaid online snapshot order                                                                       |
| `loyalty_expiry_test.sql`              | `run_loyalty_expiry`, trigger `set_loyalty_expiry_next_run`, `loyalty_next_expiry_on`, RLS on `loyalty_transactions` as `authenticated`        | the `loyalty-expiry` cron job itself; an `earn_pending` promoted after a reset; the `ran=false, reason=scheduled` branch's next value                                                |

Notes for other packages:

- For SQH-01: as in DBT-09, `jwt_has_aal2()` is `select true` in
  `.github/sql-ci/harness.sql`, so none of these suites tests the AAL2 half of
  `is_admin()`. `current_app_role()` maps `test.is_staff = true` to
  `accountant`.
- For DBM-17 (importer): F-DBM-17-002 reproduces on the effective importer
  (product `5.75 | active | lazywait_price_id null` with an active tier at
  11.50).
- For DBM-26 (`20260918120000`): `where order_id = v_order.id and type = 'earn'`
  appears twice in the effective `admin_set_order_status` (migration lines 664
  and 773), so any source check on that text cannot tell the two apart.
- Time: `run_loyalty_expiry` and the trigger both use `current_date` in the
  session time zone (`Etc/UTC` on the clone). The suite uses the same
  `current_date`, so it is not time-zone sensitive; a Riyadh-calendar reset is
  not what the code computes.
- Effective EXECUTE (template clone): `import_lazywait_catalog` is granted to
  `authenticated` and `service_role`; `run_loyalty_expiry` is closed to `anon`
  and `authenticated` (asserted by the suite's case 7).
