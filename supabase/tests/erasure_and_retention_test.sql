-- ============================================================================
-- Erasure and retention (migration 20261216120000_erasure_and_retention,
-- audit item 22).
--
--   A. Erasure clears the POS error text and the comp audit reason.
--      A1  a free-text sync_last_error becomes 'cleared_on_account_erasure';
--          a code our worker wrote is kept; a NULL stays NULL; another
--          customer's text is untouched; the summary counts it.
--      A2  the comp audit reason is cleared on rows matched by account and by
--          number, the number is still removed, the row is kept, and a row
--          about someone else keeps its reason.
--      A3  a second erasure changes nothing more.
--   B. Checkout attempts lose their personal copy after 90 days.
--      B1  an old consumed attempt is cleared: note, name, number, address and
--          item notes gone; amounts, lines and coupon kept; stamped.
--      B2  kept: a recent attempt; an old attempt with an open ('initiated')
--          payment; an old expired attempt whose failed payment is inside the
--          24-hour capture grace; an old pending_payment attempt whose window
--          closed less than 90 days ago.
--      B3  cleared: an old pending_payment attempt whose window closed more
--          than 90 days ago, with no open payment.
--      B4  the batch limit holds, oldest first; a second run clears nothing
--          already cleared.
--      B5  not client-callable; the job is scheduled.
--   C. The database size is watched.
--      C1  with the default cap the card reads healthy and nothing is raised.
--      C2  with a cap below the database's size the card reads degraded, a
--          WARNING attention item appears, the alert engine raises
--          database_jobs:database_size, and the card's own state and the
--          platform's overall state do not move.
--
-- Everything is rolled back.
-- ============================================================================
begin;

do $$
declare
  v_a uuid := gen_random_uuid();
  v_b uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, phone, phone_confirmed_at) values
    (v_a, 'er-a@example.invalid', '966500000971', now()),
    (v_b, 'er-b@example.invalid', '966500000972', now());
  perform set_config('er.a', v_a::text, false);
  perform set_config('er.b', v_b::text, false);
end $$;

create or replace function pg_temp.mk_order(p_cust uuid, p_err text) returns uuid
language plpgsql as $$
declare v uuid;
begin
  insert into public.orders (customer_id, branch_id, order_type, subtotal, total,
                             customer_name, customer_phone, notes, sync_last_error, status)
  values (p_cust, 'b0000000-0000-0000-0000-000000000001', 'pickup', 10, 10,
          'Er Test', '+966500000971', 'ring twice', p_err, 'delivered')
  returning id into v;
  return v;
end $$;

-- ===========================================================================
-- A1. The POS error text.
-- ===========================================================================
do $$
declare
  a uuid := current_setting('er.a')::uuid;
  b uuid := current_setting('er.b')::uuid;
  o_free uuid := pg_temp.mk_order(a, 'Customer Er Test 0500000971: invalid customer_name');
  o_code uuid := pg_temp.mk_order(a, 'client_error_422');
  o_amb  uuid := pg_temp.mk_order(a, 'ambiguous_create_order (timeout)');
  o_null uuid := pg_temp.mk_order(a, null);
  o_oth  uuid := pg_temp.mk_order(b, 'Customer Someone Else not found');
  v_sum  jsonb;
begin
  v_sum := public.anonymize_account_data(a);
  if (select sync_last_error from public.orders where id = o_free) is distinct from 'cleared_on_account_erasure' then
    raise exception 'CASE A1 FAILED: free POS text was not cleared';
  end if;
  if (select sync_last_error from public.orders where id = o_code) is distinct from 'client_error_422'
     or (select sync_last_error from public.orders where id = o_amb) is distinct from 'ambiguous_create_order (timeout)' then
    raise exception 'CASE A1 FAILED: a worker code was rewritten';
  end if;
  if (select sync_last_error from public.orders where id = o_null) is not null then
    raise exception 'CASE A1 FAILED: a NULL error was filled';
  end if;
  if (select sync_last_error from public.orders where id = o_oth) is distinct from 'Customer Someone Else not found' then
    raise exception 'CASE A1 FAILED: another customer''s order was touched';
  end if;
  if (select customer_name from public.orders where id = o_free) is not null then
    raise exception 'CASE A1 FAILED: the existing name clearing stopped';
  end if;
  if (v_sum ->> 'pos_error_texts_cleared')::int is distinct from 1 then
    raise exception 'CASE A1 FAILED: summary pos_error_texts_cleared = %', v_sum ->> 'pos_error_texts_cleared';
  end if;
  raise notice 'CASE A1 ok: free POS text cleared, codes kept, summary %', v_sum ->> 'pos_error_texts_cleared';
