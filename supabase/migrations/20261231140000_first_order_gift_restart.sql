-- ============================================================================
-- The first-order gift starts again for everyone, and stays once per person.
--
-- OWNER DECISION 2026-12-31 (05:17 UTC, in conversation), two parts: make sure
-- each person takes the discount once only, not on more than one order; and
-- from now everybody has the discount, also those who already used it.
--
-- WHAT THIS DOES
--   * A one-row table, first_order_gift_restart, holds the moment the gift
--     last started again (counts_from). A use of the gift BEFORE that moment
--     no longer counts: neither the order that carried it nor its phone claim.
--   * first_order_refusal counts only gift orders created at or after that
--     moment. Nothing else in it changes: still once per customer and once per
--     phone number, and a cancelled or given-up order still gives it back.
--   * restart_first_order_gift(p_from) moves the moment forward and removes
--     the phone claims older than it. Service role only. It never moves back.
--   * This file calls it once with the owner's message time, so a gift used
--     after he wrote already counts as that customer's one use.
--
-- WHAT IT WRITES. One row in the new table, and it DELETES the rows of
-- first_order_claims older than 2026-12-31 05:17:54 UTC (keyed hashes of the
-- phone numbers that used the gift before the restart). No order, coupon or
-- profile is touched.
--
-- WHAT IT DOES NOT DO
--   * place_order, compute_order_snapshot, validate_coupon, first_order_offer,
--     track_first_order_claim and first_order_phone_key are not redefined;
--     the verification block fails the apply if any of them moved.
--   * The known gap stays: two card payments of the same customer, opened and
--     paid at the same time, can both carry the gift
--     (docs/DISCOUNTS_CAMPAIGNS.md).
--
-- No deploy. No app change.
-- ============================================================================

do $$
begin
  if (select md5(pg_get_functiondef(p.oid)) from pg_proc p
       where p.oid = 'public.first_order_refusal(uuid)'::regprocedure)
     not in ('0f73fec329a5718c8d1c1402948fb864', 'a3c836494b07b0dd2b4f5f4507770f4d') then
    raise exception 'PRECONDITION: first_order_refusal is not the expected pre-image';
  end if;
  perform set_config('sma_20261231140000.preimage', (
    select jsonb_object_agg(p.proname, md5(pg_get_functiondef(p.oid)))::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('place_order', 'compute_order_snapshot', 'validate_coupon',
                         'first_order_offer', 'track_first_order_claim', 'first_order_phone_key')), false);
end $$;

create table if not exists public.first_order_gift_restart (
  id          boolean primary key default true check (id),
  counts_from timestamptz not null
);
comment on table public.first_order_gift_restart is
  'One row: the moment the first-order gift last started again. A use of the gift before it does not count (20261231140000). Closed to every client role; moved only by restart_first_order_gift.';
alter table public.first_order_gift_restart enable row level security;
revoke all on public.first_order_gift_restart from public, anon, authenticated;
insert into public.first_order_gift_restart (id, counts_from) values (true, '-infinity')
on conflict (id) do nothing;

create or replace function public.first_order_refusal(p_customer uuid)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_key   text := public.first_order_phone_key(p_customer);
  v_since timestamptz := coalesce((select r.counts_from from public.first_order_gift_restart r), '-infinity');
  v_held  integer;
begin
  if v_key is null then return 'no_phone'; end if;

  if exists (select 1 from public.orders o
               join public.coupons g on g.code = upper(trim(o.coupon_code)) and g.first_order_only
              where o.customer_id = p_customer
                and o.discount_amount > 0
                and o.status <> 'cancelled'
                and o.give_up_returned_at is null
                and o.created_at >= v_since)
     or exists (select 1 from public.first_order_claims c where c.phone_key = v_key) then
    return 'used';
  end if;

  select count(*) into v_held
    from public.checkout_sessions s
    join public.coupons c on c.code = upper(trim(s.coupon_code)) and c.first_order_only
   where s.customer_id = p_customer
     and coalesce(s.discount_amount, 0) > 0
     and s.order_id is null
     and s.status in ('pending_payment', 'expired')
     and (
       (s.status = 'pending_payment' and s.expires_at > now())
       or exists (
         select 1 from public.payment_records pr
          where pr.checkout_session_id = s.id
            and (   pr.status = 'authorized'
                 or (pr.status = 'initiated'
                     and (pr.expires_at is null
                          or pr.expires_at > now()
                          or pr.provider_ref is not null)))));
  if v_held > 1 then return 'held'; end if;

  return null;
