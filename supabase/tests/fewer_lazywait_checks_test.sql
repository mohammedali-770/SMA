-- ============================================================================
-- Fewer Lazywait checks (migration 20270105120000).
--
-- HERMETIC: everything is rolled back; orders are inserted without triggers.
--   1. An event: due until a look after it, then once more 20 s later.
--   2. That second look is skipped when the first changed a paid order, and kept
--      when a cash payment is missing or the first changed nothing.
--   3. An order an event just named goes before one the timer found, even if that
--      one was named by an older event.
--   4. No more than 40 reads are made in any minute, a second read of the same
--      order included, and the orders left are not lost.
--   5. A whole paid delivery order with no more events is read 3 times in 90 minutes.
-- ============================================================================
begin;
set local session_replication_role = replica;

create temp table t_ids (k text primary key, id uuid);

-- p_checked / p_requested / p_changed: seconds ago (null = never).
create function pg_temp.mk(p_key text, p_method text, p_requested numeric, p_checked numeric,
                           p_changed numeric default 600) returns void
language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into public.orders
    (id, order_number, branch_id, order_type, subtotal, total, payment_method, payment_status,
     status, lazywait_sync_state, lazywait_ref, created_at, synced_at, updated_at)
  values
    (v_id, 'FC-' || p_key, (select id from t_ids where k = 'branch'), 'delivery', 10, 10, p_method,
     case p_method when 'online' then 'paid' else 'pending' end::public.payment_status,
     'preparing', 'synced', 'ref-' || p_key || '-0000000000',
     now() - interval '1 hour', now() - interval '1 hour', now() - make_interval(secs => p_changed));
  insert into t_ids values (p_key, v_id);
  if p_requested is not null or p_checked is not null then
    insert into public.pos_payment_checks (order_id, requested_at, checked_at)
    values (v_id, now() - make_interval(secs => p_requested), now() - make_interval(secs => p_checked));
  end if;
end $$;

create function pg_temp.due() returns text language sql as $$
  select coalesce(string_agg(t.k, ',' order by d.n), '')
    from (select order_id, row_number() over () n from public.pos_payment_checks_due()) d
    join t_ids t on t.id = d.order_id $$;

create function pg_temp.eq(p_case text, p_got text, p_want text) returns void
language plpgsql as $$
begin
  if p_got is distinct from p_want then
    raise exception '% FAILED: got %, wanted %', p_case, p_got, p_want;
  end if;
end $$;

create function pg_temp.reset() returns void language sql as $$
  delete from public.pos_payment_checks;
  delete from public.orders;
  delete from t_ids where k <> 'branch' $$;

do $$
declare
  v_n     integer;
  v_looks integer := 0;
  v_m     integer;
begin
  delete from public.orders;
  insert into t_ids values ('branch', gen_random_uuid());
  insert into public.branches (id, name_en, name_ar, lazywait_branch_id)
  select id, 'Checks test', 'Checks test', 'LWB1' from t_ids where k = 'branch';

  -- ---- CASE 1 --------------------------------------------------------------
  perform pg_temp.mk('a_unanswered', 'online', 5, 300);
  perform pg_temp.mk('b_justlooked', 'online', 6, 5);
  perform pg_temp.mk('c_second', 'online', 31, 30);
  perform pg_temp.mk('d_done', 'online', 60, 30);
  perform pg_temp.mk('e_noevent', 'online', null, 300);
  perform pg_temp.eq('CASE 1', pg_temp.due(), 'a_unanswered,c_second');
  perform pg_temp.reset();

  -- ---- CASE 2 --------------------------------------------------------------
  perform pg_temp.mk('a_changed', 'online', 31, 30, 28);
  perform pg_temp.mk('b_unchanged', 'online', 31, 30, 40);
  perform pg_temp.mk('c_cash', 'cash', 32, 31, 28);
  -- Changed by the first look, and named again since: that event is unanswered.
  perform pg_temp.mk('d_newevent', 'online', 29, 33, 31);
  perform pg_temp.eq('CASE 2', pg_temp.due(), 'd_newevent,c_cash,b_unchanged');
  perform pg_temp.reset();

  -- ---- CASE 3 --------------------------------------------------------------
  perform pg_temp.mk('a_oldevent', 'online', 3000, 1900);
  perform pg_temp.mk('b_new', 'online', 2, 60);
  perform pg_temp.mk('c_notyet', 'online', 3000, 1700);
  perform pg_temp.eq('CASE 3', pg_temp.due(), 'b_new,a_oldevent');
  perform pg_temp.reset();

  -- ---- CASE 4 --------------------------------------------------------------
  for v_n in 1..50 loop perform pg_temp.mk('o' || v_n, 'online', null, null); end loop;
  select count(*) into v_n from public.claim_pos_payment_checks(20);
  perform pg_temp.eq('CASE 4a', v_n::text, '20');
  select count(*) into v_n from public.claim_pos_payment_checks(15);
  perform pg_temp.eq('CASE 4b', v_n::text, '15');
  select count(*) into v_n from public.claim_pos_payment_checks(15);
  perform pg_temp.eq('CASE 4c', v_n::text, '5');
  select count(*) into v_n from public.claim_pos_payment_checks(15);
  perform pg_temp.eq('CASE 4d', v_n::text, '0');
  select count(*) into v_n from public.pos_payment_checks_due();
  perform pg_temp.eq('CASE 4e', v_n::text, '10');
  update public.pos_payment_checks set checked_at = checked_at - interval '61 seconds',
    looks = array[checked_at - interval '61 seconds'];
  select count(*) into v_n from public.claim_pos_payment_checks(15);
  perform pg_temp.eq('CASE 4f', v_n::text, '10');
  perform pg_temp.reset();
  -- 25 orders, each named again after every read: 40 reads, not 25 a round.
  for v_n in 1..25 loop perform pg_temp.mk('r' || v_n, 'online', null, null); end loop;
  for v_m in 1..4 loop
    select v_looks + count(*) into v_looks from public.claim_pos_payment_checks(20);
    update public.pos_payment_checks set requested_at = clock_timestamp();
  end loop;
  perform pg_temp.eq('CASE 4g', v_looks::text, '40');
  -- Reads over a minute old are dropped from the row.
  update public.pos_payment_checks set checked_at = checked_at - interval '61 seconds',
    looks = array[checked_at - interval '61 seconds'];
  perform public.claim_pos_payment_checks(20);
  select max(cardinality(looks)) into v_n from public.pos_payment_checks;
  perform pg_temp.eq('CASE 4h', v_n::text, '1');
  v_looks := 0;
  perform pg_temp.reset();

  -- ---- CASE 5 --------------------------------------------------------------
  -- Time passes by moving the order's own times back, 30 seconds a tick.
  perform pg_temp.mk('whole', 'online', null, null);
  update public.orders set created_at = now(), synced_at = now(), updated_at = now();
  for v_m in 1..180 loop
    update public.orders set created_at = created_at - interval '30 seconds',
      synced_at = synced_at - interval '30 seconds', updated_at = updated_at - interval '30 seconds';
    update public.pos_payment_checks set checked_at = checked_at - interval '30 seconds',
      looks = array(select look - interval '30 seconds' from unnest(looks) as look);
    select count(*) into v_n from public.claim_pos_payment_checks(15);
    v_looks := v_looks + v_n;
  end loop;
  perform pg_temp.eq('CASE 5', v_looks::text, '3');

  raise notice 'fewer_lazywait_checks_test: all 5 cases passed';
end $$;

rollback;
