# DBM-26 findings

Package: `supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql`
(1-906), `20260919120000_security_audit_db_hardening.sql` (1-364) and
`20260920120000_promo_disclosure_hardening.sql` (1-365), each read in full.
Execution was done on a clone of `sma_chain_template` (`audit_dbm_26_1`), every
probe inside a transaction that was rolled back, and the clone was dropped
afterwards. Scratch scripts were kept outside the repository.

No critical or high finding. All three worked orders §5.2 asks for were
recomputed by hand against this file's `place_order` and reproduced exactly on
the clone (arithmetic in `results/notes/schema-state/DBM-26.md`). Every sha256,
`md5(prosrc)` and `md5(pg_get_functiondef)` that `docs/MIGRATIONS.md` rows
92, 94 and 95 record for these files reproduces on the pinned tree and the
chain. Both paired suites (`loyalty_earn_on_settlement_test.sql`,
`promo_disclosure_test.sql`) pass on the clone.

### F-DBM-26-001 Loyalty points are credited only when an administrator manually marks the order delivered in the console; nothing else ever promotes a pending earn

- Severity: medium
- Aspect: correctness, failure, money, state machines
- Where: supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:586-592 (`public.place_order`, writes `earn_pending`), :760-792 (`public.admin_set_order_status`, the only promotion), :618-620 (its `is_admin()` gate); the same `earn_pending` write in the effective `place_order`, supabase/migrations/20260924120000_place_order_variant_availability.sql:643-648; supabase/functions/lazywait-webhook/index.ts:85
- Effective: yes (`admin_set_order_status` here is the last definition; the effective `place_order` in 20260924120000 keeps the deferred write)
- What is wrong: since this migration a customer's points exist only as an `earn_pending` row until `admin_set_order_status(order, 'delivered')` runs. That RPC is admin-only (role and AAL2), and it is the only writer of `orders.status = 'delivered'` in the tree. The POS webhook writes `lazywait_status`, not `status`; no cron, sweeper or watchdog rule promotes or reports stale `earn_pending` rows; branch operators and the call centre cannot reach the RPC. So every order an administrator does not click through to `delivered` silently keeps its points pending forever, and a cancelled order's pending row is never closed either.
- Evidence: `admin_set_order_status` 618-620 `if not public.is_admin() then raise exception 'Only admins may change order status'`; 760 `if p_status = 'delivered'` is the only place that inserts type `earn`. `grep -rn "'delivered'" supabase/migrations/*.sql` filtered to status writes finds only 20260918120000:760 and :854 (known positive for the search: the same grep finds 20260806130000:191, a read). `grep -rn "update({[^}]*status:" supabase/functions` finds no `orders.status` writer; lazywait-webhook/index.ts:85 is `.from('orders').update({ lazywait_status: posStatus, ...})`. The only client caller is `src/lib/api.ts:984` (`supabase.rpc('admin_set_order_status', ...)`) from the admin console. On the clone, worked order D left `earn_pending 49` and the balance at 50 until the admin transition, after which `earn 49` and balance 99.
- How to reproduce or confirm: on a clone, place a pickup cash order as a customer, let any amount of time pass, and observe `profiles.loyalty_points` unchanged and only an `earn_pending` row; it moves only after `admin_set_order_status(...,'delivered')` as an AAL2 admin.
- Impact: customers whose orders are fulfilled but not marked delivered by HQ never receive their points, with no alert and no record anyone will see. The customer app shows "points once delivered" indefinitely. Workaround: an administrator can mark the order delivered later (no time limit). How often Production orders reach `delivered` is unknown, because customer rows were not read.
- Confidence: likely. The code path is certain; the operational effect depends on whether administrators routinely mark orders delivered, which a Production aggregate (count of `earn_pending` rows with no matching `earn`, by age) would settle.
- Suggested fix: either a scheduled promotion for orders the POS reports complete (cash, or online and paid), or at least a watchdog rule that reports `earn_pending` rows older than a threshold on non-cancelled orders.
- Live step implied: a migration apply (and possibly an alert rule), with owner approval; an owner decision on what counts as settlement.

