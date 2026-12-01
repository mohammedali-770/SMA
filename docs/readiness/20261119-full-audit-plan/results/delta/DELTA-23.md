# DELTA-23 findings

Slice: 18 documents changed between fe53628 and 6220ee3 (PLAY_STORE_SUBMISSION, README, RECORD_OF_PROCESSING, RELEASE_CHECKLIST, ROLLBACK, SECURITY_REVIEW, STAFF_MANUAL, SUPABASE_API_KEYS, WHATSAPP_LOGIN, ZERO_TAP_SIGN_IN, account-deletion-scheduler, the three decision files, the two Lazywait documents, the two Moyasar documents). The delta is the document audit's own correction pass (#546 to #550). Almost every changed claim was checked against code and held. The findings below are claims the delta wrote or left that are false or contradicted at tip. No critical or high finding.

### F-DELTA-23-001 SECURITY_REVIEW's new status banner and section 9 name `whatsapp-send-otp` and `whatsapp-verify-otp` as the customer sign-in path; neither is on it

- Severity: low
- Aspect: documents (truth of claims), security review accuracy
- Where: `docs/SECURITY_REVIEW.md:21-22` (status banner added 2026-11-26) and `:281` (section 9 checklist line rewritten in the same delta)
- Effective: yes (the document text is what a reader sees)
- What is wrong: the banner says "customer sign-in is `whatsapp-send-otp`, `whatsapp-verify-otp` and `auth-send-sms-whatsapp`", and the section 9 line says "Customer sign-in runs through `whatsapp-send-otp`, `whatsapp-verify-otp` and `auth-send-sms-whatsapp` with a fail-closed per-phone rate limiter". Customer sign-in is Supabase Auth with `auth-send-sms-whatsapp` as its Send SMS hook. `whatsapp-verify-otp` has no caller anywhere, and `whatsapp-send-otp` has none from the app or the console. The same delta's `RECORD_OF_PROCESSING.md` activity 1 says the opposite of the SECURITY_REVIEW sentence, so two documents corrected on one day disagree.
- Evidence: `apps/mobile/src/services/api.ts:86-87` "This — not whatsapp-verify-otp — is what logs a customer in."; `apps/mobile/src/features/auth/PhoneOtpLogin.tsx:16-17` "This screen never generates a code, never calls the custom whatsapp-verify-otp function"; `docs/WHATSAPP_LOGIN.md:601-602` "`whatsapp-send-otp` ... **none in this repository** (corrected 2026-11-11: that test send calls `whatsapp-test-config`" and "`whatsapp-verify-otp` | yes (v2) | **none**"; `src/lib/api.ts:543` `supabase.functions.invoke('whatsapp-test-config', { body })`. A search for callers of the two names in `apps/mobile/src` and `src` returned only comments and the `whatsapp-test-config` call, after the same search found the known positive `whatsapp-test-config` at `src/lib/api.ts:543`.
- How to reproduce or confirm: `grep -rn "whatsapp-send-otp\|whatsapp-verify-otp" apps/mobile/src src --include=*.ts --include=*.tsx` and read the hits; read `docs/WHATSAPP_LOGIN.md:583-612`.
- Impact: a security reviewer or the owner reading the status banner would audit, rate-limit or redeploy the wrong functions as "the login path". The real login path (the hook) is named but diluted. No customer or money effect.
- Confidence: confirmed
- Suggested fix: direction only. Name `auth-send-sms-whatsapp` as the sign-in path and say the other two are deployed but unused by sign-in (`WHATSAPP_LOGIN.md` section 9).
- Live step implied: none

### F-DELTA-23-002 RECORD_OF_PROCESSING activity 1 misstates who writes `otp_challenges`, claims a stored device hash that is never set, and says the admin console calls `whatsapp-send-otp`

