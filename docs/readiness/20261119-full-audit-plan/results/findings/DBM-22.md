# DBM-22 findings

Package: `supabase/migrations/20260903120000_operations_alert_email_dispatch.sql`,
`20260903130000_operations_alert_dispatch_scheduler.sql` and
`20260907120000_loyalty_pickup_only.sql`. All three read in full. Execution was
done on two clones of `sma_chain_template` (`audit_dbm_22_1`, `audit_dbm_22_2`),
both dropped afterwards. Every probe ran inside a transaction that was rolled
back.

No critical or high finding. Two medium findings: the alert-mail driver never
retries a failed email on its own (F-DBM-22-001), and the online-order snapshot
does not enforce per-branch modifier availability (F-DBM-22-003). Both are in
effective code.

## Worked orders (§5.2), `20260907120000` definitions

This file's `place_order` and `compute_order_snapshot` bodies (lines 64-791)
were installed over the chain on a clone and called with seed fixtures: branch
`b0000000…01` (delivery fee 15.00, delivery minimum 40.00), product
`a0000000…01` at 32.00 with no tiers, `points_per_riyal` 1,
`discount_per_point` 0.10, `vat_percentage` 15 (inclusive),
`min_points_to_redeem` 100, `loyalty_pickup_only` true, customer balance 500.
Coupon `AUD10` is 10 percent. Every figure below came out identically from
both functions, and from the effective definitions on the full chain.

| Order                                    | Arithmetic by hand                                                                                                                                                                                                                               | Measured                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| 1. Pickup, 2 x 32.00                     | subtotal 64.00; fee 0; total 64.00; VAT = 64.00 - 64.00/1.15 = 64.00 - 55.652 = 8.348, rounded 8.35; earned floor(64.00 x 1) = 64                                                                                                                | 64.00 / 0.00 / 8.35 / 64.00 / earned 64                               |
| 2. Delivery, 2 x 32.00, asks for 100 pts | subtotal 64.00 (above the 40.00 minimum); fee 15.00; channel gate false, so redeemed 0 and earned 0; total 79.00; VAT = 79.00 - 68.696 = 10.304, rounded 10.30                                                                                   | 64.00 / 15.00 / 10.30 / 79.00 / earned 0 / redeemed 0                 |
| 3. Pickup, 2 x 32.00, AUD10, 100 pts     | discount 6.40; pre-loyalty 57.60; redeemed least(100, 500, floor(57.60/0.10)=576) = 100, not below the 100 floor; loyalty discount 10.00; total 47.60; VAT = 47.60 - 41.391 = 6.209, rounded 6.21; earned floor(47.60) = 47; coupon usage 0 to 1 | 6.40 / 10.00 / 6.21 / 47.60 / earned 47 / redeemed 100; usage_count 1 |
| 4. Comp member, pickup, AUD10, 100 pts   | comp skips the coupon and redemption; total 64.00 becomes comp 64.00, total 0; VAT 0; earned floor(0) = 0                                                                                                                                        | discount 0 / loyalty 0 / VAT 0 / total 0 / comp 64.00 / earned 0      |

Ledger under this file's definition, customer A: `earn 64` (balance 564),
`redeem -100` (464), `earn 47` (511). Under the effective chain the same orders
write `earn_pending` instead and the balance moves only by the redemption (500
to 400), which is the 20260918120000 change (F-DBM-22-009).

### F-DBM-22-001 The alert-mail driver ignores failed rows, so a failed alert is never retried on its own

