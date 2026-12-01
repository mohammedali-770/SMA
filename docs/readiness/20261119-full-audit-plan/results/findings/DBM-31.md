# Findings: DBM-31

Package files: `supabase/migrations/20261001120000_prune_operational_run_history.sql`
(289 lines) and `supabase/migrations/20261002120000_staff_actor_fk_set_null.sql`
(120 lines). Migration versions in prose are written `YYYYMMDD_HHMMSS` to keep
digit runs short.

No critical or high findings. Neither file defines or redefines a money-path
function, so the §5.2 worked orders do not apply; both only assert the
money-path pair is unchanged (recorded in `notes/schema-state/DBM-31.md`).

Checked and found sound (not findings): every keep arm of the prune matches
the sort key of the effective reader it protects; no foreign key references
`order_integrity_runs` or `operations_alert_runs`, so the deletes cannot
cascade or fail; the prune is closed to `anon` and `authenticated` as an
outcome; both files applied and re-applied cleanly on the local chain
(`results/dynamic/sql-ci-run.log:157-158`, neither in the idempotence FAIL
list); both paired suites pass (`:402`, `:436`); every fingerprint recorded in
`docs/MIGRATIONS.md` rows 104 and 110 recomputes.

### F-DBM-31-001 Deleting a staff account erases who revealed each branch secret

