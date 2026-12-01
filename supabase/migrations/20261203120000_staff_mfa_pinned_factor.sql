-- ============================================================================
-- 20261203120000_staff_mfa_pinned_factor
--
-- Admin and accountant authority now requires the SECOND FACTOR THAT ANOTHER
-- ADMINISTRATOR CONFIRMED, not merely a second factor (audit 2026-11-29, H01,
-- F-X05-002, item 5; owner decision 2026-12-01: "require TOTP for admin and
-- accountant").
--
-- THE DEFECT. is_admin() and is_staff() were `role AND aal2`. AAL2 is granted to
-- whoever completes a TOTP challenge, and Supabase Auth lets an AAL1 session
-- enrol a FIRST factor. So for a staff account with no verified factor, the
-- person who signed in with the password first chose the authenticator, and the
-- next verify made the session AAL2: one leaked password was full
-- administrator authority. The same window opened for every newly promoted
-- account until its owner enrolled.
--
-- WHY "A VERIFIED FACTOR EXISTS" IS NOT THE FIX. The attacker's freshly enrolled
-- factor is verified too. And the session token records only that a TOTP
-- challenge was passed, never WHICH factor, so the gate cannot ask "was it the
-- right one". What it can ask is whether the account's verified factors are
-- exactly the one an administrator vouched for.
--
-- THE RULE. staff_mfa_pins holds, per admin or accountant, the one TOTP factor
-- an administrator confirmed. is_admin() and is_staff() now require, besides
-- the role and AAL2:
--   * a pin for the caller,
--   * the pinned factor still verified in auth.mfa_factors, and
--   * NO OTHER verified factor on the account.
-- The third condition is what defeats the attack: an attacker who enrols a
-- factor of their own adds an unpinned verified factor, and the account loses
-- its authority until an administrator looks at it. That is a deliberate
-- trade: the attack becomes a visible lockout rather than a silent takeover.
--
-- WHO PINS. admin_pin_staff_factor(), callable only by an administrator at AAL2
-- whose OWN factor is pinned, and never for themselves: vouching for your own
-- new authenticator is exactly the step an attacker would take. A newly
-- promoted account therefore has the role but no authority until it enrols and
-- a second administrator confirms the authenticator — ideally having checked
-- with the person directly.
--
-- THE CURRENT ADMINISTRATOR IS NOT LOCKED OUT. Read live 2026-12-01: one admin,
-- one verified TOTP factor, no accountants. This file pins every admin and
-- accountant that holds exactly one verified TOTP factor, and refuses to apply
-- if any such account is left unpinned. An account with no factor, or with
-- more than one, is not pinned and is reported: it had no working second
-- factor to lose, or needs a colleague to confirm which one is real.
--
-- RECOVERY WHEN THE ONLY ADMINISTRATOR LOSES THEIR AUTHENTICATOR: an owner
-- action with the service role (remove the factor in Supabase Auth, let the
-- administrator enrol again, insert the pin by SQL), recorded in
-- docs/OWNER_ACTIONS.md. No RPC offers it, by design.
--
-- Branch staff and the call centre are NOT changed: is_branch_operator(),
-- is_call_center() and is_ops_operator() keep their password-only behaviour
-- (owner decision 2026-12-01).
--
-- Not a money-path change: place_order and compute_order_snapshot are not
-- redefined. The admin-gated payment RPCs read is_admin() as before and get the
-- stricter answer without being touched.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Where the confirmed factor is kept
-- ---------------------------------------------------------------------------
create table if not exists public.staff_mfa_pins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  factor_id  uuid not null,
  pinned_by  uuid references auth.users (id) on delete set null,
  pinned_at  timestamptz not null default now()
);

create table if not exists public.staff_mfa_pin_audit (
  id         bigint generated always as identity primary key,
  user_id    uuid not null,
  factor_id  uuid,
  action     text not null check (action in ('pinned', 'cleared', 'migrated')),
  reason     text not null,
  acted_by   uuid,
  acted_at   timestamptz not null default now()
);

-- Covers the one foreign key the primary key does not (advisor 0001;
-- 20261017120000_advisor_fixes asserts every public FK is covered).
create index if not exists staff_mfa_pins_pinned_by_idx
  on public.staff_mfa_pins (pinned_by);

