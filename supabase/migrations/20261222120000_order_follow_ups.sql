-- ===========================================================================
-- After an order: rate the app, a short survey, Google Maps, then thanks
-- (owner request 2026-12-27; docs/ORDER_FOLLOW_UPS.md)
-- ===========================================================================
--
-- One message per order, 90 minutes after it was paid. Which one depends on what
-- the customer has already been sent:
--   first   'rate_app'       rate the app
--   second  'survey'         three one-tap questions
--   third   'google_review'  "enjoy, and rate us on Google Maps"
--   then    'thanks'         "enjoy, how was your order from <branch>?"
--
-- WHAT THIS FILE ADDS:
--   1. branches.google_review_url, filled for the 16 branches from the map links
--      on the owner's website.
--   2. public.order_follow_ups: one row per completed order. Closed to clients.
--   3. queue_order_follow_up(): AFTER UPDATE trigger on orders. A move to
--      'delivered' queues the row; who made the move does not matter.
--   4. run_order_follow_ups(): the cron job 'order-follow-ups' calls it every
--      minute. Created INACTIVE, so applying this file sends nothing.
--   5. claim_order_follow_up() / finish_order_follow_up(): push-dispatch takes a
--      row and closes it.
--   6. public.order_surveys, submit_order_survey(), my_order_review_url() for the
--      app, admin_order_survey_summary() for the console.
--   7. export_my_data() also returns the customer's survey answers. One anchored
--      insertion into the stored body; nothing else in it moves.
--
-- NO SHARED SECRET. Postgres writes a random single-use token on the row and posts
-- it to push-dispatch, which must hand it back to claim the row. A guessed or
-- replayed call claims nothing and so sends nothing.
--
-- AT MOST ONCE. A claimed row is never handed out again, so a crash loses a
-- message rather than repeating it. A row nobody claimed is retried for 2 hours
-- after it was due, then left alone: nobody is asked about last week's dinner.
--
-- WHAT IT DOES NOT DO. It changes no order, completes no order, and moves neither
-- the money path nor admin_set_order_status (asserted below).
--
-- ROLLBACK (safe, immediate):
--   select cron.unschedule('order-follow-ups');
--   drop trigger if exists queue_order_follow_up on public.orders;
-- The tables, functions and column can stay; nothing calls them then.
--
-- Apply by version (CLAUDE.md section 8). Then deploy push-dispatch, then switch the
-- job on, once the app build that handles the taps is the one customers run.

-- ---------------------------------------------------------------------------
-- 0. Preconditions
-- ---------------------------------------------------------------------------
do $pre$
declare
  v_n   integer;
  v_pre jsonb;
begin
  select coalesce(jsonb_object_agg(p.oid::regprocedure::text, md5(pg_get_functiondef(p.oid))), '{}'::jsonb)
    into v_pre
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('place_order', 'compute_order_snapshot', 'admin_set_order_status');
  select count(*) into v_n from jsonb_object_keys(v_pre);
  if v_n <> 3 then raise exception 'PRECONDITION: expected 3 unmoved functions, found %', v_n; end if;
  perform set_config('sma_20261222120000.preimage', v_pre::text, false);
end $pre$;

-- ---------------------------------------------------------------------------
-- 1. Where each branch is reviewed on Google Maps
-- ---------------------------------------------------------------------------
-- The CHECK keeps it a Google address: the app opens whatever is stored here.
alter table public.branches add column google_review_url text
  constraint branches_google_review_url_google check (
    google_review_url ~ '^https://(search\.google\.com|www\.google\.com|maps\.google\.com|maps\.app\.goo\.gl|g\.page)/[^[:space:]]+$'
  );
comment on column public.branches.google_review_url is
  'Google Maps review link of the branch, opened by the app from the third post-order message. Public. Blank means that message is replaced by a plain thank-you.';

