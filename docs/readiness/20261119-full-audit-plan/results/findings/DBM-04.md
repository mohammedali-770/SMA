# DBM-04 findings

Package: nine migrations, `20260712160000_checkout_sessions` to
`20260716170000_account_deletion_scheduler_runtime`. Every file was read in
full, line 1 to the last, from the pinned working copy. Executed on one local
database, `audit_dbm_04_1` (a clone of `sma_chain_template`, the whole chain),
which was dropped afterwards. To run the superseded definitions as they were
written, this package's `compute_order_snapshot`,
`insert_order_from_snapshot` (both versions) and the first
`finalize_checkout_session` were loaded into the clone under renamed copies
(`cos_dbm04`, `iofs_dbm04`, `iofs_dbm04_5`, `fin0712_dbm04`); bodies extracted
from the files by line range with only the function name substituted.

Two high findings: F-DBM-04-001 (account erasure deletes the payment records
of card-paid orders) and F-DBM-04-002 (a loyalty discount is kept when the
points behind it are no longer there). Both were reproduced on the effective
chain.

Money-path worked orders (pickup, delivery, coupon plus loyalty) for this
package's `compute_order_snapshot` and `insert_order_from_snapshot` are in
`results/notes/schema-state/DBM-04.md` under "Worked orders". All matched the
hand arithmetic. These versions predate comp members, so the comp leg of the
third order is not applicable to them.

### F-DBM-04-001 Erasing a customer deletes the paid payment records of their card orders

- Severity: high
- Aspect: data, money, failure (financial record retention)
- Where: supabase/migrations/20260712160000_checkout_sessions.sql:84-85 (`payment_records.checkout_session_id ... references public.checkout_sessions(id) on delete cascade`) and :30 (`checkout_sessions.customer_id ... on delete cascade`); supabase/migrations/20260715120000_account_deletion.sql:270 (`delete from public.checkout_sessions where customer_id = p_user_id;` in `public.anonymize_account_data`); the effective `anonymize_account_data` (supabase/migrations/20260919120000_security_audit_db_hardening.sql) still deletes checkout_sessions
- Effective: yes (effective FK read on the chain clone: `payment_records_checkout_session_id_fkey ... ON DELETE CASCADE`; effective `anonymize_account_data` body line 57: `delete from public.checkout_sessions where customer_id = p_user_id;`)
- What is wrong: `finalize_checkout_session` attaches the paid payment record to BOTH the order and its checkout session (20260712170000:362-381). When the customer's account is erased, `anonymize_account_data` deletes all their checkout sessions, and the FK cascade deletes every payment record that carries one of those session ids, including the `paid` record of every retained card order. Deleting the Auth user would do the same through `profiles -> checkout_sessions -> payment_records`, even without the explicit delete. The file's own header promises the opposite: "completed orders + their items, amounts, tax, order numbers and operational refs are RETAINED" (20260715120000:10-12) and "Never alters monetary/tax/operational values" (:304).
- Evidence: local run on the chain clone: profile + pickup session (total 50.00) + `initiated` Moyasar record; `finalize_checkout_session(sid,'moyasar','pay_abc123',50.00,'SAR')` created SM-2026-000001 `paid`; `payment_records` before = 1 row `paid:pay_abc123:order linked`; `select public.anonymize_account_data(<user>)` returned `"checkout_sessions_deleted": 1`; `payment_records` after = 0 rows; the order is still `paid:50.00`. A refund opened later reads its charge reference from that record (effective `open_order_refund_record`: `select * into v_pay from public.payment_records where order_id = new.id and status = 'paid'` ... `v_pay.provider_ref`), so it would carry a null `charge_ref` and `payment-refund` finalizes it as `missing_charge_reference` (supabase/functions/payment-refund/index.ts:145-151). No suite asserts retention: `grep -ln payment_records supabase/tests/account_deletion*.sql supabase/tests/erasure*.sql` returns nothing (the same grep over `supabase/tests/*.sql` finds `checkout_session_address_fk_test.sql`, so the term is a known positive).
- How to reproduce or confirm: clone `sma_chain_template`; insert an `auth.users` row, a branch, a category and a product; insert a checkout session from `compute_order_snapshot` and an `initiated` payment record; call `finalize_checkout_session`; count `payment_records`; call `anonymize_account_data`; count again.
- Impact: every customer who paid by card and later deletes their account loses the database record of that payment: provider reference, amount, currency, card scheme and last four, raw provider payload and mode. Reconciliation against Moyasar settlements, any later refund or dispute on those orders, and the webhook lookup by provider reference all lose their anchor. The provider keeps its own copy, so the data is recoverable from Moyasar but not from this database. Reachable whenever card payments are enabled; live state of that switch not verified here.
- Confidence: confirmed (executed locally on the effective chain).
- Suggested fix: make `payment_records.checkout_session_id` `on delete set null` (the `payment_records_owner_ck` check still holds for records that have an `order_id`), and either keep consumed sessions during erasure or delete only sessions that never produced an order.
- Live step implied: a migration apply; no deploy.