- Severity: medium
- Aspect: failure, queues and cron, truth of comments
- Where: supabase/migrations/20260903130000_operations_alert_dispatch_scheduler.sql:171-180 (`public.invoke_operations_alert_dispatch`, gate 2); interacts with supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:649-658 (`public.claim_operations_alert_emails`)
- Effective: yes (`grep -ln "function public.invoke_operations_alert_dispatch(" supabase/migrations/*.sql` lists only this file; same for the claim function)
- What is wrong: The driver posts to the dispatcher only when `count(*) ... where channel = 'email' and status in ('pending', 'processing')` is non-zero (lines 174-180). The claim RPC deliberately also claims `status = 'failed'` rows while `attempt_count < p_max_attempts`, and its comment says "'failed' MUST be claimable while the budget allows, or the bounded retry this function advertises is dead code ... One transient SMTP failure stranded the alert permanently" (20260903120000:651-657). Because the driver does not count `failed`, a queue whose only work is a failed row produces no request, the dispatcher never runs, and the retry never happens until some unrelated new email enters the queue. The defect the claim comment says was fixed is still present one layer up.
- Evidence: on a clone, with `external_dispatch_enabled` true: `operations_alerts_outbox_for_event(<event>, 'opened', 'lazywait', 'sync_failing', 'critical')` returned 3 (two in_app, one email `pending`); `claim_operations_alert_emails(<token>, 20)` claimed 1; `finalize_operations_alert_email(..., 'failed', 'smtp 421')` returned `finalized`, row now `failed` / attempt 1; `invoke_operations_alert_dispatch()` then returned `NULL (no request made)`; a direct claim at that moment still returned 1 claimable row. The same driver with a `pending` row and no Vault raised `operations alert dispatch Vault configuration is incomplete`, which shows gate 2 is the only thing that stopped it. The paired suite does not cover this: supabase/tests/operations_alert_email_dispatch_test.sql:298-320 tests the driver only with an empty queue and with a `pending` row.
- How to reproduce or confirm: clone `sma_chain_template`; in a transaction set the flag true, insert an `operations_alert_state` and `operations_alert_events` row, call the producer, claim, finalize as `failed`, then call `public.invoke_operations_alert_dispatch()`; it returns NULL.
- Impact: once the flag is on, any critical alert whose first SMTP attempt fails (a 4xx from the provider, a timeout) is not re-sent until the next unrelated alert or digest arrives, which may be hours or never. That is the silent outage this subsystem exists to prevent (X3). No data or money is affected.
- Confidence: confirmed on the local chain. Whether the flag is on in Production is unknown (dashboard and live state not read).
- Suggested fix: count `failed` rows under the attempt budget, and expired `processing` leases, in gate 2, using the same predicate as the claim (ideally one shared SQL function so the two cannot drift); add a suite case for a failed-only queue.
- Live step implied: a migration apply (§5); no deploy.

### F-DBM-22-002 Rows at the attempt cap stay pending or processing for ever, and the driver keeps posting for them

- Severity: low
- Aspect: queues and cron, failure, state machines
- Where: supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:648 and :674-675 (`public.claim_operations_alert_emails`), :738-763 (`public.release_operations_alert_email`); supabase/migrations/20260903130000_operations_alert_dispatch_scheduler.sql:174-180
- Effective: yes (no later definition of any of the three functions)
- What is wrong: `release_operations_alert_email` resets a claimed row to `pending` but leaves the `attempt_count` the claim incremented (lines 751-755), although its comment calls it the path for a "PROVEN pre-send failure" after which "a later attempt cannot double-deliver" (lines 736-737). The dispatcher calls it for every claimed row when the SMTP connection cannot be opened (supabase/functions/operations-alert-dispatch/index.ts:242-252). After five such ticks a row is `pending` with `attempt_count` 5, which the claim's `o.attempt_count < greatest(p_max_attempts, 1)` (line 648) never admits again. The same cap applies to the expired-lease branch (lines 674-675), so a dispatcher that dies on a row's fifth attempt leaves it `processing` for ever. Neither row is terminal or visible as failed, and both still satisfy the driver's `status in ('pending','processing')` gate, so the driver posts every five minutes indefinitely and the dispatcher answers `claimed: 0`.
- Evidence: on a clone, five claim-then-release cycles left the row `pending|5`; a further claim returned 0; the driver's gate count was 1. Setting the row to `processing` with `claimed_at` an hour ago and attempt 5: claim returned 0 and the row stayed `processing|5`.
- How to reproduce or confirm: as above, with `claim_operations_alert_emails` and `release_operations_alert_email` in a loop.
- Impact: an SMTP connection outage of about 25 minutes (five ticks) permanently strands every alert queued during it, the moment alerts matter most, and the queue then looks busy rather than failed. Small cost: one wasted Edge Function invocation every five minutes. Requires the flag to be on.
- Confidence: confirmed on the local chain.
- Suggested fix: have release decrement `attempt_count` (or not count a connect failure), and move a row that reaches the cap in any state to `failed` with a reason, so it is terminal and countable; align the driver gate with the claim predicate (see F-DBM-22-001).
- Live step implied: a migration apply; possibly an `operations-alert-dispatch` deploy if the release call changes.

