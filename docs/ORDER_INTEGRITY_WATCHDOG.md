# Spicy Meal — Order Integrity Watchdog (v1, observe-only)

A server-side, **observe-only** monitoring system that scans operational
order / payment / Lazywait-sync state every two minutes, records deduplicated
**incidents** when an integrity rule fires, and populates a **safe alert
outbox** — without ever dispatching an alert or changing a single operational
row. It is the reconciliation "smoke detector": it watches, it records, it
never acts.

Migration: `supabase/migrations/20260721170000_order_integrity_watchdog.sql`
Tests: `supabase/tests/order_integrity_watchdog_test.sql`
Admin UI: **Admin → Order Integrity** (`src/components/admin/OrderIntegrityPanel.tsx`).
Since 2026-12-15 the panel follows the console's language (audit F-X14-005):
its labels, filters, summary, table headings, severity and status names and
messages come from `ADMIN_LOCALES` (`integ_*`). Rule codes, order numbers and
the evidence a rule recorded are shown as stored. Nothing the panel reads or
writes changed.

---

## 1. Scope — what it MAY and MUST NOT do

**MAY (the only side effects that exist):**
- READ operational state: `orders`, `payment_records`, (`checkout_sessions` was
  listed here; corrected 2026-11-26: the scanner never selects from it, it only
  carries `payment_records.checkout_session_id`),
  `cron.job` (own job only). Since `20261013120000` (written 2026-11-14,
  applied 2026-11-17) also `order_refunds`, and the failed Moyasar
  confirmation rows of `integration_sync_logs` through a partial index that
  holds nothing else.
- WRITE only to its own four isolated tables: `order_integrity_config`,
  `order_integrity_runs`, `order_integrity_incidents`,
  `order_integrity_alert_outbox`.
- Expose service-role / staff-gated health + incident read RPCs and two
  admin-only incident-triage RPCs (acknowledge, suppress).

**MUST NOT (verified by the test suite + review):**
- create or cancel an order; resend an order to Lazywait; retry, initialize,
  confirm or change a payment; issue or retry a refund; change any
  `lazywait_sync_state`; modify payment provider references; modify customer
  data; enable any integration (Push / SMTP / WhatsApp / …); **dispatch any
  notification**; or alter any existing scheduler frequency or business logic.
- The alert outbox is **POPULATED but NEVER SENT** in v1 — no dispatcher
  exists. Turning alerts on is a separate, owner-approved deliverable.

**No PII / secrets** ever land in watchdog tables or RPC output: no customer
names, phones, addresses, emails, payment secrets, raw/full provider
references, raw provider payloads, headers, tokens or credentials. Provider
references appear only as `md5` fingerprints. `order_number` and `branch_id`
are considered safe operational identifiers and are shown.

---

## 2. Definitions (verified against the live schema)

- **"successful / captured payment"** == `public.payment_records.status = 'paid'`
  — the exact marker set atomically by `confirm_order_payment` /
  `finalize_checkout_session`, which also mark the order paid and enforce
  `amount == order total` at capture time. (`payment_records.confirmed_at` was described here as "vestigial — always null".
  Corrected 2026-11-26: the trigger `stamp_payment_record_ts`
  (`20260712120000_tap_payments.sql`, never dropped) sets it to `now()` whenever a
  row reaches `paid` with it null, so for paid rows the scanner's
  `coalesce(confirmed_at, updated_at)` uses `confirmed_at`; the `updated_at`
  fallback is a safety net for rows written before the trigger.)
- **usable POS reference** == `public.lazywait_pos_ref_is_usable(ref)` — the
  canonical JS-`.trim()`-equivalent helper (a whitespace-only marker is NOT a
  usable reference).
- `lazywait_sync_state` (text) values: `pending, syncing, synced, failed,
  blocked, dead_letter, skipped, awaiting_payment, confirmation_required`.
- `payment_status` enum: `pending, paid` (only). `order_type`: `delivery,
  pickup`.

---

## 3. Rules (19 supported)

