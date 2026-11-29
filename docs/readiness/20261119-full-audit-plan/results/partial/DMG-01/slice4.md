# DMG-01 slice 4 findings: docs/MIGRATIONS.md lines 1756-2316

Package file: `docs/MIGRATIONS.md` (10197 lines at the pinned commit, blob b9fa7661fbd0).
Slice read: 1756-2316 in full, in five consecutive reads (1756-1825, 1825-1934, 1935-2063, 2064-2193, 2194-2316; line 1825 was read twice at the seam; the ledger rows are single lines of up to 6 KB, so the first read was split small). Nothing outside the slice was read for audit purposes. Cross-references were resolved at: `docs/MIGRATIONS.md` 1646-1779 (table header and rows, to recompute a count), 1742 (row 86), 3162-3204 (section 21), 7786-7796 and 9084-9090 (section 55 and 65 hash tables), 1533-1560 (section 4); `docs/OWNER_ACTIONS.md` headings; the migration files named in the rows; `apps/mobile/src/services/rpcContractParity.test.ts`; `.github/sql-ci/`.

What the slice is: the last 24 rows (100 to 123) of the section 5 ledger table, the "Reconciliation check" paragraph, the long per-row narrative for rows 71 to 88 and 73 to 75, the end of section 5 (the class algebra), sections 6, 7 and 8, and the start of section 9 (A-note on RPC argument names and the first lines of the A-note on CI existing-data replay).

Current tree: `auditcur3` at 50a2241. `docs/MIGRATIONS.md` there has 11492 lines. Section 5 was retitled "Migration ledger, rows 1 to 130, a subset" and the reconciliation paragraph recomputed (130 / 128); rows 122 and 123 are now applied. The other statements below are unchanged there, with the current line numbers given.

## What was checked and held (no finding)

These are claims the slice makes that I recomputed and found true. They are listed because a "no findings" reading of 24 dense rows needs the evidence.

