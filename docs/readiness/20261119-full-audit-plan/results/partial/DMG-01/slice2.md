# DMG-01 slice 2 findings: `docs/MIGRATIONS.md` lines 1449-1735

Package file: `docs/MIGRATIONS.md` (10197 lines, blob b9fa7661fbd0). This slice: lines 1449-1735, read in full in consecutive ranges 1449-1598, 1599-1668, 1669-1688, 1689-1712, 1713-1735. It covers the tail of the "Earlier applications" list, "Schema alignment", sections 2 to 4 (safety rules, evidence terms, classification summary and the fingerprint paragraphs), and the head of the section 5 ledger table (rows 1 to 79 with the live-only F rows). I also read lines 1380-1448 for context only (not audited here).

Method.

- Read every line. For every code claim in the table rows I opened the migration file in the pinned tree and checked it: cron names and schedules (rows 39, 43, 46, 55), function counts and signatures (rows 47, 71, 77, 79), storage bucket limits and policies (row 73), SECURITY DEFINER and admin gates (row 74), column grants (row 65), index and policy names (rows 59, 64, 78), file line counts, byte counts and sha256 prefixes (rows 44, 57-60, 72, 75-79).
- Recomputed every `repo skel` cell in the slice with the section 4 definition (strip `--` comments, remove all whitespace and semicolons, lowercase, md5, first 12 hex), plus the sha256 prefix, plus the "collapse whitespace" sha256 variant that row 79 describes. Python, `-I`, read-only. Positive control: 38 of the first 39 cells and rows 73, 74, 76, 77, 78 reproduce exactly, so the transform is right and the misses below are real.
- Resolved cited commits with `git log -1` on the pinned worktree. 19 of 20 squash hashes resolve and carry the PR number the row states; `5d39c64` (row 79, "PR #328") does not exist in this checkout, which is shallow (143 commits), so that one is unknown, not wrong.
- Counted section 5 rows and migration files by name: the table has 123 numbered rows at the pinned commit; 39 of the 162 files in `supabase/migrations` have no row (list in F-DMG-01-S2-002).
- Cross-references resolved by reading lines outside the slice, and only for that: package lines 11-40 (header), 1325-1331, 2195-2210 and 6612-6622.
- Current tree: `/tmp/.../wt/auditcur3` at 50a2241. Its `docs/MIGRATIONS.md` has 11492 lines; the slice text sits about 43 lines lower from the section 2 heading onward (section 4 heading at 1576, section 5 heading at 1691). A diff of the whole slice against the current text shows exactly five changes: the section 4 opening sentence, a new "Recomputed 2026-11-24" paragraph, the retitled section 5 heading and its new paragraph, and the `repo skel` cells of rows 75 and 79. Everything else is byte-identical.

No critical or high findings. Nothing in this slice states a live-state fact that I could or did check against Production (Phase 7 owns those: every "verified live", live row count and "0 rows" statement in rows 39 to 79 is marked unverified here).

### F-DMG-01-S2-001 "Schema alignment" says every repository migration is applied and verified, with no date, while the document's own header says files are unapplied

- Severity: medium
- Aspect: Documentation truth (X17), change control (X18), migrations (X06)
- Where: `docs/MIGRATIONS.md:1465-1467` (pinned); current `:1508-1510`. Contradicted by the header at `:11-40` (pinned).
- Effective: yes
- What is wrong: the subsection under "Earlier applications" states the present tense with no date: "The production schema is **functionally aligned with the repository in full**: every repository migration is applied and verified". The same file's header (`:11-13`, `:27-37`) says the opposite for the pinned period: `20260824100000_moyasar_payment_provider.sql` is unapplied on purpose, and "On merge the outstanding set is SIX". The header's "As of 2026-08-22 class E is empty" sentence is explicitly marked superseded; this one is not. The subsection reads as a dated 2026-07 snapshot (it is followed by "The 2026-07-14 trigger-function grant hardening is applied") but nothing says so.
- Evidence: `docs/MIGRATIONS.md:1465-1467`: "The production schema is **functionally aligned with the repository in full**: / every repository migration is applied and verified, based on catalog/object-state". Header, `:27-28`: "two Moyasar-only files are written, validated and NOT applied". The pinned tree holds `supabase/migrations/20260824100000_moyasar_payment_provider.sql` and `20261003120000_moyasar_only_payments.sql` (`ls supabase/migrations | grep -i moyasar`, positive control: both listed). `CLAUDE.md` section 8 records the same unapplied files.
- How to reproduce or confirm: `sed -n '1463,1473p;11,40p' docs/MIGRATIONS.md`.
- Impact: an operator or agent reading section 1 to learn "what is outstanding" gets "nothing" from this paragraph and "six files" from the header. The risk the repository spends most of `CLAUDE.md` section 8 on (an unnamed "apply what is outstanding" sweeping the frozen payment file in) is exactly the case where a reader who trusts "everything is applied" does not see a frozen file coming.
- Confidence: confirmed (text and header); the live state itself is Phase 7.
- Suggested fix: direction only. Date the subsection ("as of 2026-07-14") or replace the sentence with a pointer to the current position in `CLAUDE.md` section 8.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `:1508-1510` is byte-identical.

