# Findings: DOC-20

Package DOC-20: `docs/WHATSAPP_LOGIN.md` (931 lines), `docs/ZERO_TAP_SIGN_IN.md` (304), `docs/account-deletion-scheduler.md` (95), `docs/lazywait-delivery-open-questions.md` (208). Audited at the pinned commit `fe53628`; "current tree" is the default-branch tip `50a2241`. Between the two trees `ZERO_TAP_SIGN_IN.md` and `lazywait-delivery-open-questions.md` are byte-identical (`cmp`); `WHATSAPP_LOGIN.md` differs at lines 109 and 542 only; `account-deletion-scheduler.md` differs at line 12 and gains lines 96-146. Every line number below is the same in both trees unless stated.

No critical or high findings. Two medium findings, both in the Lazywait question log. Live-state claims (counts, versions, Meta status, Production deploy numbers) are not verified here and are marked in `results/notes/claims/DOC-20.md` for Phase 7. Migration versions are written by name and date only, to keep this file free of long digit runs.

### F-DOC-20-001 The open-questions log says the POS worker does not set `is_paid`; it has set it since 2026-11-19

- Severity: medium
- Aspect: documentation truth (code claim), money signal
- Where: docs/lazywait-delivery-open-questions.md:90-95 (Q7), 197-198 ("`is_paid` supported but not wired (Q7)"); same stale claim in supabase/functions/_shared/lazywait.ts:461-466 (comment on `isPaid`)
- Effective: yes
- What is wrong: Q7 says the builder supports `is_paid` and "the live worker deliberately does **not** set it", and the closing list repeats "`is_paid` supported but not wired". The worker passes it. `lazywait-sync` reads a captured-payment record and passes `isPaid: posIsPaid`; the commit history shows the change landed in two commits on 2026-11-19, a week after this document was last edited (2026-11-12).
- Evidence: `supabase/functions/lazywait-sync/index.ts:232-234`: "The fourth read is the captured-payment check behind `is_paid` (posPaidFlag.ts)"; `:325-328`: "`isPaid` is passed ONLY when the payment is certain (owner, 2026-11-19): an online order the row says is paid AND a captured payment record ... The ticket is created paid in the same call"; `:347`: `isPaid: posIsPaid,`. `git log` on `supabase/functions/_shared/posPaidFlag.ts` shows `eaab33c` (2026-11-19, "create a card order's POS ticket as paid, only when the payment is certain (#503)") and `72e9fdc` (2026-11-19, #508). Document text, line 92-93: "the builder supports it; the live worker deliberately does **not** set it." Search sanity check: the term `posIsPaid` was found at the cited line before concluding it is absent from the document.
- How to reproduce or confirm: `grep -n "isPaid" supabase/functions/lazywait-sync/index.ts`; `git log --format='%h %ad %s' --date=short -- docs/lazywait-delivery-open-questions.md` (last change 2026-11-12).
- Impact: a reader deciding whether a card order reaches the cashier marked paid is told the opposite of what the code does. The is_paid flag is the signal that tells a cashier not to collect cash, which CLAUDE.md section 6 treats as a financial decision; the document says that decision is still pending when it has been taken and wired.
- Confidence: confirmed (code and history quoted). Whether Production runs the version carrying it is a live-state fact for Phase 7.
- Suggested fix: direction only: add a dated note to Q7 and to the closing list stating the paid-only rule and pointing at `posPaidFlag.ts`; correct the matching code comment.
- Live step implied: none. Fixed since the pinned commit: no (same text at docs/lazywait-delivery-open-questions.md:90-95 and 197-198 in the current tree; `lazywait-sync/index.ts:418` still passes `isPaid: posIsPaid`).

### F-DOC-20-002 Q10 is described as inert because no modifier is mapped, but the add-on importer maps every imported modifier

- Severity: medium
- Aspect: documentation truth (money path), POS integration
- Where: docs/lazywait-delivery-open-questions.md:8-12 (header), 152-188 (Q10), esp. 174-179; migration `20260826_import_lazywait_addon_groups` (inside `import_lazywait_addon_groups`, insert at lines 195-198)
- Effective: yes
- What is wrong: the header calls Q10 "inert ... cannot activate until a modifier is mapped", and Q10 says "Zero of the three live modifiers carry a lazywait_addon_id, so addons[] is never emitted". That was true on 2026-08-24. Two days later a migration (applied to Production 2026-08-26 per CLAUDE.md section 8) added an importer that creates one `modifiers` row per (group, add-on) pair **with `lazywait_addon_id` set**, so every add-on imported from Lazywait is "mapped" the moment it exists. The document, last edited 2026-11-12, never mentions it. Q10 is the question of whether the POS sums `addons[].price`; if not, the ticket undercharges by the add-on total (the document's own words). The condition that was supposed to keep that exposure dormant is now met by default for any imported add-on.
- Evidence: `supabase/migrations/20260826…_import_lazywait_addon_groups.sql:193-198`: `insert into public.modifiers (group_id, name_en, name_ar, price, sort_order, is_active, lazywait_addon_id) values (... a.lazywait_id) returning id into v_mod_id;`. `supabase/functions/_shared/lazywait.ts:713-760` (`serializeCreateOrderItem`; price at 730, add-ons at 743): `price: round2(round2(it.unitPrice) - addonsTotal(mapped))` and `item.addons = mapped.map(...)`, so a mapped modifier changes the wire shape. Document 174-176: "Zero of the three live modifiers carry a `lazywait_addon_id`, so `addons[]` is never emitted." Positive control for the search: `lazywait_addon_id` is found in the earlier mapping migration `20260708_lazywait_catalog_mapping` as well, so the term works.
- How to reproduce or confirm: read the two cited ranges; on the local chain database `select count(*) from modifiers where lazywait_addon_id is not null` is 0 until the importer runs, so the live count is needed (Phase 7, aggregate only).
- Impact: if any imported add-on is orderable and a customer picks one, the POS ticket is built under the "POS sums add-ons" assumption that nobody has confirmed with Lazywait; a wrong assumption undercharges the ticket (not the customer). Today's reach is unknown because it depends on live data: how many modifiers carry a mapping and whether any order line has used one.
- Confidence: likely. What would settle it: a read-only live count of `modifiers.lazywait_addon_id is not null` and of `order_item_modifiers` joined to them, and Lazywait's answer to Q10.
- Suggested fix: direction only: replace "zero mapped" with a dated statement of the live count, say that the importer maps by default, and state whether Q10 is still unanswered with Lazywait.
- Live step implied: Phase 7 read-only count; the Lazywait question is an owner action. Fixed since the pinned commit: no (unchanged at docs/lazywait-delivery-open-questions.md:8-12 and 152-188).

### F-DOC-20-003 The scheduler doc named a migration file that does not exist; the replacement text is also wrong about the cron job

- Severity: low
- Aspect: documentation truth, runbook accuracy
- Where: docs/account-deletion-scheduler.md:12 (pinned); current tree line 12 (replacement)
- Effective: yes (pinned text); partly (current text)
- What is wrong: at the pinned commit line 12 says "Scheduler SQL: `supabase/migrations/20260716…_account_deletion_scheduler.sql`". No such file exists; there are three, `…160000_account_deletion_scheduler_auth.sql`, `…170000_account_deletion_scheduler_runtime.sql` and `…180000_account_deletion_scheduler_job.sql`. The current tree corrects the path list but adds that "the Production cron job itself is environment configuration created separately". That is not what the third file does: it schedules the job.
- Evidence: `ls supabase/migrations | grep 20260716` lists the three files above and not the named one. `supabase/migrations/20260716…_account_deletion_scheduler_job.sql:62-66`: `select cron.schedule('account-deletion-processor', '* * * * *', 'select public.invoke_account_deletion_processor();');`. The sentence the current doc repeats comes from `20260716…_account_deletion_scheduler_runtime.sql:4-7` ("The actual Production cron job and Vault entries are environment-specific operational configuration and are created separately"), which is itself stale next to the job file. The doc's own Rollback section (lines 41-44) unschedules a job the migration creates.
- How to reproduce or confirm: `grep -n "cron.schedule" supabase/migrations/20260716*.sql`.
- Impact: an operator rebuilding the scheduler from the document may skip the cron statement believing it is configured elsewhere, or search for a file that is not there. Small, because the job exists in Production.
- Confidence: confirmed
- Suggested fix: direction only: say the job migration both defines the helper and schedules the job; correct the runtime migration's header comment in a separate change.
- Live step implied: none. Fixed since the pinned commit: partly (path corrected at docs/account-deletion-scheduler.md:12 in the current tree; the cron statement is new and inaccurate).

### F-DOC-20-004 After the 2026-11-18 key cleanup the doc still describes the legacy key path and says the handler test pins both halves

- Severity: low
- Aspect: documentation truth (code and test claims)
- Where: docs/account-deletion-scheduler.md:14, 60-62, 86-89; supabase/functions/account-delete-scheduler/index.ts:1-6 (code comment)
- Effective: yes
- What is wrong: three statements disagree with the doc's own step 9 section and with the code. (a) Line 14: the gateway forwards "using its built-in service-role credential"; since step 9 it forwards with the opaque secret key, and answers 503 when only the legacy key exists (lines 57-62). (b) Lines 86-89 say the test pins "the forward to `account-delete-process` in both key formats (legacy: `apikey` and a bearer; opaque: `apikey` only ...)". The test now has no legacy forward case; a legacy-only environment is a 503 case. (c) Line 61: "`handler_test.ts` pins both" (the scheduler 503 and the processor no longer accepting `Bearer <service_role>`). `handler_test.ts` is the scheduler's test; the processor half is pinned in `_shared/apiKeys.test.ts`.
- Evidence: `supabase/functions/account-delete-scheduler/handler.ts:30-31`: `const serviceKey = secretKey(); if (!url || !serviceKey) return json({ error: 'scheduler_unavailable' }, 503);`; `handler_test.ts:123-141`: partial environments including `{ SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: LEGACY_KEY }` all expect 503; forward cases at `:185-246` assert `apikey` equals the opaque key and `Authorization` is null. `supabase/functions/_shared/apiKeys.test.ts:119`: "REFUSES the legacy Bearer service_role form"; `apiKeys.ts:117-132` (`isServiceCall`). `index.ts:1-6` of the scheduler still says it invokes the processor "with the built-in service-role bearer".
- How to reproduce or confirm: read the cited ranges; `grep -n "legacy" supabase/functions/account-delete-scheduler/handler_test.ts` finds only the comment and the 503 fixtures.
- Impact: a reader debugging a 403 from the processor after a key rotation is pointed at a legacy-key path that the code no longer has.
- Confidence: confirmed
- Suggested fix: direction only: rewrite lines 14 and 86-89 for the secret-key-only behaviour and name `apiKeys.test.ts` for the processor half.
- Live step implied: none. Fixed since the pinned commit: no (lines 14, 60-62 and 86-89 unchanged in the current tree).

### F-DOC-20-005 The login runbook lists a deleted file as part of the current surface

- Severity: low
- Aspect: documentation truth (file reference)
- Where: docs/WHATSAPP_LOGIN.md:109
- Effective: yes (pinned)
- What is wrong: section 3 lists `apps/mobile/src/features/profile/VerifyPhoneWhatsApp.tsx` as a changed/added file, "same Saudi field". The file was deleted on 2026-09-02 (the document says so at lines 576-581) and does not exist.
- Evidence: `ls apps/mobile/src/features/profile/VerifyPhoneWhatsApp.tsx` fails; the other ten files in the same list exist. Line 109 in the pinned tree: "`src/features/profile/VerifyPhoneWhatsApp.tsx` — same Saudi field."
- How to reproduce or confirm: `test -e apps/mobile/src/features/profile/VerifyPhoneWhatsApp.tsx`.
- Impact: a reader following the file list lands on a missing path; the contradiction sits 470 lines from the passage that explains it.
- Confidence: confirmed
- Suggested fix: direction only: strike through the entry as the current tree does.
- Live step implied: none. Fixed since the pinned commit: yes (current tree docs/WHATSAPP_LOGIN.md:109 strikes the name and says "Deleted 2026-09-02 ... no file by this name exists").

### F-DOC-20-006 The order gate is described as "NOT applied" and its effect as hypothetical

- Severity: low
- Aspect: documentation truth (live state, stale)
- Where: docs/WHATSAPP_LOGIN.md:542-561
- Effective: yes (pinned); partly (current)
- What is wrong: line 542 says the `phone_verified` order gate arrives with the 2026-11-12 server-input-bounds migration, "written 2026-11-12, NOT applied". The migration ledger records it applied on 2026-11-13 at 16:43 UTC (row 111). The paragraph at 555-561 then says "Those 5 would be refused" and that keeping the rule "is an owner decision"; those five accounts are refused now.
- Evidence: `docs/MIGRATIONS.md:171` (pinned tree): "`20261005…` (16:43:01 UTC, live ... ledger row 111, §57)". Code is in place: `supabase/migrations/20261005…_server_input_bounds.sql:471-477` raises `Please verify your phone number before placing an order.`; the same check survives in the later `20261012…_cancelled_orders_guard.sql:405-411`; app strings at `apps/mobile/src/i18n/strings.ts:22` and `:437` match the quoted English and Arabic.
- How to reproduce or confirm: read the cited ledger line and migration ranges.
- Impact: low; the statement understates what is live, and the "would be refused" sentence invites the owner to treat as pending a decision that already took effect.
- Confidence: confirmed (apply date from the ledger; live apply itself is a Phase 7 check)
- Suggested fix: direction only: update the status and re-date the measured counts.
- Live step implied: none. Fixed since the pinned commit: partly (current tree line 542 now says applied 2026-11-13, ledger row 111; lines 555-561 unchanged).

### F-DOC-20-007 The admin-test-function section is stale in four ways and ends in an ambiguous reference

- Severity: low
- Aspect: documentation truth, cross-references
- Where: docs/WHATSAPP_LOGIN.md:273-275, 317-322, 865
- Effective: yes
- What is wrong: (a) line 274 calls `payment-test-config` "still-frozen" in the list of functions that tested the role alone; it was fixed on 2026-08-24 under the exception recorded in CLAUDE.md section 6. (b) Lines 320-322 say "Not live yet. The deployed `whatsapp-test-config` is v2 from 2026-07-09 and predates this change"; the OWNER_ACTIONS ledger records v2 to v3 on 2026-08-23, and this same document's table at line 865 records v5 (2026-08-23) to v6 (2026-11-13). Line 907 gives a third figure, "last recorded v3". (c) The pointer "OWNER_ACTIONS.md §5, recorded in §16" resolves badly: OWNER_ACTIONS section 5 is "GitHub merge-quality enforcement", and this document has no section 16; the redeploy is row 6 in OWNER_ACTIONS section 16. (d) Line 317 states a fact about live accounts ("As of 2026-08-23 one of the two admin accounts has no verified factor").
- Evidence: `supabase/functions/_shared/adminAuth.ts:17-23`: "`payment-test-config` was fixed too, on 2026-08-24 ... NO admin Edge Function keeps the defect today."; `docs/OWNER_ACTIONS.md:783` ("**DONE 2026-08-23** ... `whatsapp-test-config` ..."), `:845` ("`whatsapp-test-config` | v2 | **v3**"), `:128` (section 5 title), `:765` (section 16 title); `docs/WHATSAPP_LOGIN.md:865`, `:907`.
- How to reproduce or confirm: read the cited lines.
- Impact: a reader cannot tell whether the AAL2 gate on the WhatsApp diagnostics endpoint is live; the code is correct (`whatsapp-test-config/index.ts:24-33` calls `is_admin` and `decideAdminAuthorization`), and the document's own table says it is deployed.
- Confidence: confirmed (the versions themselves are live facts for Phase 7)
- Suggested fix: direction only: add "Deployed 2026-08-23, again 2026-11-13" beside the "Not live yet" paragraph and give the cross-reference its file name.
- Live step implied: none. Fixed since the pinned commit: no (unchanged at lines 273-275, 317-322, 865, 907).

### F-DOC-20-008 The deploy history of `auth-send-sms-whatsapp` is stated three incompatible ways and a pre-deploy checklist is left in the future tense

- Severity: low
- Aspect: documentation truth (internal contradiction), runbook safety
- Where: docs/WHATSAPP_LOGIN.md:436, 449-462, 472, 866, 893-908, 617-625
- Effective: yes
- What is wrong: (a) Lines 436 and 472 say the hook shipped as version 2 on 2026-09-02, and lines 896-898 say "last recorded deploy v2, 2026-09-02". Lines 460 and 866 say Production ran **v4**, "deployed 2026-09-02". Both cannot be the one recorded state, and no line reconciles them. (b) Lines 893-908 ("What each one carries ...") are written as an instruction before a deploy ("Unless a deploy this document does not record has already happened, this redeploy also switches the limiter from fail-open to fail-closed. Read the live version before deploying.") but sit after the table headed "DONE 2026-11-13". (c) Line 449 says in the present tense "It fails OPEN on an RPC error, by design"; the supersession note follows in a blockquote, so a reader of the sentence alone gets the old behaviour. (d) Section 10 (lines 617-625) states "135 passed" and "Edge Functions deployed to prod: `auth-send-sms-whatsapp` (v1 ...), `whatsapp-test-config` (v2). Provider + login stay disabled" with no date; the figures are the 2026-07-10 state.
- Evidence: the quoted lines above; `supabase/functions/auth-send-sms-whatsapp/index.ts:124-133` is the fail-closed code the document's current claim rests on ("if (gateErr) { ... return hookError(503"). Cross-document: `docs/MIGRATIONS.md` row 77 says "version 2 on 2026-09-02".
- How to reproduce or confirm: read the cited lines in order.
- Impact: someone preparing the next redeploy of the login hook reads two version numbers for the same day and a checklist that says the work is still to do. Customer login is the only way in, so the read-the-live-version step the document itself asks for is the real safeguard; the contradiction makes it look unnecessary.
- Confidence: confirmed (contradiction); likely (v3 and v4 were two further deploys on the same day, unrecorded)
- Suggested fix: direction only: one dated deploy ledger for this function, and mark the 893-908 block as historical.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-20-009 "No legacy accounts" in the risks section contradicts the measured account counts in section 8

- Severity: low
- Aspect: documentation truth (internal contradiction)
- Where: docs/WHATSAPP_LOGIN.md:673-676 and 555-561
- Effective: yes
- What is wrong: section 11 says "No legacy accounts to migrate. Confirmed by the owner: there are no existing customer accounts to preserve ... Nothing is deleted by this change." Section 8 says that on 2026-11-12 there were 12 customer profiles, 5 of them not phone-verified (including accounts that were email-only, and one that placed a cash pickup order on 2026-09-26), and that an order-gate migration refuses those five. The first statement was true of the July launch decision; it is presented without a date and is contradicted by the later measurement.
- Evidence: lines 673-676 and 555-561 quoted above. Gate code: `supabase/migrations/20261005…_server_input_bounds.sql:471-477`.
- How to reproduce or confirm: read both passages; the counts are live data (Phase 7, aggregate only).
- Impact: an owner reading section 11 concludes that no existing customer can be affected by the verification gate, which section 8 shows is wrong for at least one account that has ordered before.
- Confidence: confirmed (contradiction); counts unverified here
- Suggested fix: direction only: date the section 11 statement and cross-refer to section 8.
- Live step implied: none (aggregate re-count at Phase 7). Fixed since the pinned commit: no.

### F-DOC-20-010 The "fails closed" claim for the login limiter holds for an RPC error but not for an empty result

- Severity: info
- Aspect: failure handling, truth of comments
- Where: docs/WHATSAPP_LOGIN.md:449-462, 714-742 (claim); supabase/functions/auth-send-sms-whatsapp/index.ts:117-139 (code)
- Effective: yes (code), unreachable with the current RPC
- What is wrong: the document says the limiter "now fails CLOSED". The code refuses on `gateErr`, but then reads `const gate = Array.isArray(gateRows) ? gateRows[0] : gateRows; if (gate && gate.allowed === false) { ... 429 }`. If the RPC returned no row, `gate` would be undefined and the send would proceed with no reservation (and no release, since `gate?.reservation_id` is falsy).
- Evidence: `otp_reserve_send` (`supabase/migrations/20260831…_otp_login_rate_limit.sql:112-146`) returns exactly one row on every path: each refusal does `return query select false, ...; return;` and the success path ends `return query select true, 'ok', v_id;`. So today no empty result exists. Known-positive check: all four `return query` statements found in the cited range.
- How to reproduce or confirm: read the function; on the local clone, call it for a fresh number and for a number inside its cooldown and count rows (one each).
- Impact: none today; it becomes live only if the function is changed to return nothing for some case (for example, a future early `return;`).
- Confidence: confirmed (code reading); no live behaviour change
- Suggested fix: direction only: treat a missing gate row the same as an error; or state the one-row contract in the document and the test.
- Live step implied: none (a fix would be a function redeploy). Fixed since the pinned commit: no (same code and text in the current tree).

### F-DOC-20-011 The Zero-Tap design lists the Expo SDK 58 upgrade as step 1; the app is already on it

- Severity: low
- Aspect: documentation truth (stale prerequisite)
- Where: docs/ZERO_TAP_SIGN_IN.md:243-244 (Section 8, step 1)
- Effective: yes
- What is wrong: "1. The Expo SDK 58 upgrade first. The module is written once, against the SDK that ships it." The upgrade merged on 2026-11-11 (#430), the day this proposal merged (#429), and the app depends on `expo ~58.0.23`.
- Evidence: `apps/mobile/package.json:23`: `"expo": "~58.0.23"`; `git log -S'"expo": "~58' -- apps/mobile/package.json` gives `8bb5cde 2026-11-11 Upgrade the app to Expo SDK 58 ... (#430)`; `docs/ARCHITECTURE.md:48` says "SDK 58 since 2026-11-10".
- How to reproduce or confirm: the two commands above.
- Impact: schedule only; the build plan has one fewer step than written.
- Confidence: confirmed
- Suggested fix: direction only: mark step 1 done.
- Live step implied: none. Fixed since the pinned commit: no (the document is identical in the current tree).

### F-DOC-20-012 Zero-Tap design: claims that could not be matched to a source, and what was verified

- Severity: info
- Aspect: documentation truth (external claims)
- Where: docs/ZERO_TAP_SIGN_IN.md:68-74, 108-110, 111-114
- Effective: unknown
- What is wrong: nothing is wrong that I could show. Recorded so that the register is honest about gaps. Verified today (2026-11-25) against the live Google and Android pages: the enforcement sentence ("From April 2027, apps that support user sign-in ... must support Zero-Tap Sign-In restoration"), the Block Store cut-off of 30 September 2026, the "identity context ... is sufficient" sentence, the "device-to-device restoration provides strong proof of possession" sentence, the Android 9 / Play services 24.22 / `androidx.credentials` 1.5.0 minimums, `allowBackup` independence of key transfer and the cloud-test caveat, `uv = false`, `userHandle` identification, the dual clear, and that push tokens are not restored. Not matched: the quoted phrase "Restore Credentials supports only one account per app" (not found on the implementation page; it may be on the overview page); "1.6.0 is the current stable release" (the implementation page now shows 1.7.0-alpha03 and recommends the latest stable, without naming it). Repository claims verified: `secureSessionStorage.ts:15-23, 38` (keystore class and the quoted sentence), `app.json:31` (`allowBackup: false`), `usePushDeviceSync` present, `account-delete-process` present, `admin_push_subscriptions` has row-level security on and client grants revoked (`...admin_push_subscriptions.sql:105,108`), `docs/RECORD_OF_PROCESSING.md` exists, `expo-restore-credentials` first published 2026-10-30 (npm registry `time.created`). No restore-credentials code exists in the tree (case-insensitive search for "restore credential" over the whole tree outside node_modules and this audit directory; the positive control is that the same search returns this document and `GO_LIVE_READINESS.md`, and no source file).
- Evidence: fetches and commands as listed; the Google page is a moving target and the document dates its own reading.
- How to reproduce or confirm: open the three cited Google and Android pages.
- Impact: none; informational. The document's status banner ("PROPOSED ... Nothing here is built") is accurate.
- Confidence: confirmed for the verified items; unknown for the two unmatched quotes
- Suggested fix: direction only: none required.
- Live step implied: none. Fixed since the pinned commit: not applicable (document unchanged).

### F-DOC-20-013 Two present-tense gating claims point at a builder nothing calls, and a to-do list describes finished work

- Severity: low
- Aspect: documentation truth, dead code
- Where: docs/lazywait-delivery-open-questions.md:69-73 (Q3), 85-89 (Q6), 200-208; supabase/functions/_shared/lazywaitApi.ts:30-38, 356-374, 444
- Effective: yes
- What is wrong: Q3 and Q6 say the coordinate and delivery-fee fields "stay gated behind `allowAssumedFields` (default OFF)". That flag exists only in `serializeCreateOrder` in `lazywaitApi.ts`, which has no production caller (only its own test file imports it). The live builder, `buildCreateOrderPayload` in `lazywait.ts`, has no `allowAssumedFields` and sends `order_delivery_fee` whenever the order is a delivery and the fee is above zero, so Q6's "nothing about the money fields is being sent today" is contradicted by Q9 two paragraphs later and by the code. The closing section (lines 200-208) lists as future work "Relax `set_lazywait_initial_sync` ..." and "Extend `buildCreateOrderPayload` to build a delivery payload", both done on 2026-08-27 as the header at lines 3-12 and 27-32 says.
- Evidence: `supabase/functions/_shared/lazywait.ts:1014-1017`: `const fee = round2(Number(m.deliveryFee ?? 0)); if (isDelivery && fee > 0) payload.order_delivery_fee = fee;` (no gate); `grep -rn lazywaitApi supabase src apps/mobile/src` shows no importer other than the module itself and `lazywaitApi.test.ts`; `lazywait.ts:491-495` states coordinates "are deliberately NOT part of this type". Search control: the same grep finds the two comment mentions, so the pattern matches.
- How to reproduce or confirm: the grep above; read Q6 beside Q9.
- Impact: a reader weighing whether the fee reaches the POS gets the wrong answer from Q6; the dead builder reads as a safety gate that does not protect the live path.
- Confidence: confirmed
- Suggested fix: direction only: mark Q3 and Q6's gating sentences historical, and remove or label `serializeCreateOrder` as unused (a separate dead-code item for the owner of that file).
- Live step implied: none. Fixed since the pinned commit: no (document identical in the current tree).
