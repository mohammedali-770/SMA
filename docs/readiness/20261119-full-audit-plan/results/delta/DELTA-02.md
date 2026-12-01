# DELTA-02: two checkout fixes (session input match, catalogue delete guard)

Files, at tip 6220ee3: `supabase/migrations/20261020120000_checkout_session_input_match.sql` (blob 19c4acc74e02, lines 1-477) and `supabase/migrations/20261021120000_catalog_delete_open_checkout_guard.sql` (blob d1dce56235e9, lines 1-414). Both were read whole.

Method. Both files are new, so the whole of each is the diff. Recorded sha256 prefixes in `docs/MIGRATIONS.md` (4df49c5593d2 and 92501c99ac08) and sizes (25 520 and 22 586 bytes) were recomputed from the tip files and match. I cloned `sma_chain_template` (which holds both files), ran both paired suites, probed the guard and the catalogue FKs, and re-applied file 1 on a second clone to test its own body.

Effectiveness at tip. The `begin_checkout_session` body in file 1 is superseded by `supabase/migrations/20261024120000_cash_order_input_match_expired_session_lookup.sql:237`, which keeps the fingerprint column and the dead-attempt rule. The column and its comment from file 1 are effective. Every object in file 2 is effective: it is the only definition of the three functions and three triggers (catalogue read: `pg_trigger` shows all three enabled, `BEFORE DELETE OR UPDATE OF id ... FOR EACH ROW`; `proacl` of the three functions holds only `service_role` and the owner, so `anon` and `authenticated` cannot execute them).

What held. Header claims that I checked against code and found true: the retry lookup at `20260826110000:90-97`; `begin_session_attempt` takes `for update` on the session before inserting an attempt and refuses a non-pending session as not payable; `finalize_checkout_session` accepts `expired` and refuses `cancelled`; `invoice_canceled` is written only by `payment-verify/index.ts:220` (after a confirmed cancel) and `_shared/moyasar.ts:573` (invoice already closed with no paid payment); `payment-initiate/index.ts:190-210` persists the invoice id before returning a URL, and the two no-reference failures (`no_invoice_url`, `checkout_url_rejected`) never hand a URL out; every order-line FK points at a table the guard covers (the file's own assertion at `:324-331` can fail, and `pg_constraint` agrees); `products_category_id_fkey` is RESTRICT, `product_variants_product_id_fkey` and `modifiers_group_id_fkey` are CASCADE; no public function deletes catalogue rows (the same search finds `anonymize_account_data` and `begin_checkout_session` deleting from `checkout_sessions`, which is the known positive); `order_refunds.order_id` is NOT NULL; the console shows only `error.message` (`src/lib/api.ts:1195-1196` throws `new Error(error.message)`, `src/context/AppContext.tsx:1144-1151` stores it in `writeError`). Both paired suites pass on clones: `checkout_session_input_match_test.sql` (10 cases, also run against file 1's own body after re-applying it: stored body md5(prosrc) bb7292aa64d8 / 9228 chars, md5(pg_get_functiondef) 5e274a8d2e8b, equal to the post-image recorded in ledger row 127) and `catalog_delete_open_checkout_guard_test.sql` (11 cases). No high or critical finding.

### F-DELTA-02-001 The header says online card payment is off in Production and that no live pending session is expected; it was on

