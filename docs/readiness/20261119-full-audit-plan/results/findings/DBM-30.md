# Findings: DBM-30

Package files: `supabase/migrations/20260927120000_admin_push_subscriptions.sql`
(400 lines), `supabase/migrations/20260928120000_admin_push_closure_notifications.sql`
(983 lines), `supabase/migrations/20260929120000_db_advisor_hardening.sql`
(232 lines) and `supabase/migrations/20260930120000_product_variants_guest_read.sql`
(107 lines). Migration versions in prose are written `YYYYMMDD_HHMMSS` to keep
digit runs short.

No critical or high findings. None of the four files defines or redefines a
money-path function, so the §5.2 worked orders do not apply; each only asserts
the money-path pair, which still hashes `12b6816d256c` / `22e2d4293545` at the
end of the local chain (`notes/schema-state/DBM-30.md`).

Every executed check below ran on `audit_dbm_30_1`, a clone of
`sma_chain_template`, inside transactions that were rolled back. The clone was
dropped afterwards.

Checked and found sound (not findings):

- all thirteen `%admin_push%` functions: `anon` cannot execute any; the three
  console RPCs are executable by `authenticated`, the rest by `service_role`
  only; every one pins `search_path`;
- both new tables have RLS on, zero policies and no client privilege of any
  kind (`has_table_privilege` over all seven privileges, false for both roles);
- a role holding INSERT on the two audit tables but no EXECUTE on the trigger
  functions fires both triggers and the notice is queued, which is the claim
  `20260929_120000` (lines 28-36) rests on;
- product closure, tier closure and delivery pause enqueue with the copy the
  header describes; a reopen, an `area_disabled` event and a closure with
  `admin_push_enabled = false` enqueue nothing;
- the event-table columns the triggers read (`action`, `modifier_id`,
  `product_id`, `variant_id`, `duration_minutes`, `branch_id`, `id`) all exist,
  and every name column the composers concatenate is `NOT NULL`, so the
  swallowed-exception path is not hit on ordinary data;
- claim/finalize: a wrong token returns false; three failed attempts end in
  `failed` with `attempt_count = 3`; a fourth claim returns nothing;
- the incomplete-Vault driver path writes `last_error` and returns NULL;
- anon and a non-staff authenticated caller see active tiers only; staff
  policies at chain end are exactly the three the file creates;
- all four paired suites pass on the clone, all four file sha256 values and
  all thirteen body `md5(prosrc)` values recorded in `docs/MIGRATIONS.md` rows
  101-103 and 109 recompute.

### F-DBM-30-001 An admin's web-push subscription survives losing the admin role, and the sender still targets it

