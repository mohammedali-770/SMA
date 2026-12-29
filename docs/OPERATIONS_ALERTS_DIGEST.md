# Spicy Meal — Smart Operations Alerts & Daily Digest v1

## Status

**Deployed and internally active (pre-launch).** The engine migration
`supabase/migrations/20260723090000_smart_operations_alerts_digest.sql`
is applied to Production (live version `20260722143014`), the one-time
owner-approved baseline completed on 2026-07-22 (all-clear, platform
healthy), and the activation migration
`supabase/migrations/20260723120000_activate_operations_alerts_digest_cron.sql`
enables the two **internal** automations and schedules them (see
"Internal automation" below). Ledger reconciliation of `docs/MIGRATIONS.md`
is owned by Issue #76.

> **CORRECTED 2026-09-13 — this block used to say external delivery was
> "disabled and structurally impossible: no dispatcher exists, the outbox
> dormancy constraint is in force, and the settings RPC hard-rejects enabling
> external dispatch." All three clauses became false on 2026-09-07 and the
> Status block was never updated.** Measured live on 2026-09-13:
>
> | Was claimed | Live |
> | --- | --- |
> | no dispatcher exists | `operations-alert-dispatch` is **ACTIVE, version 1** (`verify_jwt = false`), deployed 2026-09-07 07:18:43 UTC *(v1 is the 2026-09-13 reading; v4 before 2026-11-18 and **v5** after it per `OWNER_ACTIONS.md` §46, v9 per CLAUDE.md, read live 2026-11-24)* |
> | nothing polls the outbox | `pg_cron` job `operations-alert-dispatch`, `*/5 * * * *`, **active** |
> | `operations_alert_outbox_v1_dormancy` in force | **Dropped.** Replaced by `operations_alert_outbox_v2_dispatch`, which permits the full `pending`/`processing`/`sent`/`failed` lifecycle for `email` |
> | settings RPC hard-rejects | **No longer.** The `P0001` reject is gone from the live body; the RPC accepts `external_dispatch_enabled` and knows the v2 columns |
>
> **What was true on 2026-09-13, and the only thing keeping mail off the wire
> then (the flag state since is not known from the repository):**
> `external_dispatch_enabled` is `false`. Everything downstream is built,
> applied and deployed; the flag is the last interlock, and turning it on is
> an owner action (`OWNER_ACTIONS.md` §28 step 4). `whatsapp` and `push`
> remain structurally blocked by the v2 constraint — that part of the v1
> story survives intact.
>
> **AMENDED 2026-11-11 — the flag was still the only thing keeping mail off the
> wire, but not the only step left. Both steps were done on 2026-11-18 (see the
> "Both were done" paragraph in the runbook below), so the flag is again the last
> step.** Two came before it: set
> `SMTP_ALLOWED_HOSTS`, because the endpoint guard reads names without
> resolving them; and redeploy `operations-alert-dispatch`, whose only deploy
> recorded at that date (v1, 2026-09-07) predated the guard itself. Both are explained under
> "What the SMTP guard cannot see" below, and listed in `OWNER_ACTIONS.md` §46.
>
> The lesson worth keeping: this document grew a v2 section at the top while
> its **Status** block, its outbox section, its defaults table, its runbook
> guarantees and its closing "future version" section all still described v1.
> A reader who trusted the Status block would have concluded that enabling
> the flag could not send anything.

Deliverables:

