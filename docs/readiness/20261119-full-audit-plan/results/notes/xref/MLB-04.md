# MLB-04 cross-references

- `classifyAddressError` (`apps/mobile/src/services/addressPayload.ts:160-162`)
  maps every `23514` to the landmark message. Measured on a local clone: the
  short-address CHECK, both arms of `enforce_address_bounds` (label over 60,
  coordinates out of range) and the landmark trigger all raise `23514`
  (F-MLB-04-003). Answers the MAU-04 note about `enforce_address_bounds`.
  Packages that own other address-creating screens (OrderTypeSelectScreen,
  checkout) should check whether they validate short address and label before
  the write.
- `supportContact.ts` is code-identical across `src/lib` and
  `apps/mobile/src/lib` (enforced by `src/lib/mirrorParity.test.ts`), so
  F-MLB-04-001, -002 and -007 apply to the console copy too. The console's
  `SettingsPanel.tsx:929-935` warns only for the three channels, not for hours
  or description.
- `variantAvailabilityMatrix.test.ts:10-13` claims only the size axis has a
  restore time; `place_order` applies lazy expiry to products and options as
  well. Code defect recorded as F-MLB-01-003; comment as F-MLB-04-004.
- `payment-verify` `abandonSession` (`supabase/functions/payment-verify/index.ts:171-172`)
  states it never writes the session row, so the address guard
  `guard_address_delete_live_checkout` (`20260801120100`) keeps an abandoned
  card checkout's address undeletable by the customer indefinitely. The copy in
  `addressPayload.ts:178` (complete the checkout, or contact us) is consistent
  with that; whoever audits the guard or `payment-verify` should decide whether
  abandon should release it.
