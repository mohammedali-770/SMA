# A1

## Files read

- `src/lib/api.ts` (1469 lines, read whole) — findings. The typed data layer: auth, profiles, loyalty, integrations, Edge Function wrappers, catalog, orders, coupons, admin table writes, banners, product images, legal documents, push admin, order-integrity watchdog. Every server call was traced to its gate (see Server-enforcement table below); none is UI-only.
- `src/lib/adminPushApi.ts` (135 lines, read whole) — findings. Admin web-push subscription RPCs and the confirmation send. Gates confirmed; two client-side honesty gaps (F-TAA1-005, -006).
- `src/lib/staffAccessApi.ts` (63 lines, read whole) — clean. Four `is_admin()`-gated RPCs. `admin_set_user_role` re-checks the gate after taking the advisory lock and has a last-admin guard (`20260810140000_staff_role_administration.sql:56,73,99`).
- `src/lib/staffAccountsApi.ts` (68 lines, read whole) — one finding on the function it fronts (F-TAA1-004). The client holds no password; `staff-accounts` gates on `is_admin()` (role and AAL2) as the caller, restricts targets to the two ops roles, and re-asserts before each service-role mutation (`supabase/functions/staff-accounts/index.ts:86-101,204-222`).

The worktree matches what I expected from the brief; I noticed no mismatch.

No `console.*`, storage, cookie, `innerHTML` or `eval` use in any of the four files. No CSV or spreadsheet export. No URL is built from data except storage paths, which come from `bannerStoragePath` / `productImageStoragePath`; those helpers were not read (see Cross-references).

### Server-enforcement table (what I traced; nothing here is a finding)

Role gates are `is_admin()` = role admin and AAL2, or `is_staff()` = admin or accountant and AAL2 (`20260810142000_staff_mfa_aal2.sql:38-62`). `is_admin()` and `is_staff()` are revoked from anon.