### F-DBM-04-002 insert_order_from_snapshot keeps the loyalty discount when it cannot deduct the points

- Severity: high
- Aspect: money, concurrency, truth of comments
- Where: supabase/migrations/20260712160000_checkout_sessions.sql:373-388 (`public.insert_order_from_snapshot`); supabase/migrations/20260712170000_checkout_sessions_hardening.sql:103-115 (same function, six arguments); effective definition supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql
- Effective: yes (effective body read on the clone, lines 75-76: `select coalesce(loyalty_points, 0) into v_bal_start ... for update;` / `v_redeemed := least(v_redeemed, v_bal_start);`)
- What is wrong: the order is inserted first with the snapshot's `loyalty_discount_amount` and `total`. Only afterwards is the redemption clamped to the live balance. When the balance has fallen since checkout, fewer points (possibly none) are deducted, but the discount, the total charged and the order's `loyalty_points_redeemed` keep the snapshot's figures. The comment calls the clamp a safety ("so a balance spent elsewhere between checkout and payment can never drive it negative", 20260712160000:373-375); it is in fact the point where the shortfall becomes a free discount. The only cross-path guard, the attempt-time check in `begin_session_attempt`, counts other card sessions but not cash orders, and `place_order` does not count points reserved by open card sessions.
- Evidence: local run on the effective chain. Customer balance 150, loyalty on, 0.10 SAR per point. `begin_checkout_session(... pickup, 2 x 25.00, p_loyalty_points 150 ...)` gave total 35.00, `loyalty_discount_amount` 15.00, redeemed 150. `begin_session_attempt` passed (balance 150 covers 150). The same customer then called `place_order(... 150 points ..., 'cash')`: total 35.00, discount 15.00, balance 0. `finalize_checkout_session(<session>, 'moyasar', 'pay_leak1', 35.00, 'SAR')` then created the card order. Stored rows: `SM-2026-000003|cash|35.00|15.00|150` and `SM-2026-000004|online|35.00|15.00|150`; final balance 0; ledger `redeem -150` once (plus two `earn_pending 35`). 150 points bought 30.00 SAR of discount, and the second order records a redemption with no ledger row. No suite exercises the clamp branch (`grep -rn "spent elsewhere\|least(v_redeemed" supabase/tests/` finds nothing; the term `clamp` finds `admin_lazywait_sync_monitor_test.sql:12`, so grep works there).
- How to reproduce or confirm: as above on a clone of the template, with `app_settings.online_payment_enabled = true`, using `set_config('test.auth_uid', <user>, false)` to act as the customer.
- Impact: a customer can spend one points balance twice, once in cash and once by card, inside one card session's lifetime: the second order is discounted for points it never takes. The loss per cycle equals the points balance's value. Needs card payments and loyalty enabled. Reports that sum `orders.loyalty_points_redeemed` overstate redemptions against the ledger.
- Confidence: confirmed (executed locally on the effective chain).
- Suggested fix: decide at finalize, under the profile lock, before inserting the order: either reserve points at session start (a ledger hold `place_order` respects), or, when the live balance no longer covers the redemption, record the shortfall and do not treat the snapshot as settled (for example route it to manual review), rather than clamping silently.
- Live step implied: a migration apply; possibly an Edge Function change if finalize must refuse.

### F-DBM-04-003 Account erasure does not wait for an expired session whose payment can still be captured

