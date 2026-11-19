# Schema state: DBM-13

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

## 20260810113500_stranded_order_alert_and_index.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| index | `orders_stranded_sync_health_idx` (created_at) include (lazywait_sync_state, sync_blocked_reason), partial | 20 | yes; predicate equals the effective `order_integrity_health_summary` WHERE (20260810113000); EXPLAIN with seqscan off shows an index-only scan |
| alter function | rename `operations_alerts_derive(jsonb,jsonb)` to `operations_alerts_derive_pre_stranded`, guarded by `to_regprocedure` | 30-37 | the renamed body is no: redefined by 20260820160000 and 20260925120000 |
| grant | `operations_alerts_derive_pre_stranded`: revoke public, anon, authenticated; execute service_role | 39-42 | yes; clone ACL anon f, authenticated f, service_role t |
| function | `public.operations_alerts_derive(jsonb,jsonb)`, invoker, STABLE, `search_path=public` | 44 | no: redefined by 20260820160000 and 20260914120000 (the effective body keeps this file's replacement at :273, F-DBM-13-007) |
| grant | `operations_alerts_derive`: revoke public, anon, authenticated; execute service_role | 129-131 | yes; clone ACL matches |
| comment | on `operations_alerts_derive` | 133 | no: replaced by later comments |

## 20260810120000_account_deletion_manual_review_resolution.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| table | `public.account_deletion_resolution_audit` (identity PK; request_id FK RESTRICT; resolved_by FK auth.users SET NULL; action CHECK retry/fail) | 14 | yes; gains `account_deletion_resolution_audit_resolved_by_idx` (20260810130000:71) |
| index | `account_deletion_resolution_audit_request_idx` (request_id, resolved_at desc) | 24 | yes |
| RLS | enabled | 27 | yes (not forced) |
| grant | revoke all from anon, authenticated; select to authenticated | 28-29 | yes; clone relacl `authenticated=r`, `service_role=arwdDxt` |
| policy | `account_deletion_resolution_audit_admin_read` (authenticated, select, `is_admin()`) | 31-36 | yes |
| function | `public.resolve_account_deletion_request(uuid,text,text)`, SECURITY DEFINER, `search_path=public` | 38 | yes (only definition) |
| grant | revoke public, anon; execute authenticated | 144-147 | yes; clone ACL anon f, authenticated t |
| writes | `update account_deletion_requests` (retry → queued; fail → failed); `insert` audit row | 92, 114, 128 | run time only, inside the RPC |

## 20260810130000_security_performance_hardening.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| grant | `emit_order_change_event()`: revoke public, anon, authenticated; execute service_role | 18-20 | yes; clone ACL anon f, authenticated f |
| alter policy | `profiles_select_own_or_staff` | 28 | no: re-altered by 20261006120000 (`(select is_staff())`) |
| alter policy | `profiles_update_own_or_admin` | 31 | yes; final qual `(id = (select auth.uid())) or is_admin()` |
| alter policy | `addresses_own_all` | 35 | yes |
| alter policy | `orders_select_own_or_staff` | 39 | no: re-altered by 20261006120000 |
| alter policy | `loyalty_tx_select_own_or_staff` | 42 | no: re-altered by 20261006120000 |
| alter policy | `push_devices_select_own` | 45 | qual yes; role later narrowed to authenticated by 20260929120000 |
| alter policy | `account_deletion_requests_select_own` | 48 | yes |
| alter policy | `campaign_redemptions_select_own_or_staff` | 51 | yes |
| index | `orders_address_id_idx`, `order_items_product_id_idx`, `order_item_modifiers_modifier_id_idx`, `order_change_events_order_id_idx`, `account_deletion_resolution_audit_resolved_by_idx`, `loyalty_transactions_created_by_idx`, `legal_documents_updated_by_idx`, `homepage_banners_updated_by_idx`, `branch_delivery_zones_updated_by_idx`, `campaign_redemptions_order_id_idx`, `campaigns_updated_by_idx`, `operations_alert_settings_updated_by_idx`, `order_integrity_config_updated_by_idx`, `order_integrity_incidents_acknowledged_by_idx` | 59-98 | yes, all fourteen present on the clone; no exact duplicate (same table, columns and predicate) |
| comment | on `emit_order_change_event()` | 101 | yes |

## 20260810132000_order_modifier_contract.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.assert_order_item_modifier_contract(uuid)`, SECURITY DEFINER, `search_path=public` | 24 | yes (only definition) |
| grant | revoke public, anon, authenticated; execute service_role | 119-121 | yes |
| function | `public.enforce_new_order_item_modifier_contract()` trigger, SECURITY DEFINER | 123 | yes |
| grant | revoke public, anon, authenticated; execute service_role | 149-151 | yes |
| constraint trigger | `validate_new_order_item_modifiers_on_item` (after insert on order_items, deferrable initially deferred) | 153-157 | yes (enabled, deferrable, initially deferred on the clone) |
| constraint trigger | `validate_new_order_item_modifiers_on_modifier` (after insert on order_item_modifiers) | 159-163 | yes |

## 20260810140000_staff_role_administration.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| table | `public.role_change_audit` (FKs to auth.users SET NULL; CHECKs old<>new and reason 3-500) | 10 | yes |
| index | `role_change_audit_target_idx`, `role_change_audit_actor_idx` | 25, 27 | yes |
| RLS / grant | enabled; revoke public, anon, authenticated; select authenticated | 30-32 | yes; clone relacl `authenticated=r` |
| policy | `role_change_audit_admin_read` (authenticated, select, `is_admin()`) | 34-38 | yes |
| function | `public.admin_set_user_role(uuid,user_role,text)`, SECURITY DEFINER | 40 | yes (only definition) |
| grant | revoke public, anon; execute authenticated | 121-124 | yes |
| function | `public.admin_list_staff()`, SECURITY DEFINER, STABLE | 126 | yes; lists admin and accountant only (ops accounts are managed by the `staff-accounts` Edge Function) |
| grant | revoke public, anon; execute authenticated | 149-150 | yes |

## 20260810141000_staff_access_directory.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.admin_search_role_candidates(text,integer)`, SECURITY DEFINER, STABLE | 9 | no: redefined by 20260827090000:41 (same gate, bounds and unescaped ilike) |
| grant | revoke public, anon; execute authenticated | 47-50 | yes (re-issued by 20260827090000) |
| function | `public.admin_list_role_change_audit(integer)`, SECURITY DEFINER, STABLE | 52 | yes (only definition) |
| grant | revoke public, anon; execute authenticated | 95-98 | yes |

## 20260810142000_staff_mfa_aal2.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.aal_claim_satisfies_staff_mfa(text)`, sql, IMMUTABLE | 14 | yes |
| function | `public.jwt_has_aal2()`, sql, STABLE, invoker | 23 | yes in migrations (harness replaces it in the template) |
| grant | revoke both helpers from public, anon, authenticated | 33-36 | yes; clone ACL anon f, authenticated f, service_role t |
| function | `public.is_admin()`, SECURITY DEFINER | 38 | yes; 20260810143000 only changes grants and comment |
| function | `public.is_staff()`, SECURITY DEFINER | 52 | yes |

## 20260810143000_remove_anon_role_helper_rpcs.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| drop policy | legacy `branches_select_public`, `categories_select_public`, `products_select_public`, `modifiers_select_public`, `bdz_select_public` and own names | 20-66 | yes |
| policy | `branches_select_active_public`, `categories_select_active_public`, `products_select_active_public`, `modifiers_select_active_public`, `bdz_select_active_public` (anon, authenticated, `is_active`) | 23-67 | yes |
| policy | `*_select_inactive_staff` five tables (authenticated, `not is_active and is_staff()`) | 26-70 | yes |
| policy | `notification_log_admin_select` (authenticated, `is_admin()`) | 77 | yes |
| policy | `push_devices_admin_select` (authenticated, `is_admin()`) | 82 | no: dropped by 20261011120000 |
| grant | `current_app_role()` revoke public, anon, authenticated | 89 | yes |
| grant | `is_admin()`, `is_staff()` revoke public, anon; execute authenticated | 90-93 | yes; final chain has no anon or public policy calling any role helper (16 anon policies checked) |
| comment | on the three helpers | 95-100 | yes |

## 20260812114500_revoke_refund_trigger_rpc_execute.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| grant | `open_order_refund_record()` revoke public, anon, authenticated; execute service_role | 9-13 | yes; survives the create-or-replace in 20261003120000 and 20261018120000 (clone ACL anon f, authenticated f) |

## 20260813143000_manual_only_pos_resend.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.claim_lazywait_sync_batch(integer)`, SECURITY DEFINER | 10 | no: redefined by 20261012120000 |
| function | `public.claim_lazywait_sync_one(uuid)`, SECURITY DEFINER | 37 | no: redefined by 20261012120000 |
| grant | both claims: revoke public, anon, authenticated; execute service_role | 34-35, 60-61 | yes |
| function | `public.normalize_known_pos_failure_for_manual_resend()` trigger, invoker | 68 | yes; EXECUTE left to anon and authenticated (F-DBM-13-010) |
| trigger | `aa_normalize_known_pos_failure_for_manual_resend` BEFORE INSERT OR UPDATE OF lazywait_sync_state, sync_next_attempt_at, sync_last_error on orders | 87-91 | yes; fires first of the BEFORE triggers on orders (name order) |
| data write | clears `sync_next_attempt_at` on failed rows | 95-99 | ran once at apply |
| function | `public.customer_manual_pos_resend_eligibility(8 args)`, sql, STABLE | 104 | yes (only definition) |
| grant | revoke public, anon; execute authenticated, service_role | 132-133 | yes |
| function | `public.request_customer_pos_resend(uuid)`, SECURITY DEFINER | 136 | no: redefined by 20261012120000 (F-DBM-13-002) |
| grant | revoke public, anon; execute authenticated | 184-185 | yes |
| function | `public.enforce_customer_manual_resend_limit()` trigger, invoker | 191 | yes |
| trigger | `enforce_customer_manual_resend_limit` BEFORE INSERT OR UPDATE OF lazywait_sync_state, pos_customer_retry_count, pos_create_attempted_at | 207-210 | yes |
| data write | self-assign `lazywait_sync_state = 'failed'` on exhausted rows so the trigger moves them to dead_letter | 214-219 | ran once at apply |
| function | `public.normalize_manual_pos_sync_notification()` trigger, invoker | 226 | yes |
| trigger | `normalize_manual_pos_sync_notification` BEFORE INSERT on notification_log | 244-247 | yes |

## 20260819120000_order_note_length_limit.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.order_note_normalized(text)`, sql, IMMUTABLE, `search_path=public, pg_temp` | 85 | yes |
| grant | revoke public, anon, authenticated | 103 | yes |
| function | `public.order_note_is_acceptable(text)`, sql, IMMUTABLE | 108 | yes |
| grant | revoke public, anon, authenticated | 123 | yes; safe because no client role holds INSERT or UPDATE on orders or checkout_sessions (clone grants) and every writer is SECURITY DEFINER or service role |
| function | `public.enforce_order_note()` trigger, invoker | 125 | yes |
| trigger | `trg_orders_note_length` BEFORE INSERT OR UPDATE OF notes on orders | 163-168 | yes |
| trigger | `trg_checkout_sessions_note_length` BEFORE INSERT OR UPDATE OF notes on checkout_sessions | 170-175 | yes |

Recorded fingerprints recomputed (`docs/MIGRATIONS.md` §31 and ledger row 57):
full-text md5 with the trailing newline stripped is `90ac03009e71`, as
recorded. The `skel` `0262280dd198` is reproduced only on the basis §31 states
("strip `--` lines and blank lines, normalise whitespace": whole-line comments
and blank lines dropped, runs of whitespace inside each line collapsed, lines
joined by a newline). The §4 skel definition (all comments, whitespace and
semicolons removed, lowercased) gives `822b757e2d37` instead. Both are honest;
they are different bases.

## 20260820100000_ops_roles_enum.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| enum value | `user_role` + `branch_staff` (if not exists) | 32 | yes |
| enum value | `user_role` + `call_center` (if not exists) | 33 | yes |

Recorded full-text md5 (`docs/MIGRATIONS.md` §28 table row 1): `94cd6fdb63ee`,
recomputed equal.

## 20260820100500_ops_branch_scoping.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| table | `public.staff_branch_assignments` (PK user_id → profiles CASCADE; branch_id → branches CASCADE; assigned_by → auth.users SET NULL) | 38 | yes |
| index | `sba_branch_id_idx` | 46 | yes |
| trigger | `set_staff_branch_assignments_updated_at` | 49-53 | yes (the only trigger on the table) |
| RLS / grant | enabled; revoke public, anon, authenticated; select authenticated | 55-57 | yes |
| policy | `sba_select_own_or_admin` | 63-67 | yes |
| function | `current_staff_branch_id()`, `is_branch_operator(uuid)`, `is_call_center()`, `is_ops_operator(uuid)`, all SECURITY DEFINER STABLE, no aal2 except through `is_admin()` | 74, 86, 106, 118 | yes (only definitions) |
| grant | the four: revoke public, anon; execute authenticated | 130-138 | yes |
| function | `admin_set_staff_branch(uuid,uuid)`, `admin_clear_staff_branch(uuid)`, SECURITY DEFINER | 152, 194 | yes |
| grant | both: revoke public, anon; execute authenticated | 212-215 | yes |

Recorded full-text md5: `76cad20a77c2`, recomputed equal.

## 20260820110000_branch_availability_snooze.sql

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| alter table | `branch_product_availability` + snoozed_until, reason_code, changed_at, source | 45 | yes |
| constraint | `bpa_reason_code_check`, `bpa_source_check` (guarded by pg_constraint lookup by name) | 51-62 | yes |
| index | `bpa_snoozed_until_idx` partial | 66 | yes |
| table | `public.branch_availability_events` | 78 | yes |
| index | `bae_branch_created_idx`, `bae_product_created_idx` | 99, 101 | yes |
| RLS / grant | enabled; revoke public, anon, authenticated; select authenticated | 104-106 | yes |
| policy | `bae_select_ops` (`is_staff() or is_call_center() or is_branch_operator(branch_id)`) | 112-120 | yes |
| function | `normalize_branch_availability()` trigger, SECURITY DEFINER | 133 | yes |
| trigger | `normalize_branch_availability` BEFORE INSERT OR UPDATE | 155-158 | yes |
| function | `emit_branch_availability_event()` trigger, SECURITY DEFINER | 168 | yes |
| trigger | `emit_branch_availability_event` AFTER INSERT OR UPDATE (no DELETE, F-DBM-13-003) | 231-234 | yes |
| grant | both trigger functions: revoke public, anon, authenticated | 236-237 | yes |

Recorded full-text md5: `a20a4d2f5547`, recomputed equal.

## Money path

No definition in this package prices an order, so there is no worked-order
arithmetic to record against it. The card-path measurement that matters
(20.00 base; required one-choice group with 5.00 and 8.00 options; snapshot
priced 20.00 with no choice and 33.00 with both) is in F-DBM-13-001.
