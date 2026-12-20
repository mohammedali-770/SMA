# Account deletion and data retention: store answers (draft, audit item 22)

> **Status: DRAFT, engineering-written 2026-12-16. Nothing here has been
> entered in Play Console or App Store Connect, and no legal document has been
> changed.** Entering a store answer and publishing the account and data
> deletion page are owner actions (`CLAUDE.md` §5). The proposed customer
> wording is English only; the Arabic must be written and read by a native
> writer before anything is published (`OWNER_ACTIONS.md` §35).
>
> **Why this file exists.** `CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md` (corrected in
> #630, audit item 21) covers what card payment changes. It left the deletion
> promise (F-X19-001) and retention to another record. Audit item 22
> (`docs/readiness/20261119-full-audit-plan/results/REPORT.md`, "C. Privacy and
> retention") made the code change in #632 and names "the record of processing
> and Data Safety answers" as its remaining text. This is that text: what the
> app does today, what the two stores ask, the answers to give, the deletion
> page wording, and the gaps between them.
>
> **Read with** `docs/account-deletion-scheduler.md` (how the queue works),
> `docs/RECORD_OF_PROCESSING.md` activities 3, 15 and 16 (what is kept),
> `docs/OWNER_ACTIONS.md` §87 (the item 22 steps) and
> `docs/PLAY_STORE_SUBMISSION.md` §6a and §7 (the deletion answers and URL).

---

## 1. What the app does today

Read live, read-only, on 2026-12-16 between 12:35 and 12:50 UTC (SQL and the
Edge Function list), and from the code on the default branch at `f7b0118`.

### 1.1 Live state that decides the answer

| What | Read live 2026-12-16 |
| --- | --- |
| Latest applied migration | `20261215105206` (`image_url_check_strict`). **`20261216120000_erasure_and_retention` is NOT applied**: no history row, and no `checkout-personal-data-prune` cron job. **Superseded 2026-12-20: applied by the owner in the SQL editor (history row added afterwards; job 14 active)** |
| `account-delete-process` | **version 16, deployed 2026-12-10 06:01 UTC**, before #632 merged (2026-12-16 05:29 UTC). So the 48-hour rule (F-X19-001) was **not live**: any order that is not `delivered` or `cancelled` blocked deletion, at any age. **Superseded the same day: version 17 deployed 12:38 UTC on the owner's approval (§1.1a)** |
| `account-delete-request` | version 15 (refuses every role but `customer`, `docs/account-deletion-scheduler.md`) |
| `account-deletion-processor` cron | active, every minute |
| Deletion requests | 1 `completed`, none open |
| Orders | 108; **101 are neither `delivered` nor `cancelled`; 99 of those are older than 48 hours** |
| Customers with an order | 7; **all 7 have an open order older than 48 hours** |
| Online orders with `payment_status = 'pending'` | 3, all from one customer, all `cancelled`, all from 2026-07-12 |
| `checkout_sessions` | 34 rows, 6 older than 90 days, the oldest from 2026-07-13 |
| `account_data_deletion` (the page Play links) | version 2.0, effective 2026-08-18, unchanged since |

**So today, any customer who has ever placed an order and asks to delete their
account waits.** No status moves to `delivered` on its own (only an
administrator moves a status; the POS webhook stores only the POS's own status),
so the open order never clears. The request is rechecked every 6 hours and,
30 days after it was made, moves to `manual_review`, where it stays until an
administrator resolves it in the console. Nothing sets a limit on that wait.
Deploying `account-delete-process` from the default branch (§87 step 3) ends
this for six of the seven: an open order then blocks for 48 hours only. The
seventh's three cancelled, unpaid online orders still count as a pending
payment and still block until the manual review (a residual the owner accepted
on 2026-12-16, `docs/account-deletion-scheduler.md`).

### 1.1a Deployed 2026-12-16: the 48-hour rule is live

On the owner's approval (decision card, 12:36 UTC, "Deploy account-delete-process"),
`account-delete-process` was deployed as **version 17 at 12:38 UTC** from the
default branch at `f7b0118`, `verify_jwt` false as before, ezbr `1be48b73…7103`.
Five files, the same set as v16: two changed (`account-delete-process/index.ts`,
`_shared/accountDeletion.ts`), three unchanged. The read-back was compared with
the repository line by line, not by script hash; it matched. The scheduled runs
at 12:39 and 12:40 UTC answered 200 on version 17. No deletion request was open,
so nothing was processed. From now on an open order blocks a deletion for 48
hours only; the three cancelled, unpaid online orders of one customer still
count as a pending payment. §1.1 above is the picture before this deploy.

### 1.2 How a customer asks

- **In the app:** Profile → Account settings → Delete account
  (`AccountSettingsScreen.tsx`). The screen lists what happens, asks for a
  WhatsApp code to the registered number (or the account password), then a
  final confirmation. The request is accepted only after that check.
- **Without the app:** the public page
  `https://app.spicymeal.com.sa/legal/account-data-deletion` serves the
  `account_data_deletion` document, which says to contact support
  (info@spicymeal.com.sa, 9200 31495) from the registered number or email.
  The page loads without JavaScript (`PLAY_STORE_SUBMISSION.md` §7).
- **Staff accounts** cannot use either path; they are removed by an
  administrator (`docs/account-deletion-scheduler.md`).

### 1.3 What erasure removes (live `anonymize_account_data`, `md5(prosrc)` `9f639ec0…`)

Then the Auth user is deleted, which removes the profile (name, number, email,
role, POS customer id) by cascade.

| Data | What happens |
| --- | --- |
| Sign-in identity, profile (name, number, email) | deleted |
| Saved addresses | deleted |
| Notification devices (push tokens) | deleted |
| Checkout attempts, with their copies of the address and notes | deleted, every one |
| Payment records that belong to no order (a declined or abandoned card attempt) | deleted with their checkout attempt |
| Loyalty points and history | deleted |
| Comp membership | deleted |
| WhatsApp verification codes and message logs for the number | deleted |
| Name, number, order note and delivery address on every order | cleared |
| Item notes on every order | cleared |
| Phone number on comp audit rows | cleared, the row kept |

### 1.4 What survives erasure

| Data | Where | Holds personal data? |
| --- | --- | --- |
| Orders: items, amounts, VAT, order number, branch, pickup or delivery, status and times | our database | no name, number, address or notes after erasure |
| Payment records of orders: amount, status, Moyasar's ids, card network, last four digits, issuer name and country, authorisation codes | our database (activity 15) | no name or number; tied to the order, no longer to the account |
| Refund rows | our database | no name or number |
| The POS's error text on the customer's orders (`orders.sync_last_error`) | our database | **can echo the name or number**; cleared since `20261216120000` (applied 2026-12-20) |
| The administrator's typed reason on comp audit rows | our database | **can name the customer**; cleared since `20261216120000` (applied 2026-12-20) |
| Every ticket the branch's POS (Lazywait) received: name, number, address, notes, and for a card order the card network and last four | Lazywait | **yes. Nothing asks Lazywait to delete it**; what it keeps is unknown (`OWNER_ACTIONS.md` §87 email, §62) |
| Moyasar's own record of each card payment | Moyasar | Moyasar's; nothing asks Moyasar to delete it |
| WhatsApp messages delivered to the customer's number | Meta and the customer's phone | not asked |

An Auth user deleted another way (the Supabase dashboard, the Admin API) skips
the anonymisation, so retained orders keep the name, number, address and notes.
**Never delete a customer outside the queue** (F-X06-002).

### 1.5 Retention without a deletion request

| Data | Rule today | Source |
| --- | --- | --- |
| WhatsApp verification codes | deleted 24 hours after they expire, daily at 00:40 UTC | live `purge_expired_otp_records` |
| Send-limit records (number and time of each code sent) | deleted after 2 days, same job | same |
| Checkout attempts (address and notes copies) | the personal fields are cleared after 90 days, daily at 01:25 UTC (`20261216120000`, applied 2026-12-20; first run 2026-12-21) | activity 16 |
| Orders and payment records | "the period required by tax and accounting law"; **no figure is stated anywhere** | activity 3, finding 2 |
| Loyalty points | the expiry job runs daily; whether expiry is enabled is the owner's setting | `docs/LOYALTY.md` |

---

## 2. What the two stores ask (read 2026-12-16)

**Google Play** ([Understanding Google Play's app account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)):

- an in-app path and a working web link where a user can request deletion
  without reinstalling the app, naming the app or developer as on Play;
- deleting the account deletes the user data tied to it; data kept for
  security, fraud prevention or legal reasons must be disclosed, "for example,
  within your privacy policy";
- developers that use service providers should delete the data from their own
  servers "and ask them to do the same";
- requests should be completed "within a reasonably quick period of time", and
  users told what to expect;
- the Data safety form's deletion questions must be answered.

**Apple, guideline 5.1.1(v)** ([Offering account deletion in your app](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/)):

- delete the entire account record with its personal data; deactivation alone
  is not enough;
- if some information must be kept by law, say what is and is not kept;
- if deletion takes time, say so; for a slow or manual process, "Inform the
  person how long it will take to delete the account and provide a
  confirmation when the deletion is complete";
- apps outside highly regulated industries must not require a call, email or
  chat to delete.

---

## 3. Proposed answers

### 3.1 Play Console: Data safety, data deletion (`PLAY_STORE_SUBMISSION.md` §6a)

| Question | Answer | Why |
| --- | --- | --- |
| Do you provide a way for users to request that their account and data be deleted? | **Yes**, URL `https://app.spicymeal.com.sa/legal/account-data-deletion` | §1.2. Unchanged from §6a |
| Do you provide a way to request that *some* data be deleted without deleting the account? | **Yes** | Saved addresses are deleted one at a time in Profile → Saved addresses (`AddressListScreen.tsx`, `addresses.delete` in `apps/mobile/src/services/api.ts`). This replaces §6a's "unverified" note, which cited the data copy and the deletion request, neither of which deletes only some data. **Caveat:** a deleted address keeps its copies on past checkout attempts until the 90-day clean-up, which runs only once `20261216120000` is applied (activity 16) |
| Data retention (no form field; Play reads the privacy policy) | the HOW LONG WE KEEP IT section of the privacy policy, plus §3.3 below | The privacy draft's payment-records line (#630) already matches §1.4. Add a checkout-attempts line once the migration is applied: *"Checkout attempts that did not become an order: the address and notes we copied for them are removed after 90 days."* [OWNER DECISION, with the privacy draft's other lines] |

### 3.2 App Store Connect

There is no deletion field in App Privacy. The deletion path is shown to App
Review in the build and named in the review notes. Proposed line for the notes
(`APP_STORE_SUBMISSION.md` §11), to add only when gap D1 below is closed:

> Account deletion: Profile → Account settings → Delete account. After a code
> to the registered number, the request is processed automatically, usually
> within minutes. It waits while an order placed in the last 48 hours is open
> or a payment is unsettled, and every request completes within 30 days of
> being made. There is no separate completion message: the
> customer is signed out when the request is accepted, and the confirmation
> screen says the request is processed automatically and that support can
> confirm its status at any time.

The TestFlight step "Profile → *Delete account*" (`APP_STORE_SUBMISSION.md` §6)
stays as it is; it already says the deletion is real.

**Gap D3 decided 2026-12-20 (owner): explain it to App Review.** No app change
and no completion message. The last two sentences of the line above are the
explanation: Apple's request for a completion confirmation is aimed at a slow
or manual process, and this one runs within minutes on its own.

### 3.3 The account and data deletion page, proposed v2.1 (English)

Publish only after §87 steps 2 and 3 (the migration applied and
`account-delete-process` deployed), because two sentences are true only then.
Changed sentences are marked **new**; the rest is v2.0 unchanged.

> Effective date: [OWNER DECISION]
>
> HOW TO DELETE YOUR ACCOUNT
> Open the app, go to your profile, and choose Delete Account. We send a
> one-time code to your registered mobile number to confirm it is really you.
> The request is only accepted after that code is verified.
> You can also ask us to delete your account by contacting support from your
> registered mobile number or email. We will still verify your identity before
> acting on it.
>
> WHAT HAPPENS NEXT
> Your request is queued and processed automatically. **new:** It waits while
> you have an order placed in the last 48 hours that is not yet completed or
> cancelled, an online payment that has not been settled, or a payment that
> could still be taken. Once those are cleared, we remove or anonymise your
> personal data and close the account.
> While a deletion request is in progress, the app keeps you on the deletion
> screen and you cannot continue using your account.
> **new:** Most requests complete within a few minutes. Every request is
> completed within 30 days of being made; if an open order or payment is still
> holding it, our team completes it within that time, and support will contact
> you if anything is needed from you.
>
> WHAT IS DELETED
> Your sign-in identity, your name, your mobile number and your email address.
> Your saved delivery addresses.
> Your notification tokens, so your devices stop receiving notifications from
> us.
> Your loyalty points balance and history. Points are lost on deletion and
> cannot be restored.
> **new:** Your checkout records, including payment attempts that did not
> become an order, and your verification code and message records.
>
> WHAT WE KEEP
> **new:** We keep completed order and payment records (items, amounts, VAT,
> order numbers, branch, and for a card payment the card network, the last four
> digits and the payment references) where tax, accounting, fraud prevention
> or dispute handling requires it, for [OWNER DECISION: the period, for example
> the number of years tax law requires]. Your name, phone number, delivery
> address and notes, including notes on items, are removed from those records,
> so nothing in them identifies you. The order number and the payment reference
> stay, and they also appear in the copies held by the providers named below.
>
> **new:** COPIES HELD BY OTHERS
> Each order is sent to the branch's ordering system, provided by Lazywait,
> with your name, phone number, delivery address and notes, so the branch can
> prepare and hand over your order. Deleting your account does not delete that
> copy. [OWNER DECISION, after Lazywait answers the §87 email: either "We ask
> Lazywait to delete it, and it does so within …", or "Lazywait keeps it for
> …".] Moyasar, our payment provider, keeps its own record of each card
> payment for the period required of it as a payment provider.
>
> THIS CANNOT BE UNDONE
> Deletion is permanent. If you want to use Spicy Meal again afterwards, you
> start with a new account, with no order history and no points.
>
> CONTACT
> info@spicymeal.com.sa — 9200 31495

What changed against v2.0, and why:

| Sentence | v2.0 | Why it changes |
| --- | --- | --- |
| The wait | "an active order or an unfinished financial matter" | Names the 48-hour rule and the two payment blockers the processor checks |
| "Most requests complete within a few minutes" | kept, but **false today** for every customer who has ordered (§1.1) | True once `account-delete-process` is deployed. The added sentence gives the manual-review case a bound, which Apple asks for |
| Checkout sessions | "Your open checkout sessions" | Erasure deletes **every** checkout attempt and the payment records of attempts that became no order |
| What we keep | no payment detail, no period | Payment records of orders survive (since 2026-11-22) and carry the last four digits; no period was stated |
| Copies held by others | absent | Lazywait receives the name, number, address and notes and is not asked to delete them (F-X06-001); Google asks developers to ask service providers to delete |

---

## 4. Gaps between the app and what the stores ask

| # | Gap | Store rule it meets | What closes it | Whose step |
| --- | --- | --- | --- | --- |
| D1 | **CLOSED 2026-12-16 12:38 UTC by the v17 deploy (§1.1a), except for one customer.** Before it: **deletion did not complete for anyone who had ordered.** Live processor v16 blocks on any open order at any age; all 7 customers with orders have one, so every request waits 30 days, then sits in manual review with no end date. The in-app text ("up to 30 days", "processed automatically") and the page ("Most requests complete within a few minutes") are not true for them today | Google: "reasonably quick", tell users what to expect. Apple: say how long it takes | Deploy `account-delete-process` from the default branch (§87 step 3). After it, one customer's three cancelled unpaid online orders still block until manual review | owner (§5 deploy) |
| D2 | **Manual review has no end date.** A request held past 30 days, or a staff hold, waits for an administrator with no stated limit | Apple: say how long | An owner-set limit for resolving a held request, written in the page (§3.3) and watched (the console lists held requests in Operations Health) | **DECIDED 2026-12-20: 30 days from the request** (§3.3). Staff resolve a held or manual-review request before day 30; the processor moves an unfinished one to manual review at day 30, so a request in manual review is already at the limit and is resolved the same day |
| D3 | **No confirmation when deletion completes.** The success screen says "You won't receive a separate confirmation message" (`delNoNotice`), and the customer is signed out at the request | Apple FAQ: "provide a confirmation when the deletion is complete" (stated for a slow or manual process) | Either a message on completion (a WhatsApp template sent before the number is erased, which is a product change and a new Meta template), or rely on the request completing in minutes once D1 is closed and say so to App Review | **DECIDED 2026-12-20: explain to App Review** (§3.2); no app change |
| D4 | **The POS copy is never asked to be deleted.** Every ticket carries the name, number, address and notes (and the card's last four for a card order); erasure makes no call to Lazywait, whose wrapper has no customer or order delete | Google: ask service providers to delete; Apple: say what is kept | Send the §87 email; record the answer in `RECORD_OF_PROCESSING.md`; then write the page's "Copies held by others" line from it | owner. **2026-12-20: the §87 email is in the owner's Gmail drafts, to Lazywait support; not sent yet** |
| D5 | **No retention period for orders and payment records.** Every document says "the period required by tax and accounting law" | Google: disclose retention; Apple: say what is kept | A figure, from counsel, in the privacy policy and the page | owner and counsel. **2026-12-20: the question is in §4.1, for the owner to send** |
| D6 | **CLOSED 2026-12-20: `20261216120000` applied.** *Was:* **Checkout attempts and two free-text fields are not yet cleared.** No rule removes the address and notes copies on checkout attempts (6 rows are older than 90 days); the POS error text and the comp audit reason survive erasure | Google: delete data tied to the account | Apply `20261216120000` (§87 step 2) | owner (§5 apply) |
| D7 | **The live page is v2.0 and out of date** (§3.3 table) | both | Publish v2.1 in both languages after D1 and D6, with D4 and D5 decided or bracketed out | **PUBLISHED 2026-12-20 ~06:17 UTC** (owner approval): v2.1 without the D4 and D5 lines, owner's Arabic; text and hashes in `docs/legal/ACCOUNT_DATA_DELETION_V2_1_DRAFT.md`. The no-JS page updates at the next rebuild; v2.2 follows when D4 and D5 are answered |
| D8 | **Deleting a customer outside the queue keeps their details on orders.** Not a store rule; an operating rule | Google: delete data tied to the account | Never delete a customer from the Supabase dashboard or Admin API (F-X06-002); a guard trigger is a separate decision | owner and staff |

**Order.** D1 and D6 are done, and D2 and D3 are decided. Then D4 sent, D5 from counsel, then D7, then the Play "some data"
answer (§3.1) and the review-notes line (§3.2). The Play account-deletion
answer itself (Yes, with the URL) is true today and need not wait.

---

### 4.1 The question for counsel (gap D5)

Written 2026-12-20 on the owner's choice. The owner sends it; the answer goes
into the privacy policy's HOW LONG WE KEEP IT section and the page (§3.3).

> Subject: How long must we keep order and payment records?
>
> We run a food-ordering app in Saudi Arabia (pickup and delivery, cash and
> card through Moyasar). When a customer deletes their account we erase their
> name, phone number, email, addresses and notes, but we keep these records
> without the customer's identity:
>
> 1. Orders: items, prices, VAT, order number, branch, pickup or delivery,
>    status and times.
> 2. Card payment records: amount, status, Moyasar's payment ids, card network,
>    last four digits, issuing bank and country, authorisation code.
> 3. Refund records: amount, status, reason.
>
> We also keep the same records, with the customer's identity, for customers
> who have not deleted their account.
>
> Our documents currently say we keep them "for the period required by tax and
> accounting law". The app stores ask us to state a period. Could you tell us:
>
> a. the minimum period we must keep each of the three, and the law or
>    regulation that sets it (for example VAT/ZATCA, e-invoicing, the
>    Commercial Books Law, or anti-money-laundering rules);
> b. whether any of them should be kept longer when a dispute or chargeback is
>    open, and for how long after it closes;
> c. whether we may delete or further anonymise them once that period ends,
>    and whether the PDPL requires us to;
> d. the wording you would accept in a customer-facing policy, in English and
>    Arabic.
>
> Thank you.

## Sources

- Live reads, 2026-12-16 (read-only SQL and `list_edge_functions` on the
  production project): migration history, `cron.job`, `account_deletion_requests`,
  `orders`, `checkout_sessions`, `legal_documents` (`account_data_deletion`),
  `pg_proc` for `anonymize_account_data` and `purge_expired_otp_records`, and
  the deployed function versions.
- Code: `supabase/functions/account-delete-process/index.ts` (and its pre-#632
  version at `f7b0118^`), `supabase/functions/_shared/accountDeletion.ts`,
  `apps/mobile/src/features/account/DeleteAccountScreen.tsx`,
  `apps/mobile/src/i18n/strings.ts` (`del*`),
  `apps/mobile/src/features/profile/AddressListScreen.tsx`,
  `apps/mobile/src/services/api.ts`.
- Records: `docs/account-deletion-scheduler.md`, `docs/RECORD_OF_PROCESSING.md`,
  `docs/OWNER_ACTIONS.md` §87, `docs/PLAY_STORE_SUBMISSION.md` §6a and §7,
  `docs/readiness/20261119-full-audit-plan/results/REPORT.md` items 21 and 22,
  `docs/readiness/20261119-full-audit-plan/results/cross/X19-store-legal.md`.
- Store pages, read 2026-12-16: [Google Play account deletion requirements](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en),
  [Apple 5.1.1(v)](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/).