Rules 14-17 are added by `20261013120000_payment_refund_visibility.sql`
(`MIGRATIONS.md` §65). **Written 2026-11-14, applied 2026-11-17;** until
then Production evaluated 13. Rule 18 is added by
`20261016120000_refund_retry_backoff.sql` (`MIGRATIONS.md` §68), **written
2026-11-17, applied 2026-11-18** (05:55:54 UTC, ledger row 121); until then
Production evaluated 17. Rule 19 is added by `20261210120000_parked_order_exits.sql`
(`MIGRATIONS.md` §87), **written and applied 2026-12-03** (11:16:23 UTC, ledger
row 140); until then Production evaluated 18.

Severity `critical` = a paid customer or a money/POS-consistency problem;
`warning` = an operational backlog worth watching. Each incident is
fingerprinted `RULE_CODE:ENTITY_ID` (one **active** incident per fingerprint).

| # | Rule code | Sev | Fires when |
|---|-----------|-----|------------|
| 1 | `PAID_ORDER_NOT_SYNCED` | critical | paid order of **either** type, not cancelled, `paid_at` > 5 min ago, `lazywait_sync_state ∈ {pending,failed,syncing,blocked}`, and NOT intentionally held (`sync_blocked_reason <> 'delivery_schema_unconfirmed'`). |
| 2 | `PAID_ORDER_AWAITING_PAYMENT` | critical | order is paid but still `lazywait_sync_state='awaiting_payment'` (the paid→pending flip was missed). |
| 3 | `CAPTURED_PAYMENT_WITHOUT_ORDER` | critical | `payment_records.status='paid'` for > 3 min but no corresponding **paid** order (DB-invariant variant — see "Out of scope for v1" below the rules table in §3; §4 explains only R11's cutoff). |
| 4 | `PAYMENT_AMOUNT_MISMATCH` | critical | a paid payment record's `round(amount,2)` differs from its order's `round(total,2)`. |
| 5 | `DUPLICATE_PROVIDER_REFERENCE` | critical | one paid provider reference (`reference_transaction`/`provider_ref`) maps to **> 1 distinct order**. |
| 6 | `MULTIPLE_SUCCESSFUL_CAPTURES` | critical | **> 1** paid `payment_records` row for a single order. |
| 7 | `PAID_ORDER_DEAD_LETTER` | critical | paid order of **either** type, not cancelled, `lazywait_sync_state='dead_letter'`. |
| 8 | `SYNCED_WITHOUT_USABLE_REFERENCE` | critical | `lazywait_sync_state='synced'` but the stored `lazywait_ref` is not usable (missing / whitespace-only). |
| 9 | `REFERENCE_WITH_NON_SYNCED_STATE` | critical | a usable `lazywait_ref` exists but state is not `synced` (and not cancelled). |
| 10 | `OVERDUE_SYNC_RETRY` | warning | `pending`/`failed`, not cancelled, retry is due (`sync_next_attempt_at <= now()` or null) AND overdue by > 10 min. Never fires before the scheduled retry time. |
| 11 | `ABANDONED_AWAITING_PAYMENT` | warning | unpaid `awaiting_payment` order older than 24 h (legacy checkouts excluded by the config cutoff — see §4). |
| 12 | `UNPAID_ORDER_NOT_SYNCED` | critical | **not** paid, not cancelled, older than 15 min, `lazywait_sync_state ∈ {syncing,blocked}`, and not intentionally held (`sync_blocked_reason <> 'delivery_schema_unconfirmed'`). |
| 13 | `UNPAID_ORDER_DEAD_LETTER` | critical | **not** paid, not cancelled, `lazywait_sync_state='dead_letter'`. |
| 14 | `REFUND_FAILED` | critical | the newest `failed` `order_refunds` row of an order (the automatic refund gave up), unless a refund for that order is `pending`, `processing` or `succeeded`, or the order's `refund_state` is `refunded`. One incident per **order**. `safe_details` carries the failure code, attempts, amount and age, and only a yes/no for the error text. |
| 15 | `DUPLICATE_PAYMENT_RECORDED` | critical | a `payment_records` row `failed` with `failure_code='duplicate_payment'`: a second payment for something already paid (`PAYMENTS.md` §10). Nothing refunds it automatically. |
| 16 | `PAYMENT_VERIFICATION_MISMATCH` | critical | a `payment_records` row `failed` with `failure_code='verification_mismatch'`: Moyasar reports it settled, but it matched no attempt, so it confirmed nothing. |
| 17 | `PAYMENT_CONFIRMATION_FAILED` | critical | a Moyasar payment logged in `integration_sync_logs` as `failed` with `error` `finalize_failed` (no order was created) or `confirm_failed` (the order was not marked paid), while no `payment_records` row for that payment id is `paid` or `refunded`, or is a duplicate or mismatch record. One incident per **payment**, fingerprinted by `md5('moyasar:'\|\|payment id)` like R5, so the payment id itself never enters the watchdog's tables. |
| 18 | `REFUND_STUCK` | warning, then critical | an `order_refunds` row still `pending` with `attempt_count >= 1` (the worker tried it and released it), opened (`created_at`) **more than 1 hour** ago: **warning**; **more than 24 hours** ago: **critical**. A refund never tried, or one being processed, raises nothing. One incident per **order**; its severity follows the refund's age, so the same incident turns critical in place (§5). `safe_details` carries the last failure code, attempts, amount, age and seconds until the next try, and only a yes/no for the error text. Owner thresholds, gap PG-01, 2026-11-17. |
| 19 | `POS_CONFIRMATION_REQUIRED` | warning | an order in `confirmation_required` (the POS may or may not have the ticket; a person must check) that has waited **15 minutes**, counted from `first_pos_sync_failure_at` (`created_at` if unset). Cancelled and delivered orders are excluded; no payment filter. `safe_details` carries the order number, type, payment method, status, the stored confirmation reason and minutes waited. Ends when the order leaves the state or is marked handled by hand. Owner decision 2026-12-03 ("Warning after 15 min"), audit F-X16-003. |

> ### ✅ CLOSED by R12/R13 — R1 and R7 could not see a cash order, and every real order is cash *(as measured 2026-08-27; online payment was read live as enabled on 2026-11-24, with 19 online orders paid, so "every real order is cash" is history)*
>
> Removing the `order_type = 'pickup'` filter on 2026-08-27 was necessary and is
> verified live (0 pickup filters in the deployed body). **It was not
> sufficient.** Both rules also require `payment_status = 'paid'` and a non-null
> `paid_at`, and that population is empty:
>
> | Measured 2026-08-27, live | |
> | --- | --- |
> | Orders ever `payment_status='paid'` | **2** — both comped, `total` 0.00, already synced |
> | **Paid DELIVERY orders ever** | **0** |
> | Orders `payment_status='pending'` | **53** |
> | Incidents raised, in 26 313 watchdog runs | **0** |
>
> Every real customer order is `payment_method='cash'`, so it is `pending` and
> `paid_at` is NULL for its whole life. **SM-2026-000057 — the cash delivery
> order that died silently and prompted all of this — would still raise
> nothing**, because R1 and R7 need `paid`, and R10 `OVERDUE_SYNC_RETRY` matches
> only `lazywait_sync_state in ('pending','failed')`, which excludes `blocked`.
>
> Corroborating evidence that this is a real blind spot rather than a
> theoretical one: SM-2026-000027/-000028/-000029 sat at
> `blocked`/`missing_branch_mapping` from 2026-07-23 — *after* the watchdog's
> first run — and raised zero incidents for roughly 18 days, until they were
> cancelled by hand.
>
> **So "0 incidents in 26 313 runs" is not evidence of a clean system.** It is
> equally consistent with critical rules that have no population to match. Do
> not quote that number as a health signal until a rule exists that can fire on
> a cash order.
>
> **This is now closed.** Rules 12 and 13 are exactly that — keyed on sync
> state and age rather than on payment. The callout is kept rather than deleted
> because it is the evidence for why those rules exist, and because "0 incidents
> in 26 313 runs" is still not a health signal on its own. Its figures are from
> 2026-08-27 and are left at that date; the section below re-measures.

### Why 12 and 13 exist, and why they are narrower than they look

**R1 and R7 cannot see a cash order.** Both require `payment_status = 'paid'` and
R1 a non-null `paid_at`. A cash order is `pending` with `paid_at` NULL for its
entire life. Measured 2026-08-31, and **re-measured 2026-09-01 during the apply**:
**63 of 65 orders are `payment_status='pending'`**; the only two `paid` orders are
comped, total 0.00, already synced. So the rules that answer *"the order exists and
the kitchen never got it"* had no population to match.

**That figure was first written as "63 of 65 orders are `payment_method='cash'`",
which attributed the count to the wrong column, and it is worth keeping the
correction visible rather than quietly overwriting it.** The live breakdown is:

| `payment_method` / `payment_status` | orders |
| --- | --- |
| `cash` / `pending` | 59 |
| `cash` / `paid` | **2** — the comped, zero-total orders |
| `online` / `pending` | 3 |
| NULL / `pending` | 1 |
| **total** | **65** |

So `payment_method='cash'` is **61**, not 63, and — the part the wrong column
actually obscured — **cash does not imply `pending`**: both `paid` orders are
themselves cash-method comped orders. That is precisely why R12 and R13 key on
`payment_status is distinct from 'paid'` and never on `payment_method`. Keying on
the method would have matched those two already-synced comped orders and missed
the 3 `online`/`pending` ones. The rules as written are unaffected; only the
sentence describing them was wrong.

That is not theoretical. SM-2026-000057 died silently, and
SM-2026-000027/-000028/-000029 sat `blocked` for roughly 18 days raising nothing
until a human cancelled them by hand.

**The gap is narrower than "cash is uncovered", and the scope follows the gap
rather than the headline.** Reading each rule rather than assuming:

| state, for a cash order | covered by |
| --- | --- |
| `pending`, `failed` | **R10 `OVERDUE_SYNC_RETRY` already** — it carries no payment filter. Warning. |
| `syncing`, `blocked` | nothing — R10 excludes these states, R1 needs `paid` |
| `dead_letter` | nothing — R7 needs `paid` |

So R12 takes `{syncing, blocked}` and R13 takes `dead_letter`, and **no more** —
adding `pending`/`failed` would raise two incidents for every order R10 already
covers. Whether a stuck `pending` cash order deserves *critical* rather than R10's
*warning* is a severity policy question, not a coverage gap, and is left open
rather than changed quietly.

**They cannot double-report with their paid twins**: both gate on
`payment_status is distinct from 'paid'`, so an order matches R1 or R12, never
both. `order_integrity_watchdog_test.sql` asserts that disjointness directly —
including a paid order sitting in `blocked`, which must raise R1 alone — and
asserts the R10/R12 disjointness on an aged `pending` fixture that would raise
both if R12 were ever widened.

**The `delivery_schema_unconfirmed` exclusion is load-bearing, and that is
measured rather than assumed.** Against Production read-only on 2026-08-31: with
the exclusion R12 matches **0** rows; without it, **4** — exactly the four
delivery orders deliberately parked and marked `not_retryable`. Applying this
raises nothing today.

`confirmation_required` is covered by R19 since `20261210120000` (below).

**Orders that need nobody (`20261210120000`, audit item 12).** R1 and R12 also
exclude two more parking reasons, and R7 and R13 the second of them:

- `order_progressed`: the gate found the order already ready, out for delivery
  or delivered, so the branch had it without the POS. Until this file R1/R12
  reported it as critical for ever and nothing in the product could end it.
- `handled_manually`: an administrator pressed **Handled by hand** in the
  Lazywait sync monitor (Settings → Integrations) and wrote what was done. The
  RPC behind it, `admin_mark_pos_handled_manually`, accepts an order that is
  blocked, dead-lettered or awaiting verification, refuses while the customer
  could still resend it (move it to Preparing or later first), writes the note
  to `admin_action_audit` only, and changes nothing the customer sees. The order
  can no longer be requeued. Its incidents resolve after the next two clean
  scans, like any other.

`refund_started` is not exempt: its refund rules carry the follow-up, and an
administrator marks it handled when done.

**R14-R17 have no threshold, on purpose.** Each fires on a definite event the
payment code already records. Whether a person must act, and how soon, is not
decided by the rule. Each incident ends only when the record itself moves on:
another refund for the order that is pending, processing or succeeded (the
index `order_refunds_one_active_uq` allows one such row per order, so in
practice it is the newer one), a later verify that confirms the payment, a row
no longer failed.
Acknowledging is not fixing (§7), so an incident stays counted until then.
**Nothing records a refund made by hand in Moyasar's dashboard** (gap PG-14, an
owner decision), so after one the incident stays open until that is decided.

