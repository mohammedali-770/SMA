# DBM-39 second read: findings

Second, independent read of package DBM-39 (`supabase/migrations/20261017120000_advisor_fixes.sql`, 382 lines, and `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql`, 529 lines), lenses PLAN 5.1 on every line and 5.2 for every statement. Pinned tree `fe53628`; current tree `50a2241` (both files have the same blob there, so nothing in this package has changed since the pin).

Independence: I did not open or list anything under `results/` except the two files I wrote. One accidental exposure, stated as the rules require: a recursive `grep` I ran for `customer_order_state` printed a few matching lines from `results/dynamic/effective-schema.sql` (a schema dump, not a findings file). I did not open it, nothing in it shaped a finding, and I excluded `results/` from every search afterwards. I also read the header of `20261022120000_pos_resend_refund_guards.sql` in the current tree (it is product code, and it cites finding ids from other packages); it is cited below only where it bears on whether a finding is fixed.

What was executed: a clone of `sma_chain_template` (dropped afterwards). The template already contains migrations later than this package (it has `guard_order_progress_refund`, and `place_order` hashes `7078c7ddc36e` there, not the `12b6816d256c` both files assert). So I re-applied scratch copies of both files with only that one hash substituted; both ran to completion, which shows the policy rewrite, the 21 indexes and the whole refund verification block are idempotent and pass on a later chain. I could not run the files unmodified at their own chain position: unknown. Live Production state (row counts, advisor counts, the 2026-11-19 worker switch-on) is not verifiable here: unknown.

Checked and found sound (no finding):

- `checkout_sessions_select_own` rewrite: `is_staff()` is STABLE, SECURITY DEFINER, `search_path` pinned (`provolatile = s`, `prosecdef`, `proconfig` read from the clone), so wrapping both calls in scalar subqueries cannot change visible rows. Executed as customer A, customer B, an aal2 admin and an aal1 admin, the sibling test `supabase/tests/advisor_fixes_test.sql` CASE 4 pins the outcome.
- The 21 foreign-key list: 21 index statements (lines 201-221), 21 precondition rows, 21 verification rows; "eleven `*_by` columns" and "fourteen tables" in the header both recount correctly. No duplicate index exists after apply (the duplicate search was first validated on a planted duplicate).
- Check 3.2 does fail on a bare `auth.uid()` (mutation run on a throwaway policy in a rolled-back transaction: count 1). It is blind to `auth.jwt()`, `auth.role()` and `current_setting()`, but no policy in the chain uses them (query returned zero rows).
- Pre-image fingerprints in the second file recompute exactly from the earlier migration files: `set_order_refund_enrollment` 615 chars, `9a4933ea83d6` / content `ad171355ac20`; `open_order_refund_record` 1139 chars, `140778650aae` / content `f360a345632a`. The two sha256 prefixes `docs/MIGRATIONS.md` records for these files (`f7880fc0b55a`, `63e2ad30e1b0`) match the files, and the byte sizes in the ledger match.
- Behaviour, executed through the real `admin_set_order_status` as an aal2 admin on a rolled-back clone: a paid online order cancelled from received, preparing, ready and out_for_delivery each gets exactly one `order_refunds` row (reason `order_cancelled`, amount equal to the paid record, key `refund_<id hex>`). Service role can read `payment_records` (`rolbypassrls`, SELECT granted), so the trigger's EXISTS is not blinded. `finalize_checkout_session` links the paid `payment_records` row to the order before any cancellation can happen, so the EXISTS is satisfiable on the real Moyasar path, not only in the fixture.
- Grants: the `revoke all ... from public, anon, authenticated` on `set_order_refund_enrollment` repeats the revoke already in `20261012120000_cancelled_orders_guard.sql:336`, so the header's "no grant changes" is true.
- No `\u` escape, no carriage return, no non-ASCII outside comments in either file. The `'--[^\n]*'` literals in the second file are the same pattern eight earlier, already-applied migrations carry.
- No trigger fired by the verification probe reaches outside the transaction (`net.http`, `pg_notify`, `vault`: none in any trigger function on `orders`, `payment_records`, `branches`).

### F-DBM-39-S001 Four foreign keys are still unindexed in practice, and the file reports every foreign key as covered

