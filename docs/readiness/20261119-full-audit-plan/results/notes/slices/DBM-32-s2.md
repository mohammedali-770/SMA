# DBM-32 slice 2: `supabase/migrations/20261003120000_moyasar_only_payments.sql` lines 1890-2299

Range read: 1890-2299

Read from disk in the audit worktree, in consecutive ranges with no gap:
1890-2100, 2101-2299 (2299 is the last line, `wc -l` prints 2299). File
sha256 prefix `c0fe06f4a45f`, git blob `07a2adfece37`, both matching the
ledger and slice 1. Lines 1820-1889 (the `$verify$` declarations and
assertions 6.1-6.4 opening) and 140-206 (the ordering guard) were re-read for
context only; they are slice 1's range.

This part of the file is: the rest of the `$verify$` self-verification block
(6.4 "no Tap left", 6.5 refund gate and refund fallback as statements, 6.6 the
loyalty guard in place and order, 6.6b the 1.00 SAR minimum in both attempt
RPCs, 6.6c the 50-per-line cap, 6.7 the payment health predicate and the
25-code-point trim set, 6.8 a real call of the snapshot with coherence checks
on the payment card, 6.9 both rendered alert labels, 6.10 comments no longer
naming Tap, 6.11 the money-path pair, ending 2113); section 7, the
`$confirm_pre$` pre-image guard (2149-2168) and the re-emitted
`public.confirm_order_payment` with the new "already paid by another payment"
refusal (2170-2233); section 8, the `$confirm_verify$` block (2241-2299).

Checked against:

- **The "derived, not retyped" claim (2139-2140).** `diff` of
  `20260827120000_lazywait_delivery_sync.sql:207-262` against this file's
  2170-2233: exactly two hunks, the inserted refusal (2197-2203) and the
  revoke/grant pair (2232-2233, which the source file carries elsewhere).
  True.
- **Recorded fingerprints, recomputed.** From the source file, the body
  between `as $$` and the closing `$$`: `md5` `be300a59dc5d` (1724 chars),
  and comment-stripped, whitespace-collapsed, btrimmed (the pre-check's own
  expression) `6a0ae6eb9963`, which equals the value at 2161 and 2142 and in
  `docs/MIGRATIONS.md` row 115 and §55. This file's body: `md5(prosrc)`
  `9b60284bda25` (2123 chars), equal to the §55 table row for
  `confirm_order_payment`. On a clone of `sma_chain_template`
  (`audit_dbm_32_s2_1`, dropped afterwards) the effective function hashes
  `9b60284bda25` / 2123 by `md5(prosrc)` and `6aea1c3ae258` by
  `md5(pg_get_functiondef)`, both equal to §55; header `prosecdef` true,
  `provolatile` v, `proconfig` `{search_path=public}`; `proacl`
  `{service_role=X, owner=X}`, so `anon` and `authenticated` hold nothing,
  matching "same ACL" (2145). Its own normalized hash is `94ac444ae788`,
  which matters for D2-3.
- **Effective?** `grep -n "function public.confirm_order_payment("
  supabase/migrations/*.sql` finds 20260707121300:75, 20260709140000:383,
  20260827120000:207 (known positives) and this file's 2170, and nothing
  later; later files mention the function only in comments
  (20261012120000:64, 20261013120000:760/950, 20261016120000:919,
  20261018120000:34). So this definition is the effective one.
- **The refusal, executed.** `orders.payment_status` is the enum
  `{pending, paid}` (read on the clone), so `= 'paid'` covers every paid
  state. A real two-session race on the clone: session A called
  `confirm_order_payment(order, 'moyasar', 'pay_race_A', 57.50)` on a
  delivery order and held its transaction 3 s; session B, started 1 s later
  with `pay_race_B`, blocked on the row lock, then raised `ERROR:
  order_already_paid_by_another_payment` / `DETAIL: order c0000000-…` after A
  committed. Result: one `payment_records` row (`pay_race_A`, paid, 57.50),
  order `paid`, `lazywait_sync_state` released `awaiting_payment` →
  `pending`. The comment's claim (2128-2133, 2197-2199) holds: under READ
  COMMITTED the `for update` re-reads the committed row. The paired suite
  `moyasar_only_payments_test.sql` CASE 4 proves the decision only
  sequentially (D2-2).
- **Caller.** `supabase/functions/_shared/moyasarVerify.ts:432-488`: the
  order-first path reads paid rows, stamps `provider_ref` onto its attempt
  (`stampPaymentRef`, 143-158), calls the RPC, and maps the P0001 message to
  a duplicate record via `isOrderAlreadyPaidByAnother`
  (`_shared/moyasar.ts:1024-1031`, which tests `code = 'P0001'` and the
  message substring — the exact text raised at 2201). Consistent.
