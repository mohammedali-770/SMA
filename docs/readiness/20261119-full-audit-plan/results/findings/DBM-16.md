# DBM-16 findings

Package: one migration, 1,670 lines, read in full from line 1 to the last from
the pinned working copy:

- `supabase/migrations/20260820160000_branch_availability_health_card.sql`
  (1-300, 300-599, 600-899, 900-1198, 1199-1448, 1449-1670)

Executed on local clones of `sma_chain_template` only; the template was never
modified. `audit_dbm_16_1`: the paired suite
`supabase/tests/branch_availability_health_card_test.sql` against the effective
chain (all nine cases print OK, exit 0, rolled back). `audit_dbm_16_2`: this
file was applied on top of the chain so its three bodies became the stored
ones; the paired suite was re-run against them (all nine cases OK), the
snapshot was called (all ten cards return a state, `branch_availability` is
`idle` with no error code, so every name the new block uses resolves), ACLs
were read and exercised as `anon` and `authenticated`, and four edge probes
were run inside a transaction that was rolled back. Both clones were dropped.

No critical or high findings. No money-path definitions in this file, so no
worked orders apply (recorded in `results/notes/schema-state/DBM-16.md`).

Fingerprints recomputed:

- File md5 with its trailing newline stripped is `655d75ca9189`, matching
  `docs/MIGRATIONS.md:4265` (basis stated at `docs/MIGRATIONS.md:4242-4245`).
- After applying this file on the clone, `md5(prosrc)` of
  `operations_health_snapshot_internal` is `3f2f145ca128` (46,688 chars) and of
  `operations_alerts_derive_pre_stranded` is `19177f263090` (18,002 chars),
  matching the pre-image rows `docs/MIGRATIONS.md:6266-6267` recorded for
  `20260925120000`. `operations_alerts_render_event` is `605c1ada5816` (2,624
  chars); no record states a value for it.

Effective: all three functions are superseded. `operations_health_snapshot_internal`
is effective in `20261016120000`, `operations_alerts_derive_pre_stranded` in
`20260925120000`, `operations_alerts_render_event` in `20261003120000`. Each
finding below says whether its defect survives into the effective definition.

### F-DBM-16-001 The header's "pure insertion" line counts are wrong for two of the three functions

- Severity: low
- Aspect: truth of comments
- Where: `supabase/migrations/20260820160000_branch_availability_health_card.sql:29-32` (header)
- Effective: no (header comment of a superseded file; no code behaviour)
- What is wrong: the header says the snapshot gained "123 lines added, ZERO removed" and the derive function "39 lines added, ZERO removed". The snapshot actually gained 135 lines in four hunks, and the derive function 40 lines plus a changed signature (the one-line `operations_alerts_derive(p_snapshot jsonb, p_settings jsonb)` became the four-line `operations_alerts_derive_pre_stranded(` header, so one line was removed). The render function's "2 lines added" is correct. The substantive claim, that no existing logic line changed, holds.
- Evidence: bodies extracted with an awk range from `create or replace function public.<name>(` to the first `$$;`. `diff` of `20260820150000_sweeper_operations_health.sql` snapshot vs this file: hunks `102a103,122`, `679a700,785`, `802a909,930`, `892a1021,1027`; 0 lines `<`, 135 lines `>`. `diff` of `20260807170000_order_flow_alert_condition.sql` `operations_alerts_derive` vs this file's `operations_alerts_derive_pre_stranded`: `1c1,4` (signature) and `191a195,234` (40 lines). `diff` of the two render bodies: `25a26`, `53a55`.
- How to reproduce or confirm: run the same extraction and `diff` on the pinned tree.
- Impact: a reader relying on the counts to check a later derivation gets a mismatch with no defect behind it. `docs/MIGRATIONS.md:4363` already records the trap this header warns about; the counts do not affect it.
- Confidence: confirmed by diff.
- Suggested fix: none needed in an applied file; if the counts are quoted elsewhere, quote the measured ones.
- Live step implied: none.

### F-DBM-16-002 A benign overlap skip raises a `sweep_failing` warning alert