end $$;

-- ===========================================================================
-- A2 / A3. The comp audit reason.
-- ===========================================================================
do $$
declare
  a uuid := current_setting('er.a')::uuid;
  b uuid := current_setting('er.b')::uuid;
  r_acct  bigint;
  r_phone bigint;
  r_other bigint;
  v_sum   jsonb;
begin
  insert into public.comp_member_audit (target_user_id, target_phone, was_active, now_active, reason)
    values (a, null, false, true, 'Er Test left the company') returning id into r_acct;
  insert into public.comp_member_audit (target_user_id, target_phone, was_active, now_active, reason)
    values (null, '0500000971', true, false, 'number belongs to Er Test') returning id into r_phone;
  insert into public.comp_member_audit (target_user_id, target_phone, was_active, now_active, reason)
    values (b, '+966500000972', false, true, 'someone else entirely') returning id into r_other;

  v_sum := public.anonymize_account_data(a);

  if (select reason from public.comp_member_audit where id = r_acct) is distinct from 'cleared on account erasure'
     or (select reason from public.comp_member_audit where id = r_phone) is distinct from 'cleared on account erasure' then
    raise exception 'CASE A2 FAILED: a reason about the erased customer survived';
  end if;
  if (select target_phone from public.comp_member_audit where id = r_phone) is not null then
    raise exception 'CASE A2 FAILED: the number was not removed';
  end if;
  if (select count(*) from public.comp_member_audit where id in (r_acct, r_phone)) <> 2 then
    raise exception 'CASE A2 FAILED: an audit row was deleted';
  end if;
  if (select reason from public.comp_member_audit where id = r_other) is distinct from 'someone else entirely'
     or (select target_phone from public.comp_member_audit where id = r_other) is null then
    raise exception 'CASE A2 FAILED: another customer''s audit row was touched';
  end if;
  if (v_sum ->> 'comp_audit_reasons_cleared')::int is distinct from 2
     or (v_sum ->> 'comp_audit_phones_cleared')::int is distinct from 1 then
    raise exception 'CASE A2 FAILED: summary %', v_sum;
  end if;

  v_sum := public.anonymize_account_data(a);
  if (v_sum ->> 'comp_audit_reasons_cleared')::int <> 0 or (v_sum ->> 'pos_error_texts_cleared')::int <> 0 then
    raise exception 'CASE A3 FAILED: a second erasure changed more: %', v_sum;
  end if;
  raise notice 'CASE A2/A3 ok: reasons cleared by account and number, rows kept, idempotent';
end $$;

-- ===========================================================================
-- B. Checkout attempts.
-- ===========================================================================
create or replace function pg_temp.mk_session(p_status text, p_age interval, p_expires_ago interval)
returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into public.checkout_sessions (customer_id, status, order_type, branch_id, notes, snapshot,
                                        subtotal, total, coupon_code, created_at, expires_at)
  values (current_setting('er.b')::uuid, p_status, 'pickup', 'b0000000-0000-0000-0000-000000000001',
          'leave at the gate',
          jsonb_build_object('customer_name', 'Er B', 'customer_phone', '+966500000972',
            'total', 25, 'coupon_code', 'X10',
            'address_snapshot', jsonb_build_object('label', 'Home', 'latitude', 24.7),
            'items', jsonb_build_array(jsonb_build_object('product_id', 'p1', 'quantity', 1,
                                                          'note', 'no onions, call 0500000972'))),
          25, 25, 'X10', now() - p_age, now() - p_expires_ago)
  returning id into v;
  return v;
