# DBM-24 findings

Package: `supabase/migrations/20260910120000_loyalty_multipliers.sql`,
`20260911120000_otp_retention_sweep.sql`, `20260912120000_export_my_data.sql`
and `20260913120000_alert_recovery_email_pairing.sql`. All four read in full.
Execution was done on one clone of `sma_chain_template` (`audit_dbm_24_1`,
dropped afterwards). Every probe and every re-apply ran inside a transaction
that was rolled back. The four paired suites
(`supabase/tests/loyalty_multipliers_test.sql`, `otp_retention_sweep_test.sql`,
`export_my_data_test.sql`, `alert_recovery_email_pairing_test.sql`) pass on the
chain.

No critical or high finding. Two medium findings: the data export tells the
customer it is complete while it omits several personal-data sources
(F-DBM-24-002), and the online-order snapshot's availability gap is carried
again by this package's money-path rewrite (F-DBM-24-005, same defect as
F-DBM-23-001). Both are in effective code.

## Worked orders (§5.2), `20260910120000` definitions

This file was re-applied over the chain inside a transaction, which installs its
own `place_order` and `compute_order_snapshot`. Fixtures: branch `b0000000…01`
(fee 15.00, delivery minimum 40.00), beef `a0000000…01` 32.00, fries
`a0000000…03` 12.00, cola `a0000000…04` 6.00, all earning. Settings:
`points_per_riyal` 1, `discount_per_point` 0.10, `min_points_to_redeem` 100,
VAT 15 inclusive, loyalty on, `loyalty_pickup_only` on unless stated.
Campaigns: house-wide 1.50 and product beef 2.00 (product beats house-wide by
the weight 4 > 0). Customer A balance 500. Coupon `SEEDPCT15` is 15 percent.
Both functions returned the same figures in every case.

| Order                                       | By hand                                                                                                                                                                                                                                                                                                | Measured                                 |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| 1. Pickup, 2 beef + 1 fries                 | subtotal 76.00, total 76.00; VAT 76.00 - 76.00/1.15 = 76.00 - 66.087 = 9.913, rounded 9.91; eligible 76.00; weighted 64.00 x 2 + 12.00 x 1.50 = 146.00; base min(76.00, 76.00) = 76.00; points floor(76.00 x 146/76) = 146                                                                             | 76.00 / VAT 9.91 / earned 146            |
| 2a. Delivery, 2 beef, asks 100 points       | subtotal 64.00 (above 40.00); fee 15.00; total 79.00; VAT 79.00 - 68.696 = 10.304, rounded 10.30; channel gate false, so redeemed 0 and earned 0                                                                                                                                                       | 79.00 / 10.30 / earned 0 / redeemed 0    |
| 2b. Same, `loyalty_pickup_only` off         | eligible 64.00, weighted 128.00; base min(64.00, 79.00) = 64.00, so the fee does not earn; points floor(64.00 x 2) = 128                                                                                                                                                                               | 79.00 / earned 128                       |
| 3. Pickup, 2 beef + 1 fries, SEEDPCT15, 100 | discount 11.40; pre-loyalty 64.60; redeemed least(100, 500, floor(64.60/0.10) = 646) = 100, at the floor; loyalty discount 10.00; total 54.60; VAT 54.60 - 47.478 = 7.122, rounded 7.12; base 76.00 - round(21.40 x 76/76) = 54.60, clamp 54.60; points floor(54.60 x 1.921052…) = floor(104.89) = 104 | 54.60 / 7.12 / earned 104 / redeemed 100 |
| 4. Comp member, same cart, SEEDPCT15, 100   | comp skips coupon and redemption; total 76.00 becomes comp 76.00, total 0; VAT 0; `not v_is_comp` guard, earned 0; payment_status `paid`                                                                                                                                                               | 0.00 / comp 76.00 / earned 0 / paid      |
| 5. Pickup, 1 beef + 1 cola, beef x2 only    | eligible 38.00; weighted 64.00 + 6.00 = 70.00; base 38.00; points should be 70                                                                                                                                                                                                                         | **69** (F-DBM-24-001)                    |

Ledger under this file's definition, customer A: `earn 146` (balance 646),
`earn 128` (774), `redeem -100` (674), `earn 104` (778). That is creation-time
spendable credit (F-DBM-24-006); the effective chain writes `earn_pending`
instead (20260918120000). Order 5 on the effective chain (20260924120000
bodies) and through `preview_loyalty_points` also gives 69.

