# DOC-06 findings: `docs/GO_LIVE_READINESS.md`

Package file: `docs/GO_LIVE_READINESS.md` (581 lines at the pinned commit, blob fb917cca3d76; 582 lines in the current tree at 50a2241, blob 6369b2a50b65). Read in two slices (1-231 by slice 1, 232-581 by slice 2). The package has no code units (`units.tsv` has no DOC-06 row). No critical or high finding.

Consolidation. 26 slice findings became 25 here: the two slice findings about the identifier B8 naming two rows were merged (F-DOC-06-009), and the banner and closing-paragraph freshness findings were merged (F-DOC-06-011). Three cross-slice contradictions were read by the consolidator in both places and added or sharpened: F-DOC-06-002 (new), F-DOC-06-003 and F-DOC-06-025 (G6 against G8). Current-tree line numbers are the pinned number for lines 1-286 and pinned plus one from line 287 on, except where stated. "Fixed since the pinned commit" is judged against `auditcur3` at 50a2241. Claims about live Production were not checked (Phase 7).

Old id to new id: S1-001 to 001; new 002; S1-002 and S2-010 to 003 and 022; S2-001 to 004; S2-002 to 005; S2-003 to 006; S2-004 to 007; S1-004 to 008; S1-005 and S2-006 to 009; S1-006 to 010; S1-007 and S2-009 to 011; S1-003 to 012; S1-008 to 013; S1-009 to 014; S1-010 to 015; S1-011 to 016; S1-012 to 017; S1-013 to 018; S2-005 to 019; S2-007 to 020; S2-008 to 021; S2-011 to 023; S1-015 to 024; S1-014 to 025.

### F-DOC-06-001 G5 (and the "cash launch" gate) says nothing live promises card payment, while the repository's newest read says online payment is on

- Severity: medium
- Aspect: Documentation truth (X17), legal and store (X19), payments
- Where: `docs/GO_LIVE_READINESS.md:179` (G5); contradicted by `:175-176` in the current tree and by `docs/OWNER_ACTIONS.md:4358`, `:6143` (current tree)
- Effective: yes (the text is present in both trees)
- What is wrong: G5 is marked "✅ for a cash launch" and ends "Still ✅ for a cash launch: nothing live yet promises card payment". The current G1 cell (line 175) and `OWNER_ACTIONS.md` state that on 2026-11-24 `online_payment_enabled` was TRUE and 19 online orders were paid. G5 itself says the four legal documents "must change before online payment is switched on" and that the plan publishes them first. Whether that happened is recorded nowhere: `OWNER_ACTIONS.md:6143` says it is "not known from the repository". The gate row shows green on the one question (do the customer documents match behaviour) that its own text says must be re-checked first.
- Evidence: line 179: `**Re-check this the moment a payment provider is chosen**, since both documents promise to be updated *before* the option appears.` and `Still ✅ for a cash launch: nothing live yet promises card payment.` Current line 175: `app_settings.online_payment_enabled is **true**, the payment-refund-worker cron job is **active**, and 19 online orders have payment_status paid`. `OWNER_ACTIONS.md:6143`: `whether the live privacy_policy, payment_policy, cancellation_refund_policy and terms_conditions have been edited to name Moyasar` is not known.
- How to reproduce or confirm: `sed -n 175p` and `sed -n 179p` of the file in the current tree; in Phase 7 read `legal_documents` version and effective date for the four documents (catalog and version only).
- Impact: an owner reading the go-live gate sees G5 green while customers may be paying by card under documents that say "Online card payment is not currently available". The legal exposure sits in the live documents (X19), not in this file, but this file is the control that should have caught it.
- Confidence: confirmed for the document contradiction; unknown for the live documents (Phase 7).
- Suggested fix: direction only. Re-mark G5 against the live `legal_documents` rows and say the date; remove "nothing live yet promises card payment".
- Live step implied: none for the document; a corrected legal text is a section 5 write.
- Fixed since the pinned commit: no. G1 and G2 were updated (current lines 175-176); G5 (179) is unchanged in the current tree.

### F-DOC-06-002 The sign-off block still describes the system as a cash system "end to end"; the G1 row (same file) now records online payment on and 19 paid card orders

- Severity: medium
- Aspect: Documentation truth, contradiction inside one document, payments (cross-slice finding, added at consolidation)
- Where: `docs/GO_LIVE_READINESS.md:442-446` and `:450` (go/no-go summary), `:552`; contradicted by `:175-176` (G1, G2). In the current tree the summary is at `:445-447`, `:451`, and the G1 and G2 reads are at `:175-176`.
- Effective: yes
- What is wrong: the go/no-go summary, the block the owner signs at the end of the file, frames the whole decision as "cash-only, or card at launch?" and asserts "The system today _is_ a cash system and enforces it end to end - 66 of 68 orders are `payment_status='pending'` and the only two `paid` are comped zero-total". That figure is a 2026-09 live read. The newest dated reading in the same file (current G1, 2026-11-24) says online payment is switched on and 19 online orders are paid, which makes the sentence false as a description of the system today and makes "A cash launch is coherent now" an unanswered question. The summary also says a card launch "is not compatible with a one-week go-live" and lists the Moyasar items only as an "Additionally" paragraph, though the provider was decided on 2026-11-11 (G1) and the sign-off line at `:574` has not been revisited. Slice 1 and slice 2 each saw half of this (G5 green; stale blocker counts) and neither saw that the sign-off premise itself is contradicted.
- Evidence: pinned `:444-446`: `The system today *is* a cash system and enforces it end to end - 66 of 68 orders are payment_status='pending' and the only two paid are comped zero-total. A cash launch is coherent now.` Current `:175`: `app_settings.online_payment_enabled is **true** ... and 19 online orders have payment_status paid`. Both read directly by the consolidator in both trees; the summary text is byte-identical (shifted one line).
- How to reproduce or confirm: read `:442-446` against `:175` in the current tree.
- Impact: the decision-maker reads a cash-system premise in the block the sign-off sits under, while the payment path is live. This is the "a document that would mislead an operator" case, on the one question the sign-off exists to settle.
- Confidence: confirmed (document contradiction). The live values are the repository's own record, not re-read.
- Suggested fix: direction only. Make the first line of the summary a dated statement of whether online payment is on, and either re-do or remove the cash-launch framing.
- Live step implied: none for the text; re-reading the switch and the paid-order count is a read-only Phase 7 step.
- Fixed since the pinned commit: no.

