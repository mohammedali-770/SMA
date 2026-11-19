# Schema state: DBM-29 (20260925_120000 and 20260926_120000)

Method. For each object these two files create, alter, grant on or comment on,
every file in `supabase/migrations/` was searched for a later definition with
`grep -n "function public.<name>("` and `grep -ln "<name>"`. The results were
then checked against the catalog of a clone of `sma_chain_template`
(`audit_dbm_29_1`, since dropped). Versions are written `YYYYMMDD_HHMMSS`.

## Functions

| Object | Kind | Defined at | Effective here? | Last definition / note |
| --- | --- | --- | --- | --- |
| `operations_health_snapshot_internal()` | function, plpgsql, `stable`, SECURITY DEFINER, `search_path = public` | 20260925_120000:113 | no | Redefined at 20261003_120000:589, 20261013_120000:984, 20261016_120000:1163. All three keep the variant counter, the variant UNION arm, `and v_ba_closed_sizes = 0` and `'closed_sizes',v_ba_closed_sizes` (20261016_120000:1953, :1982, :2016, :2156). Clone body: 50 878 chars, functiondef md5 `f05b56e7a72e` |
| `operations_health_snapshot_internal()` | revoke all from public, anon, authenticated | 20260925_120000:1208 | yes | clone ACL `{service_role=X, owner=X}` |
| `operations_health_snapshot_internal()` | grant execute to service_role | 20260925_120000:1210 | yes | as above |
| `operations_health_snapshot_internal()` | comment | 20260925_120000:1213 | unknown | not checked whether the three later files re-comment it |
| `operations_alerts_derive_pre_stranded(jsonb, jsonb)` | function, plpgsql, `stable`, invoker, `search_path = public` | 20260925_120000:1224 | **yes** | No later `create` anywhere. 20260914_120000 only calls it (:226) and asserts it is untouched. Clone prosrc md5 `dabd46192e37`, 18 094 chars, the same as this file |
| `operations_alerts_derive_pre_stranded(jsonb, jsonb)` | revoke all from public, anon, authenticated | 20260925_120000:1585 | yes | byte-identical to 20260810_113500:39-42; clone ACL `service_role` only |
| `operations_alerts_derive_pre_stranded(jsonb, jsonb)` | grant execute to service_role | 20260925_120000:1587 | yes | |
| `operations_alerts_derive_pre_stranded(jsonb, jsonb)` | comment | 20260925_120000:1590 | yes | |
| (anonymous) | `do` ordering guard | 20260925_120000:92 | n/a | runs once at apply (F-DBM-29-002) |
| (anonymous) | `do` self-verification | 20260925_120000:1608 | n/a | runs once at apply (F-DBM-29-002) |

## Tables and columns

| Object | Kind | Defined at | Effective here? | Note |
| --- | --- | --- | --- | --- |
| `app_settings.variant_closing_enabled` | add column, boolean not null default false | 20260926_120000:49 | **yes** | No later alter. Listed in the audit trigger's column list at 20261007_120000:386. The grants are table-level, from 20260707_120600:34-36: SELECT to anon and authenticated, UPDATE to authenticated. The RLS update policy `app_settings_admin_update` checks `is_admin()` (20260707_120600:43-46). Measured on the clone: anon reads it; a non-admin authenticated update changes 0 rows; an admin update changes 1 |
| `app_settings.variant_closing_enabled` | comment | 20260926_120000:52 | yes | accurate ("hides the control, it does not weaken the rule") |
| (anonymous) | `do` self-verification | 20260926_120000:57 | n/a | assertions 2 and 3 were mutation-tested and both raise (F-DBM-29-003) |

## Recorded fingerprints, recomputed

| Record | Basis | Recorded | Recomputed |
| --- | --- | --- | --- |
| 20260925_120000 file | sha256 | `65dabf4f5096` (MIGRATIONS.md:6217, row 99) | `65dabf4f5096` match |
| 20260926_120000 file | sha256 | `01a4c9ac95cf` (MIGRATIONS.md:6400, row 100) | `01a4c9ac95cf` match |
| snapshot pre-image | md5(prosrc), chars | `3f2f145ca128`, 46 688 (file :66, MIGRATIONS.md:6274) | from 20260820_160000:117-1181: `3f2f145ca128`, 46 688 match |
| pre_stranded pre-image | md5(prosrc), chars | `19177f263090`, 18 002 | `19177f263090`, 18 002 match |
| snapshot pre-image | md5(pg_get_functiondef) | `aefe82538f13` (file :70) | on a clone after installing the 20260820_160000 body: `aefe82538f13` match. This is the pre-apply side, as the header says |
| pre_stranded pre-image | md5(pg_get_functiondef) | `662ee646ea4e` | `662ee646ea4e` match |
| snapshot post-image | md5(prosrc), chars | `10265270ab70`, 47 919 (MIGRATIONS.md:6366) | `10265270ab70`, 47 919 match (python and clone) |
| pre_stranded post-image | md5(prosrc), chars | `dabd46192e37`, 18 094 | match |
| snapshot post-image | md5(pg_get_functiondef) | `47c7553a3aca` (MIGRATIONS.md row 99) | `47c7553a3aca` match |
| pre_stranded post-image | md5(pg_get_functiondef) | `bc00fff87658` | `bc00fff87658` match |

## Money path

Neither file creates, alters or calls `place_order`, `compute_order_snapshot`,
`insert_order_from_snapshot`, `validate_coupon` or any loyalty, comp or refund
function. Both files only read those names from `pg_proc.prosrc` in their
guards. No money-path definition exists in this package, so there are no worked
orders to recompute.

## Queues, cron, outbound requests

None. The snapshot reads `cron.job` and `cron.job_run_details` and nothing
else. There are no `cron.schedule` calls, no `net.http_*` calls and no Vault
reads.
