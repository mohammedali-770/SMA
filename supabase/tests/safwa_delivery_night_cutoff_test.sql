-- ============================================================================
-- A branch's nightly delivery cutoff (migration 20270101130000). Rolled back.
--   1. Pauses delivery only, until the next reopening time in Riyadh; pickup and
--      the branch stay open. A repeat changes nothing and logs nothing.
--   2. An untimed pause and a later one are kept; an earlier end is extended.
--   3. The sweep reopens delivery when the time comes.
--   4. No other branch moves; client roles cannot call it; the job is on, for
--      02:30-02:34 Riyadh.
-- ============================================================================
begin;
do $$
declare
  a uuid; o uuid; n int; r record;
  -- An hour from now in Riyadh, and an hour ago (so: tomorrow).
  soon time := date_trunc('minute', (now() at time zone 'Asia/Riyadh') + interval '1 hour')::time;
  past time := date_trunc('minute', (now() at time zone 'Asia/Riyadh') - interval '1 hour')::time;
begin
  insert into public.branches (name_en, name_ar, is_active) values ('Cut A', 'أ', true) returning id into a;
  insert into public.branches (name_en, name_ar, is_active) values ('Cut B', 'ب', true) returning id into o;

  if not public.pause_delivery_until(a, soon) then raise exception 'CASE 1 FAILED: nothing changed'; end if;
  select * into r from public.branches where id = a;
  if not r.delivery_temporarily_closed or not r.is_active or not r.pickup_enabled
     or r.delivery_closed_until not between now() + interval '58 minutes' and now() + interval '1 hour' then
    raise exception 'CASE 1 FAILED: %', to_jsonb(r); end if;
  if public.pause_delivery_until(a, soon) then raise exception 'CASE 1 FAILED: the repeat changed it'; end if;
  select count(*) into n from public.branch_delivery_events
   where branch_id = a and action = 'delivery_paused' and reason_code = 'other' and source = 'automatic';
  if n <> 1 then raise exception 'CASE 1 FAILED: % events', n; end if;

  if not public.pause_delivery_until(a, past) then raise exception 'CASE 2 FAILED: earlier end not extended'; end if;
  select delivery_closed_until into r from public.branches where id = a;
  if r.delivery_closed_until not between now() + interval '22 hours 58 minutes' and now() + interval '23 hours' then
    raise exception 'CASE 2 FAILED: until %', r.delivery_closed_until; end if;
  if public.pause_delivery_until(a, soon) then raise exception 'CASE 2 FAILED: a later end was shortened'; end if;
  update public.branches set delivery_closed_until = null where id = a;
  if public.pause_delivery_until(a, soon) then raise exception 'CASE 2 FAILED: an untimed pause was given an end'; end if;

  update public.branches set delivery_closed_until = now() - interval '1 second' where id = a;
  perform public.branch_availability_sweep();
  if (select delivery_temporarily_closed from public.branches where id = a) then
    raise exception 'CASE 3 FAILED: not reopened'; end if;

  if (select delivery_temporarily_closed from public.branches where id = o) then
    raise exception 'CASE 4 FAILED: another branch moved'; end if;
  if has_function_privilege('anon', 'public.pause_delivery_until(uuid, time)', 'execute')
     or has_function_privilege('authenticated', 'public.pause_delivery_until(uuid, time)', 'execute') then
    raise exception 'CASE 4 FAILED: a client role can call it'; end if;
  if (timestamptz '2027-01-01 23:30+00' at time zone 'Asia/Riyadh')::time <> '02:30'
     or not exists (select 1 from cron.job where jobname = 'safwa-delivery-night-cutoff'
                     and schedule = '30-34 23 * * *' and active and command like '%''11:30''%') then
    raise exception 'CASE 4 FAILED: the job'; end if;
  raise notice 'ALL CASES PASSED';
end $$;
rollback;
