# MLB-06 claims checked

| Claim | Where | Verdict |
| --- | --- | --- |
| Most SQL suites call these functions positionally | `rpcContractParity.test.ts:17-18` | True for the cited suite: `manual_only_pos_resend_test.sql:30` passes `v_id`. |
| `compute_campaign_discount` is called by name in two suites, and `src/lib/campaigns.ts` is wired into no surface | `rpcContractParity.test.ts:19-22` | True: `discounts_campaigns_test.sql:233`, `promo_disclosure_test.sql:153`; `campaigns.ts` is imported only by `campaigns.test.ts`. |
| Renaming `p_order_id` to `p_id` fails this file | `rpcContractParity.test.ts:25-28` | True: scratch mutation, 1 failed, 111 passed. |
| It fails loudly rather than guess | `rpcContractParity.test.ts:48-49` | False for an unmatched ALTER RENAME/SET SCHEMA (F-MLB-06-002). |
| A `%TYPE` function's later drop or replacement surfaces as a failure | `rpcContractParity.test.ts:319-324` | True for drop and replace; a rename is ignored (F-MLB-06-002). |
| No migration used CASCADE on a drop | `rpcContractParity.test.ts:84` | True at the pinned commit: the suite passes, and any implicit drop would fail it. |
| The suite fails CI | `docs/MIGRATIONS.md:2296-2299` | True: `npm test` in `design-system.yml`, no paths filter, required context. |
| The session store is AsyncStorage | `AuthProvider.tsx:2-3`, `:98` | False on native: keystore (F-MLB-06-008). |
| The first profile attempt is awaited so the startup gate keeps its timing | `AuthProvider.tsx:64-65` | False: `signed_in` is set by the event handler before the profile loads (F-MLB-06-007). |
| TOKEN_REFRESHED for the same user does not refetch | `AuthProvider.tsx:127-129` | True once a profile is cached (`needsFetch` at `:131`). |
| The book reloads on a user switch | `AddressProvider.tsx:130-131` | True, but the previous list is kept while it loads (F-MLB-06-005). |
| A write issued before sign-out cannot resurrect the book | `AddressProvider.tsx:146-151` | True: the epoch is bumped on sign-out (`:135`) and checked (`:166`, `:169`). |
| The provider is mounted at the app root and never remounts | `AddressProvider.tsx:92-93` | True: `store/index.tsx` mounts it once inside `AuthProvider`. |
| A reprice keeps the idempotency key | `CartProvider.tsx:49-52` | True: rotation is keyed on `cartOrderSignature`, pinned by `repriceCart.test.ts:255-261`. |
| A retry after a lost response does not place a second order | `CartProvider.tsx:51-52` | True within one process only (F-MLB-06-003). |