### F-DMG-01-S2-002 Section 5 is titled "Complete authoritative migration ledger" and 39 of 162 migration files have no row

- Severity: medium
- Aspect: Documentation truth (X17), migrations (X06)
- Where: `docs/MIGRATIONS.md:1646` (heading, pinned); `:1608-1610` (scope note), `:1712-1713` (jump from row 56 to row 57), `:1731` (row 75 note: "this ledger ... is an acknowledged subset"). Cross-reference read outside the slice: `:2195-2210` ("The rows between 2026-07-29 and 2026-08-22 have deliberately **not** been re-derived").
- Effective: yes at the pinned commit; no in the current tree for the heading
- What is wrong: the heading says complete; the scope note two screens above it, row 75 and the note after the table all say subset. Counted by name against `supabase/migrations`, 39 of the 162 files have no row: the five account-deletion migrations (`account_deletion`, `account_deletion_lock`, the three `account_deletion_scheduler_*`); address_single_default, checkout_session_address_fk_set_null and address_description_trim_all_whitespace; erasure_phone_normalization, admin_ranged_orders_and_stats, order_flow_health_card and order_flow_alert_condition; the 2026-08-10 group of ten (order_status_cancellation_integrity through remove_anon_role_helper_rpcs); revoke_refund_trigger_rpc_execute; manual_only_pos_resend; the thirteen ops-roles, branch-availability and branch-delivery files of 2026-08-20; and branch_availability_retention. Row 56 is the 2026-07-29 wave and row 57 is 2026-08-22, so the gap is in the middle of a numbered series. Row 75's own sentence "the ledger, which stops at row 56 for 2026-07-29" is also misleading, because rows 57 to 74 exist.
- Evidence: script over `supabase/migrations/*.sql` against the table's `repo name` column (lines 1652-1779 pinned): 162 files, 123 numbered rows, 39 files with no name match; positive control, the same script matches 123 of the 162. Files confirmed present in the pinned tree for the cited examples, for instance `20260813143000_manual_only_pos_resend.sql` (also the file row 75 says has no row, which is true).
- How to reproduce or confirm: list `supabase/migrations`, extract column 3 of the section 5 table, `comm -23`.
- Impact: a reader treating the table as the completeness oracle (as the heading and the section 2 rule "consult this ledger plus live object verification" invite) concludes that 39 applied migrations are unknown or unapplied. In the other direction, §9-D style alignment work or a "replay risk" read would skip them.
- Confidence: confirmed.
- Suggested fix: direction only. Retitle, or add the 39 rows.
- Live step implied: none.
- Fixed since the pinned commit: yes. Current `:1691-1693`: "## 5. Migration ledger — rows 1 to 130, a subset (39 of the 169 repository files have no row)", with the same 39. The scope-note and row-75 wording are unchanged (see F-DMG-01-S2-005).

### F-DMG-01-S2-003 Section 4 puts `order_idempotency` in class H and its live twin in class F, while row 15 maps them as one class B row

