# DBM-36 second read: findings

Package DBM-36 is one file, `supabase/migrations/20261013*_payment_refund_visibility.sql` (2,832 lines, blob 6783c1c33356, identical in the pinned tree and in the current tree at 50a2241). This is the independent second read, lenses PLAN 5.1 on every line and 5.2 for the migration.

Independence: I did not open, grep or read any file under `results/` before writing these two files. One slip, stated for the record: while checking the folder layout I ran `ls results | head -3` once, which printed three top-level names (`INTERIM.md`, `coverage`, `cross`) and nothing else. I opened none of them.

Where this file stands today: the three function bodies it replaces were replaced again by the `20261016*_refund_retry_backoff.sql` migration (`claim_order_refund`, `order_integrity_watchdog`, `operations_health_snapshot_internal`), and `claim_order_refund` once more by `20261022*`. The R14 to R17 rule blocks and the PG-25 predicates are unchanged in those later bodies (diff of the two watchdog bodies: only R18 and its comments are added), so findings about them stay effective. `payments_needing_attention_internal`, `list_payments_needing_attention` and the partial index are defined only here.

What I checked and found sound (no finding): the four pre-image fingerprints in the header recompute exactly (old claim content hash 727e7909eb24, its prosrc hash a2c334b2c405, watchdog pre-image a05add09270f, health pre-image 1e300b3d6175, and the decoded variants 2545639fcf34 and 3847b5f3e187); the derivation claims hold by diff (R1 to R13 byte-identical to the 20260831 body; the health body differs from the 20261003 body only at the five stated places); the file applies cleanly on a database rebuilt to its pre-image state, its own verification and probe pass, the probe leaves no rows behind, and a second apply is accepted; the claim function is fair in a live four-run simulation (seven stuck refunds plus one new refund, served round-robin, the newcomer reached in run 3); the new functions' grants and gates behave as stated (anon and authenticated refused on the internal function, anon refused on the wrapper, an admin sees the feed); the partial index is used by R17's query (known-positive checked). The local harness stubs `jwt_has_aal2()` to return true, so the AAL2 half of `is_admin()` could not be exercised locally: unknown for production.

### F-DBM-36-S001 R15 and R16 incidents (and R17 after a hand refund) have no way to resolve, so one duplicate payment leaves platform health failing for good

