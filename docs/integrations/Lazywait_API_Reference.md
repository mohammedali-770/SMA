# Lazywait API v2 — Reference (scaffold)

> **This is a repo-maintained SCAFFOLD, not the vendor document.** The verbatim
> **Lazywait API Reference** is **owner-supplied** and, when provided, MUST be
> committed here to **replace/augment** this file. Every field still marked
> **[ASSUMPTION]** below is a documented guess that Lazywait must confirm — see
> the "STILL ASSUMED" section at the end.
>
> **Partial confirmation, 2026-08-24.** The owner supplied the vendor contract
> for **one endpoint** — `POST /pos/orders/create` — and the Create Order
> sections below now reflect it. That does not make this file the vendor's
> reference: it covers 1 of the 27 endpoints, and it describes a **pickup** order
> and says nothing about delivery. It was read from `apiv2-dev.lazywait.com` —
> **the host this integration actually posts to** (confirmed 2026-08-24; the dev
> host is the live POS for this branch, see `docs/LAZYWAIT.md`), so it describes
> the endpoint we use rather than a different environment's. An earlier revision
> of this note said we POST to production and called host parity unverified; that
> was wrong. The scaffold warning stands regardless: one document covering one
> endpoint is not the vendor reference.

Typed client: `supabase/functions/_shared/lazywaitApi.ts`
(request interfaces + pure serializers + runtime validators for all 27 endpoints,
layered over the audited transport in `supabase/functions/_shared/lazywait.ts`).
Contract tests: `supabase/functions/_shared/lazywaitApi.test.ts` with synthetic
fixtures under `supabase/functions/_shared/__fixtures__/lazywait/`.

- Base URL + `client_id` are non-secret (`integration_settings.public_config`).
- The API token is a **server-only** `Bearer` secret, injected by `lazywaitFetch`
  and never present in any serialized body/query, log, or client bundle.
- Environment note: examples use `https://apiv2-dev.lazywait.com/v1`. The live
  POS host is `https://apiv2.lazywait.com/v1` since 2026-12-27. The `lw_live_` key
  prefix in examples is a placeholder; the real token lives server-side only.

## Endpoint coverage (27)

Legend: **C** = confirmed/known casing · **A** = assumption pending Lazywait.

### POS orders (9)
| Method | Path | Client method | Notes |
|---|---|---|---|
| GET | `/pos/order` | `getOrder` | query `branch_id`, `order_ref` |
| GET | `/pos/orders/active-orders` | `getActiveOrders` | optional `branch_id`, `user_id`, `lookback` |
| GET | `/pos/orders/search` | `searchOrders` | `query` (+ pagination when both) |
| POST | `/pos/orders` | `fetchOrders` | body `order_refs: string[]` **[A]** |
| POST | `/pos/orders/create` | `createOrder` | pickup body **C** (vendor contract 2026-08-24, dev host); delivery sent since 2026-08-27 (the destination in `delivery_address` and the `عنوان التوصيل:` line of `order_details`, Arabic only since 2026-12-27; corrected 2026-11-26 from "**[A]**, gated") |
| PUT | `/pos/orders/:order_ref` | `updateOrder` | `order_items` = **full replacement** **[A]**; `order_ref` in path only |
| POST | `/pos/orders/update-cash-payment` | `updateCashPayment` | `Trans_Amount` **C** — Tap-frozen, typed only |
| POST | `/pos/orders/update-online-payment` | `updateOnlinePayment` | **Vendor contract confirmed 2026-11-19, see below.** **No caller since 2026-11-19**: `pushLazywaitOnlinePayment` was removed; the payment travels on the Create Order ticket (`order_payments`) |
| POST | `/pos/orders/void-all` | `voidAll` | `cancelation_reason` (documented spelling) **C** |

