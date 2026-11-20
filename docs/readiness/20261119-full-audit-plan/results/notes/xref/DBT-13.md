# DBT-13 cross-references (suite to migration map, unexercised objects)

## Suites to migrations

| Suite                                     | Migrations it claims to cover                                                          | Effective objects it calls                                                                                                                                      |
| ----------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loyalty_reason_no_order_number_test.sql` | 20260724130000, 20260724190000; case C also 20260918120000                             | `text_has_internal_order_number`, `loyalty_safe_reason` (via trigger), `set_loyalty_safe_reason`, `place_order`, `admin_set_order_status`                       |
| `manual_only_pos_resend_test.sql`         | 20260813143000 (effective bodies later redefined by 20261012120000 for the resend RPC) | `claim_lazywait_sync_batch`, `request_customer_pos_resend`, triggers `aa_normalize_known_pos_failure_for_manual_resend`, `enforce_customer_manual_resend_limit` |
| `menu_display_order_test.sql`             | 20260827150000                                                                         | `reorder_categories`, `reorder_products`                                                                                                                        |
| `moyasar_begin_attempt_test.sql`          | 20260824100000, 20261003120000                                                         | `begin_payment_attempt`, `begin_session_attempt`                                                                                                                |

## Objects in these migrations that no suite in this package exercises

- `normalize_manual_pos_sync_notification` (trigger on `notification_log`):
  dropping it passes this package and lazywait_fencing,
  lazywait_presend_concurrency (run without dblink conninfo, so its dblink
  cases skipped), order_confirmation_state_machine.
- `claim_lazywait_sync_one` (redefined in 20260813143000): not called here.
- `customer_manual_pos_resend_eligibility`: reached only through the resend
  RPC's accepted path; none of its refusal branches is hit by this package.
- `begin_payment_attempt` / `begin_session_attempt` `unique_violation`
  branches: no suite calls these RPCs from a second session.
- `payment_records_one_active_idx`, `payment_records_one_active_session_idx`:
  not asserted anywhere (`grep -l one_active supabase/tests/*.sql` is empty;
  positive control `provider_checkout_ref_idx` finds the Moyasar suite).
- The `not exists (… type = 'earn')` promotion guard in
  `admin_set_order_status`: unreachable by a repeated delivery (the no-op
  return fires first), and no suite reaches it another way.
- `insert_order_from_snapshot` loyalty clamp (`least(v_redeemed,
v_bal_start)`): see F-DBM-04-002, F-DBM-18-001, F-DBM-27-001; no suite
  exercises it.

## Harness differences that matter for these suites

- `jwt_has_aal2()` is replaced by `select true` (`.github/sql-ci/harness.sql`),
  so the menu suite's admin gate and `admin_set_order_status` are exercised on
  the role half of `is_admin()` only. The AAL2 half is not tested here.
- `current_app_role()` reads `test.is_admin` / `test.is_staff` first. In the
  loyalty suite `test.is_admin = 'true'` stays set while `place_order` runs for
  the "customer" (case C); harmless today because `place_order` consults no
  role.
- Most cases run as the connecting superuser with GUC impersonation, so RLS is
  bypassed except in loyalty E2 (`set local role authenticated`). The menu
  and Moyasar suites never switch role; their privilege checks are
  `has_function_privilege` predicates, not calls as the role.
- The template includes `supabase/seed.sql` (2 branches, 4 products at the
  time of this read); the loyalty and menu suites scope their counts to their
  own fixture ids, the loyalty E scan does not (it scans every row, which is
  correct for its purpose).
