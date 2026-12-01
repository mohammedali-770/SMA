# DOW-01 slice 2 findings: docs/OWNER_ACTIONS.md lines 1407-3010

Package file: `docs/OWNER_ACTIONS.md` (5791 lines, blob dc509ecf7879), slice 2 of 4, lines 1407-3010 read in full in four consecutive ranges (1407-1806, 1807-2206, 2207-2626, 2627-3010). The slice runs from the middle of section 22 to the middle of section 35. For two cross-references I also looked at lines 1372-1406 (section 22 head), line 3314 (section 39) and line 4154 (section 46); I say so where used.

Current tree (default-branch tip 50a2241): I diffed sections 22 to 35 of the pinned file against the same sections of the current file. They are byte-identical up to the end of section 35's old text, so every statement in this slice is still present today at the same line numbers; the current file only appends new "Widened 2026-11-24" paragraphs after the old end of section 35. "Effective: yes" below therefore means the statement is still in the file and the code or document it contradicts has been rechecked in the current tree.

Method. I read every line, then checked every claim about code, config and other documents that could be checked offline: edge-function names and verify_jwt values against `supabase/config.toml`; the push copy and its wiring test; the OTP and scheduler migrations; the Arabic strings in section 35 against `apps/mobile/src/i18n/strings.ts`, the console sources and `supabase/functions/*`; the code line references; cross-references to sections 39, 46, 47 and 60; and `docs/RELEASE_CHECKLIST.md`, `docs/GO_LIVE_READINESS.md`, `CLAUDE.md`. Claims about live state (versions, row counts, cron ticks, flag values, dashboard settings, printed tickets) cannot be verified offline and are listed at the end as unverifiable. Document claims count as claims, not facts.

Not found wrong (checked true, so the next reader does not redo them): the `ready` push copy in both languages and the pickup body being byte-identical (`push-dispatch/index.ts:96-97`, `:135-136`); `order_type` in the select (`:365`); `verify_jwt` for lazywait-sync (false), order-intake (true), push-dispatch (false), operations-alert-dispatch (false); the scheduler cadence, header names and 10-minute window; the OTP sweep bounds (24 hours, 2 days, 00:40 UTC); the 256 KB export guard; `phone.ts` regex; `loginAvailability.ts:85`; `MapSearchBox.tsx:51`; `LocationPickerMap.tsx:188`; `LocationPickerMap.web.tsx:126`; every Arabic console and app string quoted in section 35 exists verbatim in code; the `record_lazywait_sync` same-transaction claim; the `whatsapp-webhook` 503 and 401 branches (`index.ts:40-47`); `function-drift.yml` is `workflow_dispatch` only.

### F-DOW-01-S2-001 The reviewer-login safety query tests the wrong phone format, so it cannot fail for the case it guards

- Severity: high
- Aspect: Documentation truth (X17), access control (customer data exposure), evidence quality ("a check that cannot fail")
- Where: `docs/OWNER_ACTIONS.md:1918-1925` (the query and its verdict), with context at `:1896-1916` and `:1981`; the same query is copied into `docs/RELEASE_CHECKLIST.md:356`
- Effective: yes
- What is wrong: step 1 of the reviewer-login action tells the owner to prove a number is unused by running a count over `auth.users` with the phone written with a leading plus, and says "Zero means safe to use." The repository's own migrations record that GoTrue stores `auth.users.phone` without a leading plus. A number that is already enrolled is therefore stored as digits only, the plus-prefixed equality matches nothing, the count is 0, and the check approves exactly the number it exists to reject. The section itself says four of nine live `auth.users` rows already carry a phone, so the condition is realistic, and the section's own description of the consequence is that the published review credential signs the reviewer into an existing customer's account, with that customer's order history and saved delivery addresses.
- Evidence: `docs/OWNER_ACTIONS.md:1921-1925`:

  ```
  select count(*) from auth.users where phone = '+9665XXXXXXXX';
  ```

  followed by "**Zero means safe to use. Anything else: pick a different number.**" Against that, `supabase/migrations/20260806..._erasure_phone_normalization.sql:15-17`: "`profiles.phone_number` is copied verbatim from `auth.users.phone` by `handle_new_user` ... GoTrue stores that WITHOUT a leading '+'." and `:23`: "0 of 1 `auth.users.phone` values carry a '+'" (measured on Production on 2026-08-06, shape only). `supabase/tests/erasure_phone_normalization_test.sql:12` repeats it ("GoTrue stores WITHOUT a leading '+'"), and `supabase/migrations/20260827..._admin_search_phone_normalization.sql:14` records that the source "may or may not carry a '+' depending on which trigger wrote it". The repository's own safe pattern is to normalise both sides: `supabase/migrations/20260827..._comp_members_by_phone.sql:344-345`, `where public.normalize_ksa_e164(u.phone) = v_phone`. The migration helper `normalize_ksa_e164` exists and is used there precisely because plain equality is unreliable.
