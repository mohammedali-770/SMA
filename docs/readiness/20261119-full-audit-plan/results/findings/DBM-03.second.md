# DBM-03 second read: findings

Second, independent read of package DBM-03 (eleven migrations, apply order:
delivery zones, `place_order` zone enforcement, WhatsApp OTP, WhatsApp login,
login status RPC, login review fix, email slot, `claim_lazywait_sync_one`, Tap
payments, homepage banners, legal documents). Every line of every file was read
from disk, lines 1 to the last, against PLAN.md 5.1 (all ten lenses) and 5.2.

Independence: nothing under `results/` other than the two files this reader
writes was opened, listed or searched. No first-reader finding was seen.

Method beyond reading: the migration chain database (`sma_chain_template`, the
pinned tree) was cloned twice and used read-only on the clones; the superseded
`place_order` body of file 2 was re-installed in a clone only to run three worked
orders; fingerprints were recomputed; each effective definition was found by
searching every later migration for a redefinition and by reading `pg_proc` in the
clone. "Current tree" below means the default-branch copy at commit 50a2241.
All eleven files are byte-identical in the current tree.

Worked orders for the superseded `place_order` (file 2), hand figures matched the
function output in every case: pickup, two lines at 20.00 plus a 3.00 modifier and
one line at 15.50 gives subtotal 61.50, VAT 8.02 (61.50 minus 61.50 over 1.15),
total 61.50, 61 points. Delivery, 40.00 plus 10.00 fee gives total 50.00, VAT 6.52,
50 points. Coupon 10 percent plus 300 points redeemed on the pickup basket: discount
6.15, loyalty discount 30.00, total 25.35, VAT 3.31, 25 points earned, ledger rows
redeem minus 300 and earn 25. The comp-member case does not exist in this version
(comp members arrive in a later migration), so it cannot be computed here.

Recorded fingerprints: all eleven `skel` values in `docs/MIGRATIONS.md` ledger rows
23 to 33 recompute exactly on the stated basis (MD5, first 12 hex, after removing
comments, whitespace and semicolons, lowercased). Row 32 records a repository/live
difference for the banners file (class C, "marginally different draft"); whether
live differs cannot be verified from the repository, so that stays unknown here.
No `\u` escapes appear in any of the eleven files.

### F-DBM-03-S001 place_order (file 2) never enforced modifier group cardinality or duplicate modifiers

- Severity: medium
- Aspect: Inputs, Money and time, Authorization (forged client)
- Where: supabase/migrations/20260710120100_place_order_delivery_zone.sql:188-201 and :283-295 (function public.place_order, the modifier loops)
- Effective: no (superseded; later migrations redefine `place_order` and add a deferred constraint, see Fixed since)
- What is wrong: each supplied modifier id is only checked to be active and attached to the product. `modifier_groups` carries `min_select`, `max_select` and `is_required`, but the function reads none of them, and the same modifier id may be listed repeatedly. A client that does not use the app UI can omit a required group, exceed a maximum, or stack one priced modifier.
- Evidence: lines 188-200 loop `for v_mod_id in select mid::uuid from jsonb_array_elements_text(...)` and add `v_modifier.price` each time, with no DISTINCT and no group count. On a clone with this body installed, a basket of one product at 20.00 with modifier id listed twice (3.00 each) returned `subtotal 26.00, total 26.00`. In the effective chain `min_select`, `max_select`, `is_required` appear only in `assert_order_item_modifier_contract` and `import_lazywait_addon_groups`; the header of 20260810132000_order_modifier_contract.sql:4-6 states the function "historically did not enforce modifier-group min/max/required cardinality or duplicate modifier IDs".
- How to reproduce or confirm: clone the chain template, `\i` this file, create a product with a modifier group and modifier, call `public.place_order(...)` as `authenticated` with `modifier_ids` holding the same id twice; read the returned subtotal. Search `pg_proc.prosrc` for `min_select`.
- Impact: between this migration and the later deferred check, a forged cash order could be priced with duplicated options or missing required options (kitchen receives an order the menu would not allow). Money impact per order is small; the control was absent on the money path.
- Confidence: confirmed (behaviour reproduced); window of live exposure unknown because the apply date of the later fix against live was not checked.
- Suggested fix: none needed in this file; the later deferred check covers cash orders. Note the later file deliberately leaves the online checkout snapshot unrevalidated.
- Live step implied: none.
- Fixed since the pinned commit: partly. The contract check landed before the pinned commit in 20260810132000_order_modifier_contract.sql (cash orders only, by design). Current tree: same files, unchanged.

