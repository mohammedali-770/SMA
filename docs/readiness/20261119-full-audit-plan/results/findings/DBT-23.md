# DBT-23 findings: SQL test suites (server input bounds, staff access, staff deletion, staff MFA, staff roles)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `server_input_bounds_test.sql` (1-300, 301-600, 601-830),
`staff_access_directory_test.sql` (1-110), `staff_account_deletion_test.sql`
(1-159), `staff_mfa_aal2_test.sql` (1-57), `staff_role_administration_test.sql`
(1-136). For context, not as part of this package: `.github/sql-ci/harness.sql`
(1-77), `.github/sql-ci/bootstrap.sql` (140-235, 395-470),
`.github/sql-ci/run.sh` (100-200), `.github/sql-ci/known-failing.txt`,
`.github/workflows/sql-suites.yml` (115-150),
`supabase/migrations/20261005120000_server_input_bounds.sql` (80-105, 355-388
and a grep outline), `supabase/migrations/20260810142000_staff_mfa_aal2.sql`
(grep), `src/lib/staffAccessApi.ts` (1-62), and the template definitions of every
function the suites call.

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_23_*`, all dropped afterwards. The
template was not modified. Nothing live was read or written.

- All five suites were run as `run.sh` runs them (`psql -X -q -v ON_ERROR_STOP=1 -f`).
  The four staff suites exit 0. `server_input_bounds_test.sql` passes cases
  1-10 and 12 and then fails case 11 when run as OS user `root` (`FATAL: Peer
authentication failed for user "root"`, line 827); run as OS user `postgres`
  it exits 0 with `CASE 11: ... B waited on [advisory] | B=P0001 You already
have 5 orders in progress. ... | orders=5`. See F-DBT-23-005. None of the five
  is in `known-failing.txt`.
- Eleven one-change mutants of the objects under test were applied to a fresh
  clone each and the target suite run (as OS user `postgres`, suite piped on
  stdin):

| Mutant | Object changed                                                                    | Suite                            | Result                                       |
| ------ | --------------------------------------------------------------------------------- | -------------------------------- | -------------------------------------------- |
| B1     | `place_customer_order`: `v_hour_limit := 10;` (ignores `app_settings`)            | `server_input_bounds_test`       | survives (exit 0)                            |
| B2     | `place_customer_order`: advisory lock removed                                     | `server_input_bounds_test`       | killed, `CASE 11 FAILED: session B gave "OK` |
| B3     | `place_customer_order`: open statuses reduced to `('received')`                   | `server_input_bounds_test`       | survives (exit 0)                            |
| B4     | `place_customer_order`: phone-verified check disabled                             | `server_input_bounds_test`       | killed, `CASE 6 FAILED`                      |
| B5     | `place_customer_order`: open limit hard-coded to 5                                | `server_input_bounds_test`       | killed, `CASE 9 FAILED`                      |
| S1     | `is_admin()`: `and public.jwt_has_aal2()` removed, name left in a comment         | `staff_mfa_aal2_test`            | survives (exit 0)                            |
| S2     | `admin_search_role_candidates`: minimum length 1                                  | `staff_access_directory_test`    | killed, `SEARCH FAILED`                      |
| S3     | `admin_set_user_role`: last-admin guard `< 1`                                     | `staff_role_administration_test` | killed, `LAST ADMIN FAILED`                  |
| S4     | `admin_list_role_change_audit`: target joined on `changed_by`                     | `staff_access_directory_test`    | killed, `AUDIT READ FAILED`                  |
| S5     | `role_change_audit_admin_read` policy using `is_staff()`                          | `staff_role_administration_test` | killed, `RLS FAILED`                         |
| S6     | `branch_reference_reveals.revealed_by` FK re-added without `ON DELETE SET NULL`   | `staff_account_deletion_test`    | killed, `CASE 1: deleting the operator ...`  |

(A first S5 variant that called `current_app_role()` in the policy was killed
for the wrong reason, `permission denied for function current_app_role`, and is
not counted.)

