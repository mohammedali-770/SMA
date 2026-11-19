# Schema state: DBM-07

Every object `supabase/migrations/20260722100000_operations_health_center.sql`
creates, alters, drops or grants on. Effective status decided by grepping all
of `supabase/migrations` for later definitions and confirmed on the chain
clone `audit_dbm_07_1`.

| Kind                | Name                                                    | Where     | Effective?                                                                                                                                                                         |
| ------------------- | ------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| function (sql)      | `public.operations_health_overall_state(text,text,text,text)` | :18-45    | Yes, as an object: never redefined or dropped. Immutable, invoker, `search_path=public`. Unused since 20260807150000:78 added the 5-arg overload (F-DBM-07-005).                 |
| revoke              | execute on the 4-arg overload from `public, anon, authenticated` | :47-48    | Yes. Clone ACL `{service_role=X/root,root=X/root}`.                                                                                                                                |
| grant               | execute on the 4-arg overload to `service_role`          | :49-50    | Yes.                                                                                                                                                                               |
| comment             | on the 4-arg overload                                    | :52-53    | Yes.                                                                                                                                                                               |
| function (plpgsql)  | `public.operations_health_summary()`                     | :55-813   | No. Redefined at 20260723090000:808 as an `is_staff()` wrapper over `operations_health_snapshot_internal()` (last defined in 20261016120000). Its blocks live on in that body.    |
| revoke              | execute on `operations_health_summary()` from `public, anon` | :815      | Yes (re-issued identically at 20260723090000:824). Clone: anon cannot execute.                                                                                                     |
| grant               | execute on `operations_health_summary()` to `authenticated` | :816      | Yes (re-issued at 20260723090000:825).                                                                                                                                             |
| comment             | on `operations_health_summary()`                         | :818-819  | No; replaced at 20260723090000:827.                                                                                                                                                |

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