end $$;

do $$
declare
  s_old      uuid := pg_temp.mk_session('consumed', interval '120 days', interval '119 days');
  s_recent   uuid := pg_temp.mk_session('expired', interval '30 days', interval '29 days');
  s_open_pay uuid := pg_temp.mk_session('expired', interval '100 days', interval '99 days');
  s_grace    uuid := pg_temp.mk_session('expired', interval '100 days', interval '99 days');
  s_pend_new uuid := pg_temp.mk_session('pending_payment', interval '100 days', interval '30 days');
  s_pend_old uuid := pg_temp.mk_session('pending_payment', interval '200 days', interval '199 days');
  v_res  jsonb;
  v_snap jsonb;
begin
  -- An attempt opened 99 days ago and never settled: outside the 24-hour
  -- capture grace, so only the open-attempt rule keeps it (a captured one the
  -- reconcile sweep would still finalise from this snapshot).
  insert into public.payment_records (checkout_session_id, provider, status, amount, created_at, expires_at)
    values (s_open_pay, 'moyasar', 'initiated', 25, now() - interval '99 days', now() - interval '99 days');
  insert into public.payment_records (checkout_session_id, provider, status, amount, expires_at)
    values (s_grace, 'moyasar', 'failed', 25, now() - interval '2 hours');

  v_res := public.prune_checkout_session_personal_data();
  if (v_res ->> 'sessions_cleared')::int <> 2 then
    raise exception 'CASE B FAILED: expected 2 cleared, got %', v_res;
  end if;

  -- B1
  select snapshot into v_snap from public.checkout_sessions where id = s_old;
  if (select notes from public.checkout_sessions where id = s_old) is not null
     or v_snap -> 'customer_name' <> 'null'::jsonb
     or v_snap -> 'customer_phone' <> 'null'::jsonb
     or v_snap -> 'address_snapshot' <> 'null'::jsonb
     or v_snap -> 'items' -> 0 -> 'note' <> 'null'::jsonb then
    raise exception 'CASE B1 FAILED: personal data survived: %', v_snap;
  end if;
  if (v_snap ->> 'total')::numeric <> 25 or v_snap ->> 'coupon_code' <> 'X10'
     or v_snap -> 'items' -> 0 ->> 'product_id' <> 'p1'
     or (select total from public.checkout_sessions where id = s_old) <> 25
     or (select personal_data_cleared_at from public.checkout_sessions where id = s_old) is null then
    raise exception 'CASE B1 FAILED: financial content moved or no stamp';
  end if;

  -- B2
  if exists (select 1 from public.checkout_sessions
              where id in (s_recent, s_open_pay, s_grace, s_pend_new)
                and (personal_data_cleared_at is not null or notes is null
                     or snapshot ->> 'customer_name' is null)) then
    raise exception 'CASE B2 FAILED: an attempt that must be kept was cleared';
  end if;

  -- B3
  if (select personal_data_cleared_at from public.checkout_sessions where id = s_pend_old) is null then
    raise exception 'CASE B3 FAILED: a long-dead pending_payment attempt was kept';
  end if;

  -- B4: a second run finds nothing; the batch limit holds, oldest first.
  if (public.prune_checkout_session_personal_data() ->> 'sessions_cleared')::int <> 0 then
    raise exception 'CASE B4 FAILED: a second run cleared again';
  end if;
  perform pg_temp.mk_session('cancelled', interval '95 days', interval '94 days');
  perform pg_temp.mk_session('cancelled', interval '300 days', interval '299 days');
  v_res := public.prune_checkout_session_personal_data(1);
  if (v_res ->> 'sessions_cleared')::int <> 1
     or not exists (select 1 from public.checkout_sessions
                     where created_at < now() - interval '299 days'
                       and status = 'cancelled' and personal_data_cleared_at is not null)
     or exists (select 1 from public.checkout_sessions
                 where created_at between now() - interval '96 days' and now() - interval '94 days'
                   and status = 'cancelled' and personal_data_cleared_at is not null) then
    raise exception 'CASE B4 FAILED: batch of 1 did not take the oldest: %', v_res;
  end if;
  raise notice 'CASE B1-B4 ok';