- Severity: medium
- Aspect: failure, money, state machines
- Where: supabase/migrations/20260712170000_checkout_sessions_hardening.sql:340-346 (`finalize_checkout_session` accepts `status in ('pending_payment','expired')`); supabase/migrations/20260715120000_account_deletion.sql:270 (sessions deleted regardless of status); supabase/functions/account-delete-process/index.ts:114-115 (blocker counts only `status = 'pending_payment'`)
- Effective: yes (`finalize_checkout_session` effective body is byte-identical to the hardening file apart from the `$$` delimiter whitespace; diff run on the clone)
- What is wrong: the hardening migration made `expired` an in-flight state on purpose: "the Tap charge window can outlive the 30-minute session ... a captured payment must NEVER be refused". `begin_checkout_session` expires the customer's stale sessions on every call (hardening:160-162) and `payment-initiate` expires unpayable ones (supabase/functions/payment-initiate/index.ts:411-415, whose comment repeats that finalize accepts an expired session). The deletion processor treats only `pending_payment` as a financial blocker, so an expired session with an open invoice is deleted, its `initiated` record goes with it (F-DBM-04-001's cascade), and a capture that arrives afterwards finds no session.
- Evidence: the quoted lines; effective `begin_session_attempt` lets an attempt's own expiry outlive the session (attempt expiry clamped to 5..60 minutes against a 30-minute session, 20260712170000:238 and the effective body). `finalize_checkout_session` raises `Checkout session % not found` (hardening:333) when the row is gone.
- How to reproduce or confirm: on a clone, create a session and an `initiated` record, set the session `expired`, call `anonymize_account_data`, then `finalize_checkout_session` for that session: expect `Checkout session ... not found`. Not run end to end, because it also needs the Edge Function's webhook path to see what the customer is told.
- Impact: a customer who requests deletion while an abandoned card payment is still open, and then completes it, is charged with no order and no payment record. Rare timing, but the money is taken.
- Confidence: likely (each step read and the cascade executed; the full sequence was not run).
- Suggested fix: count unconsumed sessions that still have an `initiated` payment record (or whose attempt has not expired) as a financial blocker, not just `pending_payment`.
- Live step implied: an Edge Function deploy (`account-delete-process`) and/or a migration apply.

### F-DBM-04-004 Comped customers' orders bypass the account-deletion lock

- Severity: low
- Aspect: authorization, state machines
- Where: supabase/migrations/20260715130000_account_deletion_lock.sql:53-57 (`public.enforce_account_deletion_lock`: `if NEW.payment_status = 'paid' then return NEW;`)
- Effective: yes (only definition; effective `place_order` inserts `(case when v_is_comp then 'paid' else 'pending' end)`)
- What is wrong: the exemption assumes a `paid` insert can only come from finalizing a checkout begun before the deletion request (comment lines 11-16). Since the comp-members work, `place_order` inserts every comped order as `paid`, so a comped customer with an active deletion request can still place orders, and each one becomes an active order that holds the deletion processor in `waiting_for_active_order`.
- Evidence: local run: comp member with a `queued` deletion request, `place_order(... 'cash')` returned `comped|paid|0.00`; a non-comped customer with the same request got `ERROR: Account deletion in progress.` from `enforce_account_deletion_lock() line 14`.
- How to reproduce or confirm: as above on a clone.
- Impact: the lock the file documents as "trusted database-layer enforcement" has a hole for comped accounts. Small population, no money moves (the orders are free by design).
- Confidence: confirmed (executed locally).
- Suggested fix: exempt by origin rather than by payment status, for example by checking `has_active_account_deletion` inside `place_order` before inserting, or by passing a marker from `insert_order_from_snapshot`.
- Live step implied: a migration apply.

### F-DBM-04-005 finalize_checkout_session moves another order's payment record onto the new order on a provider_ref collision

- Severity: low
- Aspect: money, correctness, authorization (service-role caller trust)
- Where: supabase/migrations/20260712170000_checkout_sessions_hardening.sql:375-382 (`on conflict (provider, provider_ref) where provider_ref is not null do update set order_id = excluded.order_id, status = 'paid'`); same clause in 20260712160000:633-640
- Effective: yes
- What is wrong: when no record of this session matches, the insert's conflict branch takes over any existing record with the same provider reference, whatever order or session it belonged to. `p_currency` is also never checked against the session's currency; only the amount is (hardening:348).
- Evidence: local run: a `paid` record with `provider_ref 'pay_dup'` on order SM-2026-000003; `finalize_checkout_session(<new session>, 'moyasar', 'pay_dup', 25.00, 'USD')` created SM-2026-000006; afterwards the only `pay_dup` record points at SM-2026-000006 and SM-2026-000003 has none. The call with `'USD'` was accepted.
- How to reproduce or confirm: as above on a clone.
- Impact: a caller bug that reuses a reference would silently re-home a paid record. The only caller, `supabase/functions/_shared/moyasarVerify.ts` (finalize at :392), stamps and checks the reference first, so this is a convention in the Edge Function rather than a property of the RPC (§3.2). Same class as F-DBM-01-002.
- Confidence: confirmed (executed locally); reachability through the current caller not established.
- Suggested fix: refuse when the conflicting record has a different `order_id` or `checkout_session_id`, and compare `p_currency` with the session's.
- Live step implied: a migration apply.

