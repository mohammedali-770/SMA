# DBM-08 slice 2: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql` lines 2047-2771

Range read: 2047-2771

Read from disk in the audit worktree (file blob `1c02d4c2781a`, matches
`ledger.tsv`; `git hash-object` printed the same value; `wc -l` printed 2771),
in consecutive ranges with no gap: 2047-2200, 2201-2450, 2450-2640,
2640-2771. Slice 1's note was read first. No document records a fingerprint
for this file, and slice 1's whole-file `grep -c '\\u'` printed `0`.

This part of the file closes `operations_digest_build()` (the English
rendering branch, the return shape, and its service-role-only grant at
2143-2146), then defines the daily digest generator
`operations_digest_generate()` (2152-2311, service-role only), the staff
preview `operations_digest_preview()` (2315-2359), the settings projection
`operations_alert_settings_safe()` (2367-2379), five `is_staff()`-gated staff
read RPCs (`operations_alerts_admin_summary`, `operations_alerts_list`,
`operations_alert_timeline`, `operations_digest_list`,
`operations_alert_settings_get`) and the `is_admin()`-gated whitelist patch RPC
`operations_alert_settings_update()` (2639-2771).

Checked against:

- **Effective definitions.** `grep -ln "function public.<name>(" supabase/migrations/*.sql`
  for each of the ten names (known positive: every name's own definition in
  this file was listed). Only `operations_digest_generate` and
  `operations_alert_settings_update` (both `20260903120000_operations_alert_email_dispatch.sql`,
  at `:268` and `:442`) and `operations_digest_build`
  (`20260915120000_digest_external_delivery_line.sql:40`) are redefined. The
  other seven are effective here. A grep of all later migrations for the ten
  names finds no later `revoke`, `grant`, `alter function` or `comment on`.
- **Catalog on a full-chain clone** (`audit_dbm_08_s2`, cloned from
  `sma_chain_template`, dropped at the end): every function here has
  `search_path=public`; the staff RPCs and the settings RPC are
  `prosecdef=t` with ACL `{authenticated=X, service_role=X, owner}`; build,
  generate and the projection are `{service_role=X, owner}`. No function grants
  `anon` (the `revoke … from public, anon` form is used throughout).
  `is_staff()` is `current_app_role() in ('admin','accountant') and jwt_has_aal2()`,
  and every staff RPC raises 42501 before its first read; the settings RPC
  checks `is_admin()` before its `for update` read.
- **Volatility claims.** The preview's comment (2312-2313) says it is
  structurally incapable of writing. Preview, build and
  `operations_health_snapshot_internal` are all `provolatile=s` on the clone,
  so the claim holds for the direct call chain. The projection is labelled
  `immutable` and is not (D2-5).
- **Generator behaviour, executed on the clone with the effective body.** With
  `digest_generation_enabled = true` and `digest_local_time = '23:00'`, 72
  hourly ticks from 2026-11-01 00:00 Riyadh produced 6 digests for local dates
  2026-10-31, 2026-11-01 and 2026-11-02 (one per language). The previous-day
  window and the one-per-day/language idempotency work. With `'23:30'` or
  `'24:00'` the same 72 ticks produced 0 digests (D2-1).
- **Advisory locks.** The generator's key (a nine-digit constant ending `…603`, line 2160) differs from
  the evaluator's (ending `…602`, line 1552; both share the prefix `829134`); the only other use is the effective
  redefinition (`20260903120000…:276`). The generator also locks the settings
  row `for update` (2186-2189), so an admin settings update waits for a running
  generation; no lock-order inversion exists, because each takes only that one
  row lock.
- **The "dormant" / "no external delivery" claims.** True when written, and
  superseded: the RPC refusal at 2678-2685 and the forced `false` at 2751 were
  removed by `20260903120000`, and on the clone
  `operations_alert_settings_update('{"external_dispatch_enabled":true}')`
  returned `true` (inside a rolled-back transaction). The rendered footer
  sentences at 2054 and 2110 are not effective, because `20260915120000`
  derives that line from the flag. The catalog comments are still the old ones
  (D2-3).
- **Tests.** `supabase/tests/operations_alerts_digest_test.sql:752-782` and
  `operations_alerts_activation_test.sql:240-253` cover the before-time gate at
  the default 08:00 only. `operations_alerts_digest_test.sql:75-82` pins the
  ACL and volatility table for these functions; `grep -n
  operations_alert_settings_safe` of that test prints nothing, while the same
  grep for `operations_alert_settings_update` finds `:82`, so the projection's
  `immutable` label is not pinned by it. `:169` calls the timeline only with a random
  id. No test sets a late `digest_local_time`, a POSIX timezone, or more than
  200 events.

