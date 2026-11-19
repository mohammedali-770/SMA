# Cross-references: DBM-39

- `apps/mobile/src/features/orders/orderConfirmation.ts:192-196`: the doc
  comment says a cancelled order "never promises an automatic refund, because
  the server no longer … automatically refunds one (20261012120000)". After
  `20261018120000` the server does refund a cancelled paid card order. The
  code below it (lines 205-214) already shows `cancelled_refund_pending`. The
  app package (MOR-*) should record the stale comment. See F-DBM-39-001.
- `public.export_my_data()` (effective at `20261014120000…:214`) maps
  `order_refunds.reason` with a two-way case; the new reason `order_cancelled`
  written at `20261018120000…:264` falls to the generic sentence (already
  F-DBM-37-003).
- `payment-refund` chooses its secret key by the `mode` of the order's paid
  payment record (`supabase/functions/payment-refund/index.ts:155-161`). A
  cancelled order paid in TEST mode under `PAYMENT_ALLOW_TEST_CHECKOUT` is
  enrolled by `20261018120000` like any other; an EFP auditor should confirm
  the worker then refunds it with the TEST key.
- No consumer filters `order_refunds.reason`: `grep -rn "pos_delivery_failed_after_customer_retries\|'order_cancelled'"`
  over `.ts`, `.tsx` and `.sql` finds only migrations, SQL tests, the export
  and the POS-gate status strings, not the refund worker, claim or watchdog
  rules. A refund with reason `order_cancelled` is processed like any other.
- `confirm_order_payment` (effective at `20261003120000`) does not refuse a
  cancelled order and also releases `awaiting_payment` to `pending` on it; the
  POS gate of `20261015120000` parks such an order (DBM-37). DBM-39's late
  capture refund depends on that function continuing to accept the capture.
- The 9 foreign keys in `public` covered only by a partial index (measured on a
  clone after `20261017120000`) would remain advisor 0001 findings if the
  linter does not count partial indexes; X-audit or live comparison should
  read the advisor after the apply.
