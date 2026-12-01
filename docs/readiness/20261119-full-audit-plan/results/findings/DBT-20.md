# DBT-20 findings

Package: three SQL suites, `payment_refund_visibility_test.sql` (763 lines),
`place_order_modifier_availability_test.sql` (320 lines) and
`place_order_variants_test.sql` (412 lines). Each was read in full, line 1 to
the last, from the pinned working copy.

Execution: each suite was run the way `.github/sql-ci/run.sh` runs it
(`psql -X -q -v ON_ERROR_STOP=1`, one clone of `sma_chain_template` per suite,
`test.dblink_conninfo` naming that clone with `user=postgres`). All three exit 0
unmodified. Mutants were then applied to fresh clones, one property each, built
from `pg_get_functiondef` of the clone's effective definition, and the suites
re-run. Every clone (`audit_dbt_20_*`) was dropped afterwards; the template was
never written to.

| Mutant                                                                                            | Suite(s) run                                                                                       | Result                                                 |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| V-M1: `insert_order_from_snapshot` writes NULL `variant_id`, `variant_name_en`, `variant_name_ar` | `place_order_variants`, `checkout_session_address_fk`, `order_item_notes`, `moyasar_begin_attempt` | survives all four (F-DBT-20-001)                       |
| V-M2: `place_order` write pass stores NULL `variant_name_en`                                      | `place_order_variants`                                                                             | killed, but only by case 7 (line 196), not line 88     |
| V-M3: `compute_order_snapshot` emits `'variant_id', null::uuid`                                   | `place_order_variants`                                                                             | survives (F-DBT-20-001)                                |
| MA-M1: `set_modifier_snooze` passes an empty note to the audit trigger                            | `place_order_modifier_availability`, `branch_availability_snooze`, `db_advisor_hardening`          | survives all three (F-DBT-20-005)                      |
| PRM1: R14 `REFUND_FAILED` safe_details lose `failure_code` and `attempt_count`                    | `payment_refund_visibility`, `refund_retry_backoff`                                                | survives here; killed by `refund_retry_backoff` CASE 4 |
| PRM2: R17 `PAYMENT_CONFIRMATION_FAILED` safe_details lose `error` and `log_count`                 | `payment_refund_visibility`, `refund_retry_backoff`                                                | survives both (F-DBT-20-002)                           |
| PRM3: feed `retrying_refunds` items lose `attempt_count`, `failure_code`, `last_error_safe`       | `payment_refund_visibility` (the only suite naming the feed)                                       | survives (F-DBT-20-002)                                |
| PRM4: feed `unconfirmed_payments` items lose `order_number`, `log_count`                          | `payment_refund_visibility`                                                                        | survives (F-DBT-20-002)                                |
| PRM5: `grant execute on list_payments_needing_attention(integer) to anon`                         | `payment_refund_visibility`                                                                        | survives (F-DBT-20-004)                                |
| PRM6: feed `payments_to_refund` items gain `orders.customer_phone` and `orders.customer_name`     | `payment_refund_visibility`                                                                        | survives (F-DBT-20-003)                                |

No critical or high findings.

### F-DBT-20-001 place_order_variants never checks the tier on a paid online order line, so an online Large can be ticketed to the kitchen as a Small with every suite green

