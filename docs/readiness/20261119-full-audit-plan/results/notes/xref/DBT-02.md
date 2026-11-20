# DBT-02 cross-references: suite to migration map

| Suite | Migration(s) it covers | Effective objects it calls | Not exercised by this suite |
| --- | --- | --- | --- |
| `admin_push_closure_notifications_test.sql` | `20260928120000` | `admin_push_enqueue_availability`, `admin_push_enqueue_delivery` (via audit-row inserts), `admin_push_availability_copy`, `admin_push_duration_ar/en`, `claim_admin_push_notifications`, `finalize_admin_push_notification`, `invoke_admin_push_dispatch`, `set_product_snooze`, `clear_product_snooze` | `verify_admin_push_dispatch_signature`; `admin_push_delivery_copy` directly; the expired-lease arm of the claim and its limit clamp (F-DBT-02-003); the driver's signed `net.http_post` branch (harness has no Vault secrets) |
| `admin_push_subscriptions_test.sql` | `20260927120000` | `save_admin_push_subscription`, `delete_admin_push_subscription`, `admin_push_state` | the AAL2 half of `is_admin()` on all three (F-DBT-02-001); the 22023 empty-argument branch of `save_admin_push_subscription`; `device_count` and `vapid_public_key` fields of `admin_push_state` |
| `admin_ranged_orders_and_stats_test.sql` | `20260806130000`; the CASE 9 window is now defined by `20261006120000` | `admin_list_orders_for_range`, `admin_order_stats`, `admin_list_orders_with_items` | AAL2 half of `is_staff()` (harness, F-SQH-01-006); `p_limit` of 0 or negative in `admin_list_orders_with_items` (`greatest(1, p_limit)`) |
| `admin_search_phone_normalization_test.sql` | `20260827090000` (only later definition of `admin_search_role_candidates`; earlier one in `20260810141000`) | `admin_search_role_candidates`, indirectly `normalize_ksa_e164` | the `p_limit` clamp; email search; the bare-digit fallback for non-Saudi stored numbers (F-DBT-02-004) |
| `advisor_fixes_test.sql` | `20261017120000`; restores `jwt_has_aal2` from `20260810142000:23-30` (byte-equal body) | policy `checkout_sessions_select_own`, 21 FK indexes, `place_order` / `compute_order_snapshot` hashes | write paths on `checkout_sessions` (only SELECT is tested, by design) |

Notes for later packages:

- Every DBT-02 suite except `advisor_fixes` relies on the harness
  `jwt_has_aal2() = true`, so none of them can detect an admin gate losing
  AAL2. See F-SQH-01-006 (general) and F-DBT-02-001 (a suite that claims
  otherwise).
- `admin_search_phone_normalization_test.sql` and `advisor_fixes_test.sql` do
  not `\set ON_ERROR_STOP on`; they depend on `run.sh` passing
  `-v ON_ERROR_STOP=1`. 79 of the 99 suites in `supabase/tests/` lack the line
  (`grep -L ON_ERROR_STOP supabase/tests/*.sql | wc -l`), so a manual
  `psql -f` run of any of them reports exit 0 after a failed case.
- The closure suite depends on `supabase/seed.sql` (branch
  `b0000000-…-0001`, "Riyadh - Olaya"), which `run.sh` loads.
- Measured on the clone: of the 13 `%admin_push%` functions, only
  `save_admin_push_subscription`, `delete_admin_push_subscription` and
  `admin_push_state` are executable by `authenticated`; none by `anon`.
