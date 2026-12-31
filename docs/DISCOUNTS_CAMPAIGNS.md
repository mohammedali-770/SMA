# Discounts, Campaigns & Comped Customers

This document owns three separate mechanisms, at very different stages:

| Mechanism | Status |
| --- | --- |
| **Campaigns** (#100) | Schema applied to Production, **inert** — no discount can affect a total. |
| **Comped customers** (2026-08-26) | **APPLIED to Production 2026-08-26.** Live and automatic the moment an administrator adds a member. (`comp_members` was empty on 2026-08-26; read live 2026-11-12 it held 1 row, 0 active; its count today is not known from the repository.) |
| **Coupons** (`public.coupons` + `validate_coupon`) | **DEACTIVATED 2026-09-10** — both codes `is_active = false` on owner approval; `validate_coupon` refuses them. See below. |

Coupons are the third and oldest mechanism, and the status line above is
deliberately blunt because this table previously passed over them in a sentence
while labelling its two *inert* neighbours precisely. That asymmetry is how the
go-live re-verification nearly missed them.

**Both were deactivated on 2026-09-10** on explicit owner approval, and the
state below is what was measured immediately before that: `coupons` held **2
rows, both `is_active`**, each with `starts_at` **null**, `ends_at` **null**,
`usage_limit` **null**, `min_order_amount` **0** and `max_discount_amount`
**null** — no expiry, no ceiling, no minimum spend, no cap. One **percentage
15%**, one **fixed 10 SAR**, both seeded 2026-07-08 and `usage_count` **0**, so
nothing was ever redeemed.

They were **reachable by every customer**: `CheckoutScreen.tsx` renders the
"Promo code" section unconditionally on both the native and web channels. Both
rows are now `is_active = false` — **deactivated, not deleted** — and
`validate_coupon` was called read-only afterwards to prove it: both return
`valid = false`, discount **0**, *"Coupon is inactive"*.

**That gap is now closed.** Until 2026-09-10 there was no admin screen for
coupons at all — the only admin file that referenced them was `ReportsPanel.tsx`
— so re-enabling, bounding or adding a code meant a direct database write.
**Promo Codes** now sits under **Finance**, beside Comped Customers, built on
`src/lib/couponsApi.ts` and `src/components/admin/CouponsPanel.tsx`.

It is deliberately not a plain CRUD form, because a list with an edit button
would have rendered those two codes perfectly and told the operator nothing:

- **Unboundedness is rendered.** Each way a code is open-ended — no expiry, no
  usage limit, an uncapped percentage — gets its own badge on the row. An empty
  "expires" column reads as missing data; a badge reads as a decision.
- **The draft is priced before it is saved**, in the same words the row will
  use, because that is when the decision is actually made.
- **An existing code can be RE-BOUNDED**, which is the action the screen exists
  for. Expiry, usage limit, minimum spend and discount cap are editable on any
  row, except that a FIXED code takes no cap (the field is disabled and
  `updateBounds` writes `null`: `validate_coupon` applies the cap to both types,
  so a fixed 50 with a cap of 10 would pay 10; fixed 2026-11-25, audit
  F-WLB-03-001); `code`, `type` and `value` are not — `guard_used_coupon_identity` raises
  23503 on a code change for a referenced coupon, and re-pricing a live code is
  a different decision from bounding it. Without this the screen could not fix
  the very situation it was built for: a redeemed unbounded code can never be
  deleted, so it could only have been stopped, and the operator would still have
  needed the database write. Review caught that on #358.
- **Stopping is the primary action, and Delete is withheld for any code an ORDER
  REFERS TO — which is not the same as "has been redeemed".**
  `guard_used_coupon_identity` keys on `orders.coupon_code`, while
  `admin_set_order_status` decrements `usage_count` when an order is cancelled
  and the cancelled order keeps its code. So a coupon can read zero uses and
  still be undeletable, and keying the button on the counter produced a "never
  redeemed" confirmation followed by a database error. The panel now reads the
  referenced codes; `couponsApi.remove` mirrors the same rule, and the trigger
  remains the authority.
- **A percentage is held to 0-100 in the client, and nowhere else.**
  `coupons_value_check` is only `value >= 0`, so a 500% row is legal;
  `validate_coupon` clamps the discount to the subtotal, so it would not go
  negative — every order would simply be free. Unlike `loyalty_multipliers`,
  whose `between 1 and 10` CHECK makes that a rejected insert, here the ceiling
  is `validateDraft` and nothing else. **If that needs to be real, it belongs in
  a migration.** Since 2026-12-16 (audit F-X14-011) the Arabic limits in the
  panel are written in Western digits («النسبة (1-100)», «3 أحرف», «32 حرفاً»),
  like every other figure on the console.

- **A failed load never produces a false all-clear.** The standing line reads
  "No promo code is live" only after a load that SUCCEEDED. It once printed that
  beside a connectivity error, which on a screen whose purpose is reassurance
  about discount exposure is the exact failure it exists to prevent.

- **Saving the bounds no longer moves the expiry (fixed 2026-11-12).** PostgREST
  returns a `timestamptz` in the database session zone, which is UTC in
  Production. The editor put that UTC wall clock into its `datetime-local`
  field, and the save read the field back as the browser's own time. In Riyadh
  every save moved the expiry **three hours earlier**, a save that changed only
  the usage limit included, and the shift added up with each save. The field
  now shows the stored instant on the Riyadh clock (`toLocalInputValue`, the
  exact inverse of `toIso`). An expiry left as it was loaded is written back as
  the stored value itself (`boundsEndsAt`), so a stored value with microseconds
  is not rounded by the round trip.
- **The start and end fields are Riyadh time, in every browser (since
  2026-12-15, audit F-X14-014).** They used to be read and shown in the
  browser's own zone while the list showed Riyadh dates, so an administrator
  abroad typed one clock and read another. The create form and the Bounds editor
  now convert through `riyadhInputToIso` and `isoToRiyadhInput`
  (`src/utils/calculations.ts`); in Riyadh nothing changes. Stored values are
  instants and are not rewritten; the server compares instants, so only what a
  new entry means moved.
- **The list's dates are Riyadh calendar dates.** It sliced the UTC string, so a
  code starting or ending between 00:00 and 02:59 Riyadh, midnight included,
  was listed on the day before.
- Neither defect had touched a real code. The 2026-11-11 assessment read
  Production read-only and found 2 coupons, neither with an expiry.

Writes are ordinary RLS-gated table operations rather than an RPC:
`coupons_admin_all` is an `ALL` policy for `authenticated` with `is_admin()` on
both `USING` and `WITH CHECK`, so role AND AAL2 already gate every one.

**The tab is ADMIN-ONLY, and that is a consequence of the same policy rather
than a preference.** `is_admin()` accepts the `admin` role alone — not
`accountant` — and `coupons_admin_all` is the table's only policy, so an
accountant opening this screen would receive an empty result from RLS and read
"No promo code is live" even with codes live. Showing it to them truthfully
would need a staff SELECT policy, which is a migration; until somebody wants
that, the honest answer is to hide the tab (`GatedVisibility.coupons`).

### Where the two live codes came from, and a correction

**`supabase/seed.sql` carried them.** It seeded two coupons whose names and
values match the Production rows exactly — a percentage 15 and a fixed 10 —
`is_active = true`, `min_order_amount = 0`, and no expiry, usage limit or cap.
The live rows were created 2026-07-08, the day the project was created. The rule
against seeding Production already existed (`supabase/README.md`), so nothing
here was a defect on its own; but a fixture that reads like real marketing is one
copy-paste away from becoming real marketing.

**Renamed 2026-09-10** to `SEEDPCT15` and `SEEDFIX10` across all six files that
carried them — `seed.sql`, two Vitest suites and three SQL suites. The names now
say what they are at a glance. They stay active and unbounded on purpose: the
SQL suites place real orders against them, and a local console should render the
"Never expires / Unlimited uses / Uncapped %" badges the promo-codes screen
exists for. Verified by the full chain — 128 migrations, 68 of 70 suites, zero
new failures — which is what proves the seed and the suites still agree.

**A correction worth leaving visible.** When the deactivation was recorded, and
again in the merge message for the admin screen, this repository was described as
deliberately not carrying the live codes. That was true of the files written
then and false of the repository: the codes were in six pre-existing files the
whole time, and one `git grep` would have said so. A claim about a whole tree
needs a search of the whole tree.

Record: `docs/OWNER_ACTIONS.md` §36; launch impact:
`docs/GO_LIVE_READINESS.md` **G8**.

**The lesson this section now carries.** Campaigns are inert and
`loyalty_multipliers` is empty, both verified repeatedly. Coupons are neither,
and they are the mechanism actually wired into the money path. *Checking two
discount tables and finding both inert is not evidence about a third.*

### What a refused code now says, and what it no longer says (2026-09-14)

Both promo RPCs used to describe a promotion the caller could not use, and the
campaign one contradicted a control that already existed.

`validate_coupon` and `compute_campaign_discount` are `SECURITY DEFINER` and
granted to `authenticated`. The coupon RPC returned the coupon's **type and
value on every refusal** — including *'Coupon is not active yet'*, so a code
prepared for a campaign that had not launched was readable, terms and all, by
any signed-in customer who guessed its name. The campaign RPC returned
`name_en`, `name_ar`, `type`, `code` and the row id for **exactly the rows the
`campaigns` RLS policy deliberately hides** from a customer: coded, inactive,
future and expired. A definer function was handing back what a policy two
sections up exists to conceal.

Codes are guessable by design — the two that have ever existed in Production are
`SPICY15` and `RIYADH10` — and neither RPC is rate-limited, so the namespace is
enumerable and every probe used to come back with the terms of whatever it hit.

**The rule now, in one line: not found, switched off and not yet started are one
answer; the terms come back only when the answer is `valid`.**

| Caller's code is… | Answer | Why |
| --- | --- | --- |
| unknown | `Coupon not found` / `Campaign not found` | — |
| switched off | the same, byte for byte | a code nobody was given |
| not yet started | the same, byte for byte | announcing it discloses an unlaunched campaign |
| expired | `Coupon has expired` | it WAS published; its existence is not a secret |
| usage limit reached | `Coupon usage limit reached` | same |
| below the minimum | `Order is below the coupon minimum` | same, and the customer needs to know |
| valid | terms + the server-computed discount | unchanged |

Expired and exhausted keep distinct messages deliberately. A customer holding a
code that stopped working deserves to be told which it is, and the leak that
mattered was the *unlaunched* one.

A campaign refusal echoes the code the **caller supplied**, never the row's — so
a campaign addressed by id cannot have its secret promo code read back through a
failure path.

`20260920120000_promo_disclosure_hardening` (**applied 2026-09-14 10:52:32 UTC**,
live `20260914105232`, `MIGRATIONS.md` ledger row 95; it was "written, not applied"
when this section was written). Money path
untouched: live `place_order` and `compute_order_snapshot` read only `valid`,
`message` and `discount_amount` from `validate_coupon`, which was checked against
their stored bodies before the file was written. No deploy implied. Neither
client reads `type` or `value`, so nothing visible changes for a real customer.
Behaviour: `supabase/tests/promo_disclosure_test.sql`.

**What this does NOT fix, stated so it is not assumed:** enumeration itself.
Nothing rate-limits either RPC, so a signed-in customer can still ask "does
`SPICY20` exist" as often as they like and tell an expired code from an absent
one. Closing that needs a reservation table of the kind the OTP path already has
(`otp_send_reservations`), and it is a separate decision — the leak fixed here is
the disclosure of what a code is WORTH, which was free and is now unavailable.

## Part 1 — Campaigns (#100)

Status: **schema APPLIED to Production; NOT yet wired into pricing.**

The migration was applied on **2026-07-29** as live version
**`20260729073932`** (class B — see `docs/MIGRATIONS.md` §5 row 50 and §20).
The tables, RLS policies and `compute_campaign_discount()` all exist in
Production.

**No discount can currently affect an order total.** `place_order` does not
call the RPC and writes no `campaign_redemptions` row, so the feature is inert
until the integration described in Assumption 1 is built — and that work is
gated on the eight open questions below, which are business decisions, not
engineering ones. Nothing else is deployed, and no campaign row exists.

### There is also no way to reach it from either app (recorded 2026-09-02)

The 2026-09-02 dead-code audit established a fact this document did not state:
**the campaigns feature has no user interface at all.**

- `src/lib/campaigns.ts` — 148 lines when written (160 on 2026-11-26): `campaignsApi` (list/create/update/delete
  plus a `compute_campaign_discount` preview), `selectLiveCampaigns`,
  `formatCampaignSummary`. Its **only importer in the whole repository is its own
  test file.**
- There is **no Campaigns tab**. `ADMIN_NAV` has 14 entries and all 14 are routed;
  none of them is campaigns. The two `campaign` matches in `SettingsPanel.tsx` are
  the *loyalty* toggle ("Active Rewards Campaign"), a different feature.
- `grep -il campaign apps/mobile/src` returned **nothing** when written (it now
  returns one test file, `rpcContractParity.test.ts`, which only mentions
  `compute_campaign_discount` in a comment) — the customer app has no campaign
  surface either, so no customer can enter a code.
- `campaign_redemptions` is therefore written **only by SQL test files**
  (`discounts_campaigns_test.sql`, and since then `promo_disclosure_test.sql`),
  which is why `global_limit` and `per_user_limit` are unenforced in practice.

**The module was deliberately kept rather than deleted.** It is finished,
server-authoritative work whose schema is already applied; deleting it would
discard a design that has to be rewritten the day the eight questions below get
answered, and would save nothing operationally, because the tables and the RPC
would still be live. What it needed was this paragraph, so nobody mistakes it for
a working feature and nobody deletes it as rot.

## What this slice adds

- **`supabase/migrations/20260728120000_discounts_campaigns.sql`**
  (live `20260729073932`)
  - `public.campaigns` — bilingual name/description; `type` in
    `('percentage','fixed','free_delivery')`; `value`; optional uppercase `code`
    (unique when present); `starts_at`/`ends_at`; `min_order_amount`;
    `max_discount_amount` (cap on `percentage` and `fixed` discounts, see Q7);
    `per_user_limit`/`global_limit`;
    optional `branch_id` scoping; `is_active`; timestamps + `updated_at` trigger.
  - `public.campaign_redemptions` — append-only ledger `(campaign_id, user_id,
    order_id, discount_amount, redeemed_at)`; the source of truth for usage
    limits; a partial unique index on `(campaign_id, order_id)` makes a retried
    checkout idempotent.
  - RLS — deny-all by default; admins manage; staff read all; anon + customers
    read only **active, in-window, codeless** campaigns; redemptions are
    read-your-own (no client write grant at all).
  - `public.compute_campaign_discount(...)` — SECURITY DEFINER, STABLE,
    `search_path=public`, revoked from public/anon, granted to authenticated.
    Validates auth/active/window/branch/min-order/per-user/global and returns a
    **server-computed, cap-clamped** discount. Mirrors the existing
    `validate_coupon` pattern.
- **`supabase/tests/discounts_campaigns_test.sql`** — object + grant/RLS
  contract, real SET ROLE RLS enforcement, discount math + cap clamping, and the
  full rejection matrix. Requires a live Postgres (not part of the Vitest suite).
- **`src/lib/campaigns.ts` + `src/lib/campaigns.test.ts`** — typed `DbCampaign`
  /`CampaignType`, a thin `campaignsApi` wrapper (validate via RPC + admin CRUD),
  and DISPLAY-ONLY pure helpers (`selectLiveCampaigns`, `formatCampaignSummary`).
  No client-side discount math. `tsc --noEmit` clean; 12 unit tests pass.

## Open questions — BLOCKING the `place_order` integration (please confirm)

These are business decisions. The `place_order` migration cannot be written
correctly until they are answered, and writing it on guessed semantics would
bake wrong pricing into a server-authoritative RPC. Items **1**, **3**, **4**,
**7** and **8** are the ones that change the code.

1. **Server authority / `place_order` integration is out of scope here.** Like
   `validate_coupon`, `compute_campaign_discount` returns a discount for a
   *server-known* subtotal; a direct client call is only a PREVIEW. The binding
   guarantee (client can't underprice an order) is delivered when `place_order`
   is later changed to (a) recompute the subtotal server-side, (b) call this RPC
   with its own numbers, and (c) insert a `campaign_redemptions` row. That
   `place_order` change is intentionally **not** included, because `place_order`
   has several existing versions (loyalty, idempotency, delivery-zone, the coupon
   TOCTOU fix) and rewriting it is a separate, reviewed change.
2. **Redemption-write race-safety is the writer's job.** Usage limits are read
   from `campaign_redemptions` in the RPC. When `place_order` writes redemptions,
   it must enforce `global_limit`/`per_user_limit` race-safely (e.g. a
   conditional insert guarded by a `count(*) < limit` check under row locks, the
   same pattern as the coupon `usage_count` fix). The current RPC's count-based
   check is correct for validation/preview but is TOCTOU under concurrency, so
   the writer must re-check atomically.
3. **`free_delivery` interacts with `delivery_fee`, not the merchandise
   subtotal.** The RPC returns `discount_amount = delivery_fee` and
   `free_delivery = true`; the intended effect at order time is to waive the
   delivery fee (so `total = subtotal + delivery_fee - delivery_fee`). It is 0
   for pickup orders. **Confirm** whether the order path should model this as a
   discount line or by zeroing `delivery_fee`.
4. **Stacking rules are NOT defined.** Coupons (`validate_coupon`) and campaigns
   are independent today. Whether a campaign may stack with a coupon and/or
   loyalty, and in what order they apply, is a business decision left to the
   `place_order` integration. Default suggestion: apply campaign to the
   merchandise subtotal, then coupon, then loyalty, then VAT — but **confirm**.
5. **VAT interaction.** KSA VAT is inclusive and extracted from the payable total
   in `place_order`. A campaign discount reduces the payable total before VAT is
   extracted (same as coupons today). No VAT logic is added here.
6. **Codeless campaigns are publicly readable; coded campaigns are secret.** The
   public RLS policy requires `code IS NULL`, so advertised auto-apply promos are
   visible while promo codes are only ever validated through the RPC (never
   listed). Confirm this matches the intended "campaign vs. code" UX.
7. **Percentage vs. fixed caps.** `max_discount_amount` caps `percentage` and
   `fixed` discounts and both are additionally clamped to the subtotal;
   `free_delivery` is clamped only to the delivery fee. **Confirm** the cap should
   also apply to `fixed`. *(Answered by the code: `compute_campaign_discount` and
   `validate_coupon` apply `max_discount_amount` to both types. The owner has
   not confirmed that is the intent.)*
8. **Branch scoping** uses `on delete cascade` (deleting a branch removes its
   scoped campaigns). **Confirm** that is the desired lifecycle vs. `set null`
   (campaign becomes all-branches) or `restrict`.

## What a reviewer must check

- The RPC is the single server-authoritative validation point; no client path
  computes or sends a discount amount.
- RLS: confirm anon/customers cannot see inactive/future/coded campaigns or other
  users' redemptions, and cannot write either table (the SQL test asserts this,
  but it has not been executed against Production — the suite runs only in a
  local Postgres harness).
- No applied migration is ever edited. Any change to this schema is a **new**
  migration applied through the owner-approved `apply_migration` workflow in
  `docs/MIGRATIONS.md`.

---

# Part 2 — Comped customers (100% off, automatic)

Status: **APPLIED to Production on 2026-08-26** (live versions `20260826114717`,
`20260826115025`, `20260826115122` — ledger rows 65-67, `docs/MIGRATIONS.md`
§35). Every function body was verified byte-identical to the merged repository
file afterwards.

**Verified end to end on 2026-08-27.** One member was added and two real pickup
orders were placed on that account: `SM-2026-000055` (subtotal 15.00) and
`SM-2026-000056` (subtotal 9.00). Both came out `total` 0.00, `vat_amount` 0.00,
`is_comped` true, `comp_discount_amount` equal to the real goods value,
`payment_status` `paid` with `paid_at` set, and `lazywait_sync_state` `synced`
rather than `awaiting_payment` — the landmine-1 regression, confirmed fixed in
Production. The loyalty balance did not move and no coupon was consumed. The
test membership was deactivated afterwards.

**Extended 2026-08-27 — membership is now keyed on a PHONE NUMBER too, and it
is APPLIED.** `20260827090000_admin_search_phone_normalization`,
`20260827100000_comp_members_by_phone` and `20260827110000_comp_erasure` are
live (versions `20260827063613` / `063746` / `064044`; history 112 → 115). See
*Comping a number before they sign up*, below. The money path is **unchanged**
by all three, verified by hashing `place_order` and `compute_order_snapshot`
identically before and after the apply.

**One owner action remains** before it is fully visible: **the app build**. The
checkout and receipt lines ship with it, and the two new `orders` columns exist
as of the application, so it is safe to ship now.

The `lazywait-sync` redeploy is **done** — v5, 2026-08-26 12:46 UTC — so a
comped ticket already reaches the branch labelled.

## What the owner asked for

A named group — staff, family, investors — who order without paying. Confirmed
on 2026-08-26:

- **automatic on every order** (no code to type and none to leak);
- **everything goes to 0.00**, including the delivery fee;
- **no limit** — no per-order, daily or monthly cap.

Nothing in the project could express this before. `coupons` has no per-customer
targeting of any kind; `campaigns` (Part 1) has none either — `per_user_limit`
counts redemptions by *any* user and there is no eligibility column — and
`profiles` carries no group, segment or tier (`profiles.role` is staff-console
routing and is read by **zero** pricing code).

## The risk, stated plainly

**Uncapped automatic free ordering is the highest-abuse surface in the app.**
One wrongly-added member is unlimited free food, and nothing downstream stops
it. Everything below makes a comp **traceable** — a mandatory reason, a
permanent audit row, an AAL2-gated writer, `is_comped` stamped on every order —
but nothing makes it **bounded**. That is the owner's decision, recorded rather
than smoothed over.

A per-period cap would live on `comp_members` and needs no reshaping of any of
this to add later.

## What a comp does to a total

Applied identically in **both** pricing functions, because a rule applied to one
and not its twin is a bug:

1. the **coupon block is skipped** — otherwise a limited code's `usage_count` is
   burned on an order that was free anyway, and a mistyped code raises at a
   customer who owes nothing;
2. **loyalty redemption is skipped** — no burning points against free food.
   Since `20260907120000_loyalty_pickup_only` there is a **second, independent**
   reason a delivery order redeems nothing (see [`LOYALTY.md`](LOYALTY.md) §2);
   the two compose rather than fight, and `loyalty_pickup_only_test.sql` section
   6 pins that a comped order earns and redeems nothing on **either** channel;
3. **loyalty earning is skipped, and since `20260908120000` that needs saying
   out loud.** It used to be free: points came off `floor(v_total × rate)` and
   rule 4 below zeroes `v_total` first, so a comped order earned nothing without
   anybody writing a rule for it. `20260908120000_loyalty_item_exclusion` moved
   earning onto the **eligible lines** (LOYALTY.md §3), and a line base has no
   such property — the goods still have a value even when the customer pays
   nothing. Two guards replace the accident: an explicit `not v_is_comp`, and a
   `least(v_earn_base, v_total)` clamp that would hold the number at zero even if
   the explicit guard were removed. `loyalty_item_exclusion_test.sql` case 5 (corrected 2026-11-26; this said case 7)
   pins both, and the mutation check for this migration is *delete the guard and
   the clamp together and watch a free order start earning*;
4. the total is **zeroed before VAT is derived from it**, so VAT falls out at
   0.00 with no second rule to keep in step;
5. `orders.is_comped` and `orders.comp_discount_amount` are stamped, and
   `payment_status` is written **`paid`** with `paid_at` set.

**What does NOT change:** the branch delivery minimum still applies (it protects
the kitchen from an uneconomic run and is judged on `subtotal`, which a comp
does not touch); `subtotal` still records the real value of the goods; and
`discount_amount` still means *coupon*, so the admin coupon-usage report is not
silently corrupted.

**A comped customer's own data export names the comp.** `export_my_data()`
(`20260912120000`, [`GO_LIVE_READINESS.md`](GO_LIVE_READINESS.md) A6) returns
each order with `comped` and `comp_discount` alongside the totals. Without them
a comped order appears in the customer's own record as a 0.00 total with nothing
to explain it — and a subject-access response that leaves the reader unable to
account for their own figures has not answered the request. It is the same
reasoning as the POS marker: a comp is invisible in the money and therefore has
to be stated wherever the money is read.

**A comped customer is not exempt from points EXPIRY, and the combination is
worth seeing.** `run_loyalty_expiry` selects on `profiles.loyalty_points > 0`
with no comp filter ([`LOYALTY.md`](LOYALTY.md) §4), so a comped customer's
balance is zeroed on the reset like anybody else's — while rule 3 above means
they can no longer earn anything to replace it. A long-standing comped member's
balance therefore only ever shrinks, and eventually goes to zero. That is the
intended reading of both rules rather than an oversight: comping makes a
customer's orders free, which is a stronger benefit than points, and it is not a
membership of the loyalty programme. It is called out here because a
`comp_members` row is the one place an administrator might reasonably expect
loyalty to be suspended rather than merely unearnable.

## Why `payment_status = 'paid'` is load-bearing, not tidiness

This is the part that decides whether the food gets cooked.

`set_lazywait_initial_sync` parks a **non-paid ONLINE** order at
`lazywait_sync_state = 'awaiting_payment'`, and `begin_payment_attempt` refuses
a total of 0 with *"Order total must be greater than zero"*. `place_order`
resolves the payment method **before** the total exists, so a comped order is
still assigned `'online'` whenever that is the configured default. Left
`'pending'`, such an order would therefore **never reach the kitchen and could
never be paid** — stranded permanently.

Writing `'paid'` sends it down the trigger's `else` branch and straight to the
POS queue. The precedent is already in the repository: `begin_checkout_session`
has always written `'paid'` for a zero total.

`paid_at` is stamped for the same reason it matters elsewhere: watchdog rule
**R1 `PAID_ORDER_NOT_SYNCED`** requires `paid_at is not null`, so a comped
pickup order left with a null timestamp would be invisible to the alert that
exists to catch a paid order the kitchen never received.

## A pre-existing defect this work also fixes

`begin_checkout_session` settles a zero-total cart inside a **single** call: it
inserts the session, creates the order and flips the session to `'consumed'`.
Its retry-safety lookup required `status = 'pending_payment'`, and it passed
`p_idempotency_key = null` to `insert_order_from_snapshot` — so a retried call
with the same cart key matched nothing at either level and produced **a second
session and a second free order**.

It has not bitten because online payment is disabled and the availability check
sits above the snapshot, so every call raises before reaching that branch. A
zero total is also currently only reachable by fully covering a cart with
loyalty points and a coupon. Comped customers make that branch ordinary rather
than exotic, so it is closed here, before it is stood on.

The fix has two independent layers: the reuse lookup now also matches a session
that already produced an order (the sequential retry), and the idempotency key
is carried onto the order so `orders_idempotency_idx` refuses a duplicate (the
concurrent retry). On that second path the loser also hands back the *winner's*
session and drops the one it just inserted — the session-level index is partial
on `status = 'pending_payment'`, so it stops guarding the moment the winner
consumes itself, and without the delete one key would end up with two settled
sessions.

**Two residual limits, stated rather than hidden.** A client that sends no
idempotency key at all still has no protection; the mobile cart always sends one
(`CartProvider` generates a uuid per cart), so this is a contract note rather
than a live gap. And the concurrent branch is **not covered by the SQL suite**:
reaching it needs the loser's first lookup to run before the winner commits and
its recovery lookup after, an ordering a single psql connection cannot produce —
any state that hides the winner from one lookup hides it from the other. The
suite covers the sequential retry and stops there rather than pretending.

## What the branch sees

> **Changed 2026-12-28 (owner request).** The `*** COMPLIMENTARY / ضيافة ***` line
> is no longer sent (live since 11:09 UTC that day, `OWNER_ACTIONS.md` §107). A
> comped ticket shows the discount and `Total 0.00`, and nothing in words. The rest
> of this section is the history of that line.

> **Corrected 2026-11-26.** The next two paragraphs are the reasoning of
> 2026-08-26, when the payload carried no order-level money. Q9 was answered on
> 2026-08-27 (`docs/integrations/Lazywait_API_Reference.md`): `buildCreateOrderPayload`
> now sends `subtotal` and `total` (and, when non-zero, `discount`, `tax` and the
> delivery fee) from the order snapshot, so a comped ticket prints `Total 0.00`
> beside the label, which is the intended ticket. The label is still sent and is
> now belt and braces. The `is_paid` paragraph is superseded too: since the
> owner's 2026-11-19 decision the worker sends `is_paid` for a card order with a
> captured payment record (`posPaidFlag.ts`); a comped order has none, so it
> still never gets the flag.

`buildCreateOrderPayload` sent **no order-level money at all** (see Q9 in
`docs/integrations/Lazywait_API_Reference.md`) and each line carries its
undiscounted menu price. A comped ticket would therefore have been
**indistinguishable** from a full-price one — the cashier would have had no way
to know why nobody is paying.

So the order-level free-text note carries a label:

```
*** COMPLIMENTARY / ضيافة *** — <the customer's own kitchen note>
```

It is prefixed, so it survives a POS display that truncates a long note.

It is deliberately **not** the contract's `is_paid` flag. That distinction is
the point: `is_paid` changes the POS's own payment state, which is the financial
signal CLAUDE.md §6 then reserved for a separate owner decision; the label only
annotates the field that already carries the customer's instructions. For the
same reason the text states what the order **is** rather than instructing the
cashier what to collect.

**The label is LIVE.** `lazywait-sync` was redeployed to **v5** on 2026-08-26 at
12:46 UTC on explicit owner approval, with `verify_jwt` unchanged at `false`.
All five bundle files were read back and hashed byte-identical to the merged
repository, an unsigned POST returned `401 unauthorized` proving the module
boots and its gate holds, and the cron ran the new version at 12:47:00 and
succeeded. Record: `docs/OWNER_ACTIONS.md` §20.

## Comping a number before they sign up

*Added 2026-08-27, on the owner's requirement: "when the number of someone in
comped customers enters the app, they should see the prices as 0."*

The original design keyed membership on `profile_id`, so a person had to already
have an account before they could be comped. That is backwards for how the
decision is made — the owner knows the **number** of the person they want to
host, usually before that person has opened the app. The panel proved it on its
first live use: a search for a number nobody had registered returned *"No
matching customers"*, correctly, and there was no way to say *comp them anyway,
from the moment they join*.

**How it works now.** `comp_members` carries `phone_e164` (canonical
`+9665XXXXXXXX`, enforced by check constraint) and `profile_id` became nullable.
A row with no `profile_id` is **pending**: comped, but nobody holds the number
yet. When Auth confirms that number — the OTP moment — the row binds itself to
the new account, and from then on it is an ordinary membership.

**The money path is untouched.** `place_order` and `compute_order_snapshot`
still resolve the comp exactly as they did on 2026-08-26:

```sql
select cm.is_active into v_is_comp
  from public.comp_members cm where cm.profile_id = v_customer;
```

That is the design, not an omission. Those functions were verified against two
live orders; re-deriving the comp from a phone number inside them would put a
proven path back under review to buy nothing, because a pending row has no
account and an account with no orders cannot be charged wrongly. All 18
pre-existing cases in `supabase/tests/comp_members_test.sql` pass unchanged,
which is the evidence.

**Why the OTP moment, and not `profiles.phone_number` generally.** Comping by
phone is only safe if the phone cannot be self-asserted. Verified against live
Production before the design was fixed: `authenticated` holds column `UPDATE` on
`profiles` for `email` and `full_name` **only**. `phone_number` is written
solely by SECURITY DEFINER functions fed from a proven number. A customer cannot
type a comped number into their profile and eat free.

**There are THREE paths that prove phone ownership, not two** — raised in review
on PR #272 and fixed there:

| Path | Fires | Claims |
| --- | --- | --- |
| `handle_new_user()` | signup, when the phone arrives already confirmed | yes |
| `handle_auth_user_phone_confirmed()` | `auth.users.phone_confirmed_at` transitions | yes |
| `mark_phone_verified()` | was `whatsapp-verify-otp`, which never touches Supabase Auth; **no caller in the repository since 2026-12-15** | yes |

The third one is the one that is easy to miss: `whatsapp-verify-otp` verified
the code itself and recorded the result by writing `profiles` only, so
`on_auth_user_phone_confirmed` never fired. Without a claim there, a customer
who verified that way would sit unclaimed and be **charged in full forever**.
Claiming there is safe because ownership is already proven when it runs — the
function is EXECUTE-able by `service_role` alone, and its only caller checked the
requested number against `auth.users.phone` before consuming a matching OTP.

**2026-12-15: that caller is gone from the repository.** On the owner's decision
the source of `whatsapp-send-otp` and `whatsapp-verify-otp` was removed (neither
had a caller; `docs/WHATSAPP_LOGIN.md` §9). The deployed copies stay until the
owner deletes them (`docs/OWNER_ACTIONS.md` §83). `mark_phone_verified()` and its
claim are unchanged in the database, and are now reached by nothing in this
repository. Comp binding does not depend on it: the other two paths,
`handle_new_user()` and `handle_auth_user_phone_confirmed()`, fire on sign-in and
are untouched. Dropping `mark_phone_verified()` is a separate future decision; no
migration was written.

**An unconfirmed number binds nothing.** `auth.users.phone` is populated when an
OTP is *requested* and confirmed only when it is *answered*, so a row can hold an
unproven number. `admin_set_comp_member` therefore resolves an account only from
a **confirmed** Auth phone or a **verified** profile phone; anything else stays
pending and binds later, at the proven moment. Late, not wrong.

**A withdrawn invitation stays withdrawn.** Deactivating a pending number and
then having it sign up binds the row but leaves it inactive. The claim
deliberately does not filter on `is_active`, because a row that refused to bind
could be re-added as a fresh pending row and the deactivation would be quietly
undone.

**Deletion reaches it.** A pending row has no FK to cascade from, and
`comp_member_audit` deliberately outlives the account — so `target_phone` is the
one field that could re-identify a customer who asked to be forgotten.
`anonymize_account_data` now deletes the membership (claimed or pending) and
nulls the number out of the audit, keeping the row itself.

### The search bug that surfaced it

`profiles.phone_number` is stored raw from `auth.users.phone`, so live data held
**four `9665…` and one `+9665…`**. The admin search matched a raw substring, so:

| typed | matched |
| --- | --- |
| `+966555…` | 1 of 5 customers |
| `0555…` | 0 of 5 |
| `555…` | 5 of 5 |

A customer who existed and one who did not both rendered as *"No matching
customers"*, and the admin could not tell them apart.
`admin_search_role_candidates` now normalizes **both sides** through
`normalize_ksa_e164`: a complete number matches exactly, a partial matches
forgivingly. The same function backs the staff-role candidate picker, so that
trap is closed too.

## Administration

**Finance → Comped Customers** in the console (`CompMembersPanel`).

- **Comp a phone number directly**, in any format (`05…`, `+9665…`, `9665…`,
  `00966…`). If nobody holds it, the row shows **NOT SIGNED UP YET** and the
  save message says the comp goes live when they sign up — it is never reported
  as a live discount for a person who does not exist.
- Or search an existing customer by name, email or phone (reuses
  `admin_search_role_candidates`, already admin-gated). A fruitless search now
  points at the phone form rather than dead-ending.
- **Check the identity line before comping (since `20261214120000`, audit
  F-X01-002).** A customer writes their own name and profile email, so they can
  copy someone else's. Each result shows what they cannot set: the phone (✓
  when verified), the sign-in email and whether it is confirmed, the profile
  email when it differs, the join date and the start of the id, with a warning
  when the profile email is not the sign-in email. Until that migration is
  applied the sign-in part is left out.
