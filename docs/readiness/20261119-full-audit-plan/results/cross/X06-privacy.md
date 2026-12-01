# X06

Privacy and data protection. Read against the default-branch tip `dee0044`. Nothing live was read: every claim below is from the repository, and anything that depends on Production state or on a third party's behaviour is marked `unknown`.

## Scope and method

What was read:

- Every `create table` and `add column` in `supabase/migrations` (168 files), to list the tables that hold personal data, then the grants and policies on each, the current `anonymize_account_data` (`20261023_120000_payment_records_retention_and_limits.sql:218-317`), the current `export_my_data` (`20261014_120000_export_my_data_payments.sql:214`), the OTP sweep (`20260911_120000_otp_retention_sweep.sql:63-91`), the audit trail (`20261007_120000_audit_trail.sql`) and the cron job list (12 jobs, one of which, `operational-history-prune`, prunes run history only).
- Every `console.*` line under `supabase/functions` (63) for personal data in logs, and the bodies written to `integration_sync_logs`, `whatsapp_message_logs`, `payment_records.raw` and `orders.sync_last_error`.
- The outbound side: `lazywait.ts` and `lazywaitApi.ts` (what the POS payload carries), `lazywait-sync` (CRM search), `moyasar.ts` (`buildInvoicePayload`, `sanitizeMoyasarPayment`), `whatsapp.ts` and `whatsappSend.ts`, `push-dispatch`, `admin-push-dispatch`, the Sentry set-up on mobile and web (`index.ts`, `webCore.ts`, `sanitize.ts`), and the mobile storage writers.
- The documents: `docs/RECORD_OF_PROCESSING.md` (all of it), `docs/PLAY_STORE_SUBMISSION.md` section 6, `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md` (which quotes the live v2.3 text; the live document itself was not read), and the in-app deletion text in `apps/mobile/src/i18n/strings.ts`.

Not repeated: the findings listed in "Existing findings relied on". Each is cited by id wherever the same defect shows up in a row.

Claims that held when checked against the code (so they are not findings): login sends nothing but the code to Meta; the Moyasar invoice carries no name, phone or email (`payment-initiate/index.ts:560,640`, `moyasar.ts:336-354`); `sanitizeMoyasarPayment` drops the cardholder name and keeps the last four only; `lazywait-sync` writes only an item count, a branch id and a trimmed response to the sync log (`index.ts:641-647`); no `console.*` line prints a phone, name, address or token; the OTP sweep deletes at 24 hours past expiry and the reservations at 2 days; location is read on the device only and never in the background (`app.json:23`); no analytics SDK is installed; no code calls `Sentry.setUser`.

## Enumeration 1: personal data, field by field

"Staff read" means which staff roles can reach it (`is_staff()` is admin or accountant at AAL2; branch and call-centre roles go through their own RPCs). "Erased" is what `anonymize_account_data` plus the Auth-user cascade does.

