# DBM-35 second read: findings

Package DBM-35 is one file, `supabase/migrations/20261012120000_cancelled_orders_guard.sql`
(842 lines, blob `b585863d8062`, pinned commit `fe53628`). Second, independent
read: every line 1 to 842, general lenses 5.1 and migration lenses 5.2. The
current-tree comparison copy is `auditcur3` at `50a2241`; the file is
byte-identical there (`diff -q` prints nothing), so "present today" for a defect
inside this file is the same answer as at the pinned commit.

Independence note: I did not open or read any result file. One `ls results` run
at the end, made to see whether the directory existed, printed the top-level
entry names (`INTERIM.md`, `coverage`, `cross`); I read none of them.

What the file does, in one paragraph: six function bodies, no table, no row, no
signature. A cancelled order is refused by `request_customer_pos_resend`, is not
claimed by `claim_lazywait_sync_batch` or `claim_lazywait_sync_one`, is not
enrolled for the POS-failure refund by `set_order_refund_enrollment`, and cannot
open a payment attempt through `begin_payment_attempt`. `place_customer_order`
refuses `online`. Then a self-verification block drives most of this inside an
aborted sub-transaction.

What I confirmed rather than assumed (all local, on a database built from the
pinned chain up to the file before this one, with the harness bootstrap):

- All six recorded `md5(prosrc)` pre-images match the live-shape predecessors:
  `5ffad2102d6f`, `6109cbe2f43d`, `f150563fe92c`, `3494b28d166b`,
  `bf7af92d35cc`, `9add3686b376`. Both money-path `md5(pg_get_functiondef)`
  values match (`12b6816d256c`, `22e2d4293545`).
- The recorded fingerprint in `docs/MIGRATIONS.md` row 117 recomputes:
  sha256 `77e4e3a7386a`, 842 lines, 47152 bytes, no `\u` escape.
- A diff of each predecessor definition against the post-apply definition shows
  exactly the changes the header lists and nothing else.
- The file applies, and re-applies cleanly, on the chain it was written for.
  `place_order` is not executable by `authenticated`
  (`20260724200000_order_read_contracts.sql:279`), so the PG-27 guard in the
  wrapper is not bypassable by calling `place_order` directly. The normalisation
  in the guard, `lower(nullif(btrim(coalesce(x,'')),''))`, is the same expression
  `place_order` uses (`20260924120000_place_order_variant_availability.sql:206`);
  a tab-padded `online` is refused by `place_order` itself with 22023.
- Trigger firing without EXECUTE, claimed in the header "(measured on PG16)":
  reproduced. A role with `UPDATE` and BYPASSRLS but no EXECUTE on
  `set_order_refund_enrollment()` updated an eligible paid order and the trigger
  set `refund_state = 'pending'`.
- The backstop in `place_customer_order` fires: with the default method set to
  online and no method passed, the call answers `P0001` with hint
  `online_orders_use_checkout` and leaves no order.
- The paired suite `supabase/tests/cancelled_orders_guard_test.sql` passes cases
  1 to 12, 14 and 15 on that chain; case 13 fails there only because the suite
  was amended for the later `20261018120000` refund rule (see S004).

Three of the four findings below are weaknesses in the file's own safety net,
not defects in the shipped function bodies. None is critical or high.

### F-DBM-35-S001 The self-verification passes without the row lock and without the place_customer_order backstop

