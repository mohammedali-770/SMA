# Schema state: DBM-06

Every object the two DBM-06 files create, alter, drop or grant on. "Effective"
was decided by grepping all of `supabase/migrations/` for later definitions
(`grep -ln "function public.<name>\s*(" supabase/migrations/*.sql` and
`drop function .*public.<name>`), and for the tables by grepping every table
name across `supabase/migrations/`, then reading the objects on a clone of
`sma_chain_template` (`audit_dbm_06_1`, since dropped). Effective means "last
definition in the repository", not "live".

File A = `20260721150000_lazywait_sync_health_summary.sql`; file B =
`20260721170000_order_integrity_watchdog.sql`.

## Functions

| Kind | Name | Defined at | Definer, search_path, volatility | EXECUTE (clone) | Effective |
| --- | --- | --- | --- | --- | --- |
| function | `public.lazywait_sync_health_summary()` | A:81-279 | definer, `public`, stable | service_role only | yes (only definition; `md5(prosrc)` of a renamed copy equals the chain's) |
| function | `public.order_integrity_watchdog()` | B:233-670 | definer, `public`, volatile | service_role only | no: redefined by 20260827130000, 20260831120000, 20261013120000, effective 20261016120000 |
| function | `public.order_integrity_health_summary()` | B:702-803 | definer, `public`, stable | service_role only | no: effective 20260810113000 |
| function | `public.order_integrity_admin_summary()` | B:813-820 | definer, `public`, stable; gate `is_staff()` first | authenticated, service_role | yes |
| function | `public.order_integrity_list_incidents(text,text,text,uuid,integer)` | B:825-862 | definer, `public`, stable; gate `is_staff()` first; free text only for `is_admin()` | authenticated, service_role | yes |
| function | `public.order_integrity_incident_timeline(uuid)` | B:867-892 | definer, `public`, stable; gate `is_staff()` first | authenticated, service_role | yes |
| function | `public.order_integrity_acknowledge_incident(uuid,text)` | B:897-916 | definer, `public`, volatile; gate `is_admin()` first | authenticated, service_role | yes (F-DBM-06-001) |
| function | `public.order_integrity_suppress_incident(uuid,timestamptz,text)` | B:921-947 | definer, `public`, volatile; gate `is_admin()` first | authenticated, service_role | yes (F-DBM-06-002) |
| grants | `revoke all ... from public, anon, authenticated` + `grant execute ... to service_role` | A:281-282; B:672-673, 805-806 | | | yes (clone matches) |
| grants | `revoke all ... from public, anon` + `grant execute ... to authenticated` (five RPCs) | B:821-822, 863-864, 893-894, 917-918, 948-949 | | | yes; anon has no EXECUTE on any (clone) |

`is_staff()` and `is_admin()` are effective from `20260810142000_staff_mfa_aal2`
(role and AAL2). None of the RPCs takes an argument that names a user; the
only id argument is an incident id, and every staff member may read every
incident by design. No dynamic SQL in either file. Overloads: one of each
(clone).

All bodies reference their tables schema-qualified except the intended temp
tables `_det` and `_resolved` (B:329-346). With `search_path = public`,
`pg_temp` is still searched first for relations; only service_role can run the
watchdog, so this is noted, not a finding.

## Tables, indexes, RLS, grants (file B)

| Kind | Name | Defined at | Effective |
| --- | --- | --- | --- |
| table | `public.order_integrity_config` (key PK, value jsonb, description, updated_by → profiles on delete set null, updated_at) | B:95-101 | yes; index on `updated_by` added by 20260810130000:95-96 |
| RLS + grants | enabled, zero policies; revoke all from public, anon, authenticated | B:102-103 | yes (clone: only service_role has any privilege) |
| seed rows | `rule_enabled` (11 flags), `abandoned_awaiting_payment_since` = apply time, `excluded_order_ids` = [] | B:106-131 | yes (`on conflict do nothing`; data write at apply) |
| table | `public.order_integrity_runs` | B:137-150 | yes; pruned by 20261001120000 |
| index | `order_integrity_runs_started_idx`, `order_integrity_runs_status_idx` | B:151-152 | yes |
| RLS + grants | enabled, zero policies; revoke from client roles | B:153-154 | yes |
| table | `public.order_integrity_incidents` (FKs order_id, payment_record_id, session_id, acknowledged_by; all on delete set null) | B:160-186 | yes; FK indexes for payment_record_id and session_id added by 20261017120000:218-219, acknowledged_by by 20260810130000:98-99 |
| unique index | `order_integrity_incidents_active_fp` (fingerprint) where status <> 'resolved' | B:189-190 | yes |
| index | `_status_idx`, `_rule_idx`, `_order_idx` (partial, order_id not null) | B:191-196 | yes |
| RLS + grants | enabled, zero policies; revoke from client roles | B:197-198 | yes |
| table | `public.order_integrity_alert_outbox` (incident_id → incidents on delete cascade) | B:204-215 | yes (F-DBM-06-006) |
| unique index | `order_integrity_alert_outbox_pending_uq` (incident_id, alert_type) where pending | B:217-218 | yes; also serves the incident_id FK lookups because every row stays `pending` |
| index | `order_integrity_alert_outbox_status_idx` | B:219-220 | yes |
| RLS + grants | enabled, zero policies; revoke from client roles | B:221-222 | yes |

Clone check of all four tables: `anon` and `authenticated` hold none of
SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER; service_role
holds all seven (bypasses RLS). No triggers on any of them.

## Extensions, cron, DO blocks

| Kind | Name | Defined at | Effective |
| --- | --- | --- | --- |
| extension | `pgcrypto` (schema extensions), `pg_cron` | B:73-74 | yes (present on clone) |
| DO block | refuses a foreign job named `order-integrity-watchdog` | B:81-89 | n/a (guard; re-apply safe because it matches the command text) |
| cron | `order-integrity-watchdog`, `*/2 * * * *`, `select public.order_integrity_watchdog();` | B:952-956 | yes (clone: active, same command) |
| reference | `cron.unschedule('order-integrity-watchdog')` | B:54 (comment only, rollback instruction) | not executed by the file |

No `net.http_*` call, no Vault read and no secret in either file. File A reads
`cron.job`, `public.lazywait_sync_requests` and `public.orders`; it writes
nothing.

## Money path

Neither file defines or changes a money-path function (`place_order`,
`compute_order_snapshot`, `insert_order_from_snapshot`, `validate_coupon`,
loyalty or comp logic). The watchdog only reads `payment_records` and
`orders.total` for R3-R6. No worked orders apply. R4's comparison is
`round(pr.amount, 2) is distinct from round(o.total, 2)` in SAR units
(`payment_records.amount` numeric, `currency` default `'SAR'`); executed
locally: 10.00 against total 10 → no incident, 11.00 against 10 → one
incident, 10.00 USD against 10 → no incident (F-DBM-06-003).

## Executed on the clone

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