- Severity: low
- Aspect: Documentation truth (X17), migrations (X06)
- Where: `docs/MIGRATIONS.md:1574-1580` (pinned) against `:1668` (row 15). Also `:1325-1331` (cross-reference, outside the slice) and the repeated reconciliation lines near the top of the file ("1 applied under a longer name (row 15, `order_idempotency_and_place_order`) + 2 superseded (rows 8-9)").
- Effective: yes
- What is wrong: section 4 says "H was 2, is 3. The repository-only files are `place_order`, `loyalty` and ... `order_idempotency`", and lists `order_idempotency_and_place_order` among the five live-only F rows, giving `A 8 + B 54 + C 3 + H 3 = 68` and `... + F 5 = 70`. Row 15 says the opposite: repo `order_idempotency` matches live `order_idempotency_and_place_order`, class B, "content-identical; live name is a longer descriptive variant of the same file", and its fingerprint cell reproduces from the file (`cea1fcd356d9`). The newest reconciliations at the top of the file also use "2 superseded (rows 8-9)" and "applied under a longer name (row 15)". Only one of the two readings can hold. The row totals (68 files, 70 rows) survive either reading, because moving one file out of H and one name out of F changes both sides by one; the class totals and the H and F lists do not.
- Evidence: `docs/MIGRATIONS.md:1574-1578` quoted above; `:1668` "| 15 | 20260707121400 | order_idempotency | `cea1fcd356d9` | 20260708062851 | order_idempotency_and_place_order | = | B |". Section 5 itself has H rows only for 8 and 9 (`:1661-1662`) and F rows only for the three at `:1669`, `:1689`, `:1690`. The 2026-07-14 live count in section 3 (39 rows, `:1503`) equals 36 rows of 1-38 that have a live version plus those 3 F rows, which also fits row 15 being B.
- How to reproduce or confirm: `sed -n '1571,1580p;1661,1669p' docs/MIGRATIONS.md`.
- Impact: the "authoritative class algebra" (the section 4 table, called authoritative at `:2198`) carries a classification that the detailed rows contradict, so the H and F counts cannot both be used as a baseline for later reconciliation.
- Confidence: confirmed for the contradiction; which side is right is a live question (Phase 7), though row 15 and the newest reconciliations agree with each other.
- Suggested fix: direction only. Recompute H, F and B once against live and make section 4, row 15 and the header agree.
- Live step implied: none (a read-only live catalog check settles it).
- Fixed since the pinned commit: no. Current `:1617-1621` is unchanged and still disagrees with current row 15 at `:1715`.