- Rows 100 to 123 name 24 migration files. Every file exists in `supabase/migrations/`. For each, the recorded sha256 prefix, line count and byte count match the file exactly (computed with `sha256sum`, `wc -l`, `wc -c`). Example: row 115 `c0fe06f4a45f`, 2299 lines, 112061 bytes; row 119 `cb2c8d704610`, 2832 lines, 149646 bytes.
- The "statements" md5 values the rows record equal the md5 of the merged file (or of the file without its final newline, as each row says) in every case where the row quotes one: row 103 `7e653d1b33da`, 104 `c95300da88be`, 105 `f85db7a5f181`, 106 `1b00c120668d`, 107 `d1f77ede1382`, 108 `3810ae2cd9db`, 109 `eb1da1278915`, 110 `5ccebe79c50b`, 112 `12b20aad3394`, 113 `a1951fa2ccf2`, 114 `c9d35cda7b14`, 116 `590d76f18f64`, 118 `e02c4d2a2bf4`.
- Unicode-escape counts match the rows' transport-deviation text: row 111 file has 14 `\uXXXX` escapes (7 code points, each twice); row 115 has 50 (25 code points, each twice; the 25 are exactly the trim set the row names); row 119 has 25, of which 20 are at or above U+0020. The row 119 arithmetic "63 bytes saved" reproduces: one 1-byte escape saves 5, one 2-byte saves 4, eighteen 3-byte save 54, total 63. Rows 112, 113, 114, 116, 117, 118, 120 carry no `\u` escape, as stated.
- Live-history arithmetic is consistent row to row: 147 to 148 (row 103) through 165 to 166 (row 121), no gap or repeat. The "N files = A applied + 2 superseded + U unapplied" sums in rows 105, 110, 112, 113, 116, 117, 119, 120 and 121 all add up, and the outstanding-set lists in rows 105, 107, 110, 112 and 113 shrink by exactly the file each row applied.
- Section references resolve: `docs/MIGRATIONS.md` sections 51 to 70 carry the row numbers the table gives (51 = row 109, 52 = 103, 53 = 104, 55 = 115, 56 = 116, 57 = 111, 58 = 113, 59 = 105, 60 = 112, 61 = 106, 62 = 107, 63 = 108, 64 = 117, 65 = 119, 66 = 118, 67 = 120, 68 = 121, 69 = 122, 70 = 123); `docs/OWNER_ACTIONS.md` sections 40, 41.7, 47.2 to 47.5, 55 to 58 exist with matching titles. Of the ten commit hashes the slice names, nine resolve in the pinned repository (`182f670`, `8aac448`, `0dd6a20`, `902cd1a`, `b17ee00`, `7a79841`, `36cbdb4`, `d27916d`, `de7edbe`); the exception is in F-DMG-01-S4-010.
- Behaviour claims checked against the migration files: row 100 (a new `app_settings` column), 109 (eleven `revoke truncate, trigger, references` statements; two policies), 110 (four `add constraint ... on delete set null` and `drop not null` on `requested_by`), 112 (six audit triggers: one order-status, five admin tables), 105 and 107 (the `42501` messages quoted), 121 (`refund_retry_delay` is 5 minutes times 2^(n-1) capped at 6 hours, so n=7 gives 5:20:00 and n=8 gives 6:00:00 as the row says), 122 (21 `create index`), 102 (ten `create or replace function`; assertions 10.5 enumerates five closure RPCs and 10.8 forbids `push_devices`), 101 (assertions 5.5, 5.9; the migration is file 141 in filename order; 13 `"svc"` expectations in `operations_alerts_digest_test.sql`).
- The money-path pair `12b6816d…` / `22e2d429…` recorded as unchanged across rows 100 to 123: in the repository the last migration that redefines `place_order` or `compute_order_snapshot` is `20260924120000`; none of the 24 files in this slice redefines either (grep over `supabase/migrations/`).
- The A-note's code claims: `apps/mobile/src/services/rpcContractParity.test.ts` exists and refuses DROP CASCADE of table/view/type/domain/schema/extension/language and DROP OWNED (lines 53-64, 427-436); `src/lib/campaigns.ts` is imported only by its own test; `discounts_campaigns_test.sql` and `promo_disclosure_test.sql` call `compute_campaign_discount` by name; `manual_only_pos_resend_test.sql:30` calls `request_customer_pos_resend` with a bare uuid; the function's parameter is still `p_order_id` (`20261012120000_cancelled_orders_guard.sql:178`). `.github/sql-ci/existing-data.sh` exists and is called from `run.sh`; the blocking switch `SQL_CI_EXISTING_DATA_BLOCKING` is read in `run.sh` and is not set in `sql-suites.yml`, so "report-only" is true.
- Narrative timing claims reproduce from CLAUDE.md and the row stamps: row 75 applied 4 minutes 54 seconds after the merge (18:17:34 to 18:22:28), row 76 about 50 minutes after #300 (11:04:53 to 11:54:57), row 79 06:46:38, row 80 08:23:17, row 81 12:31:16, rows 82 to 87 stamps, row 78 index count 18 to 16.

Live-state claims (history counts, row counts in tables, grants measured as roles, cron job states, deploy versions, the `payment-refund-worker` being inactive) are not verified here; they are marked for Phase 7. This audit has no live access.

## Findings

### F-DMG-01-S4-001 Ledger rows 122 and 123 say "NOT APPLIED" while the files were already applied; the current ledger corrects them

