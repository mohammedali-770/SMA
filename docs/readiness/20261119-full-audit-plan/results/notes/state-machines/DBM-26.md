# State machines: DBM-26

## Order status, as `public.admin_set_order_status` (20260918120000:601-798, effective)

Who: AAL2 administrators only (`is_admin()`, line 618). The order row is
locked `for update` (625-628) before any decision. An unchanged status returns
without effect (636-638).

| From | Allowed to |
| --- | --- |
| received | preparing, cancelled |
| preparing | ready, cancelled |
| ready | out_for_delivery, delivered, cancelled |
| out_for_delivery | delivered, cancelled |
| delivered | none (terminal) |
| cancelled | none (terminal) |

The table is not order-type aware: a pickup order may go to
`out_for_delivery`. It matches `src/context/AppContext.tsx:256-263`
(`ORDER_STATUS_TRANSITIONS`). No other writer of `orders.status` was found
except the rolled-back fixture in 20261018120000:351; the POS webhook writes
`lazywait_status` only.

## Loyalty earn per order (since 20260918120000)

| State | Entered by | Left by |
| --- | --- | --- |
| none | order earns 0 (comped, delivery while pickup-only, loyalty off, nothing eligible) | never |
| pending (`earn_pending` row) | `place_order` (effective 20260924120000) or `insert_order_from_snapshot` (20260921120000) at creation | `delivered` transition with payment_method not 'online' or payment_status 'paid', and no `earn` row yet -> credited |
| credited (`earn` row, balance moved) | promotion above | none: `delivered` is terminal |
| forfeited (pending row left in place) | `cancelled` before delivery; or `delivered` while an online order is unpaid | none |

Exits missing: a pending row whose order is never marked delivered stays
pending for ever (F-DBM-26-001). Forfeited rows are not marked; the ledger
cannot distinguish "still pending" from "forfeited" without joining the order.

Redemption: debited at creation (`redeem` row); restored in full on
`cancelled` (adjustment +N), after any earn reversal, under the profile row
lock (670-674).