- Engine migration: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql`
- Activation migration: `supabase/migrations/20260723120000_activate_operations_alerts_digest_cron.sql`
- SQL tests: `supabase/tests/operations_alerts_digest_test.sql`,
  `supabase/tests/operations_alerts_activation_test.sql`
- Client API: `src/lib/operationsAlertsApi.ts`, `src/lib/operationsAlertsCapability.ts`
- Admin UI: `src/components/admin/OperationsAlertsPanel.tsx` (tab in `AdminDashboard`)
- Frontend tests: `src/lib/operationsAlertsCapability.test.ts`,
  `src/lib/operationsAlertsApi.test.ts`,
  `src/components/admin/OperationsAlertsPanel.test.tsx`

## v2 — email dispatch (built 2026-09-03, INERT)

**Everything below this heading describes v1 and remains accurate about the
engine.** What changed is the end of the pipe: v1 deliberately had no dispatcher,
and now there is one for a single channel. It sends nothing until three separate
owner actions land (`OWNER_ACTIONS.md` §28).

### What v1 was, stated fairly

v1 did not omit dispatch. It refused, in three independent places — the outbox
dormancy CHECK, both producers hard-coding channel `'in_app'`, and the settings
RPC raising on `external_dispatch_enabled`. The constraint's own comment
anticipated the migration that would lift it. That is what
`20260903120000_operations_alert_email_dispatch` is.

### What v2 changes

| | |
| --- | --- |
| Channel | **`email` only.** `whatsapp` and `push` keep the v1 prohibition under the replacement constraint |
| Volume | ONE email row per event, not one per language — the `in_app` pair stays bilingual, but a responder reads one mailbox |
| Severity floor | `dispatch_min_severity`, default **`critical`** *(RPC-only, corrected 2026-11-26 and again 2026-12-10: accepted by `operations_alert_settings_update` and returned by `operations_alert_settings_get`, whose `settings` is `operations_alert_settings_safe`, i.e. `to_jsonb(row) - 'updated_by'`; but no console code references it, so the console neither shows nor changes it)* |
| Language | `dispatch_language`, default `en` *(RPC-only, same note)* |
| Recipients | derived from admin profiles at send time by `operations_alerts_dispatch_recipients()`. **No address is stored**, which was v1's stated property |
| Delivery | **exactly once in the normal case and at-least-once across a crash**, not at-most-once (corrected 2026-11-24, from `20260903120000_operations_alert_email_dispatch.sql` lines 78-88): a per-invocation fencing token on claim, and every completion write guarded by it, make concurrent dispatchers safe, but an email cannot be unsent, so a dispatcher that dies between SMTP accepting a message and `sent` being written has it re-sent when the lease expires. A duplicate after a crash is by design |
| Transport | `operations-alert-dispatch`, over the SMTP credential already configured for the email provider |
| Invocation | `pg_cron` every 5 minutes via `invoke_operations_alert_dispatch()` (`20260903130000`), with a Vault-held URL and trigger secret. The driver **signs** (nonce + timestamp + HMAC-SHA256, 10-minute freshness window) rather than sending the secret, so the Edge Function never receives it — the first scheduler did, while claiming otherwise (#329). Before that there was **no caller at all** (#328). An admin can still invoke it by hand |

### Platform rollup suppression (`20260914120000`) — APPLIED

> **LIVE IN PRODUCTION since 2026-09-09 12:17:02 UTC** (live version
> `20260909121702`, `docs/MIGRATIONS.md` ledger row 88), applied on explicit
> owner approval naming the target by version.
>
> **Nothing moved on apply** — outbox still 156 rows with 0 on `email`, dispatch
> still false, and `_pre_stranded` byte-identical.
>
> **All four behaviours were verified LIVE, read-only**, because the wrapper is
> pure over its arguments: the ordinary duplicate is suppressed; the muted
> `configuration_error` driver keeps its rollup and is named in
> `driver_subsystems`; the wrapper-added stranded critical suppresses correctly;
> and two failing drivers with one muted keep the rollup, naming both.

**The rollup no longer duplicates the subsystem that caused it.**
`platform:health` fires on `overall_state`, which is DERIVED from five
subsystems (lazywait, order_integrity, account_deletion, database_jobs,
order_flow — `operations_health_overall_state`, the 5-arg overload). So one
failing subsystem opened **two** critical alerts on the same tick.

**Measured live 2026-09-09 over the previous seven days:** two incidents, four
critical opens, and in both cases `platform:health` and `order_flow:health`
opened *and* recovered at exactly the same second. The rollup was the less useful
of the pair — its entire evidence was `{"overall_state": "failing"}`, while the
subsystem alert beside it carried `orders_in_window`, `baseline_orders`,
`open_branches` and the window. It did not even name which subsystem was at
fault.

| | |
| --- | --- |
| Suppressed when | **every** subsystem *driving* `overall_state` already reports it at **critical** |
| Drivers are | rollup members whose state **equals** `overall_state` — not any rollup member |
| Not suppressed by | a `warning`; by `branch_availability` / `payment` (neither feeds `overall_state`); or by a critical about a **different** state |
| Never suppressed when | any driver is **muted**, or no system row matches `overall_state` |
| When it does fire | it carries `driver_subsystems`, naming the drivers |
| Applied in | `operations_alerts_derive` — the **wrapper**, after every condition exists |

**Two review findings on #354 shaped the final design, and both were real.**

**P1 — correlate with the DRIVER, not any rollup member.** `overall_state` ranks
`configuration_error` above `failing`. So a **muted** `lazywait=configuration_error`
alongside an unmuted `order_flow=failing` reports the platform as
*configuration_error* — driven by lazywait — while order_flow's critical is about
a different state entirely. The first version suppressed on "any rollup critical",
so the lazywait configuration error was reported by **nothing**: not its own
condition (muted), not the safety net (suppressed). The predicate is now stated in
terms of drivers, and requires **every** driver explained — two drivers with one
muted must still raise the rollup.

**P2 — judge after the wrapper's append, not before.** `operations_alerts_derive`
appends `order_integrity:stranded_orders` at **critical** *after*
`_pre_stranded` returns. And the `order_integrity` arm is an if/**elsif**: with
`open_warning_count > 0` it emits only a **warning** and never reaches its
critical branch. Deciding inside `_pre_stranded` therefore saw a warning, emitted
the rollup, and had the critical appended immediately after — restoring the exact
duplication. The correlation now runs in the wrapper, on **all five** return
paths, and `_pre_stranded` is left untouched.

**THE MUTE CASE IS WHY THE PREDICATE READS EMITTED CONDITIONS, NOT RAW STATES.**
A muted subsystem emits no condition while still feeding `overall_state`.
Suppressing on raw state would mean muting one card *also* silences the platform
alert for it — two alerts lost to one mute, and a failing subsystem reported
nowhere. Reading the emitted conditions keeps the rollup as the safety net a mute
is supposed to leave standing. Case 2a pins it, and the raw-state mutant dies
there.

**A sanitizer contract worth knowing before adding evidence anywhere.**
`operations_alerts_sanitize_evidence` keeps only strings, numbers and booleans —
objects and arrays are dropped **by design**, so nothing structured can carry
unreviewed content into an alert body. The first version of this migration
attached `driver_subsystems` as a jsonb array and it vanished silently; its own
verification block caught that. `driver_subsystems` is therefore a
comma-separated string. Conform to the sanitizer rather than widening it.

**An existing test had to be revisited, and that is recorded rather than quietly
edited.** `order_flow_alert_condition_test.sql` CASE 10 expected
`platform:health` alongside the subsystem conditions. Its stated purpose is that
the order_flow arm "did not disturb the branches around it" — the rollup was in
its expected list only **incidentally**. It now asserts the rollup's *absence*
explicitly, turning an incidental expectation into a deliberate one. This is
#332's lesson in reverse: a test that incidentally pins behaviour must be
revisited when that behaviour is deliberately changed, or it becomes an argument
against the change.

Coverage: `platform_rollup_suppression_test.sql`, numbered cases 1 to 11 with 21 `raise exception` assertions (recounted 2026-11-26; this said "14 cases"), calling
`operations_alerts_derive` (the public entry point) rather than the internal
builder — testing the builder would have passed while the function the evaluator
calls still emitted the duplicate. Mutation-tested five ways, **all killed**,
including both #354 regressions reintroduced deliberately: any-critical instead
of drivers (case 10a), any-driver instead of every-driver (10d), correlating
before the wrapper's append (11b), dropping the non-empty-drivers guard (3), and
any-severity (11c).

**Applied.** It changes what is ALERTED, not what is measured — the
Operations Health Center still shows the platform red.

### Recovery email pairing (`20260913120000`) — APPLIED

> **LIVE IN PRODUCTION since 2026-09-09 10:29:49 UTC** (live version
> `20260909102949`, `docs/MIGRATIONS.md` ledger row 87), applied on explicit
> owner approval naming the target by version.
>
> **Applying it sent nothing and changed nothing** — the outbox still holds its
> same 156 rows with zero on the `email` channel, and `external_dispatch_enabled`
> is still false, which the migration's own final assertion requires.
>
> **The rule is now in force for the moment dispatch is switched on.** Before it,
> enabling dispatch would have mailed roughly 12 messages a week of which four
> were recoveries with no mailed opening; with it, those four are suppressed.

**A recovery is mailed only if the same episode already mailed.** Without this a
responder receives the END of an incident whose START this channel never
mentioned — the severity floor suppresses a `warning` opening, and the `recovered`
event is admitted by `recovery_notifications_enabled` through its own switch,
bypassing the floor entirely.

**Measured before it was written, on live data (2026-09-09).** Of the 12 emails
the previous seven days would have produced had dispatch been on, **four were
`lazywait:sync_degraded` recoveries with no mailed opening** — a third of the
volume, and the least actionable third.

**It is the missing half of a guard that already existed**, not a new rule. The
evaluator's recovery pass already refuses to notify about a recovery that was
never announced; it just measures `last_notified_at`, which the in-app inbox
sets. Email now asks the question about itself.

| | |
| --- | --- |
| Scope | `alert_id` — **episode**, not fingerprint. The open pass inserts a NEW state row per episode (`generation + 1`), so every event of one episode shares an id and the next episode has a different one. A fingerprint match would let a later episode inherit an earlier one's email |
| Admits | any earlier email for the episode, not specifically the opening — an episode that mailed an **escalation** has been announced, so its recovery is mailed |
| Untouched | `in_app` (a history needs its closings), the severity floor, the language rule, and `recovery_notifications_enabled` — which still suppresses recoveries independently |
| Deliverable, not delivered | The opening must be **capable of arriving**, not already sent. `cancelled`, `blocked` and `failed` **at the retry cap** do not pair — no claim path exists for them. `sent`, `pending`, `processing` and `failed` **inside** the budget all do |

**Why not simply require `status = 'sent'`?** Because the evaluator and the
dispatcher share a 5-minute cadence, and `lazywait:sync_degraded` has opened and
self-recovered *inside one interval* on every occasion it fired. A recovery
produced while its opening is still `pending` is therefore the **ordinary** case,
and pairing on `sent` would drop it permanently. The two errors are not equal: an
orphaned recovery is confusing, a **missing** recovery leaves a responder
believing an outage is still open. Review proposed the stricter rule on #352; the
suite's case 2b kills it, and cases 10c/10d pin the reason.

**The retry cap is a mirrored constant, and it is asserted rather than trusted.**
`attempt_count >= 5` is only correct while `claim_operations_alert_emails`
defaults `p_max_attempts` to 5 — which the dispatcher relies on by not passing the
argument. The migration's self-verification reads that default out of
`pg_get_function_arguments` and refuses to apply if it has moved.

**Mutation-tested, and one survivor is recorded rather than hidden.** Killed: the
guard computed-but-unapplied, the guard inverted, fingerprint scoping instead of
`alert_id`, and dropping the recovery switch. **Survived:** removing the
`alert_event_id <> p_event_id` self-exclusion — every current caller inserts the
event before calling the producer, so the current event cannot already own an
email row and the exclusion never changes an answer. It is kept as insurance
against a caller that pre-inserts, and documented as untested rather than covered
by a test that manufactures an unreachable state.

**The suite's own ordering was the bug mutation testing found.** The
episode-leak case originally ran before any email existed on that fingerprint, so
fingerprint scoping and `alert_id` scoping returned the same answer and the
assertion could not fail. It now runs after the escalation case and asserts its
own precondition. An assertion that cannot fail is not a test.

### Why the floor defaults to critical

Measured, not assumed. `lazywait:sync_degraded` has opened and self-recovered
inside the evaluator's own 5-minute interval on **all four** occasions it has
fired. At a `warning` floor those four non-events would have produced eight
emails. An alert mailbox that cries wolf is worse than no alert mailbox, so the
floor starts high and is a settings change away from lower (for an administrator
calling the settings RPC by hand: the console has no control for it).

### Why it stays inert on apply

`external_dispatch_enabled` is false, the migration does not change it, every
producer gate is `and external_dispatch_enabled`, and the handler re-checks the
flag itself — so turning it off later stops delivery of rows already queued, not
just the writing of new ones. The migration ends in a self-verification block
that raises if the flag moved or if a single `email` row exists.

Covered by `supabase/tests/operations_alert_email_dispatch_test.sql` (constraint
shape, the fence, the attempt budget, stale-lease recovery, producer gates,
recipient derivation) and by the source-shape tripwire
`supabase/functions/_shared/alertDispatchWiring.test.ts`.

---

## Purpose

A deterministic (no-LLM) alerting and daily-digest layer on top of the
Operations Health Center. It:

- detects health-state **transitions** (open / escalate / downgrade / recover)
  instead of re-reporting steady state;
- deduplicates and correlates repeated findings into one alert per stable
  condition identity;
- tracks open and recovered conditions with a full per-alert event timeline;
- renders a bilingual (Arabic/English) daily digest for the previous full
  local day (Asia/Riyadh) plus a read-only "today so far" preview;
- records would-be notifications in a **dormant outbox** so future delivery
  channels can be activated later without rewriting the engine.

It is strictly observability: **no auto-remediation, no retries, no
acknowledge/suppress actions, no external messages** in v1.

## Architecture: one authoritative health path

The evaluator needs the same health data staff see, but `is_staff()` is false
in the service-role context, so a direct service-role call to
`operations_health_summary()` raises `42501` (verified live during the
Health Center rollout). v1 therefore restructures the call path **in a new
migration** — the applied migration `20260722100000` is never edited:

- `public.operations_health_snapshot_internal()` — new function containing
  the verbatim health-calculation body from the Health Center migration
  (minus the staff gate). `SECURITY DEFINER`, `STABLE`,
  `search_path = public`. Executable **only** by `service_role`; all other
  roles are revoked.
- `public.operations_health_summary()` — redefined (same name, signature,
  volatility, security, grants, comment) as a thin wrapper: staff gate
  (`42501` for non-staff) then `return operations_health_snapshot_internal()`.
  The public RPC contract is unchanged; the existing Health Center test suite
  passes against the wrapper unmodified.

There is exactly one health-calculation implementation. The alert engine
never re-implements health SQL, never weakens or bypasses the staff gate,
and never impersonates a staff user or fakes JWT claims.

## Data model (all tables new, definer-only)

| Table | Purpose |
| --- | --- |
| `operations_alert_settings` | Single-row switchboard (see defaults below). |
| `operations_alert_runs` | Ledger of evaluator/digest runs (`running/success/skipped/failed`, skip reason, safe error code, counters). **Pruned since `20261001120000`:** `operational-history-prune` (daily 01:10 UTC) deletes rows older than 30 days, keeping the newest run and newest success per kind; alert state, events and digests are not pruned. *(Corrected 2026-11-26: this said "Durable ledger of every ... run".)* |
| `operations_alert_state` | One row per condition generation; `open`/`recovered`; partial unique index on `(fingerprint) WHERE status='open'` guarantees at most one open alert per identity. |
| `operations_alert_events` | Append-only timeline: `baseline_observed`, `opened`, `escalated`, `downgraded`, `reminder`, `recovered` (with `notification_suppressed`). |
| `operations_digest_runs` | One stored digest per `(scope, digest_date, language)` with exact UTC period bounds and rendered subject/body. |
| `operations_alert_outbox` | Notification intents — dormant for `in_app`, `whatsapp` and `push`; a real delivery record for `email` since v2 (see below). |

All six tables have RLS enabled with **no policies and no role grants**:
they are readable/writable only through the `SECURITY DEFINER` RPCs. The
engine writes **only** to these six tables; every operational source
(orders, payments, cron, integrations, notification ledgers…) is read-only
to it, and the test suite proves it by row-count comparison.

## Fingerprinting and correlation

A fingerprint is the **stable identity** of a condition; the changeable
classification lives in `condition_code`/severity. Charset is enforced:
`^[a-z0-9_:-]{3,200}$`. Examples:

- `platform:health`, `lazywait:sync_health`, `payment:health`
- `order_integrity:rule:<rule>` (`20261212120000`) — one **critical** alert per
  watchdog rule that has unresolved critical incidents, for example
  `order_integrity:rule:refund_failed`. The condition code is the rule; the
  evidence is the rule code, its open count, its oldest first detection and the
  card's totals. A new problem type opens its own alert and notifies. A second
  case of a type already open updates that alert silently (the count is in the
  evidence and the next reminder). Its notice names the rule in English and
  Arabic and keeps the code
- `order_integrity:incidents` — unresolved **warning** incidents, grouped, with
  safe counts as evidence (not one alert per incident). Until `20261212120000`
  it grouped criticals too, so one open critical hid every later, different
  critical (audit F-X16-002). It still carries a critical only when no per-rule
  list arrives (an older summary, or a malformed one)
- `database_jobs:job_health:<jobname>` — identity is the job; codes such as
  `terminal_failure`, `engine_failure` (the evaluator's or digest's own run
  failed while pg_cron said succeeded, since `20261211120000`), `stale_success`,
  `job_missing` (critical) or
  `no_success_yet`, `schedule_mismatch`, `job_degraded` (warning) classify it
- `database_jobs:database_size` (`20261216120000`, written 2026-12-16, not yet
  applied) — **warning** `database_size_near_cap` when the database is at 80% or
  more of `operations_alert_settings.database_size_cap_bytes` (default 8 GB; the
  owner sets the plan's real disk). Evidence: size, cap and percent. Muted with
  the `database_jobs` card (audit F-X15-001)
- `push:failed_deliveries`, `push:failed_send_events`
- `branch_availability:health` — identity is the card; one fingerprint across
  every alertable state so an ageing restore backlog **escalates** rather than
  recovering and reopening. `restores_overdue` / `sweep_failing` /
  `unavailable` are warnings; `restores_stalled` (anything more than 30 minutes
  past its restore time) is critical. `idle` and `healthy` emit nothing. Muted
  with `system_rule_overrides.branch_availability.muted`.
- `otp:delivery`, `email:delivery` (`20261211120000`) — sign-in codes or alert
  mail actually failing: critical for `failing` / `configuration_error`, warning
  for `degraded`. Not optional. Safe counts only
- `<system>:configuration` — optional systems, **opt-in only**

`branch_availability` is a **non-critical card that can raise a critical
alert**, and that is deliberate rather than an inconsistency: the card's
`critical` flag decides whether it may move the *platform* rollup, while alert
severity says how loudly to shout. `payment` has worked the same way since
20260807. *(2026-11-12: the `payment` card and its alerts are labelled
**Payment / Moyasar** / **الدفع / Moyasar** in the console from the merge of
`feat/moyasar-only-20261111`, and in database-rendered alert text and the card's
configured test only once `20261003120000` is applied. Rows already rendered keep
"Payment / Tap". `OPERATIONS_HEALTH_CENTER.md` has the detail.)* `branch_availability:health` is also **not** gated behind
`optional_system_alerts_enabled` — that flag exists for the *configuration*
states of optional integrations, not for a real failure of an always-on
internal mechanism.

**Where the per-card arms live.** Since `20260810113500` the arms are in
`operations_alerts_derive_pre_stranded`; `operations_alerts_derive` is a thin
wrapper that calls it and appends the independent
`order_integrity:stranded_orders` critical condition. Re-emitting the arms under
the wrapper's name silently deletes that stranded-order alert — whose entire
purpose is that a warning cannot mask it. Add new arms to the renamed function.

Because identity is stable, a warning that worsens **escalates the same
alert** (event `escalated`) and a critical that improves **downgrades** it
(no false recovery + reopen churn). Evidence is passed through a sanitizer:
scalars only, ≤ 20 keys, strings truncated — no PII, no secrets, no raw
provider errors.

Optional systems that are merely disabled / not configured / not monitored
do **not** alert by default; an admin must opt in
(`optional_system_alerts_enabled`), and per-system overrides
(`system_rule_overrides`, e.g. `{"push":{"muted":true}}`) can mute noisy
identities.

## Lifecycle rules

- **Baseline no-storm** — the very first evaluation of a live system records
  existing problems as `baseline_observed` (suppressed, no outbox rows)
  instead of storming a burst of "new" alerts. Baseline completion is
  persisted in `operations_alert_settings.baseline_completed_at` on the
  first successful enabled run — **even an all-clear run** — so a system
  that is healthy at activation and degrades later gets a real, notified
  alert (never a silently suppressed "baseline" observation).
- **Open** — a new condition inserts an `open` row (generation 1 for a new
  fingerprint), an `opened` event, and dormant outbox intents (EN + AR).
- **Dedup** — a persisting condition bumps `occurrence_count` and
  `last_seen_at` on the same open row; no new alert, no new notification.
- **Escalate / downgrade** — severity changes mutate the open row and emit
  one event (escalations produce outbox intents; downgrades are suppressed).
- **Reminders** — idempotent, per-severity cooldowns
  (`critical_reminder_minutes` = 240, `warning_reminder_minutes` = 1440 by
  default), anchored to the last notification/reminder, and only for
  conditions that were actually notified and are still active.
- **Recovery** — exactly once per generation: the open row flips to
  `recovered`, one `recovered` event is emitted (suppressed if the alert was
  never notified or recovery notifications are off). **That suppression is
  measured on `last_notified_at`, which is channel-agnostic** — it is set on open
  and on escalation regardless of severity, so a `warning` that only ever
  appeared in the in-app inbox satisfies it. Email answers the same question for
  itself; see *Recovery email pairing* below.
- **Reopen** — a recurrence after recovery starts a **new generation**
  (fresh row, generation + 1), preserving the full history of the previous
  generation.
- **Concurrency** — the evaluator and digest generator each take a
  transaction-scoped advisory lock; an overlapping run records a `skipped`
  ledger row (`overlap_skipped`) and touches nothing.
- **Fail-safe** — any evaluation error rolls back state changes and records
  a `failed` run with a fixed safe error code only (no raw message leak).

## Daily digest

- Timezone: `Asia/Riyadh` (settings-driven). A stored digest covers the
  **previous full local day**, converted to exact UTC period bounds.
- One digest per `(scope='daily', digest_date, language)`; generation is
  idempotent (`ON CONFLICT DO NOTHING`).
- `operations_digest_generate()` honors `digest_local_time`: a run earlier
  in the local day than the configured time records a `skipped`
  (`before_digest_time`) ledger row and stores nothing, so the documented
  hourly activation cron cannot generate (or, once delivery exists, send)
  the day's digest early.
- Content: overall state, opened/recovered/unresolved counts by severity,
  top recurring conditions, and explicit no-incident lines
  ("No incidents in this period." / "لا توجد حوادث خلال هذه الفترة.") —
  a quiet day still yields a truthful digest.
- Every rendered digest ends with a line stating whether external delivery is
  on, **derived from the live flag** rather than fixed — "External delivery is
  disabled." / "الإرسال الخارجي معطل." when off, "External delivery is enabled
  (email)." / "الإرسال الخارجي مُفعّل (بريد)." when on. A stored digest can
  therefore never be mistaken for a sent message, and equally never claims to
  be unsendable while mail is going out. **Corrected 2026-09-15:** this said
  the footer was the fixed sentence "External delivery is disabled in this
  version."; `20260915120000_digest_external_delivery_line` replaced it,
  because the version claim became false the moment the dispatcher shipped.
- `operations_digest_preview(p_language)` is a staff-gated, **read-only**
  "today so far" render (`preview: true`); it stores nothing.

### The morning email (written 2026-12-29, not yet applied or deployed)

Owner request 2026-12-29: the emailed digest was one run-on English paragraph that did not say
whether anything was needed. The email is now drawn separately from the stored digest, in plain
Arabic, from a sample the owner approved the same day. The stored digest, the console and the
other alert emails do not change, and `dispatch_language` does not affect this email.

- **What it says, in order:** whether the owner has to act (in the subject and a coloured box),
  each thing to do with its steps and a button, yesterday's app orders, and four status lines.
- **Three answers.** Red: something is needed. Green: nothing is, and a problem that clears by
  itself is a note at the bottom. Amber: a health card could not be read, or reads unwell with
  no alert open. "Not read" is never shown as fine.
- **Data:** `operations_daily_email_data(outbox id)` (`20261228120000`), `service_role` only.
  Problems and states are read when the email is sent; order figures cover the digest's own day.
  It carries order numbers, branches and totals, and no customer name, phone or address.
- **"تمام" means no problem is recorded.** Payment and push are not probed at the provider
  (`not_monitored`), but their failures are recorded and would show.
- **Wording:** `_shared/dailyEmail.ts`, one entry per watchdog rule and per health card. A test
  fails when a new watchdog rule has no wording. An unworded code still asks for a person.
- **Fallback:** if the function is missing, fails, or returns something that cannot be drawn, the
  handler sends the old plain text. The apply and the deploy can therefore land in either order.
- **Encoding:** denomailer 1.6.0 breaks a long non-ASCII subject with `=\r\n`, which a header does
  not allow, so `encodeSubject` builds the subject words itself, and both bodies go as base64.

## Authorization matrix

| Function | anon | customer (authenticated) | staff | admin | service_role |
| --- | --- | --- | --- | --- | --- |
| `operations_health_snapshot_internal()` | — | — | — | — | ✔ |
| `operations_health_summary()` | — | 42501 | ✔ | ✔ | 42501 (not staff) |
| `operations_alerts_evaluate()` | — | — | — | — | ✔ |
| `operations_digest_generate()` | — | — | — | — | ✔ |
| `operations_alerts_admin_summary()` | — | 42501 | ✔ | ✔ | — |
| `operations_alerts_list()` / `operations_alert_timeline()` | — | 42501 | ✔ | ✔ | — |
| `operations_digest_list()` / `operations_digest_preview()` | — | 42501 | ✔ | ✔ | — |
| `operations_alert_settings_get()` | — | 42501 | ✔ | ✔ | — |
| `operations_alert_settings_update()` | — | 42501 | 42501 | ✔ | — |

`operations_alert_settings_update` accepts a strict whitelist patch.
**Corrected 2026-09-13: it no longer hard-rejects `external_dispatch_enabled
= true`.** v1 raised `P0001` ("external dispatch cannot be enabled in this
version") even for admins; `20260903120000` removed that interlock for the
**email** channel, and the live function body no longer contains the reject.
An admin at AAL2 can now set the flag through this RPC, which is exactly what
the console toggle does. The whitelist itself is unchanged, and the admin-only
gate (`is_admin()`, role **and** AAL2) is unchanged.

## Delivery (outbox) — dormant for two channels, live-capable for email

**Corrected 2026-09-13. This section described v1 and was false in three
places**; the v1 text is quoted in each correction rather than deleted,
because the v1 design is still the reason the structure looks as it does.

The outbox records notification *intents*. For `in_app` it still records only
intents; for `email` a row is now a real delivery record.

- In-app rows (`channel='in_app'`, EN + AR) are `recorded` or `cancelled` —
  the admin inbox reads state/events directly. Unchanged.
- **`email` rows now carry the full lifecycle** — `pending`, `processing`,
  `sent`, `failed`, `cancelled`, `blocked` — one row per event rather than
  one per language. ~~"External channels (`email`, `whatsapp`, `push`) may
  exist only as `blocked` or `cancelled`."~~
- `whatsapp` and `push` **are** still restricted to `blocked`
  (`blocked_reason='external_dispatch_disabled'`) or `cancelled`. That half of
  the v1 rule survives, and is enforced by the replacement constraint.
- The CHECK constraint is **`operations_alert_outbox_v2_dispatch`**, not
  `operations_alert_outbox_v1_dormancy` — the v1 constraint was dropped by
  `20260903120000`. Verified live 2026-09-13; `..._v1_dormancy` no longer
  exists on the table. Idempotency keys still make intent recording
  replay-safe. ~~"makes an external `pending`/`sent`/`failed` row structurally
  impossible in v1"~~ — it is impossible for `whatsapp`/`push` only.

~~"No dispatcher process exists anywhere in the codebase. Nothing polls the
outbox. No provider credentials are read."~~ **All three are now false.**
`operations-alert-dispatch` (Edge Function, ACTIVE v1 on 2026-09-07; v5 since 2026-11-18) polls via the `pg_cron`
job of the same name every five minutes and reads the configured SMTP
credential. What stops mail leaving is `external_dispatch_enabled = false`,
checked before any claim — a flag, not an absence.

## Admin UI

`OperationsAlertsPanel` (tab "Operations Alerts" / "التنبيهات والملخص") is
capability-gated like the Health tab: it hides only when the probe confirms
the RPC is missing (pre-migration deploys), and stays visible with a
truthful error banner for auth/network failures. Sections:

- **Alerts inbox** — summary cards, status/severity/subsystem filters,
  expandable rows with lazy-loaded event timelines. Read-only; there are no
  acknowledge/suppress/retry/resolve/send buttons.
- **Daily digest** — EN/AR live preview (today so far) and stored digest
  history; Arabic renders RTL.
- **Settings** — staff see a read-only view; admins can toggle the
  whitelisted switches through the settings RPC. **Corrected 2026-09-13:**
  ~~"The external-dispatch toggle is rendered permanently disabled with an
  explanatory note."~~ It is a live checkbox wired to `saveSettings`
  (`OperationsAlertsPanel.tsx:541-548`). It was disabled until 2026-09-07,
  under a caption claiming no dispatcher existed — with a **test pinning the
  disabled state**, so the limitation had become self-enforcing while the
  backend was ready. Review caught it on #332.

**Corrected 2026-09-13:** ~~"The header always shows 'External delivery
disabled'."~~ It branches on the live flag — "External delivery ON (email)"
when enabled, "External delivery disabled" when not, and a neutral "External
delivery" when the value is unknown (`OperationsAlertsPanel.tsx:241-259`).
It was hardcoded until #333. While the evaluator switch is off it still shows
a dormant-mode notice. Backend values are authoritative; the client normalizes
defensively and never invents an enabled flag or a healthy state.

## Defaults (dormant)

| Setting | Default |
| --- | --- |
| `alert_evaluation_enabled` | `false` |
| `digest_generation_enabled` | `false` |
| `external_dispatch_enabled` | `false` — **and settable since v2.** ~~"cannot be enabled in v1"~~ (corrected 2026-09-13). Still `false` in Production; enabling it is an owner action at AAL2 |
| `timezone` | `Asia/Riyadh` |
| `digest_local_time` | `08:00` |
| `warning_reminder_minutes` | `1440` |
| `critical_reminder_minutes` | `240` |
| `recovery_notifications_enabled` | `true` |
| `optional_system_alerts_enabled` | `false` |

Applying the **engine migration** (`20260723090000`) alone therefore
changes **no runtime behavior**: nothing runs, nothing alerts, nothing is
sent. It is the separate **activation migration** (`20260723120000`, next
section) that enables the two internal engines and schedules the recurring
jobs — external dispatch stays disabled either way.

## Internal automation (active) — operations runbook

Delivered by `20260723120000_activate_operations_alerts_digest_cron.sql`:

| Job | Schedule | Command |
| --- | --- | --- |
| `operations-alerts-evaluator` | `*/5 * * * *` (every 5 minutes) | `select public.operations_alerts_evaluate();` |
| `operations-digest-generator` | `0 * * * *` (hourly) | `select public.operations_digest_generate();` |

**Why the digest cron is hourly, not daily:** the function — not the
scheduler — is the source of truth for digest timing. Every hourly tick
before 08:00 Asia/Riyadh records a safe `skipped` run
(`before_digest_time`); the first tick at/after 08:00 generates the
previous full local day once per language; later ticks that day are
idempotently skipped (`generated: []`). If the database or job runner is
down at 08:00, the next hourly tick recovers the digest instead of losing
the day. Overlap is prevented by advisory locks in both engines.

**Corrected 2026-09-13 — these were the v1 guarantees and the mechanism
behind them has changed.** ~~"external dispatch disabled (settings
hard-reject + `operations_alert_outbox_v1_dormancy` constraint), no
dispatcher exists, no provider credentials"~~ — the hard-reject is gone, the
constraint is replaced by `operations_alert_outbox_v2_dispatch`, a dispatcher
is deployed, and the SMTP credential is configured and read.

**What holds today:** nothing external is sent, because
`external_dispatch_enabled` is `false` and the dispatcher checks it before
claiming any row. No Push / WhatsApp / SMS / OTP messages are ever sent by
this subsystem — those channels are still structurally blocked by the v2
constraint — and there is still **no automatic remediation**. The system
observes, evaluates, records and renders; with the flag off it also sends
nothing. The difference from v1 is that this is now a **flag**, not an
absence.

**Verifying job health**

```sql
select jobname, schedule, active from cron.job
 where jobname in ('operations-alerts-evaluator','operations-digest-generator');
