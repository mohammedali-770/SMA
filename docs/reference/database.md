<!-- ------------------------------------------------------------------
     GENERATED FILE — DO NOT EDIT.
     Regenerate with: npm run docs:generate
     CI fails if this file drifts from its source (npm run docs:check).
     Derived from: `supabase/migrations/*.sql`
     Describes the REPOSITORY, not live Production.
     ------------------------------------------------------------------ -->

# Database objects

Tables, functions, policies and triggers **as declared by the migrations in this repository**.

> This is a source-derived index, not a live schema dump. It is built by reading migration text, so it shows what the repository declares. For what Production actually holds — including migration-history rows that have no file here — see the dated read-only snapshot in [`../OWNER_ACTIONS.md`](../OWNER_ACTIONS.md) and [`../MIGRATION_RECONCILIATION_20260812.md`](../MIGRATION_RECONCILIATION_20260812.md). Never reconcile the two by applying anything.

Migration files in the repository: **209**. Earliest `20260707120000_extensions_enums_helpers.sql`, latest `20270105120000_fewer_lazywait_checks.sql`.

## Tables

The *RLS policies* column counts `create policy` statements across all migrations. A table showing **none declared** either is not client-reachable or is a genuine gap — check before assuming the former.

| Table | Created in | Later migrations altering it | RLS policies |
| --- | --- | --- | --- |
| `_safety_lock_probe` | `20270101120000_live_data_safety_lock.sql` | 0 | **none declared** |
| `account_deletion_requests` | `20260715120000_account_deletion.sql` | 0 | 2 |
| `account_deletion_resolution_audit` | `20260810120000_account_deletion_manual_review_resolution.sql` | 0 | 1 |
| `addresses` | `20260707120300_addresses.sql` | 0 | 2 |
| `admin_action_audit` | `20261007120000_audit_trail.sql` | 0 | 1 |
| `admin_push_outbox` | `20260928120000_admin_push_closure_notifications.sql` | 0 | **none declared** |
| `admin_push_subscriptions` | `20260927120000_admin_push_subscriptions.sql` | 0 | **none declared** |
| `app_settings` | `20260707120600_app_settings.sql` | 8 | 2 |
| `branch_availability_events` | `20260820110000_branch_availability_snooze.sql` | 1 | 1 |
| `branch_availability_runs` | `20260820111000_branch_availability_sweeper.sql` | 4 | **none declared** |
| `branch_delivery_areas` | `20260820120000_branch_delivery_control.sql` | 0 | 1 |
| `branch_delivery_events` | `20260820120000_branch_delivery_control.sql` | 0 | 1 |
| `branch_delivery_requests` | `20260916120000_branch_delivery_requests.sql` | 1 | 1 |
| `branch_delivery_zones` | `20260710120000_delivery_zones.sql` | 0 | 3 |
| `branch_modifier_availability` | `20260820140000_branch_modifier_availability.sql` | 0 | 2 |
| `branch_product_availability` | `20260707120200_catalog.sql` | 1 | 1 |
| `branch_reference_entries` | `20260917120000_branch_reference_entries.sql` | 1 | 1 |
| `branch_reference_reveals` | `20260917120000_branch_reference_entries.sql` | 1 | 1 |
| `branch_schedule_state` | `20261219120000_branch_hours_open_close.sql` | 0 | **none declared** |
| `branch_variant_availability` | `20260923120000_branch_variant_availability.sql` | 0 | 2 |
| `branch_working_hours` | `20260820120000_branch_delivery_control.sql` | 0 | 1 |
| `branches` | `20260707120200_catalog.sql` | 3 | 4 |
| `campaign_redemptions` | `20260728120000_discounts_campaigns.sql` | 0 | 1 |
| `campaigns` | `20260728120000_discounts_campaigns.sql` | 0 | 5 |
| `categories` | `20260707120200_catalog.sql` | 1 | 3 |
| `checkout_sessions` | `20260712160000_checkout_sessions.sql` | 3 | 1 |
| `comp_member_audit` | `20260826090000_comp_members.sql` | 1 | 1 |
| `comp_members` | `20260826090000_comp_members.sql` | 1 | 1 |
| `coupons` | `20260707120400_coupons.sql` | 1 | 1 |
| `first_order_claim_key` | `20261227120000_first_order_discount.sql` | 0 | **none declared** |
| `first_order_claims` | `20261227120000_first_order_discount.sql` | 0 | **none declared** |
| `first_order_gift_restart` | `20261231140000_first_order_gift_restart.sql` | 0 | **none declared** |
| `homepage_banners` | `20260712130000_homepage_banners.sql` | 2 | 5 |
| `integration_settings` | `20260707121000_integration_settings.sql` | 2 | **none declared** |
| `integration_sync_logs` | `20260707121300_payments_and_sync.sql` | 0 | 1 |
| `lazywait_catalog_items` | `20260708150000_lazywait_catalog_mapping.sql` | 1 | **none declared** |
| `lazywait_catalog_pulls` | `20260708150000_lazywait_catalog_mapping.sql` | 0 | **none declared** |
| `lazywait_snooze_sync_state` | `20261218120000_lazywait_snooze_webhook.sql` | 0 | **none declared** |
| `lazywait_sync_requests` | `20260720120000_lazywait_sync_scheduler.sql` | 0 | **none declared** |
| `legal_documents` | `20260712140000_legal_documents.sql` | 0 | 5 |
| `loyalty_multipliers` | `20260910120000_loyalty_multipliers.sql` | 0 | 4 |
| `loyalty_redemption_shortfalls` | `20261019120000_loyalty_points_reservation.sql` | 0 | 1 |
| `loyalty_transactions` | `20260707120900_loyalty_audit.sql` | 4 | 1 |
| `modifier_groups` | `20260707120200_catalog.sql` | 1 | 1 |
| `modifiers` | `20260707120200_catalog.sql` | 1 | 3 |
| `notification_log` | `20260714090000_push_notifications.sql` | 2 | 2 |
| `operations_alert_events` | `20260723090000_smart_operations_alerts_digest.sql` | 0 | **none declared** |
| `operations_alert_outbox` | `20260723090000_smart_operations_alerts_digest.sql` | 1 | **none declared** |
| `operations_alert_runs` | `20260723090000_smart_operations_alerts_digest.sql` | 0 | **none declared** |
| `operations_alert_settings` | `20260723090000_smart_operations_alerts_digest.sql` | 2 | **none declared** |
| `operations_alert_state` | `20260723090000_smart_operations_alerts_digest.sql` | 0 | **none declared** |
| `operations_digest_runs` | `20260723090000_smart_operations_alerts_digest.sql` | 0 | **none declared** |
| `ops_change_events` | `20260820130000_ops_change_events.sql` | 1 | 1 |
| `order_change_events` | `20260724200000_order_read_contracts.sql` | 0 | 1 |
| `order_input_fingerprints` | `20261024120000_cash_order_input_match_expired_session_lookup.sql` | 0 | **none declared** |
| `order_integrity_alert_outbox` | `20260721170000_order_integrity_watchdog.sql` | 0 | **none declared** |
| `order_integrity_config` | `20260721170000_order_integrity_watchdog.sql` | 0 | **none declared** |
| `order_integrity_incidents` | `20260721170000_order_integrity_watchdog.sql` | 0 | **none declared** |
| `order_integrity_runs` | `20260721170000_order_integrity_watchdog.sql` | 0 | **none declared** |
| `order_item_modifiers` | `20260707120500_orders.sql` | 0 | 2 |
| `order_items` | `20260707120500_orders.sql` | 2 | 2 |
| `order_refunds` | `20260724120000_order_confirmation_state_machine.sql` | 1 | 1 |
| `order_status_audit` | `20261007120000_audit_trail.sql` | 0 | 1 |
| `order_suggestion_lines` | `20261224120000_suggestion_sales.sql` | 0 | **none declared** |
| `orders` | `20260707120500_orders.sql` | 8 | 2 |
| `otp_challenges` | `20260710140000_whatsapp_otp.sql` | 1 | **none declared** |
| `otp_send_reservations` | `20260831130000_otp_login_rate_limit.sql` | 0 | **none declared** |
| `payment_records` | `20260707121300_payments_and_sync.sql` | 4 | 1 |
| `pos_link_checks` | `20270104120000_link_lost_pos_orders.sql` | 0 | **none declared** |
| `pos_payment_checks` | `20261220120000_pos_payment_status.sql` | 0 | **none declared** |
| `product_modifier_groups` | `20260707120200_catalog.sql` | 1 | 1 |
| `product_variants` | `20260824120000_product_variants.sql` | 0 | 4 |
| `products` | `20260707120200_catalog.sql` | 5 | 3 |
| `profiles` | `20260707120100_profiles.sql` | 2 | 2 |
| `push_devices` | `20260714090000_push_notifications.sql` | 0 | 4 |
| `role_change_audit` | `20260810140000_staff_role_administration.sql` | 0 | 1 |
| `staff_branch_assignments` | `20260820100500_ops_branch_scoping.sql` | 0 | 1 |
| `staff_mfa_pin_audit` | `20261203120000_staff_mfa_pinned_factor.sql` | 0 | **none declared** |
| `staff_mfa_pins` | `20261203120000_staff_mfa_pinned_factor.sql` | 0 | **none declared** |
| `whatsapp_message_logs` | `20260710140000_whatsapp_otp.sql` | 0 | 1 |

