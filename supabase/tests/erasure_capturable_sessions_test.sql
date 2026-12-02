-- ============================================================================
-- Account erasure waits for a checkout session whose payment can still be
-- captured (migration 20261206120000, audit F-DBM-04-003).
--
--   CASE 1  no sessions -> 0.
--   CASE 2  an open pending_payment session -> 1.
--   CASE 3  the same session EXPIRED with a live payment attempt -> 1 (the
--           case the finding is about: it used to count 0).
--   CASE 4  an expired session with no attempt -> 0.
--   CASE 5  an expired session whose attempt closed more than 24 h ago -> 0.
--   CASE 6  a pending_payment session past its window still counts (the count
--           can only block more than before, never less).
--   CASE 7  another customer's sessions are not counted.
--   CASE 8  not client-callable.
--
-- Sessions are opened through the real begin_checkout_session and
-- begin_session_attempt, as catalog_delete_open_checkout_guard_test.sql does.
-- Everything is rolled back.
-- ============================================================================
begin;

update public.app_settings set online_payment_enabled = true where id = true;

create or replace function pg_temp.mk() returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid();
begin
  insert into auth.users (id, email) values (v, 'erase-' || v || '@example.com');
  insert into public.profiles (id, full_name, role) values (v, 'Erasure Test', 'customer')
  on conflict (id) do nothing;
  return v;
end $$;

create or replace function pg_temp.open_checkout(p_cust uuid, p_with_attempt boolean) returns uuid
language plpgsql as $$
declare v_sess uuid;
begin
  perform set_config('test.auth_uid', p_cust::text, true);
  perform set_config('test.is_admin', '', true);
  perform set_config('test.is_staff', '', true);
  set local role authenticated;
  select (r).id into v_sess from (select public.begin_checkout_session(
      'b0000000-0000-0000-0000-000000000001', 'pickup',
      '[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":1}]'::jsonb,
      null, null, null, 0, gen_random_uuid()) r) s;
  reset role;
  perform set_config('test.auth_uid', '', true);
  if v_sess is null then raise exception 'FIXTURE: begin_checkout_session returned no session'; end if;
  if p_with_attempt then
    set local role service_role;
    perform public.begin_session_attempt(v_sess, 'moyasar', 'live', 30);
    reset role;
  end if;
  return v_sess;
end $$;

do $$
declare
  c1 uuid := pg_temp.mk();
  c2 uuid := pg_temp.mk();
  c3 uuid := pg_temp.mk();
  c4 uuid := pg_temp.mk();
  c5 uuid := pg_temp.mk();
  s uuid;
  n int;
begin
  -- CASE 1
  n := public.account_capturable_checkout_sessions(c1);
  if n <> 0 then raise exception 'CASE 1 FAILED: % for a customer with no sessions', n; end if;

  -- CASE 2 and 3: open, then expired with a live attempt
  s := pg_temp.open_checkout(c2, true);
  n := public.account_capturable_checkout_sessions(c2);
  if n <> 1 then raise exception 'CASE 2 FAILED: open session counted %', n; end if;
  update public.checkout_sessions set status = 'expired', expires_at = now() - interval '1 minute' where id = s;
  n := public.account_capturable_checkout_sessions(c2);
  if n <> 1 then raise exception 'CASE 3 FAILED: expired session with a live attempt counted %', n; end if;

  -- CASE 4: expired, no attempt
  s := pg_temp.open_checkout(c3, false);
  update public.checkout_sessions set status = 'expired', expires_at = now() - interval '1 minute' where id = s;
  n := public.account_capturable_checkout_sessions(c3);
  if n <> 0 then raise exception 'CASE 4 FAILED: expired session with no attempt counted %', n; end if;

  -- CASE 5: expired, attempt closed more than 24 h ago
  s := pg_temp.open_checkout(c4, true);
  update public.checkout_sessions set status = 'expired', expires_at = now() - interval '26 hours' where id = s;
  update public.payment_records set expires_at = now() - interval '25 hours' where checkout_session_id = s;
  n := public.account_capturable_checkout_sessions(c4);
  if n <> 0 then raise exception 'CASE 5 FAILED: a long-closed attempt counted %', n; end if;

  -- CASE 6: pending_payment past its window, no attempt, still counted
  s := pg_temp.open_checkout(c5, false);
  update public.checkout_sessions set expires_at = now() - interval '1 hour' where id = s;
  n := public.account_capturable_checkout_sessions(c5);
  if n <> 1 then raise exception 'CASE 6 FAILED: a past-window pending_payment session counted %', n; end if;

  -- CASE 7: isolation. c2 has one, c3 none; each counts only its own.
  if public.account_capturable_checkout_sessions(c3) <> 0
     or public.account_capturable_checkout_sessions(c2) <> 1 then
    raise exception 'CASE 7 FAILED: sessions counted across customers';
  end if;

  -- CASE 8
  if has_function_privilege('anon', 'public.account_capturable_checkout_sessions(uuid)', 'execute')
     or has_function_privilege('authenticated', 'public.account_capturable_checkout_sessions(uuid)', 'execute') then
    raise exception 'CASE 8 FAILED: client-callable';
  end if;

  raise notice 'erasure_capturable_sessions_test: all 8 cases passed';
end $$;

rollback;
