# DBM-14 findings

Package: eight migrations, 2,016 lines, each read in full from line 1 to the
last from the pinned working copy:

- `20260820110500_branch_availability_rpcs.sql` (1-150)
- `20260820111000_branch_availability_sweeper.sql` (1-162)
- `20260820120000_branch_delivery_control.sql` (1-200, 200-344)
- `20260820120500_branch_delivery_rpcs.sql` (1-180, 180-341)
- `20260820121000_sweeper_delivery_resume.sql` (1-123)
- `20260820130000_ops_change_events.sql` (1-155)
- `20260820140000_branch_modifier_availability.sql` (1-190, 190-377)
- `20260820140500_place_order_modifier_availability.sql` (1-180, 180-364)

Executed on local clones of `sma_chain_template` only, never modified the
template: `audit_dbm_14_1` for catalog reads and probes (every probe inside a
transaction that was rolled back), `audit_dbm_14_2` to `_4` and one more for
the four paired suites, and `audit_dbm_14_5` for the worked orders against this
file's `place_order` body. All clones were dropped. Paired suites run, all
exit 0: `branch_availability_snooze_test`, `branch_delivery_control_test`,
`ops_change_events_test`, `place_order_modifier_availability_test`.

No critical or high findings.

Effective definitions and the three worked orders are in
`results/notes/schema-state/DBM-14.md`. Every RPC and trigger function in this
package is its only definition and therefore effective. `branch_availability_sweep`
is effective in `20260923120000`; `place_order` and `compute_order_snapshot`
in `20260924120000`. All eight recorded file md5s in `docs/MIGRATIONS.md:4252-4264`
recompute exactly on their stated basis.

### F-DBM-14-001 Branch staff and call centre can undo an administrator's untimed closure, directly or by converting it into a timed one the sweeper then reopens

- Severity: medium
- Aspect: authorization, correctness, truth of comments
- Where: `supabase/migrations/20260820110500_branch_availability_rpcs.sql:86-94` (`set_product_snooze` upsert) and `:126-131` (`clear_product_snooze`); `supabase/migrations/20260820140000_branch_modifier_availability.sql:229-236` (`set_modifier_snooze`) and `:262-266` (`clear_modifier_snooze`); `supabase/migrations/20260820120500_branch_delivery_rpcs.sql:66-69` (`set_branch_delivery_pause`), `:93-96` (`clear_branch_delivery_pause`), `:144-146` and `:168-170` (areas)
- Effective: yes (only definitions)
- What is wrong: the design says an untimed closure is an administrator's decision. `20260820110500:17-21` reads "CASHIERS GET TIMED CLOSES ONLY ... The untimed close ... stays with admins", and `docs/ARCHITECTURE.md:291-293` reads "The untimed close stays an admin control". The sweeper header calls auto-reopening one "the worst failure this feature could have" (`20260820111000:16-19`). But the operator RPCs do not check the row's existing state. `set_product_snooze` upserts `on conflict ... do update set is_available = false, snoozed_until = excluded.snoozed_until`, which turns an untimed row into a timed one, and the sweeper then reopens it. `clear_product_snooze` updates `where ... and is_available = false` with no `snoozed_until is not null` condition, so it reopens an untimed row at once. The option RPCs and the call centre's delivery and area RPCs have the same shape.
- Evidence: probe on `audit_dbm_14_1`, rolled back. An untimed row (`P1 before | f | t`); an operator at that branch called `set_product_snooze(..., 1, 'other', null)` and got `t`; the row became `P1 after operator snooze | f | f` (timed); after the timer passed, `branch_availability_sweep()` gave `P1 after sweep | t`. Then `clear_product_snooze` on a fresh untimed row: `P2 after operator clear | t`. Delivery: an untimed pause (`delivery_temporarily_closed = true, delivery_closed_until = null`); the call centre called `set_branch_delivery_pause(..., 1, 'other', null)` and got `P3 after cc pause | t | f` (timed); after the sweep, `P3 after sweep | f`, event `delivery_resumed_auto`. No suite covers this path: the untimed cases in `branch_availability_snooze_test.sql:293-320` and `branch_delivery_control_test.sql:250-268` call the sweeper only.
- How to reproduce or confirm: on a clone, insert an untimed `branch_product_availability` row, impersonate an assigned `branch_staff` through `request.jwt.claim.sub`, call `set_product_snooze` with 1 minute, move `snoozed_until` into the past, and run `branch_availability_sweep()`. Repeat with `clear_product_snooze`, and with the call centre on `set_branch_delivery_pause`.
- Impact: an item an administrator withdrew (a recall, a quality hold, a delisting) can come back on the customer menu after one cashier tap, and a branch whose delivery an administrator shut can resume taking delivery orders after one call-centre tap. Both need a staff member acting on a row they can see, so it is a weaker control than documented, not an outside attack. The console lists untimed closures (`src/components/ops/branchConsole.ts:92`); whether it offers snooze or reopen on them was not checked here.
- Confidence: confirmed by execution on the local chain. Whether the owner intends operators to be able to reopen an admin delisting is a product decision; the documents say no.
- Suggested fix: in the operator paths, refuse (or leave untouched) a row that is closed with a null timer unless `is_admin()`; for the upsert, add a `where` on the conflict update. Add suite cases for both conversions.
- Live step implied: a migration redefining eight RPCs, applied on owner approval (§5).

