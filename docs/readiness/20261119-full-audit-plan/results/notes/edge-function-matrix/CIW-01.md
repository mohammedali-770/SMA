# Edge Function deploy flags, from CIW-01

`deploy-functions.yml:140-155` derives the JWT flag from
`supabase/config.toml` when the job runs. The function was extracted from the
workflow and run for every directory under `supabase/functions/` that has an
`index.ts` (24). Every one has a `[functions.<name>]` table with a valid
`verify_jwt`, so none would be refused. `_shared` returns exit 1, as it should.
`deployFunctionsWiring.test.ts` ran: 11 passed.

| Function                    | Deploy flag       |
| --------------------------- | ----------------- |
| `account-delete-process`    | `--no-verify-jwt` |
| `account-delete-request`    | (verify on)       |
| `account-delete-scheduler`  | `--no-verify-jwt` |
| `admin-push-dispatch`       | `--no-verify-jwt` |
| `auth-send-sms-whatsapp`    | `--no-verify-jwt` |
| `email-test-config`         | (verify on)       |
| `lazywait-catalog`          | (verify on)       |
| `lazywait-sync`             | `--no-verify-jwt` |
| `lazywait-webhook`          | `--no-verify-jwt` |
| `operations-alert-dispatch` | `--no-verify-jwt` |
| `order-intake`              | (verify on)       |
| `payment-admin-test-return` | `--no-verify-jwt` |
| `payment-initiate`          | (verify on)       |
| `payment-refund`            | `--no-verify-jwt` |
| `payment-return`            | `--no-verify-jwt` |
| `payment-test-config`       | (verify on)       |
| `payment-verify`            | (verify on)       |
| `payment-webhook`           | `--no-verify-jwt` |
| `push-dispatch`             | `--no-verify-jwt` |
| `staff-accounts`            | (verify on)       |
| `whatsapp-send-otp`         | (verify on)       |
| `whatsapp-test-config`      | (verify on)       |
| `whatsapp-verify-otp`       | (verify on)       |
| `whatsapp-webhook`          | `--no-verify-jwt` |

The `all` input deploys the seven `payment-*` functions
(`deploy-functions.yml:160`), which are all seven `payment-*` directories in the
tree. The workflow deploys any other named function too (`:164-183`). This is
the deploy-time setting only; it says nothing about what is live.
