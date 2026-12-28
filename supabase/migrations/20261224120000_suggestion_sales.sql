-- ===========================================================================
-- What "You might also like" sold (owner request 2026-12-28)
-- ===========================================================================
--
-- WHY. The cart shows a strip of suggested items. Nothing recorded which order
-- lines came from it, so the console could not say what it earned.
--
-- WHAT THIS FILE ADDS (nothing existing is redefined):
--   1. public.order_suggestion_lines: the items a customer added from the strip,
--      kept under the key the order is placed with. CLOSED to client roles.
--   2. public.record_order_suggestions(uuid, jsonb): the app writes its own list
--      just before it places the order. The customer is auth.uid().
--   3. public.admin_suggestion_sales(from, to, branch): the report, is_staff().
--
-- WHY A SIDE TABLE, AND NOT A COLUMN ON order_items. The column would have to be
-- filled by place_order, compute_order_snapshot and insert_order_from_snapshot,
-- the money path. The key already reaches the order without touching them: a cash
-- order carries it (orders.idempotency_key), and a card order is linked to its
-- checkout session, which carries it (finalize_checkout_session writes no key on
-- the order itself).
--
-- THE APP'S LIST IS A HINT, NEVER AN AMOUNT. It names a product, a size and a
-- quantity. Every riyal comes from order_items, and the quantity is capped at
-- what was really ordered, so a wrong or false list cannot invent a sale.
--
-- WHAT COUNTS. Completed (delivered) orders, like every other sales report, at
-- the line price with VAT and options, before order-level discounts.
--
-- RETENTION. A list whose order was never placed is deleted after 30 days, the
-- next time the same customer places an order. It holds no personal text.
--
-- Money path untouched (asserted). No row is written by the apply. No deploy.
-- ROLLBACK: drop the two functions, then the table.
-- Apply by version, never as "the outstanding migrations" (CLAUDE.md section 8).

do $pre$
begin
  if to_regclass('public.order_suggestion_lines') is not null then
    raise exception 'PRECONDITION: order_suggestion_lines already exists';
  end if;
  if (select prosrc from pg_proc where proname = 'finalize_checkout_session'
        and pronamespace = 'public'::regnamespace) not like '%order_id = v_order.id, consumed_at%' then
    raise exception 'PRECONDITION: finalize_checkout_session no longer links the session to its order';
  end if;
  perform set_config('sma_20261224120000.preimage', (
    select jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid)))::text
      from pg_proc p
     where p.pronamespace = 'public'::regnamespace
       and p.proname in ('place_order', 'compute_order_snapshot',
                         'insert_order_from_snapshot', 'begin_checkout_session')), false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. The list
-- ---------------------------------------------------------------------------
create table public.order_suggestion_lines (
  customer_id     uuid        not null references public.profiles (id) on delete cascade,
  idempotency_key uuid        not null,
  lines           jsonb       not null check (jsonb_typeof(lines) = 'array'),
  created_at      timestamptz not null default now(),
  primary key (customer_id, idempotency_key)
);
comment on table public.order_suggestion_lines is
  'Items added from the cart''s "You might also like" strip, per order key: [{product_id, variant_id, quantity}]. A hint from the app; amounts always come from order_items. Closed to client roles.';

alter table public.order_suggestion_lines enable row level security;
revoke all on table public.order_suggestion_lines from public, anon, authenticated;
grant select, insert, update, delete on table public.order_suggestion_lines to service_role;

