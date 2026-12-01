# DELTA-05: seven SQL suites changed or added between fe53628 and 6220ee3

Slice: `advisor_fixes`, `cancelled_order_followups`, `cancelled_orders_guard` (modified), and `cash_order_input_match`, `catalog_delete_open_checkout_guard`, `catalog_image_url_checks`, `checkout_session_input_match` (added), all under `supabase/tests/`, read in full at tip 6220ee3.

Method. Every suite was run on its own clone of `sma_chain_template` with `psql -X -q -v ON_ERROR_STOP=1`: all seven exit 0 and print every case ok (none uses dblink). Then each assertion family was attacked with mutants applied to a throwaway clone, by `create or replace` of the live function or helper through a pipe, so nothing in the repository or the template changed. Mutants run:

- Fingerprint inputs: each of the seven keys dropped from `checkout_input_fingerprint`, against both input-match suites. Fourteen runs; thirteen killed.
- `begin_checkout_session` lookup: expired-session arm, `authorized` arm, attempt-window sign, `invoice_canceled` leg, same-input expired branch, `order_placed` branch. Each was killed by the suite that owns it.
- `place_customer_order`: no stamp, legacy refused, stamp on replay, key not scoped to customer. All four killed.
- Amended cancelled-order behaviour: progressed branch of `begin_lazywait_create_attempt` dropped, `preparing` added to it, reason text changed, `order_in_progress` dropped in `requeue_lazywait_order` and `request_customer_pos_resend`, `preparing` allowed in the retry. Every behaviour is killed by at least one suite. Section "Not a finding" below notes which one.
- `is_https_image_url`: seven variants of the regular expression and length bounds (three survive, F-DELTA-05-003).
- Table grants on `order_input_fingerprints` (survives, F-DELTA-05-001).

Check that the suites run what they claim. `place_order` hashes `7078c7ddc36e` and `compute_order_snapshot` `22e2d4293545` on the template, which are the values the three modified suites and `advisor_fixes` now pin (`advisor_fixes_test.sql:231`, `:237`).

### F-DELTA-05-001 The paired suite for `order_input_fingerprints` says the table is closed "read AND write" but only ever reads it

- Severity: low
- Aspect: tests, access, truth of comments
- Where: `supabase/tests/cash_order_input_match_test.sql:242-255` (CASE 5); table `public.order_input_fingerprints`, created and closed in `supabase/migrations/20261024120000_cash_order_input_match_expired_session_lookup.sql:224-228`
- Effective: yes (the suite runs in CI and is the only suite that names the table)
- What is wrong: the comment says "Closed to every client role, read AND write." The loop switches to `anon` and `authenticated` and runs only `perform 1 from public.order_input_fingerprints limit 1`, expecting `insufficient_privilege`. No INSERT, UPDATE, DELETE or TRUNCATE is attempted and no `has_table_privilege` is read. A regrant of write privileges leaves every case green. TRUNCATE is the case that matters most: it ignores row level security, so a client that held it could empty the table and turn every cash retry back into a blind replay, which is the defect F-D1-001 fixed.
- Evidence: `cash_order_input_match_test.sql:242` `-- Closed to every client role, read AND write.`; `:246` `perform 1 from public.order_input_fingerprints limit 1;`. Mutant: on a clone, `grant insert, update, delete, truncate on public.order_input_fingerprints to anon, authenticated;`, then the suite with `ON_ERROR_STOP=1`: 11 `CASE n ok` notices, exit 0. On the unmutated template `has_table_privilege` is false for all seven privileges for both roles.
- How to reproduce or confirm: the mutant above on a clone of `sma_chain_template`, then `psql -X -q -v ON_ERROR_STOP=1 -d <clone> -f supabase/tests/cash_order_input_match_test.sql`.
- Impact: none today (the table is closed). The migration's own apply-time block asserts all privileges (`:759-760`), but that runs once at its place in the chain, so a later migration that regrants would pass both the chain and this suite. The data is a hash of order inputs, so the harm of a regrant is loss of the retry guard, not disclosure.
- Confidence: confirmed (mutant run)
- Suggested fix: add `has_table_privilege` checks for all seven privileges, or an attempted write under each role, and correct or keep the comment.
- Live step implied: none

### F-DELTA-05-002 The card suite never varies the order type on its own, so a fingerprint without `order_type` passes it