- How to reproduce or confirm: on a local clone, insert a row into `auth.users` with `phone = '9665XXXXXXXX'` (digits only, the shape GoTrue writes) and run the quoted query, which tests `'+9665XXXXXXXX'` (with the plus); it returns 0. Run the normalised form (`normalize_ksa_e164(phone) = '+9665XXXXXXXX'`) and it returns 1. I did not run this: the local template's `auth.users` is a harness stub, not GoTrue, so it would test the harness rather than the product. The format claim rests on the repository's own production measurement above, and the real format of the live rows is unknown to me offline. A read-only count of rows whose phone lacks a plus, on Production, would settle it (Phase 7, catalog and aggregates only).
- Impact: the owner, following the written procedure, can map a fixed code to a number that already belongs to a customer, put the number and code in the App Store Connect review notes, and give anyone who reads them a persistent login to that customer's account (orders, addresses, loyalty balance) until the entry is removed. The section correctly says the check is "the only way to be sure"; it is the one step that carries the whole safeguard, and it is the step that cannot return the answer it is there to give.
- Confidence: likely. The format fact is the repository's own live measurement from 2026-08-06 plus two later notes; what would settle it is the Production aggregate above or a single read of one enrolled row's shape.
- Suggested fix: compare in a format-insensitive way (strip a leading plus on both sides, or call `normalize_ksa_e164` on `auth.users.phone`), say that the check must be run for both shapes, and add a positive control to the instructions ("run it first with a number you know is enrolled and confirm it returns 1"). Fix the copy in `docs/RELEASE_CHECKLIST.md:356` in the same change.
- Live step implied: none for the document fix. If the owner has already mapped a number using this query, a read-only recheck of that number with the corrected query.
- Fixed since the pinned commit: no. Current `docs/OWNER_ACTIONS.md:1921-1925` and `docs/RELEASE_CHECKLIST.md:356` are unchanged.

### F-DOW-01-S2-002 Section 28 still lists two prerequisites as outstanding that section 46 records as done, and says the only dispatcher deploy is version 1

- Severity: low
- Aspect: Documentation truth, contradiction inside one document
- Where: `docs/OWNER_ACTIONS.md:2031-2032` ("Amended 2026-11-11: that action now has two prerequisites, §46 steps 3 and 4"), `:2151-2159` ("Two steps come first ... the only recorded deploy (v1, 2026-09-07) predates the SMTP guard, so the running dispatcher may not check the endpoint at all")
- Effective: yes
- What is wrong: section 46 of the same file says the opposite. `docs/OWNER_ACTIONS.md:4154` (pinned numbering; section 46 starts at `:4140`): "**Status 2026-11-18: all four steps DONE.**", with `SMTP_ALLOWED_HOSTS` set by the owner and `operations-alert-dispatch` redeployed ("went v4 → **v5**", `:4163`). So the deployed dispatcher is not v1, the guard is deployed, and the prerequisites section 28 tells the owner to perform are done. Section 28's own step 4 therefore still reads as blocked behind work that is finished.
- Evidence: the two quoted passages above against `:4154` and `:4163`. In the current tree the same section 46 text sits at `:4253` onward and later records "v9" for the dispatcher at `:6107` of the current file, which makes "only recorded deploy (v1)" wrong by two more versions.
- How to reproduce or confirm: read the three passages. Nothing to run.
- Impact: an operator planning to turn alert mail on is told to do two things first that are done, and may redeploy a function for nothing or delay the one remaining step. Low, because the redundant steps are harmless ("Redeploying is harmless while dispatch is off", `:4217`).
- Confidence: confirmed (document against document).
- Suggested fix: strike the two prerequisites in section 28 with a pointer to section 46's status, and drop the "only recorded deploy (v1)" sentence.
- Live step implied: none.
- Fixed since the pinned commit: no. Unchanged at the same lines in the current tree.

