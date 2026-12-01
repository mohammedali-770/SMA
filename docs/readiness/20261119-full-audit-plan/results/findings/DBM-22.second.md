# DBM-22 second read: findings

Independent second read of package DBM-22 (three migrations: the alert email
dispatch, the dispatch scheduler, and loyalty pickup-only), lenses PLAN 5.1 on
every line and 5.2 on every statement. Pinned tree `fe53628`; current tree
`auditcur3` (default branch tip of 2026-11-24, `50a2241`) checked for each
finding. Local only: two clones of `sma_chain_template`, both dropped.

Independence note: while counting files I ran `ls results/coverage | grep -c .`
once, which listed that directory and printed only the number of entries (239).
I did not open, read or grep any other results file and saw no finding text.

Checked and found sound, so they are not findings: the four new dispatch
functions and both scheduler functions are executable by `service_role` only
(measured with `has_function_privilege` for `anon`, `authenticated`,
`service_role` on the chain clone); `operations_alert_settings_update` is
`authenticated` plus `service_role` and gated by `is_admin()` before any read
or write; `claim` fences with `for update skip locked` and a token; `finalize`
and `release` are fenced by the token; the HMAC verifier accepts a good
signature, rejects a wrong one, a stale one (11 minutes) and a malformed
timestamp, and accepts a timestamp 9 minutes in the future (documented 10 minute
window). Recorded fingerprints recompute: sha256 prefixes `87030c05fcc6`,
`c5dbc10e78fe`, `cbede76c6efa` match the full values in CLAUDE.md section 8, line
and byte counts match, git blobs match `ledger.tsv`, and applying the loyalty file
to a chain clone gives `md5(pg_get_functiondef)` `fab9f299507e` (place_order) and
`a134547c9387` (compute_order_snapshot), the values CLAUDE.md records, with
`md5(prosrc)` `8351e2641b1c` / `3d042e691ad9` as the ledger row says.

Worked money-path arithmetic (the loyalty file's own functions, applied to a
clone, seed branch 001 with fee 15.00 and minimum 40.00, product 001 at 32.00,
VAT 15 inclusive, 0.10 per point, 1 point per riyal, minimum redeem 100,
pickup-only on). Hand figures first, then the function's output; all agree.

| Order | Hand arithmetic | Function output |
| --- | --- | --- |
| A pickup 2 x 32.00 | pre 64.00; total 64.00; VAT 64 - 64/1.15 = 8.35; earn floor(64) = 64 | total 64.00, VAT 8.35, earned 64 |
| B delivery 2 x 32.00, 300 points requested | 64 + 15 = 79.00; VAT 79 - 79/1.15 = 10.30; pickup-only gate off for delivery so earn 0 and redeem 0 | total 79.00, VAT 10.30, earned 0, redeemed 0 |
| C pickup 3 x 32.00, SEEDPCT15, 300 points requested, balance 250 | subtotal 96.00; coupon 15% = 14.40; pre 81.60; redeem least(300, 250, floor(81.60/0.10) = 816) = 250; points discount 25.00; total 96 - 14.40 - 25 = 56.60; VAT 56.60 - 49.217 = 7.38; earn floor(56.60) = 56 | total 56.60, VAT 7.38, earned 56, redeemed 250; the preview (compute_order_snapshot) returned the same figures |
| D same cart as C, customer is a comp member | coupon skipped, no redemption, comp amount 96.00, total 0, VAT 0, earn 0, payment_status paid | total 0.00, VAT 0.00, comp 96.00, earned 0, redeemed 0, payment paid |

Finding ids below are `F-DBM-22-S001` to `F-DBM-22-S006`.

### F-DBM-22-S001 The dispatch driver never invokes the dispatcher for a row in status failed, so the advertised retry does not happen