- Severity: low
- Aspect: documents (data inventory, PDPL record), privacy
- Where: `docs/RECORD_OF_PROCESSING.md:68` (activity 1: "Held only by the older verification send (`whatsapp-send-otp`, `otp_challenges`): a code hash and expiry, a device hash, and an unsalted SHA-256 of the caller's IP address ... No app screen calls that function today; the admin console's test send does" and the retention cell "only the older verification send writes them")
- Effective: yes
- What is wrong: three statements in the new activity 1 do not match the code. (a) The admin console's test send calls `whatsapp-test-config`, not `whatsapp-send-otp` (`docs/WHATSAPP_LOGIN.md:601` already corrected the same slip on 2026-11-11). (b) `otp_challenges` rows are not written only by `whatsapp-send-otp`: the shared sender `sendOtpViaWhatsApp` calls `otp_begin_send`, which inserts the row, and it is called by `whatsapp-send-otp`, by `whatsapp-test-config` (test_send) and by `account-delete-request` (the customer's account-deletion re-verification code). So a customer who asks to delete an account leaves a row holding their number and a code hash until the daily sweep. (c) "a device hash" is never stored: no caller passes `deviceHash`, so the column is always null; only `whatsapp-send-otp` passes an IP hash, and the account-deletion and test sends pass none.
- Evidence: `supabase/functions/_shared/whatsappSend.ts:135-156` `sendOtpViaWhatsApp(... meta: { ipHash?, deviceHash? } = {})` calling `admin.rpc('otp_begin_send', {... p_ip_hash: meta.ipHash ?? null, p_device_hash: meta.deviceHash ?? null ...})`; `supabase/functions/account-delete-request/index.ts:112` `await sendOtpViaWhatsApp(admin, norm.e164, OTP_PURPOSE, lang(body.language))`; `supabase/functions/whatsapp-test-config/index.ts:47` `sendOtpViaWhatsApp(admin, norm.e164, 'phone_verification', language)`; `supabase/functions/whatsapp-send-otp/index.ts:53` passes `{ ipHash }` only; live-chain definition read with `pg_get_functiondef` on the clone template: `otp_begin_send` ends in `insert into public.otp_challenges (phone_e164, channel, purpose, otp_hash, otp_salt, expires_at, max_attempts, status, ip_hash, device_hash, provider_message_id)`. `grep -rn "deviceHash\|device_hash" supabase/functions` (known positive: it finds `whatsappSend.ts:140`) lists no caller that sets it.
- How to reproduce or confirm: the greps above; read-only `select pg_get_functiondef(oid) from pg_proc where proname='otp_begin_send'` on a clone of the chain template.
- Impact: the record a controller keeps for SDAIA understates the paths that create short-lived rows holding a phone number and a code hash (the account-deletion path is customer-facing) and overstates what is held (a device hash). Retention is not affected: the 24-hour sweep covers every `otp_challenges` row.
- Confidence: confirmed
- Suggested fix: direction only. Say that `otp_challenges` is written by the shared sender for the account-deletion code, the admin test send and `whatsapp-send-otp`; drop the device hash; correct the console statement.
- Live step implied: none

### F-DELTA-23-003 PLAY_STORE_SUBMISSION phone-number row names a column that does not exist and repeats the incomplete `otp_challenges` claim

- Severity: low
- Aspect: documents (Data Safety evidence), truth of names
- Where: `docs/PLAY_STORE_SUBMISSION.md:482` (Phone number row, edited 2026-11-24)
- Effective: yes
- What is wrong: the row says the login path writes the number to `otp_send_reservations.phone_e164` and `whatsapp_message_logs.phone`. The second column is `phone_e164`; there is no `phone`. The same cell says `otp_challenges.phone_e164` "is written only by the older verification send, not by login", which is the incomplete claim of F-DELTA-23-002 (the account-deletion code also writes it).
- Evidence: `supabase/migrations/20260710…_whatsapp_otp.sql:52-54` `create table if not exists public.whatsapp_message_logs ( id uuid ..., phone_e164 text,`; clone template `information_schema.columns` for `whatsapp_message_logs` lists `id, phone_e164, message_type, ...` and no `phone`; `supabase/migrations/20260831…_otp_login_rate_limit.sql:75` `phone_e164 text not null` for `otp_send_reservations`.
- How to reproduce or confirm: `psql -h /var/run/postgresql -d sma_chain_template -c "select column_name from information_schema.columns where table_name='whatsapp_message_logs'"` (read-only).
- Impact: the Data Safety derivation is the evidence a store reviewer or a later maintainer follows; a wrong column name sends them to a query that fails. The data type answer (phone number collected) is not affected.
- Confidence: confirmed
- Suggested fix: direction only. Write `whatsapp_message_logs.phone_e164` and align the `otp_challenges` sentence with the corrected record of processing.
- Live step implied: none

