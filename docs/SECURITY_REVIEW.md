# Spicy Meal — Cybersecurity Review & Hardening (2026-07-08)

Full-code security audit + hardening pass across the web/admin frontend, the Expo
mobile app, Supabase (Postgres RLS, RPCs, migrations), Supabase Edge Functions,
the Lazywait POS integration, and the prepared Geidea payment flow. No feature,
UX, pricing, VAT, coupon, loyalty, order-flow, Lazywait-payload, payment, or admin-
permission behavior was changed except to fix a confirmed security bug.

---

> **Status of this document (2026-11-26).** This is a 2026-07 snapshot, not a
> description of the system today. Where it names a payment provider, a webhook
> check, a deploy command, a function list or a table count, read it as the
> position on its date. Current facts: the only payment provider is Moyasar, and
> its webhook (`payment-webhook`) has no HMAC; it compares a `secret_token` carried
> in the JSON body (timing-safe) and then re-fetches the payment from Moyasar
> server-to-server before confirming (`PAYMENTS.md` §2); migrations and function
> deploys are owner-approved and name their target (`MIGRATIONS.md`, `DEPLOY.md`),
> and **`supabase db push` is PERMANENTLY FORBIDDEN against Production** (CLAUDE.md
> §8); `vercel.json` sets a Content-Security-Policy and the standard security headers;
> customer sign-in is Supabase Auth phone OTP with `auth-send-sms-whatsapp` as its
> Send SMS hook, with a fail-closed OTP rate limiter (`WHATSAPP_LOGIN.md`);
> `whatsapp-send-otp` and `whatsapp-verify-otp` are not on the sign-in path; their
> source was removed from the repository on 2026-12-15, and both stay deployed until
> the owner deletes them (`WHATSAPP_LOGIN.md` §9, `OWNER_ACTIONS.md` §83).
> *(Corrected 2026-12-10, audit F-DELTA-23-001: this named all three as the sign-in
> path. Updated 2026-12-15 for the removal.)*

> **CORRECTION (2026-11-12) — the payment provider.** This audit describes "the
> prepared Geidea payment flow". On 2026-11-11 the owner chose **Moyasar**
> (CLAUDE.md §6), and the branch `feat/moyasar-only-20261111` removes the Tap and
> Geidea code. So **L-2** and the Geidea `apiPassword` in §10 describe code that
> no longer exists, and the `payment-initiate` rate-limit note in §11 now concerns
> Moyasar invoice creation. Online payment was off on 2026-11-11 (read-only).
> The `payment/return.tsx` deep-link finding under "What the audit deliberately
> did not touch" is no longer held back by a freeze. **Whether the Moyasar-only
> change closes it was not checked**: this audit does not describe the finding,
> and that file changed by 11 lines on the branch. The findings below are kept as
> the 2026-07-08 snapshot. Payment detail now: [`PAYMENTS.md`](PAYMENTS.md).

> **CORRECTION (2026-08-23) — `push-dispatch` is no longer what this audit describes.**
> Four places below (§4, §8, §9, and the closing risk list) call `push-dispatch`
> an inert `501` stub with `verify_jwt=false` and no caller auth, and ask for a
> gate "before it is implemented". It was implemented and **enabled by the owner
> on 2026-08-17**; it has reached real customer devices since. It did gain a
> caller gate, but that gate checked the profile role only, not the MFA assurance
> level, so an administrator on an AAL1 session could send an unrecallable
> broadcast.
>
> **That is now fixed in Production.** The gate asks Postgres for `is_admin()`
> (role **and** AAL2), the same predicate every RLS policy uses. Owner-approved
> and deployed 2026-08-23: `push-dispatch` **v4** at 11:57:36 UTC, alongside
> `staff-accounts` v2, `email-test-config` v2 and `whatsapp-test-config` v3, all
> of which carried the same defect. `verify_jwt = false` is preserved on
> `push-dispatch`, so the service-role callers (`order-intake`,
> `lazywait-webhook`) are unaffected. The live AAL1 broadcast path is closed.
>
> The rate-limiting recommendation in §4 still stands and is still open.
> Current state of record: [`OWNER_ACTIONS.md`](OWNER_ACTIONS.md) §16 and
> CLAUDE.md §7. The findings below are preserved as the 2026-07-08 snapshot they
> were, not corrected in place.

---

## 1. Executive summary

The codebase has a **strong, deliberately security-conscious posture**. Money is
recomputed server-side (`place_order` is the single source of truth), secrets are
held only in `integration_settings.secret_config` (table fully revoked from the
API; only `has_secret` is ever returned), every SECURITY DEFINER function pins
`search_path`, all 20 public tables have RLS (as counted 2026-07-08), the payment
webhook authenticates its caller (a timing-safe `secret_token` comparison) and
re-fetches the payment from the provider before confirming anything, and the mobile
client is correctly configured (AsyncStorage, `detectSessionInUrl:false`, anon-only).

