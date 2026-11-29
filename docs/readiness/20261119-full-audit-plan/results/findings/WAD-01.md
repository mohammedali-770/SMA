# WAD-01 findings: console admin panels (banners, branch import, branch editor, branch board, comped-customer test)

Package files (pinned commit `fe53628`): `src/components/admin/BannerManagementPanel.tsx`, `BranchDataImportPanel.test.tsx`, `BranchDataImportPanel.tsx`, `BranchEditModal.test.tsx`, `BranchEditModal.tsx`, `BranchPoliciesPanel.test.tsx`, `BranchPoliciesPanel.tsx`, `CompMembersPanel.test.tsx`.

Current tree (`50a2241`, `auditcur3`): seven of the eight files are byte-identical to the pinned tree (`cmp -s` printed nothing for each). The eighth, `BranchEditModal.tsx`, differs on one line only: `:199` `text-danger-ds` became `text-danger-ink` (the status-ink fix). So every finding below is "Fixed since the pinned commit: no" unless its own line says otherwise, and the line numbers are the same in both trees except where a current path is given.

Local database: the Postgres cluster on `/var/run/postgresql` is not running (`psql -h /var/run/postgresql -l`: "connection ... failed: No such file or directory"; no postgres process). Nothing in this package was executed against SQL. Every server-side claim is read from the migration files and says so. Component behaviour was executed instead, in a scratch copy of `src/` outside the repository (vitest 4.1.12, jsdom, React 19): the four test files here pass unchanged (40 tests), and six scratch tests or mutants were run against them. The scratch copy is not part of the tree; nothing under the pinned worktree was edited.

## Summary

| ID  | Severity | Title                                                                                                                | Effective today |
| --- | -------- | -------------------------------------------------------------------------------------------------------------------- | --------------- |
| 001 | medium   | Branch editor Save does not wait for the branch write: it closes as saved, writes hours anyway, and shows no failure | yes             |
| 002 | medium   | Branch editor saves every field from a snapshot taken at open, undoing a concurrent close or fee change              | yes             |
| 003 | medium   | Typing a fee or coordinate in the branch editor drops digits (`10.05` becomes `105`)                                 | yes             |
| 004 | medium   | The test that guards the hours data-loss fix cannot fail; the bug it names survives a mutant                         | yes             |
| 005 | medium   | Branch delete confirmation names two things deleted; the delete cascades through a dozen tables and orphans secrets  | yes             |
| 006 | low      | Importer: after a partly failed area apply the failed rows are labelled "already there" and Add is disabled          | yes             |
| 007 | low      | Banner "Category" tap action does nothing in the app, the target is a typed UUID, and a comment cites a picker       | partly          |
| 008 | low      | Banner panel prints "No banners yet." and "Banners (0)" beside a failed load                                         | yes             |
| 009 | low      | Banner schedule is read in the browser zone, end-before-start is accepted, and order buttons can do nothing          | yes             |
| 010 | low      | Hours import: the template pre-fills "closed" for every branch and Apply overwrites without showing what is there    | yes             |
| 011 | low      | Branch editor smaller defects: ETA cannot be cleared, edits before hours load are lost, half-cleared pin is saved    | yes             |
| 012 | low      | Comments and test names that disagree with the code, and test gaps on the panels in this package                     | yes             |

No critical or high finding.

### F-WAD-01-001 Branch editor Save does not wait for the branch write: it closes as saved, writes hours anyway, and shows no failure

