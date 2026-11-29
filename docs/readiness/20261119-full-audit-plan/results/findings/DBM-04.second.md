# DBM-04 second, independent read

Package DBM-04: nine migrations, 20260712160000 to 20260716170000 (checkout sessions and their hardening, support contact, push notifications, trigger-function grants, account deletion, deletion lock, scheduler auth and runtime). Pinned commit fe53628. Every file read line 1 to last. Lenses PLAN 5.1 and 5.2.

Method notes.

- The first reader's results were not opened. While checking "Fixed since" I opened the headers of three later migrations in the current tree (20261019120000, 20261020120000, 20261023120000). Those headers cite first-reader ids (F-DBM-04-001, -002, -003 and others). I had already reached S001, S002 and S003 myself, by reading and by local reproduction, before opening them; I disclose the exposure here and did not read further into any results file.
- Local database: clone of sma_chain_template (built from the current tree, so its catalog shows post-pin fixes). Where a finding concerns the pinned definition I re-created the pinned function body from the pinned file under a scratch name (`pinned_ins`, `pinned_begin`, `pinned_cos`) or restored the pinned foreign key, ran it, and rolled back. The clone was dropped afterwards.
- Migration file names are written in full; they are 14-digit version stamps, not numbers of any other kind.

Money path, worked orders (superseded `compute_order_snapshot` of 20260712160000, run as `pinned_cos` and checked by hand). Settings: VAT 15, 0.10 SAR per point, 1 point per riyal, unit price 32.00.

1. Pickup, 2 units: subtotal 64.00, total 64.00, VAT round(64 - 64/1.15, 2) = 8.35, earned 64. Function output matched.
2. Pickup, 2 units, redeem 20 points: loyalty discount 2.00, total 62.00, VAT 8.09, earned 62, redeemed 20. Function output matched.
3. Delivery (subtotal 60, fee 8) with a 10.00 coupon and 200 points of a 500 balance, by hand against the same formulas: pre-loyalty 58.00; redeemed min(200, 500, floor(58/0.10)=580) = 200; discount 20.00; total 38.00; VAT round(38 - 38/1.15, 2) = 4.96; earned 38. Delivery could not be run (needs zone data); the arithmetic path is the same lines 252-271. A comp member does not exist at this definition.

The delivery fee is inside the points-earning base and inside the redeemable base; the VAT is inclusive. Both are consistent with each other, and the definition is superseded.

### F-DBM-04-S001 Account erasure deletes the paid payment records of card orders

- Severity: high
- Aspect: data, money, retention
- Where: supabase/migrations/20260712160000_checkout_sessions.sql:84-85 (`payment_records.checkout_session_id ... on delete cascade`); supabase/migrations/20260715120000_account_deletion.sql:270 (`anonymize_account_data`, `delete from public.checkout_sessions where customer_id = p_user_id`); the same delete is repeated by every later redefinition (20260806120000:161, 20260827110000:79, 20260919120000:88)
- Effective: yes at the pinned commit
- What is wrong: finalize_checkout_session keeps `checkout_session_id` on the payment record when it attaches the record to the new order (20260712170000_checkout_sessions_hardening.sql:362-374 sets order_id, status and provider_ref but never clears the session link). The FK from the record to the session is ON DELETE CASCADE, so deleting the session deletes the paid record. Erasure deletes the customer's sessions explicitly (and deleting the auth user does so by cascade through profiles), so the provider reference, amount and card details of every card order vanish while the order itself is kept. The function header and its comment promise the opposite: "Never alters monetary/tax/operational values" (20260715120000:304).
- Evidence: `alter table public.payment_records add column if not exists checkout_session_id uuid\n  references public.checkout_sessions(id) on delete cascade;` (160000:84-85). `delete from public.checkout_sessions where customer_id = p_user_id;` (account_deletion:270). Local reproduction with the pinned FK restored: one paid record linked to a consumed session; `delete from public.checkout_sessions where customer_id = ...` then counting that record gave before 1, after 0.
- How to reproduce or confirm: on a clone, drop `trg_checkout_sessions_drop_attempt_records`, recreate `payment_records_checkout_session_id_fkey` with `on delete cascade`, insert a consumed session and a paid record carrying both ids (session_replication_role = replica for the fixture), switch back to origin, delete the session, count the record.
- Impact: once card payments are on, every erased customer's card orders keep a paid order with no payment record: a later refund has no charge reference to act on and reconciliation loses its anchor. Online payment is off today (payment freeze, CLAUDE.md section 6), so no real row is affected yet.
- Confidence: confirmed (reproduced)
- Suggested fix: make the session link SET NULL (the order link is enough to satisfy the owner check) and stop deleting records that carry an order; keep order-less attempt records deletable.
- Live step implied: none for the audit. The repository fix is a migration apply, an owner action under section 5.
- Fixed since the pinned commit: yes. Current tree 20261023120000_payment_records_retention_and_limits.sql:178-182 (FK `on delete set null`) and :206-207 (BEFORE DELETE trigger that drops order-less attempt records); the local template shows `ON DELETE SET NULL`. Apply state in Production: unknown.

