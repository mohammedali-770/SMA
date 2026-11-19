# Schema state: DBM-05

Every object the four DBM-05 files create, alter, drop or grant on, with the
migration that holds the effective definition. "Effective" was decided by
`grep -n "function public.<name>\s*(" supabase/migrations/*.sql` (filtered to
`create`/`drop` lines) for every function, a grep for each constraint, index
and job name, and by reading the object on a clone of `sma_chain_template`
(`audit_dbm_05_1`, since dropped). The template holds every repository file,
so "effective" means last definition in the repository, not live.

Abbreviations: `0716` = 20260716180000_account_deletion_scheduler_job, `0720`
= 20260720120000_lazywait_sync_scheduler, `0721a` =
20260721120000_lazywait_confirmation_lifecycle, `0721b` =
20260721130000_lazywait_synced_ref_guard.

## Functions

| Name | Defined at | Security | EXECUTE (clone: anon / authenticated) | Effective |
| --- | --- | --- | --- | --- |
| `invoke_account_deletion_processor()` | 0716:14 | definer, `search_path = public, vault, extensions, net` | f / f (revoke 0716:56, grant service_role 0716:59) | yes, only definition |
| `invoke_lazywait_sync_processor()` | 0720:131 | definer, same path | f / f (0720:274-277) | yes, only definition |
| `set_pos_sync_deadline()` trigger fn | 0721a:106 | invoker, `search_path = public` | t / t (no revoke; F-DBM-05-008) | yes |
| `lazywait_pos_ref_is_usable(text)` | 0721a:153 | invoker, sql, immutable | f / t (0721a:171-172) | yes |
| `claim_lazywait_sync_batch(integer)` | 0721a:180 | definer | f / f | no: 20260813143000:10, then 20261012120000:250 |
| `claim_lazywait_sync_one(uuid)` | 0721a:208 | definer | f / f | no: 20260813143000:37, then 20261012120000:280 |
| `begin_lazywait_create_attempt(uuid,text)` | 0721a:254 | definer | f / f | no: 20261015120000:172 |
| `record_lazywait_sync(uuid,jsonb,text,text,jsonb,jsonb,text,text)` | 0721a:338 (old 7-arg dropped 0721a:337) | definer | f / f | no: 0721b:22 |
| same | 0721b:22 | definer | f / f (0721b:157-163) | yes |
| `pos_next_attempt_at(timestamptz,integer)` | 0721a:427 | invoker, sql, immutable (calls `now()`) | f / f | yes (F-DBM-05-002) |
| `reap_stale_lazywait_syncs(integer,integer)` | 0721a:467 | definer | f / f | yes (earlier: 20260708140000:39) |
| `lazywait_requeue_eligibility(...6 args)` | 0721a:695 | invoker, sql, stable | anon revoked, authenticated granted (0721a:723-724) | no: replaced by a 7-arg version in 20260827120000:107; the 6-arg overload is absent on the clone |
| `requeue_lazywait_order(uuid)` | 0721a:731 (drop 0721a:730) | definer, `is_admin()` gate first | f / t | no: 20260827120000:142, then 20261015120000:253 |
| `pos_sync_status_matches(text,text,text,timestamptz,timestamptz)` | 0721a:839 | invoker, sql, stable | f / f | yes (F-DBM-05-001) |
| `pos_sync_event_matches_order(uuid,text)` | dropped 0721a:875 | n/a | absent on clone | yes (dropped) |
| `claim_pos_sync_notification(uuid,text,text)` | 0721a:895 | definer | f / f | yes |
| `validate_pos_sync_notification_before_send(uuid,text,text)` | 0721a:969 | definer | f / f | yes |
| `finalize_pos_sync_notification(...8 args)` | 0721a:1024 | definer | f / f | yes |
| `release_pos_sync_notification(uuid,text,text)` | 0721a:1053 | definer | f / f | yes |
| `list_pos_confirmation_required(integer)` | 0721a:1082 (drop 0721a:1081) | definer, stable, `is_admin()` gate first | f / t | yes |

No function in this package uses dynamic SQL (`execute`), and none takes an
argument that names a user. No function is on the money path.

## Tables, columns, constraints, indexes, views, triggers

