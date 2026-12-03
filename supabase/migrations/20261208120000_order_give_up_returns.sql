-- ============================================================================
-- An order the system gives up on returns the points and coupon use it took
-- (audit item 11: F-X02-003, PG-15, PG-30), and a refund whose outcome is
-- unknown blocks the order moving on (F-DELTA-03-002).
--
-- THE OWNER'S DECISION (2026-12-03, PG-15). When the system gives up on a paid
-- order (the branch never received it and the customer's resends are spent, the
-- moment order_refund_due() holds), return the loyalty points it spent and its
-- coupon use at once. Before this, only an administrator's cancellation returned
-- them, although the Loyalty Terms promise spent points back in full. It covers a
-- 0.00 order paid entirely by points (PG-30), which gets no refund at all and so
-- never had its points returned.
--
-- THE CHANGE.
--   1. orders.give_up_returned_at (timestamptz, null): when the return was made.
--   2. return_order_give_up(), a BEFORE UPDATE trigger on orders. When an order
--      in status `received` is paid and has reached the give-up point
--      (order_refund_due() with the refund state and the total set aside, so a
--      0.00 order counts), and nothing was returned yet, it:
--        * restores what the order's `redeem` rows took, less any restoration
--          already written, as one `adjustment` row
--          "Order not placed redemption refund: restored=N";
--        * gives back the coupon use, once, with a floor at zero;
--        * stamps give_up_returned_at.
--      A progressed order is left alone: the refund enrolment is also undone for
--      one (20261022120000), because staff are fulfilling it by hand. A
--      cancelled order has its own return, in admin_set_order_status.
--   3. admin_set_order_status: its cancellation return counts the give-up
--      restoration as already returned, and skips the coupon when the give-up
--      gave it back. Two anchored substitutions on the 20261019120000 body.
--   4. guard_order_progress_refund: a given-up order cannot move forward or be
--      sent to the branch again (its customer was told it was not placed, and
--      its points are back), and a refund written `failed` by lease expiry
--      (outcome unknown: the provider may have paid it) blocks forward moves
--      like a live one. Three anchored substitutions on the 20261022120000 body.
--      Cancelling stays open in every case.
--
-- WHAT IT DOES NOT CHANGE. place_order and compute_order_snapshot (asserted);
-- what a refund pays; the pending earn of a given-up order (it is promoted only
-- on delivery, which is now refused); a cash order (never `paid` before
-- delivery, so never given up here). The customer's "refund pending" wording for
-- a 0.00 order is an app string, outside this file.
--
-- PRE-IMAGES. Production stores these bodies without comments, so each is
-- compared as md5 of prosrc with comments and whitespace removed, read live on
-- 2026-12-03 and equal to the local chain: admin_set_order_status
-- 777efa59dd6584fe686a12722e4b3229, guard_order_progress_refund
-- 09ecea162b1b7eaf092bda0a4dead82e. The file refuses to apply over anything
-- else, and accepts its own post-images, so it can be applied again.
--
-- Read live 2026-12-03: 0 orders with a refund state other than none, 0 orders
-- at the give-up point, 0 lease-expired refunds. Applying it moves nothing.
-- ============================================================================

do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('admin_set_order_status', '777efa59dd6584fe686a12722e4b3229', '63641b1bc581606836693ac77f4ed39a'),
      ('guard_order_progress_refund', '09ecea162b1b7eaf092bda0a4dead82e', '2143a9940709a8f8930a781ec8db9247')
    ) as t(fn, pre, post)
  loop
    if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname = r.fn) <> 1 then
      raise exception 'PRECONDITION: expected one %', r.fn;
    end if;
    if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
          from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname = r.fn) not in (r.pre, r.post) then
      raise exception 'PRECONDITION: % is not the expected pre-image', r.fn;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 1. The marker
-- ---------------------------------------------------------------------------
alter table public.orders add column if not exists give_up_returned_at timestamptz;
comment on column public.orders.give_up_returned_at is
  'When the points and coupon use of a paid order the system gave up on were returned (20261208120000). Null otherwise. A non-null value blocks forward status moves and a resend to the branch.';

