-- ============================================================================
-- The first-order gift goes to every customer once, earlier customers included.
--
-- THE DECISION (owner, 2026-12-29): "15% for the first order, for everyone
-- (give it also to those who ordered before), with no minimum". The amount and
-- the minimum are fields of the code the owner creates in the console. This
-- file changes the one rule that stood in the way: until now a customer with
-- any earlier order was refused the gift.
--
-- THE RULE NOW (first_order_refusal). A customer may use the gift ONCE:
--   * the account has a phone number;
--   * the same phone number has not used a gift (first_order_claims, a keyed
--     hash that survives account deletion), and the account has no order that
--     carried a gift code, other than cancelled ones and ones the system gave
--     up on;
--   * at most one other open card checkout of the customer holds the gift.
-- An order placed WITHOUT the gift no longer counts, whenever it was placed:
-- before the offer started, from app version 1.0 (which never sends the code),
-- or with another promo code.
--
-- WHAT DOES NOT CHANGE. One function body, by one anchored edit. validate_coupon,
-- first_order_offer, the claim trigger and both money-path functions are not
-- redefined (asserted below). Signatures and grants are unchanged, so no deploy
-- and no app build is implied: the app asks first_order_offer(), which asks
-- this function.
--
-- It creates no coupon, so applying it offers nothing by itself.
--
-- PRE-IMAGE, md5(pg_get_functiondef): first_order_refusal
-- edda98782e2994bc72037b41990ac9ab (20261227120000). The file refuses anything
-- else, and accepts its own post-image.
--
-- ROLLBACK: re-run section 3 of 20261227120000_first_order_discount.sql.
-- ============================================================================

do $$
begin
  if (select md5(pg_get_functiondef(p.oid)) from pg_proc p
       where p.oid = 'public.first_order_refusal(uuid)'::regprocedure)
     not in ('edda98782e2994bc72037b41990ac9ab', '0f73fec329a5718c8d1c1402948fb864') then
    raise exception 'PRECONDITION: first_order_refusal is not the expected pre-image';
  end if;
  perform set_config('sma_20261229120000.preimage', (
    select jsonb_object_agg(p.proname, md5(pg_get_functiondef(p.oid)))::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('place_order', 'compute_order_snapshot', 'validate_coupon',
                         'first_order_offer', 'track_first_order_claim', 'first_order_phone_key')), false);
end $$;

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

  -- Once per customer and per phone number (20261229120000). Only an order
  -- that carried a gift code counts; any other order, old or new, does not.
  if exists (select 1 from public.orders o
               join public.coupons g on g.code = upper(trim(o.coupon_code)) and g.first_order_only
              where o.customer_id = p_customer
                and o.discount_amount > 0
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
  'Null when the customer may use the first-order gift, otherwise no_phone, used or held. Once per customer and phone number; an order without a gift code does not count (20261229120000). Service role only.';
comment on column public.coupons.first_order_only is
  'The first-order gift: each customer may use this code once, by phone number, earlier customers included, and the app applies it by itself (20261227120000, 20261229120000).';

do $verify$
declare
  v_pre  jsonb := nullif(current_setting('sma_20261229120000.preimage', true), '')::jsonb;
  v_role text;
  r      record;
begin
  if (select md5(pg_get_functiondef('public.first_order_refusal(uuid)'::regprocedure)))
     is distinct from '0f73fec329a5718c8d1c1402948fb864' then
    raise exception 'VERIFY: first_order_refusal is not the expected post-image';
  end if;
  if (select count(*) from pg_proc where proname = 'first_order_refusal'
        and pronamespace = 'public'::regnamespace) <> 1 then
    raise exception 'VERIFY: first_order_refusal has more than one overload';
  end if;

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
    if has_function_privilege(v_role, 'public.first_order_refusal(uuid)', 'execute') then
      raise exception 'VERIFY: % can execute first_order_refusal', v_role;
    end if;
  end loop;
  if has_function_privilege('service_role', 'public.first_order_refusal(uuid)', 'execute') is distinct from true then
    raise exception 'VERIFY: service_role cannot execute first_order_refusal';
  end if;

  -- Resolve every name the body uses. The caller is nobody here, so the
  -- customer paths are proven by supabase/tests/first_order_discount_test.sql.
  if public.first_order_refusal(gen_random_uuid()) is distinct from 'no_phone' then
    raise exception 'VERIFY: an unknown customer was not refused';
  end if;
  perform public.first_order_offer();
end $verify$;
