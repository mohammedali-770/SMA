# DOW-01 slice 1 findings: docs/OWNER_ACTIONS.md lines 1-1406

Package file: `docs/OWNER_ACTIONS.md` (5791 lines, blob dc509ecf7879). Slice 1 of 4, lines 1-1406, read in full in six consecutive ranges: 1-240, 241-500, 501-760, 761-1010, 1011-1210, 1211-1410 (the last read ran four lines past the slice, to 1410; lines 1407-1410 were not audited here and belong to slice 2). Cross-references were resolved by reading other lines of the same file and other files; those reads are named in each finding.

Method. The slice covers sections 1 to 22 (up to the middle of section 22). I read every line, then checked each checkable claim against the pinned tree (`wt/auditplan`, the plan commit on top of `fe53628`) and against the current tree (`wt/auditcur3`, `50a2241`). Lines 1-1410 of the document are byte-identical in the two trees (`diff` of `sed -n 1,1410p` printed nothing), so every statement below that is wrong in the pinned file is equally wrong today, and "Fixed since" is "no" throughout unless the cited code changed.

What was checked and found true (no finding): section 5 status-check names against the emitted job names (`.github/workflows/production-gates.yml:26,98,124`, `design-system.yml:64`, `sql-suites.yml:232`, `docs.yml:44`); section 15 workflow claims (`function-drift.yml` has `workflow_dispatch` only, `permissions: contents: read` at lines 45-48; `deploy-functions.yml` default function list empty at line 53, `DEPLOY` confirmation at line 94, seven payment functions as `all` at line 47, `verify_jwt` read from `supabase/config.toml` at lines 134-151); section 16 admin-gate claims (`lazywait-catalog/index.ts:36-39` asks `is_admin`; `StaffMfaGate.tsx:36-55` handles `needs_enrollment`; `is_branch_operator` and `is_call_center` carry the comment "Intentionally does not require aal2" in the ops_branch_scoping migration (2026-08-20, line 143 and 145)); section 10 push claims (`DEFAULT_DEVICE_PREFS` is `promosEnabled: false` at `notificationPolicy.ts:107`; `notification_log.send_status` defaults to `'processing'` at the push_notifications migration (2026-07-14, line 78) and the test and broadcast inserts at `push-dispatch/index.ts:500,533` set no status, so the "cosmetic known issue" at line 537 is still real; `AbortSignal.timeout(EXPO_SEND_TIMEOUT_MS)` at `push-dispatch/index.ts:224`, constant 10 000 at line 66); section 11 source-map behaviour (`webExportSourceMaps.js:187,191` print the warning and success text; leak check returns exit code 1 at the end); every relative link and every referenced file and heading in other documents resolves (`BACKUP_RECOVERY.md` sections 1-3, 6, 7; `MIGRATIONS.md` sections 28, 32, 35, 36, 53; `DISCOUNTS_CAMPAIGNS.md` "Part 2"; `LAZYWAIT.md` headings; `SUPABASE_API_KEYS.md` section 3 "Progress"; the OWNER_ACTIONS sections 34, 35, 38, 39, 42, 44, 47 and steps 47.4 and 47.16). The phone-shaped string at line 1334 is a fixture on `scripts/test-phone-allowlist.json`.

Not verifiable offline, left for Phase 7 (all claims about live state): required-check configuration at lines 164-214; plan, database size and backup state at lines 66-103; deployed function versions and read-back hashes in sections 16, 19, 20, 22; counts of admins and TOTP factors at lines 926-930; branch and menu counts in section 19; whether this repository is public (line 710, "this repository is public"); account-level token scope (lines 699-708); the number of Supabase projects (line 705).

## Findings