- Adding or removing requires a **reason of 3–500 characters**. It is enforced
  in the RPC, not only in the form.
- The confirmation names the person and spells out the consequence — *"Every
  order they place will be free in full — delivery fee included — with no cap"*
  — rather than asking "Are you sure?".
- Membership is **deactivated, never deleted**, so an order stamped `is_comped`
  months ago stays explicable.
- `comp_member_audit` is permanent. It deliberately does **not** use
  `ops_change_events`, which self-prunes after one day: fine for operational
  noise, useless as a money trail.
- The audit list's **Time** column is Riyadh time, `YYYY-MM-DD HH:mm:ss`, with
  Latin digits in both languages (since 2026-11-12). It used the device's zone
  and, in Arabic, Arabic-Indic digits and a 12-hour clock, so an owner abroad
  read a different time from the one recorded in Riyadh.

Every write goes through `admin_set_comp_member`, which is SECURITY DEFINER and
gated on `public.is_admin()` — role **and** AAL2. There is **no client write
grant** on either table, so the console cannot bypass that path even by
accident.

## What the customer sees

The checkout screen reads its own `comp_members` row (RLS permits exactly one
row: your own) and shows a **Complimentary** line plus *"This order is on us —
nothing to pay."* Without it the customer would see full price and then be
charged nothing, which is a confusing way to give someone a gift.