### F-DBM-03-S002 place_order (file 2) prices the cart in one pass and re-reads the live catalog in a second pass

- Severity: low
- Aspect: Concurrency and idempotency, Money and time
- Where: supabase/migrations/20260710120100_place_order_delivery_zone.sql:165-204 (pricing pass) and :273-300 (write pass, `select * into v_product ... where id = ...`, modifier re-select)
- Effective: no (the effective body carries resolved lines in `v_lines` and its write pass "queries nothing")
- What is wrong: `orders.subtotal`, VAT, discount and loyalty are computed from product and modifier prices read in the first loop; `order_items.unit_price` and `line_total` are written from a second read of the same rows. In READ COMMITTED a price edit, deactivation or modifier change committed between the two reads makes the stored lines disagree with the order totals, and a modifier made inactive in between is not re-checked (`if not found` is absent in the second loop at :287-293).
- Evidence: line 172 `select * into v_product from public.products where id = ...` and line 276 the same statement again; line 186 `v_unit_price := v_product.price` versus line 282. The effective body (read from the clone) says in its write pass: "It used to re-run the product lookup, the tier resolution and the modifier lookups against the live catalog, on the assumption that repeating the same..." (same comment at 20260918120000_loyalty_earn_on_settlement.sql:512 and 20260924120000_place_order_variant_availability.sql:569).
- How to reproduce or confirm: needs two sessions; open session 1 inside `place_order` after the first loop (pause with `pg_sleep` injected into a copy), commit a price change in session 2, compare `orders.subtotal` with the sum of `order_items.line_total`. Not run here; the finding rests on the code and the later fix's own comment.
- Impact: totals and itemised lines can differ by the size of a price edit made in a window of milliseconds; no customer-visible path today because the body is superseded.
- Confidence: likely (code reading plus later comment; race not executed)
- Suggested fix: direction only, already adopted later: carry resolved values forward.
- Live step implied: none.
- Fixed since the pinned commit: yes, before the pinned commit (current effective body, same in current tree).

### F-DBM-03-S003 The delivery-zone gate trusts coordinates the customer writes, and the header says a modified client cannot bypass it

- Severity: low
- Aspect: Authorization, Truth of comments, Inputs
- Where: supabase/migrations/20260710120100_place_order_delivery_zone.sql:11-13 (header claim), :138-157 (gate); table `public.addresses` policy `addresses_own_all`
- Effective: yes (the effective `place_order` and `compute_order_snapshot` still call `point_in_active_delivery_zone` on the address row)
- What is wrong: the header says coordinates are derived from the server-loaded, customer-owned address "so ... a modified client cannot bypass the check". The address row is customer-writable including `latitude` and `longitude`, so the check proves only that the stored point is inside a zone, not that the delivery place is.
- Evidence: line 11-13 quoted above; clone, as `authenticated`: an address with description "Jeddah, near Corniche mall" at (21.5, 39.2) returns `point_in_active_delivery_zone = f`; after `update public.addresses set latitude=24.7, longitude=46.7` on the same row it returns `t` while the description is unchanged. `has_column_privilege('authenticated','public.addresses','latitude','update')` is true and the only own-row policy is `addresses_own_all` (using and with check `customer_id = auth.uid()`).
- How to reproduce or confirm: the statements above on a clone with one branch zone and one address.
- Impact: the zone is a usability guard, not an enforcement boundary. A customer outside the area can place a delivery order at the flat branch fee; the delivery fee is branch-level, so the cost is a refused or un-deliverable order, not a pricing loss.
- Confidence: confirmed
- Suggested fix: reword the claim; if enforcement matters, validate the point against the free-text address at the kitchen or add a server-side geocode check.
- Live step implied: none for the wording; a behavioural fix would be an owner decision.
- Fixed since the pinned commit: no (same behaviour in current tree).

### F-DBM-03-S004 OTP verification is three unlocked calls; consume reports nothing, so single use is not enforced

