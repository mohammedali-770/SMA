-- ---------------------------------------------------------------------------
-- Supabase-shaped prerequisites for a plain PostGIS Postgres.
--
-- The migration chain is written against a Supabase database: it assumes the
-- `anon` / `authenticated` / `service_role` roles exist, that `auth.uid()`
-- resolves the caller, and that `cron` and `net` are available. A stock
-- Postgres image has none of that, so CI recreates the SMALLEST surface the
-- chain and the test suites actually touch — nothing more.
--
-- WHAT THIS IS NOT. It is not a Supabase emulator and must never grow into
-- one. Everything here is derived from a grep of what the migrations and tests
-- reference; if a migration starts using something new, this file should fail
-- loudly rather than quietly approximate it.
--
-- FIDELITY NOTE. Two things are deliberately faked and therefore NOT covered
-- by this harness:
--   * `cron.schedule` records a row instead of scheduling anything. Nothing
--     ever fires. Tests that assert a job ROW exists are meaningful; a test
--     that asserted a job RAN would be meaningless here.
--   * `net.http_post` records the call and returns an id. No HTTP leaves the
--     container — which is also what makes the suite safe to run in CI.
-- Both are recorded in tables so a test can assert what WOULD have been
-- scheduled or sent.
-- ---------------------------------------------------------------------------

\set ON_ERROR_STOP on

-- ---------------------------------------------------------------------------
-- 1. Roles. NOLOGIN: the suites reach them with `set local role`, never by
--    connecting as them.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end $$;

-- The suites run as the bootstrap superuser and switch with `set local role`,
-- which requires membership.
grant anon, authenticated, service_role to current_user;

-- ---------------------------------------------------------------------------
-- 1b. Supabase's project-level DEFAULT PRIVILEGES.
--
-- WHY THIS IS HERE, added 2026-09-16. Without it the harness is MORE SECURE
-- than Production, which makes it unable to fail on the one class of defect it
-- would most want to catch.
--
-- A live `pg_default_acl` read shows this project carries, from both `postgres`
-- and `supabase_admin`:
--
--     alter default privileges in schema public
--       grant all on tables to anon, authenticated, service_role;
--
-- So every table a migration creates in `public` starts life with `arwdDxtm`
-- for `anon` — insert, update, delete, truncate, references and trigger — none
-- of which any migration in this repository ever granted. That is why
-- `20260919120000_security_audit_db_hardening` had to revoke those writes from
-- `branch_product_availability` and `branch_modifier_availability`, and why a
-- new table that does not `revoke all` first silently re-opens the same hole.
--
-- A harness without this line replays every such migration onto a database
-- where the grants never existed, so a grant assertion in either the migration
-- or a suite passes vacuously. Adding it means those assertions can fail, which
-- is the only thing that makes them evidence.
--
-- RLS still default-denies, exactly as in Production, so this does not make the
-- harness permissive in any way that matters to the other suites — it makes it
-- FAITHFUL.
--
-- TABLES, FUNCTIONS AND SEQUENCES — all three, as of 2026-09-20. The note that
-- stood here said tables only and called modelling the other two "the honest
-- end state ... not this change's to make", leaving it for its own change.
-- THIS IS THAT CHANGE, and what finally motivated it is worth recording,
-- because the gap had a cost.
--
-- `20260927120000_admin_push_subscriptions` revoked its three SECURITY DEFINER
-- RPCs `from public` alone. On a harness with no FUNCTION default privilege
-- that is indistinguishable from `from public, anon`, so the chain was green,
-- the paired suite was green, CI was green — and the file's own assertion 5.5
-- REFUSED THE APPLY against Production, because `anon` held EXECUTE by default
-- ACL and the revoke never named it. A harness that is more permissive than
-- Production hides a hole; one that is STRICTER, as this was, hides a bug and
-- spends an owner's approval to find it.
--
-- Read live from `pg_default_acl` on 2026-09-19, from both `postgres` and
-- `supabase_admin`, for schema `public`:
--
--     tables     arwdDxtm  to anon, authenticated, service_role
--     functions  X         to anon, authenticated, service_role
--     sequences  rwU       to anon, authenticated, service_role
--
-- So every function a migration creates starts EXECUTABLE BY anon, and only an
-- explicit `revoke ... from anon` closes it. 85 of the 89 `revoke all on
-- function` statements in this tree already say `public, anon`; the outliers
-- are what this models.
--
-- WIDENING THIS REQUIRED CORRECTING A SUITE, and the correction is real rather
-- than a concession. 8 of `operations_alerts_digest_test.sql`'s 13 `"svc"`
-- expectations said `service_role` cannot execute a function that Production
-- grants it — measured live 2026-09-19: all 13 are `svc=true`. Those migrations
-- write `revoke all ... from public, anon` and never name `service_role`, so
-- the suite never described Production on that column and passed only because
-- this harness was stricter than the real database. The `anon` column, the one
-- that matters, was correct throughout and is unchanged.
--
-- RLS still default-denies, exactly as in Production, so this does not make the
-- harness permissive in any way that matters — it makes it FAITHFUL.
-- ---------------------------------------------------------------------------
alter default privileges in schema public
  grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public
  grant execute on functions to anon, authenticated, service_role;
