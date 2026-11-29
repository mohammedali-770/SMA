# DBM-14 second read: branch availability, delivery control, ops signal, modifier availability

Independent second read of the eight migrations in package DBM-14, every line, under PLAN.md 5.1 and 5.2. Pinned tree: `fe53628`. Current tree compared: `50a2241` (default-branch tip as of 2026-11-24). The first reader's results were not opened.

What was executed, all on a throwaway clone of the chain template (dropped afterwards), never against Production:

- Grants and `EXECUTE` privileges of every function and table these files create, read from the catalog (`has_function_privilege`, `relacl`).
- The operator and call-centre RPCs, called as `authenticated` with `request.jwt.claim.sub` set to a `branch_staff` and a `call_center` profile.
- The superseded `place_order` body from `20260820140500_place_order_modifier_availability.sql`, loaded in a rolled-back transaction, for three worked orders (arithmetic in the note under F-DBM-14-S008).
- The recorded md5 of each file in `docs/MIGRATIONS.md` (full text with the single trailing newline stripped), recomputed: all eight match.
- The header claims about `place_order` and `compute_order_snapshot` line numbers, and that the modifier-availability edit is the only difference from `20260710120100`, checked by diff (confirmed: only the two stated additions).

The chain harness overrides `jwt_has_aal2()` to true, so AAL2 behaviour for `is_admin()` is not exercised locally; that part is "unknown" for the live gate.

### F-DBM-14-S001 A branch operator can overwrite or reopen an admin's untimed closure of an item or option

- Severity: medium
- Aspect: X01 Access control; X09 Concurrency and reliability (sweeper interaction)
- Where: `supabase/migrations/20260820110500_branch_availability_rpcs.sql:86-94` (`public.set_product_snooze`, upsert), `:126-131` (`public.clear_product_snooze`); `supabase/migrations/20260820140000_branch_modifier_availability.sql:229-236` (`public.set_modifier_snooze`), `:262-266` (`public.clear_modifier_snooze`)
- Effective: yes
- What is wrong: The header says cashiers get timed closes only and that "the untimed close ... stays with admins through the existing Branch Management toggle" (`20260820110500...:17-21`), and the sweeper's header calls auto-reopening an untimed closure "the worst failure this feature could have" (`20260820111000...:16-19`). The RPCs do not protect an untimed closure. `set_product_snooze` upserts `is_available=false, snoozed_until=<now+N>` over whatever row exists, so an admin's untimed delist (`is_available=false`, `snoozed_until is null`) becomes a timed one that the sweeper reopens when it expires. `clear_product_snooze` updates any row with `is_available = false`, timed or not, so it reopens an admin delist immediately. The modifier pair has the same code shape. The only authorization is `is_admin() or is_branch_operator(branch)`; no check that the row being changed is one the operator closed.
- Evidence: `20260820110500...:90-94`: `on conflict (branch_id, product_id) do update set is_available = false, snoozed_until = excluded.snoozed_until, reason_code = excluded.reason_code, source = 'manual';` and `:126-131`: `update public.branch_product_availability set is_available = true, source = 'manual' where branch_id = p_branch_id and product_id = p_product_id and is_available = false;`. Reproduced locally as a `branch_staff` operator on a row closed untimed by postgres: `set_product_snooze(...,5,'other')` returned success and the row became `is_available=f, timed=t`; after moving the timer into the past and running `branch_availability_sweep()` the row was `is_available=t` (item back on the menu). A second run: untimed row, `clear_product_snooze(...)` as the operator returned `is_available: true` and the row was reopened. Modifier pair: `set_modifier_snooze` made the untimed row timed, `clear_modifier_snooze` reopened it. The existing suites assert that the sweeper never reopens an untimed row (`branch_availability_snooze_test.sql:293-318`) and that the RPC cannot create an untimed close (`:208`), but none attempts to override or clear an existing untimed row.
- How to reproduce or confirm: On a clone of `sma_chain_template`: insert a `branch_staff` profile with a `staff_branch_assignments` row for branch 1; as postgres insert a `branch_product_availability` row `(branch 1, product 3, is_available=false)` with no timer; set `request.jwt.claim.sub` to the operator, `set local role authenticated`, call `public.set_product_snooze(branch, product, 5, 'other')`; read the row; set `snoozed_until` to the past, clear the claim, call `public.branch_availability_sweep()`; read the row. Repeat with `clear_product_snooze`.
- Impact: Any cashier of a branch (AAL1 is allowed for this role by owner decision) can put back on the customer menu an item or option that an administrator deliberately withdrew from that branch, either at once or after a delay they choose. The audit trail records the actor, so it is detectable, but the delist is lost and the sweeper makes the reversal look like an ordinary timer expiry. In the current console the branch list shows untimed closures and the "reopen all" target list includes every displayed closed item (`src/components/ops/branchConsole.ts:375-377`, `src/components/ops/BranchConsole.tsx:348`), so the client does not draw the line either.
- Confidence: confirmed (behaviour executed); whether the owner wants branch staff able to reopen an admin delist is a policy decision that would settle intent
- Suggested fix: Direction only: make both RPCs refuse (or require admin for) a row that is currently closed and has `snoozed_until is null`, in the same way the sweeper excludes it; add a suite case that an operator cannot convert or clear an untimed closure.
- Live step implied: A new migration redefining four functions; applying it is an owner-approved production write (CLAUDE.md section 5, name the target by version).
- Fixed since the pinned commit: no. The four functions are defined only in these two files in the current tree (grep of `function public.set_product_snooze|clear_product_snooze|set_modifier_snooze|clear_modifier_snooze` over `supabase/migrations` at `50a2241` finds only `20260820110500` and `20260820140000`).