### Menu products (6)
| Method | Path | Client method | Notes |
|---|---|---|---|
| GET | `/menu/products/items` | `listItems` | pagination `offset`+`limit` only when BOTH present |
| GET | `/menu/products/item` | `getItem` | query `menu_item_id` |
| POST | `/menu/products/item` | `createProduct` | create/upsert **[A: confirm vs update]** |
| PUT | `/menu/products/item` | `updateProduct` | update-only **[A: confirm]**; `user` object shape **[A]** |
| DELETE | `/menu/products/item` | `deleteProduct` | identify by query `menu_item_id` **[A]**; returns plain-text `ok` |
| POST | `/menu/products/delete-items` | `deleteProductsBulk` | body `menu_item_ids: string[]` |

### Menu categories (5)
| Method | Path | Client method | Notes |
|---|---|---|---|
| GET | `/menu/products/categories` | `listCategories` | |
| POST | `/menu/products/category` | `createCategory` | create/upsert |
| PUT | `/menu/products/category` | `updateCategory` | update |
| DELETE | `/menu/products/category` | `deleteCategory` | identify by query `category_id` **[A]**; returns plain-text `ok` |
| POST | `/menu/products/delete-categories` | `deleteCategoriesBulk` | body `category_ids: string[]` |

### Addons (6)
| Method | Path | Client method | Notes |
|---|---|---|---|
| GET | `/menu/addons` | `listAddons` | |
| GET | `/menu/addons-groups` | `listAddonGroups` | |
| POST | `/menu/addons` | `createAddon` | `alert_level` NUMERIC **C**, `consumption` OBJECT **C** |
| DELETE | `/menu/addons/:addonId` | `deleteAddon` | path param |
| POST | `/menu/addons-groups` | `createAddonGroup` | `auto_selected_addons` + `included_custom_addons_ids` STRING[] **C** |
| DELETE | `/menu/addons-groups/:addonsGroupId` | `deleteAddonGroup` | path param |

### Platform (1)
| Method | Path | Client method | Notes |
|---|---|---|---|
| GET | `/platform/branches` | `listBranches` | branch id mapping source |

## `POST /pos/orders/update-online-payment` — vendor contract (owner-supplied 2026-11-19)

Lazywait's own documentation, titled "Record Card Payment": *"Record an
online/card payment (e.g. from a NearPay terminal) against an order. All of the
fields below except names/driver_\* are required — a missing one returns 400
'Missing required fields'."* The table, as published, marks `rrn`, `status`,
`acquirer_key` and `softpos_key` optional as well, and that is what the call
was measured against. Response: `{ "success": true }`.

| Field | Type | Required | Vendor description | What we SENT (`paymentSync.ts`, until the call was removed on 2026-11-19) |
|---|---|---|---|---|
| `client_id` | string | yes | Your client ID | the integration's client id |
| `branch_id` | string | yes | Branch ID | the branch's `lazywait_branch_id` |
| `order_ref` | string | yes | Order reference ID | the order's `lazywait_ref` |
| `Trans_Amount` | number | yes | Transaction amount | the server-trusted order total |
| `tid` | string | yes | NearPay TID | `MOYASAR-APP` (no terminal exists) |
| `pos_terminal_id` | string | yes | POS terminal ID | `MOYASAR-APP` |
| `nearpay_terminal_id` | string | yes | NearPay terminal UUID | `MOYASAR-APP` |
| `Approval_No` | string | yes | Approval / auth code | Moyasar's payment id |
| `Card_Number` | string | yes | Masked card number (example `****1234`) | `****` + the last four, or `****` alone |
| `Card_Type` | string | yes | Card scheme (example `VISA`) | the stored scheme upper-cased (`MADA`, `VISA`), else `CARD` |
| `transaction_uuid` | string | yes | Gateway transaction UUID — idempotency key | Moyasar's payment id |
| `rrn` | string | no | Retrieval reference number, ≤ 64 chars | not sent |
| `status` | string | no | `approved`, `reversed` or `refunded` | `approved` |
| `acquirer_key` | string | no | `snb`, `surepay` or `neopaas` | not sent |
| `softpos_key` | string | no | `nearpay`, `edfapay` or `neopaas` | not sent |
| `names` | object | no | Localized payment-method label | `{ en: 'ONLINE CREDIT CARD', ar: 'بطاقة ائتمانية' }` |
| `driver_name`, `driver_id` | string | no | Optional driver | not sent |

