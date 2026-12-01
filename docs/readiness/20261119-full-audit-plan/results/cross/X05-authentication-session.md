# X05

Cross-cutting audit: authentication and session. Read-only. Code read at the default-branch tip `fd97108` (working copy `auditcur`). Nothing live was read, written or called. No migration was applied and no function was run; every statement about hosted Supabase Auth settings is marked unknown unless the repository itself fixes it.

Migration versions are written `YYYYMMDD_hhmmss_name` with an underscore, because results may not contain a run of nine or more digits.

## Scope and method

What was read, end to end: `supabase/config.toml`; the five OTP and login functions (`auth-send-sms-whatsapp`, `whatsapp-send-otp`, `whatsapp-verify-otp`, `whatsapp-test-config`, `account-delete-request`) and their shared modules (`_shared/authHook.ts`, `whatsapp.ts`, `whatsappSend.ts`, `apiKeys.ts`, `supabaseClient.ts`, `adminAuth.ts`, `secrets.ts`, `cors.ts`); `staff-accounts` (index and guards); the auth gate of every other function (grep for the gate plus a read of each gate); the SQL: `20260710_140000_whatsapp_otp`, `20260710_150000_whatsapp_login`, `20260831_130000_otp_login_rate_limit`, `20260810_142000_staff_mfa_aal2`, `20260810_140000_staff_role_administration`, `20260820_100500_ops_branch_scoping`, `20260707_120100_profiles`, `20261005_120000_server_input_bounds` (the `handle_new_user` and phone gate parts), `20260715_120000_account_deletion` and `20260715_130000_account_deletion_lock`; the customer app auth (`apps/mobile/src/services/api.ts`, `store/AuthProvider.tsx`, `lib/supabase.ts`, `lib/secureSessionStorage.ts`, `lib/chunkedSecureStorage.ts`, `features/auth/PhoneOtpLogin.tsx`, `app.json`); the console auth (`src/lib/supabase.ts`, `src/lib/api.ts` auth block, `src/components/AuthScreen.tsx`, `StaffMfaGate.tsx`, `AccessNotices.tsx`, `AppContext.tsx` auth wiring, `StaffAccountsSection.tsx`); `vercel.json`; `docs/WHATSAPP_LOGIN.md`, `docs/SECURITY_REVIEW.md` (S-3 and the risk list) and the test-OTP passages of `docs/GO_LIVE_READINESS.md`.

What was enumerated: every route to a session (table 1), every limiter and its key (table 2), the properties of each OTP (table 3), every account-existence signal (table 4), session lifetime, refresh, sign-out and revocation (table 5), client storage (table 6), the role and AAL predicates (table 7), all 24 functions with their `verify_jwt` setting and the substitute gate (table 8), every place a function could trust a client-supplied identity (table 9), API-key handling (table 10) and the shared-origin session (table 11).

Prior findings were checked rather than repeated. Where an earlier finding already states a defect, this file cites it by id in table 12 and writes a new finding only for what it did not cover. The earlier findings were not taken as proof; each one cited was re-read against the code.

Independence: no comment, header, test name or document was taken as evidence of behaviour. Claims about GoTrue (the hosted Auth service) come from outside the repository and are labelled "not verified here".

## Table 1. Every route to a session

| # | Route | Who | Where it is decided | Result |
| --- | --- | --- | --- | --- |
| S1 | Customer phone OTP: `signInWithOtp({ phone })` then `verifyOtp({ phone, token, type: 'sms' })` | Customer, mobile and the `/app` web export | GoTrue generates and checks the code; our Send SMS hook only delivers it (`auth-send-sms-whatsapp/index.ts`) | A real session, AAL1, role `customer` by default. A first-time number creates the user (`shouldCreateUser` is left at its default, `apps/mobile/src/services/api.ts:82`) |
| S2 | Staff email and password: `signInWithPassword` | Admin, accountant, branch staff, call centre | GoTrue, in `src/lib/api.ts:360`; the form is `AuthScreen.tsx` | Session at AAL1. Admin and accountant must then pass `StaffMfaGate` to reach AAL2; branch and call-centre roles are deliberately outside MFA (`20260820_100500_ops_branch_scoping.sql:14-26`) |
| S3 | TOTP enrolment and challenge: `mfa.enroll`, `mfa.challenge`, `mfa.verify` | Admin, accountant | `StaffMfaGate.tsx:153-197`; GoTrue upgrades the session to `aal2` | The only way to AAL2. The gate is the explanation, not the boundary: RLS and `is_admin()` read the claim server-side |
| S4 | Account provisioning by an admin: `staff-accounts` `create` | Admin at AAL2 | `staff-accounts/index.ts:151-154` (`createUser` with `email_confirm: true`), then `admin_set_user_role` and `admin_set_staff_branch` under the caller's JWT | Creates branch and call-centre accounts only (allow-list in `guards.ts:14`) |
| S5 | Staff password reset by an admin: `staff-accounts` `reset_password` | Admin at AAL2 | `index.ts:215` `updateUserById(targetId, { password })` | Sets a password for a branch or call-centre account; no sign-out of that user (F-EFA-04-007) |
| S6 | Password reset by the account holder | None | No code path. No `resetPasswordForEmail`, `updateUser`, `reauthenticate` or change-password screen exists in `src/` or `apps/mobile/src/` (grep returns only `staff-accounts`) | A staff member cannot change their own password in the product. See F-X05-006 |
| S7 | Password re-authentication inside `account-delete-request` | Any signed-in user with an email | `index.ts:57-67` calls `signInWithPassword` on a fresh client and discards the session | Authorizes an account deletion; creates a throwaway GoTrue session per attempt. See F-X05-001 |
| S8 | Legacy custom OTP (`whatsapp-send-otp`, `whatsapp-verify-otp`) | Signed-in user, own phone | Both functions read `auth.getUser()` and bind the requested phone to `auth.users.phone` | Issues no session. `whatsapp-verify-otp` only sets `profiles.phone_verified`. No caller in the apps (F-EFA-04-003) |
| S9 | Supabase's own endpoints that the products do not use but that exist on the project: `/auth/v1/signup`, `/auth/v1/otp` with an email, `/auth/v1/recover`, anonymous sign-in | Anyone with the publishable key | Hosted dashboard settings, not in the repository (`supabase/config.toml` has no `[auth]` section) | Unknown. The sign-up tab was removed from the console (`AuthScreen.tsx` header) but that removes a button, not the endpoint. The server-side defence is the verified-phone rule in `place_customer_order` (`20261005_120000`) |
| S10 | Supabase Auth test phone number with a fixed code | Whoever knows the pair | Hosted Auth setting | Skips the hook, the limiter and WhatsApp entirely. Present only if the owner added it for store review. See F-X05-005 |
| S11 | Service identity: the secret key on `apikey` (`isServiceCall`) | Our own functions and schedulers | `_shared/apiKeys.ts:121-130` | Not a user session; reaches `verify_jwt = false` functions only |
| S12 | Scheduler and webhook secrets | pg_cron, Moyasar, Meta, Lazywait | Per function, table 8 | Not user sessions |

