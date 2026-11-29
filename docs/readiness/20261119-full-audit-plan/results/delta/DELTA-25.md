# DELTA-25: four generated reference documents

Files: `docs/reference/app-surface.md`, `database.md`, `edge-functions.md`,
`testing.md`, at tip 6220ee3.

Method. Each file is generated. I copied the tip with `git archive` into a
scratch directory outside the repository, ran `node scripts/docs-generate.mjs`
and diffed: the output printed "already up to date" and all four files are
byte-identical to the tree. I then read the whole diff of each file and checked
the changed claims against the code and a clone of `sma_chain_template`
(`audit_delta_25_1`, dropped afterwards):

- `database.md`: names of tables, functions and triggers and the per-table policy
  count compared with `pg_class`, `pg_proc`, `pg_trigger` and `pg_policy`. The
  method can fail: it still finds the known differences from earlier findings.
  The migration count (169) and the latest file name match `ls`. The five
  redefinition counts I re-derived by grep (`anonymize_account_data` 5,
  `import_lazywait_catalog` 4, `place_order` 19, `insert_order_from_snapshot`
  7, `begin_checkout_session` 5) all match.
- `testing.md`: 327 TypeScript files by `find`, 106 SQL suites by `ls`, section
  totals add up (9 + 1508 + 2016 + 1176 = 4709 blocks; 1 + 114 + 152 + 60 = 327
  files), five new files spot-counted with a second grep (47, 15, 9, 17, 15; two
  differ by one because the second pattern also matches non-line-start text),
  and no `.skip`, `.todo` or `.only` in any collected file.
- `app-surface.md`: `checkout` has 25 and `menu` has 5 non-test source files;
  `AccountDeletionReviewPanel.tsx` opens with the quoted sentence.
- `edge-functions.md`: nine new test names exist under `_shared`; 24 function
  directories match the 24 table rows.

New facts in the delta that hold: `order_input_fingerprints` shows "none
declared", which is right. The clone has RLS on, zero policies and no select
for `anon` or `authenticated`; the migration closes it on purpose
(`...cash_order_input_match_expired_session_lookup.sql:224-228`).
`loyalty_redemption_shortfalls` shows 1 policy, and the clone has one
(`loyalty_redemption_shortfalls_admin_read`).

### F-DELTA-25-001 The "First suite" column of testing.md is wrong or blank for every file whose first suite is a `describe.each`, including four added or changed in this delta

