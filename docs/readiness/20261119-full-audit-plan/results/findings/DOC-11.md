# DOC-11 findings: operations alerts, digest and health center documents

Package files: `docs/OPERATIONS_ALERTS_DIGEST.md` (967 lines),
`docs/OPERATIONS_HEALTH_CENTER.md` (306), `docs/OPERATIONS_HEALTH_CENTER_BASELINE.md`
(45) and `docs/OPERATIONS_HEALTH_CENTER_ROLLBACK.md` (42). All four were read in
full, in consecutive ranges. Blobs equal `ledger.tsv`. The package has no code
units. Lenses: PLAN.md 5.1 and 5.8.

Current tree (50a2241) comparison: the baseline, health center and rollback
documents are byte-identical to the pinned tree. `OPERATIONS_ALERTS_DIGEST.md`
differs in three places only: the delivery-guarantee row (line 84), the
payment-job count note (656-659) and two new paragraphs on sender-field
validation (733-761). Every other finding below is therefore still present in
the current tree, at the current line shown (pinned line + 29 after line 732).

No critical or high findings. Nothing here exposes data or money. The most
consequential are F-DOC-11-003 and F-DOC-11-004: the rollback procedure, as
written, would break the health center and leave a daily job failing.

The SQL snippets in the document were checked statically (column and function
names against the migrations). They were not executed: the local PostgreSQL 16
cluster was down when this package ran (`pg_lsclusters` reported `down`), so
nothing could be cloned from the chain template. That is recorded as unknown,
not as passed.

The claims register is in `results/notes/claims/DOC-11.md`.

### F-DOC-11-001 Digest footer migration is described as "NOT YET APPLIED" but was applied on 2026-09-13

- Severity: low
- Aspect: Documents (5.8 stale claim, contradiction inside one document)
- Where: `docs/OPERATIONS_ALERTS_DIGEST.md:846-858` (heading and the "NOT YET APPLIED" paragraph); contradicted by `:436-444` of the same file
- Effective: yes
- Fixed since the pinned commit: no. Same text at `docs/OPERATIONS_ALERTS_DIGEST.md:875-887` in 50a2241.
- What is wrong: The section "The digest footer — defect recorded 2026-09-13, FIXED 2026-09-15 (unapplied)" says `20260915120000_digest_external_delivery_line.sql` is "Written and validated, NOT YET APPLIED" and "the second outstanding migration alongside the frozen Moyasar file". The ledger records it applied on 2026-09-13 05:46:10 UTC (live version `20260913054610`, row 89). The same document, in "Daily digest" (lines 436-444), already describes the flag-derived footer as current behaviour. The heading's "FIXED 2026-09-15" date is also after the apply date.
- Evidence: `docs/OPERATIONS_ALERTS_DIGEST.md:855-856` "**Written and validated, NOT YET APPLIED** — applying it is an owner action under CLAUDE.md §5, and it is the second outstanding migration". `docs/MIGRATIONS.md:1745` "| 89 | 20260915120000 | digest_external_delivery_line | n/a | 20260913054610 | …" and the CLAUDE.md section 8 table row "APPLIED 2026-09-13 05:46:10 UTC, live version 20260913054610". The migration's own self-verification (`supabase/migrations/20260915120000_digest_external_delivery_line.sql:343-377`) asserts the new footer strings, which the document at 436-439 quotes.
- How to reproduce or confirm: read lines 436-444 and 846-858 of the document side by side, then `docs/MIGRATIONS.md:1745`.
- Impact: An owner or agent reading the digest section believes a migration is still outstanding. CLAUDE.md section 8 makes the outstanding-migration set a safety input ("name the target by version"), so a wrong "outstanding" entry invites a needless apply request or a wrong count.
- Confidence: confirmed (both statements and the ledger row are quoted). The live apply itself is unverifiable here (Phase 7).
- Suggested fix: Mark the section applied, with the live version and date, and keep the "negative search proves nothing" lesson, which is still true.
- Live step implied: none for the document edit.