**How they reach a person.** Like every incident, they count in
`order_integrity_health_summary()`, which turns the Order Integrity card in
Operations Health to failing and raises a critical alert in the console's inbox:
one per rule since `20261212120000` (for example
`order_integrity:rule:refund_failed`, named "Refund failed" / «فشل الاسترداد» in
its notice), where it used to be the shared `order_integrity:incidents`. The payment card
counts its own list of rule codes, and R14-R17 are added to it, so it reads
failing too while the payment row is enabled and configured. Outside the console they reach nobody until external alert email
is turned on (gap PG-10). The same records are listed on Live Orders, in the
admin-only card "Refunds and payments needing attention". R18 reaches a person
the same way: a warning R18 makes the Order Integrity card read degraded, a
critical one failing. The payment card counts critical incidents only, so R18
moves it at the 24-hour tier and not before. The card already lists every
refund R18 can report, under "Refunds still being retried".

**R18 `REFUND_STUCK`, a refund still being retried (written 2026-11-17, live
since `20261016120000` was applied on 2026-11-18).** A refund that gave up is R14; R18
covers the one that has not given up yet. The thresholds are the owner's (gap
PG-01, 2026-11-17): a warning once a refund tried at least once is still
`pending` more than 1 hour after it was opened, a critical once more than 24
hours. Age is measured from `order_refunds.created_at`, not from the last try,
because the question is how long the customer has waited.

