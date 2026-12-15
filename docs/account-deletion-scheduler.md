# Account deletion scheduler

## Production configuration

- Cron job: `account-deletion-processor`
- Schedule: `* * * * *` (every minute)
- Scheduler gateway: `account-delete-scheduler`
- Queue processor: `account-delete-process`
- Vault secrets:
  - `account_deletion_project_url`
  - `account_deletion_process_secret`
- Scheduler SQL: three migrations, in this order: `supabase/migrations/20260716160000_account_deletion_scheduler_auth.sql` (verifies the scheduler secret against Vault), `20260716170000_account_deletion_scheduler_runtime.sql` (enables `pg_net` and `pg_cron`), and `20260716180000_account_deletion_scheduler_job.sql` (defines `invoke_account_deletion_processor()` **and schedules the `account-deletion-processor` cron job**, `cron.schedule(..., '* * * * *', 'select public.invoke_account_deletion_processor();')`; only the two Vault entries are environment configuration created separately. Corrected 2026-11-26: this said the cron job was created separately, and the runtime migration's own header comment still says so, which is stale next to this file). A file named `20260716170000_account_deletion_scheduler.sql` does not exist; this line named it until 2026-11-24.

The cron job stores only `select public.invoke_account_deletion_processor();`. The helper reads the endpoint and dedicated credential from Supabase Vault at runtime and invokes `account-delete-scheduler` through `pg_net`. The gateway verifies the Vault credential through the restricted database RPC and forwards the request to `account-delete-process` with the opaque secret key (`secretKey()` from `_shared/apiKeys.ts`) on `apikey` alone (since the step 9 cleanup of 2026-11-18, below; before it, the built-in service-role credential). The service-role key is never placed in Vault, Git, cron.job, or the request sent by Postgres.

## Monitoring

```sql
select jobid, jobname, schedule, active, command
from cron.job
where jobname = 'account-deletion-processor';

select status, count(*)
from public.account_deletion_requests
group by status
order by status;

select *
from cron.job_run_details
where jobid = (
  select jobid from cron.job where jobname = 'account-deletion-processor'
)
order by start_time desc
limit 20;
```

Inspect Edge Function logs for scheduled POST responses and `net._http_response` for recent HTTP status codes. Never select or print decrypted Vault values during routine monitoring.

## Rollback

```sql
select cron.unschedule('account-deletion-processor');
drop function if exists public.invoke_account_deletion_processor();
```

Removing the dedicated Vault entries or the scheduler gateway is a separate operational action and should happen only after confirming no remaining scheduler or diagnostic path uses them. The account-deletion database migrations, queue, request function, and processor function are not removed by this scheduler rollback.

## Supabase API keys (2026-11-09)

The scheduler and the post-request kick reach `account-delete-process` with
`serviceCallHeaders(secretKey())` from `supabase/functions/_shared/apiKeys.ts`,
and the processor recognises them with the shared constant-time `isServiceCall`.
While only legacy keys exist the wire format is unchanged; once a secret key
exists it travels on `apikey` alone. The Vault-held `x-process-secret` path is
untouched.

**Step 9 cleanup (2026-11-18, merged only after step 8 held):** the legacy
fallback is gone. The scheduler answers 503 `scheduler_unavailable` when
`SUPABASE_SECRET_KEYS` holds no `sb_secret_…` key, even if
`SUPABASE_SERVICE_ROLE_KEY` is still set; the processor no longer accepts the
legacy `Bearer <service_role>`. `handler_test.ts` pins the scheduler's 503 (a legacy-only environment is a 503 case there); the processor's refusal of the legacy bearer is pinned in `_shared/apiKeys.test.ts`. All three
account-deletion functions need a redeploy for it (`docs/SUPABASE_API_KEYS.md`
§3, step 9). Deploy order (processor before its callers) and rollback:
`docs/SUPABASE_API_KEYS.md` §3.

**Deployed 2026-11-18.** `account-delete-process` v5 → **v6**, then
`account-delete-scheduler` v4 → **v5**, both from the default branch at
`5c78d17`, every file byte-identical, `verify_jwt = false` as `config.toml` sets
it. 0 deletion requests were open at the time. Before v6, the processor refused
the new key: once the new keys existed, `account-delete-request` v5 (already on
the new code) sent its post-request kick with the secret key, and live v5 refused
it with 403. No customer was affected, because the scheduled run still used the
legacy key. Detail: `docs/SUPABASE_API_KEYS.md` §3 "Progress".

## Tests (2026-11-12)

The gateway's request handler lives in
`supabase/functions/account-delete-scheduler/handler.ts`; `index.ts` keeps only
`Deno.serve(handler)`. The handler body was moved verbatim, so the deployed
function's behaviour is unchanged and **no redeploy is needed or implied**. The
next deploy, whenever one is approved, simply bundles one more local module.

`handler_test.ts` beside it calls that handler under `deno test`, with `fetch`
stubbed and no `--allow-net`, and pins every branch: CORS preflight, 405 for
any other method, 503 when `SUPABASE_URL` or the service key is missing, 403
with no `x-process-secret`, 403 when the RPC refuses, errors or answers anything
but `true` (the processor is never called), the forward to
`account-delete-process` with the opaque key (`apikey` only, on the RPC call as
well; a legacy-only environment is a 503 case, not a forward — corrected
2026-11-26, this described the pre-step-9 "both key formats" state), the processor's status, body
and content type relayed, and 502 when the processor is unreachable. The
`Edge Function typecheck (Deno)` CI job runs it:

```bash
deno test --no-lock --node-modules-dir=none --allow-env supabase/functions/*/*_test.ts
```

## The app's sign-out after a deletion request (2026-11-24)

After the deletion request is accepted, the confirmation screen signs the
customer out and then leaves for the login screen. `auth.signOut` now throws when
supabase-js reports a failed server call (it keeps the stored session in that
case, audit finding F-TA3-001). The screen therefore stays put, lets Done be
pressed again and says "Could not sign out" instead of leaving for the login
screen over a live session. The deletion request itself is already accepted and
is unaffected. The Arabic of that message is engineering-drafted and joins the
native-read list in `docs/OWNER_ACTIONS.md` section 35.

On the web export at `/app` the same message is shown inline above the button,
because react-native-web implements `Alert.alert` as an empty function and the
press used to show nothing (audit F-DELTA-10-001, 2026-12-15). Native still uses
the alert. Profile's own Sign out does the same. The choice and the copy live in
`apps/mobile/src/features/auth/signOutFailure.ts`; the wording is unchanged.

The confirmation code field folds Arabic-Indic (٠-٩) and Extended Arabic-Indic
(۰-۹) digits to ASCII, as the sign-in code field does. It used to drop them, so
a code typed on an Arabic keyboard left the field empty (audit F-X14-010).

## A card payment that can still arrive blocks erasure (F-DBM-04-003, live 2026-12-02)

The financial blocker used to count checkout sessions in `pending_payment` only. `finalize_checkout_session` also accepts an **expired** session, because an invoice can outlive its 30-minute window, and `anonymize_account_data` deletes sessions whatever their status. So a deletion could erase an expired session with an open invoice, and a payment captured afterwards found nothing: the customer was charged with no order and no record.

The processor now blocks on `account_capturable_checkout_sessions(user)`: every `pending_payment` session, plus any session `checkout_session_may_still_capture` says can still take money (an open window, or an unsettled attempt within 24 hours of its invoice closing). It can only wait longer than before, never shorter, and an RPC error stops the run at the blocker stage with nothing erased. The wait ends when the attempt settles or its 24-hour grace passes; the existing over-SLA rule still sends a request that stays blocked to `manual_review`.

**Live since 2026-12-02:** `20261206120000` applied at 12:07:21 UTC, then `account-delete-process` deployed as version 15 at 12:10:10 UTC, in that order (`docs/OWNER_ACTIONS.md` §71). A processor deployed before the function existed would have stopped every run at the blocker stage. Proven by `supabase/tests/erasure_capturable_sessions_test.sql` and `accountDeletionCapturableWiring.test.ts`.

## Staff accounts never leave through this queue (F-X05-001, 2026-11-24)

`account-delete-request` re-verifies with a code to the account's own phone or its
own password, which is an AAL1 session, and `create_account_deletion_request`
takes only a user id. For an administrator, accountant, branch or call-centre
account that path skipped both the AAL2 requirement every staff gate carries and
the last-administrator rule in `admin_set_user_role`, and the processor would
then call `auth.admin.deleteUser`. It is now closed in two places:

- **`account-delete-request`** reads the caller's `profiles.role` (the id comes
  from the verified JWT, never the body) before either action, and answers 403
  `staff_account` for any role other than `customer`. A failed read answers 500
  `role_check_failed` — it never falls through. A user with no profile row is
  treated as a customer, since no staff predicate is true for them. It is an
  allow-list, so a role added to the enum later is refused until someone decides.
