# Claims checked: DBM-31

| Claim | Where | Result |
| --- | --- | --- |
| Two other run tables already keep 14 days | P:17-19 | true: `20260822090000` `c_retention` 14 days (:85); `20260720120000_lazywait_sync_scheduler.sql:159` deletes from `lazywait_sync_requests` |
| Every reader asks for the newest row of a kind, never a count over a window | P:33-45 | true for every effective function whose body names the three tables (template `prosrc` search) |
| Daily 01:10 UTC is 04:10 Riyadh, after loyalty expiry 00:20 and OTP sweep 00:40 | P:211-212 | true (template `cron.job`: `20 0 * * *`, `40 0 * * *`) |
| The paired test asserts the health summary is byte-identical | P:50-52 | true (`prune_operational_run_history_test.sql:223`) |
| `docs/MIGRATIONS.md` §53 exists | P:66 | true (`docs/MIGRATIONS.md:7323`) |
| Recorded sha256 / md5 / prosrc md5 for P | `docs/MIGRATIONS.md:1760` | all recompute: sha256 `da99296b2e7d`, file md5 `c95300da88be`, 13,906 characters (two `§`), prosrc md5 `43547fcf9568` / 4,307 |
| Recorded sha256 for F | `docs/MIGRATIONS.md:1766` | recomputes: `2fb83cfd710b` |
| Every other actor column already uses ON DELETE SET NULL | F:22-25 | true: every non-ownership key into `profiles`/`auth.users` in the template is `n`; ownership keys are `c` |
| `bdr_resolution_coherent` requires `resolved_at`, not `resolved_by` | F:30-31 | true: `CHECK ((status = 'pending' AND resolved_by IS NULL AND resolved_at IS NULL) OR (status <> 'pending' AND resolved_at IS NOT NULL))` |
| The console never reads the four columns | F:31-32 | true for `src/lib/opsApi.ts:492-495,602-603` (explicit lists without them); no client code names `branch_reference_reveals` |
| Production carried exactly these four NO ACTION keys | F:19-20 | unknown: live claim, not read (no live access in this audit step) |