- Severity: low
- Aspect: documents, generator accuracy, tests
- Where: docs/reference/testing.md:483 (`moyasarBindingMismatch.test.ts`, shows `—`), :474 (`lazywaitCancelledGate.test.ts`), :490 (`paymentInitiateSingleInvoice.test.ts`), :500 (`pushAdminGateBehaviour.test.ts`), :473 (`lazywaitBaseUrlWiring.test.ts`); generator scripts/docs-generate.mjs:442 (the `describe` pattern)
- Effective: yes
- What is wrong: the generator finds suites with `^\s*describe(?:\.\w+)?\(\s*['"`]([^'"`]+)`, which needs a quote straight after the parenthesis. `describe.each([...])(...)` and `describe.each<Flow>(...)` do not match, so the column prints the first plain `describe` that happens to follow, or `—` when there is none. The page presents the cell as the file's first suite and as the way to find coverage.
- Evidence: scripts/docs-generate.mjs:442: `const suites = [...src.matchAll(/^\s*describe(?:\.\w+)?\(\s*['"`]([^'"`]+)/gm)]...`. The tip tree has 7 collected files with a line-start `describe.each` (`grep -l -E "^\s*describe\.each"`). For 6 the page shows something other than the first suite. `supabase/functions/_shared/moyasarBindingMismatch.test.ts:99` is `describe.each<Flow>(['session', 'order'])(`, its only describe, and the page row is `| 5 | — |`. `lazywaitCancelledGate.test.ts:146` is `describe.each(['order_cancelled', 'refund_started', 'order_progressed'])(`, and the page shows the later `the control: the same fixture, answered ready_to_send` (:180). `pushAdminGateBehaviour.test.ts:130` is `describe.each(Object.keys(BODIES))('push-dispatch %s: the admin gate'`, and the page shows `push-dispatch: positive controls (a real AAL2 administrator passes the gate)`. At the pinned commit the page had no `—` cell (`git show fe53628:docs/reference/testing.md | grep -c '| — |$'` prints 0); at the tip it has one. Known positive: the same grep finds `rpcContractParity.test.ts`, where the first describe is plain and the page is right.
- How to reproduce or confirm: `grep -n -m1 -E "^\s*describe" <file>` for each file above and compare with the row.
- Impact: low. Four of the six are payment, push-gate and POS-gate tests added or changed in this delta, so a reader looking for the test of the admin gate or of the Moyasar binding check is shown a control case or a dash. The block counts stay correct as the page's stated floor (the `lazywaitCancelledGate` block runs 3 times for 3 answers but counts once).
- Confidence: confirmed
- Suggested fix: direction only: let the pattern accept `describe.each` and its generic form and take the title from the second call, or print the file's first `describe` or `it` title whatever its shape.
- Live step implied: none

### F-DELTA-25-002 database.md lists `pg_temp` as a database function

- Severity: low
- Aspect: documents, generator accuracy
- Where: docs/reference/database.md:289 (`| pg_temp | 1 | 20261024...cash_order_input_match_expired_session_lookup.sql |`); generator scripts/docs-generate.mjs:365-368; supabase/migrations/20261024120000_cash_order_input_match_expired_session_lookup.sql:122
- Effective: yes
- What is wrong: the function pattern takes the first identifier after `create function`, with an optional `public.` prefix. The migration defines a session-local helper `create or replace function pg_temp.sma_nrm(t text)`, so the generator records the schema name `pg_temp` as a function name. The row looks like a redefined RPC ("Definitions 1, last defined in ...") and the real helper is not listed.
- Evidence: migration line 122: `create or replace function pg_temp.sma_nrm(t text) returns text language sql immutable as $f$`. On the clone, `select count(*) from pg_proc where proname in ('pg_temp','sma_nrm')` returns 0. The comparison of the doc's 251 function names with `pg_proc` in `public` shows exactly three names in the page and not in the database: `pg_temp` (new in this delta) and `tap_begin_payment_attempt`, `tap_begin_session_attempt` (earlier finding). Known positive: the same comparison finds those two, so it can fail.
- How to reproduce or confirm: `psql -c "select proname from pg_proc where proname='pg_temp'"` on a chain clone returns no rows; `grep -n pg_temp docs/reference/database.md`.
- Impact: low. A reader of the function index may look for an RPC called `pg_temp`. It also shows that the same gap behind F-DRF-05-002 (names the chain never keeps) has a new source, temporary helpers in verification blocks.
- Confidence: confirmed
- Suggested fix: direction only: skip names qualified by `pg_temp` and require `public.` or no qualifier.
- Live step implied: none

## Earlier findings touched

- F-DRF-05-004 (trigger list has non-triggers): worsened. The delta adds two more
  names that are not triggers, `v20261023_note` and `v20261023_drop`, both created
  on a temporary table inside a verification block
  (`supabase/migrations/20261023120000_payment_records_retention_and_limits.sql:618,620`,
  table `v20261023_cs` created `on commit drop`). The page now says "90 trigger
  names" (docs/reference/database.md:353), of which five are not in `pg_trigger`
  on the clone (`audit_probe`, `probe`, `set_`, and these two). The eight missing
  names (six dynamic `set_<table>_updated_at`, two constraint triggers) are
  unchanged. The new real triggers (`set_orders_refund_progress_guard`, three
  `trg_*_guard_open_checkout`, `trg_checkout_sessions_*`) are right.
- F-DRF-05-002 (functions the chain drops are listed): not fixed.
  docs/reference/database.md:340-341 still list both `tap_*` rows.
- F-DRF-05-003 (policy count counts create statements): not fixed. The clone
  comparison gives the same 11 differences (`push_devices` 4 vs 1, the two
  Lazywait catalog tables "none declared" vs 1, and eight others). None of the
  delta's new or changed table rows is affected.
- F-DRF-05-005 (testing.md does not mark quarantined suites): not fixed.
  docs/reference/testing.md:82 and :87 still list `lazywait_mapping_test.sql` and
  `lazywait_sync_scheduler_test.sql` unmarked, `.github/sql-ci/known-failing.txt`
  still holds exactly those two, and `.claude/hooks/protect-default-branch.test.sh`
  is still not in the inventory. The delta's seven new SQL suites are not
  quarantined.
- F-DRF-05-006 (edge-functions Purpose cells and privilege): not fixed. Rows at
  docs/reference/edge-functions.md:24, :30 and :33 are unchanged;
  `supabase/config.toml` still has 13 `verify_jwt = false` lines.
- F-DRF-04-004 (blank or wrong panel purposes): not fixed. docs/reference/app-surface.md:72
  (`@license`) and :82 (`—`) and the other five rows are unchanged. The new
  `AccountDeletionReviewPanel` row (:70) has a proper description.
- F-DRF-04-005 (route table prints route groups): not fixed. Rows 19 and 21 of
  docs/reference/app-surface.md are unchanged.
- F-DRF-05-008 (`docs:check` proves equality, not truth): confirmed again. The
  generator output is internally consistent at the tip and the two new findings
  above would pass `--check`.

## Not verified

- Production: the pages describe the repository, and I made no read of the live
  database.
- `npm test`: I did not run the Vitest suite, so the executed case total is
  unknown; only the declared-block floor was checked.
- The eight tables whose policy count differs from the clone were not traced one
  by one again; they are unchanged from the earlier pass and none was touched by
  this delta.
- `sma_chain_template` is built from the default branch near the tip, not
  necessarily at 6220ee3 exactly. Every doc name that is absent from it was also
  traced to its migration text.