-- Closed to every client role: read and written only through the definer
-- functions below.
alter table public.staff_mfa_pins enable row level security;
alter table public.staff_mfa_pin_audit enable row level security;
revoke all on public.staff_mfa_pins from public, anon, authenticated;
revoke all on public.staff_mfa_pin_audit from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. The predicate
-- ---------------------------------------------------------------------------
-- For a given user: pinned, pinned factor still verified TOTP, and no other
-- verified factor of any type.
create or replace function public.staff_factor_pinned_for(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    p_user_id is not null
    and exists (
      select 1
        from public.staff_mfa_pins pin
        join auth.mfa_factors f
          on f.id = pin.factor_id
         and f.user_id = pin.user_id
       where pin.user_id = p_user_id
         and f.factor_type = 'totp'
         and f.status = 'verified'
    )
    and not exists (
      select 1
        from auth.mfa_factors f
        left join public.staff_mfa_pins pin on pin.user_id = f.user_id
       where f.user_id = p_user_id
         and f.status = 'verified'
         and f.id is distinct from pin.factor_id
    ),
    false
  );
$$;

-- The caller's own state. A separate function so the SQL harness can stand it
-- in for suites that impersonate roles, as it does jwt_has_aal2().
create or replace function public.staff_factor_pinned()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.staff_factor_pinned_for(auth.uid());
$$;

revoke all on function public.staff_factor_pinned_for(uuid) from public, anon, authenticated;
revoke all on function public.staff_factor_pinned() from public, anon, authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.current_app_role() = 'admin'
    and public.jwt_has_aal2()
    and public.staff_factor_pinned(),
    false
  );
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    public.current_app_role() in ('admin', 'accountant')
    and public.jwt_has_aal2()
    and public.staff_factor_pinned(),
    false
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Confirming a colleague's authenticator
-- ---------------------------------------------------------------------------
create or replace function public.admin_pin_staff_factor(p_user_id uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
  v_role   public.user_role;
  v_factor uuid;
  v_count  integer;
begin
  if not public.is_admin() then
    raise exception 'Only an administrator may confirm a staff authenticator' using errcode = '42501';
  end if;
  if p_user_id is null then
    raise exception 'user id is required' using errcode = '22004';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'An administrator cannot confirm their own authenticator; another administrator must'
      using errcode = '42501';
  end if;
  if length(v_reason) < 3 or length(v_reason) > 500 then
    raise exception 'A reason between 3 and 500 characters is required' using errcode = '22023';
  end if;

  select role into v_role from public.profiles where id = p_user_id;
  if v_role is null then
    raise exception 'User profile not found' using errcode = 'P0002';
  end if;
  if v_role not in ('admin', 'accountant') then
    raise exception 'Only an admin or accountant authenticator is confirmed here' using errcode = '22023';
  end if;

  select count(*), (array_agg(id))[1] into v_count, v_factor
    from auth.mfa_factors
   where user_id = p_user_id and status = 'verified';
  if v_count = 0 then
    raise exception 'This account has no verified authenticator yet; ask them to set one up first'
      using errcode = '22023';
  end if;
  if v_count > 1
     or not exists (select 1 from auth.mfa_factors where id = v_factor and factor_type = 'totp') then
    raise exception 'This account must have exactly one verified TOTP authenticator before it can be confirmed'
      using errcode = '22023';
  end if;

  insert into public.staff_mfa_pins (user_id, factor_id, pinned_by, pinned_at)
  values (p_user_id, v_factor, auth.uid(), now())
  on conflict (user_id) do update
    set factor_id = excluded.factor_id,
        pinned_by = excluded.pinned_by,
        pinned_at = excluded.pinned_at;

  insert into public.staff_mfa_pin_audit (user_id, factor_id, action, reason, acted_by)
  values (p_user_id, v_factor, 'pinned', v_reason, auth.uid());

  return jsonb_build_object('user_id', p_user_id, 'pinned', true);
end $$;

revoke all on function public.admin_pin_staff_factor(uuid, text) from public, anon;
grant execute on function public.admin_pin_staff_factor(uuid, text) to authenticated;

-- What the console asks after the second factor: is MY authenticator the one an
-- administrator confirmed? Answers for the caller only; no id to forge.
create or replace function public.staff_mfa_status()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'role', public.current_app_role(),
    'pinned', public.staff_factor_pinned_for(auth.uid()),
    'verified_factors', (select count(*) from auth.mfa_factors
                          where user_id = auth.uid() and status = 'verified')
  )
  where auth.uid() is not null;
$$;

revoke all on function public.staff_mfa_status() from public, anon;
grant execute on function public.staff_mfa_status() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Pins follow the role: a demotion out of admin/accountant clears the pin,
--    so a later re-promotion has to be confirmed again.
-- ---------------------------------------------------------------------------
create or replace function public.clear_staff_mfa_pin_on_demotion()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if old.role in ('admin', 'accountant') and new.role not in ('admin', 'accountant') then
    delete from public.staff_mfa_pins where user_id = new.id;
    if found then
      insert into public.staff_mfa_pin_audit (user_id, factor_id, action, reason, acted_by)
      values (new.id, null, 'cleared', 'role changed from ' || old.role || ' to ' || new.role, auth.uid());
    end if;
  end if;
  return new;