### F-DOC-11-002 Dispatcher deploy status is stale in the Status block, a table and a "check before turning dispatch on" warning

- Severity: low
- Aspect: Documents (5.8 stale claim, contradiction inside one document)
- Where: `docs/OPERATIONS_ALERTS_DIGEST.md:35-40` (Status amendment), `:23` and `:498` and `:687` ("ACTIVE v1"), `:837-844` ("The deployed dispatcher may predate its own guard")
- Effective: yes
- Fixed since the pinned commit: no for these lines (`:35-40`, `:23`, `:498`, `:687`, `:866-873` unchanged in 50a2241). The 2026-11-18 paragraph at `:701-705` already says both prerequisites were done, so the file contradicts itself.
- What is wrong: The Status block still says two steps come before the flag (set `SMTP_ALLOWED_HOSTS`, redeploy the dispatcher). Lines 701-705 say both were done on 2026-11-18 and that the dispatcher is now v5. Lines 837-844 then say "The only recorded deploy of `operations-alert-dispatch` is v1 … No later deploy is recorded … Either way, redeploy before turning dispatch on." `docs/OWNER_ACTIONS.md` section 46 records that live was v4 (not v1) before 2026-11-18, and v5 after. Three other places label the live function "version 1".
- Evidence: `docs/OPERATIONS_ALERTS_DIGEST.md:701-705` "**Both were done on 2026-11-18.** … `operations-alert-dispatch` was redeployed as v5"; `:837-838` "**The deployed dispatcher may predate its own guard. Check before turning dispatch on.** The only recorded deploy … is v1"; `docs/OWNER_ACTIONS.md:4140-4170` ("Live **v4**, not v1, was what ran before … `operations-alert-dispatch` went v4 → **v5**").
- How to reproduce or confirm: read the three passages in order, then OWNER_ACTIONS section 46.
- Impact: The warning at 837 sits in the section an operator reads before enabling mail. Following it asks for a redundant redeploy (a section 5 action) or leaves the reader unsure whether the guard is live. The Status block at the top of the file is the part most likely to be read alone.
- Confidence: confirmed against the file itself and OWNER_ACTIONS section 46. Which version is live now is unverifiable here (Phase 7).
- Suggested fix: Move the 2026-11-11 amendment and the "may predate its guard" paragraph under a "superseded 2026-11-18" marker and state the current deployed version only with a date.
- Live step implied: none for the document edit.

### F-DOC-11-003 Rollback document names a function signature the snapshot no longer calls and describes a rollback that would drop four months of health cards

- Severity: medium
- Aspect: Documents (5.8 runbook step that cannot work as written)
- Where: `docs/OPERATIONS_HEALTH_CENTER_ROLLBACK.md:18-31` (steps 2 and 4 and the `drop function` block)
- Effective: yes
- Fixed since the pinned commit: no. The file is byte-identical in 50a2241.
- What is wrong: Step 2 says to replace `operations_health_snapshot_internal()` and `operations_alerts_derive()` with definitions that no longer reference `operations_health_overall_state(text, text, text, text)`. Step 4 drops that 4-argument function and `operations_health_summary()`. Since `20260807150000` the snapshot calls the 5-argument overload (`operations_health_overall_state(text, text, text, text, text)`), and both overloads exist. Dropping the 4-argument one removes a function nothing calls and leaves the live 5-argument one. `operations_alerts_derive()` does not reference `operations_health_overall_state` at all. The document also treats the snapshot as the original Health Center plus the alerts engine; the live snapshot was redefined seven more times after `20260723140000` (the last in `20261016120000`), so "restore or replace" has no original to restore.
- Evidence: `docs/OPERATIONS_HEALTH_CENTER_ROLLBACK.md:29-30` `drop function if exists public.operations_health_overall_state(text, text, text, text);`. `supabase/migrations/20260807150000_order_flow_health_card.sql:78` creates the 5-argument overload; `supabase/migrations/20260925120000_health_card_variant_coverage.sql:1181-1187` the snapshot calls it with `v_lazywait_state, v_integrity_state, v_ad_state, v_database_jobs_state, v_of_state`. `grep -n "operations_health_overall_state(" supabase/migrations/*.sql` shows the 4-argument signature is called only by the three snapshots up to `20260723140000` (`20260722100000:789`, `20260723090000:770`, `20260723140000:839-844`, each passing four states); every later snapshot passes five. `operations_alerts_derive` (`20260914120000_platform_rollup_suppression.sql:197-260`) never mentions it.
- How to reproduce or confirm: grep the migrations for `operations_health_overall_state(` and compare the argument lists; read `20260925120000_health_card_variant_coverage.sql:1181`.
- Impact: Someone rolling back by this document drops the wrong overload and still has a snapshot that depends on the right one. If they take step 2 literally and restore the 2026-07-22 body, the Health Center silently loses the order-flow, branch-availability, payment-refund and variant cards, and the platform rollup stops seeing order-flow failures.
- Confidence: likely (static reading of the signatures and bodies; not executed because the local database was down).
- Suggested fix: Replace the procedure with a pointer to a rollback written against the current snapshot, or state that a safe rollback is a new reviewed migration and list the current dependents.
- Live step implied: none for the document edit; any real rollback is a section 5 migration.