The same file caps a refund at 10 attempts with a back-off (5 minutes doubling
to 6 hours; `PAYMENTS.md` §6). The waits add up to about 22 h 35 min, about
23 h 20 min on the 5-minute schedule, so a refund normally reaches `failed`
(and R14) before R18's critical tier. **A critical R18 therefore mostly means
the refund job is not running often enough**, not that Moyasar is slow. When the
cap writes `failed`, R18 stops detecting the refund, its incident resolves after
two clean scans, and R14 opens.

**What R18 does not see:** a refund never tried (`attempt_count = 0`). A refund
waits in that state when the `payment-refund-worker` cron job is off, which it was
when read on 2026-11-17 (switched on 2026-11-19, read active 2026-11-24, so with the job on a refund is tried within about five minutes and this blind spot is narrow). The owner chose "at least one attempt"; a never-tried
refund is listed nowhere but the database until the job runs once.

**R18 is the one rule whose severity changes.** Every other rule has one
severity per rule code. Before `20261016120000` the incident update (§5 step 2)
never touched `severity`, so an incident opened at warning would have stayed a
warning; it now copies the detection's severity, which is a no-op for R1-R17.

It was written as an unnumbered proposal before 2026-11-17. It was once called
"R12" while only 11 rules existed; R12 is `UNPAID_ORDER_NOT_SYNCED`, which is
why the proposal stayed unnumbered until it was built.

