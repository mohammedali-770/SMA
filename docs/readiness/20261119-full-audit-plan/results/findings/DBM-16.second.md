# DBM-16 second read: findings

Package DBM-16 is one file, `supabase/migrations/20260820160000_branch_availability_health_card.sql` (1670 lines, blob bd3f18e1df26). It was read in full, lines 1-1670, in four consecutive ranges. This is the independent second read. I did not open or list anything under `results/` except my own two files. One command line named the first reader's coverage path inside a pipe whose output was discarded (`| head -0`); nothing from it was displayed to me.

Scope of the file: it re-emits three functions. `operations_health_snapshot_internal` gains a non-critical `branch_availability` card. `operations_alerts_derive_pre_stranded` gains one alert arm. `operations_alerts_render_event` gains two labels. It writes no table, policy, grant on a table, trigger, cron job or data. All three functions are later redefined (snapshot at `20260925120000`, `20261003120000`, `20261013120000`, `20261016120000`; derive arm at `20260925120000`; renderer at `20261003120000`), so every body in this file is `Effective: no`.

No critical or high finding. Five findings: three low, two info.

What I checked and what held:

- Diffs against the predecessors, recomputed: snapshot against `20260820150000:53-988` is +135 / -0 lines; derive arm against `20260807170000:68-383` is +44 / -1 (the one-line signature became four lines); renderer against `20260807170000:413-485` is +2 / -0.
- Grants: all three functions `revoke all ... from public, anon, authenticated` and grant `service_role` only (lines 1183-1186, 1559-1562, 1653-1656). The snapshot is `security definer` with `set search_path = public`; the other two are invoker. No `net.http`, `cron.schedule`, `execute format`, `vault.` or table DDL in the file. The only `execute` statements are two constant strings (lines 238, 249).
- Name resolution: the new block's tables and columns exist (`branch_availability_runs.id/started_at/status` with check values `running|success|failed` at `20260820111000:54-63`; `snoozed_until`, `is_disabled`, `disabled_until`, `delivery_closed_until` per the sweeper at `20260820140000:284-370`). The cron job name and schedule in the allowlist (`branch-availability-sweep`, `* * * * *`) match `20260820111000:144-148`.
- Behaviour on a clone of the chain template with this file loaded over it: the paired suite `supabase/tests/branch_availability_health_card_test.sql` passes. The real `branch_availability_sweep()` forced to fail by a trigger writes a `failed` ledger row and the card reads `degraded`; a later real success clears it. Breaking a column the block reads yields `unavailable`, SQLSTATE 42703, and the alert arm emits `unavailable` at warning.
- Recorded fingerprints recomputed: `docs/MIGRATIONS.md:4265` records `655d75ca9189` for this file; md5 of the file with its single trailing newline stripped is `655d75ca9189` (matches). `CLAUDE.md:975-976` and `docs/MIGRATIONS.md:6274-6275` record `md5(pg_get_functiondef)` of `aefe82538f13` (snapshot) and `662ee646ea4e` (derive_pre_stranded) as the state before `20260925120000`; loading this file alone into the clone reproduces both exactly (lengths 46871 and 18204).
- Characters: the file has no `\u` escapes (the search was validated on a known positive in `20261005120000_server_input_bounds.sql`), no bidi or zero-width characters, no carriage returns; non-ASCII is em dashes in comments and Arabic letters and spaces in the renderer literals.

## Findings

### F-DBM-16-S001 The card's "closed" counters and its warm-up state ignore untimed closures, so the console reads "Closed items 0" while an item is closed indefinitely

