# WAD-04: order status machine as the Live Orders panel uses it

Source of truth read: `src/context/AppContext.tsx:254-267` (`ORDER_STATUS_TRANSITIONS`, `canTransitionOrder`).

| From | May move to |
| --- | --- |
| received | preparing, cancelled |
| preparing | ready, cancelled |
| ready | out_for_delivery, delivered, cancelled |
| out_for_delivery | delivered, cancelled |
| delivered | nothing (terminal) |
| cancelled | nothing (terminal) |

What the panel adds on top:

- A status choice reaches `updateOrderStatus` only after `handleUpdateStatus` (`LiveOrdersPanel.tsx:99-119`). The only confirmation is `needsPaymentConfirm` (`ordersView.ts:184-187`): target in preparing, ready, out_for_delivery or delivered while the payment state is `pending_online` or `unpaid`. Cancelling has its own confirmation inside the receipt modal.
- `updateOrderStatus` is optimistic on the list and rolled back on a server error, but returns silently when the local transition is refused. The receipt copy in `LiveOrdersPanel` is updated unconditionally (F-WAD-04-003).
- Each accepted status fires `admin_set_order_status` and then, fire-and-forget, the live `push-dispatch` customer push (`src/lib/api.ts:983-996`). `delivered` also promotes pending loyalty points (`20260918120000_loyalty_earn_on_settlement.sql:4-5`).
- The status machine has no undo from a terminal state, so the panel's lack of a confirmation on Delivered (F-WAD-04-004) is permanent in effect.
