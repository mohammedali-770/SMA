# Cross-references from DRF-03

Leads for other packages and cross-cutting audits. Each was seen while reading
the card-payment gaps register and its fact-check, and each was confirmed at the
lines given in the pinned tree. None is a finding of DRF-03 unless a finding ID
is named.

- **`CLAUDE.md:90` points at the gaps register as the thing to read "next"** and
  says the next step is 47.10 (the two proxy emails). At the pinned tree
  `docs/OWNER_ACTIONS.md:4763-4767` records 47.16 (refund job on) done on
  2026-11-19, and the register itself is stale for PG-07 and PG-13
  (F-DRF-03-002). The same paragraph survives at `CLAUDE.md:99` in 50a2241. For
  GOV-03 and the claims register of `CLAUDE.md`.
- **`docs/OWNER_ACTIONS.md:4876-4879` (47.18 step 4)** still says "Read 47.20
  first: cancelling the order does not refund it", while 47.20
  (`:4942-4947`) says a cancelled paid card order is refunded automatically once
  `20261018…_refund_cancelled_paid_orders` is applied, and staff must not also
  refund by hand. Two passages of one document disagree. For DOC and DOW
  packages that own `OWNER_ACTIONS.md`.
- **`docs/MIGRATIONS.md` section 70 and ledger row 123 (pinned)** say the
  migration is "WRITTEN 2026-11-19, NOT APPLIED". The current ledger
  (`docs/MIGRATIONS.md:1826` in 50a2241) says it was applied (live version
  stamp on 2026-11-19) and found by a live read on 2026-11-22 without having
  been recorded. For the DMG packages and X03; the Phase 7 live read should
  confirm the stamp.
- **`supabase/functions/_shared/lazywait.ts:998-1000`** says "`is_paid` is still
  NOT sent" while `lazywait.ts:962` sends it when `input.isPaid` is a boolean
  and `lazywait-sync/index.ts:325-347` passes `isPaid` for a certain card
  payment (#503). A comment that no longer matches its code. For EFL-01 to
  EFL-05; the surrounding comment block `lazywait.ts:462-482` should be read
  with it.
- **`supabase/functions/_shared/paymentTestCheckout.ts` (pinned)** let the bare
  secret `PAYMENT_ALLOW_TEST_CHECKOUT = 'true'` admit every signed-in customer to
  TEST-mode card checkout. The current tree requires a listed customer id. See
  F-DRF-03-003; the code finding belongs to the EFP packages and X03.
- **PG-05 remainder (`total mod 0.10`)** touches three money-path functions:
  `compute_order_snapshot` and `place_order` (floor of total over 0.10) and
  `begin_session_attempt` / `begin_payment_attempt` (minimum 1.00). For DBM-27,
  DBM-32 and X02; reproduction in F-DRF-03-001. The same remainder also reaches
  a cash order as a payable amount of 0.01 to 0.09; whether the cash path or the
  POS accepts such a total was not checked here.
- **The register's live claims** (G:89-94, 125, 130-136, 143, 156-160, 164-165)
  are listed in `results/notes/claims/DRF-03.md` as Phase 7 items. Read-only
  aggregates would settle: cron job state for `payment-refund-worker`, whether
  `PAYMENT_ALLOW_TEST_CHECKOUT` and `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` are
  set (names only, never values), `online_payment_enabled`, the payment row's
  mode, `operations_alert_settings.external_dispatch_enabled`, and live
  `payment_records` / `order_refunds` counts.