end $$;

revoke all on function public.clear_staff_mfa_pin_on_demotion() from public, anon, authenticated;

drop trigger if exists profiles_clear_staff_mfa_pin on public.profiles;
create trigger profiles_clear_staff_mfa_pin
  after update of role on public.profiles
  for each row execute function public.clear_staff_mfa_pin_on_demotion();

-- ---------------------------------------------------------------------------
-- 5. The console's staff list shows who is confirmed. Same signature and gate;
--    two keys added to each row.
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_staff()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare v_rows jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only admins may list staff accounts' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(to_jsonb(t) order by t.role, t.full_name nulls last, t.id), '[]'::jsonb)
    into v_rows
    from (
      select p.id, p.full_name, p.email, p.phone_number, p.role, p.created_at, p.updated_at,
             public.staff_factor_pinned_for(p.id) as mfa_confirmed,
             (select count(*) from auth.mfa_factors f
               where f.user_id = p.id and f.status = 'verified')::integer as verified_factors
        from public.profiles p
       where p.role in ('admin', 'accountant')
    ) t;
  return v_rows;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Pin today's staff, so applying this locks nobody out.
-- ---------------------------------------------------------------------------
with eligible as (
  select p.id as user_id, min(f.id::text)::uuid as factor_id
    from public.profiles p
    join auth.mfa_factors f on f.user_id = p.id and f.status = 'verified'
   where p.role in ('admin', 'accountant')
   group by p.id
  having count(*) = 1 and bool_and(f.factor_type = 'totp')
),
pinned as (
  insert into public.staff_mfa_pins (user_id, factor_id, pinned_by)
  select user_id, factor_id, null from eligible
  on conflict (user_id) do nothing
  returning user_id, factor_id
)
insert into public.staff_mfa_pin_audit (user_id, factor_id, action, reason, acted_by)
select user_id, factor_id, 'migrated',
       'pinned at apply: the only verified TOTP factor the account held (20261203120000)', null
  from pinned;

-- ---------------------------------------------------------------------------
-- 7. Self-verification
-- ---------------------------------------------------------------------------
do $$
declare
  v_admins integer;
  v_pinned_admins integer;
begin
  -- No lockout: every admin or accountant who could pass the second factor
  -- before this file (exactly one verified TOTP factor) passes it after.
  if exists (
    select 1
      from public.profiles p
     where p.role in ('admin', 'accountant')
       and (select count(*) from auth.mfa_factors f
             where f.user_id = p.id and f.status = 'verified') = 1
       and exists (select 1 from auth.mfa_factors f
                    where f.user_id = p.id and f.status = 'verified' and f.factor_type = 'totp')
       and not public.staff_factor_pinned_for(p.id)
  ) then
    raise exception 'staff MFA pin: an admin or accountant with one verified TOTP factor was left unpinned; applying would lock them out';
  end if;
  select count(*), count(*) filter (where public.staff_factor_pinned_for(id))
    into v_admins, v_pinned_admins
    from public.profiles where role = 'admin';
  raise notice 'staff MFA pin: % of % administrator(s) pinned', v_pinned_admins, v_admins;

  -- Both gates carry all three conditions.
  if (select count(*) from pg_proc
       where pronamespace = 'public'::regnamespace and proname in ('is_admin', 'is_staff')
         and prosrc like '%jwt_has_aal2()%' and prosrc like '%staff_factor_pinned()%') <> 2 then
    raise exception 'staff MFA pin: is_admin() and is_staff() must both require AAL2 and the pinned factor';
  end if;

  -- The tables are closed and the predicates are not client-callable.
  if has_table_privilege('authenticated', 'public.staff_mfa_pins', 'select')
     or has_table_privilege('anon', 'public.staff_mfa_pins', 'select')
     or has_table_privilege('authenticated', 'public.staff_mfa_pins', 'insert') then
    raise exception 'staff MFA pin: staff_mfa_pins must be closed to client roles';
  end if;
  if has_function_privilege('authenticated', 'public.staff_factor_pinned_for(uuid)', 'execute')
     or has_function_privilege('anon', 'public.admin_pin_staff_factor(uuid,text)', 'execute')
     or has_function_privilege('anon', 'public.staff_mfa_status()', 'execute') then
    raise exception 'staff MFA pin: function grants are wrong';
  end if;

  -- Branch staff and the call centre are unchanged.
  if exists (select 1 from pg_proc
              where pronamespace = 'public'::regnamespace
                and proname in ('is_branch_operator', 'is_call_center', 'is_ops_operator')
                and prosrc like '%staff_factor_pinned%') then
    raise exception 'staff MFA pin: operations roles must not be changed by this file';
  end if;
end $$;
