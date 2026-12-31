-- ============================================================================
-- Shorter order numbers: SM-424 instead of SM-2027-000424.
--
-- Owner request 2026-12-31 ("the current one is too long"), format chosen on a
-- card the same day: SM- and the running number, without the year or the zeros.
--
-- WHAT CHANGES
--   * set_order_number: a NEW order gets 'SM-' || the next number, padded to
--     three digits. The sequence is untouched and goes on counting, and the
--     UNIQUE constraint on orders.order_number stays, so no number repeats.
--   * text_has_internal_order_number / loyalty_safe_reason: they keep our
--     number out of text a customer can read, by its shape. They learn the new
--     shape and still know the old one.
--
-- WHAT DOES NOT
--   * every existing order keeps its SM-2026-... number: no row is written;
--   * place_order and compute_order_snapshot, asserted below;
--   * the branch's own number (#146), which is what the customer is shown.
--
-- No signature, grant or table moves. No deploy. Nothing is dropped, so this
-- needs no safety_unlock (20270101120000) and can be applied before or after it.
--
-- ROLLBACK: the three definitions as they were, from
-- 20261006120000 (set_order_number) and 20260724130000 (the other two).
-- ============================================================================

create temp table _m20270103_pre on commit preserve rows as
  select p.proname, md5(pg_get_functiondef(p.oid)) as h
    from pg_proc p
   where p.pronamespace = 'public'::regnamespace
     and p.proname in ('place_order', 'compute_order_snapshot');

create or replace function public.set_order_number()
returns trigger
language plpgsql
set search_path to 'public'
as $function$
declare
  v_seq text;
begin
  if new.order_number is null or new.order_number = '' then
    v_seq := nextval('public.order_number_seq')::text;
    new.order_number := 'SM-' || lpad(v_seq, greatest(3, length(v_seq)), '0');
  end if;
  return new;
end $function$;

create or replace function public.text_has_internal_order_number(p_text text)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(p_text, '') ~ 'SM-([0-9]{4}-)?[0-9]{3,}';
$$;

create or replace function public.loyalty_safe_reason(
  p_type     text,
  p_order_id uuid,
  p_reason   text
)
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when p_order_id is not null and p_type = 'earn'   then 'Points earned from an order'
    when p_order_id is not null and p_type = 'redeem' then 'Points redeemed on an order'
    -- Anything else (admin adjustments, manual notes): keep the text but strip
    -- any internal order number that was typed or pasted into it.
    when public.text_has_internal_order_number(p_reason)
      then regexp_replace(coalesce(p_reason, ''), 'SM-([0-9]{4}-)?[0-9]{3,}', '[order]', 'g')
    else p_reason
  end;
$$;

do $$
begin
  if public.loyalty_safe_reason('adjustment', null, 'a SM-2026-000410 b SM-424 c')
     is distinct from 'a [order] b [order] c' then
    raise exception 'VERIFY: an order number survives in a loyalty reason';
  end if;
  if (select count(*) from _m20270103_pre) <> 2
     or exists (select 1 from _m20270103_pre m
                  join pg_proc p on p.proname = m.proname and p.pronamespace = 'public'::regnamespace
                 where md5(pg_get_functiondef(p.oid)) is distinct from m.h) then
    raise exception 'VERIFY: the money path moved';
  end if;
  if has_function_privilege('anon', 'public.text_has_internal_order_number(text)', 'execute')
     or has_function_privilege('anon', 'public.loyalty_safe_reason(text, uuid, text)', 'execute') then
    raise exception 'VERIFY: a grant moved';
  end if;
end $$;

drop table pg_temp._m20270103_pre;