### F-DBM-04-006 register_push_device lets any signed-in caller take over a device row by presenting its token

- Severity: low
- Aspect: authorization, data
- Where: supabase/migrations/20260714090000_push_notifications.sql:155-166 (`public.register_push_device`, `on conflict (expo_push_token) do update set customer_id = auth.uid(), ... promos_enabled = excluded.promos_enabled`)
- Effective: yes (only definition; effective body line 28 `customer_id = auth.uid(),   -- device changed hands → reassign`)
- What is wrong: by design, presenting a token reassigns the row and overwrites both preferences. Possession of the token is treated as possession of the device, but the token is a string the app logs or sends elsewhere could expose. Anyone holding another customer's token can redirect that device's row to their own account, which stops the victim's order pushes to that device and replaces their offers choice.
- Evidence: the quoted lines; the comment at :113-121 states the possession model.
- How to reproduce or confirm: on a clone, register a token as user A, then call the RPC as user B with the same token; the row's `customer_id` becomes B.
- Impact: a nuisance or denial of order updates for one device, not data disclosure (pushes go to the physical device, which the attacker does not hold). Needs the token.
- Confidence: likely (read; the reassignment is the intended path).
- Suggested fix: none required if the model is accepted; record the assumption that Expo tokens are never logged or exposed in client-visible places.
- Live step implied: none.

### F-DBM-04-007 deactivate_push_device in this file was not owner-scoped

- Severity: low
- Aspect: authorization
- Where: supabase/migrations/20260714090000_push_notifications.sql:172-188 (`public.deactivate_push_device`)
- Effective: no (redefined by supabase/migrations/20260919120000_security_audit_db_hardening.sql; effective body adds `and customer_id = auth.uid()`, read on the clone)
- What is wrong: `update public.push_devices set is_active = false where expo_push_token = trim(p_token)`: any authenticated caller with a token could silence any customer's device.
- Evidence: the quoted line 184-186; effective body read on the chain clone.
- How to reproduce or confirm: read both definitions.
- Impact: as in F-DBM-04-006, for the period this body was live.
- Confidence: confirmed (read; superseded).
- Suggested fix: none; already fixed.
- Live step implied: none.

### F-DBM-04-008 First finalize_checkout_session and begin_checkout_session could charge a customer and never create the order

- Severity: low
- Aspect: failure, money, concurrency
- Where: supabase/migrations/20260712160000_checkout_sessions.sql:625-640 (`finalize_checkout_session` update with no status filter) and :434-464 (`begin_checkout_session` with the partial unique index at :59-61)
- Effective: no (both replaced the same day by 20260712170000_checkout_sessions_hardening.sql, whose header items 1 and 2 describe exactly these defects)
- What is wrong: (a) the payment-record update matched every ref-less record of the session, so an old failed attempt plus the live one both received the provider reference and violated `(provider, provider_ref)` uniqueness, rolling back the order after the capture, on every retry; (b) a retried Confirm after 30 minutes with the same idempotency key collided with the stale `pending_payment` row in `checkout_sessions_idem_idx`.
- Evidence: local run of the renamed original (`fin0712_dbm04`) on a session with a `failed` and an `initiated` ref-less Tap record: `ERROR: duplicate key value violates unique constraint "payment_records_provider_ref_idx" ... Key (provider, provider_ref)=(tap, chg_A)`; no order created. The effective (hardened) function on an identical second session created SM-2026-000008 and left records `failed:-` and `paid:chg_B`.
- How to reproduce or confirm: as above on a clone.
- Impact: none today. Whether this body ever ran in Production is not recorded here (unknown).
- Confidence: confirmed (executed locally).
- Suggested fix: none; already fixed.
- Live step implied: none.

### F-DBM-04-009 Status writes made just before a RAISE are rolled back (session never marked expired)