- Severity: low
- Aspect: Concurrency and idempotency, Authorization
- Where: supabase/migrations/20260710140000_whatsapp_otp.sql:202-215 (`otp_get_active_challenge`), :220-226 (`otp_consume`), :231-242 (`otp_increment_attempt`); callers supabase/functions/whatsapp-verify-otp/index.ts:40-54 and supabase/functions/account-delete-request/index.ts:35-47
- Effective: yes (these three functions have no later definition, in the pinned or the current tree)
- What is wrong: a caller reads the challenge, compares the hash in application code, and only then calls `otp_increment_attempt` (wrong code) or `otp_consume` (right code). Nothing is locked or claimed between the read and the write. `otp_consume` returns void and does not say whether it changed a row, so a second correct submission looks identical to the first. The attempt cap is checked against the value read before the compare, so parallel wrong guesses all pass the cap check before any increment lands. `otp_increment_attempt` also rewrites a consumed challenge's status from `verified` to `blocked`.
- Evidence: clone, as `service_role`: two `otp_get_active_challenge` calls return the same row; `otp_consume` called twice returns without error both times; after consume, two increments on a challenge with `max_attempts` 2 leave `status = blocked, consumed_at not null`. Callers ignore the consume result: `await admin.rpc('otp_consume', { p_id: ch.id });` (verify-otp:54) and `await admin.rpc('otp_consume', { p_id: ch.id }); // single-use` (account-delete-request:47).
- How to reproduce or confirm: the SQL above in a rolled-back transaction on a clone; for the race, fire N parallel verify calls with the same wrong code and read `attempt_count`.
- Impact: bounded. Both callers require the caller to be the owner of the phone or account, so this multiplies guesses and allows a code to be used twice only for the account holder. If these primitives are ever reused for an unauthenticated login, the cap and single use would not hold.
- Confidence: confirmed for the database behaviour; likely for parallel exploitation (not executed)
- Suggested fix: direction only: one function that checks, compares in SQL or returns the row locked, and returns whether it consumed; or have consume and increment return the affected row count and make callers act on it.
- Live step implied: a migration (owner approval) and a redeploy of the two callers if their calls change.
- Fixed since the pinned commit: no.

### F-DBM-03-S005 After the newest OTP challenge is blocked or consumed, an older pending challenge becomes active again

- Severity: low
- Aspect: Correctness, Concurrency and idempotency
- Where: supabase/migrations/20260710140000_whatsapp_otp.sql:202-215 (`otp_get_active_challenge`), :188-194 (`otp_begin_send` insert)
- Effective: yes
- What is wrong: sending a new code does not retire earlier pending challenges, and `otp_get_active_challenge` returns "the latest still-pending" one. Once the newest is blocked (attempt cap) or consumed, the previous one, still pending and unexpired, is returned next. Each earlier challenge brings its own five-attempt budget and its own still-valid code. The function also does not filter on `expires_at` (callers do), and nothing ever sets `status = 'expired'`; that value is reachable only through the table CHECK.
- Evidence: clone, three pending challenges for one phone and purpose: active returns the newest; after two increments block it, active returns the second; after the second is consumed, active returns the first.
- How to reproduce or confirm: insert three rows with decreasing `created_at` and call the function between consume and increment calls.
- Impact: attempt budget per five-minute window rises from 5 to up to 5 per live challenge (five challenges per hour under the later send cap); an older code that the customer already received remains usable after a newer code verified. Small, because each code is independent and the cap on sends still applies.
- Confidence: confirmed
- Suggested fix: direction only: expire or block superseded challenges when a new one is created, or check only the newest.
- Live step implied: a migration (owner approval).
- Fixed since the pinned commit: no.

### F-DBM-03-S006 Original otp_begin_send counted sends without a lock, so concurrent requests bypassed the cooldown and caps

