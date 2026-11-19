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
