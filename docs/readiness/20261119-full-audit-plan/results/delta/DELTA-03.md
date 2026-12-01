# DELTA-03: pos_resend_refund_guards and payment_records_retention_and_limits

Slice DELTA-03 of the delta audit (pinned fe53628, tip 6220ee3). Two migrations, both
added after the pinned commit and recorded as applied on 2026-11-22
(`docs/MIGRATIONS.md` ledger rows 126 and 128). Both read in full (lines 1-890 and
1-666).

Method summary. Cloned `sma_chain_template` three times and dropped the clones.
Ran both paired suites (`pos_resend_refund_guards_test.sql`: all cases passed;
`payment_records_retention_and_limits_test.sql`: cases A2-A5, B1-B3, C1-C5 passed).
Re-applied both files to a clone that already held them: both exit 0
(idempotent). Recomputed every pre-image `md5(prosrc)` the two headers quote from
the earlier migration files (all match: request_customer_pos_resend c4a21ddb,
begin_lazywait_create_attempt 365fcc1b, requeue_lazywait_order 5b83a99c,
claim_order_refund a97954d8, anonymize_account_data c44b5c79, set_order_number
ed203eeb), the comment-removed variants (2051aafd, df42bb94) and the content
hashes of file 2 (dd05bdde, fde9ae12, 629070db, 0df037ab). Recomputed the sha256
and size the ledger records for both files (21229514999b, 890 lines, 49914 bytes;
2dca585b3a8a, 666 lines, 36204 bytes): match. The stored bodies in the chain
template equal the post-apply hashes in ledger rows 126 and 128 (md5(prosrc)
prefixes and lengths). The five new first-file function bodies contain no
whole-line comment, as the header says. Diffed the new `anonymize_account_data`
body against the 20260919120000 body: exactly the three anchored changes the header
lists. No non-ASCII character outside comments in either file.

### F-DELTA-03-001 The first file cites docs/MIGRATIONS.md section 71, which documents a different migration

- Severity: low
- Aspect: truth of comments and names, documentation
- Where: `supabase/migrations/20261022120000_pos_resend_refund_guards.sql:3` (header line "docs/MIGRATIONS.md §71."); the same wrong reference at `supabase/tests/pos_resend_refund_guards_test.sql:4`
- Effective: no (comment text only; no runtime effect)
- What is wrong: the header points the reader to section 71 for this change. Section 71 of `docs/MIGRATIONS.md` is the catalog-delete guard (`catalog_delete_open_checkout_guard`). This migration is section 75.
- Evidence: `supabase/migrations/20261022120000_pos_resend_refund_guards.sql:3` reads `-- confirmed by an independent re-check). docs/MIGRATIONS.md §71.` `docs/MIGRATIONS.md:10636` reads `## 71. A menu item cannot be hard-deleted while a customer is paying for it`. `docs/MIGRATIONS.md:11380` reads `## 75. The POS and refunds stop contradicting each other`, and ledger row 128 says `§75`. Search validated first: `grep -n "§71"` finds the known positive at the migration line 3 and the test line 4.
- How to reproduce or confirm: `grep -n "§71" supabase/migrations/20261022120000_pos_resend_refund_guards.sql supabase/tests/pos_resend_refund_guards_test.sql`, then `grep -n "^## 7[15]\." docs/MIGRATIONS.md`.
- Impact: an operator following the header to the apply steps lands on a different migration's steps. The apply is already done, so the harm is to whoever replays or audits it.
- Confidence: confirmed.
- Suggested fix: correct the two comments to section 75 (a comment-only change to an applied file also changes its recorded fingerprint, so the owner may prefer to leave the migration and fix only the test header).
- Live step implied: none.

### F-DELTA-03-002 A refund written "failed" by lease expiry does not block the order moving on, and the header's reason for that is incomplete

