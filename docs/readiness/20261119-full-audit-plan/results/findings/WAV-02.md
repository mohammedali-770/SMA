# WAV-02 findings: console admin views (alerts, banners, branches, health)

Package files (pinned commit `fe53628`): 14 files under `src/components/admin/view/` (alerts view-state and fixtures, `BannerRow`, `BranchCard`, the delivery-areas and working-hours editors with their helpers and tests, `consoleClock.test.tsx`, `HealthJobsTable`, `HealthMetric`, `HealthSystemCard.test.tsx`).

Current tree (`50a2241`, `auditcur3`): `diff -q` against the pinned tree found 13 of the 14 files byte-identical. The only difference is `consoleClock.test.tsx:134`, which now passes `canRead` to `OrdersRequiringVerificationCard`. Every location cited below is therefore unchanged at the same line in the current tree. That makes every finding "Fixed since the pinned commit: no".

Local database: a Postgres cluster was up on `/var/run/postgresql`, but `psql -l` listed only `ap_tpl` and `postgres`. `sma_chain_template` was not there, so nothing was executed against SQL. Server-side claims below come from reading the migration files. Vitest was not run either, because it writes a cache under `node_modules`, which is outside `results/`.

## Summary

| ID  | Severity | Title                                                                                            | Effective today |
| --- | -------- | ------------------------------------------------------------------------------------------------ | --------------- |
| 001 | low      | Clearing a branch's delivery ETA never reaches the database                                      | yes             |
| 002 | low      | English-only words on the branch, banner and job surfaces of the Arabic console                  | yes             |
| 003 | low      | Close Branch, Delivery and Pickup go live on a single click with no confirmation                 | yes             |
| 004 | low      | `HealthSystemCard.test.tsx` cannot catch the forgotten-counter defect its docblock says it guards | yes             |
| 005 | low      | `BannerRow`: false "same function the mobile app uses" claim; expired banners read SCHEDULED     | yes             |
| 006 | low      | Delivery-areas editor: false empty state on load failure, non-atomic reorder, mislabelled test   | yes             |
| 007 | info     | Alerts view: stale docblocks, filters for subsystems that emit no alerts, failed timeline reads empty | yes        |

No critical or high finding.

### F-WAV-02-001 Clearing a branch's delivery ETA never reaches the database

- Severity: low
- Aspect: correctness, data
- Where: `src/components/admin/view/branches/BranchCard.tsx:162-171` (ETA field, `allowEmpty`, `onCommit={(v) => onUpdate({ estimatedDeliveryMinutes: v ?? undefined })}` at `:165`); `src/lib/mappers.ts:449-451`; `src/context/AppContext.tsx:1157-1168`; the same pattern in `src/components/admin/BranchEditModal.tsx:86`
- Effective: yes
- What is wrong: the ETA field accepts an empty value (`allowEmpty`, placeholder `—`). `NumericCommitField` reports a cleared field as `null` (`NumericCommitField.tsx:20,68`). `BranchCard` converts that `null` to `undefined`. `branchPatchToDb` writes the column only when the patch value is not `undefined` (`mappers.ts:449` `if (patch.estimatedDeliveryMinutes !== undefined) {`, then `:450` `out.estimated_delivery_minutes = patch.estimatedDeliveryMinutes ?? null;`). So the clear is dropped and the patch sent is `{}`. `updateBranchSettings` updates the local copy first, then calls `refreshCatalog()`, which reloads the stored ETA. The mapper's `?? null` shows that `null` is the intended way to clear the column, but no caller can send it: `BranchEditModal.tsx:86` also maps an empty ETA to `undefined`.
- Evidence: the four lines quoted above. `src/types.ts:48` `estimatedDeliveryMinutes?: number; // display-only ETA`, so the type itself has no `null`.
- How to reproduce or confirm: on a local stack, clear the ETA field on a branch card and blur it. Read `branches.estimated_delivery_minutes`; it still holds the old value. What PostgREST does with the resulting empty `update({})` is unknown: it is either a no-op or an error shown in the dashboard banner. Either way, nothing is written. Not executed here.
- Impact: an operator cannot withdraw a delivery-time promise from the console. The field empties, then the old value comes back without any message. The only workaround is to type a different number. The ETA does not affect pricing.
- Confidence: confirmed by reading the code path. The empty-PATCH response is unknown; running the step above would settle it.
- Suggested fix: pass `null` through, i.e. widen `Branch.estimatedDeliveryMinutes` to allow `null`, and send `null` from both the card and the edit modal.
- Live step implied: none (the web build deploys on merge, CLAUDE.md §13).

