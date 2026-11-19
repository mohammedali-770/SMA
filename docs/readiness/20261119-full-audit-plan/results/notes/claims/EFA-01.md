# Claims checked in EFA-01

| Claim | Where | Verdict | Evidence |
| --- | --- | --- | --- |
| `verify_jwt` value of every listed function | `supabase/functions/README.md:21-75` | true for all 21 listed | matches `supabase/config.toml` `[functions.*]` entries |
| The inventory is the current function set | `supabase/functions/README.md:17` | false | 24 functions; `staff-accounts`, `operations-alert-dispatch`, `admin-push-dispatch` missing (F-EFA-01-005) |
| Refund cron "is off" | `supabase/functions/README.md:73` | contradicted | `docs/PAYMENTS.md:709-711` says switched on 2026-11-19 (F-EFA-01-005); live not read |
| Two migrations needed "before any of them is deployed" | `supabase/functions/README.md:77` | stale | `docs/PAYMENTS.md:52-55` records them applied and the functions deployed (F-EFA-01-005) |
| Deploy workflow is manual, branch-constrained, needs named functions and confirmation | `supabase/functions/README.md:131` | true | `.github/workflows/deploy-functions.yml:44-95` |
| `deno check` command | `supabase/functions/README.md:122` | true | `.github/workflows/production-gates.yml:113` |
| `verify_order` "reaches `validateAndConfirmTapCharge`"; gate "at index.ts:73" | `supabase/functions/_shared/adminAuth.ts:19-21` | false | function no longer exists; gate at `:72` (F-EFA-01-006) |
| `is_admin()` is granted to `authenticated` at `20260810143000:92` | `supabase/functions/_shared/adminAuth.ts:45` | true | line 92 is `grant execute on function public.is_admin() to authenticated;` |
| `is_admin()` = role admin and AAL2 | `supabase/functions/_shared/adminAuth.ts:31-33` | true | `20260810142000_staff_mfa_aal2.sql:14-50`, measured on a local clone with the real `jwt_has_aal2` |
| `lazywait-catalog/index.ts:36-39` asks `is_admin()` | `supabase/functions/_shared/adminAuth.ts:25,50` | true | lines 36-39 |
| Every function one of ours calls is `verify_jwt = false` | `supabase/functions/_shared/apiKeys.ts:17-19` | true | callees `account-delete-process`, `lazywait-sync`, `push-dispatch` |
| Nothing in the tree reads a legacy key | `supabase/functions/_shared/apiKeys.ts:31-33` | true outside tests | `SUPABASE_SERVICE_ROLE_KEY`/`SUPABASE_ANON_KEY` appear only in a comment and in `account-delete-scheduler/handler_test.ts` |
| Verifier "fails closed on any missing/oversized/mis-shaped input" | `supabase/functions/_shared/authHook.ts:101` | false for "oversized" | no size check (F-EFA-01-003) |
| Module "NEVER logs anything and NEVER stores the OTP" | `supabase/functions/_shared/authHook.ts:12` | true | no `console`, no I/O in the file |
| `activeOrders` = not delivered/cancelled | `supabase/functions/_shared/accountDeletion.ts:33` | true | `account-delete-process/index.ts:28`; `order_status` enum has exactly those two terminal values |
| pendingOnlineOrders = "online orders still awaiting payment" | `supabase/functions/_shared/accountDeletion.ts:34` | false in the cancelled case | the query includes cancelled unpaid orders (F-EFA-01-001) |
| "Every function here is deterministic and idempotent" | `supabase/functions/_shared/accountDeletion.ts:6` | true | no state, no clock, no randomness |
| Broadcast targets `is_active` and `promos_enabled` only | `supabase/functions/_shared/auditTrailWiring.test.ts:15-16` | true as pinned | the test's exact-string assertion passes on `push-dispatch` at the pinned commit |