There is no social, SAML, magic-link or anonymous flow in the client code. Whether the project accepts them is hosted state (S9).

## Table 2. Every rate limit, its key and where it lives

| # | Limit | Key | Value | Enforced in | Notes |
| --- | --- | --- | --- | --- | --- |
| L1 | Login code send: cooldown | normalised phone (`+9665XXXXXXXX`) | `resend_cooldown_seconds`, default 60 | `otp_reserve_send` (`20260831_130000:88-95`), called from the hook (`index.ts:117`) | Serialised by `pg_advisory_xact_lock(hashtext(phone))`, so a burst cannot all pass. Reason is not echoed (429, generic text) |
| L2 | Login code send: per hour | same | 5, hard-coded (`whatsappSend.ts:125`) | same | Shared with L5 |
| L3 | Login code send: per day | same | 10, hard-coded (`:126`) | same | Shared with L5 |
| L4 | Reservation release on a failed send | reservation id | n/a | `otp_release_send` | Hands the slot back when Meta fails; a caller who can force failure for one number can retry that number freely (stated in the migration header) |
| L5 | Phone-verification and deletion code send | same phone, same ledger | same three numbers | `otp_begin_send` redefined to use `otp_send_reservations` (`:173-228`) | One budget for login, verification, deletion and the admin test send (F-EFA-04-011) |
| L6 | Verification attempts, custom OTP (verification, deletion) | challenge id | `max_attempts`, default 5 | `otp_increment_attempt` after the compare | Check-then-act, so concurrent guesses each get a try (F-EFA-03-001, F-EFA-04-001) |
| L7 | Verification attempts, REAL login code | GoTrue's own | unknown | Hosted Auth | Not in the repository. See F-X05-004 |
| L8 | Send rate for the real login, per IP and project-wide | GoTrue's own | unknown | Hosted Auth | The migration header says the same (`:11-16`). Our code has no per-IP or cross-number limit (F-DBM-21-003) |
| L9 | Staff password sign-in | GoTrue's own | unknown | Hosted Auth | No lockout or captcha in the repository |
| L10 | TOTP verify | GoTrue's own | unknown | Hosted Auth | Same |
| L11 | Orders per customer: 5 open per 24 h, 10 per hour; 50 per line | `auth.uid()` | `20261005_120000` | `place_customer_order` | Not an authentication limit, but it is what bounds a junk verified account |
| L12 | Staff-account functions | none | none | n/a | `staff-accounts`, `account-delete-request` submit and the admin functions carry no rate limit beyond Auth's |

## Table 3. OTP generation, expiry, comparison and storage

| Property | Real login code (GoTrue) | Custom code (verification, deletion, admin test) |
| --- | --- | --- |
| Generator | GoTrue; not in the repository | `generateOtp()` (`whatsapp.ts:104-115`): `crypto.getRandomValues`, rejection sampling to avoid modulo bias, six digits |
| Length | Dashboard; docs recommend 6 and the app accepts 4 to 8 digits (`PhoneOtpLogin.tsx`, regex `^\d{4,8}$`). Not asserted anywhere | 6, enforced by `/^\d{6}$/` in both verifiers |
| Entropy | about 19.9 bits at six digits | same |
| Expiry | Dashboard; docs recommend 5 minutes. GoTrue's own default is not fixed in the repository | `otp_ttl_minutes`, default 5 (`whatsappSend.ts:122`) |
| Single use | GoTrue | `otp_consume` has no `status = 'pending'` condition, so a block does not stop a late consume (F-EFA-03-001) |
| Compare | GoTrue; not verified here | HMAC recomputed, then `timingSafeEqual` (constant time over equal lengths) |
| Storage | GoTrue; not verified here. Our code never sees or stores the real login code (the hook receives it and passes it on; `deliverOtpTemplate` logs only a sanitised provider result) | `HMAC-SHA256(pepper, phone:purpose:code:salt)`, base64, per-row 16-byte salt, in `otp_challenges.otp_hash` |
| Pepper | n/a | `WHATSAPP_OTP_HMAC_SECRET` env, else `secret_config.otp_hmac_secret`, else generated and written back (F-EFA-03-003). With the env value unset the pepper sits in the same database as the hashes; a six-digit code is then brute-forceable by anyone who can read both |
| Attempt limit | Hosted | 5 per challenge, raceable |
| Binding | Phone | Phone and purpose are inside the HMAC, so a code cannot be replayed across purposes |
| Logging | The hook never logs the code or the Meta token | same |

## Table 4. Account-existence signals

| Surface | Reveals whether a phone or account exists? | Evidence |
| --- | --- | --- |
| `signInWithOtp` for an unknown Saudi number | No by status or body: the user is created and the code is sent. Timing difference (user insert plus `handle_new_user`) was not measured | GoTrue behaviour, not verified here; `handle_new_user` runs on insert |
| Hook responses | No. The only per-number reply is the generic 429, with the reason withheld (`index.ts:136-139`); the 400 for a non-Saudi number depends on the input, not the account | `index.ts:68-70` |
| `whatsapp-send-otp` | No. Generic message on every branch except the global `disabled`. A caller's own phone mismatch returns earlier than a match, which tells a caller only about their own number | `whatsapp-send-otp/index.ts:44-46` |
| `whatsapp-verify-otp` | No. One failure message | `whatsapp-verify-otp/index.ts:10`, every branch |
| `account-delete-request` `send_otp` | Own account only (`no_phone` or the send outcome) | `index.ts:97-103` |
| Console sign-in error | GoTrue's message is shown verbatim (`AuthScreen.tsx:45`); the hosted message for wrong email and wrong password is uniform | not verified here |
| `staff-accounts` `create` with a taken email | Yes, GoTrue's duplicate message is returned, to an AAL2 admin only | `index.ts:157-158` |
| Existence of a user id | Yes, through two definer functions and the deletion-lock trigger | F-X01-004 and F-X01-008 |
| `whatsapp_login_enabled()` | A global boolean only | `20260710_160000` |

No enumeration oracle for a customer phone number was found in our code. The one property that is not ours to check, the timing of the hosted OTP endpoint, is in "Not covered".

## Table 5. Session lifetime, refresh, sign-out and revocation