- Severity: medium
- Aspect: failure handling (5.1 lens 4), queues and cron (5.2), truth of comments (lens 8)
- Where: supabase/migrations/20260903130000_operations_alert_dispatch_scheduler.sql:174-180 (function `public.invoke_operations_alert_dispatch`, gate 2); relates to supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:650-658 (`claim_operations_alert_emails`, which does claim `failed`)
- Effective: yes
- What is wrong: gate 2 of the cron driver counts only `status in ('pending', 'processing')` and returns null when the count is zero. The claim function was deliberately written so that a `failed` row with attempts left is claimable (its comment says one transient SMTP failure "stranded the alert permanently" before review fixed it). When the only unsent email row is a `failed` one, the driver stops at gate 2 and never calls the Edge Function, so nothing ever claims it. The row is retried only if some other, unrelated alert later queues a `pending` row. The partial index `operations_alert_outbox_email_pending_idx` (lines 178-180 of the first file) is also limited to `pending` and `processing`, so the same blind spot is built into the index.
- Evidence: scheduler lines 174-180: `select count(*) into v_pending from public.operations_alert_outbox where channel = 'email' and status in ('pending', 'processing'); if v_pending = 0 then return null; end if;`. Claim, first file lines 650 and 658: `o.status = 'pending'` ... `or o.status = 'failed'`. The dispatcher, `supabase/functions/operations-alert-dispatch/index.ts`, writes `failed` on any SMTP send error via `finalize_operations_alert_email` with `p_status => 'failed'` and its comment says the row "goes back to 'failed' with its attempt consumed, and the bounded attempt budget in the claim RPC is what stops it retrying for ever", which presumes a later call. Local run on a clone with `external_dispatch_enabled = true` and a single email row in status `failed`, attempt 1: `select public.invoke_operations_alert_dispatch()` returned null (empty), while `select count(*) from public.claim_operations_alert_emails(gen_random_uuid(), 20, 10, 5)` on the same data returned 1. Positive control for the same harness: with a `processing` row in place of the `failed` one the driver got past gate 2 and raised `operations alert dispatch Vault configuration is incomplete`.
- How to reproduce or confirm: on a clone of `sma_chain_template`, in one transaction: `set local session_replication_role = replica;` set `external_dispatch_enabled = true` on `operations_alert_settings`; insert one `operations_alert_outbox` row with channel `email`, status `failed`, attempt_count 1, blocked_reason null, a random `digest_run_id`; call `public.invoke_operations_alert_dispatch()` (null) and `public.claim_operations_alert_emails(gen_random_uuid(), 20, 10, 5)` (one row); roll back.
- Impact: once external dispatch is switched on, a single transient SMTP error on the only queued alert (the quiet case, which is when it matters least and also when a lone critical alert is most likely) leaves that alert unsent until a later alert happens to arrive. The failure is not visible to anyone: the row is `failed` with a safe error text and no alert is raised about it. Today dispatch is off, so nothing is lost yet.
- Confidence: confirmed (executed locally; the dispatcher source was read, and it is byte-identical between the pinned and current trees)
- Suggested fix: count claimable rows the way the claim function selects them (include `failed` rows with `attempt_count` below the cap, and lease-expired `processing` rows), and widen the partial index to match. Add a test that a lone `failed` row makes the driver call the function.
- Live step implied: a new migration (redefine `invoke_operations_alert_dispatch`, optionally the index), applied on the owner's approval naming the file by version; no Edge Function deploy needed.
- Fixed since the pinned commit: no. In the current tree neither `invoke_operations_alert_dispatch` nor `claim_operations_alert_emails` has been redefined (only 20260903120000 and 20260903130000 define them; later files mention them in comments), and `supabase/migrations/20260903130000_operations_alert_dispatch_scheduler.sql:174-177` is unchanged.

### F-DBM-22-S002 The attempt cap also applies to non-terminal rows, so a row can be stranded in processing or pending for ever, and the driver then calls the function every five minutes for nothing

