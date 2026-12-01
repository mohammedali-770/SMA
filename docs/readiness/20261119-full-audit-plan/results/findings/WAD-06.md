# WAD-06 findings: console admin panels (Moyasar readiness, Operations Alerts, Operations Health tests)

Package files (pinned commit `fe53628`): `src/components/admin/MoyasarPaymentPanel.tsx`, `OperationsAlertsPanel.tsx`, `OperationsAlertsPanel.test.tsx`, `OperationsAlertsPanel.states.test.tsx`, `OperationsHealthPanel.test.tsx`.

Current tree (`50a2241`, `auditcur3`): all five files are byte-identical to the pinned tree (`diff` of each pair printed nothing). So every finding below is "Fixed since the pinned commit: no", and "Effective: yes" means the same code runs on the default branch today. I also confirmed that the helper files these panels lean on (`src/lib/moyasarAdminTest.ts`, `src/lib/moyasarWebhookVerification.ts`, `src/lib/operationsAlertsApi.ts`, `supabase/functions/operations-alert-dispatch/index.ts`) were read at the pinned tree; I did not re-diff them in the current tree except where a finding says so.

How things were executed. The component behaviours below were run in jsdom with a scratch vitest config kept outside the repository (`/tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/wad06dyn/wad06.test.tsx`, config `vitest.config.mts` beside it): ten probes, all ten behaved as each finding states. The four existing test files of this package and `MoyasarPaymentPanel.test.tsx` (WAD-05) were also run unchanged against the pinned tree: 4 files, 60 tests, all pass (so the existing suites pass while pinning the behaviours in findings 006 and 009). No database was needed; nothing live was touched. A side effect to disclose: the scratch vitest runs went through a symlink to the worktree's `node_modules`, so Vite's untracked cache may have been written under `node_modules/.vite*` (ignored by git).

## Summary

| ID  | Severity | Title                                                                                                                                                              | Effective today |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------- |
| 001 | medium   | "External delivery ON (email)" and "critical alerts are emailed" rest on one flag; three other gates stay silent                                                   | yes             |
| 002 | medium   | The consequence text for the email switch omits the daily digest, recovery mail, the severity floor and the mail language; Arabic omits a sentence the English has | yes             |
| 003 | low      | Enabling real, unrecallable email is one click with no confirmation                                                                                                | yes             |
| 004 | low      | When the dispatch state is unknown the header still says "no external messages"                                                                                    | yes             |
| 005 | low      | Out-of-order responses overwrite newer filter and digest-language choices                                                                                          | yes             |
| 006 | medium   | A fetched alert timeline is cached for the whole session, Refresh does not renew it, and a failed fetch reads "No events."                                         | yes             |
| 007 | low      | The summary is not refreshed after a settings save, so the "evaluator dormant" banner outlives the change                                                          | yes             |
| 008 | low      | Digest language ignores a console language switch; "Settings saved." survives leaving the section                                                                  | yes             |
| 009 | low      | Empty digest history is always explained as "not enabled in this version"                                                                                          | yes             |
| 010 | low      | Moyasar test checkout: success notice when the popup was blocked, and the URL is never shown                                                                       | yes             |
| 011 | low      | Moyasar test checkout: "Check" still reads the previous invoice after a failed new run                                                                             | yes             |
| 012 | low      | Moyasar panel promises accountants a view-only readiness card; the server refuses them and the card shows a bare error                                             | yes             |
| 013 | low      | English-only accessible name on the email switch; English fragments inside the Arabic Moyasar card                                                                 | yes             |
| 014 | low      | Test gaps: tests that pin limitations, checks that cannot fail, and a header that says a file was left untouched when it was not                                   | yes             |
| 015 | info     | The webhook verification code is read by any staff session; the "nothing else is selected" comment describes a client projection, not a barrier                    | yes             |

No critical or high finding.

### F-WAD-06-001 "External delivery ON (email)" and "critical alerts are emailed" rest on one flag, and three other gates can stop the mail without the panel knowing