- Severity: medium
- Aspect: tests, money and order correctness, POS
- Where: supabase/tests/place_order_variants_test.sql:232-235 and 267-279 (case 8, paid rows), 258-261 (snapshot `variant_id`), and the null-silent comparisons at 85, 88, 137, 225, 235, 262, 276; functions `public.insert_order_from_snapshot(uuid,jsonb,text,text,uuid,text)` and `public.compute_order_snapshot(uuid,uuid,order_type,jsonb,uuid,text,integer)`; consumer `supabase/functions/_shared/lazywait.ts:842`
- Effective: yes (the suite is not in `.github/sql-ci/known-failing.txt` and runs in CI)
- What is wrong: case 8 says "The tier the fallback chose must survive into the paid order row, or the POS ticket gets no price_id" (lines 267-268), but the paid-row reads select only `unit_price, variant_name_en` (lines 232 and 271); `variant_id` of the paid line is never read. The name checks use `<>`: `if v_txt <> 'Large'` (235) and `if v_txt <> 'Small'` (276) are NULL, not true, when the name is missing, so they pass. The snapshot check at 258, `if v_snap->'items'->0->>'variant_id' <> 'c0000000-…0001'`, is also NULL when the key is null; its message coalesces `'(null)'`, which shows the author expected that input, but the condition cannot raise on it. Case 3 at line 134 shows the right form (`is distinct from`) and its comment says that is "the assertion that catches" the dropped tier on the cash path; the online path has no equivalent.
- Evidence: V-M1 replaces lines 59-61 of the clone's `insert_order_from_snapshot` body (`nullif(v_item->>'variant_id','')::uuid,` and the two names) with `null::uuid, null, null`. `place_order_variants`, `checkout_session_address_fk`, `order_item_notes` and `moyasar_begin_attempt` (every suite that calls `insert_order_from_snapshot` and mentions variants, plus the payment-attempt suite) all exit 0. V-M3 changes the snapshot's `'variant_id', v_variant.id,` to `null::uuid`; `place_order_variants` exits 0. The POS mapper reads `priceId: variant?.lazywait_price_id ?? product?.lazywait_price_id ?? null` (`lazywait.ts:842`), and its comment at 824-825 says "`products.lazywait_price_id` names only the cheapest tier, so a Large would have been ticketed as a Small"; `posLineName` (832) folds the tier name in, so the ticket would also lose it.
- How to reproduce or confirm: clone `sma_chain_template`, dump `pg_get_functiondef('public.insert_order_from_snapshot(uuid,jsonb,text,text,uuid,text)'::regprocedure)`, apply the V-M1 edit, run `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/place_order_variants_test.sql`. It exits 0 and prints all three "all assertions passed" notices.
- Impact: nothing is wrong today; the effective bodies carry the tier. A future re-emission of either online-path function that drops or mis-keys the tier would pass every SQL gate, and every paid online order for a tiered product would reach the POS with the product's default (cheapest) price id and no tier name: the kitchen prepares the wrong size, and the order record cannot show what was paid for. The charged amount is unaffected (unit_price is still asserted).
- Confidence: confirmed (both mutants executed; suites outside the four listed that call `insert_order_from_snapshot` without variants were not run against V-M1).
- Suggested fix: in case 8 read `variant_id` from both paid rows and assert it with `is distinct from`; change every `<>` on a value that can be NULL in this suite (85, 88, 137, 225, 235, 258, 262, 276) to `is distinct from`.
- Live step implied: none (test-only change).

### F-DBT-20-002 payment_refund_visibility compares optional fields with `<>`, so dropped feed columns and R17 incident details pass

- Severity: low
- Aspect: tests, failure visibility, money (refund operations)
- Where: supabase/tests/payment_refund_visibility_test.sql:373 (R14 details), 406-410 (`retrying_refunds` items), 479-480 (R17 details), 529-532 (`unconfirmed_payments` items); functions `public.order_integrity_watchdog()` (R17 block) and `public.payments_needing_attention_internal(integer)`
- Effective: yes
- What is wrong: these assertions read a jsonb key with `->>` and compare it with `<>`. A missing key gives NULL, `NULL <> x` is NULL, and an `or` chain whose other arms are false is NULL, so the `if` does not raise. Line 374 shows the safe form for a boolean (`is not true`), and lines 637, 657, 671, 676 use `is distinct from`; the lines above do not. Example, line 479-480: `if v_inc.id is null or (v_inc.safe_details ->> 'log_count')::integer <> 2 or v_inc.safe_details ->> 'error' <> 'finalize_failed' or v_inc.order_id is not null`.
- Evidence: PRM2 removes `'error', g.error,` and `'log_count', g.log_count,` from the R17 `jsonb_build_object` in the clone's watchdog body; `payment_refund_visibility` and `refund_retry_backoff` (the only other suite naming these rules) both exit 0. PRM3 removes `r.attempt_count, r.failure_code, r.last_error_safe` from the `retrying_refunds` CTE; PRM4 removes `o.order_number` and `g.log_count` from the `unconfirmed_payments` CTE; `payment_refund_visibility` (the only suite that names `payments_needing_attention`, by grep, which also finds this suite as the known positive) exits 0 under each. PRM1 (R14 details) also survives this suite but is killed by `refund_retry_backoff_test.sql:258` ("R14 does not carry the last reason"), so R14 is guarded across the tree.
- How to reproduce or confirm: clone the template, apply one mutant built from `pg_get_functiondef`, run the suite with `-v ON_ERROR_STOP=1`; it exits 0 and prints every `CASE n ok` notice.
- Impact: the admin refunds card would show a retrying refund with no attempt count or reason, an unconfirmed payment with no order number, and the R17 incident would lose the count and error a responder uses to triage, with no gate failing. No money moves differently.
- Confidence: confirmed (executed).
- Suggested fix: use `is distinct from` (or assert the key exists with `?`) for every comparison on a value read out of jsonb in this suite.
- Live step implied: none.

