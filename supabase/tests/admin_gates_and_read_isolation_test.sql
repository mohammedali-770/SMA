-- ============================================================================
-- Admin gates, cross-customer reads and the AAL2 half of every staff gate
-- (audit 2026-11-29, item 16).
--
-- WHY THIS EXISTS. The audit's mutation runs changed one gate at a time and
-- re-ran every suite. These all SURVIVED — no suite noticed:
--
--   * admin checks removed, inverted or widened to accountants in
--     adjust_loyalty_points, upsert_integration_settings,
--     list_integration_settings, set_payment_settings, list_failed_order_refunds
--     and import_lazywait_catalog (F-DYN-mutC-002..004, F-DYN-mutD-001..003,
--     -007, -010); the call-centre gates of set_branch_delivery_pause and
--     resolve_branch_delivery_request widened (F-DYN-mutD-005, -006);
--   * the null-caller guard of register_push_device and the owner scoping of
--     deactivate_push_device removed (F-DYN-mutD-008, -009);
--   * caller_can_read_order made true, or its ownership test widened, so any
--     customer reads every other customer's order lines (F-DYN-mutC-006..008,
--     -011, -012);
--   * the staff-read policies on addresses, order_refunds and payment_records
--     made true, so every customer reads every customer's addresses, refunds
--     and payments (F-DYN-mutC-014..016);
--   * the USING clauses of orders_admin_update, profiles_update_own_or_admin
--     and app_settings_admin_update widened (F-DYN-mutC-009, -010, -013, -017);
--   * legal_documents and homepage_banners writes opened to every signed-in
--     user, and six closed tables never read as a client role (F-X12-005);
--   * thirty-three functions named by no suite, the highest-weight of which
--     are covered here (F-X12-006).
--
-- And one gap no mutant could reach: the harness answered jwt_has_aal2() with a
-- constant true, so the AAL2 half of is_admin() and is_staff() was untestable.
-- The harness now reads test.aal2, and every gate below is also called by an
-- administrator or accountant WITHOUT the second factor, who must be refused.
--
-- NOT COVERED, AND WHY: admin_set_user_role's first is_admin() check (M122,
-- M124) is a fast reject before an advisory lock; the second check behind the
-- lock refuses the same callers, so the only observable difference is lock
-- contention. It is recorded as an accepted equivalent mutant (F-DYN-mutD-004).
--
-- Callers are impersonated the way PostgREST does it — JWT claims plus the
-- authenticated (or anon) role — with the harness's test.* role overrides
-- cleared, so current_app_role() reads each caller's real profile.
-- ============================================================================
\set ON_ERROR_STOP on
begin;

create temporary table t_actor (k text primary key, uid uuid not null);
create temporary table t_fix (k text primary key, id uuid not null);
create temporary table t_check (n serial, label text, got text, want text);

-- ---------------------------------------------------------------------------
-- Impersonation
-- ---------------------------------------------------------------------------
create or replace function pg_temp.become(p_k text, p_aal2 boolean) returns void
language plpgsql as $$
declare v_uid uuid := (select uid from t_actor where k = p_k);
begin
  perform set_config('test.auth_uid', '', true);
  perform set_config('test.is_staff', '', true);
  perform set_config('test.is_admin', '', true);
  perform set_config('test.aal2', p_aal2::text, true);
  if p_k = 'anon' then
    perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
    perform set_config('request.jwt.claim.sub', '', true);
    discard plans;
    set local role anon;
  else
    perform set_config('request.jwt.claims',
      json_build_object('sub', v_uid, 'role', 'authenticated',
                        'aal', case when p_aal2 then 'aal2' else 'aal1' end)::text, true);
    perform set_config('request.jwt.claim.sub', v_uid::text, true);
    discard plans;
    set local role authenticated;
  end if;
end $$;

create or replace function pg_temp.unbecome() returns void
language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('test.aal2', '', true);
end $$;

-- Run p_sql as a caller. Answers 'ok:<rows affected>' or the SQLSTATE.
create or replace function pg_temp.run_as(p_k text, p_aal2 boolean, p_sql text) returns text
language plpgsql as $$
declare v_n bigint; v_out text;
begin
  perform pg_temp.become(p_k, p_aal2);
  begin
    execute p_sql;
    get diagnostics v_n = row_count;
    v_out := 'ok:' || v_n;
  exception when others then
    v_out := sqlstate;
  end;
  perform pg_temp.unbecome();
  return v_out;