The audit (11-dimension multi-agent fan-out + adversarial verification, plus a
manual review of every critical path, plus Supabase's own security/performance
advisors) found **no Critical or High vulnerabilities**. It confirmed a small set
of Medium/Low/Info issues, all now fixed or documented. Every fix preserves
existing behavior (the one behavior *tightening* — the sync worker now fails
closed — has no live caller and was already mandated by the pilot runbook).

## 2. Risk rating

| Overall pre-fix | **LOW–MEDIUM** |
|---|---|
| Critical | 0 |
| High | 0 |
| Medium | 2 (coupon race, sync-worker fail-open) — **fixed** |
| Low | 4 (log amplification, upstream-error passthrough, Android cleartext, dead placeholder secrets) — **fixed** |
| Info / recommendation | CORS wildcard, CSP/headers, OTP/push rate-limit, leaked-password protection, PII retention, mobile dev-dep advisories — **documented** |

## 3. Confirmed vulnerabilities (and their fixes)

### M-1 Coupon `usage_limit` race (TOCTOU) — MEDIUM — FIXED
`validate_coupon()` reads `coupons.usage_count` with no row lock, and `place_order`
bumped the counter with an unconditional `usage_count = usage_count + 1` only after
the order insert. Concurrent checkouts of the same near-limit coupon all read the
stale count, all pass the limit check, and all redeem it → a `usage_limit`-capped
coupon can be over-redeemed (revenue loss). The loyalty path already took
`FOR UPDATE` on the profile row; the coupon row was never locked.
**Fix** (`supabase/migrations/20260708160000_sec_coupon_usage_race.sql`): redefine
`place_order` (byte-identical body — verified by diff — except this block) so the
counter bump is a **conditional** update that only succeeds while under the limit,
and the order is rejected (whole transaction rolls back) if a concurrent order
exhausted it. The `UPDATE` row-locks the coupon, serializing check-then-increment.
Valid single-use behavior is unchanged; only the racy over-limit redemption is
refused.

### M-2 `lazywait-sync` trigger auth fails open — MEDIUM — FIXED
`lazywait-sync` runs with `verify_jwt=false` (server/cron caller). Its shared-secret
gate was `if (triggerSecret && header !== triggerSecret) 401` — so when
`sync_trigger_secret` was **unset**, the check was skipped and the function was
invocable with no auth (anyone could trigger sync runs → Lazywait API load / retry
acceleration; it cannot leak data or create orders).
**Fix** (`supabase/functions/lazywait-sync/index.ts`): **fail closed** — require the
secret to be configured (503 if absent) *and* match the `x-sync-secret` header
(401 otherwise). No live caller exists (no `pg_cron` schedule; pilot not started),
and the pilot runbook already mandated the secret, so nothing breaks.

### L-1 payment-webhook stores full attacker body on signature mismatch — LOW — FIXED
`payment-webhook` (`verify_jwt=false`, internet-reachable) inserted the entire,
unbounded, attacker-controlled JSON (`request: evt`) into `integration_sync_logs`
on **every** signature-mismatch — a storage-growth / log-flooding vector on the one
insert path reachable without a valid HMAC. (It cannot mark an order paid — that
still needs a valid signature + amount match.)
**Fix** (`supabase/functions/payment-webhook/index.ts`): on mismatch, store only a
bounded snapshot (`merchant_reference_id` capped 64 chars, `status` capped 32,
`body_bytes`) instead of the full body. Ops visibility preserved; write is now
bounded. The authenticated skip/confirm paths still keep the full payload
(legitimate reconciliation data, staff-only).

### L-2 payment-initiate leaks upstream Geidea error body to client — LOW — FIXED
On a failed Geidea session creation, `payment-initiate` returned `details: result`
(the raw upstream response body) to the browser, potentially exposing internal
gateway/error detail.
**Fix** (`supabase/functions/payment-initiate/index.ts`): log the upstream detail
**server-side** (`console.error`, truncated) and return a generic error to the
client. Same error strings/status; only the internal `details` blob is removed.
The full body is still retained server-side in `payment_records.raw` on success.

### L-3 Android cleartext traffic enabled — LOW — FIXED
Root `app.json` set `expo-build-properties → android → usesCleartextTraffic: true`,
globally disabling Android's plaintext-HTTP block.
**Fix**: set to `false`. All app endpoints are HTTPS (Supabase), and the Expo dev
client handles Metro/localhost cleartext via its own debug network config, so dev
is unaffected. (The real mobile app in `apps/mobile/app.json` never set this flag.)