| Client call                                                                                                                                                                  | Server gate                                                                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loyalty.adjustPoints`                                                                                                                                                       | `adjust_loyalty_points` `is_admin()` (`20260707120900_loyalty_audit.sql:320`)                                                                                                                                    |
| `loyalty.stats`, `orders.stats`, `listForRange`, `adminListWithItems`, `lazywaitMonitor`, `lazywaitCatalog.status`                                                           | `is_staff()` inside each RPC                                                                                                                                                                                     |
| `integrations.list/upsert`                                                                                                                                                   | `is_admin()` (`20260710170000_email_integration.sql:39`); secret merged, has_secret boolean only returned                                                                                                        |
| `lazywaitCatalog.importToApp/setMapping/clearMapping`                                                                                                                        | `is_admin()` (`20260826080000…:334`, `20260824120000…:166,218`)                                                                                                                                                  |
| `lazywaitCatalog.pull`, `whatsappOtp.*`, `emailServer.*`, `paymentGateway.*` Edge Functions                                                                                  | `verify_jwt = true` plus `is_admin()` as the caller (`decideAdminAuthorization`); `lazywait-catalog/index.ts:37-39`                                                                                              |
| `orders.setStatus`, `requeueLazywait`, `posConfirmationRequired`, `admin.setPaymentSettings`, zone RPCs, `menuOrder.*`, `pushAdmin.deviceCounts`, `paymentGateway.attention` | `is_admin()` in each RPC                                                                                                                                                                                         |
| `pushAdmin.test/broadcast`, `orders.setStatus` follow-up push                                                                                                                | `push-dispatch` `verify_jwt=false`, but `callingAdmin()` asks Postgres `is_admin()` as the caller (`push-dispatch/index.ts:296-313`); order_status re-reads the real status (anti-spoof) and claims idempotently |
| `orderIntegrity.*`                                                                                                                                                           | list/summary/timeline `is_staff()`, acknowledge/suppress `is_admin()` (`20260721170000…:816-933`)                                                                                                                |
| `admin.*` direct table writes (products, categories, branches, availability, app_settings, coupons)                                                                          | RLS `for all … is_admin()` (`20260707120200_catalog.sql:122-126`, `20260707120600_app_settings.sql:43`, `20260707120400_coupons.sql:36`); anon write grants revoked in `20260919120000`                          |
| `banners.*`, `legalDocs.update`, image uploads                                                                                                                               | admin-only RLS; storage.objects policies `… and public.is_admin()` (`20260827140000_product_images_bucket.sql:47-61`)                                                                                            |
| `addresses.*`                                                                                                                                                                | `addresses_own_all` `customer_id = auth.uid()` on both `using` and `with check` (`20260707120300_addresses.sql:35-38`), so a patch cannot reassign ownership                                                     |
| `paymentGateway.record`, `latestWebhookVerification`                                                                                                                         | `payment_records_staff_read` / `integration_sync_logs_staff_read`, both `is_staff()`                                                                                                                             |
| `profiles.loyaltyLedgerPage`                                                                                                                                                 | `profiles_select_own_or_staff` `is_staff()`                                                                                                                                                                      |
| `countBranchDependencies`                                                                                                                                                    | staff pass `orders_select_own_or_staff`; `id`/`branch_id` are in the customer column grant, so the counts are real. `orders.branch_id` is `on delete restrict` and the 23503 backstop exists                     |
| `staffAccess.*`, `adminPushApi.*` RPCs                                                                                                                                       | `is_admin()`; push RPCs revoked from anon (`20260927120000…:234`)                                                                                                                                                |

Dead callers worth knowing: `orders.place`, `orders.listWithItems`, `coupons.validate` and `addresses.*` have no live caller in the web console (the only `ordersApi.place` caller is `AppContext.placeOrder`, which no component invokes). Effective exposure of anything on those paths is therefore "no" today.

## Findings

### F-TAA1-001 Deleting a branch strands its Vault credentials and erases the reveal audit

- Severity: low
- Where: `src/lib/api.ts:1085-1095` (`admin.deleteBranch`); schema `supabase/migrations/20260917120000_branch_reference_entries.sql:49,55,79-85`
- Effective: yes, for any branch with no orders and no checkout sessions that has `kind = 'secret'` reference entries
- What is wrong: `deleteBranch` is a plain `from('branches').delete()`. `branch_reference_entries.branch_id` and `branch_reference_reveals.branch_id`/`entry_id` are `on delete cascade`, so the rows vanish. The secret values live in `vault.secrets`, referenced only by `branch_reference_entries.secret_id uuid` (no foreign key, no trigger). The only code that deletes the Vault secret is `admin_delete_branch_reference` (`:304`), which the cascade does not run. I found no trigger on `branches` or `branch_reference_entries` that does it.
- Evidence: `await supabase.from('branches').delete().eq('id', id);` (api.ts:1090); `branch_id uuid not null references public.branches(id) on delete cascade` (…entries.sql:49); `secret_id uuid,` (…:55); `delete from vault.secrets where id = v_entry.secret_id;` only inside `admin_delete_branch_reference` (…:304).
- Impact: credentials (shop-floor logins, per the migration) remain in Vault with no row pointing at them, so the app can never reveal, rotate or delete them. The `branch_reference_reveals` rows, which answer "who looked at that credential", are deleted with the branch. The `orders` restrict means only never-used branches are affected, which bounds the blast radius.
- Confidence: confirmed (no cleanup path found by grep of every migration for `vault.secrets` and for triggers on those tables)
- Suggested fix: make branch deletion go through a function that deletes the entry secrets first and keeps or archives the reveal log; or add a before-delete trigger on `branch_reference_entries` for secret kinds. The delete confirmation in `BranchPoliciesPanel` could say credentials are included.

### F-TAA1-002 Live legal text and integration/provider switches are overwritten with no history or audit row

- Severity: low
- Where: `src/lib/api.ts:1326-1327` (`legalDocs.update`) and `:457-466` (`integrations.upsert`); `supabase/migrations/20261007120000_audit_trail.sql:113-120,353-381,259`
- Effective: yes
- What is wrong: the audit trail (`audit_admin_action`) is attached only to products, product_variants, coupons, categories and app_settings, and `record_admin_action` accepts only `staff_password_reset` and `staff_account_delete`. The file states it adds "nothing on integration_settings". `legal_documents` has no history table or trigger either, and `legalDocs.update` is a direct row update of `content_ar`/`content_en`/`version`. `upsert_integration_settings` keeps only `updated_by`/`updated_at` (last writer).
- Evidence: `ok<DbLegalDocument>(await supabase.from('legal_documents').update(patch).eq('id', id)…` (api.ts:1326-1327); `if p_action is null or p_action not in ('staff_password_reset', 'staff_account_delete')` (audit_trail.sql:259).
- Impact: the prior text of a published privacy policy or terms version is unrecoverable after an edit, and nothing records who changed what. Turning the push master flag, the payment provider or any provider's `enabled` flag on or off, which CLAUDE.md treats as owner-approval actions, leaves only the most recent actor. I found no acceptance-record table, so a silent edit cannot be tied to who accepted which wording.
- Confidence: confirmed for the absence of trigger and history table (grep of all migrations); the policy consequence is a judgement
- Suggested fix: extend `audit_admin_table_change` to `legal_documents` (content hash and version, not the body) and add an audited path for `integration_settings` (provider, enabled, public_config keys). Consider a version bump being mandatory on a content change.

### F-TAA1-003 A demoted or signed-out admin's browser keeps receiving closure notifications

- Severity: low
- Where: `src/lib/adminPushApi.ts:85-90`; `supabase/functions/admin-push-dispatch/index.ts:255-259`; `src/context/AppContext.tsx:781-787` (`signOut`)
- Effective: no today as far as the repository shows (CLAUDE.md records zero subscriptions as of 2026-09-20; I did not read live data); yes once anyone subscribes
- What is wrong: a subscription row is removed only by the admin turning the toggle off in that browser (`deleteAdminPushSubscription`, which is filtered to `admin_id = auth.uid()`), or by the sender pruning after provider 404/410 or 20 failures. Neither `signOut` nor `admin_set_user_role` touches it. The queue-drain query selects every row with no join to `profiles`, and the only filter is `scope === 'self'` for an admin caller.
- Evidence: `let query = admin.from('admin_push_subscriptions').select('id, endpoint, p256dh, auth, lang, failure_count'); if (scope === 'self') { … query = query.eq('admin_id', callerId); }` (admin-push-dispatch/index.ts:255-261); `signOut` is `await flushSettings(); await auth.signOut(); resetToGuest();`.
- Impact: an administrator who is demoted to customer or ops, or whose device is passed on, continues to receive branch names, item and size closures and delivery pauses until the browser's push endpoint dies. This is operational information, not customer data. Delete of the profile cascades (`admin_id … on delete cascade`), so only demotion and shared devices are affected. On a shared browser the next admin sees "off", and their first click takes the turn-off branch of `useAdminPush.toggle` (the endpoint exists locally), so enabling needs a second click.
- Confidence: confirmed on the code paths; the live row count is unknown
- Suggested fix: join `profiles` on `role = 'admin'` in the sender's recipient query (or have `admin_set_user_role` delete the rows on demotion), and optionally unsubscribe on sign-out when the console knows the endpoint.

### F-TAA1-004 Resetting an operations account's password does not obviously end its existing sessions

- Severity: low
- Where: `src/lib/staffAccountsApi.ts:61-63` fronting `supabase/functions/staff-accounts/index.ts:204-222`
- Effective: unknown
- What is wrong: `reset_password` calls `admin.auth.admin.updateUserById(targetId, { password })` and nothing else. The function does not revoke the target's refresh tokens. I did not verify Supabase Auth's behaviour on a live project; if a password change through the admin API leaves other sessions alive, a former employee's signed-in browser on shop-floor hardware continues to work after the owner "resets the password" to lock them out.
- Evidence: `const { error } = await admin.auth.admin.updateUserById(targetId, { password });` (index.ts:215), followed directly by the audit record and `return json({ id: targetId, updated: true }, 200)`.
- Impact: the offboarding action the console offers may not remove access that already exists. Deleting the account does remove the role (JWT role is read from `profiles`), so delete is sound; reset is the weak step.
- Confidence: suspected (depends on GoTrue session semantics, not provable from this repository)
- Suggested fix: confirm on a test project; if sessions survive, revoke the target's sessions as part of the reset, or state in the UI that delete is the offboarding action.

### F-TAA1-005 The admin-push confirmation throws away the sender's own diagnosis

- Severity: info
- Where: `src/lib/adminPushApi.ts:119-135`; `src/components/admin/useAdminPush.ts:156`; sender `supabase/functions/admin-push-dispatch/index.ts:226-251`
- Effective: yes
- What is wrong: the sender answers HTTP 200 with `status: 'not_configured' | 'misconfigured' | 'no_subscriptions'` and a `reason` (VAPID key missing, key pair mismatch, key differs from `app_settings`). `supabase.functions.invoke` does not reject on 200, and `sendAdminPushConfirmation` ignores `data` (it only throws on a transport or non-2xx error). The hook then discards even that error with `.catch(() => undefined)`.
- Evidence: `const { error } = await supabase.functions.invoke('admin-push-dispatch', {…}); if (error) throw error;` (adminPushApi.ts:120,134); `await sendAdminPushConfirmation(serialized.endpoint).catch(() => undefined);` (useAdminPush.ts:156).
- Impact: with a mismatched VAPID pair the admin sees the toggle "on", receives nothing and is told nothing; the explicit reason the server computed is never shown. The code comment says the diagnostic is "a notification arrives, or the sending half is not configured", which only holds if the admin infers it from silence.
- Confidence: confirmed
- Suggested fix: return the response `status`/`reason` from `sendAdminPushConfirmation` and surface a non-blocking message in the control.

### F-TAA1-006 `fetchAdminPushState` reports every failure as "not configured"

- Severity: info
- Where: `src/lib/adminPushApi.ts:44-62`; consumed at `src/components/admin/useAdminPush.ts:60,121-124`
- Effective: yes
- What is wrong: `if (error || !data) return UNCONFIGURED;` folds a missing migration, an expired or AAL1 session (`42501`), a network failure and a real "no VAPID key" into one value. The hook turns that into the `not-configured` state, and the enable path (`fetchAdminPushState(null)` then `!server.configured`) aborts with `setState('not-configured')`.
- Evidence: `if (error || !data) return UNCONFIGURED;` (adminPushApi.ts:48).
- Impact: an administrator who has not completed the TOTP step, or who hit a transient error, is told the feature is not configured rather than to retry or complete two-factor. The soft-fail is deliberate and documented for the unapplied-migration case; the cost is the wrong remedy in the others.
- Confidence: confirmed
- Suggested fix: distinguish `PGRST202` (soft) from `42501` and transport errors (report as unavailable or needing MFA).

### F-TAA1-007 A Lazywait import can overwrite the administrator's menu ordering

- Severity: low
- Where: `src/lib/api.ts:760-762` (`importToApp`) calling `import_lazywait_catalog` (`supabase/migrations/20260826080000_import_lazywait_addon_groups.sql:358,420`); ordering written by `reorder_categories` / `reorder_products` (`20260827150000_menu_display_order.sql`)
- Effective: unknown (depends on whether Lazywait returns a non-null `sort_id`)
- What is wrong: the import sets `sort_order = coalesce((v_row.raw->>'sort_id')::int, sort_order)` for every category and product. `import_lazywait_catalog` was last defined before the display-order RPCs existed (`20260826…` versus `20260827…`) and was not revisited, so an administrator's drag-ordering is replaced whenever the POS supplies a `sort_id`. The API reference sample shows `sort_id: null`, in which case the existing value is kept and there is no effect.
- Evidence: `sort_order = coalesce((v_row.raw->>'sort_id')::int, sort_order),` (import…sql:358 and :420).
- Impact: the customer menu order could silently change after an import. The same action also re-derives `is_active` and `price` from the POS by design.
- Confidence: suspected
- Suggested fix: check a live cache row for `raw->>'sort_id'`; if populated, stop the import writing `sort_order` for rows an administrator has already ordered.

### F-TAA1-008 The unauthenticated catalog reads return internal columns because they are `select('*')`

- Severity: info
- Where: `src/lib/api.ts:781-783,796` (`catalog.branches/categories/products/settings`); grants `supabase/migrations/20260707120200_catalog.sql:113-114`, `20260707120600_app_settings.sql:35`
- Effective: yes
- What is wrong: `anon` holds table-level SELECT on branches, categories, products and app_settings, so the wrappers return POS identifiers (`lazywait_branch_id`, `lazywait_category_id`, `lazywait_item_id`, `lazywait_price_id`, `lazywait_price_ref`) and `app_settings.payment_updated_by`, the profile id of the last administrator to edit payment settings. `branches.email` is intentionally public (its column comment says so).
- Evidence: `supabase.from('products').select('*').order('sort_order')` (api.ts:783).
- Impact: low. The ids are mapping keys, not credentials, and the admin id is a uuid with no other data attached. It does tell an outsider which POS entities exist and gives a stable id for an administrator account.
- Confidence: confirmed
- Suggested fix: if this matters, give customer clients an explicit column list or a view; otherwise record it as accepted.

## Cross-references

- `src/context/AppContext.tsx:984-1020` (`placeOrder`): after `ordersApi.place` succeeds it clears the idempotency key, then re-fetches orders and the profile inside the same `try`. A failure in either re-fetch returns `success: false` with the cart still present, and a retry would use a fresh key and create a second order. Not reachable today because no component calls `placeOrder`, but it is a trap if the web checkout is ever re-enabled. Whoever owns AppContext should look.
- `src/context/AppContext.tsx:317-342` (`flushSettings`) pushes whatever patch accumulates through `admin.updateSettings`, a generic passthrough with no column allowlist; `loyalty_expiry_enabled`, `variant_closing_enabled`, `online_payment_enabled` and `admin_push_enabled` are all writable by any admin AAL2 session with a 600 ms debounce. The server records changes through `audit_admin_action` on app_settings, but the UI confirmation for the destructive expiry switch and the payment fields lives outside these files.
- UI that calls `pushAdmin.broadcast`, `orders.setStatus`, `importToApp`, `paymentGateway.adminVerify/testCheckout` and `integrations.upsert` owns the confirmation text. Broadcast is unrecallable and reaches every opted-in device; `import_lazywait_catalog` rewrites prices and visibility across the whole menu at once; the payment actions fall under the CLAUDE.md section 6 freeze. The confirmations were not read here.
- `integrations.upsert` replaces `public_config` wholesale (`on conflict … public_config = excluded.public_config`), so a caller that sends a partial object erases the other keys. Check the integration forms send the full object.
- `src/lib/banners.ts`, `productImages.ts`, `imageUploadBrowser.ts`: path and filename construction (`bannerStoragePath`, `productImageStoragePath`, `productImagePathFromUrl`) was not read; admin-only, but they decide what `storage.remove` is passed.
- `integration_sync_logs` is readable in full by any staff role, including accountant, through `integration_sync_logs_staff_read`; `latestWebhookVerification` selects one column but the table grant is table-wide. The POS push logs may carry order payloads. Whoever audits the sync functions should check what `request`/`response` hold.
- `supabase/functions/email-test-config` and `whatsapp-test-config` send to an arbitrary admin-supplied recipient or phone (fixed body); admin-only and the SMTP target is guarded, noted for the Edge Function reviewers.
