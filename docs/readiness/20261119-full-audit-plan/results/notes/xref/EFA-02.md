# Cross-references from EFA-02

For the packages that audit `order-intake` (EFO or EFL), the account-deletion
functions (EFA-03), the WhatsApp webhook, the admin push and alert senders
(EFN) and the payment functions (EFP).

- **`order-intake`.** It is the only importer of `_shared/rest.ts`. The
  service identity is used only for `integration_settings`
  (`order-intake/index.ts:290-299`); `place_customer_order` and the re-read run
  as the caller (`:232`, `:308`, `:421`). A POST is never retried, so a
  transport failure after the server committed the order returns 400 to the
  app while the order exists; recovery rests on `p_idempotency_key`. On a
  non-JSON error body `error.message` can be an empty string, and `:316` would
  return `{ error: '' }` at 400. The transport-failure message
  (`rest.ts:373`) is `<name>: <message>` from Deno's fetch and is returned to
  the app verbatim.
- **`account-delete-scheduler/handler.ts:9-10`.** It builds its own
  service-role client from `npm:@supabase/supabase-js@2` and `apiKeys.ts`
  instead of `adminClient()`. Check it has the same `persistSession: false` and
  `withoutOpaqueBearer` settings (a second copy of one rule).
- **`whatsapp-webhook/index.ts:76`.** The only guard that its log line carries
  no phone number is a test that does not check it (F-EFA-02-001).
- **`adminPush.ts:322-324`, `smtpTarget.ts:105-119`.** Both depend on
  `publicHost.ts`. Neither DNS result is checked, which the module says. SMTP
  with `SMTP_ALLOWED_HOSTS` unset accepts any public name, including one that
  resolves to a private address (`10.0.0.5.sslip.io`); confirm the alert
  dispatcher's documented precondition holds before mail is turned on.
- **`functionRegion.ts`.** The three internal calls (`order-intake:366`,
  `paymentSync.ts:64`, `lazywait-sync:809`) use raw `SUPABASE_URL`; the URL is
  not caller-influenced.
- **`deploy-functions.yml`.** `deployFunctionsWiring.test.ts` runs `jwt_flag`
  for all 24 function directories and passes; config.toml has 13 functions at
  `verify_jwt = false`.
- **`record_order_sync`.** Still defined by
  the 2026-07-07 `payments_and_sync` migration, `service_role`-only on the chain, no
  call site in the tree. Dead RPC; whether it is still live in Production is
  unknown (no live read made).
