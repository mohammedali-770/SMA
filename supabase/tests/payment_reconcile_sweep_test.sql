-- ============================================================================
-- The reconciliation sweep's database half
-- (migration 20261202120000_payment_reconcile_sweep.sql, audit H03):
-- claim_payment_reconcile_batch, invoke_payment_reconcile_processor and the
-- INACTIVE pg_cron job.
--
-- The Edge Function that uses them is driven end to end, over a fake claim, in
-- supabase/functions/_shared/paymentReconcileSweep.test.ts. This suite proves the
-- real SQL: WHICH attempts the claim returns, that a dry run writes nothing, that
-- a live claim throttles what it took, that the batch is capped, who may call it,
-- and that the driver sends only for an enabled Moyasar row with a secret.
--
-- Runs on a disposable clone with the full migration chain (.github/sql-ci).
-- Attempts are built the way production builds them: a checkout session through
-- begin_checkout_session as `authenticated`, an attempt through
-- begin_session_attempt as `service_role`. The invoice reference is then set, as
-- payment-initiate sets it. Each case RAISES on failure; everything rolls back.
-- ============================================================================
\set ON_ERROR_STOP on
begin;

update public.app_settings
   set online_payment_enabled = true, cash_payment_enabled = true,
       order_limit_open = 100, order_limit_per_hour = 100
 where id = true;

insert into auth.users (id, email) values
  ('0f300000-0000-0000-0000-000000000001', 'reconcile-a@example.com')
  on conflict (id) do nothing;
insert into public.profiles (id, role, full_name, loyalty_points, phone_verified) values
  ('0f300000-0000-0000-0000-000000000001', 'customer', 'RECONCILE A', 0, true)
  on conflict (id) do update set role = excluded.role, phone_verified = excluded.phone_verified;

create or replace function pg_temp.cart() returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('product_id', 'a0000000-0000-0000-0000-000000000001', 'quantity', 2));
$$;

-- A session and its attempt, with the invoice reference payment-initiate stores.
-- Returns the ATTEMPT id. `last_verified_at` is stamped at creation, as
-- payment-initiate does, and moves with the age below.
create or replace function pg_temp.mk(p_label text) returns uuid language plpgsql as $$
declare
  v_uid uuid := '0f300000-0000-0000-0000-000000000001';
  v_session public.checkout_sessions;
  v_att uuid;
begin
  perform set_config('request.jwt.claim.sub', v_uid::text, true);
  set local role authenticated;
  v_session := public.begin_checkout_session(
    'b0000000-0000-0000-0000-000000000001', 'pickup', pg_temp.cart(), null, null, null, 0, gen_random_uuid());
  reset role;
  set local role service_role;
  select attempt_id into v_att from public.begin_session_attempt(v_session.id, 'moyasar', 'live', 30);
  reset role;
  update public.payment_records
     set provider_checkout_ref = 'inv_' || p_label, last_verified_at = created_at
   where id = v_att;
  return v_att;
exception when others then
  reset role;
  raise;
end $$;

-- Age an attempt by moving its created_at back, and last_verified_at with it.
create or replace function pg_temp.age(p_att uuid, p_minutes int) returns void language sql as $$
  update public.payment_records
     set created_at = now() - make_interval(mins => p_minutes),
         last_verified_at = case when last_verified_at is null then null
                                 else now() - make_interval(mins => p_minutes) end
   where id = p_att;
$$;

-- The ids in the order the claim returned them.
create or replace function pg_temp.claim_ordered(p_limit int, p_mode text, p_dry boolean) returns uuid[] language plpgsql as $$
declare v uuid[] := '{}'; r record;
begin
  set local role service_role;
  for r in select c.id from public.claim_payment_reconcile_batch(p_limit, p_mode, p_dry) c loop
    v := v || r.id;
  end loop;
  reset role;
  return v;
exception when others then
  reset role;
  raise;
end $$;

