-- ============================================================================
-- A card checkout reserves a limited coupon's use when it opens
-- (migration 20261209120000; audit item 11, F-X02-002).
--
-- Runs against a throwaway Postgres with the whole chain and seed applied
-- (`.github/sql-ci/run.sh`). Every case raises 'CASE n FAILED: ...'; a clean
-- run prints one NOTICE per case and commits nothing.
--
-- The customer calls begin_checkout_session and place_customer_order as the
-- app does (test.auth_uid); finalize_checkout_session, the Moyasar confirm
-- path, is called directly. The coupon is the seeded SEEDFIX10 given a limit.
--
--   CASE 1  the audit's reproduction: with one use left, a second customer's
--           card checkout is refused while the first one's is open (before this
--           file both were honoured and the count passed the limit).
--   CASE 2  a cash order cannot spend the use an open card checkout holds.
--   CASE 3  the same customer resuming the same checkout is not refused by
--           its own hold.
--   CASE 4  a checkout that expires with no payment releases the use.
--   CASE 5  a completed card payment turns the held use into a real one:
--           counted once, never past the limit.
--   CASE 6  a coupon with no limit is never refused.
-- ============================================================================
begin;

update public.app_settings
   set loyalty_enabled = false, cash_payment_enabled = true, online_payment_enabled = true
 where id = true;

update public.coupons set usage_limit = 2, usage_count = 1 where code = 'SEEDFIX10';