## Functions and RPCs

A function defined by more than one migration has been redefined; the last definition wins. Several of these are `security definer`, which means they run with the definer’s rights rather than the caller’s — read the migration before changing one.

| Function | Definitions | Last defined in |
| --- | --- | --- |
| `aal_claim_satisfies_staff_mfa` | 1 | `20260810142000_staff_mfa_aal2.sql` |
| `account_capturable_checkout_sessions` | 1 | `20261206120000_erasure_capturable_sessions.sql` |
| `address_description_is_usable` | 3 | `20261005120000_server_input_bounds.sql` |
| `adjust_loyalty_points` | 2 | `20260707120900_loyalty_audit.sql` |
| `admin_add_delivery_area` | 1 | `20260820120500_branch_delivery_rpcs.sql` |
| `admin_clear_staff_branch` | 1 | `20260820100500_ops_branch_scoping.sql` |
| `admin_coupon_usage_counts` | 1 | `20260919120000_security_audit_db_hardening.sql` |
| `admin_delete_branch_reference` | 1 | `20260917120000_branch_reference_entries.sql` |
| `admin_delete_delivery_area` | 1 | `20260820120500_branch_delivery_rpcs.sql` |
| `admin_lazywait_sync_monitor` | 1 | `20261009120000_admin_lazywait_sync_monitor.sql` |
| `admin_list_comp_member_audit` | 2 | `20260827100000_comp_members_by_phone.sql` |
| `admin_list_comp_members` | 2 | `20260827100000_comp_members_by_phone.sql` |
| `admin_list_orders` | 1 | `20260724200000_order_read_contracts.sql` |
| `admin_list_orders_for_range` | 1 | `20260806130000_admin_ranged_orders_and_stats.sql` |
| `admin_list_orders_with_items` | 5 | `20261006120000_rls_initplan_live_board_order_year.sql` |
| `admin_list_role_change_audit` | 1 | `20260810141000_staff_access_directory.sql` |
| `admin_list_staff` | 2 | `20261203120000_staff_mfa_pinned_factor.sql` |
| `admin_loyalty_stats` | 1 | `20261008120000_admin_loyalty_stats.sql` |
| `admin_mark_pos_handled_manually` | 1 | `20261210120000_parked_order_exits.sql` |
| `admin_order_stats` | 1 | `20260806130000_admin_ranged_orders_and_stats.sql` |
| `admin_pin_staff_factor` | 1 | `20261203120000_staff_mfa_pinned_factor.sql` |
| `admin_push_availability_copy` | 1 | `20260928120000_admin_push_closure_notifications.sql` |
| `admin_push_delivery_copy` | 1 | `20260928120000_admin_push_closure_notifications.sql` |
| `admin_push_duration_ar` | 1 | `20260928120000_admin_push_closure_notifications.sql` |
| `admin_push_duration_en` | 1 | `20260928120000_admin_push_closure_notifications.sql` |
| `admin_push_enqueue_availability` | 1 | `20260928120000_admin_push_closure_notifications.sql` |
| `admin_push_enqueue_delivery` | 1 | `20260928120000_admin_push_closure_notifications.sql` |
| `admin_push_state` | 1 | `20260927120000_admin_push_subscriptions.sql` |
| `admin_search_role_candidates` | 3 | `20261214120000_admin_audit_coverage.sql` |
| `admin_set_comp_member` | 2 | `20260827100000_comp_members_by_phone.sql` |
| `admin_set_order_status` | 5 | `20261208120000_order_give_up_returns.sql` |
| `admin_set_staff_branch` | 1 | `20260820100500_ops_branch_scoping.sql` |
| `admin_set_user_role` | 1 | `20260810140000_staff_role_administration.sql` |
| `admin_suggestion_sales` | 1 | `20261224120000_suggestion_sales.sql` |
| `admin_update_delivery_area` | 1 | `20260820120500_branch_delivery_rpcs.sql` |
| `admin_upsert_branch_reference` | 1 | `20260917120000_branch_reference_entries.sql` |
| `admin_upsert_branch_working_hours` | 1 | `20260820120500_branch_delivery_rpcs.sql` |
| `anonymize_account_data` | 6 | `20261216120000_erasure_and_retention.sql` |
| `apply_branch_schedule` | 1 | `20261219120000_branch_hours_open_close.sql` |
| `apply_lazywait_snoozes` | 1 | `20261217120000_lazywait_snooze_sync.sql` |
| `assert_order_item_modifier_contract` | 1 | `20260810132000_order_modifier_contract.sql` |
| `audit_admin_table_change` | 1 | `20261007120000_audit_trail.sql` |
| `audit_order_status_change` | 1 | `20261007120000_audit_trail.sql` |
| `audit_rows_are_append_only` | 1 | `20261007120000_audit_trail.sql` |
| `begin_checkout_session` | 7 | `20261209120000_card_coupon_reservation.sql` |
| `begin_lazywait_create_attempt` | 3 | `20261022120000_pos_resend_refund_guards.sql` |
| `begin_payment_attempt` | 3 | `20261012120000_cancelled_orders_guard.sql` |
| `begin_session_attempt` | 3 | `20261019120000_loyalty_points_reservation.sql` |
| `branch_availability_sweep` | 5 | `20260923120000_branch_variant_availability.sql` |
| `branch_is_within_hours` | 1 | `20261219120000_branch_hours_open_close.sql` |
| `branch_reference_reveal` | 1 | `20260917120000_branch_reference_entries.sql` |
| `caller_can_read_order` | 1 | `20260724200000_order_read_contracts.sql` |
| `cancel_branch_delivery_request` | 1 | `20260916120000_branch_delivery_requests.sql` |
| `checkout_input_fingerprint` | 1 | `20261024120000_cash_order_input_match_expired_session_lookup.sql` |
| `checkout_session_drop_attempt_records` | 1 | `20261023120000_payment_records_retention_and_limits.sql` |
| `checkout_session_may_still_capture` | 1 | `20261021120000_catalog_delete_open_checkout_guard.sql` |
| `checkout_snapshot_references_catalog` | 1 | `20261021120000_catalog_delete_open_checkout_guard.sql` |
| `checkout_snapshot_without_personal_data` | 1 | `20261216120000_erasure_and_retention.sql` |
| `claim_admin_push_notifications` | 1 | `20260928120000_admin_push_closure_notifications.sql` |
| `claim_comp_membership` | 1 | `20260827100000_comp_members_by_phone.sql` |
| `claim_due_account_deletions` | 1 | `20260715120000_account_deletion.sql` |
| `claim_lazywait_sync_batch` | 4 | `20261012120000_cancelled_orders_guard.sql` |
| `claim_lazywait_sync_one` | 4 | `20261012120000_cancelled_orders_guard.sql` |
| `claim_operations_alert_emails` | 1 | `20260903120000_operations_alert_email_dispatch.sql` |
| `claim_order_refund` | 4 | `20261022120000_pos_resend_refund_guards.sql` |
| `claim_payment_reconcile_batch` | 1 | `20261202120000_payment_reconcile_sweep.sql` |
| `claim_pos_link_checks` | 1 | `20270104120000_link_lost_pos_orders.sql` |
| `claim_pos_payment_checks` | 2 | `20270105120000_fewer_lazywait_checks.sql` |
| `claim_pos_sync_notification` | 1 | `20260721120000_lazywait_confirmation_lifecycle.sql` |
| `clear_branch_delivery_pause` | 1 | `20260820120500_branch_delivery_rpcs.sql` |
| `clear_branch_delivery_zone` | 1 | `20260710120000_delivery_zones.sql` |
| `clear_delivery_area_disabled` | 1 | `20260820120500_branch_delivery_rpcs.sql` |
| `clear_lazywait_mapping` | 2 | `20260824120000_product_variants.sql` |
| `clear_modifier_snooze` | 1 | `20260820140000_branch_modifier_availability.sql` |
| `clear_product_snooze` | 1 | `20260820110500_branch_availability_rpcs.sql` |
| `clear_staff_mfa_pin_on_demotion` | 1 | `20261203120000_staff_mfa_pinned_factor.sql` |
| `clear_variant_snooze` | 1 | `20260923120000_branch_variant_availability.sql` |
| `complete_paid_orders` | 1 | `20261221120000_complete_paid_orders.sql` |
| `compute_campaign_discount` | 2 | `20260920120000_promo_disclosure_hardening.sql` |
| `compute_order_snapshot` | 9 | `20260924120000_place_order_variant_availability.sql` |
| `confirm_order_payment` | 4 | `20261003120000_moyasar_only_payments.sql` |
| `coupon_uses_reserved` | 1 | `20261209120000_card_coupon_reservation.sql` |
| `create_account_deletion_request` | 1 | `20260715120000_account_deletion.sql` |
| `current_app_role` | 1 | `20260707120100_profiles.sql` |
| `current_staff_branch_id` | 1 | `20260820100500_ops_branch_scoping.sql` |
| `customer_manual_pos_resend_eligibility` | 1 | `20260813143000_manual_only_pos_resend.sql` |
| `customer_order_state` | 2 | `20260828090000_customer_order_state_inflight.sql` |
| `customer_pos_resend_eligibility` | 1 | `20260724120000_order_confirmation_state_machine.sql` |
| `customer_pos_resend_limit` | 1 | `20260724120000_order_confirmation_state_machine.sql` |
| `customer_pos_resend_window` | 1 | `20260724120000_order_confirmation_state_machine.sql` |
| `customer_push_device_counts` | 1 | `20261010120000_customer_push_device_counts.sql` |
| `deactivate_push_device` | 2 | `20260919120000_security_audit_db_hardening.sql` |
| `delete_admin_push_subscription` | 1 | `20260927120000_admin_push_subscriptions.sql` |
| `emit_branch_availability_event` | 1 | `20260820110000_branch_availability_snooze.sql` |
| `emit_branch_delivery_event` | 1 | `20260820120000_branch_delivery_control.sql` |
| `emit_delivery_area_event` | 1 | `20260820120000_branch_delivery_control.sql` |
| `emit_modifier_availability_event` | 1 | `20260820140000_branch_modifier_availability.sql` |
| `emit_ops_change_event` | 1 | `20260820130000_ops_change_events.sql` |
| `emit_order_change_event` | 1 | `20260724200000_order_read_contracts.sql` |
| `emit_variant_availability_event` | 1 | `20260923120000_branch_variant_availability.sql` |
| `enforce_account_deletion_lock` | 1 | `20260715130000_account_deletion_lock.sql` |
| `enforce_address_bounds` | 1 | `20261005120000_server_input_bounds.sql` |
| `enforce_address_description` | 1 | `20260724170000_require_address_description.sql` |
| `enforce_checkout_session_item_notes` | 1 | `20261023120000_payment_records_retention_and_limits.sql` |
| `enforce_customer_manual_resend_limit` | 1 | `20260813143000_manual_only_pos_resend.sql` |
| `enforce_new_order_item_modifier_contract` | 1 | `20260810132000_order_modifier_contract.sql` |
| `enforce_order_item_note` | 1 | `20260821170000_order_item_notes.sql` |
| `enforce_order_note` | 1 | `20260819120000_order_note_length_limit.sql` |
| `enforce_profile_text_bounds` | 1 | `20261005120000_server_input_bounds.sql` |
| `enforce_refund_state_transition` | 1 | `20260724120000_order_confirmation_state_machine.sql` |
| `enforce_single_default_address` | 1 | `20260801120000_address_single_default.sql` |
| `expire_stale_order_refund_claims` | 1 | `20260729090000_payment_refund_scheduler.sql` |
| `export_my_data` | 2 | `20261014120000_export_my_data_payments.sql` |
| `finalize_admin_push_notification` | 1 | `20260928120000_admin_push_closure_notifications.sql` |
| `finalize_checkout_session` | 2 | `20260712170000_checkout_sessions_hardening.sql` |
| `finalize_operations_alert_email` | 1 | `20260903120000_operations_alert_email_dispatch.sql` |
| `finalize_order_refund` | 2 | `20261016120000_refund_retry_backoff.sql` |
| `finalize_pos_sync_notification` | 1 | `20260721120000_lazywait_confirmation_lifecycle.sql` |
| `first_order_offer` | 1 | `20261227120000_first_order_discount.sql` |
| `first_order_phone_key` | 1 | `20261227120000_first_order_discount.sql` |
| `first_order_refusal` | 3 | `20261231140000_first_order_gift_restart.sql` |
| `guard_address_delete_live_checkout` | 1 | `20260801120100_checkout_session_address_fk_set_null.sql` |
| `guard_catalog_delete_open_checkout` | 1 | `20261021120000_catalog_delete_open_checkout_guard.sql` |
| `guard_order_progress_refund` | 2 | `20261208120000_order_give_up_returns.sql` |
| `guard_used_coupon_identity` | 1 | `20260810100500_coupon_code_identity_guard.sql` |
| `handle_auth_user_phone_confirmed` | 2 | `20260827100000_comp_members_by_phone.sql` |
| `handle_new_user` | 4 | `20261005120000_server_input_bounds.sql` |
| `has_active_account_deletion` | 1 | `20260715130000_account_deletion_lock.sql` |
| `import_lazywait_addon_groups` | 1 | `20260826080000_import_lazywait_addon_groups.sql` |
| `import_lazywait_catalog` | 4 | `20261124130000_catalog_image_url_checks.sql` |
| `insert_order_from_snapshot` | 8 | `20261205120000_money_path_residuals.sql` |
| `invoke_account_deletion_processor` | 1 | `20260716180000_account_deletion_scheduler_job.sql` |
| `invoke_admin_push_dispatch` | 1 | `20260928120000_admin_push_closure_notifications.sql` |
| `invoke_lazywait_snooze_sync` | 1 | `20261217120000_lazywait_snooze_sync.sql` |
| `invoke_lazywait_sync_processor` | 2 | `20261204120000_lazywait_reap_when_worker_unreachable.sql` |
| `invoke_operations_alert_dispatch` | 1 | `20260903130000_operations_alert_dispatch_scheduler.sql` |
| `invoke_payment_reconcile_processor` | 1 | `20261202120000_payment_reconcile_sweep.sql` |
| `invoke_payment_refund_processor` | 2 | `20261003120000_moyasar_only_payments.sql` |
| `is_admin` | 3 | `20261203120000_staff_mfa_pinned_factor.sql` |
| `is_branch_operator` | 1 | `20260820100500_ops_branch_scoping.sql` |
| `is_call_center` | 1 | `20260820100500_ops_branch_scoping.sql` |
| `is_https_image_url` | 2 | `20261215120000_image_url_check_strict.sql` |
| `is_ops_operator` | 1 | `20260820100500_ops_branch_scoping.sql` |
| `is_staff` | 3 | `20261203120000_staff_mfa_pinned_factor.sql` |
| `jwt_has_aal2` | 1 | `20260810142000_staff_mfa_aal2.sql` |
| `kick_free_order_pos_send` | 1 | `20261226120000_free_order_instant_pos_send.sql` |
| `kick_lazywait_sync_for_order` | 1 | `20261226120000_free_order_instant_pos_send.sql` |
| `lazywait_mapping_status` | 1 | `20260708150000_lazywait_catalog_mapping.sql` |
| `lazywait_pos_ref_is_usable` | 1 | `20260721120000_lazywait_confirmation_lifecycle.sql` |
| `lazywait_reap_without_worker` | 1 | `20261204120000_lazywait_reap_when_worker_unreachable.sql` |
| `lazywait_requeue_eligibility` | 3 | `20261210120000_parked_order_exits.sql` |
| `lazywait_snooze_checks_wanted` | 1 | `20261223120000_lazywait_snooze_closed_pause.sql` |
| `lazywait_sync_health_summary` | 1 | `20260721150000_lazywait_sync_health_summary.sql` |
| `list_failed_order_refunds` | 1 | `20260724120000_order_confirmation_state_machine.sql` |
| `list_integration_settings` | 1 | `20260707121000_integration_settings.sql` |
| `list_payments_needing_attention` | 1 | `20261013120000_payment_refund_visibility.sql` |
| `list_pos_confirmation_required` | 1 | `20260721120000_lazywait_confirmation_lifecycle.sql` |
| `loyalty_multiplier_for` | 1 | `20260910120000_loyalty_multipliers.sql` |
| `loyalty_next_expiry_on` | 1 | `20260909120000_loyalty_expiry.sql` |
| `loyalty_points_reserved` | 1 | `20261019120000_loyalty_points_reservation.sql` |
| `loyalty_safe_reason` | 2 | `20270103120000_short_order_numbers.sql` |
| `mark_phone_verified` | 2 | `20260827100000_comp_members_by_phone.sql` |
| `normalize_branch_availability` | 1 | `20260820110000_branch_availability_snooze.sql` |
| `normalize_branch_delivery_pause` | 1 | `20260820120000_branch_delivery_control.sql` |
| `normalize_delivery_area` | 1 | `20260820120000_branch_delivery_control.sql` |
| `normalize_known_pos_failure_for_manual_resend` | 1 | `20260813143000_manual_only_pos_resend.sql` |
| `normalize_ksa_e164` | 1 | `20260806120000_erasure_phone_normalization.sql` |
| `normalize_manual_pos_sync_notification` | 1 | `20260813143000_manual_only_pos_resend.sql` |
| `normalize_modifier_availability` | 1 | `20260820140000_branch_modifier_availability.sql` |
| `normalize_variant_availability` | 1 | `20260923120000_branch_variant_availability.sql` |
| `note_manual_branch_open_close` | 1 | `20261219120000_branch_hours_open_close.sql` |
| `open_order_refund_record` | 3 | `20261018120000_refund_cancelled_paid_orders.sql` |
| `operations_alert_settings_get` | 1 | `20260723090000_smart_operations_alerts_digest.sql` |
| `operations_alert_settings_safe` | 1 | `20260723090000_smart_operations_alerts_digest.sql` |
| `operations_alert_settings_update` | 2 | `20260903120000_operations_alert_email_dispatch.sql` |
| `operations_alert_timeline` | 1 | `20260723090000_smart_operations_alerts_digest.sql` |
| `operations_alerts_admin_summary` | 1 | `20260723090000_smart_operations_alerts_digest.sql` |
| `operations_alerts_apply_rollup_correlation` | 1 | `20260914120000_platform_rollup_suppression.sql` |
| `operations_alerts_derive` | 5 | `20260914120000_platform_rollup_suppression.sql` |
| `operations_alerts_derive_pre_stranded` | 5 | `20261216120000_erasure_and_retention.sql` |
| `operations_alerts_dispatch_recipients` | 1 | `20260903120000_operations_alert_email_dispatch.sql` |
| `operations_alerts_evaluate` | 1 | `20260723090000_smart_operations_alerts_digest.sql` |
| `operations_alerts_list` | 1 | `20260723090000_smart_operations_alerts_digest.sql` |
| `operations_alerts_outbox_for_event` | 3 | `20260913120000_alert_recovery_email_pairing.sql` |
| `operations_alerts_render_event` | 5 | `20261212120000_order_integrity_alert_per_rule.sql` |
| `operations_alerts_safe_bool` | 1 | `20260723090000_smart_operations_alerts_digest.sql` |
| `operations_alerts_safe_int` | 1 | `20260723090000_smart_operations_alerts_digest.sql` |
| `operations_alerts_sanitize_evidence` | 1 | `20260723090000_smart_operations_alerts_digest.sql` |
| `operations_alerts_state_label` | 1 | `20260723090000_smart_operations_alerts_digest.sql` |
| `operations_daily_email_data` | 1 | `20261228120000_daily_email_data.sql` |
| `operations_digest_build` | 2 | `20260915120000_digest_external_delivery_line.sql` |
| `operations_digest_generate` | 2 | `20260903120000_operations_alert_email_dispatch.sql` |
| `operations_digest_list` | 1 | `20260723090000_smart_operations_alerts_digest.sql` |
| `operations_digest_preview` | 1 | `20260723090000_smart_operations_alerts_digest.sql` |
| `operations_health_overall_state` | 2 | `20260807150000_order_flow_health_card.sql` |
| `operations_health_snapshot_internal` | 11 | `20261216120000_erasure_and_retention.sql` |
| `operations_health_summary` | 2 | `20260723090000_smart_operations_alerts_digest.sql` |
| `order_integrity_acknowledge_incident` | 1 | `20260721170000_order_integrity_watchdog.sql` |
| `order_integrity_admin_summary` | 1 | `20260721170000_order_integrity_watchdog.sql` |
| `order_integrity_health_summary` | 4 | `20261212120000_order_integrity_alert_per_rule.sql` |
| `order_integrity_incident_timeline` | 1 | `20260721170000_order_integrity_watchdog.sql` |
| `order_integrity_list_incidents` | 1 | `20260721170000_order_integrity_watchdog.sql` |
| `order_integrity_suppress_incident` | 1 | `20260721170000_order_integrity_watchdog.sql` |
| `order_integrity_watchdog` | 6 | `20261210120000_parked_order_exits.sql` |
| `order_item_note_is_acceptable` | 1 | `20260821170000_order_item_notes.sql` |
| `order_note_is_acceptable` | 1 | `20260819120000_order_note_length_limit.sql` |
| `order_note_normalized` | 1 | `20260819120000_order_note_length_limit.sql` |
| `order_refund_due` | 1 | `20260724120000_order_confirmation_state_machine.sql` |
| `otp_begin_send` | 2 | `20260831130000_otp_login_rate_limit.sql` |
| `otp_consume` | 1 | `20260710140000_whatsapp_otp.sql` |
| `otp_get_active_challenge` | 1 | `20260710140000_whatsapp_otp.sql` |
| `otp_increment_attempt` | 1 | `20260710140000_whatsapp_otp.sql` |
| `otp_release_send` | 1 | `20260831130000_otp_login_rate_limit.sql` |
| `otp_reserve_send` | 1 | `20260831130000_otp_login_rate_limit.sql` |
| `pause_delivery_until` | 1 | `20270101130000_safwa_delivery_night_cutoff.sql` |
| `payments_needing_attention_internal` | 1 | `20261013120000_payment_refund_visibility.sql` |
| `place_customer_order` | 4 | `20261024120000_cash_order_input_match_expired_session_lookup.sql` |
| `place_order` | 21 | `20261209120000_card_coupon_reservation.sql` |
| `point_in_active_delivery_zone` | 1 | `20260710120000_delivery_zones.sql` |
| `pos_confirmation_channel_active` | 1 | `20260724120000_order_confirmation_state_machine.sql` |
| `pos_link_check_open` | 1 | `20270104120000_link_lost_pos_orders.sql` |
| `pos_link_checks_due` | 1 | `20270104120000_link_lost_pos_orders.sql` |
| `pos_next_attempt_at` | 1 | `20260721120000_lazywait_confirmation_lifecycle.sql` |
| `pos_orders_awaiting_link` | 1 | `20270104120000_link_lost_pos_orders.sql` |
| `pos_payment_checks_due` | 3 | `20270105120000_fewer_lazywait_checks.sql` |
| `pos_sync_status_matches` | 2 | `20261207120000_pos_failed_matches_unscheduled_failed.sql` |
| `preview_loyalty_points` | 1 | `20260908120000_loyalty_item_exclusion.sql` |
| `profile_name_has_control_chars` | 1 | `20261005120000_server_input_bounds.sql` |
| `profile_name_normalized` | 1 | `20261005120000_server_input_bounds.sql` |
| `prune_checkout_session_personal_data` | 1 | `20261216120000_erasure_and_retention.sql` |
| `prune_operational_run_history` | 1 | `20261001120000_prune_operational_run_history.sql` |
| `purge_expired_otp_records` | 1 | `20260911120000_otp_retention_sweep.sql` |
| `reap_stale_lazywait_syncs` | 2 | `20260721120000_lazywait_confirmation_lifecycle.sql` |
| `record_admin_action` | 1 | `20261007120000_audit_trail.sql` |
| `record_lazywait_sync` | 3 | `20260721130000_lazywait_synced_ref_guard.sql` |
| `record_order_suggestions` | 1 | `20261224120000_suggestion_sales.sql` |
| `record_order_sync` | 1 | `20260707121300_payments_and_sync.sql` |
| `record_pos_link_check` | 1 | `20270104120000_link_lost_pos_orders.sql` |
| `record_pos_order_state` | 2 | `20261231130000_pos_cancel_cancels_order.sql` |
| `record_pos_payment` | 1 | `20261220120000_pos_payment_status.sql` |
| `record_whatsapp_message` | 1 | `20260710140000_whatsapp_otp.sql` |
| `refund_retry_delay` | 1 | `20261016120000_refund_retry_backoff.sql` |
| `register_push_device` | 1 | `20260714090000_push_notifications.sql` |
| `release_operations_alert_email` | 1 | `20260903120000_operations_alert_email_dispatch.sql` |
| `release_pos_sync_notification` | 1 | `20260721120000_lazywait_confirmation_lifecycle.sql` |
| `reorder_categories` | 1 | `20260827150000_menu_display_order.sql` |
| `reorder_products` | 1 | `20260827150000_menu_display_order.sql` |
| `request_branch_delivery_pause` | 1 | `20260916120000_branch_delivery_requests.sql` |
| `request_customer_pos_resend` | 4 | `20261022120000_pos_resend_refund_guards.sql` |
| `request_lazywait_snooze_sync` | 1 | `20261218120000_lazywait_snooze_webhook.sql` |
| `request_pos_payment_check` | 3 | `20270104120000_link_lost_pos_orders.sql` |
| `requeue_lazywait_order` | 7 | `20261213120000_requeue_refund_wording.sql` |
| `resolve_account_deletion_request` | 1 | `20260810120000_account_deletion_manual_review_resolution.sql` |
| `resolve_branch_delivery_request` | 1 | `20260916120000_branch_delivery_requests.sql` |
| `restart_first_order_gift` | 1 | `20261231140000_first_order_gift_restart.sql` |
| `return_order_give_up` | 1 | `20261208120000_order_give_up_returns.sql` |
| `run_lazywait_snooze_sync_if_due` | 2 | `20261223120000_lazywait_snooze_closed_pause.sql` |
| `run_loyalty_expiry` | 1 | `20260909120000_loyalty_expiry.sql` |
| `run_pos_payment_sync_if_due` | 2 | `20270104120000_link_lost_pos_orders.sql` |
| `safety` | 1 | `20270101120000_live_data_safety_lock.sql` |
| `safety_unlock` | 1 | `20270101120000_live_data_safety_lock.sql` |
| `save_admin_push_subscription` | 1 | `20260927120000_admin_push_subscriptions.sql` |
| `set_branch_delivery_pause` | 1 | `20260820120500_branch_delivery_rpcs.sql` |
| `set_branch_delivery_zone` | 1 | `20260710120000_delivery_zones.sql` |
| `set_delivery_area_disabled` | 1 | `20260820120500_branch_delivery_rpcs.sql` |
| `set_lazywait_initial_sync` | 3 | `20260827120000_lazywait_delivery_sync.sql` |
| `set_lazywait_mapping` | 2 | `20260824120000_product_variants.sql` |
| `set_loyalty_expiry_next_run` | 1 | `20260909120000_loyalty_expiry.sql` |
| `set_loyalty_safe_reason` | 2 | `20260724190000_loyalty_reason_history_safe.sql` |
| `set_modifier_snooze` | 1 | `20260820140000_branch_modifier_availability.sql` |
| `set_order_number` | 5 | `20270103120000_short_order_numbers.sql` |
| `set_order_refund_enrollment` | 3 | `20261018120000_refund_cancelled_paid_orders.sql` |
| `set_payment_settings` | 1 | `20260709140000_payment_methods.sql` |
| `set_pos_sync_deadline` | 1 | `20260721120000_lazywait_confirmation_lifecycle.sql` |
| `set_product_snooze` | 1 | `20260820110500_branch_availability_rpcs.sql` |
| `set_updated_at` | 2 | `20260709120000_sec_trigger_search_path.sql` |
| `set_variant_snooze` | 1 | `20260923120000_branch_variant_availability.sql` |
| `signal_area_change` | 1 | `20260820130000_ops_change_events.sql` |
| `signal_availability_change` | 1 | `20260820130000_ops_change_events.sql` |
| `signal_delivery_change` | 1 | `20260820130000_ops_change_events.sql` |
| `signal_modifier_availability_change` | 1 | `20260820140000_branch_modifier_availability.sql` |
| `signal_variant_availability_change` | 1 | `20260923120000_branch_variant_availability.sql` |
| `staff_factor_pinned` | 1 | `20261203120000_staff_mfa_pinned_factor.sql` |
| `staff_factor_pinned_for` | 1 | `20261203120000_staff_mfa_pinned_factor.sql` |
| `staff_mfa_status` | 1 | `20261203120000_staff_mfa_pinned_factor.sql` |
| `stamp_payment_record_ts` | 1 | `20260712120000_tap_payments.sql` |
| `tap_begin_payment_attempt` | 2 | `20260724180000_tap_reference_order_opaque.sql` |
| `tap_begin_session_attempt` | 2 | `20260712170000_checkout_sessions_hardening.sql` |
| `text_has_internal_order_number` | 2 | `20270103120000_short_order_numbers.sql` |
| `track_first_order_claim` | 1 | `20261227120000_first_order_discount.sql` |
| `upsert_integration_settings` | 4 | `20260710170000_email_integration.sql` |
| `validate_coupon` | 3 | `20261227120000_first_order_discount.sql` |
| `validate_pos_sync_notification_before_send` | 1 | `20260721120000_lazywait_confirmation_lifecycle.sql` |
| `verify_account_deletion_process_secret` | 1 | `20260716160000_account_deletion_scheduler_auth.sql` |
| `verify_admin_push_dispatch_signature` | 1 | `20260928120000_admin_push_closure_notifications.sql` |
| `verify_operations_alert_dispatch_signature` | 1 | `20260903130000_operations_alert_dispatch_scheduler.sql` |
| `whatsapp_login_enabled` | 2 | `20260710160000_fix_whatsapp_login_review.sql` |

