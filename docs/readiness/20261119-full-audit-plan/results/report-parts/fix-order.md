## Suggested order of fixes

No fix is made by the audit. This is an order for when the owner asks for fixes, by risk: issues still live in the card-payment, refund and access paths first, then the change-control hook bypasses, then privacy and retention, then documentation corrections and test gaps. Each item gives the direction of the change only, the issues it closes, and the live step it implies. Every live step is an action that needs the owner's explicit approval under `CLAUDE.md` section 5; approval for one is not approval for the next, and a migration is applied by naming its version, never in bulk.

**Kind tags.** `TEST` = test-only, no production behaviour change. `REPO` = repository text or hook only, nothing deployed. `MIG` = needs a migration apply. `FN` = needs an Edge Function deploy. `APP` = needs an EAS build to reach customers. `CON` = console deploy (a merge reaches Production, `CLAUDE.md` section 13). `DASH` = a dashboard or secret setting. `OWN` = needs an owner decision first.

**Already closed in the repository, so not in the list:** H08, H09, H10, H11, H14 (new rows), H15, H16 (hard deletes), H17, H18, H19 (high-A) and HB5, HB6, HB7 (high-B). Their closure in Production still depends on reads L1 and L2 and, for H14, L9 (see `not-verified.md`, group (a)); those reads are the first step before any item below that touches the same functions.

**Summary: 25 items.** Test-only (no production behaviour change): 15, 16, 25. Repository text or hook only: 17, 18, 23, and the text half of 21. Need a migration apply: 3, 5, 8, 10, 11, 12, 13, 14, 22, and 6 and 24 in part. Need a function deploy: 1, 2, 8, 13, 20, and 6 if the fix is in the worker. Need an app build: 4, and 21 and 24 in part. Console deploy: 7, 24, and 11 in part. Dashboard or secret setting only: 9, 19 (items 5, 12 and 13 also include a dashboard check). Owner decision first: 5, 8, 19, 20, 21, 22.

### A. Card payment, refund and access paths still live

1. **Treat an unreadable refund lookup as "unknown", not "nothing refunded".** In `payment-refund`, make a lookup whose body is empty, not JSON, cut off or not a payment return `null` so the row is released, and invert the test that pins the permissive answer (`moyasarRefund.test.ts:163-166`).
   - Closes: H02, F-EFP-04-S001, F-EFP-04-002.
   - Live step: `payment-refund` function deploy (`FN`). No migration. Do first: this is the one money-out defect that is not fixed anywhere and the refund worker runs every five minutes on the repository's record.

2. **Make the webhook retry on any non-404 failure of the sibling-invoice read.** Answer retry for 401, 403, 408 and 429 (keep "none" for 404), add one test per class, add tests for the five deletable guards, and close the enabled-without-trigger-secret reaper skip.
   - Closes: F-DELTA-07-001, F-DELTA-07-003, F-DELTA-07-002; the answered-200 half of H03 and F-X09-001 that remains.
   - Live step: `payment-webhook` function deploy (`FN`).

3. **Stop a lapsed-window captured attempt from being invisible to the session lookup.** Make the `initiated` arm of the `begin_checkout_session` lookup also true when the attempt carries a provider reference, sharing one predicate with `loyalty_points_reserved` and `checkout_session_may_still_capture`; add the lapsed-window suite case.
   - Closes: F-DELTA-04-001 (same cart paid twice); the open residual of H05.
   - Live step: a migration redefining `begin_checkout_session` (`MIG`), applied by version; no function deploy. It does not move the `place_order` / `compute_order_snapshot` hash pair. Read L9 first to see whether a double-paid session ever occurred.

4. **Key the pending card-checkout pointer by account and clear it at sign-out; compare totals on screen entry.** Replace the single device-wide storage key, clear it in `signOut`, stop relying on the server's exact not-found sentence, apply the total and key comparison on the screen-entry resume path (or open nothing and let Place Order resume), tell the customer when a changed total cannot be retried, give the receipt text for `order_in_progress`, and change the test that pins the old behaviour (`paymentWiring.test.ts:1090`).
   - Closes: H07, F-MCO-01-S001, F-MCO-02-S001, F-MCO-02-001; the client half of H05 (F-DELTA-08-001, F-MCO-01-S002); F-DELTA-10-003; the receipt-wording residual of H13.
   - Live step: an EAS build (`APP`), owner action. Whether the build that carries the earlier client fixes has already shipped is unknown (`not-verified.md`, group (b)); ask that before building.

