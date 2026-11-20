# MAU-02 cross-references

Facts from the notification package that other packages need. Each is a claim
to check in the named package, not a finding of that package.

## Calls this package makes

- `pushDevices.mine()` (`apps/mobile/src/services/api.ts:705`) selects `*` from
  `push_devices` with no filter, relying on RLS. At the end of the local chain
  the only SELECT policy is `push_devices_select_own`, role `{authenticated}`,
  `(select auth.uid()) = customer_id` (the admin policy was dropped by
  `20261011120000_drop_push_devices_admin_select.sql`). Whether that drop is
  applied live is for the live phase.
- `register_push_device(p_token, p_platform, p_lang, p_order_updates, p_promos)`
  (`api.ts:715-721`): argument names match the SQL signature. Both preferences
  are always passed, so the SQL `coalesce` defaults never decide a row.
- `deactivate_push_device(p_token)` (`api.ts:729`): called only from
  `DeleteAccountScreen.tsx:149`, before sign-out, so the owner-scoped rule
  (`20260919120000`) still matches the caller's own row.

## Stale claims found outside this package

- `supabase/migrations/20260919120000_security_audit_db_hardening.sql:160-161`
  says "the shared-handset sign-out still works: `usePushDeviceSync` calls this
  while the caller still owns the row". `usePushDeviceSync` never calls
  `deactivate_push_device`; only account deletion does, and sign-out
  deliberately does not (`ProfileScreen.tsx:34-40`). For the DBM package that
  owns this migration.
- `apps/mobile/src/services/api.ts:727`: "Deactivate THIS device's token
  (sign-out path; works across owners)". Neither part is true now. For the MAU
  package that owns `services/api.ts`.
- `apps/mobile/src/features/onboarding/useNotificationOnboarding.ts:68-69`:
  "a customer who reads it has read everything the notice would say". Since the
  2026-11-18 opt-in copy, the prompt says offers are off and the notice says
  they are on, so prompt mode's `markSeen()` (line 75) suppresses a later notice
  that would say something the prompt did not. Reachable only where a row with
  offers on exists for this customer and token while OS permission is not
  granted and first run is unspent (for example after a reinstall that keeps
  the token). For the package that owns `useNotificationOnboarding.ts`.

## Parity pairs

- `sendLifecycle.ts` mirrors `supabase/functions/push-dispatch/index.ts:377-458`;
  the rules agree today, nothing enforces it (F-MAU-02-002).
- `pushDeviceOwnership.ts` mirrors `register_push_device` and
  `deactivate_push_device`; deactivation has diverged (F-MAU-02-001).
- `isValidExpoToken` (`pushDeviceOwnership.ts:31-34`) and the SQL token guard
  (`20260714090000_push_notifications.sql`, in `register_push_device`) use the
  same trim, length 10-200 and pattern `^Expo(nent)?PushToken\[[A-Za-z0-9_-]+\]$`.