-- ---------------------------------------------------------------------------
-- CASE 1: WHICH attempts. A dry run returns exactly the attempts that could hold
--         an unconfirmed payment: stamped ones first, then oldest first.
-- ---------------------------------------------------------------------------
do $$
declare
  fresh   uuid := pg_temp.mk('fresh');      -- 2 minutes: a payment in flight
  b_old   uuid := pg_temp.mk('b_old');      -- 20 minutes, unstamped: the F-X09-001 gap
  c_day   uuid := pg_temp.mk('c_day');      -- 25 hours, unstamped: not examined
  d_stamp uuid := pg_temp.mk('d_stamp');    -- 25 hours, STAMPED: a captured payment, any age
  e_dup   uuid := pg_temp.mk('e_dup');      -- a recorded duplicate
  f_paid  uuid := pg_temp.mk('f_paid');     -- already confirmed
  g_test  uuid := pg_temp.mk('g_test');     -- opened in the other mode
  h_noinv uuid := pg_temp.mk('h_noinv');    -- no invoice yet
  i_fail  uuid := pg_temp.mk('i_fail');     -- closed by the customer starting again
  j_new   uuid := pg_temp.mk('j_new');      -- 2 minutes, never looked at (last_verified_at null)
  got uuid[];
begin
  perform pg_temp.age(fresh, 2);
  perform pg_temp.age(b_old, 20);
  perform pg_temp.age(c_day, 25 * 60);
  perform pg_temp.age(d_stamp, 25 * 60);
  update public.payment_records set provider_ref = 'pay_d_stamp' where id = d_stamp;
  perform pg_temp.age(e_dup, 20);
  update public.payment_records set failure_code = 'duplicate_payment' where id = e_dup;
  perform pg_temp.age(f_paid, 20);
  update public.payment_records set status = 'paid', provider_ref = 'pay_f_paid' where id = f_paid;
  perform pg_temp.age(g_test, 20);
  update public.payment_records set mode = 'test' where id = g_test;
  perform pg_temp.age(h_noinv, 20);
  update public.payment_records set provider_checkout_ref = null where id = h_noinv;
  perform pg_temp.age(i_fail, 20);
  update public.payment_records set status = 'failed', failure_code = 'expired' where id = i_fail;
  perform pg_temp.age(j_new, 2);
  update public.payment_records set last_verified_at = null where id = j_new;

  got := pg_temp.claim_ordered(20, 'live', true);
  if got is distinct from array[d_stamp, b_old] then
    raise exception 'CASE 1 FAILED: expected the stamped attempt then the 20-minute one, got %', got;
  end if;

  -- With no mode filter the test-mode attempt is returned too; with 'test' only it is.
  if not (g_test = any (pg_temp.claim_ordered(20, null, true))) then
    raise exception 'CASE 1 FAILED: a null mode must not filter';
  end if;
  if pg_temp.claim_ordered(20, 'test', true) is distinct from array[g_test] then
    raise exception 'CASE 1 FAILED: mode test should return only the test-mode attempt (got %)',
      pg_temp.claim_ordered(20, 'test', true);
  end if;

  -- A DRY RUN WRITES NOTHING: no throttle touch, so the same call answers the same again.
  if (select last_verified_at from public.payment_records where id = b_old)
       is distinct from (select created_at from public.payment_records where id = b_old) then
    raise exception 'CASE 1 FAILED: a dry run touched last_verified_at';
  end if;
  if pg_temp.claim_ordered(20, 'live', true) is distinct from array[d_stamp, b_old] then
    raise exception 'CASE 1 FAILED: a second dry run answered differently';
  end if;

  -- Called with no arguments it is a dry run with no mode filter: the safe shape.
  set local role service_role;
  if (select count(*) from public.claim_payment_reconcile_batch()) < 2 then
    reset role;
    raise exception 'CASE 1 FAILED: the no-argument call returned too few rows';
  end if;
  reset role;
  if (select last_verified_at from public.payment_records where id = b_old)
       is distinct from (select created_at from public.payment_records where id = b_old) then
    raise exception 'CASE 1 FAILED: the default call is not a dry run';
  end if;

  raise notice 'CASE 1 ok: stamped-first, oldest-first; fresh (even never looked at), over-a-day-unstamped, duplicate, paid, other-mode, no-invoice and closed attempts are not returned; a dry run writes nothing';
end $$;

-- ---------------------------------------------------------------------------
-- CASE 2: THE THROTTLE. A live claim touches what it takes; the same attempt
--         comes back after 5 minutes, or after an hour once it is over 3 hours old.
-- ---------------------------------------------------------------------------
do $$
declare
  young uuid := pg_temp.mk('t_young');
  old   uuid := pg_temp.mk('t_old');
  got   uuid[];