| Data | Collected | Stored | Sent to | Retention | Exported | Erased | Verdict |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Name, phone, optional email (`profiles`, `auth.users`) | Sign-in, profile screen | Supabase | POS (name, phone), Meta (phone) | Account life | Yes (`account`) | Yes, by the Auth-user cascade | Sound. Email is collected and shown to staff but used for nothing else. |
| Saved addresses (`addresses`: label, description, short address, lat/lng) | Address form, map pin | Supabase | Google/Apple (map, geocoding) | Until the customer deletes it | Yes | Deleted | Copies elsewhere: see F-X06-004. |
| Order snapshot (`orders.customer_name`, `customer_phone`, `notes`, `address_snapshot`) | Checkout | Supabase | POS | Tax period, no figure (record finding 2) | Yes | Nulled | Sound for our database; the POS copy is not reached (F-X06-001). |
| Item notes (`order_items.note`) | Cart | Supabase | POS | Order life | Yes | Nulled (since 2026-09-14) | Sound. Fix for F-DBM-17-015 present in the current body. |
| POS reply text (`orders.sync_last_error`) | POS error body | Supabase | Staff console, CSV | Order life | No (stated exclusion) | No | F-X06-003. |
| Checkout attempts (`checkout_sessions`: notes, full address row, item notes) | Online checkout | Supabase | None | Until the account is erased; no sweep | Yes (`checkouts`) | Deleted with the account | F-X06-004. |
| Loyalty ledger (`loyalty_transactions`) | Orders | Supabase | None | Account life | Yes | Deleted | Sound. |
| Push token, platform, language, switches (`push_devices`) | OS permission | Supabase | Expo, then APNs/FCM | Until the account is erased; inactive rows kept (record finding 5) | Yes, token excluded | Deleted | Sound. Sign-out leaves the row live by decision (F-X06-009). |
| Send log (`notification_log`) | Dispatch | Supabase | None | With its order | No | No customer field | Sound. |
| Login send reservations (`otp_send_reservations`: phone) | Login hook | Supabase | None | 2 days | No | Not purged by erasure, so up to 2 days later | Known: F-DBM-11-010, F-DBM-26-005. |
| Code challenges (`otp_challenges`: phone, code hash, ip hash, device hash) | Admin test send only | Supabase | None | 24 h after expiry | No | Purged by phone | The login path writes none (F-X06-005). |
| Send records (`whatsapp_message_logs`: phone, status) | Login hook, Meta callbacks | Supabase | None | No time limit | No | Purged by phone | Known: F-DBM-03-007, F-EFA-04-008, record finding 1. |
| Card facts (`payment_records`: scheme, last four, issuer, auth codes) | Moyasar | Supabase | POS (last four, id) | Kept with its order | Yes (`payments`) | Kept when the order exists | Sound after `20261023_120000`; order-less rows are deleted (F-D1-005, F-DBM-04-003). |
| Refunds (`order_refunds`) | Worker | Supabase | Moyasar | With its order | Yes | Kept | Known: F-DBM-10-011 on staff read. |
| Sync and webhook logs (`integration_sync_logs`) | Functions | Supabase | None | None | No | No | No personal content written by any writer read; no retention: F-DBM-01-010. |
| Comped customers (`comp_members`) | Admin | Supabase | None | Until removed | No | Deleted by id and by phone | Export gap: F-DBM-37-002, F-DBM-24-002. |
| Comp audit (`comp_member_audit.reason`) | Admin | Supabase | None | Permanent | No | Number nulled, reason kept | F-X06-008. |
| Deletion requests (`account_deletion_requests`) | Customer | Supabase | None | Permanent, user id nulled | No | Anonymised by FK | Sound. |
| Coupon and campaign use (`campaign_redemptions`) | Orders | Supabase | None | Account life | No | Cascades with the profile | Export gap: F-DBM-24-002. |
| Input fingerprint (`order_input_fingerprints`) | Orders | Supabase | None | Order life | No | Kept | Sha256 of the order inputs; not reversible in practice. No finding. |
| Staff browser subscriptions (`admin_push_subscriptions`) | Console | Supabase | Browser push service | Staff access | n/a | Cascades with the profile | Staff data; F-TAA1-003 covers the stale case. |
| Branch credentials (`branch_reference_entries`) | Operators | Vault | None | Until deleted | n/a | n/a | Not customer data; F-TAA1-001. |
| Device cart, suggestions, consent flag, pending checkout pointer | App | AsyncStorage | None | Until reinstall | n/a | Not cleared | Known: F-MLB-06-004, F-MAU-02-007, F-TA5-002. |
| Crash and trace events | App, console | Sentry EU | Sentry | Sentry project setting | n/a | n/a | `sendDefaultPii: false`, scrubber, no user set. Scrubber gaps: F-MLB-02-002. |
| CRM link (`profiles.lazywait_customer_id`) | POS search | Supabase | POS | Account life | No | Deleted with the profile | The POS-side record is not reached (F-X06-001). |

## Enumeration 2: recipients of personal data

