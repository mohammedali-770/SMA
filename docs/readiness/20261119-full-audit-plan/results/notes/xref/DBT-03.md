# DBT-03 cross-references: suite to migration map

| Suite                                      | Migration(s) it covers                                                                   | Effective objects it calls                                                                                                                                         | Not exercised by this suite                                                                                                                                                                                        |
| ------------------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `alert_recovery_email_pairing_test.sql`    | `20260913120000` (last of three definitions; earlier `20260723090000`, `20260903120000`) | `operations_alerts_outbox_for_event`, `operations_alerts_render_event` (indirectly)                                                                                | `processing` opening, cap boundary at 4, `dispatch_language = 'ar'` (F-DBT-03-001); every trigger on `operations_alert_outbox` / `operations_alert_events` (suite runs under `session_replication_role = replica`) |
| `anon_role_helper_exposure_test.sql`       | `20260810143000`                                                                         | `current_app_role`, `is_admin`, `is_staff` grants; policies on `branches`, `categories`, `products`, `modifiers`, `branch_delivery_zones`                          | `product_variants` and every other table; `is_branch_operator`, `is_call_center` grants (F-DBT-03-002)                                                                                                             |
| `audit_trail_test.sql`                     | `20261007120000`                                                                         | `audit_order_status_change`, `audit_admin_table_change` (UPDATE arm), `audit_rows_are_append_only`, `record_admin_action`, `admin_set_order_status`, `place_order` | INSERT/DELETE arms; triggers on `categories`, `product_variants` (F-DBT-03-003); a customer-initiated status change (`actor_role = customer`); owner DDL bypass (F-DBT-03-004)                                     |
| `branch_availability_health_card_test.sql` | `20260820160000`; snapshot effective from `20261016120000`, derive from `20260914120000` | `operations_health_summary`, `operations_alerts_derive`, `operations_alerts_derive_pre_stranded` (existence)                                                       | overdue modifier and area timers; the `branch_variant_availability` axis (covered by `health_card_variant_coverage_test.sql`, other package); mute preserving other conditions (F-DBT-03-005)                      |
| `branch_availability_retention_test.sql`   | `20260822090000`; sweep effective from `20260923120000`                                  | `branch_availability_sweep`, cron job `branch-availability-sweep`                                                                                                  | the overlap guard behaviourally (needs a second session); `variants_reopened`, `modifiers_reopened` counters                                                                                                       |

Notes for later packages:

- None of the five suites sets `\set ON_ERROR_STOP`; they depend on `run.sh`
  passing `-v ON_ERROR_STOP=1`.
- `branch_availability_sweep` inserts its `running` ledger row before taking
  `pg_try_advisory_xact_lock`, so an overlapped tick writes a `failed` row with
  `safe_error_code = 'overlap_skipped'`. The health card reads the latest run's
  status (case C of the card suite treats `failed` as `sweep_failing`). Whether
  an overlap row can raise a `sweep_failing` warning is for the DBM package that
  owns `20260923120000` / `20260820160000` to settle; not checked here.
- On a fresh CI database `operations_health_summary()` reports
  `overall_state = failing` (driven by `order_integrity`), which makes any
  suite assertion of the form "overall state unchanged" vacuous unless the
  suite first makes the baseline healthy.
- The audit tables' append-only control is a trigger; the table owner can
  disable it (measured with a non-superuser owner on a clone). Live owner of
  `admin_action_audit` / `order_status_audit` is unknown.
- Bootstrap reliance: these suites write `cron.job` and `cron.job_run_details`
  directly, insert `auth.users` with only `id, email`, and use `set local role`
  to `anon` / `authenticated` / `service_role`. The local runner is a superuser
  (`root`), unlike Supabase's `postgres`.