end $$;

-- A scalar query as a caller. Answers its value as text, or the SQLSTATE.
create or replace function pg_temp.value_as(p_k text, p_aal2 boolean, p_sql text) returns text
language plpgsql as $$
declare v text;
begin
  perform pg_temp.become(p_k, p_aal2);
  begin
    execute p_sql into v;
  exception when others then
    v := sqlstate;
  end;
  perform pg_temp.unbecome();
  return v;
end $$;

create or replace function pg_temp.check(p_label text, p_got text, p_want text) returns void
language sql as $$
  insert into t_check (label, got, want) values (p_label, p_got, p_want);
$$;

create or replace function pg_temp.fix(p_k text) returns uuid
language sql stable as $$ select id from t_fix where k = p_k $$;
create or replace function pg_temp.actor(p_k text) returns uuid
language sql stable as $$ select uid from t_actor where k = p_k $$;

-- ---------------------------------------------------------------------------
-- Fixtures: one of each role, two customers each with an order, an order line,
-- a modifier, an address, a refund and a payment record.
-- ---------------------------------------------------------------------------
do $$
declare
  v_branch uuid := (select id from public.branches order by created_at, id limit 1);
  v_item uuid;
begin
  insert into t_actor (k, uid) values
    ('admin', gen_random_uuid()), ('accountant', gen_random_uuid()),
    ('cust_a', gen_random_uuid()), ('cust_b', gen_random_uuid()),
    ('operator', gen_random_uuid()), ('call_center', gen_random_uuid());
  insert into auth.users (id, email, email_confirmed_at)
    select uid, k || '-gates@example.test', now() from t_actor;
  update public.profiles set role = 'admin'        where id = pg_temp.actor('admin');
  update public.profiles set role = 'accountant'   where id = pg_temp.actor('accountant');
  update public.profiles set role = 'branch_staff' where id = pg_temp.actor('operator');
  update public.profiles set role = 'call_center'  where id = pg_temp.actor('call_center');
  update public.profiles set loyalty_points = 100  where id = pg_temp.actor('cust_b');
  insert into public.staff_branch_assignments (user_id, branch_id)
    values (pg_temp.actor('operator'), v_branch);
  insert into t_fix values ('branch', v_branch);

  insert into public.orders (id, order_number, branch_id, order_type, subtotal, total, customer_id)
  values (gen_random_uuid(), 'T16-GATES-A', v_branch, 'pickup', 10, 10, pg_temp.actor('cust_a'))
  returning id into v_item;
  insert into t_fix values ('order_a', v_item);
  insert into public.orders (id, order_number, branch_id, order_type, subtotal, total, customer_id)
  values (gen_random_uuid(), 'T16-GATES-B', v_branch, 'pickup', 10, 10, pg_temp.actor('cust_b'))
  returning id into v_item;
  insert into t_fix values ('order_b', v_item);

  insert into public.order_items (order_id, name_en, name_ar, unit_price, quantity, line_total)
  values (pg_temp.fix('order_a'), 'Line A', 'سطر أ', 10, 1, 10) returning id into v_item;
  insert into t_fix values ('item_a', v_item);
  insert into public.order_item_modifiers (order_item_id, name_en, name_ar)
  values (v_item, 'Mod A', 'إضافة أ');
  insert into public.order_items (order_id, name_en, name_ar, unit_price, quantity, line_total)
  values (pg_temp.fix('order_b'), 'Line B', 'سطر ب', 10, 1, 10) returning id into v_item;
  insert into t_fix values ('item_b', v_item);
  insert into public.order_item_modifiers (order_item_id, name_en, name_ar)
  values (v_item, 'Mod B', 'إضافة ب');

  insert into public.addresses (customer_id, description) values (pg_temp.actor('cust_a'), 'near the test landmark A');
  insert into public.addresses (customer_id, description) values (pg_temp.actor('cust_b'), 'near the test landmark B');

  -- Customer A's own order is refunded and paid: a customer must still see
  -- neither row, because both tables are staff-read only.
  insert into public.order_refunds (order_id, provider, idempotency_key, amount)
  values (pg_temp.fix('order_a'), 'moyasar', 't16-gates-refund-a', 5);
  insert into public.payment_records (order_id, provider, amount)
  values (pg_temp.fix('order_a'), 'moyasar', 10);