### F-DOC-11-004 Alerts rollback plan and "safe disable" block omit a job that would then fail daily, and restore a body that no longer exists

- Severity: medium
- Aspect: Documents (5.8 runbook step that would cause harm if followed today)
- Where: `docs/OPERATIONS_ALERTS_DIGEST.md:880-911` (Rollback plan, steps 2 and 3), `:635-649` (Safe disable block and its "keeps … the three unrelated crons" sentence)
- Effective: yes
- Fixed since the pinned commit: no. Same text at `:909-940` and `:664-678` in 50a2241.
- What is wrong: (a) The plan says to drop the six tables and the alert and digest functions, after unscheduling three crons. `20261001120000_prune_operational_run_history.sql` added a fourth job, `operational-history-prune` (`10 1 * * *`), whose function `prune_operational_run_history` deletes from `public.operations_alert_runs`. A plpgsql body is not dependency-tracked, so dropping the table succeeds and the job then fails every day. That is exactly the failure the plan's own warning ("otherwise the cron jobs keep firing against dropped functions") exists to prevent. (b) Step 3 restores `operations_health_summary()` to its original body from `20260722100000`, which would remove every card added since (see F-DOC-11-003). (c) The "Safe disable" block unschedules two crons and turns two flags off, and the sentence after it promises "disabled external dispatch untouched" and "the three unrelated crons". It does not unschedule `operations-alert-dispatch` or set `external_dispatch_enabled` false, so if dispatch is on, "safe disable" still mails queued alerts every five minutes. The corrected rollback plan below it does include both, so the two blocks disagree. (d) The admin web-push sender reads the Vault secret `operations_alert_dispatch_project_url` (`20260928120000_admin_push_closure_notifications.sql:755`), so any teardown that drops the dispatcher's Vault secrets also breaks the staff-console push channel; the plan does not mention it.
- Evidence: `docs/OPERATIONS_ALERTS_DIGEST.md:903-907` "drops the six `operations_alert*`/`operations_digest*` tables … restores `operations_health_summary()` to its original self-contained body"; `:646-647` "Keeps baseline, alert history, digest history, the three unrelated crons, and disabled external dispatch untouched". `supabase/migrations/20261001120000_prune_operational_run_history.sql:187-192` `where r.started_at < now() - interval '30 days'` … `delete from public.operations_alert_runs r` and `:214-218` `select cron.schedule('operational-history-prune', '10 1 * * *', 'select public.prune_operational_run_history();')`. `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:755` `from vault.decrypted_secrets where name = 'operations_alert_dispatch_project_url'`.
- How to reproduce or confirm: on a clone of the chain template, drop `operations_alert_runs` and call `select public.prune_operational_run_history();`; expect `42P01`. Not run here (database down), so the failure is read from the function body.
- Impact: A teardown that follows the document leaves a failing daily cron, removes the health cards for money and orders, and, run from the "safe disable" block alone, does not stop mail that is already switched on.
- Confidence: likely (the references are quoted; the failure itself was not executed).
- Suggested fix: Add the prune job and the Vault dependency to the plan, replace "restore the original body" with "the current snapshot must be re-derived", and make the safe-disable block set `external_dispatch_enabled` false and unschedule the dispatch job first.
- Live step implied: none for the document edit.

