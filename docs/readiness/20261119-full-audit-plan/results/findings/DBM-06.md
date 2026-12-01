# DBM-06 findings

Package: two migrations, `20260721150000_lazywait_sync_health_summary` (285
lines) and `20260721170000_order_integrity_watchdog` (956 lines). Both were
read in full from the pinned working copy, in the ranges recorded in
`results/coverage/DBM-06.tsv`. Executed on one local database,
`audit_dbm_06_1` (a clone of `sma_chain_template`), dropped afterwards. To run
this package's superseded definitions as written, the file's
`order_integrity_watchdog` (lines 233-670), `order_integrity_health_summary`
(702-803) and `lazywait_sync_health_summary` (81-279) were loaded under renamed
copies (`oiw_dbm06`, `oihs_dbm06`, `lwhs_dbm06`), extracted by line range with
only the function name changed. The renamed lazywait copy is md5-identical
(`prosrc`) to the chain's effective function, which confirms this file holds
the only definition.

Effective objects (details in `results/notes/schema-state/DBM-06.md`):
`lazywait_sync_health_summary`, the four watchdog tables and the five
staff/admin RPCs are still defined only here. `order_integrity_watchdog` is
superseded by `20261016120000_refund_retry_backoff`; a body diff against the
clone shows the rules and steps this file defines are carried forward verbatim
except the R1/R7 pickup filter (removed by `20260827130000`), the added
R12-R18, the severity refresh in step (a) and the new `escalated` alert.
`order_integrity_health_summary` is superseded by
`20260810113000_order_integrity_stranded_orders_health`, which keeps this
file's cascade and adds a stranded-order count.

No critical, high or medium findings. Neither file is on the money path, so no
worked orders apply (recorded in the schema-state note). Recorded fingerprints
recomputed: sha256 of the first file starts `0f4de301255c` and of the second
`8f8392bc6b81`, matching `docs/MIGRATIONS.md` row 42 and section 15.

### F-DBM-06-001 An admin's acknowledgement note is erased by the next watchdog scan

- Severity: low
- Aspect: correctness, data (audit trail), tests
- Where: supabase/migrations/20260721170000_order_integrity_watchdog.sql:905-908 (`public.order_integrity_acknowledge_incident` writes `safe_details || jsonb_build_object('ack_note', ...)`) and :570 (`public.order_integrity_watchdog` step (a): `safe_details = d.safe_details,`); effective step (a) at supabase/migrations/20261016120000_refund_retry_backoff.sql:1032
- Effective: yes (the acknowledge RPC has no later definition; the effective watchdog body read on the clone, line 579 of its `prosrc`, is `safe_details = d.safe_details,`)
- What is wrong: the acknowledge RPC stores the admin's note inside `safe_details`, the same column every re-detection replaces wholesale with the freshly computed detection details. An incident that is still detected (the normal case right after acknowledgement, since acknowledging fixes nothing) loses its note at the next 2-minute run. The file treats the note as worth protecting (it is redacted from non-admin staff at :846 and :882, and stripped from the outbox at :615-618), so its loss is not intended.
- Evidence: local run on the clone with the effective functions. A paid pickup order in `failed` with `paid_at` 6 minutes ago; `order_integrity_watchdog()` opened `PAID_ORDER_NOT_SYNCED`; `order_integrity_acknowledge_incident(<id>, 'called branch, chef re-keyed it')` gave `after ack|acknowledged|called branch, chef re-keyed it`; the next `order_integrity_watchdog()` gave `after next scan|acknowledged||2` (note gone, occurrence 2). `supabase/tests/order_integrity_watchdog_test.sql:534-537` re-runs the watchdog after an acknowledgement but checks only the status, and the redaction case (:577-600) never re-scans, so no test can catch this.
- How to reproduce or confirm: clone `sma_chain_template`; insert a pickup order and set `payment_status='paid'`, `paid_at=now()-interval '6 minutes'`, `lazywait_sync_state='failed'`; run the watchdog; `set_config('test.is_admin','true',true)`; acknowledge with a note; run the watchdog again; read `safe_details->>'ack_note'`.
- Impact: small today. The console's acknowledge button sends no note (`src/components/admin/OrderIntegrityPanel.tsx:78` calls `orderIntegrity.acknowledge(id)`; `src/lib/api.ts:1460-1463` passes `note ?? null`), so only a direct RPC caller writes one. Any note written is lost within about two minutes, and with it the only record of why the incident was acknowledged.
- Confidence: confirmed (executed locally on the effective chain).
- Suggested fix: store the note in its own column (as `suppression_reason` is), or have step (a) preserve admin keys (`d.safe_details || (i.safe_details -> only the admin keys)`); add a suite case that re-scans after acknowledging with a note.
- Live step implied: a migration apply; no deploy.

