# Dynamic check: Edge Functions (deno check and deno test)

Package: deno. Plan: PLAN.md 7.1 item 3. Code under test: detached worktree at commit 6220ee3
(default-branch tip), worktree `scratchpad/wt/dyn-deno`. Full log: `deno.log`.

## Environment

`deno` was not installed. The workflow pins `deno-version: "2.9.4"`
(`.github/workflows/production-gates.yml:110`). Installed the same version from the npm registry
into a scratch directory (not in the repository): `npm install deno@2.9.4 --no-audit --no-fund`
in `scratchpad/denoinst`. `deno --version` printed `deno 2.9.4 (stable, release, x86_64-unknown-linux-gnu)`,
v8 15.0.245.2-rusty, typescript 6.0.3. Environment difference from CI: none known (same Deno version,
Linux x86_64). Remote imports resolved through the proxy.

## Commands

All run with working directory = the worktree root (`scratchpad/wt/dyn-deno`), `PATH` extended with
`scratchpad/denoinst/node_modules/.bin`.

### 1. Typecheck (workflow line 113)

- Command: `deno check --no-lock --node-modules-dir=none supabase/functions/*/index.ts`
- Exit code: 0
- Duration: 7 s (includes first-time remote module download)
- Result: 24 entrypoints checked, no diagnostics.

Last lines of output (all 24 lines):

```
Check supabase/functions/account-delete-process/index.ts
Check supabase/functions/account-delete-request/index.ts
Check supabase/functions/account-delete-scheduler/index.ts
Check supabase/functions/admin-push-dispatch/index.ts
Check supabase/functions/auth-send-sms-whatsapp/index.ts
Check supabase/functions/email-test-config/index.ts
Check supabase/functions/lazywait-catalog/index.ts
Check supabase/functions/lazywait-sync/index.ts
Check supabase/functions/lazywait-webhook/index.ts
Check supabase/functions/operations-alert-dispatch/index.ts
Check supabase/functions/order-intake/index.ts
Check supabase/functions/payment-admin-test-return/index.ts
Check supabase/functions/payment-initiate/index.ts
Check supabase/functions/payment-refund/index.ts
Check supabase/functions/payment-return/index.ts
Check supabase/functions/payment-test-config/index.ts
Check supabase/functions/payment-verify/index.ts
Check supabase/functions/payment-webhook/index.ts
Check supabase/functions/push-dispatch/index.ts
Check supabase/functions/staff-accounts/index.ts
Check supabase/functions/whatsapp-send-otp/index.ts
Check supabase/functions/whatsapp-test-config/index.ts
Check supabase/functions/whatsapp-verify-otp/index.ts
Check supabase/functions/whatsapp-webhook/index.ts
```

### 2. Handler tests (workflow line 121)

- Command: `deno test --no-lock --node-modules-dir=none --allow-env supabase/functions/*/*_test.ts`
- Exit code: 0
- Duration: 1 s (cache warm)
- Result: the glob matches exactly ONE file, `supabase/functions/account-delete-scheduler/handler_test.ts`.
  10 passed, 0 failed.

```
running 10 tests from ./supabase/functions/account-delete-scheduler/handler_test.ts
OPTIONS answers the CORS preflight and calls nothing ... ok
any method but POST is 405 and calls nothing ... ok
missing SUPABASE_URL or secret key is 503 before anything is read or sent ... ok
no x-process-secret is 403 without asking the database ... ok
a secret the RPC refuses is 403, and the processor is never called ... ok
an RPC error is 403, not a forward ... ok
an RPC answer that is truthy but not `true` is still 403 ... ok
an accepted secret forwards to the processor with the secret key, and relays its answer ... ok
neither request carries the secret key as a bearer ... ok
an unreachable processor is 502 ... ok
ok | 10 passed | 0 failed (30ms)
```

### 3. Supplementary reachability check (not a CI command)

- Command: `deno info --json --no-lock --node-modules-dir=none <each index.ts>`, union of `file://`
  modules, compared with `git ls-files 'supabase/functions/**/*.ts'` minus test and fixture files.
- Exit code: 0. Duration: under 20 s.
- Result: 55 modules reachable from the 24 entrypoints. One non-test source module is reachable from
  none: `supabase/functions/_shared/lazywaitApi.ts`. Run directly,
  `deno check --no-lock --node-modules-dir=none supabase/functions/_shared/lazywaitApi.ts` exits 0.

## Matrix: coverage, verify_jwt, caller check, handler test

Sources: workflow `production-gates.yml:113` and `:121`; `supabase/config.toml` `[functions.<name>]`
blocks (24 blocks, set-equal to the 24 directories under `supabase/functions` apart from `_shared`
and `README.md`; no function relies on a default); each `index.ts`.

"deno check": every directory has an `index.ts`, so every one is matched by the `*/index.ts` glob
(24 Check lines above). "Handler test" says what executes the real handler: `Deno` = the workflow's
`deno test` step; `Vitest` = a `*.test.ts` under `supabase/functions` that imports the handler (via
`loadHandler`, `_shared/__fixtures__/paymentRuntime.ts`, or `import('../<fn>/index.ts')`), run by the
root Vitest config (`include: supabase/functions/**/*.test.ts`), not by the Deno step; `none` = no test
imports and runs the handler (tests that only `readFileSync` the source, or test an extracted helper,
do not count).