### F-DBT-20-003 The feed's "exactly its columns, no customer field" claim is pinned for one of its four lists

- Severity: low
- Aspect: tests, data, truth of comments
- Where: supabase/tests/payment_refund_visibility_test.sql:27-28 (header claim), 711-719 (CASE 8 key checks), 535 (raw-payload check); function `public.payments_needing_attention_internal(integer)`
- Effective: yes
- What is wrong: the header says the suite pins "the feed … exactly its columns; no raw payload, no customer field". CASE 8 checks the four top-level keys and the exact key set of `failed_refunds` items only (line 715-717 iterates `v_feed -> 'failed_refunds' -> 'items'`). The item keys of `retrying_refunds`, `payments_to_refund` and `unconfirmed_payments` are not pinned; CASE 5 line 535 checks only that `PRVRAWMARKER`, `"raw"` and `"source"` do not appear.
- Evidence: PRM6 adds `o.customer_phone, o.customer_name` to the `payments_to_refund` CTE (`select pr.id, pr.failure_code as kind, pr.order_id, o.order_number, …`); the suite exits 0.
- How to reproduce or confirm: as for F-DBT-20-002, with PRM6.
- Impact: the feed is gated on `is_admin()` (role and AAL2, `list_payments_needing_attention` body), so a regression would expose customer contact data to administrators, who can already read orders; it would still widen what this payment surface returns contrary to its documented contract, unnoticed.
- Confidence: confirmed (executed).
- Suggested fix: pin the exact item key set of each of the four lists, as lines 715-719 do for the first.
- Live step implied: none.

### F-DBT-20-004 CASE 8's anon check cannot fail: the function's own gate raises the same SQLSTATE the grant would

- Severity: low
- Aspect: tests, authorization
- Where: supabase/tests/payment_refund_visibility_test.sql:728-735; function `public.list_payments_needing_attention(integer)`
- Effective: yes
- What is wrong: the block runs `set local role anon; perform public.list_payments_needing_attention(5);` and accepts `exception when insufficient_privilege`. That SQLSTATE (42501) is raised both by a missing EXECUTE grant and by the function body, `if not public.is_admin() then raise exception '…' using errcode = '42501'`. So the block passes whether or not `anon` holds EXECUTE. The suite does pin the internal core's grants by catalog read (737-740), but not the wrapper's `anon` grant.
- Evidence: PRM5, `grant execute on function public.list_payments_needing_attention(integer) to anon;`, applied to a clone; the suite exits 0. The template ACL read before mutating is `{authenticated=X/root,service_role=X/root,root=X/root}`, so `anon` holds no grant today.
- How to reproduce or confirm: apply PRM5 to a clone and run the suite.
- Impact: none today. `CLAUDE.md` §8 records that `revoke all … from public` does not remove `anon` in this project; a later re-emission that granted `anon` would not be caught here, and the gate would be the only barrier (it does hold).
- Confidence: confirmed (executed).
- Suggested fix: add `has_function_privilege('anon', 'public.list_payments_needing_attention(integer)', 'execute')` to the grant checks.
- Live step implied: none.

### F-DBT-20-005 The modifier-closure audit note is asserted with `<>`, so a closure logged with no note passes

