# EFL-02 cross-references

- **Docs package owning `docs/integrations/Lazywait_API_Reference.md`.** Two
  statements there are stale at the pinned commit. `:191` says `is_paid` is
  "not wired to the live worker", and `:212` says it is "Still not sent".
  `lazywait-sync/index.ts:347` passes `isPaid: posIsPaid`, and `:539` attaches
  `order_payments`. The table at `:94` is headed "What we send
  (`paymentSync.ts`)" for update-online-payment, a call #511 removed
  (`paymentSync.ts:9-12`). Same defect as F-EFL-02-001 and F-EFL-02-002 on the
  module side.
- **EFL-05 (`lazywait-sync`).** The 400-retry without `order_payments`
  (`:542-551`) sends Create Order a second time. That is safe only if a 400
  always means "not created"; this module's `classifyCreateOrderResult` already
  treats every 4xx as terminal (`lazywait.ts:349-351`). Also check that the
  worker never passes a path not starting with `/` into `lazywaitFetch`; the
  module concatenates `${base}${path}` (`lazywait.ts:1165`).
- **EFL-05 (`lazywait-webhook`).** `verifyWebhookSignature` has no timestamp
  or nonce. Replay protection, if any, must be in the handler.
- **EFL-03 (`lazywaitApi.ts`).** It imports `serializeCreateOrderItem`,
  `round2`, `LazywaitConfigError` and the input types from this module, and its
  own redirect behaviour should be checked with F-EFL-02-004.
- **Delta / fix work.** Any fix to F-EFL-02-004, F-EFL-02-005 or
  F-EFL-02-006 changes code shared by three deployed functions, so each needs
  a redeploy, which is a §5 action.