| Question | Answer | Where |
| --- | --- | --- |
| Access-token lifetime | Not in the repository (hosted setting). `supabase/config.toml` has no `[auth]` section, so there is no source of truth to diff against | `config.toml` |
| Refresh | Both clients: `autoRefreshToken: true`, `persistSession: true`. The mobile app starts and stops refresh with `AppState` (`lib/supabase.ts:57-63`) | clients |
| Refresh-token rotation, reuse window, time-box, inactivity timeout | Hosted; unknown. The app has no inactivity timeout of its own and says so (`AppContext.tsx:598`). A refresh token stolen from a console browser or a phone works until revoked or until the hosted time-box | `AppContext.tsx:598-612` |
| Sign-out scope | `supabase.auth.signOut()` with no argument in both clients. supabase-js documents `global` as the default scope; that was not verified against the installed package (no `node_modules` here) | `src/lib/api.ts:372`, `apps/mobile/src/services/api.ts:99` |
| Sign-out failure | Both now throw and keep the screen truthful (F-TA3-001 fixed) | same lines |
| Revoke on demotion | None, and none is needed for authorization: `current_app_role()` re-reads `profiles.role` for the calling `auth.uid()` on every call, so a demotion bites on the next request. The old refresh token keeps minting access tokens for the (now lower-role) user | `20260707_120100:27-32` |
| Revoke on password reset | None (F-EFA-04-007) | `staff-accounts/index.ts:215` |
| Revoke on account deletion request | Yes, `admin.auth.admin.signOut(token, 'global')` after a verified submit; deletion of the Auth user later removes everything | `account-delete-request/index.ts:142-146` |
| Revoke on TOTP factor change | Not handled in code. `StaffMfaGate` re-checks the assurance level on auth events and falls back to challenge or enrolment (`:97-125`) | gate |
| An admin action to end another person's sessions | None. `staff-accounts` has `list`, `create`, `reset_password`, `delete` and no sign-out. See F-X05-009 | `staff-accounts/index.ts` |
| Deleting a user | Cascades `profiles` and `staff_branch_assignments`; access tokens already issued stay valid until expiry, but every role predicate returns false at once (no profile row) | `20260820_100500:39`, profiles FK |

## Table 6. How the session is stored on each client

| Client | Store | Backup | Notes |
| --- | --- | --- | --- |
| Customer app, iOS and Android | `expo-secure-store` (Keychain and Keystore) through `createChunkedSecureStorage`, option `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY` (`secureSessionStorage.ts:35-37`) | `android.allowBackup: false` (`app.json:31`); the iOS option excludes the item from backup and iCloud sync | The 2048-byte limit is handled by chunking with a manifest written last. A keystore write failure rejects rather than falling back to AsyncStorage (`chunkedSecureStorage.ts` header). A legacy AsyncStorage copy is adopted once, then removed |
| Customer web export (`/app`) | AsyncStorage web backend, which is `localStorage`, key `sb-<project>-auth-token` (`secureSessionStorage.ts:57-60`) | n/a | Readable by any script on the origin |
| Staff console (`/`) | supabase-js default: `localStorage`, same default key (`src/lib/supabase.ts:38`, no custom `storageKey`) | n/a | `detectSessionInUrl: true` |

No other persistence of tokens was found: the Sentry sanitiser redacts `authorization`, `token`, `jwt`, `session`, `phone` keys and JWT, bearer, key and phone patterns in values (`apps/mobile/src/lib/observability/sanitize.ts:18-62`).

## Table 7. How the role and assurance predicates are derived

| Predicate | Definition | Reads from the JWT | Reachable by |
| --- | --- | --- | --- |
| `current_app_role()` | `select role from profiles where id = auth.uid()` (definer) | only `sub` through `auth.uid()` | revoked from `public`, `anon`, `authenticated` (`20260810_143000:89`) |
| `jwt_has_aal2()` | `aal_claim_satisfies_staff_mfa(auth.jwt() ->> 'aal')`, which is `coalesce(p_aal = 'aal2', false)` | the `aal` claim | revoked from all client roles |
| `is_admin()` | `current_app_role() = 'admin' and jwt_has_aal2()` | `sub`, `aal` | `authenticated` |
| `is_staff()` | role in (`admin`, `accountant`) and AAL2 | `sub`, `aal` | `authenticated` |
| `is_branch_operator(branch)` | role `branch_staff` and an assignment row for `auth.uid()` and that branch; no AAL condition | `sub` | `authenticated` |
| `is_call_center()` | role `call_center`; no AAL condition | `sub` | `authenticated` |
| `is_ops_operator(branch)` | `is_admin()` or `is_call_center()` or `is_branch_operator(branch)` | `sub`, `aal` | `authenticated` |

No policy or function reads `user_metadata` or `app_metadata` for a decision: `grep -rn "user_metadata\|app_metadata" supabase/migrations` finds only `handle_new_user` copying `raw_user_meta_data` into a profile name, and no function in `supabase/functions` or either client reads either claim for access. `profiles.role` is not client-writable: the only column grant is `update (full_name, email)` after `20260806_120000` removed `phone_number`. A forged token cannot reach the predicates because PostgREST populates `request.jwt.claims` only after verifying the signature, and every admin function asks Postgres through `caller.rpc('is_admin')` rather than decoding the token (`_shared/adminAuth.ts`).

The AAL2 requirement is a property of the console path for admin and accountant only. By owner decision the two password-only operating roles carry no AAL condition.

## Table 8. `verify_jwt` for every function and what stands in for it

