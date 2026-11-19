# Cross-references from EFP-05

- `_shared/lazywaitApi.ts:621-642,926` still exports `buildUpdateOnlinePaymentRequest` and the client method
  `updateOnlinePayment`. Nothing calls either outside `lazywaitApi.test.ts`. That is dead code for the EFL package
  that owns `lazywaitApi.ts`. It is recorded here as F-EFP-05-002.
- `lazywait-sync/index.ts:242` reads the paid payment record without `mode`, so a TEST payment reaches the POS as
  `status: 'approved'` (`posPaidFlag.ts:136`). The EFL and EFP-06 (`posPaidFlag.ts`) packages should check that
  against F-EFP-05-001.
- `PAYMENT_ALLOW_TEST_CHECKOUT` is read at `payment-initiate/index.ts:379,441,521` and at `_shared/moyasarVerify.ts:342`
  only. EFP-07 (payment-initiate) and the owner of `moyasarVerify.ts` should cite F-EFP-05-001 rather than raise it again.
- `triggerLazywaitSyncOnce`'s only caller is `_shared/moyasarVerify.ts:512-516`, inside `runAfterResponse`.
- X-audit, live (§7.2): whether the `PAYMENT_ALLOW_TEST_CHECKOUT` secret exists in Production (secret names are listable
  without values), the payment row's mode and the Online Payment switch decide whether F-EFP-05-001 is reachable today.