## Triggers

91 trigger names are declared across the migration set: `aa_normalize_known_pos_failure_for_manual_resend`, `admin_push_enqueue_availability`, `admin_push_enqueue_delivery`, `append_only_rows`, `append_only_truncate`, `audit_admin_action`, `audit_order_status_change`, `branches_manual_open_close`, `emit_branch_availability_event`, `emit_branch_delivery_event`, `emit_delivery_area_event`, `emit_modifier_availability_event`, `emit_orders_change_event`, `emit_variant_availability_event`, `enforce_customer_manual_resend_limit`, `enforce_deletion_lock_addresses`, `enforce_deletion_lock_checkout_sessions`, `enforce_deletion_lock_orders`, `enforce_deletion_lock_push_devices`, `enforce_orders_refund_transition`, `guard_used_coupon_identity`, `normalize_branch_availability`, `normalize_branch_delivery_pause`, `normalize_delivery_area`, `normalize_manual_pos_sync_notification`, `normalize_modifier_availability`, `normalize_variant_availability`, `on_auth_user_created`, `on_auth_user_phone_confirmed`, `open_orders_refund_record`, `orders_first_order_claim`, `orders_first_order_release`, `orders_kick_free_order_pos_send`, `profiles_clear_staff_mfa_pin`, `set_account_deletion_requests_updated_at`, `set_addresses_updated_at`, `set_admin_push_outbox_updated_at`, `set_admin_push_subscriptions_updated_at`, `set_app_settings_loyalty_expiry_next_run`, `set_app_settings_updated_at`, `set_branch_delivery_areas_updated_at`, `set_branch_delivery_zones_updated_at`, `set_branch_modifier_availability_updated_at`, `set_branch_variant_availability_updated_at`, `set_branch_working_hours_updated_at`, `set_campaigns_updated_at`, `set_checkout_sessions_updated_at`, `set_comp_members_updated_at`, `set_coupons_updated_at`, `set_homepage_banners_updated_at`, `set_integration_settings_updated_at`, `set_legal_documents_updated_at`, `set_loyalty_multipliers_updated_at`, `set_loyalty_transactions_safe_reason`, `set_notification_log_updated_at`, `set_operations_alert_outbox_updated_at`, `set_operations_alert_settings_updated_at`, `set_operations_alert_state_updated_at`, `set_order_refunds_updated_at`, `set_orders_lazywait_initial_sync`, `set_orders_number`, `set_orders_refund_enrollment`, `set_orders_refund_give_up_return`, `set_orders_refund_progress_guard`, `set_orders_updated_at`, `set_otp_challenges_updated_at`, `set_payment_records_updated_at`, `set_pos_sync_deadline`, `set_product_variants_updated_at`, `set_profiles_updated_at`, `set_push_devices_updated_at`, `set_staff_branch_assignments_updated_at`, `signal_area_change`, `signal_availability_change`, `signal_delivery_change`, `signal_modifier_availability_change`, `signal_variant_availability_change`, `stamp_payment_record_ts`, `trg_addresses_bounds`, `trg_addresses_guard_live_checkout`, `trg_addresses_require_description`, `trg_addresses_single_default`, `trg_checkout_sessions_drop_attempt_records`, `trg_checkout_sessions_item_note_length`, `trg_checkout_sessions_note_length`, `trg_enforce_order_item_note`, `trg_modifiers_guard_open_checkout`, `trg_orders_note_length`, `trg_product_variants_guard_open_checkout`, `trg_products_guard_open_checkout`, `trg_profiles_text_bounds`.