Lens notes with no finding:

- **Inputs.** `operations_alerts_list` validates status and severity, clamps
  the limit to 1..500, and filters `p_subsystem` as a bound parameter.
  `operations_digest_list` clamps to 1..90. The preview rejects languages other
  than `en`/`ar`, except that `null not in (…)` is null, so a null language
  passes and renders English with `"language": null` (harmless). The settings
  RPC accepts only whitelisted keys, checks JSON types, and caps
  `system_rule_overrides` at 4,000 characters. A huge number (`1e30`) for a
  reminder field raises `integer out of range` (22003) instead of the RPC's
  P0001 message, which is still a refusal.
- **Data.** Every client-facing payload is built from named columns or the
  projection that strips `updated_by`. `safe_evidence` went through the
  sanitizer (slice 1). The digest carries subsystem ids, states and counts, no
  customer data.
- **Money.** No money-path object is defined in this slice, so §5.2's worked
  orders do not apply.
- **Time.** The period is `[local day − 1 at tz, local day at tz)`, computed
  in the configured timezone and printed in UTC with the label "(UTC)". The
  preview uses the current local day so far, with `greatest(now(), start + 1s)`
  to keep the window non-empty.
- **Concurrency.** Overlap is skipped by the advisory lock and recorded as
  `overlap_skipped`. The `exists` pre-check plus `on conflict … do nothing` on
  `operations_digest_runs_one_per_day` and on the outbox idempotency key make a
  repeat call a no-op. The run row is inserted before the lock, so an overlap
  leaves a visible `skipped` row.
- **State machine (`operations_alert_runs`, kind `digest`).** `running` →
  `skipped` (overlap, settings missing, disabled, before time), `failed`
  (invalid timezone, or any error in the work block), or `success`. All
  transitions happen in the same transaction as the insert, so no row is left
  `running` by a killed session.

### Schema state (objects this slice creates, alters, drops or grants on)

| Kind     | Name                                                                       | Line(s)          | Effective definition                                                                             |
| -------- | -------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------ |
| grant    | `operations_digest_build(text,timestamptz,timestamptz,date,text,boolean)` revoke/grant | 2143, 2145 | yes for the ACL (no later grant change); the body is last defined in `20260915120000`            |
| function | `operations_digest_generate(timestamptz)` + revoke/grant/comment           | 2152, 2305, 2307, 2309 | no: last defined `20260903120000…:268`; the comment at 2309 is still the effective comment (D2-3) |
| function | `operations_digest_preview(text)` + revoke/grant/comment                   | 2315, 2355, 2356, 2358 | **yes** (only definition)                                                                  |
| function | `operations_alert_settings_safe(operations_alert_settings)` + revoke/grant | 2367, 2376, 2378 | **yes** (only definition)                                                                        |
| function | `operations_alerts_admin_summary()` + revoke/grant/comment                 | 2382, 2443, 2444, 2446 | **yes** (only definition)                                                                  |
| function | `operations_alerts_list(text,text,text,integer)` + revoke/grant            | 2450, 2501, 2503 | **yes** (only definition)                                                                        |
| function | `operations_alert_timeline(uuid)` + revoke/grant                           | 2507, 2551, 2552 | **yes** (only definition)                                                                        |
| function | `operations_digest_list(integer)` + revoke/grant                           | 2555, 2586, 2587 | **yes** (only definition)                                                                        |
| function | `operations_alert_settings_get()` + revoke/grant                           | 2590, 2632, 2633 | **yes** (only definition)                                                                        |
| function | `operations_alert_settings_update(jsonb)` + revoke/grant/comment           | 2639, 2767, 2768, 2770 | no: last defined `20260903120000…:442`; the comment at 2770 is still the effective comment (D2-3) |
| data     | writes to `operations_alert_runs`, `operations_digest_runs`, `operations_alert_outbox`, `operations_alert_settings` (runtime, inside the functions) | 2174-2297, 2748 | tables defined in slice 1 |

## Unit verdicts

supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2143	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2145	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2152	findings	D2-1,D2-2,D2-3
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2174	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2179	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2190	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2197	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2211	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2222	findings	D2-1
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2242	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2263	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2280	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2297	findings	D2-2
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2305	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2307	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2315	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2355	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2356	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2367	findings	D2-5
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2376	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2378	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2382	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2443	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2444	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2450	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2501	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2503	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2507	findings	D2-4
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2551	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2552	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2555	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2586	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2587	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2590	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2632	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2633	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2639	findings	D2-1,D2-3
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2748	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2767	clean
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	2768	clean

## Draft findings

### D2-1 Digest schedule settings accept values that silently stop or shift the daily digest

