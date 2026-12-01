# DOC-13 findings: order-integrity watchdog and OTP autofill documents

Package files: `docs/ORDER_INTEGRITY_WATCHDOG.md` (457 lines, read 1-457) and
`docs/OTP_AUTOFILL.md` (152 lines, read 1-152). No code units. No critical or
high finding. The watchdog document's rule table, thresholds, alert-outbox
rules, fail-closed behaviour, grants and R18 timing arithmetic all match the
latest function bodies (`supabase/migrations/20261016120000_refund_retry_backoff.sql:449`
and `supabase/migrations/20260810113000_order_integrity_stranded_orders_health.sql:15`);
see `notes/claims/DOC-13.md`. The findings are stale or inaccurate statements,
one admin-feature defect found while checking a documented mechanism (F-006),
and an OTP explainer whose web and Android autofill claims do not fit a
WhatsApp-delivered code. Current tree is `50a2241`: `OTP_AUTOFILL.md` is
byte-identical there; `ORDER_INTEGRITY_WATCHDOG.md` differs at lines 242-243
and 367-376 only. The local database server was not running (connection
refused on the socket), so nothing was executed; every conclusion is from
reading source and is marked accordingly.

### F-DOC-13-001 The health summary is described as a 15-key object; it has 14 keys in its first version and 18 now

- Severity: low
- Aspect: truth of comments and names, documents
- Where: `docs/ORDER_INTEGRITY_WATCHDOG.md:353`; function `order_integrity_health_summary`
- Effective: yes
- What is wrong: the document says the function "returns a 15-key safe object". The first definition builds 14 keys (`generated_at` to `incidents_resolved_last_24h`); the current definition adds four stranded-order keys and returns 18.
- Evidence: `supabase/migrations/20260721170000_order_integrity_watchdog.sql:786-802` lists 14 keys ending `'incidents_resolved_last_24h', v_resolved_24h`. `supabase/migrations/20260810113000_order_integrity_stranded_orders_health.sql:140-165` lists the same 14 then `'stranded_order_count'`, `'stranded_missing_mapping_count'`, `'stranded_dead_letter_count'`, `'oldest_stranded_order_at'`. Count taken by reading and numbering each key.
- How to reproduce or confirm: `sed -n 786,802p` on the first file and `sed -n 140,165p` on the second, count the quoted keys. The local database was unavailable, so `select count(*) from jsonb_object_keys(public.order_integrity_health_summary())` was not run (expected 18).
- Impact: a reader building a client against the "15 keys" is wrong in both directions. No behaviour depends on the number.
- Confidence: confirmed (by source reading; not executed)
- Suggested fix: drop the number, or state 18 and name the four stranded keys.
- Live step implied: none
- Fixed since the pinned commit: no. `docs/ORDER_INTEGRITY_WATCHDOG.md:353` in the current tree still says 15-key, although lines 367-376 there now describe the four stranded keys.

### F-DOC-13-002 The health-state cascade omits the stranded-order condition that can turn the card red with zero open incidents

- Severity: low
- Aspect: truth of comments and names, documents, operations
- Where: `docs/ORDER_INTEGRITY_WATCHDOG.md:353-366` (cascade); function `order_integrity_health_summary`
- Effective: yes
- What is wrong: the cascade lists three causes of `failing` (cron missing, no success in 6 minutes, an unresolved critical incident) and says `healthy` needs "zero unresolved critical and zero unresolved warning incidents". The live function adds a fourth cause, `v_stranded > 0`: any non-cancelled `blocked` or `dead_letter` order other than the `delivery_schema_unconfirmed` gate makes the state `failing` without any incident row.
- Evidence: `supabase/migrations/20260810113000_order_integrity_stranded_orders_health.sql:127-139` `or v_open_crit > 0` / `or v_stranded > 0` / `then 'failing'`. Document `:360-361` "or >= 1 **unresolved** critical incident." with no mention of orders.
- How to reproduce or confirm: read both ranges. The pinned document has no occurrence of the word "stranded".
- Impact: an operator who sees the card red with "Open Critical 0" and follows the document ("failing means a critical incident or a stopped cron") would look in the wrong place. Rule 12 and 13 incidents also cover blocked and dead-letter cash orders, so the two signals overlap, which makes the omission more confusing.
- Confidence: confirmed (by source reading)
- Suggested fix: add the stranded condition to the `failing` bullet and to the `healthy` definition.
- Live step implied: none
- Fixed since the pinned commit: partly. The current document adds a paragraph at `docs/ORDER_INTEGRITY_WATCHDOG.md:367-376` explaining the stranded cause; the cascade bullets at `:356-366` still do not list it.

