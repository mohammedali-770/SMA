# DBM-15 findings

Package: one migration, `supabase/migrations/20260820150000_sweeper_operations_health.sql`,
1,003 lines, read in full from the pinned working copy in three consecutive
ranges: 1-340, 341-680, 681-1003.

The file re-emits one object, `public.operations_health_snapshot_internal()`,
and its revoke, grant and comment. It is **not the effective definition**: it is
redefined by `20260820160000`, `20260925120000`, `20261003120000`,
`20261013120000` and last by `20261016120000_refund_retry_backoff.sql:1163`.
Findings below say whether the defect survives into that last body.

Executed on local clones of `sma_chain_template` only, all dropped afterwards;
the template was not modified:

- `audit_dbm_15_1`: this file's body installed over the final chain and called.
  Sweeper scenarios run in transactions that were rolled back: a newer terminal
  `failed` run for the sweeper while every other job succeeded gives sweeper
  `failing`, `database_jobs` `healthy`, `automation_state` `failing`, one
  `OPERATIONS_AUTOMATION_JOBS_FAILING` warning, and a warning
  `database_jobs:job_health:branch-availability-sweep` condition
  (`terminal_failure`) from the effective `operations_alerts_derive`.
  `cron.unschedule('branch-availability-sweep')` gives the sweeper row
  `job_id` null and `failing`, `database_jobs` still `healthy`. The header's
  claims about criticality and the alert engine hold.
- `audit_dbm_15_2` to `_7`: paired suites and mutants. On the effective chain
  `operations_automation_cron_health_test`, `operations_health_center_test`,
  `branch_availability_health_card_test`, `operations_alerts_activation_test`
  and `branch_availability_retention_test` all exit 0. Against this file's own
  body `operations_automation_cron_health_test` exits 0 and
  `operations_health_center_test` fails only because it expects the 10th card
  that `20260820160000` adds (expected, not a finding).
- Mutants of this file's sweeper row: `is_critical` true is killed
  ("automation crons must be non-critical"); `stale_after` 60 minutes is killed
  ("a 10m-stale sweeper must be failing, got healthy"); deleting the sweeper's
  fallback row survives (F-DBM-15-004).

Other checks, all passing: header diff claim (body against
`20260807150000:119-1046`, see F-DBM-15-006); the sweeper's real cron entry is
`'branch-availability-sweep', '* * * * *'` (`20260820111000:144-148`), matching
row 203; the alert engine's job loop emits
`'database_jobs:job_health:' || v_jobname` with severity from the job's
`critical` flag and accepts the name under `^[a-z0-9-]{1,60}$`
(`20260925120000:1534-1576`); `database_jobs` is named in both language arms of
`operations_alerts_render_event` (`20260807170000:437,465`); final ACL anon
false, authenticated false, service_role true; `provider_type` is UNIQUE
(`20260707121000:19`); the 5-argument `operations_health_overall_state` the body
calls exists on the chain; the `docs/MIGRATIONS.md:4264` md5 `1e214e37781c`
recomputes on its stated basis (file with its single trailing newline
stripped).

Money path: this file defines no money-path object, so no worked orders apply.

### F-DBM-15-001 The cron allowlist watches 6 of the 12 scheduled jobs; the refund worker was already left out when this file closed the same gap for the sweeper

