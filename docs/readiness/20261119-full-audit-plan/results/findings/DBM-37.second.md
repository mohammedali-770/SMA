# DBM-37 second read: findings

Package DBM-37: `20261014120000_export_my_data_payments.sql` (920 lines) and `20261015120000_cancelled_order_followups.sql` (521 lines). Second, independent read against PLAN sections 5.1 and 5.2.

Independence note: while writing my coverage file I ran one `ls` on the `results/` directory and one `ls` of `results/coverage` and `results/findings` filtered by name. I saw only top-level entry names (`INTERIM.md`, `coverage`, `cross`) and a zero count for `DBM-37.second`. I opened no file there. No first-reader finding reached me.

Method, in one place so each finding can be short:

- Both files read in full from the pinned tree, and compared byte for byte with the current tree (`cmp`: identical).
- Both files and their function bodies hashed again. Blobs match `ledger.tsv`. The recorded sha256 and `md5(prosrc)` values in `docs/MIGRATIONS.md` all match: file 1 sha256 `3eb020d2837a`, file 2 `133245864b0a`; `export_my_data` body `26eba3667...` (15 861 chars); the two new lazywait bodies `365fcc1b8d82` / `5b83a99cb110`; the two pre-images `c67adf40dece` and `45d8e8a0d08a` reproduced from the earlier migrations.
- A scratch database was replayed from `bootstrap.sql` plus the pinned chain up to the file before these two. There `place_order` hashes `12b6816d256c` and `compute_order_snapshot` `22e2d4293545` (the files' stated preconditions hold), and the three functions carry the stated pre-image hashes. Both files then applied, and re-applied, without error. Both paired suites (`export_my_data_test.sql`, `cancelled_order_followups_test.sql`) pass on that database.
- `export_my_data()` was called as `authenticated` on fixtures I built: a record linked to one customer's order and another's checkout (both directions), an order of a customer who no longer exists, a Tap record, records whose `raw` is an array, a string, null, and an invoice with non-object entries, a checkout whose snapshot items are not an array. No error, no row of another customer.
- I mutated file 1 three ways and ran its own self-check (results under S002).

Dropped databases: all scratch databases were dropped at the end.

What I could not verify (stated once):

- Production behaviour of `insert into auth.users (id)` in file 1's self-check. The local shim accepts it; the real Supabase `auth.users` and its triggers were not available. The file fails closed (nothing lands) if the privilege is missing, and `docs/MIGRATIONS.md` records both files as applied, so this is unknown rather than suspected.
- The SIZE figures in file 1 lines 171-186 (bytes per order, orders that fit). I did not rebuild 80 card orders. Unknown.
- That the worker's `lazywait-sync` handling of `order_cancelled` works against the real POS. I read `supabase/functions/lazywait-sync/index.ts:398-495` only.

### F-DBM-37-S001 The customer's data export includes a staff instruction and contradicts its own header

- Severity: low
- Aspect: Truth of comments and names (5.1 lens 8); Data (lens 6)
- Where: `supabase/migrations/20261014120000_export_my_data_payments.sql:17-19` (header claim), `:66-69` (the decision to export), `:447` (`'note', r.failure_message_safe`); object `public.export_my_data`. Writers of the text: `supabase/functions/_shared/moyasar.ts:1016`, `supabase/functions/_shared/moyasarVerify.ts:208`, `:348`, `:533`.
- Effective: yes (no later migration redefines `export_my_data`, and the file is identical in the current tree).
- What is wrong: Header lines 17-19 say the export "stays true because nothing below exports how our own systems handled an order", and the `about` text says operational records of how our systems handled an order are not included. The new `note` field exports `payment_records.failure_message_safe` unfiltered. For a duplicate charge that string is a sentence written for staff: "Duplicate payment: the order was already paid. Refund this payment." Other writers store system-handling wording such as "A test payment cannot pay for an order." and "Payment could not be verified."
- Evidence: line 66-69 of the file: "IN failure_message_safe as `note`: the outcome in words, written to be shown. It is how a duplicate charge reads ("Duplicate payment: the order was already paid. Refund this payment.")". `moyasar.ts:1015-1016`: "/** The failure_message_safe on that row. Staff read it in the console. */ export const DUPLICATE_PAYMENT_MESSAGE = 'Duplicate payment: the order was already paid. Refund this payment.';". The comment above that constant says staff read it, while the migration says it is written to be shown to the customer.
- How to reproduce or confirm: on a replayed chain, insert a `payment_records` row for a customer's order with `failure_message_safe` set to the constant above, call `export_my_data()` as that customer, and read `payments[0].note`.
- Impact: a customer who was charged twice reads an instruction addressed to staff inside a legal data-access document. No data of another person is exposed and the facts are true. The risk is wording and a header claim that does not hold.
- Confidence: confirmed (the string is stored and selected without a filter).
- Suggested fix: either map known codes to customer wording the way the file already does for a refund's reason, or drop `note` and let `status` and `tries` speak; and correct the header sentence.
- Live step implied: a new migration to redefine the function, applied on owner approval. Nothing else.
- Fixed since the pinned commit: no. Current path: `supabase/migrations/20261014120000_export_my_data_payments.sql:447` and `supabase/functions/_shared/moyasar.ts:1016`, both unchanged.

### F-DBM-37-S002 File 1's own verification block cannot detect loss of its two cross-customer filters

- Severity: info
- Aspect: Tests (5.1 lens 10); migration as a file (5.2); evidence standard "a check that cannot fail" (3.2)
- Where: `supabase/migrations/20261014120000_export_my_data_payments.sql:732-902` (behaviour probe); filters at `:527-528` (every-link rule) and `:559` (refund owner filter); object `public.export_my_data`.
- Effective: yes (the block runs at apply and on every chain replay).
- What is wrong: the probe builds one record per customer, each linked to that customer's own checkout only, and no refund at all. The two properties the header leans on hardest are therefore never exercised by the block: a record that touches another customer through a second link is not returned (header lines 33-38), and a refund is returned only for the caller's orders (line 559). The block asserts `refunds` is `[]` for the fixture customer, which holds trivially on a database with no refunds.
- Evidence: I copied the file to scratch and removed, in turn, lines 527-528 (mutant A) and `where o.customer_id = v_uid` on line 559 (mutant B). Both mutated files applied cleanly on a database with no refunds (`DO` completed, no error). A third mutant that removed `where s.customer_id = v_uid` on line 421 was refused at apply ("the fixture customer did not get exactly their own checkout"). The paired suite `supabase/tests/export_my_data_test.sql` kills A (`FAIL 8: 4 payment records exported, 3 are hers`) and B (`FAIL 8: 3 refunds exported, 1 are hers`).
- How to reproduce or confirm: apply the mutated copies to a clone of a database holding the chain up to `20261013120000`, then run the suite against each.
- Impact: none today, because the suite catches both and runs in CI, and the file's header says the suite carries the proof. It matters if someone edits the function and relies on the apply-time block alone. On a live database that holds refunds, mutant B would fail the apply; mutant A would not unless a mixed-link record exists.
- Confidence: confirmed.
- Suggested fix: add one mixed-link record and one other-customer refund to the probe fixture and assert both are absent.
- Live step implied: none for the audit; a future file would carry it.
- Fixed since the pinned commit: no. Current path: same file, unchanged.

### F-DBM-37-S003 The parking update writes `sync_status = 'failed'` and the header never says so

- Severity: info
- Aspect: Truth of comments and names (lens 8); Data (lens 6)
- Where: `supabase/migrations/20261015120000_cancelled_order_followups.sql:28-32` (header), `:212-219` (the update); object `public.begin_lazywait_create_attempt`.
- Effective: yes at the pinned commit; superseded in the current tree by `supabase/migrations/20261022120000_pos_resend_refund_guards.sql:261-272`, which keeps the same branch.
- What is wrong: the header lists what the gate writes when it parks a cancelled order: state `blocked`, reason, last error, next attempt null, one log row. The statement also sets `sync_status = 'failed'::public.sync_status` and `updated_at`. A BEFORE UPDATE trigger (`aa_normalize_known_pos_failure_for_manual_resend`) additionally nulls `pos_create_attempted_at` and the attempt token on a transition into `blocked` with an error set. The self-check asserts the marker is null (line 380) but never asserts `sync_status`.
- Evidence: line 217: `sync_status          = 'failed'::public.sync_status,`. Trigger body read from the replayed chain: `if new.lazywait_sync_state in ('failed','dead_letter','blocked') then ... new.pos_create_attempted_at := null; new.pos_create_attempt_token := null;`. The only readers of `sync_status = 'failed'` in the chain are `reap_stale_lazywait_syncs` and this function; the mobile app only selects the column. I also checked that the watchdog excludes cancelled orders (`o.status <> 'cancelled'` in `order_integrity_watchdog`, rules reading `blocked`) and that refund enrolment excludes them (`set_order_refund_enrollment`: `new.status <> 'cancelled'`), so the extra write causes no alert and no refund row.
- How to reproduce or confirm: run the probe's case (a) and select `sync_status`, `pos_create_attempted_at` from the parked row.
- Impact: none found. A reader of the header would not know the order shows `sync_status = 'failed'`; a future KPI over that column would count cancelled orders.
- Confidence: confirmed.
- Suggested fix: add the two facts to the header and assert `sync_status` in the probe.
- Live step implied: none.
- Fixed since the pinned commit: no. Current path: `supabase/migrations/20261022120000_pos_resend_refund_guards.sql:266` still writes it, and the header text of this file is unchanged.

### F-DBM-37-S004 Order checks on the stored text pass silently when an anchor string is missing

- Severity: info
- Aspect: Tests (lens 10); evidence standard (3.2)
- Where: `supabase/migrations/20261015120000_cancelled_order_followups.sql:467-471` and `:481-485`; objects `public.begin_lazywait_create_attempt`, `public.requeue_lazywait_order`.
- Effective: yes at the pinned commit (same blocks run on every replay).
- What is wrong: the ordering checks use `position(...)` and compare with `<` or `>`. `position` returns 0 for a missing anchor. A `v_at < position('anchor')` test is then false, so a missing anchor on the "must come after" side passes without complaint; only the `>` tests fail on a missing anchor.
- Evidence: line 467-468: `if v_at < position('if v_row.pos_create_attempted_at is not null then' in v_src) or v_at < position('if v_row.lazywait_sync_state <> ''syncing'' then' in v_src)`. Local check: `select 10 < position('zzz' in 'abc')` returns `f`.
- How to reproduce or confirm: the query above; then rename either anchor text in a copy of the function and run the block.
- Impact: low in practice. For `begin_lazywait_create_attempt` the probe at cases (c) and (d) is behavioural and would catch a mis-ordered gate. For `requeue_lazywait_order` the text check is the only ordering check, because the probe stops at the admin gate (header lines 92-98, stated openly), and its "after" anchors are `is_admin()` and `for update;`. The paired suite covers the outcomes.
- Confidence: confirmed for the mechanism; the consequence is hypothetical.
- Suggested fix: make each anchor test `v_pos = 0 or v_at < v_pos` raise, i.e. require every anchor present.
- Live step implied: none.
- Fixed since the pinned commit: no. Current path: this file is unchanged in the current tree, and `20261022120000_pos_resend_refund_guards.sql` carries no `position(` ordering checks on the gate (grep found none), so the replacement bodies there are not checked this way at all.