- Severity: medium
- Aspect: X08 notifications, X16 observability, correctness (truth of names)
- Where: `src/components/admin/OperationsAlertsPanel.tsx:208-209` (`externalDispatchOn`), `:241-247` (header caption), `:251-260` (pill); server side `supabase/functions/operations-alert-dispatch/index.ts:183-185,188-204,215-217`
- Effective: yes
- What is wrong: the panel derives "email is going out" from `settings.external_dispatch_enabled ?? summary.external_dispatch_enabled`, nothing more. The dispatcher has three further gates that each answer HTTP 200 and leave the queued rows untouched: the stored email provider row disabled (`:188-190`), an SMTP endpoint the allowlist refuses (`:197-204`, "Refusing reads as `disabled` rather than `error` on purpose"), and no admin profile with an address (`:215-217`, "No recipients is NOT an error, and deliberately does NOT claim anything"). The console has no field that reports any of them: `OperationsAlertsSummary` and the settings bundle carry only the three enable flags and two run records (`src/lib/operationsAlertsApi.ts:62-67,310-317`), and the Operations Health "email" card is `source: configuration_only` with state `not_monitored` at best (`supabase/migrations/20261013120000_payment_refund_visibility.sql:1594-1598,1922-1932`, `'source','configuration_only'` at `:1925`). So an administrator who ticks the box sees an info-toned "External delivery ON (email)" and the sentence "critical alerts are emailed" whether or not a single message can leave. A second effect follows from the claim query: `claim_operations_alert_emails` has no age limit on `pending` rows (`supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:644-679`), so rows queued while a gate was shut are all sent, oldest first, 20 per tick, the moment the gate opens, and the panel's caption does not warn of that.
- Evidence: `OperationsAlertsPanel.tsx:208-209` `const externalDispatchOn: boolean | null = settings?.external_dispatch_enabled ?? summary?.external_dispatch_enabled ?? null;`; `:243-244` `'Read-only observability: no auto-remediation, no retries — but external dispatch is ON, and critical alerts are emailed.'`. Dispatcher `index.ts:188-190` `if (!cfg || !cfg.enabled) { return json({ status: 'disabled', reason: 'email provider disabled' }, 200); }` and `:215-217` `if (recipients.length === 0) { return json({ status: 'no_recipients', claimed: 0, sent: 0, failed: 0 }, 200); }`. Search for any console reader of these outcomes: `grep -n "last_dispatch\|dispatch_run\|email_provider\|outbox" src/lib/operationsAlertsApi.ts src/components/admin/OperationsAlertsPanel.tsx src/components/admin/OperationsHealthPanel.tsx` printed nothing (known positive for the search form: `grep -n "external_dispatch" src/components/admin/OperationsAlertsPanel.tsx` prints lines 209, 545 and 548).
- How to reproduce or confirm: read the two files above. To see the panel's side, render `<OperationsAlertsPanel lang="en" />` with `operationsAlerts.summary` resolving `external_dispatch_enabled: true` (as `OperationsAlertsPanel.test.tsx:137-146` does): it prints both claims with no input about the provider. The dispatcher side was read, not executed (it needs SMTP and Vault).
- Impact: the one subsystem whose purpose is to tell a human when something is broken can be configured into silence while its own header says it is on. The failure is quiet by construction (HTTP 200, rows left `pending`). `docs/INCIDENT_RESPONSE.md` §1b's "named watcher" fallback is exactly what an operator would drop once they believe mail is live. The backlog flush adds a second, smaller harm: old "critical" alerts arrive as if current.
- Confidence: confirmed for the panel claim and the dispatcher gates (code read, both quoted). The live state of the email provider row and of the flag is unknown (no live read taken).
- Suggested fix: direction only. Have the summary or settings RPC return a derived "can send" verdict (provider enabled and valid, at least one recipient) and the age of the oldest `pending` email row, show them beside the pill, and word the pill as "switch on" until the verdict says mail can leave. Consider an age cap on claims or a drop of rows older than the alert's own recovery.
- Live step implied: a migration (summary or settings RPC), a console deploy. Both are owner actions under `CLAUDE.md` §5.
- Fixed since the pinned commit: no. Current tree `src/components/admin/OperationsAlertsPanel.tsx:208-209,241-247,251-260` identical.

### F-WAD-06-002 The consequence text for the email switch omits what it also sends, and the Arabic version omits a sentence the English has

