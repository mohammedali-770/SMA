# DMG-01 slice 5 findings: docs/MIGRATIONS.md lines 2317-3913

Package file: `docs/MIGRATIONS.md` (10197 lines at the pinned commit, blob b9fa7661fbd0).
Slice read: 2317-3913, in four consecutive ranges (2317-2716, 2717-3116, 3117-3516, 3517-3913). Lines 3914-3916 were also displayed by the last read; they belong to slice 6 and are not audited here.
Sections covered: the tail of section 9 (workflow steps A-E), 10 to 25 in full, and the head of 26.

Current tree: `auditcur3` at 50a2241. `docs/MIGRATIONS.md` there has 11492 lines. I diffed the slice (pinned 2317-3913) against the same text in the current file (2371-3987): the only differences are a new 20-line "A-note" in section 9-A (added 2026-11-22), and one corrected line in section 17 (2026-11-24). Everything else in the slice is byte-identical, so every finding below is "Effective: yes" in the current tree unless stated. Current line = pinned line + 74 up to the section 17 correction, and + 73 after it.

Method. Each claim about code was checked in the current tree (which equals the pinned tree for the files concerned). Checked and true: the three recorded sha256 values and the two byte counts (sections 14, 15, 16) recomputed from the migration files; line counts of the two order-flow migrations (1062 and 504); the 12-character `skel` fingerprints are not recomputable here (no live row), so they are unverifiable, not false; `scripts/check-recorded-hashes.mjs` and its wiring in `.github/workflows/docs.yml`; `.github/sql-ci/existing-data.sh`, `existing-data.sql`, the report-only switch `SQL_CI_EXISTING_DATA_BLOCKING` in `run.sh`; the object lists of sections 13 to 19 and 22 to 26 against the migrations (four watchdog tables and seven functions, `*/2` schedule, 15 keys in the lazywait health summary, the 140000 ms timeout, 14-day prune, the five-argument overload and its precedence, `v_of_min_samples` = 3, `generate_series(1, 8)`, fingerprint `order_flow:health`); the file:line references `20260715..account_deletion:228-295`, `20260724..order_read_contracts:179-232`, `20260707..profiles:82`, `20260813..manual_only_pos_resend:104`, `order_confirmation_state_machine_test.sql:198-231`; the test-case counts of `admin_ranged_orders_and_stats_test.sql` (cases 1-9) and the quoted FAIL messages; the arithmetic of rows and counts in sections 20, 24, 25, 26 (52 to 62; 66 to 68 to 69 to 70; 121 to 124 to 125; 8+54+3+3 = 68). Claims about live Production (cron job ids, row counts, advisor counts, md5 of live bodies, "applied" dates, version stamps, PR and commit ids) cannot be checked offline and are marked for Phase 7 in the note of the coverage row; the clone has no history for the cited commits.

Migration versions below are shortened to their 8-digit date prefix (the full file names are in `supabase/migrations/`).

No critical or high finding in this slice.

### F-DMG-01-S5-001 The "rollback is superseded and unsafe" note in section 25 under-counts the later redefinitions and points at the wrong "current body"

