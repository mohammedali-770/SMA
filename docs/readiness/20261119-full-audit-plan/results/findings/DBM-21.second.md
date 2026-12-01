# DBM-21 second read: findings

Second, independent read of package DBM-21 (four migrations, 1,016 lines), all files read from line 1 to the last on the pinned tree. Lenses: PLAN 5.1 on every line and 5.2 on every statement. Effective state was checked against the local chain database (clone of the template, dropped afterwards) and the current tree (50a2241).

Independence note: while searching for rule codes I ran two `grep -l` commands whose output listed result file names, including the first reader's DBM-21 findings and coverage files. I saw only file names, never opened or read their contents. I also ran one `ls` of the results directory with its output discarded.

Recomputed fingerprints: sha256 prefixes recorded in docs/MIGRATIONS.md rows 75-78 (d1126bcfc585, 5c607ea282a6, e0d313c89cae, 34211d128b21), line counts (142, 553, 231, 90) and byte counts (7728, 29639, 11363, 4999) all match the files on disk, and the git blob ids match ledger.tsv. The skeleton fingerprints (5a295c494ffc and the others) need the transform defined in docs/MIGRATIONS.md section 4, which I did not reproduce: unknown.

Verified claims (not findings): the watchdog body differs from the previous definition only by the R12 and R13 blocks plus one comment edit (diff run); every `insert into _det` supplies nine columns; `customer_order_state` matches its TypeScript mirror in clause order and matches the paired SQL test; the two dropped indexes are exactly the ones named, `orders_lazywait_queue_idx` has the identical definition and survives, and no `where` clause anywhere in the repository filters on `sync_status` (the search found the index's own predicate as a known positive); all three OTP functions and the table are closed to `anon` and `authenticated` on the local chain (permission denied, RLS on, no policies); money-path functions are not touched by any of the four files.

### F-DBM-21-S001 Any third party can exhaust a victim's login OTP budget and keep their login in cooldown

- Severity: medium
- Aspect: Authorization, Inputs, Concurrency and idempotency, Failure
- Where: supabase/migrations/20260831130000_otp_login_rate_limit.sql:123-147 (public.otp_reserve_send), 191-217 (public.otp_begin_send); caller supabase/functions/auth-send-sms-whatsapp/index.ts:117-139
- Effective: yes
- What is wrong: The shared budget is keyed only by phone number. A reservation is consumed for every request that reaches the hook, whoever sent it, and is released only when delivery fails. The limiter holds no notion of who is asking (no IP, device or session component), so anyone who can make Supabase Auth call the send hook for a number can use up that number's 60 second cooldown, 5 per hour and 10 per day. The real owner of the number is then refused with a 429 until the window rolls. Before this migration the login path had no limit, so this is a new availability trade-off, and neither the migration header nor docs/WHATSAPP_LOGIN.md records it (the header documents only the forced-delivery-failure residual risk).
- Evidence: 20260831130000_otp_login_rate_limit.sql:125-128 `if v_last is not null and v_last > now() - make_interval(secs => greatest(0, coalesce(p_cooldown_seconds, 60))) then return query select false, 'cooldown', null::uuid;` and :142-143 `insert into public.otp_send_reservations (phone_e164, channel, purpose) values (p_phone, 'whatsapp', p_purpose)`. Local clone as service_role: first call for one number returned `t | ok | <uuid>`, the immediate second call returned `f | cooldown`; with cooldown 0 and a limit of 2, the third call returned `f | hourly_limit`. The function cannot tell the two callers apart. auth-send-sms-whatsapp/index.ts:117 passes only `p_phone`, `p_purpose` and limits.
- How to reproduce or confirm: Local only: create a clone of the chain template, then as service_role call `select * from public.otp_reserve_send('<e164>','auth_login',60,5,10)` twice in a row, and eleven times spread over a day for the daily cap. Whether an unauthenticated client can trigger the hook for another person's number depends on the Supabase Auth OTP endpoint and the project's sign-up setting, which is dashboard state: unknown from the repository.
- Impact: A targeted customer (or staff member) who logs in with WhatsApp OTP can be locked out for up to a day by repeated requests costing the attacker one request per minute; the victim also receives the unsolicited codes. Supabase Auth's own per-project SMS limit, if enabled, caps the attacker's rate but does not stop a single-victim attack. Availability only; no data or money exposure.
- Confidence: likely. The server behaviour is confirmed locally; what would settle the exposure is a read of the Auth project settings (rate limits, sign-up enabled) and an end-to-end test against a staging project.
- Suggested fix: Direction only: add a second, independent per-IP and per-device budget that is charged to the requester and does not consume the number's allowance, or count only sends that were delivered to a number the requester has proven control of; document the trade-off in docs/WHATSAPP_LOGIN.md.
- Live step implied: A new migration (owner-approved apply) and, if the hook passes new arguments, an `auth-send-sms-whatsapp` deploy.
- Fixed since the pinned commit: no. `otp_reserve_send` is unchanged in the current tree (no later migration redefines it, and supabase/functions/auth-send-sms-whatsapp/index.ts is byte-identical).

### F-DBM-21-S002 The reservation ledger kept phone numbers indefinitely for numbers that never came back, and its header says no cron is needed

- Severity: low
- Aspect: Data (retention), Truth of comments
- Where: supabase/migrations/20260831130000_otp_login_rate_limit.sql:117-121 and 191-192 (purge), 118-119 (comment); table public.otp_send_reservations :73-79
- Effective: no
- What is wrong: The only deletion of old reservation rows is the "opportunistic purge" inside the two reserving functions, and it is restricted to the phone currently asking (`where phone_e164 = p_phone`). A number that requested a code once and never again keeps its row for ever. The comment states it is "a few rows and needs no cron", which is false for such numbers. The table holds customer phone numbers and the migration's own comment calls any read of it sensitive.
- Evidence: 20260831130000_otp_login_rate_limit.sql:120-121 `delete from public.otp_send_reservations where phone_e164 = p_phone and created_at < now() - interval '2 days';` and :118-119 `Bounded to this phone, so it is a few rows and needs no cron.` The later file 20260911120000_otp_retention_sweep.sql:35-41 states the defect in its own words (`a number that requested a code once and never came back kept its row forever`) and :86-87 deletes `where created_at < now() - interval '2 days'` for every phone.
- How to reproduce or confirm: On a clone, apply only the file under audit, reserve once for a number, advance the clock or backdate the row by three days, and observe that no other call removes it; then run `public.purge_expired_otp_records()` from the sweep migration and observe the removal.
- Impact: Between this file's apply (2026-09-01) and the sweep's apply, reservation rows for one-time numbers outlived the two-day window the code itself treats as the maximum useful age. Retention only; no security impact. In the final chain state the sweep closes it, hence Effective: no.
- Confidence: confirmed (the sweep file's own text and the code both say so).
- Suggested fix: None needed for the final state; for future ledgers, ship the global sweep in the same migration as the table.
- Live step implied: None.
- Fixed since the pinned commit: no, already resolved inside the pinned tree by supabase/migrations/20260911120000_otp_retention_sweep.sql:86-87 and unchanged in the current tree.

### F-DBM-21-S003 Three header statements in applied files are false or misleading

- Severity: low
- Aspect: Truth of comments and names
- Where: supabase/migrations/20260831130000_otp_login_rate_limit.sql:69-71; supabase/migrations/20260831120000_watchdog_cash_order_coverage.sql:3-8; supabase/migrations/20260828090000_customer_order_state_inflight.sql:24-25 and 105-112
- Effective: no (comments only, the SQL is unaffected)
- What is wrong: (a) The OTP header says the apply "implies TWO function deploys - auth-send-sms-whatsapp and whatsapp-send-otp". It implies one: the redefined function keeps its signature, so the already deployed verification sender binds to the new body. docs/MIGRATIONS.md row 77 records the correction and says the file was left byte-identical. (b) The watchdog header says "63 of 65 orders are payment_method='cash', therefore payment_status='pending'". The ledger row 76 records the correct split: 63 are `payment_status='pending'`, 61 are `payment_method='cash'`, and both paid orders are cash-method comped orders, so the "therefore" does not hold. (c) The customer-state header refers to "Clause (6)" and to "(1)" and "(2)" for its two corrections, using the numbering of the superseded body, while the new body numbers its clauses differently (the new clause (6) is the in-flight test alone and the removed arm no longer exists, so "clause (6) carried a second arm" cannot be matched against the file). A reader following the header cannot locate the clause it describes.
- Evidence: 20260831130000_otp_login_rate_limit.sql:69-70 `APPLYING THIS IS A §5 OWNER ACTION, and it now implies TWO function deploys`; 20260831120000_watchdog_cash_order_coverage.sql:3-7 `Measured live 2026-08-31: 63 of 65 orders are payment_method='cash', therefore payment_status='pending'`; 20260828090000_customer_order_state_inflight.sql:24 `(2) THE STALE AUTO-RETRY ARM. Clause (6) carried a second arm` against :105 `-- (6) A send that is STILL IN FLIGHT`. docs/MIGRATIONS.md rows 76 and 77 record (a) and (b) as known inaccuracies.
- How to reproduce or confirm: Read the quoted lines; compare with docs/MIGRATIONS.md rows 76-77 and with the old body at 20260724120000_order_confirmation_state_machine.sql:269-284 for (c).
- Impact: An operator reading only the migration could plan an unnecessary production deploy (a) or misread which population the cash gap covers (b). The rules themselves key on `payment_status is distinct from 'paid'`, so behaviour is unaffected.
- Confidence: confirmed.
- Suggested fix: Leave applied files byte-identical (their fingerprints are evidence); keep the corrections in the ledger and docs, and add a one-line pointer in docs/ORDER_INTEGRITY_WATCHDOG.md if not already present.
- Live step implied: None.
- Fixed since the pinned commit: no. The three files are byte-identical in the current tree.

### F-DBM-21-S004 Orders that are paid but have no paid_at fall between R1 and the unpaid twins R12 and R13

- Severity: low
- Aspect: Correctness, Failure, Tests
- Where: supabase/migrations/20260831120000_watchdog_cash_order_coverage.sql:177-179 (R1 `paid_at is not null`), 398-402 (R12), 421-422 (R13); function public.order_integrity_watchdog
- Effective: yes (the structure is the same in the final definition: supabase/migrations/20261016120000_refund_retry_backoff.sql:577, 797 and 820)
- What is wrong: R1 requires `payment_status = 'paid'` and `paid_at is not null`; R12 and R13 require `payment_status is distinct from 'paid'`. The header argues this makes the pairs disjoint, which is true, but they are also not exhaustive: a row with `payment_status = 'paid'` and `paid_at is null` in state `syncing` or `blocked` matches neither R1 nor R12 (R10 covers only pending and failed, R7 covers dead_letter without needing paid_at). Nothing in the schema forces `paid_at` to be set when an order is marked paid: the local chain has no constraint on `orders` mentioning paid.
- Evidence: 20260831120000_watchdog_cash_order_coverage.sql:177-178 `where o.payment_status = 'paid' and o.status <> 'cancelled' and o.paid_at is not null and o.paid_at < now() - interval '5 minutes'`; :398 `where o.payment_status is distinct from 'paid' and o.status <> 'cancelled'`. `select conname ... from pg_constraint where conrelid='public.orders'::regclass and pg_get_constraintdef(oid) ilike '%paid%'` returned no rows on the clone. The original writer at 20260707121300_payments_and_sync.sql:116 sets `payment_status = 'paid'` without `paid_at`; every later writer I found (20260709140000_payment_methods.sql:422, 20260827120000_lazywait_delivery_sync.sql:246, 20261003120000_moyasar_only_payments.sql:2217, 20261018120000_refund_cancelled_paid_orders.sql:397) sets `paid_at`. supabase/tests/order_integrity_watchdog_test.sql seeds no paid order without a paid_at.
- How to reproduce or confirm: On a clone insert an order with `payment_status='paid'`, `paid_at` null, `lazywait_sync_state='syncing'`, created 20 minutes ago, run `select public.order_integrity_watchdog()` and list incidents for it: expected none. I did not run this end to end; I confirmed the predicates by reading and the constraint absence by query.
- Impact: Latent. No current writer produces the shape, so today it affects no order; a future or manual write (a support script, an admin tool) that marks an order paid without a timestamp would leave a stuck kitchen order unalarmed.
- Confidence: suspected; what would settle it is either a reachable writer of the shape or a decision to enforce the pairing with a CHECK constraint.
- Suggested fix: Direction only: make R1 key on `paid_at` coalesced with `updated_at`, or add a CHECK that paid implies a timestamp, and add the seed to the watchdog suite.
- Live step implied: A migration (owner-approved apply); no deploy.
- Fixed since the pinned commit: no. The same predicates are present at supabase/migrations/20261016120000_refund_retry_backoff.sql:577, 797 and 820 in the current tree.

### F-DBM-21-S005 A stuck unpaid order in pending or failed state is still only a warning

- Severity: low
- Aspect: Failure (visibility), Money and time
- Where: supabase/migrations/20260831120000_watchdog_cash_order_coverage.sql:329-344 (R10), 370-377 (the file's scope note); final definition supabase/migrations/20261016120000_refund_retry_backoff.sql:729-732
- Effective: yes
- What is wrong: The file closes the critical-severity gap for `syncing`, `blocked` and `dead_letter` unpaid orders but deliberately leaves unpaid `pending` and `failed` orders at R10's warning severity, deferring it as a "severity POLICY question". For an unpaid order the kitchen never receives, the customer outcome is the same as for a paid one, and the cash population is nearly all real orders. R10 fires only 10 minutes after the retry is due, and a warning reaches the alert outbox only after persisting 15 minutes, so the first alert candidate comes about 25 minutes after the order was due, against two detections (about two scans) for the critical rules. Under the manual-resend-only policy a `failed` order is inert until the customer acts, so waiting on the "retry" is not a recovery path.
- Evidence: 20260831120000_watchdog_cash_order_coverage.sql:333 `'OVERDUE_SYNC_RETRY:'||o.id, 'OVERDUE_SYNC_RETRY', 'warning'`; :340-341 `and (o.sync_next_attempt_at is null or o.sync_next_attempt_at <= now()) and coalesce(o.sync_next_attempt_at, o.updated_at) < now() - interval '10 minutes'`; :505-506 `(i.severity = 'critical' and i.consecutive_detection_count >= 2) or (i.severity = 'warning' and now() - i.first_detected_at >= interval '15 minutes')`; :374-377 the scope note leaving it to the owner.
- How to reproduce or confirm: Read the quoted lines. Detection timing is arithmetic from those predicates; I did not measure it live.
- Impact: Slower alerting for the commonest failure shape (a cash order stuck in pending or failed). The file records this as a deliberate deferral, so this is an open owner decision rather than a defect in the file.
- Confidence: confirmed that the behaviour exists; whether it matters depends on how the outbox is consumed, which is outside the package.
- Suggested fix: Owner decision on severity or threshold for unpaid pending and failed orders; if raised, add an R10 twin scoped to unpaid orders rather than changing R10.
- Live step implied: A migration if changed.
- Fixed since the pinned commit: no. R10 is still `warning` in the current tree at supabase/migrations/20261016120000_refund_retry_backoff.sql:732.

### F-DBM-21-S006 otp_begin_send now shares its budget across channels, and the reservation channel column is write-only

- Severity: info
- Aspect: Correctness, Dead and duplicate code, Truth of comments
- Where: supabase/migrations/20260831130000_otp_login_rate_limit.sql:166-169 and 194-211 (windows), 142-143 and 216-217 (channel column); previous body supabase/migrations/20260710140000_whatsapp_otp.sql:162-179
- Effective: yes
- What is wrong: The header says `otp_begin_send` has the "same behaviour for its caller". The previous body counted `where phone_e164 = p_phone and channel = p_channel`; the new body counts reservations for the phone regardless of channel, and `otp_reserve_send` hard-codes `'whatsapp'`. No reader of `otp_send_reservations.channel` exists, so the column is write-only. Today every caller passes the value `whatsapp` (supabase/functions/_shared/whatsappSend.ts passes it as a literal), so there is no visible change; if the SMS fallback in the integration settings is ever enabled, an SMS challenge would share the cooldown and caps with WhatsApp sends.
- Evidence: 20260710140000_whatsapp_otp.sql:163-164 `select max(created_at) into v_last from public.otp_challenges where phone_e164 = p_phone and channel = p_channel;` against 20260831130000_otp_login_rate_limit.sql:194-195 `select max(created_at) into v_last from public.otp_send_reservations where phone_e164 = p_phone;`.
- How to reproduce or confirm: Read the two quoted statements; grep the migrations and functions for reads of `otp_send_reservations.channel` (none found; the search term was validated on the table name, which it finds).
- Impact: None today.
- Confidence: confirmed.
- Suggested fix: State the cross-channel intent in the header, or filter on channel; drop the column or use it.
- Live step implied: None.
- Fixed since the pinned commit: no, unchanged.

### F-DBM-21-S007 customer_order_state keeps a parameter nothing reads and the old "reads now()" justification for STABLE

- Severity: info
- Aspect: Dead and duplicate code, Truth of comments
- Where: supabase/migrations/20260828090000_customer_order_state_inflight.sql:62 (p_next_attempt_at), 69 (stable); apps/mobile/src/features/orders/orderConfirmation.ts:49 and 215
- Effective: yes
- What is wrong: After the stale arm is removed, `p_next_attempt_at` is no longer referenced in the body, and nothing in the body calls `now()`, which was the stated reason the function was `stable` (the 20260724120000 header says "STABLE (reads now() for the retry window)"). The parameter is kept so `create or replace` does not create an overload, which is correct, but the file's header does not say that the parameter is now dead, and the TypeScript mirror still carries and passes `nextAttemptAt`.
- Evidence: 20260828090000_customer_order_state_inflight.sql:55-66 parameter list; the body (lines 72-136) contains no reference to `p_next_attempt_at` or `now()`. Local clone: `customer_order_state('pickup','cash','pending','failed',null,null, now()+interval '1m', null,0,'none')` returned `unpaid_branch_failed_retry_available`, the same as with a null time.
- How to reproduce or confirm: `grep -n "p_next_attempt_at\|now()"` over lines 72-136 returns nothing.
- Impact: None; a maintainer may think the argument still matters.
- Confidence: confirmed.
- Suggested fix: A comment that the argument is retained only for signature stability.
- Live step implied: None.
- Fixed since the pinned commit: no.

### F-DBM-21-S008 Per-phone advisory lock keys share a 32-bit space with the watchdog's fixed lock key

- Severity: info
- Aspect: Concurrency and idempotency, Truth of comments
- Where: supabase/migrations/20260831130000_otp_login_rate_limit.sql:32-33, 115 and 189; watchdog constant at supabase/migrations/20260831120000_watchdog_cash_order_coverage.sql:57
- Effective: yes
- What is wrong: The header says the lock "serialises callers for the SAME number only. Two different customers never contend." The key is `hashtext(p_phone)::bigint`, a 32-bit value, so two different numbers can share a key and will then serialise. The same integer range holds the watchdog's constant key, which is a nine-digit value inside the int32 range, and the later migrations 20261013120000 and 20261016120000 take that key with a blocking `pg_advisory_xact_lock`. A phone whose hash equals it would make the OTP call and the watchdog block each other for the length of one short transaction. The probability for an organic number is about one in four billion, and Saudi mobile numbers form a small candidate set, so this is not practically attackable.
- Evidence: 20260831130000_otp_login_rate_limit.sql:115 `perform pg_advisory_xact_lock(hashtext(p_phone)::bigint);`; 20260831120000_watchdog_cash_order_coverage.sql:57 `c_lock_key constant bigint := ...` (value in source) used with `pg_try_advisory_xact_lock` at :77. `grep -n "pg_advisory" supabase/migrations/*.sql` lists the blocking uses.
- How to reproduce or confirm: Compute `select hashtext(x)` for candidate strings; not pursued.
- Impact: Negligible: a few milliseconds of extra wait in a collision, or one skipped watchdog tick recorded as overlap_skipped.
- Confidence: confirmed as to the design; the practical risk is negligible.
- Suggested fix: Use the two-argument form of the advisory lock with a namespace constant.
- Live step implied: None.
- Fixed since the pinned commit: no.