### F-DELTA-23-004 RECORD_OF_PROCESSING activity 4 still says Google provides address search to customers

- Severity: low
- Aspect: documents (recipients, PDPL record), contradiction between documents
- Where: `docs/RECORD_OF_PROCESSING.md:71` (activity 4, recipients cell: "**Google** draws the map, receives the coordinates of the point picked, and provides address search"); contrast `docs/GO_LIVE_READINESS.md` row A9 and `docs/PLAY_STORE_SUBMISSION.md:484-485` (rewritten in this delta without "address search")
- Effective: yes
- What is wrong: the customer delivery map has no address search. The search box (`MapSearchBox`) is reached only from the admin console. `GO_LIVE_READINESS.md` A9 records that a privacy-policy version which promised "map and address search" was wrong for exactly that reason, and the Play row corrected in this delta omits it. The record of processing, edited in the same delta (the activity 4 retention cell), kept the phrase.
- Evidence: `src/components/mobile/LocationPicker.tsx:8` imports `MapSearchBox`; that component is imported only at `src/components/admin/BranchEditModal.tsx:19`; `src/components/admin/DeliveryZoneModal.tsx:16` also imports it; `grep -rn "Autocomplete\|places" apps/mobile/src` found no customer-side place search (the search was run after the same pattern found `autoComplete` hits in unrelated input components, so the pattern works). `docs/GO_LIVE_READINESS.md` A9: "there is no address search in either customer channel, only in the admin console".
- How to reproduce or confirm: `grep -rn "MapSearchBox" src apps --include=*.tsx`.
- Impact: the record says a Google service receives something customers cannot send it. Small, and the direction of error (over-disclosure) is the safer one.
- Confidence: confirmed
- Suggested fix: direction only. Remove "and provides address search" from activity 4's recipients cell.
- Live step implied: none

### F-DELTA-23-005 Lazywait_API_Reference corrected one "Q2 open" row to "closed" and left two table rows that still call Q2 open

- Severity: low
- Aspect: documents (internal contradiction)
- Where: `docs/integrations/Lazywait_API_Reference.md:328-329` (rows "`order_deliveries[]` element shape ... Q2 — empty array in the example; almost certainly where delivery lives. **Not implemented**" and "`delivery_address` contents ... Q2 — field name confirmed, required contents are not") against `:201` (row corrected 2026-11-26: "**Q2 is closed**") and `:315-318` ("Q2 is **closed**, not open")
- Effective: yes
- What is wrong: the delta fixed the `:201` row, which was earlier finding F-DLG-01-003, but the "Assumed field names/shapes (please correct)" table below still lists the two Q2 rows as unresolved, so the file again contradicts itself, now with the corrected row on one side.
- Evidence: `docs/integrations/Lazywait_API_Reference.md:201` "**Q2 is closed** (corrected 2026-11-26 from "name only ... still Q2")" and `:315-316` "Q2 is **closed**, not open: `order_deliveries[]` is POS-side output, sent empty even on the vendor's own pickup sample, so nothing is guessed for it"; `:328` and `:329` quoted above.
- How to reproduce or confirm: `grep -n "Q2" docs/integrations/Lazywait_API_Reference.md`.
- Impact: a reader deciding whether delivery contents are still unknown gets two answers from one file.
- Confidence: confirmed
- Suggested fix: direction only. Strike or re-word the two rows the way row `:326` (Q1) was struck.
- Live step implied: none

### F-DELTA-23-006 SUPABASE_API_KEYS still lists the step 9 redeploys, including the payment bundles, as outstanding, although later records show them deployed