### F-DBM-14-002 The online checkout snapshot does not enforce per-branch option availability, so a card order can be paid for an option the branch has closed

- Severity: medium
- Aspect: correctness, money, truth of documents
- Where: `supabase/migrations/20260820140500_place_order_modifier_availability.sql:26-32` (the decision); effective `supabase/migrations/20260924120000_place_order_variant_availability.sql:857-871` (`compute_order_snapshot` modifier loop) and `:775-781` (product guard without lazy expiry); `docs/ARCHITECTURE.md:338-340`
- Effective: yes
- What is wrong: this file added the option check to `place_order` only and said so: "modifier availability is enforced for cash orders and NOT for online checkout sessions until that freeze lifts". Eight later redefinitions of `compute_order_snapshot` never added it. The effective modifier loop validates `m.is_active` and the group link, then adds the price, with no `branch_modifier_availability` lookup; the deferred contract trigger returns early for non-cash orders (`20260810132000_order_modifier_contract.sql:53-54`). Separately, `docs/ARCHITECTURE.md:338-340` says the checkout functions "never needed to be" touched "because `is_available` stays authoritative", which is untrue for options: the snapshot never reads option availability at all.
- Evidence: probe on `audit_dbm_14_1`, rolled back, with Volcano closed for 30 minutes at Olaya. `place_order(..., 'cash')` raised `P0001 An option in your cart is not available at the selected branch`. `compute_order_snapshot(customer, Olaya, 'pickup', [beef + Volcano])` returned `subtotal 34.00 | total 34.00 | ["Volcano (+2)"]`. `grep -n branch_modifier_availability 20260924120000_place_order_variant_availability.sql` finds line 382 only (in `place_order`, which starts at 101); `compute_order_snapshot` starts at 655.
- How to reproduce or confirm: the probe above, on any clone.
- Impact: none while `app_settings.online_payment_enabled` is false, which `docs/APP_STORE_SUBMISSION.md:900` records as the current state; `begin_checkout_session` refuses before calling the snapshot. Once card payment is switched on, a customer can pay for an option the branch has marked unavailable, and the order reaches the kitchen carrying it, which needs a call or a refund. The size check was added to the online path in 20260924120000 (`:844-852`), so options are now the only availability level the two paths disagree on.
- Confidence: confirmed by execution; the live flag value was not read (rule 3).
- Suggested fix: add the same lookup, with lazy expiry, to the snapshot's modifier loop, and add the lazy-expiry clause to its product guard so both paths agree; correct ARCHITECTURE.md.
- Live step implied: a money-path migration redefining `compute_order_snapshot` (its hash will move), on owner approval, before card payment is enabled.