alter default privileges in schema public
  grant all on sequences to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Schemas the chain installs into or references.
-- ---------------------------------------------------------------------------
create schema if not exists auth;
create schema if not exists extensions;
create schema if not exists storage;
create schema if not exists vault;
create schema if not exists cron;
create schema if not exists net;

grant usage on schema extensions to anon, authenticated, service_role;
grant usage on schema auth        to anon, authenticated, service_role;

-- pgcrypto must live in `extensions`, as it does on Supabase: the account-
-- deletion scheduler calls `extensions.digest(...)` fully qualified. Creating
-- it here rather than letting the chain's own
-- `create extension if not exists pgcrypto;` place it in `public` — that form
-- then becomes a no-op, because CREATE EXTENSION IF NOT EXISTS keys on the
-- extension existing at all, not on which schema it landed in.
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- 3. auth.users — only the columns the chain reads.
--
--    `public.handle_new_user()` reads id / email / phone / raw_user_meta_data;
--    the WhatsApp login migration reads phone_confirmed_at; profiles carries
--    `references auth.users(id) on delete cascade`. Test suites insert rows
--    directly, so every other column must be nullable or defaulted.
-- ---------------------------------------------------------------------------
create table if not exists auth.users (
  id                 uuid primary key default gen_random_uuid(),
  email              text,
  phone              text,
  raw_user_meta_data jsonb   not null default '{}'::jsonb,
  phone_confirmed_at timestamptz,
  email_confirmed_at timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz
);

-- 3b. auth.mfa_factors — the columns 20261203120000_staff_mfa_pinned_factor
--     reads, with the same types as the hosted schema (read live 2026-12-01:
--     factor_type and status are the auth.factor_type / auth.factor_status
--     enums). Supabase Auth owns this table; nothing in the chain writes it.
do $$
begin
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                  where n.nspname = 'auth' and t.typname = 'factor_type') then
    create type auth.factor_type as enum ('totp', 'webauthn', 'phone');
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                  where n.nspname = 'auth' and t.typname = 'factor_status') then
    create type auth.factor_status as enum ('unverified', 'verified');
  end if;
end $$;