- Severity: low
- Aspect: truth of comments, documents
- Where: supabase/migrations/20261020120000_checkout_session_input_match.sql:90-95
- Effective: no (a comment in an applied migration; it changes nothing at run time)
- What is wrong: the header says "Online payment is switched off in Production according to docs/PAYMENTS.md §1 (not re-read live for this file), and with it off this function raises before creating any session, so no such row is expected to be live when this applies." Production had `online_payment_enabled = true` at apply time. The correction exists only in the ledger, not in the file.
- Evidence: file lines 90-95 as quoted. `docs/MIGRATIONS.md` ledger row 127 records "The file's header said online payment was off in Production; the live read showed `app_settings.online_payment_enabled` = `true`." The later `supabase/migrations/20261024120000_cash_order_input_match_expired_session_lookup.sql` header says the same ("online_payment_enabled = true per docs/MIGRATIONS.md ledger row 127"). The tip task note states 19 online orders paid by 2026-11-24.
- How to reproduce or confirm: read the three texts above.
- Impact: a reader of the migration alone is told the legacy NULL-fingerprint rows cannot exist in Production, which is false in general. At apply time the ledger records 0 live pending sessions, so nobody was harmed. A session created just before the apply and retried with identical inputs would have been refused (`payment_open`) or retired rather than returned, since a NULL fingerprint matches nothing (file lines 90-92).
- Confidence: confirmed (three documents quoted)
- Suggested fix: none needed for behaviour; if the header is amended, state the live value that was read.
- Live step implied: none

### F-DELTA-02-002 The verification block says the function was called, but neither probe reaches any of the new branches

- Severity: low
- Aspect: tests, truth of comments, failure
- Where: supabase/migrations/20261020120000_checkout_session_input_match.sql:429-461 (probes), :213-246 (mismatch block), :257-270 (INSERT with the new column)
- Effective: no (the block ran once at apply; the function body is superseded)
- What is wrong: the comment at :429 says "CALLED, not only stored: a plpgsql body is not name-resolved at creation." Probe 1 stops at the unknown-branch refusal (:187). Probe 2 uses a fresh random key and an empty cart, so the locked lookup returns no row and the `if found` block (the fingerprint compare, the `payment_records` sub-select with `failure_code`, `provider_checkout_ref`, `provider_ref`, the retire UPDATE) never runs; the call then stops at the payment gate or at the empty-cart error, before the INSERT that names `input_fingerprint`. Names in those statements are checked only as text (`position()` on the stripped body), not by execution.
- Evidence: on a clone, with a random caller and an existing branch, empty cart, fresh key: `online=f -> P0001 : Online payment is not available` and `online=t -> P0001 : Cannot place an order with an empty cart`. Neither value is in the probe's rejected list (`'no error','42703','42883','42P01','42702'`), so both pass. The `if found` and INSERT statements are executed only by the paired suite (CASES 2-9), which passes.
- How to reproduce or confirm: `begin; select set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);` then call `public.begin_checkout_session(<any branch id>, 'pickup', '[]'::jsonb, null, null, null, 0, gen_random_uuid())` with `app_settings.online_payment_enabled` false, then true; roll back.
- Impact: a wrong column name inside the mismatch block or the INSERT would have stored cleanly and applied with a green block, and failed on the first mismatching retry. None is wrong here: the suite exercises every such statement.
- Confidence: confirmed (executed). Settled in the file's favour by the suite, so this is a gap in the stated method, not a defect in the function.
- Suggested fix: for a future block of this kind, seed one session and one attempt in the block (inside a savepoint it rolls back) so the mismatch branch runs.
- Live step implied: none

### F-DELTA-02-003 The refusal message says a customer is "paying" and that the delete is possible "once that checkout has finished", but a cancelled or failed attempt blocks for up to 24 hours

