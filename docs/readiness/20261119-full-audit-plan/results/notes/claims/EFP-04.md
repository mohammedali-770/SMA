# Claims checked in EFP-04

| Claim | Where | Verdict | Evidence |
| --- | --- | --- | --- |
| A proxy that is set but unusable fails closed, nothing sent | `moyasarHttp.ts:35-38` | true | `:171-175`, `:121-140`; tests `moyasarHttp.test.ts:99-117` |
| The proxy URL is never logged or returned | `moyasarHttp.ts:40-42` | true | `refuse()` logs reason only; `redacted()` at `:146-154`; test `:119-130` |
| Edge runtime supports `Deno.createHttpClient` since PR #515, 1.68.0 | `moyasarHttp.ts:23-26` | unknown | external source not fetched |
| A failed lookup is never permission to POST a refund | `moyasarRefund.ts:333-339` | partly false | null blocks; an empty 200 body permits a POST (F-EFP-04-002) |
| Moyasar flips status to `refunded` only on a full refund | `moyasarRefund.ts:161-163` | unknown | not in `docs/integrations/Moyasar_API_Reference.md` §3.2 (F-EFP-04-005) |
| `claim_order_refund` increments `attempt_count` before returning it | `moyasarRefund.ts:308-309` | not re-read here | EFP-01 compared the effective claim (`…_refund_retry_backoff.sql:264`) |
| An unresolvable refund parked `failed` surfaces in `list_failed_order_refunds()` | `moyasarRefund.ts:430-432` | not re-read here | for the refund packages |
| `finalize_checkout_session` prefers the row with this payment id, else the newest ref-less initiated | `moyasarVerify.ts:373-376` | true | effective body on the local clone: `order by (pr.provider_ref = p_provider_ref) desc nulls last, pr.created_at desc` |
| `confirm_order_payment` decides "already paid by another" under the order lock (the October 2026 `…_moyasar_only_payments.sql`) | `moyasarVerify.ts:480-484` | true | effective body: `for update`, then `raise exception 'order_already_paid_by_another_payment'` |
| `findInvoiceByReference` answers no-invoice only on a positive list | `moyasarVerify.ts:646-650` | false | any 200 body (F-EFP-04-003) |
| The update-online-payment call was removed; payment travels on the ticket | `moyasarVerify.ts:507-511` | true for this file | no Lazywait call in the package; `paymentSync.ts` only kicks `lazywait-sync` |
| Only a closed invoice ends an attempt | `moyasarVerify.ts:545-547` | false in one branch | the mismatch branch closes it (F-EFP-04-006) |