| Kind | Name | Defined at | Effective |
| --- | --- | --- | --- |
| extension | `pg_net` (schema extensions), `pg_cron` | 0720:84-85 | yes |
| table | `public.lazywait_sync_requests` | 0720:97 | yes; RLS on, 0 policies; anon/authenticated hold none of select/insert/update/delete/truncate/references/trigger (clone) |
| check | `lazywait_sync_requests.outcome` 12 values | 0720:104-108 | yes |
| unique index | `lazywait_sync_requests_request_id_key` (partial) | 0720:115 | yes |
| index | `lazywait_sync_requests_started_at_idx` | 0720:118 | yes |
| index | `lazywait_sync_requests_open_idx` (partial) | 0720:120 | yes |
| grant | revoke all from public, anon, authenticated; select to service_role | 0720:124-125 | yes (service_role also holds the project default ACL, so the explicit select grant adds nothing) |
| view | `public.lazywait_sync_cron_health` (owner rights, no `security_invoker`) | 0720:283 | yes; client roles revoked (0720:303) and verified on the clone |
| check | `orders_lazywait_sync_state_check` (9 states) | 0721a:60-64 | yes (clone constraint text identical) |
| columns | `orders.pos_sync_started_at`, `pos_sync_deadline_at`, `first_pos_sync_failure_at`, `pos_create_attempted_at`, `pos_confirmation_reason`, `pos_create_attempt_token` | 0721a:89-94 | yes; inherit the `orders` table-level grants (column grants to `authenticated` are decided in other packages) |
| trigger | `set_pos_sync_deadline` BEFORE INSERT OR UPDATE OF lazywait_sync_state | 0721a:119-122 | yes; on the clone fires after `aa_normalize_known_pos_failure_for_manual_resend`, `enforce_customer_manual_resend_limit`, `set_orders_lazywait_initial_sync` (alphabetical) |
| data write | backfill of deadline for `pending`/`failed`/`syncing` rows | 0721a:128-132 | ran once at apply |
| check | `notification_log_kind_check` adds `pos_sync` | 0721a:794-796 | yes |
| check | `notification_log_send_status_check` adds `pending`, `superseded` | 0721a:807-809 | yes (`send_status` is NOT NULL on the clone) |
| column | `notification_log.claim_token` | 0721a:815 | yes |
| unique index | `notification_log_pos_sync_uq` (order_id, status) where kind='pos_sync' | 0721a:817 | yes |
| index | `orders_lazywait_deadline_queue_idx` | 0721a:1126 | no: dropped by 20260902120000_orders_index_cleanup (absent on clone) |
| index | `orders_lazywait_confirmation_required_idx` | 0721a:1131 | yes |

## Cron jobs and outbound requests

| Job | Schedule | Command | Defined at | Effective |
| --- | --- | --- | --- | --- |
| `account-deletion-processor` | `* * * * *` | `select public.invoke_account_deletion_processor();` | 0716:62-66 | yes (clone `cron.job`) |
| `lazywait-sync` | `* * * * *` | `select public.invoke_lazywait_sync_processor();` | 0720:310-314 | yes (clone `cron.job`) |

- 0716:39-50 `net.http_post` to `<account_deletion_project_url>/functions/v1/account-delete-scheduler`, header `x-process-secret` from Vault `account_deletion_process_secret`, body `{source, scheduled_at}`, 10 s. Every minute, unconditionally.
- 0720:248-253 `net.http_post` to `<lazywait_sync_project_url>/functions/v1/lazywait-sync`, header `x-sync-secret` from `integration_settings.secret_config->>'sync_trigger_secret'` (provider `lazywait`), body `{"limit":5}`, 140 s. Only after preflight passes.
- Neither stores the secret in `cron.job`. pg_net keeps request headers in `net.http_request_queue` until the background worker sends them; `net._http_response` holds status, body and error only. The driver copies `error_msg` (first 200 characters) into `lazywait_sync_requests.safe_error_message` (0720:172). Live contents not checked.

## Recorded fingerprints recomputed

- docs/MIGRATIONS.md:1695, row 39: skel `26b85de4256e` for 0720. Recomputed by the §4 transform (strip `--` comments, all whitespace and semicolons, lowercase, md5 first 12): `26b85de4256e`. Control: row 30 `cf7f3fc5e851` for 20260710180000 reproduced the same way.
- docs/MIGRATIONS.md:9576 and 20261015120000 header: `begin_lazywait_create_attempt` md5(prosrc) `b8b8e3b9583c` (2 387 chars) "as the chain replays it" from 0721a, and `c67adf40dece` (1 235 chars) for the body with whole-line comments removed. Both reproduced from 0721a's text between `as $$` and `$$;`.
- Rows 40 and 41 record no fingerprint (`—`).
- File sha256 prefixes today (8 characters, because one 12-character prefix is all digits): 0716 `ec33e7e0`, 0720 `822bc8ae`, 0721a `0046dbbd`, 0721b `14894741` (no document records these).

## Escapes

0721a:161 uses `E'\t\n\x0b\f\r '`; no `\u` escape appears in any of the four files. Whether the inline apply transport preserved `\x0b` live is unknown (not checked live). Locally the helper rejects tab, vertical tab, NBSP+BOM and the full set, accepts U+200B and U+0085, the same as JavaScript `String.prototype.trim()` (run with node).
