# SQH-01 findings: SQL CI harness, seed and Supabase config

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `.github/sql-ci/bootstrap.sql` (1-260, 261-532),
`existing-data.sh` (1-190, 191-368), `existing-data.sql` (1-150), the four
extension stubs (1-6, 1-10, 1-6, 1-10), `harness.sql` (1-77),
`known-failing.txt` (1-69), `run.sh` (1-249), `supabase/README.md` (1-204),
`supabase/config.toml` (1-150), `supabase/seed.sql` (1-65). For context, and
not as part of this package, `.github/workflows/sql-suites.yml` lines 95-230
were read (the service image and the stub install step).

Method. Everything executed ran on the local socket Postgres (16.15) in clones
of `sma_chain_template` or in databases built from scratch, named
`audit_sqh_01_<n>`, all dropped afterwards. The template was not modified.

- Both quarantined suites were run against a clone and their actual failure
  read. Each was then re-run after removing the cause in a scratch clone, to see
  what the quarantine hides.
- A database was built with bootstrap, the 162 migrations applied **once**,
  `harness.sql` and the seed, and compared with the template that `run.sh`
  builds (chain applied twice). Compared: 1,187 catalog lines (function
  definitions with ACL and config, policies, constraints, table ACLs and RLS,
  triggers, indexes, cron jobs, column ACLs) and every row of every table in
  `public`, `auth`, `cron`, `net`, `storage` and `vault`, with timestamp and id
  columns excluded.
- The four dblink concurrency suites that read `test.dblink_conninfo` were run
  with a working and with a broken conninfo. With the broken one, all four
  exited 3 with `could not establish connection`, so they fail closed rather
  than skipping.
- `existing-data.sql` was loaded onto a chain clone and its result read back.
- Each bootstrap stub was compared with the chain's call sites by grep. Every
  grep was first checked on a known positive: `auth.uid` gives 193 hits, and
  `cron.unschedule` and `vault.create_secret` both have hits.

Nothing live was read or written. No critical or high findings.

### F-SQH-01-001 The vault stub view is updatable, so `lazywait_sync_scheduler_test` is quarantined for a reason its own record says is fixed, and 14 of its 17 cases never run

- Severity: medium
- Aspect: tests, harness fidelity, truth of comments
- Where: `.github/sql-ci/bootstrap.sql:478-486` (`vault.decrypted_secrets`); `.github/sql-ci/known-failing.txt:3,65-69`; `supabase/tests/lazywait_sync_scheduler_test.sql:28-37,113-116`; `.github/sql-ci/bootstrap.sql:336-353` (`net.http_post`)
- Effective: yes
- What is wrong: `bootstrap.sql:478-483` says the column is a cast, not a bare
  column reference, so `decrypted_secret` is not updatable. `secret` is already
  `text`, so `(secret)::text` is a no-op cast that the parser removes. The view
  is stored as `secret AS decrypted_secret`, the column reports
  `is_updatable = YES`, and an `UPDATE` of it succeeds: the exact thing the
  comment says the view prevents. `known-failing.txt:65-68` says the
  harness view now makes that column non-updatable, so the remaining failure is
  a later case. In fact the suite still fails on that same READONLY check. Once
  the view is fixed, the next failure is also caused by the harness, not by the
  migration. The suite's own stub
  `net.http_post(url, headers, body, timeout_milliseconds)` (test lines 28-37)
  has a different signature from bootstrap's
  `net.http_post(url, body, params, headers, timeout_milliseconds)`, which
  matches pg_net. `create or replace` therefore adds an overload instead of
  replacing the function, and the driver's named-argument call becomes
  ambiguous. `known-failing.txt:3` ("These are NOT harness gaps") is false for
  this entry.
