# DMG-01 slice 9 findings: docs/MIGRATIONS.md lines 8776-10197

Package DMG-01, file `docs/MIGRATIONS.md` (blob b9fa7661fbd0), slice 9 of 9, read 8776-10197 in five consecutive reads (8776-9025, 9026-9325, 9326-9625, 9626-9925, 9926-10197; no line skipped). The slice holds the tail of section 64, then sections 65 to 70 (ledger rows 117 to 123).

Method. Each checkable claim was compared with the pinned tree (`auditplan`, fe53628) and the current tree (`auditcur3`, 50a2241):

- sha256, line count and byte count of all seven migration files named in the slice (full sha256 string of each appears in the slice, and matches the file); md5 of the section 66 file;
- the count of `\u` escapes in the two snapshot migrations;
- a clone of the local chain template, queried read-only (dropped afterwards): post-image `md5(prosrc)` and length of 14 replaced functions, the refund back-off schedule 1 to 12, the 21 index names, the policy text, trigger binding, grants on the two enrolment functions, the absence of a CHECK on `order_refunds.reason`;
- case counts of the six paired SQL suites; test counts of the TypeScript suites; the code paths and symbols the slice names;
- a diff of lines 8776-10197 against the same region of the current file.

Result of the diff: the current region differs only in the headings and a one-paragraph banner of sections 69 and 70, and in the last four lines of section 70 (they moved past the region end).

Claims checked and found true (no finding): all seven sha256/line/byte fingerprints; the post-image hashes of `export_my_data`, `finalize_order_refund`, `refund_retry_delay`, `order_integrity_watchdog`, `operations_health_snapshot_internal` (as written), `set_order_refund_enrollment`, `open_order_refund_record`, `list_payments_needing_attention`, `payments_needing_attention_internal`, `begin_payment_attempt`, both claim functions; the schedule 5, 10, 20, 40, 80, 160, 320, 360 minutes; 21 indexes of which 11 end in `_by`; the 89-row class table sums to 89; the mutant lists add up to the stated counts (18, 14, 14, 11, 25, 8, 14); the share-size table arithmetic against the 256 KB limit at `apps/mobile/src/features/profile/dataExport.ts:43`; history counts 161 to 166 chain without a gap; file counts 159 (at 0dd6a20) and 160 (at 902cd1a) match `git ls-tree`.

Claims about live state (rows read live, cron job state, history counts, 0 incidents, 82 orders) are not verifiable here and are marked for Phase 7.

No critical or high finding in this slice.

### F-DMG-01-S9-001 Sections 69 and 70 say the migration is NOT APPLIED, but both were applied before the pinned commit