end $$;

-- ---------------------------------------------------------------------------
-- 1. adjust_loyalty_points — admin at AAL2 only (F-DYN-mutC-002..004)
-- ---------------------------------------------------------------------------
select pg_temp.check('adjust_loyalty_points: customer refused',
  pg_temp.run_as('cust_a', true, format('select public.adjust_loyalty_points(%L, 50)', pg_temp.actor('cust_b'))), '42501');
select pg_temp.check('adjust_loyalty_points: accountant refused',
  pg_temp.run_as('accountant', true, format('select public.adjust_loyalty_points(%L, 50)', pg_temp.actor('cust_b'))), '42501');
select pg_temp.check('adjust_loyalty_points: admin without the second factor refused',
  pg_temp.run_as('admin', false, format('select public.adjust_loyalty_points(%L, 50)', pg_temp.actor('cust_b'))), '42501');
select pg_temp.check('adjust_loyalty_points: refusals left the balance alone',
  (select loyalty_points::text from public.profiles where id = pg_temp.actor('cust_b')), '100');
select pg_temp.check('adjust_loyalty_points: admin at AAL2 may adjust',
  pg_temp.run_as('admin', true, format('select public.adjust_loyalty_points(%L, 50)', pg_temp.actor('cust_b'))), 'ok:1');
select pg_temp.check('adjust_loyalty_points: +50 on 100 is 150',
  (select loyalty_points::text from public.profiles where id = pg_temp.actor('cust_b')), '150');
-- Each effect is read in a statement of its own: a read in the same statement
-- as the call uses that statement's snapshot and would see the old value.
select pg_temp.check('adjust_loyalty_points: -30 is accepted',
  pg_temp.run_as('admin', true, format('select public.adjust_loyalty_points(%L, -30)', pg_temp.actor('cust_b'))), 'ok:1');
select pg_temp.check('adjust_loyalty_points: 150 - 30 is 120',
  (select loyalty_points::text from public.profiles where id = pg_temp.actor('cust_b')), '120');
select pg_temp.check('adjust_loyalty_points: -1000 is accepted',
  pg_temp.run_as('admin', true, format('select public.adjust_loyalty_points(%L, -1000)', pg_temp.actor('cust_b'))), 'ok:1');
select pg_temp.check('adjust_loyalty_points: clamps at zero',
  (select loyalty_points::text from public.profiles where id = pg_temp.actor('cust_b')), '0');
select pg_temp.check('adjust_loyalty_points: ledger rows (points:balance_after), oldest first',
  (select string_agg(points || ':' || balance_after, ',' order by created_at, points desc)
     from public.loyalty_transactions
    where profile_id = pg_temp.actor('cust_b') and type = 'adjustment'), '50:150,-30:120,-120:0');

-- ---------------------------------------------------------------------------
-- 2. Integration settings — admin at AAL2 only (F-DYN-mutC-018, F-DYN-mutD-001, -002)
-- ---------------------------------------------------------------------------
create temporary table t_integ as
  select provider_type, provider_name, enabled, public_config, secret_config, updated_at
    from public.integration_settings;
select pg_temp.check('upsert_integration_settings: customer refused',
  pg_temp.run_as('cust_a', true, $q$select * from public.upsert_integration_settings('email', 't16', true, '{}', '{"api_key":"x"}')$q$), '42501');
select pg_temp.check('upsert_integration_settings: accountant refused',
  pg_temp.run_as('accountant', true, $q$select * from public.upsert_integration_settings('email', 't16', true, '{}', '{"api_key":"x"}')$q$), '42501');
select pg_temp.check('upsert_integration_settings: admin without the second factor refused',
  pg_temp.run_as('admin', false, $q$select * from public.upsert_integration_settings('email', 't16', true, '{}', '{"api_key":"x"}')$q$), '42501');
