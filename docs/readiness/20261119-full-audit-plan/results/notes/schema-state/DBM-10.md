# Schema state: DBM-10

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

## SM

| Kind | Name | Where | Effective? |
| ---- | ---- | ----- | ---------- |
| column | `orders.pos_customer_retry_count` int not null default 0 | SM:77 | Yes. In the customer column grant (RC:68). |
| column | `orders.pos_customer_retry_last_at` | SM:78 | Yes. |
| column | `orders.refund_required_at`, `refund_completed_at`, `refund_failure_code` | SM:79-81 | Yes. |
| column | `orders.refund_state` text not null default 'none' | SM:82 | Yes. In the customer column grant (RC:68). |
| constraint | `orders_refund_state_check` (none, pending, processing, refunded, failed) | SM:84-89 | Yes (no later redefinition). |
| function (sql, immutable) | `customer_pos_resend_limit()` returns 3 | SM:93-97 | Yes, only definition. anon no, authenticated yes (F-DBM-10-003). |
| function (sql, immutable) | `customer_pos_resend_window()` 5 minutes | SM:101-105 | Yes. service_role only. |
| table | `order_refunds` | SM:117-137 | Yes. Later columns: `next_attempt_at` (20261016120000); FK index `order_refunds_payment_record_id_idx` (20261017120000:220). FKs: order_id ON DELETE CASCADE, payment_record_id ON DELETE SET NULL. |
| unique index | `order_refunds_idem_uq` (idempotency_key) | SM:139-140 | Yes (F-DBM-10-002). |
| unique index | `order_refunds_one_active_uq` (order_id) where pending/processing/succeeded | SM:143-145 | Yes. |
| index | `order_refunds_queue_idx` (created_at) where pending | SM:146-148 | Yes. |
| trigger | `set_order_refunds_updated_at` BEFORE UPDATE -> `set_updated_at()` | SM:150-153 | Yes. |
| RLS / grants | RLS on; revoke all from anon, authenticated; grant select to authenticated | SM:157-162 | Yes. Clone: authenticated SELECT only. |
| policy | `order_refunds_staff_read` SELECT to authenticated using `is_staff()` | SM:159-161 | Yes, only policy (F-DBM-10-011). |
| function (sql, immutable) | `pos_confirmation_channel_active(text,text)` | SM:175-196 | Yes, only definition. Called by the effective `customer_order_state` and `customer_manual_pos_resend_eligibility`. |
| function (sql, stable) | `customer_order_state(10 args)` | SM:232-309 | No. Replaced by 20260828090000 (F-DBM-10-004). Grants re-issued there. |
| function (sql, stable) | `customer_pos_resend_eligibility(9 args)` | SM:316-357 | Object yes, but dead since 20260813143000 (F-DBM-10-013). |
| function (plpgsql, definer) | `request_customer_pos_resend(uuid)` | SM:373-446 | No. Replaced by 20260813143000, then 20261012120000 (F-DBM-10-001). |
| function (sql, immutable) | `order_refund_due(8 args)` | SM:462-488 | Yes, only definition. Caller: effective `set_order_refund_enrollment` (20261018120000). |
| function (plpgsql, invoker) | `set_order_refund_enrollment()` | SM:494-508 | No. Replaced by 20261012120000 then 20261018120000 (which revokes client EXECUTE). |
| trigger | `set_orders_refund_enrollment` BEFORE INSERT OR UPDATE on orders | SM:510-513 | Yes (binding survives `create or replace`). |
| function (plpgsql, definer) | `open_order_refund_record()` | SM:519-556 | No. Replaced by 20261003120000 then 20261018120000; client EXECUTE revoked in 20260812114500. |
| trigger | `open_orders_refund_record` AFTER INSERT OR UPDATE on orders | SM:564-567 | Yes. |
| function (plpgsql, invoker) | `enforce_refund_state_transition()` | SM:573-596 | Yes, only definition. anon/authenticated can execute (F-DBM-10-009). |
| trigger | `enforce_orders_refund_transition` BEFORE UPDATE OF refund_state | SM:598-601 | Yes. |
| function (plpgsql, definer) | `claim_order_refund(text)` | SM:620-683 | No. Dropped by 20261013120000:191 (replaced by `(text, uuid[])`), again at 20261016120000:262. Content hash recomputed `727e7909eb24`, matching the guards at 20261013120000:129 and 20261016120000:145. |
| function (plpgsql, definer) | `finalize_order_refund(6 args)` | SM:687-736 | No. Replaced by 20261016120000. Recomputed md5(prosrc) `522174f64e7a`, 1 481 characters, and content hash `0d64407adc77`, matching 20261016120000:89-92 and docs/MIGRATIONS.md:9771. |
| function (plpgsql, definer, stable) | `list_failed_order_refunds(integer)` | SM:741-774 | Yes, only definition. `is_admin()` gate first. |
| index | `orders_refund_active_idx` (refund_required_at) where pending/processing/failed | SM:778-780 | Yes. |

## LR