- Severity: low
- Aspect: documents (stale live-state claims presented as current)
- Where: `docs/SUPABASE_API_KEYS.md:5-12` (banner added in this delta: "Only its redeploys remain separate owner actions"), `:141-142`, `:184` ("Still to do ... the 17 non-payment redeploys"), `:348-349` ("Until they are redeployed, they keep the old `paymentSync` kick"), `:365-368` ("the live payment bundles read the first until they are redeployed")
- Effective: yes
- What is wrong: the delta corrected the merge status of step 9 (it merged 2026-11-18, #487) but left the deploy status as a to-do. CLAUDE.md records `payment-initiate`, `payment-verify`, `payment-webhook` and `payment-test-config` deployed on 2026-11-22 (#513) and again on 2026-11-24, and `lazywait-sync`, `account-delete-request`, `account-delete-process`, `push-dispatch` and others deployed after 2026-11-18, all from commits that contain #487. So the statement that the live payment bundles still read `SUPABASE_ANON_KEY`, and that 17 redeploys are still to do, is false for at least those functions; how many of the 22 listed functions remain on pre-step-9 bundles is not recorded anywhere I could read.
- Evidence: `git merge-base --is-ancestor 0b7d453 4791e50` succeeds (the #513 commit contains #487); `git show 4791e50:supabase/functions/_shared/paymentSync.ts` contains `publishableKey` (3 matches) and no `SUPABASE_ANON_KEY'` read; `CLAUDE.md:82` "DEPLOYED 2026-11-22 (`payment-initiate` v20, `payment-verify` v16, `payment-webhook` v18, `payment-test-config` v17, `lazywait-sync` v25), and redeployed 2026-11-24 from `c1de1f9` (`payment-initiate` v21 ...)".
- How to reproduce or confirm: read `docs/SUPABASE_API_KEYS.md:184` and `:365-368` beside `CLAUDE.md:82`. A live read of each function's deployed bundle would settle which remain (not done: read-only repository audit).
- Impact: an operator following "leave `SUPABASE_ANON_KEY` alone because the live payment bundles read it" is harmless, but an operator deciding whether to remove the legacy variables or redeploy 17 functions works from a wrong list. No customer effect.
- Confidence: confirmed for the four payment functions; the remainder unknown
- Suggested fix: direction only. Replace the to-do with a per-function table of deployed versions read from the deploy records, and mark the legacy-variable note as dated.
- Live step implied: none for the text; a read-only function-version listing would settle the open part

### F-DELTA-23-007 PLAY_STORE_SUBMISSION section 6b keeps a "decision pending before online payment is switched on" heading and lead after the same paragraph records that it is on

- Severity: info
- Aspect: documents (tense and internal consistency)
- Where: `docs/PLAY_STORE_SUBMISSION.md:567` (heading "6b. Card payment through Moyasar — OWNER DECISION PENDING, before online payment is switched on") and `:572-574` ("Before online payment is switched on (`OWNER_ACTIONS.md` §47.18), the owner re-decides"), against the sentence the delta added at `:569-572` ("Read live 2026-11-24 it is on ... so the condition they depend on now fails and the decision below is due, not future")
- Effective: yes
- What is wrong: the delta added the correct present-tense sentence but left the heading and the "before ... switched on" sentence in the future tense, so the section reads as both overdue and not yet due. The Data Safety row now says "NO — conditional, and the condition now fails" (`:493`), and the bullet at `:576` still says Payment info "now 'NO'".
- Evidence: the three locations quoted above.
- How to reproduce or confirm: read `docs/PLAY_STORE_SUBMISSION.md:565-580`.
- Impact: a maintainer scanning headings may treat the question as not yet live. The text under the heading says otherwise, so the harm is small.
- Confidence: confirmed
- Suggested fix: direction only. Re-title the section as overdue and re-word the lead sentence.
- Live step implied: none

## Earlier findings touched

Fixed by this delta (evidence is the changed text at tip, checked against code where it states a fact):

- F-DOC-16-001 fixed: `docs/PLAY_STORE_SUBMISSION.md:484-485` now lists Google and Apple for Address and Precise location, with `LocationPickerMap.tsx:107` and `:188` (both verified).
- F-DOC-16-002 partly: `PLAY_STORE_SUBMISSION.md:493` and `:569-572` now say the condition fails; the heading at `:567` stays future tense (F-DELTA-23-007).
- F-DOC-16-003 fixed: heading at `:60` and the correction at `:76`; counts 210 files and 49 commits recomputed and match.
- F-DOC-16-004 partly: R8 row (`:1178`) and SDK note (`:1227`) say uploaded versus source; the 16 KB measurement is still unmeasured, which the text says.
- F-DOC-16-005 fixed (`:997`; graphic measured 1024 x 500, `docs/store/LISTING_COPY.md` exists).
- F-DOC-16-006 fixed (purpose column reads Analytics at `:490-491`; "twelve" at `:603`, counted).
- F-DOC-16-007 fixed (`:767`). F-DOC-16-008 partly (flagged "unverified" at `:607`, answer still Yes). F-DOC-16-009 fixed (note at `:1209`, matches `CheckoutScreen.tsx:289-299`). F-DOC-16-010 fixed for the changed rows (lines 409/420/426 verified; Sentry cites replaced by names).
- F-DOC-16-011 fixed (`docs/README.md:39`). F-DOC-16-012 fixed in the listed parts (ADMIN_PUSH, RECORD_OF_PROCESSING, MIGRATION_APPLICATION, latency doc linked; `docs:check` text matches `package.json:28`).
- F-DMG-02-001 partly (README pointers now say historical, 79 files / 85 rows verified; the reconciliation file itself is in another slice). F-DLG-05-003 partly (README row only). F-DRF-02-001 partly (README row only). F-DLG-09-008 partly (source count now twelve; the quoting draft is another file). F-DLG-10-010 partly (PLAY section 1 only).
- F-DOC-17-001 and F-DOW-01-001 (high) fixed in `RELEASE_CHECKLIST.md:358`: digits-only query with a known-positive instruction; run read-only on the clone template, `regexp_replace(... '\D' ...)` returns the digits and 0 rows for an unenrolled number. Whether hosted Auth stores the number without a plus is not run live (the document says so).
- F-DOC-17-002 and F-DOC-07-003 fixed for `ROLLBACK.md:174` (refund worker active; `PAYMENTS.md` section 6 and `OWNER_ACTIONS.md` 47.16 verified). F-DOC-17-007 fixed (`ROLLBACK.md:145`; six later migrations counted from the files: 0820…, 0820…, 0925…, 1003…, 1013…, 1016…). F-DOC-17-008 fixed in `ROLLBACK.md:49` and `RELEASE_CHECKLIST.md:100`. F-DOC-17-006 and F-DOC-17-009 fixed (`RELEASE_CHECKLIST.md:3`, `:37`).
- F-DOC-17-003, F-DOC-17-004, F-DOC-17-005 fixed in substance (activities 1, 3, 4, 16 and findings 7 to 9 verified against code), with the residual inaccuracies in F-DELTA-23-002 and F-DELTA-23-004. F-DLG-06-001 partly (RECORD finding 6 now says online payment is on). F-DOC-09-014 not touched (the record already states the send log has no limit).
- F-DOC-18-001, F-DOC-18-003, F-DOC-18-004 fixed; F-DOC-18-002 fixed for the `db push` recipe lines; F-DOC-18-005 partly (banner and the "20 tables as counted" note; the branch credential store "not yet applied" and 501-stub statements remain under the banner). The banner itself introduced F-DELTA-23-001.
- F-DOC-19-001, F-DOC-19-002, F-DOC-19-003, F-DOC-19-004, F-DOC-19-007 fixed in `STAFF_MANUAL.md` (checked against `ItemsTab.tsx:172`, `StaffAccessPanel.tsx`, `useOpsLang.ts:69`, `AccountDeletionReviewPanel.tsx`); F-DOC-19-005 and F-DOC-19-006 partly (Arabic payment paragraph and the new held-deletion section are bilingual; the rest of the Arabic gap and the blank escalation table remain, and the banner says so).
- F-DOC-19-008 and F-DOC-19-009 fixed (`SUPABASE_API_KEYS.md:5-12`, `:128-131`, `:172`, `:238`, `:275`, `:334`; five files confirmed at `restNoSupabaseJs.test.ts:132-138`; `0b7d453` is #487). F-DOC-19-010 partly (dated note only). The residual is F-DELTA-23-006.
- F-DOC-20-003, F-DOC-20-004 fixed (`account-deletion-scheduler.md:12`, `:14`, `:61`, `:89-92`; the three migrations and the `cron.schedule` call verified; `apiKeys.test.ts:119` pins the processor's refusal). F-DOC-20-005, F-DOC-20-006, F-DOC-20-009 fixed (`WHATSAPP_LOGIN.md:109`, `:551`, `:567`, `:684`; ledger row 111 verified). F-DOC-20-007 partly (items a and b fixed; version history v3 versus v5 for 2026-08-23 still unreconciled, see Not verified). F-DOC-20-008 partly (note added at `:443`, `:907`; v2 versus v4 still unreconciled, and the document says so). F-DOC-20-010 not touched (empty-result case unchanged). F-DOC-20-011 fixed (`ZERO_TAP_SIGN_IN.md:243`; `apps/mobile/package.json:23` `expo ~58.0.23`, #430 dated 2026-11-11).
- F-DRF-01-004 fixed (`decisions/README.md:36`). F-DRF-01-005 and F-DRF-01-006 partly (status-line notes added; the body sentences they cite are unchanged by the decisions' own no-edit rule).
- F-DLG-01-001, F-DLG-01-002, F-DLG-01-004 fixed in `Lazywait_API_Reference.md` (`:94`, `:114-119`, `:200`, `:216`, `:228-229`; builder fields verified at `lazywaitApi.ts:631-643`). F-DLG-01-003 partly (rows `:45` and `:201` fixed; `:328-329` remain, F-DELTA-23-005). F-DLG-01-005 partly (a dated warning added to the latency ticket; internal detail still in the file, now flagged). F-DLG-01-006 to F-DLG-01-011 fixed in `Moyasar_API_Reference.md` (resolution rows verified against `moyasarRefund.ts:165-200` and the test at `moyasarRefund.test.ts:153-156`; webhook 503 deferral verified at `payment-webhook/index.ts:99-122`). F-EFL-03-003 partly (doc note only; the builder is unchanged).
- F-DLG-02-001, F-DLG-02-002, F-DLG-02-003, F-DLG-02-004, F-DLG-02-005 fixed or substantially fixed in `Moyasar_Static_IP_Proxy.md` (names verified at `moyasarVerify.ts:83`, `payment-initiate/index.ts:331`, `moyasar.ts:1132`; cancelled-orders guard row 117 verified); F-DLG-02-001 residual: two review-log entries still cite `index.ts:` line numbers. F-DLG-03-001 fixed (`functionRegion.ts:29-34` verified). F-DLG-03-003 partly (own-server price fixed here; the recommendation question is in the companion file).
- Not touched by this delta: F-DOC-11-003, F-DBM-07-S004, F-MLB-01-S001, F-DLG-04-005, F-EFL-03-002, F-GOV-03-016.

Worsened: none.

## Not verified

- Live state of any kind: no Production read was made. Statements such as online payment on, 19 paid orders, the refund job active, the deploy versions in WHATSAPP_LOGIN and SUPABASE_API_KEYS, and the hosted Auth phone format are taken from the documents and CLAUDE.md as the claims they are.
- Which of the 22 functions on the step 9 redeploy list still run pre-step-9 bundles (F-DELTA-23-006): needs a function-version listing.
- `WHATSAPP_LOGIN.md:325` says `whatsapp-test-config` went to v3 on 2026-08-23 and the redeploy table at `:878` says v5 dated 2026-08-23; they are compatible only if v4 and v5 were deployed the same day, which no document records.
- Arabic wording in `STAFF_MANUAL.md` and the Arabic status in `PLAY_STORE_SUBMISSION.md`: read for meaning only, not for native correctness.
- Moyasar's published statements quoted in `Moyasar_API_Reference.md` and the proxy document (refund caps, Allowed IPs page re-read 2026-11-25): not fetched; no network was used.
- The Data Safety question about deleting some data without deleting the account (`PLAY_STORE_SUBMISSION.md:607`): I found no partial-deletion path by name search, but the search is not exhaustive.