This is display only. `computePreviewTotals` is a preview; the server reads the
table itself and never trusts a client flag, so a forged one changes nothing
about what is charged. The preview **skips the coupon and loyalty rows entirely
for a comped customer**, because the server skips both — showing them would
display two reductions that never happen and report a comp smaller than the
`comp_discount_amount` the order actually records.

`computePreviewTotals` carries a second server rule for the same reason: loyalty
is **pickup only**, so a delivery order is shown no redemption
([`LOYALTY.md`](LOYALTY.md) §2). A comped order reports
`loyaltyBlockedByChannel: false` even on delivery — it already says why it costs
nothing, and two explanations for one absent discount is worse than one.

Since 2026-11-14 it also carries the redemption rule itself, exactly: only whole
points that fit the order, none when fewer than `min_points_to_redeem` fit, and
the delivery fee counted in what points may cover (gap PG-31,
[`LOYALTY.md`](LOYALTY.md) §1). It used to take the balance times the point
value, capped at the goods. The comp is unaffected: a comped order uses no
points either way, and `previewParity.test.ts` includes a comped cart that
checks this against the server.

Since 2026-11-17 checkout re-reads the redemption settings when it opens, when
the points switch is turned on and at submission, and refuses a submission whose
points figures the fresh settings would change ([`LOYALTY.md`](LOYALTY.md) §1).
That guard never fires on a comped order, because a comped order uses no points
on either side of the comparison; the comp has its own re-check
(`decideCompChange`), unchanged.

