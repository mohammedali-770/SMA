# DRF-03 findings: card-payment gaps register and the refund-policy fact-check

Package files: `docs/readiness/20261113-card-payments-gaps.md` (330 lines) and
`docs/readiness/20261113-card-payments-reviews/cancellation_refund_policy.review.md`
(227 lines). Both were read in full, line 1 to the last, from the pinned working
copy. Blobs recomputed with `git hash-object` on disk and equal to `ledger.tsv`.
The package has no code units. Lenses: PLAN.md 5.1 and 5.8. The claims register
is `results/notes/claims/DRF-03.md`; cross-package leads are in
`results/notes/xref/DRF-03.md`.

The review file is byte-identical in the current tree (50a2241). The gaps file
differs in one place only: the PG-06 row gained a sentence about the first half
of that fix being applied on 2026-11-22. Every other finding below is therefore
still present in the current copy of the document.

No critical or high findings. Nothing here exposes data or money; the documents
were accurate when written. The defects are in what they say today.

Method.

- **Code and migration citations.** All 89 `path:line` mentions (83 distinct)
  in the gaps file were resolved. Each was compared with the same lines at
  `04eb351` (the commit the document says it cites) and with the pinned tree. A
  hand sample of 25 cites at `04eb351` matched what the document says they show
  (for example `moyasarRefund.ts` IP-refusal and 4xx classification,
  `payment-refund/index.ts` `MAX_PER_RUN = 5`, the `moyasar.ts` duplicate
  message, `buildInvoicePayload` with no method field, the migration lines for
  PG-06, PG-16, PG-17, PG-24, PG-26, PG-28). The review's cites were resolved
  the same way.
- **History.** PR numbers and commit hashes (#467, #468, #470 to #473, #481,
  `04eb351`, `c430f97`, `d976f8c`, `de7edbe`, `902cd1a`, `52a3976`) were read
  with `git log` and agree with the subjects the document gives them. Ledger rows
  117 to 121 and their apply times agree with `docs/MIGRATIONS.md` (rows 117 to
  121, sections 64 to 68).
- **Arithmetic.** Bucket counts (12 + 9 + 10 = 31), the 1,440 and 288 refund
  claims a day, the roughly 43,000 requests a month and the refund back-off
  numbers were recomputed. The back-off and the R18 thresholds match
  `20261016…_refund_retry_backoff.sql` (5 minutes doubling to a 6-hour cap,
  warning after 1 hour, critical after 24 hours from `created_at`).
- **Execution.** F-DRF-03-001 was reproduced on a clone of the chain template
  (`audit_drf_03_1`, dropped afterwards; the template was not touched).
- **Live state** (counts of orders, accounts, cron jobs, the payment row, the
  `terms_conditions` text and the rest) is not checked here. Those claims are
  listed for Phase 7 in the claims register.

### F-DRF-03-001 The register says points that cover the whole order settle with no charge; any total that is not a multiple of 0.10 SAR leaves 0.01 to 0.09 and the card path refuses it