- Severity: low
- Aspect: correctness, failure, truth of comments
- Where: supabase/migrations/20260712160000_checkout_sessions.sql:520-523 and supabase/migrations/20260712170000_checkout_sessions_hardening.sql:247-250 (`public.tap_begin_session_attempt`: `update public.checkout_sessions set status = 'expired' ...; raise exception 'Checkout session expired'`)
- Effective: no for `tap_begin_session_attempt` (dropped by 20261004120000_drop_tap_payment_rpcs.sql); the same pattern is effective in `begin_session_attempt` (effective body lines 21-23)
- What is wrong: the raise aborts the statement, so the `expired` status is never stored. The session stays `pending_payment` until something else expires it.
- Evidence: local run on the effective `begin_session_attempt` with a session whose `expires_at` is past: `ERROR: Checkout session expired ... line 23 at RAISE`; the session's status afterwards was `pending_payment`.
- How to reproduce or confirm: as above on a clone.
- Impact: small: the stale session keeps counting as `pending_payment`, so it blocks account deletion as a "financial" blocker until `begin_checkout_session` next runs for that customer, and it is still counted by the loyalty reservation query only while `expires_at > now()` (so not there).
- Confidence: confirmed (executed locally).
- Suggested fix: return an error result instead of raising, or expire in a separate path.
- Live step implied: a migration apply if changed.

### F-DBM-04-010 claim_due_account_deletions never spends the attempt budget on a claim, so a run that dies mid-request is retried for ever

- Severity: low
- Aspect: queues, failure
- Where: supabase/migrations/20260715120000_account_deletion.sql:181-220 (`public.claim_due_account_deletions`, comment at :208-210)
- Effective: yes (only definition)
- What is wrong: `attempt_count` is bumped only by the processor when it catches an error. A request whose processing kills the run (timeout, crash) is reclaimed after each lease expiry with the same count, so `MAX_AUTO_ATTEMPTS` (supabase/functions/_shared/accountDeletion.ts) never moves it to `manual_review`. The SLA escalation in `account-delete-process/index.ts:120-123` applies only on the blocker path.
- Evidence: the quoted lines; `status in ('queued','retry_scheduled','processing',...)` with `locked_until <= now()` at :198-203.
- How to reproduce or confirm: on a clone, claim a request, let its lease lapse without a transition, claim again: `attempt_count` is unchanged.
- Impact: a poison request is retried every cron tick without surfacing; the customer's erasure never completes and nobody is alerted by this path.
- Confidence: likely (read; not executed).
- Suggested fix: count claims of a `processing` row whose lease expired as an attempt, or record a separate reclaim counter with a cap.
- Live step implied: a migration apply.

### F-DBM-04-011 verify_account_deletion_process_secret accepts an empty candidate when the stored secret is empty

- Severity: info
- Aspect: authorization, inputs
- Where: supabase/migrations/20260716160000_account_deletion_scheduler_auth.sql:18-29 (`coalesce(decrypted_secret, '')` compared with `coalesce(p_secret, '')`)
- Effective: yes (only definition)
- What is wrong: if the Vault secret were created with an empty value, an empty or null candidate would match. The caller refuses an empty header first (`if (!candidate) return false;`, supabase/functions/account-delete-process/index.ts:45-46), so this is not reachable through the Edge Function.
- Evidence: local run: no secret: `f|f`; after `vault.create_secret('', 'account_deletion_process_secret')`: `verify('')` = t, `verify(null)` = t, `verify('x')` = f.
- How to reproduce or confirm: as above on a clone.
- Impact: none today.
- Confidence: confirmed (executed locally).
- Suggested fix: return false when the stored secret is null or empty.
- Live step implied: none unless changed.

### F-DBM-04-012 Stale statements in these files' comments

- Severity: info
- Aspect: truth of comments
- Where: supabase/migrations/20260712160000_checkout_sessions.sql:574 ("Delivery stays 'blocked' as before"); supabase/migrations/20260714090000_push_notifications.sql:7 ("promotions are strictly OPT-IN"); supabase/migrations/20260714130000_trigger_function_execute_hardening.sql:32-36 ("migration-history reconciliation ... is still PENDING")
- Effective: no (comments only)
- What is wrong: delivery orders reach the POS since 20260827120000_lazywait_delivery_sync (CLAUDE.md §8); marketing push is opt-out since the 2026-08-20 owner decision (CLAUDE.md §7), even though the column default here is still `false`; the reconciliation note predates the recorded reconciliations.
- Evidence: the quoted lines and the cited CLAUDE.md sections.
- How to reproduce or confirm: read the lines.
- Impact: a reader of the migration alone gets the old behaviour. Migrations are history, so no edit is expected; recorded for the claims register.
- Confidence: confirmed (read).
- Suggested fix: none; documents that summarize current behaviour should not quote these headers.
- Live step implied: none.

