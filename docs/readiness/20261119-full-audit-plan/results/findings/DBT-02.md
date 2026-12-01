# DBT-02 findings: SQL test suites (admin push, admin order reads, phone search, advisor fixes)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `supabase/tests/admin_push_closure_notifications_test.sql`
(1-380, 381-759), `admin_push_subscriptions_test.sql` (1-331),
`admin_ranged_orders_and_stats_test.sql` (1-444),
`admin_search_phone_normalization_test.sql` (1-180), `advisor_fixes_test.sql`
(1-243).

Method. Everything executed ran on the local socket Postgres in one clone of
`sma_chain_template` named `audit_dbt_02_1`, dropped afterwards. The template
was not modified.

- All five suites were run as `run.sh` runs them (`psql -X -v ON_ERROR_STOP=1`).
  All five pass.
- The effective body of every function the suites call was dumped from the
  clone with `pg_get_functiondef` and read against each case. For each of the
  six functions involved, the defining migration was confirmed to be the last
  one in the chain that defines it (grep over `supabase/migrations/` for
  `function public.<name>`).
- Mutants were applied inside the same transaction as the suite (`begin;`,
  mutant DDL, a check that the mutant is installed, `\i` the suite; the suite's
  own `rollback` undoes everything). There were thirteen mutants and probes. Two
  are positive controls that the suite does catch (M2 below, and a
  bare-`auth.uid()` policy against advisor CASE 2), so the method can fail.

| Mutant                                                            | Suite                            | Result                   |
| ----------------------------------------------------------------- | -------------------------------- | ------------------------ |
| M1 three subscription RPCs gate on `profiles.role = 'admin'` only | admin_push_subscriptions         | survives                 |
| M7 same three gate on `current_app_role() = 'admin'` (no AAL2)    | admin_push_subscriptions         | survives                 |
| M2 `admin_push_duration_ar` returns null for 1 to 10 minutes      | admin_push_closure_notifications | killed (CASE 10)         |
| M2b same, null for 1 and 2 minutes only                           | admin_push_closure_notifications | survives                 |
| M3 driver no longer writes `last_error` on incomplete Vault       | admin_push_closure_notifications | survives                 |
| M4 driver expiry deletes rows instead of marking them `skipped`   | admin_push_closure_notifications | survives                 |
| M5 claim no longer reclaims an expired `processing` lease         | admin_push_closure_notifications | survives                 |
| M6 claim limit clamp removed (`limit coalesce(p_limit, 10)`)      | admin_push_closure_notifications | survives                 |
| M10 exact-number arm of `admin_search_role_candidates` removed    | admin_search_phone_normalization | survives                 |
| M11 extra policy on `addresses` with a bare `auth.uid()`          | advisor_fixes                    | killed (CASE 2)          |
| M12 stale `place_order(integer)` overload added                   | advisor_fixes                    | killed (CASE 5), see 005 |

Nothing live was read or written. No critical or high findings.

### F-DBT-02-001 The subscription suite says it pins `is_admin()` (role and AAL2) on all three RPCs, but a role-only gate passes it

- Severity: medium
- Aspect: tests, authorization, truth of comments
- Where: `supabase/tests/admin_push_subscriptions_test.sql:11-14` (header claim), `:137-167` (CASE 3), `:172-189` (CASE 4); gates under test in `supabase/migrations/20260927120000_admin_push_subscriptions.sql:127`, `:168`, `:191` (`save_admin_push_subscription`, `delete_admin_push_subscription`, `admin_push_state`); harness `.github/sql-ci/harness.sql` `jwt_has_aal2()` (`select true;`)
- Effective: yes (the suite as it runs in CI; the RPC gates themselves are correct today)
- What is wrong: the header says "EVERY RPC GATES ON is_admin(). Role alone is not enough anywhere on an admin surface, and a body that silently dropped the check would still apply cleanly — so the refusal is asserted by CALLING each one as a customer". The only refusal is tested with a caller whose role is `customer`. No case calls the RPCs as an admin-role user at AAL1. Under the harness, `jwt_has_aal2()` is `select true`, so the AAL2 half of `is_admin()` cannot be observed. Unlike `advisor_fixes_test.sql:122-125`, this suite does not restore the production body. The same harness override is recorded generally in F-SQH-01-006. This is the specific place where a suite claims the property it cannot test, on the admin surface where `CLAUDE.md` §7 records the role-only defect class.
- Evidence: M1 replaced `if not public.is_admin() then` in all three functions with `if (select role::text from public.profiles where id = auth.uid()) is distinct from 'admin' then`. An in-transaction check confirmed all three bodies were mutated. The suite then exited 0. M7 used `public.current_app_role() is distinct from 'admin'` and also exited 0.
- How to reproduce or confirm: on a clone of the template, `begin;`, re-create the three functions from `pg_get_functiondef` with the gate replaced as above, then `\i supabase/tests/admin_push_subscriptions_test.sql`. It exits 0.
- Impact: if a later migration narrows one of these gates to role only, CI stays green. An administrator who has not completed TOTP could then register a device for closure notices, delete their own devices and read the VAPID key and their own device state. The data at stake is branch-closure notices and a device list, not customer data. The control itself is correct today.
- Confidence: confirmed (two mutants survive)
- Suggested fix: restore the production `jwt_has_aal2()` for this transaction, as `advisor_fixes_test.sql` does, and add a case calling each RPC as an admin-role user with an `aal1` claim and no `test.*` override, expecting `42501`. Or correct the header to what is tested.
- Live step implied: none

