-- ============================================================================
-- Post-order messages (migration 20261222120000).
--
-- HERMETIC: everything is rolled back; net.http_post is the harness's queue, so
-- "sent" below means one row in it.
--   1. The trigger queues once, on the move to delivered, 90 minutes after payment;
--      not for an old payment, another status, or an order with no customer.
--   2. The driver posts only what is due, not early, not after 2 hours, not twice.
--   3. The claim needs the live token and works once.
--   4. The sequence: app, survey, Google, thanks. A message that reached nobody
--      does not count; a branch with no link sends thanks and the link next time.
--   5. A cancelled order or a customer who asked to be erased gets nothing.
--   6. The survey: own completed order only, once, 1 to 3; staff-only summary.
--   7. The review link: own order only; only a Google address can be stored.
-- ============================================================================
begin;

create temp table t (k text primary key, id uuid);
grant select on t to authenticated;

do $$
declare
  v_c1 uuid := gen_random_uuid();
  v_c2 uuid := gen_random_uuid();
  v_b  uuid; v_b2 uuid; v_o uuid; v_j jsonb; v_tok uuid; v_n bigint; v_i int; v_t text;
  v_seen text[] := '{}';
begin
  if not exists (select 1 from vault.secrets where name = 'lazywait_sync_project_url') then
    perform vault.create_secret('https://project.example', 'lazywait_sync_project_url');
  end if;
  update public.integration_settings set enabled = true where provider_type = 'push';
  insert into auth.users (id) values (v_c1), (v_c2);
  insert into public.branches (name_en, name_ar, google_review_url)
    values ('With link', 'سبايسي ميل - الجش', 'https://search.google.com/local/writereview?placeid=X') returning id into v_b;
  insert into public.branches (name_en, name_ar) values ('No link', 'بلا رابط') returning id into v_b2;
  insert into t values ('c1', v_c1), ('c2', v_c2);

  set local session_replication_role = replica;
  for v_i in 1..9 loop
    v_o := gen_random_uuid();
    insert into public.orders (id, order_number, customer_id, branch_id, order_type, subtotal, total,
                               payment_method, payment_status, status, paid_at)
    values (v_o, 'FU-' || v_i,
            case v_i when 8 then null when 9 then v_c2 else v_c1 end,
            case when v_i = 3 then v_b2 else v_b end,
            'pickup', 10, 10, 'cash', 'paid', 'received',
            now() - case v_i when 7 then interval '4 hours' when 6 then interval '10 minutes'
                    else interval '91 minutes' end);
    insert into t values ('o' || v_i, v_o);
  end loop;
  set local session_replication_role = origin;

  -- 1
  update public.orders set status = 'preparing' where id = (select id from t where k = 'o1');
  select count(*) into v_n from public.order_follow_ups;
  assert v_n = 0, '1: another status queued a message';
  update public.orders set status = 'delivered' where id in (select id from t where k like 'o%');
  select string_agg(t.k, ',' order by t.k) into v_t from public.order_follow_ups f join t on t.id = f.order_id;
  assert v_t = 'o1,o2,o3,o4,o5,o6,o9', '1: queued ' || coalesce(v_t, 'nothing');
  assert (select due_at = now() + interval '80 minutes' from public.order_follow_ups f join t on t.id = f.order_id where k = 'o6'),
    '1: a message is due 90 minutes after payment';

  -- 2. Only o1 due; the others are held back so the order of sending is fixed.
  update public.order_follow_ups set due_at = now() + interval '1 day' where order_id <> (select id from t where k = 'o1');
  delete from net.http_request_queue;
  assert public.run_order_follow_ups() = 1, '2: one is due';
  assert public.run_order_follow_ups() = 0, '2: posted twice';
  select count(*) into v_n from net.http_request_queue;
  assert v_n = 1, '2: posts ' || v_n;
  update public.order_follow_ups set dispatched_at = now() - interval '6 minutes' where state = 'dispatched';
  assert public.run_order_follow_ups() = 1, '2: an unclaimed one is retried';
  update public.order_follow_ups set due_at = now() - interval '3 hours', dispatched_at = now() - interval '6 minutes' where state = 'dispatched';
  assert public.run_order_follow_ups() = 0, '2: an old one is left alone';
  update public.integration_settings set enabled = false where provider_type = 'push';
  update public.order_follow_ups set due_at = now(), state = 'pending' where state = 'dispatched';
  assert public.run_order_follow_ups() = 0, '2: the master switch is off';
  update public.integration_settings set enabled = true where provider_type = 'push';

  -- 3 + 4. Expected per order. o1 reaches nobody first, so o2 starts over.
  v_i := 0;
  for v_o, v_t in select id, k from t where k in ('o1','o2','o3','o4','o5','o6') order by k loop
    update public.order_follow_ups set due_at = now(), state = 'pending' where order_id = v_o;
    assert public.run_order_follow_ups() = 1, '4: due ' || v_t;
    select token into v_tok from public.order_follow_ups where order_id = v_o;
    assert public.claim_order_follow_up(v_o, gen_random_uuid()) is null, '3: a wrong token claimed';
    v_j := public.claim_order_follow_up(v_o, v_tok);
    assert public.claim_order_follow_up(v_o, v_tok) is null, '3: claimed twice';
    assert v_j ->> 'customer_id' = v_c1::text, '4: customer';
    v_seen := v_seen || (v_j ->> 'step');
    if v_t = 'o6' then assert v_j ->> 'branch_ar' = 'الجش', '4: branch name ' || (v_j ->> 'branch_ar'); end if;
    if v_t = 'o1' then
      assert public.finish_order_follow_up(v_o, v_tok, 'no_targets'), '4: finish';
    else
      assert public.finish_order_follow_up(v_o, v_tok, 'sent'), '4: finish';
    end if;
    assert not public.finish_order_follow_up(v_o, v_tok, 'sent'), '3: finished twice';
  end loop;
  -- o3 is the survey, and o4 the link. A branch with no link is covered next.
  assert v_seen = array['rate_app','rate_app','survey','google_review','thanks','thanks'], '4: ' || v_seen::text;

  update public.order_follow_ups set step = 'thanks' where step = 'google_review';
  update public.orders set branch_id = v_b2 where id = (select id from t where k = 'o6');
  for v_t in select unnest(array['o6','o5']) loop
    select id into v_o from t where k = v_t;
    update public.order_follow_ups set due_at = now(), state = 'pending' where order_id = v_o;
    perform public.run_order_follow_ups();
    select token into v_tok from public.order_follow_ups where order_id = v_o;
    v_j := public.claim_order_follow_up(v_o, v_tok);
    assert v_j ->> 'step' = case v_t when 'o6' then 'thanks' else 'google_review' end, '4: no link ' || v_t || (v_j ->> 'step');
    perform public.finish_order_follow_up(v_o, v_tok, 'sent');
  end loop;

  -- 5
  select id into v_o from t where k = 'o9';
  insert into public.account_deletion_requests (user_id, status) values (v_c2, 'queued');
  update public.order_follow_ups set due_at = now() where order_id = v_o;
  perform public.run_order_follow_ups();
  select token into v_tok from public.order_follow_ups where order_id = v_o;
  assert public.claim_order_follow_up(v_o, v_tok) is null, '5: messaged a customer leaving';
  assert (select state = 'skipped' from public.order_follow_ups where order_id = v_o), '5: not closed';
  delete from public.account_deletion_requests where user_id = v_c2;
  set local session_replication_role = replica;
  update public.orders set status = 'cancelled' where id = v_o;
  set local session_replication_role = origin;
  update public.order_follow_ups set state = 'dispatched' where order_id = v_o;
  assert public.claim_order_follow_up(v_o, v_tok) is null, '5: messaged about a cancelled order';

  -- 7
  begin
    update public.branches set google_review_url = 'https://evil.example/search.google.com/' where id = v_b;
    assert false, '7: a non-Google address was stored';
  exception when check_violation then null; end;