- Severity: low
- Aspect: Concurrency and idempotency, Money and time (billable sends)
- Where: supabase/migrations/20260710140000_whatsapp_otp.sql:170-194 (function public.otp_begin_send)
- Effective: no (redefined with a per-phone advisory lock in 20260831130000_otp_login_rate_limit.sql, verified in the clone)
- What is wrong: cooldown, hourly and daily limits are computed by `select max(created_at)` and `count(*)` over `otp_challenges` and then the row is inserted, with no lock and no unique guard, so simultaneous callers all see the same pre-insert counts and all insert (and then send).
- Evidence: lines 170-186 (three read-only checks) followed by the insert at 188-194; no `for update`, no `pg_advisory_xact_lock`. The effective definition begins `perform pg_advisory_xact_lock(hashtext(p_phone)::bigint);`.
- How to reproduce or confirm: two sessions calling the old body at once for one phone; not executed because the old body is no longer installed.
- Impact: the per-number send limit on the verification path (`whatsapp-send-otp`) did not bound a burst until the later migration; each extra send is a billable provider message to the victim's number. Closed on both paths by the later file.
- Confidence: likely (by construction; later file records the same reasoning)
- Suggested fix: already applied later.
- Live step implied: none.
- Fixed since the pinned commit: yes, before the pinned commit (20260831130000_otp_login_rate_limit.sql, applied per docs/MIGRATIONS.md row 77).

### F-DBM-03-S007 whatsapp_login_enabled() raises for the anonymous caller if the admin stores a non-boolean flag

- Severity: low
- Aspect: Inputs, Failure
- Where: supabase/migrations/20260710160000_fix_whatsapp_login_review.sql:95 (`(s.public_config ->> 'whatsapp_login_enabled')::boolean`); same cast in 20260710150100_whatsapp_login_status_rpc.sql:16
- Effective: yes (the 160000 body is the last definition, pinned and current)
- What is wrong: the function is granted to `anon` and is meant to answer true or false. The flag comes from admin-editable `integration_settings.public_config` (arbitrary jsonb). A string such as `maybe` makes the cast raise, so the pre-login screen gets an error instead of `false`.
- Evidence: clone, `set role anon`, with `whatsapp_login_enabled` set to `"maybe"` and the rest configured: `ERROR: invalid input syntax for type boolean: "maybe"`. With `"yes"` it returns false without error.
- How to reproduce or confirm: the update and call above inside a rolled-back transaction.
- Impact: low; needs an admin to store a malformed value; login UI falls to its error path rather than the email fallback.
- Confidence: confirmed
- Suggested fix: direction only: compare the text to 'true' instead of casting, or guard the cast.
- Live step implied: a migration (owner approval).
- Fixed since the pinned commit: no.

### F-DBM-03-S008 Public tables expose the editing admin's user id to anonymous readers

- Severity: low
- Aspect: Data
- Where: supabase/migrations/20260710120000_delivery_zones.sql:62-70 (`branch_delivery_zones`), 20260712130000_homepage_banners.sql:48-49 and :31, 20260712140000_legal_documents.sql:44-45 and :31
- Effective: yes
- What is wrong: each table grants table-level SELECT to `anon` and `authenticated`, so every column, including `updated_by` (an `auth.users` id of an administrator), is readable to the public for rows the policy admits. The delivery-zones file acknowledges this only as a convention: "Reads that reach customers must select explicit columns and omit `updated_by`" (line 69-70); the application follows it, the database does not enforce it.
- Evidence: `has_column_privilege('anon', <table>, 'updated_by', 'select')` is true for all three; on a clone with one banner carrying `updated_by`, `set role anon; select updated_by from public.homepage_banners` returned the id. No later migration revokes the column (search for `revoke` near `updated_by` in the current tree found none; the known positive for the term was the api.ts comment at src/lib/api.ts:797 in the pinned tree, :850 in the current tree).
- How to reproduce or confirm: as above.
- Impact: an anonymous party can learn the account ids of administrators who edited banners, zones or legal text. Low on its own; useful for targeting.
- Confidence: confirmed
- Suggested fix: direction only: column-level grants without `updated_by`, or a public view.
- Live step implied: a migration (owner approval); check the apps select explicit columns first.
- Fixed since the pinned commit: no.

### F-DBM-03-S009 Banner and legal-document edits record no editor and no history