- Severity: low
- Aspect: correctness, failure
- Where: `supabase/migrations/20260820160000_branch_availability_health_card.sql:865-883` (snapshot, `operations_health_snapshot_internal`), `:1418-1424` (alert arm, `operations_alerts_derive_pre_stranded`)
- Effective: yes. Same test at `20261016120000_refund_retry_backoff.sql:2006`; the sweeper still writes the overlap as `failed` at `20260923120000_branch_variant_availability.sql:399`.
- What is wrong: the sweeper records an advisory-lock overlap as `status = 'failed'` with `safe_error_code = 'overlap_skipped'` and calls it "a benign code" (`20260820111000_branch_availability_sweeper.sql:89-97`). The card tests only `v_ba_latest_status = 'failed'` (`:878`) and ignores the error code, so a skipped run turns the card `degraded` and the alert arm emits `sweep_failing` at warning (`:1423`). The alert means "the sweeper is failing", but nothing failed.
- Evidence: probe on `audit_dbm_16_2` with this file's bodies, rolled back. A `success` row, then a `failed` row with `safe_error_code = 'overlap_skipped'`: `P1 overlap | degraded | sweep_failing | warning`.
- How to reproduce or confirm: on a clone, insert those two ledger rows and read the `branch_availability` card and the `branch_availability:health` condition from `operations_alerts_derive`.
- Impact: small. pg_cron runs at most one instance of a job at a time, so only a second, manual `branch_availability_sweep()` call while a cron run holds the lock produces the row. The next tick clears it. With the evaluator running every five minutes, a responder may get one false warning and its recovery.
- Confidence: confirmed on a clone; pg_cron's no-self-overlap behaviour is from its documentation, not measured here.
- Suggested fix: treat `safe_error_code = 'overlap_skipped'` as not failing, or have the sweeper record overlaps with their own status.
- Live step implied: a follow-up migration redefining the effective snapshot; owner approval to apply (CLAUDE.md §5, §8).

### F-DBM-16-003 Untimed delivery pauses and untimed area disables are counted as active closures, not as untimed ones

- Severity: low
- Aspect: correctness, truth of comments
- Where: `supabase/migrations/20260820160000_branch_availability_health_card.sql:823-841` (counters), `:886-888` (idle test), `:1028-1029` (`untimed_closures`), header `:102-103`
- Effective: yes. `20261016120000_refund_retry_backoff.sql:1959` still counts `where b.delivery_temporarily_closed` with no timer filter, and `:2160` still reports `untimed_closures` from products and options only.
- What is wrong: for products and options the card splits timed (`closed_products`, `closed_options`) from untimed (`untimed_closures`). For branches and areas it does not: `paused_branches` and `disabled_areas` count every pause, timed or not, and `untimed_closures` leaves them out. The header says untimed closures are "reported but never drive state". An untimed delivery pause does drive state: it keeps the card out of `idle` (`:886-888`), while an untimed product closure does not. It is also not reported as untimed.
- Evidence: probe on `audit_dbm_16_2`, rolled back, empty ledger, one branch with `delivery_temporarily_closed = true, delivery_closed_until = null` and nothing else closed: `P2 untimed delivery pause | healthy | 0 | 1` (state, `untimed_closures`, `paused_branches`). The same situation with an untimed product closure reads `idle` (paired suite case "UNTIMED CLOSURES ARE NOT FAULTS").
- How to reproduce or confirm: as above on a clone.
- Impact: operators see `untimed_closures = 0` while a branch is paused indefinitely, and `paused_branches` mixes the admin's untimed decision with timers that should reopen. The state difference is only `idle` against `healthy`, neither of which alerts. The console card (`src/components/admin/view/health/HealthSystemCard.tsx:177-182`) does not render `paused_branches`, `disabled_areas` or `untimed_closures` at all.
- Confidence: confirmed on a clone.
- Suggested fix: count untimed branch pauses and area disables into `untimed_closures` and keep `paused_branches` and `disabled_areas` to timed ones, or rename the fields to say what they count.
- Live step implied: a follow-up migration; owner approval to apply.

### F-DBM-16-004 Two comments still say the automation rollup is "evaluator + digest" after the sweeper joined it