- Severity: medium
- Aspect: Documentation truth (X17), change control (X18), migration ledger
- Where: `docs/MIGRATIONS.md:9898` (section 69 heading), `:9900-9903`, `:10049` (section 70 heading), `:10051-10058`; the same state is repeated in ledger rows 122 and 123 (`docs/MIGRATIONS.md:1778-1779`, outside this slice)
- Effective: yes at the pinned commit; no in the current tree
- What is wrong: the headings read "WRITTEN 2026-11-18, NOT APPLIED (ledger row 122)" and "WRITTEN 2026-11-19, NOT APPLIED (ledger row 123)", and the section 70 opening paragraph calls section 69 "unapplied as recorded on the default branch". The current tree records live versions for both: 69 at `20261118…` (2026-11-18 12:01:01 UTC) and 70 at `20261119…` (2026-11-19 05:17:39 UTC). The pinned commit is dated 2026-11-19T13:54:17+03:00 (10:54 UTC), so both applies are earlier than the commit that this document was audited at. Section 69's file was merged at 14:54 +03 on 2026-11-18 (11:54 UTC, commit subject ends "(unapplied)") and applied seven minutes later; section 70's file was merged at 08:16 +03 on 2026-11-19 (05:16 UTC) and applied one minute later.
- Evidence: pinned `docs/MIGRATIONS.md:9898`: `## 69. Advisor fixes: one RLS init-plan and 21 covering indexes — WRITTEN 2026-11-18, NOT APPLIED (ledger row 122)`. Current `docs/MIGRATIONS.md:9971-9973`: `... — APPLIED (found live 2026-11-22; ledger row 122)` followed by `**Applied; live version 20261118 plus a time stamp (12:01:01 UTC). Found by a live read on 2026-11-22; the apply was not recorded here when it happened.**` Current `:10124-10126` says the same for section 70 (stamp 20261119, 05:17:39 UTC). `git log --format='%h %cI %s' fe53628 -- supabase/migrations/20261017…_advisor_fixes.sql` returns `f14d8e0 2026-11-18T14:54:44+03:00 Advisor fixes: ... (unapplied) (#491)`. On the local chain clone, `checkout_sessions_select_own` reads the wrapped form, all 21 index names exist, and `set_order_refund_enrollment` carries the new body (`ae3484c4ee1c`, 971 characters), so the files themselves do what the sections describe.
- How to reproduce or confirm: read the two headings at the pinned commit; read the current headings and the banner; compare the live version stamps (a stamp is an apply-time value) with the pinned commit date. Phase 7: `select version from supabase_migrations.schema_migrations` for the two stamps, read-only.
- Impact: for three days the repository's own ledger said that automatic refunds of cancelled paid card orders (section 70) and the policy and index change (section 69) were not live, while both were. Anyone sizing the effect of cancelling a paid card order, or counting outstanding migrations, would have been wrong; the section 70 behaviour moves money once the refund worker is switched on. The current banner says who applied them and how "is not recorded here", so two Production schema writes had no recorded approval trail at the time (CLAUDE.md section 5 and section 8 require a named owner approval for each). The current tree already corrects the status; it cannot recover the missing approval record.
- Confidence: confirmed for the dates and the stale wording; unknown for who applied (not recorded anywhere I could read)
- Suggested fix: direction only. Done in the current tree for the status; a ledger-write rule (apply and record in the same step) would stop the recurrence. The same pattern appears in two earlier ledger rows (73 and 74), which CLAUDE.md section 8 says were first written as gap rows.
- Live step implied: none
- Fixed since the pinned commit: yes (`docs/MIGRATIONS.md:9971-9973` and `:10124-10126` in the current tree, 50a2241)

### F-DMG-01-S9-002 Section 68 says the snapshot migration "carries the same six `\u` escapes"; it carries 25

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:9725-9727` (section 68); contradicted by `:9109` (section 65) and `:8986-8988`
- Effective: yes
- What is wrong: section 68 describes `20261016…` (refund back-off) as carrying "the same six `\u` escapes as `20261013…`, all inside the health snapshot's payment configuration read". Section 65 states the snapshot carries 25 `\u` escapes, 20 at or above U+0020 and five control characters. The count matters because the section tells the approver how the apply transport changes the stored body.
- Evidence: `docs/MIGRATIONS.md:9726`: "`\u` escapes as `20261013…`, all inside the health snapshot's payment configuration read (see the post-image table)". `docs/MIGRATIONS.md:9109`: "The snapshot carries 25 `\u` escapes." Command: `grep -o '\\u[0-9a-fA-F]\{4\}' supabase/migrations/20261016…_refund_retry_backoff.sql | wc -l` returns 25, the same for `20261013…`; the escapes sit on three consecutive lines (1581-1583 and 1402-1404) inside one `E'...'` whitespace list. The stored lengths in section 68's own table, 50 878 as written against 50 778 as stored, differ by 100 = 20 escapes times 5 characters, which agrees with 25 escapes (20 decoded, 5 control characters left as written) and not with six. A search term check: the same grep found the known positive in `20261013…`.
- How to reproduce or confirm: the command above, in the pinned worktree; compare the two table rows at `:9810-9811`.
- Impact: low. The decoded-length figures in the same section are right, so an approver who follows the hashes is not misled; one who follows the count would expect a different decoded length.
- Confidence: confirmed
- Suggested fix: direction only: state 25 (20 decoded, 5 left as written), or point to section 65's sentence.
- Live step implied: none
- Fixed since the pinned commit: no (the sentence is identical in the current tree at `docs/MIGRATIONS.md:9799`)

### F-DMG-01-S9-003 Section 64's title and body present "a cancelled order is never refunded automatically" as standing; section 70 reverses it and section 64 never says so

- Severity: low
- Aspect: Documentation truth (X17), contradictions between sections
- Where: `docs/MIGRATIONS.md:8778` (title), `:8827-8830`, `:8866-8867` (PG-13 left to the owner); reversed by `:10049-10101` (section 70); no `§70` reference anywhere in `:8778-8975`
- Effective: yes
- What is wrong: the section 64 title says a cancelled order is "never resent, sent, refunded automatically or paid". Since `20261018…` (section 70, live from 2026-11-19 05:17 UTC) a paid card order that is cancelled is enrolled for an automatic refund with reason `order_cancelled`. Section 64's own suite had a case pinning the opposite ("a cancelled order is refunded by hand, never automatically", CASE 13), which section 70 records it changed on purpose. Section 64 keeps the history text correctly ("kept as it was written"), but its title and the ledger-style heading are read as the current rule, and nothing in the section points forward to section 70. The PG-13 decision it lists as the owner's is made in section 70 (`:10054`, "do the auto refund").
- Evidence: `docs/MIGRATIONS.md:8778`: `## 64. A cancelled order is never resent, sent, refunded automatically or paid — APPLIED 2026-11-14`. `:10146-10152`: "`cancelled_orders_guard_test.sql` CASE 13 pinned 'a cancelled order is refunded by hand, never automatically'. It was changed deliberately". `sed -n 8778,8975p docs/MIGRATIONS.md | grep -c '§70\|20261018'` returns 0 (the search term was validated: the same grep over 10049-10197 finds both). The same title is repeated in `docs/OWNER_ACTIONS.md:5287` (other package).
- How to reproduce or confirm: read the title, then section 70's "What it changes".
- Impact: low. Section 70 follows within the same document and says what changed; the operator step "stop refunding cancelled orders by hand" is in `docs/OWNER_ACTIONS.md` section 61, so the double-refund risk is covered where the steps are. The title still reads as a present-tense rule that is no longer true for paid card orders.
- Confidence: confirmed
- Suggested fix: direction only: a one-line "partly superseded by section 70" note under the heading, or a title that names what the file does (the claim and enrolment guards).
- Live step implied: none
- Fixed since the pinned commit: no (title unchanged at `docs/MIGRATIONS.md:8851` in the current tree)