create or replace function pg_temp.mk(p_n int) returns uuid language plpgsql as $$
declare v uuid := ('0f1b0000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
begin
  insert into auth.users (id, email) values (v, 'ccr-' || p_n || '@x');
  insert into public.profiles (id, role, full_name, phone_number, phone_verified)
  values (v, 'customer', 'CCR ' || p_n, null, true)
  on conflict (id) do update set phone_verified = true;
  return v;
end $$;

create or replace function pg_temp.as_c(p uuid) returns void language sql as $$
  select set_config('test.auth_uid', p::text, true), set_config('test.is_admin', 'false', true),
         set_config('test.is_staff', 'false', true);
$$;

-- 5 x 12.00, pickup, with a coupon and an idempotency key.
create or replace function pg_temp.sess(p uuid, p_coupon text, p_key uuid)
returns public.checkout_sessions language plpgsql as $$
declare v public.checkout_sessions;
begin
  perform pg_temp.as_c(p);
  select * into v from public.begin_checkout_session('b0000000-0000-0000-0000-000000000001', 'pickup',
    '[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":5}]'::jsonb,
    null, p_coupon, null, 0, p_key);
  return v;
end $$;

-- The outcome as a VALUE: 'ok' or the error text.
create or replace function pg_temp.try_sess(p uuid, p_coupon text) returns text language plpgsql as $$
begin
  perform pg_temp.sess(p, p_coupon, gen_random_uuid());
  return 'ok';
exception when others then return sqlstate || ':' || sqlerrm;
end $$;

create or replace function pg_temp.try_cash(p uuid, p_coupon text) returns text language plpgsql as $$
begin
  perform pg_temp.as_c(p);
  perform public.place_customer_order('b0000000-0000-0000-0000-000000000001', 'pickup',
    '[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":5}]'::jsonb,
    null, p_coupon, null, 0, gen_random_uuid(), 'cash');
  return 'ok';
exception when others then return sqlstate || ':' || sqlerrm;
end $$;

create or replace function pg_temp.uses() returns int language sql as $$
  select usage_count from public.coupons where code = 'SEEDFIX10';
$$;

create temp table t_ctx (label text primary key, id uuid);

-- CASE 1
do $$
declare a uuid := pg_temp.mk(1); b uuid := pg_temp.mk(2); s public.checkout_sessions; r text;
begin
  s := pg_temp.sess(a, 'SEEDFIX10', gen_random_uuid());
  if coalesce(s.discount_amount, 0) <= 0 then
    raise exception 'CASE 1 FAILED: setup: the coupon gave no discount';
  end if;
  insert into t_ctx values ('a', a), ('b', b), ('a_sess', s.id);
  if public.coupon_uses_reserved('SEEDFIX10') <> 1 then
    raise exception 'CASE 1 FAILED: % uses held, expected 1', public.coupon_uses_reserved('SEEDFIX10');
  end if;
  r := pg_temp.try_sess(b, 'SEEDFIX10');
  if r not like 'P0001:Coupon usage limit reached%' then
    raise exception 'CASE 1 FAILED: the second card checkout answered %', r;
  end if;
  raise notice 'CASE 1 ok: the last use is held by the first card checkout';
end $$;

-- CASE 2
do $$
declare b uuid := (select id from t_ctx where label = 'b'); r text;
begin
  r := pg_temp.try_cash(b, 'SEEDFIX10');
  if r not like '%usage limit%' then
    raise exception 'CASE 2 FAILED: a cash order answered %', r;
  end if;
  if pg_temp.uses() <> 1 then
    raise exception 'CASE 2 FAILED: the refused cash order moved the count to %', pg_temp.uses();
  end if;
  raise notice 'CASE 2 ok: a cash order cannot spend a held use';
end $$;

-- CASE 3
do $$
declare a uuid := (select id from t_ctx where label = 'a'); k uuid := gen_random_uuid();
        s1 public.checkout_sessions; s2 public.checkout_sessions;
begin
  -- Release A's first hold, then reopen with a fixed key and resume it.
  update public.checkout_sessions set expires_at = now() - interval '1 minute'
   where id = (select id from t_ctx where label = 'a_sess');
  s1 := pg_temp.sess(a, 'SEEDFIX10', k);
  s2 := pg_temp.sess(a, 'SEEDFIX10', k);
  if s2.id is distinct from s1.id then
    raise exception 'CASE 3 FAILED: the resume opened another session';
  end if;
  insert into t_ctx values ('a_sess2', s1.id);
  raise notice 'CASE 3 ok: a same-key resume is not refused by its own hold';
end $$;

-- CASE 4
do $$
declare b uuid := (select id from t_ctx where label = 'b'); r text;
begin
  update public.checkout_sessions set expires_at = now() - interval '1 minute'
   where id = (select id from t_ctx where label = 'a_sess2');
  if public.coupon_uses_reserved('SEEDFIX10') <> 0 then
    raise exception 'CASE 4 FAILED: an expired checkout with no payment still holds a use';
  end if;
  r := pg_temp.try_sess(b, 'SEEDFIX10');
  if r <> 'ok' then
    raise exception 'CASE 4 FAILED: the released use was refused: %', r;
  end if;
  insert into t_ctx select 'b_sess', id from public.checkout_sessions
   where customer_id = b and status = 'pending_payment' and expires_at > now()
   order by created_at desc limit 1;
  raise notice 'CASE 4 ok: an expired checkout releases the use';
end $$;

-- CASE 5
do $$
declare s uuid := (select id from t_ctx where label = 'b_sess'); c uuid := pg_temp.mk(3); o public.orders; r text;
begin
  perform public.begin_session_attempt(s, 'moyasar', 'test', 60);
  select * into o from public.finalize_checkout_session(s, 'moyasar', 'pay_ccr_5',
    (select total from public.checkout_sessions where id = s), 'SAR');
  if o.id is null or pg_temp.uses() <> 2 or public.coupon_uses_reserved('SEEDFIX10') <> 0 then
    raise exception 'CASE 5 FAILED: after payment, order %, uses %, held %', o.id, pg_temp.uses(), public.coupon_uses_reserved('SEEDFIX10');
  end if;
  r := pg_temp.try_sess(c, 'SEEDFIX10');
  -- With the count itself at the limit, validate_coupon refuses first.
  if r not like 'P0001:%Coupon usage limit reached%' then
    raise exception 'CASE 5 FAILED: a checkout past the limit answered %', r;
  end if;
  raise notice 'CASE 5 ok: the held use became the real one, and the limit holds';
end $$;

-- CASE 6
do $$
declare c uuid := pg_temp.mk(4); d uuid := pg_temp.mk(5); r1 text; r2 text;
begin
  update public.coupons set usage_limit = null where code = 'SEEDPCT15';
  r1 := pg_temp.try_sess(c, 'SEEDPCT15');
  r2 := pg_temp.try_sess(d, 'SEEDPCT15');
  if r1 <> 'ok' or r2 <> 'ok' then
    raise exception 'CASE 6 FAILED: an unlimited coupon was refused (%, %)', r1, r2;
  end if;
  raise notice 'CASE 6 ok: a coupon with no limit is never refused';
end $$;

rollback;
