# Findings, mutation slice mutB (M039 to M076)

Five of 38 mutants survived every expected suite and the full 106-suite directory run (the two quarantined suites fail on the unmutated chain as well). None is an equivalent mutant: each changes observable behaviour, as the notes below say. Environment: all runs local, on clones of `sma_chain_template`.

### F-DYN-mutB-001

- Severity: medium
- Aspect: test gap (mutation survivor M048)
- Where: `begin_checkout_session`, 20261024120000_cash_order_input_match_expired_session_lookup.sql:261; mutation: old `if v_customer is null then`, new `if false then`
- Effective: yes, the line is in the effective definition (installed `prosrc` in the template matches the file; the mutated definition was re-read from the clone and differs from the template in exactly that line)
- What is wrong: The authentication guard at the top of `begin_checkout_session` (the function is executable by `authenticated` and `service_role`, not `anon`) can be removed and no suite fails. `auth.uid()` is the only source of `v_customer`, so a call with no uid proceeds past the guard instead of raising 28000 'Authentication is required to place an order'. No suite calls the function with no uid and asserts that error (the anon-privilege case 10 of `checkout_session_input_match_test.sql` checks the grant, not the guard).
- Evidence: `results/dynamic/mutation-mutB.md` row M048; `mutation-mutB.log` section for M048 shows every expected suite passing and the full directory run reporting only the two quarantined suites as failures
- How to reproduce or confirm: clone `sma_chain_template`, run `scratchpad/mutB/M048.sql` (the mutated function) on the clone, then run the suites listed in the M048 row of `mutants.tsv` with `.github/sql-ci/run.sh` conventions; all pass
- Impact: access gate on a customer-reachable function; a regression of this line would reach the default branch with a green SQL suite gate
- Confidence: high that the line is untested; the mutant is not equivalent
- Suggested fix: Add a case that calls `begin_checkout_session` with `auth.uid()` null (as `service_role`, no `request.jwt.claim.sub`) and asserts SQLSTATE 28000 and the message.
- Live step implied: none (test addition only)

### F-DYN-mutB-002

- Severity: medium
- Aspect: test gap (mutation survivor M056)
- Where: `finalize_checkout_session`, 20260712170000_checkout_sessions_hardening.sql:348; mutation: old `round(coalesce(p_amount,0), 2) <> round(v_session.total, 2)`, new `... < round(v_session.total, 2)`
- Effective: yes, the line is in the effective definition (installed `prosrc` in the template matches the file; the mutated definition was re-read from the clone and differs from the template in exactly that line)
- What is wrong: The paid-amount check can be weakened from 'not equal' to 'less than' and every suite passes: an OVERPAID amount (or an amount that exceeds the session total) would then finalize the session and create a paid order. The only test of this check covers an underpayment.
- Evidence: `results/dynamic/mutation-mutB.md` row M056; `mutation-mutB.log` section for M056 shows every expected suite passing and the full directory run reporting only the two quarantined suites as failures
- How to reproduce or confirm: clone `sma_chain_template`, run `scratchpad/mutB/M056.sql` (the mutated function) on the clone, then run the suites listed in the M056 row of `mutants.tsv` with `.github/sql-ci/run.sh` conventions; all pass
- Impact: money path; a regression of this line would reach the default branch with a green SQL suite gate
- Confidence: high that the line is untested; the mutant is not equivalent
- Suggested fix: Add a case calling `finalize_checkout_session` with `p_amount` greater than the session total (for example total + 0.01 and total * 2) and assert the 'Paid amount ... does not match order total ...' P0001 error and that no order is created.
- Live step implied: none (test addition only)

### F-DYN-mutB-003