### F-DOC-06-003 G7 contradicts itself and G2: "FROZEN under section 6", "refund job's cron is still inactive", and a "known gap" that has a surface

- Severity: medium
- Aspect: Documentation truth (X17), payments
- Where: `docs/GO_LIVE_READINESS.md:181` (G7) against `:176` (G2, current tree). See also F-DOC-06-022 for the same claim in the bullets and the summary.
- Effective: yes
- What is wrong: G7 opens with "no admin screen calls it and `order_refunds` is not read anywhere in `src/` or `apps/`. ... FROZEN under section 6, so recorded rather than fixed". The same cell later says a Live Orders card was built and is live since 2026-11-17, and ends "The refund job's cron is still inactive". The current G2 (line 176) says the refund job "was switched on 2026-11-19 04:47 UTC and read active 2026-11-24". The freeze was lifted for Moyasar on 2026-11-11 (G1). The cell is a chronological patchwork whose first and last sentences disagree, and its last sentence is false against the newest reading in the same file.
- Evidence: line 181: `FROZEN under §6, so recorded rather than fixed`; `The refund job's cron is still inactive.` Code: the literal claim is true (no file under `src/` or `apps/` names `list_failed_order_refunds` or `order_refunds`; positive control, the same grep for `list_payments_needing_attention` finds `src/lib/api.ts:716` in the pinned tree and `:769` in the current), but the surface exists under a different RPC: `src/components/admin/view/orders/PaymentsNeedingAttentionCard.tsx` is present in both trees.
- How to reproduce or confirm: `grep -rn "list_failed_order_refunds\|order_refunds" src apps --include=*.ts --include=*.tsx` (no output) and `ls src/components/admin/view/orders/ | grep -i attention`.
- Impact: an operator reading G7 believes failed refunds are invisible and the refund job is off. Both are out of date and the second is money-relevant (card refunds are processed by a job the page says is inactive).
- Confidence: confirmed (document). Live cron state unknown here.
- Suggested fix: direction only. Rewrite G7 as current state first, history after; drop "FROZEN".
- Live step implied: none.
- Fixed since the pinned commit: partly. G2 (176) carries the newer reading; G7 (181) does not.

### F-DOC-06-004 The go/no-go list says iOS is "~54 commits stale", the device gate "never performed", and gives a git test that now returns 210 files

- Severity: medium
- Aspect: Documentation truth, contradiction inside one document, claim about code
- Where: `docs/GO_LIVE_READINESS.md:463-470` (items 3 and 4 of the cash-launch blocker list); contradicted by `:210` (X2 row), `:216`, `:83` (A6 row)
- Effective: yes (current `:464-471`)
- What is wrong: item 3 still states that iOS is stale and that the device gate has run on neither platform, and offers `git diff --name-only f82cecbe HEAD -- apps/mobile/` returning nothing as the proof the Android bundle is current. The X2 row, 250 lines earlier, says the iOS clause "was false when it was written, and it is retracted", that the newest iOS build is 1.0.0 (23) from `f82cecbe`, and that "Nothing survives of the staleness claim on either platform". The A6 row says iOS 1.0.0 (27) "is installed and in daily use on a real device" since 2026-09-21, which contradicts item 4's "physical-device validation has never been performed, on either platform". Item 3 carries the dateline "(2026-09-03; Android half retracted 2026-09-16 - see X2)" but the iOS half is not retracted in the list. This is the list the owner signs at line 574.
- Evidence: `:463-468`: "3. **X2 - no _current_ production build exists for the code that would ship.** iOS is ~54 commits stale and the section 1 device gate has run on neither platform." ... "`git diff --name-only f82cecbe HEAD -- apps/mobile/` returns nothing." `:469-470`: "4. **section 1 - physical-device validation has never been performed**, on either platform." Command run in `wt/auditcur3`: `git diff --name-only f82cecbe HEAD -- apps/mobile/ | wc -l` printed 210; in the pinned tree it printed 203. `git rev-list --count f82cecbe..HEAD` printed 164 in the current tree. `f82cecbe` exists (`git cat-file -t` printed `commit`, dated 2026-09-14). The consolidator re-read `:83`, `:210` and `:463-470` in the pinned file.
- How to reproduce or confirm: run the diff command above in either tree; read `:210` and `:83`.
- Impact: an owner reading only the go/no-go block, which is where the sign-off line is, counts two blockers that the document's own rows say are retired or partly met, and is told a verification command that no longer gives the stated answer (the bundle is 164 commits behind the default branch, so "still functionally current" is also not true today).
- Confidence: confirmed (command output and quoted text)
- Suggested fix: direction only. Restate items 3 and 4 from the X2 and A6 rows, or strike the retracted clauses the way the X2 row does; put a date on the diff claim.
- Live step implied: none
- Fixed since the pinned commit: no (present at current `:464-471`)

### F-DOC-06-005 The go/no-go list still describes X4 as unshipped and X3 as three owner actions, after later rows record both as largely done