- Severity: low
- Aspect: state machines, money, truth of comments
- Where: `supabase/migrations/20261022120000_pos_resend_refund_guards.sql:92-95` (header: `'failed' does not block: finalize_order_refund writes it only for a refund the worker has stopped`) and `:576-578` (`public.guard_order_progress_refund`, status guard lists only `'pending', 'processing', 'refunded'`); `public.expire_stale_order_refund_claims`
- Effective: yes
- What is wrong: the header says `finalize_order_refund` is what writes `refund_state = 'failed'`, and so a failed refund is a refund the worker has stopped. A second writer exists: `expire_stale_order_refund_claims` moves a refund that stayed `processing` for 30 minutes to `failed` with `failure_code = 'lease_expired'` and the message "The refund worker did not report an outcome. Verify with the provider before retrying." In that case the provider may already have returned the money. The guard treats it like any other `failed` refund and lets staff move the order to preparing, ready and delivered.
- Evidence: probe on a clone, rolled back. A paid online order in `received` with a POS failure was enrolled (`pending`), claimed by `claim_order_refund` (one row), its refund row aged two hours with the user triggers disabled for that one statement, then `expire_stale_order_refund_claims('30 minutes')` returned 1 and the order read `failed | lease_expired`. `update public.orders set status = 'preparing'`, then `'ready'`, then `'delivered'` each printed `OK (not blocked)`. The same three updates before the expiry (state `processing`) each raised `P0001 refund_in_progress: This order's payment is being refunded to the customer...`. Function body read with `pg_get_functiondef('public.expire_stale_order_refund_claims'::regproc)`.
- How to reproduce or confirm: as above, on a clone of `sma_chain_template`: create a branch and a paid online order, set `lazywait_sync_state = 'blocked'`, `sync_blocked_reason = 'client_error_422'`, `pos_customer_retry_count = public.customer_pos_resend_limit()`, claim the refund, age `order_refunds.updated_at`, call the expiry function, then update `status`.
- Impact: a refund whose outcome is unknown, and may have succeeded, no longer stops the order being fulfilled. If it had succeeded the customer gets the food and the money, and a delivery credits loyalty (the F-X03-003 consequence). Needs a refund worker that stalls past 30 minutes and a staff member who advances the order anyway. The console still shows the lease-expiry message to staff.
- Confidence: confirmed for the behaviour and the incomplete header; likely for the money consequence (depends on whether the provider completed the refund, which cannot be seen locally).
- Suggested fix: block forward moves for `failed` when `refund_failure_code = 'lease_expired'` (unknown outcome), or state in the header that `lease_expired` is deliberately allowed and why.
- Live step implied: a migration apply, named by version.

### F-DELTA-03-003 The admin Retry says a failed refund is "being refunded or has been refunded", and a paid order with a failed refund can no longer be sent to the POS by any path

- Severity: low
- Aspect: correctness, truth of messages, failure
- Where: `supabase/migrations/20261022120000_pos_resend_refund_guards.sql:446-451` (`public.requeue_lazywait_order`, refusal for `coalesce(v_order.refund_state, 'none') <> 'none'`); `:271-286` (`public.begin_lazywait_create_attempt`, the `refund_started` refusal, same condition)
- Effective: yes
- What is wrong: the Retry and the pre-send gate treat every refund lifecycle value alike, `failed` included. For `failed` the message is false (the money is not going back) and the effect is that a paid order whose refund failed can neither be re-queued to the POS nor sent by the worker. Before this file the Retry was the console's way to serve such a customer. The header discusses `failed` only for the status guard, not for these two refusals.
- Evidence: probe on a clone as role authenticated with the harness admin settings, order `received`, `dead_letter`, refund walked `pending`, `processing`, `failed`: `requeue_lazywait_order` raised `P0001 | refund_in_progress: This order's payment is being refunded or has been refunded (refund failed). An order whose money is going back is never sent to the branch.` Source: `:447` `raise exception 'refund_in_progress: This order''s payment is being refunded or has been refunded (refund %). ...'`, `v_order.refund_state`.
- How to reproduce or confirm: as above; `set_config('test.is_admin','true',true)` and `set local role authenticated` before the call.
- Impact: staff read a contradictory message and have no re-send path for that order. They can still advance it by hand (the status guard allows `failed`) or cancel it. R1 (paid order not synced) keeps the order visible. The refusal is defensible when the failure is `lease_expired` (outcome unknown), which is a reason to word it, not to remove it.
- Confidence: confirmed for the message; likely for the operational consequence.
- Suggested fix: word the refusal by state (for `failed`, say the refund failed or is unconfirmed and must be checked before anything is sent), and decide whether a confirmed-failed refund should allow a Retry.
- Live step implied: a migration apply, named by version.

