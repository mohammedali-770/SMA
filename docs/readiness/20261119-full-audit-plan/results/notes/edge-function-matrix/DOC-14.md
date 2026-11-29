# Edge functions named by DOC-14 (`docs/PAYMENTS.md`)

The seven payment functions section 7 step 3 says must be deployed as one set. `verify_jwt` is read from `supabase/config.toml` in the pinned tree; the in-function gate from each `index.ts`.

| Function                    | `verify_jwt`                | Caller                                      | In-function gate                                                                                     | Document says      |
| --------------------------- | --------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------ |
| `payment-initiate`          | true (config.toml:22-23)    | signed-in customer                          | requires `Authorization`, reads the session through the customer's own client                        | 83-97              |
| `payment-verify`            | true (config.toml:93-94)    | signed-in customer                          | requires `Authorization`; `abandon` action; asks up to five older invoices                           | 102-105, 541-584   |
| `payment-webhook`           | false (config.toml:29-30)   | Moyasar                                     | body `secret_token` matched against the mode's slot; verification event matched against any slot     | 106-109, 1094-1098 |
| `payment-return`            | false (config.toml:99-100)  | the browser                                 | none; nothing in the URL is trusted                                                                  | 99-101             |
| `payment-refund`            | false (config.toml:106-107) | pg_cron driver                              | `x-refund-secret` compared in constant time to `secret_config.refund_trigger_secret`; 503 when unset | 797-800            |
| `payment-test-config`       | true (config.toml:111-112)  | console admin                               | `caller.rpc('is_admin')` (role and AAL2), `payment-test-config/index.ts:71`                          | 218, 381-389       |
| `payment-admin-test-return` | false (config.toml:117-118) | the admin's browser after a sandbox payment | none for the page itself; sandbox invoices carry no attempt row                                      | 218                |

Also named: `lazywait-sync` (kicked after a confirmed payment, `_shared/paymentSync.ts`), `push-dispatch` (version 10, line 1407), `order-intake`, `account-delete-request` (region pinning, 322-358), and the retired `tap-admin-test-return` (absent from the tree, correctly).

Deploy state for all of them is live and unverified here.