- Severity: low
- Aspect: truth of comments
- Where: `supabase/migrations/20260820160000_branch_availability_health_card.sql:128-129` and `:1116-1119` (`operations_health_snapshot_internal`)
- Effective: yes. Both comments carry forward to `20261016120000_refund_retry_backoff.sql:1180` and `:2247`.
- What is wrong: `v_automation_jobs_state` is the rollup over every non-critical job, and since `20260820150000` that includes `branch-availability-sweep` (`:281`, `false`). Lines 128 and 1116 still describe it as "(evaluator + digest)". The count at `:1046-1051` (`'automation_jobs',3`) is correct, so the file contradicts itself.
- Evidence: `:128` "Rollup over the NON-critical automation crons only (evaluator + digest)."; `:1116` "Non-critical automation crons (evaluator + digest). Always WARNING"; `:281` `('branch-availability-sweep'::text,  'branch_availability'::text,'* * * * *'::text, false, interval '6 minutes')`.
- How to reproduce or confirm: read the lines.
- Impact: a maintainer could conclude a stalled sweeper never raises `OPERATIONS_AUTOMATION_JOBS_*`, when it does.
- Confidence: confirmed by reading.
- Suggested fix: update the comment in the next migration that re-emits the snapshot.
- Live step implied: none on its own.

### F-DBM-16-005 The "more than 30 minutes" stalled threshold fires only at 31 whole minutes

- Severity: info
- Aspect: correctness
- Where: `supabase/migrations/20260820160000_branch_availability_health_card.sql:848` and `:881` (`operations_health_snapshot_internal`), header `:51`, `:70`
- Effective: yes (`20261016120000_refund_retry_backoff.sql:2009` is the same test)
- What is wrong: `v_ba_worst_minutes` is `floor(seconds / 60)`, and the test is `v_ba_worst_minutes > 30`. A restore 30 minutes 30 seconds overdue gives 30 and stays `degraded`; the card becomes `failing` only from 31 minutes. The header says "> 30 min".
- Evidence: probe on `audit_dbm_16_2`, rolled back: `delivery_closed_until = now() - 30 min 30 s` gives `P3 30.5min overdue | degraded | 30 | restores_overdue`; 31 minutes gives `P4 31min overdue | failing | restores_stalled | critical`.
- How to reproduce or confirm: as above.
- Impact: up to one minute's delay in escalation. No action needed beyond knowing it.
- Confidence: confirmed on a clone.
- Suggested fix: none required; compare intervals rather than floored minutes if precision ever matters.
- Live step implied: none.

### F-DBM-16-006 The alert evidence omits `disabled_areas`

- Severity: info
- Aspect: correctness
- Where: `supabase/migrations/20260820160000_branch_availability_health_card.sql:1425-1433` (`operations_alerts_derive_pre_stranded`)
- Effective: yes (`20260925120000_health_card_variant_coverage.sql:1450-1458` adds `closed_sizes` but still not `disabled_areas`)
- What is wrong: the card has four availability axes (`:1024-1027`) and the alert evidence copies three of them (`closed_products`, `closed_options`, `paused_branches`). An alert driven only by an overdue area disable shows zeros on every axis it carries.
- Evidence: `:1429-1431` list the three keys; `disabled_areas` appears nowhere in the arm (`:1396-1434`).
- How to reproduce or confirm: on a clone, disable one area with `disabled_until` ten minutes in the past and read the condition's `safe_evidence`.
- Impact: a responder reading the alert cannot tell what is overdue; the card itself has the count.
- Confidence: confirmed by reading; not probed.
- Suggested fix: add `disabled_areas` to the evidence.
- Live step implied: a follow-up migration; owner approval to apply.

## Checked and found sound

- Gates: all three functions are `revoke all ... from public, anon, authenticated` and granted to `service_role` only (`:1183-1186`, `:1559-1562`, `:1653-1656`). Clone `proacl` reads `{service_role=X/root,root=X/root}` for each; calling the snapshot and the renderer as `anon` and as `authenticated` raises `permission denied`. The grants are identical to the pre-images (`20260820150000:990-993`, `20260807170000:487-490`, `20260810113500:39-42`).
- The snapshot is `SECURITY DEFINER`, `stable`, `search_path = public`; the derive and render functions are invoker (`stable` and `immutable`). No dynamic SQL other than the two fixed `execute` strings (`:238`, `:249`), unchanged from the pre-image.
- The overdue predicates mirror the sweeper exactly (`20260820140000_branch_modifier_availability.sql:325-351`): `is_available = false and snoozed_until is not null`, `delivery_temporarily_closed and delivery_closed_until is not null`, `is_disabled and disabled_until is not null`.
- Latest-run ordering by `id` (the identity primary key, `20260820111000:55`) rather than timestamp is correct, and a `running` row is never visible to another session because the sweeper inserts and finishes it in one transaction.
- Counts only: no branch id or name reaches the card or the evidence (paired suite case "COUNTS ONLY, NO IDENTITY").
- The wrapper `operations_alerts_derive` is not re-emitted; only its comment changes (`:1569-1570`). Paired suite case "STRANDED-ORDER WRAPPER INTACT" passes on this file's bodies.
- The mute override works: `operations_alert_settings_update` validates only that `system_rule_overrides` is an object under a size limit (`20260903120000_operations_alert_email_dispatch.sql:556-563`), so the `branch_availability` key is accepted.
- No `\u` escapes; the Arabic labels are literal UTF-8 and render correctly on the clone.

