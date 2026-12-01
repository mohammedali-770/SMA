# sql: local SQL chain and suites (PLAN.md 7.1 items 4 and 7)

Worktree: `/tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/wt/dyn-sql` at commit 6220ee3 (detached). Full log: `sql.log` (ANSI colour removed; runs of 9 or more digits shortened to 6 digits plus `x`, which also touches migration version stamps and a few UUID tails).

## Environment note, and a template rebuild

- `.github/sql-ci/run.sh` DROPS AND REBUILDS the database `sma_chain_template` (and per-suite clones `sma_suite_N`, and `sma_chain_replay`, all dropped at the end of each step). It was allowed to do so because the orchestrator said no other agent was using the database. The template that remains is the product of this run: bootstrap.sql, 169 migrations, harness.sql, seed.sql. The `audit_*`, `ap_tpl`, `rv_*` databases of other agents were not touched.
- Cluster 16/main was stopped; started with `pg_ctlcluster 16 main start` (PostgreSQL 16.15, PostGIS, dblink, pg_cron and pg_net available).
- The script was run with `PGHOST=127.0.0.1 PGUSER=postgres`. The previous (pinned-tree) run used the unix socket as OS user root. See the server_input_bounds_test section below for why that matters.

## Command 1: the whole chain and all suites

- Command: `PGHOST=127.0.0.1 PGUSER=postgres .github/sql-ci/run.sh > results/dynamic/sql.log 2>&1`
- Working directory: `/tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/wt/dyn-sql`
- Exit code: 0
- Duration: 76 s
- Summary lines (last of the output):

```
  migrations : 169 applied (clean re-run: no — report only)
  suites     : 106 run, 104 passed, 2 quarantined, 0 NEW failures
  existing   : the change applied onto existing rows and every check held

No new failures: 104/106 suites pass against a fresh 169-migration database (2 quarantined).
```

- "New failures (not quarantined)": the heading was NOT printed; there are no such lines. "Quarantined but now PASSING" was not printed either (no stale quarantine entries).
- Totals: 169 migrations applied in order without error (0 failed); 106 suites: 104 pass, 0 fail, 2 quarantined. The plan said 99 suites; the tip has 106 (7 more since the pinned commit).
- The earlier run on the pinned tree had 1 failure (server_input_bounds_test.sql); there are none now.

### Quarantined suites (both still fail, as recorded in `.github/sql-ci/known-failing.txt`)

| Suite                            | Error when run on its own against a clone of the template                                                                         |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| lazywait_mapping_test.sql        | `ERROR: STATUS products.total` (supabase/tests/lazywait_mapping_test.sql:132)                                                     |
| lazywait_sync_scheduler_test.sql | `ERROR: READONLY FAILED: vault.decrypted_secrets.decrypted_secret must be read-only (use create_secret/update_secret)` (line 280) |

### Idempotence step (REPORT ONLY in the script, not a failure)

Re-applying the chain onto a clone reported 10 files that do not re-run cleanly: 202607x_whatsapp_otp, 202607x_lazywait_sync_scheduler, 202607x_activate_operations_alerts_digest_cron, 202607x_payment_refund_scheduler, 202608x_comp_members, 202610x_cancelled_orders_guard, 202610x_payment_refund_visibility, 202610x_refund_retry_backoff, 202610x_catalog_delete_open_checkout_guard, 202610x_pos_resend_refund_guards. See finding F-DYN-sql-002.

### Existing-data stage (REPORT ONLY)

Passed: newest file re-applied onto a database with rows; no business row disappeared, balances equal ledgers, at most one earn per order, smoke order placed and settled, fingerprint diff empty.

## server_input_bounds_test.sql: passes now, and why

Result: `ok server_input_bounds_test.sql` in the full run. I also ran it alone against a fresh clone of the template with the same `test.dblink_conninfo` setting: exit 0, CASES 1 to 12 all printed, including `CASE 11 ok: two sessions at the limit, B waited o...` (the concurrency case that needs a second session). It did not skip.