begin
  perform pg_temp.age(young, 20);
  perform pg_temp.age(old, 300);
  update public.payment_records set provider_ref = 'pay_t_old' where id = old;
  -- Park every other attempt out of the way: only these two are in play.
  update public.payment_records set last_verified_at = now()
   where id not in (young, old) and status = 'initiated';

  got := pg_temp.claim_ordered(20, 'live', false);
  if got is distinct from array[old, young] then
    raise exception 'CASE 2 FAILED: the live claim returned % (expected stamped old, then young)', got;
  end if;
  if (select count(*) from public.payment_records
       where id in (young, old) and last_verified_at > now() - interval '1 minute') <> 2 then
    raise exception 'CASE 2 FAILED: a live claim did not touch last_verified_at';
  end if;

  if cardinality(pg_temp.claim_ordered(20, 'live', false)) <> 0 then
    raise exception 'CASE 2 FAILED: an attempt just claimed was claimed again';
  end if;

  -- 6 minutes later the young one is due again; the old one, 5 hours old, is not
  update public.payment_records set last_verified_at = now() - interval '6 minutes' where id in (young, old);
  got := pg_temp.claim_ordered(20, 'live', true);
  if got is distinct from array[young] then
    raise exception 'CASE 2 FAILED: after 6 minutes expected only the young attempt, got %', got;
  end if;
  -- 61 minutes later the old one is due too
  update public.payment_records set last_verified_at = now() - interval '61 minutes' where id = old;
  got := pg_temp.claim_ordered(20, 'live', true);
  if got is distinct from array[old, young] then
    raise exception 'CASE 2 FAILED: after an hour expected both, got %', got;
  end if;
  -- and just under 5 minutes the young one is not due
  update public.payment_records set last_verified_at = now() - interval '4 minutes' where id = young;
  if young = any (pg_temp.claim_ordered(20, 'live', true)) then
    raise exception 'CASE 2 FAILED: an attempt looked at 4 minutes ago was returned';
  end if;

  raise notice 'CASE 2 ok: a live claim touches what it takes; due again after 5 minutes, or 1 hour once over 3 hours old';
end $$;

-- ---------------------------------------------------------------------------
-- CASE 2B: THE LIVE CLAIM has the same selection rules as the dry run, because
--          it is the one that writes. Mode filter, throttle and the choice made
--          when more are due than the limit allows.
-- ---------------------------------------------------------------------------
do $$
declare
  m_live  uuid := pg_temp.mk('m_live');
  m_test  uuid := pg_temp.mk('m_test');
  m_stamp uuid := pg_temp.mk('m_stamp');
  m_plain uuid := pg_temp.mk('m_plain');
  got uuid[];
begin
  perform pg_temp.age(m_live, 22);
  perform pg_temp.age(m_test, 21);
  update public.payment_records set mode = 'test' where id = m_test;
  perform pg_temp.age(m_stamp, 300);
  update public.payment_records set provider_ref = 'pay_m_stamp' where id = m_stamp;
  perform pg_temp.age(m_plain, 21);
  update public.payment_records set created_at = created_at + interval '30 seconds' where id = m_plain;
  -- only these four are in play
  update public.payment_records set last_verified_at = now()
   where id not in (m_live, m_test, m_stamp, m_plain) and status = 'initiated';

  -- the mode filter holds on the writing path, and the test-mode attempt is not touched
  got := pg_temp.claim_ordered(20, 'live', false);
  if got is distinct from array[m_stamp, m_live, m_plain] then
    raise exception 'CASE 2B FAILED: the live claim in mode live returned % (expected stamped, then oldest first)', got;
  end if;
  if (select last_verified_at from public.payment_records where id = m_test)
       is distinct from (select created_at from public.payment_records where id = m_test) then
    raise exception 'CASE 2B FAILED: a live claim touched an attempt of the other mode';
  end if;

  -- the throttle holds on the writing path: 4 minutes ago is not due, 6 minutes ago is
  update public.payment_records set last_verified_at = now() - interval '4 minutes' where id in (m_live, m_plain);
  if cardinality(pg_temp.claim_ordered(20, 'live', false)) <> 0 then
    raise exception 'CASE 2B FAILED: a live claim returned an attempt looked at 4 minutes ago';
  end if;
  update public.payment_records set last_verified_at = now() - interval '6 minutes' where id in (m_live, m_plain);
  got := pg_temp.claim_ordered(20, 'live', false);
  if got is distinct from array[m_live, m_plain] then
    raise exception 'CASE 2B FAILED: attempts looked at 6 minutes ago were not due again (%)', got;
  end if;

  -- when more are due than the limit allows, the stamped attempt (a known capture) is taken
  -- first EVEN WHEN it is the younger: oldest-first alone would take the 90-minute one
  update public.payment_records set created_at = now() - interval '40 minutes' where id = m_stamp;
  update public.payment_records set created_at = now() - interval '90 minutes' where id = m_live;
  update public.payment_records set last_verified_at = now() - interval '2 hours' where id in (m_stamp, m_live, m_plain);
  got := pg_temp.claim_ordered(1, 'live', false);
  if got is distinct from array[m_stamp] then
    raise exception 'CASE 2B FAILED: with a limit of 1 the live claim took % instead of the stamped attempt', got;
  end if;

  raise notice 'CASE 2B ok: the live claim keeps the mode filter, the throttle and stamped-first when the limit bites';