update public.branches b
   set google_review_url = 'https://search.google.com/local/writereview?placeid=' || v.place_id
  from (values
    ('Safwa',                  'ChIJoxIecuz5NT4RGGno0iarxFo'),
    ('Awamiyah',               'ChIJ64OTPvz9ST4Rdk93V9xLGyY'),
    ('Awjam',                  'ChIJX9hysEf_NT4RIVHLlZG8fyg'),
    ('Nasserah',               'ChIJu91gZqP_NT4RCeaCnuTTACA'),
    ('Qudaih',                 'ChIJzeJ6SxH_NT4R1QzYCNEuvNI'),
    ('Murooj',                 'ChIJIYC1xFkBSj4R2iOtNdGoF-U'),
    ('Tarout',                 'ChIJ27k-q-sBSj4RJCeWxWgbh0U'),
    ('City Mall',              'ChIJLSnITWgASj4RjONE5KOzjU0'),
    ('Jarodeyah',              'ChIJbYUcH7n_NT4RxyhE4r9hPk0'),
    ('Majedeyah',              'ChIJp_0_yAoASj4RSMN9sE0p7tk'),
    ('Al-Dhahya',              'ChIJW1BgSJQBNj4RLBKvMFMQsRU'),
    ('Al-Zuhur',               'ChIJV0tZLxH-ST4R0NWQGvHrHTU'),
    ('Malath',                 'ChIJvbunpXv_ST4RR1XqMPHLnXc'),
    ('Qurtoba',                'ChIJH4SzEgD_ST4RFEmXW7XqP-M'),
    ('Al Jesh',                'ChIJo7T-gjb_NT4RC8YGJYJKGWg'),
    ('Alshebaily (Az zahraa)', 'ChIJy13yPBX_NT4RuotpTva01Vc')
  ) as v(name_en, place_id)
 where b.name_en = v.name_en;

-- ---------------------------------------------------------------------------
-- 2. One row per completed order
-- ---------------------------------------------------------------------------
create table public.order_follow_ups (
  order_id      uuid primary key references public.orders (id) on delete cascade,
  due_at        timestamptz not null,
  state         text not null default 'pending' constraint order_follow_ups_state_check
                check (state in ('pending', 'dispatched', 'processing', 'sent', 'no_targets', 'failed', 'skipped')),
  step          text constraint order_follow_ups_step_check
                check (step in ('rate_app', 'survey', 'google_review', 'thanks')),
  token         uuid,
  dispatched_at timestamptz,
  finished_at   timestamptz
);
create index order_follow_ups_open_idx on public.order_follow_ups (due_at)
  where state in ('pending', 'dispatched');
comment on table public.order_follow_ups is
  'The post-order message of each completed order: when it is due, which one it was and how it ended. Closed to client roles.';

alter table public.order_follow_ups enable row level security;
revoke all on table public.order_follow_ups from public, anon, authenticated;
grant select on table public.order_follow_ups to service_role;

-- ---------------------------------------------------------------------------
-- 3. A completed order queues its message
-- ---------------------------------------------------------------------------
create function public.queue_order_follow_up()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- An order paid long ago (a backlog completed at once, or a job that was off)
  -- gets no message.
  if new.customer_id is not null
     and coalesce(new.paid_at, now()) > now() - interval '3 hours' then
    insert into public.order_follow_ups (order_id, due_at)
    values (new.id, greatest(now(), coalesce(new.paid_at, now()) + interval '90 minutes'))
    on conflict (order_id) do nothing;
  end if;
  return null;
exception when others then
  -- A message is never worth a failed order update.
  raise warning 'queue_order_follow_up: % %', sqlstate, sqlerrm;
  return null;
end;
$$;
revoke all on function public.queue_order_follow_up() from public, anon, authenticated;
comment on function public.queue_order_follow_up() is
  'Trigger on orders: a move to delivered queues the post-order message for 90 minutes after payment.';

create trigger queue_order_follow_up
  after update of status on public.orders
  for each row
  when (new.status = 'delivered' and old.status is distinct from new.status)
  execute function public.queue_order_follow_up();

-- ---------------------------------------------------------------------------
-- 4. Hand the due rows to push-dispatch
-- ---------------------------------------------------------------------------
create function public.run_order_follow_ups()
returns integer
language plpgsql
security definer
set search_path = public, vault, extensions, net
as $$
declare
  v_url  text;
  v_n    integer := 0;
  v_row  record;
