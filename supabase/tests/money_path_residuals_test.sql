-- ============================================================================
-- Money-path residuals (migration 20261205120000, audit item 10).
--
--   CASE 1  place_order: an order-number collision RAISES 23505 instead of
--           returning a row of NULLs (H06 residual), with and without a key.
--   CASE 2  place_order: an ordinary retry with the same key still returns the
--           existing order and draws no order number.
--   CASE 3  insert_order_from_snapshot: a product, size and option that no
--           longer exist are written as NULL; the order and its lines are
--           created with their names and prices (H16 residual).
--   CASE 4  zero-total arm, same key, after the first call placed the order:
--           23505 with hint order_already_placed, not the "held by a card
--           payment" refusal (F-DELTA-01-001). Nothing else is written.
--   CASE 5  zero-total arm, balance fell, no order for the key: P0001 with
--           hint loyalty_balance_changed.
--   CASE 6  owner decision on the H04 shortfall: a CHARGED order whose balance
--           fell is still created, debits what is there, and is recorded.
--
-- Runs on a throwaway database with the chain applied. Each case RAISES on
-- failure; everything is rolled back.
-- ============================================================================
begin;

update public.app_settings
   set loyalty_enabled = true, min_points_to_redeem = 0, discount_per_point = 0.10,
       points_per_riyal = 1, cash_payment_enabled = true, online_payment_enabled = true,
       loyalty_pickup_only = true
 where id = true;

create or replace function pg_temp.mk(p_n int, p_pts int) returns uuid language plpgsql as $$
declare v uuid := ('0f1a0000-0000-0000-0000-' || lpad(p_n::text, 12, '0'))::uuid;
begin
  insert into auth.users (id, email) values (v, 'mpr-' || p_n || '@x');
  insert into public.profiles (id, role, full_name, phone_number, loyalty_points, phone_verified)
  values (v, 'customer', 'MPR ' || p_n, '+9665000192' || lpad(p_n::text, 2, '0'), p_pts, true)
  on conflict (id) do update set loyalty_points = excluded.loyalty_points, phone_verified = true;
  return v;
end $$;

create or replace function pg_temp.as_c(p uuid) returns void language sql as $$
  select set_config('test.auth_uid', p::text, true), set_config('test.is_admin', 'false', true),
         set_config('test.is_staff', 'false', true);
$$;

-- A minimal snapshot as begin_checkout_session builds it: one line, pickup.
create or replace function pg_temp.snap(p_total numeric, p_redeemed int, p_items jsonb)
returns jsonb language sql as $$
  select jsonb_build_object(
    'customer_name', 'MPR', 'customer_phone', '+966500000000',
    'branch_id', 'b0000000-0000-0000-0000-000000000001', 'branch_name_en', 'B1', 'branch_name_ar', 'B1',
    'order_type', 'pickup', 'subtotal', 12.00, 'delivery_fee', 0, 'discount_amount', 0,
    'loyalty_discount_amount', 12.00 - p_total, 'vat_amount', 0, 'total', p_total,
    'loyalty_on', true, 'loyalty_points_redeemed', p_redeemed, 'loyalty_points_earned', 0,
    'items', p_items);
$$;

create or replace function pg_temp.one_line() returns jsonb language sql as $$
  select '[{"product_id":"a0000000-0000-0000-0000-000000000003","name_en":"Item","name_ar":"Item","unit_price":12.00,"quantity":1,"line_total":12.00,"modifiers":[]}]'::jsonb;
$$;

do $$
declare
  c1 uuid := pg_temp.mk(1, 0);
  c3 uuid := pg_temp.mk(3, 0);
  c4 uuid := pg_temp.mk(4, 120);
  c5 uuid := pg_temp.mk(5, 50);
  c6 uuid := pg_temp.mk(6, 50);
  v_first   public.orders;
  v_order   public.orders;
  v_state   text;
  v_hint    text;
  v_n       bigint;
  v_seq     bigint;
  v_key     uuid := gen_random_uuid();
  v_ghost_p uuid := gen_random_uuid();
  v_ghost_v uuid := gen_random_uuid();
  v_ghost_m uuid := gen_random_uuid();