select kind, status, skip_reason, safe_error_code, started_at, counts
  from public.operations_alert_runs order by id desc limit 20;
```

Or in the Admin Dashboard: Operations Alerts → header "Last evaluation" and
Settings → last run details; the Operations Health tab's Scheduled Jobs
card now covers all five crons *(corrected 2026-11-26: it covers six today — these
five plus `branch-availability-sweep`; `OPERATIONS_HEALTH_CENTER.md` states the
count once)* — the three critical application crons plus
these two automation crons, the latter with per-cadence staleness windows
(see the delivered follow-up below).

**Expected skipped runs (safe, routine)**
- `before_digest_time` — hourly digest tick before 08:00 local. Normal.
- digest `generated: []` after the day's digest exists. Normal.
- `overlap_skipped` — a tick fired while the previous one still ran. Safe
  by design; frequent occurrences suggest load worth investigating.

**A run needs attention when** `status = 'failed'` (carries a fixed
`safe_error_code`, never a raw message). Repeated failures → use the safe
disable below and investigate; a single transient failure self-heals on
the next tick.

**Automation job health monitoring (DELIVERED — migration
`20260723140000_operations_automation_cron_health`, Issue #79).** The
Operations Health scheduled-jobs card now also observes these two
automation crons, each with a **per-cadence staleness window** (evaluator
`*/5` → 15 min; hourly digest → 130 min) so a healthy-but-idle job between
ticks is never mislabelled failing — the flaw a single flat 6-minute rule
would have caused. They are monitored as **non-critical** jobs: the
platform-critical `database_jobs` rollup (which feeds the overall
Operations Health state via `operations_health_overall_state`) is computed
from the three critical application crons ONLY, so a stuck internal
automation cron surfaces as a **warning** attention item
(`OPERATIONS_AUTOMATION_JOBS_*`) plus a truthful `automation_state` and job
row, without ever flipping the platform to failing. The alert evaluator
likewise now derives a per-job condition
(`database_jobs:job_health:<jobname>`) for them at **warning** severity
(per-job alert severity follows the job's `critical` flag; the three
critical crons stay critical). The `operations_alert_runs` ledger queries
above remain the way to see the evaluator/digest INTERNAL outcomes (skips,
safe error codes). Note that an evaluator that is itself down can never
self-report internally — that gap is inherent to v1's internal-only design
and *(corrected 2026-11-26)* the external-delivery version that has since shipped does
**not** address it: mail only carries alerts the evaluator produced, so a dead
evaluator still produces nothing to mail, and the health card's cron allowlist
(six jobs) does not include `operations-alert-dispatch`, so a dead dispatcher job is
not observed either; the digest cron's
health, however, IS observed by the (separate) evaluator and by this card.

**Safe disable / rollback (non-destructive, reviewed)**

```sql
select cron.unschedule('operations-alerts-evaluator');
select cron.unschedule('operations-digest-generator');
update public.operations_alert_settings
   set alert_evaluation_enabled = false,
       digest_generation_enabled = false
 where id;
