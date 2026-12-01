# DOC-07 findings: incident response runbook

Package file: `docs/INCIDENT_RESPONSE.md` (332 lines), read in full from disk
at the pinned tree, lines 1-332 in one range. The blob equals `ledger.tsv`
(`e32504bce40b`). The package has no code units (`units.tsv` holds no DOC-07
row), so the units file holds a header only.

The file in the current tree (`50a2241`, `auditcur3`) differs from the pinned
file in three hunks: pinned lines 26-30 (the alert watch), 168 (duplicate
payments) and 170-172 (cancelled paid orders and the refund worker). Everything
else is byte-identical. Every finding below says which side it lives on.

Method (PLAN.md 5.1 on every line, 5.8 for documents): every checkable claim
was recorded in `results/notes/claims/DOC-07.md` and checked against code,
other documents, the effective schema dump
(`results/dynamic/effective-schema.sql`) and, for the legal citations, the
published SDAIA texts. Every internal link and every `path:section`
reference was resolved. The runbook was followed on paper step by step.

The local Postgres server was not running when this package was audited
(connection refused on the socket), so nothing was executed against a clone.
No finding depends on execution; the database facts come from the effective
schema dump and the migration sources. This is recorded as "unknown" where it
matters.

No critical or high findings. The two medium findings about payment wording
matter because they are the part of the runbook a responder reaches for during
a money incident.

### F-DOC-07-001 The payment section says card payments are off and any card payment is unexpected; the repository's own newest read says they are on

- Severity: medium
- Aspect: documents, runbook that could mislead an operator
- Where: pinned `docs/INCIDENT_RESPONSE.md:155`; current `docs/INCIDENT_RESPONSE.md:154` (the same sentence)
- Effective: yes
- What is wrong: section 7 opens with "Online payment was **off** on 2026-11-11 (read-only), so until the owner turns it on, any reported card payment is unexpected." The statement is a dated snapshot presented as the rule for triage. The repository's newest record of live state says the switch has since been turned on and real orders are being paid by card. A responder who follows the sentence would treat an ordinary customer card payment as an anomaly (the same section then tells them to escalate "provider movement with no internal record" as SEV-1), and would not look for the legitimate order.
- Evidence: `docs/INCIDENT_RESPONSE.md:154` (current) "Online payment was **off** on 2026-11-11 (read-only), so until the owner turns it on, any reported card payment is unexpected." against `docs/PAYMENTS.md:42` (current) "Updated 2026-11-24, read live about 12:15 UTC (read-only): `app_settings.online_payment_enabled` is `true`, the `payment-refund-worker` cron job is active, and 19 online orders have `payment_status` paid." and `CLAUDE.md:88` (current) "`app_settings.online_payment_enabled` is **TRUE**". The pinned tree still described the switch as off (`CLAUDE.md:86` pinned: "Card payments are still OFF"), so the sentence was current when the pinned tree was cut and became wrong within days.
- How to reproduce or confirm: read the three lines above; settle the live value with the Phase 7 read of `app_settings.online_payment_enabled` (a single boolean, no customer data). Not executed here: live state is out of scope for this package and the local database was down.
- Impact: mis-triage of a real payment complaint during a money incident; wasted SEV-1 escalation, or, worse, a responder dismissing a genuine payment because the runbook says none should exist.
- Confidence: likely. The two documents that say "on" are themselves claims; a Phase 7 read settles it.
- Suggested fix: replace the dated sentence with a rule that does not depend on the switch ("check `online_payment_enabled` before deciding whether a card payment is expected; do not rely on a date in this file"), and keep the dated read as history.
- Live step implied: none (a documentation change).
- Fixed since the pinned commit: no. Current path:line `docs/INCIDENT_RESPONSE.md:154` is unchanged. Effective in the current tree: yes.

### F-DOC-07-002 Three statements in the payment section told responders the opposite of what the code and the owner's decisions said; corrected in the current tree