- Severity: low
- Aspect: X15 Performance and cost; X17 Documentation truth
- Where: `supabase/migrations/20261017120000_advisor_fixes.sql:325-341` (check 3.5) and `:378` (the closing notice); objects `public.notification_log.order_id`, `public.order_refunds.order_id`, `public.account_deletion_requests.user_id`, `public.order_integrity_alert_outbox.incident_id`
- Effective: yes
- What is wrong: Check 3.5 deliberately counts a partial index as covering a foreign key (lines 325-329 say so, and that nine foreign keys on the local chain are covered "only that way"). A partial index cannot serve the referential-integrity lookup `select 1 from only <child> where <fk> = $1`, which carries no predicate, unless the index predicate is implied by the equality. For five of the nine the predicate is `col IS NOT NULL`, which the planner does imply, so those are fine. For four the predicate is on another column (`kind`, `status`), so no index serves the check. The closing notice at line 378 still says "every foreign key in public has a covering index".
- Evidence: Line 337-338, `(i.indkey::int2[])[0:array_length(c.conkey, 1) - 1] @> c.conkey and ... <@ c.conkey` with no `i.indpred is null` condition. Query over the clone listing foreign keys with no non-partial covering index returned nine rows; `explain` of the RI-shaped query with `enable_seqscan = off` gave `Seq Scan on notification_log`, `Seq Scan on order_refunds`, `Seq Scan on account_deletion_requests`, `Seq Scan on order_integrity_alert_outbox`, and `Index Only Scan using checkout_sessions_address_idx` for the `IS NOT NULL` case. The covering partial indexes are `notification_log_order_status_uq` (`kind = 'order_status'`) and `notification_log_pos_sync_uq` (`kind = 'pos_sync'`), `order_refunds_one_active_uq` (`status` in pending, processing, succeeded), `account_deletion_requests_one_active` (active statuses), `order_integrity_alert_outbox_pending_uq` (`status = 'pending'`).
- How to reproduce or confirm: on a clone of the chain, `set enable_seqscan = off; explain select 1 from only public.notification_log where order_id = '00000000-0000-0000-0000-000000000001'::uuid;` and repeat for the other three tables; expect a sequential scan each time.
- Impact: deleting a parent row (an order, a profile or auth user during account deletion, an integrity incident) scans each of these tables once. `notification_log` grows with every notification, so it is the one that will eventually cost something. Today the tables are small, so nothing is slow; this is a stated-versus-actual gap, not an outage. The Supabase advisor will also report none of them, because it applies the same partial-index rule.
- Confidence: confirmed (plans read on the clone); the production row counts that decide whether it ever matters are unknown.
- Suggested fix: add plain btree indexes on those four columns in a later migration, and make 3.5 require `indpred is null` or `indpred` of the form `col IS NOT NULL`; reword the notice to say what it checks.
- Live step implied: a later migration apply (owner approval, by version); nothing for this file.
- Fixed since the pinned commit: no. The file has the same blob at `50a2241`, and no migration after it creates an index on those columns (`grep` of `create index` in the later migrations returned nothing; the same grep finds the known positives in the pinned tree).

### F-DBM-39-S002 The refund migration's header misstates what a customer sees for a cancelled order

- Severity: low
- Aspect: X17 Documentation truth; X08 Notifications
- Where: `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:81-82`
- Effective: no (a comment; nothing executes it)
- What is wrong: The header lists, under "what this does not change", "The customer app's copy. An order with refund_state 'pending' shows the refund story ('final_failure_refund_pending')". The app has a separate branch for a cancelled order, which never reaches that story.
- Evidence: `apps/mobile/src/features/orders/orderConfirmation.ts:205-215`, `orderConfirmationState`: `if(o.status==='cancelled'){ ... return 'cancelled_refund_pending'; }` and the copy at `apps/mobile/src/i18n/strings.ts:412`, "Your order was cancelled. Your payment is being refunded to your card automatically." The `final_failure_refund_pending` copy ("we could not send your order because the ordering service is unavailable", `strings.ts:399`) is for the POS-failure path only.
- How to reproduce or confirm: read the two functions above; a unit test of `orderConfirmationState` with `status: 'cancelled', refundState: 'pending'` returns `cancelled_refund_pending`.
- Impact: an operator or reviewer relying on the header would believe a customer whose order staff cancelled is told the ordering service failed. That is true only of a build older than the cancelled-order branch; which builds customers hold is unknown.
- Confidence: confirmed for the source; likely harmless for current builds.
- Suggested fix: correct the sentence in the owning document, not in the applied file (it is already recorded as applied-by-version when it ships); state which app build carries the `cancelled_*` states.
- Live step implied: none.
- Fixed since the pinned commit: no, the file is unchanged at `50a2241`; the app code is the same there (`apps/mobile/src/features/orders/orderConfirmation.ts`, same function).

### F-DBM-39-S003 The re-apply guard accepts any live body that merely contains a marker string, so a diverged function is overwritten silently