### F-DBM-06-002 Suppression is not attributed when the incident was already acknowledged, and has no upper bound

- Severity: low
- Aspect: data (audit trail), truth of comments, authorization
- Where: supabase/migrations/20260721170000_order_integrity_watchdog.sql:920-947 (`public.order_integrity_suppress_incident`), in particular :938 (`acknowledged_by = coalesce(acknowledged_by, auth.uid()),`) and :929 (only `p_until <= now()` is refused)
- Effective: yes (only definition; executed on the clone)
- What is wrong: the RPC is described as "admin-only, audited, time-bounded" (:920) and the table comment promises full audit history (:201), but the suppressing admin is recorded only by reusing `acknowledged_by`, and only when nobody acknowledged first. If admin A acknowledged and admin B suppresses, B appears nowhere. `p_until` has no maximum, so "time-bounded" accepts a suppression of a century.
- Evidence: local run with the effective functions: admin `1111…` acknowledged a `PAYMENT_AMOUNT_MISMATCH` incident; admin `2222…` called `order_integrity_suppress_incident(<id>, now()+interval '100 years', 'known')`, which returned `"status": "suppressed", "suppression_until": "2126-11-19…"`; the row then read `actor|suppressed|11111111-…|t` (acknowledged_by still the first admin; until more than 99 years ahead).
- How to reproduce or confirm: as above on a clone, with two `auth.users` and `profiles` rows and `set_config('test.auth_uid', …)` to switch admins.
- Impact: the actor who silenced an incident's alerts cannot be identified from the database. The effect of an over-long suppression is limited: health still counts suppressed incidents as unresolved (:695-701, :750-753), and the outbox is never dispatched (F-DBM-06-006), so today it silences nothing that is sent.
- Confidence: confirmed (executed locally).
- Suggested fix: add `suppressed_by` and `suppressed_at` columns and set them on every suppression; cap `p_until` (for example 30 days) or require re-suppression.
- Live step implied: a migration apply; no deploy.

### F-DBM-06-003 PAYMENT_AMOUNT_MISMATCH ignores currency although the comment calls it currency-safe

- Severity: low
- Aspect: correctness, money, truth of comments, tests
- Where: supabase/migrations/20260721170000_order_integrity_watchdog.sql:403-416 (R4 in `public.order_integrity_watchdog`), comment :403 ("currency-safe numeric compare"), predicate :414; carried verbatim into supabase/migrations/20261016120000_refund_retry_backoff.sql (effective `prosrc` lines 166 and 177)
- Effective: yes (effective body read on the clone: `-- R4 PAYMENT_AMOUNT_MISMATCH (critical) — currency-safe numeric compare.` and `where pr.status = 'paid' and round(pr.amount, 2) is distinct from round(o.total, 2)`)
- What is wrong: R4 compares only the rounded numbers. A paid record whose `currency` is not the order's currency (orders carry no currency; the business currency is SAR, and `payment_records.currency` defaults to `'SAR'`) but whose number equals the order total is not reported. `pr.currency` is only copied into `safe_details`.
- Evidence: local run with the effective watchdog: a paid pickup order total 10; a `paid` `payment_records` row `amount 10.00, currency 'USD'`; after a run, `R4 incidents|0`; changing the amount to 11.00 and re-running gave `R4 incidents after amount differs|1`. The same result with this file's copy (`oiw_dbm06`): only R1 and R8 incidents opened for a fixture that included the USD record.
- How to reproduce or confirm: as above on a clone.
- Impact: defence in depth only. The verification path is meant to refuse a currency mismatch before a record is marked paid (the effective R16 comment describes `verification_mismatch` for currency), so this rule is the second line, and it is blind to that one case. No customer impact unless verification also fails.
- Confidence: confirmed (executed locally); whether any path can write a non-SAR `paid` row is for the payment packages (EFP) to settle.
- Suggested fix: add `or pr.currency is distinct from 'SAR'` (or a configured currency) to the R4 predicate, and correct the comment.
- Live step implied: a migration apply; no deploy.

