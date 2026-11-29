# DMG-01 slice 1 findings: docs/MIGRATIONS.md lines 1-1448

Package file: `docs/MIGRATIONS.md` (10197 lines, blob b9fa7661fbd0, matches ledger.tsv and `git hash-object` in the plan worktree).
Slice read: 1-1448 in six consecutive reads (1-250, 251-500, 501-750, 751-1000, 1001-1225, 1226-1450). Lines 1449-1450 were shown by the last read and used only to resolve a list; they are not claimed.

Current tree: `auditcur3` at 50a2241. I diffed the pinned lines 1-1448 against the current file: the only differences are two insertions (27 lines after pinned line 26, 16 lines after pinned line 59). So every pinned line still exists unchanged in the current tree. Line mapping: pinned n is current n for n up to 26, n+27 for 27 to 59, and n+43 from 60 on.

No code units apply to this document (documents are covered by ranges and the claims register).

## What the slice is

Section 1 of the migration ledger, "Purpose and production status". It is about 1,290 lines of stacked dated banners (newest first, mostly), then a snapshot of the 2026-08-22 position, the 2026-08-05 and 2026-07-29 application records and the "Earlier applications" list.

## What I checked, and what held

- Every `sha256`, line count and byte count the banners record for nine migrations (`loyalty_earn_on_settlement`, `security_audit_db_hardening`, `promo_disclosure_hardening`, `loyalty_earn_snapshot_path`, `branch_reference_entries`, `branch_delivery_requests`, `digest_external_delivery_line`, `platform_rollup_suppression`, `alert_recovery_email_pairing`) against the files in the pinned tree: all nine match (hash prefixes, lines, bytes). Test: the same command printed a different value for each file, so it can fail.
- Every "ledger row N" with a live version in the banners against the §5 table: rows 79-80, 82-95, 103-121 all agree on the live version stamp (checked by script, not by eye). The section numbers the banners cite (§44-§70) match the `##` headings.
- The chain of history-row counts across the November banners (161, 162, 164, 165, 166, 167) and the file counts (155, 158, 159, 160, 161, 162) is internally consistent, including "N files = applied + 2 superseded + unapplied".
- Code claims: `order_item_note_is_acceptable` is `language sql` and calls `order_note_normalized` (`20260821…_order_item_notes.sql:93-102`); the `payment-refund-worker` schedule is `*/5 * * * *` (`20260729…_payment_refund_scheduler.sql:274-276`); the 24-hour and 2-day bounds of the OTP sweep (`20260911…_otp_retention_sweep.sql:79,87`) and the 2-day rule in `otp_reserve_send` (`20260831…_otp_login_rate_limit.sql:121,192`); `operations_alert_outbox_v1_dormancy` is named in the email-dispatch migration; `driver_subsystems` is in the rollup-suppression migration; `between 1 and 10` in the multipliers migration; `is distinct from 'online'` in the earn-on-settlement migration; case counts of the paired suites (`loyalty_earn_on_settlement_test.sql` has CASE 1, 2-3, 3b, 4, 5, 5b, 6, 7 = 8; `branch_delivery_requests_test.sql` has 19, with CASE 14 and 19 as described).
- Referenced documents and sections exist: `INCIDENT_RESPONSE.md` 1b, `OWNER_ACTIONS.md` 32, 47.6, 47.13, 53, 57, `LOYALTY.md` 2-5, `GO_LIVE_READINESS.md` A6 and X3, `AGENTS.md`, the three docs of the Migration package.
- The 2026-07-29 wave table (lines 1426-1435) and the 2026-08-22 table (1300-1301) match ledger rows 47-58.

Live-state claims in this slice (history-row counts, "payment-refund-worker is inactive", "card payments are OFF", hashes of stored function bodies, outbox row counts) are not checkable here; they belong to Phase 7 and I rely on none of them.

## Findings

### F-DMG-01-S1-001 Section 1 opens with the oldest outstanding-set banners, which contradict the newer ones directly below them

