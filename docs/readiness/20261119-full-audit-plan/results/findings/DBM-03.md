# DBM-03 findings

Package: eleven migrations, `20260710120000` to `20260712140000`, read in full
(ranges in `results/coverage/DBM-03.tsv`). Local executions ran on a clone of
`sma_chain_template` (`audit_dbm_03_1`, dropped afterwards). The clone holds the
whole chain, so a plain call exercises the EFFECTIVE definition. To exercise
this package's superseded `place_order` body, the body from
`20260710120100_place_order_delivery_zone.sql:27-331` was installed under
another name (`place_order_dbm03`) on the clone and called. The worked orders
are in `results/notes/schema-state/DBM-03.md`.

Harness limit, stated once: in the clone `public.jwt_has_aal2()` is stubbed as
`select true`, so the AAL2 half of `is_admin()` and `is_staff()` cannot be
exercised locally. Storage (`storage.objects` behaviour under the Storage
server) is not modelled either.

No critical or high findings.

### F-DBM-03-001 The OTP attempt cap is checked from a stale read, and otp_consume accepts a blocked challenge and reports nothing

- Severity: low
- Aspect: authorization, concurrency and idempotency, state machines, tests
- Where: `supabase/migrations/20260710140000_whatsapp_otp.sql:202-217` (`public.otp_get_active_challenge`), `:220-228` (`public.otp_consume`), `:231-244` (`public.otp_increment_attempt`); caller `supabase/functions/whatsapp-verify-otp/index.ts:40-55`
- Effective: yes. All three functions have exactly one definition in `supabase/migrations/*.sql` (`grep -ln "function public.otp_consume(" supabase/migrations/*.sql` and likewise return only this file); none is dropped later.
- What is wrong: (1) The cap is enforced by the Edge Function from the row it read: `if (Number(ch.attempt_count) >= Number(ch.max_attempts)) return ...` and then it compares the hash. The database blocks the challenge only when `otp_increment_attempt` runs after a wrong guess. Concurrent verify requests that all read the challenge before any increment each get a guess, so the number of guesses per challenge is bounded by concurrency, not by `max_attempts`. (2) `otp_consume` updates `where id = p_id and consumed_at is null` with no `status = 'pending'` condition and returns `void`. A challenge that was blocked between the read and the consume is still flipped to `verified`, and a second consume of the same id is a silent no-op, so the caller cannot tell whether it won. (3) The `status` value `expired` (`:31`) is written by nothing.
- Evidence: executed on the clone: inserted a challenge with `max_attempts 5`; five `otp_increment_attempt` calls returned 1-5 and left `status blocked, attempt_count 5`; `otp_get_active_challenge` then returned 0 rows; `otp_consume` on the blocked id then left `status verified, consumed_at` set. `whatsapp-verify-otp/index.ts:46-55` quoted above: the cap check, the hash compare, then `otp_consume` and `mark_phone_verified` with neither return value read. Search for SQL tests of these functions: `grep -rl "otp_increment_attempt\|otp_consume\|otp_get_active_challenge" supabase/tests` returns nothing; the same search for `set_branch_delivery_zone` finds `supabase/tests/branch_delivery_control_test.sql`, so the search works.
- How to reproduce or confirm: on a clone, insert an `otp_challenges` row, call `otp_increment_attempt` five times, then `otp_consume`, and read the row back. The concurrency half needs the Edge Function run locally with parallel requests (not done).
- Impact: small today. The endpoint only verifies a phone equal to `auth.users.phone` of the caller's own session (`index.ts:24-32`), which Supabase Auth has already confirmed for a phone-login user, so a won race marks as verified a number the caller already holds. The defect matters if another caller of these RPCs is added (for example a verification of a number not yet on the auth user) and because `mark_phone_verified` now also claims comp membership (effective `20260827100000`), which is a money path.
- Confidence: confirmed for the database behaviour (executed); likely for the concurrency bypass (follows from the quoted code; not run).
- Suggested fix: make the attempt atomic in the database (one RPC that increments and compares, or a `for update` read that returns the reserved attempt), require `status = 'pending'` and an unexpired row in `otp_consume`, and return whether a row was consumed; add a SQL suite for the three functions.
- Live step implied: a migration (owner-approved apply) and a redeploy of `whatsapp-verify-otp` if its call changes.

### F-DBM-03-002 otp_begin_send in this file checked the rate windows and inserted without a lock

