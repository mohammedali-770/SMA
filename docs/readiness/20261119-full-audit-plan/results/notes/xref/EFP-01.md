# Cross-references from EFP-01

For later packages. Each item was observed while checking the payment fakes
against the effective SQL; none is a finding of EFP-01 except where noted.

## For the DBM owner of `20261003120000_moyasar_only_payments.sql`

- `confirm_order_payment` (effective definition at `:2170`) inserts a `failed`
  `payment_records` row on an amount mismatch and then raises, which rolls the
  insert back. Measured on a clone of `sma_chain_template`: after
  `confirm_order_payment(order, 'moyasar', 'pay_mismatch', 49.00, null)` against
  a 50.00 order raised `Payment amount 49.00 does not match order total 50.00`,
  `select count(*) from payment_records where provider_ref = 'pay_mismatch'`
  returned `0`. The insert is dead code; any reader who expects a durable record
  of a mismatched payment will not find one. Check whether a caller relies on it.
- `begin_session_attempt` (`:225`) writes `update public.checkout_sessions set
  status = 'expired'` and then raises `Checkout session expired`; the same
  rollback makes that update dead (not executed here, same mechanism).
- Both raise `Order % not found` / `Checkout session % not found` with no
  errcode, so the SQLSTATE is `P0001` (measured for `confirm_order_payment`),
  the same code as the deliberate refusals.

## For the package that owns `payment-refund/index.ts`

- Since `20261016120000`, `finalize_order_refund(p_status => 'pending')` on a
  refund's tenth attempt writes `failed` (`retry_limit_reached` or the release's
  own code). The worker pushes `outcome: 'pending'` for every release
  (`payment-refund/index.ts:180`, `:242`) and passes `verdict.outcome` to
  `decideRefundLogging` (`:316`), so its JSON reply and its outcome log can say
  `pending` for a refund the database has just failed. Check what is recorded
  in `integration_sync_logs` for that case.
- The header comment at `payment-refund/index.ts:34-39` describes the
  20261013120000 queue and does not mention the back-off or the cap.

## For the package that owns `paymentRefundQueue.test.ts`

- `:105-116` ("serves two stuck refunds in turn across runs") and `:131-144`
  ("the next run could not ask Moyasar what the first attempt did") pass only
  because the fake has no back-off (F-EFP-01-001). On the effective SQL, the
  second immediate run claims nothing.

## For the packages that own `payment-initiate` and `payment-verify`

- The ownership gates (`payment-initiate/index.ts:67-69`, `:79-86`;
  `payment-verify/index.ts:63-66`) are proven only by source shape
  (`paymentWiring.test.ts:215-219`) and by SQL RLS suites; the handler-level
  fakes cannot fail on them (F-EFP-01-002).

## For the cross audit of `#511` (payment functions do not call the POS)

- `FakeMoyasar.fetch` (`paymentFakes.ts:869`) throws for any host other than
  `api.moyasar.com`, and records only Moyasar requests, so a test that wants to
  count POS requests must replace `fetch` itself, as
  `paymentPosTiming.test.ts:48-58` does. `moyasarVerify.ts:49` still imports
  `triggerLazywaitSyncOnce`: the payment path kicks `lazywait-sync` through
  `SUPABASE_URL`, not the POS directly. Confirm in the moyasarVerify package.