### F-DOC-11-005 Health Center document says the platform state comes only from four critical systems and omits Order Flow

- Severity: low
- Aspect: Documents (5.8 claim about code, contradiction between documents)
- Where: `docs/OPERATIONS_HEALTH_CENTER.md:38-58` ("Authoritative telemetry", "Critical monitored systems"), `:202-207` (state precedence)
- Effective: yes
- Fixed since the pinned commit: no. Byte-identical in 50a2241.
- What is wrong: The text says "The overall platform state is derived only from these critical systems" and lists four (Lazywait, Order Integrity, Account Deletion, Database and Scheduled Jobs). `20260807150000` added a fifth, `order_flow`, to the rollup, and the snapshot marks it critical. `OPERATIONS_ALERTS_DIGEST.md:105-107` lists all five. The Health Center document never mentions Order Flow, the subsystem that measures orders failing to arrive.
- Evidence: `docs/OPERATIONS_HEALTH_CENTER.md:40` "The overall platform state is derived only from these critical systems:"; `supabase/migrations/20260925120000_health_card_variant_coverage.sql:1026-1028` `'id','order_flow', 'critical',true, 'state',v_of_state` and `:1181-1187` (five arguments to `operations_health_overall_state`). `grep -n "order_flow" docs/OPERATIONS_HEALTH_CENTER.md` returns nothing, after confirming the same grep finds `order_flow` in `OPERATIONS_ALERTS_DIGEST.md`.
- How to reproduce or confirm: the two greps above.
- Impact: A reader of the Health Center document will not look at the Order Flow card when the platform reads red, and will not know it can turn the platform failing.
- Confidence: confirmed.
- Suggested fix: Add Order Flow to the list, or say the list is the original four and point to the later cards.
- Live step implied: none.

### F-DOC-11-006 Two documents disagree on how many cron jobs the Scheduled Jobs card covers, and the alerts document is the stale one

- Severity: low
- Aspect: Documents (5.8 contradiction between documents)
- Where: `docs/OPERATIONS_ALERTS_DIGEST.md:595-599` ("all five crons — the three critical application crons plus these two") and `:612-633`; `docs/OPERATIONS_HEALTH_CENTER.md:52-58` (three non-critical crons)
- Effective: yes
- Fixed since the pinned commit: no. Same text at `docs/OPERATIONS_ALERTS_DIGEST.md:595-599` in 50a2241.
- What is wrong: The alerts document says the card covers five crons. The Health Center document, and the snapshot, cover six: the three critical, `operations-alerts-evaluator`, `operations-digest-generator` and `branch-availability-sweep`.
- Evidence: `docs/OPERATIONS_ALERTS_DIGEST.md:597` "card now covers all five crons"; `docs/OPERATIONS_HEALTH_CENTER.md:52-55` "three **non-critical** internal automation crons — `operations-alerts-evaluator`, `operations-digest-generator` and `branch-availability-sweep`"; `supabase/migrations/20260925120000_health_card_variant_coverage.sql:279-284` (six `values` rows) and the effective definition, `supabase/migrations/20261016120000_refund_retry_backoff.sql:1329-1335` (same six).
- How to reproduce or confirm: read the six `expected(...)` rows in the migration.
- Impact: Low. An operator counting jobs on the card against the alerts document will see one more than expected.
- Confidence: confirmed.
- Suggested fix: State the count once, in the Health Center document, and have the alerts document point to it.
- Live step implied: none.

### F-DOC-11-007 The Payment / Moyasar relabel is described as waiting for a migration that was applied on 2026-11-13