### F-DOW-01-S1-001 The file's own header and opening sentence describe a different document

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:3`, `:5`
- Effective: yes
- What is wrong: line 3 says the file was "Updated 2026-08-24". The slice alone records decisions dated 2026-11-11, 2026-11-12 and 2026-11-18 (lines 32-45, 527, 546, 959-966), and the file runs to section 61 with later dates. Line 5 says "Historical solved items remain available in Git/PR history; they are not repeated here as if they were still open." The slice repeats solved items at length, several under a "closed" or "done" heading: section 12 ("resolved 2026-08-12"), section 18's resolved ledger contradiction, section 19's three "Closed" blocks, section 21 ("APPLIED ... (closed)") and section 22's apply and deploy tables. The sentence is the reader's instruction for how to treat everything below it, and it is untrue of the file.
- Evidence: `docs/OWNER_ACTIONS.md:3`: `> **Updated 2026-08-24.** This file lists work that cannot be completed safely ...`. Line 5: `Historical solved items remain available in Git/PR history; they are not repeated here as if they were still open.` Section headings at lines 556, 1329, 1372 (`APPLIED + DEPLOYED 2026-08-27`). `git log -1 -- docs/OWNER_ACTIONS.md` in the current tree: last edit 2026-11-25.
- How to reproduce or confirm: `sed -n 3,5p docs/OWNER_ACTIONS.md`; `grep -n "2026-11" docs/OWNER_ACTIONS.md | head`.
- Impact: a reader who trusts line 3 treats sections written after 2026-08-24 as out-of-date, and one who trusts line 5 skips the dated "superseded" banners the file uses to mark current from historical.
- Confidence: confirmed
- Suggested fix: date the header by the last edit or drop the date, and say that closed sections are kept as the apply and deploy record.
- Live step implied: none
- Fixed since the pinned commit: no. Lines 3 and 5 are identical at `50a2241`.

### F-DOW-01-S1-002 "Still true on 2026-11-12" says the payment catches show the provider's English error text; they have shown a localised message since 2026-11-19

- Severity: low
- Aspect: Documentation truth, customer-facing messaging
- Where: `docs/OWNER_ACTIONS.md:521-530`
- Effective: yes
- What is wrong: lines 521-525 say "a customer who hits a payment failure can still be shown the provider's raw error text, which is written for developers ... and is not translated", and lines 527-530 add "Still true on 2026-11-12, on the Moyasar-only branch: the catches in `runOnlinePayment` and `verifyPaymentSession` still show `payment-initiate`'s English error text." Both catches now build their message with `failureMessage(e, t, ...)`, which returns `t(messageKey)`, a translated key. The dated sentence was true on its date and is now false, and nothing marks it as superseded, so it reads as the current state and as an open defect.
- Evidence: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:975` (pinned) `message: failureMessage(e, t, { subsystem: 'payment', op: 'initiate', fallbackKey: 'payFailed' }),` and `:1039` `message: failureMessage(e, t, { subsystem: 'payment', op: 'verify', fallbackKey: 'payUnknown' }),`; current tree lines 1021 and 1085. `apps/mobile/src/lib/errors/reportFailure.ts` `failureMessage` returns `t(reportFailure(err, options).messageKey)`. `git log -S"fallbackKey: 'payFailed'"` dates the change to commit db6aa8f, 2026-11-19. The comment at `CheckoutScreen.tsx:1033` reads "Localized, as in the catch in runOnlinePayment above".
- How to reproduce or confirm: open the two lines above; `git log --format='%h %ad' --date=short -S"fallbackKey: 'payFailed'" -- apps/mobile/src/features/checkout/CheckoutScreen.tsx`.
- Impact: an owner or agent reading this can decide a display fix is still needed, or can approve unneeded work; the "Consequence, stated plainly" paragraph is an open-defect claim with no live defect behind it. Whether a given provider message can still reach a customer through a different branch of `failureMessage` was not examined and is outside this slice.
- Confidence: confirmed for the two catch sites; unknown for other paths.
- Suggested fix: mark the 2026-11-12 sentence superseded by the 2026-11-19 change, or delete the paragraph.
- Live step implied: none
- Fixed since the pinned commit: the code was fixed before the pinned commit (2026-11-19); the document was not corrected in either tree (lines 521-530 identical at `50a2241`).

### F-DOW-01-S1-003 "Note for CI" says the payments ownership rule fires nothing for the mobile app; the rule has listed the mobile payment paths since 2026-11-12

