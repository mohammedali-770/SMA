-- ============================================================================
-- Staff authority needs the authenticator another administrator confirmed
-- (20261203120000_staff_mfa_pinned_factor; audit H01, item 5).
--
-- WHAT THIS PINS, the attack first:
--   * an admin or accountant whose own factor is not the confirmed one has no
--     authority, at AAL2 — including the H01 case, an account that enrolled its
--     first factor itself (the password-only takeover);
--   * an attacker who adds a second verified factor to a confirmed account
--     takes its authority away rather than sharing it;
--   * only a confirmed administrator at AAL2 may confirm, never for themselves,
--     only an admin or accountant, only exactly one verified TOTP factor;
--   * a demotion clears the confirmation, so a re-promotion needs a new one;
--   * the console's own status RPC answers for the caller only;
--   * the tables and the predicate are closed to client roles.
--
-- The harness stands staff_factor_pinned() in with a switch (as it does
-- jwt_has_aal2()); this suite restores the production body so the real
-- predicate decides, and keeps AAL2 on through test.aal2.
-- ============================================================================
\set ON_ERROR_STOP on
begin;

create or replace function public.staff_factor_pinned()
returns boolean language sql stable security definer set search_path = public as $$
  select public.staff_factor_pinned_for(auth.uid());
$$;

create temporary table t_actor (k text primary key, uid uuid not null);
create temporary table t_factor (k text primary key, id uuid not null);
create temporary table t_check (n serial, label text, got text, want text);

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
      json_build_object('sub', v_uid, 'role', 'authenticated', 'aal', case when p_aal2 then 'aal2' else 'aal1' end)::text, true);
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

-- A scalar query as a caller: its value as text, or the SQLSTATE.
create or replace function pg_temp.value_as(p_k text, p_sql text, p_aal2 boolean default true) returns text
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
language sql as $$ insert into t_check (label, got, want) values (p_label, p_got, p_want); $$;
create or replace function pg_temp.actor(p_k text) returns uuid
language sql stable as $$ select uid from t_actor where k = p_k $$;

-- Give an actor a factor (as Supabase Auth would), named for later reference.
create or replace function pg_temp.add_factor(p_k text, p_name text, p_type auth.factor_type default 'totp',
                                              p_status auth.factor_status default 'verified') returns void
language plpgsql as $$
declare v_id uuid;
begin
  insert into auth.mfa_factors (user_id, friendly_name, factor_type, status)
  values (pg_temp.actor(p_k), p_name, p_type, p_status) returning id into v_id;
  insert into t_factor values (p_name, v_id);
end $$;

create or replace function pg_temp.pin(p_target text, p_by text) returns text
language sql as $$
  select pg_temp.value_as(p_by, format('select public.admin_pin_staff_factor(%L, %L)::text',
                                       pg_temp.actor(p_target), 'confirmed in person'));
$$;

-- ---------------------------------------------------------------------------
-- Fixtures. admin1 is confirmed the way the migration confirms today's admin:
-- a pin row straight in, no colleague (there is none yet).
-- ---------------------------------------------------------------------------
do $$
begin
  insert into t_actor (k, uid) values
    ('admin1', gen_random_uuid()), ('admin2', gen_random_uuid()), ('accountant', gen_random_uuid()),
    ('cust', gen_random_uuid()), ('newbie', gen_random_uuid());
  insert into auth.users (id, email, email_confirmed_at)
    select uid, k || '-mfapin@example.test', now() from t_actor;
  update public.profiles set role = 'admin'      where id in (pg_temp.actor('admin1'), pg_temp.actor('admin2'));
  update public.profiles set role = 'accountant' where id = pg_temp.actor('accountant');
  perform pg_temp.add_factor('admin1', 'admin1-phone');
  insert into public.staff_mfa_pins (user_id, factor_id)
    values (pg_temp.actor('admin1'), (select id from t_factor where k = 'admin1-phone'));
end $$;

-- ---------------------------------------------------------------------------
-- 1. The confirmed administrator
-- ---------------------------------------------------------------------------
select pg_temp.check('confirmed admin at AAL2 is an admin',
  pg_temp.value_as('admin1', 'select public.is_admin()::text'), 'true');
select pg_temp.check('confirmed admin is staff',
  pg_temp.value_as('admin1', 'select public.is_staff()::text'), 'true');
select pg_temp.check('confirmed admin without AAL2 is not',
  pg_temp.value_as('admin1', 'select public.is_admin()::text', false), 'false');