- Severity: medium
- Aspect: Documentation truth (X17), change control (X18)
- Where: `docs/MIGRATIONS.md:27-47` (the 2026-11-11 and 2026-11-12 banners), against `:49-59` and `:61-71`; also `:13-14`, `:296-299`
- Effective: yes
- What is wrong: the file says it is the single source of truth and must be read for the current position, yet the first two banners a reader meets state an outstanding set of SIX and then NINE files, and the next banner says "NOTHING is outstanding", and the one after says "exactly ONE". The banners are newest-first except these two, which belong after the 2026-11-13 and later ones. The first banner is also headed "Updated 2026-11-11" while its text cites two pull requests "merged 2026-11-12" (lines 31-32), so it was edited after its date without a new date. Lines 41-42 say "the eight listed in the note below", but the note that lists eight is not the next one. Lines 296-299 then admit the entries below "stop at 2026-09-16" and send the reader to `CLAUDE.md` §8 and the ledger for the current position, and `CLAUDE.md` §8 has the same stacked structure. Section 1 never states the current position in one place that a reader can find without reading about 1,290 lines.
- Evidence: line 27-30: "On merge the outstanding set is SIX: `20260824…`, `20260929…` (§51), `20261002…` (§54, #436, merged 2026-11-12), `20261005…` (§57, #445, merged 2026-11-12) and these two." Line 40-43: "On merge it joins the unapplied set, which is the eight listed in the note below, so NINE." Line 49-50: "the Moyasar go-live chain is APPLIED, and NOTHING is outstanding." Line 68-69: "the outstanding set is exactly ONE, this file". Line 296-299: "The entries below stop at 2026-09-16 ... Read the current position from `CLAUDE.md` §8 and the ledger, not from the newest entry here."
- How to reproduce or confirm: read lines 1-72 in order; compare the outstanding counts. The row-number and version checks in the banners agree with §5 (I checked), so the counts are each right for their own date; the defect is order and the lack of a current-state block.
- Impact: an operator or an agent that reads the top of the file and stops gets a wrong outstanding set (six or nine files, most of which are applied). Every banner says "name the target by version", which limits the harm, but the document exists to prevent exactly the "apply the outstanding migrations" instruction.
- Confidence: confirmed
- Suggested fix: direction only. One dated "Current position" block at the top, regenerated or checked on each apply, and the history moved below it; keep old banners as history, labelled as such, in strict date order.
- Live step implied: none
- Fixed since the pinned commit: partly. The current tree inserts a 2026-11-22 banner and two 2026-11-24 banners at `docs/MIGRATIONS.md:27-53` that say nothing is outstanding. That banner says it supersedes only the banners that call "any of these files written or unapplied" (the five audit-fix files), so the SIX and NINE banners remain at current `:54-90` with no supersession note.

### F-DMG-01-S1-002 A banner records, and leaves in place, a contradiction with ledger row 122 and section 69

- Severity: medium
- Aspect: Documentation truth (X17), documentation consistency (CLAUDE.md §14)
- Where: `docs/MIGRATIONS.md:61-71` against the §5 table rows 122 and 123 and the headings of §69 and §70 (outside the slice; opened only to resolve this cross-reference)
- Effective: no (at the current tip)
- What is wrong: the 2026-11-19 banner says `20261017…_advisor_fixes` "IS applied (by name), although ledger row 122 and §69 on the default branch still say otherwise; that record is not this change's to rewrite". So at the pinned commit the same file states that a migration is applied and, in its ledger and its own section heading, that it is not. The banner is correct about the live state (the later reconciliation confirms it) and honest about the gap, but it leaves a reader who follows the row or the §69 heading believing a migration is unapplied that Production already holds. The Moyasar-era rule in this file is to name the target by version, so a reader who re-applies from the ledger could run it again.
- Evidence: line 65-67: "20261017…_advisor_fixes IS applied (by name), although ledger row 122 and §69 on the default branch still say otherwise". Pinned table: row 122 state cell begins "NOT APPLIED (read live 2026-11-18: no history row ...". Pinned heading (line 9898): "## 69. Advisor fixes: one RLS init-plan and 21 covering indexes — WRITTEN 2026-11-18, NOT APPLIED (ledger row 122)".
- How to reproduce or confirm: `grep -n '^## 69\.' docs/MIGRATIONS.md` in the pinned tree and read row 122 of §5.
- Impact: low operational risk (the apply is by name and the banner is explicit), but it is a recorded self-contradiction in the authoritative ledger.
- Confidence: confirmed
- Suggested fix: direction only. Correct the row and heading in the same change that discovers the contradiction, or do not merge the banner without them.
- Live step implied: none
- Fixed since the pinned commit: yes for the rows. In the current tree row 122 reads "Applied (live version `20261118…`); found applied by a live read on 2026-11-22" (`docs/MIGRATIONS.md:1825`), row 123 likewise (`:1826`), and the headings are "APPLIED (found live 2026-11-22; ledger row 122)" at `:9971` and `:10124`. The banner itself is unchanged (current `:104-114`) and its sentence "still say otherwise" is now false, so the banner is stale rather than the ledger.