- Severity: medium
- Aspect: monitoring, failure visibility, money path (refunds)
- Where: `supabase/migrations/20260820150000_sweeper_operations_health.sql:196-204` (`operations_health_snapshot_internal`, `expected` CTE); effective copy `supabase/migrations/20261016120000_refund_retry_backoff.sql` `with expected(jobname` block (same six rows)
- Effective: yes
- What is wrong: The file's own header states the defect class: "a job absent from the allowlist produces no card, no state and no alert. It is invisible rather than alarming" (`:6-8`). It fixes that for `branch-availability-sweep` only. `payment-refund-worker` had been scheduled three weeks earlier (`20260729090000_payment_refund_scheduler.sql:274-277`, `'*/5 * * * *'`) and was not added. Five more jobs were scheduled later and never added either. The effective body still lists exactly the same six rows.
- Evidence: `select jobname, schedule, active from cron.job` on `sma_chain_template` returns 12 rows: account-deletion-processor, admin-push-dispatch, branch-availability-sweep, lazywait-sync, loyalty-expiry, operational-history-prune, operations-alert-dispatch, operations-alerts-evaluator, operations-digest-generator, order-integrity-watchdog, otp-retention-sweep, payment-refund-worker. The effective `expected` CTE names six: the three critical jobs, the evaluator, the digest and the sweeper. `grep -n "payment-refund-worker\|operations-alert-dispatch\|admin-push-dispatch\|loyalty-expiry\|otp-retention-sweep\|operational-history-prune"` over `20261013120000` and `20261016120000` returns nothing. The search was first checked on a known positive: the same grep form finds `branch-availability-sweep` in the same file at `20261016120000:1335` and `:1460`.
- How to reproduce or confirm: clone the template, `select cron.unschedule('payment-refund-worker')`, call `public.operations_health_snapshot_internal()`. No job row, attention item or alert condition mentions it. Repeat for `operations-alert-dispatch`.
- Impact: if `payment-refund-worker` is unscheduled, deactivated or fails at the cron level, refunds owed to customers stop being attempted and nothing in Operations Health shows it. The refund rules do not cover this case. `REFUND_STUCK` requires `r.attempt_count >= 1` (`20261016120000:995`), and its comment says "A refund never tried (attempt_count 0) is waiting for its first run and raises nothing here" (`:972-973`). `REFUND_FAILED` needs the worker to have given up. The same holds for `operations-alert-dispatch` (alert email stops) and `admin-push-dispatch` (closure notices stop). Adding the job to the allowlist would still not catch the refund invoker's fail-closed preflight, which returns without calling the worker while cron records success (`20261003120000`, comment on `invoke_payment_refund_processor`). That part is a cross-cutting refund question, recorded in the xref note.
- Confidence: confirmed for the allowlist gap (catalog read and grep). Likely for the refund impact: no card in the effective snapshot counts pending refunds with zero attempts (grep of `order_refunds|refund` over the body range `1163-2314` finds only the incident rule list). Whether a console view outside the snapshot shows them is not checked.
- Suggested fix: derive the board from `cron.job`, with a per-job metadata table, or add every scheduled job with a cadence-sized `stale_after` and a test that fails when `cron.job` holds a job the allowlist does not name. Separately, decide which signal covers a refund that is never attempted.
- Live step implied: a new migration redefining the function (owner-approved apply under CLAUDE.md §5 and §8); no deploy.

### F-DBM-15-002 The header and the function comment say a dead sweeper becomes visible, but a sweep that fails is recorded by pg_cron as succeeded

- Severity: low
- Aspect: truth of comments, failure visibility
- Where: `supabase/migrations/20260820150000_sweeper_operations_health.sql:11-14`, `:24-31`, `:996` (comment on `operations_health_snapshot_internal`)
- Effective: no. The next migration, `20260820160000_branch_availability_health_card.sql:1-19`, names and closes exactly this gap with a ledger-reading `branch_availability` card.
- What is wrong: The file presents the cron card as the answer to "if the sweeper dies, every timed item closure ... stops reopening. Nobody would learn that from the console", and its comment says "a dead sweeper is visible as a warning". `branch_availability_sweep` catches its own exceptions: it writes `status = 'failed'` to `branch_availability_runs` and returns normally (`20260820111000_branch_availability_sweeper.sql:118-127`). The advisory-lock overlap path also returns normally (`:90-98`). pg_cron records both as `succeeded`, so this card reads the sweeper `healthy` while every sweep fails. Only cron-level death (unscheduled, inactive, not running) is visible.
- Evidence: `20260820111000:118` `exception when others then` followed by `update public.branch_availability_runs set status = 'failed'` and no re-raise. `20260820160000:7-11`: "On failure it writes status='failed' to `branch_availability_runs` and then RETURNS NORMALLY ... The database_jobs card would read the sweeper healthy while every single sweep failed."
- How to reproduce or confirm: on a clone with this file's body, make the sweep's UPDATE fail (for example a raising BEFORE trigger on `branch_product_availability`), run `select public.branch_availability_sweep()` under a cron-like succeeded run row, and observe the job row `healthy`. Not executed; the code path is read and the next migration states the same.
- Impact: for the roughly one apply window between this file and `20260820160000` (live versions `20260821201911` and `20260821202429`, about five minutes apart per `docs/MIGRATIONS.md:4264-4265`), a failing sweeper would have read healthy. No lasting impact.
- Confidence: confirmed by reading; superseded.
- Suggested fix: none needed now. The comment on the applied file cannot be edited.
- Live step implied: none.