end $$;
revoke all on function public.first_order_refusal(uuid) from public, anon, authenticated;
grant execute on function public.first_order_refusal(uuid) to service_role;
comment on function public.first_order_refusal(uuid) is
  'Null when the customer may use the first-order gift, otherwise no_phone, used or held. Once per customer and phone number since the last restart (first_order_gift_restart); an order without a gift code does not count (20261231140000). Service role only.';

create or replace function public.restart_first_order_gift(p_from timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now     timestamptz;
  v_removed integer;
begin
  if p_from is null or p_from > clock_timestamp() then
    raise exception 'The restart moment must be now or earlier';
  end if;
  select r.counts_from into v_now from public.first_order_gift_restart r for update;
  if not found then
    raise exception 'first_order_gift_restart has no row';
  end if;
  if p_from < v_now then
    raise exception 'The first-order gift already started again at %, which is later', v_now;
  end if;
  update public.first_order_gift_restart set counts_from = p_from where id;
  delete from public.first_order_claims c where c.used_at < p_from;
  get diagnostics v_removed = row_count;
  return v_removed;
end $$;
revoke all on function public.restart_first_order_gift(timestamptz) from public, anon, authenticated;
grant execute on function public.restart_first_order_gift(timestamptz) to service_role;
comment on function public.restart_first_order_gift(timestamptz) is
  'Starts the first-order gift again for every customer from p_from: earlier uses stop counting and their phone claims are removed. Returns the claims removed. Never moves back. Service role only; calling it is an owner decision (20261231140000).';

-- The owner's message, 2026-12-31 05:17:54 UTC.
select public.restart_first_order_gift('2026-12-31 05:17:54+00'::timestamptz);

do $verify$
declare
  v_pre  jsonb := nullif(current_setting('sma_20261231140000.preimage', true), '')::jsonb;
  v_role text;
  v_priv text;
  v_sig  text;
  r      record;
begin
  if (select md5(pg_get_functiondef('public.first_order_refusal(uuid)'::regprocedure)))
     is distinct from 'a3c836494b07b0dd2b4f5f4507770f4d' then
    raise exception 'VERIFY: first_order_refusal is not the expected post-image';
  end if;
  if (select count(*) from pg_proc where pronamespace = 'public'::regnamespace
        and proname in ('first_order_refusal', 'restart_first_order_gift')) <> 2 then
    raise exception 'VERIFY: an overload exists';
  end if;

  if v_pre is null or (select count(*) from jsonb_object_keys(v_pre)) <> 6 then
    raise exception 'VERIFY: the pre-images were not recorded';
  end if;
  for r in
    select pre.key as fn, pre.value as h, md5(pg_get_functiondef(p.oid)) as now_h
      from jsonb_each_text(v_pre) pre
      left join pg_proc p on p.proname = pre.key and p.pronamespace = 'public'::regnamespace
  loop
    if r.now_h is distinct from r.h then raise exception 'VERIFY: % moved', r.fn; end if;
  end loop;

  foreach v_role in array array['anon', 'authenticated'] loop
    foreach v_priv in array array['select', 'insert', 'update', 'delete'] loop
      if has_table_privilege(v_role, 'public.first_order_gift_restart', v_priv) then
        raise exception 'VERIFY: % can % first_order_gift_restart', v_role, v_priv;
      end if;
    end loop;
    foreach v_sig in array array['public.first_order_refusal(uuid)',
                                 'public.restart_first_order_gift(timestamptz)'] loop
      if has_function_privilege(v_role, v_sig, 'execute') then
        raise exception 'VERIFY: % can execute %', v_role, v_sig;
      end if;
    end loop;
  end loop;
  if has_function_privilege('service_role', 'public.first_order_refusal(uuid)', 'execute') is distinct from true
     or has_function_privilege('service_role', 'public.restart_first_order_gift(timestamptz)', 'execute') is distinct from true then
    raise exception 'VERIFY: service_role cannot execute the gift functions';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'first_order_gift_restart')
     or not (select relrowsecurity from pg_class where oid = 'public.first_order_gift_restart'::regclass) then
    raise exception 'VERIFY: first_order_gift_restart is not closed by row security';
  end if;

  if (select count(*) from public.first_order_gift_restart
       where counts_from = '2026-12-31 05:17:54+00'::timestamptz) is distinct from 1::bigint then
    raise exception 'VERIFY: the restart moment is not the expected one';
  end if;
  if exists (select 1 from public.first_order_claims c
              where c.used_at < '2026-12-31 05:17:54+00'::timestamptz) then
    raise exception 'VERIFY: a claim older than the restart is still there';
  end if;

  if public.first_order_refusal(gen_random_uuid()) is distinct from 'no_phone' then
    raise exception 'VERIFY: an unknown customer was not refused';
  end if;
  perform public.first_order_offer();
end $verify$;