- Severity: medium
- Aspect: Documentation truth (X17), live-state claim for Phase 7
- Where: `docs/MIGRATIONS.md:1778` (row 122, state cell and notes) and `:1779` (row 123); the narrative at `:1786` ("row 122 does not, because it is written and not applied (class E)")
- Effective: yes at the pinned commit; no in the current tree
- What is wrong: the two last rows of the ledger table state that `20261017120000_advisor_fixes` and `20261018120000_refund_cancelled_paid_orders` are unapplied, class E, "apply on explicit owner approval". The current ledger records both with live versions (`20261118120101` for row 122, `20261119051739` for row 123) and says they were "found applied by a live read on 2026-11-22" and that "the apply was not recorded in this ledger when it happened". By the live version stamps, row 122 was applied on 2026-11-18 at 12:01 UTC, so the pinned row's dated read ("read live 2026-11-18: no history row") can only have been made before that time, and row 123 on 2026-11-19 at 05:17 UTC, about five and a half hours before the pinned commit (2026-11-19 13:54 +03, which is 10:54 UTC). So at the pinned commit the ledger told a reader that two migrations, one of which turns on automatic refunds of paid cancelled orders (row 123), were waiting for approval when both were live. Rows 118 and 119 show how this ledger normally records an apply: a same-day note by the session that did it. These two were applied without that note.
- Evidence: `docs/MIGRATIONS.md:1778`: "| 122 | 20261017120000 | advisor_fixes | `f7880fc0b55a` | — | — | — | E | **NOT APPLIED** (read live 2026-11-18: no history row; `checkout_sessions_select_own` still bare; none of the 21 index names exists) | CONFIRMED | apply on explicit owner approval, **named by version** |". `:1779`: "**NOT APPLIED** (written 2026-11-19; no live read made by this change)". Current tree `docs/MIGRATIONS.md:1825`: "**Applied (live version `20261118120101`); found applied by a live read on 2026-11-22. The apply was not recorded in this ledger when it happened, so who applied it and how is not recorded here.**" and `:1826` the same with `20261119051739`. Pinned commit time: `git log -1 --format=%cI fe53628` gives 2026-11-19T13:54:17+03:00.
- How to reproduce or confirm: compare `docs/MIGRATIONS.md:1778-1779` in the pinned tree with `:1825-1826` in the current tree. To settle the live fact, read `supabase_migrations.schema_migrations` for the two names (Phase 7, catalog read only); I did not.
- Impact: an operator or an agent reading the pinned ledger would believe a refund-enrolment change and 21 indexes were outstanding. The ledger's own rules (CLAUDE.md section 8: name the target by version) mean a re-apply attempt would be read-checked first, so the harm is wasted effort and a wrong picture of what the refund path does today, rather than a bad write.
- Confidence: likely. The current ledger and the version stamps say so, but both are documents; the live history is not read here.
- Suggested fix: already made for the two rows in the current tree. The lasting fix is a rule that an apply is recorded in the ledger in the same session, which the table already says is the norm.
- Live step implied: none.
- Fixed since the pinned commit: yes. Current `docs/MIGRATIONS.md:1825-1826`.

### F-DMG-01-S4-002 The reconciliation count says 122 rows and names row 122 as the only unapplied one; the table holds 123 rows

- Severity: low
- Aspect: Documentation truth (X17), counts
- Where: `docs/MIGRATIONS.md:1781-1789` (the "Reconciliation check" paragraph), `:1805` ("Rows 89-121 are not described in the narrative")
- Effective: yes at the pinned commit; no in the current tree
- What is wrong: the paragraph says "the rows above detail **122 repository rows, 119 of which carry a live version**" and that row 122 is the one without a version besides rows 8 and 9. It then gives its own method: "every data row between the header and this paragraph, split on whether column 2 and column 5 hold a 14-digit version". Applying that method to the pinned table gives 123 data rows, 119 with both versions; the rows without are 8, 9, 122 and 123. Row 123 was added without updating the paragraph. Line 1805 stops at row 121 although rows 122 and 123 exist.
- Evidence: the count was recomputed with a script over `docs/MIGRATIONS.md` lines 1653-1779 (header at 1652): `data rows 123`, `live 119`, non-live rows 8, 9, 122, 123. The paragraph's own history line records that it is recomputed by hand each time ("it read 121 / 119 when row 121 was marked applied..."). The correction paragraph at `:1791-1803` explains that an earlier stale figure here ("88 repository / 89 live") went unnoticed for thirteen rows.
- How to reproduce or confirm: count rows whose first cell is an integer between the header row and `:1780`, and test cells 3 and 6 for 14 digits.
- Impact: low. The figure is a stated, reproducible check and this is its second known lapse. A reader relying on it for "how many rows are unapplied" gets one too few.
- Confidence: confirmed.
- Suggested fix: recompute when a row is added, or replace the sentence with the script's output. The current tree did the recompute (130 / 128).
- Live step implied: none.
- Fixed since the pinned commit: yes. Current `docs/MIGRATIONS.md:1835` (130 rows, 128 live) and `:1859` (rows 89 to 130).

### F-DMG-01-S4-003 "There is no repository-only/UNAPPLIED file (class E is empty)" in the same section as two class E rows; section 6 also says every file is already applied