- Evidence: on `sma_chain_template`, `pg_get_viewdef('vault.decrypted_secrets')`
  returns `secret AS decrypted_secret`; `information_schema.columns` gives
  `decrypted_secret | YES`; `begin; update vault.decrypted_secrets set decrypted_secret='x' where false; rollback;`
  returns `UPDATE 0` (no error). Running the suite on a clone fails at
  `:280: ERROR: READONLY FAILED: vault.decrypted_secrets.decrypted_secret must be read-only`.
  After redefining the view with `(secret || '')::text` (is_updatable then
  `NO`), it fails at `CASE 6 FAILED: secret altered -> [<NULL>]`. With both
  overloads present, a direct named call returns
  `function net.http_post(url => unknown, body => jsonb, headers => jsonb, timeout_milliseconds => integer) is not unique`.
  With bootstrap's overload dropped as well, the suite prints
  `ALL LAZYWAIT SYNC SCHEDULER CASES PASSED` and exits 0.
- How to reproduce or confirm: `createdb -T sma_chain_template x`; run the suite with `psql -v ON_ERROR_STOP=1 -f`; then apply the two scratch changes above and run it again.
- Impact: CI never runs the lazywait-sync driver's cases 1-14: run row created
  before preflight, fail-closed preflight on a missing integration, secret or
  project URL with zero HTTP calls, the secret sent verbatim, the 140 s timeout
  bound, and reconciliation from `net._http_response`. A regression in the cron
  driver that calls the POS worker every minute would merge green. Nothing is
  wrong today: the migration passes every case once the harness is corrected.
- Confidence: confirmed by local execution
- Suggested fix: make the stub column a real expression (or a function call),
  correct the suite's stub to pg_net's argument order (or drop bootstrap's
  overload inside the suite), un-quarantine the suite, and correct both
  comments.
- Live step implied: none

### F-SQH-01-002 `lazywait_mapping_test` fails only because `run.sh` loads the seed, so the one check that the mapping status never leaks the Lazywait API token does not run in CI

- Severity: medium
- Aspect: tests, secrets
- Where: `.github/sql-ci/known-failing.txt:62-63`; `.github/sql-ci/run.sh:115-122`; `supabase/seed.sql:24-29`; `supabase/tests/lazywait_mapping_test.sql:100-112`
- Effective: yes
- What is wrong: the quarantine reason reads "STATUS products.total —
  assertion about a products column". The real cause is that the suite expects
  `products.total = 1` from its own fixture. `run.sh:121` loads `seed.sql` into
  the template before every suite, and the seed adds four products
  (`seed.sql:25-28`), so the total is 5. This is a harness-caused failure that
  the record (`known-failing.txt:3`) says cannot exist. Because the suite stops
  at line 100, everything after it is skipped: `blocked_orders`,
  `secrets_configured`, readiness, the "token must NEVER appear in the status
  payload" assertion (lines 106-110), the customer `42501` refusal (113-119) and
  the clear-mapping checks.
- Evidence: the clone fails at
  `lazywait_mapping_test.sql:132: ERROR: STATUS products.total`. The template has
  `select count(*) from public.products` → `4`. After
  `delete from product_modifier_groups; delete from products;` (replica mode)
  on a clone, the suite prints `ALL MAPPING RPC CASES PASSED` and exits 0.
  `git grep -l lazywait_mapping_status` finds the staff console client
  `src/lib/api.ts` and only this one suite.
- How to reproduce or confirm: as above, in a clone of `sma_chain_template`.
- Impact: the console's Lazywait mapping screen calls an RPC whose
  `SECURITY DEFINER` body reads `integration_settings.secret_config`. If a
  later change makes it return the POS API token, no CI check catches it. It
  does not leak today (the assertion passes once the seed products are
  removed).
- Confidence: confirmed by local execution
- Suggested fix: count relative to a baseline taken before the fixture, or
  count only the fixture's own rows; then un-quarantine.
- Live step implied: none

### F-SQH-01-003 The report-only idempotence replay runs into the template every suite is cloned from, without a transaction per file