- **Money, three worked orders through the effective function** (amount is
  compared with `is distinct from` on `numeric`, SAR major units; the caller
  passes `paidMajor`): pickup total 42.00 paid 42 → `paid`, sync state
  `awaiting_payment` → `pending`; delivery total 57.50 paid 57.50 → `paid`
  (the race order above); a coupon + loyalty + comp order (subtotal 30.00,
  `discount_amount` 3.00, `loyalty_discount_amount` 10.00,
  `comp_discount_amount` 16.00, total 1.00) paid 1.0 → `paid`, one paid row
  of 1.00; the same shape paid 0.99 → `Payment amount 0.99 does not match
  order total 1.00`. The function does not compute any total; it trusts
  `orders.total`, so the worked-order arithmetic for the totals themselves
  belongs to the packages defining `place_order` /
  `insert_order_from_snapshot`.
- **Assertions in 6.4-6.11 and section 8, each asked "what makes it fail".**
  6.4 `string_agg` over `prosrc ~* '\mtap'` is NULL only when no body
  matches, so it fails on any Tap word. 6.5 and 6.6-6.6c match against
  comment-stripped bodies (`regexp_replace(prosrc, '--[^\n]*', …)`), so a
  comment cannot satisfy them, and the positions are ordered with strict
  `<`, so a missing anchor (position 0) fails. 6.8 lists the states the
  card can produce (`not_configured`, `disabled`, `failing`, `degraded`,
  `not_monitored`, from the `case` at 1059-1066) and rejects
  `unavailable`; `enabled`/`configured` are `coalesce`d to booleans at
  1015-1017, so the `jsonb_typeof` check cannot see a NULL. 6.9 uses
  `is distinct from`. 6.11 and section 8 check cardinality before reading a
  body, and use `is distinct from`. 6.10 evaluates to NULL (passes) if a
  comment is missing, but this file sets all four comments, so that is not
  a gap. Section 8's position checks (2268-2279) are against the
  comment-stripped, collapsed body and pin the order early return < refusal
  < amount check.