### F-DBM-26-002 The migration's own check that place_order records a pending earn is satisfied by a comment, so a body that writes 'earn' at creation passes it

- Severity: low
- Aspect: tests, truth of comments
- Where: supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:838-840 (check), :574 and :588 (comments that satisfy it), :827-828 and :849-850 (bodies read with `select prosrc into` and no overload count), :878-882 (grant check covers `authenticated` only)
- Effective: no (the verification block ran once at apply; `place_order` has since been redefined by 20260924120000, whose own check is statement-shaped)
- What is wrong: `if v_src not like '%''earn_pending''%'` is meant to prove the insert writes `earn_pending`, but the body contains `'earn_pending'` in two comments (":574 -- order is actually collected -- see the 'earn_pending' row below." and ":588 -- 'earn_pending', not 'earn': recorded, visible, and NOT in the spendable"). Additionally the body is read with `select prosrc into` before any cardinality check, and (e) does not assert that `anon` cannot execute `place_order`.
- Evidence: mutation run on the clone: the file with line 590 changed from `'earn_pending', v_points_earned` to `'earn', v_points_earned`, section 2 and section 4 executed in a rolled-back transaction: `CREATE FUNCTION`, then `NOTICE: loyalty earn deferred to settlement; 0 existing ledger row(s) revalidated and untouched`, `DO`. The block passed. That mutant writes a spendable-type row without crediting the balance, which `admin_set_order_status` would later reverse on cancellation.
- How to reproduce or confirm: as above, with `sed "590s/'earn_pending', v_points_earned/'earn', v_points_earned/"` before extracting lines 70-596 and 806-906.
- Impact: none today: the applied body is correct (prosrc md5 `1c854febfa23` matches ledger row 92) and `loyalty_earn_on_settlement_test.sql` CASE 1 would catch the mutant. The defect is that the block claims more than it proves. Live ACL on the clone shows `place_order` reachable by `service_role` only, so the missing `anon` check hides nothing.
- Confidence: confirmed by mutation on the local chain.
- Suggested fix: none needed for this file; for future files, anchor such checks on statement text (as 20260924120000 does) and count overloads first.
- Live step implied: none.

### F-DBM-26-003 The customer receipt's copy of the promotion gate disagrees with the server for online orders delivered before payment