### F-DBM-14-003 `branch_modifier_availability` was created without `revoke all`, so default privileges handed anon write and TRUNCATE grants that RLS cannot stop

- Severity: low
- Aspect: authorization
- Where: `supabase/migrations/20260820140000_branch_modifier_availability.sql:47-63`
- Effective: unknown (fixed in the chain; Production state of the second fix not read)
- What is wrong: the file grants `select` to anon and `insert, update, delete` to authenticated but never revokes first, unlike every other table in this package (for example `20260820120000:133-135`). This project's default ACL grants new tables to both client roles directly: on the clone, `pg_default_acl` reads `{anon=arwdDxt,authenticated=arwdDxt,service_role=arwdDxt}`. So anon received INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES and TRIGGER, and authenticated received TRUNCATE, REFERENCES and TRIGGER. RLS blocks the DML (there is no anon write policy), but TRUNCATE ignores RLS. Later files exist only to take these back: `20260919120000:203` (`revoke insert, update, delete ... from anon`) and `20260929120000:93` (`revoke truncate, trigger, references ... from anon, authenticated`).
- Evidence: clone `relacl` at the chain's end is `{anon=r,authenticated=arwd,service_role=arwdDxt,...}`, which is the state after both revokes. CLAUDE.md §8 records `20260929120000` as written and awaiting approval as of 2026-11-11.
- How to reproduce or confirm: on a clone built up to 20260820140000 only, read `relacl` for the table; live, read `relacl` (catalog only).
- Impact: PostgREST exposes no TRUNCATE verb, so the grant is reachable only by a direct database login as a client role, which customers do not have. Defence in depth only.
- Confidence: likely for Production; confirmed for the chain.
- Suggested fix: none in this file; apply `20260929120000` by name when approved.
- Live step implied: the owner-approved apply of `20260929120000`.

### F-DBM-14-004 Two snooze RPCs skip the note-length check, so a long note fails with a raw constraint error naming an internal audit table

- Severity: low
- Aspect: inputs, failure
- Where: `supabase/migrations/20260820140000_branch_modifier_availability.sql:198-224` (`set_modifier_snooze`); `supabase/migrations/20260820120500_branch_delivery_rpcs.sql:115-137` (`set_delivery_area_disabled`)
- Effective: yes
- What is wrong: `set_product_snooze` (`20260820110500:69-71`) and `set_branch_delivery_pause` (`20260820120500:54-56`) reject a note over 500 characters with `22023` and a readable message. These two do not, so the note reaches the audit table's CHECK.
- Evidence: probe, a 501-character note: product `22023 The note must be 500 characters or fewer`; option `23514 new row for relation "branch_availability_events" violates check constraint "branch_availability_events_reason_note_check"`; area `23514 ... "branch_delivery_events_reason_note_check"`.
- How to reproduce or confirm: call each RPC with `repeat('x', 501)` on a clone.
- Impact: nothing invalid is stored; a cashier sees an internal error instead of a validation message, and the console may map it to a generic failure.
- Confidence: confirmed.
- Suggested fix: add the same length check to both.
- Live step implied: a migration, on owner approval.

### F-DBM-14-005 The audit triggers record every write without a JWT subject as `automatic`, the same as the sweeper

- Severity: info
- Aspect: data, truth of comments
- Where: `supabase/migrations/20260820120000_branch_delivery_control.sql:205-206` and `:289-290`; `supabase/migrations/20260820140000_branch_modifier_availability.sql:105-106`
- Effective: yes
- What is wrong: `v_source := case when auth.uid() is null then 'automatic' else 'manual' end`. The comment at `20260820120000:196-197` says this distinguishes an operator's RPC from pg_cron, which is true, but a service-role request, a SQL-editor write or a migration is also null and is recorded as the timer.
- Evidence: in the F-DBM-14-001 probe, plain `update public.branches` statements run as the database owner produced `delivery_paused | automatic` rows indistinguishable from sweeper rows. A grep of `supabase/functions` for `branch_product_availability|delivery_temporarily_closed|branch_delivery_areas` found nothing, so no Edge Function writes these today.
- How to reproduce or confirm: any direct write on a clone, then read the events.
- Impact: an out-of-band change shows up in the audit as automatic. `20260928120000:402-404` also pushes administrators on every such `delivery_paused` row.
- Confidence: confirmed.
- Suggested fix: record `automatic` only when the session is the cron job, or add a third source value.
- Live step implied: none unless fixed.

