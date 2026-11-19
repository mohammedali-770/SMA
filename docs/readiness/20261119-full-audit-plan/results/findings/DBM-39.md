# Findings: DBM-39

Files: `supabase/migrations/20261017120000_advisor_fixes.sql` (382 lines, read
1-200, 201-382) and
`supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql` (529
lines, read 1-280, 281-529). Both read in full. Four findings: one low, three
info. None critical or high.

Both files are the last two in the chain, so every definition they make is the
effective one: `grep -ln "function public.set_order_refund_enrollment(" supabase/migrations/*.sql`
finds `20260724120000`, `20261012120000` and this file; the same grep for
`open_order_refund_record(` finds `20260724120000`, `20260812114500`,
`20261003120000` and this file; `checkout_sessions_select_own` is last touched
here. On a clone of `sma_chain_template` (`audit_dbm_39_1`, dropped
afterwards) `md5(prosrc)` of `set_order_refund_enrollment` is `ae3484c4ee1c`
(971 chars) and of `open_order_refund_record` `4629460bd7b6` (927 chars); the
bodies extracted from this file hash to the same values and lengths.

Local evidence (all on the clone):

- Both files re-applied cleanly in one transaction each (idempotent re-apply);
  their own verification blocks passed.
- Paired suites `advisor_fixes_test.sql`, `refund_cancelled_paid_orders_test.sql`
  and `cancelled_orders_guard_test.sql` exit 0.
- Three mutants of the new ELSIF, each killed by
  `refund_cancelled_paid_orders_test.sql`: dropping `payment_method = 'online'`
  (`CASE 3 FAILED: a cancelled cash order was enrolled for a refund`),
  dropping the `not (old.status = 'cancelled' and old.payment_status = 'paid')`
  clause (`CASE 9 FAILED: a later write enrolled an order that was already
  cancelled and paid`), and widening the `exists` to `status in ('paid','failed')`
  (`CASE 6 FAILED: a cancelled order with no paid payment row was enrolled`).
  The file was re-applied and the suite re-run green afterwards.
- `20261017120000` checks 3.2 and 3.5 were shown able to fail: with the policy
  put back to the bare pre-image, the 3.2 query returns 1; with
  `order_refunds_payment_record_id_idx` dropped, the 3.5 query returns 1.
- Recorded fingerprints: `sha256` prefixes `f7880fc0b55a` and `63e2ad30e1b0`
  (`docs/MIGRATIONS.md:1778-1779`, `:9906`, `:10060`) match the files; the
  pre-image hashes in the header of `20261018120000` (lines 90-95) reproduce
  from `20261012120000` and `20261003120000` exactly: `9a4933ea83d6` / 615
  chars / content `ad171355ac20`, and `140778650aae` / 1139 chars / content
  `f360a345632a`. Neither file contains a `\u` escape (grep count 0 for both).

Worked refunds through the real path (`confirm_order_payment`, then
`admin_set_order_status(…, 'cancelled')` as a test administrator), recorded in
`results/notes/schema-state/DBM-39.md`: pickup 37.50 refunds 37.50; delivery
42.00 + 12.00 fee = 54.00 refunds 54.00; coupon 8.00 and loyalty 5.00 on 80.00
= 67.00 refunds 67.00; a comp member's 30.00 - 30.00 = 0.00 opens no refund.
Every refund row carries reason `order_cancelled`.

### F-DBM-39-001 The refund-on-cancel migration says the customer app's copy is unchanged and names the wrong app state; the same change added new cancelled-refund copy