- Severity: medium
- Aspect: Documentation truth, rollback runbooks (PLAN 5.8)
- Where: `docs/MIGRATIONS.md:3827-3857` (current file `3900-3930`); the function is `operations_health_snapshot_internal`
- Effective: yes
- What is wrong: The note (added 2026-11-11) says "Three later migrations redefined that function" (`20260820_sweeper_operations_health`, `20260820_branch_availability_health_card`, `20260925_health_card_variant_coverage`) and tells the reader to "derive a corrective migration from the current body (`20260925`)". Three more migrations redefine the same function after that one, so `20260925` is not the current body, and a corrective migration derived from it would silently drop what the later three added.
- Evidence: `grep -l 'create or replace function public.operations_health_snapshot_internal' supabase/migrations/*.sql` returns nine files; after `20260925_health_card_variant_coverage` come `20261003_moyasar_only_payments`, `20261013_payment_refund_visibility` and `20261016_refund_retry_backoff` (the last is the newest). Its body lists the refund and payment attention rules that the `20260925` body does not contain: `20261016_refund_retry_backoff.sql` snapshot body, comment lines "-- 20261013: the four refund and payment rules R14-R17" and "-- 20261016: R18", with `REFUND_FAILED` ... `REFUND_STUCK` in the rule list; `grep -c refund` on the extracted bodies gives 2 for `20261016` and 0 for `20260925`. The "names it four times" claim is true for the `20260925` body (4 hits for `branch-availability-sweep`), and the `20261016` body also has 4. The same note is still in the current file, unchanged.
- How to reproduce or confirm: run the `grep -l` above in either tree; extract each file's `operations_health_snapshot_internal` body (from `create or replace function` to the first line `$$;`) and `grep -c refund`.
- Impact: An operator or agent who follows the note to remove the order-flow card would start from a body that predates the payment and refund health rules, and ship a corrective migration that removes them without any error (the same silent regression the note warns about for the July body). The refund rules matter more now that the refund job is on.
- Confidence: confirmed
- Suggested fix: Say "six later migrations", name all of them, and point at the newest definition (or say "the last migration that defines it, found with the search above") instead of a file name that goes stale.
- Live step implied: none for the document. Fixed since the pinned commit: no (current `docs/MIGRATIONS.md:3900-3930`).

### F-DMG-01-S5-002 Section 9-B says "two documented rollbacks are already unsafe (section 25, section 27)"; at least four more in this slice are unsafe in the same way and carry no warning

- Severity: medium
- Aspect: Documentation truth, rollback runbooks (PLAN 5.8)
- Where: count at `docs/MIGRATIONS.md:2338-2339` (current `2412-2413`); unflagged rollbacks at `2851-2853` (section 17, current `2924-2926`), `2980-2986` (section 18, current `3053-3059`), `3306-3308` (section 22, current `3379-3381`), `3452-3454` (section 23, current `3525-3527`)
- Effective: yes
- What is wrong: `docs/ROLLBACK.md` section 5 states the rule: re-applying an old function body "silently reverts every later change to that function", and dropping a function succeeds while other function bodies still call it. Four rollbacks in this slice do exactly that, and the count in 9-B.4 tells the reader only two are affected.
  - Section 17: "Re-apply the prior definitions of the two functions from `20260723_smart_operations_alerts_digest.sql`". `operations_health_snapshot_internal` has seven definitions after section 17's own and `operations_alerts_derive` five (the order-flow arm, the stranded-order alert, the platform roll-up suppression, the branch card, the variant card, and so on).
  - Section 18: drop "the new triggers, functions and `order_refunds` table". Eleven later migrations reference `order_refunds` (for example `20261013_payment_refund_visibility`, `20261016_refund_retry_backoff`, `20261018_refund_cancelled_paid_orders`, `20261022_pos_resend_refund_guards`), and the watchdog and export functions call into them.
  - Section 22: "restore the previous `anonymize_account_data` body from `20260715_account_deletion.sql:228-295`". Three later migrations redefine it (`20260827_comp_erasure`, `20260919_security_audit_db_hardening`, `20261023_payment_records_retention_and_limits`); restoring the July body would revert them, including the erasure of order item notes.
  - Section 23: "restore `admin_list_orders_with_items` from `20260724:179-232`". Three later migrations redefine it (`20260821_order_item_notes`, `20260824_place_order_variants`, `20261006_rls_initplan_live_board_order_year`).
    Each of sections 22 and 23 does add "prefer fixing forward", and section 18 and 17 say "separate owner-approved follow-up migration", which softens but does not warn.
