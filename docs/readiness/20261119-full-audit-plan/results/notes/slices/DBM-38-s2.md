# DBM-38 slice 2: `supabase/migrations/20261016120000_refund_retry_backoff.sql` lines 1723-2718

Range read: 1723-2718

Read from disk in the audit worktree in consecutive ranges with no gap:
1723-1972, 1973-2222, 2223-2482, 2483-2718. The slice 1 notes
(`results/notes/slices/DBM-38-s1.md`) were read first for context. Lines
1163-1175 (the function header and first declarations) and 1253-1286 (the
order-flow and branch-availability declarations) were re-read as context for
the body in this slice. They belong to slice 1 and are not claimed here.

This part of the file is the second half of
`operations_health_snapshot_internal()`, re-emitted whole by this migration
from `20261013120000`. It covers:

- the end of the push card: the 24-hour failed-delivery and failed-event
  counts and the latest log time (1723-1747);
- the email card (1749-1785) and the OTP/WhatsApp card (1787-1832), both
  configuration only;
- the order-flow card with its trailing weekly-window baseline (1834-1916);
- the branch-availability card, with the variant-availability arm and the
  overdue-restore union (1918-2023);
- the `v_systems` payload (2025-2188), the attention list (2190-2271), the
  counts and the overall state (2273-2310);
- the grants (2314-2317) and the function comment (2319-2320);
- self-verification part 1 (`do $verify$`, 2329-2486): structure, grants and
  the money-path hashes;
- self-verification part 2 (`do $probe$`, 2508-2699): outcomes on fixtures
  inside a sub-transaction aborted by a sentinel, with the rollback proven
  afterwards;
- the rollback recipe, which is a comment (2701-2718).

Checked against:

- **Effective definition.** `grep -ln "function public.operations_health_snapshot_internal("`
  over `supabase/migrations/*.sql` lists `20261003120000`, `20261013120000` and
  this file last. `grep -c operations_health_snapshot_internal` gives 0 for
  `20261017120000_advisor_fixes.sql` and 0 for
  `20261018120000_refund_cancelled_paid_orders.sql`. The body, the grants at
  2314-2316 and the comment at 2319 are therefore all effective. The last
  `comment on function` for it is this file's line 2319; the previous one is
  `20261013120000:2137`.
- **Catalog state, on clone `audit_dbm_38_2` of `sma_chain_template`.** The
  clone was dropped afterwards. `proacl` reads
  `{service_role=X/root,root=X/root}`, `prosecdef` is t, `proconfig` is
  `{search_path=public}` and `provolatile` is `s`. `md5(pg_get_functiondef)`
  is `f05b56e7a72e`. The revoke at 2314 names `public, anon, authenticated`,
  so the project's default-ACL trap (CLAUDE.md §8) does not apply. The
  function is `stable` and every statement in it is a `select`. It writes
  nothing.
- **Money-path hashes (2462-2484).** On the full chain clone,
  `md5(pg_get_functiondef)` is `12b6816d256c` for `place_order` and
  `22e2d4293545` for `compute_order_snapshot`. Each has one overload. These
  match the values the block asserts and the CLAUDE.md §8 baseline. No
  definition in this slice computes a price, total, discount, loyalty or comp,
  so the three worked orders §5.2 asks for do not apply here. That is
  recorded as not applicable, not skipped. The only amounts are fixture
  `subtotal`/`total` values (50, 40, ... 14) and refund `amount` values that
  match them. Nothing here does arithmetic on them.
