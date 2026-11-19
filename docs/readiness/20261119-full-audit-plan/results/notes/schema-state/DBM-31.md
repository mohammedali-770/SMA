# Schema state: DBM-31

Files: `supabase/migrations/20261001120000_prune_operational_run_history.sql`
(P) and `supabase/migrations/20261002120000_staff_actor_fk_set_null.sql` (F).
Effectiveness decided by grepping all of `supabase/migrations/` for later
definitions and by reading the chain template's catalog.

| Kind | Name | File:line | Effective |
| --- | --- | --- | --- |
| extension (if not exists) | `pg_cron` | P:72 | yes (no-op; created earlier in the chain) |
| function | `public.prune_operational_run_history(p_batch integer default 200000)` returns jsonb, plpgsql, volatile, SECURITY DEFINER, `search_path = public, pg_temp` | P:87-204 | yes, only definition (`grep -n "function public.prune_operational_run_history("` finds P only; template prosrc md5 `43547fcf9568`, 4,307 chars, one overload) |
| delete (inside function) | `cron.job_run_details` (14 days + per-job newest start, newest end, newest success) | P:130 | yes |
| delete (inside function) | `public.order_integrity_runs` (30 days + newest, newest decisive, newest success by completed_at and by started_at) | P:165 | yes |
| delete (inside function) | `public.operations_alert_runs` (30 days + per-kind newest and newest success) | P:192 | yes |
| revoke | EXECUTE on the prune from `public, anon, authenticated` | P:207 | yes; measured `anon f`, `authenticated f` |
| grant | EXECUTE on the prune to `service_role` | P:208 | yes; template ACL `{service_role=X/root,root=X/root}` |
| cron job | `operational-history-prune`, `10 1 * * *`, `select public.prune_operational_run_history();` | P:214-218 | yes (not in units.tsv; audited here) |
| column | `branch_delivery_requests.requested_by` NOT NULL dropped | F:39-40 | yes |
| foreign key | `branch_delivery_requests_requested_by_fkey` → `profiles(id)` ON DELETE SET NULL | F:42-45 | yes (`20261017120000_advisor_fixes.sql:111,292` only asserts and indexes it) |
| foreign key | `branch_delivery_requests_resolved_by_fkey` → `profiles(id)` ON DELETE SET NULL | F:47-50 | yes (same) |
| foreign key | `branch_reference_entries_created_by_fkey` → `profiles(id)` ON DELETE SET NULL | F:52-55 | yes (same) |
| foreign key | `branch_reference_reveals_revealed_by_fkey` → `profiles(id)` ON DELETE SET NULL | F:57-60 | yes (same) |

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