### F-DBM-04-S002 Loyalty discount is kept when the points can no longer be debited, and the order records points that were never taken

- Severity: high
- Aspect: money, concurrency, data
- Where: supabase/migrations/20260712170000_checkout_sessions_hardening.sql:103-115 (`insert_order_from_snapshot`), guard at :253-267 (`tap_begin_session_attempt`); first version 20260712160000_checkout_sessions.sql:376-388
- Effective: yes at the pinned commit for `insert_order_from_snapshot` (later redefinitions 20260821170000, 20260824130000, 20260826100000, 20260921120000 keep the clamp; the Tap attempt function was dropped by 20261004120000 but its Moyasar successor keeps the same guard shape)
- What is wrong: the order row is inserted first with the snapshot's full `loyalty_discount_amount` and `loyalty_points_redeemed` (lines 66-67, 75). Afterwards the live balance is re-read and the deduction clamped to it (`v_redeemed := least(v_redeemed, v_bal_start)`, line 105). The discount already granted is not reduced, and the order row is corrected only when the clamped figure is above zero (`if v_redeemed > 0 then ... update public.orders set loyalty_points_redeemed`, lines 110-115). With a balance of zero the order keeps 100 redeemed, writes no ledger row, and the customer paid the discounted total. The multi-spend guard only runs when an attempt is opened (lines 253-267) and only counts other live card sessions, so points spent elsewhere in the window between attempt and capture slip through.
- Evidence: `v_redeemed := least(v_redeemed, v_bal_start);` (hardening:105). Reproduction with the pinned body run as `pinned_ins`: profile balance 0, snapshot redeemed 100, discount 10.00, total 10.00 of 20.00; result order row `loyalty_discount_amount 10.00, loyalty_points_redeemed 100`, ledger rows 0, balance after 0.
- How to reproduce or confirm: create the pinned function under a scratch name from lines 27-124 of the hardening file, call it with a snapshot that redeems points against a zero balance, read the order row and loyalty_transactions.
- Impact: a customer who opens a card checkout redeeming points and then spends the same points on another order before paying gets the discount twice. Value is up to balance times 0.10 SAR per occurrence (100 points is 10.00 SAR). The order row also states points that were never debited; any refund-on-cancel that trusts `orders.loyalty_points_redeemed` would credit them (not verified here: `admin_set_order_status` is outside this package). The cash interleaving (a cash order spending the points during the card checkout) is the same hole reached from `place_order`; I did not run it.
- Confidence: confirmed for the finalize half (reproduced); likely for the cash interleaving
- Suggested fix: reserve the points at attempt time against every path that spends them, and have the post-payment step either reduce the discount or record exactly what was debited.
- Live step implied: a migration apply (owner action) and no deploy.
- Fixed since the pinned commit: yes in the repository, 20261019120000_loyalty_points_reservation.sql (header: "WRITTEN, AWAITING APPROVAL. NOT APPLIED" at the current tip). Production state: unknown.