- Severity: low
- Aspect: Documents (5.8 stale claim about live state)
- Where: `docs/OPERATIONS_HEALTH_CENTER.md:166-176`; `docs/OPERATIONS_ALERTS_DIGEST.md:358-362`
- Effective: yes
- Fixed since the pinned commit: no. The health center file is identical, and the alerts text is at `:358-362` in 50a2241.
- What is wrong: Both say the database half of the relabel "waits for `20261003120000` to be applied" and, until then, the card's configured test is still Tap's, so against the Moyasar row it reads `not_configured`, and alert emails still say "Payment / Tap". The ledger records `20261003120000_moyasar_only_payments` applied 2026-11-13 17:26:09 UTC (live version `20261113172609`, row 115). The same Health Center document, 40 lines earlier (`:123-129`), relies on `20261013120000` having been applied on 2026-11-17, and that file's own comment says "Since 20261003 the payment card's configured flag mirrors resolveMoyasarConfig" (`supabase/migrations/20261013120000_payment_refund_visibility.sql:2138`). So the document contradicts itself.
- Evidence: `docs/OPERATIONS_HEALTH_CENTER.md:168-173` "The database half waits for `20261003120000` to be applied … Until then: the card's **configured** test is still Tap's"; `docs/MIGRATIONS.md:1771` "| 115 | 20261003120000 | moyasar_only_payments | … | 20261113172609 | … **Applied 2026-11-13 17:26:09 UTC**"; `supabase/migrations/20261003120000_moyasar_only_payments.sql:1778` `when 'payment' then 'Payment / Moyasar'`.
- How to reproduce or confirm: the three quotes above.
- Impact: The document tells an operator the payment card may read `not_configured` and alert mail may say "Tap". After the apply neither is true, so the reader may chase a fault that is not there.
- Confidence: confirmed against the ledger; live state unverifiable here (Phase 7).
- Suggested fix: Replace the "until then" list with a dated statement that the migration is applied and the labels follow Moyasar.
- Live step implied: none.

### F-DOC-11-008 Delivery guarantee stated as "at most once" while the migration, the function and its test say at least once across a crash

- Severity: low
- Aspect: Documents (5.8 claim about code)
- Where: `docs/OPERATIONS_ALERTS_DIGEST.md:84` (the v2 table, "Delivery" row)
- Effective: yes in the pinned tree; no in the current tree
- Fixed since the pinned commit: yes. `docs/OPERATIONS_ALERTS_DIGEST.md:84` in 50a2241 now reads "exactly once in the normal case and at-least-once across a crash, not at-most-once (corrected 2026-11-24 …)".
- What is wrong: The pinned row says "at most once — a per-invocation fencing token on claim". The migration says the opposite and that earlier revisions "claimed 'at most once, not at least once'. That was wrong."
- Evidence: `docs/OPERATIONS_ALERTS_DIGEST.md:84` (pinned) "| Delivery | at most once — a per-invocation fencing token …"; `supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:78-88` "This is EXACTLY-ONCE IN THE NORMAL CASE and AT-LEAST-ONCE ACROSS A CRASH."; `supabase/functions/_shared/alertDispatchWiring.test.ts` describe block "delivery is fenced, and at least once across a crash"; handler header at `supabase/functions/operations-alert-dispatch/index.ts:53` ("This header claimed 'at most once, not at least once' until review corrected") and `:265`.
- How to reproduce or confirm: read the four quotes.
- Impact: A responder told "at most once" would treat a duplicate alert mail after a dispatcher crash as a fault.
- Confidence: confirmed.
- Suggested fix: None needed for the current tree.
- Live step implied: none.

### F-DOC-11-009 `operations_alert_runs` is described as a durable ledger and the runbook says never to delete history, but a daily job prunes it