### F-DBM-15-003 A dead sweeper is reported as "alerts evaluator / daily digest", in the SQL comments and in the console copy

- Severity: low
- Aspect: truth of comments, operator guidance
- Where: `supabase/migrations/20260820150000_sweeper_operations_health.sql:70` ("Rollup over the NON-critical automation crons only (evaluator + digest)"), `:930` ("Non-critical automation crons (evaluator + digest)"), `:934-939` (attention item `OPERATIONS_AUTOMATION_JOBS_*`, subsystem `operations_automation`); `src/components/admin/view/health/healthView.ts:143-150`
- Effective: yes. Both comments survive verbatim into the effective body (`20261016120000:1180`, `:2247`), and the attention item and the console copy are unchanged at the pinned commit.
- What is wrong: The file moves the sweeper into the non-critical automation rollup, so a sweeper failure raises `OPERATIONS_AUTOMATION_JOBS_FAILING` or `_DEGRADED`. The console renders that code as "An internal automation job (alerts evaluator / daily digest) has stopped running on schedule." and the Arabic equivalent. The two SQL comments that describe the rollup were not updated either.
- Evidence: scenario B on `audit_dbm_15_1` (sweeper `failed`, every other job `succeeded`) returned exactly one automation attention item, `OPERATIONS_AUTOMATION_JOBS_FAILING:warning`. `healthView.ts:143-146` quoted above. `grep -n "evaluator + digest" supabase/migrations/*.sql` lists both lines in every redefinition through `20261016120000`.
- How to reproduce or confirm: as scenario B in the preamble, then pass the attention item to `attentionText` in `healthView.ts`.
- Impact: an operator who reads the attention text looks at the evaluator and the digest, not the sweeper. The jobs table on the same card and the per-job alert (`database_jobs:job_health:branch-availability-sweep`) do name the right job, so the gap is in the wording, and an operator can still find the job.
- Confidence: confirmed.
- Suggested fix: change the console copy to a neutral "an internal automation job" or list all three jobs, and carry the corrected comment in the next redefinition.
- Live step implied: the console change ships on merge (Vercel, CLAUDE.md §13); the comment needs a migration.

### F-DBM-15-004 The exception-path fallback array is a second hand-kept copy of the allowlist, and no suite exercises it

- Severity: low
- Aspect: tests, duplicate code
- Where: `supabase/migrations/20260820150000_sweeper_operations_health.sql:298-333` (`operations_health_snapshot_internal`, `exception when others` arm of the jobs block); effective copy `20261016120000_refund_retry_backoff.sql:1435-1464`
- Effective: yes
- What is wrong: When the pg_cron read fails, the function returns a literal six-element array that must list the same jobs as the `expected` CTE. This file had to edit both places. Nothing checks that they agree, and no suite drives the exception path.
- Evidence: Mutant 1 deleted the sweeper's fallback object from this file's body. Mutant 2 deleted it from the effective body, taken with `pg_get_functiondef` on a clone. Both applied cleanly, and all five suites that mention the sweeper exited 0 against mutant 2: `operations_automation_cron_health_test`, `operations_health_center_test`, `branch_availability_health_card_test`, `operations_alerts_activation_test`, `branch_availability_retention_test`. Forcing the exception path on mutant 2 (`alter table cron.job_run_details rename to job_run_details_x`, rolled back) returned `database_jobs` `unavailable` with 5 jobs, the sweeper absent. `grep -n "SCHEDULED_JOBS_UNAVAILABLE"` over `supabase/tests/*.sql` finds nothing. The same grep form finds `SAFE PROJECTION` in `operations_automation_cron_health_test.sql` (known positive).
- How to reproduce or confirm: as above, on a clone.
- Impact: small. A future edit that adds a job to one list and not the other leaves the job missing from the board exactly when pg_cron is unreadable. In that case `SCHEDULED_JOBS_UNAVAILABLE` still raises a warning.
- Confidence: confirmed (mutant survived all suites).
- Suggested fix: build the fallback from the same `expected` values (for example a VALUES list in a helper), or add a suite case that forces the exception path and compares the two job lists.
- Live step implied: a migration for the refactor; none for a test-only fix.

### F-DBM-15-005 The rollback footer would now silently remove later monitoring

