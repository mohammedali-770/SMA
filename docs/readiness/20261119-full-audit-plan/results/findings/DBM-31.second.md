# DBM-31 second read: findings

Second, independent read of package DBM-31 (`20261001120000_prune_operational_run_history.sql`, 289 lines; `20261002120000_staff_actor_fk_set_null.sql`, 120 lines), pinned commit `fe53628`, current tree `50a2241`. Both files are byte-identical in the current tree (`diff -q` empty). I listed the names of the files in `results/coverage` and `results/findings` while looking for my own output paths and so saw that a first reader's files exist; I opened none of them.

No critical or high finding. Four findings: one medium, two low, one info. What I ran on a clone of `sma_chain_template` (dropped afterwards): the prune with null, zero and negative batch sizes and a seeded history with null start times and stopped jobs; the paired suites `prune_operational_run_history_test.sql` and `staff_account_deletion_test.sql` (both pass); deletion of a staff user that had filed, resolved, created and revealed (rows kept, actors null); a catalog query for every foreign key into `profiles` and `auth.users` and for the transitive cascade reach (no blocking key). Recomputed fingerprints: sha256 `da99296b2e7d` and 289 lines / 13 908 bytes for the prune file, `prosrc` md5 `43547fcf9568` over 4 307 characters for the function, sha256 `2fb83cfd710b` and 120 lines / 6 370 bytes for the FK file; all match what `docs/MIGRATIONS.md` §53 and §54 record.

### F-DBM-31-S001 The prune job and the database size are not monitored, so a silent stop is found only when Production turns read-only

- Severity: medium
- Aspect: Observability and operations (X16); failure visibility
- Where: `supabase/migrations/20261001120000_prune_operational_run_history.sql:214-218` (job `operational-history-prune`); `supabase/migrations/20261016120000_refund_retry_backoff.sql:1328-1335` (the monitored-job list in the effective health snapshot)
- Effective: yes
- What is wrong: The whole purpose of the file is to keep a Free-plan project under the 500 MB cap, past which every INSERT fails and no order can be placed. The job it adds is not among the six jobs the health snapshot monitors, no migration, function or script reads `pg_database_size`, and the file's own verification checks the job at apply time only. If the job starts failing (a pg_cron or Supabase privilege change on `cron.job_run_details`, a statement timeout once the table is large, a dropped job), nothing in the product reports it, and the database grows again at about 1.7 MB a day until the cap.
- Evidence: `20261016120000_refund_retry_backoff.sql:1330-1335` lists `account-deletion-processor`, `lazywait-sync`, `order-integrity-watchdog`, `operations-alerts-evaluator`, `operations-digest-generator`, `branch-availability-sweep`; no `operational-history-prune`. `grep -rn "operational-history-prune" supabase/migrations` returns only the creating file; `grep -rn "pg_database_size" supabase src scripts .github` returns nothing (the same grep tool finds "capacity" in `docs/readiness/20261111-app-hardening-checklist.md:175`, so it works). `docs/BACKUP_RECOVERY.md:82-86` states the outage "loses no data and still stops every order". The sibling jobs `loyalty-expiry` and `otp-retention-sweep` are likewise unmonitored, so this is a pattern, but this job guards an availability cliff.
- How to reproduce or confirm: On a chain clone run `select jobname from cron.job` and compare with the `expected` list in the snapshot; unschedule the job (`select cron.unschedule('operational-history-prune')`) and read `operations_health_summary()` as an admin: no card changes. Current tree: `grep -rn "operational-history-prune\|pg_database_size" supabase/migrations` outside the creating file returns nothing.
- Impact: Operators; every customer. Order placement stops (read-only database) after months of unnoticed growth. Likelihood is low and warning time is long (the record measured 5 to 6 months), so this is a missing control rather than a live fault.
- Confidence: confirmed that the job is unmonitored and nothing reads the size; likely that a silent stop is plausible (not observed, and the first three live runs were measured fine per `docs/MIGRATIONS.md` §53).
- Suggested fix: direction only: add the job to the monitored list with a 25 hour tolerance, or add a database-size card with a warning threshold well below 500 MB, or at minimum an owner step in `docs/OWNER_ACTIONS.md` to read the size monthly.
- Live step implied: a migration redefining the health snapshot (owner approval, section 5), or an owner dashboard action.
- Fixed since the pinned commit: no. Current tree: the same list at `supabase/migrations/20261016120000_refund_retry_backoff.sql:1328-1335`, and no later migration names the job.

