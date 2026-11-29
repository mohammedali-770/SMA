# Edge Function matrix: one row per function

## Sources merged

- `results/dynamic/deno.md`: the Deno check and test run at the default-branch tip `6220ee3` and its 24-function matrix (verify_jwt, caller check, whether a test executes the handler). The tip and the pinned commit `fe53628` have the same `supabase/config.toml`; 7 function entry points differ between them (listed below), and the tip adds several `_shared` tests.
- `notes/edge-function-matrix/` (24 package notes, read at the pinned commit): EFA-01 to EFA-04 (shared core, account deletion, WhatsApp login, staff accounts), EFL-01 to EFL-05 (Lazywait), EFN-01 to EFN-03 (push, email, operations alerts), EFP-01 to EFP-08 (payments), CIW-01 (deploy flags), DOC-04, DOC-14 and DOC-21 (what the documents say about functions).
- `supabase/config.toml` `[functions.*]` blocks and the deploy-flag derivation recorded in CIW-01.

Rows are never reconciled by guess: where this file shows a value it is copied from one of those notes and the section it came from is named. The full 17-column row each package wrote is kept verbatim in the last part of this file. "Handler executed by a test" is from `deno.md` and rests on reading test imports; the Vitest suites were not run in that step.

## How to read it

Columns follow PLAN.md section 5.4. `verify_jwt` is the platform flag in `supabase/config.toml` (a value of `false` means the platform does no check and the function's own caller check is the only gate). "Handler executed by a test" says which runner executes the real `index.ts` handler: `Deno` is the workflow's `deno test` step, `Vitest` is a root-Vitest test that imports the handler, and `none` means no test runs the handler (source-reading wiring tests do not count).

## 1. Gate and test summary (24 functions)

Counts at the tip: verify_jwt true 12, false 12, config and code agree for all 24; handler executed by Deno 1, by Vitest 6, by no test 17. Six of the 17 have `verify_jwt = false`, so only their own check protects them: `account-delete-process`, `admin-push-dispatch`, `auth-send-sms-whatsapp`, `lazywait-webhook`, `operations-alert-dispatch`, `whatsapp-webhook`. `whatsapp-send-otp` and `whatsapp-verify-otp` are named by no test file at all.

| Function                    | verify_jwt (config at the tip) | Deploy flag (CIW-01) | Caller check in the code (deno.md)                                                                                       | Handler executed by a test                | Entry point changed pinned to tip |
| --------------------------- | ------------------------------ | -------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- | --------------------------------- |
| `account-delete-process`    | false                          | `--no-verify-jwt`    | `isServiceCall(req)` or `x-process-secret` verified by RPC (index.ts:43-52, 199)                                         | none                                      | yes                               |
| `account-delete-request`    | true                           | (verify on)          | `Authorization` header, `auth.getUser()` (index.ts:72-76)                                                                | none                                      | yes                               |
| `account-delete-scheduler`  | false                          | `--no-verify-jwt`    | `x-process-secret` verified by RPC (handler.ts:33-44)                                                                    | Deno (10 tests)                           |                                   |
| `admin-push-dispatch`       | false                          | `--no-verify-jwt`    | service call, else `getUser` + `is_admin` + `decideAdminAuthorization` (index.ts:163-179); HMAC path for the queue drain | none                                      |                                   |
| `auth-send-sms-whatsapp`    | false                          | `--no-verify-jwt`    | Standard Webhooks signature `verifyStandardWebhook` (index.ts:51-57)                                                     | none                                      |                                   |
| `email-test-config`         | true                           | (verify on)          | `getUser` + `is_admin` + `decideAdminAuthorization` (index.ts:43-52)                                                     | none                                      | yes                               |
| `lazywait-catalog`          | true                           | (verify on)          | `Authorization` header, `is_admin` RPC (index.ts:34-39)                                                                  | none                                      |                                   |
| `lazywait-sync`             | false                          | `--no-verify-jwt`    | `x-sync-secret` timing-safe compare, fail closed (index.ts:44-57)                                                        | Vitest                                    | yes                               |
| `lazywait-webhook`          | false                          | `--no-verify-jwt`    | HMAC `x-lazywait-signature` (index.ts:49-63)                                                                             | none                                      |                                   |
| `operations-alert-dispatch` | false                          | `--no-verify-jwt`    | scheduler HMAC, service call, or `getUser` + `is_admin` (index.ts:134-166)                                               | none                                      |                                   |
| `order-intake`              | true                           | (verify on)          | `Authorization` header presence; identity forwarded to PostgREST as the caller, so RLS applies (index.ts:211-212, 230)   | none                                      |                                   |
| `payment-admin-test-return` | false                          | `--no-verify-jwt`    | none (public informational page, marks nothing paid)                                                                     | none                                      |                                   |
| `payment-initiate`          | true                           | (verify on)          | `Authorization` header (index.ts:46-47)                                                                                  | Vitest                                    | yes                               |
| `payment-refund`            | false                          | `--no-verify-jwt`    | `x-refund-secret` timing-safe, fail closed (index.ts:66-69)                                                              | Vitest                                    |                                   |
| `payment-return`            | false                          | `--no-verify-jwt`    | none (public return page, escapes the link)                                                                              | none (only helper `returnLink.ts` tested) |                                   |
| `payment-test-config`       | true                           | (verify on)          | `getUser` + `is_admin` + `decideAdminAuthorization` (index.ts:68-72)                                                     | none                                      |                                   |
| `payment-verify`            | true                           | (verify on)          | `Authorization` header, order read through the caller's RLS (index.ts:37-38)                                             | Vitest                                    |                                   |
| `payment-webhook`           | false                          | `--no-verify-jwt`    | body `secret_token` matched against stored webhook secret (index.ts:141-142)                                             | Vitest                                    | yes                               |
| `push-dispatch`             | false                          | `--no-verify-jwt`    | service call, else `getUser` + `is_admin` + `decideAdminAuthorization` (index.ts:346-360, 393, 624)                      | Vitest                                    | yes                               |
| `staff-accounts`            | true                           | (verify on)          | `getUser` + `is_admin` + `decideAdminAuthorization` (index.ts:65-90); only helpers `audit.ts`, `guards.ts` tested        | none                                      |                                   |
| `whatsapp-send-otp`         | true                           | (verify on)          | `Authorization`, `auth.getUser()` bound to user.phone (index.ts:24-26)                                                   | none                                      |                                   |
| `whatsapp-test-config`      | true                           | (verify on)          | `getUser` + `is_admin` + `decideAdminAuthorization` (index.ts:24-33)                                                     | none                                      |                                   |
| `whatsapp-verify-otp`       | true                           | (verify on)          | `Authorization`, `auth.getUser()` (index.ts:16-18)                                                                       | none                                      |                                   |
| `whatsapp-webhook`          | false                          | `--no-verify-jwt`    | GET: `hub.verify_token`; POST: `x-hub-signature-256` HMAC (index.ts:24-47)                                               | none                                      |                                   |

Source of each cell: `verify_jwt` from `supabase/config.toml` at the tip; deploy flag from CIW-01 (the JWT flag the deploy workflow derives from the same file); caller check, config agreement and handler test from `results/dynamic/deno.md`. The `payment-admin-test-return` and `payment-return` functions have no caller check by design (public informational pages that mark nothing paid).

## 2. How each function authenticates its caller

| Function                    | Caller authentication                                                                                                                                                                                                              | Role and AAL                                                                                                                                                                                               | Signature or shared secret, constant-time                                                                                                                                                                                                                    | Client per query                                                                                                                                                                                                                                                          | Source |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| `account-delete-process`    | `isServiceCall` (secret key on `apikey`) or `x-process-secret`                                                                                                                                                                     | n/a (service identity)                                                                                                                                                                                     | secret key: XOR compare; process secret: sha256 digest equality inside `verify_account_deletion_process_secret` (`20260716160000_account_deletion_scheduler_auth.sql`)                                                                                       | service role                                                                                                                                                                                                                                                              | EFA-03 |
| `account-delete-request`    | user JWT via `auth.getUser`; id never from body                                                                                                                                                                                    | any authenticated user, no AAL check (customer flow)                                                                                                                                                       | OTP hash compare constant-time (`timingSafeEqual`); attempt cap raceable (F-EFA-03-001)                                                                                                                                                                      | caller client for `getUser`; anon client for password reauth; service role for the rest                                                                                                                                                                                   | EFA-03 |
| `account-delete-scheduler`  | `x-process-secret` checked by the Vault-backed RPC; strict `=== true`                                                                                                                                                              | n/a                                                                                                                                                                                                        | digest equality in Postgres, as above                                                                                                                                                                                                                        | service role (secret key)                                                                                                                                                                                                                                                 | EFA-03 |
| `admin-push-dispatch`       | One of three. (1) Any of the `x-admin-push-*` headers present means scheduler HMAC, checked by an RPC; a partial set or an RPC error is a 401. (2) A secret key on `apikey` (`isServiceCall`). (3) A user JWT via `auth.getUser()` | Admin: `profiles.role = 'admin'` AND `is_admin()` through the caller's client (`decideAdminAuthorization`). Scheduler and service role: none needed                                                        | Scheduler: HMAC-SHA256(nonce.timestamp) recomputed in Postgres and compared with a double HMAC (constant-time in effect). Replayable for ±600 s, nonce not consumed, body not signed (F-EFN-02-001). Service key: constant-time loop over every key          | Service role for every table and the RPCs. Caller's client only for `is_admin`                                                                                                                                                                                            | EFN-02 |
| `auth-send-sms-whatsapp`    | Standard Webhooks HMAC from Supabase Auth (`_shared/authHook.ts`)                                                                                                                                                                  | n/a (Auth is the caller)                                                                                                                                                                                   | yes, verified before parse; constant-time per candidate (F-EFA-01-004 on version tag and replay)                                                                                                                                                             | service role for everything                                                                                                                                                                                                                                               | EFA-03 |
| `email-test-config`         | User JWT via `auth.getUser()`; no Authorization header is a 401                                                                                                                                                                    | `profiles.role = 'admin'` AND `is_admin()` through the caller's client                                                                                                                                     | none                                                                                                                                                                                                                                                         | Service role: `profiles`, `getProviderConfig(admin, 'email')`. Caller's client: `is_admin`                                                                                                                                                                                | EFN-02 |
| `lazywait-catalog`          | gateway JWT, then `Authorization` required (`:34-35`)                                                                                                                                                                              | `is_admin()` via caller's client (`:36-39`): role and AAL2                                                                                                                                                 | none                                                                                                                                                                                                                                                         | caller: `is_admin` RPC; service role: `integration_settings`, `lazywait_catalog_items` upsert and prune, `lazywait_catalog_pulls` insert                                                                                                                                  | EFL-05 |
| `lazywait-sync`             | `x-sync-secret` equal to `secret_config.sync_trigger_secret`; 503 if unset, 401 otherwise (`:42-52`). Disabled integration answers 200 before the secret check (`:35`)                                                             | none (machine caller)                                                                                                                                                                                      | shared secret, `timingSafeEqual` (EFL-02 module), length mismatch returns early                                                                                                                                                                              | service role throughout (`adminClient`)                                                                                                                                                                                                                                   | EFL-05 |
| `lazywait-webhook`          | HMAC-SHA256 hex of the body in `X-LazyWait-Signature` against `secret_config.webhook_secret`; 503 when unset (`:52-57`), 401 when wrong (`:63`)                                                                                    | none (vendor caller)                                                                                                                                                                                       | `verifyWebhookSignature` (EFL-02), constant-time over raw body and re-serialised JSON; no timestamp or replay check (F-EFL-05-005)                                                                                                                           | service role                                                                                                                                                                                                                                                              | EFL-05 |
| `operations-alert-dispatch` | pg_cron signature headers (`x-alert-dispatch-nonce`, `-timestamp`, `-signature`) verified by Postgres; else secret key on `apikey`; else admin bearer                                                                              | admin path: same predicate as above (role and AAL2)                                                                                                                                                        | HMAC-SHA256 recomputed in `verify_operations_alert_dispatch_signature` with a double-HMAC compare under a random probe key; ±600 s window, no nonce memory (F-EFN-03-009); any one header present forces this path                                           | service role for everything except `auth.getUser` and `rpc('is_admin')`                                                                                                                                                                                                   | EFN-03 |
| `order-intake`              | gateway JWT; `Authorization` forwarded to PostgREST as the caller (`:211-212`, `:232`)                                                                                                                                             | none in function; `place_customer_order` and RLS decide                                                                                                                                                    | none from the customer; sends `x-sync-secret` to `lazywait-sync`                                                                                                                                                                                             | caller: `place_customer_order` RPC, `orders` re-read with embeds; service role: `integration_settings` only (`restProviderConfig`)                                                                                                                                        | EFL-05 |
| `payment-admin-test-return` | none; public page                                                                                                                                                                                                                  | none                                                                                                                                                                                                       | none                                                                                                                                                                                                                                                         | none (no Supabase client; pinned by `paymentWiring.test.ts:736-740`)                                                                                                                                                                                                      | EFP-06 |
| `payment-initiate`          | platform JWT, plus `Authorization` required (`:45-46`); no `getUser()`                                                                                                                                                             | none; ownership by RLS on the caller's read, which also admits `is_staff()` (admin, accountant at AAL2) (F-EFP-07-005)                                                                                     | none                                                                                                                                                                                                                                                         | caller: `checkout_sessions` select (`:67`, `:498`), `orders` select (`:79`); service: everything else                                                                                                                                                                     | EFP-07 |
| `payment-refund`            | none; shared secret only                                                                                                                                                                                                           | none                                                                                                                                                                                                       | `x-refund-secret` against `secret_config.refund_trigger_secret`, `timingSafeEqual` (length check first, then constant-time XOR); unset secret answers 503                                                                                                    | service only                                                                                                                                                                                                                                                              | EFP-07 |
| `payment-return`            | none (public redirect target)                                                                                                                                                                                                      | none                                                                                                                                                                                                       | none                                                                                                                                                                                                                                                         | none                                                                                                                                                                                                                                                                      | EFP-07 |
| `payment-test-config`       | `auth.getUser()` on the caller's client (`:67-69`)                                                                                                                                                                                 | `is_admin()` through the caller's client (role and AAL2), decided by `decideAdminAuthorization` (`:71-73`)                                                                                                 | none                                                                                                                                                                                                                                                         | caller: `is_admin` RPC; service: `profiles` select (role, for the message), payment row, `payment_records` reads, and the confirm path's writes                                                                                                                           | EFP-07 |
| `payment-verify`            | Supabase JWT at the gateway; `Authorization` required (`:37-38`) and forwarded to `userClient`                                                                                                                                     | none in code; ownership is the caller-client read of `checkout_sessions` or `orders` under RLS (`:63-64`, `:105-106`), whose policies also admit `is_staff()` = admin or accountant at AAL2 (F-EFP-08-002) | none                                                                                                                                                                                                                                                         | caller client: `checkout_sessions` and `orders` reads (`:63`, `:105`, `:280`, `:288`, `:297`, `:350`, `:371`, `:379`). Service role: `payment_records` select and update (`:184-187`, `:218-231`, `:256-262`, `:326-330`), `integration_settings` via `getProviderConfig` | EFP-08 |
| `payment-webhook`           | none until the body's `secret_token` is checked (`:115`); configuration state answered before that (F-EFP-08-004)                                                                                                                  | n/a (server caller)                                                                                                                                                                                        | bearer `secret_token` in the JSON body, no HMAC; `verifyWebhookSecretToken` (timing-safe XOR loop, early exit on length only) against the slot picked by the envelope `live` flag (`:107-115`); verification events against any of three slots (`:74`)       | service role only (`adminClient`, `:36`)                                                                                                                                                                                                                                  | EFP-08 |
| `push-dispatch`             | `order_status`, `pos_sync`: secret key on `apikey` (`isServiceCall`) or admin bearer; `test`, `broadcast`: admin bearer only (`callingAdmin`, `:292-319`)                                                                          | `decideAdminAuthorization`: role `admin` from `profiles` (service client) and `is_admin()` via the caller's client (role and AAL2)                                                                         | `isServiceCall` (EFA-01: XOR compare, length leak only)                                                                                                                                                                                                      | service role for every read and write; caller client only for `auth.getUser` and `rpc('is_admin')`                                                                                                                                                                        | EFN-03 |
| `staff-accounts`            | `Authorization` required, `caller.auth.getUser()` (`:65-72`)                                                                                                                                                                       | `decideAdminAuthorization` on profile role (service role) and caller `rpc('is_admin')` (role and AAL2); re-checked before `updateUserById` and `deleteUser` (`:213`, `:231`)                               | n/a                                                                                                                                                                                                                                                          | service role: `profiles` read, `staff_branch_assignments` read, Auth admin `createUser`/`updateUserById`/`deleteUser`, `record_admin_action`; caller JWT: `is_admin`, `admin_set_user_role`, `admin_set_staff_branch`                                                     | EFA-04 |
| `whatsapp-send-otp`         | `userClient(...).auth.getUser()` must return a user (`:24-27`)                                                                                                                                                                     | any signed-in user; requested phone must equal `auth.users.phone` after Saudi normalisation (`:37-46`)                                                                                                     | n/a                                                                                                                                                                                                                                                          | service role for `sendOtpViaWhatsApp`                                                                                                                                                                                                                                     | EFA-04 |
| `whatsapp-test-config`      | `getUser()` (`:17-25`)                                                                                                                                                                                                             | `decideAdminAuthorization` (role and AAL2), after `getUser()`                                                                                                                                              | n/a                                                                                                                                                                                                                                                          | service role for config read and send; caller JWT for `is_admin`                                                                                                                                                                                                          | EFA-04 |
| `whatsapp-verify-otp`       | `getUser()` (`:16-19`)                                                                                                                                                                                                             | any signed-in user; phone must equal `auth.users.phone`                                                                                                                                                    | HMAC-SHA256 challenge hash compared with `timingSafeEqual` (length check, then XOR over all characters)                                                                                                                                                      | service role                                                                                                                                                                                                                                                              | EFA-04 |
| `whatsapp-webhook`          | none; Meta signature                                                                                                                                                                                                               | n/a                                                                                                                                                                                                        | GET: `hub.verify_token` vs `secret_config.webhook_verify_token`, constant-time, empty expected refuses (403). POST: `x-hub-signature-256` vs `sha256=` HMAC of the raw body with `secret_config.app_secret`, constant-time; missing secret 503, mismatch 401 | service role                                                                                                                                                                                                                                                              | EFA-04 |

## 3. Secrets read, tables and RPCs touched, outbound hosts

`Tables and RPCs` is as the package recorded it, with the access kind (select, insert, update, RPC) where the package gave one. Tables written are the ones it marks insert, update, upsert or RPC.

| Function                    | Secrets read                                                                                                                                                                                             | Tables and RPCs                                                                                                                                                                                                                                                                                                                                                                                             | Outbound hosts, SSRF                                                                                                                                                                                                                                                                                 |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `account-delete-process`    | `SUPABASE_SECRET_KEYS`                                                                                                                                                                                   | `claim_due_account_deletions`, `account_deletion_requests` (fenced update on `lock_token`), `orders` and `checkout_sessions` counts, `anonymize_account_data`, `auth.admin.deleteUser`                                                                                                                                                                                                                      | Auth admin API only                                                                                                                                                                                                                                                                                  |
| `account-delete-request`    | Meta token, pepper, secret key (kick)                                                                                                                                                                    | `account_deletion_requests` (select), `otp_begin_send`, `otp_get_active_challenge`, `otp_increment_attempt`, `otp_consume`, `create_account_deletion_request`, `integration_settings`, `auth.admin.signOut`, `record_whatsapp_message`                                                                                                                                                                      | `graph.facebook.com`; `${SUPABASE_URL}/functions/v1/account-delete-process`; Auth token endpoint                                                                                                                                                                                                     |
| `account-delete-scheduler`  | `SUPABASE_URL`, `SUPABASE_SECRET_KEYS`                                                                                                                                                                   | `verify_account_deletion_process_secret`                                                                                                                                                                                                                                                                                                                                                                    | `${SUPABASE_URL}/functions/v1/account-delete-process` only (URL from env)                                                                                                                                                                                                                            |
| `admin-push-dispatch`       | `ADMIN_PUSH_VAPID_PUBLIC_KEY`, `ADMIN_PUSH_VAPID_PRIVATE_KEY`, `ADMIN_PUSH_VAPID_SUBJECT`, `ADMIN_PUSH_ALLOWED_HOSTS`, `SUPABASE_SECRET_KEYS` (via apiKeys)                                              | `admin_push_subscriptions` (select, update, delete); `app_settings.admin_push_vapid_public_key` (select); `profiles.role` (select); RPCs `verify_admin_push_dispatch_signature`, `is_admin`, `claim_admin_push_notifications`, `finalize_admin_push_notification`. Never `push_devices`                                                                                                                     | POST to the stored subscription endpoint. `refusePushEndpoint` requires https, no credentials, no port, a public name and the default list of five push services or `ADMIN_PUSH_ALLOWED_HOSTS`. `redirect: 'manual'`. A caller cannot supply a URL: the body's `endpoint` is only an equality filter |
| `auth-send-sms-whatsapp`    | `SEND_SMS_HOOK_SECRET` or `secret_config.send_sms_hook_secret`; Meta `access_token`; pepper                                                                                                              | `integration_settings` (read twice; may write `secret_config` through the pepper fallback, F-EFA-03-003), `otp_reserve_send`, `otp_release_send`, `record_whatsapp_message`                                                                                                                                                                                                                                 | `graph.facebook.com` fixed; version and phone-number id from admin config interpolated into the path                                                                                                                                                                                                 |
| `email-test-config`         | `SMTP_ALLOWED_HOSTS`; the SMTP password from `secret_config` (never returned)                                                                                                                            | `profiles` (select), `integration_settings` via `_shared/secrets.ts` (read)                                                                                                                                                                                                                                                                                                                                 | SMTP to `public_config.host:port` only after `parseSmtpTarget`: no IP literal, no internal suffix, a valid hostname, ports 25/465/587/2525, and `SMTP_ALLOWED_HOSTS` if set. A wildcard-DNS name is admitted while the allowlist is unset (documented)                                               |
| `lazywait-catalog`          | `secret_config.api_token`, `public_config.client_id`                                                                                                                                                     | `is_admin`; tables as listed                                                                                                                                                                                                                                                                                                                                                                                | Lazywait base URL from `public_config.base_url` through `resolveLazywaitBaseUrl` (host allowlist, EFL-02); five fixed GET paths; caller cannot influence the URL                                                                                                                                     |
| `lazywait-sync`             | `api_token`, `client_id`, `sync_trigger_secret`; service key via `secretKey()` for the push-dispatch call                                                                                                | RPCs `reap_stale_lazywait_syncs`, `claim_lazywait_sync_one`/`_batch`, `begin_lazywait_create_attempt`, `record_lazywait_sync`; reads `branches`, `order_items` (+ products, categories, variants, modifiers), `profiles`, `payment_records`, `orders`, `notification_log`; writes `orders` (ref columns), `profiles.lazywait_customer_id`                                                                   | Lazywait (allowlisted base URL) `/pos/orders/create`, `/crm/customers/search?query=<phone>`; internal `push-dispatch` via `internalFunctionUrl(SUPABASE_URL)`. Body `orderId` only selects a row through a uuid RPC; no URL influence                                                                |
| `lazywait-webhook`          | `webhook_secret`                                                                                                                                                                                         | `integration_settings`; `orders` select by `lazywait_ref` (index not unique) and update of `lazywait_status`, `updated_at`; `integration_sync_logs` insert                                                                                                                                                                                                                                                  | none                                                                                                                                                                                                                                                                                                 |
| `operations-alert-dispatch` | SMTP `password` from `secret_config`; env `SMTP_ALLOWED_HOSTS`                                                                                                                                           | `operations_alert_settings` (flag), `integration_settings` (email, via `getProviderConfig`), `profiles`; RPCs `verify_operations_alert_dispatch_signature`, `is_admin`, `operations_alerts_dispatch_recipients` (`SETOF text`, admin emails), `claim_operations_alert_emails`, `finalize_operations_alert_email`, `release_operations_alert_email`                                                          | SMTP host and port from `public_config`, validated by `parseSmtpTarget` with optional `SMTP_ALLOWED_HOSTS` (lexical; EFN-02)                                                                                                                                                                         |
| `order-intake`              | `sync_trigger_secret`; publishable key as `apikey`                                                                                                                                                       | `place_customer_order`; `orders`, `order_items`, `order_item_modifiers` (read); `integration_settings` (read)                                                                                                                                                                                                                                                                                               | internal `lazywait-sync` via `internalFunctionUrl(SUPABASE_URL)`; no caller influence; order id is server-derived (`:382`)                                                                                                                                                                           |
| `payment-admin-test-return` | none                                                                                                                                                                                                     | none                                                                                                                                                                                                                                                                                                                                                                                                        | none (no `fetch`)                                                                                                                                                                                                                                                                                    |
| `payment-initiate`          | payment row `secret_config` (Moyasar secret key per mode, webhook token checked present), env `SUPABASE_URL`, `PAYMENT_ALLOW_TEST_CHECKOUT`                                                              | `checkout_sessions` (select, update to `expired`), `orders` (select), `payment_records` (select `expires_at`, update), `integration_settings` via `getProviderConfig`; RPCs `begin_payment_attempt`, `begin_session_attempt`                                                                                                                                                                                | `api.moyasar.com` only, fixed path (`MOYASAR_API_BASE`), through `moyasarFetch` (optional static-IP proxy from the `MOYASAR_PROXY_URL` env); no caller influence on the URL. Returned checkout URL restricted to https `*.moyasar.com`                                                               |
| `payment-refund`            | `refund_trigger_secret`, Moyasar secret key for the payment's stored mode                                                                                                                                | `integration_settings`, `payment_records` (select `mode` by order), `integration_sync_logs` (insert); RPCs `claim_order_refund`, `finalize_order_refund`                                                                                                                                                                                                                                                    | `api.moyasar.com` `/payments/:id` and `/payments/:id/refund`, id from `order_refunds.charge_ref` (database, not caller); via `moyasarFetch`                                                                                                                                                          |
| `payment-return`            | none                                                                                                                                                                                                     | none                                                                                                                                                                                                                                                                                                                                                                                                        | none; emits only `spicymeal://payment/return` with a strict-UUID query                                                                                                                                                                                                                               |
| `payment-test-config`       | Moyasar keys per mode (never returned), env `SUPABASE_URL`                                                                                                                                               | `profiles`, `integration_settings`, `payment_records`; `verifyMoyasarAttempt` → `confirm_order_payment` and its writes, then a kick of internal `lazywait-sync`                                                                                                                                                                                                                                             | `api.moyasar.com` `/payments/<fixed id>`, `/invoices` (create), `/invoices/<id>` with the admin-supplied id URL-encoded; via `moyasarFetch`                                                                                                                                                          |
| `payment-verify`            | `moyasar_{test,live}_secret_key` from `secret_config`, chosen by the attempt's stored mode (`:203-207`, `:272-276`, `:341-345`, `:360-364`); `resolveMoyasarConfig`'s `ok` is not checked (F-EFP-03-002) | `checkout_sessions`, `orders`, `payment_records`, `integration_settings`; through `moyasarVerify.ts`: `integration_sync_logs`, RPCs `finalize_checkout_session`, `confirm_order_payment`, and the `lazywait-sync` kick                                                                                                                                                                                      | none directly (no `fetch(`); via `moyasarVerify.ts` GET invoice, GET payment and PUT invoice cancel on `api.moyasar.com`, ids escaped there; ids come from stored rows, not the body, so no SSRF                                                                                                     |
| `payment-webhook`           | webhook secret slots and the attempt-mode secret key from `secret_config`                                                                                                                                | `integration_settings`, `integration_sync_logs` insert (`:77`, `:116`, `:148`, `:176`), `payment_records` select (`:164-172`); through `moyasarVerify.ts` `payment_records` writes, `finalize_checkout_session`, `confirm_order_payment`, the `lazywait-sync` kick                                                                                                                                          | none directly; GET `/payments/{id}` on `api.moyasar.com` via `retrieveMoyasarPayment`, the id taken from the body but escaped and confined to that path, so no SSRF; no POS host                                                                                                                     |
| `push-dispatch`             | `EXPO_ACCESS_TOKEN` (optional bearer, `:222`)                                                                                                                                                            | `integration_settings` (via `getProviderConfig`), `profiles`, `orders` (status, customer, type), `notification_log` (insert, select, fenced updates), `push_devices` (select; deactivate dead tokens); RPCs `is_admin`, `claim_pos_sync_notification`, `release_pos_sync_notification`, `validate_pos_sync_notification_before_send`, `finalize_pos_sync_notification`. No `admin_push_*` object (searched) | `https://exp.host/--/api/v2/push/send` only, fixed constant; caller cannot influence URL                                                                                                                                                                                                             |
| `staff-accounts`            | secret key via `adminClient()`; publishable key via `userClient()`                                                                                                                                       | `profiles`, `staff_branch_assignments`, `role_change_audit` (via RPC), `admin_action_audit` (via RPC), `auth.users`                                                                                                                                                                                                                                                                                         | Supabase Auth admin API only; URL from `SUPABASE_URL`                                                                                                                                                                                                                                                |
| `whatsapp-send-otp`         | Meta access token and OTP pepper (`WHATSAPP_OTP_HMAC_SECRET` or `secret_config.otp_hmac_secret`)                                                                                                         | `integration_settings` (read; pepper may be written by `resolvePepper`), `otp_begin_send` (writes `otp_send_reservations`, `otp_challenges`), `record_whatsapp_message`                                                                                                                                                                                                                                     | `graph.facebook.com/<graph_api_version>/<phone_number_id>/messages`; both path parts come from admin-set `public_config`, not from the caller                                                                                                                                                        |
| `whatsapp-test-config`      | reads `secret_config` but returns booleans only (`:55-71`, checked field by field); `WHATSAPP_OTP_HMAC_SECRET`, `SEND_SMS_HOOK_SECRET` presence only                                                     | `profiles`, `integration_settings`, `otp_begin_send`, `record_whatsapp_message`                                                                                                                                                                                                                                                                                                                             | `graph.facebook.com` as above; caller chooses only the recipient number                                                                                                                                                                                                                              |
| `whatsapp-verify-otp`       | OTP pepper                                                                                                                                                                                               | `integration_settings` (pepper read, may write), `otp_get_active_challenge`, `otp_increment_attempt`, `otp_consume`, `mark_phone_verified` (writes `profiles`, calls `claim_comp_membership` on `comp_members`)                                                                                                                                                                                             | none                                                                                                                                                                                                                                                                                                 |
| `whatsapp-webhook`          | `app_secret`, `webhook_verify_token`                                                                                                                                                                     | `integration_settings` read on every request including unauthenticated ones; `record_whatsapp_message`                                                                                                                                                                                                                                                                                                      | none                                                                                                                                                                                                                                                                                                 |

## 4. Input, idempotency, timeouts, retry, logging, errors, CORS, rate limit

| Function                    | Input validation and size                                                                                                                                                                                                                                                                    | Idempotency                                                                                                                                                                | Timeouts                                                                                                                                                        | Retry                                                                                                                                                                                                                                             | Logged                                                                                                                                                                   | Error bodies                                                                                                                                                  | CORS                                                                                   | Rate limit / note                                                                                                                            |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `account-delete-process`    | none from the body; counts coerced (F-EFA-01-002)                                                                                                                                                                                                                                            | lease plus fencing token; every stage idempotent; Auth user deleted last                                                                                                   | lease 300 s; no fetch timeouts                                                                                                                                  | backoff 1 min doubling to 1 h, manual review at 5, blockers recheck 6 h                                                                                                                                                                           | nothing                                                                                                                                                                  | `{error:'Forbidden'}` 403, `claim_failed` 500, else counts                                                                                                    | `_shared/cors.ts`                                                                      | batch of 5 per call                                                                                                                          |
| `account-delete-request`    | action allow-list; code must be 6 digits; method allow-list; password string unbounded (Auth bounds it)                                                                                                                                                                                      | `create_account_deletion_request` returns the in-flight row; existing request short-circuits                                                                               | Graph 3 s; kick fetch unbounded but fire-and-forget                                                                                                             | none                                                                                                                                                                                                                                              | nothing                                                                                                                                                                  | fixed codes: `verification_required`, `verification_failed`, `request_failed`; `send_otp` returns the send outcome for the caller's own phone                 | `_shared/cors.ts` (`*`)                                                                | OTP sends share the per-phone budget; submits are not rate-limited                                                                           |
| `account-delete-scheduler`  | header presence only                                                                                                                                                                                                                                                                         | n/a (relay)                                                                                                                                                                | none on the upstream fetch                                                                                                                                      | none                                                                                                                                                                                                                                              | nothing                                                                                                                                                                  | `Forbidden`, `scheduler_unavailable`, `processor_unreachable`; otherwise relays the processor's body and status                                               | own headers, `*`, allows `x-process-secret`                                            | none                                                                                                                                         |
| `admin-push-dispatch`       | `parseDispatchMode`; `parseNotificationRequest` requires title and body, finite TTL, and a payload under 3993 bytes in every language at a 13-digit timestamp; `lang` falls back to Arabic                                                                                                   | Queue: claim under a random fencing token, finalize guarded by the token. The finalize result is not checked (F-EFN-02-003). Direct: none                                  | `AbortSignal.timeout(10000)` per send; DB driver timeout 60 s                                                                                                   | Queue rows: attempt budget 3, lease 5 min (SQL). Subscriptions: pruned on 404/410 or 20 consecutive failures; refused endpoints are never pruned (F-EFN-02-002)                                                                                   | Endpoint origin, status, failure count, error name. No key, token or full endpoint                                                                                       | Fixed strings and codes; `decision.error` from adminAuth; counts                                                                                              | `*` origin (`cors.ts:3`); bearer-token auth, so no cookie exposure                     | None. An admin can only reach their own devices; service role and scheduler reach all                                                        |
| `auth-send-sms-whatsapp`    | payload must carry string phone and OTP; Saudi-only normaliser; delivers to the normalised number but the account keeps the raw phone (F-EFA-03-002); no body size bound (F-EFA-01-003)                                                                                                      | none per `webhook-id`; one reservation per call                                                                                                                            | Graph send 3 s; no bound on the database calls                                                                                                                  | none here; Auth retries only 429/503 status and the hook always answers 200                                                                                                                                                                       | limiter error code and message only; no phone, no OTP                                                                                                                    | 200 with `{error:{http_code,message}}`, fixed English sentences; refusal reason not echoed                                                                    | none (server to server)                                                                | per normalised phone: 60 s cooldown, 5 an hour, 10 a day, shared with verification; fails closed on RPC error, open if no row (F-EFA-03-006) |
| `email-test-config`         | Recipient checked against `^[^\s@]+@[^\s@]+\.[^\s@]+$`; `from_name`, `from_email` and `reply_to` are not checked for CR or LF (unknown whether denomailer rejects them)                                                                                                                      | n/a: each call sends one test email                                                                                                                                        | No connect timeout set (unknown default)                                                                                                                        | none                                                                                                                                                                                                                                              | Reason code and error name only                                                                                                                                          | Reason code plus a fixed sentence; SMTP reply code kept; the far end's text never returned                                                                    | `*`                                                                                    | None; an AAL2 admin may send any number of test emails to any address. Status action returns booleans, port and from_name                    |
| `lazywait-catalog`          | no body read; vendor payload normalised by `normalizeCatalogPayload` (EFL-03); response size unbounded                                                                                                                                                                                       | upsert on `(entity_type, lazywait_id)`; prune not fenced against a concurrent pull (F-EFL-05-006)                                                                          | 20 s per endpoint (`:66`)                                                                                                                                       | none                                                                                                                                                                                                                                              | nothing to console                                                                                                                                                       | `safeErr` vendor messages (Bearer stripped, 300 chars) in a 200 body to the admin; 400 config errors; 500 on gate error                                       | `*`                                                                                    | prune and pull-log results unchecked (F-EFL-05-006)                                                                                          |
| `lazywait-sync`             | body `limit` (number, clamped 1-100 in SQL), `orderId` (string, cast by RPC); order data server-side; branch and item read errors unchecked (F-EFL-05-001)                                                                                                                                   | claim `FOR UPDATE SKIP LOCKED`; durable pre-send marker plus token; never resend once a ref or marker exists; 400 resend only without `order_payments`                     | Create Order 15 s, CRM 8 s, push-dispatch 8 s                                                                                                                   | none automatic: `failed` is inert since the 2026-08-13 migration `…_manual_only_pos_resend` (F-EFL-05-003); 400 resend once, without deadline re-check (F-EFL-05-004)                                                                             | order UUID and gate outcome as JSON lines; reaper counts; sanitised errors; no customer data                                                                             | `claimErr.message`, base-URL reason, config errors, summary counts                                                                                            | `*`                                                                                    | sends customer name, phone, delivery address text and notes to the POS (by design); `order_payments` only when `posIsPaidFlag` is true       |
| `lazywait-webhook`          | body read whole before any check, no size cap; non-object JSON `null` throws (F-EFL-05-008)                                                                                                                                                                                                  | none; replays accepted                                                                                                                                                     | none                                                                                                                                                            | relies on Lazywait retrying 503/401/500                                                                                                                                                                                                           | sync-log row with event, ref, POS status, matched flag; console line on log-insert failure                                                                               | `{error}` 401/405/503, 200 `{status, event, matched}`                                                                                                         | `*`                                                                                    | ignores `enabled` and bumps `updated_at` used by the reaper (F-EFL-05-009)                                                                   |
| `operations-alert-dispatch` | config via `parseSmtpTarget`; `from_name` not checked for CR/LF (F-EFN-03-012); subject and body come from the outbox as stored                                                                                                                                                              | claim token per invocation, every completion fenced; at-least-once across a crash (documented)                                                                             | none on SMTP (F-EFN-03-002)                                                                                                                                     | claim retries `failed` until 5 attempts; connection failures consume attempts (F-EFN-03-001)                                                                                                                                                      | `smtp endpoint refused` with reason code only                                                                                                                            | `status`/`reason` strings; `smtp connect failed — <message, 200 chars>`                                                                                       | `_shared/cors.ts` (`*`)                                                                | none; bounded by `CLAIM_LIMIT` 20                                                                                                            |
| `order-intake`              | body fields passed to the RPC unvalidated here (validated in SQL); JSON `null` body gives 500 (F-EFL-05-008)                                                                                                                                                                                 | `p_idempotency_key` from the client, enforced in SQL                                                                                                                       | kick aborted at 11 s (`SYNC_TIMEOUT_MS`)                                                                                                                        | none here; worker and cron own it                                                                                                                                                                                                                 | one timing line, numbers and a boolean only                                                                                                                              | `place_customer_order` error message with 400; `Order was not created.`; 401/405                                                                              | `*`                                                                                    | lifecycle table in comments stale (F-EFL-05-003)                                                                                             |
| `payment-admin-test-return` | nothing read from the request: no URL, query, header or body (`:62-75`)                                                                                                                                                                                                                      | n/a, static                                                                                                                                                                | n/a                                                                                                                                                             | n/a                                                                                                                                                                                                                                               | nothing                                                                                                                                                                  | none; always 200 with the constant page, `OPTIONS` answers `ok`                                                                                               | `cors.ts` `*`, methods GET/POST/OPTIONS advertised, every method served (F-EFP-06-007) | none; static bytes, `Cache-Control: no-store`                                                                                                |
| `payment-initiate`          | `orderId`/`checkoutSessionId` stringified, not UUID-checked (DB rejects); `language` only `ar` or `en`; amount never from the client; 1.00 SAR floor                                                                                                                                         | one initiated attempt per order or session (partial unique indexes); reused attempt reconciled by `metadata.reference_transaction`; persist not conditional (F-EFP-07-001) | 15 s on create (`:280`); reconcile timeout set in `moyasarVerify`                                                                                               | create never retried; thrown error reconciled, non-2xx closed without reconcile (F-EFP-07-002)                                                                                                                                                    | event names, scheme and host of a refused URL, truncated DB error text, attempt id prefix; no card data, no key                                                          | generic messages, except raw PostgREST text at `:88`, `:503` (F-EFP-07-006)                                                                                   | `*`                                                                                    | none in the function; no POS call                                                                                                            |
| `payment-refund`            | body `limit` clamped to 1..5                                                                                                                                                                                                                                                                 | refund row key and one-live-refund index in SQL; token-fenced lease; reconcile before any re-POST when `attempt_count > 1`                                                 | 15 s per Moyasar call                                                                                                                                           | released `pending` for a later run; never re-POSTs without a positive "nothing refunded"                                                                                                                                                          | refund id prefix, outcome; sync log `{ action, attempt }`; no card data                                                                                                  | 401/503 for the gate; `disabled`/`ignored` with the provider name answered BEFORE the gate (F-EFP-07-004)                                                     | `*`                                                                                    | max 5 refunds per run; no per-caller limit; no POS call                                                                                      |
| `payment-return`            | `order`/`session` must be a strict UUID after cutting at the first `?`                                                                                                                                                                                                                       | n/a (writes nothing)                                                                                                                                                       | n/a                                                                                                                                                             | n/a                                                                                                                                                                                                                                               | nothing                                                                                                                                                                  | always 200 HTML                                                                                                                                               | `*`                                                                                    | marks nothing paid                                                                                                                           |
| `payment-test-config`       | `orderId`, `invoiceId` stringified; `test_checkout_result` reports only invoices whose metadata marks them admin tests                                                                                                                                                                       | `test_checkout` uses a random reference, no attempt row                                                                                                                    | 12 s (`test_connection`), 15 s (create)                                                                                                                         | none                                                                                                                                                                                                                                              | Moyasar error type and HTTP status                                                                                                                                       | Moyasar's `type` and `message` returned to the admin on a refused test invoice; `test_connection` reports OK for any status other than 401/403 (F-EFP-07-003) | `*`                                                                                    | admin only; test checkout only in TEST mode with an `sk_test_` key                                                                           |
| `payment-verify`            | only `orderId`/`order_id`, `checkoutSessionId`/`checkout_session_id`, `action`; coerced with `String()`, no shape check, a `null` body throws (F-EFP-08-003); older invoices capped at 5 (`:243`)                                                                                            | converges on the idempotent RPCs; abandon updates filter `status = 'initiated'` (`:224`, `:231`)                                                                           | 12 s per Moyasar call inside `moyasarHttp.ts`; one verify can make up to six Moyasar GETs, abandon up to two verifies plus one GET and one PUT per open invoice | none server-side; the app re-calls; transient failures answer `pending`                                                                                                                                                                           | `checkout_abandon_refused` with reason, `checkout_abandoned` with a count and the answer status (`:180`, `:236-238`); no ids, no personal data                           | `{status, messageKey, orderId}`; raw PostgREST text on read errors (`:65`, `:107`, F-EFP-08-003); unhandled throws become 500                                 | `cors.ts`: `*`, GET/POST/OPTIONS advertised; only POST and OPTIONS served (`:34-35`)   | none; each call can fan out to several Moyasar requests                                                                                      |
| `payment-webhook`           | body read whole with `req.text()` (`:46`), no size limit; ids clamped to 64 characters when logged; JSON parse failure 400 (`:104`); unhandled event types acknowledged (`:127-129`)                                                                                                         | no event-id de-duplication; replays converge on the idempotent RPCs; out-of-order non-paid events cannot touch a paid row                                                  | one Moyasar GET, 12 s                                                                                                                                           | 503 on a failed retrieve, `stamp_failed` or `readback_failed` so Moyasar redelivers (`:195-206`); a failed attempt lookup is acknowledged 200 instead (F-EFP-08-001); `finalize_failed`/`confirm_failed` acknowledged 200 (F-EFP-04-001)          | sync-log rows: token mismatch with caller's id and type (F-EFP-08-004), admin test, unknown payment; verification code stored only in the row's `response`, never logged | `{status, reason}` or `{status, outcome}`; provider name echoed at `:41`                                                                                      | `cors.ts` `*` (not relevant to a server caller)                                        | none                                                                                                                                         |
| `push-dispatch`             | `orderId` UUID regex; `status` via `in` (prototype keys pass harmlessly, F-EFN-03-010); broadcast strings trimmed, non-empty, no maximum (F-EFN-03-005)                                                                                                                                      | `order_status`: unique `(order_id,status) where kind='order_status'` insert-first plus attempt fence; `pos_sync`: claim token; `test`, `broadcast`: none (F-EFN-03-005)    | Expo fetch `AbortSignal.timeout(10_000)` per chunk                                                                                                              | `order_status`: bounded reclaim (5 attempts, 10-min lease) only on a repeated call, which nothing makes (F-EFN-03-003); `pos_sync`: release to `pending` on pre-send failure, every post-send outcome terminal; lazywait-sync re-drives `pending` | only `broadcast sent; log row <outcome>` (`:539`); no token, no PII                                                                                                      | fixed English strings plus codes; `unexpected claim result: <text>` and `pre-send validation: <text>` echo RPC results; no stack                              | `_shared/cors.ts` (`*`)                                                                | none server-side                                                                                                                             |
| `staff-accounts`            | email regex, password length >= 12 (no maximum here; GoTrue's applies), role allow-list `branch_staff`/`call_center`, branch required for `branch_staff`, target must hold a manageable role and not be the caller; `reason` 3-500 chars enforced in SQL; `null` body crashes (F-EFA-04-004) | none; create is not idempotent (second call fails "already registered"); rollback on later failure, unchecked (F-EFA-04-005)                                               | none set                                                                                                                                                        | none                                                                                                                                                                                                                                              | `console.error` lines on audit-write failure only, no ids or passwords                                                                                                   | fixed English sentences, upstream messages through `sanitizeError` (credential-like tokens masked, 300 chars)                                                 | `*` from `_shared/cors.ts`, bearer only                                                | none (admin only)                                                                                                                            |
| `whatsapp-send-otp`         | phone Saudi-only, purpose must be `phone_verification`, language `ar` or `en`; no body size bound; `null` body crashes (F-EFA-04-004)                                                                                                                                                        | none; each call is a new challenge within the budget                                                                                                                       | Meta send 3 s (`WHATSAPP_SEND_TIMEOUT_MS`)                                                                                                                      | none                                                                                                                                                                                                                                              | nothing in the handler; `whatsapp_message_logs` row with phone                                                                                                           | generic sentence for every outcome except `disabled`; no enumeration oracle                                                                                   | `*`                                                                                    | per phone: 60 s cooldown, 5/hour, 10/day, shared with login (`otp_begin_send`); IP not used (F-EFA-04-009); no caller (F-EFA-04-003)         |
| `whatsapp-test-config`      | phone `normalizePhoneE164` (any country, E.164 shape); any action other than `test_send` returns status; `null` body crashes                                                                                                                                                                 | none                                                                                                                                                                       | 3 s Meta send                                                                                                                                                   | none                                                                                                                                                                                                                                              | nothing                                                                                                                                                                  | fixed sentences                                                                                                                                               | `*`                                                                                    | shared per-phone budget; spends the target's login budget (F-EFA-04-011)                                                                     |
| `whatsapp-verify-otp`       | code must be 6 ASCII digits; purpose `phone_verification`; `null` body crashes                                                                                                                                                                                                               | `otp_consume` matches `consumed_at is null`, result unchecked (F-EFA-04-002)                                                                                               | none set                                                                                                                                                        | none                                                                                                                                                                                                                                              | nothing                                                                                                                                                                  | one generic failure sentence; success returns `session: true` though none is issued (F-EFA-04-002)                                                            | `*`                                                                                    | attempt limit `max_attempts` (default 5) enforced check-then-act (F-EFA-04-001); no caller (F-EFA-04-003)                                    |
| `whatsapp-webhook`          | no body size bound before HMAC; JSON parse inside `try`; `recipient_id` stored as `+<value>` without normalisation                                                                                                                                                                           | none; no replay window (Meta signature has no timestamp) and no unique key on the log (F-EFA-04-008)                                                                       | none                                                                                                                                                            | Meta retries on 503; authenticated events always get 200                                                                                                                                                                                          | `console.error` with `syncLogOutcome(rpcError).error` (Postgres code plus 300 chars; the table has no CHECKs, so no row quote in practice)                               | `forbidden`, `webhook not configured`, `invalid signature`, `{status:'ok'}`; GET echoes `hub.challenge` as `text/plain` only after a token match              | `*`                                                                                    | none                                                                                                                                         |

## 5. Pinned commit to tip

`supabase/config.toml` is identical at `fe53628` and `6220ee3`, so no `verify_jwt` value changed. These function entry points changed (`git diff --name-status`): `account-delete-process`, `account-delete-request`, `email-test-config`, `lazywait-sync`, `payment-initiate`, `payment-webhook`, `push-dispatch`. The notes in this file describe the pinned commit; for the functions above the tip may differ, and the DELTA packages (`results/delta/DELTA-07.md` for shared Edge Function code, payments, POS and account deletion) record what changed. Shared modules changed at the tip: `accountDeletion.ts`, `lazywait.ts`, `lazywaitApi.ts`, `moyasar.ts`, `moyasarVerify.ts`, `paymentTestCheckout.ts`, `posPaidFlag.ts`, `smtpTarget.ts`, and the `paymentFakes.ts` fixture.

## 6. Reachability and run notes from the dynamic run

From `results/dynamic/deno.md` (Deno 2.9.4, same version as the workflow): `deno check` on all 24 entry points exited 0 with no diagnostics; `deno test` matched exactly one file, `account-delete-scheduler/handler_test.ts` (10 passed, 0 failed); 55 modules are reachable from the 24 entrypoints and one non-test source module is reachable from none, `supabase/functions/_shared/lazywaitApi.ts` (it type-checks on its own).

Functions with no test that executes the handler (17): account-delete-process, account-delete-request, admin-push-dispatch, auth-send-sms-whatsapp, email-test-config, lazywait-catalog, lazywait-webhook, operations-alert-dispatch, order-intake, payment-admin-test-return, payment-return, payment-test-config, staff-accounts, whatsapp-send-otp, whatsapp-test-config, whatsapp-verify-otp, whatsapp-webhook. Source-reading wiring tests exist for most of them under `_shared/*Wiring.test.ts` (for example `adminAuthWiring`, `adminPushWiring`, `alertDispatchWiring`, `webhookReliabilityWiring`, `whatsappLoginSendWiring`) and are not counted as handler execution.

## 7. Full per-function rows, as each package wrote them

Each subsection is one function. A function covered by two packages shows both rows, with the package named. Every column of the section 5.4 row is kept.

### `account-delete-process`

Row from EFA-03 (`account-delete-process`):

- **verify_jwt**: false (`config.toml:128-129`)
- **Caller authentication**: `isServiceCall` (secret key on `apikey`) or `x-process-secret`
- **Role and AAL**: n/a (service identity)
- **Signature or shared secret, constant-time**: secret key: XOR compare; process secret: sha256 digest equality inside `verify_account_deletion_process_secret` (`20260716160000_account_deletion_scheduler_auth.sql`)
- **Client per query**: service role
- **Tables and RPCs**: `claim_due_account_deletions`, `account_deletion_requests` (fenced update on `lock_token`), `orders` and `checkout_sessions` counts, `anonymize_account_data`, `auth.admin.deleteUser`
- **Outbound hosts, SSRF**: Auth admin API only
- **Secrets read**: `SUPABASE_SECRET_KEYS`
- **Input validation and size**: none from the body; counts coerced (F-EFA-01-002)
- **Idempotency**: lease plus fencing token; every stage idempotent; Auth user deleted last
- **Timeouts**: lease 300 s; no fetch timeouts
- **Retry**: backoff 1 min doubling to 1 h, manual review at 5, blockers recheck 6 h
- **Logged**: nothing
- **Error bodies**: `{error:'Forbidden'}` 403, `claim_failed` 500, else counts
- **CORS**: `_shared/cors.ts`
- **Rate limit / note**: batch of 5 per call

### `account-delete-request`

Row from EFA-03 (`account-delete-request`):

- **verify_jwt**: true (`config.toml:123-124`)
- **Caller authentication**: user JWT via `auth.getUser`; id never from body
- **Role and AAL**: any authenticated user, no AAL check (customer flow)
- **Signature or shared secret, constant-time**: OTP hash compare constant-time (`timingSafeEqual`); attempt cap raceable (F-EFA-03-001)
- **Client per query**: caller client for `getUser`; anon client for password reauth; service role for the rest
- **Tables and RPCs**: `account_deletion_requests` (select), `otp_begin_send`, `otp_get_active_challenge`, `otp_increment_attempt`, `otp_consume`, `create_account_deletion_request`, `integration_settings`, `auth.admin.signOut`, `record_whatsapp_message`
- **Outbound hosts, SSRF**: `graph.facebook.com`; `${SUPABASE_URL}/functions/v1/account-delete-process`; Auth token endpoint
- **Secrets read**: Meta token, pepper, secret key (kick)
- **Input validation and size**: action allow-list; code must be 6 digits; method allow-list; password string unbounded (Auth bounds it)
- **Idempotency**: `create_account_deletion_request` returns the in-flight row; existing request short-circuits
- **Timeouts**: Graph 3 s; kick fetch unbounded but fire-and-forget
- **Retry**: none
- **Logged**: nothing
- **Error bodies**: fixed codes: `verification_required`, `verification_failed`, `request_failed`; `send_otp` returns the send outcome for the caller's own phone
- **CORS**: `_shared/cors.ts` (`*`)
- **Rate limit / note**: OTP sends share the per-phone budget; submits are not rate-limited

### `account-delete-scheduler`

Row from EFA-03 (`account-delete-scheduler`):

- **verify_jwt**: false (`config.toml:132-133`)
- **Caller authentication**: `x-process-secret` checked by the Vault-backed RPC; strict `=== true`
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: digest equality in Postgres, as above
- **Client per query**: service role (secret key)
- **Tables and RPCs**: `verify_account_deletion_process_secret`
- **Outbound hosts, SSRF**: `${SUPABASE_URL}/functions/v1/account-delete-process` only (URL from env)
- **Secrets read**: `SUPABASE_URL`, `SUPABASE_SECRET_KEYS`
- **Input validation and size**: header presence only
- **Idempotency**: n/a (relay)
- **Timeouts**: none on the upstream fetch
- **Retry**: none
- **Logged**: nothing
- **Error bodies**: `Forbidden`, `scheduler_unavailable`, `processor_unreachable`; otherwise relays the processor's body and status
- **CORS**: own headers, `*`, allows `x-process-secret`
- **Rate limit / note**: none

### `admin-push-dispatch`

Row from EFN-02 (`admin-push-dispatch`):

- **verify_jwt**: false (`config.toml:149-150`)
- **Caller authentication**: One of three. (1) Any of the `x-admin-push-*` headers present means scheduler HMAC, checked by an RPC; a partial set or an RPC error is a 401. (2) A secret key on `apikey` (`isServiceCall`). (3) A user JWT via `auth.getUser()`
- **Role and AAL**: Admin: `profiles.role = 'admin'` AND `is_admin()` through the caller's client (`decideAdminAuthorization`). Scheduler and service role: none needed
- **Signature or shared secret, constant-time**: Scheduler: HMAC-SHA256(nonce.timestamp) recomputed in Postgres and compared with a double HMAC (constant-time in effect). Replayable for ±600 s, nonce not consumed, body not signed (F-EFN-02-001). Service key: constant-time loop over every key
- **Client per query**: Service role for every table and the RPCs. Caller's client only for `is_admin`
- **Tables and RPCs**: `admin_push_subscriptions` (select, update, delete); `app_settings.admin_push_vapid_public_key` (select); `profiles.role` (select); RPCs `verify_admin_push_dispatch_signature`, `is_admin`, `claim_admin_push_notifications`, `finalize_admin_push_notification`. Never `push_devices`
- **Outbound hosts, SSRF**: POST to the stored subscription endpoint. `refusePushEndpoint` requires https, no credentials, no port, a public name and the default list of five push services or `ADMIN_PUSH_ALLOWED_HOSTS`. `redirect: 'manual'`. A caller cannot supply a URL: the body's `endpoint` is only an equality filter
- **Secrets read**: `ADMIN_PUSH_VAPID_PUBLIC_KEY`, `ADMIN_PUSH_VAPID_PRIVATE_KEY`, `ADMIN_PUSH_VAPID_SUBJECT`, `ADMIN_PUSH_ALLOWED_HOSTS`, `SUPABASE_SECRET_KEYS` (via apiKeys)
- **Input validation and size**: `parseDispatchMode`; `parseNotificationRequest` requires title and body, finite TTL, and a payload under 3993 bytes in every language at a 13-digit timestamp; `lang` falls back to Arabic
- **Idempotency**: Queue: claim under a random fencing token, finalize guarded by the token. The finalize result is not checked (F-EFN-02-003). Direct: none
- **Timeouts**: `AbortSignal.timeout(10000)` per send; DB driver timeout 60 s
- **Retry**: Queue rows: attempt budget 3, lease 5 min (SQL). Subscriptions: pruned on 404/410 or 20 consecutive failures; refused endpoints are never pruned (F-EFN-02-002)
- **Logged**: Endpoint origin, status, failure count, error name. No key, token or full endpoint
- **Error bodies**: Fixed strings and codes; `decision.error` from adminAuth; counts
- **CORS**: `*` origin (`cors.ts:3`); bearer-token auth, so no cookie exposure
- **Rate limit / note**: None. An admin can only reach their own devices; service role and scheduler reach all

### `auth-send-sms-whatsapp`

Row from EFA-03 (`auth-send-sms-whatsapp`):

- **verify_jwt**: false (`config.toml:71-72`)
- **Caller authentication**: Standard Webhooks HMAC from Supabase Auth (`_shared/authHook.ts`)
- **Role and AAL**: n/a (Auth is the caller)
- **Signature or shared secret, constant-time**: yes, verified before parse; constant-time per candidate (F-EFA-01-004 on version tag and replay)
- **Client per query**: service role for everything
- **Tables and RPCs**: `integration_settings` (read twice; may write `secret_config` through the pepper fallback, F-EFA-03-003), `otp_reserve_send`, `otp_release_send`, `record_whatsapp_message`
- **Outbound hosts, SSRF**: `graph.facebook.com` fixed; version and phone-number id from admin config interpolated into the path
- **Secrets read**: `SEND_SMS_HOOK_SECRET` or `secret_config.send_sms_hook_secret`; Meta `access_token`; pepper
- **Input validation and size**: payload must carry string phone and OTP; Saudi-only normaliser; delivers to the normalised number but the account keeps the raw phone (F-EFA-03-002); no body size bound (F-EFA-01-003)
- **Idempotency**: none per `webhook-id`; one reservation per call
- **Timeouts**: Graph send 3 s; no bound on the database calls
- **Retry**: none here; Auth retries only 429/503 status and the hook always answers 200
- **Logged**: limiter error code and message only; no phone, no OTP
- **Error bodies**: 200 with `{error:{http_code,message}}`, fixed English sentences; refusal reason not echoed
- **CORS**: none (server to server)
- **Rate limit / note**: per normalised phone: 60 s cooldown, 5 an hour, 10 a day, shared with verification; fails closed on RPC error, open if no row (F-EFA-03-006)

### `email-test-config`

Row from EFN-02 (`email-test-config`):

- **verify_jwt**: true (`config.toml:76-77`)
- **Caller authentication**: User JWT via `auth.getUser()`; no Authorization header is a 401
- **Role and AAL**: `profiles.role = 'admin'` AND `is_admin()` through the caller's client
- **Signature or shared secret, constant-time**: none
- **Client per query**: Service role: `profiles`, `getProviderConfig(admin, 'email')`. Caller's client: `is_admin`
- **Tables and RPCs**: `profiles` (select), `integration_settings` via `_shared/secrets.ts` (read)
- **Outbound hosts, SSRF**: SMTP to `public_config.host:port` only after `parseSmtpTarget`: no IP literal, no internal suffix, a valid hostname, ports 25/465/587/2525, and `SMTP_ALLOWED_HOSTS` if set. A wildcard-DNS name is admitted while the allowlist is unset (documented)
- **Secrets read**: `SMTP_ALLOWED_HOSTS`; the SMTP password from `secret_config` (never returned)
- **Input validation and size**: Recipient checked against `^[^\s@]+@[^\s@]+\.[^\s@]+$`; `from_name`, `from_email` and `reply_to` are not checked for CR or LF (unknown whether denomailer rejects them)
- **Idempotency**: n/a: each call sends one test email
- **Timeouts**: No connect timeout set (unknown default)
- **Retry**: none
- **Logged**: Reason code and error name only
- **Error bodies**: Reason code plus a fixed sentence; SMTP reply code kept; the far end's text never returned
- **CORS**: `*`
- **Rate limit / note**: None; an AAL2 admin may send any number of test emails to any address. Status action returns booleans, port and from_name

### `lazywait-catalog`

Row from EFL-05 (`lazywait-catalog`):

- **verify_jwt**: true
- **Caller authentication**: gateway JWT, then `Authorization` required (`:34-35`)
- **Role and AAL**: `is_admin()` via caller's client (`:36-39`): role and AAL2
- **Signature or shared secret, constant-time**: none
- **Client per query**: caller: `is_admin` RPC; service role: `integration_settings`, `lazywait_catalog_items` upsert and prune, `lazywait_catalog_pulls` insert
- **Tables and RPCs**: `is_admin`; tables as listed
- **Outbound hosts, SSRF**: Lazywait base URL from `public_config.base_url` through `resolveLazywaitBaseUrl` (host allowlist, EFL-02); five fixed GET paths; caller cannot influence the URL
- **Secrets read**: `secret_config.api_token`, `public_config.client_id`
- **Input validation and size**: no body read; vendor payload normalised by `normalizeCatalogPayload` (EFL-03); response size unbounded
- **Idempotency**: upsert on `(entity_type, lazywait_id)`; prune not fenced against a concurrent pull (F-EFL-05-006)
- **Timeouts**: 20 s per endpoint (`:66`)
- **Retry**: none
- **Logged**: nothing to console
- **Error bodies**: `safeErr` vendor messages (Bearer stripped, 300 chars) in a 200 body to the admin; 400 config errors; 500 on gate error
- **CORS**: `*`
- **Rate limit / note**: prune and pull-log results unchecked (F-EFL-05-006)

### `lazywait-sync`

Row from EFL-05 (`lazywait-sync`):

- **verify_jwt**: false
- **Caller authentication**: `x-sync-secret` equal to `secret_config.sync_trigger_secret`; 503 if unset, 401 otherwise (`:42-52`). Disabled integration answers 200 before the secret check (`:35`)
- **Role and AAL**: none (machine caller)
- **Signature or shared secret, constant-time**: shared secret, `timingSafeEqual` (EFL-02 module), length mismatch returns early
- **Client per query**: service role throughout (`adminClient`)
- **Tables and RPCs**: RPCs `reap_stale_lazywait_syncs`, `claim_lazywait_sync_one`/`_batch`, `begin_lazywait_create_attempt`, `record_lazywait_sync`; reads `branches`, `order_items` (+ products, categories, variants, modifiers), `profiles`, `payment_records`, `orders`, `notification_log`; writes `orders` (ref columns), `profiles.lazywait_customer_id`
- **Outbound hosts, SSRF**: Lazywait (allowlisted base URL) `/pos/orders/create`, `/crm/customers/search?query=<phone>`; internal `push-dispatch` via `internalFunctionUrl(SUPABASE_URL)`. Body `orderId` only selects a row through a uuid RPC; no URL influence
- **Secrets read**: `api_token`, `client_id`, `sync_trigger_secret`; service key via `secretKey()` for the push-dispatch call
- **Input validation and size**: body `limit` (number, clamped 1-100 in SQL), `orderId` (string, cast by RPC); order data server-side; branch and item read errors unchecked (F-EFL-05-001)
- **Idempotency**: claim `FOR UPDATE SKIP LOCKED`; durable pre-send marker plus token; never resend once a ref or marker exists; 400 resend only without `order_payments`
- **Timeouts**: Create Order 15 s, CRM 8 s, push-dispatch 8 s
- **Retry**: none automatic: `failed` is inert since the 2026-08-13 migration `…_manual_only_pos_resend` (F-EFL-05-003); 400 resend once, without deadline re-check (F-EFL-05-004)
- **Logged**: order UUID and gate outcome as JSON lines; reaper counts; sanitised errors; no customer data
- **Error bodies**: `claimErr.message`, base-URL reason, config errors, summary counts
- **CORS**: `*`
- **Rate limit / note**: sends customer name, phone, delivery address text and notes to the POS (by design); `order_payments` only when `posIsPaidFlag` is true

### `lazywait-webhook`

Row from EFL-05 (`lazywait-webhook`):

- **verify_jwt**: false
- **Caller authentication**: HMAC-SHA256 hex of the body in `X-LazyWait-Signature` against `secret_config.webhook_secret`; 503 when unset (`:52-57`), 401 when wrong (`:63`)
- **Role and AAL**: none (vendor caller)
- **Signature or shared secret, constant-time**: `verifyWebhookSignature` (EFL-02), constant-time over raw body and re-serialised JSON; no timestamp or replay check (F-EFL-05-005)
- **Client per query**: service role
- **Tables and RPCs**: `integration_settings`; `orders` select by `lazywait_ref` (index not unique) and update of `lazywait_status`, `updated_at`; `integration_sync_logs` insert
- **Outbound hosts, SSRF**: none
- **Secrets read**: `webhook_secret`
- **Input validation and size**: body read whole before any check, no size cap; non-object JSON `null` throws (F-EFL-05-008)
- **Idempotency**: none; replays accepted
- **Timeouts**: none
- **Retry**: relies on Lazywait retrying 503/401/500
- **Logged**: sync-log row with event, ref, POS status, matched flag; console line on log-insert failure
- **Error bodies**: `{error}` 401/405/503, 200 `{status, event, matched}`
- **CORS**: `*`
- **Rate limit / note**: ignores `enabled` and bumps `updated_at` used by the reaper (F-EFL-05-009)

### `operations-alert-dispatch`

Row from EFN-03 (`operations-alert-dispatch` (`index.ts`)`):

- **verify_jwt**: false (`config.toml:138-139`)
- **Caller authentication**: pg_cron signature headers (`x-alert-dispatch-nonce`, `-timestamp`, `-signature`) verified by Postgres; else secret key on `apikey`; else admin bearer
- **Role and AAL**: admin path: same predicate as above (role and AAL2)
- **Signature or shared secret, constant-time**: HMAC-SHA256 recomputed in `verify_operations_alert_dispatch_signature` with a double-HMAC compare under a random probe key; ±600 s window, no nonce memory (F-EFN-03-009); any one header present forces this path
- **Client per query**: service role for everything except `auth.getUser` and `rpc('is_admin')`
- **Tables and RPCs**: `operations_alert_settings` (flag), `integration_settings` (email, via `getProviderConfig`), `profiles`; RPCs `verify_operations_alert_dispatch_signature`, `is_admin`, `operations_alerts_dispatch_recipients` (`SETOF text`, admin emails), `claim_operations_alert_emails`, `finalize_operations_alert_email`, `release_operations_alert_email`
- **Outbound hosts, SSRF**: SMTP host and port from `public_config`, validated by `parseSmtpTarget` with optional `SMTP_ALLOWED_HOSTS` (lexical; EFN-02)
- **Secrets read**: SMTP `password` from `secret_config`; env `SMTP_ALLOWED_HOSTS`
- **Input validation and size**: config via `parseSmtpTarget`; `from_name` not checked for CR/LF (F-EFN-03-012); subject and body come from the outbox as stored
- **Idempotency**: claim token per invocation, every completion fenced; at-least-once across a crash (documented)
- **Timeouts**: none on SMTP (F-EFN-03-002)
- **Retry**: claim retries `failed` until 5 attempts; connection failures consume attempts (F-EFN-03-001)
- **Logged**: `smtp endpoint refused` with reason code only
- **Error bodies**: `status`/`reason` strings; `smtp connect failed — <message, 200 chars>`
- **CORS**: `_shared/cors.ts` (`*`)
- **Rate limit / note**: none; bounded by `CLAIM_LIMIT` 20

### `order-intake`

Row from EFL-05 (`order-intake`):

- **verify_jwt**: true
- **Caller authentication**: gateway JWT; `Authorization` forwarded to PostgREST as the caller (`:211-212`, `:232`)
- **Role and AAL**: none in function; `place_customer_order` and RLS decide
- **Signature or shared secret, constant-time**: none from the customer; sends `x-sync-secret` to `lazywait-sync`
- **Client per query**: caller: `place_customer_order` RPC, `orders` re-read with embeds; service role: `integration_settings` only (`restProviderConfig`)
- **Tables and RPCs**: `place_customer_order`; `orders`, `order_items`, `order_item_modifiers` (read); `integration_settings` (read)
- **Outbound hosts, SSRF**: internal `lazywait-sync` via `internalFunctionUrl(SUPABASE_URL)`; no caller influence; order id is server-derived (`:382`)
- **Secrets read**: `sync_trigger_secret`; publishable key as `apikey`
- **Input validation and size**: body fields passed to the RPC unvalidated here (validated in SQL); JSON `null` body gives 500 (F-EFL-05-008)
- **Idempotency**: `p_idempotency_key` from the client, enforced in SQL
- **Timeouts**: kick aborted at 11 s (`SYNC_TIMEOUT_MS`)
- **Retry**: none here; worker and cron own it
- **Logged**: one timing line, numbers and a boolean only
- **Error bodies**: `place_customer_order` error message with 400; `Order was not created.`; 401/405
- **CORS**: `*`
- **Rate limit / note**: lifecycle table in comments stale (F-EFL-05-003)

### `payment-admin-test-return`

Row from EFP-06 (`payment-admin-test-return/index.ts`):

- **verify_jwt**: `false` (`supabase/config.toml:117-118`)
- **Caller authentication**: none; public page
- **Role and AAL**: none
- **Signature or shared secret, constant-time**: none
- **Client per query**: none (no Supabase client; pinned by `paymentWiring.test.ts:736-740`)
- **Tables and RPCs**: none
- **Outbound hosts, SSRF**: none (no `fetch`)
- **Secrets read**: none
- **Input validation and size**: nothing read from the request: no URL, query, header or body (`:62-75`)
- **Idempotency**: n/a, static
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: nothing
- **Error bodies**: none; always 200 with the constant page, `OPTIONS` answers `ok`
- **CORS**: `cors.ts` `*`, methods GET/POST/OPTIONS advertised, every method served (F-EFP-06-007)
- **Rate limit / note**: none; static bytes, `Cache-Control: no-store`

### `payment-initiate`

Row from EFP-07 (`payment-initiate`):

- **verify_jwt**: true
- **Caller authentication**: platform JWT, plus `Authorization` required (`:45-46`); no `getUser()`
- **Role and AAL**: none; ownership by RLS on the caller's read, which also admits `is_staff()` (admin, accountant at AAL2) (F-EFP-07-005)
- **Signature or shared secret, constant-time**: none
- **Client per query**: caller: `checkout_sessions` select (`:67`, `:498`), `orders` select (`:79`); service: everything else
- **Tables and RPCs**: `checkout_sessions` (select, update to `expired`), `orders` (select), `payment_records` (select `expires_at`, update), `integration_settings` via `getProviderConfig`; RPCs `begin_payment_attempt`, `begin_session_attempt`
- **Outbound hosts, SSRF**: `api.moyasar.com` only, fixed path (`MOYASAR_API_BASE`), through `moyasarFetch` (optional static-IP proxy from the `MOYASAR_PROXY_URL` env); no caller influence on the URL. Returned checkout URL restricted to https `*.moyasar.com`
- **Secrets read**: payment row `secret_config` (Moyasar secret key per mode, webhook token checked present), env `SUPABASE_URL`, `PAYMENT_ALLOW_TEST_CHECKOUT`
- **Input validation and size**: `orderId`/`checkoutSessionId` stringified, not UUID-checked (DB rejects); `language` only `ar` or `en`; amount never from the client; 1.00 SAR floor
- **Idempotency**: one initiated attempt per order or session (partial unique indexes); reused attempt reconciled by `metadata.reference_transaction`; persist not conditional (F-EFP-07-001)
- **Timeouts**: 15 s on create (`:280`); reconcile timeout set in `moyasarVerify`
- **Retry**: create never retried; thrown error reconciled, non-2xx closed without reconcile (F-EFP-07-002)
- **Logged**: event names, scheme and host of a refused URL, truncated DB error text, attempt id prefix; no card data, no key
- **Error bodies**: generic messages, except raw PostgREST text at `:88`, `:503` (F-EFP-07-006)
- **CORS**: `*`
- **Rate limit / note**: none in the function; no POS call

### `payment-refund`

Row from EFP-07 (`payment-refund`):

- **verify_jwt**: false
- **Caller authentication**: none; shared secret only
- **Role and AAL**: none
- **Signature or shared secret, constant-time**: `x-refund-secret` against `secret_config.refund_trigger_secret`, `timingSafeEqual` (length check first, then constant-time XOR); unset secret answers 503
- **Client per query**: service only
- **Tables and RPCs**: `integration_settings`, `payment_records` (select `mode` by order), `integration_sync_logs` (insert); RPCs `claim_order_refund`, `finalize_order_refund`
- **Outbound hosts, SSRF**: `api.moyasar.com` `/payments/:id` and `/payments/:id/refund`, id from `order_refunds.charge_ref` (database, not caller); via `moyasarFetch`
- **Secrets read**: `refund_trigger_secret`, Moyasar secret key for the payment's stored mode
- **Input validation and size**: body `limit` clamped to 1..5
- **Idempotency**: refund row key and one-live-refund index in SQL; token-fenced lease; reconcile before any re-POST when `attempt_count > 1`
- **Timeouts**: 15 s per Moyasar call
- **Retry**: released `pending` for a later run; never re-POSTs without a positive "nothing refunded"
- **Logged**: refund id prefix, outcome; sync log `{ action, attempt }`; no card data
- **Error bodies**: 401/503 for the gate; `disabled`/`ignored` with the provider name answered BEFORE the gate (F-EFP-07-004)
- **CORS**: `*`
- **Rate limit / note**: max 5 refunds per run; no per-caller limit; no POS call

### `payment-return`

Row from EFP-07 (`payment-return`):

- **verify_jwt**: false
- **Caller authentication**: none (public redirect target)
- **Role and AAL**: none
- **Signature or shared secret, constant-time**: none
- **Client per query**: none
- **Tables and RPCs**: none
- **Outbound hosts, SSRF**: none; emits only `spicymeal://payment/return` with a strict-UUID query
- **Secrets read**: none
- **Input validation and size**: `order`/`session` must be a strict UUID after cutting at the first `?`
- **Idempotency**: n/a (writes nothing)
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: nothing
- **Error bodies**: always 200 HTML
- **CORS**: `*`
- **Rate limit / note**: marks nothing paid

### `payment-test-config`

Row from EFP-07 (`payment-test-config`):

- **verify_jwt**: true
- **Caller authentication**: `auth.getUser()` on the caller's client (`:67-69`)
- **Role and AAL**: `is_admin()` through the caller's client (role and AAL2), decided by `decideAdminAuthorization` (`:71-73`)
- **Signature or shared secret, constant-time**: none
- **Client per query**: caller: `is_admin` RPC; service: `profiles` select (role, for the message), payment row, `payment_records` reads, and the confirm path's writes
- **Tables and RPCs**: `profiles`, `integration_settings`, `payment_records`; `verifyMoyasarAttempt` → `confirm_order_payment` and its writes, then a kick of internal `lazywait-sync`
- **Outbound hosts, SSRF**: `api.moyasar.com` `/payments/<fixed id>`, `/invoices` (create), `/invoices/<id>` with the admin-supplied id URL-encoded; via `moyasarFetch`
- **Secrets read**: Moyasar keys per mode (never returned), env `SUPABASE_URL`
- **Input validation and size**: `orderId`, `invoiceId` stringified; `test_checkout_result` reports only invoices whose metadata marks them admin tests
- **Idempotency**: `test_checkout` uses a random reference, no attempt row
- **Timeouts**: 12 s (`test_connection`), 15 s (create)
- **Retry**: none
- **Logged**: Moyasar error type and HTTP status
- **Error bodies**: Moyasar's `type` and `message` returned to the admin on a refused test invoice; `test_connection` reports OK for any status other than 401/403 (F-EFP-07-003)
- **CORS**: `*`
- **Rate limit / note**: admin only; test checkout only in TEST mode with an `sk_test_` key

### `payment-verify`

Row from EFP-08 (`payment-verify/index.ts`):

- **verify_jwt**: `true` (`supabase/config.toml:93-94`)
- **Caller authentication**: Supabase JWT at the gateway; `Authorization` required (`:37-38`) and forwarded to `userClient`
- **Role and AAL**: none in code; ownership is the caller-client read of `checkout_sessions` or `orders` under RLS (`:63-64`, `:105-106`), whose policies also admit `is_staff()` = admin or accountant at AAL2 (F-EFP-08-002)
- **Signature or shared secret, constant-time**: none
- **Client per query**: caller client: `checkout_sessions` and `orders` reads (`:63`, `:105`, `:280`, `:288`, `:297`, `:350`, `:371`, `:379`). Service role: `payment_records` select and update (`:184-187`, `:218-231`, `:256-262`, `:326-330`), `integration_settings` via `getProviderConfig`
- **Tables and RPCs**: `checkout_sessions`, `orders`, `payment_records`, `integration_settings`; through `moyasarVerify.ts`: `integration_sync_logs`, RPCs `finalize_checkout_session`, `confirm_order_payment`, and the `lazywait-sync` kick
- **Outbound hosts, SSRF**: none directly (no `fetch(`); via `moyasarVerify.ts` GET invoice, GET payment and PUT invoice cancel on `api.moyasar.com`, ids escaped there; ids come from stored rows, not the body, so no SSRF
- **Secrets read**: `moyasar_{test,live}_secret_key` from `secret_config`, chosen by the attempt's stored mode (`:203-207`, `:272-276`, `:341-345`, `:360-364`); `resolveMoyasarConfig`'s `ok` is not checked (F-EFP-03-002)
- **Input validation and size**: only `orderId`/`order_id`, `checkoutSessionId`/`checkout_session_id`, `action`; coerced with `String()`, no shape check, a `null` body throws (F-EFP-08-003); older invoices capped at 5 (`:243`)
- **Idempotency**: converges on the idempotent RPCs; abandon updates filter `status = 'initiated'` (`:224`, `:231`)
- **Timeouts**: 12 s per Moyasar call inside `moyasarHttp.ts`; one verify can make up to six Moyasar GETs, abandon up to two verifies plus one GET and one PUT per open invoice
- **Retry**: none server-side; the app re-calls; transient failures answer `pending`
- **Logged**: `checkout_abandon_refused` with reason, `checkout_abandoned` with a count and the answer status (`:180`, `:236-238`); no ids, no personal data
- **Error bodies**: `{status, messageKey, orderId}`; raw PostgREST text on read errors (`:65`, `:107`, F-EFP-08-003); unhandled throws become 500
- **CORS**: `cors.ts`: `*`, GET/POST/OPTIONS advertised; only POST and OPTIONS served (`:34-35`)
- **Rate limit / note**: none; each call can fan out to several Moyasar requests

### `payment-webhook`

Row from EFP-08 (`payment-webhook/index.ts`):

- **verify_jwt**: `false` (`supabase/config.toml:29-30`)
- **Caller authentication**: none until the body's `secret_token` is checked (`:115`); configuration state answered before that (F-EFP-08-004)
- **Role and AAL**: n/a (server caller)
- **Signature or shared secret, constant-time**: bearer `secret_token` in the JSON body, no HMAC; `verifyWebhookSecretToken` (timing-safe XOR loop, early exit on length only) against the slot picked by the envelope `live` flag (`:107-115`); verification events against any of three slots (`:74`)
- **Client per query**: service role only (`adminClient`, `:36`)
- **Tables and RPCs**: `integration_settings`, `integration_sync_logs` insert (`:77`, `:116`, `:148`, `:176`), `payment_records` select (`:164-172`); through `moyasarVerify.ts` `payment_records` writes, `finalize_checkout_session`, `confirm_order_payment`, the `lazywait-sync` kick
- **Outbound hosts, SSRF**: none directly; GET `/payments/{id}` on `api.moyasar.com` via `retrieveMoyasarPayment`, the id taken from the body but escaped and confined to that path, so no SSRF; no POS host
- **Secrets read**: webhook secret slots and the attempt-mode secret key from `secret_config`
- **Input validation and size**: body read whole with `req.text()` (`:46`), no size limit; ids clamped to 64 characters when logged; JSON parse failure 400 (`:104`); unhandled event types acknowledged (`:127-129`)
- **Idempotency**: no event-id de-duplication; replays converge on the idempotent RPCs; out-of-order non-paid events cannot touch a paid row
- **Timeouts**: one Moyasar GET, 12 s
- **Retry**: 503 on a failed retrieve, `stamp_failed` or `readback_failed` so Moyasar redelivers (`:195-206`); a failed attempt lookup is acknowledged 200 instead (F-EFP-08-001); `finalize_failed`/`confirm_failed` acknowledged 200 (F-EFP-04-001)
- **Logged**: sync-log rows: token mismatch with caller's id and type (F-EFP-08-004), admin test, unknown payment; verification code stored only in the row's `response`, never logged
- **Error bodies**: `{status, reason}` or `{status, outcome}`; provider name echoed at `:41`
- **CORS**: `cors.ts` `*` (not relevant to a server caller)
- **Rate limit / note**: none

### `push-dispatch`

Row from EFN-03 (`push-dispatch` (`index.ts`)`):

- **verify_jwt**: false (`config.toml:47-48`)
- **Caller authentication**: `order_status`, `pos_sync`: secret key on `apikey` (`isServiceCall`) or admin bearer; `test`, `broadcast`: admin bearer only (`callingAdmin`, `:292-319`)
- **Role and AAL**: `decideAdminAuthorization`: role `admin` from `profiles` (service client) and `is_admin()` via the caller's client (role and AAL2)
- **Signature or shared secret, constant-time**: `isServiceCall` (EFA-01: XOR compare, length leak only)
- **Client per query**: service role for every read and write; caller client only for `auth.getUser` and `rpc('is_admin')`
- **Tables and RPCs**: `integration_settings` (via `getProviderConfig`), `profiles`, `orders` (status, customer, type), `notification_log` (insert, select, fenced updates), `push_devices` (select; deactivate dead tokens); RPCs `is_admin`, `claim_pos_sync_notification`, `release_pos_sync_notification`, `validate_pos_sync_notification_before_send`, `finalize_pos_sync_notification`. No `admin_push_*` object (searched)
- **Outbound hosts, SSRF**: `https://exp.host/--/api/v2/push/send` only, fixed constant; caller cannot influence URL
- **Secrets read**: `EXPO_ACCESS_TOKEN` (optional bearer, `:222`)
- **Input validation and size**: `orderId` UUID regex; `status` via `in` (prototype keys pass harmlessly, F-EFN-03-010); broadcast strings trimmed, non-empty, no maximum (F-EFN-03-005)
- **Idempotency**: `order_status`: unique `(order_id,status) where kind='order_status'` insert-first plus attempt fence; `pos_sync`: claim token; `test`, `broadcast`: none (F-EFN-03-005)
- **Timeouts**: Expo fetch `AbortSignal.timeout(10_000)` per chunk
- **Retry**: `order_status`: bounded reclaim (5 attempts, 10-min lease) only on a repeated call, which nothing makes (F-EFN-03-003); `pos_sync`: release to `pending` on pre-send failure, every post-send outcome terminal; lazywait-sync re-drives `pending`
- **Logged**: only `broadcast sent; log row <outcome>` (`:539`); no token, no PII
- **Error bodies**: fixed English strings plus codes; `unexpected claim result: <text>` and `pre-send validation: <text>` echo RPC results; no stack
- **CORS**: `_shared/cors.ts` (`*`)
- **Rate limit / note**: none server-side

### `staff-accounts`

Row from EFA-04 (`staff-accounts`):

- **verify_jwt**: true (`config.toml:83-84`)
- **Caller authentication**: `Authorization` required, `caller.auth.getUser()` (`:65-72`)
- **Role and AAL**: `decideAdminAuthorization` on profile role (service role) and caller `rpc('is_admin')` (role and AAL2); re-checked before `updateUserById` and `deleteUser` (`:213`, `:231`)
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: service role: `profiles` read, `staff_branch_assignments` read, Auth admin `createUser`/`updateUserById`/`deleteUser`, `record_admin_action`; caller JWT: `is_admin`, `admin_set_user_role`, `admin_set_staff_branch`
- **Tables and RPCs**: `profiles`, `staff_branch_assignments`, `role_change_audit` (via RPC), `admin_action_audit` (via RPC), `auth.users`
- **Outbound hosts, SSRF**: Supabase Auth admin API only; URL from `SUPABASE_URL`
- **Secrets read**: secret key via `adminClient()`; publishable key via `userClient()`
- **Input validation and size**: email regex, password length >= 12 (no maximum here; GoTrue's applies), role allow-list `branch_staff`/`call_center`, branch required for `branch_staff`, target must hold a manageable role and not be the caller; `reason` 3-500 chars enforced in SQL; `null` body crashes (F-EFA-04-004)
- **Idempotency**: none; create is not idempotent (second call fails "already registered"); rollback on later failure, unchecked (F-EFA-04-005)
- **Timeouts**: none set
- **Retry**: none
- **Logged**: `console.error` lines on audit-write failure only, no ids or passwords
- **Error bodies**: fixed English sentences, upstream messages through `sanitizeError` (credential-like tokens masked, 300 chars)
- **CORS**: `*` from `_shared/cors.ts`, bearer only
- **Rate limit / note**: none (admin only)

### `whatsapp-send-otp`

Row from EFA-04 (`whatsapp-send-otp`):

- **verify_jwt**: true (`config.toml:54-55`)
- **Caller authentication**: `userClient(...).auth.getUser()` must return a user (`:24-27`)
- **Role and AAL**: any signed-in user; requested phone must equal `auth.users.phone` after Saudi normalisation (`:37-46`)
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: service role for `sendOtpViaWhatsApp`
- **Tables and RPCs**: `integration_settings` (read; pepper may be written by `resolvePepper`), `otp_begin_send` (writes `otp_send_reservations`, `otp_challenges`), `record_whatsapp_message`
- **Outbound hosts, SSRF**: `graph.facebook.com/<graph_api_version>/<phone_number_id>/messages`; both path parts come from admin-set `public_config`, not from the caller
- **Secrets read**: Meta access token and OTP pepper (`WHATSAPP_OTP_HMAC_SECRET` or `secret_config.otp_hmac_secret`)
- **Input validation and size**: phone Saudi-only, purpose must be `phone_verification`, language `ar` or `en`; no body size bound; `null` body crashes (F-EFA-04-004)
- **Idempotency**: none; each call is a new challenge within the budget
- **Timeouts**: Meta send 3 s (`WHATSAPP_SEND_TIMEOUT_MS`)
- **Retry**: none
- **Logged**: nothing in the handler; `whatsapp_message_logs` row with phone
- **Error bodies**: generic sentence for every outcome except `disabled`; no enumeration oracle
- **CORS**: `*`
- **Rate limit / note**: per phone: 60 s cooldown, 5/hour, 10/day, shared with login (`otp_begin_send`); IP not used (F-EFA-04-009); no caller (F-EFA-04-003)

### `whatsapp-test-config`

Row from EFA-04 (`whatsapp-test-config`):

- **verify_jwt**: true (`config.toml:64-65`)
- **Caller authentication**: `getUser()` (`:17-25`)
- **Role and AAL**: `decideAdminAuthorization` (role and AAL2), after `getUser()`
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: service role for config read and send; caller JWT for `is_admin`
- **Tables and RPCs**: `profiles`, `integration_settings`, `otp_begin_send`, `record_whatsapp_message`
- **Outbound hosts, SSRF**: `graph.facebook.com` as above; caller chooses only the recipient number
- **Secrets read**: reads `secret_config` but returns booleans only (`:55-71`, checked field by field); `WHATSAPP_OTP_HMAC_SECRET`, `SEND_SMS_HOOK_SECRET` presence only
- **Input validation and size**: phone `normalizePhoneE164` (any country, E.164 shape); any action other than `test_send` returns status; `null` body crashes
- **Idempotency**: none
- **Timeouts**: 3 s Meta send
- **Retry**: none
- **Logged**: nothing
- **Error bodies**: fixed sentences
- **CORS**: `*`
- **Rate limit / note**: shared per-phone budget; spends the target's login budget (F-EFA-04-011)

### `whatsapp-verify-otp`

Row from EFA-04 (`whatsapp-verify-otp`):

- **verify_jwt**: true (`config.toml:57-58`)
- **Caller authentication**: `getUser()` (`:16-19`)
- **Role and AAL**: any signed-in user; phone must equal `auth.users.phone`
- **Signature or shared secret, constant-time**: HMAC-SHA256 challenge hash compared with `timingSafeEqual` (length check, then XOR over all characters)
- **Client per query**: service role
- **Tables and RPCs**: `integration_settings` (pepper read, may write), `otp_get_active_challenge`, `otp_increment_attempt`, `otp_consume`, `mark_phone_verified` (writes `profiles`, calls `claim_comp_membership` on `comp_members`)
- **Outbound hosts, SSRF**: none
- **Secrets read**: OTP pepper
- **Input validation and size**: code must be 6 ASCII digits; purpose `phone_verification`; `null` body crashes
- **Idempotency**: `otp_consume` matches `consumed_at is null`, result unchecked (F-EFA-04-002)
- **Timeouts**: none set
- **Retry**: none
- **Logged**: nothing
- **Error bodies**: one generic failure sentence; success returns `session: true` though none is issued (F-EFA-04-002)
- **CORS**: `*`
- **Rate limit / note**: attempt limit `max_attempts` (default 5) enforced check-then-act (F-EFA-04-001); no caller (F-EFA-04-003)

### `whatsapp-webhook`

Row from EFA-04 (`whatsapp-webhook`):

- **verify_jwt**: false (`config.toml:60-62`)
- **Caller authentication**: none; Meta signature
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: GET: `hub.verify_token` vs `secret_config.webhook_verify_token`, constant-time, empty expected refuses (403). POST: `x-hub-signature-256` vs `sha256=` HMAC of the raw body with `secret_config.app_secret`, constant-time; missing secret 503, mismatch 401
- **Client per query**: service role
- **Tables and RPCs**: `integration_settings` read on every request including unauthenticated ones; `record_whatsapp_message`
- **Outbound hosts, SSRF**: none
- **Secrets read**: `app_secret`, `webhook_verify_token`
- **Input validation and size**: no body size bound before HMAC; JSON parse inside `try`; `recipient_id` stored as `+<value>` without normalisation
- **Idempotency**: none; no replay window (Meta signature has no timestamp) and no unique key on the log (F-EFA-04-008)
- **Timeouts**: none
- **Retry**: Meta retries on 503; authenticated events always get 200
- **Logged**: `console.error` with `syncLogOutcome(rpcError).error` (Postgres code plus 300 chars; the table has no CHECKs, so no row quote in practice)
- **Error bodies**: `forbidden`, `webhook not configured`, `invalid signature`, `{status:'ok'}`; GET echoes `hub.challenge` as `text/plain` only after a token match
- **CORS**: `*`
- **Rate limit / note**: none

## 8. Shared modules, libraries, fixtures and tests

The notes also recorded one row per shared module, with the columns that apply to a library ("n/a" where the importing function decides). They are kept as written.

### `_shared/adminAuth.ts` (`decideAdminAuthorization`) (EFA-01)

- **Caller authentication**: consumes the result of the caller-scoped `rpc('is_admin')` and the profile role
- **Role and AAL**: role must be `'admin'` and `is_admin()` must be exactly `true` (role and AAL2, measured locally: admin aal1 false, aal2 true)
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: none (pure)
- **Tables and RPCs**: none itself; callers call `is_admin()`
- **Outbound hosts, SSRF**: none
- **Secrets read**: none
- **Input validation and size**: strict `=== true`; any non-boolean denies
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a (RPC error returns 500 so the caller can retry)
- **Logged**: nothing
- **Error bodies**: fixed English sentences plus a code: 500 `authorization_check_failed`, 403 `forbidden`, 403 `mfa_required`
- **CORS**: n/a
- **`verify_jwt`**: n/a (used by `staff-accounts`, `email-test-config`, `whatsapp-test-config`, `payment-test-config` true; `push-dispatch`, `admin-push-dispatch`, `operations-alert-dispatch` false)
- **Rate limit**: none

### `_shared/apiKeys.ts` (EFA-01)

- **Caller authentication**: `isServiceCall`: `apikey` header must equal any `sb_secret_` key in `SUPABASE_SECRET_KEYS`
- **Role and AAL**: n/a (service identity)
- **Signature or shared secret, constant-time**: XOR compare over every key, no early exit; length mismatch returns early (leaks length only)
- **Client per query**: supplies keys to `_shared/rest.ts` and `_shared/supabaseClient.ts`
- **Tables and RPCs**: none
- **Outbound hosts, SSRF**: none; `withoutOpaqueBearer` wraps whatever URL supabase-js passes
- **Secrets read**: `SUPABASE_SECRET_KEYS`, `SUPABASE_PUBLISHABLE_KEYS` (JSON maps); no legacy variable read anywhere outside tests
- **Input validation and size**: malformed JSON, non-object, wrong prefix all yield null
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: nothing
- **Error bodies**: error strings name the variables, never values
- **CORS**: n/a
- **`verify_jwt`**: n/a
- **Rate limit**: none

### `_shared/authHook.ts` (EFA-01)

- **Caller authentication**: Standard Webhooks HMAC-SHA256 over `id.timestamp.body`
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: constant-time compare per candidate; any version tag or none accepted (F-EFA-01-004)
- **Client per query**: none (pure)
- **Tables and RPCs**: none
- **Outbound hosts, SSRF**: none
- **Secrets read**: hook secret passed in by the caller (`SEND_SMS_HOOK_SECRET` or `secret_config.send_sms_hook_secret`, read in the caller)
- **Input validation and size**: headers present, timestamp finite and within 300 s, phone and OTP non-empty strings; no body size bound (F-EFA-01-003)
- **Idempotency**: no `webhook-id` memory (F-EFA-01-004)
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: nothing; OTP never stored
- **Error bodies**: reasons are internal codes returned to the caller
- **CORS**: n/a
- **`verify_jwt`**: n/a (used by `auth-send-sms-whatsapp`, false)
- **Rate limit**: none here (per-phone budget is in the caller)

### `_shared/accountDeletion.ts` (EFA-01)

- **Caller authentication**: n/a
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: none (pure)
- **Tables and RPCs**: none; caller counts `orders` and `checkout_sessions` with the service role
- **Outbound hosts, SSRF**: none
- **Secrets read**: none
- **Input validation and size**: counts coerced, non-finite or non-number becomes 0 (F-EFA-01-002)
- **Idempotency**: `interpretTransition` reports `lost_lease` when the fenced update matched no row
- **Timeouts**: n/a
- **Retry**: backoff 1 min doubling to 1 h; manual review at 5 attempts; blockers recheck every 6 h
- **Logged**: nothing; `safeFailureCode` carries the stage only
- **Error bodies**: n/a
- **CORS**: n/a
- **`verify_jwt`**: n/a (used by `account-delete-process`, false; `account-delete-request`, true)
- **Rate limit**: n/a

### `_shared/cors.ts` (EFA-01)

- **Caller authentication**: n/a
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: n/a
- **Tables and RPCs**: n/a
- **Outbound hosts, SSRF**: n/a
- **Secrets read**: none
- **Input validation and size**: n/a
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: n/a
- **Error bodies**: `json()` serialises whatever the caller passes
- **CORS**: `Access-Control-Allow-Origin: *`; headers `authorization, x-client-info, apikey, content-type`; methods `GET, POST, OPTIONS`. Bearer tokens, not cookies, so `*` exposes no ambient credential
- **`verify_jwt`**: n/a (imported by 22 of 24 functions)
- **Rate limit**: n/a

### `_shared/rest.ts` (EFA-02)

- **Signature or shared secret, constant-time**: n/a
- **Client per query**: caller for `place_customer_order` and the `orders` re-read; service (secret key on `apikey` only, `rest.ts:173-181`) for `integration_settings`
- **Outbound hosts, SSRF**: `SUPABASE_URL` only; `table` and `fn` are code constants; filter values are encoded by `URLSearchParams` (tested `rest.test.ts:238-255`)
- **Secrets read**: `SUPABASE_SECRET_KEYS`, `SUPABASE_PUBLISHABLE_KEYS` (via `apiKeys.ts`); `integration_settings.secret_config` returned to the importer
- **Timeouts**: none; no `AbortSignal` passed. Back-off capped at 30 s but `Retry-After` uncapped (F-EFA-02-004)
- **Retry**: GET/HEAD/OPTIONS up to 3 retries on transport error or 503/520, 1/2/4 s; abort never retried; POST never retried. Parity with postgrest-js 2.110.0 confirmed
- **CORS**: n/a
- **Importers**: `order-intake/index.ts` only
- **`verify_jwt` (config.toml)**: n/a (importer's: `order-intake` true)
- **How the caller is authenticated**: `callerTarget(auth)` forwards the caller's `Authorization` verbatim (`rest.ts:157-163`); no check of its own
- **Role and AAL check**: none in module; RLS via caller JWT
- **Tables and RPCs touched**: `rpc/<fn>` and `<table>` by parameter; in practice `place_customer_order`, `orders`, `integration_settings`
- **Input validation and size limits**: none; importer passes body fields straight to the RPC
- **Idempotency key**: none in module; POST never retried (`rest.ts:361,379`), so no duplicate `place_customer_order` from the client
- **What is logged**: nothing (zero `console.*`, pinned by `rest.test.ts:534-544`)
- **Error bodies to the caller**: PostgREST error object verbatim, or `<name>: <message>` on transport failure (`rest.ts:373`); `order-intake:316` returns `error.message` to the app. `restProviderConfig` throws the error object; never includes `secret_config`
- **Rate limiting**: none
- **Verified locally**: Vitest 78/78 across the package; `anon` and `authenticated` get `permission denied` on `integration_settings` on a chain clone

### `_shared/supabaseClient.ts` (EFA-02)

- **Signature or shared secret, constant-time**: n/a (constant-time `isServiceCall` lives in `apiKeys.ts:109-133`)
- **Client per query**: `adminClient` service role (bypasses RLS); `userClient` caller
- **Outbound hosts, SSRF**: `SUPABASE_URL` only
- **Secrets read**: `SUPABASE_SECRET_KEYS`, `SUPABASE_PUBLISHABLE_KEYS`
- **Timeouts**: supabase-js defaults (none)
- **Retry**: supabase-js defaults (same policy)
- **CORS**: n/a
- **Importers**: 20 of 24 function directories; not `order-intake`, `account-delete-scheduler` (builds its own client, `handler.ts:9-10`), `payment-return`, `payment-admin-test-return`
- **`verify_jwt` (config.toml)**: n/a
- **How the caller is authenticated**: `userClient` forwards `Authorization`; `withoutOpaqueBearer` strips only `Bearer sb_…` (`apiKeys.ts:141-147`)
- **Role and AAL check**: none in module
- **Tables and RPCs touched**: none directly
- **Input validation and size limits**: n/a
- **Idempotency key**: n/a
- **What is logged**: nothing
- **Error bodies to the caller**: `MISSING_*` constant messages on missing keys
- **Rate limiting**: none
- **Verified locally**: `confirm_order_payment`, `record_lazywait_sync`, `record_order_sync` are `service_role`-only on the chain

### `_shared/secrets.ts` (EFA-02)

- **Signature or shared secret, constant-time**: n/a
- **Client per query**: whatever client is passed; callers pass `adminClient()`
- **Outbound hosts, SSRF**: via client
- **Secrets read**: `integration_settings.secret_config`
- **Timeouts**: via client
- **Retry**: via client
- **CORS**: n/a
- **Importers**: 11 functions plus `paymentSync.ts` and `whatsappSend.ts`
- **`verify_jwt` (config.toml)**: n/a
- **How the caller is authenticated**: n/a
- **Role and AAL check**: none
- **Tables and RPCs touched**: `integration_settings` (select by `provider_type`)
- **Input validation and size limits**: `provider` typed to a union
- **Idempotency key**: n/a
- **What is logged**: nothing (same test)
- **Error bodies to the caller**: throws the supabase-js error
- **Rate limiting**: none
- **Verified locally**: same table check

### `_shared/publicHost.ts` (EFA-02)

- **Signature or shared secret, constant-time**: n/a
- **Client per query**: n/a
- **Outbound hosts, SSRF**: decides SSRF for admin-supplied push endpoints and SMTP hosts: refuses IP literals, private suffixes, malformed names; cannot see DNS
- **Secrets read**: none
- **Timeouts**: n/a
- **Retry**: n/a
- **CORS**: n/a
- **Importers**: `adminPush.ts:12`, `smtpTarget.ts:45`
- **`verify_jwt` (config.toml)**: n/a
- **How the caller is authenticated**: n/a
- **Role and AAL check**: n/a
- **Tables and RPCs touched**: none
- **Input validation and size limits**: hostname length 253, label 63, charset `[a-z0-9-]`, alpha TLD
- **Idempotency key**: n/a
- **What is logged**: nothing
- **Error bodies to the caller**: returns booleans
- **Rate limiting**: none
- **Verified locally**: caller tests `smtpTarget.test.ts:69-78`, `adminPush.test.ts:343-387` cover decimal, hex, short, octal, IPv6, `.local`, `.internal`, sslip

### `_shared/functionRegion.ts` (EFA-02)

- **Signature or shared secret, constant-time**: n/a
- **Client per query**: n/a
- **Outbound hosts, SSRF**: `SUPABASE_URL` plus a constant function name; no caller input
- **Secrets read**: none
- **Timeouts**: callers set their own (`paymentSync.ts` 11 s)
- **Retry**: n/a
- **CORS**: n/a
- **Importers**: `order-intake:366`, `paymentSync.ts:64`, `lazywait-sync:809`
- **`verify_jwt` (config.toml)**: targets `lazywait-sync` (false) and `push-dispatch` (false)
- **How the caller is authenticated**: n/a; receivers check `x-sync-secret` or `isServiceCall`
- **Role and AAL check**: n/a
- **Tables and RPCs touched**: none
- **Input validation and size limits**: n/a
- **Idempotency key**: n/a
- **What is logged**: nothing
- **Error bodies to the caller**: n/a
- **Rate limiting**: none
- **Verified locally**: `functionRegion.test.ts` pins region against the app constant

### `_shared/whatsapp.ts` (EFA-03)

- **Caller authentication**: n/a
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: `timingSafeEqual` (length leak only); `hmacSha256Hex` for the webhook
- **Client per query**: none (pure)
- **Tables and RPCs**: none
- **Outbound hosts, SSRF**: none
- **Secrets read**: pepper passed in
- **Input validation and size**: phone punctuation allow-list, Arabic-Indic and bidi folding, Saudi-only or E.164 shape; provider error text cut to 300
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: nothing
- **Error bodies**: n/a
- **CORS**: n/a
- **`verify_jwt`**: n/a
- **Rate limit**: n/a

### `_shared/whatsappSend.ts` (EFA-03)

- **Caller authentication**: n/a
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: service role passed in
- **Tables and RPCs**: `integration_settings` read and pepper write (F-EFA-03-003), `otp_begin_send`, `record_whatsapp_message`
- **Outbound hosts, SSRF**: `graph.facebook.com` fixed host
- **Secrets read**: `WHATSAPP_OTP_HMAC_SECRET` or `secret_config.otp_hmac_secret`; `access_token`
- **Input validation and size**: config coerced by `num()` (F-EFA-03-004)
- **Idempotency**: n/a
- **Timeouts**: `AbortSignal.timeout(3000)` on fetch and body
- **Retry**: none
- **Logged**: nothing; phone and sanitised response persisted through `record_whatsapp_message` (retention: F-DBM-03-007)
- **Error bodies**: n/a
- **CORS**: n/a
- **`verify_jwt`**: n/a (bundled into five functions)
- **Rate limit**: hourly 5 and daily 10 hard-coded; cooldown from config

### `staff-accounts/guards.ts` (EFA-03)

- **Caller authentication**: n/a
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: none (pure)
- **Tables and RPCs**: none
- **Outbound hosts, SSRF**: none
- **Secrets read**: none
- **Input validation and size**: two-role allow-list; email shape; password at least 12, no maximum; error redaction then 300 characters
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: n/a
- **Error bodies**: redacts `password/secret/token/key` fragments
- **CORS**: n/a
- **`verify_jwt`**: n/a (used by `staff-accounts`, true)
- **Rate limit**: n/a

### `staff-accounts/audit.ts` (EFA-03)

- **Caller authentication**: n/a
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: the caller's service-role `rpc`
- **Tables and RPCs**: `record_admin_action`
- **Outbound hosts, SSRF**: none
- **Secrets read**: none
- **Input validation and size**: no password parameter; RPC refuses credential-like keys
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: n/a
- **Error bodies**: never throws
- **CORS**: n/a
- **`verify_jwt`**: n/a
- **Rate limit**: n/a

### `_shared/lazywait.test.ts` (EFL-01)

- **Caller authentication**: n/a
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: tests `verifyWebhookSignature` against Node `createHmac`: tampered, missing and empty-secret refused. Not tested: multi-candidate bodies, upper-case hex, and `timingSafeEqual` directly (the code lower-cases and compares in constant time over equal lengths, `lazywait.ts:1049-1071`)
- **Client per query**: none; reads `lazywait-sync/index.ts` as text and pins the `payment_records` select shape `.eq('status','paid')`
- **Tables and RPCs**: none touched
- **Outbound hosts, SSRF**: `fetch` stubbed; pins `https` only, the `lazywait.com` suffix allowlist, and refusal of IP literals, localhost, `[::1]` and suffix confusion; no request is made on a config fault. Not tested: the `LAZYWAIT_ALLOWED_HOSTS` extension (F-EFL-01-004) and redirects (unknown)
- **Secrets read**: placeholder token `lw_live_T`, asserted only as the `Authorization` header value
- **Input validation and size**: payload builder refuses unknown order type, missing branch or item mapping, empty cart, a delivery order with no address, and add-ons above the line price; money rounded to 2 dp; no size limits tested
- **Idempotency**: pins `shouldResendCreateOrder` (no resend once a ref exists) and `classifyCreateOrderResult` (only 429 is a safe retry; 0, 5xx and 2xx without a ref are ambiguous)
- **Timeouts**: `lazywaitFetch` default of 15 s is not asserted; the worker's `timeoutMs: 15000` is not pinned
- **Retry**: pins `POS_RETRY_OFFSETS_MIN` 0/1/3/6/9, 5 attempts, 10 min deadline (equal to SQL `pos_next_attempt_at` offsets, measured on a clone); also pins unused helpers (F-EFL-01-002)
- **Logged**: pins that `reqMeta` names no phone field, but the check is vacuous on a rename or a spread (F-EFL-01-001)
- **Error bodies**: config fault throws `LazywaitConfigError` and is never `status: 0`
- **CORS**: n/a
- **Rate limit / note**: `order_payments` attached in one place and `isPaid` set only via `posIsPaidFlag` (source text)
- **`verify_jwt`**: n/a (not deployed)

### `_shared/__fixtures__/lazywait/*.json` (8) (EFL-01)

- **Caller authentication**: n/a
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: n/a
- **Tables and RPCs**: n/a
- **Outbound hosts, SSRF**: n/a
- **Secrets read**: none
- **Input validation and size**: synthetic ids, placeholder names, no phone or address; `items.json` does not match the recorded Production shape (F-EFL-01-005)
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: n/a
- **Error bodies**: n/a
- **CORS**: n/a
- **Rate limit / note**: `create_order_success.json` matches what `extractOrderRef` reads; the vendor's real reply shape is undocumented
- **`verify_jwt`**: n/a

### `_shared/lazywait.ts` (EFL-02)

- **Caller authentication**: none in module
- **Role and AAL**: none in module
- **Signature or shared secret, constant-time**: `verifyWebhookSignature` (`:1062-1071`): HMAC-SHA256 hex over each candidate string, header lower-cased, `timingSafeEqual` XOR loop over equal lengths (length mismatch returns early, leaking only the caller's own length); empty secret or header refused. No timestamp or replay check in the module (webhook's column, EFL-05).
- **Client per query**: none: the module makes no database query. `ORDER_ITEM_SELECT` (`:801-806`) is the column list the worker runs with its service-role client
- **Tables and RPCs**: none directly; reads columns of `order_items`, `products`, `categories`, `product_variants`, `order_item_modifiers`, `modifiers` through the worker's select
- **Outbound hosts, SSRF**: Only `lazywaitFetch` (`:1140-1208`). Host must be https and `lazywait.com` or a subdomain, IP literals refused (`:176-247`); extendable by the `LAZYWAIT_ALLOWED_HOSTS` env, with suffix semantics, so a bare TLD widens it (F-EFL-02-003). Redirects are followed, so only the first hop is constrained (F-EFL-02-004). A query or fragment in the base URL is accepted (F-EFL-02-006)
- **Secrets read**: none read here; `apiToken` (Bearer) and `clientId` (query string) are passed in by callers from `integration_settings.secret_config` / `public_config`
- **Input validation and size**: payload builder blocks unknown order type, delivery without address, missing branch or item mapping, empty cart, add-ons above the line price (`:885-923`); no length bounds on names, notes or address text sent to the POS (bounded upstream, not here); response body read whole with no size cap
- **Idempotency**: none on the wire (Create Order has no idempotency key); `shouldResendCreateOrder` (`:1034-1036`) refuses a resend once a ref is stored; `classifyCreateOrderResult` allows auto-retry only on 429 and treats 0, 5xx and 2xx-without-ref as ambiguous. Non-string `order_ref` coerced (F-EFL-02-005)
- **Timeouts**: `AbortController` timer, default 15 s (`:1168`), cleared in `finally`; covers the body read too
- **Retry**: none inside; fixed schedule `computePosNextAttempt` mirrors SQL; unused backoff and classifier helpers (F-EFL-02-007)
- **Logged**: nothing logged in the module; `error` carries the vendor's `message` or the runtime's exception text back to the caller
- **Error bodies**: vendor `message` or `HTTP <status>`, or `timeout` / exception message on status 0
- **CORS**: n/a
- **Rate limit / note**: none in module. PII sent to the POS: customer name, Saudi phone split into cell and country code, delivery address text, order notes. `is_paid` and `order_payments` are set by the worker (comments here say otherwise, F-EFL-02-001)
- **`verify_jwt`**: n/a (module); importers: `lazywait-sync` false, `lazywait-webhook` false, `lazywait-catalog` true (`supabase/config.toml`)

### `_shared/lazywaitApi.ts` (EFL-03)

- **Caller authentication**: none of its own; would inherit the importing handler's gate
- **Role and AAL**: none
- **Signature or shared secret, constant-time**: none
- **Client per query**: no Supabase client; no database access
- **Tables and RPCs**: none
- **Outbound hosts, SSRF**: the Lazywait base URL only, resolved by `resolveLazywaitBaseUrl` at construction (`:878-879`) and again in `lazywaitFetch`; callers cannot choose the host. Path params are `encodeURIComponent`-encoded, but `.` and `..` move to a parent path (F-EFL-03-007)
- **Secrets read**: the API token, passed in by the caller as `cfg.apiToken`; injected only as the Bearer header by `lazywaitFetch`
- **Input validation and size**: serializers trust their typed input; no size limits; the online-payment serializer omits vendor-required fields (F-EFL-03-003); the gated Create Order block lets extras overwrite money, items and `is_paid` (F-EFL-03-005)
- **Idempotency**: `createOrder` refuses a resend when the caller passes `existingRef` (`:907`); the guard is caller-supplied. No cancelled-order gate and no `order_payments` support, unlike the worker
- **Timeouts**: 15 s default, 12 s on payment and void-all specs
- **Retry**: none in the client; Create Order classified by `classifyCreateOrderResult`
- **Logged**: nothing logged here; `redactLazywait` exists but has no caller and misses address and note fields (F-EFL-03-006)
- **Error bodies**: `error` is the transport error after `redactSecretsInString`
- **CORS**: n/a
- **Rate limit / note**: none; destructive endpoints (`voidAll`, bulk deletes) are exposed as plain methods
- **`verify_jwt`**: n/a: shared module, imported by no function in `supabase/config.toml`

### `_shared/lazywaitApi.test.ts` (EFL-03)

- **Caller authentication**: n/a
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: none
- **Tables and RPCs**: none
- **Outbound hosts, SSRF**: `fetch` stubbed; pins the fail-closed base URL and the `client_id` query and Bearer header
- **Secrets read**: placeholder token only
- **Input validation and size**: pins serializer casing, Create Order parity with `buildCreateOrderPayload` when every confirmed field is supplied, and validator behaviour; endpoint-coverage and secret-scan tests are weak (F-EFL-03-009)
- **Idempotency**: pins the `existingRef` no-resend guard and "2xx without ref is ambiguous"
- **Timeouts**: AbortError mapped to status 0, `timeout`
- **Retry**: n/a
- **Logged**: pins redaction of token shapes, phone, email and card keys
- **Error bodies**: pins Bearer redaction in transport errors
- **CORS**: n/a
- **Rate limit / note**: the totals test title is stale (F-EFL-03-004)
- **`verify_jwt`**: n/a (not deployed)

### `_shared/lazywaitBaseUrlWiring.test.ts` (EFL-03)

- **Caller authentication**: n/a
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: n/a
- **Tables and RPCs**: reads `lazywait-sync`, `lazywait-catalog`, `lazywait-webhook` and `lazywait.ts` as text; pins that the guard precedes `claim_lazywait_sync_batch` and `reap_stale_lazywait_syncs`
- **Outbound hosts, SSRF**: pins no `DEFAULT_BASE_URL` fallback and no `apiv2.lazywait.com` literal in the two handlers; the webhook makes no `lazywaitFetch` call
- **Secrets read**: n/a
- **Input validation and size**: n/a
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: n/a
- **Error bodies**: n/a
- **CORS**: n/a
- **Rate limit / note**: the early-return assertion cannot fail for `lazywait-sync` (F-EFL-03-001)
- **`verify_jwt`**: n/a (not deployed)

### `_shared/syncLog.ts` (EFL-04)

- **Caller authentication**: none in module
- **Role and AAL**: none
- **Signature or shared secret, constant-time**: none
- **Client per query**: none: pure function
- **Tables and RPCs**: none directly; its output is the `status` and `error` of `integration_sync_logs` rows inserted by `lazywait-webhook/index.ts:93-100` with the service-role client. The status set equals `integration_sync_logs_status_check`, read on a clone
- **Outbound hosts, SSRF**: none
- **Secrets read**: none
- **Input validation and size**: error text bounded at 300 UTF-16 units, code first; non-string fields ignored. Not redacted: a Postgres `message` can quote a value, and the staff-read policy (`is_staff()`) exposes the column to all staff. Truncation can leave a lone surrogate (F-EFL-04-004)
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: nothing logged in the module; `whatsapp-webhook/index.ts:76` prints its output to the console
- **Error bodies**: n/a
- **CORS**: n/a
- **Rate limit / note**: none
- **`verify_jwt`**: n/a (module); importers `lazywait-webhook` false, `whatsapp-webhook` false (`supabase/config.toml`, per CIW-01 matrix)

### `_shared/lazywaitCatalog.ts` (EFL-04)

- **Caller authentication**: none in module
- **Role and AAL**: none
- **Signature or shared secret, constant-time**: none
- **Client per query**: none: pure function. Its records are upserted by `lazywait-catalog/index.ts:75-95` into `lazywait_catalog_items` (staff-read policy `is_staff()`, read on a clone)
- **Tables and RPCs**: none directly; consumed by `import_lazywait_catalog()` (`…_import_lazywait_addon_groups.sql`, admin-gated)
- **Outbound hosts, SSRF**: none
- **Secrets read**: none
- **Input validation and size**: defensive key pickers; ids from strings or finite numbers; prices kept as given, never derived, no bound on sign or size (the importer's job); the full raw record is kept. Boolean parsing narrower than the importer's fallback cast (F-EFL-04-001); category envelope ambiguity (F-EFL-04-006)
- **Idempotency**: n/a (upsert on `entity_type, lazywait_id` is the caller's)
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: nothing
- **Error bodies**: n/a
- **CORS**: n/a
- **Rate limit / note**: No personal data: catalog only. Money: `price` read as VAT-exclusive, gross only when sent; the flat-price branch's comment is false (F-EFL-04-002)
- **`verify_jwt`**: n/a (module); importers `lazywait-catalog` true, and `_shared/lazywaitApi.ts` (library, EFL-03)

### `_shared/adminPush.ts` (EFN-01)

- **Caller authentication**: none in module; defines `CallerKind` (`service_role`, `admin`, `scheduler`), which the handler decides
- **Role and AAL**: `scopeFor('admin')` = `self`, others `all`; `mayDrainQueue('admin')` = false. AAL2 is the handler's (`decideAdminAuthorization` plus `is_admin()`)
- **Signature or shared secret, constant-time**: none in module (the scheduler HMAC is verified in Postgres by the handler)
- **Client per query**: none: pure
- **Tables and RPCs**: none directly. `QueuedNotification` mirrors the OUT columns of `claim_admin_push_notifications`; wiring test parses the migration
- **Outbound hosts, SSRF**: `refusePushEndpoint`: https only, no userinfo, no explicit port, lexical public host (no IP literal in any spelling, no `.local`/`.internal`/`.localhost`/`.home.arpa`, real TLD), then dot-boundary suffix allowlist, defaulting to `fcm.googleapis.com`, `jmt17.google.com`, `updates.push.services.mozilla.com`, `web.push.apple.com`, `notify.windows.com`. A blank operator list falls back to the default. No DNS resolution, so the allowlist does the containment. The handler adds `redirect: 'manual'`
- **Secrets read**: none (the VAPID keys are read by the handler from env)
- **Input validation and size**: title/body required and trimmed; ttl must be a finite number (range clamped later in `webPush.ts:397`, 0-86400); UTF-8 size over both languages at a 13-digit `at` against `MAX_PLAINTEXT_BYTES` (3993). Queue rows are NOT measured (F-EFN-01-002). url and tag unvalidated here (sw.js confines url)
- **Idempotency**: n/a (claim token is the handler's)
- **Timeouts**: n/a
- **Retry**: 404/410 = gone (delete); every other non-2xx and status 0 = failed; prune at 20 consecutive
- **Logged**: nothing
- **Error bodies**: refusal reason strings only (`payload is N bytes, over 3993`, `title is required`)
- **CORS**: n/a
- **Rate limit / note**: none. Never touches `push_devices`; the customer channel is separate
- **`verify_jwt`**: n/a (module); importer `admin-push-dispatch` is `verify_jwt = false` (`supabase/config.toml:149-150`)

### `_shared/smtpTarget.ts` (EFN-02)

- **Caller authentication**: none
- **Role and AAL**: none
- **Signature or shared secret, constant-time**: none
- **Client per query**: none: pure
- **Tables and RPCs**: none
- **Outbound hosts, SSRF**: Decides the SMTP target; the host rules are lexical (publicHost.ts)
- **Secrets read**: none
- **Input validation and size**: as above; `Number()` accepts `0x1d1` as 465, which is harmless because the result must be a mail port
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: none
- **Error bodies**: `describeSmtpRefusal` and `classifySmtpFailure`: fixed sentences only
- **CORS**: n/a
- **Rate limit / note**: header names the wrong pin file (F-EFN-02-004)
- **`verify_jwt`**: n/a (module); importers `email-test-config` (true), `operations-alert-dispatch` (EFN-03)

### `_shared/webPush.ts` (EFN-02)

- **Caller authentication**: none
- **Role and AAL**: none
- **Signature or shared secret, constant-time**: VAPID ES256 JWT, `aud` = endpoint origin, `exp` clamped 60 s to 24 h
- **Client per query**: none: Web Crypto only
- **Tables and RPCs**: none
- **Outbound hosts, SSRF**: Builds the request; the URL is the subscription endpoint as given (the caller validates it)
- **Secrets read**: none (keys passed in)
- **Input validation and size**: p256dh 65-byte uncompressed point, auth 16 bytes, salt 16 bytes, plaintext up to 3993 bytes, TTL clamped 0 to 86400
- **Idempotency**: Fresh salt and ephemeral ECDH pair per message
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: none
- **Error bodies**: thrown messages carry lengths only, no key material
- **CORS**: n/a
- **Rate limit / note**: RFC 8291 §5 vector reproduced byte for byte by the suite
- **`verify_jwt`**: n/a (module); importer `admin-push-dispatch`; generator `scripts/generate-vapid-keys.mjs`

### `push-dispatch/broadcastLog.ts` (EFN-03)

- **Caller authentication**: n/a
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: the insert closure the handler passes (service role)
- **Tables and RPCs**: `notification_log` insert: `kind`, counts, `sent_by`, `content` (four strings)
- **Outbound hosts, SSRF**: none
- **Secrets read**: none
- **Input validation and size**: copies exactly four content fields
- **Idempotency**: at most two inserts; second only on `PGRST204`/`42703`
- **Timeouts**: n/a
- **Retry**: none beyond that fallback
- **Logged**: nothing (returns an outcome)
- **Error bodies**: never throws
- **CORS**: n/a
- **`verify_jwt`**: n/a
- **Rate limit**: n/a

### `push-dispatch/expoHeaders.ts` (EFN-03)

- **Caller authentication**: n/a
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: none
- **Tables and RPCs**: none
- **Outbound hosts, SSRF**: none
- **Secrets read**: receives the token value from the caller
- **Input validation and size**: trims; blank means no header
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: nothing
- **Error bodies**: n/a
- **CORS**: n/a
- **`verify_jwt`**: n/a
- **Rate limit**: n/a

### `_shared/__fixtures__/handlerFakes.ts` (EFP-01)

- **Caller authentication**: none; one fake client for caller and service role (F-EFP-01-002)
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: one in-memory `FakeDb` for both
- **Tables and RPCs**: any table a test seeds; RPCs answered by test-supplied functions; select, update, eq, in, order, limit, maybeSingle only
- **Outbound hosts, SSRF**: none (stub `Deno.serve` and `Deno.env`; `fetch` untouched, so the test must replace it)
- **Secrets read**: env map set by `freshDb`
- **Input validation and size**: none; unknown columns silently omitted (F-EFP-01-005)
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: nothing
- **Error bodies**: `rpc ${name} not modelled`
- **CORS**: n/a
- **Rate limit / note**: used by the push-dispatch and lazywait-sync cancelled-order and `order_payments` tests; `update().select()` returns null (F-EFP-01-005)
- **`verify_jwt`**: n/a (not deployed)

### `_shared/__fixtures__/paymentFakes.ts` (EFP-01)

- **Caller authentication**: none (F-EFP-01-002)
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: one in-memory `FakePaymentDb` for both
- **Tables and RPCs**: `checkout_sessions`, `orders`, `payment_records`, `integration_sync_logs`, `integration_settings`, `order_refunds`; RPCs `begin_payment_attempt`, `begin_session_attempt`, `finalize_checkout_session`, `confirm_order_payment`, `claim_order_refund`, `finalize_order_refund`
- **Outbound hosts, SSRF**: `FakeMoyasar.fetch` accepts only `api.moyasar.com`, throws for any other host
- **Secrets read**: placeholder keys `sk_live_fixture`, `whsec_live_fixture` and test twins
- **Input validation and size**: `payment_records` columns, status, mode and owner CHECKs and three unique indexes modelled; amount CHECK and 50-per-line cap not (F-EFP-01-003)
- **Idempotency**: `(provider, provider_ref)` unique and one-initiated-attempt indexes modelled
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: nothing
- **Error bodies**: `PgError` codes; not-found uses `P0002` where SQL gives `P0001` (F-EFP-01-003)
- **CORS**: n/a
- **Rate limit / note**: refund RPCs lack the 20261016120000 back-off and cap (F-EFP-01-001); Moyasar refund accepts any status and amount (F-EFP-01-004)
- **`verify_jwt`**: n/a

### `_shared/__fixtures__/paymentRuntime.ts` (EFP-01)

- **Caller authentication**: fixed `Bearer customer-jwt`, never checked
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: webhook helper sends `secret_token: 'whsec_live_fixture'`; refund helper sends `x-refund-secret`
- **Client per query**: `userClient` and `adminClient` both mocked to the same fake by each test file
- **Tables and RPCs**: loads `payment-initiate`, `payment-verify`, `payment-webhook`, `payment-refund`
- **Outbound hosts, SSRF**: sets global `fetch` to `FakeMoyasar.fetch`
- **Secrets read**: `SUPABASE_URL` fixed to `https://project.example`; others via `setEnv`
- **Input validation and size**: n/a
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: nothing
- **Error bodies**: n/a
- **CORS**: n/a
- **Rate limit / note**: repeated `refundRun` calls see no back-off (F-EFP-01-001)
- **`verify_jwt`**: n/a

### `_shared/moyasar.ts` via `moyasar.test.ts` (EFP-02)

- **Caller authentication**: webhook `secret_token` in body: `verifyWebhookSecretToken` refuses wrong, blank, missing and unconfigured (`:507-525`); `matchesAnyWebhookSecret` over the three Moyasar slots only, not other gateways' keys (`:594-614`)
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: bearer token, no HMAC; `timingSafeEqual` correctness tested (`:92-99`), constant time not testable (M17)
- **Client per query**: none (pure)
- **Tables and RPCs**: none; `NOT_A_DUPLICATE_FILTER` string pinned (`:852-854`)
- **Outbound hosts, SSRF**: `customerCheckoutUrl` allowlist: https on `moyasar.com` or a subdomain, http upgraded, look-alikes, credentials, ports, other schemes refused (`:254-292`)
- **Secrets read**: resolution of `moyasar_{test,live}_secret_key` and webhook slots from `secret_config`; Tap-shaped names ignored (`:917-940`); live and test never cross (`:137-148`)
- **Input validation and size**: amounts in minor units, float-safe, junk to 0 (`:17-76`); invoice minimum 100 minor units (`:304-320`); expiry clamped 5-60 min and never past the attempt (`:176-180`, `:294-348`); webhook verification row bounded to 64 and 16 chars (`:630-637`); error text clamped to 200 (`:705-709`)
- **Idempotency**: binding on stored `invoice_id`, amount, currency, mode (`:752-812`); preferred payment over a duplicate (`:836-843`); `isGenuineConfirmation` (`:855-862`)
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: sanitiser drops BIN, token, name, payer IP, gateway id (`:640-689`); verification code kept out of `request` (`:616-628`)
- **Error bodies**: message keys limited to ones in app strings, both languages (`:466-505`)
- **CORS**: n/a
- **`verify_jwt`**: n/a (library)
- **Rate limit**: n/a

### `_shared/moyasar.ts` (EFP-03)

- **Caller authentication**: none here. Webhook bearer `secret_token` in the body: `verifyWebhookSecretToken` (`:647-653`) refuses a blank configured value or a missing token. `matchesAnyWebhookSecret` (`:738-744`) checks the 3 Moyasar slots, for verification events only
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: bearer secret, no HMAC (`:624-646`). `timingSafeEqual` XORs every character and returns early only on a length mismatch (`:159-164`)
- **Client per query**: none
- **Tables and RPCs**: none directly. Names the PostgREST filter `NOT_A_DUPLICATE_FILTER` (`:1041`) and the P0001 message of `confirm_order_payment` (`:1024-1031`)
- **Outbound hosts, SSRF**: `MOYASAR_API_BASE = https://api.moyasar.com/v1` is a constant (`:39`). The hosted URL handed to the app is allowlisted to https on `moyasar.com` or a subdomain, with no credentials and no port (`customerCheckoutUrl`, `:373-386`)
- **Secrets read**: `moyasar_{test,live}_secret_key` and three webhook-secret slots from `secret_config`. Namespaced, so Tap's old keys are never read (`:227-257`). Refusals still return the key (F-EFP-03-002)
- **Input validation and size**: minor units through `toMinorUnits`. Non-finite or negative input gives 0, and 0 never matches (`:89-112`). 1.00 SAR floor (`:124-133`). Expiry clamped to 5-60 min and to the attempt minus 60 s; under 2 min left gives none (`:389-441`). Error text clamped to 200 characters, type to 60 (`:834-851`). Verification row clamped to 64/16 (`:756-757`)
- **Idempotency**: binding on the stored `invoice_id`, amount, currency and optional live flag (`:941-961`). The payment that already owns the attempt is preferred over a duplicate (`:977-997`). `isGenuineConfirmation` (`:1052-1059`)
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: nothing logged here. Sanitisers keep the last four digits only, drop the BIN, name, token and IP (`:773-825`)
- **Error bodies**: message keys limited to `payUnknown`/`payExpired`/`payCancelled`/`payDeclined`/`payPending`/`paySuccess`, all present in `apps/mobile/src/i18n/strings.ts:214-220`, `:600-606`
- **CORS**: n/a
- **`verify_jwt`**: n/a (library). Importers: payment-initiate `true`, payment-verify `true`, payment-test-config `true`, payment-webhook `false`, payment-refund `false` (`supabase/config.toml:22-112`)
- **Rate limit**: n/a

### `_shared/moyasarHttp.ts` (EFP-04)

- **Caller authentication**: none; transport only
- **Role and AAL**: none
- **Signature or shared secret, constant-time**: none
- **Client per query**: none
- **Tables and RPCs**: none
- **Outbound hosts, SSRF**: `fetch(input)` to whatever URL the caller passes; every caller passes `https://api.moyasar.com/v1/...`; optional proxy from `MOYASAR_PROXY_URL` (http or https, F-EFP-04-004)
- **Secrets read**: `MOYASAR_PROXY_URL` via `Deno.env`
- **Input validation and size**: proxy URL must parse as http(s) with a host, credentials percent-decoded; nothing on the request
- **Idempotency**: none
- **Timeouts**: none of its own; callers pass `AbortSignal.timeout`
- **Retry**: none
- **Logged**: `moyasar_request_refused` with reason, `via_proxy`, endpoint name; never the URL or credentials
- **Error bodies**: throws `MoyasarProxyError` with fixed text; proxied fetch errors redacted
- **CORS**: n/a
- **Rate limit / note**: proxy client cached per secret value, old one not closed (F-EFP-04-004)
- **Bundled into (`verify_jwt`)**: every function that calls Moyasar: payment-initiate (true), payment-verify (true), payment-webhook (false), payment-refund (false), payment-test-config (true)

### `_shared/moyasarRefund.ts` (EFP-04)

- **Caller authentication**: n/a (pure)
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: n/a
- **Tables and RPCs**: none directly; its verdicts drive `finalize_order_refund` in the caller
- **Outbound hosts, SSRF**: builds `/payments/{id}` and `/payments/{id}/refund` under `MOYASAR_API_BASE`, id escaped
- **Secrets read**: none
- **Input validation and size**: amount must be finite, positive and at least one minor unit; payment id non-empty
- **Idempotency**: none at Moyasar (none exists); reconcile before any POST when `attempt_count > 1`; a body without payment fields still permits a POST (F-EFP-04-002)
- **Timeouts**: n/a
- **Retry**: 429, 5xx, network, Allowed-IPs 401 stay pending; other 4xx are definitive failures
- **Logged**: nothing
- **Error bodies**: `errorSafe` from documented error fields only, 200 characters
- **CORS**: n/a
- **Rate limit / note**: partial-refund branch unreachable with one full refund per order (F-EFP-04-005)
- **Bundled into (`verify_jwt`)**: payment-refund (false)

### `_shared/moyasarVerify.ts` (EFP-04)

- **Caller authentication**: none of its own; takes the caller's service-role client and an attempt row the caller selected
- **Role and AAL**: none (callers gate)
- **Signature or shared secret, constant-time**: none
- **Client per query**: service role (`admin`) for every read and write
- **Tables and RPCs**: `payment_records` (update, insert, select), `integration_sync_logs` (insert); RPCs `finalize_checkout_session`, `confirm_order_payment`; kicks `lazywait-sync` through `paymentSync.ts`
- **Outbound hosts, SSRF**: `api.moyasar.com` only (GET invoice, GET payment, PUT invoice cancel, GET invoice list); ids and reference escaped; no POS host
- **Secrets read**: none directly; secret key passed in by the caller
- **Input validation and size**: binding on invoice id, amount in minor units, currency, optional live flag; mode via the attempt's stored mode; TEST attempts refused unless `PAYMENT_ALLOW_TEST_CHECKOUT` is exactly `true`
- **Idempotency**: `(provider, provider_ref)` unique index, stamp then read-back, order lock in `confirm_order_payment`, session lock in `finalize_checkout_session`; duplicates recorded once
- **Timeouts**: 12 s per Moyasar request; lazywait kick 11 s, after the response
- **Retry**: stamp and read-back failures return pending (webhook 503); RPC errors return terminal failed (F-EFP-04-001)
- **Logged**: attempt id (36 chars), payment id in sync logs (64 chars), error names only; no card data beyond last four
- **Error bodies**: `ConfirmResult` with coarse outcome and reason; no provider payload
- **CORS**: n/a
- **Rate limit / note**: invoice lookup treats unreadable 200s as no invoice (F-EFP-04-003)
- **Bundled into (`verify_jwt`)**: payment-verify (true), payment-webhook (false), payment-test-config (true)

### `moyasarHttp.test.ts`, `moyasarRefund.test.ts`, `paymentAfterResponse.test.ts` (EFP-04)

- **Caller authentication**: n/a
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: n/a
- **Tables and RPCs**: n/a
- **Outbound hosts, SSRF**: stubbed `fetch` only
- **Secrets read**: stubbed env
- **Input validation and size**: n/a
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: console spied
- **Error bodies**: n/a
- **CORS**: n/a
- **Rate limit / note**: 55 tests, all pass locally
- **Bundled into (`verify_jwt`)**: not deployed

### `_shared/paymentSync.ts` (EFP-05)

- **Caller authentication**: none here. Sends `x-sync-secret` to `lazywait-sync`, which checks it there
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: sends the shared secret `sync_trigger_secret` as `x-sync-secret` (`:66`). The comparison happens in lazywait-sync, not here
- **Client per query**: the `admin` client passed in by the caller (service role) for the one read
- **Tables and RPCs**: `integration_settings` read via `getProviderConfig(admin, 'lazywait')` (`:59`, `secrets.ts:24-28`)
- **Outbound hosts, SSRF**: one POST to `${SUPABASE_URL}/functions/v1/lazywait-sync?forceFunctionRegion=eu-central-1` (`:64`, `functionRegion.ts:20-21`). The URL comes from the environment and a constant, so a caller cannot influence it: no SSRF. No POS host is contacted directly
- **Secrets read**: `integration_settings.secret_config.sync_trigger_secret`, env `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS` via `publishableKey()` (`:60-62`)
- **Input validation and size**: fixed body `{limit:5}`, no caller input
- **Idempotency**: none needed: the kick is idempotent at lazywait-sync, which claims orders
- **Timeouts**: `AbortSignal.timeout(11_000)` (`:68`)
- **Retry**: none. The once-a-minute cron is the retry (`:31-32`)
- **Logged**: nothing. The response and every error are discarded (F-EFP-05-004)
- **Error bodies**: none. It never throws (`:71`)
- **CORS**: n/a
- **`verify_jwt`**: n/a (library). Only importer is `_shared/moyasarVerify.ts:49`, reached from payment-webhook (`false`), payment-verify (`true`) and payment-test-config (`true`) per `supabase/config.toml`
- **Rate limit**: n/a

### `_shared/paymentTestCheckout.ts` (EFP-05)

- **Caller authentication**: none. Reads no caller identity at all (F-EFP-05-001)
- **Role and AAL**: none. The switch is global, with no role, account or AAL bound (F-EFP-05-001)
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: none
- **Tables and RPCs**: none
- **Outbound hosts, SSRF**: none
- **Secrets read**: env `PAYMENT_ALLOW_TEST_CHECKOUT`. Only the exact string `true` turns it on, and it fails closed (`:23-29`)
- **Input validation and size**: exact-string compare
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: `{"event":"payment_test_mode_allowed", fn, flow?, attempt}` through `console.warn` (`:32-34`). Callers pass no personal data
- **Error bodies**: none
- **CORS**: n/a
- **`verify_jwt`**: n/a (library). Importers: payment-initiate (`true`) and `_shared/moyasarVerify.ts`, which reaches payment-webhook, payment-verify and payment-test-config
- **Rate limit**: n/a

### `_shared/posPaidFlag.ts` (library, importer `lazywait-sync`, `verify_jwt = false`) (EFP-06)

- **Caller authentication**: n/a here; the worker's own gate applies
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: none (pure). The caller reads `payment_records` (status `paid`, latest `confirmed_at`) with the service-role client (`lazywait-sync/index.ts:240-243`)
- **Tables and RPCs**: none directly
- **Outbound hosts, SSRF**: none directly; its output goes in the Create Order body to Lazywait (`lazywait-sync/index.ts:537-546`)
- **Secrets read**: none
- **Input validation and size**: `posCardType` regex `^[A-Z][A-Z0-9_]{1,19}$` else `CARD`; `maskedCardNumber` exactly four digits else `****`; amount finite and positive else no line; `posWarnings` at most 5 entries, 20 array items, 30 keys of 60 chars, strings 300 chars, depth 4, 1 000 chars total, masks 12+ digit runs only (F-EFP-06-002)
- **Idempotency**: n/a; the caller retries once without `order_payments` on a 400 only
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: `posWarnings` output is logged in the sync log's response; `Approval_No`/`transaction_uuid` carry the Moyasar payment id; card number masked to last four
- **Error bodies**: `posWarnings` never throws, returns `unserializable_warnings`
- **CORS**: n/a
- **`verify_jwt`**: n/a
- **Rate limit**: n/a

### `payment-return/returnLink.ts` (module) (EFP-07)

- **Caller authentication**: n/a
- **Role and AAL**: n/a
- **Signature or shared secret, constant-time**: n/a
- **Client per query**: n/a
- **Tables and RPCs**: n/a
- **Outbound hosts, SSRF**: n/a
- **Secrets read**: n/a
- **Input validation and size**: UUID regex, anchored, case-insensitive
- **Idempotency**: n/a
- **Timeouts**: n/a
- **Retry**: n/a
- **Logged**: n/a
- **Error bodies**: n/a
- **CORS**: n/a
- **Rate limit / note**: escaping covers `& " < >`; single quote not needed, the value is UUID-shaped
- **`verify_jwt`**: n/a

## 9. Package prose kept as written

The package notes also carry introductory text, test-file tables and findings cross-references that the tables above do not hold. They are in `notes/edge-function-matrix/` unchanged; the document-claim notes below are the three that check what documents say about functions.

<!-- source: notes/edge-function-matrix/DOC-04.md -->

### Edge Function rows from docs/DEPLOY.md section 12, checked against supabase/config.toml

| Function                  | verify_jwt per document | verify_jwt in config.toml | Caller per document                     | Source check                                           |
| ------------------------- | ----------------------- | ------------------------- | --------------------------------------- | ------------------------------------------------------ |
| payment-initiate          | true                    | true (line 23)            | signed-in customer                      | not read here                                          |
| payment-verify            | true                    | true (line 94)            | signed-in customer                      | not read here                                          |
| payment-webhook           | false                   | false (line 30)           | webhook secret token                    | not read here                                          |
| payment-return            | false                   | false (line 100)          | browser return                          | not read here                                          |
| payment-refund            | false                   | false (line 107)          | refund_trigger_secret from the cron job | payment-refund/index.ts:66 reads refund_trigger_secret |
| payment-test-config       | true                    | true (line 112)           | admin at AAL2                           | payment-test-config/index.ts:71 calls the is_admin RPC |
| payment-admin-test-return | false                   | false (line 118)          | browser return                          | not read here                                          |

<!-- source: notes/edge-function-matrix/DOC-14.md -->

### Edge functions named by DOC-14 (`docs/PAYMENTS.md`)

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

<!-- source: notes/edge-function-matrix/DOC-21.md -->

### DOC-21: ownership-rule coverage of Edge Function directories

Method: the checker's `globToRegExp` (copied from
`scripts/docs-check-ownership.mjs`) applied to `git ls-files supabase/functions`
in each tree; a file is covered if any rule's source glob matches it. Positive
control: 28 of the 83 files under `_shared` match, for example `moyasar.ts` and
`webPush.ts`, so the matcher works. Counts are files covered / files in the
directory (tests included).

Pinned tree (fe53628): every function directory is fully covered except
`staff-accounts` (0/5) and `_shared` (28/83). Covered directories: account-delete-process 1/1,
account-delete-request 1/1, account-delete-scheduler 3/3, admin-push-dispatch 1/1,
auth-send-sms-whatsapp 1/1, email-test-config 1/1, lazywait-catalog 1/1,
lazywait-sync 1/1, lazywait-webhook 1/1, operations-alert-dispatch 1/1,
order-intake 1/1, payment-admin-test-return 1/1, payment-initiate 1/1,
payment-refund 1/1, payment-return 3/3, payment-test-config 1/1,
payment-verify 1/1, payment-webhook 1/1, push-dispatch 5/5,
whatsapp-send-otp 1/1, whatsapp-test-config 1/1, whatsapp-verify-otp 1/1,
whatsapp-webhook 1/1.

Uncovered non-test, non-fixture `_shared` modules, pinned tree: `adminAuth.ts`,
`apiKeys.ts`, `cors.ts`, `functionRegion.ts`, `paymentTestCheckout.ts`,
`posPaidFlag.ts`, `secrets.ts`, `supabaseClient.ts`, `syncLog.ts`.
Current tree (50a2241): the same list without `paymentTestCheckout.ts`, and
`staff-accounts` is covered by the added rule.

Not a coverage gap: `supabase/functions/tap-*/**` matches no file in either tree,
by design (the rule keeps it as a tripwire; a synthetic `tap-charge/index.ts`
path matches the glob).

Findings from this matrix: F-DOC-21-002 (fixed), F-DOC-21-003 (open).

<!-- source: notes/edge-function-matrix/CIW-01.md -->

### Edge Function deploy flags, from CIW-01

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
