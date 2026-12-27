-- ============================================================================
-- Sizes snoozed in Lazywait close and reopen in the app
-- (migration 20261217120000).
--
-- HERMETIC: everything is rolled back; net.http_post is the harness's queue.
--   1. A snooze closes the mapped size at its branch only, with its end time.
--   2. The same answer again writes nothing (no audit row).
--   3. A new end time is followed.
--   4. A size absent from the answer is left alone; one in the answer and no
--      longer snoozed is reopened.
--   5. A staff closure is never changed, in either direction.
--   6. A size staff reopened, or an ended staff closure, closes again.
--   7. A past end time, an unmapped id and an inactive size close nothing.
--   8. An unusable argument is refused, not read as "nothing is snoozed".
--   9. The driver sends one request when configured, and none otherwise.
--  10. Neither function is client-callable; the job exists and is inactive.
--  11. place_order refuses the size while it is closed.
-- ============================================================================
begin;

do $$
declare
  c_branch constant uuid := 'b0000000-0000-0000-0000-000000000001';
  c_item   constant uuid := 'a0000000-0000-0000-0000-000000000002';
  c_small  constant uuid := 'd0000000-0000-0000-0000-000000000001';
  c_large  constant uuid := 'd0000000-0000-0000-0000-000000000002';
  c_seen   constant text[] := array['lp-small', 'lp-large'];
  v_cust   uuid := gen_random_uuid();
  v_t1     timestamptz := now() + interval '2 hours';
  v_t2     timestamptz := now() + interval '5 hours';
  v_res    jsonb;
  v_row    public.branch_variant_availability;
  v_events integer;
  v_calls  integer;
  v_secret uuid;
  v_state  text;