### F-DBM-14-006 The sweeper "wiring" assertions the header relies on can be satisfied by comments and by sibling clauses

- Severity: info
- Aspect: tests
- Where: `supabase/migrations/20260820121000_sweeper_delivery_resume.sql:14-18`; `supabase/tests/branch_availability_snooze_test.sql:394-403`; `supabase/tests/branch_delivery_control_test.sql:404-417`
- Effective: yes (the checks run against the effective sweeper)
- What is wrong: the header says the suite "pins this function's source text" for `snoozed_until is not null` so the untimed exclusion is never lost. The check is `position('snoozed_until is not null' in pg_get_functiondef(...))`. In the effective body that text appears in a comment ("`snoozed_until is not null` excludes untimed admin closures") and in the option and size clauses, so removing the item clause would not fail it (§3.2).
- Evidence: effective `prosrc` lines 42, 47, 58 and 71 on the clone all contain the literal.
- How to reproduce or confirm: on a clone, recreate the sweeper with the item clause removed and run only block 11 of the snooze suite; it passes.
- Impact: none today. The behavioural cases (`branch_availability_snooze_test.sql:293-320`, `branch_delivery_control_test.sql:250-268`, `place_order_modifier_availability_test.sql:214-224`) do run the sweeper on untimed rows and would fail.
- Confidence: confirmed by reading; the mutation itself was not run.
- Suggested fix: drop the textual pins or make them statement-shaped; rely on the behavioural cases.
- Live step implied: none.

### F-DBM-14-007 The `clear_*` RPCs report success for a branch or area that does not exist

- Severity: info
- Aspect: correctness, inputs
- Where: `supabase/migrations/20260820120500_branch_delivery_rpcs.sql:77-99` and `:154-173`; `supabase/migrations/20260820110500_branch_availability_rpcs.sql:106-138`; `supabase/migrations/20260820140000_branch_modifier_availability.sql:244-270`
- Effective: yes
- What is wrong: idempotency is intended, but there is no existence check, so a wrong id returns the same success shape as a real reopen.
- Evidence: probe as the call centre: `clear_branch_delivery_pause(gen_random_uuid())` returned `{"branch_id": "8a28b51b-...", "delivery_temporarily_closed": false}`.
- How to reproduce or confirm: call any `clear_*` with a random uuid on a clone.
- Impact: a client bug that sends the wrong id looks like success. Low value to an attacker (no data revealed).
- Confidence: confirmed.
- Suggested fix: return `found` in the result, or raise `P0002` when no row exists.
- Live step implied: none unless fixed.

### F-DBM-14-008 Delivery pause has no branch scope and no second factor: one call-centre login can stop delivery at every branch for up to 24 hours each

- Severity: info
- Aspect: authorization
- Where: `supabase/migrations/20260820120500_branch_delivery_rpcs.sql:36-39`, `:84-87`, `:118-120`, `:161-163`
- Effective: yes
- What is wrong: the gate is `is_admin() or is_call_center()`. The effective `is_call_center()` is `coalesce(public.current_app_role() = 'call_center', false)` with no `jwt_has_aal2()`, unlike `is_admin()`, and the RPC takes any branch id. This is the owner decision recorded at `:4-12`; recorded here because the blast radius is not stated anywhere in the file.
- Evidence: probe as a `call_center` profile at AAL1: `set_branch_delivery_pause(<second branch>, 1440, 'other', null)` succeeded. A `branch_staff` operator calling it on its own branch got `42501`, the negative control.
- How to reproduce or confirm: as above, on a clone.
- Impact: a stolen call-centre session (OTP only) can pause delivery at all branches. Each pause is audited, reversible by an administrator and expires within 24 hours.
- Confidence: confirmed for the chain; the number of live call-centre accounts was not read.
- Suggested fix: an owner decision on whether delivery control should require AAL2.
- Live step implied: owner decision; then a migration.

