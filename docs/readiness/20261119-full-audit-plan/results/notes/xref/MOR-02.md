# MOR-02 cross-references

For the packages that own these files. Each item was read at the cited lines
while auditing MOR-02; none is a finding of MOR-02 unless it names one.

- **Server loyalty rule (DBM owner of `20260918120000_loyalty_earn_on_settlement.sql`).**
  `admin_set_order_status` promotes `earn_pending` only inside the `delivered`
  transition (`:760-790`), and the latest `confirm_order_payment`
  (`20261003120000_moyasar_only_payments.sql:2170-2229`) has no promotion. An
  online order paid after delivery therefore never earns; CASE 5b of
  `supabase/tests/loyalty_earn_on_settlement_test.sql` pins this deliberately.
  Whether that is the intended customer outcome is a product decision; the
  client mirror disagrees with it (F-MOR-02-001).
- **`request_customer_pos_resend` (`20261012120000_cancelled_orders_guard.sql:189-236`).**
  For a cancelled order with a refund lifecycle the RPC returns
  `state` = `customer_order_state(...)`, i.e. `final_failure_refund_*`, while
  the app shows `cancelled_refund_*` (`orderConfirmation.ts:205-214`). The app
  never reads `res.state` (`ReceiptScreen.tsx:174-178`), so nothing renders
  the server's name today; a future client that does would show the
  POS-failure copy on a cancelled order.
- **`features/orders/view/ConfirmationHero.tsx`, `view/OrderCard.tsx`.** They
  call `orderConfirmationState(order)`; the success hero is gated on
  `presentation.success`. F-MOR-02-003 shows no test stops that flag being set
  on a cancelled-refund state.
- **`design-system/ui/Chip.tsx`.** `SelectableChip` sets
  `accessibilityRole="button"` and `hitSlop={6}` (`:28-29`) but grep finds no
  `accessibilityState`, so the selected filter on `OrdersScreen` may not be
  announced as selected. For the design-system package to confirm.
- **`services/api.ts:383-389`.** `orders.listWithItems` hides unpaid online
  orders with `.or('payment_method.is.null,payment_method.neq.online,payment_status.eq.paid')`
  and fetches the newest 20 (`ORDERS_PAGE_LIMIT`, `ordersRefresh.ts`); the
  history screen has no "load more", so older orders are not reachable in the
  app. Recorded for the services package; not a MOR-02 finding.
