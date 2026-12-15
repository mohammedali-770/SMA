# WhatsApp customer login — Supabase Phone Auth + Send SMS Hook + Meta Cloud API

Customers log in with a WhatsApp one-time code — **this is the only customer
login path, and it accepts Saudi mobile numbers only.** **Supabase Auth (GoTrue)
is the sole login authority**: it generates the OTP and issues the session.
WhatsApp is only the *delivery channel* for the code Supabase generated.
Admin/staff login is unchanged (email + password, web console). Everything ships
**disabled by default**.

## 0. The two customer-facing rules

1. **WhatsApp only.** The customer app has no email/password sign-in or sign-up.
   `auth.signIn` / `auth.signUp` no longer exist in `apps/mobile/src/services/api.ts`.
   If WhatsApp login is not enabled, the login screen says so instead of offering
   another way in.
2. **Saudi (+966) only.** Every number resolves to `+9665XXXXXXXX` or is
   rejected. Enforced in three places:
   - `apps/mobile/src/lib/phone.ts` — client normalizer + the `+966` field UI.
   - `_shared/whatsapp.ts` `normalizeSaudiPhoneE164` — used by
     `auth-send-sms-whatsapp` (login). It was also used by `whatsapp-send-otp` /
     `whatsapp-verify-otp` (phone verification) until their source was removed
     on 2026-12-15 (§9). **This is the enforcement point** — a client can be
     bypassed; the hook cannot.
   - The hook still fails closed on anything that isn't a KSA mobile.

   Every Saudi input pattern is accepted and folded to the same canonical
   string: `05XXXXXXXX`, `5XXXXXXXX`, `9665…`, `009665…`, `+9665…`, the country
   code with the trunk `0` left in (`+96605…`), spaces / dashes / parentheses,
   and Arabic-Indic digits (`٠٥…` / `۰۵…`). All `5X` operator ranges are allowed
   — no operator-prefix allow-list, because CITC keeps allocating new ones.
   Saudi landlines, foreign numbers and wrong lengths are rejected.

---

## 1. Supabase project (confirmed)

- **Ref:** `wxfmmnihidsdyemasstf`
- **URL:** `https://wxfmmnihidsdyemasstf.supabase.co`

This is the live "spicy-meal-ordering" project: it holds all data + every prior
migration and is hardcoded in `apps/mobile/eas.json` (all three build profiles).
The alternative `bllvfmgrxymetzaewvcs` **does not exist** in this account
(verified via the Supabase API), so it was a typo. All work here targets
`wxfmmnihidsdyemasstf`.

---

## 2. Final login architecture

```
Customer app                         Supabase Auth (GoTrue)          Edge Fn: auth-send-sms-whatsapp        Meta WhatsApp Cloud API
 │                                        │                                    │                                    │
 │ 1. signInWithOtp({ phone })  ───────▶  │                                    │                                    │
 │                                        │ 2. generate OTP (Supabase owns it) │                                    │
 │                                        │ 3. Send SMS Hook (Standard Webhooks signed) ─▶ verify signature         │
 │                                        │    body { user:{phone}, sms:{otp} }│ 4. take OTP from payload            │
 │                                        │                                    │ 5. POST auth template ───────────▶ │ delivers code on WhatsApp
 │                                        │ ◀─ 200 {} (or {error})             │                                    │
 │ 6. customer reads code                 │                                    │                                    │
 │ 7. verifyOtp({ phone, token,           │                                    │                                    │
 │      type:'sms' })          ─────────▶ │ 8. validate → REAL session         │                                    │
 │ ◀───────── session ────────────────────│ 9. handle_new_user trigger makes a 'customer' profile               │
```

Key guarantees:
- The login code is **never** generated in our code and the custom
  `otp_challenges` table is **never** consulted for login.
- `verifyOtp` returns a genuine GoTrue session, persisted by the existing mobile
  session handling (AsyncStorage). No fake/local session is ever minted.
- The Meta access token lives only in the Edge Function request header — never in
  the app, git, logs, or any client response. OTP is never logged.

---

## 3. Files changed / added

**Edge Functions (`supabase/functions/`)**
- `auth-send-sms-whatsapp/index.ts` — **NEW.** The Send SMS Hook.
- `_shared/authHook.ts` + `_shared/authHook.test.ts` — **NEW.** Standard-Webhooks
  signature verification + payload parsing (pure, unit-tested).
- `_shared/whatsappSend.ts` — added `deliverOtpTemplate()` (Meta POST + log only,
  no challenge) reused by the hook; `sendOtpViaWhatsApp` refactored onto it.
- `whatsapp-test-config/index.ts` — status now also reports `login_enabled` +
  `send_sms_hook_secret_set`.
- `config.toml` — registered `[functions.auth-send-sms-whatsapp] verify_jwt=false`.
- `README.md` — documented the new hook + relabeled send/verify as *secondary*.

**Database (`supabase/migrations/`)**
- `20260710150000_whatsapp_login.sql` — `handle_new_user` also seeds
  `phone_verified` for phone signups; new `on_auth_user_phone_confirmed` trigger
  syncs `phone_verified` when a phone is confirmed (role never touched); adds the
  `whatsapp_login_enabled` + `otp_default_language` config keys.
- `20260710150100_whatsapp_login_status_rpc.sql` — `whatsapp_login_enabled()`
  anon-safe boolean feature flag for the pre-login app.

**Mobile app (`apps/mobile/`)**
- `src/services/api.ts` — `auth.signInWithPhone`, `auth.verifyPhone`,
  `auth.whatsappLoginAvailability`. Email/password `signIn`/`signUp` **removed**.
- `src/features/auth/loginAvailability.ts` (+ test) — **NEW.** The tri-state
  readiness contract and the send-outcome helper (see §6.1).
- `src/lib/phone.ts` (+ `phone.test.ts`) — Saudi-only normalizer:
  `toSaudiE164` / `toSaudiNational` / `isSaudiMobile` /
  `sanitizeSaudiNationalInput` / `formatSaudiE164` (mirrors the server).
- `src/components/SaudiPhoneInput.tsx` — **NEW.** Fixed `+966` prefix + the
  9-digit national part; absorbs any pasted Saudi form. Shared by login and
  profile verification.
- `src/features/auth/PhoneOtpLogin.tsx` — WhatsApp login screen (Saudi field).
- `src/features/auth/LoginScreen.tsx` — WhatsApp only; shows an "unavailable"
  card when the feature flag is off (no email path to fall back to).
- ~~`src/features/profile/VerifyPhoneWhatsApp.tsx`~~ — same Saudi field. **Deleted 2026-09-02** (see "The customer-facing surface is gone" below); no file by this name exists.
- `src/i18n/strings.ts` — WhatsApp/Saudi login strings (en/ar); the email-auth
  strings are gone.

**Web admin (`src/`)**
- `components/admin/IntegrationCard.tsx` — WhatsApp spec gains the login toggle
  (`whatsapp_login_enabled`), `otp_default_language`, and the write-only
  `send_sms_hook_secret`.
- `components/admin/WhatsAppOtpPanel.tsx` — login-readiness indicators.
- `lib/api.ts` — `WhatsAppOtpStatus` gains the two login fields.

---

## 4. Supabase Auth dashboard settings you must configure