- Severity: low
- Aspect: truth of comments, operator guidance
- Where: `supabase/migrations/20260820150000_sweeper_operations_health.sql:998-1003`
- Effective: no. A comment, nothing executes; it is wrong only if followed.
- What is wrong: The footer says to re-apply the body from `20260807150000_order_flow_health_card.sql` to roll back, and that this only "removes the sweeper from the allowlist". Five later migrations derive from this body. Re-applying the August body today also removes the `branch_availability` card (20260820160000), per-size coverage (20260925120000), the Moyasar payment-configured rule (20261003120000) and the refund rules in the payment card (20261013120000, 20261016120000). It raises no error. `docs/MIGRATIONS.md:3828-3845` records the same trap for `20260723140000`'s footer but not for this one.
- Evidence: on clone `audit_dbm_15_5`, before: 10 systems (`...,order_flow,branch_availability,database_jobs`) and 6 jobs. After applying `20260807150000:119-1053` (function, grants, comment): 9 systems (`branch_availability` gone) and 5 jobs (sweeper gone), with no error.
- How to reproduce or confirm: as above.
- Impact: an operator who follows the footer as a rollback loses the branch-availability card and reverts the payment card to Tap-era logic, so a configured Moyasar row reads `not_configured`. The change is silent.
- Confidence: confirmed.
- Suggested fix: add this file to the `docs/MIGRATIONS.md` "Do not follow it" list, or state there that each health-snapshot footer is valid only until the next redefinition.
- Live step implied: none (documentation).

### F-DBM-15-006 The header's diff statistics count changed lines as added

- Severity: info
- Aspect: truth of comments
- Where: `supabase/migrations/20260820150000_sweeper_operations_health.sql:34-38`
- Effective: no (comment)
- What is wrong: The header says "16 lines added, 5 pre-existing lines changed in place". `diff` of `20260807150000:119-1046` against this file's `53-988` gives 16 `>` lines in total: 11 net additions (5 comment lines, 1 allowlist row, 5 fallback lines) plus 5 replacements (two comments, the digest allowlist row, the two counts). The fallback digest row also gained a trailing comma, which `diff` aligns as part of the addition. The behavioural content of the claim ("nothing else differs") holds.
- Evidence: the `diff` output: hunks `136c136`, `137a138,142`, `145c150,151`, `268a275,279`, `797c808`, `800c811`, `802c813`, plus trailing blank lines from the extraction range only.
- How to reproduce or confirm: extract both bodies and `diff` them.
- Impact: none on behaviour.
- Confidence: confirmed.
- Suggested fix: none.
- Live step implied: none.

### F-DBM-15-007 The payment-card "mirrors the runtime resolver" comment trims a narrower whitespace set than the code it names

- Severity: info
- Aspect: truth of comments, parity claim
- Where: `supabase/migrations/20260820150000_sweeper_operations_health.sql:403-419` (`operations_health_snapshot_internal`, payment block)
- Effective: no. `20261003120000` replaced the Tap rule with `resolveMoyasarConfig` parity, and `supabase/functions/_shared/tap.ts` no longer exists at the pinned commit.
- What is wrong: The comment says `configured` mirrors `_shared/tap.ts resolveTapConfig`, which "trims merchant_id and the key", so the SQL trims too. The SQL `btrim(..., E' \t\n\r\f\v')` removes six ASCII characters. The JavaScript `.trim()` used at that commit (`tap.ts:252-254` in `0abfcdd`) also removes NBSP, U+FEFF and the Unicode space separators. A value made only of NBSP would read `configured` here and not ready at runtime.
- Evidence: `git show 0abfcdd:supabase/functions/_shared/tap.ts` lines 252-254, `).trim();` and `String(publicConfig.merchant_id ?? '').trim();`.
- How to reproduce or confirm: in SQL, `select nullif(btrim(E' ', E' \t\n\r\f\v'),'') is not null` returns true; in JavaScript, `' '.trim() === ''`.
- Impact: none today (superseded), and it needed an administrator to save an NBSP-only credential.
- Confidence: confirmed; the SQL half was executed on the template (returns `t`), the JavaScript half by reading the language definition of `trim`.
- Suggested fix: none needed for this superseded body. Check the effective Moyasar parity rule for the same pattern.
- Live step implied: none.

## Could not verify

- Production state (cron jobs actually scheduled live, live function body): not read, by rule.
- Whether any console view outside `operations_health_snapshot_internal` lists pending refunds with zero attempts (F-DBM-15-001 impact).
- Whether the template has `.github/sql-ci/harness.sql` applied. This does not matter for this function, which has no role gate and is service-role only.