- Severity: low
- Aspect: inputs, correctness, time, failure
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:2219-2226` (`public.operations_digest_generate`, before-time gate) and `:2687-2706` (`public.operations_alert_settings_update`, `timezone` and `digest_local_time` arms). Effective copies: `supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:337` and `:508-526`. The schedule is `0 * * * *` (`20260723120000_activate_operations_alerts_digest_cron.sql:194-198`).
- Effective: yes. Both effective bodies keep the same gate and the same parsing; the test below ran the effective functions on a full-chain clone.
- What is wrong: (a) the generator runs hourly at minute 0 and generates the previous local day's digest only at a tick whose local time is not earlier than `digest_local_time`, and only during that local day; it never backfills. Any `digest_local_time` later than 23:00 local therefore never matches, and no digest is ever generated. `'24:00'` is accepted, because PostgreSQL's `time` type allows `24:00:00`. Every tick is recorded as `skipped / before_digest_time`, which the cron monitor sees as a successful run. (b) The timezone check (`perform now() at time zone v_txt`) accepts POSIX offset strings, whose sign is the reverse of ISO usage: `'UTC+3'` means three hours west of UTC, not Riyadh.
- Evidence: lines 2221-2225: `if v_local_now::time < v_settings.digest_local_time then update … skip_reason = 'before_digest_time' …`; line 2703: `v_s.digest_local_time := (v_val #>> '{}')::time;`; line 2693: `perform now() at time zone v_txt;`. On clone `audit_dbm_08_s2` with `digest_generation_enabled = true`: 72 hourly `operations_digest_generate(<t>)` calls from `2026-11-01 00:00+03` gave 6 digests with `digest_local_time = '23:00'`, 0 digests with `'23:30'` (all 72 runs `before_digest_time`), and 0 with `'24:00'`. As admin (`set test.is_admin = 'true'`), `operations_alert_settings_update('{"digest_local_time":"24:00"}')` returned `24:00:00`, and `'{"timezone":"UTC+3"}'` returned `UTC+3`. `select to_char(timestamptz '2026-11-01 12:00:00+00' at time zone 'UTC+3','HH24:MI')` returned `09:00`; the same with `'Asia/Riyadh'` returned `15:00`.
- How to reproduce or confirm: the clone steps above.
- Impact: an administrator who sets a late send time, or a POSIX-style offset, gets no daily digest at all, or one built over the wrong local day, with no error and a healthy cron card. Once `external_dispatch_enabled` is on, the email digest is lost too. Only an AAL2 admin can make the change, and the console currently only displays the field (`src/components/admin/OperationsAlertsPanel.tsx:555`), so it needs a direct RPC call today.
- Confidence: confirmed (local execution of the effective functions).
- Suggested fix: reject `digest_local_time` values after the last hourly tick (or make the gate "first tick at or after the time, or the first tick of the next day if none"), reject `24:00`, and accept only IANA zone names (for example by checking `pg_timezone_names`).
- Live step implied: migration apply (owner, §5).

### D2-2 A failing digest generation returns normally, so the scheduled-jobs monitor shows it as healthy

- Severity: low
- Aspect: failure, observability
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:2296-2301` (`public.operations_digest_generate`, `exception when others` handler); effective copy `supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:432-436`. The monitor is `supabase/migrations/20261016120000_refund_retry_backoff.sql:1334` (`public.operations_health_snapshot_internal`, job `operations-digest-generator`, `interval '130 minutes'`).
- Effective: yes. The effective generator has the same handler, and the effective monitor judges this job by cron run status and freshness only.
- What is wrong: this is D1-1's mechanism for the digest job. Any error while building or storing the digests is caught, recorded as `status = 'failed'` in `operations_alert_runs`, and returned as a value, so pg_cron records a succeeded run. Slice 1 showed (with a working search term) that the effective monitor never reads `operations_alert_runs`; a grep of that file for `operations_digest` finds only `:1334` and `:1455`, both the cron allowlist. The invalid-timezone path at 2210-2214 behaves the same way.
- Evidence: lines 2296-2300: `exception when others then update public.operations_alert_runs set status = 'failed', safe_error_code = sqlstate, finished_at = now() where id = v_run_id; return jsonb_build_object('status', 'failed', 'safe_error_code', sqlstate);`. The staff surfaces show the last digest run (`operations_alert_settings_get`, 2618-2623) but nothing pushes it.
- How to reproduce or confirm: on a clone, redefine `operations_digest_build` to raise, enable digest generation, and call `select public.operations_digest_generate('<a time after 08:00 Riyadh>');`. The statement succeeds with `{"status":"failed",…}`. The cron half is pg_cron's documented behaviour and was not executed through the cron worker here.
- Impact: daily digests (and, once dispatch is on, digest emails) stop with nothing alerting. The digest is a summary, so no incident is missed by itself, which is why this is low rather than D1-1's medium.
- Confidence: confirmed for the return-normally behaviour by reading and by D1-1's executed probe of the identical pattern; likely for the cron status.
- Suggested fix: fold into D1-1's fix: have the health core read the newest `operations_alert_runs` row per kind.
- Live step implied: migration apply (owner, §5).

### D2-3 Two stored function comments still say external dispatch cannot be enabled

- Severity: low
- Aspect: truth of comments
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:2309-2310` (`comment on function public.operations_digest_generate(timestamptz)`) and `:2770-2771` (`comment on function public.operations_alert_settings_update(jsonb)`)
- Effective: yes. `create or replace function` in `20260903120000` keeps the existing comment, and no later migration has a `comment on function` for either name (grep of `supabase/migrations/*.sql` lists only this file's four comment statements, which is the known positive).
- What is wrong: the catalog still says the generator "records an in-app outbox row only — no external delivery exists in this version", and that the settings RPC "Hard-rejects enabling external dispatch in this version". Both are false for the effective code: `20260903120000…:390-404` enqueues an email digest row when dispatch is enabled, and the effective RPC accepts `external_dispatch_enabled: true`.
- Evidence: on clone `audit_dbm_08_s2`, `select obj_description(oid,'pg_proc')` for both functions returned the two sentences quoted. In a rolled-back transaction as admin, `operations_alert_settings_update('{"external_dispatch_enabled":true}')->>'external_dispatch_enabled'` returned `true`.
- How to reproduce or confirm: the two queries above on any full-chain clone.
- Impact: anyone reading the database catalog (Supabase Studio, an advisor, a later audit) is told that email dispatch is impossible, the same mistake CLAUDE.md §8 records for the console caption. No runtime effect.
- Confidence: confirmed
- Suggested fix: re-issue both `comment on function` statements in the next migration that touches these functions.
- Live step implied: migration apply (owner, §5).

### D2-4 The alert timeline returns the oldest 200 events, so a long-running alert's recovery is not shown

- Severity: low
- Aspect: correctness
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:2537-2546` (`public.operations_alert_timeline`)
- Effective: yes (only definition)
- What is wrong: the events sub-select orders by `created_at` ascending and takes `limit 200`, so once an alert has more than 200 events, the newest ones, including `recovered`, are dropped. An open critical alert gets a `reminder` event every `critical_reminder_minutes` (default 240, minimum 5), so it passes 200 events after about 33 days at the default, or under 17 hours at the minimum. An alert that alternates between warning and critical adds an `escalated` or `downgraded` event every tick. The response carries no truncation marker, and the console shows the list as complete.
- Evidence: lines 2540-2544: `from public.operations_alert_events where alert_id = p_alert_id order by created_at limit 200`. On clone `audit_dbm_08_s2`, an alert with 1 `opened`, 220 `reminder` and 1 `recovered` event (inserted in a rolled-back transaction) returned 200 events, the last one a `reminder`, and 0 `recovered`.
- How to reproduce or confirm: the clone fixture above, then `select public.operations_alert_timeline('<id>')` with `set test.is_staff = 'true'`.
- Impact: an operator investigating a long incident sees a timeline that stops weeks before the end and does not show when it recovered.
- Confidence: confirmed
- Suggested fix: take the newest 200 (order descending in the sub-select, re-sort ascending outside), or keep the first and last events plus a `truncated` count.
- Live step implied: migration apply (owner, §5).

### D2-5 `operations_alert_settings_safe` is declared `immutable`, but its output depends on the session time zone

- Severity: info
- Aspect: correctness (volatility label)
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:2367-2374` (`public.operations_alert_settings_safe`)
- Effective: yes (only definition)
- What is wrong: `to_jsonb(p)` renders the row's `timestamptz` columns in the session's `TimeZone`, so the function is stable at most. An `immutable` label lets the planner fold or cache a call, which could return a value rendered in another zone.
- Evidence: on clone `audit_dbm_08_s2`, `created_at` from the function was `2026-11-19T11:41:04…+00:00` under `set timezone='UTC'` and `2026-11-19T14:41:04…+03:00` under `set timezone='Asia/Riyadh'` for the same row.
- How to reproduce or confirm: the two queries above.
- Impact: none observed. It is called only from plpgsql with a row variable, where nothing is folded, and both renderings are the same instant.
- Confidence: confirmed for the dependency; no harmful call site found.
- Suggested fix: mark it `stable` when it is next redefined.
- Live step implied: none until the function is next redefined.
