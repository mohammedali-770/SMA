# MCO-02 state machines: the saved checkout session on the device

States of the AsyncStorage slot `sm.pendingCheckoutSession` (one per device):

- **empty** → **saved(S, cartKey)**: `runOnlinePayment` before payment-initiate
  (`CheckoutScreen.tsx:921`), or the deep link (`app/payment/return.tsx:65`,
  cart key null, replaces whatever was there).
- **saved** → **empty**: verify or abandon answers `paid`+orderId (receipt),
  or a terminal status (`failed`, `cancelled`, `expired`; the client also
  accepts `refunded`, which the server never sends); payment-initiate refuses
  with `amount_below_minimum`; `already_paid`; `retryFresh`.
- **saved** → **saved**: verify answers `pending`, `unknown`, `paid` without an
  order id, or THROWS (any non-2xx, including 404 for a session the signed-in
  customer cannot see). While saved, no order of any kind can be placed:
  recovery resumes S first.
- No transition on sign-out, sign-in or account deletion.

The missing exit: a saved S that the current account cannot see (another
account's, or a UUID planted by a link) has no path to empty except clearing
app data (F-MCO-02-001).
