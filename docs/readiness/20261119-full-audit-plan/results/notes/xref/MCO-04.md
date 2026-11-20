# MCO-04 cross-references

- **Mobile i18n (`apps/mobile/src/i18n/strings.ts`)**: `payStatusFailed`
  ("Failed" / «فشل», `:234` / `:614`) is shown for the dialog's `error` state
  as well as `failed` (F-MCO-04-001). Whoever audits `strings.ts` should note
  that no key exists for an outcome-unknown pill, and that `payStatusExpired`
  «منتهية» and `payStatusPending` «قيد المعالجة» have not been checked by a
  native reader here.
- **Mobile checkout screen (`CheckoutScreen.tsx`, MCO-01)**: the dialog's
  `busy` prop is set only by `verifyPaymentSession` (`:1010`, `:1042`); during
  `runOnlinePayment` it stays false, and double-start is held off by
  `payRunningRef` (`:913-914`) instead. `retryFresh` (`:1083-1087`) calls
  `placeOrder`, whose same-frame guard is the subject of F-MCO-01-008.
- **Payment WebView screen (`app/payment/checkout.tsx`)**: it ignores
  `NavResult.session` and uses its route param (F-MCO-04-005). That screen's
  package should keep that property; a change that starts reading the URL's
  session would let any https page in the WebView choose which session the
  app verifies.
- **Accessibility (`design-system/ui/a11yState.test.ts:35-40`)**:
  `PaymentMethodPicker.tsx` is the only file on `NOT_YET_CONVERTED`
  (F-MCO-04-002).
- **Mobile typecheck**: `--noUnusedLocals` flags unused `React`,
  `StyleSheet` and `color` imports across `features/checkout/view/`, including
  `CheckoutFooter.tsx`, `CheckoutLines.tsx`, `CouponRow.tsx`,
  `DeliveryLocationSection.tsx` and `Dialog.tsx`, which belong to other
  packages.