### F-DELTA-03-004 An order the gate parks as order_progressed or refund_started opens a critical watchdog incident that cannot be acknowledged in the product

- Severity: info
- Aspect: failure, observability
- Where: `supabase/migrations/20261022120000_pos_resend_refund_guards.sql:271-300` (gate parks `blocked`); `public.order_integrity_watchdog` rules R1 and R13 (condition `lazywait_sync_state in ('syncing','blocked')`, exemption only for `delivery_schema_unconfirmed`)
- Effective: yes
- What is wrong: the new parked states are not exempted from the watchdog rules that exempt `delivery_schema_unconfirmed`. A parked order raises a critical incident for as long as it is not cancelled, and neither the Retry nor the Resend can move it (both now refuse). The only exit is the `excluded_order_ids` key in `order_integrity_config`, which no function writes.
- Evidence: probe on a clone: a cash pickup order in `ready`, 40 minutes old, `syncing`; `begin_lazywait_create_attempt` returned `order_progressed`; state read `blocked | order_progressed`; `order_integrity_watchdog()` returned 5 and the incident table held `UNPAID_ORDER_NOT_SYNCED | critical | open` for the order. A search for writers of `excluded_order_ids` over `pg_proc` returned only `order_integrity_watchdog()` (known positive: it reads the key).
- How to reproduce or confirm: as above, local only.
- Impact: this may be intended (the POS lacks a ticket and a person should know). The cost is a permanent critical incident per such order, resolvable only by a direct config write, which is a live write.
- Confidence: confirmed for the behaviour; whether it is wanted is a product decision.
- Suggested fix: decide whether these two reasons should be acknowledged (an RPC or an exemption like the existing one) once staff have the order by hand.
- Live step implied: none for the finding; a fix would be a migration.

### F-DELTA-03-005 The "guard fires after the enrolment trigger" self-check compares two string constants

- Severity: info
- Aspect: tests, evidence standard
- Where: `supabase/migrations/20261022120000_pos_resend_refund_guards.sql:852-854`
- Effective: yes
- What is wrong: `if not ('set_orders_refund_progress_guard' > 'set_orders_refund_enrollment' collate "C")` compares two literals typed in the file, so it cannot fail unless someone edits the literals. It does not read the catalog, so it would pass if another trigger sorted between them or the enrolment trigger were renamed.
- Evidence: the quoted line. The outcome probe at `:690-700` (a ready paid order that failed at the POS must not be enrolled) does depend on the real order, so the property is covered; the constant comparison adds no evidence of its own. Catalog check on the clone: BEFORE triggers on `orders` in firing order are `aa_normalize_known_pos_failure_for_manual_resend`, `enforce_orders_refund_transition`, `set_orders_refund_enrollment`, `set_orders_refund_progress_guard`, `set_orders_updated_at`, `set_pos_sync_deadline`, `trg_orders_note_length`; none after the guard writes `refund_state`.
- How to reproduce or confirm: `select tgname from pg_trigger where tgrelid = 'public.orders'::regclass and not tgisinternal and (tgtype & 2) = 2 order by tgname collate "C"` on a clone.
- Impact: none today.
- Confidence: confirmed.
- Suggested fix: read the two names from `pg_trigger` and assert that no trigger firing between them or after the guard writes `refund_state`.
- Live step implied: none.

## Earlier findings touched

