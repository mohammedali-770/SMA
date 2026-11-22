# MLB-05 cross-references

- `auth.signOut` (`apps/mobile/src/services/api.ts:93-95`) discards the error
  from supabase-js; with auth-js 2.119.0 a failed global logout keeps the
  stored session (F-MLB-05-001). Packages owning `store/AuthProvider.tsx`
  (MLB-06) and `features/profile/ProfileScreen.tsx` should treat the
  `signed_out` state they set as unverified until this is fixed.
- The mobile web export and the console share one origin and one supabase-js
  storage key (`sb-<ref>-auth-token`, neither client sets `storageKey`), so a
  console AAL2 session is the `/app` session too. Own-row reads in `api.ts`
  that rely on RLS alone (`orders.listWithItems`, `addresses.listMine`,
  `accountDeletion.current`) then return staff-visible rows (F-MLB-05-002).
  Cross-audit owners for session/storage and web delivery should check any
  other `/app` read with no explicit owner filter.
- Every `.rpc` argument list in `api.ts` was matched against the live
  signature on the local chain (list in `findings/MLB-05.md`). The generic
  guard for this is `services/rpcContractParity.test.ts` (MLB-06).
- `coupons.validate` (`api.ts:550-555`) passes `validate_coupon`'s English
  `message` straight to the screen; already F-MCO-03-001.
- `loyaltyPreview.points` maps a missing figure to 0 (`api.ts:540-541`);
  already F-DBT-12 (results/findings/DBT-12.md line 63).
- `catalog.availability` and `catalog.modifierAvailability` select `*`, so
  `snoozed_until` reaches the client for products and options, but only the
  variant matrix applies lazy expiry; the code defect is F-MLB-01-003.
- `checkout.begin` returns the whole `checkout_sessions` row
  (`begin_checkout_session(...) -> checkout_sessions`), including `snapshot`,
  `coupon_code` and `idempotency_key`; all are the caller's own and all are
  column-granted to `authenticated`, so this is not an exposure. The client
  types only five fields (`api.ts:427-433`).
- `PaymentInitiateResult` (`api.ts:461-471`) omits `expiryMinutes`, which
  `payment-initiate/index.ts:473` returns on the reuse path; harmless today.
- Local harness note for later packages: `public.jwt_has_aal2()` on
  `sma_chain_template` is `select true;`, so `is_staff()` and `is_admin()`
  reduce to the role check there and AAL1 cannot be exercised locally.
