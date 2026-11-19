# Schema state: DBM-15

`supabase/migrations/20260820150000_sweeper_operations_health.sql`. The file
creates no table, policy, trigger, index or cron job. "Effective" was decided by
`grep -n "create or replace function public.operations_health_snapshot_internal" supabase/migrations/*.sql`
and by reading the catalog on a clone of `sma_chain_template`.

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.operations_health_snapshot_internal()` returns jsonb, plpgsql, STABLE, SECURITY DEFINER, `search_path=public` | 53 | no: redefined by `20260820160000:111`, `20260925120000:113`, `20261003120000:589`, `20261013120000:984`, last `20261016120000:1163`. Earlier: `20260723090000:40`, `20260723140000:59`, `20260807150000:119` |
| revoke | execute on that function from public, anon, authenticated | 990 | yes, the ACL carries forward: on the final chain anon f, authenticated f, service_role t; `proacl` `{service_role=X,owner=X}` |
| grant | execute on that function to service_role | 992 | yes (as above) |
| comment | on that function | 995 | no: replaced by each later redefinition's comment |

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
