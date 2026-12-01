# DBT-07 findings: SQL test suites (advisor hardening, campaigns, push-device policy drop, Tap RPC drop, erasure phone normalization)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `supabase/tests/db_advisor_hardening_test.sql` (1-300),
`supabase/tests/discounts_campaigns_test.sql` (1-345),
`supabase/tests/drop_push_devices_admin_select_test.sql` (1-152),
`supabase/tests/drop_tap_payment_rpcs_test.sql` (1-78),
`supabase/tests/erasure_phone_normalization_test.sql` (1-148).

For context, not as part of this package: `supabase/migrations/20260929…_db_advisor_hardening.sql`
(1-232), `supabase/migrations/20261011…_drop_push_devices_admin_select.sql`
(1-121), `supabase/migrations/20260810…_staff_mfa_aal2.sql` (20-40),
`.github/sql-ci/harness.sql` (1-70), `.github/sql-ci/bootstrap.sql` (160-230),
`.github/sql-ci/run.sh` (120-160), `.github/sql-ci/known-failing.txt`, and the
template definitions of `compute_campaign_discount`, `begin_session_attempt`,
`normalize_ksa_e164` and `anonymize_account_data`.

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_07_<n>`, all dropped afterwards. The
template was not modified. Nothing live was read or written.

- All five suites were run as `run.sh` runs them (`psql -X -q -v ON_ERROR_STOP=1 -f`):
  all five exit 0. None is listed in `known-failing.txt` (which names only
  `lazywait_mapping_test.sql` and `lazywait_sync_scheduler_test.sql`).
- Mutants, each applied to a fresh clone and the suite run:

| Mutant | Change                                                                                                           | Suite                                 | Result                       |
| ------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ---------------------------- |
| M1     | `grant truncate on public.products to public` (anon then holds TRUNCATE: `has_table_privilege` = t)              | `db_advisor_hardening_test`           | survives (exit 0)            |
| M2     | `compute_campaign_discount` body replaced by `begin return; end` (zero rows)                                     | `discounts_campaigns_test`            | survives, "ALL CASES PASSED" |
| M3     | `alter function compute_campaign_discount(...) security invoker`                                                 | `discounts_campaigns_test`            | survives                     |
| M4     | recreate `push_devices_admin_select` (`using (public.is_admin())`)                                               | `drop_push_devices_admin_select_test` | killed, CASE 1 (control)     |
| M5     | add SELECT policy `using (exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'call_center'))` | `drop_push_devices_admin_select_test` | survives                     |
| M6     | function `zz_probe` whose body names `tap_begin_payment_attempt` (known positive)                                | `drop_tap_payment_rpcs_test`          | killed, CASE 1 (control)     |
| M7     | `begin_session_attempt`: loyalty-guard `raise` replaced by `null;`, `if` line kept                               | `drop_tap_payment_rpcs_test`          | survives                     |
| M7     | same                                                                                                             | `moyasar_begin_attempt_test`          | killed, CASE 11              |
| M9     | `revoke insert, update, delete on public.push_devices from authenticated` (a tightening)                         | `db_advisor_hardening_test`           | fails, CASE 7                |
| M8     | `anonymize_account_data`: summary keys renamed `otp_purged` / `wa_purged`                                        | `erasure_phone_normalization_test`    | survives, "ALL CASES PASSED" |

### F-DBT-07-001 `discounts_campaigns_test` cannot fail if `compute_campaign_discount` returns no row: every result check is NULL-tolerant

- Severity: low
- Aspect: tests, money
- Where: `supabase/tests/discounts_campaigns_test.sql:223-275` (Phase 3), `:280-329` (Phase 4), `:333-341` (auth gate); function `public.compute_campaign_discount`
- Effective: yes
- What is wrong: the RPC is set-returning (`proretset = t`, result
  `TABLE(valid boolean, ..., discount_amount numeric, ..., message text)`), and
  each case reads it with `select * into r from ...` and then tests
  conditions that are NULL when no row came back. Phase 3 uses
  `if not r.valid or r.discount_amount <> 10 then raise` (line 229): with `r`
  all NULL the condition is NULL and nothing is raised. Phase 4 uses
  `if r.valid then raise` (lines 291, 296, 301, 307, 314, 322, 326), which
  passes on NULL. The auth gate uses
  `if r.valid or r.message <> 'Authentication is required'` (line 338), also
  NULL. So a function that silently returns nothing passes all three phases.
- Evidence: mutant M2 (body `begin return; end`, same signature, still
  `security definer`) prints `NOTICE: PHASE 3 discount math OK`,
  `PHASE 4 rejections OK`, `PHASE 4 auth-gate OK`,
  `discounts_campaigns_test: ALL CASES PASSED`, exit 0.
- How to reproduce or confirm: clone the template; `create or replace function public.compute_campaign_discount(p_code text default null, p_campaign_id uuid default null, p_subtotal numeric default 0, p_delivery_fee numeric default 0, p_branch_id uuid default null) returns table(valid boolean, campaign_id uuid, code text, type text, name_en text, name_ar text, discount_amount numeric, free_delivery boolean, message text) language plpgsql security definer set search_path = public as $f$ begin return; end $f$;`
  then run the suite with `psql -v ON_ERROR_STOP=1 -f`.
- Impact: no live impact today. On the template no other function body
  references `compute_campaign_discount` (`select proname from pg_proc where prosrc like '%compute_campaign_discount%'`
  returns no other function), and `git grep` finds it outside migrations and
  tests only in a comment at `apps/mobile/src/services/rpcContractParity.test.ts:19`.
  If campaigns are ever wired into checkout, the discount math would have a
  suite that cannot detect a missing result.
- Confidence: confirmed (mutant run).
- Suggested fix: assert `found` (or `r.valid is not distinct from true/false`)
  and use `is distinct from` for amounts and messages.
- Live step implied: none.

### F-DBT-07-002 Phase 3 claims to prove a client can resolve a secret coded campaign, but runs as the owner, so the definer property is not tested

- Severity: low
- Aspect: tests, authorization
- Where: `supabase/tests/discounts_campaigns_test.sql:22-23`, `:219-235`; function `public.compute_campaign_discount`
- Effective: yes
- What is wrong: the header says Phase 3 covers "resolving a SECRET coded
  campaign the client could not SELECT" and line 232 repeats "(client cannot
  SELECT it)". Phase 3 is headed "as owner; auth.uid = customer" (line 220):
  it only sets `request.jwt.claim.sub` (line 222) and never `set local role authenticated`.
  The owner bypasses RLS, so the resolution would succeed whether or not the
  function is `SECURITY DEFINER`.
- Evidence: mutant M3 (`alter function public.compute_campaign_discount(text,uuid,numeric,numeric,uuid) security invoker`)
  passes the suite, exit 0. Phase 1 (lines 112-117) checks only the EXECUTE
  grant, a predicate, not the outcome.
- How to reproduce or confirm: apply M3 to a clone and run the suite.
- Impact: none today (no caller, see F-DBT-07-001). The test overstates what it
  proves about the client path.
- Confidence: confirmed.
- Suggested fix: call the coded-campaign case under `set local role authenticated`.
- Live step implied: none.

### F-DBT-07-003 `discounts_campaigns_test` header says the file is not run in CI and was never executed; both are stale

- Severity: low
- Aspect: documentation, tests
- Where: `supabase/tests/discounts_campaigns_test.sql:9-12`
- Effective: yes
- What is wrong: lines 9-12 read "this file requires a live Postgres and is
  NOT part of the Vitest/CI suite (which has no database). It was authored but
  NOT executed in the implementation environment". `.github/sql-ci/run.sh`
  (invoked by `.github/workflows/sql-suites.yml:223`) clones the template and
  runs every suite in a loop (`run.sh:141` `while IFS= read -r f; do`), and
  `known-failing.txt` records that "discounts_campaigns ... now PASS".
- Evidence: the lines quoted; the suite passed on a template clone in this
  audit.
- How to reproduce or confirm: read the three files named.
- Impact: a reader may think the campaign rules are unguarded by CI, or treat
  a CI failure here as unexpected.
- Confidence: confirmed.
- Suggested fix: replace the note with the harness that runs it.
- Live step implied: none.

### F-DBT-07-004 CASE 6 "no client role holds TRUNCATE, TRIGGER or REFERENCES" ignores grants to PUBLIC

- Severity: low
- Aspect: tests, authorization
- Where: `supabase/tests/db_advisor_hardening_test.sql:218-234`; the same predicate in `supabase/migrations/20260929…_db_advisor_hardening.sql:176-186`
- Effective: yes
- What is wrong: the scan filters `grantee in ('anon', 'authenticated')`
  (line 229). A grant to PUBLIC appears in `information_schema.role_table_grants`
  with grantee `PUBLIC` and is not counted, yet it gives both client roles the
  privilege. The header (lines 14-18) says a future table "created without an
  explicit revoke fails here"; that holds only when the grant is made to the
  role directly (this project's default ACL does that, so the common case is
  covered).
- Evidence: mutant M1 `grant truncate on public.products to public`; on that
  clone `select has_table_privilege('anon','public.products','TRUNCATE')`
  returns `t`, and the suite exits 0.
- How to reproduce or confirm: apply M1 to a clone, run the suite.
- Impact: a regression that grants TRUNCATE (which RLS does not restrict) to
  PUBLIC would pass CI. No such grant exists at the pinned tree: an
  `aclexplode(relacl)` scan over `public` for grantee 0, anon or authenticated
  and those three privileges returned 0 rows.
- Confidence: confirmed.
- Suggested fix: include `PUBLIC` in the grantee list, or test
  `has_table_privilege('anon', ...)` per table.
- Live step implied: none.

### F-DBT-07-005 CASE 7 pins INSERT/UPDATE/DELETE for `authenticated` on `push_devices` and `notification_log`, calling all eleven tables "the console's menu editor"

- Severity: low
- Aspect: tests, authorization, documentation
- Where: `supabase/tests/db_advisor_hardening_test.sql:20-23`, `:236-258`; migration `20260929…_db_advisor_hardening.sql:45-49`, `:188-199`
- Effective: yes
- What is wrong: lines 20-21 say "authenticated keeps INSERT/UPDATE/DELETE on
  the eleven tables (the console's menu editor)". Two of the eleven,
  `notification_log` and `push_devices` (line 247), are not menu tables. On the
  template their only policies are `notification_log_admin_select` (SELECT,
  `is_admin()`) and `push_devices_select_own` (SELECT); neither table has a
  write policy, so the pinned write grants serve no client path. The case
  therefore fails a future change that revokes them, which would be a
  tightening.
- Evidence: `select policyname, roles, cmd from pg_policies where tablename in ('push_devices','notification_log')`
  on a clone: two rows, both `SELECT`.
- How to reproduce or confirm: the query above; then apply mutant M9 to a clone and run the suite.
- Impact: small. The test and its comment argue against removing unused write
  grants on a table that holds push tokens.
- Confidence: confirmed. Mutant M9 (`revoke insert, update, delete on public.push_devices from authenticated`)
  fails the suite with `CASE 7 FAILED: authenticated lost INSERT on public.push_devices`.
- Suggested fix: split the list: DML retained on the nine menu tables, SELECT
  only (or nothing) asserted for the other two.
- Live step implied: none.

### F-DBT-07-006 The negative control covers only the availability trigger; the delivery case has none

- Severity: info
- Aspect: tests
- Where: `supabase/tests/db_advisor_hardening_test.sql:156-216`
- Effective: yes
- What is wrong: CASE 5 disables `admin_push_enqueue_availability` and checks
  the probe finds nothing (lines 198-215). There is no matching control for
  `admin_push_enqueue_delivery` and CASE 4. The header (line 12) says CASE 5
  "proves the probe can tell fired from did not fire", which is shown for one
  of the two probes.
- Evidence: the lines quoted.
- How to reproduce or confirm: read CASE 4 and CASE 5.
- Impact: low; CASE 4's probe is structurally the same join.
- Confidence: confirmed.
- Suggested fix: add the same control for the delivery trigger.
- Live step implied: none.

### F-DBT-07-007 CASE 4 is narrower than the migration's own check and misses a staff policy that does not call one of four helper names

- Severity: low
- Aspect: tests, authorization, data
- Where: `supabase/tests/drop_push_devices_admin_select_test.sql:137-150`; compare `supabase/migrations/20261011…_drop_push_devices_admin_select.sql:62-67`
- Effective: yes
- What is wrong: CASE 4 counts SELECT/ALL policies whose `qual` matches
  `(is_admin|is_staff|is_call_center|is_branch_operator)`. The migration's
  verification also requires every SELECT policy to mention `customer_id`
  (`or coalesce(qual, '') !~ 'customer_id'`); the suite dropped that half.
  CASE 1 tests only an AAL2 administrator, so a later policy granting another
  staff role read access to push tokens through a direct `profiles.role` check
  passes both.
- Evidence: mutant M5 passes the suite (`CASE 4 ok`), exit 0. Mutant M4
  (restoring the dropped admin policy) is killed by CASE 1, so the suite does
  catch the regression it names.
- How to reproduce or confirm: apply M5 to a clone, run the suite.
- Impact: Expo tokens are bearer credentials (migration lines 5-8). A future
  policy of this shape would expose them to call-centre or branch staff with
  CI green. Nothing like it exists at the pinned tree.
- Confidence: confirmed.
- Suggested fix: carry the `customer_id` condition into CASE 4, or read as a
  call-centre and a branch-staff actor in CASE 1.
- Live step implied: none.

### F-DBT-07-008 CASE 2's loyalty-guard check matches only the `if` line, so removing the `raise` passes

- Severity: info
- Aspect: tests, money
- Where: `supabase/tests/drop_tap_payment_rpcs_test.sql:44-47`, `:67-73`; function `public.begin_session_attempt`
- Effective: yes
- What is wrong: the check is
  `p.prosrc like '%if v\_balance < v\_redeem + v\_other then%'` (line 70). The
  comment says it proves "the guard did not leave". A body that keeps the `if`
  but drops the `raise exception 'Your loyalty points balance changed...'`
  satisfies it; so would a comment containing that text.
- Evidence: mutant M7 passes this suite (`CASE 2 ok`), exit 0. The same mutant
  is killed by `supabase/tests/moyasar_begin_attempt_test.sql` CASE 11
  ("two live sessions could spend the same points"), so the behaviour is
  guarded elsewhere.
- How to reproduce or confirm: apply M7 to a clone and run both suites.
- Impact: none while `moyasar_begin_attempt_test` stays green and
  unquarantined.
- Confidence: confirmed.
- Suggested fix: match the `raise` too, or rely on the behavioural suite and
  say so.
- Live step implied: none.

### F-DBT-07-009 The erasure summary checks pass if the summary keys disappear

- Severity: low
- Aspect: tests, data
- Where: `supabase/tests/erasure_phone_normalization_test.sql:88-94`, `:128-131`; function `public.anonymize_account_data`
- Effective: yes
- What is wrong: the file's stated purpose (line 2) is that erasure "must never
  report a purge it did not perform". The count checks read
  `(v_summary ->> 'otp_challenges_purged')::int <> 1` (line 89),
  `(v_summary ->> 'whatsapp_logs_purged')::int <> 1` (line 92) and
  `... <> 0` (line 129). A missing key gives NULL, the condition is NULL, and
  nothing is raised. (The row-count checks at lines 78-86 and 114-126 are
  sound, and CASE 4's re-run does resolve the phone again, because the
  function reads `auth.users.phone` first and that row is not cleared.)
- Evidence: mutant M8 (keys renamed to `otp_purged` / `wa_purged` in the
  template body) prints `erasure_phone_normalization_test: ALL CASES PASSED`,
  exit 0.
- How to reproduce or confirm: rebuild `anonymize_account_data` from
  `pg_get_functiondef` with the two keys renamed, then run the suite.
- Impact: the summary that records what an erasure removed could lose its
  counts with CI green. No application code reads these keys
  (`git grep otp_challenges_purged` outside tests and docs finds only
  migrations).
- Confidence: confirmed.
- Suggested fix: compare with `is distinct from`, or assert `v_summary ? 'otp_challenges_purged'`.
- Live step implied: none.