In the Supabase dashboard for `wxfmmnihidsdyemasstf`:

1. **Authentication → Providers → Phone:** enable **Phone** auth. You do NOT need
   a Twilio/etc. provider — the Send SMS Hook replaces it. (If the dashboard
   requires a provider selection, choosing the hook path is enough.)
2. **Authentication → Hooks → Send SMS hook:** enable it and point it at the
   Edge Function:
   `https://wxfmmnihidsdyemasstf.supabase.co/functions/v1/auth-send-sms-whatsapp`
   Supabase generates a **hook secret** in the form `v1,whsec_…`. Copy it.
3. (Recommended) Set OTP length to 6 and a 5-minute expiry to match the template.
4. Rate limits: keep Supabase's phone OTP rate limits on (defense in depth).

The hook secret goes into the app (step 6 below), not into git.

---

## 5. Meta WhatsApp Cloud API settings you must configure

1. Create/verify a **WhatsApp Business** app + phone number (Meta Business Mgr).
2. Create an approved **Authentication** template (with the **copy-code** button)
   in each language you serve — e.g. `otp_code_en` (en_US) and `otp_code_ar` (ar).
3. Get: **Phone Number ID**, a **permanent Access Token** (System User token), and
   optionally the **WABA ID**.
4. (Only for delivery-status webhooks — not required for login) the existing
   `whatsapp-webhook` function + App Secret + verify token.

   > **Delivery-status logging could fail silently, fixed in source 2026-09-02.**
   > `whatsapp-webhook` awaited `admin.rpc('record_whatsapp_message', …)` without
   > destructuring its result. supabase-js RESOLVES with `{ error }` rather than
   > throwing, so an RPC that failed on every single delivery report would have
   > been caught by neither the surrounding `catch` nor the `{status:'ok'}` 200 —
   > `whatsapp_message_logs` could have been 100% lossy while the function looked
   > perfectly healthy. The result is now checked and a failure is `console.error`'d
   > through `syncLogOutcome`, which keeps only the Postgres code and a bounded
   > message, so **no recipient phone number can reach the log line**.
   >
   > The **200 is deliberate and unchanged**: an authenticated event we could not
   > store is still an event we accepted, and making Meta retry it would not help.
   > Pinned by `_shared/webhookReliabilityWiring.test.ts`.
   >
   > **DEPLOYED 2026-09-02 as version 3** (v2 → v3), on explicit owner approval,
   > `verify_jwt` preserved at `false`. Nothing about signature verification, the
   > App Secret, the verify token or the login path was touched. The bundle was
   > scoped to the change: the shared modules were re-sent unchanged after
   > confirming the three symbols this handler reaches — `hmacSha256Hex`,
   > `timingSafeEqual`, `sanitizeProviderResponse` — are **byte-identical** to the
   > deployed copies, so the diff is the new `index.ts` plus `_shared/syncLog.ts`.
   > The bundle was read back afterwards and `index.ts` is byte-identical to the
   > merged source.
   >
   > **AND THE DEPLOY SURFACED SOMETHING THIS DOCUMENT DID NOT RECORD: the POST
   > path has never been able to work.** An unsigned `POST` returns **503
   > `webhook not configured`**, not 401 — because `integration_settings` for
   > `provider_type='whatsapp'` has **no `app_secret` key** (verified read-only;
   > key presence only, no value read). The handler fails closed on a missing App
   > Secret, correctly, so *every* Meta delivery-status callback has been rejected
   > with a 503 for as long as the row has been in this state.
   >
   > **This is pre-existing, not caused by the deploy** — the 503 branch is
   > byte-identical in the v2 code that was running before. It also explains a
   > figure that would otherwise mislead: `whatsapp_message_logs` holds 30 rows,
   > and all of them come from the *send* paths (`whatsapp-send-otp`,
   > `auth-send-sms-whatsapp`) calling `record_whatsapp_message` directly. None
   > came from this webhook.
   >
   > So the reliability fix that just shipped here is **correct but currently
   > unreachable**: the RPC-result check it adds runs only after a valid
   > signature, and no request gets that far. It becomes live the moment
   > `app_secret` is configured. See `docs/OWNER_ACTIONS.md` §25.
   >
   > The GET path is unaffected and works: `webhook_verify_token` IS present, and
   > a GET with a wrong token correctly returns 403 without echoing the challenge.

---

## 6. Admin: turn it on (once 4 + 5 are done)

Admin Dashboard → Integrations → **WhatsApp OTP (Meta Cloud API)** card:

- Public: `graph_api_version` (`v21.0`), `phone_number_id`, template names +
  languages, **`otp_default_language`** (`en`/`ar`), **Enable WhatsApp customer
  LOGIN** (`whatsapp_login_enabled`) = ON.
- Secret (write-only): `access_token`, **`send_sms_hook_secret`** (the `v1,whsec_…`
  from Supabase step 2), and (for the webhook) `app_secret` / `webhook_verify_token`.
  Secrets **merge** on save — you can add the hook secret later (typing only that
  field) without re-entering the Meta secrets; existing keys are preserved.
- Flip the card's master **enabled** switch ON.

Login only activates when **all** of: provider enabled + `whatsapp_login_enabled` +
`phone_number_id` + `access_token` + **`send_sms_hook_secret`** + the template for
the configured `otp_default_language` are present, AND Phone Auth + the Send SMS
Hook are enabled in the dashboard. Until then the `whatsapp_login_enabled()` flag
returns false and the app shows "WhatsApp login isn't available right now" —
**there is no email fallback any more, so customers cannot log in until this is
switched on.** Treat the flag as a launch gate, not a preference.

### 6.1 The flag is a hint; the hook is the gate (tri-state)

`auth.whatsappLoginAvailability()` returns **three** values, never a boolean:

| Value | Meaning | Login screen renders |
| --- | --- | --- |
| `enabled` | flag read, genuinely ON | phone form |
| `disabled` | flag read, genuinely OFF | "unavailable" card |
| `unknown` | flag **could not be read** (network / RPC / RLS error, or a non-boolean payload) | phone form |

Only a **confirmed** `disabled` hides the form. This matters because WhatsApp is
the only way in: if an unreadable flag were collapsed into "off", a single
transient status-RPC blip would show every customer the unavailable card even
though login works perfectly. `readLoginFlag` therefore never rejects and never
maps a failure to `disabled`.

Rendering the form on `unknown` is safe because the client was never the
authority. `auth-send-sms-whatsapp` fails closed and returns 503 "WhatsApp login
is temporarily unavailable" when `whatsapp_login_enabled !== true`, so
`signInWithOtp` rejects and `requestLoginCode` reports `failed` — the customer
sees the server's reason and is never advanced to the code step. Worst case on a
flag-read failure is one honest error message instead of a total lockout.

Covered by `src/features/auth/loginAvailability.test.ts` (18 tests: flag ON, flag
OFF, RPC/RLS/network read failure, and server rejection while login is really
off).

> Stronger option: instead of storing `send_sms_hook_secret` in `secret_config`,
> set it as the Edge Function env var `SEND_SMS_HOOK_SECRET` (and the OTP pepper as
> `WHATSAPP_OTP_HMAC_SECRET`). The function prefers env vars when present.
>
> **Caveat:** the pre-login readiness flag `whatsapp_login_enabled()` runs in SQL
> and **cannot see Edge Function env vars**. If you use the env-var path and leave
> `secret_config.send_sms_hook_secret` empty, the flag stays `false` — and since
> WhatsApp is now the only login path, the app shows the "unavailable" card even
> though the hook itself would work. In that setup you **must** also store the
> hook secret in `secret_config` (the app never reads it — the flag only checks
> presence).