### F-DBM-14-S002 The call centre can convert or clear an admin's untimed delivery pause

- Severity: medium
- Aspect: X01 Access control; X04 Order lifecycle
- Where: `supabase/migrations/20260820120500_branch_delivery_rpcs.sql:66-69` (`public.set_branch_delivery_pause`), `:93-96` (`public.clear_branch_delivery_pause`); area equivalents `:144-146`, `:168-170` (advisory only)
- Effective: yes
- What is wrong: The RPC comment says "the untimed pause remains the admin Branch Management toggle" (`:339`), and the sweeper header says auto-resuming a branch a manager shut deliberately is the branch-level version of the worst failure (`20260820121000...:73-76`). `set_branch_delivery_pause` sets `delivery_temporarily_closed = true, delivery_closed_until = <now+N>` on any branch without looking at the current state, so a call-centre user can turn an admin's untimed pause into a timed one that the sweeper resumes. `clear_branch_delivery_pause` clears any open pause.
- Evidence: `20260820120500...:66-69`: `update public.branches set delivery_temporarily_closed = true, delivery_closed_until = v_until where id = p_branch_id;` and `:93-96`: `update public.branches set delivery_temporarily_closed = false where id = p_branch_id and delivery_temporarily_closed;`. Reproduced locally as a `call_center` user on a branch paused untimed by postgres: `set_branch_delivery_pause(branch,5,'other')` returned a timestamp; the row was `closed=t, timed=t`; after the timer was moved to the past and the sweeper ran, `delivery_temporarily_closed` was `f`. The guard that matters, `place_order`, rejects delivery only while that flag is true (`20260820140500...:146-148`), so once resumed delivery orders are accepted. `branch_delivery_control_test.sql:250-268` asserts only that the sweeper skips an untimed row.
- How to reproduce or confirm: As F-DBM-14-S001 with a `call_center` profile and `update public.branches set delivery_temporarily_closed = true where id = <branch>`, then `public.set_branch_delivery_pause(<branch>, 5, 'other')`, expire the timer, run `public.branch_availability_sweep()`.
- Impact: A branch manager's deliberate shutdown of delivery can be undone by the call centre, immediately or by timer, so delivery orders reach a branch that said it could not deliver. The call centre is allowed this role by owner decision and holds no AAL2 requirement, so the guard is the data state, not the credential.
- Confidence: confirmed (behaviour executed); intent is a policy question
- Suggested fix: Direction only: refuse to replace or clear a pause whose `delivery_closed_until is null` unless `is_admin()`; or record the pause origin so the sweeper and RPCs can tell them apart.
- Live step implied: A new migration redefining two (four with areas) functions; owner-approved apply by version.
- Fixed since the pinned commit: no. `set_branch_delivery_pause` and `clear_branch_delivery_pause` are defined only in `20260820120500` in the current tree.