- Severity: medium
- Aspect: Documentation truth, contradiction inside one document
- Where: `docs/GO_LIVE_READINESS.md:478-485` (items 6 and 7); contradicted by `:211` (X4 row) and `:394-399` ("X3 is one step from done")
- Effective: yes (current `:479-486`)
- What is wrong: item 6 says X4 is "Fixed in source 2026-09-03; rides the X2 build, so it is done but not yet shipped". The X4 row says "SHIPPED. This cell said 'Rides the X2 build - inert until then'; that build exists and carries it", status "binary-verified 2026-09-15". Item 7 says "All 112 alerts ever raised" and that applying, deploying and enabling the dispatcher "are three owner actions"; the section at `:394-399` says three of four steps are complete and only the flag remains, and the counts table at `:389` says 160 alerts. Items 3, 6 and 7 are not struck or annotated, so the list reads as current.
- Evidence: `:478-480`: "6. **X4 - account deletion was buried three levels deep.** Apple 5.1.1(v). **Fixed in source 2026-09-03**; rides the X2 build, so it is done but not yet shipped." `:484-485`: "The real email dispatcher is **built and inert** behind it (section 28); applying, deploying and enabling it are three owner actions." `:396-399`: "Three of the four dispatch steps are complete ... **Only `external_dispatch_enabled` remains**". X4 row at `:211`: "binary-verified 2026-09-15". `:389`: "Alerts ever raised | 112, then 136 | **160**".
- How to reproduce or confirm: read the quoted lines side by side.
- Impact: same as F-DOC-06-004: the sign-off block overstates what is open. The cost is small per item and real in sum, because the block is the one a decision-maker reads.
- Confidence: confirmed
- Suggested fix: direction only. Give each item a one-line "status now" pointing at its row, or strike what the rows retired.
- Live step implied: none
- Fixed since the pinned commit: no (present at current `:479-486`)

### F-DOC-06-006 The count of hard blockers is stated as nine, ten, eleven and twelve, and the order counts as 62, 66, 68 and 72

- Severity: medium
- Aspect: Documentation truth, counts that disagree
- Where: `docs/GO_LIVE_READINESS.md:438-447`, `:449-454`, `:508`, `:530-531`; order figures at `:249`, `:385-389`, `:444`, `:558-562`
- Effective: yes (current `:439-448`, `:450-455`, `:509`, `:531-532`; `:250`, `:386-390`, `:445`, `:559-563`)
- What is wrong: the block opens "The 2026-09-02 list had three items; it now has nine" and "the difference between nine blockers and twelve"; the next heading says "(ten - but see X7)" and lists ten; the later paragraph says "the nine become eleven" and "unchanged at eleven". The list that follows is numbered 1 to 10 and the eleventh is only implied by the bullet "A5 joins it". A9 and A10 are both counted and then closed. A reader cannot say how many blockers are open today. Separately, the stale test-order figure is 62 at `:249` and `:561`, 66 at `:388` ("Stale queue to cancel | 62 | 66 - it grew"), and `:444` says "66 of 68 orders are payment_status='pending'" while the table at `:385` says 72 orders. Row `:249` says "62 stale test orders" and row `:250` lists 4 real delivery orders also at `received`, so 66 = 62 + 4 may be the intended reading, but the table calls the 66 "stale queue to cancel" and says it "grew", which is not what 62 + 4 means. The section at `:311-313` says rows the pass found wrong "were corrected in place above"; `:249` and `:444` were not.
- Evidence: `:438-441`: "it now has nine." / "the difference between nine blockers and twelve"; `:449`: "**Hard blockers for a CASH launch (ten - but see X7).**"; `:508`: "the nine become eleven"; `:530-531`: "so the count is unchanged at eleven"; `:388`: "Stale queue to cancel | 62 | **66** - it grew"; `:444`: "66 of 68 orders"; `:385`: "Orders | 68 | **72**". Re-read by the consolidator in the pinned file.
- How to reproduce or confirm: read the quoted lines. The order counts are live state and were not re-measured.
- Impact: the document's central question (how many things stand between now and launch) has no single answer. `CLAUDE.md` section 14 is the rule against exactly this.
- Confidence: confirmed for the disagreement; which number is right is unknown
- Suggested fix: direction only. One current count with the list it counts, and history kept in dated notes.
- Live step implied: none for the text; re-reading the order counts is a read-only Phase 7 step.
- Fixed since the pinned commit: no

### F-DOC-06-007 Line 258 says the app has no iOS privacy manifest; the measured build says it has one

- Severity: medium
- Aspect: Documentation truth, claim about code and artifacts
- Where: `docs/GO_LIVE_READINESS.md:258`; contradicted by `:96` (row B4) and `docs/APP_STORE_SUBMISSION.md:474-486`
- Effective: yes (current `:258`, unchanged)
- What is wrong: the row (evidence column "source-verified") says `app.json` has no `ios.privacyManifests`, "so Expo's plugin emits no `PrivacyInfo.xcprivacy` for the app target". Row B4 and `APP_STORE_SUBMISSION.md` section 5 report the measurement of the build 23 `.ipa`: the app's own `SpicyMeal.app/PrivacyInfo.xcprivacy` exists, with `NSPrivacyTracking` false, 0 collected data types and 3 required-reason API entries. The premise ("no `ios.privacyManifests` key, therefore no file") is a source inference that the artifact refutes, which is the "a config check is not an artifact check" lesson the same section states at `:357`. The row is not struck, so it reads as an open "should-fix" item.
- Evidence: `:258`: "**No iOS app-level privacy manifest.** `app.json` has no `ios.privacyManifests`, so Expo's plugin emits no `PrivacyInfo.xcprivacy` for the app target. | source-verified | Discovered at upload rather than at build." `APP_STORE_SUBMISSION.md:479-486`: "The app's own, at `SpicyMeal.app/PrivacyInfo.xcprivacy`: ... `NSPrivacyAccessedAPITypes` | 3". `grep -n -i privacyManifests apps/mobile/app.json apps/mobile/app.config.js` printed nothing in the current tree (so the premise is still true; the conclusion is what is wrong). The `.ipa` could not be opened, so the file was not confirmed independently.
- How to reproduce or confirm: read `APP_STORE_SUBMISSION.md:474-486`; the settling check is the next `.ipa`.
- Impact: sends the owner to chase a defect the build record says does not exist, or conversely hides that the declared reasons (`C617.1`, `CA92.1`, `35F9.1`) have never been reviewed against use.
- Confidence: likely (the contradicting record is a measurement taken by another session; not re-run here)
- Suggested fix: direction only. Strike or correct the row against `APP_STORE_SUBMISSION.md` section 5.
- Live step implied: none
- Fixed since the pinned commit: no

