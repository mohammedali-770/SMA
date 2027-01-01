-- New orders are numbered SM-424, old numbers stay, and no number repeats
-- (migration 20270103120000_short_order_numbers). Transactional.
begin;

insert into public.branches (id, name_en, name_ar)
values ('b0000000-0000-0000-0000-0000000000fe', 'Suite Branch', 'فرع الاختبار');

do $$
declare
  v_branch constant uuid := 'b0000000-0000-0000-0000-0000000000fe';
  v_a text; v_b text;
begin
  insert into public.orders (order_number, branch_id, order_type, subtotal, total)
    values ('SM-2026-000424', v_branch, 'pickup', 10, 10) returning order_number into v_a;
  if v_a <> 'SM-2026-000424' then raise exception 'a given number was changed: %', v_a; end if;

  perform setval('public.order_number_seq', 423);
  insert into public.orders (branch_id, order_type, subtotal, total)
    values (v_branch, 'pickup', 10, 10) returning order_number into v_a;
  insert into public.orders (branch_id, order_type, subtotal, total)
    values (v_branch, 'pickup', 10, 10) returning order_number into v_b;
  if v_a <> 'SM-424' or v_b <> 'SM-425' then raise exception 'numbered % and %', v_a, v_b; end if;

  perform setval('public.order_number_seq', 999999);
  insert into public.orders (branch_id, order_type, subtotal, total)
    values (v_branch, 'pickup', 10, 10) returning order_number into v_a;
  if v_a <> 'SM-1000000' then raise exception 'a long number was cut: %', v_a; end if;

  if not public.text_has_internal_order_number('Earned on order SM-424')
     or not public.text_has_internal_order_number('SM-2026-000410')
     or public.text_has_internal_order_number('SMS 424')
     or public.text_has_internal_order_number(null) then
    raise exception 'the order-number shape is wrong';
  end if;
  raise notice 'SHORT ORDER NUMBERS OK';
end $$;

rollback;