- Severity: low
- Aspect: concurrency and idempotency, abuse limits
- Where: `supabase/migrations/20260710140000_whatsapp_otp.sql:156-199` (`public.otp_begin_send`)
- Effective: no. Redefined by `20260831130000_otp_login_rate_limit.sql`, whose body (read back from the clone with `pg_get_functiondef`) starts with `perform pg_advisory_xact_lock(hashtext(p_phone)::bigint);` and counts a shared `otp_send_reservations` table.
- What is wrong: the cooldown, hourly and daily checks are three reads followed by an insert with no lock, so two concurrent sends for one phone both pass and both insert; under READ COMMITTED neither sees the other's uncommitted row.
- Evidence: lines 170-194 quoted in order: `select max(created_at) ...`, `select count(*) ... interval '1 hour'`, `select count(*) ... interval '1 day'`, `insert into public.otp_challenges ...`; no `for update`, advisory lock or unique constraint on the path.
- How to reproduce or confirm: read; not executed (superseded).
- Impact: historical. Until 2026-09-01 a burst of parallel sends could exceed the per-phone limits for WhatsApp OTP messages (cost and harassment of the number's owner).
- Confidence: confirmed by reading; how often it happened is unknown.
- Suggested fix: none (fixed).
- Live step implied: none.

### F-DBM-03-003 branch_delivery_zones.updated_by, an administrator's user id, is readable by anon

- Severity: info
- Aspect: data exposure, truth of comments
- Where: `supabase/migrations/20260710120000_delivery_zones.sql:46` (column), `:62-63` (grants), `:66-70` (policy and comment); effective policy `bdz_select_active_public` from `20260810143000_remove_anon_role_helper_rpcs.sql:67-69`
- Effective: yes. The table-level `grant select ... to anon, authenticated` is unchanged; the clone reports `has_column_privilege('anon','public.branch_delivery_zones','updated_by','select') = true`.
- What is wrong: the comment says `Reads that reach customers must select explicit columns and omit updated_by`. That is a convention in the clients (`src/lib/api.ts:797`, `apps/mobile/src/services/api.ts:248`), not a control: any holder of the publishable key can select `updated_by`, which `set_branch_delivery_zone` and `clear_branch_delivery_zone` stamp with `auth.uid()`.
- Evidence: on the clone, created a zone as an admin through `set_branch_delivery_zone`, then `set local role anon; select name, updated_by from public.branch_delivery_zones;` returned `Z1 | 11111111-…` (the admin's id).
- How to reproduce or confirm: as in Evidence.
- Impact: discloses the auth user id of whichever administrator last drew a zone. An id alone grants nothing; it is the same class as F-DBM-02-007.
- Confidence: confirmed (executed).
- Suggested fix: column-level grants for client roles that omit `updated_by`, or a view.
- Live step implied: a migration (owner-approved apply).

### F-DBM-03-004 Legal documents and banners are edited in place with no history, updated_by is never written, and requires_acceptance is read by nothing

- Severity: low
- Aspect: auditability, data, dead code, truth of names
- Where: `supabase/migrations/20260712140000_legal_documents.sql:18-32`, `:42-68`; `supabase/migrations/20260712130000_homepage_banners.sql:17-32`
- Effective: yes. `legal_documents` appears in only two migrations (`grep -ln legal_document supabase/migrations/*.sql`: this file and `20260810130000`, which adds an index on `updated_by`); policies and grants on the clone are as written here.
- What is wrong: (1) An admin edits a live legal document by `update` (`src/lib/api.ts:1327`); the previous text is overwritten and no table keeps earlier versions. (2) `updated_by` exists on both tables but nothing sets it: there is no trigger, the column has no default, and the console never sends it (`grep -rn updated_by src` finds only the type declarations at `src/lib/api.ts:1181` and `:1320`). Since the `update` policy is `is_admin()` alone, an admin could also write any value into it. (3) `requires_acceptance` is editable in the console (`src/components/admin/LegalDocumentsPanel.tsx:293-294`) but no customer code reads it (`grep -rn "requires_acceptance\|requiresAcceptance" apps/mobile/src` returns nothing), and no table records an acceptance.
- Evidence: the quoted greps; table definition lines 18-32; clone policy listing (`legal_documents_admin_update | w | is_admin() | is_admin()`).
- How to reproduce or confirm: run the greps; on a clone, update a `legal_documents` row as an admin and observe `updated_by` stays null.
- Impact: when a customer disputes which terms applied on a date (CLAUDE.md §7 and §8 record live edits to `offers_loyalty_terms` and `privacy_policy`), the database cannot show the earlier text or who changed it; the record lives only in documents and PR history. A switch labelled "requires acceptance" does nothing, which could mislead an operator into believing acceptance is collected.
- Confidence: confirmed for the code paths; whether Production holds a separate history is unknown (not read).
- Suggested fix: a version table or an audit trigger that stamps `updated_by = auth.uid()` and keeps the old row; remove or implement `requires_acceptance`.
- Live step implied: a migration (owner-approved apply); a product decision on acceptance.

### F-DBM-03-005 The banner bucket's delete policy had no SELECT policy beside it, so admin image deletes matched nothing until 20261005120000

- Severity: low
- Aspect: correctness, truth of comments, data retention
- Where: `supabase/migrations/20260712130000_homepage_banners.sql:97-101` (comment), `:103` (`Admin-only uploads / replacements / deletes`), `:115-118` (`banner_images_admin_delete`)
- Effective: no. `20261005120000_server_input_bounds.sql:374-381` adds `banner_images_admin_delete_select`, a SELECT policy scoped to the delete operations.
- What is wrong: the file intentionally adds no SELECT policy on `storage.objects` for the bucket, yet promises admin deletes. Supabase Storage runs a delete as the caller with `RETURNING`, and PostgreSQL applies SELECT policies to such a delete, so the delete matched no row and the image stayed in the public bucket.
- Evidence: the later migration's own analysis, `20261005120000_server_input_bounds.sql:346-353`: `Supabase Storage authorises a delete by running it as the caller, under RLS, with RETURNING ... so with no SELECT policy the delete matched nothing.` The console deletes with `supabase.storage.from(BANNER_BUCKET).remove([path])` (`src/lib/api.ts:1224`) and uploads with `upsert: false` (`:1217`), so the update policy is not exercised.
- How to reproduce or confirm: not executable on the local harness (Storage server not modelled); on a Supabase local stack, delete a banner image as an admin before and after `20261005120000`.
- Impact: historical. A banner image an administrator removed stayed publicly reachable at its URL; nothing private is in that bucket by design.
- Confidence: likely (rests on the later migration's reading of the Storage source, not re-run here).
- Suggested fix: none (fixed). Orphaned objects from before the fix may remain in the bucket (unknown; a read-only listing would settle it).
- Live step implied: optionally a read-only listing of the bucket against `homepage_banners.storage_path`.

### F-DBM-03-006 The seeded legal texts name Tap as the card processor and say the app cannot delete accounts

- Severity: info
- Aspect: truth of documents, data
- Where: `supabase/migrations/20260712140000_legal_documents.sql:91-92`, `:104`, `:173`, `:196`, `:229`, `:255-256`
- Effective: unknown. The insert is `on conflict (document_type) do nothing` (`:268`), so Production rows are whatever admins wrote since (CLAUDE.md §7 records `privacy_policy` v2.1 and `offers_loyalty_terms` v2.2); a fresh database, staging or local stack gets this text.
- What is wrong: the seed says `Card payments are processed by Tap Payments`, lists Tap among processors, says refunds go `via Tap Payments`, and says `In this version, deletion is handled by our support team; the app does not delete accounts automatically.` In-app account deletion exists since `20260715120000_account_deletion.sql`, and Tap code was removed (`20261004120000_drop_tap_payment_rpcs.sql`). The contact block holds `support@example.com` and a placeholder number. CLAUDE.md §14 lists naming Tap as the provider among texts that must not linger.
- Evidence: the quoted lines.
- How to reproduce or confirm: `createdb -T sma_chain_template x; select document_type, version from public.legal_documents;` returns the nine seeded rows at version `1.0`.
- Impact: any new environment serves false customer-facing legal text until an admin replaces it.
- Confidence: confirmed for the seed; Production content not read.
- Suggested fix: refresh the seed or seed nothing; keep the authoritative text in one place.
- Live step implied: none.

### F-DBM-03-007 whatsapp_message_logs keeps every OTP recipient's phone number with no time-based retention, readable by every staff account

- Severity: low
- Aspect: data, retention, authorization
- Where: `supabase/migrations/20260710140000_whatsapp_otp.sql:52-72` (table, grant, `whatsapp_message_logs_staff_read`), `:261-276` (`public.record_whatsapp_message`); writers `supabase/functions/_shared/whatsappSend.ts:209-214` (used by `auth-send-sms-whatsapp`, `whatsapp-send-otp`, `account-delete-request`, `whatsapp-test-config`) and `supabase/functions/whatsapp-webhook/index.ts:60`
- Effective: yes. `record_whatsapp_message` has one definition; the policy and grant are unchanged on the clone.
- What is wrong: every OTP send, including each customer login through the Send SMS hook, writes a row with `phone_e164`, and nothing deletes rows by age. Deletion happens only inside account erasure, by phone (`grep -n "whatsapp_message_logs" supabase/migrations/*.sql` finds deletes only in the erasure functions `20260715120000`, `20260806120000`, `20260827110000`, `20260919120000`). The OTP retention sweep `20260911120000_otp_retention_sweep.sql` does not mention the table (same grep, which finds the known positives above, returns no line from that file). So numbers of people who never completed sign-up are kept indefinitely. Every `is_staff()` account (admin and accountant) can read all rows.
- Evidence: the quoted greps; clone policy listing `whatsapp_message_logs_staff_read | r | {authenticated} | is_staff()`.
- How to reproduce or confirm: run the greps.
- Impact: indefinite retention of phone numbers, some belonging to people with no account and therefore beyond reach of the erasure path; wider staff access than the troubleshooting purpose needs. Relevant to the privacy policy's retention statement (not compared here; DOC packages).
- Confidence: confirmed by reading and grep.
- Suggested fix: an age-based sweep like the OTP one, or store a hash of the number; restrict reads to admins.
- Live step implied: a migration and possibly a cron job (owner-approved apply).

### F-DBM-03-008 tap_begin_payment_attempt did not check the order's status, and expiring a local attempt did not close the provider's charge

- Severity: info
- Aspect: payments, state machines
- Where: `supabase/migrations/20260712120000_tap_payments.sql:71-145` (`public.tap_begin_payment_attempt`), `:109-112`
- Effective: no. Redefined in `20260724180000_tap_reference_order_opaque.sql` and dropped by `20261004120000_drop_tap_payment_rpcs.sql`. Payment code is under the CLAUDE.md §6 freeze; this is recorded only.
- What is wrong: the guard checks `payment_status = 'paid'`, `payment_method = 'online'` and `total > 0`, but not `orders.status`, so a cancelled order could open a charge. When a stored attempt is past `expires_at`, the function marks it `failed` locally and opens a new one; the earlier hosted checkout at Tap was not told, so a customer holding the old URL could still pay it while a second attempt was open. The "one active attempt" index then no longer protects, because the old row is no longer `initiated`.
- Evidence: lines 99-102 (the three checks) and 109-112 (`update public.payment_records set status = 'failed', failure_code = 'expired' ...`).
- How to reproduce or confirm: read; not executed (dropped).
- Impact: historical; whether any Tap charge was ever taken live is outside this package (X03).
- Confidence: confirmed by reading.
- Suggested fix: none here; X03 should confirm the Moyasar path checks order status and handles a late capture of a superseded attempt.
- Live step implied: none.

### F-DBM-03-009 This place_order carries the creation-time loyalty earn forward, and earns and redeems against the delivery fee

- Severity: info
- Aspect: money path, loyalty
- Where: `supabase/migrations/20260710120100_place_order_delivery_zone.sql:219-243`, `:312-327` (`public.place_order`, 9-arg)
- Effective: no. Last defined in `20260924120000_place_order_variant_availability.sql`; the clone ACL grants EXECUTE to `service_role` only. Earning at creation was fixed by `20260918120000` (CLAUDE.md §8), and loyalty is pickup-only since `20260907120000`.
- What is wrong: unchanged from F-DBM-02-009 (this body is byte-identical outside the order-type block, verified by diff): points are credited at creation, for unpaid online orders too. In addition, `v_pre_loyalty` and `v_total` include `v_delivery_fee`, so a delivery order earns points on the fee and points can pay the fee.
- Evidence: executed copy on the clone: delivery order, 4 x 12.00 + fee 15.00 returned `total 63.00, loyalty_points_earned 63` (48 on food, 15 on the fee). Arithmetic in `results/notes/schema-state/DBM-03.md`.
- How to reproduce or confirm: as in the notes.
- Impact: historical; delivery orders earned about a fee's worth of extra points between 2026-07-10 and the pickup-only change, if delivery and loyalty were both on (not verified against Production).
- Confidence: confirmed (executed on a copy of this body).
- Suggested fix: none (superseded).
- Live step implied: none.

## Reconciliation

Reconciler's method: both reads were compared, then every claim that only one
reader made was re-checked against the pinned tree, and against the current tip
(`auditcur3`, 50a2241) for presence. Local executions ran on a fresh clone of
`sma_chain_template` (`audit_dbm_03_r1`, dropped afterwards): the OTP functions
with three pending challenges, `whatsapp_login_enabled()` with a non-boolean
flag as `anon`, column privileges, the zone constraints and an out-of-range
polygon. All eleven files of the package are byte-identical in the current tree
(`diff -rq` over the two migration directories lists no `20260710*` or
`20260712*` file). Nothing in the first read is refuted. No critical or high
finding exists in either read, and none was added here.

Pairing of IDs: F-DBM-03-001 = S004 (S005 is the second reader's extra),
002 = S006, 003 = S008 (S008 is wider), 004 = S009, 005 = S010, 006 = S017 part
(b), 007 = S016, 008 = S013. F-DBM-03-009 has no counterpart.

| id            | made by                                                     | outcome                                 | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------- | ----------------------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-03-001  | both (with S004)                                            | confirmed, low (both low)               | Clone: a challenge blocked by 5 `otp_increment_attempt` calls, then `otp_consume` on it, left `status verified, consumed t`; `otp_consume` returns void (`20260710140000_whatsapp_otp.sql:220-228`) and `whatsapp-verify-otp/index.ts:46-55` reads neither result. Present at the tip, same lines.                                                                                                                                                                                                          |
| F-DBM-03-002  | both (with S006)                                            | confirmed, low (both low), Effective no | `otp_begin_send` original has three reads then an insert, no lock (`:170-194`); clone: the effective body contains `pg_advisory_xact_lock` (20260831130000).                                                                                                                                                                                                                                                                                                                                                |
| F-DBM-03-003  | both (with S008)                                            | confirmed; reconciled at info           | Clone: `has_column_privilege('anon', 'public.branch_delivery_zones', 'updated_by', 'select')` is true; the table comment `:66-70` calls omission a convention. Readers differ (info vs low); see S008.                                                                                                                                                                                                                                                                                                      |
| F-DBM-03-004  | both (with S009)                                            | confirmed, low (both low)               | `updated_by` is read in `src/lib/api.ts` only as type declarations (`:1181`, `:1320`); no trigger stamps it. Partly fixed at the tip: `LegalDocumentsPanel.tsx:296` now labels the switch "Requires acceptance (not enforced yet)"; no history table is added.                                                                                                                                                                                                                                              |
| F-DBM-03-005  | both (with S010)                                            | confirmed, low (both low), Effective no | `20260712130000_homepage_banners.sql:103-118` has insert, update and delete policies and the NOTE at `:97-101` rejects a SELECT policy; `20261005120000_server_input_bounds.sql:346-353` states a delete matched nothing without one, and `:374-381` adds it.                                                                                                                                                                                                                                               |
| F-DBM-03-006  | both (with S017 part b)                                     | confirmed, info (both info)             | Seed at `20260712140000_legal_documents.sql:91-92`, `:173`, `:196`, `:229` names Tap and says the app does not delete accounts; clone returns 9 rows at version 1.0. The table comment at `:35` already calls the seed placeholder text, which supports info.                                                                                                                                                                                                                                               |
| F-DBM-03-007  | both (with S016)                                            | confirmed; reconciled at low            | `grep delete from public.whatsapp_message_logs` hits only erasure functions (tip: also `20261023120000:318`, again erasure); the policy at `20260710140000:70-72` is `is_staff()`. `docs/RECORD_OF_PROCESSING.md:55` records "no time limit". Readers differ (low vs info); see S016.                                                                                                                                                                                                                       |
| F-DBM-03-008  | both (with S013)                                            | confirmed; reconciled at info           | `20260712120000_tap_payments.sql:99-102` checks paid, method, total only; `:109-112` fails a stale attempt locally; the function is absent from the clone and dropped at `20261004120000:92`. Readers differ (info vs low); see S013.                                                                                                                                                                                                                                                                       |
| F-DBM-03-009  | first only                                                  | confirmed, info, Effective no           | The body adds `v_delivery_fee` to `v_pre_loyalty` and `v_total` (`20260710120100_place_order_delivery_zone.sql:219-243`) and earns `floor(v_total * v_per_riyal)`. At the tip, earning uses `v_earn_base` with "the delivery fee is excluded" (`20261019120000:647`), but `v_pre_loyalty` still includes the fee (`:559`), so redeeming against the fee remains possible when `loyalty_pickup_only` is off; that gate defaults on.                                                                          |
| F-DBM-03-S001 | second only                                                 | downgraded, medium to low               | The modifier loops `:188-199` and `:283-293` add `v_modifier.price` with no DISTINCT and no group counts. Cardinality now lives only in the deferred check `20260810132000_order_modifier_contract.sql:154-160` (cash only, by its own header). Effective bodies still do not de-duplicate (`20260924120000:368`, `:859`). Reason for low: the body is superseded, a stacked option is priced and paid for, and the online path is a documented decision under the payment freeze.                          |
| F-DBM-03-S002 | second only                                                 | confirmed, low, Effective no            | Same `select * into v_product` at `:172` and `:276`, and the second modifier loop has no `if not found` (`:283-293`); the effective body's write pass "queries nothing" (`20260924120000:566`).                                                                                                                                                                                                                                                                                                             |
| F-DBM-03-S003 | second only                                                 | confirmed, low                          | Header `:11-13` claims "a modified client cannot bypass the check"; `addresses_own_all` is `for all` with `with check (customer_id = auth.uid())` (`20260707120300_addresses.sql:34-38`); the tip adds a range check only (`20261005120000:293-294`). Effective at the tip: all later `place_order` bodies read `v_address.latitude`.                                                                                                                                                                       |
| F-DBM-03-S004 | second only name; same defect as 001                        | confirmed, low                          | Clone: two consumes both return void; callers `whatsapp-verify-otp/index.ts:54` and `account-delete-request/index.ts:47` ignore the result. The second reader adds the second caller, which the first omitted.                                                                                                                                                                                                                                                                                              |
| F-DBM-03-S005 | second only                                                 | confirmed, low                          | Clone: three pending challenges; active returned h3, then h2 after h3 was blocked by five increments, then h1 after h2 was consumed. Nothing in the effective `otp_begin_send` retires earlier pending rows (no `update public.otp_challenges` in its definition). The first reader saw only the "expired is never written" half.                                                                                                                                                                           |
| F-DBM-03-S006 | both (with 002)                                             | confirmed, low, Effective no            | See F-DBM-03-002.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| F-DBM-03-S007 | second only                                                 | confirmed, low                          | Clone, as `anon`, with the flag stored as the text maybe and the rest configured: `ERROR: invalid input syntax for type boolean: "maybe"`. The cast is at `20260710160000_fix_whatsapp_login_review.sql:95`; the function is granted to `anon` (`:109`); no later migration redefines it.                                                                                                                                                                                                                   |
| F-DBM-03-S008 | both (with 003)                                             | downgraded, low to info                 | Column read confirmed true for `anon` on all three tables. Only `branch_delivery_zones.updated_by` is ever populated (by the RPCs, `auth.uid()`); banner and legal `updated_by` is always null today (S009), so the wider table list is capability, not disclosure. An id alone grants nothing.                                                                                                                                                                                                             |
| F-DBM-03-S009 | both (with 004)                                             | confirmed, low                          | See F-DBM-03-004.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| F-DBM-03-S010 | both (with 005)                                             | confirmed, low, Effective no            | See F-DBM-03-005; the ledger quote at `docs/MIGRATIONS.md:8038` is present in the pinned tree.                                                                                                                                                                                                                                                                                                                                                                                                              |
| F-DBM-03-S011 | second only                                                 | confirmed, low                          | `image_url text not null` and `action_value text` have no check (`20260712130000_homepage_banners.sql:21-28`); the tip adds `20261124130000_catalog_image_url_checks.sql` (header lines 5-17 describe exactly this gap). Live application of that file is unknown.                                                                                                                                                                                                                                          |
| F-DBM-03-S012 | second only                                                 | confirmed, low                          | Clone: `ST_IsValid` is true for a polygon at coordinates 1000 to 2000 by 5000 to 6000 (SRID 4326), and the table has no geometry constraint (constraint list: fkeys, fee and minute checks only). The RPC `:129-141` checks validity, emptiness, type and point count only.                                                                                                                                                                                                                                 |
| F-DBM-03-S013 | both (with 008)                                             | downgraded, low to info                 | See F-DBM-03-008. The function is dropped, the payment path is frozen and replaced, and the reader itself rates confidence "suspected".                                                                                                                                                                                                                                                                                                                                                                     |
| F-DBM-03-S014 | second only                                                 | downgraded, low to info                 | Clone: `has_column_privilege('authenticated', 'public.profiles', 'phone_number', 'update')` is false; the revoke is at `20260806120000_erasure_phone_normalization.sql:210`. The finding's own impact line says nothing gated on `phone_verified` while the grant existed.                                                                                                                                                                                                                                  |
| F-DBM-03-S015 | second only                                                 | confirmed, info                         | WHEN clause at `20260710150000_whatsapp_login.sql:64` is `old.phone_confirmed_at is null and new.phone_confirmed_at is not null`; the only `updateUser` hits in the tip are admin password resets in `staff-accounts`.                                                                                                                                                                                                                                                                                      |
| F-DBM-03-S016 | both (with 007)                                             | upgraded, info to low                   | See F-DBM-03-007. The record of processing calls the gap known (`docs/RECORD_OF_PROCESSING.md:55`, finding at `:106`), which settles that it is not new but not that it needs no action: numbers of people who never signed up are retained and are readable by every staff account.                                                                                                                                                                                                                        |
| F-DBM-03-S017 | second only for parts (a) and (c); part (b) shared with 006 | partly confirmed, info (part c refuted) | (a) confirmed: the seed stores port `587` with `secure` true (`20260710170000_email_integration.sql:74-79`), `smtpTarget.ts:109` treats `secure === true` as implicit TLS and `:57-60` says the Edge runtime refuses 587; the slot is disabled so impact is nil. (b) confirmed, see 006. (c) refuted: the closing comment `20260710150000_whatsapp_login.sql:80-82` describes the `update` at `:70-74`, which already merges the login keys and is a no-op when the row is absent; no statement is missing. |
| F-DBM-03-S018 | second only                                                 | confirmed, info                         | A search for `^do ` over the eleven files returns nothing, while the same search finds `20260714090000_push_notifications.sql:209` (known positive); the rollout condition at `20260710120100_place_order_delivery_zone.sql:22-24` is prose only.                                                                                                                                                                                                                                                           |

Outcome counts: both 8 (001 to 008 paired with S004, S006, S008, S009, S010,
S017 part b, S016, S013), first only 1 (009), second only 10 (S001, S002, S003,
S005, S007, S011, S012, S014, S015, S018; S017 parts a and c are a further
second-only part), refuted 0 whole findings and 1 sub-claim (S017 part c).
Severity changes made here, as stated in the table: S001 medium to low; S008,
S013 and S014 to info (so 003 and 008 stay info); S016 to low (so 007 stays low).
First-read severities are unchanged.

Real findings the first read lacked, all of which stand under their second-read
IDs: S001, S002, S003, S005, S007, S011, S012, S014, S015, S018, and parts (a) of
S017 and the wider table list of S008. None is critical or high. The ones with
a live consequence at the tip are S003 (zone gate trusts customer-written
coordinates, the header overstates it), S005 and S004 (OTP primitives), S007
(anonymous status RPC can raise), S011 (repository fix written, live state
unknown) and S012 (zone input range).

What the disagreements say about the package: the readers agree on every
substantive defect of the three themes the package is about (the OTP
primitives, the banner and legal-document tables, and the superseded
`place_order` and Tap functions), and differ only in how much weight an
historical or documented gap carries (003, 007, 008). The first read went deep
on the OTP, retention and storage-policy angles and executed a worked delivery
order; the second read was broader on the zone and catalogue inputs and found the
money-adjacent items the first missed (S001, S002, S003, S012) plus a cast
failure in an anon-callable RPC (S007) that no reading of the first reader's
lenses would reach. Neither reader's evidence failed on re-checking; the
second read's one weak claim (S017 part c) was a comment mistaken for a missing
statement. Nothing in either read changes the package's standing: it is a set of
early, mostly superseded or low-impact migrations whose live behaviours were
reworked in later files, and the remaining open items are small.
