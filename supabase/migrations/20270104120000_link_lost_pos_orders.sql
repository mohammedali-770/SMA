-- ===========================================================================
-- An order whose POS answer was lost finds its own Lazywait number
-- (owner request 2026-12-31; docs/LAZYWAIT.md, "Linking an order whose answer was lost")
-- ===========================================================================
--
-- WHY. Create Order has no idempotency key, so an order whose answer never came is
-- never sent again: it stays 'confirmation_required' and the customer sees no
-- number. SM-2026-000410 waited like that while the branch had it as #146.
--
-- HOW. Lazywait sends lazywait-webhook a signed event for the orders of every
-- branch and channel. While an order of ours is waiting, the references in those
-- events are kept, lazywait-payment-sync reads each of those orders once with our
-- key, and the one that is ours is linked. Lazywait's order lists would have been
-- simpler; they refused every read tried on 2026-12-31 (APPS_ORDERS_LIST_FAILED).
--
-- WHAT COUNTS AS OURS. Our own order number in `metadata`, when the ticket carries
-- one: equal links, different never does. Without it ALL of: phone, order type,
-- total (within 0.05), items with their quantities, created from 1 minute before to 10 minutes
-- after we sent it, not cancelled, and a reference no other order holds. Exactly
-- one such order, with no reference left unread, and no second waiting order of
-- ours that looks the same. Otherwise nothing is linked, and the existing
-- "awaiting POS verification" warning stays for staff.
--
-- IT NEVER SENDS AN ORDER, and never touches one that already has a reference.
--
-- WHAT THIS FILE CHANGES
--   1. NEW public.pos_link_checks: one row per waiting order and reference. No
--      customer data. Closed to client roles.
--   2. NEW pos_orders_awaiting_link(), pos_link_check_open(),
--      pos_link_checks_due(), claim_pos_link_checks(int),
--      record_pos_link_check(uuid, text, jsonb).
--   3. request_pos_payment_check(text): a reference that is not ours is noted while
--      an order waits. Its answer and everything else are as before.
--   4. run_pos_payment_sync_if_due(): also starts the function when a noted
--      reference is unread.
-- Applying it changes no order. Nothing is linked until the new
-- lazywait-payment-sync is deployed. It drops nothing.
--
-- ROLLBACK (linked orders stay linked): re-run request_pos_payment_check from
-- 20261225120000 and run_pos_payment_sync_if_due from 20261220120000 with
-- "create or replace", then drop the five new functions and the table.
--
-- Apply by version, never as "the outstanding migrations" (CLAUDE.md section 8).

