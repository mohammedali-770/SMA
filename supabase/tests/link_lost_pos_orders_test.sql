-- ============================================================================
-- An order whose POS answer was lost finds its own number (migration 20270104120000).
-- HERMETIC: everything is rolled back.
--   1. The real case: one match links, with its number and one confirmation.
--   2. Every single difference refuses the link.
--   3. Two look-alikes: nothing is linked. A look-alike waits for unread references.
--   4. Our own number decides, both ways.
--   5. Events are noted only while an order waits, never for a reference we hold.
--   6. An unreadable reference is tried three times, and does not block for ever.
--   7. A last try still on its way counts as unread; if it never answers, the match is read again.
--   8. Two waiting orders never share a reference, and look-alikes of ours link nothing.
-- ============================================================================
begin;
create temp table t_ids (k text primary key, id uuid);

create function pg_temp.eq(p_case text, p_got text, p_want text) returns void language plpgsql as $$
begin
  if p_got is distinct from p_want then
    raise exception '% FAILED: got %, wanted %', p_case, p_got, p_want;
  end if;
end $$;

create function pg_temp.mk(p_key text, p_state text default 'confirmation_required', p_age interval default '1 minute')
returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  set local session_replication_role = replica;
  insert into public.orders (id, order_number, branch_id, order_type, subtotal, total, payment_method, payment_status,
                             status, customer_phone, lazywait_sync_state, pos_create_attempted_at, pos_confirmation_reason)
  values (v_id, 'SM-' || p_key, (select id from t_ids where k = 'branch'), 'pickup', 45.90, 45.90, 'cash', 'pending',
          'received', '+966500000001', p_state, now() - p_age, 'timeout');
  insert into public.order_items (order_id, product_id, name_en, name_ar, quantity, unit_price, line_total)
  select v_id, id, k, k, case k when 'a' then 1 else 2 end, 10, 10 from t_ids where k in ('a', 'b');
  insert into t_ids values (p_key, v_id);
  set local session_replication_role = origin;
  return v_id;
end $$;

create function pg_temp.phone(p_key text, p_phone text) returns void language plpgsql as $$
begin
  set local session_replication_role = replica;
  update public.orders set customer_phone = p_phone where id = (select id from t_ids where k = p_key);
  set local session_replication_role = origin;
end $$;