### L-4 Dead placeholder provider secrets shipped in the web bundle — LOW — FIXED
`src/data/initialData.ts` exported `INITIAL_PAYMENT_SETTINGS.secretKey`,
`INITIAL_SMS_SETTINGS.apiKey`, `INITIAL_NOTIFICATION_SETTINGS.apiKey` (fake
placeholder secret-shaped values) — bundled into the client and **referenced
nowhere** (dead exports).
**Fix**: removed the three dead constants and their now-unused type imports (the
same treatment already applied to `INITIAL_LAZYWAIT_SETTINGS`). Provider config
lives only in `integration_settings`; the admin UI reads the non-secret projection.

## 4. Potential risks / needs manual verification (not code-changed)

- **Loyalty/coupon require deploy to take effect.** M-1's fix ships as a migration;
  it only protects production once the migration is applied by version through the
  owner-approved workflow (`MIGRATIONS.md`).
- **`send-otp` / `push-dispatch`** are `501` placeholders with `verify_jwt=false`
  and no rate-limit/auth. Before either is implemented, add per-phone + per-IP rate
  limiting (OTP) and a caller auth gate (push). Already noted with `TODO`s in code.
- **PII retention** in `payment_records.raw` and the authenticated webhook log
  paths (full gateway payload, staff-only). Standard for reconciliation; consider a
  retention/redaction policy and row TTL before scale.
- **Branch credential store, added 2026-09-13 (`20260917120000`, not yet
  applied).** The branch reference sheet lets an administrator store credentials
  for cashier use. The posture chosen, in preference to a plaintext column with
  RLS: values live in **Supabase Vault**, so `vault.decrypted_secrets` — readable
  by `postgres` and `service_role` only, never by `authenticated` — is the store,
  and the reference table holds a pointer. The single door is a `SECURITY DEFINER`
  RPC that is **branch-scoped**, **writes an audit row before returning**, and
  emits no `NOTICE` (a notice would put the value in the Postgres log). The call
  centre can read entry rows for every branch but can reveal **no** branch's
  credentials. Residual risk, stated rather than buried: `branch_staff` accounts
  have **no MFA**, so a compromised branch session can reveal that branch's
  credentials — the audit trail is what bounds the damage, not prevention.

- **Leaked-password protection is OFF** in Supabase Auth (advisor `0027`). Enable
  HaveIBeenPwned checking in the dashboard (Auth → Policies) — no code, **but not
  free**. Supabase's docs, read 2026-11-10: *"Leaked password protection is
  available on the Pro Plan and above."* It applies only to password sign-in,
  which here means staff accounts. Customers sign in with a WhatsApp code and have
  no password, so it does not protect them. *Updated 2026-12-15: the organisation
  is now on Pro (`BACKUP_RECOVERY.md` §2a), so this can be enabled; whether it has
  been was not read. Enabling it is an Auth configuration change and the owner's
  (CLAUDE.md §5).*
- **Coupon/loyalty cross-account abuse beyond the counter** is bounded by the fixes
  above; monitor coupon redemption vs. limits in reporting.

## 5. No-issue areas verified (controls confirmed correct)

- **Secrets boundary:** `integration_settings` fully revoked from anon/authenticated
  (RLS + no grant); `list/upsert_integration_settings` return only `has_secret`; no
  RPC or query returns `secret_config`. The leaked Lazywait test token is **absent
  from the working tree and full git history**. The `eas.json` JWT is the public
  **anon** key (`role:anon`), public by design. *Superseded by the step 9
  cleanup of `docs/SUPABASE_API_KEYS.md` §3 (2026-11-18, merged only after the
  legacy keys were deactivated): `eas.json` and the `/app` export carry only the
  publishable key (`sb_publishable_…`), equally public by design, and
  `legacyKeyGuard.test.ts` fails if a legacy key JWT for this project appears
  anywhere in the tree.*
- **Order integrity:** `place_order` binds `customer_id = auth.uid()`, recomputes
  subtotal/VAT/coupon/delivery/loyalty from the DB, prices from `products.price`,
  validates branch/product availability, forces `payment_status='pending'`,
  row-locks the profile for loyalty, and is idempotent via a unique index.
- **Payments:** `confirm_order_payment` is service-role-only, `search_path`-pinned,
  amount-must-equal-order-total, idempotent, row-locked; the webhook checks its
  `secret_token` (timing-safe) **before** any mutation and re-fetches the payment
  from the provider, confirming only on `paid` with every bound field matching, so a
  forged callback cannot mark an order paid.
- **RLS/authorization:** RLS on all 20 tables; customers see only their own
  orders/addresses/profile/loyalty; staff read-only where intended; **column-level
  grants** stop customers from editing their own `role`/`loyalty_points`; coupons
  admin-only and codes never client-readable; catalog config tables are read-only
  to clients.
- **SECURITY DEFINER hygiene:** every definer function pins `set search_path=public`
  (Supabase advisor reported **no** `function_search_path_mutable`); admin/staff
  RPCs check `is_admin()`/`is_staff()`; dynamic SQL (`execute format`) uses only
  `%I`/positional identifiers over hardcoded table-name arrays (no injection).
