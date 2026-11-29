# DELTA-20: docs/MIGRATIONS.md

Slice DELTA-20, delta tip 6220ee3 against the pinned fe53628. One file, blob d30556dbd737, 11866 lines at tip, diff 2857 lines in 130 hunks (1781 added, 112 removed). Thirteen commits touch it: #512, #514 to #519 (sections 71 to 77 and ledger rows 124 to 130, written with their fixes), #528, #529, #536 and #537 (the later apply records), and #544 and #549 (the correction pass that answers audit DMG-01).

Method. The whole diff was saved outside the repository and read in full. Pure insertions and word-level replacements were read separately, so no hunk was skipped. Every new statement of current state was checked against the code or the template database `sma_chain_template` (built near the tip):

- Counts: 169 files at tip, 167 at a56b3f8, 168 at 860418f, 130 ledger rows and 128 with a live version, 39 files with no row (the five account-deletion files, 20 files from 20260801 to 20260813, 13 from 20260820, and 20260822…), and 86 fingerprint cells.
- Fingerprints: recomputed all 86 `repo skel` cells. 47 equal the skeleton MD5 (44 plus the three corrected rows) and 39 equal the sha256 prefix, so the cells reproduce. The corrected rows 75, 79 and 80 reproduce (b3aa4d444af2, f6fc27eb01a4, f6bdec587ec8). The retired values for rows 79 and 80 reproduce as the comment-stripped sha256, as the new note says, with the known positive d3ea9fce042f and 3109efb9c96a. Rows 57 and 58 skeletons recompute to 822b757e2d37 and 2d6cddccd85e as noted.
- Applies: the sha256 prefix, line count and byte count of every ledger row from 115 to 130 match the file on disk. The money-path pair in the template is place_order 7078c7ddc36e and compute_order_snapshot 22e2d4293545, as the ledger says.
- Function hashes: the post-image `md5(prosrc)` and `md5(pg_get_functiondef)` quoted in sections 72 to 77 match the template for all 19 functions I compared (section 74's post-image is superseded by section 76, as the text says).
- Corrections: the corrected counts and facts I could test all held. I tested the 12 normalizer assertions, 13 and 11 test cases, the 25 `\u` escapes (20 plus 5), the 66 added and 1 removed watchdog lines, five calls of `order_note_normalized`, three comp admin RPCs, the 13 matrix entries, the 11_000 constant, `PROJECT_STATUS.md` having no "reality" heading, the idempotence replay in `run.sh`, and the three sha256 prefixes after commit e43dfe8.

Seven low findings follow. None is critical or high.

### F-DELTA-20-001 The "Applying it" steps of section 72 were pasted into the apply sections of sections 73, 74 and 75, and section 72 has none

- Severity: low
- Aspect: documentation truth, runbooks, merge defect
- Where: docs/MIGRATIONS.md:11155-11190 (section 73), :11334-11371 (section 74), :11603-11652 (section 75); the gap is section 72, :10805-10997
- Effective: yes (this is the text on the default branch)
- What is wrong: the heading `### Applying it (owner, §5, named by version)` appears once in each of sections 71, 73, 74 and 75, and not in section 72. In sections 73, 74 and 75 the block opens with section 72's four steps, which are about the loyalty reservation file: its pre-image query over `place_order`, `begin_session_attempt`, `insert_order_from_snapshot` and `admin_set_order_status`, then "2. Apply `20261019…` by name", then a rollback that ends "then drop `loyalty_points_reserved` and `loyalty_redemption_shortfalls`". The section's own step 1 queries follow as headerless fragments, and only then does the correct step 2 appear. The pattern looks like a merge artefact: sections 73 to 75 each say they were renumbered when a sibling branch merged first, so each probably started from a copy of the same base text.
- Evidence: `grep -n 'Apply `20261019…` by name' docs/MIGRATIONS.md` prints three lines, :11177, :11356 and :11625, inside sections 73, 74 and 75, and none inside section 72 (:10805-10997), whose own file is that one. The same grep at fe53628 finds none. Section 73 then continues at :11185 with `select p.proname, md5(p.prosrc), length(p.prosrc)` for `anonymize_account_data`, and its own "2. Apply `20261023…` by name" only at :11204. Section 74 continues at :11364 with the `begin_checkout_session` read and reaches its own step 2 at :11371. Section 75 continues at :11636 with the queries for `request_customer_pos_resend` and reaches "2. Apply `20261022…` by name" at :11649. `grep -n '^### Applying it' docs/MIGRATIONS.md` lists :10790, :11155, :11334 and :11603 and nothing between :10805 and :10997.
- How to reproduce or confirm: run the two greps above and read :11155-11205.
- Impact: all five files are applied, and the sections say they are history, so nobody is misled into an apply today. The cost is to a later reader who reuses these sections as the template for an apply or a rollback. Following section 73's step 4 literally would tell them to drop the loyalty reservation objects, and each section tells them to apply a file that belongs to another section. The file's own rule is that a recorded rollback is re-derived and never run as written.
- Confidence: confirmed (text read at the lines above).
- Suggested fix: give section 72 its own "Applying it" block and delete the copies from sections 73 to 75, restoring their numbered step 1.
- Live step implied: none (documentation only).

### F-DELTA-20-002 The new rollback notes in sections 17 and 18 state two redefinition facts that the migration files contradict

- Severity: low
- Aspect: documentation truth, runbooks
- Where: docs/MIGRATIONS.md:3108-3112 (section 17 note), :3258-3262 (section 18 note)
- Effective: yes
- What is wrong: the 2026-11-26 notes say rollbacks are unsafe because of later redefinitions, which is right, but two of the supporting facts are wrong.
  - Section 17 says `operations_alerts_derive` was redefined "by five (`20260807…`, `20260810…`, `20260820…`, `20260914…`, `20260925…`)". Only three files define that function after section 17's own file: the order-flow condition file, the stranded-order file and `platform_rollup_suppression`. The branch-availability and variant-coverage files redefine `operations_alerts_derive_pre_stranded`, and each header says the wrapper is left alone.
  - Section 17 also says `operations_health_snapshot_internal` has "six later migrations" and points at section 25. Section 25's six count the files after the order-flow card file. Counted from section 17's own file there are seven (the order-flow card file is the first).
  - Section 18 says "`order_refund_due` is redefined by `20261012…` and `20261018…`". Neither file redefines it, and each says so. The only definition in the chain is in the order-confirmation state machine file.
- Evidence: `grep -li 'create or replace function public.operations_alerts_derive(' supabase/migrations/*.sql` lists the July alerts file, the July cron-health file, `20260807…`, `20260810…` and `20260914…`; the same search for `operations_alerts_derive_pre_stranded` hits `20260820…_branch_availability_health_card.sql:1199` and `20260925…_health_card_variant_coverage.sql:1224`, and the second file's header says "`operations_alerts_derive` -- the wrapper -- is left alone" (:47). `grep -li 'function public.order_refund_due' supabase/migrations/*.sql` returns only `20260724…_order_confirmation_state_machine.sql`; `20261012…_cancelled_orders_guard.sql:36` reads "order_refund_due is unchanged" and `20261018…_refund_cancelled_paid_orders.sql:73` reads "order_refund_due: unchanged, and asserted unchanged". Known positive: the same search finds the 20260724 file. The snapshot function's list is `grep -li 'create or replace function public.operations_health_snapshot_internal'`, which gives nine files, seven of them after `20260723…`.
- How to reproduce or confirm: run the greps above from the repository root.
- Impact: the conclusion of both notes (re-deriving beats re-applying) stands, so no one is steered into a harmful action. The figures are offered as evidence in a document whose rule is to recompute counts, and two of them are not true.
- Confidence: confirmed
- Suggested fix: say "three, plus two redefinitions of the inner `_pre_stranded` body" and "seven"; replace the `order_refund_due` clause with `set_order_refund_enrollment`, which those two files do redefine.
- Live step implied: none.

### F-DELTA-20-003 Section 25's corrected rollback note still says the July body "predates all three" after listing six migrations

- Severity: low
- Aspect: documentation truth, partial correction
- Where: docs/MIGRATIONS.md:4141-4161
- Effective: yes
- What is wrong: the 2026-11-26 correction changed "Three later migrations" to "Six" and added three bullets (:4150-4153). The paragraph that follows still reads "The July body predates all three, so re-applying it removes them along with the order-flow card".
- Evidence: :4157 `The July body predates all three, so re-applying it removes them along with the` against :4141-4143 `Six later migrations redefined that function` and the six bullets at :4147-4153.
- How to reproduce or confirm: read :4141-4161.
- Impact: small. The measurement that follows (10 cards before, 8 after) is dated 2026-11-11, and the reader cannot tell which of the six later changes it covered.
- Confidence: confirmed
- Suggested fix: "all six", and say which changes the 2026-11-11 measurement covered.
- Live step implied: none.

### F-DELTA-20-004 Ledger row 75 corrects the first fingerprint claim but leaves the second, which the recompute note says was never reproduced

- Severity: low
- Aspect: documentation truth, fingerprints
- Where: docs/MIGRATIONS.md:1921 (row 75), :1832 (recompute note)
- Effective: yes
- What is wrong: row 75 now reads "§4's skeleton transform over the merged file gave `5a295c494ffc` _(corrected 2026-11-26: it does not ...)_, and over the exact statement text sent to `apply_migration` it gives `5a295c494ffc` — identical, because the file's entire 54-line header is `--` comments". The second clause is the same retired value, with no correction mark. The recompute note at :1832 says "Only row 75's old value, `5a295c494ffc`, was not reproduced". The skeleton of the file is b3aa4d444af2, and a comment-only header cannot make the sent text's skeleton differ from the file's, so the stated "identical" holds only for the true value and not for the quoted one.
- Evidence: I computed the section 4 skeleton of `20260828…_customer_order_state_inflight.sql` (strip `--` comments, remove all whitespace and semicolons, lowercase, md5, first 12 hex): b3aa4d444af2; sha256 prefix d1126bcfc585. The skeleton method was validated on the 86 cells (known positives, all reproduce).
- How to reproduce or confirm: run the transform at :1814-1816 over the file.
- Impact: the row still asserts a fingerprint equality it cannot support, in the row meant to show how a "=" is earned.
- Confidence: confirmed
- Suggested fix: mark the second clause as retired in the same style as the first.
- Live step implied: none.

### F-DELTA-20-005 The new top block misdescribes the order of the banner stack

- Severity: low
- Aspect: documentation truth, navigation
- Where: docs/MIGRATIONS.md:32-36 (the block), banners at :63, :86, :88, :90, :105, :116, :128, :139, :425, :437
- Effective: yes
- What is wrong: the block says the banners from "Updated 2026-11-22" down "are newest-first with exceptions (the 2026-11-11 and 2026-11-12 banners sit near the top, out of date order)". The two 2026-11-24 banners (:86, :88) sit below the 2026-11-22 banner (:63), the two 2026-11-22 banners (:128, :139) sit below the 2026-11-13 "late night" banner (:116), and the 2026-09-16 banner (:437) sits below the 2026-09-13 one (:425). The list of exceptions is incomplete.
- Evidence: `grep -n '^> \*\*Updated' docs/MIGRATIONS.md | head -40` lists the banner dates in that order.
- How to reproduce or confirm: run the grep and read the dates.
- Impact: the block exists to stop readers taking an old banner as current; a reader who trusts "newest-first" will take the first banner after the 2026-11-22 one as the next newest, when two newer ones lie below it. The actual current position is stated correctly in the block's own bullets, so no wrong count results.
- Confidence: confirmed
- Suggested fix: drop the ordering claim or list every exception, and name the 2026-11-24 banners as the newest.
- Live step implied: none.

### F-DELTA-20-006 Section 71 says the guarded defect is not reachable because card payments are off, citing a document that now says the opposite, and was applied after card payments were on

- Severity: low
- Aspect: documentation truth, live-state claim
- Where: docs/MIGRATIONS.md:10674-10676 (section 71); `docs/PAYMENTS.md:42-44` and `CLAUDE.md:88`
- Effective: yes
- What is wrong: section 71 says the defect is "Reachable only once card payments are on in LIVE mode (`app_settings.online_payment_enabled`), as `docs/PAYMENTS.md` §1 records they are not." The note added at :10638 covers only "status lines" ("written, validated, awaiting owner approval", "still unapplied", "frozen"), not this. `docs/PAYMENTS.md:44` records `online_payment_enabled` true at the 07:14 UTC read on 2026-11-22, and row 124 records the apply at 07:18:17 UTC the same morning (:1970), so the sentence was false when the file was applied. The finding it fixes (F-X03-001) was rated high on exactly that reachability.
- Evidence: :10674-10676 quoted above; `docs/PAYMENTS.md:44` "a read-only query made during a migration apply (07:14 UTC) returned `app_settings.online_payment_enabled` = `true`"; `CLAUDE.md:88` repeats it. The section's own header says it was "written 2026-11-22".
- How to reproduce or confirm: read the three lines.
- Impact: low now, because the guard is applied. A reader sizing the original exposure from this section gets "not reachable", and the cited source says it was.
- Confidence: confirmed
- Suggested fix: add a dated marker to the sentence in the style of the other 2026-11-26 corrections.
- Live step implied: none.

### F-DELTA-20-007 Sections 71 and 72 cite audit result files that are not on the default branch

- Severity: low
- Aspect: documentation truth, links
- Where: docs/MIGRATIONS.md:10646 and :10815
- Effective: yes
- What is wrong: section 71 cites `docs/readiness/20261119-full-audit-plan/results/cross/X03-payments-refunds.md` as the source of F-X03-001, and section 72 cites `docs/readiness/20261119-full-audit-plan` for four findings. At the tip checkout neither path exists.
- Evidence: `git ls-tree -r --name-only HEAD | grep -c '20261119-full-audit-plan'` prints 0, and `ls docs/readiness/20261119-full-audit-plan` fails. The file exists only in the separate audit results tree. Known positive: `ls docs/readiness/20261113-card-payments-gaps.md`, which section 65 cites, resolves.
- How to reproduce or confirm: run the two commands from the repository root.
- Impact: a reader cannot follow the cited finding from the repository. This resolves itself if the audit results are merged.
- Confidence: confirmed (at tip; the audit branch may land later)
- Suggested fix: merge the results first, or cite the finding ids and say where the records live.
- Live step implied: none.

## Earlier findings touched

The delta is largely the owner-approved answer to DMG-01 (documents audit of this file). Status at tip, with evidence in docs/MIGRATIONS.md unless another path is named.

Fixed:

- F-DMG-01-002: rows 122 and 123 are class B with live versions (:1968-1969); headings and notes of sections 69 and 70 now say APPLIED (:10327, :10482).
- F-DMG-01-003: a single "Current position" block was added at :13-44.
- F-DMG-01-005: section 5 retitled with the 39 of 169 count (:1834-1836); the 39 recomputed.
- F-DMG-01-006: dated note at :1641.
- F-DMG-01-007: note under section 21's heading (:3446-3457) and the section 11 note (:2684-2685).
- F-DMG-01-010: "safe to ship" now marked superseded by section 43 (:5609).
- F-DMG-01-011 and -012: sections 40 and 41 retitled and annotated (:5948-5955, :6023-6035).
- F-DMG-01-013: parenthesis corrected (:57-61).
- F-DMG-01-014: banner closed with "failures**." (:565).
- F-DMG-01-015: the block explains which section number is meant (:38-44).
- F-DMG-01-016: harness note corrected (:977-984).
- F-DMG-01-017: the four bullets now read "Snapshot as of 2026-08-22 only, kept as history" (:1481).
- F-DMG-01-020 and -021: corrected (:1633-1637, :1792-1796, :1721-1722).
- F-DMG-01-022: three cells recomputed (:1921, :1925, :1926; all 86 cells reproduce, see the method).
- F-DMG-01-024: row 76 now says 66 added and 1 removed (:1922; verified by diff).
- F-DMG-01-025: corrections in row 93 and row 98 (:1939-1944).
- F-DMG-01-026 and -027: false "not recoverable" retracted (:1832); dangling fragments replaced (:1926-1927).
- F-DMG-01-029: reconciliation recomputed (:1980-1990; 130 and 128 verified).
- F-DMG-01-030, -031, -033, -034, -035, -036: dated notes and corrections (:2410, :2401-2406, :2436-2440, :2451-2458, :2050 and neighbours, :2135).
- F-DMG-01-032: 38 corrected to 65 (:2267).
- F-DMG-01-037, -038, -039, -040, -041, -042: corrected (:3070, :3582, :2720, :3089, :5650, :5187).
- F-DMG-01-044, -045, -046, -047, -048, -049, -050, -051: corrected (:4883, :5657, :4617, :4670 and :4686, :4437, :4664-4677, :5491, :4443).
- F-DMG-01-052: the administrator's profile id is removed from the file (:5133; `grep -c` of its prefix is 0). It remains in git history of a public repository, which the delta cannot undo.
- F-DMG-01-053, -054, -055, -058, -059, -060, -061, -062, -063, -067: corrected or annotated (:5963, :5880, :7435 and :7546, :8481-8486, :8072, :8199-8214, notes in every section from 54 to 64 and 69 to 77, :10155, :9198, :5885). The 61 check: sections 65 to 68 carry their own "kept as it was written" marker.
- F-DBM-21-001 and F-DBM-22-007: ledger rows 75, 79 and 80 hold values that reproduce (:1921, :1925, :1926).

Partly fixed:

- F-DMG-01-004: the block admits exceptions but the order is unchanged and the exception list is incomplete (see F-DELTA-20-005).
- F-DMG-01-008: count and "current body" corrected (:4141-4173), but "predates all three" remains (F-DELTA-20-003).
- F-DMG-01-009: section 9-B's count corrected (:2573-2578) and notes added in sections 17, 18, 19, 22 and 23, two of whose facts are wrong (F-DELTA-20-002).
- F-DMG-01-018: dated and flagged as unknown (:1578-1581), still no owner or tracker.
- F-DMG-01-023, -028, -043, -070: the value is flagged as not reproducible or not reconciled (:1903-1904, :1934, :4779, :9831) and left in place.
- F-DMG-01-056: parts (a) and (b) fixed (:6388, :6344); part (c), the section 48 reconciliation, is not.
- F-DMG-01-057: the duplicated paragraph is removed (:7302-7313); the run-on openings were not rechecked.
- F-DBM-17-014: row 58's skeleton is flagged not reproducible (:1904).
- F-GOV-03-006 and F-GOV-03-S003: the new block at :13-44 and the "not recorded here" wording at :1968-1969 give one current position and say two applies went unrecorded; the gap in recording itself is unchanged.

Not fixed:

- F-DMG-01-001: :8498-8500 still says "Online payment is off, so none of this is reachable today" and "Before online payment is enabled, the payment change must refuse such a snapshot". The 2026-11-26 correction inserted at :8481-8486 sits four lines above it and leaves it standing, although `online_payment_enabled` is true (`CLAUDE.md:88`).
- F-DMG-01-019: section 4 still lists `order_idempotency` as class H and its live twin as class F (:1754-1758) against row 15 (:1858).
- F-DMG-01-065, -066, -069.
- F-DBM-27-004: `complete_checkout_session` still named at :891.
- F-DBM-07-S004: the four-argument helper statement at :3941 is unchanged.
- F-DBM-01-013, F-DBM-20-003, F-DBM-20-008, F-DBM-20-S013: ledger text unchanged. F-GOV-03-012 concerns CLAUDE.md and is unaffected here.

Worsened: none in this file. The splice in F-DELTA-20-001 is new damage in text the earlier audit did not see.

## Not verified

- Every statement about live state: history counts 168 to 175, apply times, "no row written", offender counts, and the live pre-image hashes quoted in rows 124 to 130. The audit may not read Production, so these are carried as claims. The local template matches the post-images and the money-path pair.
- Who applied rows 122 and 123, and whether `payment-refund-worker` is active now. The document says the first is unknown and the second was not re-read.
- The pull request facts ( "tree identical to the reviewed head" for #528 and #536, review comments). The merge commits named in the rows exist in the checkout (a56b3f8, 860418f and 780e5bc were opened and their migration counts read), but their review state is not in the repository.
- The 2026-11-11 measurement in section 25 (10 cards before, 8 after) and the other local-chain figures in sections 71 to 77 (100 suites, mutation tables, validation counts). I counted the test cases (11 and 11) and checked the hash tables; I did not rerun the suites or the mutants.
- The claim in section 40 that 63 and 61 orders match two columns (live data).
- The "dangling" and "sic" notes assert that no repository text can settle two values (283 against 304 lines; the 14 cases). I confirmed the 14 is not countable in the suite, not that no other record exists.
- The one commit named as a measurement basis that cannot be resolved (F-DMG-01-066) was not retried.
