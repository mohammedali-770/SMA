# Objects the CI harness defines (SQH-01)

None of these objects exist in Production as written here. They exist only in
CI and local harness databases. Supabase provides the real ones.

| Object | Defined by | Note |
| --- | --- | --- |
| roles `anon`, `authenticated` (nologin noinherit), `service_role` (bypassrls) | `bootstrap.sql:32-43` | the runner is a superuser member of all three (`:47`) |
| default privileges in `public` for tables, functions, sequences | `bootstrap.sql:117-122` | for the running role only; PG16 has no MAINTAIN |
| `auth.users` (9 columns) | `bootstrap.sql:153-163` | DML granted to `authenticated` (`:229`), unlike Supabase |
| `auth.jwt`, `auth.uid`, `auth.role`, `auth.email` | `bootstrap.sql:179-221` | `auth.uid` is replaced by `harness.sql:14` for the suites |
| publication `supabase_realtime` | `bootstrap.sql:241-246` | created empty |
| `cron.job`, `cron.job_run_details`, `cron.schedule`, `cron.unschedule` ×2 | `bootstrap.sql:255-318` | recording only; never fires |
| `net.http_request_queue`, `net.http_post` | `bootstrap.sql:324-355` | no `net._http_response`, no `net.http_get` |
| `storage.buckets`, `storage.objects` (RLS on), `storage.operation`, `allow_only_operation`, `allow_any_operation` | `bootstrap.sql:366-465` | buckets has no RLS here |
| `vault.secrets`, `vault.decrypted_secrets`, `vault.create_secret`, `vault.update_secret` | `bootstrap.sql:470-532` | plaintext; the view is updatable (F-SQH-01-001) |
| `public.current_app_role()` (override) | `harness.sql:31-49` | replaces `20260707120100_profiles.sql:27-32` for the suites only |
| `public.jwt_has_aal2()` (override, `true`) | `harness.sql:61-67` | replaces `20260810142000_staff_mfa_aal2.sql:23-30` for the suites only |
| schema `sql_ci_existing` | `existing-data.sh:168-215` | existing-data stage database only |
