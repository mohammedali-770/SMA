# WOP-03 cross-references

- `src/components/ops/branchConsole.ts` helpers are consumed by
  `BranchConsole.tsx` (WOP-01), `CloseItemDialog.tsx` (`DURATION_OPTIONS`,
  `REASON_OPTIONS`), `PauseDeliveryDialog.tsx` (`DELIVERY_*_OPTIONS`),
  `BranchDetailPanel.tsx` (`reasonKey`), `RequestsWaitingCard.tsx`
  (`deliveryReasonKey`) and `branch/ItemTile.tsx` (`fromPrice`). No unused
  export found.
- `branchReference.ts` is consumed by `DeliveryRequestCard.tsx`
  (`awaitingRequest`, `lastAnswered`, `canRequest`, `minutesUntilExpiry`),
  `RequestsWaitingCard.tsx` (`isAwaiting`, `minutesUntilExpiry`) and
  `BranchReferenceCard.tsx` (the five reference helpers).
- RPCs reached from this package's controls, all gated
  `is_admin() or is_branch_operator(p_branch_id)` in the effective schema:
  `set_product_snooze`, `clear_product_snooze`, `set_modifier_snooze`,
  `clear_modifier_snooze`, `set_variant_snooze`, `clear_variant_snooze`,
  `request_branch_delivery_pause`. `set_variant_snooze` does not read
  `app_settings.variant_closing_enabled` (F-WOP-03-005).
- Server lazy-expiry rule (`snoozed_until is null or snoozed_until > now()`)
  lives in `place_order` for products, tiers and options; the console helpers
  do not apply it (F-WOP-03-004). Whoever audits `compute_order_snapshot` and
  the mobile `orderability.ts` should check they apply the same predicate.
- `requiredCount` (`branchConsole.ts:267-269`) and
  `apps/mobile/src/lib/orderability.ts:34` are byte-for-byte the same
  expression; a parity test between them was not found.
- For the WOP-01 owner: `src/lib/api.ts:1096-1099` (`setAvailability`) upserts
  `is_available` without touching `snoozed_until`, so an admin re-close of a
  row that previously carried a timer may keep the old timer value unless a
  trigger clears it. Not verified here; belongs to the admin-catalog package.
- Related WOP-01 findings, not duplicated here: F-WOP-01-002 (reopen-all clears
  untimed admin closures), F-WOP-01-007 (device clock).
