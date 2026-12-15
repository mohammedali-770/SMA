-- ============================================================================
-- Money-path and payment amount checks that SURVIVED mutation (audit
-- 2026-11-19, item 15).
--
-- WHY THIS EXISTS. The audit's mutation runs changed one line of a live money
-- function at a time and re-ran every suite. Each mutant below left every suite
-- green, so the line it changed was pinned by nothing:
--
--   CASE 1  F-DYN-mutA-001  insert_order_from_snapshot: paid_at stamped on
--                           `p_payment_status = 'paid'` (mutant: `<> 'paid'`)
--   CASE 2  F-DYN-mutA-003  validate_coupon: a subtotal EXACTLY at the minimum
--                           is accepted (mutant: `<` -> `<=`)
--   CASE 3  F-DYN-mutB-001  begin_checkout_session: no caller -> 28000
--                           (mutant: guard removed)
--   CASE 4  F-DYN-mutC-005  preview_loyalty_points: no caller -> 28000
--                           (mutant: guard removed)
--   CASE 5  F-DYN-mutB-002  finalize_checkout_session: an OVERPAID amount is
--                           refused (mutant: `<>` -> `<`)
--   CASE 6  F-DYN-mutB-003  finalize_checkout_session: a NULL currency is
--                           written as SAR on both the attach and the insert
--                           arm (mutant: default 'USD')
--   CASE 7  F-DYN-mutB-004  confirm_order_payment: an overpaid or NULL amount
--                           is refused (mutant: `is distinct from` -> `<`)
--   CASE 8  F-DYN-mutB-005  claim_order_refund: no status but received and
--                           cancelled is ever claimed (mutant: `delivered`
--                           added to the status list)
--   CASE 9  F-DELTA-06-001  claim_order_refund: the SCAN-time status check --
--          (scan half)      more than 50 fulfilled refunds queued ahead of a
--                           real one must not starve it (mutant: scan check
--                           deleted; also kills F-DYN-mutB-005's scan-only form)
--   CASE 10 F-DELTA-06-002  loyalty_points_reserved: a pending_payment session
--                           past its window with no attempt holds nothing
--                           (mutant: the `expires_at > now()` term dropped);
--                           and only service_role may call the helper
--   CASE 11 F-DELTA-06-001  claim_order_refund: the LOCK-time status check --
--          (lock half)      an order fulfilled by another session between the
--                           scan and the row lock is not claimed (mutant: lock
--                           check deleted). Needs a real second session.
--   CASE 12 F-DYN-mutA-002  insert_order_from_snapshot: a coupon use is counted
--                           exactly once on a discounted order and not at all
--                           on a zero discount (mutants: `+ 1` -> `+ 2`; the
--                           `v_discount > 0` guard dropped)
--   CASE 13 F-DYN-mutC-001  adjust_loyalty_points: the delta is ADDED, an
--                           over-large negative clamps at 0, and the ledger
--                           records what was applied (mutants: sign flip; clamp
--                           removed; ledger writes the requested delta)
--
-- CASES 12 and 13 overlap card_coupon_reservation_test.sql CASE 5,
-- order_give_up_returns_test.sql CASE 1 and admin_gates_and_read_isolation_test.sql
-- section 1, which were added after the audit's runs. They are kept here so
-- each of item 15's survivors is pinned by a case named for it.
--
-- Every assertion reads an OUTCOME back as a value (a SQLSTATE, a row, a
-- column), never the function's source. CASES 1-10, 12 and 13 run in one
-- transaction that is rolled back. CASE 11 needs committed fixtures for its second session; it
-- uses fixed ids and deletes them again, and runs only when the harness hands
-- it test.dblink_conninfo (.github/sql-ci/run.sh always does).
--
-- No provider, payment, Lazywait, email, push, SMS or OTP call is made.
-- ============================================================================
\set ON_ERROR_STOP on
begin;

update public.app_settings
   set loyalty_enabled = true, min_points_to_redeem = 0, discount_per_point = 0.10,
       points_per_riyal = 1, cash_payment_enabled = true, online_payment_enabled = true,
       loyalty_pickup_only = true
 where id = true;

-- A customer per case, so no case meets another's open-order or session limits.
create or replace function pg_temp.mk(p_n int, p_pts int) returns uuid language plpgsql as $$
declare v uuid := ('0f150000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
begin
  insert into auth.users (id, email) values (v, 'mps-' || p_n || '@example.test');
  insert into public.profiles (id, role, full_name, phone_number, loyalty_points, phone_verified)
  values (v, 'customer', 'MPS ' || p_n, '+9665000150' || lpad(p_n::text, 2, '0'), p_pts, true)
  on conflict (id) do update set loyalty_points = excluded.loyalty_points, phone_verified = true;
  return v;
end $$;

create or replace function pg_temp.as_c(p uuid) returns void language sql as $$
  select set_config('test.auth_uid', p::text, true), set_config('test.is_admin', 'false', true),
         set_config('test.is_staff', 'false', true);
$$;

-- No caller at all: no test override, no PostgREST claim.
create or replace function pg_temp.as_nobody() returns void language sql as $$
  select set_config('test.auth_uid', '', true), set_config('test.is_admin', 'false', true),
         set_config('test.is_staff', 'false', true),
         set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true);
$$;

-- 5 x 12.00 pickup (a product with no required modifiers), optionally a coupon.
create or replace function pg_temp.sess(p uuid, p_pts int, p_coupon text default null)
returns public.checkout_sessions language plpgsql as $$
declare v public.checkout_sessions;
begin
  perform pg_temp.as_c(p);
  select * into v from public.begin_checkout_session('b0000000-0000-0000-0000-000000000001', 'pickup',
    '[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":5}]'::jsonb,
    null, p_coupon, null, p_pts, gen_random_uuid());
  return v;
end $$;

-- A call's outcome as a value: 'ok' or 'SQLSTATE:message'.
create or replace function pg_temp.try(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return 'ok';
exception when others then
  return sqlstate || ':' || sqlerrm;
end $$;

-- An order row and a pending refund on it, inserted as they would stand with
-- every trigger off (the claim reads only these columns). The owner is a real
-- customer: the claim's own update of refund_state re-checks the foreign key of
-- a row this transaction inserted.
select pg_temp.mk(99, 0);
create or replace function pg_temp.refund_on(p_status public.order_status, p_tag text, p_age interval)
returns uuid language plpgsql as $$
declare v_o uuid := gen_random_uuid(); v_r uuid := gen_random_uuid();
begin
  set local session_replication_role = replica;
  insert into public.orders (id, customer_id, order_number, branch_id, order_type,
    subtotal, total, payment_method, payment_status, status, refund_state)
  values (v_o, '0f150000-0000-0000-0000-000000000099', 'MPS-' || p_tag, 'b0000000-0000-0000-0000-000000000001', 'pickup',
          40, 40, 'online', 'paid', p_status, 'pending');
  insert into public.order_refunds (id, order_id, provider, idempotency_key, amount, currency,
    status, created_at, updated_at)
  values (v_r, v_o, 'moyasar', 'refund_mps_' || p_tag, 40, 'SAR', 'pending',
          now() - p_age, now() - p_age);
  set local session_replication_role = origin;
  return v_r;
end $$;

-- ============================================================================
-- CASE 1 -- F-DYN-mutA-001. The snapshot path stamps paid_at on a paid order,
-- at the moment of settlement, and leaves it NULL on an unpaid one.
-- ============================================================================
do $$
declare c uuid := pg_temp.mk(1, 0); s public.checkout_sessions; o public.orders; u public.orders;
begin
  s := pg_temp.sess(c, 0);
  if s.status is distinct from 'pending_payment' or s.total is distinct from 60.00 then
    raise exception 'CASE 1 FAILED: fixture session is % / %, expected pending_payment / 60.00', s.status, s.total;
  end if;
  -- The real paid path: the Moyasar confirm calls finalize, which calls the snapshot insert.
  o := public.finalize_checkout_session(s.id, 'moyasar', 'pay_mps_1', 60.00, 'SAR');
  if o.payment_status is distinct from 'paid' then
    raise exception 'CASE 1 FAILED: the finalized order is %, not paid', o.payment_status;
  end if;
  if o.paid_at is distinct from now() then
    raise exception 'CASE 1 FAILED: a paid snapshot order has paid_at %, expected the settlement time %', o.paid_at, now();
  end if;
  -- The same snapshot written unpaid carries no payment time.
  u := public.insert_order_from_snapshot(c, s.snapshot, 'online', 'pending', null, 'moyasar');
  if u.payment_status is distinct from 'pending' or u.paid_at is not null then
    raise exception 'CASE 1 FAILED: an unpaid snapshot order is % with paid_at %, expected pending / NULL',
      u.payment_status, u.paid_at;
  end if;
  -- And read back from the table, not only from the returned row.
  if (select paid_at from public.orders where id = o.id) is distinct from now()
     or (select paid_at from public.orders where id = u.id) is not null then
    raise exception 'CASE 1 FAILED: the stored paid_at values differ from the returned rows';
  end if;
  raise notice 'CASE 1 ok: snapshot path stamps paid_at only on a paid order';
end $$;

-- ============================================================================
-- CASE 2 -- F-DYN-mutA-003. A coupon's minimum is inclusive: one halala below
-- is refused, exactly at the minimum and above are accepted.
-- ============================================================================
do $$
declare r record;
begin
  insert into public.coupons (code, type, value, is_active, min_order_amount)
  values ('MPSMIN50', 'fixed', 5, true, 50.00);

  select * into r from public.validate_coupon('MPSMIN50', 49.99);
  if r.valid is distinct from false or r.message is distinct from 'Order is below the coupon minimum'
     or r.discount_amount is distinct from 0 then
    raise exception 'CASE 2 FAILED: 49.99 against a 50.00 minimum answered % / % / %', r.valid, r.message, r.discount_amount;
  end if;

  select * into r from public.validate_coupon('MPSMIN50', 50.00);
  if r.valid is distinct from true or r.message is distinct from 'OK' or r.discount_amount is distinct from 5.00 then
    raise exception 'CASE 2 FAILED: a subtotal exactly at the minimum answered % / % / %', r.valid, r.message, r.discount_amount;
  end if;

  select * into r from public.validate_coupon('MPSMIN50', 50.01);
  if r.valid is distinct from true or r.discount_amount is distinct from 5.00 then
    raise exception 'CASE 2 FAILED: 50.01 against a 50.00 minimum answered % / %', r.valid, r.discount_amount;
  end if;
  raise notice 'CASE 2 ok: the coupon minimum is inclusive (49.99 refused, 50.00 and 50.01 accepted)';
end $$;

-- ============================================================================
-- CASE 3 -- F-DYN-mutB-001. begin_checkout_session with no caller is refused
-- with its own 28000, and writes no session.
-- ============================================================================
do $$
declare v_before bigint := (select count(*) from public.checkout_sessions); r text;
begin
  perform pg_temp.as_nobody();
  if auth.uid() is not null then
    raise exception 'CASE 3 FAILED: fixture, auth.uid() is % with no caller', auth.uid();
  end if;
  r := pg_temp.try($q$select public.begin_checkout_session('b0000000-0000-0000-0000-000000000001', 'pickup',
    '[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":5}]'::jsonb,
    null, null, null, 0, gen_random_uuid())$q$);
  if r is distinct from '28000:Authentication is required to place an order' then
    raise exception 'CASE 3 FAILED: a call with no caller answered %', r;
  end if;
  if (select count(*) from public.checkout_sessions) is distinct from v_before then
    raise exception 'CASE 3 FAILED: a refused call wrote a checkout session';
  end if;
  raise notice 'CASE 3 ok: begin_checkout_session refuses a call with no caller (28000)';
end $$;

-- ============================================================================
-- CASE 4 -- F-DYN-mutC-005. preview_loyalty_points with no caller is refused
-- with 28000 rather than pricing a cart for nobody. A signed-in customer is the
-- positive control.
-- ============================================================================
do $$
declare c uuid := pg_temp.mk(4, 0); r text; v jsonb;
begin
  perform pg_temp.as_nobody();
  r := pg_temp.try($q$select public.preview_loyalty_points('b0000000-0000-0000-0000-000000000001', 'pickup',
    '[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":5}]'::jsonb)$q$);
  if r is distinct from '28000:Authentication is required' then
    raise exception 'CASE 4 FAILED: a preview with no caller answered %', r;
  end if;
  perform pg_temp.as_c(c);
  v := public.preview_loyalty_points('b0000000-0000-0000-0000-000000000001', 'pickup',
    '[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":5}]'::jsonb);
  if (v->>'total')::numeric is distinct from 60.00 then
    raise exception 'CASE 4 FAILED: positive control, a customer''s preview total is %', v->>'total';
  end if;
  raise notice 'CASE 4 ok: preview_loyalty_points refuses a call with no caller (28000)';
end $$;

-- ============================================================================
-- CASE 5 -- F-DYN-mutB-002. finalize_checkout_session refuses any amount that
-- is not the session total: an overpayment by one halala, a double charge and
-- an underpayment. Nothing is created; the exact amount still settles.
-- ============================================================================
do $$
declare c uuid := pg_temp.mk(5, 0); s public.checkout_sessions; r text; v_amt numeric; o public.orders;
begin
  s := pg_temp.sess(c, 0);
  foreach v_amt in array array[60.01, 120.00, 59.99] loop
    r := pg_temp.try(format('select public.finalize_checkout_session(%L, %L, %L, %s, %L)',
                            s.id, 'moyasar', 'pay_mps_5_' || v_amt, v_amt, 'SAR'));
    if r is distinct from format('P0001:Paid amount %s does not match order total %s', v_amt, s.total) then
      raise exception 'CASE 5 FAILED: finalizing a 60.00 session with % answered %', v_amt, r;
    end if;
  end loop;
  if exists (select 1 from public.orders where customer_id = c)
     or (select status from public.checkout_sessions where id = s.id) is distinct from 'pending_payment' then
    raise exception 'CASE 5 FAILED: a refused amount created an order or consumed the session';
  end if;
  o := public.finalize_checkout_session(s.id, 'moyasar', 'pay_mps_5_ok', 60.00, 'SAR');
  if o.id is null or o.total is distinct from 60.00 then
    raise exception 'CASE 5 FAILED: positive control, the exact amount did not settle';
  end if;
  raise notice 'CASE 5 ok: finalize refuses over- and underpayment, accepts the exact total';
end $$;

-- ============================================================================
-- CASE 6 -- F-DYN-mutB-003. A finalize with no currency records SAR, on both
-- arms: attaching to the session's open attempt, and inserting a fresh record
-- when there is none. An explicit currency is kept.
-- ============================================================================
do $$
declare
  c1 uuid := pg_temp.mk(61, 0); c2 uuid := pg_temp.mk(62, 0); c3 uuid := pg_temp.mk(63, 0);
  s public.checkout_sessions; o public.orders; v_n int;
begin
  -- Attach arm: the attempt payment-initiate opened is updated in place.
  s := pg_temp.sess(c1, 0);
  perform public.begin_session_attempt(s.id, 'moyasar', 'test', 60);
  if (select count(*) from public.payment_records where checkout_session_id = s.id and status = 'initiated') <> 1 then
    raise exception 'CASE 6 FAILED: fixture, the session has no initiated attempt';
  end if;
  o := public.finalize_checkout_session(s.id, 'moyasar', 'pay_mps_6a', 60.00, null);
  select count(*) into v_n from public.payment_records where checkout_session_id = s.id;
  if v_n <> 1 or (select currency from public.payment_records where checkout_session_id = s.id)
       is distinct from 'SAR' then
    raise exception 'CASE 6 FAILED: attach arm, % record(s), currency %', v_n,
      (select string_agg(currency, ',') from public.payment_records where checkout_session_id = s.id);
  end if;

  -- Insert arm: no attempt exists, so the paid record is created here.
  s := pg_temp.sess(c2, 0);
  o := public.finalize_checkout_session(s.id, 'moyasar', 'pay_mps_6b', 60.00, null);
  if (select currency from public.payment_records where provider_ref = 'pay_mps_6b' and order_id = o.id and status = 'paid')
       is distinct from 'SAR' then
    raise exception 'CASE 6 FAILED: insert arm, currency %',
      (select string_agg(currency, ',') from public.payment_records where provider_ref = 'pay_mps_6b');
  end if;

  -- An explicit currency is written as given, not replaced by the default.
  s := pg_temp.sess(c3, 0);
  o := public.finalize_checkout_session(s.id, 'moyasar', 'pay_mps_6c', 60.00, 'USD');
  if (select currency from public.payment_records where provider_ref = 'pay_mps_6c')
       is distinct from 'USD' then
    raise exception 'CASE 6 FAILED: an explicit currency was not kept';
  end if;
  raise notice 'CASE 6 ok: a missing currency is recorded as SAR on both arms; an explicit one is kept';
end $$;

-- ============================================================================
-- CASE 7 -- F-DYN-mutB-004. confirm_order_payment refuses an overpaid amount
-- and a NULL amount, exactly as it refuses an underpayment: the order stays
-- unpaid and no paid record exists. The exact amount still pays it.
-- ============================================================================
do $$
declare
  v_owner uuid := gen_random_uuid(); o public.orders; v_after public.orders;
  v_state text; v_msg text; v_amt numeric; i int := 0;
begin
  insert into auth.users (id) values (v_owner);
  insert into public.orders (customer_id, branch_id, order_type, status,
                             payment_method, payment_status, subtotal, total)
  values (v_owner, 'b0000000-0000-0000-0000-000000000001', 'pickup', 'received',
          'online', 'pending', 64.00, 64.00)
  returning * into o;

  foreach v_amt in array array[64.01, 128.00, null, 63.99] loop
    i := i + 1;
    v_state := null; v_msg := null;
    begin
      perform public.confirm_order_payment(o.id, 'moyasar', 'pay_mps_7_' || i, v_amt, null);
    exception when others then
      get stacked diagnostics v_state = returned_sqlstate, v_msg = message_text;
    end;
    -- RAISE prints a NULL argument as <NULL>.
    if v_msg is distinct from format('Payment amount %s does not match order total %s',
                                     coalesce(v_amt::text, '<NULL>'), o.total) then
      raise exception 'CASE 7 FAILED: confirming a 64.00 order with % answered % / %',
        coalesce(v_amt::text, 'NULL'), coalesce(v_state, 'no error'), coalesce(v_msg, 'NULL');
    end if;
  end loop;
  select * into v_after from public.orders where id = o.id;
  if v_after.payment_status is distinct from 'pending' or v_after.paid_at is not null then
    raise exception 'CASE 7 FAILED: a refused amount left the order % with paid_at %', v_after.payment_status, v_after.paid_at;
  end if;
  if exists (select 1 from public.payment_records where order_id = o.id and status = 'paid') then
    raise exception 'CASE 7 FAILED: a refused amount left a paid payment record';
  end if;

  v_after := public.confirm_order_payment(o.id, 'moyasar', 'pay_mps_7_ok', 64.00, null);
  if v_after.payment_status is distinct from 'paid'
     or (select amount from public.payment_records where provider_ref = 'pay_mps_7_ok' and status = 'paid')
        is distinct from 64.00 then
    raise exception 'CASE 7 FAILED: positive control, the exact amount did not pay the order';
  end if;
  raise notice 'CASE 7 ok: confirm_order_payment refuses over-, under- and NULL amounts';
end $$;

-- ============================================================================
-- CASE 8 -- F-DYN-mutB-005. The refund worker is handed a refund only while its
-- order is received or cancelled. One pending refund per other status; draining
-- the queue claims exactly the two real ones.
-- ============================================================================
do $$
declare
  v_st public.order_status; v_fulfilled uuid[] := '{}'; v_real uuid[] := '{}';
  v_exc uuid[]; v_got uuid[] := '{}'; r record; n int := 0;
begin
  foreach v_st in array array['preparing', 'ready', 'out_for_delivery', 'delivered']::public.order_status[] loop
    v_fulfilled := v_fulfilled || pg_temp.refund_on(v_st, '8-' || v_st, interval '2 hours');
  end loop;
  v_real := v_real || pg_temp.refund_on('received', '8-received', interval '1 hour');
  v_real := v_real || pg_temp.refund_on('cancelled', '8-cancelled', interval '1 hour');

  select coalesce(array_agg(id), '{}') into v_exc from public.order_refunds
   where not (id = any (v_fulfilled || v_real));
  loop
    select * into r from public.claim_order_refund('mps-case8', v_exc) limit 1;
    exit when r.refund_id is null;
    v_exc := v_exc || r.refund_id;
    v_got := v_got || r.refund_id;
    n := n + 1;
    exit when n > 10;
  end loop;
  if v_got && v_fulfilled then
    raise exception 'CASE 8 FAILED: a refund was claimed for a % order',
      (select string_agg(o.status::text, ',') from public.order_refunds rf join public.orders o on o.id = rf.order_id
        where rf.id = any (v_got) and rf.id = any (v_fulfilled));
  end if;
  if n <> 2 or not (v_real <@ v_got) then
    raise exception 'CASE 8 FAILED: % refunds claimed, not exactly the received and the cancelled one', n;
  end if;
  if (select count(*) from public.order_refunds where id = any (v_fulfilled) and status = 'pending') <> 4 then
    raise exception 'CASE 8 FAILED: a fulfilled order''s refund was touched';
  end if;
  raise notice 'CASE 8 ok: only received and cancelled orders'' refunds are claimed';
end $$;

-- ============================================================================
-- CASE 9 -- F-DELTA-06-001, scan half. 55 refunds on fulfilled orders sit ahead
-- of one real refund in claim order. The scan must filter them, or its
-- `limit 50` returns only rows the lock-time check rejects and the real refund
-- is never claimed.
-- ============================================================================
do $$
declare v_real uuid; v_exc uuid[]; r record; i int;
begin
  for i in 1 .. 55 loop
    perform pg_temp.refund_on('delivered', '9-' || i, interval '3 hours' - make_interval(secs => i));
  end loop;
  v_real := pg_temp.refund_on('cancelled', '9-real', interval '1 hour');
  select coalesce(array_agg(rf.id), '{}') into v_exc from public.order_refunds rf
   where rf.id <> v_real and not exists (select 1 from public.orders o
                                          where o.id = rf.order_id and o.order_number like 'MPS-9-%');
  select * into r from public.claim_order_refund('mps-case9', v_exc) limit 1;
  if r.refund_id is distinct from v_real then
    raise exception 'CASE 9 FAILED: with 55 fulfilled refunds queued first the claim returned %, not the real refund',
      coalesce(r.refund_id::text, 'nothing');
  end if;
  raise notice 'CASE 9 ok: a long queue of fulfilled refunds does not starve a real one';
end $$;

-- ============================================================================
-- CASE 10 -- F-DELTA-06-002. A pending_payment session whose window has ended,
-- unswept and with no attempt, holds no points. A live one does (positive
-- control). Only service_role may call the helper.
-- ============================================================================
do $$
declare c uuid := pg_temp.mk(10, 200); s public.checkout_sessions;
begin
  s := pg_temp.sess(c, 100);
  if public.loyalty_points_reserved(c) is distinct from 100 then
    raise exception 'CASE 10 FAILED: positive control, a live session reserves %', public.loyalty_points_reserved(c);
  end if;
  -- What 30 minutes do before any sweep runs: the window ends, the status stays.
  update public.checkout_sessions set expires_at = now() - interval '1 second' where id = s.id;
  if (select status from public.checkout_sessions where id = s.id) is distinct from 'pending_payment'
     or exists (select 1 from public.payment_records where checkout_session_id = s.id) then
    raise exception 'CASE 10 FAILED: fixture, the session is not an unswept pending_payment with no attempt';
  end if;
  if public.loyalty_points_reserved(c) is distinct from 0 then
    raise exception 'CASE 10 FAILED: an unswept session past its window reserves %', public.loyalty_points_reserved(c);
  end if;
  if has_function_privilege('anon', 'public.loyalty_points_reserved(uuid, uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.loyalty_points_reserved(uuid, uuid)', 'execute')
     or not has_function_privilege('service_role', 'public.loyalty_points_reserved(uuid, uuid)', 'execute') then
    raise exception 'CASE 10 FAILED: loyalty_points_reserved grants are anon %, authenticated %, service_role %',
      has_function_privilege('anon', 'public.loyalty_points_reserved(uuid, uuid)', 'execute'),
      has_function_privilege('authenticated', 'public.loyalty_points_reserved(uuid, uuid)', 'execute'),
      has_function_privilege('service_role', 'public.loyalty_points_reserved(uuid, uuid)', 'execute');
  end if;
  raise notice 'CASE 10 ok: an expired, unswept session holds nothing; only service_role may call the helper';
end $$;

-- ============================================================================
-- CASE 12 -- F-DYN-mutA-002. The snapshot path counts a coupon's use exactly
-- once when the snapshot carries a positive discount, and not at all when it
-- carries none. The coupon is looked up by its normalized code, so the raw
-- input is passed in lower case with spaces.
-- ============================================================================
do $$
declare c uuid := pg_temp.mk(12, 0); s public.checkout_sessions; o public.orders; v_snap jsonb;
begin
  insert into public.coupons (code, type, value, is_active, usage_count)
  values ('MPSUSE12', 'fixed', 5, true, 7);
  s := pg_temp.sess(c, 0, ' mpsuse12 ');
  if s.status is distinct from 'pending_payment' or s.total is distinct from 55.00
     or (s.snapshot->>'discount_amount')::numeric is distinct from 5.00
     or s.snapshot->>'coupon_code_raw' is distinct from ' mpsuse12 ' then
    raise exception 'CASE 12 FAILED: fixture session is % / % / discount % / raw %', s.status, s.total,
      s.snapshot->>'discount_amount', s.snapshot->>'coupon_code_raw';
  end if;
  if (select usage_count from public.coupons where code = 'MPSUSE12') is distinct from 7 then
    raise exception 'CASE 12 FAILED: opening the checkout moved usage_count to %',
      (select usage_count from public.coupons where code = 'MPSUSE12');
  end if;

  o := public.insert_order_from_snapshot(c, s.snapshot, 'online', 'pending', null, 'moyasar');
  if o.discount_amount is distinct from 5.00 or o.coupon_code is distinct from 'MPSUSE12' then
    raise exception 'CASE 12 FAILED: the order carries discount % / coupon %', o.discount_amount, o.coupon_code;
  end if;
  if (select usage_count from public.coupons where code = 'MPSUSE12') is distinct from 8 then
    raise exception 'CASE 12 FAILED: one order with a 5.00 discount took usage_count from 7 to %, expected 8',
      (select usage_count from public.coupons where code = 'MPSUSE12');
  end if;

  -- The same coupon on a snapshot whose discount came to nothing: no use.
  v_snap := jsonb_set(s.snapshot, '{discount_amount}', '0'::jsonb);
  o := public.insert_order_from_snapshot(c, v_snap, 'online', 'pending', null, 'moyasar');
  if o.discount_amount is distinct from 0 then
    raise exception 'CASE 12 FAILED: fixture, the zero-discount order carries discount %', o.discount_amount;
  end if;
  if (select usage_count from public.coupons where code = 'MPSUSE12') is distinct from 8 then
    raise exception 'CASE 12 FAILED: a zero-discount order moved usage_count from 8 to %',
      (select usage_count from public.coupons where code = 'MPSUSE12');
  end if;
  raise notice 'CASE 12 ok: the snapshot path counts a discounted coupon use exactly once, a zero discount not at all';
end $$;

-- ============================================================================
-- CASE 13 -- F-DYN-mutC-001. adjust_loyalty_points ADDS the delta: +50 on 100
-- is 150, then -30 is 120, and an over-large negative clamps at 0. Each
-- adjustment writes one `adjustment` ledger row with the points actually
-- applied and the balance after. A non-admin is refused and moves nothing.
-- ============================================================================
do $$
declare
  c uuid := pg_temp.mk(13, 100);
  a uuid := '0f150000-0000-0000-0000-0000000000ad';
  p public.profiles; r text;
begin
  insert into auth.users (id, email) values (a, 'mps-admin@example.test');
  insert into public.profiles (id, role, full_name) values (a, 'admin', 'MPS admin')
  on conflict (id) do update set role = 'admin';

  perform pg_temp.as_c(c);
  r := pg_temp.try(format('select public.adjust_loyalty_points(%L, 50)', c));
  if r not like '42501:%' then
    raise exception 'CASE 13 FAILED: a customer adjusting points answered %', r;
  end if;

  perform set_config('test.auth_uid', a::text, true), set_config('test.is_admin', 'true', true),
          set_config('test.is_staff', 'false', true), set_config('test.aal2', 'true', true);

  p := public.adjust_loyalty_points(c, 50, 'mps +50');
  if p.loyalty_points is distinct from 150
     or (select loyalty_points from public.profiles where id = c) is distinct from 150 then
    raise exception 'CASE 13 FAILED: +50 on 100 gave % (stored %), expected 150',
      p.loyalty_points, (select loyalty_points from public.profiles where id = c);
  end if;

  p := public.adjust_loyalty_points(c, -30, 'mps -30');
  if p.loyalty_points is distinct from 120
     or (select loyalty_points from public.profiles where id = c) is distinct from 120 then
    raise exception 'CASE 13 FAILED: -30 on 150 gave % (stored %), expected 120',
      p.loyalty_points, (select loyalty_points from public.profiles where id = c);
  end if;

  p := public.adjust_loyalty_points(c, -1000, 'mps -1000');
  if p.loyalty_points is distinct from 0
     or (select loyalty_points from public.profiles where id = c) is distinct from 0 then
    raise exception 'CASE 13 FAILED: -1000 on 120 gave % (stored %), expected the clamp at 0',
      p.loyalty_points, (select loyalty_points from public.profiles where id = c);
  end if;

  r := (select string_agg(points || ':' || balance_after || ':' || reason || ':' || created_by, ','
                          order by created_at)
          from public.loyalty_transactions where profile_id = c and type = 'adjustment');
  if r is distinct from format('50:150:mps +50:%1$s,-30:120:mps -30:%1$s,-120:0:mps -1000:%1$s', a) then
    raise exception 'CASE 13 FAILED: adjustment ledger rows are %', coalesce(r, 'none');
  end if;
  raise notice 'CASE 13 ok: adjust_loyalty_points adds the delta, clamps at 0, and ledgers what it applied';
end $$;

rollback;

-- ============================================================================
-- CASE 11 -- F-DELTA-06-001, lock half. A second session fulfils the order
-- AFTER the claim's scan has picked the refund and BEFORE the claim locks it.
-- The claim must re-check the status under the lock and hand out nothing.
--
-- HOW THE GAP IS HELD OPEN, deterministically. The scan reads order_refunds
-- under ACCESS SHARE; the locking re-read takes ROW SHARE. A session holding
-- order_refunds in EXCLUSIVE mode admits the first and blocks the second, so the
-- claim is parked exactly between its two steps. The blocker then changes the
-- order and commits; the re-read runs with a fresh snapshot and sees it.
-- Run first WITHOUT the status change as a positive control: the same parked
-- claim must then claim the refund, which proves the claim really waited at the
-- re-read and that a passing CASE is not an artefact of the blocking.
-- ============================================================================
do $$
declare
  v_conn text := coalesce(nullif(current_setting('test.dblink_conninfo', true), ''), '');
  v_o uuid := '0f150000-0000-0000-0000-00000000b011';
  v_r uuid := '0f150000-0000-0000-0000-00000000c011';
  v_exc uuid[];
  v_got text;
  v_waiting boolean;
  i int;
  v_round int;
begin
  if v_conn = '' then
    raise notice 'SKIP CASE 11 (no test.dblink_conninfo)';
    return;
  end if;
  if not exists (select 1 from pg_extension where extname = 'dblink') then
    begin execute 'create extension dblink';
    exception when others then
      raise notice 'SKIP CASE 11 (dblink unavailable)'; return;
    end;
  end if;

  select coalesce(array_agg(id), '{}') into v_exc from public.order_refunds where id <> v_r;

  for v_round in 1 .. 2 loop
    -- Committed fixture, reset each round: a received order with a pending refund.
    perform dblink_exec(v_conn, format($f$
      set session_replication_role = replica;
      delete from public.order_refunds where id = %L;
      delete from public.orders        where id = %L;
      insert into public.orders (id, customer_id, order_number, branch_id, order_type,
        subtotal, total, payment_method, payment_status, status, refund_state)
      values (%L, gen_random_uuid(), 'MPS-11', 'b0000000-0000-0000-0000-000000000001', 'pickup',
              40, 40, 'online', 'paid', 'received', 'pending');
      insert into public.order_refunds (id, order_id, provider, idempotency_key, amount, currency, status)
      values (%L, %L, 'moyasar', 'refund_mps_11', 40, 'SAR', 'pending');
      set session_replication_role = origin;
    $f$, v_r, v_o, v_o, v_r, v_o));

    perform dblink_connect('mps_blocker', v_conn);
    perform dblink_connect('mps_claimer', v_conn);
    perform dblink_exec('mps_blocker', 'begin');
    perform dblink_exec('mps_blocker', 'lock table public.order_refunds in exclusive mode');

    perform dblink_send_query('mps_claimer', format(
      'select refund_id::text from public.claim_order_refund(%L, %L::uuid[])', 'mps-case11', v_exc));

    -- Wait until the claim is parked on the table lock (its scan has run).
    v_waiting := false;
    for i in 1 .. 200 loop
      select exists (select 1 from pg_locks
                      where relation = 'public.order_refunds'::regclass and not granted)
        into v_waiting;
      exit when v_waiting;
      perform pg_sleep(0.05);
    end loop;
    if not v_waiting then
      perform dblink_exec('mps_blocker', 'rollback');
      perform dblink_disconnect('mps_blocker');
      perform dblink_disconnect('mps_claimer');
      raise exception 'CASE 11 FAILED: setup, the claim never waited on the order_refunds lock';
    end if;

    if v_round = 2 then
      -- The branch fulfils the order while the claim is parked.
      perform dblink_exec('mps_blocker', format(
        'set local session_replication_role = replica; update public.orders set status = %L where id = %L',
        'delivered', v_o));
    end if;
    perform dblink_exec('mps_blocker', 'commit');

    select t.id into v_got from dblink_get_result('mps_claimer') as t(id text);
    perform dblink_disconnect('mps_blocker');
    perform dblink_disconnect('mps_claimer');

    if v_round = 1 and v_got is distinct from v_r::text then
      raise exception 'CASE 11 FAILED: positive control, the parked claim returned % instead of the refund',
        coalesce(v_got, 'nothing');
    end if;
    if v_round = 2 then
      if v_got is not null then
        raise exception 'CASE 11 FAILED: the claim handed out the refund of an order fulfilled before it locked the row (%)', v_got;
      end if;
      if (select status from public.order_refunds where id = v_r) is distinct from 'pending' then
        raise exception 'CASE 11 FAILED: the refund of the fulfilled order was moved to %',
          (select status from public.order_refunds where id = v_r);
      end if;
    end if;
  end loop;

  perform dblink_exec(v_conn, format($f$
    set session_replication_role = replica;
    delete from public.order_refunds where id = %L;
    delete from public.orders        where id = %L;
    set session_replication_role = origin;
  $f$, v_r, v_o));
  raise notice 'CASE 11 ok: the claim re-checks the order status under the row lock';
exception when others then
  begin perform dblink_disconnect('mps_blocker'); exception when others then null; end;
  begin perform dblink_disconnect('mps_claimer'); exception when others then null; end;
  begin
    perform dblink_exec(v_conn, format($f$
      set session_replication_role = replica;
      delete from public.order_refunds where id = %L;
      delete from public.orders        where id = %L;
      set session_replication_role = origin;
    $f$, v_r, v_o));
  exception when others then null;
  end;
  raise;
end $$;
