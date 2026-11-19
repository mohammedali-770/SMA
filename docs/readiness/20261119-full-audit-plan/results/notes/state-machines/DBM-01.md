# State machines as first defined in DBM-01

These are the original definitions; every one is extended later, so read them
as the starting point only.

## Order status (`public.order_status`, 20260707120000:15-16)

States: `received`, `preparing`, `ready`, `out_for_delivery`, `delivered`,
`cancelled`. Entry: `place_order` always inserts `received`
(20260707120700:149, 20260707120800:192, 20260707120900:229). Transitions in
this package: any value to any value by a direct `UPDATE (status)`, allowed only
by policy `orders_admin_update` (`is_admin()`, 20260707120500:117-123). No
transition table, no lock, no terminal-state guard; `cancelled` and
`delivered` can be moved back. The UPDATE grant was revoked in 20260724200000:57,
so this path is closed in the effective schema (F-DBM-01-009).

## Payment status (`public.payment_status`, 20260707120000:23)

States: `pending`, `paid`. `place_order` inserts `pending`. The only transition,
`pending` to `paid`, is `confirm_order_payment` (service role,
20260707121300:115-118), under `select ... for update` of the order row (:90).
In this version a `paid` order could be paid again by a second provider ref, and
a `cancelled` order could be marked paid; the effective 20261003120000 body
refuses the first. No exit from `paid` exists in the enum (refunds are tracked
elsewhere later).

## Payment record status (`payment_records.status`, 20260707121300:18-19)

CHECK `initiated, authorized, paid, failed, refunded`. Writers here:
`confirm_order_payment` only, writing `paid`, or `failed` that is rolled back by
the following RAISE (F-DBM-01-001). An existing row with the same
`(provider, provider_ref)` is moved to `paid` whatever its order (F-DBM-01-002).

## POS sync status (`public.sync_status`, 20260707120000:27)

States: `not_synced`, `syncing`, `synced`, `failed`. Default `not_synced`.
Only writer: `record_order_sync` (service role), any state to any state, no
lock. Superseded in use by `orders.lazywait_sync_state`; the function remains
and has no caller (F-DBM-01-008).

## Loyalty balance (`profiles.loyalty_points`)

Changed only by `place_order` (redeem then earn, at creation) and
`adjust_loyalty_points` (admin). From 20260707120900 both lock the profile row
`for update` first (:115, :325). Ledger types `earn`, `redeem`, `adjustment`.