- Severity: low
- Aspect: harness fidelity, failure
- Where: `.github/sql-ci/run.sh:85-105` (replay loop), `:111`, `:150`
- Effective: no
- What is wrong: after the chain, `run.sh` re-applies every migration into
  `sma_chain_template` with `psql -f` and ON_ERROR_STOP, without
  `--single-transaction`. Suites are then cloned from that template. A file that
  fails part-way through the replay leaves its earlier statements committed. Six
  files fail today. In one of them,
  `20260710140000_whatsapp_otp.sql:74-76`, the replay commits
  `drop constraint integration_settings_provider_type_check` and then fails on
  the re-`add` (`check constraint ... is violated by some row`). The constraint
  comes back only because a later file
  (`20260710170000_email_integration.sql`) re-adds it during the same replay. So
  the database the suites test is a chain applied twice with gaps. Production
  holds the chain applied once.
- Evidence: the local run log
  (`results/dynamic/sql-ci-run.log:179-217`) shows six `not idempotent` files
  and their failing lines. A database with the chain applied once
  (`audit_sqh_01_2`) and the template produced byte-identical sorted catalog
  listings (1,187 lines each, `diff` empty). Their table contents differ only in
  `now()` timestamps, `gen_random_uuid()` ids and the database name.
- How to reproduce or confirm: build bootstrap + chain once + harness + seed into a fresh database and compare with the template as above.
- Impact: none today, as measured. A future migration whose drop-and-recreate
  fails half-way on replay, with no later file to repair it, would change what
  every suite tests, silently, because the replay is report-only.