- Every negative search relied on was first checked on a known positive:
  `functiondef('public.is_admin` matches `ops_roles_test.sql` and
  `staff_mfa_aal2_test.sql`; the phrase `revoked before this change` matches
  `20260810140000_staff_role_administration.sql`; `admin_search_role_candidates(`
  matches 12 lines in `supabase/tests`.

No critical or high findings.

### F-DBT-23-001 No suite examines the production `jwt_has_aal2()` body: the harness replaces it before any suite runs, so the staff MFA suite passes on a database where it returns true for everyone

- Severity: medium
- Aspect: tests, authorization
- Where: `supabase/tests/staff_mfa_aal2_test.sql:1-6,27-42`; `.github/sql-ci/harness.sql:61-67`; `.github/sql-ci/run.sh:108-111`; function `public.jwt_has_aal2()` (defined only in `supabase/migrations/20260810142000_staff_mfa_aal2.sql:23-29`)
- Effective: yes
- What is wrong: the suite's header says it "proves the production role
  predicates are wired to the MFA helper". It checks two links of the chain
  `is_admin() -> jwt_has_aal2() -> aal_claim_satisfies_staff_mfa(auth.jwt() ->> 'aal')`:
  the parser on literal inputs (lines 9-25) and that `is_admin`/`is_staff`
  mention `jwt_has_aal2` (lines 31-42). The middle link, the production body
  of `jwt_has_aal2()`, is never examined, because `run.sh:111` loads
  `harness.sql` into the template before the suites and `harness.sql:61-67`
  replaces that body with `select true;`. Eight other suites
  (`server_input_bounds_test.sql:311-314` among them) restore a body of their
  own for their transaction; none reads the migration's body. A migration that
  redefined `jwt_has_aal2()` as `select true`, or as accepting `aal1`, would
  therefore pass every suite while removing the staff MFA requirement from
  `is_admin()`, `is_staff()` and every RLS policy and RPC that uses them.
- Evidence: `pg_get_functiondef('public.jwt_has_aal2()'::regprocedure)` on
  `sma_chain_template` returns `select true;`, and `staff_mfa_aal2_test.sql`
  exits 0 against it. `grep -rn "functiondef('public.jwt_has_aal2" supabase/tests .github/sql-ci`
  returns nothing, while the same shape for `is_admin` matches two suites.
  `git grep -n jwt_has_aal2` outside `supabase/tests`, `docs` and
  `supabase/migrations` finds only `harness.sql` and comments in
  `src/lib/operationsAlertsApi.ts`, `supabase/functions/_shared/adminAuth.ts`
  and `supabase/functions/push-dispatch/index.ts`. The same harness file also
  replaces `auth.uid()` (lines 14-26) and `public.current_app_role()` (lines
  31-49), so their chain bodies are equally unexamined.
- How to reproduce or confirm: clone the template, run
  `select pg_get_functiondef('public.jwt_has_aal2()'::regprocedure)`, then run
  the suite; or edit `20260810142000_staff_mfa_aal2.sql:29` to `select true;`,
  rebuild the chain, and observe that the whole suite set still passes.
- Impact: a regression that drops staff MFA (an AAL1 administrator able to send
  unrecallable broadcasts, read PII through admin RPCs, change roles) would be
  green in CI. Nothing is weakened today; the gap is in detection.
- Confidence: confirmed for the template state and for the absence of any
  check; the full-chain rebuild with a mutated migration was not run.