## Reconciliation

Reconciled by a third reader. Every finding below was re-checked against the code, not accepted from either read. Pinned tree: `wt/auditplan` (fe53628). Current tree: `wt/auditcur3` (50a2241, default-branch tip as of 2026-11-24; the real tip is newer). For the findings only one reader made I also ran local SQL on a throwaway clone of `sma_chain_template` (dropped afterwards); the template already carries the post-pin fixes, so those runs show the current chain.

Counts: 24 findings. Made by both: 8 pairs (16 findings). First only: 4. Second only: 4. Refuted: 0. No severity is critical. Highs: F-DBM-04-001 and F-DBM-04-S001 (one defect), F-DBM-04-002 and F-DBM-04-S002 (one defect), F-DBM-04-S003 (second only). Severity changes made here: F-DBM-04-009 upgraded low to medium (same defect as S004, see its row); F-DBM-04-S005 downgraded medium to low. Nothing else moved.

| id            | made by | outcome                                                             | one-line evidence                                                                                                                                                                                                                                                                                                                                                                     |
| ------------- | ------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-04-001  | both    | confirmed (high, both agree)                                        | `20260712160000_checkout_sessions.sql:84-85` FK `on delete cascade`; `20260715120000_account_deletion.sql:270` deletes the sessions; finalize keeps the session link (`20260712170000...:372-381`). Fixed in the repository by `20261023120000...sql:178-182` (`on delete set null`).                                                                                                 |
| F-DBM-04-S001 | both    | confirmed (high, same effect as 001)                                | Same lines and mechanism as 001; its pinned-FK reproduction and 001's end-to-end run reach the same result by different fixtures. Its "online payment is off today" is not safe: see the live-state note below.                                                                                                                                                                       |
| F-DBM-04-002  | both    | confirmed (high, both agree)                                        | `20260712170000...:103-115`: order inserted with the snapshot discount (`:66-67`), then `v_redeemed := least(v_redeemed, v_bal_start)` at `:105`; the order row is corrected only `if v_redeemed > 0` (`:110-115`). The clamp is gone from the tip's `20261019120000...sql` (the only `least(v_redeemed` left is in the superseded `20260921120000`).                                 |
| F-DBM-04-S002 | both    | confirmed (high, same effect as 002)                                | Zero-balance route (second) and cash-plus-card route (first) are two entries to one clamp. Both effects agree: discount kept, points not debited. The cash interleaving the second left unrun is the first's executed case.                                                                                                                                                           |
| F-DBM-04-003  | first   | confirmed (medium, unchanged; evidence narrowed)                    | Blocker counts only `pending_payment` (`account-delete-process/index.ts:115` pinned, `:136` tip); finalize accepts `expired` (`...hardening.sql:344`); erasure deletes sessions of any status (`...account_deletion.sql:270`); attempt expiry is `now()+5..60 min` (`:238`), so it can outlive the session. Not fixed: `20261023120000...sql:72-76` says so itself.                   |
| F-DBM-04-004  | first   | confirmed (low, unchanged)                                          | Local run on the current chain: a comp member with a queued deletion request, `place_order(... 'cash')` returned `paid`, total 0.00; a non-comp customer with the same request got `Account deletion in progress.` The lock exempts `paid` at `20260715130000...sql:55`; `place_order` inserts comp orders `paid` (`20261019120000...sql:674`).                                       |
| F-DBM-04-005  | both    | confirmed (low, both agree on the effect)                           | `on conflict (provider, provider_ref) ... do update set order_id = excluded.order_id, status = 'paid'` at `...hardening.sql:380-382`; unchanged at the tip.                                                                                                                                                                                                                           |
| F-DBM-04-S005 | both    | downgraded (second's medium to low; first's low stands)             | The only caller stamps first and returns a duplicate outcome when the reference belongs to another attempt (`_shared/moyasarVerify.ts:373-380` pinned, `:402` tip); `finalize_checkout_session` is service-role only and has one caller. Reaching the `do update` needs a caller bug.                                                                                                 |
| F-DBM-04-006  | both    | confirmed (low, both agree)                                         | `20260714090000_push_notifications.sql:159-166` reassigns `customer_id = auth.uid()` on a token conflict; the only definition, unchanged at the tip.                                                                                                                                                                                                                                  |
| F-DBM-04-S007 | both    | confirmed (low, same effect as 006)                                 | Same lines. The second adds that the 2026-09-19 owner scoping of `deactivate_push_device` leaves this route open; correct, and consistent with 007.                                                                                                                                                                                                                                   |
| F-DBM-04-007  | first   | confirmed (low, superseded)                                         | Pinned body `...push_notifications.sql:184-186` updates by token only; effective body adds `and customer_id = auth.uid()` (`20260919120000_security_audit_db_hardening.sql:179`).                                                                                                                                                                                                     |
| F-DBM-04-008  | first   | confirmed (low, superseded)                                         | `20260712160000...:625-632` updates every `provider_ref is null or = p_provider_ref` row; the idempotency index at `:59-61` has no expiry clause, so a stale row collides. `...hardening.sql:1-10` names both defects as items 1 and 2. Read, not re-run.                                                                                                                             |
| F-DBM-04-009  | both    | upgraded (low to medium), same defect as S004                       | Local run: expired-by-time `pending_payment` session plus a queued deletion request, `begin_checkout_session` raised `Account deletion in progress.` and the session stayed `pending_payment`. The first read's "until begin_checkout_session next runs" never comes for a customer who has asked for deletion; see S004.                                                             |
| F-DBM-04-S004 | both    | confirmed (medium); carries 009's consequence                       | Same local run. The blocker counts status only, never `expires_at` (`index.ts:115` pinned, `:136` tip), so the request waits to the 30-day limit (`index.ts:27` pinned) and then goes to manual review. The only writers of `expired` are the stale sweep and the update-then-raise in `begin_session_attempt`. Still present at the tip (`20261019120000...sql:833-834`).            |
| F-DBM-04-010  | both    | confirmed (low, both "likely")                                      | `claim_due_account_deletions` leaves `attempt_count` alone (`20260715120000...:208-210`); the only increment is in the processor's catch path (`index.ts:160` pinned, `:181` tip); no other bound found (`processing_started_at` is not read by the processor).                                                                                                                       |
| F-DBM-04-S008 | both    | confirmed (low, same effect as 010)                                 | As 010.                                                                                                                                                                                                                                                                                                                                                                               |
| F-DBM-04-011  | both    | confirmed (info; second says low)                                   | `20260716160000...sql:18-29`: both sides `coalesce(.., '')`; both callers refuse an empty header first (`account-delete-process/index.ts:45-46`, `account-delete-scheduler/handler.ts:33-34`). Same facts, one step apart on severity; no impact today, so the difference is not worth a ruling.                                                                                      |
| F-DBM-04-S006 | both    | confirmed (low; first says info)                                    | As 011.                                                                                                                                                                                                                                                                                                                                                                               |
| F-DBM-04-012  | both    | confirmed (info; second says low)                                   | All three comments read: `20260712160000...:574`, `20260714090000...:7`, `20260714130000...:32-36`. Different items from S009 except the push comment.                                                                                                                                                                                                                                |
| F-DBM-04-S009 | both    | confirmed (low; first says info)                                    | All four read: `160000:80-81` ("Exactly one of" against the `or` check at `:87-88`, and finalize sets both), `push:7-8`, `scheduler_runtime:5-7` (the next file schedules the job, `scheduler_job.sql:62`), `support_contact:26-27` (no constraint on the column). The union of 012 and S009 is six distinct comment items. S009's first item is what made the cascade look harmless. |
| F-DBM-04-S003 | second  | confirmed (high); stands under its S id                             | `...hardening.sql:164-171`: reuse by customer, key and status only, returned before any pricing. Fixed in the repository by `20261020120000_checkout_session_input_match.sql:215` (fingerprint compared) and `input_fingerprint` (`:126`). The first read looked at this very lookup for a different defect (008b) and did not test input drift.                                      |
| F-DBM-04-S010 | second  | confirmed (info, superseded)                                        | `20260712160000...:466-471` and `...hardening.sql:197-199` pass a null key for the zero-total order and the lookup needs `pending_payment`; `20260826110000...sql:90-97` matches on `order_id` and its header states the defect.                                                                                                                                                      |
| F-DBM-04-S011 | second  | confirmed (medium, matches PLAN 3.3 "missing test on a money path") | At the pin `grep -ln "finalize_checkout_session *(" supabase/tests/*.sql` is empty, as are the push RPCs and the secret check; the known positive `claim_due_account_deletions` finds two suites. The tip has four suites calling finalize, none for the push RPCs or the secret check.                                                                                               |
| F-DBM-04-S012 | second  | confirmed (info, superseded)                                        | `20260715120000...:278` compares `phone_e164 = v_phone` exactly; `20260806120000_erasure_phone_normalization.sql:1-25` describes the format mismatch. Whether a deletion ran in that window is unknown to me.                                                                                                                                                                         |

