# Claims checked by SQH-01

| doc:line | claim | checked against | result | evidence |
| --- | --- | --- | --- | --- |
| bootstrap.sql:478-483 | the cast makes `decrypted_secret` non-updatable | `pg_get_viewdef`, `information_schema`, an UPDATE | false | F-SQH-01-001 |
| known-failing.txt:3 | the quarantined suites are not harness gaps | both suites run, causes removed in scratch | false | F-SQH-01-001, F-SQH-01-002 |
| known-failing.txt:65-68 | the remaining failure is a later case | suite run | false: still fails at READONLY | F-SQH-01-001 |
| known-failing.txt:15-17 | a quarantined suite that passes fails the build | `run.sh:167-172,241` | true | FIXED branch counts into `suite_unexpected_pass`, exit 1 |
| run.sh:152-163 | five suites need a second session and now run | grep of `test.dblink_conninfo`, runs with good and bad conninfo | true for five; a sixth builds its own | F-SQH-01-008 |
| run.sh:13-16 | the chain re-applies as a no-op | local run log | false, and labelled report-only | six files fail on replay (F-SQH-01-003) |
| run.sh:6-27 | 26 suites | `ls supabase/tests/*.sql` | stale (99) | F-SQH-01-007 |
| harness.sql:4 | ten suites impersonate with test.* GUCs | grep | stale (55) | F-SQH-01-007 |
| harness.sql:56-59 | the staff-MFA suite tests the pure predicate separately | `staff_mfa_aal2_test.sql:11-52` | true | it tests `aal_claim_satisfies_staff_mfa` and the wiring |
| bootstrap.sql:96-98 | live default ACL arwdDxtm / X / rwU | not re-read live | unknown; `m` implies PG17 while CI is PG16 | F-SQH-01-004 |
| bootstrap.sql:101-102 | 85 of 89 `revoke all on function` say public, anon | grep (dated 2026-09-19) | dated; today 301 statements, 226 single-line with both | not a finding |
| bootstrap.sql:399-407 | storage helper bodies match upstream and Production | not re-read live or upstream | unknown | |
| existing-data.sql:16-18 | no harness; admin at aal2 makes is_admin() real | `existing-data.sh` loads no harness.sql | true | `existing-data.sh:125-158` |
| existing-data.sql:110-112 | A redeems points, is cancelled and refunded, places a third | loaded onto a clone | true | `redeem -100` then `adjustment 100` on a2; balance 128 |
| seed.sql:3 | idempotent, no auth users | ON CONFLICT on every insert, no auth insert | true | |
| seed.sql:4 | runs as the service role | `run.sh:121` | false in CI (superuser) | F-SQH-01-007 |
| seed.sql:58-59 | the SQL suites place real orders against the coupons | `git grep SEEDPCT15\|SEEDFIX10` | true | four suites plus existing-data.sql |
| config.toml:5 | major_version 15 | CI 16, `docs/BACKUP_RECOVERY.md:31` 17.6 | mismatch | F-SQH-01-004 |
| config.toml (all) | every function has a verify_jwt entry | diff with `supabase/functions/*/` | true, 24 = 24 | |
| README.md:18,135-148,199 | current migration status 79 files / 85 rows | `ls supabase/migrations` | stale (162 files) | F-SQH-01-007 |
| README.md:109 | the SQL gate runs when database paths change | `sql-suites.yml:103` | true | |
| README.md:195-204 | related documents | each path | true, all exist | |