create table if not exists auth.mfa_factors (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references auth.users (id) on delete cascade,
  friendly_name text,
  factor_type   auth.factor_type not null,
  status        auth.factor_status not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4. auth.uid() and friends.
--
--    The suites impersonate with
--      perform set_config('request.jwt.claim.sub', <uuid>, true);
--      set local role authenticated;
--    which is the PostgREST convention. Both the flat claim GUC and the JSON
--    `request.jwt.claims` form are honoured, because different suites in this
--    repository use different ones and BOTH must resolve to the same caller.
--
--    Every lookup is `current_setting(..., true)` (missing_ok) so an
--    unauthenticated statement yields NULL rather than erroring — that is what
--    the real implementation does, and RLS policies depend on the distinction.
-- ---------------------------------------------------------------------------
create or replace function auth.jwt()
returns jsonb
language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claims', true), '')::jsonb,
    '{}'::jsonb
  );
$$;

create or replace function auth.uid()
returns uuid
language sql stable
as $$
  select nullif(
    coalesce(
      nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(auth.jwt() ->> 'sub', '')
    ),
    ''
  )::uuid;
$$;

create or replace function auth.role()
returns text
language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.role', true), ''),
    nullif(auth.jwt() ->> 'role', ''),
    current_user::text
  );
$$;

create or replace function auth.email()
returns text
language sql stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.email', true), ''),
    nullif(auth.jwt() ->> 'email', '')
  );
$$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid(), auth.jwt(), auth.role(), auth.email()
  to anon, authenticated, service_role;

-- Suites insert into auth.users while impersonating; without this the insert
-- fails on permissions rather than on the behaviour under test.
grant select, insert, update, delete on auth.users to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4b. The supabase_realtime publication.
--
--    Supabase ships this publication (initially empty) and migrations add
--    tables to it. 20260707121100_realtime_orders guards on its existence and
--    is a documented no-op without it — but order_read_contracts CASE 11
--    verifies the publication's contents, and treats its absence as a failed
--    precondition rather than a skip. Creating it empty lets the chain populate
--    it exactly as it does on Supabase.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 5. cron — a RECORDING stub, not a scheduler.
--
--    Column names match pg_cron's real catalog (jobid / jobname / schedule /
--    command / active / database / username / nodename / nodeport) because the
--    health-summary RPCs select them by name and join job_run_details on jobid.
-- ---------------------------------------------------------------------------
create table if not exists cron.job (
  jobid    bigserial primary key,
  schedule text    not null,
  command  text    not null,
  nodename text    not null default 'localhost',
  nodeport integer not null default 5432,
  database text    not null default current_database(),
  username text    not null default current_user,
  active   boolean not null default true,
  jobname  text    unique
);

create table if not exists cron.job_run_details (
  jobid          bigint,
  runid          bigserial primary key,
  job_pid        integer,
  database       text,
  username       text,
  command        text,
  status         text,
  return_message text,
  start_time     timestamptz,
  end_time       timestamptz
);

-- `cron.schedule(jobname, schedule, command)` — the 3-argument form, the only
-- one this chain calls. Upsert, because migrations re-schedule idempotently.
create or replace function cron.schedule(job_name text, schedule text, command text)
returns bigint
language plpgsql
as $$
declare
  v_id bigint;
begin
  insert into cron.job (jobname, schedule, command)
       values (job_name, schedule, command)
  on conflict (jobname) do update
          set schedule = excluded.schedule,
              command  = excluded.command,
              active   = true
    returning jobid into v_id;
  return v_id;
end $$;

-- `cron.alter_job` with pg_cron's real signature: only the arguments that are
-- passed change. The chain uses it to create a job INACTIVE (20261202120000),
-- exactly as Production's pg_cron does; without it that migration could not run
-- here, and a stub that accepted the call but ignored `active` would let a job
-- that was never switched off pass.
create or replace function cron.alter_job(
  job_id   bigint,
  schedule text    default null,
  command  text    default null,
  database text    default null,
  username text    default null,
  active   boolean default null
)
returns void
language plpgsql
as $$
begin
  update cron.job j
     set schedule = coalesce(alter_job.schedule, j.schedule),
         command  = coalesce(alter_job.command,  j.command),
         database = coalesce(alter_job.database, j.database),
         username = coalesce(alter_job.username, j.username),
         active   = coalesce(alter_job.active,   j.active)
   where j.jobid = job_id;
  if not found then
    raise exception 'could not find valid entry for job %', job_id;
  end if;