- Severity: low
- Aspect: tests, data (audit trail)
- Where: supabase/tests/place_order_modifier_availability_test.sql:119-125 (also 208-209); function `public.set_modifier_snooze(uuid,uuid,integer,text,text)`, which hands the note to the audit trigger through `set_config('sma.availability_note', coalesce(v_note, ''), true)`
- Effective: yes
- What is wrong: `if e.actor_role <> 'branch_staff' or e.reason_note <> 'ran out of mild sauce'` is NULL when the logged note is NULL, so the case passes. The same holds for `e.modifier_id <> …` at 119 and 209.
- Evidence: MA-M1 changes the `set_config` call to pass `''`. On a clone, a snooze by a branch operator then logs `closed|branch_staff|<NULL>` and `(reason_note <> 'ran out of mild sauce') is null` returns `t`. `place_order_modifier_availability`, `branch_availability_snooze` and `db_advisor_hardening` (every suite mentioning `reason_note`; `set_modifier_snooze` is called by this suite only) all exit 0.
- How to reproduce or confirm: apply MA-M1 to a clone and run the suite.
- Impact: the operator's free-text reason for closing an option would silently disappear from `branch_availability_events`; availability itself is unaffected.
- Confidence: confirmed (executed).
- Suggested fix: use `is distinct from` for these three comparisons.
- Live step implied: none.

### F-DBT-20-006 CASE 4's comment says the "stuck after" age is still the owner's to set; R18 REFUND_STUCK set it at one hour, and the fixture passes by ten minutes

- Severity: info
- Aspect: truth of comments, tests
- Where: supabase/tests/payment_refund_visibility_test.sql:352-355 and 382-384; rule R18 in `public.order_integrity_watchdog()` (added by the refund retry back-off migration dated 2026-10-16)
- Effective: yes
- What is wrong: line 383 raises "a retrying refund raised an incident (the \"stuck after\" age is the owner's)". The effective watchdog now has R18, "The owner's thresholds (gap PG-01, 2026-11-17): a warning once the refund has been open for more than 1 hour" with `r.created_at < now() - interval '1 hour'`. The fixture `v_ot` is created `now() - interval '50 minutes'`, so "no incident for a retrying refund" holds only because it is 10 minutes under that threshold, not because retrying refunds never alert.
- Evidence: the R18 text and predicate were read from `pg_get_functiondef('public.order_integrity_watchdog()')` on a clone; the suite passes.
- How to reproduce or confirm: change the fixture to `now() - interval '61 minutes'` and the case fails with that message.
- Impact: a reader is told the wrong reason; widening the fixture age would make a correct rule look like a regression.
- Confidence: likely (the reading is confirmed; the 61-minute run was not executed).
- Suggested fix: reword the comment to name R18 and its one-hour threshold, or assert R18 explicitly.
- Live step implied: none.

### F-DBT-20-007 Presence-only assertions, unused psql variables, and two files that rely on the runner for ON_ERROR_STOP

- Severity: info
- Aspect: tests, dead code
- Where: supabase/tests/place_order_modifier_availability_test.sql:16-20, 299-307, 310-318; supabase/tests/place_order_variants_test.sql:15-18, 331-359
- Effective: yes
- What is wrong: (a) modifier CASE 7 checks that two strings occur in `pg_get_functiondef(place_order)` (`'Delivery is currently closed for this branch'`, `'point_in_active_delivery_zone'`); both currently occur in code (clone body lines 127 and 149, no comment copies), but the check proves presence, not that the guard runs. Variants CASE 9 counts exact source spellings (`'into v_product from public.products'`, `'into v_modifier'`); a second lookup spelled differently (for example unqualified `from products`) would not be counted. Modifier CASE 8 checks only that columns named `changed_by` and `reason_note` are absent. (b) Of the ten `\set` variables (`branch`, `beef`, `mild`, `hot`, `volcano` and `branch`, `beef`, `cola`, `mild`), only `:beef` is referenced (3 times, variants lines 32-34); `grep -c ":<name>\b"` returns 0 for the rest. (c) Neither file sets `\set ON_ERROR_STOP on` (the refund suite does, line 37), so run by hand without `-v ON_ERROR_STOP=1` a failed block does not stop the script.
- Evidence: the lines above; the `grep -c` counts; `grep -n` on the clone's `place_order` body.
- How to reproduce or confirm: read the lines; run either file with plain `psql -f` and a failing mutant.
- Impact: small; behaviour cases elsewhere in the same suites cover the delivery and lookup paths partly (cash pricing and fallback).
- Confidence: confirmed for (b) and (c) by reading; (a) is a reading of what the assertions can detect, not executed.
- Suggested fix: remove unused `\set` lines, add `\set ON_ERROR_STOP on`, and prefer a behavioural delivery-closed case over a source search.
- Live step implied: none.