- Severity: medium
- Aspect: documents, runbook that could mislead an operator
- Where: pinned `docs/INCIDENT_RESPONSE.md:168` ("Nothing alerts on it"), `:170` ("A cancelled paid online order is not refunded automatically ... Refund it by hand in the Moyasar dashboard"), `:172` ("The refund worker ... stays off until the owner re-enables it")
- Effective: no (corrected in the current tree; effective in the pinned tree)
- What is wrong: (a) A duplicate payment raises the critical watchdog incident R15 `DUPLICATE_PAYMENT_RECORDED`, live since 2026-11-17; the pinned text says nothing alerts on it. (b) The owner decided on 2026-11-19 that a cancelled paid card order is refunded automatically; the pinned text tells staff to refund it by hand. Following it once the migration is applied makes the automatic attempt fail against an already-refunded payment and raises a critical R14 `REFUND_FAILED` incident for a refund that was in fact made. (c) The refund job was switched on at 04:47 UTC on 2026-11-19, before the pinned commit was cut, and the pinned text says it stays off.
- Evidence: pinned `docs/INCIDENT_RESPONSE.md:168` "**Nothing alerts on it.**" against `supabase/migrations/20261013…_payment_refund_visibility.sql:46` "R15 DUPLICATE_PAYMENT_RECORDED a second payment for one checkout" and `:710-720` (the rule), and `docs/MIGRATIONS.md:129` (ledger: applied 2026-11-17). Pinned `:170` against `supabase/migrations/20261018…_refund_cancelled_paid_orders.sql:1-6` ("a cancelled paid card order is refunded automatically ... The hand procedure ... is retired from the moment this file is applied") and `docs/OWNER_ACTIONS.md:4943-4948` (pinned) ("DECIDED 2026-11-19: 'do the auto refund'"). Pinned `:172` against pinned `CLAUDE.md:316` ("`payment-refund-worker`, cron job 6) was switched on 2026-11-19 04:47 UTC").
- How to reproduce or confirm: compare the three pinned lines with the cited lines; on a local chain clone, cancel a paid online order and read `order_refunds` (not executed: database down).
- Impact: for (b), a hand refund followed by an automatic one that Moyasar is expected to refuse (per `docs/OWNER_ACTIONS.md:4945-4952`), leaving a critical incident open for a refund that was made. For (a) and (c), a responder looks in the wrong place or believes the money path is idle.
- Confidence: confirmed for the text-versus-code contradictions. Whether `20261018…` was applied at the pinned commit is a live fact: the pinned ledger (`docs/MIGRATIONS.md:1779`) said "NOT APPLIED"; the current `docs/OWNER_ACTIONS.md:5907` says it was found applied by a live read on 2026-11-22.
- Suggested fix: already made in the current tree (`docs/INCIDENT_RESPONSE.md:167-171`). Keep the pairing of the doc edit with the apply in future (see F-DOC-07-003).
- Live step implied: none.
- Fixed since the pinned commit: yes. Current `docs/INCIDENT_RESPONSE.md:167` (R15, "refunded by hand ... as an owner action"), `:169` (automatic refund, "Do not also refund it by hand"), `:171` (worker on, "stopping it is `active := false` there").

### F-DOC-07-003 The runbook and the restore documents now disagree about the refund worker's expected state

- Severity: low
- Aspect: documents, contradiction between two documents
- Where: current `docs/INCIDENT_RESPONSE.md:171`; `docs/BACKUP_RECOVERY.md:136` and `:452`; `docs/ROLLBACK.md:174` (all three in the current tree; the same text in the pinned tree)
- Effective: yes
- What is wrong: the current runbook says the worker is on and tells the responder to re-verify it after a restore "(`BACKUP_RECOVERY.md`)". The document it points to says the worker is "Off until the owner re-enables it ... until then it must stay off" (`BACKUP_RECOVERY.md:136`), and `ROLLBACK.md:174` says "keep `payment-refund-worker` in its expected state: off until the owner re-enables it". Section 5 of `BACKUP_RECOVERY.md` is conditional ("`active = true` is correct only once the restored payment row, its keys and the payment functions are" in place) and so is partly right, but its table row and the rollback checklist are not. In the pinned tree the runbook agreed with them and all three disagreed with `CLAUDE.md:316`; the correction of the runbook moved the disagreement rather than closing it.
- Evidence: `docs/INCIDENT_RESPONSE.md:171` "was switched on 2026-11-19 at 04:47 UTC ... After a restore/rebuild, re-verify it before traffic resumes (`BACKUP_RECOVERY.md`)"; `docs/BACKUP_RECOVERY.md:136` "Off until the owner re-enables it after the Moyasar go-live steps (`OWNER_ACTIONS.md` §47.16); until then it must stay off (§5)"; `docs/ROLLBACK.md:174` as quoted.
- How to reproduce or confirm: open the three lines. The owning packages for the other two files should record the same contradiction.
- Impact: after a restore, a responder following the restore document keeps the refund worker off while the runbook (and the live system before the restore) has it on, so paid-and-cancelled orders sit unrefunded with nothing alerting beyond R14/R18 after attempts; or the reverse, a responder switches it on into a half-restored payment row.
- Confidence: confirmed (text contradiction).
- Suggested fix: one owner for "expected state of the worker" (the owner-actions record) and the other documents point to it rather than restating it.
- Live step implied: none.
- Fixed since the pinned commit: no (the runbook side was changed, the other two were not). Current `docs/BACKUP_RECOVERY.md:136`, `docs/ROLLBACK.md:174` unchanged.

