-- ============================================================================
-- Loyalty points cannot be spent together with any other discount.
--
-- Owner rule 2026-12-31: points are never used with another discount, whether
-- a promo code, the first-order gift or a campaign.
--
-- THE CHANGE. place_order (cash) and compute_order_snapshot (card) refuse an
-- order that would spend points and also has a discount (v_discount > 0, which
-- is where every promo code and the gift arrive; the discount campaigns table
-- is not read when an order is priced). Refused, not silently priced without
-- the points: the installed app works out its own total, so dropping the points
-- would charge more than it showed.
--
-- UNCHANGED:
--   * every order that spends no points, or has no other discount;
--   * EARNING: an order with an ordinary promo code still earns on what is paid;
--   * a comped customer, whose code and points are both ignored;
--   * points that come to nothing (fewer than the minimum fit): no refusal;
--   * a card checkout already open keeps the price it was opened with;
--   * loyalty_enabled. This file does not switch loyalty on.
--
-- EACH FUNCTION IS EDITED IN PLACE, as in 20261231150000, which must be applied
-- first: this file's pre-images are that file's post-images.
--
-- THIS MOVES THE MONEY-PATH HASHES, BY INTENT. md5(pg_get_functiondef):
--   place_order             e0b2a9b8bb27320c8520ef02c9e489bd -> 799b8f80ff0d5ffdaa4966190eeb714a
--   compute_order_snapshot  083cf57660bd493fd988003637c840e8 -> 6681f97631bdf293b980134f75f13db5
-- The file refuses any other pre-image and accepts its own post-images.
--
-- ROLLBACK: the same block with the two strings and the two hashes swapped.
-- ============================================================================

do $mig$
declare
  c_old  constant text := '    v_loyalty_discount := least(round(v_loyalty_redeemed * v_per_point, 2), v_pre_loyalty);
';
  c_new  constant text := '    v_loyalty_discount := least(round(v_loyalty_redeemed * v_per_point, 2), v_pre_loyalty);
    -- Points are never spent together with another discount (owner decision
    -- 2026-12-31). Refused, not dropped: dropping them would charge more than
    -- the screen showed.
    if v_loyalty_redeemed > 0 and v_discount > 0 then
      raise exception using
        errcode = ''P0001'',
        message = ''Loyalty points cannot be used with another discount. Turn off points, or remove the promo code.'',
        hint    = ''loyalty_points_with_discount'';
    end if;
';
  r      record;
  v_oid  oid;
  v_def  text;
  v_acl  text;
begin
  for r in
    select * from (values
      ('place_order',            'e0b2a9b8bb27320c8520ef02c9e489bd', '799b8f80ff0d5ffdaa4966190eeb714a'),
      ('compute_order_snapshot', '083cf57660bd493fd988003637c840e8', '6681f97631bdf293b980134f75f13db5')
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