- Severity: low
- Aspect: Documents (5.8 stale claim), data retention
- Where: `docs/OPERATIONS_ALERTS_DIGEST.md:321` (data model table), `:646-648` ("never delete history rows"), `:629-631` (the ledger queries "remain the way to see" internal outcomes)
- Effective: yes
- Fixed since the pinned commit: no. Same text in 50a2241.
- What is wrong: `20261001120000_prune_operational_run_history` deletes `operations_alert_runs` rows older than 30 days every day at 01:10 UTC, keeping the newest run and newest success per kind. The document never mentions the prune, so "durable ledger of every run" is false beyond 30 days. The prune also did not exist when the 2026-07-23 text was written, so its absence from the document is not an inconsistency by design.
- Evidence: `docs/OPERATIONS_ALERTS_DIGEST.md:321` "Durable ledger of every evaluator/digest run"; `supabase/migrations/20261001120000_prune_operational_run_history.sql:187` `where r.started_at < now() - interval '30 days'` and `:192` `delete from public.operations_alert_runs r`.
- How to reproduce or confirm: read the two lines.
- Impact: Low. An investigator expecting months of evaluator history finds 30 days.
- Confidence: confirmed.
- Suggested fix: Say the run ledger is pruned to 30 days (plus the newest of each kind), and that alert state, events and digests are not.
- Live step implied: none.

### F-DOC-11-010 Test-count claims are out of date or do not match the files

- Severity: low
- Aspect: Documents (5.8 count recomputed from the artifact)
- Where: `docs/OPERATIONS_ALERTS_DIGEST.md:173` ("14 cases"), `:741` ("The 34-case `smtpTarget.test.ts` suite"), `:949` ("35 vitest cases")
- Effective: yes
- Fixed since the pinned commit: no. Same figures at `:173`, `:770` and `:978` in 50a2241.
- What is wrong: (a) `supabase/tests/platform_rollup_suppression_test.sql` has 11 numbered cases and 21 assertions (`raise exception` labels 1a to 11c); no counting rule gives 14. (b) `smtpTarget.test.ts` currently holds 62 cases (19 plain `it(` plus rows from five `it.each` tables: 13, 7, 5, 5, 13). The 34 was true on 2026-09-19 and is presented as a standing fact. The same figure was re-measured at 62 by the DOC-01 auditor. (c) The three alerts frontend suites hold 6, 13 and 19 `it(` call sites, 38 in all, plus a fourth file, `OperationsAlertsPanel.states.test.tsx`, with 20 more that the Deliverables list at `:52-58` omits.
- Evidence: `grep -oE '\b(it|test)\(' src/lib/operationsAlertsCapability.test.ts src/lib/operationsAlertsApi.test.ts src/components/admin/OperationsAlertsPanel.test.tsx src/components/admin/OperationsAlertsPanel.states.test.tsx` returns 6, 13, 19 and 20. `grep -c "raise exception" supabase/tests/platform_rollup_suppression_test.sql` returns 21. `grep -n "it.each" supabase/functions/_shared/smtpTarget.test.ts` returns five tables. These are static counts of call sites, not a vitest run.
- How to reproduce or confirm: the greps above.
- Impact: Low. A reader treating the counts as a floor for regression ("the suite must still have 35 cases") would be misled.
- Confidence: confirmed for the static counts; a vitest run was not made.
- Suggested fix: Drop the numbers or date them.
- Live step implied: none.

### F-DOC-11-011 Dispatch severity floor and language are presented as settings, but the console cannot show or change them

- Severity: low
- Aspect: Documents (5.8 claim about code), operability
- Where: `docs/OPERATIONS_ALERTS_DIGEST.md:81-82` (v2 table), `:252-258` ("a settings change away from lower"), `:534-544` (defaults table, which omits both)
- Effective: yes
- Fixed since the pinned commit: no. Same text in 50a2241.
- What is wrong: `dispatch_min_severity` and `dispatch_language` are accepted by `operations_alert_settings_update` but are not returned by `operations_alert_settings_get` (the safe projection `operations_alert_settings_safe` was not redefined), and no file under `src/` references either name. So the console shows neither value and offers no control for them. "A settings change away" is true only for an admin calling the RPC by hand. The Defaults table lists the other settings but not these two.
- Evidence: `supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:46-47` "`operations_alert_settings_safe()` is NOT redefined here, so `dispatch_language` and `dispatch_min_severity` are settable through the RPC but not returned by it"; `grep -rn "dispatch_min_severity" src` returns nothing, after confirming the same grep finds the name in `supabase/migrations/20260903120000_operations_alert_email_dispatch.sql`.
- How to reproduce or confirm: the grep, and `OperationsAlertsPanel.tsx:497-548` (the toggles it does expose).
- Impact: Low. When mail is enabled, an owner who wants warnings mailed cannot see the current floor in the console and has no button to change it.
- Confidence: confirmed.
- Suggested fix: State that these two are RPC-only, or add them to the settings projection and the panel.
- Live step implied: a projection change would be a migration (section 5).