-- ---------------------------------------------------------------------------
-- 2. H01: an admin who enrolled their own first factor has no authority
-- ---------------------------------------------------------------------------
select pg_temp.add_factor('admin2', 'admin2-self-enrolled');
select pg_temp.check('admin with a self-enrolled, unconfirmed factor is not an admin',
  pg_temp.value_as('admin2', 'select public.is_admin()::text'), 'false');
select pg_temp.check('nor staff',
  pg_temp.value_as('admin2', 'select public.is_staff()::text'), 'false');
select pg_temp.check('so an admin RPC refuses it',
  pg_temp.value_as('admin2', 'select public.admin_list_staff()::text'), '42501');
select pg_temp.check('an unconfirmed admin cannot confirm anybody',
  pg_temp.pin('accountant', 'admin2'), '42501');

-- ---------------------------------------------------------------------------
-- 3. An attacker adding a factor to a confirmed account removes its authority
-- ---------------------------------------------------------------------------
select pg_temp.add_factor('admin1', 'admin1-attacker');
select pg_temp.check('confirmed admin plus a second verified factor is not an admin',
  pg_temp.value_as('admin1', 'select public.is_admin()::text'), 'false');
delete from auth.mfa_factors where id = (select id from t_factor where k = 'admin1-attacker');
select pg_temp.check('removing the extra factor restores it',
  pg_temp.value_as('admin1', 'select public.is_admin()::text'), 'true');
select pg_temp.add_factor('admin1', 'admin1-pending', 'totp', 'unverified');
select pg_temp.check('an UNVERIFIED extra factor changes nothing',
  pg_temp.value_as('admin1', 'select public.is_admin()::text'), 'true');
update auth.mfa_factors set status = 'unverified' where id = (select id from t_factor where k = 'admin1-phone');
select pg_temp.check('the confirmed factor no longer verified: not an admin',
  pg_temp.value_as('admin1', 'select public.is_admin()::text'), 'false');
update auth.mfa_factors set status = 'verified' where id = (select id from t_factor where k = 'admin1-phone');

-- ---------------------------------------------------------------------------
-- 4. Confirming a colleague
-- ---------------------------------------------------------------------------
select pg_temp.check('a customer may not confirm',
  pg_temp.pin('admin2', 'cust'), '42501');
select pg_temp.check('an accountant may not confirm',
  pg_temp.pin('admin2', 'accountant'), '42501');
select pg_temp.check('an admin without AAL2 may not confirm',
  pg_temp.value_as('admin1', format('select public.admin_pin_staff_factor(%L, %L)::text', pg_temp.actor('admin2'), 'confirmed in person'), false),
  '42501');
select pg_temp.check('an admin may not confirm themselves',
  pg_temp.pin('admin1', 'admin1'), '42501');
select pg_temp.check('a reason is required',
  pg_temp.value_as('admin1', format('select public.admin_pin_staff_factor(%L, %L)::text', pg_temp.actor('admin2'), 'x')), '22023');
-- the customer HAS a verified factor, so only the role check can refuse this
select pg_temp.add_factor('cust', 'cust-phone');
select pg_temp.check('a customer account is not confirmed here, even with a factor',
  pg_temp.pin('cust', 'admin1'), '22023');
select pg_temp.check('and no pin was written for it',
  (select count(*)::text from public.staff_mfa_pins where user_id = pg_temp.actor('cust')), '0');
select pg_temp.check('an account with no factor cannot be confirmed',
  pg_temp.pin('accountant', 'admin1'), '22023');
select pg_temp.add_factor('accountant', 'acct-1');
select pg_temp.add_factor('accountant', 'acct-2');
select pg_temp.check('two verified factors: refused, a person must say which is real',
  pg_temp.pin('accountant', 'admin1'), '22023');
delete from auth.mfa_factors where id = (select id from t_factor where k = 'acct-2');
select pg_temp.check('accountant with an unconfirmed factor is not staff',
  pg_temp.value_as('accountant', 'select public.is_staff()::text'), 'false');
select pg_temp.check('a confirmed admin confirms the accountant',
  pg_temp.pin('accountant', 'admin1'), jsonb_build_object('user_id', pg_temp.actor('accountant'), 'pinned', true)::text);
select pg_temp.check('the accountant is now staff',
  pg_temp.value_as('accountant', 'select public.is_staff()::text'), 'true');
select pg_temp.check('but never an admin',
  pg_temp.value_as('accountant', 'select public.is_admin()::text'), 'false');
select pg_temp.check('a confirmed admin confirms admin2',
  pg_temp.pin('admin2', 'admin1'), jsonb_build_object('user_id', pg_temp.actor('admin2'), 'pinned', true)::text);