`config.toml`: 11 functions `true`, 13 `false`; the deploy workflow passes `--no-verify-jwt` for exactly the 13 (`deployFunctionsWiring.test.ts` checks this against the file; the workflow's own shell was read at `.github/workflows/deploy-functions.yml:136-174`).

| Function | `verify_jwt` | Handler's own gate | Client-supplied identity? |
| --- | --- | --- | --- |
| `order-intake` | true | Forwards the caller's `Authorization` and runs `place_customer_order` as the caller; RLS and `auth.uid()` apply | No |
| `payment-initiate` | true | Ownership of the checkout session is read through the caller's client first (`index.ts:56-70`); then service-role work | `orderId` and `checkoutSessionId` come from the body but are scoped by RLS before use |
| `payment-verify` | true | Same pattern, caller's client for the read | same |
| `lazywait-catalog` | true | `caller.rpc('is_admin')` (`:36-37`) | No |
| `staff-accounts` | true | `getUser()`, then `is_admin()` as caller through `decideAdminAuthorization`; re-asserted before each destructive action | `userId` and `role` from the body are checked against an allow-list and a role read of the target |
| `email-test-config` | true | `getUser()`, then `is_admin()` as caller | No |
| `whatsapp-test-config` | true | same | `phone` is an admin-chosen target |
| `payment-test-config` | true | same | No |
| `whatsapp-send-otp` | true | `getUser()`, then `requested == auth.users.phone` | Phone from the body, bound to the auth-owned phone |
| `whatsapp-verify-otp` | true | same | same |
| `account-delete-request` | true | `getUser()`; id from the JWT; re-verification by code or password. No role check | No |
| `auth-send-sms-whatsapp` | false | Standard Webhooks HMAC over `id.timestamp.body`, 5 minute tolerance, constant-time compare, then login flag, config, reservation | n/a |
| `payment-webhook` | false | Moyasar `secret_token` in the body, timing-safe, then the payment is re-fetched server to server before anything is confirmed | n/a |
| `payment-return`, `payment-admin-test-return` | false | None; public pages that mark nothing paid | n/a |
| `payment-refund` | false | `x-refund-secret` header, constant-time, fails closed when unset (`:64-70`) | n/a |
| `lazywait-sync` | false | `x-sync-secret`, constant-time, fails closed when unset (`:37-52`) | n/a |
| `lazywait-webhook` | false | HMAC signature, fails closed when the secret is unset | n/a |
| `whatsapp-webhook` | false | GET verify token and POST `x-hub-signature-256`, both constant-time, fail closed | n/a |
| `push-dispatch` | false | `isServiceCall` or `callingAdmin` (`is_admin()` as caller, role and AAL2). Broadcast has no service-call branch | No (order id is re-read; the audience is server-derived) |
| `operations-alert-dispatch` | false | Signed scheduler call verified by Postgres, or `isServiceCall`, or admin at AAL2 | No |
| `admin-push-dispatch` | false | Same three-way gate | No |
| `account-delete-process` | false | `isServiceCall` or `x-process-secret` verified by `verify_account_deletion_process_secret` | No |
| `account-delete-scheduler` | false | `x-process-secret` verified by RPC, then forwards with the secret key on `apikey` | No |

No function trusts a user id, role, tenant or branch taken from the request body to authorize an action. Every user id used for a write comes from `getUser()` or from a row that RLS scoped to the caller.

## Table 9. Client-supplied values that reach a privileged client

| Value | Function | Used for | Guard |
| --- | --- | --- | --- |
| `phone` | `whatsapp-send-otp`, `whatsapp-verify-otp` | send and verify keyed by phone | must equal the auth-owned phone |
| `phone` | `whatsapp-test-config` | admin test send | admin at AAL2 |
| `userId` | `staff-accounts` | reset or delete | role of the target must be `branch_staff` or `call_center`, read once, not re-read before acting (F-EFA-04-012) |
| `role`, `branchId` | `staff-accounts` | create | allow-list; the role change goes through the caller's JWT so `admin_set_user_role` re-checks `is_admin()` |
| `orderId`, `checkoutSessionId` | payment functions | lookup | read under the caller's RLS before any service-role step |
| `x-forwarded-for` | `whatsapp-send-otp` | stored as an unsalted hash | not a decision input (F-EFA-04-009) |

## Table 10. Supabase API-key handling

| Item | Finding |
| --- | --- |
| Server secret | `secretKey()` reads the `default` entry of `SUPABASE_SECRET_KEYS`, accepts only `sb_secret_` values, returns null otherwise; `adminClient()` throws without it (`supabaseClient.ts:29-39`). There is no legacy fallback |
| Server publishable | `publishableKey()` likewise for `sb_publishable_`; `userClient()` uses it with the caller's `Authorization` forwarded and strips only a `Bearer sb_…` the library adds itself (`withoutOpaqueBearer`) |
| Service-call check | `isServiceCall` requires the `apikey` header to start `sb_secret_`, then compares against every key in the map without an early exit; equality is constant time over equal lengths and returns false on a length difference, which leaks length only (`apiKeys.ts:109-130`). A publishable key never matches |
| Client keys | Console and app accept only `sb_publishable_` and treat anything else, a legacy JWT or a pasted secret key, as unconfigured (`src/lib/supabaseKey.ts`, `apps/mobile/src/lib/env.ts:24-25`) |
| Duplicate comparators | Five separate constant-time comparisons exist (`apiKeys.ts`, `authHook.ts`, `lazywait.ts`, `moyasar.ts`, `whatsapp.ts`); none is wrong, they can drift (info) |
| Stale premise | The header of `whatsapp-send-otp` argues the gateway's check is insufficient because "the public anon JWT is also a valid Supabase JWT". The legacy anon key was deactivated; the publishable key is not a JWT. The `getUser()` check stays correct as depth, but the stated reason no longer holds (info) |

## Table 11. Console and customer web export on one origin

| Property | State |
| --- | --- |
| Origin | `/` (console) and `/app` (Expo web export) are served from one origin by `vercel.json` rewrites |
| Storage key | Both derive the same default key in `localStorage`; neither sets `storageKey`. One sign-in is shared in a browser (documented as S-3 in `docs/SECURITY_REVIEW.md`, also F-TA3-005) |
| Effect of a customer sign-in | The console shows the "not a staff account" notice instead of redirecting (`AccessNotices.tsx`); this removed a lockout |
| Effect of sign-out | `signOut()` is global, so signing out in one app ends the session in the other |
| Page protection | CSP `script-src 'self'` plus one hash, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'` (`vercel.json`). `style-src` allows `'unsafe-inline'` |
| What is not separated | An administrator's AAL2 refresh token is in `localStorage` on the same origin as the customer bundle, which renders customer and admin-supplied text. The mitigation is the CSP and rendering discipline, not isolation |

## Table 12. Earlier findings that already cover part of this area

| Id | Statement in brief | Re-checked |
| --- | --- | --- |
| F-EFA-03-001, F-EFA-04-001 | Attempt cap on the custom OTP is check-then-act | Confirmed in the code and the SQL: `otp_increment_attempt` runs after the compare |
| F-EFA-03-002 | The hook sends to the normalised number while Auth keys the account on the raw phone | Confirmed: `index.ts:68` and `:144` |
| F-EFA-03-003 | Pepper fallback rewrites `secret_config` from a stale copy | Confirmed (`whatsappSend.ts:83-93`) |
| F-EFA-03-004 | `num()` reads null as 0 | Confirmed |
| F-EFA-01-004 | The hook verifier keeps no memory of `webhook-id` | Confirmed: `authHook.ts` verifies timestamp tolerance only |
| F-EFA-04-007 | `reset_password` leaves the target's sessions | Confirmed |
| F-EFA-04-012 | The "cannot reset an admin" guard is a read-then-act check | Confirmed |
| F-DBM-21-003 | Send limits are per number only | Confirmed; F-X05-003 adds the targeted case |
| F-TA3-004 | MFA gate enrols after a failed read and does not refuse a second factor | Confirmed; F-X05-002 adds the first-factor case |
| F-TA3-005 | Console and `/app` share one stored session | Confirmed |
| F-X01-004, F-X01-008 | User-id existence oracles through definer functions and the deletion lock | Out of this file's scope; noted in table 4 |

## Files / objects covered

| Object | Verdict |
| --- | --- |
| `supabase/config.toml` | 24 functions listed, 11 true and 13 false; no `[auth]` section, so Auth settings have no repository source of truth. |
| `auth-send-sms-whatsapp/index.ts` | Signature, Saudi-only check, login flag, fail-closed per-phone reservation and release are as claimed; see F-X05-003 and F-X05-004 for what it cannot bound. |
| `_shared/authHook.ts` | Standard Webhooks verification is correct for tolerance, constant-time compare and missing input; no `webhook-id` memory (F-EFA-01-004). |
| `whatsapp-send-otp`, `whatsapp-verify-otp` | Bind the requested phone to the auth-owned phone; no caller exists in the apps; verify is raceable (F-EFA-04-001). |
| `_shared/whatsapp.ts`, `whatsappSend.ts` | CSPRNG with rejection sampling, salted HMAC storage, constant-time compare; budgets hard-coded at 5 and 10; pepper fallback weak (F-EFA-03-003). |
| `otp_reserve_send`, `otp_begin_send`, `otp_release_send`, `otp_send_reservations` | One advisory-locked ledger shared by every sender; per-phone only. |
| `account-delete-request`, `account-delete-process`, `account-delete-scheduler` | No role condition anywhere on the deletion path; see F-X05-001. |
| `staff-accounts` | Admin, AAL2 and allow-list correct; no session end, no self-service password; see F-X05-006, F-X05-007, F-X05-009. |
| `_shared/adminAuth.ts` and the five admin gates | One predicate, asked of Postgres as the caller, fails closed on every branch. |
| `_shared/apiKeys.ts`, `supabaseClient.ts`, `src/lib/supabaseKey.ts`, `apps/mobile/src/lib/env.ts` | Opaque keys only, fail closed, constant-time service check. |
| `20260810_142000_staff_mfa_aal2.sql`, `20260820_100500_ops_branch_scoping.sql`, `20260707_120100_profiles.sql` | Predicates as in table 7; no AAL on branch and call-centre roles by decision. |
| `20260810_140000_staff_role_administration.sql` | Last-admin guard exists on demotion only; deletion of an Auth user is not guarded (F-X05-001). |
| Mobile `lib/supabase.ts`, `secureSessionStorage.ts`, `chunkedSecureStorage.ts`, `app.json` | Keystore-backed, this-device-only, backup off; web falls back to `localStorage`. |
| Console `src/lib/supabase.ts`, `AuthScreen.tsx`, `StaffMfaGate.tsx`, `AccessNotices.tsx`, `AppContext.tsx` | Default `localStorage` session; gate enrols the first factor from AAL1 (F-X05-002); no idle timeout, as stated. |
| `vercel.json` | One origin, strict CSP, `frame-ancestors 'none'`. |
| Every other function's gate | Table 8; none trusts a body-supplied identity. |

## Findings

### F-X05-001  Any staff account, an administrator included, can delete itself with only a password: no AAL2, no last-admin guard, no role check

- Severity: medium
- Aspect: Authentication and session; Access control
- Where: `supabase/functions/account-delete-request/index.ts:57-67` (`verifyPassword`), `:84-90` (factors from `auth.getUser()`), `:123-127` (method `reauth`), `:131-145` (enqueue and global sign-out); `supabase/functions/account-delete-process/index.ts:91-150` (processing); `supabase/migrations/20260715_120000_account_deletion.sql:124-173` (`create_account_deletion_request`)
- Effective: yes for the code path. Whether any live admin has an email is not read, but admins sign in with email and password, so they do.
- What is wrong: `account-delete-request` is a customer self-service function with `verify_jwt = true` and no role or assurance check. Re-verification is a code to the account's own phone or the account's own password, checked by `signInWithPassword`, which produces an AAL1 session. A session that holds only the password, or an AAL1 session, therefore passes. For an administrator, accountant, branch or call-centre account the same path queues an irreversible erasure, signs out every session of that user, and the processor later calls `auth.admin.deleteUser`. Nothing on the path refuses a staff role. The administrator-protection rules written elsewhere do not apply here: `admin_set_user_role` refuses to demote the last administrator (`20260810_140000:98-100`), and `staff-accounts` refuses to delete any account that is not branch or call-centre (`guards.ts:14`, `index.ts:200-202`). Deleting the Auth user through this route skips both.
- Evidence: `account-delete-request/index.ts:123-127`: `if (method === 'otp') { verified = norm.ok ? await verifyDeletionOtp(...) : false; } else { verified = await verifyPassword(email, String(body.password ?? ''), user.id); }`, then `:131` `admin.rpc('create_account_deletion_request', { p_user_id: user.id, ... })` and `:144` `admin.auth.admin.signOut(token, 'global')`. `create_account_deletion_request` takes only a user id and a method. `grep -n "role\|is_admin\|staff" supabase/functions/account-delete-request/index.ts supabase/functions/account-delete-process/index.ts` finds no role condition (the matches are comments about the service role). `grep -n "before delete on public.profiles\|before delete on auth.users" supabase/migrations/*.sql` finds no guard. `anonymize_account_data` and `claim_due_account_deletions` take no role into account.
- How to reproduce or confirm: Read `account-delete-request/index.ts:57-145` and `create_account_deletion_request`, and run the two greps quoted in Evidence (role terms in both functions; a delete guard on `profiles` or `auth.users`). To confirm at run time, locally serve the function with a staff test account, submit a deletion with that account's password and check that the request is queued and the sessions are revoked.
- Impact: an attacker who has an administrator's password but not the authenticator code can, without ever reaching AAL2, submit a deletion for that administrator, which signs the real administrator out of every session at once and later deletes the account. If it was the only administrator, the console has no administrator and recovery needs the service key or SQL. This is the second-factor control being sidestepped for a destructive act on an admin identity; it does not expose data. A malicious cashier on a shared terminal can likewise erase their own account and lose their audit-linked identity, which is a smaller effect. The request waits while the account has an open order, so there is a short window to notice and stop it with `resolve_account_deletion_request`, but nothing alerts.
- Confidence: confirmed (code and SQL read; not run against a served function)
- Suggested fix: in `account-delete-request`, refuse when the caller's profile role is not `customer`, and refuse the deletion of the last administrator in the processor or in `anonymize_account_data`; a staff account should leave through `staff-accounts` or an admin RPC. Add a test that a staff role gets a refusal from both the request and the processor.
- Live step implied: none for the audit. A fix needs a deploy of `account-delete-request` and `account-delete-process`, each an owner approval; a database guard would be a migration apply.

### F-X05-002  The second factor is trust on first use: an administrator or accountant with no verified TOTP factor can be taken over from the password alone

- Severity: high
- Aspect: Authentication and session; Access control
- Where: `src/components/StaffMfaGate.tsx:40-55` (mode choice), `:141-173` (`beginEnrollment`); `supabase/migrations/20260810_142000_staff_mfa_aal2.sql:20-47` (`jwt_has_aal2`, `is_admin`, `is_staff`); `docs/WHATSAPP_LOGIN.md:316-318`
- Effective: unknown. It needs an admin or accountant account that has not yet enrolled a verified factor. The repository states that one of the two administrator accounts had none on 2026-08-23 (`docs/WHATSAPP_LOGIN.md:318`); today's state was not read.
- What is wrong: AAL2 is granted by whoever completes a TOTP challenge on a factor. For an account with no verified factor, the gate offers enrolment from an AAL1 session, and a hosted Auth project lets an AAL1 user enrol the first factor. The person who signs in with the password first therefore chooses the authenticator, and their next `verify` upgrades the session to `aal2`. Every RLS policy and admin RPC then treats them as an administrator, because `is_admin()` reads only the role and the claim. Nothing in the database or in any function checks that the account's AAL2 was reached with a factor the owner enrolled, or that the account had a factor before it was given a privileged role. F-TA3-004 covers a second factor being added to an account that already has one; this is the first-factor case, which does not depend on any hosted behaviour beyond first enrolment.
- Evidence: `StaffMfaGate.tsx:47-55`: `const factors = await supabase.auth.mfa.listFactors(); ... const verified = factors.data.totp.find((factor) => factor.status === 'verified'); if (verified) { ... setMode('challenge'); } else { setFactorId(null); setMode('needs_enrollment'); }`; `:153` `supabase.auth.mfa.enroll({ factorType: 'totp', ... })`. `20260810_142000:38-47`: `is_admin()` is `current_app_role() = 'admin' and jwt_has_aal2()`. `grep -rn "mfa_factors" supabase src` finds nothing, so no database object looks at factors.
- How to reproduce or confirm: Read `StaffMfaGate.tsx:40-55` and `:141-173`, and `is_admin()` in the cited migration; run `grep -rn "mfa_factors" supabase src`. To settle the hosted half, on a disposable local Auth stack sign in with a password for an account with no factor and call `mfa.enroll` then `verify` at AAL1.
- Impact: a single leaked or guessed administrator password gives full administrator authority when the account has not enrolled: payment and integration settings, refunds, every customer's data and role changes. The same holds for a newly promoted administrator or accountant until they enrol, since `admin_set_user_role` does not require a factor first (`20260810_140000:55-114`). The window is closed per account by the account's first enrolment.
- Confidence: likely. The gate and predicate are confirmed; that hosted Auth permits first-factor enrolment at AAL1 is documented Supabase behaviour (not verified here) and is what the gate is built around.
- Suggested fix: make enrolment a provisioning step the owner does, for example create the factor while the account is first set up and refuse privileged use until a verified factor exists (a definer check on `auth.mfa_factors` inside `is_admin()`/`is_staff()`, or a role change that is only effective after enrolment); list and verify every admin and accountant has a verified factor now.
- Live step implied: owner decision on how first enrolment is provisioned; a database check would be a migration apply; confirming that every live admin and accountant has a verified factor is a read-only Production check the owner must approve.

### F-X05-003  Anyone can spend a named customer's login budget, so one unauthenticated caller can keep that customer from requesting a code

- Severity: medium
- Aspect: Authentication and session; Concurrency and reliability
- Where: `supabase/functions/auth-send-sms-whatsapp/index.ts:117-139`; `supabase/migrations/20260831_130000_otp_login_rate_limit.sql:98-147`; `supabase/functions/_shared/whatsappSend.ts:124-126`
- Effective: yes for our limiter. Whether hosted Auth's own limits stop the first requests is unknown (L8).
- What is wrong: the budget is keyed on the phone only and is consumed before delivery by whoever asks first. `signInWithOtp` needs no credential, only the number, and each request that reaches the hook takes one of 5 hourly and 10 daily slots plus the 60 second cooldown for that number. The limiter then refuses the number's own owner with a generic 429. Nothing distinguishes the owner from an attacker, and the refusal is deliberately silent about its reason.
- Evidence: `index.ts:117-122`: `admin.rpc('otp_reserve_send', { p_phone: norm.e164, p_purpose: 'auth_login', p_cooldown_seconds: cfg.cooldownSeconds, p_max_per_hour: cfg.maxPerHour, p_max_per_day: cfg.maxPerDay })`; `:136-139` returns 429 when `gate.allowed === false`; the SQL filters every count with `where phone_e164 = p_phone`. The daily and hourly limits are literals, `maxPerHour: 5, maxPerDay: 10`.
- How to reproduce or confirm: Read `auth-send-sms-whatsapp/index.ts:117-139` and `otp_reserve_send` (`20260831_130000_otp_login_rate_limit.sql:98-147`). Locally, call the reservation function six times for one phone inside an hour and observe that the sixth is refused whoever asks.
- Impact: an attacker who knows a customer's number can make five requests in about four minutes at the start of an hour. The sixth and later attempts by the customer are refused until the oldest reservation ages out, and the codes the attacker triggered expire after their TTL (default 5 minutes in the custom path; the real login's TTL is hosted state). Repeating when slots free keeps the customer out for hours; ten requests a day hold the daily cap. The customer also receives up to ten unsolicited WhatsApp authentication messages a day. Availability and nuisance only; no account is reachable. Related to F-DBM-21-003, which covers the cost side across many numbers.
- Confidence: likely. The limiter and its key are confirmed; that the attacker's requests are not stopped first by hosted limits, and how hosted Auth treats a code whose delivery the hook refused, are not verified here.
- Suggested fix: allow a request to refuse an attacker without refusing the owner, for example a per-IP-hash and a global ceiling in the same reservation call, a smaller budget for repeated sends that no one has verified, and an always-available path for a number that has just had a successful verification; at minimum state the residual in `docs/WHATSAPP_LOGIN.md`.
- Live step implied: none for the audit. A fix needs a migration apply and a deploy of `auth-send-sms-whatsapp`, each an owner approval; documenting the residual is document-only.