- Severity: medium
- Aspect: Observability and operations; Payments and refunds
- Where: supabase/migrations/20261013*\_payment_refund_visibility.sql:710-755 (R15, R16 and the comment at 715-716), :757-807 (R17), :852-868 (resolve step), :1462-1478 (payment card count); same logic at the tip in supabase/migrations/20261016*_refund_retry_backoff.sql:869-964
- Effective: yes
- What is wrong: R15 and R16 detect a payment_records row that is 'failed' with failure_code duplicate_payment or verification_mismatch, and the only exit is that the row stops being such a row. The comment at 715-716 names 'refunded' as the example, but nothing in the repository ever writes payment_records.status = 'refunded' (no migration, no Edge Function, no console call; only a test fake does). The owner decision of 2026-11-17 (D2) is that duplicates are refunded by hand in Moyasar's dashboard, and PG-14 (record a hand refund) is decided but not built. So after any duplicate or mismatch the incident can never auto-resolve. An unresolved critical incident makes order_integrity_health_summary() report failing (it counts every status other than resolved, so acknowledging does not help), and order_integrity is in the critical set of the platform state. R17 has the same exit only when the payment row becomes paid or refunded, so a payment that is settled and refunded by hand also stays open.
- Evidence: Comment at :715-716 "It ends when the row is no longer a failed duplicate, for example 'refunded'." Search for a writer: `grep -rn "status = 'refunded'\|status: 'refunded'"` over supabase/migrations and supabase/functions returns nothing outside this file and the test fake (known positive: the same pattern matches `p.status = 'refunded'` at supabase/functions/_shared/**fixtures**/paymentFakes.ts:912, so the pattern can match when a writer exists). Local run on a clone of the template chain with this file's watchdog body loaded in a rolled-back transaction: one failed duplicate row, two watchdog runs gave incident DUPLICATE_PAYMENT_RECORDED status open; order_integrity_health_summary() overall_state = failing, open_critical_count = 1; operations_health_overall_state('healthy','failing','healthy','healthy','healthy') = failing; after setting the incident to acknowledged the state was still failing; after five more runs the incident was still acknowledged with consecutive_clean_count 0; only a hand `update payment_records set status='refunded'` followed by two runs gave resolved (auto_two_consecutive_clean_scans). docs/PAYMENTS.md at the tip (lines 1535-1538) says "acknowledging an incident marks it seen without removing it from the counts".
- How to reproduce or confirm: On a local clone of sma_chain_template: begin; load the watchdog function block from this file; insert a branch, an online paid order and a payment_records row (provider moyasar, status failed, failure_code duplicate_payment); call public.order_integrity_watchdog() twice; read public.order_integrity_health_summary() and public.operations_health_overall_state(...); update the incident to acknowledged and read again; rollback.
- Impact: After the first duplicate or mismatched payment (rare, but each one is a customer double-charge that staff must refund by hand), the order-integrity card, the payment card and the platform rollup stay red permanently and the console card keeps listing the row. A permanently red signal stops being a signal, and the single alert fingerprint (order_integrity:incidents) stays open, so whether later incidents raise a fresh alert depends on evaluator behaviour I did not verify (unknown). The docs state that the incident stays; they do not state that platform health stays failing.
- Confidence: confirmed (local reproduction; the absence of any writer is a negative search whose shape was checked on a positive)
- Suggested fix: Give a hand refund a recorded exit (the PG-14 work, or an admin RPC that marks a payment_records row refunded or an incident resolved with a reason), and correct the comment at 715-716 until then. Consider whether R15 to R17 should count toward the platform-critical state at all once acknowledged.
- Live step implied: A migration apply and possibly an Edge Function deploy (owner approvals under CLAUDE.md section 5); no live step for this finding itself.
- Fixed since the pinned commit: no (R15 to R17 identical at supabase/migrations/20261016*_refund_retry_backoff.sql:869-964; no writer of status 'refunded' in the current tree; docs/PAYMENTS.md still lists PG-14 as not built)

### F-DBM-36-S002 PG-25 removes the only signal for a payment that Moyasar captured but nothing verified, and the reconciliation sweep that was to replace it is not built

- Severity: medium
- Aspect: Payments and refunds; Observability and operations
- Where: supabase/migrations/20261013*\_payment_refund_visibility.sql:943-975 (design comment), :1423-1436 (stale count now requires provider_ref), :1444-1450 (open_unverified_24h); superseded body with the same predicates at supabase/migrations/20261016*_refund_retry_backoff.sql:1606-1630
- Effective: yes
- What is wrong: The stale-attempt count (state degraded, warning attention item STALE_PAYMENT_INITIATIONS) now counts only attempts that carry provider_ref. provider_ref is stamped only by stampPaymentRef in supabase/functions/_shared/moyasarVerify.ts:144-155 after a verify has seen a paid payment, so a payment that Moyasar captured but whose webhook never arrived and whose customer never came back looks exactly like an abandoned checkout and is no longer counted anywhere that alerts. R3 and R6 read paid rows, R17 needs a verify to have logged a failure. The old number survives only as the detail field open_unverified_24h, which never drives a state or an attention item (the verification block at :2410-2412 even asserts it must not) and covers 24 hours.
- Evidence: Header at :962-967: "Before this file it was counted, inside the noise of every abandoned checkout; after it, the stale count no longer sees it, and no watchdog rule does either". Open attempts are written without provider_ref: begin_payment_attempt and begin_session_attempt insert lists on the local chain contain no provider_ref column (read from pg_get_functiondef); the only update that stamps it besides moyasarVerify is finalize_checkout_session. docs/PAYMENTS.md at the tip (around line 1700) describes the sweep as "What it would query" and "A new Edge Function, payment-reconcile"; `ls supabase/functions` at the tip has no payment-reconcile.
- How to reproduce or confirm: Insert an initiated attempt 40 minutes old with provider_ref null on a local clone and call operations_health_snapshot_internal(): stale_initiated_24h is 0, open_unverified_24h is 1, no attention item. The file's own probe does the same at :2632-2637 and :2726-2734.
- Impact: A customer whose card was charged and whose order was never created or marked paid, in the narrow case where both the webhook and the return to the app failed, produces no alert. Staff learn from the customer or from Moyasar's dashboard. The trade-off was stated in the header, so this is a documented weakening, not a hidden one; it is recorded because the compensating control is still absent at the tip, more than a week after the apply.
- Confidence: confirmed that the signal is removed; likely that the residual case is rare (it needs two independent delivery failures)
- Suggested fix: Build the reconcile sweep, or raise a warning when open_unverified_24h contains an attempt whose invoice Moyasar reports paid; until then say so on the console card.
- Live step implied: Edge Function deploy and a cron job (owner approvals); migration for any new alert condition.
- Fixed since the pinned commit: no (same predicates at supabase/migrations/20261016*_refund_retry_backoff.sql:1606-1630; no reconcile function in the current tree)

