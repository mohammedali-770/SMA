# Cross-references from EFP-07

- **EFP-04 (`_shared/moyasarVerify.ts`)**: `findInvoiceByReference` is the
  only guard `payment-initiate` has against a second invoice on a reused
  attempt (`payment-initiate/index.ts:217-233`, `:286-287`). EFP-04 recorded
  that it answers "no invoice" on any 200 body (F-EFP-04-003); together with
  F-EFP-07-001 and F-EFP-07-002 that is a third way to orphan an invoice.
- **EFP-04 (`_shared/moyasarVerify.ts:342`)**: the confirm path accepts a TEST
  attempt whenever `PAYMENT_ALLOW_TEST_CHECKOUT` is `'true'`, without the
  "still configured TEST" condition that `payment-initiate` adds at `:378-380`.
  A TEST invoice handed out just before a switch to live (switch left on)
  stays payable up to its `expired_at` (at most 60 minutes) and would confirm a
  real order. The initiate comment at `:372-376` is true of initiate only.
- **Payment-webhook / payment-verify owners**: both locate an attempt only by
  `provider_checkout_ref` (webhook `:163-172`, verify `:195`, `:259`), or by
  `provider_ref` once stamped. A payment on an invoice whose id is not stored
  on a row is acknowledged as `unknown payment` and never confirmed. A
  fallback on `metadata.reference_transaction` would close F-EFP-07-001's
  impact from the receiving side.
- **Refund packages (`order_refund_due`, `claim_order_refund`)**:
  `payment-refund/index.ts:158-161` chooses the secret key's mode from the
  newest `paid` `payment_records` row for the ORDER, not the row whose
  `provider_ref` equals `order_refunds.charge_ref`. Equivalent while an order
  has one paid row; worth confirming that duplicate-payment rows never carry
  `status = 'paid'`.
- **Mobile checkout (`CheckoutScreen.tsx:319-328`, `:913-914`)**: the
  single-flight guard is a component ref; recovery on remount or cold start
  calls `runOnlinePayment` for an unresolved session, which re-runs
  `payment-initiate`. Relevant to F-EFP-07-001's reachability.
- **Cron / scheduler owners**: whether the `payment-refund-worker` job is
  scheduled live is not visible from these files; `config.toml:104-105` says
  it stays off until the owner re-enables it.