### F-X05-004  The real login code's length, expiry and verification attempt limit are not set or checked anywhere in the repository

- Severity: medium
- Aspect: Authentication and session; Documentation truth
- Where: `supabase/config.toml` (no `[auth]` section); `docs/WHATSAPP_LOGIN.md:122-135` ("Recommended" settings); `apps/mobile/src/features/auth/PhoneOtpLogin.tsx` (accepts 4 to 8 digits)
- Effective: unknown. Everything here lives in the hosted Auth dashboard.
- What is wrong: for the code that actually logs a customer in, all of its strength properties are settings this repository neither holds nor tests: the code length, its expiry, how many wrong guesses are allowed per phone, and the per-IP and project-wide limits. The custom OTP code has a documented 5-minute, 5-attempt, 6-digit contract (and that contract is itself raceable, F-EFA-03-001). The login path has "keep Supabase's phone OTP rate limits on" and "Recommended: set OTP length to 6 and a 5-minute expiry", which are instructions, not a control. The client accepting four to eight digits means it would not notice a change. If hosted Auth bounds verification only by source address, a six-digit code with a long expiry can be guessed from many addresses; if it also lacks a per-user cap, nothing in our code stops it either, since our limiter acts only on sends.
- Evidence: `config.toml` has no `[auth]` or `[auth.sms]` block (`grep -n "^\[auth" supabase/config.toml` prints nothing). `WHATSAPP_LOGIN.md:133-134`: "(Recommended) Set OTP length to 6 and a 5-minute expiry... Rate limits: keep Supabase's phone OTP rate limits on (defense in depth)". The verify path in the app is `supabase.auth.verifyOtp({ phone, token, type: 'sms' })` (`services/api.ts:89`) and nothing in our code sees the attempt.
- How to reproduce or confirm: `grep -n "^\[auth" supabase/config.toml` prints nothing; read `docs/WHATSAPP_LOGIN.md:122-135` and `services/api.ts:89`. Confirming the live values means reading the hosted Auth settings, which was not done.
- Impact: unbounded in the worst case: takeover of any customer account by guessing the six-digit code within its lifetime. The effect on a real deployment depends on the dashboard values, which could not be read.
- Confidence: suspected. The absence of a repository control is confirmed; the hosted values are unknown.
- Suggested fix: have the owner read and record the dashboard values (length, expiry, attempt and rate limits) in the repository, add an auth settings file that a deploy applies or a checked record that a test compares to, and keep the app's accepted length in step with it.
- Live step implied: owner action in the hosted Auth dashboard (read and record the values); any applied settings file is a dashboard or deploy change needing owner approval.