### F-DBM-36-S003 The console feed and the watchdog do not use "the same predicate": the feed ignores excluded_order_ids

- Severity: low
- Aspect: Correctness; Truth of comments
- Where: supabase/migrations/20261013*\_payment_refund_visibility.sql:2148-2149 (claim), :706, :730, :753, :805 (watchdog exclusions), :2185-2276 (feed, no exclusion); tip: supabase/migrations/20261016*_refund_retry_backoff.sql:865, :889, :912, :964
- Effective: yes
- What is wrong: The comment says "Each list uses the same predicate as its watchdog rule, so the card and the alert can never disagree about what needs a person". Every R14 to R17 block ends with `o.id <> all (v_excluded)` (or the payment-row equivalent), where v_excluded comes from the order_integrity_config key excluded_order_ids (authorized test orders with an expiry). payments_needing_attention_internal has no such filter, so a refund or payment on an excluded order raises no incident and still sits on the card and in its totals.
- Evidence: :706 `and o.id <> all (v_excluded)` (R14), :730 and :753 `and (pr.order_id is null or pr.order_id <> all (v_excluded))` (R15, R16), :805 `and (g.order_id is null or g.order_id <> all (v_excluded))` (R17); `grep -n v_excluded` over :2171-2283 finds nothing. Known positive for the search: the same grep over :290-934 finds the watchdog hits above.
- How to reproduce or confirm: Put an order id in excluded_order_ids with a future until, give it a failed refund, run the watchdog and read both the incidents table and list_payments_needing_attention().
- Impact: An excluded (authorized test) order that has a failed refund stays on the admin card with no way to dismiss it, and the card's total disagrees with the incident count. Low because exclusions are rare and the effect is extra visibility, not a missed alert.
- Confidence: confirmed by reading; not run
- Suggested fix: Either apply the same exclusion in the feed or correct the comment to say the feed is unfiltered by design.
- Live step implied: Migration apply if the feed is changed.
- Fixed since the pinned commit: no (feed unchanged; defined only in the 20261013 migration)

### F-DBM-36-S004 A load-bearing guard in R17 has no test, and the in-file probe does not cover R17's refunded exit

- Severity: low
- Aspect: Tests; Failure
- Where: supabase/migrations/20261013*_payment_refund_visibility.sql:790 (`and coalesce(l.request->>'payment_id', '') <> ''`), :803 (`pr.status in ('paid','refunded')`), probe :2638-2645; paired suite supabase/tests/payment_refund_visibility_test.sql:457-465
- Effective: yes
- What is wrong: Without the guard at :790, a failed integration_sync_logs row whose request has no payment_id gives g.payment_ref NULL, the fingerprint `'PAYMENT_CONFIRMATION_FAILED:'||md5('moyasar:'||NULL)` becomes NULL, the temp table _det rejects it (not-null primary key) and the whole watchdog run fails, which darkens every rule. Neither the in-file probe nor the paired SQL suite inserts a log row without a payment_id, so deleting the guard passes both. Likewise, changing `('paid','refunded')` to `('paid')` in R17 passes the in-file probe (the paired suite does cover it at supabase/tests/payment_refund_visibility_test.sql:541-545).
- Evidence: Mutation run on a database rebuilt to the file's pre-image state: mutant m6 (guard deleted) applied with the file's verification and probe all passing ("SURVIVED"); mutant m3 (refunded removed from R17) also passed the in-file probe. Effect check on the m6 database: inserting a failed moyasar log with request {"session":"x"} and error finalize_failed, then running the watchdog, gave run status failed, safe_error_code 23502, message "watchdog rule evaluation failed"; the same row on the unmutated file gave status success. moyasarVerify.ts writes payment_id as `paymentId.slice(0, 64)` from `String(payment.id ?? '')`, which can be empty, so the guard is reachable.
- How to reproduce or confirm: See the evidence; scripts are local only.
- Impact: A future edit that drops the guard would take the whole order-integrity watchdog down on the first malformed log row, silently except for a failed run row. Low because the guard is present today.
- Confidence: confirmed (mutation and effect run locally)
- Suggested fix: Add a log row without payment_id (and one with an empty string) to the probe and the SQL suite, and assert the run succeeds and raises no R17 incident for it.
- Live step implied: None for tests; a migration apply if the probe is changed in a new file.
- Fixed since the pinned commit: no (guard present and still untested at supabase/migrations/20261016*_refund_retry_backoff.sql:949)