### F-DOC-11-012 The document says an external-delivery version will fix the "evaluator down cannot self-report" gap; the version shipped and does not, and the dispatcher's cron is not monitored

- Severity: low
- Aspect: Documents (5.8 stale claim), failure visibility
- Where: `docs/OPERATIONS_ALERTS_DIGEST.md:630-633`
- Effective: yes
- Fixed since the pinned commit: no. Same text at `:630-633` in 50a2241.
- What is wrong: The text says an evaluator that is itself down can never self-report, "inherent to v1's internal-only design and is what a future external-delivery version addresses". External delivery now exists, but it only mails alerts the evaluator produced, so a dead evaluator still produces nothing to mail. The health card's cron allowlist has six jobs and does not include `operations-alert-dispatch`, so a dead dispatcher job is also not observed once mail is on.
- Evidence: `docs/OPERATIONS_ALERTS_DIGEST.md:630-633`; `supabase/migrations/20260925120000_health_card_variant_coverage.sql:279-284` (`expected` rows; no `operations-alert-dispatch`). The effective snapshot is `20261016120000_refund_retry_backoff.sql`; `grep -n "operations-alert-dispatch'::text" supabase/migrations/20261016120000_refund_retry_backoff.sql` returns nothing, while the same file's `branch-availability-sweep'::text` row is found at `:1335` (known positive), and the job name itself is found in `supabase/migrations/20260903130000_operations_alert_dispatch_scheduler.sql:234`.
- How to reproduce or confirm: the grep; read the allowlist.
- Impact: Low while mail is off. After the flag goes on, nothing tells an owner that mail has stopped being sent.
- Confidence: confirmed for the allowlist; the effect on operators is likely.
- Suggested fix: Correct the sentence, and decide whether the dispatcher job belongs on the card.
- Live step implied: adding the job to the card would be a migration (section 5).

### F-DOC-11-013 Four small imprecise claims

- Severity: info
- Aspect: Documents (5.8 claims about code)
- Where: `docs/OPERATIONS_HEALTH_CENTER.md:130-133` ("`provider_ref` is written in one place"); `docs/OPERATIONS_ALERTS_DIGEST.md:875-877` ("Both replacement phrasings are lifted from copy already shipping in the admin console"); `:962` ("it authenticates with its own trigger secret" against `:86`, "signs … rather than sending the secret"); `:27-29` and `:35-37` ("the flag is the only thing" then "no longer the only step")
- Effective: yes
- Fixed since the pinned commit: no.
- What is wrong: (a) `provider_ref` is also written by the duplicate-payment insert (`supabase/functions/_shared/moyasarVerify.ts:243`, status `failed`), though `stampPaymentRef` (`:143-150`) is the only writer on an attempt row that stays `initiated`, which is the case the passage is about. (b) The Arabic digest footers match the console strings; the English ones do not ("External delivery is enabled (email)." against "External delivery ON (email)", `OperationsAlertsPanel.tsx:256`). (c) Line 962 says the cron driver authenticates with its trigger secret, while line 86 says it only signs with it. (d) The Status block's first amendment says the flag is "the only thing keeping mail off the wire", and the second amendment immediately says it is not the only step. Each is explained by context, but each reads as a flat contradiction out of context.
- Evidence: the quoted lines.
- How to reproduce or confirm: read the lines.
- Impact: None beyond reader confusion.
- Confidence: confirmed.
- Suggested fix: Tighten the wording when the file is next edited.
- Live step implied: none.
