# WAD-10 cross-references

- **Edge Function package for `admin-push-dispatch`** (`supabase/functions/admin-push-dispatch/index.ts:255-268`): the recipient query reads every `admin_push_subscriptions` row with no check that the owning admin still passes the admin predicate; only the self scope filters by `admin_id`. Relevant to F-WAD-10-004.
- **Database package for `20260927120000_admin_push_subscriptions.sql`**: `delete_admin_push_subscription` and `admin_push_state` are caller-scoped (lines 175-176, 201-204), which is what makes F-WAD-10-001 case (b) behave as described. The save RPC reassigns a row on endpoint conflict (lines 149-150), so a second admin subscribing on the same browser takes the row over.
- **App context package** (`src/context/AppContext.tsx:781-786`): `signOut` performs no push cleanup (F-WAD-10-004).
- **Service worker package** (`src/lib/pwa/registerServiceWorker.ts:25-27`): registration failure resolves null and is invisible to the hook, so `serviceWorker.ready` can wait forever (F-WAD-10-003).
- **Console views package** (`PushBell.tsx:36,74-89`): the failed label overrides the state label; a `denied` state renders non-interactive (F-WAD-10-002, F-WAD-10-007).
