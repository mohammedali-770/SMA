# Record of processing activities

> **Status: engineering-drafted 2026-11-10, NOT yet reviewed by counsel.** It is
> built from the schema, the code and the live privacy policy (`privacy_policy`
> v2.3, effective 2026-09-16), and every live figure in it is dated. The
> **lawful-basis column is engineering's reading of what each activity relies
> on, not legal advice**; counsel's review is `OWNER_ACTIONS.md` §44.
>
> **Updated 2026-11-12:** activity 15, Moyasar, added for the owner's decision of
> 2026-11-11. Not reviewed by counsel either.
>
> **Updated 2026-11-14 (gap PG-09):** activity 3 now names what Lazywait receives
> for an order paid by card, and activity 15 says when it is sent: each time the
> payment is confirmed while the POS holds the order, which can be more than
> once. Read from `supabase/functions/_shared/paymentSync.ts` and
> `moyasarVerify.ts`. Not reviewed by counsel either.
>
> **Corrected 2026-11-24 (privacy audit, cross-cutting item X06):** activity 1 now
> describes what the login hook actually stores; activity 3 says erasure does
> not reach the POS and that what Lazywait keeps is unknown; activity 9 says the
> comp audit keeps the administrator's typed reason; the checkout-attempt copies
> are activity 16; findings 7 to 9 are new. Read against the code on the default
> branch at `dee0044`. Nothing live was read. Not reviewed by counsel either.
>
> **Corrected 2026-11-26 (document audit, F-DOC-17-001 to 005):** activity 15 is
> no longer described as "not yet in use" and no longer says the retention fix
> awaits its apply; both were true when written and stopped being true on
> 2026-11-22 and 2026-11-24. Read against the repository only; nothing live was
> read beyond the dated facts quoted. Not reviewed by counsel either.
>
> **Why it exists.** PDPL Art 31 and Implementing Regulation (IR) Art 33 require
> the controller to keep a written record of its processing, keep it current,
> give it to SDAIA on request, and keep it **for five years after the processing
> ends**. IR Art 33(5) sets the minimum contents, and this file follows them:
> - controller and contact details;
> - purposes;
> - categories of data and of data subjects;
> - retention;
> - recipients;
> - transfers outside the Kingdom;
> - security measures.
>
> **What this file owns, and what it does not.** It is the per-PURPOSE view:
> why each kind of processing happens, who receives the data, where it goes and
> how long it stays. The per-FIELD evidence, with the table and line each claim
> rests on, is the Data safety derivation in
> [`PLAY_STORE_SUBMISSION.md` §6](PLAY_STORE_SUBMISSION.md) — this file links to
> it rather than repeating it. Readiness status lives in
> [`GO_LIVE_READINESS.md` §A](GO_LIVE_READINESS.md).

## Controller

| | |
| --- | --- |
| Controller | First Taste Trading Company, Kingdom of Saudi Arabia (as named in the privacy policy) |
| Privacy contact | `info@spicymeal.com.sa`, 9200 31495 (as published in the privacy policy) |
| Data protection officer | None appointed. IR Art 32 requires one where core activities involve regular and systematic monitoring of data subjects, or are based on sensitive data; whether either applies is counsel's call (`OWNER_ACTIONS.md` §44 item 4) |
| Registration with SDAIA | Not determinable from the repository (`GO_LIVE_READINESS.md` A2). Needed in practice either way: the breach-notification e-service requires a registration certificate (§44 item 1) |
| Security measures | Summarised in [`SECURITY_REVIEW.md`](SECURITY_REVIEW.md) and the go-live security rows. Row-level security on every table (65 of 65, measured 2026-11-09). No client holds the service key. Administrators need a second factor (AAL2). Sign-in codes are rate-limited. Telemetry goes out without default personal data and through a scrubber, and `PLAY_STORE_SUBMISSION.md` §6 records what can still remain |

## Processing activities

"Supabase" means the project database, sign-in and functions, hosted in
**eu-central-1 (Frankfurt, Germany)**, read live 2026-09-02.

