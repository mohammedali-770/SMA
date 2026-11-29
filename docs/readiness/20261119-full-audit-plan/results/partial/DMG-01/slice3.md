# DMG-01 slice 3 findings: `docs/MIGRATIONS.md` lines 1736-1755

Package DMG-01, slice 3 of 9. Lines read: 1736-1739, 1740-1743, 1744-1746,
1747-1749, 1750-1752, 1753-1755 (every line, in full; no other lines read for
audit purposes, except lines 670-750 and 6555-6590 of the same file and the
current tree's line 1689 to resolve cross-references). The slice is ledger
rows 80 to 99 (migrations from `20260903…` to `20260925…`), one table row per
line.

Current tree: `auditcur3` at 50a2241. Rows 80-99 sit at lines 1783-1802 there.
A line-by-line diff of the slice against the current tree shows exactly one
changed line: row 80's fourth cell. Everything else is identical.

## What was checked and held

- File fingerprints: for all 20 migrations the sha256 prefix, line count and
  byte count quoted in the rows match the file on disk (for example row 99:
  1735 lines, 82365 bytes, sha256 starts `65dabf4f5096`). The 12-hex cells in
  rows 93-99 equal the sha256 prefix of their files.
- Row 80's cell `3109efb9c96a` reproduces from the row's own documented
  transform (strip `--` comments, collapse whitespace, sha256, first 12 hex).
- Row 82/83/85 structure claims: `v_loyalty_channel_ok` appears 4 times in each
  of `place_order` and `compute_order_snapshot` in the pickup-only, exclusion
  and multipliers files; `v_earn_base` is present in both in the later two.
- Row 86: `export_my_data` reads 65 distinct alias-qualified columns across the
  7 tables named; `stable`, `security definer`, `search_path = public`.
- Row 88: the platform rollup wrapper contains no bare `return v_out;`.
  Row 89: exactly 5 `v_external_on` references in the new body.
  Rows 80/81/84: cron schedules `*/5 * * * *`, `40 0 * * *`, `20 0 * * *`; row 81
  bounds `interval '24 hours'` and `interval '2 days'`. Row 87: the mirrored
  default `p_max_attempts integer default 5` exists in
  `20260903…_operations_alert_email_dispatch.sql:625`.
- Row 90: `cancel_branch_delivery_request` takes `for update` and answers
  `P0002` before its `42501` check (`20260916…:218-228`); the kind CHECK has four
  values (`:112`). Row 96: the 27-column client select in
  `apps/mobile/src/lib/orderSelect.ts` has 27 top-level columns, and it is the
  only migration among those applied before it that carries `begin;`/`commit;`.
  Function counts per file match rows 83, 84, 90, 91, 94, 95, 97, 98, 99.
- Test case counts match for rows 81 (7), 83 (8), 84 (13 labels), 85 (12 labels),
  87 (10) and 93 (6). Row 92's `window.confirm` exists
  (`src/components/admin/LiveOrdersPanel.tsx:107`); row 89's panel strings exist
  (`OperationsAlertsPanel.tsx:256-257`); the client files named in rows 83 and 86
  exist.
- The chain of money-path hash pairs quoted from row 80 to row 99 is internally
  consistent, and the live-history counter runs 124 to 141 without a gap
  (rows 80-96) and 141 to 145 in section 48.

## Not verifiable here

Every "verified live" figure (history counts, live `prosrc` hashes, cron run
ids and timings, order and ledger counts, grant counts) needs Phase 7.
The squash commit ids quoted in rows 80-95 (`640d8d3`, `81f4a72`, `07a444c`,
`7243db1`, `e08f0fc`, `823d1b8`, `7d160bb`, `d65d9ea`) do not resolve in the
audit worktree, which is a shallow clone (154 commits); `0abfcdd`, `5d2cb83`,
`00f0458`, `87b785e`, `d6eb639` and `ad52d22` do resolve. Absence here proves
nothing, so none of these is a finding.

### F-DMG-01-S3-001 Row 93 still carries two claims the same file retracts, and row 98 points at a correction row 93 does not contain

- Severity: low
- Aspect: Documentation truth (X17), internal contradiction
- Where: `docs/MIGRATIONS.md:1749` (row 93, `loyalty_earn_snapshot_path`); `:1754` (row 98); the retraction at `:670-750` (status block for `20260921…`)
- Effective: yes
- What is wrong: Row 93 says that calling the function inside an aborted transaction would "fire POS-sync enrolment and change-event emission for food nobody ordered", and that "The only differences are **three string literals**". The status block of the same file retracts both: it calls the first "wrong" (11 of the 12 triggers on `orders` are transactional; only a `nextval` gap survives an abort) and says "It is NOT true that the only changes are three string literals, and the first version of this row said so", adding that "the record now says what was actually done". The row was not changed. Row 98 then writes "(row 93's correction)" for the sequence-number residue, a correction that exists only in the status block.
- Evidence: `docs/MIGRATIONS.md:1749`: "the identifier sets of the old and new bodies are **identical in both directions** ... The only differences are **three string literals**: `'earn'` -> `'earn_pending'` and the reason text." and "calling it, even inside a transaction aborted by a `RAISE`, fires POS-sync enrolment and change-event emission for food nobody ordered". Retraction at `:704-707`: "**It is NOT true that the only changes are three string literals**". Diff of the function body in `20260826…_comp_order_totals.sql` against `20260921…_loyalty_earn_snapshot_path.sql` (comments stripped, `insert_order_from_snapshot`, 98 lines each) shows three changed statements, two of them arithmetic: `set loyalty_points = greatest(0, v_bal_start - v_redeemed + v_earned)` became `greatest(0, v_bal_start - v_redeemed)`, and the redeem row's `v_bal_new - v_earned` became `v_bal_new`, besides the `'earn'` to `'earn_pending'` insert and its reason text.
- How to reproduce or confirm: `sed -n 1749p docs/MIGRATIONS.md | grep -c "three string literals"` prints 1; the same phrase at line 704 is inside the retraction. Extract the function from each migration and diff with comments removed.
- Impact: The ledger row is the one an applier reads as the precedent for "how this apply was verified". It overstates what the identifier-set check proves (it cannot exclude an operator error in the two arithmetic edits) and gives a reader a false reason not to run a rollback-safe probe. No code or data is affected.
- Confidence: confirmed (the diff and both texts are in the tree).
- Suggested fix: Replace the two sentences in row 93 with the corrected wording already written at `:670-750`, or reduce the row to a pointer to that block; make row 98's "row 93's correction" point to the section.
- Live step implied: none.
- Fixed since the pinned commit: no. The row is unchanged at `auditcur3/docs/MIGRATIONS.md:1796`, and the retraction still exists in the current file.

### F-DMG-01-S3-002 The current tree replaced row 80's correct fingerprint cell and says its derivation "is not recoverable"; the row's own prose still gives the old value twice

- Severity: low
- Aspect: Documentation truth (X17), counts and hashes
- Where: pinned `docs/MIGRATIONS.md:1736` (cell 4 and the "The `=` is earned" sentence); current `auditcur3/docs/MIGRATIONS.md:1783` (cell 4), `:1689` (the 2026-11-24 recompute note)
- Effective: no in the pinned tree (row 80 is correct and consistent there); yes in the current tree
- What is wrong: At the pinned commit, cell 4 holds `3109efb9c96a` and the prose says the value is the sha256 (first 12 hex) of the file after stripping `--` comments, collapsing whitespace and trimming, "over the merged repository file and `3109efb9c96a` over the live row's joined statements". I reproduced exactly that value from the file. The current tree's note at `:1689` says rows 75, 79 and 80 held values that "match neither the skeleton nor the sha256 of their files, and how they were computed is not recoverable", and rewrote row 80's cell to `f6bdec587ec8`. Row 80's prose in the current tree was not changed and still quotes `3109efb9c96a` twice, so the cell and its own explanation now disagree, and the "not recoverable" statement is false for this row.
- Evidence: transform run on `supabase/migrations/20260903…_operations_alert_dispatch_scheduler.sql` (267 lines, sha256 starts `c5dbc10e78fe`): `' '.join(' '.join(re.sub(r'--.*$','',l) for l in lines).split())` then sha256, first 12 hex = `3109efb9c96a`. A different normalisation (drop comment-only and blank lines, keep newlines) gives `f3b63f076591`, so the match is not accidental. `sed -n 1783p auditcur3/docs/MIGRATIONS.md | grep -o 3109efb9c96a | wc -l` prints 2.
- How to reproduce or confirm: the one-line transform above, any Python 3; compare with the two cells.
- Impact: A reader who follows the row's own recipe gets a value that no longer matches the cell, and the "not recoverable" note discourages anyone from trying. The fingerprint is a comparison aid only; no apply depends on it now.
- Confidence: confirmed for row 80. Rows 75 and 79 were not checked (outside this slice).
- Suggested fix: Restore `3109efb9c96a` in row 80 (or change the prose to match the new cell) and correct the sentence at `:1689`, after re-testing rows 75 and 79 with the same transform.
- Live step implied: none.
- Fixed since the pinned commit: no. The pinned row was right; the divergence was introduced after the pin (current `:1689` and `:1783`).

### F-DMG-01-S3-003 Rows 80 and 81 end in a dangling fragment

- Severity: low
- Aspect: Documentation truth (X17), dead text
- Where: `docs/MIGRATIONS.md:1736` and `:1737` (last words of the notes cell)
- Effective: yes
- What is wrong: Both rows finish with the bold phrase "**Current latest live version**" and no value, then the closing pipe. It reads as a template line whose value was never filled, and "current latest live version" is a claim that goes stale the day after it is written. Rows 82-99 do not carry it.
- Evidence: `docs/MIGRATIONS.md:1736`: "... **Version NOT aligned** — live carries the apply-time stamp `20260907…` (§9-D). **Current latest live version** |"; `:1737` ends the same way after "`20260908…`".
- How to reproduce or confirm: `sed -n '1736,1737p' docs/MIGRATIONS.md | grep -o 'Current latest live version\*\* |$'` prints twice.
- Impact: None operationally. It is a truncated sentence in the authoritative ledger.
- Confidence: confirmed.
- Suggested fix: Delete the fragment.
- Live step implied: none.
- Fixed since the pinned commit: no (`auditcur3/docs/MIGRATIONS.md:1783-1784` end identically).

### F-DMG-01-S3-004 Row 88's "14 cases" matches no way of counting the paired suite

- Severity: low
- Aspect: Documentation truth (X17), counts
- Where: `docs/MIGRATIONS.md:1744` (row 88, "Coverage: `platform_rollup_suppression_test.sql`, 14 cases"); the same figure at `docs/OPERATIONS_ALERTS_DIGEST.md:173`
- Effective: yes
- What is wrong: The suite has 11 numbered cases (1 to 11, with sub-assertions 1a-1b, 2a-2c, 4a-4b, 8a-8b, 10a-10d, 11a-11c), 13 calls to `operations_alerts_derive`, and 21 `raise exception 'case ...'` assertions. None of those is 14. Every other case count in this slice reproduces (7, 8, 13, 12, 10, 6), which is why this one stands out.
- Evidence: `grep -c "^\s*raise exception 'case" supabase/tests/platform_rollup_suppression_test.sql` prints 21 (the same grep on `alert_recovery_email_pairing_test.sql` finds the labels 1a-10e that row 87 calls 10 cases); `grep -c "operations_alerts_derive(" ...` prints 13; the numbered headings run 1 to 11.
- How to reproduce or confirm: the two greps above.
- Impact: Minor. A recorded count is the kind of figure the ledger asks later readers to recompute, and it cannot be.
- Confidence: confirmed that no obvious counting gives 14; the author's counting rule is unknown.
- Suggested fix: State the counting rule or correct the figure in both documents.
- Live step implied: none.
- Fixed since the pinned commit: no (test file byte-identical in the current tree; `auditcur3/docs/MIGRATIONS.md:1791` and `OPERATIONS_ALERTS_DIGEST.md:173` still say 14).

### F-DMG-01-S3-005 Rows 98 and 99 record a thinner approval trail than rows 80-97, against the file's own "each on its own approval" rule

- Severity: info
- Aspect: Change control (X18), record quality
- Where: `docs/MIGRATIONS.md:1754` (row 98), `:1755` (row 99)
- Effective: yes
- What is wrong: Rows 80-97 quote the owner's instruction naming the file by version ("apply 20260…"). Row 98 quotes "do the required migrations", "given against a list naming each file by version", and still calls the target "named explicitly". Row 99 says only "on explicit owner approval" and quotes nothing. `CLAUDE.md` §5 says approval for one action is not blanket approval for later ones, and the file's own section 48 (`:6571-6573`) says the four applications were "each named by version, one call per file". The record is consistent with a per-file approval, but cannot show it for these two rows.
- Evidence: `docs/MIGRATIONS.md:1754`: "on explicit owner approval (\"do the required migrations\", given against a list naming each file by version)"; `:1755`: "on explicit owner approval, via MCP `apply_migration`, **one call, target named explicitly**."
- How to reproduce or confirm: read rows 97, 98, 99 side by side.
- Impact: An after-the-fact reviewer cannot tell from the ledger whether rows 98 (the money-path step) and 99 had their own approvals. Nothing indicates one was missing.
- Confidence: likely a recording gap, not a control failure; the conversation that gave the approval is not in the repository.
- Suggested fix: Record the approval wording for row 99, and for row 98 say whether the list was approved as a set or per file.
- Live step implied: none.
- Fixed since the pinned commit: no (unchanged at `auditcur3/docs/MIGRATIONS.md:1801-1802`).