| Recipient | What is sent (read in code) | Scrubbed or limited | Erasure reaches it | Verdict |
| --- | --- | --- | --- | --- |
| Lazywait POS | Name, phone (split), delivery address, order note, item notes, CRM id; a phone search by GET query (`lazywait-sync/index.ts:366`) | Not applicable: the ticket needs them | No, and the API reference lists no customer delete | F-X06-001 |
| Meta WhatsApp | Phone and the code only (`whatsapp.ts:175-200`) | Provider reply cut to id, code and a 300-character message before it is stored | n/a | Sound. |
| Moyasar | Amount, currency, fixed description, two references, return URLs | Nothing personal sent | n/a | Sound; matches record activity 15. |
| Expo, APNs, FCM | Token, title and body with order number | Order status wording only | Token row deleted at erasure | Sound. |
| Sentry (mobile, console) | Technical events | Key-name and value-pattern scrubber, URL queries dropped, no user | n/a | Sound; gaps are F-MLB-02-002. |
| Google Maps | Page load with the key; centre and geocoded point | None possible | n/a | Disclosed in the record, not in the Data Safety row (F-X06-006). |
| SMTP provider | Alert and digest mail | Order numbers only in the bodies read | n/a | No customer fields found. |
| Browser push services | Closure notices to staff | Endpoint host checked, host logged | n/a | Sound. |

## Enumeration 3: what each third party keeps after erasure (code evidence)

| Third party | Deletion call in the code | Documented to the customer |
| --- | --- | --- |
| Lazywait | None (`lazywaitApi.ts` has product and category delete only) | "Retained records will be anonymized where reasonably possible" (`strings.ts:338`); the live policy sentence "Your personal details on those records are anonymised" |
| Meta | None possible | Not stated |
| Expo | None needed; the token is the only datum | Not stated |
| Sentry | None; no identity is sent | Not stated |

## Findings

### F-X06-001  Erasure never reaches the copy of the customer's name, number and address that the POS holds, and no document or screen says so

- Severity: medium
- Aspect: Privacy and data protection; Documentation truth
- Where: `supabase/functions/account-delete-process/index.ts:153-160`; `supabase/functions/_shared/lazywait.ts:947-975`; `supabase/functions/lazywait-sync/index.ts:363-391`; `docs/RECORD_OF_PROCESSING.md:57`
- Effective: yes for the missing call; whether Lazywait keeps the data, and for how long, is unknown
- What is wrong: the processor's whole erasure is one database call and one Auth deletion. The POS is sent `customer_name`, `customer_cell` with `country_code`, `delivery_address`, `order_details` (which carries the order note and the address again) and the CRM `customer_id`, and the sync worker also searches the POS CRM by phone and stores the match on the profile. Nothing in the repository asks the POS to forget any of it: the API wrapper has delete calls for products and categories only, and the API reference documents no customer or order delete. The record of processing lists Lazywait as printing a ticket, says nothing about a CRM customer or about Lazywait's retention, and its retention cell says only that "the name, number, notes and address on retained orders are cleared", which is true of our database alone. The live policy sentence quoted in the card-payments draft ("Your personal details on those records are anonymised") is read by a customer as covering the records the kitchen holds.
- Evidence: `account-delete-process/index.ts:154-160`: `stage = 'anonymize'; ... admin.rpc('anonymize_account_data', ...); stage = 'auth_delete'; await deleteAuthUser(admin, userId);`. `lazywait.ts:947`: `customer_name: input.customerName || 'Guest'`; `:965`: `payload.delivery_address = deliveryAddress`; `:975`: `payload.customer_cell = phone.cell`. `lazywait-sync/index.ts:371`: `update({ lazywait_customer_id: match.id })`. `RECORD_OF_PROCESSING.md:57`: the POS "prints the name, number, address, items and notes on the kitchen ticket".
- How to reproduce or confirm: Read `account-delete-process/index.ts:153-160`, then `grep` the Lazywait wrapper and `docs/integrations` for a customer or order delete (none is found); read `RECORD_OF_PROCESSING.md:57`. The vendor's retention can only be settled by asking Lazywait.
- Impact: a customer who deletes their account is told their details are anonymised while the POS keeps a name, a number, an address and a CRM record against them, for a period nobody has recorded. For a PDPL erasure or access request the operator cannot say what the POS holds. A wrong CRM match (F-EFL-05-007) would also tie another person's CRM record to the erased account.
- Confidence: confirmed for the code and the documents; unknown for the vendor.
- Suggested fix: ask Lazywait in writing what it keeps and whether it can delete or anonymise a customer and their tickets; record the answer in the record of processing (activity 3 and the recipients table); change the in-app and policy wording to name the kitchen system; if a delete exists, call it from the processor.
- Live step implied: owner decision and a written question to the vendor; wording changes in the app and the policy need a build and an owner-approved policy edit; calling a POS delete would need a deploy of `account-delete-process`.