### F-DMG-01-S1-003 The ledger that is called complete and "the full mapping" has no row for 39 of 162 repository files, and the slice admits "a subset"

- Severity: medium
- Aspect: Documentation truth (X17), migration ledger (X18)
- Where: `docs/MIGRATIONS.md:3-7` (single source of truth), `:25` ("the row-level detail in §5"), `:1331-1332` ("§5 maps a subset of the rows"), `:1351-1360` (the three 2026-08-05 files, which appear in no ledger row); cross-reference only: §5 heading at line 1646 ("Complete authoritative migration ledger"), line 1469-1473 ("the full mapping is in §5")
- Effective: yes
- What is wrong: the document presents itself as the authoritative history ledger and §5 as complete, while section 1 itself says §5 "maps a subset of the rows". I computed the gap: of the 162 migration files in the pinned tree, 39 have no §5 row whose repo-version cell equals the file's version, and 35 are not named anywhere in §5's text. They include `address_single_default`, `checkout_session_address_fk_set_null` and `address_description_trim_all_whitespace` (the three files whose application is recorded only in this slice at lines 1356-1360), `erasure_phone_normalization`, `admin_ranged_orders_and_stats`, the 2026-08-10 security and staff-role set, and the 2026-08-20 operations set. Their applied versions therefore exist only in prose sections, and "class B" (line 1346) is a classification no ledger row carries for them.
- Evidence: line 1331-1332: "§4 carries that full class-by-class algebra, reconciling both sides exactly as of that date; §5 maps a subset of the rows." Command (pinned tree, §5 text cut from `## 5.` to `## 6.`): for each `supabase/migrations/*.sql`, take the version prefix and test for a table cell `| <version> |`; output "files=162 missing_by_repo_version=39 rows=123". A looser test (version string anywhere in §5) still leaves 35. The test is valid: the same loop finds all 123 files that have rows, and a version I knew was present (the `20260819…` order-note file at row 57) was not reported.
- How to reproduce or confirm: `s=$(grep -n '^## 5\.' docs/MIGRATIONS.md | cut -d: -f1); e=$(grep -n '^## 6\.' docs/MIGRATIONS.md | cut -d: -f1); sed -n "${s},${e}p" docs/MIGRATIONS.md > /tmp/ledger.txt; for f in supabase/migrations/*.sql; do v=$(basename $f | cut -c1-14); grep -q -E "\| $v \|" /tmp/ledger.txt || echo $f; done | wc -l` (local only, writes outside the repository).
- Impact: a reader or a script that reconciles files against §5 gets 39 false "unrecorded" files; the 2026-08-07 reconciliation ("both sides reconcile exactly") cannot be redone from the table. The harm in practice is documentation reliability, not a wrong apply.
- Confidence: confirmed for the counts; the reason (a deliberate subset versus an omission) is not stated anywhere I read. This slice does not read §5 or §4; the consolidator should reconcile with the slices that do.
- Suggested fix: direction only. Either add the missing rows or retitle §5 and fix the three sentences that call it complete; keep §4's algebra tied to whichever set is meant.
- Live step implied: none
- Fixed since the pinned commit: no. In the current tree (169 files, 130 rows) the same method reports 39 missing, and the lines quoted are unchanged (current `:1374`, `:1394-1403`).

