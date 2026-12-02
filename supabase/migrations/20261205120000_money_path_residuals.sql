-- ============================================================================
-- 20261205120000_money_path_residuals
--
-- Audit item 10, the database residuals on the money path
-- (docs/readiness/20261119-full-audit-plan/results/REPORT.md, item 10):
--
--   H06 residual / F-DBM-02-001. place_order's unique-violation handler was
--     written for the idempotency index but caught every unique violation, and
--     returned the lookup's result regardless: an order-number collision came
--     back as a row of NULLs with no error and no log. It now re-raises unless
--     a key was given AND the winner exists, the rule begin_checkout_session's
--     own handler already follows.
--
--   H16 residual. insert_order_from_snapshot runs after the card is captured.
--     A catalogue row (product, size or option) that vanished after the
--     snapshot made the order_items insert fail its foreign key and left the
--     payment with no order. 20261021120000 stops the deletes that caused it;
--     this makes the insert tolerate one anyway, writing NULL for a missing
--     row, which is what those ON DELETE SET NULL columns become when a row is
--     deleted later. The line keeps its names and prices.
--
--   F-DELTA-01-001. In the zero-total arm a concurrent call with the same key
--     woke, after the winner spent the balance, to a balance that looked short,
--     and was refused with "held by a card payment that is still open" -- no
--     such payment existed. It now raises the unique violation the insert would
--     have raised, so begin_checkout_session hands back the settled session.
--     A balance that genuinely fell now says so ("Your loyalty points balance
--     changed", hint loyalty_balance_changed), apart from the reservation
--     refusal, which keeps its text and hint.
--
-- DECIDED, NOT CHANGED:
--   * The H04 shortfall (owner decision 2026-12-02): a CHARGED order whose
--     balance fell still keeps its discount and is recorded in
--     loyalty_redemption_shortfalls. Refusing would leave a captured payment
--     with no order.
--   * Order-number gaps. place_order already answers an ordinary retry before
--     the insert, so it draws no number. A number is still drawn by a
--     concurrent retry, by a refusal raised after the order row is written
--     (an order_items trigger, place_customer_order's online backstop) and by
--     a BEFORE INSERT trigger that fires after set_orders_number. Since
--     20261023120000 widened the pad, a drawn number costs a gap and nothing
--     else; a gapless allocator would serialise every order on one row.
--
-- Redefines place_order and insert_order_from_snapshot ONLY, each derived from
-- its 20261019120000 body (the live body, verified by md5(prosrc)) by anchored
-- edits; pre- and post-image asserted. THIS MOVES THE MONEY-PATH HASH OF
-- place_order, by intent; compute_order_snapshot is not touched. Grants are
-- re-stated unchanged. No table, column or row. No deploy.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 0. Pre-image
-- ---------------------------------------------------------------------------
do $$
declare v_po text; v_io text;
begin
  select md5(prosrc) into v_po from pg_proc where pronamespace = 'public'::regnamespace and proname = 'place_order';
  select md5(prosrc) into v_io from pg_proc where pronamespace = 'public'::regnamespace and proname = 'insert_order_from_snapshot';
  if v_po is null or v_po not in ('ea2b65d4cf47dad464d46b1cd9735c6e', 'a2ca0e6bf03beff4a6a6824759f63ccc') then
    raise exception 'place_order is not the 20261019120000 body (md5(prosrc) %): re-derive this file', v_po;
  end if;
  if v_io is null or v_io not in ('326aa5848ea7c30ca91a1157661c4920', 'c69d9873d69bbd468796dfa077d7327e') then
    raise exception 'insert_order_from_snapshot is not the 20261019120000 body (md5(prosrc) %): re-derive this file', v_io;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. place_order: the handler recovers only from the idempotency index
-- ---------------------------------------------------------------------------
create or replace function public.place_order(
  p_branch_id      uuid,
  p_order_type     public.order_type,
  p_items          jsonb,
  p_address_id     uuid    default null,
  p_coupon_code    text    default null,
  p_notes          text    default null,
  p_loyalty_points integer default 0,
  p_idempotency_key uuid   default null,
  p_payment_method text    default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer     uuid := auth.uid();
  v_profile      public.profiles;
  v_branch       public.branches;
  v_settings     public.app_settings;
  v_address      public.addresses;
  v_item         jsonb;
  v_product      public.products;
  v_variant      public.product_variants;
  v_modifier     public.modifiers;
  -- The line snapshot pass 1 builds and pass 2 replays. See the note above the
  -- second loop: the two passes must not resolve anything independently.
  v_lines        jsonb := '[]'::jsonb;
  v_line         jsonb;
  v_mods         jsonb;
  v_mod          jsonb;
  v_qty          integer;
  v_unit_price   numeric(10,2);
  v_mod_id       uuid;
  v_subtotal     numeric(10,2) := 0;
  v_delivery_fee numeric(10,2) := 0;
  v_discount     numeric(10,2) := 0;
  v_vat          numeric(10,2) := 0;
  v_total        numeric(10,2);
  v_coupon       record;
  v_order        public.orders;
  v_existing     public.orders;
  v_item_id      uuid;
  v_loyalty_req      integer := greatest(0, coalesce(p_loyalty_points, 0));
  v_loyalty_redeemed integer := 0;
  v_loyalty_discount numeric(10,2) := 0;
  v_points_earned    integer := 0;
  v_pre_loyalty      numeric(10,2);
  v_per_point        numeric(10,4);
  v_per_riyal        numeric(10,2);
  v_loyalty_on       boolean;
  v_loyalty_channel_ok boolean;
  -- The merchandise that actually earns: the sum of lines whose product is
  -- not excluded. Accumulated in the SAME pass that builds v_subtotal, from
  -- the same resolved product row, so the two can never disagree about what
  -- was in the cart.
  v_eligible     numeric(10,2) := 0;
  -- The same eligible lines, each already multiplied by whatever campaign
  -- applies to it. Kept ALONGSIDE v_eligible rather than replacing it: the
  -- clamp below is computed from the unweighted figure, so a 2x campaign
  -- cannot be clipped by the order total it is supposed to exceed.
  v_weighted     numeric(12,2) := 0;
  v_multiplier   numeric(4,2);
  v_earn_base    numeric(10,2) := 0;
  v_bal_start        integer;
  v_bal_new          integer;
  -- Points promised to the customer's open card checkouts (20261019120000).
  v_loyalty_reserved integer := 0;
  -- Comped customers (public.comp_members). Resolved EARLY, next to the
  -- profile, because payment_status is written at the insert far below and a
  -- comped order must land 'paid' - see the note there.
  v_is_comp      boolean := false;
  v_comp_amount  numeric(10,2) := 0;
  -- payment method
  v_online_on    boolean;
  v_cash_on      boolean;
  v_pay_method   text;
begin
  if v_customer is null then
    raise exception 'Authentication is required to place an order' using errcode = '28000';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Cannot place an order with an empty cart';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing from public.orders
      where customer_id = v_customer and idempotency_key = p_idempotency_key;
    if found then
      return v_existing;
    end if;
  end if;

  select * into v_profile  from public.profiles    where id = v_customer for update;
  select * into v_settings from public.app_settings where id = true;

  select cm.is_active into v_is_comp
    from public.comp_members cm where cm.profile_id = v_customer;
  v_is_comp := coalesce(v_is_comp, false);

  -- ---- Resolve + validate the payment method against admin settings ---------
  -- Server-authoritative: a client can neither select a disabled method nor set
  -- payment_status. It is decided at the insert below and takes exactly two
  -- values - 'paid' for a comped customer, 'pending' for everyone else.
  v_online_on := coalesce(v_settings.online_payment_enabled, false);
  v_cash_on   := coalesce(v_settings.cash_payment_enabled, false);
  v_pay_method := lower(nullif(btrim(coalesce(p_payment_method, '')), ''));
  if v_pay_method is null then
    v_pay_method := case
      when coalesce(v_settings.default_payment_method, '') = 'online' and v_online_on then 'online'
      when coalesce(v_settings.default_payment_method, '') = 'cash'   and v_cash_on   then 'cash'
      when v_online_on then 'online'
      when v_cash_on   then 'cash'
      else null end;
  end if;
  if v_pay_method is null then
    raise exception 'No payment method is currently available' using errcode = 'P0001';
  end if;
  if v_pay_method not in ('online','cash') then
    raise exception 'Invalid payment method' using errcode = '22023';
  end if;
  if v_pay_method = 'online' and not v_online_on then
    raise exception 'Online payment is not available' using errcode = 'P0001';
  end if;
  if v_pay_method = 'cash' and not v_cash_on then
    raise exception 'Cash payment is not available' using errcode = 'P0001';
  end if;

  select * into v_branch from public.branches where id = p_branch_id;
  if not found or not v_branch.is_active then
    raise exception 'The selected branch is not available';
  end if;

  -- ---- Delivery-zone + channel enforcement (server-authoritative) -----------
  if p_order_type = 'delivery' then
    if not coalesce(v_branch.delivery_enabled, true)
       or coalesce(v_branch.delivery_temporarily_closed, false) then
      raise exception 'Delivery is currently closed for this branch.' using errcode = 'P0001';
    end if;
    if p_address_id is null then
      raise exception 'A delivery address is required for delivery orders';
    end if;
    select * into v_address from public.addresses
      where id = p_address_id and customer_id = v_customer;
    if not found then
      raise exception 'Delivery address not found for this customer';
    end if;
    -- Coordinates come from the map picker; required for a delivery order.
    if v_address.latitude is null or v_address.longitude is null then
      raise exception 'Please select your delivery location on the map.' using errcode = 'P0001';
    end if;
    -- The branch must have a configured active delivery zone...
    if not exists (
      select 1 from public.branch_delivery_zones z
      where z.branch_id = p_branch_id and z.is_active
    ) then
      raise exception 'Delivery area is not configured for this branch.' using errcode = 'P0001';
    end if;
    -- ...and the customer point must fall inside it (GiST-indexed, boundary-inclusive).
    if not public.point_in_active_delivery_zone(p_branch_id, v_address.latitude, v_address.longitude) then
      raise exception 'Your location is outside this branch delivery area.' using errcode = 'P0001';
    end if;
    v_delivery_fee := v_branch.delivery_fee;   -- UNCHANGED: branch-level flat fee authoritative
  elsif p_order_type = 'pickup' then
    if not coalesce(v_branch.pickup_enabled, true) then
      raise exception 'Pickup is currently closed for this branch.' using errcode = 'P0001';
    end if;
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := coalesce((v_item ->> 'quantity')::int, 0);
    if v_qty <= 0 then
      raise exception 'Invalid item quantity';
    end if;

    select * into v_product from public.products where id = (v_item ->> 'product_id')::uuid;
    if not found or not v_product.is_active then
      raise exception 'A product in your cart is no longer on the menu';
    end if;

    -- Lazy expiry: a snooze whose timer has passed is NOT a closure, even if the
    -- sweeper has not run yet. Without this a customer stays blocked for up to a
    -- tick after the item is genuinely back. An untimed closure (snoozed_until
    -- null) still blocks, which is the whole point of the distinction.
    if exists (
      select 1 from public.branch_product_availability bpa
      where bpa.branch_id = p_branch_id
        and bpa.product_id = v_product.id
        and bpa.is_available = false
        and (bpa.snoozed_until is null or bpa.snoozed_until > now())
    ) then
      raise exception 'A product in your cart is not available at the selected branch';
    end if;

    -- ---- Price tier -------------------------------------------------------
    -- Lazywait sells "Chicken Wings / Large", not "Chicken Wings", so a line is
    -- priced from the tier the customer chose. Server-authoritative like
    -- everything else in this function: the client sends an id, the money comes
    -- from the row. A product with no tiers behaves exactly as it did before
    -- variants existed, which is what keeps hand-authored products working.
    v_variant := null;
    if nullif(v_item ->> 'variant_id', '') is not null then
      select * into v_variant from public.product_variants
        where id = (v_item ->> 'variant_id')::uuid
          and product_id = v_product.id
          and is_active;
      if not found then
        raise exception 'The selected option is no longer available for a product in your cart';
      end if;
    else
      -- The cart named no tier. Fall back to the CHEAPEST active one.
      --
      -- This block used to `raise exception 'Please choose an option...'`, and
      -- that refusal took the whole app down: every one of the 55 active
      -- products carries at least one tier, and the client that sends
      -- `variant_id` shipped in the same commit as this requirement, so no
      -- build in a customer's hands could satisfy it. Ordering was impossible
      -- from 2026-08-25 06:15 UTC until this migration.
      --
      -- Cheapest is the safe pick, not an arbitrary one. `products.price` is
      -- maintained by the importer as the cheapest tier and is exactly what a
      -- pre-tier client displays, so charging it matches what the customer saw
      -- and preserves "the price charged may never exceed the price displayed".
      -- Ties break by `sort_order` then `id`, mirroring the client's
      -- `cheapestVariant`, so server and app agree on which tier that is.
      --
      -- This is NOT a substitute for the picker. An updated client always names
      -- a tier and never reaches here. It exists so that a stale install — of
      -- which there will be many for weeks after any release — degrades to the
      -- old, correct single-price behaviour instead of being unable to order.
      select * into v_variant from public.product_variants
        where product_id = v_product.id and is_active
        order by price asc, sort_order asc, id asc
        limit 1;
    end if;

    -- ---- Price tier availability ------------------------------------------
    -- Per-branch TIER availability. Nothing else enforces this: the tier was
    -- resolved above from `product_variants` alone, which knows whether a size
    -- exists but not whether this branch can sell it today.
    --
    -- Placed AFTER resolution and BEFORE the price, so it covers both arms —
    -- the tier the cart named, and the cheapest-tier fallback a stale client
    -- gets. Same lazy-expiry rule as products and modifiers: a timer that has
    -- run out is not a closure, an untimed closure still blocks.
    --
    -- THE FALLBACK IS REFUSED, NOT SUBSTITUTED, and that is deliberate. When
    -- the cheapest tier is closed this raises instead of promoting the order to
    -- the next cheapest, because `products.price` is what a pre-tier client
    -- displayed and charging above it would break the rule the block above
    -- states in its own words: the price charged may never exceed the price
    -- displayed. Refusing is the conservative direction.
    if v_variant.id is not null and exists (
      select 1 from public.branch_variant_availability bva
      where bva.branch_id = p_branch_id
        and bva.variant_id = v_variant.id
        and bva.is_available = false
        and (bva.snoozed_until is null or bva.snoozed_until > now())
    ) then
      raise exception 'A size in your cart is not available at the selected branch';
    end if;

    v_unit_price := coalesce(v_variant.price, v_product.price);
    v_mods := '[]'::jsonb;

    if v_item ? 'modifier_ids' and jsonb_typeof(v_item -> 'modifier_ids') = 'array' then
      for v_mod_id in
        select mid::uuid from jsonb_array_elements_text(v_item -> 'modifier_ids') as t(mid)
      loop
        select m.* into v_modifier
        from public.modifiers m
        join public.product_modifier_groups pmg on pmg.group_id = m.group_id
        where m.id = v_mod_id and m.is_active and pmg.product_id = v_product.id;
        if not found then
          raise exception 'An invalid modifier was supplied for a product';
        end if;
        -- Per-branch modifier availability. Nothing else enforces this: the
        -- deferred modifier-contract trigger checks cardinality, not stock, and
        -- returns early for anything that is not a cash order. Same lazy-expiry
        -- rule as products.
        if exists (
          select 1 from public.branch_modifier_availability bma
          where bma.branch_id = p_branch_id
            and bma.modifier_id = v_modifier.id
            and bma.is_available = false
            and (bma.snoozed_until is null or bma.snoozed_until > now())
        ) then
          raise exception 'An option in your cart is not available at the selected branch';
        end if;
        v_unit_price := v_unit_price + v_modifier.price;
        v_mods := v_mods || jsonb_build_object(
          'modifier_id', v_modifier.id,
          'name_en',     v_modifier.name_en,
          'name_ar',     v_modifier.name_ar,
          'price',       v_modifier.price);
      end loop;
    end if;

    v_subtotal := v_subtotal + (v_unit_price * v_qty);
    -- PER-ITEM EXCLUSION. `earns_loyalty_points` is EARN-side only: points
    -- may still be SPENT on an excluded item, which is the owner's decision
    -- of 2026-09-07. coalesce() because a pre-migration row reads null and
    -- the safe direction is to keep earning, not to silently stop it.
    if coalesce(v_product.earns_loyalty_points, true) then
      v_eligible := v_eligible + (v_unit_price * v_qty);
      -- CAMPAIGN MULTIPLIER, resolved per line because a campaign may be scoped
      -- to one product or one category. Returns exactly 1 when nothing applies,
      -- which is what makes an order with no live campaign arithmetically
      -- identical to the previous step.
      v_multiplier := public.loyalty_multiplier_for(
        v_product.id, v_product.category_id, p_branch_id, now());
      v_weighted := v_weighted + (v_unit_price * v_qty * v_multiplier);
    end if;

    -- Everything this pass decided, recorded. Pass 2 writes from this and
    -- resolves nothing of its own.
    v_lines := v_lines || jsonb_build_object(
      'product_id',      v_product.id,
      'name_en',         v_product.name_en,
      'name_ar',         v_product.name_ar,
      'quantity',        v_qty,
      'unit_price',      v_unit_price,
      'note',            public.order_note_normalized(v_item ->> 'note'),
      'variant_id',      v_variant.id,
      'variant_name_en', v_variant.name_en,
      'variant_name_ar', v_variant.name_ar,
      'modifiers',       v_mods);
  end loop;

  -- A comped order skips the coupon entirely. Applying one would burn a limited
  -- code's usage_count on an order that is free anyway, and a mistyped code
  -- would raise at a customer who owes nothing either way.
  if not v_is_comp and p_coupon_code is not null and length(trim(p_coupon_code)) > 0 then
    select * into v_coupon from public.validate_coupon(p_coupon_code, v_subtotal);
    if not v_coupon.valid then
      raise exception 'Coupon rejected: %', v_coupon.message;
    end if;
    v_discount := v_coupon.discount_amount;
  end if;

  if p_order_type = 'delivery' and v_subtotal < v_branch.min_delivery_order then
    raise exception 'Order subtotal is below the branch delivery minimum of %',
      v_branch.min_delivery_order;
  end if;

  v_pre_loyalty := greatest(0, v_subtotal + v_delivery_fee - v_discount);
  v_per_point   := coalesce(v_settings.discount_per_point, 0.10);
  v_per_riyal   := coalesce(v_settings.points_per_riyal, 1);
  v_loyalty_on  := coalesce(v_settings.loyalty_enabled, false);
  -- CHANNEL GATE. Loyalty is a PICKUP incentive: while `loyalty_pickup_only`
  -- is on, a delivery order neither earns nor may redeem. Derived once and
  -- used by both branches below, so the two can never disagree.
  v_loyalty_channel_ok := (not coalesce(v_settings.loyalty_pickup_only, true))
                          or p_order_type = 'pickup';
  v_bal_start   := coalesce(v_profile.loyalty_points, 0);

  -- ...and never burns loyalty points against an order that is already free.
  if not v_is_comp and v_loyalty_on and v_loyalty_channel_ok
     and v_loyalty_req > 0 and v_per_point > 0 then
    v_loyalty_redeemed := least(
      v_loyalty_req,
      v_bal_start,
      floor(v_pre_loyalty / v_per_point)::int
    );
    if v_loyalty_redeemed < coalesce(v_settings.min_points_to_redeem, 0) then
      v_loyalty_redeemed := 0;
    end if;
    -- RESERVATION (20261019120000). Points an open card checkout will debit
    -- when its payment is captured are not available here. The profile row is
    -- already locked (above), and begin_session_attempt takes the same lock, so
    -- the two cannot interleave. Refused rather than clamped: a cash order
    -- quietly given a smaller discount than the customer chose is a price
    -- change at the counter. With nothing reserved this is never reached,
    -- because the redemption is already clamped to v_bal_start.
    if v_loyalty_redeemed > 0 then
      v_loyalty_reserved := public.loyalty_points_reserved(v_customer, null);
      if v_loyalty_redeemed > v_bal_start - v_loyalty_reserved then
        raise exception
          using
            errcode = 'P0001',
            message = 'Some of your loyalty points are held by a card payment that is still open. Order without points, or try again after that payment finishes.',
            hint    = 'loyalty_points_reserved';
      end if;
    end if;
    v_loyalty_discount := least(round(v_loyalty_redeemed * v_per_point, 2), v_pre_loyalty);
  end if;

  v_total := greatest(0, v_subtotal + v_delivery_fee - v_discount - v_loyalty_discount);

  -- THE COMP. Zeroed here, BEFORE the VAT line, and that ordering is
  -- load-bearing: v_vat is derived from v_total, so zeroing first makes VAT
  -- fall out at 0 with no second rule to keep in step. v_points_earned needs no
  -- special case either - floor(0 * rate) is 0.
  if v_is_comp then
    v_comp_amount := v_total;
    v_total       := 0;
  end if;
  v_vat := round(
    v_total - (v_total / (1 + coalesce(v_settings.vat_percentage, 15) / 100.0)), 2);

  -- EARNING IS NOW LINE-BASED, not total-based.
  --
  -- `not v_is_comp` is LOAD-BEARING and did not need to be here before. The
  -- old rule was floor(v_total * rate), and v_total is zeroed for a comped
  -- order a few lines above, so a free order earned nothing FOR FREE. An
  -- eligible base has no such property: without this guard a comped order
  -- would earn on its lines. The least(..., v_total) clamp below would also
  -- catch it; both are kept, because the two protect different mistakes.
  if v_loyalty_on and v_loyalty_channel_ok and not v_is_comp then
    -- The coupon and the redemption are ORDER-level reductions, so the
    -- eligible lines carry their PRO-RATA share of both. An excluded item
    -- must not absorb the whole discount and shield the eligible ones, and
    -- an eligible item must not absorb it twice.
    v_earn_base := v_eligible;
    if v_subtotal > 0 then
      v_earn_base := v_eligible
                   - round((v_discount + v_loyalty_discount)
                           * (v_eligible / v_subtotal), 2);
    end if;
    -- Clamped to what is actually payable. This is also what silently keeps
    -- a comped order at zero, and what stops the DELIVERY FEE earning: the
    -- fee is in v_total but never in v_eligible, so it can only ever lower
    -- the base, never raise it.
    v_earn_base := greatest(0, least(v_earn_base, v_total));
    -- The campaign is applied LAST, as a ratio, and that ordering is
    -- load-bearing. `v_earn_base` keeps every guarantee the previous step
    -- established -- a comped order is 0, the delivery fee is excluded, the
    -- clamp holds -- and the ratio then scales it by exactly the weighting
    -- the eligible lines earned. Multiplying BEFORE the clamp would let
    -- `least(..., v_total)` silently cancel the campaign, which is the bug
    -- this shape exists to avoid.
    --
    -- v_eligible = 0 cannot divide, and cannot matter: v_earn_base is 0 too.
    v_points_earned := floor(
      v_earn_base
      * (case when v_eligible > 0 then v_weighted / v_eligible else 1 end)
      * v_per_riyal)::int;
  end if;

  begin
    insert into public.orders (
      customer_id, customer_name, customer_phone,
      branch_id, branch_name_en, branch_name_ar,
      status, order_type, subtotal, delivery_fee, discount_amount,
      loyalty_discount_amount, vat_amount, total, payment_status, payment_method,
      paid_at,
      coupon_code, notes, address_id, address_snapshot,
      loyalty_points_earned, loyalty_points_redeemed, loyalty_awarded_at,
      idempotency_key, is_comped, comp_discount_amount
    ) values (
      v_customer, v_profile.full_name, v_profile.phone_number,
      v_branch.id, v_branch.name_en, v_branch.name_ar,
      'received', p_order_type, v_subtotal, v_delivery_fee, v_discount,
      v_loyalty_discount, v_vat, v_total,
      -- A comped order owes nothing, so it is settled on arrival. Leaving it
      -- 'pending' would be worse than untidy: set_lazywait_initial_sync parks a
      -- non-paid ONLINE order at 'awaiting_payment', and begin_payment_attempt
      -- refuses a total of 0 - so the order would never reach the kitchen and
      -- could never be paid. Precedent: begin_checkout_session already writes
      -- 'paid' for a zero total.
      (case when v_is_comp then 'paid' else 'pending' end)::public.payment_status, v_pay_method,
      -- paid_at matches payment_status, as insert_order_from_snapshot already
      -- does for the online path. It is not decoration: watchdog rule R1
      -- (PAID_ORDER_NOT_SYNCED, 20260721170000:361) requires `paid_at is not
      -- null`, so a comped pickup order left with a null timestamp would be
      -- invisible to the alert that exists to catch a paid order the kitchen
      -- never received.
      case when v_is_comp then now() else null end,
      case when v_discount > 0 then upper(trim(p_coupon_code)) else null end,
      p_notes, v_address.id,
      case when v_address.id is not null then to_jsonb(v_address) else null end,
      v_points_earned, v_loyalty_redeemed,
      case when v_loyalty_on and (v_loyalty_redeemed > 0 or v_points_earned > 0) then now() else null end,
      p_idempotency_key, v_is_comp, v_comp_amount
    )
    returning * into v_order;
  exception when unique_violation then
    -- Only the idempotency index may be recovered from (20261205120000, H06
    -- residual, F-DBM-02-001). This handler used to return whatever the lookup
    -- found, so any other unique violation -- an order-number collision, say --
    -- came back as a row of NULLs with no error and no log. Without a key it
    -- cannot have been the idempotency index, and with no winner to return it
    -- was not either: re-raise, as begin_checkout_session's handler does.
    if p_idempotency_key is null then raise; end if;
    select * into v_existing from public.orders
      where customer_id = v_customer and idempotency_key = p_idempotency_key;
    if not found then raise; end if;
    return v_existing;
  end;

  -- WRITE PASS. This loop queries nothing. Every value it stores was decided by
  -- the pass above and carried here in v_lines.
  --
  -- It used to re-run the product lookup, the tier resolution and the modifier
  -- lookups against the live catalog, on the assumption that repeating the same
  -- rules would repeat the same answer. Under READ COMMITTED it does not: each
  -- statement takes a fresh snapshot, so a catalog write committed between the
  -- two passes -- an `import_lazywait_catalog` run is exactly such a write --
  -- could price a line from one row here and store another. The order totals
  -- came from the first answer; order_items, the receipt and the POS ticket's
  -- price_id came from the second. Identical `order by` clauses do not make two
  -- independent queries atomic.
  --
  -- Writing from the snapshot removes the window rather than narrowing it.
  -- Locking would only narrow it: `for share` on the chosen tier blocks an
  -- update of that row but not the insert of a cheaper one, and it buys a
  -- lock-ordering hazard with the importer.
  --
  -- unit_price here already includes the modifiers, so the insert is final and
  -- the old insert-then-update of line_total is gone. Raised by review on
  -- PR #263; detail in docs/MIGRATIONS.md section 34.
  for v_line in select value from jsonb_array_elements(v_lines)
  loop
    v_qty        := (v_line ->> 'quantity')::int;
    v_unit_price := (v_line ->> 'unit_price')::numeric;

    insert into public.order_items (order_id, product_id, name_en, name_ar, unit_price, quantity, line_total, note,
                                    variant_id, variant_name_en, variant_name_ar)
    values (v_order.id,
            (v_line ->> 'product_id')::uuid,
            v_line ->> 'name_en',
            v_line ->> 'name_ar',
            v_unit_price, v_qty, v_unit_price * v_qty,
            v_line ->> 'note',
            (v_line ->> 'variant_id')::uuid,
            v_line ->> 'variant_name_en',
            v_line ->> 'variant_name_ar')
    returning id into v_item_id;

    for v_mod in select value from jsonb_array_elements(v_line -> 'modifiers')
    loop
      insert into public.order_item_modifiers (order_item_id, modifier_id, name_en, name_ar, price)
      values (v_item_id,
              (v_mod ->> 'modifier_id')::uuid,
              v_mod ->> 'name_en',
              v_mod ->> 'name_ar',
              (v_mod ->> 'price')::numeric);
    end loop;
  end loop;

  if v_discount > 0 and p_coupon_code is not null then
    update public.coupons
      set usage_count = usage_count + 1
      where code = upper(trim(p_coupon_code))
        and (usage_limit is null or usage_count < usage_limit);
    if not found then
      raise exception 'Coupon usage limit reached' using errcode = 'P0001';
    end if;
  end if;

  if v_loyalty_on and (v_loyalty_redeemed > 0 or v_points_earned > 0) then
    update public.profiles
      -- EARNING NO LONGER CREDITS HERE. Redemption still does: the customer is
      -- spending points to get a discount on THIS order, so it must debit now or
      -- the same points could be spent twice. Earning is a promise until the
      -- order is actually collected -- see the 'earn_pending' row below.
      set loyalty_points = greatest(0, v_bal_start - v_loyalty_redeemed)
      where id = v_customer
      returning loyalty_points into v_bal_new;

    if v_loyalty_redeemed > 0 then
      insert into public.loyalty_transactions (profile_id, order_id, type, points, balance_after, reason, created_by)
      -- v_bal_new no longer includes the earn, so it IS the post-redemption
      -- balance. Subtracting v_points_earned here would now double-count.
      values (v_customer, v_order.id, 'redeem', -v_loyalty_redeemed, v_bal_new,
              'Redeemed on order ' || v_order.order_number, v_customer);
    end if;
    if v_points_earned > 0 then
      insert into public.loyalty_transactions (profile_id, order_id, type, points, balance_after, reason, created_by)
      -- 'earn_pending', not 'earn': recorded, visible, and NOT in the spendable
      -- balance. admin_set_order_status promotes it on delivery.
      values (v_customer, v_order.id, 'earn_pending', v_points_earned, v_bal_new,
              'Pending on order ' || v_order.order_number || ' (credited on delivery)', v_customer);
    end if;
  end if;

  return v_order;
end $$;

revoke all on function public.place_order(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid, text) from public, anon, authenticated;
grant execute on function public.place_order(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 2. insert_order_from_snapshot: a vanished catalogue row, and the
--    same-key race in the zero-total arm
-- ---------------------------------------------------------------------------
create or replace function public.insert_order_from_snapshot(
  p_customer         uuid,
  p_snapshot         jsonb,
  p_payment_method   text,
  p_payment_status   text,
  p_idempotency_key  uuid default null,
  p_payment_provider text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order    public.orders;
  v_item     jsonb;
  v_mod      jsonb;
  v_item_id  uuid;
  v_loyalty_on       boolean := coalesce((p_snapshot->>'loyalty_on')::boolean, false);
  v_redeemed         integer := coalesce((p_snapshot->>'loyalty_points_redeemed')::int, 0);
  v_earned           integer := coalesce((p_snapshot->>'loyalty_points_earned')::int, 0);
  v_coupon_raw       text    := p_snapshot->>'coupon_code_raw';
  v_discount         numeric(10,2) := coalesce((p_snapshot->>'discount_amount')::numeric, 0);
  v_bal_start        integer;
  v_bal_new          integer;
  -- 20261019120000. v_redeemed becomes what is actually DEBITED; the snapshot's
  -- figure is kept apart so the two can never be confused again.
  v_snap_redeemed    integer := coalesce((p_snapshot->>'loyalty_points_redeemed')::int, 0);
  v_shortfall        integer := 0;
  v_charged          numeric(10,2) := coalesce((p_snapshot->>'total')::numeric, 0);
begin
  -- SETTLE THE REDEMPTION FIRST, under the profile lock, before the order row
  -- exists (20261019120000; F-DBM-04-002, F-DBM-18-001, F-DBM-27-001). This
  -- used to insert the order with the snapshot's redemption and clamp the debit
  -- afterwards, so a balance spent elsewhere became a free discount, and a
  -- clamp to 0 left the snapshot's figure on the row for a cancellation to
  -- refund. The lock order -- profile, then orders -- is place_order's.
  if v_snap_redeemed > 0 then
    if v_loyalty_on then
      select coalesce(loyalty_points, 0) into v_bal_start
        from public.profiles where id = p_customer for update;
      v_redeemed := least(v_snap_redeemed, greatest(coalesce(v_bal_start, 0), 0));
    else
      v_redeemed := 0;
    end if;

    if v_charged <= 0 then
      -- NOTHING WAS CHARGED (the zero-total session begin_checkout_session
      -- settles inline), so refusing is still possible, and the points another
      -- open card checkout will debit are not available to it. Refused with
      -- place_order's own error.
      if v_redeemed < v_snap_redeemed
         or v_snap_redeemed > coalesce(v_bal_start, 0) - public.loyalty_points_reserved(p_customer, null) then
        -- F-DELTA-01-001 (20261205120000). A concurrent call with the SAME key
        -- may already have placed this order: it held the profile lock first and
        -- spent the balance, so this call wakes to a balance that looks short.
        -- Those points are not held by anything; they are spent on this very
        -- order. Raise the unique violation the insert would have raised, so
        -- begin_checkout_session's recovery hands back the settled session.
        if p_idempotency_key is not null and exists (
             select 1 from public.orders
              where customer_id = p_customer and idempotency_key = p_idempotency_key) then
          raise exception
            using
              errcode = '23505',
              message = 'duplicate key value violates unique constraint "orders_idempotency_idx"',
              hint    = 'order_already_placed';
        end if;
        -- The two refusals are told apart. A balance that fell since the cart
        -- was priced is not "a card payment that is still open".
        if v_redeemed < v_snap_redeemed then
          raise exception
            using
              errcode = 'P0001',
              message = 'Your loyalty points balance changed. Please rebuild your order.',
              hint    = 'loyalty_balance_changed';
        end if;
        raise exception
          using
            errcode = 'P0001',
            message = 'Some of your loyalty points are held by a card payment that is still open. Order without points, or try again after that payment finishes.',
            hint    = 'loyalty_points_reserved';
      end if;
    end if;

    -- A CHARGED order is never refused here: the payment has been captured
    -- (finalize_checkout_session's rule). Debit what is there, write THAT to
    -- the order, and record the rest below for staff.
    v_shortfall := v_snap_redeemed - v_redeemed;
  end if;

  insert into public.orders (
    customer_id, customer_name, customer_phone,
    branch_id, branch_name_en, branch_name_ar,
    status, order_type, subtotal, delivery_fee, discount_amount,
    loyalty_discount_amount, vat_amount, total, payment_status, payment_method,
    payment_provider, paid_at,
    coupon_code, notes, address_id, address_snapshot,
    loyalty_points_earned, loyalty_points_redeemed, loyalty_awarded_at,
    idempotency_key, is_comped, comp_discount_amount
  ) values (
    p_customer, p_snapshot->>'customer_name', p_snapshot->>'customer_phone',
    (p_snapshot->>'branch_id')::uuid, p_snapshot->>'branch_name_en', p_snapshot->>'branch_name_ar',
    'received', (p_snapshot->>'order_type')::public.order_type,
    (p_snapshot->>'subtotal')::numeric, (p_snapshot->>'delivery_fee')::numeric, v_discount,
    (p_snapshot->>'loyalty_discount_amount')::numeric, (p_snapshot->>'vat_amount')::numeric,
    (p_snapshot->>'total')::numeric, p_payment_status::public.payment_status, p_payment_method,
    p_payment_provider,
    case when p_payment_status = 'paid' then now() else null end,
    p_snapshot->>'coupon_code',
    p_snapshot->>'notes',
    nullif(p_snapshot->>'address_id','')::uuid,
    case when jsonb_typeof(p_snapshot->'address_snapshot') = 'object' then p_snapshot->'address_snapshot' else null end,
    v_earned, v_redeemed,
    case when v_loyalty_on and (v_redeemed > 0 or v_earned > 0) then now() else null end,
    p_idempotency_key,
    -- Straight from the snapshot: the comp was decided when the cart was
    -- priced, not re-derived here after the customer has gone.
    coalesce((p_snapshot->>'is_comped')::boolean, false),
    coalesce((p_snapshot->>'comp_discount_amount')::numeric, 0)
  )
  returning * into v_order;

  for v_item in select value from jsonb_array_elements(p_snapshot->'items')
  loop
    insert into public.order_items (order_id, product_id, name_en, name_ar, unit_price, quantity, line_total, note,
                                    variant_id, variant_name_en, variant_name_ar)
    -- A catalogue row that vanished after the snapshot was taken is written as
    -- NULL (20261205120000, H16 residual): the line keeps its names and prices,
    -- and NULL is what these columns become anyway when the row is deleted
    -- later (ON DELETE SET NULL). Raising here would leave a captured payment
    -- with no order, which is worse than a line the POS has to be told about.
    values (v_order.id,
            (select p.id from public.products p where p.id = (v_item->>'product_id')::uuid),
            v_item->>'name_en', v_item->>'name_ar',
            (v_item->>'unit_price')::numeric, (v_item->>'quantity')::int, (v_item->>'line_total')::numeric,
            public.order_note_normalized(v_item->>'note'),
            (select pv.id from public.product_variants pv where pv.id = nullif(v_item->>'variant_id','')::uuid),
            nullif(v_item->>'variant_name_en',''),
            nullif(v_item->>'variant_name_ar',''))
    returning id into v_item_id;

    for v_mod in select value from jsonb_array_elements(coalesce(v_item->'modifiers','[]'::jsonb))
    loop
      insert into public.order_item_modifiers (order_item_id, modifier_id, name_en, name_ar, price)
      values (v_item_id, (select m.id from public.modifiers m where m.id = (v_mod->>'modifier_id')::uuid), v_mod->>'name_en', v_mod->>'name_ar', (v_mod->>'price')::numeric);
    end loop;
  end loop;

  -- Post-payment: never raise on the coupon (the discount was validated and the
  -- customer already paid); over-limit redemptions surface in reporting instead.
  if v_discount > 0 and v_coupon_raw is not null then
    update public.coupons
      set usage_count = usage_count + 1
      where code = upper(trim(v_coupon_raw));
  end if;

  if v_shortfall > 0 then
    insert into public.loyalty_redemption_shortfalls
      (order_id, snapshot_points, debited_points, shortfall_points,
       balance_at_settlement, loyalty_discount_amount)
    values
      (v_order.id, v_snap_redeemed, v_redeemed, v_shortfall, v_bal_start,
       coalesce((p_snapshot->>'loyalty_discount_amount')::numeric, 0));
  end if;

  if v_loyalty_on and (v_redeemed > 0 or v_earned > 0) then
    -- Already locked and read above when anything was redeemed; an earn-only
    -- order still takes the lock here, exactly as before.
    if v_bal_start is null then
      select coalesce(loyalty_points, 0) into v_bal_start from public.profiles where id = p_customer for update;
    end if;
    update public.profiles
      -- EARNING NO LONGER CREDITS HERE, exactly as in place_order since
      -- 20260918120000. Redemption still debits: the customer is spending
      -- points for a discount on THIS order, so deferring it would let the
      -- same points be spent twice.
      set loyalty_points = greatest(0, v_bal_start - v_redeemed)
      where id = p_customer
      returning loyalty_points into v_bal_new;
    if v_redeemed > 0 then
      insert into public.loyalty_transactions (profile_id, order_id, type, points, balance_after, reason, created_by)
      -- v_bal_new no longer includes the earn, so it IS the post-redemption
      -- balance. Subtracting v_earned here would now double-count.
      values (p_customer, v_order.id, 'redeem', -v_redeemed, v_bal_new,
              'Redeemed on order ' || v_order.order_number, p_customer);
      -- No follow-up update of orders.loyalty_points_redeemed: the row was
      -- written with the debited figure in the first place.
    end if;
    if v_earned > 0 then
      insert into public.loyalty_transactions (profile_id, order_id, type, points, balance_after, reason, created_by)
      -- 'earn_pending', not 'earn': recorded, visible, and NOT in the
      -- spendable balance. admin_set_order_status promotes it on delivery,
      -- and only for a cash order or an online order already marked paid.
      values (p_customer, v_order.id, 'earn_pending', v_earned, v_bal_new,
              'Pending on order ' || v_order.order_number || ' (credited on delivery)', p_customer);
    end if;
  end if;

  return v_order;
end $$;

revoke all on function public.insert_order_from_snapshot(uuid, jsonb, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.insert_order_from_snapshot(uuid, jsonb, text, text, uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- 3. Self-verification
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  for r in select * from (values
      ('place_order', 'a2ca0e6bf03beff4a6a6824759f63ccc'),
      ('insert_order_from_snapshot', 'c69d9873d69bbd468796dfa077d7327e')) t(fn, md5)
  loop
    if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = r.fn) <> 1 then
      raise exception '%: expected exactly one overload', r.fn;
    end if;
    if (select md5(prosrc) from pg_proc where pronamespace = 'public'::regnamespace and proname = r.fn) <> r.md5 then
      raise exception '%: body is not the derived post-image', r.fn;
    end if;
    if (select not prosecdef from pg_proc where pronamespace = 'public'::regnamespace and proname = r.fn) then
      raise exception '%: is no longer SECURITY DEFINER', r.fn;
    end if;
  end loop;
  if has_function_privilege('anon', 'public.place_order(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid, text)', 'execute')
     or has_function_privilege('authenticated', 'public.place_order(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid, text)', 'execute')
     or has_function_privilege('anon', 'public.insert_order_from_snapshot(uuid, jsonb, text, text, uuid, text)', 'execute')
     or has_function_privilege('authenticated', 'public.insert_order_from_snapshot(uuid, jsonb, text, text, uuid, text)', 'execute') then
    raise exception 'place_order / insert_order_from_snapshot must stay service_role only';
  end if;
  if not has_function_privilege('service_role', 'public.place_order(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid, text)', 'execute')
     or not has_function_privilege('service_role', 'public.insert_order_from_snapshot(uuid, jsonb, text, text, uuid, text)', 'execute') then
    raise exception 'service_role lost EXECUTE on place_order / insert_order_from_snapshot';
  end if;
end $$;