- Severity: medium
- Aspect: X08 notifications, X14 i18n, truth of comments and names
- Where: `src/components/admin/OperationsAlertsPanel.tsx:560-564` (caption), `:241-247` (header); server `supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:204-259,375-405,97-122`
- Effective: yes
- What is wrong: the caption says "Critical alerts queue messages that go out within five minutes to every admin's address". The migration emails more than that when the flag is on. (a) Every `recovered` event is admitted by its own switch, not by severity (`:239-244` `(p_event_type = 'recovered' and coalesce(v_s.recovery_notifications_enabled, true))`), and that switch is one of the four checkboxes beside it, labelled only "Recovery notifications". (b) The daily digest is emailed too, "no severity gate" (`:392-394` and `:401`, `'digest:daily:' || … || ':email'`), once a day in the configured language. (c) The severity floor is a stored setting `dispatch_min_severity` that defaults to `critical` and can be widened to `warning` by anyone calling the RPC (`:99,499-507`); (d) so is the mail language, `dispatch_language`, default `'en'` (`:98`). Neither is returned by the settings RPC and neither appears in the console (`grep -rn "dispatch_language\|dispatch_min_severity" src` printed nothing; known positive for the form of search: `grep -n "dispatch_language" supabase/migrations/20260903120000_operations_alert_email_dispatch.sql` prints line 98). So the operator is not told that a day-one digest and recovery mails will arrive, in English, whatever language the console is in, nor that the floor can be changed out from under the sentence. The English caption also says "Switching it back off stops delivery, including of anything already queued" (true: `index.ts:183-185`); the Arabic caption at `:562` says only «أوقف المفتاح لإيقاف الإرسال» ("turn the switch off to stop sending"), so an Arabic-reading admin gets the shorter, less informative promise.
- Evidence: `OperationsAlertsPanel.tsx:563` (EN) `'Careful: turning external dispatch on starts sending real email. Critical alerts queue messages that go out within five minutes to every admin’s address; recipients are derived at send time, so removing someone’s admin role stops their alert mail in the same act. Switching it back off stops delivery, including of anything already queued.'`; `:562` (AR) ends «… أوقف المفتاح لإيقاف الإرسال.» The cron period is real: `supabase/migrations/20260903130000_operations_alert_dispatch_scheduler.sql:233-235` `select cron.schedule(…'*/5 * * * *'`. Recipients are real: `operations_alerts_dispatch_recipients()` selects `profiles` where `role = 'admin'` and a non-blank `email` (`20260903120000…sql:599-612`). So the sentences that are there are true; the omissions are the defect.
- How to reproduce or confirm: read the three server hunks cited. The panel text is static and independent of state.
- Impact: an administrator enabling the switch consents to a narrower thing than what is sent: a daily mail they did not hear about, to every admin, in English. Low money or access risk; a consent-wording defect on a control that sends real mail to people.
- Confidence: confirmed (text and SQL quoted).
- Suggested fix: direction only. List everything the switch emails (critical alerts, recoveries if enabled, the daily digest), state the language and floor, and make the Arabic caption carry the same sentences as the English.
- Live step implied: a console deploy only.
- Fixed since the pinned commit: no. Current `OperationsAlertsPanel.tsx:560-564` identical.

### F-WAD-06-003 Enabling real, unrecallable email is a single click with no confirmation

- Severity: low
- Aspect: destructive and unrecallable actions (PLAN.md §5.6), X08
- Where: `src/components/admin/OperationsAlertsPanel.tsx:539-550` (checkbox), `:173-186` (`saveSettings`), design note `:517-538`
- Effective: yes
- What is wrong: PLAN §5.6 asks for a confirmation that states the true effect on "settings that go live at once". The checkbox calls `saveSettings({ external_dispatch_enabled: e.target.checked })` on the click event. The file argues for this on purpose (`:533-537` "rather than getting a bespoke confirm dialog: an operator who can already turn alert evaluation off can be trusted with this"), and the always-visible caption carries the consequence. The decision is documented, so this is recorded as a weaker control than the repository's own pattern for unrecallable sends (the push broadcast confirm in `PushToolsPanel`, WAD-07), not as an oversight. The next click turns it off, but a message already handed to SMTP cannot be recalled, and (see 001) a disabled-then-enabled cycle flushes a backlog.
- Evidence: `:545-548` `checked={settings.external_dispatch_enabled === true}` … `onChange={(e) => { void saveSettings({ external_dispatch_enabled: e.target.checked }); }}`; the test that pins it: `OperationsAlertsPanel.test.tsx:367-390` clicks once and expects `update` to have been called with `{ external_dispatch_enabled: true }` and nothing in between.
- How to reproduce or confirm: `OperationsAlertsPanel.test.tsx:367-390` (it passes today).
- Impact: an accidental click, or a click by an admin who has not read the caption, starts email to all admins within five minutes. Reversible for the future, not for what was sent.
- Confidence: confirmed.
- Suggested fix: direction only. A one-step confirm for the on-transition only, using the same dialog component the broadcast uses, repeating the list from finding 002.
- Live step implied: a console deploy only.
- Fixed since the pinned commit: no. Current `:539-550` identical.

### F-WAD-06-004 When the dispatch state is unknown, the header still says "no external messages"

