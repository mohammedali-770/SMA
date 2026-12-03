-- ============================================================================
-- A card checkout reserves a limited coupon's use when it opens (audit item 11,
-- F-X02-002).
--
-- THE DEFECT. The cash path refuses the use that would pass a coupon's
-- `usage_limit`. The card path checked the limit only through validate_coupon
-- at session start (an unlocked read), reserved nothing, and the payment's
-- finalization (insert_order_from_snapshot) then adds the use without a limit
-- test, deliberately, because the customer has already paid. So every card
-- checkout opened while one use remained was honoured, and the count passed the
-- limit with nothing reporting it: "first 100 orders" could be used by more.
--
-- THE CHANGE.
--   1. coupon_uses_reserved(code, exclude_session): the number of open card
--      checkouts holding the coupon, with the same "still open" rule as
--      loyalty_points_reserved (20261019120000): no order yet, and either a
--      live session or a payment attempt that can still be completed.
--      service_role only.
--   2. begin_checkout_session refuses a limited coupon when uses made plus uses
--      held reach the limit, with the cash path's own message, "Coupon usage
--      limit reached". It takes the coupon's row lock first, so two checkouts
--      racing for the last use are serialized. One anchored insertion before the
--      session insert, and one declaration. A same-key resume returns before
--      this point, as before, and is not counted against itself.
--   3. place_order (cash) takes the same row lock and counts held uses as taken,
--      so a cash order cannot spend the use an open card checkout holds. One
--      anchored substitution. THIS MOVES place_order's money-path hash, by intent.
--   The finalization's non-raising increment is unchanged: a held use becomes a
--   real one when the payment completes (its session gets an order), so nothing
--   is counted twice.
--
-- NOT CHANGED: compute_order_snapshot (asserted) and validate_coupon. The
-- preview can still show the discount while every remaining use is held; the
-- checkout then refuses it, as the cash path already does at placement.
--
-- PRE-IMAGES, read live 2026-12-03 and equal to the local chain:
-- begin_checkout_session normalized md5 68d8df4e82a89a1551dd84ac6dcea171;
-- place_order md5(pg_get_functiondef) 5555a23dde6397b81ba62058bb182112. The file
-- refuses anything else and accepts its own post-images.
--
-- Read live 2026-12-03: 0 coupons with a usage limit, so applying it changes
-- what no customer can see today.
-- ============================================================================

