# Claims checked in EFP-07

| Claim | Where | Verdict | Evidence |
| --- | --- | --- | --- |
| The caller-client read returns the order or session "only if they own it" | `payment-initiate/index.ts:18-20`, `:77-78`, `:496-497` | false | policies also admit `is_staff()` (F-EFP-07-005) |
| No service-role work happens for a session the caller cannot see | `payment-initiate/index.ts:61-66` | true | `:67-69` returns 404 before `adminClient()` |
| A retry after a failed persist adopts the existing invoice rather than creating a second | `payment-initiate/index.ts:196-201` | true for a sequential retry | reuse plus reconcile at `:217-219`; false for a concurrent one (F-EFP-07-001) |
| Invoice creation is never retried; uncertainty is reconciled | `payment-initiate/index.ts:283-284` | partly false | thrown errors reconcile; non-2xx and unparseable 2xx do not (F-EFP-07-002) |
| No invoice outlives its attempt | `payment-initiate/index.ts:235-242` | true | `invoiceExpiryForAttempt` caps at `expires_at` minus 60 s; tested `paymentInitiateGuards.test.ts:37-115` |
| Customer checkout refuses TEST unless `PAYMENT_ALLOW_TEST_CHECKOUT` is exactly `'true'` and the gateway is configured TEST | `payment-initiate/index.ts:26-31`, `:366-380` | true | `:441`, `:455-456`, `:521`, `:535-536`; `paymentTestCheckout.ts` compares `=== 'true'` |
| `payment-return` marks nothing paid and reads no provider parameter | `payment-return/index.ts:8-18` | true | only `order` and `session` are read (`:39`) |
| In the in-app WebView flow `payment-return` is intercepted and never rendered | `payment-return/index.ts:31-33` | unknown | client navigation policy not in this package |
| `payment-refund` is gated by a required constant-time secret, failing closed | `payment-refund/index.ts:43-44`, `:64-70` | true, with a caveat | the gate is constant-time and fails closed, but configuration state is answered before it (F-EFP-07-004) |
| A customer can never be refunded twice | `payment-refund/index.ts:29-31` | not re-read here | rests on SQL indexes and the reconcile ordering (`:231-250`), which holds in this file |
| `payment-test-config` is admin AND AAL2 | `payment-test-config/index.ts:18`, `:62-73` | true | `is_admin()` through the caller's client; pinned by `adminAuthWiring.test.ts:211-268` |
| `verify_order` can only confirm a genuine settled payment | `payment-test-config/index.ts:26-30`, `:174-177` | true for this file | it calls `verifyMoyasarAttempt` with the row's own mode key; confirm logic is EFP-04's |
| CLAUDE.md §6 exception: `verify_order` reaches `validateAndConfirmTapCharge`; the test pins "the forced TEST key, the TEST-mode guard on charge creation, and the confirm call" | `CLAUDE.md` §6 | stale | the code reaches `verifyMoyasarAttempt` (`payment-test-config/index.ts:201`); Tap is gone (`adminAuthWiring.test.ts:265-266` asserts it). For GOV-03 |
| Since #511 the payment functions do not call the POS | §5.4 | true for this package | no Lazywait import or URL; the shared confirm path kicks internal `lazywait-sync` (`_shared/moyasarVerify.ts:512-514`) |