### F-DBM-04-S003 Retried "Confirm" with the same key returns the earlier session even when the cart, branch, address or coupon changed

- Severity: high
- Aspect: correctness, money, idempotency
- Where: supabase/migrations/20260712170000_checkout_sessions_hardening.sql:164-172 (also 20260712160000_checkout_sessions.sql:434-442); carried into the effective definition 20260826110000_checkout_zero_total_idempotency.sql:90-97
- Effective: yes at the pinned commit (the same lookup is in the definition that was live at the pin)
- What is wrong: the reuse query selects on customer, key and status only and returns the row before pricing; none of the call's inputs (items, branch, order type, address, coupon, points, notes) are compared with what the session was priced on.
- Evidence: `select * into v_existing from public.checkout_sessions where customer_id = v_customer and idempotency_key = p_idempotency_key and status = 'pending_payment' and expires_at > now() ... return v_existing;` (hardening:165-170). Reproduction with the pinned body as `pinned_begin`: first call, one product; second call, same key, a different product and quantity 3; the second call returned the first session id and its total.
- How to reproduce or confirm: create `pinned_begin` from lines 130-207, call twice as an authenticated user with the same key and different carts.
- Impact: the payment step bills `checkout_sessions.total` and finalize builds the order from `snapshot`, so a customer who changes the cart (or switches pickup to delivery) under the same key pays for and receives the old order. Reachable only when online payment is enabled (off today); the key is created client-side per cart.
- Confidence: confirmed (reproduced)
- Suggested fix: store a fingerprint of every priced input on the session and reuse it only when the fingerprints match.
- Live step implied: a migration apply (owner action).
- Fixed since the pinned commit: yes, 20261020120000_checkout_session_input_match.sql (adds `input_fingerprint`) and 20261024120000_cash_order_input_match_expired_session_lookup.sql. The current Production apply state is unknown to me.

### F-DBM-04-S004 Expired card sessions stay `pending_payment` for ever, which blocks account deletion for 30 days

- Severity: medium
- Aspect: failure, state machine, data rights
- Where: supabase/migrations/20260712170000_checkout_sessions_hardening.sql:157-162 and :247-250; supabase/migrations/20260715130000_account_deletion_lock.sql:73-76; supabase/functions/account-delete-process/index.ts:136 and :27
- Effective: yes
- What is wrong: the only writers that set `status = 'expired'` are (a) `begin_checkout_session`, which runs the sweep as the first statement of a call by the same customer, and (b) `tap_begin_session_attempt` / its successor, where the `update` is immediately followed by `raise exception`, so the whole call rolls back and nothing is saved. No cron, trigger or function expires other customers' sessions. A customer who abandons a card checkout and later requests deletion can no longer run (a): the lock trigger on `checkout_sessions` refuses the insert, which aborts the call and rolls back the sweep with it. The deletion processor counts every `pending_payment` session without looking at `expires_at`, so the request waits until the 30-day escalation to manual review (index.ts:27, :121-122).
- Evidence: `update public.checkout_sessions set status = 'expired' where id = p_session_id;\n raise exception 'Checkout session expired' using errcode = 'P0001';` (hardening:248-249); `.eq('customer_id', userId).eq('status', 'pending_payment')` (account-delete-process/index.ts:136). Local test on the current chain: stale session (expired 2 hours ago), active deletion request, `begin_checkout_session` as that customer raised "Account deletion in progress." and the session was still `pending_payment` afterwards. The same call on `begin_session_attempt` (the current successor) raised "Checkout session expired" and left `pending_payment`.
- How to reproduce or confirm: as in the test above (profile, stale session, deletion request, authenticated role, call the RPC, read the status).
- Impact: erasure of any customer who ever abandoned a card checkout is delayed to the SLA limit and then needs a human, a data-rights delay with no workaround for the customer. Online payment is off today, so no live row exists.
- Confidence: confirmed (reproduced on the current chain)
- Suggested fix: expire by time in the blocker query (`expires_at > now()`), or run a scheduled sweep; do not rely on a status write that sits before a raise.
- Live step implied: an Edge Function deploy if the query changes, or a migration apply if a sweep is added.
- Fixed since the pinned commit: no. The current account-delete-process still reads `.eq('status', 'pending_payment')` at index.ts:136 and `begin_session_attempt` still updates then raises.