- Severity: medium
- Aspect: Documents (claim against code), money
- Where: `docs/readiness/20261113-card-payments-gaps.md:129` (PG-05 row, "Points that cover the whole order are fine: it is settled at once and nothing is charged"), `:183-185` (section 4, "Points that cover the whole order settle it with no charge; only a remainder of 0.01 to 0.99 SAR is refused"); code: `compute_order_snapshot` in `supabase/migrations/20260924…_place_order_variant_availability.sql:461-468`, `place_order` in the same file `:933`, `begin_checkout_session` zero-total branch `20260826…_checkout_zero_total_idempotency.sql:123-124`, `begin_session_attempt` minimum `20261003…_moyasar_only_payments.sql:271`
- Effective: yes (the document text and the code it describes are both the effective definitions)
- Fixed since the pinned commit: no. The PG-05 row and the section 4 note are unchanged at `docs/readiness/20261113-card-payments-gaps.md:129,183-185` in 50a2241, and the formula is still `floor(v_pre_loyalty / v_per_point)::int` at `supabase/migrations/20261019…_loyalty_points_reservation.sql:576` and `20260924…_place_order_variant_availability.sql:463,933`. The minimum is still refused at `20261019…_loyalty_points_reservation.sql:837`. Not executed on the current tree, which has no chain clone; read from source.
- What is wrong: The server redeems only whole points: `least(requested, balance, floor(total_before_points / 0.10))`. The discount is then `points * 0.10`. So when a customer holds enough points to cover the whole order, the remainder is `total mod 0.10`, between 0.00 and 0.09. It is zero only when the halalas of the total are a multiple of 10. Any other total leaves 0.01 to 0.09, which is above zero, so it is not settled at once (only `total <= 0` is), and below 1.00, so no card payment can be opened for it. The register describes this dead end only for a balance that falls just short of the order ("all but 0.01 to 0.99 SAR") and, in PG-31, for a percentage coupon. It states the full-cover case as safe. It is not.
- Evidence: Formula, `20260924…_place_order_variant_availability.sql:461-468`: `v_loyalty_redeemed := least(v_loyalty_req, v_bal_start, floor(v_pre_loyalty / v_per_point)::int);` then `v_loyalty_discount := least(round(v_loyalty_redeemed * v_per_point, 2), v_pre_loyalty);`. Zero-total branch, `20260826…:124`: `if v_session.total <= 0 then`. Minimum, `20261003…:271`: `if v_session.total < 1.00 then raise exception 'Order total is below the online payment minimum of 1.00 SAR'`. Run on a clone, as `postgres` with the harness's `test.auth_uid` set, seed branch and product 001 priced 23.45, a profile with 500 points, loyalty on, minimum 100, online payment on, pickup, one item, 500 points requested: `compute_order_snapshot` gave `subtotal 23.45`, `total 0.05`, `loyalty_points_redeemed 234`. `begin_checkout_session` then returned `SESSION status=pending_payment total=0.05 points=234`, and `begin_session_attempt(session, 'moyasar', 'live', 30)` returned `ATTEMPT REFUSED sqlstate=P0001 msg=Order total is below the online payment minimum of 1.00 SAR`. Arithmetic check: `floor(23.45/0.10) = 234`, `round(234*0.10, 2) = 23.40`, `23.45 - 23.40 = 0.05`.
- How to reproduce or confirm: on a clone of `sma_chain_template`, run the transaction above (insert an `auth.users` row, set the profile to 500 points with `phone_verified`, set `app_settings` loyalty on, `min_points_to_redeem = 100`, `online_payment_enabled = true`, set the product price to 23.45, set `test.auth_uid`, call the three functions), then roll back.
- Impact: A pickup customer with plenty of points who chooses card payment for a total such as 23.45 gets a pending checkout holding 234 points in its snapshot and a refusal at the payment step. The app's message ("Turn off points for this order, or pay in cash", `apps/mobile/src/i18n/strings.ts:228`) gives a way out, so this is a workaround case, not a loss. The reader of the register, though, is told the proposed copy-only fix for PG-05 covers a narrow case and that full-cover orders are safe, and neither is true. Whether real menu totals ever have a halala digit other than 0 is unknown here: catalog prices were not read (the seed prices are round).
- Confidence: confirmed for the behaviour (executed); the frequency on the live menu is unknown.
- Suggested fix: Correct both passages to say that the remainder is `total mod 0.10` in every case where points are used, so any card order whose total is not a multiple of 0.10 SAR and whose points cover it ends in the below-minimum refusal. Fold this into the owner decision the PG-05 row already offers (a server-side adjustment that leaves a payable amount or settles the remainder).
- Live step implied: none for the document. A server-side fix would be a migration that redefines `place_order` and `compute_order_snapshot` (money path, CLAUDE.md section 5 approval).

### F-DRF-03-002 The register still lists PG-07 and PG-13 as open and says the refund job is inactive; all three changed in the repository or live by 2026-11-19, and a stale reader would hand-refund a cancelled order