Findings the second read made that the first lacked, and which stand under their own ids: F-DBM-04-S003 (high), F-DBM-04-S011 (medium), and the two superseded infos F-DBM-04-S010 and F-DBM-04-S012. F-DBM-04-S004 is the second read's fuller statement of the first read's 009. First-only findings 003, 004, 007 and 008 were all confirmed.

What the disagreements say. The two reads agree on the substantive high defects of the package (the erasure cascade and the loyalty clamp) and disagree only at the edges: the second read found the one high defect that sits in a function the first read read for another reason (the idempotency lookup), and the test gap; the first read found the lock bypass and the late-capture-after-erasure case that the second did not. Severity disagreements are one step (info/low, low/medium) and turn on reachability through the shipped callers, not on what the code does. The one place the first read was too gentle was 009, where it assumed the stale-session sweep would eventually run; for a customer who has asked for deletion it cannot. The package's weakness is the seam between checkout sessions and account deletion: three of the package's medium and high findings (001, 003, S004) sit on that seam, and no SQL suite covered it.

Independence. The second reader says it opened the headers of three later migrations before finishing: `20261019120000` and `20261023120000` do cite first-read ids (002, and 001 and 003); `20261020120000` cites only F-X02-001, a cross-cutting id, not a DBM-04 id. So agreement on 001/S001 and 002/S002 is weaker evidence of independent discovery than the count suggests, and the second read's "fixed since" notes on S001 and S002 rest on those headers. The reproductions differ (pinned FK restored and a zero-balance snapshot, against the first read's end-to-end finalize and a cash order during a card session), which argues the discovery was its own. I did not rely on either: both defects were re-derived from the code above. S003 is not touched by that exposure and is corroborated by a separate audit stream (F-X02-001).

