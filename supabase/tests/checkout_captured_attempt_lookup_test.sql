-- ============================================================================
-- A captured payment holds its checkout key until it is finalized
-- (migration 20261201120000_checkout_lookup_captured_attempt.sql, audit finding
-- F-DELTA-04-001).
--
-- Before that file, begin_checkout_session found an EXPIRED session only while
-- one of its attempts could still be paid: 'authorized', or 'initiated' inside
-- its own window. moyasarVerify.ts stamps provider_ref onto the attempt BEFORE it
-- calls finalize_checkout_session, so an 'initiated' attempt that carries a
-- provider_ref is a payment Moyasar has captured and nothing has turned into an
-- order yet. Once its window lapsed the lookup stopped seeing the session, and
-- the same key with the same inputs opened a second session and a second
-- invoice: one cart, two charges, two orders.
--
-- CASE 1 and CASE 2 fail against the pre-fix body (the retry opens a second
-- session); CASE 3 shows the property that matters end to end (one cart, one
-- order); CASE 4 pins the agreement with loyalty_points_reserved, which already
-- counted this row; CASE 5 pins what must NOT change.
--
-- Runs on a disposable clone with the full migration chain (.github/sql-ci).
-- Callers are impersonated as `authenticated` with request.jwt.claim.sub; the
-- attempt and finalize steps run as `service_role`, the way payment-initiate and
-- payment-webhook call them. Each case RAISES on failure; everything rolls back.
-- ============================================================================
\set ON_ERROR_STOP on
begin;

update public.app_settings
   set online_payment_enabled = true, cash_payment_enabled = true,
       loyalty_enabled = true, loyalty_pickup_only = true,
       min_points_to_redeem = 100, discount_per_point = 0.10,
       order_limit_open = 100, order_limit_per_hour = 100
 where id = true;

insert into auth.users (id, email) values
  ('0f200000-0000-0000-0000-000000000001', 'captured-a@example.com'),
  ('0f200000-0000-0000-0000-000000000002', 'captured-b@example.com')
  on conflict (id) do nothing;
insert into public.profiles (id, role, full_name, loyalty_points, phone_verified) values
  ('0f200000-0000-0000-0000-000000000001', 'customer', 'CAPTURED A', 1000, true),
  ('0f200000-0000-0000-0000-000000000002', 'customer', 'CAPTURED B', 1000, true)
  on conflict (id) do update set role = excluded.role, loyalty_points = excluded.loyalty_points,
                                 phone_verified = excluded.phone_verified;

create or replace function pg_temp.cart(p_qty int default 2) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('product_id', 'a0000000-0000-0000-0000-000000000001', 'quantity', p_qty));
$$;

create or replace function pg_temp.b(
  p_uid uuid, p_key uuid, p_branch uuid, p_type public.order_type, p_items jsonb,
  p_addr uuid default null, p_coupon text default null, p_notes text default null, p_points int default 0
) returns public.checkout_sessions language plpgsql as $$
declare v public.checkout_sessions;
begin
  perform set_config('request.jwt.claim.sub', p_uid::text, true);
  set local role authenticated;
  v := public.begin_checkout_session(p_branch, p_type, p_items, p_addr, p_coupon, p_notes, p_points, p_key);
  reset role;
  return v;
exception when others then
  reset role;
  raise;
end $$;

create or replace function pg_temp.try_b(
  p_uid uuid, p_key uuid, p_branch uuid, p_type public.order_type, p_items jsonb,
  p_addr uuid default null, p_coupon text default null, p_notes text default null, p_points int default 0
) returns text language plpgsql as $$
declare v public.checkout_sessions;
begin
  v := pg_temp.b(p_uid, p_key, p_branch, p_type, p_items, p_addr, p_coupon, p_notes, p_points);
  return 'ok:' || v.id;
exception when others then
  return sqlstate || ':' || sqlerrm;
end $$;

create or replace function pg_temp.attempt(p_session uuid) returns uuid language plpgsql as $$
declare v uuid;
begin
  set local role service_role;
  select attempt_id into v from public.begin_session_attempt(p_session, 'moyasar', 'live', 30);
  reset role;
  return v;
exception when others then
  reset role;
  raise;