### F-X05-005  A store-review test number is a standing login with a fixed code that skips the hook, the limiter and WhatsApp, and has no expiry

- Severity: low
- Aspect: Authentication and session; Store and legal compliance
- Where: `docs/GO_LIVE_READINESS.md` rows B6 and X1; `docs/OWNER_ACTIONS.md:1868-1940`; `docs/PLAY_STORE_SUBMISSION.md:279-321`
- Effective: unknown. It exists only if the owner added the entry; its current state was not read.
- What is wrong: the chosen mechanism for reviewers is a hosted-Auth test phone number mapped to a fixed code. Such a number signs in without the hook, so none of table 2's limits apply, and the documents say there is no per-entry expiry on the hosted service. Play keeps the credentials and reuses them for every future review, so the entry is meant to stay. The documents record the control as a manual removal step, and say a number that belongs to a real customer would sign the reviewer into that customer's account (4 of 9 users carried phones when written). The account also arrives with a confirmed phone, which is what the cash-order gate (`20261005_120000`) asks for.
- Evidence: `GO_LIVE_READINESS.md` B6: "Auth skips delivery for a test number and accepts only the mapped code, so the WhatsApp hook is never invoked, no Meta template is billed and no `otp_send_reservations` budget is consumed", and "there is no per-entry expiry on hosted test-phone entries ... removal is the control".
- How to reproduce or confirm: Read the three cited documents and check whether the mapped test number is in the hosted Auth test-number list. Nothing in the repository can show the live entry; the owner reads the dashboard list.
- Impact: a known, permanent code for one customer-level account that can place cash orders. If the number is unused it is a small abuse surface (free orders under a verified phone, limited by L11); if it ever matches a real customer it is a takeover.
- Confidence: likely for the mechanism as documented; the live entry is unread.
- Suggested fix: keep the number unused by anyone else and prove it before each review, add the removal to the release checklist as a gated step (it is), and read the Auth test-number list as part of each go-live check; consider a dedicated reviewer role limited to read paths.
- Live step implied: owner decision and dashboard check (the hosted test-number list); no code change.