### F-DOC-07-004 The alert-watch section described an unbuilt dispatcher; its heading still does

- Severity: low
- Aspect: documents, stale
- Where: pinned `docs/INCIDENT_RESPONSE.md:24` (heading) and `:26-30`; current `:24` and `:26-29`
- Effective: yes (the heading, in the current tree); no for the body (corrected)
- What is wrong: the pinned body said "A dispatcher is being built ... inert until three separate owner actions land". Two of the three (deploy and scheduler apply) were done on 2026-09-07, and the pinned `CLAUDE.md:1811-1813` already said "Only enabling `external_dispatch_enabled` remains". The current body is accurate. The heading still reads "until dispatch exists, this IS the pager", which is no longer what is true: the dispatcher exists, and the section's own body says the watch is the pager only while the flag stays off.
- Evidence: pinned `docs/INCIDENT_RESPONSE.md:29-30` "inert until three separate owner actions land"; pinned `docs/OPERATIONS_ALERTS_DIGEST.md:23` "`operations-alert-dispatch` is **ACTIVE, version 1** ... deployed 2026-09-07 07:18:43 UTC" and `:24` "pg_cron job ... active". Current `docs/INCIDENT_RESPONSE.md:24` heading.
- How to reproduce or confirm: read the lines.
- Impact: small. The stale body understated the system (it assumed less than existed), which is the safe direction. A reader skimming headings is told something the body then corrects.
- Confidence: confirmed.
- Suggested fix: retitle the section for the condition that makes it the pager ("while alert mail is off"), and have the owner record in `OWNER_ACTIONS.md` whether the flag is on, since this file correctly refuses to guess.
- Live step implied: none for the text. Whether `external_dispatch_enabled` is on is a Phase 7 read.
- Fixed since the pinned commit: partly. Body fixed at current `docs/INCIDENT_RESPONSE.md:26-29`; heading unchanged at `:24`.

### F-DOC-07-005 The people the runbook depends on are not named, including the one whose 72-hour clock the runbook starts

