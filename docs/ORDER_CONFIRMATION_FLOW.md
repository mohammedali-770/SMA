# Order Confirmation Flow — payment, branch acceptance, retries, refunds

> Implements Issue **#94**. Owner-approved scoped unfreeze of the payment /
> checkout-session / Lazywait-submission / retry / refund areas (CLAUDE.md §6),
> granted 2026-07-24 for repository work only. **No Production apply, no function
> deployment, and no live payment operation is authorized by that approval.**
>
> **Updated 2026-11-11: Moyasar is the payment provider** (owner decision; see
> [`PAYMENTS.md`](PAYMENTS.md)). The online-payment path the app takes is §6a
> below. Passages that described Tap as the provider are corrected where they
> read as current, with a dated note. Nothing live changed with the decision.

## 1. The defect this replaces

`ReceiptScreen.tsx` rendered an unconditional success hero — a green check plus
**"Order placed!"** — and then rendered the POS lifecycle banner directly beneath
it. When `lazywait_sync_state` was `dead_letter` or `blocked`, that banner read
**"Not confirmed"**. Both appeared on screen simultaneously.

The screen also displayed the internal `SM-2026-…` number: as the primary value
before the branch responded, and as a labelled `Ref:` line afterwards. That is a
database identifier for a row the restaurant may never have accepted.

## 2. Two sources of truth, never merged

| Fact | Authority |
|---|---|
| The customer paid | Moyasar's own payment, fetched server-to-server (`paid` or `captured`, every bound field matching the stored attempt; [`PAYMENTS.md`](PAYMENTS.md) §2). *Until 2026-11-11 this row named Tap's Retrieve-Charge `CAPTURED`.* |
| The order was placed | Lazywait returned a **usable** order reference |

The customer is never told their order was placed on the strength of the first
fact alone. `public.customer_order_state()` is the single function that maps
authoritative columns to one customer-visible state, and
`apps/mobile/src/features/orders/orderConfirmation.ts` mirrors it exactly.

**Parity is a hard requirement.** The case tables in
`supabase/tests/order_confirmation_state_machine_test.sql` and
`apps/mobile/src/features/orders/orderConfirmation.test.ts` are the shared
contract. Change one, change the other in the same commit.

### Refused before an order exists (2026-11-12; applied 2026-11-13, `MIGRATIONS.md` ledger row 111)

`20261005120000_server_input_bounds` adds four refusals that happen before any
order row is written, so none of the states below is entered and no POS ticket
is made. Each comes back from `order-intake` as HTTP 400 with the server's
sentence, and since the same change `placeAndSync` reads that sentence so the
checkout shows it in the customer's language (`userMessage.ts`):

| Refusal | Server sentence | App key |
| --- | --- | --- |
| no verified phone | *Please verify your phone number before placing an order.* | `errOrderPhoneUnverified` |
| `order_limit_open` open orders (default 5) placed in the last 24 h | *You already have N orders in progress. …* | `errOrderOpenLimit` |
| `order_limit_per_hour` orders (default 10) in the last hour | *You have placed N orders in the last hour. …* | `errOrderHourlyLimit` |
| more than 50 of one item on a line | *order_items_quantity_max: at most 50 of one item per order line.* (SQLSTATE 23514) | `errOrderQuantityLimit` |

A retry with the idempotency key of an order that already exists still returns
that order **when it asks for the same thing**. From `20261024120000` (applied 2026-11-24 06:11 UTC,
ledger row 129) `place_customer_order` compares the retry's branch, order type,
address, coupon, notes, points and items with those the order was placed with
(a stored sha256, `order_input_fingerprints`) and refuses a different retry with
`checkout_session_mismatch: order_placed` instead of showing success for the old
order (audit F-D1-001); orders placed before that file are replayed as before.
The numbers are owner decisions (`OWNER_ACTIONS.md` §48); detail in
`MIGRATIONS.md` §57. These cover cash orders only: the online checkout-session
path does not go through `place_customer_order`.

**A fifth refusal, written 2026-11-14 and applied 2026-11-14 17:27 UTC (ledger row 117)** (`20261012120000`, gap
PG-27): `place_customer_order` refuses an online order, whether the call asks
for `online` or sends no method and the default would resolve to online
(SQLSTATE P0001, *Card payment orders cannot be placed here. Pay by card at
checkout.*, hint `online_orders_use_checkout`). The app never sends one: it
pays by card through the checkout session (§6a) and sends `cash` here, so there
is no app key for it. Until this, a direct API call could create an unpaid
online order that waits for a payment and blocks its owner's account deletion.

**The card checkout session is refused, too, when its key is reused for other
details** (`20261020120000`, audit F-X02-001; applied 2026-11-22, the app half ships with the next EAS build).
`begin_checkout_session` used to return the existing session for a key whatever
the call asked for, so a changed order type, branch, address, coupon, points or
notes produced the OLD order at the OLD total. It now reuses a session only for
the same inputs; otherwise it replaces a session nothing can still pay, or
refuses with *checkout_session_mismatch: payment_open* / *order_placed*
(SQLSTATE P0001, app keys `checkoutEarlierPaymentOpen` / `checkoutAlreadyPlaced`).
The app's card key now covers every input, and it opens no payment page whose
session total differs from the screen (`checkoutTotalChanged`). Detail:
[`PAYMENTS.md`](PAYMENTS.md) §4, "A checkout whose order details changed".

**Also refused: a delivery order under the branch minimum, after the discount** (owner request
2026-12-30, `20261231120000`). The app blocks it at checkout and says how much to add; if the server
refuses it, the customer reads the same reason in their language (`errOrderBelowMinimum`). Versions
without that text show the general error. Rule: `DISCOUNTS_CAMPAIGNS.md`.

## 3. The states

| State | Meaning | Success hero? | Resend? | Branch number? |
|---|---|---|---|---|
| `payment_pending` | Online payment not verified | no | no | no |
| `accepted_no_pos_channel` | PAID; this channel has no branch step | **no** | no | no |
| `accepted_no_pos_channel_unpaid` | Unpaid (cash); no branch step | **no** | no | no |
| `sending_to_branch` | Send in flight, or a first send or a customer resend is queued (there is no automatic retry since 2026-08-13) | no | no | **yes** |
| `confirmed_by_branch` | Lazywait accepted it | **yes** | no | **yes** |
| `verifying_with_branch` | Ambiguous — a ticket may exist | no | **no** | **yes** |
| `branch_failed_retry_available` | PAID, proven not sent | no | **yes** | no |
| `unpaid_branch_failed_retry_available` | CASH, proven not sent | no | **yes** | no |
| `final_failure_refund_pending` | PAID, budget spent, refund in progress | no | no | no |
| `final_failure_refunded` | Refund provider-CONFIRMED | no | no | no |
| `final_failure_refund_failed` | Refund could not complete; manual review | no | no | no |
| `unpaid_final_failure` | CASH, budget spent; no refund language | no | no | no |
| `order_cancelled` | The order was cancelled (app only, from `orders.status`; see below) | no | **no** | no |
| `cancelled_refund_pending` | Cancelled, and a refund is pending or processing (app only; since 2026-11-19) | no | **no** | no |
| `cancelled_refunded` | Cancelled, and the refund is provider-CONFIRMED (app only) | no | **no** | no |
| `cancelled_refund_failed` | Cancelled, and the refund could not complete (app only) | no | **no** | no |

`confirmed_by_branch` requires `lazywait_sync_state = 'synced'` **and**
`lazywait_pos_ref_is_usable(lazywait_ref)`. A `'synced'` row without a usable
reference is an inconsistent DB state and is presented as `verifying_with_branch`
— never as confirmed.

### What "Branch number?" in that column means

It is **whether the number card is shown**, not whether a number is known.

**And the card appears only once there IS a number (owner, 2026-11-18,
repeated).** A customer is never shown the "not issued yet" placeholder
(«لم يصدر بعد» / «سيظهر هنا فور إصداره من الفرع»). It appeared at the top of the
receipt for every card order while the order was being sent to the branch,
which is the first thing the customer saw after paying. Until the number
arrives, the state pill and its sentence say what is happening. The placeholder
strings are deleted, and `branchNumberCard.test.ts` fails if the card renders
without a number, or if either phrase reappears anywhere in the app's source.
The `yes` rows below therefore mean "show the number **when it arrives**".

**Nor is the customer told the order is being SENT (owner, 2026-11-18,
repeated, on build 30).** `sending_to_branch` used to read «جارٍ الإرسال إلى
الفرع…» / "Sending to the branch…", with a sentence about the order being sent
now. It now reads **"Order received" / «تم استلام الطلب»** with **"We will let
you know as soon as your order is confirmed." / «سنُعلمك فور تأكيد طلبك.»**,
in an informational tone with a clock icon and no success check. The
POS-outcome push is what then tells them. The `oc_sending` strings are deleted,
and `branchNumberCard.test.ts` fails if that wording reappears anywhere in the
app's source. Measured on build 30 (SM-2026-000102), this state now lasts
about 6 s: the POS had the order 6 s after the receipt opened. The error states
(`verifying_with_branch`, the not-sent and failed ones) still say what
happened, because the customer must not resend while it is uncertain.
On the receipt itself this state is now covered by the waiting window below;
"Order received" remains what the My Orders list shows for it.

**My Orders tabs and status labels (owner, 2026-12-28).** The tabs are All, Active,
Completed and Cancelled. `delivered` ends a pickup as well as a delivery, so its tab and
its pill say "Completed" / «مكتمل» for both; until then a collected order read "Delivered".
`received` means we have the order, so its pill says "We have your order" / «استلمنا طلبك»:
«تم الاستلام» read as if the customer had already collected it. Everything that is neither
`delivered` nor `cancelled` is Active. What completes a paid order by itself is
`LAZYWAIT.md`, *Completing a paid order*.

**And the customer waits in a WAITING WINDOW until the number exists (owner,
2026-11-18, on build 31).** The owner's instruction: "It should show a window
asking the customer to not close the app, and an interactive counter or loader,
and as soon as we receive the order number from Lazywait show the order page".
So while the order is `sending_to_branch`, the receipt route shows
`OrderWaitingView` (`features/orders/view/OrderWaitingView.tsx`) instead of the
page:

- the brand mark, large, hopping on a disc inside a turning ring while six foods
  of the menu circle it (`WaitingMascot`; owner, 2026-12-28: "the logo is too
  small / make a motion graphic here"). With Reduce Motion on it is the same
  picture, still;
- a live **seconds counter** on the foot of the ring;
- for a paid card order a green **"Payment received" / «تم استلام الدفع»** pill;
  not for a free order, which is marked paid although nobody paid (since 2026-12-28,
  in the next app build);
- **"Confirming your order…" / «جارٍ تأكيد طلبك…»** and **"Please keep the app
  open. Your order number will appear here in a few seconds." / «فضلاً لا تُغلق
  التطبيق. سيظهر رقم طلبك هنا خلال ثوانٍ.»**

The order page replaces the window the moment the state leaves
`sending_to_branch`, which on an active POS channel means the number has
arrived (measured: about 6 s after the order is created). The page is **never**
shown without the number while the order is in flight. This supersedes the
#499 behaviour, a loading skeleton that fell back to the page after 20 s: that
fallback is what the owner saw on build 31 and rejected.

**If the branch is slow** (`WAITING_SLOW_AFTER_MS`, 30 s,
`features/orders/receiptGate.ts`), the window stays but changes: the ring,
the foods, the motion and the counter go, the copy becomes **"This is taking longer than usual" / «يستغرق
الأمر أطول من المعتاد»** with "Your order is safe…", it stops asking the
customer to keep the app open, and a **My Orders** button appears. A customer is
therefore never held on a counter with no way forward. Error states
(`verifying_with_branch`, not-sent, failed) are not in flight, so they show the
page at once, as before.

**Why build 31 never showed the number: the receipt did not re-check.** The
focus effect that polls the order returned early when the order was not loaded
yet, and its dependencies never restarted it. After a card payment the receipt
opens before the order is in memory, so the poll never ran: SM-2026-000103 had
its POS number 5.5 s after it was created and the screen sat on "Order
received" until the customer left. The poll now lives in `startReceiptPolling`
(`features/orders/ordersRefresh.ts`): it waits for the order to load
(`RECEIPT_AWAIT_LOAD_MS`, 400 ms, no network), then re-reads every 2 s while
the number is awaited and relaxes to 25 s after 90 s. It never refreshes a
terminal order and stops when the screen loses focus. `ordersRefresh.test.ts`
and `receiptGate.test.ts` pin the polling, the gate, the wiring and the copy
in both languages.

The three `yes` rows are the states on an ACTIVE POS channel: the number is
either already issued (`confirmed_by_branch`) or still expected
(`sending_to_branch`, `verifying_with_branch`), so the card's "it will appear
here as soon as the branch issues it" is a true statement.

Every other row is `no`, and the two `accepted_no_pos_channel*` rows are the
reason the flag exists. That channel has no POS step at all, so no branch will
ever issue a number for it — promising one is a claim the customer can only sit
and wait on. Delivery is exactly that case today (see §7), which is how a real
delivery customer came to be shown **"لم يصدر بعد"** above **"سيظهر هنا فور
إصداره من الفرع"** for an order no branch would ever see.

This was a live bug until it was fixed: `showBranchNumber` had **no consumer**.
`ConfirmationHero` rendered the card unconditionally and never read the flag,
while a unit test asserted the flag's values over every state — so the suite
stayed green over a field nothing used. The card is now gated on it, and the
test asserts the gate rather than the constant.

**`confirmed_by_branch` is the ONLY state that renders the green success check.**
The two no-POS-channel states are deliberately neutral (informational tone, clock
icon): they acknowledge that we have the order and, when true, that payment
settled — but they never imply the branch accepted or is preparing it, because no
branch has seen it. A unit test asserts this over every state.

Customer copy for the no-POS-channel states:

| | English | Arabic |
|---|---|---|
| `accepted_no_pos_channel` (paid) | **Payment received** / Your order is being processed through the delivery channel. | **تم استلام الدفع** / طلبك قيد المعالجة عبر قناة التوصيل. |
| `accepted_no_pos_channel_unpaid` (cash) | **Order received** / Your order is being processed through the delivery channel. | **تم استلام الطلب** / طلبك قيد المعالجة عبر قناة التوصيل. |

The split exists because cash-on-delivery orders also land here; telling an unpaid
customer "Payment received" would be false.

### A cancelled order (gap PG-03, branch `fix/cancelled-orders-guard-20261114`)

Until this change the state ignored `orders.status`. A paid order that never
reached the branch, cancelled by staff and refunded by hand, still showed
**Resend order**, and pressing it printed a ticket for food nobody wanted.

Now the app shows a cancelled order as `order_cancelled`: the title **Order
cancelled**, the body *Your order was cancelled. Contact support if this is
unexpected.*, no Resend, no branch-number card and no refund promise. The words
are the live "cancelled" push's own (`push-dispatch` `STATUS_COPY`), and
`cancelledOrderWiring.test.ts` keeps the two identical.

| | English | Arabic |
|---|---|---|
| title | Order cancelled | تم إلغاء الطلب |
| body | Your order was cancelled. Contact support if this is unexpected. | تم إلغاء طلبك. تواصل مع الدعم إذا كان ذلك غير متوقع. |

**One exception: a refund that already exists stays the story.** If the order
has a refund (`refund_state` pending, processing, refunded or failed), the
refund is shown, because it says what is happening to the money.
**Corrected 2026-11-26:** since 2026-11-19 (commit 9784043) the app does not show
the `final_failure_refund_*` states for a cancelled order. It derives three
app-only states, `cancelled_refund_pending`, `cancelled_refunded` and
`cancelled_refund_failed`, with cancelled-order copy (for example *Your order was
cancelled. Your payment is being refunded to your card automatically.*), because
the POS story no longer matters once an order is cancelled
(`orderConfirmationState` in `orderConfirmation.ts`; strings
`oc_cancelled_refund_*`). The server's resend refusal still answers from
`customer_order_state`, which takes no status and so still returns the
`final_failure_refund_*` value; the app ignores that state.

**Where it is decided.** In `orderConfirmationState`, the function the receipt
and the order card call with the whole order. `deriveCustomerOrderState` is
untouched: it mirrors `customer_order_state`, which takes no status, and
`orderConfirmationSqlParity.test.ts` still pins the two clause for clause. On
the order card the status pill already says Cancelled, so the second pill is
not drawn for this state.

**When customers see it.** On the web build `/app` as soon as the change is
merged, because every merge ships it (CLAUDE.md §13); it reads only the order's
status, so it does not wait for the migration. On phones, only in the next EAS
build (`OWNER_ACTIONS.md` §47.17). Builds already installed still show Resend
on a cancelled order, but once `20261012120000` is applied the server refuses
the resend (§5), so the button does nothing.

## 4. Order numbers

Only the branch's own order number is ever customer-visible.
`orderDisplayNumber()` returns `null` until Lazywait issues one, and the UI then
shows the confirmation state instead of a number. The internal `SM-…` number
remains the canonical id for support and the admin dashboard.

It is removed from the customer surface at **three** layers, so a UI change alone
cannot resurface it:

1. **Not fetched.** `apps/mobile/src/lib/orderSelect.ts` defines an explicit
   customer column list; `select('*')` is gone. That also stops shipping
   operational columns — notably `pos_create_attempt_token`, the Create-Order
   fencing token, which the wildcard select had been sending to every device.
2. **Not representable.** `DbCustomerOrder` and the `Order` model no longer
   declare `order_number` (or the customer-identity copies, coupon, address
   snapshot), so reading one fails to compile. `notes` is the deliberate
   exception: it was moved back out of the internal set, because it is the
   customer's own kitchen note on their own RLS-scoped order, and both types
   declare it (`orderSelect.ts`, pinned by `orderSelect.test.ts`).
3. **Not returned by any customer endpoint.** `payment-verify`, `payment-initiate`
   and `order-intake` return `orderId` and a customer-safe projection only.

`orderSelect.test.ts` asserts the select contains no internal column and that a
deliberately hostile full row still maps to an object carrying none of them.

**Corrected 2026-11-11.** `payment-initiate` no longer reads `order_number` at
all. The Moyasar invoice's `description` is the constant `'Spicy Meal order'`,
because Moyasar shows it on the hosted page, and its metadata carries only the
attempt's opaque references (`reference_transaction`, and an `ORD-…` or `CS-…`
`reference_order`). The verification binding is the payment's `invoice_id`, not
any reference.

*History:* this paragraph used to say that `payment-initiate` still used
`order_number` as the Tap charge description and as the bound
`reference.order`; §10b records how the Tap description was closed.

### When the number appears — and why it once took 45 seconds

`order-intake` kicks `lazywait-sync` **synchronously** immediately after
`place_order`, bounded by an ~11 s timeout, so the confirmation screen can show
the branch number on first paint. The once-a-minute cron is the **backstop**, not
the primary path — an order that misses the synchronous window is finished by the
worker and the screen fills in later.

**Delivery did not get that kick until 2026-08-27.** The block read
`if (order_type === 'pickup')`, which was correct only while the insert trigger
parked every delivery order at `blocked` — kicking the worker for an order it
would refuse was pointless. Once §7's prediction came true the condition was a
leftover, and delivery fell through to the cron:

| Order | Placed → branch number | Attempts |
| --- | --- | --- |
| SM-2026-000059 | 42.3 s | first try |
| SM-2026-000060 | 32.2 s | first try |
| SM-2026-000061 | 17.8 s | first try |
| SM-2026-000062 | 44.6 s | first try |

**Every one succeeded on the first attempt**, so none of that was the POS. It was
the wait for the next tick, and the 18-45 s spread is only where in the minute
each order happened to land.

### The kick is TARGETED, and it was 253 ms from failing

Closing the delivery gate fixed *which* orders got a kick. It did not fix what
the kick then did, and measuring one healthy order exposed that:

