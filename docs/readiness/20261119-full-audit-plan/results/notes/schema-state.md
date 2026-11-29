# Schema state: what each object is now, and which migration last defined it

## Sources merged

- `notes/schema-state/` (42 package notes: DBM-01 to DBM-39 except DBM-08, DBM-32 and DBM-38 which are covered by slices, plus DOC-14, DRF-02, SQH-01, WAD-01 and WAD-04). Each was written at the pinned commit `fe53628` and says, per object, where it is defined and whether that definition is still in force. Their full text is kept in part 6.
- `notes/slices/DBM-08-*`, `DBM-32-*`, `DBM-36-*`, `DBM-38-*` (8 slice records for the four files too large to read whole); only their "Schema state" sections are merged here (part 7).
- `results/dynamic/effective-schema-tip.sql`: the effective schema at the default-branch tip `6220ee3` (169 migrations, harness, seed, PostgreSQL 16.15). `results/dynamic/effective-schema.sql`: the same at the pinned commit (162 migrations). `results/dynamic/schema-vs-reference.md`: both compared with `docs/reference/database.md` (kept in part 5).
- `supabase/migrations/` at the tip: parsed for the last literal statement that creates, alters or drops each object (parts 3 and 4).

## What this is, and what it is not

The state is the effective schema of the **local migration chain**, not Production. The chain includes `20260824100000_moyasar_payment_provider.sql`, which Production has not applied by owner decision (CLAUDE.md sections 6 and 8), so wherever that file touches an object the local end state can differ from Production. Production state is Phase 7 and is not read here.

"Last defined in" is derived by script from literal statements in the migrations, ordered by file name (the chain order). It misses objects created inside `execute format(...)` loops or `DO` blocks (shown as `dynamic`), so treat `dynamic` as "read the package note", not as "undefined". Migrations are written `YYYYMMDD_slug` in this file; the full 14-digit version is the file name under `supabase/migrations/`. The per-package notes in part 6 use the full names.

## 1. State at a glance, and what differs between the pinned commit and the tip

| Object family                                                                       | Pinned commit `fe53628` | Tip `6220ee3` | `docs/reference/database.md` (tip) |
| ----------------------------------------------------------------------------------- | ----------------------: | ------------: | ---------------------------------: |
| Migration files                                                                     |                     162 |           169 |                                n/a |
| Base tables in `public`                                                             |                      67 |            69 |                                 69 |
| Views                                                                               |                       1 |             1 |                         not listed |
| Functions (names / overloads)                                                       |               239 / 240 |     248 / 249 |                          251 names |
| `SECURITY DEFINER` functions                                                        |                     182 |           185 |                                n/a |
| Policies in `public` (+ on `storage.objects`)                                       |                 86 (+8) |       87 (+8) |               90 (statement count) |
| Triggers in `public`                                                                |                      91 |            99 |                           90 names |
| Explicit `CREATE INDEX` in `public` (251 indexes in all at the tip, including keys) |                     171 |           171 |                         not listed |
| Cron jobs                                                                           |  not in the pinned dump |            12 |                         not listed |

Migrations added between the two commits: `20261019_loyalty_points_reservation`, `20261020_checkout_session_input_match`, `20261021_catalog_delete_open_checkout_guard`, `20261022_pos_resend_refund_guards`, `20261023_payment_records_retention_and_limits`, `20261024_cash_order_input_match_expired_session_lookup`, `20261124_catalog_image_url_checks`.

### Tables and columns

Tables added at the tip: `loyalty_redemption_shortfalls`, `order_input_fingerprints`. Tables removed: none.

| Table               | Columns added at the tip | Columns removed |
| ------------------- | ------------------------ | --------------- |
| `checkout_sessions` | `input_fingerprint`      |                 |

### Functions

Added at the tip (9): `checkout_input_fingerprint`, `checkout_session_drop_attempt_records`, `checkout_session_may_still_capture`, `checkout_snapshot_references_catalog`, `enforce_checkout_session_item_notes`, `guard_catalog_delete_open_checkout`, `guard_order_progress_refund`, `is_https_image_url`, `loyalty_points_reserved`.

Removed at the tip (0): none.

Body changed between the two dumps (13; bodies compared after runs of six or more digits were normalised, because the two dumps shortened digit runs differently): `admin_set_order_status`, `anonymize_account_data`, `begin_checkout_session`, `begin_lazywait_create_attempt`, `begin_session_attempt`, `claim_order_refund`, `import_lazywait_catalog`, `insert_order_from_snapshot`, `place_customer_order`, `place_order`, `request_customer_pos_resend`, `requeue_lazywait_order`, `set_order_number`.

### Policies, triggers, indexes

Policies added: `loyalty_redemption_shortfalls_admin_read` on `loyalty_redemption_shortfalls`. Policies removed: none.

Policies whose command or role list changed: none.

Triggers added: `append_only_rows` on `loyalty_redemption_shortfalls`, `append_only_truncate` on `loyalty_redemption_shortfalls`, `set_orders_refund_progress_guard` on `orders`, `trg_checkout_sessions_drop_attempt_records` on `checkout_sessions`, `trg_checkout_sessions_item_note_length` on `checkout_sessions`, `trg_modifiers_guard_open_checkout` on `modifiers`, `trg_product_variants_guard_open_checkout` on `product_variants`, `trg_products_guard_open_checkout` on `products`. Triggers removed: none.

Indexes added: none. Indexes removed: none.

The DELTA packages (`results/delta/DELTA-01.md` to `DELTA-07.md`) read the seven added migrations and the changed suites and functions; this file only records that they exist and what objects they add.

## 2. Extensions, cron jobs and the harness's effect

Extensions in the local database: pg_cron 1.0, pg_net 1.0, pgcrypto 1.3, plpgsql 1.0, postgis 3.4.2. `auth`, `storage`, `vault`, `cron` and `net` are harness stubs from `.github/sql-ci/bootstrap.sql`, not Supabase's; `harness.sql` replaces `auth.uid()`, `current_app_role()` and `jwt_has_aal2()` (the last returns true), so the AAL2 half of `is_admin()` and `is_staff()` is untestable locally (see `sql-test-map.md`).

| Job                           | Schedule      | Calls                               | Defined in                                        |
| ----------------------------- | ------------- | ----------------------------------- | ------------------------------------------------- |
| `account-deletion-processor`  | `* * * * *`   | `invoke_account_deletion_processor` | `20260716_account_deletion_scheduler_job`         |
| `lazywait-sync`               | `* * * * *`   | `invoke_lazywait_sync_processor`    | `20260720_lazywait_sync_scheduler`                |
| `order-integrity-watchdog`    | `*/2 * * * *` | `order_integrity_watchdog`          | `20260721_order_integrity_watchdog`               |
| `operations-alerts-evaluator` | `*/5 * * * *` | `operations_alerts_evaluate`        | `20260723_activate_operations_alerts_digest_cron` |
| `operations-digest-generator` | `0 * * * *`   | `operations_digest_generate`        | `20260723_activate_operations_alerts_digest_cron` |
| `payment-refund-worker`       | `*/5 * * * *` | `invoke_payment_refund_processor`   | `20260729_payment_refund_scheduler`               |
| `branch-availability-sweep`   | `* * * * *`   | `branch_availability_sweep`         | `20260820_branch_availability_sweeper`            |
| `operations-alert-dispatch`   | `*/5 * * * *` | `invoke_operations_alert_dispatch`  | `20260903_operations_alert_dispatch_scheduler`    |
| `loyalty-expiry`              | `20 0 * * *`  | `run_loyalty_expiry`                | `20260909_loyalty_expiry`                         |
| `otp-retention-sweep`         | `40 0 * * *`  | `purge_expired_otp_records`         | `20260911_otp_retention_sweep`                    |
| `admin-push-dispatch`         | `* * * * *`   | `invoke_admin_push_dispatch`        | `20260928_admin_push_closure_notifications`       |
| `operational-history-prune`   | `10 1 * * *`  | `prune_operational_run_history`     | `20261001_prune_operational_run_history`          |

## 3. Tables, with the migration that created and last altered each

`RLS` is row-level security enabled; `Policies` counts policies in `public`. `Grants to anon` and `Grants to authenticated` are the table-level privileges in the tip dump (`ALL` appears where the project's default privileges apply and nothing was revoked), followed by the number of columns with their own `SELECT` grant. Columns changed between the commits are in part 1.

| Table                               | Columns | RLS | Policies | Created in                                               | Last altered in                                          | Grants to anon | Grants to authenticated     |
| ----------------------------------- | ------: | --- | -------: | -------------------------------------------------------- | -------------------------------------------------------- | -------------- | --------------------------- |
| `account_deletion_requests`         |      18 | yes |        2 | `20260715_account_deletion`                              | `20260715_account_deletion`                              | none           | SELECT                      |
| `account_deletion_resolution_audit` |       7 | yes |        1 | `20260810_account_deletion_manual_review_resolution`     | `20260810_account_deletion_manual_review_resolution`     | none           | SELECT                      |
| `addresses`                         |      10 | yes |        2 | `20260707_addresses`                                     | `20260707_addresses`                                     | none           | SELECT,INSERT,DELETE,UPDATE |
| `admin_action_audit`                |       9 | yes |        1 | `20261007_audit_trail`                                   | `20261007_audit_trail`                                   | none           | SELECT                      |
| `admin_push_outbox`                 |      17 | yes |        0 | `20260928_admin_push_closure_notifications`              | `20260928_admin_push_closure_notifications`              | none           | none                        |
| `admin_push_subscriptions`          |      12 | yes |        0 | `20260927_admin_push_subscriptions`                      | `20260927_admin_push_subscriptions`                      | none           | none                        |
| `app_settings`                      |      39 | yes |        2 | `20260707_app_settings`                                  | `20261005_server_input_bounds`                           | SELECT         | SELECT,UPDATE               |
| `branch_availability_events`        |      16 | yes |        1 | `20260820_branch_availability_snooze`                    | `20260923_branch_variant_availability`                   | none           | SELECT                      |
| `branch_availability_runs`          |      13 | yes |        0 | `20260820_branch_availability_sweeper`                   | `20260923_branch_variant_availability`                   | none           | none                        |
| `branch_delivery_areas`             |       9 | yes |        1 | `20260820_branch_delivery_control`                       | `20260820_branch_delivery_control`                       | none           | SELECT                      |
| `branch_delivery_events`            |      14 | yes |        1 | `20260820_branch_delivery_control`                       | `20260820_branch_delivery_control`                       | none           | SELECT                      |
| `branch_delivery_requests`          |      13 | yes |        1 | `20260916_branch_delivery_requests`                      | `20261002_staff_actor_fk_set_null`                       | none           | SELECT                      |
| `branch_delivery_zones`             |      12 | yes |        2 | `20260710_delivery_zones`                                | `20260710_delivery_zones`                                | SELECT         | SELECT                      |
| `branch_modifier_availability`      |       8 | yes |        2 | `20260820_branch_modifier_availability`                  | `20260820_branch_modifier_availability`                  | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `branch_product_availability`       |       8 | yes |        2 | `20260707_catalog`                                       | `20260820_branch_availability_snooze`                    | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `branch_reference_entries`          |      11 | yes |        1 | `20260917_branch_reference_entries`                      | `20261002_staff_actor_fk_set_null`                       | none           | SELECT                      |
| `branch_reference_reveals`          |       5 | yes |        1 | `20260917_branch_reference_entries`                      | `20261002_staff_actor_fk_set_null`                       | none           | SELECT                      |
| `branch_variant_availability`       |       8 | yes |        2 | `20260923_branch_variant_availability`                   | `20260923_branch_variant_availability`                   | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `branch_working_hours`              |       6 | yes |        1 | `20260820_branch_delivery_control`                       | `20260820_branch_delivery_control`                       | SELECT         | SELECT                      |
| `branches`                          |      21 | yes |        3 | `20260707_catalog`                                       | `20260820_branch_delivery_control`                       | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `campaign_redemptions`              |       6 | yes |        1 | `20260728_discounts_campaigns`                           | `20260728_discounts_campaigns`                           | none           | SELECT                      |
| `campaigns`                         |      19 | yes |        5 | `20260728_discounts_campaigns`                           | `20260728_discounts_campaigns`                           | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `categories`                        |       8 | yes |        3 | `20260707_catalog`                                       | `20260708_lazywait_integration`                          | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `checkout_sessions`                 |      25 | yes |        1 | `20260712_checkout_sessions`                             | `20261020_checkout_session_input_match`                  | none           | SELECT                      |
| `comp_member_audit`                 |       8 | yes |        1 | `20260826_comp_members`                                  | `20260827_comp_members_by_phone`                         | none           | SELECT                      |
| `comp_members`                      |       8 | yes |        1 | `20260826_comp_members`                                  | `20260827_comp_members_by_phone`                         | none           | none + 2 cols               |
| `coupons`                           |      13 | yes |        1 | `20260707_coupons`                                       | `20260707_coupons`                                       | none           | SELECT,INSERT,DELETE,UPDATE |
| `homepage_banners`                  |      14 | yes |        5 | `20260712_homepage_banners`                              | `20261124_catalog_image_url_checks`                      | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `integration_settings`              |       9 | yes |        0 | `20260707_integration_settings`                          | `20260710_email_integration`                             | none           | none                        |
| `integration_sync_logs`             |       9 | yes |        1 | `20260707_payments_and_sync`                             | `20260707_payments_and_sync`                             | none           | SELECT                      |
| `lazywait_catalog_items`            |      18 | yes |        1 | `20260708_lazywait_catalog_mapping`                      | `20260824_product_variants`                              | none           | SELECT                      |
| `lazywait_catalog_pulls`            |       5 | yes |        1 | `20260708_lazywait_catalog_mapping`                      | `20260708_lazywait_catalog_mapping`                      | none           | SELECT                      |
| `lazywait_sync_requests`            |      11 | yes |        0 | `20260720_lazywait_sync_scheduler`                       | `20260720_lazywait_sync_scheduler`                       | none           | none                        |
| `legal_documents`                   |      13 | yes |        5 | `20260712_legal_documents`                               | `20260712_legal_documents`                               | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `loyalty_multipliers`               |      13 | yes |        4 | `20260910_loyalty_multipliers`                           | `20260910_loyalty_multipliers`                           | none           | SELECT,INSERT,DELETE,UPDATE |
| `loyalty_redemption_shortfalls`     |       8 | yes |        1 | `20261019_loyalty_points_reservation`                    | `20261019_loyalty_points_reservation`                    | none           | SELECT                      |
| `loyalty_transactions`              |       9 | yes |        1 | `20260707_loyalty_audit`                                 | `20260918_loyalty_earn_on_settlement`                    | none           | SELECT                      |
| `modifier_groups`                   |       9 | yes |        2 | `20260707_catalog`                                       | `20260708_lazywait_integration`                          | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `modifiers`                         |      10 | yes |        3 | `20260707_catalog`                                       | `20260708_lazywait_integration`                          | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `notification_log`                  |      16 | yes |        1 | `20260714_push_notifications`                            | `20261007_audit_trail`                                   | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `operations_alert_events`           |       8 | yes |        0 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest`                | none           | none                        |
| `operations_alert_outbox`           |      17 | yes |        0 | `20260723_smart_operations_alerts_digest`                | `20260903_operations_alert_email_dispatch`               | none           | none                        |
| `operations_alert_runs`             |       9 | yes |        0 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest`                | none           | none                        |
| `operations_alert_settings`         |      17 | yes |        0 | `20260723_smart_operations_alerts_digest`                | `20260903_operations_alert_email_dispatch`               | none           | none                        |
| `operations_alert_state`            |      17 | yes |        0 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest`                | none           | none                        |
| `operations_digest_runs`            |      18 | yes |        0 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest`                | none           | none                        |
| `ops_change_events`                 |       4 | yes |        1 | `20260820_ops_change_events`                             | `20260916_branch_delivery_requests`                      | none           | SELECT                      |
| `order_change_events`               |       4 | yes |        1 | `20260724_order_read_contracts`                          | `20260724_order_read_contracts`                          | none           | SELECT                      |
| `order_input_fingerprints`          |       3 | yes |        0 | `20261024_cash_order_input_match_expired_session_lookup` | `20261024_cash_order_input_match_expired_session_lookup` | none           | none                        |
| `order_integrity_alert_outbox`      |      10 | yes |        0 | `20260721_order_integrity_watchdog`                      | `20260721_order_integrity_watchdog`                      | none           | none                        |
| `order_integrity_config`            |       5 | yes |        0 | `20260721_order_integrity_watchdog`                      | `20260721_order_integrity_watchdog`                      | none           | none                        |
| `order_integrity_incidents`         |      24 | yes |        0 | `20260721_order_integrity_watchdog`                      | `20260721_order_integrity_watchdog`                      | none           | none                        |
| `order_integrity_runs`              |      12 | yes |        0 | `20260721_order_integrity_watchdog`                      | `20260721_order_integrity_watchdog`                      | none           | none                        |
| `order_item_modifiers`              |       7 | yes |        1 | `20260707_orders`                                        | `20260707_orders`                                        | none           | SELECT                      |
| `order_items`                       |      13 | yes |        1 | `20260707_orders`                                        | `20260824_product_variants`                              | none           | SELECT + 4 cols             |
| `order_refunds`                     |      19 | yes |        1 | `20260724_order_confirmation_state_machine`              | `20261016_refund_retry_backoff`                          | none           | SELECT                      |
| `order_status_audit`                |       8 | yes |        1 | `20261007_audit_trail`                                   | `20261007_audit_trail`                                   | none           | SELECT                      |
| `orders`                            |      55 | yes |        2 | `20260707_orders`                                        | `20260826_comp_members`                                  | none           | none + 27 cols              |
| `otp_challenges`                    |      17 | yes |        0 | `20260710_whatsapp_otp`                                  | `20260715_account_deletion`                              | none           | none                        |
| `otp_send_reservations`             |       5 | yes |        0 | `20260831_otp_login_rate_limit`                          | `20260831_otp_login_rate_limit`                          | none           | none                        |
| `payment_records`                   |      25 | yes |        1 | `20260707_payments_and_sync`                             | `20261023_payment_records_retention_and_limits`          | none           | SELECT                      |
| `product_modifier_groups`           |       3 | yes |        2 | `20260707_catalog`                                       | `20260707_catalog`                                       | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `product_variants`                  |      12 | yes |        3 | `20260824_product_variants`                              | `20260824_product_variants`                              | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `products`                          |      17 | yes |        3 | `20260707_catalog`                                       | `20261124_catalog_image_url_checks`                      | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `profiles`                          |      11 | yes |        2 | `20260707_profiles`                                      | `20260710_whatsapp_otp`                                  | none           | SELECT + 2 cols             |
| `push_devices`                      |      10 | yes |        1 | `20260714_push_notifications`                            | `20260714_push_notifications`                            | SELECT         | SELECT,INSERT,DELETE,UPDATE |
| `role_change_audit`                 |       7 | yes |        1 | `20260810_staff_role_administration`                     | `20260810_staff_role_administration`                     | none           | SELECT                      |
| `staff_branch_assignments`          |       5 | yes |        1 | `20260820_ops_branch_scoping`                            | `20260820_ops_branch_scoping`                            | none           | SELECT                      |
| `whatsapp_message_logs`             |      10 | yes |        1 | `20260710_whatsapp_otp`                                  | `20260710_whatsapp_otp`                                  | none           | SELECT                      |

## 4. Functions, policies, triggers and indexes: the migration that last defined each

### Functions

`Defs` is the number of literal `create function` statements for the name across the chain (more than one means the earlier ones are superseded, and an earlier body still ran against real data). `Executable by` omits `service_role`. `Changed pinned to tip` compares bodies in the two dumps.

| Function                                        | Defs | First defined                                            | Last defined                                                 | SD  | search_path pinned | Executable by      | Changed pinned to tip |
| ----------------------------------------------- | ---: | -------------------------------------------------------- | ------------------------------------------------------------ | --- | ------------------ | ------------------ | --------------------- |
| `aal_claim_satisfies_staff_mfa`                 |    1 | `20260810_staff_mfa_aal2`                                | `20260810_staff_mfa_aal2:14`                                 | no  | n/a                | service_role only  |                       |
| `address_description_is_usable`                 |    3 | `20260724_require_address_description`                   | `20261005_server_input_bounds:326`                           | no  | n/a                | anon,authenticated |                       |
| `adjust_loyalty_points`                         |    2 | `20260707_loyalty`                                       | `20260707_loyalty_audit:310`                                 | yes | yes                | authenticated      |                       |
| `admin_add_delivery_area`                       |    1 | `20260820_branch_delivery_rpcs`                          | `20260820_branch_delivery_rpcs:236`                          | yes | yes                | authenticated      |                       |
| `admin_clear_staff_branch`                      |    1 | `20260820_ops_branch_scoping`                            | `20260820_ops_branch_scoping:194`                            | yes | yes                | authenticated      |                       |
| `admin_coupon_usage_counts`                     |    1 | `20260919_security_audit_db_hardening`                   | `20260919_security_audit_db_hardening:238`                   | yes | yes                | authenticated      |                       |
| `admin_delete_branch_reference`                 |    1 | `20260917_branch_reference_entries`                      | `20260917_branch_reference_entries:278`                      | yes | yes                | authenticated      |                       |
| `admin_delete_delivery_area`                    |    1 | `20260820_branch_delivery_rpcs`                          | `20260820_branch_delivery_rpcs:302`                          | yes | yes                | authenticated      |                       |
| `admin_lazywait_sync_monitor`                   |    1 | `20261009_admin_lazywait_sync_monitor`                   | `20261009_admin_lazywait_sync_monitor:42`                    | yes | yes                | authenticated      |                       |
| `admin_list_comp_member_audit`                  |    2 | `20260826_comp_members`                                  | `20260827_comp_members_by_phone:456`                         | yes | yes                | authenticated      |                       |
| `admin_list_comp_members`                       |    2 | `20260826_comp_members`                                  | `20260827_comp_members_by_phone:421`                         | yes | yes                | authenticated      |                       |
| `admin_list_orders`                             |    1 | `20260724_order_read_contracts`                          | `20260724_order_read_contracts:132`                          | yes | yes                | authenticated      |                       |
| `admin_list_orders_for_range`                   |    1 | `20260806_admin_ranged_orders_and_stats`                 | `20260806_admin_ranged_orders_and_stats:61`                  | yes | yes                | authenticated      |                       |
| `admin_list_orders_with_items`                  |    5 | `20260724_order_read_contracts`                          | `20261006_rls_initplan_live_board_order_year:240`            | yes | yes                | authenticated      |                       |
| `admin_list_role_change_audit`                  |    1 | `20260810_staff_access_directory`                        | `20260810_staff_access_directory:52`                         | yes | yes                | authenticated      |                       |
| `admin_list_staff`                              |    1 | `20260810_staff_role_administration`                     | `20260810_staff_role_administration:126`                     | yes | yes                | authenticated      |                       |
| `admin_loyalty_stats`                           |    1 | `20261008_admin_loyalty_stats`                           | `20261008_admin_loyalty_stats:49`                            | yes | yes                | authenticated      |                       |
| `admin_order_stats`                             |    1 | `20260806_admin_ranged_orders_and_stats`                 | `20260806_admin_ranged_orders_and_stats:173`                 | yes | yes                | authenticated      |                       |
| `admin_push_availability_copy`                  |    1 | `20260928_admin_push_closure_notifications`              | `20260928_admin_push_closure_notifications:196`              | yes | yes                | service_role only  |                       |
| `admin_push_delivery_copy`                      |    1 | `20260928_admin_push_closure_notifications`              | `20260928_admin_push_closure_notifications:266`              | yes | yes                | service_role only  |                       |
| `admin_push_duration_ar`                        |    1 | `20260928_admin_push_closure_notifications`              | `20260928_admin_push_closure_notifications:167`              | no  | n/a                | service_role only  |                       |
| `admin_push_duration_en`                        |    1 | `20260928_admin_push_closure_notifications`              | `20260928_admin_push_closure_notifications:184`              | no  | n/a                | service_role only  |                       |
| `admin_push_enqueue_availability`               |    1 | `20260928_admin_push_closure_notifications`              | `20260928_admin_push_closure_notifications:304`              | yes | yes                | service_role only  |                       |
| `admin_push_enqueue_delivery`                   |    1 | `20260928_admin_push_closure_notifications`              | `20260928_admin_push_closure_notifications:359`              | yes | yes                | service_role only  |                       |
| `admin_push_state`                              |    1 | `20260927_admin_push_subscriptions`                      | `20260927_admin_push_subscriptions:180`                      | yes | yes                | authenticated      |                       |
| `admin_search_role_candidates`                  |    2 | `20260810_staff_access_directory`                        | `20260827_admin_search_phone_normalization:41`               | yes | yes                | authenticated      |                       |
| `admin_set_comp_member`                         |    2 | `20260826_comp_members`                                  | `20260827_comp_members_by_phone:279`                         | yes | yes                | authenticated      |                       |
| `admin_set_order_status`                        |    4 | `20260724_order_read_contracts`                          | `20261019_loyalty_points_reservation:1082`                   | yes | yes                | authenticated      | yes                   |
| `admin_set_staff_branch`                        |    1 | `20260820_ops_branch_scoping`                            | `20260820_ops_branch_scoping:152`                            | yes | yes                | authenticated      |                       |
| `admin_set_user_role`                           |    1 | `20260810_staff_role_administration`                     | `20260810_staff_role_administration:40`                      | yes | yes                | authenticated      |                       |
| `admin_update_delivery_area`                    |    1 | `20260820_branch_delivery_rpcs`                          | `20260820_branch_delivery_rpcs:270`                          | yes | yes                | authenticated      |                       |
| `admin_upsert_branch_reference`                 |    1 | `20260917_branch_reference_entries`                      | `20260917_branch_reference_entries:182`                      | yes | yes                | authenticated      |                       |
| `admin_upsert_branch_working_hours`             |    1 | `20260820_branch_delivery_rpcs`                          | `20260820_branch_delivery_rpcs:178`                          | yes | yes                | authenticated      |                       |
| `anonymize_account_data`                        |    5 | `20260715_account_deletion`                              | `20261023_payment_records_retention_and_limits:218`          | yes | yes                | service_role only  | yes                   |
| `assert_order_item_modifier_contract`           |    1 | `20260810_order_modifier_contract`                       | `20260810_order_modifier_contract:24`                        | yes | yes                | service_role only  |                       |
| `audit_admin_table_change`                      |    1 | `20261007_audit_trail`                                   | `20261007_audit_trail:295`                                   | yes | yes                | service_role only  |                       |
| `audit_order_status_change`                     |    1 | `20261007_audit_trail`                                   | `20261007_audit_trail:158`                                   | yes | yes                | service_role only  |                       |
| `audit_rows_are_append_only`                    |    1 | `20261007_audit_trail`                                   | `20261007_audit_trail:395`                                   | no  | n/a                | service_role only  |                       |
| `begin_checkout_session`                        |    5 | `20260712_checkout_sessions`                             | `20261024_cash_order_input_match_expired_session_lookup:237` | yes | yes                | authenticated      | yes                   |
| `begin_lazywait_create_attempt`                 |    3 | `20260721_lazywait_confirmation_lifecycle`               | `20261022_pos_resend_refund_guards:222`                      | yes | yes                | service_role only  | yes                   |
| `begin_payment_attempt`                         |    3 | `20260824_moyasar_payment_provider`                      | `20261012_cancelled_orders_guard:506`                        | yes | yes                | service_role only  |                       |
| `begin_session_attempt`                         |    3 | `20260824_moyasar_payment_provider`                      | `20261019_loyalty_points_reservation:791`                    | yes | yes                | service_role only  | yes                   |
| `branch_availability_sweep`                     |    5 | `20260820_branch_availability_sweeper`                   | `20260923_branch_variant_availability:376`                   | yes | yes                | service_role only  |                       |
| `branch_reference_reveal`                       |    1 | `20260917_branch_reference_entries`                      | `20260917_branch_reference_entries:128`                      | yes | yes                | authenticated      |                       |
| `caller_can_read_order`                         |    1 | `20260724_order_read_contracts`                          | `20260724_order_read_contracts:86`                           | yes | yes                | authenticated      |                       |
| `cancel_branch_delivery_request`                |    1 | `20260916_branch_delivery_requests`                      | `20260916_branch_delivery_requests:204`                      | yes | yes                | authenticated      |                       |
| `checkout_input_fingerprint`                    |    1 | `20261024_cash_order_input_match_expired_session_lookup` | `20261024_cash_order_input_match_expired_session_lookup:183` | no  | n/a                | service_role only  | added                 |
| `checkout_session_drop_attempt_records`         |    1 | `20261023_payment_records_retention_and_limits`          | `20261023_payment_records_retention_and_limits:188`          | yes | yes                | service_role only  | added                 |
| `checkout_session_may_still_capture`            |    1 | `20261021_catalog_delete_open_checkout_guard`            | `20261021_catalog_delete_open_checkout_guard:170`            | yes | yes                | service_role only  | added                 |
| `checkout_snapshot_references_catalog`          |    1 | `20261021_catalog_delete_open_checkout_guard`            | `20261021_catalog_delete_open_checkout_guard:134`            | no  | n/a                | service_role only  | added                 |
| `claim_admin_push_notifications`                |    1 | `20260928_admin_push_closure_notifications`              | `20260928_admin_push_closure_notifications:414`              | yes | yes                | service_role only  |                       |
| `claim_comp_membership`                         |    1 | `20260827_comp_members_by_phone`                         | `20260827_comp_members_by_phone:147`                         | yes | yes                | service_role only  |                       |
| `claim_due_account_deletions`                   |    1 | `20260715_account_deletion`                              | `20260715_account_deletion:181`                              | yes | yes                | service_role only  |                       |
| `claim_lazywait_sync_batch`                     |    4 | `20260708_lazywait_integration`                          | `20261012_cancelled_orders_guard:250`                        | yes | yes                | service_role only  |                       |
| `claim_lazywait_sync_one`                       |    4 | `20260710_lazywait_sync_one`                             | `20261012_cancelled_orders_guard:280`                        | yes | yes                | service_role only  |                       |
| `claim_operations_alert_emails`                 |    1 | `20260903_operations_alert_email_dispatch`               | `20260903_operations_alert_email_dispatch:621`               | yes | yes                | service_role only  |                       |
| `claim_order_refund`                            |    4 | `20260724_order_confirmation_state_machine`              | `20261022_pos_resend_refund_guards:480`                      | yes | yes                | service_role only  | yes                   |
| `claim_pos_sync_notification`                   |    1 | `20260721_lazywait_confirmation_lifecycle`               | `20260721_lazywait_confirmation_lifecycle:895`               | yes | yes                | service_role only  |                       |
| `clear_branch_delivery_pause`                   |    1 | `20260820_branch_delivery_rpcs`                          | `20260820_branch_delivery_rpcs:77`                           | yes | yes                | authenticated      |                       |
| `clear_branch_delivery_zone`                    |    1 | `20260710_delivery_zones`                                | `20260710_delivery_zones:164`                                | yes | yes                | authenticated      |                       |
| `clear_delivery_area_disabled`                  |    1 | `20260820_branch_delivery_rpcs`                          | `20260820_branch_delivery_rpcs:154`                          | yes | yes                | authenticated      |                       |
| `clear_lazywait_mapping`                        |    2 | `20260708_lazywait_catalog_mapping`                      | `20260824_product_variants:208`                              | yes | yes                | authenticated      |                       |
| `clear_modifier_snooze`                         |    1 | `20260820_branch_modifier_availability`                  | `20260820_branch_modifier_availability:244`                  | yes | yes                | authenticated      |                       |
| `clear_product_snooze`                          |    1 | `20260820_branch_availability_rpcs`                      | `20260820_branch_availability_rpcs:106`                      | yes | yes                | authenticated      |                       |
| `clear_variant_snooze`                          |    1 | `20260923_branch_variant_availability`                   | `20260923_branch_variant_availability:330`                   | yes | yes                | authenticated      |                       |
| `compute_campaign_discount`                     |    2 | `20260728_discounts_campaigns`                           | `20260920_promo_disclosure_hardening:121`                    | yes | yes                | authenticated      |                       |
| `compute_order_snapshot`                        |    9 | `20260712_checkout_sessions`                             | `20260924_place_order_variant_availability:655`              | yes | yes                | service_role only  |                       |
| `confirm_order_payment`                         |    4 | `20260707_payments_and_sync`                             | `20261003_moyasar_only_payments:2170`                        | yes | yes                | service_role only  |                       |
| `create_account_deletion_request`               |    1 | `20260715_account_deletion`                              | `20260715_account_deletion:124`                              | yes | yes                | service_role only  |                       |
| `current_app_role`                              |    1 | `20260707_profiles`                                      | `20260707_profiles:27`                                       | yes | yes                | service_role only  |                       |
| `current_staff_branch_id`                       |    1 | `20260820_ops_branch_scoping`                            | `20260820_ops_branch_scoping:74`                             | yes | yes                | authenticated      |                       |
| `customer_manual_pos_resend_eligibility`        |    1 | `20260813_manual_only_pos_resend`                        | `20260813_manual_only_pos_resend:104`                        | no  | n/a                | authenticated      |                       |
| `customer_order_state`                          |    2 | `20260724_order_confirmation_state_machine`              | `20260828_customer_order_state_inflight:55`                  | no  | n/a                | authenticated      |                       |
| `customer_pos_resend_eligibility`               |    1 | `20260724_order_confirmation_state_machine`              | `20260724_order_confirmation_state_machine:316`              | no  | n/a                | authenticated      |                       |
| `customer_pos_resend_limit`                     |    1 | `20260724_order_confirmation_state_machine`              | `20260724_order_confirmation_state_machine:93`               | no  | n/a                | authenticated      |                       |
| `customer_pos_resend_window`                    |    1 | `20260724_order_confirmation_state_machine`              | `20260724_order_confirmation_state_machine:101`              | no  | n/a                | service_role only  |                       |
| `customer_push_device_counts`                   |    1 | `20261010_customer_push_device_counts`                   | `20261010_customer_push_device_counts:49`                    | yes | yes                | authenticated      |                       |
| `deactivate_push_device`                        |    2 | `20260714_push_notifications`                            | `20260919_security_audit_db_hardening:162`                   | yes | yes                | authenticated      |                       |
| `delete_admin_push_subscription`                |    1 | `20260927_admin_push_subscriptions`                      | `20260927_admin_push_subscriptions:161`                      | yes | yes                | authenticated      |                       |
| `emit_branch_availability_event`                |    1 | `20260820_branch_availability_snooze`                    | `20260820_branch_availability_snooze:168`                    | yes | yes                | service_role only  |                       |
| `emit_branch_delivery_event`                    |    1 | `20260820_branch_delivery_control`                       | `20260820_branch_delivery_control:198`                       | yes | yes                | service_role only  |                       |
| `emit_delivery_area_event`                      |    1 | `20260820_branch_delivery_control`                       | `20260820_branch_delivery_control:282`                       | yes | yes                | service_role only  |                       |
| `emit_modifier_availability_event`              |    1 | `20260820_branch_modifier_availability`                  | `20260820_branch_modifier_availability:98`                   | yes | yes                | service_role only  |                       |
| `emit_ops_change_event`                         |    1 | `20260820_ops_change_events`                             | `20260820_ops_change_events:51`                              | yes | yes                | service_role only  |                       |
| `emit_order_change_event`                       |    1 | `20260724_order_read_contracts`                          | `20260724_order_read_contracts:377`                          | yes | yes                | service_role only  |                       |
| `emit_variant_availability_event`               |    1 | `20260923_branch_variant_availability`                   | `20260923_branch_variant_availability:171`                   | yes | yes                | service_role only  |                       |
| `enforce_account_deletion_lock`                 |    1 | `20260715_account_deletion_lock`                         | `20260715_account_deletion_lock:46`                          | yes | yes                | service_role only  |                       |
| `enforce_address_bounds`                        |    1 | `20261005_server_input_bounds`                           | `20261005_server_input_bounds:274`                           | no  | n/a                | service_role only  |                       |
| `enforce_address_description`                   |    1 | `20260724_require_address_description`                   | `20260724_require_address_description:51`                    | no  | n/a                | anon,authenticated |                       |
| `enforce_checkout_session_item_notes`           |    1 | `20261023_payment_records_retention_and_limits`          | `20261023_payment_records_retention_and_limits:384`          | no  | n/a                | service_role only  | added                 |
| `enforce_customer_manual_resend_limit`          |    1 | `20260813_manual_only_pos_resend`                        | `20260813_manual_only_pos_resend:191`                        | no  | n/a                | anon,authenticated |                       |
| `enforce_new_order_item_modifier_contract`      |    1 | `20260810_order_modifier_contract`                       | `20260810_order_modifier_contract:123`                       | yes | yes                | service_role only  |                       |
| `enforce_order_item_note`                       |    1 | `20260821_order_item_notes`                              | `20260821_order_item_notes:110`                              | no  | n/a                | service_role only  |                       |
| `enforce_order_note`                            |    1 | `20260819_order_note_length_limit`                       | `20260819_order_note_length_limit:125`                       | no  | n/a                | service_role only  |                       |
| `enforce_profile_text_bounds`                   |    1 | `20261005_server_input_bounds`                           | `20261005_server_input_bounds:174`                           | no  | n/a                | service_role only  |                       |
| `enforce_refund_state_transition`               |    1 | `20260724_order_confirmation_state_machine`              | `20260724_order_confirmation_state_machine:573`              | no  | n/a                | anon,authenticated |                       |
| `enforce_single_default_address`                |    1 | `20260801_address_single_default`                        | `20260801_address_single_default:60`                         | no  | n/a                | anon,authenticated |                       |
| `expire_stale_order_refund_claims`              |    1 | `20260729_payment_refund_scheduler`                      | `20260729_payment_refund_scheduler:125`                      | yes | yes                | service_role only  |                       |
| `export_my_data`                                |    2 | `20260912_export_my_data`                                | `20261014_export_my_data_payments:214`                       | yes | yes                | authenticated      |                       |
| `finalize_admin_push_notification`              |    1 | `20260928_admin_push_closure_notifications`              | `20260928_admin_push_closure_notifications:477`              | yes | yes                | service_role only  |                       |
| `finalize_checkout_session`                     |    2 | `20260712_checkout_sessions`                             | `20260712_checkout_sessions_hardening:313`                   | yes | yes                | service_role only  |                       |
| `finalize_operations_alert_email`               |    1 | `20260903_operations_alert_email_dispatch`               | `20260903_operations_alert_email_dispatch:700`               | yes | yes                | service_role only  |                       |
| `finalize_order_refund`                         |    2 | `20260724_order_confirmation_state_machine`              | `20261016_refund_retry_backoff:356`                          | yes | yes                | service_role only  |                       |
| `finalize_pos_sync_notification`                |    1 | `20260721_lazywait_confirmation_lifecycle`               | `20260721_lazywait_confirmation_lifecycle:1024`              | yes | yes                | service_role only  |                       |
| `guard_address_delete_live_checkout`            |    1 | `20260801_checkout_session_address_fk_set_null`          | `20260801_checkout_session_address_fk_set_null:230`          | no  | n/a                | anon,authenticated |                       |
| `guard_catalog_delete_open_checkout`            |    1 | `20261021_catalog_delete_open_checkout_guard`            | `20261021_catalog_delete_open_checkout_guard:200`            | yes | yes                | service_role only  | added                 |
| `guard_order_progress_refund`                   |    1 | `20261022_pos_resend_refund_guards`                      | `20261022_pos_resend_refund_guards:555`                      | no  | n/a                | service_role only  | added                 |
| `guard_used_coupon_identity`                    |    1 | `20260810_coupon_code_identity_guard`                    | `20260810_coupon_code_identity_guard:16`                     | yes | yes                | service_role only  |                       |
| `handle_auth_user_phone_confirmed`              |    2 | `20260710_whatsapp_login`                                | `20260827_comp_members_by_phone:216`                         | yes | yes                | service_role only  |                       |
| `handle_new_user`                               |    4 | `20260707_profiles`                                      | `20261005_server_input_bounds:231`                           | yes | yes                | anon,authenticated |                       |
| `has_active_account_deletion`                   |    1 | `20260715_account_deletion_lock`                         | `20260715_account_deletion_lock:29`                          | yes | yes                | service_role only  |                       |
| `import_lazywait_addon_groups`                  |    1 | `20260826_import_lazywait_addon_groups`                  | `20260826_import_lazywait_addon_groups:86`                   | yes | yes                | service_role only  |                       |
| `import_lazywait_catalog`                       |    4 | `20260709_import_lazywait_catalog`                       | `20261124_catalog_image_url_checks:195`                      | yes | yes                | authenticated      | yes                   |
| `insert_order_from_snapshot`                    |    7 | `20260712_checkout_sessions`                             | `20261019_loyalty_points_reservation:905`                    | yes | yes                | service_role only  | yes                   |
| `invoke_account_deletion_processor`             |    1 | `20260716_account_deletion_scheduler_job`                | `20260716_account_deletion_scheduler_job:14`                 | yes | yes                | service_role only  |                       |
| `invoke_admin_push_dispatch`                    |    1 | `20260928_admin_push_closure_notifications`              | `20260928_admin_push_closure_notifications:613`              | yes | yes                | service_role only  |                       |
| `invoke_lazywait_sync_processor`                |    1 | `20260720_lazywait_sync_scheduler`                       | `20260720_lazywait_sync_scheduler:131`                       | yes | yes                | service_role only  |                       |
| `invoke_operations_alert_dispatch`              |    1 | `20260903_operations_alert_dispatch_scheduler`           | `20260903_operations_alert_dispatch_scheduler:145`           | yes | yes                | service_role only  |                       |
| `invoke_payment_refund_processor`               |    2 | `20260729_payment_refund_scheduler`                      | `20261003_moyasar_only_payments:449`                         | yes | yes                | service_role only  |                       |
| `is_admin`                                      |    2 | `20260707_profiles`                                      | `20260810_staff_mfa_aal2:38`                                 | yes | yes                | authenticated      |                       |
| `is_branch_operator`                            |    1 | `20260820_ops_branch_scoping`                            | `20260820_ops_branch_scoping:86`                             | yes | yes                | authenticated      |                       |
| `is_call_center`                                |    1 | `20260820_ops_branch_scoping`                            | `20260820_ops_branch_scoping:106`                            | yes | yes                | authenticated      |                       |
| `is_https_image_url`                            |    1 | `20261124_catalog_image_url_checks`                      | `20261124_catalog_image_url_checks:120`                      | no  | n/a                | anon,authenticated | added                 |
| `is_ops_operator`                               |    1 | `20260820_ops_branch_scoping`                            | `20260820_ops_branch_scoping:118`                            | yes | yes                | authenticated      |                       |
| `is_staff`                                      |    2 | `20260707_profiles`                                      | `20260810_staff_mfa_aal2:52`                                 | yes | yes                | authenticated      |                       |
| `jwt_has_aal2`                                  |    1 | `20260810_staff_mfa_aal2`                                | `20260810_staff_mfa_aal2:23`                                 | no  | n/a                | service_role only  |                       |
| `lazywait_mapping_status`                       |    1 | `20260708_lazywait_catalog_mapping`                      | `20260708_lazywait_catalog_mapping:180`                      | yes | yes                | authenticated      |                       |
| `lazywait_pos_ref_is_usable`                    |    1 | `20260721_lazywait_confirmation_lifecycle`               | `20260721_lazywait_confirmation_lifecycle:153`               | no  | n/a                | authenticated      |                       |
| `lazywait_requeue_eligibility`                  |    2 | `20260721_lazywait_confirmation_lifecycle`               | `20260827_lazywait_delivery_sync:107`                        | no  | n/a                | authenticated      |                       |
| `lazywait_sync_health_summary`                  |    1 | `20260721_lazywait_sync_health_summary`                  | `20260721_lazywait_sync_health_summary:81`                   | yes | yes                | service_role only  |                       |
| `list_failed_order_refunds`                     |    1 | `20260724_order_confirmation_state_machine`              | `20260724_order_confirmation_state_machine:742`              | yes | yes                | authenticated      |                       |
| `list_integration_settings`                     |    1 | `20260707_integration_settings`                          | `20260707_integration_settings:55`                           | yes | yes                | authenticated      |                       |
| `list_payments_needing_attention`               |    1 | `20261013_payment_refund_visibility`                     | `20261013_payment_refund_visibility:2295`                    | yes | yes                | authenticated      |                       |
| `list_pos_confirmation_required`                |    1 | `20260721_lazywait_confirmation_lifecycle`               | `20260721_lazywait_confirmation_lifecycle:1082`              | yes | yes                | authenticated      |                       |
| `loyalty_multiplier_for`                        |    1 | `20260910_loyalty_multipliers`                           | `20260910_loyalty_multipliers:146`                           | yes | yes                | service_role only  |                       |
| `loyalty_next_expiry_on`                        |    1 | `20260909_loyalty_expiry`                                | `20260909_loyalty_expiry:118`                                | no  | n/a                | anon,authenticated |                       |
| `loyalty_points_reserved`                       |    1 | `20261019_loyalty_points_reservation`                    | `20261019_loyalty_points_reservation:170`                    | no  | n/a                | service_role only  | added                 |
| `loyalty_safe_reason`                           |    1 | `20260724_loyalty_reason_no_order_number`                | `20260724_loyalty_reason_no_order_number:79`                 | no  | n/a                | authenticated      |                       |
| `mark_phone_verified`                           |    2 | `20260710_whatsapp_otp`                                  | `20260827_comp_members_by_phone:254`                         | yes | yes                | service_role only  |                       |
| `normalize_branch_availability`                 |    1 | `20260820_branch_availability_snooze`                    | `20260820_branch_availability_snooze:133`                    | yes | yes                | service_role only  |                       |
| `normalize_branch_delivery_pause`               |    1 | `20260820_branch_delivery_control`                       | `20260820_branch_delivery_control:171`                       | yes | yes                | service_role only  |                       |
| `normalize_delivery_area`                       |    1 | `20260820_branch_delivery_control`                       | `20260820_branch_delivery_control:264`                       | yes | yes                | service_role only  |                       |
| `normalize_known_pos_failure_for_manual_resend` |    1 | `20260813_manual_only_pos_resend`                        | `20260813_manual_only_pos_resend:68`                         | no  | n/a                | anon,authenticated |                       |
| `normalize_ksa_e164`                            |    1 | `20260806_erasure_phone_normalization`                   | `20260806_erasure_phone_normalization:70`                    | no  | n/a                | service_role only  |                       |
| `normalize_manual_pos_sync_notification`        |    1 | `20260813_manual_only_pos_resend`                        | `20260813_manual_only_pos_resend:226`                        | no  | n/a                | anon,authenticated |                       |
| `normalize_modifier_availability`               |    1 | `20260820_branch_modifier_availability`                  | `20260820_branch_modifier_availability:71`                   | yes | yes                | service_role only  |                       |
| `normalize_variant_availability`                |    1 | `20260923_branch_variant_availability`                   | `20260923_branch_variant_availability:144`                   | yes | yes                | service_role only  |                       |
| `open_order_refund_record`                      |    3 | `20260724_order_confirmation_state_machine`              | `20261018_refund_cancelled_paid_orders:235`                  | yes | yes                | service_role only  |                       |
| `operations_alert_settings_get`                 |    1 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest:2590`               | yes | yes                | authenticated      |                       |
| `operations_alert_settings_safe`                |    1 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest:2367`               | no  | n/a                | service_role only  |                       |
| `operations_alert_settings_update`              |    2 | `20260723_smart_operations_alerts_digest`                | `20260903_operations_alert_email_dispatch:442`               | yes | yes                | authenticated      |                       |
| `operations_alert_timeline`                     |    1 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest:2507`               | yes | yes                | authenticated      |                       |
| `operations_alerts_admin_summary`               |    1 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest:2382`               | yes | yes                | authenticated      |                       |
| `operations_alerts_apply_rollup_correlation`    |    1 | `20260914_platform_rollup_suppression`                   | `20260914_platform_rollup_suppression:104`                   | no  | n/a                | service_role only  |                       |
| `operations_alerts_derive`                      |    5 | `20260723_smart_operations_alerts_digest`                | `20260914_platform_rollup_suppression:207`                   | no  | n/a                | service_role only  |                       |
| `operations_alerts_derive_pre_stranded`         |    2 | `20260820_branch_availability_health_card`               | `20260925_health_card_variant_coverage:1224`                 | no  | n/a                | service_role only  |                       |
| `operations_alerts_dispatch_recipients`         |    1 | `20260903_operations_alert_email_dispatch`               | `20260903_operations_alert_email_dispatch:599`               | yes | yes                | service_role only  |                       |
| `operations_alerts_evaluate`                    |    1 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest:1544`               | yes | yes                | service_role only  |                       |
| `operations_alerts_list`                        |    1 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest:2450`               | yes | yes                | authenticated      |                       |
| `operations_alerts_outbox_for_event`            |    3 | `20260723_smart_operations_alerts_digest`                | `20260913_alert_recovery_email_pairing:69`                   | no  | n/a                | service_role only  |                       |
| `operations_alerts_render_event`                |    4 | `20260723_smart_operations_alerts_digest`                | `20261003_moyasar_only_payments:1723`                        | no  | n/a                | service_role only  |                       |
| `operations_alerts_safe_bool`                   |    1 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest:1100`               | no  | n/a                | service_role only  |                       |
| `operations_alerts_safe_int`                    |    1 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest:1083`               | no  | n/a                | service_role only  |                       |
| `operations_alerts_sanitize_evidence`           |    1 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest:1048`               | no  | n/a                | service_role only  |                       |
| `operations_alerts_state_label`                 |    1 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest:1849`               | no  | n/a                | service_role only  |                       |
| `operations_digest_build`                       |    2 | `20260723_smart_operations_alerts_digest`                | `20260915_digest_external_delivery_line:40`                  | yes | yes                | service_role only  |                       |
| `operations_digest_generate`                    |    2 | `20260723_smart_operations_alerts_digest`                | `20260903_operations_alert_email_dispatch:268`               | yes | yes                | service_role only  |                       |
| `operations_digest_list`                        |    1 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest:2555`               | yes | yes                | authenticated      |                       |
| `operations_digest_preview`                     |    1 | `20260723_smart_operations_alerts_digest`                | `20260723_smart_operations_alerts_digest:2315`               | yes | yes                | authenticated      |                       |
| `operations_health_overall_state`               |    2 | `20260722_operations_health_center`                      | `20260807_order_flow_health_card:78`                         | no  | n/a                | service_role only  |                       |
| `operations_health_snapshot_internal`           |    9 | `20260723_smart_operations_alerts_digest`                | `20261016_refund_retry_backoff:1163`                         | yes | yes                | service_role only  |                       |
| `operations_health_summary`                     |    2 | `20260722_operations_health_center`                      | `20260723_smart_operations_alerts_digest:808`                | yes | yes                | authenticated      |                       |
| `order_integrity_acknowledge_incident`          |    1 | `20260721_order_integrity_watchdog`                      | `20260721_order_integrity_watchdog:897`                      | yes | yes                | authenticated      |                       |
| `order_integrity_admin_summary`                 |    1 | `20260721_order_integrity_watchdog`                      | `20260721_order_integrity_watchdog:813`                      | yes | yes                | authenticated      |                       |
| `order_integrity_health_summary`                |    2 | `20260721_order_integrity_watchdog`                      | `20260810_order_integrity_stranded_orders_health:17`         | yes | yes                | service_role only  |                       |
| `order_integrity_incident_timeline`             |    1 | `20260721_order_integrity_watchdog`                      | `20260721_order_integrity_watchdog:867`                      | yes | yes                | authenticated      |                       |
| `order_integrity_list_incidents`                |    1 | `20260721_order_integrity_watchdog`                      | `20260721_order_integrity_watchdog:825`                      | yes | yes                | authenticated      |                       |
| `order_integrity_suppress_incident`             |    1 | `20260721_order_integrity_watchdog`                      | `20260721_order_integrity_watchdog:921`                      | yes | yes                | authenticated      |                       |
| `order_integrity_watchdog`                      |    5 | `20260721_order_integrity_watchdog`                      | `20261016_refund_retry_backoff:449`                          | yes | yes                | service_role only  |                       |
| `order_item_note_is_acceptable`                 |    1 | `20260821_order_item_notes`                              | `20260821_order_item_notes:93`                               | no  | n/a                | service_role only  |                       |
| `order_note_is_acceptable`                      |    1 | `20260819_order_note_length_limit`                       | `20260819_order_note_length_limit:108`                       | no  | n/a                | service_role only  |                       |
| `order_note_normalized`                         |    1 | `20260819_order_note_length_limit`                       | `20260819_order_note_length_limit:85`                        | no  | n/a                | service_role only  |                       |
| `order_refund_due`                              |    1 | `20260724_order_confirmation_state_machine`              | `20260724_order_confirmation_state_machine:462`              | no  | n/a                | authenticated      |                       |
| `otp_begin_send`                                |    2 | `20260710_whatsapp_otp`                                  | `20260831_otp_login_rate_limit:173`                          | yes | yes                | service_role only  |                       |
| `otp_consume`                                   |    1 | `20260710_whatsapp_otp`                                  | `20260710_whatsapp_otp:220`                                  | yes | yes                | service_role only  |                       |
| `otp_get_active_challenge`                      |    1 | `20260710_whatsapp_otp`                                  | `20260710_whatsapp_otp:202`                                  | yes | yes                | service_role only  |                       |
| `otp_increment_attempt`                         |    1 | `20260710_whatsapp_otp`                                  | `20260710_whatsapp_otp:231`                                  | yes | yes                | service_role only  |                       |
| `otp_release_send`                              |    1 | `20260831_otp_login_rate_limit`                          | `20260831_otp_login_rate_limit:155`                          | yes | yes                | service_role only  |                       |
| `otp_reserve_send`                              |    1 | `20260831_otp_login_rate_limit`                          | `20260831_otp_login_rate_limit:98`                           | yes | yes                | service_role only  |                       |
| `payments_needing_attention_internal`           |    1 | `20261013_payment_refund_visibility`                     | `20261013_payment_refund_visibility:2171`                    | yes | yes                | service_role only  |                       |
| `place_customer_order`                          |    4 | `20260724_order_read_contracts`                          | `20261024_cash_order_input_match_expired_session_lookup:469` | yes | yes                | authenticated      | yes                   |
| `place_order`                                   |   19 | `20260707_place_order`                                   | `20261019_loyalty_points_reservation:212`                    | yes | yes                | service_role only  | yes                   |
| `point_in_active_delivery_zone`                 |    1 | `20260710_delivery_zones`                                | `20260710_delivery_zones:77`                                 | yes | yes                | authenticated      |                       |
| `pos_confirmation_channel_active`               |    1 | `20260724_order_confirmation_state_machine`              | `20260724_order_confirmation_state_machine:175`              | no  | n/a                | authenticated      |                       |
| `pos_next_attempt_at`                           |    1 | `20260721_lazywait_confirmation_lifecycle`               | `20260721_lazywait_confirmation_lifecycle:427`               | no  | n/a                | service_role only  |                       |
| `pos_sync_status_matches`                       |    1 | `20260721_lazywait_confirmation_lifecycle`               | `20260721_lazywait_confirmation_lifecycle:839`               | no  | n/a                | service_role only  |                       |
| `preview_loyalty_points`                        |    1 | `20260908_loyalty_item_exclusion`                        | `20260908_loyalty_item_exclusion:899`                        | yes | yes                | authenticated      |                       |
| `profile_name_has_control_chars`                |    1 | `20261005_server_input_bounds`                           | `20261005_server_input_bounds:157`                           | no  | n/a                | authenticated      |                       |
| `profile_name_normalized`                       |    1 | `20261005_server_input_bounds`                           | `20261005_server_input_bounds:131`                           | no  | n/a                | authenticated      |                       |
| `prune_operational_run_history`                 |    1 | `20261001_prune_operational_run_history`                 | `20261001_prune_operational_run_history:87`                  | yes | yes                | service_role only  |                       |
| `purge_expired_otp_records`                     |    1 | `20260911_otp_retention_sweep`                           | `20260911_otp_retention_sweep:64`                            | yes | yes                | service_role only  |                       |
| `reap_stale_lazywait_syncs`                     |    2 | `20260708_lazywait_stale_reap`                           | `20260721_lazywait_confirmation_lifecycle:467`               | yes | yes                | service_role only  |                       |
| `record_admin_action`                           |    1 | `20261007_audit_trail`                                   | `20261007_audit_trail:239`                                   | yes | yes                | service_role only  |                       |
| `record_lazywait_sync`                          |    3 | `20260708_lazywait_integration`                          | `20260721_lazywait_synced_ref_guard:22`                      | yes | yes                | service_role only  |                       |
| `record_order_sync`                             |    1 | `20260707_payments_and_sync`                             | `20260707_payments_and_sync:130`                             | yes | yes                | service_role only  |                       |
| `record_whatsapp_message`                       |    1 | `20260710_whatsapp_otp`                                  | `20260710_whatsapp_otp:261`                                  | yes | yes                | service_role only  |                       |
| `refund_retry_delay`                            |    1 | `20261016_refund_retry_backoff`                          | `20261016_refund_retry_backoff:229`                          | no  | n/a                | service_role only  |                       |
| `register_push_device`                          |    1 | `20260714_push_notifications`                            | `20260714_push_notifications:123`                            | yes | yes                | authenticated      |                       |
| `release_operations_alert_email`                |    1 | `20260903_operations_alert_email_dispatch`               | `20260903_operations_alert_email_dispatch:738`               | yes | yes                | service_role only  |                       |
| `release_pos_sync_notification`                 |    1 | `20260721_lazywait_confirmation_lifecycle`               | `20260721_lazywait_confirmation_lifecycle:1053`              | yes | yes                | service_role only  |                       |
| `reorder_categories`                            |    1 | `20260827_menu_display_order`                            | `20260827_menu_display_order:46`                             | yes | yes                | authenticated      |                       |
| `reorder_products`                              |    1 | `20260827_menu_display_order`                            | `20260827_menu_display_order:91`                             | yes | yes                | authenticated      |                       |
| `request_branch_delivery_pause`                 |    1 | `20260916_branch_delivery_requests`                      | `20260916_branch_delivery_requests:117`                      | yes | yes                | authenticated      |                       |
| `request_customer_pos_resend`                   |    4 | `20260724_order_confirmation_state_machine`              | `20261022_pos_resend_refund_guards:329`                      | yes | yes                | authenticated      | yes                   |
| `requeue_lazywait_order`                        |    6 | `20260708_lazywait_integration`                          | `20261022_pos_resend_refund_guards:404`                      | yes | yes                | authenticated      | yes                   |
| `resolve_account_deletion_request`              |    1 | `20260810_account_deletion_manual_review_resolution`     | `20260810_account_deletion_manual_review_resolution:38`      | yes | yes                | authenticated      |                       |
| `resolve_branch_delivery_request`               |    1 | `20260916_branch_delivery_requests`                      | `20260916_branch_delivery_requests:251`                      | yes | yes                | authenticated      |                       |
| `run_loyalty_expiry`                            |    1 | `20260909_loyalty_expiry`                                | `20260909_loyalty_expiry:220`                                | yes | yes                | service_role only  |                       |
| `save_admin_push_subscription`                  |    1 | `20260927_admin_push_subscriptions`                      | `20260927_admin_push_subscriptions:112`                      | yes | yes                | authenticated      |                       |
| `set_branch_delivery_pause`                     |    1 | `20260820_branch_delivery_rpcs`                          | `20260820_branch_delivery_rpcs:20`                           | yes | yes                | authenticated      |                       |
| `set_branch_delivery_zone`                      |    1 | `20260710_delivery_zones`                                | `20260710_delivery_zones:103`                                | yes | yes                | authenticated      |                       |
| `set_delivery_area_disabled`                    |    1 | `20260820_branch_delivery_rpcs`                          | `20260820_branch_delivery_rpcs:102`                          | yes | yes                | authenticated      |                       |
| `set_lazywait_initial_sync`                     |    3 | `20260708_lazywait_integration`                          | `20260827_lazywait_delivery_sync:48`                         | no  | n/a                | service_role only  |                       |
| `set_lazywait_mapping`                          |    2 | `20260708_lazywait_catalog_mapping`                      | `20260824_product_variants:151`                              | yes | yes                | authenticated      |                       |
| `set_loyalty_expiry_next_run`                   |    1 | `20260909_loyalty_expiry`                                | `20260909_loyalty_expiry:182`                                | no  | n/a                | anon,authenticated |                       |
| `set_loyalty_safe_reason`                       |    2 | `20260724_loyalty_reason_no_order_number`                | `20260724_loyalty_reason_history_safe:39`                    | no  | n/a                | anon,authenticated |                       |
| `set_modifier_snooze`                           |    1 | `20260820_branch_modifier_availability`                  | `20260820_branch_modifier_availability:184`                  | yes | yes                | authenticated      |                       |
| `set_order_number`                              |    4 | `20260707_orders`                                        | `20261023_payment_records_retention_and_limits:364`          | no  | n/a                | anon,authenticated | yes                   |
| `set_order_refund_enrollment`                   |    3 | `20260724_order_confirmation_state_machine`              | `20261018_refund_cancelled_paid_orders:193`                  | no  | n/a                | service_role only  |                       |
| `set_payment_settings`                          |    1 | `20260709_payment_methods`                               | `20260709_payment_methods:50`                                | yes | yes                | authenticated      |                       |
| `set_pos_sync_deadline`                         |    1 | `20260721_lazywait_confirmation_lifecycle`               | `20260721_lazywait_confirmation_lifecycle:106`               | no  | n/a                | anon,authenticated |                       |
| `set_product_snooze`                            |    1 | `20260820_branch_availability_rpcs`                      | `20260820_branch_availability_rpcs:32`                       | yes | yes                | authenticated      |                       |
| `set_updated_at`                                |    2 | `20260707_extensions_enums_helpers`                      | `20260709_sec_trigger_search_path:19`                        | no  | n/a                | anon,authenticated |                       |
| `set_variant_snooze`                            |    1 | `20260923_branch_variant_availability`                   | `20260923_branch_variant_availability:262`                   | yes | yes                | authenticated      |                       |
| `signal_area_change`                            |    1 | `20260820_ops_change_events`                             | `20260820_ops_change_events:112`                             | yes | yes                | service_role only  |                       |
| `signal_availability_change`                    |    1 | `20260820_ops_change_events`                             | `20260820_ops_change_events:72`                              | yes | yes                | service_role only  |                       |
| `signal_delivery_change`                        |    1 | `20260820_ops_change_events`                             | `20260820_ops_change_events:92`                              | yes | yes                | service_role only  |                       |
| `signal_modifier_availability_change`           |    1 | `20260820_branch_modifier_availability`                  | `20260820_branch_modifier_availability:157`                  | yes | yes                | service_role only  |                       |
| `signal_variant_availability_change`            |    1 | `20260923_branch_variant_availability`                   | `20260923_branch_variant_availability:233`                   | yes | yes                | service_role only  |                       |
| `stamp_payment_record_ts`                       |    1 | `20260712_tap_payments`                                  | `20260712_tap_payments:50`                                   | no  | n/a                | service_role only  |                       |
| `text_has_internal_order_number`                |    1 | `20260724_loyalty_reason_no_order_number`                | `20260724_loyalty_reason_no_order_number:56`                 | no  | n/a                | authenticated      |                       |
| `upsert_integration_settings`                   |    4 | `20260707_integration_settings`                          | `20260710_email_integration:16`                              | yes | yes                | authenticated      |                       |
| `validate_coupon`                               |    2 | `20260707_coupons`                                       | `20260920_promo_disclosure_hardening:55`                     | yes | yes                | authenticated      |                       |
| `validate_pos_sync_notification_before_send`    |    1 | `20260721_lazywait_confirmation_lifecycle`               | `20260721_lazywait_confirmation_lifecycle:969`               | yes | yes                | service_role only  |                       |
| `verify_account_deletion_process_secret`        |    1 | `20260716_account_deletion_scheduler_auth`               | `20260716_account_deletion_scheduler_auth:9`                 | yes | yes                | service_role only  |                       |
| `verify_admin_push_dispatch_signature`          |    1 | `20260928_admin_push_closure_notifications`              | `20260928_admin_push_closure_notifications:551`              | yes | yes                | service_role only  |                       |
| `verify_operations_alert_dispatch_signature`    |    1 | `20260903_operations_alert_dispatch_scheduler`           | `20260903_operations_alert_dispatch_scheduler:67`            | yes | yes                | service_role only  |                       |
| `whatsapp_login_enabled`                        |    2 | `20260710_whatsapp_login_status_rpc`                     | `20260710_fix_whatsapp_login_review:89`                      | yes | yes                | anon,authenticated |                       |

### Policies

`Last statement` is the last `create policy` or `alter policy` naming it, so a policy that a later migration only altered shows the alter.

| Policy                                         | Table                                      | Command | Roles               | Last statement                                                   | Statements |
| ---------------------------------------------- | ------------------------------------------ | ------- | ------------------- | ---------------------------------------------------------------- | ---------: |
| `account_deletion_requests_select_own`         | `public.account_deletion_requests`         | SELECT  | authenticated       | `20260810_security_performance_hardening:48` (alter)             |          2 |
| `account_deletion_requests_staff_read`         | `public.account_deletion_requests`         | SELECT  | authenticated       | `20260715_account_deletion:110` (create)                         |          1 |
| `account_deletion_resolution_audit_admin_read` | `public.account_deletion_resolution_audit` | SELECT  | authenticated       | `20260810_account_deletion_manual_review_resolution:33` (create) |          1 |
| `addresses_own_all`                            | `public.addresses`                         | ALL     | authenticated       | `20260810_security_performance_hardening:35` (alter)             |          2 |
| `addresses_staff_read`                         | `public.addresses`                         | SELECT  | authenticated       | `20260707_addresses:43` (create)                                 |          1 |
| `admin_action_audit_admin_read`                | `public.admin_action_audit`                | SELECT  | authenticated       | `20261007_audit_trail:234` (create)                              |          1 |
| `app_settings_admin_update`                    | `public.app_settings`                      | UPDATE  | authenticated       | `20260707_app_settings:43` (create)                              |          1 |
| `app_settings_select_public`                   | `public.app_settings`                      | SELECT  | anon, authenticated | `20260707_app_settings:39` (create)                              |          1 |
| `bae_select_ops`                               | `public.branch_availability_events`        | SELECT  | authenticated       | `20260820_branch_availability_snooze:113` (create)               |          1 |
| `bda_select_ops`                               | `public.branch_delivery_areas`             | SELECT  | authenticated       | `20260820_branch_delivery_control:142` (create)                  |          1 |
| `bde_select_ops`                               | `public.branch_delivery_events`            | SELECT  | authenticated       | `20260820_branch_delivery_control:147` (create)                  |          1 |
| `bdr_select_ops`                               | `public.branch_delivery_requests`          | SELECT  | authenticated       | `20260916_branch_delivery_requests:90` (create)                  |          1 |
| `bdz_select_active_public`                     | `public.branch_delivery_zones`             | SELECT  | anon, authenticated | `20260810_remove_anon_role_helper_rpcs:67` (create)              |          1 |
| `bdz_select_inactive_staff`                    | `public.branch_delivery_zones`             | SELECT  | authenticated       | `20260810_remove_anon_role_helper_rpcs:70` (create)              |          1 |
| `bma_admin_write`                              | `public.branch_modifier_availability`      | ALL     | authenticated       | `20260820_branch_modifier_availability:61` (create)              |          1 |
| `bma_select_public`                            | `public.branch_modifier_availability`      | SELECT  | anon, authenticated | `20260820_branch_modifier_availability:53` (create)              |          1 |
| `bpa_select_public`                            | `public.branch_product_availability`       | SELECT  | anon, authenticated | `20260707_catalog:157` (create)                                  |          1 |
| `branch_product_availability_admin_write`      | `public.branch_product_availability`       | ALL     | authenticated       | dynamic                                                          |          0 |
| `bre_select_ops`                               | `public.branch_reference_entries`          | SELECT  | authenticated       | `20260917_branch_reference_entries:101` (create)                 |          1 |
| `brr_select_admin`                             | `public.branch_reference_reveals`          | SELECT  | authenticated       | `20260917_branch_reference_entries:119` (create)                 |          1 |
| `bva_admin_write`                              | `public.branch_variant_availability`       | ALL     | authenticated       | `20260923_branch_variant_availability:113` (create)              |          1 |
| `bva_select_public`                            | `public.branch_variant_availability`       | SELECT  | anon, authenticated | `20260923_branch_variant_availability:105` (create)              |          1 |
| `bwh_select_public`                            | `public.branch_working_hours`              | SELECT  | anon, authenticated | `20260820_branch_delivery_control:152` (create)                  |          1 |
| `branches_admin_write`                         | `public.branches`                          | ALL     | authenticated       | dynamic                                                          |          0 |
| `branches_select_active_public`                | `public.branches`                          | SELECT  | anon, authenticated | `20260810_remove_anon_role_helper_rpcs:23` (create)              |          1 |
| `branches_select_inactive_staff`               | `public.branches`                          | SELECT  | authenticated       | `20260810_remove_anon_role_helper_rpcs:26` (create)              |          1 |
| `campaign_redemptions_select_own_or_staff`     | `public.campaign_redemptions`              | SELECT  | authenticated       | `20260810_security_performance_hardening:51` (alter)             |          2 |
| `campaigns_admin_delete`                       | `public.campaigns`                         | DELETE  | authenticated       | `20260728_discounts_campaigns:154` (create)                      |          1 |
| `campaigns_admin_insert`                       | `public.campaigns`                         | INSERT  | authenticated       | `20260728_discounts_campaigns:143` (create)                      |          1 |
| `campaigns_admin_update`                       | `public.campaigns`                         | UPDATE  | authenticated       | `20260728_discounts_campaigns:148` (create)                      |          1 |
| `campaigns_select_public`                      | `public.campaigns`                         | SELECT  | anon, authenticated | `20260728_discounts_campaigns:126` (create)                      |          1 |
| `campaigns_select_staff`                       | `public.campaigns`                         | SELECT  | authenticated       | `20260728_discounts_campaigns:137` (create)                      |          1 |
| `categories_admin_write`                       | `public.categories`                        | ALL     | authenticated       | dynamic                                                          |          0 |
| `categories_select_active_public`              | `public.categories`                        | SELECT  | anon, authenticated | `20260810_remove_anon_role_helper_rpcs:34` (create)              |          1 |
| `categories_select_inactive_staff`             | `public.categories`                        | SELECT  | authenticated       | `20260810_remove_anon_role_helper_rpcs:37` (create)              |          1 |
| `checkout_sessions_select_own`                 | `public.checkout_sessions`                 | SELECT  | authenticated       | `20261017_advisor_fixes:194` (alter)                             |          2 |
| `comp_member_audit_admin_read`                 | `public.comp_member_audit`                 | SELECT  | authenticated       | `20260826_comp_members:113` (create)                             |          1 |
| `comp_members_read_own`                        | `public.comp_members`                      | SELECT  | authenticated       | `20260826_comp_members:73` (create)                              |          1 |
| `coupons_admin_all`                            | `public.coupons`                           | ALL     | authenticated       | `20260707_coupons:36` (create)                                   |          1 |
| `homepage_banners_admin_delete`                | `public.homepage_banners`                  | DELETE  | authenticated       | `20260712_homepage_banners:81` (create)                          |          1 |
| `homepage_banners_admin_insert`                | `public.homepage_banners`                  | INSERT  | authenticated       | `20260712_homepage_banners:70` (create)                          |          1 |
| `homepage_banners_admin_update`                | `public.homepage_banners`                  | UPDATE  | authenticated       | `20260712_homepage_banners:75` (create)                          |          1 |
| `homepage_banners_select_public`               | `public.homepage_banners`                  | SELECT  | anon, authenticated | `20260712_homepage_banners:54` (create)                          |          1 |
| `homepage_banners_select_staff`                | `public.homepage_banners`                  | SELECT  | authenticated       | `20260712_homepage_banners:64` (create)                          |          1 |
| `integration_sync_logs_staff_read`             | `public.integration_sync_logs`             | SELECT  | authenticated       | `20260707_payments_and_sync:66` (create)                         |          1 |
| `lazywait_catalog_items_staff_read`            | `public.lazywait_catalog_items`            | SELECT  | authenticated       | dynamic                                                          |          0 |
| `lazywait_catalog_pulls_staff_read`            | `public.lazywait_catalog_pulls`            | SELECT  | authenticated       | dynamic                                                          |          0 |
| `legal_documents_admin_delete`                 | `public.legal_documents`                   | DELETE  | authenticated       | `20260712_legal_documents:67` (create)                           |          1 |
| `legal_documents_admin_insert`                 | `public.legal_documents`                   | INSERT  | authenticated       | `20260712_legal_documents:59` (create)                           |          1 |
| `legal_documents_admin_update`                 | `public.legal_documents`                   | UPDATE  | authenticated       | `20260712_legal_documents:63` (create)                           |          1 |
| `legal_documents_select_public`                | `public.legal_documents`                   | SELECT  | anon, authenticated | `20260712_legal_documents:49` (create)                           |          1 |
| `legal_documents_select_staff`                 | `public.legal_documents`                   | SELECT  | authenticated       | `20260712_legal_documents:54` (create)                           |          1 |
| `loyalty_multipliers_admin_delete`             | `public.loyalty_multipliers`               | DELETE  | authenticated       | `20260910_loyalty_multipliers:140` (create)                      |          1 |
| `loyalty_multipliers_admin_insert`             | `public.loyalty_multipliers`               | INSERT  | authenticated       | `20260910_loyalty_multipliers:132` (create)                      |          1 |
| `loyalty_multipliers_admin_update`             | `public.loyalty_multipliers`               | UPDATE  | authenticated       | `20260910_loyalty_multipliers:136` (create)                      |          1 |
| `loyalty_multipliers_select_staff`             | `public.loyalty_multipliers`               | SELECT  | authenticated       | `20260910_loyalty_multipliers:128` (create)                      |          1 |
| `loyalty_redemption_shortfalls_admin_read`     | `public.loyalty_redemption_shortfalls`     | SELECT  | authenticated       | `20261019_loyalty_points_reservation:147` (create)               |          1 |
| `loyalty_tx_select_own_or_staff`               | `public.loyalty_transactions`              | SELECT  | authenticated       | `20261006_rls_initplan_live_board_order_year:232` (alter)        |          3 |
| `modifier_groups_admin_write`                  | `public.modifier_groups`                   | ALL     | authenticated       | dynamic                                                          |          0 |
| `modifier_groups_select_public`                | `public.modifier_groups`                   | SELECT  | anon, authenticated | `20260707_catalog:149` (create)                                  |          1 |
| `modifiers_admin_write`                        | `public.modifiers`                         | ALL     | authenticated       | dynamic                                                          |          0 |
| `modifiers_select_active_public`               | `public.modifiers`                         | SELECT  | anon, authenticated | `20260810_remove_anon_role_helper_rpcs:56` (create)              |          1 |
| `modifiers_select_inactive_staff`              | `public.modifiers`                         | SELECT  | authenticated       | `20260810_remove_anon_role_helper_rpcs:59` (create)              |          1 |
| `notification_log_admin_select`                | `public.notification_log`                  | SELECT  | authenticated       | `20260810_remove_anon_role_helper_rpcs:77` (create)              |          2 |
| `oce_select_ops`                               | `public.ops_change_events`                 | SELECT  | authenticated       | `20260820_ops_change_events:36` (create)                         |          1 |
| `order_change_events_staff_read`               | `public.order_change_events`               | SELECT  | authenticated       | `20260724_order_read_contracts:371` (create)                     |          1 |
| `order_item_modifiers_select`                  | `public.order_item_modifiers`              | SELECT  | authenticated       | `20260724_order_read_contracts:112` (create)                     |          2 |
| `order_items_select`                           | `public.order_items`                       | SELECT  | authenticated       | `20260724_order_read_contracts:107` (create)                     |          2 |
| `order_refunds_staff_read`                     | `public.order_refunds`                     | SELECT  | authenticated       | `20260724_order_confirmation_state_machine:160` (create)         |          1 |
| `order_status_audit_staff_read`                | `public.order_status_audit`                | SELECT  | authenticated       | `20261007_audit_trail:154` (create)                              |          1 |
| `orders_admin_update`                          | `public.orders`                            | UPDATE  | authenticated       | `20260707_orders:120` (create)                                   |          1 |
| `orders_select_own_or_staff`                   | `public.orders`                            | SELECT  | authenticated       | `20261006_rls_initplan_live_board_order_year:229` (alter)        |          3 |
| `payment_records_staff_read`                   | `public.payment_records`                   | SELECT  | authenticated       | `20260707_payments_and_sync:43` (create)                         |          1 |
| `pmg_select_public`                            | `public.product_modifier_groups`           | SELECT  | anon, authenticated | `20260707_catalog:153` (create)                                  |          1 |
| `product_modifier_groups_admin_write`          | `public.product_modifier_groups`           | ALL     | authenticated       | dynamic                                                          |          0 |
| `product_variants_admin_write`                 | `public.product_variants`                  | ALL     | authenticated       | `20260824_product_variants:105` (create)                         |          1 |
| `product_variants_select_active_public`        | `public.product_variants`                  | SELECT  | anon, authenticated | `20260930_product_variants_guest_read:50` (create)               |          1 |
| `product_variants_select_inactive_staff`       | `public.product_variants`                  | SELECT  | authenticated       | `20260930_product_variants_guest_read:54` (create)               |          1 |
| `products_admin_write`                         | `public.products`                          | ALL     | authenticated       | dynamic                                                          |          0 |
| `products_select_active_public`                | `public.products`                          | SELECT  | anon, authenticated | `20260810_remove_anon_role_helper_rpcs:45` (create)              |          1 |
| `products_select_inactive_staff`               | `public.products`                          | SELECT  | authenticated       | `20260810_remove_anon_role_helper_rpcs:48` (create)              |          1 |
| `profiles_select_own_or_staff`                 | `public.profiles`                          | SELECT  | authenticated       | `20261006_rls_initplan_live_board_order_year:226` (alter)        |          3 |
| `profiles_update_own_or_admin`                 | `public.profiles`                          | UPDATE  | authenticated       | `20260810_security_performance_hardening:31` (alter)             |          2 |
| `push_devices_select_own`                      | `public.push_devices`                      | SELECT  | authenticated       | `20260929_db_advisor_hardening:100` (alter)                      |          3 |
| `role_change_audit_admin_read`                 | `public.role_change_audit`                 | SELECT  | authenticated       | `20260810_staff_role_administration:35` (create)                 |          1 |
| `sba_select_own_or_admin`                      | `public.staff_branch_assignments`          | SELECT  | authenticated       | `20260820_ops_branch_scoping:64` (create)                        |          1 |
| `whatsapp_message_logs_staff_read`             | `public.whatsapp_message_logs`             | SELECT  | authenticated       | `20260710_whatsapp_otp:71` (create)                              |          1 |
| `banner_images_admin_delete`                   | `storage.objects`                          | DELETE  | authenticated       | `20260712_homepage_banners:116` (create)                         |          1 |
| `banner_images_admin_delete_select`            | `storage.objects`                          | SELECT  | authenticated       | `20261005_server_input_bounds:375` (create)                      |          1 |
| `banner_images_admin_insert`                   | `storage.objects`                          | INSERT  | authenticated       | `20260712_homepage_banners:105` (create)                         |          1 |
| `banner_images_admin_update`                   | `storage.objects`                          | UPDATE  | authenticated       | `20260712_homepage_banners:110` (create)                         |          1 |
| `product_images_admin_delete`                  | `storage.objects`                          | DELETE  | authenticated       | `20260827_product_images_bucket:59` (create)                     |          1 |
| `product_images_admin_delete_select`           | `storage.objects`                          | SELECT  | authenticated       | `20261005_server_input_bounds:366` (create)                      |          1 |
| `product_images_admin_insert`                  | `storage.objects`                          | INSERT  | authenticated       | `20260827_product_images_bucket:48` (create)                     |          1 |
| `product_images_admin_update`                  | `storage.objects`                          | UPDATE  | authenticated       | `20260827_product_images_bucket:53` (create)                     |          1 |

### Triggers

| Trigger                                            | Table                           | Timing and event                                                                                  | Function                                        | Last created in                                     |
| -------------------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------------------------------------- | --------------------------------------------------- |
| `set_account_deletion_requests_updated_at`         | `account_deletion_requests`     | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260715_account_deletion:90`                      |
| `enforce_deletion_lock_addresses`                  | `addresses`                     | BEFORE INSERT                                                                                     | `enforce_account_deletion_lock`                 | `20260715_account_deletion_lock:79`                 |
| `set_addresses_updated_at`                         | `addresses`                     | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260707_addresses:24`                             |
| `trg_addresses_bounds`                             | `addresses`                     | BEFORE INSERT OR UPDATE OF label, latitude, longitude                                             | `enforce_address_bounds`                        | `20261005_server_input_bounds:313`                  |
| `trg_addresses_guard_live_checkout`                | `addresses`                     | BEFORE DELETE                                                                                     | `guard_address_delete_live_checkout`            | `20260801_checkout_session_address_fk_set_null:277` |
| `trg_addresses_require_description`                | `addresses`                     | BEFORE INSERT OR UPDATE OF description                                                            | `enforce_address_description`                   | `20260724_require_address_description:84`           |
| `trg_addresses_single_default`                     | `addresses`                     | BEFORE INSERT OR UPDATE OF is_default                                                             | `enforce_single_default_address`                | `20260801_address_single_default:94`                |
| `append_only_rows`                                 | `admin_action_audit`            | BEFORE DELETE OR UPDATE                                                                           | `audit_rows_are_append_only`                    | `20261019_loyalty_points_reservation:159`           |
| `append_only_truncate`                             | `admin_action_audit`            | BEFORE TRUNCATE                                                                                   | `audit_rows_are_append_only`                    | `20261019_loyalty_points_reservation:163`           |
| `set_admin_push_outbox_updated_at`                 | `admin_push_outbox`             | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260928_admin_push_closure_notifications:149`     |
| `set_admin_push_subscriptions_updated_at`          | `admin_push_subscriptions`      | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260927_admin_push_subscriptions:99`              |
| `audit_admin_action`                               | `app_settings`                  | AFTER INSERT OR DELETE OR UPDATE                                                                  | `audit_admin_table_change`                      | `20261007_audit_trail:379`                          |
| `set_app_settings_loyalty_expiry_next_run`         | `app_settings`                  | BEFORE INSERT OR UPDATE                                                                           | `set_loyalty_expiry_next_run`                   | `20260909_loyalty_expiry:215`                       |
| `set_app_settings_updated_at`                      | `app_settings`                  | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260707_app_settings:25`                          |
| `admin_push_enqueue_availability`                  | `branch_availability_events`    | AFTER INSERT                                                                                      | `admin_push_enqueue_availability`               | `20260928_admin_push_closure_notifications:355`     |
| `emit_delivery_area_event`                         | `branch_delivery_areas`         | AFTER INSERT OR UPDATE                                                                            | `emit_delivery_area_event`                      | `20260820_branch_delivery_control:337`              |
| `normalize_delivery_area`                          | `branch_delivery_areas`         | BEFORE INSERT OR UPDATE                                                                           | `normalize_delivery_area`                       | `20260820_branch_delivery_control:278`              |
| `set_branch_delivery_areas_updated_at`             | `branch_delivery_areas`         | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260820_branch_delivery_control:157`              |
| `signal_area_change`                               | `branch_delivery_areas`         | AFTER INSERT OR UPDATE                                                                            | `signal_area_change`                            | `20260820_ops_change_events:128`                    |
| `admin_push_enqueue_delivery`                      | `branch_delivery_events`        | AFTER INSERT                                                                                      | `admin_push_enqueue_delivery`                   | `20260928_admin_push_closure_notifications:403`     |
| `set_branch_delivery_zones_updated_at`             | `branch_delivery_zones`         | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260710_delivery_zones:56`                        |
| `emit_modifier_availability_event`                 | `branch_modifier_availability`  | AFTER INSERT OR UPDATE                                                                            | `emit_modifier_availability_event`              | `20260820_branch_modifier_availability:152`         |
| `normalize_modifier_availability`                  | `branch_modifier_availability`  | BEFORE INSERT OR UPDATE                                                                           | `normalize_modifier_availability`               | `20260820_branch_modifier_availability:94`          |
| `set_branch_modifier_availability_updated_at`      | `branch_modifier_availability`  | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260820_branch_modifier_availability:66`          |
| `signal_modifier_availability_change`              | `branch_modifier_availability`  | AFTER INSERT OR UPDATE                                                                            | `signal_modifier_availability_change`           | `20260820_branch_modifier_availability:173`         |
| `emit_branch_availability_event`                   | `branch_product_availability`   | AFTER INSERT OR UPDATE                                                                            | `emit_branch_availability_event`                | `20260820_branch_availability_snooze:232`           |
| `normalize_branch_availability`                    | `branch_product_availability`   | BEFORE INSERT OR UPDATE                                                                           | `normalize_branch_availability`                 | `20260820_branch_availability_snooze:156`           |
| `set_branch_product_availability_updated_at`       | `branch_product_availability`   | BEFORE UPDATE                                                                                     | `set_updated_at`                                | dynamic                                             |
| `signal_availability_change`                       | `branch_product_availability`   | AFTER INSERT OR UPDATE                                                                            | `signal_availability_change`                    | `20260820_ops_change_events:88`                     |
| `emit_variant_availability_event`                  | `branch_variant_availability`   | AFTER INSERT OR UPDATE                                                                            | `emit_variant_availability_event`               | `20260923_branch_variant_availability:225`          |
| `normalize_variant_availability`                   | `branch_variant_availability`   | BEFORE INSERT OR UPDATE                                                                           | `normalize_variant_availability`                | `20260923_branch_variant_availability:167`          |
| `set_branch_variant_availability_updated_at`       | `branch_variant_availability`   | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260923_branch_variant_availability:118`          |
| `signal_variant_availability_change`               | `branch_variant_availability`   | AFTER INSERT OR UPDATE                                                                            | `signal_variant_availability_change`            | `20260923_branch_variant_availability:249`          |
| `set_branch_working_hours_updated_at`              | `branch_working_hours`          | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260820_branch_delivery_control:162`              |
| `emit_branch_delivery_event`                       | `branches`                      | AFTER INSERT OR UPDATE                                                                            | `emit_branch_delivery_event`                    | `20260820_branch_delivery_control:259`              |
| `normalize_branch_delivery_pause`                  | `branches`                      | BEFORE INSERT OR UPDATE                                                                           | `normalize_branch_delivery_pause`               | `20260820_branch_delivery_control:192`              |
| `set_branches_updated_at`                          | `branches`                      | BEFORE UPDATE                                                                                     | `set_updated_at`                                | dynamic                                             |
| `signal_delivery_change`                           | `branches`                      | AFTER UPDATE                                                                                      | `signal_delivery_change`                        | `20260820_ops_change_events:108`                    |
| `set_campaigns_updated_at`                         | `campaigns`                     | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260728_discounts_campaigns:85`                   |
| `audit_admin_action`                               | `categories`                    | AFTER INSERT OR DELETE OR UPDATE                                                                  | `audit_admin_table_change`                      | `20261007_audit_trail:379`                          |
| `set_categories_updated_at`                        | `categories`                    | BEFORE UPDATE                                                                                     | `set_updated_at`                                | dynamic                                             |
| `enforce_deletion_lock_checkout_sessions`          | `checkout_sessions`             | BEFORE INSERT                                                                                     | `enforce_account_deletion_lock`                 | `20260715_account_deletion_lock:74`                 |
| `set_checkout_sessions_updated_at`                 | `checkout_sessions`             | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260712_checkout_sessions:64`                     |
| `trg_checkout_sessions_drop_attempt_records`       | `checkout_sessions`             | BEFORE DELETE                                                                                     | `checkout_session_drop_attempt_records`         | `20261023_payment_records_retention_and_limits:207` |
| `trg_checkout_sessions_item_note_length`           | `checkout_sessions`             | BEFORE INSERT OR UPDATE OF snapshot                                                               | `enforce_checkout_session_item_notes`           | `20261023_payment_records_retention_and_limits:412` |
| `trg_checkout_sessions_note_length`                | `checkout_sessions`             | BEFORE INSERT OR UPDATE OF notes                                                                  | `enforce_order_note`                            | `20260819_order_note_length_limit:172`              |
| `set_comp_members_updated_at`                      | `comp_members`                  | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260826_comp_members:48`                          |
| `audit_admin_action`                               | `coupons`                       | AFTER INSERT OR DELETE OR UPDATE                                                                  | `audit_admin_table_change`                      | `20261007_audit_trail:379`                          |
| `guard_used_coupon_identity`                       | `coupons`                       | BEFORE DELETE OR UPDATE OF code                                                                   | `guard_used_coupon_identity`                    | `20260810_coupon_code_identity_guard:52`            |
| `set_coupons_updated_at`                           | `coupons`                       | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260707_coupons:25`                               |
| `set_homepage_banners_updated_at`                  | `homepage_banners`              | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260712_homepage_banners:42`                      |
| `set_integration_settings_updated_at`              | `integration_settings`          | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260707_integration_settings:31`                  |
| `set_legal_documents_updated_at`                   | `legal_documents`               | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260712_legal_documents:38`                       |
| `set_loyalty_multipliers_updated_at`               | `loyalty_multipliers`           | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260910_loyalty_multipliers:114`                  |
| `append_only_rows`                                 | `loyalty_redemption_shortfalls` | BEFORE DELETE OR UPDATE                                                                           | `audit_rows_are_append_only`                    | `20261019_loyalty_points_reservation:159`           |
| `append_only_truncate`                             | `loyalty_redemption_shortfalls` | BEFORE TRUNCATE                                                                                   | `audit_rows_are_append_only`                    | `20261019_loyalty_points_reservation:163`           |
| `set_loyalty_transactions_safe_reason`             | `loyalty_transactions`          | BEFORE INSERT OR UPDATE                                                                           | `set_loyalty_safe_reason`                       | `20260724_loyalty_reason_history_safe:61`           |
| `set_modifier_groups_updated_at`                   | `modifier_groups`               | BEFORE UPDATE                                                                                     | `set_updated_at`                                | dynamic                                             |
| `set_modifiers_updated_at`                         | `modifiers`                     | BEFORE UPDATE                                                                                     | `set_updated_at`                                | dynamic                                             |
| `trg_modifiers_guard_open_checkout`                | `modifiers`                     | BEFORE DELETE OR UPDATE OF id                                                                     | `guard_catalog_delete_open_checkout`            | `20261021_catalog_delete_open_checkout_guard:267`   |
| `normalize_manual_pos_sync_notification`           | `notification_log`              | BEFORE INSERT                                                                                     | `normalize_manual_pos_sync_notification`        | `20260813_manual_only_pos_resend:245`               |
| `set_notification_log_updated_at`                  | `notification_log`              | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260714_push_notifications:91`                    |
| `set_operations_alert_outbox_updated_at`           | `operations_alert_outbox`       | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260723_smart_operations_alerts_digest:1034`      |
| `set_operations_alert_settings_updated_at`         | `operations_alert_settings`     | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260723_smart_operations_alerts_digest:868`       |
| `set_operations_alert_state_updated_at`            | `operations_alert_state`        | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260723_smart_operations_alerts_digest:934`       |
| `validate_new_order_item_modifiers_on_modifier`    | `order_item_modifiers`          | AFTER INSERT                                                                                      | `enforce_new_order_item_modifier_contract`      | `20260810_order_modifier_contract:160`              |
| `trg_enforce_order_item_note`                      | `order_items`                   | BEFORE INSERT OR UPDATE OF note                                                                   | `enforce_order_item_note`                       | `20260821_order_item_notes:129`                     |
| `validate_new_order_item_modifiers_on_item`        | `order_items`                   | AFTER INSERT                                                                                      | `enforce_new_order_item_modifier_contract`      | `20260810_order_modifier_contract:154`              |
| `set_order_refunds_updated_at`                     | `order_refunds`                 | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260724_order_confirmation_state_machine:151`     |
| `append_only_rows`                                 | `order_status_audit`            | BEFORE DELETE OR UPDATE                                                                           | `audit_rows_are_append_only`                    | `20261019_loyalty_points_reservation:159`           |
| `append_only_truncate`                             | `order_status_audit`            | BEFORE TRUNCATE                                                                                   | `audit_rows_are_append_only`                    | `20261019_loyalty_points_reservation:163`           |
| `aa_normalize_known_pos_failure_for_manual_resend` | `orders`                        | BEFORE INSERT OR UPDATE OF lazywait_sync_state, sync_next_attempt_at, sync_last_error             | `normalize_known_pos_failure_for_manual_resend` | `20260813_manual_only_pos_resend:89`                |
| `audit_order_status_change`                        | `orders`                        | AFTER UPDATE OF status                                                                            | `audit_order_status_change`                     | `20261007_audit_trail:184`                          |
| `emit_orders_change_event`                         | `orders`                        | AFTER INSERT OR UPDATE                                                                            | `emit_order_change_event`                       | `20260724_order_read_contracts:400`                 |
| `enforce_customer_manual_resend_limit`             | `orders`                        | BEFORE INSERT OR UPDATE OF lazywait_sync_state, pos_customer_retry_count, pos_create_attempted_at | `enforce_customer_manual_resend_limit`          | `20260813_manual_only_pos_resend:208`               |
| `enforce_deletion_lock_orders`                     | `orders`                        | BEFORE INSERT                                                                                     | `enforce_account_deletion_lock`                 | `20260715_account_deletion_lock:69`                 |
| `enforce_orders_refund_transition`                 | `orders`                        | BEFORE UPDATE OF refund_state                                                                     | `enforce_refund_state_transition`               | `20260724_order_confirmation_state_machine:599`     |
| `open_orders_refund_record`                        | `orders`                        | AFTER INSERT OR UPDATE                                                                            | `open_order_refund_record`                      | `20260724_order_confirmation_state_machine:565`     |
| `set_orders_lazywait_initial_sync`                 | `orders`                        | BEFORE INSERT                                                                                     | `set_lazywait_initial_sync`                     | `20260708_lazywait_integration:87`                  |
| `set_orders_number`                                | `orders`                        | BEFORE INSERT                                                                                     | `set_order_number`                              | `20260707_orders:87`                                |
| `set_orders_refund_enrollment`                     | `orders`                        | BEFORE INSERT OR UPDATE                                                                           | `set_order_refund_enrollment`                   | `20260724_order_confirmation_state_machine:511`     |
| `set_orders_refund_progress_guard`                 | `orders`                        | BEFORE INSERT OR UPDATE                                                                           | `guard_order_progress_refund`                   | `20261022_pos_resend_refund_guards:592`             |
| `set_orders_updated_at`                            | `orders`                        | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260707_orders:92`                                |
| `set_pos_sync_deadline`                            | `orders`                        | BEFORE INSERT OR UPDATE OF lazywait_sync_state                                                    | `set_pos_sync_deadline`                         | `20260721_lazywait_confirmation_lifecycle:120`      |
| `trg_orders_note_length`                           | `orders`                        | BEFORE INSERT OR UPDATE OF notes                                                                  | `enforce_order_note`                            | `20260819_order_note_length_limit:165`              |
| `set_otp_challenges_updated_at`                    | `otp_challenges`                | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260710_whatsapp_otp:43`                          |
| `set_payment_records_updated_at`                   | `payment_records`               | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260707_payments_and_sync:33`                     |
| `stamp_payment_record_ts`                          | `payment_records`               | BEFORE INSERT OR UPDATE                                                                           | `stamp_payment_record_ts`                       | `20260712_tap_payments:62`                          |
| `audit_admin_action`                               | `product_variants`              | AFTER INSERT OR DELETE OR UPDATE                                                                  | `audit_admin_table_change`                      | `20261007_audit_trail:379`                          |
| `set_product_variants_updated_at`                  | `product_variants`              | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260824_product_variants:94`                      |
| `trg_product_variants_guard_open_checkout`         | `product_variants`              | BEFORE DELETE OR UPDATE OF id                                                                     | `guard_catalog_delete_open_checkout`            | `20261021_catalog_delete_open_checkout_guard:263`   |
| `audit_admin_action`                               | `products`                      | AFTER INSERT OR DELETE OR UPDATE                                                                  | `audit_admin_table_change`                      | `20261007_audit_trail:379`                          |
| `set_products_updated_at`                          | `products`                      | BEFORE UPDATE                                                                                     | `set_updated_at`                                | dynamic                                             |
| `trg_products_guard_open_checkout`                 | `products`                      | BEFORE DELETE OR UPDATE OF id                                                                     | `guard_catalog_delete_open_checkout`            | `20261021_catalog_delete_open_checkout_guard:259`   |
| `set_profiles_updated_at`                          | `profiles`                      | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260707_profiles:19`                              |
| `trg_profiles_text_bounds`                         | `profiles`                      | BEFORE INSERT OR UPDATE OF full_name, email                                                       | `enforce_profile_text_bounds`                   | `20261005_server_input_bounds:220`                  |
| `enforce_deletion_lock_push_devices`               | `push_devices`                  | BEFORE INSERT                                                                                     | `enforce_account_deletion_lock`                 | `20260715_account_deletion_lock:84`                 |
| `set_push_devices_updated_at`                      | `push_devices`                  | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260714_push_notifications:34`                    |
| `set_staff_branch_assignments_updated_at`          | `staff_branch_assignments`      | BEFORE UPDATE                                                                                     | `set_updated_at`                                | `20260820_ops_branch_scoping:51`                    |

### Indexes (explicit `CREATE INDEX`)

| Index                                               | Table                               | Unique | Last created in                                      |
| --------------------------------------------------- | ----------------------------------- | ------ | ---------------------------------------------------- |
| `account_deletion_requests_due_idx`                 | `account_deletion_requests`         |        | `20260715_account_deletion`                          |
| `account_deletion_requests_one_active`              | `account_deletion_requests`         | yes    | `20260715_account_deletion`                          |
| `account_deletion_resolution_audit_request_idx`     | `account_deletion_resolution_audit` |        | `20260810_account_deletion_manual_review_resolution` |
| `account_deletion_resolution_audit_resolved_by_idx` | `account_deletion_resolution_audit` |        | `20260810_security_performance_hardening`            |
| `addresses_customer_id_idx`                         | `addresses`                         |        | `20260707_addresses`                                 |
| `addresses_one_default_per_customer`                | `addresses`                         | yes    | `20260801_address_single_default`                    |
| `admin_action_audit_at_idx`                         | `admin_action_audit`                |        | `20261007_audit_trail`                               |
| `admin_action_audit_target_idx`                     | `admin_action_audit`                |        | `20261007_audit_trail`                               |
| `admin_push_outbox_branch_id_idx`                   | `admin_push_outbox`                 |        | `20261017_advisor_fixes`                             |
| `admin_push_outbox_pending_idx`                     | `admin_push_outbox`                 |        | `20260928_admin_push_closure_notifications`          |
| `admin_push_outbox_terminal_idx`                    | `admin_push_outbox`                 |        | `20260928_admin_push_closure_notifications`          |
| `admin_push_subscriptions_admin_idx`                | `admin_push_subscriptions`          |        | `20260927_admin_push_subscriptions`                  |
| `app_settings_payment_updated_by_idx`               | `app_settings`                      |        | `20261017_advisor_fixes`                             |
| `bae_branch_created_idx`                            | `branch_availability_events`        |        | `20260820_branch_availability_snooze`                |
| `bae_product_created_idx`                           | `branch_availability_events`        |        | `20260820_branch_availability_snooze`                |
| `bae_variant_id_idx`                                | `branch_availability_events`        |        | `20260923_branch_variant_availability`               |
| `branch_availability_events_changed_by_idx`         | `branch_availability_events`        |        | `20261017_advisor_fixes`                             |
| `branch_availability_events_modifier_id_idx`        | `branch_availability_events`        |        | `20261017_advisor_fixes`                             |
| `bar_started_idx`                                   | `branch_availability_runs`          |        | `20260820_branch_availability_sweeper`               |
| `bda_branch_sort_idx`                               | `branch_delivery_areas`             |        | `20260820_branch_delivery_control`                   |
| `bde_branch_created_idx`                            | `branch_delivery_events`            |        | `20260820_branch_delivery_control`                   |
| `branch_delivery_events_area_id_idx`                | `branch_delivery_events`            |        | `20261017_advisor_fixes`                             |
| `branch_delivery_events_changed_by_idx`             | `branch_delivery_events`            |        | `20261017_advisor_fixes`                             |
| `bdr_branch_recent_idx`                             | `branch_delivery_requests`          |        | `20260916_branch_delivery_requests`                  |
| `bdr_one_open_per_branch`                           | `branch_delivery_requests`          | yes    | `20260916_branch_delivery_requests`                  |
| `bdr_pending_idx`                                   | `branch_delivery_requests`          |        | `20260916_branch_delivery_requests`                  |
| `branch_delivery_requests_requested_by_idx`         | `branch_delivery_requests`          |        | `20261017_advisor_fixes`                             |
| `branch_delivery_requests_resolved_by_idx`          | `branch_delivery_requests`          |        | `20261017_advisor_fixes`                             |
| `bdz_branch_active_idx`                             | `branch_delivery_zones`             |        | `20260710_delivery_zones`                            |
| `bdz_one_active_per_branch`                         | `branch_delivery_zones`             | yes    | `20260710_delivery_zones`                            |
| `bdz_polygon_gist`                                  | `branch_delivery_zones`             |        | `20260710_delivery_zones`                            |
| `branch_delivery_zones_updated_by_idx`              | `branch_delivery_zones`             |        | `20260810_security_performance_hardening`            |
| `bma_modifier_id_idx`                               | `branch_modifier_availability`      |        | `20260820_branch_modifier_availability`              |
| `bma_snoozed_until_idx`                             | `branch_modifier_availability`      |        | `20260820_branch_modifier_availability`              |
| `bpa_product_id_idx`                                | `branch_product_availability`       |        | `20260707_catalog`                                   |
| `bpa_snoozed_until_idx`                             | `branch_product_availability`       |        | `20260820_branch_availability_snooze`                |
| `branch_reference_entries_created_by_idx`           | `branch_reference_entries`          |        | `20261017_advisor_fixes`                             |
| `bre_branch_order_idx`                              | `branch_reference_entries`          |        | `20260917_branch_reference_entries`                  |
| `branch_reference_reveals_revealed_by_idx`          | `branch_reference_reveals`          |        | `20261017_advisor_fixes`                             |
| `brr_branch_idx`                                    | `branch_reference_reveals`          |        | `20260917_branch_reference_entries`                  |
| `brr_entry_idx`                                     | `branch_reference_reveals`          |        | `20260917_branch_reference_entries`                  |
| `bva_snoozed_until_idx`                             | `branch_variant_availability`       |        | `20260923_branch_variant_availability`               |
| `bva_variant_id_idx`                                | `branch_variant_availability`       |        | `20260923_branch_variant_availability`               |
| `branches_delivery_closed_until_idx`                | `branches`                          |        | `20260820_branch_delivery_control`                   |
| `branches_lazywait_branch_id_idx`                   | `branches`                          |        | `20260708_lazywait_integration`                      |
| `campaign_redemptions_campaign_idx`                 | `campaign_redemptions`              |        | `20260728_discounts_campaigns`                       |
| `campaign_redemptions_order_id_idx`                 | `campaign_redemptions`              |        | `20260810_security_performance_hardening`            |
| `campaign_redemptions_order_uniq`                   | `campaign_redemptions`              | yes    | `20260728_discounts_campaigns`                       |
| `campaign_redemptions_user_idx`                     | `campaign_redemptions`              |        | `20260728_discounts_campaigns`                       |
| `campaigns_active_idx`                              | `campaigns`                         |        | `20260728_discounts_campaigns`                       |
| `campaigns_branch_idx`                              | `campaigns`                         |        | `20260728_discounts_campaigns`                       |
| `campaigns_code_key`                                | `campaigns`                         | yes    | `20260728_discounts_campaigns`                       |
| `campaigns_updated_by_idx`                          | `campaigns`                         |        | `20260810_security_performance_hardening`            |
| `categories_active_sort_idx`                        | `categories`                        |        | `20260707_perf_indexes`                              |
| `checkout_sessions_address_idx`                     | `checkout_sessions`                 |        | `20260801_checkout_session_address_fk_set_null`      |
| `checkout_sessions_branch_id_idx`                   | `checkout_sessions`                 |        | `20261017_advisor_fixes`                             |
| `checkout_sessions_customer_idx`                    | `checkout_sessions`                 |        | `20260712_checkout_sessions`                         |
| `checkout_sessions_idem_idx`                        | `checkout_sessions`                 | yes    | `20260712_checkout_sessions`                         |
| `checkout_sessions_order_id_idx`                    | `checkout_sessions`                 |        | `20261017_advisor_fixes`                             |
| `checkout_sessions_status_idx`                      | `checkout_sessions`                 |        | `20260712_checkout_sessions`                         |
| `comp_member_audit_actor_idx`                       | `comp_member_audit`                 |        | `20260826_comp_members`                              |
| `comp_member_audit_phone_idx`                       | `comp_member_audit`                 |        | `20260827_comp_members_by_phone`                     |
| `comp_member_audit_target_idx`                      | `comp_member_audit`                 |        | `20260826_comp_members`                              |
| `comp_members_active_idx`                           | `comp_members`                      |        | `20260826_comp_members`                              |
| `comp_members_added_by_idx`                         | `comp_members`                      |        | `20261017_advisor_fixes`                             |
| `comp_members_phone_uidx`                           | `comp_members`                      | yes    | `20260827_comp_members_by_phone`                     |
| `comp_members_profile_uidx`                         | `comp_members`                      | yes    | `20260827_comp_members_by_phone`                     |
| `comp_members_unclaimed_idx`                        | `comp_members`                      |        | `20260827_comp_members_by_phone`                     |
| `homepage_banners_active_idx`                       | `homepage_banners`                  |        | `20260712_homepage_banners`                          |
| `homepage_banners_updated_by_idx`                   | `homepage_banners`                  |        | `20260810_security_performance_hardening`            |
| `integration_settings_updated_by_idx`               | `integration_settings`              |        | `20261017_advisor_fixes`                             |
| `integration_sync_logs_created_idx`                 | `integration_sync_logs`             |        | `20260707_payments_and_sync`                         |
| `integration_sync_logs_moyasar_unconfirmed_idx`     | `integration_sync_logs`             |        | `20261013_payment_refund_visibility`                 |
| `integration_sync_logs_order_idx`                   | `integration_sync_logs`             |        | `20260707_payments_and_sync`                         |
| `integration_sync_logs_status_idx`                  | `integration_sync_logs`             |        | `20260707_payments_and_sync`                         |
| `lazywait_catalog_items_entity_idx`                 | `lazywait_catalog_items`            |        | `20260708_lazywait_catalog_mapping`                  |
| `lazywait_catalog_pulls_created_idx`                | `lazywait_catalog_pulls`            |        | `20260708_lazywait_catalog_mapping`                  |
| `lazywait_sync_requests_open_idx`                   | `lazywait_sync_requests`            |        | `20260720_lazywait_sync_scheduler`                   |
| `lazywait_sync_requests_request_id_key`             | `lazywait_sync_requests`            | yes    | `20260720_lazywait_sync_scheduler`                   |
| `lazywait_sync_requests_started_at_idx`             | `lazywait_sync_requests`            |        | `20260720_lazywait_sync_scheduler`                   |
| `legal_documents_updated_by_idx`                    | `legal_documents`                   |        | `20260810_security_performance_hardening`            |
| `loyalty_multipliers_branch_id_idx`                 | `loyalty_multipliers`               |        | `20261017_advisor_fixes`                             |
| `loyalty_multipliers_category_id_idx`               | `loyalty_multipliers`               |        | `20261017_advisor_fixes`                             |
| `loyalty_multipliers_live_idx`                      | `loyalty_multipliers`               |        | `20260910_loyalty_multipliers`                       |
| `loyalty_multipliers_scope_idx`                     | `loyalty_multipliers`               |        | `20260910_loyalty_multipliers`                       |
| `loyalty_multipliers_updated_by_idx`                | `loyalty_multipliers`               |        | `20261017_advisor_fixes`                             |
| `loyalty_transactions_created_by_idx`               | `loyalty_transactions`              |        | `20260810_security_performance_hardening`            |
| `loyalty_tx_one_earn_per_order`                     | `loyalty_transactions`              | yes    | `20260707_loyalty_audit`                             |
| `loyalty_tx_order_idx`                              | `loyalty_transactions`              |        | `20260707_loyalty_audit`                             |
| `loyalty_tx_profile_idx`                            | `loyalty_transactions`              |        | `20260707_loyalty_audit`                             |
| `modifier_groups_lazywait_group_id_key`             | `modifier_groups`                   | yes    | `20260826_import_lazywait_addon_groups`              |
| `modifiers_group_id_idx`                            | `modifiers`                         |        | `20260707_catalog`                                   |
| `modifiers_group_lazywait_addon_key`                | `modifiers`                         | yes    | `20260826_import_lazywait_addon_groups`              |
| `notification_log_order_status_uq`                  | `notification_log`                  | yes    | `20260714_push_notifications`                        |
| `notification_log_pos_sync_uq`                      | `notification_log`                  | yes    | `20260721_lazywait_confirmation_lifecycle`           |
| `operations_alert_events_alert_idx`                 | `operations_alert_events`           |        | `20260723_smart_operations_alerts_digest`            |
| `operations_alert_events_recent_idx`                | `operations_alert_events`           |        | `20260723_smart_operations_alerts_digest`            |
| `operations_alert_outbox_digest_idx`                | `operations_alert_outbox`           |        | `20260723_smart_operations_alerts_digest`            |
| `operations_alert_outbox_email_pending_idx`         | `operations_alert_outbox`           |        | `20260903_operations_alert_email_dispatch`           |
| `operations_alert_outbox_event_idx`                 | `operations_alert_outbox`           |        | `20260723_smart_operations_alerts_digest`            |
| `operations_alert_runs_recent_idx`                  | `operations_alert_runs`             |        | `20260723_smart_operations_alerts_digest`            |
| `operations_alert_settings_updated_by_idx`          | `operations_alert_settings`         |        | `20260810_security_performance_hardening`            |
| `operations_alert_state_open_fp`                    | `operations_alert_state`            | yes    | `20260723_smart_operations_alerts_digest`            |
| `operations_alert_state_recovered_idx`              | `operations_alert_state`            |        | `20260723_smart_operations_alerts_digest`            |
| `operations_alert_state_status_sev_idx`             | `operations_alert_state`            |        | `20260723_smart_operations_alerts_digest`            |
| `operations_alert_state_subsystem_idx`              | `operations_alert_state`            |        | `20260723_smart_operations_alerts_digest`            |
| `operations_digest_runs_recent_idx`                 | `operations_digest_runs`            |        | `20260723_smart_operations_alerts_digest`            |
| `oce_created_idx`                                   | `ops_change_events`                 |        | `20260820_ops_change_events`                         |
| `order_change_events_created_idx`                   | `order_change_events`               |        | `20260724_order_read_contracts`                      |
| `order_change_events_order_id_idx`                  | `order_change_events`               |        | `20260810_security_performance_hardening`            |
| `order_integrity_alert_outbox_pending_uq`           | `order_integrity_alert_outbox`      | yes    | `20260721_order_integrity_watchdog`                  |
| `order_integrity_alert_outbox_status_idx`           | `order_integrity_alert_outbox`      |        | `20260721_order_integrity_watchdog`                  |
| `order_integrity_config_updated_by_idx`             | `order_integrity_config`            |        | `20260810_security_performance_hardening`            |
| `order_integrity_incidents_acknowledged_by_idx`     | `order_integrity_incidents`         |        | `20260810_security_performance_hardening`            |
| `order_integrity_incidents_active_fp`               | `order_integrity_incidents`         | yes    | `20260721_order_integrity_watchdog`                  |
| `order_integrity_incidents_order_idx`               | `order_integrity_incidents`         |        | `20260721_order_integrity_watchdog`                  |
| `order_integrity_incidents_payment_record_id_idx`   | `order_integrity_incidents`         |        | `20261017_advisor_fixes`                             |
| `order_integrity_incidents_rule_idx`                | `order_integrity_incidents`         |        | `20260721_order_integrity_watchdog`                  |
| `order_integrity_incidents_session_id_idx`          | `order_integrity_incidents`         |        | `20261017_advisor_fixes`                             |
| `order_integrity_incidents_status_idx`              | `order_integrity_incidents`         |        | `20260721_order_integrity_watchdog`                  |
| `order_integrity_runs_started_idx`                  | `order_integrity_runs`              |        | `20260721_order_integrity_watchdog`                  |
| `order_integrity_runs_status_idx`                   | `order_integrity_runs`              |        | `20260721_order_integrity_watchdog`                  |
| `order_item_modifiers_item_idx`                     | `order_item_modifiers`              |        | `20260707_orders`                                    |
| `order_item_modifiers_modifier_id_idx`              | `order_item_modifiers`              |        | `20260810_security_performance_hardening`            |
| `order_items_order_id_idx`                          | `order_items`                       |        | `20260707_orders`                                    |
| `order_items_product_id_idx`                        | `order_items`                       |        | `20260810_security_performance_hardening`            |
| `order_items_variant_id_idx`                        | `order_items`                       |        | `20260824_product_variants`                          |
| `order_refunds_idem_uq`                             | `order_refunds`                     | yes    | `20260724_order_confirmation_state_machine`          |
| `order_refunds_one_active_uq`                       | `order_refunds`                     | yes    | `20260724_order_confirmation_state_machine`          |
| `order_refunds_payment_record_id_idx`               | `order_refunds`                     |        | `20261017_advisor_fixes`                             |
| `order_refunds_queue_idx`                           | `order_refunds`                     |        | `20260724_order_confirmation_state_machine`          |
| `order_status_audit_order_idx`                      | `order_status_audit`                |        | `20261007_audit_trail`                               |
| `orders_address_id_idx`                             | `orders`                            |        | `20260810_security_performance_hardening`            |
| `orders_branch_created_idx`                         | `orders`                            |        | `20260707_perf_indexes`                              |
| `orders_comped_idx`                                 | `orders`                            |        | `20260826_comp_members`                              |
| `orders_created_at_idx`                             | `orders`                            |        | `20260707_orders`                                    |
| `orders_customer_created_idx`                       | `orders`                            |        | `20260707_perf_indexes`                              |
| `orders_idempotency_idx`                            | `orders`                            | yes    | `20260707_order_idempotency`                         |
| `orders_lazywait_confirmation_required_idx`         | `orders`                            |        | `20260721_lazywait_confirmation_lifecycle`           |
| `orders_lazywait_order_id_idx`                      | `orders`                            |        | `20260707_perf_indexes`                              |
| `orders_lazywait_queue_idx`                         | `orders`                            |        | `20260708_lazywait_integration`                      |
| `orders_lazywait_ref_idx`                           | `orders`                            |        | `20260712_checkout_sessions_hardening`               |
| `orders_lazywait_syncing_idx`                       | `orders`                            |        | `20260708_lazywait_stale_reap`                       |
| `orders_refund_active_idx`                          | `orders`                            |        | `20260724_order_confirmation_state_machine`          |
| `orders_status_created_idx`                         | `orders`                            |        | `20260707_perf_indexes`                              |
| `orders_stranded_sync_health_idx`                   | `orders`                            |        | `20260810_stranded_order_alert_and_index`            |
| `otp_challenges_expires_idx`                        | `otp_challenges`                    |        | `20260710_whatsapp_otp`                              |
| `otp_challenges_lookup_idx`                         | `otp_challenges`                    |        | `20260710_whatsapp_otp`                              |
| `otp_send_reservations_phone_idx`                   | `otp_send_reservations`             |        | `20260831_otp_login_rate_limit`                      |
| `payment_records_one_active_idx`                    | `payment_records`                   | yes    | `20260712_tap_payments`                              |
| `payment_records_one_active_session_idx`            | `payment_records`                   | yes    | `20260712_checkout_sessions`                         |
| `payment_records_order_idx`                         | `payment_records`                   |        | `20260707_payments_and_sync`                         |
| `payment_records_provider_checkout_ref_idx`         | `payment_records`                   |        | `20260824_moyasar_payment_provider`                  |
| `payment_records_provider_ref_idx`                  | `payment_records`                   | yes    | `20260707_payments_and_sync`                         |
| `payment_records_ref_txn_idx`                       | `payment_records`                   |        | `20260712_tap_payments`                              |
| `payment_records_session_idx`                       | `payment_records`                   |        | `20260712_checkout_sessions`                         |
| `payment_records_status_idx`                        | `payment_records`                   |        | `20260707_payments_and_sync`                         |
| `pmg_group_id_idx`                                  | `product_modifier_groups`           |        | `20260707_catalog`                                   |
| `product_variants_lazywait_price_id_key`            | `product_variants`                  | yes    | `20260824_product_variants`                          |
| `product_variants_product_id_idx`                   | `product_variants`                  |        | `20260824_product_variants`                          |
| `products_active_sort_idx`                          | `products`                          |        | `20260707_perf_indexes`                              |
| `products_category_id_idx`                          | `products`                          |        | `20260707_catalog`                                   |
| `products_lazywait_item_id_idx`                     | `products`                          |        | `20260708_lazywait_integration`                      |
| `push_devices_active_promos_idx`                    | `push_devices`                      |        | `20260714_push_notifications`                        |
| `push_devices_customer_idx`                         | `push_devices`                      |        | `20260714_push_notifications`                        |
| `role_change_audit_actor_idx`                       | `role_change_audit`                 |        | `20260810_staff_role_administration`                 |
| `role_change_audit_target_idx`                      | `role_change_audit`                 |        | `20260810_staff_role_administration`                 |
| `sba_branch_id_idx`                                 | `staff_branch_assignments`          |        | `20260820_ops_branch_scoping`                        |
| `staff_branch_assignments_assigned_by_idx`          | `staff_branch_assignments`          |        | `20261017_advisor_fixes`                             |
| `whatsapp_message_logs_created_idx`                 | `whatsapp_message_logs`             |        | `20260710_whatsapp_otp`                              |
| `whatsapp_message_logs_phone_idx`                   | `whatsapp_message_logs`             |        | `20260710_whatsapp_otp`                              |

### Grants

Function execute grants are in the Functions table above (`Executable by`). Default privileges in the dump grant `ALL` on tables, sequences and functions in `public` to `anon`, `authenticated` and `service_role`, which is why the project's `revoke ... from public` statements do not remove `anon` and the migrations say `from public, anon` (CLAUDE.md section 8, migration `20260919120000_security_audit_db_hardening`). The Tables table above shows the resulting table-level grants.

## 5. The effective schema compared with `docs/reference/database.md`

Kept as written from `results/dynamic/schema-vs-reference.md` (headings lowered).

### Effective schema at 6220ee3 compared with docs/reference/database.md

Left side: the local database `sma_chain_template` (169 migrations + harness.sql + seed.sql, PostgreSQL 16.15), dumped to `effective-schema-tip.sql`. Right side: `docs/reference/database.md` at the same commit, which is generated by `docs/reference/docs-generate.mjs` from the text of the migrations ("Describes the REPOSITORY, not live Production"). Method: catalog queries on the left; a parse of the three tables/lists on the right. The reference document lists tables, functions (names) and triggers (names). It has a per-table count of `create policy` statements and no policy names. It lists no indexes, grants or cron jobs. So there is nothing to compare those against.

#### Counts

| Object    | Local database (public unless stated)                                      | database.md                                                |
| --------- | -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Tables    | 69 base tables (+1 view, `lazywait_sync_cron_health`)                      | 69                                                         |
| Functions | 249 overloads, 248 distinct names                                          | 251 names listed                                           |
| Policies  | 87 in public (+8 on storage.objects)                                       | 90 (sum of the per-table `create policy` statement counts) |
| Triggers  | 99 in public (+2 on auth.users); 91 distinct names in public, 93 with auth | 90 names                                                   |
| Indexes   | 251 in public                                                              | not listed                                                 |
| Cron jobs | 12                                                                         | not listed                                                 |

#### Tables

Same 69 names on both sides, nothing in one and not the other. Only difference: the view `lazywait_sync_cron_health` exists live and is not in the tables list (the document says tables; no view section exists). 10 tables show "none declared" for policies; for them live `pg_policies` also has no policy except `lazywait_catalog_items` and `lazywait_catalog_pulls`, each with 1 live policy (see below).

#### Functions (names)

- In database.md, not live (3): `pg_temp` (an artefact: the generator read `pg_temp.sma_nrm` from `202610x_cash_order_input_match_expired_session_lookup.sql`, a temporary helper function that disappears at the end of the session), `tap_begin_payment_attempt` and `tap_begin_session_attempt` (both dropped by `202610x_drop_tap_payment_rpcs.sql`; the document says "the last definition wins" and does not note the drop).
- Live, not in database.md: none.
- After removing those three, 248 names on both sides.

#### Triggers: F-DRF-05-004 is CONFIRMED, and there is a reverse gap

database.md says "90 trigger names are declared". In `pg_trigger` (non-internal), 85 of them exist and 5 do not:

| Name in database.md | Why it is not in pg_trigger                                                                                                                    |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `audit_probe`       | created on a TEMPORARY table inside a verification DO block of `202610x_audit_trail.sql` (lines 664 to 693), gone after the block              |
| `probe`             | created on a `pg_temp` function/table and dropped in `202610x_rls_initplan_live_board_order_year.sql` (lines 542 to 545)                       |
| `v20261023_note`    | temporary probe in `202610x_payment_records_retention_and_limits.sql` (line 618)                                                               |
| `v20261023_drop`    | temporary probe in the same file (line 620)                                                                                                    |
| `set_`              | not a name at all: the generator cut the format string `'create trigger set_%1$s_updated_at ...'` in `202607x_catalog.sql` line 107 at the `%` |

Live triggers that database.md does not list (8; 93 live distinct names = 85 + 8):

| Live trigger                                                                                                                                                                                  | Created by                                                                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `set_products_updated_at`, `set_categories_updated_at`, `set_modifier_groups_updated_at`, `set_modifiers_updated_at`, `set_branches_updated_at`, `set_branch_product_availability_updated_at` | the dynamic loop in `202607x_catalog.sql` (the `set_%1$s_updated_at` format string above), so the generator never sees the names              |
| `validate_new_order_item_modifiers_on_item`, `validate_new_order_item_modifiers_on_modifier`                                                                                                  | `create constraint trigger` in `202608x_order_modifier_contract.sql` lines 154 and 160; the generator evidently matches only `create trigger` |

So the trigger list is wrong in both directions: 5 listed names are not triggers on any live table, and 8 live triggers are absent. Note the two constraint triggers are order-integrity triggers (modifier validation), the more consequential omission.

#### Policies

database.md gives, per table, the number of `create policy` statements across all migrations, not the number of policies in force, so the two columns are expected to differ where a migration drops and recreates a policy. Totals: 90 statements against 87 live policies in public. Tables where the per-table numbers differ (statements in document | live policies):

branch_delivery_zones 3 | 2; branch_product_availability 1 | 2; lazywait_catalog_items 0 | 1; lazywait_catalog_pulls 0 | 1; modifier_groups 1 | 2; notification_log 2 | 1; order_item_modifiers 2 | 1; order_items 2 | 1; product_modifier_groups 1 | 2; product_variants 4 | 3; push_devices 4 | 1.

The cases with a live policy but "0" or fewer statements (lazywait_catalog_items, lazywait_catalog_pulls, branch_product_availability, modifier_groups, product_modifier_groups) mean the policy is created by something other than a literal `create policy` statement (a dynamic `execute format(...)` loop or similar). The document therefore tells a reader a table has no policy (the "none declared" label, which the document itself says is "a genuine gap or not client-reachable") when RLS in fact has one. For `lazywait_catalog_items` and `lazywait_catalog_pulls` the document's "none declared" is wrong as a statement about the live schema. Worth a human look at which migration creates them; I did not trace each.

#### Not compared

Indexes (251 live), grants and default privileges, cron jobs (12 live) have no counterpart in database.md. They are in the dump for X01.

## 6. Package notes kept as written

Each section below is the full text of `notes/schema-state/<package>.md`, with its headings lowered two levels. They hold the per-object detail: for each function, table, policy, trigger or index a package read, where it is defined, whether it is still effective, and the findings attached.

<!-- source: notes/schema-state/DBM-01.md -->

### Schema state: DBM-01 (migrations 20260707120000 to 20260707121300)

Method. For every object these fourteen files create, alter, drop or grant on,
all 162 files in `supabase/migrations/` were searched for a later definition
(`create or replace function public.<name>(`, `drop function`, `policy <name>`,
`trigger <name>`, `index <name>`, `alter|drop table public.<name>`,
`type public.<name>`). The result was then checked against the catalog of
`audit_dbm_01_1`, a clone of `sma_chain_template` (the whole chain applied
locally). "Effective here" means the definition in this package is still the
one in force at the end of the chain. The chain includes the unapplied
`20260824100000_moyasar_payment_provider.sql`, so the local end state can differ
from Production wherever that file touches an object.

#### Functions

| Function                                     | Defined at         | Effective here? | Last definition / note                                                                                                             |
| -------------------------------------------- | ------------------ | --------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `set_updated_at()`                           | 20260707120000:35  | no              | 20260709120000 pins `search_path = public`; invoker, trigger-only                                                                  |
| `current_app_role()`                         | 20260707120100:69  | yes (body)      | body unchanged; EXECUTE revoked from public, anon, authenticated at 20260810143000:89 (clone ACL: `service_role` only)             |
| `is_admin()`                                 | 20260707120100:76  | no              | 20260810142000: role `admin` **and** `jwt_has_aal2()` (read with `pg_get_functiondef`)                                             |
| `is_staff()`                                 | 20260707120100:84  | no              | 20260810142000 (AAL2 added)                                                                                                        |
| `handle_new_user()`                          | 20260707120100:94  | no              | 20261005120000_server_input_bounds                                                                                                 |
| `validate_coupon(text, numeric)`             | 20260707120400:46  | no              | 20260920120000; grant still `authenticated` only (F-DBM-01-011, F-DBM-01-012)                                                      |
| `set_order_number()`                         | 20260707120500:73  | no              | 20261006120000 (Riyadh year) (F-DBM-01-007)                                                                                        |
| `place_order` 6 args                         | 20260707120700:15  | no              | dropped 20260707120800:19                                                                                                          |
| `place_order` 7 args                         | 20260707120800:21  | no              | dropped and recreated 20260707120900:58-59                                                                                         |
| `place_order` 7 args (ledger)                | 20260707120900:59  | no              | dropped 20260707121400:19; effective is the 9-arg body last written by 20260924120000; its ACL in the clone is `service_role` only |
| `adjust_loyalty_points(uuid, integer)`       | 20260707120800:256 | no              | dropped 20260707120900:307                                                                                                         |
| `adjust_loyalty_points(uuid, integer, text)` | 20260707120900:310 | **yes**         | no later definition anywhere; ACL `authenticated`, `service_role`; gate `is_admin()` is now AAL2 (F-DBM-01-013 on live drift)      |
| `list_integration_settings()`                | 20260707121000:55  | **yes**         | no later definition; ACL `authenticated`; gate `is_admin()` before the read                                                        |
| `upsert_integration_settings(...)`           | 20260707121000:87  | no              | 20260710170000 (secret merge `old                                                                                                  |     | new`; `public_config`still replaced whole, and the only caller,`src/lib/api.ts:458-464`, always sends it) |
| `confirm_order_payment(...)`                 | 20260707121300:75  | no              | 20261003120000 (already-paid refusal added; F-DBM-01-001 and -002 persist)                                                         |
| `record_order_sync(...)`                     | 20260707121300:130 | **yes**         | no later definition; ACL `service_role` only; no call site (F-DBM-01-008)                                                          |

All SECURITY DEFINER functions here pin `search_path = public`. Every client
grant names `public, anon` in the revoke (20260707120400:106,
20260707120700:197-198, 20260707120800:247-248 and :278,
20260707120900:301-302 and :341, 20260707121000:141-143,
20260707121300:123 and :158), so the `revoke ... from public` trap in
CLAUDE.md §8 does not apply.

#### Types

| Type             | Defined at        | Effective state (clone)                                                                |
| ---------------- | ----------------- | -------------------------------------------------------------------------------------- |
| `user_role`      | 20260707120000:12 | `customer, admin, accountant, branch_staff, call_center` (values added 20260820100000) |
| `order_status`   | :15               | unchanged                                                                              |
| `order_type`     | :19               | unchanged                                                                              |
| `payment_status` | :23               | unchanged, still `pending, paid` only                                                  |
| `sync_status`    | :27               | unchanged; superseded in use by `orders.lazywait_sync_state`                           |
| `coupon_type`    | :30               | unchanged                                                                              |

#### Tables, RLS, grants

| Table                                                                                                                          | Created at          | RLS                | Effective grants to anon / authenticated (clone)                                                                             | Later changes                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `profiles`                                                                                                                     | 20260707120100:5    | on                 | authenticated: SELECT; UPDATE (`full_name`, `email`)                                                                         | `phone_number` UPDATE revoked 20260806120000:210; altered later (latest by grep 20260710140000)                                                                                                                              |
| `branches`, `categories`, `products`, `modifier_groups`, `modifiers`, `product_modifier_groups`, `branch_product_availability` | 20260707120200:8-97 | on (loop :113-128) | anon: SELECT; authenticated: SELECT, INSERT, UPDATE, DELETE; no TRUNCATE (checked for `profiles`, `coupons`, `app_settings`) | `*_select_public` policies on four tables replaced by `*_select_active_public` + `*_select_inactive_staff` (20260810143000); `*_admin_write` (FOR ALL, `is_admin()`) still effective from :122-126                           |
| `addresses`                                                                                                                    | 20260707120300:5    | on                 | authenticated: SELECT, INSERT, UPDATE, DELETE                                                                                | `addresses_own_all` rewritten for initplan (20260810130000); `addresses_staff_read` effective from :43                                                                                                                       |
| `coupons`                                                                                                                      | 20260707120400:7    | on                 | authenticated: all four (policy `coupons_admin_all`, effective from :36)                                                     | none found                                                                                                                                                                                                                   |
| `orders`                                                                                                                       | 20260707120500:12   | on                 | authenticated: column SELECT only (27 columns; no `customer_phone`, `customer_name`, `coupon_code`, `customer_id`)           | table grant replaced by column grants (20260724200000, 20260922120000); UPDATE(status) revoked 20260724200000:57; `orders_admin_update` still listed (F-DBM-01-009); `orders_select_own_or_staff` rewritten (20261006120000) |
| `order_items`, `order_item_modifiers`                                                                                          | :47, :60            | on                 | authenticated: SELECT                                                                                                        | policies now use `caller_can_read_order` (20260724200000)                                                                                                                                                                    |
| `app_settings`                                                                                                                 | 20260707120600:8    | on                 | anon: SELECT; authenticated: SELECT, UPDATE (policy `app_settings_admin_update`, effective from :43)                         | many columns added later (latest by grep 20261005120000)                                                                                                                                                                     |
| `loyalty_transactions`                                                                                                         | 20260707120900:21   | on                 | authenticated: SELECT                                                                                                        | type CHECK widened later (20260909120000, 20260918120000); select policy rewritten 20261006120000                                                                                                                            |
| `integration_settings`                                                                                                         | 20260707121000:17   | on, **0 policies** | none                                                                                                                         | rows and columns extended 20260710140000, 20260710170000                                                                                                                                                                     |
| `payment_records`                                                                                                              | 20260707121300:13   | on                 | authenticated: SELECT (policy `payment_records_staff_read`, effective from :43)                                              | columns added by later payment migrations                                                                                                                                                                                    |
| `integration_sync_logs`                                                                                                        | 20260707121300:47   | on                 | authenticated: SELECT (policy effective from :66)                                                                            | none to the table definition found                                                                                                                                                                                           |

Sequence `order_number_seq` (20260707120500:10): still used by the effective
`set_order_number`. It is not transactional, so a rolled-back order still
consumes a number (seen locally: numbers 4-9 used by three rolled-back runs).

#### Triggers

All created here and still present in the clone: `set_profiles_updated_at`,
`on_auth_user_created` (on `auth.users`), `set_addresses_updated_at`,
`set_coupons_updated_at`, `set_orders_number`, `set_orders_updated_at`,
`set_app_settings_updated_at`, `set_integration_settings_updated_at`,
`set_payment_records_updated_at`, and the six `set_<t>_updated_at` triggers
created by the loop at 20260707120200:100-110. All are BEFORE ROW except
`on_auth_user_created` (AFTER INSERT); none recurse.

#### Indexes

Still present in the clone: `products_category_id_idx`, `modifiers_group_id_idx`,
`pmg_group_id_idx`, `bpa_product_id_idx`, `addresses_customer_id_idx`,
`orders_created_at_idx`, `order_items_order_id_idx`,
`order_item_modifiers_item_idx`, `loyalty_tx_profile_idx`, `loyalty_tx_order_idx`,
`loyalty_tx_one_earn_per_order` (partial unique, `type = 'earn'`),
`orders_branch_created_idx`, `orders_status_created_idx`,
`orders_customer_created_idx`, `orders_lazywait_order_id_idx`,
`products_active_sort_idx`, `categories_active_sort_idx`,
`payment_records_order_idx`, `payment_records_status_idx`,
`payment_records_provider_ref_idx` (partial unique), and the three
`integration_sync_logs_*` indexes.

Dropped: `orders_customer_id_idx`, `orders_branch_id_idx`, `orders_status_idx`
(20260707121200:25-27, prefixes of the composites); `orders_sync_queue_idx`
(20260902120000:90).

#### Data written by these files

- `app_settings` singleton row (20260707120600:30, `on conflict do nothing`).
- Four `integration_settings` placeholder rows (20260707121000:41-46, `on conflict do nothing`).
- `orders` added to publication `supabase_realtime` when it exists (20260707121100:11-21); a no-op locally.

#### Recorded fingerprints

docs/MIGRATIONS.md:1654-1667 record a `skel` fingerprint (MD5, first 12 hex, of
the SQL with `--` comments, all whitespace and semicolons removed, lowercased;
definition at docs/MIGRATIONS.md:1628-1633). Recomputed on that basis for all
fourteen files: every value matches (`01a3c9ac0bcd`, `4dc9d2ad19fc`,
`acd08850cca1`, `64c077d4657d`, `e13b80a53a31`, `73feb7b2d8b9`,
`fa291a8ee930`, `7058bd13c211`, `f2f4ee1bbbfa`, `91c01c701245`,
`19a5efeb35a0`, `20ad6abf51b4`, `ca6c3c095d24`, `1db8e3d07cf3`). The live-side
columns (rows 8-10: no live row for 120700 and 120800, a different edition for 120900) were not checked; that is Phase 7.

#### Worked orders (§5.2 money path)

Fixtures on `audit_dbm_01_2` (bootstrap plus these files only): branch with
delivery fee 15.00 and delivery minimum 30.00; product A 25.00; product B 12.50
with one modifier +3.00; VAT 15 (default); `points_per_riyal` 1,
`discount_per_point` 0.10, `min_points_to_redeem` 100 (defaults); customer
balance 500; coupon `PCT10` (percentage 10, max 20.00, limit 100). Each run in a
transaction rolled back afterwards, as `authenticated` with the customer's id
in `request.jwt.claim.sub`.

- **W1 pickup**: 2 x A + 1 x (B + modifier). Subtotal 2 x 25.00 + 15.50 = 65.50.
  Fee 0. Total 65.50. VAT = round(65.50 - 65.50 / 1.15, 2) = round(65.50 -
  56.9565, 2) = 8.54. Points earned (v2, v3) floor(65.50 x 1) = 65.
- **W2 delivery**: 1 x A + 1 x B. Subtotal 37.50, at least the 30.00 minimum.
  Fee 15.00. Total 52.50. VAT = round(52.50 - 45.6522, 2) = 6.85. Earned 52.
- **W3 delivery, coupon and loyalty** (same cart as W1, code typed `pct10`):
  coupon discount round(65.50 x 10 / 100, 2) = 6.55 (under the 20.00 cap).
  Pre-loyalty 65.50 + 15.00 - 6.55 = 73.95. v1 has no loyalty: total 73.95,
  VAT round(73.95 - 64.3043, 2) = 9.65. v2 and v3, 200 points requested:
  redeemed = least(200, 500, floor(73.95 / 0.10) = 739) = 200, at least the
  minimum of 100; discount 200 x 0.10 = 20.00. Total 73.95 - 20.00 = 53.95.
  VAT round(53.95 - 46.9130, 2) = 7.04. Earned floor(53.95) = 53. Coupon code
  stored upper-cased as `PCT10`; `usage_count` 0 to 1.
- **Comp member**: not applicable to these definitions; `comp_members` is
  created by 20260826090000.

Observed, all three definitions: W1 65.50 / 8.54, W2 52.50 / 6.85, item
`line_total` sums 65.50 and 37.50. W3: v1 73.95 / 9.65; v2 and v3 53.95 / 7.04
with loyalty discount 20.00. Balance after W1-W3 in one transaction: 500 + 65 +
52 - 200 + 53 = 470 (v2 and v3). v3 ledger rows: `earn 65` (after 565),
`earn 52` (617), `redeem -200` (417), `earn 53` (470), which reconcile row to
row. Every observed figure matched the hand arithmetic.

`validate_coupon` (20260707120400): exercised inside W3 (percentage branch,
6.55). Fixed branch by hand: a `fixed` 5.00 coupon on 65.50 gives
least(5.00, 65.50) = 5.00; on a 3.00 subtotal it gives least(5.00, 3.00) = 3.00
(line 101).

<!-- source: notes/schema-state/DBM-02.md -->

### Schema state: DBM-02

Every object the eight DBM-02 migrations create, alter, drop or grant on.
"Effective" was decided by grepping all of `supabase/migrations/*.sql` for
later definitions (`grep -ln "function public.<name>(" supabase/migrations/*.sql`,
and the object name for indexes, constraints and triggers) and, where useful,
by reading the object back from a clone of `sma_chain_template`.

Prefix `M/` is `supabase/migrations/`.

#### Functions

| Name                                                                     | Defined here                                                                                              | Security, search_path                                 | EXECUTE here                                                                                    | Effective definition                                                                                                                                                             |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `place_order(uuid,order_type,jsonb,uuid,text,text,integer,uuid)` (8-arg) | `M/20260707121400_order_idempotency.sql:20`, redefined `M/20260708160000_sec_coupon_usage_race.sql:20`    | definer, `public`                                     | revoke `public, anon`; grant `authenticated`                                                    | Dropped by `M/20260709140000_payment_methods.sql:91`. Not effective.                                                                                                             |
| `place_order(... ,text)` (9-arg)                                         | `M/20260709140000_payment_methods.sql:93`                                                                 | definer, `public`                                     | revoke `public, anon`; grant `authenticated`                                                    | Last defined `M/20260924120000_place_order_variant_availability.sql`; grant to `authenticated` removed by `20260724200000` (clone ACL: `service_role` only). Not effective here. |
| `set_lazywait_initial_sync()`                                            | `M/20260708130000_lazywait_integration.sql:68`, redefined `M/20260709140000_payment_methods.sql:441`      | invoker, `public`                                     | none here (default ACL)                                                                         | `M/20260827120000_lazywait_delivery_sync.sql`; EXECUTE revoked in `20260714130000`. Not effective.                                                                               |
| `claim_lazywait_sync_batch(integer)`                                     | `M/20260708130000_lazywait_integration.sql:102`                                                           | definer, `public`                                     | revoke `public, anon, authenticated`; grant `service_role`                                      | `M/20261012120000_cancelled_orders_guard.sql`. Not effective.                                                                                                                    |
| `record_lazywait_sync(uuid,jsonb,text,text,jsonb,jsonb,text)`            | `M/20260708130000_lazywait_integration.sql:132`                                                           | definer, `public`                                     | service_role only                                                                               | Later 8-arg form in `20260721120000`/`20260721130000` (clone has the 8-arg). Not effective.                                                                                      |
| `requeue_lazywait_order(uuid)`                                           | `M/20260708130000_lazywait_integration.sql:186`, redefined `M/20260708140000_lazywait_stale_reap.sql:126` | definer, `public`, gate `is_admin()` first            | revoke `public, anon`; grant `authenticated`                                                    | `M/20261015120000_cancelled_order_followups.sql`. Not effective.                                                                                                                 |
| `reap_stale_lazywait_syncs(integer,integer)`                             | `M/20260708140000_lazywait_stale_reap.sql:39`                                                             | definer, `public`                                     | service_role only                                                                               | `M/20260721120000_lazywait_confirmation_lifecycle.sql`. Not effective.                                                                                                           |
| `set_lazywait_mapping(text,uuid,text,jsonb)`                             | `M/20260708150000_lazywait_catalog_mapping.sql:86`                                                        | definer, `public`, gate `is_admin()` first            | revoke `public, anon`; grant `authenticated`                                                    | `M/20260824120000_product_variants.sql`. Not effective.                                                                                                                          |
| `clear_lazywait_mapping(text,uuid)`                                      | `M/20260708150000_lazywait_catalog_mapping.sql:142`                                                       | definer, `public`, gate `is_admin()` first            | revoke `public, anon`; grant `authenticated`                                                    | `M/20260824120000_product_variants.sql`. Not effective.                                                                                                                          |
| `lazywait_mapping_status()`                                              | `M/20260708150000_lazywait_catalog_mapping.sql:180`                                                       | definer, `public`, gate `is_staff()` first            | revoke `public, anon`; grant `authenticated`                                                    | **Effective here** (no later definition).                                                                                                                                        |
| `set_updated_at()`                                                       | `M/20260709120000_sec_trigger_search_path.sql:19`                                                         | invoker, `public`                                     | unchanged (clone ACL: PUBLIC, anon, authenticated; a trigger function, so a direct call errors) | **Effective here** (last `create or replace function public.set_updated_at` is this file; other hits are trigger references).                                                    |
| `set_order_number()`                                                     | `M/20260709120000_sec_trigger_search_path.sql:29`                                                         | invoker, `public`                                     | unchanged (same ACL as above)                                                                   | `M/20261006120000_rls_initplan_live_board_order_year.sql` (Riyadh-time year, same `lpad(…, 6, '0')`). Not effective; the lpad defect is (F-DBM-02-001).                          |
| `import_lazywait_catalog()`                                              | `M/20260709130000_import_lazywait_catalog.sql:20`                                                         | definer, `public`, gate `is_admin()` first            | revoke `public, anon`; grant `authenticated`                                                    | `M/20260826080000_import_lazywait_addon_groups.sql`. Not effective; the empty-cache defect is (F-DBM-02-003).                                                                    |
| `set_payment_settings(boolean,boolean,text,boolean)`                     | `M/20260709140000_payment_methods.sql:50`                                                                 | definer, `public`, gate `is_admin()` first            | revoke `public, anon`; grant `authenticated`                                                    | **Effective here**. Note `app_settings_admin_update` lets an admin update the same columns directly; the CHECK on `default_payment_method` is the real validation.               |
| `confirm_order_payment(uuid,text,text,numeric,jsonb)`                    | `M/20260709140000_payment_methods.sql:383`                                                                | definer, `public`, no caller gate (service_role only) | revoke `public, anon, authenticated`; grant `service_role`                                      | `M/20261003120000_moyasar_only_payments.sql`. Not effective; the rolled-back failed record is (F-DBM-02-002).                                                                    |

#### Tables, columns, constraints

| Object                                                                                                                                                                                                                                      | Where                                                                                                       | Effective                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `orders.idempotency_key uuid`                                                                                                                                                                                                               | `M/20260707121400_order_idempotency.sql:12`                                                                 | yes                                                                                                  |
| `orders_idempotency_idx` unique partial `(customer_id, idempotency_key) where idempotency_key is not null`                                                                                                                                  | `M/20260707121400_order_idempotency.sql:14`                                                                 | yes (also named in `20260826110000`, present on clone)                                               |
| `branches.lazywait_branch_id`, `categories.lazywait_category_id`, `products.lazywait_item_id`, `products.lazywait_price_id`, `modifier_groups.lazywait_group_id`, `modifiers.lazywait_addon_id`, `profiles.lazywait_customer_id`            | `M/20260708130000_lazywait_integration.sql:21-29`                                                           | yes                                                                                                  |
| `branches_lazywait_branch_id_idx`, `products_lazywait_item_id_idx` (partial, not unique)                                                                                                                                                    | `M/20260708130000_lazywait_integration.sql:32-33`                                                           | yes (on clone)                                                                                       |
| `orders.lazywait_sync_state` (default `pending`), `lazywait_order_number`, `lazywait_status`, `sync_attempt_count`, `sync_next_attempt_at`, `sync_last_error`, `sync_blocked_reason`, `synced_at`                                           | `M/20260708130000_lazywait_integration.sql:38-45`                                                           | yes                                                                                                  |
| `orders_lazywait_sync_state_check`                                                                                                                                                                                                          | added `M/20260708130000_lazywait_integration.sql:55`, replaced `M/20260709140000_payment_methods.sql:44-47` | replaced again in `20260721120000` (clone adds `confirmation_required`)                              |
| data write: `orders.lazywait_sync_state = 'skipped' where 'pending'`                                                                                                                                                                        | `M/20260708130000_lazywait_integration.sql:62`                                                              | ran once (F-DBM-02-004)                                                                              |
| trigger `set_orders_lazywait_initial_sync` BEFORE INSERT on `orders`                                                                                                                                                                        | `M/20260708130000_lazywait_integration.sql:86-89`                                                           | re-created in `20260721120000`                                                                       |
| `orders_lazywait_queue_idx` `(sync_next_attempt_at) where state in ('pending','failed')`                                                                                                                                                    | `M/20260708130000_lazywait_integration.sql:93`                                                              | present on clone; named in `20260902120000` but not dropped there                                    |
| data write: `integration_settings.public_config.base_url` seed                                                                                                                                                                              | `M/20260708130000_lazywait_integration.sql:221-225`                                                         | ran once                                                                                             |
| `orders_lazywait_syncing_idx` `(updated_at) where state = 'syncing'`                                                                                                                                                                        | `M/20260708140000_lazywait_stale_reap.sql:26`                                                               | yes                                                                                                  |
| `products.lazywait_price_ref jsonb`                                                                                                                                                                                                         | `M/20260708150000_lazywait_catalog_mapping.sql:28`                                                          | yes                                                                                                  |
| table `lazywait_catalog_items` (unique `(entity_type, lazywait_id)`) + `lazywait_catalog_items_entity_idx`                                                                                                                                  | `M/20260708150000_lazywait_catalog_mapping.sql:31-49`                                                       | yes; later columns added by other files (the pull writes `description_en`, `show_online`, `active`)  |
| table `lazywait_catalog_pulls` + `lazywait_catalog_pulls_created_idx`                                                                                                                                                                       | `M/20260708150000_lazywait_catalog_mapping.sql:52-60`                                                       | yes                                                                                                  |
| RLS on both cache tables; `revoke all from anon, authenticated`; `grant select to authenticated`; policies `<table>_staff_read` (select, authenticated, `is_staff()`)                                                                       | `M/20260708150000_lazywait_catalog_mapping.sql:65-78`                                                       | yes (clone: policies and grants exactly as written; no TRUNCATE/TRIGGER/REFERENCES for client roles) |
| `app_settings.online_payment_enabled` (default false), `cash_payment_enabled` (default true), `default_payment_method` (CHECK), `payment_outage_mode_enabled`, `payment_updated_at`, `payment_updated_by` (FK profiles, on delete set null) | `M/20260709140000_payment_methods.sql:25-31`                                                                | yes; all readable by anon through `app_settings_select_public` (F-DBM-02-007)                        |
| data write: `app_settings.default_payment_method = 'cash'`                                                                                                                                                                                  | `M/20260709140000_payment_methods.sql:33`                                                                   | ran once                                                                                             |
| `orders.payment_method` (CHECK, nullable), `payment_provider`, `paid_at`                                                                                                                                                                    | `M/20260709140000_payment_methods.sql:38-41`                                                                | yes                                                                                                  |

#### Money path: worked orders, by hand

The three `place_order` definitions in this package share one pricing body
(`20260708160000` differs from `20260707121400` only at the coupon bump; the
9-arg adds the payment-method block; verified by `diff`). Settings are the
table defaults (`M/20260707120600_app_settings.sql:16-20`): VAT 15,
`points_per_riyal` 1, `discount_per_point` 0.10, `min_points_to_redeem` 100;
`loyalty_enabled` assumed true. Fixture prices from the clone: branch 1
delivery fee 15.00, minimum delivery order 40.00; P1 32.00 (modifier
+2.00), P3 12.00, P4 6.00. VAT is inclusive:
`round(total - total / 1.15, 2)`. The roundings were re-checked in psql on
`numeric(10,2)` values.

**A. Pickup, cash, no coupon, no redemption.** P1 x2 with the +2.00
modifier: unit 34.00, line 68.00. P4 x1: 6.00. Subtotal 74.00, delivery 0,
discount 0, loyalty discount 0, total 74.00. VAT 74.00 - 64.347826 = 9.652174,
rounded 9.65. Points earned `floor(74.00 x 1)` = 74, credited at creation.

**B. Delivery, branch 1.** P3 x3 = 36.00 is refused (below minimum 40.00;
the check uses the pre-discount subtotal, `:159`/`:256`). P3 x4 = 48.00.
Delivery fee 15.00. Total 63.00. VAT 63.00 - 54.782609 = 8.217391, rounded
8.22. Points earned 63, so the delivery fee earns points.

**C. Pickup, 10% coupon, 100 points redeemed, balance 250; comp member N/A.**
P1 x1 (32.00) + P3 x2 (24.00) = 56.00. Coupon
(`M/20260707120400_coupons.sql:93-101`): `round(56.00 x 10 / 100, 2)` = 5.60,
no cap. Pre-loyalty 56.00 - 5.60 = 50.40. Redeemed
`least(100, 250, floor(50.40 / 0.10) = 504)` = 100, which meets the minimum 100. Loyalty discount `least(round(100 x 0.10, 2), 50.40)` = 10.00. Total
56.00 - 5.60 - 10.00 = 40.40. VAT 40.40 - 35.130435 = 5.269565, rounded 5.27.
Points earned `floor(40.40)` = 40. New balance 250 - 100 + 40 = 190; ledger
rows: redeem -100 with `balance_after` 190 - 40 = 150, earn +40 with
`balance_after` 190. Coupon `usage_count` +1 (conditional on the limit in
`20260708160000` and the 9-arg). There is no comp-member logic in these
definitions (comp members arrive in `20260826090000`), so the third leg of
case C cannot be computed for them.

Observations from the arithmetic, none a separate finding: earning uses the
post-discount total including the delivery fee; redemption may cover the
delivery fee; a request below `min_points_to_redeem` silently redeems 0; the
9-arg credits points for an unpaid online order at creation (F-DBM-02-009,
fixed later).

#### Not executed

The superseded bodies were not run: the effective schema adds triggers
(modifier contract on `order_items`) and columns that the July bodies do not
satisfy, so the worked orders above are hand computations only.

<!-- source: notes/schema-state/DBM-03.md -->

### Schema state: DBM-03

Every object the eleven DBM-03 migrations create, alter, drop or grant on.
"Effective" was decided by grepping all of `supabase/migrations/*.sql` for later
definitions (`grep -ln "function public.<name>\s*(" supabase/migrations/*.sql`,
plus `drop function[^;]*public.<name>`), and for tables, policies, indexes and
triggers by reading the object back from a clone of `sma_chain_template`
(`audit_dbm_03_1`, dropped afterwards).

Prefix `M/` is `supabase/migrations/`.

#### Functions

| Name                                                                  | Defined here                                                                                                                             | Security, search_path                                  | EXECUTE here                                               | Effective definition                                                                                                                                                             |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `point_in_active_delivery_zone(uuid,float8,float8)`                   | `M/20260710120000_delivery_zones.sql:77`                                                                                                 | definer, stable, `public, extensions`                  | revoke `public, anon`; grant `authenticated`               | **Effective here** (only definition). Clone: anon NO, authenticated YES.                                                                                                         |
| `set_branch_delivery_zone(uuid,jsonb,text,boolean)`                   | `M/20260710120000_delivery_zones.sql:103`                                                                                                | definer, `public, extensions`, gate `is_admin()` first | revoke `public, anon`; grant `authenticated`               | **Effective here**. Executed on clone (accepts Polygon, rejects Feature and a collinear ring, repairs a bowtie).                                                                 |
| `clear_branch_delivery_zone(uuid)`                                    | `M/20260710120000_delivery_zones.sql:164`                                                                                                | definer, `public`, gate `is_admin()` first             | revoke `public, anon`; grant `authenticated`               | **Effective here**. No SQL test references it (grep of `supabase/tests`).                                                                                                        |
| `place_order(uuid,order_type,jsonb,uuid,text,text,integer,uuid,text)` | `M/20260710120100_place_order_delivery_zone.sql:27`                                                                                      | definer, `public`                                      | revoke `public, anon`; grant `authenticated`               | Last defined `M/20260924120000_place_order_variant_availability.sql`; clone ACL `service_role` only. Not effective.                                                              |
| `upsert_integration_settings(text,text,boolean,jsonb,jsonb)`          | `M/20260710140000_whatsapp_otp.sql:81`, `M/20260710160000_fix_whatsapp_login_review.sql:20`, `M/20260710170000_email_integration.sql:16` | definer, `public`, gate `is_admin()` first             | revoke `public, anon`; grant `authenticated`               | **Effective: `20260710170000`** (merge `secret_config`, six provider types).                                                                                                     |
| `otp_begin_send(13 args)`                                             | `M/20260710140000_whatsapp_otp.sql:156`                                                                                                  | definer, `public`                                      | revoke `public, anon, authenticated`; grant `service_role` | `M/20260831130000_otp_login_rate_limit.sql` (advisory lock, shared reservations). Not effective (F-DBM-03-002).                                                                  |
| `otp_get_active_challenge(text,text,text)`                            | `M/20260710140000_whatsapp_otp.sql:202`                                                                                                  | definer, `public`                                      | service_role only                                          | **Effective here** (F-DBM-03-001).                                                                                                                                               |
| `otp_consume(uuid)`                                                   | `M/20260710140000_whatsapp_otp.sql:220`                                                                                                  | definer, `public`                                      | service_role only                                          | **Effective here** (F-DBM-03-001).                                                                                                                                               |
| `otp_increment_attempt(uuid)`                                         | `M/20260710140000_whatsapp_otp.sql:231`                                                                                                  | definer, `public`                                      | service_role only                                          | **Effective here** (F-DBM-03-001).                                                                                                                                               |
| `mark_phone_verified(uuid,text)`                                      | `M/20260710140000_whatsapp_otp.sql:247`                                                                                                  | definer, `public`                                      | service_role only                                          | `M/20260827100000_comp_members_by_phone.sql` (adds `claim_comp_membership`). Not effective.                                                                                      |
| `record_whatsapp_message(8 args)`                                     | `M/20260710140000_whatsapp_otp.sql:261`                                                                                                  | definer, `public`                                      | service_role only                                          | **Effective here** (F-DBM-03-007).                                                                                                                                               |
| `handle_new_user()`                                                   | `M/20260710150000_whatsapp_login.sql:22`                                                                                                 | definer, `public`                                      | none here                                                  | `M/20261005120000_server_input_bounds.sql`. Not effective. Clone ACL still includes anon and authenticated; a trigger function cannot be called directly, so no exposure (xref). |
| `handle_auth_user_phone_confirmed()`                                  | `M/20260710150000_whatsapp_login.sql:46`                                                                                                 | definer, `public`                                      | none here                                                  | `M/20260827100000_comp_members_by_phone.sql`; EXECUTE hardened by `20260714130000`. Not effective.                                                                               |
| `whatsapp_login_enabled()`                                            | `M/20260710150100_whatsapp_login_status_rpc.sql:10`, `M/20260710160000_fix_whatsapp_login_review.sql:89`                                 | definer, stable, `public`                              | revoke `public`; grant `anon, authenticated`               | **Effective: `20260710160000`**. Clone ACL anon and authenticated YES (intended pre-login flag).                                                                                 |
| `claim_lazywait_sync_one(uuid)`                                       | `M/20260710180000_lazywait_sync_one.sql:12`                                                                                              | definer, `public`                                      | service_role only                                          | `M/20261012120000_cancelled_orders_guard.sql`. Not effective.                                                                                                                    |
| `stamp_payment_record_ts()`                                           | `M/20260712120000_tap_payments.sql:50`                                                                                                   | invoker, `public`                                      | none here                                                  | `M/20260714130000_trigger_function_execute_hardening.sql`. Not effective.                                                                                                        |
| `tap_begin_payment_attempt(uuid,text,integer)`                        | `M/20260712120000_tap_payments.sql:71`                                                                                                   | definer, `public`                                      | service_role only                                          | Redefined `20260724180000`, dropped `M/20261004120000_drop_tap_payment_rpcs.sql:92`. Not effective (F-DBM-03-008).                                                               |

#### Tables, columns and constraints

| Object                                                                                                                                  | Where                                                         | Effective state (clone)                                                                                                                                                                                                                         |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| extension `postgis` in `extensions`                                                                                                     | `delivery_zones.sql:16`                                       | present                                                                                                                                                                                                                                         |
| `branches.delivery_enabled`, `pickup_enabled`, `delivery_temporarily_closed`, `estimated_delivery_minutes` (+ CHECK)                    | `delivery_zones.sql:22-27`                                    | present; read by every later `place_order` / `compute_order_snapshot`                                                                                                                                                                           |
| `branch_delivery_zones` (FK `branch_id` cascade, `updated_by` → profiles set null; per-zone fee/min/ETA columns unread)                 | `delivery_zones.sql:30-47`                                    | present; RLS on; anon and authenticated SELECT (table-level, includes `updated_by`, F-DBM-03-003); zone `delivery_fee`/`min_order`/`estimated_delivery_minutes` read by no migration (grep for `z.delivery_fee`, `z.min_order` returns nothing) |
| `profiles.phone_verified`, `phone_verified_at`                                                                                          | `whatsapp_otp.sql:12-13`                                      | present; not in the authenticated UPDATE column list (clone: only `full_name`, `email`)                                                                                                                                                         |
| `otp_challenges`                                                                                                                        | `whatsapp_otp.sql:19-37`                                      | present; RLS on, zero policies, no anon/authenticated grants; purpose CHECK widened by `20260715120000:32-33`; aged rows swept by `20260911120000`                                                                                              |
| `whatsapp_message_logs`                                                                                                                 | `whatsapp_otp.sql:52-63`                                      | present; RLS on; authenticated SELECT via `is_staff()`; no age-based sweep (F-DBM-03-007)                                                                                                                                                       |
| `integration_settings_provider_type_check`                                                                                              | `whatsapp_otp.sql:75-77`, then `email_integration.sql:10-12`  | **effective: `email_integration.sql`** (`payment, sms, push, lazywait, whatsapp, email`)                                                                                                                                                        |
| seed row `integration_settings('whatsapp')`                                                                                             | `whatsapp_otp.sql:135-147`, merged `whatsapp_login.sql:72-78` | clone: present, disabled                                                                                                                                                                                                                        |
| seed row `integration_settings('email')`                                                                                                | `email_integration.sql:74-80`                                 | clone: present, disabled                                                                                                                                                                                                                        |
| `payment_records` Tap columns (`mode` + CHECK, `reference_*`, `checkout_url`, timestamps, `failure_*`, `card_scheme`, `card_last_four`) | `tap_payments.sql:19-33`                                      | present                                                                                                                                                                                                                                         |
| `homepage_banners`                                                                                                                      | `homepage_banners.sql:17-32`                                  | present; RLS on; anon SELECT; authenticated SELECT/INSERT/UPDATE/DELETE; `updated_by` never written (F-DBM-03-004)                                                                                                                              |
| storage bucket `banner-images` (public, 5 MB, jpeg/png/webp)                                                                            | `homepage_banners.sql:89-95`                                  | not modelled in the harness; later referenced by `20261005120000:99`                                                                                                                                                                            |
| `legal_documents` + nine seed rows                                                                                                      | `legal_documents.sql:18-32`, `:74-268`                        | present; clone holds the nine rows at version `1.0` (F-DBM-03-004, F-DBM-03-006)                                                                                                                                                                |

#### Indexes

All present on the clone as written: `bdz_branch_active_idx`, `bdz_polygon_gist`,
`bdz_one_active_per_branch` (partial unique `where is_active`),
`otp_challenges_lookup_idx`, `otp_challenges_expires_idx`,
`whatsapp_message_logs_phone_idx`, `whatsapp_message_logs_created_idx`,
`payment_records_one_active_idx` (partial unique `where status = 'initiated'`),
`payment_records_ref_txn_idx`, `homepage_banners_active_idx`. Later
`20260810130000` adds `*_updated_by_idx` on the three `updated_by` columns.

#### Policies

| Policy                                                                                               | Where                          | Effective                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `bdz_select_public` (`is_active or is_staff()`, anon + authenticated)                                | `delivery_zones.sql:66-67`     | Dropped by `20260810143000:64`, replaced by `bdz_select_active_public` (`is_active`) and `bdz_select_inactive_staff` (`not is_active and is_staff()`, authenticated). Not effective. |
| `whatsapp_message_logs_staff_read`                                                                   | `whatsapp_otp.sql:71-72`       | **Effective here**                                                                                                                                                                   |
| `homepage_banners_select_public`, `_select_staff`, `_admin_insert`, `_admin_update`, `_admin_delete` | `homepage_banners.sql:54-83`   | **Effective here** (clone listing matches)                                                                                                                                           |
| `banner_images_admin_insert`, `_admin_update`, `_admin_delete` on `storage.objects`                  | `homepage_banners.sql:105-118` | Not readable in the harness; `20261005120000:374-381` adds `banner_images_admin_delete_select` beside them (F-DBM-03-005). Effective as written, presumably.                         |
| `legal_documents_select_public`, `_select_staff`, `_admin_insert`, `_admin_update`, `_admin_delete`  | `legal_documents.sql:49-68`    | **Effective here**                                                                                                                                                                   |

#### Triggers

All present on the clone: `set_branch_delivery_zones_updated_at`,
`set_otp_challenges_updated_at`, `set_homepage_banners_updated_at`,
`set_legal_documents_updated_at` (all `set_updated_at()`),
`stamp_payment_record_ts` on `payment_records`, and `on_auth_user_phone_confirmed`
on `auth.users` (`after update of phone_confirmed_at`, `when old is null and new
is not null`).

#### Money path: worked orders for `place_order` as defined in `20260710120100`

Method: the body at `20260710120100_place_order_delivery_zone.sql:27-331` was
installed on the clone as `public.place_order_dbm03` and called as a customer
(`test.auth_uid`). Settings on the clone: VAT 15, `discount_per_point` 0.10,
`points_per_riyal` 1, loyalty on, `min_points_to_redeem` 100, cash only.
Branch 1: `delivery_fee` 15.00, `min_delivery_order` 40.00, one active zone
drawn through `set_branch_delivery_zone` (lng 46.6-46.8, lat 24.6-24.8).
Products: P3 12.00, P4 6.00. VAT is extracted from a VAT-inclusive total:
`vat = round(total - total / 1.15, 2)`.

1. **Pickup**, 2 x P3 + 1 x P4. Subtotal 24.00 + 6.00 = 30.00; fee 0; no
   discount; total 30.00; VAT 30.00 - 26.0870 = 3.9130 → 3.91; points earned
   floor(30.00 x 1) = 30. **Returned:** subtotal 30.00, VAT 3.91, total 30.00,
   earned 30, method `cash`. Match.
2. **Delivery**, 4 x P3, address inside the zone. Subtotal 48.00 ≥ minimum
   40.00; fee 15.00; total 63.00; VAT 63.00 - 54.7826 = 8.2174 → 8.22; earned
   63 (15 of them on the fee, F-DBM-03-009). **Returned:** 48.00 / 15.00 /
   VAT 8.22 / 63.00 / 63. Match. A point on the zone's south edge (lat 24.6)
   was accepted (ST_Covers, boundary inclusive); a point at lat 21.5 raised
   `outside this branch delivery area`; 3 x P3 (36.00) raised `below the
branch delivery minimum of 40.00`; branch 2 (no zone) raised `Delivery area
is not configured`.
3. **Pickup with coupon and loyalty**, 4 x P3 + 2 x P4, coupon `AUDIT10`
   (percentage 10, limit 5), 200 points requested, balance 150. Subtotal 48.00
   - 12.00 = 60.00; coupon 10% = 6.00; pre-loyalty 54.00; redeemable
     min(200, 150, floor(54.00 / 0.10) = 540) = 150 ≥ 100; loyalty discount
     min(round(150 x 0.10, 2) = 15.00, 54.00) = 15.00; total 60 - 6 - 15 = 39.00;
     VAT 39.00 - 33.9130 = 5.0870 → 5.09; earned floor(39.00) = 39; new balance
     150 - 150 + 39 = 39; redeem row `balance_after` 39 - 39 = 0, earn row
     `balance_after` 39. **Returned:** 60.00 / 6.00 / 15.00 / VAT 5.09 / 39.00,
     `coupon_code AUDIT10`, earned 39, redeemed 150; profile balance 39; ledger
     rows `redeem -150 → 0`, `earn 39 → 39`; coupon `usage_count` 1. Match.

**Comp member:** not applicable to this definition. Comp members were
introduced by `20260826090000`/`20260826100000`; this body has no comp branch,
so a comped customer paid the full total under it.

<!-- source: notes/schema-state/DBM-04.md -->

### Schema state: DBM-04

Every object the nine DBM-04 files create, alter, drop or grant on, with the
migration that holds the effective definition. "Effective" was decided by
grepping all of `supabase/migrations/` for later definitions
(`grep -ln "function public.<name>\s*(" supabase/migrations/*.sql`, plus
`drop function if exists public.<name>`) and by reading the object on a clone
of `sma_chain_template` (`audit_dbm_04_1`, since dropped). The chain template
contains every repository file, including ones not applied in Production
(`20260929120000_db_advisor_hardening`, Moyasar files): effective here means
"last definition in the repository", not "live".

#### Tables, columns, constraints, indexes

| Kind         | Name                                                                                                | Defined at             | Effective                                                                                |
| ------------ | --------------------------------------------------------------------------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------- |
| table        | `public.checkout_sessions`                                                                          | 20260712160000:28      | yes (columns unchanged here; later files add indexes)                                    |
| FK           | `checkout_sessions.customer_id -> profiles` on delete cascade                                       | 20260712160000:30      | yes                                                                                      |
| FK           | `checkout_sessions.address_id -> addresses`                                                         | 20260712160000:36      | no: effective is on delete set null (later file; `checkout_session_address_fk_test.sql`) |
| FK           | `checkout_sessions.order_id -> orders` on delete set null                                           | 20260712160000:50      | yes                                                                                      |
| index        | `checkout_sessions_customer_idx`                                                                    | 20260712160000:56      | yes                                                                                      |
| index        | `checkout_sessions_status_idx`                                                                      | 20260712160000:57      | yes                                                                                      |
| unique index | `checkout_sessions_idem_idx` (customer_id, idempotency_key) where pending_payment                   | 20260712160000:59      | yes                                                                                      |
| trigger      | `set_checkout_sessions_updated_at`                                                                  | 20260712160000:63-66   | yes                                                                                      |
| RLS          | enabled on `checkout_sessions`                                                                      | 20260712160000:68      | yes                                                                                      |
| grant        | revoke all from anon, authenticated; grant select to authenticated                                  | 20260712160000:69-70   | yes (clone: authenticated SELECT only)                                                   |
| policy       | `checkout_sessions_select_own` (authenticated, select, own or is_staff)                             | 20260712160000:73-76   | yes, rewritten for initplan (`(select auth.uid())`) by a later file                      |
| column       | `payment_records.order_id` drop not null                                                            | 20260712160000:83      | yes                                                                                      |
| column + FK  | `payment_records.checkout_session_id -> checkout_sessions` on delete cascade                        | 20260712160000:84-85   | yes (see F-DBM-04-001)                                                                   |
| check        | `payment_records_owner_ck`                                                                          | 20260712160000:86-88   | yes                                                                                      |
| index        | `payment_records_session_idx`                                                                       | 20260712160000:89      | yes                                                                                      |
| unique index | `payment_records_one_active_session_idx`                                                            | 20260712160000:93      | yes                                                                                      |
| index        | `orders_lazywait_ref_idx`                                                                           | 20260712170000:395     | yes (present on clone)                                                                   |
| columns      | `app_settings.support_*` (10)                                                                       | 20260714070000:12-22   | yes (10 present; table-level SELECT for anon and authenticated)                          |
| table        | `public.push_devices`                                                                               | 20260714090000:17      | yes                                                                                      |
| index        | `push_devices_customer_idx`, `push_devices_active_promos_idx`                                       | 20260714090000:30-31   | yes                                                                                      |
| trigger      | `set_push_devices_updated_at`                                                                       | 20260714090000:33-36   | yes                                                                                      |
| policy       | `push_devices_select_own` (no role, select)                                                         | 20260714090000:49-51   | no: scoped to authenticated by 20260929120000 (unapplied in Production per CLAUDE.md §8) |
| policy       | drop `push_devices_insert_own`, `push_devices_update_own`                                           | 20260714090000:55-56   | yes (absent on clone)                                                                    |
| policy       | `push_devices_admin_select`                                                                         | 20260714090000:59-61   | no: dropped later (absent on clone)                                                      |
| table        | `public.notification_log`                                                                           | 20260714090000:65      | yes (kind CHECK widened later; `notification_log_pos_sync_uq` added later)               |
| trigger      | `set_notification_log_updated_at`                                                                   | 20260714090000:90-93   | yes                                                                                      |
| unique index | `notification_log_order_status_uq`                                                                  | 20260714090000:98      | yes                                                                                      |
| policy       | `notification_log_admin_select` (no role)                                                           | 20260714090000:106-108 | rewritten later; clone shows role authenticated                                          |
| data         | `integration_settings` push row sandbox -> expo                                                     | 20260714090000:209-252 | data write, one-time                                                                     |
| check        | `otp_challenges_purpose_check` (adds account_deletion)                                              | 20260715120000:32-34   | yes (only definition; clone matches)                                                     |
| table        | `public.account_deletion_requests`                                                                  | 20260715120000:40      | yes                                                                                      |
| unique index | `account_deletion_requests_one_active`                                                              | 20260715120000:78      | yes                                                                                      |
| index        | `account_deletion_requests_due_idx`                                                                 | 20260715120000:86      | yes                                                                                      |
| trigger      | `set_account_deletion_requests_updated_at`                                                          | 20260715120000:89-92   | yes                                                                                      |
| grant        | revoke all from anon, authenticated; select to authenticated                                        | 20260715120000:96-97   | yes                                                                                      |
| policy       | `account_deletion_requests_select_own`, `..._staff_read`                                            | 20260715120000:103-112 | yes (select_own rewritten for initplan)                                                  |
| trigger      | `enforce_deletion_lock_orders`, `_checkout_sessions`, `_addresses`, `_push_devices` (before insert) | 20260715130000:68-86   | yes (all enabled `O`)                                                                    |
| extension    | `pg_net` (schema extensions), `pg_cron`                                                             | 20260716170000:10-11   | yes                                                                                      |

Table grants on the clone (information_schema.role_table_grants):
`push_devices` and `notification_log`: anon SELECT; authenticated SELECT,
INSERT, UPDATE, DELETE (no write policies, so RLS refuses writes). TRUNCATE,
TRIGGER and REFERENCES are absent on the clone because 20260929120000 revoked
them; that file is unapplied in Production, so the live grants are unknown
here and belong to that package and to §7.2.

#### Functions

| Function                                                               | Defined here                           | Effective definition                                               | SECURITY DEFINER / search_path         | EXECUTE (clone)                                                |
| ---------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------ | -------------------------------------- | -------------------------------------------------------------- |
| `compute_order_snapshot(uuid,uuid,order_type,jsonb,uuid,text,integer)` | 20260712160000:103                     | 20260924120000_place_order_variant_availability                    | definer, public                        | service_role only                                              |
| `insert_order_from_snapshot(uuid,jsonb,text,text,uuid)`                | 20260712160000:298                     | dropped 20260712170000:25                                          | definer, public                        | n/a                                                            |
| `insert_order_from_snapshot(uuid,jsonb,text,text,uuid,text)`           | 20260712170000:27                      | 20260921120000_loyalty_earn_snapshot_path                          | definer, public                        | service_role only                                              |
| `begin_checkout_session(8 args)`                                       | 20260712160000:406, 20260712170000:130 | 20260826110000_checkout_zero_total_idempotency                     | definer, public                        | authenticated, service_role (anon revoked with `public, anon`) |
| `tap_begin_session_attempt(uuid,text,integer)`                         | 20260712160000:489, 20260712170000:213 | dropped by 20261004120000_drop_tap_payment_rpcs                    | n/a                                    | absent                                                         |
| `finalize_checkout_session(8 args)`                                    | 20260712160000:576, 20260712170000:313 | **20260712170000** (this package; body diffed on clone, identical) | definer, public                        | service_role only                                              |
| `register_push_device(text,text,text,boolean,boolean)`                 | 20260714090000:123                     | **20260714090000**                                                 | definer, public                        | authenticated, service_role                                    |
| `deactivate_push_device(text)`                                         | 20260714090000:172                     | 20260919120000 (owner-scoped)                                      | definer, public                        | authenticated, service_role                                    |
| `create_account_deletion_request(uuid,text)`                           | 20260715120000:124                     | **20260715120000**                                                 | definer, public                        | service_role only                                              |
| `claim_due_account_deletions(integer,integer)`                         | 20260715120000:181                     | **20260715120000**                                                 | definer, public                        | service_role only                                              |
| `anonymize_account_data(uuid)`                                         | 20260715120000:228                     | 20260919120000                                                     | definer, public                        | service_role only                                              |
| `has_active_account_deletion(uuid)`                                    | 20260715130000:29                      | **20260715130000**                                                 | definer, public, `language sql stable` | service_role only                                              |
| `enforce_account_deletion_lock()`                                      | 20260715130000:46                      | **20260715130000**                                                 | definer, public                        | service_role only (trigger)                                    |
| `verify_account_deletion_process_secret(text)`                         | 20260716160000:9                       | **20260716160000**                                                 | definer, `public, vault, extensions`   | service_role only                                              |
| `handle_auth_user_phone_confirmed()`                                   | revoke only, 20260714130000:38         | 20260827100000 (ACL kept)                                          | definer, public                        | service_role only                                              |
| `set_lazywait_initial_sync()`                                          | revoke only, 20260714130000:41         | 20260827120000 (ACL kept)                                          | invoker, public                        | service_role only                                              |
| `stamp_payment_record_ts()`                                            | revoke only, 20260714130000:44         | 20260712120000 (ACL kept)                                          | invoker, public                        | service_role only                                              |

#### Worked orders

Settings for all three: `loyalty_enabled` true, `points_per_riyal` 1,
`discount_per_point` 0.10, `min_points_to_redeem` 100, `vat_percentage` 15.
Product 25.00 SAR. Branch delivery fee 10.00, minimum 0, one active zone
covering the address. Customer balance 200 points. Coupon `TEN`, percentage 10,
no minimum, no cap. Functions: this package's `compute_order_snapshot`
(20260712160000:103-288, run as `cos_dbm04`) and the hardening
`insert_order_from_snapshot` (20260712170000:27-124, run as `iofs_dbm04`).

1. **Pickup, 2 x 25.00, no coupon, no points.** Subtotal 2 x 25.00 = 50.00.
   Delivery 0. Coupon 0. Pre-loyalty 50.00. Total 50.00. VAT inclusive:
   50.00 - 50.00 / 1.15 = 50.00 - 43.478 = 6.52. Earned floor(50.00 x 1) = 50.
   Function: subtotal 50.00, fee 0.00, discount 0.00, loyalty 0.00, VAT 6.52,
   total 50.00, earned 50, redeemed 0. **Match.**
2. **Delivery, 1 x 25.00.** Subtotal 25.00, fee 10.00, total 35.00. VAT
   35.00 - 35.00 / 1.15 = 35.00 - 30.435 = 4.57 (rounded half up from 4.565).
   Earned 35 (this version earns on delivery; pickup-only came in
   20260907120000). Function: 25.00, 10.00, 0.00, 0.00, 4.57, 35.00, 35, 0.
   **Match.**
3. **Pickup, 2 x 25.00, coupon `ten`, 150 points requested.** Subtotal 50.00.
   Coupon 10% = 5.00. Pre-loyalty 50.00 - 5.00 = 45.00. Redeemed
   least(150, 200, floor(45.00 / 0.10) = 450) = 150; 150 >= 100 minimum.
   Loyalty discount least(150 x 0.10 = 15.00, 45.00) = 15.00. Total
   50.00 - 5.00 - 15.00 = 30.00. VAT 30.00 - 26.087 = 3.91. Earned 30. Code
   stored upper-cased `TEN`. Function: 50.00, 0.00, 5.00, 15.00, 3.91, 30.00,
   30, 150, `TEN`. **Match.** Inserting it: balance 200 - 150 + 30 = 80;
   redeem row -150 with balance_after 80 - 30 = 50; earn row +30 with
   balance_after 80; coupon usage 0 -> 1. Function: balance 80, ledger
   `redeem -150 / 50`, `earn 30 / 80`, usage 1, order `paid` with `paid_at`.
   **Match.** Comp member leg: not applicable, comp members do not exist in
   these versions (added 20260826090000).

Shortfall case (effective chain, F-DBM-04-002): balance 150, session redeems
150 (discount 15.00, total 35.00); a cash order then spends the 150; finalize
clamps the card order's deduction to least(150, 0) = 0 while its discount stays
15.00. Expected by the comment's own intent: deduction 150 or no discount.
Observed: deduction 0, discount 15.00.

<!-- source: notes/schema-state/DBM-05.md -->

### Schema state: DBM-05

Every object the four DBM-05 files create, alter, drop or grant on, with the
migration that holds the effective definition. "Effective" was decided by
`grep -n "function public.<name>\s*(" supabase/migrations/*.sql` (filtered to
`create`/`drop` lines) for every function, a grep for each constraint, index
and job name, and by reading the object on a clone of `sma_chain_template`
(`audit_dbm_05_1`, since dropped). The template holds every repository file,
so "effective" means last definition in the repository, not live.

Abbreviations: `0716` = 20260716180000_account_deletion_scheduler_job, `0720`
= 20260720120000_lazywait_sync_scheduler, `0721a` =
20260721120000_lazywait_confirmation_lifecycle, `0721b` =
20260721130000_lazywait_synced_ref_guard.

#### Functions

| Name                                                               | Defined at                              | Security                                                | EXECUTE (clone: anon / authenticated)               | Effective                                                                                        |
| ------------------------------------------------------------------ | --------------------------------------- | ------------------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `invoke_account_deletion_processor()`                              | 0716:14                                 | definer, `search_path = public, vault, extensions, net` | f / f (revoke 0716:56, grant service_role 0716:59)  | yes, only definition                                                                             |
| `invoke_lazywait_sync_processor()`                                 | 0720:131                                | definer, same path                                      | f / f (0720:274-277)                                | yes, only definition                                                                             |
| `set_pos_sync_deadline()` trigger fn                               | 0721a:106                               | invoker, `search_path = public`                         | t / t (no revoke; F-DBM-05-008)                     | yes                                                                                              |
| `lazywait_pos_ref_is_usable(text)`                                 | 0721a:153                               | invoker, sql, immutable                                 | f / t (0721a:171-172)                               | yes                                                                                              |
| `claim_lazywait_sync_batch(integer)`                               | 0721a:180                               | definer                                                 | f / f                                               | no: 20260813143000:10, then 20261012120000:250                                                   |
| `claim_lazywait_sync_one(uuid)`                                    | 0721a:208                               | definer                                                 | f / f                                               | no: 20260813143000:37, then 20261012120000:280                                                   |
| `begin_lazywait_create_attempt(uuid,text)`                         | 0721a:254                               | definer                                                 | f / f                                               | no: 20261015120000:172                                                                           |
| `record_lazywait_sync(uuid,jsonb,text,text,jsonb,jsonb,text,text)` | 0721a:338 (old 7-arg dropped 0721a:337) | definer                                                 | f / f                                               | no: 0721b:22                                                                                     |
| same                                                               | 0721b:22                                | definer                                                 | f / f (0721b:157-163)                               | yes                                                                                              |
| `pos_next_attempt_at(timestamptz,integer)`                         | 0721a:427                               | invoker, sql, immutable (calls `now()`)                 | f / f                                               | yes (F-DBM-05-002)                                                                               |
| `reap_stale_lazywait_syncs(integer,integer)`                       | 0721a:467                               | definer                                                 | f / f                                               | yes (earlier: 20260708140000:39)                                                                 |
| `lazywait_requeue_eligibility(...6 args)`                          | 0721a:695                               | invoker, sql, stable                                    | anon revoked, authenticated granted (0721a:723-724) | no: replaced by a 7-arg version in 20260827120000:107; the 6-arg overload is absent on the clone |
| `requeue_lazywait_order(uuid)`                                     | 0721a:731 (drop 0721a:730)              | definer, `is_admin()` gate first                        | f / t                                               | no: 20260827120000:142, then 20261015120000:253                                                  |
| `pos_sync_status_matches(text,text,text,timestamptz,timestamptz)`  | 0721a:839                               | invoker, sql, stable                                    | f / f                                               | yes (F-DBM-05-001)                                                                               |
| `pos_sync_event_matches_order(uuid,text)`                          | dropped 0721a:875                       | n/a                                                     | absent on clone                                     | yes (dropped)                                                                                    |
| `claim_pos_sync_notification(uuid,text,text)`                      | 0721a:895                               | definer                                                 | f / f                                               | yes                                                                                              |
| `validate_pos_sync_notification_before_send(uuid,text,text)`       | 0721a:969                               | definer                                                 | f / f                                               | yes                                                                                              |
| `finalize_pos_sync_notification(...8 args)`                        | 0721a:1024                              | definer                                                 | f / f                                               | yes                                                                                              |
| `release_pos_sync_notification(uuid,text,text)`                    | 0721a:1053                              | definer                                                 | f / f                                               | yes                                                                                              |
| `list_pos_confirmation_required(integer)`                          | 0721a:1082 (drop 0721a:1081)            | definer, stable, `is_admin()` gate first                | f / t                                               | yes                                                                                              |

No function in this package uses dynamic SQL (`execute`), and none takes an
argument that names a user. No function is on the money path.

#### Tables, columns, constraints, indexes, views, triggers

| Kind         | Name                                                                                                                                                                | Defined at    | Effective                                                                                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| extension    | `pg_net` (schema extensions), `pg_cron`                                                                                                                             | 0720:84-85    | yes                                                                                                                                                                         |
| table        | `public.lazywait_sync_requests`                                                                                                                                     | 0720:97       | yes; RLS on, 0 policies; anon/authenticated hold none of select/insert/update/delete/truncate/references/trigger (clone)                                                    |
| check        | `lazywait_sync_requests.outcome` 12 values                                                                                                                          | 0720:104-108  | yes                                                                                                                                                                         |
| unique index | `lazywait_sync_requests_request_id_key` (partial)                                                                                                                   | 0720:115      | yes                                                                                                                                                                         |
| index        | `lazywait_sync_requests_started_at_idx`                                                                                                                             | 0720:118      | yes                                                                                                                                                                         |
| index        | `lazywait_sync_requests_open_idx` (partial)                                                                                                                         | 0720:120      | yes                                                                                                                                                                         |
| grant        | revoke all from public, anon, authenticated; select to service_role                                                                                                 | 0720:124-125  | yes (service_role also holds the project default ACL, so the explicit select grant adds nothing)                                                                            |
| view         | `public.lazywait_sync_cron_health` (owner rights, no `security_invoker`)                                                                                            | 0720:283      | yes; client roles revoked (0720:303) and verified on the clone                                                                                                              |
| check        | `orders_lazywait_sync_state_check` (9 states)                                                                                                                       | 0721a:60-64   | yes (clone constraint text identical)                                                                                                                                       |
| columns      | `orders.pos_sync_started_at`, `pos_sync_deadline_at`, `first_pos_sync_failure_at`, `pos_create_attempted_at`, `pos_confirmation_reason`, `pos_create_attempt_token` | 0721a:89-94   | yes; inherit the `orders` table-level grants (column grants to `authenticated` are decided in other packages)                                                               |
| trigger      | `set_pos_sync_deadline` BEFORE INSERT OR UPDATE OF lazywait_sync_state                                                                                              | 0721a:119-122 | yes; on the clone fires after `aa_normalize_known_pos_failure_for_manual_resend`, `enforce_customer_manual_resend_limit`, `set_orders_lazywait_initial_sync` (alphabetical) |
| data write   | backfill of deadline for `pending`/`failed`/`syncing` rows                                                                                                          | 0721a:128-132 | ran once at apply                                                                                                                                                           |
| check        | `notification_log_kind_check` adds `pos_sync`                                                                                                                       | 0721a:794-796 | yes                                                                                                                                                                         |
| check        | `notification_log_send_status_check` adds `pending`, `superseded`                                                                                                   | 0721a:807-809 | yes (`send_status` is NOT NULL on the clone)                                                                                                                                |
| column       | `notification_log.claim_token`                                                                                                                                      | 0721a:815     | yes                                                                                                                                                                         |
| unique index | `notification_log_pos_sync_uq` (order_id, status) where kind='pos_sync'                                                                                             | 0721a:817     | yes                                                                                                                                                                         |
| index        | `orders_lazywait_deadline_queue_idx`                                                                                                                                | 0721a:1126    | no: dropped by 20260902120000_orders_index_cleanup (absent on clone)                                                                                                        |
| index        | `orders_lazywait_confirmation_required_idx`                                                                                                                         | 0721a:1131    | yes                                                                                                                                                                         |

#### Cron jobs and outbound requests

| Job                          | Schedule    | Command                                              | Defined at   | Effective              |
| ---------------------------- | ----------- | ---------------------------------------------------- | ------------ | ---------------------- |
| `account-deletion-processor` | `* * * * *` | `select public.invoke_account_deletion_processor();` | 0716:62-66   | yes (clone `cron.job`) |
| `lazywait-sync`              | `* * * * *` | `select public.invoke_lazywait_sync_processor();`    | 0720:310-314 | yes (clone `cron.job`) |

- 0716:39-50 `net.http_post` to `<account_deletion_project_url>/functions/v1/account-delete-scheduler`, header `x-process-secret` from Vault `account_deletion_process_secret`, body `{source, scheduled_at}`, 10 s. Every minute, unconditionally.
- 0720:248-253 `net.http_post` to `<lazywait_sync_project_url>/functions/v1/lazywait-sync`, header `x-sync-secret` from `integration_settings.secret_config->>'sync_trigger_secret'` (provider `lazywait`), body `{"limit":5}`, 140 s. Only after preflight passes.
- Neither stores the secret in `cron.job`. pg_net keeps request headers in `net.http_request_queue` until the background worker sends them; `net._http_response` holds status, body and error only. The driver copies `error_msg` (first 200 characters) into `lazywait_sync_requests.safe_error_message` (0720:172). Live contents not checked.

#### Recorded fingerprints recomputed

- docs/MIGRATIONS.md:1695, row 39: skel `26b85de4256e` for 0720. Recomputed by the §4 transform (strip `--` comments, all whitespace and semicolons, lowercase, md5 first 12): `26b85de4256e`. Control: row 30 `cf7f3fc5e851` for 20260710180000 reproduced the same way.
- docs/MIGRATIONS.md:9576 and 20261015120000 header: `begin_lazywait_create_attempt` md5(prosrc) `b8b8e3b9583c` (2 387 chars) "as the chain replays it" from 0721a, and `c67adf40dece` (1 235 chars) for the body with whole-line comments removed. Both reproduced from 0721a's text between `as $$` and `$$;`.
- Rows 40 and 41 record no fingerprint (`—`).
- File sha256 prefixes today (8 characters, because one 12-character prefix is all digits): 0716 `ec33e7e0`, 0720 `822bc8ae`, 0721a `0046dbbd`, 0721b `14894741` (no document records these).

#### Escapes

0721a:161 uses `E'\t\n\x0b\f\r '`; no `\u` escape appears in any of the four files. Whether the inline apply transport preserved `\x0b` live is unknown (not checked live). Locally the helper rejects tab, vertical tab, NBSP+BOM and the full set, accepts U+200B and U+0085, the same as JavaScript `String.prototype.trim()` (run with node).

<!-- source: notes/schema-state/DBM-06.md -->

### Schema state: DBM-06

Every object the two DBM-06 files create, alter, drop or grant on. "Effective"
was decided by grepping all of `supabase/migrations/` for later definitions
(`grep -ln "function public.<name>\s*(" supabase/migrations/*.sql` and
`drop function .*public.<name>`), and for the tables by grepping every table
name across `supabase/migrations/`, then reading the objects on a clone of
`sma_chain_template` (`audit_dbm_06_1`, since dropped). Effective means "last
definition in the repository", not "live".

File A = `20260721150000_lazywait_sync_health_summary.sql`; file B =
`20260721170000_order_integrity_watchdog.sql`.

#### Functions

| Kind     | Name                                                                                    | Defined at                                    | Definer, search_path, volatility                                                    | EXECUTE (clone)             | Effective                                                                                 |
| -------- | --------------------------------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------- |
| function | `public.lazywait_sync_health_summary()`                                                 | A:81-279                                      | definer, `public`, stable                                                           | service_role only           | yes (only definition; `md5(prosrc)` of a renamed copy equals the chain's)                 |
| function | `public.order_integrity_watchdog()`                                                     | B:233-670                                     | definer, `public`, volatile                                                         | service_role only           | no: redefined by 20260827130000, 20260831120000, 20261013120000, effective 20261016120000 |
| function | `public.order_integrity_health_summary()`                                               | B:702-803                                     | definer, `public`, stable                                                           | service_role only           | no: effective 20260810113000                                                              |
| function | `public.order_integrity_admin_summary()`                                                | B:813-820                                     | definer, `public`, stable; gate `is_staff()` first                                  | authenticated, service_role | yes                                                                                       |
| function | `public.order_integrity_list_incidents(text,text,text,uuid,integer)`                    | B:825-862                                     | definer, `public`, stable; gate `is_staff()` first; free text only for `is_admin()` | authenticated, service_role | yes                                                                                       |
| function | `public.order_integrity_incident_timeline(uuid)`                                        | B:867-892                                     | definer, `public`, stable; gate `is_staff()` first                                  | authenticated, service_role | yes                                                                                       |
| function | `public.order_integrity_acknowledge_incident(uuid,text)`                                | B:897-916                                     | definer, `public`, volatile; gate `is_admin()` first                                | authenticated, service_role | yes (F-DBM-06-001)                                                                        |
| function | `public.order_integrity_suppress_incident(uuid,timestamptz,text)`                       | B:921-947                                     | definer, `public`, volatile; gate `is_admin()` first                                | authenticated, service_role | yes (F-DBM-06-002)                                                                        |
| grants   | `revoke all ... from public, anon, authenticated` + `grant execute ... to service_role` | A:281-282; B:672-673, 805-806                 |                                                                                     |                             | yes (clone matches)                                                                       |
| grants   | `revoke all ... from public, anon` + `grant execute ... to authenticated` (five RPCs)   | B:821-822, 863-864, 893-894, 917-918, 948-949 |                                                                                     |                             | yes; anon has no EXECUTE on any (clone)                                                   |

`is_staff()` and `is_admin()` are effective from `20260810142000_staff_mfa_aal2`
(role and AAL2). None of the RPCs takes an argument that names a user; the
only id argument is an incident id, and every staff member may read every
incident by design. No dynamic SQL in either file. Overloads: one of each
(clone).

All bodies reference their tables schema-qualified except the intended temp
tables `_det` and `_resolved` (B:329-346). With `search_path = public`,
`pg_temp` is still searched first for relations; only service_role can run the
watchdog, so this is noted, not a finding.

#### Tables, indexes, RLS, grants (file B)

| Kind         | Name                                                                                                                      | Defined at | Effective                                                                                                                     |
| ------------ | ------------------------------------------------------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------- |
| table        | `public.order_integrity_config` (key PK, value jsonb, description, updated_by → profiles on delete set null, updated_at)  | B:95-101   | yes; index on `updated_by` added by 20260810130000:95-96                                                                      |
| RLS + grants | enabled, zero policies; revoke all from public, anon, authenticated                                                       | B:102-103  | yes (clone: only service_role has any privilege)                                                                              |
| seed rows    | `rule_enabled` (11 flags), `abandoned_awaiting_payment_since` = apply time, `excluded_order_ids` = []                     | B:106-131  | yes (`on conflict do nothing`; data write at apply)                                                                           |
| table        | `public.order_integrity_runs`                                                                                             | B:137-150  | yes; pruned by 20261001120000                                                                                                 |
| index        | `order_integrity_runs_started_idx`, `order_integrity_runs_status_idx`                                                     | B:151-152  | yes                                                                                                                           |
| RLS + grants | enabled, zero policies; revoke from client roles                                                                          | B:153-154  | yes                                                                                                                           |
| table        | `public.order_integrity_incidents` (FKs order_id, payment_record_id, session_id, acknowledged_by; all on delete set null) | B:160-186  | yes; FK indexes for payment_record_id and session_id added by 20261017120000:218-219, acknowledged_by by 20260810130000:98-99 |
| unique index | `order_integrity_incidents_active_fp` (fingerprint) where status <> 'resolved'                                            | B:189-190  | yes                                                                                                                           |
| index        | `_status_idx`, `_rule_idx`, `_order_idx` (partial, order_id not null)                                                     | B:191-196  | yes                                                                                                                           |
| RLS + grants | enabled, zero policies; revoke from client roles                                                                          | B:197-198  | yes                                                                                                                           |
| table        | `public.order_integrity_alert_outbox` (incident_id → incidents on delete cascade)                                         | B:204-215  | yes (F-DBM-06-006)                                                                                                            |
| unique index | `order_integrity_alert_outbox_pending_uq` (incident_id, alert_type) where pending                                         | B:217-218  | yes; also serves the incident_id FK lookups because every row stays `pending`                                                 |
| index        | `order_integrity_alert_outbox_status_idx`                                                                                 | B:219-220  | yes                                                                                                                           |
| RLS + grants | enabled, zero policies; revoke from client roles                                                                          | B:221-222  | yes                                                                                                                           |

Clone check of all four tables: `anon` and `authenticated` hold none of
SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER; service_role
holds all seven (bypasses RLS). No triggers on any of them.

#### Extensions, cron, DO blocks

| Kind      | Name                                                                                   | Defined at                                | Effective                                                      |
| --------- | -------------------------------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------- |
| extension | `pgcrypto` (schema extensions), `pg_cron`                                              | B:73-74                                   | yes (present on clone)                                         |
| DO block  | refuses a foreign job named `order-integrity-watchdog`                                 | B:81-89                                   | n/a (guard; re-apply safe because it matches the command text) |
| cron      | `order-integrity-watchdog`, `*/2 * * * *`, `select public.order_integrity_watchdog();` | B:952-956                                 | yes (clone: active, same command)                              |
| reference | `cron.unschedule('order-integrity-watchdog')`                                          | B:54 (comment only, rollback instruction) | not executed by the file                                       |

No `net.http_*` call, no Vault read and no secret in either file. File A reads
`cron.job`, `public.lazywait_sync_requests` and `public.orders`; it writes
nothing.

#### Money path

Neither file defines or changes a money-path function (`place_order`,
`compute_order_snapshot`, `insert_order_from_snapshot`, `validate_coupon`,
loyalty or comp logic). The watchdog only reads `payment_records` and
`orders.total` for R3-R6. No worked orders apply. R4's comparison is
`round(pr.amount, 2) is distinct from round(o.total, 2)` in SAR units
(`payment_records.amount` numeric, `currency` default `'SAR'`); executed
locally: 10.00 against total 10 → no incident, 11.00 against 10 → one
incident, 10.00 USD against 10 → no incident (F-DBM-06-003).

#### Executed on the clone

- `lazywait_sync_health_summary()`: empty ledger → `degraded`; a 2xx 40 s
  old → `healthy`; plus one fresh pending order → `degraded`,
  `due_without_success_since` 1 (F-DBM-06-004).
- `oiw_dbm06()` (this file's watchdog): `success`, 11 rules, R1 and R8 (blank
  ref) detected, R4 not on a USD record; R1 resolved after two clean scans with
  `auto_two_consecutive_clean_scans`; an `opened` critical outbox row after two
  detections; a non-uuid exclusion makes the run `failed`, code `22P02`,
  message `watchdog configuration invalid`, and `oihs_dbm06()` reads
  `configuration_error`; a blank `order_id` and an entry without `until` are
  skipped and the run succeeds.
- Effective watchdog and RPCs: acknowledgement note lost on re-scan
  (F-DBM-06-001); suppression actor and 100-year suppression (F-DBM-06-002).

<!-- source: notes/schema-state/DBM-07.md -->

### Schema state: DBM-07

Every object `supabase/migrations/20260722100000_operations_health_center.sql`
creates, alters, drops or grants on. Effective status decided by grepping all
of `supabase/migrations` for later definitions and confirmed on the chain
clone `audit_dbm_07_1`.

| Kind               | Name                                                             | Where    | Effective?                                                                                                                                                                     |
| ------------------ | ---------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| function (sql)     | `public.operations_health_overall_state(text,text,text,text)`    | :18-45   | Yes, as an object: never redefined or dropped. Immutable, invoker, `search_path=public`. Unused since 20260807150000:78 added the 5-arg overload (F-DBM-07-005).               |
| revoke             | execute on the 4-arg overload from `public, anon, authenticated` | :47-48   | Yes. Clone ACL `{service_role=X/root,root=X/root}`.                                                                                                                            |
| grant              | execute on the 4-arg overload to `service_role`                  | :49-50   | Yes.                                                                                                                                                                           |
| comment            | on the 4-arg overload                                            | :52-53   | Yes.                                                                                                                                                                           |
| function (plpgsql) | `public.operations_health_summary()`                             | :55-813  | No. Redefined at 20260723090000:808 as an `is_staff()` wrapper over `operations_health_snapshot_internal()` (last defined in 20261016120000). Its blocks live on in that body. |
| revoke             | execute on `operations_health_summary()` from `public, anon`     | :815     | Yes (re-issued identically at 20260723090000:824). Clone: anon cannot execute.                                                                                                 |
| grant              | execute on `operations_health_summary()` to `authenticated`      | :816     | Yes (re-issued at 20260723090000:825).                                                                                                                                         |
| comment            | on `operations_health_summary()`                                 | :818-819 | No; replaced at 20260723090000:827.                                                                                                                                            |

Read but not defined here: `is_staff()` (at apply time 20260707120100:41,
admin or accountant with no AAL2 term; AAL2 added in 20260810142000:52),
`lazywait_sync_health_summary()`, `order_integrity_health_summary()`,
`cron.job`, `cron.job_run_details`, `account_deletion_requests`,
`integration_settings` (payment, push, email, whatsapp rows, including
`secret_config` presence only), `payment_records`, `order_integrity_incidents`,
`push_devices`, `notification_log`. Every column the body names existed before
this file (checked by grep of earlier migrations) and the body executes cleanly
on the end-of-chain schema.

No table, policy, trigger, index, cron job, Vault read or `net.http_*` call.

<!-- source: notes/schema-state/DBM-08.md -->

### DBM-08 schema state: `20260723090000_smart_operations_alerts_digest.sql`

Consolidated from the two slice notes (`results/notes/slices/DBM-08-s1.md`,
`DBM-08-s2.md`). Effectiveness was decided with
`grep -ln "function public.<name>(" supabase/migrations/*.sql` (known positive:
each name's own definition in this file was listed) and a grep of later
migrations for `alter`, `drop`, `revoke`, `grant` and `comment on` against the
same names.

| Kind     | Name                                                                                                                                                | Line(s)                     | Effective definition                                                                                                          |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| function | `operations_health_snapshot_internal()` + revoke/grant                                                                                              | 40, 796, 798                | no: last redefined in `20261016120000_refund_retry_backoff.sql`                                                               |
| function | `operations_health_summary()` + revoke/grant                                                                                                        | 808, 824, 825               | **yes** (only other definition is the earlier `20260722100000`)                                                               |
| table    | `operations_alert_settings` (RLS, revoke, singleton insert, `updated_at` trigger)                                                                   | 841-876                     | yes, altered later: `20260903120000:97-114` adds dispatch columns/constraints; index added `20260810130000:92`                |
| table    | `operations_alert_runs` + `operations_alert_runs_recent_idx`                                                                                        | 880-897                     | yes (pruned by `20261001120000_prune_operational_run_history.sql:192`)                                                        |
| table    | `operations_alert_state` + `_open_fp` (partial unique), `_status_sev_idx`, `_subsystem_idx`, `_recovered_idx`, trigger                              | 902-939                     | yes                                                                                                                           |
| table    | `operations_alert_events` + `_alert_idx`, `_recent_idx`                                                                                             | 942-960                     | yes                                                                                                                           |
| table    | `operations_digest_runs` + `_one_per_day` unique, `_recent_idx`                                                                                     | 963-990                     | yes                                                                                                                           |
| table    | `operations_alert_outbox` + `_event_idx`, `_digest_idx`, trigger; constraints `_v1_dormancy`, status check                                          | 995-1039                    | yes, altered: `20260903120000:157-170` drops `_v1_dormancy` and replaces the status check; adds `_email_pending_idx` (`:178`) |
| trigger  | `set_operations_alert_settings_updated_at`, `set_operations_alert_state_updated_at`, `set_operations_alert_outbox_updated_at`                       | 867-868, 933-934, 1033-1034 | yes                                                                                                                           |
| function | `operations_alerts_sanitize_evidence(jsonb)` + revoke/grant                                                                                         | 1048, 1078, 1080            | **yes**                                                                                                                       |
| function | `operations_alerts_safe_int(jsonb,text)` + revoke/grant                                                                                             | 1083, 1096, 1098            | **yes**                                                                                                                       |
| function | `operations_alerts_safe_bool(jsonb,text)` + revoke/grant                                                                                            | 1100, 1113, 1115            | **yes**                                                                                                                       |
| function | `operations_alerts_derive(jsonb,jsonb)` + revoke/grant                                                                                              | 1128, 1404, 1406            | no: last `20260914120000_platform_rollup_suppression.sql`                                                                     |
| function | `operations_alerts_render_event(text×5)` + revoke/grant                                                                                             | 1413, 1485, 1487            | no: last `20261003120000_moyasar_only_payments.sql`                                                                           |
| function | `operations_alerts_outbox_for_event(uuid,text×4)` + revoke/grant                                                                                    | 1494, 1534, 1536            | no: last `20260913120000_alert_recovery_email_pairing.sql`                                                                    |
| function | `operations_alerts_evaluate()` + revoke/grant                                                                                                       | 1544, 1837, 1839            | **yes** (only definition)                                                                                                     |
| temp tbl | `_oa_conds` (inside the evaluator, `on commit drop`)                                                                                                | 1616-1622                   | runtime only                                                                                                                  |
| function | `operations_alerts_state_label(text,text)` + revoke/grant                                                                                           | 1849, 1882, 1884            | **yes**                                                                                                                       |
| function | `operations_digest_build(text,timestamptz,timestamptz,date,text,boolean)` (opens here; grants in slice 2)                                           | 1889                        | no: last `20260915120000_digest_external_delivery_line.sql`, derived from this body by four anchored substitutions            |
| grant    | `operations_digest_build(text,timestamptz,timestamptz,date,text,boolean)` revoke/grant                                                              | 2143, 2145                  | yes for the ACL (no later grant change); the body is last defined in `20260915120000`                                         |
| function | `operations_digest_generate(timestamptz)` + revoke/grant/comment                                                                                    | 2152, 2305, 2307, 2309      | no: last defined `20260903120000…:268`; the comment at 2309 is still the effective comment (F-DBM-08-008)                     |
| function | `operations_digest_preview(text)` + revoke/grant/comment                                                                                            | 2315, 2355, 2356, 2358      | **yes** (only definition)                                                                                                     |
| function | `operations_alert_settings_safe(operations_alert_settings)` + revoke/grant                                                                          | 2367, 2376, 2378            | **yes** (only definition)                                                                                                     |
| function | `operations_alerts_admin_summary()` + revoke/grant/comment                                                                                          | 2382, 2443, 2444, 2446      | **yes** (only definition)                                                                                                     |
| function | `operations_alerts_list(text,text,text,integer)` + revoke/grant                                                                                     | 2450, 2501, 2503            | **yes** (only definition)                                                                                                     |
| function | `operations_alert_timeline(uuid)` + revoke/grant                                                                                                    | 2507, 2551, 2552            | **yes** (only definition)                                                                                                     |
| function | `operations_digest_list(integer)` + revoke/grant                                                                                                    | 2555, 2586, 2587            | **yes** (only definition)                                                                                                     |
| function | `operations_alert_settings_get()` + revoke/grant                                                                                                    | 2590, 2632, 2633            | **yes** (only definition)                                                                                                     |
| function | `operations_alert_settings_update(jsonb)` + revoke/grant/comment                                                                                    | 2639, 2767, 2768, 2770      | no: last defined `20260903120000…:442`; the comment at 2770 is still the effective comment (F-DBM-08-008)                     |
| data     | writes to `operations_alert_runs`, `operations_digest_runs`, `operations_alert_outbox`, `operations_alert_settings` (runtime, inside the functions) | 2174-2297, 2748             | tables defined in slice 1                                                                                                     |

The two `comment on function` statements at 2309 and 2770 remain the effective
catalog comments, because `create or replace function` keeps an existing
comment (F-DBM-08-008).

<!-- source: notes/schema-state/DBM-09.md -->

### Schema state: DBM-09

Every object the two files create, alter, drop, grant on, schedule or write.
Effective status decided by grepping all of `supabase/migrations` for later
definitions (`grep -ln "function public.<name>(" supabase/migrations/*.sql`,
and for the jobs `grep -n "cron.schedule\|cron.unschedule\|cron.alter_job"`)
and confirmed on the chain clone `audit_dbm_09_1`.

#### 20260723120000_activate_operations_alerts_digest_cron.sql

| Kind                  | Name                                                                                                     | Where    | Effective?                                                                                                                                                                                        |
| --------------------- | -------------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| extension             | `pg_cron` (`create extension if not exists`)                                                             | :60      | Yes (pre-existing in Production per the comment; stubbed in the harness).                                                                                                                         |
| do block (guards)     | anonymous; reads `pg_proc`, `pg_constraint`, settings, runs, state, `cron.job`                           | :63-158  | Not stored. Each refusal executed on `audit_dbm_09_2`: foreign job, external dispatch on, baseline gate. On the full chain it now refuses at the dormancy guard (F-DBM-09-003).                   |
| data write (update)   | `public.operations_alert_settings` `alert_evaluation_enabled = true`, `digest_generation_enabled = true` | :164-167 | Yes as data: no later migration writes these two columns except the settings RPC (20260723090000:2749, 20260903120000:570), which copies the current values. Chain clone: both `t`, external `f`. |
| do block (unschedule) | own job names only                                                                                       | :173-181 | Not stored.                                                                                                                                                                                       |
| cron job              | `operations-alerts-evaluator`, `*/5 * * * *`, `select public.operations_alerts_evaluate();`              | :185-189 | Yes: never rescheduled or unscheduled by a later migration. Chain clone row present.                                                                                                              |
| cron job              | `operations-digest-generator`, `0 * * * *`, `select public.operations_digest_generate();`                | :195-199 | Yes, same. F-DBM-09-004 (hour granularity).                                                                                                                                                       |
| do block (verify)     | exactly one canonical job per name                                                                       | :204-220 | Not stored. The assertions can fail (count and canonical-row count compared with `<> 1`, no NULL comparison).                                                                                     |

Callables the jobs reach (defined elsewhere): `operations_alerts_evaluate()`
last defined in 20260723090000:1544; `operations_digest_generate(timestamptz)`
last defined in 20260903120000:268. Both SECURITY DEFINER,
`search_path=public`, EXECUTE to `service_role` only (chain clone: `proconfig
{search_path=public}`, `prosecdef t`, `pronargdefaults` 0 and 1).

No table, policy, trigger, index, grant, Vault read or `net.http_*` call.

#### 20260723140000_operations_automation_cron_health.sql

| Kind               | Name                                            | Where      | Effective?                                                                                                                                                                                                                                                                                                                                    |
| ------------------ | ----------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| function (plpgsql) | `public.operations_health_snapshot_internal()`  | :59-863    | No. Redefined in 20260807150000, 20260820150000, 20260820160000, 20260925120000, 20261003120000, 20261013120000 and last in 20261016120000. The per-cadence job rule survives there (`130 minutes` and the evaluator name are in the effective body), so F-DBM-09-001 and -005 are effective. STABLE, SECURITY DEFINER, `search_path=public`. |
| revoke             | all on it from `public, anon, authenticated`    | :865-866   | Yes (re-issued identically from 20260723090000:796). Chain clone: anon f, authenticated f.                                                                                                                                                                                                                                                    |
| grant              | execute on it to `service_role`                 | :867-868   | Yes. Chain clone: service_role t.                                                                                                                                                                                                                                                                                                             |
| comment            | on it                                           | :870-871   | No; replaced by later definitions' comments.                                                                                                                                                                                                                                                                                                  |
| function (plpgsql) | `public.operations_alerts_derive(jsonb, jsonb)` | :881-1160  | No. Redefined in 20260807170000, 20260810113500, 20260820160000 and last in 20260914120000. The per-job block of this file now lives in `operations_alerts_derive_pre_stranded` (last defined 20260925120000), checked with `pg_get_functiondef` on the clone. STABLE, invoker, `search_path=public`.                                         |
| revoke             | all on it from `public, anon, authenticated`    | :1162-1163 | Yes (one overload on the clone; anon f, authenticated f).                                                                                                                                                                                                                                                                                     |
| grant              | execute on it to `service_role`                 | :1164      | Yes.                                                                                                                                                                                                                                                                                                                                          |
| comment            | on it                                           | :1166-1167 | No; replaced later.                                                                                                                                                                                                                                                                                                                           |

Read but not defined here: `lazywait_sync_health_summary()`,
`order_integrity_health_summary()` (dynamic `execute`, constant text, no
injection surface), `cron.job`, `cron.job_run_details`,
`account_deletion_requests`, `integration_settings` (payment, push, email and
whatsapp rows; `secret_config` tested for presence only, never returned),
`payment_records`, `order_integrity_incidents`, `push_devices`,
`notification_log`, `operations_health_overall_state(text,text,text,text)`,
`operations_alerts_safe_bool`, `operations_alerts_safe_int`,
`operations_alerts_sanitize_evidence`. Both bodies were executed on the era
database `audit_dbm_09_2` and ran without a section error code in the jobs
block.

Body diff against 20260723090000 (`diff` of :40-794 against :59-863 and of
:1128-1402 against :881-1160): only the regions the header names differ
(the `expected` CTE with `stale_after`, the two rollups, the fallback array,
the `database_jobs` details, the new attention item, and the one per-job
severity line). The "verbatim except" claims at :54-56 and :878 hold.

#### Money path

Neither file defines or calls a money-path object (`place_order`,
`compute_order_snapshot`, `insert_order_from_snapshot`,
`place_customer_order`, `validate_coupon`, loyalty, comp, refunds). No worked
orders apply. The snapshot reads `payment_records` and payment
`integration_settings` for counts only; the `tap`-only `configured` rule at
:395 is superseded by 20261003120000.

<!-- source: notes/schema-state/DBM-10.md -->

### Schema state: DBM-10

Every object the six DBM-10 migrations create, alter, drop or grant on.
Effective status decided by grepping all of `supabase/migrations` for later
`function public.<name>(` definitions, drops, grants and policy statements,
then confirmed on the chain clone `audit_dbm_10_1` (privileges via
`has_function_privilege`, `information_schema.role_table_grants`,
`column_privileges`, `pg_policy`).

File keys: `SM` = 20260724120000_order_confirmation_state_machine, `LR` =
20260724130000_loyalty_reason_no_order_number, `AD` =
20260724170000_require_address_description, `TR` =
20260724180000_tap_reference_order_opaque, `LH` =
20260724190000_loyalty_reason_history_safe, `RC` =
20260724200000_order_read_contracts.

#### SM

| Kind                                | Name                                                                            | Where      | Effective?                                                                                                                                                                                               |
| ----------------------------------- | ------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| column                              | `orders.pos_customer_retry_count` int not null default 0                        | SM:77      | Yes. In the customer column grant (RC:68).                                                                                                                                                               |
| column                              | `orders.pos_customer_retry_last_at`                                             | SM:78      | Yes.                                                                                                                                                                                                     |
| column                              | `orders.refund_required_at`, `refund_completed_at`, `refund_failure_code`       | SM:79-81   | Yes.                                                                                                                                                                                                     |
| column                              | `orders.refund_state` text not null default 'none'                              | SM:82      | Yes. In the customer column grant (RC:68).                                                                                                                                                               |
| constraint                          | `orders_refund_state_check` (none, pending, processing, refunded, failed)       | SM:84-89   | Yes (no later redefinition).                                                                                                                                                                             |
| function (sql, immutable)           | `customer_pos_resend_limit()` returns 3                                         | SM:93-97   | Yes, only definition. anon no, authenticated yes (F-DBM-10-003).                                                                                                                                         |
| function (sql, immutable)           | `customer_pos_resend_window()` 5 minutes                                        | SM:101-105 | Yes. service_role only.                                                                                                                                                                                  |
| table                               | `order_refunds`                                                                 | SM:117-137 | Yes. Later columns: `next_attempt_at` (20261016120000); FK index `order_refunds_payment_record_id_idx` (20261017120000:220). FKs: order_id ON DELETE CASCADE, payment_record_id ON DELETE SET NULL.      |
| unique index                        | `order_refunds_idem_uq` (idempotency_key)                                       | SM:139-140 | Yes (F-DBM-10-002).                                                                                                                                                                                      |
| unique index                        | `order_refunds_one_active_uq` (order_id) where pending/processing/succeeded     | SM:143-145 | Yes.                                                                                                                                                                                                     |
| index                               | `order_refunds_queue_idx` (created_at) where pending                            | SM:146-148 | Yes.                                                                                                                                                                                                     |
| trigger                             | `set_order_refunds_updated_at` BEFORE UPDATE -> `set_updated_at()`              | SM:150-153 | Yes.                                                                                                                                                                                                     |
| RLS / grants                        | RLS on; revoke all from anon, authenticated; grant select to authenticated      | SM:157-162 | Yes. Clone: authenticated SELECT only.                                                                                                                                                                   |
| policy                              | `order_refunds_staff_read` SELECT to authenticated using `is_staff()`           | SM:159-161 | Yes, only policy (F-DBM-10-011).                                                                                                                                                                         |
| function (sql, immutable)           | `pos_confirmation_channel_active(text,text)`                                    | SM:175-196 | Yes, only definition. Called by the effective `customer_order_state` and `customer_manual_pos_resend_eligibility`.                                                                                       |
| function (sql, stable)              | `customer_order_state(10 args)`                                                 | SM:232-309 | No. Replaced by 20260828090000 (F-DBM-10-004). Grants re-issued there.                                                                                                                                   |
| function (sql, stable)              | `customer_pos_resend_eligibility(9 args)`                                       | SM:316-357 | Object yes, but dead since 20260813143000 (F-DBM-10-013).                                                                                                                                                |
| function (plpgsql, definer)         | `request_customer_pos_resend(uuid)`                                             | SM:373-446 | No. Replaced by 20260813143000, then 20261012120000 (F-DBM-10-001).                                                                                                                                      |
| function (sql, immutable)           | `order_refund_due(8 args)`                                                      | SM:462-488 | Yes, only definition. Caller: effective `set_order_refund_enrollment` (20261018120000).                                                                                                                  |
| function (plpgsql, invoker)         | `set_order_refund_enrollment()`                                                 | SM:494-508 | No. Replaced by 20261012120000 then 20261018120000 (which revokes client EXECUTE).                                                                                                                       |
| trigger                             | `set_orders_refund_enrollment` BEFORE INSERT OR UPDATE on orders                | SM:510-513 | Yes (binding survives `create or replace`).                                                                                                                                                              |
| function (plpgsql, definer)         | `open_order_refund_record()`                                                    | SM:519-556 | No. Replaced by 20261003120000 then 20261018120000; client EXECUTE revoked in 20260812114500.                                                                                                            |
| trigger                             | `open_orders_refund_record` AFTER INSERT OR UPDATE on orders                    | SM:564-567 | Yes.                                                                                                                                                                                                     |
| function (plpgsql, invoker)         | `enforce_refund_state_transition()`                                             | SM:573-596 | Yes, only definition. anon/authenticated can execute (F-DBM-10-009).                                                                                                                                     |
| trigger                             | `enforce_orders_refund_transition` BEFORE UPDATE OF refund_state                | SM:598-601 | Yes.                                                                                                                                                                                                     |
| function (plpgsql, definer)         | `claim_order_refund(text)`                                                      | SM:620-683 | No. Dropped by 20261013120000:191 (replaced by `(text, uuid[])`), again at 20261016120000:262. Content hash recomputed `727e7909eb24`, matching the guards at 20261013120000:129 and 20261016120000:145. |
| function (plpgsql, definer)         | `finalize_order_refund(6 args)`                                                 | SM:687-736 | No. Replaced by 20261016120000. Recomputed md5(prosrc) `522174f64e7a`, 1 481 characters, and content hash `0d64407adc77`, matching 20261016120000:89-92 and docs/MIGRATIONS.md:9771.                     |
| function (plpgsql, definer, stable) | `list_failed_order_refunds(integer)`                                            | SM:741-774 | Yes, only definition. `is_admin()` gate first.                                                                                                                                                           |
| index                               | `orders_refund_active_idx` (refund_required_at) where pending/processing/failed | SM:778-780 | Yes.                                                                                                                                                                                                     |

#### LR

| Kind                        | Name                                                                                   | Where      | Effective?                               |
| --------------------------- | -------------------------------------------------------------------------------------- | ---------- | ---------------------------------------- |
| function (sql, immutable)   | `text_has_internal_order_number(text)`                                                 | LR:56-66   | Yes, only definition. anon no.           |
| function (sql, immutable)   | `loyalty_safe_reason(text,uuid,text)`                                                  | LR:79-102  | Yes, only definition (F-DBM-10-010).     |
| function (plpgsql, invoker) | `set_loyalty_safe_reason()`                                                            | LR:107-115 | No. Replaced by LH:39.                   |
| trigger                     | `set_loyalty_transactions_safe_reason` BEFORE INSERT OR UPDATE on loyalty_transactions | LR:117-120 | Re-created identically at LH:60-63; yes. |
| constraint                  | `loyalty_transactions_reason_no_order_number` NOT VALID                                | LR:126-133 | No. Dropped at LH:74-75.                 |

#### AD

| Kind                        | Name                                                                                    | Where    | Effective?                                                                               |
| --------------------------- | --------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------- |
| function (sql, immutable)   | `address_description_is_usable(text)`                                                   | AD:35-49 | No. Replaced by 20260802120000, then 20261005120000. Still anon-executable on the clone. |
| function (plpgsql, invoker) | `enforce_address_description()`                                                         | AD:51-80 | No. Replaced by 20261005120000.                                                          |
| trigger                     | `trg_addresses_require_description` BEFORE INSERT OR UPDATE OF description on addresses | AD:82-87 | Yes as a binding (later files replace the function, not the trigger).                    |

#### TR

| Kind                        | Name                                           | Where     | Effective?                                                                                       |
| --------------------------- | ---------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------ |
| function (plpgsql, definer) | `tap_begin_payment_attempt(uuid,text,integer)` | TR:60-151 | No. Dropped by 20261004120000:92. Body differs from 20260712120000 only in `v_ref_ord` (diffed). |

#### LH

| Kind                        | Name                                          | Where    | Effective?                                                                         |
| --------------------------- | --------------------------------------------- | -------- | ---------------------------------------------------------------------------------- |
| function (plpgsql, invoker) | `set_loyalty_safe_reason()`                   | LH:39-56 | Yes, last definition. anon/authenticated can execute (trigger-only; F-DBM-10-009). |
| trigger                     | `set_loyalty_transactions_safe_reason`        | LH:60-63 | Yes.                                                                               |
| drop constraint             | `loyalty_transactions_reason_no_order_number` | LH:74-75 | Yes; absent on the clone.                                                          |

#### RC

| Kind                                | Name                                                                       | Where      | Effective?                                                                                                                                  |
| ----------------------------------- | -------------------------------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| revoke                              | select on orders from authenticated                                        | RC:53      | Yes.                                                                                                                                        |
| revoke                              | update (status) on orders from authenticated                               | RC:57      | Yes.                                                                                                                                        |
| column grant                        | select on 24 order columns to authenticated                                | RC:59-69   | Yes, extended later by `notes` (20260821170000:80) and `is_comped`, `comp_discount_amount` (20260922120000). Clone shows 27 columns.        |
| function (sql, definer, stable)     | `caller_can_read_order(uuid)`                                              | RC:86-104  | No. Re-issued by 20260729091000 with anon revoked (F-DBM-10-007).                                                                           |
| policy                              | `order_items_select` SELECT to authenticated                               | RC:106-109 | Yes unless replaced elsewhere; not redefined by name in a later file.                                                                       |
| policy                              | `order_item_modifiers_select` SELECT to authenticated                      | RC:111-118 | Yes (same check).                                                                                                                           |
| function (plpgsql, definer, stable) | `admin_list_orders(integer)`                                               | RC:132-176 | Yes, only definition; dead (F-DBM-10-008).                                                                                                  |
| function (plpgsql, definer, stable) | `admin_list_orders_with_items(integer)`                                    | RC:179-238 | No. Redefined in 20260806130000, 20260821170000, 20260824130000, 20261006120000.                                                            |
| function (plpgsql, definer)         | `admin_set_order_status(uuid, order_status)`                               | RC:242-265 | No. Redefined in 20260810100000 and 20260918120000 (F-DBM-10-012).                                                                          |
| revoke                              | execute on `place_order(9 args)` from authenticated                        | RC:279-281 | Yes. Clone: authenticated and anon cannot execute; calling it as authenticated raised `permission denied for function place_order`.         |
| function (plpgsql, definer)         | `place_customer_order(9 args)`                                             | RC:283-344 | No. Redefined in 20261005120000 and 20261012120000. Worked orders recorded in the findings file.                                            |
| table                               | `order_change_events`                                                      | RC:352-357 | Yes. FK order_id ON DELETE CASCADE; FK index added 20260810130000:68. Sequence `order_change_events_id_seq` client-writable (F-DBM-10-009). |
| index                               | `order_change_events_created_idx`                                          | RC:359-360 | Yes.                                                                                                                                        |
| RLS / grants                        | RLS on; revoke all from anon, authenticated; grant select to authenticated | RC:362-368 | Yes.                                                                                                                                        |
| policy                              | `order_change_events_staff_read` SELECT using `is_staff()`                 | RC:370-373 | Yes.                                                                                                                                        |
| function (plpgsql, definer)         | `emit_order_change_event()`                                                | RC:377-397 | Yes, only definition; client EXECUTE revoked at 20260810130000:18-20.                                                                       |
| trigger                             | `emit_orders_change_event` AFTER INSERT OR UPDATE on orders                | RC:399-402 | Yes.                                                                                                                                        |
| publication                         | `supabase_realtime`: drop orders, add order_change_events                  | RC:409-425 | Unknown live; the local harness has no `supabase_realtime` publication, so the block is a no-op here.                                       |

No cron job, Vault read or `net.http_*` call in any of the six files.

<!-- source: notes/schema-state/DBM-11.md -->

### Schema state: DBM-11

Every object the eight files create, alter, drop or grant on. "Effective" was
decided by grepping all of `supabase/migrations/` for later definitions of the
same object and then reading the catalog on a clone of `sma_chain_template`
(`audit_dbm_11_1`).

#### 20260728120000_discounts_campaigns.sql

| Kind         | Name                                                                                                                          | Line          | Effective                                                                                 |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------- |
| table        | `public.campaigns`                                                                                                            | 29            | yes; later only gains index `campaigns_updated_by_idx` (20260810130000:90)                |
| unique index | `campaigns_code_key` (partial, code not null)                                                                                 | 76            | yes                                                                                       |
| index        | `campaigns_active_idx`                                                                                                        | 79            | yes                                                                                       |
| index        | `campaigns_branch_idx`                                                                                                        | 81            | yes                                                                                       |
| trigger      | `set_campaigns_updated_at` (BEFORE UPDATE, `set_updated_at`)                                                                  | 84-87         | yes                                                                                       |
| table        | `public.campaign_redemptions`                                                                                                 | 93            | yes; later gains `campaign_redemptions_order_id_idx` (20260810130000:87)                  |
| index        | `campaign_redemptions_campaign_idx`, `campaign_redemptions_user_idx`                                                          | 105, 107      | yes                                                                                       |
| unique index | `campaign_redemptions_order_uniq`                                                                                             | 111           | yes                                                                                       |
| RLS          | enabled on both tables                                                                                                        | 117, 161      | yes                                                                                       |
| grant        | `revoke all` from anon, authenticated; `select` to anon, authenticated; `insert, update, delete` to authenticated (campaigns) | 119-121       | yes; clone shows no TRUNCATE, TRIGGER or REFERENCES for either role                       |
| grant        | `revoke all`; `select` to authenticated (campaign_redemptions)                                                                | 163-166       | yes                                                                                       |
| policy       | `campaigns_select_public` (anon, authenticated, select)                                                                       | 126           | yes                                                                                       |
| policy       | `campaigns_select_staff`                                                                                                      | 137           | yes                                                                                       |
| policy       | `campaigns_admin_insert`, `_update`, `_delete`                                                                                | 143, 148, 154 | yes                                                                                       |
| policy       | `campaign_redemptions_select_own_or_staff`                                                                                    | 169           | no: altered by 20260810130000:51 and 20261006120000 (initplan form `(select auth.uid())`) |
| function     | `public.compute_campaign_discount(text, uuid, numeric, numeric, uuid)`, SECURITY DEFINER, STABLE, `search_path=public`        | 191           | no: redefined by 20260920120000:121                                                       |
| grant        | revoke from public, anon; execute to authenticated                                                                            | 322-325       | re-issued identically by 20260920120000:251-253; clone ACL authenticated, service_role    |

Worked discount examples (executed on the clone as `authenticated`, effective
body; this file's body has identical arithmetic):

1. Pickup, percentage 15 percent, cap 20, subtotal 150.00, fee 0:
   150.00 x 15 / 100 = 22.50; least(22.50, cap 20.00) = 20.00; least(20.00,
   150.00) = 20.00. Returned 20.00, free_delivery false.
2. Delivery, free_delivery, minimum 50, subtotal 60.00, fee 12.00: discount =
   fee = 12.00, free_delivery true. With subtotal 40.00 it refuses ("below the
   campaign minimum"), discount 0.
3. Code `fix30` (normalised to `FIX30`), fixed 30, subtotal 25.00:
   least(30.00, 25.00) = 25.00. Rounding check: percentage 12.5 on 33.333 ->
   subtotal rounded to 33.33 -> 33.33 x 12.5 / 100 = 4.16625 -> 4.17.

A combined coupon, loyalty and comp order cannot be built: the function does
not compose with coupons, loyalty or comp, and no order path calls it.

#### 20260729090000_payment_refund_scheduler.sql

| Kind      | Name                                                                                                       | Line                                                                              | Effective                                                 |
| --------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------- |
| extension | `pg_net` (schema extensions), `pg_cron`                                                                    | 112-113                                                                           | yes                                                       |
| do block  | refuses if `payment-refund-worker` exists                                                                  | 115-122                                                                           | n/a (pre-check)                                           |
| function  | `public.expire_stale_order_refund_claims(interval)`, SECURITY DEFINER, `search_path=public`                | 125                                                                               | yes (only definition)                                     |
| update    | `public.order_refunds` processing -> failed / lease_expired                                                | 151                                                                               | inside the reaper                                         |
| update    | `public.orders.refund_state` processing -> failed (allowed by `enforce_refund_state_transition`)           | 162                                                                               | inside the reaper                                         |
| grant     | reaper: revoke from public, anon, authenticated; execute to service_role                                   | 177-180                                                                           | yes                                                       |
| function  | `public.invoke_payment_refund_processor()`, SECURITY DEFINER, `search_path=public, vault, extensions, net` | 186                                                                               | no: redefined by 20261003120000 (provider gate `moyasar`) |
| grant     | driver: revoke from public, anon, authenticated; execute to service_role                                   | 264-267                                                                           | yes                                                       |
| cron      | `payment-refund-worker`, `*/5 * * * *`, `select public.invoke_payment_refund_processor();`                 | 274 (unit the generator missed; the generator's line 106 is the rollback comment) | yes (clone `cron.job` shows it active)                    |
| do block  | post-schedule verification                                                                                 | 283-313                                                                           | n/a                                                       |

Outbound request: `net.http_post` to `<lazywait_sync_project_url>/functions/v1/payment-refund`,
header `x-refund-secret` read from `integration_settings.secret_config`, body
`{"limit":5}`, timeout 100 s. Only service_role (and pg_cron as owner) can
cause it. Vault secret read: `lazywait_sync_project_url`.

#### 20260729091000_caller_can_read_order_anon_revoke.sql

| Kind     | Name                                                             | Line  | Effective                                                  |
| -------- | ---------------------------------------------------------------- | ----- | ---------------------------------------------------------- |
| grant    | revoke execute on `public.caller_can_read_order(uuid)` from anon | 43    | yes; clone ACL authenticated, service_role; no later grant |
| do block | verification (anon no, authenticated yes)                        | 48-56 | n/a                                                        |

#### 20260801120000_address_single_default.sql

| Kind         | Name                                                                              | Line  | Effective                                                          |
| ------------ | --------------------------------------------------------------------------------- | ----- | ------------------------------------------------------------------ |
| update       | one-time normalisation of `public.addresses.is_default`                           | 45-55 | data write, ran once                                               |
| function     | `public.enforce_single_default_address()`, invoker, `search_path=public, pg_temp` | 60    | yes (only definition)                                              |
| update       | sibling demotion inside the trigger                                               | 79    | runs under the caller's RLS                                        |
| trigger      | `trg_addresses_single_default` BEFORE INSERT OR UPDATE OF is_default              | 92-97 | yes; fires last of six BEFORE triggers on addresses (alphabetical) |
| unique index | `addresses_one_default_per_customer` (partial)                                    | 102   | yes                                                                |

#### 20260801120100_checkout_session_address_fk_set_null.sql

| Kind        | Name                                                                                  | Line     | Effective                                                                               |
| ----------- | ------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------- |
| do block    | drop and recreate the address FK as ON DELETE SET NULL; may drop NOT NULL             | 100-203  | yes; clone shows `FOREIGN KEY (address_id) REFERENCES addresses(id) ON DELETE SET NULL` |
| alter table | `checkout_sessions` drop not null / add constraint (conditional)                      | 159, 166 | branch not taken on a clean chain                                                       |
| do block    | column comment                                                                        | 208-214  | yes                                                                                     |
| function    | `public.guard_address_delete_live_checkout()`, invoker, `search_path=public, pg_temp` | 230      | yes (only definition)                                                                   |
| trigger     | `trg_addresses_guard_live_checkout` BEFORE DELETE                                     | 275-280  | yes                                                                                     |
| index       | `checkout_sessions_address_idx` (partial)                                             | 285      | yes                                                                                     |

#### 20260802120000_address_description_trim_all_whitespace.sql

| Kind     | Name                                                         | Line | Effective                                      |
| -------- | ------------------------------------------------------------ | ---- | ---------------------------------------------- |
| function | `public.address_description_is_usable(text)`, SQL, IMMUTABLE | 51   | no: redefined by 20261005120000 (F-DBM-11-001) |

#### 20260806120000_erasure_phone_normalization.sql

| Kind            | Name                                                                                                            | Line    | Effective                                                             |
| --------------- | --------------------------------------------------------------------------------------------------------------- | ------- | --------------------------------------------------------------------- |
| function        | `public.normalize_ksa_e164(text)`, SQL, IMMUTABLE                                                               | 70      | yes (only definition)                                                 |
| grant           | revoke from public, anon, authenticated; execute to service_role                                                | 108-109 | yes                                                                   |
| function        | `public.anonymize_account_data(uuid)`, SECURITY DEFINER, `search_path=public`                                   | 114     | no: redefined by 20260827110000 and 20260919120000 (phone logic kept) |
| update / delete | orders, addresses, push_devices, checkout_sessions, loyalty_transactions, otp_challenges, whatsapp_message_logs | 143-176 | inside the function                                                   |
| grant           | revoke from public, anon, authenticated; execute to service_role                                                | 196-197 | yes; clone ACL service_role only                                      |
| grant           | revoke update (phone_number) on `public.profiles` from authenticated                                            | 210     | yes; clone `has_column_privilege` false, table-level UPDATE false     |

#### 20260806130000_admin_ranged_orders_and_stats.sql

| Kind     | Name                                                                                                    | Line    | Effective                                                          |
| -------- | ------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------ |
| function | `public.admin_list_orders_for_range(timestamptz, timestamptz, uuid, integer)`, SECURITY DEFINER, STABLE | 61      | yes (only definition)                                              |
| grant    | revoke from public, anon; execute to authenticated                                                      | 151-152 | yes                                                                |
| function | `public.admin_order_stats()`, SECURITY DEFINER, STABLE                                                  | 173     | yes (only definition)                                              |
| grant    | revoke from public, anon; execute to authenticated                                                      | 215-216 | yes                                                                |
| function | `public.admin_list_orders_with_items(integer)`                                                          | 247     | no: redefined by 20260821170000, 20260824130000 and 20261006120000 |

Gate: `is_staff()` is `current_app_role() in ('admin','accountant') and
jwt_has_aal2()` on the clone (last defined 20260810142000). All references in
the SECURITY DEFINER bodies of this package are schema-qualified, so the
`search_path=public` without `pg_temp` exposes no unqualified relation.

<!-- source: notes/schema-state/DBM-12.md -->

### Schema state: DBM-12

Every object the five files create, alter, drop or grant on. Effective was
decided by grepping all of `supabase/migrations/` for `function public.<name>(`
(each file's own definition was found as the known positive), then by comparing
`md5(prosrc)` on a clone of `sma_chain_template` (`audit_dbm_12_1`) with the
body between the `$$` delimiters in the file.

#### 20260807150000_order_flow_health_card.sql

| Kind     | Name                                                                                                                        | Line      | Effective                                                                                                                                                                                                                                              |
| -------- | --------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| function | `public.operations_health_overall_state(text,text,text,text,text)`, `language sql immutable`, invoker, `search_path=public` | 78        | yes, only definition; prosrc md5 `be06761d28b0` matches the clone                                                                                                                                                                                      |
| grant    | revoke all from public, anon, authenticated; execute to service_role                                                        | 108-111   | yes; clone ACL `service_role` only                                                                                                                                                                                                                     |
| comment  | on the 5-arg overload                                                                                                       | 113       | yes                                                                                                                                                                                                                                                    |
| function | `public.operations_health_snapshot_internal()`, plpgsql, stable, SECURITY DEFINER, `search_path=public`                     | 119       | no: redefined by 20260820150000, 20260820160000, 20260925120000, 20261003120000, 20261013120000, and last by 20261016120000 (effective). The order-flow block, including `where c > 0`, is unchanged in the effective body (20261016120000:1886-1911). |
| grant    | revoke all from public, anon, authenticated; execute to service_role                                                        | 1047-1050 | re-issued by later files; clone ACL `service_role` only                                                                                                                                                                                                |
| comment  | on the snapshot                                                                                                             | 1052      | no, replaced by 20261016120000                                                                                                                                                                                                                         |

The 4-argument `operations_health_overall_state` from 20260722100000 is left in
place and has no effective caller (F-DBM-12-006).

#### 20260807170000_order_flow_alert_condition.sql

| Kind     | Name                                                                                            | Line    | Effective                                                                                                                              |
| -------- | ----------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| function | `public.operations_alerts_derive(jsonb, jsonb)`, plpgsql, stable, invoker, `search_path=public` | 68      | no: redefined by 20260810113500, 20260820160000, and last by 20260914120000 (effective; the order_flow arm survives there)             |
| grant    | revoke all from public, anon, authenticated; execute to service_role                            | 385-387 | clone ACL `service_role` only                                                                                                          |
| comment  | on derive                                                                                       | 389     | no                                                                                                                                     |
| function | `public.operations_alerts_render_event(text,text,text,text,text)`, plpgsql, immutable, invoker  | 413     | no: redefined by 20260820160000 and last by 20261003120000 (effective; it keeps `order_flow` and relabels payment `Payment / Moyasar`) |
| grant    | revoke all from public, anon, authenticated; execute to service_role                            | 487-490 | clone ACL `service_role` only                                                                                                          |

#### 20260810100000_order_status_cancellation_integrity.sql

| Kind     | Name                                                                                                                                           | Line     | Effective                                                                                                                                                                                                                                                                     |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| function | `public.admin_set_order_status(uuid, public.order_status)`, plpgsql, SECURITY DEFINER, `search_path=public`, gate `is_admin()` before any read | 17       | no: redefined by 20260918120000:601 (effective). The transition table and coupon return are unchanged there; the earn reversal reads `loyalty_transactions` type `earn` instead of `orders.loyalty_points_earned`, and a delivery-time promotion of `earn_pending` was added. |
| writes   | `update public.profiles` (loyalty_points)                                                                                                      | 98, 120  | as above                                                                                                                                                                                                                                                                      |
| writes   | `insert into public.loyalty_transactions` (type `adjustment`)                                                                                  | 105, 124 | as above                                                                                                                                                                                                                                                                      |
| writes   | `update public.coupons` (usage_count - 1, floor 0)                                                                                             | 138      | as above                                                                                                                                                                                                                                                                      |
| writes   | `update public.orders` (status, updated_at)                                                                                                    | 144      | as above                                                                                                                                                                                                                                                                      |
| grant    | revoke all from public, anon; execute to authenticated                                                                                         | 150-153  | clone ACL `authenticated`, `service_role`                                                                                                                                                                                                                                     |
| comment  | on the function                                                                                                                                | 155      | no                                                                                                                                                                                                                                                                            |

##### Worked cancellations (money path, this definition)

Executed on `audit_dbm_12_1` inside a rolled-back transaction. This file's body
(lines 17-148) was re-created on the clone first, and the calls were made as an
AAL2 admin through `set local role authenticated`. One customer started at a
balance of 5 points. Coupon `AUDZ` started at `usage_count` 3.

1. **Pickup, earn 12, no redemption** (status `received`). Reverse
   min(balance 5, earn 12) = 5. Balance 5 - 5 = 0. Shortfall 12 - 5 = 7.
   Ledger row `-5`, balance_after 0, reason `requested=12 reversed=5 shortfall=7`.
   Read back: 0.
2. **Delivery, subtotal 40 + fee 10 - loyalty discount 5 = 45, earn 3,
   redeemed 50** (status `preparing`). Reverse min(0, 3) = 0, so the shortfall
   is 3 and a zero-point audit row is written. Then the redemption refund:
   0 + 50 = 50. Ledger rows `0` and `+50`. Read back: 50.
3. **Pickup with coupon and loyalty: subtotal 100 - coupon 10 - loyalty 2 = 88,
   earn 8, redeemed 20, coupon `AUDZ`** (status `ready`). Reverse min(50, 8) = 8,
   giving 42. Refund 20, giving 62. Coupon usage goes from 3 to 2. A second
   identical call returned without effect (the no-op fence at :52-54). Read
   back: balance 62, usage_count 2.

**Comp member (reasoned, not executed).** The effective `place_order` skips
the coupon (`if not v_is_comp and p_coupon_code …`), redemption
(`if not v_is_comp and v_loyalty_on …`) and earning (`… and not v_is_comp`)
for a comped customer, and stores `coupon_code` only when `v_discount > 0`. A
comped order therefore carries earn 0, redeemed 0 and a null coupon, and both
compensation branches are skipped. Cancelling it moves nothing. This function
reads none of `is_comped` or `comp_discount_amount`.

Symmetry with order creation: the effective `place_order` stores `coupon_code`
only when `v_discount > 0` and increments `usage_count` under
`v_discount > 0 and p_coupon_code is not null`. The decrement condition here,
`coupon_code is not null and discount_amount > 0`, matches it.
`discount_amount` is the coupon discount only, because loyalty is in
`loyalty_discount_amount` and comp in `comp_discount_amount`.

#### 20260810100500_coupon_code_identity_guard.sql

| Kind     | Name                                                                                                                              | Line  | Effective                                               |
| -------- | --------------------------------------------------------------------------------------------------------------------------------- | ----- | ------------------------------------------------------- |
| function | `public.guard_used_coupon_identity()`, trigger function, SECURITY DEFINER, `search_path=public`                                   | 16    | yes, only definition; prosrc md5 `d41c74853c4d` matches |
| grant    | revoke all from public, anon, authenticated                                                                                       | 49    | clone ACL `service_role` only                           |
| trigger  | `guard_used_coupon_identity` dropped if it exists, then created BEFORE UPDATE OF code OR DELETE, FOR EACH ROW on `public.coupons` | 51-54 | yes, enabled (`O`) on the clone                         |
| comment  | on the function                                                                                                                   | 56    | yes                                                     |

Coupons constraints on the clone: `code = upper(code)`, length 3-32, and
`UNIQUE (code)`. The guard's `upper(btrim(...))` comparison and the
cancellation's `code = upper(trim(coupon_code))` therefore agree. TRUNCATE on
`coupons` (which bypasses row triggers) is not granted to anon or
authenticated on the clone.

#### 20260810113000_order_integrity_stranded_orders_health.sql

| Kind     | Name                                                                                               | Line    | Effective                                                                                |
| -------- | -------------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------- |
| function | `public.order_integrity_health_summary()`, plpgsql, stable, SECURITY DEFINER, `search_path=public` | 17      | yes; the last definition (earlier one 20260721170000); prosrc md5 `e3364d882410` matches |
| grant    | revoke all from public, anon, authenticated; execute to service_role                               | 168-170 | clone ACL `service_role` only                                                            |
| comment  | on the function                                                                                    | 172     | yes                                                                                      |

Index support: `orders_stranded_sync_health_idx`, a partial index on exactly
this predicate, exists on the clone. It was added by the next migration,
20260810113500, which is not in this package.

<!-- source: notes/schema-state/DBM-13.md -->

### Schema state: DBM-13

Every object the fourteen files create, alter, drop or grant on. "Effective"
was decided by grepping all of `supabase/migrations/` for later definitions
(`grep -ln "function public.<name>("`, plus `drop|alter function` and
`policy <name>`) and then reading the catalog on a clone of
`sma_chain_template` (`audit_dbm_13_1`). Grants listed as "clone ACL" were read
with `has_function_privilege` / `relacl` on the final chain.

The template carries two harness stubs that are not migration state:
`public.jwt_has_aal2()` returns true and `public.current_app_role()` honours
`test.*` settings (`.github/sql-ci/harness.sql:14-67`). Both were restored to
their migration bodies on the clone before probing.

#### 20260810113500_stranded_order_alert_and_index.sql

| Kind           | Name                                                                                                                    | Line    | Effective                                                                                                                                      |
| -------------- | ----------------------------------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| index          | `orders_stranded_sync_health_idx` (created_at) include (lazywait_sync_state, sync_blocked_reason), partial              | 20      | yes; predicate equals the effective `order_integrity_health_summary` WHERE (20260810113000); EXPLAIN with seqscan off shows an index-only scan |
| alter function | rename `operations_alerts_derive(jsonb,jsonb)` to `operations_alerts_derive_pre_stranded`, guarded by `to_regprocedure` | 30-37   | the renamed body is no: redefined by 20260820160000 and 20260925120000                                                                         |
| grant          | `operations_alerts_derive_pre_stranded`: revoke public, anon, authenticated; execute service_role                       | 39-42   | yes; clone ACL anon f, authenticated f, service_role t                                                                                         |
| function       | `public.operations_alerts_derive(jsonb,jsonb)`, invoker, STABLE, `search_path=public`                                   | 44      | no: redefined by 20260820160000 and 20260914120000 (the effective body keeps this file's replacement at :273, F-DBM-13-007)                    |
| grant          | `operations_alerts_derive`: revoke public, anon, authenticated; execute service_role                                    | 129-131 | yes; clone ACL matches                                                                                                                         |
| comment        | on `operations_alerts_derive`                                                                                           | 133     | no: replaced by later comments                                                                                                                 |

#### 20260810120000_account_deletion_manual_review_resolution.sql

| Kind     | Name                                                                                                                                          | Line         | Effective                                                                          |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ---------------------------------------------------------------------------------- |
| table    | `public.account_deletion_resolution_audit` (identity PK; request_id FK RESTRICT; resolved_by FK auth.users SET NULL; action CHECK retry/fail) | 14           | yes; gains `account_deletion_resolution_audit_resolved_by_idx` (20260810130000:71) |
| index    | `account_deletion_resolution_audit_request_idx` (request_id, resolved_at desc)                                                                | 24           | yes                                                                                |
| RLS      | enabled                                                                                                                                       | 27           | yes (not forced)                                                                   |
| grant    | revoke all from anon, authenticated; select to authenticated                                                                                  | 28-29        | yes; clone relacl `authenticated=r`, `service_role=arwdDxt`                        |
| policy   | `account_deletion_resolution_audit_admin_read` (authenticated, select, `is_admin()`)                                                          | 31-36        | yes                                                                                |
| function | `public.resolve_account_deletion_request(uuid,text,text)`, SECURITY DEFINER, `search_path=public`                                             | 38           | yes (only definition)                                                              |
| grant    | revoke public, anon; execute authenticated                                                                                                    | 144-147      | yes; clone ACL anon f, authenticated t                                             |
| writes   | `update account_deletion_requests` (retry → queued; fail → failed); `insert` audit row                                                        | 92, 114, 128 | run time only, inside the RPC                                                      |

#### 20260810130000_security_performance_hardening.sql

| Kind         | Name                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Line  | Effective                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | ---------------------------------------------------------------------------------------------- |
| grant        | `emit_order_change_event()`: revoke public, anon, authenticated; execute service_role                                                                                                                                                                                                                                                                                                                                                                                                                                                             | 18-20 | yes; clone ACL anon f, authenticated f                                                         |
| alter policy | `profiles_select_own_or_staff`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 28    | no: re-altered by 20261006120000 (`(select is_staff())`)                                       |
| alter policy | `profiles_update_own_or_admin`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 31    | yes; final qual `(id = (select auth.uid())) or is_admin()`                                     |
| alter policy | `addresses_own_all`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | 35    | yes                                                                                            |
| alter policy | `orders_select_own_or_staff`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | 39    | no: re-altered by 20261006120000                                                               |
| alter policy | `loyalty_tx_select_own_or_staff`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | 42    | no: re-altered by 20261006120000                                                               |
| alter policy | `push_devices_select_own`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | 45    | qual yes; role later narrowed to authenticated by 20260929120000                               |
| alter policy | `account_deletion_requests_select_own`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | 48    | yes                                                                                            |
| alter policy | `campaign_redemptions_select_own_or_staff`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | 51    | yes                                                                                            |
| index        | `orders_address_id_idx`, `order_items_product_id_idx`, `order_item_modifiers_modifier_id_idx`, `order_change_events_order_id_idx`, `account_deletion_resolution_audit_resolved_by_idx`, `loyalty_transactions_created_by_idx`, `legal_documents_updated_by_idx`, `homepage_banners_updated_by_idx`, `branch_delivery_zones_updated_by_idx`, `campaign_redemptions_order_id_idx`, `campaigns_updated_by_idx`, `operations_alert_settings_updated_by_idx`, `order_integrity_config_updated_by_idx`, `order_integrity_incidents_acknowledged_by_idx` | 59-98 | yes, all fourteen present on the clone; no exact duplicate (same table, columns and predicate) |
| comment      | on `emit_order_change_event()`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | 101   | yes                                                                                            |

#### 20260810132000_order_modifier_contract.sql

| Kind               | Name                                                                                                     | Line    | Effective                                                  |
| ------------------ | -------------------------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------- |
| function           | `public.assert_order_item_modifier_contract(uuid)`, SECURITY DEFINER, `search_path=public`               | 24      | yes (only definition)                                      |
| grant              | revoke public, anon, authenticated; execute service_role                                                 | 119-121 | yes                                                        |
| function           | `public.enforce_new_order_item_modifier_contract()` trigger, SECURITY DEFINER                            | 123     | yes                                                        |
| grant              | revoke public, anon, authenticated; execute service_role                                                 | 149-151 | yes                                                        |
| constraint trigger | `validate_new_order_item_modifiers_on_item` (after insert on order_items, deferrable initially deferred) | 153-157 | yes (enabled, deferrable, initially deferred on the clone) |
| constraint trigger | `validate_new_order_item_modifiers_on_modifier` (after insert on order_item_modifiers)                   | 159-163 | yes                                                        |

#### 20260810140000_staff_role_administration.sql

| Kind        | Name                                                                                      | Line    | Effective                                                                                             |
| ----------- | ----------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| table       | `public.role_change_audit` (FKs to auth.users SET NULL; CHECKs old<>new and reason 3-500) | 10      | yes                                                                                                   |
| index       | `role_change_audit_target_idx`, `role_change_audit_actor_idx`                             | 25, 27  | yes                                                                                                   |
| RLS / grant | enabled; revoke public, anon, authenticated; select authenticated                         | 30-32   | yes; clone relacl `authenticated=r`                                                                   |
| policy      | `role_change_audit_admin_read` (authenticated, select, `is_admin()`)                      | 34-38   | yes                                                                                                   |
| function    | `public.admin_set_user_role(uuid,user_role,text)`, SECURITY DEFINER                       | 40      | yes (only definition)                                                                                 |
| grant       | revoke public, anon; execute authenticated                                                | 121-124 | yes                                                                                                   |
| function    | `public.admin_list_staff()`, SECURITY DEFINER, STABLE                                     | 126     | yes; lists admin and accountant only (ops accounts are managed by the `staff-accounts` Edge Function) |
| grant       | revoke public, anon; execute authenticated                                                | 149-150 | yes                                                                                                   |

#### 20260810141000_staff_access_directory.sql

| Kind     | Name                                                                          | Line  | Effective                                                                  |
| -------- | ----------------------------------------------------------------------------- | ----- | -------------------------------------------------------------------------- |
| function | `public.admin_search_role_candidates(text,integer)`, SECURITY DEFINER, STABLE | 9     | no: redefined by 20260827090000:41 (same gate, bounds and unescaped ilike) |
| grant    | revoke public, anon; execute authenticated                                    | 47-50 | yes (re-issued by 20260827090000)                                          |
| function | `public.admin_list_role_change_audit(integer)`, SECURITY DEFINER, STABLE      | 52    | yes (only definition)                                                      |
| grant    | revoke public, anon; execute authenticated                                    | 95-98 | yes                                                                        |

#### 20260810142000_staff_mfa_aal2.sql

| Kind     | Name                                                         | Line  | Effective                                               |
| -------- | ------------------------------------------------------------ | ----- | ------------------------------------------------------- |
| function | `public.aal_claim_satisfies_staff_mfa(text)`, sql, IMMUTABLE | 14    | yes                                                     |
| function | `public.jwt_has_aal2()`, sql, STABLE, invoker                | 23    | yes in migrations (harness replaces it in the template) |
| grant    | revoke both helpers from public, anon, authenticated         | 33-36 | yes; clone ACL anon f, authenticated f, service_role t  |
| function | `public.is_admin()`, SECURITY DEFINER                        | 38    | yes; 20260810143000 only changes grants and comment     |
| function | `public.is_staff()`, SECURITY DEFINER                        | 52    | yes                                                     |

#### 20260810143000_remove_anon_role_helper_rpcs.sql

| Kind        | Name                                                                                                                                                                                                 | Line   | Effective                                                                                        |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------ |
| drop policy | legacy `branches_select_public`, `categories_select_public`, `products_select_public`, `modifiers_select_public`, `bdz_select_public` and own names                                                  | 20-66  | yes                                                                                              |
| policy      | `branches_select_active_public`, `categories_select_active_public`, `products_select_active_public`, `modifiers_select_active_public`, `bdz_select_active_public` (anon, authenticated, `is_active`) | 23-67  | yes                                                                                              |
| policy      | `*_select_inactive_staff` five tables (authenticated, `not is_active and is_staff()`)                                                                                                                | 26-70  | yes                                                                                              |
| policy      | `notification_log_admin_select` (authenticated, `is_admin()`)                                                                                                                                        | 77     | yes                                                                                              |
| policy      | `push_devices_admin_select` (authenticated, `is_admin()`)                                                                                                                                            | 82     | no: dropped by 20261011120000                                                                    |
| grant       | `current_app_role()` revoke public, anon, authenticated                                                                                                                                              | 89     | yes                                                                                              |
| grant       | `is_admin()`, `is_staff()` revoke public, anon; execute authenticated                                                                                                                                | 90-93  | yes; final chain has no anon or public policy calling any role helper (16 anon policies checked) |
| comment     | on the three helpers                                                                                                                                                                                 | 95-100 | yes                                                                                              |

#### 20260812114500_revoke_refund_trigger_rpc_execute.sql

| Kind  | Name                                                                                  | Line | Effective                                                                                                    |
| ----- | ------------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------ |
| grant | `open_order_refund_record()` revoke public, anon, authenticated; execute service_role | 9-13 | yes; survives the create-or-replace in 20261003120000 and 20261018120000 (clone ACL anon f, authenticated f) |

#### 20260813143000_manual_only_pos_resend.sql

| Kind       | Name                                                                                                                                               | Line         | Effective                                                      |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | -------------------------------------------------------------- |
| function   | `public.claim_lazywait_sync_batch(integer)`, SECURITY DEFINER                                                                                      | 10           | no: redefined by 20261012120000                                |
| function   | `public.claim_lazywait_sync_one(uuid)`, SECURITY DEFINER                                                                                           | 37           | no: redefined by 20261012120000                                |
| grant      | both claims: revoke public, anon, authenticated; execute service_role                                                                              | 34-35, 60-61 | yes                                                            |
| function   | `public.normalize_known_pos_failure_for_manual_resend()` trigger, invoker                                                                          | 68           | yes; EXECUTE left to anon and authenticated (F-DBM-13-010)     |
| trigger    | `aa_normalize_known_pos_failure_for_manual_resend` BEFORE INSERT OR UPDATE OF lazywait_sync_state, sync_next_attempt_at, sync_last_error on orders | 87-91        | yes; fires first of the BEFORE triggers on orders (name order) |
| data write | clears `sync_next_attempt_at` on failed rows                                                                                                       | 95-99        | ran once at apply                                              |
| function   | `public.customer_manual_pos_resend_eligibility(8 args)`, sql, STABLE                                                                               | 104          | yes (only definition)                                          |
| grant      | revoke public, anon; execute authenticated, service_role                                                                                           | 132-133      | yes                                                            |
| function   | `public.request_customer_pos_resend(uuid)`, SECURITY DEFINER                                                                                       | 136          | no: redefined by 20261012120000 (F-DBM-13-002)                 |
| grant      | revoke public, anon; execute authenticated                                                                                                         | 184-185      | yes                                                            |
| function   | `public.enforce_customer_manual_resend_limit()` trigger, invoker                                                                                   | 191          | yes                                                            |
| trigger    | `enforce_customer_manual_resend_limit` BEFORE INSERT OR UPDATE OF lazywait_sync_state, pos_customer_retry_count, pos_create_attempted_at           | 207-210      | yes                                                            |
| data write | self-assign `lazywait_sync_state = 'failed'` on exhausted rows so the trigger moves them to dead_letter                                            | 214-219      | ran once at apply                                              |
| function   | `public.normalize_manual_pos_sync_notification()` trigger, invoker                                                                                 | 226          | yes                                                            |
| trigger    | `normalize_manual_pos_sync_notification` BEFORE INSERT on notification_log                                                                         | 244-247      | yes                                                            |

#### 20260819120000_order_note_length_limit.sql

| Kind     | Name                                                                                      | Line    | Effective                                                                                                                                                  |
| -------- | ----------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| function | `public.order_note_normalized(text)`, sql, IMMUTABLE, `search_path=public, pg_temp`       | 85      | yes                                                                                                                                                        |
| grant    | revoke public, anon, authenticated                                                        | 103     | yes                                                                                                                                                        |
| function | `public.order_note_is_acceptable(text)`, sql, IMMUTABLE                                   | 108     | yes                                                                                                                                                        |
| grant    | revoke public, anon, authenticated                                                        | 123     | yes; safe because no client role holds INSERT or UPDATE on orders or checkout_sessions (clone grants) and every writer is SECURITY DEFINER or service role |
| function | `public.enforce_order_note()` trigger, invoker                                            | 125     | yes                                                                                                                                                        |
| trigger  | `trg_orders_note_length` BEFORE INSERT OR UPDATE OF notes on orders                       | 163-168 | yes                                                                                                                                                        |
| trigger  | `trg_checkout_sessions_note_length` BEFORE INSERT OR UPDATE OF notes on checkout_sessions | 170-175 | yes                                                                                                                                                        |

Recorded fingerprints recomputed (`docs/MIGRATIONS.md` §31 and ledger row 57):
full-text md5 with the trailing newline stripped is `90ac03009e71`, as
recorded. The `skel` `0262280dd198` is reproduced only on the basis §31 states
("strip `--` lines and blank lines, normalise whitespace": whole-line comments
and blank lines dropped, runs of whitespace inside each line collapsed, lines
joined by a newline). The §4 skel definition (all comments, whitespace and
semicolons removed, lowercased) gives `822b757e2d37` instead. Both are honest;
they are different bases.

#### 20260820100000_ops_roles_enum.sql

| Kind       | Name                                         | Line | Effective |
| ---------- | -------------------------------------------- | ---- | --------- |
| enum value | `user_role` + `branch_staff` (if not exists) | 32   | yes       |
| enum value | `user_role` + `call_center` (if not exists)  | 33   | yes       |

Recorded full-text md5 (`docs/MIGRATIONS.md` §28 table row 1): `94cd6fdb63ee`,
recomputed equal.

#### 20260820100500_ops_branch_scoping.sql

| Kind        | Name                                                                                                                                                                   | Line             | Effective                           |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------- | ----------------------------------- |
| table       | `public.staff_branch_assignments` (PK user_id → profiles CASCADE; branch_id → branches CASCADE; assigned_by → auth.users SET NULL)                                     | 38               | yes                                 |
| index       | `sba_branch_id_idx`                                                                                                                                                    | 46               | yes                                 |
| trigger     | `set_staff_branch_assignments_updated_at`                                                                                                                              | 49-53            | yes (the only trigger on the table) |
| RLS / grant | enabled; revoke public, anon, authenticated; select authenticated                                                                                                      | 55-57            | yes                                 |
| policy      | `sba_select_own_or_admin`                                                                                                                                              | 63-67            | yes                                 |
| function    | `current_staff_branch_id()`, `is_branch_operator(uuid)`, `is_call_center()`, `is_ops_operator(uuid)`, all SECURITY DEFINER STABLE, no aal2 except through `is_admin()` | 74, 86, 106, 118 | yes (only definitions)              |
| grant       | the four: revoke public, anon; execute authenticated                                                                                                                   | 130-138          | yes                                 |
| function    | `admin_set_staff_branch(uuid,uuid)`, `admin_clear_staff_branch(uuid)`, SECURITY DEFINER                                                                                | 152, 194         | yes                                 |
| grant       | both: revoke public, anon; execute authenticated                                                                                                                       | 212-215          | yes                                 |

Recorded full-text md5: `76cad20a77c2`, recomputed equal.

#### 20260820110000_branch_availability_snooze.sql

| Kind        | Name                                                                                  | Line    | Effective |
| ----------- | ------------------------------------------------------------------------------------- | ------- | --------- |
| alter table | `branch_product_availability` + snoozed_until, reason_code, changed_at, source        | 45      | yes       |
| constraint  | `bpa_reason_code_check`, `bpa_source_check` (guarded by pg_constraint lookup by name) | 51-62   | yes       |
| index       | `bpa_snoozed_until_idx` partial                                                       | 66      | yes       |
| table       | `public.branch_availability_events`                                                   | 78      | yes       |
| index       | `bae_branch_created_idx`, `bae_product_created_idx`                                   | 99, 101 | yes       |
| RLS / grant | enabled; revoke public, anon, authenticated; select authenticated                     | 104-106 | yes       |
| policy      | `bae_select_ops` (`is_staff() or is_call_center() or is_branch_operator(branch_id)`)  | 112-120 | yes       |
| function    | `normalize_branch_availability()` trigger, SECURITY DEFINER                           | 133     | yes       |
| trigger     | `normalize_branch_availability` BEFORE INSERT OR UPDATE                               | 155-158 | yes       |
| function    | `emit_branch_availability_event()` trigger, SECURITY DEFINER                          | 168     | yes       |
| trigger     | `emit_branch_availability_event` AFTER INSERT OR UPDATE (no DELETE, F-DBM-13-003)     | 231-234 | yes       |
| grant       | both trigger functions: revoke public, anon, authenticated                            | 236-237 | yes       |

Recorded full-text md5: `a20a4d2f5547`, recomputed equal.

#### Money path

No definition in this package prices an order, so there is no worked-order
arithmetic to record against it. The card-path measurement that matters
(20.00 base; required one-choice group with 5.00 and 8.00 options; snapshot
priced 20.00 with no choice and 33.00 with both) is in F-DBM-13-001.

<!-- source: notes/schema-state/DBM-14.md -->

### Schema state: DBM-14

Every object the eight files create, alter, drop or grant on. Effective was
decided by grepping all of `supabase/migrations/` for `function public.<name>(`
(each file's own definition was found first, as the known positive), and for
every later `alter table`, `policy`, `grant`, `revoke`, `trigger` and `index`
line naming these tables. Catalog state (ACLs, `relacl`, `pg_default_acl`,
indexes, triggers) was read on `audit_dbm_14_1`, a clone of
`sma_chain_template`, which holds the whole chain. All clones were dropped
afterwards.

Later files that touch these objects: `20260820160000` (health card reads the
ledger), `20260822090000` (sweeper retention, ledger column), `20260916120000`
(widens `ops_change_events_kind_check`), `20260919120000` (revokes anon DML on
`branches` and `branch_modifier_availability`), `20260923120000` (sweeper,
effective), `20260928120000` (admin push trigger on `branch_delivery_events`),
`20260929120000` (revokes TRUNCATE/TRIGGER/REFERENCES on
`branch_modifier_availability`), `20261017120000` (FK indexes on
`branch_delivery_events`), `20260924120000` (effective `place_order` and
`compute_order_snapshot`).

#### 20260820110500_branch_availability_rpcs.sql

| Kind     | Name                                                                                                                                                                       | Line    | Effective                                             |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------- |
| function | `public.set_product_snooze(uuid,uuid,integer,text,text)`, plpgsql, SECURITY DEFINER, `search_path=public`, gate `is_admin() or is_branch_operator(branch)` before any read | 32      | yes, only definition                                  |
| writes   | upsert `branch_product_availability` (is_available false, snoozed_until, reason_code, source manual)                                                                       | 86      | yes                                                   |
| function | `public.clear_product_snooze(uuid,uuid)`, same shape and gate                                                                                                              | 106     | yes, only definition                                  |
| writes   | `update branch_product_availability set is_available = true`                                                                                                               | 126     | yes                                                   |
| grant    | revoke all from public, anon; execute to authenticated (both)                                                                                                              | 140-145 | yes; clone ACL `authenticated`, `service_role`, owner |
| comment  | on both functions                                                                                                                                                          | 147-150 | yes                                                   |

#### 20260820111000_branch_availability_sweeper.sql

| Kind      | Name                                                                                   | Line    | Effective                                                                                               |
| --------- | -------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------- |
| extension | `pg_cron` (if not exists)                                                              | 35      | yes                                                                                                     |
| do block  | foreign-job guard on `cron.job` name                                                   | 43      | runs once                                                                                               |
| table     | `public.branch_availability_runs`                                                      | 54      | yes; columns added by 20260820121000, 20260820140000, 20260822090000, 20260923120000                    |
| index     | `bar_started_idx`                                                                      | 65      | yes (on clone)                                                                                          |
| rls       | enabled, zero policies, all revoked from public, anon, authenticated                   | 67-68   | yes; clone `relacl` service_role and owner only                                                         |
| function  | `public.branch_availability_sweep()`                                                   | 74      | no: redefined by 20260820121000, 20260820140000, 20260822090000, and last by 20260923120000 (effective) |
| grant     | revoke all from public, anon, authenticated; execute to service_role                   | 135-136 | re-issued by each redefinition; clone ACL service_role and owner                                        |
| cron      | `branch-availability-sweep`, `* * * * *`, `select public.branch_availability_sweep();` | 144     | yes, never rescheduled (grep of `cron.schedule('branch-availability-sweep'` finds only this file)       |
| do block  | single-canonical-job assertion                                                         | 153     | runs once                                                                                               |

#### 20260820120000_branch_delivery_control.sql

| Kind               | Name                                                                                                                          | Line     | Effective                                                               |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------- |
| alter table        | `branches` add `email`, `delivery_closed_until`, `delivery_closed_at` (anon-readable through `branches_select_active_public`) | 42       | yes                                                                     |
| index              | `branches_delivery_closed_until_idx` (partial)                                                                                | 52       | yes                                                                     |
| table              | `public.branch_delivery_areas`, FK branch on delete cascade                                                                   | 61       | yes                                                                     |
| index              | `bda_branch_sort_idx`                                                                                                         | 73       | yes                                                                     |
| table              | `public.branch_working_hours`, PK (branch_id, day_of_week), CHECK `bwh_window_present`                                        | 84       | yes                                                                     |
| table              | `public.branch_delivery_events`, FKs branch cascade, area set null, changed_by set null                                       | 99       | yes; `area_id` and `changed_by` indexes added by 20261017120000:205-206 |
| index              | `bde_branch_created_idx`                                                                                                      | 120      | yes                                                                     |
| rls + grants       | all revoked, then select to authenticated (areas, events) and to anon + authenticated (hours)                                 | 129-139  | yes; clone `relacl` matches                                             |
| policy             | `bda_select_ops`, select, authenticated, `is_staff() or is_call_center() or is_branch_operator(branch_id)`                    | 142      | yes                                                                     |
| policy             | `bde_select_ops`, same predicate                                                                                              | 147      | yes                                                                     |
| policy             | `bwh_select_public`, select, anon + authenticated, `true`                                                                     | 152      | yes                                                                     |
| trigger            | `set_branch_delivery_areas_updated_at`, `set_branch_working_hours_updated_at`                                                 | 157, 162 | yes                                                                     |
| function + trigger | `normalize_branch_delivery_pause()` BEFORE INSERT/UPDATE on branches                                                          | 171, 192 | yes, only definition                                                    |
| function + trigger | `emit_branch_delivery_event()` AFTER INSERT/UPDATE on branches                                                                | 198, 259 | yes, only definition                                                    |
| function + trigger | `normalize_delivery_area()` BEFORE on areas                                                                                   | 264, 278 | yes                                                                     |
| function + trigger | `emit_delivery_area_event()` AFTER on areas                                                                                   | 282, 337 | yes                                                                     |
| grant              | revoke all on the four trigger functions from public, anon, authenticated                                                     | 341-344  | yes; clone ACL service_role and owner                                   |

#### 20260820120500_branch_delivery_rpcs.sql

All eight are plpgsql, SECURITY DEFINER, `search_path=public`, gate first, only
definition (effective), and on the clone carry ACL `authenticated`,
`service_role`, owner. Revoked from public, anon at 320-327, granted to
authenticated at 329-336.

| Kind     | Name                                                                                | Line | Gate                                               |
| -------- | ----------------------------------------------------------------------------------- | ---- | -------------------------------------------------- |
| function | `set_branch_delivery_pause(uuid,integer,text,text)`; writes `update branches` at 66 | 20   | `is_admin() or is_call_center()` (no branch scope) |
| function | `clear_branch_delivery_pause(uuid)`; writes at 93                                   | 77   | same                                               |
| function | `set_delivery_area_disabled(uuid,integer,text,text)`; writes at 144                 | 102  | same                                               |
| function | `clear_delivery_area_disabled(uuid)`; writes at 168                                 | 154  | same                                               |
| function | `admin_upsert_branch_working_hours(uuid,jsonb)`; upsert at 221                      | 178  | `is_admin()`                                       |
| function | `admin_add_delivery_area(uuid,text,text)`; insert at 263                            | 236  | `is_admin()`                                       |
| function | `admin_update_delivery_area(uuid,text,text,integer)`; update at 289                 | 270  | `is_admin()`                                       |
| function | `admin_delete_delivery_area(uuid)`; delete at 316                                   | 302  | `is_admin()`                                       |

#### 20260820121000_sweeper_delivery_resume.sql

| Kind        | Name                                                                 | Line    | Effective                  |
| ----------- | -------------------------------------------------------------------- | ------- | -------------------------- |
| alter table | `branch_availability_runs` add `delivery_resumed`, `areas_reenabled` | 25      | yes                        |
| function    | `branch_availability_sweep()` (items, branch delivery, areas)        | 29      | no, superseded (see above) |
| grant       | revoke / execute to service_role                                     | 119-120 | re-issued later            |

#### 20260820130000_ops_change_events.sql

| Kind               | Name                                                                                 | Line     | Effective                                                         |
| ------------------ | ------------------------------------------------------------------------------------ | -------- | ----------------------------------------------------------------- |
| table              | `public.ops_change_events` (branch_id, kind, created_at; no FK)                      | 20       | yes; kind CHECK widened by 20260916120000:108-112                 |
| index              | `oce_created_idx`                                                                    | 27       | yes                                                               |
| rls + grants       | all revoked, select to authenticated                                                 | 29-31    | yes; clone `relacl` matches                                       |
| policy             | `oce_select_ops`, select, authenticated, staff or call centre or own-branch operator | 36       | yes                                                               |
| function           | `emit_ops_change_event(uuid,text)`, prunes older than a day on every 500th id        | 51       | yes, only definition; ACL service_role and owner                  |
| function + trigger | `signal_availability_change()` on `branch_product_availability`                      | 72, 88   | yes                                                               |
| function + trigger | `signal_delivery_change()` AFTER UPDATE on branches                                  | 92, 108  | yes                                                               |
| function + trigger | `signal_area_change()` on areas                                                      | 112, 128 | yes                                                               |
| publication        | add `ops_change_events` to `supabase_realtime` when it exists                        | 142      | no-op on the clone (no publication); live state unknown, not read |

#### 20260820140000_branch_modifier_availability.sql

| Kind               | Name                                                                                                               | Line                   | Effective                                                                                                                                                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ | ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| table              | `public.branch_modifier_availability`, PK (branch_id, modifier_id), FKs cascade                                    | 22                     | yes                                                                                                                                                                                                                          |
| index              | `bma_modifier_id_idx`, `bma_snoozed_until_idx` (partial)                                                           | 37, 40                 | yes                                                                                                                                                                                                                          |
| rls                | enabled                                                                                                            | 47                     | yes                                                                                                                                                                                                                          |
| grant              | select to anon, authenticated; insert, update, delete to authenticated, with NO prior `revoke all`                 | 48, 59                 | partly superseded: 20260919120000:203 revokes anon DML; 20260929120000:93 revokes TRUNCATE, TRIGGER, REFERENCES. Clone `relacl` `anon=r`, `authenticated=arwd`. Production state of the second revoke unknown (F-DBM-14-003) |
| policy             | `bma_select_public` select anon + authenticated `true`; `bma_admin_write` all, authenticated, `is_admin()`         | 53, 61                 | yes                                                                                                                                                                                                                          |
| trigger            | `set_branch_modifier_availability_updated_at`                                                                      | 66                     | yes                                                                                                                                                                                                                          |
| function + trigger | `normalize_modifier_availability()`, `emit_modifier_availability_event()`, `signal_modifier_availability_change()` | 71/94, 98/152, 157/173 | yes, only definitions; ACL service_role and owner                                                                                                                                                                            |
| function           | `set_modifier_snooze(uuid,uuid,integer,text,text)`; upsert at 229                                                  | 184                    | yes, only definition                                                                                                                                                                                                         |
| function           | `clear_modifier_snooze(uuid,uuid)`; update at 262                                                                  | 244                    | yes, only definition                                                                                                                                                                                                         |
| grant              | revoke from public, anon; execute to authenticated                                                                 | 272-275                | yes                                                                                                                                                                                                                          |
| alter table        | `branch_availability_runs` add `modifiers_reopened`                                                                | 281                    | yes                                                                                                                                                                                                                          |
| function           | `branch_availability_sweep()` (adds modifiers)                                                                     | 284                    | no, superseded by 20260822090000 and 20260923120000                                                                                                                                                                          |

#### 20260820140500_place_order_modifier_availability.sql

| Kind     | Name                                                                                                                                           | Line | Effective                                                                                                                                                                                                                                                                                                                      |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| function | `public.place_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)`, SECURITY DEFINER, `search_path=public`; no grant emitted | 42   | no: redefined by 20260821170000, 20260824130000, 20260826050000, 20260826070000, 20260826100000, 20260907120000, 20260908120000, 20260910120000, 20260918120000 and last by 20260924120000:101 (effective). Clone ACL service_role and owner only, so the 20260724200000 revoke from authenticated survived as the header says |

Body fidelity: `diff` of 20260710120100 lines 27-332 against this file's lines
42-364 shows exactly the header's two additions (lazy expiry on the product
guard, and the modifier availability guard) plus their comments and one dropped
blank line. Installed on a clone, `md5(prosrc)` = `f70ae9312ea7` (308 lines),
which equals the live md5 recorded in
`docs/MIGRATION_APPLICATION_20260822.md:160`.

Recorded full-file fingerprints, `docs/MIGRATIONS.md:4252-4264`, recomputed on
their stated basis (file md5 with the single trailing newline stripped). All
eight match: `b4f5c72352ca`, `529130becdd3`, `a7417abee688`, `eef40d46fcbc`,
`21359679d860`, `98c9fa1fdfdf`, `b0d38148ccb3`, `38b08403a9f8`.

##### Worked orders (money path, this definition)

This file's `place_order` body was installed on clone `audit_dbm_14_5` inside a
transaction that was rolled back. Seed data: beef 32.00 with Volcano +2.00 and
Hot +0.00, fries 12.00, chicken 27.00, cola 6.00; branch Olaya delivery fee
15.00 and minimum 40.00; VAT 15 percent inclusive; 0.10 SAR per point; 1 point
per riyal; minimum redemption 100 points; coupon `SEEDPCT15` 15 percent. The
customer started with 300 points. Hand figures and read-back figures agree on
every field.

1. **Pickup.** 2 x (32 + 2) + 12 = 80.00. Fee 0. Total 80.00.
   VAT = 80 - 80 / 1.15 = 80 - 69.5652 = 10.43. Earned floor(80 x 1) = 80.
   Read back: subtotal 80.00, VAT 10.43, total 80.00, earned 80.
2. **Delivery.** 27 + 12 + 6 = 45.00, above the 40.00 minimum. Fee 15.00.
   Total 60.00. VAT = 60 - 52.1739 = 7.83. Earned 60. Balance 300 + 80 + 60
   = 440. Read back: identical, balance 440.
3. **Coupon and loyalty, pickup.** 3 x (32 + 0) = 96.00. Coupon 15 percent =
   14.40. Pre-loyalty 81.60. Redeem least(150 requested, 440 held,
   floor(81.60 / 0.10) = 816) = 150, which meets the 100 minimum, so the
   discount is 15.00. Total 96 - 14.40 - 15.00 = 66.60. VAT = 66.60 - 57.9130
   = 8.69. Earned floor(66.60) = 66. Balance 440 - 150 + 66 = 356; the redeem
   row's `balance_after` = 356 - 66 = 290. Read back: discount 14.40, loyalty
   discount 15.00, VAT 8.69, total 66.60, earned 66, balance 356, ledger
   `earn 80 -> 380`, `earn 60 -> 440`, `redeem -150 -> 290`, `earn 66 -> 356`,
   coupon usage 1.

**Comp member.** Not applicable to this definition: comp members arrive in
`20260826090000` and `20260826100000`. Under this definition a person later
listed as comped pays the full price shown above.

Historical behaviour of this definition, already corrected in the effective
chain and recorded here rather than as findings: points are written as a
spendable `earn` at creation (corrected by 20260918120000), delivery orders
earn and redeem (pickup-only from 20260907120000), and the `unique_violation`
handler at 300-303 returns the idempotent row only when a key was supplied.

<!-- source: notes/schema-state/DBM-15.md -->

### Schema state: DBM-15

`supabase/migrations/20260820150000_sweeper_operations_health.sql`. The file
creates no table, policy, trigger, index or cron job. "Effective" was decided by
`grep -n "create or replace function public.operations_health_snapshot_internal" supabase/migrations/*.sql`
and by reading the catalog on a clone of `sma_chain_template`.

| Kind     | Name                                                                                                                  | Line | Effective                                                                                                                                                                                                    |
| -------- | --------------------------------------------------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| function | `public.operations_health_snapshot_internal()` returns jsonb, plpgsql, STABLE, SECURITY DEFINER, `search_path=public` | 53   | no: redefined by `20260820160000:111`, `20260925120000:113`, `20261003120000:589`, `20261013120000:984`, last `20261016120000:1163`. Earlier: `20260723090000:40`, `20260723140000:59`, `20260807150000:119` |
| revoke   | execute on that function from public, anon, authenticated                                                             | 990  | yes, the ACL carries forward: on the final chain anon f, authenticated f, service_role t; `proacl` `{service_role=X,owner=X}`                                                                                |
| grant    | execute on that function to service_role                                                                              | 992  | yes (as above)                                                                                                                                                                                               |
| comment  | on that function                                                                                                      | 995  | no: replaced by each later redefinition's comment                                                                                                                                                            |

Objects read, not defined here: `cron.job`, `cron.job_run_details`,
`public.lazywait_sync_health_summary()` and `public.order_integrity_health_summary()`
(through `execute`), `public.account_deletion_requests`,
`public.integration_settings`, `public.payment_records`,
`public.order_integrity_incidents`, `public.push_devices`,
`public.notification_log`, `public.branches`, `public.orders`,
`public.operations_health_overall_state(text,text,text,text,text)` (defined
`20260807150000:78`, still present on the final chain beside the 4-argument
overload from `20260722100000:18`).

Allowlist defined here (rows `196-204`), unchanged in the effective body: six
jobs out of the 12 that `cron.job` holds on the final chain (F-DBM-15-001).

<!-- source: notes/schema-state/DBM-16.md -->

### Schema state: DBM-16

Every object `20260820160000_branch_availability_health_card.sql` creates,
alters or grants on. Effective was decided by grepping all of
`supabase/migrations/` for `function public.<name>(`; this file's own
definition was found first, as the known positive. ACLs and `prosrc` were read
on `audit_dbm_16_2`, a clone of `sma_chain_template` with this file applied on
top. The clone was dropped afterwards. The file creates no table, column,
policy, trigger, index or cron job.

| Kind     | Name                                                                                                                                              | Line | Effective                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---- | ----------------------------------------------------------------------------------------------------------- |
| function | `public.operations_health_snapshot_internal()`, plpgsql, `stable`, SECURITY DEFINER, `search_path=public`; adds the `branch_availability` card    | 111  | no; later definitions in `20260925120000`, `20261003120000`, `20261013120000`, `20261016120000` (effective) |
| revoke   | all on the snapshot from public, anon, authenticated                                                                                              | 1183 | yes (re-issued identically by later files); clone ACL service_role and owner only                           |
| grant    | execute on the snapshot to service_role                                                                                                           | 1185 | yes                                                                                                         |
| comment  | on the snapshot                                                                                                                                   | 1188 | no (later files re-emit it)                                                                                 |
| function | `public.operations_alerts_derive_pre_stranded(jsonb,jsonb)`, plpgsql, `stable`, invoker, `search_path=public`; adds the `branch_availability` arm | 1199 | no; effective in `20260925120000`                                                                           |
| revoke   | all on derive_pre_stranded from public, anon, authenticated                                                                                       | 1559 | yes                                                                                                         |
| grant    | execute on derive_pre_stranded to service_role                                                                                                    | 1561 | yes                                                                                                         |
| comment  | on derive_pre_stranded                                                                                                                            | 1564 | superseded by `20260925120000` if it re-comments; not material                                              |
| comment  | on `public.operations_alerts_derive(jsonb,jsonb)` (body untouched)                                                                                | 1569 | the wrapper is redefined in `20260914120000`; its comment there governs                                     |
| function | `public.operations_alerts_render_event(text,text,text,text,text)`, plpgsql, `immutable`, invoker, `search_path=public`; adds two labels           | 1577 | no; effective in `20261003120000`                                                                           |
| revoke   | all on render_event from public, anon, authenticated                                                                                              | 1653 | yes                                                                                                         |
| grant    | execute on render_event to service_role                                                                                                           | 1655 | yes                                                                                                         |

Reads (not writes) by the new snapshot block: `branch_product_availability`,
`branch_modifier_availability`, `branches`, `branch_delivery_areas`,
`branch_availability_runs` (lines 822-894). All column names resolve: the
snapshot was called on the clone and the card returned `idle` with no
`safe_error_code`.

Pre-images, by diff: snapshot from `20260820150000_sweeper_operations_health.sql`
(135 lines inserted, 0 removed); derive from the `operations_alerts_derive`
body in `20260807170000_order_flow_alert_condition.sql`, renamed in place by
`20260810113500` (40 lines inserted, signature renamed); render from
`20260807170000` (2 lines inserted).

Fingerprints after applying this file on the clone: `md5(prosrc)` snapshot
`3f2f145ca128` (46,688 chars), derive `19177f263090` (18,002 chars), render
`605c1ada5816` (2,624 chars). The first two match `docs/MIGRATIONS.md:6266-6267`.
File md5 without trailing newline `655d75ca9189`, matching
`docs/MIGRATIONS.md:4265`.

#### Money path

No money-path function (`place_order`, `compute_order_snapshot`,
`insert_order_from_snapshot`, `place_customer_order`, `validate_coupon`,
loyalty, comp, refunds) is defined or altered in this file, so the three
worked orders of PLAN.md §5.2 do not apply. The payment card block
(lines 480-565) only counts `payment_records` and `order_integrity_incidents`
and is unchanged from its pre-image.

<!-- source: notes/schema-state/DBM-17.md -->

### Schema state: DBM-17 (migrations 20260821170000 to 20260824120000)

Method. For every object these four files create, alter, drop or grant on, all
of `supabase/migrations/*.sql` was searched for a later definition
(`function public.<name>(`, the policy, trigger and index names, and the table
names), and the result was checked against the catalog of `audit_dbm_17_1`, a
clone of `sma_chain_template`. "Effective here" means this package's definition
is still the one in force at the end of the chain.

#### Functions

| Function                                           | Defined at         | Security / search_path / EXECUTE                                                           | Effective here? | Last definition / note                                                   |
| -------------------------------------------------- | ------------------ | ------------------------------------------------------------------------------------------ | --------------- | ------------------------------------------------------------------------ |
| `order_item_note_is_acceptable(text)`              | 20260821170000:93  | invoker, sql, immutable, pinned; revoked from public, anon, authenticated                  | yes             | no later definition (F-DBM-17-011)                                       |
| `enforce_order_item_note()`                        | 20260821170000:110 | invoker trigger fn, pinned; revoked from public, anon, authenticated                       | yes             | no later definition (F-DBM-17-001)                                       |
| `place_order(...)` 9 args                          | 20260821170000:136 | definer, `search_path = public`; ACL not re-issued (service_role only on the chain)        | no              | 20260924120000; worked orders W1-W3 in the findings file                 |
| `compute_order_snapshot(...)` 7 args               | 20260821170000:464 | definer, pinned                                                                            | no              | 20260924120000:655 (F-DBM-17-001, F-DBM-14-002)                          |
| `insert_order_from_snapshot(...)` 6 args           | 20260821170000:655 | definer, pinned                                                                            | no              | 20260921120000:110 (F-DBM-17-001)                                        |
| `admin_list_orders_with_items(integer)`            | 20260821170000:772 | definer, stable, pinned; gate `is_staff()` before the read                                 | no              | 20261006120000 (still projects `'note', i.note`)                         |
| `branch_availability_sweep()`                      | 20260822090000:77  | definer, pinned; service_role only                                                         | no              | 20260923120000 (keeps the 14-day prune and `rows_pruned`)                |
| `begin_payment_attempt(uuid, text, text, integer)` | 20260824100000:94  | definer, pinned; service_role only                                                         | no              | 20261003120000:346, then 20261012120000:506 (F-DBM-17-009, F-DBM-17-010) |
| `begin_session_attempt(uuid, text, text, integer)` | 20260824100000:186 | definer, pinned; service_role only                                                         | no              | 20261003120000:225 (F-DBM-17-008, F-DBM-17-010)                          |
| `set_lazywait_mapping(text, uuid, text, jsonb)`    | 20260824120000:151 | definer, pinned; revoked from public, anon; granted authenticated; gate `is_admin()` first | **yes**         | no later definition (F-DBM-17-005)                                       |
| `clear_lazywait_mapping(text, uuid)`               | 20260824120000:208 | definer, pinned; as above                                                                  | **yes**         | no later definition; no row-count check (unlike `set_`)                  |
| `import_lazywait_catalog()`                        | 20260824120000:272 | definer, pinned; as above; gate `is_admin()` first                                         | no              | 20260826080000 (F-DBM-17-002 to F-DBM-17-005 reproduced on it)           |

#### Tables, columns, indexes, triggers, policies, grants

| Object                                                                                         | Kind                                                            | Defined at              | Effective here? | Note                                                                                          |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ----------------------- | --------------- | --------------------------------------------------------------------------------------------- |
| `order_items.note`                                                                             | column                                                          | 20260821170000:50       | yes             | erasure added later at 20260919120000:77-78 (F-DBM-17-015)                                    |
| `select (notes) on orders` to authenticated                                                    | column grant                                                    | 20260821170000:80       | yes             |                                                                                               |
| `select (note) on order_items` to authenticated                                                | column grant                                                    | 20260821170000:81       | yes             |                                                                                               |
| `trg_enforce_order_item_note` on `order_items`                                                 | trigger, BEFORE INSERT OR UPDATE OF note, row                   | 20260821170000:128-131  | yes             | only bound on the note; nothing on `checkout_sessions` (F-DBM-17-001)                         |
| `branch_availability_runs.rows_pruned`                                                         | column `integer not null default 0`                             | 20260822090000:71       | yes             | (F-DBM-17-012)                                                                                |
| `payment_records.provider_checkout_ref`                                                        | column                                                          | 20260824100000:70       | yes             |                                                                                               |
| `payment_records_provider_checkout_ref_idx`                                                    | partial index `(provider, provider_checkout_ref)`               | 20260824100000:81       | yes             |                                                                                               |
| `lazywait_catalog_items` description_en/ar, show_online, active                                | columns                                                         | 20260824120000:49       | yes             |                                                                                               |
| `product_variants`                                                                             | table, RLS on                                                   | 20260824120000:66, :100 | yes             | FK product_id on delete cascade; created without revoke all (F-DBM-17-006)                    |
| `product_variants_product_id_idx`                                                              | index                                                           | 20260824120000:83       | yes             |                                                                                               |
| `product_variants_lazywait_price_id_key`                                                       | partial unique index                                            | 20260824120000:89       | yes             | (F-DBM-17-004 on its comment)                                                                 |
| `set_product_variants_updated_at`                                                              | trigger BEFORE UPDATE                                           | 20260824120000:93-96    | yes             |                                                                                               |
| `product_variants_admin_write`                                                                 | policy ALL to authenticated, `is_admin()`                       | 20260824120000:104-107  | yes             |                                                                                               |
| `product_variants_select_public`                                                               | policy SELECT to anon, authenticated, `is_active or is_staff()` | 20260824120000:109-112  | no              | dropped and split by 20260930120000:46-56 (F-DBM-17-007)                                      |
| `select on product_variants` to anon, authenticated; `insert, update, delete` to authenticated | grants                                                          | 20260824120000:101-102  | partly          | anon writes revoked 20260919120000:198; truncate/trigger/references revoked 20260929120000:88 |
| `order_items.variant_id` (FK on delete set null), `variant_name_en`, `variant_name_ar`         | columns                                                         | 20260824120000:126-129  | yes             |                                                                                               |
| `order_items_variant_id_idx`                                                                   | index                                                           | 20260824120000:131      | yes             |                                                                                               |
| `select (variant_id, variant_name_en, variant_name_ar) on order_items` to authenticated        | column grant                                                    | 20260824120000:141      | yes             |                                                                                               |

No cron jobs, no `net.http_*` calls, no Vault reads and no `execute format` in
this package.

#### Money path

This package redefines `place_order`, `compute_order_snapshot` and
`insert_order_from_snapshot` (20260821170000). Each body was extracted and
diffed against the definer the header names; each differs by the note hunk
only. Three worked orders were recomputed by hand and executed; the arithmetic
is in `results/findings/DBM-17.md`. No comp branch exists in these definitions
(comp arrives in 20260826090000). The product-variant pricing these orders do
not use arrives in 20260824130000; between the two applies (06:10:46 to
06:15:02 UTC on 2026-08-25, `docs/MIGRATIONS.md:1715-1716`) a tiered product
would have been priced at its "from" price by this file's `place_order`.

<!-- source: notes/schema-state/DBM-18.md -->

### Schema state: DBM-18

Every object the four package files create, alter or grant on. Effective was
decided by grepping all of `supabase/migrations/` for
`function +(public\.)?(place_order|compute_order_snapshot|insert_order_from_snapshot|admin_list_orders_with_items) *\(`;
the package's own definitions were found first, as the known positive. ACLs,
security mode, `search_path` and `md5(prosrc)` were read on `audit_dbm_18_1`
(clone of `sma_chain_template`). The package files emit no `grant` or `revoke`,
and create no table, column, policy, trigger, index or cron job. Each
`create or replace` keeps the signature, so the ACL in force is the one set
earlier (place_order: `20260724200000`; the snapshot pair:
`20260712160000` / `20260712170000`).

| Kind     | Name                                                                                                                                                                                               | File:line          | Effective                                                                                                                                                                                    |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| function | `public.place_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)`, plpgsql, volatile, SECURITY DEFINER, `search_path=public`; tier resolution, refusal when no tier named       | 20260824130000:42  | no; later 20260826050000, 20260826070000, 20260826100000, 20260907120000, 20260908120000, 20260910120000, 20260918120000, 20260924120000 (effective). Clone ACL: service_role and owner only |
| function | `public.compute_order_snapshot(uuid, uuid, order_type, jsonb, uuid, text, integer)`, plpgsql, volatile, SECURITY DEFINER, `search_path=public`; tier carried in the snapshot                       | 20260824130000:408 | no; later 20260826060000, 20260826100000, 20260907120000, 20260908120000, 20260910120000, 20260924120000 (effective). Clone ACL: service_role and owner only                                 |
| function | `public.insert_order_from_snapshot(uuid, jsonb, text, text, uuid, text)`, plpgsql, volatile, SECURITY DEFINER, `search_path=public`; writes variant columns                                        | 20260824130000:625 | no; later 20260826100000, 20260921120000 (effective). Clone ACL: service_role and owner only                                                                                                 |
| function | `public.admin_list_orders_with_items(integer)`, plpgsql, `stable`, SECURITY DEFINER, `search_path=public`; gate `is_staff()` (admin or accountant, AAL2) before the read; projects variant columns | 20260824130000:735 | no; effective 20261006120000. Clone ACL: authenticated, service_role, owner                                                                                                                  |
| function | `public.place_order(...)`, cheapest-active-tier fallback in both passes                                                                                                                            | 20260826050000:26  | no (see above)                                                                                                                                                                               |
| function | `public.compute_order_snapshot(...)`, cheapest-active-tier fallback                                                                                                                                | 20260826060000:50  | no (see above)                                                                                                                                                                               |
| function | `public.place_order(...)`, write pass replays `v_lines`                                                                                                                                            | 20260826070000:62  | no (see above)                                                                                                                                                                               |

Writes made by these bodies (none on apply; all at call time): `orders`
insert; `order_items` insert (and, in 20260824130000 and 20260826050000, an
`update` of `unit_price`/`line_total`); `order_item_modifiers` insert;
`coupons.usage_count` increment (cash path guarded by `usage_limit`, snapshot
path unguarded by design, comment at 20260824130000:698-699); `profiles.loyalty_points`
update; `loyalty_transactions` `redeem` and `earn` rows (the earn-at-creation
behaviour is the audit finding 1.1 later fixed by 20260918120000 and
20260921120000); and, on the snapshot path, `orders.loyalty_points_redeemed`
corrected only when the clamp leaves a positive value (F-DBM-18-001).

Columns read that must exist: `product_variants.{id, product_id, is_active, price, sort_order, name_en, name_ar}`,
`order_items.{variant_id, variant_name_en, variant_name_ar}` (created by
20260824120000). All resolved: every package definition was applied to a clone
and called.

#### Fingerprints, recomputed

`md5(prosrc)` after applying each file on `audit_dbm_18_2`:

| After file     | place_order             | compute_order_snapshot  | insert_order_from_snapshot | admin_list_orders_with_items |
| -------------- | ----------------------- | ----------------------- | -------------------------- | ---------------------------- |
| 20260824130000 | `dcd117de2c3a` (15,287) | `a37ee8931406` (8,631)  | `60b753bc57ef` (4,617)     | `4d2b5d10d9d8` (2,454)       |
| 20260826050000 | `080be48e5588` (16,915) | unchanged               | unchanged                  | unchanged                    |
| 20260826060000 | unchanged               | `f99ed9f7c3bb` (10,229) | unchanged                  | unchanged                    |
| 20260826070000 | `8bcc3354ac57` (17,937) | unchanged               | unchanged                  | unchanged                    |

All match the records: `docs/MIGRATIONS.md:4711-4714` (first row),
`20260826060000:43` and `docs/MIGRATIONS.md:4980` (`a37ee893…`, 8,631),
`20260826070000:55` and `docs/MIGRATIONS.md:4883` (`080be48e…`, 16,915),
`docs/MIGRATIONS.md:5111-5112` and `20260826100000:50-52` (`f99ed9f7…`,
`8bcc3354…`, `60b753bc…`). The `skel` fingerprint for 20260824130000
(definition at `docs/MIGRATIONS.md:1628-1633`) recomputes to `bbe1a916bc9a`
over 22,947 normalised chars, matching ledger row 60. Rows 61-63 record no
`skel`. File sha256 prefixes: `9a4d4401fce5`, `96c949e523a3`, `462aff3b5f70`,
`20e157d60654` (none recorded in the documents, searched by prefix; known
positive: the `prosrc` hashes above were found by the same search).

Header claims checked by diff (comments excluded):

- 20260824130000:21-24 "copied VERBATIM ... with only the tier edits": each of
  the four bodies differs from its 20260821170000 pre-image only in tier lines.
- 20260826050000:18-20: only the two fallback blocks differ from 20260824130000.
- 20260826060000:40-43: one hunk (the refusal replaced by the fallback).
- 20260826070000:47-52: no refusal, validation or arithmetic changed; pass 2's
  three re-queries and the insert-then-update are replaced by the `v_lines`
  replay. Its trigger claim (lines 38-43) holds on the clone:
  `trg_enforce_order_item_note` is the only BEFORE trigger on `order_items`;
  `validate_new_order_item_modifiers_on_item` and `..._on_modifier` are
  constraint triggers, AFTER INSERT, DEFERRABLE INITIALLY DEFERRED.

#### Worked orders (money path)

Fixture on both clones: branch fee 15.00, delivery minimum 30.00, VAT 15%,
loyalty on, 1 point per riyal earned, 0.10 SAR per point, minimum 100 points to
redeem; customer balance 500. Product "Wings" (`products.price` 20.00) with
tiers Small 20.00 (sort 1) and Large 28.50 (sort 2); option "Hot" +3.25.
Product "Fries" 9.99, no tiers. Coupon `SAVE10`: 10%, cap 50.

**A, pickup**: 2 × (Large 28.50 + Hot 3.25) = 2 × 31.75 = 63.50; 1 × Fries
9.99. Subtotal 73.49, fee 0, total 73.49. VAT = round(73.49 − 73.49 / 1.15) =
round(73.49 − 63.9043) = 9.59. Earned floor(73.49 × 1) = 73.

**B, delivery**: 2 × Small 20.00 = 40.00 (≥ 30.00 minimum); fee 15.00; total
55.00. VAT = round(55.00 − 47.8261) = 7.17. Earned 55. The same cart with no
`variant_id` (B-no-tier): refused by 20260824130000 in both functions
("Please choose an option"); refused by `compute_order_snapshot` after
20260826050000 (which fixed only `place_order`); priced at Small 20.00 by
`place_order` after 20260826050000 and by both after 20260826060000, with the
line recording tier "Small".

**C, pickup, coupon and loyalty** (no comp member: the comp path does not exist
until 20260826100000, so it is not applicable to these definitions): 1 × (Large
28.50 + Hot 3.25) = 31.75; 2 × Fries = 19.98. Subtotal 51.73. Coupon 10% =
round(5.173) = 5.17. Pre-loyalty 46.56. Requested 150 points: least(150, 500,
floor(46.56 / 0.10) = 465) = 150 ≥ 100, discount round(150 × 0.10) = 15.00.
Total 51.73 − 5.17 − 15.00 = 31.56. VAT = round(31.56 − 27.4435) = 4.12. Earned
floor(31.56) = 31. Balance 500 − 150 + 31 = 381; ledger `redeem −150` with
balance_after 381 − 31 = 350, `earn +31` with balance_after 381. Coupon
`usage_count` 0 → 1.

Executed results, identical on every package state where the cart is accepted
(after 20260824130000, 20260826050000 and 20260826070000):

| Order | Function                                               | subtotal | fee   | coupon | loyalty | VAT  | total | earned | redeemed |
| ----- | ------------------------------------------------------ | -------- | ----- | ------ | ------- | ---- | ----- | ------ | -------- |
| A     | place_order, compute_order_snapshot                    | 73.49    | 0.00  | 0.00   | 0.00    | 9.59 | 73.49 | 73     | 0        |
| B     | place_order, compute_order_snapshot                    | 40.00    | 15.00 | 0.00   | 0.00    | 7.17 | 55.00 | 55     | 0        |
| C     | place_order, compute_order_snapshot                    | 51.73    | 0.00  | 5.17   | 15.00   | 4.12 | 31.56 | 31     | 150      |
| C     | insert_order_from_snapshot (from C's snapshot, `paid`) | 51.73    | 0.00  | 5.17   | 15.00   | 4.12 | 31.56 | 31     | 150      |

Line rows for A: Wings / Large, unit 31.75, qty 2, line 63.50; Fries, 9.99, 1,
9.99. For C via the snapshot: Large 31.75 × 1; Fries 9.99 × 2 = 19.98. Balance
after C on either path: 381, ledger rows as computed. All match the hand
arithmetic.

The shortfall case (F-DBM-18-001) was run on the effective definitions, not
these: snapshot C-like order with 150 points priced at 42.00 / 15.00 discount,
cash order spending 500, then the snapshot written: discount 15.00 kept,
0 points debited, order still says 150 redeemed; cancellation restores 150.

<!-- source: notes/schema-state/DBM-19.md -->

### Schema state: DBM-19

Every object the three package files create, alter, drop or grant on.
Effective was decided by grepping all of `supabase/migrations/` for
`function public.<name>(` and for each index, policy and table name; the
package's own definitions were found first, as the known positive. ACLs,
security mode, `search_path` and `md5(prosrc)` were read on two clones of
`sma_chain_template`: `audit_dbm_19_2` (the whole chain, effective state) and
`audit_dbm_19_1` (the chain with `20260826100000` re-applied on top, to run the
superseded money-path bodies as they were). Both were dropped afterwards.

#### 20260826080000_import_lazywait_addon_groups.sql

| Kind                   | Name                                                                                                                   | File:line | Effective                                                                                                                                        |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| unique index (partial) | `modifier_groups_lazywait_group_id_key` on `modifier_groups(lazywait_group_id) where not null`                         | :78       | yes (no later definition; present on the clone)                                                                                                  |
| unique index (partial) | `modifiers_group_lazywait_addon_key` on `modifiers(group_id, lazywait_addon_id) where not null`                        | :82       | yes                                                                                                                                              |
| function               | `public.import_lazywait_addon_groups()`, plpgsql, volatile, SECURITY DEFINER, `search_path=public`, no gate of its own | :86       | yes (only definition). Clone ACL: service_role and owner only                                                                                    |
| revoke                 | `all on function import_lazywait_addon_groups() from public, anon, authenticated`                                      | :275      | yes                                                                                                                                              |
| function               | `public.import_lazywait_catalog()`, plpgsql, SECURITY DEFINER, `search_path=public`, gate `is_admin()` first           | :295      | yes (earlier 20260709130000, 20260824120000). Clone ACL: authenticated, service_role, owner (ACL kept from earlier files by `create or replace`) |

Writes made at call time (none on apply): `modifier_groups` insert/update,
`modifiers` insert/update/deactivate, `product_modifier_groups` insert and
delete (Lazywait-owned groups only, guarded on the cache holding an item),
plus everything `import_lazywait_catalog` already wrote (categories, products,
variants, branches, and the deactivation passes).

Fingerprints recomputed from the file (text between the `$$` delimiters) and
read back from the clone: `import_lazywait_addon_groups` `ed5e10237e45` (8,109
chars), `import_lazywait_catalog` `8ccdc8cf8230` (14,816); both match
`docs/MIGRATIONS.md:1720`. The pre-image claim at :284 (`58d2b732f11c`, 14,387
chars, from 20260824120000) recomputes to the same value; a diff of the two
bodies shows only the `v_addons` declaration, the call and the `addons` key.

#### 20260826090000_comp_members.sql

| Kind            | Name                                                                                                                          | File:line  | Effective                                                                                                                                     |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| table           | `public.comp_members` (PK `profile_id` → `profiles` on delete cascade; `added_by` → `auth.users` set null; note length check) | :34        | altered by 20260827100000 (new `id` PK, `phone_e164`, `profile_id` nullable, identity and phone checks), 20261017120000 (index on `added_by`) |
| index (partial) | `comp_members_active_idx` on `(profile_id) where is_active`                                                                   | :44        | yes, still present; redundant with `comp_members_profile_uidx` (20260827100000) and, before that, with the PK                                 |
| trigger         | `set_comp_members_updated_at` BEFORE UPDATE → `set_updated_at()`                                                              | :47-50     | yes                                                                                                                                           |
| RLS             | enabled on `comp_members`                                                                                                     | :52        | yes                                                                                                                                           |
| revoke          | `all on comp_members from public, anon, authenticated`                                                                        | :53        | yes (clone: no table grant to either client role)                                                                                             |
| column grant    | `select (profile_id, is_active) on comp_members to authenticated`                                                             | :67        | yes (clone: exactly those two columns)                                                                                                        |
| policy          | `comp_members_read_own`, SELECT, authenticated, `profile_id = auth.uid() or is_admin()`                                       | :72-76     | yes                                                                                                                                           |
| table           | `public.comp_member_audit` (identity PK, FKs set null, `was_active <> now_active`, reason 3-500)                              | :91        | altered by 20260827100000 (`target_phone`), 20260919120000 / 20260827110000 (erasure updates), 20261002120000 (FK set null review)            |
| index           | `comp_member_audit_target_idx`, `comp_member_audit_actor_idx`                                                                 | :103, :105 | yes                                                                                                                                           |
| RLS             | enabled on `comp_member_audit`                                                                                                | :108       | yes                                                                                                                                           |
| revoke / grant  | revoke all from public, anon, authenticated; grant select to authenticated                                                    | :109-110   | yes                                                                                                                                           |
| policy          | `comp_member_audit_admin_read`, SELECT, authenticated, `is_admin()`                                                           | :112-116   | yes                                                                                                                                           |
| column          | `orders.is_comped boolean not null default false`                                                                             | :125-126   | yes; no column grant until 20260922120000 (F-DBM-19-001)                                                                                      |
| column          | `orders.comp_discount_amount numeric(10,2) not null default 0 check (>= 0)`                                                   | :127-129   | yes; same                                                                                                                                     |
| index (partial) | `orders_comped_idx` on `orders(created_at desc) where is_comped`                                                              | :131       | yes (listed as kept by 20260902120000:62)                                                                                                     |
| function        | `public.admin_set_comp_member(uuid, boolean, text)`, SECURITY DEFINER, gate `is_admin()` first                                | :140       | no; dropped and replaced by the 4-argument version in 20260827100000:277-279                                                                  |
| revoke / grant  | execute: revoke from public, anon; grant to authenticated                                                                     | :205-206   | no (signature dropped)                                                                                                                        |
| function        | `public.admin_list_comp_members()`, SECURITY DEFINER, gate first                                                              | :211       | no; dropped and recreated by 20260827100000:419-421                                                                                           |
| revoke / grant  | :237-238                                                                                                                      |            | no                                                                                                                                            |
| function        | `public.admin_list_comp_member_audit(integer)`, SECURITY DEFINER, gate first, limit clamped 1-500                             | :240       | no; 20260827100000:454-456                                                                                                                    |
| revoke / grant  | :268-269                                                                                                                      |            | no                                                                                                                                            |

Fingerprints from the file: `admin_set_comp_member` `e8c329d99d36` (2,138),
`admin_list_comp_members` `030c6f416fd9` (409), `admin_list_comp_member_audit`
`5c07f2d3e3dc` (484). The documents record none for these functions
(searched `docs/MIGRATIONS.md` for each prefix; known positive: the
`ed5e10237e45` prefix above is found by the same search).

Access measured on `audit_dbm_19_2` as `authenticated` with a comped customer:
own row visible (1 of 2), `select note` raises `42501`, `update` raises
`42501`, `comp_member_audit` returns 0 rows, the effective
`admin_set_comp_member` raises `Only admins may change comped membership`;
as `anon`, any select on `comp_members` raises `42501`.

#### 20260826100000_comp_order_totals.sql

| Kind     | Name                                                                                                                                                | File:line | Effective                                                                                                                                                                             |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| function | `public.place_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)`, SECURITY DEFINER, `search_path=public`; comp resolved at :137 | :55       | no; later 20260907120000, 20260908120000, 20260910120000, 20260918120000, 20260924120000 (effective, comp block unchanged in substance at 20260924120000:196, :433, :458, :477, :544) |
| function | `public.compute_order_snapshot(uuid, uuid, order_type, jsonb, uuid, text, integer)`, SECURITY DEFINER                                               | :507      | no; effective 20260924120000 (comp at :721, :906, :931, :946, :1007)                                                                                                                  |
| function | `public.insert_order_from_snapshot(uuid, jsonb, text, text, uuid, text)`, SECURITY DEFINER                                                          | :770      | no; effective 20260921120000 (comp columns at :144, :163)                                                                                                                             |

No grant or revoke: each `create or replace` keeps the signature, so the ACL
in force is the earlier one (clone after re-apply: service_role and owner
only, for all three).

Fingerprints: after re-applying the file on `audit_dbm_19_1`, `place_order`
`b3d00f382d44` (20,186), `compute_order_snapshot` `e98d309a9b3a` (11,372),
`insert_order_from_snapshot` `da8c457bade0` (4,911); all three match
`docs/MIGRATIONS.md:1722`, and the last matches `docs/MIGRATIONS.md:749`. The
header's pre-images (:50-52) recompute from 20260826070000, 20260826060000 and
20260824130000 to `8bcc3354ac57`, `f99ed9f7c3bb`, `60b753bc57ef` with the
stated lengths. A body diff against each pre-image shows only the comp edits
listed in the header (:21-29) plus comments: the comp declarations and lookup,
the `not v_is_comp` guard on the coupon and loyalty blocks, the zeroing before
VAT, `paid_at` and the `paid` case in `place_order`, and the two new columns.

File sha256 prefixes: `aba32e8b9b55` (080000), `53509e5d0eab` (090000),
`824153cf6a53` (100000). The ledger rows 64-66 record none (`—`).

#### Worked orders (money path, superseded definitions of 20260826100000)

Fixture on `audit_dbm_19_1`: branch fee 15.00, delivery minimum 30.00, VAT
15%, loyalty on, 1 point per riyal, 0.10 SAR per point, minimum 100 points;
customer C balance 500 (not comped); customer K balance 500, comped
(`comp_members` row, active). Product "Wings" with tiers Small 20.00 and Large
28.50, option "Hot" +3.25; "Fries" 9.99 untiered. Coupon `SAVE10` 10%, cap 50.

**A, pickup, C**: 2 × (28.50 + 3.25) = 63.50; + 9.99 = 73.49. Fee 0. VAT =
round(73.49 − 73.49 / 1.15) = round(73.49 − 63.9043) = 9.59. Earned
floor(73.49) = 73. Executed: subtotal 73.49, VAT 9.59, total 73.49, `pending`,
not comped, earned 73. Snapshot: same.

**B, delivery, C**: 2 × 20.00 = 40.00 ≥ 30.00; fee 15.00; total 55.00. VAT =
round(55.00 − 47.8261) = 7.17. Earned 55. Executed: identical, both functions.

**C, pickup, coupon and loyalty, C (no comp)**: 31.75 + 2 × 9.99 = 51.73.
Coupon 10% = 5.17. Pre-loyalty 46.56. Points least(150, 500, 465) = 150 ≥ 100 →
15.00. Total 31.56. VAT = round(31.56 − 27.4435) = 4.12. Earned 31. Balance 500
− 150 + 31 = 381. Executed: identical on `place_order`, the snapshot, and
`insert_order_from_snapshot` from that snapshot (balance 381 on both paths).

**Ck, delivery, coupon, loyalty and comp, K**: the same cart, delivery.
Subtotal 51.73 ≥ 30.00 (minimum still applies). Coupon skipped → 0.00. Loyalty
skipped → 0 points, 0.00. Pre-comp total 51.73 + 15.00 = 66.73 →
`comp_discount_amount` 66.73, total 0.00. VAT = round(0 − 0 / 1.15) = 0.00.
Earned floor(0) = 0. Executed on `place_order` (method cash): subtotal 51.73,
fee 15.00, discount 0.00, loyalty 0.00, VAT 0.00, total 0.00, `paid`,
`paid_at` set, `coupon_code` null, `is_comped` true, comp 66.73, earned 0,
redeemed 0, `lazywait_sync_state` `pending` (goes to the POS, not
`awaiting_payment`). K's balance stays 500, `SAVE10.usage_count` stays 0, no
ledger row. Snapshot: same figures, `is_comped` true, comp 66.73, coupon null.
`insert_order_from_snapshot(..., 'online', 'paid')` from that snapshot writes
the same row and leaves the balance at 500.

Further cases executed: K with an invalid coupon string → accepted, total
0.00, no error (the coupon block is skipped entirely); K delivering 1 × Fries
(9.99) → refused, "below the branch delivery minimum of 30.00". All results
matched the hand arithmetic.

<!-- source: notes/schema-state/DBM-20.md -->

### Schema state: DBM-20

Effective = no later `create or replace` / `drop` of the same object in
`supabase/migrations/*.sql`. I checked by grepping
`function public.<name>(` across all migrations; the pattern was validated on
known positives (it finds the 20260712160000 and 20260712170000 definitions of
`begin_checkout_session`). Grants were measured on a full-chain clone with
`has_function_privilege`.

#### Functions

| Object                                                                                     | Kind                                           | Defined at                                      | Effective | Later definitions                                         | EXECUTE (anon / authenticated), measured                                                            |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------- | ----------------------------------------------- | --------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `public.begin_checkout_session(uuid, order_type, jsonb, uuid, text, text, integer, uuid)`  | function, SECURITY DEFINER, search_path=public | 20260826110000:44                               | yes       | none                                                      | no / yes (grant from 20260712170000:209-210, kept by create or replace)                             |
| `public.admin_search_role_candidates(text, integer)`                                       | function, STABLE, SECURITY DEFINER             | 20260827090000:41; revoke :116; grant :118      | yes       | none                                                      | no / yes                                                                                            |
| `public.claim_comp_membership(uuid, text)`                                                 | function, SECURITY DEFINER                     | 20260827100000:147; revoke :181                 | yes       | none (called from 20261005120000:260)                     | no / no                                                                                             |
| `public.handle_new_user()`                                                                 | trigger function, SECURITY DEFINER             | 20260827100000:189                              | no        | 20261005120000:231                                        | yes / yes (trigger-only function; a direct call raises; grant never revoked in any migration, info) |
| `public.handle_auth_user_phone_confirmed()`                                                | trigger function, SECURITY DEFINER             | 20260827100000:216                              | yes       | none                                                      | no / no (20260714130000:38)                                                                         |
| `public.mark_phone_verified(uuid, text)`                                                   | function, SECURITY DEFINER                     | 20260827100000:254                              | yes       | none                                                      | no / no (service_role only, 20260710140000:257-258)                                                 |
| `public.admin_set_comp_member(uuid, boolean, text)`                                        | dropped                                        | 20260827100000:277                              | n/a       | n/a                                                       | n/a                                                                                                 |
| `public.admin_set_comp_member(uuid, boolean, text, text)`                                  | function, SECURITY DEFINER                     | 20260827100000:279; revoke :413; grant :414     | yes       | none                                                      | no / yes; 1 overload                                                                                |
| `public.admin_list_comp_members()`                                                         | function, SECURITY DEFINER, returns table      | drop :419; create :421; revoke :451; grant :452 | yes       | none                                                      | no / yes                                                                                            |
| `public.admin_list_comp_member_audit(integer)`                                             | function, SECURITY DEFINER, returns table      | drop :454; create :456; revoke :485; grant :486 | yes       | none                                                      | no / yes                                                                                            |
| `public.anonymize_account_data(uuid)`                                                      | function, SECURITY DEFINER                     | 20260827110000:26                               | no        | 20260919120000:27 (keeps the comp statements)             | no / no                                                                                             |
| `public.set_lazywait_initial_sync()`                                                       | trigger function, invoker                      | 20260827120000:48; comment :68                  | yes       | none                                                      | no / no (20260714130000:41)                                                                         |
| `public.lazywait_requeue_eligibility(text,text,timestamptz,integer,timestamptz,text)`      | dropped                                        | 20260827120000:105                              | n/a       | n/a                                                       | n/a                                                                                                 |
| `public.lazywait_requeue_eligibility(text,text,timestamptz,integer,timestamptz,text,text)` | function, SQL, STABLE, invoker                 | 20260827120000:107; revoke :136; grant :138     | yes       | none                                                      | no / yes (pure; reads no table)                                                                     |
| `public.requeue_lazywait_order(uuid)`                                                      | function, SECURITY DEFINER                     | 20260827120000:142                              | no        | 20261015120000:253                                        | no / yes                                                                                            |
| `public.confirm_order_payment(uuid, text, text, numeric, jsonb)`                           | function, SECURITY DEFINER                     | 20260827120000:207                              | no        | 20261003120000:2170                                       | no / no (service_role only)                                                                         |
| `public.order_integrity_watchdog()`                                                        | function, SECURITY DEFINER                     | 20260827130000:36                               | no        | 20260831120000:50, 20261013120000:290, 20261016120000:449 | no / no                                                                                             |
| `public.reorder_categories(uuid[])`                                                        | function, SECURITY DEFINER                     | 20260827150000:46; revoke :79; grant :80        | yes       | none                                                      | no / yes                                                                                            |
| `public.reorder_products(uuid, uuid[])`                                                    | function, SECURITY DEFINER                     | 20260827150000:91; revoke :166; grant :167      | yes       | none                                                      | no / yes                                                                                            |

All the SECURITY DEFINER functions above pin `search_path = public`. Every
admin RPC calls `public.is_admin()` (role and AAL2) as its first statement.

#### Tables, columns, indexes, constraints (20260827100000)

| Object                                                    | Kind                  | Line    | Notes                                                                                                              |
| --------------------------------------------------------- | --------------------- | ------- | ------------------------------------------------------------------------------------------------------------------ |
| `comp_members.phone_e164`                                 | column add            | 58-59   | not in the column-scoped customer grant (measured: authenticated SELECT on `profile_id`, `is_active` only)         |
| `comp_members.id`                                         | identity column add   | 65-66   | backfills existing rows                                                                                            |
| `comp_members` backfill of `phone_e164`                   | data write            | 70-75   | writes normalized phone from `profiles`                                                                            |
| `comp_members_pkey`                                       | drop + re-add on `id` | 77-88   | re-apply was tested in a rolled-back transaction on the clone and succeeded                                        |
| `comp_members.profile_id`                                 | drop not null         | 87      |                                                                                                                    |
| `comp_members_profile_uidx`                               | partial unique index  | 92      | keeps `place_order`'s `select ... where profile_id = v_customer` to at most one row                                |
| `comp_members_phone_uidx`                                 | partial unique index  | 94      |                                                                                                                    |
| `comp_members_unclaimed_idx`                              | partial index         | 98      |                                                                                                                    |
| `comp_members_identity_ck`, `comp_members_phone_shape_ck` | check constraints     | 101-122 | guarded by `if not exists`                                                                                         |
| `comp_member_audit.target_phone`                          | column add            | 134-135 | inherits table-level SELECT for authenticated; RLS policy `comp_member_audit_admin_read` limits it to `is_admin()` |
| `comp_member_audit_phone_idx`                             | partial index         | 137     |                                                                                                                    |

RLS on both tables comes from 20260826090000 and is unchanged. Measured
policies: `comp_members_read_own` (SELECT, authenticated,
`profile_id = auth.uid() or is_admin()`), and `comp_member_audit_admin_read`
(SELECT, authenticated, `is_admin()`). There is no INSERT, UPDATE or DELETE
policy, so writes go only through the definer RPCs.

#### Storage (20260827140000)

| Object                                                | Kind                                         | Line  | Effective                                                                    |
| ----------------------------------------------------- | -------------------------------------------- | ----- | ---------------------------------------------------------------------------- |
| bucket `product-images` (public, 5 MB, jpeg/png/webp) | `storage.buckets` upsert                     | 28-34 | yes                                                                          |
| `product_images_admin_insert`                         | policy INSERT to authenticated, `is_admin()` | 47-50 | yes                                                                          |
| `product_images_admin_update`                         | policy UPDATE to authenticated, `is_admin()` | 52-56 | yes                                                                          |
| `product_images_admin_delete`                         | policy DELETE to authenticated, `is_admin()` | 58-61 | yes; needs `product_images_admin_delete_select` (20261005120000:366) to work |

No other policy on `storage.objects` mentions this bucket except the later
delete-scoped SELECT policy (grep of `on storage.objects` across all
migrations).

#### Data writes performed by these migrations

Only 20260827100000:70-75 (the `phone_e164` backfill) and 20260827140000:28-34
(the bucket row). The rest define objects only.

#### Money path: worked orders (begin_checkout_session, effective)

Inputs from the clone's seed: product 001 at 32.00; branch 001 delivery fee
15.00 and minimum 40.00; coupon SEEDPCT15 = 15 %; `discount_per_point` 0.10;
`vat_percentage` 15, VAT-inclusive (`vat = round(total - total/1.15, 2)`, from
20260924120000:950); `loyalty_pickup_only` true. I predicted each figure by hand
and then ran it in a rolled-back transaction.

1. Pickup, 2 x 32.00, non-comp. Subtotal 64.00, fee 0, total 64.00. VAT
   64 - 55.6522 = 8.3478, so 8.35. Run: `pending_payment|64.00|0.00|0.00|0.00|8.35|64.00`. Match.
2. Delivery, 2 x 32.00 (64 is at least 40), 100 points requested, non-comp.
   Fee 15.00, total 79.00, loyalty refused (pickup-only). VAT
   79 - 68.6957 = 10.3043, so 10.30. Run: `64.00|15.00|0.00|0.00|10.30|79.00`. Match.
3. Pickup, 2 x 32.00, SEEDPCT15 plus 100 points, non-comp. Coupon
   64 x 0.15 = 9.60; pre-loyalty 54.40; points used = least(100, 500,
   floor(54.40/0.10) = 544) = 100, so 10.00. Total 64 - 9.60 - 10.00 = 44.40.
   VAT 44.40 - 38.6087 = 5.7913, so 5.79. Run: `64.00|0.00|9.60|10.00|5.79|44.40`. Match.
4. Comp member, pickup, 2 x 32.00, SEEDPCT15 plus 100 points. The coupon and
   the points are skipped for a comped customer; comp amount 64.00; total 0,
   VAT 0. The zero-total branch settles it. Run: session `consumed`; order
   total 0.00, `comp_discount_amount` 64.00, `is_comped` t, online/paid,
   `lazywait_sync_state` pending, `paid_at` set, coupon null. Points still 500,
   0 loyalty rows. Match.
5. Comp member, delivery, 2 x 32.00. Comp 64 + 15 = 79.00; total 0. Run:
   `delivery_fee` 15.00, `comp_discount_amount` 79.00, total 0.00, pending for
   the POS. Match.

Two further runs: a two-connection race on one key (one session, one order;
F-DBM-20-010), and a cash `place_order` followed by a zero-total session on the
same key (F-DBM-20-001).

<!-- source: notes/schema-state/DBM-21.md -->

### Schema state: DBM-21

Every object the four files create, alter, drop or grant on. For each one,
"Effective" says whether this file holds the last definition, found by grepping
all of `supabase/migrations/*.sql` for later definitions.

| Kind               | Name                                                                                                                   | File:line                                                               | Effective here?                                                                                                                                                               |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| function (sql)     | `public.customer_order_state(text,text,text,text,text,text,timestamptz,timestamptz,integer,text)`                      | 20260828090000_customer_order_state_inflight.sql:55                     | **Yes.** Only 20260724120000 and this file define it. Later files only call it (20260813143000:159,181; 20261012120000:199,213,235).                                          |
| revoke             | EXECUTE on `customer_order_state` from public, anon                                                                    | 20260828090000:141                                                      | Yes (measured on clone: anon false).                                                                                                                                          |
| grant              | EXECUTE on `customer_order_state` to authenticated, service_role                                                       | 20260828090000:142                                                      | Yes (measured: authenticated true, service_role true).                                                                                                                        |
| function (plpgsql) | `public.order_integrity_watchdog()`, SECURITY DEFINER                                                                  | 20260831120000_watchdog_cash_order_coverage.sql:50                      | **No.** Redefined by 20261013120000_payment_refund_visibility.sql and 20261016120000_refund_retry_backoff.sql (effective). R12/R13 survive in both (:627/:651 and :786/:810). |
| grant (inherited)  | EXECUTE on `order_integrity_watchdog()`: service_role only                                                             | 20260721170000_order_integrity_watchdog.sql:672-673 (not restated here) | Unchanged by CREATE OR REPLACE; measured: anon false, authenticated false.                                                                                                    |
| writes (in body)   | `order_integrity_runs`, `_det` (temp), `_resolved` (temp), `order_integrity_incidents`, `order_integrity_alert_outbox` | 20260831120000:73,78,169-413,444,461,473,493,514,527,542                | Body superseded; same statements carried forward.                                                                                                                             |
| table              | `public.otp_send_reservations` (id, phone_e164, channel, purpose, created_at)                                          | 20260831130000_otp_login_rate_limit.sql:73-79                           | Yes. No later `alter table`. Later swept by `purge_expired_otp_records` (20260911120000:86).                                                                                  |
| index              | `otp_send_reservations_phone_idx` (phone_e164, created_at desc)                                                        | 20260831130000:82-83                                                    | Yes.                                                                                                                                                                          |
| RLS                | enable on `otp_send_reservations`; zero policies                                                                       | 20260831130000:85                                                       | Yes (measured: relrowsecurity true, 0 policies).                                                                                                                              |
| revoke             | ALL on `otp_send_reservations` from public, anon, authenticated                                                        | 20260831130000:88                                                       | Yes (measured: grantees only the owner and service_role; anon select raises permission denied).                                                                               |
| comment            | on table `otp_send_reservations`                                                                                       | 20260831130000:90-93                                                    | Yes.                                                                                                                                                                          |
| function (plpgsql) | `public.otp_reserve_send(text,text,int,int,int)`, SECURITY DEFINER, search_path pinned                                 | 20260831130000:98                                                       | Yes (only definition).                                                                                                                                                        |
| revoke / grant     | EXECUTE on `otp_reserve_send`: revoked from public, anon, authenticated; granted to service_role                       | 20260831130000:149-150                                                  | Yes (measured).                                                                                                                                                               |
| function (plpgsql) | `public.otp_release_send(uuid)`, SECURITY DEFINER, search_path pinned                                                  | 20260831130000:155                                                      | Yes (only definition).                                                                                                                                                        |
| revoke / grant     | EXECUTE on `otp_release_send`: same pattern                                                                            | 20260831130000:163-164                                                  | Yes (measured).                                                                                                                                                               |
| function (plpgsql) | `public.otp_begin_send(text,text,text,text,text,timestamptz,int,int,int,int,text,text,text)`, SECURITY DEFINER         | 20260831130000:173                                                      | **Yes.** Defined in 20260710140000:156 and here only. One overload.                                                                                                           |
| revoke / grant     | EXECUTE on `otp_begin_send`: same pattern                                                                              | 20260831130000:230-231                                                  | Yes (measured).                                                                                                                                                               |
| drop index         | `public.orders_lazywait_deadline_queue_idx`                                                                            | 20260902120000_orders_index_cleanup.sql:88                              | Yes. Created at 20260721120000:1126; never recreated.                                                                                                                         |
| drop index         | `public.orders_sync_queue_idx`                                                                                         | 20260902120000:90                                                       | Yes. Created at 20260707121200:31; never recreated.                                                                                                                           |

#### Money path

None of the four files defines or redefines `place_order`,
`compute_order_snapshot`, `insert_order_from_snapshot`, `place_customer_order`,
`validate_coupon`, loyalty, comp or refund logic. The §5.2 worked orders
(pickup, delivery, coupon + loyalty + comp) therefore have no definition here to
be recomputed against. `customer_order_state` uses payment status only to pick
the copy, and computes no amount.

#### Measured fingerprints (local chain clone)

- `customer_order_state`: md5(prosrc) `9df6a6b87088`, md5(pg_get_functiondef) `d78a89da107e`.
- `otp_begin_send`: md5(pg_get_functiondef) `7d7625fe4894`, which matches docs/MIGRATIONS.md row 77's "→" value.
- `customer_manual_pos_resend_eligibility`: md5(pg_get_functiondef) `98a197ab4687`, which matches row 75.
- `order_integrity_watchdog` (effective, later file): md5(pg_get_functiondef) `c32dcbef7e34`.
- File skel (§4 transform): row 75 does not reproduce (see F-DBM-21-001); rows 76, 77 and 78 do.

<!-- source: notes/schema-state/DBM-22.md -->

### Schema state: DBM-22

Every object the three files create, alter, drop or grant on. "Effective" says
whether this file holds the last definition, found by grepping all of
`supabase/migrations/*.sql` (for functions, `grep -ln "function public.<name>("`;
for tables, `alter table public.<name>` and the constraint names). Grants were
measured on a clone of `sma_chain_template` (`pg_proc.proacl`).

#### 20260903120000_operations_alert_email_dispatch.sql

| Kind               | Name                                                                                                                                                                | Line    | Effective here?                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| column             | `operations_alert_settings.dispatch_language` text not null default `'en'`                                                                                          | 98      | Yes. No later `alter table public.operations_alert_settings` in any migration.                                                             |
| column             | `operations_alert_settings.dispatch_min_severity` text not null default `'critical'`                                                                                | 99      | Yes.                                                                                                                                       |
| check constraint   | `operations_alert_settings_dispatch_language` (`en`,`ar`)                                                                                                           | 106-108 | Yes.                                                                                                                                       |
| check constraint   | `operations_alert_settings_dispatch_min_severity` (`warning`,`critical`)                                                                                            | 113-115 | Yes.                                                                                                                                       |
| comment            | on the two settings columns                                                                                                                                         | 119-122 | Yes.                                                                                                                                       |
| column             | `operations_alert_outbox.claim_token` uuid, `claimed_at` timestamptz, `last_error_safe` text                                                                        | 125-128 | Yes. No later `alter table public.operations_alert_outbox`.                                                                                |
| comment            | on `last_error_safe`, `claim_token`                                                                                                                                 | 130-134 | Yes.                                                                                                                                       |
| do block (assert)  | `operations_alert_outbox_status_check` exists                                                                                                                       | 148-155 | Apply-time only.                                                                                                                           |
| check constraint   | `operations_alert_outbox_status_check` dropped and re-added with `processing`                                                                                       | 157-161 | Yes. Not mentioned in any later migration.                                                                                                 |
| drop constraint    | `operations_alert_outbox_v1_dormancy` (from 20260723090000:1019)                                                                                                    | 165-166 | Yes; verified absent on the chain by the file's own block.                                                                                 |
| check constraint   | `operations_alert_outbox_v2_dispatch`                                                                                                                               | 167-175 | Yes.                                                                                                                                       |
| index              | `operations_alert_outbox_email_pending_idx` on (created_at) where email and pending/processing                                                                      | 178-180 | Yes. Does not cover the claim's `failed` branch (F-DBM-22-005).                                                                            |
| function (plpgsql) | `public.operations_alerts_outbox_for_event(uuid,text,text,text,text)`, INVOKER, search_path pinned                                                                  | 183     | **No.** Redefined by 20260913120000_alert_recovery_email_pairing.sql. EXECUTE service_role only (20260723090000:1534-1537, measured).      |
| function (plpgsql) | `public.operations_digest_generate(timestamptz)`, DEFINER, search_path pinned                                                                                       | 268     | **Yes.** Only 20260723090000 and this file. EXECUTE service_role only (20260723090000:2305-2307, measured).                                |
| function (plpgsql) | `public.operations_alert_settings_update(jsonb)`, DEFINER, gate `is_admin()` first                                                                                  | 442     | **Yes.** EXECUTE authenticated + service_role, anon revoked (20260723090000:2767-2768; measured: anon permission denied, non-admin 42501). |
| function (sql)     | `public.operations_alerts_dispatch_recipients()`, DEFINER, stable                                                                                                   | 599     | Yes (only definition). Returns admin profile emails; role only, not AAL2.                                                                  |
| function (plpgsql) | `public.claim_operations_alert_emails(uuid,int,int,int)`, DEFINER                                                                                                   | 621     | Yes. `for update skip locked`, lease 10 min, cap 5 (F-DBM-22-001, -002).                                                                   |
| function (plpgsql) | `public.finalize_operations_alert_email(uuid,uuid,text,text)`, DEFINER                                                                                              | 700     | Yes. Fenced on token and `processing`.                                                                                                     |
| function (plpgsql) | `public.release_operations_alert_email(uuid,uuid)`, DEFINER                                                                                                         | 738     | Yes. Does not give back the attempt (F-DBM-22-002).                                                                                        |
| revoke / grant     | EXECUTE on the four new functions: from public, anon, authenticated; to service_role                                                                                | 766-773 | Yes (measured: proacl `service_role=X/root,root=X/root`; anon and authenticated permission denied).                                        |
| writes (in bodies) | `operations_alert_outbox` (210, 248, 379, 397, 682, 720, 751), `operations_alert_runs` (290-433), `operations_digest_runs` (358), `operations_alert_settings` (569) | —       | As above.                                                                                                                                  |

#### 20260903130000_operations_alert_dispatch_scheduler.sql

| Kind               | Name                                                                                            | Line    | Effective here?                                                                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| function (plpgsql) | `public.verify_operations_alert_dispatch_signature(text,text,text)`, DEFINER, volatile          | 67      | Yes (only definition). Reads `vault.decrypted_secrets` name `operations_alert_dispatch_secret`.                                                   |
| comment            | on that function                                                                                | 136-137 | Yes.                                                                                                                                              |
| drop function      | `public.verify_operations_alert_dispatch_secret(text)` if exists                                | 142     | Yes. Defined in no migration on this branch (`grep` finds only this drop and the assert at 264).                                                  |
| function (plpgsql) | `public.invoke_operations_alert_dispatch()`, DEFINER                                            | 145     | Yes (only definition). Reads Vault `operations_alert_dispatch_project_url` and `operations_alert_dispatch_secret`; one `net.http_post` (205-215). |
| comment            | on the driver                                                                                   | 221-222 | Yes.                                                                                                                                              |
| revoke / grant     | EXECUTE on both: from public, anon, authenticated; to service_role                              | 224-227 | Yes (measured: anon and authenticated permission denied on both).                                                                                 |
| cron job           | `operations-alert-dispatch`, `*/5 * * * *`, `select public.invoke_operations_alert_dispatch();` | 233-237 | Yes. No later `cron.schedule` or `cron.unschedule` of this name.                                                                                  |
| do block (assert)  | one job, flag false, zero email rows, oracle absent                                             | 240-267 | Apply-time only.                                                                                                                                  |

Outbound request (§5.2): `net.http_post` to `<vault project url>/functions/v1/operations-alert-dispatch`
with headers nonce, timestamp and HMAC signature (never the secret) and body
`{"source":"pg_cron","scheduled_at":…}`; only cron or a service-role caller can
cause it, and only when the flag is on and an email row is `pending` or
`processing`. The function's reply in `net._http_response` holds counts and, on
SMTP connect failure, a sanitised error string; no recipient address
(supabase/functions/operations-alert-dispatch/index.ts:216, 252, 292-299).

#### 20260907120000_loyalty_pickup_only.sql

| Kind               | Name                                                                                                                                                               | Line    | Effective here?                                                                                                                        |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| column             | `app_settings.loyalty_pickup_only` boolean not null default true                                                                                                   | 58      | Yes. No later alter. Table-level grants, so readable by every role that reads `app_settings`.                                          |
| comment            | on that column                                                                                                                                                     | 60-61   | Yes.                                                                                                                                   |
| function (plpgsql) | `public.place_order(uuid,order_type,jsonb,uuid,text,text,int,uuid,text)`, DEFINER                                                                                  | 64      | **No.** Redefined by 20260908120000, 20260910120000, 20260918120000, 20260924120000 (effective). EXECUTE service_role only (measured). |
| function (plpgsql) | `public.compute_order_snapshot(uuid,uuid,order_type,jsonb,uuid,text,int)`, DEFINER                                                                                 | 523     | **No.** Redefined by 20260908120000, 20260910120000, 20260924120000 (effective). EXECUTE service_role only (measured).                 |
| writes (in bodies) | `orders` (400), `order_items` (468), `order_item_modifiers` (483), `coupons.usage_count` (493), `profiles.loyalty_points` (503), `loyalty_transactions` (509, 514) | —       | Superseded bodies.                                                                                                                     |
| do block (assert)  | column present, gate count 4 in each, one overload each, default true                                                                                              | 793-833 | Apply-time only (F-DBM-22-008).                                                                                                        |

#### Money path: worked orders and the script

The arithmetic is in results/findings/DBM-22.md ("Worked orders"). Method: on a
clone, in one transaction, lines 64-791 of this file were executed to install
its two bodies, then fixtures were inserted (two customers with 500 points, one
of them an active `comp_members` row, coupon `AUD10` 10 percent, a delivery zone
box around seed branch 1, and an address inside it), then
`compute_order_snapshot` and `place_order` were called for each of four carts
and the totals, ledger rows and coupon usage read back. The same script ran on
the effective chain without the install step. Both transactions were rolled
back.

Money-path fingerprints recomputed from this file's installed bodies:
`place_order` md5(prosrc) `8351e2641b1c`, md5(pg_get_functiondef)
`fab9f299507e`, 20 625 chars; `compute_order_snapshot` `3d042e691ad9`,
`a134547c9387`, 11 811 chars. All match docs/MIGRATIONS.md row 82 and
CLAUDE.md §8.

<!-- source: notes/schema-state/DBM-23.md -->

### Schema state: DBM-23

Every object the two files create, alter, drop or grant on. "Effective" was
decided by grepping all of `supabase/migrations/*.sql` for later definitions
(`grep -ln "function public.<name>(" supabase/migrations/*.sql`, which finds the
known positives 20260907120000 and 20260908120000 for `place_order`), then
checked on a clone of `sma_chain_template`.

| Kind               | Name                                                                                                                       | File:line                                        | Effective here?                                                                                                                                                                                |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| column             | `public.products.earns_loyalty_points boolean not null default true`                                                       | 20260908120000_loyalty_item_exclusion.sql:79     | Yes. No later `alter`. Inherits table grants: anon SELECT; authenticated SELECT/INSERT/UPDATE/DELETE, gated by RLS `products_admin_write` (`is_admin()`). Written by the web admin menu panel. |
| comment            | on column `products.earns_loyalty_points`                                                                                  | 20260908120000:82                                | Yes.                                                                                                                                                                                           |
| function (plpgsql) | `public.place_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)`, SECURITY DEFINER, search_path pinned | 20260908120000:87                                | **No.** Redefined by 20260910120000, 20260918120000, 20260924120000 (effective). Effective EXECUTE on the chain: service_role only.                                                            |
| function (plpgsql) | `public.compute_order_snapshot(uuid, uuid, order_type, jsonb, uuid, text, integer)`, SECURITY DEFINER, search_path pinned  | 20260908120000:581                               | **No.** Redefined by 20260910120000 and 20260924120000 (effective). EXECUTE service_role only (measured). The availability gap of F-DBM-23-001 survives in the effective body.                 |
| writes (in bodies) | `orders`, `order_items`, `order_item_modifiers`, `coupons.usage_count`, `profiles.loyalty_points`, `loyalty_transactions`  | 20260908120000:459, 527, 542, 552, 562, 568, 573 | Superseded with the body.                                                                                                                                                                      |
| function (plpgsql) | `public.preview_loyalty_points(uuid, order_type, jsonb, uuid, text, integer)`, SECURITY DEFINER, search_path pinned        | 20260908120000:899                               | **Yes**, only definition. Calls the effective `compute_order_snapshot`. Writes nothing.                                                                                                        |
| revoke             | ALL on `preview_loyalty_points` from public, anon                                                                          | 20260908120000:935                               | Yes. Measured: anon gets `permission denied`.                                                                                                                                                  |
| grant              | EXECUTE on `preview_loyalty_points` to authenticated                                                                       | 20260908120000:937                               | Yes. Measured: as authenticated with a uid it returns the four fields; with no uid it raises `28000`.                                                                                          |
| do block           | self-verification                                                                                                          | 20260908120000:944                               | Ran at apply. Weakness: F-DBM-23-003.                                                                                                                                                          |
| constraint         | `loyalty_transactions_type_check` (`earn`, `redeem`, `adjustment`, `expire`)                                               | 20260909120000_loyalty_expiry.sql:77-81          | **No.** Re-created by 20260918120000:59-62 adding `earn_pending`.                                                                                                                              |
| columns            | `app_settings.loyalty_expiry_enabled`, `_anchor_month`, `_anchor_day`, `_period_months`, `_next_run_on`                    | 20260909120000:84-97                             | Yes. Table-level grants: anon/authenticated SELECT, authenticated UPDATE gated by `app_settings_admin_update` (`is_admin()`).                                                                  |
| constraint         | `app_settings_loyalty_expiry_anchor_ck` (month 1-12, day 1-28, period in 1,2,3,4,6,12)                                     | 20260909120000:99-107                            | Yes (measured: day 29 refused).                                                                                                                                                                |
| comment            | on column `app_settings.loyalty_expiry_next_run_on`                                                                        | 20260909120000:109                               | Yes.                                                                                                                                                                                           |
| function (plpgsql) | `public.loyalty_next_expiry_on(date, integer, integer, integer)`, immutable, invoker                                       | 20260909120000:118                               | Yes for the body; `search_path` set later by 20260919120000:215. EXECUTE: default (anon, authenticated, service_role).                                                                         |
| function (trigger) | `public.set_loyalty_expiry_next_run()`, invoker                                                                            | 20260909120000:182                               | Yes for the body; `search_path` set later by 20260919120000:216. EXECUTE default grants remain (harmless for a trigger function).                                                              |
| trigger            | `set_app_settings_loyalty_expiry_next_run` BEFORE INSERT OR UPDATE on `app_settings`                                       | 20260909120000:214-217                           | Yes. Other triggers on the table: `set_app_settings_updated_at`, `audit_admin_action`.                                                                                                         |
| function (plpgsql) | `public.run_loyalty_expiry()`, SECURITY DEFINER, volatile, search_path pinned                                              | 20260909120000:220                               | **Yes**, only definition.                                                                                                                                                                      |
| revoke             | ALL on `run_loyalty_expiry()` from public, anon, authenticated                                                             | 20260909120000:299                               | Yes. Measured: anon false, authenticated false, service_role true.                                                                                                                             |
| cron job           | `loyalty-expiry`, `20 0 * * *`, `select public.run_loyalty_expiry();`                                                      | 20260909120000:307-311                           | Yes, only definition (measured in `cron.job`). No Vault secret, no `net.http_*`.                                                                                                               |
| do block           | self-verification                                                                                                          | 20260909120000:314                               | Ran at apply. F-DBM-23-006.                                                                                                                                                                    |

#### Recorded fingerprints, recomputed

- `20260908120000`: sha256 `5e7fd42da422…`, 1 038 lines, 49 965 bytes; matches
  CLAUDE.md §8. Bodies installed on the clone and hashed: `place_order`
  `md5(prosrc)` `5ea2f60ec874…` (22 727 chars), `md5(pg_get_functiondef)`
  `ed2ced01871e…`; `compute_order_snapshot` `adfbf151b178…` (13 913),
  functiondef `6c667b4b8301…`; `preview_loyalty_points` `bc9f91350c26…` (852).
  All match docs/MIGRATIONS.md row 83 and CLAUDE.md on the stated basis.
- `20260909120000`: sha256 `7606d27a05e7…`, 384 lines, 18 546 bytes; matches.
  `md5(prosrc)` on the chain: `run_loyalty_expiry` `473da6651bda…`,
  `loyalty_next_expiry_on` `6e50b5603a76…`, `set_loyalty_expiry_next_run`
  `d337cf9ee2d3…`; all three appear in row 84.

#### Money path: worked orders for this file's definitions

Fixtures: branch 001 (delivery fee 15.00, minimum 40.00), beef 32.00 (earns),
cola 6.00 (`earns_loyalty_points = false`), balance 500, `points_per_riyal` 1,
`discount_per_point` 0.10, `min_points_to_redeem` 0, VAT 15 % inclusive, coupon
SEEDPCT15 (15 %). This file's `compute_order_snapshot` and `place_order` were
installed on the clone; the arithmetic sections of the two bodies differ only in
whitespace (word-level diff of lines 377-456 against 790-864).

1. **Pickup**, beef 1 + cola 2, redeem 50. Subtotal 32 + 12 = 44.00. Pre-loyalty
   44.00. Redeemed `least(50, 500, floor(44 / 0.10) = 440)` = 50, discount
   5.00. Total 39.00. VAT `round(39 - 39 / 1.15, 2)` = `round(5.0870, 2)` =
   5.09. Eligible 32.00; base `32 - round(5.00 × 32/44, 2)` = `32 - 3.64` =
   28.36; `least(28.36, 39)`; earned `floor(28.36)` = **28**. Snapshot and
   `place_order` both returned 44.00 / 5.00 / 5.09 / 39.00 / 28 / 50; ledger
   `redeem -50` (balance 450), `earn 28` (478).
2. **Delivery**, beef 2, request 100, `loyalty_pickup_only` on. Subtotal 64.00,
   fee 15.00, total 79.00, VAT `round(79 - 68.6957, 2)` = 10.30. Channel gate
   closed: redeemed **0**, earned **0**. Matched. Variant with the switch off:
   redeemed 100 (10.00), total 69.00, VAT 9.00, base `64 - 10.00` = 54, earned
   **54**. Matched. Variant, switch off, beef 1 + cola 2, redeem 400: discount
   40.00, total `44 + 15 - 40` = 19.00, base `32 - round(40 × 32/44, 2)` =
   `32 - 29.09` = 2.91, earned **2**. Matched (the fee never earns).
3. **Coupon, loyalty and comp**, beef 1 + cola 1 = 38.00, SEEDPCT15, redeem 50.
   Non-comp: coupon 5.70, pre-loyalty 32.30, redeemed 50 (5.00), total 27.30,
   VAT `round(27.30 - 23.7391, 2)` = 3.56, base `32 - round(10.70 × 32/38, 2)` =
   `32 - 9.01` = 22.99, earned **22**. Matched in both functions. Comp member,
   same request: coupon skipped (0.00, `coupon_code` null), redemption skipped
   (0), `comp_discount_amount` 38.00, total 0.00, VAT 0.00, earned **0**,
   `payment_status` `paid`. Matched in both functions.

`preview_loyalty_points` (effective) returned the same four figures as the
snapshot it wraps for a one-beef cart (total 32.00, 32 points).

#### Effective state worth carrying

- Effective `compute_order_snapshot` lacks modifier availability and the
  product snooze-expiry clause (F-DBM-23-001).
- Expiry is off by default; the cron job is live on the chain and returns
  `{"ran": false, "reason": "disabled"}`.

<!-- source: notes/schema-state/DBM-24.md -->

### Schema state: DBM-24

Every object the four files create, alter, drop or grant on. "Effective" was
decided by grepping all of `supabase/migrations/*.sql` (functions:
`grep -ln "function public.<name>("`; the table: `grep -ln loyalty_multipliers`;
the cron job: `grep -ln otp-retention-sweep`). Grants and security mode were
measured on a clone of `sma_chain_template` (`has_function_privilege`,
`pg_proc.prosecdef`, `pg_proc.proconfig`).

#### 20260910120000_loyalty_multipliers.sql

| Kind               | Name                                                                                                                                                           | Line    | Effective here?                                                                                                         |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------- |
| table              | `public.loyalty_multipliers` (CHECK multiplier 1..10, window ordered, one scope; FKs branch/product/category on delete cascade, updated_by on delete set null) | 77      | Yes. Later files only add FK indexes (20261017120000:215-217) and name it in comments (20260918120000, 20260923120000). |
| comment            | on the table                                                                                                                                                   | 103     | Yes.                                                                                                                    |
| index              | `loyalty_multipliers_live_idx` (is_active, starts_at, ends_at)                                                                                                 | 108     | Yes.                                                                                                                    |
| index              | `loyalty_multipliers_scope_idx` (product_id, category_id, branch_id)                                                                                           | 110     | Yes.                                                                                                                    |
| trigger            | `set_loyalty_multipliers_updated_at` before update, `set_updated_at()`                                                                                         | 113-116 | Yes.                                                                                                                    |
| RLS                | enabled                                                                                                                                                        | 118     | Yes.                                                                                                                    |
| grant              | revoke all from anon, authenticated; grant select, insert, update, delete to authenticated (no TRUNCATE/TRIGGER/REFERENCES)                                    | 123-125 | Yes (measured: authenticated has exactly the four).                                                                     |
| policy             | `loyalty_multipliers_select_staff` select to authenticated using `is_staff()`                                                                                  | 127-129 | Yes. Measured: a customer session sees 0 rows.                                                                          |
| policy             | `loyalty_multipliers_admin_insert` / `_update` / `_delete` using/with check `is_admin()`                                                                       | 131-141 | Yes. Measured: a customer insert is refused by RLS.                                                                     |
| function (sql)     | `public.loyalty_multiplier_for(uuid,uuid,uuid,timestamptz)`, DEFINER, stable, search_path pinned                                                               | 146     | **Yes** (only definition). EXECUTE service_role only (lines 197-200; measured: anon and authenticated denied).          |
| function (plpgsql) | `public.place_order(...)` 9 args, DEFINER, search_path pinned                                                                                                  | 203     | **No.** Redefined by 20260918120000 and 20260924120000 (effective). The ratio expression survives (20260924120000:519). |
| function (plpgsql) | `public.compute_order_snapshot(...)` 7 args, DEFINER, search_path pinned                                                                                       | 722     | **No.** Redefined by 20260924120000 (effective, ratio at :987). Measured: not executable by anon or authenticated.      |
| do block           | self-verification (parity, gates, clamp text, empty table, anon)                                                                                               | 1053    | Apply-time only (F-DBM-24-004).                                                                                         |

#### 20260911120000_otp_retention_sweep.sql

| Kind               | Name                                                                              | Line  | Effective here?                                                                                                                                                  |
| ------------------ | --------------------------------------------------------------------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| extension          | `pg_cron` if not exists                                                           | 49    | n/a                                                                                                                                                              |
| do block           | foreign-job guard                                                                 | 54    | Apply-time only.                                                                                                                                                 |
| function (plpgsql) | `public.purge_expired_otp_records()`, DEFINER, volatile, search_path pinned       | 64    | **Yes** (only definition). EXECUTE service_role only (measured). Deletes `otp_challenges` (expires_at + 24 h) and `otp_send_reservations` (created_at + 2 days). |
| grant              | revoke from public, anon, authenticated; grant service_role                       | 98-99 | Yes.                                                                                                                                                             |
| cron job           | `otp-retention-sweep`, `40 0 * * *`, `select public.purge_expired_otp_records();` | 105   | Yes (no later file names the job; chain cron.job shows exactly this).                                                                                            |
| do block           | post-schedule assertions                                                          | 115   | Apply-time only.                                                                                                                                                 |

#### 20260912120000_export_my_data.sql

| Kind               | Name                                                                      | Line    | Effective here?                                                                                                      |
| ------------------ | ------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------- |
| function (plpgsql) | `public.export_my_data()`, DEFINER, stable, search_path pinned, zero args | 52      | **No.** Redefined by 20261014120000_export_my_data_payments.sql. EXECUTE authenticated only (measured: anon denied). |
| grant              | revoke from public, anon; grant authenticated                             | 188-189 | Carried (create or replace keeps the ACL).                                                                           |
| comment            | on the function                                                           | 191     | Superseded with the function.                                                                                        |
| do block           | one overload, zero args, anon ACL                                         | 198     | Apply-time only (F-DBM-24-004).                                                                                      |

#### 20260913120000_alert_recovery_email_pairing.sql

| Kind               | Name                                                                                                         | Line    | Effective here?                                                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| function (plpgsql) | `public.operations_alerts_outbox_for_event(uuid,text,text,text,text)`, INVOKER, volatile, search_path pinned | 69      | **Yes** (third and last definition after 20260723090000 and 20260903120000). EXECUTE service_role only (measured). Writes `operations_alert_outbox` in_app pair (:162) and an email row (:204). |
| comment            | on the function                                                                                              | 224     | Yes.                                                                                                                                                                                            |
| grant              | revoke from public, anon, authenticated; grant service_role                                                  | 227-230 | Yes.                                                                                                                                                                                            |
| do block           | source checks, claim default 5, ACL, dispatch flag false                                                     | 233     | Apply-time only (F-DBM-24-004). Depends on `claim_operations_alert_emails` (20260903120000, effective) keeping `p_max_attempts integer DEFAULT 5`.                                              |

<!-- source: notes/schema-state/DBM-25.md -->

### Schema state: DBM-25

Every object the four files create, alter, drop or grant on. "Effective" was
decided by grepping all of `supabase/migrations/*.sql` for later definitions
(`grep -ln "function public.<name>(" supabase/migrations/*.sql`; the same
command finds the known positives 20260723090000 and 20260915120000 for
`operations_digest_build`), then checked on a clone of `sma_chain_template`
(`pg_proc`, `pg_constraint`, `pg_policies`, `pg_class.relacl`).

Money path: none of the four files defines or calls `place_order`,
`compute_order_snapshot`, `insert_order_from_snapshot`, `validate_coupon` or any
loyalty, comp or refund function, so the §5.2 worked orders do not apply.

| Kind                     | Name                                                                                                                                | File:line              | Effective here?                                                                                                                                                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| function (plpgsql)       | `public.operations_alerts_apply_rollup_correlation(jsonb, jsonb)`, immutable, invoker, search_path pinned                           | 20260914120000:104     | Yes, only definition. prosrc md5 `470bbab286a6`, 2 975 chars (matches MIGRATIONS.md row 88).                                                                                                                                                                                   |
| comment                  | on the function above                                                                                                               | 20260914120000:192     | Yes.                                                                                                                                                                                                                                                                           |
| revoke / grant           | ALL from public, anon, authenticated; EXECUTE to service_role                                                                       | 20260914120000:195-198 | Yes. Measured ACL: service_role and owner only.                                                                                                                                                                                                                                |
| function (plpgsql)       | `public.operations_alerts_derive(jsonb, jsonb)`, stable, invoker, search_path pinned                                                | 20260914120000:207     | Yes, last of six definitions (20260723090000, 20260723140000, 20260807170000, 20260810113500, 20260820160000, this). prosrc md5 `93d31e14c707`, 2 993 chars (row 88). Calls `operations_alerts_derive_pre_stranded`, whose effective body is 20260925120000.                   |
| comment / revoke / grant | on `operations_alerts_derive`; service_role only                                                                                    | 20260914120000:292-298 | Yes. Measured.                                                                                                                                                                                                                                                                 |
| do block                 | self-verification                                                                                                                   | 20260914120000:301     | Ran at apply.                                                                                                                                                                                                                                                                  |
| function (plpgsql)       | `public.operations_digest_build(text, timestamptz, timestamptz, date, text, boolean)`, SECURITY DEFINER, stable, search_path pinned | 20260915120000:40      | Yes, last of two (20260723090000). prosrc md5 `96bd50d399c8`, 11 689 chars (row 89). ACL kept from the earlier definition: service_role only. Reads `operations_alert_settings`, `operations_alert_events`, `operations_alert_state`, `operations_health_snapshot_internal()`. |
| do block                 | self-verification                                                                                                                   | 20260915120000:319     | Ran at apply.                                                                                                                                                                                                                                                                  |
| table                    | `public.branch_delivery_requests`                                                                                                   | 20260916120000:41      | Yes. `requested_by` / `resolved_by` FKs changed to on delete set null and `requested_by` made nullable by 20261002120000:39-50 (measured `attnotnull f`); FK indexes added by 20261017120000:207-208. `branch_id` on delete cascade (measured `c`).                            |
| constraints              | `bdr_resolution_coherent`, `bdr_applied_only_when_accepted`, column CHECKs                                                          | 20260916120000:46-65   | Yes.                                                                                                                                                                                                                                                                           |
| comment                  | on the table                                                                                                                        | 20260916120000:68      | Yes.                                                                                                                                                                                                                                                                           |
| unique index             | `bdr_one_open_per_branch (branch_id) where status = 'pending'`                                                                      | 20260916120000:71      | Yes.                                                                                                                                                                                                                                                                           |
| index                    | `bdr_branch_recent_idx`, `bdr_pending_idx`                                                                                          | 20260916120000:75, 78  | Yes.                                                                                                                                                                                                                                                                           |
| RLS / grants             | RLS on; revoke all from public, anon, authenticated; grant SELECT to authenticated                                                  | 20260916120000:85-87   | Yes. Measured ACL `authenticated=r`, service_role full.                                                                                                                                                                                                                        |
| policy                   | `bdr_select_ops` SELECT to authenticated: `is_staff() or is_call_center() or is_branch_operator(branch_id)`                         | 20260916120000:89-96   | Yes. `is_staff` is admin or accountant with AAL2 (20260810143000:99-100); measured: an accountant reads every branch's requests.                                                                                                                                               |
| constraint               | `ops_change_events_kind_check` (`availability`, `delivery`, `area`, `delivery_request`)                                             | 20260916120000:108-112 | Yes; no later file touches it (`grep -ln ops_change_events_kind_check` finds only this file).                                                                                                                                                                                  |
| function (plpgsql)       | `public.request_branch_delivery_pause(uuid, integer, text, text)`, SECURITY DEFINER                                                 | 20260916120000:117     | Yes, only definition. md5 `20300cd722b3`, 2 902 chars (row 90). Writes `branch_delivery_requests`, calls `emit_ops_change_event`.                                                                                                                                              |
| function (plpgsql)       | `public.cancel_branch_delivery_request(uuid)`, SECURITY DEFINER                                                                     | 20260916120000:204     | Yes. md5 `7694b0a5b1fd`, 992 chars.                                                                                                                                                                                                                                            |
| function (plpgsql)       | `public.resolve_branch_delivery_request(uuid, boolean, integer, text)`, SECURITY DEFINER                                            | 20260916120000:251     | Yes. md5 `177c42fbabe7`, 3 359 chars. Calls `set_branch_delivery_pause` (only definition 20260820120500). F-DBM-25-001.                                                                                                                                                        |
| revoke / grant           | ALL from public, anon; EXECUTE to authenticated, for all three                                                                      | 20260916120000:351-357 | Yes. Measured ACL: authenticated, service_role, owner.                                                                                                                                                                                                                         |
| comments                 | on request and resolve                                                                                                              | 20260916120000:359-362 | Yes.                                                                                                                                                                                                                                                                           |
| do block                 | self-verification                                                                                                                   | 20260916120000:370     | Ran at apply. F-DBM-25-003.                                                                                                                                                                                                                                                    |
| table                    | `public.branch_reference_entries`                                                                                                   | 20260917120000:47      | Yes. `created_by` FK changed to on delete set null by 20261002120000:52-55; index added 20261017120000:209. `branch_id` cascade.                                                                                                                                               |
| constraint               | `bre_value_shape`                                                                                                                   | 20260917120000:63      | Yes.                                                                                                                                                                                                                                                                           |
| index                    | `bre_branch_order_idx`                                                                                                              | 20260917120000:73      | Yes.                                                                                                                                                                                                                                                                           |
| table                    | `public.branch_reference_reveals`                                                                                                   | 20260917120000:79      | Yes. `entry_id` and `branch_id` on delete cascade (measured), F-DBM-25-002; `revealed_by` set null by 20261002120000:57-60.                                                                                                                                                    |
| index                    | `brr_entry_idx`, `brr_branch_idx`                                                                                                   | 20260917120000:90-91   | Yes.                                                                                                                                                                                                                                                                           |
| RLS / grants / policy    | entries: RLS on, SELECT to authenticated, policy `bre_select_ops` (same predicate as bdr)                                           | 20260917120000:96-107  | Yes. Measured.                                                                                                                                                                                                                                                                 |
| RLS / grants / policy    | reveals: RLS on, SELECT to authenticated, policy `brr_select_admin` (`is_admin()`)                                                  | 20260917120000:111-121 | Yes.                                                                                                                                                                                                                                                                           |
| function (plpgsql)       | `public.branch_reference_reveal(uuid)`, SECURITY DEFINER, volatile                                                                  | 20260917120000:128     | Yes. md5 `8c239cbc6e90`, 1 825 chars (row 91). Reads `vault.decrypted_secrets`, writes `branch_reference_reveals`.                                                                                                                                                             |
| function (plpgsql)       | `public.admin_upsert_branch_reference(uuid, text, text, text, text, uuid, integer)`, SECURITY DEFINER                               | 20260917120000:182     | Yes. md5 `cc08a866a8a8`, 3 495 chars. Calls `vault.create_secret`, `vault.update_secret`. F-DBM-25-005.                                                                                                                                                                        |
| function (plpgsql)       | `public.admin_delete_branch_reference(uuid)`, SECURITY DEFINER                                                                      | 20260917120000:278     | Yes. md5 `1ffebeb44fce`, 882 chars. Deletes from `vault.secrets`; Production privilege for that is unknown.                                                                                                                                                                    |
| revoke / grant           | ALL from public, anon; EXECUTE to authenticated, for all three                                                                      | 20260917120000:313-319 | Yes. Measured.                                                                                                                                                                                                                                                                 |
| comment                  | on `branch_reference_reveal`                                                                                                        | 20260917120000:321     | Yes.                                                                                                                                                                                                                                                                           |
| do block                 | self-verification                                                                                                                   | 20260917120000:327     | Ran at apply. F-DBM-25-003.                                                                                                                                                                                                                                                    |

No cron job, no Vault secret created at apply, no `net.http_*` call, no
trigger in any of the four files. No `\u` escapes (`grep -c '\\u'` on each file
returns 0).

<!-- source: notes/schema-state/DBM-26.md -->

### Schema state: DBM-26

Every object the three files create, alter, drop or grant on. "Effective" was
decided by grepping all of `supabase/migrations/*.sql` for later definitions
(`grep -ln "function public.<name>(" supabase/migrations/*.sql`; the same
command finds the known positive 20260924120000 for `place_order`), then
checked on a clone of `sma_chain_template` (`pg_proc.proacl`, `proconfig`,
`pg_policies`, `information_schema.role_table_grants`).

| Kind               | Name                                                                                                                                                                                                                                 | File:line              | Effective here?                                                                                                                                                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| check constraint   | `loyalty_transactions_type_check` (earn, redeem, adjustment, expire, earn_pending)                                                                                                                                                   | 20260918120000:58-62   | Yes. Earlier: 20260909120000:77-80. Later files only assert it (20260921120000:77).                                                                                                                                                                               |
| comment            | on that constraint                                                                                                                                                                                                                   | 20260918120000:64-65   | Yes.                                                                                                                                                                                                                                                              |
| function (plpgsql) | `public.place_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)`, SECURITY DEFINER, search_path pinned                                                                                                           | 20260918120000:70-596  | No. Superseded by 20260924120000:101, which keeps the `earn_pending` write (:643-648). ACL on the chain: service_role and owner only. prosrc md5 `1c854febfa23` (24 827 chars), functiondef md5 `bfd3f1f423e6`, both as ledger row 92 records.                    |
| function (plpgsql) | `public.admin_set_order_status(uuid, order_status)`, SECURITY DEFINER, search_path pinned, gate `is_admin()` first                                                                                                                   | 20260918120000:601-798 | Yes, last of three definitions (20260724200000, 20260810100000, this). ACL: authenticated, service_role, owner; no anon. prosrc md5 `4d8b428ae290` (8 326 chars), as row 92.                                                                                      |
| do block           | self-verification                                                                                                                                                                                                                    | 20260918120000:806-906 | Ran once at apply. See F-DBM-26-002.                                                                                                                                                                                                                              |
| function (plpgsql) | `public.anonymize_account_data(uuid)`, SECURITY DEFINER, search_path pinned                                                                                                                                                          | 20260919120000:27-141  | Yes, last of four (20260715120000, 20260806120000, 20260827110000, this). ACL: service_role and owner only. prosrc md5 `c44b5c79be74` (4 504), as row 94.                                                                                                         |
| function (plpgsql) | `public.deactivate_push_device(text)`, SECURITY DEFINER, search_path pinned                                                                                                                                                          | 20260919120000:162-181 | Yes, last of two (20260714090000, this). ACL: authenticated, service_role. prosrc md5 `1836af394523` (450).                                                                                                                                                       |
| revoke             | INSERT, UPDATE, DELETE from anon on branches, categories, products, product_variants, modifiers, modifier_groups, product_modifier_groups, branch_product_availability, branch_modifier_availability, notification_log, push_devices | 20260919120000:195-205 | Yes. On the chain anon holds only SELECT on these (and on seven other catalog tables).                                                                                                                                                                            |
| alter function     | `public.loyalty_next_expiry_on(date, integer, integer, integer)` set search_path = public                                                                                                                                            | 20260919120000:215     | Yes. Invoker; ACL still includes PUBLIC and anon (pure date helper).                                                                                                                                                                                              |
| alter function     | `public.set_loyalty_expiry_next_run()` set search_path = public                                                                                                                                                                      | 20260919120000:216     | Yes. Invoker trigger function; ACL includes PUBLIC and anon on the chain (`grep` of 20260929120000 finds no reference to it). Calling a trigger function directly raises, so the grant is inert.                                                                  |
| function (plpgsql) | `public.admin_coupon_usage_counts()`, SECURITY DEFINER, search_path pinned, gate `is_admin()` first                                                                                                                                  | 20260919120000:238-263 | Yes, only definition. prosrc md5 `dcc0e74f83fe` (459).                                                                                                                                                                                                            |
| revoke / grant     | ALL from public, anon; EXECUTE to authenticated                                                                                                                                                                                      | 20260919120000:265-266 | Yes. Measured: anon `42501 permission denied`, non-admin authenticated `42501 Only admins may read coupon usage`.                                                                                                                                                 |
| comment            | on `admin_coupon_usage_counts`                                                                                                                                                                                                       | 20260919120000:268-269 | Yes.                                                                                                                                                                                                                                                              |
| do block           | self-verification                                                                                                                                                                                                                    | 20260919120000:277-364 | Ran once. Source-level only (F-DBM-26-007).                                                                                                                                                                                                                       |
| function (plpgsql) | `public.validate_coupon(text, numeric)` returns table(valid, code, type, value, discount_amount, message), stable, SECURITY DEFINER, search_path pinned                                                                              | 20260920120000:55-116  | Yes, last of two (20260707120400, this). prosrc md5 `0e9c1d0f364f` (2 196), as row 95. Called with `select * into` by the effective `place_order` and `compute_order_snapshot` (20260924120000:434, :907), which read only `valid`, `message`, `discount_amount`. |
| revoke / grant     | ALL from public, anon; EXECUTE to authenticated                                                                                                                                                                                      | 20260920120000:118-119 | Yes. anon refused on the clone.                                                                                                                                                                                                                                   |
| function (plpgsql) | `public.compute_campaign_discount(text, uuid, numeric, numeric, uuid)`, stable, SECURITY DEFINER, search_path pinned                                                                                                                 | 20260920120000:121-249 | Yes, last of two (20260728120000, this). prosrc md5 `ae56104124a9` (4 670), as row 95.                                                                                                                                                                            |
| revoke / grant     | ALL from public, anon; EXECUTE to authenticated                                                                                                                                                                                      | 20260920120000:251-254 | Yes.                                                                                                                                                                                                                                                              |
| do block           | self-verification with rolled-back coupon fixtures                                                                                                                                                                                   | 20260920120000:273-365 | Ran once. Writes `ZZPROMOVERIFY`/`ZZPROMOFUTURE` inside a sub-transaction aborted by `ROLLBACK_PROBE`; survival checked after. Sound.                                                                                                                             |

File fingerprints recomputed on the pinned tree: sha256 `19a2fb4978c5`
(20260918120000, 906 lines / 43 355 bytes), `4c030fa13924` (20260919120000),
`45f8ee28461f` (20260920120000); all three match ledger rows 92, 94, 95.

#### Money path: worked orders against 20260918120000's `place_order`

Installed this file's `place_order` in a rolled-back transaction on the clone.
Settings from the seed: `discount_per_point` 0.10, `points_per_riyal` 1,
`min_points_to_redeem` 100, `vat_percentage` 15 (VAT-inclusive),
`loyalty_pickup_only` true, cash only. Products: Beef 32.00, Chicken 27.00,
Fries 12.00, Cola 6.00. Branch 001: fee 15.00, delivery minimum 40.00.
Customer balance 200 before each.

**A. Pickup, cash, nothing else.** 2 x 32.00 + 1 x 12.00 = 76.00 subtotal;
fee 0; discount 0; total 76.00; VAT = round(76 - 76/1.15, 2) = round(9.913, 2)
= 9.91. Eligible 76.00, multiplier 1, earn base 76.00, clamp 76.00, points
floor(76.00) = 76, recorded `earn_pending 76`, balance unchanged at 200.
Clone: 76.00 / 0.00 / 9.91 / 76.00 / 76 earned. Matches.

**B. Delivery, cash, 150 points requested.** 27.00 + 12.00 + 6.00 = 45.00
(above the 40.00 minimum); fee 15.00; channel gate false (pickup only), so no
redemption and no earn; total 60.00; VAT = round(60 - 60/1.15, 2) =
round(7.826, 2) = 7.83; points 0; request silently ignored. Clone: 45.00 /
15.00 / 0 / 0 / 7.83 / 60.00 / 0 earned / 0 redeemed. Matches.

**D. Pickup, coupon SEEDPCT15 (15%), 150 points, not comped.** Subtotal 76.00;
coupon = round(76 x 15 / 100, 2) = 11.40; pre-loyalty 64.60; redeemed =
least(150, 200, floor(64.60 / 0.10) = 646) = 150 (at least 100); loyalty
discount = least(15.00, 64.60) = 15.00; total = 76.00 - 11.40 - 15.00 =
49.60; VAT = round(49.60 - 49.60/1.15, 2) = round(6.4696, 2) = 6.47. Earn
base = 76.00 - round(26.40 x 76/76, 2) = 49.60, clamp least(49.60, 49.60),
points floor(49.60) = 49. Balance 200 - 150 = 50; ledger `redeem -150 (50)`,
`earn_pending 49 (50)`; coupon usage 0 -> 1. After preparing, ready,
delivered as an AAL2 admin: `earn 49 (99)`, balance 99. Clone: all identical.

**C. Pickup, comp member, coupon SEEDPCT15 and 150 points requested.** 2 x
32.00 = 64.00; comped, so the coupon is skipped (no usage burned) and so is
redemption; total 64.00 becomes comp amount 64.00 and total 0.00; VAT 0.00;
points 0 (`not v_is_comp` guard and clamp to 0); `payment_status 'paid'`,
`paid_at` set, `coupon_code` null; balance unchanged at 200. Clone: 64.00 /
0 / 0 / 0.00 / 0.00 / paid / comped / 64.00 / no coupon / 0 / 0. Matches.

#### Money path: validate_coupon arithmetic (20260920120000)

Percentage: round(subtotal x value / 100, 2), capped by `max_discount_amount`,
then by the subtotal (order D: 11.40). Fixed: value, capped likewise. A NULL
`min_order_amount` makes `subtotal < NULL` NULL, so the minimum is skipped,
which is the intended "no minimum" reading. Unchanged from 20260707120400 on
the success path.

#### Reason text

`loyalty_safe_reason` (20260724130000, the only definition) has fixed wording
for `earn` and `redeem` only; an `earn_pending` reason falls through to regex
redaction and is stored as "Pending on order [order] (credited on delivery)"
(seen on the clone). No order number reaches the customer-readable column.

<!-- source: notes/schema-state/DBM-27.md -->

### Schema state: DBM-27

Every object the three files create, alter, drop or grant on. "Effective" was
decided by grepping all of `supabase/migrations/*.sql` for later definitions
(`grep -ln "function public.<name>(" supabase/migrations/*.sql`, which finds the
known positives 20260712160000 ... 20260826100000 for
`insert_order_from_snapshot`, and five files for `branch_availability_sweep`),
also with a looser `function[^(]*<name>` pattern, then checked on a clone of
`sma_chain_template` (`pg_proc`, `pg_policy`, `pg_trigger`,
`information_schema.role_table_grants`, `has_column_privilege`).

| Kind               | Name                                                                                                                                                     | File:line                 | Effective here?                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| do block           | ordering guard (CHECK admits `earn_pending`; `place_order` and `admin_set_order_status` carry the 20260918120000 markers)                                | 20260921120000:70         | Ran at apply.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| function (plpgsql) | `public.insert_order_from_snapshot(uuid, jsonb, text, text, uuid, text)`, SECURITY DEFINER, search_path pinned                                           | 20260921120000:110        | Yes, last of six (20260712160000, 20260712170000, 20260821170000, 20260824130000, 20260826100000, this). prosrc md5 `0a3dcc0c6c6e`, 5 555 chars. ACL kept by `create or replace`: service_role and owner (asserted at :288-295). Writes `orders`, `order_items`, `order_item_modifiers`, `coupons.usage_count`, `profiles.loyalty_points`, `loyalty_transactions`. Callers: `begin_checkout_session` (20260826110000:130, zero-total, `'online','paid'`) and `finalize_checkout_session` (20260712170000:352, `'online','paid'`). F-DBM-27-001, -004, -005. |
| do block           | self-verification                                                                                                                                        | 20260921120000:235        | Ran at apply. Checks (a)-(e) are statement-shaped LIKE tests; (f) has_function_privilege for anon, authenticated, service_role.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| grant              | SELECT (`is_comped`, `comp_discount_amount`) on `public.orders` to authenticated                                                                         | 20260922120000:59         | Yes; no later revoke (`grep -n "comp_discount_amount" supabase/migrations/*.sql \| grep -i "grant\|revoke"` finds only this file). Measured: authenticated t, anon f.                                                                                                                                                                                                                                                                                                                                                                                       |
| do block           | self-verification                                                                                                                                        | 20260922120000:63         | Ran at apply. F-DBM-27-007 (name only).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| table              | `public.branch_variant_availability` (PK branch_id, variant_id; FKs cascade to branches and product_variants; reason and source CHECKs, both admit NULL) | 20260923120000:51         | Yes, only definition. Read later by `place_order`/`compute_order_snapshot` (20260924120000) and the health snapshot (20260925120000, 20261003120000, 20261013120000, 20261016120000).                                                                                                                                                                                                                                                                                                                                                                       |
| index              | `bva_variant_id_idx`, partial `bva_snoozed_until_idx`                                                                                                    | 20260923120000:66, 69     | Yes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| RLS                | enabled                                                                                                                                                  | 20260923120000:76         | Yes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| revoke / grant     | revoke all from public, anon, authenticated; SELECT to anon, authenticated; INSERT, UPDATE, DELETE to authenticated                                      | 20260923120000:98-99, 111 | Yes. Measured: anon SELECT only; authenticated DELETE, INSERT, SELECT, UPDATE; service_role all (default privileges, not named).                                                                                                                                                                                                                                                                                                                                                                                                                            |
| policy             | `bva_select_public` SELECT to anon, authenticated using true                                                                                             | 20260923120000:104-107    | Yes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| policy             | `bva_admin_write` ALL to authenticated using/with check `is_admin()`                                                                                     | 20260923120000:112-115    | Yes. Measured: a customer's direct UPDATE affected 0 rows.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| trigger            | `set_branch_variant_availability_updated_at` BEFORE UPDATE → `set_updated_at()`                                                                          | 20260923120000:117-120    | Yes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| column             | `branch_availability_events.variant_id` FK on delete set null                                                                                            | 20260923120000:126-127    | Yes (measured `ON DELETE SET NULL`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| constraint         | `bae_one_target` `num_nonnulls(product_id, modifier_id, variant_id) <= 1`                                                                                | 20260923120000:135-137    | Yes (measured).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| index              | `bae_variant_id_idx` partial                                                                                                                             | 20260923120000:139        | Yes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| function (trigger) | `public.normalize_variant_availability()`, SECURITY DEFINER, search_path pinned                                                                          | 20260923120000:144        | Yes, only definition. md5 `317e2bdd2097`. F-DBM-27-006.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| trigger            | `normalize_variant_availability` BEFORE INSERT OR UPDATE                                                                                                 | 20260923120000:166-169    | Yes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| function (trigger) | `public.emit_variant_availability_event()`, SECURITY DEFINER                                                                                             | 20260923120000:171        | Yes. md5 `5c45017e8f4f`. Inserts `branch_availability_events`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| trigger            | `emit_variant_availability_event` AFTER INSERT OR UPDATE                                                                                                 | 20260923120000:224-227    | Yes. No DELETE (F-DBM-27-006).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| function (trigger) | `public.signal_variant_availability_change()`, SECURITY DEFINER                                                                                          | 20260923120000:233        | Yes. md5 `dd7f73e7e700`. Calls `emit_ops_change_event(branch, 'availability')`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| trigger            | `signal_variant_availability_change` AFTER INSERT OR UPDATE                                                                                              | 20260923120000:248-251    | Yes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| revoke             | ALL on the three trigger functions from public, anon, authenticated                                                                                      | 20260923120000:253-255    | Yes. Measured ACL: service_role and owner.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| function (plpgsql) | `public.set_variant_snooze(uuid, uuid, integer, text, text)`, SECURITY DEFINER                                                                           | 20260923120000:262        | Yes, only definition. md5 `4fbd45189f4c`. Gate first (`is_admin() or is_branch_operator(p_branch_id)`), then bounds, active tier, branch exists. Does not consult `app_settings.variant_closing_enabled` (added later by 20260926120000; CLAUDE.md §8 records this).                                                                                                                                                                                                                                                                                        |
| function (plpgsql) | `public.clear_variant_snooze(uuid, uuid)`, SECURITY DEFINER                                                                                              | 20260923120000:330        | Yes. md5 `c14ba219ad8b`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| revoke / grant     | ALL from public, anon; EXECUTE to authenticated, for both RPCs                                                                                           | 20260923120000:358-361    | Yes. Measured ACL: authenticated, service_role, owner. anon got `42501 permission denied`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| comment            | on `set_variant_snooze`                                                                                                                                  | 20260923120000:363        | Yes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| column             | `branch_availability_runs.variants_reopened` integer not null default 0                                                                                  | 20260923120000:367-368    | Yes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| function (plpgsql) | `public.branch_availability_sweep()`, SECURITY DEFINER                                                                                                   | 20260923120000:376        | Yes, last of five (20260820111000, 20260820121000, 20260820140000, 20260822090000, this). md5 `0872a5680f2b`. Writes `branch_availability_runs`, `branch_product_availability`, `branch_modifier_availability`, `branch_variant_availability`, `branches`, `branch_delivery_areas`. Advisory lock taken after the run row is inserted.                                                                                                                                                                                                                      |
| revoke / grant     | ALL from public, anon, authenticated; EXECUTE to service_role                                                                                            | 20260923120000:505-506    | Yes. Measured ACL: service_role and owner.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| do block           | self-verification                                                                                                                                        | 20260923120000:513        | Ran at apply. F-DBM-27-002, F-DBM-27-003.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

#### Money path: worked orders for the effective `insert_order_from_snapshot`

Settings on the clone: VAT 15 % inclusive, `points_per_riyal` 1.00,
`discount_per_point` 0.10, `loyalty_pickup_only` true, `min_points_to_redeem`
set to 0 for the run. Product a0..01 is 32.00, branch delivery fee 15.00. Each
snapshot came from the effective `compute_order_snapshot` (20260924120000) and
was inserted with `insert_order_from_snapshot(..., 'online', 'paid', ...)`.
Starting balances: W 500, comp member M 200. Coupon `AUDTEN` 10 %.

| Order                                                       | By hand                                                                                                                                                              | Stored                                                                                                                                                             |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A pickup, W, 2 x 32.00                                      | subtotal 64.00; total 64.00; VAT 64 x 15/115 = 8.348 → 8.35; earn floor(64.00 x 1) = 64 pending; balance unchanged 500                                               | 64.00, 0.00, 0.00, 0.00, VAT 8.35, total 64.00, earned 64; ledger `earn_pending 64 balance_after 500`                                                              |
| B delivery, W, 2 x 32.00                                    | 64.00 + 15.00 = 79.00; VAT 79 x 15/115 = 10.304 → 10.30; pickup-only so earn 0; no ledger row                                                                        | 64.00, fee 15.00, VAT 10.30, total 79.00, earned 0; no ledger row                                                                                                  |
| C pickup, comped M, 2 x 32.00, AUDTEN, 100 points requested | comp covers 64.00; coupon and loyalty moot (0); total 0; VAT 0; earn 0; no debit; coupon not consumed                                                                | discount 0.00, loyalty 0.00, VAT 0.00, total 0.00, comped, comp 64.00, earned 0, redeemed 0; no ledger row; balance 200                                            |
| D pickup, W, 2 x 32.00, AUDTEN, 100 points                  | coupon 6.40; loyalty 100 x 0.10 = 10.00; total 64 − 6.40 − 10.00 = 47.60; VAT 47.60 x 15/115 = 6.209 → 6.21; earn floor(47.60) = 47 pending; balance 500 − 100 = 400 | discount 6.40, loyalty 10.00, VAT 6.21, total 47.60, earned 47, redeemed 100; ledger `redeem -100 400`, `earn_pending 47 400`; balance 400; `AUDTEN.usage_count` 1 |

All four match. The race in F-DBM-27-001 is the fifth worked case: balance
100, card session redeeming 100 (54.00), cash order redeeming the same 100
(54.00, balance 0), card finalize (54.00, no debit, order row still says 100),
cancel card order (+100 → 100), cancel cash order (+100 → 200).

<!-- source: notes/schema-state/DBM-28.md -->

### Schema state: DBM-28

File: `supabase/migrations/20260924120000_place_order_variant_availability.sql`.

#### Objects created, altered, dropped or granted

| Kind                         | Name                                                                                                                                                                                                                                               | file:line  | Effective?                                                                                   |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------- |
| do block (ordering guard)    | reads `branch_variant_availability`, `set_variant_snooze(uuid,uuid,integer,text,text)`, `clear_variant_snooze(uuid,uuid)`, `branch_availability_events.variant_id`, `branch_availability_runs.variants_reopened`, `branch_availability_sweep` body | :59-99     | ran once at apply                                                                            |
| function (create or replace) | `public.place_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)` returns `public.orders`, plpgsql, SECURITY DEFINER, `search_path = public`, volatile                                                                          | :101-653   | **yes**: last of 19 definitions (grep of `function public.place_order(` over all migrations) |
| function (create or replace) | `public.compute_order_snapshot(uuid, uuid, order_type, jsonb, uuid, text, integer)` returns jsonb, plpgsql, SECURITY DEFINER, `search_path = public`, volatile                                                                                     | :655-1010  | **yes**: last of 9 definitions                                                               |
| do block (self-verification) | asserts overload count, tier check, refusal text, lazy expiry, earlier loyalty markers, fallback, and that `anon`/`authenticated` cannot execute either function                                                                                   | :1015-1110 | ran once at apply                                                                            |

No table, policy, trigger, index, grant or cron job is created or changed. `create
or replace` keeps the existing ACL; measured on the clone: `place_order` and
`compute_order_snapshot` are executable by `service_role` only (`anon` f,
`authenticated` f). The customer entry point is `place_customer_order`
(executable by `authenticated` and `service_role`, not `anon`), which calls
`place_order`; the card path is `begin_checkout_session` and
`preview_loyalty_points`, which call `compute_order_snapshot`.

Writes performed by `place_order` (units at :524, :592, :607, :617, :627, :637,
:644): one `orders` row (`status = 'received'`, `payment_status` `paid` only for
a comped customer, else `pending`), its `order_items` and `order_item_modifiers`
from the pass-1 snapshot, `coupons.usage_count + 1` guarded by
`usage_count < usage_limit` (raises `P0001` when exhausted, rolling the whole
order back), `profiles.loyalty_points` debited by the redemption only, a
`redeem` ledger row and an `earn_pending` ledger row. The profile row is locked
`for update` (:193) before the balance is read, so two concurrent orders by one
customer serialise on it. `compute_order_snapshot` writes nothing.

#### Hashes on the clone (pinned chain)

| Function                 | md5(pg_get_functiondef) | md5(prosrc)    | chars |
| ------------------------ | ----------------------- | -------------- | ----- |
| `place_order`            | `12b6816d256c`          | `33468a7638e0` | 26288 |
| `compute_order_snapshot` | `22e2d4293545`          | `ca2c2a1c3a24` | 16859 |

Pre-images rebuilt on the clone by swapping in the bodies extracted from
`20260918120000` (`place_order`) and `20260910120000`
(`compute_order_snapshot`), inside a rolled-back transaction:
`bfd3f1f423e6` / `1c854febfa23` (24827 chars) and `ca276a84424e` /
`52490fe4d9b6` (15398 chars). `diff` of pre and post bodies: one hunk each,
`221a222,247` and `160a161,186`, 26 lines added, none removed.

#### Worked orders (§5.2), executed on the clone, both functions

Settings: `loyalty_enabled` true, `loyalty_pickup_only` true,
`discount_per_point` 0.10, `points_per_riyal` 1, `min_points_to_redeem` 100,
`vat_percentage` 15, no live multiplier. Product Crispy Chicken with tiers Small
27.00 and Large 41.00 (fixture). Customer balance 500. Coupon `AUDIT10`, 10
percent, no cap. Branch delivery fee 15.00, minimum 40.00. VAT is inclusive:
`round(total - total / 1.15, 2)`.

1. **Pickup, Large x2, nothing else.** subtotal 2 x 41.00 = 82.00; fee 0;
   total 82.00; VAT 82.00 - 71.3043 = 10.6957 → 10.70; eligible 82.00, earn
   base 82.00, points floor(82.00 x 1 x 1) = 82 (`earn_pending`, balance
   unchanged 500). Both functions: `82.00|0.00|0.00|0.00|10.70|82.00|82|0`.
2. **Delivery, Large + Small, 200 points asked.** subtotal 68.00 (≥ 40.00);
   fee 15.00; channel gate off for delivery, so redeemed 0 and earned 0; total
   83.00; VAT 83.00 - 72.1739 = 10.8261 → 10.83. Both:
   `68.00|15.00|0.00|0.00|10.83|83.00|0|0`, balance unchanged.
3. **Pickup, Large x3, coupon 10 percent, 300 points.** subtotal 123.00;
   coupon 12.30; pre-loyalty 110.70; redeemed least(300, 500, floor(110.70 /
   0.10) = 1107) = 300 (≥ 100); loyalty discount 30.00; total 123.00 - 12.30 -
   30.00 = 80.70; VAT 80.70 - 70.1739 = 10.5261 → 10.53; earn base 123.00 -
   round(42.30 x 123/123, 2) = 80.70, clamp least(80.70, 80.70) = 80.70, points 80. Both: `123.00|0.00|12.30|30.00|10.53|80.70|80|300`; `place_order` debited
   to 200 and wrote `redeem -300` and `earn_pending 80`.
4. **Comp member, same cart, coupon and 300 points.** The comp skips the coupon
   and the redemption by design (:430-433, :458); subtotal 123.00, comp amount
   123.00, total 0, VAT 0, earned 0, `payment_status = paid`, balance unchanged 500. Both: `123.00|0.00|0.00|0.00|0.00|0.00|0|0|t|123.00`.
5. **Stale client, no tier named.** Falls back to the cheapest active tier,
   Small 27.00; VAT 27.00 - 23.4783 = 3.5217 → 3.52; points 27. Both agree.

All figures match hand arithmetic to the halala. Coupon `usage_count` moved
once (order 3 only; the comp order did not consume it).

<!-- source: notes/schema-state/DBM-29.md -->

### Schema state: DBM-29 (20260925_120000 and 20260926_120000)

Method. For each object these two files create, alter, grant on or comment on,
every file in `supabase/migrations/` was searched for a later definition with
`grep -n "function public.<name>("` and `grep -ln "<name>"`. The results were
then checked against the catalog of a clone of `sma_chain_template`
(`audit_dbm_29_1`, since dropped). Versions are written `YYYYMMDD_HHMMSS`.

#### Functions

| Object                                                | Kind                                                                  | Defined at           | Effective here? | Last definition / note                                                                                                                                                                                                                                                                                           |
| ----------------------------------------------------- | --------------------------------------------------------------------- | -------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `operations_health_snapshot_internal()`               | function, plpgsql, `stable`, SECURITY DEFINER, `search_path = public` | 20260925_120000:113  | no              | Redefined at 20261003_120000:589, 20261013_120000:984, 20261016_120000:1163. All three keep the variant counter, the variant UNION arm, `and v_ba_closed_sizes = 0` and `'closed_sizes',v_ba_closed_sizes` (20261016_120000:1953, :1982, :2016, :2156). Clone body: 50 878 chars, functiondef md5 `f05b56e7a72e` |
| `operations_health_snapshot_internal()`               | revoke all from public, anon, authenticated                           | 20260925_120000:1208 | yes             | clone ACL `{service_role=X, owner=X}`                                                                                                                                                                                                                                                                            |
| `operations_health_snapshot_internal()`               | grant execute to service_role                                         | 20260925_120000:1210 | yes             | as above                                                                                                                                                                                                                                                                                                         |
| `operations_health_snapshot_internal()`               | comment                                                               | 20260925_120000:1213 | unknown         | not checked whether the three later files re-comment it                                                                                                                                                                                                                                                          |
| `operations_alerts_derive_pre_stranded(jsonb, jsonb)` | function, plpgsql, `stable`, invoker, `search_path = public`          | 20260925_120000:1224 | **yes**         | No later `create` anywhere. 20260914_120000 only calls it (:226) and asserts it is untouched. Clone prosrc md5 `dabd46192e37`, 18 094 chars, the same as this file                                                                                                                                               |
| `operations_alerts_derive_pre_stranded(jsonb, jsonb)` | revoke all from public, anon, authenticated                           | 20260925_120000:1585 | yes             | byte-identical to 20260810_113500:39-42; clone ACL `service_role` only                                                                                                                                                                                                                                           |
| `operations_alerts_derive_pre_stranded(jsonb, jsonb)` | grant execute to service_role                                         | 20260925_120000:1587 | yes             |                                                                                                                                                                                                                                                                                                                  |
| `operations_alerts_derive_pre_stranded(jsonb, jsonb)` | comment                                                               | 20260925_120000:1590 | yes             |                                                                                                                                                                                                                                                                                                                  |
| (anonymous)                                           | `do` ordering guard                                                   | 20260925_120000:92   | n/a             | runs once at apply (F-DBM-29-002)                                                                                                                                                                                                                                                                                |
| (anonymous)                                           | `do` self-verification                                                | 20260925_120000:1608 | n/a             | runs once at apply (F-DBM-29-002)                                                                                                                                                                                                                                                                                |

#### Tables and columns

| Object                                 | Kind                                       | Defined at         | Effective here? | Note                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------- | ------------------------------------------ | ------------------ | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app_settings.variant_closing_enabled` | add column, boolean not null default false | 20260926_120000:49 | **yes**         | No later alter. Listed in the audit trigger's column list at 20261007_120000:386. The grants are table-level, from 20260707_120600:34-36: SELECT to anon and authenticated, UPDATE to authenticated. The RLS update policy `app_settings_admin_update` checks `is_admin()` (20260707_120600:43-46). Measured on the clone: anon reads it; a non-admin authenticated update changes 0 rows; an admin update changes 1 |
| `app_settings.variant_closing_enabled` | comment                                    | 20260926_120000:52 | yes             | accurate ("hides the control, it does not weaken the rule")                                                                                                                                                                                                                                                                                                                                                          |
| (anonymous)                            | `do` self-verification                     | 20260926_120000:57 | n/a             | assertions 2 and 3 were mutation-tested and both raise (F-DBM-29-003)                                                                                                                                                                                                                                                                                                                                                |

#### Recorded fingerprints, recomputed

| Record                  | Basis                   | Recorded                                              | Recomputed                                                                                                                 |
| ----------------------- | ----------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 20260925_120000 file    | sha256                  | `65dabf4f5096` (MIGRATIONS.md:6217, row 99)           | `65dabf4f5096` match                                                                                                       |
| 20260926_120000 file    | sha256                  | `01a4c9ac95cf` (MIGRATIONS.md:6400, row 100)          | `01a4c9ac95cf` match                                                                                                       |
| snapshot pre-image      | md5(prosrc), chars      | `3f2f145ca128`, 46 688 (file :66, MIGRATIONS.md:6274) | from 20260820_160000:117-1181: `3f2f145ca128`, 46 688 match                                                                |
| pre_stranded pre-image  | md5(prosrc), chars      | `19177f263090`, 18 002                                | `19177f263090`, 18 002 match                                                                                               |
| snapshot pre-image      | md5(pg_get_functiondef) | `aefe82538f13` (file :70)                             | on a clone after installing the 20260820_160000 body: `aefe82538f13` match. This is the pre-apply side, as the header says |
| pre_stranded pre-image  | md5(pg_get_functiondef) | `662ee646ea4e`                                        | `662ee646ea4e` match                                                                                                       |
| snapshot post-image     | md5(prosrc), chars      | `10265270ab70`, 47 919 (MIGRATIONS.md:6366)           | `10265270ab70`, 47 919 match (python and clone)                                                                            |
| pre_stranded post-image | md5(prosrc), chars      | `dabd46192e37`, 18 094                                | match                                                                                                                      |
| snapshot post-image     | md5(pg_get_functiondef) | `47c7553a3aca` (MIGRATIONS.md row 99)                 | `47c7553a3aca` match                                                                                                       |
| pre_stranded post-image | md5(pg_get_functiondef) | `bc00fff87658`                                        | `bc00fff87658` match                                                                                                       |

#### Money path

Neither file creates, alters or calls `place_order`, `compute_order_snapshot`,
`insert_order_from_snapshot`, `validate_coupon` or any loyalty, comp or refund
function. Both files only read those names from `pg_proc.prosrc` in their
guards. No money-path definition exists in this package, so there are no worked
orders to recompute.

#### Queues, cron, outbound requests

None. The snapshot reads `cron.job` and `cron.job_run_details` and nothing
else. There are no `cron.schedule` calls, no `net.http_*` calls and no Vault
reads.

<!-- source: notes/schema-state/DBM-30.md -->

### Schema state: DBM-30

Effectiveness decided by grepping all of `supabase/migrations/*.sql` for each
name (known positive: each grep returned the defining line in this package).
"Effective" means no later file redefines, alters or drops the object. Files
are abbreviated by version: `0927` = `20260927_120000_admin_push_subscriptions`,
`0928` = `20260928_120000_admin_push_closure_notifications`, `0929` =
`20260929_120000_db_advisor_hardening`, `0930` =
`20260930_120000_product_variants_guest_read`.

#### Tables and columns

| Kind        | Name                                                                                                  | Where        | Effective | Later touch                                                                                          |
| ----------- | ----------------------------------------------------------------------------------------------------- | ------------ | --------- | ---------------------------------------------------------------------------------------------------- |
| column      | `app_settings.admin_push_vapid_public_key`                                                            | 0927:57-58   | yes       | none                                                                                                 |
| table       | `admin_push_subscriptions`                                                                            | 0927:65-90   | yes       | none                                                                                                 |
| index       | `admin_push_subscriptions_admin_idx`                                                                  | 0927:95-96   | yes       | none                                                                                                 |
| trigger     | `set_admin_push_subscriptions_updated_at` (BEFORE UPDATE, `set_updated_at`)                           | 0927:98-101  | yes       | none                                                                                                 |
| RLS         | `admin_push_subscriptions` enabled, zero policies                                                     | 0927:105     | yes       | none                                                                                                 |
| revoke      | all on `admin_push_subscriptions` from anon, authenticated                                            | 0927:108     | yes       | none                                                                                                 |
| column      | `app_settings.admin_push_enabled boolean not null default true`                                       | 0928:88-89   | yes       | `20261007_120000_audit_trail.sql:386` lists it in an audit allowlist only                            |
| table       | `admin_push_outbox`                                                                                   | 0928:95-135  | yes       | `20261017_120000_advisor_fixes.sql:201` adds `admin_push_outbox_branch_id_idx`                       |
| constraint  | `admin_push_outbox_source_uniq (source_table, source_id)`                                             | 0928:134     | yes       | none                                                                                                 |
| index       | `admin_push_outbox_pending_idx` (partial)                                                             | 0928:140-142 | yes       | none                                                                                                 |
| index       | `admin_push_outbox_terminal_idx` (partial)                                                            | 0928:144-146 | yes       | none                                                                                                 |
| trigger     | `set_admin_push_outbox_updated_at`                                                                    | 0928:148-151 | yes       | none                                                                                                 |
| RLS         | `admin_push_outbox` enabled, zero policies                                                            | 0928:157     | yes       | none                                                                                                 |
| revoke      | all on `admin_push_outbox` from anon, authenticated                                                   | 0928:158     | yes       | none                                                                                                 |
| trigger     | `admin_push_enqueue_availability` AFTER INSERT on `branch_availability_events`                        | 0928:354-357 | yes       | none                                                                                                 |
| trigger     | `admin_push_enqueue_delivery` AFTER INSERT on `branch_delivery_events`                                | 0928:402-405 | yes       | none                                                                                                 |
| revoke      | TRUNCATE, TRIGGER, REFERENCES on 11 tables from anon, authenticated                                   | 0929:85-95   | yes       | later tables revoke per table; none at chain end hold them (clone)                                   |
| policy      | `push_devices_select_own` roles set to `{authenticated}`                                              | 0929:100     | yes       | `20261011_120000` asserts it exists; qual at chain end `(( SELECT auth.uid() AS uid) = customer_id)` |
| drop policy | `product_variants_select_public` (legacy) and own names                                               | 0930:46-48   | yes       | none                                                                                                 |
| policy      | `product_variants_select_active_public` SELECT to anon, authenticated using `is_active`               | 0930:50-52   | yes       | none                                                                                                 |
| policy      | `product_variants_select_inactive_staff` SELECT to authenticated using `not is_active and is_staff()` | 0930:54-56   | yes       | none                                                                                                 |

#### Functions

All SECURITY DEFINER unless noted, all with `search_path = public` at chain end
(read on the clone, `proconfig`).

| Function                                                          | Where        | Definer | EXECUTE at chain end        | Effective                      | Body md5(prosrc), 12                              |
| ----------------------------------------------------------------- | ------------ | ------- | --------------------------- | ------------------------------ | ------------------------------------------------- |
| `save_admin_push_subscription(text,text,text,text,text)`          | 0927:112-159 | yes     | authenticated, service_role | yes                            | `7484f213f168`                                    |
| `delete_admin_push_subscription(text)`                            | 0927:161-178 | yes     | authenticated, service_role | yes                            | `9240758de779`                                    |
| `admin_push_state(text)` (stable)                                 | 0927:180-217 | yes     | authenticated, service_role | yes                            | `37ae19fdb910`                                    |
| `admin_push_duration_ar(integer)` (sql, immutable)                | 0928:167-179 | no      | service_role                | yes (0929:73 pins search_path) | `8e9fc83c906a`                                    |
| `admin_push_duration_en(integer)` (sql, immutable)                | 0928:184-194 | no      | service_role                | yes (0929:74)                  | `6929584da58d`                                    |
| `admin_push_availability_copy(uuid,uuid,uuid,integer)` (stable)   | 0928:196-261 | yes     | service_role                | yes                            | `64866289` (8 characters, to avoid a 9-digit run) |
| `admin_push_delivery_copy(uuid,integer)` (stable)                 | 0928:266-293 | yes     | service_role                | yes                            | `918cccf9e1c6`                                    |
| `admin_push_enqueue_availability()` trigger                       | 0928:304-352 | yes     | service_role (0929:79)      | yes                            | `cacce9f3e3fa`                                    |
| `admin_push_enqueue_delivery()` trigger                           | 0928:359-400 | yes     | service_role (0929:80)      | yes                            | `b38c09f0a85b`                                    |
| `claim_admin_push_notifications(uuid,integer,integer)`            | 0928:414-472 | yes     | service_role                | yes                            | `6c31c22d6c97`                                    |
| `finalize_admin_push_notification(bigint,uuid,text,text,integer)` | 0928:477-529 | yes     | service_role                | yes                            | `a68b2df8fa90`                                    |
| `verify_admin_push_dispatch_signature(text,text,text)`            | 0928:551-604 | yes     | service_role                | yes                            | `5e188b6e9314`                                    |
| `invoke_admin_push_dispatch()`                                    | 0928:613-715 | yes     | service_role                | yes                            | `84dca6f720ad`                                    |

All thirteen body hashes and lengths match `docs/MIGRATIONS.md` rows 101-102.

#### Cron, Vault, outbound requests

| Kind            | Name                                                                                                                          | Where        | Notes                                                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| cron job        | `admin-push-dispatch`, `* * * * *`, `select public.invoke_admin_push_dispatch();`                                             | 0928:771-775 | only definition; upsert by name                                                                                                            |
| Vault secret    | `admin_push_dispatch_secret` (generated with `gen_random_bytes(32)`)                                                          | 0928:741-751 | read by the verifier (:589-591) and the driver (:668-669)                                                                                  |
| Vault secret    | `admin_push_dispatch_project_url` (copied from `operations_alert_dispatch_project_url` when present)                          | 0928:753-763 | read by the driver (:666-667)                                                                                                              |
| `net.http_post` | `<project_url>/functions/v1/admin-push-dispatch`, headers nonce/timestamp/HMAC signature, body `{mode, source, scheduled_at}` | 0928:701-711 | caused only by pg_cron (service_role-only function); the secret itself is never sent; `net._http_response` keeps the Edge Function's reply |

#### Money path

No file in this package defines or redefines `place_order`,
`compute_order_snapshot`, `insert_order_from_snapshot`, `validate_coupon` or
any loyalty, comp or refund function, so the three worked orders §5.2 asks for
are not applicable to this package. Each file asserts the pair
`12b6816d256c` / `22e2d4293545` (md5 of `pg_get_functiondef`); on the clone at
chain end both still hash those values.

<!-- source: notes/schema-state/DBM-31.md -->

### Schema state: DBM-31

Files: `supabase/migrations/20261001120000_prune_operational_run_history.sql`
(P) and `supabase/migrations/20261002120000_staff_actor_fk_set_null.sql` (F).
Effectiveness decided by grepping all of `supabase/migrations/` for later
definitions and by reading the chain template's catalog.

| Kind                      | Name                                                                                                                                                       | File:line | Effective                                                                                                                                                     |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| extension (if not exists) | `pg_cron`                                                                                                                                                  | P:72      | yes (no-op; created earlier in the chain)                                                                                                                     |
| function                  | `public.prune_operational_run_history(p_batch integer default 200000)` returns jsonb, plpgsql, volatile, SECURITY DEFINER, `search_path = public, pg_temp` | P:87-204  | yes, only definition (`grep -n "function public.prune_operational_run_history("` finds P only; template prosrc md5 `43547fcf9568`, 4,307 chars, one overload) |
| delete (inside function)  | `cron.job_run_details` (14 days + per-job newest start, newest end, newest success)                                                                        | P:130     | yes                                                                                                                                                           |
| delete (inside function)  | `public.order_integrity_runs` (30 days + newest, newest decisive, newest success by completed_at and by started_at)                                        | P:165     | yes                                                                                                                                                           |
| delete (inside function)  | `public.operations_alert_runs` (30 days + per-kind newest and newest success)                                                                              | P:192     | yes                                                                                                                                                           |
| revoke                    | EXECUTE on the prune from `public, anon, authenticated`                                                                                                    | P:207     | yes; measured `anon f`, `authenticated f`                                                                                                                     |
| grant                     | EXECUTE on the prune to `service_role`                                                                                                                     | P:208     | yes; template ACL `{service_role=X/root,root=X/root}`                                                                                                         |
| cron job                  | `operational-history-prune`, `10 1 * * *`, `select public.prune_operational_run_history();`                                                                | P:214-218 | yes (not in units.tsv; audited here)                                                                                                                          |
| column                    | `branch_delivery_requests.requested_by` NOT NULL dropped                                                                                                   | F:39-40   | yes                                                                                                                                                           |
| foreign key               | `branch_delivery_requests_requested_by_fkey` → `profiles(id)` ON DELETE SET NULL                                                                           | F:42-45   | yes (`20261017120000_advisor_fixes.sql:111,292` only asserts and indexes it)                                                                                  |
| foreign key               | `branch_delivery_requests_resolved_by_fkey` → `profiles(id)` ON DELETE SET NULL                                                                            | F:47-50   | yes (same)                                                                                                                                                    |
| foreign key               | `branch_reference_entries_created_by_fkey` → `profiles(id)` ON DELETE SET NULL                                                                             | F:52-55   | yes (same)                                                                                                                                                    |
| foreign key               | `branch_reference_reveals_revealed_by_fkey` → `profiles(id)` ON DELETE SET NULL                                                                            | F:57-60   | yes (same)                                                                                                                                                    |

Catalog guard state at end of chain: zero foreign keys anywhere into
`public.profiles` or `auth.users` with `confdeltype` in (`a`, `r`), and zero
on any table reached transitively through an ON DELETE CASCADE path from them
(recursive query on clone `audit_dbm_31_1`).

Money path: neither file creates or redefines `place_order`,
`compute_order_snapshot`, `insert_order_from_snapshot`,
`place_customer_order`, `validate_coupon`, loyalty, comp or refund logic. Both
only assert `place_order` `12b6816d256c` and `compute_order_snapshot`
`22e2d4293545` (`md5(pg_get_functiondef)`), which match the template today.
The §5.2 worked orders therefore do not apply to this package.

<!-- source: notes/schema-state/DBM-33.md -->

### Schema state: DBM-33

Every object the three package files create, alter, drop or grant on. "Effective"
was decided by grepping all of `supabase/migrations/*.sql` for later definitions
(`grep -ln -iE "function +(public\.)?<name> *\(" *.sql`, and the policy, trigger
and column names), then confirmed on the template catalog. Versions are written
`YYYYMMDD_HHMMSS`.

#### 20261004_120000 drop_tap_payment_rpcs

| Kind          | Name                                                                                                                                                             | Line   | Effective                                                       |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------- |
| drop function | `public.tap_begin_payment_attempt(uuid, text, integer)`                                                                                                          | 92     | yes: dropped, never recreated (last definition 20260724_180000) |
| drop function | `public.tap_begin_session_attempt(uuid, text, integer)`                                                                                                          | 93     | yes: dropped, never recreated (last definition 20260712_170000) |
| reads only    | `public.begin_payment_attempt`, `public.begin_session_attempt` (asserted service_role only), `place_order`, `compute_order_snapshot` (hash asserted), `cron.job` | 57-157 | n/a                                                             |

#### 20261005_120000 server_input_bounds

| Kind                                                           | Name                                                                                               | Line    | Effective                                                                                                      |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------- |
| function (sql, immutable, invoker, search_path public,pg_temp) | `public.profile_name_normalized(text)`                                                             | 131     | yes (only definition)                                                                                          |
| revoke / grant                                                 | `profile_name_normalized` from public, anon; to authenticated                                      | 149-150 | yes; template ACL `{authenticated=X, service_role=X, root=X}`                                                  |
| function (sql, immutable, invoker)                             | `public.profile_name_has_control_chars(text)`                                                      | 157     | yes (only definition)                                                                                          |
| revoke / grant                                                 | same pattern                                                                                       | 171-172 | yes; same ACL                                                                                                  |
| function (plpgsql trigger, invoker)                            | `public.enforce_profile_text_bounds()`                                                             | 174     | yes (only definition)                                                                                          |
| revoke                                                         | from public, anon, authenticated                                                                   | 217     | yes; ACL `{service_role=X, root=X}`                                                                            |
| trigger                                                        | `trg_profiles_text_bounds` BEFORE INSERT OR UPDATE OF full_name, email ON `public.profiles`        | 219-222 | yes                                                                                                            |
| function (definer, search_path public)                         | `public.handle_new_user()`                                                                         | 231     | yes (previous 20260827_100000; no later)                                                                       |
| function (plpgsql trigger, invoker)                            | `public.enforce_address_bounds()`                                                                  | 274     | yes (only definition)                                                                                          |
| revoke                                                         | from public, anon, authenticated                                                                   | 310     | yes                                                                                                            |
| trigger                                                        | `trg_addresses_bounds` BEFORE INSERT OR UPDATE OF label, latitude, longitude ON `public.addresses` | 312-315 | yes                                                                                                            |
| function (sql, immutable)                                      | `public.address_description_is_usable(text)`                                                       | 326     | yes (previous 20260802_120000; no later). ACL unchanged by this file: public/anon/authenticated/service_role X |
| policy                                                         | `product_images_admin_delete_select` on `storage.objects`, SELECT, TO authenticated                | 365-372 | yes                                                                                                            |
| policy                                                         | `banner_images_admin_delete_select` on `storage.objects`, SELECT, TO authenticated                 | 374-381 | yes                                                                                                            |
| column                                                         | `app_settings.order_limit_open integer not null default 5`                                         | 391     | yes; read by the effective wrapper (20261012_120000), and listed by audit trail 20261007_120000:387            |
| column                                                         | `app_settings.order_limit_per_hour integer not null default 10`                                    | 392     | yes                                                                                                            |
| constraint                                                     | `app_settings_order_limit_open_check` (1..100)                                                     | 394-398 | yes                                                                                                            |
| constraint                                                     | `app_settings_order_limit_per_hour_check` (1..100)                                                 | 399-403 | yes                                                                                                            |
| column grant (inherited)                                       | both columns: anon SELECT, authenticated SELECT and UPDATE (UPDATE under RLS `is_admin()`)         | n/a     | measured from `information_schema.column_privileges`                                                           |
| function (definer, search_path public)                         | `public.place_customer_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)`      | 423     | NO: superseded by 20261012_120000 (guard kept verbatim, online refusal added)                                  |
| revoke / grant                                                 | wrapper from public, anon; to authenticated                                                        | 549-554 | ACL on template `{authenticated=X, service_role=X, root=X}`                                                    |

#### 20261006_120000 rls_initplan_live_board_order_year

| Kind                                                    | Name                                                              | Line    | Effective                                                                                     |
| ------------------------------------------------------- | ----------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------- |
| temp table                                              | `rls_initplan_20261006_pre` (created, dropped at 565)             | 195     | n/a (session-local)                                                                           |
| alter policy                                            | `profiles_select_own_or_staff` on `public.profiles`               | 226     | yes; template qual `((id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff() AS is_staff))` |
| alter policy                                            | `orders_select_own_or_staff` on `public.orders`                   | 229     | yes (same shape, `customer_id`)                                                               |
| alter policy                                            | `loyalty_tx_select_own_or_staff` on `public.loyalty_transactions` | 232     | yes (same shape, `profile_id`)                                                                |
| function (plpgsql, stable, definer, search_path public) | `public.admin_list_orders_with_items(integer)`                    | 240     | yes; md5(prosrc) `7f2f3803b60e` on template                                                   |
| function (plpgsql trigger, invoker)                     | `public.set_order_number()`                                       | 315     | yes; md5(prosrc) `ed203eebfde6` on template                                                   |
| temp function and table                                 | `pg_temp.rls_initplan_20261006_probe`                             | 537-552 | n/a (dropped in block)                                                                        |

20261017_120000_advisor_fixes alters only `checkout_sessions_select_own`, and
asserts that every other policy is unchanged, so the three policies above are
effective.

#### Money-path pair

All three files assert `place_order` `12b6816d256c` and
`compute_order_snapshot` `22e2d4293545` (`md5(pg_get_functiondef)`). The
template matches. None of the three redefines either function. The worked
orders for `place_customer_order` are in `results/findings/DBM-33.md`.

<!-- source: notes/schema-state/DBM-34.md -->

### Schema state: DBM-34

Every object the five package files create, alter, drop or grant on.
"Effective" was decided by `grep -ln` over all of `supabase/migrations/*.sql`
for each object name (only this package's files match, except
`push_devices_admin_select`, which also matches the earlier 20260714_090000 and
20260810_143000) and confirmed on the template catalog. Versions are written
`YYYYMMDD_HHMMSS`.

#### 20261007_120000 audit_trail

| Kind                                                    | Name                                                                                                                                          | Line    | Effective                                                                              |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------- |
| table                                                   | `public.order_status_audit` (identity PK, no FK, CHECK source in manual/automatic)                                                            | 131     | yes (only definition)                                                                  |
| index                                                   | `order_status_audit_order_idx (order_id, changed_at)`                                                                                         | 142     | yes                                                                                    |
| RLS enable                                              | `order_status_audit`                                                                                                                          | 148     | yes                                                                                    |
| revoke / grant                                          | all from public, anon, authenticated; SELECT to authenticated                                                                                 | 150-151 | yes; ACL `{service_role=arwdDxt, root=arwdDxt, authenticated=r}`                       |
| policy                                                  | `order_status_audit_staff_read` SELECT to authenticated using `(select is_staff())`                                                           | 153-156 | yes; the only policy                                                                   |
| function (plpgsql trigger, definer, search_path public) | `public.audit_order_status_change()`                                                                                                          | 158     | yes; ACL `{service_role=X, root=X}`                                                    |
| trigger                                                 | `audit_order_status_change` AFTER UPDATE OF status ON `public.orders` FOR EACH ROW WHEN old.status IS DISTINCT FROM new.status                | 183-188 | yes                                                                                    |
| alter table add column                                  | `public.notification_log.sent_by uuid`, `.content jsonb` (nullable, no FK)                                                                    | 195-196 | yes; notification_log keeps one policy `notification_log_admin_select` on the template |
| table                                                   | `public.admin_action_audit` (identity PK, no FK, no CHECK on action)                                                                          | 208     | yes                                                                                    |
| index                                                   | `admin_action_audit_target_idx (target_table, target_id, at)`, `admin_action_audit_at_idx (at desc)`                                          | 220-223 | yes                                                                                    |
| RLS enable                                              | `admin_action_audit`                                                                                                                          | 228     | yes                                                                                    |
| revoke / grant                                          | all from public, anon, authenticated; SELECT to authenticated                                                                                 | 230-231 | yes; ACL as above (service_role keeps INSERT: F-DBM-34-002)                            |
| policy                                                  | `admin_action_audit_admin_read` SELECT to authenticated using `(select is_admin())`                                                           | 233-236 | yes                                                                                    |
| function (plpgsql, definer, search_path public)         | `public.record_admin_action(uuid, text, text, text, jsonb)`                                                                                   | 239     | yes; one overload; EXECUTE service_role only                                           |
| function (plpgsql trigger, definer, search_path public) | `public.audit_admin_table_change()`                                                                                                           | 295     | yes; ACL `{service_role=X, root=X}`                                                    |
| trigger                                                 | `audit_admin_action` AFTER INSERT OR UPDATE OR DELETE FOR EACH ROW on `products`, `product_variants`, `coupons`, `categories`, `app_settings` | 353-388 | yes                                                                                    |
| function (plpgsql trigger, invoker, search_path public) | `public.audit_rows_are_append_only()`                                                                                                         | 395     | yes                                                                                    |
| trigger                                                 | `append_only_rows` BEFORE UPDATE OR DELETE per row, `append_only_truncate` BEFORE TRUNCATE per statement, on both audit tables                | 407-423 | yes                                                                                    |

#### 20261008_120000 admin_loyalty_stats

| Kind                                                    | Name                                        | Line  | Effective                                            |
| ------------------------------------------------------- | ------------------------------------------- | ----- | ---------------------------------------------------- |
| function (plpgsql, stable, definer, search_path public) | `public.admin_loyalty_stats()`              | 49    | yes (only definition)                                |
| revoke / grant                                          | from public, anon; EXECUTE to authenticated | 72-73 | yes; ACL `{authenticated=X, service_role=X, root=X}` |

#### 20261009_120000 admin_lazywait_sync_monitor

| Kind                                                    | Name                                                     | Line  | Effective                                            |
| ------------------------------------------------------- | -------------------------------------------------------- | ----- | ---------------------------------------------------- |
| function (plpgsql, stable, definer, search_path public) | `public.admin_lazywait_sync_monitor(integer default 50)` | 42    | yes (only definition)                                |
| revoke / grant                                          | from public, anon; EXECUTE to authenticated              | 74-75 | yes; ACL `{authenticated=X, service_role=X, root=X}` |

#### 20261010_120000 customer_push_device_counts

| Kind                                                    | Name                                        | Line  | Effective                                            |
| ------------------------------------------------------- | ------------------------------------------- | ----- | ---------------------------------------------------- |
| function (plpgsql, stable, definer, search_path public) | `public.customer_push_device_counts()`      | 49    | yes (only definition)                                |
| revoke / grant                                          | from public, anon; EXECUTE to authenticated | 72-73 | yes; ACL `{authenticated=X, service_role=X, root=X}` |

#### 20261011_120000 drop_push_devices_admin_select

| Kind        | Name                                                 | Line | Effective                                                                                                                                    |
| ----------- | ---------------------------------------------------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| drop policy | `push_devices_admin_select` on `public.push_devices` | 43   | yes: dropped, never recreated. Last definition 20260810_143000 lines 81-84. Remaining policy on the template: `push_devices_select_own` only |

No money-path function is defined here. Each file asserts `place_order`
`12b6816d256c` and `compute_order_snapshot` `22e2d4293545`
(`md5(pg_get_functiondef)`); both recompute on the template, and the last
definitions of those functions are earlier (20260924_120000 and before).

<!-- source: notes/schema-state/DBM-35.md -->

### Schema state: DBM-35

File: `supabase/migrations/20261012120000_cancelled_orders_guard.sql`. No table,
column, policy, index, trigger or cron object is created, altered or dropped.
Later redefinitions were searched with
`grep -n "function public.<name>(" supabase/migrations/*.sql` and, for grants or
loops, `grep -nE "<name>" supabase/migrations/2026101[3-8]*.sql`; the search
finds the known definitions in earlier files, so it can find a positive.

| Kind                                                                | Name                                                                                          | Line                         | Effective?                                                                    | Later definition                                                                                                       |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| function (definer, `search_path = public`)                          | `public.request_customer_pos_resend(uuid)`                                                    | 178                          | yes                                                                           | none                                                                                                                   |
| revoke from `public, anon` / grant to `authenticated`               | `request_customer_pos_resend(uuid)`                                                           | 239-240                      | yes                                                                           | none                                                                                                                   |
| function (definer)                                                  | `public.claim_lazywait_sync_batch(integer)`                                                   | 250                          | yes                                                                           | none                                                                                                                   |
| revoke from `public, anon, authenticated` / grant to `service_role` | `claim_lazywait_sync_batch(integer)`                                                          | 275-276                      | yes                                                                           | none                                                                                                                   |
| function (definer)                                                  | `public.claim_lazywait_sync_one(uuid)`                                                        | 280                          | yes                                                                           | none                                                                                                                   |
| revoke / grant to `service_role`                                    | `claim_lazywait_sync_one(uuid)`                                                               | 304-305                      | yes                                                                           | none                                                                                                                   |
| function (invoker, trigger)                                         | `public.set_order_refund_enrollment()`                                                        | 315                          | no                                                                            | `20261018120000_refund_cancelled_paid_orders.sql:193` (first branch is this body unchanged, adds a cancellation ELSIF) |
| revoke from `public, anon, authenticated`                           | `set_order_refund_enrollment()`                                                               | 336                          | no (restated identically at `20261018120000…:224`)                            | as above                                                                                                               |
| function (definer)                                                  | `public.place_customer_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)` | 345                          | yes                                                                           | none                                                                                                                   |
| revoke from `public, anon` / grant to `authenticated`               | `place_customer_order(…)`                                                                     | 491-496                      | yes                                                                           | none                                                                                                                   |
| function (definer)                                                  | `public.begin_payment_attempt(uuid, text, text, integer)`                                     | 506                          | yes                                                                           | none                                                                                                                   |
| revoke from `public, anon, authenticated` / grant to `service_role` | `begin_payment_attempt(…)`                                                                    | 592-593                      | yes                                                                           | none                                                                                                                   |
| comment on function                                                 | all six                                                                                       | 241, 277, 306, 337, 497, 594 | yes (`set_order_refund_enrollment` comment replaced at `20261018120000…:225`) |                                                                                                                        |
| do block (precondition)                                             | —                                                                                             | 112                          | n/a, apply-time                                                               |                                                                                                                        |
| do block (self-verification, writes rolled back)                    | probe rows in `branches`, `orders`, `payment_records`                                         | 601-842                      | n/a, apply-time                                                               |                                                                                                                        |

Template ACLs read on a clone (`pg_proc.proacl`): the two customer RPCs
`authenticated, service_role`; the claims, `begin_payment_attempt`,
`set_order_refund_enrollment` `service_role` only; no `anon` entry on any. One
overload each. The trigger `set_orders_refund_enrollment` is
`BEFORE INSERT OR UPDATE ON public.orders FOR EACH ROW`.

Stored `md5(prosrc)` on the template equals the body in this file for all five
effective functions (`c4a21ddb872b`, `89c595a9aebf`, `e1d380c5eee0`,
`dc7d0f140c6d`, `17dc18600ecb`).

<!-- source: notes/schema-state/DBM-36.md -->

### Schema state: DBM-36

Every object `supabase/migrations/20261013120000_payment_refund_visibility.sql`
creates, alters, drops or grants on. "Effective" was decided by grepping all of
`supabase/migrations/*.sql` for later definitions
(`grep -n "function public.<name>(" supabase/migrations/*.sql`, positive control:
the same grep finds this file's own definitions) and by reading the objects
back from clones of `sma_chain_template` (`audit_dbm_36_s1`, `audit_dbm_36_s2`,
dropped afterwards). Consolidated from `results/notes/slices/DBM-36-s1.md` and
`DBM-36-s2.md`.

Prefix `M/` is `supabase/migrations/`; `R/` is `20261016120000_refund_retry_backoff.sql`.

| Kind     | Name                                                                                      | file:line | Effective                                            |
| -------- | ----------------------------------------------------------------------------------------- | --------- | ---------------------------------------------------- |
| do block | `$pre$` pre-image guard (reads `pg_proc` only)                                            | 104       | n/a, runs once at apply                              |
| function | `public.claim_order_refund(text)` (dropped)                                               | 191       | yes (absent after this file; not re-created)         |
| function | `public.claim_order_refund(text, uuid[])` (created)                                       | 193       | no, `M/R:264`                                        |
| revoke   | `claim_order_refund(text, uuid[])` from public, anon, authenticated                       | 266       | no, re-issued `M/R:344`                              |
| grant    | `claim_order_refund(text, uuid[])` execute to service_role                                | 267       | no, re-issued `M/R:345`                              |
| index    | `public.integration_sync_logs_moyasar_unconfirmed_idx`                                    | 276       | yes                                                  |
| function | `public.order_integrity_watchdog()` (R14-R17 added)                                       | 290       | no, `M/R:449`; R14-R17 carried byte-identical        |
| function | `public.operations_health_snapshot_internal()`                                            | 984-2130  | no, `M/R:1163`; PG-25 predicates carried identical   |
| revoke   | `operations_health_snapshot_internal()` from public, anon, authenticated                  | 2132      | no, `M/R:2314`                                       |
| grant    | `operations_health_snapshot_internal()` execute to service_role                           | 2134      | no, `M/R:2316`                                       |
| comment  | `operations_health_snapshot_internal()`                                                   | 2137      | no, `M/R:2319`                                       |
| function | `public.payments_needing_attention_internal(integer)`, SECURITY DEFINER, stable           | 2171      | yes (only definition); `md5(prosrc)` `6dd733ccc74e`  |
| revoke   | `payments_needing_attention_internal(integer)` from public, anon, authenticated           | 2289      | yes                                                  |
| grant    | `payments_needing_attention_internal(integer)` execute to service_role                    | 2290      | yes                                                  |
| comment  | `payments_needing_attention_internal(integer)`                                            | 2292      | yes                                                  |
| function | `public.list_payments_needing_attention(integer)`, SECURITY DEFINER, stable, `is_admin()` | 2295      | yes (only definition); `md5(prosrc)` `9f4ceb05a05d`  |
| revoke   | `list_payments_needing_attention(integer)` from public, anon                              | 2309      | yes                                                  |
| grant    | `list_payments_needing_attention(integer)` execute to authenticated                       | 2310      | yes                                                  |
| comment  | `list_payments_needing_attention(integer)`                                                | 2312      | yes                                                  |
| do block | `$verify$` (catalog reads; one `set local role authenticated` call)                       | 2322      | n/a, runs once at apply                              |
| do block | `$probe$` (fixtures in an aborted sub-transaction, rollback proven)                       | 2524      | n/a, runs once at apply; advances two sequences only |

Clone ACLs: `claim_order_refund`, `order_integrity_watchdog`,
`operations_health_snapshot_internal` and `payments_needing_attention_internal`
are `service_role` only (anon call raised `permission denied`);
`list_payments_needing_attention` adds `authenticated`, called by
`src/lib/api.ts:716`. Only caller of `claim_order_refund` is
`supabase/functions/payment-refund/index.ts:88`.

Money path: untouched. The file's own `$verify$` block, replayed on the clone,
confirmed `place_order` `12b6816d256c` / `compute_order_snapshot`
`22e2d4293545` (`md5(pg_get_functiondef)`).

<!-- source: notes/schema-state/DBM-37.md -->

### Schema state: DBM-37

Files: `supabase/migrations/20261014120000_export_my_data_payments.sql` (A) and
`supabase/migrations/20261015120000_cancelled_order_followups.sql` (B). Neither
creates, alters or drops a table, column, policy, index, trigger or cron job.

Later redefinitions were searched with
`grep -n "function public.<name>(" supabase/migrations/*.sql`. The search finds
the known earlier definitions (`20260912120000…:52`,
`20260721120000…:254`, `20260827120000…:142`), so it can find a positive. Only
three files sort after B (`20261016120000`, `20261017120000`,
`20261018120000`), and none redefines these three functions.

| Kind                                                                                                                                     | Name                                                          | File:line | Effective?      | Later definition |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | --------- | --------------- | ---------------- |
| function (definer, `stable`, `search_path = public`, 0 args)                                                                             | `public.export_my_data()`                                     | A:214     | yes             | none             |
| revoke from `public, anon` / grant to `authenticated`                                                                                    | `export_my_data()`                                            | A:566-567 | yes             | none             |
| comment on function                                                                                                                      | `export_my_data()`                                            | A:569     | yes             | none             |
| do block (self-verification; writes `branches` if empty, `auth.users` x2, `checkout_sessions` x2, `payment_records` x2, all rolled back) | —                                                             | A:585-920 | n/a, apply-time |                  |
| do block (preconditions: money-path hashes, pre-image md5(prosrc) or own marker)                                                         | —                                                             | B:110-161 | n/a, apply-time |                  |
| function (definer, `search_path = public`)                                                                                               | `public.begin_lazywait_create_attempt(uuid, text)`            | B:172     | yes             | none             |
| revoke from `public, anon, authenticated` / grant to `service_role`                                                                      | `begin_lazywait_create_attempt(uuid, text)`                   | B:241-242 | yes             | none             |
| comment on function                                                                                                                      | `begin_lazywait_create_attempt(uuid, text)`                   | B:243     | yes             | none             |
| function (definer, `search_path = public`)                                                                                               | `public.requeue_lazywait_order(uuid)` returns `public.orders` | B:253     | yes             | none             |
| revoke from `public, anon` / grant to `authenticated`                                                                                    | `requeue_lazywait_order(uuid)`                                | B:307-308 | yes             | none             |
| comment on function                                                                                                                      | `requeue_lazywait_order(uuid)`                                | B:309     | yes             | none             |
| do block (self-verification; writes `branches`, 10 `orders` with explicit numbers, `integration_sync_logs`, all rolled back)             | —                                                             | B:316-521 | n/a, apply-time |                  |

Template ACLs (`pg_proc.proacl` on a clone): `export_my_data`
`{authenticated, service_role, owner}`; `begin_lazywait_create_attempt`
`{service_role, owner}`; `requeue_lazywait_order`
`{authenticated, service_role, owner}`. No `anon`, no PUBLIC. One overload each.

Template `md5(prosrc)` equals the body in these files: `26eba36676ba` (15 861),
`365fcc1b8d82` (1 854), `5b83a99cb110` (2 062).

Money path: neither file defines `place_order`, `compute_order_snapshot`,
`insert_order_from_snapshot`, `place_customer_order`, `validate_coupon` or any
loyalty/comp/refund-writing function, so no worked orders are recomputed for
this package. Both files assert, and the template confirms,
`md5(pg_get_functiondef)` `place_order` `12b6816d256c` and
`compute_order_snapshot` `22e2d4293545`. `export_my_data` only reads money
columns (`payment_records.amount`, `order_refunds.amount`, checkout totals, all
`numeric(10,2)` riyals) and reads no halala amount out of `raw`.

Non-transactional side effects of the self-checks: B inserts orders, so the
AFTER trigger `emit_orders_change_event` draws ids from the
`order_change_events` sequence, which the rollback does not return (harmless;
no SM- order number is drawn because `set_order_number` skips a supplied
number). A's `auth.users` insert fires `handle_new_user`, which writes a
profile (rolled back) and calls `claim_comp_membership` only for a confirmed
phone, which the fixture has not.

<!-- source: notes/schema-state/DBM-39.md -->

### Schema state: DBM-39

Files: `supabase/migrations/20261017120000_advisor_fixes.sql` (A) and
`supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql` (B). They
are the last two files in the chain, so nothing sorts after them and every
definition below is effective. Searches used:
`grep -ln "function public.set_order_refund_enrollment(" supabase/migrations/*.sql`
(finds the known earlier definitions in `20260724120000` and `20261012120000`),
`grep -ln "function public.open_order_refund_record(" supabase/migrations/*.sql`
(finds `20260724120000`, `20260812114500`, `20261003120000`), and
`grep -ln "checkout_sessions_select_own" supabase/migrations/*.sql` (finds the
creating file `20260712160000`). Each index name below is found only in A.

| Kind                                                                                                                                                                                                                                      | Name                                                         | File:line        | Effective?      | Later definition |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ---------------- | --------------- | ---------------- |
| do block (preconditions: policy shape, one policy, `is_staff` EXECUTE for authenticated, 21 FKs single-column, money-path hashes)                                                                                                         | —                                                            | A:74-158         | n/a, apply-time |                  |
| temporary table (created, truncated, filled, dropped)                                                                                                                                                                                     | `advisor_fixes_20261017_pre`                                 | A:162-188, A:382 | n/a, apply-time |                  |
| alter policy (USING only; SELECT, `authenticated`, permissive, no WITH CHECK kept)                                                                                                                                                        | `checkout_sessions_select_own` on `public.checkout_sessions` | A:194-195        | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `admin_push_outbox_branch_id_idx`                            | A:201            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `app_settings_payment_updated_by_idx`                        | A:202            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `branch_availability_events_changed_by_idx`                  | A:203            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `branch_availability_events_modifier_id_idx`                 | A:204            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `branch_delivery_events_area_id_idx`                         | A:205            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `branch_delivery_events_changed_by_idx`                      | A:206            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `branch_delivery_requests_requested_by_idx`                  | A:207            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `branch_delivery_requests_resolved_by_idx`                   | A:208            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `branch_reference_entries_created_by_idx`                    | A:209            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `branch_reference_reveals_revealed_by_idx`                   | A:210            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `checkout_sessions_branch_id_idx`                            | A:211            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `checkout_sessions_order_id_idx`                             | A:212            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `comp_members_added_by_idx`                                  | A:213            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `integration_settings_updated_by_idx`                        | A:214            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `loyalty_multipliers_branch_id_idx`                          | A:215            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `loyalty_multipliers_category_id_idx`                        | A:216            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `loyalty_multipliers_updated_by_idx`                         | A:217            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `order_integrity_incidents_payment_record_id_idx`            | A:218            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `order_integrity_incidents_session_id_idx`                   | A:219            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `order_refunds_payment_record_id_idx`                        | A:220            | yes             | none             |
| index (btree)                                                                                                                                                                                                                             | `staff_branch_assignments_assigned_by_idx`                   | A:221            | yes             | none             |
| do block (self-verification 3.1-3.7)                                                                                                                                                                                                      | —                                                            | A:227-380        | n/a, apply-time |                  |
| do block (preconditions: money-path cardinality and hashes, `order_refund_due` fingerprint into a session GUC, pre-image or marker per function)                                                                                          | —                                                            | B:124-186        | n/a, apply-time |                  |
| function (invoker, `search_path = public`, trigger)                                                                                                                                                                                       | `public.set_order_refund_enrollment()`                       | B:193            | yes             | none             |
| revoke all from `public, anon, authenticated`                                                                                                                                                                                             | `set_order_refund_enrollment()`                              | B:224            | yes             | none             |
| comment on function                                                                                                                                                                                                                       | `set_order_refund_enrollment()`                              | B:225            | yes             | none             |
| function (definer, `search_path = public`, trigger)                                                                                                                                                                                       | `public.open_order_refund_record()`                          | B:235            | yes             | none             |
| revoke execute from `public, anon, authenticated` / grant to `service_role`                                                                                                                                                               | `open_order_refund_record()`                                 | B:271-272        | yes             | none             |
| comment on function                                                                                                                                                                                                                       | `open_order_refund_record()`                                 | B:273            | yes             | none             |
| do block (self-verification; writes 1 `branches`, 9 `orders` with explicit numbers, 8 `payment_records`, triggers write `order_refunds`, `order_change_events`, `order_status_audit`; all rolled back, sequences of the last two advance) | —                                                            | B:281-529        | n/a, apply-time |                  |

Triggers bound (not created here, asserted by B:470-479):
`set_orders_refund_enrollment` BEFORE INSERT OR UPDATE ON `orders` FOR EACH ROW;
`open_orders_refund_record` AFTER INSERT OR UPDATE ON `orders` FOR EACH ROW.
BEFORE UPDATE triggers on `orders` fire alphabetically:
`aa_normalize_known_pos_failure_for_manual_resend`,
`enforce_customer_manual_resend_limit`, `enforce_orders_refund_transition`
(only `UPDATE OF refund_state`), `set_orders_refund_enrollment`,
`set_orders_updated_at`, `set_pos_sync_deadline`, `trg_orders_note_length`. None
after `set_orders_refund_enrollment` writes `status`, `payment_status` or
`refund_state`.

Template ACLs (`pg_proc.proacl` on a clone): `set_order_refund_enrollment`
`{service_role, owner}`; `open_order_refund_record` `{service_role, owner}`.
`orders` UPDATE is held only by the owner and `service_role` (table and column
grants), and `payment_records` has RLS enabled without FORCE, so the invoker
trigger's `exists` on `payment_records` cannot be blinded for any writer.

Referenced tables and `ON DELETE` of the 21 foreign keys A indexes, read on the
clone: `branches` (admin_push_outbox: set null; checkout_sessions: no action;
loyalty_multipliers: cascade), `profiles` (6, all set null), `auth.users` (6,
all set null), `modifiers`, `branch_delivery_areas`, `orders`,
`payment_records` (2), `checkout_sessions`, `categories` (cascade). The eleven
`*_by` columns reference `profiles` or `auth.users`, as A:40 says. No
foreign key in `public` is multi-column; 9 are covered only by a partial index.

#### Money path: worked refunds (B, effective definitions)

Run on a chain clone through `confirm_order_payment` and then
`admin_set_order_status(…, 'cancelled')` as a test administrator. The refund
amount is `coalesce(v_pay.amount, new.total)` of the earliest confirmed `paid`
payment record; `confirm_order_payment` refuses any amount that differs from
`orders.total`, so the refund equals the total.

| Order                                       | Arithmetic                    | Captured | Refund row                                                                                       |
| ------------------------------------------- | ----------------------------- | -------- | ------------------------------------------------------------------------------------------------ |
| pickup, card                                | 37.50 + 0 fee - 0 = 37.50     | 37.50    | 1 row, 37.50 SAR, `order_cancelled`, `refund_state` pending                                      |
| delivery, card                              | 42.00 + 12.00 fee - 0 = 54.00 | 54.00    | 1 row, 54.00 SAR, `order_cancelled`                                                              |
| pickup, coupon `SAVE10` 8.00 + loyalty 5.00 | 80.00 - 8.00 - 5.00 = 67.00   | 67.00    | 1 row, 67.00 SAR, `order_cancelled` (points are restored separately by `admin_set_order_status`) |
| pickup, comp member                         | 30.00 - 30.00 comp = 0.00     | none     | 0 rows, `refund_state` none (`total > 0` clause)                                                 |

Units: `orders.total`, `payment_records.amount`, `order_refunds.amount` are all
`numeric` scale 2 in riyals; `payment-refund` converts with `toMinorUnits`
(`supabase/functions/payment-refund/index.ts:186`).

<!-- source: notes/schema-state/DOC-14.md -->

### Schema objects named by DOC-14 (`docs/PAYMENTS.md`) and where the repository defines them

A pointer list for the schema-state audit. "Last definer" is the migration that last defines the object in the pinned tree, as far as this document's claims needed it; it is not a full history.

| Object                                                                   | Claim in the document                                                                                                               | Last definer seen                                                                                        | Checked                               |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `payment_records.provider_checkout_ref`                                  | invoice id, written when the attempt opens                                                                                          | `20260824100000_moyasar_payment_provider.sql:71`                                                         | column present                        |
| `payment_records.failure_code`, `.checkout_session_id`                   | used by duplicate-payment records                                                                                                   | `20260712120000_tap_payments.sql:27`, `20260712160000_checkout_sessions.sql:84`                          | present                               |
| `begin_session_attempt`, `begin_payment_attempt`                         | 1.00 SAR floor; 50-per-line cap; cancelled-order refusal                                                                            | `20261003120000` (floor and cap at 271-272), `20261012120000` (cancelled order at 543), `20261013120000` | text checked                          |
| `place_customer_order`                                                   | refuses online orders; 50-per-line cap on cash                                                                                      | `20261012120000:341-379`, `20261005120000:448-457`                                                       | text checked                          |
| `set_payment_settings(boolean, boolean, text, boolean)`                  | `is_admin()` alone; direct call can turn Online Payment on                                                                          | `20260709140000_payment_methods.sql:50-84`                                                               | text checked                          |
| `claim_order_refund(uuid, uuid[])`                                       | least recently touched first; skips claimed ids; due only                                                                           | `20261016120000` over `20261013120000:195-262`                                                           | text checked                          |
| `finalize_order_refund`                                                  | wait and cap written here                                                                                                           | `20261016120000:370-420`                                                                                 | text checked                          |
| `refund_retry_delay(int)`                                                | 5 min doubling, cap 6 h                                                                                                             | `20261016120000:230-236`                                                                                 | text checked                          |
| `order_refunds.next_attempt_at`                                          | back-off timestamp                                                                                                                  | `20261016120000:220`                                                                                     | present                               |
| `set_order_refund_enrollment`, `open_order_refund_record`                | `order_cancelled` enrolment                                                                                                         | `20261018120000` (written 2026-11-19; applied per current tree)                                          | text checked                          |
| watchdog rules R14-R18                                                   | names `REFUND_FAILED`, `DUPLICATE_PAYMENT_RECORDED`, `PAYMENT_VERIFICATION_MISMATCH`, `PAYMENT_CONFIRMATION_FAILED`, `REFUND_STUCK` | `20261013120000` (R14-R17), `20261016120000` (R18)                                                       | names found                           |
| `invoke_payment_refund_processor()` and cron job `payment-refund-worker` | every 5 minutes; gate on a Moyasar row, secret, Vault URL                                                                           | `20260729090000:275-277`, `20261003120000:480-533`                                                       | text checked; live state unverifiable |
| `integration_sync_logs` policy `integration_sync_logs_staff_read`        | readable by `is_staff()`                                                                                                            | `20260707121300_payments_and_sync.sql:65-67`                                                             | present                               |
| `is_staff()`, `is_admin()`                                               | admin or accountant at AAL2; admin at AAL2                                                                                          | `20260810142000_*:45-62`                                                                                 | present                               |

Live state for every row above is unverified here and belongs to Phase 7. The document's own live claims (online payment flag, cron state, `refund_trigger_secret`) are in `notes/claims/DOC-14.md` as unverifiable.

<!-- source: notes/schema-state/DRF-02.md -->

### DRF-02 schema-state checks

Schema facts the checklist states, re-measured on `audit_drf_02_1` (a clone of
`sma_chain_template`, dropped afterwards). **Caution for every reader of this
note and of the template:** the template holds the whole current chain, 169
migrations, seven more than the pinned tree's 162 (`20261019…` to `20261024…`
and `20261124…`). It contains tables the pinned chain does not create
(`loyalty_redemption_shortfalls`, `order_input_fingerprints`). Counts below are
therefore tip counts. The checklist's 2026-11-18 live counts (67 tables with row
security, 86 public policies) differ from them by the later files; I did not
diff them object by object. Three of the seven later files redefine objects the
checklist names (`set_order_number` in `20261023…`, `place_customer_order` in
`20261024…`, `admin_set_order_status` in `20261019…`), so rows about those
functions were also read in the pinned migration text: the order-limit defaults
are at `20261005…server_input_bounds.sql:391-392` and the Riyadh year at
`20261006…rls_initplan_live_board_order_year.sql:64`.

| Object or fact                                                                             | Checklist claim                               | Measured on the clone                                    |
| ------------------------------------------------------------------------------------------ | --------------------------------------------- | -------------------------------------------------------- |
| public tables with row security                                                            | 67 of 67 (live, 2026-11-18)                   | 69 of 69                                                 |
| public policies                                                                            | 86 (live, 2026-11-18)                         | 87                                                       |
| client TRUNCATE, TRIGGER, REFERENCES grants                                                | 0                                             | 0                                                        |
| `orders` columns / columns `authenticated` can select                                      | 55 / 27                                       | 55 / 27                                                  |
| FKs into `profiles`                                                                        | 20, none `NO ACTION` or `RESTRICT`            | 20: 8 cascade, 12 set null                               |
| FKs into `auth.users`                                                                      | 15, same rule                                 | 15: 1 cascade, 14 set null                               |
| `push_devices` policies                                                                    | one, `push_devices_select_own`, authenticated | one, authenticated, `( SELECT auth.uid()) = customer_id` |
| `app_settings.order_limit_open`, `.order_limit_per_hour`                                   | 5 and 10                                      | 5 and 10                                                 |
| `place_customer_order` overloads                                                           | one                                           | one (9 arguments)                                        |
| `trg_profiles_text_bounds`, `trg_addresses_bounds`, `audit_order_status_change`            | exist                                         | exist                                                    |
| `order_status_audit`, `admin_action_audit`, `notification_log.sent_by`, `.content`         | exist                                         | exist                                                    |
| own-or-staff policies on `orders`, `profiles`, `loyalty_transactions`                      | call `(SELECT is_staff())`                    | all three do                                             |
| storage policies `product_images_admin_delete_select`, `banner_images_admin_delete_select` | exist                                         | exist                                                    |
| `set_order_number` year                                                                    | Riyadh year                                   | `to_char(now() at time zone 'Asia/Riyadh', 'YYYY')`      |
| `cron.job` rows                                                                            | 12                                            | 12                                                       |

Nothing on the clone was written other than by reading; no suite was run.

<!-- source: notes/schema-state/SQH-01.md -->

### Objects the CI harness defines (SQH-01)

None of these objects exist in Production as written here. They exist only in
CI and local harness databases. Supabase provides the real ones.

| Object                                                                                                            | Defined by                 | Note                                                                   |
| ----------------------------------------------------------------------------------------------------------------- | -------------------------- | ---------------------------------------------------------------------- |
| roles `anon`, `authenticated` (nologin noinherit), `service_role` (bypassrls)                                     | `bootstrap.sql:32-43`      | the runner is a superuser member of all three (`:47`)                  |
| default privileges in `public` for tables, functions, sequences                                                   | `bootstrap.sql:117-122`    | for the running role only; PG16 has no MAINTAIN                        |
| `auth.users` (9 columns)                                                                                          | `bootstrap.sql:153-163`    | DML granted to `authenticated` (`:229`), unlike Supabase               |
| `auth.jwt`, `auth.uid`, `auth.role`, `auth.email`                                                                 | `bootstrap.sql:179-221`    | `auth.uid` is replaced by `harness.sql:14` for the suites              |
| publication `supabase_realtime`                                                                                   | `bootstrap.sql:241-246`    | created empty                                                          |
| `cron.job`, `cron.job_run_details`, `cron.schedule`, `cron.unschedule` ×2                                         | `bootstrap.sql:255-318`    | recording only; never fires                                            |
| `net.http_request_queue`, `net.http_post`                                                                         | `bootstrap.sql:324-355`    | no `net._http_response`, no `net.http_get`                             |
| `storage.buckets`, `storage.objects` (RLS on), `storage.operation`, `allow_only_operation`, `allow_any_operation` | `bootstrap.sql:366-465`    | buckets has no RLS here                                                |
| `vault.secrets`, `vault.decrypted_secrets`, `vault.create_secret`, `vault.update_secret`                          | `bootstrap.sql:470-532`    | plaintext; the view is updatable (F-SQH-01-001)                        |
| `public.current_app_role()` (override)                                                                            | `harness.sql:31-49`        | replaces `20260707120100_profiles.sql:27-32` for the suites only       |
| `public.jwt_has_aal2()` (override, `true`)                                                                        | `harness.sql:61-67`        | replaces `20260810142000_staff_mfa_aal2.sql:23-30` for the suites only |
| schema `sql_ci_existing`                                                                                          | `existing-data.sh:168-215` | existing-data stage database only                                      |

<!-- source: notes/schema-state/WAD-01.md -->

### WAD-01 schema state read for this package

Read from the pinned tree's migration files only. The local database was not running, so nothing here was queried or executed; Production was not read.

#### Tables and policies the panels write

| Object                                           | State read                                                                                                                                                                                     | Source                                                      |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `homepage_banners`                               | RLS on; select for anon and authenticated limited to active rows in window; staff select all; insert, update and delete only `is_admin()`                                                      | `20260712…_homepage_banners.sql:46-85`                      |
| `storage.objects` for bucket `banner-images`     | insert, update, delete only `is_admin()`; public bucket, 5 MB limit, jpeg, png, webp only                                                                                                      | `20260712…_homepage_banners.sql:88-118`                     |
| `homepage_banners.action_value`, `image_url`     | no check in the pinned tree; current tree adds two checks in `20261124…_catalog_image_url_checks.sql:174-187` (apply state unknown)                                                            | pinned: absence by reading the table definition at `:19-33` |
| `homepage_banners` ends-after-starts             | no check constraint                                                                                                                                                                            | `20260712…_homepage_banners.sql:19-33`                      |
| `branches` writes                                | all writes through the `_admin_write` policy, `is_admin()`; `delivery_fee` and `min_delivery_order` are `numeric(10,2)` with `>= 0` checks; latitude and longitude are bare `double precision` | `20260707…_catalog.sql:9-22,120-129`                        |
| `admin_upsert_branch_working_hours(uuid, jsonb)` | `security definer`, `is_admin()` gate, upserts each submitted day, `on conflict (branch_id, day_of_week) do update`; granted to `authenticated`, revoked from public and anon                  | `20260820…_branch_delivery_rpcs.sql:178-234,324,333`        |
| `admin_add_delivery_area(uuid, text, text)`      | `security definer`, `is_admin()` gate, always inserts (no unique key), next `sort_order` from `max + 1`                                                                                        | `20260820…_branch_delivery_rpcs.sql:236-266,325,334`        |
| `branch_working_hours`                           | comment: advisory only, no order path reads it                                                                                                                                                 | `20260820…_branch_delivery_control.sql:96`                  |
| `normalize_branch_delivery_pause` trigger        | clears `delivery_closed_until` when the pause is off; a write of `true` over `true` changes nothing                                                                                            | `20260820…_branch_delivery_control.sql:171-195`             |

#### Foreign keys to `branches` (the delete cascade, F-WAD-01-005)

`on delete cascade`: `branch_product_availability` (`20260707…_catalog.sql:91`), `branch_delivery_zones` (`20260710…_delivery_zones.sql:32`), `campaigns` (`20260728…_discounts_campaigns.sql:52`), `staff_branch_assignments` (`20260820…_ops_branch_scoping.sql:40`), `branch_availability_events` (`20260820…_branch_availability_snooze.sql:80`), `branch_delivery_areas`, `branch_working_hours` and `branch_delivery_events` (`20260820…_branch_delivery_control.sql:63,85,101`), `branch_modifier_availability` (`20260820…_branch_modifier_availability.sql:23`), `loyalty_multipliers` (`20260910…_loyalty_multipliers.sql:87`), `branch_delivery_requests` (`20260916…_branch_delivery_requests.sql:43`), `branch_reference_entries` and `branch_reference_reveals` (`20260917…_branch_reference_entries.sql:49,82`), `branch_variant_availability` (`20260923…_branch_variant_availability.sql:52`).

`restrict` or no action: `orders` (`20260707…_orders.sql:18`), `checkout_sessions` (`20260712…_checkout_sessions.sql:35`). `set null`: the admin push table (`20260928…_admin_push_closure_notifications.sql:106`).

No `before delete` or `after delete` trigger on `branches` was found in the pinned or current migrations (searched for the pattern; the known insert/update triggers on `branches` were found by the same pattern as a positive). The Vault secret behind a reference entry is deleted only inside the entry-delete function (`20260917…_branch_reference_entries.sql:301-305`).

<!-- source: notes/schema-state/WAD-04.md -->

### WAD-04: schema objects these panels touch, and where each last changed

| Object                                                                                                                | Last defining migration (pinned tree)                                                                        | Read by                                                                   |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| `public.legal_documents` (table, RLS: public read of active rows, staff read, admin write)                            | `20260712140000_legal_documents.sql`; index only in `20260810130000_security_performance_hardening.sql`      | `LegalDocumentsPanel.tsx` through `legalDocs.list` and `legalDocs.update` |
| `public.loyalty_multipliers` (table; three CHECKs; three `on delete cascade` foreign keys; staff select, admin write) | `20260910120000_loyalty_multipliers.sql`; indexes added by `20261017120000_advisor_fixes.sql:215-217`        | `LoyaltyCampaignsPanel.tsx` through `loyaltyCampaigns`                    |
| `public.adjust_loyalty_points(uuid, integer, text)` (security definer, `is_admin()`, clamp at zero, ledger row)       | `20260707120900_loyalty_audit.sql:310-336`                                                                   | `LoyaltyLedgerSection.tsx` through `loyalty.adjustPoints`                 |
| `public.admin_loyalty_stats()` (security definer, `is_staff()`)                                                       | `20261008120000_admin_loyalty_stats.sql`                                                                     | `LoyaltyLedgerSection.tsx` through `loyalty.stats`                        |
| `public.profiles` ledger columns                                                                                      | read with a six-column select, `src/lib/api.ts:396`                                                          | `loyalty.loyaltyLedgerPage`                                               |
| `app_settings.discount_per_point` (`check >= 0`, default 0.10)                                                        | `20260707120600_app_settings.sql:19`                                                                         | `loyaltyStats.ts:44`, `LoyaltyLedgerSection.tsx:58`                       |
| Audit triggers (`audit_admin_action`)                                                                                 | `20261007120000_audit_trail.sql:350-382`: products, product_variants, coupons, categories, app_settings only | not applied to `legal_documents` or `loyalty_multipliers`                 |

Newer migrations in the current tree that name these objects: `20261019120000_loyalty_points_reservation.sql` (reserved points at checkout; does not redefine `adjust_loyalty_points`) and `20261021120000_catalog_delete_open_checkout_guard.sql` (lists `loyalty_multipliers` among tables it covers). Neither was read in full; neither changes a finding here.

## 7. Schema state from the slice records

The four largest migrations were read in slices. The `Schema state` section of each slice is kept as written; the rest of a slice (range read, unit verdicts, draft findings) stays in `notes/slices/`.

<!-- source: notes/slices/DBM-32-s1.md -->

### DBM-32 slice 1: `supabase/migrations/20261003120000_moyasar_only_payments.sql` lines 1-1889

##### Schema state (objects in lines 1-1889)

| Kind                    | Name                                                              | Here      | Effective?                                                                    |
| ----------------------- | ----------------------------------------------------------------- | --------- | ----------------------------------------------------------------------------- |
| do block                | ordering and money-path guard                                     | 144-205   | n/a (apply-time)                                                              |
| function                | `public.begin_session_attempt(uuid,text,text,integer)`            | 225       | yes: no later definition (`grep -l "function public.begin_session_attempt("`) |
| revoke / grant          | same                                                              | 330-331   | yes                                                                           |
| comment on function     | same                                                              | 333       | yes                                                                           |
| function                | `public.begin_payment_attempt(uuid,text,text,integer)`            | 346       | no: `20261012120000_cancelled_orders_guard.sql:506`                           |
| revoke / grant, comment | same                                                              | 432-435   | no: comment re-set at `20261012120000:594`                                    |
| comment on column       | `public.payment_records.provider_checkout_ref`                    | 438       | yes: no later comment                                                         |
| function                | `public.invoke_payment_refund_processor()`                        | 449       | yes: no later definition                                                      |
| revoke / grant, comment | same                                                              | 527-536   | yes                                                                           |
| function (trigger)      | `public.open_order_refund_record()`                               | 541       | no: `20261018120000_refund_cancelled_paid_orders.sql:235`                     |
| revoke / grant          | same                                                              | 580-581   | superseded with it                                                            |
| function                | `public.operations_health_snapshot_internal()`                    | 589       | no: `20261013120000:984`, then `20261016120000:1163`                          |
| revoke / grant, comment | same                                                              | 1710-1716 | no                                                                            |
| function                | `public.operations_alerts_render_event(text,text,text,text,text)` | 1723      | yes: no later definition                                                      |
| revoke / grant          | same                                                              | 1799-1802 | yes                                                                           |
| do block                | self-verification (continues into slice 2)                        | 1820      | n/a                                                                           |

No table, policy, index, trigger, cron job or Vault secret is created,
altered or dropped in this slice. The trigger `open_orders_refund_record`
keeps binding to the replaced function.

<!-- source: notes/slices/DBM-32-s2.md -->

### DBM-32 slice 2: `supabase/migrations/20261003120000_moyasar_only_payments.sql` lines 1890-2299

##### Schema state (objects in lines 1890-2299)

| Kind              | Name                                                         | Here      | Effective?                                                                    |
| ----------------- | ------------------------------------------------------------ | --------- | ----------------------------------------------------------------------------- |
| do block (verify) | `$verify$` remainder, assertions 6.4-6.11                    | 1890-2113 | n/a (apply-time)                                                              |
| do block (guard)  | `$confirm_pre$` pre-image check                              | 2149-2168 | n/a (apply-time)                                                              |
| function          | `public.confirm_order_payment(uuid,text,text,numeric,jsonb)` | 2170-2230 | yes: no later `function public.confirm_order_payment(` in supabase/migrations |
| revoke            | all on that function from `public, anon, authenticated`      | 2232      | yes                                                                           |
| grant             | execute on that function to `service_role`                   | 2233      | yes                                                                           |
| do block (verify) | `$confirm_verify$`                                           | 2241-2299 | n/a (apply-time)                                                              |

Writes performed by the function: `insert into public.payment_records`
(2206, `failed`, rolled back by 2208 — D2-1; 2211, `paid`, upsert on the
partial unique index `payment_records_provider_ref_idx (provider,
provider_ref) where provider_ref is not null`) and `update public.orders`
(2216, `payment_status`, `payment_provider`, `paid_at`, and the
`awaiting_payment` → `pending` sync release). No table, policy, index,
trigger, cron job or Vault secret is created, altered or dropped in this
slice. No `net.http_*` call. The file itself writes no data.

State machine touched: `orders.payment_status` `pending` → `paid`, made only
here (for the order-first flow), under `for update`; a second transition
attempt from `paid` is now refused. `lazywait_sync_state`
`awaiting_payment` → `pending` on the same update.

<!-- source: notes/slices/DBM-36-s1.md -->

### DBM-36 slice 1: `supabase/migrations/20261013120000_payment_refund_visibility.sql` lines 1-1750

##### Schema state (objects this slice creates, alters, drops or grants on)

| Kind     | Name                                                                | file:line | Effective                                                   |
| -------- | ------------------------------------------------------------------- | --------- | ----------------------------------------------------------- |
| function | `public.claim_order_refund(text)` (dropped)                         | 191       | yes (absent after this file; not re-created)                |
| function | `public.claim_order_refund(text, uuid[])` (created)                 | 193       | no, `20261016120000:264`                                    |
| revoke   | `claim_order_refund(text, uuid[])` from public, anon, authenticated | 266       | no, re-issued `20261016120000:344`                          |
| grant    | `claim_order_refund(text, uuid[])` execute to service_role          | 267       | no, re-issued `20261016120000:345`                          |
| index    | `public.integration_sync_logs_moyasar_unconfirmed_idx`              | 276       | yes                                                         |
| function | `public.order_integrity_watchdog()`                                 | 290       | no, `20261016120000:449`                                    |
| function | `public.operations_health_snapshot_internal()`                      | 984       | no, `20261016120000:1163` (grants at 2132-2135 are slice 2) |

The pre-image `do` block (104) reads only `pg_proc`. No data is written by
lines 1-1750 outside function bodies.

<!-- source: notes/slices/DBM-36-s2.md -->

### DBM-36 slice 2: `supabase/migrations/20261013120000_payment_refund_visibility.sql` lines 1751-2832

##### Schema state (objects lines 1751-2832 create, alter, drop or grant on)

| Kind     | Name                                                                                      | file:line | Effective                 |
| -------- | ----------------------------------------------------------------------------------------- | --------- | ------------------------- |
| function | `public.operations_health_snapshot_internal()` (body end)                                 | 984-2130  | no, `20261016120000:1163` |
| revoke   | `operations_health_snapshot_internal()` from public, anon, authenticated                  | 2132      | no, `20261016120000:2314` |
| grant    | `operations_health_snapshot_internal()` execute to service_role                           | 2134      | no, `20261016120000:2316` |
| comment  | `operations_health_snapshot_internal()`                                                   | 2137      | no, `20261016120000:2319` |
| function | `public.payments_needing_attention_internal(integer)`, SECURITY DEFINER, stable           | 2171      | yes (only definition)     |
| revoke   | `payments_needing_attention_internal(integer)` from public, anon, authenticated           | 2289      | yes                       |
| grant    | `payments_needing_attention_internal(integer)` execute to service_role                    | 2290      | yes                       |
| comment  | `payments_needing_attention_internal(integer)`                                            | 2292      | yes                       |
| function | `public.list_payments_needing_attention(integer)`, SECURITY DEFINER, stable, `is_admin()` | 2295      | yes (only definition)     |
| revoke   | `list_payments_needing_attention(integer)` from public, anon                              | 2309      | yes                       |
| grant    | `list_payments_needing_attention(integer)` execute to authenticated                       | 2310      | yes                       |
| comment  | `list_payments_needing_attention(integer)`                                                | 2312      | yes                       |
| do block | `$verify$` (reads catalog; one `set local role authenticated` call)                       | 2322      | n/a, runs once at apply   |
| do block | `$probe$` (writes fixtures inside an aborted sub-transaction, rollback proven)            | 2524      | n/a, runs once at apply   |

No data survives from lines 1751-2832: the only writes are the probe's
fixtures (2554-2641), aborted by `raise exception 'ROLLBACK_PROBE'` (2792) and
checked absent afterwards (2798-2809); only two sequence values advance.

<!-- source: notes/slices/DBM-38-s1.md -->

### DBM-38 slice 1: `supabase/migrations/20261016120000_refund_retry_backoff.sql` lines 1-1722

##### Schema state (objects this slice creates, alters, drops or grants on)

| Kind     | Name                                                                | file:line | Effective                                  |
| -------- | ------------------------------------------------------------------- | --------- | ------------------------------------------ |
| column   | `public.order_refunds.next_attempt_at timestamptz` (added)          | 220       | yes                                        |
| comment  | column `public.order_refunds.next_attempt_at`                       | 222       | yes                                        |
| function | `public.refund_retry_delay(integer)` (created)                      | 229       | yes                                        |
| revoke   | `refund_retry_delay(integer)` from public, anon, authenticated      | 242       | yes                                        |
| grant    | `refund_retry_delay(integer)` execute to service_role               | 243       | yes                                        |
| comment  | function `public.refund_retry_delay(integer)`                       | 245       | yes                                        |
| function | `public.claim_order_refund(text)` (dropped if present)              | 262       | yes (absent afterwards; replay state only) |
| function | `public.claim_order_refund(text, uuid[])` (replaced)                | 264       | yes                                        |
| revoke   | `claim_order_refund(text, uuid[])` from public, anon, authenticated | 344       | yes                                        |
| grant    | `claim_order_refund(text, uuid[])` execute to service_role          | 345       | yes                                        |
| function | `public.finalize_order_refund(uuid, text, text, text, text, text)`  | 356       | yes                                        |
| revoke   | `finalize_order_refund(...)` from public, anon, authenticated       | 435       | yes                                        |
| grant    | `finalize_order_refund(...)` execute to service_role                | 436       | yes                                        |
| function | `public.order_integrity_watchdog()` (replaced, ACL kept)            | 449       | yes                                        |
| function | `public.operations_health_snapshot_internal()` (replaced)           | 1163      | yes (its grants at 2314-2316 are slice 2)  |

The pre-image `do` block (122) reads only `pg_attribute` and `pg_proc`. No
data is written by lines 1-1722 outside function bodies; the temporary tables
`_det` and `_resolved` are created inside the watchdog body (546, 560) with
`on commit drop`.

<!-- source: notes/slices/DBM-38-s2.md -->

### DBM-38 slice 2: `supabase/migrations/20261016120000_refund_retry_backoff.sql` lines 1723-2718

##### Schema state (objects this slice creates, alters, drops or grants on)

| Kind     | Name                                                                     | file:line | Effective                                                                   |
| -------- | ------------------------------------------------------------------------ | --------- | --------------------------------------------------------------------------- |
| function | `public.operations_health_snapshot_internal()` body, second half         | 1723-2312 | yes (no later definer, see above)                                           |
| revoke   | `operations_health_snapshot_internal()` from public, anon, authenticated | 2314      | yes                                                                         |
| grant    | `operations_health_snapshot_internal()` execute to service_role          | 2316      | yes                                                                         |
| comment  | function `public.operations_health_snapshot_internal()`                  | 2319      | yes                                                                         |
| do block | `$verify$`: read-only catalog assertions                                 | 2329      | n/a (writes nothing)                                                        |
| do block | `$probe$`: fixtures in a sub-transaction, rolled back and proven         | 2508      | n/a (no persistent write; id sequences of the event and run tables advance) |

The probe writes, all rolled back:

- `public.branches` (2534);
- `public.orders` (2537);
- `public.order_refunds` (2551, 2576, 2594, 2598, 2659);
- `public.order_integrity_incidents` (2653).

It also causes writes, through the functions it calls, to
`order_integrity_runs`, `order_integrity_incidents`,
`order_integrity_alert_outbox` and `order_change_events`. The same rollback
removes them. The persistent residue is the id-sequence advance that
2494-2495 states.