- Severity: low
- Aspect: Data, Truth of comments and names
- Where: supabase/migrations/20260712130000_homepage_banners.sql:31 and :41-44; 20260712140000_legal_documents.sql:31, :37-40, :62-64; client src/lib/api.ts:1195-1197 and :1326-1327
- Effective: yes
- What is wrong: both tables have `updated_by`, but nothing populates it. Admins write directly through PostgREST under RLS (`update(patch)`), the only trigger sets `updated_at`, and the column is client-supplied if at all. For `legal_documents` the content is edited in place with a free-text `version` and no history table, so a change to a policy that customers rely on leaves no record of who or what changed, and `requires_acceptance` has nowhere to record acceptance.
- Evidence: clone trigger list for the three public tables shows only the `set_*_updated_at` triggers; the admin client's `legalDocs.update` sends only the patch; no source file outside the type declarations references `updated_by` for these tables (search positive: src/lib/api.ts:797 and :1320 in the pinned tree).
- How to reproduce or confirm: update a legal document as an admin on a clone and read `updated_by`.
- Impact: weak accountability for edits to consent text. Known adjacent gaps are recorded in docs/GO_LIVE_READINESS.md (no consent record). Not a data-exposure defect.
- Confidence: confirmed
- Suggested fix: direction only: a trigger stamping `auth.uid()` and an append-only history for legal text.
- Live step implied: a migration (owner approval).
- Fixed since the pinned commit: no.

### F-DBM-03-S010 banner-images policies had no SELECT policy, so admin deletes reported success and removed nothing

- Severity: low
- Aspect: Correctness, Truth of comments
- Where: supabase/migrations/20260712130000_homepage_banners.sql:97-101 (the NOTE) and :115-118 (delete policy)
- Effective: no (a delete-scoped SELECT policy was added in 20261005120000_server_input_bounds.sql:374-380)
- What is wrong: the note says no SELECT policy on `storage.objects` is needed. Storage's delete path reads the row first, so with an INSERT, UPDATE and DELETE policy but no SELECT policy the delete matches zero rows and still returns success.
- Evidence: docs/MIGRATIONS.md:8038: "an administrator's `remove()` deleted 0 rows and reported success"; the later file adds `banner_images_admin_delete_select ... for select to authenticated using (bucket_id = 'banner-images' and public.is_admin() and storage.allow_any_operation(array['object.delete','object.delete_many']))`. Chain clone lists the fourth policy.
- How to reproduce or confirm: not executed (Supabase Storage API is not in the local harness); rests on the later migration and the ledger text.
- Impact: banner images could not be removed from the bucket by the admin console between the two migrations; orphaned public files. No exposure.
- Confidence: likely
- Suggested fix: already applied later.
- Live step implied: none.
- Fixed since the pinned commit: yes, before the pinned commit.

### F-DBM-03-S011 Banner image_url and action_value take any text

- Severity: low
- Aspect: Inputs
- Where: supabase/migrations/20260712130000_homepage_banners.sql:21 (`image_url text not null`), :27-28 (`action_type` CHECK without a value rule), :69-72
- Effective: yes in the pinned tree
- What is wrong: no format, length or scheme check on `image_url`, and `action_value` is unconstrained (an action of `product` may carry anything or null). Admins write; every customer device fetches the URL and the app builds a route from `action_value`.
- Evidence: columns and CHECKs as quoted; the current tree's header for 20261124130000_catalog_image_url_checks.sql states "Nothing at the database looked at these strings ... `homepage_banners.action_value` ... took anything at all".
- How to reproduce or confirm: insert a banner with `image_url = 'javascript:x'` as an admin on a clone.
- Impact: admin-only input; a mistaken or hostile admin value reaches all customer devices.
- Confidence: confirmed
- Suggested fix: already drafted in the current tree.
- Live step implied: applying that migration is an owner action; its live state was not checked.
- Fixed since the pinned commit: partly. The current tree adds 20261124130000_catalog_image_url_checks.sql (CHECK constraints plus a helper); it is a repository file, and whether it is applied is unknown.

### F-DBM-03-S012 set_branch_delivery_zone accepts coordinates outside the valid range and cannot detect swapped latitude and longitude