### F-DMG-01-S2-004 The account-deletion paragraph says "not yet itemized" and "64 / 65 totals above"; section 4 says "itemized now"; section 5 has no rows for them; no 64 or 65 total exists above

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:1456-1461`, `:1582-1587`, `:1608` (pinned)
- Effective: yes
- What is wrong: three statements about the same five migrations that cannot all be true. `:1456-1461`: they "are applied and live but **not yet itemized/classified in §4/§5** ... They are counted in the 64 / 65 totals above." `:1585-1587`: "Earlier revisions listed them as 'applied and live but not yet itemized'; they are itemized now." Section 5 has no row for them (the five are the first five names of the F-DMG-01-S2-002 list). And "the 64 / 65 totals above" points at nothing: the only other occurrence of that pair in the whole file is `:1608`, below it, and section 4 states 68 and 70.
- Evidence: `grep -n '64 */ *65\|64/65' docs/MIGRATIONS.md` returns `:1461` and `:1608` (and an unrelated row at `:1749`); `grep -n 'account_deletion' docs/MIGRATIONS.md` inside lines 1652-1779 returns nothing, positive control `grep -n 'support_contact'` in the same range returns row 36.
- How to reproduce or confirm: as above.
- Impact: a reader cannot tell whether the five deletion migrations (the account-erasure path, a PDPL-relevant function) are classified, counted, or neither. Low, because the files are applied and the counts elsewhere do include them in class A.
- Confidence: confirmed.
- Suggested fix: direction only. Pick one statement, delete the other, and remove the dangling pointer.
- Live step implied: none.
- Fixed since the pinned commit: partly. The new section 5 paragraph (current `:1693`) names the five as having no row, which settles the "itemized" question for the table; the sentences at current `:1499-1504` and `:1630`, and the dangling "64 / 65", are unchanged.

### F-DMG-01-S2-005 The scope note says section 4 is "authoritative for counts" and that section 5 moved "to 64/65 with the addition of rows 62 to 64"; section 4 is a 2026-08-07 snapshot and rows 62 to 64 are different migrations

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:1535-1536` and `:1601-1610` (pinned)
- Effective: yes
- What is wrong: three stale pieces in one place. (a) `:1535-1536`: "Recomputed from live data on 2026-08-07 and now covering ALL 68 repository files and ALL 70 live rows", while the table that follows sits above a ledger that by the pinned commit has 123 numbered rows while `CLAUDE.md` section 8 records 144 repository files and 148 live rows on 2026-11-11. (b) `:1607-1608`: "only its row list and the arithmetic over it have moved, to **64/65** with the addition of rows 62 to 64"; at the pinned commit rows 62 to 64 are `compute_order_snapshot_variant_fallback`, `place_order_single_tier_resolution` and `import_lazywait_addon_groups` (all 2026-08-26), not the 2026-08-06 and 2026-08-07 additions the sentence is about, because the table was renumbered after the note was written. (c) `:1609-1610` still says to "treat §4 as authoritative for counts".
- Evidence: `:1535-1536`, `:1607-1610` quoted; rows 62-64 at `:1718-1720`. Count of numbered rows: 123 (script above).
- How to reproduce or confirm: `sed -n '1535,1536p;1601,1610p;1718,1720p' docs/MIGRATIONS.md`.
- Impact: a stale statement of authority, not a harmful instruction. The header already says its counts are a dated snapshot, which limits the damage.
- Confidence: confirmed.
- Suggested fix: direction only. Date the section 4 table as a snapshot (done in the current tree for its first sentence) and rewrite or delete the scope note.
- Live step implied: none.
- Fixed since the pinned commit: partly. Current `:1578-1579` now reads "as of THAT date ... This is a dated snapshot, not the current position ... the current counts are in `CLAUDE.md` §8", which fixes (a). The scope note at current `:1644-1653` ((b) and (c)) is unchanged.

### F-DMG-01-S2-006 Three `repo skel` cells and their notes do not match the definition they cite: row 75 matches nothing, row 79 uses a third transform, row 42 holds a sha256

- Severity: low
- Aspect: Documentation truth (X17), evidence standard (§3.2)
- Where: `docs/MIGRATIONS.md:1731` (row 75), `:1735` (row 79), `:1698` (row 42), `:1628-1633` (the definition), `:1635-1644` (the drift paragraph); pinned
- Effective: yes for the notes; no for the row 75 and 79 cells in the current tree
- What is wrong: section 4 defines `skel` as the md5 (first 12 hex) of the SQL after removing comments, all whitespace and semicolons, lowercased. Recomputed from the pinned files: row 75's cell is `5a295c494ffc`, but the skeleton is `b3aa4d444af2` and the sha256 prefix is `d1126bcfc585`; the cell matches neither, yet the row note says "§4's skeleton transform over the merged file gives `5a295c494ffc`". Row 79's cell `d3ea9fce042f` is the sha256 of the comment-stripped, whitespace-collapsed text, which is the transform the row 79 note spells out "because §4 names it without defining it"; but `:1628-1630` does define section 4's transform, and it is a different one (the skeleton is `f6fc27eb01a4`). So row 79's `=` compares two values computed under a rule that is not the one the column header cites. Row 42's cell `0f4de301255c` is the file's sha256 prefix, not a skeleton, while the drift paragraph at `:1635-1637` says the column "drifted from that definition at row 93". Rows 73, 74, 76, 77 and 78 reproduce exactly (positive control).
- Evidence: the script described in the method note: row 75 cell `5a295c494ffc` vs skel b3aa4d444af2 vs sha d1126bcfc585 vs collapsed-sha d28623f7bce7; row 79 cell `d3ea9fce042f` equals collapsed-sha, skel f6fc27eb01a4, sha 87030c05fcc6; row 42 cell `0f4de301255c` equals sha 0f4de301255c, skel 4e523779. The current tree's own 2026-11-24 recomputation paragraph reports the same two corrections (b3aa4d444af2 and f6fc27eb01a4), which is independent agreement.
- How to reproduce or confirm: strip `--` comments with a regex, delete `[\s;]+`, lowercase, md5, take 12 hex, for `supabase/migrations/20260828090000_customer_order_state_inflight.sql` and `20260903120000_operations_alert_email_dispatch.sql`.
- Impact: the fingerprint is the evidence behind each "content-identical" class B claim (`:1631-1633`). Where it does not reproduce, the claim rests on the surrounding prose and the body-hash checks quoted in the same notes, which do reproduce (rows 75 and 79 quote file sha256 prefixes that match). The apply itself is not in question.
- Confidence: confirmed (recomputed); the live-side values in these cells are not checkable offline.
- Suggested fix: direction only. Recompute the three cells and notes with one stated transform, and state the row 42 exception in the drift paragraph.
- Live step implied: none (the live-side half needs a read-only catalog read in Phase 7).
- Fixed since the pinned commit: partly. Current rows 75 and 79 hold `b3aa4d444af2` and `f6fc27eb01a4` (`:1778`, `:1782`) and the new paragraph at `:1689` explains it; but the row 75 note still says the transform gives `5a295c494ffc`, row 79's note still says "§4 names it without defining it", and row 42 and the "drifted ... at row 93" sentence (`:1678`) are unchanged.

