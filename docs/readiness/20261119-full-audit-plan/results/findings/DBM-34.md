# Findings: DBM-34

Package files: `supabase/migrations/20261007120000_audit_trail.sql` (760
lines), `supabase/migrations/20261008120000_admin_loyalty_stats.sql` (176),
`supabase/migrations/20261009120000_admin_lazywait_sync_monitor.sql` (208),
`supabase/migrations/20261010120000_customer_push_device_counts.sql` (190) and
`supabase/migrations/20261011120000_drop_push_devices_admin_select.sql` (121).
Migration versions in prose are written `YYYYMMDD_HHMMSS` to keep digit runs
short.

No critical or high findings. No money-path function is defined in this
package: all five files only assert the `place_order` / `compute_order_snapshot`
pair (`12b6816d256c` / `22e2d4293545`, `md5(pg_get_functiondef)`), and that pair
recomputes on the template clone, so no worked orders apply to this package.

Executed on a clone of `sma_chain_template` (`audit_dbm_34_1`, dropped
afterwards): role-by-role calls of the three new RPCs with real JWT claims and
the production `jwt_has_aal2()` body restored; the `push_devices` read after the
policy drop with two seeded devices; eight inputs to the `record_admin_action`
credential filter; a coupon insert and delete; a direct `service_role` insert
into `admin_action_audit`; catalog reads of every ACL, policy and trigger
definition.

Checked and found sound (not findings):

- **Effectiveness.** `grep -ln` over all of `supabase/migrations` for every
  object name in the package (`order_status_audit`, `audit_order_status_change`,
  `admin_action_audit`, `record_admin_action`, `audit_admin_table_change`,
  `audit_rows_are_append_only`, `admin_loyalty_stats`,
  `admin_lazywait_sync_monitor`, `customer_push_device_counts`) returns only
  this package's files, so every definition is the effective one.
  `push_devices_admin_select` also appears in 20260714_090000 and
  20260810_143000 (the positive control), both earlier.
- **Trigger arguments.** The `app_settings` allowlist is written as adjacent
  string literals across lines (`audit_trail.sql:382-387`). `pg_get_triggerdef`
  on the clone shows them concatenated into one argument, with no missing comma.
- **Ignored columns.** Every function on the clone that writes one of the five
  audited tables was enumerated by regex (`place_order`,
  `insert_order_from_snapshot` and `admin_set_order_status` touch only
  `coupons.usage_count`; `run_loyalty_expiry` only
  `app_settings.loyalty_expiry_next_run_on`; the rest are admin edits). The
  bookkeeping writes are exactly the ignored set, so a customer's order never
  writes an audit row naming the customer. Only `admin_set_order_status` among
  `authenticated`-executable functions updates `orders.status`; the same regex
  found it, which is the positive control.