- Severity: low
- Aspect: Inputs
- Where: supabase/migrations/20260710120000_delivery_zones.sql:129-141
- Effective: yes
- What is wrong: validation is `ST_IsValid`, not empty, MultiPolygon, at least 4 points. There is no check that longitude lies in -180..180 and latitude in -90..90, and no sanity check against the branch location, so a zone drawn with swapped axes or absurd values is stored and activated.
- Evidence: clone, as an admin: a polygon at (1000..2000, 5000..6000) was accepted (`absurd|t`); a swapped point query `point_in_active_delivery_zone(branch, 46.7, 24.7)` against the valid Riyadh square returned false, so a swapped drawing would be the mirror image and also accepted. Bow-tie input was repaired to a valid MultiPolygon with 8 points and the old active zone retired (one active row remained).
- How to reproduce or confirm: the call above on a clone with an admin test setting.
- Impact: all delivery orders for that branch are refused with the "outside delivery area" message until the zone is corrected; no wrong acceptance. Admin-only input.
- Confidence: confirmed
- Suggested fix: direction only: add range and branch-proximity checks.
- Live step implied: a migration (owner approval).
- Fixed since the pinned commit: no.

### F-DBM-03-S013 tap_begin_payment_attempt: local expiry can precede the provider's, and no order-state check

- Severity: low
- Aspect: Concurrency and idempotency, Money and time
- Where: supabase/migrations/20260712120000_tap_payments.sql:98-102 and :108-112
- Effective: no (function dropped by 20261004120000_drop_tap_payment_rpcs.sql; recreated once in 20260724180000_tap_reference_order_opaque.sql)
- What is wrong: an `initiated` attempt older than `expires_at` is set to `failed` locally and a second attempt is opened, with no knowledge of whether the first hosted checkout is still payable at the provider (the double-charge guard is a unique index on active local rows only). The function also checks paid, method and total but not the order's status, so a cancelled order can open an attempt.
- Evidence: lines 98-102 check only `payment_status = 'paid'`, `payment_method = 'online'` and `total > 0`; lines 108-112 flip a stale attempt to failed. The function does not exist in the chain clone.
- How to reproduce or confirm: not executable (dropped). The provider-side expiry is not visible in this file.
- Impact: payment is frozen and the function is gone; recorded for completeness and because the same pattern could recur in the Moyasar path.
- Confidence: suspected (what would settle it: the checkout lifetime the Edge Function requested from the provider)
- Suggested fix: n/a for this file.
- Live step implied: none.
- Fixed since the pinned commit: yes (function removed before the pinned commit).

### F-DBM-03-S014 phone_verified was not tied to phone_number while customers could write phone_number

- Severity: low
- Aspect: Authorization, Data
- Where: supabase/migrations/20260710140000_whatsapp_otp.sql:12-16
- Effective: no (the column UPDATE grant was revoked in 20260806120000_erasure_phone_normalization.sql:210; verified `has_column_privilege('authenticated','public.profiles','phone_number','update')` is false in the clone)
- What is wrong: the file adds `phone_verified` and notes that it is deliberately outside the client UPDATE grant, but that grant list still held `phone_number`; no trigger cleared `phone_verified` when `phone_number` changed, so a customer could verify one number and then write another while the flag stayed true.
- Evidence: the file's comment (lines 14-16) names the grant `update (full_name, phone_number, email)`; 20260806120000_erasure_phone_normalization.sql:29 describes the same grant as live and the value as "CUSTOMER-WRITABLE".
- How to reproduce or confirm: not reproducible now (grant revoked).
- Impact: at the time nothing gated on `phone_verified`; it became a gate for ordering in a later wrapper, by which time the grant was gone.
- Confidence: likely
- Suggested fix: already closed by the revoke.
- Live step implied: none.
- Fixed since the pinned commit: yes, before the pinned commit.

### F-DBM-03-S015 Phone-confirmed trigger fires only on the first confirmation

- Severity: info
- Aspect: Correctness
- Where: supabase/migrations/20260710150000_whatsapp_login.sql:60-65 (WHEN clause `old.phone_confirmed_at is null and new.phone_confirmed_at is not null`)
- Effective: yes (trigger not recreated by the later redefinitions of its function)
- What is wrong: a later replacement of an already-confirmed phone (non-null to non-null) does not propagate to `profiles`, so the profile would keep the old number marked verified.
- Evidence: the WHEN clause as quoted. No client code calls `updateUser` with a phone (search over apps/ and supabase/ found only the staff-accounts function; the search was checked against that known positive).
- How to reproduce or confirm: n/a; unreachable from current clients.
- Impact: none today.
- Confidence: likely
- Suggested fix: none now; note if phone change is ever offered.
- Live step implied: none.
- Fixed since the pinned commit: no change.

