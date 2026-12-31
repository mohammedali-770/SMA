-- ============================================================================
-- An order that uses the first-order gift earns no loyalty points.
--
-- Owner request 2026-12-31: switch loyalty on now, and leave the first order,
-- the one with the discount, out of the points.
--
-- THE CHANGE. place_order (cash) and compute_order_snapshot (card, and the
-- "You'll earn N points" line at checkout) skip earning when the order's code
-- is a first-order gift (coupons.first_order_only). Every other order earns as
-- before, one with an ordinary promo code included.
--
-- UNCHANGED:
--   * the price, the discount, VAT and the total of every order;
--   * SPENDING points. The request is about earning. Refusing to spend them on
--     a gift order would need an app version: the app computes that discount
--     itself and would show a total the server does not charge;
--   * loyalty_enabled. This file does not switch loyalty on;
--   * a card checkout already open keeps the points it was opened with.
--
-- EACH FUNCTION IS EDITED IN PLACE: one exact substitution in the stored
-- definition, refused unless it matches once and the result has the expected
-- hash. Signatures and grants do not move.
--
-- THIS MOVES THE MONEY-PATH HASHES, BY INTENT. md5(pg_get_functiondef):
--   place_order             456905395427c2dea28f3ba8601d7971 -> e0b2a9b8bb27320c8520ef02c9e489bd
--   compute_order_snapshot  300c59c2e7d894a00682985310b340d6 -> 083cf57660bd493fd988003637c840e8
-- The pre-images were read live 2026-12-31. The file refuses anything else and
-- accepts its own post-images.
--
-- ROLLBACK: the same block with the two strings and the two hashes swapped.
-- ============================================================================

do $mig$
declare
  c_old  constant text := '  if v_loyalty_on and v_loyalty_channel_ok and not v_is_comp then';
  c_new  constant text := '  -- The first-order gift is the reward of its order, so that order earns nothing.
  if v_loyalty_on and v_loyalty_channel_ok and not v_is_comp
     and not exists (select 1 from public.coupons g
                      where g.code = upper(trim(p_coupon_code)) and g.first_order_only) then';
  r      record;
  v_oid  oid;
  v_def  text;
  v_acl  text;
begin
  for r in
    select * from (values
      ('place_order',            '456905395427c2dea28f3ba8601d7971', 'e0b2a9b8bb27320c8520ef02c9e489bd'),
      ('compute_order_snapshot', '300c59c2e7d894a00682985310b340d6', '083cf57660bd493fd988003637c840e8')
    ) as t(fn, pre, post)
  loop
    if (select count(*) from pg_proc where proname = r.fn and pronamespace = 'public'::regnamespace) <> 1 then
      raise exception 'PRECONDITION: expected exactly one %', r.fn;
    end if;
    select p.oid, pg_get_functiondef(p.oid), p.proacl::text into v_oid, v_def, v_acl
      from pg_proc p where p.proname = r.fn and p.pronamespace = 'public'::regnamespace;

    if md5(v_def) = r.post then continue; end if;
    if md5(v_def) <> r.pre then
      raise exception 'PRECONDITION: % is not the expected pre-image (%)', r.fn, md5(v_def);
    end if;
    if (length(v_def) - length(replace(v_def, c_old, ''))) <> length(c_old) then
      raise exception 'PRECONDITION: % does not hold the anchor exactly once', r.fn;
    end if;

    execute replace(v_def, c_old, c_new);

    if md5(pg_get_functiondef(v_oid)) is distinct from r.post then
      raise exception 'VERIFY: % is not the expected post-image (%)', r.fn, md5(pg_get_functiondef(v_oid));
    end if;
    if (select p.proacl::text from pg_proc p where p.oid = v_oid) is distinct from v_acl then
      raise exception 'VERIFY: the grants on % moved', r.fn;
    end if;
  end loop;
end $mig$;
