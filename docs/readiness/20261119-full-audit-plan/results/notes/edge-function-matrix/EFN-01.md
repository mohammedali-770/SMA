# Edge Function matrix rows from EFN-01

EFN-01 owns one shared module, `_shared/adminPush.ts`, and seven test files.
The module does no I/O, so the caller, client and transport columns belong to
its only importer, `admin-push-dispatch` (EFN-02). They are filled in here only
where the module decides them. Columns follow §5.4. A second table records
what each test file in this package pins about the function it reads.

| Module | `verify_jwt` | Caller authentication | Role and AAL | Signature or shared secret, constant-time | Client per query | Tables and RPCs | Outbound hosts, SSRF | Secrets read | Input validation and size | Idempotency | Timeouts | Retry | Logged | Error bodies | CORS | Rate limit / note |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `_shared/adminPush.ts` | n/a (module); importer `admin-push-dispatch` is `verify_jwt = false` (`supabase/config.toml:149-150`) | none in module; defines `CallerKind` (`service_role`, `admin`, `scheduler`), which the handler decides | `scopeFor('admin')` = `self`, others `all`; `mayDrainQueue('admin')` = false. AAL2 is the handler's (`decideAdminAuthorization` plus `is_admin()`) | none in module (the scheduler HMAC is verified in Postgres by the handler) | none: pure | none directly. `QueuedNotification` mirrors the OUT columns of `claim_admin_push_notifications`; wiring test parses the migration | `refusePushEndpoint`: https only, no userinfo, no explicit port, lexical public host (no IP literal in any spelling, no `.local`/`.internal`/`.localhost`/`.home.arpa`, real TLD), then dot-boundary suffix allowlist, defaulting to `fcm.googleapis.com`, `jmt17.google.com`, `updates.push.services.mozilla.com`, `web.push.apple.com`, `notify.windows.com`. A blank operator list falls back to the default. No DNS resolution, so the allowlist does the containment. The handler adds `redirect: 'manual'` | none (the VAPID keys are read by the handler from env) | title/body required and trimmed; ttl must be a finite number (range clamped later in `webPush.ts:397`, 0-86400); UTF-8 size over both languages at a 13-digit `at` against `MAX_PLAINTEXT_BYTES` (3993). Queue rows are NOT measured (F-EFN-01-002). url and tag unvalidated here (sw.js confines url) | n/a (claim token is the handler's) | n/a | 404/410 = gone (delete); every other non-2xx and status 0 = failed; prune at 20 consecutive | nothing | refusal reason strings only (`payload is N bytes, over 3993`, `title is required`) | n/a | none. Never touches `push_devices`; the customer channel is separate |

| Test file | Function read | What it pins | Executes the handler? |
| --- | --- | --- | --- |
| `adminPush.test.ts` | `adminPush.ts` | every export's behaviour | executes the module |
| `adminPushWiring.test.ts` | `admin-push-dispatch` | channel separation, `is_admin` gate, scope, VAPID checks, endpoint guard before fetch, manual redirect, two deletes, running failure counts, queue rules, sw.js keys, claim OUT columns, config, key generator | no (text); could (F-EFN-01-005) |
| `alertDispatchWiring.test.ts` | `operations-alert-dispatch` | flag before SMTP parse, fencing token (weak, F-EFN-01-003), RETURNS TABLE names, recipients from RPC, signature headers | no; URL import of denomailer prevents it |
| `emailTestConfigWiring.test.ts` | `email-test-config` | guard before the one `SMTPClient`, refusal returned, only validated fields, classified error body | no; URL import of denomailer |
| `pushDispatchTimeoutWiring.test.ts` | `push-dispatch` | 10 s signal on every fetch, failure accounting, pos_sync terminal, order_status fenced update | no (text); could (F-EFN-01-005) |
| `pushPosSyncCancelled.test.ts` | `push-dispatch` | cancelled order skipped and closed `superseded` under own token; 20 live pairs still send | yes, over `handlerFakes.ts` |
| `pushReadyCopyWiring.test.ts` | `push-dispatch` | order-type-aware `ready` copy, pickup bodies unchanged | no (text) |
