# DELTA-21: migration, node, operations and order-flow documents corrected by the 2026-11-26 document audit

Slice of the delta audit (pinned commit fe53628 to tip 6220ee3), 11 documents under `docs/`. Every diff was read in full. The current files were read as listed in `DELTA-21.tsv`: the files under 400 lines whole (except the unchanged query listing at the end of the reconciliation note and a few unchanged table rows), the long files at every changed hunk with its context plus the sections each hunk depends on.

Almost every changed statement is a correction of a stale claim, and almost every correction was checked against the code and survived. Verified true: 13 files dated 2026-08-20 and 169 migration files; 106 files under `supabase/tests`; eight `setup-node` steps and none in `change-control.yml`; the hook's detached-HEAD escape text; both overloads of `operations_health_overall_state`, and `operations_alerts_derive` not referencing it; the prune job deleting from `operations_alert_runs` and `order_integrity_runs` (30 days, `10 1 * * *`); the six-job allowlist in the snapshot body; 21 `raise exception` assertions in cases 1 to 11 of `platform_rollup_suppression_test.sql`; the delivery-semantics wording against the migration header; the sender guard in `smtpTarget.ts`; the `stamp_payment_record_ts` trigger; the 11-key `rule_enabled` seed; the 18-key `order_integrity_health_summary()`; the stranded-order cascade; the dropped loyalty constraint; the grants on `orders` and `place_order` on the local chain; and the five-file bundle pin in `restNoSupabaseJs.test.ts`.

Execution: the local chain template was cloned once (the clone is dropped) to call `operations_alert_settings_safe` and `order_integrity_health_summary`; function bodies and grants were read from the template read-only. No suite was run.

No critical or high findings.

### F-DELTA-21-001 The corrected severity-floor note says the settings RPC does not return `dispatch_min_severity` and `dispatch_language`; it returns both

- Severity: low
- Aspect: 5.8 (claim about code), 5.1 item 8
- Where: `docs/OPERATIONS_ALERTS_DIGEST.md:84-85` (the two table rows), `:261-262` ("the console has no control for it"); function `operations_alert_settings_safe` and `operations_alert_settings_get`
- Effective: yes
- What is wrong: the delta writes "RPC-only, corrected 2026-11-26: accepted by `operations_alert_settings_update` but not returned by `operations_alert_settings_get`". `operations_alert_settings_get` returns `settings` built by `operations_alert_settings_safe`, and that function is `select to_jsonb(p) - 'updated_by'`, a projection by exclusion. Every column of the settings row except `updated_by` is returned, so both keys are in the payload. What is true is that no console code reads or writes them, so the console neither shows nor changes them. The migration comment the correction rests on says the safe projection "was not redefined"; the projection did not need redefining, because it was never a list of columns. The earlier finding F-DOC-11-011 made the same claim, so the delta adopted it unchecked.
- Evidence: `select prosrc from pg_proc where proname='operations_alert_settings_safe'` on the template gives `select to_jsonb(p) - 'updated_by';`, and the body of `operations_alert_settings_get` ends `'settings', public.operations_alert_settings_safe(v_settings)`. Calling `public.operations_alert_settings_safe(s)` on the cloned chain returned an object containing `"dispatch_language": "en"` and `"dispatch_min_severity": "critical"`. The name search `grep -rn "dispatch_min_severity" src apps supabase/functions` returns nothing, after the same style of search found `external_dispatch_enabled` in `src/components/admin/OperationsAlertsPanel.tsx`, so the second half of the claim (no console reference) holds.
- How to reproduce or confirm: on a clone of the chain, `select public.operations_alert_settings_safe(s) from public.operations_alert_settings s;` and look for the two keys.
- Impact: an operator reading the document would believe the floor cannot be read back and might build a view or a migration to expose a value that is already exposed. No effect on behaviour.
- Confidence: confirmed on the repository chain. Whether Production has the same projection is unknown (the function is not redefined in any later migration, so it should).
- Suggested fix: say the two values are returned by the settings RPC but not rendered or editable in the console.
- Live step implied: none.

### F-DELTA-21-002 The new R3 cross-reference sends the reader to section 6 for text that sits in section 3