- **`\u` escapes (2017-2019, 25 of the file's 50).** `docs/MIGRATIONS.md`
  row 115 records that the inline transport decoded the 40 escapes at or
  above U+0020 in both the function body and this assertion. Simulated on
  the clone with a script that decodes exactly those escapes in lines
  589-1716 and 2015-2022 (8 decoded code points counted in the generated
  file): the 6.7 trim assertion passes both as written and decoded. The
  reason is that `pg_proc.prosrc` has collation `"C"` (read from
  `pg_attribute.attcollation`), so `\s+` in the collapse is ASCII-only and
  the decoded spaces survive unchanged on both sides. No finding. (This
  session's own tool transport also decodes `\uXXXX` in command text; the
  simulation was written without any literal escape for that reason.)
- **Early return without order binding (2190-2195).** The `exists` looks up
  `(provider, provider_ref, status = 'paid')` with no `order_id`, so a ref
  paid on order X makes a call for order Y return Y unchanged and unpaid
  with no error. Executed on the clone: `'c5 via c4 ref|pending|1.00'`.
  Unreachable through the only caller (D2-4).

## Schema state (objects in lines 1890-2299)

| Kind                 | Name                                                                | Here      | Effective?                                                                                    |
| -------------------- | ------------------------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------- |
| do block (verify)    | `$verify$` remainder, assertions 6.4-6.11                           | 1890-2113 | n/a (apply-time)                                                                              |
| do block (guard)     | `$confirm_pre$` pre-image check                                     | 2149-2168 | n/a (apply-time)                                                                              |
| function             | `public.confirm_order_payment(uuid,text,text,numeric,jsonb)`        | 2170-2230 | yes: no later `function public.confirm_order_payment(` in supabase/migrations                 |
| revoke               | all on that function from `public, anon, authenticated`             | 2232      | yes                                                                                           |
| grant                | execute on that function to `service_role`                          | 2233      | yes                                                                                           |
| do block (verify)    | `$confirm_verify$`                                                  | 2241-2299 | n/a (apply-time)                                                                              |

Writes performed by the function: `insert into public.payment_records`
(2206, `failed`, rolled back by 2208 — D2-1; 2211, `paid`, upsert on the
partial unique index `payment_records_provider_ref_idx (provider,
provider_ref) where provider_ref is not null`) and `update public.orders`
(2216, `payment_status`, `payment_provider`, `paid_at`, and the
`awaiting_payment` → `pending` sync release). No table, policy, index,
trigger, cron job or Vault secret is created, altered or dropped in this
slice. No `net.http_*` call. The file itself writes no data.

State machine touched: `orders.payment_status` `pending` → `paid`, made only
here (for the order-first flow), under `for update`; a second transition
attempt from `paid` is now refused. `lazywait_sync_state`
`awaiting_payment` → `pending` on the same update.

## Unit verdicts

```
supabase/migrations/20261003120000_moyasar_only_payments.sql	2149	findings	D2-3
supabase/migrations/20261003120000_moyasar_only_payments.sql	2170	findings	D2-1,D2-4
supabase/migrations/20261003120000_moyasar_only_payments.sql	2206	findings	D2-1
supabase/migrations/20261003120000_moyasar_only_payments.sql	2211	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	2216	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	2232	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	2233	clean
supabase/migrations/20261003120000_moyasar_only_payments.sql	2241	findings	D2-2
```

The unit at 1820 (the `$verify$` block) is slice 1's line; for its lines
1890-2113 read here, no finding: every assertion in that span can fail on
the input it names (see "Assertions" above). Its consolidated verdict is
slice 1's.

## Draft findings

### D2-1 The amount-mismatch branch's `failed` row is rolled back by the raise beside it, and on the real path it collides with the stamped attempt first

- Severity: low
- Aspect: correctness, X03 payments and refunds, X16 observability
- Where: supabase/migrations/20261003120000_moyasar_only_payments.sql:2205-2209 (`public.confirm_order_payment`); carried unchanged from 20260707121300_payments_and_sync.sql:103-108, 20260709140000 and 20260827120000
- Effective: yes (no later definition of `confirm_order_payment`)
- What is wrong: `if p_amount is distinct from v_order.total then insert into public.payment_records (…) values (…, 'failed', coalesce(p_amount, 0), p_raw); raise exception 'Payment amount % does not match order total %' …`. Nothing in the function catches the exception, so the raise rolls back the insert; the `failed` row can never persist. On the order-first path the caller stamps `provider_ref` onto its `initiated` attempt before calling (`moyasarVerify.ts:455-470`), so the insert, which has no `on conflict`, violates `payment_records_provider_ref_idx` and the caller sees a unique violation instead of the named mismatch message. Same dead-write pattern as D1-4 in slice 1.
- Evidence: on the clone, order total 42.00, `confirm_order_payment(…, 'pay_mismatch', 41.00)` → `ERROR: Payment amount 41.00 does not match order total 42.00`, then `failed rows after mismatch: 0`. With an `initiated` row already carrying `pay_stamped`: `ERROR: duplicate key value violates unique constraint "payment_records_provider_ref_idx"` raised from the `insert … 'failed'` statement (function line 26), and the attempt stays `initiated`.
- How to reproduce or confirm: clone `sma_chain_template`; insert a pending online order with total 42.00; call `confirm_order_payment` with 41.00; count `payment_records` for the order (0). Repeat after inserting an `initiated` row with the same `provider_ref`.
- Impact: no money moves (the order stays unpaid in both cases). The intended audit trail of a mismatched payment is never written by this function, and the error text differs by path. Reachability is low: the caller refuses a payment whose amount does not match the invoice before calling (`moyasarVerify.ts:520-535`, `verification_mismatch`), and logs `confirm_failed` to `integration_sync_logs` on any RPC error (`moyasarVerify.ts:485-492`).
- Confidence: confirmed (executed locally on the effective chain).
- Suggested fix: drop the dead insert, or record the mismatch in a way that survives (return a refusal value instead of raising, or let the caller write the record, as it already does for duplicates).
- Live step implied: a migration apply (payment path, §5/§6) if changed; none if only documented.

### D2-2 The comments say the concurrent race is proven by the paired SQL suite; the suite runs it sequentially and points to a race script that is not in the repository

- Severity: low
- Aspect: X17 documentation truth, tests (§5.1 lens 10), X09 concurrency
- Where: supabase/migrations/20261003120000_moyasar_only_payments.sql:2124-2125 ("Reproduced on the local chain (two paid rows, MULTIPLE_SUCCESSFUL_CAPTURES opened by the watchdog)") and :2238-2239 ("Behaviour (refusal, replay, race) is proven by supabase/tests/moyasar_only_payments_test.sql on the local chain"); supabase/tests/moyasar_only_payments_test.sql:180-187
- Effective: yes (comments of the effective file; the behaviour itself is correct)
- What is wrong: the suite's CASE 4 says of itself "this case pins the decision itself, sequentially, and the local race repro (order_race_repro.ts) drove it concurrently through the real handlers" (test :184-186). `git ls-files | grep -i order_race_repro` prints nothing (the same pipeline finds `supabase/tests/moyasar_only_payments_test.sql`, so the search works). So no committed test exercises two concurrent confirmations; the migration's "race is proven by" sentence is not true of the suite it names. The pre-fix reproduction at 2124-2125 cannot be re-run from the tree for the same reason.
- Evidence: the quoted lines; the empty `git ls-files` result; CASE 4 (test :188-271) runs every call in one transaction.
- How to reproduce or confirm: run the two-session race in this note's "The refusal, executed" bullet on a clone; it passes today, which is the behaviour the missing test would pin.
- Impact: the concurrency property that closes duplicate captures on order-first orders (`for update` plus the paid check) has no regression test. A later re-emission that moved the paid check before the lock, or read `payment_status` from an earlier snapshot, would pass CASE 4 and the file's position assertions. Graded low rather than medium because the decision is tested sequentially, the position check in section 8 pins its place after `for update`, and the race was executed here and passes.
- Confidence: confirmed for the absence of the script and the sequential nature of the suite; the 2124-2125 historical reproduction is unverifiable from the tree.
- Suggested fix: commit a concurrent case (two connections, for example with `dblink` or a small harness script run in CI), or reword both comments to say the race was shown by an uncommitted script.
- Live step implied: none.

### D2-3 Section 7's pre-image check accepts only the replaced body, so the file refuses a re-apply, after sections 0-6 have already run

- Severity: info
- Aspect: the migration as a file (§5.2), X18 change control
- Where: supabase/migrations/20261003120000_moyasar_only_payments.sql:2149-2168 (`do $confirm_pre$`), against the post-image 2170-2230
- Effective: n/a for runtime; yes for any replay of this file
- What is wrong: the block raises unless the live `confirm_order_payment` normalizes to `6a0ae6eb9963` (the 20260827120000 body). This file's own body normalizes to `94ac444ae788` (computed on the clone with the block's exact expression), so applying the file a second time raises `confirm_order_payment is not the 20260827120000 body` at line 2164. Sections 0-6 (five function replacements and their verification) precede it. Under `apply_migration`, which runs a file in one transaction, the whole re-apply rolls back; run statement by statement (for example `psql` without `--single-transaction`), sections 0-6 would commit and section 7 would not. `20261012120000_cancelled_orders_guard.sql:77-79` shows the repository's other pattern, which accepts "this file's own (a re-apply)".
- Evidence: the recomputed hashes in this note; the quoted check at 2160-2166.
- How to reproduce or confirm: on a database at this file's post-state, run the block at 2149-2168 alone; it raises with `normalized md5 94ac444ae788…`.
- Impact: fail-closed; nothing is overwritten. Only a replay of the chain (a new environment, a rebuilt harness) through a non-transactional runner would be left half-applied. Recorded because §5.2 asks whether each file is idempotent on re-apply.
- Confidence: confirmed by computation; not executed as a full re-apply, because the clone holds later redefinitions of three of the section 0-6 functions, which a re-apply would revert.
- Suggested fix: none needed; if the file is ever re-emitted, accept either the pre-image or its own post-image, as 20261012120000 does.
- Live step implied: none.