- Severity: low
- Aspect: Tests; Truth of comments and names; Change control (migration verification)
- Where: `supabase/migrations/20261012120000_cancelled_orders_guard.sql:792-795` (placement check), `:190` (the lock it should prove), `:453-459` (backstop), `:769-840` (the verify block, which has no text or outcome check for the backstop). Objects: `public.request_customer_pos_resend(uuid)`, `public.place_customer_order(...)`.
- Effective: yes (the checks are in the file as it stands; the stored bodies the real apply produced do contain the lock and the backstop, so no shipped behaviour is wrong)
- What is wrong: Two properties the header claims the file proves are not proven by it. (1) The "cancelled refusal sits after the lock" test is `position('if v_order.status = ''cancelled'' then' in v_src) < position('for update;' in v_src)`. `position()` returns 0 when the text is absent, so if the `for update` is lost the comparison `n < 0` is false and the check passes. (2) The `place_customer_order` backstop (the after-`place_order` check that catches a method-less call resolving to online) is not exercised by the migration at all: the header says it cannot be driven here, but no comment-stripped source check is made either, unlike the resend function, which gets one.
- Evidence: Line 794 `or position('if v_order.status = ''cancelled'' then' in v_src) < position('for update;' in v_src)`; line 190 `select * into v_order from public.orders where id=p_order_id for update;`. Mutation 1: replace line 190 with `... where id=p_order_id;` and apply the whole file to a database built from the chain before it: the `do $verify$` block completes (output ends `COMMENT`, `DO`), and `select position('for update' in prosrc) from pg_proc where proname='request_customer_pos_resend'` returns 0. Mutation 2: delete lines 450-459 (the whole backstop block) and apply: again `DO` with no error, and the stored body of `place_customer_order` has no second `online_orders_use_checkout` reference (first reference at position 761 of 5212 characters). The paired suite does catch mutation 2: case 9 fails with `a method-less call resolving to online answered "OK ..."`. Nothing in the suite or the migration pins the lock.
- How to reproduce or confirm: build a local database from the pinned chain up to the file before this one (bootstrap, then each migration in filename order); `sed 's/where id=p_order_id for update;/where id=p_order_id;/'` the migration into a scratch copy; apply it with `psql -v ON_ERROR_STOP=1`; read back the stored body as above. Repeat for the backstop with a text cut between the comment `-- PG-27 backstop.` and `-- EXPLICIT customer-safe projection`.
- Impact: The apply path for this repository is an inline transcription of the file through a connector, and the repository's own history treats a silent transcription slip as the real risk. A slip that drops the row lock (which serialises a resend against a concurrent cancellation and against a second resend) or the backstop (which is the only server-side stop for the method-less online case) would apply and report success. Low because the original apply was byte-checked by hash (docs/MIGRATIONS.md row 117) and the later migrations have since replaced the resend body.
- Confidence: confirmed (both mutations run locally and the outcomes read back as values)
- Suggested fix: Direction only. Assert the lock separately as a presence check (`position(...) > 0`) before the ordering comparison, and fail when any position operand is 0. Add a comment-stripped source check for the backstop, the way the resend function has one, and say in the header that the check is textual.
- Live step implied: none (the file is applied; this is a note for the next file written in this shape)
- Fixed since the pinned commit: no. The file is unchanged at `auditcur3/supabase/migrations/20261012120000_cancelled_orders_guard.sql:792-795`. The resend body itself was replaced by `20261022120000_pos_resend_refund_guards.sql:341`, which keeps the lock.

### F-DBM-35-S002 The re-apply guard accepts the successors of this file's own bodies, so a replay silently reverts later fixes

- Severity: low
- Aspect: Migration idempotency; Truth of comments and names; Concurrency
- Where: `supabase/migrations/20261012120000_cancelled_orders_guard.sql:139-161` (precondition loop, markers at 144-149), header lines 74-77 ("either the definition this file was derived from or this file's own (a re-apply)"). Objects: `set_order_refund_enrollment`, `request_customer_pos_resend`, `place_customer_order`.
- Effective: yes at the pinned commit; reduced to "refused" on the current chain, see below
- What is wrong: The precondition raises only when the live body hashes differently from the pre-image AND the marker string is absent (`md5(v_src) is distinct from r.pre and position(r.marker in coalesce(v_src, '')) = 0`). The markers (`new.status <> 'cancelled'`, `resend_rejected_order_cancelled`, `online_orders_use_checkout`) are text that every later redefinition of these functions also contains, so the guard cannot tell "my own body" from "a newer body". The file then overwrites the newer body with the older one.
- Evidence: On a database at the end of the pinned chain (through `20261018120000`), `position('tg_op = ''UPDATE''' in prosrc) > 0` for `set_order_refund_enrollment` is true. Re-apply this file with `psql -v ON_ERROR_STOP=1`: it finishes with `DO`, no error. The same query now returns false: the cancellation-refund branch added by `20261018120000` is gone, and the verification block did not object. On the current chain the replay is refused, but only by the money-path hash precondition at lines 128-137 (`place_order hashes 7078c7ddc36e, expected 12b6816d256c`), not by the markers.
- How to reproduce or confirm: build the pinned chain through `20261018120000`; `\i` this file; compare `prosrc` of `set_order_refund_enrollment` before and after.
- Impact: Anyone who re-runs an old, already-applied migration by hand (the repository forbids it, and the chain harness replays in order, which repairs itself) would silently turn off the automatic refund of a cancelled paid card order and reinstate older bodies, with a clean `DO` result. Needs an operator error, so low.
- Confidence: confirmed
- Suggested fix: Direction only. Mark a re-apply by a marker that is unique to this file's exact body (a hash of the whole body, as `20261018120000` does), or refuse when a later body is detected.
- Live step implied: none
- Fixed since the pinned commit: partly. No change to the markers (file identical in the current tree, lines 139-161); the replay is incidentally refused today because `place_order` moved (`auditcur3` chain read: hash `7078c7ddc36e`).