- Severity: medium
- Aspect: Documents (stale text presented as current), contradiction between documents
- Where: `docs/readiness/20261113-card-payments-gaps.md:131` (PG-07 row), `:143` (PG-13 row), `:97-102` (the "must be fixed before 47.18" summary naming PG-07), `:14,26,125` ("the refund job's cron is still inactive"), `:262-264` (amendment 5, the hand-refund procedure "for PG-02, PG-13 and PG-16"), `:258-261` (amendment 4, the manual cancel step); against `supabase/functions/_shared/posPaidFlag.ts:41-45` and `supabase/functions/lazywait-sync/index.ts:325-347` (PG-07), `supabase/migrations/20261018…_refund_cancelled_paid_orders.sql:1-9` (PG-13), `docs/OWNER_ACTIONS.md:4942-4947` and `:4765-4767` (47.20 and 47.16)
- Effective: yes (the text is what an owner or agent reads)
- Fixed since the pinned commit: no. The current copy of the document still says all of this at the same lines; only the PG-06 row changed. (Current code facts: `supabase/functions/_shared/posPaidFlag.ts` is unchanged and `docs/MIGRATIONS.md:1826` in 50a2241 records `20261018…` as applied.)
- What is wrong: (a) PG-07 says the order "is sent without the POS's `is_paid` flag (deliberately, pending your decision)" and tells the owner to look at the first live ticket and fix it first if it does not say paid. #503 (`eaab33c`, 2026-11-19) wired `is_paid` for a certain card payment; `posIsPaidFlag` returns `true` only for an online, paid order with a captured payment row. (b) PG-13 says "Cancelling a paid card order refunds nothing" and treats the decision (refund draft D1) as open. The owner decided on 2026-11-19 ("do the auto refund"); `20261018…_refund_cancelled_paid_orders.sql` enrols an automatic refund when an update makes an online order cancelled and paid. `docs/OWNER_ACTIONS.md:4942-4947` says that from the apply "staff must not also refund a cancelled order by hand" because the automatic attempt after a hand refund "raises a critical R14 `REFUND_FAILED` incident for a refund that was made". The register's amendment 5 and PG-13 still point staff at the hand refund. (c) The refund job: the register says at lines 14, 26 and 125 (twice) that its cron is still inactive, and at 125 that no refund runs yet; `docs/OWNER_ACTIONS.md:4765-4767` records it switched on at 04:47 UTC on 2026-11-19 ("cron job 6, `payment-refund-worker`, active"). (d) PG-04 says Moyasar's invoice-cancel call "exists and is unused"; `supabase/functions/payment-verify/index.ts:174-237` (`abandonSession`, #494) cancels invoices, but only for a checkout the customer replaced by changing the cart, so PG-04 itself is still open. The register's last edit (#483, 2026-11-18) predates all of these.
- Evidence: PG-07 row, `:131`: "The order is sent without the POS's `is_paid` flag (deliberately, pending your decision)". `posPaidFlag.ts:41-45`: `if (order.payment_method !== 'online' || order.payment_status !== 'paid') return undefined; ... return true;`. PG-13 row, `:143`: "Cancelling a paid card order refunds nothing." Migration header, `20261018…_refund_cancelled_paid_orders.sql:3-6`: "A paid card order that is cancelled is refunded automatically, in full ... The hand procedure (refund it in Moyasar's dashboard) is retired from the moment this file is applied." `git log -1 --format=%ad 8aac448..fe53628 -- docs/readiness/20261113-card-payments-gaps.md` shows the last edit is #483 (`235fcaa`, 2026-11-18); #502 and #503 merged on 2026-11-19.
- How to reproduce or confirm: read the PG-07 and PG-13 rows beside `docs/OWNER_ACTIONS.md:4942-4947` and `supabase/functions/lazywait-sync/index.ts:325-347`.
- Impact: The register is the document `CLAUDE.md` and `docs/OWNER_ACTIONS.md` send the owner to before the documents are published and before online payment is switched on. Following it, a person would (i) delay switch-on for two items already resolved, (ii) refund a cancelled card order by hand in the Moyasar dashboard and then meet a failed automatic refund and a critical R14 incident for a refund that was made, and (iii) think no refund can run. Online payment is off today, so no card order exists to be refunded twice. Moyasar is expected to refuse a refund beyond the amount paid but that was not tested (the register's own section 4).
- Confidence: confirmed (both sides quoted).
- Suggested fix: Add the same kind of dated status line the other rows carry to PG-07, PG-13, the refund-job sentences and amendment 5, or mark the whole register as superseded for those rows and point to `docs/OWNER_ACTIONS.md` 47.20 and 61.
- Live step implied: none.

### F-DRF-03-003 PG-12 and PG-18 describe the TEST-mode checkout refusal as unconditional; since 2026-11-18 a secret reopens it, and at the pinned commit it admitted every signed-in customer

- Severity: low
- Aspect: Documents (claim against code), payment
- Where: `docs/readiness/20261113-card-payments-gaps.md:142` (PG-12: "customer checkout is refused in TEST mode", evidence `payment-initiate/index.ts:355-356`), `:156` (PG-18); code `supabase/functions/payment-initiate/index.ts:353-379` and `supabase/functions/_shared/paymentTestCheckout.ts:1-30`
- Effective: yes
- Fixed since the pinned commit: partly, in the code only. At the pinned tree `paymentTestCheckout.ts:9-25` let `PAYMENT_ALLOW_TEST_CHECKOUT = 'true'` admit any customer. In 50a2241 `supabase/functions/_shared/paymentTestCheckout.ts:10-19,46-56` also requires the customer's id to be listed in `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` (audit finding F-EFP-05-001 is cited in that header). The document is unchanged at `docs/readiness/20261113-card-payments-gaps.md:142`.
- What is wrong: The register's PG-12 evidence says customer checkout is refused in TEST mode. #493 (`265e8f4`, 2026-11-18, the day of the register's last edit) added `testAttemptAllowed()` and the switch, and the console gate in `src/lib/onlinePaymentGate.ts:1-12,26-30` now accepts TEST as well as LIVE. The register never records the exception or the risk it carried (a published test card paying for a real order, sent to the kitchen for no money) while the secret was set. The "state at that moment" paragraph (`:89-94`) does not mention it either. PG-12's decision (a staff-only way to try card payment) is also now partly answered by the allow-list in the current code, but only for TEST keys.
- Evidence: `payment-initiate/index.ts:368-370` (pinned): "With PAYMENT_ALLOW_TEST_CHECKOUT exactly 'true', a customer may pay a real order with Moyasar TEST keys and test cards." Register `:142`: "customer checkout is refused in TEST mode".
- How to reproduce or confirm: read the two passages side by side.
- Impact: A reader of the register will not know that the secret must be unset before switch-on (the code header and `docs/OWNER_ACTIONS.md` say so), or that PG-12's premise changed. No money is exposed by the document; the exposure was in the code (EFP package).
- Confidence: confirmed.
- Suggested fix: Add one dated sentence to PG-12 and PG-18 naming the switch, the allow-list and the "unset before go-live" rule.
- Live step implied: none for the document. Whether the secret is set today is a Phase 7 owner-only read.