The **earning** estimate added by `20260908120000` is not computed in the client
at all — `preview_loyalty_points` asks the server, which runs the same
`compute_order_snapshot` that will grant the points, so a comped customer is
shown nothing to earn because the server says so rather than because the app
remembered to ask. That is deliberate: it is the only arrangement where the
comp guard cannot be forgotten in one of the two places.

**The membership is re-read immediately before the order is submitted.** An
administrator can revoke a comp while checkout sits open; the mount-time read
never re-runs, so the screen would keep showing 0.00 while `place_order`
re-reads the now-inactive membership and charges in full — the customer charged
**more** than they were shown. `decideCompChange` (`checkoutGuards.ts`) makes
that decision, and it is deliberately asymmetric: losing the comp corrects the
screen and refuses the submission; gaining one only corrects the screen, since
charging less than displayed breaks nothing; and an answer that could not be
read blocks nothing at all, because a flaky network must not refuse a valid
order and the server remains the authority.

**A customer can read only two columns of their own row** — `profile_id` and
`is_active` — through a column-level grant. RLS filters rows, not columns, so
the own-row policy alone would have handed over `note`, which holds the
*administrator's* private reason, written about the customer rather than for
them, and `added_by`, which is an admin's user id.

The receipt carries the same line — without it a comped receipt reads
*"Subtotal 64.00, Delivery 15.00, Total 0.00"* and does not add up on the page.