- F-X04-001 (Resend and Retry accepted on an order the branch already made or delivered): fixed. `request_customer_pos_resend` refuses `status <> 'received'` with reason `order_in_progress` (`supabase/migrations/20261022120000_pos_resend_refund_guards.sql:367-374`) and `requeue_lazywait_order` refuses with `order_in_progress` (`:452-456`); the pre-send gate also parks `ready`, `out_for_delivery` and `delivered` (`:288-300`). Suite passed, CASE 1 and 2. Residual: the receipt gives no message for the new reason (declared in the header).
- F-X03-002 (admin Retry sends a refunded order to the kitchen): fixed for Retry (`:446-451`), Resend (existing eligibility refusal) and the pre-send gate (`:271-286`); see F-DELTA-03-003 for the `failed` edge. The two claim functions still hand such an order to the worker, which the gate then parks, so the path is closed at the last check, not at the claim.
- F-X04-002 (POS-failure refund enrolled whatever the order's progress; delivered order keeps a pending refund): fixed for new rows. The guard trigger undoes the enrolment unless the status is received or cancelled (`:565-573`) and `claim_order_refund` takes only received or cancelled orders (`:514`, `:522`). A refund that already exists on a progressed order is left pending, not removed; the ledger says none existed at apply.
- F-X03-003 (a refunded order can be marked Delivered): fixed for `pending`, `processing` and `refunded` (`:576-583`, suite CASE 7); partly for `failed` (F-DELTA-03-002). The revenue figures in `admin_order_stats` that count a refunded order are not touched (not re-checked here).
- F-DBM-04-001 (erasure deletes the paid payment records of card orders): fixed. FK is now ON DELETE SET NULL (`supabase/migrations/20261023120000_payment_records_retention_and_limits.sql:177-182`), the detach statement runs before the session delete (`:291-295`, ordering asserted at `:510-513`), and a record that carries an order survives both erasure routes (suite A2, A3, A4 passed).
- F-DBM-04-003 (erasure does not wait for an expired session whose payment can still be captured): not fixed, as the header says. The new BEFORE DELETE trigger deletes every order-less record of a deleted session whatever its status or stored `provider_ref` (`:195-197`), so a captured payment whose finalize failed still loses its only database record when its session is expired and erased. No processor change is in this file.
- F-DBM-02-001 (order numbers wrap at six digits): fixed for the collision. `set_order_number` now pads with `greatest(6, length(v_seq))` (`:376`); worked values 1, 59, 999999, 1000000, 12345678 produce distinct strings (suite B1-B3 passed). The second and third parts of that finding (the `place_order` unique-violation handler returning an all-NULL row, and refused calls burning numbers) are not changed, as the header says.
- F-DBM-17-001 (item note over 140 characters refused only after capture): fixed. `trg_checkout_sessions_item_note_length` refuses it when the session is created (`:401`, trigger at `:412-415`); suite C2 shows `begin_checkout_session` raising `P0001 Item note is too long` with no session row left behind. The guard reads `snapshot->'items'[].note`, which is the key `compute_order_snapshot` writes (`'note', public.order_note_normalized(...)`).

## Not verified

- Live state. No Production read was made (rules 2 and 3). The ledger statements about the apply (history counts, "no refund pending", the 8 order-less payment records) are claims; I verified only that the chain template's stored bodies match the hashes the ledger records.
- The refund worker and `payment-refund` Edge Function behaviour after `claim_order_refund` (not in this slice); whether a provider refund can succeed while the lease expires is unknown from the repository.
- Concurrency under load: races between a status update, the refund claim and the guard were reasoned from row locks (the guard reads the row version under the update lock), not run with two connections.
- `admin_order_stats` and other revenue figures after this change (named in F-X03-003, outside these two files).
- Whether the console and receipt wording for `order_in_progress` and the new parked reasons is acceptable: the app and console files are other slices; the header declares the missing copy.
- The mobile and console behaviour on the new P0001 messages: read at the source only, not rendered.