- **Failure policy.** Neither audit table has a foreign key, unique or
  exclusion constraint (the file's check 9), every NOT NULL column is filled
  from `new.id`, `new.status`, `lower(tg_op)`, `tg_table_name` or a
  `jsonb_build_object`, which cannot be null. The trigger functions carry no
  EXECUTE for client roles, which does not stop them firing (the paired suite's
  CASE 2 and CASE 7 fire them as `authenticated`).
- **Gates.** As outcomes on the clone: `admin_loyalty_stats` and
  `admin_lazywait_sync_monitor` answer an admin and an accountant at aal2 and
  refuse a branch operator, a customer and every aal1 caller with `42501`;
  `customer_push_device_counts` answers only the aal2 admin. This matches
  `is_staff()` / `is_admin()` in 20260810_142000 lines 38-64.
- **Policy drop.** After 20261011_120000 the only policy on `push_devices` is
  `push_devices_select_own`, `(( SELECT auth.uid() AS uid) = customer_id)`. An
  aal2 admin read 0 of 2 seeded rows; the owner read 2;
  `customer_push_device_counts()` returned `{"active_devices": 2, "promo_opt_ins": 1}`.
  The only other readers of `expo_push_token` in the migration tree are the
  own-scoped `export_my_data` and count-only health snapshots.
- **Fingerprints.** All five sha256 values, the five statements md5 values
  (file minus its final newline) and the seven `md5(prosrc)` body hashes that
  `docs/MIGRATIONS.md` rows 105-108 and 112 record recompute exactly (see the
  coverage notes).

### F-DBM-34-001 The admin audit cannot say what was deleted: product names and coupon codes are never recorded

- Severity: low
- Aspect: correctness, data
- Where: `supabase/migrations/20261007120000_audit_trail.sql:295-349` (`public.audit_admin_table_change`), `:353-388` (the five `audit_admin_action` triggers and their allowlists)
- Effective: yes
- What is wrong: The trigger records VALUES only for each table's allowlist and the row's `id` as `target_id`. No allowlist includes a human identifier: `products` and `product_variants` record no name, `coupons` records no `code`, `categories` no name. After a DELETE the row is gone, so the audit row for the deletion identifies it by a UUID that nothing else in the database still holds. The header promises a record of "who ... edited the menu, prices, coupons" (`:3-4`), and for a deletion the trail can say who and when, but not what.
- Evidence: `audit_trail.sql:369` allowlist for coupons is `'type,value,is_active,min_order_amount,max_discount_amount,starts_at,ends_at,usage_limit'`; `:345-346` writes `coalesce(v_new, v_old) ->> 'id'` as `target_id`. On the clone, `insert into public.coupons (code, type, value, is_active) values ('PROBE10', 'percentage', 10, true); delete from public.coupons where code = 'PROBE10';` produced two rows (`insert` and `delete`, `target_id` `43665e75…`), and `select count(*) from public.admin_action_audit where detail::text like '%PROBE10%'` returned `0`.
- How to reproduce or confirm: on a template clone, run the two statements above inside a transaction and read `admin_action_audit where target_table = 'coupons'`; then roll back.
- Impact: an administrator investigating "who deleted coupon X" or "who removed product Y" finds a row with a UUID and prices but no name or code, and has to reconstruct identity from backups or earlier audit rows. Not a security exposure: the columns left out are not secret.
- Confidence: confirmed (executed on the clone).
- Suggested fix: add the identifying columns (`code`, `name_en`, `name_ar`) to the respective allowlists, or always record them for INSERT and DELETE.
- Live step implied: a new migration redefining the triggers, applied on owner approval.

### F-DBM-34-002 Append-only is enforced, authenticity is not: any service-role holder can insert a forged audit row, and the owner can disable the guard

- Severity: low
- Aspect: authorization, truth of comments
- Where: `supabase/migrations/20261007120000_audit_trail.sql:131-151` (`public.order_status_audit`), `:208-231` (`public.admin_action_audit`), `:395-423` (`public.audit_rows_are_append_only` and its four triggers), header `:100-103`
- Effective: yes
- What is wrong: The header says append-only is "ENFORCED, not intended" and refuses UPDATE, DELETE and TRUNCATE "from every role, service_role and the owner included". That holds for those three operations. It does not make the rows trustworthy: `service_role` keeps INSERT on both tables, so a row with any actor, role, action and detail can be written directly, bypassing every rule `record_admin_action` applies (the action allowlist and the credential-key refusal). The table owner can also `alter table ... disable trigger append_only_rows`. The rule in PLAN §3.2, "a gated RPC over a table that the service role can write directly is a convention, not a barrier", applies to `record_admin_action`.
- Evidence: ACL on the clone, `admin_action_audit|{service_role=arwdDxt/root,root=arwdDxt/root,authenticated=r/root}` and the same for `order_status_audit`. `set local role service_role; insert into public.admin_action_audit (actor, actor_role, action, target_table, target_id, detail) values (gen_random_uuid(), 'admin', 'staff_account_delete', 'auth.users', 'forged', '{}') returning id, action;` returned `25|staff_account_delete` (rolled back). The table has no CHECK on `action` (`:212`).
- How to reproduce or confirm: run the insert above on a template clone inside a transaction.
- Impact: whoever holds the service key (every Edge Function, and anyone it leaks to) can plant or pad audit entries. They cannot remove or alter existing ones. The trail is reliable against client roles, which is its main purpose; it is not tamper-evident against the service key.
- Confidence: confirmed (executed on the clone).
- Suggested fix: revoke INSERT on both audit tables from `service_role` (the definer-owned trigger functions and `record_admin_action` insert as the owner and do not need it), and soften the header to say what is enforced.
- Live step implied: a new migration, applied on owner approval.

### F-DBM-34-003 record_admin_action's credential filter is a narrow deny-list, and whatever passes it can never be removed

- Severity: info
- Aspect: data, inputs
- Where: `supabase/migrations/20261007120000_audit_trail.sql:269-274` (`public.record_admin_action`)
- Effective: yes
- What is wrong: The filter `v_detail::text ~* '"[^"]*(password|secret|token)[^"]*"[[:space:]]*:'` refuses keys containing those three words. Keys such as `api_key`, `pwd` and `otp` are accepted. Because the table refuses DELETE and UPDATE from every role (`:416-423`), a credential sent under such a key by a future caller would stay in the table permanently. Today's only caller sends `{ target_role }` (`supabase/functions/staff-accounts/audit.ts:39-51`), so nothing is exposed now. The header describes the filter accurately (`:81-82`), so this is an observation, not a false claim.
- Evidence: on the clone, `record_admin_action(gen_random_uuid(), 'staff_password_reset', 'auth.users', null, d)` gave: `{"api_key": "x"}` accepted, `{"pwd": "x"}` accepted, `{"otp": "123"}` accepted, `{"pass\"word": 1}` accepted, `{"Password": 1}` 22023, `{"a": {"refresh_token": "x"}}` 22023.
- How to reproduce or confirm: call the function with those detail objects as `service_role` on a clone, inside a transaction.
- Impact: none today; a later caller that passes a richer detail could write a secret that only an owner disabling the trigger can delete.
- Confidence: confirmed (executed on the clone).
- Suggested fix: validate the detail against an allowlist of keys (today `target_role` only) instead of a deny-list.
- Live step implied: a new migration, applied on owner approval.

### F-DBM-34-004 The lazywait monitor's "projection keys" self-check verifies a copy of the select, and passes regardless of extra keys when no eligible order exists

- Severity: info
- Aspect: tests, truth of comments
- Where: `supabase/migrations/20261009120000_admin_lazywait_sync_monitor.sql:135-163` (the `do $verify$` block starting at `:82`)
- Effective: yes
- What is wrong: The check runs a hand-copied version of the function's projection, not the function, and UNIONs its keys with the expected list. The comment says this makes sure "no customer field can be among them" (`:137-138`). Because the expected list is UNIONed in, the result equals the expected list whenever the copied select returns no row (no order with a sync state set), whatever the copy names. Even with a row, it inspects the copy, so a drift between the copy and the body (`:59-68`) would not be caught. The actual guard on the function is the `prosrc` regex at `:166-169`, plus the paired suite `supabase/tests/admin_lazywait_sync_monitor_test.sql`, which calls the function and checks the key set. Name resolution is the only property the copy proves.
- Evidence: `:154-158` `union select unnest(array['id','order_number', ...])`; on the clone `select count(*) filter (where lazywait_sync_state is not null and lazywait_sync_state <> 'skipped') from public.orders` returned `0`, so the copied select contributed no key there. The migration applied cleanly (`results/dynamic/sql-ci-run.log:165`).
- How to reproduce or confirm: in a scratch copy of the block, add `o.customer_phone` to the copied select only and run it on an empty template clone; it passes.
- Impact: none at runtime; a reviewer may count this check as stronger evidence than it is.
- Confidence: confirmed by reading; the no-row case observed on the clone.
- Suggested fix: derive the keys from `public.admin_lazywait_sync_monitor(1)` called as a staff identity on seeded data, or drop the claim from the comment.
- Live step implied: none (file is applied; a comment-only change has no live effect).

## Reconciliation

Reconciler's own checks: all five package files are byte-identical at the
current tip (`cmp` against auditcur3, 50a2241); the only later migration that
names an audit table is `20261019120000_loyalty_points_reservation.sql:127`, a
comment, so nothing in the package was changed or fixed since the pinned
commit. Executed on a fresh clone of `sma_chain_template`
(`audit_dbm_34_r1`, dropped afterwards; the local cluster was down and started
once with `pg_ctlcluster`). No finding was refuted and no severity was changed.
There are no critical or high findings in either read.

| id            | made by             | outcome                            | evidence                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------- | ------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-34-001  | first               | confirmed (low)                    | `audit_trail.sql:369` coupons allowlist has no `code`; on the clone, insert then delete of a coupon gave a `delete` row with a `target_id` and `detail::text like '%RECON10%'` = false. Present at the tip (files identical).                                                                                                                                                                     |
| F-DBM-34-002  | both (second: S002) | confirmed (low, severities agree)  | `audit_trail.sql:150`, `:230` revoke only `public, anon, authenticated`; as `service_role` an insert into `admin_action_audit` returned `staff_account_delete`; `role_table_grants` lists INSERT, UPDATE, DELETE, TRUNCATE for `service_role`. Both describe forgery by insert; S002 adds the comment at `:145-146` ("Written only by the ... trigger").                                          |
| F-DBM-34-003  | both (second: S003) | confirmed (info, severities agree) | `audit_trail.sql:269` regex; `record_admin_action(..., '{"api_key":"x"}')` accepted on the clone. S003 adds that a string value containing an escaped `"password":` is refused too; not re-run, follows from the regex running over `v_detail::text`.                                                                                                                                             |
| F-DBM-34-004  | first               | confirmed (info)                   | `admin_lazywait_sync_monitor.sql:154-158` unions the expected key list into the copied select's keys, so with no qualifying order the check passes whatever the copy names; the clone holds 0 such orders. The real guard is the `prosrc` regex at `:166-169`.                                                                                                                                    |
| F-DBM-34-S001 | second              | confirmed (low)                    | Clone, superuser, rolled back: with `session_replication_role = replica`, `UPDATE 1` and `DELETE 1` on `admin_action_audit` pass the append-only triggers. Header `:100-101` says "every role, service_role and the owner included". Hosted reachability stays unknown, as the second read says. First read's 002 mentions only the owner disabling the trigger; replica mode is the extra point. |
| F-DBM-34-S004 | second              | confirmed (low)                    | `pg_trigger` on `integration_settings` returns only `set_integration_settings_updated_at`; header `:113-119` excludes it by design, so this is a coverage gap against CLAUDE.md section 5, not a broken claim.                                                                                                                                                                                    |
| F-DBM-34-S005 | second              | confirmed (low)                    | With a `for select to authenticated using (customer_id is not null)` policy added on the clone, the file's own count query (`drop_push_devices_admin_select.sql:62-67`) returned 0, i.e. it passes. `anon` holds SELECT on `expo_push_token` (`has_column_privilege` true); the lone policy is `(( SELECT auth.uid() AS uid) = customer_id)`.                                                     |
| F-DBM-34-S006 | second              | confirmed (low)                    | `grep -c "product_variants\|categories" supabase/tests/audit_trail_test.sql` is 0; positive control `grep -c coupons` is 9. Same at the tip.                                                                                                                                                                                                                                                      |
| F-DBM-34-S007 | second              | confirmed (info, suspected)        | `lazywait-sync/index.ts:825-828` (tip `:919-921`) `safeErr` scrubs only bearer tokens, stored as `sync_last_error` (`:617`, `:631`, `:670`); `lazywait.ts:1197` returns the provider's `message`. Whether the POS echoes customer input is unknown here, as stated.                                                                                                                               |
| F-DBM-34-S008 | second              | confirmed (info)                   | `md5(pg_get_functiondef(place_order))` on the clone is `7078c7ddc36e...`, not the pinned `12b6816d256c`, so a re-apply of any of the five files raises. Fails closed.                                                                                                                                                                                                                             |
| F-DBM-34-S009 | second              | confirmed (info)                   | Only `supabase/functions/staff-accounts/index.ts` names the audit tables outside migrations at the tip (a writer); no reader in `src` or `apps`.                                                                                                                                                                                                                                                  |

Disagreements. The two reads overlap on the three audit-table findings (002,
003 and their S002, S003), with the same severities and the same effect. The
first read found two things the second did not: that deletions record no
identifying name or code (001) and that the Lazywait projection self-check is
weaker than its comment (004). The second read found seven things the first
did not, and all seven stand under their `F-DBM-34-S` ids: replica-mode bypass
of the append-only guards (S001), no audit of `integration_settings` (S004),
the push-policy check a word can satisfy (S005), no test firing the variant and
category triggers (S006), free-text POS errors in the monitor (S007), the
one-shot money-path pins (S008) and an audit trail nobody reads (S009). The
pattern is that the first read stayed inside what the files assert about
themselves, while the second looked at what the files leave out or what the
platform can still do around them. The package is sound on its main controls
(gates, grants, trigger allowlists, fingerprints); every finding is low or info
and none is a security exposure for customers.
