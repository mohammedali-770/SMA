# State machines: DBM-18

These files create orders; they change no state machine's transitions.

- **Order status.** Every order written by these definitions starts at
  `received` (20260824130000:316 and :663; 20260826050000:317;
  20260826070000:379). No transition is made here.
- **Payment status.** The cash path forces `payment_status = 'pending'` and
  `payment_method` to the resolved `online` or `cash` (20260824130000:317).
  The snapshot path takes `p_payment_status` from its service-role caller,
  cast to `public.payment_status`, and sets `paid_at = now()` only when it is
  `paid` (20260824130000:666-668). The callers pass `paid`.
- **Loyalty ledger.** Created rows: `redeem` and, in these superseded bodies,
  `earn` at creation (later deferred to `earn_pending` until delivery by
  20260918120000 and 20260921120000). The snapshot path can leave an order
  claiming a redemption with no `redeem` row (F-DBM-18-001); the cancellation
  transition in `admin_set_order_status` then refunds it.
- **Locks.** `place_order` locks the customer's profile row (`for update`,
  20260824130000:110) before reading the balance, so two cash orders
  serialise. `insert_order_from_snapshot` locks it only when writing
  (:707). There is no lock or reservation spanning the time between a card
  charge being opened and the snapshot order being written.