*Corrected 2026-11-26: the column above is what `paymentSync.ts` sent until the
call was removed on 2026-11-19; nothing sends it now. The typed builder
`buildUpdateOnlinePaymentRequest` (`_shared/lazywaitApi.ts`) cannot produce the
three terminal ids the vendor marks required (it builds `client_id`, `branch_id`,
`order_ref`, `Trans_Amount`, `Approval_No` and optional card fields), so a call
built with it would be refused with 400.*

**Answered, then moot:** the call was accepted with `MOYASAR-APP` in all three
terminal ids (SM-2026-000110), so they are not validated as real terminals. It
recorded nothing visible in the POS list, and was removed on 2026-11-19. The
payment line on Create Order is what the list reads; its Paid column takes
`payment_amount` (measured with probe order #10, see `LAZYWAIT.md`).

## Field casing (preserve exactly — case-sensitive)
| Field | Where | Type |
|---|---|---|
| `Trans_Amount` | cash/online payment | number (server-trusted) |
| `Approval_No` | online payment | string |
| `Card_Type` | online payment | string |
| `Card_Number` | online payment | string (redacted from logs) |
| `transaction_uuid` | payment | string (stable per gateway txn) |
| `cancelation_reason` | void-all | string (documented spelling — one "l") |
| `alert_level` | addon | **number** (not string) |
| `consumption` | addon | **object** (not scalar) |
| `auto_selected_addons` | addon group | **string[]** |
| `included_custom_addons_ids` | addon group | **string[]** |
| `menu_item_id` / `category_id` / `branch_id` / `addon_id` / `price_id` | catalog + orders | string |
| `addons_group_id` | catalog add-on **groups** only — **not** an order add-on field | string |
| `names` | order item + order add-on | **object** `{ en, ar }` (not a string) |
| `details` | order **item** | string (per-item note) |
| `order_details` | order | string (order-level note) |
| `customer_cell` | order | string — **local subscriber number**, never E.164 |
| `country_code` | order | string — dialling prefix, e.g. `"+966"` |
| `order_delivery_fee` | order | number (**not** `delivery_fee`) |

## Create Order — server-owned identity fields (NEVER sent in create/update)
`order_ref`, `order_id`, `order_number`, `order_date` are owned by the POS and are
stripped from every create/update body (enforced in `serializeCreateOrder` /
`buildUpdateOrderRequest`; `order_ref` on update travels in the URL path only).

## Retry / idempotency safety
Create Order has **no idempotency key**. The client refuses to re-POST once a
Lazywait `order_ref` is stored (`shouldResendCreateOrder`), and outcomes are
classified by `classifyCreateOrderResult` so a customer is never told "confirmed"
without a usable `order_ref` (ambiguous → confirmation-required, never a blind
resend).

---

## Create Order — the confirmed pickup body (contract 2026-08-24)

Only `client_id`, `branch_id` and a non-empty `order_items` are **required**;
every other field is optional. What `buildCreateOrderPayload` sends today:

```json
{ "client_id": "…", "branch_id": "<lazywait_branch_id>", "order_type": "pickup",
  "order_items": [{
    "menu_item_id": "<products.lazywait_item_id>",
    "name": "<server name>",
    "names": { "en": "Beef Burger", "ar": "برجر لحم" },
    "quantity": 2, "price": 25.00,
    "menu_category_id": "<categories.lazywait_category_id>",
    "price_id": "<products.lazywait_price_id>",
    "details": "No onions",
    "addons": [{ "addon_id": "<modifiers.lazywait_addon_id>", "name": "Extra Cheese",
                 "names": { "en": "Extra Cheese", "ar": "جبن إضافي" },
                 "quantity": 1, "price": 5.00 }]
  }],
  "customer_name": "<name registered in Lazywait|orders.customer_name|Guest>",
  "customer_id": "<profiles.lazywait_customer_id>",
  "customer_cell": "541234567", "country_code": "+966",
  "order_details": "<orders.notes>",
  "source": "Spicy Meal App" }
```

### Confirmed by the contract, promoted out of the assumed gate
| Field | Source in our data |
|---|---|
| `order_items[].price_id` | `product_variants.lazywait_price_id` (the ordered tier), falling back to `products.lazywait_price_id` for an untiered line |
| `order_items[].menu_category_id` | `products.category_id` → `categories.lazywait_category_id` |
| `order_items[].names{en,ar}` | `order_items.name_en` / `name_ar` |
| `order_items[].details` | `order_items.note` (per-item kitchen note) |
| `order_items[].addons[].addon_id` | `order_item_modifiers` → `modifiers.lazywait_addon_id` |
| `order_details` | `orders.notes` (order-level note) |
| `customer_id` | `profiles.lazywait_customer_id` |
| `customer_cell` + `country_code` | `orders.customer_phone`, split |
| `is_paid` | **Sent since 2026-11-19, for a card order with a captured payment only** (corrected 2026-11-26; this row said "not wired to the live worker"; see the `is_paid` row in the money table below and `LAZYWAIT.md`) |
| `delivery_address` | the confirmed top-level field, sent on a delivery order; **Q2 is closed** (corrected 2026-11-26 from "name only ... still Q2"), and the POS does not render it (Q8), so the destination is also repeated into `order_details` |

### Corrections — assumptions the contract proved WRONG
| Was assumed | Actually | Where fixed |
|---|---|---|
| `delivery_fee` | **`order_delivery_fee`** | `serializeCreateOrder` |
| `delivery_notes` | **no such field**; order note is `order_details`, per-item note is `order_items[].details` | removed from `CreateOrderRequest` |
| `addons[].addons_group_id` | not part of the order add-on object; it belongs to the catalog add-on-**group** endpoints. The add-on object is `{addon_id, names{en,ar}, price, quantity, is_included_in_custom_addons}` | `serializeCreateOrderItem` |
| `customer_cell` as E.164 | **split**: local subscriber number in `customer_cell`, prefix in `country_code` | `splitPhoneForPos` |

### Deliberate omissions (confirmed field, not sent)
| Field | Why not |
|---|---|
| ~~`subtotal`, `discount`, `tax`, `total`, `order_delivery_fee`~~ | **NOW SENT (2026-08-27, Q9 answered).** Ticket #3 printed `0.00` for subtotal/VAT/total on an order whose lines were right there at 23.00 and 5.00 — proving the POS **displays** what it is given rather than computing from the lines. All five are copied verbatim from the order snapshot (`orders.subtotal`, `vat_amount`, `total`, `delivery_fee`, and the three discount columns summed). `tax` is the VAT **contained within** `total`. **Changed 2026-12-27:** `subtotal`, `discount`, `order_delivery_fee`, line prices and add-on prices are sent **without VAT**, because the production POS adds it when it prints (`LAZYWAIT.md`, payload section). |
| `tax_percentage` | Still not sent. Optional, and the explicit `tax` amount says the same thing. A percentage is the one field that could invite the POS to recompute `subtotal × 1.15` and print 32.20 on a 28.00 order. |
| `is_paid` | **Sent since 2026-11-19, for a card order with a captured payment only** (owner decision; `LAZYWAIT.md` "`is_paid` is sent"; corrected 2026-11-24, this row said "Still not sent"). Every other order omits it. What an order is *worth* is not whether it has been *settled*, which is why the flag needs the captured payment record. |
| `is_included_in_custom_addons` | Nothing in our data model says whether a modifier came through a custom-addons group. Optional, so omitted rather than guessed. |
| ~~`metadata`~~ | **Sent since 2026-12-30** with the delivery point; also carries our order number as `app_order_number` once `lazywait-sync` is deployed (`LAZYWAIT.md`, *Create Order payload*). |
| `order_status_id`, `created_by`, `order_pickup_date`, `people_count`, `total_calories`, `printer_ids`, `table_*`, `area_*`, `user_*`, `customer_email` | Available and optional; nothing in the current flow needs them, and pickup tickets are correct without them. |
| `name` (item and add-on) | The inverse case: **not** in the contract, but sent anyway. Pickup sync has worked in Production with it, which is evidence the API tolerates undocumented fields and no evidence that dropping it is safe. `names` is sent **in addition to** `name`, not instead of it. If a Production check shows the POS reads `names`, `name` can go then. |

### Money — how a line adds up
`order_items[].price` is the **bare item price**: `order_items.unit_price` already
includes the selected modifiers (`place_order` adds them in), and the contract's
example sums the add-on prices into the order (`25 + 5 = subtotal 30`). Emitting
the modifier-inclusive price *and* the add-on lines would charge add-ons twice, so
the serializer subtracts them back out. The invariant
`price + Σ(addon.price × addon.quantity) === unit_price` is asserted in
`lazywait.test.ts` (the sum is over **mapped** add-ons only: an unmapped
modifier is written into `details` as text and its money stays inside `price`).
Both prices are then sent without VAT, at four decimals (2026-12-27). The Lazywait response total remains **untrusted**.

---

## Snooze fields in the menu (observed 2026-12-27, not documented by the vendor)

On each `prices[]` row of `GET /menu/products/items` and each row of
`GET /menu/products/categories`, keyed by branch id:

| Field | Shape | Notes |
|---|---|---|
| `stock_snoozed` | `{ branch_id: boolean }` or null | stays `true` after the end time |
| `stock_snoozed_until` | `{ branch_id: ISO time }` or null | a branch can be missing |
| `stock_snoozed_channels` | `{ branch_id: string[] }` or null | seen: `pos`, `qr`, `call_center`, `lazywait_app`, `deliverect`, `locate`; missing = every channel |

Read by `lazywait-snooze-sync` (`../LAZYWAIT.md`, *Snoozed items*). `/menu/addons`
carries no snooze field.

## `GET /pos/order` — what `lazywait-payment-sync` reads (vendor page, read 2026-12-27)

Query `client_id`, `branch_id`, `order_ref`. The answer is a bare object, with no `data`
wrapper: `order_ref`, `order_id`, `order_number`, `client_id`, `branch_id`,
`order_status_id` (text; words seen: `../LAZYWAIT.md`, *Order status from Lazywait*), `total`, `is_paid` (true or false),
`order_items[]`, `order_payments[]`. Only `order_ref`, `order_status_id` and `is_paid` are
used. The rate limit is 60 requests a minute per key.

## `GET /menu/products/items` — the confirmed response shape (observed 2026-08-24)

Not from the contract document: read directly off the **production** host's own
response, cached in `lazywait_catalog_items.raw`. Recorded because the field
names here are what the catalog import depends on, and getting one wrong emptied
the entire app menu without any endpoint reporting an error.

```jsonc
{
  "menu_item_id": "92dd15fb-…", "id": "92dd15fb-…",
  "names":   { "en": "Chicken Wings", "ar": "أجنحة الدجاج" },
  "details": { "en": "Five or ten pieces…", "ar": "خمس أو عشر قطع…" },
  "menu_category_id": "be06eeb9-…",     // NOT `category_id`
  "active": true, "show_online": true, "photo": null, "sort_id": null,
  "source": "XLS",                       // or "DASHBOARD"
  "branches_ids": ["0dDRHGE1hSBZjDvgg1bN", …],
  "prices": [
    { "price_id": "20005a3e-…",
      "names": { "en": "Small", "ar": "صغير" },
      "price": 6.086956521739131,        // <- THE MONEY. EXCLUDES VAT.
      "active": true, "show_online": true, "taxable": true, "calories": 0,
      "menu_item_id": "92dd15fb-…", "menu_category_id": "be06eeb9-…" },
    { "price_id": "85b9b63d-…", "names": { "en": "Large", "ar": "كبير" },
      "price": 11.304347826086957, "active": true, "show_online": true }
  ]
}
```

| Fact | Evidence |
|---|---|
| The price key is **`price`**, not `price_with_vat` / `price_excluding_vat` / `net_price` | all 147 Production price rows carry `price`; only 21 carry `price_with_vat` |
| `price` is **VAT-EXCLUSIVE** | on every row that has both, `price_with_vat === price × 1.15` exactly (45.21739130434783 → 52; 66.08695652173914 → 76). For spreadsheet rows the shelf price is likewise `price × 1.15` (6.086956521739131 → 7.00) |
| An item names its category **`menu_category_id`** | `category_id` is absent from every item |
| The description is **`details{en,ar}`** | same shape as `names` |
| `show_online` appears on the **category, the item AND the price** | e.g. the "Offers" category and the "Change to Wedgez" price are both `false` |
| One item can carry **many** prices | 30 of 61 Production items are multi-price; "Coral" has 11 |

**Two menu generations coexist in the live catalog.** Items carry
`source: "XLS"` (uploaded from a spreadsheet) or `source: "DASHBOARD"` (authored
in the portal). As of 2026-08-24 Production held 57 XLS items **plus 4 leftover
DASHBOARD items at older prices** — "Dinner Family Meal" (52/64/76 vs the XLS
"Diner Family Meal" at 65/80/95), "Slices Family Meal" (44/56/68 vs 55/68/85),
a second "Extreme" (25 vs 29), and "Macaroni Béchamel" whose `menu_category_id`
resolves to no returned category. Three sit in the hidden "Offers" category, so
honouring `show_online` keeps them off the menu; the orphan lands in an inactive
"Uncategorized" bucket. **Cleaning them up is the owner's call inside Lazywait —
the import deliberately does not guess which price is current.**

## STILL ASSUMED

**Superseded 2026-08-27 — delivery is live, and three of these questions are
answered by real printed tickets.** This paragraph used to say the worker "stays
pickup-only, and delivery orders are still held at `blocked` /
`delivery_schema_unconfirmed`". That stopped being true when migration
`20260827120000` removed the insert-time block and `lazywait-sync` v6 shipped.

**Q1 — ANSWERED, accepted.** `order_type: "delivery"` is accepted.

**On the day it was answered (2026-08-27):** seven delivery orders created real
POS tickets — SM-2026-000059 → #3 through SM-2026-000065 → #9, consecutively —
every one on the first attempt (`sync_attempt_count` 0, no retries).

**Re-read live 2026-08-31: seventeen delivery orders are `synced`, and all
seventeen went first attempt.** The claim is dated rather than restated, because
the previous revision wrote a bare "Seven" that was already wrong within days.

One caveat that the "consecutively" above can mislead on: **the `#N` is the
POS's own per-day ticket number, not a global sequence.** Across those seventeen
orders the numbers run #1–#9 and repeat. So a ticket number identifies an order
only together with its date, and two orders can legitimately both be "#3".

**Q8 — ANSWERED, negatively.** The POS does **not** render `delivery_address`.
The printed ticket shows `Order Type: Delivery` but no address row; the
destination arrives only through the duplicated `order_details` note. That is why
the duplication is permanent rather than provisional.

**Q9 — ANSWERED.** Money is sent and it prints. Confirmed on ticket **#9** for
SM-2026-000065: `Subtotal 84.00 / VAT 10.96 / Total 84.00`, against a stored
total of 84.00 and `vat_amount` 10.96.

Exactly two questions remain genuinely open: **Q3** (coordinates — the
contract has no coordinate field anywhere) and **Q10** (whether the POS sums
`addons[].price` into the line price). Q2 is **closed**, not open:
`order_deliveries[]` is POS-side output, sent empty even on the vendor's own
pickup sample, so nothing is guessed for it. See
`docs/lazywait-delivery-open-questions.md`.

The typed client's `allowAssumedFields: true` gate (default **OFF**) still exists
for the genuinely-assumed remainder.

### Assumed field names/shapes (please correct)
| Assumed field | Assumed shape | Used for | Status |
|---|---|---|---|
| ~~`order_type: "delivery"`~~ | string | delivery create | **Q1 ANSWERED 2026-08-27 — accepted.** Seven orders created real tickets that day (#3 … #9), all first-attempt; seventeen as of 2026-08-31, still all first-attempt. No longer an assumption. |
| `order_status_id` for a new delivery order | string | delivery create | Q1 — `"new-order"` is the documented *pickup* value |
| ~~`order_deliveries[]` element shape~~ | unknown | delivery | **Q2 CLOSED (corrected 2026-12-10; this row said Q2 was open).** `order_deliveries[]` is POS-side output, sent empty even on the vendor's own pickup sample; we send nothing for it and guess no element. See the paragraph above the table. |
| ~~`delivery_address` contents~~ | string | delivery | **Q2 CLOSED (corrected 2026-12-10; this row said Q2 was open).** The confirmed top-level field is sent on a delivery order; the POS does not render it (Q8), so the destination is repeated into `order_details`. See the `delivery_address` row above. |
| `latitude`, `longitude` | number, top-level | delivery | **Q3, 2026-12-30: not top-level numbers.** The description names no location field, but `GET /pos/order` on an order from Lazywait's own app returns `location: { latitude, longitude }` and the same under `metadata.address.location`. Both are sent since 2026-12-30 (`deliveryPoint`), and dropped on a 400. Create Order did not save `location` until Lazywait fixed it; the drivers' app showed the point on a test order of 2027-01-01 |
| `order_delivery_fee` on a delivery order | number | delivery | Q6 — name confirmed. **Q9 is answered and money IS now sent**; this field is emitted only on a delivery order and only when the fee is > 0 (it is 0.00 at Nasserah today, so no live ticket has exercised it yet). |
| (address/lat-long visibility) | n/a | delivery | **Q8 ANSWERED 2026-08-27, negatively.** A real ticket shows NO address row — `delivery_address` is not rendered. The destination reaches the kitchen only via the `order_details` note, which is why that duplication is permanent. |

### Other items to confirm
- **Answered 2026-12-27: production is the live host.** Create Order, the
  branch and the menu endpoints work there with the same shapes; the ids differ,
  so branches and menu were imported again, and line prices had to lose their VAT.
  The text it answers: the live POS is the dev host,
  so Create Order is documented and exercised on the same environment. If the
  integration is ever pointed at `apiv2.lazywait.com`, none of this is known to
  transfer — the catalog ids (`client_id`, item/addon ids) would differ, and
  field parity between the hosts would need confirming from scratch.
- Dev vs prod base URL + compatible API-key prefix (`lw_live_` vs `lw_test_`).
- `POST /menu/products/item` create/upsert **vs** `PUT` update-only semantics.
- The `user` object schema for product updates.
- Product/category DELETE response `Content-Type` (we accept plain-text `ok`).
- The exact identifier mechanism for the non-path DELETEs (product/category) —
  currently sent as a query param (`menu_item_id` / `category_id`).
- `POST /pos/orders` reference-list field name (assumed `order_refs`).

When Lazywait confirms the rest, update this file (or replace it with the vendor
reference), then relax the gate/worker per
`docs/lazywait-delivery-open-questions.md`.