- Severity: low
- Aspect: correctness, truth of comments and names
- Where: `src/components/admin/OperationsAlertsPanel.tsx:241-247` against the comment at `:200-203`
- Effective: yes
- What is wrong: the comment says `null` is "a THIRD state, deliberately, not a synonym for false … this is the one pill where claiming 'disabled' while real mail is going out would be actively misleading". The pill honours it (`:253-254` renders the neutral label "External delivery"). The caption two lines above does not: its ternary is `externalDispatchOn === true ? … : …`, so `null` falls into the else branch and prints "Read-only observability: no auto-remediation, no retries, no external messages." `null` happens when the summary request failed and settings have not been opened, which is exactly when a red error notice is also on screen.
- Evidence: `:241` `{externalDispatchOn === true`; `:245-247` `: (isAr ? 'مراقبة للقراءة فقط: … لا رسائل خارجية.' : 'Read-only observability: no auto-remediation, no retries, no external messages.')`. Executed (probe P1): with `operationsAlerts.summary` rejecting `Error('summary down')` and `list` resolving `[]`, the rendered page contains the "summary down" notice, the neutral pill "External delivery", and the sentence "…no external messages." Existing test `OperationsAlertsPanel.test.tsx:155-164` ("fails visibly") checks the placeholders only, not the caption.
- How to reproduce or confirm: the P1 probe in `wad06.test.tsx` (scratch path above).
- Impact: low. An operator whose summary call failed is told the system sends nothing outside; if the flag is on, that is false.
- Confidence: confirmed (executed).
- Suggested fix: direction only. Give `null` its own caption, or drop the "no external messages" clause unless the state is known false.
- Live step implied: a console deploy only.
- Fixed since the pinned commit: no. Current `:241-247` identical.

### F-WAD-06-005 Out-of-order responses overwrite newer filter and digest-language choices

- Severity: low
- Aspect: concurrency and idempotency
- Where: `src/components/admin/OperationsAlertsPanel.tsx:95-120` (`load` and its effect), `:122-139` (`loadDigest` and its effect)
- Effective: yes
- What is wrong: neither fetch carries a sequence number, an abort or a "latest request" check. Each resolves into state unconditionally (`setSummary(s); setAlerts(list);` at `:108-109`; `setPreview(p); setHistory(h);` at `:130-131`). If the response to an earlier filter arrives after the response to a later one, the list shows the earlier filter's rows under the later filter's label; the digest preview likewise shows the earlier language while the other button is pressed. A slow earlier call is ordinary here: the list RPC returns up to 200 rows and the digest preview "renders a full daily summary server-side" (`OperationsAlertsPanel.states.test.tsx:137`).
- Evidence: executed. Probe P2: first `list` call (status `open`) held open, filter changed to `recovered` (fast response shows `RECOVERED_ROW`), then the first call resolved with `OPEN_ROW`: result "selected filter: recovered | OPEN_ROW shown: true | RECOVERED_ROW shown: false". Probe P7: digest EN request held, AR pressed (AR rendered), EN then resolved: "AR pressed: true | SUBJ_en shown: true | SUBJ_ar shown: false".
- How to reproduce or confirm: probes P2 and P7 in `wad06.test.tsx`.
- Impact: low. A filtered alert inbox that displays rows from another filter. The workaround is Refresh. It matters most when an operator filters to "critical" during an incident.
- Confidence: confirmed (executed).
- Suggested fix: direction only. Ignore a response whose request is no longer the latest (a ref counter or an `AbortController`).
- Live step implied: a console deploy only.
- Fixed since the pinned commit: no. Current `:95-139` identical.

### F-WAD-06-006 A fetched alert timeline is cached for the whole session, Refresh does not renew it, and a failed fetch reads "No events."