| SM-2026-000065, 8.06 s to the POS | |
| --- | --- |
| order-intake overhead + gateway | 1.04 s |
| worker boot + a duplicate `integration_settings` read | 0.24 s |
| `reap_stale_lazywait_syncs` | 0.89 s |
| claim | 0.16 s |
| three SERIAL reads (branches, order_items, profiles) | 0.69 s |
| **CRM customer search** | **3.47 s** |
| **`POST /pos/orders/create`** | **1.57 s** |

**The POS was never the problem.** The one irreducible external call is 1.6 s;
the other ~6.5 s was ours. Then `dispatchPendingPosSync` added another 3.4 s
*after* the branch number was already known — inside the invocation the
customer's checkout was still awaiting. That request took **10.747 s against an
11 s abort**: 253 ms of headroom. On SM-2026-000064 the abort appears to have
actually fired, and the order number arrived by luck.

Four changes, and the reasoning matters more than the numbers:

- **The kick names ONE order.** It used to send `{limit: 5}`, and
  `claim_lazywait_sync_batch` orders by `created_at` **ascending** while the
  worker processes serially — so the customer's brand-new order was handled
  **last** of whatever the batch claimed. Their checkout blocked while other
  people's orders were sent to the POS. `claim_lazywait_sync_one` already
  existed, unused, with a byte-identical predicate apart from the id filter.
  Draining the queue was never this function's job; the cron owns that.
- **The push drain is deferred**, not removed. It cannot change the number the
  customer is waiting on, yet it was a third of the awaited time. Delivery stays
  at-most-once because `claim_pos_sync_notification` fences the claim, and a row
  left `pending` by a teardown is taken by the next tick — delayed, never
  dropped.
- **The reaper is deferred, NOT skipped**, and that distinction is deliberate.
  Skipping saves the same 0.9 s, but `reap_stale_lazywait_syncs` has exactly one
  production caller, so the cron and this kick are also its only two reaping
  drivers — and they do not share a failure mode (the cron returns early without
  invoking anything if the vault secret `lazywait_sync_project_url` is missing;
  the kick builds its URL from `SUPABASE_URL`). Deleting the redundant driver
  would let one missing secret stop all reaping, and a **cash** order stranded in
  `syncing` with no ref is invisible to the watchdog too, since R1 and R7 both
  require `payment_status = 'paid'`. *(Written 2026-08-27. Superseded: rules R12
  and R13, added by `20260831120000_watchdog_cash_order_coverage` and applied
  2026-09-01, cover an unpaid order stranded in `syncing`, `blocked` or
  `dead_letter`.)*
- **The CRM lookup is capped at 1.5 s on the kick path** *(superseded: on the
  targeted path `lazywait-sync` no longer awaits it inline: it is queued in
  `crmBackfills` and run in the deferred drain after the push; see below. Superseded again 2026-12-27: inline, at most 4 s)* and keeps its 8 s on the cron path. It returned nothing on both measured orders, and it cannot do
  otherwise yet: `profiles.lazywait_customer_id` has never been populated for
  anybody. It also sits *before* `begin_lazywait_create_attempt`, so every
  millisecond it burns is deadline budget spent before that gate re-checks
  `pos_sync_deadline_at` — capping it is safety-positive, not merely faster.

The three per-order reads now issue concurrently. `SYNC_TIMEOUT_MS` stays at
11 s deliberately: it is a **ceiling**, not a target, and with the awaited work
now bounded at roughly 4-5 s the point is that it should never be reached.

**An unclaimed win worth stating:** an ONLINE order sits at `awaiting_payment`
and cannot be sent at all, yet its checkout previously blocked for up to the full
11 s while the worker reaped and drained up to five *other* customers' orders.
Targeting ends that too.

### The bottleneck moved to Lazywait, and the timeout moved with it

Two more orders settled it. Once the CRM lookup came off the awaited path as
well, **everything we do collapsed to about 1.2 s** — measured on
SM-2026-000068: worker boot and configuration 1.08 s, the claim and all three
catalog reads within 2 ms of each other, and **68 ms** between the reads and the
pre-send gate, where a 3.47 s CRM search used to sit.

What is left is Lazywait's own Create Order call, and it is erratic:

| Order | Create Order call | Lines |
| --- | --- | --- |
| SM-2026-000065 | 1.57 s | 1 |
| SM-2026-000066 | 1.62 s | 2 |
| SM-2026-000067 | 2.40 s | 2 |
| SM-2026-000068 | **8.02 s** | 1 |

The slowest was the **smallest** order, so it is not payload size. On -000068
that call was **82%** of the entire wait.

`SYNC_TIMEOUT_MS` was therefore cut from **11 s to 5 s** on 2026-08-27. It covers
our ~1.5 s plus a POS call of ~3.5 s — comfortably above the three normal
observations — and bails fast on the pathological one instead of holding a
customer on a spinner for eleven seconds and *still* failing to show a number.

**Timing out is not a failure.** The abort only stops `order-intake` waiting; the
worker keeps running and finishes the sync. That is observed, not assumed — on
SM-2026-000064 the abort fired and the order got its branch number anyway. The
customer sees the "number pending" state and the number arrives once the POS
confirms, from a push that only ever says "confirmed" when the POS really has the
order.

So the intended trade is: on a slow POS the number arrives shortly after first
paint instead of on it, and in exchange nobody waits 11 s for it.

### The cut was reverted on 2026-08-28, because it shipped without its client half

**This section originally called the cut safe. It was not — not as shipped.** The
server change was deployed as `order-intake` v7 while both client changes that
make it safe were still sitting in a branch, and one of them had not been written
at all. The next real order paid for it.

SM-2026-000070 was **completely healthy**: `synced`, ticket **#2**, in **7.30 s**,
`sync_attempt_count 0`, `first_pos_sync_failure_at` NULL,
`pos_confirmation_reason` NULL. The database never held `confirmation_required`
for it. Its customer was nonetheless shown **"تعذر التحقق مما إذا كان الفرع قد
استلم هذا الطلب"** — *we could not verify whether the branch received this order*
— while simultaneously receiving a `pos_confirmed` push. Two contradictory
answers about an order that worked perfectly.

The mechanism is an ordering bug in `deriveCustomerOrderState` that the 11 s
ceiling had been hiding. `pos_create_attempted_at` is written by
`begin_lazywait_create_attempt` **immediately before the POST leaves**, so an
in-flight order always carries the marker. The derivation tested that marker
*before* it tested `syncing`, so any order checkout returned on mid-send rendered
the ambiguous-failure copy. At 11 s a 7.30 s order had already reached `synced`
before checkout returned, so the screen showed `#2` and nobody ever saw the
branch. At 5 s it became the **default** for every order slower than five
seconds.

Two things follow, and both are now done:

- **`deriveCustomerOrderState` tests `syncing` before the marker** (fixed
  2026-08-28). `ref != null` deliberately stays ahead of it — a syncing row that
  already holds a ref really is ambiguous — and a marker that *outlived* its send
  (`pending`/`failed`/`dead_letter`) still reads as ambiguous. Only the actively
  in-flight case moved. `sending_to_branch` and `verifying_with_branch` are both
  `canResend: false` with `showBranchNumber: true`, so the never-resend guarantee
  is untouched; the tone changes from `warning` to `info`.
- **`SYNC_TIMEOUT_MS` is back at 11 s**, and stays there until a shipped app build
  carries both that fix and `nextReceiptPollMs` below. The revert needs no build,
  restores the behaviour SM-2026-000070 would have had, and is the only half of
  this that reaches a customer today.

The 5 s cut is still the right end state — the measurements above stand and
Lazywait's call is the real bottleneck. It should be re-applied as its own change
**after** a build ships the client half, not before. There is a tripwire on the
constant in `supabase/functions/_shared/orderIntakeSyncWiring.test.ts`.

### The SQL authority had the same bug, and nothing was comparing the two

`public.customer_order_state` is the documented server authority; the TypeScript
`deriveCustomerOrderState` is its mirror. PR #286 fixed only the mirror, which a
review bot flagged. The SQL really did carry the same marker-before-`syncing`
ordering — confirmed by reading the **deployed** function body rather than the
repository file (`marker_evaluated_first = true`).

**It reached no customer screen**, and it is worth being precise about why,
because the reason is not the one that first suggests itself. Three barriers
stand, not one: the customer read contract grants raw columns and never a state
string; `ConfirmationHero` and `OrderCard` both derive locally from those
columns; and `ReceiptScreen.tsx` **ignores the RPC's returned state** — *"the RPC's own
outcome is advisory, the row is the truth"* (corrected 2026-11-26: it did
discard the response entirely when this was written; since gap PG-03 it reads
`reason` to show the cancelled-order message and nothing else).