## Reconciliation

Reconciler's checks: every first-only and second-only finding was re-opened in the pinned tree and probed myself on a fresh local clone of `sma_chain_template` (`audit_dbm_14_r1`, every probe in a rolled-back transaction, clone dropped). The current tree (`auditcur3`, `50a2241`) was compared file by file: all eight package files, `20260923120000`, `20260924120000`, `20260919120000`, `20260929120000` and the two paired suites are byte-identical to the pinned tree, and no later migration redefines any function named below. So every "Effective: yes" finding is still present at the current tip, and none was fixed since the pinned commit. No severity was changed and nothing was refuted.

| id            | made by | outcome   | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------- | ------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-14-001  | both    | confirmed | Same defect as S001 (items, options) plus S002 (delivery) in one finding, both medium. My probe: operator `set_product_snooze` on an untimed row gave `false/timed=true`, sweep then `true`; operator `clear_product_snooze` reopened an untimed row; call centre `set_branch_delivery_pause` made an untimed pause timed and the sweep resumed it. Area RPCs (`:144-146`, `:168-170`) have the same shape by reading, not executed.                                 |
| F-DBM-14-002  | both    | confirmed | Same defect as S007, both medium. `20260924120000:855-871` modifier loop checks `m.is_active` only; `branch_modifier_availability` appears once in that file (line 382, `place_order`); `20260820140500:26-32` and `docs/ARCHITECTURE.md:338-340` state the gap; no later file redefines `compute_order_snapshot` (last: `20260924120000:655`).                                                                                                                      |
| F-DBM-14-003  | both    | confirmed | Same defect as S006, both low. `20260820140000:47-48,59` grants with no revoke; clone `pg_default_acl` for tables is `arwdDxt` to anon and authenticated; chain-end `relacl` is `{anon=r,authenticated=arwd,...}` after `20260919120000:203` and `20260929120000:93`. Production state unknown (not read). The two readers' "Effective" fields differ (unknown versus no) but describe the same fact: fixed on the chain, live apply of `20260929120000` unverified. |
| F-DBM-14-004  | both    | confirmed | Overlaps S003 on `set_modifier_snooze`; the first read adds `set_delivery_area_disabled`. 501-character note: product `22023`, modifier `23514`, area `23514` (all reproduced). Both low.                                                                                                                                                                                                                                                                            |
| F-DBM-14-005  | first   | confirmed | `20260820120000:205` and `:289`, `20260820140000:105` all read `case when auth.uid() is null then 'automatic' else 'manual' end`; `20261007120000` does not redefine these emitters. Info.                                                                                                                                                                                                                                                                           |
| F-DBM-14-006  | first   | confirmed | `branch_availability_snooze_test.sql:400` tests `position('snoozed_until is not null' in v_def)`; the effective sweeper body contains the literal on four lines (42 comment, 47, 58, 71 on the clone). Both suites are unchanged at the current tip. Info; the mutation was not run by me either.                                                                                                                                                                    |
| F-DBM-14-007  | first   | confirmed | `clear_branch_delivery_pause(gen_random_uuid())` returned `{"branch_id": ..., "delivery_temporarily_closed": false}`; `clear_product_snooze` (`:126-131`) has no existence check. Info.                                                                                                                                                                                                                                                                              |
| F-DBM-14-008  | first   | confirmed | `is_call_center()` is `coalesce(current_app_role() = 'call_center', false)` (`20260820100500:113`), no AAL2; call-centre profile paused a branch it has no link to for 1440 minutes; branch operator got `42501`. Info; the AAL1 choice is recorded as an owner decision (`20260820100500:143-145`), so the open point is blast radius only.                                                                                                                         |
| F-DBM-14-S001 | both    | confirmed | Same defect as the item and option part of 001; probe reproduced both `set` and `clear` overrides. Both medium.                                                                                                                                                                                                                                                                                                                                                      |
| F-DBM-14-S002 | both    | confirmed | Same defect as the delivery part of 001; probe reproduced the timed conversion, sweep resume, and clear. Both medium.                                                                                                                                                                                                                                                                                                                                                |
| F-DBM-14-S003 | both    | confirmed | Same as the modifier part of 004; `23514` reproduced. Low versus the first read's low.                                                                                                                                                                                                                                                                                                                                                                               |
| F-DBM-14-S004 | second  | confirmed | As admin: `admin_delete_delivery_area(gen_random_uuid())` returned `{"deleted": true}` while `admin_update_delivery_area` for a random id raised `P0002`; `admin_add_delivery_area` stored a 100000-character name; `branch_delivery_events.area_id` is `on delete set null` (`20260820120000:102`). Part (c) (unlocked `max()+1`) read at `20260820120500:260-261`, not raced. Low.                                                                                 |
| F-DBM-14-S005 | second  | confirmed | Fault injection (not run by the second reader): a temporary trigger on `branches` raising when a pause is lifted left the expired item closed (`is_available` false), the delivery pause in place, and the run row `failed` with `XX999`. The effective sweeper body keeps items, options, sizes, delivery and areas in one `begin ... exception when others` block. Low; the run ledger and health card make it visible.                                            |
| F-DBM-14-S006 | both    | confirmed | See F-DBM-14-003.                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| F-DBM-14-S007 | both    | confirmed | See F-DBM-14-002.                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| F-DBM-14-S008 | second  | confirmed | `20260820140500:347` and `:358` update the balance by `+ v_points_earned` and insert an `earn` row at creation; superseded (not effective). I recomputed all three worked orders from the stated arithmetic and they agree (VAT 4.70, 8.22, 4.70; earned 36, 63, 36; redeem row `balance_after` 0). At the current tip `20261019120000` writes `earn_pending` instead, so the defect no longer exists in any current definition. Info.                               |

