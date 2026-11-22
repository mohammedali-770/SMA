# MLB-06 cross-references

For the packages that own these files. Each item was read at the cited lines
while auditing MLB-06; none is a finding of MLB-06 unless it names one.

- **Edge Function packages (EF*), and X-audits of the payment and POS paths.**
  `rpcContractParity.test.ts` does not scan `supabase/functions`
  (F-MLB-06-001). A scratch run with that tree added accepted every readable
  call at the pinned commit; six call shapes cannot be read, including
  `_shared/rest.ts:488` (`restRpc`, used by `order-intake/index.ts:308` for
  `place_customer_order`) and `staff-accounts/index.ts:220`, `:236`
  (`record_admin_action` with a non-literal argument object). Those calls'
  argument names need checking against the effective SQL signatures there.
- **Checkout packages (MCO-*).** A cash order has no resume slot, and the
  cart's idempotency key is not persisted, so a relaunch after a lost
  `order-intake` response gives the restored cart a new key
  (F-MLB-06-003). How CheckoutScreen presents a lost response
  (`CheckoutScreen.tsx:855-899`) decides how likely a second tap is.
- **Auth packages (MAU-*), `features/auth/LoginScreen.tsx`.** No signed-in
  guard: a signed-in user can open `/login` (directly on the web export) and
  sign in as another account without a sign-out, which F-MLB-06-005 depends
  on.
- **MLB-05.** The failed-logout defect is F-MLB-05-001; `AuthProvider.tsx:149-157`
  is its consumer and was not re-filed here.
- **MCA-01 xref, second item.** `parsePersistedCart` returns `env.items`
  unchecked; `CartProvider.tsx:43` hands it straight to `setItems`, and the
  reprice effect (`:65-71`) then reads `line.product`, so a malformed stored
  row reaches `repriceCart` on the first render after hydration.