The ordinals in the table above are positions in that table — the `rule_code` is the identifier that matters, and it is what
`order_integrity_config.rule_enabled` and the admin filter key on.

**Out of scope for v1 — provider-side capture reconciliation:** R3 detects the
*database* invariant (a captured payment row with no paid order). Detecting "the
provider captured money but nothing was ever recorded in our DB" requires a
provider-API reconciliation job, which is a separate future deliverable.

**`confirmation_required` is R19 since `20261210120000`.** It was deliberately not a
rule until then: it is the *designed* human-verification state for ambiguous POS
create outcomes, with its own surface (`list_pos_confirmation_required()` and the
admin **Orders Requiring Verification** card). The audit (F-X16-003) found that
nobody is paged about that card, so an order could wait there indefinitely; the
owner chose a warning at 15 minutes on 2026-12-03. The card stays the place to
work the order; R19 only says it is waiting.

---

## 4. Configuration (`order_integrity_config`) — no hard-coded IDs

All tunables live in this table as auditable data (`updated_by` / `updated_at`);
**no Production order IDs are hard-coded in the scanner logic.**

- `rule_enabled` — per-rule on/off map (all 19 supported rules default `true`;
  a rule code missing from the map counts as enabled, which is how R12-R19
  start enabled without a config row; corrected 2026-11-26 from "R14-R18": the seed
  holds 11 rule keys and R12 and R13 are absent from it too).
  Setting a rule to `false` freezes it: its active incidents stop being updated
  **and stop being resolved** (they neither advance clean-counts nor close).
