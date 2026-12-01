# SQH-01 second read: SQL CI harness, seed and Supabase config

Second, independent read of package SQH-01 at the pinned commit (fe53628), lenses
5.1 (every line), 5.3 and 5.7. Every file of the package was read in full. Nothing
under `results/` other than these two files was opened. One slip is disclosed: a
single `ls` of `results/` printed three top-level names (a file `INTERIM.md` and
directories `coverage` and `cross`); no finding content was seen.

"Current tree" below is the default-branch tip as of 2026-11-24 (50a2241). Of the
13 package files plus the workflow `sql-suites.yml`, only `run.sh` differs between
the pinned commit and that tip (see F-SQH-01-S010).

Method, beyond reading: the pinned tree was replayed on a local PostgreSQL 16.15 /
PostGIS 3.4 cluster: bootstrap, 162 migrations (also once more with each file as one
transaction), `harness.sql`, `seed.sql`, then all 99 suites each in its own clone.
Catalog and row fingerprints were taken before and after a second replay. The
existing-data stage was run from a scratch copy, with and without a seeded mutant.
Databases were clones or scratch databases and were dropped afterwards. No live
system was touched.

### F-SQH-01-S001 The cast meant to make `vault.decrypted_secrets.decrypted_secret` read-only is a no-op; the quarantined Lazywait scheduler suite still fails on it, and a second harness conflict sits behind it

