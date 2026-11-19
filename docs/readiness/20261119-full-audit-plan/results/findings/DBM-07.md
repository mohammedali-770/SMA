# DBM-07 findings

Package: one migration, `20260722100000_operations_health_center`, 819 lines,
read in full (1-300, 301-600, 601-819) from the pinned working copy. Executed
on one local clone of `sma_chain_template` (`audit_dbm_07_1`, dropped
afterwards). The file's two function bodies were installed under new names
(`dbm07_overall`, `dbm07_summary`, `md5(prosrc)` of the 4-arg copy equals the
chain's own 4-arg body, `2ddcc802085b`) and every probe ran inside
`begin ... rollback`.

Effective state, by grep over all of `supabase/migrations`:

- `operations_health_summary()` is redefined at
  `20260723090000_smart_operations_alerts_digest.sql:808` as a thin
  `is_staff()` wrapper over `operations_health_snapshot_internal()`, last
  defined in `20261016120000_refund_retry_backoff.sql`. The chain's effective
  snapshot body still carries this file's cron, account-deletion, push, email,
  OTP and attention blocks; findings below say which lines.
- `operations_health_overall_state(text,text,text,text)` has no later
  redefinition and is never dropped; since `20260807150000` every caller uses
  the 5-arg overload.

No money-path function is defined here (`place_order`,
`compute_order_snapshot`, `insert_order_from_snapshot`, `place_customer_order`,
`validate_coupon`, loyalty, comp, refunds: none appear), so the §5.2 worked
orders do not apply. No table, policy, trigger, cron job, `net.http_*` call or
state machine is created. No critical or high finding.

### F-DBM-07-001 The order-integrity attention count is the larger of the critical and warning counts, not the number of open incidents

- Severity: low
- Aspect: correctness, failure visibility, tests
- Where: supabase/migrations/20260722100000_operations_health_center.sql:724-733 (`operations_health_summary`, attention item `ORDER_INTEGRITY_*`, `'count',greatest( coalesce((v_order_integrity->>'open_critical_count')::integer,0), coalesce((v_order_integrity->>'open_warning_count')::integer,0), 1 )`); carried into the effective `operations_health_snapshot_internal()` (chain body lines 1040-1042 of `pg_get_functiondef`, last defined in 20261016120000); rendered at src/components/admin/OperationsHealthPanel.tsx:194 (`Count: ${item.count}`)
- Effective: yes (same expression in the effective snapshot body on the chain clone)
- What is wrong: the item is labelled and displayed as a count, but `greatest()` returns the larger of two disjoint counts, so open critical and open warning incidents are not added.
- Evidence: on `audit_dbm_07_1`, with 2 open `critical` and 3 open `warning` incidents, `order_integrity_health_summary()` returned `open_critical_count = 2`, `open_warning_count = 3`; both the file's body and the effective snapshot returned `{"code": "ORDER_INTEGRITY_FAILING", "count": 3, "severity": "critical"}`. No suite asserts the count: `supabase/tests/order_integrity_stranded_health_test.sql:81-87` checks only the code and severity; `operations_health_center_test.sql` checks only top-level keys (:121-124).
- How to reproduce or confirm: clone the template; insert open incidents of both severities into `order_integrity_incidents`; `set test.is_staff='true'`; read `operations_health_snapshot_internal()->'attention'`.
- Impact: the admin console under-reports how many incidents are open (3 of 5 here). The card's state and severity are correct, so nobody is told "all clear"; it misstates scale only.
- Confidence: confirmed (executed on the effective chain).
- Suggested fix: sum the two counts (or show both), and assert the figure in a suite.
- Live step implied: a migration apply.

### F-DBM-07-002 One stopped account-deletion cron job raises two critical attention items

- Severity: low
- Aspect: correctness, duplicate rule, failure visibility
- Where: supabase/migrations/20260722100000_operations_health_center.sql:323-342 (`v_ad_state` re-derives the job's state from the same `v_jobs` row) and :734-740 (`ACCOUNT_DELETION_*` item) together with :766-771 (`SCHEDULED_JOBS_*` item); both carried into the effective snapshot body
- Effective: yes
- What is wrong: the account-deletion card's state is computed from the same pg_cron row the `database_jobs` card already judges, with the same rules (inactive, recent terminal failure, no success, stale success). One fault therefore produces `ACCOUNT_DELETION_FAILING` and `SCHEDULED_JOBS_FAILING`, both `critical`, and `critical_attention_count` counts it twice. This is the duplication shape `20260914120000_platform_rollup_suppression` later fixed for alerts, not for this attention list.
- Evidence: on `audit_dbm_07_1`, after seeding a success one minute ago for all three jobs and `update cron.job set active=false where jobname='account-deletion-processor'`, the file's body returned attention codes `["LAZYWAIT_HEALTH_DEGRADED","ORDER_INTEGRITY_FAILING","ACCOUNT_DELETION_FAILING","SCHEDULED_JOBS_FAILING"]` with `critical_attention_count = 3`; the effective snapshot returned the same two items for the one fault (plus `OPERATIONS_AUTOMATION_JOBS_DEGRADED`).
- How to reproduce or confirm: as above, on a chain clone, inside a rolled-back transaction.
- Impact: an operator sees two critical items for one cause; the headline critical count is inflated. No item is lost.
- Confidence: confirmed (executed on the effective chain).
- Suggested fix: let the account-deletion card speak to its queue only, or suppress `SCHEDULED_JOBS_*` when every failing job's own card already reports it.
- Live step implied: a migration apply.

### F-DBM-07-003 The OTP card's source citation is stale and its presence test is wider than the resolver it claims to mirror

- Severity: low
- Aspect: truth of comments, duplicate rule (mirror claim)
- Where: supabase/migrations/20260722100000_operations_health_center.sql:553-565 (comment: "resolveWhatsAppConfig / getOtpPepper call getProviderConfig(admin, 'whatsapp') (\_shared/whatsappSend.ts:71,62)", "The resolver uses a non-trimming str(), so presence ... is the correct mirror") and :570-573 (`nullif(public_config->>'phone_number_id','') is not null and nullif(secret_config->>'access_token','') is not null ...`); carried verbatim into the effective snapshot body
- Effective: yes (the comment and test are in the effective body)
- What is wrong: at the pinned commit the two calls are at `supabase/functions/_shared/whatsappSend.ts:98` (`getOtpPepper`) and `:107` (`resolveWhatsAppConfig`), not 62 and 71. And `str()` is `typeof v === 'string' ? v : ''` (whatsappSend.ts:59), so a non-string JSON value (for example a numeric `phone_number_id`) is not configured at run time, while `->>` turns it into non-empty text and the card says configured.
- Evidence: whatsappSend.ts:59 `function str(v: unknown): string { return typeof v === 'string' ? v : ''; }`; :111 `const phoneNumberId = str(pub.phone_number_id);`; :115 `if (!phoneNumberId || !accessToken || !templateName) return null;`.
- How to reproduce or confirm: store `{"phone_number_id": 123}` in a clone's `whatsapp` row with a token and a template; the card reads configured; `resolveWhatsAppConfig` returns null.
- Impact: a misleading code pointer for whoever maintains the mirror, and a card that can say configured while OTP cannot send. The value is set by an admin, so this needs an operator mistake.
- Confidence: confirmed for the stale lines; the numeric-value divergence is confirmed by reading both sides, not executed.
- Suggested fix: cite function names rather than line numbers, and require `jsonb_typeof(...) = 'string'` in the presence test.
- Live step implied: a migration apply.

### F-DBM-07-004 The Tap "configured" mirror trimmed only ASCII whitespace, so a Unicode-blank merchant id read as configured

- Severity: info
- Aspect: duplicate rule (mirror claim), truth of comments
- Where: supabase/migrations/20260722100000_operations_health_center.sql:352-368 (comment "The resolver trims merchant_id and the key ... trim here too"; `btrim(public_config->>'merchant_id', E' \t\n\r\f\v')`)
- Effective: no (the payment block was rewritten for Moyasar in 20261003120000 and again later; the effective body adds a JavaScript whitespace set, `E' 　﻿'` among it, found in 20261003120000, 20261013120000 and 20261016120000)
- What is wrong: JavaScript `String.prototype.trim()`, which the Tap resolver used (`String(publicConfig.merchant_id ?? '').trim()`, tap.ts as of 0abfcdd, line 254), also strips Unicode spaces such as U+00A0; `btrim` with the six ASCII characters does not.
- Evidence: on `audit_dbm_07_1`, with the payment row set to provider `tap`, enabled, `merchant_id` = U+00A0 and a test key, the file's body returned `configured = true`, state `not_monitored`; `node -e "String(' ').trim()"` prints `""`.
- How to reproduce or confirm: as above, inside a rolled-back transaction.
- Impact: none today; recorded because this body ran in Production from 2026-07-22 until superseded, and because the later fix confirms the defect class.
- Confidence: confirmed (executed).
- Suggested fix: none needed; already superseded.
- Live step implied: none.

### F-DBM-07-005 The 4-argument operations_health_overall_state overload is still installed and has no caller

- Severity: info
- Aspect: dead code
- Where: supabase/migrations/20260722100000_operations_health_center.sql:18-53 (`public.operations_health_overall_state(text,text,text,text)`)
- Effective: yes (present on the chain clone; no later drop)
- What is wrong: since `20260807150000_order_flow_health_card.sql:78` added a 5-arg overload, every caller passes five arguments (effective snapshot body: `operations_health_overall_state( v_lazywait_state, v_integrity_state, v_ad_state, v_database_jobs_state, v_of_state )`). The only function on the chain whose `prosrc` mentions the name is `operations_health_snapshot_internal()`. The 4-arg overload is kept on purpose as the rollback target (20260807150000:1061-1062, "The 4-arg overload and every other card are unaffected either way").
- Evidence: `select p.oid::regprocedure from pg_proc p where p.prosrc ilike '%operations_health_overall_state(%'` returns only `operations_health_snapshot_internal()`. Grants on the clone: `service_role` and owner only; `has_function_privilege('authenticated'|'anon', ...)` both false.
- How to reproduce or confirm: the query above on a clone.
- Impact: none; it is immutable, service-role-only and reads nothing.
- Confidence: confirmed.
- Suggested fix: drop it once the rollback path no longer needs it.
- Live step implied: a migration apply, if dropped.

### F-DBM-07-006 The cron lookups scan the whole unpruned pg_cron run log on every call

- Severity: low
- Aspect: failure (timeouts), performance, retention
- Where: supabase/migrations/20260722100000_operations_health_center.sql:215-235 (three `left join lateral (select ... from cron.job_run_details r where r.jobid = j.jobid ... order by ... limit 1)` per job, nine scans per call); carried into the effective snapshot body
- Effective: yes for the query shape; the damage is bounded since `20261001120000_prune_operational_run_history` keeps 14 days of history
- What is wrong: `cron.job_run_details` has only its primary key index (on the clone: `job_run_details_pkey ... (runid)`), so each lateral is a sequential scan plus sort. This file introduced the pattern without any retention, while its callers run every five minutes (the alerts evaluator, later) and under `authenticated`'s statement timeout (the console).
- Evidence: `explain select r.status from cron.job_run_details r where r.jobid = 1 and r.end_time is not null order by r.end_time desc limit 1` on the clone: `Seq Scan on job_run_details r ... Filter: ((end_time IS NOT NULL) AND (jobid = 1))`. The repository's own measurement, 20261001120000:11-31 (a claim, not re-measured here): 660,708 rows, evaluator weekly average 0.16 s rising to 13.29 s (max 57.7 s), and the console calling the same snapshot under an 8 s timeout.
- How to reproduce or confirm: load the clone's `cron.job_run_details` with a few hundred thousand rows and time `operations_health_snapshot_internal()`.
- Impact: before the pruning migration, a slow or timed-out health page and evaluator; after it, bounded. The query shape remains, so pruning must keep running.
- Confidence: likely; the scan is confirmed locally, the production timings are the repository's record and were not re-measured (no live access by rule).
- Suggested fix: keep the pruning job monitored, or read the newest runs once per job through a bounded subquery on `runid desc`.
- Live step implied: none for the current state; confirm the pruning job is scheduled live (read-only).