select pg_temp.check('admin2 is now an admin',
  pg_temp.value_as('admin2', 'select public.is_admin()::text'), 'true');
select pg_temp.check('each confirmation is audited with who and why',
  (select string_agg(action || ':' || reason || ':' || (acted_by = pg_temp.actor('admin1'))::text, ',' order by id)
     from public.staff_mfa_pin_audit
    where user_id in (pg_temp.actor('accountant'), pg_temp.actor('admin2'))),
  'pinned:confirmed in person:true,pinned:confirmed in person:true');

-- ---------------------------------------------------------------------------
-- 5. A demotion clears the confirmation
-- ---------------------------------------------------------------------------
update public.profiles set role = 'customer' where id = pg_temp.actor('accountant');
select pg_temp.check('demotion removed the pin',
  (select count(*)::text from public.staff_mfa_pins where user_id = pg_temp.actor('accountant')), '0');
select pg_temp.check('and recorded it',
  (select action from public.staff_mfa_pin_audit where user_id = pg_temp.actor('accountant') order by id desc limit 1), 'cleared');
update public.profiles set role = 'accountant' where id = pg_temp.actor('accountant');
select pg_temp.check('a re-promoted accountant must be confirmed again',
  pg_temp.value_as('accountant', 'select public.is_staff()::text'), 'false');
update public.profiles set role = 'accountant' where id = pg_temp.actor('admin2');
select pg_temp.check('admin to accountant keeps the confirmation',
  pg_temp.value_as('admin2', 'select public.is_staff()::text'), 'true');

-- ---------------------------------------------------------------------------
-- 6. What the console sees
-- ---------------------------------------------------------------------------
select pg_temp.check('staff_mfa_status: a confirmed admin',
  pg_temp.value_as('admin1', $q$select (s->>'pinned') || ':' || (s->>'verified_factors') from public.staff_mfa_status() s$q$), 'true:1');
select pg_temp.check('staff_mfa_status: an unconfirmed accountant',
  pg_temp.value_as('accountant', $q$select (s->>'role') || ':' || (s->>'pinned') from public.staff_mfa_status() s$q$), 'accountant:false');
select pg_temp.check('staff_mfa_status: anon may not call it',
  pg_temp.value_as('anon', 'select public.staff_mfa_status()::text', false), '42501');
select pg_temp.check('admin_list_staff marks who is confirmed',
  pg_temp.value_as('admin1', format(
    $q$select string_agg((e->>'id') || '=' || (e->>'mfa_confirmed'), ',' order by e->>'id')
         from jsonb_array_elements(public.admin_list_staff()) e
        where (e->>'id')::uuid in (%L, %L)$q$, pg_temp.actor('admin1'), pg_temp.actor('accountant'))),
  (select string_agg(x, ',' order by x) from (values (pg_temp.actor('admin1') || '=true'), (pg_temp.actor('accountant') || '=false')) v(x)));

-- ---------------------------------------------------------------------------
-- 7. Closed to client roles
-- ---------------------------------------------------------------------------
select pg_temp.check('a customer cannot read the pins',
  pg_temp.value_as('cust', 'select count(*)::text from public.staff_mfa_pins'), '42501');
select pg_temp.check('a customer cannot write a pin',
  pg_temp.value_as('cust', format('insert into public.staff_mfa_pins (user_id, factor_id) values (%L, gen_random_uuid()) returning 1', pg_temp.actor('cust'))), '42501');
select pg_temp.check('a customer cannot call the predicate directly',
  pg_temp.value_as('cust', format('select public.staff_factor_pinned_for(%L)::text', pg_temp.actor('admin1'))), '42501');
select pg_temp.check('operations roles keep password-only gates',
  (select string_agg(proname, ',') from pg_proc
    where pronamespace = 'public'::regnamespace
      and proname in ('is_branch_operator', 'is_call_center', 'is_ops_operator')
      and prosrc like '%staff_factor_pinned%'), null);

-- ---------------------------------------------------------------------------
-- Verdict
-- ---------------------------------------------------------------------------
do $$
declare v_bad text; v_total integer := (select count(*) from t_check);
begin
  select string_agg(format('  %s: got %s, want %s', label, coalesce(got, 'NULL'), coalesce(want, 'NULL')), E'\n' order by n)
    into v_bad from t_check where got is distinct from want;
  if v_bad is not null then
    raise exception E'staff MFA pinned factor: % of % checks failed:\n%',
      (select count(*) from t_check where got is distinct from want), v_total, v_bad;
  end if;
  raise notice 'staff MFA pinned factor: all % checks passed', v_total;
end $$;

rollback;