### F-X05-006  A staff member cannot change their own password, the message that says they can points at nothing, and the new password is typed into a browser prompt

- Severity: low
- Aspect: Authentication and session; Access control
- Where: `supabase/functions/staff-accounts/index.ts:194`; `src/components/admin/StaffAccountsSection.tsx:107-110`; absence in `src/` and `apps/mobile/src/`
- Effective: yes
- What is wrong: there is no change-password, forgot-password or reauthenticate code anywhere in the console or the app. `staff-accounts` answers an attempt to reset your own password with "Use your own account settings to change your password", but there are no account settings that do so. The only way a branch or call-centre password changes is that an administrator types one into `window.prompt`, which shows the text in clear and is retained by the browser's autofill and screen sharing. The administrator who created or last reset the account therefore knows every branch password permanently, and the account holder, who has no second factor, cannot rotate it.
- Evidence: `grep -rniE "updateUser|resetPasswordForEmail|reauthenticate" src apps/mobile/src --include=*.ts --include=*.tsx` (tests excluded) prints nothing; `index.ts:194`: `return json({ error: 'Use your own account settings to change your password.' }, 400);`; `StaffAccountsSection.tsx:107`: `const next = window.prompt(...)`.
- How to reproduce or confirm: Run the grep quoted in Evidence over `src` and `apps/mobile/src` (it prints nothing), then read `staff-accounts/index.ts:194` and `StaffAccountsSection.tsx:107-110`.
- Impact: password-only roles on shared hardware cannot rotate their own credential, and a leaked branch password stays valid until an administrator resets it. Administrators and accountants have no in-product way to change their own password either.
- Confidence: confirmed
- Suggested fix: add a self-service change-password flow for staff that requires the current password (and AAL2 for admin and accountant), mask the reset input, and correct the message until it exists.
- Live step implied: none for the audit. A self-service password change needs a client build and, if the function changes, a deploy of `staff-accounts`, each an owner approval.

### F-X05-007  Password-only staff accounts are created with an unproven email and are reachable by any email-based Auth flow the project allows

- Severity: low
- Aspect: Authentication and session; Access control
- Where: `supabase/functions/staff-accounts/index.ts:149-154`; hosted Auth settings (unread)
- Effective: unknown
- What is wrong: `createUser({ email, password, email_confirm: true })` marks the address confirmed without anyone proving they control the mailbox. If the project's email provider permits email one-time-code or link sign-in or password recovery, whoever controls that mailbox can obtain a session for a `branch_staff` or `call_center` account without the password, and these two roles have no second factor. A mistyped or shared address makes this a stranger's or a whole branch's access. The console does not use those flows, so nothing in the repository shows whether they are on.
- Evidence: `index.ts:154` `email_confirm: true`, with the comment "these accounts are handed out by an administrator, so there is no inbox round-trip to wait on". No `[auth.email]` setting exists in the repository.
- How to reproduce or confirm: Read `staff-accounts/index.ts:149-154`. Confirming reachability means reading the hosted email-provider settings (one-time code, magic link, recovery), which was not done.
- Impact: for a branch account, the ability to change that branch's availability and delivery state and to reveal its reference-sheet credentials (audited). For a mistyped address, an unrelated third party.
- Confidence: suspected
- Suggested fix: after creation, have the owner confirm the address is a controlled mailbox, disable the email one-time-code and recovery flows for this project if they are not wanted, and keep the address visible in the staff list so a wrong one is noticed.
- Live step implied: owner action in the hosted Auth dashboard (email flows); a code change would need a deploy of `staff-accounts`.