- Severity: low
- Aspect: X18 Change control and CI; X09 Concurrency and reliability
- Where: `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:165-184` (guard), header `:98` ("each guard also accepts this file's own body"); objects `public.set_order_refund_enrollment`, `public.open_order_refund_record`
- Effective: yes
- What is wrong: The header says a re-apply is accepted because each guard accepts this file's own body. The code accepts a body if any of three things holds: the exact `md5(prosrc)`, the comment-and-whitespace-stripped hash, or `position(r.marker in v_src) <> 0`, where the markers are the short strings `elsif tg_op = 'UPDATE'` and `then 'order_cancelled'`. Any live body containing the marker passes, whatever else it does.
- Evidence: lines 178-181, `if md5(v_src) is distinct from r.pre and md5(...) is distinct from r.pre_content and position(r.marker in coalesce(v_src, '')) = 0 then raise exception`. On the clone I replaced `set_order_refund_enrollment` with a body that had an extra early return (`-- DIVERGED LIVE BODY`) and one `elsif tg_op = 'UPDATE'` line, then ran the file: it applied without error and the stored body no longer contained `DIVERGED` (`position('DIVERGED' in prosrc)` = 0).
- How to reproduce or confirm: as above, on a clone.
- Impact: at the one intended Production apply this does not matter (the live body is the 20261012120000 body, which the first two tests match). It matters on a re-run, or if a later change adds an `elsif tg_op = 'UPDATE'` branch to the same function: re-running this file would revert it with no refusal. Low because the post-apply block would still pass, which is exactly why nothing would flag it.
- Confidence: confirmed (executed).
- Suggested fix: for a re-apply, require the hash of this file's own comment-stripped body instead of a substring marker.
- Live step implied: none for this file; applies to future guard blocks.
- Fixed since the pinned commit: no. `supabase/migrations/20261022120000_pos_resend_refund_guards.sql:194-197` uses an exact body check for this function (it raises "is not the 20261018120000 body"), which protects the later file but does not change this one.

### F-DBM-39-S004 The verification probe burns identity values it cannot give back

- Severity: info
- Aspect: X09 Concurrency and reliability; X16 Observability and operations
- Where: `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:304-407` (the sub-transaction), objects `public.order_change_events_id_seq`, `public.order_status_audit_id_seq`
- Effective: yes
- What is wrong: The probe inserts and updates probe orders inside a sub-transaction that is rolled back. Rows vanish; sequence advances do not. The header correctly says no `SM-` number is drawn (`order_number_seq` is untouched), but it does not say the probe advances two other sequences.
- Evidence: on the clone, `order_change_events_id_seq` last value went 194 to 222 (+28) and `order_status_audit_id_seq` 23 to 31 (+8) across one run of the file; `count(*)` of `order_change_events` stayed 0; `order_number_seq` stayed null.
- How to reproduce or confirm: read the two sequences with `pg_sequences` before and after running the file on a clone.
- Impact: a one-off gap of about 28 and 8 ids in two append-only tables on Production. Harmless unless something treats those ids as gap-free; I did not find a consumer that does.
- Confidence: confirmed on the local chain; the Production figure is not measured.
- Suggested fix: none needed; note the gap in the apply record.
- Live step implied: none.
- Fixed since the pinned commit: no change needed; same blob at `50a2241`.

### F-DBM-39-S005 A cancelled paid card order is refunded in full immediately, from every cancellable status including ready and out_for_delivery

- Severity: info
- Aspect: X03 Payments and refunds; X02 Money path
- Where: `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:206-216` (the new `elsif`); status set from `admin_set_order_status`, last defined in the pinned tree at `supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:645` (`when 'ready' then p_status in ('out_for_delivery', 'delivered', 'cancelled')`)
- Effective: yes
- What is wrong: Nothing is wrong against the stated decision ("a paid card order that is cancelled is refunded automatically, in full"). It is recorded because the enrolment looks at no fulfilment progress: `admin_set_order_status` permits cancel from `received`, `preparing`, `ready` and `out_for_delivery`, and the trigger enrols all four. An aal2 administrator who cancels a stale `ready` order after the customer collected it, or an `out_for_delivery` order after it was handed over, starts an automatic card refund with no second confirmation.
- Evidence: through the real `admin_set_order_status` as an aal2 admin on the clone, one order per status, each ended `cancelled`, `refund_state pending`, one `order_refunds` row `order_cancelled:10.00`. `20261022120000_pos_resend_refund_guards.sql:85` (current tree) records the same set as accepted: "every progressed status except 'delivered' can still be cancelled".
- How to reproduce or confirm: the rolled-back probe described above.
- Impact: bounded to one order's value per mistaken cancel, and only an aal2 administrator can cancel. A mistaken cancel cannot be recalled once the worker has posted the refund. The console text that asks for confirmation before cancel was not found to mention the refund.
- Confidence: confirmed (executed); whether the console warns is likely absent but I did not read the console's cancel dialog in full.
- Suggested fix: owner to confirm the intent for `ready` and `out_for_delivery`; if a guard is wanted, a confirmation line in the console naming the refund is the cheaper control.
- Live step implied: owner decision only.
- Fixed since the pinned commit: no, and deliberately accepted in the current tree (`20261022120000_pos_resend_refund_guards.sql:85`).