### F-DBM-22-003 The online-order snapshot does not enforce per-branch modifier availability, and refuses products whose snooze has already expired

- Severity: medium
- Aspect: correctness, money path, mirror and parity claims
- Where: supabase/migrations/20260907120000_loyalty_pickup_only.sql:630-637 and :687-703 (`public.compute_order_snapshot`), compared with :236-244 and :306-314 (`public.place_order`); header claim at :26-30
- Effective: no for this definition (redefined by 20260908120000, 20260910120000 and 20260924120000); yes for the behaviour, which was measured on the full chain and is therefore the effective definition's
- What is wrong: The header says the two functions "mirror each other line for line" (line 28). They do not on availability. `place_order` refuses a modifier the branch has marked unavailable (`branch_modifier_availability`, lines 306-314) and treats a product snooze whose `snoozed_until` has passed as open (lines 236-242). `compute_order_snapshot`, which prices the online (card) path through `begin_checkout_session` and `insert_order_from_snapshot`, has no modifier-availability check at all and tests the product with `bpa.is_available = false` alone (lines 630-635). In the effective chain the only order-path function that mentions `branch_modifier_availability` is `place_order`.
- Evidence: on clones, with modifier `80000000…03` set unavailable at branch 1: `compute_order_snapshot` ACCEPTED (total 34.00) and `place_order` refused with "An option in your cart is not available at the selected branch". With product 1 snoozed until five minutes ago: the snapshot refused "A product in your cart is not available at the selected branch" and `place_order` ACCEPTED. Both results held with this file's definitions installed and with the effective chain. `select proname from pg_proc where prosrc like '%branch_modifier_availability%'` on the chain returns `operations_health_snapshot_internal`, `clear_modifier_snooze`, `set_modifier_snooze`, `place_order`, `branch_availability_sweep` (known positive `place_order` found; the snapshot and `insert_order_from_snapshot` absent). `grep -rln branch_modifier_availability supabase/functions` finds nothing.
- How to reproduce or confirm: on a clone, insert a `branch_modifier_availability` row with `is_available = false` and call both functions with a cart naming that modifier; then a `branch_product_availability` row with `snoozed_until` in the past.
- Impact: when online payment is enabled, a customer can pay for an option the branch has switched off, and the order reaches the kitchen with it; staff must call the customer or refund. In the other direction, an item whose timed snooze has lapsed stays unorderable by card until the sweeper runs. Cash orders are unaffected. The snapshot is also what `preview_loyalty_points` calls, so the preview path shares the gap but writes nothing.
- Confidence: confirmed on the local chain. Whether online payment is enabled in Production is unknown.
- Suggested fix: give `compute_order_snapshot` the same modifier-availability and lazy-expiry predicates as `place_order` (better, one shared helper both call), and add a parity case to the snapshot suites.
- Live step implied: a money-path migration apply (§5; payment freeze §6 may apply to the online path).

### F-DBM-22-004 The signature check raises on an "infinity" timestamp instead of denying