### F-X06-002  A customer whose Auth user is deleted by any route other than the erasure queue keeps every order's name, number, address and notes, with no link left to find them by

- Severity: low
- Aspect: Privacy and data protection; Concurrency and reliability
- Where: `supabase/migrations/20260707_120500_orders.sql:15` (`customer_id ... on delete set null`); `supabase/migrations/20261023_120000_payment_records_retention_and_limits.sql:239-248` (erasure keyed on `customer_id`); `supabase/functions/account-delete-process/index.ts:98-107`
- Effective: unknown (it needs someone to delete a customer in the Auth dashboard or with the Admin API; no code in the repository does)
- What is wrong: erasure finds a customer's orders by `orders.customer_id = p_user_id`. Deleting the Auth user cascades to the profile, and the profile delete sets `orders.customer_id` to null, so after any deletion that did not run `anonymize_account_data` first the name, phone, notes and address snapshot are left on rows nothing can attribute. No trigger on `auth.users` or `profiles` runs the anonymisation, and no sweep looks for `customer_id is null` with a phone still set. The queue itself has the matching blind spot: when the request's `user_id` is already null it marks the request `completed` and never runs the anonymisation.
- Evidence: `account-delete-process/index.ts:98-107`: `if (!userId) { ... status: 'completed' ...}` with the comment "The Auth user is already gone (SET NULL) → deletion effectively done". `grep "before delete on auth.users|before delete on public.profiles"` in the migrations finds none. The cron job list has no job touching orders.
- How to reproduce or confirm: Read `orders.customer_id ... on delete set null`, the `!userId` branch at `account-delete-process/index.ts:98-107`, and run the trigger grep quoted in Evidence. Locally, delete an Auth user with an order, then select the order and see the name and phone still present.
- Impact: those orders keep personal data indefinitely and are unreachable by the customer's own erasure or export, which are both keyed on the id. Bounded by how often anyone deletes customers by hand.
- Confidence: confirmed for the mechanism; the trigger is unknown.
- Suggested fix: run the anonymisation from a `before delete` trigger on `profiles`, or make the `!userId` branch find the orders another way; state in the runbook that a customer is never deleted from the dashboard.
- Live step implied: none for the audit. A `before delete` trigger is a migration apply (owner approval); the runbook rule is document-only.

### F-X06-003  The POS's own error text is stored on the order, shown to staff and written into a CSV, cleaned only of bearer tokens, and erasure leaves it

