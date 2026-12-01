# DMG-02 findings

Package: three migration records (`docs/MIGRATION_APPLICATION_20260822.md`,
`docs/MIGRATION_RECONCILIATION_20260812.md`,
`docs/MIGRATION_RUNBOOK_20260801_ADDRESS_DELETE.md`), read in full. All three
files are byte-identical in the pinned tree and in the current tree (`diff -q`
reported no difference), so nothing here was fixed by a later change. Claims
that could be checked locally were: the normalizer outputs, the 280 and 140
bounds, and the creation-time rejection of the `language sql` predicate were
reproduced on a clone of `sma_chain_template` (PostgreSQL 16.15), dropped
afterwards. Live figures are unverifiable here and are listed in
`results/notes/claims/DMG-02.md`.

### F-DMG-02-001 The reconciliation record presents 79 files / 85 rows as the current snapshot and is still linked as "latest" from six places

- Severity: medium
- Aspect: truth of comments and names, documents
- Where: `docs/MIGRATION_RECONCILIATION_20260812.md:5-16,51,94`; pointers at `README.md:157,196`, `PROJECT_STATUS.md:213,270`, `docs/README.md:39,119`, `supabase/README.md:18,146,199`, `docs/OWNER_ACTIONS.md:572`
- Effective: yes
- What is wrong: the file is headed "Current snapshot" and says to use it "for the latest dated count/name reconciliation" (line 94). It has no superseded banner. CLAUDE.md §8 records 144 repository files / 148 live rows with two unapplied (one frozen Moyasar file) as of 2026-11-11. The pointers say "latest" or "current".
- Evidence: `MIGRATION_RECONCILIATION_20260812.md:51` "there is still no known repository-only migration". The pinned tree holds 162 files in `supabase/migrations`, `ls supabase/migrations | wc -l`. `docs/README.md:119` "Latest dated read-only production migration snapshot".
- How to reproduce or confirm: `grep -rn MIGRATION_RECONCILIATION_20260812 README.md PROJECT_STATUS.md docs/README.md supabase/README.md docs/OWNER_ACTIONS.md`, then compare with CLAUDE.md §8.
- Impact: an operator or agent following the pointers reads "no repository-only migration", which has been false since the Moyasar file (unapplied on purpose) existed, and could take 85 rows as the baseline for a history check. CLAUDE.md §14 forbids dated counts presented as current.
- Confidence: confirmed (document text); the live counts themselves are unknown here and belong to Phase 7.
- Suggested fix: add a superseded banner naming CLAUDE.md §8 as the current position and reword the six pointers to "historical".
- Live step implied: none.
- Fixed since the pinned commit: no. The same lines exist in the current tree at `README.md:157,196`, `docs/README.md:39,119`, `supabase/README.md:18,199`.

### F-DMG-02-002 The application record says PR #229 delivered fourteen migrations; the ledger and the tree say thirteen

- Severity: low
- Aspect: truth of comments and names
- Where: `docs/MIGRATION_APPLICATION_20260822.md:124-126`
- Effective: yes
- What is wrong: "all fourteen migrations from PR #229 (`ops_roles_enum` ... `branch_availability_health_card`)". Files from `20260820100000_ops_roles_enum` to `20260820160000_branch_availability_health_card` number 13 (`ls supabase/migrations | awk '$0>="20260820" && $0<"20260821"' | wc -l` prints 13; the 14th file in the 08-19 to 08-20 range is `20260819120000_order_note_length_limit`, the unapplied one). `docs/MIGRATIONS.md:4225` says "Thirteen migrations ... PR #229".
- Evidence: as above; the two documents contradict each other.
- How to reproduce or confirm: the `ls | awk | wc -l` command above.
- Impact: low; a reader reconciling counts is off by one.
- Confidence: confirmed.
- Suggested fix: change "fourteen" to "thirteen".
- Live step implied: none.
- Fixed since the pinned commit: no (same text in the current tree).

### F-DMG-02-003 The stated repository base commit does not contain the 97th migration file the record counts

