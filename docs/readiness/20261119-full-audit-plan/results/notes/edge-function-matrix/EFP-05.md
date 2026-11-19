# Edge Function matrix rows from EFP-05

EFP-05 owns two shared modules, `_shared/paymentSync.ts` and `_shared/paymentTestCheckout.ts`, and seven
handler-level or unit suites. Neither module is a function, so most transport columns belong to the functions
that import them. They are named here so each function's row can cite them.

| Module | `verify_jwt` | Caller authentication | Role and AAL | Signature or shared secret, constant-time | Client per query | Tables and RPCs | Outbound hosts, SSRF | Secrets read | Input validation and size | Idempotency | Timeouts | Retry | Logged | Error bodies | CORS | Rate limit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `_shared/paymentSync.ts` | n/a (library). Only importer is `_shared/moyasarVerify.ts:49`, reached from payment-webhook (`false`), payment-verify (`true`) and payment-test-config (`true`) per `supabase/config.toml` | none here. Sends `x-sync-secret` to `lazywait-sync`, which checks it there | n/a | sends the shared secret `sync_trigger_secret` as `x-sync-secret` (`:66`). The comparison happens in lazywait-sync, not here | the `admin` client passed in by the caller (service role) for the one read | `integration_settings` read via `getProviderConfig(admin, 'lazywait')` (`:59`, `secrets.ts:24-28`) | one POST to `${SUPABASE_URL}/functions/v1/lazywait-sync?forceFunctionRegion=eu-central-1` (`:64`, `functionRegion.ts:20-21`). The URL comes from the environment and a constant, so a caller cannot influence it: no SSRF. No POS host is contacted directly | `integration_settings.secret_config.sync_trigger_secret`, env `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEYS` via `publishableKey()` (`:60-62`) | fixed body `{limit:5}`, no caller input | none needed: the kick is idempotent at lazywait-sync, which claims orders | `AbortSignal.timeout(11_000)` (`:68`) | none. The once-a-minute cron is the retry (`:31-32`) | nothing. The response and every error are discarded (F-EFP-05-004) | none. It never throws (`:71`) | n/a | n/a |
| `_shared/paymentTestCheckout.ts` | n/a (library). Importers: payment-initiate (`true`) and `_shared/moyasarVerify.ts`, which reaches payment-webhook, payment-verify and payment-test-config | none. Reads no caller identity at all (F-EFP-05-001) | none. The switch is global, with no role, account or AAL bound (F-EFP-05-001) | n/a | none | none | none | env `PAYMENT_ALLOW_TEST_CHECKOUT`. Only the exact string `true` turns it on, and it fails closed (`:23-29`) | exact-string compare | n/a | n/a | n/a | `{"event":"payment_test_mode_allowed", fn, flow?, attempt}` through `console.warn` (`:32-34`). Callers pass no personal data | none | n/a | n/a |

Payments lens (§5.4), as far as these modules decide it:

- **No POS call from the payment functions since #511.** Confirmed. `paymentSync.ts` posts only to our own
  `lazywait-sync`. `paymentPosTiming.test.ts` counts zero non-Moyasar requests on confirmation, and exactly one,
  `/functions/v1/lazywait-sync`, in the background.
- **TEST against live, and `PAYMENT_ALLOW_TEST_CHECKOUT`.** It is read at `payment-initiate/index.ts:379,441,521` and
  at `moyasarVerify.ts:342`, and nowhere else. A grep of the env name finds it in those files, `paymentWiring.test.ts`
  and docs. Initiate also requires the configured mode to be TEST. Confirmation requires only the attempt's mode,
  so a TEST attempt that already has an invoice can confirm after a switch to live while the secret stays set. That
  is documented in `docs/PAYMENTS.md` §3. The switch has no audience bound (F-EFP-05-001).
- **What the POS sees of a test payment.** Nothing distinguishes it. The paid-record read at
  `lazywait-sync/index.ts:242` carries no `mode`, and `posPaidFlag.ts:136` sends `status: 'approved'`.
- **Refund suite.** `paymentRefundQueue.test.ts` covers the per-run exclusion and the release reasons. Refund bounds
  and double refunds belong to EFP-07 (`payment-refund/index.ts`).
