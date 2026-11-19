# Edge Function matrix rows from EFP-06

EFP-06 owns one deployed function, `payment-admin-test-return`, and one shared module, `_shared/posPaidFlag.ts`,
bundled only into `lazywait-sync`. `paymentWiring.test.ts` and `posPaidFlag.test.ts` are test files, not deployed.
Columns are §5.4's; "n/a" means the column does not apply.

| Function or module | `verify_jwt` | Caller authentication | Role and AAL | Signature or shared secret, constant-time | Client per query | Tables and RPCs | Outbound hosts, SSRF | Secrets read | Input validation and size | Idempotency | Timeouts | Retry | Logged | Error bodies | CORS | Rate limit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `payment-admin-test-return/index.ts` | `false` (`supabase/config.toml:117-118`) | none; public page | none | none | none (no Supabase client; pinned by `paymentWiring.test.ts:736-740`) | none | none (no `fetch`) | none | nothing read from the request: no URL, query, header or body (`:62-75`) | n/a, static | n/a | n/a | nothing | none; always 200 with the constant page, `OPTIONS` answers `ok` | `cors.ts` `*`, methods GET/POST/OPTIONS advertised, every method served (F-EFP-06-007) | none; static bytes, `Cache-Control: no-store` |
| `_shared/posPaidFlag.ts` (library, importer `lazywait-sync`, `verify_jwt = false`) | n/a | n/a here; the worker's own gate applies | n/a | n/a | none (pure). The caller reads `payment_records` (status `paid`, latest `confirmed_at`) with the service-role client (`lazywait-sync/index.ts:240-243`) | none directly | none directly; its output goes in the Create Order body to Lazywait (`lazywait-sync/index.ts:537-546`) | none | `posCardType` regex `^[A-Z][A-Z0-9_]{1,19}$` else `CARD`; `maskedCardNumber` exactly four digits else `****`; amount finite and positive else no line; `posWarnings` at most 5 entries, 20 array items, 30 keys of 60 chars, strings 300 chars, depth 4, 1 000 chars total, masks 12+ digit runs only (F-EFP-06-002) | n/a; the caller retries once without `order_payments` on a 400 only | n/a | n/a | `posWarnings` output is logged in the sync log's response; `Approval_No`/`transaction_uuid` carry the Moyasar payment id; card number masked to last four | `posWarnings` never throws, returns `unserializable_warnings` | n/a | n/a |

Payments lens (§5.4), as far as these files decide it:

- **Paid status from the server.** `posIsPaidFlag` needs the order row online and paid **and** a `payment_records`
  row with status `paid`; that table is closed to `anon` and `authenticated` for every write, and its four writer
  functions are definer functions neither role can execute (local clone, `findings/EFP-06.md` Method).
- **Amount.** The line carries `order.total` in riyals, rounded to halalas; `confirm_order_payment` refuses a payment
  whose amount differs from the order total (`paymentWiring.test.ts:908` pins the check's position).
- **POS.** `posPaidFlag.ts` makes no request. The payment functions make no POS call (grep in the findings Method).
- **TEST against live.** The return page serves only the admin sandbox invoice and marks nothing.
