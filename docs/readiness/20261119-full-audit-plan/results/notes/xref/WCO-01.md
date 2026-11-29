# WCO-01 cross-references

- `src/App.tsx` routes through `chooseConsoleAudience` (`src/lib/consoleAudience.ts`); `admin` = admin or accountant behind `StaffMfaGate`; `ops` = branch_staff or call_center with no MFA gate, by design (`src/lib/roles.ts:32-43`). Server checks for ops RPCs belong to the WOP packages.
- `AdminDashboard` shows Settings, Integrations, Legal, Menu, Banners, Branches and Comps to an accountant; only coupons (role) and three capability tabs are hidden. Writes from those panels must be refused server-side by `is_admin()`; the panels' own packages (WAD-*) own that check.
- `OperationsAlertsPanel` receives `isAdmin={canTriage}` (`AdminDashboard.tsx:362`), and `canTriageRole` is `role === 'admin'` (`src/lib/orderIntegrityTriage.ts:12`): role only, no AAL2 test in the client; the RPCs decide.
- `MapSearchBox` is used by `src/components/admin/DeliveryZoneModal.tsx:351` and `src/components/mobile/LocationPicker.tsx:141`; the Google key travels in `X-Goog-Api-Key` from the browser, so its referrer restriction (dashboard state) is the only control on it.
- `ObservabilityErrorBoundary` relies on `apps/mobile/src/lib/observability/webCore.ts:261-276` and `sanitizeEvent` in `beforeSend` (`:145-156`); event scrubbing belongs to the observability package.
- Session sharing: console `src/lib/supabase.ts:26-28` uses default storage; `/app` web export uses `apps/mobile/src/lib/secureSessionStorage.ts` (web branch at `:54`). AccessNotices' shared-session claim rests on both resolving to the same default key.
