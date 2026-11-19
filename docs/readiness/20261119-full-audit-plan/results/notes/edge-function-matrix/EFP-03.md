# Edge Function matrix rows from EFP-03

EFP-03 owns one shared module, `supabase/functions/_shared/moyasar.ts`, and one handler-level suite,
`moyasarDuplicatePayment.test.ts`. The module is pure. It has no I/O, no logging and no Deno API, so most
transport columns belong to the functions that import it. They are named here so each function's row can cite them.

| Module | `verify_jwt` | Caller authentication | Role and AAL | Signature or shared secret, constant-time | Client per query | Tables and RPCs | Outbound hosts, SSRF | Secrets read | Input validation and size | Idempotency | Timeouts | Retry | Logged | Error bodies | CORS | Rate limit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `_shared/moyasar.ts` | n/a (library). Importers: payment-initiate `true`, payment-verify `true`, payment-test-config `true`, payment-webhook `false`, payment-refund `false` (`supabase/config.toml:22-112`) | none here. Webhook bearer `secret_token` in the body: `verifyWebhookSecretToken` (`:647-653`) refuses a blank configured value or a missing token. `matchesAnyWebhookSecret` (`:738-744`) checks the 3 Moyasar slots, for verification events only | n/a | bearer secret, no HMAC (`:624-646`). `timingSafeEqual` XORs every character and returns early only on a length mismatch (`:159-164`) | none | none directly. Names the PostgREST filter `NOT_A_DUPLICATE_FILTER` (`:1041`) and the P0001 message of `confirm_order_payment` (`:1024-1031`) | `MOYASAR_API_BASE = https://api.moyasar.com/v1` is a constant (`:39`). The hosted URL handed to the app is allowlisted to https on `moyasar.com` or a subdomain, with no credentials and no port (`customerCheckoutUrl`, `:373-386`) | `moyasar_{test,live}_secret_key` and three webhook-secret slots from `secret_config`. Namespaced, so Tap's old keys are never read (`:227-257`). Refusals still return the key (F-EFP-03-002) | minor units through `toMinorUnits`. Non-finite or negative input gives 0, and 0 never matches (`:89-112`). 1.00 SAR floor (`:124-133`). Expiry clamped to 5-60 min and to the attempt minus 60 s; under 2 min left gives none (`:389-441`). Error text clamped to 200 characters, type to 60 (`:834-851`). Verification row clamped to 64/16 (`:756-757`) | binding on the stored `invoice_id`, amount, currency and optional live flag (`:941-961`). The payment that already owns the attempt is preferred over a duplicate (`:977-997`). `isGenuineConfirmation` (`:1052-1059`) | n/a | n/a | nothing logged here. Sanitisers keep the last four digits only, drop the BIN, name, token and IP (`:773-825`) | message keys limited to `payUnknown`/`payExpired`/`payCancelled`/`payDeclined`/`payPending`/`paySuccess`, all present in `apps/mobile/src/i18n/strings.ts:214-220`, `:600-606` | n/a | n/a |

Payments lens (§5.4), as far as this module decides it:

- **Amount and currency from the server.** `buildInvoicePayload` takes `amount` from its caller (`:345`). The caller passes the order or session total it read itself (`payment-initiate/index.ts:429`, `:510`). Binding re-compares Moyasar's amount and currency against the stored attempt (`:950-951`).
- **Ownership.** `checkPaymentBinding` binds on Moyasar's own `invoice_id`, not on metadata (`:925-934`).
- **Paid status fetched, never trusted from the body.** Only `paid`/`captured` maps to paid (`:474-498`). The webhook body decides whether to look, not what is true (`:637-642`).
- **Closed invoices.** A closed invoice writes off a payment that is still `initiated` or `authorized` (F-EFP-03-001).
- **Duplicates.** A duplicate is recorded `failed`/`duplicate_payment`, refunded by hand, never automatically (`:1003-1016`).
- **TEST against live.** Key-prefix check per mode (`:196-199`, `:267`). `PAYMENT_ALLOW_TEST_CHECKOUT` is not read here.
- **POS.** No POS call. Verified by grep (see `findings/EFP-03.md` method).

`moyasarDuplicatePayment.test.ts` (test only) drives payment-initiate, payment-verify and payment-webhook over the
fakes in `__fixtures__/paymentFakes.ts` and `paymentRuntime.ts`. Both Supabase clients are mocked to one fake
(`:8-11`), so it cannot detect a caller-client versus service-role mistake (F-EFP-01-002).