- Severity: low
- Aspect: truth of messages, operator experience
- Where: supabase/migrations/20261021120000_catalog_delete_open_checkout_guard.sql:177-191 (predicate), :237-246 (message, detail, hint); console path src/context/AppContext.tsx:1144-1151
- Effective: yes (last and only definition of the guard)
- What is wrong: arm (b) of `checkout_session_may_still_capture` counts every `failed` attempt whose `coalesce(expires_at, created_at + 60 min)` is within 24 hours, including an attempt closed `invoice_canceled` after Moyasar confirmed the cancel, which file 1 treats as dead ("a cancelled invoice can no longer be paid", file 1 :66-69). The message the console shows (`error.message` only) says "while a customer is paying for an order that contains it", "the payment still becomes an order" and "It can be deleted once that checkout has finished". The 24-hour tail is only in the hint, which the console does not display.
- Evidence: on a clone, one customer, an `expired` session whose snapshot names a probe product and one attempt `status='failed', failure_code='invoice_canceled', expires_at = now() - 1 hour`; as the table owner `delete from public.products where id = <probe>` raised `55006 :: This product cannot be deleted while a customer is paying for an order that contains it. Deactivate the product instead (...): it leaves the menu straight away and the payment still becomes an order. It can be deleted once that checkout has finished.` (rolled back). The suite's CASE 5b pins the blocking for a locally failed attempt; no case pins the cancelled-invoice attempt.
- How to reproduce or confirm: as above, inside `begin ... rollback`.
- Impact: an administrator who sees a customer cancel and then tries to delete the product is told the customer is paying and to wait for the checkout to finish; it already finished. They may retry for a day or conclude the console is wrong. Nothing is lost: the instruction to deactivate instead is correct and the block ends by itself.
- Confidence: confirmed (executed)
- Suggested fix: either exclude attempts closed `invoice_canceled` from arm (b), as file 1 does, or say "for up to 24 hours" in the message text itself.
- Live step implied: a migration (owner approval, named by version) if the predicate or text changes

### F-DELTA-02-004 The guard scans every unconsumed checkout session on each deleted row, and nothing prunes expired sessions

- Severity: info
- Aspect: performance, data growth
- Where: supabase/migrations/20261021120000_catalog_delete_open_checkout_guard.sql:219-224 (`select count(*) ... from public.checkout_sessions cs where cs.order_id is null and cs.status in ('pending_payment','expired') and ...`)
- Effective: yes
- What is wrong: the count reads all `pending_payment` and `expired` sessions with no order, and calls the matcher on each snapshot, for each row the trigger fires on (a cascaded delete fires it per child row). Abandoned sessions stay `expired` with no order, and no job removes them (only account erasure deletes sessions; `cron.job` on the clone lists no checkout-session prune).
- Evidence: on a clone, 60 000 `expired` sessions with a three-line snapshot, `explain (analyze)` of one product delete: `Trigger trg_products_guard_open_checkout: time=112.338 calls=1`. Linear in the session count, so roughly 2 microseconds per session per deleted row. Production holds a few dozen sessions today (`docs/MIGRATIONS.md` ledger row 127 reads 27).
- How to reproduce or confirm: insert N sessions as above inside a transaction, `explain (analyze)` a delete, roll back.
- Impact: negligible now. A product with 10 sizes and one million abandoned sessions would take about 20 seconds in the admin's delete request. It also keeps F-DBM-11-005's pool of orderless `expired` sessions growing.
- Confidence: confirmed (measured)
- Suggested fix: none now; if sessions are ever pruned for F-DBM-11-005, this cost is bounded by the same change.
- Live step implied: none

### F-DELTA-02-005 Neither file can be applied twice, and re-applying file 1 on a current database silently reverts a later function body

- Severity: info
- Aspect: migration idempotency, replay
- Where: supabase/migrations/20261021120000_catalog_delete_open_checkout_guard.sql:134, :170, :200, :259-269 (`create function`, `create trigger`, no `or replace` or `if not exists`); supabase/migrations/20261020120000_checkout_session_input_match.sql:134 (`create or replace function public.begin_checkout_session`)
- Effective: no (files already applied once; the runner never re-applies a recorded version)
- What is wrong: file 2 fails closed on a second run at its first `create function`. File 1 re-applies without error and replaces `begin_checkout_session` with its own older body, dropping the later `checkout_input_fingerprint` call from `supabase/migrations/20261024120000_cash_order_input_match_expired_session_lookup.sql`. Neither header says anything about re-application.
- Evidence: on a clone of the tip template, file 2 under `psql -1`: `ERROR: function "checkout_snapshot_references_catalog" already exists with same argument types`, nothing changed. File 1: `md5(pg_get_functiondef)` of `begin_checkout_session` was 6bbcfb658a85 before and 5e274a8d2e8b after, and its own verification block passed.
- How to reproduce or confirm: clone the template, run each file with `psql -1 -f`, read the function hash before and after.
- Impact: none through the sanctioned workflow (named-version `apply_migration`). It matters only for an out-of-order replay or a hand re-run, where file 1 would regress the cash and card shared fingerprint silently.
- Confidence: confirmed (executed on clones)
- Suggested fix: none required; a replay procedure should apply in filename order only.
- Live step implied: none