### F-DBM-14-S003 `set_modifier_snooze` does not validate the note length that `set_product_snooze` does

- Severity: low
- Aspect: X10 Input handling and injection
- Where: `supabase/migrations/20260820140000_branch_modifier_availability.sql:184-242` (`public.set_modifier_snooze`) against `supabase/migrations/20260820110500_branch_availability_rpcs.sql:69-71`
- Effective: yes
- What is wrong: `set_product_snooze` checks `length(v_note) > 500` and raises `22023` with a clear message. `set_modifier_snooze` computes `v_note` (`:198`) and passes it to the audit trigger through `sma.availability_note` (`:226`) but never checks it. The note reaches `branch_availability_events.reason_note`, which has `check (reason_note is null or length(reason_note) <= 500)`, so a long note fails inside the AFTER trigger with a raw check violation instead of a message the console can show.
- Evidence: Called as a branch operator with a 600-character note: `sqlstate=23514`, message `new row for relation "branch_availability_events" violates check constraint ...`. The product RPC returns `22023` for the same input.
- How to reproduce or confirm: `select public.set_modifier_snooze(<branch>, <modifier>, 5, 'other', repeat('x', 600))` as an operator of that branch on a clone of the chain.
- Impact: Nothing is written (the call rolls back), so no data harm. An operator typing a long reason sees a database constraint error rather than a validation message, and any client that maps `22023` but not `23514` shows a generic failure. Inconsistent with the sibling RPC.
- Confidence: confirmed
- Suggested fix: Add the same 500-character check before the write, matching `set_product_snooze`.
- Live step implied: A function redefinition migration, owner-approved apply.
- Fixed since the pinned commit: no (function unchanged in the current tree).

### F-DBM-14-S004 Delivery-area admin RPCs: delete reports success for a missing area, names are unbounded

- Severity: low
- Aspect: X10 Input handling and injection; X09 Concurrency and reliability
- Where: `supabase/migrations/20260820120500_branch_delivery_rpcs.sql:316-317` (`public.admin_delete_delivery_area`), `:263-265` and `:260-261` (`public.admin_add_delivery_area`); `supabase/migrations/20260820120000_branch_delivery_control.sql:99-102` (`branch_delivery_events.area_id ... on delete set null`)
- Effective: yes
- What is wrong: (a) `admin_delete_delivery_area` runs `delete ... where id = p_area_id` and returns `{"deleted": true}` without checking whether a row was deleted, while `admin_update_delivery_area` raises `P0002` for the same input. (b) `admin_add_delivery_area` trims names but has no length limit and the column is plain `text`. (c) `sort_order` is `max()+1` without a lock, so two concurrent adds can get the same value (no unique constraint, so harmless). (d) Deleting an area sets `branch_delivery_events.area_id` to null, and the events row stores no area name, so the audit history of a deleted area can no longer say which area it concerned.
- Evidence: Executed as an admin: `admin_delete_delivery_area('<nonexistent uuid>')` returned `{"id": ..., "deleted": true}`; `admin_update_delivery_area` for the same id raised `P0002`; `admin_add_delivery_area` accepted a 100,000-character Arabic name (`length(name_ar) = 100000`).
- How to reproduce or confirm: Call the three RPCs as an admin on a chain clone with the arguments above.
- Impact: A mistyped id in an admin tool reports success; a very long name is stored and later rendered in the call-centre lists. Admin-only, advisory data, so impact is small.
- Confidence: confirmed
- Suggested fix: Raise `P0002` when nothing was deleted; add length checks; snapshot the area name in the event row if audit linkage after deletion matters.
- Live step implied: A function redefinition migration, owner-approved apply.
- Fixed since the pinned commit: no (functions unchanged in the current tree).

### F-DBM-14-S005 One sweeper transaction block couples four unrelated expiry classes, so one failing statement stops all of them

