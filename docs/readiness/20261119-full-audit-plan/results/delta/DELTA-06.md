# DELTA-06 findings

Slice: 7 SQL suites changed between fe53628 and 6220ee3 (three added, four modified). They are the paired suites for the loyalty reservation, the payment-record retention and the POS resend and refund guard migrations, plus the place_order hash pins and two fixtures that those migrations moved.

Method:

- Every diff was read in full. The three added suites and the three smaller modified suites were read whole; payment_refund_visibility and refund_retry_backoff were read around the changed hunk.
- Each of the seven files was run on its own clone of the chain template with ON_ERROR_STOP: all seven exit 0.
- To test the headers' claim "fails before, passes after", a second database was built from the bootstrap, the migrations up to and including the 2026-10-18 refund migration, the harness and the seed. The three new suites were run there with ON_ERROR_ROLLBACK so every case reports.
- Mutants were applied to clones of the template by replacing one function body from `pg_get_functiondef` (loyalty 17, POS 19, retention 8) and re-running the suite. Clones were dropped afterwards. The template was never modified.

Results of the execution:

- Pre-migration chain, retention suite: A1 to A4, B2, B3, C2, C3 and C4 fail, as the header says. A5, B1, C1 and C5 pass on both chains.
- Pre-migration chain, POS suite: cases 1, 2, 4, 5, 6, 7, 8 and 10 fail; cases 3 and 9 (the honest cases) pass on both.
- Pre-migration chain, loyalty suite: cases 2, 5, 6, 8 and 9 fail on behaviour; cases 1, 3, 4 and 7 fail only because the new helper or table is missing. Case 10 passes on both.
- Loyalty mutants: the helper returning 0, place_order, begin_session_attempt, the zero-total settlement guard, the shortfall insert, the balance clamp, the ledger-based refund and its netting are all killed. Dropping the status, authorized, stamped-reference and attempt-expiry terms of the helper is killed. The `order_id is null` term survives, and it is redundant behind the status filter, so I count it equivalent. Dropping the window test on `pending_payment` survives (F-DELTA-06-002).
- POS mutants: the dropped trigger, either half of the trigger, each gate branch, each Retry branch, the Resend status check, and each blocked refund state are killed. The refund-claim scan-time check and lock-time check each survive alone (F-DELTA-06-001).
- Retention mutants: the dropped attempt-record trigger, the order-number padding (two variants), the insert-only note trigger, the note bound and the same-snapshot shortcut are killed. Removing the detach update in anonymize_account_data survives, but the foreign key's ON DELETE SET NULL does the same, so I count it equivalent.

### F-DELTA-06-001 The refund claim's two status checks are each unpinned: deleting either one passes the new suite