- Severity: low
- Aspect: inputs, failure
- Where: supabase/migrations/20260903130000_operations_alert_dispatch_scheduler.sql:97-106 (`public.verify_operations_alert_dispatch_signature`)
- Effective: yes on the local chain (PostgreSQL 16); unknown in Production, whose server version was not read
- What is wrong: The comment says "A malformed timestamp is a denial, not an exception: this runs on an unauthenticated path and must not turn attacker input into a 500." `'infinity'::timestamptz` parses inside the protected block, but `now() - v_when` on line 104 sits outside it and raises.
- Evidence: `select public.verify_operations_alert_dispatch_signature('ab','infinity','cd');` on the clone: `ERROR: cannot subtract infinite timestamps ... line 23 at IF`. `'not-a-date'` returns false as intended. The Edge Function maps an RPC error to HTTP 500 (supabase/functions/operations-alert-dispatch/index.ts:147).
- How to reproduce or confirm: the query above on a clone.
- Impact: any unauthenticated caller can make the endpoint answer 500 instead of 401. No bypass: the request is still refused, and no secret is touched (the Vault read comes after). On PostgreSQL 17, infinite intervals exist and the comparison returns false, so Production may already deny.
- Confidence: confirmed on PG 16; the Production behaviour depends on its server version.
- Suggested fix: move the freshness comparison inside the exception block, or reject non-finite values with `isfinite(v_when)`.
- Live step implied: a migration apply.

### F-DBM-22-005 Header and index comments in the email-dispatch migration contradict the code and each other

- Severity: low
- Aspect: truth of comments
- Where: supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:13, :26-40 against :56-59, :45-49, :177-180
- Effective: yes (comments in the file that holds the effective dispatcher RPCs)
- What is wrong: (1) Line 13 says v1 refused "in three independent places", then lines 26 and 42 add a fourth and a fifth guard. (2) Lines 31-40 say the earlier wording "said flatly that it 'cannot break'" and explain the one case that does break (replaying 20260723120000); lines 56-59 still carry that earlier wording: "replacing the constraint cannot break it". (3) The "KNOWN LIMITATION" at lines 45-49 says `operations_alert_settings_safe()` does not return `dispatch_language` and `dispatch_min_severity`. It does: it is `select to_jsonb(p) - 'updated_by'` (20260723090000:2367-2374), and on the clone it returned `"dispatch_language": "en"` and `"dispatch_min_severity": "critical"`. (4) Line 177 calls the partial index "the dispatcher's only query shape", but its predicate `status in ('pending','processing')` does not cover the claim's `o.status = 'failed'` branch (line 658), so the planner cannot use it for the claim.
- Evidence: the quoted lines; the clone output above. Item (3) is already recorded in docs/MIGRATIONS.md row 79 and docs/OWNER_ACTIONS.md:2205-2206; the file itself was not corrected.
- How to reproduce or confirm: read the lines; `select operations_alert_settings_safe(s) from operations_alert_settings s` on a clone.
- Impact: a reader is misled about replay safety and about console capability. No runtime effect; the outbox is small, so the unusable index costs nothing today.
- Confidence: confirmed for (1)-(3); (4) is likely, from the planner's predicate-implication rule, not measured with a populated table.
- Suggested fix: none to the applied file (it would change its fingerprint); record the corrections where the ledger row describes the file, and make the index predicate match the claim in any later migration that touches it.
- Live step implied: none.

### F-DBM-22-006 A comment in compute_order_snapshot points to a header that does not say what it claims