### F-DOC-13-003 `payment_records.confirmed_at` is called "vestigial, always null"; a trigger stamps it on every paid row

- Severity: low
- Aspect: truth of comments and names, documents, money
- Where: `docs/ORDER_INTEGRITY_WATCHDOG.md:52-54`; trigger `stamp_payment_record_ts`
- Effective: yes
- What is wrong: section 2 says `confirmed_at` is vestigial and always null, so the scanner falls back to `updated_at`. A before-insert-or-update trigger sets `confirmed_at := now()` whenever a row reaches `paid` with it null, and nothing drops the trigger. For paid rows `coalesce(confirmed_at, updated_at)` therefore uses `confirmed_at`.
- Evidence: `supabase/migrations/20260712120000_tap_payments.sql:56` `if new.status = 'paid'   and new.confirmed_at is null then new.confirmed_at := now(); end if;`, trigger created at `:61-64`. A search for `drop trigger.*payment_records` found only `set_payment_records_updated_at` (positive control: the same search finds that name). Readers of the column exist: `supabase/migrations/20261003120000_moyasar_only_payments.sql:561` `order by confirmed_at nulls last`, and `supabase/migrations/20261014120000_export_my_data_payments.sql:444` exports it.
- How to reproduce or confirm: on a clone, insert or update a `payment_records` row to `status='paid'` and select `confirmed_at` (not run here, database unavailable).
- Impact: the capture-age arithmetic in R3 is right either way; the sentence misleads anyone reasoning about the column, including the export function that returns it to customers.
- Confidence: likely (trigger text read; behaviour not executed)
- Suggested fix: say the column is stamped by `stamp_payment_record_ts` and that `coalesce` is a safety net for rows written before the trigger.
- Live step implied: none
- Fixed since the pinned commit: no (`docs/ORDER_INTEGRITY_WATCHDOG.md:53` identical in the current tree).

### F-DOC-13-004 Three small inaccuracies in the scope and configuration text

- Severity: low
- Aspect: truth of comments and names, documents
- Where: `docs/ORDER_INTEGRITY_WATCHDOG.md:19`, `:82`, `:90`, `:281-283`
- Effective: yes
- What is wrong: (a) section 1 says the watchdog reads `checkout_sessions`; the scanner never selects from that table (it only carries `payment_records.checkout_session_id`). (b) R3 and R11 point to "see section 4" for the DB-invariant variant and the legacy cutoff; section 4 explains the cutoff for R11 but nothing about R3, whose explanation is in the "Out of scope for v1" paragraph at `:258-261`. (c) Section 4 says R14-R18 start enabled "without a config row"; R12 and R13 are equally absent from the seed, which holds 11 keys.
- Evidence: (a) `supabase/migrations/20261016120000_refund_retry_backoff.sql:449-1160` contains no `from public.checkout_sessions`; `grep -n "checkout_sessions"` over that span prints nothing, and the same search over the whole file finds the column reference `pr.checkout_session_id` (positive control). (c) `supabase/migrations/20260721170000_order_integrity_watchdog.sql:106-115` seeds 11 rule keys; `supabase/migrations/20260831120000_watchdog_cash_order_coverage.sql` has no `order_integrity_config` insert (grep shows only the three read statements).
- How to reproduce or confirm: the greps above.
- Impact: minor; a reader looks for a read that is not there and for an explanation in the wrong section.
- Confidence: confirmed
- Suggested fix: remove `checkout_sessions` from the read list, repoint the R3 cross-reference, and say "R12-R18".
- Live step implied: none
- Fixed since the pinned commit: no.