end $$;

create or replace function pg_temp.sessions_for(p_uid uuid, p_key uuid) returns int language sql as $$
  select count(*)::int from public.checkout_sessions where customer_id = p_uid and idempotency_key = p_key;
$$;
create or replace function pg_temp.lapse_session(p_session uuid) returns void language sql as $$
  update public.checkout_sessions set expires_at = now() - interval '1 minute' where id = p_session;
$$;
-- The attempt Moyasar has CAPTURED: its payment id is stamped (moyasarVerify.ts
-- stampPaymentRef) and finalize has not run, and the attempt's own window is over.
create or replace function pg_temp.capture(p_attempt uuid, p_invoice text, p_payment text) returns void language sql as $$
  update public.payment_records
     set provider_checkout_ref = p_invoice, provider_ref = p_payment,
         expires_at = now() - interval '1 minute'
   where id = p_attempt;
$$;

-- ---------------------------------------------------------------------------
-- CASE 1: THE DEFECT. Session window lapsed, attempt window lapsed, payment
--         captured but not finalized: the SAME inputs under the SAME key are
--         refused (payment_open). No second session, no second invoice, and the
--         refusal is repeatable.
-- ---------------------------------------------------------------------------
do $$
declare
  a uuid := '0f200000-0000-0000-0000-000000000001';
  b1 uuid := 'b0000000-0000-0000-0000-000000000001';
  k uuid := gen_random_uuid(); s public.checkout_sessions; v_att uuid; v_res text;
begin
  s := pg_temp.b(a, k, b1, 'pickup', pg_temp.cart());
  v_att := pg_temp.attempt(s.id);
  perform pg_temp.capture(v_att, 'inv_cap_1', 'pay_cap_1');
  perform pg_temp.lapse_session(s.id);

  v_res := pg_temp.try_b(a, k, b1, 'pickup', pg_temp.cart());
  if v_res is distinct from 'P0001:checkout_session_mismatch: payment_open' then
    raise exception 'CASE 1 FAILED: a captured, unfinalized payment did not hold the key (%)', v_res;
  end if;
  if pg_temp.sessions_for(a, k) is distinct from 1 then
    raise exception 'CASE 1 FAILED: a second session was opened (% for the key)', pg_temp.sessions_for(a, k);
  end if;
  v_res := pg_temp.try_b(a, k, b1, 'pickup', pg_temp.cart());
  if v_res is distinct from 'P0001:checkout_session_mismatch: payment_open' or pg_temp.sessions_for(a, k) is distinct from 1 then
    raise exception 'CASE 1 FAILED: the second retry gave % / % sessions', v_res, pg_temp.sessions_for(a, k);
  end if;
  raise notice 'CASE 1 ok: a captured payment holds the key past its window';
end $$;

-- ---------------------------------------------------------------------------
-- CASE 2: DIFFERENT inputs meet the same refusal, not a fresh session.
-- ---------------------------------------------------------------------------
do $$
declare
  a uuid := '0f200000-0000-0000-0000-000000000001';
  b1 uuid := 'b0000000-0000-0000-0000-000000000001';
  k uuid := gen_random_uuid(); s public.checkout_sessions; v_att uuid; v_res text;
begin
  s := pg_temp.b(a, k, b1, 'pickup', pg_temp.cart());
  v_att := pg_temp.attempt(s.id);
  perform pg_temp.capture(v_att, 'inv_cap_2', 'pay_cap_2');
  perform pg_temp.lapse_session(s.id);
  v_res := pg_temp.try_b(a, k, b1, 'pickup', pg_temp.cart(), null, null, 'a different note');
  if v_res is distinct from 'P0001:checkout_session_mismatch: payment_open' or pg_temp.sessions_for(a, k) is distinct from 1 then
    raise exception 'CASE 2 FAILED: different inputs gave % / % sessions', v_res, pg_temp.sessions_for(a, k);
  end if;
  raise notice 'CASE 2 ok: different inputs refused as well';
end $$;