- Severity: low
- Aspect: authorization; data
- Where: `supabase/migrations/20260927120000_admin_push_subscriptions.sql:65-90` (`admin_push_subscriptions`), `:112-159` (`save_admin_push_subscription`), `:161-178` (`delete_admin_push_subscription`); consumer `supabase/functions/admin-push-dispatch/index.ts:255-268`
- Effective: yes (no later migration references `admin_push_subscriptions`; grep across `supabase/migrations/*.sql` returns only this file and `20260928_120000`)
- What is wrong: subscription rows are keyed only by `admin_id` with `on delete cascade`, so they disappear only when the profile is deleted. Nothing removes them when the profile's role changes from `admin` to anything else: `public.profiles` carries only `set_profiles_updated_at` and `trg_profiles_text_bounds`. The queue sender selects every row (`.from('admin_push_subscriptions').select('id, endpoint, p256dh, auth, lang, failure_count')`, no role filter), so a former administrator's browser keeps receiving every branch's closure notices. The former admin also cannot remove the row through the RPC, because `delete_admin_push_subscription` is itself gated on `is_admin()` (line 168).
- Evidence: `:67` `admin_id uuid not null references public.profiles(id) on delete cascade,`; `:127` `if not public.is_admin() then`; `:168` the same gate on delete. Catalog: `select tgname from pg_trigger where tgrelid='public.profiles'::regclass and not tgisinternal` returns the two triggers above only. Clone probe: create an auth user, set role `admin`, call `save_admin_push_subscription` as that user, then `update profiles set role = 'customer'`; `NOTICE: rows after demotion: 1`.
- How to reproduce or confirm: on a clone, run the probe above; then read `index.ts:255-268` to see the unfiltered selection.
- Impact: a demoted administrator (or one moved to branch staff or call centre) continues to receive operational notices naming branches, items and pause durations until they revoke browser permission themselves. No customer data is in the payload (`admin_push_outbox` holds a branch, an item and a duration). `CLAUDE.md` §7 describes the channel as reaching "administrators who opted in".
- Confidence: confirmed (catalog and probe)
- Suggested fix: filter recipients on the current role at send time (join `profiles.role = 'admin'` in the sender's read), or delete a user's rows when their role leaves `admin`.
- Live step implied: an Edge Function deploy or a migration apply (§5), whichever is chosen

### F-DBM-30-002 The scheduler signature verifier has no executing test

- Severity: medium
- Aspect: tests; authorization
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:551-610` (`verify_admin_push_dispatch_signature`)
- Effective: yes (only definition; grep `function public.verify_admin_push_dispatch_signature` matches only line 551)
- What is wrong: this function is the only gate on the scheduler path of `admin-push-dispatch`, which is reachable without a JWT. No SQL suite calls it. The only test that names it, `supabase/functions/_shared/adminPushWiring.test.ts:277-286`, checks the Edge Function's source text (`expect(c).toContain("rpc('verify_admin_push_dispatch_signature'")`), not the function's behaviour. A regression in the timestamp window, the comparison or the Vault lookup would pass CI. The twin function for alert dispatch is executed by `supabase/tests/operations_alert_email_dispatch_test.sql`, so the pattern exists and was not followed here.
- Evidence: `grep -rln "verify_admin_push_dispatch_signature\|verify_operations_alert_dispatch_signature" supabase/tests supabase/functions .github scripts` returns `supabase/tests/operations_alert_email_dispatch_test.sql` (the known positive, for the twin) and no SQL test for this function. `supabase/tests/admin_push_closure_notifications_test.sql` names neither. Executed by hand on the clone: empty nonce gives `f`, a malformed timestamp gives `f`, a correctly signed current timestamp gives `t`.
- How to reproduce or confirm: run the grep above; the hand probe is in `notes/claims/DBM-30.md`.
- Impact: an undetected regression could let an unauthenticated caller trigger a queue drain. The drain only sends notices that are already queued, to opted-in administrators, so the damage from a broken gate is bounded; the gap is in the test, which the severity table rates medium on an access path.
- Confidence: confirmed (search with a known positive)
- Suggested fix: add SQL cases for a good signature, a wrong signature, a stale timestamp, a missing secret and an infinite timestamp.
- Live step implied: none (tests only)

### F-DBM-30-003 An infinite timestamp makes the signature verifier raise, contrary to its own comment

- Severity: low
- Aspect: inputs; failure; truth of comments
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:578-587` (`verify_admin_push_dispatch_signature`); same shape at `supabase/migrations/20260903130000_operations_alert_dispatch_scheduler.sql:104` (another package)
- Effective: yes
- What is wrong: lines 578-579 say "A malformed timestamp is a denial, not an exception: this is reachable from an unauthenticated path and must not turn attacker input into a 500." The cast is guarded, but `'infinity'` and `'-infinity'` cast successfully, and the following line `if abs(extract(epoch from (now() - v_when))) > 600 then` sits outside the guard and raises.
- Evidence: clone probe `select verify_admin_push_dispatch_signature('n', 'infinity', 'y');` gives `ERROR: cannot subtract infinite timestamps` / `CONTEXT: ... line 23 at IF`. The caller maps any RPC error to a denial: `supabase/functions/admin-push-dispatch/index.ts:158` `if (error) return json({ error: 'unauthorized', code: 'unauthorized' }, 401);`.
- How to reproduce or confirm: run the probe above on a clone.
- Impact: no authorization bypass and no 500 at the endpoint, because the Edge Function turns the error into 401. An unauthenticated caller can write an ERROR line into the Postgres log per request, and the comment's guarantee is untrue at the database layer.
- Confidence: confirmed
- Suggested fix: move the window check inside the guarded block, or reject `isfinite(v_when) = false` before subtracting.
- Live step implied: a migration apply (§5)

### F-DBM-30-004 The stored comment on the dispatch driver says it raises on incomplete Vault; it does not

- Severity: low
- Aspect: truth of comments; failure
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:717-718` (`comment on function public.invoke_admin_push_dispatch()`), body `:671-693`
- Effective: yes (no later migration comments on or redefines the function)
- What is wrong: the catalog comment ends "raises if Vault is incomplete once there is work." The body deliberately does the opposite: lines 671-693 explain why it records `last_error` on the held rows, raises a WARNING and returns NULL. An operator reading `\df+` or the catalog would look for a failed run in `cron.job_run_details`, which never appears; the run succeeds.
- Evidence: `:686-692` `if v_project_url is null or v_secret is null then update ... set last_error = 'dispatch not configured: ...'; raise warning ...; return null;`. Clone: `obj_description('public.invoke_admin_push_dispatch()'::regprocedure,'pg_proc')` returns the "raises" text; invoking the driver with one pending row and no project-URL secret returns NULL, leaves the row `pending` with that `last_error`, and emits only `WARNING: admin push dispatch Vault configuration is incomplete; 1 notification(s) held`.
- How to reproduce or confirm: run the two statements above on a clone.
- Impact: misleads whoever diagnoses a silent admin-push outage; the rows do show the cause in `last_error`.
- Confidence: confirmed
- Suggested fix: correct the `comment on function` text.
- Live step implied: a migration apply (§5)

### F-DBM-30-005 Several self-verification checks are weaker than the text around them says

- Severity: info
- Aspect: the migration as a file; truth of comments
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:15-17` with `:838-861` (assertion 10.5) and `:807-822` (10.3); `supabase/migrations/20260927120000_admin_push_subscriptions.sql:330-347` (5.6)
- Effective: no (verification blocks run once at apply; both files are recorded as applied in `docs/MIGRATIONS.md` rows 101-102)
- What is wrong: the header says "the verification block at the end asserts their bodies did not move"; 10.5 asserts only that each closure RPC exists and that its `prosrc` does not contain `admin_push`, so any other change to those bodies would pass. 10.3 says the outbox has "no grant either" but tests only SELECT and INSERT (the `revoke all` at `:158` does remove the rest, confirmed on the clone). 5.6 uses `position('is_admin()' in v_src)`, which a comment inside the body could satisfy.
- Evidence: the quoted lines. Clone: `has_table_privilege(role, 'public.admin_push_outbox', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')` is false for both client roles, so the outcome is right even though the check is narrower than stated.
- How to reproduce or confirm: read the lines; for 10.5, alter a closure RPC body without mentioning `admin_push` and re-run the block; it passes.
- Impact: none today; these checks would not catch the regressions their wording implies on a replay.
- Confidence: confirmed
- Suggested fix: hash the five closure RPC bodies before and after, test every table privilege, and strip comments before the `is_admin()` text check.
- Live step implied: none

### F-DBM-30-006 Finalize has no status fence, so a late result can overwrite an expired row

- Severity: info
- Aspect: concurrency and idempotency
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:498-525` (`finalize_admin_push_notification`), `:637-641` (expiry in `invoke_admin_push_dispatch`)
- Effective: yes
- What is wrong: the expiry sets `status = 'skipped'` on `pending` and `processing` rows older than two hours but leaves `claim_token` in place, and finalize fences only on `claim_token`, not on `status = 'processing'`. A dispatcher that finishes after its row expired can turn `skipped` back into `sent` or `pending`.
- Evidence: clone probe: claim a row, age it three hours, run the driver (row becomes `skipped`, `claim_token is not null` = `t`), then `finalize_admin_push_notification(id, token, 'sent')` returns `t` and the row reads `sent`.
- How to reproduce or confirm: the probe above.
- Impact: negligible: a lease is five minutes and a dispatcher would have to straddle the two-hour boundary; a row put back to `pending` is expired again on the next tick, and `sent` is then the truth.
- Confidence: confirmed
- Suggested fix: add `and o.status = 'processing'` to the finalize predicate, or clear `claim_token` on expiry.
- Live step implied: a migration apply (§5) if adopted

### F-DBM-30-007 The Arabic duration rule is only right below 100 minutes

- Severity: info
- Aspect: correctness; truth of comments
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:167-182` (`admin_push_duration_ar`)
- Effective: yes (later change is only `alter function ... set search_path`, `20260929_120000:73`)
- What is wrong: the comment says Arabic counts 1, 2, 3-10 and 11+ differently, and the function applies that to the whole number. For 101 to 1440 the counted form follows the last two digits (for example 103 to 110 take the plural `دقائق`), so values such as 105 render as `لمدة 105 دقيقة`. The closure RPCs accept 1 to 1440 (`c_max_minutes constant integer := 1440`).
- Evidence: `:176-177` `when p_minutes < 11 then 'لمدة ' || p_minutes::text || ' دقائق' else 'لمدة ' || p_minutes::text || ' دقيقة'`. The console offers only 30, 60, 180, 360 and 720 (`src/components/ops/branchConsole.test.ts:55`), all of which render correctly.
- How to reproduce or confirm: `select admin_push_duration_ar(105);` on a clone.
- Impact: wording only, in an admin-facing notice, and only for durations the console does not offer.
- Confidence: likely (grammar judgement; a native read would settle it)
- Suggested fix: base the form on `p_minutes % 100` for values above 100.
- Live step implied: none unless adopted

## Reconciliation

Reconciled by reading the pinned files and the current tip (`auditcur3`,
`50a2241`) myself. All four package migrations are byte-identical in both trees
(`cmp` clean), so nothing in this package has been fixed since the pinned
commit; `supabase/functions/admin-push-dispatch/index.ts` and
`supabase/functions/_shared/adminPush.ts` are also identical in both trees.
Nothing was refuted. I executed the probes below on a throwaway clone of
`sma_chain_template` (rolled back, clone dropped): `admin_push_duration_ar(105)`
returns `لمدة 105 دقيقة`; `verify_admin_push_dispatch_signature('n','infinity','y')`
raises `cannot subtract infinite timestamps` (`line 23 at IF`) while a malformed
string returns `f`; the catalog comment on `invoke_admin_push_dispatch()` still
says "raises if Vault is incomplete once there is work"; the product copy tag is
byte-identical for one product at two branches; a `processing` row with
`attempt_count = 3` and a ten-minute-old lease is not returned by
`claim_admin_push_notifications` and stays `processing`; and `finalize` with the
old token turns a `skipped` row into `sent`. One severity changed:
F-DBM-30-001 is raised from low to medium (second read's F-DBM-30-S001), see
the table. Critical or high findings in this package: none.

| id                                      | made by     | outcome                          | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------- | ----------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-30-001 / F-DBM-30-S001            | both        | upgraded, low to medium          | `20260927120000:67` cascade is the only cleanup; `:168` the delete RPC needs `is_admin()`; `admin-push-dispatch/index.ts:255-257` selects every row with no role filter in both trees; no later migration names the table (grep over the tip finds only `20260927120000` and `20260928120000`). A person who lost admin cannot unsubscribe. PLAN 3.3 medium: a control weaker than documented.                                                                                                                                                           |
| F-DBM-30-002 / F-DBM-30-S002            | both        | confirmed, medium (agree)        | `grep -rn verify_admin_push_dispatch_signature supabase src e2e .github scripts` at the tip: the handler (`index.ts:148`) and `adminPushWiring.test.ts:279` only; the known positive `claim_admin_push_notifications` is found in `admin_push_closure_notifications_test.sql`. Fixed: no.                                                                                                                                                                                                                                                                |
| F-DBM-30-003 / F-DBM-30-S003            | both        | confirmed, low (agree)           | Clone call with `'infinity'` raises at `:585` (`abs(extract(epoch from (now() - v_when)))`), outside the guarded cast at `:581-584`; handler maps the error to 401 (`index.ts:158`). Fixed: no.                                                                                                                                                                                                                                                                                                                                                          |
| F-DBM-30-004 / F-DBM-30-S006 (1)        | both        | confirmed, low (agree)           | `:717-718` comment "raises if Vault is incomplete"; body `:686-692` updates `last_error`, `raise warning`, `return null`. Catalog comment read back on the clone. Fixed: no.                                                                                                                                                                                                                                                                                                                                                                             |
| F-DBM-30-005 / F-DBM-30-S009 / S006 (2) | both        | confirmed; grade settled at info | 10.3 tests only SELECT and INSERT (`:817-821`), 10.5 only existence and `not like '%admin_push%'` (`:838-860`), 10.6 `not like '%exception when others%'` (`:885`), 5.6 `position('is_admin()' in v_src)` (`subscriptions:344`). First read: info, effective no; second: low, effective yes. Settled at info: the paired suites assert the behaviour (CASE 9 breaks the composer and asserts the closure lands; `admin_push_subscriptions_test.sql` CASE 3 asserts `42501` for a customer on all three RPCs), so the apply-time block is a second layer. |
| F-DBM-30-006 / F-DBM-30-S007 (a)        | both        | confirmed (info for (a) alone)   | Finalize fences on `claim_token` only (`:498-525`) and the expiry (`:637-641`) leaves the token; clone: `finalize` on a `skipped` row returns `t` and the row reads `sent`. First read info, second low. The low grade is carried by S007, which adds (b) below; (a) alone has negligible effect.                                                                                                                                                                                                                                                        |
| F-DBM-30-007                            | first only  | confirmed, info                  | `admin_push_duration_ar` (`:167-182`) branches on the whole number; clone: 103, 105 and 111 all give `لمدة N دقيقة`, though 103 to 110 take the counted plural. Closure RPCs accept 1 to 1440 (`20260820110500:60`, `20260923120000:289`); the console offers only 30, 60, 180, 360 and 720 (`branchConsole.test.ts:55`). Suite CASE 6 stops at 30. Grammar is a judgement: likely, not confirmed. Fixed: no.                                                                                                                                            |
| F-DBM-30-S004                           | second only | confirmed, low                   | `:238` `'variant:' \|\| p_variant_id::text` and `:253` `'product:' \|\| p_product_id::text` carry no branch, while the title names it and the delivery tag does (`:290`). Clone: the same product at two branches gives identical tags. The suite pins the tag shape (`:178`). Tray replacement not observed in a browser. Fixed: no.                                                                                                                                                                                                                    |
| F-DBM-30-S005                           | second only | confirmed, low                   | `subscriptions:132-137` checks only non-blank; no scheme or length test; `:146-157` `on conflict (endpoint) do update set admin_id = excluded.admin_id` reassigns the row; save stores `trim(p_endpoint)` (`:146`) while delete compares the raw value (`:174`). The sender compensates with a host allowlist (`adminPush.ts:281-284`, `refusePushEndpoint`). Fixed: no.                                                                                                                                                                                 |
| F-DBM-30-S006 (3)                       | second only | confirmed, info-grade            | The `20260927120000` header (`:6`) says "two columns' worth of configuration"; the file adds one column, `admin_push_vapid_public_key` (`:58`). The rest of S006 is rows 4 and 5 above. Fixed: no.                                                                                                                                                                                                                                                                                                                                                       |
| F-DBM-30-S007 (b)                       | second only | confirmed, low                   | `claim` takes `pending` or an expired `processing` lease, and only `attempt_count < p_max_attempts` (`:447-452`); a dispatcher dying on its third attempt leaves `processing` with `attempt_count = 3`, never reclaimed (clone: claim returns 0 rows, row stays `processing`) until the two-hour expiry marks it `skipped` with "expired before dispatch". Fixed: no.                                                                                                                                                                                    |
| F-DBM-30-S008                           | second only | confirmed, info                  | `claim_admin_push_notifications` (`:414-466`) never reads `admin_push_enabled`; grep of `supabase/functions` and `src` at the tip finds no reference (the same search for `admin_push_subscriptions` finds the handler, so it works). The column comment (`:91-92`) says it "stops queued rows being sent", true for the cron path only; the comment does also say "checked by both the enqueue triggers and the pg_cron driver". Replay of a scheduler signature within ten minutes was not run. Fixed: no.                                             |
| F-DBM-30-S010                           | second only | confirmed, info; not effective   | `branch_id` FK at `:106` has no index in its own file; `20261017120000_advisor_fixes.sql:201` creates `admin_push_outbox_branch_id_idx`, inside the pinned tree and identical at the tip. Already fixed before the pinned commit.                                                                                                                                                                                                                                                                                                                        |
| F-DBM-30-S011                           | second only | confirmed, info                  | `:172-173` and `:190` treat `p_minutes <= 0` as "until further notice"; the source trigger stores `greatest(0, ceil(...))` (`20260820110000:216`) and logs any window change as `closed` (`:190-194`). Zero is not reachable through the RPCs, which reject `p_minutes <= 0` (`20260820110500:60`, `20260923120000:289`), so only a direct write produces it; the re-announced extension is reachable. Fixed: no.                                                                                                                                        |

Counts: findings made by both reads, 6 (F-DBM-30-001, -002, -003, -004, -005,
-006, matched to S001, S002, S003, S006(1), S009 with S006(2), S007(a)); first
only, 1 (F-DBM-30-007); second only, 7 (S004, S005, S006(3), S007(b), S008,
S010, S011); refuted, 0.

Real findings the first read lacked, which stand under their S ids:
F-DBM-30-S004 (low), F-DBM-30-S005 (low), F-DBM-30-S007 (low; its part (b) is
new), F-DBM-30-S006 (its part (3) only; parts (1) and (2) are F-DBM-30-004 and
-005), F-DBM-30-S008, F-DBM-30-S010 and F-DBM-30-S011 (all info). The second
read lacked F-DBM-30-007, which stands as first-read.

What the disagreements say. Both readers found the same two substantive gaps
(the subscription that outlives its owner's admin role, and the untested
scheduler verifier) and the same two comment and self-check weaknesses, by
execution, and agreed on their effect. The disagreements were all about grade
or about how much of a cluster to split out, never about whether the code does
what was claimed. The second read was wider on the queue state machine, the
write boundary of the subscription RPC and the notification copy; the first
read caught the Arabic count rule the second did not. The only grade I moved
is F-DBM-30-001: the first read weighed the payload (no customer data) and
rated it low, but the defect is that revoking admin access does not revoke this
channel, and the person cannot remove it, which is an access-lifecycle control
weaker than the channel's own description. The package's SQL is sound where it
matters (grants, RLS, search_path, trigger isolation, the fenced claim): what
it lacks is lifecycle handling of the subscriber, a test on its only
unauthenticated gate, and verification text that claims more than it asserts.
The two later files (`20260929120000`, `20260930120000`) were clean in both
reads and were not re-audited here.
