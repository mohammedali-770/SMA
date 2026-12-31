-- ============================================================================
-- Safety lock: one wrong command cannot delete the live data.
--
-- Owner request 2026-12-31, the app being live: protect Supabase from an
-- accidental change that would stop the service.
--
-- WHAT IS REFUSED, whoever runs it (SQL editor, a connector, a function, the
-- console):
--   1. DROP of a table, column, function, view, type, sequence or schema in
--      `public`, and DROP EXTENSION;
--   2. TRUNCATE of a business table;
--   3. a DELETE that takes more rows, or more customers, than any normal action
--      does. Each table's limit is in the list below.
--
-- HOW TO DO ONE OF THESE ON PURPOSE. In the SAME transaction (one run of the SQL
-- editor, one apply_migration call), first:
--      select public.safety_unlock('why');
-- The unlock ends with that transaction. It cannot stay on by mistake: the
-- setting holds the transaction's own id.
--
-- WHAT IT IS NOT. It stops accidents, not a person who means it, and it does not
-- cover UPDATE, ALTER ... RENAME, a wrong function body, a dropped policy or
-- trigger, a switched-off cron job, or anything done outside the database (a
-- paused or deleted project). Backups remain the answer to those.
--
-- NORMAL WORK IS BELOW EVERY LIMIT. Read from the live function bodies, the cron
-- jobs, the Edge Functions and the console on 2026-12-31: account erasure, the
-- checkout clean-up, the prune jobs, the Lazywait imports and the console's
-- delete buttons (one row each) all pass.
--
-- UNCHANGED: no row, no existing function, no grant. The money path is not
-- touched (asserted at the end). No deploy.
--
-- ROLLBACK, in one transaction:
--      drop event trigger safety_lock_on_drop;
--      select public.safety_unlock('remove the safety lock');
--      drop schema safety cascade;
--      drop function public.safety_unlock(text);
-- ============================================================================

drop table if exists pg_temp._m20270101_pre;
create temp table _m20270101_pre as
select md5(pg_get_functiondef(p.oid)) as h, p.proname
  from pg_proc p
 where p.pronamespace = 'public'::regnamespace
   and p.proname in ('place_order', 'compute_order_snapshot');

-- ---------------------------------------------------------------------------
-- 1. The unlock.
-- ---------------------------------------------------------------------------
create or replace function public.safety_unlock(p_reason text)
returns text
language plpgsql
set search_path = ''
as $$
begin
  if length(btrim(coalesce(p_reason, ''))) < 5 then
    raise exception 'safety_unlock needs a reason' using errcode = '22023';
  end if;
  perform set_config('safety.unlocked_xact', pg_current_xact_id()::text, true);
  raise log 'safety_unlock by %: %', session_user, p_reason;
  return 'Unlocked for this transaction only.';
end $$;

comment on function public.safety_unlock(text) is
  'Lets THIS transaction drop objects or delete many rows. See 20270101120000.';

revoke all on function public.safety_unlock(text) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- The lock itself lives in its own schema: inside `public`, DROP SCHEMA public
-- CASCADE would remove the lock first and so go through. No app role may use it;
-- a trigger does not need that to fire.
-- ---------------------------------------------------------------------------
create schema if not exists safety;
revoke all on schema safety from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. DROP.
--    Temporary objects pass: the watchdog and the alert engine use them.
-- ---------------------------------------------------------------------------
create or replace function safety.on_drop()
returns event_trigger
language plpgsql
set search_path = ''
as $$
declare
  v_what text;
begin
  if current_setting('safety.unlocked_xact', true) = pg_current_xact_id()::text then
    return;
  end if;

  select o.object_type || ' ' || o.object_identity into v_what
    from pg_event_trigger_dropped_objects() o
   where not o.is_temporary
     and (o.object_type = 'extension'
          or (o.object_type = 'schema' and o.object_name = 'public')
          or (o.schema_name = 'public'
              and o.object_type in ('table', 'table column', 'function', 'procedure', 'aggregate',
                                    'view', 'materialized view', 'type', 'sequence')))
   order by o.original desc
   limit 1;

  if v_what is not null then
    raise exception 'SAFETY LOCK: refused to drop %', v_what
      using errcode = '42501',
            hint = 'This is the live database. If it is intended and approved, run select public.safety_unlock(''why''); first, in the same transaction.';
  end if;
end $$;

revoke all on function safety.on_drop() from public, anon, authenticated, service_role;

drop event trigger if exists safety_lock_on_drop;
create event trigger safety_lock_on_drop on sql_drop
  execute function safety.on_drop();

-- ---------------------------------------------------------------------------
-- 3. TRUNCATE.
-- ---------------------------------------------------------------------------
create or replace function safety.on_truncate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_setting('safety.unlocked_xact', true) is distinct from pg_current_xact_id()::text then
    raise exception 'SAFETY LOCK: refused to empty %.%', tg_table_schema, tg_table_name
      using errcode = '42501',
            hint = 'This is the live database. If it is intended and approved, run select public.safety_unlock(''why''); first, in the same transaction.';
  end if;
  return null;
end $$;

revoke all on function safety.on_truncate() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. DELETE. Arguments: the limit, then optionally the column whose DISTINCT
--    values are counted instead of rows (one customer may own many rows).
--    Runs once per statement, after it, so a refusal undoes the whole statement.
-- ---------------------------------------------------------------------------
create or replace function safety.on_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_limit constant integer := tg_argv[0]::integer;
  v_n     bigint;