- Severity: low
- Aspect: truth of comments
- Where: supabase/migrations/20260907120000_loyalty_pickup_only.sql:658-665 (`public.compute_order_snapshot`)
- Effective: no for this definition; yes for the comment, which the effective copy repeats (`grep -n "header of this" supabase/migrations/*.sql` finds it at 20260907120000:665, 20260908120000:729 and 20260924120000:809)
- What is wrong: The comment says the cheapest-tier gap "has not bitten anyone only because begin_checkout_session refuses on app_settings.online_payment_enabled before it ever gets here — see the header of this migration." The header of this migration (lines 1-54) is about pickup-only loyalty and says nothing about `begin_checkout_session`. The sentence was carried over by line-span derivation from 20260826100000, which had itself inherited it from 20260826060000.
- Evidence: `diff <(sed -n 507,768p supabase/migrations/20260826100000_comp_order_totals.sql) <(sed -n 523,791p supabase/migrations/20260907120000_loyalty_pickup_only.sql)` shows only the four loyalty-gate hunks, so the sentence is inherited unchanged.
- How to reproduce or confirm: the diff above.
- Impact: a reader is sent to the wrong place. No runtime effect.
- Confidence: confirmed.
- Suggested fix: name the migration whose header holds the explanation the next time the function is redefined.
- Live step implied: none.

### F-DBM-22-007 Ledger rows 79 and 80 record skel fingerprints on a different basis from the one §4 defines

- Severity: low
- Aspect: recorded fingerprints, documentation truth
- Where: docs/MIGRATIONS.md:1735-1736 (rows 79 and 80, `repo skel` column and the "=" sentence); docs/MIGRATIONS.md:1628-1633 (§4 definition); supabase/migrations/20260903120000_operations_alert_email_dispatch.sql and 20260903130000_operations_alert_dispatch_scheduler.sql (whole files)
- Effective: yes (both files are applied and hold effective objects; the defect is in the record about them)
- What is wrong: §4 defines `skel` as "MD5 (first 12 hex) of the SQL after removing `--` comments, all whitespace and semicolons, lowercased". Row 79 says "the transform is written down here because §4 names it without defining it" and uses another one: "strip `--` comments, collapse all whitespace runs to a single space, trim, sha256, first 12 hex". So §4 does define it, and the column carries two bases. The recorded values reproduce only under the row's own transform.
- Evidence: under the row 79 transform (Python: strip `--` to end of line, collapse whitespace, trim, sha256) the files give `d3ea9fce042f` and `3109efb9c96a`, matching rows 79 and 80. Under §4's transform (`sed 's/--.*//' f | tr -d '[:space:];' | tr 'A-Z' 'a-z' | md5sum | cut -c1-12`) they give `f6fc27eb01a4` and `f6bdec587ec8`. The same §4 command reproduces rows 76-78 (see F-DBM-21-001). The recorded sha256 values `87030c05fcc6` and `c5dbc10e78fe` recompute.
- How to reproduce or confirm: run both transforms on the two files at the pinned commit.
- Impact: a reader re-checking with §4's documented transform gets a mismatch and cannot tell a changed file from a changed method. No tampering is indicated; the file hashes match.
- Confidence: confirmed.
- Suggested fix: record which basis each skel value uses, or recompute rows 79 and 80 on the §4 basis, and remove the claim that §4 does not define the transform.
- Live step implied: none for the fix; re-confirming the live "=" on the §4 basis needs a read-only Production read of `schema_migrations`.

### F-DBM-22-008 The pickup-only parity check counts a token that a comment could satisfy

- Severity: info
- Aspect: the migration as a file, self-verification
- Where: supabase/migrations/20260907120000_loyalty_pickup_only.sql:806-819 (self-verification `do` block)
- Effective: no (a one-time apply-time block, not stored)
- What is wrong: The block asserts that `v_loyalty_channel_ok` occurs exactly four times in each `prosrc`. `prosrc` includes comments, so a body that dropped the gate from one condition and mentioned the identifier in a comment would pass; and a wrong derivation (for example `or p_order_type = 'delivery'`) passes, because only the count is checked. The behavioural suite does catch both: supabase/tests/loyalty_pickup_only_test.sql cases 2-5 assert earning and redemption on both channels and both settings.
- Evidence: lines 810-819; the four current occurrences are the declaration, derivation and the two conditions (lines 116, 364, 369, 395 and 563, 742, 747, 768), with no in-body comment naming the identifier.
- How to reproduce or confirm: replace `and v_loyalty_channel_ok` at line 395 with `-- v_loyalty_channel_ok` on a scratch copy; the block still counts four.
- Impact: none today; the check is weaker than its comment ("If a future edit gates only one function ... this fails").
- Confidence: confirmed by reading.
- Suggested fix: strip comments before counting, or assert behaviour by calling the functions, as later files in this series do.
- Live step implied: none.