### F-DOW-01-S2-003 The scheduler driver does not "raise" on a missing Vault secret once enabled; it stays silent until an email row is pending

- Severity: low
- Aspect: Documentation truth (X17), failure visibility
- Where: `docs/OWNER_ACTIONS.md:2291-2295`; code `supabase/migrations/20260903..._operations_alert_dispatch_scheduler.sql:165-188`
- Effective: yes
- What is wrong: the document says "Once enabled, a missing secret **raises** rather than returning quietly — silence would look exactly like 'nothing to send'". The driver has a second early return before it reads Vault: when the email outbox has no pending or processing row it returns null. So after the flag is turned on, an incomplete Vault configuration is not detected by any tick until the first real email row exists; the first alert is then the thing that finds the fault. The doc's own check ("Verify without printing it", `:2262-2269`) is the only thing that catches it earlier.
- Evidence: `docs/OWNER_ACTIONS.md:2293-2295`: "Once enabled, a missing secret **raises** rather than returning quietly". Migration `:172-176`: `if v_pending = 0 then return null; end if;` followed at `:179-188` by the Vault reads and `raise exception 'operations alert dispatch Vault configuration is incomplete'`. The migration's own comment at `:60-62` says the flag-false case is silent; it does not claim the empty-queue case raises.
- How to reproduce or confirm: on a local clone with the flag on and no Vault rows, call `public.invoke_operations_alert_dispatch()` with an empty outbox (returns null) and again with one pending `email` row (raises). Not run here.
- Impact: small. The sentence overstates the safeguard, so an owner could treat "flag on and ticks succeed" as proof that Vault is configured. The two Vault secrets were created and measured on 2026-09-07 (unverifiable offline), so this is a wording defect, not a live fault.
- Confidence: confirmed against the migration text; the call was not executed.
- Suggested fix: say that it raises only when there is something to send, and keep the length check as the real verification.
- Live step implied: none.
- Fixed since the pinned commit: no. The migration is unchanged in the current tree and the document line is identical.

### F-DOW-01-S2-004 Section 34 presents the effective-date mismatch as a new live defect that is "still open"; section 39 and the readiness list say it was corrected the same day

- Severity: low
- Aspect: Documentation truth, contradiction inside one document
- Where: `docs/OWNER_ACTIONS.md:2737-2760` ("This is a new, live defect", "See `GO_LIVE_READINESS.md` **A10**, and §39 below for the action") and `:2797-2802` ("that is §39, and it is still open")
- Effective: yes
- What is wrong: the heading of section 34 says "CLOSED 2026-09-16 (both steps done)". Section 39 (read at `:3314-3328` as a cross-reference) is headed "CORRECTED 2026-09-16" and says "Opened and closed on 2026-09-16". `docs/GO_LIVE_READINESS.md:350` marks A10 "CORRECTED 2026-09-16, hours after it was found" with a tick. The paragraph that describes the defect and the checklist note that says it is open are not marked superseded.
- Evidence: the passages above. The history-kept-on-purpose rule applies only if the text is not presented as current; here "a new, live defect" and "it is still open" are written in the present tense under a closed heading.
- Impact: a reader who stops in section 34 believes the live privacy policy still carries two effective dates. Low, since the heading and section 39 are one page-turn away.
- Confidence: confirmed.
- Suggested fix: add a one-line "superseded by section 39, corrected the same day" marker at both passages.
- Live step implied: none.
- Fixed since the pinned commit: no. Unchanged.