### F-DBM-31-S002 The apply-time window check cannot tell which statement carries which window

- Severity: low
- Aspect: Tests; the migration as a file; a check that cannot fail
- Where: `supabase/migrations/20261001120000_prune_operational_run_history.sql:254-259`
- Effective: yes (the live function is correct; this is about what the check can catch)
- What is wrong: The claim is that the windows are "the documented ones". The 14-day check is `v_src like '%cron.job_run_details d%interval ''14 days''%'`, which any later `interval '14 days'` in the body satisfies, and the 30-day check only counts two occurrences of `interval '30 days'` in the whole body. Moving the 14-day window from the pg_cron statement to the watchdog ledger statement (cron 30, watchdog 14, alerts 30) passes both checks.
- Evidence: Lines 254 and 257. On a clone I rewrote the stored body so that the three windows read `d.start_time < now() - interval '30 days'`, `r.started_at < now() - interval '14 days'` (order_integrity_runs) and `r.started_at < now() - interval '30 days'`; the 14-day `like` returned `t` and the 30-day count returned 2, so neither raise fires. The unmodified body gives `t` and 2 as well.
- How to reproduce or confirm: Take `prosrc` of `prune_operational_run_history` from the clone, apply the swap with `regexp_replace`, evaluate the two predicates from lines 254 and 257. The paired suite is the only thing that would then catch it, and only if its seeded ages straddle both windows.
- Impact: None today (the stored function hashes `43547fcf9568`, identical to the reviewed text). A later edit that confuses the windows would pass the migration's own verification. Not exposed to customers.
- Confidence: confirmed.
- Suggested fix: direction only: assert each window against its own table's statement, for example by matching the delete statement text per table, or drop the claim and rely on the suite.
- Live step implied: none.
- Fixed since the pinned commit: no. The file is unchanged in the current tree (`supabase/migrations/20261001120000_prune_operational_run_history.sql:254-259`).

### F-DBM-31-S003 Deleting a staff account anonymises the audit of who revealed a stored credential

- Severity: low
- Aspect: Privacy and data protection (X06); access control (X01); audit trail
- Where: `supabase/migrations/20261002120000_staff_actor_fk_set_null.sql:57-60` (`branch_reference_reveals_revealed_by_fkey`), and lines 52-55 for `branch_reference_entries.created_by`
- Effective: yes
- What is wrong: `branch_reference_reveals` exists so that "every reveal is AUDITED" (`20260917120000_branch_reference_entries.sql:10`, table comment "who looked at which secret, and when", line 77). The change makes `revealed_by` null as soon as the revealer's account is deleted, and nothing else on the row identifies the person (`entry_id`, `branch_id`, `revealed_at` only). The file states this as a trade ("no longer say who filed, resolved, created or revealed them", lines 27-32), but does not weigh that an administrator can delete a staff account from the console and so retroactively strip the attribution of that person's reveals of branch credentials. The same applies to who filed or resolved a delivery-closure request.
- Evidence: `20261002120000_staff_actor_fk_set_null.sql:57-60` `add constraint branch_reference_reveals_revealed_by_fkey foreign key (revealed_by) references public.profiles(id) on delete set null;`. On a clone I inserted an admin, a branch, a request (requested and resolved by that admin), an entry and a reveal, then `delete from auth.users`: all rows survived and `requested_by`, `resolved_by`, `created_by`, `revealed_by` were all null. `supabase/tests/staff_account_deletion_test.sql` CASE 1 asserts exactly this ("its records kept without an actor").
- How to reproduce or confirm: the transaction described above on a chain clone, rolled back.
- Impact: A reveal of a branch credential can no longer be attributed once the account is deleted; accountability for secret access depends on a deletion that an administrator controls. Scope is a handful of branch reference credentials; the deletion itself is visible in the auth audit log. A deliberate, documented trade-off, hence low.
- Confidence: confirmed that attribution is lost; suspected that this matters to the owner, which only an owner decision settles.
- Suggested fix: direction only: keep a snapshot of the actor at write time (a masked name or email hash column), or keep the key and tombstone the profile instead of deleting it, at least for the reveal ledger.
- Live step implied: a migration (owner approval, section 5) and an owner decision on retention of staff identity versus erasure.
- Fixed since the pinned commit: no. Unchanged in the current tree (`supabase/migrations/20261002120000_staff_actor_fk_set_null.sql:57-60`).

