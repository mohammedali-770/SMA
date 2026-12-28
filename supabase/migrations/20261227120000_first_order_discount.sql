-- ============================================================================
-- A discount on a new customer's first order, once per phone number.
--
-- THE REQUEST (owner, 2026-12-28): a gift on the first order for people who
-- download the app, with no wallet. The amount and the minimum order are not
-- decided yet, so NOTHING IS OFFERED by applying this file: it creates no
-- coupon. The offer starts when an administrator creates it in the console's
-- Promo Codes screen.
--
-- THE SHAPE. The gift is a promo code with a flag, coupons.first_order_only.
-- The app sends the code by itself for a customer who can use it. That choice
-- is deliberate:
--   * NEITHER MONEY-PATH FUNCTION CHANGES (asserted below). place_order and
--     compute_order_snapshot already price a code through validate_coupon, and
--     the points, VAT, POS and cancellation rules already handle its discount.
--   * App version 1.0 is unaffected. It refuses to open a card payment whose
--     total differs from its screen, so a discount the server added by itself
--     would have stopped every new customer on 1.0 from paying by card.
--   * One order carries one code, so the gift cannot be added to another code.
--   * A gift that can no longer be used refuses the order with a reason. It
--     never silently charges more than the screen showed.
--
-- WHAT "FIRST ORDER" MEANS (first_order_refusal):
--   * the account has a phone number;
--   * it has no order, other than cancelled ones and ones the system gave up on
--     (orders.give_up_returned_at);
--   * no earlier gift was used by the same phone number. This survives account
--     deletion: first_order_claims keeps a keyed hash of the number, never the
--     number. The key is generated here, inside Postgres, and no client role
--     can read it. A cancelled or given-up order releases its claim.
--   * at most ONE other open card checkout of the customer holds the gift. A
--     customer whose card payment did not go through must be able to try again
--     or switch to cash while the first payment page is still payable, so one
--     is allowed. The price of that: a customer who pays two pages open at the
--     same time can use the gift twice, never more by ordinary use.
--
-- AT MOST ONE first-order code is active at a time (unique index), and its
-- minimum order must be above the discount (CHECK), so it never makes an order
-- free.
--
-- PRE-IMAGE, md5(pg_get_functiondef): validate_coupon
-- e2769a9f44b3d02527ff9e4d2129f3c8 (20260920120000). The file refuses anything
-- else, and accepts its own post-image. No deploy is implied: signatures are
-- unchanged.
-- ============================================================================

do $$
begin
  if (select md5(pg_get_functiondef(p.oid)) from pg_proc p
       where p.oid = 'public.validate_coupon(text, numeric)'::regprocedure)
     not in ('e2769a9f44b3d02527ff9e4d2129f3c8', 'b93b7e9fbdf9da2430221e644d98acd6') then
    raise exception 'PRECONDITION: validate_coupon is not the expected pre-image';
  end if;
  if to_regprocedure('public.normalize_ksa_e164(text)') is null
     or not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'orders'
                       and column_name = 'give_up_returned_at') then
    raise exception 'PRECONDITION: normalize_ksa_e164 or orders.give_up_returned_at is missing';
  end if;
  perform set_config('sma_20261227120000.preimage', (
    select jsonb_object_agg(p.proname, md5(pg_get_functiondef(p.oid)))::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('place_order', 'compute_order_snapshot', 'insert_order_from_snapshot',
                         'begin_checkout_session', 'place_customer_order', 'admin_set_order_status')), false);
end $$;

-- ---------------------------------------------------------------------------
-- 1. The flag on a promo code
-- ---------------------------------------------------------------------------
alter table public.coupons add column if not exists first_order_only boolean not null default false;
comment on column public.coupons.first_order_only is
  'The first-order gift: only a customer with no earlier order may use this code, once per phone number, and the app applies it by itself (20261227120000).';

alter table public.coupons drop constraint if exists coupons_first_order_bounded;
alter table public.coupons add constraint coupons_first_order_bounded check (
  not first_order_only
  or (value > 0
      and case when type = 'percentage' then value < 100 else min_order_amount > value end));

create unique index if not exists coupons_one_active_first_order_idx
  on public.coupons (first_order_only) where first_order_only and is_active;