- Evidence: `grep -l 'function public.anonymize_account_data' supabase/migrations/*.sql` gives the five files above plus the original; `grep -l 'function public.admin_list_orders_with_items'` gives five files; `grep -l 'order_refunds'` gives twelve files, eleven after section 18's own migration; `grep -l 'create or replace function public.operations_alerts_derive'` gives seven files, five after section 17's own. Quoted text at the cited lines.
- How to reproduce or confirm: run the four `grep -l` commands in the current tree.
- Impact: The documented rollback for four live objects would regress later fixes (a privacy regression for section 22) if followed literally in an incident. Medium rather than low because these are the steps an operator reaches for under pressure.
- Confidence: confirmed (the later redefinitions are in the tree); that Production holds the later bodies is likely, per the ledger rows that record them as applied.
- Suggested fix: Replace the count with a pointer to `ROLLBACK.md` section 5 and mark each recorded rollback "valid only against the schema as of its apply date", or add the same "superseded" note that section 25 has.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DMG-01-S5-003 Section 21 (and the notes that point at it) present the payment freeze as standing; it was lifted 2026-11-11 and the refund job was switched on 2026-11-19

- Severity: medium
- Aspect: Documentation truth, stale-as-current (PLAN 5.8)
- Where: `docs/MIGRATIONS.md:3162-3201` (section 21; current `3235-3274`), with `2443-2446` (section 11, current `2517-2519`), `2873-2876` (section 18 box, current `2946-2949`)
- Effective: yes
- What is wrong: Section 21 says "No payment migration may be created, edited or applied while the postponement stands", that the cron job is `active = false` and that re-enabling it needs a one-line `cron.alter_job` call. Section 11 says "While the payment postponement (section 21) stands, disable that job immediately after building the environment". `docs/PAYMENT_POSTPONEMENT.md` opens with "SUPERSEDED 2026-11-11. This document is now history", and section 21 names that file as "the authoritative record". Later sections of this same file record payment migrations applied on 2026-11-13 and after (section 55 "Moyasar-only payment objects", section 56, rows 115-121). `docs/PAYMENTS.md:709-711` (pinned) records that the refund job was switched on 2026-11-19 at 04:47 UTC: "cron job 6, `payment-refund-worker`, active". The section carries no dated note saying any of this.
- Evidence: `docs/MIGRATIONS.md:3169` "**No payment migration may be created, edited or applied** while the postponement stands."; `docs/PAYMENT_POSTPONEMENT.md:3` "SUPERSEDED 2026-11-11"; `docs/PAYMENTS.md:709-711`; `CLAUDE.md:116` in the current tree "Superseded 2026-11-11: the freeze below is kept as history". The text of section 21 is identical in the current file.
- How to reproduce or confirm: read the four places side by side; `grep -n "stands" docs/MIGRATIONS.md`.
- Impact: A reader of the migration ledger is told the prohibition on payment migrations is in force and that the refund job is off. Both are wrong today. It can make an agent refuse owner-approved payment work, or leave an operator believing that no automatic refund can run when one can.
- Confidence: confirmed for the document claims; the live state of the job is for Phase 7.
- Suggested fix: Add the same dated "superseded" header that `CLAUDE.md` and `PAYMENT_POSTPONEMENT.md` have, state the current refund-job position by pointing at `PAYMENTS.md`, and reword section 11's advice (the job should still be checked after a rebuild, but the reason changed).
- Live step implied: none. Fixed since the pinned commit: no.

### F-DMG-01-S5-004 Section 17 said both functions it redefines are SECURITY DEFINER; `operations_alerts_derive` is not

- Severity: low
- Aspect: Documentation truth (PLAN 5.8), security contract stated wrongly
- Where: `docs/MIGRATIONS.md:2821-2824` (current `2895-2897`)
- Effective: no (corrected in the current tree)
- What is wrong: "Two `create or replace function` statements only, both ... preserving the exact prior security contract (SECURITY DEFINER / STABLE / `search_path=public`; grants unchanged)". Only `operations_health_snapshot_internal` is SECURITY DEFINER.
- Evidence: `supabase/migrations/20260723_operations_automation_cron_health.sql:63` `security definer` belongs to the snapshot function; the derive function at line 881 reads `language plpgsql / stable / set search_path = public` with no `security definer`.
- How to reproduce or confirm: `sed -n 881,886p` of that migration.
- Impact: A reader auditing grants and definer functions from this record would count one definer function too many. No exposure.
- Confidence: confirmed
- Suggested fix: Already applied in the current file, which states "`operations_alerts_derive`: STABLE, SECURITY INVOKER ... corrected 2026-11-24".
- Live step implied: none. Fixed since the pinned commit: yes (current `docs/MIGRATIONS.md:2897`).