### F-DOW-01-S2-005 Section 34 gives two different lifetimes for privacy-policy version 2.2

- Severity: low
- Aspect: Documentation truth, contradiction inside one document
- Where: `docs/OWNER_ACTIONS.md:2620` ("**v2.2 lasted about half an hour**") against `:2671-2673` and `:2680` ("the nine minutes it was the active row (07:40:34 → 07:49:39 UTC)", "The exposure was nine minutes"); `docs/GO_LIVE_READINESS.md:343` also says "half an hour earlier"
- Effective: yes
- What is wrong: 07:40:34 to 07:49:39 is 9 minutes 5 seconds. The "half an hour" figure appears in the paragraph about the fix and in the readiness list; the "nine minutes" figure appears in the paragraph that corrects an earlier false claim and is the one with timestamps. The review correction on #386 changed one and left the other. I cannot tell offline which duration is right: the live `legal_documents` history is not in the repository.
- Evidence: the quoted lines.
- Impact: this is the record of how long a known-inaccurate sub-processor disclosure was customer-visible, which matters if the owner or counsel ever cites it. Low because both figures are short.
- Confidence: confirmed that the document disagrees with itself; which figure is right is unknown (Phase 7: the row timestamps).
- Suggested fix: keep the timestamped figure everywhere, or state both measurements and what each measures.
- Live step implied: a read of the two `legal_documents` rows' `created_at` and the activation window, to settle it.
- Fixed since the pinned commit: no.

### F-DOW-01-S2-006 Two code line references in section 34 no longer point at what they describe

- Severity: low
- Aspect: Documentation truth, references that resolve
- Where: `docs/OWNER_ACTIONS.md:2669-2670`
- Effective: yes
- What is wrong: the text says `src/legal/main.ts:122` "fetches `legal_documents` on page load" and `apps/mobile/src/services/api.ts:238` "queries the same table from the app". In the pinned tree, `src/legal/main.ts:122` is `docs = null;` (the fetch is at `:125`), and `apps/mobile/src/services/api.ts:238` is the signature of `readLoyaltyExpiry` on the `app_settings` table; the `legal_documents` queries are at `:295` and `:299` (`:301` and `:305` in the current tree). The other four references in the section (`MapSearchBox.tsx:51`, `LocationPickerMap.tsx:188`, `LocationPickerMap.web.tsx:126`, `loginAvailability.ts:85`) resolve correctly.
- Evidence: `sed -n 122p src/legal/main.ts` gives `docs = null;`; `sed -n 238p apps/mobile/src/services/api.ts` gives the `readLoyaltyExpiry` line; `grep -n legal_documents` gives `main.ts:125` and `api.ts:295,299`.
- Impact: a reader following the reference to confirm the "customer-visible for nine minutes" claim lands on the wrong code. Cosmetic.
- Confidence: confirmed.
- Suggested fix: cite by function name (`legal.list`, the fetch in `main.ts`) rather than by line number, since line numbers rot.
- Live step implied: none.
- Fixed since the pinned commit: no. Current lines are `main.ts:125` and `api.ts:301,305`; the document text is unchanged.

### F-DOW-01-S2-007 Section 26 says `ready` is the only status whose push copy branches by fulfilment type; current code also branches `delivered`