### F-DBM-22-009 This place_order still credited spendable points at order creation

- Severity: info
- Aspect: money path, loyalty
- Where: supabase/migrations/20260907120000_loyalty_pickup_only.sql:502-517 (`public.place_order`)
- Effective: no (superseded; 20260918120000 records `earn_pending` and promotes it on delivery)
- What is wrong: The balance update adds `v_points_earned` and writes an `earn` row when the order is created, before payment or delivery. This is audit finding 1.1, carried unchanged from 20260826100000 and already recorded in CLAUDE.md §8 as fixed for `place_order` by 20260918120000 and for `insert_order_from_snapshot` by 20260921120000.
- Evidence: worked order 3 above wrote `earn 47` with balance 511 under this definition, against `earn_pending 47` with balance 400 on the effective chain.
- How to reproduce or confirm: the worked-order script recorded in results/notes/schema-state/DBM-22.md.
- Impact: none now; this definition ran in Production from 2026-09-09 05:50 to the 20260918120000 apply on 2026-09-14, and CLAUDE.md §8 records that apply as crediting nobody and creating no `earn_pending` rows.
- Confidence: confirmed for the code; the Production history is as recorded in CLAUDE.md, not re-verified.
- Suggested fix: none.
- Live step implied: none.

## Could not verify

- Whether `external_dispatch_enabled` and online payment are on in Production (both decide whether F-DBM-22-001 to -003 are reachable today).
- The Production PostgreSQL version (decides F-DBM-22-004).
- The live counts quoted in the three headers (8 654 points, 1 364 delivery, 6 alert states, 136 outbox rows).

## Reconciliation

Reconciled by a third reader who re-opened the code for every finding in
the pinned tree and in the current tree (`auditcur3`, default-branch tip of
2026-11-24, `50a2241`), and re-ran the executable probes on a fresh clone
(`audit_dbm_22_r1`, dropped afterwards; every probe in a transaction rolled
back, PostgreSQL 16.15). The first read carries no "Fixed since the pinned
commit" lines; the current-tree status for each of its findings is given in the
table. No severity was raised. One severity was lowered (S006, see below).
No first-read finding was refuted.

