# Schema state: DBM-30

Effectiveness decided by grepping all of `supabase/migrations/*.sql` for each
name (known positive: each grep returned the defining line in this package).
"Effective" means no later file redefines, alters or drops the object. Files
are abbreviated by version: `0927` = `20260927_120000_admin_push_subscriptions`,
`0928` = `20260928_120000_admin_push_closure_notifications`, `0929` =
`20260929_120000_db_advisor_hardening`, `0930` =
`20260930_120000_product_variants_guest_read`.

## Tables and columns

| Kind | Name | Where | Effective | Later touch |
| --- | --- | --- | --- | --- |
| column | `app_settings.admin_push_vapid_public_key` | 0927:57-58 | yes | none |
| table | `admin_push_subscriptions` | 0927:65-90 | yes | none |
| index | `admin_push_subscriptions_admin_idx` | 0927:95-96 | yes | none |
| trigger | `set_admin_push_subscriptions_updated_at` (BEFORE UPDATE, `set_updated_at`) | 0927:98-101 | yes | none |
| RLS | `admin_push_subscriptions` enabled, zero policies | 0927:105 | yes | none |
| revoke | all on `admin_push_subscriptions` from anon, authenticated | 0927:108 | yes | none |
| column | `app_settings.admin_push_enabled boolean not null default true` | 0928:88-89 | yes | `20261007_120000_audit_trail.sql:386` lists it in an audit allowlist only |
| table | `admin_push_outbox` | 0928:95-135 | yes | `20261017_120000_advisor_fixes.sql:201` adds `admin_push_outbox_branch_id_idx` |
| constraint | `admin_push_outbox_source_uniq (source_table, source_id)` | 0928:134 | yes | none |
| index | `admin_push_outbox_pending_idx` (partial) | 0928:140-142 | yes | none |
| index | `admin_push_outbox_terminal_idx` (partial) | 0928:144-146 | yes | none |
| trigger | `set_admin_push_outbox_updated_at` | 0928:148-151 | yes | none |
| RLS | `admin_push_outbox` enabled, zero policies | 0928:157 | yes | none |
| revoke | all on `admin_push_outbox` from anon, authenticated | 0928:158 | yes | none |
| trigger | `admin_push_enqueue_availability` AFTER INSERT on `branch_availability_events` | 0928:354-357 | yes | none |
| trigger | `admin_push_enqueue_delivery` AFTER INSERT on `branch_delivery_events` | 0928:402-405 | yes | none |
| revoke | TRUNCATE, TRIGGER, REFERENCES on 11 tables from anon, authenticated | 0929:85-95 | yes | later tables revoke per table; none at chain end hold them (clone) |
| policy | `push_devices_select_own` roles set to `{authenticated}` | 0929:100 | yes | `20261011_120000` asserts it exists; qual at chain end `(( SELECT auth.uid() AS uid) = customer_id)` |
| drop policy | `product_variants_select_public` (legacy) and own names | 0930:46-48 | yes | none |
| policy | `product_variants_select_active_public` SELECT to anon, authenticated using `is_active` | 0930:50-52 | yes | none |
| policy | `product_variants_select_inactive_staff` SELECT to authenticated using `not is_active and is_staff()` | 0930:54-56 | yes | none |

## Functions

All SECURITY DEFINER unless noted, all with `search_path = public` at chain end
(read on the clone, `proconfig`).

| Function | Where | Definer | EXECUTE at chain end | Effective | Body md5(prosrc), 12 |
| --- | --- | --- | --- | --- | --- |
| `save_admin_push_subscription(text,text,text,text,text)` | 0927:112-159 | yes | authenticated, service_role | yes | `7484f213f168` |
| `delete_admin_push_subscription(text)` | 0927:161-178 | yes | authenticated, service_role | yes | `9240758de779` |
| `admin_push_state(text)` (stable) | 0927:180-217 | yes | authenticated, service_role | yes | `37ae19fdb910` |
| `admin_push_duration_ar(integer)` (sql, immutable) | 0928:167-179 | no | service_role | yes (0929:73 pins search_path) | `8e9fc83c906a` |
| `admin_push_duration_en(integer)` (sql, immutable) | 0928:184-194 | no | service_role | yes (0929:74) | `6929584da58d` |
| `admin_push_availability_copy(uuid,uuid,uuid,integer)` (stable) | 0928:196-261 | yes | service_role | yes | `64866289` (8 characters, to avoid a 9-digit run) |
| `admin_push_delivery_copy(uuid,integer)` (stable) | 0928:266-293 | yes | service_role | yes | `918cccf9e1c6` |
| `admin_push_enqueue_availability()` trigger | 0928:304-352 | yes | service_role (0929:79) | yes | `cacce9f3e3fa` |
| `admin_push_enqueue_delivery()` trigger | 0928:359-400 | yes | service_role (0929:80) | yes | `b38c09f0a85b` |
| `claim_admin_push_notifications(uuid,integer,integer)` | 0928:414-472 | yes | service_role | yes | `6c31c22d6c97` |
| `finalize_admin_push_notification(bigint,uuid,text,text,integer)` | 0928:477-529 | yes | service_role | yes | `a68b2df8fa90` |
| `verify_admin_push_dispatch_signature(text,text,text)` | 0928:551-604 | yes | service_role | yes | `5e188b6e9314` |
| `invoke_admin_push_dispatch()` | 0928:613-715 | yes | service_role | yes | `84dca6f720ad` |

All thirteen body hashes and lengths match `docs/MIGRATIONS.md` rows 101-102.

## Cron, Vault, outbound requests

| Kind | Name | Where | Notes |
| --- | --- | --- | --- |
| cron job | `admin-push-dispatch`, `* * * * *`, `select public.invoke_admin_push_dispatch();` | 0928:771-775 | only definition; upsert by name |
| Vault secret | `admin_push_dispatch_secret` (generated with `gen_random_bytes(32)`) | 0928:741-751 | read by the verifier (:589-591) and the driver (:668-669) |
| Vault secret | `admin_push_dispatch_project_url` (copied from `operations_alert_dispatch_project_url` when present) | 0928:753-763 | read by the driver (:666-667) |
| `net.http_post` | `<project_url>/functions/v1/admin-push-dispatch`, headers nonce/timestamp/HMAC signature, body `{mode, source, scheduled_at}` | 0928:701-711 | caused only by pg_cron (service_role-only function); the secret itself is never sent; `net._http_response` keeps the Edge Function's reply |

## Money path

No file in this package defines or redefines `place_order`,
`compute_order_snapshot`, `insert_order_from_snapshot`, `validate_coupon` or
any loyalty, comp or refund function, so the three worked orders §5.2 asks for
are not applicable to this package. Each file asserts the pair
`12b6816d256c` / `22e2d4293545` (md5 of `pg_get_functiondef`); on the clone at
chain end both still hash those values.