- Severity: low
- Aspect: Documentation truth (stale against current code), truth of comments
- Where: `docs/OWNER_ACTIONS.md:1772-1773` ("`ready` is the only status whose meaning differs by fulfilment, so it is the only one that branches") and `:1795-1797` ("collapsing the branch ... fail it"); test title `supabase/functions/_shared/pushReadyCopyWiring.test.ts:52` ("selects delivery copy for ready, and only for ready")
- Effective: yes at the current tree; true at the pinned commit
- What is wrong: at the pinned commit `push-dispatch/index.ts:460` branches only on `ready` and the statement was true. In the current tree `supabase/functions/push-dispatch/index.ts:506-516` branches on both: "Only `ready` and `delivered` differ by fulfilment ... `delivered` is the other one (F-X08-004)", with `DELIVERED_PICKUP_COPY` for a pickup. Section 26 is marked CLOSED and dated 2026-09-03, so it is history; but the sentence is written as a general property ("the only one that branches") and the section 35 additions of 2026-11-24 now describe the new pickup `delivered` title.
- Evidence: pinned `push-dispatch/index.ts:458-461` (`const copy = status === 'ready' && order.order_type === 'delivery' ? READY_DELIVERY_COPY : STATUS_COPY[status];`) against current `:512-516` (adds `status === 'delivered' && order.order_type === 'pickup' ? DELIVERED_PICKUP_COPY`).
- Impact: none to customers. A reader relying on section 26 to reason about which statuses vary would be wrong. Low.
- Confidence: confirmed.
- Suggested fix: add "as of 2026-09-03" to the sentence, or point to the current `DELIVERED_PICKUP_COPY` branch.
- Live step implied: none.
- Fixed since the pinned commit: not applicable (the code moved, the document did not).

### F-DOW-01-S2-008 Section 22 says the ticket "surfaced three further items"; the section lists five lettered items

- Severity: low
- Aspect: Documentation truth, counts
- Where: `docs/OWNER_ACTIONS.md:1412` ("That ticket surfaced three further items, below.") against the items A to E at `:1422`, `:1434`, `:1443`, `:1473`, `:1479`
- Effective: yes
- What is wrong: five lettered items follow, A to E, and the numbered list above them has two more. A, C, D and E are struck or marked done; B (report the Arabic reversal to the POS vendor) carries no done marker. The section heading says "(one action open)", which matches B only if the reader works that out.
- Evidence: the quoted lines.
- Impact: none beyond a reader being unsure whether items were dropped. Low.
- Confidence: confirmed.
- Suggested fix: correct the count or remove it, and name item B as the open action in the heading.
- Live step implied: for B, whether the vendor has fixed the receipt rendering is unknown.
- Fixed since the pinned commit: no.

### F-DOW-01-S2-009 Section 22 still says the Moyasar migration is "the only unapplied migration" and "the frozen one"

- Severity: low
- Aspect: Documentation truth, history presented as current
- Where: `docs/OWNER_ACTIONS.md:1466-1471` ("**`20260824..._moyasar_payment_provider` is now the only unapplied migration** ... that target is the frozen one (§6)")
- Effective: yes
- What is wrong: section 2 of the same file is headed "DECIDED 2026-11-11: Moyasar" and `CLAUDE.md:107` (pinned) says "**Superseded 2026-11-11: the freeze below is kept as history.**" Section 47.2 (`:4330`) is the step that applies that file. The 2026-08-27 sentence is accurate for its date and is not marked as superseded, and the dated heading of section 22 does not say "as of".
- Evidence: the quoted lines against `docs/OWNER_ACTIONS.md:32` (current numbering, section 2 heading) and `CLAUDE.md:107`.
- Impact: low; a reader sees a dated paragraph in a dated section. It also repeats the "name the target by version" instruction, which remains correct.
- Confidence: confirmed.
- Suggested fix: prefix with "As of 2026-08-27" and a pointer to section 47.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOW-01-S2-010 Closed sections are kept in full and several statements about live state carry no date, against the file's own closeout rule