- Severity: low
- Aspect: state machines and queues (5.2), failure handling (5.1 lens 4)
- Where: supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:648 (`o.attempt_count < greatest(p_max_attempts, 1)` in `claim_operations_alert_emails`), lines 674-675 (lease reclaim), lines 738-763 (`release_operations_alert_email`, which does not give the attempt back); supabase/migrations/20260903130000_operations_alert_dispatch_scheduler.sql:174-180
- Effective: yes
- What is wrong: the attempt-count test is applied to every claimable status. If a dispatcher dies on the last allowed attempt, the row stays `processing` with `attempt_count = 5`; after the lease expires it is still not claimable because 5 < 5 is false. It never reaches `failed` or `sent`, so it is not a terminal row an operator would see as failed, and nothing else moves it. The same happens to a `pending` row whose attempts were all consumed by `release_operations_alert_email` (the release path is meant for a proven pre-send failure, yet it leaves `attempt_count` incremented). Because gate 2 counts `processing` and `pending`, such a row also keeps the driver posting to the Edge Function on every tick, each time claiming zero rows.
- Evidence: first file line 648 `and o.attempt_count < greatest(p_max_attempts, 1)` sits above the status disjunction at lines 649-676, so it covers `processing`. Local run, flag on, one row `processing`, attempt_count 5, claimed one day ago: `claim_operations_alert_emails(..., 20, 10, 5)` returned 0 rows, the row stayed `processing` / 5, and `invoke_operations_alert_dispatch()` got past gate 2 (it raised the Vault-incomplete error, which here stands in for the outbound call). `release_operations_alert_email` (lines 751-759) sets `status = 'pending'` and clears the token but not `attempt_count`.
- How to reproduce or confirm: as for S001, with one row in status `processing`, attempt_count 5, `claimed_at` one day old; call `claim_operations_alert_emails` (0 rows) and `invoke_operations_alert_dispatch` (reaches the Vault read).
- Impact: a lost alert that is never shown as failed, plus a permanent five-minute no-op invocation of the Edge Function while the row exists. Needs a crash on the final attempt, or repeated pre-send failures, so it is uncommon; the release path is rarely taken because the SMTP client is built lazily. No data or money at risk.
- Confidence: confirmed for the claim and driver behaviour (executed locally); the real-world trigger (crash on attempt 5) is not reproduced
- Suggested fix: when a claim finds a lease-expired row at the cap, move it to `failed` (with a safe error) instead of leaving it, or make the cap test apply to fresh claims only; return the attempt on release.
- Live step implied: a new migration, applied on the owner's approval by version.
- Fixed since the pinned commit: no (`claim_operations_alert_emails` is unchanged in the current tree; the only definition is `supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:621-698`).

### F-DBM-22-S003 compute_order_snapshot does not apply two availability rules that place_order applies, although the header and the code say the two mirror each other