### F-DOC-06-008 X2: the cited command no longer returns "nothing", and A6 says the opposite of X2

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:210` and `:216` (X2), against `:83` (A6). The same command is cited again in the summary (F-DOC-06-004).
- Effective: yes
- What is wrong: X2 says the iOS and Android builds are "functionally current ... `git diff --name-only f82cecbe HEAD -- apps/mobile/` returns nothing" and "Nothing survives of the staleness claim on either platform". Run today the command lists 203 files at the pinned commit and 210 at the current tip (135 non-test, non-markdown); `git log f82cecbe..HEAD -- apps/mobile/` is 49 commits in the current tree. A6's 2026-09-21 amendment (line 83) already says "no current Android build exists (see X2)", which X2 contradicts. The X2 text is a dated correction that was right on 2026-09-16, and it is written as the row's standing conclusion.
- Evidence: line 216: `git diff --name-only f82cecbe HEAD -- apps/mobile/ returns nothing`; line 83: `no current Android build exists (see X2)`. Commands run: `git diff --name-only f82cecbe HEAD -- apps/mobile/ | wc -l` gives 203 (pinned) and 210 (current); `git cat-file -t f82cecbe` is `commit`, so the reference resolves. The other command in the document, `git grep -l export_my_data f82cecbe -- apps/mobile/`, reproduces exactly (`services/api.ts`, `features/profile/dataExport.test.ts`).
- How to reproduce or confirm: the two commands above, read-only.
- Impact: low. Later rows (G1, B2, A4) say "ships in the next EAS build", so a careful reader is not misled, but X2's headline reads as current.
- Confidence: confirmed.
- Suggested fix: direction only. Date the "current" conclusion and add the count of mobile commits since the bundle.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-009 The id B8 names two different rows (age-rating descriptors and iOS purpose strings), and the date list at the end uses it for the first

- Severity: low
- Aspect: Documentation truth (X17), cross-references
- Where: `docs/GO_LIVE_READINESS.md:100` (table row B8, age-rating descriptors), `:351` (addendum row B8, purpose strings), `:566` (date list, B8 = age rating, due 12 January 2027); references to the purpose-string B8 at `:18`, `:83`, `:214`, `:216`, `:357`
- Effective: yes (current `:100`, `:352`, `:567`)
- What is wrong: the table row B8 added on 2026-11-11 (#428) is "Age rating: two new descriptors". The addendum row B8 is "The iOS binary declared three purpose strings for capabilities the app never uses" (the `NSMotionUsageDescription` item). Lines 18, 83, 214 and 216 refer to B8 as the purpose-string item (for example line 214: `missing NSMotionUsageDescription, caused by this repository's own B8 change ... See **B8**`); line 566 and `OWNER_ACTIONS.md` section 45 mean the age rating. A reader following the id lands on the other row, and someone could mark the due-date item done by reading the purpose-string row (which is stale, F-DOC-06-019). A duplicate-id scan over every table row start found exactly one collision, B8, in both trees (lines 100 and 351 pinned, 100 and 352 current).
- Evidence: `git show 06d67f7 -- docs/GO_LIVE_READINESS.md` adds `| B8 | **Age rating: two new descriptors**` and the commit message says "new rows B8-B10 and C9-C14"; the earlier file already carried `**B8**` in the header and at the addendum row. `grep -n -E '^\| \*{0,2}B8' docs/GO_LIVE_READINESS.md` returns lines 100 and 352 in the current tree (positive control: the same pattern finds B4 at 96 and B10 at 102).
- How to reproduce or confirm: the grep above; or extract the id from every table row start and look for a repeated id (only B8 repeats).
- Impact: low; cross-references resolve to the wrong item.
- Confidence: confirmed.
- Suggested fix: direction only. Renumber the 2026-11-11 row (for example B11) and fix the new cross-references.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-010 Two tables do not render as written (B2 has a fifth cell; X2 ends the addendum table)