- Severity: low
- Aspect: correctness, truth of names, data
- Where: `supabase/migrations/20260820160000_branch_availability_health_card.sql:823-828` (`closed_products`), `:830-835` (`closed_options`), `:880-890` (`idle` test), header `:48-55`; consumer `src/components/admin/view/health/HealthSystemCard.tsx:150-185` (current tree, the `branch_availability` block). Function `public.operations_health_snapshot_internal`.
- Effective: no for this file's body (superseded at `20260925120000` and later); the identical counting is in the effective definition `supabase/migrations/20261016120000_refund_retry_backoff.sql:1934-1954` and `:2008-2017`.
- What is wrong: `closed_products` and `closed_options` count only closures with `snoozed_until is not null`; closures with a null timer are counted only in `untimed_closures`. The `idle` warm-up test (`:886-888`) looks only at the timed counters plus `paused_branches` and `disabled_areas`, so a database with an indefinitely closed item and no sweep recorded yet reads `idle`, while the header table says `idle` means "nothing closed anywhere AND no run recorded". `paused_branches` and `disabled_areas` count timed and untimed alike, so the five counters use two different meanings of "closed". The console shows `closed_products`, `closed_sizes`, `closed_options` and `overdue_restores` under the labels "Closed items", "Closed sizes", "Closed options", "Overdue restores" and never shows `untimed_closures`.
- Evidence: line 824 `count(*) filter (where p.snoozed_until is not null)` into `v_ba_closed_products`; line 825 `count(*) filter (where p.snoozed_until is null)` into `v_ba_untimed`; line 886-888 `when not v_ba_runs_seen and v_ba_closed_products = 0 and v_ba_closed_options = 0 and v_ba_paused_branches = 0 and v_ba_disabled_areas = 0 then 'idle'`. `grep -rn untimed_closures src` in the current tree finds only `HealthSystemCard.test.tsx:45`. The paired suite's case D (`branch_availability_health_card_test.sql:228-241`) pins `untimed_closures = 1` but never asserts `closed_products`.
- How to reproduce or confirm: on a clone of the chain, with this file's functions loaded: `delete from branch_availability_runs; delete from branch_product_availability;` then insert one row with `is_available=false, snoozed_until=null`, then read the `branch_availability` entry of `operations_health_summary()->'systems'`. Observed: `state = idle`, `untimed_closures = 1`, `closed_products = 0`.
- Impact: display only. No alert is affected (idle and healthy both derive nothing, and untimed closures are by design not faults). An operator sees "Closed items 0" for a menu with an item off indefinitely, and `idle` rather than `healthy` for up to one sweep interval on a new database.
- Confidence: confirmed (probe above).
- Suggested fix: either count all closures in the `closed_*` counters and report the timed subset separately, or relabel the console metrics as timed closures; include untimed closures in the warm-up test.
- Live step implied: a new migration to redefine the snapshot (owner-approved apply, section 5) and, if relabelled, a web deploy.
- Fixed since the pinned commit: no. Same behaviour at `20261016120000_refund_retry_backoff.sql:1934-1954, 2008-2017` and in `src/components/admin/view/health/HealthSystemCard.tsx` at 50a2241.

### F-DBM-16-S002 The paired suite does not guard several branches of the new card, alert arm and labels

- Severity: low
- Aspect: tests
- Where: `supabase/tests/branch_availability_health_card_test.sql` (whole file) against `20260820160000_branch_availability_health_card.sql:231-232` (thresholds), `:854-861` (modifier and area overdue arms), `:1414` (alert states), `:1602` and `:1631` (labels). Function names `operations_health_snapshot_internal`, `operations_alerts_derive_pre_stranded`, `operations_alerts_render_event`.
- Effective: yes for the test file (it is what runs against the effective definitions); the mutants below survive against both this file's bodies and the effective definitions.
- What is wrong: the suite inserts ledger rows by hand and tests four of the five timer sources only partly. Mutants applied to the function and run against the suite:
  - M1 stalled threshold 30 to 25 minutes (`:232`): survives. The suite checks 20 minutes (degraded) and 31 minutes (failing) only, so any threshold from 21 to 30 passes while the header promises "> 30 min".
  - M2 modifier arm of the overdue union made empty (`:855`): survives. Case E closes a modifier inside its timer only.
  - M3 delivery-area arm of the overdue union made empty (`:861`): survives. Case E closes an area inside its timer only.
  - M4 alert arm restricted to `('failing','degraded')` (`:1414`): survives. No case reaches `unavailable`.
  - M5 both `branch_availability` renderer labels removed (`:1602`, `:1631`): survives. No suite in `supabase/tests` renders this subsystem (only `order_flow_alert_condition_test.sql` and `moyasar_only_payments_test.sql` mention the renderer, neither for this subsystem).
  - Controls that are killed: ledger test ignored (M6), grace set to 0 (M7), idle ignoring the ledger (M8).
    M2 and M3 are the defect class the migration exists to fix: a restore that never happens and a card that does not see it.
- Evidence: each mutant was loaded into a fresh clone of the chain template and the suite run with `ON_ERROR_STOP=1`; M1-M5 exit 0, M6-M8 raise (`a failing ledger run must degrade the card, got healthy`, `a 2-minute-late restore is within grace and must be healthy, got degraded`, `a swept, all-open branch must be healthy, got idle`). The same M1-M5 edits applied to the effective definitions (extracted with `pg_get_functiondef` from the template) also survive `branch_availability_health_card_test.sql`, `health_card_variant_coverage_test.sql`, `order_flow_alert_condition_test.sql` and `moyasar_only_payments_test.sql`. A control on the effective snapshot (ledger ignored) is killed.
- How to reproduce or confirm: clone `sma_chain_template`, apply the edited function text, run the suite with `psql -v ON_ERROR_STOP=1 -f`.
- Impact: a regression that blinds the card to modifier or area closures, drops the `unavailable` alert, or removes the human-readable names would pass CI. Customer-visible consequence is the one the header describes: closures that never reopen with no alert.
- Confidence: confirmed.
- Suggested fix: add cases for overdue modifier and area timers on their own, the 30-minute boundary on both sides, the `unavailable` path (rename a column inside a transaction), a render call for `branch_availability` in both languages, and one case that drives the real `branch_availability_sweep()` to failure.
- Live step implied: none (test only).
- Fixed since the pinned commit: no. The test file is byte-identical at 50a2241.