select pg_temp.check('upsert_integration_settings: refusals changed no row',
  (select count(*)::text from (
     select provider_type, provider_name, enabled, public_config, secret_config, updated_at from public.integration_settings
     except select * from t_integ) d), '0');
select pg_temp.check('upsert_integration_settings: admin at AAL2 may write, and the secret is held',
  pg_temp.value_as('admin', true, $q$select provider_name || ':' || has_secret from public.upsert_integration_settings('email', 't16', false, '{}', '{"api_key":"x"}')$q$), 't16:true');
select pg_temp.check('list_integration_settings: customer refused',
  pg_temp.run_as('cust_a', true, 'select * from public.list_integration_settings()'), '42501');
select pg_temp.check('list_integration_settings: admin without the second factor refused',
  pg_temp.run_as('admin', false, 'select * from public.list_integration_settings()'), '42501');
select pg_temp.check('list_integration_settings: admin at AAL2 sees the row, never the secret',
  pg_temp.value_as('admin', true, $q$select provider_name || ':' || has_secret from public.list_integration_settings() where provider_type = 'email'$q$), 't16:true');

-- ---------------------------------------------------------------------------
-- 3. set_payment_settings — admin at AAL2 only (F-DYN-mutD-003)
-- ---------------------------------------------------------------------------
create temporary table t_pay as
  select online_payment_enabled, cash_payment_enabled, default_payment_method, payment_outage_mode_enabled
    from public.app_settings where id = true;
select pg_temp.check('set_payment_settings: customer refused',
  pg_temp.run_as('cust_a', true, $q$select public.set_payment_settings(false, true, 'cash', true)$q$), '42501');
select pg_temp.check('set_payment_settings: accountant refused',
  pg_temp.run_as('accountant', true, $q$select public.set_payment_settings(false, true, 'cash', true)$q$), '42501');
select pg_temp.check('set_payment_settings: admin without the second factor refused',
  pg_temp.run_as('admin', false, $q$select public.set_payment_settings(false, true, 'cash', true)$q$), '42501');
select pg_temp.check('set_payment_settings: refusals changed nothing',
  (select count(*)::text from (
     select online_payment_enabled, cash_payment_enabled, default_payment_method, payment_outage_mode_enabled
       from public.app_settings where id = true
     except select * from t_pay) d), '0');
select pg_temp.check('set_payment_settings: admin at AAL2 may change the switches',
  pg_temp.run_as('admin', true, $q$select public.set_payment_settings(false, true, 'cash', true)$q$), 'ok:1');
select pg_temp.check('set_payment_settings: and the switches changed',
  (select default_payment_method || ':' || payment_outage_mode_enabled from public.app_settings where id = true),
  'cash:true');

-- ---------------------------------------------------------------------------
-- 4. Branch delivery — admin or call centre only (F-DYN-mutD-005, -006)
-- ---------------------------------------------------------------------------
select pg_temp.check('set_branch_delivery_pause: accountant refused',
  pg_temp.run_as('accountant', true, format($q$select public.set_branch_delivery_pause(%L, 30, 'other')$q$, pg_temp.fix('branch'))), '42501');
select pg_temp.check('set_branch_delivery_pause: the branch operator refused',
  pg_temp.run_as('operator', true, format($q$select public.set_branch_delivery_pause(%L, 30, 'other')$q$, pg_temp.fix('branch'))), '42501');
select pg_temp.check('set_branch_delivery_pause: customer refused',
  pg_temp.run_as('cust_a', true, format($q$select public.set_branch_delivery_pause(%L, 30, 'other')$q$, pg_temp.fix('branch'))), '42501');
select pg_temp.check('set_branch_delivery_pause: admin without the second factor refused',
  pg_temp.run_as('admin', false, format($q$select public.set_branch_delivery_pause(%L, 30, 'other')$q$, pg_temp.fix('branch'))), '42501');
select pg_temp.check('resolve_branch_delivery_request: the branch operator refused',
  pg_temp.run_as('operator', true, format('select public.resolve_branch_delivery_request(%L, true)', gen_random_uuid())), '42501');