### F-DMG-01-S5-005 Section 22 says the test has "15 normalizer assertions"; it has 12

- Severity: low
- Aspect: Documentation truth, counts (PLAN 5.8)
- Where: `docs/MIGRATIONS.md:3284-3285` (current `3357-3358`)
- Effective: yes
- What is wrong: "`supabase/tests/erasure_phone_normalization_test.sql` - 6 cases plus 15 normalizer assertions - reported `ALL CASES PASSED`". Case 0 of the test holds twelve `normalize_ksa_e164` assertions (six positive shapes, six fail-closed shapes). The six numbered cases are right.
- Evidence: `grep -c "FAIL(0)" supabase/tests/erasure_phone_normalization_test.sql` returns 12 in both trees; `grep -c "normalize_ksa_e164("` returns 12 on the same file. The shallow clone has no history, so whether the file ever held 15 is unknown.
- How to reproduce or confirm: the two `grep -c` commands above.
- Impact: A recorded count that does not match the file it describes, in a record whose purpose is evidence. Negligible operational impact.
- Confidence: confirmed that the file has 12 today; the count may have been right at the time of the run (unknown).
- Suggested fix: Correct to 12, or drop the number.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DMG-01-S5-006 Section 12 still says the ledger "records the state as of the 2026-07-29 update" and that "this documentation PR" authorizes nothing

- Severity: low
- Aspect: Documentation truth, stale text (PLAN 5.8)
- Where: `docs/MIGRATIONS.md:2476-2479` and `2491-2492` (current `2550-2553` and `2565-2566`)
- Effective: yes
- What is wrong: "This ledger records the state as of the 2026-07-29 update. It must be updated after every approved live migration application", and "No version-alignment action is authorized by this documentation PR." The same file now records applies through November (section 25 onward, rows to 130), so the first sentence is false as a description of the file, and "this documentation PR" refers to a pull request that merged long ago, so the sentence reads as a live statement about an unknown PR. The rule it states (update the ledger after every apply) is still correct.
- Evidence: the quoted lines; `docs/MIGRATIONS.md` section 5 in the current tree is titled "rows 1 to 130".
- How to reproduce or confirm: read section 12 against the current section 5 heading.
- Impact: Low. A reader may think the later sections are not part of the ledger.
- Confidence: confirmed
- Suggested fix: Date-stamp the sentence as history or reword it to "updated after every approved apply; see section 5 for the current count".
- Live step implied: none. Fixed since the pinned commit: no.

### F-DMG-01-S5-007 Section 17's "Note on the job allowlist" states present-tense facts that have since changed

- Severity: low
- Aspect: Documentation truth, stale-as-current (PLAN 5.8)
- Where: `docs/MIGRATIONS.md:2837-2841` (current `2910-2914`)
- Effective: yes
- What is wrong: "The card monitors a 5-job allowlist ... The `payment-refund-worker` cron ... is not in that allowlist, so disabling it (section 21) does not register as a health regression." The allowlist in the newest snapshot body now has six jobs (`branch-availability-sweep` was added by `20260820_sweeper_operations_health`), and the refund worker is no longer disabled (see F-DMG-01-S5-003). The advice at the end ("the Operations Health card is not the place to confirm the refund worker's state; query `cron.job` directly") is still sound.
- Evidence: `supabase/migrations/20261016_refund_retry_backoff.sql` snapshot body, `with expected(jobname, ...)` values: six rows ending `branch-availability-sweep`.
- How to reproduce or confirm: `sed -n '/with expected(jobname/,/)$/p'` on that migration.
- Impact: Low; the section is a dated record, but the sentence is written in the present tense.
- Confidence: confirmed
- Suggested fix: Date-stamp it ("at 2026-07-29") or update the count.
- Live step implied: none. Fixed since the pinned commit: no.
