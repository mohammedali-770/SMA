# MLB-03 cross-references

- `apps/mobile/src/lib/orderSelect.ts` `CUSTOMER_ORDER_COLUMNS` (27) and
  `INTERNAL_ONLY_ORDER_COLUMNS` (28) together cover all 55 columns of
  `public.orders` on the chain clone. A migration adding an `orders` column
  must put it in one list, and if customer-visible, grant it to
  `authenticated` by column: `orders` is a column-level allowlist and
  PostgREST refuses the whole order read on one ungranted column. DBM and X01
  readers: the cumulative check is `supabase/tests/order_read_contracts_test.sql`
  CASE 1, tied to the client list by `orderSelectGrantParity.test.ts:140-144`.
- `order_items` and `order_item_modifiers` carry a table-level SELECT grant to
  `authenticated` (plus redundant column grants on `note`, `variant_id`,
  `variant_name_en`, `variant_name_ar`), so new item columns are readable
  without a grant. No test compares the item and modifier projections with the
  grants; none is needed while the table grant stands.
- `public.payment_status` is an enum of `pending` and `paid` only. A refunded
  online order therefore still reads `paid`, and
  `features/orders/view/ReceiptBody.tsx:50-55` shows "Paid" for it. MOR / X03
  readers: check whether the receipt shows `refund_state` anywhere else.
- `lib/orderability.ts` `requiredCount` equals the server's
  `greatest(min_select, case when is_required then 1 else 0 end)` in
  `assert_order_item_modifier_contract`, which only runs for cash orders; the
  online path relies on the checkout snapshot.
- `lib/phone.ts` and `supabase/functions/_shared/whatsapp.ts:22-68` are
  identical rules kept in step by duplicated test cases (F-MLB-03-007). EFN
  readers: any change to one needs the other.
- `lib/payment.ts` display helpers are byte-identical to `src/lib/payment.ts:71`
  onward and are outside `src/lib/mirrorParity.test.ts` (F-MLB-03-006).
- AsyncStorage keys outside `lib/storageKeys.ts`: `consentNoticeStore.ts:17`,
  `firstRunStore.ts:14-15`, `lastPaymentMethodStore.ts:14`,
  `ThemeProvider.tsx:10`, `pendingSession.ts:20` (F-MLB-03-002). MCO / MAU
  readers checking what survives sign-out and what a second account sees:
  the cart (`spicymeal.cart`) and appearance keys are not per user; the
  consent notice and last payment method are keyed by user id.
- `lib/secureSessionStorage.ts`: iOS keychain items outlive an app deletion
  and nothing clears them on a fresh install (F-MLB-03-001). MCF readers:
  check Android backup rules for `expo-secure-store` and AsyncStorage.