- Severity: medium
- Aspect: failure visibility, correctness, truth of comments, authorization (console)
- Where: `src/components/admin/BranchEditModal.tsx:81-105` (`handleSave`, especially `:88-99`); `src/components/admin/BranchPoliciesPanel.tsx:77-79` (`handleSaveBranch`); `src/context/AppContext.tsx:180` (type) and `:1157-1169` (`updateBranchSettings`); `src/lib/api.ts:1137-1139` (`wrapUpdate`)
- Effective: yes
- What is wrong: the modal types `onSave` as `Promise<void>` (`BranchEditModal.tsx:26`) and awaits it (`:88`), but the function it is given returns nothing. `handleSaveBranch` awaits `updateBranchSettings(...)`, which is declared `=> void` (`AppContext.tsx:180`) and runs its write in an un-returned async function (`:1160-1168`), reporting a failure only through `setWriteError`. So `await onSave(...)` resolves at once, whether or not the branch update succeeded. `handleSave` then runs `branchConfig.saveWorkingHours` immediately (`:98`) and calls `onClose()` (`:99`). Three consequences: (a) a rejected branch edit still closes the modal as if saved, and the modal's own error notice (`:215`) can never show a branch failure; the only trace is a banner elsewhere in the dashboard; (b) the comment at `:96-97`, "Written after the branch patch so a rejected branch edit does not leave hours changed", is false, because the hours write does not wait for the patch and a rejected patch still leaves the new hours stored; (c) `wrapUpdate` does not ask how many rows changed (`api.ts:1138`), so an update that row-level security filters to zero rows returns no error at all and the panel then re-reads the unchanged row.
- Evidence: `BranchEditModal.tsx:88` `await onSave({`; `:96-99` `// Hours are a separate table with its own admin RPC. Written after the branch patch so a rejected branch edit does not leave hours changed.` / `if (hoursLoaded) await branchConfig.saveWorkingHours(branch.id, week);` / `onClose();`. `BranchPoliciesPanel.tsx:78` `if (editBranchId) await updateBranchSettings(editBranchId, patch);`. `AppContext.tsx:180` `updateBranchSettings: (id: string, updates: Partial<Branch>) => void;`; `:1160-1168` `void (async () => { try { await adminApi.updateBranch(...); await refreshCatalog(); } catch (e) { setWriteError(...); await refreshCatalog(); } })();`. `api.ts:1138` `const { error } = await supabase.from(table).update(patch).eq('id', id); if (error) throw new Error(error.message);`. Executed in the scratch copy: with `onSave` returning `undefined` (the real shape), a click on Save produced one `onClose` call and a `saveWorkingHours` call with no wait. The existing tests hide this because they pass `vi.fn()` (`BranchEditModal.test.tsx:43-54`).
- How to reproduce or confirm: render `BranchEditModal` with `onSave={() => { void Promise.reject(new Error('refused')); }}` and `workingHours` resolving a week; click Save; `saveWorkingHours` is called and `onClose` is called, and no error text appears in the modal. Read-only confirmation of the row-count point needs a database and was not run.
- Impact: an administrator who edits a branch (a name, a fee, the pin, the Open toggle) while the write is refused, for example by a lapsed session or a database error, sees the modal close as if it had saved. Hours they changed in the same sitting are stored even though the branch edit is not. The cost is a wrong belief about what is live on a customer-facing branch, corrected only if they notice a banner or the card reverting.
- Confidence: confirmed (static reading of the five sites plus an executed scratch test of the modal side; the server-side zero-row behaviour is read from `wrapUpdate`, not run)
- Suggested fix: direction only: have `updateBranchSettings` return its promise (or give the modal a version that does) so the modal can wait, show the failure and keep itself open; write the hours only after the branch write succeeded; make `wrapUpdate` assert a row was changed.
- Live step implied: none (client change, ships with the console deploy)
- Fixed since the pinned commit: no. Current paths: `src/components/admin/BranchEditModal.tsx:86-99`, `src/components/admin/BranchPoliciesPanel.tsx:77-79`, `src/context/AppContext.tsx:181,1178-1190`, `src/lib/api.ts:1190-1192`; text unchanged.

### F-WAD-01-002 Branch editor saves every field from a snapshot taken at open, undoing a concurrent close or fee change