- `abandoned_awaiting_payment_since` — seeded to `now()` at apply time, so all
  pre-existing legacy abandoned checkouts are excluded from R11 by construction
  (no IDs, one-shot, auditable). R11 only alerts on rows created on/after it.
- `excluded_order_ids` — time-bounded per-order exclusions for documented,
  authorized test orders. Shape:
  `[{"order_id":"<uuid>","until":"<ts>","reason":"<text>"}]`; honoured only
  while `until > now()`. Since `20261210120000` the health summary's stranded
  count honours it too (before, an excluded order still turned the card red).

---

## 5. Incident lifecycle & alerting

1. **Detect** → each scan builds the current set of firing fingerprints.
2. **Update** re-detected active incidents (occurrence + consecutive-detection
   counts up, clean-count reset; an expired suppression reverts to `open`). Since
   `20261016120000` the incident also takes the detection's severity, so R18
   turns critical in place; for every other rule the severity is fixed by the
   rule code and this changes nothing.
3. **Open** a new incident for any detection without an active incident.
4. **Clean / resolve** active incidents NOT detected this run (enabled rules
   only): a resolve happens **only after two consecutive clean scans** (a single
   clean scan never closes an incident — avoids flapping).
5. **Alerts → outbox (never sent):**
   - `opened` — once per incident lifetime, for non-suppressed active incidents:
     `critical` after **≥ 2 consecutive detections**; `warning` after the
     incident has persisted **≥ 15 minutes**.
   - `escalated` — since `20261016120000`, once per incident, when an incident
     whose `opened` alert was written at warning has turned critical (R18 only).
   - `recovery` — when an incident that had previously produced an `opened`/
     `escalated` alert resolves this run.

A resolved fingerprint that fires again opens a **new** incident, preserving the
full history of the prior one. *(Retention, added 2026-11-26: `order_integrity_runs`
is pruned to 30 days by `operational-history-prune`, `20261001120000`; incidents
are not pruned.)* Triage: **acknowledge** (open → acknowledged,
admin-only) or **suppress** (time-bounded, reason required, admin-only).
Suppressed incidents keep being detected (occurrence still counts) but are not
alert-eligible until the suppression expires.

---

## 6. Execution, overlap & fail-closed behaviour

- Scheduled via `pg_cron` job **`order-integrity-watchdog`**, `*/2 * * * *`
  (chosen to avoid collision with the existing `account-deletion-processor`
  and `lazywait-sync` every-minute jobs).
- **Overlap-safe:** a transaction-scoped advisory lock
  (`pg_try_advisory_xact_lock(748291035)`). If a run cannot take the lock it
  records a benign `failed / overlap_skipped` run and returns — no double scan.
- **Durable & fail-closed:** a `running` row is written to
  `order_integrity_runs` **before any validation**; the rule evaluation runs in
  an inner savepoint block; on **any** error the run is marked `failed` with a
  **SQLSTATE-only** safe code and the inner changes roll back — so a failed scan
  **never resolves an incident** and is always visible, never a silent success.