Why it failed on the pinned tree: CASE 11 opens a second session with `dblink_connect`, whose connection string comes from `host=${PGHOST:-127.0.0.1} ...`. With `PGHOST=/var/run/postgresql` the dblink call, which runs inside the server as OS user postgres, connected over the unix socket as database user root and pg_hba.conf has `local all all peer`, so the error was `Peer authentication failed for user "root"` (line 827 of the suite). That is an environment problem (client/server user mismatch), not a defect in the suite or the migration. Now `PGHOST=127.0.0.1` makes the conninfo a TCP connection, and pg_hba.conf has `host all all 127.0.0.1/32 trust`, so the second session connects. The same trick fixes every suite that needs a second session.

## Per-suite results (106)

All "pass" lines are exit code 0 of `psql -v ON_ERROR_STOP=1 -f <suite>`; the quarantined ones fail with the errors above and are accepted by the gate.

| Result      | Suite                                              |
| ----------- | -------------------------------------------------- |
| pass        | account_deletion_fencing_test.sql                  |
| pass        | account_deletion_lock_test.sql                     |
| pass        | account_deletion_manual_review_resolution_test.sql |
| pass        | account_deletion_resolution_note_privacy_test.sql  |
| pass        | account_deletion_test.sql                          |
| pass        | address_single_default_test.sql                    |
| pass        | admin_lazywait_sync_monitor_test.sql               |
| pass        | admin_loyalty_stats_test.sql                       |
| pass        | admin_push_closure_notifications_test.sql          |
| pass        | admin_push_subscriptions_test.sql                  |
| pass        | admin_ranged_orders_and_stats_test.sql             |
| pass        | admin_search_phone_normalization_test.sql          |
| pass        | advisor_fixes_test.sql                             |
| pass        | alert_recovery_email_pairing_test.sql              |
| pass        | anon_role_helper_exposure_test.sql                 |
| pass        | audit_trail_test.sql                               |
| pass        | branch_availability_health_card_test.sql           |
| pass        | branch_availability_retention_test.sql             |
| pass        | branch_availability_snooze_test.sql                |
| pass        | branch_delivery_control_test.sql                   |
| pass        | branch_delivery_requests_test.sql                  |
| pass        | branch_reference_entries_test.sql                  |
| pass        | branch_variant_availability_test.sql               |
| pass        | cancelled_order_followups_test.sql                 |
| pass        | cancelled_orders_guard_test.sql                    |
| pass        | cash_order_input_match_test.sql                    |
| pass        | catalog_delete_open_checkout_guard_test.sql        |
| pass        | catalog_image_url_checks_test.sql                  |
| pass        | checkout_preview_parity_test.sql                   |
| pass        | checkout_session_address_fk_test.sql               |
| pass        | checkout_session_input_match_test.sql              |
| pass        | comp_members_test.sql                              |
| pass        | coupon_code_identity_guard_test.sql                |
| pass        | customer_push_device_counts_test.sql               |
| pass        | db_advisor_hardening_test.sql                      |
| pass        | discounts_campaigns_test.sql                       |
| pass        | drop_push_devices_admin_select_test.sql            |
| pass        | drop_tap_payment_rpcs_test.sql                     |
| pass        | erasure_phone_normalization_test.sql               |
| pass        | export_my_data_test.sql                            |
| pass        | health_card_variant_coverage_test.sql              |
| pass        | lazywait_addon_group_import_test.sql               |
| pass        | lazywait_confirmation_lifecycle_test.sql           |
| pass        | lazywait_delivery_sync_test.sql                    |
| pass        | lazywait_fencing_test.sql                          |
| quarantined | lazywait_mapping_test.sql                          |
| pass        | lazywait_presend_concurrency_test.sql              |
| pass        | lazywait_reap_test.sql                             |
| pass        | lazywait_requeue_test.sql                          |
| pass        | lazywait_sync_health_summary_test.sql              |
| quarantined | lazywait_sync_scheduler_test.sql                   |
| pass        | lazywait_variant_import_test.sql                   |
| pass        | loyalty_earn_on_settlement_test.sql                |
| pass        | loyalty_earn_snapshot_path_test.sql                |
| pass        | loyalty_expiry_test.sql                            |
| pass        | loyalty_item_exclusion_test.sql                    |
| pass        | loyalty_multipliers_test.sql                       |
| pass        | loyalty_pickup_only_test.sql                       |
| pass        | loyalty_points_reservation_test.sql                |
| pass        | loyalty_reason_history_safe_test.sql               |
| pass        | loyalty_reason_no_order_number_test.sql            |
| pass        | manual_only_pos_resend_test.sql                    |
| pass        | menu_display_order_test.sql                        |
| pass        | moyasar_begin_attempt_test.sql                     |
| pass        | moyasar_only_payments_test.sql                     |
| pass        | operations_alert_email_dispatch_test.sql           |
| pass        | operations_alerts_activation_test.sql              |
| pass        | operations_alerts_digest_test.sql                  |
| pass        | operations_automation_cron_health_test.sql         |
| pass        | operations_digest_external_delivery_line_test.sql  |
| pass        | operations_health_center_test.sql                  |
| pass        | ops_change_events_test.sql                         |
| pass        | ops_roles_test.sql                                 |
| pass        | order_cancellation_integrity_test.sql              |
| pass        | order_confirmation_state_machine_test.sql          |
| pass        | order_flow_alert_condition_test.sql                |
| pass        | order_flow_health_card_test.sql                    |
| pass        | order_integrity_stranded_health_test.sql           |
| pass        | order_integrity_watchdog_test.sql                  |
| pass        | order_item_notes_test.sql                          |
| pass        | order_modifier_contract_test.sql                   |
| pass        | order_note_length_test.sql                         |
| pass        | order_read_contracts_test.sql                      |
| pass        | order_refund_claim_liveness_test.sql               |
| pass        | otp_login_rate_limit_test.sql                      |
| pass        | otp_retention_sweep_test.sql                       |
| pass        | payment_records_retention_and_limits_test.sql      |
| pass        | payment_refund_visibility_test.sql                 |
| pass        | place_order_modifier_availability_test.sql         |
| pass        | place_order_variants_test.sql                      |
| pass        | platform_rollup_suppression_test.sql               |
| pass        | pos_resend_refund_guards_test.sql                  |
| pass        | product_variants_guest_read_test.sql               |
| pass        | promo_disclosure_test.sql                          |
| pass        | prune_operational_run_history_test.sql             |
| pass        | refund_cancelled_paid_orders_test.sql              |
| pass        | refund_retry_backoff_test.sql                      |
| pass        | refund_trigger_execute_privilege_test.sql          |
| pass        | require_address_description_test.sql               |
| pass        | rls_initplan_live_board_order_year_test.sql        |
| pass        | security_performance_hardening_test.sql            |
| pass        | server_input_bounds_test.sql                       |
| pass        | staff_access_directory_test.sql                    |
| pass        | staff_account_deletion_test.sql                    |
| pass        | staff_mfa_aal2_test.sql                            |
| pass        | staff_role_administration_test.sql                 |

## Command 2: schema dump from the resulting database

- Commands (working directory: the same worktree; `PGHOST=127.0.0.1 PGUSER=postgres`): `pg_dump -s -d sma_chain_template --no-comments`, then `psql -Atc "select jobid, schedule, jobname, active, command from cron.job order by jobid"` and `psql -Atc "select extname, extversion from pg_extension"`, concatenated into `results/dynamic/effective-schema-tip.sql`.
- Exit code: 0 for each. Duration: a few seconds. Output: 26,627 lines. Runs of 9 or more digits shortened to 6 digits plus `x` per the audit rule.
- Contents: all schemas (public, auth shim, storage, vault shim, cron, extensions), 69 base tables plus 1 view in public, 249 functions in public, 87 policies in public plus 8 on storage.objects, 99 triggers in public plus 2 on auth.users, 251 indexes in public, ACLs and default privileges, 12 cron jobs, extension list.
- The dump models the harness (bootstrap.sql and harness.sql shims), not Supabase itself: auth.uid, is_admin helpers and the vault view are shims.

## Command 3: comparison with docs/reference/database.md

Done with `psql` catalog queries and a parse of the generated document; scratch files in `scratchpad/dyn-sql-work/`. Result in `schema-vs-reference.md`.