begin
  update public.branches set lazywait_branch_id = 'lb-1' where id = c_branch;
  insert into public.product_variants (id, product_id, name_en, name_ar, price, sort_order, is_active, lazywait_price_id)
  values (c_small, c_item, 'Small', 'صغير', 27, 1, true, 'lp-small'),
         (c_large, c_item, 'Large', 'كبير', 41, 2, true, 'lp-large');

  -- ---- CASE 1 --------------------------------------------------------------
  v_res := public.apply_lazywait_snoozes(jsonb_build_array(
    jsonb_build_object('branch', 'lb-1', 'price', 'lp-small', 'until', v_t1)), c_seen);
  if v_res <> '{"closed":1,"reopened":0,"in_effect":1}'::jsonb then raise exception 'CASE 1 FAILED: %', v_res; end if;
  if (select count(*) from public.branch_variant_availability) <> 1 then raise exception 'CASE 1 FAILED: rows'; end if;
  select * into v_row from public.branch_variant_availability;
  if (v_row.branch_id, v_row.variant_id, v_row.is_available, v_row.snoozed_until, v_row.source)
     is distinct from (c_branch, c_small, false, v_t1, 'lazywait') then raise exception 'CASE 1 FAILED: %', v_row; end if;

  -- ---- CASE 2 --------------------------------------------------------------
  select count(*) into v_events from public.branch_availability_events;
  v_res := public.apply_lazywait_snoozes(jsonb_build_array(
    jsonb_build_object('branch', 'lb-1', 'price', 'lp-small', 'until', v_t1)), c_seen);
  if v_res <> '{"closed":0,"reopened":0,"in_effect":1}'::jsonb
     or (select count(*) from public.branch_availability_events) <> v_events then
    raise exception 'CASE 2 FAILED: %', v_res;
  end if;

  -- ---- CASE 3 --------------------------------------------------------------
  perform public.apply_lazywait_snoozes(jsonb_build_array(
    jsonb_build_object('branch', 'lb-1', 'price', 'lp-small', 'until', v_t2)), c_seen);
  if (select snoozed_until from public.branch_variant_availability) is distinct from v_t2 then
    raise exception 'CASE 3 FAILED';
  end if;

  -- ---- CASE 11 (while closed) ----------------------------------------------
  insert into auth.users(id) values (v_cust);
  insert into public.profiles(id, full_name, role) values (v_cust, 'Snooze Customer', 'customer')
    on conflict (id) do nothing;
  perform set_config('request.jwt.claim.sub', v_cust::text, true);
  begin
    perform public.place_order(c_branch, 'pickup'::public.order_type,
      jsonb_build_array(jsonb_build_object('product_id', c_item, 'variant_id', c_small, 'quantity', 1)),
      null, null, null, 0, null, 'cash');
    raise exception 'CASE 11 FAILED: a closed size was sold' using errcode = 'XX000';
  exception when others then
    if sqlstate = 'XX000' then raise; end if;
  end;
  perform public.place_order(c_branch, 'pickup'::public.order_type,
    jsonb_build_array(jsonb_build_object('product_id', c_item, 'variant_id', c_large, 'quantity', 1)),
    null, null, null, 0, null, 'cash');
  perform set_config('request.jwt.claim.sub', '', true);

  -- ---- CASE 4 --------------------------------------------------------------
  v_res := public.apply_lazywait_snoozes('[]'::jsonb, array['lp-large']);
  if (v_res ->> 'reopened')::int <> 0 then raise exception 'CASE 4 FAILED: reopened an unseen size'; end if;
  v_res := public.apply_lazywait_snoozes('[]'::jsonb, c_seen);
  if v_res <> '{"closed":0,"reopened":1,"in_effect":0}'::jsonb then raise exception 'CASE 4 FAILED: %', v_res; end if;

  -- ---- CASE 5 --------------------------------------------------------------
  insert into public.branch_variant_availability (branch_id, variant_id, is_available, snoozed_until, reason_code, source)
  values (c_branch, c_large, false, v_t1, 'equipment_down', 'manual');
  perform public.apply_lazywait_snoozes(jsonb_build_array(
    jsonb_build_object('branch', 'lb-1', 'price', 'lp-large', 'until', v_t2)), c_seen);
  perform public.apply_lazywait_snoozes('[]'::jsonb, c_seen);
  select * into v_row from public.branch_variant_availability where variant_id = c_large;
  if (v_row.is_available, v_row.snoozed_until, v_row.source, v_row.reason_code)
     is distinct from (false, v_t1, 'manual', 'equipment_down') then raise exception 'CASE 5 FAILED: %', v_row; end if;

  -- ---- CASE 6 --------------------------------------------------------------
  update public.branch_variant_availability set is_available = true, source = 'manual' where variant_id = c_large;
  perform public.apply_lazywait_snoozes(jsonb_build_array(
    jsonb_build_object('branch', 'lb-1', 'price', 'lp-large', 'until', v_t2)), c_seen);
  select * into v_row from public.branch_variant_availability where variant_id = c_large;
  if v_row.is_available or v_row.source <> 'lazywait' then raise exception 'CASE 6 FAILED: %', v_row; end if;
  perform public.apply_lazywait_snoozes('[]'::jsonb, c_seen);

  -- ---- CASE 7 --------------------------------------------------------------
  update public.product_variants set is_active = false where id = c_large;
  v_res := public.apply_lazywait_snoozes(jsonb_build_array(
    jsonb_build_object('branch', 'lb-1', 'price', 'lp-small', 'until', now() - interval '1 minute'),
    jsonb_build_object('branch', 'lb-1', 'price', 'nobody', 'until', v_t1),
    jsonb_build_object('branch', 'nobody', 'price', 'lp-small', 'until', v_t1),
    jsonb_build_object('branch', 'lb-1', 'price', 'lp-large', 'until', v_t1)), c_seen);
  if v_res <> '{"closed":0,"reopened":0,"in_effect":0}'::jsonb then raise exception 'CASE 7 FAILED: %', v_res; end if;

  -- ---- CASE 8 --------------------------------------------------------------
  foreach v_state in array array['null_closures', 'object', 'no_prices'] loop
    begin
      perform public.apply_lazywait_snoozes(
        case v_state when 'null_closures' then null when 'object' then '{}'::jsonb else '[]'::jsonb end,
        case v_state when 'no_prices' then '{}'::text[] else c_seen end);
      raise exception 'CASE 8 FAILED: % accepted', v_state using errcode = 'XX000';
    exception when sqlstate '22023' then null;
    end;
  end loop;

  -- ---- CASE 9 --------------------------------------------------------------
  select id into v_secret from vault.secrets where name = 'lazywait_sync_project_url';
  if v_secret is null then
    perform vault.create_secret('https://proj-ref.supabase.co', 'lazywait_sync_project_url', 'snooze test');
  end if;
  delete from public.integration_settings where provider_type = 'lazywait';
  select count(*) into v_calls from net.http_request_queue;
  if public.invoke_lazywait_snooze_sync() is not null then raise exception 'CASE 9 FAILED: no row'; end if;
  insert into public.integration_settings (provider_type, provider_name, enabled, secret_config)
  values ('lazywait', 'lazywait', true, '{"sync_trigger_secret":" "}'::jsonb);
  if public.invoke_lazywait_snooze_sync() is not null then raise exception 'CASE 9 FAILED: blank secret'; end if;
  update public.integration_settings set enabled = false, secret_config = '{"sync_trigger_secret":"ok"}'
   where provider_type = 'lazywait';
  if public.invoke_lazywait_snooze_sync() is not null then raise exception 'CASE 9 FAILED: disabled'; end if;
  if (select count(*) from net.http_request_queue) <> v_calls then raise exception 'CASE 9 FAILED: sent early'; end if;
  update public.integration_settings set enabled = true where provider_type = 'lazywait';
  if public.invoke_lazywait_snooze_sync() is null then raise exception 'CASE 9 FAILED: not sent'; end if;
  if (select count(*) from net.http_request_queue) <> v_calls + 1 then raise exception 'CASE 9 FAILED: count'; end if;

  -- ---- CASE 10 -------------------------------------------------------------
  if has_function_privilege('authenticated', 'public.apply_lazywait_snoozes(jsonb, text[])', 'execute')
     or has_function_privilege('anon', 'public.apply_lazywait_snoozes(jsonb, text[])', 'execute')
     or has_function_privilege('authenticated', 'public.invoke_lazywait_snooze_sync()', 'execute')
     or has_function_privilege('anon', 'public.invoke_lazywait_snooze_sync()', 'execute') then
    raise exception 'CASE 10 FAILED: client-callable';
  end if;
  if (select active from cron.job where jobname = 'lazywait-snooze-sync') is distinct from false then
    raise exception 'CASE 10 FAILED: job missing or active';
  end if;

  raise notice 'lazywait_snooze_sync_test: all 11 cases passed';
end $$;

rollback;