- **Self-verification, executed.** Both `do` blocks (2329-2486 and 2508-2699)
  were run verbatim inside `begin ... rollback` on the clone, and both passed.
  `order_number_seq` read `21|t` before and after the run, and no
  `ZZPROBE-RB-%` order survived. So the claim at 2493-2494 ("no SM- number is
  burnt") holds. `set_order_number` calls `nextval` only when `order_number`
  is null or empty. No trigger on `branches`, `orders` or `order_refunds`
  calls `net.http_*`, `dblink` or `pg_notify`: a regex over the trigger
  functions found none. The probe therefore has no effect outside the
  transaction except the id-sequence advances the comment at 2494-2495
  admits.
- **Can the checks fail? Five mutants were run.** In each, a mutated
  function was created inside the same transaction before both blocks, and
  every mutant was killed:
  - M1: `REFUND_STUCK` removed from the payment card's list. Killed by part 1
    at 2458.
  - M2: the back-off changed to `refund_retry_delay(attempt_count + 1)`.
    Killed by part 1 at 2424.
  - M3: R18's critical threshold set to 23 hours. Killed by the probe at 2648.
  - M4: R18's floor set to 50 minutes. Killed by the probe at 2642.
  - M5: the list entry renamed `REFUND_STUCKX`, with the comment naming
    `REFUND_STUCK` left in place. Killed at 2458, because comments are
    stripped first (2456), so a comment cannot satisfy the check.
- **Paired suites, on the clone.** Each was run with
  `psql -v ON_ERROR_STOP=1 -f`, and each exited 0:
  - `supabase/tests/refund_retry_backoff_test.sql`;
  - `health_card_variant_coverage_test.sql`;
  - `order_flow_health_card_test.sql` (prints "ALL CASES PASSED");
  - `branch_availability_health_card_test.sql` (prints "ALL BRANCH
    AVAILABILITY HEALTH CARD CASES PASSED");
  - `payment_refund_visibility_test.sql`.
- **Comments checked against code.**
  - The function comment at 2320 was read against the slice 1 body: the
    payment card checks the `sk_live_`/`sk_test_` prefix at 1563 and the
    webhook token at 1568-1570, the `provider_ref is not null` filter is at
    1613, `open_unverified_24h` is filled at 1624, and `REFUND_STUCK` is in
    the incident list at 1659. All match.
  - "expected_jobs 6 / critical 3 / automation 3" at 2177-2182 matches the
    six-row allowlist at 1330-1335. Slice 1's D1-1 covers the worker that
    list omits.
  - The rollback recipe at 2704-2711 names the previous definer of each
    function correctly. `grep -ln "function public.<name>("` gives:
    `finalize_order_refund` in `20260724120000` and this file;
    `claim_order_refund` and `order_integrity_watchdog` last in
    `20261013120000` before this file; `operations_health_snapshot_internal`
    likewise.
  - The claim at 2717-2718, that R18 incidents resolve after two scans once
    the rule is gone, holds by reading. In
    `20261013120000:852-865`, step (c) resolves any active incident that was
    not detected, whose rule is not disabled, after two clean counts.
  - The email comment (1752-1756) and the OTP comment (1790-1802) were
    checked against the runtime code they claim to mirror. See D2-1 and D2-2.
- **Indexes (X15).** `orders_created_at_idx (created_at DESC)` serves the
  order-flow counts (1858-1899). `bar_started_idx` and the pkey serve the
  ledger reads (1993-1998). `bva_snoozed_until_idx` serves the variant arm.
  `notification_log` has only its pkey and two partial unique indexes, so the
  push reads at 1726-1735 are sequential scans (D2-3).
- **Probe under concurrency (§5.2 queues).** `v_foreign` (2548) excludes
  every real `pending` refund that is visible when the probe starts. A real
  refund committed by another session after 2548 could be returned by one of
  the probe's claims. The probe would then raise at 2557 or 2573, and the
  whole apply would roll back. That aborts the apply. It does not claim the
  refund, so it is not recorded as a finding. The migration is recorded as
  applied (`docs/MIGRATIONS.md:1777`, ledger row 121), so this is history.

## Schema state (objects this slice creates, alters, drops or grants on)

| Kind     | Name                                                                  | file:line          | Effective                                                             |
| -------- | --------------------------------------------------------------------- | ------------------ | --------------------------------------------------------------------- |
| function | `public.operations_health_snapshot_internal()` body, second half      | 1723-2312          | yes (no later definer, see above)                                     |
| revoke   | `operations_health_snapshot_internal()` from public, anon, authenticated | 2314            | yes                                                                   |
| grant    | `operations_health_snapshot_internal()` execute to service_role       | 2316               | yes                                                                   |
| comment  | function `public.operations_health_snapshot_internal()`               | 2319               | yes                                                                   |
| do block | `$verify$`: read-only catalog assertions                              | 2329               | n/a (writes nothing)                                                  |
| do block | `$probe$`: fixtures in a sub-transaction, rolled back and proven      | 2508               | n/a (no persistent write; id sequences of the event and run tables advance) |

The probe writes, all rolled back:

- `public.branches` (2534);
- `public.orders` (2537);
- `public.order_refunds` (2551, 2576, 2594, 2598, 2659);
- `public.order_integrity_incidents` (2653).

It also causes writes, through the functions it calls, to
`order_integrity_runs`, `order_integrity_incidents`,
`order_integrity_alert_outbox` and `order_change_events`. The same rollback
removes them. The persistent residue is the id-sequence advance that
2494-2495 states.

## Unit verdicts

```
supabase/migrations/20261016120000_refund_retry_backoff.sql	2314	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	2316	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	2329	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	2508	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	2534	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	2537	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	2551	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	2576	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	2594	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	2598	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	2653	clean
supabase/migrations/20261016120000_refund_retry_backoff.sql	2659	clean
```

No unit in `units.tsv` starts between 1723 and 2313. The function body in
this slice belongs to the unit at line 1163, which is slice 1's. For
consolidation: that unit should also carry D2-1, D2-2 and D2-3 from this
slice, in addition to slice 1's D1-1 and D1-5.

## Draft findings

### D2-1 The email card's trim set contains the letter `v`, not a vertical tab

- Severity: low
- Aspect: X16 Observability and operations; X17 Documentation truth
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:1761-1762`
  (`operations_health_snapshot_internal`, email card). The same literal is
  carried in every earlier definer: `grep` finds
  `E' \t\n\r\f\v'` in 11 migrations, 2 of them in this file.
- Effective: yes
- What is wrong: in a PostgreSQL `E''` string, `\v` is not a recognised
  escape, so it means the letter `v`. The intended vertical tab is never in
  the set. `btrim(public_config->>'host', E' \t\n\r\f\v')` therefore strips
  leading and trailing `v` characters and leaves vertical tabs in place. The
  comment at 1752-1753 says the check "mirrors the runtime SMTP readiness
  (email-test-config)". That code uses JavaScript `trim()`
  (`supabase/functions/email-test-config/index.ts:22`,
  `v.trim().length > 0`), which removes U+000B and never removes a letter.
  This is the same defect DBM-36 recorded as D1-5 on `20261013120000`,
  carried here into the effective definition.
- Evidence: on the clone, `select E' \t\n\r\f\v' = E' \t\n\r\f' || 'v', length(E'\v'), E'\v'`
  returned `t|1|v`. `btrim('vmail.example.vv', E' \t\n\r\f\v')` returned
  `mail.example.`. For the value `'v'`,
  `nullif(btrim(..., E' \t\n\r\f\v'),'') is null` was `t`, so a host of `v`
  reads not configured. For `chr(11)` it was `f`, so a host that is only a
  vertical tab reads configured.
- How to reproduce or confirm: on any local database, run
  `select nullif(btrim('v', E' \t\n\r\f\v'),'') is null, nullif(btrim(chr(11), E' \t\n\r\f\v'),'') is null;`.
  The result is `t|f`, the reverse of what JavaScript `trim()` decides.
- Impact: only the `configured` flag on a non-critical card changes. Two
  values are misjudged: a host or sender made only of `v` characters and
  whitespace, and one made only of vertical tabs. Neither is a realistic
  SMTP setting, and the card never sends mail.
- Confidence: confirmed by execution.
- Suggested fix: write `chr(11)` or `E'\x0B'` in place of `\v` the next time
  this function is re-emitted. Merge with DBM-36 D1-5.
- Live step implied: a migration apply when the function is next redefined
  (§5).

### D2-2 The email and OTP cards' "mirrors the runtime" comments no longer describe the runtime

- Severity: low
- Aspect: X17 Documentation truth; X16 Observability and operations; X11
  Client and server contracts
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:1752-1756`
  and `:1758-1762` (email card); `:1790-1802` and `:1804-1810` (OTP card).
  The runtime code is at `supabase/functions/_shared/smtpTarget.ts:99-122`,
  `supabase/functions/_shared/whatsappSend.ts:59`, `:97-98` and `:104-115`.
- Effective: yes
- What is wrong: three separate drifts.
  - Email: the comment names `email-test-config` as the readiness the card
    mirrors. The sender that actually delivers mail,
    `operations-alert-dispatch`, goes through `parseSmtpTarget`. That guard
    also refuses an IP literal or private name, an invalid hostname, a port
    outside the mail ports, and a host outside `SMTP_ALLOWED_HOSTS`
    (`smtpTarget.ts:116-120`). So the card can read `configured` and
    `not_monitored` for a target every send refuses.
  - OTP, type: the card tests `nullif(public_config->>'phone_number_id','')`.
    `->>` turns a JSON number into text. The resolver's `str()`
    (`whatsappSend.ts:59`,
    `typeof v === 'string' ? v : ''`) turns it into `''`, and then
    `resolveWhatsAppConfig` returns null (`:115`). The comment says
    "presence ... is the correct mirror", and that is not true for a
    non-string value.
  - OTP, references: the comment cites `_shared/whatsappSend.ts:71,62` for
    `resolveWhatsAppConfig` and `getOtpPepper`. In the pinned tree those are
    at lines 104 and 97. Line 62 is blank and line 71 is `maxAttempts`.
- Evidence:
  `select '{"phone_number_id":123}'::jsonb->>'phone_number_id'` on the clone
  returned `123`. The quoted lines were read in the pinned tree.
  `grep -rln parseSmtpTarget supabase/functions` (excluding tests) lists
  `operations-alert-dispatch/index.ts` and `_shared/smtpTarget.ts`.
- How to reproduce or confirm: on a clone, set the `email` row of
  `integration_settings` to enabled with `public_config`
  `{"host":"127.0.0.1","from_email":"a@b.c"}`, then call
  `operations_health_snapshot_internal()`. The email card reads
  `configured: true`, `not_monitored`, but `parseSmtpTarget` refuses the
  target with `SMTP_HOST_NOT_ROUTABLE`. The card half was executed on the
  clone inside `begin ... rollback`: it returned `not_monitored|true`. The
  refusal half is by reading `smtpTarget.ts:118` (`isIpLiteral(host)`).
- Impact: an operator reading Operations Health can believe email or OTP is
  set up when every send fails. Both cards are non-critical and say
  `not_monitored`, not `healthy`, so nothing is hidden behind a green state.
- Confidence: confirmed for all three. The OTP type difference and the stale
  references are confirmed by reading and a one-line query. For email, the
  card's reading was confirmed by execution and the guard's refusal by
  reading.
- Suggested fix: either reword the comments to say the cards check presence
  only, or make the email flag reuse the guard's rules (host shape and port
  set). Drop the line numbers from the OTP comment.
- Live step implied: none for a comment-only change. A migration apply (§5)
  if the flags change.

### D2-3 The push card scans all of `notification_log` three times per snapshot

- Severity: info
- Aspect: X15 Performance and cost
- Where: `supabase/migrations/20261016120000_refund_retry_backoff.sql:1726-1731`
  (24-hour failed counts), `:1733-1735` (`max(created_at)` with no filter),
  and slice 1's `:1713` (24-hour status counts)
- Effective: yes
- What is wrong: `notification_log` has no index on `created_at`. The clone
  lists only `notification_log_pkey`, `notification_log_order_status_uq` and
  `notification_log_pos_sync_uq`. Every snapshot therefore reads the whole
  table three times. The `operations-alerts-evaluator` cron runs every 5
  minutes (`*/5 * * * *` on the clone), and the console calls the snapshot
  too.
- Evidence: on the clone,
  `explain select max(created_at) from public.notification_log` gave
  `Aggregate -> Seq Scan on notification_log`.
- How to reproduce or confirm: run that `explain` on a clone, then insert
  enough rows to see the cost grow.
- Impact: none today at current volume. Cost grows linearly with every push
  sent, because nothing prunes the table. `grep -l "delete from public.notification_log"`
  over `supabase/migrations/*.sql` finds no file. The same pattern finds a
  known positive for `otp_challenges` (`20260715120000_account_deletion.sql`).
  On the clone, `prune_operational_run_history`'s body does not mention
  `notification_log`.
- Confidence: confirmed for the plan and for the absence of a prune by these
  searches. An `on delete cascade` from `orders` was not examined.
- Suggested fix: an index on `notification_log (created_at)` when one is next
  convenient.
- Live step implied: a migration apply (§5).