---

## 7. Admin/staff login impact

**None.** The web Admin Dashboard login (`src/components/AuthScreen.tsx`) is
email/password only and was not touched. There is no WhatsApp login on the admin
screen. Existing admin/accountant accounts keep working exactly as before.

### 7.1 `whatsapp-test-config` now requires AAL2, not just the admin role

Nothing about **customer** login changed here. This is about the admin diagnostics
endpoint behind the WhatsApp card — the one that reads the provider's readiness and
sends a test OTP.

It used to authorize the way three sibling admin functions did — `staff-accounts`,
`email-test-config` and `payment-test-config` (*corrected 2026-11-26: it was
"still-frozen" when this was written; its admin gate was fixed on 2026-08-24 under
the narrow exception recorded in CLAUDE.md §6, and its deploy is a separate
approval*):

```ts
if (!profile || profile.role !== 'admin') return json({ error: 'forbidden' }, 403);
```

That checks the **role** and not the MFA assurance level. Everywhere in SQL, admin
authority is `is_admin()` = role `admin` **and** `jwt_has_aal2()`
(`20260810142000_staff_mfa_aal2.sql`). An administrator signed in with email and
password but without completing TOTP therefore passed this gate while every RLS
policy and admin RPC refused them — and `whatsapp-test-config` then works through
the **service-role** client, which bypasses RLS. At AAL1 that endpoint could read
`integration_settings` readiness and fire a real WhatsApp template send.

It now calls `public.is_admin()` **as the caller** and judges the answer with the
shared pure predicate in `supabase/functions/_shared/adminAuth.ts`:

```ts
const caller = userClient(authHeader);
const { data: { user } } = await caller.auth.getUser();
if (!user) return json({ error: 'unauthorized' }, 401);
const { data: profile } = await admin.from('profiles').select('role')…
const { data: isAdmin, error: adminErr } = await caller.rpc('is_admin');
const gate = decideAdminAuthorization({ data: isAdmin, error: adminErr }, profile?.role);
if (!gate.allowed) return json({ error: gate.error, code: gate.code }, gate.status);
```

Three details that are deliberate rather than incidental:

- **Postgres decides, not TypeScript.** Decoding `aal` from the JWT here would be a
  second implementation of the predicate in a second language with nothing in CI
  comparing them, so the next auth migration would diverge silently. PostgREST also
  populates `request.jwt.claims` only after verifying the signature, so a forged
  token cannot reach the comparison — a property a local decode does not have.
- **The gate sits *after* `getUser()`.** `supabase-js` falls back to sending the
  anon key when a session refresh fails, so gating earlier would report an expired
  session as "two-factor required" and send the admin to the wrong remedy.
- **The new failure mode is `403` with `code: 'mfa_required'`**, distinct from the
  plain `forbidden` a non-admin gets. The admin console surfaces the `error`
  sentence verbatim, so it reads as an instruction to complete the two-factor step.

**Executed, not only read (added 2026-12-14, audit F-DYN-deno-001).**
`_shared/whatsappTestConfigHandler.test.ts` runs the real handler over fakes and
asserts each refusal above (no user, `forbidden`, `mfa_required`, a failed
`is_admin()`) reaches no Meta request. Every `fetch` is stubbed and nothing is
sent. `_shared/whatsappSendOtpHandler.test.ts` and
`_shared/whatsappVerifyOtpHandler.test.ts` did the same for the two
phone-verification functions; they were removed with those functions on
2026-12-15 (§9).

**Who this affects.** The admin console already demands TOTP at sign-in
(`StaffMfaGate`), so the normal UI path is unchanged. It bites an admin account
with no enrolled TOTP factor calling the function directly. As of 2026-08-23 one of
the two admin accounts has no verified factor *(a dated measurement; not re-read)*.

**Not live yet** *(as written 2026-08-23; deployed since, corrected 2026-11-26)*.
The deployed `whatsapp-test-config` was v2 from 2026-07-09 and predated this
change; redeploying it was a separate owner approval. It was redeployed as v3 on
2026-08-23 ([`OWNER_ACTIONS.md`](OWNER_ACTIONS.md) §16, row 6) and again as v6 on
2026-11-13 (the redeploy list below).

`auth-send-sms-whatsapp`, `whatsapp-send-otp`, `whatsapp-verify-otp` and
`whatsapp-webhook` are **untouched** — none of them is admin-gated, and the customer
login path in §2 is unaffected in every respect.

---

## 7.2 Rate limiting on the login path (added 2026-08-31)

**What was unprotected.** There are two OTP senders in `_shared/whatsappSend.ts`:

| sender | limiting |
| --- | --- |
| `sendOtpViaWhatsApp` — phone **verification** | `otp_begin_send`: cooldown / hourly / daily |
| `deliverOtpTemplate` — the raw sender | **none** |

`auth-send-sms-whatsapp` — the Send SMS Hook every real customer login goes
through — called `deliverOtpTemplate` **directly**. So login had no per-phone
cooldown, no per-IP cap and no daily ceiling in our code. The only throttle was
Supabase Auth's own project-wide SMS limit, which is dashboard state and **not
verifiable from the repository**. Every attempt is a **billable** Meta
authentication-template message.

### A reservation, not a check — and the first attempt got this wrong

The first version of this fix counted rows in `whatsapp_message_logs`. That table
is written **after** the Meta POST returns, so under concurrency every request in
a burst reads the same pre-send history, every one sees room, and every one sends.
It was documented as "a check, not a reservation" that "bounds the rate". Review
pointed out that under a burst it bounds *nothing*, which is correct — it would
have shipped a limiter that fails exactly when it is needed.

The budget is now consumed **before** the send:

1. `pg_advisory_xact_lock(hashtext(phone))` — serialises callers for the **same
   number only**, so two different customers never contend;
2. count reservations in the window;
3. refuse, or **insert the reservation** and return its id.

Steps 2 and 3 are inside the lock, so count-then-insert cannot interleave. The
lock is transaction-scoped: it releases on commit *or* rollback, so a failed call
cannot wedge a number.

`otp_release_send` hands the budget back when delivery fails — otherwise a Meta
outage would burn every customer's daily quota while delivering nothing. Bounded
residual risk, stated rather than hidden: someone who can reliably force delivery
failure for **one** number can retry that number freely. It costs our API calls,
not delivered messages, and cannot reach any other number.

### The budget is shared, in both directions

The first version claimed counting both message types stopped an attacker
alternating between the senders. It did not: `otp_begin_send` counted
`otp_challenges` and never saw login sends, so a caller could spend the login
allowance and then a **separate** verification allowance. The test asserted only
the direction that happened to work.

Both senders now take their limits from `otp_send_reservations`, under the same
per-phone lock. The suite asserts **both** directions.

**One deliberate asymmetry:** `otp_begin_send` does **not** release. That path has
always consumed budget at challenge creation rather than on delivery success, and
changing that is a behaviour change to a live path — not something to fold into a
rate-limit fix.