5. **Make enrolling a second factor a provisioning step, not a first-use choice.** Check `auth.mfa_factors` for a verified factor inside `is_admin()` and `is_staff()` (or equivalent) so an AAL1 session cannot enrol its own authenticator; consider a database guard on the last administrator for account deletion.
   - Closes: H01, F-X05-002; optionally the unknown last-administrator guard noted under H19.
   - Live step: owner decision (`OWN`), then a migration (`MIG`) redefining the role predicates every RLS policy uses, so it moves every gate: run the full suite with a harness that no longer stubs AAL2 (item 16) first. Before any change, a read-only check that every administrator and accountant holds a verified factor, and a Supabase Auth dashboard check of whether hosted Auth allows AAL1 enrolment (`DASH`, B3).

6. **Park a provably never-connected POS send in a state the customer message and the retry path agree on.** Make `pos_failed` match a proven, unscheduled `failed` order (or stop rewriting to a status the predicate rejects), add a suite case that drives connect failure through the claim and the deadline sweep, and correct the two comments.
   - Closes: F-DELTA-09-001; relates to F-X09-003.
   - Live step: a migration (`MIG`) for the predicate, and a `lazywait-sync` deploy (`FN`) if the fix is made in the worker.

7. **Confirm the enable switches that save without a prompt.** Add a confirmation, stating the effect, to the Payment (and Email, SMS while external dispatch can be on) enable switch and to the pickup-only switch; make the broadcast confirmation say the audience can be smaller than the quoted count; fix the legal-document save prompt for an inactive document.
   - Closes: F-DELTA-11-001, F-DELTA-12-001, F-DELTA-12-004, F-DELTA-11-003; test gap F-DELTA-11-004.
   - Live step: console deploy (`CON`); a merge reaches Production, so it is an owner action under section 5.

8. **Add the missing sweep that confirms open card attempts against Moyasar.** A scheduled function that asks Moyasar about attempts open longer than a threshold, confirms or closes them, and raises an alert when a captured payment has no order; decide who receives payment alerts (gap PG-25 and PG-10 in `docs/readiness/20261113-card-payments-gaps.md`).
   - Closes: the remaining half of H03, F-X09-001, F-DBM-36-003, F-DBM-38-005.
   - Live step: a cron migration (`MIG`), a function deploy (`FN`), and an owner decision on recipients (`OWN`), each separately approved. Larger than items 1 to 7; schedule after them.

9. **Remove the test-checkout secrets now that card payment is live.** Read that `PAYMENT_ALLOW_TEST_CHECKOUT` is unset or the allowlist empty (presence and length only), then delete both secrets.
   - Closes: H12 residual, F-EFP-05-S005.
   - Live step: a secret change in the Supabase dashboard (`DASH`, owner action). No code change.

10. **Close the database residuals on the money path.** Make `place_order`'s unique-violation handler raise instead of returning an all-NULL row and stop burning order numbers on refused calls; make `insert_order_from_snapshot` tolerate a vanished catalogue row; keep a captured payment's only record when its finalize failed and its expired session is erased; return the right error on a concurrent same-key points retry.
    - Closes: H06 residual, H16 residual, F-DBM-04-003, F-DELTA-01-001; decision on the H04 shortfall residual (refuse a charged order whose balance fell, or keep recording it).
    - Live step: a migration (`MIG`) that moves the money-path hash pair; record the new pair at apply. Read the live `order_number_seq` first (not on the L1 to L10 list).

11. **Settle what a refund gives back.** A card order refunded because it never reached the kitchen should release its points and coupon use and stop counting as sales; the reserved coupon uses on the card path; the reports and CSV exports should tell refunded from settled; a refund written `failed` by lease expiry should not let the order move on.
    - Closes: F-X02-002, F-X02-003, F-X02-004, F-X03-003 (the `failed` residual F-DELTA-03-002).
    - Live step: a migration (`MIG`) and possibly a console deploy for the reports (`CON`); the X16 note says the first, third and fourth were not re-verified at the tip.

12. **Give parked orders and alert states an exit.** Let staff acknowledge an order parked as `order_progressed` or `refund_started`; stop the stranded alert, R1, R12 and the platform rollup counting a fulfilled-by-hand order as critical; raise a rule for `confirmation_required`; make the card alert say which incident; make job health see an evaluator that fails every tick; add a failure signal for the mail channel.
    - Closes: F-DELTA-03-003, F-DELTA-03-004, F-X16-001, F-X16-002, F-X16-003, F-X16-006, F-DBM-09-001; part of F-X16-004.
    - Live step: a migration (`MIG`); an uptime monitor outside the repository is an owner setting (`DASH`, B6).

