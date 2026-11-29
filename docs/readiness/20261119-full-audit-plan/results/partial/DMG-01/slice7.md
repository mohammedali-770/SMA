# DMG-01 slice 7 findings: docs/MIGRATIONS.md lines 5565-7204

Package file: `docs/MIGRATIONS.md` (10197 lines, blob b9fa7661fbd0), slice 7 of 9,
lines 5565-7204, read in full in four consecutive ranges: 5565-5984, 5985-6404,
6405-6824, 6825-7204. Nothing outside the slice was read for audit purposes.

The slice covers the tail of section 39, then sections 40 to 52 (the end of
section 52 is cut at line 7204, mid-sentence; the rest is slice 8).

Method.

- Every sha256, line count and byte count the slice quotes for a migration file
  (sections 42, 43, 44, 45, 46, 47, 49, 50, 51, 52: ten files) was recomputed from
  the pinned tree and from the current tree. All ten match, in both trees.
- Every `path:line` citation was opened: `20260721120000_lazywait_confirmation_lifecycle.sql:1126`,
  `20260708130000_lazywait_integration.sql:93`, `20260707121200_perf_indexes.sql:31`,
  `apps/mobile/src/lib/errors/reportFailure.ts:65-71`. All resolve and say what the
  slice says. The search "where sync_status" was first run to find its known positive
  (the index predicate at `20260707121200_perf_indexes.sql:33`) before its absence
  elsewhere was accepted.
- Every named test and source file exists in both trees (twelve files). Case counts
  were recomputed: the SQL suites have 8, 6, 8 and 13 (plus 11b) cases as the
  slice says; `opsVariantClosing.test.ts` has seven `variantClosingEnabled` cases.
- Structural claims were checked against the migrations: the 26-line insertion block
  in section 45 is byte-for-byte what both money-path bodies contain
  (`20260924120000_place_order_variant_availability.sql:353-361` and `:844-852`);
  the five definers of `operations_health_snapshot_internal` in section 46 are
  exactly the five it lists; the eleven tables in section 51 are the nine menu tables
  plus `push_devices` and `notification_log`; no earlier migration uses an explicit
  `begin;` (section 43); `ownership.json` carries the two rules section 40 says it added;
  `.github/sql-ci/run.sh` sets `test.dblink_conninfo` and five suites read it.
- The pinned and current `docs/MIGRATIONS.md` differ only before line 2824 and after
  line 9897. **Every line of this slice is byte-identical in the current tree, at
  pinned line + 73** (section 40 starts at 5663, section 51 at 7120). So every
  finding below is "Effective: yes, fixed since the pinned commit: no", and the
  current line is the pinned line plus 73.
- Live-state claims (history row counts, grant counts, cron ticks, orders counts, advisor
  counts, TestFlight build numbers, PR numbers and times) cannot be checked from
  the tree. They are listed in F-DMG-01-S7-008 for the live phase.

No critical or high finding.

### F-DMG-01-S7-001 Sections 40 and 41 are headed "WRITTEN, NOT APPLIED" for two migrations that were applied on 2026-09-01