### F-DMG-01-S9-004 Section 66 records no validation result for the full chain run ("see the pull request")

- Severity: info
- Aspect: Documentation truth (X17), evidence standard
- Where: `docs/MIGRATIONS.md:9405-9406`
- Effective: yes
- What is wrong: every other section in the slice records the full-chain result in the document (migrations applied, suites run, passed, quarantined, new failures: `:8941-8945`, `:9153-9156`, `:9622-9627`, `:9842-9847`, `:10004-10010`, `:10136-10141`). Section 66 says only "see the pull request for the final run. The file re-applies cleanly." The run that justified an owner approval and a Production apply is therefore not in the repository; it lives in a pull request thread that CLAUDE.md section 6 and the plan (rule 6) treat as an unreliable carrier.
- Evidence: `docs/MIGRATIONS.md:9405`: "- **Full private chain:** see the pull request for the final run. The file re-applies cleanly."
- How to reproduce or confirm: compare with the neighbouring sections' validation bullets.
- Impact: none today, the migration is applied and its outcomes were verified live (row 118). It is a gap in the record only.
- Confidence: confirmed
- Suggested fix: direction only: copy the numbers into the section (the other sections show the shape).
- Live step implied: none
- Fixed since the pinned commit: no (identical at `docs/MIGRATIONS.md:9478` in the current tree)

## Cross-references noted for the consolidator (not findings of this slice)

- `docs/LAZYWAIT.md:338-339` at the pinned commit says the claim filter (`20261012…`) was "written 2026-11-14, ... not applied", while `docs/LAZYWAIT.md:934` says "applied 2026-11-14, ledger row 117" and section 64 here agrees with the latter. This is inside LAZYWAIT.md and belongs to that document's package.
- `docs/PAYMENTS.md:712` and `:716` word the cancelled-order refund rule as conditional on `20261018…` being applied, while section 70 here and its ledger row (current tree) show it applied on 2026-11-19. Same family as F-DMG-01-S9-001.
- Live-state claims in this slice to carry into Phase 7: history counts 161 to 166 and their apply stamps; `payment-refund-worker` cron inactive (`:9006-9008`, `:9697-9698`, `:9710-9712`); 0 `order_refunds` and 0 incidents; 82 orders; `payment-refund` at version 5 and `push-dispatch` at version 10; the advisor counts at `:9913-9922`; the 89-function classification at `:9985-9993` (the local chain at the current tip has 90 definer functions executable by `authenticated`, which fits 89 plus later work, but the 89 itself and its gating classes were not re-derived at the pin).