select pg_temp.check('resolve_branch_delivery_request: customer refused',
  pg_temp.run_as('cust_a', true, format('select public.resolve_branch_delivery_request(%L, true)', gen_random_uuid())), '42501');
-- the call centre passes the gate and reaches the lookup, so the gate is not
-- simply closed to everybody
select pg_temp.check('resolve_branch_delivery_request: the call centre passes the gate',
  pg_temp.run_as('call_center', true, format('select public.resolve_branch_delivery_request(%L, true)', gen_random_uuid())), 'P0002');

-- ---------------------------------------------------------------------------
-- 5. Refund failures, coupon usage, catalogue import — admin at AAL2 only
--    (F-DYN-mutD-007, -010, F-X12-006)
-- ---------------------------------------------------------------------------
select pg_temp.check('list_failed_order_refunds: customer refused',
  pg_temp.run_as('cust_a', true, 'select public.list_failed_order_refunds()'), '42501');
select pg_temp.check('list_failed_order_refunds: accountant refused',
  pg_temp.run_as('accountant', true, 'select public.list_failed_order_refunds()'), '42501');
select pg_temp.check('list_failed_order_refunds: admin without the second factor refused',
  pg_temp.run_as('admin', false, 'select public.list_failed_order_refunds()'), '42501');
select pg_temp.check('list_failed_order_refunds: admin at AAL2 gets the list',
  pg_temp.run_as('admin', true, 'select public.list_failed_order_refunds()'), 'ok:1');
select pg_temp.check('admin_coupon_usage_counts: customer refused',
  pg_temp.run_as('cust_a', true, 'select public.admin_coupon_usage_counts()'), '42501');
select pg_temp.check('admin_coupon_usage_counts: accountant refused',
  pg_temp.run_as('accountant', true, 'select public.admin_coupon_usage_counts()'), '42501');
select pg_temp.check('admin_coupon_usage_counts: admin at AAL2 may read',
  pg_temp.run_as('admin', true, 'select public.admin_coupon_usage_counts()'), 'ok:1');
select pg_temp.check('import_lazywait_catalog: customer refused',
  pg_temp.run_as('cust_a', true, 'select public.import_lazywait_catalog()'), '42501');
select pg_temp.check('import_lazywait_catalog: accountant refused',
  pg_temp.run_as('accountant', true, 'select public.import_lazywait_catalog()'), '42501');
select pg_temp.check('import_lazywait_catalog: admin without the second factor refused',
  pg_temp.run_as('admin', false, 'select public.import_lazywait_catalog()'), '42501');
-- Server-only functions: no client role may call them at all.
select pg_temp.check('server-only functions: no EXECUTE for anon or authenticated',
  (select string_agg(p.proname, ',' order by p.proname)
     from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('otp_get_active_challenge', 'otp_increment_attempt', 'otp_consume',
                        'expire_stale_order_refund_claims')
      and (has_function_privilege('anon', p.oid, 'execute')
           or has_function_privilege('authenticated', p.oid, 'execute'))), null);
select pg_temp.check('server-only functions: all four still exist',
  (select count(distinct proname)::text from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname in ('otp_get_active_challenge', 'otp_increment_attempt', 'otp_consume',
                      'expire_stale_order_refund_claims')), '4');

-- ---------------------------------------------------------------------------
-- 6. Push devices — a caller, and only that caller's row (F-DYN-mutD-008, -009)
-- ---------------------------------------------------------------------------
create or replace function pg_temp.no_caller_register() returns text
language plpgsql as $$
begin
  perform pg_temp.unbecome();
  perform set_config('test.auth_uid', '', true);
  begin
    perform public.register_push_device('ExponentPushToken[t16gatesNoCaller]', 'ios', 'en', true, false);
    return 'ok';
  exception when others then
    return sqlstate || ':' || sqlerrm;
  end;
end $$;
select pg_temp.check('register_push_device: no caller is refused by the function itself',
  pg_temp.no_caller_register(), 'P0001:not authenticated');
select pg_temp.check('register_push_device: customer A registers a device',
  pg_temp.run_as('cust_a', true, $q$select public.register_push_device('ExponentPushToken[t16gatesA]', 'ios', 'en', true, false)$q$), 'ok:1');