end $$;

-- ---------------------------------------------------------------------------
-- CASE 3: THE CEILING. At most 20 per call whatever the caller asks, and a
--         non-positive limit is one, not zero and not an error.
-- ---------------------------------------------------------------------------
do $$
declare
  i int; a uuid;
begin
  for i in 1..22 loop
    a := pg_temp.mk('cap_' || i);
    perform pg_temp.age(a, 30 + i);
  end loop;
  update public.payment_records set last_verified_at = created_at where status = 'initiated';

  if cardinality(pg_temp.claim_ordered(100, 'live', true)) <> 20 then
    raise exception 'CASE 3 FAILED: p_limit 100 returned % rows', cardinality(pg_temp.claim_ordered(100, 'live', true));
  end if;
  if cardinality(pg_temp.claim_ordered(0, 'live', true)) <> 1 or cardinality(pg_temp.claim_ordered(-5, 'live', true)) <> 1 then
    raise exception 'CASE 3 FAILED: a non-positive limit must read as 1';
  end if;
  if cardinality(pg_temp.claim_ordered(null, 'live', true)) <> 20 then
    raise exception 'CASE 3 FAILED: a null limit must read as 20';
  end if;
  -- LAST, because a live claim touches what it takes and so removes it from later reads.
  if cardinality(pg_temp.claim_ordered(1000000, 'live', false)) <> 20 then
    raise exception 'CASE 3 FAILED: a huge live limit was not capped at 20';
  end if;

  raise notice 'CASE 3 ok: at most 20 per call; 0, negative and null limits are clamped';
end $$;

-- ---------------------------------------------------------------------------
-- CASE 4: WHO MAY CALL. Neither client role can claim or drive; service_role can.
--         Asserted as outcomes (the call is refused), not as the revoke statement.
-- ---------------------------------------------------------------------------
do $$
declare
  v_state text;
begin
  foreach v_state in array array['anon', 'authenticated'] loop
    begin
      execute format('set local role %I', v_state);
      perform * from public.claim_payment_reconcile_batch(1, null, true);
      reset role;
      raise exception 'CASE 4 FAILED: % could claim the reconcile batch', v_state;
    exception when insufficient_privilege then
      reset role;
    end;
    begin
      execute format('set local role %I', v_state);
      perform public.invoke_payment_reconcile_processor();
      reset role;
      raise exception 'CASE 4 FAILED: % could invoke the reconcile driver', v_state;
    exception when insufficient_privilege then
      reset role;
    end;
  end loop;

  set local role service_role;
  perform * from public.claim_payment_reconcile_batch(1, null, true);
  reset role;

  raise notice 'CASE 4 ok: anon and authenticated are refused on both functions; service_role may call the claim';
end $$;

-- ---------------------------------------------------------------------------
-- CASE 5: THE DRIVER sends only for an enabled MOYASAR row with a secret and a
--         project URL, sends the secret verbatim, and sends dry_run false.
-- ---------------------------------------------------------------------------
do $$
declare
  v_before bigint;
  v_id     bigint;
  v_req    record;