| # | Activity | Purpose | Whose data | Personal data | Recipients | Retention | Lawful basis (engineering's reading) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **Sign-in** (WhatsApp code) | Prove the customer holds the mobile number | Customers, and anyone who starts sign-in | Mobile number. **Held by the login path** (`auth-send-sms-whatsapp`, the Supabase Auth send hook): a send reservation (`otp_send_reservations`: number, time, purpose) and a send record (`whatsapp_message_logs`: number, time, delivery status, Meta's reply cut to its message id, error code and a 300-character message). **The hook generates no code and stores no code, code hash or IP hash**: Supabase Auth generates the code and the hook only forwards it. **Held by Supabase Auth itself** (its own `auth` schema, not written by our code): the code until it is used, the sessions it issues, and its audit log, which can carry a network address and device details; what it keeps and for how long is Supabase's and is not readable from the repository. **Held by the shared code sender, not by sign-in** (`otp_challenges`, written by `otp_begin_send` through `sendOtpViaWhatsApp`): the number, a code hash and expiry, for two callers in the repository: the account-deletion re-verification code (`account-delete-request`) and the admin console's test send (`whatsapp-test-config`). Neither passes an IP hash or a device hash, so those columns stay empty for new rows. The older verification send (`whatsapp-send-otp`) also wrote these rows, with an **unsalted SHA-256 of the caller's IP address**, which can be reversed for an IPv4 address by trying every value. Its source was removed from the repository on 2026-12-15, but it **stays deployed until the owner deletes it** (`OWNER_ACTIONS.md` §83), and until then a signed-in caller bound to their own number could still reach it *(corrected 2026-12-10, audit F-DELTA-23-002: this said only the older send writes these rows, listed a device hash, and named it as the console's test send; updated 2026-12-15 for the removal)* | Supabase; Meta (WhatsApp Business) delivers the code | Challenge rows (`otp_challenges`, written by the shared code sender above, not by sign-in): **24 hours after expiry**, by a daily sweep. Send reservations: **2 days**. Send records (`whatsapp_message_logs`): **until the account is deleted — no time limit** (see Findings). Supabase Auth's own records: set by Supabase, **not readable from the repository** | Contract — the customer asks to sign in |
| 2 | **Customer account** | Keep the account the customer created | Customers | Name, mobile number, optional email, when the number was verified | Supabase | For as long as the account is open; deleted with it | Contract |
| 3 | **Ordering and fulfilment** | Take the order, send it to the branch, prepare it, hand it over or deliver it | Customers | Order contents, amounts and VAT, branch, pickup or delivery, status and history, notes on the order and on items, the name and number on the order, the delivery address as it was when ordered; for an order paid online by card, the amount paid and Moyasar's payment id | Supabase; Lazywait, the branch point-of-sale system, which prints the name, number, address, items and notes on the kitchen ticket. **It receives the name, the number (local part and country code), the delivery address (twice: as its own field and repeated in the order note), the order note, the item notes and, when the profile holds one, the POS customer id**; our server also searches Lazywait's customer list by phone number (`GET /crm/customers/search`), puts the name registered there on the ticket instead of the app's name when the number matches (since 2026-12-27; the name is not stored by us), and keeps the matching id on the profile (`profiles.lazywait_customer_id`). **For an order paid online by card, the ticket Lazywait receives is created paid and carries one payment line: the order's total, Moyasar's payment id (as the approval number and the transaction reference), the card scheme (such as mada or Visa) and its last four digits (masked), a label naming the card brand or Apple Pay (or "Online Credit Card"), and the status "approved"**: sent when the ticket is created paid (`order_payments`, `posOrderPayments` in `supabase/functions/_shared/posPaidFlag.ts`, sent by `lazywait-sync`; since 2026-11-19; activity 15 has the payment side). *Until 2026-11-19 our server also sent them in a separate call each time it confirmed the payment while the POS held the order (`pushLazywaitOnlinePayment`; added 2026-11-14, gap PG-09). Removed that day on the owner's word: Lazywait accepted it and recorded nothing.* | Kept for the tax and accounting period (the policy's wording; **no figure is stated anywhere**, see Findings). On account deletion the name, number, notes and address on retained orders are cleared **in our database only**. **Nothing in the repository asks Lazywait to forget what it was sent, or to remove a customer record it may hold**: the erasure processor makes one database call and one Auth deletion, and the POS wrapper has no customer or order delete (only product, category and add-on deletes). **What Lazywait keeps, for how long, and whether it can delete or anonymise a customer and their tickets is unknown from the repository** (finding 7; `OWNER_ACTIONS.md` §62). The owner is asking Lazywait (2026-12-16, `OWNER_ACTIONS.md` §87; answer pending). **From `20261216120000` (applied 2026-12-20), erasure also replaces a free-text POS error on the customer's orders (`sync_last_error`, which can echo what the POS was sent) with a fixed code** | Contract; legal obligation (tax and accounting records) |
| 4 | **Delivery addresses** | Deliver to the right door | Customers who order delivery | Address text, national short address, map coordinates | Supabase; **Google** draws the map, receives the coordinates of the point picked; turning a point into a street address is done by Google on web and Android and by **Apple** on iPhone | Until the customer deletes the address (a real delete) or the account. The copy on past orders is activity 3. **The copy held in each checkout attempt is activity 16, and deleting the saved address does not remove it** | Contract |
| 5 | **Device location, on the phone** | List the nearest branches on the pickup tab; place the delivery pin; warn at checkout when the pin is far from the customer | Customers who allow location | The device's position while the app is open | **None.** The branch list and the checkout warning are computed on the device and nothing is sent. A pin the customer then saves becomes activity 4 | Not stored | Consent — the OS permission, asked where it is used (#425). The privacy policy names only the pin, which is a gap: `docs/legal/PRIVACY_POLICY_LOCATION_USES_CORRECTION.md` |
| 6 | **Order-status notifications** | Tell the customer when their order is preparing, ready, out for delivery, delivered | Customers who allow notifications | Push token per device, platform, app language, the two channel switches; a log of what was sent | Supabase; Expo, then Apple (APNs) or Google (FCM), to reach the device | **Device record** (token, platform, language, switches): until the account is deleted. Turning both switches off only marks the device inactive (`deactivate_push_device` sets `is_active = false`): sending stops, the row and token stay. **Send log** (`notification_log`): one row per order and status, with no token or customer field, kept with its order. Neither has a purge (see Findings) | Contract (service messages about an order the customer placed), with the OS permission |
| 7 | **Offers by notification** (marketing) | Send occasional offers | Customers who turned offers on in Profile (opt-in from the 2026-11-18 build); devices registered under the earlier opt-out default that have not turned offers off | The same token, and the offers switch | Same as 6 | Same as 6: turning offers off stops them and keeps the device record | **Consent, opt-in since the owner decision of 2026-11-18** (CLAUDE.md §7): offers start only from the Profile toggle, from the next build. Before that it was an opt-out model; since #425 the consent text is shown before the OS prompt, and the one-time notice now fires only for a row with offers on. **No record of consent is kept** (`GO_LIVE_READINESS.md` A3; proposed fix in `docs/decisions/0002-consent-ledger.md`). Read against the texts on 2026-11-10, opt-out does not match their wording: PDPL Art 25 asks for *prior* consent, and IR Art 11 for a separate, documented consent per purpose (`OWNER_ACTIONS.md` §44 item 6) |
| 8 | **Loyalty** | Run the points programme | Customers | Points balance, points earned and redeemed per order | Supabase | For as long as the account is open; the ledger is deleted with it | Contract (programme terms, `offers_loyalty_terms`) |
| 9 | **Comped customers** | Let staff mark a customer's orders as free | Customers named by staff | Mobile number, a staff note, and an audit trail of who changed it (the target number, the administrator's typed reason of 3 to 500 characters, the time and the administrator) | Supabase | Until staff remove the entry; the entry and its note are erased on account deletion. **The audit trail is kept on purpose, and only the number is removed from it: the administrator's typed reason, the time and the acting administrator stay** (`anonymize_account_data` sets `target_phone = null` and nothing else), so a reason that names the person survives their erasure (finding 9). **From `20261216120000` (applied 2026-12-20), erasure also replaces that reason with `cleared on account erasure` on every audit row about the customer, by account or by number; the row, the time and the acting administrator stay** | Legitimate interest — counsel to confirm |
| 10 | **Account deletion and data export** | Honour deletion and access requests | Customers | The request and its outcome; the exported copy is produced on demand and not kept | Supabase; Meta delivers the confirmation code for a deletion | Processed automatically; up to 30 days when an active order, a financial process or another exception must be completed first (the app's own wording) | Legal obligation (data-subject rights) |
| 11 | **Crash and error diagnostics** | Find and fix faults | Customers and staff using the apps | App version, device model and OS, language, crash data. Sent with `sendDefaultPii: false` and a scrubber (`PLAY_STORE_SUBMISSION.md` §6) | **Sentry**, EU region — the ingest host is `ingest.de.sentry.io` (`apps/mobile/src/lib/observability/webConfig.ts`) | Set in Sentry's project settings; **not readable from the repository** | Legitimate interest (security and reliability) |
| 12 | **Hosting and request logs** | Serve the web console, the web app and the policy pages | Visitors | IP address and request details, in the providers' own logs | Vercel; Supabase | Set by each provider's plan; **not readable from the repository** | Legitimate interest |
| 13 | **Staff and administrators** | Run the branches and the console securely | Staff | Name, number, email, role, authenticator (TOTP) enrolment, audit trails of their actions, browser push subscriptions for closure alerts | Supabase; the browser's push service (admin web push, `docs/ADMIN_PUSH_NOTIFICATIONS.md`); the email provider for operations alerts | For as long as the person has access | Contract (employment) — counsel to confirm |
| 14 | **Customer support** | Answer questions and complaints | Customers who get in touch | Whatever the customer sends by phone, WhatsApp or email | The business phone line; Meta for WhatsApp chats; the email provider | Outside the app's systems; the policy says "while we need them … and for a reasonable period afterwards" | Contract; legitimate interest |
| 15 | **Online card payment (Moyasar)** — *added 2026-11-12; in use since online payment was switched on (read live 2026-11-24: `online_payment_enabled` true, 19 online orders paid), corrected 2026-11-26* | Take payment for an order, confirm it, and refund it | Customers who choose online payment | **What our server sends Moyasar** (`buildInvoicePayload`, `supabase/functions/_shared/moyasar.ts`, called from `payment-initiate`): the amount, the currency, the fixed text "Spicy Meal order", an invoice expiry, two references — a random `sm_…` value and an `ORD-`/`CS-` value made from the first 12 hex digits of the order or checkout-session id — and the two return addresses, which carry that order or session id. **No name, phone number or email is sent.** **What the customer gives Moyasar directly**, on Moyasar's page inside the app: the card details, or Apple Pay. **What we keep** (`payment_records`, linked to the order): amount, currency, status, Moyasar's payment and invoice ids, card scheme, the last four digits, issuer name and country, and the authorisation and reference codes (`sanitizeMoyasarPayment`). Never the card number or a token | **Moyasar**, the payment processor. **Lazywait**, the branch point-of-sale system: the ticket for a card order is created paid and carries one payment line with the order's total, Moyasar's payment id (as the approval number and the transaction reference), the card scheme (such as mada or Visa) and its last four digits (masked), a label naming the card brand or Apple Pay (or "Online Credit Card"), and the status "approved" (`order_payments`, `posOrderPayments` in `supabase/functions/_shared/posPaidFlag.ts`, sent by `lazywait-sync`; since 2026-11-19). It is sent when the ticket is created paid, and only for a payment our server has already confirmed with Moyasar. A confirmation sends nothing to the POS itself: it only asks `lazywait-sync` to run. *Until 2026-11-19 a separate call (`pushLazywaitOnlinePayment`, added 2026-11-13) sent the same values each time our server confirmed the payment while the POS held the order, so possibly more than once (timing corrected 2026-11-14). Removed that day on the owner's word, because Lazywait accepted it and recorded nothing. `supabase/functions/_shared/paymentPosTiming.test.ts` drives the real handlers and finds no POS request on any confirmation.* The card issuer, for 3-D Secure, and Apple, for Apple Pay, receive data from the customer directly | Intended: kept with its order (activity 3); it holds no name or number. **Corrected 2026-11-13: today account deletion DELETES these records**, because each app card payment is tied to its checkout session, and both links cascade (`payment_records.checkout_session_id` → `checkout_sessions`, `checkout_sessions.customer_id` → `profiles`, read live). Gap PG-06 in `readiness/20261113-card-payments-gaps.md`; it must be fixed before card payments go live. **Fix applied 2026-11-22:** `20261023120000_payment_records_retention_and_limits` makes the session link `ON DELETE SET NULL`, so a record that belongs to an order is kept with it, unchanged, through both account deletion and deletion of the Auth user (`docs/MIGRATIONS.md` §73). A record that belongs to no order (a declined or abandoned attempt, and also a payment Moyasar captured that never became an order) is still deleted with its session; what should happen to those is gap PG-06's second question, still open. **Corrected 2026-11-26:** this sentence said that until the file is applied deletion still deletes every app card payment's record. Read live 2026-11-24, no repository migration other than the frozen Moyasar file was unapplied and `docs/MIGRATIONS.md` ledger row 126 records `20261023120000` applied on 2026-11-22, so the file is applied and a record that belongs to an order is kept with it. Not re-measured after that apply by this correction | Contract; legal obligation (financial records) |
| 16 | **Checkout attempts** (`checkout_sessions`) — *added 2026-11-24; the table existed from 2026-07-12 and was not listed* | Hold the priced order between the customer's "Place order" and the payment, so that exactly what was quoted is what is created | Customers who start an online checkout | The order note (`notes`), the coupon code, and a snapshot of the order as priced (`snapshot`): each line with its **item note**, and **the whole saved-address row — label, description, national short address, latitude and longitude** (`to_jsonb(v_address)` in `compute_order_snapshot`) — plus the branch, amounts and the customer id | Supabase. Nothing is sent to a third party from this table | **No retention rule.** A session is valid for 30 minutes (`expires_at`) and then marked expired or consumed, but **no sweep deletes any session**: rows are removed only by account erasure (`anonymize_account_data` deletes every session of the customer) and by the idempotent-replacement branches of `begin_checkout_session`, which drop a session inserted moments earlier. So an active customer accumulates one copy of the address and notes per online checkout attempt, **and deleting a saved address leaves every copy** (the session's `address_id` pointer is nulled, the snapshot is not). Payment records that belong to no order are deleted with their session (activity 15). A period, and a sweep, need an owner decision (finding 8). **Decided 2026-12-16: 90 days. Since `20261216120000` was applied (2026-12-20), a daily job (`checkout-personal-data-prune`, 01:25 UTC) sets `notes`, and the snapshot's name, number, address copy and item notes, to null on a session older than 90 days that can no longer take money and has no unresolved payment attempt; the row, its amounts and items stay (`personal_data_cleared_at` records when)** | Contract |
| 17 | **Messages after an order, and the survey** (`order_follow_ups`, `order_surveys`) — *added 2026-12-27; not live yet* | Ask the customer to rate the app, answer three questions about the order, and review the branch on Google Maps | Customers with a completed order and order updates on | Which message was sent for the order and when; three ratings from 1 to 3. No free text | Supabase; the push provider, as for order updates. Tapping a message opens Apple, Google Play or Google Maps, which then act on their own terms; we send them nothing | Kept with the order. Account deletion disconnects both from the person, as it does the order | Legitimate interest (engineering's reading; whether the rating requests are marketing is counsel's question) |