### F-DBM-35-S003 A customer can write unlimited log rows through the cancelled-order refusal, and nothing prunes the table

- Severity: low
- Aspect: Concurrency and idempotency; Data (retention); Failure
- Where: `supabase/migrations/20261012120000_cancelled_orders_guard.sql:194-196` (insert on every refusal). Object: `public.request_customer_pos_resend(uuid)`; table `public.integration_sync_logs`.
- Effective: yes
- What is wrong: The function is `SECURITY DEFINER`, granted to `authenticated`, and inserts one `integration_sync_logs` row on every call for a cancelled order, with no per-order or per-caller limit. The existing three-resend budget (`enforce_customer_manual_resend_limit`, `pos_customer_retry_count`) limits successful resends only, never refusals. No migration in the pinned tree deletes from `integration_sync_logs` (a search for `delete from ... integration_sync_logs` finds only two test files, which proves the search term works and that no migration contains it).
- Evidence: Line 195 `insert into public.integration_sync_logs(provider,order_id,direction,status,request,error)`. Local run: a signed-in customer called the function 30 times on one cancelled order; `select count(*) from public.integration_sync_logs where order_id = <that order>` returned 30; each call returned the same refusal.
- How to reproduce or confirm: build the pinned chain plus the test harness; create a customer and a cancelled order; loop the call as `authenticated`; count rows.
- Impact: Any customer with one cancelled order can grow a shared operational log without bound, bounded only by request rate and the database size cap, and fill the sync-failure views staff read for that order. The ineligible-order refusal at line 211 already has the same shape, so this is a continuation, not a regression. Low: it needs a deliberate script and an order of the caller's own.
- Confidence: confirmed (rows counted locally); the missing retention is "no migration" evidence only, and cron jobs created outside migrations are unknown
- Suggested fix: Direction only. Log a refusal once per order and reason (or skip it for the cancelled arm, which carries no new information), and give the table a retention rule.
- Live step implied: a migration for any change; none for the finding itself
- Fixed since the pinned commit: no. `auditcur3/supabase/migrations/20261022120000_pos_resend_refund_guards.sql:345` and `:361` keep the unbounded insert and add a third arm (`:368`).

### F-DBM-35-S004 The paired suite cannot pass at this file's own place in the chain

- Severity: info
- Aspect: Tests
- Where: `supabase/tests/cancelled_orders_guard_test.sql` (case 13, from line 580), header lines 11-17
- Effective: no (a documentation and bisect-ability note, not a runtime defect)
- What is wrong: The suite was amended for `20261018120000`. Run against a database built from the chain that ends at the file under audit, case 13 fails: `CASE 13 FAILED: the cancellation did not enrol exactly one order_cancelled refund`. Every other case passes. The header of the suite says this amendment was made.
- Evidence: `psql -v ON_ERROR_STOP=0 -v ON_ERROR_ROLLBACK=on -f supabase/tests/cancelled_orders_guard_test.sql` on that database prints `CASE 1 ok` ... `CASE 12 ok`, the case 13 failure, then `CASE 14 ok`, `CASE 15 ok`.
- How to reproduce or confirm: as above.
- Impact: A bisect of the chain at this migration will see one red suite for a reason that is not a defect in the migration.
- Confidence: confirmed
- Suggested fix: none required; record it.
- Live step implied: none
- Fixed since the pinned commit: not applicable (the suite is unchanged in the sense that matters; the chain moved on).

## Things I checked and did not find wrong

- Authorization: every replaced function keeps its gate. The resend function raises 28000 without a caller and P0002 for a non-owner; its ownership test is now NULL-safe (`is distinct from`, line 191), proven by case 3 of the suite for an ownerless order. The claims and `begin_payment_attempt` are `service_role` only; `anon` executes none of the six.
- Claim race: the added `status <> 'cancelled'` is inside the `FOR UPDATE SKIP LOCKED` subselect, so a concurrent cancellation either holds the row (skipped this tick) or its commit is re-checked by the row lock.
- `begin_payment_attempt` takes the row lock before the new refusal (line 541 then 543), so a payment attempt and a cancellation serialise.
- Units and time: no arithmetic changes. The file's money-path claim (no change to `place_order` or `compute_order_snapshot`) holds; hashes before and after are the same.
- A cancelled order that stays `pending` in the sync queue reaches the deadline sweep (`20260721120000_lazywait_confirmation_lifecycle.sql`, branch (d)), which enqueues `pos_failed` regardless of status. That was the notification a cancelled customer would otherwise see; `20261015120000` and the status check at `supabase/functions/push-dispatch/index.ts:610` close it in the pinned tree. Not a finding for this file.
- Not verifiable here: whether the live database matches (no live access by rule); the app half (the Cancelled state, no Resend) is outside this package.