- **Required config validated fail-closed.** Before scanning, all three seeded
  keys are strictly checked: `rule_enabled` must be a JSON object,
  `abandoned_awaiting_payment_since` a non-null valid timestamp, and
  `excluded_order_ids` a JSON array (each key is a PRIMARY KEY, so exactly one
  row can exist). Any missing, null or malformed required key raises into the
  handler → a durable `failed` run tagged `watchdog configuration invalid`
  (→ `configuration_error` health), with **no** incident resolution and **no**
  silent fallback to scanning without the cutoff/exclusions.
- The scanner is `SECURITY DEFINER`, `search_path=public`, **service-role
  execute only** (revoked from `anon`/`authenticated`).

---

## 7. Health summary & admin surface

`order_integrity_health_summary()` (service-role) returns a safe object: 14 keys in
its first version, 18 since `20260810113000` added the four stranded-order keys
below (corrected 2026-11-26 from "a 15-key safe object").
`overall_state` cascade (first match wins; watchdog runs every 2 min):

- `configuration_error` — the latest **decisive** run failed for a non-benign
  reason. A *decisive* run is a `success` or a `failed` run whose
  `safe_error_code <> 'overlap_skipped'`; `running` and `overlap_skipped` runs
  are **ignored** for state selection, so a benign newer run can never mask a
  real config failure. A later successful decisive run clears it.
- `failing` — cron missing/inactive; OR no successful run in 6 min (or none
  ever); OR ≥ 1 **unresolved** critical incident; OR any stranded order (below),
  which needs no incident row.
- `degraded` — ≥ 1 **unresolved** warning incident; OR the latest successful run
  is older than 4 min.
- `healthy` — cron active, a success within 4 min, zero unresolved critical and
  zero unresolved warning incidents, and zero stranded orders.

**Stranded orders are a `failing` cause with no incident row.** Since
`20260810113000`, any non-cancelled blocked or dead-letter Lazywait order (other
than the deliberate `delivery_schema_unconfirmed` gate; since `20261210120000`
also `order_progressed`, `handled_manually` and any order in
`excluded_order_ids`) makes `overall_state`
`failing` on its own, so the card can be red over `Open Critical 0`. The summary
therefore returns `stranded_order_count`, `stranded_dead_letter_count`,
`stranded_missing_mapping_count` and `oldest_stranded_order_at`, and the Overall
State tile prints them as a line (`stranded orders N (dead-letter D, missing
mapping M) · oldest Xh`, danger-toned when N > 0). A payload without the field,
from a database older than that migration, prints no line rather than a zero.

**Unresolved-active counting (Acknowledge ≠ Fixed).** `open_critical_count` /
`open_warning_count` count every **non-resolved** incident of that severity —
`open` + `acknowledged` + `suppressed`. Acknowledging means "seen", and suppress
controls only alert noise; **neither removes an unresolved integrity defect from
health** (a critical stays `failing`, a warning stays `degraded`). Only
`status='resolved'` drops an incident from the active counts and from
`oldest_open_critical_at`. `acknowledged_count` / `suppressed_count` remain
separate informational fields.

Staff-gated RPCs power the admin panel: `order_integrity_admin_summary` (health),
`order_integrity_list_incidents` (safe list + `order_number`),
`order_integrity_incident_timeline` (one incident's safe audit history + its
alert rows). Admin-only triage RPCs: `order_integrity_acknowledge_incident`,
`order_integrity_suppress_incident`. The **Order Integrity** admin tab renders
these with **no** Retry / Refund / Resend / Mark-Paid / Auto-Fix action — read +
acknowledge + suppress only.

**Capability-gated tab (safe before Production migration).** The web app can be
deployed before the migration is applied. The dashboard probes
`order_integrity_admin_summary` on mount and shows the tab only when the RPCs
exist; a **confirmed** missing function (PostgREST `PGRST202`) is the *only*
signal that hides it (`src/lib/orderIntegrityCapability.ts`). Network / auth /
transient errors are treated as `unknown` and keep the tab visible so the error
surfaces in the panel rather than being mistaken for "migration absent". There is
no permanent hard-coded flag — once the migration is applied, the next refresh
reveals the tab automatically, and `OrderIntegrityPanel` is never mounted while
the capability is absent.