### F-DMG-01-S1-004 A superseded note names the wrong position as the one in CLAUDE.md section 8

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:16-25`
- Effective: yes
- What is wrong: the note says "the current position is in CLAUDE.md §8 (**107 repository files / 112 live rows**)". `CLAUDE.md` §8 never presented 107/112 as the current position in the pinned tree: its "Current position" paragraph at `CLAUDE.md:332-333` reads "160 repository files on the default branch / 166 live history rows" (2026-11-18). The figure 107/112 belongs to a 2026-08-26 snapshot. The sentence is inside a note headed "Superseded", so it is partly protected, but it is a pointer plus a number, and the number is not what the pointer leads to.
- Evidence: line 23-25 quoted above; `CLAUDE.md:332`: "Current position 2026-11-18, read live AFTER the refund back-off apply: 160 repository files on the default branch / 166 live history rows".
- How to reproduce or confirm: read the two lines.
- Impact: a reader chasing the pointer finds a different, newer number and has to work out which is meant.
- Confidence: confirmed
- Suggested fix: direction only. Give the date with the number, or drop the number.
- Live step implied: none
- Fixed since the pinned commit: no. Unchanged at current `:24`; current `CLAUDE.md` §8 now has a "Where the current position is" pointer at `CLAUDE.md:204`, and its newest position is 169 / 175.

### F-DMG-01-S1-005 A banner ends mid-sentence

- Severity: low
- Aspect: Truth of comments and names, documentation quality
- Where: `docs/MIGRATIONS.md:509-510`
- Effective: yes
- What is wrong: the last sentence of the `20260919…_security_audit_db_hardening` banner stops at "**0 new" with an unclosed bold marker and no continuation. The sibling banners finish with "failures**." (lines 591-592, 798-799). The loss also drops that banner's mutation-testing sentence, so the banner's validation claim is incomplete.
- Evidence: line 509: "> Cold chain: 132 migrations, 73 suites, 71 passed, 2 quarantined, **0 new" then a blank line at 510.
- How to reproduce or confirm: read lines 505-512.
- Impact: small. The unclosed bold also depends on the Markdown renderer to recover.
- Confidence: confirmed
- Suggested fix: direction only. Restore the sentence from the commit that introduced it.
- Live step implied: none
- Fixed since the pinned commit: no. Unchanged at current `:552`.

### F-DMG-01-S1-006 Section references use two numbering schemes and relative pointers that no longer resolve

- Severity: low
- Aspect: Documentation truth (X17), links and references
- Where: `docs/MIGRATIONS.md:260`, `:281`, `:412`, `:485`, `:563`, `:796`, `:990`, `:1037` (and `:363`); relative pointers at `:41-42`, `:1233-1234`
- Effective: yes
- What is wrong: the banners write "§6", "§5" and "§15" meaning `CLAUDE.md` sections (payment freeze, owner-approval actions, "verify the artifact"), in the same sentence as MIGRATIONS.md sections ("Moyasar (frozen, §6), `20260929…` (§51)"). In this file §5 is the ledger, §6 is "Why `db push` is unsafe" and §15 is "Completed migration: Order Integrity Watchdog (2026-07-22)". The repeated instruction "re-hash the MERGED copy before applying, per §15" therefore points, inside this file, at the watchdog migration; the rule it means is `CLAUDE.md` §15 and this file's own §9-B.7 (which line 836 cites correctly). Separately, "the eight listed in the note below" (lines 41-42) and "per the block at the top of this section" (line 1233-1234) were true when written and are not now: later banners were inserted above them.
- Evidence: line 281: "Moyasar (frozen, §6), `20260929…` (§51) and this file (§53)". Line 412: "re-hash the MERGED copy before applying, per §15." Heading at line 2599: "## 15. Completed migration: Order Integrity Watchdog (2026-07-22)"; heading at line 2211: "## 6. Why `db push` is unsafe". Line 1233-1234: "superseded hours later by `20260907…_loyalty_pickup_only`, per the block at the top of this section".
- How to reproduce or confirm: `grep -n -E '^## (5|6|15)\.' docs/MIGRATIONS.md`.
- Impact: a reader following the pointer reads the wrong section. I found no case where this changes an apply.
- Confidence: confirmed
- Suggested fix: direction only. Write "CLAUDE.md §N" for the other document, as line 238 and line 836 already do; avoid "above"/"below" in banners that will be stacked.
- Live step implied: none
- Fixed since the pinned commit: no (all lines unchanged, shifted).

### F-DMG-01-S1-007 The local-harness note names the wrong file for the Vault stub

- Severity: low
- Aspect: Truth of comments and names
- Where: `docs/MIGRATIONS.md:840-855`
- Effective: yes
- What is wrong: the note says the harness stubs Vault "(`.github/sql-ci/harness.sql`)" and that an existing `vault.create_secret` stub was in `harness.sql`. Both stubs were moved to `bootstrap.sql` on 2026-09-19 so that migrations can call them, and `harness.sql` now says so. The note's lesson is still valid; its file reference is not.
- Evidence: `.github/sql-ci/harness.sql:70`: "-- vault.create_secret / vault.update_secret MOVED TO bootstrap.sql."; `.github/sql-ci/bootstrap.sql:497-` defines `vault.create_secret(new_secret text, new_name text default null, new_description text default '')` (three arguments, as the note says).
- How to reproduce or confirm: open the two files at those lines. Search validated: `create_secret` is found in `bootstrap.sql` and is mentioned in `harness.sql`.
- Impact: low. A reader looking for the stub looks in the wrong file.
- Confidence: confirmed
- Suggested fix: direction only. Name `bootstrap.sql`, or say where it was when the note was written.
- Live step implied: none
- Fixed since the pinned commit: no. The text is unchanged (current `:883`); `harness.sql:70` in the current tree still says MOVED.

### F-DMG-01-S1-008 The 2026-08-22 status block and its two follow-on paragraphs read as current, and one is misplaced

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:13-14` (first bold sentence of §1), `:1313-1324` (four undated status bullets), `:1345-1349` (version-alignment paragraph)
- Effective: yes
- What is wrong: the section called "Purpose and production status" begins with "As of 2026-08-22 class E is empty again: every repository migration is applied to Production", which is false today and is only corrected by a "Superseded" banner under it. Near the end the section restates that snapshot as four undated bullets in present tense: "Repository migration files ...: **97**", "Live `schema_migrations` rows: **103**", "Unapplied repository files: **0**", "Latest live version: **`20260822…`**". Production has since moved to 167 rows (pinned) and 175 (current). The bullets sit under a sentence that dates them ("Two files were applied on 2026-08-22") but a reader who scrolls to them or searches for "Latest live version" finds a 3-month-old position. Separately, the paragraph at 1345-1349 explains why version alignment was not done for "the three applied on 2026-08-05", yet it follows the 2026-08-22 table and comes before the heading that introduces the 08-05 files at line 1351.
- Evidence: line 13-14 and 1313-1316 as quoted; line 1345-1346: "Version alignment was deliberately NOT performed (run-book Step 3, §9-D). `apply_migration` stamped apply-time versions that differ from the repository filenames, so the three applied on 2026-08-05 are class **B**".
- How to reproduce or confirm: read lines 1293-1360.
- Impact: low; the dated heading sentence limits it.
- Confidence: confirmed
- Suggested fix: direction only. Date each bullet, or fold the 2026-08-22 block under a "Snapshot" heading, and move the alignment paragraph under the 2026-08-05 heading.
- Live step implied: none
- Fixed since the pinned commit: no (unchanged at current `:13-14`, `:1356-1359`, `:1388`).