do $pre$
declare v_pre jsonb;
begin
  if to_regprocedure('public.record_pos_order_state(uuid,text,boolean)') is null then
    raise exception 'PRECONDITION: 20261225120000 must be applied first';
  end if;
  select jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))) into v_pre
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('place_order', 'compute_order_snapshot', 'record_lazywait_sync',
                       'record_pos_order_state', 'pos_payment_checks_due');
  if (select count(*) from jsonb_object_keys(v_pre)) <> 5 then
    raise exception 'PRECONDITION: expected 5 unmoved functions';
  end if;
  perform set_config('sma_20270104120000.preimage', v_pre::text, false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. What was noted, and what each look said
-- ---------------------------------------------------------------------------
create table public.pos_link_checks (
  order_id   uuid not null references public.orders (id) on delete cascade,
  ref        text not null check (length(ref) between 1 and 128),
  seen_at    timestamptz not null default now(),
  tried_at   timestamptz,
  tries      smallint not null default 0,
  result     text check (result in ('match', 'other')),
  number     text,
  primary key (order_id, ref)
);
comment on table public.pos_link_checks is
  'Lazywait references seen while an order of ours waited for its number, and whether each is that order. No customer data. Closed to client roles.';
alter table public.pos_link_checks enable row level security;
revoke all on table public.pos_link_checks from public, anon, authenticated;
grant select on table public.pos_link_checks to service_role;

-- ---------------------------------------------------------------------------
-- 2. The waiting orders, the unread references, and the answer
-- ---------------------------------------------------------------------------
create function public.pos_orders_awaiting_link()
returns table (order_id uuid, lazywait_branch_id text, sync_state text)
language sql stable security definer set search_path = public
as $$
  -- 'syncing' too: the event can come before our own request gives up.
  select o.id, b.lazywait_branch_id, o.lazywait_sync_state
    from public.orders o join public.branches b on b.id = o.branch_id
   where o.lazywait_sync_state in ('syncing', 'confirmation_required')
     and coalesce(btrim(o.lazywait_ref), '') = ''
     and o.status <> 'cancelled'
     and btrim(coalesce(b.lazywait_branch_id, '')) <> ''
     and o.pos_create_attempted_at > now() - interval '1 hour'
$$;
comment on function public.pos_orders_awaiting_link() is
  'Orders sent to the POS in the last hour with no reference back. service_role only.';

create function public.pos_link_check_open(p public.pos_link_checks)
returns boolean
language sql stable set search_path = public
as $$
  -- Not answered yet: tries are left, or the last one may still be on its way.
  select p.result is null and (p.tries < 3 or p.tried_at > now() - interval '1 minute')
$$;
comment on function public.pos_link_check_open(public.pos_link_checks) is
  'Whether a noted reference can still turn out to be the order. service_role only.';

create function public.pos_link_checks_due()
returns table (order_id uuid, ref text, lazywait_branch_id text, tries smallint, seen_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select c.order_id, c.ref, w.lazywait_branch_id, c.tries, c.seen_at
    from public.pos_link_checks c
    join public.pos_orders_awaiting_link() w on w.order_id = c.order_id
   where w.sync_state = 'confirmation_required'
     and (c.tried_at is null or c.tried_at < now() - interval '20 seconds')
     and ((c.result is null and c.tries < 3)
          -- A match that waited for the others is read again once they are settled:
          -- a last try that failed answers nobody, so nothing else would decide.
          or (c.result = 'match' and c.tries < 6
              and not exists (select 1 from public.pos_link_checks x
                               where x.order_id = c.order_id and x.ref <> c.ref
                                 and (x.result = 'match' or public.pos_link_check_open(x)))))
$$;
comment on function public.pos_link_checks_due() is
  'References to read now for orders waiting for their number. service_role only.';

create function public.claim_pos_link_checks(p_limit integer default 8)
returns table (order_id uuid, ref text, lazywait_branch_id text)
language plpgsql security definer set search_path = public
as $$
#variable_conflict use_column
begin
  perform pg_advisory_xact_lock(hashtext('claim_pos_link_checks'));
  return query
  with due as (
    select d.order_id, d.ref, d.lazywait_branch_id
      from public.pos_link_checks_due() d
     order by d.tries, d.seen_at
     limit least(greatest(coalesce(p_limit, 8), 1), 15)
  ), taken as (
    update public.pos_link_checks c set tries = c.tries + 1, tried_at = clock_timestamp()
      from due where c.order_id = due.order_id and c.ref = due.ref
    returning c.order_id, c.ref
  )
  select due.order_id, due.ref, due.lazywait_branch_id
    from due join taken on taken.order_id = due.order_id and taken.ref = due.ref;
end;
$$;
comment on function public.claim_pos_link_checks(integer) is
  'lazywait-payment-sync takes unread references for orders waiting for their number, three tries each. service_role only.';

create function public.record_pos_link_check(p_order_id uuid, p_ref text, p_facts jsonb)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  v_o      public.orders;
  v_ours   jsonb;
  v_theirs jsonb;
  v_app_no text := nullif(btrim(p_facts ->> 'app_order_number'), '');
  v_ok     boolean;
  v_exact  boolean := false;
  v_n      integer;
begin
  -- One at a time: two waiting orders must not take the same reference.
  perform pg_advisory_xact_lock(hashtext('record_pos_link_check'));
  select * into v_o from public.orders where id = p_order_id for update;
  if v_o.id is null
     or not exists (select 1 from public.pos_orders_awaiting_link() w
                     where w.order_id = p_order_id and w.sync_state = 'confirmation_required') then
    return 'not_waiting';
  end if;

  if v_app_no is not null then
    v_exact := v_app_no = v_o.order_number;
    v_ok := v_exact;
  else
    select jsonb_object_agg(t.id, t.q) into v_ours from (
      select coalesce(p.lazywait_item_id, '?') as id, sum(i.quantity)::numeric as q
        from public.order_items i left join public.products p on p.id = i.product_id
       where i.order_id = p_order_id group by 1) t;
    select jsonb_object_agg(t.id, t.q) into v_theirs from (
      select coalesce(e ->> 'id', '?') as id, sum((e ->> 'quantity')::numeric) as q
        from jsonb_array_elements(coalesce(p_facts -> 'items', '[]'::jsonb)) e group by 1) t;
    -- Nine digits: the local part of a Saudi mobile, however the prefix is written.
    v_ok := coalesce(
          length(regexp_replace(coalesce(v_o.customer_phone, ''), '\D', '', 'g')) >= 9
      and right(regexp_replace(v_o.customer_phone, '\D', '', 'g'), 9)
          = right(regexp_replace(p_facts ->> 'phone', '\D', '', 'g'), 9)
      and p_facts ->> 'order_type' = v_o.order_type::text
      -- The till recomputes: 28.90 came back as 28.91 (2 of 10 read, 2026-12-31).
      and abs((p_facts ->> 'total')::numeric - v_o.total) <= 0.05
      and v_ours = v_theirs
      and (p_facts ->> 'created_at')::timestamptz
          between v_o.pos_create_attempted_at - interval '1 minute'
              and v_o.pos_create_attempted_at + interval '10 minutes', false);
  end if;
  v_ok := v_ok
    and coalesce((p_facts ->> 'cancelled')::boolean, true) = false
    and public.lazywait_pos_ref_is_usable(p_ref)
    and not exists (select 1 from public.orders x where x.lazywait_ref = p_ref);

  update public.pos_link_checks
     set result = case when v_ok then 'match' else 'other' end,
         number = case when v_ok then left(p_facts ->> 'number', 40) end
   where order_id = p_order_id and ref = p_ref;
  if not found then return 'not_waiting'; end if;

  -- Without our number, wait until every noted reference has been read, so a
  -- second look-alike is seen before anything is linked.
  if not (v_ok and v_exact) then
    if exists (select 1 from public.pos_link_checks c
                where c.order_id = p_order_id and public.pos_link_check_open(c)) then
      return case when v_ok then 'match' else 'other' end;
    end if;
    -- An earlier match may have become another order's reference since.
    update public.pos_link_checks c set result = 'other', number = null
     where c.order_id = p_order_id and c.result = 'match'
       and exists (select 1 from public.orders x where x.lazywait_ref = c.ref);
    select count(*) into v_n from public.pos_link_checks c
     where c.order_id = p_order_id and c.result = 'match';
    if v_n = 0 then return 'other'; end if;
    if v_n > 1 then return 'ambiguous'; end if;
    -- Two orders of ours that look the same and both wait: it could be either's.
    if exists (select 1 from public.pos_orders_awaiting_link() w join public.orders x on x.id = w.order_id
                where x.id <> p_order_id and x.order_type = v_o.order_type
                  and abs(x.total - v_o.total) <= 0.05
                  and right(regexp_replace(x.customer_phone, '\D', '', 'g'), 9)
                      = right(regexp_replace(v_o.customer_phone, '\D', '', 'g'), 9)) then
      return 'ambiguous';
    end if;
    select c.ref, c.number into p_ref, v_app_no from public.pos_link_checks c
     where c.order_id = p_order_id and c.result = 'match';
  else
    v_app_no := left(p_facts ->> 'number', 40);
  end if;

  perform public.record_lazywait_sync(
    p_order_id,
    jsonb_build_object('lazywait_sync_state', 'synced', 'lazywait_ref', p_ref,
                       'lazywait_order_number', v_app_no, 'synced_at', now(),
                       'sync_last_error', null, 'sync_next_attempt_at', null,
                       'pos_confirmation_reason', null),
    p_log_status    => 'success',
    p_direction     => 'pull',
    p_request       => jsonb_build_object('source', 'linked_after_lost_answer', 'by_our_number', v_exact),
    p_notify_status => 'pos_confirmed');
  return 'linked';
end;
$$;
comment on function public.record_pos_link_check(uuid, text, jsonb) is
  'Compares one Lazywait order with one order of ours that waits for its number, and links the only match. Never sends an order. service_role only.';

-- ---------------------------------------------------------------------------
-- 3. An event for an order that is not ours, while one of ours waits
-- ---------------------------------------------------------------------------
create or replace function public.request_pos_payment_check(p_ref text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_n integer;
begin
  -- Lazywait sends these for every order of every branch and channel. One that is
  -- not a waiting order of ours is ignored here, and nobody is contacted.
  insert into public.pos_payment_checks as c (order_id, requested_at)
  select o.id, clock_timestamp()
    from public.orders o
   where o.lazywait_ref = p_ref
     and o.status <> 'cancelled'
     and (o.status <> 'delivered'
          or (o.payment_method = 'cash' and o.payment_status <> 'paid'))
  on conflict (order_id) do update set requested_at = excluded.requested_at;
  get diagnostics v_n = row_count;
  if v_n = 0 then
    -- Unless one of ours waits for its number: this may be it. Read later, by the
    -- 30-second job, once per reference.
    insert into public.pos_link_checks (order_id, ref)
    select w.order_id, p_ref
      from public.pos_orders_awaiting_link() w
     where length(p_ref) between 1 and 128
       and not exists (select 1 from public.orders x where x.lazywait_ref = p_ref)
    on conflict do nothing;
    return false;
  end if;
  perform public.run_pos_payment_sync_if_due();
  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Start the edge function for an unread reference too
-- ---------------------------------------------------------------------------
create or replace function public.run_pos_payment_sync_if_due()
returns boolean
language plpgsql
security definer
set search_path = public, vault, extensions, net
as $$
declare
  v_row_count      integer;
  v_enabled        boolean;
  v_trigger_secret text;
  v_project_url    text;
  v_request_id     bigint;
begin
  if not exists (select 1 from public.pos_payment_checks_due())
     and not exists (select 1 from public.pos_link_checks_due()) then
    return false;
  end if;

  select count(*) into v_row_count
    from public.integration_settings where provider_type = 'lazywait';
  if v_row_count <> 1 then return false; end if;      -- missing or duplicate row

  select enabled, secret_config ->> 'sync_trigger_secret'
    into v_enabled, v_trigger_secret
    from public.integration_settings where provider_type = 'lazywait';
  if not coalesce(v_enabled, false) or btrim(coalesce(v_trigger_secret, '')) = '' then
    return false;                                     -- disabled, or no secret
  end if;

  select decrypted_secret into v_project_url
    from vault.decrypted_secrets where name = 'lazywait_sync_project_url';
  if v_project_url is null then return false; end if; -- no project URL

  select net.http_post(
    url := rtrim(v_project_url, '/') || '/functions/v1/lazywait-payment-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-sync-secret', v_trigger_secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  ) into v_request_id;
  return v_request_id is not null;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Grants, and the outcome checked
-- ---------------------------------------------------------------------------
revoke all on function public.pos_orders_awaiting_link() from public, anon, authenticated;
revoke all on function public.pos_link_check_open(public.pos_link_checks) from public, anon, authenticated;
revoke all on function public.pos_link_checks_due() from public, anon, authenticated;
revoke all on function public.claim_pos_link_checks(integer) from public, anon, authenticated;
revoke all on function public.record_pos_link_check(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.pos_orders_awaiting_link() to service_role;
grant execute on function public.pos_link_check_open(public.pos_link_checks) to service_role;
grant execute on function public.pos_link_checks_due() to service_role;
grant execute on function public.claim_pos_link_checks(integer) to service_role;
grant execute on function public.record_pos_link_check(uuid, text, jsonb) to service_role;

do $verify$
declare
  v_role text;
  v_sig  text;
  r      record;
begin
  foreach v_role in array array['anon', 'authenticated'] loop
    if has_table_privilege(v_role, 'public.pos_link_checks', 'select, insert, update, delete') then
      raise exception 'VERIFY: % can reach pos_link_checks', v_role;
    end if;
    foreach v_sig in array array['public.pos_orders_awaiting_link()',
                                 'public.pos_link_check_open(public.pos_link_checks)',
                                 'public.pos_link_checks_due()',
                                 'public.claim_pos_link_checks(integer)',
                                 'public.record_pos_link_check(uuid,text,jsonb)',
                                 'public.request_pos_payment_check(text)',
                                 'public.run_pos_payment_sync_if_due()'] loop
      if has_function_privilege(v_role, v_sig, 'execute') then
        raise exception 'VERIFY: % can execute %', v_role, v_sig;
      end if;
      if has_function_privilege('service_role', v_sig, 'execute') is distinct from true then
        raise exception 'VERIFY: service_role cannot execute %', v_sig;
      end if;
    end loop;
  end loop;
  -- Called, not only stored. No such order, so nothing changes.
  if public.record_pos_link_check(gen_random_uuid(), 'no-such-ref', '{}') is distinct from 'not_waiting' then
    raise exception 'VERIFY: an unknown order was accepted';
  end if;
  perform * from public.pos_link_checks_due();
  for r in
    select pre.key as sig, pre.value as h, md5(pg_get_functiondef(p.oid)) as now_h
      from jsonb_each_text(current_setting('sma_20270104120000.preimage')::jsonb) pre
      left join pg_proc p on p.oid::regprocedure::text = pre.key
  loop
    if r.now_h is distinct from r.h then raise exception 'VERIFY: % moved', r.sig; end if;
  end loop;
end $verify$;
