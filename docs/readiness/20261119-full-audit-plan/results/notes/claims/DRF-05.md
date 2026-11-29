# DRF-05 claims checked

| doc:line | claim | checked against | result | evidence |
| --- | --- | --- | --- | --- |
| database.md:15 | 162 migration files, earliest 2026-07-07 file, latest 2026-10-18 file | ls supabase/migrations at the pinned tree | true | 162 files; first and last names match |
| database.md:21-89 | 67 tables, created-in file | clone of chain | true except 2 tables added later | 69 tables live, 2 from later migrations |
| database.md:19 | none declared means not client-reachable or a gap | pg_policy on clone | false for 2 tables | lazywait_catalog_items and _pulls carry a staff-read policy made by dynamic SQL |
| database.md:23-89 | RLS policy counts | pg_policy on clone | stale for 11 tables | push_devices says 4, live 1 |
| database.md:328-329 | tap_begin_* defined twice, listed as present | 20261004120000_drop_tap_payment_rpcs.sql:92-93 | stale | both dropped |
| database.md:341 | 82 trigger names declared | pg_trigger | partly false | 3 names do not exist, 2 constraint triggers and 5 dynamic triggers missing |
| edge-functions.md:19-42 | 24 functions | supabase/functions, config.toml | true | all 24 have a config.toml table |
| edge-functions.md:30,33 | caller JWT for payment-return, payment-admin-test-return | index.ts imports | true but misleading | no auth at all, verify_jwt=false |
| environment.md:45-55 | server-side variables the code reads | grep of Deno.env.get | incomplete | two missing |
| testing.md:13 | 296 TS files, 99 SQL suites | find, ls | true | 135+109+51+1 = 296; 99 sql |
| testing.md:27 | deno test command as CI pins it | production-gates.yml:121 | true | identical text |
| testing.md:35 | existing-data step report-only until SQL_CI_EXISTING_DATA_BLOCKING set | run.sh:216,244; no workflow sets it | true | grep over .github |