end $$;

create or replace function cron.unschedule(job_name text)
returns boolean
language plpgsql
as $$
begin
  delete from cron.job where jobname = job_name;
  return found;
end $$;

create or replace function cron.unschedule(job_id bigint)
returns boolean
language plpgsql
as $$
begin
  delete from cron.job where jobid = job_id;
  return found;
end $$;

grant usage on schema cron to postgres, service_role;
grant select on cron.job, cron.job_run_details to postgres, service_role;

-- ---------------------------------------------------------------------------
-- 6. net — a RECORDING stub. No HTTP leaves the container, which is precisely
--    why the suite is safe to run unattended in CI.
-- ---------------------------------------------------------------------------
create table if not exists net.http_request_queue (
  id         bigserial primary key,
  method     text not null,
  url        text not null,
  headers    jsonb,
  body       jsonb,
  timeout_ms integer,
  created_at timestamptz not null default now()
);

-- Named-argument call sites: url / headers / body / timeout_milliseconds.
-- Defaults on every argument but `url`, matching pg_net.
create or replace function net.http_post(
  url                  text,
  body                 jsonb   default '{}'::jsonb,
  params               jsonb   default '{}'::jsonb,
  headers              jsonb   default '{}'::jsonb,
  timeout_milliseconds integer default 5000
)
returns bigint
language plpgsql
as $$
declare
  v_id bigint;
begin
  insert into net.http_request_queue (method, url, headers, body, timeout_ms)
       values ('POST', url, headers, body, timeout_milliseconds)
    returning id into v_id;
  return v_id;
end $$;

grant usage on schema net to postgres, service_role;