-- ---------------------------------------------------------------------------
-- 2. The return at give-up
-- ---------------------------------------------------------------------------
create or replace function public.return_order_give_up()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_redeemed integer := 0;
  v_restored integer := 0;
  v_balance  integer;
begin
  if tg_op <> 'UPDATE' or new.give_up_returned_at is not null or new.status <> 'received' then
    return new;
  end if;
  -- The give-up point is order_refund_due() with the refund state and the total
  -- set aside: the refund enrolment, which runs first, may already have moved
  -- the state, and a 0.00 order is given up without a refund.
  if not public.order_refund_due(
       new.payment_status::text, new.lazywait_sync_state, new.lazywait_ref,
       new.sync_blocked_reason, new.pos_create_attempted_at,
       new.pos_customer_retry_count, 'none', 1) then
    return new;
  end if;

  select greatest(0, -coalesce(sum(points), 0)) into v_redeemed
    from public.loyalty_transactions
   where order_id = new.id and type = 'redeem'
     and profile_id is not distinct from new.customer_id;
  select greatest(0, coalesce(sum(points), 0)) into v_restored
    from public.loyalty_transactions
   where order_id = new.id and type = 'adjustment' and points > 0
     and profile_id is not distinct from new.customer_id
     and (reason like 'Cancelled order redemption refund:%'
          or reason like 'Order not placed redemption refund:%');
  v_redeemed := greatest(0, v_redeemed - v_restored);

  if new.customer_id is not null and v_redeemed > 0 then
    select coalesce(loyalty_points, 0) into v_balance
      from public.profiles
     where id = new.customer_id
     for update;
    if found then
      v_balance := v_balance + v_redeemed;
      update public.profiles set loyalty_points = v_balance where id = new.customer_id;
      insert into public.loyalty_transactions
        (profile_id, order_id, type, points, balance_after, reason, created_by)
      values
        (new.customer_id, new.id, 'adjustment', v_redeemed, v_balance,
         format('Order not placed redemption refund: restored=%s', v_redeemed), null);
    end if;
  end if;

  if new.coupon_code is not null and coalesce(new.discount_amount, 0) > 0 then
    update public.coupons
       set usage_count = greatest(0, usage_count - 1)
     where code = upper(trim(new.coupon_code));
  end if;

  new.give_up_returned_at := now();
  return new;
end $$;
-- A trigger fires whatever role writes the row, so no client role needs this.
-- `from public` alone is not enough: the default ACL grants anon and
-- authenticated directly.
revoke all on function public.return_order_give_up() from public, anon, authenticated;
comment on function public.return_order_give_up() is
  'BEFORE UPDATE on orders (20261208120000): when a paid order in status received reaches the give-up point (order_refund_due with the refund state and total set aside), restores the points its redeem rows took less any earlier restoration, gives back its coupon use once, and stamps give_up_returned_at. The owner''s 2026-12-03 decision on PG-15 and PG-30.';

-- Named to fire after set_orders_refund_enrollment and before
-- set_orders_refund_progress_guard (BEFORE triggers fire in name order).
drop trigger if exists set_orders_refund_give_up_return on public.orders;
create trigger set_orders_refund_give_up_return
  before update on public.orders
  for each row execute function public.return_order_give_up();