- Severity: low
- Aspect: tests, money
- Where: `supabase/tests/checkout_session_input_match_test.sql:136-149` (CASE 2, row 'order type'); header `:8-9`
- Effective: yes
- What is wrong: the "order type" row changes the type from pickup to delivery and, in the same step, the address from none to `ad1`. A fingerprint that no longer contained the order type would still tell the two calls apart through the address, so the case cannot fail for the input it is named after. The cash suite does isolate it (its base order is delivery with `ad1`, the retry is pickup with `ad1`), which is why the same mutant dies there. The shared function is therefore pinned, but `begin_checkout_session`'s own use of it for the card path is not pinned for a pickup-to-delivery switch that keeps an address.
- Evidence: `:138` `('order type',   'pickup',   null::uuid, b1,        'delivery', ad1,      null::text,  null::text,  0,      2),`. Mutant: `checkout_input_fingerprint` recreated without `'order_type', p_order_type`. `cash_order_input_match_test.sql` fails `CASE 2 FAILED (order type)`; `checkout_session_input_match_test.sql` exits 0. The other six keys were each killed by both suites.
- How to reproduce or confirm: recreate the function on a clone with the `order_type` key removed from the `jsonb_build_object`, run both suites.
- Impact: low. A pickup-to-delivery switch is the most price-changing input (delivery fee), and the card suite header says every input is covered. The shared function is guarded by the cash suite, so a regression has to be in the card path's call to it.
- Confidence: confirmed (mutant run). The header's wider claim "Every case below fails against the pre-fix body" (`:8-9`) is likely overstated for CASE 10 (grants and per-customer keys, which pre-date the fix), but I could not build the pre-fix chain, so that part is unknown.
- Suggested fix: add a row with the same address on both sides (for example a pickup base that carries `ad1`, retried as delivery), or vary the order type with no other change.
- Live step implied: none

### F-DELTA-05-003 The image URL suite does not pin three of the properties the migration states

- Severity: low
- Aspect: tests, truth of comments
- Where: `supabase/tests/catalog_image_url_checks_test.sql:33-36` (the refused values), `:10` (header "refuses everything else"); function `public.is_https_image_url`, `supabase/migrations/20261124130000_catalog_image_url_checks.sql:120-131`, header `:40-42`
- Effective: yes
- What is wrong: the migration header says the helper refuses "no whitespace or control character anywhere, no backslash in the host". The suite's refused set is: `http:`, `javascript:`, `data:`, userinfo, a space inside the host, a protocol-relative URL and one over-long value. No control character, no whitespace in the path and no backslash is in the set. The migration's own apply-time probes cover control characters (`:556-557`), so the property was checked once, at apply, but not by the suite that CI re-runs.
- Evidence: mutants of the function on clones, each followed by the suite with `ON_ERROR_STOP=1`:
  (M1) `[:cntrl:]` removed from both classes: suite passes.
  (M2) `\\` removed from the host class: suite passes.
  (M5) path class changed to `.*` (whitespace allowed in the path): suite passes.
  Killed: dropping `@` (userinfo), raising the length bound to 4096, accepting `http`. Probe on the template: `https://a.b/c d` is false, `https://a.b/c\d` is true (a backslash in the path is allowed by design), and a U+202E character in the path is true (a format character, not a control character).
- How to reproduce or confirm: recreate the function with the changed pattern on a clone of the template, then run the suite.
- Impact: low. The values are fetched by customer devices as image sources, and the finding the file answers (F-X10-002) is itself low. A later edit of the pattern would not be noticed.
- Confidence: confirmed (mutant run)
- Suggested fix: add a tab, a newline, a space in the path and a backslash in the host to `v_bad`, and one boundary value at 2048 characters.
- Live step implied: none

### F-DELTA-05-004 A product whose size has ever been ordered cannot be hard-deleted, and the console shows the raw foreign-key message