## Where the data goes outside the Kingdom

The privacy policy says: *"Some of the providers listed above process data
outside the Kingdom of Saudi Arabia. Where that happens, we rely on the data
protection commitments in our contract with that provider."*

| Recipient | Where (as far as the repository shows) | Activities |
| --- | --- | --- |
| Supabase | Germany (eu-central-1) | All stored data |
| Sentry | Germany (EU region) | 11 |
| Expo | United States | 6, 7 |
| Apple, Google | Global | 4, 6, 7 |
| Meta (WhatsApp Business) | Global | 1, 10, 14 |
| Vercel | United States company, global edge network | 12 |
| Lazywait | **Unknown** — the POS vendor's hosting, **and how long it keeps a customer's name, number, address and tickets after our erasure**, are not visible from here | 3, 15 |
| Email provider | **Unknown** — named in the policy only as "our email provider" | 13, 14 |
| Moyasar | **Inside the Kingdom, by Moyasar's own public statement; not yet confirmed by contract.** Its privacy policy (§8, "Last Revised: December 8, 2025", read 2026-11-14) says "Moyasar does not transfer personal data outside the Kingdom of Saudi Arabia. All personal data is stored and processed locally in compliance with applicable laws and regulations." If that holds, this is not a transfer. The owner's contract with Moyasar settles it, and counsel confirms | 15 |

