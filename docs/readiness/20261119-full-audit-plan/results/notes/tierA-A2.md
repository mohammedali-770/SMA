# A2

## Files read

All nine files read in full, in the audit worktree (`src/lib/`, not `apps/mobile`). No mismatch with the current default branch noticed.

- `src/lib/opsApi.ts` (650 lines) — findings. Branch console and call-centre reads and RPC writes. Checked every server call against its gate: the product, option and size snooze RPCs (`is_admin() or is_branch_operator(branch)`; `20260820110500:49`, `20260820140000`, `20260923120000:279,340`), delivery pause and area disable (`is_admin() or is_call_center()`; `20260820120500:36,84,118,161`), the request RPCs (`20260916120000:137,226,268`, with the table select policy at `:90-96`), and the reference sheet (`20260917120000:101-107,150`). All are enforced server-side, with `revoke ... from public, anon` and a grant to authenticated only. The deliberate no-AAL2 carve-out for `branch_staff` and `call_center` is recorded at `20260820100500:143-145`. Direct reads (availability tables, `branches`, `branch_delivery_requests`, `branch_reference_entries`, `staff_branch_assignments`) are all RLS-scoped. Findings: F-TA2-001, F-TA2-003, F-TA2-006.
- `src/lib/operationsAlertsApi.ts` (336 lines) — clean. Seven read RPCs gate on `is_staff()` (admin or accountant, AAL2): `20260723090000:2394,2466,2517,2565,2602`, plus the digest preview at `:2329`. `operations_alert_settings_update` gates on `is_admin()` (`20260903120000:453`), validates each key and range, and rejects unknown keys. Every response goes through defensive normalisers. The only render sinks, `rendered_body` at `OperationsAlertsPanel.tsx:411,459`, are React text nodes, and `dangerouslySetInnerHTML` appears nowhere under `src`. The external-dispatch toggle saves on click without a confirm dialog (`OperationsAlertsPanel.tsx:548`). This is a deliberate decision (comment at `:531-536`), and the caption at `:561-566` states the true effect.
- `src/lib/operationsHealthApi.ts` (237 lines) — clean. Uses one RPC, `operations_health_summary`, gated on `is_staff()` (`20260723090000:816`). A failed fetch returns a synthetic `degraded` / `unavailable` summary, never `healthy`, so there is no monitor blindness. The success path casts the payload unvalidated, which is a robustness issue only.
- `src/lib/couponsApi.ts` (409 lines) — findings. The table is `coupons_admin_all`, for all commands, with `is_admin()` on USING and WITH CHECK (`20260707120400:36-39`). `admin_coupon_usage_counts` is gated on `is_admin()` (`20260919120000:247`). `guard_used_coupon_identity` blocks delete and rename of a referenced code (`20260810100500`). The timezone helpers and the `boundsEndsAt` round trip are correct. Findings: F-TA2-002, F-TA2-004.
- `src/lib/campaigns.ts` (160 lines) — findings. It is dead code (nothing imports it except its own test). The `campaigns` table has an admin-only write policy (`20260728120000:142-156`) and a public select policy for live, uncoded rows. The RPC grant is authenticated only (`20260920120000:251-253`). Finding: F-TA2-005.
- `src/lib/compMembersApi.ts` (113 lines) — clean. All four RPCs are gated on `is_admin()`: `admin_set_comp_member` (`20260827100000:298`), `admin_list_comp_members` (`:439`), `admin_list_comp_member_audit` (`:473`), `admin_search_role_candidates` (`20260827090000:58`, limit capped at 50). `comp_members` has no client write grant. The mandatory reason is enforced server-side (`:306`). The module comment says the reason is "validated here too", but the lib does not validate it; `CompMembersPanel.tsx:125` does. A documentation nit only.
- `src/lib/branchConfigApi.ts` (138 lines) — clean. The four write RPCs gate on `is_admin()` (`20260820120500:195,250,282,309`) and validate day-of-week range and open-day bounds. Reads go through `bwh_select_public` and `bda_select_ops`.
- `src/lib/loyaltyCampaignsApi.ts` (96 lines) — clean. Insert, update and delete are admin-only (`20260910120000:133-141`) and select is staff-only. The multiplier CHECK `1..10` is in the schema (`:82`), so the bound is enforced server-side.
- `src/lib/imageUploadBrowser.ts` (91 lines) — findings. Pure client-side resize that falls back to the original file on any error. The server enforces the real control: the `product-images` bucket allows only jpeg, png and webp, caps size at 5 MiB, and writes are admin-only with AAL2 (`20260827140000:28-61`). Finding: F-TA2-002 (the header's EXIF claim does not hold on every path).

## Findings

### F-TA2-001 A branch credential can be revealed by a password-only branch session, and a revealed value stays in browser state until someone hides it

- Severity: low
- Where: `src/lib/opsApi.ts:641-649` (call); server gate `supabase/migrations/20260917120000_branch_reference_entries.sql:150`; held in `src/components/ops/BranchReferenceCard.tsx:47-48`
- Effective: yes
- What is wrong: `branch_reference_reveal` returns the Vault plaintext to `is_admin() or is_branch_operator(branch)`. `is_branch_operator` deliberately does not require AAL2 (owner decision 2026-08-20), and that decision's own recorded scope is "branch availability/delivery only". Credential reveal is a different class of data. The ops audience is also kept outside the MFA gate because it uses shared shop-floor hardware (`src/lib/roles.ts:36-43`). On the client, the revealed string is kept in `useState` until the cashier presses Hide or the card unmounts; there is no timeout and no clear on blur or visibility change.
- Evidence: `if not (public.is_admin() or public.is_branch_operator(v_entry.branch_id))` (`:150`); `comment on function public.is_branch_operator(uuid) is '... Intentionally does not require aal2 (owner decision 2026-08-20); scope is branch availability/delivery only.'` (`20260820100500:142-143`); `setRevealed((prev) => ({ ...prev, [id]: value }))` (`BranchReferenceCard.tsx:48`).
- Impact: whoever holds a branch operator's password for their own branch (a shared or leaked till password) can read that branch's stored credentials with no second factor. Every reveal is audited (`:170`), which limits but does not prevent this. A credential left on screen on a shared till is readable by the next person. The reach is one branch only; `is_branch_operator` is scoped by assignment.
- Confidence: confirmed (code), the policy question is an owner call
- Suggested fix: decide explicitly whether credential reveal should require AAL2 or a recent re-authentication, and record that decision beside the 2026-08-20 one. Add an auto-hide timeout and clear revealed values on `visibilitychange`.

### F-TA2-002 The header says canvas re-encoding drops EXIF GPS, but several paths upload the original file with its metadata to a public bucket

- Severity: low
- Where: `src/lib/imageUploadBrowser.ts:353-356` (claim) against `:404`, `:426-429`, `:398`, `:433-434` (paths that return `file`); consumers `src/lib/api.ts:1210,1273`
- Effective: yes (small or already-fitting photos)
- What is wrong: the claim "Drawing to a canvas also drops the file's metadata, EXIF GPS included" holds only when a re-encoded blob is returned. The original `File` is returned when the plan is `keep` (at most 1200 px and at most 300 KiB, `imageUpload.ts:17-19,64`), when the encoded blob is not smaller (`chooseUpload`, `imageUpload.ts:98-106`), when `createImageBitmap` is missing, and on any thrown error. In each case the unmodified JPEG, with any GPS tags, goes to the public `product-images` or banner bucket.
- Evidence: `if (decision.action === 'keep') return file;` (`:404`); `return file;` in the catch (`:433`); bucket `public = true` (`20260827140000:28-34`).
- Impact: a product or banner photo taken on a phone with location tagging, and small enough to be kept, publishes the capture location (possibly a home or kitchen) to anyone with the URL. Uploads are admin-only, so this is limited and occasional.
- Confidence: confirmed
- Suggested fix: always pass the image through the canvas and encode path for JPEG, or strip EXIF on the keep path. Correct the header comment either way.

### F-TA2-003 The per-branch size-closure read turns any error into "no sizes closed"

- Severity: low
- Where: `src/lib/opsApi.ts:291-314` (specifically `:307`)
- Effective: yes (only when the read fails)
- What is wrong: `branchVariantAvailability` returns `[]` on any error, including permission, network and malformed-query errors. The sibling `allVariantAvailability` was deliberately narrowed to missing-relation only (`:123-126,199`). The code comment records this as a conscious trade (`:296-306`) and states the residual: a refused read shows "no sizes closed" when sizes are closed. `variantClosingEnabled` (`:264-272`) likewise resolves any error to `false`, which hides the controls; that one is harmless.
- Evidence: `if (error) return [];` (`:307`).
- Impact: a cashier on a degraded connection sees a closed size as on sale and may tell a customer or a colleague it is available. Because the table is anon-readable, a stale JWT does not cause it. The real cost is a transient failure, and the server still refuses to sell a closed size at `place_order`.
- Confidence: confirmed
- Suggested fix: keep the non-blocking behaviour but return an error flag so the console can show a per-card "could not load closures" notice (the comment already names this as the proper fix).

### F-TA2-004 A coupon bound that cannot be parsed silently becomes "no bound", and the draft validator does not flag it

- Severity: low
- Where: `src/lib/couponsApi.ts:155-160` (`optionalNumber`), used at `:205-212,292-299,377-379`
- Effective: no (today the inputs are `type="number"`, so unparseable text arrives as an empty string and the risk badges show)
- What is wrong: `optionalNumber` returns `null` for blank and also for non-finite input. For the cap and usage limit, `null` means unbounded. `validateDraft` treats `null` as "not provided" and raises nothing, so an unparseable value (for example text pasted into a field that stops being `type="number"`) produces an uncapped or unlimited coupon. The panel's own risk preview uses `Number(x)` (`CouponsPanel.tsx:201-204`), which yields `NaN`, not `null`, so for such input the "no usage limit" and "uncapped" badges would not show either.
- Evidence: `return Number.isFinite(n) ? n : null;` (`couponsApi.ts:159`); `usage_limit: draft.usageLimit.trim() === '' ? null : Number(draft.usageLimit)` (`CouponsPanel.tsx:201`).
- Impact: latent. A typo in a cap or limit field would create a more generous coupon than intended, with no warning. The server only requires the value to be `null` or non-negative.
- Confidence: likely
- Suggested fix: return a distinct "invalid" result for non-blank, non-numeric input and add a `validateDraft` problem for it.

### F-TA2-005 `campaigns.ts` says the discount is computed for a "server-known subtotal", but the RPC takes the subtotal and delivery fee from the caller

- Severity: info
- Where: `src/lib/campaigns.ts:1-6,533-554`; RPC `supabase/migrations/20260920120000_promo_disclosure_hardening.sql:121-150`
- Effective: no (module is not imported anywhere; `place_order` has no campaign awareness)
- What is wrong: `compute_campaign_discount(p_code, p_campaign_id, p_subtotal, p_delivery_fee, p_branch_id)` recomputes the discount from the numbers it is given (`v_sub` from `p_subtotal`, `v_fee` from `p_delivery_fee`, `:148-149`). The client therefore does dictate the base. The header's "SERVER-AUTHORITATIVE" claim is true only if the same computation is repeated inside order placement.
- Evidence: `p_subtotal: input.subtotal, p_delivery_fee: input.deliveryFee ?? 0` (`campaigns.ts:547-548`).
- Impact: none today. If this module is wired into checkout later without `place_order` recomputing the discount from its own subtotal, a client could claim any base.
- Confidence: confirmed
- Suggested fix: correct the comment now; when wiring, recompute inside `place_order` and treat this RPC as a preview only. Also guard `rows[0]` against an empty result (`:553`).

### F-TA2-006 `myBranchId` does not filter by user and relies on RLS returning only the caller's own row

- Severity: info
- Where: `src/lib/opsApi.ts:130-137`; policy `supabase/migrations/20260820100500_ops_branch_scoping.sql:63-67`
- Effective: no (only `branch_staff` reaches `OpsConsole`, `src/App.tsx:166-182`, and for them the policy returns one row)
- What is wrong: the select has no `.eq('user_id', ...)` and uses `.maybeSingle()`. The policy is `user_id = auth.uid() or is_admin()`, so an AAL2 admin who reached this call would receive every assignment: one row would be treated as their own branch, and several would raise a "multiple rows" error.
- Evidence: `.from('staff_branch_assignments').select('branch_id').maybeSingle()`.
- Impact: none under current routing; a wrong-branch state if routing ever lets an admin into `OpsConsole`.
- Confidence: confirmed
- Suggested fix: add `.eq('user_id', session user id)`.

### F-TA2-007 The 100 percent ceiling on a percentage coupon, and any sanity bound on `value`, exist only in the client

- Severity: low
- Where: `src/lib/couponsApi.ts:199-203` (guard); schema `supabase/migrations/20260707120400_coupons.sql:12` (`value >= 0` only)
- Effective: yes (only through a direct API call by an AAL2 admin, or a future caller that skips `validateDraft`; `create` does not call it)
- What is wrong: the module header says so itself (`:25-33`). `create` never calls `validateDraft`, so the guard lives in the panel's `create` handler (`CouponsPanel.tsx:208`) only. No later migration adds a CHECK. `validate_coupon` clamps the discount to the subtotal, so a percentage value of 500 makes every order free instead of failing.
- Evidence: `value numeric(10,2) not null check (value >= 0)`; `v_discount := least(v_discount, coalesce(p_subtotal, 0))` (`20260920120000:113`).
- Impact: bounded by the admin gate (role and AAL2) and the audit trigger (`20261007120000:365`); it is a self-inflicted free-food risk rather than an external one.
- Confidence: confirmed
- Suggested fix: add a CHECK (percentage between 0 and 100) in a migration, and call `validateDraft` inside `create`.

## Cross-references

- `src/components/ops/BranchReferenceCard.tsx` (F-TA2-001): revealed credentials are held in state with no timeout. Whoever audits the ops UI should weigh this with the no-MFA carve-out in `src/lib/roles.ts:36-43`. The same point is raised in `notes/xref/DBM-13.md`.
- `src/lib/api.ts:1210,1273`: both upload paths use `prepareImageForUpload`; check the file-name sanitisers (`bannerStoragePath`, `productImageStoragePath`) separately.
- `src/components/admin/OperationsAlertsPanel.tsx:548`: the external-dispatch checkbox saves immediately with no confirm dialog. The caption states the real effect and the omission is a recorded decision, so it is noted only. The server-side direct-table route to this flag is covered in CLAUDE.md section 8.
- `supabase/migrations/20260923120000_branch_variant_availability.sql:262-330`: `set_variant_snooze` and `clear_variant_snooze` do not read `variant_closing_enabled`, so the flag hides the console control and not the API. This is already documented in CLAUDE.md section 8; listed so the Edge Function and customer-app audits do not assume the flag is a server gate.
- `compute_campaign_discount` (F-TA2-005): whoever audits `place_order` should confirm no campaign path takes a client-supplied subtotal.