-- ---------------------------------------------------------------------------
-- 2. Which phone numbers have used it
-- ---------------------------------------------------------------------------
create table if not exists public.first_order_claim_key (
  id     boolean primary key default true check (id),
  secret text not null default (gen_random_uuid()::text || gen_random_uuid()::text)
);
insert into public.first_order_claim_key default values on conflict (id) do nothing;

create table if not exists public.first_order_claims (
  phone_key text primary key,
  order_id  uuid references public.orders (id) on delete set null,
  used_at   timestamptz not null default now()
);
create index if not exists first_order_claims_order_idx on public.first_order_claims (order_id);
comment on table public.first_order_claims is
  'Phone numbers that used the first-order gift, as a keyed hash only. Kept after account deletion so the gift is not given twice (20261227120000). Closed to every client role.';
comment on table public.first_order_claim_key is
  'The key of first_order_claims.phone_key, generated inside Postgres. Closed to every client role; never log or export it.';

alter table public.first_order_claim_key enable row level security;
alter table public.first_order_claims enable row level security;
revoke all on public.first_order_claim_key, public.first_order_claims from public, anon, authenticated;

create or replace function public.first_order_phone_key(p_customer uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select encode(sha256(convert_to(k.secret || ':' || public.normalize_ksa_e164(p.phone_number), 'UTF8')), 'hex')
    from public.profiles p cross join public.first_order_claim_key k
   where p.id = p_customer
     and public.normalize_ksa_e164(p.phone_number) is not null;
$$;
revoke all on function public.first_order_phone_key(uuid) from public, anon, authenticated;
grant execute on function public.first_order_phone_key(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- 3. May this customer use the gift? Null means yes.
-- ---------------------------------------------------------------------------
create or replace function public.first_order_refusal(p_customer uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_key  text := public.first_order_phone_key(p_customer);
  v_held integer;
begin
  if v_key is null then return 'no_phone'; end if;

  if exists (select 1 from public.orders o
              where o.customer_id = p_customer
                and o.status <> 'cancelled'
                and o.give_up_returned_at is null)
     or exists (select 1 from public.first_order_claims c where c.phone_key = v_key) then
    return 'used';
  end if;

  -- The "still open" rule is coupon_uses_reserved's (20261209120000).
  select count(*) into v_held
    from public.checkout_sessions s
    join public.coupons c on c.code = upper(trim(s.coupon_code)) and c.first_order_only
   where s.customer_id = p_customer
     and coalesce(s.discount_amount, 0) > 0
     and s.order_id is null
     and s.status in ('pending_payment', 'expired')
     and (
       (s.status = 'pending_payment' and s.expires_at > now())
       or exists (
         select 1 from public.payment_records pr
          where pr.checkout_session_id = s.id
            and (   pr.status = 'authorized'
                 or (pr.status = 'initiated'
                     and (pr.expires_at is null
                          or pr.expires_at > now()
                          or pr.provider_ref is not null)))));
  if v_held > 1 then return 'held'; end if;

  return null;
end $$;
revoke all on function public.first_order_refusal(uuid) from public, anon, authenticated;
grant execute on function public.first_order_refusal(uuid) to service_role;
comment on function public.first_order_refusal(uuid) is
  'Null when the customer may use the first-order gift, otherwise no_phone, used or held (20261227120000). Service role only: called by validate_coupon and first_order_offer for the signed-in caller.';

-- ---------------------------------------------------------------------------
-- 4. validate_coupon: one inserted check, everything else as it was
-- ---------------------------------------------------------------------------
create or replace function public.validate_coupon(p_code text, p_subtotal numeric)
returns table (
  valid           boolean,
  code            text,
  type            public.coupon_type,
  value           numeric,
  discount_amount numeric,
  message         text
)
language plpgsql stable security definer set search_path = public
as $$
declare
  c          public.coupons;
  v_norm     text := upper(trim(coalesce(p_code, '')));
  v_discount numeric(10,2) := 0;
  v_refusal  text;
begin
  if v_norm = '' then
    return query select false, null::text, null::public.coupon_type, null::numeric, 0::numeric, 'No code supplied';
    return;
  end if;

  select * into c from public.coupons cp where cp.code = v_norm;
  if not found then
    return query select false, v_norm, null::public.coupon_type, null::numeric, 0::numeric, 'Coupon not found';
    return;
  end if;
  -- SWITCHED OFF OR NOT YET STARTED IS REPORTED AS "NOT FOUND", byte for byte.
  -- Those two states belong to a code that has never been handed to a customer,
  -- so distinguishing them confirms that an unlaunched campaign exists and, in
  -- the old body, disclosed its type and value with it. An expired or
  -- exhausted code is different: it WAS published, so its existence is not a
  -- secret and a precise message is worth more than the silence.
  if not c.is_active
     or (c.starts_at is not null and now() < c.starts_at) then
    return query select false, v_norm, null::public.coupon_type, null::numeric, 0::numeric, 'Coupon not found';
    return;
  end if;
  if c.ends_at is not null and now() > c.ends_at then
    return query select false, c.code, null::public.coupon_type, null::numeric, 0::numeric, 'Coupon has expired';
    return;
  end if;
  if c.usage_limit is not null and c.usage_count >= c.usage_limit then
    return query select false, c.code, null::public.coupon_type, null::numeric, 0::numeric, 'Coupon usage limit reached';
    return;
  end if;
  if coalesce(p_subtotal, 0) < c.min_order_amount then
    return query select false, c.code, null::public.coupon_type, null::numeric, 0::numeric, 'Order is below the coupon minimum';
    return;
  end if;

  -- The first-order gift (20261227120000). Judged for the signed-in caller, who
  -- is the customer in both pricing functions and in the app's own check.
  if c.first_order_only then
    v_refusal := public.first_order_refusal(auth.uid());
    if v_refusal is not null then
      return query select false, c.code, null::public.coupon_type, null::numeric, 0::numeric,
        case v_refusal
          when 'held' then 'This offer is held by a card payment that is still open'
          else 'This offer is for your first order only'
        end;
      return;
    end if;
  end if;

  if c.type = 'percentage' then
    v_discount := round(coalesce(p_subtotal, 0) * c.value / 100.0, 2);
  else
    v_discount := c.value;
  end if;
  if c.max_discount_amount is not null then
    v_discount := least(v_discount, c.max_discount_amount);
  end if;
  v_discount := least(v_discount, coalesce(p_subtotal, 0));

  return query select true, c.code, c.type, c.value, v_discount, 'OK';
end $$;
revoke all on function public.validate_coupon(text, numeric) from public, anon;
grant execute on function public.validate_coupon(text, numeric) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. What the app shows and applies
-- ---------------------------------------------------------------------------
create or replace function public.first_order_offer()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c         public.coupons;
  v_uid     uuid := auth.uid();
  v_refusal text;
begin
  select * into c from public.coupons cp
   where cp.first_order_only and cp.is_active
     and (cp.starts_at is null or cp.starts_at <= now())
     and (cp.ends_at is null or cp.ends_at >= now())
     and (cp.usage_limit is null
          or cp.usage_count + public.coupon_uses_reserved(cp.code, null) < cp.usage_limit)
   limit 1;
  if not found then return null; end if;

  -- A visitor who has not signed in sees the offer; it is judged at sign-in.
  if v_uid is not null then
    v_refusal := public.first_order_refusal(v_uid);
    if v_refusal is null and exists (
         select 1 from public.comp_members m where m.profile_id = v_uid and m.is_active) then
      v_refusal := 'comped';
    end if;
    if v_refusal is not null then
      return jsonb_build_object('available', false, 'reason', v_refusal);
    end if;
  end if;

  return jsonb_build_object(
    'available',    true,
    'code',         c.code,
    'type',         c.type,
    'value',        c.value,
    'min_order',    c.min_order_amount,
    'max_discount', c.max_discount_amount);
end $$;
revoke all on function public.first_order_offer() from public;
grant execute on function public.first_order_offer() to anon, authenticated, service_role;
comment on function public.first_order_offer() is
  'The live first-order gift for the caller, or null when none is running (20261227120000). Takes no argument: the customer is auth.uid(). A signed-out caller sees the offer.';

-- ---------------------------------------------------------------------------
-- 6. The claim follows the order
-- ---------------------------------------------------------------------------
create or replace function public.track_first_order_claim()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_key text;
begin
  if tg_op = 'UPDATE' then
    delete from public.first_order_claims where order_id = new.id;
    return null;
  end if;
  if exists (select 1 from public.coupons c
              where c.code = upper(trim(new.coupon_code)) and c.first_order_only) then
    v_key := public.first_order_phone_key(new.customer_id);
    if v_key is not null then
      insert into public.first_order_claims (phone_key, order_id) values (v_key, new.id)
      on conflict (phone_key) do nothing;
    end if;
  end if;
  return null;
end $$;
revoke all on function public.track_first_order_claim() from public, anon, authenticated;

drop trigger if exists orders_first_order_claim on public.orders;
create trigger orders_first_order_claim
  after insert on public.orders
  for each row when (new.coupon_code is not null and new.discount_amount > 0)
  execute function public.track_first_order_claim();

drop trigger if exists orders_first_order_release on public.orders;
create trigger orders_first_order_release
  after update on public.orders
  for each row when (
    new.coupon_code is not null
    and ((new.status = 'cancelled' and old.status is distinct from new.status)
         or (new.give_up_returned_at is not null and old.give_up_returned_at is null)))
  execute function public.track_first_order_claim();

-- ---------------------------------------------------------------------------
-- 7. Verification
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_pre  jsonb := nullif(current_setting('sma_20261227120000.preimage', true), '')::jsonb;
  v_role text;
  v_tab  text;
  v_priv text;
  v_sig  text;
  r      record;
begin
  if (select md5(pg_get_functiondef('public.validate_coupon(text, numeric)'::regprocedure)))
     is distinct from 'b93b7e9fbdf9da2430221e644d98acd6' then
    raise exception 'VERIFY: validate_coupon is not the expected post-image';
  end if;

  -- The money path and its callers did not move.
  if v_pre is null or (select count(*) from jsonb_object_keys(v_pre)) <> 6 then
    raise exception 'VERIFY: the pre-images were not recorded';
  end if;
  for r in
    select pre.key as fn, pre.value as h, md5(pg_get_functiondef(p.oid)) as now_h
      from jsonb_each_text(v_pre) pre
      left join pg_proc p on p.proname = pre.key and p.pronamespace = 'public'::regnamespace
  loop
    if r.now_h is distinct from r.h then raise exception 'VERIFY: % moved', r.fn; end if;
  end loop;

  foreach v_role in array array['anon', 'authenticated'] loop
    foreach v_tab in array array['public.first_order_claims', 'public.first_order_claim_key'] loop
      foreach v_priv in array array['select', 'insert', 'update', 'delete'] loop
        if has_table_privilege(v_role, v_tab, v_priv) then
          raise exception 'VERIFY: % can % %', v_role, v_priv, v_tab;
        end if;
      end loop;
    end loop;
    foreach v_sig in array array['public.first_order_refusal(uuid)', 'public.first_order_phone_key(uuid)',
                                 'public.track_first_order_claim()'] loop
      if has_function_privilege(v_role, v_sig, 'execute') then
        raise exception 'VERIFY: % can execute %', v_role, v_sig;
      end if;
    end loop;
    if has_function_privilege(v_role, 'public.first_order_offer()', 'execute') is distinct from true then
      raise exception 'VERIFY: % cannot read the offer', v_role;
    end if;
  end loop;
  if has_function_privilege('anon', 'public.validate_coupon(text, numeric)', 'execute')
     or has_function_privilege('authenticated', 'public.validate_coupon(text, numeric)', 'execute') is distinct from true then
    raise exception 'VERIFY: validate_coupon grants moved';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public'
              and tablename in ('first_order_claims', 'first_order_claim_key'))
     or (select count(*) from pg_class where relrowsecurity
          and oid in ('public.first_order_claims'::regclass, 'public.first_order_claim_key'::regclass)) <> 2 then
    raise exception 'VERIFY: a first-order table is not closed by row security';
  end if;
  if (select count(*) from public.first_order_claim_key where length(secret) >= 64) <> 1 then
    raise exception 'VERIFY: the claim key is missing';
  end if;

  -- Resolve every name the two readers use. The caller is nobody here, so the
  -- customer paths are proven by supabase/tests/first_order_discount_test.sql.
  if public.first_order_refusal(gen_random_uuid()) is distinct from 'no_phone' then
    raise exception 'VERIFY: an unknown customer was not refused';
  end if;
  perform public.first_order_offer();
end $verify$;