- Severity: low
- Aspect: Documentation truth, change control (X18)
- Where: `docs/OWNER_ACTIONS.md:532-535`
- Effective: yes
- What is wrong: the note says the `payments` ownership rule "covers only `supabase/functions/payment-*`, `tap-*` and the shared payment helpers. A freeze-touching change in the **mobile** app fires no rule at all ... Worth widening the rule if these keep appearing." The rule was widened. It lists `apps/mobile/src/app/payment/**`, `PaymentWebView*.tsx`, `apps/mobile/src/features/checkout/CheckoutScreen.tsx` and four more checkout paths, and its own `why` text records that a branch once took a self-declared exception in `CheckoutScreen` and "CI had nothing to say about it". The widening is in commit c15928c (#446, 2026-11-12), the same commit that wrote the "Still true on 2026-11-12" sentence five lines above.
- Evidence: `docs/ownership.json` payments rule, `sources` lines 37-42: `"apps/mobile/src/app/payment/**"`, `"apps/mobile/src/components/PaymentWebView*.tsx"`, `"apps/mobile/src/features/checkout/CheckoutScreen.tsx"`. Current tree: lines 39 and 41. `git log -S"CheckoutScreen.tsx" -- docs/ownership.json` returns c15928c.
- How to reproduce or confirm: `grep -n "CheckoutScreen" docs/ownership.json`. Search validated on a known positive: `grep -c "supabase/functions/payment-" docs/ownership.json` is non-zero.
- Impact: tells a reader that a control is missing when it exists, so the freeze and approval discussion in section 10 under-states what CI already enforces. Read together with DOC-21's finding that any one listed document satisfies a rule, the rule is weaker than "fires", but that is a different defect.
- Confidence: confirmed
- Suggested fix: replace the note with a statement of what the rule covers now, or delete it.
- Live step implied: none
- Fixed since the pinned commit: no (lines 532-535 identical at `50a2241`; the rule itself is unchanged for these paths).

### F-DOW-01-S1-004 Section 10 still says the 10-second Expo send timeout is "not live until `push-dispatch` is redeployed"; the file records two later deploys from source that contains it

- Severity: low
- Aspect: Documentation truth, live state (Phase 7 candidate)
- Where: `docs/OWNER_ACTIONS.md:311`, `:313`, `:344-348`
- Effective: yes
- What is wrong: the subsection is titled "written 2026-11-11, live only after a `push-dispatch` deploy" and its status reads "SOURCE CONFIRMED; not live until `push-dispatch` is redeployed". Line 346 says "The live version was not read for this change." The timeout landed in commit 35a3528 (#439, 2026-11-12). The same file later records `push-dispatch` v9 deployed 2026-11-13 "read back byte-identical to the merged source" (section 51, pinned line 5150) and v10 deployed 2026-11-18 from `0dd6a20` with its eight bundle files read back (pinned lines 5521-5526). 35a3528 is an ancestor of 0dd6a20 (`git merge-base --is-ancestor`), so v10 at least carries `AbortSignal.timeout(EXPO_SEND_TIMEOUT_MS)`. The subsection was never updated, so it still tells the owner a deploy is pending, and still lists the "deploy is a section 5 action" step.
- Evidence: `docs/OWNER_ACTIONS.md:313`: `**Status:** SOURCE CONFIRMED; not live until `push-dispatch` is redeployed.` `push-dispatch/index.ts:66` `export const EXPO_SEND_TIMEOUT_MS = 10_000;` and `:224` `signal: AbortSignal.timeout(EXPO_SEND_TIMEOUT_MS),`. `git merge-base --is-ancestor 35a3528 0dd6a20` succeeds.
- How to reproduce or confirm: read lines 311-348, then `grep -n "push-dispatch. v9\|as version 10" docs/OWNER_ACTIONS.md`. Whether the deployed function is actually v10 today is unknown from the tree; it needs a live read of the function version and bundle (Phase 7).
- Impact: an owner can approve a redundant deploy of a live customer channel, or misjudge how a stalled Expo send behaves in production (the doc says it still hangs).
- Confidence: likely (the deploy records are the file's own claims; the live version was not read).
- Suggested fix: mark the subsection live from the first later deploy, keep the behaviour description.
- Live step implied: none for the document fix; a live function-version read would settle it.
- Fixed since the pinned commit: no (lines 311-348 identical at `50a2241`; the later deploy records are also in the current file).

### F-DOW-01-S1-005 Section 12 labels a 79-file, 85-row ledger snapshot "Current verified snapshot", and says MIGRATIONS.md is 137 KB

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:556-574`
- Effective: yes
- What is wrong: the section is titled "resolved 2026-08-12" and its list is introduced with "Current verified snapshot:", giving 79 repository migration files, 85 live history rows and latest version 20260810 (the digits are in the file). The repository holds 162 migration files at the pinned commit and 169 in the current tree. Line 574 says "The 137 KB `MIGRATIONS.md` historical ledger"; the file is 816 093 bytes at the pinned commit and 923 902 bytes now. `CLAUDE.md` section 8 carries the live counts and says never to extend a dated count by arithmetic, so the number is bounded in time, but the word "Current" is not.
- Evidence: `docs/OWNER_ACTIONS.md:562-566`: `Current verified snapshot:` / `- repository migration files: **79**;` / `- live ... rows: **85**;`. `ls supabase/migrations/*.sql | wc -l` gives 162 (pinned) and 169 (current). `wc -c docs/MIGRATIONS.md` gives 816093 (pinned) and 923902 (current).
- How to reproduce or confirm: the two commands above.
- Impact: low; the section is marked resolved and dated. It is a stale present-tense label in a register the file calls "Current Decision Register".
- Confidence: confirmed
- Suggested fix: relabel as "Snapshot on 2026-08-12" and drop the KB figure or recompute it.
- Live step implied: none
- Fixed since the pinned commit: no (lines 556-574 identical at `50a2241`).

### F-DOW-01-S1-006 Section 16 cites path:line locations that no longer resolve, and says "three consequences" before five bullets

- Severity: low
- Aspect: Documentation truth, references (X17)
- Where: `docs/OWNER_ACTIONS.md:903-904`, `:907`, `:921-922`, `:836-838`
- Effective: yes
- What is wrong: four things.
  1. Line 903-904 cites `index.ts:198-204` for `profile?.role === 'admin' ? user.id : null`. That is the pre-fix code; the file now carries it only inside a comment block at `push-dispatch/index.ts:268` (pinned) and `:317` (current), and lines 198-204 are unrelated send code.
  2. Line 907 cites `supabase/config.toml:43-44` for `verify_jwt = false` on `push-dispatch`. The setting is at lines 47-48 (both trees).
  3. Lines 921-922 cite `docs/SECURITY_REVIEW.md` `:107, :181, :206, :295` as the places that call `push-dispatch` an inert stub. At the pinned commit the lines that say so are 143, 239-240, 264 and 353 (a 36-line correction note was added at the top, lines 23-34), and the cited lines are about other things (line 107 "still needs a valid signature + amount match", 181 about `legacyKeyGuard`, 206 about auto-refresh, 295 a summary sentence). The correction note at `docs/SECURITY_REVIEW.md:23-25` names the four places by section (4, 8, 9 and the closing risk list), not by line.
  4. Line 836 says "Three consequences the owner should hold:" and five top-level bullets follow (lines 838, 867, 902, 921, 926).
- Evidence: `grep -n "role === 'admin'" supabase/functions/push-dispatch/index.ts` gives 268 (pinned) and 317 (current), both inside a block comment. `grep -n "functions.push-dispatch" -A1 supabase/config.toml` gives 47-48. `grep -n "push-dispatch" docs/SECURITY_REVIEW.md` gives 23, 24, 34, 37, 143, 239, 264, 353; `sed -n 107p` and the other three cited lines contain no mention of `push-dispatch`. Positive control for the search: line 143 matches.
- How to reproduce or confirm: the commands above.
- Impact: a reader trying to confirm the history of the AAL1 broadcast defect lands on unrelated lines; the historical claim itself (the old check, the `verify_jwt = false` setting) is correct.
- Confidence: confirmed
- Suggested fix: cite by symbol or heading rather than line; fix the count word.
- Live step implied: none
- Fixed since the pinned commit: no (lines identical at `50a2241`).

### F-DOW-01-S1-007 Section 17 says the `lazywait-sync` deploy "remains held", and its supersession banner dates the release to 2026-11-18; sections 19 to 22 record the deploys in August

- Severity: low
- Aspect: Contradiction inside one document (X17)
- Where: `docs/OWNER_ACTIONS.md:959-966`, `:968-969`, `:1014-1021` against `:1191-1202`, `:1231`, `:1321`, `:1378-1379`
- Effective: yes
- What is wrong: section 17's body, written 2026-08-24, says "The `lazywait-sync` deploy remains held" (line 968) and "Option 3 remains the current state" (line 1018), meaning hold the deploy. Section 19 records `lazywait-sync` redeployed as v3 on 2026-08-25 (line 1191), v4 on 2026-08-26 (line 1231), v5 on 2026-08-26 (line 1321) and v6 on 2026-08-27 (line 1379), and states at lines 1195-1202 that the v3 deploy shipped add-on and modifier support. The banner added at lines 959-966 says "Superseded 2026-11-18: the deploy is no longer held ... `lazywait-sync` v14 already carried the unmapped-modifier fold-in ... deployed as v15", which implies the hold ran until November. A reader of section 17 alone gets the wrong date and the wrong reason for the release; the banner also does not say that option 3 ended on 2026-08-25. The heat-level decision (option 1) is stated to be open, and section 19 line 1209 says heat level now reaches the kitchen as `details` text, which is option 2 live.
- Evidence: `docs/OWNER_ACTIONS.md:968`: `**Status:** OWNER DECISION, narrowed. **The `lazywait-sync` deploy remains held —`; line 1018: `Option 3 remains the current state, chosen by the owner on 2026-08-24`; line 1191: `**Closed 2026-08-25 — `lazywait-sync` redeployed (version 3).**`.
- How to reproduce or confirm: read the five line ranges; the banner and the body are 9 lines apart.
- Impact: low. The section is under a supersession banner, but the banner's account of why and when is inconsistent with the rest of the register, which is what an owner uses to decide whether a deploy is still pending.
- Confidence: confirmed
- Suggested fix: add to the banner that the hold ended with the 2026-08-25 deploy (section 19) and that the November inventory only found the fold-in already live.
- Live step implied: none
- Fixed since the pinned commit: no (identical at `50a2241`).

### F-DOW-01-S1-008 "`google-services.json` ... contains no secret" omits that it holds a Google API key

- Severity: info
- Aspect: Secrets and data boundaries (X03), documentation truth
- Where: `docs/OWNER_ACTIONS.md:297` (`contains no secret`), `:539` (`client-visible config and is safe to commit`)
- Effective: yes
- What is wrong: `apps/mobile/google-services.json` contains a `current_key` entry that starts `AIza` (first four characters recorded, per plan rule 5). That is a Firebase client API key, designed to ship in the app, so committing it is normal and line 539's "client-visible config" is the accurate description. Line 297's "contains no secret" is true only in that sense. Secret scanners flag the pattern, and whether the key is restricted to the app's package name and the Firebase APIs in Google Cloud is not stated anywhere in the slice and cannot be seen from the tree.
- Evidence: `apps/mobile/google-services.json:18` `"current_key": "AIza…"` (value shortened); line 12 `"package_name": "sa.com.spicymeal.app"`.
- How to reproduce or confirm: `grep -n current_key apps/mobile/google-services.json`. Whether the key has application and API restrictions is unknown (Google Cloud console).
- Impact: none by itself; an unrestricted key could be used for billing abuse of Firebase and Google APIs.
- Confidence: confirmed for the key's presence; suspected for the missing restriction.
- Suggested fix: say "a public client API key, no private credential" and record whether it is restricted.
- Live step implied: a check of the key's restrictions in the Google Cloud console, owner action.
- Fixed since the pinned commit: no (file and lines unchanged at `50a2241`).
