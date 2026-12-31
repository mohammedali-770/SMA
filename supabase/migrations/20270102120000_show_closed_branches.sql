-- Spicy Meal: a customer sees a closed branch, marked closed, instead of not
-- seeing it at all.
--
-- WHY. Since 20261219120000 a branch closes by itself outside its working hours
-- (branches.is_active goes false), and row security shows a customer only active
-- branches. So a branch that opens at 17:00 is not in the app's list at 16:36,
-- and nothing says it exists. On 2026-12-31 seven branches were missing that
-- way when a customer wrote that changing the branch does not work.
--
-- The apps on both stores already draw a closed branch greyed, with "closed" on
-- it, and do not let it be chosen (OrderTypeSelectScreen, orderContext.ts,
-- unchanged since 1.1.0). They only need to receive the row, so this reaches
-- customers with no store release.
--
-- WHAT IT DOES. Adds one SELECT policy: a branch that is closed AND has a place
-- on the map may be read by anon and authenticated.
--   * A branch with no location stays hidden. That is what keeps the test branch
--     "###", and a new branch nobody has set up, out of the list. Give a branch
--     its location only when customers may see it.
--   * The columns a closed branch shows are the ones an open branch shows today.
--   * The two existing policies are not touched: open branches for everyone, and
--     every closed branch, located or not, for staff.
--   * No function is called in the condition: anon cannot execute is_staff(), and
--     one such call refuses anon's whole read (20260930120000).
--
-- IT CANNOT LET AN ORDER IN. place_order and compute_order_snapshot read the
-- branch row themselves, as definer functions that row security never limited,
-- and refuse one that is not active. Both refusals are asserted below, and the
-- paired suite tries cash and card, pickup and delivery.
--
-- No row, function or grant changes. No deploy. Applying it is an owner approval
-- naming it by version (CLAUDE.md section 5).
--
-- It locks branches for an instant, and gives up after 3 seconds rather than hold
-- customers' reads behind a busy query. The setting ends with the transaction
-- that applies the file.
--
-- ROLLBACK: drop policy branches_select_closed_public on public.branches;

select set_config('lock_timeout', '3s', true);

drop policy if exists branches_select_closed_public on public.branches;

create policy branches_select_closed_public
  on public.branches for select to anon, authenticated
  using (not is_active and latitude is not null and longitude is not null);

do $verify$
declare
  v_list text;
  v_seen integer;
  v_want integer;
  v_name text;
begin
  -- (1) The exact policy set.
  select string_agg(policyname || '|' || cmd || '|' || roles::text, ', ' order by policyname)
    into v_list
    from pg_policies
   where schemaname = 'public' and tablename = 'branches';
  if v_list is distinct from
       'branches_admin_write|ALL|{authenticated}, '
    || 'branches_select_active_public|SELECT|{anon,authenticated}, '
    || 'branches_select_closed_public|SELECT|{anon,authenticated}, '
    || 'branches_select_inactive_staff|SELECT|{authenticated}' then
    raise exception 'unexpected branches policy set: %', coalesce(v_list, 'NULL');
  end if;

  -- (2) The outcome: a signed-out read succeeds and returns exactly the open
  --     branches and the closed ones that have a location.
  select count(*) into v_want from public.branches
   where is_active or (latitude is not null and longitude is not null);
  begin
    set local role anon;
    select count(*) into v_seen from public.branches;
    reset role;
  exception when others then
    reset role;
    raise exception 'anon cannot read branches: % (%)', sqlerrm, sqlstate;
  end;
  if v_seen is distinct from v_want then
    raise exception 'anon reads % branches, expected %', v_seen, v_want;
  end if;

  -- (3) The server still refuses an order for a closed branch.
  foreach v_name in array array['place_order', 'compute_order_snapshot'] loop
    if (select count(*) from pg_proc p
         where p.pronamespace = 'public'::regnamespace and p.proname = v_name
           and p.prosecdef and p.prosrc ~ 'if not found or not v_branch\.is_active then') <> 1 then
      raise exception '% no longer refuses a closed branch', v_name;
    end if;
  end loop;
end
$verify$;
