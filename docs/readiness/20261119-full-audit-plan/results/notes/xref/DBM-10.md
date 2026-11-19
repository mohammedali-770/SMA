# Cross-references from DBM-10

- `order_refunds_idem_uq` plus the deterministic key `refund_<order id hex>`
  means a second refund row for one order can never be inserted. Any package
  reviewing a manual or automatic refund retry (20261016120000,
  20261018120000, `supabase/functions/payment-refund`) should check it edits
  the existing ledger row rather than expecting the order-side
  `failed -> pending` transition to open one (F-DBM-10-002).
- `order_refund_due` (20260724120000:462) has one caller, the effective
  `set_order_refund_enrollment` in 20261018120000; `supabase/functions/payment-refund/index.ts`
  names it in text.
- `customer_pos_resend_eligibility` is dead; the live rule is
  `customer_manual_pos_resend_eligibility` (20260813143000). Only
  `supabase/tests/order_confirmation_state_machine_test.sql` still calls the
  old one.
- `admin_list_orders(integer)` has no caller (src/lib/api.ts:897,
  src/context/consoleLoadWiring.test.ts:81) but is still granted.
- The customer column grant on `orders` (20260724200000:59-69) is extended by
  20260821170000:80 (`notes`) and 20260922120000 (`is_comped`,
  `comp_discount_amount`); packages for those files own the added columns.
- `place_customer_order` here is a pass-through; the effective body is
  20261012120000. Its projection must stay in step with the column grant.
- Apply order in Production differs from filename order for this package
  (docs/MIGRATIONS.md:1704-1710: 130000, 190000, 120000, 200000, 170000,
  180000). The six files are independent of each other, so this changed
  nothing.
- `supabase_realtime` publication changes (20260724200000:409-425) cannot be
  seen on the local harness; a live catalog read is needed to confirm
  `orders` is out and `order_change_events` is in.