- Severity: medium
- Aspect: correctness, duplicate code and parity claims (5.1 lenses 1, 8, 9), money path (5.2)
- Where: supabase/migrations/20260907120000_loyalty_pickup_only.sql:630-637 (product check in `public.compute_order_snapshot`) against :236-244 (`public.place_order`); and :687-703 (no modifier availability check) against :306-314
- Effective: yes (and carried by every later definition; the effective `compute_order_snapshot` in the chain is `22e2d4293545…`, which still has neither rule for modifiers)
- What is wrong: two differences between the authoritative function and the preview/online snapshot function that the header (lines 26-33) says agree line for line. (1) `place_order` treats a snooze whose timer has passed as not a closure (`and (bpa.snoozed_until is null or bpa.snoozed_until > now())`, line 241); `compute_order_snapshot` tests only `bpa.is_available = false` (line 634), so an expired snooze still blocks the online path until the sweeper runs. (2) `place_order` refuses a modifier that is closed at the branch (lines 306-314, `branch_modifier_availability`); `compute_order_snapshot` has no such check at all, so a closed modifier is priced and accepted into the snapshot that an online customer pays against. The comment in `place_order` says "Nothing else enforces this".
- Evidence: a text diff of the two pass-1 loops, comments removed, differs exactly there (the `snoozed_until` line and the whole `branch_modifier_availability` block exist only in `place_order`). Among functions that read `branch_modifier_availability` in the chain clone, only `place_order` is an order-creating one (the others are the sweeper, the two snooze setters and the health snapshot). Behavioural run on a chain clone: with modifier `…0001` closed untimed at branch 001, `compute_order_snapshot(...)` for product 001 with that modifier returned a total of 32.00, while `place_order` for the same cart raised `An option in your cart is not available at the selected branch`. `position('branch_modifier_availability' in prosrc)` is true for `place_order` and false for `compute_order_snapshot` (the positive control for the search).
- How to reproduce or confirm: on a clone, insert a `branch_modifier_availability` row with `is_available = false`, `snoozed_until = null` for a modifier of product 001 at branch 001, then call both functions with the same one-line cart and `modifier_ids`.
- Impact: when online payment is on, a customer can pay for an option the branch has switched off (the kitchen is then handed an order it cannot make, with money already taken), and a product that has just come back is refused at online checkout until the next sweep. Cash orders are unaffected. Online payment is off in the chain defaults and is frozen under CLAUDE.md section 6, so nothing is reachable today.
- Confidence: confirmed for the cause and the behaviour on the local chain; whether `begin_checkout_session` or `insert_order_from_snapshot` re-checks modifiers is unknown beyond the grep above (no other function that creates an order mentions the table)
- Suggested fix: make `compute_order_snapshot` carry the same two checks, and add a parity test that runs both functions over a closed and an expired-snooze fixture. This is a money-path function, so it sits behind the payment freeze in CLAUDE.md section 6.
- Live step implied: a migration redefining the money-path function (owner approval by version, section 5); no deploy.
- Fixed since the pinned commit: no. Current tree `supabase/migrations/20260924120000_place_order_variant_availability.sql:655` is the last definition of `compute_order_snapshot`; it adds a tier snooze check but not the product expiry or modifier availability, and `supabase/migrations/20261019120000_loyalty_points_reservation.sql:495` adds the modifier check to `place_order` only.

### F-DBM-22-S004 verify_operations_alert_dispatch_signature raises on an infinite timestamp, contradicting its own comment that malformed input is a denial and never an exception

- Severity: low
- Aspect: inputs (5.1 lens 2), failure handling, truth of comments
- Where: supabase/migrations/20260903130000_operations_alert_dispatch_scheduler.sql:97-106 (function `public.verify_operations_alert_dispatch_signature`); same copy in supabase/migrations/20260928120000_admin_push_closure_notifications.sql (`verify_admin_push_dispatch_signature`, "identical in shape")
- Effective: yes
- What is wrong: the cast `p_timestamp::timestamptz` sits inside a `begin ... exception when others then return false` block, but the subtraction `now() - v_when` at line 104 is outside it. The strings `infinity` and `-infinity` cast successfully and then make the subtraction raise `cannot subtract infinite timestamps`. The comment at lines 97-98 says "A malformed timestamp is a denial, not an exception: this runs on an unauthenticated path and must not turn attacker input into a 500."
- Evidence: local call `select public.verify_operations_alert_dispatch_signature('n','infinity','s')` failed with `ERROR: cannot subtract infinite timestamps ... line 23 at IF`; the same call with `epoch` and with `not a time` returned false (controls). The Edge Function (`supabase/functions/operations-alert-dispatch/index.ts`, signature gate) maps an RPC error to HTTP 500 `signature check failed` rather than 401.
- How to reproduce or confirm: call the function with a non-empty nonce, the timestamp `infinity` and a non-empty signature, on a clone.
- Impact: an unauthenticated caller can make the endpoint answer 500 and write an error to the database log by sending three non-empty headers. It is not an authentication bypass (the call still ends in an error, never in `true`), and it is not reachable beyond the nuisance level; severity is low.
- Confidence: confirmed (executed locally)
- Suggested fix: test `isfinite(v_when)` before the subtraction, or move the age check inside the guarded block.
- Live step implied: a migration redefining both verifier functions (owner approval by version); the admin-push copy belongs to a later package and should be fixed with it.
- Fixed since the pinned commit: no (`supabase/migrations/20260903130000_operations_alert_dispatch_scheduler.sql:100-104` unchanged in the current tree; the admin-push copy is also unchanged).