```

Keeps baseline, alert history, digest history, the three unrelated crons,
and disabled external dispatch untouched. Never reset
`baseline_completed_at`, never delete history rows by hand, never edit
migration-history tables. *(2026-11-26: the daily `operational-history-prune`
job does delete `operations_alert_runs` rows past 30 days, by design.)*

**The block above is incomplete (corrected 2026-11-26).** It unschedules two
crons and turns two flags off; it does **not** unschedule
`operations-alert-dispatch` or set `external_dispatch_enabled = false`, so if
dispatch is on, queued alerts are still mailed every five minutes. The sentence
"disabled external dispatch untouched" holds only while the flag is already
false. The "Rollback plan" section lists both steps, and unschedules the third
job first.

**Launch-day verification checklist**
1. `cron.job` shows this subsystem's jobs active: `operations-alerts-evaluator`
   (`*/5 * * * *`), `operations-digest-generator` (`0 * * * *`) and — since
   `20260903130000` — `operations-alert-dispatch` (`*/5 * * * *`).
   **Corrected 2026-09-13: this said "exactly 5 jobs (3 pre-existing + the 2
   above)".** On 2026-09-13 the database held **10** jobs, **9** active; the single
   inactive one was `payment-refund-worker`, then off under the §6
   payment freeze. *(2026-11-12: the freeze was lifted for repository work. The
   job was switched on 2026-11-19 and read active on 2026-11-24, `OWNER_ACTIONS.md` §47.16, so the total and the inactive count above are history.)* Count this subsystem's three rather than the total, which
   grows with unrelated features.
2. Latest evaluator runs are `success` (or safe skips), cadence ≈ 5 min.
3. Yesterday's digest exists in both languages after 08:00 Riyadh.
4. Operations Alerts inbox shows a truthful state (empty when healthy).
5. `operations_alert_outbox` contains no `whatsapp`/`push` rows outside
   `blocked`/`cancelled` — the v2 constraint still makes anything else
   impossible for those two channels. **Corrected 2026-09-13: `email` is no
   longer covered by that check.** While `external_dispatch_enabled` is
   `false` there should be **zero** `email` rows at all; verify that instead
   (measured 2026-09-13: 268 outbox rows, 0 on `email`).
6. `external_dispatch_enabled` is still `false`.
7. Operations Health tab unchanged and healthy.

## External delivery — BUILT AND DEPLOYED, waiting on one flag

**Corrected 2026-09-13.** This section read ~~"A reviewed dispatcher (Edge
Function or job) plus a migration that drops/replaces the
`operations_alert_outbox_v1_dormancy` constraint and lifts the settings-RPC
hard-reject. Until all three ship together — each requiring separate explicit
owner approval — external delivery remains structurally impossible."~~

**All three shipped, on 2026-09-07.** The prediction was accurate about what
would be needed; nobody came back and updated the section once it happened.

| Step | State |
| --- | --- |
| Migration `20260903120000` (constraint + hard-reject) | APPLIED 06:46:38 UTC, live version `20260907064638` |
| Edge Function `operations-alert-dispatch` | DEPLOYED 07:18:43 UTC, ACTIVE v1 *(2026-09-07; v5 since 2026-11-18, `OWNER_ACTIONS.md` §46)* |
| Scheduler `20260903130000` + two Vault secrets | APPLIED 08:23:17 UTC, live version `20260907082317`; `pg_cron` `*/5 * * * *`, active |
| `external_dispatch_enabled` | **`false` — the only remaining interlock** |

Turning the flag on is an owner action at AAL2 in the admin console
(`OWNER_ACTIONS.md` §28 step 4). The AAL2 requirement is a property of that
console path rather than of the setting — see `CLAUDE.md` §8, which records
the measurement and the standing rule that an agent does not reach around the
gate with the service key.

**Two steps come before the flag, as of 2026-11-11:** set `SMTP_ALLOWED_HOSTS`,
and redeploy the dispatcher. "What the SMTP guard cannot see", below, says why
each one is needed.

**Both were done on 2026-11-18.** The owner set `SMTP_ALLOWED_HOSTS` to
`mail.spicymeal.com.sa`. `operations-alert-dispatch` was redeployed as v5, with
`email-test-config` as v6, both read back byte-identical
(`OWNER_ACTIONS.md` §46). The flag is still false, so the flag is again the
only step left before mail goes out.

**Expected volume at the default `critical` floor**, measured 2026-09-13 over
the preceding 7 days: **4** `critical` opens, versus 56 `warning` opens and 60
`info` recoveries. So single-digit emails per week as configured; lowering the
floor to `warning` would mean roughly 116. There is **no backfill** — the
producers only write `email` rows while the flag is already true, so the 268
rows already in the outbox (0 on `email`) stay where they are.

### The SMTP endpoint is validated, not merely read (2026-09-14)

`operations-alert-dispatch` read `host`, `port` and `username` out of
`integration_settings.public_config` and handed them straight to `Deno.connect`.
Writing that row needs `is_admin()` — role **and** AAL2 — so this was never an
anonymous SSRF; it is containment for a compromised admin session or a leaked
service key, which bypasses RLS entirely. One row edit turned a scheduled,
service-role Edge Function into a connector to any address it could reach.

`_shared/smtpTarget.ts` now parses the row and refuses, with a reason code, an
IP literal in any of its four spellings (dotted, decimal, hex, octal) and IPv6,
so loopback, private and link-local space are refused **when written as an
address**, `169.254.169.254` (the cloud metadata endpoint) among them; the
`.local`, `.internal` and `.home.arpa` suffixes; a malformed hostname; and a
port outside 1-65535, narrowed to the mail ports on 2026-11-11. The
`SMTP_ALLOWED_HOSTS` environment allowlist pins the endpoint by name. Unset
means "any public hostname", and setting it only ever narrows. **It must be set
before external dispatch is turned on.** "What the SMTP guard cannot see",
below, says why.

**THE SENDER FIELDS ARE VALIDATED TOO, since 2026-11-24 (F-EFN-03-012,
F-X10-003).** denomailer writes `From: <name> <<address>>` and `Reply-To:` into
the message header block unencoded and does not refuse a line break in any of
them, so a `from_name`, `from_email` or `reply_to` containing CR or LF started a
new header line (a `Bcc:`, for example) on every alert mail. `parseSmtpTarget`
now refuses any control character in all three, `<` or `>` in the name, and an
address that is not a single plain address in the two emails; the refusal is
`smtp_sender_invalid`, which the dispatcher reports as `disabled` like the host
refusals and the test button reports with a sentence. `reply_to` is now carried
on the parsed target, and `email-test-config` reads it from there. Same trust
boundary as the host guard: the settings are written under `is_admin()` (role
and AAL2) or with the service key, so this is containment, not a defence against
an anonymous caller. It has taken effect since 2026-11-24, when `operations-alert-dispatch` (v9) and
`email-test-config` (v10) were redeployed (`OWNER_ACTIONS.md` §64); nothing is sent
today, because external dispatch is still off.

**THE CONTROL-CHARACTER CLASS IS WRITTEN WITH PROPERTY ESCAPES, since 2026-11-24, because the first
deploy of this guard was refused at bundling.** The class was spelled with a backslash-u escape
for each code point. The tool that deploys Edge Functions decodes such an escape in the text
it is sent, so U+2028 reached the bundler as a real line separator inside a regular
expression literal, which ends the line: `_shared/smtpTarget.ts:109 Unterminated regexp
literal`. Both functions import that file, so neither `operations-alert-dispatch` nor
`email-test-config` could be deployed, and live stayed at v8 and v9. The class is now
`[\p{Cc}\p{Zl}\p{Zp}]` with the `u` flag: the same 67 characters (the C0 and C1 controls, the line
separator and the paragraph separator), compared with the old class over every code point
with no disagreement. `smtpTarget.test.ts` pins the set, and fails if any deployable
source file under `supabase/functions` carries a backslash-u escape again. Nothing about
what is refused changed.

**THE HOST RULES MOVED TO `_shared/publicHost.ts` ON 2026-09-19, and this
paragraph would otherwise send a reader to a file that no longer holds them.**
The admin push sender needed the same question answered about a push endpoint an
administrator supplied, and duplicating forty lines of security-critical host
parsing is how two copies of a rule drift apart. `smtpTarget.ts` keeps its own
reason codes, its port handling and this function's behaviour unchanged; what it
now imports is `isIpLiteral`, `isPrivateName`, `isValidHostname`,
`isAllowedHost` and `normalizeHost`. The `smtpTarget.test.ts` suite (34 cases when the extraction was made; recount before quoting, it has grown since)
passes unchanged across the extraction, which is what makes it verified rather
than assumed — and it is the reason a future change to those rules has to be
read as touching **both** callers.

A refusal returns `disabled`, not `error`, on purpose: a bad endpoint is a
configuration state, and an error would have the scheduler retrying a row that
cannot be delivered until somebody edits it.

**The live row passes unchanged** — `mail.spicymeal.com.sa`, port 465,
`secure: true` — and that exact configuration is a test case, because a guard
that refuses the only real endpoint is worse than none.

#### What was deliberately NOT added, and why

The same review asked for a config-level requirement that TLS be on before the
SMTP password is sent. **denomailer already enforces that, and better.** Reading
`denomailer@1.6.0/client/basic/client.ts`: it issues `STARTTLS` whenever the
server advertises it, and then

> `if (!this.config.debug.allowUnsecure && !this.secure) { … throw new Error("Connection is not secure! Don't send authentication over non secure connection!") }`

— before `AUTH` is written. This function never passes `debug`, so the refusal is
active. A config flag here would add nothing **and** would wrongly reject a
STARTTLS-on-587 relay, which is the commonest kind.

What *could* regress is somebody setting `debug.allowUnsecure` to silence that
error, at which point the password crosses the wire in cleartext and nothing else
would notice. `_shared/smtpTarget.test.ts` pins the absence of `allowUnsecure`
and `noStartTLS` in the dispatcher source.

### What the SMTP guard cannot see, and the second caller it now covers (2026-11-11)

**Every host rule is lexical. No name is ever resolved.** The section above used
to say the guard refuses "loopback, private and link-local space", which reads
as if it checked where a name points. It never did. It refuses those spaces
only when they are written as an address. `127.0.0.1.nip.io` and
`10.0.0.5.sslip.io` are well-formed public hostnames that wildcard DNS answers
with 127.0.0.1 and 10.0.0.5, so both pass. The 2026-11-11 assessment resolved
the second one and got 10.0.0.5. `smtpTarget.test.ts` now pins that the guard
admits such a name, so the gap cannot be written out of the documentation again
without a test changing too. Resolving the name inside the guard would not
close it: denomailer resolves it again when it connects, and a name can answer
differently the second time.

**So `SMTP_ALLOWED_HOSTS` is required before alert mail is turned on.** It is
the only rule that a name pointing inward cannot satisfy. Set it to the relay's
name, today `mail.spicymeal.com.sa`, as an Edge Function secret. Secrets are
project-wide, so the test button below reads the same value. The steps are in
`OWNER_ACTIONS.md` §46.

**The guard now requires a mail port, where it used to accept any port.** It
admitted 1-65535, so a relay entry of `attacker-controlled.example:6379`
passed. It now admits 25, 465, 587 and 2525, and refuses anything else as
`smtp_port_not_allowed`. That alone keeps the cloud metadata service out of
reach, even through wildcard DNS, because that service answers on 80. 2525 is
in the set because Supabase's Edge runtime refuses outgoing connections to 25
and 587 (its documented limits), which is also why the live relay uses 465.
Measured read-only on 2026-11-11, by counts only: the one email-provider row is
enabled, its port is a mail port, and its host passes the lexical rules.

**The guard now covers `email-test-config` too.** The console's "send test
email" button connected to the same row with no guard at all, and returned up
to 300 characters of the connection error. denomailer builds that error out of
whatever answers, so the button was also a banner grabber. Against a loopback
listener sending an SSH banner, denomailer throws
`NaN: 2.0-OpenSSH_9.6 internal-host,`, and the old button would have shown it
to the admin as `Send failed — NaN: 2.0-OpenSSH_9.6 internal-host,`. A
refused recipient carried the far server's own words, internal host names
included. The button now refuses a bad endpoint with its reason code before
connecting, and reports a failed send as one of seven codes with a fixed
sentence (`classifySmtpFailure`):

| Code | Meaning |
| --- | --- |
| `smtp_connect_failed` | No connection: refused, timed out, reset, or the name did not resolve. One code on purpose, because refused versus timed out is the open-versus-filtered signal a port scan reads. On port 25 or 587 the sentence adds that Supabase blocks those ports. |
| `smtp_tls_failed` | The TLS handshake failed: the port does not match the TLS/SSL setting, or the certificate does not fit the name. |
| `smtp_not_secure` | The server offered no encryption, so denomailer refused to send the password. |
| `smtp_auth_failed` | Reply 530, 534 or 535. |
| `smtp_rejected` | Any other 4xx or 5xx reply. The three-digit code is kept; the server's text is not. |
| `smtp_not_smtp` | Something answered, but not as an SMTP server. |
| `smtp_send_failed` | Anything else. |

Each mapping was checked against a real denomailer 1.6.0 error from a loopback
listener under Deno 2.9.4, not inferred from its source. `TimedOut` and
`ConnectionReset` are the exceptions: they are Deno's own error classes and were
not reproduced. **What is left, stated rather than claimed away:** the category
still says whether something answered, and so does the time a send takes. The
guard limits where a send can go. The classification only stops the far end's
words coming back.

**The alert path cannot reach the new rule while dispatch is off.** The
handler returns `disabled` before it reads the endpoint, and
`alertDispatchWiring.test.ts` now pins that order. Measured 2026-11-11:
`external_dispatch_enabled` is false.

**Superseded 2026-11-18: the dispatcher was redeployed as v5 (v4 was live
before it, not v1, per `OWNER_ACTIONS.md` §46), after `SMTP_ALLOWED_HOSTS` was
set, so the "check before turning dispatch on" warning below is the 2026-11-11
position, kept for its reasoning. A later deploy is not ruled out; read the live
version before relying on this.**

**The deployed dispatcher may predate its own guard. Check before turning
dispatch on.** The only recorded deploy of `operations-alert-dispatch` was v1, at
2026-09-07 07:18:43 UTC. Its bundle was five files and `smtpTarget.ts` was not
one of them, because the guard merged a week later, on 2026-09-14 (#374). No
later deploy is recorded. If v1 is still what runs, the dispatcher connects to
the stored host with no validation and never reads `SMTP_ALLOWED_HOSTS`. The
repository cannot show which bundle is live; the dashboard can. Either way,
redeploy before turning dispatch on.

### The digest footer — defect recorded 2026-09-13, fix applied 2026-09-13 (migration file dated 2026-09-15)

`operations_digest_build` appended the literal line **"External delivery is
disabled in this version."** to every digest, unconditionally. True only by
accident of the flag being off; the moment dispatch is enabled, every digest
would assert something false — in an artifact that is *stored* and read after
the fact.

`20260915120000_digest_external_delivery_line.sql` replaces it with a line
derived from the live flag, in both languages. **APPLIED 2026-09-13 05:46:10
UTC**, live version `20260913054610`, on the owner's approval naming it by
version (`MIGRATIONS.md` row 89; corrected 2026-11-26 from "Written and
validated, NOT YET APPLIED ... the second outstanding migration alongside the
frozen Moyasar file"). The file carries a later date than the apply because the
version prefix is a label chosen when it was written, not an apply time. The
flag-derived footer is the behaviour described under "Daily digest" above.

**A CORRECTION THAT IS WORTH MORE THAN THE FIX.** The 2026-09-13 revision of
this section said *"the Arabic digest has no equivalent line at all"*. **That
was false.** The Arabic line exists and always has —
`الإرسال الخارجي معطل في هذا الإصدار.` at
`20260723090000_smart_operations_alerts_digest.sql:2054`. The claim came from
querying the live function body for a **guessed** Arabic phrase, getting no
match, and reading that as absence. The search term was never validated
against a case it should have matched.

**A negative search proves nothing until the term is shown to find the
positive case.** This is the same failure as §8's stale-fingerprint lesson in
`CLAUDE.md` wearing different clothes: a number — or here a null result —
quoted as evidence, without being recomputed from the artifact. Both languages
were affected, and the fix covers both.

**No new Arabic copy was drafted.** Both replacement phrasings are lifted from
copy already shipping in the admin console
(`OperationsAlertsPanel.tsx:256-257`), so nothing engineering-drafted enters a
stored artifact.

## Rollback plan

The feature is additive, so rollback is a follow-up migration (never an
edit of an applied one). **In an activated environment the automation must
be stopped FIRST** — otherwise the cron jobs keep firing against dropped
functions, producing recurring pg_cron failures:

> **Corrected 2026-09-13 — this plan named TWO cron jobs and there are now
> THREE.** `operations-alert-dispatch` (`*/5 * * * *`, active) was added by
> `20260903130000` and never added here. Following the plan as written would
> have left it firing every five minutes against a dropped
> `invoke_operations_alert_dispatch()` — precisely the failure mode the
> warning immediately above exists to prevent. Step 1 now includes it, and
> `external_dispatch_enabled` is set `false` first so nothing is claimed
> mid-teardown.

1. unschedule the automation and disable the engine flags (the "Safe
   disable / rollback" block in the runbook above:
   `cron.unschedule('operations-alerts-evaluator')`,
   `cron.unschedule('operations-digest-generator')`,
   **`cron.unschedule('operations-alert-dispatch')`**, then set
   `external_dispatch_enabled = false`, `alert_evaluation_enabled = false`
   and `digest_generation_enabled = false`);
2. drops the six `operations_alert*`/`operations_digest*` tables and the
   alert/digest functions;
3. restores `operations_health_summary()` to its original self-contained
   body from `20260722100000_operations_health_center.sql` and drops
   `operations_health_snapshot_internal()`.

**Corrected 2026-11-26 — steps 2 and 3 no longer work as written.** (a) A fourth
job, `operational-history-prune` (`20261001120000`, `10 1 * * *`), deletes from
`operations_alert_runs`; it must be unscheduled too, or dropping the table makes
it fail every night (a plpgsql body is not dependency-tracked). (b) Step 3's
"original body" would remove every health card added since; a rollback must be
derived from the current snapshot (`OPERATIONS_HEALTH_CENTER_ROLLBACK.md`, which
carries the same correction). (c) The staff-console web-push sender reads the
Vault secret `operations_alert_dispatch_project_url`, so dropping the
dispatcher's Vault secrets also breaks that channel.

Because the wrapper preserves the public contract, the Health Center UI and
tests are unaffected in either direction. The admin tab hides itself
automatically once the probe RPC is gone.

## Testing

`supabase/tests/operations_alerts_digest_test.sql` (runs in the local
PG16 harness alongside the existing suites; single transaction, rolled
back): object/security contract matrix, authorization matrix (7 customer
denials, staff/admin split, wrapper ≡ snapshot output), dblink concurrency
skip, dormant no-op, settings whitelist + **the v2 positive path** (the RPC
must accept enabling external dispatch, then return it to `false`) — corrected
2026-09-13, this said "external-dispatch hard-reject", which the suite stopped
asserting when v2 landed —
baseline no-storm, open/dedup, escalation, downgrade, exactly-once
recovery, reopen generations, reminder cooldowns, incident grouping, safe
evidence & fingerprint charset, optional-system opt-in/mute, Riyadh
digest-boundary math (20:59:59Z vs 21:00:01Z), digest idempotency +
no-incident rendering + preview read-only, outbox dormancy CHECK, engine
read-only sweep over operational tables, and fail-safe error handling.

`supabase/tests/operations_digest_external_delivery_line_test.sql` pins the
flag-derived footer added by `20260915120000`: **two flag states x two
languages**, asserting the exact final line each time, that the retracted
"in this version" sentence is unreachable in either state, and that the footer
is the *last* line of a stored-mode render rather than merely present. It
mutates `external_dispatch_enabled` inside the rolled-back transaction, which
is why it lives here rather than in the migration's own verification block —
that block must not write, because a write would bump
`operations_alert_settings.updated_at` on a migration meant to change nothing.

**Both checks guard against a vacuous pass, and that is not theoretical.** The
first draft of the migration's verification read `->> 'body'`; the real key is
`rendered_body`, so it got NULL — and `NULL <> 'x'` is NULL rather than true,
so every assertion was silently skipped and the block reported success. Both
now read the right key, use `is distinct from`, and fail explicitly if
`rendered_body` comes back NULL. Mutation-tested five ways; all five killed by
the migration's check, four of five by this suite (the fifth mutates the
checker itself, so only the checker can catch it).

Frontend: 35 vitest cases *(as first written; the suites have grown and a fourth,
`OperationsAlertsPanel.states.test.tsx`, was added, so recount before quoting)*
across the capability classifier, the defensive
normalizers, and the panel (inbox, filters, timelines, digest EN/AR + RTL,
settings role split, **the enabled external toggle** (corrected 2026-09-13 —
this said "disabled external toggle"; the test pinning that state was the #332
defect and was revisited when the limitation was lifted), fail-visible errors,
no-action-buttons guarantee).

## Service-caller check — Supabase API-key migration (2026-11-09)

`operations-alert-dispatch`'s service-caller check is now the shared
`isServiceCall` (`supabase/functions/_shared/apiKeys.ts`): the legacy
`Authorization: Bearer <service_role>` or an opaque secret key on `apikey`,
constant-time. The pg_cron driver is unaffected — it authenticates with its own
trigger secret and sends no Supabase key. Steps: `docs/SUPABASE_API_KEYS.md`.

**Step 9 cleanup (2026-11-18, merged only after step 8 held):** the legacy
Bearer form is no longer accepted; only an `sb_secret_…` key on `apikey` is. The
pg_cron path is still unaffected. The bundle changes, so the function needs its
own redeploy (`docs/SUPABASE_API_KEYS.md` §3, step 9).
