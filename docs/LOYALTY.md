# Loyalty programme

**Read live 2026-12-28: `loyalty_enabled` is `false`.** An administrator switched
the programme off in the console on 2026-12-27 at 08:35 UTC, so no customer sees
points while it stays off, and both store pages dropped their loyalty text and
picture that day (`OWNER_ACTIONS.md` §104 step 5). Read again 2026-12-31: still `false`, and
`discount_per_point` is now 0.05, so the rebate is 5%. The status line and the table
in §1 below describe the programme as it was while on; re-read the setting before
relying on either.

**Status: LIVE.** The programme is on (`loyalty_enabled`). This is not a dormant
feature waiting to be switched on, and a change here changes what somebody is
charged. *(Corrected 2026-11-26: this said "Points are being earned and spent by
real customers today". Since 2026-09-14 an order records pending points and the
balance moves only when an administrator marks it **Delivered** (last section).
The card-payments gap register records that the live terms text still says points
are added when the order is placed (PG-22) and that nothing moves an order past
Received except an administrator (PG-21), `readiness/20261113-card-payments-gaps.md`. The five accounts
holding points on 2026-09-09 were owner test accounts (§7). Whether any customer
has been credited since 2026-09-14 is a live fact not known from the repository.)*

**Owning document.** `docs/ownership.json` routes changes to loyalty earning,
redemption and configuration to this file, so behaviour and prose move together
(CLAUDE.md §14).

---

## 1. How it works today

| Setting (`app_settings`) | Live value | Meaning |
| --- | --- | --- |
| `loyalty_enabled` | `true` | The programme is on |
| `points_per_riyal` | `1.00` | 1 point per riyal payable |
| `discount_per_point` | `0.10` | Each point is worth 0.10 SAR at redemption |
| `min_points_to_redeem` | `100` | An order uses no points at all when fewer than 100 whole points fit it, so at 0.10 a point an order under SAR 10.00 uses none; see "How many points an order uses" below |
| `loyalty_pickup_only` | `true` (default) | **Pickup only** — see §2 |

**The console asks before the programme switch writes (2026-11-25).** Turning
`loyalty_enabled` on or off from **Admin → Settings → Loyalty Program** now shows a
confirmation first (`loyaltyProgrammeConfirmMessage`, `src/lib/confirmCopy.ts`),
because the switch gates earning and redemption for every customer at once. It
changes only the console: what the switch writes, the defaults and every rule in
this document are unchanged. A manual points adjustment on a customer's ledger is
likewise confirmed and is limited to **1,000 points at a time** by the console
(`MAX_LOYALTY_ADJUSTMENT`, about SAR 100 at the default rate); the database has no
ceiling, so this is a guard against a slipped digit, not a server rule.

**Restricting points to pickup asks too (2026-12-03, audit F-DELTA-12-001).**
Setting **Restrict Points to Pickup Orders** to *Yes* shows a confirmation first
(`loyaltyPickupOnlyConfirmMessage`): from the next order a delivery order neither
earns nor redeems, and the loyalty terms promise notice before a change that
reduces the value of points held. Setting it back to *No* is the safe direction
and writes at once. Console only; what the switch writes is unchanged.

Earning and redemption both live in **two** SQL functions that must agree line
for line:

- **`place_order`** — authoritative. What actually happens.
- **`compute_order_snapshot`** — the preview. What the checkout screen shows
  before the customer commits.

If a rule lands in only one of them, the app shows a price it does not charge.
That is the single most important hazard in this area, and every migration here
carries a test for it.

**Where the balance lives.** `profiles.loyalty_points` is the balance;
`loyalty_transactions` is the append-only ledger behind it (`earn`, `redeem`,
`adjustment`, `expire` and `earn_pending` — the type check admits all five;
`earn_pending` is a recorded promise that is **not** in the balance, §"Points are
earned at DELIVERY"; "append-only" is a grant-level property, customers hold
`select` only, not a trigger), each row carrying `balance_after`. The order keeps its own record
in `orders.loyalty_points_earned` / `_redeemed` / `loyalty_discount_amount` /
`loyalty_awarded_at`.

**How many points an order uses.** Read from the latest `place_order` and
`compute_order_snapshot` on 2026-11-14 (`20260924120000`); both run the same
lines. With the switch on, the app asks for the customer's whole balance; there
is no way to ask for part of it. The server then uses
`least(requested, balance, floor(amount before points / discount_per_point))`
whole points, where the amount before points is the subtotal plus the delivery
fee, less any coupon. If that is fewer than `min_points_to_redeem`, it uses
**none**. So at the live settings an order under SAR 10.00 uses no points
however large the balance, and a SAR 25.00 order with a 15% coupon (21.25)
uses 212 points and leaves 0.05 to pay. A remainder under 1.00 SAR cannot be
paid by card (`docs/PAYMENTS.md` §4).