- Severity: low
- Aspect: Documentation truth (X17), readability
- Where: `docs/GO_LIVE_READINESS.md:94` (B2); `:209-221` (addendum table, rows X2 to X7)
- Effective: yes
- What is wrong: (a) B2's row has five cells in a four-column table; under GitHub-flavoured Markdown the excess cell is ignored, so the whole "previous position" text (the Apple 4.5.4 analysis and the 2026-08-20 acceptance) is not rendered. (b) The X2 row's cell continues over lines 211-216, separated by blank lines (211, 213, 215), which end a GFM table. Rows X3 to X7 (lines 217-221) follow a plain paragraph (216) with no header row, so they render as loose text with pipe characters. Cell counts: B2 splits into 5 on unescaped pipes (`python3` split of line 94), every other row of A to G splits into 4. No Markdown renderer is installed here, so this is from the specification, not from a rendered page.
- Evidence: line 94 ends `The previous position: | 4.5.4 requires consent ...`; lines 211, 213, 215 are empty; line 217 begins `| **X3** |`.
- How to reproduce or confirm: view the file on the repository host; or a one-off script splitting line 94 on unescaped pipes (5 parts).
- Impact: low. The source is intact; the rendered page hides B2's history and shows X3 to X7 (the open blockers, including "Nothing pages a human") as raw text.
- Confidence: likely (spec-based, not rendered).
- Suggested fix: direction only. Use `<br>` inside cells as A6 does, and move B2's history into the same cell.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-011 The banner and the closing paragraph give freshness statements that are false for many rows

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:32-37` (banner) and `:576-581` (closing paragraph "When to re-run this"; current `:577-582`)
- Effective: yes
- What is wrong: (a) Line 37 says "Everything not named in a dated layer is still a 2026-09-02 reading". The last layer named is 2026-11-12 (B9, D3, D10, G1, G2, G5, G7). Rows outside that list carry later or other dated edits: A1, A2, A3, A5 (2026-11-10), A4 (2026-11-18), A6 (2026-11-14, 11-17), B2 (2026-11-18), B3 (2026-11-11), B4 (2026-11-10), C2 (2026-11-10), D5 (2026-11-18), E1 and E4 (2026-11-11), F1, F3, F4 (2026-11-12). The 2026-09-10 layer on lines 20-21 also lists "B8", whose id is ambiguous (F-DOC-06-009). (b) The closing paragraph says "Re-assess when any of these change: ... the payment provider, the push consent model ... Otherwise the statuses above are a snapshot of 2026-09-02 and should be treated as history." Two of those triggers fired inside the document (provider decided 2026-11-11, consent decided opt-in 2026-11-18, recorded at `:541-544` and `:548`), and rows carry live reads from 2026-09-10, 2026-09-16, 2026-11-11 and 2026-11-24 (current `:176`). The two statements pull in opposite directions: the banner says unlisted rows are 2026-09-02, the end says everything is a 2026-09-02 snapshot, and neither says which rows were re-read when.
- Evidence: `:580-581`: "Otherwise the statuses above are a snapshot of 2026-09-02 and should be treated as history." The row dates are in the row text on lines 78-81, 83, 94-96, 111, 136, 138, 148, 151, 163, 165-166. The consolidator re-read `:28-37` and `:576-581` in the pinned file.
- How to reproduce or confirm: `grep -n "2026-11-1[0-9]" docs/GO_LIVE_READINESS.md | cut -d: -f1` for lines 1-231 and compare to the banner list; read `:580-581` against `:541-548`.
- Impact: low. A reader trusts the dating to decide which rows to re-verify, and is told either that months-old counts are current or that everything is history.
- Confidence: confirmed.
- Suggested fix: direction only. Replace the layer list with a per-row "as of" column or a generated list.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-012 B9 describes card payment as "switched off server-side"; the newest reading says it is on

- Severity: low
- Aspect: Documentation truth (X17), store compliance (X19)
- Where: `docs/GO_LIVE_READINESS.md:101` (B9)
- Effective: yes
- What is wrong: B9 (Apple 2.5.19, no hidden or dormant features) rests on "Card payment is compiled in and switched off server-side, which is the case the guideline describes". With `online_payment_enabled` true (current line 175), the feature is no longer dormant. The row does say the notes "must say whether card payment is on on the day of submission", so it is a pointer rather than a false claim, but it names the dormant case as the situation.
- Evidence: line 101 quoted above; current tree line 175 for the 2026-11-24 read. `OWNER_ACTIONS.md:6143` flags the store answers that depended on the switch being off.
- How to reproduce or confirm: read lines 101 and 175 of the current tree.
- Impact: low; the submission notes could be drafted from the "dormant" premise.
- Confidence: confirmed (document); live value is from the repository's own record.
- Suggested fix: direction only. State the switch value with its date.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-013 E3 says 13 watchdog rules; the watchdog has 18, and G7 in the same file names R14 and R18

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:150` (E3), `:181` (G7)
- Effective: yes
- What is wrong: E3: "`order_integrity_watchdog` runs every 2 minutes over **13 rules**". `docs/ORDER_INTEGRITY_WATCHDOG.md:65` is "## 3. Rules (18 supported)", and G7 (line 181) says R14 and R18 are live (ledger row 121). The row is not dated, so by the banner it is a 2026-09-02 reading, which was 13 at the time.
- Evidence: `docs/ORDER_INTEGRITY_WATCHDOG.md:65` in both trees; `supabase/migrations/..._refund_retry_backoff.sql:51` ("R18 REFUND_STUCK, next to R14-R17"); MIGRATIONS.md ledger row 121 (applied 2026-11-18).
- How to reproduce or confirm: `grep -n "Rules (" docs/ORDER_INTEGRITY_WATCHDOG.md`.
- Impact: low; a count out of date by five rules in a "✅" row.
- Confidence: confirmed.
- Suggested fix: direction only. Link the rule count to the watchdog document instead of repeating it.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-014 X4 states a redirect and a test census that are no longer true

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:218` (X4)
- Effective: yes
- What is wrong: (a) "Signed-out visitors never reach the tab at all: `apps/mobile/src/app/(tabs)/_layout.tsx:39` redirects them to login." The file's own header (lines 4-6) says "Open to guests (App Store 5.1.1(v)): a signed-out customer browses the menu", line 39 is `const consent = useNotificationOnboarding(...)`, and the only `Redirect` is the deletion-pending one at line 50. (b) "all 62 mobile test files are `.test.ts`, there are no RN render tests": the tree has 110 mobile test files (107 `.test.ts`, 3 `.test.tsx`) in the pinned tree and 115 (112 and 3) in the current tree. The three `.tsx` files render with `@testing-library/react` and replace React Native modules (`ordersTabGate.test.tsx:17-19`), so the "no RN render tests" part is still arguably right; the count and the file extension claim are not. (c) The first-run claim that `AddressProvider.tsx:58` loads from `status` and `userId` holds (line 58 is `const { status: authStatus, userId } = useAuth();`).
- Evidence: `(tabs)/_layout.tsx:4` `Open to guests (App Store 5.1.1(v))`; `git ls-files 'apps/mobile/**/*.test.*'` counts above.
- How to reproduce or confirm: `sed -n 1,8p` and `sed -n 37,41p` of the layout file; the `git ls-files` command.
- Impact: low. The deletion-row logic still stands (it gates on `status === 'signed_in'`), but its stated rationale for the signed-out case is wrong.
- Confidence: confirmed.
- Suggested fix: direction only.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-015 F5's remaining tap-target item rests on a lifted freeze and on a declared height that hitSlop already covers

- Severity: low
- Aspect: Documentation truth (X17), accessibility
- Where: `docs/GO_LIVE_READINESS.md:167` (F5); `apps/mobile/src/app/payment/checkout.tsx:156`, `:250`
- Effective: yes
- What is wrong: F5 says the payment `close` control (36) was "deliberately left" because that file is inside the section 6 payment freeze and "the screen is unreachable while online payment is off. Fix it with the first payment change that is approved." The freeze was lifted for Moyasar on 2026-11-11 (line 175), payment changes have since merged, and online payment is on per the 2026-11-24 reading. In code the control is `close: { minHeight: 36, ... }` (line 250) used with `hitSlop={8}` (line 156), so the effective target is 52 points on the vertical axis, above the 44 the row targets. The sweep counted declared `minHeight` and did not account for `hitSlop`. The other three controls are at `hitTarget` in both trees (`CartScreen.tsx:124`, `SuggestionStrip.tsx:122`, `OrderTypeRow.tsx:69`).
- Evidence: `checkout.tsx:250` `close: { minHeight: 36, justifyContent: 'center', paddingHorizontal: space.s2 }` and `:156` `hitSlop={8}`; `tokens.ts:215` `export const hitTarget = 44`.
- How to reproduce or confirm: `grep -n "hitSlop\|styles.close" apps/mobile/src/app/payment/checkout.tsx`.
- Impact: low. The row keeps an open ⚠️ for an item that is probably not a defect, and records a freeze reason that no longer applies. Horizontal width was not measured here.
- Confidence: likely (width not measured).
- Suggested fix: direction only.
- Live step implied: none.
- Fixed since the pinned commit: no (same code in the current tree).

### F-DOC-06-016 D7, C11, F3 and B3 carry counts and cites that predate later changes

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:140` (D7), `:120` (C11), `:165` (F3), `:95` (B3)
- Effective: yes
- What is wrong: (a) D7 says "on Expo SDK 57 / React Native 0.86"; `apps/mobile/package.json:23,41` has `expo ~58.0.23` and `react-native 0.88.1`, and D5 (line 138) says the SDK 58 upgrade landed on 2026-11-10. (b) C11 says "the app ships without R8 today ... R8 comes with the Expo SDK 58 upgrade (#430)", treating #430 as pending; `apps/mobile/app.json:104` sets `enableMinifyInReleaseBuilds: true` (commit 8bb5cde, #430, which is in the pinned history), and `PLAY_STORE_SUBMISSION.md:201` says the next bundle is minified with R8. "Today" is true only of the already-built bundle. (c) F3 says `darkContrastContract.test.ts` has "28 assertions"; it has about 43 test cases (13 + 10 + 4 + 5 + 5 + 3 + 1 + 1 + 1, counting `it.each` expansions over six dark grounds and five pill pairs), because the 2026-11-12 widening added the status-ink pairs. (d) B3 cites `sanitize.ts:228-233` for the line that trims a user object; in both trees that is `if (event.user) {` at `apps/mobile/src/lib/observability/sanitize.ts:234-239`. The substantive B3 claim (nothing calls `Sentry.setUser`) is true: a search for `setUser(` finds nothing (positive control: `setUser` alone finds `setUserId` in `AuthProvider.tsx:35`).
- Evidence: as cited.
- How to reproduce or confirm: the grep commands implied by each cite.
- Impact: low.
- Confidence: confirmed. The F3 count is a hand count of `it`/`it.each` sites, not a test run.
- Suggested fix: direction only. Prefer links to the test file over counts.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-017 A6: a 2026-11-14 sentence still says the payment-records migration "changes nothing until it is applied"

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:83` (A6, last amendment)
- Effective: yes
- What is wrong: the amendment heading says `APPLIED 2026-11-17 (MIGRATIONS.md ledger row 118), so the copy now carries them`, then the same paragraph says the migration was "Written and validated on branch `fix/export-my-data-payments-20261114`; it changes nothing until it is applied" and "at `/app` once merged". Ledger row 118 confirms the apply on 2026-11-17, and `MIGRATIONS.md:9297` is titled "APPLIED 2026-11-17". The migration file `..._export_my_data_payments.sql` exists in both trees. The branch-era tense was not revised after the apply.
- Evidence: line 83 as quoted; `docs/MIGRATIONS.md:1774` (row 118) and `:9297`.
- How to reproduce or confirm: read line 83 against MIGRATIONS.md row 118.
- Impact: low.
- Confidence: confirmed.
- Suggested fix: direction only.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-018 B7 quotes a CSP that `vercel.json` no longer sends

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/GO_LIVE_READINESS.md:99` (B7); `vercel.json:74`
- Effective: yes
- What is wrong: B7 says `vercel.json` serves `script-src 'self' https://maps.googleapis.com` "with no nonce, hash or 'unsafe-inline'" and that the live CSP was checked "(`script-src 'self' https://maps.googleapis.com`...)". `vercel.json:74` now reads `script-src 'self' 'sha256-xsnFLk...' https://maps.googleapis.com` (the hash was added in #451, commit 607c805, which is in the pinned history). The row's invariant, that `legal.html` carries no inline script, is still pinned by `src/legal/prerender.test.ts:120`, so the conclusion survives; the quoted header does not match the configuration. The row is also a single cell holding four stages (verified, reopened, fixed, closed) in one paragraph of more than 600 words.
- Evidence: `vercel.json:74`; B7 text as quoted.
- How to reproduce or confirm: `sed -n 74p vercel.json | cut -c1-200`.
- Impact: low; the live header was read on 2026-09-15 and is dated, but the "no hash" sentence is not.
- Confidence: confirmed for the configuration; the live response is not re-read here.
- Suggested fix: direction only.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOC-06-019 Row B8 (purpose strings) is still warning, though its own condition for returning to green has been met

- Severity: low
- Aspect: Documentation truth, stale status
- Where: `docs/GO_LIVE_READINESS.md:351`, `:357`; related `:210`, `:216`
- Effective: yes (current `:352`, `:358`)
- What is wrong: the row says it "returns to green when a build carrying the string uploads", and the X2 row says what remains is "a build carrying the `NSMotionUsageDescription` fix". `APP_STORE_SUBMISSION.md:16-35` records build 24 (2026-09-16) and build 27 (2026-09-20) as uploaded to App Store Connect, carrying the fix, verified in the binary (two usage descriptions, no `UIBackgroundModes`) and installed on a real device. Row B4 also says "Builds 24-27 passed App Store Connect processing". The status was not moved.
- Evidence: `:357`: "It returns to green when a build carrying the string uploads."; `APP_STORE_SUBMISSION.md:30-31`: "**build 24 live in TestFlight** | **YES** - installed and exercised on a real device"; `apps/mobile/app.json:97` carries `motionUsagePermission`.
- How to reproduce or confirm: read the two documents.
- Impact: a stale warning on a closed item; low.
- Confidence: confirmed
- Suggested fix: direction only.
- Live step implied: none
- Fixed since the pinned commit: no

### F-DOC-06-020 Row A9 attributes Google Places address search to `googleMaps.ts`, which contains no Places code, and the same row then says the customer channels have no address search

- Severity: low
- Aspect: Documentation truth, claim about code
- Where: `docs/GO_LIVE_READINESS.md:343`
- Effective: yes (current `:344`)
- What is wrong: the row says "`googleMaps.ts` uses Google **Places** for address search". `src/lib/googleMaps.ts` (137 lines, identical in both trees) is a Maps JS loader and geometry converters (header comment at lines 1-11, loader at lines 89-110); it contains no `places` or search call. The Places Text Search call is in `src/components/MapSearchBox.tsx:51` (`fetch('https://places.googleapis.com/v1/places:searchText'`), reached only from `src/components/mobile/LocationPicker.tsx:141` and the admin delivery-zone modal, and `LocationPicker` is imported only by `src/components/admin/BranchEditModal.tsx:18`. So the later sentence in the same row, "there is no address search in either customer channel, only in the admin console", is right, and the first one names the wrong file and, read alone, suggests a customer-facing use.
- Evidence: `grep -n -i -E 'places|autocomplete|geocod' src/lib/googleMaps.ts` printed nothing; the same search over `src/components/MapSearchBox.tsx` printed lines 23, 48, 51, 57, 68 (positive control).
- How to reproduce or confirm: the two greps above.
- Impact: low; it misdirects a reviewer of the sub-processor disclosure.
- Confidence: confirmed
- Suggested fix: direction only. Name `MapSearchBox.tsx` and state that it is admin-only.
- Live step implied: none
- Fixed since the pinned commit: no

### F-DOC-06-021 Row G8 quotes a coupon refusal message and a code predicate that a later migration changed

- Severity: low
- Aspect: Documentation truth, stale quotation
- Where: `docs/GO_LIVE_READINESS.md:363`
- Effective: yes (current `:364`)
- What is wrong: the row says both deactivated codes return `valid = false`, discount 0, reason "Coupon is inactive", and that the body carries `if not c.is_active then`. `promo_disclosure_hardening (migration dated 2026-09-20).sql:87-90` now returns "Coupon not found" for a switched-off or not-yet-started code, under `if not c.is_active or (c.starts_at is not null and now() < c.starts_at)`. The row is dated 2026-09-10 and is true of that day; the 2026-09-14 apply makes the quoted text wrong today, and the row does not say so.
- Evidence: `:363`: "reason _\"Coupon is inactive\"_"; the promo_disclosure_hardening migration at lines 88-89: `return query select false, v_norm, null::public.coupon_type, null::numeric, 0::numeric, 'Coupon not found';`. `grep -rln "Coupon is inactive"` finds only the original `coupons (migration dated 2026-07-07).sql` and this migration (as a comment).
- How to reproduce or confirm: read both lines.
- Impact: low.
- Confidence: confirmed
- Suggested fix: direction only. Add a dated note.
- Live step implied: none
- Fixed since the pinned commit: no

### F-DOC-06-022 Refund bullets and the summary: partly superseded text still reads as current ("no operator surface for refunds at all")

- Severity: low
- Aspect: Documentation truth, stale claim
- Where: `docs/GO_LIVE_READINESS.md:266`, `:283-286` (refund job inactive); `:287-290` and `:551` (G7 "no operator view of failed refunds"). See also F-DOC-06-003.
- Effective: yes (the G7 statements); partly for the refund-job statements, which are fixed in the current tree
- What is wrong: at the pinned commit, `:265-267` said the refund job "is still off" and `:283-286` said cron job 6 "is correctly inactive". The current tree rewrote both in the past tense and added "Cron job 6 was switched on 2026-11-19 and read active 2026-11-24, so this bullet is history" (current `:266`, `:285-287`). The G7 statements were not touched: `:287-290` says there is "no operator surface for refunds at all" and `:551` lists G7 as "no operator view of failed refunds - costless for a cash launch", while row G7 and row G2 (`:181`, `:176`) say that since 2026-11-17 a failed refund, a double charge and an unmatched payment raise critical incidents on the console's Live Orders card and alert inbox. The claim that `list_failed_order_refunds()` has "zero call sites in either client" is still true (checked), but the conclusion drawn from it is narrower than stated.
- Evidence: `:289`: "There is no operator surface for refunds at all."; `:551`: "G7 (no operator view of failed refunds - costless for a cash launch)."; `:181`: "A failed refund, a double charge ... each raise a critical incident that reaches the console's alert inbox".
- How to reproduce or confirm: read the quoted lines.
- Impact: low.
- Confidence: confirmed for the text; the live behaviour of the incident path is live state and was not checked.
- Suggested fix: direction only.
- Live step implied: none
- Fixed since the pinned commit: partly (refund job text fixed at current `:266`, `:285-287`; G7 text not)

### F-DOC-06-023 D10 still says "on the branch", and the card-payment bullets still say Tap-era things about code that is gone

- Severity: low
- Aspect: Documentation truth, stale claim
- Where: `docs/GO_LIVE_READINESS.md:377`; `:272-282`
- Effective: yes (current `:378`, `:272-282`)
- What is wrong: D10 says "on the branch `feat/moyasar-only-20261111` the card offers Moyasar only"; row G1 (`:175`) says this was "Built and merged (#446)", and the code on both trees has `providerOptions: ['moyasar']` at `src/components/admin/IntegrationCard.tsx:43` (asserted by `IntegrationCard.test.ts:83`). The bullets at `:272-282` say "No provider is selected", name `tapVerify.ts` and compare a deployed v3 against "the repository version"; no `tap*` file exists under `supabase/functions` in either tree (`find ... -iname '*tap*'` finds only migrations). The callout at `:262-268` flags that the first and bundle bullets no longer hold and that the bullets "are kept as written"; this is history kept on purpose and is not wrong by itself, but the bundle bullet's file reference can no longer be followed.
- Evidence: `:377`: "on the branch `feat/moyasar-only-20261111` the card offers Moyasar only."; `src/components/admin/IntegrationCard.tsx:43`: `providerOptions: ['moyasar'],`.
- How to reproduce or confirm: the grep and find above.
- Impact: low.
- Confidence: confirmed
- Suggested fix: direction only.
- Live step implied: none
- Fixed since the pinned commit: no

### F-DOC-06-024 The document names the single administrator's work email and two internal account addresses

- Severity: info
- Aspect: Data (X16), documentation
- Where: `docs/GO_LIVE_READINESS.md:139` (D6, two addresses of internal accounts), `:149` (E2, the sole administrator's address)
- Effective: yes
- What is wrong: E2 names the one administrator by full email address, and D6 names two internal accounts. These are staff or internal identifiers, not customer data, and CLAUDE.md section 9 restricts customer PII, so this is not a rule breach. It does tell a reader who the single privileged account is. The address is not reproduced here.
- Evidence: lines 139 and 149.
- How to reproduce or confirm: read the two lines.
- Impact: none beyond exposure of the account name to anyone who can read the repository.
- Confidence: confirmed
- Suggested fix: direction only. Refer to "the sole administrator" and keep the address in the private runbook.
- Live step implied: none
- Fixed since the pinned commit: no

### F-DOC-06-025 G6 says there is no promo-code entry point for customers, while G8 in the same document says codes were redeemable from checkout, and checkout has a promo field

- Severity: info
- Aspect: Documentation truth (X17), contradiction inside one document (cross-slice, sharpened at consolidation)
- Where: `docs/GO_LIVE_READINESS.md:180` (G6) against `:363` (G8; current `:364`); `apps/mobile/src/features/checkout/CheckoutScreen.tsx:1182` (pinned) and `:1228` (current)
- Effective: yes
- What is wrong: G6's title is "Campaigns / promo codes are not a launch feature" and says "there is no UI in either app - no admin tab, no customer entry point" and "Do not advertise promo codes at launch". True of discount campaigns (`src/lib/campaigns.ts:14-18` says nothing imports it). Promo codes are a different mechanism: G8 (same file, 183 lines later) says two live promo codes were "redeemable from checkout", and `CouponRow` is rendered in the customer checkout (`CheckoutScreen.tsx:1182` pinned, `:1228` current). Both codes were deactivated on 2026-09-10 (`docs/DISCOUNTS_CAMPAIGNS.md:9`), so the customer-visible field now only ever returns "not found", but a field exists. The consolidator confirmed `CouponRow` is imported at `CheckoutScreen.tsx:64` in the current tree and that G6 line 180 is unchanged there.
- Evidence: line 180: `there is no UI in either app - no admin tab, no customer entry point`; line 363: `Two live, uncapped, never-expiring promo codes are redeemable from checkout today`.
- How to reproduce or confirm: `grep -n CouponRow apps/mobile/src/features/checkout/CheckoutScreen.tsx`.
- Impact: none beyond clarity; the two rows describe two mechanisms under one word.
- Confidence: confirmed
- Suggested fix: direction only. Name which mechanism each row means.
- Live step implied: none
- Fixed since the pinned commit: no