13. **Stop a third party spending a customer's login budget.** Give the budget a requester identity, and set and check the code length, expiry and attempt limit in the repository.
    - Closes: F-DBM-21-S001, F-X05-003, F-X05-004.
    - Live step: a migration (`MIG`), an `auth-send-sms-whatsapp` deploy (`FN`), and a Supabase Auth dashboard check of the live limits (`DASH`, B3).

14. **Audit the administrator's direct writes and fix the search spoof.** Write an audit row for direct changes to add-on prices, delivery fees, campaigns, loyalty multipliers, legal documents, banners and customer profiles; stop a customer making their profile indistinguishable from a staff candidate in the role and comp search.
    - Closes: F-X01-001, F-X01-002.
    - Live step: a migration (`MIG`).

15. **Tests for the money path and payment amount checks that survived mutation.** Cases for `paid_at` on the snapshot path, coupon `usage_count` and the exact-minimum subtotal, the `begin_checkout_session` null-customer gate, the finalize amount and currency default, the `confirm_order_payment` amount check, the `claim_order_refund` status list, and `adjust_loyalty_points` arithmetic and clamp.
    - Closes: F-DYN-mutA-001, F-DYN-mutA-002, F-DYN-mutA-003, F-DYN-mutB-001, F-DYN-mutB-002, F-DYN-mutB-003, F-DYN-mutB-004, F-DYN-mutB-005, F-DYN-mutC-001, F-DYN-mutC-005; F-DELTA-06-001, F-DELTA-06-002.
    - Live step: none (`TEST`). These sit in the payment area; confirm with the owner that tests there are allowed before writing them (X12-20-SUMMARY).

16. **Tests for the admin gates and customer-reachable read policies that survived mutation, and a switchable AAL2 in the harness.** Role-switched suites that call each gate as customer, accountant and admin; cross-customer read tests for order lines, addresses, refunds and payment records; replace the harness's constant `jwt_has_aal2()` with one a test can turn off, then add the AAL2 mutants that could not be run.
    - Closes: F-DYN-mutC-002, F-DYN-mutC-003, F-DYN-mutC-004, F-DYN-mutC-006 to F-DYN-mutC-018, F-DYN-mutD-001 to F-DYN-mutD-010, F-X12-005, F-X12-006; the AAL2 gap recorded in `dynamic/mutants.md`.
    - Live step: none (`TEST`). Do before item 5 changes the predicates.

### B. Change-control hook bypasses