- Severity: medium
- Aspect: failure visibility, correctness (stale data), tests
- Where: `src/components/admin/OperationsAlertsPanel.tsx:155-171` (`toggleTimeline`), `:95-118` (`load` does not touch `timelines`), `:366` (`events={… timelines[a.id] ?? null}`); tests that pin it: `OperationsAlertsPanel.states.test.tsx:112-120,122-132`
- Effective: yes
- What is wrong: `timelines` is filled once per alert id and read with `if (!timelines[id])`. Nothing ever clears it: not Refresh (`load` resets `summary` and `alerts` only), not a filter change, not a section switch. The page has no polling by design (`:44-54`), so Refresh is the operator's only way to see new events, and for an alert already opened it shows none: reminders, escalations and a recovery stay invisible until the page is reloaded. The failure branch is worse: `catch { setTimelines(prev => ({ ...prev, [id]: [] })) }` stores an empty array, `[]` is truthy, so the cached failure is never retried either, and the row reads "No events." — the file's own rule at `:111` ("Fail visibly — never render a false healthy state") applied to the inbox but not here. `OperationsAlertsPanel.states.test.tsx:112-120` is named "FAILED: reads 'No events.' instead of spinning forever" and asserts exactly that.
- Evidence: `:161` `if (!timelines[id]) {`; `:165-168` `} catch { // Cache an empty array on failure … setTimelines((prev) => ({ ...prev, [id]: [] }));`. Executed (probe P10): open an alert (fetch 1 returns one event), collapse it, press Refresh, make the mock return two events, reopen: fetch count stays 1, the second event is never requested. Existing suite: `states.test.tsx:122-132` asserts "reopening does not refetch" (`toHaveBeenCalledTimes(1)`) with no Refresh in between.
- How to reproduce or confirm: probe P10, or manually: expand an open alert, collapse it, Refresh while the evaluator adds a reminder, expand again.
- Impact: an operator triaging an open critical alert reads an outdated history after pressing the button that says Refresh, or reads "No events." for an alert whose history could not be loaded. Workaround: reload the page. Medium because the console's whole job on this screen is to be believed.
- Confidence: confirmed (executed and quoted).
- Suggested fix: direction only. Drop `timelines` (or the expanded id's entry) on Refresh, do not cache failures, and show a distinct "could not load" line with a retry.
- Live step implied: a console deploy only.
- Fixed since the pinned commit: no. Current `:155-171` and the test lines identical.

### F-WAD-06-007 The summary is not refreshed after a settings save, so the "evaluator dormant" banner outlives the change

- Severity: low
- Aspect: correctness, truth of comments and names
- Where: `src/components/admin/OperationsAlertsPanel.tsx:294-301` (banner), `:173-186` (`saveSettings`), comment `:188-207`
- Effective: yes
- What is wrong: the comment at `:188-207` explains why `settings` takes precedence over `summary` for the dispatch pill: "`saveSettings` refreshes it and nothing refreshes `summary`". The same stale `summary` feeds the banner "The evaluator is not enabled yet (dormant mode). No new alerts are being produced.", which reads `summary.alert_evaluation_enabled`. After an admin ticks "Alert evaluation enabled" and sees "Settings saved.", the inbox section still says no new alerts are being produced until a Refresh or a filter change; `Last evaluation` is likewise untouched. The dispatch pill was fixed (#333) and this sibling was not.
- Evidence: `:294` `{summary && !summary.alert_evaluation_enabled && (` and `:178-180` `const updated = await operationsAlerts.settingsUpdate(patch); setSettings(updated); setSettingsMsg(…)` with no `load()`. Executed (probe P9): summary says evaluation off, admin toggles it in Settings (update resolves `alert_evaluation_enabled: true`), back to the inbox: "dormant banner still shown after enabling evaluation: true".
- How to reproduce or confirm: probe P9.
- Impact: low. A contradictory banner right after the action it describes.
- Confidence: confirmed (executed).
- Suggested fix: direction only. Derive the banner from `settings ?? summary` as the pill does, or reload the summary after a save.
- Live step implied: a console deploy only.
- Fixed since the pinned commit: no. Current `:294-301` identical.

### F-WAD-06-008 Digest language ignores a console language switch, and "Settings saved." survives leaving the section

- Severity: low
- Aspect: correctness, X14 i18n
- Where: `src/components/admin/OperationsAlertsPanel.tsx:84` (`useState<AdminLang>(lang)`), `:92,174-175,471-474` (settings message)
- Effective: yes
- What is wrong: (a) `digestLang` is initialised from `lang` once and never follows it, so after the console language is switched the digest preview stays in the old language and the preview effect refires with it (`digestPreview` calls observed: `["en","en"]` after switching to `ar`). (b) `settingsMsg` is cleared only by the next save or the next failed load; switching to Inbox and back leaves "Settings saved." on screen with the freshly reloaded values, which reads as if a save just happened.
- Evidence: executed. Probe P6: rendered `lang="en"`, opened Daily digest (`SUBJ_en`), rerendered `lang="ar"`: calls `["en","en"]`, `SUBJ_en` still shown, `SUBJ_ar` absent. Probe P8: save, Inbox, Settings again: "stale 'Settings saved.' after re-entry: true".
- How to reproduce or confirm: probes P6 and P8.
- Impact: low; cosmetic and slightly misleading.
- Confidence: confirmed (executed).
- Suggested fix: direction only. Reset `settingsMsg` when the section changes; either follow `lang` for the default digest language or label the digest language as independent.
- Live step implied: a console deploy only.
- Fixed since the pinned commit: no. Current lines identical.

### F-WAD-06-009 Empty digest history is always explained as "not enabled in this version"

- Severity: low
- Aspect: truth of comments and names, tests
- Where: `src/components/admin/OperationsAlertsPanel.tsx:425-430`; test `OperationsAlertsPanel.test.tsx:292-298`
- Effective: yes
- What is wrong: when `history.length === 0` the panel says "No stored digests yet — scheduled generation is not enabled in this version." It ignores `summary.digest_generation_enabled`, which the panel already holds, and the digest cron has existed since `supabase/migrations/20260723120000_activate_operations_alerts_digest_cron.sql`. With generation enabled and the first digest not yet written (or an empty result for any other reason) the sentence is false. Production is recorded as holding stored digests (`CLAUDE.md` §8 cites 108 on 2026-09-09), so today the branch is rarely reached; it becomes reachable on a fresh database. The test is named "explains an empty history truthfully (generation dormant)" and its fixture has `digest_generation_enabled: false` (`makeSummary` default, line 24), so it cannot distinguish the dormant case from the enabled one.
- Evidence: `:428-429` `'لا توجد ملخصات محفوظة بعد — إنشاء الملخص اليومي غير مفعل في هذا الإصدار.' : 'No stored digests yet — scheduled generation is not enabled in this version.'`.
- How to reproduce or confirm: read; mutate the test fixture to `digest_generation_enabled: true` and the assertion on line 297 still passes.
- Impact: low.
- Confidence: confirmed.
- Suggested fix: direction only. Branch the sentence on the flag.
- Live step implied: a console deploy only.
- Fixed since the pinned commit: no. Current `:425-430` identical.

### F-WAD-06-010 Moyasar test checkout: "Opened the sandbox checkout in a new tab" is shown even when the browser blocked the popup, and the URL is never shown

- Severity: low
- Aspect: failure visibility, input handling (URL sink)
- Where: `src/components/admin/MoyasarPaymentPanel.tsx:160-177` (`runTestCheckout`), especially `:166-167`
- Effective: yes
- What is wrong: `window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer')` runs after `await paymentGateway.testCheckout()`, i.e. outside the click's user-activation in browsers that expire it (Safari, Firefox), so a popup blocker can refuse it. The code then shows the success notice unconditionally. The result of `window.open` is not used, and could not be: with the `noopener` feature the call returns `null` in every browser. No fallback link carries the URL, so the administrator cannot complete the sandbox payment, yet is told it opened. The server-supplied URL is also passed without a scheme check (it comes from `payment-test-config`, an admin-gated function, so this is containment, not an open hole).
- Evidence: `:164-167` `if (res.ok && res.checkoutUrl) { setCoInvoiceId(…); window.open(res.checkoutUrl, '_blank', 'noopener,noreferrer'); setCoMsg({ ok: true, text: … 'Opened the sandbox checkout in a new tab. Complete it, then return and check the result.' }); }`. Executed (probe P3): `window.open` stubbed to return `null` (what a blocked or `noopener` call yields): "success notice shown though window.open returned null: true". `MoyasarPaymentPanel.test.tsx:224-250` stubs `window.open` to `null` as well and does not look at the notice. Search control: `grep -n "window.open" src/components/admin/MoyasarPaymentPanel.tsx` prints line 166 (known positive).
- How to reproduce or confirm: probe P3.
- Impact: low. TEST mode only (`canRunMoyasarAdminTestCheckout` refuses live), and the control is the owner's way to check payments end to end.
- Confidence: confirmed that the notice is unconditional; likely that a real Safari blocks it (not run in a browser).
- Suggested fix: direction only. Open a blank tab synchronously on click and navigate it after the response, or render the returned URL as a link beside the notice.
- Live step implied: a console deploy only. No payment-function change; the panel is outside the §6 freeze only as UI, and any fix here must not touch provider behaviour.
- Fixed since the pinned commit: no. Current `MoyasarPaymentPanel.tsx:160-177` identical.

### F-WAD-06-011 Moyasar test checkout: "Check" still reads the previous invoice after a failed new run

- Severity: low
- Aspect: correctness
- Where: `src/components/admin/MoyasarPaymentPanel.tsx:59-62,160-189`
- Effective: yes
- What is wrong: `runTestCheckout` resets `coMsg`, `coResult` and `coErr` at its start (`:161`) but not `coInvoiceId`. If the second run fails (`res.ok` false or the call throws), the notice shows the new failure while `Check` stays enabled and `checkTestResult` reads the invoice of the previous run (`:180-183`), whose status is then displayed under the failure message.
- Evidence: executed (probe P4): first run returns `inv_OLD`, second returns `{ ok: false, message: 'Moyasar refused' }`; afterwards the Check button is enabled and clicking it calls `testCheckoutResult('inv_OLD')`.
- How to reproduce or confirm: probe P4.
- Impact: low; a confusing result on a diagnostic screen.
- Confidence: confirmed (executed).
- Suggested fix: direction only. Clear `coInvoiceId` when a run starts.
- Live step implied: a console deploy only.
- Fixed since the pinned commit: no. Current lines identical.

### F-WAD-06-012 The Moyasar panel promises accountants a view-only readiness card; the server refuses them and the card shows a bare error

- Severity: low
- Aspect: authorization (console), truth of comments and names
- Where: `src/components/admin/MoyasarPaymentPanel.tsx:17-23` (doc: "Accountant = view-only"), `:74-81` (`load`), `:248-249`; mount `src/components/admin/IntegrationsPanel.tsx:77` (`<MoyasarPaymentPanel disabled={isAccountant} />`); server `supabase/functions/payment-test-config/index.ts:62-73` and `supabase/functions/_shared/adminAuth.ts:112`
- Effective: yes
- What is wrong: the panel is mounted for an accountant with `disabled`, which hides the two action blocks. But its first act, `paymentGateway.status()`, calls `payment-test-config`, whose gate is `is_admin()` (role and AAL2) for every action, `status` included. So an accountant gets HTTP 403 `{ error: 'forbidden' }` and the card renders a red blocking notice reading "forbidden" under the heading "Readiness + connection test — secret key never shown". The doc comment's "view-only" is not what happens: nothing is viewable. In the same render the verification-code notice (a staff-RLS read, see 015) does show for the accountant. There is no test of the accountant case for this panel (`MoyasarPaymentPanel.test.tsx` renders only `disabled={false}`; `SettingsPanel.payments.test.tsx:187-194` is about the payment switch, not this card).
- Evidence: `MoyasarPaymentPanel.tsx:77-78` `try { setStatus(await paymentGateway.status()); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }`; `payment-test-config/index.ts:71-73` `const { data: isAdmin, error: adminErr } = await caller.rpc('is_admin'); const gate = decideAdminAuthorization(…); if (!gate.allowed) return json({ error: gate.error, code: gate.code }, gate.status);` and `adminAuth.ts:112` `return { allowed: false, status: 403, error: 'forbidden', code: 'forbidden' };`. Executed (probe P5): `status` rejecting `Error('forbidden')` with `disabled` true renders that text as the blocking notice. The server half is read, not executed.
- How to reproduce or confirm: probe P5; sign in as an accountant (AAL2) and open Settings, Payments.
- Impact: low. No access leak (the server is the barrier, correctly); a misleading card and a comment that says otherwise.
- Confidence: confirmed (both halves quoted).
- Suggested fix: direction only. Do not mount the card for an accountant, or show a plain "Administrators only" line in the user's language.
- Live step implied: a console deploy only.
- Fixed since the pinned commit: no. Current `MoyasarPaymentPanel.tsx:17-23,74-81,248-249` identical.

### F-WAD-06-013 English-only accessible name on the email switch, and English fragments inside the Arabic Moyasar card

- Severity: low
- Aspect: X14 i18n and accessibility
- Where: `src/components/admin/OperationsAlertsPanel.tsx:547` (`aria-label="external dispatch"`); `src/components/admin/MoyasarPaymentPanel.tsx:266-273,130,257-260`
- Effective: yes
- What is wrong: the external-dispatch checkbox sits inside a `<label>` carrying the visible text («الإرسال الخارجي (بريد إلكتروني)» in Arabic), but also has a fixed English `aria-label`, which takes precedence as the accessible name, so a screen-reader user in the Arabic console hears "external dispatch". The attribute exists to serve the tests (`getByLabelText('external dispatch')` at `OperationsAlertsPanel.test.tsx:375,399,413`). In the Moyasar card's Arabic mode the values `invoice` (`:269`), `30m` (`:272`) and the mode words `test`/`live` inside the Arabic sentences (`:130`, `:257-259`) stay English; they are technical tokens, so this is a note for the native read rather than an error. List for the Arabic native read (PLAN §5.5, §6 X14): all Arabic strings in `MoyasarPaymentPanel.tsx:115-153,167-185,195,207-217,241-246,282-346` and in `OperationsAlertsPanel.tsx:112-306,317-341,379-449,491-562` are engineering-drafted; no native review is recorded in the files.
- Evidence: `OperationsAlertsPanel.tsx:543-549` `<input type="checkbox" … aria-label="external dispatch" onChange=…`; the other four switches use no `aria-label` and are named by their label text (`:503-514`).
- How to reproduce or confirm: render with `lang="ar"` and read the accessible name of the fifth checkbox (`getByLabelText('external dispatch')` succeeds, `getByLabelText('الإرسال الخارجي (بريد إلكتروني)')` would not).
- Impact: low.
- Confidence: confirmed for the aria-label; the Arabic copy quality is unknown without a native reader.
- Suggested fix: direction only. Remove the `aria-label` and change the tests to find the control by its visible label.
- Live step implied: a console deploy only.
- Fixed since the pinned commit: no. Current lines identical.

### F-WAD-06-014 Test gaps: tests that pin limitations, a check that cannot fail, and a header that says a file was left untouched when it was not

- Severity: low
- Aspect: X12 tests, truth of comments and names
- Where: `src/components/admin/OperationsAlertsPanel.states.test.tsx:112-120,122-132` and header `:3-8`; `src/components/admin/OperationsAlertsPanel.test.tsx:224-233,292-298,124-126,359-366,417-422`; `src/components/admin/OperationsHealthPanel.test.tsx:55-65`
- Effective: yes
- What is wrong: (a) The header of `states.test.tsx` says `OperationsAlertsPanel.test.tsx` "predates this migration … passes verbatim against the migrated one. It is left untouched on purpose: it is the before/after behavioural contract". The file itself records it was edited afterwards: `:124-126` "The badge used to be hardcoded and this test asserted it 'always' showed", `:359-366` "REGRESSION (#332). This test used to assert the opposite", `:417-422` "The fixture used to be 'external dispatch cannot be enabled in this version'". The claim of an unedited contract is false. (b) Two tests pin behaviour that findings 006 and 009 call defects (a failed timeline reads "No events."; reopening never refetches; empty history always says "not enabled in this version"). The repository's own lesson at `OperationsAlertsPanel.test.tsx:364-366` ("a test that pins a deliberate limitation has to be revisited when the limitation is lifted") applies to them. (c) `OperationsAlertsPanel.test.tsx:224-233` "offers no operational action buttons" loops `queryByText('Acknowledge' | 'Suppress' | 'Retry' | 'Resolve' | 'Send' | 'Dispatch')`; `queryByText` with a string matches the whole text, so a control labelled "Send test email" or "Resend" would not be caught, and the Settings section (where the only real sender lives) is not open. The sibling test at `states.test.tsx:254-261` uses a role query with a regular expression and is the stronger of the two. (d) The title of `OperationsHealthPanel.test.tsx:55` ("without a misleading single '0'") promises more than it asserts: it checks the event count and the Degraded pill, not that the delivery count is distinguishable. (e) Not covered anywhere: the unknown dispatch state in the caption (004), responses out of order (005), a timeline refreshed after Refresh (006), the settings-saved summary banner (007), and any accountant or popup case for the Moyasar card (010-012).
- Evidence: `states.test.tsx:5-8` "it is left untouched on purpose: it is the before/after behavioural contract, and a test you edited to make pass is not evidence of anything." against `OperationsAlertsPanel.test.tsx:359-366`. Reasoning for (c), not mutated: `queryByText('Send')` with the default `exact: true` matches whole strings only, so a control whose text is "Send now" or "Resend" is invisible to the loop. All 60 tests of the four test files plus `MoyasarPaymentPanel.test.tsx` pass on the pinned tree (run reported above).
- How to reproduce or confirm: read the cited lines; the run was `vitest run` with a scratch config (see the preface).
- Impact: low. Tests that cannot fail on their stated risk, and a header that misleads a reader about which file is the frozen contract.
- Confidence: confirmed for (a), (b) and (e); likely for (c) (reasoned, not mutated).
- Suggested fix: direction only. Correct the header, switch the button check to a role query in both files, and add the missing cases alongside the fixes for 004-007.
- Live step implied: none.
- Fixed since the pinned commit: no. Current files identical.

### F-WAD-06-015 The webhook verification code is read by any staff session; the "nothing else is selected" comment describes a client projection, not a barrier

- Severity: info
- Aspect: X01 access control, data (read by role)
- Where: `src/components/admin/MoyasarPaymentPanel.tsx:68-73`; `src/lib/api.ts:693-708`; `supabase/migrations/20260707121300_payments_and_sync.sql:62-66`; `supabase/migrations/20260810142000_staff_mfa_aal2.sql:52-64`
- Effective: yes
- What is wrong: `latestWebhookVerification` selects only `created_at` and `response->>verification_code`, and the comment at `api.ts:693-698` says "only the time and the code are selected, nothing else from the logged request or response". That is a property of this query. The barrier is the policy `integration_sync_logs_staff_read … using (public.is_staff())`, and `is_staff()` is role `admin` or `accountant` with AAL2. So any accountant (and any admin at AAL2) can read every column of every provider's log rows from the API, not just the code. The code itself is a six-digit value that only works inside the Moyasar dashboard of the merchant, for 30 minutes (`docs/integrations/Moyasar_API_Reference.md:457-475`), so its exposure to staff is of little use; the observation is about what else those rows hold, which belongs to the database packages. Recorded so the comment is not read as a guarantee.
- Evidence: `payments_and_sync.sql:65-66` `create policy integration_sync_logs_staff_read on public.integration_sync_logs for select to authenticated using (public.is_staff());`; `staff_mfa_aal2.sql:59-62` `public.current_app_role() in ('admin', 'accountant') and public.jwt_has_aal2()`. I did not read the table's contents (production) and did not check what the local copy holds.
- How to reproduce or confirm: on a local clone of the chain, as an accountant at AAL2, `select request, response from integration_sync_logs`. Not run.
- Impact: none by itself; flagged for X01 and X06.
- Confidence: likely (policy quoted; table contents not examined).
- Suggested fix: direction only. For X01: decide whether accountants should read raw provider request and response columns.
- Live step implied: none for this note.
- Fixed since the pinned commit: no. Current `api.ts` and policy identical (policy unchanged unless a later migration redefines it; none is listed in the pinned tree).