- **Edge Functions:** `verify_jwt` matches each caller (user vs webhook vs cron vs
  admin); `lazywait-catalog` enforces `is_admin()`; no `eval`/dynamic code; no
  SSRF (outbound base URLs come from admin config, not customer input); error
  responses no longer leak upstream detail (L-2).
- **Frontend:** no `dangerouslySetInnerHTML`/`innerHTML`/`eval`/`document.write`,
  no open-redirect sinks; admin actions are RLS/RPC-enforced, not UI-only.
- **Mobile:** anon-only; AsyncStorage session store; `detectSessionInUrl:false`;
  foreground-tied auto-refresh; minimal permissions; no secrets/PII logged.

## 6. Tools run and results

| Tool | Result |
|---|---|
| Manual review (all critical migrations, RPCs, Edge Functions, clients) | Done — controls confirmed |
| Multi-agent audit workflow (11 finder areas × adversarial verify) | 12 findings; 8 CONFIRMED, 2 REFUTED, 1 NEEDS_MANUAL, 1 stub |
| `rg` secret scan (working tree) + `git log -S` (full history) | No real secret; leaked token absent |
| `tsc --noEmit` (web) | Pass |
| `vitest run` (web + edge shared helpers) | 79/79 pass |
| `vite build` | Pass |
| `deno check` (edited Edge Functions) | Pass (all 3) |
| `npm audit` (root) | 0 vulnerabilities |
| `npm audit` (apps/mobile) | 12 moderate — all transitive `uuid` under Expo **build tooling** (dev-only, not shipped); `--force` would break the SDK → not applied, tracked |
| Supabase **security advisor** | No code vulns: RLS-deny table + definer-RPC-executable (by design) + leaked-password toggle |
| Supabase **performance advisor** | Unindexed FKs / RLS init-plan / unused indexes — out of scope for this security pass |
| gitleaks / trufflehog / semgrep / osv-scanner | Not installed in this environment (substituted: `rg` + git history scan + Supabase advisors + manual review) |

## 7. Files changed

- `supabase/migrations/20260708160000_sec_coupon_usage_race.sql` — **new** (M-1).
- `supabase/functions/lazywait-sync/index.ts` — fail-closed trigger (M-2).
- `supabase/functions/payment-webhook/index.ts` — bounded mismatch log (L-1).
- `supabase/functions/payment-initiate/index.ts` — generic client error (L-2).
- `app.json` — `usesCleartextTraffic: false` (L-3).
- `src/data/initialData.ts` — removed dead placeholder-secret constants (L-4).
- `docs/LAZYWAIT_PILOT.md` — `sync_trigger_secret` now marked REQUIRED.

## 8. Remaining risks

- The M-1 migration and the M-2/L-1/L-2 function changes **only take effect after
  deployment** (§9). Until then production retains the old behavior.
- `send-otp`/`push-dispatch` still need rate-limiting/auth **before** they are
  implemented (they are inert 501s today).
- Mobile Expo build-tooling `uuid` advisories remain until Expo ships compatible
  versions; they are dev-time only and not in the shipped binary.
- CORS is `*` on Edge Functions — acceptable (Bearer-token auth, no cookies → no
  CSRF), but tighten to an allowlist if any cookie-based flow is ever added.
- No CSP / security headers at the web hosting layer (SPA is static) — add at the
  host/CDN (see §9 checklist); not injected here to avoid breaking the app untested.

## 9. Production security checklist

Deploy the fixes (all transactional / behavior-preserving): apply the migration by
version and deploy each named function through the owner-approved procedures in
`MIGRATIONS.md` and `DEPLOY.md`, then rebuild the web app (dead placeholder secrets
removed) and the Android app (cleartext off).