## Files

| File | What it does |
| --- | --- |
| `supabase/migrations/20260826090000_comp_members.sql` | `comp_members`, `comp_member_audit`, three admin RPCs, `orders.is_comped` / `orders.comp_discount_amount` |
| `supabase/migrations/20260826100000_comp_order_totals.sql` | `place_order`, `compute_order_snapshot`, `insert_order_from_snapshot` |
| `supabase/migrations/20260826110000_checkout_zero_total_idempotency.sql` | `begin_checkout_session` retry fix |
| `supabase/migrations/20260827090000_admin_search_phone_normalization.sql` | applied 2026-08-27 — `admin_search_role_candidates` normalizes phone on both sides |
| `supabase/migrations/20260827100000_comp_members_by_phone.sql` | applied 2026-08-27 — `phone_e164`, the claim, three ownership hooks, four admin RPCs |
| `supabase/migrations/20260827110000_comp_erasure.sql` | applied 2026-08-27 — `anonymize_account_data` reaches the comp tables |
| `supabase/tests/comp_members_test.sql` | 27 cases — the first suite anywhere that places a zero-total order |
| `supabase/tests/admin_search_phone_normalization_test.sql` | 6 cases — every typed shape of a number finds its customer |
| `src/lib/compMembersApi.ts`, `src/components/admin/CompMembersPanel.tsx` | the console panel |
| `src/components/admin/CandidateIdentity.tsx` | the identity line both the comp and role searches show (`20261214120000`, not yet applied) |
| `apps/mobile/src/features/checkout/previewTotals.ts` | the preview line |
| `supabase/functions/_shared/lazywait.ts` | the POS label |