- Severity: medium
- Aspect: Documentation truth, migration ledger
- Where: `docs/MIGRATIONS.md:5590` (heading `## 40. ... WRITTEN, NOT APPLIED (2026-08-31)`), `:5592-5595`, `:5658` (heading `## 41. ... WRITTEN, NOT APPLIED (2026-08-31)`), `:5660`; current tree `:5663-5668`, `:5731`, `:5733`. The contradicting rows are in the same file at `:1732` (row 76) and `:1733` (row 77).
- Effective: yes
- What is wrong: both sections state a status that stopped being true the next day, with no "superseded" or "applied" marker anywhere in the section. Every neighbouring section was updated to `APPLIED ... (row N)` (section 42 is headed `APPLIED 2026-09-02 (row 78)`); these two were not. Row 76 records `20260831120000_watchdog_cash_order_coverage` as applied 2026-09-01 11:54:57 UTC, and row 77 records `20260831130000_otp_login_rate_limit` as applied 2026-09-01 12:46:15 UTC, with `auth-send-sms-whatsapp` deployed as v2 on 2026-09-02.
- Evidence: `:5592` "`20260831120000_watchdog_cash_order_coverage.sql`. **Not applied. Applying it is a separate §5 owner action and the target must be named explicitly**"; `:5660` "`20260831130000_otp_login_rate_limit.sql`. **Not applied.**". Row 77 at `:1733`: "**Applied 2026-09-01 12:46:15 UTC** on explicit owner approval". CLAUDE.md section 8 also lists both as applied.
- How to reproduce or confirm: `grep -n "WRITTEN, NOT APPLIED" docs/MIGRATIONS.md` returns lines 5590 and 5658 in the pinned tree and 5663 and 5731 in the current tree; `grep -n "^| 7[67] |" docs/MIGRATIONS.md` returns the two applied rows.
- Impact: a reader who opens the sections by heading (the document's own table of contents is its section headings) believes two migrations are outstanding. The repository's own rule is that "apply the outstanding migrations" is dangerous because the outstanding set is not what a reader thinks. A wrong outstanding set is the very hazard CLAUDE.md section 8 spends thousands of words on.
- Confidence: confirmed
- Suggested fix: retitle both sections `APPLIED 2026-09-01 (row 76 / row 77)` and add one line pointing at the row, keeping the original text as history.
- Live step implied: none. Documentation only.
- Fixed since the pinned commit: no (same text at current `:5663` and `:5731`).

### F-DMG-01-S7-002 Section 41 says the OTP migration "implies two" function deploys; the ledger and the login document retract that, and following it makes a pointless production deploy

- Severity: medium
- Aspect: Documentation truth, runbook safety (deploys)
- Where: `docs/MIGRATIONS.md:5660-5663`; current tree `:5733-5736`. Retraction at `:1733` (row 77, "CORRECTION, recorded rather than edited away"), and `docs/WHATSAPP_LOGIN.md` (current tree `:414-428`, the correction heading at `:419`, and `:490-498`).
- Effective: yes
- What is wrong: section 41 says the migration "now implies **two** separate function deploys as well — `auth-send-sms-whatsapp` and `whatsapp-send-otp`, because `otp_begin_send` changed. Apply the migration **first**: both functions call RPCs it defines." It implies one. `otp_begin_send` was replaced body-only under a byte-identical signature, so the already-deployed `whatsapp-send-otp` binds to the new body without a redeploy; the PR touched no file in that function's bundle. Row 77 says so, and says "redeploying `whatsapp-send-otp` would have been a production write that changed nothing". The section was never given the correction, so the file contradicts itself, and the section is the one a reader finds when they search for "OTP deploy". The second half is also wrong for `whatsapp-send-otp`: it calls `otp_begin_send`, which already existed.
- Evidence: `:5660-5663` quoted above. `:1733`: "the applied file's own header says the apply *\"implies TWO function deploys\"* ... It implies **one**." Current `docs/WHATSAPP_LOGIN.md:419`: "**CORRECTED 2026-09-01 — this paragraph, and the migration's own header, said the apply implies TWO deploys ... It implies ONE.**"
- How to reproduce or confirm: read lines 5660-5663 and then line 1733 of the same file.
- Impact: low probability, real cost. An operator following section 41 would redeploy `whatsapp-send-otp`, a live Edge Function that sends WhatsApp login codes, for no effect. CLAUDE.md section 5 makes every Edge Function deployment an owner-approval action, so the harm is a wasted approval and an avoidable production write on the login path, not data loss.
- Confidence: confirmed
- Suggested fix: replace the sentence with the corrected one-deploy statement (or mark the paragraph superseded by row 77), as was done in `WHATSAPP_LOGIN.md`.
- Live step implied: none.
- Fixed since the pinned commit: no (same text at current `:5733-5736`).

### F-DMG-01-S7-003 Section 40 repeats the count that row 76 retracts: "63 of 65 orders are `payment_method='cash'`"

- Severity: low
- Aspect: Documentation truth, claims about live data
- Where: `docs/MIGRATIONS.md:5599-5602`; current tree `:5672-5675`. Retraction at `:1732` (row 76) and `docs/ORDER_INTEGRITY_WATCHDOG.md` (current `:141-157`).
- Effective: yes
- What is wrong: section 40 says "**63 of 65 orders are `payment_method='cash'`**, therefore `payment_status='pending'` with `paid_at` NULL for their whole life". Row 76 says this attributes the count to the wrong column: `payment_status='pending'` is 63, `payment_method='cash'` is 61, and both paid orders are themselves cash-method comped orders, "so cash does **not** imply pending". The section's "therefore" is the inference row 76 shows is false.
- Evidence: `:5599-5601` as quoted; `:1732`: "it says *\"63 of 65 orders are `payment_method='cash'`\"*, attributing the count to the wrong column. Live: `payment_status='pending'` is **63**; `payment_method='cash'` is **61**".
- How to reproduce or confirm: read the two passages. The live counts are a Phase 7 check.
- Impact: small. The rules the section justifies key on `payment_status is distinct from 'paid'`, so the design is unaffected; only the stated reason is wrong. A reader who trusts the section would think "cash order" and "unpaid order" are the same set.
- Confidence: confirmed that the document disagrees with itself; the live figures are as recorded in row 76 (unverified here).
- Suggested fix: change the column in the sentence, or add a one-line pointer to row 76's correction.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DMG-01-S7-004 Section 43 says `20260826100000_comp_order_totals.sql` added the two comp columns; they were added by `20260826090000_comp_members.sql`

- Severity: low
- Aspect: Documentation truth (claim about code)
- Where: `docs/MIGRATIONS.md:5879-5880`; current tree `:5952-5953`. Source of the error: header of the applied migration `supabase/migrations/20260922120000_orders_comp_columns_customer_grant.sql:14-15`.
- Effective: yes
- What is wrong: the section says "`20260826100000_comp_order_totals.sql` added `orders.is_comped` and `orders.comp_discount_amount` and granted neither." The columns are created in `20260826090000_comp_members.sql`. `20260826100000_comp_order_totals.sql` only reads, stamps and returns them. The conclusion ("granted neither") is right for both files.
- Evidence: `supabase/migrations/20260826090000_comp_members.sql:125-129`: `add column if not exists is_comped boolean not null default false;` and `add column if not exists comp_discount_amount numeric(10,2) not null default 0`. `grep -n "add column" supabase/migrations/20260826100000_comp_order_totals.sql` finds no `is_comped`; its references to the columns are at `:29`, `:392`, `:765-766`, `:804`, `:823-824` (stamping and returning). Both files are identical in the pinned and current trees.
- How to reproduce or confirm: the two `grep` commands above.
- Impact: the postmortem section for a customer outage points a future investigator at the wrong migration. Small, but this is the section that explains why the grant was missing.
- Confidence: confirmed
- Suggested fix: name `20260826090000_comp_members.sql` as the file that added the columns, and note that the applied grant migration's header carries the same slip and was left unedited on purpose.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DMG-01-S7-005 Section 51 is headed APPLIED but its body still reads as a pending migration, and section 52 calls it "still unapplied"

- Severity: low
- Aspect: Documentation truth, internal contradiction
- Where: `docs/MIGRATIONS.md:7047` (heading), `:7050-7054` (applied note), `:7056-7057` ("**Written 2026-11-09, validated, awaiting owner approval.**"), `:7151-7152` ("**Applying it is a §5 action, named by version.** Afterwards, re-read the advisors: expect 0011 at 0, 0028 at 1 and 0029 at 85."), and section 52 at `:7163-7164` ("§51's file is **still unapplied**"). Current tree: add 73.
- Effective: yes
- What is wrong: the heading and the first paragraph say section 51 was applied 2026-11-13 12:57:02 UTC (row 109). The next paragraph still says awaiting approval and the last says applying it is a future action. Section 52, written on 2026-11-11, correctly said "still unapplied" on that day, but is presented in present tense and was not amended when section 51 was applied two days later. The first paragraph partly mitigates this by saying "The advisor counts predicted below were not re-read", which is honest, but the "awaiting owner approval" sentence has no matching "superseded" note, unlike every other applied section in this file.
- Evidence: the quoted lines.
- How to reproduce or confirm: read `:7047-7057` and `:7151-7152`.
- Impact: low. A reader gets a clear signal from the heading; the harm is a document that argues with itself, which the plan's lens 5.8 asks to be recorded. History kept on purpose is not stale, but here the stale sentences are not labelled as history.
- Confidence: confirmed
- Suggested fix: change the two sentences to past tense or prefix them "As written before the apply:", as section 52 does at `:7202+` ("The description below is as written before the apply").
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DMG-01-S7-006 Three counts in the slice do not agree with other text in the same file or with the repository

- Severity: low
- Aspect: Documentation truth, numbers
- Where: (a) `docs/MIGRATIONS.md:6008-6009` against `:6781-6783`; (b) `:5965-5966` against `:6597` and, outside the slice (read only to resolve the cross-reference), `:7206` and `:4781`; (c) `:6616-6621` against `:6610-6611`. Current tree: add 73.
- Effective: yes
- What is wrong:
  - (a) Section 44 says "8 of its 11 `service_role` expectations do not describe Production" in `supabase/tests/operations_alerts_digest_test.sql`. Section 49 says "8 of the 13 `\"svc\"` expectations" and "all 13 are `svc=true`". The suite holds 13 entries in its matrix (`:70-82`), and held 13 at both commits in its history (`git show 0abfcdd:...` and `182f670:...`: `grep -c '"svc"'` is 13 each). The "11" is wrong.
  - (b) Section 44 says "**144 `product_variants` rows**" while section 48 says "147 variants (144 active)" and section 52 says "147 tiers, 144 active". The 144 in section 44 is the active count, called rows.
  - (c) The reconciliation in section 48 says 140 files, 145 rows, one unapplied, three files that match live rows under other names and five live names without a file. By the plain reading that is 140 - 1 - 3 = 136 same-name files, plus 3 renamed, plus 5 file-less = 144 live rows, not 145. The sentence may use "three" and "five" with an overlap the text does not state (CLAUDE.md section 8 speaks of two superseded July files, not three), so this is suspected, not confirmed.
- Evidence: as quoted above; the history check for (a) was run in the current checkout.
- How to reproduce or confirm: (a) `grep -c '"svc"' supabase/tests/operations_alerts_digest_test.sql` gives 13; (c) needs the live history list, which is a Phase 7 step.
- Impact: low. These are figures offered as evidence and nobody acts on them, but the file's own rule is that "a count quoted as evidence has to be recomputed from the artifact".
- Confidence: (a) and (b) confirmed; (c) suspected, settled by the live migration list.
- Suggested fix: correct 11 to 13; say "144 active of 147"; restate the (c) reconciliation with the overlap explicit.
- Live step implied: (c) a read-only live read of `schema_migrations`.
- Fixed since the pinned commit: no.

### F-DMG-01-S7-007 Editorial defects: one paragraph is duplicated, and three section openings run a new paragraph into the last one

- Severity: low
- Aspect: Documentation quality
- Where: `docs/MIGRATIONS.md:6919-6922` and `:6924-6927` (identical paragraph twice, section 50); `:6040-6041` (section 45: "...The description below is kept as written. The second of what became four files. It is the one that makes §44 mean anything" with the old text spliced onto the apply note, no break); the same splice pattern at `:5952-5954` (section 44) and `:6213-6217` (section 46); stray double blank lines at `:5941-5942` and `:7048-7049`. Current tree: add 73.
- Effective: yes
- What is wrong: "It adds `app_settings.admin_push_enabled`, an `admin_push_outbox` queue, two bilingual copy composers, an enqueue trigger on each of the two closure audit tables, claim/finalize RPCs, an HMAC signature verifier, a pg_cron driver and the job that runs it." appears twice in a row. The "kept as written" notes in sections 44 to 46 are run into the original first sentence instead of being set apart, so "The second of what became four files" reads as part of the apply note.
- Evidence: the quoted lines.
- How to reproduce or confirm: read the line ranges.
- Impact: reading friction only.
- Confidence: confirmed
- Suggested fix: delete one copy; put a paragraph break and a "Written before the apply:" label at each splice.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DMG-01-S7-008 Claims in the slice that are about live state or outside the tree and were not verified

- Severity: info
- Aspect: Documentation truth, Phase 7 hand-off
- Where: throughout; main groups below.
- Effective: unknown
- What is wrong: nothing is known to be wrong. These claims cannot be checked from the repository, so they are handed to the live phase or marked unknown. They were not queried because this audit may not touch Production.
- Evidence: not available from the tree.
- Items:
  - section 42 (`:5699-5794`): live `idx_scan` counts 45,808 and 34,622, the 66-row `orders` count, index count 18 to 16, the quoted query plan, advisor result "0 ERROR";
  - section 43 (`:5808-5834`, `:5887-5891`): grants 25 to 27, the 73 orders, 5 comped, 12 profiles; history 140 to 141; TestFlight builds 22, 23 and 24 and their dates; the deployed web bundle containing the two columns; PR numbers 391 and 269;
  - sections 44 to 48: pre-image hashes and lengths of `place_order` and `compute_order_snapshot` (`:6078-6079`, `:6184-6186`), the `md5(prosrc)` values at `:6274-6275` and `:6366-6368`, the live `anon` ACL residue on `branch_modifier_availability` at `:5994`, and the section 48 table of versions and history counts;
  - sections 49 and 50: Vault secret creation, cron job 11, tick durations of 15 ms and 5 ms, the ten stored-body hashes (`:6892-6903`), `push_devices` at 5 rows;
  - sections 51 and 52: advisor counts, the 230-second connector timeout, the three apply attempts and their times, PR #424 merging 95 seconds later, the 144 tiers seen as `anon`.
- Impact: none stated.
- Confidence: n/a
- Suggested fix: none. Re-check in Phase 7 with catalog and aggregate reads only.
- Live step implied: Phase 7 read-only comparison.
- Fixed since the pinned commit: not applicable (live state).