- Severity: low
- Aspect: truth of comments and names; cross-file drift
- Where: `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:81-82` (header, under "WHAT THIS DOES NOT CHANGE")
- Effective: yes (the header describes the effective definitions; it has no runtime effect)
- What is wrong: the header lists "The customer app's copy. An order with refund_state 'pending' shows the refund story ('final_failure_refund_pending'); see docs/PAYMENTS.md §6." among the things the change does not touch. At the pinned commit a cancelled order with a pending refund does not reach `final_failure_refund_pending`: `orderConfirmationState` returns before the POS derivation for every cancelled order and gives `cancelled_refund_pending`, whose copy is a cancellation sentence, not the POS-failure one. That state and its copy were added by the same pull request as this migration.
- Evidence: `apps/mobile/src/features/orders/orderConfirmation.ts:205-214`: `if(o.status==='cancelled'){ … if(!REFUND_LIFECYCLE.has(r))return 'order_cancelled'; if(r==='refunded')return 'cancelled_refunded'; if(r==='failed')return 'cancelled_refund_failed'; return 'cancelled_refund_pending'; }`. `apps/mobile/src/i18n/strings.ts:412` `oc_cancelled_refund_pending_body: 'Your order was cancelled. Your payment is being refunded to your card automatically.'` and `:399` `oc_failed_refund_pending_body: 'Sorry — we could not send your order because the ordering service is unavailable. …'`. `git log --format='%h %s' -S cancelled_refund_pending -- apps/mobile/src/features/orders/orderConfirmation.ts` → `9784043 feat(refunds): refund a cancelled paid card order automatically (20261018120000), with honest cancelled-refund copy (#502)`. Separately, the app's own doc comment at `orderConfirmation.ts:192-196` still says a cancelled order "never promises an automatic refund, because the server no longer … automatically refunds one (20261012120000)", which this migration makes untrue (recorded in `results/notes/xref/DBM-39.md` for the app package).
- How to reproduce or confirm: read the header lines against `orderConfirmation.ts:205-214`; run the app's `orderConfirmation.test.ts`.
- Impact: small. A reader of the migration (or of the apply record built from it) is told the customer sees the POS-failure refund copy for a cancellation, and that no app change accompanies the file; an operator answering a customer would describe the wrong screen.
- Confidence: confirmed (code read, commit found).
- Suggested fix: correct the header line to name `cancelled_refund_pending` and say the app copy changed in the same pull request; correct the app comment at `orderConfirmation.ts:192-196`.
- Live step implied: none (header comment; the app comment ships with any later build).

### F-DBM-39-002 The self-verification probe of `20261018120000` advances two audit sequences and leaves a session setting behind on every apply

- Severity: info
- Aspect: the migration as a file; data
- Where: `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:281-416` (the `$verify$` block) and `:160` (`set_config('sma_20261018120000.order_refund_due', v_hash, false)`)
- Effective: yes
- What is wrong: the header (lines 104-109) says the probe writes probe rows in an aborted sub-transaction with "explicit order numbers, so no SM- number is drawn" and proves the rollback. That is true for `order_number_seq`, but the probe's order inserts and status updates fire `emit_order_change_event` and `audit_order_status_change`, whose `bigserial` sequences advance and are not rolled back. Separately, the precondition stores its `order_refund_due` fingerprint with `is_local = false`, so the setting outlives the migration for the rest of the applying session.
- Evidence: on the clone, before and after one extra apply: `order_number_seq 3 → 3`, `order_change_events_id_seq 340 → 368`, `order_status_audit_id_seq 40 → 48`. Line 160: `perform set_config('sma_20261018120000.order_refund_due', v_hash, false);`.
- How to reproduce or confirm: `select sequencename, last_value from pg_sequences where sequencename in ('order_number_seq','order_change_events_id_seq','order_status_audit_id_seq')` before and after applying the file to a chain clone.
- Impact: none to customers or money: the result is a gap of 28 and 8 ids in two internal audit tables, and a harmless custom setting in one session. Recorded because the header's claim about what the probe leaves behind is narrower than what it does, and the same CLAUDE.md §8 record notes that a sequence advance is the one residue of an aborted probe.
- Confidence: confirmed (measured on a chain clone).
- Suggested fix: mention the audit-sequence gap in the header; pass `true` (transaction-local) to `set_config`.
- Live step implied: none.

### F-DBM-39-003 The pre-image guard of `20261018120000` accepts any body containing a marker string, searched without stripping comments