- Severity: low
- Aspect: data; authorization (accountability of secret access)
- Where: `supabase/migrations/20261002120000_staff_actor_fk_set_null.sql:57-60` (`branch_reference_reveals_revealed_by_fkey`), header `:27-29`
- Effective: yes (no later migration alters this key; `20261017120000_advisor_fixes.sql:114,295` only asserts and indexes it)
- What is wrong: `branch_reference_reveals` is the only record of who saw a Vault-held branch credential (`branch_reference_reveal` inserts `(entry_id, branch_id, revealed_by)`, `20260917120000_branch_reference_entries.sql:170`). With `ON DELETE SET NULL`, deleting the revealing staff member's account nulls `revealed_by` on every reveal row they made. The header states the trade in general terms ("no longer say who ... revealed them") but treats it like the other audit tables; for a credential-access log the actor is the whole value of the row. Offboarding is exactly when "what did this person look at" is asked.
- Evidence: line 57-60 `add constraint branch_reference_reveals_revealed_by_fkey foreign key (revealed_by) references public.profiles(id) on delete set null;`. Template catalog: `branch_reference_reveals|branch_reference_reveals_revealed_by_fkey|n|profiles`. `supabase/tests/staff_account_deletion_test.sql:136` asserts the reveal row survives "with revealed_by cleared", so the loss is the tested behaviour. The later generic audit trail (`20261007120000_audit_trail.sql`) has no reference to `branch_reference_reveals` (grep returned only `profiles` role lookups at :169, :276, :339).
- How to reproduce or confirm: clone `sma_chain_template`; run `supabase/tests/staff_account_deletion_test.sql` CASE 1 and read the reveal row after the account is deleted: `revealed_by` is null.
- Impact: an administrator who deletes a branch operator's account (or the operator's account being deleted for any reason) removes attribution of every credential reveal that person made. Requires an admin action; no customer data is involved.
- Confidence: confirmed (catalog and the paired test both show it)
- Suggested fix: keep a denormalised, non-key actor snapshot on the reveal row (for example the actor's id as plain text or a hash, and role at reveal time), as `audit_trail` does with `changed_by` without a foreign key, so the row stays attributable after the profile goes.
- Live step implied: a new migration apply (§5) if adopted

### F-DBM-31-002 Both money-path self-checks read one hash without first checking there is one overload

- Severity: info
- Aspect: the migration as a file
- Where: `supabase/migrations/20261001120000_prune_operational_run_history.sql:274-285`; `supabase/migrations/20261002120000_staff_actor_fk_set_null.sql:105-116`
- Effective: no (verification blocks run once at apply; both already applied per `docs/MIGRATIONS.md` rows 104 and 110)
- What is wrong: each block does `select md5(pg_get_functiondef(p.oid)) into v_txt from pg_proc ... where proname = 'place_order'` with no overload count. With two overloads `select into` takes an arbitrary row, so "the money path is untouched" would be proven for one overload only, and which one is luck. CLAUDE.md §8 records this exact trap ("CARDINALITY MUST BE CHECKED BEFORE A BODY IS READ"). The prune file does count its own overloads (`:237-240`) but not the money-path pair's.
- Evidence: the quoted lines; template today has exactly one of each (`compute_order_snapshot|1|22e2d4293545`, `place_order|1|12b6816d256c`), so the check happened to be sound when it ran.
- How to reproduce or confirm: on a clone, create a second `place_order` overload with a different signature and re-run the block: it passes or fails depending on which row `select into` returns.
- Impact: none today; a weaker-than-stated guard if the pattern is copied into a future file.
- Confidence: confirmed (code reading; outcome depends on planner row order)
- Suggested fix: assert `count(*) = 1` for each name before reading the hash, in new files.
- Live step implied: none

### F-DBM-31-003 pg_cron rows with no start_time, and the newest rows of removed jobs, are never pruned

- Severity: info
- Aspect: data (retention); correctness
- Where: `supabase/migrations/20261001120000_prune_operational_run_history.sql:102-128` (in `public.prune_operational_run_history`)
- Effective: yes (only definition)
- What is wrong: `doomed` requires `d.start_time < now() - interval '14 days'`, so a row whose `start_time` is null (a run left in `starting`) is kept for ever; the header says so (`:102`). The keep arms group by `jobid` over the whole log, not over `cron.job`, so the newest run, newest completed run and newest success of a job that has since been unscheduled are also kept for ever. Both sets are small and bounded by the number of stuck runs and of jobs ever created, so this is retention drift, not growth.
- Evidence: clone `audit_dbm_31_1` (now dropped), fixture job 900 with rows 9001-9006; after a full prune the survivors were `9002:succeeded,9004:failed,9005:starting,9006:running` — 9005 has a null `start_time` and survives. Separately, the effective reader orders `r.start_time desc` (`20261016120000_refund_retry_backoff.sql:1376`), which puts nulls first, so a stuck null row is also what the health card reports as the job's last run; that reader behaviour predates this file.
- How to reproduce or confirm: run the fixture in `scratchpad/dbm31_edge.sql` on a clone of `sma_chain_template`.
- Impact: negligible storage; a stuck `starting` row can keep masking a job's real last run in the health card indefinitely (reader-side, not caused by the prune).
- Confidence: confirmed (executed on a clone)
- Suggested fix: optionally prune null-start rows older than the window by `runid` age, and keep-arms only for jobs present in `cron.job`.
- Live step implied: none

## Reconciliation

Reconciled against the pinned tree and the current tip `50a2241` (`auditcur3`). Both package files are byte-identical in the two trees (`diff -q` empty for both), so every outcome below holds at the current tip. Findings made by one reader were checked by opening the code; none was accepted on the reader's word. The local Postgres cluster was down (connection refused on the socket), so no query was re-run here; the executed evidence is each reader's own, and where I rely on it I say so.

| id                           | made by     | outcome                          | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------- | ----------- | -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-31-001 / F-DBM-31-S003 | both        | confirmed; severity agrees (low) | `20261002120000_staff_actor_fk_set_null.sql:57-60` makes `branch_reference_reveals_revealed_by_fkey` `on delete set null`; the only writer, `20260917120000_branch_reference_entries.sql:170`, inserts `(entry_id, branch_id, revealed_by)`, and the table has no other identifying column. Effect agrees. The second read also notes the same loss on `created_by` and on the request actors (`:42-55`), and the first adds that the later audit trail does not cover the reveals. No disagreement in substance.           |
| F-DBM-31-002                 | first only  | confirmed (info)                 | `20261001120000_prune_operational_run_history.sql:274-285` and `20261002120000_staff_actor_fk_set_null.sql:105-116` both do `select md5(pg_get_functiondef(p.oid)) into v_txt ... where proname = 'place_order'` (and `compute_order_snapshot`) with no `count(*)` first; the prune file counts only its own function (`:237-240`). Still present at the tip (files identical).                                                                                                                                             |
| F-DBM-31-003                 | first only  | confirmed (info)                 | `:125` `where d.start_time < now() - interval '14 days'` is never true for a null `start_time`, and the three keep arms (`:103-121`) group by `jobid` over the whole log, so a stopped job's newest rows survive. Reader order `r.start_time desc` (`20261016120000_refund_retry_backoff.sql:1376`) is unchanged at the tip. Executed evidence is the first reader's; not re-run here.                                                                                                                                      |
| F-DBM-31-S001                | second only | confirmed (medium)               | `20261016120000_refund_retry_backoff.sql:1330-1335` lists six monitored jobs and not `operational-history-prune`; `grep -rn "operational-history-prune"` finds only the creating file and its suite, in both trees; the same search for `pg_database_size` finds nothing in `supabase`, `src`, `scripts`, `.github` of either tree, and no later migration redefines the snapshot (the last definition is `20261016120000` at both tips). I keep medium: a missing control on an availability cliff with long warning time. |
| F-DBM-31-S002                | second only | confirmed (low)                  | The stored body has three windows at `:125` (14), `:160` (30) and `:187` (30). The check at `:254` is a `like` that any later `interval '14 days'` satisfies, and `:257` only counts two `'30 days'` in the whole body; moving the 14 to the first ledger statement (windows 30, 14, 30) leaves both true by reading. The second reader's clone run is what showed it executes; not re-run here.                                                                                                                            |
| F-DBM-31-S004                | second only | confirmed (info)                 | `20261002120000_staff_actor_fk_set_null.sql:91-102` is a `do` block in the file's apply transaction, so it runs once; the standing guard is `supabase/tests/staff_account_deletion_test.sql:143-155` (CASE 2), which the comment does not name. Comment text and test both read as quoted. Still present at the tip.                                                                                                                                                                                                        |

No finding was refuted, downgraded or upgraded, and no severity changed. Counts: both 1, first only 2, second only 3, refuted 0.

The second read has three real findings the first lacked, and they stand under their own ids: F-DBM-31-S001 (the only medium in the package), F-DBM-31-S002 and F-DBM-31-S004. The first read stands with F-DBM-31-002 and F-DBM-31-003, which the second did not record. What the disagreement says: both readers verified the same two files line by line and agree there is no defect in what the prune deletes or in the key change itself, and they agree on the one substantive trade-off (loss of attribution). They differ in where they looked past the file: the second followed the job out to the health snapshot and found that nothing watches it, and tested the verification blocks as checks that must be able to fail; the first checked the self-checks for cardinality and ran the null-start case. Neither severity set reaches high, and the package carries no critical or high finding. The gaps are all in monitoring and in the strength of the apply-time checks, not in behaviour, so a second read added real value here at low cost.