### F-DOC-13-005 The rollback section calls the watchdog self-contained, and the pause step omits what pausing does to health

- Severity: low
- Aspect: documents, operations
- Where: `docs/ORDER_INTEGRITY_WATCHDOG.md:428-447` (sections 9 runbook), `:361`
- Effective: yes
- What is wrong: section 9 says dropping the watchdog "cannot affect orders, payments, POS sync, or any business logic", and the migration comment calls the objects "self-contained". That is true for orders, but other objects now read them: `operations_health_snapshot_internal` reads `order_integrity_health_summary()` and `order_integrity_incidents` (the payment card), and `operational-history-prune` deletes from `order_integrity_runs`. The first step, `cron.unschedule('order-integrity-watchdog')`, is described as "Pause scanning (keeps all history)" but by the document's own section 7 a missing or inactive cron makes the health state `failing`, which raises the critical `order_integrity:incidents` alert and reddens the platform rollup.
- Evidence: `supabase/migrations/20261016120000_refund_retry_backoff.sql:1303` `execute 'select public.order_integrity_health_summary()' into v_order_integrity;` inside `exception when others` returning `'unavailable'`; `:1643-1645` `from public.order_integrity_incidents where status <> 'resolved'` (inside the payment card's exception block, `:1670`); `supabase/migrations/20261001120000_prune_operational_run_history.sql:165` `delete from public.order_integrity_runs r`. Document `:355-361` "`failing` - cron missing/inactive".
- How to reproduce or confirm: read the cited lines; on a clone, unschedule the job and call `order_integrity_health_summary()` (expected `failing`; not run).
- Impact: an operator who pauses the scanner to quiet it gets a red card and a critical alert; one who drops it turns two health cards to `unavailable` and breaks the nightly prune. No customer or order effect, so low.
- Confidence: likely (source read, not executed)
- Suggested fix: add one sentence to each runbook step naming the health and alert consequence, and list the dependent functions in the removal step.
- Live step implied: none
- Fixed since the pinned commit: no.

### F-DOC-13-006 An administrator's acknowledgement note is overwritten by the next scan of an incident that is still firing

- Severity: low
- Aspect: correctness, data, tests
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:1018-1034` (scanner update (a), `safe_details = d.safe_details` at `:1032`); `supabase/migrations/20260721170000_order_integrity_watchdog.sql:906-910` (acknowledge writes `ack_note` into `safe_details`); document `:402-407`
- Effective: yes
- What is wrong: `order_integrity_acknowledge_incident` stores the admin's note as `safe_details || {'ack_note': ...}` and leaves the incident `acknowledged`. The scanner, every two minutes, updates each re-detected non-resolved incident with `safe_details = d.safe_details`, replacing the whole object with the freshly built detection details, so the note disappears at the next scan of any incident that is still true. An acknowledgement is by definition made while the incident persists. The document's redaction paragraph describes the note as kept and redacted for non-admins; the redaction is moot once it is gone.
- Evidence: acknowledge: `:906-908` `safe_details = case when p_note is null then safe_details else safe_details || jsonb_build_object('ack_note', left(p_note, 500)) end`. Scanner: `:1018-1034` `update public.order_integrity_incidents i set ... safe_details = d.safe_details, ... from _det d where i.fingerprint = d.fingerprint and i.status <> 'resolved'`. The paired test avoids this: `supabase/tests/order_integrity_watchdog_test.sql:634-636` "the incident is NOT re-detected (safe_details keeps ack_note)", and `:575-585` checks `ack_note` immediately after acknowledging, with no scan between.
- How to reproduce or confirm: on a clone, create an incident for a still-firing rule, call the acknowledge RPC as an admin with a note, call `order_integrity_watchdog()` again, then read `safe_details` (expected: no `ack_note`). Not run, database unavailable. The SQL lives in package DBM; recorded here because the document describes the mechanism.
- Impact: the only free-text record of why an incident was acknowledged is lost within two minutes. `acknowledged_by` and `acknowledged_at` survive, so accountability is intact; the explanation is not.
- Confidence: likely (statement semantics are unambiguous; not executed)
- Suggested fix: carry `ack_note` over in the update (`d.safe_details || coalesce(jsonb_build_object('ack_note', i.safe_details->'ack_note'), '{}')` where present), or store the note in its own column; add a test that scans after acknowledging.
- Live step implied: a migration apply (owner approval, section 5) if fixed.
- Fixed since the pinned commit: no. The current tree's `supabase/migrations/20261016120000_refund_retry_backoff.sql:1032` is unchanged, and no later migration redefines the scanner.

### F-DOC-13-007 The R18 paragraph states the refund job is off "when read on 2026-11-17"; it was switched on two days later

- Severity: low
- Aspect: truth of comments and names, documents
- Where: `docs/ORDER_INTEGRITY_WATCHDOG.md:241-244`
- Effective: no (corrected in the current tree)
- What is wrong: the pinned text says a never-tried refund waits "when the `payment-refund-worker` cron job is off, which it is when read on 2026-11-17", presenting the blind spot as wide. The current document records that the job was switched on 2026-11-19 and read active on 2026-11-24, so the blind spot is narrow. Live state, so not verifiable here.
- Evidence: pinned `docs/ORDER_INTEGRITY_WATCHDOG.md:242-243`; current `docs/ORDER_INTEGRITY_WATCHDOG.md:242-243` "switched on 2026-11-19, read active 2026-11-24".
- How to reproduce or confirm: `diff` of the two document copies.
- Impact: none today; the dated reading was honest when written.
- Confidence: confirmed (the diff); the live job state is unknown to this audit (Phase 7)
- Suggested fix: none needed beyond what the current tree has.
- Live step implied: none
- Fixed since the pinned commit: yes, `docs/ORDER_INTEGRITY_WATCHDOG.md:242-243` (current tree).

### F-DOC-13-008 Present-tense statements that no longer describe the system: change control, retention and "every real order is cash"

- Severity: info
- Aspect: documents
- Where: `docs/ORDER_INTEGRITY_WATCHDOG.md:99`, `:449-457`, `:1-10`
- Effective: yes
- What is wrong: (a) section 10 opens "Repository-only until an owner-approved application"; the migration and its later redefinitions are applied (ledger rows 119 and 121 per `docs/MIGRATIONS.md`). (b) The document never mentions that `order_integrity_runs` is pruned to 30 days by `supabase/migrations/20261001120000_prune_operational_run_history.sql:158-166`, although the 26 313-run figure and "full history" language (`:317-318`) read as if runs were kept. Incidents are not pruned, so the incident history claim holds. (c) The callout heading "every real order is cash" sits above a re-measurement that lists 3 online orders; the numbers are dated, the heading is not.
- Evidence: the cited lines; `docs/MIGRATIONS.md` ledger row for the 1013 payment-visibility migration (applied 2026-11-17) and row 121 (applied 2026-11-18).
- How to reproduce or confirm: read the lines.
- Impact: none beyond a reader's confusion; the document keeps its history on purpose.
- Confidence: confirmed
- Suggested fix: date-stamp the heading, add a retention sentence, change section 10 to describe the current workflow.
- Live step implied: none
- Fixed since the pinned commit: no.

### F-DOC-13-009 The documented web autofill path (WebOTP, "the guaranteed web channel") cannot receive a WhatsApp-delivered code

- Severity: medium
- Aspect: correctness, documents
- Where: `docs/OTP_AUTOFILL.md:77-81`, `:93-94`, `:140-141`; `apps/mobile/src/features/otp/useOtpAutofill.ts:59`; `apps/mobile/src/features/otp/otpAutofill.ts:98`
- Effective: yes
- What is wrong: the document presents WebOTP (`navigator.credentials.get({ otp: { transport: ['sms'] } })`) as the web autofill mechanism and "the guaranteed web channel". WebOTP reads SMS only. The login code is generated by Supabase Auth and delivered only over WhatsApp by the Send SMS Hook; no SMS is sent. So on the web target the WebOTP request waits for a message that never arrives. Web users get paste assist or manual entry, not autofill, and the document's own owner list never says so.
- Evidence: `apps/mobile/src/features/otp/otpAutofill.ts:98` `transport: string[] = ['sms'],`. `supabase/config.toml:67-68` "calls this only to deliver it over WhatsApp". `supabase/functions/auth-send-sms-whatsapp/index.ts` has no SMS provider (search for `twilio|sms provider` found only the hook name and a comment about Supabase's SMS throttle; positive control: the same search finds line 1 `Send SMS Hook`). Document `:140-141` "the programmatic WebOTP path is the guaranteed web channel".
- How to reproduce or confirm: read the three cites. A browser test needs a real WhatsApp send, which this audit may not do; the WebOTP specification limits `transport` to `sms`.
- Impact: low harm (manual entry works) but an owner or reviewer relying on the document would believe web autofill exists; an idle WebOTP request stays pending on supporting browsers while the code step is open.
- Confidence: likely (delivery path read from source; browser behaviour not exercised)
- Suggested fix: state that WebOTP applies only to SMS-delivered codes and is inactive for WhatsApp delivery, or remove the path; list paste assist as the web path.
- Live step implied: none
- Fixed since the pinned commit: no (document and code unchanged in the current tree).

### F-DOC-13-010 The owner follow-ups point at the wrong Android mechanism and a template step that may already be done

- Severity: medium
- Aspect: documents, operations
- Where: `docs/OTP_AUTOFILL.md:112-127` (owner items 1 and 2)
- Effective: yes
- What is wrong: item 2 asks for Android "SMS Retriever" setup and a native module such as `react-native-otp-verify`. Meta's documentation for WhatsApp authentication templates says Android does not use the Google SMS Retriever API: the app broadcasts `com.whatsapp.otp.OTP_REQUESTED` to WhatsApp and receives the code through a receiver for `com.whatsapp.otp.OTP_RETRIEVED`, and the template's `supported_apps` carries the package name and signature hash. A module that implements SMS Retriever cannot receive a WhatsApp code, so following item 2 would spend a native build on something that cannot work. Item 1 treats the Authentication template with a copy-code button as outstanding; `docs/WHATSAPP_LOGIN.md` section 10a records two APPROVED AUTHENTICATION templates on 2026-09-07 and the sender builds the URL-button parameter by default. Whether the approved templates carry the copy-code button is not recorded.
- Evidence: Meta developer documentation, zero-tap authentication templates, read 2026-11-25 (public page, no account data sent): handshake action `com.whatsapp.otp.OTP_REQUESTED`, delivery action `com.whatsapp.otp.OTP_RETRIEVED`, "Android doesn't use the Google SMS Retriever API for this". `supabase/functions/_shared/whatsapp.ts:184-188` `if (input.hasCopyButton !== false) { components.push({ type: 'button', sub_type: 'url', index: '0', ...`. `docs/WHATSAPP_LOGIN.md` section 10a table row "`spicymeal_otp_en` / `_ar` ... APPROVED, category AUTHENTICATION".
- How to reproduce or confirm: open the Meta page and compare; list templates in WhatsApp Manager to see the button type (live read, Phase 7; not done here).
- Impact: wasted engineering and an Android release cycle; item 1 may be reported as undone when it is done.
- Confidence: likely (Meta documentation read from a summary of the page; template button type unknown)
- Suggested fix: rewrite item 2 around the WhatsApp OTP intent handshake and template `supported_apps`; mark item 1 with its current state.
- Live step implied: reading template definitions in the WhatsApp account (read-only); a future Android build and a template edit would be owner actions.
- Fixed since the pinned commit: no.

### F-DOC-13-011 The i18n paragraph names labels the component does not use and credits the resend timer with strings it does not have

- Severity: low
- Aspect: truth of comments and names, documents
- Where: `docs/OTP_AUTOFILL.md:101-110`
- Effective: yes
- What is wrong: the document says the field "reuses the existing translated labels (`enterLoginCode` / `enterVerificationCode`)". The login screen passes `accessibilityLabel={t('enterCodeTitle')}`; `enterLoginCode` does not exist anywhere in `apps/mobile/src`, and `enterVerificationCode` exists only as an unused entry in `strings.ts`. It also says "`OtpPasteAssist` and `OtpResendTimer` do add user-facing strings"; `OtpResendTimer` calls no `t()` and renders a child function.
- Evidence: `apps/mobile/src/features/auth/PhoneOtpLogin.tsx:210` `accessibilityLabel={t('enterCodeTitle')}`; search `enterLoginCode` over `apps/mobile/src` finds nothing (positive control: `pasteCode` in the same search path finds `OtpPasteAssist.tsx:94`); `apps/mobile/src/i18n/strings.ts:312` and `:681` define `enterVerificationCode` with no caller; `apps/mobile/src/features/otp/OtpResendTimer.tsx:34-43` has no translation call.
- How to reproduce or confirm: the searches above.
- Impact: a reviewer checking Arabic coverage looks at keys that are not used; the dead `enterVerificationCode` strings remain.
- Confidence: confirmed
- Suggested fix: name `enterCodeTitle` and `pasteCode`; drop the timer from the sentence; optionally delete the unused string.
- Live step implied: none
- Fixed since the pinned commit: no.

### F-DOC-13-012 "The Edge Function is still deployed and untouched" is no longer true

- Severity: low
- Aspect: truth of comments and names, documents
- Where: `docs/OTP_AUTOFILL.md:8-17`
- Effective: yes
- What is wrong: the change note says `whatsapp-verify-otp` is "still deployed and untouched". `docs/WHATSAPP_LOGIN.md` section 9 records that both `whatsapp-send-otp` and `whatsapp-verify-otp` were redeployed on 2026-11-18 (v5 to v6) for the API-key switch-over, and that the verify function still has no caller. The 2026-09-02 statement was correct when written; it is presented as the current position.
- Evidence: `docs/WHATSAPP_LOGIN.md` section 9 (line 595 in the pinned tree), "Versions superseded 2026-11-18: both functions were redeployed ... `whatsapp-verify-otp` v5 -> v6". Deployment state itself is live and unverified here.
- How to reproduce or confirm: read both documents; list functions (Phase 7, read-only).
- Impact: none functionally; a stale claim in a second document.
- Confidence: confirmed (documents); live version unknown
- Suggested fix: say "still deployed, no caller" and point to `WHATSAPP_LOGIN.md` section 9.
- Live step implied: none
- Fixed since the pinned commit: no.

### F-DOC-13-013 Leftover wording from the six-box design, an unresolved reviewer checklist and a 4-8 digit login regex

- Severity: info
- Aspect: truth of comments and names, documents, inputs
- Where: `docs/OTP_AUTOFILL.md:130-139`, `:143-152`; `apps/mobile/src/features/auth/PhoneOtpLogin.tsx:103`
- Effective: yes
- What is wrong: the document still says autofill "fills the boxes" and that "the boxes render 6" (there is one input; boxes are presentation). The reviewer checklist is entirely unticked and asks the owner to confirm UX choices (auto-submit, left-to-right digits) that shipped long ago. The login `verify` regex still accepts 4 to 8 digits while the field is capped at 6 (`maxLength`), so the Verify button submits a 4 or 5 digit code to Supabase, which refuses it; harmless, and the document records the regex as "unchanged".
- Evidence: `apps/mobile/src/features/auth/PhoneOtpLogin.tsx:103` `if (!/^\d{4,8}$/.test(value)) { setError(t('invalidOrExpiredCode')); return; }`; `apps/mobile/src/features/otp/OtpCodeInput.tsx:125` `maxLength={length}`.
- How to reproduce or confirm: read the cites.
- Impact: none.
- Confidence: confirmed
- Suggested fix: tidy wording, tick or delete the checklist, and tighten the regex to the configured length when next touched.
- Live step implied: none
- Fixed since the pinned commit: no.