| Kind | Name | Where | Effective? |
| ---- | ---- | ----- | ---------- |
| function (sql, immutable) | `text_has_internal_order_number(text)` | LR:56-66 | Yes, only definition. anon no. |
| function (sql, immutable) | `loyalty_safe_reason(text,uuid,text)` | LR:79-102 | Yes, only definition (F-DBM-10-010). |
| function (plpgsql, invoker) | `set_loyalty_safe_reason()` | LR:107-115 | No. Replaced by LH:39. |
| trigger | `set_loyalty_transactions_safe_reason` BEFORE INSERT OR UPDATE on loyalty_transactions | LR:117-120 | Re-created identically at LH:60-63; yes. |
| constraint | `loyalty_transactions_reason_no_order_number` NOT VALID | LR:126-133 | No. Dropped at LH:74-75. |

## AD

| Kind | Name | Where | Effective? |
| ---- | ---- | ----- | ---------- |
| function (sql, immutable) | `address_description_is_usable(text)` | AD:35-49 | No. Replaced by 20260802120000, then 20261005120000. Still anon-executable on the clone. |
| function (plpgsql, invoker) | `enforce_address_description()` | AD:51-80 | No. Replaced by 20261005120000. |
| trigger | `trg_addresses_require_description` BEFORE INSERT OR UPDATE OF description on addresses | AD:82-87 | Yes as a binding (later files replace the function, not the trigger). |

## TR

| Kind | Name | Where | Effective? |
| ---- | ---- | ----- | ---------- |
| function (plpgsql, definer) | `tap_begin_payment_attempt(uuid,text,integer)` | TR:60-151 | No. Dropped by 20261004120000:92. Body differs from 20260712120000 only in `v_ref_ord` (diffed). |

## LH

| Kind | Name | Where | Effective? |
| ---- | ---- | ----- | ---------- |
| function (plpgsql, invoker) | `set_loyalty_safe_reason()` | LH:39-56 | Yes, last definition. anon/authenticated can execute (trigger-only; F-DBM-10-009). |
| trigger | `set_loyalty_transactions_safe_reason` | LH:60-63 | Yes. |
| drop constraint | `loyalty_transactions_reason_no_order_number` | LH:74-75 | Yes; absent on the clone. |

## RC

| Kind | Name | Where | Effective? |
| ---- | ---- | ----- | ---------- |
| revoke | select on orders from authenticated | RC:53 | Yes. |
| revoke | update (status) on orders from authenticated | RC:57 | Yes. |
| column grant | select on 24 order columns to authenticated | RC:59-69 | Yes, extended later by `notes` (20260821170000:80) and `is_comped`, `comp_discount_amount` (20260922120000). Clone shows 27 columns. |
| function (sql, definer, stable) | `caller_can_read_order(uuid)` | RC:86-104 | No. Re-issued by 20260729091000 with anon revoked (F-DBM-10-007). |
| policy | `order_items_select` SELECT to authenticated | RC:106-109 | Yes unless replaced elsewhere; not redefined by name in a later file. |
| policy | `order_item_modifiers_select` SELECT to authenticated | RC:111-118 | Yes (same check). |
| function (plpgsql, definer, stable) | `admin_list_orders(integer)` | RC:132-176 | Yes, only definition; dead (F-DBM-10-008). |
| function (plpgsql, definer, stable) | `admin_list_orders_with_items(integer)` | RC:179-238 | No. Redefined in 20260806130000, 20260821170000, 20260824130000, 20261006120000. |
| function (plpgsql, definer) | `admin_set_order_status(uuid, order_status)` | RC:242-265 | No. Redefined in 20260810100000 and 20260918120000 (F-DBM-10-012). |
| revoke | execute on `place_order(9 args)` from authenticated | RC:279-281 | Yes. Clone: authenticated and anon cannot execute; calling it as authenticated raised `permission denied for function place_order`. |
| function (plpgsql, definer) | `place_customer_order(9 args)` | RC:283-344 | No. Redefined in 20261005120000 and 20261012120000. Worked orders recorded in the findings file. |
| table | `order_change_events` | RC:352-357 | Yes. FK order_id ON DELETE CASCADE; FK index added 20260810130000:68. Sequence `order_change_events_id_seq` client-writable (F-DBM-10-009). |
| index | `order_change_events_created_idx` | RC:359-360 | Yes. |
| RLS / grants | RLS on; revoke all from anon, authenticated; grant select to authenticated | RC:362-368 | Yes. |
| policy | `order_change_events_staff_read` SELECT using `is_staff()` | RC:370-373 | Yes. |
| function (plpgsql, definer) | `emit_order_change_event()` | RC:377-397 | Yes, only definition; client EXECUTE revoked at 20260810130000:18-20. |
| trigger | `emit_orders_change_event` AFTER INSERT OR UPDATE on orders | RC:399-402 | Yes. |
| publication | `supabase_realtime`: drop orders, add order_change_events | RC:409-425 | Unknown live; the local harness has no `supabase_realtime` publication, so the block is a no-op here. |

No cron job, Vault read or `net.http_*` call in any of the six files.