- Confidence: confirmed (mechanism and today's equality)
- Suggested fix: replay into a separate throwaway database, or use
  `--single-transaction` per file for the replay.
- Live step implied: none

### F-SQH-01-004 Three Postgres major versions: local CLI 15, CI 16, Production recorded as 17

- Severity: low
- Aspect: harness fidelity, configuration
- Where: `supabase/config.toml:4-5` (`major_version = 15`); `.github/workflows/sql-suites.yml:126` (`postgis/postgis:16-3.4`); `.github/sql-ci/bootstrap.sql:96,117-118`; `docs/BACKUP_RECOVERY.md:31`
- Effective: yes
- What is wrong: `docs/BACKUP_RECOVERY.md:31` records Production as
  `Postgres 17.6.1.141`. `bootstrap.sql:96` records the live default ACL as
  `arwdDxtm`, and `m` (MAINTAIN) exists only from PG17. CI runs PG16, so
  `bootstrap.sql:117-118` cannot model the `m` it quotes. `config.toml` pins
  local stacks to PG15. A green chain on 16 does not predict 17 for anything
  that changed between them, for example PG17 running maintenance
  operations (`CREATE INDEX`, `REFRESH MATERIALIZED VIEW`, `ANALYZE`) with a
  restricted `search_path`.
- Evidence: the template reports `PostgreSQL 16.15`. A catalog query found 0
  indexes that depend on a non-`pg_catalog` function and 0 materialized views,
  so the PG17 maintenance `search_path` change has nothing to break today.
- How to reproduce or confirm: `select version()` on the template; read the three locations above.
- Impact: low today. A future migration with an expression index on a
  function in `public`, or a test of MAINTAIN grants, would behave differently
  in CI and Production.
- Confidence: likely. Production version taken from the repository's own record; not read live.
- Suggested fix: run CI on a PG17 PostGIS image and set `major_version = 17`.
- Live step implied: none

### F-SQH-01-005 Several bootstrap stubs accept what Supabase or pg_cron would refuse

- Severity: low
- Aspect: harness fidelity
- Where: `.github/sql-ci/bootstrap.sql:282-297` (`cron.schedule`), `:299-315` (`cron.unschedule` ×2), `:497-515` (`vault.create_secret`), `:202-211` (`auth.role`), `:229` (grant on `auth.users`), `:320-355` (no `net._http_response`)
- Effective: no
- What is wrong: each of these is more permissive than the real thing, so a
  migration that is wrong in that way passes CI:
  - `cron.unschedule(name)` returns `false` for a missing job. In pg_cron it
    raises `could not find valid entry for job`.
  - `cron.schedule` stores any schedule string. pg_cron parses and rejects an
    invalid one.
  - `vault.create_secret` upserts on a duplicate name. Real Vault's unique name
    index raises.
  - `auth.role()` falls back to `current_user`. Supabase's returns null when no
    claim is set.
  - `authenticated` is granted DML on `auth.users`. Supabase grants clients
    none.
  - `net._http_response` is not created, although the effective
    `invoke_lazywait_sync_processor` reads it
    (`20260720120000_lazywait_sync_scheduler.sql:189,200`).
- Evidence: every current call site was checked.
  - Both `cron.unschedule` calls are guarded by `if exists`
    (`20260723120000…:175-180`).
  - `vault.create_secret` is guarded by `if not exists`
    (`20260928120000…:741,752`) or keyed on a fresh uuid
    (`20260917120000…:240`).
  - All 12 schedules in the template's `cron.job` are valid five-field
    expressions.
  - `grep -rn "auth\.role()"` over migrations and tests finds nothing (same
    pattern finds `auth.uid` 193 times).
  - Only two `public` functions read `auth.users`, and both are
    `SECURITY DEFINER` (`anonymize_account_data`, `admin_set_comp_member`). No
    policy or view reads it.
  - `net._http_response` is supplied only by the quarantined suite (F-SQH-01-001).
- How to reproduce or confirm: the greps and catalog queries quoted above, on a clone.
- Impact: none today. The harness cannot catch an unguarded `unschedule`, a
  duplicate Vault secret name, a mistyped cron expression or an invoker path
  through `auth.users`, all of which would fail only at Production apply or run
  time.
- Confidence: confirmed for the call sites; likely for the upstream behaviours (from pg_cron and Vault source as known, not re-read here).
- Suggested fix: make the stubs raise where upstream raises, and validate the five-field schedule shape.
- Live step implied: none

### F-SQH-01-006 Every suite runs with the AAL2 check forced true and the role helper replaced; the real predicate is exercised only by eight pasted copies

- Severity: info
- Aspect: tests, authorization, duplicate code
- Where: `.github/sql-ci/harness.sql:31-49` (`current_app_role`), `:61-67` (`jwt_has_aal2`); `supabase/migrations/20260810142000_staff_mfa_aal2.sql:23-30`; `supabase/migrations/20260707120100_profiles.sql:27-32`
- Effective: yes
- What is wrong: `harness.sql` replaces `jwt_has_aal2()` with `select true`,
  and replaces `current_app_role()` with a version that ignores
  `profiles.role` whenever a `test.*` GUC is set. As a result `is_admin()` (role
  **and** AAL2, `CLAUDE.md` §7) is tested as role-only in the remaining
  suites. Eight suites restore the production body by pasting it:
  `admin_lazywait_sync_monitor`, `admin_loyalty_stats`, `advisor_fixes`,
  `customer_push_device_counts`, `drop_push_devices_admin_select`,
  `payment_refund_visibility`, `rls_initplan_live_board_order_year`,
  `server_input_bounds`. The existing-data stage loads no harness. All eight
  copies match the effective body today
  (`select public.aal_claim_satisfies_staff_mfa(auth.jwt() ->> 'aal');`).
- Evidence: `grep -ln "function public.jwt_has_aal2" supabase/tests/*.sql`
  gives the eight files, and each copy was read.
- How to reproduce or confirm: the grep above.
- Impact: if `jwt_has_aal2` changes, the eight copies keep testing the old
  rule. No suite outside those eight can detect an AAL1 caller passing an admin
  gate.
- Confidence: confirmed
- Suggested fix: install the restore once, as a harness helper that copies the
  body from the migration, rather than pasting it into each suite.
- Live step implied: none

### F-SQH-01-007 Dated counts and claims presented as current in the harness and in `supabase/README.md`

- Severity: low
- Aspect: truth of comments, documentation
- Where: `supabase/README.md:3,18,135-148,199`; `.github/sql-ci/run.sh:6-9,19-20,26-27`; `.github/sql-ci/harness.sql:4`; `.github/sql-ci/known-failing.txt:3,10-13`; `supabase/seed.sql:4`
- Effective: yes
- What is wrong:
  - `supabase/README.md` is headed "Updated 2026-08-12". Under "Current
    migration status" it gives 79 repository files and 85 live rows, and it
    calls `docs/MIGRATION_RECONCILIATION_20260812.md` the latest snapshot. The
    tree holds 162 migration files.
  - `run.sh` speaks of 26 suites ("24 of the 26", "the other twenty-five"); the
    tree holds 99.
  - `harness.sql:4` says ten suites impersonate with `test.*` GUCs; 55 do.
  - `known-failing.txt:3` says the quarantined suites are not harness gaps.
    Both are (F-SQH-01-001, F-SQH-01-002).
  - `seed.sql:4` says the seed runs as the service role. `run.sh:121` runs it as
    the bootstrap superuser, and the Supabase CLI runs `db reset` seeds as
    `postgres`.
- Evidence: `ls supabase/migrations | wc -l` → 162; `ls supabase/tests/*.sql | wc -l` → 99; `grep -l "test\.auth_uid\|test\.is_admin\|test\.is_staff" supabase/tests/*.sql | wc -l` → 55.
- How to reproduce or confirm: the commands above.
- Impact: a reader is misled about the state of migrations and the scope of the
  harness (`CLAUDE.md` §14). The quarantine comment discourages anyone from
  looking at the harness as the cause.
- Confidence: confirmed, except the CLI seed role (likely; not re-read from the CLI source)
- Suggested fix: date or remove the counts; correct the three comments.
- Live step implied: none

### F-SQH-01-008 One concurrency suite ignores the conninfo `run.sh` provides, so the harness comment about second sessions undercounts and its CI behaviour is unknown

- Severity: info
- Aspect: tests, harness contract
- Where: `.github/sql-ci/run.sh:152-166`; `supabase/tests/server_input_bounds_test.sql:780`
- Effective: yes
- What is wrong: `run.sh:152-163` hands every suite `test.dblink_conninfo` "so
  the five suites that need a genuine second session actually run". Five suites
  do read that GUC. A sixth, `server_input_bounds_test.sql`, builds its own
  `format('dbname=%s user=%s', current_database(), current_user)` with no host.
  It is designed to fail rather than skip (its line 25). In this sandbox it
  fails on peer authentication while the five that use the harness conninfo
  pass. In CI it relies on the service container's local-socket authentication,
  which source cannot show.
- Evidence: `results/dynamic/sql-ci-run.log`: `FAIL server_input_bounds_test.sql`
  with `Peer authentication failed for user "postgres"` at
  `SELECT dblink_connect('bounds_a', v_conn)`. The other five passed in the same
  run, and passed here again with a working conninfo.
- How to reproduce or confirm: run the suite on a clone from a session whose OS user differs from the target role.
- Impact: harness-contract drift only. The suite cannot silently pass.
- Confidence: confirmed locally; CI unknown (no CI log read)
- Suggested fix: read `test.dblink_conninfo` like the other five.
- Live step implied: none

## What could not be verified

- Supabase's actual grants on `net`, `vault`, `storage` and `auth` objects in
  Production, the server version and the `verify_jwt` flags of deployed
  functions. Each needs a live read, which this package does not do.
- Whether the five dblink suites connect in GitHub Actions. They need
  `localhost` trust inside the service container; no CI log was read.
- The upstream pg_cron and Vault error behaviours in F-SQH-01-005, which come
  from upstream source as known and were not re-fetched.
- A full suite-to-migration map and the list of functions no suite exercises
  (§5.3). That spans every `DBT-*` package and has no note topic in this
  package; it is left to the DBT packages and X-audits.

## Reconciliation

Reconciled by a third reader who opened the code and re-ran the executable
claims in fresh clones of `sma_chain_template` (`audit_sqh_01_r1` to `_r4`,
dropped afterwards). The package files are byte-identical between the pinned
tree and the tip at `50a2241` except `run.sh`; the two quarantined suites,
`server_input_bounds_test.sql` and `staff_mfa_aal2_test.sql` are also identical
there, so everything below that is "still present" is read against the same
bytes.

Executed here, not taken from either reader:

- `pg_get_viewdef('vault.decrypted_secrets')` returns `secret AS decrypted_secret`;
  all six columns report `is_updatable = YES`; an `UPDATE` of `decrypted_secret`
  in a rolled-back transaction returns `UPDATE 0` (no error). The suite then
  stops at `lazywait_sync_scheduler_test.sql:280: READONLY FAILED`. With guard
  lines 113-117 deleted in a scratch copy it stops at `CASE 6 FAILED: secret altered -> [<NULL>]`.
  A four-argument `net.http_post` next to bootstrap's five-argument one makes the
  named-argument call `Could not choose a best candidate function`. With the guard
  removed and bootstrap's overload dropped, the suite completes with no error.
- `lazywait_mapping_test.sql` on the template: `count(*) from products` is 4, and
  the suite stops at `STATUS products.total`. After deleting the product rows in a
  clone it prints `ALL MAPPING RPC CASES PASSED`. The token-leak assertion sits at
  `lazywait_mapping_test.sql:106-110`, after the failing line 100.
- `lazywait_presend_concurrency_test.sql` without `test.dblink_conninfo`: exit 0,
  stderr `NOTICE: SKIP presend concurrency: set test.dblink_conninfo ...`.
- `revoke maintain on table public.orders from anon` on PG 16: `unrecognized privilege type "maintain"`;
  template `pg_default_acl` for tables is `arwdDxt`, not the `arwdDxtm` quoted at `bootstrap.sql:96`.
- Counts: 162 migration files, 99 suites, 55 suites naming a `test.*` impersonation GUC, 8 suites
  defining `public.jwt_has_aal2`, 73 client-callable `SECURITY DEFINER` functions whose body names
  `is_admin()` or `is_staff()`, 299 `revoke all on function` statements of which 296 name `anon`
  (comments stripped).

| id                           | made by     | outcome                                            | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------- | ----------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-SQH-01-001 / F-SQH-01-S001 | both        | confirmed (medium, both agree)                     | View is `secret AS decrypted_secret`, updatable, suite fails at its first guard; second cause (`net.http_post` overload ambiguity) reproduced; both fixed in scratch gives a pass. Present at tip (`bootstrap.sql:478-486`, `known-failing.txt:65-69` unchanged).                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| F-SQH-01-002 / F-SQH-01-S002 | both        | confirmed (medium, both agree)                     | `products` holds 4 seed rows, suite expects 1; empty catalog passes. Present at tip (`known-failing.txt:63`, `seed.sql`, suite unchanged).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| F-SQH-01-003 / F-SQH-01-S010 | both        | confirmed; severity low vs info, kept at low       | Replay ran `psql_on "$TEMPLATE_DB" -f "$f"` at `run.sh:95` with no transaction; `whatsapp_otp` migration `:75-77` drops then re-adds the constraint. Both measured no catalog difference. Fixed at tip: `run.sh:85-97` replays on a clone `sma_chain_replay`; its comment records that the in-place replay broke unrelated suites on a later chain.                                                                                                                                                                                                                                                                                                                                                                                      |
| F-SQH-01-004 / F-SQH-01-S004 | both        | confirmed (low, both agree)                        | `config.toml:5` 15, `sql-suites.yml:126` `16-3.4`, `BACKUP_RECOVERY.md:31` 17.6. S004's addition holds: `revoke maintain` is unparseable on PG 16 and the harness default ACL lacks `m`. Whether Production still grants `m` to the client roles on the 11 hardened tables is unknown without a live read. Present at tip.                                                                                                                                                                                                                                                                                                                                                                                                               |
| F-SQH-01-005 / F-SQH-01-S005 | both        | confirmed (low, both agree); the two lists combine | First-only sub-claims verified: `cron.unschedule` returns false on a missing job, `cron.schedule` stores any string, no `net._http_response` in bootstrap, all call sites guarded (`activate_operations_alerts_digest_cron` migration `:175-180`). Second-only sub-claims verified: `bootstrap.sql:397` gives `anon` nothing on `storage.objects` while `server_input_bounds_test.sql:307-310` says Production does; `vault.update_secret` takes 4 arguments while the repository's own comment at the `admin_push_closure_notifications` migration `:742` records 5 live; `auth.role()`, `auth.email()` and `storage.allow_only_operation` have no caller outside bootstrap (search found 190 `auth.uid()` hits first). Present at tip. |
| F-SQH-01-006 / F-SQH-01-S007 | both        | upgraded info to low                               | Effect agrees: `harness.sql:61-67` is `select true`, 8 suites paste the real body. S007's extra point holds: `staff_mfa_aal2_test.sql:37-42` tests wiring with `position('jwt_has_aal2' in pg_get_functiondef(...))`, which a comment inside the function text satisfies, and nothing enumerates the 73 staff-gated functions. Low, because a check that a comment can pass guards an access path. S007's policy count of 73 is not reproduced by my text match (66 policies); the function count of 73 is.                                                                                                                                                                                                                              |
| F-SQH-01-007 / F-SQH-01-S009 | both        | confirmed (low, both agree)                        | `supabase/README.md:3,135-140` 79 files / 85 rows dated 2026-08-12 against 162 files; "26 suites" against 99; "ten suites" against 55; `seed.sql:4` "service role". S009 adds, verified: `bootstrap.sql:101-103` "85 of the 89" against 296 of 299, and `known-failing.txt:9-12` counts. Present at tip.                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| F-SQH-01-008 / F-SQH-01-S008 | both        | upgraded info to low                               | Both found `server_input_bounds_test.sql` ignores the shared conninfo (5 suites read it, 6 call `dblink_connect`). S008's addition reproduced: a dblink suite run without the setting exits 0 and `run.sh:164-171` reports `ok`, so the failure mode `run.sh:152-158` describes can recur silently. Low, since no current CI run is shown to skip.                                                                                                                                                                                                                                                                                                                                                                                       |
| F-SQH-01-S003                | second only | confirmed; downgraded medium to low                | `run.sh:216-221` and `existing-data.sh:343-345` ("information, not an assertion") confirm the report-only stage and the unasserted digest; `:89` selects added files only and `:93-96` falls back to the newest file. The invariants at `:250-287` assert no order or item value. Downgraded because both limits are stated in the script header (`existing-data.sh:44-46`) and `run.sh:200-203`; it is a smoke by design, not a control weaker than documented. I did not re-run the mutant. Present at tip (`existing-data.sh` identical, no `EXISTING_DATA` in the tip's workflows).                                                                                                                                                  |
| F-SQH-01-S006                | second only | confirmed (low); one citation corrected            | `harness.sql` has no `schema_migrations` or database-name guard and replaces `jwt_has_aal2` with `select true`; `run.sh:57-58` does `dropdb`/`createdb` on whatever `PGHOST` names. The phrase "must never point at Production" is at `existing-data.sh:48`, not in the `run.sh` header the finding cites. Latent hazard, not reproduced against any shared system. Present at tip.                                                                                                                                                                                                                                                                                                                                                      |

Refuted: none. First only: none (every first-read finding has a second-read
counterpart). Second only: S003 and S006, both standing under their
`F-SQH-01-S` ids; the sub-claims listed in the F-SQH-01-005, 004, 006 and 007
rows that only one reader made also stand.

What the disagreements say. The two readers agree on the substance of every
finding: the same two quarantined suites with wrong recorded causes, the same
version split, the same stale counts. They differ in scope and in severity of
the soft items, not in fact, and no claim was wrong when re-run. The second read
found two things the first did not (a report-only data stage whose invariants
cannot see corrupted values, and no guard against pointing the harness at a real
project) and a few extra stub divergences; the first found the stub leniencies
the second skipped. The package is a test harness, so its real weight is in
what it hides: three suites (`lazywait_sync_scheduler`, `lazywait_mapping`, and
the unprotected dblink skip path) can fail or skip without turning CI red, and
both quarantine reasons in `known-failing.txt` are wrong. Not verified: the
Production ACL for `MAINTAIN`, whether the dblink suites connect in GitHub
Actions, and upstream pg_cron and Vault error behaviour.