| id                                    | made by | outcome    | one-line evidence                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------- | ------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-22-001 / F-DBM-22-S001 (medium) | both    | confirmed  | Scheduler `:177-179` counts `status in ('pending', 'processing')`; claim `:649-658` also takes `failed`. Re-run: a lone `failed` row, attempt 1, flag on: `invoke_operations_alert_dispatch()` returned null, `claim_operations_alert_emails(..., 20, 10, 5)` returned 1. Severity and effect agree. Still present at the tip (both files byte-identical, `cmp`).                         |
| F-DBM-22-002 / F-DBM-22-S002 (low)    | both    | confirmed  | Claim `:648` caps every status; `release_operations_alert_email` `:751-755` leaves `attempt_count`. Re-run: `processing`, attempt 5, claimed a day ago: claim returned 0, row stayed `processing`/5, driver passed gate 2 (raised the Vault-incomplete error). Severity and effect agree. Still present at the tip (file and dispatcher unchanged).                                       |
| F-DBM-22-003 / F-DBM-22-S003 (medium) | both    | confirmed  | Pinned `20260907120000:241` and `:306-312` (`place_order`) against `:630-635` (no expiry test, no modifier block). Current tip: `20260924120000:775-780` is the last `compute_order_snapshot` and still has neither rule; `place_order` carries the modifier block (`20261019120000:495`). Severity and effect agree. Still present.                                                      |
| F-DBM-22-004 / F-DBM-22-S004 (low)    | both    | confirmed  | `:104` `abs(extract(epoch from (now() - v_when)))` is outside the exception block that ends at `:102`. Re-run: `'infinity'` raised `cannot subtract infinite timestamps`; `'not a time'` and `'epoch'` returned false. Severity and effect agree. Still present (file unchanged). Production version unknown.                                                                             |
| F-DBM-22-005 / F-DBM-22-S005 (low)    | both    | confirmed  | `20260903120000:45-49` says the settings projection omits the two columns; `20260723090000:2373` is `select to_jsonb(p) - 'updated_by'`. The first read also found three further contradictions (guard count, "cannot break" wording at `:56-59`, index comment `:177`); all three re-read and present. Still present (file unchanged).                                                   |
| F-DBM-22-006 (low)                    | first   | confirmed  | `20260907120000:665` "see the header of this migration"; lines 1-56 of that file never mention `begin_checkout_session` or `online_payment` (grep: no match). Same sentence at `20260826060000:185` and `20260924120000:809`. Still present at the tip.                                                                                                                                   |
| F-DBM-22-007 (low)                    | first   | confirmed  | Re-computed: the §4 transform gives `f6fc27eb01a4` / `f6bdec587ec8`; the row's own transform gives `d3ea9fce042f` / `3109efb9c96a`. Partly fixed since: the tip's rows 79 and 80 carry the §4-basis values, but the sentence "because §4 names it without defining it" is still in `docs/MIGRATIONS.md` (tip line 1782) beside the §4 definition (tip line 1671).                         |
| F-DBM-22-008 (info)                   | first   | confirmed  | `20260907120000:810-819` counts the token in `prosrc`, which includes comments; the occurrences are at `:116, 364, 369, 395, 563, 742, 747, 768`. Reading only; not executed. File unchanged at the tip.                                                                                                                                                                                  |
| F-DBM-22-009 / F-DBM-22-S006          | both    | downgraded | Code agrees: `:395-397` sets `v_points_earned`, `:502-517` writes an `earn` row at creation; the chain's `place_order` and `insert_order_from_snapshot` now reference `earn_pending`. Severity differs: first read info, second low. Kept at info: superseded before the pinned commit, recorded in CLAUDE.md section 8, no effect on any current code. S006 is lowered from low to info. |

**What the disagreements say.** There is no disagreement on substance. The two
reads found the same six defects (001-005 and the loyalty supersession) with
the same causes, the same effective-or-not verdicts and, apart from the one
info/low difference above, the same severities; both ran the failing case and
a positive control. The first read alone found three documentation-truth
defects (006, 007, 008), all low or info and all confirmed; the second read
alone found nothing the first lacked, so no finding stands only under an
`F-DBM-22-S` id (S001-S006 each duplicate a first-read finding, and S006 is
kept only as the same finding as 009). Small differences in framing are not
errors: the first read marks 003 not effective because that definition was
superseded, the second marks it effective because the behaviour is carried
forward; the chain measurement and the tip both show the behaviour is live in
the current definition, so the effect is real. The second read's remark that
`20261019120000` "adds" the modifier check to `place_order` is loose: the
check already existed in the pinned `place_order`; the point that
`compute_order_snapshot` never gained it stands. Counts: both 6 (001, 002, 003, 004,
005, 009), first only 3 (006, 007, 008), second only 0, refuted 0. No critical
or high finding. The package is weakest where a stateful queue meets a
reachable-today switch: 001 and 002 stay latent only while
`external_dispatch_enabled` is off (Production state not read), and 003 only
while online payment is off.