### F-WAV-02-002 English-only words on the branch, banner and job surfaces of the Arabic console

- Severity: low
- Aspect: bilingual, truth of names
- Where: `BranchCard.tsx:92` (`'OPEN' : 'CLOSED'`), `:126,130` (`'ON' : 'OFF'` inside Arabic labels), `:134` (`POS:` prefix), `:281` (`'Close Branch Maintenance' : 'Open Branch Operational'`, with no Arabic branch at all), `:313` (`'Available' : 'Sold Out'`); `BannerRow.tsx:58` (`alt={b.title_en ?? 'banner'}`); `HealthJobsTable.tsx:51` (raw `job.latest_status`, for example `succeeded`, shown as-is)
- Effective: yes
- What is wrong: every other label in these components branches on `isRTL` or `isAr`. The strings listed above do not, so the Arabic console shows English words on the branch board's most important controls: the open/close button and per-product stock.
- Evidence: the lines quoted. Contrast `BranchCard.tsx:179-180`, where the same ON/OFF meaning is localized (`isRTL ? 'مفعّل' : 'ON'`).
- How to reproduce or confirm: render `BranchCard` with `adminLang="ar"` and read the text content.
- Impact: Arabic-speaking staff read mixed-language controls, and the label of the branch close button is not translated.
- Confidence: confirmed
- Suggested fix: add Arabic for each string, or move them to `ADMIN_LOCALES`.
- Live step implied: none

### F-WAV-02-003 Close Branch, Delivery and Pickup go live on a single click with no confirmation

- Severity: low
- Aspect: destructive or live-at-once actions (§5.6)
- Where: `BranchCard.tsx:274-283` (open/close), `:174-189` (delivery and pickup chips), `:192-204` (untimed pause); writes go through `BranchPoliciesPanel.tsx:149` to `AppContext.updateBranchSettings` and a direct `branches` update (`src/lib/api.ts:1067,1137-1138`)
- Effective: yes
- What is wrong: one click sets `is_active = false`, which takes the branch off the customer app. The delivery and pickup chips work the same way. There is no confirmation, and the control's label does not say that customers stop seeing the branch. The branch delete next to it has a typed confirmation (`BranchPoliciesPanel.tsx:87-88`), and the timed pause has its own dialog. The server check is real: `branches_admin_write`, `for all ... using (public.is_admin())` (`20260707120200_catalog.sql:116-126`), and the accountant sees these controls disabled. This is a design choice the file records ("the fee they typed is the fee that applies", `BranchCard.tsx:8-10`), so it is reported, not called a defect of the gate.
- Evidence: `BranchCard.tsx:276` `onClick={() => onUpdate({ isActive: !branch.isActive })}`; no `confirm` in the file (searched `confirm`; the same search finds `window.confirm` in `DeliveryAreasEditor.tsx:112`).
- How to reproduce or confirm: click "Close Branch Maintenance" on any card. The branch closes at once.
- Impact: on a grid of 40 cards, one misclick closes a branch to customers until somebody notices. It is reversible with one click.
- Confidence: confirmed
- Suggested fix: confirm, naming the branch and the customer effect, for close and for turning delivery or pickup off.
- Live step implied: none