### F-DMG-01-S2-007 Rows 57 and 58 quote 32-hex "skel" values that do not reproduce from the repository files

- Severity: low
- Aspect: Documentation truth (X17), evidence standard (§3.2)
- Where: `docs/MIGRATIONS.md:1713` (row 57), `:1714` (row 58); pinned
- Effective: yes
- What is wrong: row 57: "Executable SQL identical to the file (`skel` `0262280dd19823dcf85ab2b8b125d10b` both sides)". Row 58: "(`skel` `89e6adeef95a6ff70b73a6298c672103` both sides)". Section 4's transform over the pinned files gives `822b757e2d37...` and `2d6cddccd85e...`. I also tried skipping the lowercase step, keeping semicolons, stripping only whole-line comments, and hashing the raw file: no variant reproduces either value. Rows 59 and 60, written the same way, do reproduce (their 32-hex values begin with the same 12 hex as the recomputed skeleton). The values are also 32 hex where section 4 defines 12.
- Evidence: Python over `supabase/migrations/20260819120000_order_note_length_limit.sql` and `20260821170000_order_item_notes.sql`: standard transform md5 822b757e2d372ec3fa13... and 2d6cddccd85e1636546a...; four variants each, none equal to the quoted value. Positive control: the same code reproduces rows 59 (`5de875f4a230`) and 60 (`bbe1a916bc9a`).
- How to reproduce or confirm: as above.
- Impact: the "identical both sides" statement for these two applies (the ones the owner asked to see correctly attributed, `:1713`) cannot be re-derived. The body hashes in other notes do reproduce, so this is a record-keeping gap, not a sign the apply was wrong.
- Confidence: confirmed for non-reproduction; the cause (a different input text, for example the live condensed text) is unknown.
- Suggested fix: direction only. Recompute against the file and state which text was hashed.
- Live step implied: none.
- Fixed since the pinned commit: no. Both quoted values are still present in the current tree.