-- ---------------------------------------------------------------------------
-- CASE 3: THE PROPERTY. The late payment is finalized (the webhook arriving
--         after the window, as it can). One cart, ONE order and ONE paid
--         payment; the retry afterwards is handed the consumed session and opens
--         nothing.
-- ---------------------------------------------------------------------------
do $$
declare
  a uuid := '0f200000-0000-0000-0000-000000000001';
  b1 uuid := 'b0000000-0000-0000-0000-000000000001';
  k uuid := gen_random_uuid(); s public.checkout_sessions; v_att uuid; v_res text; v_ord public.orders;
  v_orders int; v_paid int; v_before int;
begin
  select count(*) into v_before from public.orders where customer_id = a;
  s := pg_temp.b(a, k, b1, 'pickup', pg_temp.cart());
  v_att := pg_temp.attempt(s.id);
  perform pg_temp.capture(v_att, 'inv_cap_3', 'pay_cap_3');
  perform pg_temp.lapse_session(s.id);

  -- The retry the customer makes while the payment is still unfinalized.
  v_res := pg_temp.try_b(a, k, b1, 'pickup', pg_temp.cart());
  if v_res is distinct from 'P0001:checkout_session_mismatch: payment_open' then
    raise exception 'CASE 3 FAILED: expected the refusal first, got %', v_res;
  end if;

  set local role service_role;
  v_ord := public.finalize_checkout_session(s.id, 'moyasar', 'pay_cap_3', s.total, 'SAR', null, null, null);
  reset role;

  v_res := pg_temp.try_b(a, k, b1, 'pickup', pg_temp.cart());
  if v_res is distinct from 'ok:' || s.id then
    raise exception 'CASE 3 FAILED: after finalize the retry was not handed the consumed session (%)', v_res;
  end if;
  select count(*) - v_before into v_orders from public.orders where customer_id = a;
  select count(*) into v_paid from public.payment_records where checkout_session_id = s.id and status = 'paid';
  if v_ord.id is null or v_orders is distinct from 1 or pg_temp.sessions_for(a, k) is distinct from 1
     or v_paid is distinct from 1 then
    raise exception 'CASE 3 FAILED: orders %, sessions %, paid payments %', v_orders, pg_temp.sessions_for(a, k), v_paid;
  end if;
  raise notice 'CASE 3 ok: one cart, one order, one paid payment';
end $$;

-- ---------------------------------------------------------------------------
-- CASE 4: AGREEMENT with loyalty_points_reserved. The two predicates read the
--         same row and must answer the same: a row that holds the key also holds
--         the points it promised, and a row that frees one frees the other. A
--         future edit to either that makes them drift fails here.
-- ---------------------------------------------------------------------------
do $$
declare
  a uuid := '0f200000-0000-0000-0000-000000000001';
  b1 uuid := 'b0000000-0000-0000-0000-000000000001';
  k uuid; s public.checkout_sessions; v_att uuid; v_res text; v_held boolean; v_reserved int; r record;
begin
  update public.checkout_sessions set status = 'cancelled' where customer_id = a and order_id is null;
  for r in select * from (values
      ('captured: initiated + provider_ref, window lapsed', 'initiated',  'pay_cap_4a', true,  true),
      ('authorized, window lapsed',                         'authorized', 'pay_cap_4b', true,  true),
      ('initiated, no payment, window lapsed',              'initiated',  null::text,   false, false),
      ('failed with a payment id (a recorded duplicate)',   'failed',     'pay_cap_4d', false, false)
    ) as t(label, st, pref, expect_held, expect_reserved)
  loop
    k := gen_random_uuid();
    -- Points on the session, so loyalty_points_reserved has something to count.
    s := pg_temp.b(a, k, b1, 'pickup', pg_temp.cart(4), null, null, null, 100);
    v_att := pg_temp.attempt(s.id);
    update public.payment_records
       set status = r.st, provider_checkout_ref = 'inv_' || r.pref, provider_ref = r.pref,
           expires_at = now() - interval '1 minute',
           failure_code = case when r.st = 'failed' then 'duplicate_payment' end
     where id = v_att;
    if r.pref is null then
      update public.payment_records set provider_checkout_ref = 'inv_cap_4c' where id = v_att;
    end if;
    perform pg_temp.lapse_session(s.id);

    -- Measured BEFORE the retry: a retry that is let through opens a fresh
    -- session, which would itself reserve points.
    set local role service_role;
    v_reserved := public.loyalty_points_reserved(a, null);
    reset role;
    v_res := pg_temp.try_b(a, k, b1, 'pickup', pg_temp.cart(4), null, null, null, 100);
    v_held := v_res = 'P0001:checkout_session_mismatch: payment_open';
    if v_held is distinct from r.expect_held then
      raise exception 'CASE 4 FAILED (%): holds the key = %, expected % (%)', r.label, v_held, r.expect_held, v_res;
    end if;
    if (v_reserved > 0) is distinct from r.expect_reserved then
      raise exception 'CASE 4 FAILED (%): points reserved = %, expected %', r.label, v_reserved, r.expect_reserved;
    end if;
    -- Clear this customer's sessions so the next row measures only its own.
    update public.checkout_sessions set status = 'cancelled' where customer_id = a and order_id is null;
  end loop;
  raise notice 'CASE 4 ok: the key and the reserved points agree on every row';