- Severity: low
- Aspect: correctness, failure, tests
- Where: `supabase/tests/catalog_delete_open_checkout_guard_test.sql:341-349` (comment before CASE 6d) and `:357-362` (the deletes are ordered option, size, product to avoid it); constraint `order_items_variant_id_fkey`; `docs/MIGRATIONS.md:10731` records it as "not fixed here"
- Effective: yes
- What is wrong: the test comment states, and I reproduced, that deleting a product whose size appears on an order line fails with SQLSTATE 23503 on `order_items_variant_id_fkey`: the product's SET NULL rewrites the order line while the cascaded size delete has not yet nulled `variant_id`. The suite works around it by deleting the size first, so the defect is neither fixed, pinned by a test, nor listed anywhere an owner would look (the only record outside the test comment is a bullet in `docs/MIGRATIONS.md`). The console passes `error.message` through (`src/lib/api.ts:1116` and `:1195-1197` (`deleteProduct` calls `wrapDelete`)), so an administrator sees a foreign-key sentence.
- Evidence: CASE 6d copied with the option and size deletes removed (`sed '357,360d'` of the file piped into psql on a clone): `CASE 6d (consumed: product) FAILED: expected OK:1, got 23503:insert or update on table "order_items" violates foreign key constraint "order_items_variant_id_fkey"`. Order of deletes in the committed suite: `:357` option, `:359` size, `:361` product.
- How to reproduce or confirm: the `sed` run above, local only.
- Impact: an administrator cannot delete a product that sold in a size. It refuses rather than corrupts, so no money or data is lost; the workaround is to delete the size first or to deactivate the product, which the guard's message already suggests for the other case.
- Confidence: confirmed (executed)
- Suggested fix: make the product delete null `variant_id` first, or order the cascade, and add the product-first delete to CASE 6d so the order of the deletes stops being a workaround. Or put the item on the owner list.
- Live step implied: a migration apply if fixed

### F-DELTA-05-005 Headers and section comments in the three amended suites still describe the rule the amendment removed

- Severity: low
- Aspect: truth of comments, tests
- Where: `supabase/tests/cancelled_order_followups_test.sql:6-8`, `:160`, `:373`; `supabase/tests/cancelled_orders_guard_test.sql:16-17`, `:227-231`, `:337-338`
- Effective: yes
- What is wrong: both headers say "Every HONEST case passes on both" the chain before and after the migration. CASE 2 and CASE 7 of the follow-ups suite, and CASE 2 and CASE 7 of the guard suite, now require `order_progressed` / `order_in_progress` and fail on a chain without `20261022120000_pos_resend_refund_guards`. The section titles still read "honest: every other status is still started" (`followups:160`), "every other status is still re-queued" (`followups:373`) and, in the guard suite, "an eligible order in every status but cancelled is still re-queued. Every status is probed, so a guard that also refused a later status ... fails" (`:227-231`), which is now the opposite of what the case asserts. The amendment notes directly below each title say so, which is why this is low. `guard:337-338` reads "Every other status still reaches the POS", but a claimed order in `ready`, `out_for_delivery` or `delivered` is now parked by the gate and never reaches it.
- Evidence: `followups:162-169` ("AMENDED ... now pins the two statuses that are still sent"), against `:160` `-- CASE 2 — honest: every other status is still started`; `guard:232-237` against `:227-231`; `guard:337` `-- Every other status still reaches the POS: the filter is "not cancelled", not "received or preparing".` Mutant: dropping the `order_in_progress` refusal in `requeue_lazywait_order` is killed by follow-ups CASE 7 on the amended text, which shows the amended case is live.
- How to reproduce or confirm: read the quoted lines against the amended case bodies.
- Impact: a reader bisecting the chain, or deciding whether a case may be deleted as "honest", is told the wrong thing. Same class as F-DBM-35-S004.
- Confidence: confirmed (reading)
- Suggested fix: update the two headers and the three section titles, and say in the claim comment that ready, out for delivery and delivered are claimed and then parked.
- Live step implied: none

### F-DELTA-05-006 `advisor_fixes` CASE 5 and five other suites pin the money path at the chain tip, so "untouched" no longer means untouched by this migration

- Severity: info
- Aspect: tests, truth of comments
- Where: `supabase/tests/advisor_fixes_test.sql:224-241` (and header `:19`); the same pair in `cancelled_order_followups_test.sql:493-499`, `cancelled_orders_guard_test.sql:678-684`, `refund_cancelled_paid_orders_test.sql:356-360`, `payment_refund_visibility_test.sql:757-759`, `refund_retry_backoff_test.sql:460-462`
- Effective: yes
- What is wrong: the case is titled "The money path is untouched" for migration `20261017120000_advisor_fixes`, but the delta only replaced `12b6816d256c` with `7078c7ddc36e` (`place_order` was redefined by the later `20261019120000`). The assertion now means "equals the value at the tip of the chain", so the next legitimate change to the money path breaks six suites at once and each has to be edited by hand. The advisor migration's own effect cannot be told apart. The case also still selects by name without counting overloads (`:228-230`), the point of earlier finding F-DBT-02-005.
- Evidence: `advisor_fixes_test.sql:231` `if v_txt is distinct from '7078c7ddc36eb5eb0f7b0fc86b26dc8d' then`; `grep -rn "7078c7dd" supabase/tests` lists six files. The template has two functions named `place_order` or `compute_order_snapshot` in total (one each), so the read is unambiguous today.
- How to reproduce or confirm: the grep above; `select oid::regprocedure from pg_proc where proname in ('place_order','compute_order_snapshot')`.
- Impact: none today. These pins are, per earlier finding DBT-18, sometimes the only guard that kills a money-path mutant, which makes keeping them correct, rather than keeping them local, the important property.
- Confidence: confirmed
- Suggested fix: one shared pin (a helper or a single suite) that every migration touching the money path updates, and a cardinality assertion before the hash is read.
- Live step implied: none