### F-DBM-03-S016 whatsapp_message_logs keeps phone numbers with no time-based retention

- Severity: info
- Aspect: Data
- Where: supabase/migrations/20260710140000_whatsapp_otp.sql:52-72
- Effective: yes
- What is wrong: rows hold `phone_e164` and a sanitized provider response and are removed only when the owning account is erased by phone match; numbers that never became accounts are never purged.
- Evidence: docs/RECORD_OF_PROCESSING.md:55: "Send records (`whatsapp_message_logs`): until the account is deleted — no time limit (see Findings)". The retention sweep file covers `otp_challenges` and reservations only.
- How to reproduce or confirm: read the sweep migration for table names.
- Impact: documented and accepted gap; recorded so the reconciliation can mark it known.
- Confidence: confirmed
- Suggested fix: add a bounded sweep if the owner wants a time limit.
- Live step implied: a migration (owner approval).
- Fixed since the pinned commit: no.

### F-DBM-03-S017 Seeded email slot is internally inconsistent, legal seed text is placeholder, and a header comment describes a missing statement

- Severity: info
- Aspect: Truth of comments, Data
- Where: supabase/migrations/20260710170000_email_integration.sql:74-79; 20260712140000_legal_documents.sql:74-266 (notably :226, :229, :255-256); 20260710150000_whatsapp_login.sql:80-82
- Effective: yes on a fresh database; not for live legal text
- What is wrong: (a) the email seed stores `port` `"587"` with `secure` true, while the consumer treats `secure` as implicit TLS and the code comments say the live relay uses 465 because the runtime refuses 587; the seeded default would fail until an admin edits it. (b) every one of the nine legal documents is seeded active and visible to anonymous readers, with placeholder contact details, "placeholder: e.g., 30 days", the statement that the app does not delete accounts automatically (false once account deletion shipped) and Tap named as the processor although no provider is selected. (c) the last comment in the login file promises a seed merge for fresh environments but no such statement follows.
- Evidence: clone, `set role anon`: 9 legal rows visible, contact row contains `example.com`, deletion row contains the "does not delete accounts automatically" sentence; src: supabase/functions/_shared/smtpTarget.ts:109 (`tls = publicConfig.secure === true`) and its header on 465. docs/OWNER_ACTIONS.md:581-585 records that the live rows were rewritten on 2026-08-18 and warns not to read this migration as current content.
- How to reproduce or confirm: replay the chain on a fresh database and read the three places.
- Impact: none for live; a fresh environment would publish placeholder legal text immediately.
- Confidence: confirmed
- Suggested fix: seed legal rows inactive, or fail loudly until replaced; correct the comment.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DBM-03-S018 No file in the package verifies its own result or enforces its dependency

- Severity: info
- Aspect: Tests, Failure
- Where: all eleven files; most relevant supabase/migrations/20260710120100_place_order_delivery_zone.sql:22-24
- Effective: yes
- What is wrong: none of the eleven files ends with a verification block, and the rollout condition for the zone enforcement ("apply ONLY after active delivery branches have a drawn zone") is prose. A `plpgsql` body is not name-resolved when created, so applying file 2 before file 1 would store cleanly and fail at the first delivery order.
- Evidence: reading the file ends; the header lines 22-24 quoted above; `place_order` references `public.branch_delivery_zones` and `public.point_in_active_delivery_zone` only inside the body.
- How to reproduce or confirm: apply file 2 to a database without file 1 and call it.
- Impact: historical; the timestamps order the chain and live applies followed it. Later files in this repository do assert their preconditions.
- Confidence: confirmed
- Suggested fix: n/a for applied files.
- Live step implied: none.
- Fixed since the pinned commit: n/a (applied history).

## What could not be verified

- Whether the banners file differs from live (ledger row 32, class C): needs a live read.
- The race in S002 and the parallel-guess behaviour in S004 were reasoned and partly reproduced at the primitive level; no two-session run was made.
- Supabase Storage delete behaviour (S010) is not in the local harness.
- Provider-side checkout lifetime for Tap (S013).
- Whether `20261124130000_catalog_image_url_checks.sql` is applied in Production (S011).