### D2-4 The early return matches a paid payment by reference alone, not by order, and returns the order unpaid with no error

- Severity: info
- Aspect: X03 payments, defence in depth, correctness
- Where: supabase/migrations/20261003120000_moyasar_only_payments.sql:2190-2195 (`public.confirm_order_payment`); pre-existing since 20260707121300:96-100
- Effective: yes
- What is wrong: `if p_provider_ref is not null and exists (select 1 from public.payment_records where provider = p_provider and provider_ref = p_provider_ref and status = 'paid') then return v_order;` has no `order_id = p_order_id`. A payment id already paid on order X, passed for order Y, returns Y's row as read (unpaid) and raises nothing. The order-first caller treats any non-error return as success: after the RPC it sets `orderId` and returns `{ outcome: 'paid', paid: true }` without reading the returned `payment_status` (`moyasarVerify.ts:472-491`, 517).
- Evidence: on the clone, order c4 paid with `pay_w1`; `confirm_order_payment(<c5>, 'moyasar', 'pay_w1', 1.00)` printed `c5 via c4 ref|pending|1.00` with no error.
- How to reproduce or confirm: as in Evidence, on a clone.
- Impact: none reachable found. The caller first stamps the payment id onto Y's own attempt; the unique index `payment_records_provider_ref_idx (provider, provider_ref)` makes that stamp fail when X's row already holds the id, and `stampPaymentRef` then returns `unknown` and the caller answers `pending` (`moyasarVerify.ts:146-157`, 461-469). The caller also checks the payment is bound to the attempt's invoice before confirming. Recorded because the function's own contract ("returns the order, paid") is weaker than its name, and the caller relies on it.
- Confidence: confirmed for the function; the unreachability is likely, from reading the single caller (`grep -rn "confirm_order_payment" supabase/functions` lists only `moyasarVerify.ts:472` as a call).
- Suggested fix: add `and order_id = p_order_id` to the early return, or have the caller check the returned `payment_status`.
- Live step implied: a migration apply (payment path) or a function deploy, if changed.