Then:
- [ ] **Rotate the Lazywait API token** (the one pasted during testing is compromised — see §10) and set it only in `integration_settings.secret_config.api_token`.
- [ ] Set `sync_trigger_secret` (now **required** for the sync worker) and pass it as `x-sync-secret`.
- [ ] Enable Supabase **leaked-password protection** (Auth settings).
- [ ] Security headers: `vercel.json` sets a `Content-Security-Policy` and the
      `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
      `Strict-Transport-Security` and `Permissions-Policy` headers for every path;
      confirm the deployed behaviour against the live app.
- [ ] Confirm the service-role key and all provider secrets live only in Edge Function env / `secret_config` — never in a `VITE_`/`EXPO_PUBLIC_` var or the repo.
- [ ] Customer sign-in runs through Supabase Auth phone OTP and its Send SMS hook `auth-send-sms-whatsapp`, with a fail-closed per-phone rate limiter (`WHATSAPP_LOGIN.md`); `whatsapp-send-otp` and `whatsapp-verify-otp` are not used by sign-in, their source was removed on 2026-12-15, and the deployed copies await the owner's deletion (`OWNER_ACTIONS.md` §83); `push-dispatch` requires an admin at AAL2 or the service role.
- [ ] Set up backups + a `payment_records`/`integration_sync_logs` retention policy; monitor coupon redemption vs. limits and failed-signature webhook rates.

## 10. Token rotation reminder

**The Lazywait API token pasted during earlier testing MUST be treated as
compromised and rotated before any pilot/production use.** It is not in the repo or
git history (verified), but it may have been exposed during testing. Generate a
fresh token, store it only server-side in `integration_settings.secret_config`, and
never commit, log, or print it. (The Supabase **anon** key is public by design and
does not require rotation; rotate the **service-role** key and the Geidea
`apiPassword` / Lazywait `webhook_secret` only if they were ever exposed.)

## 11. Go / No-Go for the pilot

**GO (security):** No Critical/High vulnerabilities; all confirmed Medium/Low issues
are fixed behavior-preservingly; secret boundary, order integrity, payment
verification, and RLS are sound. Proceed to the single-branch pickup pilot **after**
(a) deploying the fixes in §9, (b) rotating the Lazywait token, and (c) setting the
now-required `sync_trigger_secret`.

**NO-GO if:** any real secret is found in the bundle/repo/logs; the coupon migration
is not deployed (M-1 unpatched); the sync worker is exposed without its secret; or
leaked-password protection and the deploy checklist above are skipped.

---

# Re-review — 2026-07-09 (independent second pass)

A full independent re-audit was run (13-dimension multi-agent fan-out — 36 agents,
0 errors — with adversarial verification of every finding, plus a manual re-read of
every migration, RPC, Edge Function and client). **All §3 fixes from the first pass
were verified still present and correct.** The re-review found **no new Critical or
High issues**; it confirmed three small behavior-preserving items (now fixed) and
re-confirmed/documented the rest.

## New fixes applied (2026-07-09) — all behavior-preserving

### R-1 `lazywait-sync` trigger secret compared with non-constant-time `!==` — LOW — FIXED
The `x-sync-secret` shared-secret gate used a plain `!==` string compare (a timing
oracle), unlike the webhook HMAC checks which already use `timingSafeEqual`.
**Fix** (`supabase/functions/lazywait-sync/index.ts`): compare with the existing
`timingSafeEqual` helper (imported from `_shared/lazywait.ts`). Same 401/503
behavior; a null header still fails closed.

### R-2 `payment-webhook` echoed the internal `confirm_order_payment` error to the caller — LOW — FIXED
`if (error) return json({ error: error.message }, 400)` returned the RPC error
verbatim to the gateway. The amount-mismatch message embeds the **server-trusted
order total**, so a caller holding a valid signature could read it.
**Fix** (`supabase/functions/payment-webhook/index.ts`): log the detail server-side
(`console.error`, truncated) and return a generic `payment confirmation failed` 400.
The success path (verified paid + matching amount → 200) is unchanged; only the
error-detail string is removed. (Mirrors the first pass's L-2 for `payment-initiate`.)

### R-3 Two trigger functions were `search_path`-mutable — LOW — FIXED
The first-pass doc claimed the advisor reported no `function_search_path_mutable`,
but `set_updated_at` and `set_order_number` (plain, non-`SECURITY DEFINER` trigger
functions) did not pin `search_path`. Not a privilege-escalation vector (they run
with invoker rights, and orders are inserted only via the `search_path`-pinned
`SECURITY DEFINER` `place_order`), but the advisor flags them.
**Fix** (`supabase/migrations/20260709120000_sec_trigger_search_path.sql`): pure
`create or replace` with the **same body** + `set search_path = public`. All existing
triggers keep working; `now()`/`to_char`/`lpad`/`nextval` resolve identically →
byte-for-byte behavior. All 24 `SECURITY DEFINER` functions were re-verified to
already pin `search_path`.

## Re-confirmed & documented (no code change — a safe fix would alter behavior, or the item is by-design / infra-level)

- **Coupon-code enumeration via `validate_coupon()`** (LOW). An authenticated user can
  probe codes and learn a valid code's discount. It's the intended checkout-validation
  path and reveals no other customer's data; a DB-level throttle would change behavior.
  Recommend per-user rate-limiting + monitoring redemption-vs-limit. Accepted for pilot.
- **Lazywait mapping IDs / price-ref exposed via public catalog `SELECT`** (INFO). Anon
  can read `lazywait_*_id` and `lazywait_price_ref` on branches/products. These are
  internal POS **IDs, not secrets** (the API token is the secret and never ships).
  Hiding them would need a column-restricting view and risks the admin mapping UI.
- **Create Order duplicate on a lost response** (LOW; verifier down-rated from Medium).
  Lazywait Create Order has no idempotency key, so a response lost *after* the POS
  committed the ticket can duplicate it on retry. Already heavily mitigated: the ref is
  persisted immediately, the reaper recovers ref-bearing rows without re-POSTing, and
  ambiguous 2xx responses are **blocked** for admin review rather than retried. No
  payload-preserving code fix exists; add an idempotency key once Lazywait supports one.
- **`order-intake` passes the `place_order` error string through** (LOW). Left as-is on
  purpose: those `RAISE EXCEPTION` messages ("Coupon rejected…", "…not available…") are
  the **user-facing validation text** the app displays (the direct `place_order` path
  returns them too); sanitizing would degrade UX, not harden a machine endpoint.
- **`payment-initiate` has no rate limit** (LOW). An authenticated user could spam
  Geidea session creation / `payment_records` inserts. Requires new rate-limit infra;
  recommend before scale.
- **`send-otp` / `push-dispatch`** remain inert 501 stubs (`verify_jwt=false`); add
  per-phone + per-IP rate-limiting and a caller gate **before** implementing.
- **Wildcard CORS**, **PII in `payment_records.raw` / verified webhook logs**,
  **AsyncStorage session store**, **mobile `uuid` dev-tooling advisories**, and
  **pickup-enqueue-regardless-of-payment_status** were re-examined and **refuted** as
  vulnerabilities (Bearer-auth/no-cookies; staff-only reconciliation data; the
  Supabase-recommended RN default; dev-only/not-shipped; and the confirmed order flow).
- **No CSP / security headers** at the web layer (LOW) and **no CI dependency-audit gate**
  (INFO) — add at the host/CDN and in CI respectively (see §9). Not injected here
  untested, to avoid breaking the SPA.

## Tools run (2026-07-09)

| Tool | Result |
|---|---|
| Multi-agent re-audit (13 dims × adversarial verify, 36 agents) | 0 Critical/High; 3 new behavior-preserving fixes; rest documented |
| Manual re-read (all migrations / RPCs / Edge Functions / clients) | Controls re-confirmed |
| `rg` secret scan (working tree) + `git log --all -p` (history) | No real secret; leaked Lazywait token absent; only the public **anon** JWT present |
| `tsc --noEmit` (web) | Pass |
| `vitest run` (web + shared helpers) | 79/79 pass |
| `vite build` | Pass |
| `npm audit` (root) | 0 vulnerabilities |
| `npm audit` (apps/mobile) | 11 moderate — all transitive `uuid` under Expo **build tooling** (dev-only, not shipped); `--force` breaks the SDK → not applied |
| SECURITY DEFINER `search_path` census (24 fns) | All pinned ✓ (+ 2 trigger fns now pinned by R-3) |
| Deno type-check / Supabase advisor / gitleaks / semgrep / osv-scanner | Not installed here — substituted with manual review + `rg`/`git` history scan + static census |

**Deploy delta (add to §9):**
`20260709120000_sec_trigger_search_path` is applied by version and `lazywait-sync` and
`payment-webhook` are deployed through the owner-approved procedures (`MIGRATIONS.md`,
`DEPLOY.md`). The R-1/R-2/R-3 changes are transactional / behavior-preserving and only
take effect once deployed.

**Go / No-Go (2026-07-09): GO (security)** — unchanged from §11, with R-1/R-2/R-3 added
to the deploy list and the Lazywait-token rotation (§10) still **mandatory** before any
pilot/production use.

---

# Re-review — 2026-09-14 (comprehensive multi-agent audit)

A full audit was run at the owner's request across 14 dimensions, with every
finding put to independent adversarial verification before it was accepted:
**52 confirmed, 41 refuted, 0 critical, 0 high**. The highest-consequence claims
were then checked read-only against live Production rather than against source
alone — which is what refuted several of them (the money path does not trust
client prices; `profiles` self-update is contained by column-level grants).

Fixes shipped across five pull requests. This section records the ones that are
not covered by another document; the rest are in the document that owns them.

| Area | Where it is recorded |
| --- | --- |
| Test-fixture PII scrub + an allowlist guard in CI | `scripts/check-test-phone-numbers.mjs`, wired into `docs:check` |
| Fail-closed OTP rate limiter; Lazywait `base_url` host allowlist | `WHATSAPP_LOGIN.md`, `LAZYWAIT.md` |
| Loyalty earn deferred to settlement | `LOYALTY.md` |
| Five database hardening items | `MIGRATIONS.md`, `DISCOUNTS_CAMPAIGNS.md` |
| Spreadsheet formula injection in the branch templates | `BRANCH_ONBOARDING.md` |
| SMTP endpoint validation in the alert dispatcher | `OPERATIONS_ALERTS_DIGEST.md` |
| **The two below** | here |

## S-1 The GoTrue session lived in AsyncStorage — MEDIUM — FIXED

`supabase.auth` persists a JSON blob holding the access token **and the refresh
token**. The refresh token is the long-lived credential: it mints access tokens
until it is revoked. In AsyncStorage that blob is an ordinary row in an
app-private SQLite file — unreadable by another app, but carried into `adb
backup`, into Android auto-backup to the customer's Google Drive, and into an
unencrypted iTunes backup.

**Fix.** `apps/mobile/src/lib/secureSessionStorage.ts` hands supabase-js a
keystore-backed adapter (`expo-secure-store`: Android Keystore / iOS Keychain),
with `AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`. The `THIS_DEVICE_ONLY` variant is
the one iOS excludes from backups *and* from iCloud Keychain sync, which is the
entire point; `AFTER_FIRST_UNLOCK` rather than `WHEN_UNLOCKED` because the app
refreshes its token on foreground and a locked-device read must not fail.

Three things made this more than a one-line swap, and each is pinned by a test in
`chunkedSecureStorage.test.ts` (15 cases, five mutants killed):

- **SecureStore documents a 2048-byte ceiling per value**, and a Supabase session
  routinely exceeds it once the JWT and the user object are in — an Arabic name
  pushes it further, because the limit is on **bytes** and those characters cost
  two. The value is split across numbered entries with a manifest, split on code
  point boundaries so a four-byte character is never cut in half.
- **The manifest is written last.** Until it lands, the previous session is still
  what reads back, so an interrupted write cannot leave a half-session that
  parses. A manifest promising an entry that is not there reads as signed-out and
  clears itself, rather than handing supabase-js a truncated blob.
- **An existing session is adopted, not discarded.** The first read of a key
  falls back to AsyncStorage, moves the value into the keystore, and deletes the
  plaintext copy. Sign-out deletes the legacy copy too — otherwise the next
  launch would adopt it straight back.

**Failure is loud, deliberately.** If the keystore refuses a write, the adapter
rejects rather than quietly writing to AsyncStorage instead. A silent fallback
would mean the control cannot be verified from outside: the token might be in the
keystore or might not, and nothing would say which. The cost is a rare forced
re-login. The one exception is adoption — if the keystore refuses *there*, the
existing session is returned and left in place, because deleting a working
session in order to protect it helps nobody, and the next launch retries.

**Amended 2027-01-01 (owner request: the app must not sign anybody out by
itself).** Nothing above about WHERE the session lives changed. What could lose a
good session did, and each case is a test:

- **Reads and writes take turns.** supabase-js reads the session for every
  request, also while a refresh writes the next one. Such a read could find an
  entry missing and delete the session just written.
- **The new session goes to a second set of entries** (`<key>.b.0`, …) and the
  manifest names the set (`s`). Before, entries were overwritten in place, so an
  app killed during a write was left with a mix of two sessions, and the
  "manifest is written last" promise above did not hold.
- **An entry the keystore fails to read is read again** (after 50 and 200 ms) and
  never deletes the session. Only an entry that is really absent does.
- **Only Auth can end a session** (`refreshGuardFetch.ts`). supabase-js deletes
  it on any failed refresh that is not a network error or a 5xx, so a 429 or a
  gateway's HTML page (seen 2026-12-31) signed the customer out. Those now count
  as "try again". A revoked, banned or deleted account is still signed out.
- **Opening the app without a connection keeps the customer signed in**
  (`startSession.ts`); the app used to show the guest screens until the refresh
  succeeded.
- **The storage name is fixed** (`AUTH_SESSION_STORAGE_KEY`). It used to be
  derived from the Supabase address, so a custom domain or a changed library
  default would have signed everybody out at the next app update. Never change
  it, nor the entry names of the first set, the keychain options or the adoption
  path: `staySignedIn.test.ts` holds them, and runs the real supabase-js client.

A version older than this one cannot read the second set, so going BACK to an
older version signs the customer out. Stores do not do that; rolling back an app
update (`OTA_UPDATES.md`) past this change would.

**Visible consequence, so it is not later filed as a bug:** restoring a phone
from a backup signs the customer out. That is correct for a credential.

**Web is unchanged.** There is no keystore in a browser; `expo-secure-store` is
unavailable there. The Expo web export keeps the behaviour it has, which is also
what the admin web app does.

**This needs a new native build to take effect** — `expo-secure-store` is a
native module. It ships with X2.

## S-2 Android `allowBackup` was at the platform default — LOW — FIXED

`apps/mobile/app.json` set no `android.allowBackup`, and
`@expo/config-plugins` defaults it to `true`, writing
`android:allowBackup="true"` into the manifest. That is the switch that puts app
data into `adb backup` and into Google auto-backup. It is now `false`.

S-1 and S-2 are deliberately both applied rather than either alone: S-1 moves the
credential somewhere a backup does not reach, and S-2 stops the backup for the
data that remains (cart, language, first-run flags, the pending checkout-session
marker). Neither depends on the other being correct.

## S-3 The console and the customer web app share one session — INFO — MITIGATED, NOT REMOVED

Found 2026-10-08 while diagnosing an owner report that the dashboard "redirects
to /app". The staff console is served at `/` and the Expo web export of the
customer app at `/app` — **the same origin**. Neither client sets a custom
`storageKey`, and both deployed bundles were measured deriving the identical
default, `sb-${hostname.split(".")[0]}-auth-token`, in `localStorage`: the
console through supabase-js's default storage, the web export through
AsyncStorage's web backend, which writes the raw key with no prefix. **So one
sign-in is shared between the two apps in a given browser.**

This is not a privilege boundary. Authorization is enforced by RLS and by the
`is_admin()`/`is_staff()` predicates server-side, and a customer session carries
a customer's JWT whichever app reads it. The consequence was a **lockout**: the
console read a customer session, routed it to the customer app from a mount
effect, and never rendered the sign-in form, so a staff member who had once used
the customer app in that browser could not reach the dashboard at all. A live
customer session on the owner's desktop did exactly that.

What changed: the console no longer redirects. It shows the account it found and
offers **Sign out** or **Open the Spicy Meal app** (`src/components/AccessNotices.tsx`),
and an unreadable profile is now a fault screen rather than being reported as the
`customer` role (`src/lib/consoleAudience.ts`, with exhaustive tests).

**What did not change, deliberately:** the session is still shared. Separating it
means a distinct `storageKey` per app, which would sign every current web user
out of one of the two on deploy — a user-visible change worth its own decision,
not a side effect of a lockout fix. Native builds are unaffected: they keep the
session in the device keystore (S-1).

## S-4 The app's database reads had no timeout — INFO (availability) — FIXED 2026-11-12

Not a confidentiality finding; recorded here because it changes how
`apps/mobile/src/lib/supabase.ts` builds the client this document owns.

React Native's Android networking sets no connect, read or write timeout, and
supabase-js adds none, so a read on a stalled connection stayed pending for
ever. Measured against a server that never answered: still pending at 15 s, and
in the local web build `/app/select` showed only a spinner at 90 s, with no
Retry, because `CatalogProvider` shows Retry only on an error.

The client now passes `global: { fetch: readTimeoutFetch }`
(`apps/mobile/src/lib/readTimeoutFetch.ts`). It aborts a **GET or HEAD to
`/rest/v1/`** after 20 s, with a plain `setTimeout` and a hand-composed caller
signal because React Native may lack `AbortSignal.timeout` and `AbortSignal.any`.
The rejection is an `AbortError`, which postgrest-js surfaces as `{ error }` and
does not retry, so `catalog.all()` rejects and the existing error and Retry path
takes over.

**What it does not touch, deliberately:** every write and RPC (so order
placement), every Edge Function under `/functions/v1/` (payment and order
intake), and every auth call under `/auth/v1/`. A write abandoned client-side may
still commit, and a timed-out auth read is not something the auth client should
be asked to interpret. The session storage, the keys and the RLS model are
unchanged.

**The console is not changed.** Its client (`src/lib/supabase.ts`) runs report
exports and operations reads that can legitimately run long on a staff
connection, it is not where the stall was measured, and a browser applies its
own limits. Adding it there is a separate decision.

## S-5 The service-role functions ran a floating `supabase-js` — MEDIUM — FIXED IN SOURCE 2026-12-09

Audit F-X13-001. Every function that reads `secret_config` through
`_shared/secrets.ts`, or creates the service-role client, imported
`npm:@supabase/supabase-js@2`, so a compromised or broken 2.x release would
have run with the service-role key at the next deploy, with no gate able to
see it. The import is now exact (2.120.0), CI checks the package tree against
`supabase/functions/deno.lock` with `--frozen`, and
`scripts/check-code-pins.mjs` refuses a floating import. What `secrets.ts`
selects and returns did not change; only the version string in its import did.
The deployed functions pick the pin up as each is redeployed
(`docs/OWNER_ACTIONS.md` §82, `docs/DEPENDENCY_ADVISORIES.md` §9).

## What the audit deliberately did not touch

- **`apps/mobile/src/app/payment/return.tsx`.** A deep-link finding was confirmed
  there. It is payment return behaviour. The `CLAUDE.md` §6 freeze that kept it
  untouched ended on 2026-11-11; the finding itself is not described anywhere in
  this repository, so whether the later change that stops a link replacing a
  different pending checkout session (audit finding F-TA5-001) is the same issue is
  not known.
- **A config-level TLS requirement for SMTP.** denomailer already refuses to send
  `AUTH` over a connection it could not secure; adding a flag would have wrongly
  rejected STARTTLS relays. Recorded with the quoted source in
  `OPERATIONS_ALERTS_DIGEST.md`.

Owner-only items from this audit are listed in `OWNER_ACTIONS.md`.