- Severity: low
- Aspect: Privacy and data protection; Input handling and injection
- Where: `supabase/functions/lazywait-sync/index.ts:696,710,749,771,788,909-912`; `supabase/functions/_shared/lazywait.ts:1295-1296`; `src/components/admin/ReportsPanel.tsx:161,170,203`; `src/components/admin/LazywaitPanel.tsx:151-154`
- Effective: unknown (depends on whether the POS echoes request fields in its error message; nothing in the repository shows a real error body)
- What is wrong: on a failed create, `orders.sync_last_error` receives `safeErr(res.error)`, where `res.error` is the POS reply's `message` field, and `safeErr` replaces only `Bearer ...` and cuts at 500 characters. The same column is returned by `admin_list_orders_with_items`, shown as the cell and tooltip in the POS panel, and written into the "Error Log" column of the exported Lazywait report. `anonymize_account_data` does not touch it. A migration comment written by the same team says the opposite of what the code assumes: "a provider error body can echo our request (customer_name)", and it therefore reduces the field to a boolean in the watchdog.
- Evidence: `lazywait-sync/index.ts:909-912`: `msg.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***').slice(0, 500)`. `ReportsPanel.tsx:203`: `${csvCell(r.error || '')}`. `20261013_120000_payment_refund_visibility.sql:528-531`: "sync_last_error is set from safeErr(provider error), which only redacts Bearer tokens; a provider error body can echo our request (customer_name)". Related, already filed as an unknown: F-DBT-01-009 (the monitor's check).
- How to reproduce or confirm: Read `safeErr` at `lazywait-sync/index.ts:909-912`, the CSV cell at `ReportsPanel.tsx:203` and `anonymize_account_data`. Locally, feed the worker a POS error body that echoes `customer_name` and read `sync_last_error`.
- Impact: if the POS ever quotes a field, a customer's name or number lands in a staff-visible column, in a file on a staff laptop, and survives erasure. The export and the erasure summary both claim not to hold such operational text.
- Confidence: confirmed for the path; unknown for the content.
- Suggested fix: store a code, not the text (the other branches already do); if the text is wanted, scrub phone and name patterns first and null it in `anonymize_account_data`.
- Live step implied: none for the audit. A fix needs a deploy of `lazywait-sync` and a migration apply for the erasure change, each an owner approval.

### F-X06-004  Every online checkout attempt keeps a full copy of the customer's address, notes and item notes with no retention rule, and the record of processing does not list the table

- Severity: low
- Aspect: Privacy and data protection; Documentation truth
- Where: `supabase/migrations/20260712_160000_checkout_sessions.sql:28-55`; `supabase/migrations/20260924_120000_place_order_variant_availability.sql:1004` (`to_jsonb(v_address)`); `docs/RECORD_OF_PROCESSING.md`
- Effective: yes in code; the volume is small while online payment is off
- What is wrong: a session stores `notes` and a `snapshot` that holds the whole `addresses` row (label, description, short address, latitude, longitude) and each line's note. Sessions are deleted in three places only: account erasure, and two idempotent-replacement paths at checkout. No sweep removes expired, cancelled or consumed sessions, so each attempt's copy stays for as long as the account lives. Deleting the saved address, which the record of processing (activity 4) says ends the address's life, leaves every session copy. The word "checkout" does not appear in the record outside activity 15, so the table has no retention statement at all.
- Evidence: `checkout_sessions.sql:38-41`: `notes text, ... snapshot jsonb not null`. `place_order_variant_availability.sql:1004`: `'address_snapshot', case when v_address.id is not null then to_jsonb(v_address) else null end`. Cron jobs: none touches `checkout_sessions`. `grep -c checkout_sessions docs/RECORD_OF_PROCESSING.md` returns one line, in activity 15.
- How to reproduce or confirm: Read the `checkout_sessions` definition and the snapshot insert at `place_order_variant_availability.sql:1004`; run `grep -c checkout_sessions docs/RECORD_OF_PROCESSING.md`, and list cron jobs in the migrations for any that touch the table (none do).
- Impact: once online payment is on, an active customer accumulates a copy of every address and note they ever used at checkout, beyond the order's own copy, after they have deleted the address. This contradicts activity 4's retention and has no stated period.
- Confidence: confirmed.
- Suggested fix: expire the personal parts of a session (blank `notes` and the snapshot address) when it becomes terminal or after a short period; add the table to the record with its period.
- Live step implied: a migration apply (owner approval) for the expiry sweep; the record-of-processing row is document-only.

### F-X06-005  The record of processing describes sign-in data the login path does not write and omits what it does hold

- Severity: low
- Aspect: Privacy and data protection; Documentation truth
- Where: `docs/RECORD_OF_PROCESSING.md:55` (activity 1); `supabase/functions/auth-send-sms-whatsapp/index.ts:8-11,92-98`
- Effective: yes (the claim is wrong in both directions)
- What is wrong: activity 1 lists "the one-time code's hash and expiry; a hash of the IP address" with retention "24 hours after expiry". Those are `otp_challenges` columns, and the customer login hook "stores no `otp_challenges` row"; Supabase Auth generates and keeps the code. The only writer of `ip_hash` today is the admin test send (`whatsapp-send-otp/index.ts:49-53`), where it is an unsalted SHA-256 of an IPv4 address, which can be reversed by trying all four billion values. What the login path does hold is `otp_send_reservations` (phone, time, 2 days) and `whatsapp_message_logs` (phone, no limit), and whatever Supabase Auth itself keeps (the code until used, session records with address and device, audit entries); that part is not named in the record, and its retention is not readable from the repository.
- Evidence: `auth-send-sms-whatsapp/index.ts:8-10`: "generates no code, and stores no `otp_challenges` row". `whatsappSend.ts:140-155` is the only route that passes `p_ip_hash`.
- How to reproduce or confirm: Read `RECORD_OF_PROCESSING.md:55` against `auth-send-sms-whatsapp/index.ts:8-11,92-98` and `whatsappSend.ts:140-155` (the only route that passes `p_ip_hash`).
- Impact: the record would be handed to the regulator on request (IR Art 33) and is wrong about what is stored; the real Auth-side records are missing.
- Confidence: confirmed for the mismatch; unknown for Supabase's retention of its own tables.
- Suggested fix: rewrite activity 1 from the hook's actual behaviour; add the Auth-held records and mark their retention as Supabase's; salt or drop `ip_hash`.
- Live step implied: none for the audit. The record rewrite is document-only; salting or dropping `ip_hash` needs a deploy of the sending function (owner approval).

### F-X06-006  The Play Data Safety table says precise location leaves our systems to nobody, while the record of processing and the code say Google receives it

- Severity: low
- Aspect: Store and legal compliance; Privacy and data protection; Documentation truth
- Where: `docs/PLAY_STORE_SUBMISSION.md:483`; `docs/RECORD_OF_PROCESSING.md:58`; `apps/mobile/src/components/LocationPickerMap.tsx:107,188`
- Effective: yes (two documents that must agree do not)
- What is wrong: the Data Safety row for "Precise location" gives "Leaves our systems to" as "—" and the Address row gives only "POS". The record, and the drafted privacy-policy text it matches, say Google draws the map and receives the point picked, and that Google or Apple turns it into an address. The code loads `maps.googleapis.com` into the picker page and calls the platform reverse geocoder (`Location.reverseGeocodeAsync`, or Google's Geocoder on the web). The table's own advice is that under-disclosing is the dangerous direction.
- Evidence: the three lines quoted above.
- How to reproduce or confirm: Read `PLAY_STORE_SUBMISSION.md:483` beside `RECORD_OF_PROCESSING.md:58`, and `LocationPickerMap.tsx:107,188`.
- Impact: a store form answered from the table under-declares a recipient of the most precise data the app handles.
- Confidence: confirmed.
- Suggested fix: name the map provider in both rows, or state in the table that the point is shared only with a processor the form excludes.
- Live step implied: none for the audit (document-only); the owner re-answers the Play Data Safety form if it was already submitted.

### F-X06-007  Staff can read every customer's name, number, address and notes, and nothing records that they did

- Severity: low
- Aspect: Privacy and data protection; Access control
- Where: `supabase/migrations/20261006_120000_rls_initplan_live_board_order_year.sql:239-251` (`admin_list_orders_with_items`); `supabase/migrations/20261007_120000_audit_trail.sql:226`
- Effective: yes
- What is wrong: the accountant role, whose duties are reports and read-only settings, passes `is_staff()` and so reads, for every order ever placed within the recent window plus all open orders, `customer_name`, `customer_phone`, `address_snapshot`, `notes` and item notes, plus the whole `whatsapp_message_logs` table (F-DBM-03-007). The audit trail records password resets, staff deletions and edits to menu, coupons and settings; it records no read of customer data and no profile or loyalty lookup. The record of processing lists "audit trails of their actions" for staff without saying that reads are outside it.
- Evidence: `admin_list_orders_with_items`: `if not public.is_staff() then raise exception 'Only staff may list orders'`. `audit_trail.sql:226`: the table is "staff password resets and deletions ... and every insert, update and delete on products, product_variants, coupons, categories and app_settings".
- How to reproduce or confirm: Read `admin_list_orders_with_items` (`20261006_120000_rls_initplan_live_board_order_year.sql:239-251`) and the audit-trail scope at `20261007_120000_audit_trail.sql:226`. Locally, call the RPC as an accountant test user and see customer fields returned.
- Impact: no way to answer "who looked at this customer", and no minimisation between the finance role and customer contact data. Whether a read trail is legally required is for counsel.
- Confidence: confirmed for the mechanism.
- Suggested fix: give the accountant an order view without contact and address fields; record staff reads of customer detail, or record the decision not to.
- Live step implied: a migration apply (owner approval) for any narrower view or read trail; whether a read trail is required is a counsel decision.

### F-X06-008  The comp audit keeps the administrator's free-text reason after erasure, although the matching note on the membership is deleted

- Severity: info
- Aspect: Privacy and data protection
- Where: `supabase/migrations/20260827_100000_comp_members_by_phone.sql:381-398`; `supabase/migrations/20261023_120000_payment_records_retention_and_limits.sql:258-285`
- Effective: yes
- What is wrong: `admin_set_comp_member` writes the same `v_reason` into `comp_members.note` and into `comp_member_audit.reason` (3 to 500 characters, typed by an administrator, for example "left the company"). Erasure deletes the membership, so the note goes, and removes only the phone from the audit row; the reason, the time and the acting administrator stay. The file that added the phone scrub says the trail is kept on purpose, so this is a decision, but its stated aim ("the field that re-identifies a customer who asked to be forgotten") applies equally to a reason that names the person.
- Evidence: `comp_members_by_phone.sql:381-398`: `note = nullif(v_reason, '')` and `insert into public.comp_member_audit ... reason ...`; erasure: `update public.comp_member_audit set target_phone = null`.
- How to reproduce or confirm: Read `admin_set_comp_member` (`20260827_100000_comp_members_by_phone.sql:381-398`) and the erasure update at `20261023_120000_payment_records_retention_and_limits.sql:258-285`. Locally, set a comp member with a reason, erase the customer and select `comp_member_audit`.
- Impact: small; depends on what administrators type. The same text is also left out of the export (F-DBM-37-002).
- Confidence: confirmed.
- Suggested fix: warn the administrator not to type names, or blank the reason when the target is erased.
- Live step implied: a migration apply (owner approval) if the reason is blanked on erasure; the administrator warning is a client change needing a build or deploy.

### F-X06-009  A signed-out phone keeps receiving the previous customer's order notifications until the next sign-in claims the token

- Severity: info
- Aspect: Privacy and data protection; Notifications
- Where: `apps/mobile/src/features/notifications/usePushDeviceSync.ts:1-35`; `CLAUDE.md` section 7 (sign-out "is now left alone")
- Effective: yes, by decision
- What is wrong: sign-out deliberately leaves `push_devices` active so in-flight order updates keep arriving. On a handset that has changed hands, or is shared, the previous customer's "your order is ready" notices (and offers, for a device with offers on) keep appearing on the lock screen of whoever holds it, until that person signs in and the claim moves the token. The hook's own header concedes a failed claim can leave "one customer's order updates arriving on a phone another customer now holds". Not a defect against the owner's decision; recorded because the privacy consequence is not in the record of processing or the Data Safety table.
- Evidence: the header text quoted. Related: F-DBM-26-004 (the opt-out call succeeding silently on another account's row).
- How to reproduce or confirm: Read `usePushDeviceSync.ts:1-35` and the sign-out rule in section 7 of `CLAUDE.md`; no run is needed, because the behaviour is by decision.
- Impact: a third party sees order status, order wording and offers; no address or phone is in the notice.
- Confidence: confirmed.
- Suggested fix: name it in the record; optionally let the customer choose "stop notifications on sign-out".
- Live step implied: none for the audit (document-only); a sign-out choice would need an app build (owner approval).

## Existing findings relied on (not repeated)

- Erasure and export: F-DBM-04-003, F-D1-005 (order-less payment attempts deleted), F-DBM-11-010 and F-DBM-26-005 (reservations survive up to 2 days), F-DBM-17-015 (item note, fixed), F-DBM-20-002, F-DBM-24-002 and F-DBM-37-002 (export omissions), F-DBT-08-003, F-DBT-01-004, F-DBT-07-009.
- Retention: F-DBM-03-007 and F-EFA-04-008 (WhatsApp logs), F-DBM-01-010 (sync and payment logs).
- Staff read: F-DBM-10-011, F-DBM-10-008, F-DBM-26-006, F-X01-002, F-X01-009.
- Device and client: F-MLB-06-004 (cart survives sign-out and deletion), F-MAU-02-007, F-TA5-002, F-MLB-02-002 (scrubber misses), F-EFL-03-006 (POS redaction), F-EFL-05-007 (CRM match).
- Accounts: F-X05-008 (unconfirmed Auth users pre-created from any number, kept without limit), F-EFA-03-002.

## Not covered

- Production state: row counts, what the POS or Sentry actually holds, what Supabase Auth keeps in its own schema, the live policy text, and whether anything was ever deleted by hand.
- Whether each retention gap is a legal duty (period for orders, read trail, consent record); those are counsel's, as the record itself says.
- The content of Lazywait and Meta error bodies, which nothing in the repository quotes.
- Generated artefacts under `docs/reference`, and the store submission pages other than the Data Safety table.
