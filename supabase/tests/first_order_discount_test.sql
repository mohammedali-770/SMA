-- ============================================================================
-- The first-order gift (migrations 20261227120000 and 20261229120000).
--
-- Runs against a throwaway Postgres with the whole chain and seed applied
-- (`.github/sql-ci/run.sh`). Every case raises 'CASE n FAILED: ...'; a clean
-- run commits nothing. The amounts here are test figures, not the offer.
--
--   CASE 1  with no gift coupon there is no offer, for a guest or a customer.
--   CASE 2  the bounds: never a free order, one active gift at a time.
--   CASE 3  a guest and a new customer see the offer; client roles can read
--           neither closed table.
--   CASE 4  below the minimum the code is refused; at it, the cash order carries
--           the discount and the code, and the phone is claimed.
--   CASE 5  the second order is refused, and nothing is offered any more.
--   CASE 6  cancelling the only order gives the gift back, claim included.
--   CASE 7  a new account with the same phone, after the old one is erased,
--           gets no second gift; another phone does.
--   CASE 8  an ordinary code is unchanged for a customer who has ordered.
--   CASE 9  card: one open checkout does not block a second try or cash, two
--           do; a paid checkout becomes the discounted order and claims.
--   CASE 10 an order the system gives up on releases the gift.
--   CASE 11 a comped customer is not offered it; an account with no phone is
--           refused it.
--   CASE 12 a customer who ordered before, with no code and with an ordinary
--           code, is offered the gift and gets it once (20261229120000).
--   CASE 13 a percentage gift with no minimum works on a small order, and a
--           customer who used an earlier gift code gets no second gift.
--   CASE 14 after a restart, a customer who used the gift before it gets it
--           once more and no second time; a restart never moves back or into
--           the future (20261231140000).
-- ============================================================================
begin;

update public.app_settings
   set loyalty_enabled = false, cash_payment_enabled = true, online_payment_enabled = true
 where id = true;