### F-DMG-01-S1-009 One open item has no owner, date or tracker, and one live-state claim has no date

- Severity: low
- Aspect: Documentation truth (X17), runbook (X18)
- Where: `docs/MIGRATIONS.md:1405-1408`, `:1437-1441`
- Effective: unknown
- What is wrong: "**Still outstanding: the application smoke test** (run-book Step 4.5) ... has **not** been done" is the 2026-08-05 address-default smoke test, left open in a section that is otherwise records. I found no other document that tracks it (`OWNER_ACTIONS.md` and `GO_LIVE_READINESS.md` have no mention of this test; the search was validated, since both files contain other "smoke" hits and the term finds `MIGRATION_APPLICATION_20260822.md`). It is unknowable from the repository whether it has since been done. The bold sentence "The refund worker scheduled by `payment_refund_scheduler` is DISABLED" is correct in context (it was set inactive on 2026-07-29) and later banners (lines 91, 134) say it is still inactive at 2026-11-18, but it is a live-state statement without a date at line 1437, in a repository where the Moyasar go-live (`OWNER_ACTIONS.md` §47.16) re-enables the job.
- Evidence: line 1405-1408: "Still outstanding: the application smoke test (run-book Step 4.5). Adding two addresses and promoting one, and the three delete cases, must be exercised in the mobile app as a real customer. That needs a device and a signed-in account and has **not** been done." Line 1437: "**The refund worker scheduled by `payment_refund_scheduler` is DISABLED.**"
- How to reproduce or confirm: the smoke test cannot be confirmed from the repository; Phase 7 can read the cron job row (`active`) as catalog only.
- Impact: low. An undated open item is either done and unrecorded or forgotten; an undated "DISABLED" can be wrong after the §47.16 step.
- Confidence: suspected (stale), settled by the owner for the first item and by a catalog read for the second
- Suggested fix: direction only. Date the claim, and either close the smoke item or move it to `OWNER_ACTIONS.md`.
- Live step implied: a read of `cron.job` for the second item (Phase 7); an owner statement for the first.
- Fixed since the pinned commit: no (unchanged at current `:1448`, `:1480`).