## Not a finding

- Follow-ups CASE 2, for `ready`, `out_for_delivery` and `delivered`, asserts only the answer `order_progressed`, not the parked shape, the absent marker or the one log row that the earlier loop checked for every status. A mutant that changes the stored reason to `order_progressedX` survives `cancelled_order_followups_test.sql` and is killed by `pos_resend_refund_guards_test.sql` CASE 5, which the amendment names. The weakening is real but covered.
- Checking the control: the amended guard CASE 7 loop (progressed statuses not enrolled for the POS-failure refund) could pass vacuously if the direct `pending` to `dead_letter` write never enrolled anything. Replacing the loop's statuses with `received` fails with `CASE 7 FAILED: a paid received order was enrolled for the POS-failure refund`, so the path does enrol and the amended loop is live.
- `catalog_image_url_checks_test.sql` runs its whole body under `session_replication_role = replica`. Re-running it with `origin` (triggers on, the profile insert changed to an update) passes as well, so the replica setting hides nothing.
- Fixed UUIDs, `example.com` addresses and no phone numbers in the four added suites; no run of nine or more digits other than migration file names.

## Earlier findings touched

- F-DBT-02-005 (`advisor_fixes_test` CASE 5 does not assert a single overload): not fixed. The delta changed only the pinned hash (`advisor_fixes_test.sql:231-232`); the select by name at `:228-230` is unchanged. Restated as part of F-DELTA-05-006.
- F-DBT-05-002 (guard CASE 13 "no second refund" check cannot fail through the cancelled guard): not fixed. The block is unchanged, now at `cancelled_orders_guard_test.sql:654-666`.
- F-DBT-05-004 (follow-ups CASE 5 cannot fail through cancelled-specific code) and F-DBT-05-005 (guard CASE 6 sorts the second batch itself): not fixed, unchanged at `cancelled_order_followups_test.sql:275-326` and `cancelled_orders_guard_test.sql:347-376`.
- F-DBT-05-001 (no suite for a never-claimed cancelled order reaching the deadline sweep): not touched.
- F-DBM-35-S004 (the guard suite cannot pass at its own place in the chain): worsened, by reading. The delta moves the pin in CASE 14 (`:678-679`) to the tip hash and rewrites CASE 2 and CASE 7 to require `20261022120000` behaviour, so three more cases fail on a chain that stops at `20261012120000`. Not executed: I did not build the intermediate chain.
- F-DBT-18 note (money-path hash pins are the only guard that kills a `place_order` item-note mutant): the pins were moved to the new hash in all six suites; they still guard.
- F-DBM-03-S011 (no CHECK on banner image or action value) and the product-image half of F-X10-002: the new `catalog_image_url_checks_test.sql` is the paired suite for the repository fix; it passes. It does not pin all of the properties (F-DELTA-05-003). Whether the migration is applied live is unknown.
- F-X02-001 and F-D1-001 / F-D1-003 (card session and cash retry input drift): the two input-match suites exercise the repository fix and kill thirteen of fourteen fingerprint mutants and every lookup mutant tried; one gap is F-DELTA-05-002. Live application state is unknown.

## Not verified

- Production state: whether any of the migrations these suites pair with is applied live was not read (no live access in this slice). The suites say nothing about live data.
- Pre-fix behaviour: the claims "every guard case fails on the pre-fix chain" and "every case below fails against the pre-fix body" were not executed; building the chain at each earlier migration was out of scope. They were tested instead by mutating the current functions.
- Concurrency: the row lock in `begin_checkout_session` (`for update of cs`) and the advisory lock in `place_customer_order` are described in the comments and migration, but none of the seven suites opens a second session, and I did not. Two overlapping retries are untested here.
- The full CI harness (`.github/sql-ci/run.sh`, idempotence replay, existing-data stage) was not run; each suite was run alone on a clone of the template, which holds the harness overrides and seed.
- Whether `catalog_delete_open_checkout_guard_test` CASE 10b (`postgres` as owner) would behave the same on a Supabase project, where the owner role has different privileges, is unknown; the harness owner passes.