create function pg_temp.facts(p_patch jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('app_order_number', null, 'phone', '500000001', 'order_type', 'pickup', 'total', 45.9,
    'items', '[{"id":"LW-b","quantity":2},{"id":"LW-a","quantity":1}]'::jsonb,
    'created_at', now() - interval '30 seconds', 'number', '#146', 'cancelled', false) || p_patch $$;

create function pg_temp.look(p_key text, p_ref text, p_patch jsonb default '{}') returns text language sql as $$
  select public.record_pos_link_check((select id from t_ids where k = p_key), p_ref, pg_temp.facts(p_patch)) $$;
create function pg_temp.state(p_key text) returns text language sql as $$
  select concat_ws('|', lazywait_sync_state, coalesce(lazywait_ref, '-'), coalesce(lazywait_order_number, '-'))
    from public.orders where id = (select id from t_ids where k = p_key) $$;

do $$
declare
  v_ref text := 'aaaaaaaa-0000-4000-8000-00000000000';
  d     record;
begin
  set local session_replication_role = replica;
  delete from public.orders;
  insert into t_ids values ('branch', gen_random_uuid()), ('a', gen_random_uuid()), ('b', gen_random_uuid());
  insert into public.branches (id, name_en, name_ar, lazywait_branch_id)
  select id, 'Link test', 'Link test', 'LWB1' from t_ids where k = 'branch';
  insert into public.products (id, category_id, name_en, name_ar, price, lazywait_item_id)
  select id, gen_random_uuid(), k, k, 10, 'LW-' || k from t_ids where k in ('a', 'b');
  set local session_replication_role = origin;

  -- CASE 5a: nobody waits, nothing is noted.
  perform pg_temp.eq('CASE 5a', public.request_pos_payment_check(v_ref || '1')::text, 'false');
  perform pg_temp.eq('CASE 5a rows', (select count(*)::text from public.pos_link_checks), '0');

  -- CASE 1: the event comes while we still wait for the answer; read after it is lost.
  perform pg_temp.mk('one', 'syncing');
  perform public.request_pos_payment_check(v_ref || '1');
  perform public.request_pos_payment_check(v_ref || '1');
  perform pg_temp.eq('CASE 1a', (select count(*)::text from public.pos_link_checks), '1');
  perform pg_temp.eq('CASE 1b', (select count(*)::text from public.claim_pos_link_checks()), '0');
  update public.orders set lazywait_sync_state = 'confirmation_required' where id = (select id from t_ids where k = 'one');
  perform pg_temp.eq('CASE 1c', (select ref || lazywait_branch_id from public.claim_pos_link_checks()), v_ref || '1LWB1');
  -- One halala apart, as the till rounded real orders.
  perform pg_temp.eq('CASE 1d', pg_temp.look('one', v_ref || '1', '{"total":45.91}'), 'linked');
  perform pg_temp.eq('CASE 1e', pg_temp.state('one'), 'synced|' || v_ref || '1|#146');
  perform pg_temp.eq('CASE 1f', (select string_agg(status || send_status, ',') from public.notification_log
                                  where order_id = (select id from t_ids where k = 'one')), 'pos_confirmedpending');
  perform pg_temp.eq('CASE 1g', pg_temp.look('one', v_ref || '1'), 'not_waiting');

  -- CASE 5b: a reference one of our orders holds is never noted for another.
  perform pg_temp.mk('two');
  perform public.request_pos_payment_check(v_ref || '1');
  perform pg_temp.eq('CASE 5b', (select count(*)::text from public.pos_link_checks c join t_ids t on t.id = c.order_id where t.k = 'two'), '0');

  -- CASE 2: one difference each.
  for d in select * from (values
      ('phone', '{"phone":"500000002"}'::jsonb), ('no phone', '{"phone":null}'), ('type', '{"order_type":"delivery"}'),
      ('total', '{"total":45.8}'), ('no total', '{"total":null}'),
      ('one item fewer', '{"items":[{"id":"LW-a","quantity":1}]}'),
      ('quantity', '{"items":[{"id":"LW-a","quantity":1},{"id":"LW-b","quantity":1}]}'),
      ('no items', '{"items":[]}'), ('no time', '{"created_at":null}'),
      ('too early', jsonb_build_object('created_at', now() - interval '3 minutes')),
      ('too late', jsonb_build_object('created_at', now() + interval '10 minutes')),
      ('cancelled', '{"cancelled":true}'), ('empty', '{"cancelled":null}'),
      ('another number', '{"app_order_number":"SM-999"}')) x(name, patch)
  loop
    insert into public.pos_link_checks (order_id, ref) select id, v_ref || '2' from t_ids where k = 'two'
      on conflict (order_id, ref) do update set result = null;
    perform pg_temp.eq('CASE 2 ' || d.name, pg_temp.look('two', v_ref || '2', d.patch), 'other');
  end loop;
  perform pg_temp.eq('CASE 2 state', pg_temp.state('two'), 'confirmation_required|-|-');

  -- CASE 3: a match waits for the unread one; two matches link nothing.
  insert into public.pos_link_checks (order_id, ref)
    select id, v_ref || n from t_ids, generate_series(3, 4) n where k = 'two';
  perform pg_temp.eq('CASE 3a', pg_temp.look('two', v_ref || '3'), 'match');
  perform pg_temp.eq('CASE 3b', pg_temp.look('two', v_ref || '4', '{"number":"#147"}'), 'ambiguous');
  perform pg_temp.eq('CASE 3c', pg_temp.state('two'), 'confirmation_required|-|-');
  -- The stranger is read last: the earlier match links with ITS OWN number.
  perform pg_temp.phone('two', '+966500000003');
  perform pg_temp.mk('three');
  insert into public.pos_link_checks (order_id, ref)
    select id, v_ref || n from t_ids, generate_series(5, 6) n where k = 'three';
  perform pg_temp.eq('CASE 3d', pg_temp.look('three', v_ref || '5', '{"number":"#150"}'), 'match');
  perform pg_temp.eq('CASE 3e', pg_temp.look('three', v_ref || '6', '{"phone":"500000009","number":"#151"}'), 'linked');
  perform pg_temp.eq('CASE 3f', pg_temp.state('three'), 'synced|' || v_ref || '5|#150');

  -- CASE 4: our number links at once, whatever else is unread or was edited.
  perform pg_temp.eq('CASE 4a', pg_temp.look('two', v_ref || '4', '{"app_order_number":"SM-two","total":1,"number":"#160"}'), 'linked');
  perform pg_temp.eq('CASE 4b', pg_temp.state('two'), 'synced|' || v_ref || '4|#160');

  -- CASE 5c: over an hour old, or cancelled: no longer looked for.
  perform pg_temp.mk('old', p_age => '61 minutes');
  perform pg_temp.mk('gone');
  set local session_replication_role = replica;
  update public.orders set status = 'cancelled' where id = (select id from t_ids where k = 'gone');
  set local session_replication_role = origin;
  perform pg_temp.eq('CASE 5c', (select count(*)::text from public.pos_orders_awaiting_link()), '0');
  perform pg_temp.eq('CASE 5d', pg_temp.look('gone', v_ref || '7'), 'not_waiting');

  -- CASE 6: three tries, then the rest may decide.
  perform pg_temp.mk('six');
  insert into public.pos_link_checks (order_id, ref) select id, v_ref || n from t_ids, generate_series(7, 8) n where k = 'six';
  update public.pos_link_checks set tries = 3, tried_at = now() - interval '1 minute' where ref = v_ref || '8';
  perform pg_temp.eq('CASE 6a', (select string_agg(ref, ',') from public.claim_pos_link_checks()), v_ref || '7');
  perform pg_temp.eq('CASE 6b', (select count(*)::text from public.claim_pos_link_checks()), '0');
  perform pg_temp.eq('CASE 6c', pg_temp.look('six', v_ref || '7'), 'linked');

  -- CASE 7: both on their third try. The first answer waits for the second.
  perform pg_temp.mk('seven');
  insert into public.pos_link_checks (order_id, ref, tries, tried_at)
    select id, v_ref || n, 3, now() from t_ids, generate_series(10, 11) n where k = 'seven';
  perform pg_temp.eq('CASE 7a', pg_temp.look('seven', v_ref || '10'), 'match');
  perform pg_temp.eq('CASE 7b', (select count(*)::text from public.pos_link_checks_due()), '0');
  -- The second never answered: the match is read again, and decides.
  update public.pos_link_checks set tried_at = now() - interval '61 seconds' where ref in (v_ref || '10', v_ref || '11');
  perform pg_temp.eq('CASE 7c', (select string_agg(ref, ',') from public.claim_pos_link_checks()), v_ref || '10');
  perform pg_temp.eq('CASE 7d', pg_temp.look('seven', v_ref || '10'), 'linked');

  -- CASE 8: a cached match that another order took meanwhile is not used again.
  perform pg_temp.mk('eight');
  perform pg_temp.mk('nine');
  insert into public.pos_link_checks (order_id, ref)
    select id, v_ref || n from t_ids, generate_series(12, 13) n where k in ('eight', 'nine');
  perform pg_temp.eq('CASE 8a', pg_temp.look('eight', v_ref || '12'), 'match');
  perform pg_temp.eq('CASE 8b', pg_temp.look('nine', v_ref || '12', '{"app_order_number":"SM-nine"}'), 'linked');
  perform pg_temp.eq('CASE 8c', pg_temp.look('eight', v_ref || '13', '{"cancelled":true}'), 'other');
  perform pg_temp.eq('CASE 8d', pg_temp.state('eight'), 'confirmation_required|-|-');
  -- Two of ours look the same: one ticket is nobody's until one of them is settled.
  perform pg_temp.mk('ten', 'syncing');
  insert into public.pos_link_checks (order_id, ref) select id, v_ref || '14' from t_ids where k = 'eight';
  perform pg_temp.eq('CASE 8e', pg_temp.look('eight', v_ref || '14'), 'ambiguous');
  perform pg_temp.phone('ten', '+966500000004');
  perform pg_temp.eq('CASE 8f', pg_temp.look('eight', v_ref || '14'), 'linked');
  raise notice 'link_lost_pos_orders: all cases passed';
end $$;
rollback;