select pg_temp.check('deactivate_push_device: customer B''s call returns without error',
  pg_temp.run_as('cust_b', true, $q$select public.deactivate_push_device('ExponentPushToken[t16gatesA]')$q$), 'ok:1');
select pg_temp.check('deactivate_push_device: and A''s device is still on',
  (select is_active::text from public.push_devices where expo_push_token = 'ExponentPushToken[t16gatesA]'), 'true');
select pg_temp.check('deactivate_push_device: A''s own call',
  pg_temp.run_as('cust_a', true, $q$select public.deactivate_push_device('ExponentPushToken[t16gatesA]')$q$), 'ok:1');
select pg_temp.check('deactivate_push_device: switches it off',
  (select is_active::text from public.push_devices where expo_push_token = 'ExponentPushToken[t16gatesA]'), 'false');

-- ---------------------------------------------------------------------------
-- 7. Order lines — the owner, or staff at AAL2 (F-DYN-mutC-006..008, -011, -012)
-- ---------------------------------------------------------------------------
select pg_temp.check('caller_can_read_order: own order',
  pg_temp.value_as('cust_a', true, format('select public.caller_can_read_order(%L)::text', pg_temp.fix('order_a'))), 'true');
select pg_temp.check('caller_can_read_order: another customer''s order',
  pg_temp.value_as('cust_a', true, format('select public.caller_can_read_order(%L)::text', pg_temp.fix('order_b'))), 'false');
select pg_temp.check('caller_can_read_order: accountant at AAL2',
  pg_temp.value_as('accountant', true, format('select public.caller_can_read_order(%L)::text', pg_temp.fix('order_b'))), 'true');
select pg_temp.check('caller_can_read_order: accountant without the second factor',
  pg_temp.value_as('accountant', false, format('select public.caller_can_read_order(%L)::text', pg_temp.fix('order_b'))), 'false');
select pg_temp.check('order_items: the owner sees their own line',
  pg_temp.value_as('cust_a', true, format('select count(*)::text from public.order_items where order_id = %L', pg_temp.fix('order_a'))), '1');
select pg_temp.check('order_items: not another customer''s',
  pg_temp.value_as('cust_a', true, format('select count(*)::text from public.order_items where order_id = %L', pg_temp.fix('order_b'))), '0');
select pg_temp.check('order_item_modifiers: the owner sees their own',
  pg_temp.value_as('cust_a', true, format('select count(*)::text from public.order_item_modifiers where order_item_id = %L', pg_temp.fix('item_a'))), '1');
select pg_temp.check('order_item_modifiers: not another customer''s',
  pg_temp.value_as('cust_a', true, format('select count(*)::text from public.order_item_modifiers where order_item_id = %L', pg_temp.fix('item_b'))), '0');
select pg_temp.check('order_items: accountant at AAL2 sees every line',
  pg_temp.value_as('accountant', true, format('select count(*)::text from public.order_items where order_id in (%L, %L)', pg_temp.fix('order_a'), pg_temp.fix('order_b'))), '2');

-- ---------------------------------------------------------------------------
-- 8. Personal and payment data — staff at AAL2 only (F-DYN-mutC-014..016)
-- ---------------------------------------------------------------------------
select pg_temp.check('addresses: a customer sees only their own',
  pg_temp.value_as('cust_a', true, format('select count(*)::text from public.addresses where customer_id in (%L, %L)', pg_temp.actor('cust_a'), pg_temp.actor('cust_b'))), '1');
select pg_temp.check('addresses: accountant at AAL2 sees both',
  pg_temp.value_as('accountant', true, format('select count(*)::text from public.addresses where customer_id in (%L, %L)', pg_temp.actor('cust_a'), pg_temp.actor('cust_b'))), '2');
select pg_temp.check('addresses: accountant without the second factor sees neither',
  pg_temp.value_as('accountant', false, format('select count(*)::text from public.addresses where customer_id in (%L, %L)', pg_temp.actor('cust_a'), pg_temp.actor('cust_b'))), '0');
select pg_temp.check('order_refunds: a customer sees none, not even their own',
  pg_temp.value_as('cust_a', true, format('select count(*)::text from public.order_refunds where order_id = %L', pg_temp.fix('order_a'))), '0');