-- ---------------------------------------------------------------------------
-- 2. The app's write
-- ---------------------------------------------------------------------------
create function public.record_order_suggestions(p_idempotency_key uuid, p_lines jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer uuid := auth.uid();
  v_lines    jsonb;
begin
  if v_customer is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;
  if p_idempotency_key is null
     or jsonb_typeof(p_lines) is distinct from 'array'
     or jsonb_array_length(p_lines) not between 1 and 50 then
    raise exception 'invalid suggestion list' using errcode = '22023';
  end if;

  -- Rebuilt field by field, so nothing but these three values is ever stored.
  -- The casts refuse a value that is not an id or a number.
  select jsonb_agg(jsonb_build_object(
           'product_id', (l ->> 'product_id')::uuid,
           'variant_id', (l ->> 'variant_id')::uuid,
           'quantity',   least(greatest((l ->> 'quantity')::integer, 1), 50)))
    into v_lines
    from jsonb_array_elements(p_lines) l
   where l ->> 'product_id' is not null and l ->> 'quantity' is not null;
  if v_lines is null then
    raise exception 'invalid suggestion list' using errcode = '22023';
  end if;

  delete from public.order_suggestion_lines s
   where s.customer_id = v_customer
     and s.created_at < now() - interval '30 days'
     and not exists (select 1 from public.orders o
                      where o.customer_id = s.customer_id
                        and o.idempotency_key = s.idempotency_key)
     and not exists (select 1 from public.checkout_sessions cs
                      where cs.customer_id = s.customer_id
                        and cs.idempotency_key = s.idempotency_key
                        and cs.order_id is not null);

  insert into public.order_suggestion_lines (customer_id, idempotency_key, lines)
  values (v_customer, p_idempotency_key, v_lines)
  on conflict (customer_id, idempotency_key) do update set lines = excluded.lines;
end;
$$;
comment on function public.record_order_suggestions(uuid, jsonb) is
  'The signed-in customer''s own list of items added from the suggestion strip, under the key the order is placed with. Never affects the order.';
revoke all on function public.record_order_suggestions(uuid, jsonb) from public, anon;
grant execute on function public.record_order_suggestions(uuid, jsonb) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. The report
-- ---------------------------------------------------------------------------
create function public.admin_suggestion_sales(
  p_from   timestamptz,
  p_to     timestamptz,
  p_branch uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if not public.is_staff() then
    raise exception 'Only staff may read suggestion sales' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to <= p_from then
    raise exception 'p_from must be before p_to' using errcode = '22023';
  end if;

  with hinted as (
    select o.id as order_id,
           (l ->> 'product_id')::uuid as product_id,
           (l ->> 'variant_id')::uuid as variant_id,
           sum((l ->> 'quantity')::integer) as quantity
      from public.orders o
      left join lateral (
        select cs.idempotency_key from public.checkout_sessions cs
         where o.idempotency_key is null and cs.order_id = o.id
         limit 1) c on true
      join public.order_suggestion_lines s
        on s.customer_id = o.customer_id
       and s.idempotency_key = coalesce(o.idempotency_key, c.idempotency_key)
     cross join lateral jsonb_array_elements(s.lines) l
     where o.status = 'delivered'
       and o.created_at >= p_from and o.created_at < p_to
       and (p_branch is null or o.branch_id = p_branch)
     group by 1, 2, 3
  ), ordered as (
    -- One product and size can sit on several lines of an order (different
    -- options or notes); the average line price is used for the capped quantity.
    select h.order_id, h.product_id,
           min(i.name_en) as name_en, min(i.name_ar) as name_ar,
           least(h.quantity, sum(i.quantity)) as quantity,
           sum(i.line_total) * least(h.quantity, sum(i.quantity)) / sum(i.quantity) as revenue
      from hinted h
      join public.order_items i
        on i.order_id = h.order_id
       and i.product_id = h.product_id
       and i.variant_id is not distinct from h.variant_id
     group by h.order_id, h.product_id, h.variant_id, h.quantity
  ), per_product as (
    select product_id, min(name_en) as name_en, min(name_ar) as name_ar,
           sum(quantity) as quantity, round(sum(revenue), 2) as revenue
      from ordered group by product_id
  )
  select jsonb_build_object(
           'order_count', (select count(distinct order_id) from ordered),
           'quantity',    (select coalesce(sum(quantity), 0) from ordered),
           'revenue',     (select coalesce(round(sum(revenue), 2), 0) from ordered),
           'products',    (select coalesce(jsonb_agg(to_jsonb(p) order by p.revenue desc, p.name_en), '[]'::jsonb)
                             from per_product p))
    into v_result;
  return v_result;
end;
$$;
comment on function public.admin_suggestion_sales(timestamptz, timestamptz, uuid) is
  'Staff report (is_staff inside): what the cart''s suggestion strip sold in delivered orders in [p_from, p_to), optionally one branch. Amounts and quantities are capped by order_items.';
revoke all on function public.admin_suggestion_sales(timestamptz, timestamptz, uuid) from public, anon;
grant execute on function public.admin_suggestion_sales(timestamptz, timestamptz, uuid) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Verification: the outcome, not the statement
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_pre   jsonb := nullif(current_setting('sma_20261224120000.preimage', true), '')::jsonb;
  v_state text;
  v_fn    text;
  v_priv  text;
  v_role  text;
  r       record;
begin
  foreach v_role in array array['anon', 'authenticated'] loop
    foreach v_priv in array array['select', 'insert', 'update', 'delete'] loop
      if has_table_privilege(v_role, 'public.order_suggestion_lines', v_priv) then
        raise exception 'VERIFY: % can % order_suggestion_lines', v_role, v_priv;
      end if;
    end loop;
  end loop;
  if not (select relrowsecurity from pg_class where oid = 'public.order_suggestion_lines'::regclass)
     or exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'order_suggestion_lines') then
    raise exception 'VERIFY: order_suggestion_lines is not closed by row security';
  end if;
  foreach v_fn in array array['public.record_order_suggestions(uuid, jsonb)',
                              'public.admin_suggestion_sales(timestamptz, timestamptz, uuid)'] loop
    if has_function_privilege('anon', v_fn, 'execute') then
      raise exception 'VERIFY: anon can execute %', v_fn;
    end if;
    if has_function_privilege('authenticated', v_fn, 'execute') is distinct from true then
      raise exception 'VERIFY: authenticated cannot execute %', v_fn;
    end if;
  end loop;

  -- With no caller both refuse at the gate.
  v_state := null;
  begin
    perform public.record_order_suggestions(gen_random_uuid(), '[]'::jsonb);
  exception when others then v_state := sqlstate; end;
  if v_state is distinct from '42501' then
    raise exception 'VERIFY: record_order_suggestions answered % to nobody', coalesce(v_state, 'no error');
  end if;
  v_state := null;
  begin
    perform public.admin_suggestion_sales(now() - interval '1 day', now());
  exception when others then v_state := sqlstate; end;
  if v_state is distinct from '42501' then
    raise exception 'VERIFY: admin_suggestion_sales answered % to nobody', coalesce(v_state, 'no error');
  end if;

  if v_pre is null then raise exception 'VERIFY: the pre-images were not recorded'; end if;
  for r in
    select pre.key as sig, pre.value as h, md5(pg_get_functiondef(p.oid)) as now_h
      from jsonb_each_text(v_pre) pre
      left join pg_proc p on p.oid::regprocedure::text = pre.key
  loop
    if r.now_h is distinct from r.h then
      raise exception 'VERIFY: % moved', r.sig;
    end if;
  end loop;
end $verify$;