do $$
begin
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname in ('begin_checkout_session', 'place_order', 'compute_order_snapshot')) <> 3 then
    raise exception 'PRECONDITION: expected one begin_checkout_session, place_order and compute_order_snapshot';
  end if;
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'begin_checkout_session')
     not in ('68d8df4e82a89a1551dd84ac6dcea171', 'efa423dc51ebea06a7bfb83136bb3c22') then
    raise exception 'PRECONDITION: begin_checkout_session is not the expected pre-image';
  end if;
  if (select md5(pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'place_order')
     not in ('5555a23dde6397b81ba62058bb182112', '389fede58e44087478334480897b2f8e') then
    raise exception 'PRECONDITION: place_order is not the expected pre-image';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Uses held by open card checkouts
-- ---------------------------------------------------------------------------
create or replace function public.coupon_uses_reserved(
  p_code            text,
  p_exclude_session uuid default null
)
returns integer
language sql
stable
set search_path = public
as $$
  -- The "still open" rule is loyalty_points_reserved's (20261019120000), so a
  -- checkout holds its coupon for exactly as long as it holds its points.
  select count(*)::int
    from public.checkout_sessions s
   where upper(trim(s.coupon_code)) = upper(trim(p_code))
     and coalesce(s.discount_amount, 0) > 0
     and s.id is distinct from p_exclude_session
     and s.order_id is null
     and s.status in ('pending_payment', 'expired')
     and coalesce(s.total, 0) > 0
     and (
       (s.status = 'pending_payment' and s.expires_at > now())
       or exists (
         select 1 from public.payment_records pr
          where pr.checkout_session_id = s.id
            and (   pr.status = 'authorized'
                 or (pr.status = 'initiated'
                     and (pr.expires_at is null
                          or pr.expires_at > now()
                          or pr.provider_ref is not null)))
       )
     );
$$;
revoke all on function public.coupon_uses_reserved(text, uuid) from public, anon, authenticated;
grant execute on function public.coupon_uses_reserved(text, uuid) to service_role;
comment on function public.coupon_uses_reserved(text, uuid) is
  'Open card checkouts (no order yet; a live session or a payment attempt that can still complete, the loyalty_points_reserved rule) holding a coupon with a real discount (20261209120000, F-X02-002). Counted as taken by begin_checkout_session and place_order. Service role only.';

-- ---------------------------------------------------------------------------
-- 2. begin_checkout_session: the card checkout reserves the use
-- ---------------------------------------------------------------------------
create or replace function public.begin_checkout_session(
  p_branch_id       uuid,
  p_order_type      public.order_type,
  p_items           jsonb,
  p_address_id      uuid    default null,
  p_coupon_code     text    default null,
  p_notes           text    default null,
  p_loyalty_points  integer default 0,
  p_idempotency_key uuid    default null
)
returns public.checkout_sessions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer uuid := auth.uid();
  v_settings public.app_settings;
  v_snapshot jsonb;
  v_session  public.checkout_sessions;
  v_existing public.checkout_sessions;
  v_order    public.orders;
  v_fingerprint text;
  v_coupon   public.coupons;
begin
  if v_customer is null then
    raise exception 'Authentication is required to place an order' using errcode = '28000';
  end if;

  -- Every input this call prices from, hashed by the ONE function the cash path
  -- also uses (checkout_input_fingerprint, above), so the two cannot drift. The
  -- value is byte-for-byte what the inline expression of 20261020120000 produced.
  v_fingerprint := public.checkout_input_fingerprint(
    p_branch_id, p_order_type, p_items, p_address_id, p_coupon_code, p_notes, p_loyalty_points);

  -- Expire this customer's stale sessions FIRST: frees the partial unique index
  -- (customer_id, idempotency_key) WHERE status='pending_payment', which would
  -- otherwise raise on a retried Confirm after the 30-minute window.
  update public.checkout_sessions
     set status = 'expired'
   where customer_id = v_customer and status = 'pending_payment' and expires_at <= now();

  -- Refused before the lookup, so a session for this key cannot answer for a
  -- branch that does not exist. Same sentence as compute_order_snapshot.
  if p_branch_id is null or not exists (select 1 from public.branches where id = p_branch_id) then
    raise exception 'The selected branch is not available' using errcode = 'P0001';
  end if;

  if p_idempotency_key is not null then
    -- Two kinds of session are reusable, and until now only the first was found.
    --
    --   * still live      - pending_payment and inside its window, the ordinary
    --                       "customer tapped Confirm twice" case;
    --   * already settled - order_id is not null. A zero-total session is
    --                       created, consumed and given its order inside a
    --                       SINGLE call, so by the time a retry arrives it is no
    --                       longer 'pending_payment' and the old lookup missed
    --                       it entirely - falling through to create a SECOND
    --                       session and a SECOND free order. Matching on
    --                       order_id rather than on a status list also covers a
    --                       session consumed by finalize_checkout_session.
    --
    --   * expired but still payable (F-D1-003) - the session window is 30
    --                       minutes, but an attempt opened inside it lives for
    --                       up to 60 more, bounded by the attempt and not by the
    --                       session (payment-initiate, invoiceExpiryForAttempt),
    --                       and finalize_checkout_session accepts 'expired'. The
    --                       lookup skipped such a session, so the same key and
    --                       the same inputs opened a SECOND session and a second
    --                       invoice while the first could still be paid. "Still
    --                       payable" is the attempt's own window: an 'initiated'
    --                       attempt that has not reached its expires_at, or an
    --                       'authorized' one.
    --
    --                       AND ONE THAT IS ALREADY PAID (F-DELTA-04-001): an
    --                       'initiated' attempt that carries a provider_ref.
    --                       moyasarVerify.ts stamps the payment id on the
    --                       attempt before it calls finalize_checkout_session, so
    --                       such a row is a payment Moyasar has CAPTURED that has
    --                       not yet become an order, and it stays so until a
    --                       webhook or the customer's verify finalizes it, which
    --                       can be after the attempt's window. Judged only by the
    --                       window, the lookup stopped seeing the session at that
    --                       moment and the same key opened a second session and a
    --                       second invoice, so one cart could be charged and
    --                       ordered twice. A captured payment holds the key until
    --                       it is finalized, exactly as loyalty_points_reserved
    --                       (20261019120000) already counts it.
    --
    --                       A failed or lapsed attempt that carries NO payment
    --                       does not hold the key; the 24-hour late-settlement
    --                       grace of checkout_session_may_still_capture is
    --                       deliberately not extended to a customer's retry.
    --
    -- Locked, because a mismatch below may retire it: begin_session_attempt
    -- takes the same row lock before it opens an attempt.
    select * into v_existing from public.checkout_sessions cs
      where cs.customer_id = v_customer and cs.idempotency_key = p_idempotency_key
        and (cs.order_id is not null
             or (cs.status = 'pending_payment' and cs.expires_at > now())
             or (cs.status = 'expired'
                 and exists (
                   select 1 from public.payment_records pr
                    where pr.checkout_session_id = cs.id
                      and (pr.status = 'authorized'
                           or (pr.status = 'initiated'
                               and (coalesce(pr.expires_at, pr.created_at + interval '60 minutes') > now()
                                    or pr.provider_ref is not null))))))
      order by cs.created_at desc limit 1
      for update of cs;
    if found then
      -- Reused ONLY for the inputs it was priced on (F-X02-001).
      if v_existing.input_fingerprint is not distinct from v_fingerprint then
        -- An expired session is never handed back: begin_session_attempt
        -- refuses it as not payable, so the caller could do nothing with it.
        -- The payment on it can still be completed, so this retry waits for it
        -- instead of opening a second invoice (F-D1-003).
        if v_existing.order_id is null and v_existing.status = 'expired' then
          raise exception 'checkout_session_mismatch: payment_open'
            using errcode = 'P0001',
                  detail  = 'A checkout for this idempotency key has a payment that may still be completed; its session has timed out, but the payment page is still open.',
                  hint    = 'Wait for that payment to finish or expire, then try again.';
        end if;
        return v_existing;
      end if;

      if v_existing.order_id is not null then
        raise exception 'checkout_session_mismatch: order_placed'
          using errcode = 'P0001',
                detail  = 'An order already exists for this idempotency key, placed with different inputs.',
                hint    = 'Use a new idempotency key for a changed order.';
      end if;

      -- Still pending_payment. Replace it only when nothing on it can still be
      -- paid; see "WHAT DEAD MEANS" in this file's header.
      if exists (
        select 1 from public.payment_records pr
         where pr.checkout_session_id = v_existing.id
           and not (pr.status = 'failed'
                    and (pr.failure_code = 'invoice_canceled'
                         or (pr.provider_checkout_ref is null and pr.provider_ref is null)))
      ) then
        raise exception 'checkout_session_mismatch: payment_open'
          using errcode = 'P0001',
                detail  = 'A checkout for this idempotency key has a payment that may still be completed, for different inputs.',
                hint    = 'Abandon or resolve that checkout, or use a new idempotency key.';
      end if;

      -- 'expired', never 'cancelled': finalize_checkout_session still accepts
      -- an expired session, so a captured payment is never refused.
      update public.checkout_sessions
         set status = 'expired'
       where id = v_existing.id;
    end if;
  end if;

  select * into v_settings from public.app_settings where id = true;
  if not coalesce(v_settings.online_payment_enabled, false) then
    raise exception 'Online payment is not available' using errcode = 'P0001';
  end if;

  v_snapshot := public.compute_order_snapshot(
    v_customer, p_branch_id, p_order_type, p_items, p_address_id, p_coupon_code, p_loyalty_points);

  -- A limited coupon is reserved by every open card checkout that uses it, so
  -- its use is counted when the checkout opens, not only after payment
  -- (F-X02-002). The row lock serializes two checkouts racing for the last use,
  -- and place_order takes the same lock before it counts.
  if coalesce((v_snapshot->>'discount_amount')::numeric, 0) > 0
     and nullif(trim(coalesce(p_coupon_code, '')), '') is not null then
    select * into v_coupon from public.coupons
     where code = upper(trim(p_coupon_code))
     for update;
    if found and v_coupon.usage_limit is not null
       and v_coupon.usage_count + public.coupon_uses_reserved(v_coupon.code, null) >= v_coupon.usage_limit then
      raise exception 'Coupon usage limit reached' using errcode = 'P0001';
    end if;
  end if;

  insert into public.checkout_sessions (
    customer_id, status, order_type, payment_method, branch_id, address_id, coupon_code, notes,
    loyalty_points, snapshot, subtotal, delivery_fee, discount_amount, loyalty_discount_amount,
    vat_amount, total, currency, idempotency_key, input_fingerprint
  ) values (
    v_customer, 'pending_payment', p_order_type, 'online', p_branch_id,
    nullif(v_snapshot->>'address_id','')::uuid, p_coupon_code, p_notes,
    greatest(0, coalesce(p_loyalty_points,0)), v_snapshot,
    (v_snapshot->>'subtotal')::numeric, (v_snapshot->>'delivery_fee')::numeric,
    (v_snapshot->>'discount_amount')::numeric, (v_snapshot->>'loyalty_discount_amount')::numeric,
    (v_snapshot->>'vat_amount')::numeric, (v_snapshot->>'total')::numeric, 'SAR', p_idempotency_key,
    v_fingerprint
  )
  returning * into v_session;

  -- Zero-total (fully covered): nothing to charge — settle immediately.
  if v_session.total <= 0 then
    begin
      -- The key is now carried onto the ORDER as well. The lookup above stops a
      -- sequential retry; this stops a concurrent one, because
      -- orders_idempotency_idx (20260707121400:14) refuses the second insert
      -- instead of letting two free orders exist for one cart.
      v_order := public.insert_order_from_snapshot(
        v_customer, v_snapshot || jsonb_build_object('notes', p_notes),
        'online', 'paid', p_idempotency_key, null);
    exception when unique_violation then
      -- Only the idempotency index may be recovered from. Without a key it
      -- cannot have been that index, so the error is something else and must
      -- not be swallowed; the same is true if the supposed winner is absent.
      if p_idempotency_key is null then raise; end if;
      select * into v_order from public.orders
        where customer_id = v_customer and idempotency_key = p_idempotency_key;
      if not found then raise; end if;

      -- Another call won the race, and its session is already settled against
      -- this order. Hand back THAT session and drop the one this call just
      -- inserted, so one key still means one session.
      --
      -- The session-level index cannot do this on its own: it is partial on
      -- status = 'pending_payment', so the winner leaves it the moment it
      -- consumes itself, and this call's insert then succeeds. Without the
      -- delete the money would still be right - one order, recovered above -
      -- but two settled sessions would exist for one key, which is precisely
      -- what the lookup at the top of this function promises does not happen.
      --
      -- Deleting is safe here and only here: the row was inserted by THIS
      -- transaction moments ago, it is still 'pending_payment', and a
      -- zero-total session never reaches a payment attempt, so no
      -- payment_records row references it.
      --
      -- NOT COVERED BY THE SUITE, and said plainly rather than left to be
      -- assumed. This branch is reachable only when two transactions overlap:
      -- the loser's reuse lookup has to run BEFORE the winner commits, and its
      -- recovery lookup AFTER. A single psql connection cannot produce that
      -- ordering - any state that hides the winner from the first lookup hides
      -- it from the second as well - so `comp_members_test.sql` exercises the
      -- sequential retry (which the lookup above handles) and stops there.
      -- Writing a case that merely appeared to cover this would be worse than
      -- the gap.
      select * into v_existing from public.checkout_sessions
        where customer_id = v_customer and idempotency_key = p_idempotency_key
          and order_id = v_order.id and id <> v_session.id
        order by created_at limit 1;
      if found then
        delete from public.checkout_sessions where id = v_session.id;
        return v_existing;
      end if;
    end;
    update public.checkout_sessions
      set status = 'consumed', order_id = v_order.id, consumed_at = now()
      where id = v_session.id
      returning * into v_session;
  end if;

  return v_session;
end $$;

revoke all on function public.begin_checkout_session(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid) from public, anon;
grant execute on function public.begin_checkout_session(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. place_order: a cash order cannot spend a held use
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
    -- Lock first, so the reservation count is read after any card checkout
    -- holding this coupon has committed; then a use held by an open card
    -- checkout is not available to a cash order (F-X02-002).
    perform 1 from public.coupons where code = upper(trim(p_coupon_code)) for update;
    update public.coupons
      set usage_count = usage_count + 1
      where code = upper(trim(p_coupon_code))
        and (usage_limit is null
             or usage_count + public.coupon_uses_reserved(code, null) < usage_limit);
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
-- 4. Self-verification
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_tag    constant text := 'VERIFY-20261209120000-';
  v_branch uuid := gen_random_uuid();
  v_cust   uuid := gen_random_uuid();
  v_live   uuid := gen_random_uuid();
  v_code   text := upper('VFY' || substr(md5(random()::text), 1, 10));
  v_n      integer;
  v_hash   text;
begin
  -- ---- Outcomes, rolled back. Triggers (and so foreign keys) are off for the
  -- probe's own writes, so no customer account is created; the function under
  -- test is a plain read and fires no trigger.
  begin
    set local session_replication_role = replica;
    insert into public.branches (id, name_en, name_ar) values (v_branch, v_tag || 'b', v_tag || 'b');
    insert into public.coupons (code, type, value, is_active, usage_limit, usage_count)
      values (v_code, 'fixed', 5, true, 2, 1);
    insert into public.checkout_sessions (id, customer_id, status, order_type, branch_id, coupon_code,
                                          snapshot, subtotal, discount_amount, total, expires_at)
    values
      (v_live,             v_cust, 'pending_payment', 'pickup', v_branch, lower(v_code), '{}', 20, 5, 15, now() + interval '20 minutes'),
      (gen_random_uuid(),  v_cust, 'pending_payment', 'pickup', v_branch, v_code,        '{}', 20, 5, 15, now() - interval '1 minute'),
      (gen_random_uuid(),  v_cust, 'pending_payment', 'pickup', v_branch, v_code,        '{}', 20, 0, 20, now() + interval '20 minutes'),
      (gen_random_uuid(),  v_cust, 'consumed',        'pickup', v_branch, v_code,        '{}', 20, 5, 15, now() + interval '20 minutes');

    -- Only the live session with a real discount holds a use; case is ignored.
    if public.coupon_uses_reserved(v_code) <> 1 then
      raise exception 'VERIFY: expected 1 held use, found %', public.coupon_uses_reserved(v_code);
    end if;
    if public.coupon_uses_reserved(v_code, v_live) <> 0 then
      raise exception 'VERIFY: excluding the live session left % held uses', public.coupon_uses_reserved(v_code, v_live);
    end if;
    -- An expired session whose payment can still complete keeps holding it.
    update public.checkout_sessions set status = 'expired', expires_at = now() - interval '1 minute' where id = v_live;
    if public.coupon_uses_reserved(v_code) <> 0 then
      raise exception 'VERIFY: an expired session with no payment still holds a use';
    end if;
    insert into public.payment_records (checkout_session_id, provider, status, amount, currency, mode, expires_at)
      values (v_live, 'moyasar', 'initiated', 15, 'SAR', 'test', now() + interval '10 minutes');
    if public.coupon_uses_reserved(v_code) <> 1 then
      raise exception 'VERIFY: a payment that can still complete does not hold the use';
    end if;

    set local session_replication_role = origin;
    raise exception 'ROLLBACK_PROBE_20261209120000';
  exception when others then
    if sqlerrm is distinct from 'ROLLBACK_PROBE_20261209120000' then raise; end if;
  end;
  if exists (select 1 from public.coupons where code = v_code)
     or exists (select 1 from public.branches where id = v_branch)
     or exists (select 1 from public.checkout_sessions where customer_id = v_cust) then
    raise exception 'VERIFY: a probe row survived the sub-transaction';
  end if;

  -- ---- Stored text and the money path ------------------------------------
  if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'begin_checkout_session') is distinct from 'efa423dc51ebea06a7bfb83136bb3c22' then
    raise exception 'VERIFY: begin_checkout_session is not the expected post-image';
  end if;
  select count(*) into v_n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('place_order', 'compute_order_snapshot', 'coupon_uses_reserved');
  if v_n <> 3 then raise exception 'VERIFY: expected one each of place_order, compute_order_snapshot, coupon_uses_reserved, found %', v_n; end if;
  select md5(pg_get_functiondef(p.oid)) into v_hash from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'place_order';
  if v_hash is distinct from '389fede58e44087478334480897b2f8e' then
    raise exception 'VERIFY: place_order is % (expected the post-image 389fede58e44087478334480897b2f8e)', coalesce(v_hash, 'NULL');
  end if;
  select md5(pg_get_functiondef(p.oid)) into v_hash from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'compute_order_snapshot';
  if v_hash is distinct from '22e2d42935459e7bf93abb2941b56325' then
    raise exception 'VERIFY: compute_order_snapshot moved to %', coalesce(v_hash, 'NULL');
  end if;

  -- ---- Grants -----------------------------------------------------------------
  if has_function_privilege('anon', 'public.coupon_uses_reserved(text, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.coupon_uses_reserved(text, uuid)', 'execute')
     or not has_function_privilege('service_role', 'public.coupon_uses_reserved(text, uuid)', 'execute')
     or has_function_privilege('anon', 'public.begin_checkout_session(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid)', 'execute')
     or not has_function_privilege('authenticated', 'public.begin_checkout_session(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.place_order(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid, text)', 'execute')
     or not has_function_privilege('service_role', 'public.place_order(uuid, public.order_type, jsonb, uuid, text, text, integer, uuid, text)', 'execute') then
    raise exception 'VERIFY: grants moved';
  end if;
end
$verify$;