- Severity: medium
- Aspect: documents, runbook that cannot be followed as written
- Where: `docs/INCIDENT_RESPONSE.md:33-41` (alert watchers), `:90-96` (incident roles), `:242-247` (SDAIA notifier and deputy), `:261-268` (what the procedure cannot do); identical in the current tree at `:32-40`, `:89-95`, `:241-246`
- Effective: yes
- What is wrong: every owner table is blank or `_unassigned_`: the alert watchers carry an empty box, the five incident roles are empty, and the breach notifier and deputy are "unassigned". The file says so itself ("Nobody is named above. Until someone is, step 3 has no owner."), which is honest, but it means three procedures (the watch, the first 15 minutes' escalation, and the PDPL notice) have no executor. `GO_LIVE_READINESS.md` A2 records registration as unconfirmed; the e-service in step 3 needs a registration certificate, so the notice cannot be filed through the named route even once a person is named.
- Evidence: `docs/INCIDENT_RESPONSE.md:35-38`, `:92-96`, `:245-246`; `docs/OWNER_ACTIONS.md:231-246` ("OWNER DECISION / LIVE VERIFY" for monitoring and contacts); `docs/OWNER_ACTIONS.md:4011-4020` (register, name the notifier). The customer app, push channel and card payments are described as live (`CLAUDE.md:141`, `docs/PAYMENTS.md:42`).
- How to reproduce or confirm: read the tables.
- Impact: in a breach, the 72 hours (IR Art 24(1)) are spent deciding who files and registering first. In a night-time outage nobody is on the hook; `docs/GO_LIVE_READINESS.md:149` records one admin with one TOTP factor, so the person who can read the console is also a single point of failure.
- Confidence: confirmed (the gap is stated by the document); the severity is a judgement about a live product.
- Suggested fix: owner action only; nothing to change in code. The audit report should carry it as an open owner decision, not a document defect.
- Live step implied: owner decisions (names, registration with SDAIA, an independent monitor).
- Fixed since the pinned commit: no.

### F-DOC-07-006 The "Updated" banner is 2026-08-12 on a file edited through 2026-11-24

- Severity: low
- Aspect: documents, stale date
- Where: `docs/INCIDENT_RESPONSE.md:3` (pinned and current)
- Effective: yes
- What is wrong: the banner reads "**Updated 2026-08-12.**" and then states the monitoring position. The body carries dated edits from 2026-09-03 (section 1b), 2026-11-10 (section 10b), 2026-11-12 (section 7) and, in the current tree, 2026-11-24. A reader using the banner to decide how old the whole file is under-reads it, and the banner's own claim (no independent pager) is the one fact that has not changed.
- Evidence: `docs/INCIDENT_RESPONSE.md:3`, `:26`, `:155` (pinned), `:211-212`; current `:26-29`, `:154`, `:171`.
- How to reproduce or confirm: read the lines.
- Impact: low; the file is internally dated everywhere it matters.
- Confidence: confirmed.
- Suggested fix: drop the single date or replace it with "last reviewed" kept by the document owner.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-07-007 The "one thing that reads it" parenthetical in the online-payment switch step is not exact

- Severity: low
- Aspect: documents, claim against code
- Where: pinned `docs/INCIDENT_RESPONSE.md:157`; current `:156`
- Effective: yes
- What is wrong: the step says the switch "stops new checkout sessions only (`begin_checkout_session` is the one thing that reads it)". The substantive claim holds, and was verified: `payment-initiate` does not read the flag, so a session opened before the switch can still be resumed and paid. But `begin_checkout_session` is not the only server reader: `place_order` reads it too and refuses an `online` payment method when it is off, and both clients read it to hide the option.
- Evidence: `results/dynamic/effective-schema.sql:2491` (`begin_checkout_session`: `if not coalesce(v_settings.online_payment_enabled, false) then raise exception 'Online payment is not available'`) and `:13363` and `:13379-13381` (`place_order`: `v_online_on := coalesce(v_settings.online_payment_enabled, false)` ... `if v_pay_method = 'online' and not v_online_on then raise exception ...`). Search validity: `grep -n "online_payment_enabled" supabase/functions/payment-initiate/index.ts` finds nothing, and the same search over `effective-schema.sql` finds the readers above, so the search can see a reader when one exists. No Edge Function under `supabase/functions` references the flag.
- How to reproduce or confirm: the greps above; on a clone, call `place_order` with `p_payment_method => 'online'` while the flag is false (not executed: database down).
- Impact: negligible for the runbook's purpose (the instruction is right). The sentence invites a reader to believe a second path cannot exist.
- Confidence: confirmed.
- Suggested fix: say "the server refuses to start a new online checkout" instead of naming one function. If the owner wants a stronger stop for already-open sessions, the lever is the payment row's enabled flag, which `payment-initiate` does read (`resolveMoyasarConfig(cfg.enabled, ...)`), and which is an owner action.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-07-008 The runbook has no push-notification or admin-lockout procedure, and the breach section omits Art 24(4)

- Severity: low
- Aspect: documents, missing coverage
- Where: whole file; `docs/INCIDENT_RESPONSE.md:185-187` (lockout), `:210-282` (breach)
- Effective: yes
- What is wrong: (a) Push is an active customer channel whose broadcasts "are immediate and cannot be recalled" (`CLAUDE.md:141` onward, section 7). The runbook's severity table, first 15 minutes and mitigations never mention a wrong broadcast or the push master flag. `grep -in "push\|broadcast" docs/INCIDENT_RESPONSE.md` finds one line, `:191` (the forbidden `db push` command), and nothing about customer push or a broadcast. (b) Section 8 ends "A true lockout recovery requires a separately approved privileged procedure" without saying where it is. `docs/GO_LIVE_READINESS.md:230-231` records that break-glass exists (removing the factor in the Supabase dashboard re-offers enrolment). (c) Section 10b reproduces IR Art 24(1)-(3) and (5) accurately but not Art 24(4): the article "does not prejudice" reports owed to the National Cybersecurity Authority or under other law, so a security incident may carry a second notification duty that the runbook does not mention.
- Evidence: the grep (known positive: it does find `push` at `:191`, so the term works); `docs/INCIDENT_RESPONSE.md:186`; SDAIA Implementing Regulation Art 24(4) read from the published PDF: "The provisions of this article do not prejudice the obligations of the Controller or Processor to submit any report or notification about Personal Data Breaches according to what is issued by the National Cybersecurity Authority or any laws and Regulations applicable in the Kingdom."
- How to reproduce or confirm: the grep; read GO_LIVE_READINESS lines 230-231.
- Impact: a responder to a wrong or abusive broadcast has no written first move; the owner-only levers (turning the master flag off is a section 5 owner action) are not listed.
- Confidence: confirmed that the content is absent; whether a separate push runbook exists elsewhere is not established (no other `docs/` file found by `ls docs | grep -i push` other than `ADMIN_PUSH_NOTIFICATIONS.md`, which covers the staff channel).
- Suggested fix: add a short push section naming the owner-only levers and the fact that sends cannot be recalled; link the break-glass; add the Art 24(4) sentence to section 10b.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-07-009 The mitigation ladder lists a web rollback as a lower rung without saying it is an owner-approval action

- Severity: low
- Aspect: documents, control weaker than documented
- Where: `docs/INCIDENT_RESPONSE.md:121-130` (item 2, rollback), `:284-293` (section 11, "roll back to a known reviewed artifact"); current `:120-129` and `:283-292`
- Effective: yes
- What is wrong: the ladder presents "Revert/rollback to a known reviewed web artifact" as an ordinary mitigation, and only item 4 ("Privileged Production write/deploy/migration") carries the approval warning. `CLAUDE.md` section 5 lists "Vercel Production changes" as needing explicit owner approval, and `docs/ROLLBACK.md:48` includes "Obtain the required explicit owner approval" in the rollback steps. Section 2 of the runbook says generally that many Production actions need approval and asks the owner to decide responders' authority in advance, so the document is not wrong, but the step a responder is most likely to take first reads as pre-authorized.
- Evidence: `docs/INCIDENT_RESPONSE.md:123-128`; `docs/ROLLBACK.md:48`; `CLAUDE.md` section 5 ("Vercel Production changes").
- How to reproduce or confirm: read the three places.
- Impact: low. A responder may roll back without approval and the owner would find out afterwards; the harm is a breach of the project's own change-control rather than a technical fault.
- Confidence: likely (the intended reading of section 2 may be that responders are pre-authorized once the owner fills that table, which is blank; see F-DOC-07-005).
- Suggested fix: add "(owner approval, unless the owner has pre-authorised it in section 2)" to item 2.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-07-010 The alert baseline is a dated live measurement presented as what normal looks like

- Severity: low
- Aspect: documents, claim about live state
- Where: `docs/INCIDENT_RESPONSE.md:67-78` (pinned and current `:66-77`)
- Effective: yes
- What is wrong: "The baseline, measured live 2026-09-03 so a watcher knows what normal looks like. Six alert states exist in total and all six are `recovered`". The rest of the repository has since added alert rules (R14-R18, branch availability, and so on) and about eleven weeks of operation, so the count and the table are history. The three shapes it describes are still real (fingerprints `lazywait:sync_health`, `order_integrity:stranded_orders` and `platform:health` all exist in `20260723…`, `20260810…` and `20260820…`), and the statement that a `lazywait:sync_degraded` warning clears inside the five-minute interval is corroborated by `docs/OPERATIONS_ALERTS_DIGEST.md:223-225`. Nothing in the file tells a watcher the figures are old.
- Evidence: `supabase/migrations/20260810…_stranded_order_alert_and_index.sql:113` (`'fingerprint', 'order_integrity:stranded_orders'`); `supabase/migrations/20260723…_smart_operations_alerts_digest.sql:1170,1201`; `results/dynamic/effective-schema.sql:18068-18091` (status is `open` or `recovered`; severity `warning` or `critical`, so the table's vocabulary is complete).
- How to reproduce or confirm: Phase 7 read of `operations_alert_state` counts by status and fingerprint (aggregates only, per PLAN.md 1 rule 3). Not executed.
- Impact: low; the judging rule in the same section (open and critical, or a warning that survives two checks) does not depend on the baseline.
- Confidence: confirmed that the figure is dated; whether it still holds is a live fact marked for Phase 7.
- Suggested fix: label the table "as of 2026-09-03" and drop the word "normal" from the lead-in.
- Live step implied: none.
- Fixed since the pinned commit: no.