**What the law asks for each of these, read 2026-11-10.** Hosting with a
foreign processor is a transfer (PDPL Art 1(9), Art 29). SDAIA has published
**no list of adequate countries**, so no recipient above has an adequacy
finding. Each needs one of the Transfer Regulation's Art 4(2) cases, with its
safeguard: SDAIA's standard contractual clauses (v1.0, unedited), binding common
rules, or an accreditation certificate. Each also needs a **risk assessment
before** transferring (Art 7). Whether *"the data protection commitments in our
contract"* meets that for each recipient is the largest open legal item on this
page (`GO_LIVE_READINESS.md` A1, `OWNER_ACTIONS.md` §44 item 5).

**There is no duty today to store personal data inside the Kingdom.** SDAIA's
October 2026 consultation proposes one, and it is not law at the time of
writing. Two recipients above are unknown because the repository cannot see
them; the owner can.

## Findings made while building this record

1. **Sign-in send records have no time limit.** `whatsapp_message_logs` holds the
   number each code was sent to. It is cleared when the account is deleted and
   by nothing else, so a number that starts sign-in and never finishes would be
   kept indefinitely. Measured 2026-11-10: **40 rows, 7 numbers, the oldest from
   2026-07-10, all older than 30 days — and every number belongs to an existing
   account**, so the abandoned-sign-up case has not yet occurred. The policy
   promises a short period for "verification codes", which the code honours (24
   hours); it states no period for the send record. A retention period for this
   table — and a sweep like the one that already exists for codes — is the fix.
   It needs an owner decision on the period.