begin
  -- The push master switch is off: leave the rows waiting.
  if not exists (select 1 from public.integration_settings
                  where provider_type = 'push' and enabled) then
    return 0;
  end if;
  select decrypted_secret into v_url
    from vault.decrypted_secrets where name = 'lazywait_sync_project_url';
  if btrim(coalesce(v_url, '')) = '' then return 0; end if;

  for v_row in
    update public.order_follow_ups f
       set state = 'dispatched', token = gen_random_uuid(), dispatched_at = now()
     where f.order_id in (
             select d.order_id from public.order_follow_ups d
              where d.due_at <= now()
                and d.due_at > now() - interval '2 hours'
                and (d.state = 'pending'
                     or (d.state = 'dispatched' and d.dispatched_at < now() - interval '5 minutes'))
              order by d.due_at
              limit 20
              for update skip locked)
    returning f.order_id, f.token
  loop
    perform net.http_post(
      url := rtrim(v_url, '/') || '/functions/v1/push-dispatch',
      headers := jsonb_build_object('Content-Type', 'application/json'),
      body := jsonb_build_object('action', 'order_follow_up', 'orderId', v_row.order_id, 'token', v_row.token),
      timeout_milliseconds := 30000);
    v_n := v_n + 1;
  end loop;
  return v_n;
end;
$$;
revoke all on function public.run_order_follow_ups() from public, anon, authenticated;
grant execute on function public.run_order_follow_ups() to service_role;
comment on function public.run_order_follow_ups() is
  'pg_cron, every minute: one POST to push-dispatch per post-order message that is due. service_role only.';

select cron.schedule('order-follow-ups', '* * * * *', 'select public.run_order_follow_ups();');
select cron.alter_job((select jobid from cron.job where jobname = 'order-follow-ups'), active => false);

