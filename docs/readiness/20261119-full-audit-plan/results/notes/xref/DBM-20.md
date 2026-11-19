# Cross-references: DBM-20

- `begin_checkout_session` is called from `apps/mobile/src/services/api.ts:442`
  and `src/lib/api.ts:892`, both with `p_idempotency_key` taken from the cart.
  The mobile cart key (`apps/mobile/src/store/CartProvider.tsx:31`, rotated at
  :52-57) is shared with `place_order`'s cash path and does not rotate on a
  change of order type, branch, coupon or points (F-DBM-20-001).
- `lazywait_requeue_eligibility` is mirrored by `src/lib/lazywaitRequeue.ts`
  (`lazywaitRequeueEligibility`), with the same branch order including the
  `delivery_schema_unconfirmed` refusal; the mirror is tested in
  `src/lib/lazywaitRequeue.test.ts:93`.
- `admin_set_comp_member` is called by named arguments from
  `src/lib/compMembersApi.ts:106-111` (`p_user_id`, `p_phone`, `p_active`,
  `p_reason`), so the signature change at 20260827100000:277-283 resolves.
- `reorder_categories` and `reorder_products` are called from
  `src/lib/api.ts:1249` and `:1258`.
- The `product-images` bucket is written by `src/lib/api.ts:1269-1283` with
  `upsert: false`, so the missing SELECT policy did not affect uploads, only
  deletes (F-DBM-20-004).
- For later packages: `confirm_order_payment` (20261003120000:2170) and
  `requeue_lazywait_order` (20261015120000:253) should be checked for a
  cancelled-order refusal; the bodies defined in this package had none
  (F-DBM-20-005).
- For later packages: `handle_new_user` (20261005120000:231) must still call
  `claim_comp_membership` (it does, line 260), and `anonymize_account_data`
  (20260919120000:27) carries the comp deletes and the misleading
  `auth.users.phone` comment (F-DBM-20-002).
- `handle_new_user` remains EXECUTE-able by `anon` and `authenticated` on the
  full chain, measured on the clone. It is a trigger function, so a direct call
  raises; recorded for the access cross-audit, with no finding raised here.