**The checkout summary shows the same figure.** Until 2026-11-14 it did not:
`computePreviewTotals` took the balance times the point value, capped at the
goods, so a SAR 8.00 pickup order read 0.00 while the server used no points and
charged 8.00 (gap PG-31). It now runs the server's steps in whole halalas.
`previewParity.test.ts` compares it with the real `compute_order_snapshot` for
23 carts. Its fixture is written by `scripts/checkout-preview-parity.sh`, and
`supabase/tests/checkout_preview_parity_test.sql` fails in CI if the server's
answers for those carts ever change, so the two cannot drift apart unnoticed.
When the switch is on and the order is too small for the minimum, the line
under the switch adds "Points can be used when the total before points is
10.00 SAR or more." It names the total, not the order: the server judges the
minimum after any coupon and with any delivery fee, and while no points are
used that is the Total line. Screen readers hear it too, because it is part of
the switch's accessible name. The Arabic is engineering-drafted
(`docs/OWNER_ACTIONS.md` §35). This is on branch
`fix/checkout-points-preview-20261114` — **merged** (the code is on the default
branch: `effectiveLoyaltyRedemption` and `previewParity.test.ts` in
`apps/mobile/src/features/checkout/`, corrected 2026-11-26 from "This is on
branch"). App customers get it only with the `OWNER_ACTIONS.md` §47.17 EAS build
(whether that build has shipped is not known from the repository); the web
checkout at `/app` got it on merge, because a merge deploys the web build
(CLAUDE.md §13).
Whether the minimum should apply to the balance held instead of the points used
is an open owner decision (the payment draft's item 12); it is a server change,
and this one does not make it.

**The summary uses fresh settings (2026-11-17).** The figure above is only as
good as the settings it is computed from, and `CatalogProvider` reads the
settings row once at launch and never again. So until 2026-11-17 an
administrator changing `min_points_to_redeem` or `discount_per_point` while a
customer had the app open left the summary showing a discount the server would
not give. Checkout now re-reads `loyalty_enabled`, `loyalty_pickup_only`,
`min_points_to_redeem` and `discount_per_point` in one query
(`catalog.readLoyaltyRedemption`) when it opens, when the points switch is
turned on, and just before submission; opening and turning the switch on also
refresh the balance (`refreshProfile`). At submission
`decideLoyaltyRedemptionChange` (`checkoutGuards.ts`) recomputes the summary
with the fresh settings for the same cart and the same points asked for. If the
points discount, the points used or the total would differ, the screen takes
the new settings and the order is refused with `loyaltyRedemptionChanged`, in
**either** direction: a lower minimum would spend points the screen said would
not be spent. A failed read changes nothing: `effectiveLoyaltyRedemption` falls
back to the launch-time values exactly, and a row with a missing minimum or
point value counts as a failed read, never as 0. Tests:
`loyaltySettingsReread.test.ts`. The balance is not re-read at submission, so
points spent on another device after the switch was turned on are still a
narrow residual. Branch `fix/checkout-loyalty-settings-reread-20261117` is **merged** (`decideLoyaltyRedemptionChange` is in `checkoutGuards.ts`; corrected 2026-11-26); app customers get it with the
`OWNER_ACTIONS.md` §47.17 EAS build, `/app` on merge (CLAUDE.md §13).

**Effective rate.** Earning 1 point per riyal and redeeming each at 0.10 SAR is a
**10% rebate**. The QSR norm is 1–5%. That is a pricing decision, not an
engineering one, and it is one settings change whenever the owner wants it.

**Points are earned on an ELIGIBLE BASE, not on the payable total** — changed by
`20260908120000`, see §3. The base is the sum of order lines whose product still
earns, reduced by the pro-rata share of any coupon and redemption, clamped to
what is payable. It is VAT-inclusive, because prices here are; it excludes the
**delivery fee**, which is not merchandise.

---

## 2. Pickup only (`loyalty_pickup_only`, default TRUE)

> **LIVE IN PRODUCTION since 2026-09-09 05:50:16 UTC.**
> `20260907120000_loyalty_pickup_only` was applied on explicit owner approval
> (live version `20260909055016`, `docs/MIGRATIONS.md` ledger row 82). Because
> the setting defaults TRUE, **applying it WAS the behaviour change** — delivery
> stopped earning and stopped being redeemable at that moment, with no further
> step. Verified live: a 74.00 pickup cart previews 74 points, and redeeming 500
> gives a 50.00 discount. The delivery half is covered by the local suite rather
> than a Production order, for the reason given in §6.
>
> **The customer-facing terms HAVE now caught up — `offers_loyalty_terms` v2.2,
> effective 9 September 2026, published live the same day.** Both halves state
> the rule: *"Points are earned on PICKUP orders only"* and *"Points can be spent
> on PICKUP orders only."* The bare redemption sentence that was misleading on
> delivery is gone. Record and verification: §7.

**The rule.** While this setting is on, a **delivery** order neither earns points
nor may redeem them. A **pickup** order does both, exactly as before.

The order still succeeds. The rule withholds points; it does not refuse the
customer's dinner.

**Why.** Loyalty is being used as a pickup incentive — pickup costs the business
nothing to fulfil, and it is the channel the owner wants to grow. The closest
Saudi analogue, KUDU, runs the softer version of the same idea (double points on
pickup and dine-in rather than none on delivery); the owner chose the stricter
form deliberately.

**What it costs, measured rather than guessed.** At the time the rule was
written, delivery accounted for **1,364 of 8,654 points ever earned (16%)** and
had been redeemed against **zero times**. The change removes a sixth of earning
and none of the observed redemption behaviour.

**Where it is enforced.**

| Layer | File | What it does |
| --- | --- | --- |
| Database (authoritative) | `supabase/migrations/20260907120000_loyalty_pickup_only.sql` | Derives `v_loyalty_channel_ok` once per call in **both** functions, and gates the redeem branch and the earn branch on it |
| Checkout preview | `apps/mobile/src/features/checkout/previewTotals.ts` | Mirrors the rule so the screen cannot show a discount the server will refuse |
| Checkout screen | `CheckoutScreen.tsx` · `view/LoyaltyChannelNote.tsx` | Replaces the redeem toggle with an explanation on a delivery order |
| Admin | `src/components/admin/SettingsPanel.tsx` → Settings → Loyalty Program | Turns the rule off and on |

**Failing closed is deliberate.** Every reader defaults the setting to `true`
when it is absent — the column default, `mapLoyaltySettings` in both apps, and
`computePreviewTotals`. A project that has not run the migration, or a settings
row that failed to load, therefore **under-promises**: it withholds an offer
rather than making one the server will not honour.

**The customer is told, not shown a silent zero.** A delivery customer holding a
redeemable balance sees *"Points are earned and redeemed on pickup orders only"*
together with their balance and *"Your points are safe — switch to pickup to
spend them."* Hiding the row was the alternative, and a customer who sees nothing
where their points used to be reads it as the app having lost them.

> **The Arabic copy is engineering-drafted and has not had a native read.** Same
> caveat as the delivery `ready` push copy (`docs/OWNER_ACTIONS.md` §26).

**Turning it off.** Admin console → Settings → Loyalty Program → *Restrict Points
to Pickup Orders* → **No**. It takes effect on the next order; both functions
read the setting per call, which the SQL suite pins by flipping it mid-test.

**Changing it while a customer is mid-checkout is safe, and that took a fix.**
`CatalogProvider` maps the settings row once, at launch; its foreground refresh
reloads availability, modifier availability and branches, and **not** settings.
So a customer whose app loaded while the rule was OFF would keep seeing a
delivery redemption after it was turned ON, submit the points, and be charged
more than the screen showed — the one direction this codebase treats as never
acceptable (see the comp equivalent in
[`DISCOUNTS_CAMPAIGNS.md`](DISCOUNTS_CAMPAIGNS.md)).

Checkout therefore re-reads the setting immediately before submitting and
hands the answer to `decideLoyaltyChannelChange` (`checkoutGuards.ts`), which
mirrors `decideCompChange`'s asymmetry. Since 2026-11-17 the read is
`catalog.readLoyaltyRedemption`, which takes the other three redemption settings
in the same query and is also made when checkout opens and when the points
switch is turned on; the rest of the redemption has its own guard (§1). It was
`catalog.readLoyaltyPickupOnly`, one column at submission only:

| Situation | Outcome |
| --- | --- |
| The rule closed **and** points were being spent | Correct the screen and **refuse this submission** — the customer sees the real total before committing |
| The rule closed while nothing was being spent | Correct the screen only; nothing was promised |
| The rule **opened** | Correct the screen only; charging less than displayed breaks nothing |
| Unchanged, or the read failed (`null`) | Do nothing — the server is the authority, and a flaky network must not refuse a valid order |

The last row is the weaker side of the trade: a stale `true` that could not be
re-read is the overcharge case. It is accepted for the same reason
`decideCompChange` accepts it — the window is an administrator toggling a setting
mid-checkout, and refusing orders on every failed read costs more than it saves.
Found in review on PR #334.

**What it does NOT change.** Comped customers still earn and redeem nothing on
either channel (the comp branch already refused both). Coupons are untouched —
the rule is about points, not about discounts. The redemption floor
(`min_points_to_redeem`) still applies on pickup.

---

**If this setting is ever turned off:** points spent on a delivery order do not count as a
discount against the branch's delivery minimum; a promo code or gift does (`20261231120000`,
2026-12-30). Decide whether they should before turning it off.

## 3. Per-item exclusion (`products.earns_loyalty_points`, default TRUE)

> **LIVE IN PRODUCTION since 2026-09-09 06:20:00 UTC.**
> `20260908120000_loyalty_item_exclusion` was applied on explicit owner approval
> (live version `20260909062000`, `docs/MIGRATIONS.md` ledger row 83).
>
> **Applying it excluded nothing, and that is the design** — the column defaults
> TRUE and 0 of 61 products carry FALSE. Unlike §2, nothing changed for any
> customer at the moment of apply. **An administrator excluding an item is the
> behaviour change**, and it takes effect immediately for orders placed after it.
>
> **The checkout figure is NOT visible yet.** `preview_loyalty_points` is live,
> and the client half is merged and wired — `services/api.ts`, `CheckoutScreen`,
> `TotalsCard` — but the "You'll earn N points" line reaches customers only in
> the next EAS build (X2). Applied is not delivered.

**The rule.** With the flag off, **ordering that item earns nothing**. Points may
still be **spent** on an order containing it — the owner's wording, and what
makes this earn-side only.

**Where an administrator sets it.** Admin console → Menu → the star control on
each product row. It writes **one column** through `setProductEarnsPoints` and is
deliberately **not** part of the product edit modal: `productToDbUpdate` omits the
flag, exactly as it omits `is_active`, so that correcting a price cannot silently
restore earning on an item somebody zeroed. `productEditMapper.test.ts` pins the
omission with a fixture that carries `earnsLoyaltyPoints: false`.

**A Lazywait re-import cannot undo it.** `import_lazywait_catalog` updates and
inserts products with explicit column lists that do not name this column. That is
true by construction rather than by intent, so
`loyalty_item_exclusion_test.sql` §8 asserts it.

### The formula, because a future reader will get it wrong

```
eligible   = Σ line_total  where products.earns_loyalty_points
earn_base  = eligible − round((coupon + loyalty_discount) × eligible / subtotal, 2)
earn_base  = greatest(0, least(earn_base, total))
points     = floor(earn_base × points_per_riyal)
```

The **pro-rata** term is the part worth understanding: coupons and redemptions
are order-level, so the eligible lines carry their share. Without it, an excluded
item would absorb the whole discount and shield the eligible ones.

### Two consequences, stated rather than discovered later

**The comp no longer protects itself.** A comped order used to earn nothing *for
free*: points were `floor(v_total × rate)` and `v_total` is zeroed for a comp. An
eligible base is built from line prices, which a comp does not touch — so without
a guard a free order would start earning. Both a `not v_is_comp` condition **and**
the `least(…, v_total)` clamp are present, and the suite pins each separately.

**The delivery fee stops earning**, accepted by the owner on 2026-09-07. The fee
is not a line, so it is never in `eligible`; it stays in `total` and can only
lower the clamp. While §2's pickup-only rule is on this is a **no-op** — an
earning order is a pickup order, whose fee is 0 — so it is observable only if
that setting is turned off.

## 3a. Telling the customer what they will earn

Checkout shows one line, **"You'll earn N points with this order"**, below the
total. No per-item breakdown, per the owner's instruction.

**The figure is fetched, not computed.** `preview_loyalty_points` is a narrow
`SECURITY DEFINER` RPC that takes the customer from `auth.uid()` — never a
caller-supplied id — and returns only `loyalty_points_earned`,
`loyalty_points_redeemed`, `loyalty_discount_amount` and `total`.

Why an RPC rather than client arithmetic: the earning rule already lives in two
SQL functions that must agree, and a third copy in the client would be a number
that drifts from the points actually granted — while also having to absorb §4's
expiry and §5's multipliers. And why a wrapper rather than exposing the snapshot:
`compute_order_snapshot` is `service_role`-only because it trusts a
caller-supplied `p_customer` with no check, so opening it would let anyone read
another customer's name, phone and address snapshot. That boundary is asserted by
both the migration and the suite.

It **never blocks an order**: any failure renders nothing, the same rule
`refreshAvailability` follows. The line is hidden at 0 points, because an item may
legitimately earn nothing.

## 3b. Points held by an open card checkout — APPLIED 2026-11-22

`supabase/migrations/20261019120000_loyalty_points_reservation.sql`
(`docs/MIGRATIONS.md` §72). **Applied to Production on 2026-11-22** (live
version `20261122070659`). The message a customer sees for the new refusal ships
with the next EAS build; until then the generic apology shows.

**The problem.** A card order is priced when its checkout session opens and
debits its points only when the payment is confirmed, up to an hour later.
Nothing held those points in between, so the same balance could pay for a cash
order and the card order, or for two card orders, and the second order kept
its full discount for points that were no longer there. Cancelling such an
order then refunded points it had never taken. Four high audit findings,
all reproduced on the chain; reachable only once card payments are on.

**The rule.** Points a card checkout will redeem are **held** for as long as
its payment can still be captured: the session is unpaid and inside its
30-minute window, or it holds a payment attempt that has not expired (up to 60
minutes), or Moyasar has already reported the payment and the order is not yet
written. `loyalty_points_reserved` computes it, from the same columns the
payment path acts on.

| Where | What it does with held points |
| --- | --- |
| Cash order (`place_order`) | Refuses a redemption that would dip into them: P0001, hint `loyalty_points_reserved`. The customer sees `errOrderPointsReserved`, "Some of your points are held by a card payment that is still open. Turn off points for this order, or try again once that payment is finished." (Arabic engineering-drafted, needs a native read), from the next EAS build; the generic apology before it. With nothing held, nothing changes |
| A second card payment (`begin_session_attempt`) | Refuses to open the attempt, as it already did for a live session, now also for an expired session whose attempt is still live. The app shows `payFailed`, unchanged |
| Points-covered checkout (zero total) | Refused like a cash order. Since `20261205120000`: a same-key retry whose order already exists gets the settled session back instead of this refusal, and a balance that fell since pricing says "Your loyalty points balance changed" (hint `loyalty_balance_changed`) rather than blaming a card payment |
| The card order being paid | Never refused: the money has been taken. It debits what the balance still holds, writes **that** to `orders.loyalty_points_redeemed`, and records any difference in `loyalty_redemption_shortfalls` for an administrator to review. The discount stays as charged. **Confirmed as the rule by the owner on 2026-12-02** (audit item 10, H04): recorded, not refused |
| Cancellation (`admin_set_order_status`) | Refunds what the order's `redeem` ledger rows took, less any redemption refund already made, the way the earn reversal already reads `earn` rows. It no longer reads `orders.loyalty_points_redeemed`. Since `20261208120000` a give-up return counts as already made, so a given-up order that is later cancelled gets nothing twice |
| Give-up (`return_order_give_up`, since `20261208120000`) | When the system gives up on a paid order in `received` (the branch never got it and the customer's resends are spent), the same ledger-netted figure comes back at once as one row, "Order not placed redemption refund: restored=N", and the coupon use is returned. See §3c |

Because checkout sends the whole balance when points are on (§7 item 3), a
customer with a card payment still open will usually be refused points on a
cash order rather than given fewer. That is deliberate: a discount quietly
smaller than the one chosen is a price change. The refusal ends when the card
payment finishes, fails or expires.

**Unchanged:** pickup-only (§2), exclusion (§3), multipliers (§5), comp members
and the `earn_pending` promotion. Their suites run unchanged against the file.

## 3c. Points come back when an order is given up — owner decision 2026-12-03 (`20261208120000`, applied 2026-12-03)

**The decision (PG-15, PG-30).** When the system gives up on a paid order — the
branch never received it, and the customer's three resends are spent — the
points it spent and its coupon use come back at that moment. Before this only an
administrator's cancellation returned them, although the terms promise spent
points back in full. A 0.00 order paid entirely by points is covered too: it gets
no card refund, so its points were never returned at all.

**How.** A BEFORE UPDATE trigger on `orders`, `return_order_give_up()`, fires
when the order reaches the point where `order_refund_due()` holds with the
refund state and the total set aside. It restores what the order's `redeem`
rows took, less any earlier restoration, gives back the coupon use once, and
stamps `orders.give_up_returned_at`. A progressed order is left alone, because
staff are fulfilling it by hand (its refund enrolment is undone for the same
reason), and a cancelled order keeps its own return.

**After it.** A given-up order cannot be moved forward or sent to the branch
again (`guard_order_progress_refund`): its customer was told it was not placed
and its points are back. Cancelling stays open and returns nothing twice. The
pending earn is never promoted, since delivery is refused.

**Not changed:** the card refund itself, the money path (`place_order`,
`compute_order_snapshot`), and a cash order (never `paid` before delivery). The
customer's "Your payment will be refunded automatically" line on a 0.00 order is
an app string and is still wrong for that case.

Suite: `supabase/tests/order_give_up_returns_test.sql`.

## 3d. The first-order gift's order earns nothing — owner request 2026-12-31 (`20261231150000`, applied the same day 05:51 UTC)

An order that uses the first-order gift (a code with `coupons.first_order_only`) earns **0** points.
The checkout shows no "You'll earn" line for it, because the figure comes from the same function.
The customer's next pickup order earns as usual, and an order with an ordinary promo code still
earns on what is paid.

Spending points on a gift order: §3e.

**The published terms say this since v2.3** (2026-12-31 05:59 UTC, §7). Steps: `OWNER_ACTIONS.md` §118. Migration:
`MIGRATIONS.md` §111. Suite: `supabase/tests/gift_order_earns_no_points_test.sql`.

## 3e. Points and another discount are never used together — owner rule 2026-12-31 (`20261231160000`, applied the same day 05:58 UTC)

The owner's words: points cannot be used with any other discount, a promo code, a campaign or
anything else. One order has the points discount or another discount, never both.

- **Server.** `place_order` and `compute_order_snapshot` refuse an order that would spend points and
  has a promo code or gift discount: *"Loyalty points cannot be used with another discount."* The
  `campaigns` discount table is not read when an order is priced. If it ever is, its amount must
  go through the same check.
- **App (the next store version, and the web app on merge).** While a gift or a promo code gives a
  discount, checkout shows a note in place of the points switch: points can't be used with another
  discount, and the balance is safe. It sends no points (`CheckoutScreen.tsx`, `previewTotals.ts`).
- **Version 1.2.0 and older** still offer the switch. An order with both is refused with the app's
  general error, and nothing is charged. It works once the points switch is off.
- **The gift goes on by itself**, so a customer who still has it cannot spend points on that order.
- **Earning does not change:** an order with an ordinary promo code earns on what is paid; one with
  the gift earns nothing (§3d). A points multiplier (§3c) is not a discount.

The Arabic lines are engineering-drafted. Migration: `MIGRATIONS.md` §112. Suite:
`supabase/tests/no_points_with_another_discount_test.sql`.

## 4. Expiry — a fixed calendar reset (`loyalty_expiry_enabled`, default OFF)

> **THE MECHANISM IS LIVE IN PRODUCTION since 2026-09-09 06:53:34 UTC. EXPIRY IS
> NOT.** `20260909120000_loyalty_expiry` was applied on explicit owner approval
> (live version `20260909065334`, `docs/MIGRATIONS.md` ledger row 84).
>
> **Applying it expired nothing, and that was measured rather than assumed:**
> 5 409 points across 5 customers unchanged, 111 ledger rows, **0** rows of type
> `expire`. `loyalty_expiry_enabled` is false and `loyalty_expiry_next_run_on` is
> null.
>
> **The nightly job exists and does nothing.** `loyalty-expiry` runs at
> `20 0 * * *` (03:20 Riyadh). It was proven inert rather than trusted — the
> driver was invoked directly and returned `{"ran": false, "reason": "disabled"}`,
> with nothing moved afterwards. It is callable by neither `anon` nor
> `authenticated`.
>
> **The retroactivity guarantee holds on today's calendar:** from 2026-09-09 a
> 1-January annual anchor resolves to 2027-01-01, a monthly one to 2026-10-01 —
> both strictly future. Turning expiry on does not wipe anybody on the spot.
>
> **⚠️ STILL NOT LAWFUL TO ENABLE — but the blocker has changed, and the change
> matters.** `offers_loyalty_terms` **v2.2** (2026-09-09) now covers expiry: it
> states truthfully that points do not currently expire, and pre-announces the
> mechanism and the promise of advance notice. **That closes the "the terms are
> silent" objection and starts the notice clock. It does not close the other
> two.** Before enabling, both of these still have to happen:
>
> 1. **Actual advance notice**, with a reasonable period to spend — the document
>    promises it, and publishing the *promise* is not performing it.
> 2. **The acceptance question**, which is counsel's call and is unresolved: KSA
>    guidance expects forfeiture terms to be accepted through a click-wrap
>    mechanism, and **nothing records that a customer accepted a version**
>    (§7). `requires_acceptance` is still `false` on the live row.
>
> Applying the migration made the mechanism exist; v2.2 made it describable;
> neither makes it lawful to switch on. Tracked at `OWNER_ACTIONS.md` §33.

**The rule.** Everybody's points expire together, on a date the administrator
sets, rather than each batch ageing out on its own anniversary. That is the
owner's choice: *"let me decide the validity period from portal, but fixed
calendar reset"*.

**This is the only part of the loyalty system that destroys customer value**, so
read the guarantees before changing anything in
`20260909120000_loyalty_expiry.sql`.

| Guarantee | How it is enforced |
| --- | --- |
| **Off by default** | `loyalty_expiry_enabled` is FALSE, and the driver returns before reading a single profile row |
| **Never retroactive** | The driver acts only on `loyalty_expiry_next_run_on`, which is always computed **strictly in the future**. The column is **system-owned**: a trigger recomputes it whenever expiry is enabled, the schedule changes, or a caller supplies a value of its own — see below |
| **Idempotent** | The settings singleton is locked `FOR UPDATE` and the date advances in the same transaction, so a second tick sees nothing due |
| **Auditable** | One ledger row per customer — type `expire`, negative `points`, `balance_after` 0 — readable by that customer under the existing RLS policy |
| **Survives a missed day** | The test is `current_date >= next_run_on`, so a job that fails on the day catches up the next day instead of skipping a cycle |

### Settings

| Column | Meaning |
| --- | --- |
| `loyalty_expiry_enabled` | Off by default |
| `loyalty_expiry_anchor_month` / `_day` | The reset date. Day is capped at **28** — there is no 31st of February, and a reset that slides or throws once a year is worse than a range that cannot express the problem |
| `loyalty_expiry_period_months` | **1, 2, 3, 4, 6 or 12 only.** Anything else makes the reset depend on an arbitrary epoch year: "every 24 months from 1 January" is a fixed date in *alternating* years, and which years depends on when somebody first enabled it. A divisor of 12 repeats identically every year |
| `loyalty_expiry_next_run_on` | **System-owned, read-only to the admin form.** `loyaltyPatchToDb` deliberately omits it, so a stale form value cannot schedule a wipe |

Set from **Admin → Settings → Loyalty Program → Points Expiry**.

**Turning expiry ON asks for confirmation (2026-11-25).** The console shows a
warning before the switch writes: on the reset date every customer's points are set
to zero, and the loyalty terms promise advance notice. Turning it off does not ask.
The prompt does not make enabling lawful or ready: §7 still decides that.

### The customer is told before it happens

The Profile screen shows *"Your points expire on 1 January 2027"* — but only when
expiry is on, a reset is scheduled, **and** the customer has points to lose.
`loyaltyExpiry.ts` holds that decision as a pure function with its own tests,
because each of the three silences exists for a different reason and "0 points
expire on…" would make the warning worthless for the customers it is for.

### What this step deliberately does NOT do

- **No push reminder.** An "expiring soon" notification is a change to live
  customer messaging and is its own owner approval (CLAUDE.md §7 and §5). The
  Profile date is the notice this step ships.
- **No expiry of the existing balances.** The current points ride to the first
  configured reset. Dropping them would be a live data write needing approval and
  buys nothing.
- **It does not make expiry lawful to enable.** See §7 — expiry needs updated
  T&Cs and an acceptance moment first. The mechanism existing is not permission
  to switch it on.


### The reset date is system-owned, and that took two goes to get right

`loyalty_expiry_next_run_on` is the date the nightly job acts on. It is an
ordinary column on a table administrators may update, so **nothing at the grant
level stops one writing to it** — by hand, by SQL, or by a request that names
the column. If a past date can be stored, the next tick zeroes every balance in
the system.

The first version guarded the obvious path: the trigger recomputed on the
`false -> true` enable transition and whenever an anchor field changed. That was
found by mutation testing, and case 3c pins it.

**Review found the steady state still open.** With expiry *already* enabled,
`update app_settings set loyalty_expiry_next_run_on = <a past date>` made every
one of those conditions false — no transition, no anchor change, and the value
supplied was not null — so it simply stuck. It was reproduced against a chain
database before being fixed, not argued about.

The rule now is that the trigger recomputes whenever the caller's value differs
from the stored one: whatever was supplied is discarded and the date is
re-derived from the anchor settings, which are the administrator's actual knobs.
Case 3d pins it, and removing the guard kills that case and no other.

Two details worth keeping:

- **The recompute is conditional on the value having changed, not
  unconditional.** `loyalty_next_expiry_on` always returns a date strictly after
  the one it is given, so recomputing on every update would push the reset a
  whole cycle into the future if an administrator happened to save an unrelated
  setting on the due date itself — silently skipping a reset rather than running
  it.
- **The trigger does not fight the driver.** `run_loyalty_expiry()` advances the
  same column, using the identical `loyalty_next_expiry_on(current_date, ...)`
  expression the trigger recomputes with, so the two land on the same value.
  Case 3e asserts that rather than assuming it.

The generalisable lesson, which is the same one case 3c taught one level down:
**fixing the transition path does not protect the steady state.** A column the
system owns has to be owned on every write, not on the interesting ones.

### Two staleness bugs in the same review, both about a date nobody re-read

Both were the same shape — a value generated by the server, displayed from a
snapshot taken before it existed.

- **The customer's warning.** `CatalogProvider` loads settings once at mount and
  its foreground refresh covers availability and branches only, so a session
  left open across an administrator enabling expiry would keep reporting
  `expiryEnabled: false` forever — and the customer would lose points having
  been shown no notice, which is the one thing this screen exists to prevent.
  Profile now re-reads the two expiry columns on focus (`readLoyaltyExpiry`),
  the same narrow shape as the pickup-only re-read checkout uses. A failed read
  keeps whatever is on screen: never invent a date, never erase one because the
  network blinked.
- **The administrator's confirmation.** `loyaltyPatchToDb` deliberately omits
  the reset date, so the local copy is wrong the moment the schedule changes —
  after a first enable the panel showed `—`, and after a period change it showed
  the previous date. `flushSettings` now re-reads the row when a patch touched
  any of the four schedule keys, so the date shown is the one the server
  computed. That date is when every balance goes to zero; showing a stale one is
  worse than showing none.

## 5. Campaign multipliers (`loyalty_multipliers`)

> **LIVE IN PRODUCTION since 2026-09-09 07:14:29 UTC — and this completes the
> loyalty series.** `20260910120000_loyalty_multipliers` was applied on explicit
> owner approval (live version `20260909071429`, `docs/MIGRATIONS.md` ledger row
> 85).
>
> **Applying it changed nothing, and that was proven arithmetically rather than
> by the row count.** The table is created EMPTY, `loyalty_multiplier_for`
> returns exactly **1**, and the same pickup cart returns figures **identical to
> §3** — 74.00 earning 74, redeeming 500 giving 24.00 earning 24. With no
> campaign the weighted sum equals the eligible sum, so the ratio cancels. **An
> administrator creating a campaign is the behaviour change.**
>
> **Customers cannot read the campaign list, and cannot ask about it either.**
> The table's select policy is `is_staff()`, and `loyalty_multiplier_for` is
> revoked from `anon` **and** `authenticated` — verified live for both. That
> second half matters: the resolver takes `p_at`, so a grant to `authenticated`
> would let a customer probe next month's multiplier and enumerate hidden
> campaigns one call at a time.
>
> **No client change was needed**, which is §3 paying off: the checkout figure
> comes from `preview_loyalty_points` through `compute_order_snapshot`, so it
> follows a campaign automatically.

**The rule.** A campaign multiplies what an order **earns**. It never changes
what an order **costs**, and it can never reduce earning — the CHECK is
`between 1 and 10`.

Set from **Admin → Settings → Loyalty Program → Points Campaigns**.

**A campaign goes with what it is scoped to.** `product_id`, `category_id` and
`branch_id` are all `on delete cascade`, so deleting a product, a category or a
branch deletes the campaigns scoped to it, with no history. The console's
product-delete confirmation says so (it names "any points campaign for it",
`src/lib/confirmCopy.ts`); a product can be switched off per branch in the branch
policies panel, but there is no single switch for every branch, so delete is the
only one-step way to take one off the whole menu (audit finding F-TAA4-004;
corrected 2026-12-10, audit F-DELTA-19-004). **The category-delete confirmation
says the same since 2026-12-15** (audit F-DELTA-14-002): it warns that any points
campaign for the category is deleted too and cannot be restored
(`deleteCategoryConfirmMessage`, `src/lib/confirmCopy.ts`). Until then it named
only the products that go with the category. The menu editor's add/edit product
and category forms, which were English in the Arabic console, follow its
language since the same day (audit F-X14-006, `docs/OWNER_ACTIONS.md` §86); no
field, rule or confirmation changed with them.

### Why a separate table from `campaigns`

`campaigns` is discount-shaped: its `type` CHECK admits only
`percentage`/`fixed`/`free_delivery`, `campaigns_percentage_range` caps a value
at 100, and `max_discount_amount` describes money off. A points multiplier is
none of those — and that feature is blocked on eight unanswered business
questions with no UI at all. Borrowing its *shape* is free; inheriting its
blockage would have meant this step could not ship either.

### The bounds are the safety feature

- **Below 1 is refused.** It would be a second, silent way to reduce earning, and
  §3 already owns that question. Two mechanisms for one outcome is how an item
  ends up mysteriously earning nothing.
- **Above 10 is refused.** 2 and 1.5 are the real cases. The ceiling turns a
  slipped decimal point into a rejected insert rather than a very expensive
  weekend.

The panel states the bounds in Western digits in both languages, «المضاعف (1-10)»
and «المضاعف يجب أن يكون بين 1 و10.», since 2026-12-16 (audit F-X14-011); they
were written in Arabic-Indic digits beside Latin-digit figures. The Settings
panel's «يوم التصفير (1-28)» and the menu editor's image-size limit changed the
same way.

Every points figure a person reads is grouped with a Latin comma in both
languages since 2026-12-16 («1,234»), through the shared `formatCount`
(`design-system/money.ts`): the app's balance on Profile, points earned on the
receipt and at checkout, points available at checkout, and the console's ledger,
tiles and adjustment confirmation. Display only: what is stored and sent stays
a plain number.

### How it composes — the ordering is the whole risk

Earning already survived three rules: the channel gate, the per-item exclusion,
and the clamp to the payable total. **A 2x campaign legitimately exceeds the
order total**, so multiplying *before* `least(v_earn_base, v_total)` would let
the clamp silently cancel the campaign. The multiplier is therefore applied
**after** the clamp, as a ratio:

```
eligible  = Σ line_total                       over earning lines
weighted  = Σ line_total × multiplier_for_line over the same lines
earn_base = clamp(0, min(eligible − pro-rata discounts, total))     [§3]
points    = floor(earn_base × (weighted / eligible) × points_per_riyal)
```

Every §3 guarantee survives: a comped order still has `earn_base` 0 and earns 0
whatever is live; the delivery fee is still absent from `eligible`; and **a cart
with no campaign has `weighted = eligible`, a ratio of exactly 1, and therefore
points arithmetically identical to §3.** That last property is the most important
thing in the feature and the suite asserts it against §3's own figures.

### Which campaign wins

Overlap is **allowed** — a house-wide 1.5x plus a 2x on one product is a
reasonable thing to run — so instead of forbidding it, resolution is
deterministic: most specific scope first (product → category → branch →
house-wide), then the larger multiplier, then the older row. Exactly one applies
to any line.

### Checkout needed no change, and that is §3a paying off

The "You'll earn N points" line comes from `preview_loyalty_points`, which calls
`compute_order_snapshot` — so it shows the campaign figure automatically. Had the
client been given its own copy of the earning rule, this step would have needed a
fourth mirror of it.

Customers never read `loyalty_multipliers`: the select policy requires
`is_staff()`. They see the result, not the campaign list.

**And they cannot reach the same information through the resolver either**,
which is where the first version leaked it. `loyalty_multiplier_for` was granted
to `authenticated`, and it takes `p_at` — so a customer could ask what the
multiplier on a given product will be *next month* and enumerate targeted,
not-yet-started campaigns a probe at a time, recovering exactly what the select
policy withholds. It is now granted to `service_role` only. Nothing legitimate
lost access: `place_order`, `compute_order_snapshot` and `preview_loyalty_points`
are all `security definer` owned by the same role that owns the resolver, so
they call it as the owner rather than through the caller's grants. Case 11b
asserts a customer session is refused. Review caught it on #338, and the
generalisable form is worth keeping: **a protection one object provides and a
helper undoes is not a protection** — check the grants on every function that
reads a policy-protected table, not just the table.

### Scope is set from the panel, not only from the resolver

The resolver has always supported branch, category and product narrowing, and
the headline use case for this feature — *"double points on burgers this week"*
— depends on it. The first version of the admin form omitted the controls, so
every campaign it could create was house-wide and the per-line behaviour was
unreachable without direct database calls. The form now carries three optional
selects, and the list carries a **Scope** column: a table showing two rows both
called "Double points" with no way to tell which is the burgers-only one is
worse than no table. `scopeLabel` renders names rather than ids, and a narrowing
whose target has been deleted shows `(deleted)` rather than an empty cell —
because an empty cell reads as *everything*, which is the opposite of what a
narrowed campaign does.

**The list's dates are Riyadh calendar dates (since 2026-11-12).** PostgREST
returns `starts_at` and `ends_at` in UTC, the Production session zone, and the
list sliced that string. A campaign starting at midnight Riyadh is 21:00 UTC the
day before, so it was listed as starting a day early. Only the display changed
then, and the resolver compares instants, not dates. **Since 2026-12-15 the
form reads what the administrator types as Riyadh time** (audit F-X14-014),
whatever zone the browser is in, so the form and the list agree; it used to
read the browser's own zone. The 2026-11-11 assessment read
Production read-only and found 0 campaigns, so no live campaign was shown wrong.

## 6. Testing

| Suite | Covers |
| --- | --- |
| `supabase/tests/loyalty_pickup_only_test.sql` | The channel rule end to end: earn, redeem, the balance never moving on delivery, **preview vs actual on both channels**, the setting being live in both directions, and composition with the comp rule |
| `apps/mobile/src/features/checkout/previewTotals.test.ts` | The client mirror, including the fail-closed default, whole points and the redemption minimum |
| `apps/mobile/src/features/checkout/previewParity.test.ts` · `previewParity.fixture.json` | The client mirror against the **real** `compute_order_snapshot`: 23 carts (points on and off, balances under and over the minimum, totals around SAR 10.00, a 15% coupon, delivery, a comp), every amount equal. Regenerate the fixture with `bash scripts/checkout-preview-parity.sh` |
| `apps/mobile/src/features/checkout/loyaltySettingsReread.test.ts` | Checkout's fresh redemption settings: the four-column read, a row with a missing minimum or point value treated as unread (never as 0), the fallback to the launch-time values, the summary computed from the fresh values, and a submission refused when they would change the points figures in either direction |
| `supabase/tests/checkout_preview_parity_test.sql` | The server half of that check: the same carts through `compute_order_snapshot` and `place_order`, which must agree, reduced to a digest that must match the fixture's. A server change that moves any of these totals fails here first |
| `apps/mobile/src/features/checkout/checkoutGuards.test.ts` | `decideLoyaltyChannelChange` — all four outcomes of the rule changing mid-checkout |
| `src/lib/loyaltyRulesSummary.test.ts` | The admin "rules in force" summary: silent when the programme is off, flags only the rules that REMOVE value, never prints a bare `null`, and writes its Arabic with the console's Latin digits («نقطة لكل 1 ريال», not «١»; audit F-X14-011, 2026-12-15) |
| `supabase/tests/loyalty_multipliers_test.sql` · `loyaltyCampaignState.test.ts` | Campaigns: neutral when empty, **identical to §3 with none live**, clamp-safe (points may exceed the total), specificity, windows, branch scope, composition with the channel gate and the comp, preview parity, and the bounds |
| `supabase/tests/loyalty_expiry_test.sql` · `loyaltyExpiry.test.ts` | Expiry: off by default, never retroactive (a hand-written past due date on enable, **and** a direct write while already enabled), the trigger and driver converging on one date, once per reset, a missed day caught up, one auditable row each, and when the customer is told nothing |
| `supabase/tests/loyalty_item_exclusion_test.sql` | The eligible base end to end: mixed carts, earn-side-only redemption, pro-rata sharing, the comp trap, preview/actual parity, the PII boundary, the delivery fee, and the importer |
| `src/lib/mappers.test.ts` · `productEditMapper.test.ts` | The admin mappers read and default both columns, and the generic edit contract carries neither |
| `supabase/tests/loyalty_reason_history_safe_test.sql` · `loyalty_reason_no_order_number_test.sql` | Ledger-reason semantics (pre-existing) |
| `supabase/tests/loyalty_earn_on_settlement_test.sql`, `supabase/tests/loyalty_earn_snapshot_path_test.sql` | The deferred-earning rule on both order-creation paths (last section): `earn_pending` at creation, the credit on delivery. Their frontend mirror is `loyaltyEarnState` (`apps/mobile/src/features/orders/`) |
| `supabase/tests/loyalty_points_reservation_test.sql` | §3b: held points refused to cash, to a second card attempt and to a points-covered checkout, for exactly as long as the hold lasts; a card order that finds its points gone records the debit and the shortfall; cancellation refunds the ledger, netted |

Two guards are worth knowing about because they caught real mistakes while this
was being written:

1. **The migration verifies itself.** Its closing `DO` block counts
   `v_loyalty_channel_ok` in each function's `prosrc` and **raises** unless both
   carry four references. A gate applied to one function refuses to apply at all.
2. **Section 4 of the SQL suite compares preview against actual** for the same
   cart on both channels. Deliberately mutating `compute_order_snapshot` to
   ignore the setting — while leaving the reference count at four, so guard 1
   still passes — fails there with *"delivery preview/order earned 69/0"*.

Run the whole chain locally before pushing:

```
PGHOST=/tmp PGPORT=55432 PGUSER=postgres PGPASSWORD=postgres PGDATABASE=postgres \
  bash .github/sql-ci/run.sh
```

---

## 7. The customer-facing terms — v2.2, published 2026-09-09

> **Superseded in part, 2026-11-26.** This block is the 2026-09-09 record. Its
> claim that "the code and the document now agree" stopped being true on
> 2026-09-14, when earning moved to delivery (`20260918120000`, applied that day;
> `20260921120000` for the second order-creation path): v2.2 says points are
> added when the order is placed and the balance updates immediately, and the
> database now records `earn_pending` and credits on **Delivered** only — cash
> always, online only when paid. The register tracks it as PG-22 (and PG-21: no
> mechanism moves an order to Delivered but an administrator).
> Rewriting the live terms is an owner decision and a CLAUDE.md §5 write; whether
> the live text was changed is not known from the repository. The passages
> below that say "placed" quote what the terms said when written.
>
> **v2.2 IS LIVE and the code and the document now agree.** Published
> 2026-09-09 07:56:15 UTC on explicit owner approval ("update the loyalty terms
> to v2.2"), effective 9 September 2026, active, `requires_acceptance` still
> **false**. It closes `OWNER_ACTIONS.md` §32 and covers all four loyalty
> switches in advance of three of them being used.
>
> **What changed, and why each line is there:**
>
> | Change | Why |
> | --- | --- |
> | *"Points are earned on PICKUP orders only. A delivery order does not earn points."* | §32 item 1 — defines the "eligible" the old text never defined |
> | *"Points can be spent on PICKUP orders only. They cannot be used on a delivery order."* | §32 item 2 — the missing caveat. This was the **misleading** half, not merely incomplete |
> | *"The delivery fee never earns points."* | The merchandise-only base from step 2. Accurate under either setting of `loyalty_pickup_only`, so it survives a later change of mind |
> | *"Some items **may** not earn points; where an item does not earn, you can still spend points on it."* | Step 2's per-item exclusion. **"May" is deliberate:** 0 of 61 products are excluded today, so "some items do not earn" would be false. It also does **not** say where the exclusion is shown, because the app has no per-item marker — the draft flagged that trap and it is honoured |
> | *"During a promotion we may multiply the points an order earns."* | Step 4's campaigns. "May" again: the table is empty |
> | *"Your points do not currently expire."* + the advance-notice paragraph | See below — this is the judgement call in v2.2 |
> | *"They have no cash value."* | From the engineering draft; strengthens an existing clause |
> | Cancellation broken out into its own section | Substance unchanged from v2.1, just findable |
>
> **THE EXPIRY SECTION DESCRIBES A PROMISE, NOT A RULE IN FORCE, and that is the
> one real decision in this version.** The engineering draft offered a section
> beginning *"All points expire on [DATE]"* to be included *"only if points
> expiry is switched on"*. Publishing that today would have been **false** —
> `loyalty_expiry_enabled` is false, `loyalty_expiry_next_run_on` is null and
> there are 0 ledger rows of type `expire`. Omitting the subject entirely would
> have left the terms silent on the one mechanism that destroys customer value.
> So v2.2 states the truth and pre-announces the mechanism: points do not
> currently expire; if a date is introduced, all points expire together on it,
> the balance returns to zero, it is recorded in points history, and **it will be
> announced in the app in advance** with the profile showing the date.
>
> **This does NOT make enabling expiry lawful.** Publishing the mechanism starts
> the advance-notice clock; it does not answer the acceptance question, which is
> counsel's call and is recorded below and in `OWNER_ACTIONS.md` §33. Enabling
> `loyalty_expiry_enabled` still requires that answer **and** actual advance
> notice with a usable period.
>
> **Advance notice for pickup-only was NOT given, and the record says so rather
> than implying otherwise.** The rule went live at the moment the migration
> applied, so there was no window in which to announce it. Real exposure is nil
> and measured: 5 accounts hold points (5 409 total), all owner test accounts,
> and delivery has been redeemed against **zero** times, ever. If belt-and-braces
> is wanted, `app_settings.loyalty_pickup_only` turns the rule off with no
> migration — notice could be given and the rule re-enabled after.
>
> **The Arabic is engineering-drafted and has NOT had a native read** — the same
> caveat as v2.1 and the rest of this series. It was published rather than held
> so that neither language stated something misleading, and the native review is
> queued at `OWNER_ACTIONS.md` §33.
>
> **How it was written, and how that was proven.** The v2.1 text was captured
> locally first and both languages hashed against live (`b39dfd12…` EN,
> `2be12552…` AR, matching exactly), so a byte-exact revert is available. The
> new text was drafted to files, hashed, then written; the returned live hashes
> match the local drafts byte-for-byte (`b6a3048b…` / 3 050 bytes EN,
> `ccc19e25…` / 4 541 bytes AR), so the inline write transcribed nothing wrong —
> the same discipline the inline migration applies use. Verified afterwards by
> **21 predicates** rather than by eye: the misleading clause absent, both pickup
> lines present in both languages, the expiry wording truthful and no
> "All points expire on" claim anywhere, every quoted figure still matching live
> `app_settings` (1 point per 1 SAR, 0.10 SAR, 100 minimum), the advance-notice
> and contact clauses intact, and all nine sections present in both languages.

The binding document is `public.legal_documents`, row `offers_loyalty_terms` —
now **version 2.3, effective 31 December 2026, active**, published at 05:59:15 UTC that day on the
owner's card choice. Against v2.2 it changes five things, in both languages: points are added after
the order is completed; a point is worth 0.05 SAR; the first-order gift's order earns nothing; a
paragraph describes the gift; and points cannot be used with another discount. The lines were
replaced one by one, each matched exactly once, so the rest is v2.2's text. Read back afterwards;
the figures match live `app_settings`. The quoted v2.2 text and figures above are history. The 2.0 → 2.1 history
below remains accurate about those corrections. The engineering draft
that should eventually replace it wholesale, with the reasoning behind every
clause, is [`legal/OFFERS_LOYALTY_TERMS_DRAFT.md`](legal/OFFERS_LOYALTY_TERMS_DRAFT.md).

**Version 2.0 stated three things the system does not do**, all found by reading
the live text against the code rather than assuming it was fine. They were
corrected in place on the owner's approval — a live write, recorded here because
the previous version of this section told a reader they were still wrong:

1. **"Points are added when the order is completed."** *(As of 2026-09-09:
   superseded 2026-09-14, they are now added when the order is **delivered**; the
   text that follows is what was true when v2.2 was written.)* They were added when the
   order was **placed** — `place_order` wrote the ledger row in the same
   transaction as the order. The whole cancellation-reversal mechanism
   (`20260810100000`) exists *because* points are granted early; a reader of the
   old terms would not expect a reversal to be needed at all.
2. **"points … cancelled or refunded are reversed."** Approximately true for
   cancellation, **entirely false for refunds**. Cancellation reverses earning
   bounded by the balance that still exists — `least(greatest(v_balance, 0),
   v_earn_requested)` in `admin_set_order_status`, with the shortfall written
   into the ledger reason rather than the balance going negative — and restores
   redemption **in full**. All nine live `%refund%` functions were checked and
   **none touches loyalty**, so the clause promised behaviour that has never run.
   *(Changed by `20261208120000`: an order given up after the POS failure now
   returns its spent points at once, §3c. Earning on a refunded order is never
   credited, because such an order cannot reach delivery.)*
3. **"You choose how many points to use on an order."** Found only while making
   the other two corrections, and live since 2.0. Redemption is all-or-nothing:
   `LoyaltyToggle` is a boolean, `CheckoutScreen` submits the entire available
   balance, and the server clamps it to the order value. There is no control for
   choosing an amount.

The third is the one worth remembering. It had been sitting in a customer-facing
document through every previous review of this feature, and it surfaced only
because the *whole* live text was finally read against the code — not because
anybody suspected it. The corrections were applied with SQL `replace()` on the
stored content so every untouched clause is byte-identical by construction, then
verified by predicate: each false string absent, each replacement present, the
other sections and the quoted figures intact, in both languages.

**The Arabic replacements are engineering-drafted and have not had a native
read.** They were published rather than held so that neither language was left
stating something false, but the wording is a follow-up
(`docs/OWNER_ACTIONS.md` §33 — now covering v2.2, which carries more new Arabic
than v2.1 did).

Correcting these needed no feature switch, and did not wait for one.

**The same treatment was then given to the other eight legal documents**, because
the third error above was found only by reading a whole document rather than the
passages this work had touched. That sweep corrected three more and confirmed
five were already accurate: [`LEGAL_DOCUMENTS_AUDIT.md`](LEGAL_DOCUMENTS_AUDIT.md).

### Before flipping each switch

Terms first, switch second. Publishing after the fact means a period where the
app does something the customer was never told.

| Switch | Terms work needed first |
| --- | --- |
| `loyalty_pickup_only` (defaults ON) | ✅ **DONE in v2.2.** Both halves state pickup-only. Published 2026-09-09, the day the rule went live — *after* the apply rather than before it, which is the one thing this table asked for and did not get; see §7 on why exposure was nil |
| `products.earns_loyalty_points` → false | ✅ **DONE in v2.2** — *"Some items may not earn points."* Worded with "may" because nothing is excluded yet, and deliberately silent on **where** that shows, because the app has no per-item marker. **If a per-item label is ever built, the line can be strengthened; do not promise one first** |
| A campaign multiplier | ✅ **DONE in v2.2** — *"During a promotion we may multiply the points an order earns."* |
| `loyalty_expiry_enabled` | ⚠️ **PARTLY.** v2.2 publishes the expiry section and the advance-notice promise, which was one of the three blockers. **Still outstanding: actually giving the advance notice, and the acceptance question below.** Do not enable before both |

### The acceptance moment is not built

`legal_documents` already carries `version`, `effective_date` and a
`requires_acceptance` flag, so the *shape* exists — but **nothing records that a
given customer accepted a given version**, and nothing gates ordering on it.
Building that is a schema change plus a checkout-flow change, and it is
deliberately absent from the loyalty series, which added no such migration.

Practically: publishing updated terms is plausibly enough for the changes that
only *narrow* future earning. It is probably **not** enough for expiry, which
forfeits value a customer already holds. That is counsel's call, and it is why
expiry ships switched off.

### What the summary block does and does not claim

Three corrections came out of review on #339, and each is about the block being
read as authoritative:

- **It shows four decimals, not two.** `app_settings.discount_per_point` is
  `numeric(10,4)`, so rounding to two turned a saved 0.0051 into "0.01" — nearly
  double what a point is worth, printed under a heading stating the rule in
  force. Trailing zeros are still dropped, so an ordinary rate does not read as
  "0.1000".
- **It names live campaigns.** Without them the block was least accurate exactly
  when it mattered most: during a campaign, the rate line alone understates what
  a qualifying order earns. `undefined` and `[]` are deliberately different — an
  unloaded list stays silent rather than asserting "no campaigns are running",
  because the one thing an authoritative block must not do is claim an absence
  it has not checked.
- **It stops calling itself "in force" after a failed write.**
  `updateLoyaltySettings` sets local state immediately and `flushSettings` only
  raises `writeError` on failure — it does not revert or re-read — so the block
  could describe rules the server never saved. When a write has failed the
  heading reads *"UNSAVED DRAFT — the last save failed"* and says the list
  describes the screen rather than the server.

## 8. Regulatory shape (KSA)

Not legal advice; it is why the design looks the way it does.

- **Points are a discount mechanism, not stored value.** Non-transferable,
  non-refundable, no cash-out, redeemable only at Spicy Meal. If points read as
  having monetary value, the operator can fall into Electronic Money Institution
  licensing territory. Keep it that way.
- **Terms must be accepted, not merely published.** Earning, redemption, expiry,
  forfeiture and programme modification need to be clearly communicated and
  accepted through a click-wrap mechanism. **Expiry cannot ship without updated
  T&Cs and an acceptance moment** — the binding wording is counsel's
  (`docs/RELEASE_CHECKLIST.md`).
- **PDPL.** Loyalty is its own processing purpose and needs its own lawful basis
  in the privacy notice.

---

## 9. Planned, not built

Recorded here so nobody re-derives them. Each is a separate pull request with its
own migration and its own owner approval.

| | Change | Note |
| --- | --- | --- |
| ~~2~~ | ~~`products.earns_loyalty_points`~~ | **DONE — see §3.** Kept in this table so the sequence still reads in order |
| ~~3~~ | ~~Expiry~~ | **BUILT — see §4.** Still needs the T&C acceptance moment in §7 before it can be ENABLED, and the "expiring soon" push is a separate owner decision |
| ~~4~~ | ~~`loyalty_multipliers`~~ | **BUILT — see §5.** |
| ~~5~~ | ~~Copy, T&C mechanics, admin polish~~ | **DONE — see §7.** What remains is not engineering: counsel's wording, and the acceptance-moment decision |

Ideas raised and not adopted: tiers as *status* rather than currency, a welcome
bonus on a first pickup order, a birthday bonus, an "expiring soon" nudge, and a
per-order redemption cap.

## 9a. The console's totals and ledger (2026-11-12)

Admin → Settings → Loyalty Program shows four tiles (members, points held,
their value, the average per customer) and a ledger of customers with the
point-adjustment controls. Both are visible to admins and accountants at AAL2;
only admins adjust.

**The tiles come from `admin_loyalty_stats()`** (`20261008120000`, added by
#457 and described in `docs/MIGRATIONS.md` there): the count of profiles with role `customer` and the sum
of their points. Value and average are computed from those two and the
configured value of a point, as before. They used to be summed in the browser
over every profile, which each staff sign-in downloaded; past PostgREST's
1 000-row cap that sum was silently wrong (196 136 points shown against
1 000 079 at 5 000 customers). **The migration shipped first:** #457 was merged
and applied (`20261008120000_admin_loyalty_stats`, 2026-11-13, `MIGRATIONS.md` row 105) before this console change merged, because a merge deploys the
console (CLAUDE.md §13). If the function is ever missing anyway, the tiles show
"—" and a notice naming it, never a number.

**The ledger is read 50 customers at a time**, ordered by name and then id, with
"Show more" and an empty state, and only when the Loyalty section is opened
(`LoyaltyLedgerSection.tsx`). An adjustment sends the delta from the row on
screen through `adjust_loyalty_points`, then re-reads the totals. Staff sign-in
no longer reads `profiles` at all.

---

## 10. Related

- [Discounts, campaigns and comped customers](DISCOUNTS_CAMPAIGNS.md) — the comp
  rule that composes with this one, and the blocked campaigns table
- [Order confirmation flow](ORDER_CONFIRMATION_FLOW.md) — where an order goes
  after it is placed
- [Migration workflow](MIGRATIONS.md) — how a migration in this area is applied

## Points are earned at DELIVERY, not at order creation (2026-09-14)

Until `20260918120000`, `place_order` added the earned points to
`profiles.loyalty_points` in the same transaction that created the order — an
order inserted with `payment_status = 'pending'`. Nothing conditioned the credit
on payment.

There **is** a reversal when an order is cancelled, and that is exactly where it
broke:

```sql
v_earn_reversed := least(greatest(v_balance, 0), v_earn_requested);
```

It can only claw back points **still in the balance**, and it logs a *shortfall*
when it cannot. So the attack was: place a large cash order, never collect it,
**spend the points immediately** on a real order, and let the fake one be
cancelled. The reversal recovers nothing. Repeat with a fresh idempotency key.

Measured before the fix: of the **65** orders that had ever earned points, **65
were unpaid at the time** — every one of the 8 654 points ever granted.

### How it works now

| Moment | What happens |
| --- | --- |
| Order created | An `earn_pending` ledger row records the points. The balance does **not** move. |
| Order delivered | `admin_set_order_status` promotes it: credits the balance and writes a real `earn` row. Idempotent — a repeated transition cannot credit twice. |
| Order completed by itself after payment, 45 minutes for pickup and 90 for delivery (`20261221120000`, applied 2026-12-28) | `complete_paid_orders()` makes the same promotion, once. `docs/LAZYWAIT.md`, *Completing a paid order*. |
| Order cancelled | Reversal now reads what was **actually credited** (the `earn` rows), not what the order promised (`orders.loyalty_points_earned`). A never-delivered order has nothing to reverse, so there is no shortfall to log. |

**Redemption still debits at creation**, deliberately: the customer is spending
points for a discount on *that* order, and deferring it would let the same
points be spent twice.

**Delivery is the settlement signal for CASH.** An order handed to a customer has
been paid for.

**It is NOT the settlement signal for ONLINE, and the first version of this
change said it was.** It claimed "an online order that was never paid never
reaches `delivered`". That is false: `LiveOrdersPanel` deliberately lets staff
advance an unpaid online order past a `window.confirm()` — a warning, not a
block, and correct for a kitchen that should not be held up by a payment
gateway — and `admin_set_order_status` looked at neither payment field. So an
online order nobody had paid for could be marked delivered and mint spendable
points: the exact defect this change exists to close, moved rather than removed.
Review caught it on #372.

**It was not theoretical.** At the time of writing, all three online orders in
Production carried `payment_status = 'pending'`, and no online order had ever
been paid.

An online order therefore additionally requires `payment_status = 'paid'`. The
gate reads `payment_method is distinct from 'online'` rather than `= 'cash'`,
because the column is nullable with no default and one legacy order from
2026-07-08 carries NULL — treating that as "not online" keeps its behaviour
unchanged instead of silently denying points on an order whose method was never
recorded.

**Paying AFTER delivery is too late, and that is a real consequence rather than
an oversight.** `admin_set_order_status` returns early when the status is
unchanged, so once an order has been delivered there is no second `delivered`
transition to carry the promotion. An order that staff force-delivered while
unpaid forfeits its points permanently, even if payment is recorded a minute
later. That is accepted here: the alternative is to promote from the
payment-confirmation path, which is frozen under CLAUDE.md §6. It is the
conservative direction — the customer had not paid at the moment of delivery —
and `loyalty_earn_on_settlement_test` CASE 5b asserts it so a future change to
the payment path finds it rather than discovering it.

This change reads payment state and alters none of it: no initiation, no
verification, no webhook, no provider behaviour.

**Comped orders are unaffected** — they earn 0, because earning is clamped to
the payable total (verified live: 4 comped orders, 0 earned).

**No existing row is rewritten.** The 65 historical `earn` rows and the points
already in customer balances stay exactly as they are; retroactively voiding
them would take points that real accounts hold.

### The receipt no longer claims points the customer has not been given

`orders.loyalty_points_earned` is written at creation and stays positive for the
order's whole life, so the mobile receipt rendered every order as
`+64 Loyalty points` — including one that had not been delivered, one that was
cancelled, and an unpaid online order the server will never credit. Review
caught that too.

`loyaltyEarnState` (`apps/mobile/src/features/orders/`) mirrors the server's
promotion gate and the receipt reads it: **credited** shows "Loyalty points",
**pending** shows "Loyalty points once delivered", and **forfeited** — a
cancelled order, or one that earned nothing — shows no row at all.

**The duplication is the risk, and it is deliberate.** If the gate in
`admin_set_order_status` changes, this must change with it or the receipt starts
misleading in the other direction. The two halves are written to the same cases
— `loyalty_earn_on_settlement_test.sql` and `loyaltyEarnState.test.ts` — so a
divergence shows up as a disagreement rather than as silence.

### The fix covered ONE of the TWO creation paths (corrected `20260921120000`)

> **`20260921120000` is APPLIED to Production** — 2026-09-14 10:32:08 UTC, live
> version `20260914103208`, ledger row 93. Applying it credited nobody and
> changed no existing row: 111 ledger rows, 65 `earn`, 0 `earn_pending`, 5 409
> points across 5 customers, all identical before and after. **Both creation
> paths now defer earning.**

`20260918120000` was applied on 2026-09-14 and reported as closing the finding.
It did not, quite. This repository has **two** functions that create an order and
move a loyalty balance:

| Function | Reached from | Fixed by |
| --- | --- | --- |
| `place_order` | cash / direct checkout | `20260918120000` |
| `insert_order_from_snapshot` | `begin_checkout_session` / `complete_checkout_session` | **`20260921120000`** |

Only the first was touched. The second still ran the line the finding is about —

```sql
set loyalty_points = greatest(0, v_bal_start - v_redeemed + v_earned)
```

— and still wrote a real, spendable `'earn'` row at **creation**.

**Nothing minted points through it, and that is a bound rather than a
dismissal.** `insert_order_from_snapshot` is `service_role`-only. Its ONLINE arm
requires a verified payment, and online payment is disabled under CLAUDE.md §6
(measured: 3 online orders, all `pending`, none ever paid). Its other arm is the
**zero-total** path for comped customers, and a comped order earns 0, so it
writes no ledger row at all. The defect returns the moment online payment is
enabled — which is a live goal, not a hypothetical — and an order inserted
`paid` would credit spendable points before anyone had collected it.

`20260921120000` applies the identical treatment: `earn_pending` at creation,
redemption still debiting, and the `redeem` row's `balance_after` no longer
subtracting an earn that is no longer in the balance. The promotion and the
cancellation reversal needed **no change at all** — both already read the ledger
(`type = 'earn_pending'` to promote, `type = 'earn'` to reverse), so a
snapshot-path order flows through them untouched.

**How it was missed, because the shape will recur.** The finding was about a
*behaviour* — "an unpaid order can mint spendable points" — and the fix, the
tests and the report were all organised around a *function*. Every test
exercised the path that had been fixed, so nothing failed. A grep for the
defective expression rather than for `place_order` would have found the second
copy in one command. **When a finding is about a behaviour, enumerate every
implementation of that behaviour before declaring it closed.**

The concrete repair is a test rather than a note:
`loyalty_earn_snapshot_path_test.sql` CASE 6 asserts the property of **both**
creation paths in one place, so the next divergence fails a test instead of
waiting to be read out of a diff.

### Four existing suites were revised, deliberately

Three asserted an `earn` row at creation; they now assert `earn_pending`, and
`loyalty_reason_no_order_number_test` additionally proves the **positive**
direction — the balance moves on delivery — because asserting only "it does not
move at creation" would pass against a change that broke earning entirely.

`order_cancellation_integrity_test` needed a different fix. Its fixtures
hand-build a placed order and set `orders.loyalty_points_earned` **without** the
`earn` ledger row that `place_order` always writes alongside it. That
incompleteness was invisible while cancellation reversed the column; now that it
reverses the ledger, the fixture described an order that earned nothing. The
missing rows were added, and CASE 7's shortfall proof still holds.