Producing the wrong value at all takes a race: `request_customer_pos_resend` has
to be called while the row is `syncing` with the marker set, which in the normal
flow means a Resend button rendered from a snapshot that has since gone stale.
So the exposure was narrow. What makes it worth fixing anyway is that the
outermost barrier is an accident `api.ts` documented the *opposite* of ("the UI
renders from `state` alone"), so the next person to follow that written contract
removes it. That comment is now corrected.

**Resend safety was never at risk**, and that is structural rather than lucky:
`request_customer_pos_resend` branches on `customer_manual_pos_resend_eligibility`,
a separate predicate over raw columns, and calls `customer_order_state` only
*after* the accept/refuse decision, to fill an advisory field. Reordering the
state function cannot turn a refused resend into an accepted one.
**`customer_manual_pos_resend_eligibility` must NOT receive the same reorder** —
its marker-first ordering is correct there, since an in-flight order must never
be resent when Create Order has no idempotency key.

#### The deeper finding: parity was never enforced, and had already drifted

The migration's own header claimed *"both sides are unit-tested against the same
case table so they cannot drift"*. There was no shared case table — two
hand-maintained lists in different CI jobs — and they had **already** drifted:
for `failed` with a future `sync_next_attempt_at` the SQL said
`sending_to_branch` (a leftover auto-retry arm) while the TypeScript said
`branch_failed_retry_available`. Both suites green — for **15 days**, from
`f7515e5` on 2026-08-13, which introduced the manual-resend-only migration and
the TypeScript change in the *same commit* while leaving this SQL clause behind.
The TypeScript was right: that policy removed automatic retries.

Worse, the SQL half could not have caught it. `sql-suites.yml` deliberately has
no workflow-level `paths:` filter — so the gate always reports and is safe to
require — but its `changes` job computes `relevant` from a path regex covering
`supabase/(migrations|tests)/`, `supabase/seed.sql` and `.github/sql-ci/`, and the
`suites` job is gated `if: needs.changes.outputs.relevant == 'true'`. A
**TypeScript-only diff — precisely the shape that causes this drift — therefore
runs the workflow, reports green, and executes no SQL assertions at all.** Adding
a case to the SQL suite would not have gone red on PR #286.

So parity is now enforced from the side that always runs:
`apps/mobile/src/features/orders/orderConfirmationSqlParity.test.ts` resolves the
latest migration defining the function, strips its comments, and pins the
**complete ordered clause sequence** of both `customer_order_state` and
`customer_manual_pos_resend_eligibility`, plus the readable order relations, the
absence of any `p_next_attempt_at` arm, and the matching inputs against the real
TypeScript implementation. It also ties the SQL `customer_pos_resend_limit()`
literal to `CUSTOMER_RESEND_LIMIT`, which nothing previously connected.

**Sampling was not enough, and that was proven rather than argued.** An earlier
version pinned four representative clauses; three mutations walked straight
through it — a clause inserted *above* all four preserves their relative order
(reintroducing the SM-2026-000070 screen for any resent order), flipping the
resend budget's `<` to `<=`, and swapping the eligibility predicate's
`then 'not_failed'` to `then 'eligible'`, which would make an in-flight order
resendable and duplicate a live kitchen ticket. Pinning the whole sequence closes
all three: any insertion, deletion, reorder, predicate edit or result change is
red and must be re-approved deliberately.

The mutation matrix it is held to:

| Mutation | Expected | Result |
| --- | --- | --- |
| Marker moved back ahead of in-flight | red | ✅ |
| Auto-retry arm restored | red | ✅ |
| Clause inserted above the sampled needles | red | ✅ |
| Resend budget `<` → `<=` | red | ✅ |
| Future migration reintroducing the bug, uppercase + wrapped | red | ✅ |
| Eligibility marker arm commented out | red | ✅ |
| Eligibility result swapped to `'eligible'` | red | ✅ |
| SQL resend limit changed to 5 | red | ✅ |
| Nested block comment hiding a clause | red | ✅ |
| Pure reformat / wrapped clause | **green** | ✅ |

The last row matters as much as the others: a tripwire that cries wolf on a
formatter gets disabled.

`20260828090000_customer_order_state_inflight.sql` carries both corrections and
was **applied to Production on 2026-08-28 at 18:22:28 UTC** on explicit owner
approval (live version `20260828182228`; ledger row 75 in `docs/MIGRATIONS.md`).
SQL and TypeScript now agree.

Verified behaviourally rather than by reading the body — the five cases were
executed against the live function:

| Input | Before | After | TypeScript |
| --- | --- | --- | --- |
| `syncing` + marker | `verifying_with_branch` | **`sending_to_branch`** | `sending_to_branch` |
| `failed` + future `sync_next_attempt_at` | `sending_to_branch` | **`branch_failed_retry_available`** | `branch_failed_retry_available` |
| `syncing` + ref | `verifying_with_branch` | `verifying_with_branch` | same |
| marker outlived the send | `verifying_with_branch` | `verifying_with_branch` | same |
| `synced` + usable ref | `confirmed_by_branch` | `confirmed_by_branch` | same |

**The duplicate-ticket guard was confirmed intact**, which is the property worth
checking rather than assuming: `customer_manual_pos_resend_eligibility` hashes
unchanged and still returns `may_have_sent` for an in-flight order, and
`request_customer_pos_resend` hashes unchanged. The money path
(`place_order`, `compute_order_snapshot`) hashes identically before and after,
and no order row was touched.

One measurement error worth recording, because it is the kind that produces a
false "verified": the first probe for the removed auto-retry arm searched the
whole `pg_get_functiondef` for `p_next_attempt_at` and reported it **still
present**. That string includes the parameter list, and the parameter is retained
deliberately so `CREATE OR REPLACE` replaces the function rather than adding an
overload. Scoped to the CASE body the arm is absent, and the overload count is 1.

Note what the tripwire does and does not track: it resolves the latest migration
in the *repository*, which is the definition the repository intends. That now
matches Production, but the two are separate facts and only the first is what the
test checks.

**No staleness clock was added to the in-flight case.** A worker that dies
mid-POST leaves `syncing` for up to ten minutes before the reaper routes it to
`confirmation_required`, and during that window the screen says "sending" rather
than "verifying". That is the right trade: the customer can act on neither state,
the reaper owns the transition, and under-alarming on a rare crashed worker is
far cheaper than alarming on every normal order.

**That sentence originally said "a second or two later by push", and it was
wrong** — caught in review before the cut shipped. The `pos_confirmed` push is
**data-free** and `NotificationTapBridge` only navigates when the notification is
**tapped**, so a customer sitting on the receipt was not being refreshed by it at
all. They would have waited for the next `RECEIPT_POLL_MS` tick — **25 seconds**
— to see a number the server had held for twenty of them. Cutting the timeout
without noticing that would have made the 5-11 s band *worse* than before, which
is the exact band the cut exists to serve.

So the receipt now **polls every 2 s while the branch number is still missing**
(`nextReceiptPollMs`), falling back to the 25 s interval once it arrives, and
bounded to a 90 s window so a number that is never coming is not polled for
indefinitely. It is a self-scheduling timeout rather than `setInterval`, because
an interval cannot change its delay.

Deliberately **independent of push delivery**: a poll still works when the
customer denied notifications, when Expo is slow, and when the push is simply
never displayed. Tying the number's arrival to a notification would make it
depend on a channel that is allowed to fail.

The variance itself is a question for the vendor rather than something to
engineer around indefinitely — the evidence pack is
[`Lazywait_Create_Order_Latency_20260827.md`](integrations/Lazywait_Create_Order_Latency_20260827.md).

**Do NOT also shorten the Create Order `timeoutMs` in `lazywaitFetch`** (15 s).
That one is the boundary between proven-not-sent and may-have-been-sent: a
timeout there is classified `ambiguous` and routes to `confirmation_required`
rather than a resend, because Create Order has no idempotency key. Shortening it
would turn slow-but-successful tickets into orders a human must verify by hand.

### The real bottleneck is the region gap, measured directly 2026-08-30

The checkout wait is dominated by **cross-region round trips**, not by our SQL and
not by cold start. Both of those were measured and ruled out:

- **`place_customer_order` is 1.7 ms.** Profiled on a disposable database built
  from the full migration chain — 0.39 ms pricing, 1.29 ms writes. It stays flat
  at **51,173 orders / 154,108 order items** (1.29 ms), with 98 index scans and
  **zero sequential scans**; `order_number` comes from a sequence and the
  idempotency lookup is indexed. Production's 216 ms mean for the same call is
  therefore transport, not logic.
- **Cold start is not the *whole* cause — but it was real, and this bullet used
  to overstate its own result.** After fifteen minutes idle, `order-intake`
  answered in **828 ms**, which refuted an earlier confident inference blaming
  Deno module loading for ~2.6 s. What that test could not tell anybody is
  whether the isolate it hit was actually cold: `isolate_age_ms` did not exist
  yet. Once it did, **SM-2026-000073 (2026-08-30) caught a genuinely cold
  request** — `isolate_age_ms: 3` — and its front measured **2351 ms**
  (`execution_time_ms 11024` against the handler's own `total_ms 8673`). Both
  facts stand: the 828 ms observation was real, and so is the 2351 ms; the first
  simply did not measure what it was taken to measure.

  **This bullet used to end by concluding that boot "was therefore worth
  removing".** It was not — see the `booted` table below, which measures 23 ms
  with the npm dependency and 23 ms without. The conclusion is struck rather than
  quietly deleted, because it stood in this document contradicting its own
  retraction three sections later.

What the evidence shows: the database is in **`eu-central-1`** (Frankfurt), while
a customer in Saudi Arabia has the Edge Function executed in **`ap-south-1`**
(Mumbai) or **`eu-central-2`** (Zurich).

**Acted on 2026-11-18: the calls are now pinned to Frankfurt.** Nothing had
changed since this was measured. Over the 24 h to 2026-11-18 14:40 UTC,
`order-intake` averaged **7.9 s**, every run in Mumbai, while `lazywait-sync`
averaged 0.65 s on its in-region cron runs and 5.7 s from Mumbai. The app now
calls every function with Supabase's `forceFunctionRegion=eu-central-1` query
parameter (`apps/mobile/src/lib/functionRegion.ts`). `order-intake`'s own kick
of `lazywait-sync` carries it too (`_shared/functionRegion.ts`). The why, the
CORS reason for using the query parameter rather than the SDK's `x-region`
header, and the outage trade-off are in `PAYMENTS.md` §2. The app half ships
with the next build (and the next web deploy for `/app`); the kick half ships
with the next `order-intake` deploy.

#### The control, measured per-request on 2026-08-30

The gateway records `response.origin_time` on every REST call — how long the
database itself took, excluding the client. During SM-2026-000074 the **same
worker function on the same deployment** ran from two colos inside the same
minute, one invoked by the order kick (Mumbai, routed to the customer) and one by
the cron tick (Frankfurt, in-region). Identical queries:

| Query | from **BOM** (Mumbai) | from **FRA** (Frankfurt) | ratio |
| --- | ---: | ---: | ---: |
| `GET integration_settings` | **934 ms** | **35 ms** | 27× |
| `POST reap_stale_lazywait_syncs` | 525 ms | 30 ms | 18× |
| `GET notification_log` | 179 ms | 26 ms | 7× |

Three genuinely identical statements. A fourth near-pair — `claim_lazywait_sync_one`
165 ms from Mumbai against `claim_lazywait_sync_batch` 26 ms from Frankfurt — is
excluded from the table on purpose: they are different functions, and a table
whose point is "same statement" should not contain one that is not.

**This supersedes the p50 comparison that stood here** (556 ms across 442
in-region cron invocations against 5934 ms for a single `ap-south-1` order kick).
That compared whole invocations doing different amounts of work, with n = 1 on
one side. This compares the same statement, from the same function, in the same
minute, timed by the gateway.

#### The spread WITHIN Mumbai is unexplained — and one tempting reading of it is
#### a hypothesis, not a finding

The Mumbai calls are not uniform. From `order-intake` (all three carrying
`X-Client-Info: sma-edge-rest/1`) and from `lazywait-sync` on the same order:

| Call | origin_time |
| --- | ---: |
| `POST rpc/place_customer_order` (order-intake, concurrent with the next) | **1265 ms** |
| `GET integration_settings` (order-intake, concurrent with the above) | **919 ms** |
| `GET integration_settings` (worker, its first call) | 934 ms |
| `POST reap_stale_lazywait_syncs` | 525 ms |
| `GET branches` / `GET profiles` (issued concurrently) | 519 / 522 ms |
| `PATCH orders` | 535 ms |
| `POST claim_lazywait_sync_one` | 165 ms |
| `GET order_items` (concurrent with branches/profiles) | 168 ms |
| `POST begin_lazywait_create_attempt` | 184 ms |
| `POST record_lazywait_sync` | 196 ms |
| `GET notification_log` | 179 ms |
| `GET orders` (order-intake, its last call) | 195 ms |

**A first draft of this section read that as connection setup** — "each cold
isolate pays 0.7-1.3 s once, then ~170-200 ms per call" — and review was right to
reject it. The data does not support it:

- the calls differ in what they *do*. `place_customer_order` writes an order in a
  transaction; `notification_log` is a small select. Comparing them measures the
  queries, not the connection;
- the sequence is **not** monotonic. `claim_lazywait_sync_one` (165 ms) ran early
  and was cheap; `PATCH orders` (535 ms) ran late and was expensive. "First call
  expensive, rest cheap" is contradicted by the order's own log;
- several of the elevated calls are **concurrent** — `place`/`config` by design,
  and `branches`/`profiles`/`order_items` in one `Promise.all` — so contention or
  pool behaviour is at least as good an explanation.

**What is established** is the cross-colo difference in the table above, on
identical statements. **What is not** is how the Mumbai spread divides between
connection establishment, query cost, concurrency and pool state.

**That test has now been run**, by a throwaway Edge Function since deleted. Its
method, for anyone repeating it: issue **one byte-identical statement eight times
strictly sequentially** from a fresh isolate, reporting `isolate_age_ms`, and read
both the client-side elapsed time and the gateway's `origin_time`. Repeating the
identical statement is the whole trick — it makes query cost a constant, so it
cannot explain any difference between call 1 and call N — and sequential
execution removes the concurrency confound.

Eight runs, **64 measurements of the same statement**, from `IAD` (us-east-1)
against the database in `eu-central-1`. Client-side timings tracked `origin_time`
within ~10 ms, so essentially all of the cost is at or behind the gateway rather
than in the function's own networking.

**The result is bimodal, and sharply so:**

| Mode | n | min | median | max |
| --- | ---: | ---: | ---: | ---: |
| fast | 30 | 105 ms | **120 ms** | 143 ms |
| slow | 34 | 212 ms | **305 ms** | 509 ms |

Exactly **one** of 64 values (212 ms) falls between the two modes. This is not a
spread around a mean; it is two states, roughly 2.5× apart.

**The connection-setup reading is refuted, three ways:**

- **it is not the first call.** Per-call means across the eight runs read 299,
  213, 212, 195, 262, 236, 186, 186 — no trend, and call 5 is slower than call 4.
  Two of eight runs had a *fast* first call (137 ms, 132 ms);
- **it flips WITHIN one isolate, in both directions.** Run 4 went slow-fast-fast-fast-slow-fast-fast-fast
  (three transitions), run 6 three, run 8 two. A once-per-isolate cost cannot do
  that;
- **it is not the table.** The trailing read of a *different* table shows the same
  two modes (105-121 ms against 290-331 ms).

So the per-call cost is selected per request by something behind the gateway that
this codebase does not control. The fast mode, ~120 ms, is close to the IAD↔FRA
network round trip; the slow mode at ~2.5× is *consistent with* extra round trips
for connection establishment — but that reading is an interpretation, and the
measurement stops at "bimodal, and not explained by query, position, isolate or
table".

**What this means for optimisation work**, which is the reason to care:

- **fewer queries helps**, because there is a real per-call cost that is not
  query work. How much is **not established by this experiment** — see the
  warning below;
- **fewer isolates does not.** There is no measured per-isolate cost to amortise.
  An earlier draft of this section argued the opposite and was wrong;
- **being closer to the database helps most**, because the *fast* mode is itself a
  network round trip. In-region calls in the table above are 26-35 ms against
  120-305 ms from a distant colo, on identical statements.

> **Do not carry these constants onto the order path.** 120-305 ms is the cost of
> a *trivial `select id ... limit 1`* measured from **`IAD`**. A Saudi customer is
> served from `BOM` or `eu-central-2`, and the order path is not trivial selects —
> it is RPCs and writes (`place_customer_order` opens a transaction) whose
> database work differs. Using this range to price the pending
> `claim_lazywait_sync_one` + catalog-reads merge would present an unmeasured
> result as established, and could misprioritise it against the region move.
>
> A draft of this section did exactly that, quoting a saving of "~360-900 ms".
> Review caught it. **The saving from removing an order-path query is not
> quantified**; measuring it means running the same repeated-identical-statement
> method against the actual statements, from the colo that actually serves
> customers.

What generalises from the experiment is the **structure** — bimodal,
position-independent, not per-isolate — not the numbers.

For scale, the customer's own phone (Riyadh colo, `supabase-js/…; runtime=react-native`)
read `branches` in 109 ms and `orders` in 108 ms in the same window — **the
handset reaches Frankfurt faster than our Edge Function in Mumbai does on most of
its calls.** Whether that is the handset's open connection or something else is
the same open question.

So every PostgREST call on the order path is intercontinental, and the path makes
roughly nine of them. That much is measured.

#### What was removed, and what deliberately was not

`order-intake` now starts the provider-config read **before** `place_customer_order`
instead of after it. The read uses the service-role identity and does not depend
on the order, so the old ordering cost a full extra cross-region round trip for
no reason. `serviceTarget()` — `adminClient()` before the dependency removal
below — stays inside a `try`: it throws when the service-role env is missing, and
hoisting it bare would turn a misconfigured environment into a failed checkout —
the opposite of the rule that a POS problem can never fail the order.

Three things on that path look redundant and are **not**:

- **the worker's own `getProviderConfig`** is its authentication gate. The
  function runs with `verify_jwt = false`, so the `x-sync-secret` comparison is
  the only thing standing in front of it, and it cannot trust a secret supplied
  by the caller. It also cannot run concurrently with the claim, because that
  would let an unauthenticated caller flip orders to `syncing` before being
  rejected;
- **the `orders.update` that persists the ref before `record_lazywait_sync`** is
  crash safety. If the isolate dies between the POST and the record, the ref is
  already stored and the reaper recovers the row to `synced` instead of
  re-POSTing. Create Order has no idempotency key, so collapsing these two writes
  would risk a duplicate kitchen ticket;
- **the reaper** is already off the awaited path in targeted
  mode (deferred, not skipped — the kick is one of only two reaping drivers). The
  CRM lookup was too, until 2026-12-27: the ticket now carries the name it finds,
  so it runs beside the reads, for at most 4 s (`LAZYWAIT.md`, *CRM matching*).

The remaining lever inside our control is a migration that merges
`claim_lazywait_sync_one` with the three catalog reads into one round trip. That
is a schema change and a separate owner decision, not done here.

**The instrumentation is the point of this change as much as the saved hop.**
`order-intake` now logs one line of timings per request — numbers only, no order
contents and no customer data, with a test pinning that. Apportioning this
latency from outside produced a confident wrong answer once already; the next
order will give exact per-hop figures instead.

#### First measured order, and what it corrected

SM-2026-000072 (2026-08-28 20:26 UTC) was the first order through the
instrumentation: POS ticket **#4**, first attempt, `confirmed_by_branch`, push
correct, 5.69 s from order row to synced. Its timing line read

    config_ms 1016 · place_ms 1341 · sync_span_ms 5249 · reread_span_ms 539 · total_ms 7129

and immediately exposed a defect in the instrumentation itself. The platform
reported **execution_time_ms 9191** for the same invocation — **2062 ms that the
log could not see**, because `t0` was set *after* `await req.json()`. Everything
in front of it (gateway JWT verification, isolate boot, and the phone uploading
the request body) was invisible, and it was the largest unexplained block in
checkout.

`t0` is now the **first line** of the handler, with `entry_ms`, `parse_ms` and
`body_read_ms` decomposing what the handler can see. A positional test asserts
`t0` precedes both the Authorization check and `req.json()`.

**It still does not measure the whole invocation, and an earlier revision of this
section wrongly said it would.** Review raised that as a P1 and it was correct:
the module's three imports — one of them `npm:@supabase/supabase-js` — are
evaluated at isolate boot *before* `Deno.serve` registers the callback, and
gateway JWT verification happens before that again. So

> `execution_time_ms − total_ms` is positive **by construction**, and that
> residual **is** the front.

It is quantified by subtraction from the logs — a method, not a target. Expecting
the two numbers to converge would be expecting the wrong thing.

Two consequences worth stating precisely:

- **`body_read_ms` is a lower bound**, not the device's upload. The runtime may
  buffer part of the body before the callback runs, and anything buffered that
  early is invisible. It was briefly named `upload_span_ms`, which asserted more
  than it can measure.
- **`isolate_age_ms`** (`t0 − MODULE_LOADED_AT`, stamped at module scope) is the
  one piece of the front observable from inside: near zero means this request
  paid module evaluation, a large value means it landed on a warm isolate. A test
  pins that stamp outside the handler, because inside it would equal `t0` and
  report a constant zero while still looking like a measurement.

**The 2062 ms on SM-2026-000072 is no longer open. SM-2026-000073 answered it,
and the answer was not the one this section leaned towards.**

    isolate_age_ms 3 · entry_ms 0 · parse_ms 1 · config_ms 961 · place_ms 1393
    sync_span_ms 6589 · reread_span_ms 690 · body_read_ms 1 · total_ms 8673

against the platform's `execution_time_ms 11024`. Two readings settle it:

- **`body_read_ms: 1` refutes the body-upload hypothesis.** The body was already
  buffered before the callback fired, so the device's uplink is not in this
  number at all. It was recorded above as a hypothesis rather than a finding,
  which is the only reason retiring it costs nothing.
- **`isolate_age_ms: 3` confirms a cold boot.** The isolate was three
  milliseconds old, so this request paid module resolution and evaluation. The
  residual **2351 ms** is gateway JWT verification + isolate spawn + module
  evaluation, plus the short tail after the `total_ms` stamp (serialising the
  response and returning it) — everything the handler's own clock cannot reach,
  on both sides.

  **How that 2351 ms divides is not measured.** `npm:@supabase/supabase-js` sat
  inside the module-evaluation term and was the only module worth removing from
  it, which is why it was removed; its own share has never been separated, and
  n = 1. Saying it "was the bulk" would be an inference wearing a measurement's
  clothes — the error class this section has already had to retract twice.

The order itself was healthy throughout: POS ticket **#1**, first attempt, zero
failed attempts, `confirmed_by_branch`, 6.64 s from order row to synced.

#### The parallelisation is NOT yet shown to help

Recorded because the opposite was briefly claimed. Within the instrumented window
the overlap did happen — `config_ms` 1016 and `place_ms` 1341 share a `t0`, so
sequentially those two would have cost ~2357 ms. But the **totals** are

| Order | Version | execution_time_ms | Edge region |
| --- | --- | --- | --- |
| SM-2026-000066 | v5 | 9897 | — |
| SM-2026-000068 | v6 | 11401 | eu-central-2 |
| SM-2026-000069 | v7 | 10645 | ap-south-1 |
| SM-2026-000070 | v7 | 7926 | ap-south-1 |
| SM-2026-000071 | **v8** (sequential) | 9802 | ap-south-1 |
| SM-2026-000072 | **v9** (parallel) | 9191 | ap-south-1 |

611 ms apart, of which Lazywait's own call accounts for 258 ms, leaving roughly
**350 ms** attributable — well inside a spread that runs 7926-11401 ms, with
**n = 1 on each side**. Region is not the confound here (both ap-south-1), and
time-to-order-creation is unchanged (2837 ms versus 2680 ms), which is expected
since the config read previously ran *after* `place_customer_order` and never
delayed order creation. **No improvement is established.**

#### The npm dependency came off the boot path (2026-08-30)

`order-intake` no longer imports `npm:@supabase/supabase-js@2`. It talks to
PostgREST through [`_shared/rest.ts`](../supabase/functions/_shared/rest.ts) —
plain `fetch` over Web-standard APIs — for the three calls it actually made: the
provider-config read, `place_customer_order`, and the order re-read.

**The reason it was done is FALSE, and this section records that rather than
rewriting it.** The argument was: imports are evaluated at isolate boot, before
`Deno.serve` registers the callback, so no mark inside the handler can see them
— which made module evaluation the natural suspect for the 2351 ms front and
made the suspicion unfalsifiable from where anyone was looking.

The runtime emits its own `booted` event, and nobody had queried it. Measured
2026-08-30, after the deploy:

| Time (UTC) | Version | supabase-js | `booted` |
| --- | --- | --- | --- |
| 05:19:04 | v10 | yes | 26 ms |
| 05:33:48 | v10 — **SM-2026-000073 itself** | yes | **23 ms** |
| 06:52:50 | v11 — first boot of a brand-new deploy | **no** | **23 ms** |

Identical. Supabase bundles an Edge Function into an **eszip at deploy time**
(the `ezbr_sha256` on every deployment), so npm resolution happens then, not at
boot; at runtime the graph is already inside the bundle and loading it costs
~23 ms either way. **Module evaluation was never two seconds. The 2351 ms front
is unexplained again.**

Corroborating: a bare `OPTIONS` request to the fresh v11 deployment — the one
that carried its first boot — measured `execution_time_ms` **175 ms**, and 47 ms
on the next. A cold invocation of this function through the gateway costs
somewhere near a tenth of what the front on SM-2026-000073 was.

**What the change is still worth.** The hottest customer path no longer carries a
dependency it does not need, and the replacement has executable tests the old
path never had. Both are real. Neither is a latency improvement, and no claim
that this shrinks boot should be reintroduced.

**The rewrite changes the dependency and nothing else, deliberately.** Every
behaviour was read out of package source — `postgrest-js` and `supabase-js`
2.112.4, from the Deno cache — and replicated. Stated that way rather than as
"the packages the function was running", because `npm:@supabase/supabase-js@2` is
a floating specifier resolved at build time and this repository records nowhere
which 2.x the deployed bundle contained:

| Behaviour | Why it had to be replicated |
| --- | --- |
| `select` whitespace stripping | **Fidelity, not a 400** — and the first draft of this row said otherwise. PostgREST tolerates `select=id, status`: its parser has the space character inside the identifier charset and trims each identifier, confirmed read-only against this project's live PostgREST. Stripping is kept because it is what went on the wire before, and because an *internal* space is preserved as part of an identifier, so the tolerance only covers spaces adjacent to a delimiter. Recorded rather than quietly fixed, because a reviewer who checked the false claim could reasonably have deleted the stripping — which would then fail silently on a differently-shaped select rather than loudly on this one. |
| `maybeSingle()` collapse | It is a **client-side rule**, not an `Accept` header. Zero rows → `null`, one row → the object, more than one → PGRST116/406. Sending `vnd.pgrst.object+json` instead would turn "no such row" into an error. |
| transport failure → `error`, not a throw | `postgrest-js` swallows the rejection and returns `{ error, status: 0 }`. Checkout answers 400 with a message; rejecting instead would surface as an unhandled 500. |
| GET retry (3×, 1 s/2 s/4 s, on a network error or 503/520) | On by default in `postgrest-js`. Dropping it would be a second change riding along, and would turn a transient 503 on the re-read into `order: null` at HTTP 200 — which `placeAndSync` throws on (`'Order was not created.'`), telling a customer their order failed when it exists. POST is **not** retried: `place_customer_order` creates an order. |

One header differs on purpose: `X-Client-Info` now reads `sma-edge-rest/1`, which
identifies these requests in the platform logs and is how the change can be
confirmed on a live request rather than assumed.

**The identity split is the security property to protect.** `place_customer_order`
and the order re-read run as `callerTarget(auth)` — the customer's own JWT,
forwarded verbatim, so `auth.uid()` and RLS apply exactly as before.
`serviceTarget()` bypasses RLS and is constructed **once**, inside the existing
`try`, for the integration secret only. Passing it to either customer-facing call
would change no response shape and no test output, so
`orderIntakeSyncWiring.test.ts` pins the identity of each call site.

**Guards.** `rest.ts` is Web-standard-only and therefore *executable* under
Vitest, so `rest.test.ts` tests real behaviour — URLs, headers, the collapse
rule, error mapping, retry — rather than source shape, which is what every other
guard around this function is limited to. `restNoSupabaseJs.test.ts` walks the
import graph from `order-intake/index.ts` and fails if any file in it references
the package in code, type-only imports included; that graph is also the deploy
bundle, and the test pins it at **five** files (`order-intake/index.ts`,
`_shared/cors.ts`, `_shared/rest.ts`, `_shared/apiKeys.ts`,
`_shared/functionRegion.ts`). It was three from 2026-08-30 to 2026-11-09, four
until 2026-11-18. `_shared/apiKeys.ts` joined for the Supabase API-key
migration (`docs/SUPABASE_API_KEYS.md`) and is Web-standard-only, so the graph is
still dependency-free; `_shared/functionRegion.ts` joined on 2026-11-18 for the
region-pinned POS kick and imports nothing. **A hand deploy of `order-intake`
must send all five** — a missing file is a function that fails at boot. The
list in `restNoSupabaseJs.test.ts` ("is exactly the five files the deploy must
send") is the source of truth, not this paragraph.

**Step 9 cleanup (2026-11-18, merged only after step 8 held).** `serviceTarget()`
and `callerTarget()` read only `SUPABASE_SECRET_KEYS` / `SUPABASE_PUBLISHABLE_KEYS`
and throw `MISSING_SECRET_KEY` / `MISSING_PUBLISHABLE_KEY` otherwise. The
service target sends `apikey` alone. The checkout path is unchanged in effect:
`serviceTarget()` still sits inside the sync block's `try`, so a missing secret
key skips the config read and the instant POS kick, and never fails the order.
The kick's `apikey` is the publishable key only; without one the kick is skipped
and the once-a-minute cron picks the order up. Three of the four bundle files
change (`index.ts`, `rest.ts`, `apiKeys.ts`), so the deploy was again all four
(it is five since `functionRegion.ts` joined the same day).

**A version caveat worth stating.** `npm:@supabase/supabase-js@2` was a *floating*
specifier resolved at build time, so which 2.x the deployed function bundled is
not something this repository records. Since 2026-12-09 every other function
imports it at exactly 2.120.0 (`docs/DEPENDENCY_ADVISORIES.md` §9); `order-intake`
imports none of it. The behaviours above were read from
2.112.4 source; 2.110.0 is what `node_modules` holds, and the two issue identical
requests apart from the version string in `X-Client-Info`. One behaviour did
change inside v2 — `maybeSingle()` moved from a server-enforced `Accept` header
to the client-side collapse at **2.100.1** — and it is the collapse that is
replicated.

**Two things that transport swap deliberately did NOT fix**, both pre-existing
and both verified against the base branch rather than assumed. Folding either into
a transport swap would have been the "second change riding along" that §15 of
`CLAUDE.md` exists to prevent. **The first has since been fixed on its own — see
below. The second is still open.**

- ~~the order re-read **discards its error**, so a failed re-read returns
  `{"order": null}` at HTTP 200 and `placeAndSync` throws *"Order was not
  created."* on an order that exists~~ — **fixed 2026-08-30, see "A failed
  re-read is a reporting failure" below;**
- `ORDER_SELECT` is **six columns behind** `apps/mobile/src/lib/orderSelect.ts`
  (`is_comped`, `comp_discount_amount`, `notes`, the item-level `note`,
  `variant_name_en`, `variant_name_ar`). Harmless today because the caller keeps
  only `.id` and the receipt re-reads with the full mobile select, and nothing
  pins the two lists together. **Still open.**

### A failed re-read is a reporting failure, not an order failure

After `place_customer_order` commits, `order-intake` re-reads the row so the
response can carry the POS number the sync may just have written. That read's
error was discarded and the row returned as-is, so **a failed re-read answered
HTTP 200 with `{"order": null}`** — and `placeAndSync`
(`apps/mobile/src/services/api.ts`) throws *"Order was not created."* on exactly
that, which the app renders as **"Something went wrong."**

The order was in the database the whole time. The customer was told it had failed
and could reasonably place it again. It was survivable only because `cart.clear()`
runs *after* the await, so the cart and its idempotency key both persist and a
retry returns the same order — and only until the customer edits the cart, which
rotates the key and buys a duplicate.

**Since 2026-11-12 the key rotates on the order BODY, not on every change to the
cart** (`cartOrderSignature` in `apps/mobile/src/features/cart/cartOrderBody.ts`).
The cart now re-prices its lines from fresh menu rows (`repriceCart`), and a
re-price changes `items` without changing anything `place_order` receives, since
the client sends no price. Under the old rule a catalogue refresh landing
between a lost response and the retry would have rotated the key and placed a
second order. An edit the customer makes (quantity, note, tier, option, a line
added or removed) changes the body and still rotates it.

**The fix returns `place_customer_order`'s own projection when the re-read yields
no usable row.** The order's existence is not in doubt at that point: `orderId`
came from the RPC's return and the handler already answered 400 if it was absent.
Falling back costs the `order_items` embed and the POS fields the sync may just
have written — the 24 scalar keys are identical, in the same order — so the
receipt shows the branch number as pending and polls for it, which is the designed
behaviour for an order that has not synced yet.

This is the house pattern for a post-write read-back: `payment-webhook`,
`_shared/moyasarVerify.ts` (and `_shared/tapVerify.ts`, which #446 removed) all degrade to the write's
own return rather than reporting a failure.

#### Why it is a shape test and not `?? `

All three of those precedents use `??`, and here that would have been **worse than
the bug**. `restSelectMaybeSingle` signals failure six ways and `error` is null in
three of them:

| case | `error` | `status` | `data` |
| --- | --- | --- | --- |
| transport failure / abort | set | `0` | `null` |
| PostgREST 4xx/5xx | set | 4xx/5xx | `null` |
| multiple rows (PGRST116) | set | `406` | `null` |
| zero rows | **null** | `200` | `null` |
| 404 + empty body | **null** | `204` | `null` |
| **404 + array body** | **null** | `200` | **`[]`** |

The last is reachable *through the `order_items(...)` embed this very select
uses*, and `[]` is **truthy**. `fresh ?? order` would keep it, the client's
`!res.order` guard would pass it through, and `order.id` would be `undefined` —
sending the customer to `/receipt/undefined`.

So the predicate is `isRow(...)` in `_shared/rest.ts`: a non-null object that is
not an array. It is exported precisely so it is **executable** under Vitest —
`rest.test.ts` drives all six shapes through the real transport and asserts the
verdict, rather than asserting that the call is spelled correctly.

The timing log gains one boolean, `reread_ok`, so a silent fallback is visible in
production rather than only in a customer's confusion. It is computed into a local
first: putting `isRow(fresh)` inline would have brought the row itself into the
payload's scope, and the log's identifier allowlist exists to make that
impossible.

**No client change, deliberately.** `api.ts`'s `!res.order` guard stays as
defence, and leaving the app untouched means this reaches customers on the
**already-installed build**.

**What the transport swap does not do** — this block and the deploy record below
it belong to the dependency removal above, not to the re-read fix. It does not
remove measurable BOOT cost: see the `booted` table above, which is the third
performance claim this document has had to retract.

**The full front is a different question, and it has since been measured.** Three
cold orders, one per version, all executed from BOM:

| Order | Version | supabase-js | `execution_time_ms` | `total_ms` | residual | `booted` |
| --- | --- | --- | --- | --- | --- | --- |
| SM-2026-000073 | v10 | yes | 11024 | 8673 | **2351 ms** | 23 ms |
| SM-2026-000074 | v11 | **no** | 8704 | 7574 | **1130 ms** | 18 ms |
| SM-2026-000075 | v12 | **no** | 7973 | 6850 | **1123 ms** | 18 ms |

**Why the three are comparable — and what did *not* hold still.** All three ran
from the same edge region, and the residual is `execution_time_ms − total_ms`, so
every mark the handler's own clock covers is arithmetically *outside* it. That is
the whole control, and it needs to be, because several handler marks moved a great
deal:

| mark | v10 | v11 | v12 | spread |
| --- | --- | --- | --- | --- |
| `config_ms` | 961 | 947 | 982 | 3.7% |
| `place_ms` | 1393 | 1291 | 1305 | 7.9% |
| `sync_span_ms` | 6589 | 6073 | 5335 | 23.5% |
| `reread_span_ms` | 690 | 210 | 210 | 228.6% |
| `total_ms` | 8673 | 7574 | 6850 | 26.6% |

So **"only the residual moved" would be false.** `sync_span_ms` is Lazywait's own
Create Order, and `reread_span_ms` fell by two thirds — tracking its gateway
`origin_time` of 676 / 195 / 190 ms, so that drop is database-side, not transport.
None of it can reach the residual, which is exactly why the comparison survives
it. On the gateway side `place_customer_order` origin_time was 1361 / 1265 /
1273 ms: the database path was comparable, **not** constant. What holds without
qualification is that the two dependency-free residuals agree to within **7 ms**.

**Read it as a correlation, not a controlled result.** n = 1 with the dependency
against n = 2 without, which is the same evidence shape as the retracted v8→v9
parallelisation claim recorded above, set against an observed whole-invocation
spread of 7926-11401 ms.

**And it is still not boot.** `booted` reads 18-23 ms on all three, so whatever
costs ~1.2 s is invisible to the runtime's own boot metric. A larger eszip taking
longer to fetch and unpack *before* that timer starts would fit, and is **not
established**. Two mechanisms have already been asserted in this document and
withdrawn — module evaluation, then per-isolate connection setup. Measure before
naming a third.

This block used to say the front "has NOT been re-measured on version 11, because
that needs a real authenticated order and none has run since the deploy". That was
false on the branch it merged on: SM-2026-000074 is recorded three paragraphs
below, with its front at 1130 ms. A document contradicting itself across two
screens is precisely what §14 exists to prevent.

It does not touch round trips either; the region gap is untouched and remains the
larger term.

**Deployed 2026-08-30 as version 11** on explicit owner approval, after PR #291
merged as `23e911b`. Bundle: three files (`order-intake/index.ts`,
`_shared/cors.ts`, `_shared/rest.ts`), down from four, `verify_jwt` unchanged at
`true`, `ezbr_sha256` `e7b34beb…` → `c200588e…`. Zero orders were in flight.
Verified after: the three deployed files read back matching the merged branch,
`supabaseClient.ts` and `secrets.ts` absent from the bundle, an `OPTIONS`
preflight returning the handler's own CORS values (proof the graph loads), an
unauthenticated `GET` refused 401 by the gateway, and no other Edge Function's
version or `ezbr_sha256` changed — the payment functions included.

#### Confirmed on the first v11 order — SM-2026-000074, 2026-08-30 07:53 UTC

Healthy: delivery, cash, POS ticket **#2**, first attempt, zero failed attempts,
`confirmed_by_branch`, **5.84 s** from order row to synced with Lazywait's own
Create Order taking 3.38 s of it.

**The transport is doing the work.** Three gateway records carry
`X-Client-Info: sma-edge-rest/1`, and they are exactly the three calls this
function makes — `rpc/place_customer_order`, `integration_settings`, `orders` —
all 200. That was the outstanding confirmation.

    isolate_age_ms 4 · entry_ms 0 · parse_ms 0 · config_ms 947 · place_ms 1291
    sync_span_ms 6073 · reread_span_ms 210 · body_read_ms 0 · total_ms 7574

`booted` 18 ms, `execution_time_ms` 8704, so the front was **1130 ms** against
2351 ms on the v10 order, both cold (`isolate_age_ms` 4 and 3).

**That is not an improvement claim, and must not be turned into one.** It is
n = 1 on each side — the exact evidence shape behind the retracted v8→v9
parallelisation claim recorded above — against an observed whole-invocation
spread of 7926-11401 ms. Establishing an effect needs several cold v11 orders
compared on `execution_time_ms − total_ms`, reported with n and spread.

What the same order *does* settle is where the money goes, and it is not the
front: **~1.1 s front, ~2.2 s cross-region database, 3.4 s Lazywait, ~0.4 s
everything else.** The dependency removal was never positioned to touch the two
largest terms.

**None of this closes the region gap itself.** Frankfurt serving Dammam is the
root cause, and moving regions is a project-level decision rather than a code
change.

#### Version 12, and the first order through the re-read fix — SM-2026-000075

**Deployed 2026-08-30 as version 12** on explicit owner approval, after PR #295
merged as `bd4c196`. That is the re-read fix above; the redeploy also carried the
comment corrections that had been accumulating undeployed. The bundle is unchanged
in shape — the same three files, `verify_jwt` still `true`, `import_map` `false`,
`ezbr_sha256` `c200588e…` → `6e497cea…`. Zero orders were in flight.

Verified after the deploy: the three files read back matching the merged branch,
`SYNC_TIMEOUT_MS = 11_000` and the RPC argument mapping untouched,
`supabaseClient.ts` and `secrets.ts` absent, `booted` 18-32 ms with no module
error, and no other Edge Function's version or `ezbr_sha256` changed. Two of those
checks are worth stating in full because the obvious version of each proves
nothing:

- **The `OPTIONS` probe is the one that shows the module graph loads.** It returns
  the handler's own literal `ok` and its three `Access-Control-*` values, and
  reaching that line requires `_shared/rest.ts` to have been evaluated. An
  unauthenticated `GET` or `POST` does *not* test the code: under
  `verify_jwt: true` the gateway refuses it with `UNAUTHORIZED_NO_AUTH_HEADER`
  before the function is invoked at all, which is not this handler's 401.
- **`isRow` read back positioned *before* `RestResult`.** That ordering was
  `bd4c196`'s, and when the deploy was verified the follow-up moving it below the
  interface was still unmerged — so the check confirmed the deployed copy and the
  default branch agreed, rather than merely that some recent revision had shipped.

  **That is no longer the state, and the check cannot be repeated as written.**
  The move has since merged, so the branch has `isRow` *after* `RestResult` while
  deployed v12 still has it before. Together with the comment corrections above,
  the deployed bundle now differs from the default branch by **a moved
  declaration and a body of comments — and by nothing else**. Neither can change
  behaviour: `RestResult` is a type and erases at compile time, and `isRow` is a
  function declaration, so hoisting makes its position irrelevant to any caller.
  **No redeploy is owed for either**; the next deploy with a reason of its own
  carries both. The equivalent check on a future deploy has to be a full readback
  against the merged branch, not this one-line ordering tell.

  *Superseded 2026-11-18: `order-intake` is now **v16**, deployed from the
  default branch at `5c78d17` for the API-key switch-over. The full readback
  this paragraph asks for was done: every file was read back and compared
  byte-identical, and `verify_jwt` is still `true` (`docs/SUPABASE_API_KEYS.md`
  §3 "Progress").*

**SM-2026-000075 — the fallback shipped without disturbing the happy path.**

    isolate_age_ms 4 · entry_ms 0 · parse_ms 1 · config_ms 982 · place_ms 1305
    sync_span_ms 5335 · reread_span_ms 210 · body_read_ms 1 · reread_ok true
    total_ms 6850

`reread_ok: true` — the new key is live and the fallback did **not** fire, which
is what a healthy order has to show, since this change only alters the failure
path. The order: delivery, cash, POS ticket **#3**, first attempt, zero failed
attempts, **5.46 s** from order row to synced, no `sync_blocked_reason`, no
`sync_last_error`. Its three gateway records again carry
`X-Client-Info: sma-edge-rest/1`.

Its residual of **1123 ms** is the second dependency-free row in the front table
above.

### The push must follow the send, not precede it

> **Superseded 2026-08-27, kept as history.** `order-intake` no longer sends
> any push, so there is no ordering to pin; see the next section.
> `orderIntakeSyncWiring.test.ts` now asserts that it "sends NO push of its own".

The "order received" push fires **after** the sync block, and that ordering is
load-bearing rather than incidental. For pickup it therefore followed a real
attempt. For delivery the block was skipped entirely, so the customer was told
*"we sent it to the kitchen"* before anything had been sent anywhere — a claim
about the branch made before the branch had heard of the order.

`orderIntakeSyncWiring.test.ts` now pins the ordering positionally in the source,
because no runtime test can: the handler itself uses `Deno.serve`, so Vitest
cannot execute it and `deno check` only typechecks. Its PostgREST transport
(`_shared/rest.ts`) *is* executable and is tested as such — the limit is the
handler, not everything it touches.

### The POS outcome owns the customer's first message

**`order-intake` no longer sends any push.** It used to fire
`order_status/received` unconditionally — *"we received your order and sent it to
the kitchen"* — which is a claim about the **branch**, made whether or not the
branch had heard of the order.

The POS outcome now owns that message, because only the POS outcome knows the
truth:

| Outcome | Event | What the customer is told |
| --- | --- | --- |
| reached the branch | `pos_confirmed` | "confirmed by the restaurant" |
| retryable failure | `pos_retrying` is written, then **rewritten to `pos_failed`** (`20260813143000`, because the order is `failed` with no next attempt: there is no automatic retry) | what the customer actually receives is "we could not send it" and a resend button. The "confirming it with the restaurant, no need to place it again" copy exists but is not reached in this case |
| ambiguous | `pos_confirmation_required` | "we are verifying" |
| terminal failure | `pos_failed` | "we could not send it" |

`pos_confirmed` now fires on **every** success. It used to be gated behind a
prior failure, which is why **not one `pos_sync` row had ever been written** — and
why the next problem went unnoticed for so long.

### The wording matters as much as the timing

`pos_retrying` and `pos_confirmation_required` used to end **"Please do not place
another order." / "فضلاً لا تنشئ طلبًا جديدًا."** The intent was *do not
duplicate this order while we sort it out.* What it actually reads as — and the
owner read it exactly this way, in Arabic — is **"do not order from us again"**.

Saying that at the precise moment something has gone wrong is the worst available
time to sound like a rejection. Both messages now say *"no need to place it
again"* and pair it with what is being done about it, so the same instruction
lands as reassurance rather than a ban. Keep that shape: this copy is read by
someone who is already worried.

### The gap this uncovered: nothing was sending them

`record_lazywait_sync` and `reap_stale_lazywait_syncs` enqueued deduplicated
`kind='pos_sync'` rows, and `push-dispatch` has a complete `pos_sync` action to
render and send one. **Nothing connected the two** — no cron, no trigger on
`notification_log` (only a status normaliser and an `updated_at` setter), and no
caller anywhere. Those rows would have sat `pending` for ever.

It had never shown because no sync had ever failed *and* `pos_confirmed` was
gated behind a failure, so the queue had never held a single row. The first real
POS failure would have been met with silence — precisely when a customer most
needs to hear that we are on it and they need not re-order.

`lazywait-sync` now drains that queue (`dispatchPendingPosSync`, bounded at
`POS_NOTIFY_DRAIN_LIMIT`) at the end of every run. It is the right home: it
already runs every minute, it produces most of these events, and `order-intake`
already invokes it synchronously at checkout — so on the happy path the
confirmation push rides the very invocation that created it, a second or two
after the customer pressed the button, rather than waiting for a tick.

The drain is a pure **consumer** and never invents an event. `push-dispatch`
re-validates each one against the order's current state
(`pos_sync_status_matches`, marking a stale event `superseded` rather than
sending it) and its fenced claim keeps delivery at-most-once, so a slow or
duplicated drain can neither double-send nor send something no longer true.

## 5. Customer resend — proven-not-sent only

**Lazywait's Create Order endpoint has no idempotency key.** The existing
confirmation lifecycle (`20260721120000`) is built entirely around that fact: any
ambiguous outcome (timeout, 2xx-without-ref, 5xx) may already have produced a
restaurant ticket, so it is routed to `confirmation_required` and never resent.

The customer resend therefore fires **only** from proven-not-sent state:

- no stored `lazywait_ref` (any non-null marker, even blank, blocks it), and
- no `pos_create_attempted_at` phase marker, and
- a terminal `failed`/`dead_letter`/`blocked` state (there is no queued automatic retry: the database clears `sync_next_attempt_at` for all three).

Ambiguous orders show *"We are checking with the branch whether your order went
through"* with **no** retry button, and remain in the admin
`list_pos_confirmation_required` feed for human verification. This is the only
reading under which "retries never create duplicate Lazywait orders" is true
without a provider idempotency key.

The feed's RPC is `is_admin()`-gated, so the Live Orders card
(`OrdersRequiringVerificationCard`) is only read for the administrator role: for
an accountant, call-centre or branch-staff console it sends no request and shows
a one-line "visible to administrators only" notice. It used to call the refused
RPC every 60 seconds and hide itself on the failure.

Three manual attempts are allowed. The count lives in
`orders.pos_customer_retry_count` and is incremented only by the server. The RPC
returns `{ outcome, state }` and nothing else — **no counter, no limit** — so
the budget is not disclosed in any client-visible payload. One refusal adds a
reason, below, and it discloses only what the customer can already see.

**A cancelled order is never resent** (`20261012120000`, gap PG-03, written
2026-11-14; applied the same day, ledger row 117). The check sits after the order lock and the
ownership test and before the eligibility predicate, so no other state can let
a cancelled order through, and a customer who does not own the order still gets
"not found" and writes no log row. The file's own check and suite case 15 pin
that order. The answer is `{outcome: 'unavailable', reason:
'order_cancelled', message, state}`: the English message is *This order was
cancelled, so it was not sent to the branch.*, `state` is `order_cancelled`
(or the refund state when a refund exists), and the refusal is logged as
`resend_rejected_order_cancelled`. Nothing about the order moves and no resend
is spent. If Resend is pressed on a receipt loaded before the cancellation, the
new build re-reads the order, and the receipt then shows it as cancelled with
no Resend button: that state is what the customer sees. The refusal's own line,
`oc_resend_cancelled` («تم إلغاء هذا الطلب، لذلك لم يُرسل إلى الفرع.»), stays
on screen only when that re-read fails and the old receipt is left up, because
it is drawn beside the Resend button. Older builds ignore the answer and
re-read, so the button does nothing.

**The ownership test is NULL-safe since the same file.** An order whose
customer deleted their account has `customer_id = NULL` (ON DELETE SET NULL),
and `customer_id <> auth.uid()` is then NULL rather than true, so any signed-in
caller who held the order's id passed it. It is now `is distinct from`, and
such an order is "not found" to everyone.

Each accepted resend extends `pos_sync_deadline_at`. Without that the row would
be re-queued but then refused by the deadline-bounded claim RPCs, reporting a
success the worker never acts on — the exact false-success bug that
`20260721120000` was written to eliminate.

## 6. Refunds

Enrollment is automatic, path-independent and decided in Postgres by
`order_refund_due()`, which requires **all** of:

- `refund_state = 'none'`: the order is not already refunding
- `payment_status = 'paid'` and `total > 0`
- the order participates in the POS confirmation gate
- `lazywait_ref IS NULL` — no stored reference of any kind
- `pos_create_attempted_at IS NULL` — proven never sent
- `lazywait_sync_state IN ('dead_letter','blocked')`
- `pos_customer_retry_count >= 3`

Ambiguous orders fail the third and fourth clauses, so **an order Lazywait may
have accepted is never auto-refunded**. Cash orders fail the first, so a
non-prepaid final failure shows the same apology with no refund language.

**A cancelled order is never enrolled by this rule** (`20261012120000`,
written 2026-11-14, applied 2026-11-14). The trigger that enrols refunds,
`set_order_refund_enrollment`, checks `status <> 'cancelled'` before it asks
`order_refund_due()`, which is unchanged and takes no status. The reason then: a
cancelled paid order was refunded by hand in Moyasar's dashboard, so an
automatic refund after three failed resends would have been a second one. A
refund enrolled before the order was cancelled is not stopped: it is already a
refund in progress, and the customer is shown it.

**AMENDED: a cancelled paid card order is enrolled at its cancellation**
(`20261018120000_refund_cancelled_paid_orders`, written 2026-11-19; applied,
live `20261119051739`, found by a live read on 2026-11-22; `MIGRATIONS.md` §70). The owner's decision of 2026-11-19, "do the auto
refund" (gap PG-13), retires the hand procedure. Once the file is applied the
same trigger has a second branch, which enrols a refund when an UPDATE makes an
order cancelled and paid (the old row was not both), and the order is
`payment_method = 'online'`, `total > 0`, `refund_state = 'none'`, with a
`payment_records` row in status `paid`. The ledger row carries reason
`order_cancelled` and the captured payment's full amount. An INSERT of an order
already cancelled, and any later write to an order already cancelled and paid,
enrol nothing, so nothing cancelled before the apply is enrolled. The rule above
still never fires for a cancelled order, so a cancelled order gets one refund at
most: an order already refunding when it is cancelled keeps that refund and its
reason.

A BEFORE trigger stamps `refund_state = 'pending'` atomically with whatever drove
the order terminal; an AFTER trigger opens one `order_refunds` ledger row with a
deterministic per-order idempotency key. A partial unique index permits at most
one `pending|processing|succeeded` refund per order, so a customer can never be
refunded twice.

`supabase/functions/payment-refund` drains the queue:

1. `claim_order_refund()` leases one refund (`FOR UPDATE SKIP LOCKED`) and moves
   the order to `refund_state = 'processing'` in the same transaction. Until
   2026-11-17 it took the oldest pending refund. `20261013120000` (written
   2026-11-14, applied 2026-11-17, with `payment-refund` v5 deployed after it)
   makes it take the least recently touched
   one and skip the ids the run has already claimed, so a released refund goes
   to the back of the queue and is tried at most once per run
   ([`PAYMENTS.md`](PAYMENTS.md) §6).
2. The Moyasar refund request is sent: `POST /v1/payments/{payment id}/refund`
   with the amount in halalas. Moyasar documents no refund idempotency key, so
   any re-attempt first reads the payment (`status`, `refunded`, `refunded_at`)
   and posts only if nothing was refunded. *(Until 2026-11-11 this step was
   Tap's refund request, carrying our idempotency key as the merchant
   reference.)*
3. `classifyMoyasarRefundResponse()` returns **three** outcomes, never two:
   - `succeeded` — Moyasar's response carries a terminal refunded status
   - `failed` — a definitive rejection, or a 4xx other than 429 and other than
     an Allowed-IPs 401
   - `pending` — anything else: an undocumented status, 429, 5xx, timeout,
     network error, and a 401
     from Moyasar's Allowed IPs list (`moyasar_ip_not_allowed`). Since
     `20261016120000` (applied 2026-11-18) a released refund backs off and is
     written `failed` at the tenth attempt (`PAYMENTS.md` §6)
   A refund whose timestamp is set but whose amount does not reconcile is parked
   `failed` with `refund_ambiguous_needs_review`.
4. `finalize_order_refund()` is token-fenced. A `pending` outcome **releases** the
   lease for a later attempt rather than resolving it.

`Refunded` is shown only on a provider-confirmed `succeeded`. `Refund pending`
covers `pending`/`processing`. A `failed` refund surfaces in
`list_failed_order_refunds()` for manual review, with the charge reference
reduced to an md5 fingerprint and no provider payload stored anywhere. No
screen calls that function. Since `20261013120000` was applied (2026-11-17), a failed refund
also raises the critical watchdog rule R14 and is listed on the admin-only Live
Orders card "Refunds and payments needing attention" ([`PAYMENTS.md`](PAYMENTS.md) §6).

**What this does not cover.** A **duplicate** payment (§6a) is not refunded
automatically: the owner decided on 2026-11-17 that duplicates are refunded by
hand. It is recorded in [`PAYMENTS.md`](PAYMENTS.md) §6 and §10. So is an order
cancelled **before** `20261018120000` was applied, which was never enrolled
(there is no backfill).

> **Superseded 2026-11-26.** This paragraph was written on 2026-11-12 and said
> that a paid online order the branch accepted and staff then cancelled was not
> enrolled, and that refunding it was a manual refund in Moyasar's dashboard.
> That ended with the AMENDED paragraph above: `20261018120000` is applied (live
> `20261119051739`) and the refund job was read active on 2026-11-24 (§8), so a
> cancelled paid card order is refunded automatically and **staff do not refund
> it by hand as well**. Whether a hand refund beside the worker's would pay the
> customer twice is unproven, and the worker's outcome depends on the attempt:
> the rule and the two outcomes are in [`PAYMENTS.md`](PAYMENTS.md) §6.

## 6a. The online-payment path (Moyasar, 2026-11-11)

This is what the app does when the customer chooses online payment. The server
side, the owner steps and the go-live checks are in [`PAYMENTS.md`](PAYMENTS.md).
None of this reaches a customer until the payment functions are deployed and the
next EAS build ships; on 2026-11-11 online payment was off.

**The order is created after the payment, never before.** The app opens a
checkout session, saves its id on the phone, and calls `payment-initiate`. The
customer pays on Moyasar's hosted invoice. `payment-verify` (or the webhook)
fetches the payment from Moyasar and, only on a clean success, creates the paid
order with `finalize_checkout_session`. The order then enters the POS
confirmation lifecycle described above, like any paid order.

**One transport: the in-app WebView.** The hosted page always opens in the
app's payment WebView (`/payment/checkout`), whatever mode the server reports.
The system auth browser path, `paymentFlow.ts` and `expo-web-browser` were
removed. The WebView is where the app sees the page reach our return URL, and
where Apple Pay can work (`enableApplePay`). Builds already in the field use the
system browser in LIVE mode; they keep working, without Apple Pay.

**The WebView policy** (`features/checkout/webviewPolicy.ts`), for every
navigation in any frame:

| Decision | When |
| --- | --- |
| complete | our `payment-return` URL (the exact Supabase host and `/functions/v1/payment-return`), or `spicymeal://payment/return` followed by nothing, `?` or `#` |
| allow | any other `https` page: Moyasar's page, 3-D Secure, the issuer's challenge page |
| block | everything else, including `http:`, `javascript:` and other app schemes; `about:blank` and `about:srcdoc` are allowed |

There is no host allow-list, because an issuer's challenge page cannot be named
in advance. "Complete" only hands control back: the app then asks the server.

**Outcomes.** The app shows what `payment-verify` answers:

- `paid` with an order id opens the receipt;
- `pending` keeps the session ("Payment is still pending.", or "Payment was not
  completed. You can continue or try again." after the customer closed the page);
- `pending` with `processing: true` (a payment under way or already captured;
  2026-12-22, sent since `payment-verify` v24; used from the next app build) keeps the session and
  offers no way to pay again. The app keeps checking, from any screen and after a
  restart (`PAYMENTS.md` §4, "A payment made just before the app was closed");
- `failed`, `cancelled` and `expired` are **terminal**: the saved session is
  cleared and "Try again" opens a fresh one. An expired or cancelled Moyasar
  invoice answers `expired` / `cancelled`;
- `refunded` is terminal in the new build too, shown as failed with
  `payUnknown`. The server never sends it: it answers `failed` for a refunded
  payment, because older builds do not treat `refunded` as terminal.

**`payUnknown`, not `paySuccess`.** A payment Moyasar reports paid that the
server did **not** confirm (a binding mismatch, or a TEST-mode attempt) now
carries `payUnknown`: "We could not confirm the payment. Please contact support
if an amount was deducted." It used to carry `paySuccess`, so a failed dialog
said "Payment successful".

**A saved session is resolved before every order, cash included.** Only a
terminal answer or `paid` lets the app drop it. A session that never got a
usable invoice is now answered terminal by the server instead of `pending` for
ever, which used to lock the device out of every order. Before a terminal
answer the server also asks the session's older invoices, so a late payment on
one is not lost.

**No order while a payment run is in flight.** In the new build, Place order
does nothing while an online run (for example "Try again" from the status
dialog) is in progress. Older builds keep a short window where a cash order
could be placed beside a payable invoice.

**One paying payment per order.** A second settled payment for an order or
session already paid is recorded as a `duplicate_payment` row, never as paid.
On the order-first path this is decided under the order's row lock
(`confirm_order_payment`, `20261003120000`).

**A total under 1.00 SAR is refused before payment.** Moyasar will not invoice
it. The new build says "Online payment needs a total of at least 1.00 SAR. Turn
off points for this order, or pay in cash." Until 2026-11-14 that code said
"Use fewer points", which the app cannot do: points are all or nothing (gap
PG-05). The fix is merged (branch `fix/checkout-points-preview-20261114`) and
ships to app customers with the `OWNER_ACTIONS.md` §47.17 build. Older builds show "Online payment is
unavailable right now." (`PAYMENTS.md` §4).

**The web build never offers online payment.** `/app` hides the online option
(`apps/mobile/src/lib/payment.ts`, platform `web`). If online were the only
method switched on, `/app` checkout would show that no payment method is
available. This is merged (`onlineSupportedOn` returns `platform !== 'web'`), and
the web build deploys with every merge (CLAUDE.md §13).

**TEST mode.** Customer checkout is refused while Moyasar is in TEST mode
(`{status:'disabled', reason:'test_mode'}`), shown as "Online payment is
unavailable right now." A TEST-mode attempt can never confirm an order.

### The saved checkout pointer: who may set it, and when it is dropped (2026-11-24, per account since 2026-12-03)

The app keeps a pointer to the checkout it is waiting on, and every later
checkout, cash included, resolves it first. Since 2026-12-22 (next EAS build) the
app-wide payment tracker resolves it too, on every start and on Home and Orders,
so a customer who closed the app during a payment need not open checkout again.

**One pointer per account (audit H07, item 4; ships in the next EAS build).**
The pointer used to be one key for the whole phone (`sm.pendingCheckoutSession`),
so a checkout left open by one account was resumed by the next account to sign
in, and that account could place no order at all. It is now stored under
`sm.pendingCheckoutSession:<user id>` (`pendingSessionStore.ts`):

- another account never reads, resumes or clears it;
- the account that began the payment still finds it after signing out and back
  in, so a captured payment still opens its receipt. Sign-out therefore keeps
  it on purpose, which is safe now that no other account can read it;
- sign-out removes the old device-wide record written by earlier builds, which
  has no owner;
- the first account to read an old device-wide record takes it over once. If it
  belongs to someone else, `payment-verify` answers not-found and it is dropped,
  as before. Dropping it unread could lose a captured payment of the account
  that did begin it;
- account deletion clears that account's pointer before signing out.

The payment return route waits until sign-in state is known before it reads the
pointer, because a cold start from the link renders before auth has loaded.

Two rules keep it from being steered (audit findings F-TA5-001 and F-TA5-002):

- **The payment return link may not replace it.** `spicymeal://payment/return?session=<id>`
  can be opened by any web page or app with any well-formed id. The route now
  records the link's session only when no session is pending or it is the one
  already pending. A different id is ignored and the existing pointer is resolved.
- **A session the signed-in customer cannot see is dropped.** `payment-verify`
  answers 404 with the sentence `Checkout session not found` for a session that
  never existed or belongs to someone else (row level security hides it). The
  recovery clears the pointer and reports `cleared`. **Since item 4 the server
  also sends `code: 'session_not_found'`** (`payment-verify` and
  `payment-initiate`), and the app accepts the code or the sentence, so the
  rule no longer rests on English text alone. Both functions carry the code in
  Production since 2026-12-03 (`payment-verify` version 22, `payment-initiate`
  version 26). The sentence is still accepted, so an app on any build and a
  function on any version agree. Any other
  failure (network, a server fault, a platform "function not found", which is
  also a 404) still keeps the pointer for a later retry, because a payment under
  way must never be abandoned.

What is not changed: a payment still under way is never abandoned, and a real
session of the customer's own is resumed exactly as before. If the link lands
while another session is pending, that other session's payment is settled by
the webhook and the next verify, not by the link.

**Resuming on screen entry compares the total (F-DELTA-08-001).** Opening the
checkout screen used to reopen a saved, unresolved checkout's payment page by
itself, without the total check Place Order applies, so a checkout begun for
pickup could charge the pickup total after the customer switched to delivery.
It now reopens only when the saved session's total equals the total on screen.
Otherwise, or when the total cannot be read, nothing opens, and Place Order
resolves it with a message.

**A total that differs says why (F-DELTA-10-003).** The card checkout key holds
the order details and not the prices, so after a price, fee or setting change
the server hands the same session back for the same details until it expires
(30 minutes). The customer used to be told to check their details, which could
not help. `checkoutTotalChanged` now says the card can be tried again in 30
minutes, or the order paid by cash or changed. A resumed session that differs
because it was begun for other details keeps `checkoutEarlierPaymentOpen`. Not
changed: no session is retired early, which would need a database change.

**The receipt names the in-progress refusal (audit H13 residual).** When Resend
is refused because the branch has already moved the order past "received"
(`reason: 'order_in_progress'`, `20261022120000`), the receipt now says so
(`oc_resend_in_progress`) instead of nothing.

## 7. Channels without a branch step

**Superseded 2026-08-27 — delivery is now a full branch channel, and this
section's own prediction is what made it painless.**

Delivery orders *used* to be held at `blocked` / `delivery_schema_unconfirmed`,
because the Lazywait delivery Create Order schema was unconfirmed and is never
invented. Under a literal "confirmed only after Lazywait accepts" rule, every
paid delivery order would have been permanently unconfirmed, exhausted zero
retries, and been auto-refunded.

`pos_confirmation_channel_active()` decides participation, and is expressed in
terms of the **sync state**, not the order type. That is what this section
predicted would matter: *"when `set_lazywait_initial_sync` starts enqueuing
delivery to `pending` like pickup, delivery becomes gate-active automatically —
no change to the state machine, the RPCs, the refund predicate, or the app."*

Migration `20260827120000` did exactly that, and the prediction held: **nothing
in the state machine, the RPCs, the refund predicate or the app was touched.**
Delivery became gate-active on its own. SM-2026-000059 was the first delivery
order the POS accepted (ticket #3, first attempt).

A `blocked` order whose reason is a *real* POS rejection (bad licence, bad
mapping) stays inside the gate and is treated as a genuine branch failure.

## 8. Operational configuration

`payment-refund` is `verify_jwt = false` (server/scheduled caller) and fails
**closed** behind a required constant-time shared secret:

- store `refund_trigger_secret` in the `payment` integration's `secret_config`
- send it as the `x-refund-secret` header

Without a configured secret the function returns `503` and processes nothing.
**No cron job is scheduled by this change** — scheduling the refund worker is a
separate owner-approved step, deliberately left out so that merging this work
cannot start moving money on its own.

> **Updated 2026-11-11.** The `payment-refund-worker` cron job was later created
> (`20260729090000`) and had been **disabled since 2026-07-29**. **Updated
> 2026-11-26: it was switched on 2026-11-19 at 04:47 UTC and read active on
> 2026-11-24 (`OWNER_ACTIONS.md` §47.16; `PAYMENTS.md` §6).** Its driver,
> `invoke_payment_refund_processor()`, reads the same `refund_trigger_secret`
> from the payment row and, once `20261003120000` is applied, runs only for
> provider `moyasar`. It is not in Vault. A names-only read on 2026-11-11
> listed the key on the payment row (`BACKUP_RECOVERY.md` §4.3); its value was
> not read, so whether it is non-blank was then unknown. It was settled on
> 2026-11-13: present on the payment row, length 64 (`PAYMENTS.md` §6). See
> [`PAYMENTS.md`](PAYMENTS.md) §6.

## 9. Testing

```bash
npm run lint                      # tsc --noEmit (root)
npm test                          # vitest: derivation + refund classifier
npm --prefix apps/mobile run typecheck

# Requires a throwaway PG16 with the full migration chain applied:
psql -h 127.0.0.1 -p 5433 -U postgres -d postgres -v ON_ERROR_STOP=1 \
  -f supabase/tests/order_confirmation_state_machine_test.sql
psql -h 127.0.0.1 -p 5433 -U postgres -d postgres -v ON_ERROR_STOP=1 \
  -f supabase/tests/order_note_length_test.sql

# Or replay the chain and run every suite exactly as CI does:
bash .github/sql-ci/run.sh
```

No test sends a real payment, refund, Lazywait order, OTP, message or email. The
SQL suite is transactional (`begin; … rollback;`) and uses `session_replication_role
= replica` for fixture inserts only.

Validated 2026-07-24 on a disposable PostgreSQL 16.9 + PostGIS 3.6.2 cluster:
full 53-migration chain applied from empty (0 errors, 0 warnings) and **17/17 SQL
suites passed**, including this feature's suite. `pg_cron`/`pg_net` were inert
shims, so no scheduled job ran and no outbound HTTP was possible. See
`docs/MIGRATIONS.md` §18 for the complete result table.

## 10a. Loyalty reasons (closed)

`place_order` and `insert_order_from_snapshot` wrote `'Earned on order ' ||
order_number` into `loyalty_transactions.reason`. That table is customer-readable
(`grant select … to authenticated` + RLS `profile_id = auth.uid()`), so a customer
could read their own `SM-…` id straight from PostgREST — the mobile app never
queries the table, so this was pure auto-exposure that a code-path search missed.

Migration `20260724130000` closes it **at the destination column**, not in the
pricing functions:

- `text_has_internal_order_number(text)` matches the generated VALUE SHAPE
  (`SM-<4 digits>-<6+ digits>`), so it catches any writer that concatenates the
  number into free text.
- `loyalty_safe_reason()` returns neutral wording for order-linked rows
  (**"Points earned from an order"** / **"Points redeemed on an order"**) and
  *redacts* the identifier from any other free text, preserving the rest of an
  operator's note.
- A BEFORE INSERT OR UPDATE trigger applies it, so the fix is writer-independent.
- A `NOT VALID` CHECK constraint was added as the backstop for future writes.
  **Superseded 2026-11-26: `20260724190000_loyalty_reason_history_safe`
  (applied 2026-07-29, live `20260729073815`) dropped that constraint**
  (`loyalty_transactions_reason_no_order_number`), because a `NOT VALID` check
  is re-evaluated whenever a row is updated and would have made historical rows
  un-updatable. It also made the trigger return early on an UPDATE that does not
  change `reason`. **The trigger is the only control now.**

**Why not redefine `place_order`:** it is a ~200-line pricing authority that owns
subtotal, modifiers, delivery fee, coupon, VAT, loyalty, award timing and
idempotency. Re-emitting it verbatim to change two string literals is a large,
transcription-error-prone diff across pricing-sensitive code for a text-only fix.
The trigger touches none of that logic. `loyalty_reason_no_order_number_test.sql`
runs a real `place_order` and asserts the award happens **exactly once**, amounts
and balances are unchanged, and nothing leaks.

Staff keep full traceability through `loyalty_transactions.order_id` (a UUID FK).
No grant or RLS policy was revoked.

### Historical rows — NOT rewritten

This migration deliberately does **not** touch existing rows, and the constraint
is `NOT VALID` so history is neither validated nor rejected (the constraint was
dropped later, see above). Rewriting them is a
Production **data** change requiring separate, explicit owner approval. The
proposed statement, to be run only under that approval:

```sql
-- Preview first:
select count(*) from public.loyalty_transactions
 where public.text_has_internal_order_number(reason);

-- Remediation (owner-approved only):
update public.loyalty_transactions
   set reason = public.loyalty_safe_reason(type::text, order_id, reason)
 where public.text_has_internal_order_number(reason);

-- Verify. (The original block ended with `validate constraint
-- loyalty_transactions_reason_no_order_number`; that constraint no longer
-- exists, so the step was removed 2026-11-26. Do not add it back.)
select count(*) from public.loyalty_transactions
 where public.text_has_internal_order_number(reason);
```

## 10a-bis. Loyalty is pickup only — the checkout must say so

Since `20260907120000_loyalty_pickup_only`, a **delivery** order neither earns
loyalty points nor may redeem them while `app_settings.loyalty_pickup_only` is
on (it defaults on). The order itself is unaffected: it is placed, priced,
confirmed and sent to the POS exactly as before. Only the points are withheld.

It belongs in this document because it is a **checkout preview** rule as much as
a pricing rule. `compute_order_snapshot` is what the customer is shown before
committing and `place_order` is what happens; the gate lives in both, and
`apps/mobile/src/features/checkout/previewTotals.ts` mirrors it so the screen
cannot display a reduction the server will refuse. That is the same mirror-drift
class as section 4's *"the SQL authority had the same bug, and nothing was
comparing the two"*, and it is pinned by
`supabase/tests/loyalty_pickup_only_test.sql` section 4, which asserts preview
and actual agree for the same cart on **both** channels.

A delivery customer holding a redeemable balance is shown an explanation rather
than a silent zero: the redeem toggle is replaced by *"Points are earned and
redeemed on pickup orders only"* alongside their balance. Full detail, including
the measured justification and how an administrator turns the rule off:
[`LOYALTY.md`](LOYALTY.md) §2.

The same note stands in for the toggle while a promo code or the first-order gift
gives a discount: points and another discount are never used together, and the
server refuses an order that asks for both (`20261231160000`,
[`LOYALTY.md`](LOYALTY.md) §3e).

## 10a-ter. The checkout now states what the order will earn

Since `20260908120000_loyalty_item_exclusion`, checkout shows a single line —
*"You'll earn N points"* — above the totals, and it is shown only when `N > 0`.
There is no per-item attribution, by product decision: the customer is told the
figure, not the derivation.

**The number is computed by the server, and that is the whole design.** An
administrator can now mark any product as earning nothing
(`products.earns_loyalty_points`), so earning comes off the eligible lines
rather than the payable total, with coupon and redemption shared pro-rata across
them. Reproducing that in the app would be a **third** copy of a formula whose
two existing copies are already this document's recurring failure mode — and it
would have to absorb every later loyalty rule as well. So checkout calls
`preview_loyalty_points`, a narrow `security definer` RPC that runs
`compute_order_snapshot` and returns the loyalty figures and nothing else.

Three properties of that RPC are load-bearing rather than incidental:

- it takes **no customer id**; it uses `auth.uid()`. `compute_order_snapshot`
  itself accepts `p_customer uuid` with no caller check, which is exactly why
  `20260712160000_checkout_sessions.sql` revokes it from `anon` and
  `authenticated` — exposing it directly would let anyone read another
  customer's name, phone and address snapshot;
- it returns only `loyalty_points_earned`, `loyalty_points_redeemed`,
  `loyalty_discount_amount` and `total` — no PII, no comp state;
- it is **executable by `authenticated` only**, and the migration's own
  verification block asserts `anon` cannot call it.

Operationally it behaves like `refreshAvailability`: it is refetched whenever
the cart, order type, address, coupon, redemption or comp state changes, and
**any failure means no estimate rather than a blocked submission**. A number the
customer cannot see is a smaller harm than an order they cannot place.

**The figure is cleared before each refetch rather than held across it**, and
that is the opposite of what the first draft did. Holding the previous value to
avoid a flicker sounds like a kindness, but every input the effect watches
*changes the answer* — so the held number is not a stale-but-close estimate, it
is a promise about an order the customer is no longer placing, and it would
stay on screen until the reply landed or forever if it never did. A customer
could submit a changed cart while reading points computed for the old one.
Review caught it on #336. The general shape is worth remembering: **"keep the
last value while refreshing" is only safe when the refresh was triggered by
time, not by the input changing.**

## 10a-quater. The checkout total uses the server's points rule (gap PG-31)

Until 2026-11-14 the checkout summary worked out the points discount its own
way: the balance times the point value, capped at the goods. The server uses
only whole points that fit the order, and none when fewer than
`min_points_to_redeem` fit. So with points on, a SAR 8.00 pickup order read
0.00 while the server used no points and charged 8.00: `place_order` for cash,
and `compute_order_snapshot` for the card page, which asked for 8.00. Measured
on 23 carts at `52a3976`: the summary was wrong on 11.

`apps/mobile/src/features/checkout/previewTotals.ts` now runs the server's
steps in whole halalas, and `previewParity.test.ts` holds it to the real
`compute_order_snapshot`. The rule and its tests are in
[`LOYALTY.md`](LOYALTY.md) §1. The receipt was never affected: it shows the
order's own figures. This change is merged (branch
`fix/checkout-points-preview-20261114`). App customers get it with the
`OWNER_ACTIONS.md` §47.17 EAS build; the web checkout at `/app` has it already,
because a merge deploys the web build (CLAUDE.md §13).

**Fresh settings, 2026-11-17.** The rule was right but its inputs could be old:
the minimum and the point value came from the settings row read once at launch.
`CheckoutScreen.placeOrder` now re-reads the four redemption settings before
anything that creates an order or a payment session, after the comp and
pickup-only checks, and stops with the refreshed summary on screen if the points
figures would change. A failed read blocks nothing, the same rule as the
availability and comp re-checks above. The same read runs when checkout opens
and when the points switch is turned on. Detail in [`LOYALTY.md`](LOYALTY.md)
§1; merged (branch `fix/checkout-loyalty-settings-reread-20261117`).

## 10b. Tap `description` (closed)

> **History, 2026-11-11.** The Tap code is gone. The Moyasar invoice's
> `description` is likewise the constant `'Spicy Meal order'`, and its binding
> is the payment's `invoice_id` (§4).

Tap documents `description` only as *"an arbitrary string which you can attach to
a Charge request with more details, if needed"* and **never states that it stays
internal**, so it cannot be shown to be non-customer-visible and must be assumed
to appear on the hosted page or a receipt.

It is now the constant `'Spicy Meal order'`. This is safe because `description`
is **not** one of the bound fields `validateAndConfirmTapCharge` compares (id,
amount, currency, `reference.order`, `reference.transaction`, `live_mode`,
merchant) and **not** part of the webhook hashstring (`chargeHashFields`). The
verification binding stays on `reference.order`, unchanged. `tap.test.ts` pins
both halves: the description carries no `SM-…`, and `reference.order` still
carries the exact attempt reference.

*Tap-era names, kept as written: `validateAndConfirmTapCharge` and `tap.test.ts` were removed in #446. Today's equivalents are `validateAndConfirmMoyasarPayment` (`_shared/moyasarVerify.ts`), which binds on the payment's `invoice_id` (§4), and `_shared/moyasar.test.ts`, which pins that the invoice `description` is the constant `'Spicy Meal order'` and never carries an `SM-…` number.*

## 10c. The order note — bounded at 280 characters (closed)

The free-text note a customer attaches at Checkout reaches a cashier and is
printed on the ticket. It was unbounded from the day the column was created
(`20260707120500`:32) until `20260819120000_order_note_length_limit.sql`: no
`maxLength` on the input, no check in `place_order`, no constraint on the column.

**Why the UI was never the control.** `place_customer_order` is granted to
`authenticated` (`20260724200000`:336), so any signed-in customer can call it
directly with the publishable key and their own JWT. A limit that lives only in
`CheckoutScreen.tsx` is a suggestion. The bound is therefore enforced in the
database, and the client mirrors it so the customer is stopped before they are
refused.

| Half | Where | What it does |
|---|---|---|
| Client | `apps/mobile/src/features/order/orderNote.ts` | `ORDER_NOTE_MAX_LENGTH = 280`, validator, remaining-characters copy in both languages |
| Client | `apps/mobile/src/features/checkout/CheckoutScreen.tsx` | `maxLength`, a counter that appears in the last 40 characters, and `normalizeOrderNote` on submit |
| Server | `public.order_note_normalized(text)` | the one definition of "trimmed": whitespace-stripped, NULL rather than empty |
| Server | `public.order_note_is_acceptable(text)` | the predicate — NULL or ≤ 280 characters after trimming |
| Server | `trg_orders_note_length`, `trg_checkout_sessions_note_length` | reject an over-long note and store the trimmed value |

**Why a trigger and not a CHECK constraint.** The same reason `20260724170000`
gave for `addresses.description`: a CHECK is re-evaluated on *every* subsequent
UPDATE of a row, not only when the guarded column changes. `public.orders` is
updated constantly on unrelated columns — POS sync state, confirmation
lifecycle, cancellation integrity, manual resend — so one historical row with an
over-long note would start failing status transitions that never touched
`notes`. The trigger fires on INSERT, and on an UPDATE that actually changes
`notes`.

**Why `checkout_sessions` is guarded too.** Two independent writers reach
`orders.notes`: `place_order` (cash/direct) and `insert_order_from_snapshot`,
which `finalize_checkout_session` calls with the note it reads back from
`checkout_sessions.notes`. Guarding only `orders` would move the failure past
the point of no return — finalize runs *after* the provider has captured, and a
failure there is caught by the payment verifier (`_shared/moyasarVerify.ts` since #446; `tapVerify.ts` when this was written), logged, and retried forever
against a session that can never succeed. Rejecting the note when the session is
created means it is refused before any money moves. This is a uniform input rule
applied to a column: no provider logic, no pricing and no session lifecycle is
touched by it.

**A trap worth knowing about.** The trim set is built with `chr()`, not with an
`E''` escape string, because PostgreSQL's C-style escape table has **no `\v`** —
an unrecognised escape yields the character literally, so `E'\v'` is the letter
`v` (ascii 118), not the vertical tab. Written the obvious way,
`btrim(notes, E' \t\r\n\f\v')` stores `"eg only"` for `"veg only"`, turns a bare
`"v"` into no note at all, and — because trimming happens before the length is
measured — lets a 281-character note beginning with `v` through the limit
entirely. This is the same class of bug as `20260802120000`, where
single-argument `btrim()` turned out to strip spaces only. Caught in review
before merge; `order_note_length_test.sql` CASE 1 and CASE 3 now assert both
halves, and re-introducing the escape string makes CASE 1 fail.

**NULL stays legal.** The note is optional, and account deletion
(`20260715120000`:250) and the erasure job (`20260806120000`:143) both
`set notes = null`. The predicate accepts NULL so both keep working; a
whitespace-only note is stored as NULL rather than as a blank instruction line.

**Where 280 came from.** A kitchen note is an instruction, not a message. It is
**not** derived from any POS capability — it was chosen before Lazywait had
answered Q5 (`docs/lazywait-delivery-open-questions.md`). Q5 is now answered
(the order note is `order_details`, the per-item note `order_items[].details`,
and `lazywait-sync` forwards both), but the contract states **no** maximum
length, so 280 still rests on readability rather than on a POS limit. If Lazywait
later confirms a shorter maximum this number narrows; it should never silently
widen.

Proven on a disposable PostgreSQL 16 + PostGIS 3.4 cluster on 2026-08-19: the
full 82-migration chain applied from empty, and **41/44 SQL suites passed with 0
new failures** (3 pre-existing quarantine entries). `order_note_length_test.sql`
was additionally mutation-checked — dropping the two triggers makes it fail at
CASE 2 — so a green run means the guard is present, not merely that the file
executed.

## 10c-bis. Availability is re-checked before payment, not after

`place_order` has always refused a cart containing something the branch has
closed. Until the branch-operations work the customer met that refusal as a raw
server exception at the very end of checkout, after choosing a payment method
and without being told **which** item was the problem — and a customer already
browsing never learned about a closure at all, because the mobile catalog loaded
once per mount.

Three things changed, all on the client, none of them a new rule:

1. `CatalogProvider` re-reads branch availability — products, **sizes** and
   options — on app foreground and on returning to the menu. Prices, categories
   and modifiers still need a full `reload()`.
2. `CheckoutScreen.placeOrder` re-reads availability **before anything
   expensive** and names any line that has just sold out, including a line whose
   chosen *option* or chosen *size* was closed. A failed refresh returns null and
   the order proceeds: the server stays the authority, and a flaky network must
   not block a valid order.
3. Snoozed items stay on the menu rendered as out of stock rather than
   disappearing. A customer who cannot find yesterday's item assumes the app is
   broken; a greyed row with a reason is an answer.

**This adds no check the backend does not already make, and it deliberately does
not move any check later.** `20260810132000_order_modifier_contract.sql` records
why availability is validated at order *creation* and never re-validated at
finalize: re-checking an authorized online snapshot against mutable menu data
could leave a charged customer without an order. The pre-check above runs before
payment is initiated, which is the same side of that boundary as the guard
inside `place_order`.

### The third axis: a closed SIZE (2026-09-17)

`branch_variant_availability` (`20260923120000`) lets a branch close one price
tier and keep the others, and `20260924120000` made both money-path functions
refuse a line naming a closed tier. The pre-check covers it on exactly the same
terms as the other two axes, with two details worth stating because getting
either wrong changes what a customer is told:

- **A line naming NO tier is never refused here.** A cart line without a tier is
  resolved server-side to the cheapest ACTIVE one, which `place_order` then
  checks itself. Clearing such a line would refuse an order the server would
  accept.
- **A LAPSED restore timer is not a closure.** The sweeper reopens a timed
  closure on its own tick, so between the timer running out and that tick the
  row still reads `is_available = false` while the size is genuinely back.
  `place_order` treats such a row as open
  (`snoozed_until is null or snoozed_until > now()`) and the client applies the
  identical rule, pinned by
  `apps/mobile/src/lib/variantAvailabilityMatrix.test.ts`, which reads the
  predicate out of the migration rather than restating it.

**The read itself is fail-soft, and deliberately the only catalog read that is.**
`catalog.all()` is one `Promise.all` whose helper throws, so a failing read of
`branch_variant_availability` would replace the menu with an error screen — which
is what a build shipping ahead of the migration would have done to every
customer. It returns `[]` instead, which is not a fallback but the correct
answer: the table stores exceptions only, so no rows means no size is closed.

When **every** size of a tiered item is closed the item is unorderable, so the
menu card and the product screen show it as out of stock — the same treatment a
fully closed *required* option group already receives, and the same rule the
server enforces by construction.

**Cart suggestions ask the same question.** The suggestion strip generated and
re-checked its candidates with the product-only predicate, so a product whose
every size was closed could still be suggested — and a single-tier one is a
one-tap card, which adds the closed tier straight to the cart and leaves the
customer to meet the refusal at checkout. It now asks `isOrderable`, which
answers all three axes. Caught in review on #395; the same change closes an
older hole of the same shape, where a product with a fully closed *required*
option group could be suggested.

**The operator controls are behind `app_settings.variant_closing_enabled`
(`20260926120000`), which defaults FALSE and was turned ON in Production on
2026-09-20.** It exists because the branch console deploys on merge while the
customer app reaches a customer only in the next EAS build, and a build that does
not know this refusal shows a generic error at the payment step —
`failureMessage` returns a translated key, never the server's sentence.

**CORRECTED 2026-09-20 — an earlier version of this paragraph said "until the flag
is on, no closed-tier row can exist and none of the above is reachable", and that
was FALSE.** The flag gates the CONSOLE, not the API: `set_variant_snooze` and
`clear_variant_snooze` authorize on `is_admin() or is_branch_operator(branch)`
**without consulting it**, so a direct RPC call could always create a closure.
The identical claim was retracted in `docs/OWNER_ACTIONS.md` §40 after review
caught it on #396, and this copy survived the retraction — which is why a
correction recorded in one document has to be grepped for in the others.
`docs/OWNER_ACTIONS.md` §40 holds the ordering and the current state.

### Who can SEE a closed tier — fixed 2026-09-20, after both consoles missed it

Switching per-size closing on immediately found two screens with no notion of a
closed tier at all. A branch closed one size of one item; the customer app
refused it correctly and the admin push arrived, and then:

| surface | said | correct? |
| --- | --- | --- |
| customer app | size unavailable | ✅ |
| admin push | closure notified | ✅ |
| branch console, **item sheet** | «موقوف» on that size | ✅ |
| branch console, **summary strip** | *"Everything is available"* | ❌ |
| **call-centre board** | *"Every branch is running normally"* | ❌ |

**THIS IS THE MONITOR-BLINDNESS DEFECT, and it is the third recorded instance in
this repository.** CLAUDE.md §8 states it for SQL — *"a monitor that enumerates
its subjects by name is correct until a subject is added, and then silently
wrong"* — after `operations_health_snapshot_internal` named the availability
tables in three places and went quiet when a fourth arrived, and after
`20260827130000` found two watchdog rules blind to delivery orders the day
delivery went live. Both consoles enumerated **products and options**. A tier is
a third subject, and neither was told.

The two causes were different, and only one was a UI bug:

- **The branch strip had the data and drew the wrong conclusion.** It counts
  `closedItems`, which reads product rows only, and treated zero closed products
  as "nothing is off" — with the closed-sizes card rendering directly below it
  saying otherwise. It now has a third state. **The count stays products-only on
  purpose:** `reopenAllTargets` derives the Reopen-all ids from the same list,
  and #393 established that the number a cashier confirms must BE the number of
  ids acted on. What changed is that zero no longer licenses the claim.
- **The call-centre board had no data at all.** `buildClosureSummaries` took
  products and options; `opsApi` had only a per-branch tier read, never a
  cross-branch one. The board could not have known. It now takes
  `variantAvailability`, carries `closedTiers` per branch, counts them toward
  severity, and shows the count on the tile — **separately** from "items
  unavailable", because the other sizes are still on sale and folding the two
  numbers would tell an operator an item is off when it is not.

`opsApi.allVariantAvailability` degrades to `[]` rather than throwing, for the
same reason `branchVariantAvailability` does: the board's load is one
`Promise.all`, so a missing relation would replace an operator's whole board
with a blocking error over a table that holds only exceptions. Adding the method
without adding it to the console's test mock made all 28 existing board tests
fail at once — an unplanned demonstration of exactly that failure mode.

**The generalisable rule, stated because it keeps costing:** when a change adds
a SUBJECT — a new kind of thing that can be closed, failed or degraded — grep
every monitor, dashboard and summary for the subjects they already name, and add
the new one to each. Passing tests will not find it: every one of them was
written before the subject existed.

#### Four more defects review found in the fix itself

Worth recording, because the first three are the SAME defect the fix exists to
remove, reappearing inside it.

1. **The board's new read swallowed every error**, turning "could not read the
   table" into "no sizes closed" — so an unread table would have printed the
   all-clear notice. It now suppresses only a missing relation (`42P01`,
   `PGRST205`) and raises on anything else.
2. **A product whose every active size is closed is unorderable**, and the first
   version counted its tiers and stopped, so the board read *"2 sizes closed, 0
   items unavailable"* about a product `place_order` refuses. It is now derived
   as `sizeBlockedProducts` and counted as unavailable — never double-counted
   with a product already closed outright.
3. **The branch headline still said "every item is available"** over a product
   already in `blockedIds` for that reason. It now has a fourth state.
4. **The board tile showed a count and the detail panel behind it showed
   nothing**, so an operator could see that a size was off and never learn
   which. The panel now names product, size, reason and return time.

**THE ASYMMETRY BETWEEN THE TWO TIER READS IS DELIBERATE, and an existing test
caught the draft that removed it.** `allVariantAvailability` (the board) raises
on a refused read; `branchVariantAvailability` (the cashier's console) still
swallows it. The trades genuinely run opposite ways: a board that reports
all-clear over a read it was refused is the worst output it can produce, while
the branch console's `refresh()` is one `Promise.all`, so any rejection blanks
the whole screen — products, delivery, reference sheet — for a cashier
mid-service (#395). The residual risk on the console half is stated rather than
hidden, in a comment on the method: a refused read there shows "no sizes closed"
when sizes are closed, and fixing it properly means a per-read non-blocking
error notice.

Details of the availability model itself — the keystone that keeps
`is_available` authoritative, and why product and option availability never
touched `begin_checkout_session` or `compute_order_snapshot` (the per-size tier
check of `20260924120000` did redefine `compute_order_snapshot` and
`place_order`, see above) — are in `docs/ARCHITECTURE.md` §4.

## 10d. The confirmation screen — what the cashier is shown

This screen exists to be **held up across a counter**. Its layout follows from
that, and the reasoning is recorded here because a well-meaning tidy-up could
undo it.

| Element | Why |
| --- | --- |
| Brand mark at the top, **64 px** (`<Logo hero />`) | The cashier is handed a stranger's phone; they need to see whose order this is before reading anything else. |
| Branch order number, very large, in its own card | The one thing the screen is for. Forced **LTR** so a two-digit number can never render reversed in an Arabic layout. |
| Order state as a compact pill | Reassurance, not the headline. Once the number is visible the customer already has what they came for. |

### The mark's size is load-bearing, not decoration

Until 2026-08-27 this used `<Logo compact />` — the **30 px** variant documented
as "mark only, for dense headers". This screen is not a dense header: the mark
sits alone and centred above a 72 px order number, and at 30 px it read as a
stray icon rather than as the brand identifying the order. That defeats the
first row of the table above, which is the only reason the mark is on the screen
at all.

It now uses a `hero` variant at **64 px**: unmistakably the brand, and
deliberately well under the login screen's 104 px `stacked` mark, which is sized
to carry a screen on its own. Here the **number** must stay the largest thing in
view — so if these two ever need to move, they move in opposite directions.

### The number is shown VERBATIM

`orderDisplayNumber(order)` returns what Lazywait issued, unaltered — **no `#`
added, none stripped, no reformatting.**

This was got wrong once and corrected within the same branch. An earlier
revision stripped the leading `#`, on the assumption the app was adding it.
Verified read-only against Production: **the POS itself issues the number
already prefixed** — `#1`, `#2`, `#10` — and that exact string is what the
branch's own screens display. Stripping it printed something the cashier could
not match against their system, which defeats the purpose of the screen.

When the number has not been issued yet **on a channel that will issue one**,
the card says so and explains that it will appear as soon as the branch issues
it, rather than showing a blank or a placeholder that could be mistaken for a
real number.

On a channel with **no POS step** the card is not rendered at all — see
"What 'Branch number?' means" in §3. The screen-reader label follows the same
gate, so a delivery customer is no longer read "branch order number, not issued
yet" on an order that has no branch number to wait for.

### The customer's own kitchen note

The receipt renders `orders.notes` — the free-text note the customer attached at
checkout — inside the order-summary card, directly under the item lines and
above the totals. It sits with the food rather than in the metadata card
because it is an instruction about the food: someone checking "did I remember to
say no onion?" looks where the items are. It is rendered only when a note
exists, and never truncated, following the same rule as the modifier lines.

This required reclassifying one column. `notes` was swept into
`INTERNAL_ONLY_ORDER_COLUMNS` (`apps/mobile/src/lib/orderSelect.ts`) when Issue
#94 replaced `select('*')` — a blanket narrowing rather than a judgement about
this column, which sat alongside `coupon_code` and `address_snapshot`. It holds
text the customer typed themselves, on their own RLS-scoped order, bounded to
`ORDER_NOTE_MAX_LENGTH`. Showing someone their own instruction back discloses
nothing they do not already know, and withholding it meant the receipt could not
confirm what the kitchen had actually been told. **Every other column in that
list is unchanged, and the hostile-row contract test still proves it.**

### Per-item notes

A customer can now attach an instruction to a single line ("no onion") as well
as to the whole order. The two are different things and stay separate: the order
note is one instruction for the ticket, the line note is read by a cook
assembling that row. The line note is entered on the item screen, beside the
options it qualifies, rather than on Checkout — "no onion" belongs next to the
onion, not on a screen three steps later that applies it to the drink too.

**The note is part of the cart line's identity.** `makeCartItemId` folds the
trimmed note into the id, so two portions of the same dish where one is "no
onion" stay two lines. Without that they merge and whichever note was added
last silently applies to both.

**It is bounded at 140 characters, half the order note** (`ITEM_NOTE_MAX_LENGTH`,
mirrored server-side by `order_item_note_is_acceptable`). That protects the
kitchen's ability to read the ticket, not the database: ten lines each carrying
280 characters is not something anybody can work from.

**On the card path the bound is applied when the checkout session is created,
not only in finalize** (`20261023120000`, applied 2026-11-22;
audit finding F-DBM-17-001). The `order_items` trigger runs only when
`finalize_checkout_session` inserts the lines, which is after Moyasar has
captured the payment, so a session carrying a 141-character note could be paid
and then never become an order. `trg_checkout_sessions_item_note_length` walks
`snapshot->'items'` with the same predicate and refuses with the same message,
`Item note is too long`, before any money moves. It mirrors
`trg_checkout_sessions_note_length` for the order note. The shipped app caps the
note at 140, so only a request the app never sends is affected. Before the file
was applied (2026-11-22), Production refused such a note only in finalize.

**Three write paths carry it, and that is the fragile part.** A note is data the
INSERT must carry, so — unlike the order note, which a trigger can bound after
the fact — a trigger cannot supply it. `place_order` (cash), `compute_order_snapshot`
(builds the online snapshot) and `insert_order_from_snapshot` (writes it after
payment) each carry one line for the note. Those functions are copied wholesale
into a new migration whenever any of them changes, so a future redefinition
started from an older copy would silently drop notes on that path alone — cash
orders keeping theirs while online orders lose them, with nothing failing.
`supabase/tests/order_item_notes_test.sql` case C asserts all three, so that
goes loud instead of quiet.

`begin_checkout_session` is deliberately not redefined: it delegates item work
to `compute_order_snapshot` and never touches a line itself.

**A new column is not readable just because it exists.** `20260724200000`
replaced table-wide SELECT on `orders` / `order_items` with an explicit column
list per table, and PostgREST rejects the WHOLE select rather than omitting a
column the caller may not read. So shipping `notes` / `note` in the customer
selector without `grant select (…) to authenticated` does not hide the note — it
breaks the entire receipt and My Orders for every signed-in customer. The app
change and the grants must ship together; case A2 of the suite pins both, and
also asserts the grant widened nothing else.

**Staff read the item note, and since 2026-08-24 so does the POS.**
`admin_list_orders_with_items` projects it and the receipt modal renders it, in
the danger tone rather than the modifiers' grey — a modifier is what was ordered,
a note is something the kitchen has to *do*. When PR #231 shipped, the note
stopped at the staff dashboard: open question Q5 asked whether Create Order
accepted a note at all, and inventing a field name is exactly what the
`allowAssumedFields` gate exists to prevent. The owner-supplied Create Order
contract answered Q5 — the per-item note is **`order_items[].details`** and the
order-level note is **`order_details`** — so `lazywait-sync` now forwards both
and the POS ticket carries what the dashboard shows. The gap PR #231 left open
is closed.

### The chosen tier, on every line the customer sees

A Lazywait item can carry several named prices — "Chicken Wings" is one item with
Small 7.00 and Large 13.00 — and since `20260824120000_product_variants` those
are `product_variants` rows rather than separate products. That makes the bare
product name ambiguous on a ticket: two lines both reading "Coral" may be
different food at different prices.

Checkout therefore labels a line through `cartLineLabel(item, pick)` rather than
`pick(product.nameEn, product.nameAr)`. It renders `Coral — Large`, and falls
back to the bare name when the line has no tier or the tier name repeats the
product name, so an untiered product reads exactly as it did before. The same
label is used in the three places a line is named to the customer: the line row
itself, the **remove** confirmation, and the **sold-out** message — a removal
prompt naming "Coral" when the cart holds two Corals is not a confirmation.

**The tier the customer is charged is the tier the card advertised.** A one-tap
Add never asks which tier, so the cart assumes one, and it assumes the
**cheapest** — `cheapestVariant`, matching `products.price`, which is the "from"
price the menu card shows. It is deliberately not `variants[0]`: variants arrive
in Lazywait `sort_order`, so the first row is whichever the POS listed first. For
Coral that is the 29.00 tier against a card reading 20.00. `cartSchema.test.ts`
pins the cheapest-not-first rule directly.

**INCIDENT, 2026-08-26 — the server required a tier the shipped app could not
send.** `20260824130000` made `place_order` raise *"Please choose an option for a
product in your cart"* whenever a cart line named no `variant_id` for a product
carrying active tiers. Every one of the 55 active products carries at least one,
and the client code that sends `variant_id` shipped in the **same commit** as the
requirement (`b36e7d8`, PR #256) — so no build in a customer's hands could
satisfy it. From the moment the migration was applied (2026-08-25 06:15:02 UTC)
**no order could be placed from the app, for any product**. It surfaced only as a
generic error; three attempts were logged as 400s from `place_customer_order`
with no order row written.

`20260826050000_place_order_variant_fallback` replaces the refusal with a
fallback to the **cheapest active tier**, applied identically in both passes of
`place_order` — the pricing pass and the insert pass. Applying it to only the
first would charge correctly but store `variant_id` null, leaving the POS ticket
without a `price_id` and the receipt without a tier name.

**The fallback cannot mis-charge anyone.** `products.price` is maintained by the
importer as the cheapest tier and is exactly what a pre-tier client displays;
verified against Production on 2026-08-26, all **55 of 55** active products have
`cheapest active tier price == products.price`, none differing. The invariant
below is preserved rather than weakened.

**It is not a substitute for the picker, and it is not temporary.** An updated
client always names a tier and never reaches the fallback. It exists so a stale
install — of which there will be many for weeks after any release — degrades to
the old single-price behaviour instead of being unable to order at all. The
picker prevents the bad experience for updated clients; the fallback prevents
total failure for the rest.

**Settled 2026-08-25:** a multi-tier product **opens the picker** instead of
being added from the card, and a tiered card reads **"from X"** — but only where
the tiers actually span a range, since more than half of them price every tier
the same and a "from" would then advertise a cheaper option that does not exist.
Those same-price products still open the picker; choosing between flavours
matters to the kitchen even at one price.

The cheapest-tier fallback described above therefore no longer decides what a
customer is charged from the menu — it remains as the cart's defensive default
and as the figure the "from" price and the picker's preselection are both read
from. What is unchanged either way: the price charged may never exceed the price
displayed.

**A pre-tier cart is discarded, not migrated.** The persisted cart carries a
schema version *inside the payload* (`CART_SCHEMA_VERSION`; the key itself may
never change — see `storageKeys.ts`). A v1 payload was written before tiers, so
its rows hold no `variant`, `toOrderItems` would omit `variant_id`, and
`place_order` refuses any product that has active tiers with no tier chosen. The
customer would be unable to check out with nothing on screen explaining why, so
a v1 payload is dropped on hydration. `CartProvider` holds no catalog and cannot
repair those rows itself; an empty cart is recoverable, an unorderable one is not.

**The tier reaches the staff receipt and the customer receipt too.** The line
carries `variant_name_en` / `variant_name_ar` as a **snapshot**, written at
checkout — not a join. A receipt therefore keeps naming the tier the customer
actually bought even after the catalog is re-imported and that tier is renamed or
withdrawn, which a live join could not do.

Both sides render it through a label helper rather than the bare name:
`orderLineLabel(item, isRTL)` in `src/types.ts` for staff, and
`orderLineLabel(item, pick)` in `apps/mobile/src/utils/format.ts` for the
customer. Both fall back to the bare product name when the line has no tier or
the tier name merely repeats it, so an untiered product is unchanged.

**The read grant is load-bearing, not a detail.** `20260824120000` grants
`select (variant_id, variant_name_en, variant_name_ar)` on `order_items` to
`authenticated`. PostgREST rejects the WHOLE select rather than omitting a column
the caller may not read, so adding these to `CUSTOMER_ORDER_SELECT` without that
grant would not hide the tier — it would break the entire receipt for every
signed-in customer, exactly as §10c describes for the note. The grant and the
selector must ship together, and `orderLineLabel.test.ts` pins that the selector
carries the two name columns while still carrying no internal `order_number`, no
`variant_id` and no catalog embed.

`order_items.variant_id` is recorded and the POS ticket carries the ordered
tier's `price_id`.

### Directions, for pickup only

A **Directions to branch** control appears only when the order is `pickup`, the
branch is in the catalog, and its coordinates are usable. A delivery order never
shows it — the food travels to the customer. If the catalog has not loaded or
the branch was deactivated since the order was placed, the control simply does
not render rather than opening a broken map. Platform behaviour and the iOS
`LSApplicationQueriesSchemes` requirement are in [`MAPS.md`](MAPS.md).

### Leaving the screen

**View my orders** and **Back to menu** go back to the tabs below this screen
(`router.dismissTo`) and switch to Orders or Home. A receipt opened from a
direct link has nothing below it, so it replaces itself, as before. Until
2026-11-11 both used `router.replace`, which put a NEW copy of the tabs in place
of the receipt and left the old copy underneath. After a checkout, the emptied cart stayed
between the two, so Back from Home showed an empty cart. On a phone, every copy
also ran the tabs layout's own work, the notification consent flow included.
The same defect was measured on production through the order-type screen, where
four changes stacked five copies. `stackedTabsWiring.test.ts` pins every screen
that leaves this way.

### The store-review prompt

Leaving the confirmation screen may raise the OS review dialog. Every guard is
deliberate:

- **never while the screen is open** — a system dialog must not sit on top of
  the number the customer is showing a cashier;
- **only after a completed order** — `syncState === 'synced'` and a status of
  `delivered | ready | out_for_delivery | preparing | received`. Asking after a
  failed or unconfirmed order invites a one-star rating for something the
  customer is still upset about;
- **once, ever**, from our side. The flag is written **before** asking, because
  neither platform reports whether its dialog actually appeared.

Both platforms treat this as a *request*: iOS caps its own dialog at three per
365 days and may show nothing at all. It can never be relied on to have been
seen.

Two limits worth knowing: the prompt can fire on a `preparing` or `received`
order — before the customer has eaten — and `/receipt/{id}` is reachable from
the Orders tab and from a notification tap, so "first completed order" is more
precisely "the first time the customer leaves any qualifying confirmation
screen".

### Provider error text — classified on the order path, still raw on the payment path

> **Corrected 2026-11-26.** The two payment catches described below as "still
> raw" no longer show `e.message`: `runOnlinePayment` and `verifyPaymentSession`
> in `CheckoutScreen.tsx` render `failureMessage(e, t, ...)` (fallback keys
> `payFailed` and `payUnknown`), which returns a translated key and never the
> exception text (`apps/mobile/src/lib/errors/reportFailure.ts`).
> `payment-initiate` still writes its text in English only, but the client does
> not display it. The payment freeze this section cites was lifted on
> 2026-11-11. The text below is kept as the record of what was true when it was
> written.

Coupon-validation and order-placement failures are classified through
`failureMessage(...)` rather than surfaced raw. A provider's message is written
for developers, may name internal systems, and is not translated. The customer
sees classified, translated copy; the detail goes to the failure report.

> **Updated 2026-11-11.** Still true: the catches in `runOnlinePayment` and
> `verifyPaymentSession` (as they are now named) show `e.message` as it is, and
> `payment-initiate` writes that text in English only. The freeze that made
> this payment work no longer applies, but converting them is still its own
> change.

**The two payment catches are deliberately NOT converted.** `open_checkout` and
`verify_payment` still show `e.message` directly. Improving them is payment work
under CLAUDE.md §6, and the branch that changed them asserted a "scoped
exception" to the freeze that was never granted — the owner confirmed on
2026-08-19 that no such instruction existed, so the change was reverted.

**This is a known, accepted-for-now leak:** a customer who hits a payment
failure can still be shown raw provider text. Converting these two sites is a
worthwhile change; it needs explicit owner approval under §5 first, and should
be its own change rather than a passenger in an unrelated commit.

**One caveat this did not fix (closed since: `placeAndSync` now does
`throw new Error(await functionErrorText(error))`, which reads the server's
sentence from the error body, and `orderRefusalWiring.test.ts` pins it;
corrected 2026-11-26):** on the **cash** path a server-raised error was not
readable at all. Cash orders go through
`supabase.functions.invoke('order-intake')`, which returns HTTP 400 with the
message in the body — but a non-2xx `invoke` yields `FunctionsHttpError`, whose
`.message` is the generic *"Edge Function returned a non-2xx status code"*.
`invokePaymentFn` already recovers the body via `error.context.json()`;
`placeAndSync` has never had the same treatment.

## 10e. Checkout confirms the delivery location, it does not ask for it

The order-type gate (`features/order/OrderTypeSelectScreen`) is **blocking**: a
customer cannot reach Checkout for a delivery order without resolving a
location, and `confirmNewAddress` there always persists the chosen point through
`addressBook.create`. So by the time Checkout renders, a saved address always
exists behind the order context.

**Except while no branch is open (2026-12-28).** Branches close at their working
hours, and row security hides a closed branch from customers, so at night the app
receives no branches. The gate then held every customer on a pop-up with an empty
branch list behind it. `nothingOpen` (`features/order/orderContext.ts`) now sets
`browseOnly`: no pop-up, the whole menu with a notice that all branches are closed,
a usable cart, and no checkout button. When a branch opens and the app re-reads the
branches (returning to the app, to the menu or to the branch screen), the gate
applies again and the cart is checked against the chosen branch. App version 1.0
does not have this.

Checkout used to re-present the entire picker anyway — a draggable map, the
mandatory guidance field, an optional building line and the saved list — asking
the customer to redo a decision they had already made. Worse, it made Checkout a
**second place the landmark could be written**, which is the exact duplication
`features/order/locationDescription` was created to end: that module's own
header records the era when the field was labelled differently on the two
screens and Checkout dropped it entirely when creating the address, so a driver
could receive an order with no landmark at all.

Checkout now only ever SELECTS:

| View | What it shows | What it can change |
| --- | --- | --- |
| Default | The location's label and its landmark, in words; a read-only map preview only after "show map" (since 2027-01-01) | Nothing — two actions, "change location" and "show map" |
| Change | The other **saved** locations as radio rows, plus a row that leaves for location settings | Which saved location the order uses, and with it the branch (below) |
| Location settings (`/profile/addresses`) | The full editor | Creating and editing locations — the only place that does |

**The branch follows the location (owner decision 2027-01-01).** Until then a
change kept the old branch, so an address another branch serves was refused as
"Outside delivery area". `features/checkout/locationChange.ts` now picks the
branch by the order-type gate's own rule (`resolveDeliveryBranch`), after
re-reading availability:

- no open branch delivers there: the picker says so, and the order keeps its location;
- the branch changes: fee, minimum and branch name follow it, a notice names it,
  and the shared order context moves too;
- the new branch has closed an item, option or size in the cart: a dialog names
  each one. "Remove and continue" removes those lines and then moves; Cancel
  changes nothing.

Place Order waits while this runs, and the server still checks everything. It is
app code only, so it reaches phones with the next store version.

Consequences worth stating:

- **Checkout never writes an address.** The create/update/reuse branch in
  `placeOrder` is gone; `place_order` receives the id of a saved address that
  already carries a validated landmark. The landmark has exactly one owner
  again.
- **The pin is seeded from the order context** (`deliveryLat` / `deliveryLng`),
  not only from a saved-address lookup. The context point is what the branch was
  resolved against, so what the customer sees is what the order uses even while
  the address book is still loading. The preselect effect fills the pin only
  when the context did not supply one, so a fallback address can never silently
  move a delivery.
- **`need-description` still guards**, but now means "the SAVED location has no
  usable landmark" — an address written before the landmark became mandatory.
  Its copy points at location settings instead of asking for a retype.

### The device-position warning is a warning

`features/checkout/deliveryLocationWarning.ts` compares the device's position
with the delivery pin and, beyond `GPS_MISMATCH_THRESHOLD_KM`, states the
distance. It **never blocks**, and that is a product rule rather than a
threshold to tune: ordering to somewhere you are not standing is the ordinary
case — home while at work, a parent's house, an office. Blocking on distance
would reject the majority of legitimate delivery orders. `checkoutGuards` is
where blocking lives; this module returns copy.

Silence is the default output. No permission, no fix, the null island, a
non-finite coordinate, or an accuracy worse than `MIN_TRUSTED_ACCURACY_M` all
mean "no opinion", never "warn". Checkout reads the position with
`getForegroundPermissionsAsync` and so **never prompts** — asking for location
for the first time on the payment screen would be both surprising and easy to
refuse, and a refusal must cost nothing when the whole feature is one advisory
line.

The distance is written with Western digits and a `.` decimal point in both
languages («2.4 كم»), since 2026-12-16 (audit F-X14-011). It used to convert to
Arabic-Indic digits and the Arabic decimal separator («٢٫٤ كم») while the pickup
branch list printed the same measure in Latin digits. The delivery-address
placeholder (`features/order/locationDescription.ts`) likewise reads «شقة 12».
`src/lib/westernDigits.guard.test.ts` keeps Arabic-Indic digits out of source.

### An applied coupon is dropped when the basket changes

`validate_coupon` is a function of (code, subtotal) — minimum-spend rules and
percentage discounts both move with the basket — and both order-creation paths
re-run it against the **recomputed** subtotal:
`place_order` (`20260710120100_place_order_delivery_zone.sql:207-209`) and
`begin_checkout_session` (`20260712160000_checkout_sessions.sql:240-242`) each
`raise exception 'Coupon rejected: %'` when it no longer holds.

So a coupon carried past a cart change is **not** a cosmetically wrong number on
the totals card. It is an order that fails at submit, after the customer has
committed to paying.

Checkout tags the applied coupon with the subtotal it was validated against and
drops it whenever that drifts (`appliedCouponSurvives` in `checkoutGuards.ts`,
unit-tested). Watching the subtotal is the point: the cart can move from the
stepper, the remove dialog, the product editor reached by tapping a line, or the
Cart screen underneath — and Checkout stays mounted through all of it. The
previous approach cleared the coupon by hand inside two mutation handlers, so it
covered the stepper and the remove dialog and nothing else; every path nobody
had thought of shipped a discount the server would later refuse. A rejection
*message* is deliberately kept, because it describes the code the customer
typed, not the basket.

### Tapping a line on Checkout opens the item

The Cart screen has always routed a tapped line to
`/product/[id]?cartItemId=…`, and `ProductDetailScreen` has always supported
editing an existing line through `cart.updateItem`. Checkout showed the same
rows but reached none of it: a customer who had picked the wrong size could
change how many they were getting but not which one, and the only way to fix it
was to go back to the cart — losing the location, coupon and payment method
that Checkout's editable lines exist to preserve. Both screens now use the one
editor and the one `cart.updateItem`.

## 10f. A comped order is `paid` on arrival, and that is deliberate

A comped customer (`public.comp_members`) is charged nothing, and the order is
written **`payment_status = 'paid'`** with `paid_at` set at the moment
`place_order` inserts it. No money moved; the state records that nothing is
owed.

That is not tidiness — it is what decides whether the food is cooked.
`set_lazywait_initial_sync` parks a **non-paid ONLINE** order at
`lazywait_sync_state = 'awaiting_payment'`, and `begin_payment_attempt` refuses
a total of 0. `place_order` resolves the payment method **before** the total
exists, so a comped order is still assigned `'online'` whenever that is the
configured default. Left `'pending'` it would never reach the kitchen and could
never be paid — stranded permanently. `'paid'` sends it down the trigger's
`else` branch and straight to the POS queue, exactly as a cash pickup order
goes.

Consequences worth holding in mind:

- a comped order appears in any report keyed on `payment_status = 'paid'`. Its
  `total` is 0.00, so a **sum** is unaffected; a **count** or an average order
  value includes it, which is arguably correct — it is a real order;
- `paid_at` is stamped so watchdog rule **R1 `PAID_ORDER_NOT_SYNCED`** (which
  requires `paid_at is not null`) still catches a comped pickup order the
  kitchen never received. Leaving it null would have put comped orders in a
  blind spot;
- **`customer_order_state` reports `'final_failure_refund_pending'`** for a paid
  order whose POS sends exhaust the retry budget. For a comped order that is
  refund language for money nobody paid, and `order_refund_due` (which requires
  `total > 0`) will never enrol it. The defect pre-dates comps; comped orders
  make it reachable. Not fixed here — refund language is payment-adjacent and
  CLAUDE.md §6 was in force when this was written (the freeze ended 2026-11-11;
  the gap is still open and unscheduled). Listed again under Known gaps.

Full behaviour, administration and deploy order: `docs/DISCOUNTS_CAMPAIGNS.md`.

## 10f-2. The app's receipt is not the VAT invoice (2026-11-19)

The Lazywait POS issues the tax invoice at the branch (owner, 2026-11-19). The
app's receipt shows the VAT amount but carries no VAT number or ZATCA QR, so a
customer could take it for the tax invoice. Under the total it now says where
the real one comes from:

- pickup: "Your VAT invoice is issued by the branch and handed to you when you
  collect your order." / «تصدر الفاتورة الضريبية من الفرع وتُسلَّم لك عند استلام طلبك.»
- delivery: "Your VAT invoice is issued by the branch and handed to you by the
  delivery driver." / «تصدر الفاتورة الضريبية من الفرع ويسلّمها لك مندوب التوصيل.»

There is no note on a cancelled order or one with nothing charged, because no
tax invoice follows it (`vatInvoiceNote.ts`, pinned by `vatInvoiceNote.test.ts`).
**This puts a duty on the branches:** the cashier and the delivery driver must
hand the printed invoice over. The Arabic is engineering-drafted and has not had
a native read.

## 10g. The receipt says whether the points are EARNED or still owed

Since `20260918120000` an order's loyalty points are a promise until the order
settles: `place_order` records an `earn_pending` ledger row and moves no
balance, and the `delivered` transition promotes it.

`orders.loyalty_points_earned` does not follow that. It is written at creation
and stays positive for the order's whole life, so a receipt that renders any
positive value as `+64 Loyalty points` told the customer they had been awarded
points on an order that had not been delivered, on one that was **cancelled**
and would never earn them at all, and on an unpaid **online** order the server
will never credit.

`loyaltyEarnState` (`apps/mobile/src/features/orders/`) answers one question —
have these points actually been credited? — and the receipt renders one of three
things:

| State | Receipt shows | When |
| --- | --- | --- |
| `credited` | "+64 Loyalty points" | delivered, and paid if the method is online |
| `pending` | "+64 Loyalty points once delivered" | anything before that |
| `forfeited` | nothing at all | cancelled, or the order earned nothing |

**It mirrors the server's promotion gate, and that duplication is the risk.** If
the gate in `admin_set_order_status` changes, this must change with it or the
receipt starts misleading in the other direction. Both halves are written to the
same cases — `supabase/tests/loyalty_earn_on_settlement_test.sql` and
`loyaltyEarnState.test.ts` — so a divergence surfaces as a disagreement rather
than as silence. Rationale and the online asymmetry: `docs/LOYALTY.md`.

## 10h. The payment method is chosen, never assumed (2026-09-14)

Owner instruction, 2026-09-14: cash — on delivery or at the branch — is the
launch payment method, the "online payment is unavailable" notice goes, and
nothing is auto-selected. Full reasoning: `docs/PAYMENT_POSTPONEMENT.md` §11.

What this changes on the checkout screen:

- **The picker starts empty** *(amended 2026-12-28: when the admin default is
  Online, online is preselected unless the customer last chose cash,
  `initialPreselection`; for a first-time customer; corrected
  2026-11-26: a returning customer's own last choice is preselected when it was
  ONLINE and online is offered, `rememberedPreselection` in
  `apps/mobile/src/lib/payment.ts`; cash is never preselected, see
  `PAYMENTS.md` §4, "A returning customer's last method")*. No radio is filled on arrival. Paying in cash is
  an errand — having the money at the door, or at the counter — and a
  preselected option makes that commitment for the customer, who then meets it
  at the door.
- **The outage notice is gone.** It said online payment was unavailable and cash
  was enabled, which framed the intended way to pay as a degraded mode and
  advertised one the customer cannot use.
- **The cash note is order-type aware**, and appears only once cash is chosen:
  *"Pay the driver in cash when your order arrives."* for delivery, *"Pay in
  cash at the branch when you collect your order."* for pickup.

**The footer gained a reason, and the split is the point.** `resolveBlockReason`
used to take one `paymentUnavailable` input. That was safe only while a method
was preselected, because "unselected" could then only mean "nothing is
available". Now the ordinary state of a freshly opened checkout is *available,
not yet chosen* — and telling that customer **"No payment method is available"**
would be a lie about the shop, sending them away from an order they could have
placed.

| Reason | Says | When |
| --- | --- | --- |
| `no-payment` | "No payment method is available" | an outage — nothing is enabled, and the customer can do nothing about it |
| `no-payment-selected` | "Choose a payment method" | a method is offered and the customer has not tapped one |

They sit at **opposite ends** of the priority list, which is the second half of
the same idea. `no-payment` ranks with the other shop-level problems. Choosing a
method is an incomplete form, like a missing delivery landmark, and it is fixed
by one tap on a control already on screen — so it ranks **last**, after every
blocker that sends the customer somewhere else. Ranking it earlier would invite
them to tap the radio and then meet a second blocker they could have been told
about first. `checkoutGuards.test.ts` pins both the split and the ordering.

**The server is untouched.** `place_order` still falls back to
`app_settings.default_payment_method` for a submission that carries no method —
a money-path floor, not a UI preselection. The app never reaches it, because it
will not submit until a method is chosen.

## 11. Known gaps

- **CLOSED 2026-07-29 (written here as a closed gap on 2026-11-26): the raw
  `public.orders` table surface used to carry `order_number` (and
  `pos_create_attempt_token`) to the owning customer.** The entry below is the
  record of what was open when this PR was written. `20260724200000_order_read_contracts`
  (applied 2026-07-29, live `20260729074932`, `MIGRATIONS.md` ledger row 52)
  revoked the table-wide `select` and granted a column list that has neither
  column, revoked `place_order` from `authenticated` (the app uses
  `place_customer_order` and `order-intake`), dropped `orders` from the
  `supabase_realtime` publication in favour of `order_change_events`, and moved
  staff reads behind admin RPCs. Which grants hold live today is not known from
  the repository. One root cause —
  `grant select on public.orders to authenticated` is TABLE-WIDE (`20260707120500`
  :107) and RLS filters ROWS, not columns — with three reachable expressions:

  | Surface | Reachable how |
  |---|---|
  | PostgREST table read | `GET /rest/v1/orders?select=order_number` returns the customer's own `SM-…` |
  | `place_order` RPC | `returns public.orders`, granted to `authenticated`, so a direct call returns the whole row (the app no longer calls it — it uses `order-intake` — but the grant stands) |
  | Realtime | `supabase_realtime` includes `public.orders` (`20260707121100`), so a subscriber receives full row payloads. Added for the STAFF console; **the customer app does not subscribe**, so this is latent, not active |

  Verified empirically on the disposable cluster: as role `authenticated` with
  `auth.uid()` set to the owner, `select order_number from orders` returns
  `SM-2026-000999` and `pos_create_attempt_token` returns its value.

  This PR closes the app, the models and every endpoint response, but **cannot**
  close the raw table without column-level grants — and **staff share the
  `authenticated` role** and read orders with `select('*')` (`src/lib/api.ts:553,
  567`), so column grants would break the dashboard. Closing it properly means
  moving staff order reads behind a `SECURITY DEFINER` admin RPC (or giving staff
  a distinct Postgres role), then column-scoping the customer grant and dropping
  `orders` from the realtime publication in favour of a staff-only channel. That
  is an architectural change and needs its own reviewed PR.
- **A comped order can be told it is awaiting a refund.** `customer_order_state`
  reaches `'final_failure_refund_pending'` on a paid order whose POS sends are
  exhausted; a comped order is `paid` with `total` 0.00, so the customer would
  be promised a refund of nothing while `order_refund_due` (requiring
  `total > 0`) never enrols it. Reachable only when a comped order's POS sync
  fails outright. Fixing it means changing refund-facing language, which is
  payment-adjacent under CLAUDE.md §6 as it stood then, so it was recorded rather
  than patched (the freeze ended 2026-11-11; the gap is still open).
  See §10f.
- **No Lazywait reconciliation API.** Issue #94 asks that a timeout/unknown
  response be reconciled with Lazywait before another create request. Lazywait
  exposes no order-lookup endpoint we have confirmed, so "reconcile" currently
  means a human working the `confirmation_required` feed. When such an endpoint
  is published, an automated reconciler could convert some ambiguous orders into
  proven-not-sent ones and widen resend eligibility.
- ~~**A server-raised order error is not readable on the cash path.**~~
  **Closed (corrected 2026-11-26): `placeAndSync` reads the body through
  `functionErrorText`, pinned by `orderRefusalWiring.test.ts`.** The entry below
  is the record of the gap. Cash orders
  go through `supabase.functions.invoke('order-intake')`, which returns HTTP 400
  with the Postgres message in the body — but a non-2xx `invoke` yields
  `FunctionsHttpError`, whose `.message` is the generic *"Edge Function returned
  a non-2xx status code"*. `placeAndSync` (`apps/mobile/src/services/api.ts`
  :219) rethrows that, so the customer sees the generic text. The online path is
  unaffected. `invokePaymentFn` (:314) already recovers the body via
  `error.context.json()`; `placeAndSync` has never had the same treatment. This
  is latent rather than active for the note limit specifically — the client
  `maxLength` stops a customer reaching the server bound at all — but any future
  server-side order rule will hit it.
- ~~**Per-item notes do not exist.**~~ **Closed.** `order_items.note` shipped in
  PR #231 (migration `20260821170000`, live `20260822123940`) with the item-screen
  UI, and the POS half followed once the vendor contract answered Q5: the field
  is `order_items[].details`, the order-level note is `order_details`, and both
  are forwarded by `lazywait-sync`. The assumed `delivery_notes` name this bullet
  worried about turned out not to exist at all.
- **A cancelled order that was waiting in the POS queue gets a "could not send"
  push when its POS deadline passes** (found 2026-11-14 while writing
  `20261012120000`, not fixed). The sync claims now skip a cancelled order, so
  one cancelled while `pending` stays in the queue until its deadline, normally
  ten minutes after it entered the queue. The existing deadline sweep then marks it `dead_letter` and queues
  the `pos_failed` push, which `push-dispatch` sends because its check reads the
  sync state, not the order status. A cancelled order that was already `failed`
  got the same push before this change. Before it, a cancelled `pending` order
  was sent to the kitchen and got the "confirmed" push instead, so the change
  removes the ticket and keeps a misleading message. The admin **Retry** in the
  Lazywait panel can put a cancelled order back in the queue the same way: the
  worker no longer sends it, but the panel does not refuse it either. Both are
  customer-messaging and console changes for their own pull request.
  **Fixed in #478 and LIVE since 2026-11-18: `20261015120000` applied (the
  Retry; ledger row 120) and `push-dispatch` deployed as version 10 (the
  push)** (`MIGRATIONS.md` §67, `OWNER_ACTIONS.md` §57). `push-dispatch`
  sends none of the four POS-outcome pushes for a cancelled order and closes
  the event as `superseded`; `requeue_lazywait_order` refuses a cancelled
  order with P0001 `order_cancelled: …`. The deadline sweep is unchanged: the
  order still ends `dead_letter`, which no watchdog rule reports for a
  cancelled order.
- **An order cancelled after the worker has claimed it is still sent to the
  kitchen** (found 2026-11-14 in review of `20261012120000`, not fixed). The
  claim moves the order to `syncing`, and the last check before the POST,
  `begin_lazywait_create_attempt`, reads the sync state, the attempt marker and
  the deadline, never `status`. Measured on a local chain with the migration
  applied: an order claimed while `received` and then cancelled got
  `ready_to_send`. The window is the time between the claim and the POST,
  usually seconds and up to tens of seconds in a batch run. A status check in
  that gate belongs with the admin-Retry follow-up above, once its live
  definition has been read. **Fixed in #478 and
  LIVE since `20261015120000` was applied on 2026-11-18** (ledger row 120,
  `MIGRATIONS.md` §67). The gate answers `order_cancelled` and parks
  the order as `blocked` / `order_cancelled`, queuing no message;
  `lazywait-sync` is unchanged and sends nothing on that answer. An existing
  build shows such an order from its status, which is `cancelled`.
- ~~**Refund worker scheduling is manual.** See §8.~~ **Closed 2026-11-19:** the
  `payment-refund-worker` cron job was switched on and read active on
  2026-11-24 (`PAYMENTS.md` §6).
- **`payment-refund` has no integration test against a Moyasar sandbox** (until
  2026-11-11 this said Tap). The pure
  classifier is unit-tested; the transport path is not exercised.

---

## Lines added from "You might also like" (2026-12-28)

Just before checkout places an order, the app sends `record_order_suggestions` the lines the
customer added from the cart's suggestion strip, under the key the order is placed with. The
call is not awaited and its failure is ignored. The mark (`CartItem.suggested`) is not in the
order body, the line id or the idempotency key, so it cannot change, delay or duplicate an
order. The console report that reads it: `OWNER_ACTIONS.md` §101, `MIGRATIONS.md` §101.

**The strip suggests side dishes only (owner request 2026-12-31, on trial).** It is still three
cards, ranked as before, but only from that section (`features/cart/suggestionFocus.ts`). A dish
in the cart or unavailable at the branch is left out; with fewer than two left the strip is
hidden. It reaches phones with the next store build or app update (`OTA_UPDATES.md`).

## The customer's name, asked once at checkout (2026-12-28)

An account with no name is asked for one at its first checkout, and never at sign-up or
while browsing. **Place order** stays off until it is filled in (`need-name`, ranked just
before the payment method). A first name is enough; the rules are those of the Profile
editor (`features/profile/customerName.ts`).

- **It is saved to `profiles.full_name` before the order is sent**, because the server
  copies the order's name from the profile. If the save fails, no order or payment starts
  and the customer is told.
- **It is asked once.** Any stored name removes the field. It is changed in Profile.
- **A profile the app could not read is not asked**, so a network fault never blocks an
  order; that order carries whatever the server holds, as before.
- **The server does not require a name.** Version 1.0 cannot ask for one, so a server rule
  would refuse its orders. The POS still shows `Guest` for those.

## The first-order gift at checkout (2026-12-28, not live)

Checkout reads `first_order_offer()` and, when the gift applies, sends its code as the
order's coupon (`firstOrderGift.ts`, `useFirstOrderOffer.ts`). The preview, the checkout key
and the order all use the same code, so the three cannot disagree.
- **Read again before sending.** *Confirm* reads the gift once more. A changed or ended gift
  stops the tap, the total updates, and the customer confirms again.
- **A refused gift** (`This offer is for your first order only`, or held by an open card
  payment) shows `giftEnded` and reads the gift again. Nothing is sent without it silently.
- **A read that fails** keeps what the screen shows; the server still decides.

Rules and console: `DISCOUNTS_CAMPAIGNS.md`, *The first-order gift*.