create or replace function pg_temp.mk(p_n int, p_phone text) returns uuid language plpgsql as $$
declare v uuid := ('0f1c0000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
begin
  insert into auth.users (id, email) values (v, 'fod-' || p_n || '@x');
  insert into public.profiles (id, role, full_name, phone_number, phone_verified)
  values (v, 'customer', 'FOD ' || p_n, p_phone, true)
  on conflict (id) do update set phone_verified = true, phone_number = excluded.phone_number;
  return v;
end $$;

create or replace function pg_temp.as_c(p uuid) returns void language sql as $$
  select set_config('test.auth_uid', coalesce(p::text, ''), true), set_config('test.is_admin', 'false', true),
         set_config('test.is_staff', 'false', true);
$$;

-- p_qty x 12.00, pickup, cash. The outcome as a value.
create or replace function pg_temp.cash(p uuid, p_code text, p_qty int default 5) returns text language plpgsql as $$
declare v jsonb;
begin
  perform pg_temp.as_c(p);
  v := public.place_customer_order('b0000000-0000-0000-0000-000000000001', 'pickup',
    jsonb_build_array(jsonb_build_object('product_id', 'a0000000-0000-0000-0000-000000000003', 'quantity', p_qty)),
    null, p_code, null, 0, gen_random_uuid(), 'cash');
  return v ->> 'id';
exception when others then return sqlerrm;
end $$;

create or replace function pg_temp.card(p uuid, p_code text) returns text language plpgsql as $$
declare v public.checkout_sessions;
begin
  perform pg_temp.as_c(p);
  v := public.begin_checkout_session('b0000000-0000-0000-0000-000000000001', 'pickup',
    '[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":5}]'::jsonb,
    null, p_code, null, 0, gen_random_uuid());
  return v.id::text;
exception when others then return sqlerrm;
end $$;

create or replace function pg_temp.offer(p uuid) returns jsonb language plpgsql as $$
begin
  perform pg_temp.as_c(p);
  return public.first_order_offer();
end $$;

create or replace function pg_temp.must(p_ok boolean, p_msg text) returns void language plpgsql as $$
begin
  if p_ok is distinct from true then raise exception '%', p_msg; end if;
end $$;

do $$
declare
  a uuid := pg_temp.mk(1, '+966500000201');
  b uuid := pg_temp.mk(2, '0500000202');
  c uuid := pg_temp.mk(3, '+966555555555');
  d uuid := pg_temp.mk(4, '+966558124407');
  e uuid := pg_temp.mk(5, '+966500000971');
  f uuid := pg_temp.mk(6, null);
  g uuid := pg_temp.mk(7, '+966500000972');
  h uuid := pg_temp.mk(8, '+966500000211');
  i uuid := pg_temp.mk(9, '+966500000212');
  a2 uuid;
  r  text;
  s1 text;
  o  public.orders;
  j  jsonb;
begin
  perform pg_temp.must(pg_temp.offer(null) is null and pg_temp.offer(a) is null,
    'CASE 1 FAILED: an offer exists without a gift coupon');

  begin
    insert into public.coupons (code, type, value, min_order_amount, first_order_only) values ('FODFREE', 'fixed', 10, 10, true);
    raise exception 'CASE 2 FAILED: a gift that makes an order free was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.coupons (code, type, value, first_order_only) values ('FODFREE', 'percentage', 100, true);
    raise exception 'CASE 2 FAILED: a 100 percent gift was accepted';
  exception when check_violation then null; end;
  insert into public.coupons (code, type, value, min_order_amount, first_order_only) values ('FODGIFT', 'fixed', 7, 30, true);
  begin
    insert into public.coupons (code, type, value, min_order_amount, first_order_only) values ('FODTWO', 'fixed', 7, 30, true);
    raise exception 'CASE 2 FAILED: two active gifts were accepted';
  exception when unique_violation then null; end;
  -- A stopped gift does not block the next one.
  insert into public.coupons (code, type, value, min_order_amount, first_order_only, is_active)
  values ('FODOLD1', 'fixed', 5, 30, true, false), ('FODOLD2', 'fixed', 5, 30, true, false);
  perform pg_temp.must(has_function_privilege('anon', 'public.first_order_offer()', 'execute')
    and has_function_privilege('authenticated', 'public.first_order_offer()', 'execute')
    and not has_function_privilege('authenticated', 'public.first_order_refusal(uuid)', 'execute')
    and not has_function_privilege('anon', 'public.first_order_phone_key(uuid)', 'execute'),
    'CASE 3 FAILED: the offer must be readable by the app, and nothing else');

  j := pg_temp.offer(null);
  perform pg_temp.must((j ->> 'available')::boolean and j ->> 'code' = 'FODGIFT' and (j ->> 'min_order')::numeric = 30
    and pg_temp.offer(a) = j, 'CASE 3 FAILED: the offer is ' || coalesce(j::text, 'null'));
  begin
    set local role authenticated;
    perform 1 from public.first_order_claims;
    reset role;
    raise exception 'CASE 3 FAILED: authenticated can read the claims';
  exception when insufficient_privilege then reset role; end;

  r := pg_temp.cash(a, 'FODGIFT', 2);
  perform pg_temp.must(r like 'Coupon rejected: Order is below%', 'CASE 4 FAILED: below the minimum gave ' || r);
  r := pg_temp.cash(a, 'FODGIFT');
  perform pg_temp.must(r ~ '^[0-9a-f-]{36}$', 'CASE 4 FAILED: ' || r);
  select * into o from public.orders where id = r::uuid;
  perform pg_temp.must(o.subtotal = 60 and o.discount_amount = 7 and o.total = 53 and o.coupon_code = 'FODGIFT',
    format('CASE 4 FAILED: %s - %s = %s', o.subtotal, o.discount_amount, o.total));
  perform pg_temp.must((select count(*) from public.first_order_claims where order_id = o.id) = 1
    and not exists (select 1 from public.first_order_claims where phone_key like '%500000201%'),
    'CASE 4 FAILED: the phone was not claimed as a hash');

  r := pg_temp.cash(a, 'FODGIFT');
  perform pg_temp.must(r = 'Coupon rejected: This offer is for your first order only', 'CASE 5 FAILED: ' || r);
  perform pg_temp.must(pg_temp.offer(a) = '{"available": false, "reason": "used"}'::jsonb, 'CASE 5 FAILED: still offered');

  update public.orders set status = 'cancelled' where id = o.id;
  perform pg_temp.must(not exists (select 1 from public.first_order_claims)
    and (pg_temp.offer(a) ->> 'available')::boolean, 'CASE 6 FAILED: the gift did not come back');
  r := pg_temp.cash(a, 'fodgift ');
  perform pg_temp.must(r ~ '^[0-9a-f-]{36}$', 'CASE 6 FAILED: ' || r);

  -- The phone is written in its local shape on the new account.
  update public.profiles set phone_number = null where id = a;
  a2 := pg_temp.mk(11, '0500000201');
  r := pg_temp.cash(a2, 'FODGIFT');
  perform pg_temp.must(r = 'Coupon rejected: This offer is for your first order only'
    and pg_temp.offer(a2) ->> 'reason' = 'used', 'CASE 7 FAILED: the same phone got it twice: ' || r);
  r := pg_temp.cash(b, 'FODGIFT');
  perform pg_temp.must(r ~ '^[0-9a-f-]{36}$', 'CASE 7 FAILED: another phone: ' || r);

  r := pg_temp.cash(b, 'SEEDFIX10');
  perform pg_temp.must(r ~ '^[0-9a-f-]{36}$', 'CASE 8 FAILED: ' || r);

  s1 := pg_temp.card(c, 'FODGIFT');
  perform pg_temp.must((select total = 53 from public.checkout_sessions where id = s1::uuid), 'CASE 9 FAILED: ' || s1);
  r := pg_temp.card(c, 'FODGIFT');
  perform pg_temp.must(r ~ '^[0-9a-f-]{36}$', 'CASE 9 FAILED: the second try: ' || r);
  r := pg_temp.cash(c, 'FODGIFT');
  perform pg_temp.must(r like 'Coupon rejected: This offer is held%' and pg_temp.offer(c) ->> 'reason' = 'held',
    'CASE 9 FAILED: two open checkouts did not hold it: ' || r);
  perform attempt_id from public.begin_session_attempt(s1::uuid, 'moyasar', 'test', 30);
  perform public.finalize_checkout_session(s1::uuid, 'moyasar', 'pay_fod_1',
    (select total from public.checkout_sessions where id = s1::uuid), 'SAR', '{}'::jsonb, null, null);
  select * into o from public.orders where customer_id = c;
  perform pg_temp.must(o.discount_amount = 7 and o.total = 53 and o.payment_status = 'paid'
    and exists (select 1 from public.first_order_claims where order_id = o.id)
    and pg_temp.offer(c) ->> 'reason' = 'used', 'CASE 9 FAILED: the paid order');
  s1 := pg_temp.card(d, 'FODGIFT');
  r := pg_temp.cash(d, 'FODGIFT');
  perform pg_temp.must(r ~ '^[0-9a-f-]{36}$', 'CASE 9 FAILED: switching to cash: ' || r);

  r := pg_temp.cash(g, 'FODGIFT');
  update public.orders set give_up_returned_at = now() where id = r::uuid;
  perform pg_temp.must((pg_temp.offer(g) ->> 'available')::boolean
    and not exists (select 1 from public.first_order_claims where order_id = r::uuid), 'CASE 10 FAILED');

  insert into public.comp_members (profile_id, is_active) values (e, true);
  perform pg_temp.must(pg_temp.offer(e) ->> 'reason' = 'comped' and pg_temp.offer(f) ->> 'reason' = 'no_phone',
    'CASE 11 FAILED');

  r := pg_temp.cash(h, null);
  perform pg_temp.must(r ~ '^[0-9a-f-]{36}$', 'CASE 12 FAILED: the plain order: ' || r);
  r := pg_temp.cash(h, 'SEEDFIX10');
  perform pg_temp.must(r ~ '^[0-9a-f-]{36}$'
    and (select discount_amount > 0 from public.orders where id = r::uuid), 'CASE 12 FAILED: the ordinary code: ' || r);
  perform pg_temp.must((pg_temp.offer(h) ->> 'available')::boolean,
    'CASE 12 FAILED: an earlier customer is not offered the gift: ' || pg_temp.offer(h)::text);
  r := pg_temp.cash(h, 'FODGIFT');
  perform pg_temp.must(r ~ '^[0-9a-f-]{36}$', 'CASE 12 FAILED: ' || r);
  select * into o from public.orders where id = r::uuid;
  perform pg_temp.must(o.discount_amount = 7 and o.total = 53
    and (select count(*) from public.first_order_claims where order_id = o.id) = 1, 'CASE 12 FAILED: the gift order');
  r := pg_temp.cash(h, 'FODGIFT');
  perform pg_temp.must(r = 'Coupon rejected: This offer is for your first order only'
    and pg_temp.offer(h) ->> 'reason' = 'used', 'CASE 12 FAILED: a second gift: ' || r);

  update public.coupons set is_active = false where code = 'FODGIFT';
  insert into public.coupons (code, type, value, first_order_only) values ('FODPCT', 'percentage', 15, true);
  j := pg_temp.offer(i);
  perform pg_temp.must((j ->> 'available')::boolean and j ->> 'code' = 'FODPCT' and (j ->> 'min_order')::numeric = 0,
    'CASE 13 FAILED: the offer is ' || coalesce(j::text, 'null'));
  r := pg_temp.cash(i, 'FODPCT', 1);
  perform pg_temp.must(r ~ '^[0-9a-f-]{36}$', 'CASE 13 FAILED: ' || r);
  select * into o from public.orders where id = r::uuid;
  perform pg_temp.must(o.subtotal = 12 and o.discount_amount = 1.80 and o.total = 10.20,
    format('CASE 13 FAILED: %s - %s = %s', o.subtotal, o.discount_amount, o.total));
  -- The claim is gone here, so the order that carried the old gift code decides.
  delete from public.first_order_claims;
  r := pg_temp.cash(h, 'FODPCT');
  perform pg_temp.must(r = 'Coupon rejected: This offer is for your first order only'
    and pg_temp.offer(h) ->> 'reason' = 'used', 'CASE 13 FAILED: a second gift under a new code: ' || r);
  -- CASE 14: the gift starts again. h and i used it two hours ago. The restart
  -- the migration made is put aside first, so the case does not depend on the clock.
  update public.first_order_gift_restart set counts_from = '-infinity';
  update public.orders set created_at = created_at - interval '2 hours' where customer_id in (h, i);
  insert into public.first_order_claims (phone_key, order_id, used_at)
  values (public.first_order_phone_key(i), null, now() - interval '2 hours');
  perform pg_temp.must(pg_temp.offer(h) ->> 'reason' = 'used' and pg_temp.offer(i) ->> 'reason' = 'used',
    'CASE 14 FAILED: the setup is not refused');
  begin
    perform public.restart_first_order_gift(clock_timestamp() + interval '1 hour');
    raise exception 'CASE 14 FAILED: a restart in the future was accepted';
  exception when others then
    if sqlerrm like 'CASE 14 FAILED%' then raise; end if;
  end;
  perform pg_temp.must(public.restart_first_order_gift(now() - interval '1 hour') = 1,
    'CASE 14 FAILED: the old claim was not removed');
  begin
    perform public.restart_first_order_gift(now() - interval '3 hours');
    raise exception 'CASE 14 FAILED: the restart moved back';
  exception when others then
    if sqlerrm like 'CASE 14 FAILED%' then raise; end if;
  end;
  perform pg_temp.must((pg_temp.offer(h) ->> 'available')::boolean and (pg_temp.offer(i) ->> 'available')::boolean,
    'CASE 14 FAILED: an earlier user is not offered the gift again: ' || pg_temp.offer(h)::text);
  r := pg_temp.cash(h, 'FODPCT');
  perform pg_temp.must(r ~ '^[0-9a-f-]{36}$', 'CASE 14 FAILED: ' || r);
  select * into o from public.orders where id = r::uuid;
  perform pg_temp.must(o.discount_amount = 9 and o.total = 51
    and (select count(*) from public.first_order_claims where order_id = o.id) = 1, 'CASE 14 FAILED: the gift order after the restart');
  r := pg_temp.cash(h, 'FODPCT');
  perform pg_temp.must(r = 'Coupon rejected: This offer is for your first order only'
    and pg_temp.offer(h) ->> 'reason' = 'used', 'CASE 14 FAILED: a second gift after the restart: ' || r);
  -- With the claim gone, the order after the restart still refuses.
  delete from public.first_order_claims;
  r := pg_temp.cash(h, 'FODPCT');
  perform pg_temp.must(r = 'Coupon rejected: This offer is for your first order only',
    'CASE 14 FAILED: the order after the restart does not count: ' || r);
  raise notice 'first_order_discount: 14 cases passed';
end $$;

rollback;