### F-DBT-02-002 Several closure-suite checks compare a possibly-NULL value with `<>` or `not like`, so they cannot fail on the defect they name

- Severity: low
- Aspect: tests (a check that cannot fail, §3.2)
- Where: `supabase/tests/admin_push_closure_notifications_test.sql:700-703` (CASE 12, `last_error not like 'dispatch not configured%'`), `:691-696` (CASE 12, `(select status ...) <> 'skipped'` / `<> 'pending'`), `:312-335` (CASE 6, eight `admin_push_duration_* (...) <> '...'`), `:519-522` (CASE 10, `select status into v_row.status` then `<> 'processing'`), `:647` (CASE 11b, `(select status ... limit 1) <> 'sent'`)
- Effective: yes
- What is wrong: in each of these places the value can be NULL in exactly the failure being guarded: a reason that was never written, a row that was deleted rather than marked, or a copy helper that returns nothing. `NULL not like 'x%'` and `NULL <> 'x'` are NULL, so the `if` does not fire and the case passes. The header of CASE 12 (`:698-699`) says the fault "is written where somebody will read it". That is the line that cannot detect it not being written.
- Evidence: M3 deleted the `update public.admin_push_outbox set last_error = 'dispatch not configured…'` block from `invoke_admin_push_dispatch` (migration line 688); the suite exited 0. M4 changed the expiry `update … set status = 'skipped'` (migration line 638) to a `delete`; the suite exited 0, because line 691's subquery returns NULL for the deleted row. M2b made `admin_push_duration_ar(1)` and `(2)` return NULL; the suite exited 0, because CASE 6 compares with `<>` and no enqueue case uses 1 or 2 minutes. The 1-to-10 variant (M2) was killed by CASE 10, which uses 10 minutes. The outbox `body_*` and `title_*` columns are `not null`, so the composer cases (CASE 2, 3, 5) are not affected: a NULL body fails the insert and the count check catches it.
- How to reproduce or confirm: on a clone, `begin;` + mutant + `\i` the suite, for each of M2b, M3, M4. Each exits 0.
- Impact: small. A regression that stops recording why notices are held, that deletes held notices instead of marking them, or that drops the Arabic duration for one- and two-minute closures would ship green. The NOT NULL body columns mean that last one surfaces as a notice silently not queued, with only a server-log warning.
- Confidence: confirmed (three mutants survive)
- Suggested fix: use `is distinct from` and `coalesce(..., '')`, and assert row presence before reading a status by subquery.
- Live step implied: none

### F-DBT-02-003 The closure suite's claim to test the lease fence after expiry and a bounded claim is not exercised

- Severity: low
- Aspect: tests, truth of comments, concurrency
- Where: `supabase/tests/admin_push_closure_notifications_test.sql:22-24` (header: "a dispatcher whose lease expired must not be able to overwrite the outcome written by the one that took over"), `:475` (CASE 10 title "fenced, bounded and idempotent"), `:477-533`; code under test `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:450` (expired-lease arm) and `:454` (limit clamp)
- Effective: yes
- What is wrong: CASE 10 tests the fence with a token that never held a claim. No case ages `claimed_at` past five minutes, so the path where a second dispatcher takes over an expired lease, and the first dispatcher's late finalize is refused, never runs. No case queues more rows than the limit, so the `greatest(1, least(coalesce(p_limit, 10), 50))` clamp is never reached.
- Evidence: M5 replaced line 450's `or (o.status = 'processing' and o.claimed_at < now() - interval '5 minutes')` with `or false`. The suite exited 0. M6 replaced the clamp with `limit coalesce(p_limit, 10)`. The suite exited 0.
- How to reproduce or confirm: as for 002, with M5 and M6.
- Impact: if the expired-lease arm regressed, a dispatcher that dies mid-claim would strand its rows in `processing` until the driver expires them after two hours, and those closure notices would be lost. If the clamp regressed, a caller passing a large limit would claim more than 50 rows in one call. Both RPCs are executable only by `service_role` (measured on the clone: anon and authenticated both false), so the caller is the Edge Function.
- Confidence: confirmed (two mutants survive)
- Suggested fix: add a case that claims with token 1, sets `claimed_at` six minutes back, claims with token 2, and asserts that finalize with token 1 returns false. Add a case that queues 51 rows and asserts a claim with limit 100 returns 50.
- Live step implied: none

### F-DBT-02-004 `admin_search_role_candidates` says a whole number matches with "no false positives at all"; the partial arm still fires, and the exact arm is redundant