- Suggested fix: in `run.sh`, before `harness.sql` is loaded, record
  `md5(prosrc)` of `jwt_has_aal2`, `current_app_role` and `auth.uid` (or assert
  their bodies' shape), and have a suite compare against that record; or let the
  MFA suite create a fresh function from the migration's text.
- Live step implied: none.

### F-DBT-23-002 The MFA wiring check is a `position()` test that a comment satisfies

- Severity: low
- Aspect: tests
- Where: `supabase/tests/staff_mfa_aal2_test.sql:31-42`
- Effective: yes
- What is wrong: lines 36 and 39 assert
  `position('jwt_has_aal2' in v_admin) = 0` on the full `pg_get_functiondef`
  text, which keeps SQL comments. A body that no longer calls the helper but
  mentions it in a comment passes (PLAN.md §3.2: "a `position()` check a comment
  can satisfy").
- Evidence: mutant S1 replaced `and public.jwt_has_aal2(),` in `is_admin()`
  with `-- and public.jwt_has_aal2() removed` followed by `,`; the suite exits 0.
  The same pattern is used by `supabase/tests/ops_roles_test.sql:57-67` (another
  package).
- How to reproduce or confirm: apply S1 to a clone (`create or replace` of
  `is_admin()` with the call commented out) and run the suite.
- Impact: a regression that drops the AAL2 conjunct from `is_admin()` or
  `is_staff()` would pass this suite; combined with F-DBT-23-001 the harness
  would hide it everywhere.
- Confidence: confirmed by mutant.
- Suggested fix: strip comments before matching, or match the expression
  (`and public.jwt_has_aal2()`), or call the predicate with the real helper
  restored and an `aal1` claim and assert false.
- Live step implied: none.

### F-DBT-23-003 Case 9 says both thresholds are read from `app_settings`, but only `order_limit_open` is exercised; a hard-coded hourly limit passes

- Severity: low
- Aspect: tests, correctness
- Where: `supabase/tests/server_input_bounds_test.sql:18,580-605`; function `public.place_customer_order` (`v_hour_limit := coalesce(v_hour_limit, 10);`)
- Effective: yes
- What is wrong: the header line 18 reads "CASE 9 S07#1 the thresholds are read
  from app_settings". Case 9 changes `order_limit_open` to 2 and asserts the
  refusal (lines 589-595); for `order_limit_per_hour` it only proves the CHECK
  constraint refuses 0 (lines 598-602). Case 8 uses the default 10, so a body
  that ignores the column passes.
- Evidence: mutant B1 (`v_hour_limit := 10;`) exits 0. Also, the two orders at
  lines 590-591 are placed with `perform` and their outcomes are not checked;
  the third order's refusal still proves they landed.
- How to reproduce or confirm: apply B1 to a clone and run the suite as a
  superuser OS account (see F-DBT-23-005).
- Impact: the owner's documented ability to tune the hourly limit without a
  migration could regress unnoticed.
- Confidence: confirmed by mutant.
- Suggested fix: set `order_limit_per_hour = 2` in case 9 and assert the third
  order in the hour is refused with "You have placed 2 orders".
- Live step implied: none.

### F-DBT-23-004 The open-order limit is only exercised with `received` orders; dropping `preparing`, `ready` and `out_for_delivery` from the count passes

- Severity: low
- Aspect: tests, correctness
- Where: `supabase/tests/server_input_bounds_test.sql:467-530`; function `public.place_customer_order` (`o.status in ('received', 'preparing', 'ready', 'out_for_delivery')`)
- Effective: yes
- What is wrong: case 7 places orders that stay `received` and moves one to
  `delivered`; lines 513-514 and 523-524 update only `status = 'received'`. No
  order in the suite is ever `preparing`, `ready` or `out_for_delivery`, so the
  three other statuses the limit is meant to count are untested.
- Evidence: mutant B3 (status list reduced to `('received')`) exits 0. The
  enum on the template is
  `{received,preparing,ready,out_for_delivery,delivered,cancelled}`.
- How to reproduce or confirm: apply B3 to a clone and run the suite.
- Impact: a regression would let a customer whose orders the kitchen has
  started exceed the open limit, which is the abuse case S07#1 exists for.
- Confidence: confirmed by mutant.
- Suggested fix: move the five open orders through `preparing`, `ready` and
  `out_for_delivery` before asserting the sixth is refused.
- Live step implied: none.

### F-DBT-23-005 Case 11 ignores the `test.dblink_conninfo` that `run.sh` supplies and connects with a host-less conninfo, so it fails wherever the server's local socket does not trust `current_user`

- Severity: low
- Aspect: tests, failure
- Where: `supabase/tests/server_input_bounds_test.sql:770,782-783`; `.github/sql-ci/run.sh:153-166`
- Effective: yes
- What is wrong: line 770 builds
  `format('dbname=%s user=%s', current_database(), current_user)`. `run.sh`
  sets `test.dblink_conninfo` with host, port and user for exactly this purpose
  (lines 153-166), and the other concurrency suites read it
  (`lazywait_presend_concurrency_test.sql:50`, `order_refund_claim_liveness_test.sql:29`,
  `otp_login_rate_limit_test.sql:202`). With no host, libpq inside the server
  uses its default socket and that socket's `pg_hba` rule. It passes in CI only
  because the `postgis/postgis:16-3.4` service container trusts local
  connections (`sql-suites.yml:126`); in this environment it fails as OS user
  `root` with `Peer authentication failed for user "root"` at line 827. The
  case also commits its fixtures (branch, product, customer, four orders,
  `public.zz_bounds_fx`) and drops only the function and table on success
  (lines 829-830); on failure everything stays, which is harmless only because
  each suite gets its own clone (`run.sh:149-150`).
- Evidence: the two runs recorded in the method section.
- How to reproduce or confirm: run the suite with `psql -h /var/run/postgresql`
  as a non-`postgres` OS user against a peer-authenticated server.
- Impact: a developer running the suite locally sees a failure unrelated to the
  migration, which invites quarantining the one test that proves the race is
  closed.
- Confidence: confirmed.
- Suggested fix: use `coalesce(nullif(current_setting('test.dblink_conninfo', true), ''), <current form>)`.
- Live step implied: none.

### F-DBT-23-006 `admin_search_role_candidates` passes `%` and `_` through to `ilike`; a two-character `%%` returns every profile, and the suite that calls it "bounded and targeted" does not test it

- Severity: low
- Aspect: inputs, tests, data
- Where: `supabase/tests/staff_access_directory_test.sql:43-64`; function `public.admin_search_role_candidates(text,integer)` (`coalesce(p.full_name, '') ilike '%' || v_query || '%'`)
- Effective: yes
- What is wrong: the length check `length(v_query) < 2` counts wildcard
  characters, and the query is not escaped, so `%%` (or `__`) matches every
  profile, customer or not, with `email` and `phone_number`, up to the limit of
  50. The suite asserts only that `'Fat'` returns one row and `'F'` is refused.
- Evidence: on a clone with 30 auth users, as `authenticated` with
  `test.is_admin = true`: `jsonb_array_length(admin_search_role_candidates('%%',50))`
  returned 30; `'Fat'` returned 0. No suite calls the function with `%` or `_`
  (`grep "admin_search_role_candidates('%"` and `('_` return nothing).
- How to reproduce or confirm: the probe above on a template clone.
- Impact: an AAL2 administrator can page through the customer base 50 at a
  time with contact details, which the two-character minimum suggests is not
  intended. The caller is already an AAL2 admin, so this is not an escalation.
- Confidence: confirmed.
- Suggested fix: escape `\`, `%` and `_` in `v_query` (`ilike ... escape '\'`)
  and add a case asserting `%%` returns only literal matches.
- Live step implied: a migration apply, owner-approved.

### F-DBT-23-007 The "once not-admin" check is driven by the test GUC, not by the demotion, so "a demoted admin loses access" and the post-lock re-check are untested

- Severity: low
- Aspect: tests, authorization
- Where: `supabase/tests/staff_role_administration_test.sql:122-136` (file lines; the RLS block at 128); `.github/sql-ci/harness.sql:31-49`; function `public.admin_set_user_role` (`Administrator access was revoked before this change executed`)
- Effective: yes
- What is wrong: the harness's `current_app_role()` returns `admin`,
  `accountant` or `customer` from the `test.*` GUCs whenever any of them is set
  and reads `profiles.role` only when none is. The suite demotes admin 2 at
  line 77 and then, before the RLS check, sets `test.is_admin` to `false` by
  hand (line 125). The block would pass even if the demotion had not changed
  the role. The second `is_admin()` read inside `admin_set_user_role`, after
  the advisory lock, guards a demoted admin queued behind the lock; no suite
  exercises it.
- Evidence: `grep -rn "revoked before\|Administrator access was revoked" supabase/tests`
  returns nothing; the phrase matches
  `20260810140000_staff_role_administration.sql`. Harness lines 36-45 quoted
  above.
- How to reproduce or confirm: set `test.is_admin` to `true` instead of
  `false` at line 125 with admin 2 demoted: the block then sees the audit rows,
  showing the profile role is not consulted.
- Impact: a regression in how a demoted administrator loses access would not be
  caught by this package.
- Confidence: confirmed for this package; other suites were not searched for
  an equivalent end-to-end check beyond the grep above.
- Suggested fix: impersonate through `request.jwt.claims` with no `test.*`
  GUCs (as `server_input_bounds_test.sql` case 5 does) so `profiles.role`
  decides, and add a two-session case for the post-lock re-check.
- Live step implied: none.

### F-DBT-23-008 Two suites delete from `auth.users` as `authenticated`, which works only because the bootstrap grants that role DML on `auth.users`

- Severity: info
- Aspect: tests
- Where: `supabase/tests/staff_access_directory_test.sql:94`; `supabase/tests/staff_role_administration_test.sql:106`; `.github/sql-ci/bootstrap.sql:227-229`
- Effective: yes
- What is wrong: both deletes run while `set local role authenticated` is in
  force (`staff_access_directory_test.sql:47` to `:108`,
  `staff_role_administration_test.sql:43` to `:121`). `bootstrap.sql:229`
  grants `select, insert, update, delete on auth.users to authenticated`.
  Supabase is not believed to grant `authenticated` any privilege on
  `auth.users`; the console deletes through the service-role Admin API. The
  ON DELETE SET NULL behaviour the cases assert is unaffected, but the harness
  cannot detect anything that depends on `authenticated` being unable to touch
  `auth.users`.
- Evidence: lines quoted; both suites exit 0 on a clone.
- How to reproduce or confirm: revoke the grant on a clone and rerun: the two
  deletes fail with 42501.
- Impact: none today; a divergence between harness and Production worth
  recording under PLAN.md §5.3.
- Confidence: likely; the Supabase grant was not read live (read-only catalog
  check of `auth.users` privileges would settle it).
- Suggested fix: `reset role` before the deletes.
- Live step implied: none.

### F-DBT-23-009 CASE 2's "nothing in public may block deleting a profile" checks direct keys only

- Severity: info
- Aspect: tests
- Where: `supabase/tests/staff_account_deletion_test.sql:143-157` (file lines)
- Effective: yes
- What is wrong: the scan selects foreign keys whose `confrelid` is
  `public.profiles` or `auth.users` with `confdeltype in ('a','r')`. A NO
  ACTION key on a table that is itself cascade-deleted from `profiles` (for
  example a key into `addresses`) would also block deletion and would not be
  listed.
- Evidence: a recursive catalog query on the template over cascade chains up to
  depth 5 found no such key today (empty result), so the gap is latent.
- How to reproduce or confirm: the recursive query recorded in this audit's
  method (cascade FKs from `profiles`/`auth.users`, then NO ACTION/RESTRICT FKs
  into those tables).
- Impact: a future table could reintroduce an undeletable account through a
  transitive key while this guard stays green.
- Confidence: confirmed that the scan is direct-only; no current defect.
- Suggested fix: extend the scan recursively over `confdeltype = 'c'` keys.
- Live step implied: none.

## What could not be verified

- The header claim of `server_input_bounds_test.sql:5-6` that every case fails
  on the chain before `20261005120000`: not run, because it needs a second chain
  build stopped before that file.
- Whether Production grants `authenticated` anything on `auth.users`
  (F-DBT-23-008): not read; nothing live was touched.
- Whether the upstream Storage body of `storage.allow_any_operation` still
  matches `bootstrap.sql:441-464`: the bootstrap comment says it was compared
  on 2026-11-12; not re-checked.