- Severity: low
- Aspect: correctness, dead and duplicate code (mirror claim)
- Where: supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:636-638 (no-op return on an unchanged status) and :760-763 (gate read at the delivered transition only); apps/mobile/src/features/orders/loyaltyEarnState.ts:47-48; apps/mobile/src/features/orders/loyaltyEarnState.test.ts:37 and :46
- Effective: yes
- What is wrong: the server decides once, at the `delivered` transition: an online order not yet `paid` at that moment forfeits its points permanently, even if paid a minute later (the suite's CASE 5b asserts this). The client mirror decides from the current state: `if (order.paymentMethod !== 'online') return 'credited'; return order.paymentStatus === 'paid' ? 'credited' : 'pending';`. So a delivered online order that was unpaid at delivery shows "pending" for ever, and one paid after delivery shows "credited" while no `earn` row exists. The client header claims the two halves "are written to the same four cases so a divergence shows up"; the client test at :46 ("credits a delivered online order once payment is recorded") encodes exactly the case the server refuses.
- Evidence: server suite on the clone: `NOTICE: CASE 5b ok — paying after delivery does not credit retroactively`. Client code quoted above.
- How to reproduce or confirm: run CASE 5b, then feed `{status:'delivered', paymentMethod:'online', paymentStatus:'paid', loyaltyPointsEarned: 96}` to `loyaltyEarnState`; it returns `credited`.
- Impact: a customer is told they hold points they never received, or told points are still coming when they never will. Needs staff to advance an unpaid online order, which the console allows past a confirm dialog. No money moves.
- Confidence: confirmed by reading both halves and running the server case.
- Suggested fix: the client cannot know the order of payment and delivery from these fields; read the ledger (`earn` row present) or expose a credited flag instead of re-deriving the gate.
- Live step implied: an EAS build for the client half.

### F-DBM-26-004 Owner-scoped deactivate_push_device succeeds silently on another account's row, and two comments about its callers are false

- Severity: low
- Aspect: correctness, truth of comments, authorization
- Where: supabase/migrations/20260919120000_security_audit_db_hardening.sql:160-161 and :173-179 (`public.deactivate_push_device`); apps/mobile/src/services/api.ts:727; apps/mobile/src/features/notifications/pushRegistration.ts:139-150; apps/mobile/src/features/notifications/NotificationSettings.tsx:99
- Effective: yes (only later definition of `deactivate_push_device`)
- What is wrong: the migration comment says "The shared-handset sign-out still works: `usePushDeviceSync` calls this while the caller still owns the row." `usePushDeviceSync.ts` imports only `hasNotificationPermission, lookupThisDevice, registerThisDevice` (line 48) and never deactivates; the callers are `NotificationSettings.tsx:99` (`deactivateThisDeviceStrict`) and `DeleteAccountScreen.tsx:149`. `api.ts:727` still documents the RPC as "sign-out path; works across owners", which this migration made false. Behaviourally, when the handset's row still belongs to a previous account (the claim at sign-in has not succeeded, a case `usePushDeviceSync.ts:24-27` describes), the strict opt-out call returns success while matching nothing, so the Profile toggle shows "off" and the device keeps receiving the other account's order updates. The strict variant's own contract (pushRegistration.ts:140-143, "must never show off while the server row is still active") is then broken without an error.
- Evidence: on the clone, customer B called `deactivate_push_device` on customer A's token: `after B: active=true`; A on the same token with surrounding spaces: `after A: active=false`. Code quoted above.
- How to reproduce or confirm: the probe above, then the shared-handset sequence with a failed claim.
- Impact: small; needs a shared device and a failed claim. The ownership fix itself is correct and closes the cross-account silencing defect.
- Confidence: confirmed for the RPC; the client sequence is likely from reading, not run.
- Suggested fix: return whether a row was updated and let the strict client path treat zero as a failure; correct both comments.
- Live step implied: a migration apply and an EAS build, each with owner approval.

### F-DBM-26-005 Erasure body: a comment inherited from an older file is now false, the new note scrub is not counted, and one phone-keyed table is not purged

- Severity: low
- Aspect: data, truth of comments
- Where: supabase/migrations/20260919120000_security_audit_db_hardening.sql:51-53, :77-80, :125-140 (`public.anonymize_account_data`)
- Effective: yes (last definition)
- What is wrong: (a) ":52-53 whereas profiles.phone_number was in the `authenticated` update grant until this migration" refers to 20260806120000 (where it was written) and was carried through 20260827110000 into this file, which changes no grant on `profiles`. (b) The new `update public.order_items ... set note = null` has no `get diagnostics`, so the jsonb summary the processor reports does not show that any note was cleared. (c) `public.otp_send_reservations.phone_e164` is not purged by erasure; it is bounded only by the 2-day sweep (20260911120000:86-87, `delete from public.otp_send_reservations where created_at < now() - interval '2 days'`).
- Evidence: clone: `has_column_privilege('authenticated','public.profiles','phone_number','UPDATE')` is `f`; `grep -n "until this migration" 20260827110000_comp_erasure.sql` finds line 52. information_schema enumeration of phone/name/address/note columns in `public` lists `otp_send_reservations.phone_e164` and no erasure statement for it. `payment_records.raw` was also listed; its content was not inspected (unknown).
- How to reproduce or confirm: read the lines quoted; on a clone, insert an `otp_send_reservations` row for a profile's number and call `anonymize_account_data`.
- Impact: misleading comment for the next editor; an erasure report that under-states what it did; a phone number that survives erasure for at most two days.
- Confidence: confirmed.
- Suggested fix: fix the comment, add a count for item notes, and decide whether erasure should also delete the caller's reservations.
- Live step implied: a migration apply, with owner approval, if changed.

### F-DBM-26-006 anon keeps table SELECT on notification_log and push_devices, which the stated rationale does not cover

- Severity: info
- Aspect: authorization
- Where: supabase/migrations/20260919120000_security_audit_db_hardening.sql:193-194, :204-205
- Effective: yes
- What is wrong: the header says "SELECT for anon is deliberately KEPT: the public menu, branch list and availability are read by signed-out customers", and then applies the same revoke to `notification_log` and `push_devices`, which are neither. anon still holds SELECT on both. RLS denies it today: the only policies are `notification_log_admin_select` (authenticated, `is_admin()`) and `push_devices_select_own` (authenticated, own rows).
- Evidence: clone, `information_schema.role_table_grants` for anon: `notification_log|SELECT`, `push_devices|SELECT`; `pg_policies` as above; both tables `relrowsecurity = t`.
- How to reproduce or confirm: the two queries above.
- Impact: none while RLS stays on; the same defence-in-depth argument the file makes for writes applies.
- Confidence: confirmed.
- Suggested fix: revoke anon SELECT on the two tables.
- Live step implied: a migration apply, with owner approval.

### F-DBM-26-007 Three of the five hardening items have no SQL test, and the migration's own checks for them are source-level only

- Severity: medium
- Aspect: tests, authorization, data
- Where: supabase/migrations/20260919120000_security_audit_db_hardening.sql:27-141 (erasure of `order_items.note`), :162-181 (`deactivate_push_device` ownership), :238-266 (`admin_coupon_usage_counts` gate), :282-305 and :339-354 (verification by `like` on `prosrc`)
- Effective: yes
- What is wrong: no suite under `supabase/tests/` exercises any of the three behaviours. The verification block checks only that the bodies contain text (`'%set note = null%'`, `'%customer_id = auth.uid()%'`, `'%is_admin()%'`), which a scoped-wrongly statement would also satisfy.
- Evidence: `grep -ln "anonymize_account_data" supabase/tests/*` finds four suites (known positive); `grep -c "order_items"` in each is 0. `grep -rln "deactivate_push_device\|register_push_device" supabase/tests` finds nothing, while the same term finds both migrations. `admin_coupon_usage_counts` appears only in `src/lib/couponsApi.ts` (mocked client tests), not in any SQL suite. I ran the behaviour myself on the clone instead: B cannot deactivate A's device, A can; non-admin `42501 Only admins may read coupon usage`; anon `42501 permission denied`.
- How to reproduce or confirm: the greps above.
- Impact: an access-control and a PDPL-erasure path can regress with CI green. Nothing is wrong today.
- Confidence: confirmed.
- Suggested fix: a paired suite covering the three properties as behaviour, as `promo_disclosure_test.sql` does for the sibling file.
- Live step implied: none (tests only).

### F-DBM-26-008 compute_campaign_discount accepts a coded campaign by id without its code and returns the code on success, contrary to the header's wording

- Severity: info
- Aspect: authorization, truth of comments
- Where: supabase/migrations/20260920120000_promo_disclosure_hardening.sql:31-32, :162-163, :247-248 (`public.compute_campaign_discount`)
- Effective: yes
- What is wrong: the header says "A campaign addressed by id must not have its secret promo code read back." That holds for refusals only. The id path never checks `c.code is null`, so a coded, live campaign addressed by id is evaluated as valid without the code, and the success row returns `c.code`.
- Evidence: line 163 `select * into c from public.campaigns cc where cc.id = p_campaign_id;` followed by no code check; line 247 `return query select true, c.id, c.code, ...`. RLS `campaigns_select_public` hides coded rows from customers (`code IS NULL` in its USING), so the id is not discoverable by a customer, and no money-path function calls `compute_campaign_discount` (grep finds only this file, 20260728120000, `src/lib/campaigns.ts` and a mobile parity test).
- How to reproduce or confirm: on a clone, insert an active coded campaign, call the RPC as a customer with only `p_campaign_id`.
- Impact: none reachable today; matters if campaigns are later wired into ordering by id.
- Confidence: confirmed by reading; not executed.
- Suggested fix: refuse coded campaigns on the id path, or reword the header.
- Live step implied: none unless changed.