## Deploy order — this one matters

1. ~~**Apply the three migrations, in filename order.**~~ **DONE 2026-08-26.**
   Nothing existing was touched: `comp_members` started empty and all 44 live
   orders were verified unchanged. Each target was named explicitly, one call
   per file — the frozen Moyasar migration sorts ahead of all three and a bulk
   apply would have swept it in.
2. **Then** ship the app build. `CUSTOMER_ORDER_SELECT` now names `is_comped`
   and `comp_discount_amount`, and PostgREST rejects the **whole** select when
   one column is missing — so a build that reaches customers first would make
   order history fail to load entirely rather than degrade. Same trap as
   `ORDER_ITEM_SELECT` and `lazywait-sync` (CLAUDE.md §8).
3. ~~**Then, separately,** redeploy `lazywait-sync` for the POS label.~~
   **DONE 2026-08-26 (v5).** It was order-independent: the worker reads orders
   through `claim_lazywait_sync_batch`, which returns `setof public.orders`, so
   a missing column would have yielded `undefined` rather than a failed select.

Each of the three is its own owner action under CLAUDE.md §5; two are done and
only the app build is outstanding.

## Known follow-up, not fixed here

`customer_order_state` reports `'final_failure_refund_pending'` for a paid order
whose POS sends exhaust the retry budget. For a comped order that is refund
language for money nobody paid, and `order_refund_due` (which requires
`total > 0`) will never enrol it. The defect pre-dates this work; comped orders
make it reachable. Flagged rather than fixed, because changing refund language
was payment-adjacent and §6 was in force when this was written (the freeze ended
2026-11-11; the gap is still open and unscheduled, and the customer copy for it
is `oc_failed_refund_pending_body`: a comped customer whose POS sends fail is
told their payment will be refunded, though nothing was paid and no refund can
be enrolled).