- Severity: low
- Aspect: correctness, truth of comments, dead code, tests
- Where: `supabase/migrations/20260827090000_admin_search_phone_normalization.sql:104-107` (`admin_search_role_candidates`, the effective definition); `supabase/tests/admin_search_phone_normalization_test.sql:111-125` (CASE 4)
- Effective: yes
- What is wrong: when a complete Saudi mobile is typed, `v_digits` reduces to the nine-digit national number, and the forgiving arm `ph.hay like '%' || v_digits || '%'` is OR-ed with the exact arm. Every row the exact arm matches is therefore matched by the partial arm as well. So the exact arm decides nothing, and the "no false positives" property does not hold. A profile whose stored number is not a Saudi mobile falls back to its bare digits (`:92-100`). If those digits contain the nine digits, it is returned too. CASE 4 tests only two Saudi neighbours, which differ in their last digit, so it cannot see this.
- Evidence: M10 replaced line 105's arm with `or false`. The suite exited 0. Probe on the clone, rolled back: two fixture profiles: `Target`, holding the suite's own `+9665…667` fixture number, and `Other`, holding a `+1` number made of `2` followed by the same nine national digits (`normalize_ksa_e164` of the second returns null). Searching the full `+9665…667` number as admin returned both names, `Other` and `Target`.
- How to reproduce or confirm: the probe above, in a transaction with `test.is_admin = 'true'`.
- Impact: an administrator searching by a full number to grant a staff role or a comp membership can be shown an extra, unrelated profile. Both are listed with their names, so the operator decides. This needs a stored number that is not a Saudi mobile, which the test header says Production did not hold when measured.
- Confidence: confirmed
- Suggested fix: when `v_e164` is not null, use the exact arm alone. Correct the comment. Add a CASE 4 row with a non-Saudi stored number that contains the national digits.
- Live step implied: a migration apply, if fixed

### F-DBT-02-005 `advisor_fixes_test` CASE 5 hashes `place_order` without asserting a single overload

- Severity: info
- Aspect: tests
- Where: `supabase/tests/advisor_fixes_test.sql:228-239`
- Effective: yes
- What is wrong: `select md5(pg_get_functiondef(p.oid)) into v_txt … where p.proname = 'place_order'` takes an arbitrary row when two overloads exist. `CLAUDE.md` §8 records the same shape ("CARDINALITY MUST BE CHECKED BEFORE A BODY IS READ"). With a stale overload present, the result depends on which row comes back first. The hardcoded pair (`12b6816d256c…`, `22e2d4293545…`) matches the baseline in `CLAUDE.md` §8, on the `md5(pg_get_functiondef)` basis.
- Evidence: M12 added `place_order(integer)`. On this clone the stale row came back first, and CASE 5 failed with `place_order hashes 66c2e7ded6ba…`. The opposite order would have passed. The clone holds exactly one real overload (oid query returned one row).
- How to reproduce or confirm: M12 as described.
- Impact: negligible. A stale overload would usually be caught, but not by design.
- Confidence: likely (the passing order was not constructed)
- Suggested fix: assert `count(*) = 1` per name before hashing.
- Live step implied: none

### F-DBT-02-006 The ranged-orders PII check inspects only the first order, which is not the one the comment says carries PII

- Severity: info
- Aspect: tests, truth of comments
- Where: `supabase/tests/admin_ranged_orders_and_stats_test.sql:259-279` (CASE 6), fixture `:70-78`
- Effective: yes
- What is wrong: the comment says "The fixture order deliberately has all of them populated". Only `customer_name`, `customer_phone` and `notes` are populated, on the 09 March 21:00Z order. `address_snapshot` and `pos_create_attempt_token` are not set. The check reads `v_res -> 'orders' -> 0`. The projection orders by `created_at desc` (effective body), so that is the 12:00Z `received` order, which carries none of them. The check still works, because `?` tests key presence and `to_jsonb` keeps null keys. It would not hold if the projection ever stripped null keys.
- Evidence: effective `admin_list_orders_for_range` ends `order by o.created_at desc` and builds rows with `to_jsonb(t)`. The fixture timestamps are 21:00Z (09 March), 08:00Z and 12:00Z (10 March).
- How to reproduce or confirm: read the body with `pg_get_functiondef('public.admin_list_orders_for_range(timestamptz,timestamptz,uuid,integer)'::regprocedure)`.
- Impact: none today.
- Confidence: confirmed
- Suggested fix: loop over every order, and correct the comment.
- Live step implied: none

## Could not verify

- `information_schema.table_privileges` (closure CASE 1, subscriptions CASE 1) lists only grants visible to the current user. The suites run as superuser in CI, so this holds there. A `PUBLIC` grant would not be counted by `grantee in ('anon','authenticated')`. No such grant exists on the clone, so this was not pursued further.
- The `advisor_fixes` header (`:21`) says CASE 1 fails on the chain without `20261017120000`. This was not executed: it would need a chain built without that file.