### F-DRF-03-004 The register opens with three stacked status notes that contradict each other and the rows below them

- Severity: low
- Aspect: Documents (5.8 contradictions inside one document)
- Where: `docs/readiness/20261113-card-payments-gaps.md:9-16,18-30,32-54,56-64`
- Effective: yes
- Fixed since the pinned commit: no (same lines in 50a2241).
- What is wrong: Lines 9-16 say all four gap-fix pull requests are merged and name which migrations are applied. Lines 46-51 (kept "as they were written") say PG-05 and PG-31 are not fixed "for app customers until that pull request is merged and the §47.17 build reaches them" and that PG-03 and PG-27 were "fixed on branch `fix/cancelled-orders-guard-20261114`, which is not merged and not live". Lines 56-59 say of PG-01, PG-02 and PG-25 "None of it is live until `20261013120000` is applied". The rows below say the opposite. The banner says "The notes that follow are kept as they were written" but nothing marks which paragraph is the current one, and the newest status paragraph (line 9, "Status on 2026-11-17") is itself older than the PG-01 numbers applied on 2026-11-18 (lines 18-26). The section 5 amendments carry the same pattern ("made on branch ... " for work long since merged).
- Evidence: line 50: "which is not merged and not live"; line 9: "All four gap-fix pull requests are merged"; PG-03 row: "Server half LIVE since 2026-11-14 17:27:37 UTC".
- How to reproduce or confirm: read lines 9-64 and the PG-03 and PG-01 rows.
- Impact: A reader can take either status as current. No operator action depends on the superseded wording, but the document's purpose is to be the one list to trust.
- Confidence: confirmed.
- Suggested fix: Move the history paragraphs below the tables under one "History, kept as written" heading and keep one dated current-status block on top.
- Live step implied: none.