Findings from the second read that the first lacked, and which stand under their own ids: F-DBM-14-S004 (delivery-area delete and name bounds), F-DBM-14-S005 (one sweeper block couples all expiry classes), F-DBM-14-S008 (superseded loyalty minting, info). Findings from the first read that the second lacked and which stand under their own ids: F-DBM-14-005, -006, -007, -008. Id mapping of the shared findings: 001 = S001 + S002, 002 = S007, 003 = S006, 004 = S003 (plus the area RPC).

What the disagreements say about the package. The two reads agree on every medium finding and on severity throughout; the differences are in coverage, not judgement. The first read reached for audit-trail honesty, test strength and call-centre scope (005 to 008); the second reached for sweeper failure coupling and the delivery-area RPCs' bounds and missing-row handling (S004, S005), plus the superseded `place_order` body (S008). All of those are real, and none is above low, so the package has no critical or high finding. The shared core is a single design gap: the operator and call-centre RPCs never look at whether the row they touch is an administrator's untimed closure, though the headers, `docs/ARCHITECTURE.md:291-293` and the sweeper all promise that boundary. The money-path gap (002/S007) is dormant only while `online_payment_enabled` is false (`docs/APP_STORE_SUBMISSION.md:900`, live value not read) and cannot be closed without touching `compute_order_snapshot`, which CLAUDE.md section 6 freezes pending an owner exception. Independence note: an earlier agent's grep printed single lines from the DBM-14 result files while it audited DBM-28, so the second read's isolation cannot be fully proven; the two reads' differing evidence and my own re-execution make a shared mistake unlikely, and every finding was re-verified here rather than trusted.