begin
  perform vault.create_secret('https://project.example.invalid', 'lazywait_sync_project_url');

  -- No reconcile secret yet: nothing is sent.
  update public.integration_settings
     set enabled = true, provider_name = 'moyasar', public_config = '{"mode":"live"}'::jsonb,
         secret_config = '{"refund_trigger_secret":"suite-refund-trigger"}'::jsonb
   where provider_type = 'payment';
  if not found then raise exception 'CASE 5 SETUP: no payment integration row'; end if;
  select count(*) into v_before from net.http_request_queue;
  if public.invoke_payment_reconcile_processor() is not null then
    raise exception 'CASE 5 FAILED: the driver sent without a reconcile secret (the refund secret must not open it)';
  end if;
  if (select count(*) from net.http_request_queue) <> v_before then
    raise exception 'CASE 5 FAILED: a request was queued without a reconcile secret';
  end if;

  -- A blank secret, a disabled row and another provider each send nothing.
  update public.integration_settings
     set secret_config = '{"reconcile_trigger_secret":"   "}'::jsonb where provider_type = 'payment';
  if public.invoke_payment_reconcile_processor() is not null then
    raise exception 'CASE 5 FAILED: a blank secret sent';
  end if;
  update public.integration_settings
     set enabled = false, secret_config = '{"reconcile_trigger_secret":"suite-reconcile-trigger"}'::jsonb
   where provider_type = 'payment';
  if public.invoke_payment_reconcile_processor() is not null then
    raise exception 'CASE 5 FAILED: a disabled row sent';
  end if;
  update public.integration_settings set enabled = true, provider_name = 'tap' where provider_type = 'payment';
  if public.invoke_payment_reconcile_processor() is not null then
    raise exception 'CASE 5 FAILED: a non-moyasar row sent';
  end if;
  if (select count(*) from net.http_request_queue) <> v_before then
    raise exception 'CASE 5 FAILED: a fail-closed branch queued a request';
  end if;

  -- The one path that sends.
  update public.integration_settings set provider_name = 'Moyasar' where provider_type = 'payment';
  v_id := public.invoke_payment_reconcile_processor();
  if v_id is null then raise exception 'CASE 5 FAILED: an enabled moyasar row with a secret did not send'; end if;
  select * into v_req from net.http_request_queue where id = v_id;
  if v_req.url is distinct from 'https://project.example.invalid/functions/v1/payment-reconcile' then
    raise exception 'CASE 5 FAILED: unexpected URL %', v_req.url;
  end if;
  if v_req.headers ->> 'x-reconcile-secret' is distinct from 'suite-reconcile-trigger' then
    raise exception 'CASE 5 FAILED: the secret was not sent verbatim';
  end if;
  if v_req.body is distinct from '{"limit": 20, "dry_run": false}'::jsonb then
    raise exception 'CASE 5 FAILED: unexpected body %', v_req.body;
  end if;

  -- No project URL: nothing is sent.
  delete from vault.secrets where name = 'lazywait_sync_project_url';
  select count(*) into v_before from net.http_request_queue;
  if public.invoke_payment_reconcile_processor() is not null then
    raise exception 'CASE 5 FAILED: the driver sent without a project URL';
  end if;

  raise notice 'CASE 5 ok: the driver sends only for an enabled moyasar row with its own secret and a project URL, with dry_run false';
end $$;

-- ---------------------------------------------------------------------------
-- CASE 6: THE SCHEDULE exists once, on its cadence, with the bare function call,
--         and is INACTIVE until the owner turns it on.
-- ---------------------------------------------------------------------------
do $$
declare
  v_job record;
begin
  select * into v_job from cron.job where jobname = 'payment-reconcile-sweep';
  if not found then raise exception 'CASE 6 FAILED: the job does not exist'; end if;
  if v_job.active is distinct from false then
    raise exception 'CASE 6 FAILED: the job is active; turning it on is the owner''s step';
  end if;
  if v_job.schedule is distinct from '*/5 * * * *' then
    raise exception 'CASE 6 FAILED: schedule %', v_job.schedule;
  end if;
  if btrim(v_job.command) is distinct from 'select public.invoke_payment_reconcile_processor();' then
    raise exception 'CASE 6 FAILED: command % (it must be the bare call, so no secret enters cron.job)', v_job.command;
  end if;
  if (select count(*) from cron.job where jobname = 'payment-reconcile-sweep') <> 1 then
    raise exception 'CASE 6 FAILED: more than one job';
  end if;
  raise notice 'CASE 6 ok: one job, every 5 minutes, the bare call, inactive';
end $$;

rollback;