- **`account-delete-process`** holds a staff account in `manual_review` with the
  reason `staff_account_requires_admin` before it checks blockers, anonymises or
  deletes anything. That covers a request queued before the refusal shipped and an
  account promoted after it was queued, and it is what keeps the last
  administrator from being removed: every administrator is held, not only the last.
  An administrator resolves it from the console: Operations Health, "Held account
  deletions" (`AccountDeletionReviewPanel`), which lists every `manual_review`
  request with its safe reason code and age and calls
  `resolve_account_deletion_request` after a confirmation. *Close as failed*
  releases the account lock (erases nothing); *Retry* re-queues the request, and
  for a staff hold it only holds it again, so *Close as failed* is the exit there.
  The RPC needs an administrator at AAL2; the panel is not shown to other roles.
  Until 2026-11-24 nothing in the tree called the RPC (audit F-X11-001).

Staff leave through `staff-accounts` (branch and call centre, which asks
`is_admin()`: role and AAL2) or an administrator's own process. There is
deliberately no "administrator at AAL2 may delete themselves" exception here; if
one is wanted it needs its own decision, including how the last administrator is
protected. Customers are unchanged. **Both functions were deployed 2026-11-24**
(`account-delete-request` v9, byte-identical to the repository;
`account-delete-process` v10, whose `index.ts` was compared with the source by eye
because the script read-back could not be run). The decision is `decideDeletionAccountGuard` in
`supabase/functions/_shared/accountDeletion.ts`; the handlers are pinned by
`accountDeletionStaffWiring.test.ts`.