begin
  -- ---- CASE 1: an order-number collision raises ---------------------------
  perform pg_temp.as_c(c1);
  -- Start well above 1, so stepping the sequence back one is always valid.
  perform setval('public.order_number_seq', greatest((select last_value from public.order_number_seq), 1000));
  v_first := public.place_order('b0000000-0000-0000-0000-000000000001', 'pickup',
    '[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":1}]'::jsonb,
    null, null, null, 0, gen_random_uuid(), 'cash');
  if v_first.id is null then raise exception 'CASE 1 FAILED: setup order not created'; end if;

  -- Make the next number the one just used.
  perform setval('public.order_number_seq',
                 (regexp_replace(v_first.order_number, '^.*-', ''))::bigint - 1);
  v_state := null;
  begin
    v_order := public.place_order('b0000000-0000-0000-0000-000000000001', 'pickup',
      '[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":1}]'::jsonb,
      null, null, null, 0, gen_random_uuid(), 'cash');
    v_state := 'returned';
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
  end;
  if v_state is distinct from '23505' then
    raise exception 'CASE 1 FAILED (with key): expected 23505, got % (order id %)', v_state, v_order.id;
  end if;

  perform setval('public.order_number_seq',
                 (regexp_replace(v_first.order_number, '^.*-', ''))::bigint - 1);
  v_state := null;
  begin
    v_order := public.place_order('b0000000-0000-0000-0000-000000000001', 'pickup',
      '[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":1}]'::jsonb,
      null, null, null, 0, null, 'cash');
    v_state := 'returned';
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate;
  end;
  if v_state is distinct from '23505' then
    raise exception 'CASE 1 FAILED (no key): expected 23505, got %', v_state;
  end if;
  perform setval('public.order_number_seq', greatest((select last_value from public.order_number_seq), 900000));

  -- ---- CASE 2: an ordinary retry returns the order and draws no number ----
  v_first := public.place_order('b0000000-0000-0000-0000-000000000001', 'pickup',
    '[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":1}]'::jsonb,
    null, null, null, 0, v_key, 'cash');
  select last_value into v_seq from public.order_number_seq;
  v_order := public.place_order('b0000000-0000-0000-0000-000000000001', 'pickup',
    '[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":1}]'::jsonb,
    null, null, null, 0, v_key, 'cash');
  if v_order.id is distinct from v_first.id then raise exception 'CASE 2 FAILED: retry did not return the order'; end if;
  if (select last_value from public.order_number_seq) <> v_seq then raise exception 'CASE 2 FAILED: retry drew a number'; end if;

  -- ---- CASE 3: vanished catalogue rows are written as NULL ----------------
  v_order := public.insert_order_from_snapshot(c3,
    pg_temp.snap(12.00, 0, jsonb_build_array(jsonb_build_object(
      'product_id', v_ghost_p, 'name_en', 'Gone', 'name_ar', 'Gone', 'unit_price', 12.00,
      'quantity', 1, 'line_total', 12.00, 'variant_id', v_ghost_v, 'variant_name_en', 'L',
      'modifiers', jsonb_build_array(jsonb_build_object('modifier_id', v_ghost_m, 'name_en', 'Extra', 'name_ar', 'Extra', 'price', 0))))),
    'online', 'paid', gen_random_uuid(), 'moyasar');
  if v_order.id is null then raise exception 'CASE 3 FAILED: no order'; end if;
  if not exists (select 1 from public.order_items
                  where order_id = v_order.id and product_id is null and variant_id is null
                    and name_en = 'Gone' and unit_price = 12.00 and variant_name_en = 'L') then
    raise exception 'CASE 3 FAILED: the line was not written with NULL ids and its names/prices';
  end if;
  if not exists (select 1 from public.order_item_modifiers m join public.order_items i on i.id = m.order_item_id
                  where i.order_id = v_order.id and m.modifier_id is null and m.name_en = 'Extra') then
    raise exception 'CASE 3 FAILED: the option was not written with a NULL id';
  end if;
  -- An existing row is still referenced.
  v_order := public.insert_order_from_snapshot(c3, pg_temp.snap(12.00, 0, pg_temp.one_line()),
    'online', 'paid', gen_random_uuid(), 'moyasar');
  if not exists (select 1 from public.order_items where order_id = v_order.id
                  and product_id = 'a0000000-0000-0000-0000-000000000003') then
    raise exception 'CASE 3 FAILED: an existing product id was not kept';
  end if;

  -- ---- CASE 4: zero-total, same key, order already placed -----------------
  v_key := gen_random_uuid();
  v_first := public.insert_order_from_snapshot(c4, pg_temp.snap(0, 120, pg_temp.one_line()),
    'online', 'paid', v_key, null);
  if (select loyalty_points from public.profiles where id = c4) <> 0 then
    raise exception 'CASE 4 FAILED: setup did not spend the balance';
  end if;
  v_state := null; v_hint := null;
  begin
    perform public.insert_order_from_snapshot(c4, pg_temp.snap(0, 120, pg_temp.one_line()),
      'online', 'paid', v_key, null);
    v_state := 'returned';
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_hint = pg_exception_hint;
  end;
  if v_state is distinct from '23505' or v_hint is distinct from 'order_already_placed' then
    raise exception 'CASE 4 FAILED: expected 23505/order_already_placed, got %/%', v_state, v_hint;
  end if;
  select count(*) into v_n from public.orders where customer_id = c4;
  if v_n <> 1 then raise exception 'CASE 4 FAILED: % orders for the customer', v_n; end if;

  -- ---- CASE 5: zero-total, balance fell, no order for the key -------------
  v_state := null; v_hint := null;
  begin
    perform public.insert_order_from_snapshot(c5, pg_temp.snap(0, 120, pg_temp.one_line()),
      'online', 'paid', gen_random_uuid(), null);
    v_state := 'returned';
  exception when others then
    get stacked diagnostics v_state = returned_sqlstate, v_hint = pg_exception_hint;
  end;
  if v_state is distinct from 'P0001' or v_hint is distinct from 'loyalty_balance_changed' then
    raise exception 'CASE 5 FAILED: expected P0001/loyalty_balance_changed, got %/%', v_state, v_hint;
  end if;
  if (select loyalty_points from public.profiles where id = c5) <> 50 then
    raise exception 'CASE 5 FAILED: the balance moved';
  end if;

  -- ---- CASE 6: a charged order whose balance fell is kept and recorded ----
  v_order := public.insert_order_from_snapshot(c6, pg_temp.snap(0.01, 120, pg_temp.one_line()),
    'online', 'paid', gen_random_uuid(), 'moyasar');
  if v_order.id is null or v_order.loyalty_points_redeemed <> 50 then
    raise exception 'CASE 6 FAILED: expected an order debiting 50, got % / %', v_order.id, v_order.loyalty_points_redeemed;
  end if;
  if not exists (select 1 from public.loyalty_redemption_shortfalls
                  where order_id = v_order.id and shortfall_points = 70) then
    raise exception 'CASE 6 FAILED: the shortfall was not recorded';
  end if;

  raise notice 'money_path_residuals_test: all 6 cases passed';
end $$;

rollback;
