# DOC-06 slice 2 findings: `docs/GO_LIVE_READINESS.md` lines 232-581

Package file: `docs/GO_LIVE_READINESS.md` (581 lines in the pinned tree, blob fb917cca3d76). Slice 2 of 2, lines 232-581, read in full in three consecutive ranges (232-351, 352-440, 441-581). Lines 1-231 belong to slice 1; I looked at a few of them only to resolve cross-references (rows B4 at line 96, B8 at line 100, X2 at line 210, X4 at line 211, G7 at line 181, A6 at line 83) and say so where I do.

Method. Every claim in the slice about code, configuration, counts, links and cross-references was checked against the pinned tree (`wt/auditplan`) and the current tree (`wt/auditcur3`, 50a2241). The current document differs from the pinned one in this slice at three places only: line 266 ("is still off" became "was then off"), lines 285-286 (the refund-worker bullet, now with an added history sentence) and the G1/G2 rows in slice 1. From line 287 on, current line numbers are pinned plus one. Claims about live Production (database size, order counts, alert counts, advisor results, deployed function versions, live URLs, Meta and Play states) were not checked; they are marked live-state for Phase 7. Every search that found nothing was first tried on a known positive (stated where it matters).

Checked and found true (no finding): the code claims at lines 345 (`apply: 'build'` at `vite.config.ts:44`), 357 (`iosPurposeStrings.test.ts` has 9 `it(` cases), 355 and 351 (`apps/mobile/app.json:94-97` sets both Always-location props to `false` and supplies `motionUsagePermission`), 376 (no `supabase/functions/latency-probe/`; `OWNER_ACTIONS.md` section 23 exists and is titled "KEPT"), 378 (`operations_alerts_dispatch_recipients` selects `p.email ... where p.role = 'admin'` at `operations_alert_email_dispatch (migration dated 2026-09-03).sql:606-608`, and every producer gate reads `external_dispatch_enabled`), 379 (`push-dispatch/index.ts:534` has the `test` action behind `callingAdmin`, which asks `is_admin` at line 358, and it selects only the caller's own `push_devices`), 289 (`list_failed_order_refunds` has no call site under `src/` or `apps/`; the same search finds it in 10 other files, so the term works), 242-243 (commit `8df5408` is #435 dated 2026-11-11; `BACKUP_RECOVERY.md:104` and `:143` give 01:10 UTC), 266 (seven `payment-*` function directories exist), 548-549 (`DEFAULT_DEVICE_PREFS.promosEnabled` is `false` at `apps/mobile/src/features/notifications/notificationPolicy.ts:107`, so the "decided the other way on 2026-11-18" clause is right and the older opt-out text elsewhere is the stale one), 564-570 (dates match `OWNER_ACTIONS.md` section 45), 544 (the 12 and 9 are the classification counts at `docs/readiness/20261113-card-payments-gaps.md:96,103`; they were true when written and not recomputed since the 2026-11-17 fixes), and every linked document and section anchor in the slice (all ten linked documents exist; `DEPENDENCY_ADVISORIES.md` 3.1 and 4.5, `BACKUP_RECOVERY.md` 3, `OWNER_ACTIONS.md` 22-28, 34, 36, 39 and 47 exist).

### F-DOC-06-S2-001 The go/no-go list says iOS is "~54 commits stale", the device gate "never performed", and gives a git test that now returns 210 files

- Severity: medium
- Aspect: Documentation truth, contradiction inside one document, claim about code
- Where: `docs/GO_LIVE_READINESS.md:463-470` (items 3 and 4 of the cash-launch blocker list); contradicted by `:210` (X2 row, slice 1), `:216`, `:83` (A6 row, slice 1)
- Effective: yes (current `:464-471`)
- What is wrong: item 3 still states that iOS is stale and that the device gate has run on neither platform, and offers `git diff --name-only f82cecbe HEAD -- apps/mobile/` returning nothing as the proof the Android bundle is current. The X2 row, 250 lines earlier, says the iOS clause "was false when it was written, and it is retracted", that the newest iOS build is 1.0.0 (23) from `f82cecbe`, and that "Nothing survives of the staleness claim on either platform". The A6 row says iOS 1.0.0 (27) "is installed and in daily use on a real device" since 2026-09-21, which contradicts item 4's "physical-device validation has never been performed, on either platform". The item carries the dateline "(2026-09-03; Android half retracted 2026-09-16 - see X2)" but the iOS half is not retracted in the list. This is the list the owner signs at line 574.
- Evidence: `:463-468`: "3. **X2 - no *current* production build exists for the code that would ship.** iOS is ~54 commits stale and the section 1 device gate has run on neither platform." ... "`git diff --name-only f82cecbe HEAD -- apps/mobile/` returns nothing." `:469-470`: "4. **section 1 - physical-device validation has never been performed**, on either platform." Command run in `wt/auditcur3`: `git diff --name-only f82cecbe HEAD -- apps/mobile/ | wc -l` printed 210; in the pinned tree the same command printed 203. `git rev-list --count f82cecbe..HEAD` printed 164 in the current tree. `f82cecbe` exists (`git cat-file -t` printed `commit`, dated 2026-09-14). The retraction text is at `:210` and `:216`.
- How to reproduce or confirm: run the diff command above in either tree; read `:210` and `:83`.
- Impact: an owner reading only the go/no-go block, which is where the sign-off line is, counts two blockers that the document's own rows say are retired or partly met, and is told a verification command that no longer gives the stated answer (the bundle is 164 commits behind the default branch, so "still functionally current" is also not true today).
- Confidence: confirmed (command output and quoted text)
- Suggested fix: direction only. Restate items 3 and 4 from the X2 and A6 rows, or strike the retracted clauses the way the X2 row does; put a date on the diff claim.
- Live step implied: none
- Fixed since the pinned commit: no (present at current `:464-471`)

### F-DOC-06-S2-002 The go/no-go list still describes X4 as unshipped and X3 as three owner actions, after later rows record both as largely done

- Severity: medium
- Aspect: Documentation truth, contradiction inside one document
- Where: `docs/GO_LIVE_READINESS.md:478-485` (items 6 and 7); contradicted by `:211` (X4 row, slice 1) and `:394-399` ("X3 is one step from done")
- Effective: yes (current `:479-486`)
- What is wrong: item 6 says X4 is "Fixed in source 2026-09-03; rides the X2 build, so it is done but not yet shipped". The X4 row says "SHIPPED. This cell said 'Rides the X2 build - inert until then'; that build exists and carries it", status "binary-verified 2026-09-15". Item 7 says "All 112 alerts ever raised" and that applying, deploying and enabling the dispatcher "are three owner actions"; the section at `:394-399` says three of four steps are complete and only the flag remains, and the counts table at `:389` says 160 alerts. Items 3, 6 and 7 are not struck or annotated, so the list reads as current.
- Evidence: `:478-480`: "6. **X4 - account deletion was buried three levels deep.** Apple 5.1.1(v). **Fixed in source 2026-09-03**; rides the X2 build, so it is done but not yet shipped." `:484-485`: "The real email dispatcher is **built and inert** behind it (section 28); applying, deploying and enabling it are three owner actions." `:396-399`: "Three of the four dispatch steps are complete ... **Only `external_dispatch_enabled` remains**". X4 row at `:211`: "binary-verified 2026-09-15". `:389`: "Alerts ever raised | 112, then 136 | **160**".
- How to reproduce or confirm: read the quoted lines side by side.
- Impact: same as S2-001: the sign-off block overstates what is open. The cost is small per item and real in sum, because the block is the one a decision-maker reads.
- Confidence: confirmed
- Suggested fix: direction only. Give each item a one-line "status now" pointing at its row, or strike what the rows retired.
- Live step implied: none
- Fixed since the pinned commit: no (present at current `:479-486`)

### F-DOC-06-S2-003 The count of hard blockers is stated as nine, ten, eleven and twelve, and the order counts as 62, 66, 68 and 72

- Severity: medium
- Aspect: Documentation truth, counts that disagree
- Where: `docs/GO_LIVE_READINESS.md:438-447`, `:449-454`, `:508`, `:530-531`; order figures at `:249`, `:385-389`, `:444`, `:558-562`
- Effective: yes (current `:439-448`, `:450-455`, `:509`, `:531-532`; `:250`, `:386-390`, `:445`, `:559-563`)
- What is wrong: the block opens "The 2026-09-02 list had three items; it now has nine" and "the difference between nine blockers and twelve"; the next heading says "(ten - but see X7)" and lists ten; the later paragraph says "the nine become eleven" and "unchanged at eleven". The list that follows is numbered 1 to 10 and the eleventh is only implied by the bullet "A5 joins it". A9 and A10 are both counted and then closed. A reader cannot say how many blockers are open today. Separately, the stale test-order figure is 62 at `:249` and `:561`, 66 at `:388` ("Stale queue to cancel | 62 | 66 - it grew"), and `:444` says "66 of 68 orders are payment_status='pending'" while the table at `:385` says 72 orders. Row `:249` says "62 stale test orders" and row `:250` lists 4 real delivery orders also at `received`, so 66 = 62 + 4 may be the intended reading, but the table calls the 66 "stale queue to cancel" and says it "grew", which is not what 62 + 4 means. The section at `:311-313` says rows the pass found wrong "were corrected in place above"; `:249` and `:444` were not.
- Evidence: `:438-441`: "it now has nine." / "the difference between nine blockers and twelve"; `:449`: "**Hard blockers for a CASH launch (ten - but see X7).**"; `:508`: "the nine become eleven"; `:530-531`: "so the count is unchanged at eleven"; `:388`: "Stale queue to cancel | 62 | **66** - it grew"; `:444`: "66 of 68 orders"; `:385`: "Orders | 68 | **72**".
- How to reproduce or confirm: read the quoted lines. The order counts are live state and were not re-measured.
- Impact: the document's central question (how many things stand between now and launch) has no single answer. `CLAUDE.md` section 14 is the rule against exactly this.
- Confidence: confirmed for the disagreement; which number is right is unknown
- Suggested fix: direction only. One current count with the list it counts, and history kept in dated notes.
- Live step implied: none for the text; re-reading the order counts is a read-only Phase 7 step.
- Fixed since the pinned commit: no

### F-DOC-06-S2-004 Line 258 says the app has no iOS privacy manifest; the measured build says it has one

- Severity: medium
- Aspect: Documentation truth, claim about code and artifacts
- Where: `docs/GO_LIVE_READINESS.md:258`; contradicted by `:96` (row B4, slice 1) and `docs/APP_STORE_SUBMISSION.md:474-486`
- Effective: yes (current `:258`, unchanged)
- What is wrong: the row (evidence column "source-verified") says `app.json` has no `ios.privacyManifests`, "so Expo's plugin emits no `PrivacyInfo.xcprivacy` for the app target". Row B4 and `APP_STORE_SUBMISSION.md` section 5 report the measurement of the build 23 `.ipa`: the app's own `SpicyMeal.app/PrivacyInfo.xcprivacy` exists, with `NSPrivacyTracking` false, 0 collected data types and 3 required-reason API entries. The premise ("no `ios.privacyManifests` key, therefore no file") is a source inference that the artifact refutes, which is the "a config check is not an artifact check" lesson the same section states at `:357`. The row is not struck, so it reads as an open "should-fix" item.
- Evidence: `:258`: "**No iOS app-level privacy manifest.** `app.json` has no `ios.privacyManifests`, so Expo's plugin emits no `PrivacyInfo.xcprivacy` for the app target. | source-verified | Discovered at upload rather than at build." `APP_STORE_SUBMISSION.md:479-486`: "The app's own, at `SpicyMeal.app/PrivacyInfo.xcprivacy`: ... `NSPrivacyAccessedAPITypes` | 3". `grep -n -i privacyManifests apps/mobile/app.json apps/mobile/app.config.js` printed nothing in the current tree (so the premise is still true; the conclusion is what is wrong). I could not open the `.ipa` and so could not confirm the file independently.
- How to reproduce or confirm: read `APP_STORE_SUBMISSION.md:474-486`; the settling check is the next `.ipa`.
- Impact: sends the owner to chase a defect the build record says does not exist, or conversely hides that the declared reasons (`C617.1`, `CA92.1`, `35F9.1`) have never been reviewed against use.
- Confidence: likely (the contradicting record is a measurement taken by another session; not re-run here)
- Suggested fix: direction only. Strike or correct the row against `APP_STORE_SUBMISSION.md` section 5.
- Live step implied: none
- Fixed since the pinned commit: no

### F-DOC-06-S2-005 Row B8 (purpose strings) is still warning, though its own condition for returning to green has been met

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

### F-DOC-06-S2-006 The identifier B8 names two different items in one document

- Severity: low
- Aspect: Documentation truth, ambiguous reference
- Where: `docs/GO_LIVE_READINESS.md:351` (B8 = purpose strings), `:566` (B8 = age-rating descriptors, due 12 January 2027); `:100` (slice 1, B8 = age rating); references to the purpose-string B8 at `:83`, `:214`, `:216`, `:357`
- Effective: yes (current `:352`, `:567`)
- What is wrong: the main table defines B8 as the age-rating item (due 12 January 2027). The second-layer table reuses B8 for the iOS purpose strings. Lines 83, 214 and 216 say "caused by this repository's own B8 change" and "(B8)" for the purpose-string one; line 566 and `OWNER_ACTIONS.md` section 45 ("B8, B10, C9 to C13 - moved off") mean the age rating. A search for B8 returns both.
- Evidence: `grep -n -E '^\| \*{0,2}B8' docs/GO_LIVE_READINESS.md` returns lines 100 and 352 in the current tree (positive control: the same pattern finds B4 at 96 and B10 at 102).
- How to reproduce or confirm: the grep above.
- Impact: low; a reader following "B8" lands on the wrong row; the due-date list at line 566 could be marked done by someone who meant the other item.
- Confidence: confirmed
- Suggested fix: direction only. Renumber one.
- Live step implied: none
- Fixed since the pinned commit: no

### F-DOC-06-S2-007 Row A9 attributes Google Places address search to `googleMaps.ts`, which contains no Places code, and the same row then says the customer channels have no address search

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

### F-DOC-06-S2-008 Row G8 quotes a coupon refusal message and a code predicate that a later migration changed

- Severity: low
- Aspect: Documentation truth, stale quotation
- Where: `docs/GO_LIVE_READINESS.md:363`
- Effective: yes (current `:364`)
- What is wrong: the row says both deactivated codes return `valid = false`, discount 0, reason "Coupon is inactive", and that the body carries `if not c.is_active then`. `promo_disclosure_hardening (migration dated 2026-09-20).sql:87-90` now returns "Coupon not found" for a switched-off or not-yet-started code, under `if not c.is_active or (c.starts_at is not null and now() < c.starts_at)`. The row is dated 2026-09-10 and is true of that day; the 2026-09-14 apply makes the quoted text wrong today, and the row does not say so.
- Evidence: `:363`: "reason *\"Coupon is inactive\"*"; the promo_disclosure_hardening migration (dated 2026-09-20) at lines 88-89: `return query select false, v_norm, null::public.coupon_type, null::numeric, 0::numeric, 'Coupon not found';`. `grep -rln "Coupon is inactive"` finds only the original `coupons (migration dated 2026-07-07).sql` and this migration (as a comment).
- How to reproduce or confirm: read both lines.
- Impact: low.
- Confidence: confirmed
- Suggested fix: direction only. Add a dated note.
- Live step implied: none
- Fixed since the pinned commit: no

### F-DOC-06-S2-009 The closing paragraph calls every status a snapshot of 2026-09-02, in a document edited through 2026-11

- Severity: low
- Aspect: Documentation truth, stale framing
- Where: `docs/GO_LIVE_READINESS.md:576-581`
- Effective: yes (current `:577-582`)
- What is wrong: "Re-assess when any of these change: ... the payment provider, the push consent model ... Otherwise the statuses above are a snapshot of 2026-09-02 and should be treated as history." Two of those triggers fired inside the document (provider decided 2026-11-11, consent decided opt-in 2026-11-18, both recorded at `:541-544` and `:548`), and rows carry live reads from 2026-09-10, 2026-09-16, 2026-11-11 and 2026-11-24 (current `:176`). The sentence tells a reader to discount all of it and does not say which rows were re-read when.
- Evidence: `:580-581`: "Otherwise the statuses above are a snapshot of 2026-09-02 and should be treated as history."
- How to reproduce or confirm: read it against `:541-548`.
- Impact: low; mildly misleading either way (it hides the re-reads, or it invites trusting counts that are months old).
- Confidence: confirmed
- Suggested fix: direction only.
- Live step implied: none
- Fixed since the pinned commit: no

### F-DOC-06-S2-010 Refund bullets and G7: partly superseded text still reads as current

- Severity: low
- Aspect: Documentation truth, stale claim
- Where: `docs/GO_LIVE_READINESS.md:266`, `:283-286` (refund job inactive); `:287-290` and `:551` (G7 "no operator view of failed refunds")
- Effective: partly. The refund-job statements are fixed in the current tree; the G7 statements are not.
- What is wrong: at the pinned commit, `:265-267` said the refund job "is still off" and `:283-286` said cron job 6 "is correctly inactive". The current tree rewrote both in the past tense and added "Cron job 6 was switched on 2026-11-19 and read active 2026-11-24, so this bullet is history" (current `:266`, `:285-287`). The G7 statements were not touched: `:287-290` says there is "no operator surface for refunds at all" and `:551` lists G7 as "no operator view of failed refunds - costless for a cash launch", while row G7 and row G2 in slice 1 (`:181`, `:176`) say that since 2026-11-17 a failed refund, a double charge and an unmatched payment raise critical incidents on the console's Live Orders card and alert inbox. The claim that `list_failed_order_refunds()` has "zero call sites in either client" is still true (checked), but the conclusion drawn from it is narrower than stated.
- Evidence: `:289`: "There is no operator surface for refunds at all."; `:551`: "G7 (no operator view of failed refunds - costless for a cash launch)."; `:181` (slice 1): "A failed refund, a double charge ... each raise a critical incident that reaches the console's alert inbox".
- How to reproduce or confirm: read the quoted lines.
- Impact: low.
- Confidence: confirmed for the text; the live behaviour of the incident path is live state and was not checked.
- Suggested fix: direction only.
- Live step implied: none
- Fixed since the pinned commit: partly (refund job text fixed at current `:266`, `:285-287`; G7 text not)

### F-DOC-06-S2-011 D10 still says "on the branch", and the card-payment bullets still say Tap-era things about code that is gone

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

### Not verified

Everything the slice states about Production or third parties: database size and growth (`:236-243`), advisor results (`:233-235`), order, alert, branch and watchdog counts (`:249-254`, `:383-392`), deployed function versions and `verify_jwt` (`:376`), the live site fetches and bundle sizes (`:317-323`, `:343-347`), the Apple and Google validator quotes and the `.ipa` measurement (`:353`), the EAS environment variable reads (`:343`), Meta and Play account states (`:491-506`), and the promo-code rows (`:363`). The mutation-testing claim for `iosPurposeStrings.test.ts` (`:357`) was not re-run; only the count of 9 test cases was confirmed.