- Severity: medium
- Aspect: test gap (mutation survivor M058)
- Where: `finalize_checkout_session`, 20260712170000_checkout_sessions_hardening.sql:364; mutation: old `coalesce(p_currency, 'SAR')`, new `coalesce(p_currency, 'USD')`
- Effective: yes, the line is in the effective definition (installed `prosrc` in the template matches the file; the mutated definition was re-read from the clone and differs from the template in exactly that line)
- What is wrong: The default currency written to the paid `payment_records` row when the caller passes no currency can change from SAR to USD and no suite notices. No suite finalizes a session with a null `p_currency` and reads back `payment_records.currency`.
- Evidence: `results/dynamic/mutation-mutB.md` row M058; `mutation-mutB.log` section for M058 shows every expected suite passing and the full directory run reporting only the two quarantined suites as failures
- How to reproduce or confirm: clone `sma_chain_template`, run `scratchpad/mutB/M058.sql` (the mutated function) on the clone, then run the suites listed in the M058 row of `mutants.tsv` with `.github/sql-ci/run.sh` conventions; all pass
- Impact: money path; a regression of this line would reach the default branch with a green SQL suite gate
- Confidence: high that the line is untested; the mutant is not equivalent
- Suggested fix: Add a case finalizing with `p_currency => null` and assert `payment_records.currency = 'SAR'`; also one with an explicit currency to pin that it is kept.
- Live step implied: none (test addition only)

### F-DYN-mutB-004

- Severity: medium
- Aspect: test gap (mutation survivor M059)
- Where: `confirm_order_payment`, 20261003120000_moyasar_only_payments.sql:2205; mutation: old `p_amount is distinct from v_order.total`, new `p_amount < v_order.total`
- Effective: yes, the line is in the effective definition (installed `prosrc` in the template matches the file; the mutated definition was re-read from the clone and differs from the template in exactly that line)
- What is wrong: The amount check on the direct (cash-to-online) confirm path can be weakened from 'any difference' to 'strictly less' and all suites pass. The mutant accepts an overpayment, and also accepts a NULL amount (the comparison is then NULL, so the branch is skipped and an order is marked paid with a NULL amount in `payment_records`). Only underpayment is tested.
- Evidence: `results/dynamic/mutation-mutB.md` row M059; `mutation-mutB.log` section for M059 shows every expected suite passing and the full directory run reporting only the two quarantined suites as failures
- How to reproduce or confirm: clone `sma_chain_template`, run `scratchpad/mutB/M059.sql` (the mutated function) on the clone, then run the suites listed in the M059 row of `mutants.tsv` with `.github/sql-ci/run.sh` conventions; all pass
- Impact: money path; a regression of this line would reach the default branch with a green SQL suite gate
- Confidence: high that the line is untested; the mutant is not equivalent
- Suggested fix: Add two cases to `moyasar_only_payments_test.sql`: `p_amount` above the order total and `p_amount` null, each asserting the 'Payment amount ... does not match order total' error, a `failed` payment record and `payment_status` still unpaid.
- Live step implied: none (test addition only)

### F-DYN-mutB-005

- Severity: medium
- Aspect: test gap (mutation survivor M065)
- Where: `claim_order_refund`, 20261022120000_pos_resend_refund_guards.sql:514; mutation: old `o.status in ('received', 'cancelled')`, new `o.status in ('received', 'cancelled', 'delivered')`
- Effective: yes, the line is in the effective definition (installed `prosrc` in the template matches the file; the mutated definition was re-read from the clone and differs from the template in exactly that line)
- What is wrong: The order-status filter that decides which refunds a worker may claim can be widened to include `delivered` orders and every suite passes, so a refund for an order the customer already received could be claimed. The suites assert that listed statuses are claimed, not that other statuses (delivered, preparing, out_for_delivery) are refused.
- Evidence: `results/dynamic/mutation-mutB.md` row M065; `mutation-mutB.log` section for M065 shows every expected suite passing and the full directory run reporting only the two quarantined suites as failures
- How to reproduce or confirm: clone `sma_chain_template`, run `scratchpad/mutB/M065.sql` (the mutated function) on the clone, then run the suites listed in the M065 row of `mutants.tsv` with `.github/sql-ci/run.sh` conventions; all pass
- Impact: money path; a regression of this line would reach the default branch with a green SQL suite gate
- Confidence: high that the line is untested; the mutant is not equivalent
- Suggested fix: In `pos_resend_refund_guards_test.sql` (or `order_refund_claim_liveness_test.sql`) add a pending refund row on an order with status `delivered` (and one per remaining status) and assert `claim_order_refund` returns nothing for each.
- Live step implied: none (test addition only)
