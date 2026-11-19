# Claims checked by CIW-01

| doc:line | claim | checked against | result | evidence |
| --- | --- | --- | --- | --- |
| change-control.yml:118 | every action and downloaded tool is pinned | `scripts/check-workflow-pins.mjs`, probes | true for actions, false in part for tools | F-CIW-01-003 |
| change-control.yml:49-50 | the registration is asserted before behaviour | step order `:51`, `:87`, `:98` | true | extracted step run: all five tools matched |
| deploy-functions.yml:81-84 | environment reviewers are inert on the current free private plan | `docs/OWNER_ACTIONS.md:710`, GitHub docs | contradicted | F-CIW-01-004 |
| deploy-functions.yml:47,159-160 | `all` is the seven payment functions | `ls supabase/functions` | true | seven `payment-*` directories, all with `index.ts` |
| deploy-functions.yml:33-36 | prerequisite migrations named by version | `ls supabase/migrations` | true | all three files present |
| deploy-functions.yml:138-139 | deployFunctionsWiring.test.ts runs jwt_flag against the real config.toml | the test file, a run | true | 11 passed |
| deploy-functions.yml / function-drift.yml / eas-*.yml: SHA comments | each SHA is the named tag | `git ls-remote --tags` | true | table in findings |
| function-drift.yml:6-7 | deploy-functions covers 4 of 22 functions | the tree | false (stale) | 24 entrypoints; `all` is 7 and any name deploys (F-CIW-01-006) |
| function-drift.yml:12-13 | compares names | CLI v2.122.0 table format | false in effect | reads the ID column (F-CIW-01-002) |
| docs.yml:3,66 | two checks / three scripts | steps `:71,:81,:89,:102` | false (stale) | four scripts (F-CIW-01-006) |
| design-system.yml:11-12 | does not gate unrelated pre-existing code | steps `:146,:149,:152` | false | full typechecks and unit suite (F-CIW-01-006) |
| eas-status.yml:3 | polls until the build finishes | `:43`, `:89`, `:111` | false for long builds | job timeout cuts the loop (F-CIW-01-005) |
| eas-build.yml:24-26 | the job never touches the repository | permissions, steps | true | `contents: read`, `persist-credentials: false` |
| eas-build.yml:93-100 | preflight never echoes values | `:108-120` | true | only names and counts are printed; stderr dumped only on failure |
| sql-suites.yml:99-104 | the path set matches what run.sh reads | `grep` of `.github/sql-ci/run.sh` | true | run.sh reads `supabase/migrations`, `supabase/tests`, `supabase/seed.sql` and its own directory |
| sql-suites.yml:248-249 | the gate fails closed | every arm `:250-271` | true | only `success`, or `skipped` with `relevant=false`, exit 0 |
| production-gates.yml:255-258 | the Vercel CLI is pinned | `:264` | true for the top-level package | `vercel@65.3.1`; its transitive dependencies are not locked |