**Admin-only triage controls in the UI.** Accountants may read the panel (the
read RPCs are `is_staff()` gated) but the Acknowledge/Suppress controls render
**only for `role = 'admin'`** (`src/lib/orderIntegrityTriage.ts`), so the UI never
offers an action that would return 42501 — defense-in-depth in front of the
unchanged admin-only RPC authorization.

**Note-field redaction:** the two admin-entered free-text fields (`ack_note` inside
`safe_details`, and `suppression_reason`) are triage metadata an admin could
inadvertently type PII into. Both are written only by `is_admin()` callers and are
**redacted for non-admin staff** (e.g. accountants) in the list/timeline
projections, so they never cross a privilege tier. All automatically-derived
`safe_details` fields remain visible to all staff.

---

## 8. Phase A baseline (read-only, no PII — at build time)

Production inspection used to size the rules and seed the legacy cutoff (counts
only, no customer data read):

- Orders: 17 total, all `pickup`; sync states `synced`=13,
  `awaiting_payment`=3, `skipped`=1; **0 paid**.
- `payment_records`: 9 (6 `failed`, 3 `initiated`, 0 `paid`).
- Rule baselines all **0** except `ABANDONED_AWAITING_PAYMENT` = 3 legacy
  abandoned checkouts (> 24 h old), which the `abandoned_awaiting_payment_since`
  cutoff excludes by construction on day one.

So on first activation the watchdog is expected to report **healthy** with zero
incidents.

---

## 9. Enable / disable / rollback (all non-destructive)

```sql
-- Pause scanning (keeps all history). Corrected 2026-11-26: pausing makes the
-- health state `failing` (a missing/inactive cron is a `failing` cause, §7),
-- which raises the critical `order_integrity:health` alert and reddens the
-- (corrected 2026-12-06: this said `order_integrity:incidents`, which carries
-- open incidents, not a stopped scan)
-- platform rollup. It does not touch orders or customers.
select cron.unschedule('order-integrity-watchdog');

-- Freeze a single rule (its active incidents stop updating/resolving):
update public.order_integrity_config
   set value = jsonb_set(value, '{OVERDUE_SYNC_RETRY}', 'false')
 where key = 'rule_enabled';

-- Full removal: unschedule (above), then drop the functions and the four
-- tables (see the migration header for the exact DROP list). Dropping the
-- watchdog cannot affect orders, payments, POS sync, or any business logic —
-- the objects are self-contained.
-- Corrected 2026-11-26: "self-contained" holds for orders only. Other objects
-- now read them: `operations_health_snapshot_internal` reads
-- `order_integrity_health_summary()` and `order_integrity_incidents` (the order
-- integrity and payment cards go `unavailable` if they are dropped), and the
-- nightly `operational-history-prune` deletes from `order_integrity_runs`, so
-- dropping the table leaves that job failing. List and handle them first.
```

The migration is **additive and idempotent** (create-or-replace, `IF NOT
EXISTS`, `ON CONFLICT DO NOTHING` seeds, and a cron guard that only rejects a
*foreign* job of the same name). It edits no existing object.

---

## 10. Change control

*(Corrected 2026-11-26: this opened "Repository-only until an owner-approved
application". The migration and its later redefinitions are applied — ledger row
43 (`20260721170000`, which creates `order_integrity_watchdog`) and rows 72, 76,
119, 121 and 140 (the files that redefine it), in `docs/MIGRATIONS.md`; row
numbers corrected 2026-12-10, this said "rows 119 and 121, and `20261013120000`";
the rule below still governs any change.)* Apply **only** through the
`apply_migration` workflow in `docs/MIGRATIONS.md`; never `supabase db push` or
`migration repair`. Enabling alert dispatch, adding provider-side capture
reconciliation, or any automatic remediation are **separate** future
deliverables that each need their own explicit owner approval.