- Severity: info
- Aspect: the migration as a file (re-apply safety)
- Where: `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:165-184` (the `$pre$` block's loop over `set_order_refund_enrollment` and `open_order_refund_record`)
- Effective: yes
- What is wrong: the guard refuses to replace a body that matches neither the recorded pre-image nor its content hash, unless `position(r.marker in coalesce(v_src, '')) <> 0`, where the markers are `elsif tg_op = 'UPDATE'` and `then 'order_cancelled'`. The marker is searched in the raw `prosrc`, comments included, and any body containing it passes. If a later migration redefines either function and keeps the marker text (or mentions it in a comment), a re-apply of this file would replace the later body without refusing. The comment says the marker is "a statement only this file writes", which holds only as long as no later file writes it.
- Evidence: lines 178-183 quoted; no later definition exists today (greps in the header of this file).
- How to reproduce or confirm: on a chain clone, `create or replace` `set_order_refund_enrollment` with any body that contains the comment `-- elsif tg_op = 'UPDATE'`, then apply this file: the precondition passes.
- Impact: none today; a re-apply of an old migration is not part of the documented workflow (CLAUDE.md §8 names targets by version).
- Confidence: confirmed by reading; not executed.
- Suggested fix: compare the post-image hash of this file's own body instead of a marker.
- Live step implied: none.

### F-DBM-39-004 The advisor fix wraps `is_staff()` in one policy for a reason that applies equally to many other policies it leaves alone (26 bare `is_staff()`, 33 bare `is_admin()`)

- Severity: info
- Aspect: truth of comments and names; performance
- Where: `supabase/migrations/20261017120000_advisor_fixes.sql:24-33` (rationale) and `:194-195` (`alter policy checkout_sessions_select_own`); check 3.2 at `:255-267`
- Effective: yes
- What is wrong: the header wraps `is_staff()` "for the reason 20261006120000 gave … a SECURITY DEFINER SQL function is never inlined, so a bare call runs per row". On the chain after this file, 26 policies in `public` still call `is_staff()` outside a scalar SELECT and 33 call `is_admin()` that way (for example `payment_records_staff_read`, `order_refunds_staff_read`, `campaign_redemptions_select_own_or_staff`). Check 3.2 asserts only that no policy calls `auth.uid()` per row, which is what advisor 0003 reports, so the per-row cost the header describes is not measured or asserted anywhere. This is consistent with the file's stated scope (advisor findings only) and is not a defect.
- Evidence: on the clone: `select count(*) from pg_policies where schemaname='public' and replace(coalesce(qual,'')||' '||coalesce(with_check,''),'SELECT is_staff() AS is_staff','') like '%is_staff()%'` → 26; the same for `is_admin` → 33. Known positive for the search: the 26-row list includes `campaign_redemptions_select_own_or_staff`, whose qual is `((user_id = ( SELECT auth.uid() AS uid)) OR is_staff())`.
- How to reproduce or confirm: run the two queries above on a chain clone.
- Impact: none functional. Possible per-row cost on staff reads of larger tables; every table is small today (header lines 44-47).
- Confidence: confirmed (counts measured); the performance effect is not measured.
- Suggested fix: none needed; if the per-row cost matters later, wrap the remaining helpers in one pass and assert it.
- Live step implied: none.

## What could not be verified

- The live advisor counts in `20261017120000`'s header (0003: 1, 0001: 21, 0005: 30, 0006: 16) and the live row counts it cites (largest table 26 rows, eight of fourteen empty): live state, not read (§1 rule 3).
- Whether Supabase's 0001 lint counts a partial index as covering, as line 327-329 claims ("Like the advisor"): not checked against the linter's source. On the chain, 9 foreign keys are covered only by a partial index (measured), so if the claim is wrong the advisor would still report 9 after apply.
- The header's statement that `payment-refund-worker` was switched on 2026-11-19 04:47 UTC (`20261018120000:112-114`): a live claim.
- Whether Moyasar refuses a refund of a payment already refunded by hand in its dashboard (the outcome if staff keep the retired hand procedure after the apply). The refund worker is not in this package.