- Severity: low
- Aspect: tests, concurrency, money (refund worker)
- Where: supabase/tests/pos_resend_refund_guards_test.sql:598-650 (CASE 8); function `public.claim_order_refund(text, uuid[])`, the scan at the `for v_id in` query and the re-check under `for update of rf skip locked`
- Effective: yes
- What is wrong: the header says the claim hands out a refund "only while the order is received or cancelled, checked in the scan and again under the lock" (migration header; commit message of #516). CASE 8 builds four fulfilled orders with a pending refund and two legitimate refunds, then drains the queue. Four rows are far below the scan's `limit 50`, and no second session moves an order between the scan and the lock. So the scan check and the lock-time check are each redundant for this fixture, and either can be removed alone without a failure.
- Evidence: mutant C2 removed only the scan-time `exists (select 1 from public.orders o ... status in ('received', 'cancelled'))` (the one followed by `order by`) from the effective body; the suite printed no error (0 errors, all cases ok). Mutant C3 removed only the one followed by `for update of rf skip locked`; again no error. Mutant C1 removed both and CASE 8 failed with "the worker was handed a refund for a fulfilled order", so the case is live for the pair. Positive control for the method: the same harness killed 17 of 19 POS mutants.
- How to reproduce or confirm: clone sma_chain_template, take `pg_get_functiondef('public.claim_order_refund(text,uuid[])'::regprocedure)`, delete the one `and exists (...)` block named above, execute the result, and run the suite with `-v ON_ERROR_STOP=1`; exit 0.
- Impact: two regressions would pass CI. (a) Without the scan check, more than 50 pending refunds on fulfilled orders ahead of a legitimate refund would make `limit 50` return only rows the lock-time check rejects, so a real refund would never be claimed. (b) Without the lock-time check, an order that progresses between the scan and the lock would be refunded after the branch fulfilled it. The harness already hands every suite a `test.dblink_conninfo` for two-session cases, and this suite uses none.
- Confidence: confirmed (mutants survive). Whether any such queue of more than 50 exists in Production is unknown and not needed for the finding.
- Suggested fix: add a case with more than 50 fulfilled pending refunds sorted ahead of one legitimate refund, and a dblink case that progresses the order between claim steps.
- Live step implied: none (test-only change).

### F-DELTA-06-002 The loyalty reservation's window test and the helper's grants are asserted by nothing in the suite

- Severity: low
- Aspect: tests, money (loyalty), authorization
- Where: supabase/tests/loyalty_points_reservation_test.sql:121-247 (CASE 1 to 4); function `public.loyalty_points_reserved(uuid, uuid)`, the term `(s.status = 'pending_payment' and s.expires_at > now())`
- Effective: yes
- What is wrong: every case that ends a session's window sets `status = 'expired'` and `expires_at` together (lines 194, 218), so the `s.expires_at > now()` term on `pending_payment` is never the deciding term. A session left in `pending_payment` after its window, because the sweep that marks it expired has not run, is never constructed. Separately, the helper is meant to be callable by `service_role` only (a customer-callable count of held points would probe open payments), and the suite asserts the grants of the new shortfall table at :322-324 but never those of the helper.
- Evidence: mutant H9 replaced the term with `(s.status = 'pending_payment')`; all 10 cases passed. Unmutated probe on a clone: a customer session with 100 points, `expires_at` set one second in the past, status left `pending_payment`, no attempt: `loyalty_points_reserved` returned 0. So real behaviour is right and unpinned. Grants read on the template: `loyalty_points_reserved|p_customer uuid, p_exclude_session uuid|f|f|f|t` for secdef, anon, authenticated, service_role (only service_role may execute), which the migration also asserts at apply time but the suite does not.
- How to reproduce or confirm: apply H9 as above and run the suite; exit 0. For the grant, `grep -n "has_function_privilege" supabase/tests/loyalty_points_reservation_test.sql` returns nothing, while the same grep on pos_resend_refund_guards_test.sql returns hits (positive control).
- Impact: a regression that makes an abandoned, unswept card session hold points indefinitely would refuse that customer's cash orders ("held by a card payment that is still open") until the next sweep, and CI would not notice. A later grant widening on the helper would not fail the suite either.
- Confidence: confirmed.
- Suggested fix: add a case with an unswept `pending_payment` session past its window and no attempt (expect 0), and assert anon and authenticated cannot execute the helper.
- Live step implied: none.

### F-DELTA-06-003 Several new comments and checks claim more than the case asserts

- Severity: low
- Aspect: truth of comments and names, tests
- Where: supabase/tests/pos_resend_refund_guards_test.sql:4 and :13-14; supabase/tests/payment_records_retention_and_limits_test.sql:165-166 and :211-225 (CASE A4)
- Effective: yes
- What is wrong: (1) The POS header cites `docs/MIGRATIONS.md §71`. At the tip §71 is "A menu item cannot be hard-deleted while a customer is paying for it" and the POS guards are §75 ("The POS and refunds stop contradicting each other"). (2) The POS header says CASE 1 covers a Resend refused once the order is "preparing, ready, out for delivery, delivered"; the loop at :244 tests preparing, ready and delivered only, so Resend and Retry on out for delivery are never exercised (only the pre-send gate, CASE 5, covers that status). (3) Retention CASE A4 is headed "The refund path can still find the charge after erasure: a refund opened on the erased customer's order carries the provider reference", but it opens no refund; it joins `orders` to `payment_records` and reads `provider_ref` that CASE A2 already asserted at :149. (4) Retention :165-166 counts `payment_records` with `order_id is null and checkout_session_id is null`, which the `payment_records_owner_ck` constraint (asserted in CASE A1 at :100-104) makes impossible, so that check cannot fail.
- Evidence: pos :4 `docs/MIGRATIONS.md §71).`; docs/MIGRATIONS.md:10636 `## 71. A menu item cannot be hard-deleted while a customer is paying for it` and :11380 `## 75. The POS and refunds stop contradicting each other`; pos :13 `CASE 1   guard   X04-001  Resend: refused once staff have moved the order on` with :14 `(preparing, ready, out for delivery, delivered)`; pos :244 `v_targets text[] := array['preparing', 'ready', 'delivered'];`; retention :218-220 `select pr.provider_ref into v_ref from public.orders o join public.payment_records pr on pr.order_id = o.id and pr.status = 'paid' where pr.provider_ref = 'pay_prr_route_a';`; `open_order_refund_record` reads `v_pay.provider_ref` from `payment_records` (template body, line 27 of its definition) and is never called by the case.
- How to reproduce or confirm: read the cited lines; `grep -n "^## 7[15]\." docs/MIGRATIONS.md`.
- Impact: a reader following the §71 pointer lands on an unrelated section; a reviewer reading the headers believes out-for-delivery Resend and the refund path after erasure are pinned when they are not. No behaviour is wrong.
- Confidence: confirmed.
- Suggested fix: point the header at §75, add out_for_delivery to the Resend and Retry loops (set through the replica trick used elsewhere in the file), and either call open_order_refund_record for the erased order in A4 or reword its title; drop or replace the vacuous count.
- Live step implied: none.

### F-DELTA-06-004 The POS suite prints "all cases passed" whether or not a case failed

- Severity: low
- Aspect: tests, truth of comments and names
- Where: supabase/tests/pos_resend_refund_guards_test.sql:710
- Effective: yes
- What is wrong: the last statement is an unconditional `select 'pos_resend_refund_guards_test: all cases passed' as result;`. The file has no `\set ON_ERROR_STOP`, so the only thing that makes a failure stop the script is the runner's `-v ON_ERROR_STOP=1`. Run by hand without it, every failing case prints an ERROR and the file still ends with the success line. This is the same class as F-DBT-22-008, in a new file.
- Evidence: on the pre-migration database the suite ran with `ON_ERROR_ROLLBACK=on` (no ON_ERROR_STOP) and printed eight `ERROR:  CASE n FAILED` lines followed by ` pos_resend_refund_guards_test: all cases passed`. The refund_cancelled_paid_orders suite documents the manual form in its header (:8-9, `-v ON_ERROR_STOP=0 -v ON_ERROR_ROLLBACK=on`); the POS file does not.
- How to reproduce or confirm: run the suite on any database where a guard is missing with `psql -X -f` and no ON_ERROR_STOP.
- Impact: a developer running the suite manually can read a pass off a failing run. CI is not affected (run.sh passes ON_ERROR_STOP).
- Confidence: confirmed.
- Suggested fix: put `\set ON_ERROR_STOP on` at the top of the file and drop the unconditional line, or make it a notice inside a final block.
- Live step implied: none.

### F-DELTA-06-005 The loyalty suite builds its fixture phone numbers from fragments, so the phone allowlist never sees them

- Severity: info
- Aspect: data, truth of comments and names
- Where: supabase/tests/loyalty_points_reservation_test.sql:44
- Effective: yes
- What is wrong: `pg_temp.mk` concatenates a country-code literal ending in 191 with `lpad(p_n::text, 2, '0')`. The literal is a prefix that the allowlist scanner's pattern (a Saudi mobile needs 8 digits after the 5) cannot match, and the full number exists only at run time, for n from 1 to 11. Other suites that need many customers use literals on `scripts/test-phone-allowlist.json` (the POS suite reuses one allowlisted number for every customer; the retention suite uses three listed literals). The allowlist's stated purpose is a reviewable moment at which someone is asked "is this a real person?"; here eleven numbers are produced with no such moment, and I cannot tell whether any of them is assigned to a real subscriber.
- Evidence: `node scripts/check-test-phone-numbers.mjs` on the tip prints `phone allowlist: 1384 tracked file(s) scanned, 67 number(s) allowed, clean`, so the guard passes while the numbers are built; `grep -rn "'+966500[0-9]*' *||" supabase/tests/*.sql` finds only this line (positive control: the same search finds line 44 itself).
- How to reproduce or confirm: run the scanner; read line 44.
- Impact: none today: the numbers live only in a throwaway database and in no committed text. It is a gap in a guard that exists because a real customer's number was once committed.
- Confidence: confirmed (the construction); whether any generated number is real is unknown.
- Suggested fix: use fixed literals and list them in the allowlist, as the sibling suites do, or reuse an already listed number.
- Live step implied: none.

## Earlier findings touched

- F-DBT-16-001 (order_cancellation_integrity CASE 7 compares with `<>` so a missing ledger row passes): not fixed. The delta added a redeem ledger row to the CASE 7 fixture (:295-299) but left `if v_earn_row <> -2 or v_refund_row <> 40 then` at :319 and `if v_reason not like '%shortfall=8%' then` at :322 as they were; the cited lines moved from 294-309 to about 304-326.
- F-DBT-16-006 (fixture comment says place_order writes an `earn` row, it writes `earn_pending`): not fixed. The comment at :65-74 is unchanged. The new comment at :80-84 about the `redeem` row is accurate: loyalty CASE 9 drives place_customer_order and finds the redeem ledger rows.
- F-DBT-16-007 and F-DBT-20-002 (CASE 8 and `<>` compares in payment_refund_visibility): not touched; the delta changed only the pin at payment_refund_visibility_test.sql:757.
- F-DBM-38 second-read note on the refund_retry_backoff re-apply (its text says the suite's place_order pin "was updated in the current tree (refund_retry_backoff_test.sql:460)"): confirmed; line 460 now holds the new hash prefix 7078c7ddc36e, and the three pinned suites hold the same value as the template's live `place_order` definition.
- F-DBT-18 (place_order mutant killed only by hash pins): unchanged in kind. The pins in the four modified files now track the new function; none of them was weakened (each still uses `is distinct from` or an equality that cannot pass on NULL).
- F-DBM-04-001, F-DBM-02-001, F-DBM-17-001 (payment records deleted by erasure, order numbers truncating, over-long item notes refused after capture): the retention suite reproduces each on the pre-migration chain and passes on the tip chain, so the migration fixes them on the chain. This slice does not contain the migration; whether Production has it is recorded in docs/MIGRATIONS.md (ledger row 126, "APPLIED") and I did not verify it live.
- F-DBM-04-002, F-DBM-18-001, F-DBM-27-001, F-DBM-32-001 (loyalty reserved points, free discount, minted points on cancel, expiring hold): the loyalty suite reproduces them on the pre-migration chain (cases 2, 5, 6, 8, 9 fail on behaviour) and passes on the tip chain. Same remark about Production (ledger row 125).
- F-X04-001, F-X03-002, F-X04-002 (Resend, Retry and refund after the branch fulfilled the order): the POS suite fails every guard case on the pre-migration chain and passes on the tip chain. Same remark (ledger row 128).

## Not verified

- Whether the migrations behind these suites are applied in Production: the ledger text says applied, but I may not read live state.
- Any concurrent behaviour: no suite in this slice uses a second session, and I did not build one; F-DELTA-06-001's lock-time half is therefore proven only as "unpinned", not as exploitable.
- Behaviour under the real `is_admin()` (role plus AAL2) and the real `auth.users` constraints: the harness stubs them, so the admin and phone cases in these suites run against stand-ins.
- The Arabic text of the new customer message added in the same commit; it is outside this slice's files.
- Whether `loyalty_points_reserved` is reached by any client path other than the definer functions that call it (checked by grants only: `service_role` execute, no anon or authenticated).