### F-DBM-36-S005 The probe's gate check passes when the role switch itself is refused

- Severity: low
- Aspect: Tests; Truth of comments
- Where: supabase/migrations/20261013*_payment_refund_visibility.sql:2456-2469
- Effective: yes
- What is wrong: The check does `set local role authenticated; perform public.list_payments_needing_attention(5)` inside an exception block, stores sqlstate, and requires it to equal 42501. PostgreSQL also raises 42501 when the session user may not switch to the role ("permission denied to set role"), and for a missing EXECUTE grant, and the check never looks at sqlerrm. The comment claims it proves the gate "as an OUTCOME".
- Evidence: On a clone, a role that is not a member of authenticated ran the same `set local role authenticated` inside an exception block and got `42501 permission denied to set role "authenticated"`. A removed gate would still be caught (the call would then return and the state would be 'no error'), and a missing EXECUTE grant is caught by the separate has_function_privilege assertions at :2433-2437, so the gap is only the vacuous pass when the switch fails.
- How to reproduce or confirm: As above, using `set session authorization <non-member>` before the block.
- Impact: In an environment where the applying role cannot switch to authenticated, the gate assertion proves nothing and does not say so. In Supabase's usual setup the applying role is a member, so the practical risk is small.
- Confidence: confirmed (local run)
- Suggested fix: Assert on sqlerrm (the function's own message "Only admins may view refunds and payments needing attention") as well as the code.
- Live step implied: None.
- Fixed since the pinned commit: no (probe is only in this file)

### F-DBM-36-S006 Stale comments: the scope sentence, the rollback recipe and the replay claim

- Severity: low
- Aspect: Truth of comments; Documentation truth
- Where: supabase/migrations/20261013*\_payment_refund_visibility.sql:817-820, :109-113, :2813-2832; tip: supabase/migrations/20261016*_refund_retry_backoff.sql:1011-1012
- Effective: yes (comments only; the 20261016 body copies the first one verbatim)
- What is wrong: (1) Lines 817-820 say "this file adds R12/R13, so the scope is now 13", copied unchanged from the 20260831 body; this file adds R14 to R17 and the scope is 17 (the file's own check at :2383 expects 17). A diff of the two bodies shows the sentence is identical. (2) The header and :109-113 say the guard handles the state "replaying the whole chain onto itself leaves". Once a later file has redefined the three functions, a second pass reaches this file with the later bodies in place and the guards refuse: on a clone of the full chain, running this file stops with "claim_order_refund(text, uuid[]) is not this file's body". That refusal is correct as downgrade protection, but it contradicts the replay claim. (3) The rollback recipe at :2813-2832 says to re-apply the 20260831 watchdog block and the 20261003 health block, which after 20261016 would also drop R18 and its health-card entry.
- Evidence: The quoted lines; the diff output (insert only at the R14 to R17 anchor, plus the unchanged comment); the failed re-apply on a clone of the template (guard message above).
- How to reproduce or confirm: Diff the two watchdog bodies; run the file against a clone of sma_chain_template.
- Impact: A reader sizing the rule set or planning a rollback is misled. Low.
- Confidence: confirmed
- Suggested fix: Reword the sentence to the current scope, and add a superseded-by note to the rollback section; do not edit the applied file's body without a new migration, only comments in a docs-exempt change if the owner wants it.
- Live step implied: None.
- Fixed since the pinned commit: no (the sentence is still at supabase/migrations/20261016*_refund_retry_backoff.sql:1011-1012)

### F-DBM-36-S007 The claim now orders by updated_at while the only pending-refund index is on created_at

- Severity: info
- Aspect: Performance and cost
- Where: supabase/migrations/20261013*\_payment_refund_visibility.sql:230-235; index order_refunds_queue_idx (btree on created_at where status = 'pending', from an earlier migration); tip: supabase/migrations/20261022*_pos_resend_refund_guards.sql:515-516
- Effective: yes
- What is wrong: `order by updated_at, created_at, id limit 50` cannot use order_refunds_queue_idx (created_at, partial on pending), so each claim sorts every pending row. No index was added or changed. The table is small today (docs record it empty at apply time) and each run claims at most five rows, so the cost is negligible; it would only matter after a mass enrolment.
- Evidence: `\d order_refunds` on the local chain lists order_refunds_queue_idx (created_at) where status = pending as the only queue index; the ORDER BY at :234.
- How to reproduce or confirm: EXPLAIN the scan query with many pending rows.
- Impact: None measurable today.
- Confidence: confirmed by reading; not measured at scale
- Suggested fix: None needed now; reconsider an (updated_at, created_at, id) partial index if pending rows ever number in the thousands.
- Live step implied: None.
- Fixed since the pinned commit: no

### F-DBM-36-S008 The index build and the whole self-verification share one transaction, so writers to integration_sync_logs wait for the probe

- Severity: info
- Aspect: Concurrency and reliability
- Where: supabase/migrations/20261013*_payment_refund_visibility.sql:276-278 (index), :2524-2811 (probe)
- Effective: no (the file was applied on 2026-11-17 per docs/OWNER_ACTIONS.md; relevant to any replay or a fresh environment)
- What is wrong: `create index if not exists` (not concurrent, as it cannot be inside a transaction) takes a SHARE lock on integration_sync_logs that is held until the transaction ends, and the probe, which runs the whole watchdog and health snapshot over real data, runs after it in the same transaction. Inserts into integration_sync_logs (every POS sync, every Moyasar log) queue behind it.
- Evidence: On a clone, `begin; create index ...; select mode from pg_locks ...` showed ShareLock on the table for the session. The probe's own header says the fixtures are uncommitted, but says nothing about this lock.
- How to reproduce or confirm: As above.
- Impact: A pause of writers for the length of the apply on a live database; the length on Production was not measured here (unknown).
- Confidence: confirmed (lock mode); duration unknown
- Suggested fix: For a future file of this shape, build the index in its own migration or file step ahead of the probe, or note the expected wait.
- Live step implied: None.
- Fixed since the pinned commit: not applicable (already applied)

### F-DBM-36-S009 The "safe" error columns carry up to 200 characters of provider text, and the feed returns them

- Severity: info
- Aspect: Privacy and data protection
- Where: supabase/migrations/20261013*_payment_refund_visibility.sql:2191-2193, :2209-2211 (last_error_safe), :2224-2227 (failure_message_safe), header :58-62; writer supabase/functions/_shared/moyasarRefund.ts:221-237 (safeMessage)
- Effective: yes
- What is wrong: The header promises "no raw provider payload", and the incident tables do keep only booleans. The feed, however, returns last_error_safe as stored, and for a refund Moyasar rejected that text is `safeMessage(body)`: the provider's own message or field errors, trimmed and cut to 200 characters. It is not scrubbed beyond that. The consumer is an admin at AAL2 and the console renders text, so no leak was found; the name "safe" describes length, not content.
- Evidence: moyasarRefund.ts:221-237 builds the string from body.message, body.errors, source.message or body.type; refund error columns are written by finalize_order_refund from that value (payment-refund/index.ts:178, :240, :309).
- How to reproduce or confirm: Read the code path; no Moyasar call made.
- Impact: Provider text that echoes request data could reach the admin console. Info only.
- Confidence: likely (depends on what Moyasar echoes, which I could not observe)
- Suggested fix: Document that the column holds provider text, or store a code and a fixed sentence only.
- Live step implied: None.
- Fixed since the pinned commit: no