-- ---------------------------------------------------------------------------
-- 3. admin_set_order_status: the cancellation return knows about the give-up
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_order_status(
  p_order_id uuid,
  p_status   public.order_status
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order          public.orders;
  v_balance        integer;
  v_earn_requested integer := 0;
  v_earn_reversed  integer := 0;
  v_redeemed       integer := 0;
  v_refunded       integer := 0;
  v_allowed        boolean := false;
begin
  if not public.is_admin() then
    raise exception 'Only admins may change order status' using errcode = '42501';
  end if;

  -- Serialize status changes for one order. This is also the idempotency fence
  -- for cancellation compensation: a concurrent second caller waits, then sees
  -- status=cancelled and returns without moving money/points again.
  select * into v_order
    from public.orders
   where id = p_order_id
   for update;

  if not found then
    raise exception 'Order not found' using errcode = 'P0002';
  end if;

  -- A no-op write is harmless and, importantly, must not replay cancellation
  -- compensation when a client retries after losing the response.
  if p_status = v_order.status then
    return;
  end if;

  -- Mirror src/context/AppContext.tsx ORDER_STATUS_TRANSITIONS on the server.
  -- The DB is the authority; the browser is only an early UX guard.
  v_allowed := case v_order.status
    when 'received' then p_status in ('preparing', 'cancelled')
    when 'preparing' then p_status in ('ready', 'cancelled')
    when 'ready' then p_status in ('out_for_delivery', 'delivered', 'cancelled')
    when 'out_for_delivery' then p_status in ('delivered', 'cancelled')
    when 'delivered' then false
    when 'cancelled' then false
    else false
  end;

  if not v_allowed then
    raise exception 'Invalid order status transition: % -> %', v_order.status, p_status
      using errcode = '22023';
  end if;

  if p_status = 'cancelled' then
    -- Reverse only what was ACTUALLY CREDITED, not what the order promised.
    -- orders.loyalty_points_earned is the promise; since the 2026-09-14 change
    -- that promise is not in the balance until delivery, so reversing it for a
    -- never-delivered order would deduct points the customer never received.
    select greatest(0, coalesce(sum(points), 0)) into v_earn_requested
      from public.loyalty_transactions
     where order_id = v_order.id and type = 'earn';
    -- The REDEMPTION refund reads the ledger too (20261019120000;
    -- F-DBM-18-001, F-DBM-27-001). It used to restore
    -- orders.loyalty_points_redeemed, a figure insert_order_from_snapshot could
    -- leave at the snapshot's value when no point was actually debited, so a
    -- cancellation minted points. Now: what this order's 'redeem' rows took,
    -- less any redemption refund already written for it. The row lock and the
    -- terminal status remain the fence; the netting keeps it idempotent even
    -- if that fence is ever bypassed.
    select greatest(0, -coalesce(sum(points), 0)) into v_redeemed
      from public.loyalty_transactions
     where order_id = v_order.id and type = 'redeem'
       and profile_id is not distinct from v_order.customer_id;
    select greatest(0, coalesce(sum(points), 0)) into v_refunded
      from public.loyalty_transactions
     where order_id = v_order.id and type = 'adjustment' and points > 0
       and profile_id is not distinct from v_order.customer_id
       and (reason like 'Cancelled order redemption refund:%'
            or reason like 'Order not placed redemption refund:%');
    v_redeemed := greatest(0, v_redeemed - v_refunded);

    if v_order.customer_id is not null and (v_earn_requested > 0 or v_redeemed > 0) then
      -- Lock the customer's current balance. Other loyalty mutations already
      -- lock this row, so cancellation composes safely with checkout/admin edits.
      select coalesce(loyalty_points, 0)
        into v_balance
        from public.profiles
       where id = v_order.customer_id
       for update;

      if found then
        -- Remove earned points FIRST, bounded by what still exists. If the
        -- customer has already spent some earned points, the business records
        -- the shortfall instead of allowing a negative balance.
        --
        -- The redemption refund is deliberately applied AFTER this clamp. That
        -- guarantees points the customer spent on a cancelled order are restored
        -- in full and can never be consumed to cover an earn-reversal shortfall.
        if v_earn_requested > 0 then
          v_earn_reversed := least(greatest(v_balance, 0), v_earn_requested);
          v_balance := greatest(0, v_balance - v_earn_reversed);

          update public.profiles
             set loyalty_points = v_balance
           where id = v_order.customer_id;

          -- Write even a zero-point row when there is a full shortfall. The
          -- reason is the audit evidence that a reversal was attempted and how
          -- much could actually be recovered without taking a balance negative.
          insert into public.loyalty_transactions
            (profile_id, order_id, type, points, balance_after, reason, created_by)
          values
            (v_order.customer_id, v_order.id, 'adjustment', -v_earn_reversed,
             v_balance,
             format(
               'Cancelled order earn reversal: requested=%s reversed=%s shortfall=%s',
               v_earn_requested, v_earn_reversed, v_earn_requested - v_earn_reversed
             ),
             auth.uid());
        end if;

        if v_redeemed > 0 then
          v_balance := v_balance + v_redeemed;

          update public.profiles
             set loyalty_points = v_balance
           where id = v_order.customer_id;

          insert into public.loyalty_transactions
            (profile_id, order_id, type, points, balance_after, reason, created_by)
          values
            (v_order.customer_id, v_order.id, 'adjustment', v_redeemed,
             v_balance,
             format('Cancelled order redemption refund: restored=%s', v_redeemed),
             auth.uid());
        end if;
      end if;
    end if;

    -- place_order consumes one coupon usage only when a real coupon discount was
    -- applied. Return that slot on cancellation, once, with a floor at zero.
    -- Not when the give-up already returned it (20261208120000).
    if v_order.coupon_code is not null and coalesce(v_order.discount_amount, 0) > 0
       and v_order.give_up_returned_at is null then
      update public.coupons
         set usage_count = greatest(0, usage_count - 1)
       where code = upper(trim(v_order.coupon_code));
    end if;
  end if;

  -- PROMOTION. Delivery is the settlement signal this system has for CASH: an
  -- order handed to a customer has been paid for.
  --
  -- IT IS NOT THE SETTLEMENT SIGNAL FOR ONLINE, and the first version of this
  -- file claimed it was — "an online order that was never paid never reaches
  -- here". That was false, and review caught it (#372). `LiveOrdersPanel`
  -- deliberately lets staff advance an unpaid ONLINE order past a
  -- `window.confirm()` — a warning, not a block, and correct for the kitchen —
  -- and this RPC never looked at either payment field. So an online order that
  -- was never paid could be marked delivered and mint spendable points, which
  -- is the exact defect this migration exists to close, moved rather than
  -- removed. It was not theoretical: at the time of writing ALL THREE online
  -- orders in Production were `pending`, and no online order had ever been paid.
  --
  -- `delivered` is terminal, so the cancellation reversal below is unreachable
  -- afterwards; there is no second chance to take the points back.
  --
  -- `is distinct from 'online'` rather than `= 'cash'` on purpose. The column is
  -- nullable text with no default; one legacy row from 2026-07-08 carries NULL,
  -- and treating that as "not online" keeps its behaviour exactly as it is today
  -- rather than silently denying points on a cash order whose method was never
  -- recorded. Every order `place_order` writes carries an explicit method.
  --
  -- This READS payment state and changes none of it: no initiation, no
  -- verification, no webhook, no provider behaviour. The payment confirmation
  -- path stays untouched, per CLAUDE.md §6.
  if p_status = 'delivered'
     and v_order.customer_id is not null
     and (v_order.payment_method is distinct from 'online'
          or v_order.payment_status = 'paid') then
    select greatest(0, coalesce(sum(points), 0)) into v_earn_requested
      from public.loyalty_transactions
     where order_id = v_order.id and type = 'earn_pending';

    -- Idempotent by construction: if an 'earn' row already exists for this
    -- order the promotion has run, and a repeated delivery transition must not
    -- credit twice.
    if v_earn_requested > 0 and not exists (
      select 1 from public.loyalty_transactions
       where order_id = v_order.id and type = 'earn'
    ) then
      select coalesce(loyalty_points, 0) into v_balance
        from public.profiles where id = v_order.customer_id for update;

      if found then
        v_balance := v_balance + v_earn_requested;

        update public.profiles
           set loyalty_points = v_balance
         where id = v_order.customer_id;

        insert into public.loyalty_transactions
          (profile_id, order_id, type, points, balance_after, reason, created_by)
        values
          (v_order.customer_id, v_order.id, 'earn', v_earn_requested, v_balance,
           'Earned on order ' || v_order.order_number || ' (delivered)', auth.uid());
      end if;
    end if;
  end if;

  update public.orders
     set status = p_status,
         updated_at = now()
   where id = v_order.id;
end $$;

revoke all on function public.admin_set_order_status(uuid, public.order_status) from public, anon;
grant execute on function public.admin_set_order_status(uuid, public.order_status) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. guard_order_progress_refund: given-up and lease-expired orders do not move
-- ---------------------------------------------------------------------------
create or replace function public.guard_order_progress_refund()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op <> 'UPDATE' then
    return new;
  end if;

  if new.status not in ('received', 'cancelled')
     and new.refund_state = 'pending'
     and coalesce(old.refund_state, 'none') = 'none'
     and public.order_refund_due(
       new.payment_status::text, new.lazywait_sync_state, new.lazywait_ref,
       new.sync_blocked_reason, new.pos_create_attempted_at,
       new.pos_customer_retry_count, 'none', new.total) then
    new.refund_state       := old.refund_state;
    new.refund_required_at := old.refund_required_at;
  end if;

  -- A refund whose outcome is unknown (the worker's lease expired, so the
  -- provider may have paid it) blocks like a live one (F-DELTA-03-002).
  if new.status is distinct from old.status
     and new.status <> 'cancelled'
     and (new.refund_state in ('pending', 'processing', 'refunded')
          or (new.refund_state = 'failed' and new.refund_failure_code = 'lease_expired')) then
    raise exception 'refund_in_progress: This order''s payment % to the customer, so it cannot be moved to %. Cancel the order instead.',
      case when new.refund_state = 'refunded' then 'has been refunded'
         when new.refund_state = 'failed' then 'may have been refunded (verify with the provider)'
         else 'is being refunded' end,
      replace(new.status::text, '_', ' ')
      using errcode = 'P0001';
  end if;

  -- An order the system gave up on has had its points and coupon use returned
  -- (20261208120000), and its customer was told it was not placed. It cannot
  -- be fulfilled or sent to the branch again; cancelling stays open.
  if new.give_up_returned_at is not null then
    if new.status is distinct from old.status and new.status <> 'cancelled' then
      raise exception 'order_not_placed: This order was given up after the branch could not receive it, and the points and coupon it used were returned, so it cannot be moved to %. Cancel the order instead.',
        replace(new.status::text, '_', ' ')
        using errcode = 'P0001';
    end if;
    if new.lazywait_sync_state is distinct from old.lazywait_sync_state
       and new.lazywait_sync_state in ('pending', 'syncing') then
      raise exception 'order_not_placed: This order was given up after the branch could not receive it, and the points and coupon it used were returned, so it is never sent to the branch again.'
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end $$;

revoke all on function public.guard_order_progress_refund() from public, anon, authenticated;
comment on function public.guard_order_progress_refund() is
  'BEFORE INSERT OR UPDATE on orders, after set_orders_refund_enrollment (20261022120000, 20261208120000). Undoes the POS-failure refund enrolment for an order whose status is neither received nor cancelled; refuses any status change other than to cancelled while a refund is pending, processing or refunded, or failed by lease expiry; and refuses a forward move or a resend to the branch for an order whose give-up return was made.';

-- ---------------------------------------------------------------------------
-- 5. Self-verification: outcomes first (in a sub-transaction the final raise
--    aborts), then the stored text, trigger order, grants and the money path.
--    Points are exercised by supabase/tests/order_give_up_returns_test.sql,
--    which can create customers; this probe covers what needs none.
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_tag    constant text := 'VERIFY-20261208120000-';
  v_branch uuid := gen_random_uuid();
  v_gu     uuid := gen_random_uuid();   -- paid 0.00 order with a coupon, given up
  v_card   uuid := gen_random_uuid();   -- paid card order, given up: refund opens too
  v_prog   uuid := gen_random_uuid();   -- preparing when it reaches the point: untouched
  v_lease  uuid := gen_random_uuid();   -- refund failed by lease expiry
  v_code   text := upper('VFY' || substr(md5(random()::text), 1, 10));
  v_err    text;
  o        public.orders;
  v_n      integer;
  v_hash   text;
  r        record;
begin
  begin
    insert into public.branches (id, name_en, name_ar) values (v_branch, v_tag || 'b', v_tag || 'b');
    insert into public.coupons (code, type, value, is_active, usage_count)
      values (v_code, 'fixed', 5, true, 2);
    insert into public.orders (id, order_number, branch_id, order_type, status, subtotal, discount_amount, total,
                               coupon_code, payment_method, payment_status, refund_state)
    values
      (v_gu,   v_tag || 'gu',   v_branch, 'pickup', 'received',  5, 5, 0,  v_code, 'online', 'paid', 'none'),
      (v_card, v_tag || 'card', v_branch, 'pickup', 'received', 15, 5, 10, v_code, 'online', 'paid', 'none'),
      (v_prog, v_tag || 'prog', v_branch, 'pickup', 'preparing', 15, 5, 10, v_code, 'online', 'paid', 'none');
    insert into public.payment_records (order_id, provider, provider_ref, status, amount, currency, mode, confirmed_at)
      values (v_card, 'moyasar', v_tag || 'pay', 'paid', 10, 'SAR', 'test', now());

    -- (a) Give up on all three the way the worker and the resend budget do.
    update public.orders set lazywait_sync_state = 'dead_letter', pos_customer_retry_count = 3,
                             lazywait_ref = null, pos_create_attempted_at = null
     where id in (v_gu, v_card, v_prog);

    select * into o from public.orders where id = v_gu;
    if o.give_up_returned_at is null or o.refund_state is distinct from 'none' then
      raise exception 'VERIFY: the 0.00 order was not given up (% / %)', o.give_up_returned_at, o.refund_state;
    end if;
    select * into o from public.orders where id = v_card;
    if o.give_up_returned_at is null or o.refund_state is distinct from 'pending' then
      raise exception 'VERIFY: the card order was not given up with its refund (% / %)', o.give_up_returned_at, o.refund_state;
    end if;
    if (select give_up_returned_at from public.orders where id = v_prog) is not null then
      raise exception 'VERIFY: a progressed order was given up';
    end if;
    -- Two coupon uses back (0.00 and card), none for the progressed order.
    if (select usage_count from public.coupons where code = v_code) <> 0 then
      raise exception 'VERIFY: coupon uses after the give-up are %, expected 0', (select usage_count from public.coupons where code = v_code);
    end if;

    -- (b) A later write gives nothing back twice.
    update public.orders set notes = 'later' where id in (v_gu, v_card);
    if (select usage_count from public.coupons where code = v_code) <> 0 then
      raise exception 'VERIFY: a later write returned the coupon again';
    end if;

    -- (c) No forward move, no resend; cancelling works.
    foreach v_err in array array['preparing', 'resend'] loop
      begin
        if v_err = 'preparing' then
          update public.orders set status = 'preparing' where id = v_gu;
        else
          update public.orders set lazywait_sync_state = 'pending' where id = v_gu;
        end if;
        raise exception 'VERIFY: a given-up order accepted %', v_err;
      exception when sqlstate 'P0001' then
        if sqlerrm not like 'order_not_placed:%' then raise; end if;
      end;
    end loop;
    update public.orders set status = 'cancelled' where id = v_gu;
    if (select usage_count from public.coupons where code = v_code) <> 0 then
      raise exception 'VERIFY: cancelling a given-up order moved the coupon';
    end if;

    -- (d) A refund failed by lease expiry blocks a forward move.
    set local session_replication_role = replica;
    insert into public.orders (id, order_number, branch_id, order_type, status, subtotal, total,
                               payment_method, payment_status, refund_state, refund_failure_code)
    values (v_lease, v_tag || 'lease', v_branch, 'pickup', 'received', 10, 10, 'online', 'paid', 'failed', 'lease_expired');
    set local session_replication_role = origin;
    begin
      update public.orders set status = 'preparing' where id = v_lease;
      raise exception 'VERIFY: a lease-expired refund did not block';
    exception when sqlstate 'P0001' then
      if sqlerrm not like 'refund_in_progress:%may have been refunded%' then raise; end if;
    end;
    update public.orders set refund_failure_code = 'provider_declined' where id = v_lease;
    update public.orders set status = 'preparing' where id = v_lease;   -- a stopped refund still does not block

    raise exception 'ROLLBACK_PROBE_20261208120000';
  exception when others then
    if sqlerrm is distinct from 'ROLLBACK_PROBE_20261208120000' then raise; end if;
  end;

  if exists (select 1 from public.orders where order_number like v_tag || '%')
     or exists (select 1 from public.branches where id = v_branch)
     or exists (select 1 from public.coupons where code = v_code) then
    raise exception 'VERIFY: a probe row survived the sub-transaction';
  end if;

  -- ---- The stored text -----------------------------------------------------
  for r in
    select * from (values
      ('admin_set_order_status', '63641b1bc581606836693ac77f4ed39a'),
      ('guard_order_progress_refund', '2143a9940709a8f8930a781ec8db9247')
    ) as t(fn, post)
  loop
    if (select md5(regexp_replace(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), '\s+', '', 'g'))
          from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname = r.fn) is distinct from r.post then
      raise exception 'VERIFY: % is not the expected post-image', r.fn;
    end if;
  end loop;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'return_order_give_up' and not p.prosecdef
         and p.proconfig = array['search_path=public']) <> 1 then
    raise exception 'VERIFY: return_order_give_up is missing, duplicated or became SECURITY DEFINER';
  end if;

  -- ---- Trigger bound, and between enrolment and the guard ------------------
  if not exists (select 1 from pg_trigger t
                  where t.tgrelid = 'public.orders'::regclass and t.tgname = 'set_orders_refund_give_up_return'
                    and t.tgfoid = 'public.return_order_give_up()'::regprocedure and t.tgenabled <> 'D'
                    and pg_get_triggerdef(t.oid) like '%BEFORE UPDATE ON public.orders FOR EACH ROW%')
     or not ('set_orders_refund_enrollment' < 'set_orders_refund_give_up_return'
             and 'set_orders_refund_give_up_return' < 'set_orders_refund_progress_guard') then
    raise exception 'VERIFY: the give-up trigger is not bound in order';
  end if;

  -- ---- Grants ---------------------------------------------------------------
  if has_function_privilege('anon', 'public.return_order_give_up()', 'execute')
     or has_function_privilege('authenticated', 'public.return_order_give_up()', 'execute')
     or has_function_privilege('anon', 'public.guard_order_progress_refund()', 'execute')
     or has_function_privilege('authenticated', 'public.guard_order_progress_refund()', 'execute')
     or has_function_privilege('anon', 'public.admin_set_order_status(uuid, public.order_status)', 'execute')
     or not has_function_privilege('authenticated', 'public.admin_set_order_status(uuid, public.order_status)', 'execute')
     or not has_function_privilege('service_role', 'public.admin_set_order_status(uuid, public.order_status)', 'execute') then
    raise exception 'VERIFY: grants moved';
  end if;

  -- ---- The money path, one overload each first ------------------------------
  select count(*) into v_n from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('place_order', 'compute_order_snapshot');
  if v_n <> 2 then raise exception 'VERIFY: expected one place_order and one compute_order_snapshot, found %', v_n; end if;
  select md5(pg_get_functiondef(p.oid)) into v_hash from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'place_order';
  if v_hash is distinct from '5555a23dde6397b81ba62058bb182112' then
    raise exception 'VERIFY: place_order moved to %', coalesce(v_hash, 'NULL');
  end if;
  select md5(pg_get_functiondef(p.oid)) into v_hash from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'compute_order_snapshot';
  if v_hash is distinct from '22e2d42935459e7bf93abb2941b56325' then
    raise exception 'VERIFY: compute_order_snapshot moved to %', coalesce(v_hash, 'NULL');
  end if;
end
$verify$;