begin
  if tg_nargs > 1 then
    execute format('select count(distinct %I) from gone', tg_argv[1]) into v_n;
  else
    select count(*) into v_n from gone;
  end if;

  if v_n > v_limit
     and current_setting('safety.unlocked_xact', true) is distinct from pg_current_xact_id()::text then
    raise exception 'SAFETY LOCK: refused to delete from %.% (% %, the limit is %)',
        tg_table_schema, tg_table_name, v_n,
        case when tg_nargs > 1 then 'different ' || tg_argv[1] else 'rows' end, v_limit
      using errcode = '42501',
            hint = 'This is the live database. If it is intended and approved, run select public.safety_unlock(''why''); first, in the same transaction.';
  end if;
  return null;
end $$;

revoke all on function safety.on_delete() from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 5. Which tables, and their limits. NULL limit = TRUNCATE only, because normal
--    work replaces or prunes many rows of that table.
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
begin
  -- Creating a trigger waits for writes on that table. Give up rather than make
  -- orders queue behind this file.
  perform set_config('lock_timeout', '3s', true);

  for r in
    select * from (values
      -- Orders and money. Nothing in the product deletes an order.
      ('public.orders',                      0, null),
      ('public.order_items',                 0, null),
      ('public.order_item_modifiers',        0, null),
      ('public.order_refunds',               0, null),
      ('public.payment_records',            20, null),
      ('public.checkout_sessions',           1, 'customer_id'),
      ('public.loyalty_transactions',        1, 'profile_id'),
      -- People. Account erasure and the staff page delete one at a time.
      ('auth.users',                         5, null),
      ('public.profiles',                    5, null),
      ('public.addresses',                   1, 'customer_id'),
      ('public.push_devices',                1, 'customer_id'),
      ('public.staff_mfa_pins',              1, null),
      -- Menu.
      ('public.categories',                  1, null),
      ('public.products',                    5, null),
      ('public.product_variants',            5, 'product_id'),
      ('public.modifier_groups',             1, null),
      ('public.modifiers',                   1, 'group_id'),
      ('public.product_modifier_groups',  null, null),
      ('public.coupons',                     5, null),
      -- Branches.
      ('public.branches',                    1, null),
      ('public.branch_working_hours',        1, 'branch_id'),
      ('public.branch_delivery_zones',       1, 'branch_id'),
      ('public.branch_delivery_areas',       1, 'branch_id'),
      -- Settings rows the service cannot run without.
      ('public.app_settings',                0, null),
      ('public.integration_settings',        0, null),
      ('public.operations_alert_settings',   0, null),
      ('public.order_integrity_config',      0, null),
      ('public.lazywait_snooze_sync_state',  0, null),
      ('public.legal_documents',             1, null),
      ('public.comp_members',                5, null),
      ('public.first_order_claims',       null, null)
    ) as t(tbl, max_n, by_col)
  loop
    execute format('drop trigger if exists safety_lock_truncate on %s', r.tbl);
    execute format('create trigger safety_lock_truncate before truncate on %s
                      for each statement execute function safety.on_truncate()', r.tbl);
    execute format('drop trigger if exists safety_lock_rows on %s', r.tbl);
    if r.max_n is not null then
      if r.by_col is null then
        execute format('create trigger safety_lock_rows after delete on %s referencing old table as gone
                          for each statement execute function safety.on_delete(%L)', r.tbl, r.max_n);
      else
        if not exists (select 1 from pg_attribute
                        where attrelid = r.tbl::regclass and attname = r.by_col and not attisdropped) then
          raise exception 'PRECONDITION: % has no column %', r.tbl, r.by_col;
        end if;
        execute format('create trigger safety_lock_rows after delete on %s referencing old table as gone
                          for each statement execute function safety.on_delete(%L, %L)',
                       r.tbl, r.max_n, r.by_col);
      end if;
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 6. Proof, on this database. Each attempt is undone by its own refusal.
-- ---------------------------------------------------------------------------
do $$
declare
  v_refused boolean;
begin
  create table public._safety_lock_probe (id integer);

  v_refused := false;
  begin
    drop table public._safety_lock_probe;
  exception when insufficient_privilege then
    v_refused := sqlerrm like 'SAFETY LOCK:%';
  end;
  if not v_refused then raise exception 'VERIFY: a table could be dropped'; end if;

  if not exists (select 1 from public.app_settings) then
    raise exception 'VERIFY: app_settings is empty, so the delete check would prove nothing';
  end if;
  v_refused := false;
  begin
    delete from public.app_settings;
  exception when insufficient_privilege then
    v_refused := sqlerrm like 'SAFETY LOCK:%';
  end;
  if not v_refused then raise exception 'VERIFY: the settings row could be deleted'; end if;

  if (select count(*) from pg_trigger where tgname = 'safety_lock_truncate' and tgenabled = 'O') <> 31
     or (select count(*) from pg_trigger where tgname = 'safety_lock_rows' and tgenabled = 'O') <> 29 then
    raise exception 'VERIFY: a table is missing its lock';
  end if;

  if has_function_privilege('anon', 'public.safety_unlock(text)', 'execute')
     or has_function_privilege('authenticated', 'public.safety_unlock(text)', 'execute')
     or has_function_privilege('service_role', 'public.safety_unlock(text)', 'execute') then
    raise exception 'VERIFY: an app role can unlock';
  end if;

  if exists (select 1 from _m20270101_pre m
              join pg_proc p on p.proname = m.proname and p.pronamespace = 'public'::regnamespace
             where md5(pg_get_functiondef(p.oid)) is distinct from m.h)
     or (select count(*) from _m20270101_pre) <> 2 then
    raise exception 'VERIFY: the money path moved';
  end if;

  -- The unlock works, and only from here to the end of this transaction.
  perform public.safety_unlock('remove the probe table of 20270101120000');
  drop table public._safety_lock_probe;
end $$;

-- Also shows that a temporary table still drops without an unlock.
drop table pg_temp._m20270101_pre;