### F-DBM-24-001 A campaign ratio is truncated before it is multiplied back, so a campaign order can earn one point less than its lines add up to

- Severity: low
- Aspect: money and time, correctness, tests
- Where: supabase/migrations/20260910120000_loyalty_multipliers.sql:593-596 (`public.place_order`) and :1026-1029 (`public.compute_order_snapshot`); the same expression in the effective bodies at supabase/migrations/20260924120000_place_order_variant_availability.sql:519 and :987
- Effective: yes (this file's bodies are superseded, but the effective 20260924120000 bodies keep the expression, measured on the local chain)
- What is wrong: points are computed as `floor(v_earn_base * (case when v_eligible > 0 then v_weighted / v_eligible else 1 end) * v_per_riyal)`. PostgreSQL numeric division returns a finite number of digits, so when `v_weighted / v_eligible` does not terminate the ratio is rounded down slightly, and when `v_earn_base` equals `v_eligible` (no discount, the common case) the product lands just below the whole number and `floor` drops a point. The header promises "points = floor(earn_base \* (weighted / eligible) \* points_per_riyal)" (line 38), whose exact value is the whole number.
- Evidence: `select floor(38.00::numeric(10,2) * (70.00::numeric(12,2) / 38.00::numeric(10,2)) * 1.00::numeric(10,2))::int` returns 69, and the intermediate product is 69.99 followed by fourteen more nines and then 8600, just below 70. On a clone, with one campaign (beef x2) and the effective chain, `place_order(branch 1, 'pickup', [beef x1, cola x1])` returned `loyalty_points_earned 69` and `preview_loyalty_points` returned `"loyalty_points_earned": 69`; the lines are 32.00 x 2 + 6.00 x 1 = 70. The paired suite only uses ratios that terminate (x2 house-wide, so weighted/eligible is exactly 2), which is why it passes.
- How to reproduce or confirm: clone the template, insert one `loyalty_multipliers` row with `product_id` the seed beef and multiplier 2.00, set `loyalty_enabled` true and `points_per_riyal` 1, set `test.auth_uid` to a customer, call `place_order` for one beef and one cola as pickup.
- Impact: a customer on a campaign loses one point (0.10 SAR at the default rate) on any order whose eligible lines carry different multipliers and whose ratio does not terminate. Preview and the order agree, so nothing looks wrong. Reachable once an administrator creates a campaign (the console has `src/lib/loyaltyCampaignsApi.ts`); the table is empty until then.
- Confidence: confirmed on the local chain.
- Suggested fix: multiply before dividing (`floor(v_earn_base * v_weighted * v_per_riyal / v_eligible)`), or round the product to a few decimals before `floor`; add a suite case with a non-terminating ratio.
- Live step implied: a migration apply redefining both money-path functions (the hash pair moves).

### F-DBM-24-002 The data export tells the customer it holds everything personal to them, but omits several sources of their personal data

- Severity: medium
- Aspect: data, truth of comments and names, authorization (data-subject rights)
- Where: supabase/migrations/20260912120000_export_my_data.sql:73-76 (the `about` text) and :71-183 (`public.export_my_data`); the effective body is supabase/migrations/20261014120000_export_my_data_payments.sql:235-238, which keeps the same sentence
- Effective: yes (this file's body is replaced by 20261014120000, which adds checkouts, payments and refunds but none of the sources below; grep of that file for `comp_members`, `account_deletion`, `whatsapp`, `otp_` and `campaign_redemptions` finds nothing, while the same grep for `push_devices` finds its line 343)
- What is wrong: the export answers a PDPL access request with `'about', 'Everything Spicy Meal holds about you that is personal to you. Operational records ... are not included, and neither is your device notification token.'` (lines 73-76). The only stated exclusions are POS state and the push token. On the chain these tables hold personal data about the caller and are read by neither version: `comp_members` (keyed by `profile_id`, with `phone_e164`) and `comp_member_audit` (`target_user_id`), `account_deletion_requests` (`user_id`), `otp_challenges` and `otp_send_reservations` (`phone_e164`, `ip_hash`), `whatsapp_message_logs` (`phone_e164`, kept with no time limit per F-DBM-03-007), and `campaign_redemptions` (`user_id`). Order-time `orders.customer_name` and `customer_phone` snapshots, and Arabic item and branch names, are also absent.
- Evidence: `select conrelid::regclass ... from pg_constraint where contype='f' and confrelid in ('public.profiles'::regclass,'auth.users'::regclass)` on the clone lists the tables above; `information_schema.columns` for `phone_e164`/`ip_hash` lists `comp_members`, `otp_challenges`, `otp_send_reservations`, `whatsapp_message_logs`. The function body reads only `profiles`, `addresses`, `orders`, `order_items`, `order_item_modifiers`, `loyalty_transactions`, `push_devices` (65 columns, counted from lines 78-182).
- How to reproduce or confirm: run the two catalog queries above on a clone and compare with the `from public.` clauses of both function versions.
- Impact: a customer who asks for their data receives a file that states it is complete and is not. Being comped is a decision about the person; WhatsApp logs keep their number indefinitely. An operator relying on the export to answer a regulator would understate what is held. No other customer's data is exposed.
- Confidence: confirmed for the omission; whether each omitted source is "personal data" the operator must disclose is a legal question the owner or counsel settles.
- Suggested fix: either add the missing sources (comp status, deletion requests, message-log entries matched by the caller's phone) or change the `about` text to list what is left out and why.
- Live step implied: a migration apply; possibly a privacy-policy review.

### F-DBM-24-003 A recovery is still mailed when its opening is stranded at the attempt cap in `pending` or `processing`

- Severity: low
- Aspect: queues and cron, failure, state machines, truth of comments
- Where: supabase/migrations/20260913120000_alert_recovery_email_pairing.sql:139-155 (`public.operations_alerts_outbox_for_event`, the deliverability predicate and its comment)
- Effective: yes (last definition; earlier ones are 20260723090000 and 20260903120000)
- What is wrong: the predicate pairs unless the opening "can PROVABLY never arrive", and lists only `cancelled`, `blocked` and `failed` with `attempt_count >= 5` as undeliverable; the comment says "'sent', 'pending', 'processing', and 'failed' with budget remaining all still pair, because each of them can still be delivered" (lines 144-145). A `pending` or `processing` row with `attempt_count` 5 can never be claimed (`claim_operations_alert_emails` admits only `attempt_count < p_max_attempts`), and F-DBM-22-002 shows rows reach that state after five release cycles or a lease expiry. Such an opening pairs a recovery, which is then mailed alone: the orphan this file exists to remove.
- Evidence: on a clone with dispatch on, one critical `opened` event produced an email row; six `claim_operations_alert_emails(token, 10, 10)` plus `release_operations_alert_email` cycles left it `pending|5`, and a further claim returned 0 rows. A `recovered` event for the same `alert_id` then produced one email row, status `pending`, attempt 0, claimable.
- How to reproduce or confirm: as above, local only, inside a rolled-back transaction with `session_replication_role = replica` as the paired suite does.
- Impact: after an SMTP connection outage of about five dispatcher ticks, a responder can receive "recovered" for an incident whose opening never arrived. Requires `external_dispatch_enabled`, which is off. Root cause is F-DBM-22-002; this file's predicate and comment rest on it.
- Confidence: confirmed on the local chain.
- Suggested fix: treat any row with `attempt_count >= 5` as undeliverable whatever its status, or fix F-DBM-22-002 so such rows become `failed`; correct the comment.
- Live step implied: a migration apply.

### F-DBM-24-004 Three self-verification blocks pass on the defects they say they guard

- Severity: low
- Aspect: tests, the migration as a file
- Where: supabase/migrations/20260910120000_loyalty_multipliers.sql:1090-1096 (clamp order, `place_order` only) and :1107-1112 (anon only); supabase/migrations/20260912120000_export_my_data.sql:215-220; supabase/migrations/20260913120000_alert_recovery_email_pairing.sql:275-277 and :287-292
- Effective: no (apply-time blocks, not stored)
- What is wrong: (1) Check (c) is titled "THE CLAMP MUST STILL PRECEDE THE MULTIPLIER" but only tests that the clamp text exists in `place_order`; it cannot see order, and does not look at `compute_order_snapshot`. (2) Check (e) asserts only `anon`; the review defect it records (lines 181-189) was `authenticated`. (3) The export and pairing ACL checks use `array_to_string(proacl, ' | ') like '%anon=X%'`: a NULL `proacl` (default privileges, which include PUBLIC) yields NULL and passes, and a PUBLIC grant (`=X/`) is never tested. (4) The pairing check `v_src not like '%cancelled%' or v_src not like '%blocked%'` is satisfied by the comment at line 140, which is inside the stored body.
- Evidence: mutant 1, replacing the points expression in both functions with `floor(least(v_earn_base * ratio, v_total) * v_per_riyal)`, applied cleanly with `LOYALTY MULTIPLIERS OK ... clamp still ahead of the ratio`, and a 32.00 order under a house-wide x2 then earned 32 instead of 64. Mutant 4, deleting lines 152-155 (the whole status exclusion), applied cleanly; afterwards `prosrc ~ 'o.status in'` was false.
- How to reproduce or confirm: apply each mutant file on a clone inside `begin; ... rollback;`.
- Impact: the blocks are presented as evidence in the ledger; they would not have stopped the regressions they name. The paired suites do cover clamp order (case 4) and resolver reachability for `authenticated` (case 11b).
- Confidence: confirmed for mutants 1 and 4 on the local chain; items 2 and 3 confirmed by reading.
- Suggested fix: use `has_function_privilege` for each of `anon`, `authenticated`, PUBLIC; strip comments before token searches; assert ordering by comparing `position()` of the clamp and the ratio in both bodies.
- Live step implied: none.

### F-DBM-24-005 This rewrite carries the online snapshot's missing availability checks again

- Severity: medium
- Aspect: correctness, money path, dead and duplicate code (parity)
- Where: supabase/migrations/20260910120000_loyalty_multipliers.sql:841-848 (`public.compute_order_snapshot`, product check without the snooze expiry) and :898-914 (no modifier availability check), against `place_order` :387-395 and :457-465; effective body supabase/migrations/20260924120000_place_order_variant_availability.sql:774-781
- Effective: yes (the effective 20260924120000 snapshot still has no `snoozed_until` clause on products and no `branch_modifier_availability` check; grep of that file for `bma\.` finds only the `place_order` lines 383-386)
- What is wrong: the two pricing functions are rewritten "identically" (line 202), but the snapshot that card checkout pays against still refuses a product whose snooze has already expired and still accepts a modifier the branch marked unavailable, both of which `place_order` handles. Same defect as F-DBM-23-001 and F-DBM-22-003; recorded here because this file re-created both bodies and its parity block (lines 1059-1088) checks only loyalty tokens.
- Evidence: lines quoted above; the effective-chain grep.
- How to reproduce or confirm: see F-DBM-23-001.
- Impact: a card order can include an option the branch switched off, and a product is blocked for card orders until the sweeper runs although cash orders accept it.
- Confidence: confirmed by reading; measured in F-DBM-23-001.
- Suggested fix: as F-DBM-23-001.
- Live step implied: a migration apply.

### F-DBM-24-006 This file's place_order credited earned points to the spendable balance at order creation

- Severity: info
- Aspect: money and time, state machines
- Where: supabase/migrations/20260910120000_loyalty_multipliers.sql:702-717 (`public.place_order`)
- Effective: no (replaced by 20260918120000_loyalty_earn_on_settlement.sql, which writes `earn_pending`; effective body from 20260924120000)
- What is wrong: `set loyalty_points = greatest(0, v_bal_start - v_loyalty_redeemed + v_points_earned)` and an `'earn'` row at creation, before payment or delivery. Under a 2x campaign the unpaid order would credit twice its value. Recorded because it ran in Production between 2026-09-09 and 2026-09-14.
- Evidence: worked orders above: balance 500 became 646 after one unpaid pickup order.
- How to reproduce or confirm: re-apply this file in a transaction on a clone and place an order.
- Impact: none today; historical only (the ledger says online payment had no paid orders in that window).
- Confidence: confirmed on the local chain.
- Suggested fix: none; superseded.
- Live step implied: none.

### F-DBM-24-007 Comments in both pricing functions contradict the code or point to text that is not there

- Severity: low
- Aspect: truth of comments and names
- Where: supabase/migrations/20260910120000_loyalty_multipliers.sql:549-552 and :983-986 (comp comment), :873-876 (snapshot comment)
- Effective: yes (both comments are carried into the effective bodies: supabase/migrations/20260924120000_place_order_variant_availability.sql:475-476 and :944-945 for the comp comment, :807 onwards for the pointer)
- What is wrong: "v_points_earned needs no special case either - floor(0 \* rate) is 0" (lines 551-552) is contradicted sixteen lines later by "`not v_is_comp` is LOAD-BEARING ... without this guard a comped order would earn on its lines" (lines 562-566). Lines 873-876 say the tier refusal "has not bitten anyone only because begin_checkout_session refuses ... — see the header of this migration"; this file's header (lines 1-74) does not mention `begin_checkout_session` (grep finds it only at lines 618 and 874). Same pattern as F-DBM-23-002 and F-DBM-22-006.
- Evidence: lines quoted.
- How to reproduce or confirm: read the lines.
- Impact: a future editor trusting the first comment could drop the guard.
- Confidence: confirmed.
- Suggested fix: correct the comments in the next rewrite.
- Live step implied: none.

## Reconciliation

Reconciled by re-reading the code in the pinned tree and the current tree (`auditcur3`, 50a2241). All four migration files are byte-identical in both trees (`cmp`). Local checks ran on one throwaway clone of the chain template, inside rolled-back transactions, and the clone was dropped afterwards. No severity changed. Nothing was refuted.

| id                           | made by | outcome   | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------- | ------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F-DBM-24-001 / F-DBM-24-S001 | both    | confirmed | Both low. `floor(38.00 * (70.00 / 38.00) * 1.00)` gives 69 and `floor(30.00 * (40.00 / 30.00))` gives 39 on local Postgres; the expression is at `loyalty_multipliers.sql:593-596` and `:1026-1029`, and is still at `20260924120000...:519`, `:987` and `20261019120000...:647-649` (current tip).                                                                                                                                                                                                                                                                                        |
| F-DBM-24-002 / F-DBM-24-S005 | both    | confirmed | Both medium. The `about` text is at `20260912120000...:73-76` and unchanged at `20261014120000...:235-238` (current). Grep of the latter for `comp_members`, `whatsapp`, `campaign_redemptions` and `account_deletion` finds nothing, while `push_devices` hits at :343. Erasure deletes `comp_members` and `whatsapp_message_logs` (`20260919120000...:97,108`). All the tables the two readers name exist on the chain. Minor slip in the first read: `otp_send_reservations` has `phone_e164` but no `ip_hash` column (only `otp_challenges` does); severity and effect are unaffected. |
| F-DBM-24-003                 | first   | confirmed | Low. `claim_operations_alert_emails` admits only `attempt_count < p_max_attempts` (`20260903120000...:648`), and `release_operations_alert_email` resets status to `pending` without touching `attempt_count` (:751-755), so a `pending` row at 5 exists. The predicate excludes only `cancelled`, `blocked` and `failed` at 5 (`20260913120000...:152-155`), and its comment says `pending` and `processing` still pair (:144-145). No later file redefines these three functions. Confirmed by reading; I did not re-run the six-cycle reproduction.                                     |
| F-DBM-24-004                 | both    | confirmed | Both low (the first read rolls into one finding what the second splits as S003, S004 and S006). Check (c) is a regex on the clamp text in `place_order` only (`loyalty_multipliers.sql:1090-1096`); check (e) tests `anon` only (:1107-1112). Executed here: deleting lines 152-155 of the pairing file applied with the DO block passing and `o.status in` absent from the stored body (the words survive in the comment and in `blocked_reason`, lines 139-143, 164, 206).                                                                                                               |
| F-DBM-24-S003                | second  | confirmed | Low. Same checks (c) and (e) as above. Extra over the first read: check (d) raises when `loyalty_multipliers` is non-empty (:1098-1105), so a re-apply after a campaign exists fails; the replay hazard is real, read at the lines. The second read marks it `Effective: yes`; the first marks the same blocks `no` (apply-time only). The blocks run only when the file is applied, so the first read's wording is the more exact one.                                                                                                                                                    |
| F-DBM-24-S004                | second  | confirmed | Low. Removing lines 152-155 and applying the whole pairing file raised nothing (executed). The mirrored-constant check uses a scalar subquery compared with `not like` (`20260913120000...:268-273`), so a missing claim function gives NULL and no raise; the last check raises if `external_dispatch_enabled` is true (:295-298), making the file un-replayable once dispatch is on. The first read's item 4 covers only the `blocked` and `cancelled` half.                                                                                                                             |
| F-DBM-24-S006                | second  | confirmed | Low. The check is `v_acl like '%anon=X%'` (`20260912120000...:215-220`). Executed here: after `grant execute on function public.export_my_data() to public;` the same block ran without error and `has_function_privilege('anon', ...)` returned true. The first read names the same weakness in its item 3 without a mutant.                                                                                                                                                                                                                                                              |
| F-DBM-24-005 / F-DBM-24-S002 | both    | confirmed | Both medium. The snapshot's product check has no `snoozed_until` clause (`loyalty_multipliers.sql:841-846`, against `place_order` :387-395) and no modifier availability check (:898-914, against :457-465). The last `compute_order_snapshot` is `20260924120000...:774-781` with the same gap, and no later file defines it. Differences in framing: the second read adds that it is dormant while online payment is off and that `20260820140500...:29` records it as deliberate under the freeze; the first read cites the sibling findings. Same effect.                              |
| F-DBM-24-006                 | first   | confirmed | Info. `place_order` sets `loyalty_points = greatest(0, v_bal_start - v_loyalty_redeemed + v_points_earned)` and inserts an `'earn'` row at creation (`loyalty_multipliers.sql:702-717`). The effective path writes `'earn_pending'` (`20261019120000...:775-777`). Superseded, so history only.                                                                                                                                                                                                                                                                                            |
| F-DBM-24-007                 | first   | confirmed | Low. `loyalty_multipliers.sql:551-552` says the points need "no special case either", and :562-566 says `not v_is_comp` is LOAD-BEARING. Lines 873-876 point to "the header of this migration" for `begin_checkout_session`, which the header does not mention (grep hits only at :618 and :874). Both comments are carried into the last `place_order` and `compute_order_snapshot` bodies: `20260924120000...:473-476`, `:942-945`, `:806-809`. The current tip's `place_order` (`20261019120000...:606,616`) carries the first pair too.                                                |
| F-DBM-24-S007                | second  | confirmed | Low. `updated_by` is declared (`loyalty_multipliers.sql:93`). The only trigger is `set_loyalty_multipliers_updated_at`, and `set_updated_at()` sets only `new.updated_at` (read from the clone). The admin policies (:131-141) do not constrain it. The console module never sends it (`src/lib/loyaltyCampaignsApi.ts:79,88,93`, identical at the current tip), and a hard `delete` leaves no trace. A real gap the first read lacked.                                                                                                                                                    |
| F-DBM-24-S008                | second  | confirmed | Low, and a pointer to an open owner decision rather than a new discovery. The sweep deletes only `otp_challenges` and `otp_send_reservations` (`20260911120000...:78-88`). In the current tree `whatsapp_message_logs` is deleted only inside the erasure function (`20261023120000...:318`) and no cron job sweeps it. `docs/OWNER_ACTIONS.md:4133` (current) still lists "sign-in send records ... kept until the account is deleted, with no time limit" as undecided. The first read mentions the same retention fact inside F-DBM-24-002.                                             |
| F-DBM-24-S009                | second  | confirmed | Info. The handler selects by `customer_id` and `idempotency_key` and returns `v_existing` without testing `found` (`loyalty_multipliers.sql:636-639`; same at `20261019120000...:690-693`). The chain has three unique indexes on `orders` (`orders_pkey`, `orders_order_number_key`, partial `orders_idempotency_idx`), so a violation of another one returns an all-null row. Not reproduced by either reader; reachable only if the order-number sequence collides.                                                                                                                     |

Counts for the package: 4 findings made by both reads (001/S001, 002/S005, 004 with S003/S004/S006 as its split, 005/S002), 3 first only (003, 006, 007), 3 second only that the first lacked outright (S007, S008, S009), 0 refuted, 0 severity changes. S003, S004 and S006 are second-read splits of first-read F-DBM-24-004; they stand under their own ids because each carries detail the first read did not (check (d), the NULL and flag checks, the PUBLIC-grant mutant).

The disagreements are about scope and framing, not about facts. The two readers found the same two medium defects (the incomplete export and the snapshot's missing availability rules) and the same low-severity arithmetic defect, and each executed the arithmetic independently. The first read found the one genuine runtime-logic gap in the recovery-pairing file (F-DBM-24-003) and the stale comments; the second read found the governance and retention gaps (campaign attribution, WhatsApp send-record retention) and the idempotency handler. The self-verification weaknesses were found by both and are the package's dominant theme: every apply-time block in this package proves less than its header says, and both mutants run here (the pairing exclusion, the PUBLIC grant) passed. The package has no critical or high finding; its live consequences are limited by online payment being off, `external_dispatch_enabled` being off and the multiplier table being empty.
