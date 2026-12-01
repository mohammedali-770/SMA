# DBM-26 second read: findings

Package DBM-26 (three migrations, in apply order): `20260918120000_loyalty_earn_on_settlement.sql` (906 lines), `20260919120000_security_audit_db_hardening.sql` (364 lines), `20260920120000_promo_disclosure_hardening.sql` (365 lines). Pinned tree `fe53628`; current tree `auditcur3` (50a2241). All three files are byte-identical in the current tree.

Independence: nothing under `results/` was opened except the two files written here. The header of the current-tree file `20261019120000_loyalty_points_reservation.sql` cites finding ids from other packages (F-DBM-04-002, F-DBM-18-001, F-DBM-27-001, F-DBM-32-001). That is repository code, not a results file, and it did not shape the reading; it was read only to decide "fixed since".

Method notes. Local clone of `sma_chain_template` (dropped afterwards). The template contains later migrations than the pinned tree (it holds the 20261019 reservation objects), so wherever the pinned definition of a function differs, the pinned definition was re-created in the clone from the pinned file before running anything (`admin_set_order_status` from `20260918120000`, `insert_order_from_snapshot` from `20260921120000`).

Worked orders for `place_order` (effective body at the pinned commit is `20260924120000`, whose arithmetic is identical to this file's; a diff shows only the added variant-availability block). Settings: VAT 15, 0.10 per point, 1 point per riyal, pickup-only on. Hand figures matched the database run in every case:

- Pickup, 2 x 32.00: subtotal 64.00, VAT 64 - 64/1.15 = 8.35, total 64.00, earns 64 as `earn_pending`, balance untouched.
- Delivery, same cart plus fee 15.00, 100 points requested: total 79.00, VAT 10.30, earns 0 and redeems 0 because of the pickup-only gate.
- Pickup, 4 x 27.00 = 108.00, 15 percent coupon (16.20), 200 points requested: pre-loyalty 91.80, redeemed 200 (min of request, balance 500, floor(91.8/0.1)=918), loyalty discount 20.00, total 71.80, VAT 9.37, earn base 108 - round(36.20 x 1) = 71.80, earns floor(71.80) = 71; ledger rows redeem -200 (balance 300) and earn_pending 71 (balance 300).
- Comp member, same cart: coupon skipped, total 0, VAT 0, payment `paid`, comp amount 108.00, earns 0 and redeems 0.

`validate_coupon` and `compute_campaign_discount` (file 3): the stored `validate_coupon` was confirmed to be read by `place_order` and `compute_order_snapshot` only through `valid`, `message` and `discount_amount` (regex over both live bodies). Grants in the clone: both executable by `authenticated` and `service_role`, not `anon`.

### F-DBM-26-S001 Cancelling an order refunds `orders.loyalty_points_redeemed` instead of the points the ledger shows were debited, so a cancellation can mint points

- Severity: high
- Aspect: money, loyalty ledger integrity, correctness
- Where: `supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:665` (`v_redeemed := greatest(0, coalesce(v_order.loyalty_points_redeemed, 0));`) and `:707-721` (refund block); function `public.admin_set_order_status`. The corrupted input is written by `public.insert_order_from_snapshot` (`20260921120000_loyalty_earn_snapshot_path.sql:197-212`, which stores the snapshot's figure on the order at insert and only rewrites it `if v_redeemed > 0`).
- Effective: yes at the pinned commit (this is the last definition of `admin_set_order_status` there). In the current tree it is superseded by `20261019120000_loyalty_points_reservation.sql`, which is written but marked "NOT APPLIED"; whether the live function is still this one is unknown from the repository.
- What is wrong: the earn-reversal half of the cancel path was changed in this migration to read the ledger (`type = 'earn'`, lines 662-664) because the order row holds a promise, not a credit. The redemption half was left reading the order row (line 665), which has the same flaw in the other direction: `insert_order_from_snapshot` writes the snapshot's `loyalty_points_redeemed` to the order and clamps the real debit to the balance later (`v_redeemed := least(v_redeemed, v_bal_start)`). When the balance has dropped to 0 between pricing and finalizing, no `redeem` ledger row is written, the order row still says 100, the customer keeps the loyalty discount, and cancelling the order credits 100 points.
- Evidence: line 665 and lines 707-721 quoted above. Reproduction on a clone with the pinned bodies of both functions: a snapshot priced at balance 100 (redeemed 100, loyalty discount 10.00, total 54.00); balance then set to 0 (stands in for a concurrent spend); `insert_order_from_snapshot(..., 'online', 'paid', ...)` returned an order with `loyalty_points_redeemed = 100` and `loyalty_discount_amount = 10.00`; the ledger held only one `earn_pending` row (54) and no `redeem` row. After `admin_set_order_status(order, 'cancelled')` the profile balance was 100 and the ledger gained `adjustment 100 "Cancelled order redemption refund: restored=100"`.
- How to reproduce or confirm: in a clone of the chain, recreate `admin_set_order_status` from this file and `insert_order_from_snapshot` from `20260921120000`, then run the sequence above as superuser with `test.auth_uid` set to an admin for the cancel. Note `select (f()).*` evaluates `f()` once per column and creates one order per column; use `select * from f(...)`.
- Impact: free points (100 points is 10.00 SAR at the default rate) minted per cycle by a customer who can time a balance change against a card checkout, plus the discount already kept. Reachable only where an order is written through the snapshot path with a balance shortfall: card checkout, the cash-order-during-card-checkout case, or a points-covered zero-total checkout. Online payment is not switched on in Production (CLAUDE.md section 6), which is why this is high rather than critical.
- Confidence: confirmed (executed on the clone). The combination with the shortfall is the part that depends on the other function.
- Suggested fix: make the redemption refund read the ledger (`type = 'redeem'` rows for the order, net of an earlier refund adjustment), as the earn side already does.
- Live step implied: applying a corrected migration (owner approval, CLAUDE.md section 5). The repository already contains one.
- Fixed since the pinned commit: yes in the repository, not live as far as the repository says: `20261019120000_loyalty_points_reservation.sql:1149-1165` reads the `redeem` rows and nets earlier refunds; the file's own header says "WRITTEN, AWAITING APPROVAL. NOT APPLIED."

### F-DBM-26-S002 `deactivate_push_device` is owner-scoped, but `register_push_device` still lets any signed-in user take over any known token and switch its notifications off, so the stated outcome of the change is not achieved

- Severity: medium
- Aspect: authorization, abuse, truth of comments
- Where: `supabase/migrations/20260919120000_security_audit_db_hardening.sql:144-181` (header comment 151-158 and the verification at 306-310, which pins the takeover behaviour as desirable); `20260714090000_push_notifications.sql:155-166` (`register_push_device`, `on conflict (expo_push_token) do update set customer_id = auth.uid(), ... order_updates_enabled = excluded.order_updates_enabled, promos_enabled = excluded.promos_enabled`).
- Effective: yes. Both functions are the last definitions in the pinned and the current tree.
- What is wrong: the migration says audit finding 2.8 (any customer holding another customer's token can silence that device) is closed, and justifies leaving `register_push_device` alone because "there is no legitimate flow in which customer A needs to deactivate a row owned by customer B". The same effect is still one call away: registering the victim's token with `p_order_updates = false, p_promos = false` rewrites the row to the caller and disables both channels. The victim's rows are gone and their order updates stop. `register_push_device` only checks the token format.
- Evidence: line 160 of `20260714090000` (`customer_id = auth.uid(),   -- device changed hands → reassign`). Run on the clone: customer V registers a token (active, both on); customer M calls `deactivate_push_device` with it (row unchanged, owner still V, so the hardening works); M then calls `register_push_device` with the same token and both flags false: the row is now owned by M with both flags false and V has zero rows.
- How to reproduce or confirm: two profiles in a clone, `set_config('test.auth_uid', ...)`, the three calls above.
- Impact: needs the victim's Expo token, which is not readable by other customers (the select policy is owner-only), so this is not a casual attack. A leaked token, or a shared device, makes it work; the victim silently stops getting order updates and the attacker's account then receives targeting for that device. Customer push is a live channel (CLAUDE.md section 7).
- Confidence: confirmed (executed). Likelihood is limited by token secrecy.
- Suggested fix: make reassignment require proof the previous owner released the device (for example require the row to be inactive, or that the caller's session holds the token's registration), or accept the residual risk and correct the comments. Do not rely on `deactivate_push_device` alone.
- Live step implied: a migration redefining `register_push_device` (owner approval); client behaviour on sign-in claim (`usePushDeviceSync`) must be checked first.
- Fixed since the pinned commit: no. `register_push_device` is still defined only at `supabase/migrations/20260714090000_push_notifications.sql:123-170` in the current tree; the takeover was re-run against the template, which includes everything in the current tree.

### F-DBM-26-S003 The anon-grant cleanup leaves TRUNCATE, TRIGGER and REFERENCES on the same eleven tables and SELECT on two tables that are not public catalog, and its verification cannot see either

- Severity: low
- Aspect: least privilege, check that cannot fail
- Where: `20260919120000_security_audit_db_hardening.sql:195-205` (revokes `insert, update, delete` only), `:193-194` (comment: "SELECT for anon is deliberately KEPT: the public menu, branch list and availability"), `:312-327` (verification, `privilege_type in ('INSERT', 'UPDATE', 'DELETE')`).
- Effective: yes at the pinned commit; superseded in the repository by `20260929120000_db_advisor_hardening.sql` (written, "awaiting approval" per CLAUDE.md section 8 as of 2026-11-11).
- What is wrong: `TRUNCATE` ignores row-level security, so for these tables the grant was the only barrier, and the migration's own header says surplus grants are the point of the change. It revoked three of six write-ish privileges and asserted only those. Also, two of the eleven tables (`push_devices`, `notification_log`) are not part of "the public menu, branch list and availability" yet anon keeps table-level SELECT on them; only their RLS policies (owner-only and `is_admin()`) keep them closed.
- Evidence: `20260929120000_db_advisor_hardening.sql:8-9` ("anon and authenticated still held TRUNCATE, TRIGGER and REFERENCES on eleven tables") and `:83-87`; clone query over `information_schema.role_table_grants` for anon in the current tree shows SELECT on `push_devices` and `notification_log` alongside the catalog tables. Policies: `notification_log_admin_select` (authenticated, `is_admin()`), `push_devices_select_own` (authenticated, owner).
- How to reproduce or confirm: on a chain stopped at this file, `select privilege_type from information_schema.role_table_grants where grantee='anon' and table_name='products'` lists TRUNCATE, TRIGGER, REFERENCES. Not run on a truncated chain here (the template is the current tree), so the pinned-state list is taken from the 2026-11-09 live read quoted in the later migration: unknown by execution.
- Impact: no client path issues TRUNCATE (PostgREST exposes neither it nor DDL), so only a direct database connection as `anon` could use it. Defence in depth only.
- Confidence: likely (the later migration's header is the evidence; not executed at the pinned state).
- Suggested fix: apply `20260929120000`; extend the verification to every privilege type for `anon` on the eleven tables; revoke anon SELECT on the two non-public tables.
- Live step implied: apply `20260929120000` (owner approval, named by version, CLAUDE.md section 8).
- Fixed since the pinned commit: partly: `20260929120000_db_advisor_hardening.sql:83-95` removes TRUNCATE/TRIGGER/REFERENCES for `anon` and `authenticated`; anon SELECT on the two tables remains.

### F-DBM-26-S004 `place_order` self-verification can be satisfied by comments, so a regression to the original defect shape would apply cleanly

- Severity: low
- Aspect: tests, check that cannot fail
- Where: `20260918120000_loyalty_earn_on_settlement.sql:838-840` (`v_src not like '%''earn_pending''%'`), with the literal in comments at `:574` and `:588`; code at `:590`.
- Effective: no. The migration is applied history and `place_order` has since been redefined (`20260924120000`); the same weakness was found and fixed in that file's own verification.
- What is wrong: assertion (b) checks only that the string `'earn_pending'` occurs somewhere in `place_order`'s stored source, and two comment lines contain it. A body that writes the ledger row with type `'earn'` at creation (the type that is spendable and unique per order) satisfies every assertion in (b) and (c): the assertions that look for the old credit expression and the redemption debit are unaffected by changing only the written value.
- Evidence: the body was extracted from the file, the one code literal changed (`'earn_pending', v_points_earned` to `'earn', v_points_earned`) and each `LIKE` pattern of (b) and (c) evaluated against the mutant: all four still pass. The successor file records the same trap at `20260924120000_place_order_variant_availability.sql:1084-1088`.
- How to reproduce or confirm: python regex translation of the four `LIKE` patterns against the mutated text, as above.
- Impact: none today; the file has been applied. It is a pattern risk for future inline applies of this function.
- Confidence: confirmed (executed against the extracted text, not against a live apply).
- Suggested fix: statement-shaped assertions (the successor file's form).
- Live step implied: none.
- Fixed since the pinned commit: yes for the function (`20260924120000_place_order_variant_availability.sql:1084-1088`); this file is unchanged, as it should be.

### F-DBM-26-S005 Pending earns are never closed: cancelled orders keep a "credited on delivery" ledger row for ever, and an online order delivered before it is paid can never earn

- Severity: low
- Aspect: data, state machine, truth of comments
- Where: `20260918120000_loyalty_earn_on_settlement.sql:657-732` (cancel branch touches only `earn` rows), `:760-792` (promotion runs only on the transition to `delivered`), `:586-592` (the pending row's reason text).
- Effective: yes for `admin_set_order_status` (pinned and current; the 20261019 rewrite keeps the earn side as is).
- What is wrong: an `earn_pending` row has two exits only in the design (promotion on delivery, or nothing). After a cancellation the row stays, its reason still reads "(credited on delivery)", and `orders.loyalty_points_earned` still shows the promise. An online order that staff mark `delivered` while `payment_status` is still `pending` takes no promotion, and `delivered` is terminal, so a payment confirmed afterwards never promotes it. The test file calls that last case a consequence rather than an oversight (case 5), but nothing tells the customer or an operator, and the ledger row reads like a promise that will be kept. The mobile helper's comment says a cancelled order's pending earn "is reversed"; nothing reverses it.
- Evidence: after cancelling the order in the S001 reproduction the ledger still showed `earn_pending 54` with `balance_after 0`. `apps/mobile/src/features/orders/loyaltyEarnState.ts` comment: "A cancelled order's pending earn is reversed and never promoted." The client does map cancelled to `forfeited`, so the receipt is right; the ledger and export are not.
- How to reproduce or confirm: place a pickup order, cancel it, `select type, points, reason from loyalty_transactions where order_id = ...`.
- Impact: a data subject export (`export_my_data`) and the staff ledger list a pending credit for an order that can never pay it; a customer who pays an online order after delivery loses the points without any record saying so. No balance is wrong.
- Confidence: confirmed for the cancelled case (executed); the paid-after-delivery case follows from the code and test case 5.
- Suggested fix: on cancellation, write an offsetting row or a type that closes the pending earn; decide whether a late payment should promote, and say so.
- Live step implied: a migration redefining `admin_set_order_status` (owner approval).
- Fixed since the pinned commit: no (`20261019120000` leaves the earn side untouched by its own statement).

### F-DBM-26-S006 Three statements in the headers and comments of these files are not true of the file that carries them

- Severity: info
- Aspect: truth of comments and names
- Where: (a) `20260919120000_security_audit_db_hardening.sql:52-53`; (b) `:10-11` and `:238-269`; (c) `20260918120000_loyalty_earn_on_settlement.sql:659`.
- Effective: yes (comments).
- What is wrong: (a) "profiles.phone_number was in the `authenticated` update grant until this migration" is carried over from `20260827110000_comp_erasure.sql:51`; this migration does not touch `profiles` grants, and the column is already not updatable by `authenticated` (`has_column_privilege('authenticated','public.profiles','phone_number','UPDATE')` is false in the clone). (b) The header says "NO DEPLOY IMPLIED" and counts "two function bodies" changed, but the file also adds a new RPC, `admin_coupon_usage_counts`, that the console now calls (`src/lib/couponsApi.ts:347`); the console half reaches Production on merge (CLAUDE.md section 13), so the Promo Codes panel needs the migration applied before or right after the merge. The panel was already failing against Production, so this is not a regression. (c) "since the 2026-09-14 change" in `admin_set_order_status` refers to an apply date; the file is named for 2026-09-18.
- Evidence: quoted lines above; clone query for (a); the file name for (c).
- How to reproduce or confirm: read the lines; `has_column_privilege` query above.
- Impact: misleads a later reader about which migration closed which exposure and whether a deploy ordering is needed.
- Confidence: confirmed.
- Suggested fix: correct on the next touch of the functions; do not edit applied files.
- Live step implied: none.
- Fixed since the pinned commit: no.

## Coverage notes on what produced no finding

- `20260920120000_promo_disclosure_hardening.sql` was read in full and judged clean. The disclosure change holds: not-found, switched-off and not-yet-started return one byte-identical row (message `Coupon not found`, null type and value); expired, exhausted and below-minimum keep distinct messages by design, so an active published code is still distinguishable from an absent one, which the header says is accepted. `validate_coupon` can still be probed for active codes without a rate limit, as the header itself states; that is design, not a regression. The `c.type`/`c.value`/`c.name_en` reference counts in the verification were recomputed against the body and are right (2, 3, 1). The behavioural probe re-raises the real failure (`if sqlerrm is distinct from 'ROLLBACK_PROBE' then raise`), proves its own rollback, and uses `is distinct from` so a NULL cannot skip a check. `compute_campaign_discount` is checked only to its auth gate, which the file says.
- `anonymize_account_data` (file 2 section 1): the new `order_items.note` clear is correctly scoped by `orders.customer_id`; execute is limited to `service_role` in the clone. Not erased by it and left alone because they are outside this package: `integration_sync_logs.request`/`response` content (what the POS sync stores there was not read) and `campaign_redemptions.user_id`; `otp_send_reservations` is covered by the age-based sweep in `20260911120000`.
- Not run: the pinned chain truncated at each file (the template is the current tree); live Production (not allowed).