Live-state note. The second read says online payment is off today (S001, S003, S004). The repository does not support that for late November: the ledger row for `20261020120000` records a live read showing `app_settings.online_payment_enabled = true`, and the header of `20261024120000` repeats it, citing that row. An older banner (`docs/MIGRATIONS.md:85`) says false. Neither is a live read by me; the live value is unknown to this audit, and the impact of 001, 002, 003, S003 and S004 should be read as reachable if it is on.

Apply state of the fixes the second read lists, from repository documents only. This is what `docs/MIGRATIONS.md` (ledger and sections) and `CLAUDE.md` section 8 at the 2026-11-24 tip record. These records are not live reads, and I made no live read; they are the repository's own account of what its owner-approved applies did, and where a file header disagrees with the ledger the ledger is the later record.

- `20261019120000_loyalty_points_reservation` (closes 002/S002): recorded as applied 2026-11-22 07:06:59 UTC on the owner's approval ("apply 20261019120000"), one call, ledger row 125, section 72. `place_order` moved by intent; `compute_order_snapshot` did not. The file's own header still says "WRITTEN, AWAITING APPROVAL. NOT APPLIED", which is stale text from before the apply; that header is what the second reader read.
- `20261020120000_checkout_session_input_match` (closes S003 for card sessions): recorded as applied 2026-11-22 07:15:47 UTC, ledger row 127, section 74. The ledger says the app half ships only with the next EAS build.
- `20261024120000_cash_order_input_match_expired_session_lookup` (the cash-retry and expired-session lookup half of the same family, audit ids F-D1-001 and F-D1-003): recorded as applied 2026-11-24 06:11:10 UTC, ledger row 129, section 76; `CLAUDE.md` section 8 records "nothing is outstanding" after it.
- `20261023120000_payment_records_retention_and_limits` (closes 001/S001): recorded as applied 2026-11-22 07:23:01 UTC, ledger row 126, section 73. The ledger records the foreign key as `ON DELETE SET NULL` after the apply, and that abandoned attempt records (no order) are still deleted with their session. F-DBM-04-003 is explicitly not fixed by it (`20261023120000...sql:72-76`; `docs/MIGRATIONS.md:10706`).

Not fixed in the repository at the tip, by my reading: 003, 004, 005/S005, 006/S007, 009/S004, 010/S008, 011/S006 and the comment findings. The `/home/user/SMA` working copy is at 2026-11-11 and predates all four applies, so I used the tip tree's documents.