### F-DMG-01-S2-008 Row 76 states the diff against row 72 as "54 lines added and zero removed"; the real diff is 66 added and 1 removed

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:1732` (pinned)
- Effective: yes
- What is wrong: "A `diff` of this function body against row 72's shows **54 lines added and zero removed**, so every pre-existing rule is byte-identical". Extracting `order_integrity_watchdog` from the two migrations (from `create or replace function` to the closing `$$;`, 439 and 504 lines) and diffing gives two hunks: 63 lines inserted after line 314 (the R12 and R13 blocks) and one comment line replaced by three comment lines; that is 66 lines added (33 code, 31 comment, 2 blank) and 1 removed. The removed line is the comment "this v1 stays at the approved 11-rule scope", which the new file edits because the scope is now 13 (the file says so in the replacement text). So the conclusion holds for executable code (nothing existing changed) but "byte-identical" and "zero removed" do not.
- Evidence: `diff w72.sql w76.sql` hunks `314a315,377` and `324c387,389`; positive control, the same extraction applied to row 72 against the original watchdog body gives exactly the two `order_type = 'pickup'` lines row 72 claims.
- How to reproduce or confirm: `awk '/create or replace function public.order_integrity_watchdog/{f=1} f{print} f&&/^\$\$;/{exit}'` on both files, then `diff`.
- Impact: none for behaviour. A reader repeating the check gets a different number and may doubt the row.
- Confidence: confirmed.
- Suggested fix: direction only. State the figure measured, or say "no executable line removed".
- Live step implied: none.
- Fixed since the pinned commit: no. The sentence is present at current `:1779`.

### F-DMG-01-S2-009 Claims in this slice that I checked and found true (recorded so the consolidator does not re-check them)

- Severity: info
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:1449-1454`, `:1475-1492`, `:1500-1531`, `:1541-1567`, `:1654-1735`
- Effective: yes
- What is wrong: nothing; this is the positive record.
- Evidence:
  - Live versions in the "Earlier applications" list (`:1447-1454`) equal rows 39 to 46 exactly, and the cited section numbers (13, 14, 15, 16, 20) exist with matching titles.
  - Section 4 arithmetic: `8+54+3+3 = 68` and `8+54+3+5 = 70` (`:1554-1555`); class C rows are 10, 32, 34 and class A rows 36 to 38 (+5 unlisted), matching `:1591-1593` and `:1582-1589`; the 39 live rows at 2026-07-14 (`:1503`) equal 36 live-versioned rows of 1 to 38 plus the three F rows.
  - 19 of the 20 squash hashes cited in rows 39 to 79 resolve in the pinned checkout with the stated PR number (c6579e6 #67, 4c3d0bd #71, 411c7c9 #73, 91c11b7 #75, 06c9bb0 #85, aff65ce #222, 0eeb66d #231, b36e7d8 #256, fa0faf8 #269, 47f18f2 #272, c4b46c1 #275, 1837ca6 #281, 32a6f42 #287, d763d79 #286, f7515e5 #205, 14da59f #300, 44a27cf #301, fc3d76a #313, e36fff1 #112); `5d39c64` (row 79, #328) does not resolve in this shallow checkout: unknown. Row 75's claim that `f7515e5` introduced `20260813143000_manual_only_pos_resend.sql` and the TypeScript change together is true (`git show --stat`).
  - File facts: row 44 (33198 bytes, sha256 c86412dd413e), row 57 (182 lines), row 58 (833), row 59 (572), row 60 (798), row 72 (474 lines, 24857 bytes, sha 0298a4d9294f), row 76 (553 lines, 29639 bytes), row 77 (231, 11363), row 78 (90, 4999, two executable statements), row 79 (805, 37166), and every quoted sha256 prefix in rows 72 to 79; row 75's "54-line header" is 54 comment lines before the first statement.
  - Code facts: cron names and schedules (rows 39, 43, 46, 55); row 47's two functions; row 64's two partial unique indexes; row 65's six columns and `grant select (profile_id, is_active)`; row 71's 6-argument drop and 7-argument create; row 73's 5242880-byte limit, MIME list and three policies; row 74's two SECURITY DEFINER, `is_admin()`-gated functions and `for update`; row 76's R12 and R13 scoped to `('syncing','blocked')`; row 77's table, two new functions, 13-argument `otp_begin_send` and `pg_advisory_xact_lock(hashtext(...))`; row 79's two added settings columns, three outbox columns, `operations_alert_outbox_v2_dispatch`, three redefined and four created functions; row 63's 23 executable `raise exception` lines (24 raw, one in a comment).
  - Section 2 safety rules agree with `CLAUDE.md` sections 2, 5 and 8.
- How to reproduce or confirm: commands as in the method note.
- Impact: none.
- Confidence: confirmed, except the one hash noted unknown.
- Suggested fix: none.
- Live step implied: none.
- Fixed since the pinned commit: not applicable (nothing to fix).

## Could not verify

- Every "verified live", live-version, live-row-count, "0 rows" and "Moyasar absent" statement in rows 39 to 79 and in lines 1500-1531 (Phase 7).
- The live-side fingerprint (`live skel`) in every row: only the repository side was recomputed.
- Row 79's squash `5d39c64` (shallow checkout).
- The rows 85 to 100 fingerprint claim in the drift paragraph (`:1635-1644`): those rows lie outside this slice.