- Severity: low
- Aspect: 5.8 (every internal reference resolves)
- Where: `docs/ORDER_INTEGRITY_WATCHDOG.md:87` (rule 3 row), target `:263`
- Effective: yes
- What is wrong: the delta changed "see §4" to `see "Out of scope for v1" in §6; §4 explains only R11's cutoff`. The paragraph "Out of scope for v1 — provider-side capture reconciliation" is at line 263, inside section 3 (section 3 runs from line 70 to 280, section 4 starts at 281, section 6 at 333). Section 6 does not contain it. The second half (section 4 explains only R11's cutoff) is right.
- Evidence: `grep -n "^## \|Out of scope" docs/ORDER_INTEGRITY_WATCHDOG.md` prints `70:## 3. Rules (18 supported)`, `263:**Out of scope for v1`, `281:## 4. Configuration`, `333:## 6. Execution`.
- How to reproduce or confirm: the grep above.
- Impact: a reader looking for why R3 cannot see provider-side captures opens the wrong section. No harm beyond that.
- Confidence: confirmed.
- Suggested fix: point to the paragraph below the rules table in section 3.
- Live step implied: none.

### F-DELTA-21-003 The new pause comment names the wrong alert for a paused watchdog

- Severity: low
- Aspect: 5.8 (claim about code), operability
- Where: `docs/ORDER_INTEGRITY_WATCHDOG.md:452-455` (the comment before `cron.unschedule('order-integrity-watchdog')`); alert logic in `operations_alerts_derive_pre_stranded`, branch `v_id = 'order_integrity'`
- Effective: yes
- What is wrong: the comment says pausing "raises the critical `order_integrity:incidents` alert". That fingerprint is emitted only when `open_critical_count` or `open_warning_count` is above zero. With the cron unscheduled and no open incident, the summary state is `failing` and the alert emitted is `order_integrity:health` (severity critical). Only when incidents are already open does `order_integrity:incidents` fire. The first half of the comment (pausing turns the health state `failing` and reddens the platform rollup) is correct: `v_state` is `failing` when `not v_cron_active`.
- Evidence: the body of `operations_alerts_derive_pre_stranded` on the template: `if v_crit_ct > 0 or v_warn_ct > 0 then ... 'fingerprint', 'order_integrity:incidents' ... elsif v_state in ('failing', 'configuration_error', 'degraded', 'unavailable') then ... 'fingerprint', 'order_integrity:health'`. The body of `order_integrity_health_summary` has `when (not v_cron_active) or ... then 'failing'`.
- How to reproduce or confirm: read the two function bodies; or on a clone unschedule the job with no incident rows and call the summary and the derive function.
- Impact: an administrator who pauses the watchdog and then looks for the named alert in the inbox will not find it unless incidents are open. The warning itself is useful and right in substance.
- Confidence: confirmed by reading both bodies; the end-to-end alert was not driven.
- Suggested fix: name both fingerprints, `order_integrity:health` when no incident is open and `order_integrity:incidents` when one is.
- Live step implied: none.

### F-DELTA-21-004 The runbook's new Step 0 correction overstates when the SQL suites run, and the banner above it still says 26 suites

- Severity: low
- Aspect: 5.8 (contradictions inside one document; claims about CI)
- Where: `docs/MIGRATION_RUNBOOK_20260801_ADDRESS_DELETE.md:92` ("it runs in CI on every push"), `:17-21` (header banner: "runs all 26 suites", "because it runs on every push")
- Effective: yes
- What is wrong: `.github/workflows/sql-suites.yml` triggers on `push` only for the default branch, and on every pull request; the replay itself (job `suites`) runs only when a `changes` job finds SQL-relevant paths touched, while the always-reporting `gate` job runs every time. So "on every push" is not what runs. The correction also leaves the header banner, ten lines above, saying the workflow "runs all 26 suites" while the correction says the tree holds 106 files. The correction's other claims hold: file 2, `20260707…_profiles.sql`, references `auth.users`; `.github/sql-ci/run.sh` loads `bootstrap.sql`; `supabase/tests` holds 106 files.
- Evidence: `sql-suites.yml` `on: push: branches: [claude/project-build-ie4b56]`, `pull_request:`; comment at the top, "THE FILTER NOW LIVES AT THE JOB LEVEL ... `suites` — the expensive PostGIS replay; runs only when they were". `find supabase/tests -type f | wc -l` prints 106.
- How to reproduce or confirm: read the workflow's `on:` block and its header comment.
- Impact: a reader may believe a change that touches only a non-SQL path replays the chain. It does not, by design.
- Confidence: confirmed.
- Suggested fix: say "on every pull request, and on the default branch, replaying the chain when SQL paths change", and update the banner count.
- Live step implied: none.

### F-DELTA-21-005 A new paragraph on the card-path item-note bound says the migration is applied and, in its last sentence, that it is not

- Severity: low
- Aspect: 5.8 (contradiction inside one document)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:2248-2256`
- Effective: yes
- What is wrong: the new paragraph opens "`20261023…`, applied 2026-11-22" and closes "Until the file is applied, Production still refuses such a note only in finalize." Both cannot hold. The ledger says applied: row 126 of `docs/MIGRATIONS.md` records `payment_records_retention_and_limits` applied 2026-11-22 07:23 UTC, and that migration does create `trg_checkout_sessions_item_note_length` (line 412 of the file). The trigger exists on the local chain. The last sentence is the pre-apply wording left in.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:2248` `(`20261023…`, applied 2026-11-22;` and `:2255-2256` `Until the file is applied, Production still refuses such a note only in finalize.`; `grep -n "^| 126 " docs/MIGRATIONS.md` shows the apply; `select tgname from pg_trigger where tgname='trg_checkout_sessions_item_note_length'` on the template returns the trigger.
- How to reproduce or confirm: the two greps.
- Impact: a reader cannot tell whether card-path item notes are bounded before payment today. Per the ledger they are.
- Confidence: confirmed for the contradiction; Production state is as the ledger says and was not read live.
- Suggested fix: delete the last sentence, or turn it into past tense.
- Live step implied: none.

### F-DELTA-21-006 Several stale statements stand beside corrections the delta made in the same files

- Severity: low
- Aspect: 5.8 (history presented as current; contradictions)
- Where: `docs/OPERATIONS_HEALTH_CENTER.md:171-174`; `docs/MIGRATION_APPLICATION_20260822.md:264-267` (section 8); `docs/ORDER_INTEGRITY_WATCHDOG.md:483-486` (section 10)
- Effective: yes
- What is wrong: three small leftovers. (a) The Health Center payment-card note was corrected to say the database half was applied on 2026-11-13, but the sentence before still reads "On the branch `feat/moyasar-only-20261111` the console labels it **Payment / Moyasar** ... and that reaches the console on merge"; the label is in the tree (`src/components/admin/view/health/HealthSystemCard.tsx:67`). (b) Section 6 of the application record now says the MIGRATIONS.md section 1 follow-up is superseded, but section 8, "Follow-up owed to `docs/MIGRATIONS.md`", still opens "§1 must be updated to reflect this application". (c) The watchdog section 10 correction cites "ledger rows 119 and 121, and `20261013…`" for "the migration and its later redefinitions". Row 119 is the 20261013… file itself, row 121 is `refund_retry_backoff`; the watchdog's own migration is row 43, with later redefinitions in rows 72 and 76.
- Evidence: `grep -n "feat/moyasar-only" docs/OPERATIONS_HEALTH_CENTER.md` gives line 172; `grep -n "1 must be updated" docs/MIGRATION_APPLICATION_20260822.md` gives 266; `grep -n "^| 43 \|^| 72 \|^| 76 \|^| 119 \|^| 121 " docs/MIGRATIONS.md` gives the rows named.
- How to reproduce or confirm: the three greps.
- Impact: low; each is a leftover that a careful reader reconciles from the correction beside it.
- Confidence: confirmed.
- Suggested fix: past tense for (a), a one-word "done" note for (b), the right row numbers for (c).
- Live step implied: none.

### F-DELTA-21-007 Two corrections rest on evidence that is a decision date or dashboard state, not a read from the repository

- Severity: info
- Aspect: 5.8 (claims about live state), evidence standard
- Where: `docs/OPERATIONS_HEALTH_CENTER_BASELINE.md:4` ("is Moyasar since 2026-11-11"); `docs/OTP_AUTOFILL.md:79-86` (WebOTP note citing `supabase/config.toml`)
- Effective: unknown
- What is wrong: (a) 2026-11-11 is the owner's decision date (`docs/PAYMENTS.md:7`). The migrations that switch the provider rows and the card went live on 2026-11-13 (ledger rows 114 and 115), so "is Moyasar since" is the decision, not the live switch. (b) The OTP note says the login code "is generated by Supabase Auth and delivered only over WhatsApp by the Send SMS Hook (`supabase/config.toml`); no SMS is sent". `config.toml` holds only the function entry and a comment about the hook; whether the Auth hook is enabled and whether an SMS provider is configured are dashboard state, and the repository cannot show them. The conclusion (WebOTP cannot receive a WhatsApp code) holds either way, because WebOTP reads SMS and `otpAutofill.ts` passes `['sms']`.
- Evidence: `supabase/config.toml:67-72` is a comment and `[functions.auth-send-sms-whatsapp]`, with no `[auth.hook...]` table; `apps/mobile/src/features/otp/otpAutofill.ts:98` `transport: string[] = ['sms']`.
- How to reproduce or confirm: read the two locations; the live half needs the Auth dashboard.
- Impact: none today.
- Confidence: likely; the Auth hook state would settle (b).
- Suggested fix: say "decided 2026-11-11, live 2026-11-13" and cite the dashboard for the hook.
- Live step implied: none.

## Earlier findings touched

Earlier findings are in `results/findings/`. Status is for this slice's files only; a finding that also names a file outside the slice is marked partly where the other file is untouched.

- F-DMG-02-001 (reconciliation note presented as current): partly. `docs/MIGRATION_RECONCILIATION_20260812.md:3-10` now carries a SUPERSEDED banner and a correct 169-file count. The pointers still call it "latest" in `README.md:196`, `supabase/README.md:199` and `PROJECT_STATUS.md:270`, outside this slice.
- F-DMG-02-002 (fourteen vs thirteen): fixed, `docs/MIGRATION_APPLICATION_20260822.md:124-134`.
- F-DMG-02-003 (base commit lacks the 97th file): partly. The text now says the count cannot be reproduced at `0eeb66d` (96 files, none dated 08-22; both confirmed with `git ls-tree`), but the base is unchanged.
- F-DMG-02-004 (two follow-ups presented as open): fixed for the section 1 follow-up note (`:229`) and the hook lockout (`:273-277`, hook text at `.claude/hooks/protect-default-branch.sh:757,786`); section 8 still opens with the old follow-up (F-DELTA-21-006).
- F-DMG-02-005 (rollback block order): fixed, `docs/MIGRATION_RUNBOOK_20260801_ADDRESS_DELETE.md:387-391`.
- F-DMG-02-006 (Step 0 cannot run, "never executed"): fixed in a note (`:87-95`); the CI wording is imprecise (F-DELTA-21-004).
- F-DMG-02-007 (4.3 expects exact equality): fixed, `:344-346`.
- F-DOC-10-008 (NODE_VERSION overstates, six surfaces, stale line): fixed, `docs/NODE_VERSION.md:5-14,33,40-44,51-55`.
- F-DOC-11-001 (digest footer "NOT YET APPLIED"): fixed, `docs/OPERATIONS_ALERTS_DIGEST.md:900-918`.
- F-DOC-11-002 (dispatcher deploy status): fixed, `:23,37-42,502,706,885-898`.
- F-DOC-11-003 and F-DBM-07-S004 (rollback names the four-argument helper): fixed in `docs/OPERATIONS_HEALTH_CENTER_ROLLBACK.md:8-26`. The helper stays unused by the live snapshot.
- F-DOC-11-004 (rollback plan omits a job): fixed, `docs/OPERATIONS_ALERTS_DIGEST.md:966-978`.
- F-DOC-11-005 (four critical systems): fixed, `docs/OPERATIONS_HEALTH_CENTER.md:38-45`.
- F-DOC-11-006 (cron count): fixed, `docs/OPERATIONS_ALERTS_DIGEST.md:598-604`.
- F-DOC-11-007 (Moyasar relabel waits for apply): fixed in the apply facts, `docs/OPERATIONS_HEALTH_CENTER.md:171-181`; the branch sentence before it is a leftover (F-DELTA-21-006).
- F-DOC-11-008 (at most once): fixed, `docs/OPERATIONS_ALERTS_DIGEST.md:87`, checked against the migration header lines 78-88.
- F-DOC-11-009 (durable ledger, never delete): fixed, `:325,655-660`.
- F-DOC-11-010 (test counts): partly. The 14-case claim became "cases 1 to 11 with 21 assertions" (true); the 35-case and 34-case claims were turned into "recount before quoting".
- F-DOC-11-011 (severity floor and language not visible): partly. The delta adds the note but repeats the finding's wrong half (F-DELTA-21-001).
- F-DOC-11-012 and F-DBM-09-S001 (a dead evaluator cannot self-report): the document is fixed, `:635-645`; the code gap is unchanged.
- F-DOC-13-001, -002, -003, -005, -007, -008 (watchdog: key count, stranded cascade, `confirmed_at`, rollback, R18 job state, change control and retention): fixed, `docs/ORDER_INTEGRITY_WATCHDOG.md:51-62,244-251,358-390,449-475,480-489`; the pause comment names the wrong alert (F-DELTA-21-003).
- F-DOC-13-004 (three small inaccuracies): partly, two corrected (`checkout_sessions`, R14-R18 to R12-R18); the third was not identified.
- F-DOC-13-009, -010, -011, -012, -013 and F-MAU-03-003 (OTP documentation): fixed in the document, `docs/OTP_AUTOFILL.md:13-22,76-124,126-144,153-177`. The app still starts a WebOTP request that never completes; that is code, not this slice.
- F-DOC-12-001 to -017, -020 to -024 (order-flow document): fixed in the places the delta touches (the three `cancelled_refund_*` states at `docs/ORDER_CONFIRMATION_FLOW.md:105-107`, the refund paragraph `:237-253`, the five-file bundle `:1018-1044`, the refund conditions `:1437-1443`, the "does not cover" paragraph `:1517-1537`, the pickup preselection note `:2668-2678`, the closed gaps `:2711-2767`, and others). -020 and -021 are partly fixed (some automatic-retry and `tapVerify` mentions were reworded, the text at `:1899-1906` keeps Tap names under a note).
- F-DOC-12-018, -019, -025, -026, -027, -029: not touched by the delta.
- F-DBM-10-S008 (remediation SQL ends with a statement that fails): fixed in the SQL block, `docs/ORDER_CONFIRMATION_FLOW.md:1776-1786`; the "header points at the wrong section" half was not examined.
- F-DBM-06-005 (`updated_by`/`updated_at` auditing claimed but not maintained): not touched, `docs/ORDER_INTEGRITY_WATCHDOG.md:282-283` unchanged.
- Earlier findings in other files that merely cite these documents (F-DOC-16-011, F-DOC-16-012, F-CFG-01-006, F-SQH-01-007) are outside this slice.

## Not verified

- Every statement about live state: operations-alert-dispatch v5 and v9, `payment-refund-worker` on since 2026-11-19, `external_dispatch_enabled` being false, the live provider, 19 paid online orders, which grants hold live on `orders`. Taken from the repository's own records only.
- Meta's WhatsApp authentication documentation on Android (`docs/OTP_AUTOFILL.md:130-142`): quoted as read on 2026-11-25; not re-read, no network used.
- Whether the Auth Send SMS hook is enabled and whether the approved WhatsApp templates carry the copy-code button: dashboard state.
- The hook's detached-HEAD lockout behaviour was not executed; the document says the same.
- `docs/ORDER_CONFIRMATION_FLOW.md` (2822 lines), `docs/OPERATIONS_ALERTS_DIGEST.md` (1036) and `docs/ORDER_INTEGRITY_WATCHDOG.md` (490) were read at every changed hunk and the sections they lean on, not line by line elsewhere; the unchanged text is covered by the earlier pass. About 40 `path:line` citations in the order-flow document (F-DOC-12-018) were not re-checked.
- The ledger row numbers and dates quoted (rows 43, 72, 76, 89, 111, 115, 117, 119, 121, 123, 126, 129) were read from `docs/MIGRATIONS.md`, not from Production.