- Severity: low
- Aspect: X09 Concurrency and reliability; X16 Observability
- Where: `supabase/migrations/20260820121000_sweeper_delivery_resume.sql:58-114`, this package's last definition `supabase/migrations/20260820140000_branch_modifier_availability.sql:311-371` (`public.branch_availability_sweep`); effective definition `supabase/migrations/20260923120000_branch_variant_availability.sql:376` (same single block, read from the local chain); first version `20260820111000_branch_availability_sweeper.sql:101-130`
- Effective: yes in structure. The definitions in this package are superseded (last definer: `supabase/migrations/20260923120000_branch_variant_availability.sql:376`), but the effective body, read from `pg_proc.prosrc` on the local chain, still runs the product, option, size, delivery and area updates in one `begin ... exception when others` block; retention was split into its own block by `20260822090000`.
- What is wrong: Items, modifiers, delivery pauses and areas are updated inside one `begin ... exception when others then ... end` block. A failure in any one statement (for example a trigger on `branches` raising) rolls back the whole block, so expired item closures, option closures and area disables also stay in place, while the run row is marked `failed` with only a SQLSTATE. The header describes the failure as fail-safe, which holds for items (over-blocking), but a stuck delivery pause or area also over-blocks real orders.
- Evidence: `20260820140000...:311-371`: one `begin` ... four CTE updates ... `exception when others then update public.branch_availability_runs set status = 'failed' ...`. Not executed with an injected fault; the behaviour follows from PL/pgSQL subtransaction semantics.
- How to reproduce or confirm: On a chain clone, add a temporary `before update` trigger on `public.branches` that raises when `delivery_temporarily_closed` goes false; expire one item and one delivery pause; run the sweeper; observe that both stay closed and the run is `failed`.
- Impact: Silent loss of revenue until someone reads the run ledger; later migrations add a health card over this ledger (outside this package), which makes the failure visible, so the severity is low.
- Confidence: likely (structure read, fault injection not run)
- Suggested fix: Direction only: one sub-block per class so one failure does not stop the others, each recording its own error code.
- Live step implied: A function redefinition migration, owner-approved apply.
- Fixed since the pinned commit: no. The current tree's `20260822090000_branch_availability_retention.sql` and `20260923120000_branch_variant_availability.sql` are byte-identical to the pinned ones (`cmp`), and no later file defines the function.

### F-DBM-14-S006 `branch_modifier_availability` is created without revoking default grants, so TRUNCATE, TRIGGER and REFERENCES stay with the client roles until a later file

- Severity: low
- Aspect: X01 Access control
- Where: `supabase/migrations/20260820140000_branch_modifier_availability.sql:47-48` and `:59`
- Effective: no (end state of the local chain), unknown for Production
- What is wrong: The sibling tables created in `20260820120000` and `20260820130000` start with `revoke all ... from public, anon, authenticated` and then grant narrowly. This table does `alter table ... enable row level security; grant select ... to anon, authenticated` with no revoke, so the project default privileges (`pg_default_acl` grants the table ACL to `anon` and `authenticated`) leave `INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER, REFERENCES` on the table with `anon` as well. RLS blocks the first three for anon, but `TRUNCATE` ignores RLS.
- Evidence: The local chain end state shows `anon=r` and `authenticated=arwd` on this table (`relacl`), because `20260919120000_security_audit_db_hardening.sql:203` revokes insert/update/delete from anon and `20260929120000_db_advisor_hardening.sql:93` revokes truncate/trigger/references. The local chain default ACL is `anon=arwdDxt`. Whether `20260929120000` is applied in Production is stated in `CLAUDE.md` as awaiting approval as of 2026-11-11; not verified live (no live reads were made).
- How to reproduce or confirm: On a clone built only up to `20260820140000`, read `relacl` of the table.
- Impact: Only reachable through a direct database connection as `anon`, not through PostgREST, so exposure is low; the point is the window and the inconsistency with the sibling tables.
- Confidence: likely, for the window; the live state is unknown
- Suggested fix: None needed in this file if `20260929120000` is applied; otherwise apply it by version.
- Live step implied: Applying `20260929120000` is an owner action (CLAUDE.md section 5).
- Fixed since the pinned commit: partly. The fixing file exists in the current tree (`20260929120000_db_advisor_hardening.sql:93`); its Production apply state is unverified.

### F-DBM-14-S007 Modifier availability is enforced only in `place_order`; the online checkout snapshot still ignores it

