# Payment attempt transitions made in EFP-08

Only `payment-verify`'s abandon action writes attempt state directly; every
other transition in these two functions goes through `_shared/moyasarVerify.ts`
(EFP-04).

| From | To | Where | Who | Guard |
| --- | --- | --- | --- | --- |
| `initiated` with an invoice | `failed`, `invoice_canceled` | `payment-verify/index.ts:218-224` | any caller who can read the session under RLS (customer, or admin/accountant at AAL2) via `action: 'abandon'` | the verify answer was `pending`; every open invoice judged `cancellable`; Moyasar's cancel answer shows it closed with nothing in flight; update filtered `status = 'initiated'` |
| `initiated` without an invoice, past its `expires_at` | `failed`, `expired` | `payment-verify/index.ts:228-232` | the same | abandon refuses while any ref-less attempt has not expired (`:195-199`); filtered `status = 'initiated'`; an invoice opened later cannot outlive the attempt (`invoiceExpiryForAttempt`) |

No lock is taken; the `status = 'initiated'` filter is the only concurrency
guard, and a confirmation racing the abandon writes `paid`, which the filter
then skips. The session row is never written by either function.