## Comped orders and the customer order limits (2026-11-12)

`20261005120000_server_input_bounds` (**applied 2026-11-13 16:43:01 UTC**,
`MIGRATIONS.md` ledger row 111; it was "written, NOT applied" when this section
was written) adds three refusals to `place_customer_order`: no verified phone, too many open orders,
too many orders in the hour. A comped customer's cash order goes through that
wrapper like any other — `SM-2026-000055` and `-000056` did — so the rules apply
to comps too. That is intended: a comp is free food with no cap, which is where
an order limit matters most.

What was checked, on the local chain (`server_input_bounds_test.sql` CASE 12):

- a comped, phone-verified customer still gets `total` 0.00 and `is_comped`
  true through the wrapper;
- the sixth open comped order in 24 hours is refused, like anyone's;
- a comp keyed on the profile of an account with no verified phone does not
  let that account order. Comps added by phone are claimed only when the phone
  is confirmed, so they are verified by construction. Read live 2026-11-12:
  `comp_members` holds 1 row, 0 active.

What does not go through the wrapper: the online zero-total path
(`begin_checkout_session` → `insert_order_from_snapshot`) was frozen under
CLAUDE.md §6 when this was written (the freeze ended 2026-11-11) and is not
covered by these rules. The call centre has no
order-creation path at all.