| Function                  | deno check | verify_jwt | Caller check in the code                                                                                                 | Config and code agree | Handler executed by a test                |
| ------------------------- | ---------- | ---------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------- | ----------------------------------------- |
| account-delete-process    | yes        | false      | `isServiceCall(req)` or `x-process-secret` verified by RPC (index.ts:43-52, 199)                                         | yes                   | none                                      |
| account-delete-request    | yes        | true       | `Authorization` header, `auth.getUser()` (index.ts:72-76)                                                                | yes                   | none                                      |
| account-delete-scheduler  | yes        | false      | `x-process-secret` verified by RPC (handler.ts:33-44)                                                                    | yes                   | Deno (10 tests)                           |
| admin-push-dispatch       | yes        | false      | service call, else `getUser` + `is_admin` + `decideAdminAuthorization` (index.ts:163-179); HMAC path for the queue drain | yes                   | none                                      |
| auth-send-sms-whatsapp    | yes        | false      | Standard Webhooks signature `verifyStandardWebhook` (index.ts:51-57)                                                     | yes                   | none                                      |
| email-test-config         | yes        | true       | `getUser` + `is_admin` + `decideAdminAuthorization` (index.ts:43-52)                                                     | yes                   | none                                      |
| lazywait-catalog          | yes        | true       | `Authorization` header, `is_admin` RPC (index.ts:34-39)                                                                  | yes                   | none                                      |
| lazywait-sync             | yes        | false      | `x-sync-secret` timing-safe compare, fail closed (index.ts:44-57)                                                        | yes                   | Vitest                                    |
| lazywait-webhook          | yes        | false      | HMAC `x-lazywait-signature` (index.ts:49-63)                                                                             | yes                   | none                                      |
| operations-alert-dispatch | yes        | false      | scheduler HMAC, service call, or `getUser` + `is_admin` (index.ts:134-166)                                               | yes                   | none                                      |
| order-intake              | yes        | true       | `Authorization` header presence; identity forwarded to PostgREST as the caller, so RLS applies (index.ts:211-212, 230)   | yes                   | none                                      |
| payment-admin-test-return | yes        | false      | none (public informational page, marks nothing paid)                                                                     | yes (by design)       | none                                      |
| payment-initiate          | yes        | true       | `Authorization` header (index.ts:46-47)                                                                                  | yes                   | Vitest                                    |
| payment-refund            | yes        | false      | `x-refund-secret` timing-safe, fail closed (index.ts:66-69)                                                              | yes                   | Vitest                                    |
| payment-return            | yes        | false      | none (public return page, escapes the link)                                                                              | yes (by design)       | none (only helper `returnLink.ts` tested) |
| payment-test-config       | yes        | true       | `getUser` + `is_admin` + `decideAdminAuthorization` (index.ts:68-72)                                                     | yes                   | none                                      |
| payment-verify            | yes        | true       | `Authorization` header, order read through the caller's RLS (index.ts:37-38)                                             | yes                   | Vitest                                    |
| payment-webhook           | yes        | false      | body `secret_token` matched against stored webhook secret (index.ts:141-142)                                             | yes                   | Vitest                                    |
| push-dispatch             | yes        | false      | service call, else `getUser` + `is_admin` + `decideAdminAuthorization` (index.ts:346-360, 393, 624)                      | yes                   | Vitest                                    |
| staff-accounts            | yes        | true       | `getUser` + `is_admin` + `decideAdminAuthorization` (index.ts:65-90); only helpers `audit.ts`, `guards.ts` tested        | yes                   | none                                      |
| whatsapp-send-otp         | yes        | true       | `Authorization`, `auth.getUser()` bound to user.phone (index.ts:24-26)                                                   | yes                   | none                                      |
| whatsapp-test-config      | yes        | true       | `getUser` + `is_admin` + `decideAdminAuthorization` (index.ts:24-33)                                                     | yes                   | none                                      |
| whatsapp-verify-otp       | yes        | true       | `Authorization`, `auth.getUser()` (index.ts:16-18)                                                                       | yes                   | none                                      |
| whatsapp-webhook          | yes        | false      | GET: `hub.verify_token`; POST: `x-hub-signature-256` HMAC (index.ts:24-47)                                               | yes                   | none                                      |

Counts: 24 functions, 24 covered by the check glob; verify_jwt true: 12, false: 12; no
config/code disagreement found. Handler executed: Deno 1 (account-delete-scheduler), Vitest 6
(lazywait-sync, push-dispatch, payment-initiate, payment-verify, payment-refund, payment-webhook),
none 17.

Functions with no test that executes the handler (17): account-delete-process,
account-delete-request, admin-push-dispatch, auth-send-sms-whatsapp, email-test-config,
lazywait-catalog, lazywait-webhook, operations-alert-dispatch, order-intake,
payment-admin-test-return, payment-return, payment-test-config, staff-accounts, whatsapp-send-otp,
whatsapp-test-config, whatsapp-verify-otp, whatsapp-webhook. Six of these have verify_jwt = false and
so rely only on their own check: account-delete-process, admin-push-dispatch, auth-send-sms-whatsapp,
lazywait-webhook, operations-alert-dispatch, whatsapp-webhook. Source-reading wiring tests exist for
most of them under `_shared/*Wiring.test.ts` (for example `adminAuthWiring`, `adminPushWiring`,
`alertDispatchWiring`, `webhookReliabilityWiring`, `whatsappLoginSendWiring`) and are not counted as
handler execution. `whatsapp-send-otp` and `whatsapp-verify-otp` are referenced by no test file at all.

Cross-check: the set of 24 names equals the set of `[functions.*]` blocks (`diff` empty), and the
directory listing was compared with the earlier notes under `results/notes/edge-function-matrix`
(no function in the notes is absent from the table).

## Not run

Vitest suites under `supabase/functions` were not run here (outside this task's commands; item 1 of
PLAN.md 7.1 covers `npm test`). The "Vitest" column rests on reading the test imports, not on a run.