### F-X05-008  An unauthenticated caller can pre-create an account for any Saudi number, choosing its display name, and can fill the user table with unconfirmed accounts

- Severity: low
- Aspect: Authentication and session; Privacy and data protection; Input handling and injection
- Where: `apps/mobile/src/services/api.ts:82` (`signInWithOtp` with the default `shouldCreateUser`), `supabase/migrations/20261005_120000_server_input_bounds.sql:231-262` (`handle_new_user`)
- Effective: unknown. Likely, since it depends on hosted Auth accepting phone sign-up and the `data` field of the OTP request (not verified here).
- What is wrong: the first request for an unknown number creates the Auth user, and `handle_new_user` writes a profile with that unconfirmed number in `phone_number` and a name taken from `raw_user_meta_data`. A direct call can pass its own `data.full_name`, so the account that the number's real owner later confirms carries a name chosen by someone else (bounded to 80 characters with control and bidi characters removed, but otherwise free text). Unconfirmed accounts are not removed by any job read here. `phone_verified` stays false so these rows cannot order, and the comp claim waits for confirmation, so the harm is limited to display data and table growth.
- Evidence: `handle_new_user` copies `new.phone` and `coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')` into `profiles`; `claim_comp_membership` runs only when `phone_confirmed_at` is not null (`:259-261`). `grep -rn "phone_confirmed_at is null" supabase/migrations` shows no cleanup of unconfirmed users.
- How to reproduce or confirm: Read `api.ts:82` and `handle_new_user` (`20261005_120000_server_input_bounds.sql:231-262`); run the grep quoted in Evidence. To settle the hosted half, on a local Auth stack send an OTP request for an unknown number with `data.full_name` set and read the created profile.
- Impact: a customer whose number was pre-registered finds a name they did not choose on their account and on kitchen tickets until they change it; storage growth proportional to the attacker's requests, bounded in practice by hosted limits.
- Confidence: likely for the code; the hosted accepts-`data` behaviour is unverified.
- Suggested fix: do not take a display name from the sign-up metadata of an unconfirmed user (set it at first confirmation), and add a retention sweep for accounts that never confirmed.
- Live step implied: none for the audit. A fix needs a migration apply (owner approval) and, for the sweep, a scheduled job; hosted sign-up settings are a dashboard change.

### F-X05-009  There is no way to end another person's sessions, and nothing ends the sessions of a staff member whose access is changed

- Severity: low
- Aspect: Authentication and session; Access control
- Where: `supabase/functions/staff-accounts/index.ts` (actions `list`, `create`, `reset_password`, `delete`); `supabase/migrations/20260810_140000_staff_role_administration.sql:42-124` (`admin_set_user_role`)
- Effective: yes
- What is wrong: for a lost device, a leaked branch password or an administrator who has left, the only available moves are a password reset (which does not sign the target out, F-EFA-04-007), a role change (which does not touch sessions) and deletion (which is irreversible). There is no "sign this user out everywhere", and the product has no inactivity timeout (`AppContext.tsx:598`), with a session persisting in `localStorage` on shared hardware. Authorization itself is safe because every role predicate re-reads the profile each call, so a demoted user loses privilege on the next request; what survives is the refresh token and, for a demoted administrator, an AAL2 session that keeps passing until it expires but is then worth only a customer's rights.
- Evidence: `grep -rn "admin.signOut\|auth.admin.signOut" supabase/functions` finds only the deletion path (`account-delete-request/index.ts:144`).
- How to reproduce or confirm: Run the grep quoted in Evidence over `supabase/functions` (only the deletion path appears), then read the four actions in `staff-accounts/index.ts` and `admin_set_user_role`.
- Impact: incident response for a compromised password-only account cannot cut the live session without destroying the account. The window is the hosted refresh-token lifetime, which is unknown.
- Confidence: confirmed for the missing action; the lifetime is unknown.
- Suggested fix: add a sign-out-everywhere action to `staff-accounts` (admin at AAL2, audited) and call it from `reset_password` and from a role downgrade; record the hosted time-box and inactivity settings.
- Live step implied: none for the audit. A sign-out-everywhere action needs a deploy of `staff-accounts` (owner approval); the hosted time-box setting is a dashboard read.

### F-X05-010  A comment's premise about the anon key is out of date, and five copies of the same constant-time comparison exist

- Severity: info
- Aspect: Dead code and drift; Documentation truth
- Where: `supabase/functions/whatsapp-send-otp/index.ts:2-3`; `_shared/apiKeys.ts:109`, `authHook.ts:58`, `lazywait.ts:1049`, `moyasar.ts:159`, `whatsapp.ts:156`
- Effective: no
- What is wrong: the header says the gateway check is insufficient because "the public anon JWT is also a valid Supabase JWT". The legacy anon key is deactivated and the publishable key is not a JWT, so the reason has changed even though the in-handler `getUser()` check remains right. The five comparison helpers are each correct today (equal-length constant time, early exit on a length difference), but a fix to one does not reach the others.
- Evidence: quoted above; the five definitions are line-identical in shape.
- How to reproduce or confirm: Read `whatsapp-send-otp/index.ts:2-3` and the five comparison helpers named in Where, and compare their shapes.
- Impact: none today.
- Confidence: confirmed
- Suggested fix: correct the comment; use one exported comparator.
- Live step implied: none (comment and refactor only; a later deploy of the touched functions would be an owner approval).

## Not covered

- Hosted Supabase Auth settings of every kind: OTP length and expiry, verification and send rate limits, JWT lifetime, refresh-token rotation and time-box, inactivity timeout, sign-up, email provider flows, anonymous sign-in, test phone entries, site URL and redirect allow-list, captcha. None is in the repository and nothing live was read; these are the unknowns behind F-X05-002, F-X05-004, F-X05-005, F-X05-007 and F-X05-008, and behind the numbers in table 5.
- The behaviour of hosted GoTrue itself: the timing of its OTP endpoint for known and unknown numbers, whether a refused hook rolls back the issued token, whether an AAL1 session can enrol a first or second TOTP factor, and the default scope of `signOut` in the installed supabase-js (there is no `node_modules` here).
- Whether a live administrator currently has no verified factor, and whether a test phone number is currently mapped.
- Whether `payment-return` and `payment-admin-test-return` reflect request parameters (their authentication posture is none by design; their content belongs to the payments audit).
- Mobile deep-link and return-URL handling beyond `returnPath.ts`, and Sentry configuration for the console.
- Row-level security of the tables the sessions reach, which is X01.