end $$;

do $$
begin
  -- B5
  if has_function_privilege('anon', 'public.prune_checkout_session_personal_data(integer)', 'execute')
     or has_function_privilege('authenticated', 'public.prune_checkout_session_personal_data(integer)', 'execute') then
    raise exception 'CASE B5 FAILED: a client role can run the prune';
  end if;
  if (select count(*) from cron.job where jobname = 'checkout-personal-data-prune'
        and schedule = '25 1 * * *') <> 1 then
    raise exception 'CASE B5 FAILED: the job is not scheduled';
  end if;
  raise notice 'CASE B5 ok';
end $$;

-- ===========================================================================
-- C. Database size.
-- ===========================================================================
do $$
declare
  v_snap jsonb;
  v_card jsonb;
  v_before_state text;
  v_before_overall text;
  v_conds jsonb;
begin
  -- C1
  v_snap := public.operations_health_snapshot_internal();
  select x into v_card from jsonb_array_elements(v_snap -> 'systems') x where x ->> 'id' = 'database_jobs';
  if v_card -> 'details' ->> 'database_size_state' <> 'healthy'
     or (v_card -> 'details' ->> 'database_size_cap_mb')::int <> 8192
     or (v_card -> 'details' ->> 'database_size_mb')::int <= 0 then
    raise exception 'CASE C1 FAILED: %', v_card -> 'details';
  end if;
  if exists (select 1 from jsonb_array_elements(v_snap -> 'attention') a where a ->> 'code' = 'DATABASE_SIZE_NEAR_CAP') then
    raise exception 'CASE C1 FAILED: a healthy size raised an attention item';
  end if;
  v_before_state := v_card ->> 'state';
  v_before_overall := v_snap ->> 'overall_state';

  -- C2: a cap below the size. The CHECK's floor is 100 MB, above this test
  -- database, so it is lifted inside this rolled-back transaction.
  alter table public.operations_alert_settings drop constraint operations_alert_settings_database_size_cap_ck;
  update public.operations_alert_settings set database_size_cap_bytes = 1048576 where id;
  v_snap := public.operations_health_snapshot_internal();
  select x into v_card from jsonb_array_elements(v_snap -> 'systems') x where x ->> 'id' = 'database_jobs';
  if v_card -> 'details' ->> 'database_size_state' <> 'degraded'
     or (v_card -> 'details' ->> 'database_size_percent')::numeric < 80 then
    raise exception 'CASE C2 FAILED: %', v_card -> 'details';
  end if;
  if (v_card ->> 'state') is distinct from v_before_state
     or (v_snap ->> 'overall_state') is distinct from v_before_overall then
    raise exception 'CASE C2 FAILED: the size moved the card or the platform state';
  end if;
  if not exists (select 1 from jsonb_array_elements(v_snap -> 'attention') a
                  where a ->> 'code' = 'DATABASE_SIZE_NEAR_CAP' and a ->> 'severity' = 'warning'
                    and a ->> 'subsystem' = 'database_jobs') then
    raise exception 'CASE C2 FAILED: no warning attention item';
  end if;
  v_conds := public.operations_alerts_derive(v_snap, '{}'::jsonb);
  if (select count(*) from jsonb_array_elements(v_conds) c
       where c ->> 'fingerprint' = 'database_jobs:database_size'
         and c ->> 'severity' = 'warning') <> 1 then
    raise exception 'CASE C2 FAILED: the alert engine did not raise the size warning: %', v_conds;
  end if;
  raise notice 'CASE C1/C2 ok';
end $$;

rollback;