## Could not verify

- Whether Production ever produced an `overlap_skipped` row: Production was not read.
- pg_cron's no-self-overlap behaviour was taken from its documentation, not measured on this harness.

## Reconciliation

Reconciled by a third reader who re-opened the code for every finding in the pinned tree and in the current tree (`auditcur3`, default-branch tip of 2026-11-24, `50a2241`). Local checks ran on clones of `sma_chain_template` (`audit_dbm_16_rec_*`, all dropped afterwards, the template untouched). The migration file is byte-identical in the current tree (`cmp`), and each of its three functions is superseded there, so every defect below is "Effective: yes" only through the later definitions named in the rows. No critical or high finding exists in this package. Nothing is refuted. One severity changed: F-DBM-16-001 is lowered from low to info.

| id            | made by                                       | outcome                  | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------- | --------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F-DBM-16-001  | both (first 001, second S004 part)            | downgraded (low to info) | Re-diffed the extracted bodies: snapshot `0` removed / `135` added, derive hunks `1c1,4` and `191a195,234` (1 removed, 44 added: a 4-line signature plus the 40-line arm), render `25a26` and `53a55` (+2). The header at `:22-32` says 123 / 39 / "pure insertion". Both readers measured the same numbers; the first reader's "40 lines" is the arm alone and agrees with the second's +44/-1. Severity differs (low against info). Info is right: the first read's own impact is "a mismatch with no defect behind it" and it proposes no fix. File unchanged at the tip.                                                                                                                                                                                 |
| F-DBM-16-002  | first                                         | confirmed                | Sweeper writes the lock overlap as `status = 'failed'` with `safe_error_code = 'overlap_skipped'` (`20260820111000:91-97`, still so at tip `20260923120000:399`); the card tests only `v_ba_ledger_failing := v_ba_latest_status = 'failed'` (`:878`; tip `20261016120000:2006`). Local probe on the effective chain, a success then an overlap row: `degraded`, condition `sweep_failing`, severity `warning`. The watchdog and prune migrations do ignore this code (`20260721170000:684-685`), so this card is the odd one out. The only caller of the sweep is the cron job (grep), so a skip needs a manual call; low stands. Present at the tip.                                                                                                       |
| F-DBM-16-003  | first (same root as second S001, other facet) | confirmed                | `paused_branches` and `disabled_areas` count every pause and disable with no timer test (`:837-841`; tip `20261016120000:1959-1962`) while `untimed_closures` is built from products and options only (`:825`, `:833`). Local probe, empty ledger, one untimed delivery pause: `healthy`, `untimed=0`, `paused=1`. The console block (`HealthSystemCard.tsx:150-185` at the tip) renders none of the three keys. Present at the tip.                                                                                                                                                                                                                                                                                                                         |
| F-DBM-16-004  | first                                         | confirmed                | `:128` and `:1116` say "(evaluator + digest)"; the rollup at `:372-373` is `filter (where not is_critical)` over an allowlist that includes `branch-availability-sweep` (`:281`), and `:1051` counts `'automation_jobs',3`. Same comments at the tip, `20261016120000:1180` and `:2247`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| F-DBM-16-005  | first                                         | confirmed                | `v_ba_worst_minutes` is `max(floor(extract(epoch ...) / 60))` (`:848`) and the test is `> 30` (`:881`). Local probe: 30 min 30 s overdue gives `degraded`, worst 30, `restores_overdue`; 31 min gives `failing`, `restores_stalled`, critical. Same test at the tip (`:2009`). Info stands.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| F-DBM-16-006  | first                                         | confirmed                | The arm's evidence lists `closed_products`, `closed_options`, `paused_branches` (`:1429-1431`) and no `disabled_areas`. Local probe, one area overdue by 10 min: condition `restores_overdue`, evidence keys `closed_options, closed_products, closed_sizes, latest_run_status, overdue_restores, paused_branches, state, worst_overdue_minutes`. The tip's arm (`20260925120000:1452-1459`) adds `closed_sizes` and still not `disabled_areas`. Info stands.                                                                                                                                                                                                                                                                                                |
| F-DBM-16-S001 | second                                        | confirmed                | Product and option counters filter `snoozed_until is not null` (`:824`, `:831`), the idle test reads only those counters plus `paused_branches` and `disabled_areas` (`:886-888`). Local probe, one untimed product closure and no ledger rows: `idle`, `closed_products=0`, `untimed=1`. The console labels `closed_products` "Closed items" and never shows `untimed_closures`. The same logic is at the tip (`20261016120000:1934-1941`, `:2013-2017`). Display only; low stands. It is the other half of F-DBM-16-003: the two together say the card has no single meaning of "closed".                                                                                                                                                                  |
| F-DBM-16-S002 | second                                        | confirmed                | Mutants applied to a clone with this file's bodies, then the paired suite run with `ON_ERROR_STOP=1`: stalled threshold 30 to 25 minutes (exit 0, survives), modifier arm of the overdue union emptied (exit 0), delivery-area arm emptied (exit 0), both `branch_availability` label lines removed from the renderer (exit 0). Control: ledger test replaced with `false` is killed (`a failing ledger run must degrade the card, got healthy`). The suite has no `unavailable` case (grep, no match) and no suite that mentions `operations_alerts_render_event` also mentions `branch_availability`. The suite is byte-identical at the tip. I did not re-run the mutants against the effective definitions; the second read says they survive there too. |
| F-DBM-16-S003 | second                                        | confirmed                | The rollback section (`:1658-1670`) points at `20260820150000` and `20260807170000`. The old snapshot's payment card tests `provider_name = 'tap'` (`:490`) while the tip's tests `'moyasar'` (`20261016120000:1554`), and the current chain's snapshot reports 10 systems, so following the note drops later work silently. The payment-card consequence is read from source, not run. No note against it in `docs/MIGRATIONS.md` at the tip (grep for the version finds only ledger rows). Low stands.                                                                                                                                                                                                                                                     |
| F-DBM-16-S004 | second (merged with 001)                      | confirmed (info)         | Counted under F-DBM-16-001. The extra point, that the file has no verification `do` block, is true by reading: the file's only guard is the separate suite. Info.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| F-DBM-16-S005 | second                                        | confirmed                | `:1602` reads `'إتاحة الأصناف بالفروع'` (items at branches); the subsystem also covers options, sizes, delivery pauses and areas, and the console description says so (`HealthSystemCard.tsx:96-101` at the tip: "timed item, size, option and delivery closures"). Same Arabic at the tip (`20261003120000:1748`, `alertsView.ts:38`). It is a wording judgement with no native read; info stands.                                                                                                                                                                                                                                                                                                                                                              |

Real findings only one reader made: the first read has F-DBM-16-002, 004, 005 and 006, and F-DBM-16-003 from a different side than S001. The second read has S001, S002, S003 and S005. All of them stand under their own ids; none is refuted. The only overlap by finding is 001 and S004, which agree on the numbers and differ by one severity step.

What the disagreements say about the package. The reads do not disagree on any fact; they looked at different things. The first read ran the card through edge probes (overlap, untimed pause, the minute boundary, evidence keys) and found five small defects in what the card reports. The second read asked what the suite would miss and what the file's own notes mislead about, and found four. Both found the same header-count error and the same untimed asymmetry from opposite sides. The common picture is a card that works as designed, with every defect low or info: counters that mean different things (timed against untimed), one benign code treated as a failure, and a suite that would not notice if the modifier arm, the area arm, the 30-minute threshold or the labels were removed. The two readers use "Effective" differently for a defect that survives into a later definition (first read "yes", second read "no" for the same file body); the table above answers it per row from the tip. Not verified: Production behaviour (not read, per the rules) and pg_cron's no-self-overlap guarantee (documentation only).