- Severity: info
- Aspect: Documentation truth, ownership and closeout rule
- Where: `docs/OWNER_ACTIONS.md` sections 23 (`:1614-1670`), 24 (`:1672-1690`), 26 (`:1742-1848`), 30 (`:2357-2395`, plus the old item kept to `:2429`), 32 (`:2464-2555`), 34 (`:2604-2802`); live-state statements at `:1709-1710`, `:2034-2036`, `:2046-2047`; the rule is the "Owner-action closeout rule" at the end of the file (`:5780` pinned)
- Effective: yes
- What is wrong: the closeout rule says to "remove or mark the item resolved", to "avoid leaving 'currently' statements that depend on an old dashboard snapshot", and that "This file is a current decision register, not an incident diary." Section 25 and section 24 themselves say "On completion ... delete this section" while larger closed sections are kept with their full narrative. Several snapshot statements are written without "as of": "every Meta delivery-status callback has been rejected with a 503 for as long as the row has been in this state" (`:1709-1710`), "Nothing has been enabled and no alert has reached anyone. The flag is still false" (`:2034-2036`), and "`INCIDENT_RESPONSE.md` §1b's named watcher is still what actually tells you when something breaks" (`:2046-2047`). All date from 2026-09-02 to 2026-09-07; the audit's pinned date is 2026-11-19.
- Evidence: the quoted lines.
- Impact: none by itself; the history is useful and some of it is labelled. It matters for Phase 7: those live statements need rechecking before any is read as true today.
- Confidence: confirmed that the pattern exists; whether each live statement is still true is unknown offline.
- Suggested fix: add an "as of" date to each live-state sentence, and decide whether the closed narrative belongs in a separate history file.
- Live step implied: read-only recheck in Phase 7 of the `whatsapp` integration row (key presence only), `operations_alert_settings.external_dispatch_enabled`, and the outbox email-row count.
- Fixed since the pinned commit: no.

### F-DOW-01-S2-011 Section 23 says the only mention of `latency-probe` across the repository is that section

- Severity: info
- Aspect: Documentation truth, "a search proves nothing" claims
- Where: `docs/OWNER_ACTIONS.md:1634` ("across every ref and the whole object store the only mention is this section")
- Effective: yes
- What is wrong: it was a dated verification (2026-09-03). In the pinned tree `docs/GO_LIVE_READINESS.md:376` (D8, "withdrawn 2026-09-10") and `docs/BACKUP_RECOVERY.md:246` both name `latency-probe`, and `docs/OWNER_ACTIONS.md:3205` (section 37) does too. All of these point back to section 23, so nothing is hidden; the sentence is simply no longer true as written. The other claims in that row hold in the pinned tree: no `supabase/functions/latency-probe/` directory, no `config.toml` stanza.
- Evidence: `grep -rn latency-probe` over the pinned tree lists those files; known positive: section 23's own heading line.
- Impact: none.
- Confidence: confirmed.
- Suggested fix: date the claim "as of 2026-09-03" or say "no source or configuration, only documentation".
- Live step implied: none.
- Fixed since the pinned commit: no. The same three documents mention it in the current tree.

## Claims that could not be verified offline (Phase 7 or owner)

- Section 22 deploy outcomes and measurements: versions 6, 7, 8 of `lazywait-sync`, version 5 of `order-intake` and `push-dispatch`, bundle hashes, the printed ticket results for the two POS orders, the push timing table, "every order placed on 2026-08-27 belongs to the same customer account", and "returned 200 on every cron tick since".
- Section 23 live rows: deployed version and body of `latency-probe`, 58 tables scanned, 7 cron rows, zero invocations.
- Section 24: index counts before and after, plan shape.
- Section 25: the `whatsapp` provider row has no `app_secret` today; delivery-status rows absent from `whatsapp_message_logs`.
- Section 26: the live `push-dispatch` version 6 bundle hash and the "no native read of the Arabic" status.
- Section 27: how hosted Auth treats a mapped test number (no SMS, no hook call, no `otp_send_reservations` use), the "4 of 9 `auth.users` rows carry a phone" count, and that no staff account has a phone enrolled.
- Section 28: the live flag value, outbox counts, cron run numbers and timings, the Vault secret creation times and length, "one admin with an email address".
- Section 30: the three rows deleted and the first scheduled tick.
- Sections 32 and 33: live `legal_documents` versions, the `requires_acceptance` value, 5 accounts holding points.
- Section 34: the EAS `production` environment variable value, the live page content, the nine-minute window (see S2-005).
- Section 35: nothing live; every code claim checked true.