17. **Close the branch-switch bypass.** Recompute the protected-branch decision per command segment: deny a switch to a protected name followed by commit, push or rebase in one call, deny `git push origin HEAD` and a bare push when the segment's target is protected, deny a rebase onto a protected name, and cover arguments read from elsewhere and retargeted checkouts.
    - Closes: HB2, F-GOV-01-S001, F-GOV-01-004, F-GOV-01-005.
    - Live step: none (`REPO`, a pull request merged on the owner's word). A ruleset covering `main` is item 19.

18. **Close the forbidden-Supabase-command bypass.** Match `db push`, `migration repair`, `migration up --linked` and `db reset --remote` or `--project-ref` wherever they appear in a segment (wrappers, paths, subshells, assignments), make the guard fail closed on long commands, and keep the test-script execute bits and the registration check honest.
    - Closes: HB1, F-GOV-01-S002, F-GOV-01-001, F-GOV-01-002, F-GOV-01-003, F-X18-001, F-DYN-gates-003.
    - Live step: none (`REPO`).

19. **Put the controls the hook cannot replace on the server.** Cover `main` with a ruleset, decide on required reviews and the required `Documentation` and `Change-control guard` checks, decide how the hook's matcher should treat MCP write tools, and decide whether a merged, green commit should be the only source of a deploy or a migration apply.
    - Closes: the server half of HB2, F-X18-002, F-X18-003, F-X18-006; the MCP-tool matcher gap from GOV-01 and GOV-03.
    - Live step: GitHub dashboard settings (`DASH`, `OWN`), B1 and B2. A required check can block merges, so the owner chooses.

20. **Lock the Edge Function imports.** Pin `supabase-js` (21 of 24 functions) and the two unhashed URL imports; make the pin checker catch a flow-mapping `uses:` and a `:latest` image tag; record a hash for the vendored script.
    - Closes: F-X13-001, F-X13-002, F-X13-003.
    - Live step: a redeploy of the affected functions (`FN`, `OWN`): it changes every deploy, so the owner decides when.

### C. Privacy and retention

21. **Correct the card-payment legal and store text before the owner enters anything, and decide the deletion promise.** Fix the store-answers draft so the POS is a recipient of card scheme, last four digits and approval reference (and the eight quoted passages that no longer match); rewrite the legal drafts' publishing plan now that card payment is on; read the four live legal rows; decide whether the in-app deletion text or the behaviour changes (30 days against a hand-off to a person with no end date); correct the store listing and review-note claims.
    - Closes: HB3, HB4, F-DLG-09-001, F-DLG-09-004, F-DLG-09-005, F-DLG-09-006, F-DLG-10-009, F-DELTA-24-004, F-X19-001, F-X19-002, F-X19-003, F-X19-004.
    - Live step: the text is `REPO`; entering store answers, publishing legal text and any in-app wording change are owner actions (`OWN`; an in-app change needs `APP`). The owner must not enter the "shared = No" answer for payment data until the draft is corrected.

22. **Make erasure and retention match what the documents say.** Decide and document what the POS keeps after erasure and whether the vendor is asked to delete; set a retention rule for online checkout-attempt copies of address and notes and for the POS error text; clear the comp audit reason on erasure; watch database size against the 500 MB cap and prune the largest per-order tables.
    - Closes: F-X06-001, F-X06-002, F-X06-003, F-X06-004, F-X06-008, F-X15-001; F-DBM-23-S005 (expiry day) as a terms question for counsel.
    - Live step: an owner and counsel decision (`OWN`), then a migration (`MIG`) for the retention jobs; the record of processing and Data Safety answers are `REPO` / `OWN`.

### D. Console and app polish, documentation, test gaps

23. **Documentation corrections, one pull request per owning document.** Refund job and card payment switch state, retry behaviour, the sign-in function names, the stale "not applied" and "off" sentences, rollback notes, the wrong cross-references and counts, the reviewer-login text, `INCIDENT_RESPONSE.md`'s retired manual refund, and the generated-reference defects.
    - Closes: F-X17-001 to F-X17-007, F-X16-005, F-X20-003, F-DELTA-17-001 to F-DELTA-25-002 (the low and info documentation findings; `index/delta-fix-map.md` lists each), F-DYN-sql-001, F-DELTA-01-002, F-DELTA-02-001, F-DELTA-02-003, F-DELTA-05-005, F-DELTA-10-002, F-DELTA-11-005, F-DELTA-12-003 (leftover comments and headers).
    - Live step: none (`REPO`). F-X17-001 and F-X17-002 need the L5 and L6 reads first so the corrected text is true.

24. **Console and app fixes that are not payment or access.** Make the console shell bilingual and give the Sign out button a name; fix the console status colours and the Arabic and phone-number layout items; make the CSV image import check the https rule before the first write; show a refresh failure separately from a save failure; fix the stale-tab language read; remove or back the dead Brand and social fields; the customer app's headings and iOS mirroring check.
    - Closes: F-X14-001 to F-X14-016, F-X20-001, F-DELTA-04-003, F-DELTA-15-001, F-DELTA-14-001, F-DELTA-14-002, F-DELTA-13-001, F-DELTA-10-001, F-DELTA-04-002, F-DELTA-05-004.
    - Live step: console deploy (`CON`) for the console half, an EAS build (`APP`) for the app half, and a migration (`MIG`) for `is_https_image_url` (F-DELTA-04-002); Arabic strings need a native read first (`not-verified.md`, group (d)).

25. **Remaining test and CI gaps.** Behavioural tests for the Edge Function handlers that have none (17 of 24), the "order updates" preference filter, the refund state-transition guard, and the quarantined Lazywait suites; make the mobile lint gate real; fix the six over-long mobile files; lift coverage on the access-gate handlers; make the idempotence replay and the `PGHOST` handling tell the truth; pin the properties the new suites claim.
    - Closes: F-X12-001, F-X12-004, F-X12-007, F-DYN-deno-001, F-DYN-gates-001, F-DYN-gates-002, F-DYN-gates-004, F-DYN-sql-002, F-DYN-sql-003, F-DYN-sql-004, F-DYN-deno-002, F-DELTA-05-001 to F-DELTA-05-003, F-DELTA-06-003 to F-DELTA-06-005, F-DELTA-08-002, F-DELTA-08-003, F-DELTA-13-002, F-DELTA-15-002, F-DELTA-15-004.
    - Live step: none (`TEST`).