### F-DBM-22-S005 The email-dispatch header lists a "known limitation" that does not exist

- Severity: low
- Aspect: truth of comments and names (5.1 lens 8)
- Where: supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:45-49
- Effective: yes (comment only)
- What is wrong: the header says `operations_alert_settings_safe()` is not redefined, so `dispatch_language` and `dispatch_min_severity` "are settable through the RPC but not returned by it", and the console "cannot yet display them". The projection is `select to_jsonb(p) - 'updated_by'`, which returns every column of the row, including the two new ones.
- Evidence: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:2367-2374` defines it as `select to_jsonb(p) - 'updated_by';`. On the chain clone `select public.operations_alert_settings_safe(s) ? 'dispatch_language' from public.operations_alert_settings s` returned true.
- How to reproduce or confirm: the query above.
- Impact: a maintainer reading the header may plan a redundant "widen the projection" change, or tell the owner the console cannot show these settings when the API does return them. No behaviour is wrong.
- Confidence: confirmed
- Suggested fix: correct the comment (a note in the next migration or in `docs/`; a migration file already applied should not be edited).
- Live step implied: none.
- Fixed since the pinned commit: no (the header text is unchanged in the current tree; documentation only).

### F-DBM-22-S006 Superseded definition of place_order credited spendable loyalty points at order creation, before payment or delivery

- Severity: low
- Aspect: money and time (5.1 lens 7), money path (5.2), superseded definitions that may have run on real data
- Where: supabase/migrations/20260907120000_loyalty_pickup_only.sql:395-397 (`v_points_earned := floor(v_total * v_per_riyal)`), :502-517 (profile balance raised by `v_points_earned` and a spendable `'earn'` ledger row written at creation); same pattern in the derived `compute_order_snapshot` preview, :768-770
- Effective: no
- What is wrong: in this definition a cash or online order earns points as soon as it is placed: `loyalty_points = greatest(0, v_bal_start - v_loyalty_redeemed + v_points_earned)` and a type `earn` row, with no dependence on the order being paid, collected or delivered. A customer could place an order, redeem the new points on the next one, and cancel or never collect. It also earns on the delivery fee and VAT, which the header states is deliberate.
- Evidence: lines 502-517 quoted above. The test `supabase/tests/loyalty_pickup_only_test.sql` expects type `earn_pending`, which this definition does not write, because the suite runs against the chain where later migrations have replaced it. In the chain clone the effective `place_order` and `insert_order_from_snapshot` both reference `earn_pending` (position check true for both).
- How to reproduce or confirm: the hand and function runs in the arithmetic table above (order A earned 64 points at creation on the loyalty file's own function); for the live window, owner-side read of `loyalty_transactions` between the 2026-09-09 apply and the 2026-09-14 apply, not done here (no live access).
- Impact: bounded to the five days this definition was live; CLAUDE.md section 8 records that applying the later fix credited nobody and that earn rows stayed unchanged. Whether any points were minted in that window by a never-collected order is unknown from here.
- Confidence: confirmed for the code; likely already known (it is audit finding 1.1 in CLAUDE.md section 8)
- Suggested fix: none needed in code; the replacement definitions already defer earning.
- Live step implied: none.
- Fixed since the pinned commit: not applicable. It was superseded before the pinned commit by `supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql` (place_order) and `supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql` (snapshot path), both present in the pinned tree.