- Severity: low
- Aspect: Documentation truth (X17), contradiction inside one document
- Where: `docs/MIGRATIONS.md:2208` (and `:2220-2221`, "even though **every one of them is in fact already applied**"); contradicted by `:1778` and `:1779` (class E)
- Effective: yes at the pinned commit; partly in the current tree
- What is wrong: the end of section 5 states, undated, that class E is empty. Two rows of the table 430 lines above are class E at the pinned commit. Section 6's argument that `db push` would replay files "even though every one of them is in fact already applied" has the same fault. Both sentences are carried from 2026-08-07 and 2026-08-22, when they were true, and were not dated or re-checked when the file grew.
- Evidence: `docs/MIGRATIONS.md:2208`: "**There is no repository-only/UNAPPLIED file** (class E is empty). The live-only F-class rows carry no repository file." `:1786`: "row 122 does not, because it is written and **not applied** (class E)".
- How to reproduce or confirm: read `:1778`, `:1779`, then `:2208`.
- Impact: a reader taking the section 5 summary at face value would believe nothing is outstanding. Low, because the dangerous version of this belief (which file is outstanding) is handled in CLAUDE.md section 8, not here.
- Confidence: confirmed.
- Suggested fix: date the sentence ("as of 2026-08-22") or derive it from the table.
- Live step implied: none.
- Fixed since the pinned commit: partly. The text is unchanged at current `docs/MIGRATIONS.md:2262` and `:2274-2275`, but rows 122 and 123 are now class B, so the sentence is true again by accident, not by repair.

### F-DMG-01-S4-004 "Current totals are 107 files / 112 rows" next to a table that records 160 files and 166 live rows

- Severity: low
- Aspect: Documentation truth (X17), counts presented as current
- Where: `docs/MIGRATIONS.md:2200-2203`
- Effective: yes
- What is wrong: the end of section 5 says section 1 carries a 2026-08-22 snapshot (97 files / 103 rows) "superseded by the note directly beneath it, the current totals are **107 files / 112 rows**". Those were the totals on 2026-08-26 or 2026-08-27. The ledger rows 119 to 121 above in the same slice state 158 to 160 files and 164 to 166 live rows, and the repository holds 162 migration files at the pinned commit (`ls supabase/migrations/*.sql | wc -l`). The sentence uses "current" and is not dated, and it points the reader to CLAUDE.md section 8 for the real figure only indirectly.
- Evidence: `docs/MIGRATIONS.md:2201-2203`: "superseded by the note directly beneath it — the current totals are **107 files / 112 rows**". Row 121 (`:1777`): "160 files = 158 applied + 2 superseded (rows 8-9) + **0 unapplied**" and "Live history **165 to 166**".
- How to reproduce or confirm: `ls supabase/migrations/*.sql | wc -l` gives 162 in the pinned tree (169 in the current tree).
- Impact: low. A stale count in a paragraph about stale counts. The same count is in `docs/MIGRATIONS.md` section 1 (outside this slice).
- Confidence: confirmed.
- Suggested fix: remove the number and point to CLAUDE.md section 8, or date it.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `docs/MIGRATIONS.md:2256`.

### F-DMG-01-S4-005 The row 86 narrative says the function reads "38 distinct columns" and, two sentences later, that "all 65" are present

- Severity: low
- Aspect: Documentation truth (X17), contradiction inside one paragraph
- Where: `docs/MIGRATIONS.md:2064-2067`
- Effective: yes
- What is wrong: the narrative for row 86 says "This function reads 38 distinct columns across seven tables ... All 65 are present in live `information_schema` (0 missing)". Row 86 in the table (`:1742`) records that the original text said "38 columns across six tables", that review corrected it on #350 to "65 distinct columns across SEVEN tables", and that a count quoted as evidence must be recomputed from the artifact. The table row and CLAUDE.md section 8 carry the corrected 65; the narrative had "six" changed to "seven" and the 38 left.
- Evidence: `docs/MIGRATIONS.md:2064-2067`: "This function reads 38 distinct columns across seven tables, so one renamed column would have shipped a data-rights endpoint ... All 65 are present in live `information_schema` (0 missing)". `:1742`: "This function reads **65 distinct columns across SEVEN tables**".
- How to reproduce or confirm: grep `38 distinct` in `docs/MIGRATIONS.md`; the migration (`supabase/migrations/20260912120000_export_my_data.sql`) is the artifact to recount; I did not recount the 65 here (the later migration `20261014120000_export_my_data_payments.sql` redefines the function, so the live function no longer matches the 2026-09-09 figure in any case).
- Impact: low. It is the exact failure the paragraph about review on #350 exists to prevent, left in the document that records the lesson.
- Confidence: confirmed (the contradiction); the right figure is unverified.
- Suggested fix: change 38 to 65.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `docs/MIGRATIONS.md:2118-2121`.

### F-DMG-01-S4-006 Section 6 presents "eight aligned, 60 of 68 files" as current; the repository holds 162 files