### F-DBM-06-004 Lazywait health reads degraded after every new order until the next tick, with no grace period

- Severity: low
- Aspect: correctness, failure (alert noise), tests
- Where: supabase/migrations/20260721150000_lazywait_sync_health_summary.sql:220-230 (due counts in `public.lazywait_sync_health_summary`) and :252 (`or v_due_no_success > 0` → `degraded`)
- Effective: yes (only definition; md5 of `prosrc` on the clone equals this file's body)
- What is wrong: an order counts as "due without a successful invocation since it became due" when `coalesce(sync_next_attempt_at, updated_at)` is later than the start of the latest observed 2xx. A newly placed order is `pending` and due at once, so it always satisfies this until a later tick's 2xx is reconciled, which happens one tick after that tick ran. The state therefore flips from `healthy` to `degraded` for up to about a minute after every order (and after every retry that falls due), with the worker healthy. Any later update to a pending order (`updated_at`) restarts the window. The header (:51-52) states the rule exactly, so this is design, but it gives a monitor of a "critical" subsystem a state that is routinely wrong.
- Evidence: local run on the clone: a `success_2xx` ledger row 40 seconds old gave `before order|healthy`; inserting one pickup order (trigger set `pending`, `sync_next_attempt_at` now) gave `after order|degraded|1`. The effective snapshot passes this state through unchanged (`20261016120000_refund_retry_backoff.sql:1292-1293`, `'state',v_lazywait_state` at :2029) and the effective alert derivation maps `degraded` to a `lazywait:sync_health` warning (`20260925120000_health_card_variant_coverage.sql:1289-1300`); the evaluator runs every 5 minutes (`20260723120000_activate_operations_alerts_digest_cron.sql:185-188`). `supabase/tests/lazywait_sync_health_summary_test.sql:162-191` pins degraded for a due order with no grace.
- How to reproduce or confirm: as above on a clone; then call `operations_alerts_derive` on a snapshot built in that window to see the warning condition.
- Impact: a 5-minute evaluation that lands within about a minute of any order opens a `lazywait:sync_health` warning that recovers at the next evaluation. At busy times this is frequent noise on the Operations Health card, which trains operators to ignore it. Not verified against live alert history (live reads are out of scope for this package).
- Confidence: likely (the state flip is confirmed locally; the alert consequence is read from the effective code, not executed).
- Suggested fix: add a grace interval (for example, count an order only when it has been due for longer than two ticks, or compare against the latest tick's start rather than the latest reconciled success).
- Live step implied: a migration apply; no deploy.

### F-DBM-06-005 order_integrity_config claims updated_by/updated_at auditing that nothing maintains

- Severity: low
- Aspect: truth of comments, data (audit trail)
- Where: supabase/migrations/20260721170000_order_integrity_watchdog.sql:95-101 (`public.order_integrity_config`), :133-134 (table comment "Auditable (updated_by/updated_at)"); docs/ORDER_INTEGRITY_WATCHDOG.md:278
- Effective: yes (no later migration alters the table except an index on `updated_by` in `20260810130000_security_performance_hardening.sql:95-96`)
- What is wrong: `updated_at` has only a default and `updated_by` is never set. There is no trigger on the table (clone: zero non-internal triggers on any `order_integrity_%` table) and no RPC or function writes the table (grep of `supabase/migrations`, `src` and `supabase/functions` for `order_integrity_config` with insert/update finds only this file's seeds). The only way to change a rule flag, the abandoned cutoff or an exclusion is a direct service-role write, which leaves the seed timestamp and a null actor unless the editor sets both by hand.
- Evidence: the quoted lines; clone query `select tgname from pg_trigger where tgrelid::regclass::text like 'order_integrity%' and not tgisinternal` returned no rows (the same catalog query with `tgrelid = 'public.orders'::regclass` lists 13 triggers, so it works).
- How to reproduce or confirm: on a clone, `update public.order_integrity_config set value='[]' where key='excluded_order_ids'` and read `updated_at`, `updated_by`.
- Impact: an exclusion that hides a real order from every rule (`excluded_order_ids`), or a rule switched off, cannot be traced to a person or a time from the table the documentation calls auditable.
- Confidence: confirmed.
- Suggested fix: an admin RPC (AAL2) that writes the config with `updated_by = auth.uid()`, plus a `set_updated_at` trigger; or correct the claim.
- Live step implied: a migration apply; no deploy.

### F-DBM-06-006 The integrity alert outbox has no consumer; three of its four statuses are unreachable

- Severity: info
- Aspect: dead code, data (retention)
- Where: supabase/migrations/20260721170000_order_integrity_watchdog.sql:204-225 (`public.order_integrity_alert_outbox`), writers :611-628 and :632-642
- Effective: yes (table defined only here; the effective watchdog still only inserts)
- What is wrong: the outbox is written (`opened`, `recovery`, and since `20261016120000` `escalated`) but nothing reads, sends, marks or prunes it: `grep -rn "order_integrity_alert_outbox"` over `supabase/migrations`, `supabase/functions` and `src` finds only the watchdog's own inserts and existence checks and the timeline read (:883-885). `sent`, `failed` and `cancelled`, `available_at`, `attempt_count` and `sent_at` are unused. This matches the header ("POPULATED but NEVER SENT in v1"), so it is recorded rather than faulted. Operations alerts reach people through the separate `operations_alert_*` pipeline instead.
- Evidence: the grep above (the same grep finds this file's own lines, so the term works).
- How to reproduce or confirm: the grep above.
- Impact: none today; at most three rows per incident accumulate forever. A future sender would inherit an unbounded backlog of stale `pending` rows, all of which it would send at once.
- Confidence: confirmed.
- Suggested fix: either retire the outbox or, before any sender exists, decide what happens to the backlog (mark old rows `cancelled`).
- Live step implied: none now.

### F-DBM-06-007 R3 and R5 fingerprint the same payment reference in opposite orders

- Severity: info
- Aspect: correctness, duplicate rule
- Where: supabase/migrations/20260721170000_order_integrity_watchdog.sql:392 (R3: `md5(pr.provider||':'||coalesce(pr.provider_ref, pr.reference_transaction, ''))`) and :430, :433, :439 (R5: `coalesce(pr.reference_transaction, pr.provider_ref)`); both carried into the effective body
- Effective: yes (effective `prosrc` keeps both expressions unchanged; only R1/R7 and new rules differ in the diff)
- What is wrong: for a record that carries both `provider_ref` and `reference_transaction` (the Tap-era shape), R3's `ref_fingerprint` hashes one field and R5's hashes the other, so the two incidents about the same payment cannot be matched by fingerprint. The new R15 uses a third form (`coalesce(pr.provider_ref, '')`).
- Evidence: the quoted lines.
- How to reproduce or confirm: insert a paid record with both fields set and compare the two rules' `ref_fingerprint` values.
- Impact: triage convenience only; detection is unaffected.
- Confidence: confirmed by reading.
- Suggested fix: one helper expression for the reference fingerprint used by every rule.
- Live step implied: none.

### F-DBM-06-008 The original R1 and R7 watched pickup orders only (superseded)

- Severity: info
- Aspect: correctness, truth of comments
- Where: supabase/migrations/20260721170000_order_integrity_watchdog.sql:360 and :476 (`and o.order_type = 'pickup'`), :363 (the `delivery_schema_unconfirmed` exclusion, unreachable while R1 is pickup-only), :29 (header "not cancelled/intentionally-blocked", while the code includes state `blocked` and excludes one block reason)
- Effective: no (`20260827130000_watchdog_delivery_coverage` removed both filters; the effective body has `where o.payment_status = 'paid' and o.status <> 'cancelled'` for R1)
- What is wrong: from 2026-07-22 until 2026-08-27 a paid delivery order that failed or dead-lettered raised no critical incident. CLAUDE.md §8 and `docs/MIGRATIONS.md` row 72 already record this and its fix; it is listed here because this file is where it was introduced and it ran against real data. In this version the `delivery_schema_unconfirmed` exclusion could never match, because only pickup orders reached it.
- Evidence: the quoted lines; the body diff on the clone shows exactly these two lines changed.
- How to reproduce or confirm: diff this file's lines 238-670 against the effective `prosrc`.
- Impact: historical blind spot; closed.
- Confidence: confirmed.
- Suggested fix: none; recorded for history.
- Live step implied: none.

## Reconciliation

Reconciler's check, done against the pinned tree and the current tip (`auditcur3`, 50a2241). Both package files are byte-identical in the current tree (`cmp` clean), and the effective watchdog is still `20261016120000_refund_retry_backoff.sql` there (no later redefinition). I re-executed three claims on a throwaway clone of `sma_chain_template` (dropped afterwards): the sequence ACL (S005), the query-cancel handler bypass (S004) and the health flip after a new order (004). All other claims were checked by reading the cited lines in both trees. No critical, high or medium findings from either read; none refuted; one severity change.

| id                           | made by | outcome                                  | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ---------------------------- | ------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-06-001 / F-DBM-06-S001 | both    | confirmed (both low, agree)              | `:906-908` writes `safe_details \|\| jsonb_build_object('ack_note', ...)`; `:570` `safe_details = d.safe_details,` replaces it; still at `20261016120000_refund_retry_backoff.sql:1032` in the current tree. The UI sends no note (`OrderIntegrityPanel.tsx:78`); the two reads quote different `api.ts` lines because one used the pinned tree (:1461) and one the current (:1537).                                                                                                                                                                                                                                  |
| F-DBM-06-002 / F-DBM-06-S007 | both    | confirmed (low vs info; kept low)        | `:938` `acknowledged_by = coalesce(acknowledged_by, auth.uid()),` with no `acknowledged_at` or suppressor column in the same `update`; `:929` refuses only `p_until <= now()`. Same code line, two descriptions: 002 adds the "second admin is not recorded" effect, S007 adds "actor without a time on a first-time suppress". Both effects follow from the quoted lines. Severity: first low, second info. Kept at low, because the identity of whoever silenced a critical incident is unrecoverable; the effect is bounded because the outbox it would mute has no consumer and health still counts the incident. |
| F-DBM-06-003                 | first   | confirmed (low)                          | `:403` comment "currency-safe numeric compare" over `:414` `where pr.status = 'paid' and round(pr.amount, 2) is distinct from round(o.total, 2)`; `payment_records.currency` is `text not null default 'SAR'` (`20260707121300_payments_and_sync.sql:21`) with no CHECK; effective copy unchanged at `20261016120000_refund_retry_backoff.sql:619,630`. Still present: yes.                                                                                                                                                                                                                                           |
| F-DBM-06-004                 | first   | confirmed (low)                          | Re-executed: a `success_2xx` row 40 s old gave `healthy`; inserting one pending pickup order gave `degraded` (rule at `:223-230`, `:252` `or v_due_no_success > 0`). Effective alert mapping `degraded` to a `lazywait:sync_health` warning at `20260925120000_health_card_variant_coverage.sql:1289-1300`. Still present: yes (file byte-identical).                                                                                                                                                                                                                                                                 |
| F-DBM-06-005                 | first   | confirmed (low)                          | `:95-101` `updated_at` default only, `updated_by` never set; table comment `:133-134` "Auditable (updated_by/updated_at)"; clone: 0 non-internal triggers on `order_integrity%` tables (14 on `orders`, so the query works); grep of the current tree for writers finds only seeds in migrations and the suite. `docs/ORDER_INTEGRITY_WATCHDOG.md:278` still says "auditable". Still present: yes.                                                                                                                                                                                                                    |
| F-DBM-06-006 / F-DBM-06-S006 | both    | confirmed (both info, agree)             | No reader of `order_integrity_alert_outbox` under `src`, `supabase/functions` or `scripts` in the current tree. One correction to the second read: it says `escalated` "is never produced"; that holds only for the pinned file. The effective watchdog writes it (`20261016120000_refund_retry_backoff.sql:1096`), so the first read's wording (three of four statuses unreachable) is the accurate one.                                                                                                                                                                                                             |
| F-DBM-06-007                 | first   | confirmed (info)                         | R3 `:392` hashes `coalesce(pr.provider_ref, pr.reference_transaction, '')`; R5 `:430,:439` hashes `coalesce(pr.reference_transaction, pr.provider_ref)`; unchanged in the effective body (`20261016120000_refund_retry_backoff.sql:608,646,655`). Still present: yes.                                                                                                                                                                                                                                                                                                                                                 |
| F-DBM-06-008 / F-DBM-06-S002 | both    | confirmed; second downgraded low to info | `:360` and `:476` `and o.order_type = 'pickup'`, both removed by `20260827130000`; effective `:576-577`, `:692-693`. Effective: no in both reads. A superseded definition with no current effect and a fix already on record is an observation (PLAN severity table: info needs no action), so F-DBM-06-S002 is downgraded from low to info.                                                                                                                                                                                                                                                                          |
| F-DBM-06-S003                | second  | confirmed; downgraded low to info        | `:209` the 5xx streak ends at the first other outcome and `:242` limits the no-success `failing` route to "no success ever"; a run of 404s with a stale due order stays `degraded` (reading; the header `:40-49` documents this cascade). Present in the current tree (file unchanged). Downgraded because the header documents the cascade, `degraded` still opens a warning (see 004's chain), and the orders themselves raise R1/R10 incidents.                                                                                                                                                                    |
| F-DBM-06-S004                | second  | confirmed (low)                          | Re-executed on the clone: a function with the same shape (insert a `running` row, inner `begin ... exception when others` around a slow statement) under `statement_timeout` raised `canceling statement due to statement timeout`, the handler did not run and the row count afterwards was 0. Handler at `:653-669` in this file and `20261016120000_refund_retry_backoff.sql:1133`. Production timeout setting is unknown. Still present: yes.                                                                                                                                                                     |
| F-DBM-06-S005                | second  | confirmed (info)                         | Re-executed: `relacl` of `order_integrity_runs_id_seq` is `{anon=rwU/root,authenticated=rwU/root,service_role=rwU/root,root=rwU/root}` and `has_sequence_privilege('anon', ..., 'USAGE')` is true; the table revoke at `:154` does not cover the sequence. Clone ACLs come from the harness model of Production default privileges; Production itself not read (unknown). Still present: yes.                                                                                                                                                                                                                         |

**What the disagreements say about the package.**

The two reads agree on every substantive point and on the one defect that matters most in practice (the note that the next scan erases, 001/S001). They differ in which small things each reader chose to record. Neither reader's claim was refuted. The first read looked outward at what the rules compare and what their comments promise (R4 currency, the config table's audit claim, the R3/R5 fingerprints, the health flip after a new order). The second read looked at failure behaviour and privileges (query cancel, the sequence grants, the `failing` cascade). The first read's findings 003, 004, 005 and 007 and the second read's S003, S004 and S005 each stand under their own ids, because the other reader did not make them. The reads differ on severity in two places only, 002 against S007 and S002 against 008, and the reasoning is in the table. Nothing here is on the money path and no finding is above low.