-- ---------------------------------------------------------------------------
-- 5. push-dispatch takes one row, and closes it
-- ---------------------------------------------------------------------------
create function public.claim_order_follow_up(p_order_id uuid, p_token uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_customer uuid;
  v_status   public.order_status;
  v_ar       text;
  v_en       text;
  v_url      text;
  v_done     text[];
  v_step     text;
begin
  perform 1 from public.order_follow_ups
    where order_id = p_order_id and token = p_token and state = 'dispatched'
    for update;
  if not found then return null; end if;

  select o.customer_id, o.status, b.name_ar, b.name_en, b.google_review_url
    into v_customer, v_status, v_ar, v_en, v_url
    from public.orders o left join public.branches b on b.id = o.branch_id
   where o.id = p_order_id;

  -- Cancelled since, anonymised, or the customer has asked to be erased.
  if v_customer is null or v_status is distinct from 'delivered'
     or exists (select 1 from public.account_deletion_requests r
                 where r.user_id = v_customer
                   and r.status in ('queued', 'waiting_for_active_order', 'waiting_for_financial_process',
                                    'processing', 'retry_scheduled', 'manual_review')) then
    update public.order_follow_ups set state = 'skipped', finished_at = now() where order_id = p_order_id;
    return null;
  end if;

  -- Two orders of one customer due together must not both be "the first".
  perform pg_advisory_xact_lock(hashtext('order_follow_up'), hashtext(v_customer::text));
  -- Only a message that went out counts, so a customer with no registered phone
  -- starts at the beginning once they have one.
  select coalesce(array_agg(f.step), '{}') into v_done
    from public.order_follow_ups f join public.orders o on o.id = f.order_id
   where o.customer_id = v_customer and f.state in ('processing', 'sent');

  v_step := case
    when not 'rate_app' = any (v_done) then 'rate_app'
    when not 'survey' = any (v_done) then 'survey'
    -- A branch with no link sends the thank-you now and the link next time.
    when not 'google_review' = any (v_done) and v_url is not null then 'google_review'
    else 'thanks' end;

  update public.order_follow_ups set state = 'processing', step = v_step where order_id = p_order_id;
  return jsonb_build_object(
    'step', v_step,
    'customer_id', v_customer,
    -- Some branches are named "Spicy Meal - <place>", which would read twice.
    'branch_ar', regexp_replace(coalesce(v_ar, ''), '^سبايسي ميل\s*-\s*', ''),
    'branch_en', coalesce(v_en, ''));
end;
$$;
revoke all on function public.claim_order_follow_up(uuid, uuid) from public, anon, authenticated;
grant execute on function public.claim_order_follow_up(uuid, uuid) to service_role;
comment on function public.claim_order_follow_up(uuid, uuid) is
  'push-dispatch takes one due post-order message with its single-use token and learns which message it is. Null means send nothing. service_role only.';

create function public.finish_order_follow_up(p_order_id uuid, p_token uuid, p_result text)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_result is null or p_result not in ('sent', 'no_targets', 'failed', 'pending') then
    raise exception 'finish_order_follow_up: unknown result' using errcode = '22023';
  end if;
  -- 'pending' gives the row back: used only when nothing was sent to anybody.
  update public.order_follow_ups
     set state = p_result,
         step = case when p_result = 'pending' then null else step end,
         finished_at = case when p_result = 'pending' then null else now() end
   where order_id = p_order_id and token = p_token and state = 'processing';
  return found;
end;
$$;
revoke all on function public.finish_order_follow_up(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.finish_order_follow_up(uuid, uuid, text) to service_role;
comment on function public.finish_order_follow_up(uuid, uuid, text) is
  'push-dispatch closes a post-order message it claimed. service_role only.';

-- ---------------------------------------------------------------------------
-- 6. The survey and the review link
-- ---------------------------------------------------------------------------
-- Ratings only, 3 = excellent, 2 = good, 1 = poor. No free text, so nothing
-- personal is collected; the link to a person is the order's own customer_id,
-- which account deletion already clears.
create table public.order_surveys (
  order_id   uuid primary key references public.orders (id) on delete cascade,
  food       smallint not null constraint order_surveys_food_check check (food between 1 and 3),
  speed      smallint not null constraint order_surveys_speed_check check (speed between 1 and 3),
  service    smallint not null constraint order_surveys_service_check check (service between 1 and 3),
  created_at timestamptz not null default now()
);
comment on table public.order_surveys is
  'Post-order survey answers, one row per order: 3 excellent, 2 good, 1 poor. Written by submit_order_survey only. Closed to client roles.';
alter table public.order_surveys enable row level security;
revoke all on table public.order_surveys from public, anon, authenticated;
grant select on table public.order_surveys to service_role;

create function public.submit_order_survey(p_order_id uuid, p_food integer, p_speed integer, p_service integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.orders
                  where id = p_order_id and customer_id = auth.uid() and status = 'delivered') then
    raise exception 'survey_order_not_found' using errcode = 'P0002';
  end if;
  insert into public.order_surveys (order_id, food, speed, service)
  values (p_order_id, p_food, p_speed, p_service)
  on conflict (order_id) do nothing;   -- the first answer stands
  return found;
end;
$$;
revoke all on function public.submit_order_survey(uuid, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.submit_order_survey(uuid, integer, integer, integer) to authenticated, service_role;
comment on function public.submit_order_survey(uuid, integer, integer, integer) is
  'The signed-in customer answers the survey of their own completed order, once. False when it was already answered.';

-- A function, not a read of branches: a closed branch is hidden from customers,
-- and these messages often arrive after closing time.
create function public.my_order_review_url(p_order_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select b.google_review_url
    from public.orders o join public.branches b on b.id = o.branch_id
   where o.id = p_order_id and o.customer_id = auth.uid()
$$;
revoke all on function public.my_order_review_url(uuid) from public, anon, authenticated;
grant execute on function public.my_order_review_url(uuid) to authenticated, service_role;
comment on function public.my_order_review_url(uuid) is
  'Google Maps review link of the branch of one of the caller''s own orders.';

create function public.admin_order_survey_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not public.is_staff() then
    raise exception 'Only staff may read survey results' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.responses desc, x.branch_id)
      from (select o.branch_id,
                   count(*) as responses,
                   round(avg(s.food), 2) as food,
                   round(avg(s.speed), 2) as speed,
                   round(avg(s.service), 2) as service
              from public.order_surveys s join public.orders o on o.id = s.order_id
             group by o.branch_id) x
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.admin_order_survey_summary() from public, anon, authenticated;
grant execute on function public.admin_order_survey_summary() to authenticated, service_role;
comment on function public.admin_order_survey_summary() is
  'Survey answers per branch: how many, and the average of each question out of 3. is_staff() enforced inside.';

-- ---------------------------------------------------------------------------
-- 7. The customer's own data copy includes their answers
-- ---------------------------------------------------------------------------
do $export$
declare
  c_anchor constant text := '''points_redeemed'', o.loyalty_points_redeemed,';
  v_def    text := pg_get_functiondef('public.export_my_data()'::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, c_anchor, ''))) / length(c_anchor) <> 1 then
    raise exception 'PRECONDITION: the export_my_data anchor is not there exactly once';
  end if;
  execute replace(v_def, c_anchor, c_anchor || '
        -- Out of 3. Null when the survey was not answered (20261222120000).
        ''your_survey'', (
          select jsonb_build_object(''food'', q.food, ''speed'', q.speed,
                                    ''service'', q.service, ''at'', q.created_at)
            from public.order_surveys q where q.order_id = o.id
        ),');
end $export$;

-- ---------------------------------------------------------------------------
-- 8. Verification: the outcome, not the statement
-- ---------------------------------------------------------------------------
do $verify$
declare
  v_job  record;
  v_n    integer;
  v_pre  jsonb;
  v_role text;
  v_sig  text;
  r      record;
begin
  select schedule, active, btrim(command) as command into v_job
    from cron.job where jobname = 'order-follow-ups';
  if v_job.schedule is distinct from '* * * * *' or v_job.active is distinct from false
     or v_job.command is distinct from 'select public.run_order_follow_ups();' then
    raise exception 'VERIFY: unexpected job (% / % / %)', v_job.schedule, v_job.active, v_job.command;
  end if;

  foreach v_role in array array['anon', 'authenticated'] loop
    foreach v_sig in array array['public.order_follow_ups', 'public.order_surveys'] loop
      if has_table_privilege(v_role, v_sig, 'select, insert, update, delete') then
        raise exception 'VERIFY: % can reach %', v_role, v_sig;
      end if;
    end loop;
    foreach v_sig in array array['public.queue_order_follow_up()',
                                 'public.run_order_follow_ups()',
                                 'public.claim_order_follow_up(uuid, uuid)',
                                 'public.finish_order_follow_up(uuid, uuid, text)'] loop
      if has_function_privilege(v_role, v_sig, 'execute') then
        raise exception 'VERIFY: % can execute %', v_role, v_sig;
      end if;
    end loop;
  end loop;
  foreach v_sig in array array['public.submit_order_survey(uuid, integer, integer, integer)',
                               'public.my_order_review_url(uuid)',
                               'public.admin_order_survey_summary()',
                               'public.export_my_data()'] loop
    if has_function_privilege('anon', v_sig, 'execute')
       or has_function_privilege('authenticated', v_sig, 'execute') is distinct from true then
      raise exception 'VERIFY: wrong grants on %', v_sig;
    end if;
  end loop;
  foreach v_sig in array array['public.claim_order_follow_up(uuid, uuid)',
                               'public.finish_order_follow_up(uuid, uuid, text)'] loop
    if has_function_privilege('service_role', v_sig, 'execute') is distinct from true then
      raise exception 'VERIFY: service_role cannot execute %', v_sig;
    end if;
  end loop;

  -- CALLED, not only stored: a plpgsql body is not name-resolved at creation.
  if public.claim_order_follow_up(gen_random_uuid(), gen_random_uuid()) is not null then
    raise exception 'VERIFY: an unknown row was claimed';
  end if;
  if public.finish_order_follow_up(gen_random_uuid(), gen_random_uuid(), 'sent') then
    raise exception 'VERIFY: an unknown row was finished';
  end if;
  select count(*) into v_n from public.order_follow_ups;
  if v_n <> 0 then raise exception 'VERIFY: applying this queued % messages', v_n; end if;

  v_pre := nullif(current_setting('sma_20261222120000.preimage', true), '')::jsonb;
  if v_pre is null then raise exception 'VERIFY: the pre-images were not recorded'; end if;
  for r in
    select pre.key as sig, pre.value as h, md5(pg_get_functiondef(p.oid)) as now_h
      from jsonb_each_text(v_pre) pre
      left join pg_proc p on p.oid::regprocedure::text = pre.key
  loop
    if r.now_h is distinct from r.h then
      raise exception 'VERIFY: % moved (% -> %)', r.sig, r.h, coalesce(r.now_h, 'NULL');
    end if;
  end loop;
end $verify$;