### F-DBM-16-S003 The migration's rollback note, if followed today, silently reverts later changes to the same functions

- Severity: low
- Aspect: truth of comments, documents that mislead
- Where: `supabase/migrations/20260820160000_branch_availability_health_card.sql:1658-1670` (the "Rollback" section).
- Effective: no (a comment in an applied file).
- What is wrong: the note says to re-apply the three original bodies from `20260820150000` and `20260807170000`. Those are no longer the previous definitions: the snapshot was redefined at `20260925120000`, `20261003120000` (payment card moved to Moyasar), `20261013120000` and `20261016120000`; the derive arm at `20260925120000`; the renderer at `20261003120000`.
- Evidence: on a clone of the current chain, `systems` has 10 entries (`lazywait,order_integrity,account_deletion,payment,push,email,otp,order_flow,branch_availability,database_jobs`). After loading the body at `20260820150000:53-988`, it has 9 (no `branch_availability`), with no error. That old body's payment card tests `lower(coalesce(provider_name,'')) = 'tap'` (`20260820150000` body; same text at this file's line 490), whereas the effective body at `20261016120000:1535-1537` requires `moyasar`. Following the note therefore reverts the payment card to Tap semantics as well. The payment-card consequence is read from the two sources, not run with a Moyasar settings row.
- How to reproduce or confirm: as above, local clone only.
- Impact: an operator or agent following the in-file rollback text would remove the card as intended and also revert later changes with no error. `docs/MIGRATIONS.md` already records the same trap for a different rollback (the July body, around line 3830); this file's note was not updated.
- Confidence: confirmed for the card count; likely for the payment-card regression.
- Suggested fix: do not edit the applied file; record in `docs/MIGRATIONS.md` (the ledger row for this file) that the note is superseded, and derive any rollback from the current body.
- Live step implied: none.
- Fixed since the pinned commit: no. The file is byte-identical at 50a2241 and `docs/MIGRATIONS.md` carries no note against this file's rollback section.

### F-DBM-16-S004 Header evidence claims are inexact and nothing in the file asserts them

- Severity: info
- Aspect: truth of comments, tests
- Where: `supabase/migrations/20260820160000_branch_availability_health_card.sql:22-46` (header counts) and the whole file (no verification block).
- Effective: no.
- What is wrong: the header says the snapshot gained "123 lines added, ZERO removed", the derive arm "39 lines added, ZERO removed", and that all three diffs "REPORTED A PURE INSERTION". Measured against the predecessors: snapshot +135 / -0 (hunks at new lines 213-232, 810-895, 1019-1040, 1131-1137); derive +44 / -1 (the signature line is replaced by four lines at 1199-1202, and the arm is 40 lines at 1395-1434); renderer +2 / -0 (lines 1602, 1631). The derive diff is therefore not a pure insertion. The file also contains no `do $$` block that checks what it claims (single overload of each function, the wrapper still present, grants), unlike later migrations in this series; its only guard is the separate suite.
- Evidence: `diff` of the extracted bodies, counted with `grep -c '^<'` and `grep -c '^>'`. `grep -n "do \$" ` finds no block in this file.
- How to reproduce or confirm: extract `20260820150000:53-988` and `20260820160000:111-1181`, diff.
- Impact: none now; the behaviour is as described and the suite passes. It means the header's "diffed, pure insertion" assurance cannot be re-checked from the file and was off by 12 lines and by the signature rewrite.
- Confidence: confirmed.
- Suggested fix: none for an applied file; future migrations that make a "verbatim plus insertions" claim should assert it in a verification block.
- Live step implied: none.
- Fixed since the pinned commit: not applicable (applied file, unchanged).

### F-DBM-16-S005 The Arabic subsystem label names only items

- Severity: info
- Aspect: truth of names
- Where: `supabase/migrations/20260820160000_branch_availability_health_card.sql:1602` (`'إتاحة الأصناف بالفروع'`); effective at `20261003120000_moyasar_only_payments.sql:1748`; same text in `src/components/admin/view/alerts/alertsView.ts:38`.
- Effective: no for this file's body; the same label is in the effective renderer.
- What is wrong: the English label is "Branch Availability"; the Arabic reads as availability of items at branches. The subsystem also covers options, sizes, delivery pauses and delivery areas (this file's header lines 48-55; console description at `HealthSystemCard.tsx:96-101` says so). A `branch_availability` alert about a stalled delivery pause is titled, in Arabic, as an item-availability alert.
- Evidence: the quoted line and the console description.
- How to reproduce or confirm: read the two strings.
- Impact: wording only; the Arabic body still carries the condition code `restores_stalled` or `restores_overdue`. A native reader should confirm whether a broader term is wanted.
- Confidence: likely (wording judgement; I have not had a native read).
- Suggested fix: a broader Arabic label, applied in the renderer and in `alertsView.ts` together.
- Live step implied: a new migration for the renderer plus a web deploy.
- Fixed since the pinned commit: no.