2. **The order retention period has no figure.** The policy says orders are kept
   "for the period required by tax and accounting law". Nothing in the
   repository states what that period is, so nothing can delete an order when it
   ends. Counsel should state the figure; a sweep can follow.
3. **The privacy policy names one use of location out of three.** Draft
   correction ready: `docs/legal/PRIVACY_POLICY_LOCATION_USES_CORRECTION.md`
   (`OWNER_ACTIONS.md` §43).
4. **No consent is recorded anywhere** — already `GO_LIVE_READINESS.md` A3. The
   proposed design is `docs/decisions/0002-consent-ledger.md`.
5. **Switching notifications off does not delete anything.** It stops sending
   and keeps the device record — token, platform, language, switches — until
   the account is deleted. Nothing purges a device that stays inactive, or one
   whose token stopped working. The per-order send log (`notification_log`) has
   no purge either; it holds no token or customer field and lives with its
   order. Measured 2026-11-10: **5 device records, 0 inactive; 68 send-log rows,
   the oldest from 2026-07-23**, so nothing stale has built up yet. A retention
   period for inactive device records is the fix, and it needs an owner
   decision on the period, as for finding 1. Found in review on #427.
6. **The privacy policy does not name Moyasar** (added 2026-11-12). The owner chose
   Moyasar on 2026-11-11. Activity 15 was not in use while online payment was off
   (read-only, 2026-11-11), but the policy must name Moyasar before it is switched
   on. **Read live 2026-11-24, online payment is on (`online_payment_enabled`
   true, 19 online orders paid), so activity 15 is in use; whether the live policy
   has been edited to name Moyasar was not read** (`OWNER_ACTIONS.md` §65).
   **Read live 2026-12-16 04:52 UTC: it has not.** `privacy_policy` v2.3
   (effective 2026-09-16) is still active, says online card payment is not
   available, and its sharing list does not name Moyasar; online payment is on.
   The payment, cancellation and terms documents are unchanged too
   (`OWNER_ACTIONS.md` §47.15). Editing the live policy is an owner action (`OWNER_ACTIONS.md` §47.15).