end $$;

-- ---------------------------------------------------------------------------
-- CASE 5: WHAT MUST NOT CHANGE. Nothing captured, nothing held: (a) the attempt
--         window lapsed with NO payment, (b) the invoice was cancelled, (c) no
--         attempt, (d) a failed attempt that carries a payment id. Each lets the
--         same inputs open a fresh session, exactly as before.
-- ---------------------------------------------------------------------------
do $$
declare
  a uuid := '0f200000-0000-0000-0000-000000000001';
  b1 uuid := 'b0000000-0000-0000-0000-000000000001';
  k uuid; s public.checkout_sessions; s2 public.checkout_sessions; v_att uuid; r record;
begin
  for r in select * from (values
      ('attempt window lapsed, no payment', 'initiated', null::text,        'inv_cap_5a', null::text),
      ('invoice cancelled',                 'failed',    'invoice_canceled', 'inv_cap_5b', null),
      ('no attempt',                        null,        null,               null,         null),
      ('failed with a payment id',          'failed',    'declined',         null,         'pay_cap_5d')
    ) as t(label, st, fc, cref, pref)
  loop
    k := gen_random_uuid();
    s := pg_temp.b(a, k, b1, 'pickup', pg_temp.cart());
    if r.st is not null then
      v_att := pg_temp.attempt(s.id);
      update public.payment_records
         set status = r.st, failure_code = r.fc, provider_checkout_ref = r.cref, provider_ref = r.pref,
             expires_at = now() - interval '1 minute'
       where id = v_att;
    end if;
    perform pg_temp.lapse_session(s.id);
    s2 := pg_temp.b(a, k, b1, 'pickup', pg_temp.cart());
    if s2.id = s.id or pg_temp.sessions_for(a, k) is distinct from 2 then
      raise exception 'CASE 5 FAILED (%): the retry did not open a fresh session', r.label;
    end if;
  end loop;
  raise notice 'CASE 5 ok: lapsed, cancelled, absent and failed attempts hold nothing';
end $$;

-- ---------------------------------------------------------------------------
-- CASE 6: another customer's captured payment under the SAME key value does not
--         hold this customer's key: the lookup is per customer.
-- ---------------------------------------------------------------------------
do $$
declare
  a uuid := '0f200000-0000-0000-0000-000000000001';
  c uuid := '0f200000-0000-0000-0000-000000000002';
  b1 uuid := 'b0000000-0000-0000-0000-000000000001';
  k uuid := gen_random_uuid(); s public.checkout_sessions; v_att uuid; s2 public.checkout_sessions;
begin
  s := pg_temp.b(a, k, b1, 'pickup', pg_temp.cart());
  v_att := pg_temp.attempt(s.id);
  perform pg_temp.capture(v_att, 'inv_cap_6', 'pay_cap_6');
  perform pg_temp.lapse_session(s.id);
  s2 := pg_temp.b(c, k, b1, 'pickup', pg_temp.cart());
  if s2.customer_id is distinct from c or s2.id = s.id then
    raise exception 'CASE 6 FAILED: another customer was held by this customer''s payment';
  end if;
  raise notice 'CASE 6 ok: the key is per customer';
end $$;

rollback;