### F-WAV-02-004 `HealthSystemCard.test.tsx` cannot catch the forgotten-counter defect its docblock says it guards

- Severity: low
- Aspect: tests, truth of comments
- Where: `src/components/admin/view/health/HealthSystemCard.test.tsx:14-17,39-48,53-67,79-86`; `src/components/admin/view/health/HealthSystemCard.tsx:171-172,177-183`
- Effective: yes
- What is wrong: the docblock says the suite will "assert the whole set, so the next counter added to the payload and forgotten here fails a test instead of quietly reading 0". It cannot do that. The fixture `FULL` is written by hand, and it already holds four keys that the card never renders (`worst_overdue_minutes`, `untimed_closures`, `paused_branches`, `disabled_areas`). The suite passes anyway. A key added in SQL appears in neither the fixture nor the card, so nothing fails. The "reads 0" case at `:79-86` checks only `toContain('0')`, and `paused_branches` and `disabled_areas` are also 0, so a card bound to either of those keys would pass that case too. Separately, `HealthSystemCard.tsx:171-172` says "`healthView.test.ts` now pins the set"; that file has no `closed_sizes` or `branch_availability` metric case (it matches `branch_availability` only in `attentionText` cases, `:172-178`). As a side effect, the card never shows paused branches or disabled areas, although its description promises "delivery closures" (`HealthSystemCard.tsx:99`). The snapshot sends both (`20260925120000_health_card_variant_coverage.sql:1051-1052`).
- Evidence: the lines quoted. `grep -n closed_sizes src/components/admin/view/health/healthView.test.ts` finds nothing, while the same term finds `HealthSystemCard.tsx:180`.
- How to reproduce or confirm: delete the `Closed sizes` metric line from the card. Only the cases that name that label fail. Then add a new key to `FULL` that the card does not render. Every case still passes.
- Impact: the regression this file was written for (#394) can come back silently.
- Confidence: confirmed by reading; the mutations were not executed.
- Suggested fix: assert the card's metric set against a list of keys the snapshot emits, maintained next to the SQL. Use distinct non-zero values for every key. Fix the pointer comment.
- Live step implied: none

### F-WAV-02-005 `BannerRow`: false "same function the mobile app uses" claim; expired banners read SCHEDULED

- Severity: low
- Aspect: truth of comments, correctness, bilingual
- Where: `src/components/admin/view/banners/BannerRow.tsx:4-6,47-51,89-96`
- Effective: yes
- What is wrong: (a) the docblock says the LIVE pill comes from `selectActiveBanners`, "the same function the mobile app uses". The mobile app does not import it. `apps/mobile/src/services/api.ts:128-132` selects `homepage_banners` and relies on the RLS policy `homepage_banners_select_public` (`20260712130000_homepage_banners.sql:52-59`). `src/lib/banners.ts:58-63` itself calls the helper a mirror. The two predicates agree today (`starts_at <= now`, `ends_at >= now`), so this is a parity claim stated as identity. (b) A banner that is active but outside its window reads `SCHEDULED` in English, which covers expired banners too. The Arabic label says scheduled or expired (`'مجدول/منتهٍ'`). (c) The up and down buttons are not disabled at the ends of the list. The panel writes `sort_order + delta` (`BannerManagementPanel.tsx:343`), so moving the first banner up writes 0, then negative values.
- Evidence: the lines quoted. Searching `apps/mobile/src` for `selectActiveBanners` finds nothing; the same search finds `src/components/admin/BannerManagementPanel.tsx:76`.
- How to reproduce or confirm: render a row with `is_active: true` and an `ends_at` in the past. The English pill reads SCHEDULED.
- Impact: an admin reads an expired campaign as upcoming. A reader trusts a parity that nothing tests.
- Confidence: confirmed
- Suggested fix: correct the comment. Split SCHEDULED and EXPIRED. Disable the move buttons at the ends.
- Live step implied: none

### F-WAV-02-006 Delivery-areas editor: false empty state on load failure, non-atomic reorder, mislabelled test

- Severity: low
- Aspect: failure visibility, concurrency, tests, truth of text
- Where: `src/components/admin/view/branches/DeliveryAreasEditor.tsx:47-53,64-71,79-82,86-89`; `DeliveryAreasEditor.test.tsx:116-120`
- Effective: yes
- What is wrong: (a) when `branchConfig.areas()` rejects, `areas` stays `[]` and the editor prints "No areas yet." next to the error notice, the same false-empty pattern as F-WAD-02-001. (b) `move` sends one `admin_update_delivery_area` call per renumbered row, in sequence. If a later call fails, the order is left half-applied. A second admin moving at the same time can interleave and leave duplicate `sort_order` values. (c) The test "surfaces a server refusal instead of failing silently" makes the LOAD reject, but with a WRITE's message ("Only admins may add a delivery area", which is the text of `admin_add_delivery_area`, `20260820120500_branch_delivery_rpcs.sql:251`). No case covers a failed add, move or delete. (d) The notice says "disabling one here does not stop orders", but this editor has no disable control. Disabling lives in the call-centre console (`CallCentreConsole.tsx:431`, `opsApi.ts:466`). The server gates are correct: each admin RPC raises `42501` unless `is_admin()`, and execute is revoked `from public, anon` (`:320-336`).
- Evidence: `:50-51` `} catch (e) { setError(...` with no load-failed flag; `:86` `{areas.length === 0 ? (`; `:67-68` loop of awaits.
- How to reproduce or confirm: mock `areas` to reject and read the output. For (b), make `moveArea` reject on its second call.
- Impact: an admin is told a branch has no areas while the list failed to load. The reference order can be left scrambled. Write failures are untested.
- Confidence: confirmed by reading; not executed.
- Suggested fix: track load success. Do the reorder in one RPC. Add write-failure tests. Reword the notice to "disabling one (call-centre console)".
- Live step implied: a single reorder RPC would need a migration (§5).

### F-WAV-02-007 Alerts view: stale docblocks, filters for subsystems that emit no alerts, failed timeline reads empty

- Severity: info
- Aspect: truth of comments, dead code, failure visibility
- Where: `src/components/admin/view/alerts/alertsFixtures.ts:8-9`; `src/components/admin/view/alerts/alertsView.ts:4-9,26-29,145-151`
- Effective: yes
- What is wrong: (a) `alertsFixtures.ts` says "Nothing in `src/components` imports this module". `src/components/admin/OperationsAlertsPanel.states.test.tsx:27` does. Only tests import it, so it does not ship, but the sentence is false as written. (b) `alertsView.ts:4-9` says the states test asserts that no realtime subscription, polling timer or acknowledge control appears. That test asserts no polling (`:242`) and no acknowledge (`:254`). Nothing in it searches for a realtime subscription (`subscribe` and `channel` find nothing in that file; `acknowledge` finds `:254`). (c) `SUBSYSTEMS` offers `email` and `otp` as inbox filters. No alert condition carries either subsystem: the latest `operations_alerts_derive_pre_stranded` (`20260925120000`, from `:1224`) and `operations_alerts_derive` (`20260914120000`) emit `platform`, `lazywait`, `order_integrity`, `order_flow`, `account_deletion`, `database_jobs`, `branch_availability`, `payment` and `push`. The same search finds `push`. Those two filters can therefore only ever show an empty inbox. (d) A failed timeline fetch is cached as `[]` and reads "No events", a false empty that the file preserves on purpose and documents.
- Evidence: the lines quoted.
- How to reproduce or confirm: the searches stated in each item.
- Impact: small. Readers rely on contract claims that are partly untrue. Two filters can never match anything.
- Confidence: confirmed for (a), (b) and (d). (c) is likely, since a future condition could add those subsystems.
- Suggested fix: correct the comments. Add a realtime assertion or drop the claim. Drop or annotate the two filters.
- Live step implied: none