### F-DRF-03-005 59 of the 83 distinct path:line references in the register no longer show the code they were written against, and one points past the end of its file

- Severity: info
- Aspect: Documents (references)
- Where: `docs/readiness/20261113-card-payments-gaps.md` (evidence columns of every row), `supabase/functions/_shared/paymentSync.ts:62-73` (cited at `:62-73`, file now 72 lines)
- Effective: yes
- Fixed since the pinned commit: no, and not expected: the document says its line references are at `04eb351` (`:88`, `:52-53`).
- What is wrong: Measured, not estimated: each cited range was extracted at `04eb351` and at the pinned tree and compared. 24 distinct references show identical text; 59 differ (the files were edited by #470 to #511); 1 is beyond the end of the file. Files whose cites moved most: `apps/mobile/src/features/checkout/CheckoutScreen.tsx`, `apps/mobile/src/i18n/strings.ts`, `docs/OWNER_ACTIONS.md`, `docs/PAYMENTS.md`, `supabase/functions/_shared/moyasarVerify.ts`. The doc discloses the commit in two places, but a reader of a row's evidence column does not see it.
- Evidence: a script resolved each `file:range`, then compared `git show 04eb351:<file>` lines with the working file's lines (counts above). The sample check of 25 cites at `04eb351` found every one matching its description, so the cites were correct when written.
- How to reproduce or confirm: for example `git show 04eb351:apps/mobile/src/i18n/strings.ts | sed -n 374,377p` against the same lines now (the strings moved to `:421` and nearby).
- Impact: Small. A reader following a cite lands on different text and must use `git show 04eb351`.
- Confidence: confirmed.
- Suggested fix: Write the commit beside each evidence cell, or cite symbol names.
- Live step implied: none.

### F-DRF-03-006 The refund-policy fact-check mis-targets one citation and one claim is contradicted by the register with no pointer in the review

- Severity: info
- Aspect: Documents (claim against code, cross-document contradiction)
- Where: `docs/readiness/20261113-card-payments-reviews/cancellation_refund_policy.review.md:70` (S1, "which requires `is_admin()` (20260918120000:641-650, 794-796)"), `:196-201` (N3, refund timing)
- Effective: yes
- Fixed since the pinned commit: no (byte-identical in 50a2241).
- What is wrong: (a) In S1 the `is_admin()` requirement is at `supabase/migrations/20260918…_loyalty_earn_on_settlement.sql:618`; lines 641-650 are the transition table and 794-796 the status update. The claim is true; the cite does not show it. (b) N3 says the 1-3 and 7-14 day refund figures "could not be found in Moyasar's public docs on 2026-11-13". The gaps register (`docs/readiness/20261113-card-payments-gaps.md:191-197`) says Moyasar's FAQ states them ("Mada cards: 24 hours to 3 business days. Credit cards: 7 to 14 business days") and marks the review's position superseded. The review carries a point-in-time banner (`:3-8`) but no pointer to that correction. Neither point changes the review's verdict.
- Evidence: the migration lines quoted above; the review's N3 text and the register's section 4 text.
- How to reproduce or confirm: read both files at the lines given.
- Impact: Negligible; the review is labelled provenance.
- Confidence: confirmed for (a); the FAQ page itself was not re-read (no web fetch made): unknown whether it still says this.
- Suggested fix: Add a one-line "superseded by the gaps register section 4" note under N3.
- Live step implied: none.