- Severity: low
- Aspect: Documentation truth (X17), counts presented as current
- Where: `docs/MIGRATIONS.md:2213-2230`
- Effective: yes
- What is wrong: "Currently **eight** repository versions match ... would still consider the remaining **60 repository files** (68 - 8) unapplied ... it is now **60 against 68**". The 68 is the 2026-08-07 file count; the pinned tree has 162 migration files, so the remaining set is about 154 (by this paragraph's own arithmetic). The ledger table in the same slice marks every applied-since row "Version NOT aligned", so the aligned set is still three July-14 files plus five deletion files, but the unaligned set is not 60. The tail of the paragraph ("the count grows with every migration applied through `apply_migration`") predicts exactly this and then stops updating.
- Evidence: `docs/MIGRATIONS.md:2213-2215`: "Currently **eight** repository versions match live migration-history versions". `:2227-2230`: "it is now **60 against 68**. `db push` gets _more_ dangerous over time". Count of rows in the pinned table whose repository version equals the live version: three (rows 36, 37, 38); the five deletion migrations are not in the table by the ledger's own note.
- How to reproduce or confirm: `ls supabase/migrations/*.sql | wc -l` is 162 in the pinned tree; the eight filenames named in the paragraph all exist there.
- Impact: low, and it understates the danger the section exists to state. The prohibition on `db push` is unaffected.
- Confidence: confirmed for the file count; the aligned count (eight) depends on live history and is unverified.
- Suggested fix: date the figures or compute them; keep the conclusion.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `docs/MIGRATIONS.md:2267-2283`.

### F-DMG-01-S4-007 Section 6 says replaying the refund scheduler migration would re-create and re-activate the worker; the file refuses to run when the job exists

- Severity: low
- Aspect: Documentation truth (X17), claim about code
- Where: `docs/MIGRATIONS.md:2242-2243`
- Effective: yes
- What is wrong: the replay-risk list says "re-running the refund scheduler migration would re-create and re-activate the `payment-refund-worker` cron, defeating the deliberate disable in section 21". The migration (`20260729090000_payment_refund_scheduler.sql`) guards against exactly this: a `DO` block raises if a job named `payment-refund-worker` exists. Section 21 says the job was disabled, not removed ("The job row ... retained"), so on Production the replay would abort at that block and, being one transaction, change nothing. The real hazard of a `db push` replay at that file is the abort in the middle of a batch (already listed above it), not a silent re-activation. The statement also contradicts `docs/MIGRATIONS.md:3186` (section 21): "The job row, its `*/5 * * * *` schedule and its command are **retained**".
- Evidence: `supabase/migrations/20260729090000_payment_refund_scheduler.sql:101-102`: "SELF-VERIFYING: refuses to apply if a 'payment-refund-worker' cron job already exists, so a re-apply can never create a duplicate schedule." and `:116-121`: `if exists (select 1 from cron.job where jobname = 'payment-refund-worker') then raise exception 'a cron job named "payment-refund-worker" already exists ...'`. The only `cron.schedule` is at `:274`, after the guard. The file is identical in the current tree.
- How to reproduce or confirm: read the two line ranges. I did not execute it: the guard is a plain `raise` inside a `DO` block, which reading settles; running the file would need a clone with pg_cron and a job of that name.
- Impact: low. It is an overstatement that makes the replay look worse than it is in one respect; the conclusion that `db push` is forbidden stands.
- Confidence: confirmed by reading. It would be wrong only if the job were deleted in Production, which section 21 and rows 119 to 121 say it is not.
- Suggested fix: replace the bullet with the actual behaviour (abort at the guard, mid-batch).
- Live step implied: none.
- Fixed since the pinned commit: no. Current `docs/MIGRATIONS.md:2296`.

### F-DMG-01-S4-008 The per-row narrative cites "totals move to N/N+1 above" for rows 77 to 88; no such totals exist above, and the document retracts the 88/89 figure

- Severity: low
- Aspect: Documentation truth (X17), dangling reference
- Where: `docs/MIGRATIONS.md:1832-1839`, `:1848`, `:1853`, `:1869`, `:1885`, `:1908`, `:1917`, `:1946`, `:1980`, `:2023`, `:2058`, `:2101`, `:2129`
- Effective: yes
- What is wrong: each of these says the "totals move to **77/78 ... 88/89** above". The paragraph "above" (the reconciliation check) holds one pair, 122 / 119, measured a different way. The correction at `:1791-1803` says the earlier "88 repository / 89 live" line was a plain row count and "89 live matched nothing in the table and has no recorded derivation", and that it was replaced rather than incremented. So thirteen narrative sentences carry increments of a figure the document itself calls unfounded, and point at a place where it no longer is. `:1848` adds "see row 78 for where they stand now", which sends the reader to a row that holds no totals.
- Evidence: `:1848`: "totals moved to **77/78** at the time — see row 78 for where they stand now." `:2129`: "Class B, so the totals move to **88/89** above." `:1795-1799`: "'88 repository' was a plain row count and '89 live' matched nothing in the table and has no recorded derivation."
- How to reproduce or confirm: grep `totals move` in the pinned and current files (11 single-line hits in the slice; `:1838-1839` and `:1869-1870` are split across lines, and the 81/82 sentence at `:1908` wraps too, which makes 13 in all).
- Impact: low. A reader checking the narrative against the paragraph above finds nothing to check it against.
- Confidence: confirmed.
- Suggested fix: delete the "totals move to" clauses or mark them as the historical pair they were.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `docs/MIGRATIONS.md:1902` onwards (same sentences, same wording).

### F-DMG-01-S4-009 The loyalty-terms gap is narrated as open; it was closed on the day of the apply

- Severity: low
- Aspect: Documentation truth (X17), history presented as current
- Where: `docs/MIGRATIONS.md:1936-1942` (row 82 narrative), `:2016-2020` (row 84 narrative)
- Effective: yes
- What is wrong: row 82's narrative says `offers_loyalty_terms` v2.1 "describes neither channel, and its redemption sentence is now misleading on delivery. That is recorded as an owner action (`OWNER_ACTIONS.md` section 32) rather than fixed in passing". Row 84's says the terms "promise advance notice ... and it is already behind on pickup-only. Expiry is the second item queued behind that one correction". `docs/OWNER_ACTIONS.md` section 32 is titled "CLOSED 2026-09-09 — loyalty terms corrected to v2.2": v2.2 was published at 07:56:15 UTC the same day, stating pickup-only for both earning and redeeming. CLAUDE.md section 8 says the same. Neither passage in this document is marked as superseded, and `docs/MIGRATIONS.md` never mentions v2.2 (grep `v2.2` finds nothing in either tree). The present-tense wording ("is now misleading", "is already behind") is what a reader meets. The pointer does lead to a section that says CLOSED, which softens it.
- Evidence: `docs/MIGRATIONS.md:1936-1942` and `:2016-2020` as quoted; `docs/OWNER_ACTIONS.md` heading "## 32. CLOSED 2026-09-09 — loyalty terms corrected to v2.2".
- How to reproduce or confirm: grep `v2.2` in `docs/MIGRATIONS.md` (no hits); read `docs/OWNER_ACTIONS.md` section 32.
- Impact: low. A reader of the ledger alone would think a live legal document is wrong today. Per PLAN 5.8, history kept on purpose is not stale unless presented as current; here it is in the present tense.
- Confidence: confirmed.
- Suggested fix: add one sentence to each passage ("closed the same day by v2.2, `OWNER_ACTIONS.md` section 32").
- Live step implied: none.
- Fixed since the pinned commit: no. Current `docs/MIGRATIONS.md:1992` and `:2072`.

### F-DMG-01-S4-010 One commit named as a measurement basis cannot be resolved in the pinned repository

- Severity: info
- Aspect: Documentation truth (X17), unverifiable reference
- Where: `docs/MIGRATIONS.md:1796` ("Measured against `c0f9c33`")
- Effective: unknown
- What is wrong: the correction paragraph says the table at `c0f9c33` held 88 data rows with 86 live versions. `git cat-file -t c0f9c33` in the audit worktree fails ("Not a valid object name"), while the other nine commit hashes this slice names all resolve. The repository may have been squashed or the object is not in this clone. I could not recompute the 88 / 86 figure, so the correction's evidence stands unverified, though its conclusion (the old figure was wrong) is independently supported by the table.
- Evidence: `git -C <auditplan> cat-file -t c0f9c33` returned "fatal: Not a valid object name c0f9c33".
- How to reproduce or confirm: run the same command in a full clone.
- Impact: none beyond a reference that cannot be followed from this checkout.
- Confidence: suspected; a full clone would settle it.
- Suggested fix: none needed if the object exists upstream.
- Live step implied: none.
- Fixed since the pinned commit: unknown; the sentence is unchanged in the current tree.