select pg_temp.check('order_refunds: accountant at AAL2 sees it',
  pg_temp.value_as('accountant', true, format('select count(*)::text from public.order_refunds where order_id = %L', pg_temp.fix('order_a'))), '1');
select pg_temp.check('payment_records: a customer sees none, not even their own',
  pg_temp.value_as('cust_a', true, format('select count(*)::text from public.payment_records where order_id = %L', pg_temp.fix('order_a'))), '0');
select pg_temp.check('payment_records: accountant at AAL2 sees it',
  pg_temp.value_as('accountant', true, format('select count(*)::text from public.payment_records where order_id = %L', pg_temp.fix('order_a'))), '1');
select pg_temp.check('payment_records: accountant without the second factor sees none',
  pg_temp.value_as('accountant', false, format('select count(*)::text from public.payment_records where order_id = %L', pg_temp.fix('order_a'))), '0');

-- ---------------------------------------------------------------------------
-- 9. Admin-only updates: a non-admin touches no row, and gets no error
--    (F-DYN-mutC-009, -010, -013, -017). With USING widened, WITH CHECK
--    still refuses the write but raises instead of matching nothing, so
--    'ok:0' is exactly what pins the USING clause where a client may update.
--    orders is different: client roles hold no UPDATE privilege on it at all
--    (orders change only through definer RPCs), so every client UPDATE fails
--    on the privilege before the policy is read, and the policy is pinned by
--    its text instead, as the audit suggested.
-- ---------------------------------------------------------------------------
select pg_temp.check('orders: no client role holds UPDATE on any column',
  (select string_agg(grantee || '.' || column_name, ',')
     from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'orders' and privilege_type = 'UPDATE'
      and grantee in ('anon', 'authenticated', 'PUBLIC')), null);
select pg_temp.check('orders: so a customer update is refused',
  pg_temp.run_as('cust_a', true, format('update public.orders set total = total where id = %L', pg_temp.fix('order_b'))), '42501');
select pg_temp.check('admin update policies: exact text (USING / WITH CHECK)',
  (select string_agg(tablename || '.' || policyname || '=' || coalesce(qual, '-') || '/' || coalesce(with_check, '-'), ' | ' order by tablename)
     from pg_policies
    where schemaname = 'public'
      and policyname in ('orders_admin_update', 'profiles_update_own_or_admin', 'app_settings_admin_update')),
  'app_settings.app_settings_admin_update=is_admin()/is_admin()'
  || ' | orders.orders_admin_update=is_admin()/is_admin()'
  || ' | profiles.profiles_update_own_or_admin=((id = ( SELECT auth.uid() AS uid)) OR is_admin())/((id = ( SELECT auth.uid() AS uid)) OR is_admin())');
select pg_temp.check('profiles: a customer updates no other profile',
  pg_temp.run_as('cust_a', true, format($q$update public.profiles set full_name = 'x' where id = %L$q$, pg_temp.actor('cust_b'))), 'ok:0');
select pg_temp.check('profiles: but may update their own',
  pg_temp.run_as('cust_a', true, format($q$update public.profiles set full_name = 'A' where id = %L$q$, pg_temp.actor('cust_a'))), 'ok:1');
select pg_temp.check('app_settings: a customer updates nothing',
  pg_temp.run_as('cust_a', true, 'update public.app_settings set cash_payment_enabled = cash_payment_enabled'), 'ok:0');
select pg_temp.check('app_settings: an accountant updates nothing',
  pg_temp.run_as('accountant', true, 'update public.app_settings set cash_payment_enabled = cash_payment_enabled'), 'ok:0');

-- ---------------------------------------------------------------------------
-- 10. Published content: only an admin writes legal documents and banners
--     (F-X12-005). Inserts are refused outright; updates and deletes match
--     nothing for a non-admin.
-- ---------------------------------------------------------------------------
insert into public.legal_documents (document_type, title_ar, title_en, content_ar, content_en)
values ('t16_gates', 'ع', 'T', 'ع', 'T');
insert into public.homepage_banners (image_url) values ('https://example.test/t16.png');
select pg_temp.check('legal_documents: a customer may not insert',
  pg_temp.run_as('cust_a', true, $q$insert into public.legal_documents (document_type, title_ar, title_en, content_ar, content_en) values ('t16_x', 'ع', 'T', 'ع', 'T')$q$), '42501');