-- ---------------------------------------------------------------------------
-- 7. storage — the banner-images bucket and the objects table its RLS
--    policies attach to.
--
--    `20260712130000_homepage_banners.sql` inserts a bucket row (with an
--    ON CONFLICT (id) DO UPDATE, so `id` must genuinely be the primary key)
--    and creates four policies on storage.objects referencing `bucket_id`.
--    Only what those statements touch is recreated here.
-- ---------------------------------------------------------------------------
create table if not exists storage.buckets (
  id                 text primary key,
  name               text not null,
  owner              uuid,
  public             boolean not null default false,
  avif_autodetection boolean not null default false,
  file_size_limit    bigint,
  allowed_mime_types text[],
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create table if not exists storage.objects (
  id               uuid primary key default gen_random_uuid(),
  bucket_id        text references storage.buckets (id),
  name             text,
  owner            uuid,
  metadata         jsonb,
  path_tokens      text[],
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  last_accessed_at timestamptz not null default now()
);

-- The chain creates policies on this table; without RLS enabled they would be
-- inert, and a suite asserting that a policy DENIES something would pass for
-- the wrong reason.
alter table storage.objects enable row level security;

grant usage on schema storage to anon, authenticated, service_role;
grant select on storage.buckets to anon, authenticated, service_role;
grant select, insert, update, delete on storage.objects to authenticated, service_role;

-- The Storage server's operation helpers, added 2026-11-12 because
-- `20261005120000_server_input_bounds.sql` scopes two policies with
-- storage.allow_any_operation. Bodies are the upstream ones
-- (supabase/storage migrations/tenant/0024-operation-function.sql and
-- 0058-operation-ergonomics.sql, commit d0461d8), which match what Production
-- returned for pg_get_functiondef on 2026-11-12. The Storage server sets the
-- transaction-local `storage.operation` from the route; a suite sets it with
-- set_config to stand in for that. No grant is made: like upstream, they keep
-- the default PUBLIC EXECUTE.
create or replace function storage.operation()
returns text
language plpgsql
stable
as $$
begin
  return current_setting('storage.operation', true);
end;
$$;

create or replace function storage.allow_only_operation(expected_operation text)
returns boolean
language sql
stable
as $$
  with current_operation as (
    select storage.operation() as raw_operation
  ),
  normalized as (
    select
      case when raw_operation like 'storage.%' then substr(raw_operation, 9)
           else raw_operation end as current_operation,
      case when expected_operation like 'storage.%' then substr(expected_operation, 9)
           else expected_operation end as requested_operation
    from current_operation
  )
  select case
    when requested_operation is null or requested_operation = '' then false
    else coalesce(current_operation = requested_operation, false)
  end
  from normalized;
$$;

create or replace function storage.allow_any_operation(expected_operations text[])
returns boolean
language sql
stable
as $$
  with current_operation as (
    select storage.operation() as raw_operation
  ),
  normalized as (
    select case when raw_operation like 'storage.%' then substr(raw_operation, 9)
                else raw_operation end as current_operation
    from current_operation
  )
  select exists (
    select 1
    from normalized n
    cross join lateral unnest(expected_operations) as expected_operation
    where expected_operation is not null
      and expected_operation <> ''
      and n.current_operation = case
        when expected_operation like 'storage.%' then substr(expected_operation, 9)
        else expected_operation
      end
  );
$$;

-- ---------------------------------------------------------------------------
-- 8. vault — referenced when the chain reads integration secrets.
-- ---------------------------------------------------------------------------
create table if not exists vault.secrets (
  id          uuid primary key default gen_random_uuid(),
  name        text unique,
  secret      text not null,
  description text,
  created_at  timestamptz not null default now()
);

-- `decrypted_secret` is an EXPRESSION, not a bare column reference, and that is
-- load-bearing: a view whose target list is only simple column references is
-- auto-updatable, so `update vault.decrypted_secrets set decrypted_secret=…`
-- would silently succeed. Real Vault refuses it (its column is a decryption
-- call), and lazywait_sync_scheduler_test asserts the refusal through
-- information_schema.columns.is_updatable.
--
-- It used to be `(secret)::text`. `secret` is already text, so the parser drops
-- that cast as a no-op and the column stayed a plain, UPDATABLE reference; the
-- suite sat in known-failing.txt on exactly this. A round trip through bytea is
-- a real function call, returns the same value, and is non-updatable, as the
-- real decryption expression is.
create or replace view vault.decrypted_secrets as
  select id, name, secret,
         convert_from(convert_to(secret, 'UTF8'), 'UTF8') collate "default" as decrypted_secret,
         description, created_at
    from vault.secrets;

-- `vault.create_secret` / `vault.update_secret` — the two entry points both the
-- CHAIN and the suites call. Real Vault encrypts; this stores plaintext in a
-- throwaway container.
--
-- These lived in harness.sql until 2026-09-19, which was correct while only the
-- suites called them. `20260928120000_admin_push_closure_notifications` creates
-- its own trigger secret at apply time — generated inside Postgres so the value
-- never crosses the wire — so a MIGRATION needs them now, and harness.sql is
-- loaded only after the whole chain has run.
create or replace function vault.create_secret(
  new_secret      text,
  new_name        text default null,
  new_description text default ''
)
returns uuid
language plpgsql
as $$
declare
  v_id uuid;
begin
  insert into vault.secrets (name, secret, description)
       values (new_name, new_secret, new_description)
  on conflict (name) do update
          set secret = excluded.secret,
              description = excluded.description
    returning id into v_id;
  return v_id;
end $$;

create or replace function vault.update_secret(
  secret_id       uuid,
  new_secret      text default null,
  new_name        text default null,
  new_description text default null
)
returns void
language plpgsql
as $$
begin
  update vault.secrets
     set secret      = coalesce(new_secret, secret),
         name        = coalesce(new_name, name),
         description = coalesce(new_description, description)
   where id = secret_id;
end $$;