end $$;

-- 6 + 7 as the customer.
do $$
declare v_state text; v_o1 uuid := (select id from t where k = 'o1'); v_o9 uuid := (select id from t where k = 'o9');
begin
  perform set_config('request.jwt.claim.sub', (select id::text from t where k = 'c1'), true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', (select id from t where k = 'c1'), 'role', 'authenticated')::text, true);
  set local role authenticated;
  assert public.submit_order_survey(v_o1, 3, 2, 1), '6: first answer';
  assert not public.submit_order_survey(v_o1, 1, 1, 1), '6: answered twice';
  begin perform public.submit_order_survey(v_o9, 3, 3, 3); v_state := 'accepted';
  exception when others then v_state := sqlstate; end;
  assert v_state = 'P0002', '6: another customer''s order: ' || v_state;
  begin perform public.submit_order_survey((select id from t where k = 'o2'), 4, 3, 3); v_state := 'accepted';
  exception when others then v_state := sqlstate; end;
  assert v_state = '23514', '6: a rating of 4: ' || v_state;
  begin perform public.admin_order_survey_summary(); v_state := 'accepted';
  exception when others then v_state := sqlstate; end;
  assert v_state = '42501', '6: a customer read the summary: ' || v_state;
  assert public.my_order_review_url(v_o1) like 'https://search.google.com/%', '7: own order';
  assert public.my_order_review_url(v_o9) is null, '7: another customer''s order';
  assert (select count(*) from jsonb_array_elements(public.export_my_data() -> 'orders') o
           where o #>> '{your_survey,food}' = '3') = 1, '6: the data copy has the answers';
  reset role;
end $$;

rollback;