### What is actually tested

`supabase/tests/otp_login_rate_limit_test.sql` asserts nine properties, including
the boundary (4 against a cap of 5 allowed, the 5th refused), release being
id-scoped and idempotent, and the shared budget both ways.

The concurrency case uses **dblink for a genuine second session**: session A
reserves inside an open transaction and holds the lock; session B attempts the
same number with a short `lock_timeout` and must time out. An earlier draft seeded
*committed* rows instead — which passes with or without the lock, and so proved
nothing. Removing the lock now makes the suite fail with `NOT_SERIALISED`.

**That suite would have skipped in CI.** Five suites read
`test.dblink_conninfo`, nothing set it, and each opens with a loud `SKIP` when it
is absent — so every concurrency guarantee in this repository has been skipping
since it was written, reporting the same green as a passing suite.
`.github/sql-ci/run.sh` now hands each suite a conninfo for its own clone. All
five run; none skip.

**The handler's half was tested by nothing until 2026-11-11.** The suite above
proves the budget in SQL. Nothing pinned that `auth-send-sms-whatsapp` actually
uses it: reserve before the send, 503 on a limiter error, 429 on a refusal,
release on a failed send. Deleting or reordering that block passed every test and
`deno check`. `_shared/whatsappLoginSendWiring.test.ts` now pins all four at source
level; see [the 2026-11-11 section](#the-meta-send-now-has-a-3-second-deadline-2026-11-11).

### Ordering, when this is applied and deployed

Apply the migration **first**. It defines the RPCs `auth-send-sms-whatsapp`
calls.

**CORRECTED 2026-09-01 — this paragraph, and the migration's own header, said the
apply implies TWO deploys, `auth-send-sms-whatsapp` and `whatsapp-send-otp`. It
implies ONE.** The reasoning behind the second was that `otp_begin_send` changed,
but a function body changing server-side does not require redeploying its caller:
the signature is byte-identical, so the deployed call still binds and simply
executes the new body. `whatsapp-send-otp` is not modified by this work at all —
it does not appear in PR #301's diff, and the bundle deployed in Production
already contains the unchanged 13-argument `admin.rpc('otp_begin_send', …)` call
in `_shared/whatsappSend.ts`. Redeploying it would have been a production write
that changed nothing.

On first apply the reservation table is empty, so per-phone limits reset once.

### STATUS 2026-09-02 — APPLIED and DEPLOYED. The login path is now rate-limited.

`20260831130000_otp_login_rate_limit` was applied to Production on **2026-09-01 at
12:46:15 UTC** (live version `20260901124615`, history 121 → 122; ledger row 77 in
`docs/MIGRATIONS.md`), and **`auth-send-sms-whatsapp` was deployed as version 2 on
2026-09-02**, both on explicit owner approval. *(Corrected 2026-11-26: "version 2"
is the figure recorded when this section was written. The 2026-11-13 redeploy
list below reads Production at v4, dated 2026-09-02, immediately before its v5;
the versions in between are not recorded in this document.)*

**The hole described in §7.2 is closed.** Every real customer login now reserves
against the shared per-phone budget before the Meta send. The effective limits
come from `resolveWhatsAppConfig`: **60 s cooldown** (`resend_cooldown_seconds`),
**5 per hour**, **10 per day** (*raised to 120 per day on 2026-12-09 and live in all four sending functions the same day, see "A third party can spend a customer's budget" at the end*) — shared with the phone-verification path, in both
directions.

**A refusal returns 429** with a deliberately generic message. The reason
(`cooldown` / `hourly_limit` / `daily_limit`) is **not** echoed, because telling a
caller which limit it hit reveals how much traffic a given number has already had.

**It failed OPEN on an RPC error, by design (superseded: it fails CLOSED now, see
the blockquote below).** If `otp_reserve_send` cannot be
reached, the send proceeds. A limiter that is unreachable must not become an
outage of the entire login system — the trade is a temporary loss of limiting, not
a loss of login.

> **Superseded in source 2026-09-14: the limiter now fails CLOSED** (see the
> section of that name near the end). That change shipped as source only, and this
> document records no deploy of `auth-send-sms-whatsapp` after v2, so whether
> Production fails open or closed is not established here. The 2026-11-11 section
> says what a redeploy now carries.
>
> **Settled 2026-11-13:** Production ran v4, deployed 2026-09-02, so it failed
> OPEN until `auth-send-sms-whatsapp` v5 was deployed that day. It fails CLOSED
> now (see the redeploy list in the 2026-11-11 section).

| | |
| --- | --- |
| `otp_send_reservations` | created, RLS on, **0 policies** (deny-by-default), **0 rows** |
| `otp_reserve_send` / `otp_release_send` | created, 1 overload each, `service_role` only |
| `otp_begin_send` | redefined in place — signature byte-identical, overload count still **1** |
| exposure | `anon` and `authenticated`: no table select/insert, no execute on any of the three |
| advisors | 0 ERROR; the only finding naming a new object is the expected "RLS enabled, but no policies exist" |

**Nothing remains.** `auth-send-sms-whatsapp` was the one deploy this work
required, and it shipped on 2026-09-02 as **version 2**, `verify_jwt` preserved at
`false` (the hook is called by Supabase Auth with a Standard Webhooks signature,
not a JWT — flipping that would break every login).

**Verified after deploying, without sending anybody an OTP:**

| check | result |
| --- | --- |
| the function boots | **yes** — `GET` returns the hook-shaped `405 Method not allowed` |
| the signature gate holds | **yes** — an unsigned `POST` returns `401 Invalid signature`, at step 2, before any reservation or Meta send |
| cost of that smoke test | **zero** — `otp_send_reservations` still 0 rows, no `whatsapp_message_logs` row |
| bundle | all six files present live; the reservation call and the release call are both in the deployed `index.ts` |

The boot check is the one that mattered: the deploy bundle flattens
`../_shared/…` imports to `./…`, so a mistake there would have failed at module
load and taken every login down. A live login test was deliberately **not**
performed — it would send a billable authentication-template message to a real
customer's number.

### The verification path needs NO deploy, and is already limited

An earlier revision of this section listed `whatsapp-send-otp` as a second
required deploy. That was wrong, and the correction matters because it would have
meant a production write that accomplished nothing.

The migration replaced `otp_begin_send`'s **body** under a byte-identical
13-argument signature. A caller does not need redeploying for that — the existing
binding resolves to the new body. So the verification path did not merely keep
working; **it started using the shared reservation budget at 12:46:15 UTC, the
moment the migration was applied.** Its limits now come from
`otp_send_reservations` under the same per-phone advisory lock as the login path
will, and a verification send consumes budget the login path can see. That is live
today.

Checked three ways rather than reasoned about:

| evidence | result |
| --- | --- |
| files changed by PR #301 (`44a27cf`) | 8 files; the only Edge Function touched is `auth-send-sms-whatsapp/index.ts`. `_shared/whatsappSend.ts` and `whatsapp-send-otp/` are absent from the diff |
| the **deployed** `whatsapp-send-otp` bundle (v2), read live | its embedded `_shared/whatsappSend.ts` carries the unchanged 13-argument `admin.rpc('otp_begin_send', …)` call |
| `otp_begin_send` after the apply | overload count **1** — the signature did not fork, so nothing became ambiguous |

Return shape and reason strings (`ok` / `cooldown` / `hourly_limit` /
`daily_limit`) are unchanged, so the handler's branching is unaffected. There were
**0** `otp_challenges` rows in the preceding two days, so the one-time limit reset
at apply time throttled and freed nobody.

**One unrelated observation, recorded rather than acted on:** the deployed bundle
is not byte-identical to the repository copy — the deployed source carries no
JSDoc blocks and condensed helpers, and it was deployed 2026-08-10, before these
files first appear in git history (`624872d` adds them as new files). The exported
surface and the RPC call site match. That drift predates this work, is not caused
by the migration, and is not a reason to deploy as part of it.

Behaviour was proven on the disposable local cluster via
`supabase/tests/otp_login_rate_limit_test.sql`, **not** against Production —
exercising it live would mean writing reservation rows, which an apply approval
does not cover (§10).

## 8. Customer profile behavior

- On first phone login, GoTrue inserts `auth.users`; the `handle_new_user`
  trigger creates a `profiles` row **with role `customer`** (the column default —
  this path never sets role) and `phone_number` = the E.164 phone.
- `on_auth_user_phone_confirmed` sets `phone_verified` when the phone confirms.
- **A phone user can never become admin/accountant:** `authenticated` has no
  UPDATE grant on `profiles.role` (only `full_name`, `email`, `phone_number`), and
  neither trigger sets role. Verified against the live DB.
- Existing profiles are never overwritten (`on conflict (id) do nothing`).
- **Since `20261005120000` (written 2026-11-12, applied 2026-11-13 16:43 UTC, ledger row 111), a verified phone is
  what lets an account order.** `place_customer_order` refuses a caller whose
  profile is not `phone_verified`, with `P0001` and *"Please verify your phone
  number before placing an order."* The app shows it as *"To place an order,
  sign in with your WhatsApp number."* / «لتقديم طلب، سجّل الدخول برقم واتساب الخاص
  بك.» Every WhatsApp sign-in sets the flag, so a real customer never meets it.
  It stops two other kinds of account:
  - an email/password account. The staff console offered public sign-up until
    the same change, and that session is shared with `/app`. Such an account
    could place cash orders with no phone behind it, outside this file's per-phone
    OTP budget;
  - a phone that was never confirmed. The profile carries the number, but
    nothing proved the caller owns it.
- **Measured live 2026-11-12:** 7 customer profiles are `phone_verified` (6 also
  phone-confirmed in Auth, 1 legacy email account with the flag set). 5 are not:
  2 email-confirmed (one placed a cash pickup order on 2026-09-26, still
  `received`), 1 with an unconfirmed email, 2 with neither. Those 5 are
  refused since the apply of 2026-11-13 (the counts are the 2026-11-12 read). No staff profile is `phone_verified` and none has ever ordered.
  Whether to keep the rule for those accounts is an owner decision
  (`docs/OWNER_ACTIONS.md` §48).
- `handle_new_user` now cuts a metadata name to 80 clean characters instead of
  copying it as given, because the new profile-name bound would otherwise refuse
  the signup. A phone sign-in carries no name, so this changes nothing for one.

---

## 9. Previous phone-verification feature

**Source removed from the repository on 2026-12-15, on the owner's decision; both
functions are still DEPLOYED.** `whatsapp-send-otp` / `whatsapp-verify-otp` were
the *profile phone verification* pair. They never issued a session and were never
part of login. Neither had a caller (the table below), so the owner decided in
conversation on 2026-12-15 to remove them. That change deleted:

- `supabase/functions/whatsapp-send-otp/` and `supabase/functions/whatsapp-verify-otp/`;
- their `[functions.*]` blocks in `supabase/config.toml`;
- their handler tests, `_shared/whatsappSendOtpHandler.test.ts` and
  `_shared/whatsappVerifyOtpHandler.test.ts`.

No shared helper was removed: everything they imported from `_shared/` is still
used by `auth-send-sms-whatsapp`, `account-delete-request` or
`whatsapp-test-config`.

**Deleting the deployed functions is a separate owner action under CLAUDE.md §5**,
and the Supabase connector has no delete. The step, and how to confirm it, is in
`docs/OWNER_ACTIONS.md` §83: Supabase dashboard → Edge Functions → each function →
Delete, then each URL answers 404. Until then both remain deployed, at the
versions last recorded below (`whatsapp-send-otp` v15, `whatsapp-verify-otp` v14,
2026-12-09), with `verify_jwt = true`, and a direct call still reaches them; they
only act for a signed-in user on that user's own Auth phone.

**The database half stays, and dropping any of it is a separate future
decision.** No migration was written or edited. `otp_challenges` and the
challenge RPCs `otp_get_active_challenge`, `otp_increment_attempt` and
`otp_consume` are still called by `account-delete-request`.
**`mark_phone_verified()` now has no caller in this repository**: it was called
only by `whatsapp-verify-otp`, and it remains `service_role`-only. It was the
third comp-membership binding path (`docs/DISCOUNTS_CAMPAIGNS.md`); the other two,
`handle_new_user` and `handle_auth_user_phone_confirmed`, both fire on sign-in and
are unchanged. `whatsapp-test-config`'s test send still creates a
`phone_verification` challenge through `sendOtpViaWhatsApp`; nothing in the
repository verifies that code any longer, which was already true since
`whatsapp-verify-otp` lost its last caller.

The record below describes the pair as it stood before the removal.

### The customer-facing surface is gone (2026-09-02)

The Profile screen no longer has a "Verify phone number" card. Its entry point
was removed on **2026-08-13** in `99dc6dd` (the approved iOS UX batch), which
deleted both the import and the `{profile ? <VerifyPhoneWhatsApp /> : null}` line
but left the component file behind. That orphan — and the `whatsappOtp`
send/verify wrapper in `apps/mobile/src/services/api.ts` that only it used — were
deleted on **2026-09-02**.

**Nothing regressed, because the card had become redundant.** Every successful
OTP login sets `auth.users.phone_confirmed_at`, and the
`handle_auth_user_phone_confirmed` trigger writes `profiles.phone_verified = true`
and calls `claim_comp_membership`. A customer who can sign in is already verified.

**What this leaves, and it is worth stating plainly:**

| Function | Deployed | Callers now |
| --- | --- | --- |
| `whatsapp-send-otp` | yes (v2) | ~~the admin console's test-send (`src/lib/api.ts`)~~ **none in this repository** (corrected 2026-11-11: that test send calls `whatsapp-test-config`, which sends through `sendOtpViaWhatsApp` itself) |
| `whatsapp-verify-otp` | yes (v2) | **none** |

*Versions superseded 2026-11-18: both functions were redeployed for the API-key
switch-over, `whatsapp-send-otp` v5 → v6 and `whatsapp-verify-otp` v5 → v6. The
callers column is unchanged. See the redeploy list below.*

`whatsapp-verify-otp` is now a deployed function with no caller anywhere. It was
deliberately **not** deleted: removing a deployed Edge Function is an owner action
under CLAUDE.md §5, and it backs `mark_phone_verified()` — the third of the three
comp-membership binding paths (`docs/DISCOUNTS_CAMPAIGNS.md`). The other two
(`handle_new_user`, `handle_auth_user_phone_confirmed`) both fire on login, so
comp binding still works; what is gone is the redundancy, not the mechanism.

Both now use `normalizeSaudiPhoneE164`, so profile verification follows the same
Saudi-only rule as login. `whatsapp-test-config` (admin diagnostics send) and
`account-delete-request` (re-verifies a phone already stored on the profile)
deliberately keep the country-agnostic `normalizePhoneE164`: the admin test send
must be able to target any number, and account deletion must never be blocked by
the shape of the phone already on the profile.

---

## 10. Tests & checks run

- `vitest run` — **135 passed** (incl. new `authHook.test.ts`: 14 tests covering
  signature accept/reject, tamper, replay-window, missing-secret fail-closed, and
  payload parsing).
- Web `tsc --noEmit` — clean. Mobile `tsc --noEmit` — clean. `vite build` — clean.
- Live DB guarantees (read-only): role default = `customer`; `authenticated`
  cannot update `role`; `otp_challenges` and `integration_settings` have **zero**
  anon/authenticated grants (OTP hashes + Meta token never client-readable).
- Edge Functions deployed to prod *(as of 2026-07-10; later versions are in the STATUS 2026-09-02 block
  and the "Redeploy list")*: `auth-send-sms-whatsapp` (v1, verify_jwt=false),
  `whatsapp-test-config` (v2). Provider + login stay disabled *(that was the
  2026-07-10 state)*.

---

## 10a. Credential and channel health — read from Meta, 2026-09-07 (UTC)

`GO_LIVE_READINESS.md` carried X7 for weeks partly on an **inference**: the
`integration_settings` row was 59 days old and a standard Meta token lapses at 60,
so the credential *might* have been hours from expiry. It is not. This is what Meta
itself reports.

| Question | Answer |
| --- | --- |
| Token type | **`SYSTEM_USER`** — permanent by construction |
| `expires_at` / `data_access_expires_at` | **`0` / `0`** — never |
| `is_valid` | **true**, on app `SpicyMealWA` |
| Scopes | `whatsapp_business_messaging`, `whatsapp_business_management` (+ management extras) |
| `spicymeal_otp_en` / `_ar` | **APPROVED**, category `AUTHENTICATION` — 2 templates on the account, **0 not approved** |
| Sending number | `1165712249955347` — **is** the configured `phone_number_id`, not a sibling |
| Number status | **`CONNECTED`**, `account_mode: LIVE`, `quality_rating: GREEN`, `name_status: APPROVED`, PIN enabled |

**`code_verification_status: EXPIRED` is benign, and was checked rather than waved
through.** It describes the onboarding verification code, not live registration;
`status: CONNECTED` with `account_mode: LIVE` is the field that decides whether a
send succeeds. Do not re-raise it as a defect without new evidence.

**How this was read, because the method is the reusable part.** The access token was
interpolated into the request **inside Postgres** — `net.http_get` with the URL built
from `integration_settings` in the same statement — so the secret never entered a tool
call, a shell command, a transcript or this repository (CLAUDE.md §9). `debug_token`
is read-only: it sends no message and consumes no messaging quota. Afterwards the
pg_net tables were searched **by predicate** for the token rather than by eye:
**0 rows retain it.** The same technique generated the alert-dispatch Vault secret
(`OWNER_ACTIONS.md` §28); prefer it over any flow that puts a live credential on a
command line.

**What this does NOT establish.** No message was sent, so the end-to-end path is
still unexercised: the last real `auth_login` OTP was **2026-08-21** and
`otp_send_reservations` is empty, meaning `auth-send-sms-whatsapp` **v2** (deployed
2026-09-02) has never carried a real login, and neither has its rate limiter. One
real sign-in on a real handset remains owed before launch. X1's Auth test-OTP entry
deliberately **bypasses** this path and does not substitute for it.

Re-read this table if the WhatsApp row is ever edited, if the number is moved between
WABAs, or if the System User is rotated — all three invalidate it.

## 11. Remaining risks / notes

- **No legacy accounts to migrate.** *(As decided at the July launch; not true
  of later data: §8 measured 12 customer profiles on 2026-11-12, 5 of them not
  phone-verified.)* Confirmed by the owner: there were no
  existing customer accounts to preserve. Any test/unused accounts left over are
  not required, so no email→phone linking or profile reconciliation is needed.
  Nothing is auto-merged and nothing is deleted by this change.
- **No fallback:** if WhatsApp login is off or misconfigured, customers cannot
  log in at all. The Send SMS Hook fails closed by design, so verify the whole
  chain (§12) before flipping the flag. **Still true as of 2026-09-07** —
  `sms_otp_fallback_enabled=false` and the SMS provider row is `sandbox`/disabled —
  and it is what makes §10a's health check worth repeating rather than assuming:
  there is no second door.
- **Saudi mobiles only, by design.** There is no country picker; a non-Saudi
  number cannot be used to sign up or log in.
- Meta template approval can take time — do not flip `whatsapp_login_enabled`
  ON until the templates are approved and tested end-to-end.

### If a future account ever does need linking
Do it **server-side** for a *signed-in* user via GoTrue admin
`updateUserById({ phone })` (or the `phone_change` flow) — that keeps one
`auth.uid()` and one profile. Never merge by writing `profiles` directly.

---

## 12. Exact manual steps before enabling in production

1. Supabase dashboard → enable **Phone** auth.
2. Supabase dashboard → **Send SMS hook** → enable → URL =
   `…/functions/v1/auth-send-sms-whatsapp` → copy the `v1,whsec_…` secret.
3. Meta → create WhatsApp app + phone number → get Phone Number ID + permanent
   Access Token.
4. Meta → create + get approval for the **Authentication** templates (EN/AR, with
   copy-code button).
5. Admin Dashboard → WhatsApp card → fill public + secret fields (incl. the hook
   secret), set `whatsapp_login_enabled` ON, set the card **enabled** ON.
6. Verify: admin panel "WhatsApp customer login" shows **Login enabled = Yes** and
   **Send SMS Hook secret = Yes**; the login screen shows the `+966` field
   instead of the "unavailable" card.
7. Test end-to-end with a real Saudi number, then announce to customers.

Because there is no email fallback, steps 1–6 are a hard prerequisite for
customers being able to log in at all — not an enhancement.

## The login send limiter now fails CLOSED (2026-09-14)

`auth-send-sms-whatsapp` reserves against the shared per-phone budget before it
asks Meta to deliver. Until 2026-09-14 an **error** from `otp_reserve_send` was
swallowed and the send proceeded with **no budget check at all**, on the stated
reasoning that "a limiter that cannot be reached must not become an outage of
the entire login system".

That reasoning does not survive looking at where the call sits.
`resolveWhatsAppConfig`, one step earlier, reads `integration_settings` through
the *same* admin client and already returns 503 if it cannot. So by the time
control reaches the reservation, Postgres is known reachable — the
general-outage case the comment feared was already handled upstream, and failing
open bought availability that was not at risk.

What an RPC error actually means here is that something specific is wrong with
the limiter: a missing function, a revoked grant, a changed signature. In that
state the right answer is to stop, because this reservation is the **only**
per-phone throttle on a live, billable Meta channel. An attacker able to induce
one RPC error would otherwise have removed rate limiting from customer login
entirely — a worse outage than a login pause, and an invisible one.

The customer sees a generic "temporarily unavailable"; the function logs the
limiter's own error code distinctly, so an operator can tell "the limiter is
broken" apart from "WhatsApp login is switched off".

**The verification path was already correct.** `_shared/whatsappSend.ts` does
`if (beginErr) return 'error'` and sends nothing. Only the login hook was the
outlier, which is why this went unnoticed.

## The Meta send now has a 3-second deadline (2026-11-11)

`deliverOtpTemplate` in `_shared/whatsappSend.ts` sent to the Meta Graph API with
no timeout. It now gives up after **3 s** (`WHATSAPP_SEND_TIMEOUT_MS`). **This is
source only.** It takes effect in a function only when that function is
redeployed; the list is at the end of this section.

### What was wrong, measured

Supabase Auth gives the Send SMS hook **5 s** for the whole invocation: *"We have
a time budget of 5s for the entire webhook invocation, including retry requests"*
(Auth Hooks guide, read through the Supabase documentation search on
2026-11-11). Nothing in the hook was bounded to fit inside it.

The real `auth-send-sms-whatsapp` handler was run locally against a stub Graph
API, with a stub PostgREST serving synthetic rows and a correctly signed hook
request. Nothing left the machine and no message was sent.

| Graph API behaviour | before | after |
| --- | --- | --- |
| answers at once (control) | `200 {}` in 14 ms | `200 {}` in 17 ms |
| accepts the connection, never answers | **still waiting at 20 001 ms**: reservation taken, no log row, nothing released | hook error 502 at **3 005 ms**: `failed` / `network_error` logged, reservation released |
| sends `200` headers, then never the body | **still waiting at 20 001 ms** | hook error 502 at **3 005 ms**: `failed` with no error code logged, reservation released |

Before the fix, the hung requests finished only because the stub closed its
socket at 20 s. In Production nothing closes it, so the function waits for the
platform's own limit. Meanwhile:

- Auth has already failed the customer's request at 5 s, so the answer the hook
  eventually computes reaches nobody;
- no `whatsapp_message_logs` row exists, so the failure is invisible;
- the reservation is held. It is released only after the send returns, so a
  customer who retries meets the 60 s cooldown and the hourly and daily caps
  although nothing was delivered. If the platform ends the function first, it is
  never released. This is read from the code, not observed in Production.

### The change

One line on the Graph fetch, `signal: AbortSignal.timeout(WHATSAPP_SEND_TIMEOUT_MS)`,
with the constant exported at 3 000. It is the only `fetch` in the module. The
hook itself did not change: the existing `catch` records the abort as
`network_error`, `deliverOtpTemplate` returns `'error'`, and the hook releases the
reservation and answers with its 502 hook error.

**What it does not bound:** the five database calls around the send go through
the service-role client and have no transport timeout of their own. A database
that stalls can still overrun Auth's budget, as before.

### Why 3 s

On the failure path the hook makes five database round trips around the send:
three before it (two reads of `integration_settings`, then `otp_reserve_send`)
and two after it (`record_whatsapp_message`, then `otp_release_send`). 3 s leaves
about 2 s for them. No retry competes for the budget. The hook answers HTTP 200
on every path it returns from, with any error in the body, and Auth retries only
a `429` or `503` status that carries a `retry-after` header.

**What those five cost in Production is not known.** Where the hook executes is
not recorded in this repository. Supabase Auth runs beside the database in
eu-central-1 (Frankfurt), which suggests the hook runs there too. From Frankfurt,
one read of `integration_settings` cost 35 ms on 2026-08-30 (the timing comment
in `order-intake`). From Mumbai the same read cost 934 ms, and five of those would
not fit in 2 s. The first real login after the redeploy, still owed (§10a),
settles it: the function's execution time is in the Supabase logs.

**How long Meta normally takes is not known either.** `whatsapp_message_logs`
records no latency. A healthy send slower than 3 s is now reported as failed and
may still be delivered (next section). The test allows at most 4 s, which already
leaves the database calls about a second.

### A timed-out send is ambiguous

Abandoning the request does not recall it. Meta may already have accepted the
message and may still deliver it. On the login path:

- the customer is told the code could not be sent, and may receive it anyway;
- the reservation is released, so they can ask again at once, and Supabase Auth
  then sends a second code. Whether Auth still accepts the first code after the
  hook reported failure has not been verified;
- the log row says `network_error`, the same code as a refused connection, so it
  cannot distinguish "never reached Meta" from "may still deliver".

A dropped connection always carried this ambiguity. The timeout bounds it; it
does not create it. On the verification paths (`sendOtpViaWhatsApp`, used by
`account-delete-request` and `whatsapp-test-config`; `whatsapp-send-otp` also used
it until its source was removed on 2026-12-15, §9), the
challenge row is written before the send, so a late code still verifies and, as
before, the budget slot is not returned.

### What pins it

`supabase/functions/_shared/whatsappLoginSendWiring.test.ts`: 10 source-level
tests in the style of `adminAuthWiring.test.ts`.

| | asserts | on the code before this change |
| --- | --- | --- |
| (a) | the Graph fetch in `deliverOtpTemplate` carries `AbortSignal.timeout(<constant>)`; the constant is a literal between 1 000 and 4 000 ms; every `fetch` in the module carries a signal | **fails** (3 tests) |
| (b) | `otp_reserve_send` is called before the only `deliverOtpTemplate` call, for the same normalized number | passes |
| (c) | a limiter error returns `hookError(503` | passes |
| (d) | `allowed === false` returns `hookError(429`, with the gate read from the RPC's own answer | passes |
| (e) | `otp_release_send` is called when the outcome is not `'sent'`, and nowhere else | passes |

(b) to (e) pin behaviour that already existed and was tested by nothing. Fifteen
scratch mutants were run against the suite and **all fifteen were killed**. They
include fail-open (the pre-2026-09-14 behaviour), a hardcoded gate, a release on
every outcome, and a reservation keyed on the raw payload phone.

The suite strips comments more strictly than `adminAuthWiring.test.ts`, which
drops only whole-line `//` comments. One mutant kept the signal only in a
trailing comment; it is killed here, and it survives the whole-line stripper.

The hook demonstration in the table above is not in CI: it needs Deno, sockets
and a stub server.

### Redeploy list

**DONE 2026-11-13, on the owner's approval, in the order below.** Each bundle was
built from the default branch at `7a79841`; `verify_jwt` as `supabase/config.toml`
sets it.

| function | before | after | checked afterwards, without sending a code |
| --- | --- | --- | --- |
| `whatsapp-test-config` | v5, 2026-08-23 | **v6**, 12:07:18 UTC | refuses `GET` and an unauthenticated call |
| `auth-send-sms-whatsapp` | v4, 2026-09-02 | **v5**, 12:32:27 UTC | `GET` 405, unsigned `POST` refused |
| `account-delete-request` | v3, 2026-07-16 | **v4**, 12:36:56 UTC | `GET` 405 from the handler; an anon `POST` 401 `Authentication required`; no header 401 from the gateway |

**The login limiter in Production now fails CLOSED.** The previous
`auth-send-sms-whatsapp` was deployed on 2026-09-02, before the 2026-09-14
change, so Production failed OPEN until v5. The 3-second send deadline and #419's
key code are live in all three. The first real login after the deploy is still
the only proof of the success path.

Supabase bundles a function's imports when it is deployed, so the fix is live
only in a function redeployed after the merge. Each redeploy is a separate
owner-approved deploy (CLAUDE.md §5). Keep `verify_jwt` exactly as
`supabase/config.toml` sets it.

| function | `verify_jwt` | reaches the Meta send | redeploy for this fix | callers in this repository |
| --- | --- | --- | --- | --- |
| `auth-send-sms-whatsapp` | `false` | yes, directly | **yes, first** | every customer login, through Supabase Auth |
| `account-delete-request` | `true` | yes (`send_otp`) | yes | the app's account-deletion flow |
| `whatsapp-test-config` | `true` | yes (`test_send`) | yes | the admin console's WhatsApp test send |
| `whatsapp-send-otp` | `true` | yes | optional | none (§9); **source removed 2026-12-15**, still deployed |
| `whatsapp-verify-otp` | `true` | **no**: it imported `getOtpPepper` only | **no** | none (§9); **source removed 2026-12-15**, still deployed |

`auth-send-sms-whatsapp` must keep `verify_jwt = false`. Auth calls it with a
Standard Webhooks signature, not a JWT, so turning verification on would break
every login. `whatsapp-verify-otp` bundles the file but never reaches the send, so
redeploying it would change nothing this fix is about.

**A redeploy ships the whole current bundle, not only this line.** What each one
carries, as far as this repository records *(written before the 2026-11-13 deploy
in the table above, which is why it speaks of a redeploy still to come; the
2026-11-13 table is the record of what was then done)*:

- `auth-send-sms-whatsapp`: last recorded deploy v2, 2026-09-02. Since then, the
  limiter's fail-closed change (2026-09-14, #371, which shipped as source only)
  and the API-key preparation in `_shared/apiKeys.ts` and `_shared/supabaseClient.ts`
  (2026-11-10, #419, inert until the new keys exist). **Unless a deploy this
  document does not record has already happened, this redeploy also switches the
  limiter from fail-open to fail-closed.** Read the live version before deploying.
- `account-delete-request`: #419's sender change for its kick to
  `account-delete-process` (`docs/SUPABASE_API_KEYS.md` §3, step 4). It is inert
  until the new keys exist. If they are created before `account-delete-process`
  is redeployed, that best-effort kick is refused and the scheduled processor
  picks the request up instead: a delay, not a lost request.
- `whatsapp-test-config` (last recorded v3, 2026-08-23) and `whatsapp-send-otp`
  (v2): every shared file changed since their last deploys, #419 included.

**2026-11-18: the three remaining WhatsApp functions were redeployed** for the
API-key switch-over (`docs/SUPABASE_API_KEYS.md` §3 "Progress"), on the owner's
word ("deploy the 9 key-switch functions"). Each was built from the default
branch at `5c78d17`, every file read back byte-identical, and `verify_jwt` is as
`supabase/config.toml` sets it:

| function | before | after | `verify_jwt` |
| --- | --- | --- | --- |
| `whatsapp-send-otp` | v5 | **v6** | `true` |
| `whatsapp-verify-otp` | v5 | **v6** | `true` |
| `whatsapp-webhook` | v6 | **v7** | `false` |

`whatsapp-send-otp` v6 carries #437's 3-second deadline on the Meta send
(`WHATSAPP_SEND_TIMEOUT_MS` in `_shared/whatsappSend.ts`). The other two change
key handling only. With this deploy, every function in the table above that
reaches the Meta send carries the deadline.

**What a check after the deploy can and cannot show.** As on 2026-09-02, a `GET`
returning the hook-shaped 405 and an unsigned `POST` returning 401 prove that the
function boots and the signature gate holds, without sending anybody a code.
Neither exercises the timeout, which would need Meta to be slow. The first real
login proves the success path.

## A third party can spend a customer's budget: the daily cap is 120 (2026-12-09)

**The residual (audit F-X05-003, F-DBM-21-S001).** The send budget is keyed on the
phone number alone, and Supabase Auth's Send SMS hook is told only the phone and
the code, never who asked: no IP address, no device, no session. So anyone who
knows a customer's number can call `signInWithOtp` for it and spend that
number's budget, and the customer is then refused with a 429 like the attacker.
Both windows roll (the last 60 minutes, the last 24 hours). With a cap of 10 per
day, ten requests, two hours apart, locked a customer out of WhatsApp sign-in
for most of a day.

**The decision (owner, 2026-12-09): a daily cap of 120.** That is 5 per hour × 24,
so the daily cap can never bind before the hourly one. An attacker can hold a
customer out for about an hour after their last burst; to keep them out all
day, they must keep sending five codes every hour. What it costs: up to **120
billable Meta authentication messages per targeted number per day**, against 10
before. The cooldown (60 s) and the hourly cap (5) are unchanged. The customer
still receives every code the attacker triggers.

Considered and not chosen: a daily cap of 30 (the lockout is the same once it is
reached, after about six hours); keeping 10 and only documenting this; and a
CAPTCHA on sign-in, which would stop automated requests at the source but needs
an app build, a CAPTCHA account and an Auth dashboard setting.

**Where it lives.** `maxPerDay` in `resolveWhatsAppConfig`
(`supabase/functions/_shared/whatsappSend.ts`), which every WhatsApp code path
passes to the reservation functions. No migration: the SQL takes the caps as
arguments. `whatsappLoginSendWiring.test.ts` pins the hourly cap at 5, the daily
cap at exactly 120 and at least 24 × the hourly one, and that the hook and the
shared sender pass these caps rather than literals of their own; four mutants
(10, 100 and 1 200 per day, and a hook literal) each fail it.

**Live since 2026-12-09.** Each function was redeployed from `2c21f23` on its
own approval: `auth-send-sms-whatsapp` v14 (customer sign-in), `whatsapp-send-otp`
v14 (phone verification), `account-delete-request` v14 (deletion re-verification)
and `whatsapp-test-config` v15 (admin test send). Every path that sends a code
now passes 120, so no path refuses a number early on the old cap of 10.
`account-delete-request` read back byte-identical by script; the other three were
compared by eye. Versions, ezbr values and probes: `docs/OWNER_ACTIONS.md` §80.

**Still open (audit F-X05-004).** The real sign-in code's length, expiry and
wrong-guess limit, and Supabase Auth's own rate limits, are dashboard settings
that this repository neither holds nor checks (§4 above only recommends values).
The owner will read them from the dashboard; they are recorded here once read.

## `supabase-js` is pinned (2026-12-09)

`_shared/whatsappSend.ts` imports `supabase-js` at exactly 2.120.0, as every
function does since audit item 20 (`docs/DEPENDENCY_ADVISORIES.md` §9). Only the
import line changed.

**Deployed 2026-12-09** on the owner's word "deploy the sign-in group":
`auth-send-sms-whatsapp` v15, `whatsapp-send-otp` v15, `whatsapp-verify-otp` v14,
`whatsapp-test-config` v16 and `whatsapp-webhook` v15, from the default branch at
`2786df5`, `verify_jwt` unchanged. All 36 bundle files read back byte-identical to
the merged source by script. Versions, ezbr values and probes:
`docs/OWNER_ACTIONS.md` §82.