## Earlier findings touched

- F-X02-001 (card checkout reuses the old session): fixed in the repository for the server half. Evidence: `supabase/migrations/20261020120000_checkout_session_input_match.sql:215` compares `input_fingerprint` before returning a session, `:126` adds the column, `:219-246` refuses or retires on mismatch; suite CASES 1-9 pass on a clone carrying this body and on the tip chain. The app half is `apps/mobile/src/features/checkout/checkoutSessionKey.ts` (not in this slice) and reaches customers only with a build. The effective body at tip is the `20261024120000` redefinition, which keeps the rule.
- F-DBM-04-S003 (retried Confirm returns the earlier session): fixed, same evidence.
- F-X03-001 (product deleted while a customer pays): fixed for hard deletes and `UPDATE OF id` on `products`, `product_variants` and `modifiers`, including cascades (`supabase/migrations/20261021120000_catalog_delete_open_checkout_guard.sql:259-269`; suite CASES 1-3, 8 pass, and all three triggers are enabled on the tip clone). Partly in one respect: the finding's second suggested fix, making `insert_order_from_snapshot` tolerate a vanished catalogue row after capture, was not made, so any other post-capture insert failure still leaves money without an order (see F-DBM-17-001, F-EFP-04-001, unchanged).
- F-DBM-11-005 (address pinned by an abandoned or expired checkout): not fixed. File 1 retires a replaced session to `expired`, not `cancelled`, on purpose (`:81-86`), so it adds rows of the kind that pool holds; file 2 bounds its own blocking to 24 hours and does not touch the address guard.
- F-DBM-04-S004 and F-DBM-04-009 (expiry writes lost to a later raise; expired sessions never swept for other customers): not fixed. File 1's retire UPDATE (`:243-245`) is followed in the same call by statements that can raise (the payment gate, pricing), and then the write is rolled back with the call; this is harmless because the call returns the error.
- F-DBM-04-003 (account erasure does not wait for an expired session that can still capture): not fixed. File 2 adds `checkout_session_may_still_capture`, which could serve that check, but the erasure path does not call it.

## Not verified

- Production state. The apply times and hashes in ledger rows 124 and 127 were not re-read live (no live access is allowed in this audit). Whether the three triggers are enabled and the column exists in Production is unknown to me; the clone shows them present.
- Concurrency. A single `psql` connection cannot interleave two transactions, so the lock argument (file 1 `:76-79`: `for update` here against `begin_session_attempt`'s same lock) was read and checked against the `begin_session_attempt` body, not raced. The file 2 header itself names the one unclosed race (a session priced in the same instant as the delete, `:91-98`).
- Moyasar behaviour. "A cancelled invoice can no longer be paid" rests on `docs/integrations/Moyasar_API_Reference.md:379` and the provider, not on anything I could call.
- The app half (key derivation, resume paths) and the PostgREST mapping of P0001 to HTTP 400 were read in the header only; the first belongs to another slice, the second was not run.
- A mutation pass over either file's verification block was not run; I judged each assertion by reading (comments are stripped before the text checks in file 1; file 2's FK check can fail, as the catalogue query shows) and by the two paired suites.