- Severity: medium
- Aspect: concurrency, correctness, data
- Where: `src/components/admin/BranchEditModal.tsx:46-66` (state seeded once from `branch`), `:88-95` (save payload)
- Effective: yes
- What is wrong: each field is copied into `useState` at mount and never re-synced from the `branch` prop. `handleSave` then sends all of `nameEn`, `nameAr`, `addressEn`, `addressAr`, `phone`, `latitude`, `longitude`, `deliveryFee`, `minDeliveryOrder`, `estimatedDeliveryMinutes`, `deliveryEnabled`, `pickupEnabled`, `isActive` and `email`, changed or not. The branch board is the screen where an operator reacts to the day (`BranchPoliciesPanel.tsx:19-29`), with toggles that write at once. If someone closes pickup, switches a branch off or changes the fee from the card while a modal is open on that branch, saving the modal writes the old values back.
- Evidence: `BranchEditModal.tsx:61-66` `useState<number>(branch.deliveryFee ?? 0)` ... `useState<boolean>(branch.pickupEnabled ?? true)`, `useState<boolean>(branch.isActive ?? true)`; `:88-95` the full object literal. Executed in the scratch copy: opened with `pickupEnabled: true, isActive: true, deliveryFee: 10`, re-rendered with the prop `pickupEnabled: false, isActive: false, deliveryFee: 25` (a manager's change arriving), clicked Save: the patch passed to `onSave` was `pickup=true active=true fee=10`.
- How to reproduce or confirm: as above, local only.
- Impact: two administrators, or an administrator and a manager using the card toggles, on the same branch: the later modal save silently reopens a branch that was just closed, re-enables pickup or delivery that was just paused, or reverts a fee. The branch is then orderable by customers when it was deliberately not. Requires a modal left open across another person's change, which is uncommon but is exactly the rush-hour situation the board exists for. The pause timer is not affected (`deliveryTemporarilyClosed` is not in the patch).
- Confidence: confirmed (executed)
- Suggested fix: direction only: send only the fields the administrator changed, or re-seed the untouched fields from the live prop.
- Live step implied: none
- Fixed since the pinned commit: no. Current path: `src/components/admin/BranchEditModal.tsx:46-66,88-95`, unchanged.

### F-WAD-01-003 Typing a fee or coordinate in the branch editor drops digits (`10.05` becomes `105`)

- Severity: medium
- Aspect: inputs, money and units, correctness
- Where: `src/components/admin/BranchEditModal.tsx:29-32` (`num`), `:159-160` (delivery fee and minimum), `:186-187` (latitude and longitude); contrast `src/components/admin/view/branches/BranchCard.tsx:140-145` and `src/components/admin/view/NumericCommitField.tsx`
- Effective: yes
- What is wrong: these four fields are controlled `type="number"` inputs whose state is a number round-tripped through `parseFloat`: `onValueChange={(v) => setDeliveryFee(num(v))}` with `value={String(deliveryFee)}`, and `value={lat ? String(lat) : ''}`. When the administrator types a trailing zero after a decimal point, the parsed number prints without it and React writes that shorter text back into the input. The zero is lost, and the next digit lands one place wrong. The same round trip turns a cleared field into `0`. `BranchCard.tsx:140-146` records this exact defect for the board's fields ("persisted `2` while an operator typed `25`") and fixed it with `NumericCommitField`; the modal still has the old pattern.
- Evidence: `BranchEditModal.tsx:29-32` `const num = (v: string): number => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };`; `:159` `value={String(deliveryFee)} onValueChange={(v) => setDeliveryFee(num(v))}`; `:186` `value={lat ? String(lat) : ''} onValueChange={(v) => setLat(num(v))}`. Executed in the scratch copy: with latitude showing `24.7`, a change event carrying `24.70` left the input showing `24.7`; a change event carrying `10.0` in the fee field left it showing `10`. Typing `10.05` therefore reaches `10`, `10`, then `105`.
- How to reproduce or confirm: render the modal and fire change events with those two values as above, then read the input value; browser behaviour was not run in a real browser, only React 19 in jsdom, so the exact keystroke experience is likely rather than seen.
- Impact: a delivery fee of 10.05 SAR, or a branch pin typed digit by digit such as 24.7036, is stored as a different number with no sign anything went wrong. The fee case is a tenfold error on a customer-facing charge. Pasting a whole value, or placing the pin on the map, avoids it, which is why it has gone unnoticed.
- Confidence: likely (executed in jsdom with React 19; not in a browser)
- Suggested fix: direction only: use the board's commit-on-blur numeric field, or keep the typed text as the state and parse at save.
- Live step implied: none
- Fixed since the pinned commit: no. Current path: `src/components/admin/BranchEditModal.tsx:29-32,159-160,186-187`, unchanged.

### F-WAD-01-004 The test that guards the hours data-loss fix cannot fail; the bug it names survives a mutant

- Severity: medium
- Aspect: tests, data
- Where: `src/components/admin/BranchEditModal.test.tsx:64-74` (the `NEVER writes hours when the read failed` test, assertion at `:73`)
- Effective: yes
- What is wrong: the test is the only guard for the data-loss defect described at `BranchEditModal.tsx:112-116` (a failed hours read treated as loaded would overwrite a branch's real trading hours with seven closed days). Its assertion is `await waitFor(() => expect(config.saveWorkingHours).not.toHaveBeenCalled())`. A `waitFor` on a negative assertion returns as soon as its first check passes, and that first check runs before the handler has got past `await onSave(...)`, so it passes whether or not the write is going to happen.
- Evidence: `BranchEditModal.test.tsx:72-73` `fireEvent.click(await screen.findByRole('button', { name: /^Save$/i }));` / `await waitFor(() => expect(config.saveWorkingHours).not.toHaveBeenCalled());`. Mutation run in the scratch copy: changing the catch at `BranchEditModal.tsx:122` to `{ setHoursError(true); setHoursLoaded(true); }` (the bug the test names) left all four tests passing. With the same mutant and the assertion changed to wait 50 ms and then assert, the test failed with `expected "vi.fn()" to not be called at all, but actually been called 1 times`. Restored, it passed.
- How to reproduce or confirm: the mutation above, in a scratch copy only.
- Impact: the regression the file's own comment calls "Data loss, not cosmetics" would ship green. Combined with F-WAD-01-001 (hours are written without waiting), the guard matters.
- Confidence: confirmed (mutation executed)
- Suggested fix: direction only: wait for something that must have happened (the branch `onSave` call), flush, then assert the negative.
- Live step implied: none
- Fixed since the pinned commit: no. Current path: `src/components/admin/BranchEditModal.test.tsx:64-74`, unchanged.

### F-WAD-01-005 Branch delete confirmation names two things deleted; the delete cascades through a dozen tables and orphans secrets

- Severity: medium
- Aspect: destructive actions, data, truth of comments
- Where: `src/components/admin/BranchPoliciesPanel.tsx:81-100` (prompt at `:87`); text at `src/components/admin/branchDeletion.ts:17,21`; cascades at `supabase/migrations/20260707…_catalog.sql:91`, `20260710…_delivery_zones.sql:32`, `20260728…_discounts_campaigns.sql:52`, `20260820…_ops_branch_scoping.sql:40`, `20260820…_branch_availability_snooze.sql:80`, `20260820…_branch_delivery_control.sql:63,85,101`, `20260820…_branch_modifier_availability.sql:23`, `20260910…_loyalty_multipliers.sql:87`, `20260916…_branch_delivery_requests.sql:43`, `20260917…_branch_reference_entries.sql:49,82`, `20260923…_branch_variant_availability.sql:52`
- Effective: yes (for a branch with no orders and no checkout sessions, the only kind the server lets an administrator delete)
- What is wrong: the prompt says the delete "also deletes its delivery area and all product-availability settings". Seventeen foreign keys reference `branches`; two block deletion (`orders` is `restrict`, `checkout_sessions` has no action), one is `set null` (admin push), and the rest are `on delete cascade`. So the same click also removes the branch's working hours, its list of delivery areas, its staff-branch assignments, its snooze and modifier and size availability rows, its branch-scoped discount campaigns and loyalty multipliers, its delivery requests, its reference-sheet entries, and two audit tables the schema describes as append-only: `branch_delivery_events` and `branch_availability_events`, plus `branch_reference_reveals` (the record of who revealed a stored credential). The reference-entry cascade also leaves any Vault secret behind: the only code that deletes a reference secret is the entry-delete RPC, which says "leaving it would accumulate unreferenced secrets that nothing can read and nobody can account for", and no trigger on `branches` runs on delete.
- Evidence: `branchDeletion.ts:21` `'This also deletes its delivery area and all product-availability settings, and cannot be undone. '`. `20260820…_branch_delivery_control.sql:99-101` `create table if not exists public.branch_delivery_events (` ... `branch_id uuid not null references public.branches(id) on delete cascade,` with the table comment "Append-only audit of every branch delivery-pause and area transition". `20260917…_branch_reference_entries.sql:301-305` `-- Remove the Vault row too: leaving it would accumulate unreferenced secrets ...` / `delete from vault.secrets where id = v_entry.secret_id;` inside the entry-delete function only. A search for delete-time triggers on branches (`grep -n "before delete\|after delete" supabase/migrations/*.sql | grep -i branch`) found none, after the same pattern found the known `create trigger ... on public.branches` insert/update triggers (`20260820…_...:191-195`, `20260820…_...:107-109`).
- How to reproduce or confirm: with a database, create a branch with a reference entry, a working-hours row and a delivery event, delete it as an admin, and count the rows left. Not run here (no database).
- Impact: an administrator deleting a mistaken or unused branch is told two things are lost and loses ten more, including the audit rows that say who paused delivery or revealed a credential, and leaves stored credentials in Vault with nothing pointing at them. The type-the-name step proves intent to delete the branch, not knowledge of what goes with it. Branches with orders cannot be deleted, which limits the exposure to unused branches.
- Confidence: confirmed (foreign keys and the secret delete read from the files; not executed)
- Suggested fix: direction only: list the real cascade in the prompt, or refuse to delete a branch that has reference entries or audit rows and offer deactivation; remove the Vault secrets in the delete path.
- Live step implied: a trigger or a changed foreign key would be a migration and its own owner-approved apply
- Fixed since the pinned commit: no. Current paths: `src/components/admin/branchDeletion.ts:21` unchanged; no later migration adds a delete-time hook (`grep` over the current `supabase/migrations/` found the same single `delete from vault.secrets`).

### F-WAD-01-006 Importer: after a partly failed area apply the failed rows are labelled "already there" and Add is disabled

- Severity: low
- Aspect: failure visibility, truth of comments, tests
- Where: `src/components/admin/BranchDataImportPanel.tsx:139-165` (marking at `:158-164`), labels at `:471-475`, button at `:482-497`; test gap at `src/components/admin/BranchDataImportPanel.test.tsx:195-206`
- Effective: yes
- What is wrong: after the apply loop, every row of the plan is set to `duplicate: true`, including rows whose `addArea` call failed. The preview then lists a failed row as "already there — skipped" and the button reads "Add 0 area(s)" and is disabled, while the outcome notice above it says "Partly applied" and names the failure. The comment at `:158-159` says "The rows just written are duplicates now", which is true of the written rows only.
- Evidence: `BranchDataImportPanel.tsx:160-163` `setAreasPlan({ ...areasPlan, rows: areasPlan.rows.map((r) => ({ ...r, duplicate: true })), });`. Executed in the scratch copy: one row, `addArea` rejecting with `boom`; after Apply the page held `Olaya — السليمانية` with `already there — skipped`, the failure line `Olaya / السليمانية: boom`, and the button `Add 0 area(s)` with `disabled` true. The only apply test (`:195-206`) uses a mock that always succeeds.
- How to reproduce or confirm: as above.
- Impact: low. The failure is named in the outcome list and pressing Check again re-reads the existing areas and shows the row as new, so nothing is lost; the preview just contradicts the notice for a moment and the retry path is not obvious.
- Confidence: confirmed (executed)
- Suggested fix: direction only: mark only the rows that were written (or skipped) as duplicates.
- Live step implied: none
- Fixed since the pinned commit: no. Current path: `src/components/admin/BranchDataImportPanel.tsx:158-164`, unchanged.

### F-WAD-01-007 Banner "Category" tap action does nothing in the app, the target is a typed UUID, and a comment cites a picker

- Severity: low
- Aspect: correctness, inputs, truth of comments
- Where: `src/components/admin/BannerManagementPanel.tsx:281-305` (Tap action select and the free-text id field); `apps/mobile/src/features/menu/BannerCarousel.tsx:122-125` (pinned); current tree `apps/mobile/src/features/menu/bannerRoute.ts:1-24` and `BannerCarousel.tsx:122-127`; `supabase/migrations/20261124…_catalog_image_url_checks.sql:38-39,181-187` (current tree only)
- Effective: yes for the Category option and the free-text field; the route injection the comment is about is partly fixed
- What is wrong: the panel offers Category as a tap action beside Product, and asks for a "Category ID" in a plain text box with the placeholder `uuid`. In the app only a product banner is tappable; the code says so itself: `// 'category' / 'none' -> no navigation (kept intentionally simple).` So an administrator can configure a category banner that does nothing when tapped. The id has no picker and no check in the panel; a mistyped product id used to build a route straight from the text. The current tree's `bannerRoute.ts:1-9` begins "nothing but the console's product picker ever wrote a product id into it", but the console panel in both trees has no picker: `BannerManagementPanel.tsx:295-303` is a `Field` with `placeholder="uuid"`.
- Evidence: `BannerManagementPanel.tsx:290` `<option value="category">{isRTL ? 'فئة' : 'Category'}</option>`; `:295-303` `<Field label={draft.action_type === 'product' ? ... 'Product ID' ... : ... 'Category ID'} ... placeholder="uuid" />`. `BannerCarousel.tsx:122-125` (pinned) `if (b.actionType === 'product' && b.actionValue) router.push(`/product/${b.actionValue}`); // 'category' / 'none' -> no navigation`. Current `bannerRoute.ts:19-24` returns `null` for anything but a product UUID. A search for a picker, `grep -n "picker\|Select a product\|products" src/components/admin/BannerManagementPanel.tsx`, found no match, after the same search found `BannerManagementPanel.tsx:290` as a known positive for `category`.
- How to reproduce or confirm: read the two files; no execution needed.
- Impact: a banner promising a category lands nowhere, and a wrong product id gives a banner that does nothing or opens a missing item. Customer-visible but harmless to money. Since #536 the app only follows a well-formed product UUID, and the new migration (written in that change; whether it is applied in Production is unknown here, nothing live was read) would make the database refuse any other value, which would surface in the panel as a raw error text.
- Confidence: confirmed
- Suggested fix: direction only: remove the Category option or implement it, and replace the id box with a picker.
- Live step implied: the migration's apply is its own owner action; the console change ships with a deploy
- Fixed since the pinned commit: partly. The app now allow-lists the route (`apps/mobile/src/features/menu/bannerRoute.ts:19-24`); the console panel is unchanged (`BannerManagementPanel.tsx:281-305`), and Category is still a no-op (`BannerCarousel.tsx:127`).

### F-WAD-01-008 Banner panel prints "No banners yet." and "Banners (0)" beside a failed load

- Severity: low
- Aspect: failure visibility
- Where: `src/components/admin/BannerManagementPanel.tsx:67-73` (`load`), `:179-183` (error notice), `:321-333` (list)
- Effective: yes
- What is wrong: when `bannerApi.list()` rejects, `load` sets `error` and clears `loading`, leaving `rows` as `[]`. The page then shows the red notice with Retry and, below it, "Banners (0)" and "No banners yet." There is no flag recording that the load failed. This is the same all-clear-beside-an-error pattern recorded as F-WAD-02-001 for the comped-customer panel.
- Evidence: `:69-71` `try { setRows(await bannerApi.list()); } catch (e) { setError(...); } finally { setLoading(false); }`; `:330-333` `) : rows.length === 0 ? (` ... `'No banners yet.'`. Not executed; follows from the render conditions.
- How to reproduce or confirm: mock `bannerApi.list` to reject and render; both the notice and "No banners yet." appear.
- Impact: low. The error notice is shown, so this is a reassurance defect rather than a hidden one, but an accountant reconciling which banners ran could read an empty list as fact.
- Confidence: likely (code read; not executed)
- Suggested fix: direction only: track load success and hide the count and empty line on failure.
- Live step implied: none
- Fixed since the pinned commit: no. Current path: `src/components/admin/BannerManagementPanel.tsx:330-333`, unchanged.

### F-WAD-01-009 Banner schedule is read in the browser zone, end-before-start is accepted, and order buttons can do nothing

- Severity: low
- Aspect: money and time (time zone), inputs, correctness
- Where: `src/components/admin/BannerManagementPanel.tsx:41` (`toIso`), `:264-279` (Starts and Ends), `:344` (`onMove`); `src/components/admin/view/banners/BannerRow.tsx:81-82`; `src/lib/banners.ts` (`selectActiveBanners` sort); table definition `supabase/migrations/20260712…_homepage_banners.sql:19-33`
- Effective: yes
- What is wrong: three small points. (a) `toIso` turns the typed wall-clock time into an instant with `new Date(v)`, which reads it in the zone of the device. The row list below shows dates with `riyadhDateOnly`, and the rest of the console moved to the Riyadh clock on 2026-11-12 (`adminTime.ts:51-53`). An administrator abroad schedules a banner "09:00" and gets 09:00 where they are, with no label saying which zone. The code comments on the matching helpers in `LoyaltyCampaignsPanel.tsx:39-50` and `couponsApi.ts:93-105` defend browser-zone time as "the one the operator was looking at", so this is a recorded choice, but it is now inconsistent with the Riyadh display beside it. (b) Nothing checks that the end is after the start, and the table has no such check, so a banner can be created that never shows. (c) Order is changed by adding 1 or -1 to `sort_order` (`:344`), not by swapping with a neighbour; ties are resolved by newest first, so moving an older banner up by one past a newer neighbour with the same resulting value changes nothing visible.
- Evidence: `:41` `const toIso = (v: string): string | null => (v ? new Date(v).toISOString() : null);`; `BannerRow.tsx:81` `${riyadhDateOnly(b.starts_at)}`; `:344` `onMove={(delta) => { void patch(b.id, { sort_order: b.sort_order + delta }); }}`; `lib/banners.ts` sort `a.sort_order - b.sort_order || Date.parse(b.created_at) - Date.parse(a.created_at)`. No execution.
- How to reproduce or confirm: read-only; (c) is reasoned from the sort and not run.
- Impact: low. A banner window can start or stop at an unexpected hour for an administrator not in Riyadh; a mistyped window silently never shows; a reorder click can appear to do nothing.
- Confidence: likely
- Suggested fix: direction only: label the zone or schedule in Riyadh time, reject an end before the start, and reorder by swapping.
- Live step implied: none
- Fixed since the pinned commit: no. Current paths unchanged (`BannerManagementPanel.tsx:41,264-279,344`).

### F-WAD-01-010 Hours import: the template pre-fills "closed" for every branch and Apply overwrites without showing what is there

- Severity: low
- Aspect: data, correctness, destructive actions
- Where: `src/components/admin/BranchDataImportPanel.tsx:290-298` (Check), `:345-360` (Apply), `:121-137` (`handleApplyHours`); `src/lib/branchImport.ts:447-460` (`hoursTemplate`); `supabase/migrations/20260820…_branch_delivery_rpcs.sql:178-234`
- Effective: yes
- What is wrong: the downloadable template lists every branch with `closed` in all seven day columns. The importer writes whatever rows it is given: for each, the RPC upserts all seven days over whatever is stored. The preview shows only the branch name and "N day(s) closed" and does not show the current hours. An administrator who fills in a few branches and pastes the whole sheet back writes "closed all week" over every untouched branch, and nothing in the preview marks those as untouched defaults rather than deliberate entries. The banner says "Nothing is written until you press Apply", which is true, but not that Apply replaces existing hours.
- Evidence: `branchImport.ts:455` `[templateToken(b, branches), ...WEEKDAY_KEYS.map(() => 'closed'), templateNote(b.nameEn)]`; RPC `20260820…_...:221-229` `insert into public.branch_working_hours (...) ... on conflict (branch_id, day_of_week) do update set is_closed = excluded.is_closed, opens_at = ..., closes_at = ...`. The hours table comment (`20260820…_branch_delivery_control.sql:96`) says "ADVISORY ONLY ... NOTHING enforces these ... no order path reads this table".
- How to reproduce or confirm: read-only.
- Impact: low because the hours are display-only (call-centre and branch screens), so the harm is a wrong "closed" shown to a call-centre agent who may then tell a caller the branch is shut, not a blocked order. The panel also writes sequentially with no confirmation for what can be forty branches.
- Confidence: confirmed (code read)
- Suggested fix: direction only: show current against new hours, or treat an all-`closed` row that matches the template as "no change".
- Live step implied: none
- Fixed since the pinned commit: no. Current paths unchanged.

### F-WAD-01-011 Branch editor smaller defects: ETA cannot be cleared, edits before hours load are lost, half-cleared pin is saved

- Severity: low
- Aspect: inputs, correctness
- Where: `src/components/admin/BranchEditModal.tsx:87` and `src/lib/mappers.ts:449-451` (ETA); `BranchEditModal.tsx:54-55,98,107-126,206-211` (hours load); `:71-76,186-187` (pin); `:150-157` (phone, email); `src/components/admin/view/branches/BranchCard.tsx:165` (same ETA pattern)
- Effective: yes
- What is wrong: (a) clearing the ETA field yields `undefined` (`:87`), and `branchPatchToDb` skips an `undefined` ETA (`mappers.ts:449`), so the old value stays stored. The card's ETA field has the same shape (`BranchCard.tsx:165` `v ?? undefined`). The optimistic update makes the field look cleared until the next refresh. No place in the app was found that displays the ETA (`grep -rln estimatedDeliveryMinutes apps/mobile/src src` lists only types, mappers, a fixture, the modal and the card), so the impact is a stored value that cannot be removed. (b) The hours editor is not disabled while the hours are loading (`:208` is `disabled || hoursError`): edits made before `workingHours` resolves are replaced by `setWeek(weekFrom(stored))` (`:117`), and a Save pressed before it resolves skips the hours without telling the administrator (`:98`, `hoursLoaded` still false). (c) Clearing the longitude while the latitude is set makes `num('')` zero; `locationSet` stays true, the range checks pass, and the pin is saved at (lat, 0). (d) Phone and the customer-visible contact email are saved trimmed with no format check.
- Evidence: `BranchEditModal.tsx:87` `const eta = etaMin.trim() === '' ? undefined : Math.max(0, parseInt(etaMin, 10) || 0);`; `mappers.ts:449-451` `if (patch.estimatedDeliveryMinutes !== undefined) { out.estimated_delivery_minutes = patch.estimatedDeliveryMinutes ?? null; }`; `BranchEditModal.tsx:71` `const locationSet = Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0);`. Not executed.
- How to reproduce or confirm: read-only; each follows from the lines quoted.
- Impact: low. Wrong or unremovable branch details, none touching money or access.
- Confidence: likely
- Suggested fix: direction only: send `null` for a cleared ETA, disable the editor until hours load, validate both coordinates or neither, and check phone and email shape.
- Live step implied: none
- Fixed since the pinned commit: no. Current paths unchanged apart from the CSS class on `:199`.

### F-WAD-01-012 Comments and test names that disagree with the code, and test gaps on the panels in this package

- Severity: low
- Aspect: truth of comments and names, tests
- Where: `src/components/admin/BranchPoliciesPanel.tsx:22-25` and `:64-66`; `src/components/admin/BranchEditModal.tsx:96-97`; `src/components/admin/BranchPoliciesPanel.test.tsx:173-178`; `src/components/admin/BranchEditModal.test.tsx:56-90`; `src/components/admin/BannerManagementPanel.tsx` (no test file)
- Effective: yes
- What is wrong: (a) `BranchPoliciesPanel.tsx:22-25` says every numeric field and toggle "writes THROUGH `updateBranchSettings` on change"; `BranchCard.tsx:140-145` says the numeric fields "commit on blur/Enter, never on keystroke". (b) `:64-66` says that after a pause "the branch row now carries the pause; re-read it the same way every other write in this panel does", but the next line `updateBranchSettings(pauseBranchId, { deliveryTemporarilyClosed: true })` is a write of that column (a no-op against the row the RPC just set, because the normalising trigger changes nothing when the value is unchanged, `20260820…_branch_delivery_control.sql:171-189`), not a re-read. (c) `BranchEditModal.tsx:96-97` is false, see F-WAD-01-001. (d) The test `BranchPoliciesPanel.test.tsx:173` is named "hides the timed pause from a read-only accountant" and asserts the buttons are disabled (`btns.every((b) => b.disabled)`); the buttons are rendered and disabled, not hidden, so the name is wrong, and the `every` would also pass on an empty list. (e) There is no test of the edit modal's save payload, validation or failed save (the four tests cover only the hours load), no test of `BannerManagementPanel` at all (only `lib/banners.test.ts` covers its pure helpers), and no test in `BranchPoliciesPanel.test.tsx` of the edit or import tab wiring.
- Evidence: the quoted lines. Mutation results, for the record of what the tests do catch: removing the typed-name check at `BranchPoliciesPanel.tsx:88` failed two tests; removing the accountant guard from the importer failed `does not let an accountant apply`; disabling the duplicate skip failed `SKIPS an area the branch already has`; in `CompMembersPanel.test.tsx` removing the confirm return failed `writes nothing when the operator cancels the confirmation` and removing the reason gate failed `refuses to write without a reason`. All were run in the scratch copy.
- How to reproduce or confirm: read the lines; mutations as described.
- Impact: low. Misleading comments and a mis-named test, and untested save and banner paths.
- Confidence: confirmed
- Suggested fix: direction only: correct the comments and the test name; add a save-failure test for the modal and a render test for the banner panel.
- Live step implied: none
- Fixed since the pinned commit: no. Current paths unchanged.