- Severity: medium
- Aspect: X02 Money path; X04 Order lifecycle
- Where: `supabase/migrations/20260820140500_place_order_modifier_availability.sql:26-32` (header), `:223-231` (the only guard); effective `compute_order_snapshot` in `supabase/migrations/20260924120000_place_order_variant_availability.sql:655` onward
- Effective: yes
- What is wrong: The header states modifier availability is enforced for cash orders and not for online checkout sessions "until that freeze lifts". The effective `compute_order_snapshot` still contains no reference to `branch_modifier_availability`; only `place_order` does. So a closed or snoozed option can be ordered through the online session path. The acceptance rests on online payment not being a live path, a fact that is recorded only in this header: no document or test tracks the gap or says what must be done when the freeze lifts.
- Evidence: On the local chain end state `position('branch_modifier_availability' in pg_get_functiondef('public.compute_order_snapshot'::regproc)) > 0` is false, and the same test on `place_order` is true. In the current tree the only `branch_modifier_availability` reference in `20260924120000_place_order_variant_availability.sql` is line 382, inside `place_order`; the product twin in `compute_order_snapshot` is `branch_variant_availability` at line 845. A search of `docs` and `supabase/tests` for "not for online" or for any test asserting the online gap found nothing, and that search found its known positive in this migration header.
- How to reproduce or confirm: Close a modifier at a branch, then run `compute_order_snapshot` (or `begin_checkout_session`) for a cart containing it; the snapshot builds. The same cart is refused by `place_order`.
- Impact: Once an online payment provider is live, a customer can pay for an option the branch has closed; the branch then must cancel or substitute and refund. Today the freeze keeps this dormant, so no one is affected yet (live setting not read).
- Confidence: confirmed that the guard is absent; the live online-payment setting is unknown
- Suggested fix: Direction only: add the same lazy-expiry check to `compute_order_snapshot` when the payment freeze is lifted, and list the item in the freeze-lift checklist.
- Live step implied: A migration redefining `compute_order_snapshot`, which is frozen payment-adjacent code (CLAUDE.md section 6); needs separate owner approval to touch and to apply.
- Fixed since the pinned commit: no.

### F-DBM-14-S008 Superseded `place_order` mints spendable loyalty points at order creation (history, not effective)

- Severity: info
- Aspect: X02 Money path
- Where: `supabase/migrations/20260820140500_place_order_modifier_availability.sql:345-361`
- Effective: no
- What is wrong: This definition updates the profile balance by `+ v_points_earned` and writes an `earn` ledger row when the order is created, before delivery or payment. Later files (`20260918120000`, `20260921120000`) move earning to settlement. It ran against real data between its apply and the next `place_order` redefinition.
- Evidence: `:347`: `set loyalty_points = greatest(0, v_bal_start - v_loyalty_redeemed + v_points_earned)`; `:358`: `values (v_customer, v_order.id, 'earn', v_points_earned, ...)`. Worked orders on this definition, loaded into a rolled-back transaction on a chain clone with the seed data (price 12.00, VAT 15 percent, one point per riyal, 0.10 per point, minimum 100 points): (1) pickup, 3 items: subtotal 36.00, total 36.00, VAT = round(36 - 36/1.15, 2) = 4.70, earned 36, observed 4.70 / 36. (2) delivery, 4 items plus fee 15.00: subtotal 48.00, total 63.00, VAT = round(63 - 63/1.15, 2) = 8.22, earned 63, observed 8.22 / 63. (3) pickup, 5 items, coupon `SEEDPCT15`, loyalty request 200 with balance 150: discount 9.00, pre-loyalty 51.00, redeemed = min(200, 150, 510) = 150, loyalty discount 15.00, total 60 - 9 - 15 = 36.00, VAT 4.70, earned 36, new balance 36, redeem row `balance_after` 0 and earn row 36; observed identical. No comp-member path exists in this definition. The rest of the body matches `20260710120100` except for the two additions the header lists (diff run).
- How to reproduce or confirm: Load the function in a transaction on a chain clone, call it as stated, roll back.
- Impact: None today; recorded so the earlier definition is on file as read.
- Confidence: confirmed
- Suggested fix: None.
- Live step implied: None.
- Fixed since the pinned commit: yes. Earning is deferred in the current definitions (`20260918120000_loyalty_earn_on_settlement.sql`, `20260921120000_loyalty_earn_snapshot_path.sql`).