select pg_temp.check('legal_documents: anon may not insert',
  pg_temp.run_as('anon', false, $q$insert into public.legal_documents (document_type, title_ar, title_en, content_ar, content_en) values ('t16_x', 'ع', 'T', 'ع', 'T')$q$), '42501');
select pg_temp.check('legal_documents: an accountant may not insert',
  pg_temp.run_as('accountant', true, $q$insert into public.legal_documents (document_type, title_ar, title_en, content_ar, content_en) values ('t16_x', 'ع', 'T', 'ع', 'T')$q$), '42501');
select pg_temp.check('legal_documents: a customer updates nothing',
  pg_temp.run_as('cust_a', true, $q$update public.legal_documents set title_en = 'x' where document_type = 't16_gates'$q$), 'ok:0');
select pg_temp.check('legal_documents: a customer deletes nothing',
  pg_temp.run_as('cust_a', true, $q$delete from public.legal_documents where document_type = 't16_gates'$q$), 'ok:0');
select pg_temp.check('legal_documents: an admin at AAL2 may update',
  pg_temp.run_as('admin', true, $q$update public.legal_documents set title_en = 'T2' where document_type = 't16_gates'$q$), 'ok:1');
select pg_temp.check('homepage_banners: a customer may not insert',
  pg_temp.run_as('cust_a', true, $q$insert into public.homepage_banners (image_url) values ('https://example.test/x.png')$q$), '42501');
select pg_temp.check('homepage_banners: anon may not insert',
  pg_temp.run_as('anon', false, $q$insert into public.homepage_banners (image_url) values ('https://example.test/x.png')$q$), '42501');
select pg_temp.check('homepage_banners: a customer deletes nothing',
  pg_temp.run_as('cust_a', true, $q$delete from public.homepage_banners where image_url = 'https://example.test/t16.png'$q$), 'ok:0');
select pg_temp.check('homepage_banners: an admin at AAL2 may delete',
  pg_temp.run_as('admin', true, $q$delete from public.homepage_banners where image_url = 'https://example.test/t16.png'$q$), 'ok:1');

-- ---------------------------------------------------------------------------
-- 11. Six closed tables no suite read as a client role (F-X12-005). Their
--     shapes differ, so the write half is behavioural (an empty insert is
--     refused by RLS or privilege before any column constraint is checked)
--     and the read half is structural: RLS on, and every policy open to a
--     client role is a staff read.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
  r text;
begin
  foreach t in array array['lazywait_catalog_items', 'lazywait_catalog_pulls', 'lazywait_sync_requests',
                           'operations_digest_runs', 'order_integrity_config', 'whatsapp_message_logs'] loop
    perform pg_temp.check(t || ': RLS is enabled',
      (select relrowsecurity::text from pg_class where oid = ('public.' || t)::regclass), 'true');
    perform pg_temp.check(t || ': no client policy other than a staff read',
      (select string_agg(policyname, ',') from pg_policies
        where schemaname = 'public' and tablename = t
          and roles && array['anon', 'authenticated', 'public']::name[]
          and not (cmd = 'SELECT' and qual ~ '^\(?is_staff\(\)\)?$')), null);
    foreach r in array array['cust_a', 'anon'] loop
      perform pg_temp.check(t || ': ' || r || ' may not insert',
        pg_temp.run_as(r, true, format('insert into public.%I default values', t)), '42501');
    end loop;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Verdict
-- ---------------------------------------------------------------------------
do $$
declare
  v_bad text;
  v_total integer := (select count(*) from t_check);
begin
  select string_agg(format('  %s: got %s, want %s', label, coalesce(got, 'NULL'), coalesce(want, 'NULL')), E'\n' order by n)
    into v_bad
    from t_check
   where got is distinct from want;
  if v_bad is not null then
    raise exception E'admin gates and read isolation: % of % checks failed:\n%',
      (select count(*) from t_check where got is distinct from want), v_total, v_bad;
  end if;
  raise notice 'admin gates and read isolation: all % checks passed', v_total;
end $$;

rollback;