### F-DBM-31-S004 The "guard for the future" comment describes a check that runs once, at apply time

- Severity: info
- Aspect: Truth of comments; tests
- Where: `supabase/migrations/20261002120000_staff_actor_fk_set_null.sql:91-102`
- Effective: yes
- What is wrong: The comment says "A new table that records an actor with the default NO ACTION fails this check instead of quietly blocking offboarding." This `do` block runs only when this file is applied, so a later migration that adds such a key is not stopped by it. What actually guards the future is a test in `supabase/tests/staff_account_deletion_test.sql:146-155` (CASE 2) running over the full chain in CI, which the comment does not mention. The same file also does not cover the transitive case (a table referenced by a NO ACTION key that is itself cascaded from `profiles`); I queried this on the final chain and found none.
- Evidence: lines 91-102 quoted above; `staff_account_deletion_test.sql:149-155` repeats the predicate and raises `CASE 2: these keys block deleting a profile or account`; the catalog query over the cascade closure from `public.profiles` returned 0 rows.
- How to reproduce or confirm: read both files; run the recursive `pg_constraint` query on a chain clone.
- Impact: A reader trusting the comment could believe Production is protected against a future NO ACTION key without the CI suite. Production gets no check unless a person re-reads the catalog.
- Confidence: confirmed.
- Suggested fix: direction only: reword the comment to say the guard is the CI suite, and consider asserting the transitive case there.
- Live step implied: none.
- Fixed since the pinned commit: no. Unchanged in the current tree (`supabase/migrations/20261002120000_staff_actor_fk_set_null.sql:91-102`).

## Checked and found sound

- Keep sets match the readers. The three lateral lookups in `20260925120000_health_card_variant_coverage.sql:323-338` and `20261016120000_refund_retry_backoff.sql:1374-1389` order by `start_time desc`, `end_time desc` (completed) and `end_time desc` (succeeded); the three keep clauses at `20261001120000...sql:103-121` pick the same rows and keep ties. The watchdog readers (`20260810113000_order_integrity_stranded_orders_health.sql:61-75`) and the alerts readers (`20260723090000_smart_operations_alerts_digest.sql:2399-2406, 2611-2623`) are covered by the other two keep blocks. Rows with a null `start_time` are never deleted, which also matches the `desc` null ordering of the reader.
- No foreign key references `operations_alert_runs` or `order_integrity_runs` (catalog query, 0 rows), so the deletes cannot fail with 23503 and no cascade can remove incidents.
- Function ACL on the clone is `{service_role=X, owner=X}`, `search_path=public, pg_temp`, one overload; the schedule `10 1 * * *` is 04:10 in Riyadh and does not collide with `loyalty-expiry` (00:20) or `otp-retention-sweep` (00:40) in `cron.job`.
- 20261002: the original FKs were inline `references`, so the default names the file drops exist (`20260916120000_branch_delivery_requests.sql:44,53`; `20260917120000_branch_reference_entries.sql:59,83`); no triggers on the three tables; `bdr_resolution_coherent` permits null `resolved_by` on a resolved row; every writer takes `auth.uid()` and none reads the columns back; the console selects explicit column lists without them (`src/lib/opsApi.ts:492-495, 540-543, 602`); indexes on the four columns did not exist when the file was written and were added by `20261017120000_advisor_fixes.sql`, so no cascade scan problem remains.
- Not verifiable here: the live pg_cron row-level security and privileges on `cron.job_run_details` (the local harness stub has none, `.github/sql-ci/bootstrap.sql:267-278`); the live first-run measurements and the live statements md5 recorded in `docs/MIGRATIONS.md` §53; the header's measured durations and sizes. The recorded live first run (`docs/MIGRATIONS.md` §53) is the only evidence that the delete works under the real privileges.