- Severity: medium
- Aspect: tests, harness fidelity, truth of comments
- Where: `.github/sql-ci/bootstrap.sql:470-486` (table `vault.secrets`, view `vault.decrypted_secrets`); `.github/sql-ci/known-failing.txt:65-69`; `supabase/tests/lazywait_sync_scheduler_test.sql:113-117` and `:28-31`, `:266`; `.github/sql-ci/bootstrap.sql:336-353` (function `net.http_post`)
- Effective: yes (the harness runs in CI on every SQL-relevant change)
- What is wrong: `bootstrap.sql:478-483` says the view's `decrypted_secret` is "a CAST, not a bare column reference, and that is load-bearing", because a view of plain column references is auto-updatable and "Real Vault refuses" an update. But `vault.secrets.secret` is already `text` (`bootstrap.sql:473`), so `(secret)::text` is a same-type cast that the parser drops. The stored view is `secret AS decrypted_secret`, still a plain column reference, and the column is writable. `known-failing.txt:65-68` then states "The harness view now makes that column non-updatable, so the remaining failure is a later case in the same file". That is false: the suite still fails on its first guard, `READONLY FAILED`. Behind that guard is a second, independent conflict: the suite creates its own four-argument `net.http_post(url, headers, body, timeout_milliseconds)` stub (`:28-31`), while `bootstrap.sql:336-342` already defines a five-argument `net.http_post(text, jsonb, jsonb, jsonb, integer)`. The migration's named-argument call (`20260720…_lazywait_sync_scheduler.sql:248-253`) is then ambiguous.
- Evidence:
  - `bootstrap.sql:484-486`: `create or replace view vault.decrypted_secrets as select id, name, secret, (secret)::text as decrypted_secret, description, created_at from vault.secrets;`
  - Local, on the pinned chain: `select pg_get_viewdef('vault.decrypted_secrets'::regclass)` returns `secret AS decrypted_secret`; `information_schema.columns.is_updatable` is `YES` for all six columns including `decrypted_secret`; inside a rolled-back transaction `update vault.decrypted_secrets set decrypted_secret='y' where name='probe'` returned `UPDATE 1` and `vault.secrets.secret` read `y`.
  - Running the suite on a clone of the harness database: `ERROR: READONLY FAILED: vault.decrypted_secrets.decrypted_secret must be read-only (use create_secret/update_secret)` (psql reports offset line 280). The same text appears on a database built from the current tip's chain with the current tip's copy of the suite.
  - With only lines 113-117 of a scratch copy removed, the next failure is `CASE 6 FAILED: secret altered -> [<NULL>]`; adding the last outcome to that message gave `last_outcome=driver_error ec=42725` (SQLSTATE `ambiguous_function`). A direct call reproduces it: `net.http_post(url => text, headers => jsonb, body => jsonb, timeout_milliseconds => integer) is not unique`.
  - With both neutralised in scratch (guard removed, the harness's five-argument stub dropped) the suite prints `ALL LAZYWAIT SYNC SCHEDULER CASES PASSED` and exits 0.
- How to reproduce or confirm: clone a database built by `run.sh` (or build one: bootstrap, chain, `harness.sql`, `seed.sql`). Run `psql -v ON_ERROR_STOP=1 -f supabase/tests/lazywait_sync_scheduler_test.sql`. For the view: `select pg_get_viewdef('vault.decrypted_secrets'::regclass);` then the update above inside `begin; ... rollback;`. For the second conflict, copy the suite to a scratch file, delete lines 113-117, and re-run.
- Impact: every case of the Lazywait sync scheduler suite is unexecuted in CI (preflight failures, the vault URL and secret lookups, the 140000 ms timeout, outcome snapshots, row pruning, error redaction). That is the cron driver that moves orders to the POS. The quarantine is also documented with a wrong cause, so the next person is steered to a "later case" that does not exist yet, and the harness's Vault model is less strict than the real one it claims to copy. Because the suite would pass once two harness artefacts are fixed, the real regression guard is lost for no product reason. A quarantined suite also hides any new failure inside it, since only a pass is flagged.
- Confidence: confirmed (both causes reproduced; the end state after both fixes was run)
- Suggested fix: make the column a real expression (for example `coalesce(secret, '')`) or assert read-only by a statement that must fail rather than by `information_schema`; make the suite and harness agree on one `net.http_post` signature; correct `known-failing.txt:65-68`; then delete the quarantine line.
- Live step implied: none
- Fixed since the pinned commit: no. `bootstrap.sql:478-486` and `known-failing.txt:65-69` are identical at 50a2241, and the current copy of the suite fails the same way on a database built from the tip's chain.

### F-SQH-01-S002 `lazywait_mapping_test.sql` is quarantined only because `run.sh` loads `seed.sql` before the suites; it passes on an empty catalog

- Severity: medium
- Aspect: tests, harness fidelity, truth of comments
- Where: `.github/sql-ci/known-failing.txt:62-63`; `.github/sql-ci/run.sh:121`; `supabase/seed.sql:24-29`; `supabase/tests/lazywait_mapping_test.sql:100`
- Effective: yes
- What is wrong: the quarantine note is `STATUS products.total — assertion about a products column.` It gives no reason. The cause is that `run.sh:121` loads `supabase/seed.sql` into the template that every suite clones, so `public.products` already holds four seed rows. The suite expects exactly one (`lazywait_mapping_test.sql:100`: `if (v_status#>>'{products,total}')::int <> 1 then raise exception 'STATUS products.total'`). The product code is not at fault.
- Evidence:
  - `run.sh:121`: `psql_on "$TEMPLATE_DB" -f "$ROOT/supabase/seed.sql"`; `seed.sql:24-29` inserts four products.
  - On the harness database: `select count(*) from public.products` returns 4; the suite stops at `ERROR: STATUS products.total`.
  - After `truncate public.products cascade` in a clone, the same suite ends with `NOTICE: ALL MAPPING RPC CASES PASSED`, exit 0. The current tip's copy of the suite is byte-identical and fails the same way on a tip-built database.
- How to reproduce or confirm: `createdb -T <harness database> x`; `psql -d x -f supabase/tests/lazywait_mapping_test.sql` (fails); then `psql -d x -c "truncate public.products cascade"` on a fresh clone and re-run (passes).
- Impact: the suite checks that an accountant and a customer are refused `42501` on set and clear, that mapping changes touch only id and price-reference columns, and, notably, that the mapping status payload never leaks the Lazywait API token (`lazywait_mapping_test.sql:107-110`). None of that runs in CI. The quarantine also means a genuine new failure in those cases would be invisible.
- Confidence: confirmed
- Suggested fix: make the suite's count assertions relative to what it inserts (or delete seed catalog rows inside its own transaction), then remove it from `known-failing.txt`; write the reason of every quarantined suite next to its name.
- Live step implied: none
- Fixed since the pinned commit: no (`known-failing.txt`, `seed.sql` and the suite are unchanged at 50a2241; the suite fails on a tip-built database).

### F-SQH-01-S003 The existing-data stage is report-only and its invariants cannot fail on corrupted values; a mutant that rewrites order totals passes "every check"

- Severity: medium
- Aspect: tests, failure visibility, truth of comments
- Where: `.github/sql-ci/existing-data.sh:14-46` (header), `:89-90` (change selection), `:250-287` (invariants), `:342-362` (fingerprint diff); `.github/sql-ci/run.sh:192-221`; `.github/workflows/sql-suites.yml` (no `SQL_CI_EXISTING_DATA_BLOCKING` anywhere under `.github/workflows`)
- Effective: yes
- What is wrong: the stage exists because "Everything above starts from an EMPTY database, so no backfill in the chain has ever met a row" (`run.sh:193-194`). Three properties limit what it can catch. (1) It is report-only: `run.sh:216-221` prints a warning and exits 0 unless `SQL_CI_EXISTING_DATA_BLOCKING=1`, and the workflow never sets it, so the required `SQL suites gate` stays green when the stage fails. (2) The only hard checks are: no NOT VALID constraint added; no row count of six tables falls; one default address per holder; balance equals ledger; at most one `earn` per order. The row digest that detects changed values (`:343-362`) is printed as "information, not an assertion". (3) The change under test is chosen with `git diff --diff-filter=A` (`:89`), so an existing migration edited in place is never applied onto rows, and with a depth-1 or non-git checkout the stage silently re-applies the newest file instead (`:93-96`).
- Evidence: from a scratch copy of the harness tree, with `SQL_CI_NEW_MIGRATIONS` naming a mutant file whose whole body is `update public.orders set total = 0 where status = 'delivered'; update public.order_items set quantity = quantity + 1;`. Output: all five `ok    ...` invariant lines, `ok    smoke: a customer order placed and settled after the change`, a fingerprint diff listing `orders ... content changed` and `order_items ... content changed`, and `existing data: every check passed`, exit 0. The unmodified newest migration also passes (`no existing row changed`), so the stage does work as a smoke.
- How to reproduce or confirm: copy `supabase/migrations`, `supabase/seed.sql` and `.github/sql-ci` to a scratch directory, change `EXISTING_DB` in the copy of `existing-data.sh`, add the mutant migration (name sorts last), run `SQL_CI_NEW_MIGRATIONS=<mutant> bash .github/sql-ci/existing-data.sh` against a local server.
- Impact: a migration that mis-rewrites money or status columns on live rows (the class the stage was built for) is reported as success, and even a failure is not a merge blocker. The header's own motivating example (a backfill demoting every default address) is the one pattern an invariant covers.
- Confidence: confirmed
- Suggested fix: decide an owner policy on blocking; assert that the digest of tables the change does not declare it touches is unchanged (an allow-list per change), and apply modified existing files as well as added ones.
- Live step implied: making it blocking is a workflow variable change (owner decision, CLAUDE.md section 12 for the required-check list).
- Fixed since the pinned commit: no (`existing-data.sh` identical at 50a2241; no `EXISTING_DATA` in the tip's workflows).

### F-SQH-01-S004 Three different PostgreSQL majors across CI (16), local config (15) and Production (17.6), and the harness cannot represent the PG17-only `MAINTAIN` privilege its own default-privilege comment cites

- Severity: low
- Aspect: harness fidelity, config, truth of comments
- Where: `.github/workflows/sql-suites.yml:126` (`image: postgis/postgis:16-3.4`); `supabase/config.toml:5` (`major_version = 15`); `docs/BACKUP_RECOVERY.md:31` (`Postgres 17.6.1.141`); `.github/sql-ci/bootstrap.sql:96` and `:117-122`
- Effective: yes
- What is wrong: no layer of the repository exercises the version Production runs. `bootstrap.sql:96` records Production's default table ACL as `arwdDxtm`; the trailing `m` is MAINTAIN, which exists only in PostgreSQL 17. On the PG16 harness the same `grant all on tables` produces `arwdDxt`. The harness section is titled FAITHFUL (`bootstrap.sql:76`, `:115`), and `revoke maintain` is not even parseable there.
- Evidence: on the harness database `pg_default_acl` shows `anon=arwdDxt/...` for tables; `revoke maintain on table public.orders from anon` returns `ERROR: unrecognized privilege type "maintain"`; `has_table_privilege('anon','public.orders','MAINTAIN')` returns `unrecognized privilege type`. The privilege-hardening migrations revoke by explicit list (`20260919…_security_audit_db_hardening.sql:195-205` revokes insert, update, delete; `20260929…_db_advisor_hardening.sql:85-95` revokes truncate, trigger, references), so on a PG17 table with default `arwdDxtm` those leave `m` in place for the roles named. Production's real state was not read (live access is out of scope), so whether `anon` or `authenticated` still hold MAINTAIN on those eleven tables is unknown.
- How to reproduce or confirm: the three file lines above; the two SQL statements on any PG16 database. To settle the Production question, the owner or a later live-read step queries `relacl` of those tables on PG17.
- Impact: low as far as reachable harm (MAINTAIN needs a path that runs VACUUM, ANALYZE, REINDEX or LOCK as that role, and none was found in the package). The structural point is that grant assertions in migrations and suites are proven on a database whose privilege vocabulary differs from Production's, and `supabase start` builds a third version.
- Confidence: confirmed for the version mismatch and the harness ACL; suspected for the Production ACL (unknown without a live read)
- Suggested fix: pick one major (Production's) for CI and `config.toml`; if CI cannot move, document the delta and add a live read of table ACLs to the audit's live step.
- Live step implied: a read-only catalog query of `relacl` on Production (audit live phase); any revoke it motivates is a migration and an owner action.
- Fixed since the pinned commit: no (`config.toml` still says 15 and the workflow still pins 16-3.4 at 50a2241).

### F-SQH-01-S005 `bootstrap.sql` differs from Supabase in ways its header does not list, and it carries stubs nothing uses

- Severity: low
- Aspect: harness fidelity, dead code, truth of comments
- Where: `.github/sql-ci/bootstrap.sql:6-8`, `:15-23` (header), `:153-163` (`auth.users`), `:202-221` (`auth.role`, `auth.email`), `:229` (grant), `:395-397` (storage grants), `:418-439` (`storage.allow_only_operation`), `:470-532` (vault)
- Effective: yes
- What is wrong: the header promises "the SMALLEST surface" and says "Two things are deliberately faked". The file also fakes or diverges on:
  - `auth.users`: `bootstrap.sql:229` grants `authenticated` select, insert, update and delete, which Supabase does not (comment: suites insert while impersonating), and the table has no unique constraint on phone or email. A policy or invoker function that wrongly reads `auth.users` as `authenticated` passes here and fails in Production. No policy in the chain references `auth.users` today (checked by search).
  - `storage.objects`: `anon` receives no privilege (`:395-397`). `supabase/tests/server_input_bounds_test.sql:307-312` says Production grants `anon` select, insert, update, delete "(read live 2026-11-11)", and that suite re-grants it inside its own transaction "so the anon checks cannot pass for want of a privilege". The compensation is local to one suite, so any other storage-policy test would pass for the wrong reason.
  - Vault: `vault.create_secret` upserts (`:508-512`); Supabase's raises on a duplicate name (from knowledge, not verifiable offline). `vault.update_secret` has four arguments (`:517-522`) while the repository's own `20260928…_admin_push_closure_notifications.sql:742-744` records that live takes five. `vault.secrets` lacks `key_id`, `nonce`, `updated_at`.
  - Unused stubs: `auth.role()` and `auth.email()` (the only references in the whole tree are in this file; search validated by finding `auth.uid()` in 100+ places) and `storage.allow_only_operation` (zero references in migrations and tests). `auth.role()` also falls back to `current_user`, where Supabase returns NULL.
- Evidence: the quoted lines; the unique search results above.
- How to reproduce or confirm: `grep -rn "auth\.role\|auth\.email" supabase apps .github` (only `bootstrap.sql` hits); read the suite lines cited.
- Impact: low today. It weakens the standing claim that a green chain predicts Production, mostly for storage and Vault paths, and the claim itself is not fully documented.
- Confidence: confirmed for the storage grant, the unused stubs and the argument count; likely for the auth.users, unique-constraint and upsert differences (Supabase behaviour recalled, not checked live).
- Suggested fix: add the `anon` storage grant to the bootstrap (and delete the per-suite compensation), delete unused stubs, rewrite the header as a list of every divergence.
- Live step implied: none
- Fixed since the pinned commit: no (file identical at 50a2241).

### F-SQH-01-S006 Nothing stops `harness.sql`, `bootstrap.sql` or `run.sh` from being run against a real project

- Severity: low
- Aspect: authorization, data, defence in depth
- Where: `.github/sql-ci/harness.sql:14-67` (no guard); `.github/sql-ci/bootstrap.sql:179-221`; `.github/sql-ci/run.sh:37-61`; `supabase/seed.sql:62-65`
- Effective: yes (as a latent hazard; the files are only used in CI)
- What is wrong: `harness.sql` replaces `public.jwt_has_aal2()` with `select true` and `public.current_app_role()` with a version that honours `test.is_admin` and `test.is_staff` settings. Both functions are owned by the same role that applies migrations in Production, so a `create or replace` by that role would succeed and would turn the staff MFA gate into a role-only check. The file has no guard such as refusing to run when `supabase_migrations.schema_migrations` exists. `run.sh` points at whatever `PGHOST` names and drops and creates `sma_*` databases there with no host check, although its own header says it "must never point at Production". `seed.sql` inserts two active, unbounded coupons (`SEEDPCT15`, `SEEDFIX10`, `seed.sql:62-65`); its comment records that look-alike codes were once found live.
- Evidence: the installed body on the harness database is `select true;` (md5 of `prosrc` fea61f3c6694…); file lines above. The scenario is not executed against any shared system; nothing was run outside local clones.
- How to reproduce or confirm: read `harness.sql:61-67`; on a local clone built without `harness.sql`, compare `public.is_admin()` for an admin profile at `aal1` before and after applying it.
- Impact: needs a human or agent to run the wrong file at the wrong target. CLAUDE.md sections 8 and 10 forbid it, and the owner's tooling does not use these paths. The consequence if it happened is high (MFA bypass for every admin RPC and every staff RLS policy), hence recorded despite low likelihood.
- Confidence: confirmed that no guard exists; suspected that it would apply as described on Production (not tried, by rule)
- Suggested fix: first statement of each harness file a `do` block that raises if `to_regclass('supabase_migrations.schema_migrations')` is not null (or if the database name does not start with the expected prefix); in `run.sh` refuse non-local `PGHOST`.
- Live step implied: none
- Fixed since the pinned commit: no (`harness.sql`, `bootstrap.sql`, `seed.sql` identical at 50a2241; `run.sh` changed only around the replay, F-SQH-01-S010).

### F-SQH-01-S007 The AAL2 stub is on by default for every suite; only 8 of 99 restore the real predicate, and no suite enumerates the staff-callable functions

- Severity: low
- Aspect: tests, authorization
- Where: `.github/sql-ci/harness.sql:51-67`; `supabase/tests/staff_mfa_aal2_test.sql:34-44`
- Effective: yes
- What is wrong: after the chain, `jwt_has_aal2()` is replaced with `select true`, so `is_admin()` and `is_staff()` reduce to the role check in every suite that does not opt out. The opt-out is a copy of the real body inside the suite; I found it in 8 suites (`server_input_bounds`, `customer_push_device_counts`, `payment_refund_visibility`, `advisor_fixes`, `admin_lazywait_sync_monitor`, `drop_push_devices_admin_select`, `rls_initplan_live_board_order_year`, `admin_loyalty_stats`). On the harness database 73 client-callable `SECURITY DEFINER` functions and 73 policies reference `is_admin()` or `is_staff()`. The dedicated suite tests the pure parser and then checks wiring with `position('jwt_has_aal2' in v_admin) = 0` (`staff_mfa_aal2_test.sql:39-44`); a comment containing that word would satisfy it. A new admin function that tests `current_app_role() = 'admin'` directly would pass every suite.
- Evidence: counts from `pg_proc` and `pg_policies` on the harness database (73 and 73); the eight file hits for a `create or replace function public.jwt_has_aal2` in `supabase/tests`; two direct `current_app_role()` users exist (`is_branch_operator`, `is_call_center`) and are intentionally outside MFA per `ops_roles_test.sql`.
- How to reproduce or confirm: `grep -ln "create or replace function public.jwt_has_aal2" supabase/tests/*.sql | wc -l`; the catalog counts above.
- Impact: the AAL2 requirement on a function is proven only where its author remembered to opt out. Whether each of the 73 functions has such a test is the DBT audit's question; recorded here because the opt-out default is a harness design choice.
- Confidence: confirmed (default and count); likely (that some of the 73 lack an aal1-refusal test; not enumerated in this package)
- Suggested fix: invert the default (real predicate unless a suite opts in to a stub), or add one catalog-level test that every client-callable function granting staff powers refers to `is_admin`/`is_staff` and is exercised at `aal1`.
- Live step implied: none
- Fixed since the pinned commit: no (`harness.sql` identical at 50a2241).

### F-SQH-01-S008 `run.sh` cannot tell a skipped suite from a passed one, and the six dblink suites use two different connection mechanisms

- Severity: low
- Aspect: tests, failure visibility, truth of comments
- Where: `.github/sql-ci/run.sh:152-175`; `supabase/tests/lazywait_presend_concurrency_test.sql:54-59`; `supabase/tests/server_input_bounds_test.sql:770`
- Effective: yes
- What is wrong: `run.sh:152-163` explains that five concurrency suites had been skipping green and that the fix is to hand each a conninfo. The fix removes one cause. A suite that still prints `NOTICE: SKIP ...` (for example if the `dblink` extension is unavailable, which the suites swallow with `exception when others then null`) exits 0 and `run.sh:174` reports `ok`; stderr is read only on failure. And there are six dblink suites, not five: `server_input_bounds_test.sql:770` builds `format('dbname=%s user=%s', current_database(), current_user)` and ignores `test.dblink_conninfo`, so it depends on local trust authentication.
- Evidence: a clone run of `lazywait_presend_concurrency_test.sql` without the setting: exit 0, stderr `NOTICE: SKIP presend concurrency: set test.dblink_conninfo to a self-connection string to run.` In this environment (socket, peer authentication) the other five pass once given a working conninfo, and `server_input_bounds_test.sql` fails with `Peer authentication failed` because it ignores the setting; that failure is environmental here and unverified for CI.
- How to reproduce or confirm: run a dblink suite without the `set_config`; check the exit code and stderr.
- Impact: a future environment change that makes `dblink` unavailable would turn five concurrency guards (single-claim refund safety, POS pre-send races, per-phone OTP lock) back into silent passes.
- Confidence: confirmed (mechanism); suspected (that it happens in CI; not observed)
- Suggested fix: after a passing suite, fail the build if stderr contains `SKIP`; make `server_input_bounds_test.sql` read the shared setting.
- Live step implied: none
- Fixed since the pinned commit: no (tip's `run.sh` differs only around the replay).

### F-SQH-01-S009 Stale counts and a stale "current" migration status in the comments and the supabase README

- Severity: low
- Aspect: truth of comments, documentation
- Where: `supabase/README.md:3`, `:18`, `:135-148`, `:199`; `.github/sql-ci/run.sh:6-7`, `:19-20`, `:27`, `:152-158`; `.github/sql-ci/known-failing.txt:4-12`; `.github/sql-ci/harness.sql:4`; `.github/sql-ci/bootstrap.sql:101-103`
- Effective: yes
- What is wrong: `supabase/README.md:135-148` is headed "Current migration status" and gives 79 repository files, 85 live rows and latest version `20260810…` (a 14-digit stamp, shortened here), as read on 2026-08-12, while the pinned tree holds 162 files; `:3` says "Updated 2026-08-12" yet the page quotes 2026-11-11 decisions at `:38` and `:160`; `:18` and `:199` still send readers to the August snapshot as the "latest" one. CLAUDE.md section 14 forbids dated counts presented as current. Comment counts: "Twenty-six suites" and "24 of the 26 suites" (`run.sh:6-7`, `:19-20`; actual 99 files), "the other twenty-five" (`:27`), "five suites" that need a second session (`:152-158`; six), "eleven suites that DO pass" and "fifteen" (`known-failing.txt:9-12`), "Ten of the suites impersonate a caller with test.* GUCs" (`harness.sql:4`; 55 files reference `test.auth_uid`, `test.is_admin` or `test.is_staff`), and "85 of the 89 `revoke all on function` statements" (`bootstrap.sql:101-103`; a multi-line-aware count of the pinned migrations gives 296 of 299 naming `anon`).
- Evidence: counts recomputed from the tree: `ls supabase/migrations | wc -l` is 162, `ls supabase/tests | wc -l` is 99; the revoke count by a script that strips comments and reads each statement to its semicolon.
- How to reproduce or confirm: the commands above.
- Impact: misleading to a reader who trusts "current", mostly an operator looking at migration state; no behavioural effect.
- Confidence: confirmed
- Suggested fix: replace the README status block with a pointer to the owning document (CLAUDE.md section 8 / `docs/MIGRATIONS.md`), and drop numbers from comments or date them.
- Live step implied: none
- Fixed since the pinned commit: no (README identical at 50a2241).

### F-SQH-01-S010 The idempotence replay ran in place on the suites' template; no effect was measurable at the pinned commit, and the tip already moved it to a clone

- Severity: info
- Aspect: harness fidelity, concurrency of state
- Where: `.github/sql-ci/run.sh:85-112` (pinned); current tree `run.sh:85-123`
- Effective: no (no measurable difference at the pinned commit)
- What is wrong: at the pinned commit the "re-applying the chain" step ran against `$TEMPLATE_DB`, the database every suite is cloned from, and not transactionally (`psql -f`, no `-1`). A migration that refuses part-way would leave statements applied. The tip's comment records that this "put that mixed state under every suite" once a later migration legitimately changed a body that an older file pins.
- Evidence: I built the pinned chain once, fingerprinted functions (body hash, ACL, security flag, config), policies, triggers, indexes, constraints, columns, ACLs, cron jobs and the row counts of every public, cron, vault, net and storage table; replayed all 162 files (6 failed, as the step's comments expect); fingerprinted again. The two fingerprints were identical, as were the row counts. Applying each of the 162 files as one transaction (`psql -1`), as Production's apply does, also succeeded.
- How to reproduce or confirm: as described, local only.
- Impact: none measured at this commit; recorded because the hazard was real and was independently identified, and it confirms that "all 162 migrations apply cleanly one transaction at a time" holds.
- Confidence: confirmed (measurement); the earlier hazard is the maintainers' own account in the tip's comment
- Suggested fix: none needed (done at the tip).
- Live step implied: none
- Fixed since the pinned commit: yes. Current tree `.github/sql-ci/run.sh:85-97` creates `sma_chain_replay` as a clone and replays there; `:122-123` says the replay "ran on its own clone and is already dropped".
