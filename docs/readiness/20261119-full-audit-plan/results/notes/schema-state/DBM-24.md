# Schema state: DBM-24

Every object the four files create, alter, drop or grant on. "Effective" was
decided by grepping all of `supabase/migrations/*.sql` (functions:
`grep -ln "function public.<name>("`; the table: `grep -ln loyalty_multipliers`;
the cron job: `grep -ln otp-retention-sweep`). Grants and security mode were
measured on a clone of `sma_chain_template` (`has_function_privilege`,
`pg_proc.prosecdef`, `pg_proc.proconfig`).

## 20260910120000_loyalty_multipliers.sql

| Kind | Name | Line | Effective here? |
| --- | --- | --- | --- |
| table | `public.loyalty_multipliers` (CHECK multiplier 1..10, window ordered, one scope; FKs branch/product/category on delete cascade, updated_by on delete set null) | 77 | Yes. Later files only add FK indexes (20261017120000:215-217) and name it in comments (20260918120000, 20260923120000). |
| comment | on the table | 103 | Yes. |
| index | `loyalty_multipliers_live_idx` (is_active, starts_at, ends_at) | 108 | Yes. |
| index | `loyalty_multipliers_scope_idx` (product_id, category_id, branch_id) | 110 | Yes. |
| trigger | `set_loyalty_multipliers_updated_at` before update, `set_updated_at()` | 113-116 | Yes. |
| RLS | enabled | 118 | Yes. |
| grant | revoke all from anon, authenticated; grant select, insert, update, delete to authenticated (no TRUNCATE/TRIGGER/REFERENCES) | 123-125 | Yes (measured: authenticated has exactly the four). |
| policy | `loyalty_multipliers_select_staff` select to authenticated using `is_staff()` | 127-129 | Yes. Measured: a customer session sees 0 rows. |
| policy | `loyalty_multipliers_admin_insert` / `_update` / `_delete` using/with check `is_admin()` | 131-141 | Yes. Measured: a customer insert is refused by RLS. |
| function (sql) | `public.loyalty_multiplier_for(uuid,uuid,uuid,timestamptz)`, DEFINER, stable, search_path pinned | 146 | **Yes** (only definition). EXECUTE service_role only (lines 197-200; measured: anon and authenticated denied). |
| function (plpgsql) | `public.place_order(...)` 9 args, DEFINER, search_path pinned | 203 | **No.** Redefined by 20260918120000 and 20260924120000 (effective). The ratio expression survives (20260924120000:519). |
| function (plpgsql) | `public.compute_order_snapshot(...)` 7 args, DEFINER, search_path pinned | 722 | **No.** Redefined by 20260924120000 (effective, ratio at :987). Measured: not executable by anon or authenticated. |
| do block | self-verification (parity, gates, clamp text, empty table, anon) | 1053 | Apply-time only (F-DBM-24-004). |

## 20260911120000_otp_retention_sweep.sql

| Kind | Name | Line | Effective here? |
| --- | --- | --- | --- |
| extension | `pg_cron` if not exists | 49 | n/a |
| do block | foreign-job guard | 54 | Apply-time only. |
| function (plpgsql) | `public.purge_expired_otp_records()`, DEFINER, volatile, search_path pinned | 64 | **Yes** (only definition). EXECUTE service_role only (measured). Deletes `otp_challenges` (expires_at + 24 h) and `otp_send_reservations` (created_at + 2 days). |
| grant | revoke from public, anon, authenticated; grant service_role | 98-99 | Yes. |
| cron job | `otp-retention-sweep`, `40 0 * * *`, `select public.purge_expired_otp_records();` | 105 | Yes (no later file names the job; chain cron.job shows exactly this). |
| do block | post-schedule assertions | 115 | Apply-time only. |

## 20260912120000_export_my_data.sql

| Kind | Name | Line | Effective here? |
| --- | --- | --- | --- |
| function (plpgsql) | `public.export_my_data()`, DEFINER, stable, search_path pinned, zero args | 52 | **No.** Redefined by 20261014120000_export_my_data_payments.sql. EXECUTE authenticated only (measured: anon denied). |
| grant | revoke from public, anon; grant authenticated | 188-189 | Carried (create or replace keeps the ACL). |
| comment | on the function | 191 | Superseded with the function. |
| do block | one overload, zero args, anon ACL | 198 | Apply-time only (F-DBM-24-004). |

## 20260913120000_alert_recovery_email_pairing.sql

| Kind | Name | Line | Effective here? |
| --- | --- | --- | --- |
| function (plpgsql) | `public.operations_alerts_outbox_for_event(uuid,text,text,text,text)`, INVOKER, volatile, search_path pinned | 69 | **Yes** (third and last definition after 20260723090000 and 20260903120000). EXECUTE service_role only (measured). Writes `operations_alert_outbox` in_app pair (:162) and an email row (:204). |
| comment | on the function | 224 | Yes. |
| grant | revoke from public, anon, authenticated; grant service_role | 227-230 | Yes. |
| do block | source checks, claim default 5, ACL, dispatch flag false | 233 | Apply-time only (F-DBM-24-004). Depends on `claim_operations_alert_emails` (20260903120000, effective) keeping `p_max_attempts integer DEFAULT 5`. |