- Severity: low
- Aspect: truth of comments and names
- Where: `docs/MIGRATION_APPLICATION_20260822.md:8,119`
- Effective: yes
- What is wrong: line 8 names `0eeb66d` (PR #231) as the base; line 119 counts 97 repository files. `git ls-tree --name-only 0eeb66d supabase/migrations/ | wc -l` prints 96, and no `20260822*` file is in that tree, although line 126 lists `branch_availability_retention` (`20260822090000_...`) among the files already applied. The 97th file landed in a later commit.
- Evidence: the git command above; `ls supabase/migrations | awk '$0<"20260823"' | wc -l` prints 97 in the pinned tree.
- How to reproduce or confirm: both commands.
- Impact: a reader who checks out the named base to repeat the reconciliation gets 96 and cannot reproduce "exactly 2 unapplied".
- Confidence: confirmed.
- Suggested fix: name the actual head the count was read at.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DMG-02-004 Two follow-ups in the application record are presented as open and are closed or stale

- Severity: low
- Aspect: truth of comments and names
- Where: `docs/MIGRATION_APPLICATION_20260822.md:220-221,254-263`
- Effective: yes (as text)
- What is wrong: (a) "`docs/MIGRATIONS.md` §1 has not been updated. Its headline still reads 68 files / 70 rows" is no longer true; `docs/MIGRATIONS.md` §1 carries later dated blocks (the 2026-11 updates). (b) lines 262-263 say the hook's §5b recovers a detached HEAD from rebase state but not from a plain detach, "a reachable lockout". `.claude/hooks/protect-default-branch.sh:708-786` now has a section for a plain detached HEAD and its deny text says "Allowed here: git checkout -b <new-branch>, git switch -c ...", and `CLAUDE.md` §11 records the hook tests.
- Evidence: `protect-default-branch.sh:786` "Allowed here: git checkout -b <new-branch>, git switch -c <n...".
- How to reproduce or confirm: read the lines named.
- Impact: low; a reader may think the lockout still exists or the ledger headline is still stale.
- Confidence: confirmed for the hook text; the lockout behaviour itself was not executed.
- Suggested fix: mark both items done with the date.
- Live step implied: none.
- Fixed since the pinned commit: yes for the facts (hook section present in the pinned tree and at `.claude/hooks/protect-default-branch.sh:708-786` in the current tree); the record text is not updated.

### F-DMG-02-005 The runbook's rollback block drops the guard before the FK is restored, against its own instruction

- Severity: low
- Aspect: truth of comments and names, failure
- Where: `docs/MIGRATION_RUNBOOK_20260801_ADDRESS_DELETE.md:374-386`; same order in `supabase/migrations/20260801120100_checkout_session_address_fk_set_null.sql:289-296`
- Effective: yes
- What is wrong: the SQL block runs `drop index`, `drop trigger trg_addresses_guard_live_checkout`, `drop function`, and only the prose then says to recreate the NO ACTION foreign key, adding "Restore the FK before dropping the guard, not after: between the two states there is a window where deletion is permitted and unguarded, which is precisely the captured-payment hole." Run top to bottom the block creates that window.
- Evidence: lines 377-379 and 384-386 as quoted.
- How to reproduce or confirm: read; the window is the interval between the drop and the FK recreate.
- Impact: low today (online payment is frozen, so no capture can be in flight); it would matter if online payment is on when a rollback is done.
- Confidence: confirmed (text); the hole itself is the migration header's own argument (lines 37-56) and was not executed.
- Suggested fix: put the FK restore first in the block, and wrap the whole rollback in one transaction.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DMG-02-006 Step 0 of the runbook cannot run as written, and its "never been executed" status text is stale

- Severity: low
- Aspect: truth of comments and names, tests
- Where: `docs/MIGRATION_RUNBOOK_20260801_ADDRESS_DELETE.md:82-100,16-21`
- Effective: yes
- What is wrong: the loop replays `supabase/migrations/*.sql` into a bare `createdb` database. On a fresh database file 2 fails: `psql ... 20260707120100_profiles.sql:14: ERROR:  schema "auth" does not exist` (executed locally; file 5 then fails on `public.is_admin()`). The supported route is `.github/sql-ci/run.sh` with `.github/sql-ci/bootstrap.sql`, which the runbook does not name. The header says "all 26 suites" and line 84 says the suites "have never been executed"; the tree has 99 files in `supabase/tests`.
- Evidence: the executed output above; `bootstrap.sql:6-9` "The migration chain is written against a Supabase database".
- How to reproduce or confirm: `createdb x; psql -v ON_ERROR_STOP=1 -d x -f supabase/migrations/20260707120100_profiles.sql`.
- Impact: low; the step fails closed at the second file, so nobody is harmed, but the runbook's own "keep the retained steps runnable by a human" is not met.
- Confidence: confirmed.
- Suggested fix: point step 0 at `.github/sql-ci/run.sh` and drop the stale counts.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DMG-02-007 Step 4.3 expects the session count and snapshot fingerprint to be exactly equal before and after a live apply

- Severity: info
- Aspect: correctness, concurrency
- Where: `docs/MIGRATION_RUNBOOK_20260801_ADDRESS_DELETE.md:183-193,334-337`
- Effective: yes
- What is wrong: `sessions` and the `md5(string_agg(...))` over all `checkout_sessions` rows must "equal the values from 1.4", and a mismatch means "something wrote to a session row". Any new checkout session created between step 1.4 and step 4.3 changes both, so the check can fail without any defect; only `with_address_pointer` is allowed to drift.
- Evidence: lines 334-337 as quoted.
- How to reproduce or confirm: read.
- Impact: a false alarm during a live apply; the check does fail correctly if a pre-existing row is rewritten.
- Confidence: confirmed (logic).
- Suggested fix: restrict both queries to rows with `created_at` before the apply.
- Live step implied: none.
- Fixed since the pinned commit: no.