7. **Erasure does not reach the POS, and what Lazywait keeps is unknown** (added
   2026-11-24). `account-delete-process` anonymises our database and deletes
   the Auth user; it makes no call to Lazywait. The POS has been sent the
   customer's name, number, delivery address and notes on every ticket, and our
   server searches its customer list by phone. The API wrapper has no customer
   or order delete, and the Lazywait API reference documents none. So the app's
   deletion text ("Retained records will be anonymized where reasonably
   possible"), and the live policy sentence ("Your personal details on those
   records are anonymised"), are true of our database and **unverified for the
   kitchen system**. For an access or erasure request the operator cannot say
   what the POS holds. What to ask the vendor, and a draft of the customer
   wording to adopt once it answers: `OWNER_ACTIONS.md` §62. Editing the live
   policy is an owner action. **2026-12-16:** the owner is asking Lazywait
   (email draft in `OWNER_ACTIONS.md` §87); still open until it answers. Our
   own copy of the POS's error text is cleared on erasure from `20261216120000`.
8. **Checkout attempts have no retention rule** (added 2026-11-24). Activity 16.
   The table was missing from this record. A period and a sweep need an owner
   decision, as for findings 1 and 5; they are a migration and a §5 apply.
   **Decided 2026-12-16 (90 days); CLOSED 2026-12-20, when `20261216120000`
   was applied** (activity 16).
9. **The comp audit keeps the administrator's typed reason after erasure**
   (added 2026-11-24). Activity 9. The note on the membership is deleted with
   it; the same text in the audit row is not. This is the audit trail's
   deliberate keep, but the reason is free text that an administrator may type a
   name into. Until a code change blanks it, the console should tell
   administrators not to put a customer's name in it; that wording is a code
   change and is not made here. **2026-12-16: erasure now blanks the reason**
   (`20261216120000`). **CLOSED 2026-12-20, when that file was applied.**

## Keeping this record true

Update this file in the same pull request as any change that adds a kind of
personal data, a purpose, a recipient or a retention rule (CLAUDE.md §14). The
recipients and their regions are the part most likely to drift: re-read them
when a processor is added, removed or moves region.

## Sources

SDAIA's published texts, read 2026-11-10 from its National Data Governance
Platform (DGP), in SDAIA's English translations. **The Arabic texts govern.**

- PDPL: https://dgp.sdaia.gov.sa/wps/wcm/connect/ce84f976-2fdf-4a76-a8c4-638b7ca9e3ba/Personal+Data+English.pdf?MOD=AJPERES
- Implementing Regulation: https://dgp.sdaia.gov.sa/wps/wcm/connect/2a9a4744-a2ae-444f-bad2-6dacde843637/The+impelementing+regulation+of+the+personal+data+protection+law.pdf?MOD=AJPERES
- Transfer Regulation (Resolution 1840, Umm Al-Qura 1 Sep 2024): https://dgp.sdaia.gov.sa/wps/wcm/connect/e5bbede0-1119-4f70-b4ef-f043ce58d780/Regulation+on+Personal+Data+Transfer+Outside+the+Kingdom..pdf?MOD=AJPERES
- Standard contractual clauses v1.0: https://dgp.sdaia.gov.sa/wps/wcm/connect/016534ff-df3b-4bf4-80d7-d7145f41a926/Standard+Contractual+Clauses+For+Personal+Data+Transfer.pdf?MOD=AJPERES
- Transfer risk-assessment guideline: https://dgp.sdaia.gov.sa/wps/wcm/connect/16aec46f-ea3d-47f6-8e0d-e49ffa2349d5/Risk+Assessment+Guideline+for+Transferring+Personal+Data+Outside+the+Kingdom.pdf?MOD=AJPERES
- Register Rules: https://dgp.sdaia.gov.sa/wps/wcm/connect/047a4149-ba11-4919-9341-260164125ba5/The+Rules+Governing+the+National+Register+of+Controllers+Within+the+Kingdom.pdf?MOD=AJPERES
- Record-of-processing guideline (SDAIA template): https://dgp.sdaia.gov.sa/wps/wcm/connect/19ec3250-16a6-47c7-8e8c-b8e1d6f86633/Personal+Data+Processing+Activities+Records+Guideline.pdf?MOD=AJPERES
- Breach-notification e-service: https://dgp.sdaia.gov.sa/wps/portal/pdp/services/personaldatabreachnotification
- October 2026 consultation on amending the Implementing Regulation: https://www.uqn.gov.sa/news/reports/4002043. The draft's content is known only from law-firm summaries; its own text could not be read.