The app-side change in `apps/mobile/src/services/api.ts` is that `placeAndSync`
now reads the server's sentence out of the error body, so a refusal shows its
own copy instead of the generic apology. It does not change what a comped order
costs or shows.

## How fast a free order reaches the branch (2026-12-28)

With card chosen, a free order waited up to a minute for the POS job. Migration
`20261226120000` sends it at once (`LAZYWAIT.md`, *How fast an order reaches the
branch*), and the waiting window no longer says "Payment received" on it, from the
next app build.

## Coupon usage is read through an admin RPC (2026-09-14)

`couponsApi.listReferencedCodes()` used to select `orders.coupon_code` directly.
That column is **not** in the allowlist `orders` exposes to `authenticated`, so
the query failed outright against Production and the Promo Codes panel could not
load at all — found by the 2026-09-13 security audit (finding 2.7).

The obvious fix — granting the column — was tried and **rejected by the test
suite**, correctly. `order_read_contracts_test` CASE 1 pins the exact set of
columns a customer may read on `orders`; `customer_id`, `customer_name` and
`customer_phone` are deliberately held outside it, and widening that allowlist
for an admin screen would have loosened a customer-facing boundary to gain an
internal convenience.

Usage counts now come from `admin_coupon_usage_counts()` — `SECURITY DEFINER`,
gated on `is_admin()` (role **and** AAL2), returning `{CODE: count}`. No new
column exposure, and the aggregate is computed in the database rather than by
shipping every order's coupon code to the browser to be counted there.

## The delivery minimum counts the discount (2026-12-30)

Owner request 2026-12-30. A branch's delivery minimum is compared with the goods **after** the promo
code or first-order gift, by the server (`20261231120000`, `MIGRATIONS.md` §108, applied 2026-12-31)
and by the app.

- With a minimum of 25.00 and the 15% gift, the goods must reach 29.41. At 28.00 the customer pays
  23.80, so delivery is refused.
- The app says that the discount is the reason, how much to add, and that pickup is open. The amount
  to add allows for the gift applying to the added items too.
- The delivery fee does not count. Pickup has no minimum.
- A comp is not a discount here: a comped customer's goods are judged at their full value.
- Loyalty points are not counted. They cannot be spent on delivery while they are pickup only; if
  that changes, this rule needs a decision.

## The first-order gift (2026-12-28, LIVE since 2026-12-29)

Owner request 2026-12-28: a discount on a customer's first order, by itself, once per phone
number, with no wallet. **Owner decision 2026-12-29: 15%, no minimum, for every customer,
earlier customers included.** The rule for earlier customers is `20261229120000`, applied
2026-12-29 (`MIGRATIONS.md` §106). **Live:** the owner created the code on 2026-12-29 (read live 2026-12-31: one active gift code, 15%, no minimum). Steps:
`OWNER_ACTIONS.md` §108. First migration: `MIGRATIONS.md` §104.

**It is a promo code with a box ticked.** In Promo Codes, *First-order gift* marks a code.
Its amount, minimum spend, end date and usage limit are the ordinary fields. The database
adds two rules: it never makes an order free (a fixed amount needs a minimum spend above it;
a percentage must be under 100 and needs no minimum), and only one gift is active at a time. **It starts as soon as the code is created**, and
Stop ends it.

**Who gets it (from `20261229120000`).** A signed-in customer with a phone number who has not
used a gift. Each customer gets it once, on the next order.
- **Owner decision 2026-12-31: the gift starts again for everybody**, also customers who used
  it. A use before the restart moment, 2026-12-31 05:17:54 UTC, does not count; a use after it
  is that customer's one use (`20261231140000`, `MIGRATIONS.md` §110, applied 2026-12-31 05:26:11 UTC;
  `OWNER_ACTIONS.md` §117). Another restart is one call of `restart_first_order_gift`, on the
  owner's word.
- An order placed without the gift does not count: one from before the offer, one from app
  version 1.0, or one with another promo code.
- A cancelled gift order, or one the system gave up on, gives the gift back.
- A stopped gift's orders still count, so a new gift code is not a second gift.
- The phone number is remembered as a keyed hash, so deleting the account and signing up
  again with the same number does not give a second gift. The number itself is not kept.
- A comped customer is not offered it.
- The order that uses it earns no loyalty points (owner request 2026-12-31, `20261231150000`;
  `LOYALTY.md` §3d), and no points can be spent on an order with a promo code or gift discount
  (`20261231160000`, applied the same day; `LOYALTY.md` §3e).

**What the customer sees.** A card on the menu, for a guest too, and a card at checkout.
At checkout the discount is in the total with no code typed. Under the minimum the card says
how much is missing. A promo code replaces the gift for that order; they never add up.

**What the app sends.** The gift's code, in the order's coupon field, for cash and card.
Before sending, the app reads the gift again. If it changed or ended, the customer sees the
new total and confirms again. A gift the server refuses stops the order with a message; the
customer is never charged more than the screen showed.

**Version 1.0 does not apply it.** It does not know the gift, and its orders are unchanged.

**A tolerated gap.** One open unpaid card checkout does not block a second try, so a failed
card payment can be followed by cash. Two card payments opened and paid at the same time can
therefore both carry the gift.

**Before it starts:** the offer's terms in the offers and loyalty terms, and a line in the
privacy policy about the kept trace of the phone number (`OWNER_ACTIONS.md` §108).