### F-DBM-04-S005 `finalize_checkout_session` can attach one provider charge to two sessions and mark both orders paid

- Severity: medium
- Aspect: money, concurrency
- Where: supabase/migrations/20260712170000_checkout_sessions_hardening.sql:375-382 (`insert ... on conflict (provider, provider_ref) ... do update set order_id = excluded.order_id, status = 'paid'`); first version 20260712160000_checkout_sessions.sql:633-640
- Effective: yes (finalize_checkout_session is defined only in these two files, still the current definition)
- What is wrong: the function takes `p_provider_ref` from its caller and never checks that the reference does not already belong to another order. When the session has no row for that reference and no ref-less `initiated` attempt, the fallback insert hits the unique key of an existing paid row (of another session or of an order-first attempt) and the `do update` silently re-points it to the new order. The new order is already created paid, so one charge pays two orders.
- Evidence: the `do update set order_id = excluded.order_id, status = 'paid'` clause. Local reproduction on the current chain: two pickup sessions for the same customer; a paid record for session A with reference `chg_same`; `finalize` for A, then `finalize` for B with the same reference and B's total. Result: two different orders both `paid`, exactly one payment row for that reference, now pointing at B's order while still carrying A's session id.
- How to reproduce or confirm: as above, using `pinned_begin` or any two sessions.
- Impact: the shipped callers mitigate it (moyasarVerify.ts:373-390 stamps the reference on the session's own attempt first and treats a different owner as a duplicate), so exploitation needs a caller bug or a wrong session id; the database function offers no defence if that happens. Online payment is off today.
- Confidence: confirmed (database behaviour reproduced); reachability through the Edge Functions is unlikely
- Suggested fix: refuse (or only fill a null order_id) when the existing row already has a different order or session; the `do update` branch should have no way to re-point a paid row.
- Live step implied: a migration apply and no deploy.
- Fixed since the pinned commit: no (finalize unchanged in the current tree).

### F-DBM-04-S006 `verify_account_deletion_process_secret` accepts an empty or NULL secret when the stored secret is empty

- Severity: low
- Aspect: inputs, authorization
- Where: supabase/migrations/20260716160000_account_deletion_scheduler_auth.sql:18-29
- Effective: yes
- What is wrong: both sides are wrapped in `coalesce(..., '')` before hashing, so a stored empty string equals a NULL or empty input. A missing row correctly returns false.
- Evidence: `extensions.digest(convert_to(coalesce(decrypted_secret, ''), 'UTF8'), 'sha256') = extensions.digest(convert_to(coalesce(p_secret, ''), 'UTF8'), 'sha256')`. Local test: no row, NULL and empty input both false; with a stored empty secret, NULL input true, empty input true, `'x'` false.
- How to reproduce or confirm: insert `vault.secrets (name, secret) = ('account_deletion_process_secret', '')` and call the function with NULL.
- Impact: none today. Both callers reject a missing or empty header first (account-delete-process/index.ts:46, account-delete-scheduler/handler.ts:33-34), and Vault should not hold an empty secret. It matters only if a caller check is removed or the secret is set blank by mistake.
- Confidence: confirmed (function behaviour); impact suspected only
- Suggested fix: return false when `p_secret` is null or empty or the stored secret is empty.
- Live step implied: a migration apply, and no deploy.
- Fixed since the pinned commit: no.

### F-DBM-04-S007 `register_push_device` lets any signed-in user take over or silence a device by token alone, which the later owner-scoping of `deactivate_push_device` does not close

- Severity: low
- Aspect: authorization, data
- Where: supabase/migrations/20260714090000_push_notifications.sql:155-166 (`on conflict (expo_push_token) do update set customer_id = auth.uid(), ... order_updates_enabled = excluded.order_updates_enabled`); related 20260919120000_security_audit_db_hardening.sql:144-161
- Effective: yes
- What is wrong: the second user's call reassigns the row and sets both preferences from the caller's arguments. The 2026-09-19 change makes `deactivate_push_device` owner-scoped on the argument that silencing another customer has no legitimate flow, but the reassignment path performs the same silencing: the victim's order pushes stop, and the attacker's order pushes are delivered to the victim's phone.
- Evidence: local test on the current chain. User 1 registers a token (`customer_id` user 1, updates on). User 2 registers the same token with updates and promos off: the row now has user 2 as `customer_id`, `order_updates_enabled = f`; user 1 then sees 0 rows in `push_devices`.
- How to reproduce or confirm: two authenticated users, `register_push_device` twice with one token.
- Impact: requires knowing the victim's Expo token, which the app does not show and which only admins can read (policy push_devices_admin_select, 20260714090000:60-61). The effect is a loss or misdirection of notifications, not account access.
- Confidence: confirmed (mechanism); likely low in practice because tokens are not disclosed to other customers
- Suggested fix: record the decision as accepted, or require a proof of device possession that is not the token alone.
- Live step implied: none unless the owner changes the design.
- Fixed since the pinned commit: no (register_push_device is defined only here).

### F-DBM-04-S008 A deletion request whose processor dies mid-run is retried every lease for ever

- Severity: low
- Aspect: failure, queues
- Where: supabase/migrations/20260715120000_account_deletion.sql:181-220 (`claim_due_account_deletions`), comment at :208-210; supabase/functions/account-delete-process/index.ts:160
- Effective: yes
- What is wrong: `attempt_count` is the failure budget and is only incremented by the processor on a handled error. A request whose processing kills the worker (platform time limit, out of memory) never reaches a handler, so its lease expires after 300 seconds, the claim query takes it again (`status in (... 'processing' ...)` with `locked_until <= now()`), and the count stays at zero.
- Evidence: `-- NOTE: attempt_count is intentionally NOT incremented on claim. It is a FAILURE budget (bumped only by the processor on a transient error).` and the only increment in the processor is `attempt_count: attempts + 1` at index.ts:160.
- How to reproduce or confirm: claim a request, leave it `processing` with an expired lease, claim again; the count never moves.
- Impact: a poison request is replayed every few minutes without ever reaching `failed` or `manual_review`, and the failure is not visible to an operator.
- Confidence: likely (depends on a worker crash, which I could not provoke); what would settle it is a processor timeout test.
- Suggested fix: count claims whose previous lease expired, or cap claims per request.
- Live step implied: a migration apply and no deploy.
- Fixed since the pinned commit: no.

### F-DBM-04-S009 Comments in the package describe behaviour the code does not have

- Severity: low
- Aspect: truth of comments
- Where: supabase/migrations/20260712160000_checkout_sessions.sql:80-81; supabase/migrations/20260714090000_push_notifications.sql:7-8; supabase/migrations/20260716170000_account_deletion_scheduler_runtime.sql:5-7; supabase/migrations/20260714070000_support_contact.sql:26-27
- Effective: yes (the comments are in the files as they stand; they describe no running code)
- What is wrong: (1) 160000:81 says "Exactly one of (order_id, checkout_session_id) is set" while the check at :87-88 is `order_id is not null or checkout_session_id is not null` and finalize sets both; the false belief is what let the cascade of S001 look harmless. (2) push_notifications:7-8 says promotions are "strictly OPT-IN" with default false; the product decision since 2026-08-20 is opt-out through the client default (CLAUDE.md section 7), only the column default stayed false. (3) scheduler_runtime:5-7 says the cron job is "created separately after this migration is applied"; the next migration, 20260716180000_account_deletion_scheduler_job.sql:62, schedules it itself (the Vault entries are the separate part). (4) support_contact:26-27 says arbitrary URLs "are never stored"; the column is unconstrained text, readable by anon, and only the client builds the link (admin-only writes limit the risk).
- Evidence: the quoted lines.
- How to reproduce or confirm: read the lines named.
- Impact: misleads a maintainer; item 1 contributed to a data-loss defect.
- Confidence: confirmed
- Suggested fix: correct the comments in the next migration that touches each object (history is not edited).
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DBM-04-S010 A retried zero-total checkout created a second session and a second free order (superseded)

- Severity: info
- Aspect: idempotency
- Where: supabase/migrations/20260712160000_checkout_sessions.sql:434-442 and :469-471; 20260712170000_checkout_sessions_hardening.sql:164-172 and :197-199
- Effective: no. Superseded by 20260826110000_checkout_zero_total_idempotency.sql:90-97 (reuse of a settled session) and the key carried onto the order.
- What is wrong: the reuse query required `status = 'pending_payment'` and the zero-total branch passed a null key to `insert_order_from_snapshot`, so a retry found nothing and made a second session and order.
- Evidence: the quoted lines; the later file's header states the defect.
- How to reproduce or confirm: not run; the definition is no longer effective.
- Impact: none now. It could have run while the earlier definition was live; online payment was off and the availability check raised first.
- Confidence: confirmed by reading
- Suggested fix: none.
- Live step implied: none.
- Fixed since the pinned commit: yes (before the pin).

### F-DBM-04-S011 No SQL test at the pinned commit exercises `finalize_checkout_session`, the push registration RPCs or the scheduler secret check

- Severity: medium
- Aspect: tests
- Where: supabase/tests (no file at the pin calls `finalize_checkout_session(`, `register_push_device`, `deactivate_push_device` or `verify_account_deletion_process_secret`); the TypeScript tests use `supabase/functions/_shared/__fixtures__/paymentFakes.ts`, which re-implements the RPC in JavaScript
- Effective: yes
- What is wrong: the function that turns a verified payment into an order has no database-level test, so S001, S002 and S005 were not guarded. Searches were validated on a known positive (`claim_due_account_deletions` matches in account_deletion_fencing_test.sql and account_deletion_test.sql).
- Evidence: `grep -ln "finalize_checkout_session *(" supabase/tests/*.sql` printed nothing at the pin; the same search finds four files in the current tree.
- How to reproduce or confirm: run the grep in both trees.
- Impact: a regression in the order-creating path would pass every database suite.
- Confidence: confirmed
- Suggested fix: add direct suites for finalize (idempotence, expired session, wrong amount, duplicate reference), the push RPCs and the secret check.
- Live step implied: none.
- Fixed since the pinned commit: partly. The current tree has suites that call finalize (catalog_delete_open_checkout_guard_test.sql, checkout_session_input_match_test.sql, loyalty_points_reservation_test.sql, payment_records_retention_and_limits_test.sql); I found none for the push RPCs or the secret check.

### F-DBM-04-S012 Earlier erasure matched the phone number with an exact comparison (superseded)

- Severity: info
- Aspect: data, retention
- Where: supabase/migrations/20260715120000_account_deletion.sql:277-281
- Effective: no. Superseded by 20260806120000_erasure_phone_normalization.sql.
- What is wrong: `delete from public.otp_challenges where phone_e164 = v_phone` compares the profile's stored phone string to the E.164 column; any formatting difference left the rows in place. The comment calls it "best-effort".
- Evidence: the quoted lines; the later file's header describes the mismatch.
- How to reproduce or confirm: not run; superseded.
- Impact: this definition may have run against real deletions before 2026-08-06, leaving verification-code rows and message logs for those customers. Whether any deletion ran in that window is unknown to me.
- Confidence: likely
- Suggested fix: none for the file; a one-off check of Production for orphaned rows would settle it.
- Live step implied: a read-only Production check (owner decision).
- Fixed since the pinned commit: yes (before the pin).
