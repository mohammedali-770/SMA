# Owner Actions — Current Decision Register

> **First written 2026-08-24; amended in place since, each section carrying its own date (latest edits 2026-11-26).** This file lists work that cannot be completed safely from repository source alone because it needs an owner decision, a live-dashboard check, business/legal input, spending approval, or an explicitly approved production action.

Historical solved items remain available in Git/PR history; they are not repeated here as if they were still open. *(Corrected 2026-11-26: many finished sections are in fact kept here as the apply and deploy record, marked DONE, CLOSED or superseded; read a section's own status line, and treat an undated present-tense statement in a finished section as the state on that section's date.)*

## How to read this file

- **SOURCE CONFIRMED** — the repository itself establishes the current state.
- **LIVE VERIFY** — source cannot prove the current dashboard/production setting; check it before relying on it.
- **OWNER DECISION** — engineering cannot choose the business/policy answer.
- **RELEASE GATE** — must be completed before a specific release/submission, but does not necessarily block ordinary source work.

## 1. Native Build 5 physical-device validation

**Status:** RELEASE GATE — deferred, not cancelled.

PR #200 merged the audited next-build source into `claude/project-build-ie4b56` after source-level gates including TypeScript, unit tests, design-system checks, Expo checks, web export/build and Vercel validation.

What remains is the native/device proof:

- create the next approved preview/production EAS build as appropriate;
- install it on a physical device;
- validate cold launch, authentication, order-type gate, catalog/menu, cart, profile, maps/location, order history/receipt and the native-only configuration paths;
- perform any approved end-to-end order test under the release checklist;
- record the build ID/version and result.

**Starting an EAS/store build requires explicit owner approval.**

Source references: `README_MOBILE.md`, `docs/RELEASE_CHECKLIST.md`, `docs/BRANCH_FEATURE_RETENTION_AUDIT.md`.

## 2. Final payment-provider decision — DECIDED 2026-11-11: Moyasar

**Status:** DECIDED. The go-live steps that follow from it are §47.

> **Decided 2026-11-11, in conversation.** The owner: *"our payment is confirmed
> it will be through moyasar / make the required edits and remove unnecessary
> pices of code for other payment gateway and keep moyasar"*. Answers the same
> day: test and live keys exist; mada, Visa / Mastercard and Apple Pay are
> enabled (no STC Pay); refunds automatic via Moyasar; sandbox first, then live;
> a static-IP proxy service for Moyasar's Allowed IPs. The branch
> `feat/moyasar-only-20261111` removes the Tap and Geidea code and makes every
> payment path Moyasar-only (CLAUDE.md §6). **Nothing live follows from that.**
> Every apply, deploy, key, dashboard change and switch is a separate §5
> approval, listed in order in §47.
>
> The text below is the decision register as it stood until 2026-11-11, kept as
> history. Do not act on it.

**History — status until 2026-11-11:** OWNER DECISION — blocking all new payment/refund work.

The final payment gateway has not been selected. Existing Tap/payment/refund source remains provisional and frozen; older Geidea scaffold code also remains in the server tree.

Until the decision is made:

- do not build new payment/refund behavior;
- do not change provider configuration;
- do not deploy/test payment/refund functions as ordinary development work;
- keep automated refund processing disabled;
- do not treat Tap or Geidea as the final architecture in documentation.

When a provider is selected, reopen the area through a separate reviewed plan that addresses provider verification, idempotency/reconciliation, ambiguous refund outcomes and migration/deployment order.

Authoritative decision until 2026-11-11: `docs/PAYMENT_POSTPONEMENT.md`.

## 3. Backup / PITR / restore capability

**Status:** OWNER DECISION, partly done. **Updated 2026-12-15: the organisation is
on Supabase Pro** (owner, 2026-12-15: "I have upgrade supabase"; plan read live as
`pro` the same day, about 05:21 UTC; the upgrade date itself was not read). Pro
includes daily backups, but **no backup has been confirmed yet**: whether the first
one exists, its retention, PITR, the spend cap and the compute size were not read.
Remaining owner checks, detail in `docs/BACKUP_RECOVERY.md` §2a:

- ☐ confirm the first daily backup appears under **Database → Backups**, and record
  its time and retention in `docs/BACKUP_RECOVERY.md` §1;
- ☐ decide on PITR (a separate paid add-on; the upgrade does not enable it);
- ☐ review the spend cap;
- ☐ now possible on Pro: decide whether to enable leaked-password protection
  (`docs/SECURITY_REVIEW.md`).

Steps 1, 2, 4 and 5 below still stand. Step 3's upgrade is done; an off-platform dump
is now optional, as the only copy outside Supabase. The rest of this section is the
2026-11-11 reading, true until 2026-12-15.

*History:* read live 2026-11-11: **there was no backup.**

The organisation was on the Supabase **Free** plan (`get_organization`,
2026-11-11). Supabase takes no automatic backup of a Free project: daily backups
are for Pro, Team and Enterprise, and PITR is an add-on on top of a paid plan. No
off-platform dump is known, and nothing in the repository makes one. Losing the
database then would have lost everything since the project was created on
2026-07-08. No restore has ever been rehearsed. Facts and sources: `docs/BACKUP_RECOVERY.md`
§1-3.

Required owner actions, in this order:

1. **Say whether any dump already exists**: where it is, when it was made, and how.
   If one does, record it in `docs/BACKUP_RECOVERY.md` §1.
2. **Decide the RPO and RTO targets** (`docs/BACKUP_RECOVERY.md` §2). The honest
   values today are "everything since 2026-07-08" and "undefined".
3. **Choose the capability that meets them, and set it up.** *(Upgrade DONE
   2026-12-15, owner; backup confirmation pending, above.)* Either upgrade the
   organisation to Pro (daily backups, 7 kept; PITR as a further add-on; it also
   lifts the 500 MB cap), or schedule off-platform logical dumps with
   `supabase db dump`, stored encrypted because they hold customer personal data and
   provider credentials. The first is a spending decision; the second needs a
   Production database credential.
4. **Name who can start a restore, and who stands in for them.**
5. **Run the drill** against a disposable project (`docs/BACKUP_RECOVERY.md` §6)
   and record the measured result in §7.

*Since 2026-12-15 the Free plan's 500 MB read-only cap no longer applies (Pro;
database 111 MB that day). The paragraph below is history; the prune job it
describes stays, for performance (`docs/BACKUP_RECOVERY.md` §3).*

A nearer outage needs no data loss at all. At 500 MB a Free project goes
read-only and no order can be placed; the database was 207 MB on 2026-11-11 and
growing about 1.7 MB a day. The run-history prune from PR #435 stops that growth. It
was merged on 2026-11-11 (`8df5408`) and applied the same day, and its first nightly
run is 01:10 UTC on 2026-11-12 (`docs/BACKUP_RECOVERY.md` §3). Shrinking the file
afterwards with a one-off `VACUUM FULL` is optional and a separate decision
(`docs/MIGRATIONS.md` §53).

Do not call backup/recovery "ready" until `docs/BACKUP_RECOVERY.md` §7 holds a
drill with a measured RPO and RTO.

## 4. Payment-refund worker safety after any environment rebuild

**Status:** LIVE VERIFY when environments are rebuilt/restored.

The source migration chain contains the historical refund scheduler, while the product decision requires automated refund processing to remain disabled.

After any production restore/rebuild/migration replay, verify the live cron state before allowing traffic:

```sql
select jobname, active
from cron.job
where jobname = 'payment-refund-worker';
```

Expected: `active = false` until the owner re-enables it as step 47.16, after the
Moyasar-only migration and payment deploy (§47). **Changed 2026-11-11:** this used
to say "while the payment freeze is active"; the freeze is lifted for repository
work only, and the job still stays off until that step. After 47.16 the expected
value is `true`, and a restore that brings it back as `true` before the payment
row and functions match must be switched off again.

A restore/runbook must never assume the manual disabled state is reproduced automatically.

## 5. GitHub merge-quality enforcement

**Status:** LIVE VERIFY / SETTINGS.

Source defines the CI checks, but source alone cannot prove which repository rules are currently required in GitHub Settings.

Before relying on server-side enforcement, verify the default-branch ruleset requires the intended check-run contexts:

- `design-system`
- `Production build (Vite + Expo web export)`
- `Edge Function typecheck (Deno)`
- `Dependency audit (high+)`
- `SQL suites gate`
- `Documentation (generated + ownership)`

Do **not** require `Migration chain + SQL suites`; that heavy job is path-gated and does not report on every PR.

Also verify review-thread resolution / pull-request / linear-history rules remain enabled as intended.

If GitHub settings differ from this list, update `CLAUDE.md` and `docs/RELEASE_CHECKLIST.md` in the same change so source documentation does not claim a control that is absent.

### Required status checks are enforced — evidence, 2026-08-24

Server-side required status checks **are** configured and enforced on `claude/project-build-ie4b56`. On 2026-08-24 at ~12:09 UTC, merging PR #243 through the GitHub API was refused by the server:

```
PUT /repos/mohammedali-770/sma/pulls/243/merge -> 405
Repository rule violations found

5 of 5 required status checks are expected.
```

The branch was behind its base, so none of the required contexts had reported for the head being merged. Re-running CI via `update_pull_request_branch` cleared the refusal and the merge proceeded. Earlier the same day PRs #249, #250 and #241 merged normally with green checks.

This supersedes the 2026-08-07 record — repeated in [`CLAUDE.md`](../CLAUDE.md) §12 — that required CI status checks were **not** proven or enforced. A required context that has not reported blocks the merge; that is precisely what refused #243.

**READ LIVE 2026-08-25 — the inference below was correct, and the five are now recorded.**
This section previously said the configured contexts "cannot be read from here"
and asked the owner to go and read them. Both are superseded: they **were** read,
by an agent session, from `GET /repos/mohammedali-770/SMA/rulesets`. That
endpoint returns 200 for this integration; only `…/branches/{branch}/protection`
is refused with *"Resource not accessible by integration"*. A future session
should use the rulesets endpoint rather than repeat "this cannot be read".

**One ruleset: "Protect default branch"** — `enforcement: active`,
`bypass_actors: null` (nobody bypasses, owner included), condition
`ref_name.include = ["~DEFAULT_BRANCH"]` with an empty exclude, so it governs the
default branch and nothing else.

The five required contexts are:

| context | required |
| --- | --- |
| `design-system` | ✅ |
| `Production build (Vite + Expo web export)` | ✅ |
| `Edge Function typecheck (Deno)` | ✅ |
| `Dependency audit (high+)` | ✅ |
| `SQL suites gate` | ✅ |
| `Documentation (generated + ownership)` | ❌ **not required** |

**The inference is confirmed, not merely likely.** The missing context is
`Documentation (generated + ownership)`, exactly as suspected. The documentation
gate that enforces `docs/ownership.json` — the mechanism behind
[`CLAUDE.md`](../CLAUDE.md) §14 — runs and reports but does **not** block a
merge. Adding it remains the outstanding owner action, and it lives in **§14 of
this file**; it is deliberately not duplicated here.

`Change-control guard` is also not required, consistent with
[`CLAUDE.md`](../CLAUDE.md) §11, which already declines to claim it is.

**`strict_required_status_checks_policy` is `true`** — a branch must be up to
date with its base before merging. This is the second half of the #243 refusal
explained above, and it recurs: on 2026-08-25 PR #261 was refused with *"5 of 5
required status checks are expected"* immediately after #260 landed, with all
seven of its checks green. The fix is a branch update, not a re-run. It is the
rule working, not a broken gate.

**The ruleset does not protect feature branches.** Its condition matches the
default branch only, so `claude/**` refs carry no deletion or force-push
protection. A 403 when an agent session deletes one is a token-permission limit
on the integration, not a server-side rule.

Everything the 2026-08-07 evidence claimed is confirmed still live:
`pull_request`, `required_linear_history`, `deletion`, `non_fast_forward`, and
`required_review_thread_resolution: true` — the last is what refuses a merge
while a review thread is open. `required_approving_review_count` is **0**: the
pull-request workflow is required, an approving review is not.

## 6. Production deployment gating

**Status:** LIVE VERIFY / SETTINGS.

The repository contains a controlled deploy path, but whether Vercel auto-deploy is still enabled and whether the gated deploy variables/secrets are configured is a dashboard fact.

If the goal is "only deploy after all CI gates succeed":

1. verify the current Vercel Git/Production deployment behavior;
2. verify the repository's gated-deploy workflow and required check names against the current workflow files;
3. only then change Vercel auto-deploy / deploy-gate variables in the documented order;
4. trial the gated path before depending on it for production.

Any Vercel production-setting change requires explicit owner approval.

## 7. External outage monitoring and incident contacts

**Status:** OWNER DECISION / LIVE VERIFY.

Internal Operations Health runs inside the same system it observes; it is not an independent outage detector.

Decide and document:

- independent external monitoring provider;
- Supabase data-path probe;
- Vercel/site liveness/staleness probe;
- primary and secondary incident contacts;
- notification channel for critical incidents;
- what responders are allowed to do if the owner is unreachable.

Record the final answer in `docs/INCIDENT_RESPONSE.md` and keep contact information operationally usable without committing private secrets unnecessarily.

## 8. Discounts and campaigns product policy

**Status:** OWNER DECISION.

The discount/campaign foundation exists, but checkout/order behavior must not be wired from assumptions.

Resolve the business questions in `docs/DISCOUNTS_CAMPAIGNS.md` before activating campaign effects on order totals, including eligibility/stacking/priorities and operational ownership.

## 9. Store-submission readiness re-check

**Status:** RELEASE GATE — re-verify before App Store / Play submission.

Earlier readiness audits identified legal/reviewer/store-metadata gaps. Those observations were point-in-time findings and must not be copied forward as current without checking the live app/site and store consoles.

Before submission verify, at minimum:

- public privacy-policy URL;
- Terms / refund / delete-account/support pages match shipped behavior;
- in-app account deletion and public policy do not contradict each other;
- reviewer login/test path is usable without exposing production credentials;
- app metadata, screenshots and support contact are current;
- iOS/Android identifiers, versions and signing credentials are correct;
- native build has completed the physical-device gate.

The nine in-app legal documents are no longer placeholder text — see §13.

**The public privacy-policy URL is no longer what remains.** It is live and
verified — `https://app.spicymeal.com.sa/privacy`, serving its text to a client
that runs no JavaScript, measured on the deployed page (`GO_LIVE_READINESS.md`
B7 ✅). What remains is a **counsel review of the published wording**. **§34's
map-sub-processor correction is done** — published as v2.3 and verified on the
no-JavaScript page on 2026-09-16 — and the one factual error left in live text is
§39, the privacy policy's own effective-date line.

**This list predates the Play submission and is written for both stores.** For
Android specifically, `PLAY_STORE_SUBMISSION.md` carries the answers and §38 the
open steps; in particular "app metadata, screenshots and support contact are
current" is now measurable rather than aspirational — the screenshots are
committed and CI-checked, and the feature graphic, descriptions, category and app
name are not yet entered.

## 10. Push notifications

**Status:** **LIVE 2026-08-17.** Delivery to real customer devices is confirmed working end-to-end. No outstanding setup action.

Completed:

- iOS APNs key registered in EAS, configured **Sandbox & Production**, team-scoped (`PVR7L55YFX`);
- Android FCM V1 service-account key uploaded to EAS for application identifier `sa.com.spicymeal.app`;
- `apps/mobile/google-services.json` committed (Firebase project `spicy-meal`; no private credential, but the file does hold a Google API key, a client key designed to ship in the app. Corrected 2026-11-26: this said "contains no secret". Whether that key is restricted to the app's package and the Firebase APIs in Google Cloud is NOT established by anything in the repository; see §66);
- `PUSH_CLIENT_ENABLED = true` and the `expo-notifications` plugin in `apps/mobile/app.json`;
- iOS production build shipped to TestFlight;
- **master flag enabled** by the owner in Admin → Integrations → Push Notifications (provider resolves to `expo`);
- delivery verified: broadcasts sent on 2026-08-17 reached their targeted device with zero failures.

**What is now automatic.** Order-status transitions push to real customers with no further action — `order_updates_enabled` defaults **TRUE** at registration. Treat any change to status copy, dispatch behaviour or targeting as a change to live customer messaging.

**Ongoing owner-gated actions (§5):**

- **sending a promotional broadcast** — immediate and **cannot be recalled**; check the live opt-in count in the confirm line before clicking;
- **turning the master flag off** — the way to stop all sending, including order updates;
- **changing who a broadcast reaches.** As of the 2026-11-18 opt-in decision `promos_enabled` defaults **FALSE** at registration in the client (see the 2026-11-18 subsection below), so once that build ships the broadcast audience is the devices that kept offers on from the opt-out period plus customers who switch offers on themselves. Until then every installed binary still registers with offers on, as it has since 2026-08-20. Widening targeting beyond that — segments, topics, reaching devices that opted out — is still a consent decision (PDPL; Apple and Google both police unsolicited marketing push) and still needs a separate owner decision, not a code change made in passing.

### Expo send timeout — written 2026-11-11, live only after a `push-dispatch` deploy

**Status:** SOURCE CONFIRMED; not live until `push-dispatch` is redeployed. *(Superseded 2026-11-26, F-DOW-01-012: §51 records `push-dispatch` v9 deployed 2026-11-13 from merged source and §57 records v10 on 2026-11-18 from a source that contains this timeout, so it is live from the first of those deploys; `CLAUDE.md` records v15 since. The behaviour description below stands.)*

The request to Expo had no timeout. If Expo accepted the connection and then
stalled, `push-dispatch` waited until the platform stopped it (150 s request
idle timeout, 150/400 s worker wall clock), and a `pos_sync` event it had
claimed stayed 'processing' for good: those rows are never reclaimed, and the
push health card counts only failures, so it would not have shown. Measured
2026-11-11 against the real handler, with exp.host routed to a local socket that
never answers: still pending at 20 s, never finalized. Production held no such
row when read the same day (0 `pos_sync` or `order_status` rows 'processing' or
'failed', 10:37 UTC), so the gap was latent.

The request now carries `AbortSignal.timeout(EXPO_SEND_TIMEOUT_MS)`, 10 s, the
value `admin-push-dispatch` uses. **A send slower than 10 s is recorded as
failed instead of waited on.** `pos_sync` finalizes as terminal 'failed' and is
never resent. `order_status` records 'failed', which a later call for the same
transition may reclaim within the 5-attempt budget. `test` and `broadcast` count
the chunk as failed. On the stub, the hang now settles at about 10 s
(10,004–10,008 ms) and an immediate answer still records 'sent'. Copy, audience
and targeting are unchanged; `_shared/pushDispatchTimeoutWiring.test.ts` pins the
timeout and what it turns into.

- **'failed' now means "not confirmed", not "not delivered".** Expo may have
  accepted a request that timed out. For `order_status`, a later reclaim could
  then send the same status twice. The 10-minute lease reclaim already accepts
  that ambiguity; a timeout reaches it in 10 s instead.
- **`lazywait-sync`'s drain still gives up on each call at 8 s**, before this
  limit, so `push-dispatch` finalizes after its caller has let go. That relies on
  a function running on after its caller disconnects. It was observed once in
  production (SM-2026-000064, `docs/ORDER_CONFIRMATION_FLOW.md`), and Supabase
  does not document it.
- **The deploy is a §5 action with its own approval.** Keep `verify_jwt = false`,
  as `supabase/config.toml` sets it. The live version was not read for this
  change. The bundle is the whole current source, so it also ships the #419 key
  handling (§42). If `lazywait-sync` is deployed in the same session, deploy
  `push-dispatch` first: §42 puts receivers before senders.

### Marketing consent — now opt-IN (owner decision, 2026-11-18)

**Status:** SOURCE CONFIRMED in the pull request that made it; **reaches
customers only in the next EAS build.** This is the current rule.

The owner decided on 2026-11-18 to switch marketing push from opt-out to opt-in,
"if nothing breaks", on the PDPL reading in §44 item 6 (prior, separate consent
for marketing). `DEFAULT_DEVICE_PREFS` now sets `promosEnabled: false`, with
`orderUpdatesEnabled` still `true`: granting the OS permission turns on order
updates only, and offers start only when the customer switches **Offers &
promotions** on in Profile › Notifications. That is the one-line change the
2026-08-20 subsection below named as its revert, and §44's option between (a)
and (b): opt-in through the existing toggle, with no new consent-screen choice
and no consent ledger.

- **Copy changed with it.** The consent screen's prompt says notifications are
  for order updates and that offers stay off unless turned on in Profile; the
  Profile subtitle reads "Occasional deals. Off unless you turn them on." The
  Arabic for both is engineering-drafted and joins the native read in §35.
- **The one-time notice was kept, unchanged in its rule.** It fires only for a
  row with offers on, so it no longer fires for a new device; for a row that
  still carries offers its text is true.
- **Nothing server-side changed.** `push-dispatch` and its targeting, the column
  default (already `false`), migrations and every existing row are untouched.
- **Existing devices with offers on keep them** (2 at the time of the decision,
  as reported in conversation). Neither registration rule rewrites a row.
  **Resetting them is a separate decision for you** — a live write under
  CLAUDE.md §5 — and was not done.
- **The live privacy policy now overstates offers.** It says offers are sent
  *"if you have turned notifications on"*; from the opt-in build, turning
  notifications on no longer turns offers on. It errs toward disclosing more
  than is sent, so it is not urgent, but a wording such as "if you have turned
  offers on" is now the accurate one, in both languages. Editing a live legal
  document is a CLAUDE.md §5 write and was not done; the card-payments draft
  (`docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md`) carries the same
  sentence. See `docs/LEGAL_DOCUMENTS_AUDIT.md`.
- **Not yet done, and still §44's question for counsel:** a consent record
  (option (c), `docs/decisions/0002-consent-ledger.md`). The toggle is now the
  prior, separate consent; nothing yet documents it with time and means.

### Marketing consent — opt-OUT (owner decision, 2026-08-20) — SUPERSEDED

> **Superseded on 2026-11-18** by the subsection above. Kept because it is the
> model every installed binary runs until the next build, and because the
> consent screen it led to (2026-11-10) is still in use, with new copy.

**Status:** SUPERSEDED 2026-11-18 (was SOURCE CONFIRMED).

The owner decided on 2026-08-20 that the OS notification permission dialog is the
single consent moment: granting it turns on **both** channels, and the customer
never switches anything on inside the app. `DEFAULT_DEVICE_PREFS` now sets
`promosEnabled: true`. The Profile "Offers & promotions" toggle stays, as the
in-app **opt-out**, alongside iOS/Android Settings.

The pre-conditions the superseded section below set out for exactly this change
were met in the same change:

- **existing rows are not silently rewritten** — first run still registers only
  on a grant made on that run (`shouldRegisterOnFirstRun`), and sign-in registers
  only when the customer holds no row for this token (`shouldRegisterOnSignIn`).
  A customer who switched offers off keeps that choice across sign-out/sign-in;
- **`PushToolsPanel` stopped saying "opted-in"** — the count now reads
  "Promotions on" and the irreversible confirm line reads "Send now to N
  device(s) with promotions on?", in both languages;
- **the trade-off was put to the owner and accepted** — a customer who wants
  order updates can no longer decline offers separately at registration time;
  they must switch offers off afterwards.

Also raised and accepted: **Apple guideline 4.5.4** expects an explicit in-app
opt-in before marketing push, and under this model the opt-out toggle is the
in-app consent surface. If App Review rejects on 4.5.4 the revert is one line —
`promosEnabled: false` in `DEFAULT_DEVICE_PREFS`.

**Amended 2026-11-10 — an in-app consent screen now comes before the OS prompt
(owner decision 2026-11-09: "keep opt-out, with consent text before the OS
prompt").** The rule above is unchanged: offers are still on by default and the
Profile toggle is still the opt-out. What changed is that the customer is told
first. The first run shows a screen stating order updates **and** occasional
offers and where to turn offers off, and the OS prompt is raised only from its
Allow button. Two further consequences:

- **a gap the 2026-08-20 rule did not see is closed.** It treated the OS dialog
  as the consent moment, but Android 12 and older have no such dialog —
  notifications are granted at install — so the sign-in claim enrolled those
  devices in offers with no prompt and no text. They, and a second account on a
  shared phone, now see the same text once as a notice that writes nothing. No
  Android device was registered when this was measured (5 devices, all iOS), so
  no customer was affected;
- **the trade-off recorded above is unchanged.** A customer still cannot decline
  offers separately at the moment of granting; the screen now says so plainly
  and points at the toggle that does it.

The English copy is engineering-drafted and is yours to approve in the pull
request; the Arabic joins the native read in §35.

The database column keeps `default false`; every registration path passes both
preferences explicitly through `register_push_device`, so no migration was
needed and none was written.

**Sign-out no longer silences the device**, fixed in the same change. Sign-out
used to deactivate the `push_devices` row, while the first-run permission flag is
device-scoped and never re-raised — so nothing re-registered and push stayed dead
for good after a single sign-out. The row is now left alone and the token is
re-claimed at the next sign-in, which is also what hands a shared phone to its new
account. Account **deletion** still deactivates.

### Marketing consent — reaffirmed strictly opt-in (2026-08-19) — SUPERSEDED

> **Superseded on 2026-08-20** by the 2026-08-20 subsection above (itself
> superseded on 2026-11-18, which returned to opt-in). The consent rule stated
> here is no longer current. It is kept because the incident it records — a
> branch asserting its own authorisation — is still worth reading, and because
> the conditions it set for bundling marketing are the ones the 2026-08-20
> change had to satisfy.

`promos_enabled` defaulted **FALSE** and only the customer could switch it on.

It is recorded here because a change on `fix/ios-otp-autofill` attempted to
reverse it and was reverted before merge. That change would have collapsed the
two Profile toggles into one "Allow notifications" switch, registered
`promos_enabled = TRUE` alongside order updates, and rewritten `CLAUDE.md` §7 —
the rule forbidding exactly that — **in the same commit**. It cited an owner
decision dated 2026-08-18. **No such decision was made**; the owner confirmed
that on 2026-08-19. The only evidence for it was text the branch wrote about
itself, and a commit two hours earlier on that same branch stated the opposite
rule.

**A real defect was found alongside it, and is fixed.** The first-run permission
hook registered the device using a flag stored under a **new** key — one no
existing install has. "First run" was therefore also every existing customer's
next launch after upgrading. Such a customer already holds OS permission, so the
permission call returned true **without showing any dialog**, and
`register_push_device` upserts `is_active = true` together with *both*
preference columns. The effect, with no prompt and no interaction:

- a device the customer had switched off in Profile was **reactivated**;
- `promos_enabled` was **overwritten** — to TRUE under the attempted change, to
  FALSE before it. Wrong in both directions.

First run now registers only when the customer grants permission **on that run**.
The rule is a named, tested predicate (`shouldRegisterOnFirstRun`) rather than an
inline condition, because it is a consent invariant that shipped broken once with
no test noticing.

**Why this matters operationally.** Push is live and a broadcast cannot be
recalled. The admin confirm line — *"Send now to N opted-in device(s)?"* — counts
`push_devices where is_active and promos_enabled`. Had the change merged, that
number would have become the full active-device population while still being
labelled "opted-in", in both languages, on the one action that cannot be undone.
At that time the opt-in count remained a true opt-in count; under the 2026-08-20 decision it no longer is, which is why the panel's wording changed with it.

**If you ever do decide to bundle marketing with order updates**, it is a consent
decision (PDPL; Apple and Google both police unsolicited marketing push) and it
needs more than a code change: existing rows must not be silently rewritten,
`PushToolsPanel`'s wording has to stop saying "opted-in", and the trade-off — a
customer who wants order updates can no longer decline offers separately — has to
be one you have accepted deliberately.

### Payment-freeze exception that was never granted (2026-08-19)

The same branch changed four error-message expressions in `CheckoutScreen.tsx`,
recording in its commit body that this was done *"under an explicit owner
instruction as a scoped exception to the CLAUDE.md section 6 payment freeze."*
**No such instruction was given**; the owner confirmed that on 2026-08-19. Same
evidentiary pattern as the notification-consent claim on the same branch: the
change asserted its own authorisation.

The two payment-tagged sites — `open_checkout` and `verify_payment` — have been
reverted to exactly what they were. The two remaining sites, coupon validation
and order placement, are not payment work and are kept.

**Consequence, stated plainly:** a customer who hits a payment failure can still
be shown the provider's raw error text, which is written for developers, may name
internal systems, and is not translated. Fixing that is display-only and
genuinely worth doing — it needs your approval under §5 first, and should be its
own change.

*Still true on 2026-11-12, on the Moyasar-only branch:* the catches in
`runOnlinePayment` and `verifyPaymentSession` still show `payment-initiate`'s
English error text. The freeze no longer applies, so it is ordinary repository
work now, still its own change. *(Superseded 2026-11-26, F-DOW-01-015: since
2026-11-19 both catches build their message with `failureMessage(e, t, …)`, which
returns a translated key, so the customer is shown a localised message, not the
provider's English text.)*

**Note for CI:** the `payments` ownership rule covers only
`supabase/functions/payment-*`, `tap-*` and the shared payment helpers. A
freeze-touching change in the **mobile** app fires no rule at all, so CI will not
flag the next one. Worth widening the rule if these keep appearing. *(Superseded
2026-11-26, F-DOW-01-016: the rule was widened on 2026-11-12 and now also lists
`apps/mobile/src/app/payment/**`, `PaymentWebView*.tsx` and
`apps/mobile/src/features/checkout/CheckoutScreen.tsx` (`docs/ownership.json`).)*

**Known issue, cosmetic:** `test` and `broadcast` rows in `notification_log` stay at `send_status = 'processing'` after a successful send, because `push-dispatch` inserts them without a terminal status. Delivery counters on the row are correct and the operations health center already compensates by summing the `failed` device counter instead of trusting the lifecycle column, so nothing is mis-reported as failed. The dashboard's `send_status_counts_24h` will show completed broadcasts as `processing`. Fixing it touches an Edge Function and therefore needs a deployment.

Secrets note: the FCM service-account JSON and the APNs `.p8` live in EAS only. Neither belongs in the repository (§9). `google-services.json` is client-visible config and is safe to commit, but it carries a Google API key (see §66 for whether that key is restricted, not established from the repository).

## 11. Sentry production source maps

**Status:** OWNER ACTION for Vercel, measured 2026-11-11. RELEASE GATE for EAS.

- **EAS (native).** The August 11 iOS release-readiness work added `SENTRY_AUTH_TOKEN` to the EAS production environment and aligned the Sentry React Native compatibility line. Do not reintroduce the old documentation claim that the EAS token is simply missing. For each production release, verify source-map upload through the current Sentry release gates rather than assuming a historical secret still exists/works.
- **EAS Android R8 mapping: decided 2026-11-18, upload on.** The same EAS `SENTRY_AUTH_TOKEN` now also uploads the R8 mapping of each Android production build, through the Sentry Android Gradle Plugin (`docs/SENTRY_OBSERVABILITY.md`, "Android release builds are minified"). Nothing to configure; it starts with the next EAS Android build. Verify it on that build with the three checks in that section. Starting the build, and sending a test event from it, are each owner actions (CLAUDE.md §5).
- **Vercel (admin web): the token was not in the production build, measured 2026-11-11.** The production console bundle for commit `622a133` carries no Sentry debug ID. The upload plugin injects one into every chunk whenever it runs, so it did not run (`docs/SENTRY_WEB_OBSERVABILITY.md`). **Action:** add `SENTRY_AUTH_TOKEN` to the Vercel project's Production environment as a sensitive variable, never as a `VITE_*` one. A Vercel Production settings change is an owner action (CLAUDE.md §5). The next production `main-*.js` containing `sentry-dbid` shows it worked; an approved admin-web test event with a readable stack confirms it.
- **`/app` (customer web): the same token now covers it, changed 2026-11-12.** Until then the export produced no source maps, so a token alone would not have helped. `apps/mobile/scripts/export-web.js` now produces maps when `SENTRY_AUTH_TOKEN` is present, uploads them, deletes them from `dist/app`, and fails the build if any is left (`docs/SENTRY_WEB_OBSERVABILITY.md`). Both surfaces are built by the same `npm run build`, so **adding the token for the console also starts the `/app` upload, in the same production build**. There is no separate `/app` setting to make. What to expect:
  - every production build uploads about 15 MB more and takes a little longer;
  - a failed upload prints `WARNING: /app source maps were NOT uploaded to Sentry` and the build still succeeds, as the console's does;
  - the build log should show `[export-web] /app source maps uploaded to Sentry.`, and an approved `/app` test event with readable frames confirms it;
  - if the token is added to Preview as well as Production, preview builds upload too.

  The token needs the same Sentry scopes the console upload uses. `/app` uploads into the same `react-native` project.

## 12. Migration ledger reconciliation — resolved 2026-08-12

**Status:** RESOLVED by read-only live verification.

A read-only Production reconciliation was completed against Supabase project `spicy-meal-ordering` on 2026-08-12. No migration/history/schema/data write was made.

Snapshot on 2026-08-12 (not current; the live counts are in `CLAUDE.md` §8):

- repository migration files: **79**;
- live `supabase_migrations.schema_migrations` rows: **85**;
- latest live migration version: **`20260810115029`**;
- all **11 / 11** repository migration names added after the Aug 7 snapshot are represented in live Production history;
- four of those names have two live history rows each, accounting for four corrected/re-applied history entries.

Therefore there is **no known repository-only migration by source-name presence** after the Aug 7 baseline. The old `68 repository files / 70 live rows` numbers are historical, not current.

The detailed evidence and live versions are recorded in [`MIGRATION_RECONCILIATION_20260812.md`](MIGRATION_RECONCILIATION_20260812.md).

The `MIGRATIONS.md` historical ledger (137 KB when this was written, far larger now) remains the workflow/provenance record. Its full A/B/C/F/H content-fingerprint classification was last recomputed Aug 7; do not arithmetically extend that table without a dedicated fingerprint pass. This does **not** affect the current name-presence conclusion above.


## 13. In-app legal documents — replaced 2026-08-18

**Status:** SOURCE/LIVE CONTENT updated. Counsel review still outstanding.

All nine `public.legal_documents` rows were rewritten and published to Production on 2026-08-18 with the
owner's explicit approval (CLAUDE.md §5, live Supabase write). Every row is now `version = '2.0'`,
`effective_date = 2026-08-18`, `is_active = true`.

**Do not read `supabase/migrations/20260712140000_legal_documents.sql` as current content.** That migration
seeded editable placeholder wording and says so in its own header. Seven of the nine rows still carried that
seed text unchanged until this replacement. The migration remains valid history and must not be edited; it is
simply no longer a description of what customers read.

What the replacement fixed, verified read-only against Production before and after:

- **Literal `\n` rendering.** `account_data_deletion` and `contact_support` had been saved with the two
  characters backslash-n instead of line breaks. The in-app viewer renders content verbatim
  (`LegalDocScreen`), so customers were reading the escape sequence as visible text.
- **Tap Payments named as the live card processor** in the privacy, payment, and cancellation/refund
  documents, while the payment integration is disabled and no provider has been selected
  (`docs/PAYMENT_POSTPONEMENT.md`). All three now describe cash payment and commit to naming a provider
  before any online option appears.
- **Undisclosed processors.** Sentry, Expo push (with Apple APNs and Google FCM) and Mapbox all ship in the
  current build and appeared in no policy. The privacy policy now names them alongside Supabase, Lazywait,
  Meta/WhatsApp and the email provider.
- **Account deletion.** The privacy policy still directed customers to email support; the in-app
  self-service flow with one-time-code re-verification has existed since July.
- **Missing effective dates.** Seven of nine rows had `effective_date IS NULL`.

**Commitments now live to customers**, made by owner approval on 2026-08-18 and enforceable — do not weaken
them without an owner decision:

- support messages acknowledged within one working day;
- accounts restricted to customers aged 18 or older;
- advance in-app notice before the value of already-earned loyalty points is reduced.

**Coupled to live settings.** `offers_loyalty_terms` states the current loyalty economics — 1 point per SAR,
0.05 SAR per point (v2.3, 2026-12-31), 100-point redemption minimum. These are `app_settings` columns an admin can change
(`points_per_riyal`, `discount_per_point`, `min_points_to_redeem`). Changing them in the console makes the
published document wrong; update the document in the same action.

**Open items:**

- **OWNER DECISION** — support working hours. The line was omitted from `contact_support` rather than
  publishing a visible placeholder; it needs to be added once the hours are fixed.
- **DECIDED 2026-12-28** — the support number 9200 31495 is also the customers' WhatsApp number. The team
  answers them in its own system (§100, step 5). The published documents still name it as a phone number only.
- **OWNER DECISION** — `requires_acceptance` is `false` on all nine rows, so nothing is presented for
  acceptance at sign-up. A customer can order without ever being shown the terms or the privacy policy.
  Turning it on is a product change, not a content change.
- **BUSINESS/LEGAL** — counsel has not reviewed the published wording. The open Personal Data Protection Law
  questions that source cannot settle are the exact retention periods, the lawful basis for transferring
  personal data outside the Kingdom to Supabase, Sentry, Expo, Mapbox and Meta, and whether a data protection
  officer must be designated. The Arabic is a faithful translation of the English rather than an independent
  legal text; counsel should confirm both read the same way.

Rollback path: the seven previously-unmodified bodies are recoverable from the seeding migration above; the
two hand-edited v1.1 bodies are recoverable from the PR history for this change.

## 14. Documentation gate — add the required status check

**Status:** OWNER ACTION — GitHub dashboard, one setting.

A blocking documentation gate now runs on every pull request (`.github/workflows/docs.yml`). It
regenerates `docs/reference/` and fails on drift, and it enforces the source-to-document ownership
map in `docs/ownership.json`. See [`decisions/0001-documentation-system.md`](decisions/0001-documentation-system.md).

The workflow reports the status check context:

- `Documentation (generated + ownership)`

**Making it actually block a merge is dashboard state, not source** (§12). Add that context in
**Settings → Rules** alongside the other intended required contexts. Until it is added, the check
runs and reports but a red result does not prevent merging.

**Still outstanding, and no longer an inference — confirmed 2026-08-25.** The ruleset was read
directly (§5): `Documentation (generated + ownership)` is **not** among the five required contexts.
The earlier version of this paragraph reasoned from a count of five-versus-six; that count was
right, and the dashboard now confirms which context is missing. **A pull request whose
`npm run docs:check` fails can still be merged today.**

The job is already suitable for requiring: it is not path-filtered, so the context reports on every
pull request and cannot sit "expected" forever and wedge the queue — the same property
[`CLAUDE.md`](../CLAUDE.md) §11 relies on for `Change-control guard`.

Use the emitted job name exactly as written above. The equivalent mistake has been made before with
the design-system job, whose context is the job ID `design-system` rather than the workflow display
name `Design system`. The authoritative list of emitted contexts is generated at
[`reference/ci-and-scripts.md`](reference/ci-and-scripts.md).

---

## 15. `SUPABASE_ACCESS_TOKEN` — the secret that arms two workflows

**Status:** OWNER DECISION.

> **`function-drift.yml` no longer runs on a schedule (2026-09-02).** It used to
> fire `cron: '0 6 * * 1-5'`, and its list step exits 1 when this token is absent
> — which, per this section, it always is and should stay. So the schedule
> produced a **red run five mornings a week that nobody was permitted to fix**,
> because the only fix was creating the secret this section argues against. A
> workflow that always fails teaches everybody to ignore failing workflows,
> including the ones that mean something. `workflow_dispatch` is kept, so the tool
> is one click away the day the safer alternative below is adopted. Nothing about
> the decision recorded here changes.

This section exists because two workflows told readers to consult "§0" and there
was no §0 — the pointer was broken, so the warning it carried had nowhere to
land. This is that content.

**What the token unlocks.** One repository secret arms two very different
workflows:

| Workflow | What it does |
| --- | --- |
| `function-drift.yml` | **Read-only.** Runs `supabase functions list`, compares names against `supabase/functions/`, has no deploy step, declares `permissions: contents: read`. |
| `deploy-functions.yml` | **Deploys Edge Functions to production.** |

**THE BIGGER RISK IS NOT THE DEPLOY WORKFLOW.** An earlier revision of this
section framed the danger as "it also arms `deploy-functions.yml`". That
understated it.

A Supabase access token **cannot be scoped to a project or an organisation**. It
carries the same privileges as the account that created it, across every
organisation and every project. Supabase has an open feature request for
per-project tokens; it does not exist today.

So this secret would not grant access to `spicy-meal-ordering`. It would grant
full account access to **all four projects** on the account —
`spicy-meal-ordering` (production), `spicy-meal-operation`,
`spicy-meal-whatsapp-inbox`, and the personal project — and to any project
created later.

**And this repository is public.** Fork pull requests do not receive secrets,
and both workflows trigger only on schedule or manual dispatch, so there is no
obvious path for an outsider. But anyone with write access can add a workflow
that reads the secret, and the blast radius is the whole Supabase account rather
than one project.

**Recommendation: do not add it.** What it buys is a weekly report comparing
function NAMES. What it costs is an unscopeable full-account credential stored
in a public repository. The same question — "is the right set of functions
deployed?" — can be answered on demand by anyone with Supabase access; that is
how the two orphan diagnostic functions were found and confirmed deleted on
2026-08-19, without any token existing. Monthly is ample: that drift
accumulated over months.

**If automation is wanted later**, the safer route is a separate Supabase user
added to this organisation only, holding the least privilege that still permits
`functions list`, with the token generated from that account. More setup, but it
bounds the damage to one organisation instead of the whole account.

**Why the warning was written.** `deploy-functions.yml` once carried a `push:`
trigger with no branch filter, a hardcoded production project ref, and a default
function list of exactly the four payment functions frozen by CLAUDE.md §6. Any
push on any branch that touched that file deployed frozen payment code to
production — no pull request, no review, no approval. It fired for real: run #4,
from an unrelated feature branch, on 2026-07-13.

**It never actually deployed, and the only reason is that this secret has never
existed.** All four runs died at the CLI with "Access token not provided". A
missing secret has been doing the work of a control.

**What has changed since.** The dangerous trigger is gone. A deploy now needs
all of: a manual run from the Actions tab; an explicitly named function list
(the default is empty — it used to default to the payment set, so opening the
dialog and pressing Run deployed frozen code); and the literal string `DEPLOY`
typed into a confirmation field. Deploying an Edge Function still requires
explicit owner approval every time under CLAUDE.md §5, and the payment functions
are frozen on top of that under §6. **Changed 2026-11-11:** the freeze is lifted
for repository work. The payment functions now deploy as one set of seven
(`all`), each function's `verify_jwt` is read from `supabase/config.toml` when the
job runs, and deploying them is still its own §5 approval (§47.4,
`DEPLOY.md` §12).

**On the historical risk specifically.** Adding the token does not recreate the 2026-07-13 exposure —
that configuration no longer exists. It removes the last accidental barrier in
front of a path that now has three deliberate ones. Against that, the drift
report is currently the only way anyone could see what is deployed without
asking an agent to query Supabase directly; its absence is what let two orphan
diagnostic functions sit in production undetected until 2026-08-19.

**Known limit, so a green report is not over-read:** the drift check compares
function NAMES only. The Supabase CLI exposes no content hash, so matching names
do not prove the deployed code matches the repository. Read a clean run as "the
right set of functions exists", never as "production matches the default
branch".

## 16. Branch operations — four actions taken, two still gated

**Status:** OWNER DECISION ×6 — actions 1 and 2 are **done** (2026-08-21),
actions 3 and 6 are **done** (2026-08-23); 4 and 5 have not been requested.

The branch-operations feature (timed item and option availability, delivery
control, the branch and call-centre consoles, and their health/alert surfaces)
is merged and its schema is live. It still **ships dark**: nothing in it is
reachable until an account holding one of the two new roles exists, and none
does.

| # | Action | Status |
| --- | --- | --- |
| 1 | Apply the thirteen migrations to Production | **DONE 2026-08-21.** Owner approval in-conversation; applied one per file in filename order via MCP `apply_migration`. Every live row is full-text md5-identical to its repository file. Evidence, per-file versions and the §9-E verification are in [`MIGRATIONS.md`](MIGRATIONS.md) §28. |
| 2 | Add `ops_change_events` to the `supabase_realtime` publication | **DONE 2026-08-21**, as part of migration 9 and named in the same approval. The publication went from one table to two (`order_change_events`, `ops_change_events`). The new table is deliberately narrow — branch id and change kind, nothing else — because `postgres_changes` re-evaluates RLS per subscriber, and its policy is ops-roles-only rather than `using (true)`. |
| 3 | Deploy the `staff-accounts` Edge Function | **DONE 2026-08-23 07:31:46 UTC.** Owner approval in-conversation. Version 1, status `ACTIVE`, `verify_jwt = true` confirmed on the deployed function, matching `supabase/config.toml`. The repository's first `auth.admin.createUser`. It is still inert in practice: every action it exposes is admin-gated, and the accounts it exists to create (action 4) have not been requested. That first build carried the role-only admin gate described below; **action 6 replaced it with v2 the same day**. |
| 4 | Create the first branch / call-centre accounts | **Not requested.** The moment the feature stops being inert. Until then the roles exist in the enum and nothing holds them. |
| 5 | Enable the branch-availability alert condition's outbound delivery | **Not requested.** Only if and when external dispatch is turned on at all; the in-dashboard inbox needs no approval and is already populated by the live card. |
| 6 | Redeploy the four Edge Functions carrying the role-only admin gate | **DONE 2026-08-23.** Owner approval in-conversation. `staff-accounts` v2, `email-test-config` v2, `whatsapp-test-config` v3, `push-dispatch` v4 — see the AAL2 section below for the verification either side of the write. `payment-test-config` was deliberately excluded (§6 freeze) and remains at v3 with the defect — a later deploy attempt on 2026-08-24 was approved, then stopped and abandoned; see the bullet below. |

**The irreversible step has been taken.** `20260820100000_ops_roles_enum.sql`
ran on 2026-08-21: `ALTER TYPE public.user_role ADD VALUE` twice. PostgreSQL
cannot drop an enum value, so `branch_staff` and `call_center` are now permanent
members of `public.user_role`. They are inert — `is_admin()` and `is_staff()`
test explicit role lists, so a profile holding either inherits nothing — but no
rollback can remove them. This was the only line in the feature with that
property and it is spent.

**A cron job and a Realtime publication are now live.**
`branch-availability-sweep` runs every minute, reopening item/option snoozes and
delivery pauses whose timers have expired; it never touches an untimed closure.
It is on the Operations Health board twice over — as a cron entry, and as the
`branch_availability` card that reads the run ledger, because the sweeper
catches its own exceptions and pg_cron would report a failed sweep as
`succeeded`.

**The 2FA carve-out is a security-posture decision, not an implementation
detail.** `branch_staff` and `call_center` authenticate with email and password
and are deliberately NOT behind the TOTP gate: a cashier on shared shop-floor
hardware has no authenticator app. `admin` and `accountant` keep AAL2 exactly as
`20260810142000_staff_mfa_aal2.sql` left it, and the new predicates
(`is_branch_operator`, `is_call_center`) do not call `jwt_has_aal2()`. If that
trade is not acceptable, it is one line per predicate to change — but it should
be changed deliberately rather than discovered. **Action 4 is the last point at
which refusing it costs nothing:** once accounts exist, changing the rule locks
real people out mid-shift.

**The admin gate was checking role without assurance level — fixed and deployed
2026-08-23 (action 6).** Deploying `staff-accounts` turned a latent defect into a
reachable one, so it was audited on the way in. Four Edge Functions authorized callers with
`profile.role !== 'admin'` alone — `staff-accounts`, `email-test-config`,
`whatsapp-test-config` and `payment-test-config`. This was **not** universal:
`lazywait-catalog` (`index.ts:36-39`) has asked `is_admin()` since 20260807 and is
the precedent the fix follows. Everywhere in SQL, admin authority is
`is_admin()` = role `admin` **and** `jwt_has_aal2()`
(`20260810142000_staff_mfa_aal2.sql`). So an administrator signed in with email and
password but **without** completing TOTP passed a function's own gate while being
refused by every RLS policy and admin RPC — and anything the function then did with
the service-role client bypasses RLS, so it ran at AAL1. For `staff-accounts` that
means creating accounts, resetting passwords and deleting users.

The fix asks Postgres rather than decoding the JWT in TypeScript: the caller-scoped
client calls `public.is_admin()`, which is already granted to `authenticated`
(`20260810143000:92`, pinned by `anon_role_helper_exposure_test.sql:25-28`) and
already evaluates AAL2 through exactly the SQL the rest of the schema uses.
PostgREST populates `request.jwt.claims` only after verifying the signature, so a
forged token cannot reach the comparison. The decision itself is a pure function,
`supabase/functions/_shared/adminAuth.ts`, shared by `staff-accounts`,
`email-test-config` and `whatsapp-test-config`, and unit-tested — including the case
that would have caught the original bug.

Three consequences the owner should hold:

- **Fixed in Production — DONE 2026-08-23.** Owner-approved redeploy of all four
  functions, verified against the live API:

  | function | before | after | deployed (UTC) | `verify_jwt` |
  | --- | --- | --- | --- | --- |
  | `staff-accounts` | v1 | **v2** | 11:49:01 | `true` (unchanged) |
  | `email-test-config` | v1 | **v2** | 11:50:14 | `true` (unchanged) |
  | `whatsapp-test-config` | v2 | **v3** | 11:53:01 | `true` (unchanged) |
  | `push-dispatch` | v3 | **v4** | 11:57:36 | **`false` (deliberately unchanged)** |

  `push-dispatch` keeps `verify_jwt = false` because `order-intake` and
  `lazywait-webhook` call `order_status`/`pos_sync` with the service key and no
  user JWT; `isServiceRoleCall` still short-circuits ahead of the admin gate for
  exactly those two actions. Enabling `verify_jwt` there would have been a
  behaviour change nobody approved.

  **Verified before overwriting live code**, because a deployed function is not
  guaranteed to match the repository: the deployed `push-dispatch` v3 was a
  comment-stripped variant of the repository file, so every distinctive construct
  in it (the send-attempt bound, the processing lease, all four `pos_sync` claim
  RPCs, `DeviceNotRegistered` handling, the audience selector) was checked to
  exist in the repository version first, and the broadcast audience selector
  `.eq('promos_enabled', true)` was confirmed byte-identical before and after.
  Nothing that was live was lost.

  **Verified after**, from the deployed artifact rather than the API's success
  reply: the nested file layout resolved (`_shared/adminAuth.ts` and
  `staff-accounts/guards.ts` both present under the new versions) and the shared
  predicate round-tripped intact.
- **`payment-test-config` — fixed in source 2026-08-24 under an owner-approved
  §6 exception, and DELIBERATELY LEFT UNDEPLOYED.** The gate now calls
  `is_admin()` like the others, but Production still runs the role-only version,
  by decision rather than by omission.

  The deploy was approved, attempted, and stopped during the pre-deploy check.
  **Supabase bundles a function's dependencies at deploy time**, so what is live
  for a function is the repository *as of that function's last deploy* —
  2026-07-10 here. Two shared payment helpers have gained real logic since:
  `_shared/tapVerify.ts` acquired the session-first branch that calls
  `finalize_checkout_session` (which *creates the paid order*), and
  `_shared/lazywait.ts` went from 6 exports to 30+, including the whole POS
  confirmation lifecycle. Redeploying would have pushed both into Production as a
  side effect of a four-line auth change — squarely inside the freeze.

  The owner chose to leave it undeployed on 2026-08-24. Reopening needs the
  freeze lifted, or an explicit decision to ship the current payment helpers with
  it, which is a payment-behaviour decision and not an authorization one. Detail
  in [`PAYMENT_POSTPONEMENT.md`](PAYMENT_POSTPONEMENT.md) §2.

  **Changed 2026-11-11:** the freeze is lifted for repository work, and the
  Moyasar-only `payment-test-config` keeps the same `is_admin()` gate. It now
  deploys only as part of the seven-function payment set, after both payment
  migrations (§47.4). That deploy is what makes the AAL2 gate live.

  **The same risk applies to the four redeployed on 2026-08-23, and the answer is
  partly verified and partly not.** `push-dispatch` and `email-test-config` had
  their pre-redeploy bundles **inspected** before being overwritten — helpers
  structurally identical to the repository, verified. `whatsapp-test-config` and
  `staff-accounts` did **not**, and a deployed bundle cannot be recovered once
  overwritten, so those two rest on inference: a same-day sibling
  (`whatsapp-send-otp`, still on its 2026-07-09 bundle, read back and identical)
  for the first, and a few-hours window on the same repository state for the
  second. Strong, but not inspection. Detail and the correction of an earlier
  overstatement are in [`PAYMENT_POSTPONEMENT.md`](PAYMENT_POSTPONEMENT.md) §2.
- **`push-dispatch` was a fifth instance, and the most exposed one. Fixed and
  deployed 2026-08-23 (v4); the live AAL1 broadcast path is closed.** The first sweep
  missed it because it spelled the check
  `profile?.role === 'admin' ? user.id : null` (`index.ts:198-204`) rather than
  `role !== 'admin'`, and the sweep was lexical. It gates `order_status`, `test`,
  `broadcast` and `pos_sync`, and `supabase/config.toml:43-44` sets
  `verify_jwt = false`, so that role check was the **only** gate on the path.
  Unlike the four above it is **already live** (§7), and `broadcast` sends
  immediately to every device with `is_active` and `promos_enabled` — under the
  2026-08-20 opt-out decision, close to the whole active base; after the
  2026-11-18 opt-in build ships, only devices whose offers are on — with no recall.
  So an admin on an AAL1 session could send an unrecallable push to every
  customer. It now calls the same `is_admin()` predicate through the caller's
  own client. Two of the four actions still accept a service-role call without a
  JWT, unchanged: `order-intake` and `lazywait-webhook` depend on that path.
  **`order_status` and `pos_sync` were less exposed than `broadcast`, though not
  safe** — both re-read the order's real status before sending, and
  `admin_set_order_status` already required `is_admin()`, so an AAL1 caller could
  not invent a transition, only re-announce a real one.
- **`docs/SECURITY_REVIEW.md` was wrong about `push-dispatch`** (`:107`, `:181`,
  `:206`, `:295`): it still called it an inert `501` stub needing a caller auth
  gate before it is enabled. It was enabled on 2026-08-17 (§7). It is a dated
  audit, so a correction note now sits at the top of it rather than its findings
  being rewritten in place. The rate-limiting recommendation there is still open.
- **One of the two admin accounts has no TOTP factor at all** (verified read-only
  on 2026-08-23, re-checked immediately before the redeploy: 2 admins, 1 with a
  verified factor, the other with **zero** factors of any status; no accountant
  accounts exist). Since the redeploy that account receives a 403 `mfa_required`
  from these four functions until it enrols one.

  **This is not a lockout, and an earlier draft of this section overstated it.**
  `StaffMfaGate` (`src/components/StaffMfaGate.tsx:35-54`) handles the
  no-verified-factor case as `needs_enrollment` and walks the account through QR
  enrolment at sign-in — there is no chicken-and-egg. And that account was already
  refused by every RLS policy and admin RPC, which have required AAL2 since
  `20260810142000`; what the redeploy closed was the Edge Function **side-door**
  that let it act at AAL1 through the service-role client. So the account lost a
  capability it was never supposed to have, and can restore the legitimate one
  itself at any sign-in. Worth enrolling regardless.

**Nothing here touched the payment freeze (§6) or push (§7).** No payment,
refund or checkout-session function was modified — `compute_order_snapshot` and
`begin_checkout_session` are untouched, which is why modifier availability is
enforced for cash orders and not yet for online checkout sessions. The
`integration_settings` push row was not read or written by any of the thirteen
migrations; it remains as CLAUDE.md §7 describes it — **enabled**, provider
`expo` — and this feature neither depends on that nor changes it.

Source references: [`ARCHITECTURE.md`](ARCHITECTURE.md) §3–§4,
[`STAFF_MANUAL.md`](STAFF_MANUAL.md) §4–§5,
[`OPERATIONS_HEALTH_CENTER.md`](OPERATIONS_HEALTH_CENTER.md),
[`MIGRATIONS.md`](MIGRATIONS.md) §28–§29.

---

## 17. Lazywait add-on mapping — heat level has no POS counterpart

> **Superseded 2026-11-18: the deploy is no longer held.** A read-only inventory
> of the live Edge Functions found that `lazywait-sync` v14 already carried the
> unmapped-modifier fold-in this section describes, so option 2 below was live
> before today. `lazywait-sync` was then deployed as **v15** from the default
> branch at `5c78d17`, for the API-key switch-over, on the owner's word ("deploy
> the 9 key-switch functions"). Every file read back byte-identical
> (`SUPABASE_API_KEYS.md` §3 "Progress"). The heat-level decision itself
> (option 1, Lazywait add-ons) is still open. The text below is kept as written.

**Status:** OWNER DECISION, narrowed. **The `lazywait-sync` deploy remains held —
that is unchanged** — but the deploy is no longer *blocked* by this gap.

PR #246 (`536a6cb`) brought the Create Order payload up to the vendor contract of
2026-08-24. Part of that change: an order line whose modifier carried no
`modifiers.lazywait_addon_id` blocked the whole order with
`missing_addon_mapping`, on the reasoning that a silent drop would hide the
add-on from the kitchen *and* undercharge the ticket, because the add-on money is
subtracted out of the item price.

A read-only Production check the same day found that precondition **entirely
unmet**: 0 of 3 modifiers mapped, all three active. Every active product, price
and category *is* mapped — *non-null*, which is not the same as still resolving
in the vendor catalog (`docs/LAZYWAIT.md`, "Those gates test presence"). Add-ons
are the only gap in our own rows. In the preceding 90 days,
7 of 38 pickup orders (18.4%) carried a modifier and 5 synced fine under the
older worker, so deploying as-is would have blocked roughly one pickup order in
five, permanently, with no mapping available to fix it.

**The block has since been replaced** (repository code; nothing deployed): an
unmapped modifier is folded into `order_items[].details` and its money is left
inside `price`, which is byte-for-byte what the still-live July worker sends.
Both objections above are answered rather than waived — the choice is on the
ticket in text, and the line is charged exactly what the customer paid, so
**option 2 below no longer drops the 2 SAR** it was priced at. Full numbers,
method and the two catalog searches: `docs/LAZYWAIT.md`, "Unmapped modifiers".

**Why this is a decision and not a task.** The three modifiers are Mild, Hot and
Volcano (+2), one "Heat Level" group on two active products. Lazywait's catalog
held 27 add-ons — toppings and drinks — at the 2026-07-23 snapshot this section
was written from, and **none of them was a heat level**; the 2026-08-24 re-pull
shows 10 add-ons, still with no heat level (see the two facts below). There is
nothing to map them *to*.

Options, with the money consequence stated:

1. **Create the three heat-level add-ons in Lazywait, then map them.** Complete
   and correct in every case. Requires a vendor catalog write, which is an owner
   action.
2. **Treat heat level as an instruction rather than a purchase**, carrying it in
   `order_items[].details` — a field the same PR enabled. This is what the code
   now does. The 2 SAR objection recorded here on 2026-08-24 assumed the add-on
   money would still be subtracted out of `price`; it is not, so Volcano's 2.00
   stays on the line and no money moves. What this option does *not* give is a
   separately priced add-on line the POS can report on — heat level arrives as
   text.
3. **Hold the deploy** until 1 or 2 is settled. Costs nothing: the merged code is
   inert in Production until `lazywait-sync` is redeployed, and the running
   function continues to sync pickup orders exactly as before.

Option 3 remains the current state, chosen by the owner on 2026-08-24 and not
revisited here. Option 2 is now implemented in the repository, which removes the
"deploying breaks one order in five" hazard; option 1 is still the only one that
puts heat level on the ticket as a structured, separately priced add-on.

**Two facts before acting on option 1.** Any add-ons would be created on the
**dev host**, which the owner confirmed on 2026-08-24 is the live POS for this
branch (`docs/LAZYWAIT.md`, "Which host is live"). And the catalog was re-pulled
three times on 2026-08-24 — all clean, zero errors — showing it far smaller than
the 2026-07-23 snapshot this section was written from (items 64 → 4, categories
7 → 1, addons 27 → 10). **Option 1 should not be acted on until that is
explained**: creating add-ons into a catalog that has just lost most of its menu
would be building on sand, and 53 of 57 active products currently map to item
ids the catalog no longer contains.

The blocking behaviour was not wasted — it surfaced a real catalog gap before it
could become a wrong ticket. It was the wrong *response* to the gap, because no
mapping exists to recover with. Deploying `lazywait-sync`, writing mapping rows
and creating add-ons in the vendor catalog are each separate §5 actions.

## 18. `a5d5cb7`'s commit message describes work it does not contain — one decision open

**Status:** OWNER DECISION — recommendation below. The ledger contradiction this
section originally led with is **resolved**; only the commit-message question
remains.

On 2026-08-24 two agent sessions held branch
`claude/correct-migration-actor-attribution-20260824` at the same time. One
narrowed it after the owner asked for a split; the other worked from a stale
reading of the pre-split scope, which reached the squash message on `a5d5cb7` and
then the comment that closed the follow-up pull request as a duplicate of work it
did not contain. The mechanism and the rule that came out of it are in
[`CLAUDE.md` §15](../CLAUDE.md) — this register carries only what still needs a
decision.

**Resolved 2026-08-24 — the ledger no longer contradicts itself.**
[#243](https://github.com/mohammedali-770/SMA/pull/243) merged at 12:14:14 UTC as
`8ba24f2`. Verified by reading the default branch afterwards: §5 ledger rows
57–58, §27's `Applied` cell, §31's `By` column for migrations 2 and 3, §31's "Who
applied them" paragraph and §31's mechanism paragraph now **all** name a Claude
Code session (`session_01VXmTcJDSWXVD9qm7irPbpV`). The five-way disagreement this
section previously tabulated is closed, and a reader following the
cross-reference from row 57 now lands on a section that agrees with it. Evidence:
`git show 8ba24f2 --stat` (one file, 49 insertions, 25 deletions) and
`grep -n "repository owner" docs/MIGRATIONS.md` on the default branch, which no
longer returns those five locations.

**The open decision: what to do about `a5d5cb7`'s commit message.
Recommendation: leave it.** The squash message on `a5d5cb7`
describes §27/§31 changes that commit does not contain. Correcting it means
rewriting history on a protected branch, which [`CLAUDE.md` §1](../CLAUDE.md)
forbids outright and which is a far worse precedent than an inaccurate commit
message. The message is wrong, it is recorded as wrong in `CLAUDE.md` §15, and
#243's merge message states what actually landed. That is the cheapest honest
resolution. Raised here rather than fixed quietly because a future reader
diffing `a5d5cb7` against its own description will find the mismatch and should
find the explanation with it.

**No server-side control would have caught this, and none is proposed.** It was
not a gap in the rulesets listed in §5 of this file: required checks all passed,
the branch was not behind, review-thread and linear-history rules were satisfied.
Both pull requests were individually correct. The failure was an agent verifying
a claim against a stale description instead of against the merged diff, and the
mitigation is the rule in `CLAUDE.md` §15, not another gate. Adding a check that
cannot detect the failure it is named for would be worse than adding nothing.

If concurrent sessions on one branch become common, the cheap structural fix is
one branch per session rather than a new CI control — but that is a working
practice, not a repository setting, and it is not proposed as an action here.

## 19. After the 2026-08-25 variant application — two open actions

**Status:** OWNER DECISION ×2. Neither blocks ordering, and neither is urgent.
**Both Edge Function redeploys are done** — `lazywait-catalog` (v3) and
`lazywait-sync` (**v4** as of 2026-08-26), each on explicit owner approval; see
the closeouts below the table. What remains is bookkeeping and branch hygiene.

On 2026-08-25 the two variant migrations were applied and the Lazywait catalog
was imported, both on explicit owner approval. The menu is live for the first
time: **55 of 61 products active, 144 of 147 tiers**, prices 1.00–74.00 SAR.
Full record: [`MIGRATIONS.md`](MIGRATIONS.md) §32 and ledger rows 59–60.

| # | Action | Why it is still open |
| --- | --- | --- |
| 1 | Version-align rows 59 and 60 | Live history carries the apply-time stamps `20260825061046` / `20260825061502`, not the repository filenames. §9-D makes realignment a separate live history write with its own approval. Leaving it is legitimate; "repairing" it unasked is not. |
| 2 | Retire or reconcile the **16** importer-created branch rows | The live branch is mapped (see the closeout below), so this no longer blocks ordering. Sixteen inactive rows were created by the 2026-08-25 import and all sixteen remain: **15 still hold a real `lazywait_branch_id`**, and **one is the Nasserah twin whose mapping was cleared** when the live branch was re-pointed — that row was not deleted, so it must be counted here or it is tracked nowhere. None can take orders. Left in place deliberately: `branches` is FK-referenced by eleven tables, so deleting rows is destructive and needs its own decision. The twin is the safest candidate if one is ever removed — zero orders, no mapping, and an exact duplicate of the live branch — but it is still a deletion. |

**Closed 2026-08-25 — `lazywait-catalog` redeployed (version 3).** This was the
item with a timer on it: `lazywait_catalog_items.prices` had been rebuilt from
`raw` by SQL rather than written by the parser, so a pull against the old
deployed function would have rewritten all 147 rows with `price_excl_vat: null`,
the importer would have read 0, and every product would have gone inactive at
price 0 — the exact failure that kept the menu empty for months. The deployed
parser now writes that field itself, so a pull converges instead of collapsing.

Verified rather than assumed: the deployed bundle was read back and compared by
SHA-256 against the default branch **as it stood on 2026-08-25**, and all six
files were byte-identical then — `lazywait-catalog/index.ts` plus
`_shared/cors.ts`, `_shared/supabaseClient.ts`, `_shared/secrets.ts`,
`_shared/lazywait.ts` and `_shared/lazywaitCatalog.ts`.

**That is no longer true of `_shared/lazywait.ts`, deliberately.** PR #264 added
`posLineName`, two columns to `ORDER_ITEM_SELECT` and the `mapOrderItemRows`
composition on 2026-08-26, and that module was redeployed with `lazywait-sync`
v4 the same day. `lazywait-catalog` was **not** redeployed, so its v3 bundle
still carries the pre-#264 copy: 40 533 bytes against 42 221 in the repository
at that moment, differing in exactly those three hunks and nothing else (read
back and diffed 2026-08-26).

**Updated 2026-08-26 (afternoon) — the gap widened by one more change, and the
reasoning is unchanged.** `lazywait-sync` was redeployed to **v5** carrying the
comped-ticket label (PR #269), so `_shared/lazywait.ts` in the repository and in
`lazywait-sync` is now sha256 `ec5f8238…` / 43 797 bytes, while
`lazywait-catalog` v3 still holds `8df5ea74…` / 42 221 bytes. The catalog
function imports only `lazywaitFetch`, `resolveLazywaitBaseUrl` and
`LazywaitConfig`; the comp label lives in `buildCreateOrderPayload`, which it
never calls, so this second hunk is as inert as the first.

The skew is inert and the owner chose on 2026-08-26 to leave it. `lazywait-catalog/index.ts`
imports only `lazywaitFetch`, `resolveLazywaitBaseUrl` and `LazywaitConfig` —
none of which #264 touched — so no code path this function executes differs. The
alternative was a six-file, ~68 KB redeploy carrying a 42 KB regex-dense module
through a tool parameter, for zero behavioural gain; folding it into the next
`lazywait-catalog` deploy that has a real reason costs nothing and gets tested
against that reason.

**So: do not read the byte-identity claim above as current, and do not "fix" the
skew on its own.** The next redeploy of this function clears it automatically.
`verify_jwt` stays `true` and the admin `is_admin()` gate is unchanged. Live menu
re-checked after the deploy and unmoved: 55 of 61 products active, 144 of 147
tiers, five categories, all 147 cached price entries carrying a net price.

**Closed 2026-08-25 — the live branch is mapped again, and this was breaking
ordering.** Found while reviewing what to do next, not by a report.

`branches.lazywait_branch_id` was **NULL on the only active branch** (Nasserah).
`buildCreateOrderPayload` returns `missing_branch_mapping` when the branch id is
absent, so the next pickup order placed would have been blocked and would never
have reached the kitchen. Three orders were blocked on exactly that reason on
23–24 July, right after that branch row was created; 31 orders synced later, so
a mapping existed at some point and was not present on 2026-08-25.

**The importer could never have fixed it.** `import_lazywait_catalog` matches
branches on `lazywait_branch_id` and *inserts* when it finds no match — it never
writes a mapping onto an existing row. That is why the 2026-08-25 import created
a **second, inactive "Nasserah"** carrying the real Lazywait id rather than
mapping the live one, and why the table went 25 → 41.

Fixed on explicit owner confirmation that Nasserah is the operating branch: the
active row now carries `0dDRHGE1hSBZjDvgg1bN` and the duplicate's mapping was
cleared so exactly one row holds that id. Verified before and after — dry run in
a rolled-back transaction first, then applied in one transaction: one active
branch with a mapping, one holder of the id, **40 rows before and after, none
created or deleted**.

The duplicate row itself was **not** deleted, only unmapped — see item 2 above,
which counts it. Clearing rather than deleting was deliberate (`branches` is
FK-referenced by eleven tables), but it does mean the import's 16 rows are all
still present: 15 mapped, 1 unmapped.

Two things worth carrying forward:

- **There is no unique constraint on `branches.lazywait_branch_id`** — only a
  partial btree index. Two rows *can* hold the same id, and the importer's
  `update … where lazywait_branch_id = …` would then write to both. Clearing the
  duplicate was therefore deliberate, not tidiness.
- The write was made as a **scoped `update`, not through `set_lazywait_mapping`**.
  That RPC requires `is_admin()` (role **and** AAL2) and for a branch it does
  nothing beyond a non-empty check and the same single-column update. Using it
  would have meant synthesising an admin session again, as the 2026-08-25 import
  did; a direct, guarded update avoids asserting an authentication that did not
  happen. Routine mapping edits should still go through the admin console.

**Closed 2026-08-25 — `lazywait-sync` redeployed (version 3).** A tiered order
now reaches the kitchen under the chosen tier's `price_id` instead of the
cheapest one's.

**The deploy was materially larger than "carry the tier's price_id", and that is
worth stating plainly.** The deployed worker was still the July build: its
bundled `_shared/lazywait.ts` was a ~150-line stripped variant of the repository's
870-line module. Redeploying therefore also shipped add-on/modifier support, the
per-item kitchen note, `menu_category_id`, the order-level `order_details`, the
CRM `customer_id`, the `customer_cell`/`country_code` phone split, and the
fail-closed base-URL guard. All of it was already merged and reviewed; none of it
was new code written for this deploy.

**No ticket's money moved.** Only a modifier carrying a real
`lazywait_addon_id` becomes an `addons[]` entry and is subtracted back out of
`price`. All three live modifiers are unmapped, so nothing is subtracted, the new
`addon_price_exceeds_item_price` block cannot trigger, and every line is charged
exactly what the July build charged. The visible change is that a customer's
heat-level choice now reaches the kitchen as `details` text instead of being
dropped. The fail-closed base-URL guard is likewise inert: `base_url` is set to
`https://apiv2-dev.lazywait.com/v1` and parses.

Verified before and after. Before: every column, grant and embed FK in
`ORDER_ITEM_SELECT` confirmed present, and each FK path **unambiguous** — two FKs
between the same pair of tables would make PostgREST reject the whole select and
block every order under a misleading `no_items`, exactly as a missing one would.
Zero orders were in flight. After: the deployed bundle was read back and compared
by SHA-256 — all five files byte-identical to the default branch — `verify_jwt`
still `false`, and a live POST with no `x-sync-secret` returned
`401 {"error":"unauthorized"}`, proving the bundle boots and the module graph
resolves without claiming an order or changing any state.

**The import ran under a synthesised admin context**, and that is recorded rather
than buried. `import_lazywait_catalog()` requires `is_admin()` — role **and**
AAL2 — and the session held `postgres` credentials with no JWT, so
`request.jwt.claims` was set to a real admin holding a verified TOTP factor. The
entitlement was genuine; the session assertion was not. It bypassed the AAL2
requirement added 2026-08-23, on explicit owner instruction. Routine imports
should go through the admin console under a real TOTP session.

**Closed 2026-08-26 — `lazywait-sync` redeployed (version 4): the chosen tier
now prints on the ticket.** The v3 deploy above put the correct `price_id` on the
line; it did not put the tier in the line's *name*, and the POS renders the name
we send rather than resolving `price_id` into a label. Ticket **#2 / invoice 19**
therefore printed "Chicken Wings" for an order placed as صغير — a ticket that
cannot tell a 7.00 Small from a 13.00 Large. `mapOrderItemRows` now composes the
name from the `order_items.variant_name_*` snapshots, so a ticket keeps naming
the tier the customer actually bought even after the catalog changes. Repository
record: PR #264.

**No money field moved and no provider behaviour changed** — the change is to two
name strings and to `ORDER_ITEM_SELECT`, which gains `variant_name_en` and
`variant_name_ar`. Both columns were confirmed present with an explicit
`service_role` SELECT grant **before** the deploy, because an ungranted column
makes PostgREST reject the whole select and would block every order under a
misleading `no_items`. Zero orders were in flight; `verify_jwt` stays `false`;
`Edge Function typecheck (Deno)` was green on the deployed commit first.

**Read back, and it did not match — which is the point of reading it back.**
Four of the five bundled files were byte-identical to the branch. `_shared/lazywait.ts`
was 42 221 bytes deployed against 42 224 in the repository. The gap was one line:
Supabase's deploy pipeline normalises Unicode escapes in stored source, so the
six-character escape the repository used for the em dash separator came back as
the single character it denotes. Runtime behaviour is identical — such an escape
inside a template literal is resolved when the module is parsed — and all three
functional changes arrived intact. The repository was then changed to write the
character directly, so the file is byte-identical to what is running
(sha256 `8df5ea74…`). A file that can never match turns the post-deploy hash
check into an argument each time, which is how a real mismatch eventually gets
waved through.

**The 0.00 half of this is FIXED (2026-08-27).** That ticket showed Subtotal, VAT
and Total all **0.00** on a cash order for 7.00, because no money field was sent
at all. Money is now sent, and it prints: ticket **#9** for SM-2026-000065 shows
`Subtotal 84.00 / VAT 10.96 / Total 84.00`, matching the stored order exactly.
See §22 and [`LAZYWAIT.md`](LAZYWAIT.md).

**The `** Non-Taxable` line flag is a separate question and is NOT settled by
that.** It suggests the POS may treat our lines as free text rather than catalog
references, which is about item mapping rather than order totals. It still wants
an answer from Lazywait with a ticket in front of them, not a guess from us.

**Decided and implemented 2026-08-25 (was open from PR #256).** The owner chose
both: a multi-tier product **opens a picker** rather than being added from the
card, and a tiered card reads **"from X"**. The cart no longer assumes a tier for
anyone — `needsChoice` routes the product to the detail screen, whose tier picker
already existed and was simply unreachable from the menu.

Two refinements the data forced, neither of them a departure from that decision:

- **"from" appears only when the tiers span a real range.** More than half of the
  multi-tier products price every tier identically — Kinza is six flavours all at
  2.00, Kids Meal eight at 15.00 — and "from 2.00" there advertises a cheaper
  option that does not exist. Those still open the picker, because Cola versus
  Pepsi is a real choice for the kitchen; they just do not claim a range.
- **The picker now preselects the cheapest tier, not `variants[0]`.** It seeded
  from the first tier by Lazywait `sort_order`, and on the live menu **14 of 27**
  multi-tier products have a first-by-sort tier that is not the cheapest — Fillet
  leads with "Spicy Fillet" at 15.00. The card would advertise one price and the
  screen would open on another. Card, picker and cart now all read
  `cheapestVariant`.

The invariant that survived unchanged: **the price charged may never exceed the
price displayed.**

## 20. After the 2026-08-26 comped-customer application — two open actions

**Status:** OWNER DECISION ×1 — one of the two is now done. Neither blocked
anything, because nobody is comped yet.

On 2026-08-26 the three comped-customer migrations were applied on explicit
owner approval, in filename order, one MCP `apply_migration` call per file with
read-only verification between each. Live history moved **109 → 112**; all four
redefined function bodies were hashed afterwards and are byte-identical to the
merged files. Full record: [`MIGRATIONS.md`](MIGRATIONS.md) §35 and ledger rows
65–67; behaviour in [`DISCOUNTS_CAMPAIGNS.md`](DISCOUNTS_CAMPAIGNS.md) Part 2.

**Applied, and dormant.** `comp_members` is empty, so no customer is comped and
every order still prices exactly as before. All 44 pre-existing orders were
verified unchanged. The feature goes live for a person the moment an
administrator adds them in **Finance → Comped Customers** — and from then on
every order that person places is free in full, delivery fee included, with
**no cap**. That was the owner's decision on 2026-08-26 and is recorded rather
than softened: one wrongly-added member is unlimited free food, bounded by
nothing downstream. A per-period cap would live on `comp_members` and needs no
reshaping to add.

| # | Action | Why it is still open |
| --- | --- | --- |
| 1 | Ship the app build | The checkout "Complimentary" line, the receipt line and the submit-time membership re-check ship with it. **Safe to ship now** — the two new `orders` columns exist as of row 65. Shipping it *before* that would have broken order history entirely, because `CUSTOMER_ORDER_SELECT` names them and PostgREST rejects the whole select when one column is missing. |
| 2 | ~~Redeploy `lazywait-sync`~~ | **DONE 2026-08-26 12:46 UTC — v4 → v5**, on explicit owner approval. `verify_jwt` unchanged at `false`. All five bundle files read back and hashed **byte-identical** to the merged repository, including the 43 797-byte `_shared/lazywait.ts`. Pre-flight was clean (0 pending, 0 syncing, 0 failed, no order in 30 minutes) so nothing was in flight. Boot proved live: an unsigned POST returned `401 {"error":"unauthorized"}` — the module loaded, read its config, found the trigger secret configured (a missing one answers 503) and refused at the constant-time compare without claiming an order. The cron then ran the new version at **12:47:00 and succeeded**. A comped ticket now carries the label. |

Version alignment for rows 65–67 is deliberately **not** listed as an action.
Live carries the apply-time stamps `20260826114717` / `20260826115025` /
`20260826115122` rather than the repository filenames, which is class B and
expected; §9-D makes realignment a separate live-history write with its own
approval, and leaving it alone is the correct default.

## 21. Comped customers by phone — APPLIED 2026-08-27 (closed)

**Why this exists.** The owner asked for a comp that starts from a phone number:
*"when the number of someone in comped customers enters the app, they should see
the prices as 0."* The panel's first live use had already shown why — a search
for `+966555000667` returned "No matching customers", correctly, because nobody
with that number had signed up, and there was no way to comp them anyway.

**Done.** All three applied on 2026-08-27 on the owner's explicit approval, one
`apply_migration` call per file, each named explicitly and verified before the
next was sent. Live history **112 → 115**:

1. `20260827090000_admin_search_phone_normalization.sql` → `20260827063613`
2. `20260827100000_comp_members_by_phone.sql` → `20260827063746`
3. `20260827110000_comp_erasure.sql` → `20260827064044`

Only 2 → 3 was a hard dependency (`…110000` reads a column `…100000` adds).

**The merge was checked first, and had not happened.** The approval to apply
arrived while PR #272 was still open; nothing was applied until it actually
landed (`47f18f2`) and each file was hashed against its merged copy. Record:
`docs/MIGRATIONS.md` §36, ledger rows 68-70.

**What the owner is approving.** A membership can be attached to a phone number
before that person has an account; it binds itself when Auth confirms the OTP.
The pricing functions are **not** redefined — `place_order` and
`compute_order_snapshot` are untouched, and the 18 cases that verified them on
2026-08-26 still pass. Account deletion now reaches the comp tables.

**What it does NOT include.** No Edge Function deploy. No payment or provider
change (§6 untouched). No Vercel or EAS action. No change to who is currently
comped — `comp_members` holds one deactivated row.

**Moyasar verified still absent afterwards:** zero `%moyasar%` functions, zero
matching history rows, `provider_name` still `tap` and still disabled. The §6
freeze is intact.

**Still open from §20:** the **app build**, which carries the checkout
"Complimentary" line, the receipt line and the submit-time membership re-check.
It is now the only remaining action for this feature — everything server-side is
live. Until it ships, a comped customer sees full price at checkout and is
charged 0.00: correct money, confusing screen.

## 22. Delivery orders reach the POS — APPLIED + DEPLOYED 2026-08-27 (one action open)

Both halves are **done**, on explicit owner approval, and both are verified:

| Action | Result |
| --- | --- |
| Apply `20260827120000_lazywait_delivery_sync` | Live version `20260827082634`, history **115 → 116** |
| Deploy `lazywait-sync` | **Version 6**, `verify_jwt: false` unchanged, ACTIVE |

The deploy went through MCP because the CI path is unusable: `deploy-functions.yml`
exists but `SUPABASE_ACCESS_TOKEN` has never existed — all four runs died at
"Access token not provided" — and §15 of this file recommends against creating it.

All five bundle files were read back from Supabase after deploying and hashed
against the merged default branch:

| File | Bytes | sha256 (16) |
| --- | --- | --- |
| `lazywait-sync/index.ts` | 26 674 | `28db3b1871ba2d55` |
| `_shared/lazywait.ts` | 48 228 | `65ba235077d51298` |
| `_shared/supabaseClient.ts` | 1 380 | `9c8d52e18d8ebf24` |
| `_shared/secrets.ts` | 1 373 | `c6a15f7f566b8afe` |
| `_shared/cors.ts` | 466 | `5262b16eb01ece21` |

All five byte-identical. This read-back is not ceremony: it caught a 3-byte
difference on the v4 deploy of this same function.

**Proven live.** SM-2026-000059 reached the POS as ticket **#3** at 10:15 UTC,
42 seconds after being placed, first attempt, no retries.

### What is still open

1. ~~**Q8 — look at a printed delivery ticket.**~~ **DONE 2026-08-27** — ticket
   #3 / invoice 24 inspected. **The POS does NOT render `delivery_address`.**
   `Order Type: Delivery` prints, but there is no address row anywhere on the
   ticket; the destination appears only in the `order_details` note. The
   duplication is therefore **load-bearing and permanent** — without it this
   ticket would have reached the kitchen with no destination. Detail:
   `docs/LAZYWAIT.md`.

   That ticket surfaced further items, lettered A to E below (corrected 2026-11-26; this said "three").
2. ~~**Apply `20260827130000_watchdog_delivery_coverage`** (§5, not frozen).~~
   **DONE 2026-08-27 10:40:53 UTC**, live version `20260827104053`, history
   116 → 117. R1 and R7 now cover paid delivery orders; verified afterwards with
   0 pickup filters left in the function, all nine in-body comment probes
   present, the money-path hashes unchanged, and cron run 26076 succeeding over
   11 rules. Detail: `docs/MIGRATIONS.md` §38.

### Opened by the first printed ticket (2026-08-27)

**A.** ~~Redeploy `lazywait-sync` to pick up the address dedupe.~~ **DONE
2026-08-27 — `lazywait-sync` v7**, `verify_jwt: false` unchanged, all five
bundle files read back from Supabase and byte-identical to `c4b46c1`
(`index.ts` `f2519f446a63ecd8`, `_shared/lazywait.ts` `4cc51dfe59c8b538`, the
three other shared files unchanged from v6).

Why it was needed: the dedupe merged in `c4b46c1` at 10:40 UTC, but the running
worker was **v6, deployed 08:40** — before the fix existed. SM-2026-000059's
saved address has identical `label` and `description`, which is why its ticket
printed the address twice inside one note line. The next delivery order will
print it once.

**B. Report the Arabic reversal to Lazywait — vendor bug, not ours.** The
printed ticket reverses Arabic word order, including in **the shop's own header
and tagline**, which this repository never sends (`الناصرة ،ثابت بن حسان شارع`
for `شارع حسان بن ثابت، الناصرة`; `الموحد رقمنا على اتصل` for
`اتصل على رقمنا الموحد`). Their receipt renderer is not applying the Unicode
bidirectional algorithm. The header is a clean repro that does not involve our
integration. **Do not work around it by pre-reversing our text** — it would
break when they fix it and be wrong in every other surface that reads the field.

**C.** ~~Decide what money to send to the POS (Q9).~~ **DECIDED AND BUILT
2026-08-27**, on the owner's approval. Ticket #3 printed
`Subtotal 0.00 / VAT 0.00 / Total 0.00` for a **cash** order really worth
**28.00**, with the lines showing 23.00 and 5.00 — a driver had no idea what to
collect.

**The ticket answered its own question.** The blocker was not knowing whether the
POS computes or displays; sending nothing and getting `0.00` while the lines were
visible proves it **displays**. So subtotal / discount / tax / total /
order_delivery_fee are now copied **verbatim** from the order snapshot — no
recomputation, no new rounding, the same numbers as the customer's receipt.
`tax_percentage` and `is_paid` stay unsent, for reasons recorded in
`docs/LAZYWAIT.md`.

**Deployed** 2026-08-27 in `lazywait-sync` **v8** — read back and hash-verified
byte-identical to the merged branch — and **confirmed on printed paper the same
day**: ticket **#9** for SM-2026-000065 shows `Subtotal 84.00 / VAT 10.96 /
Total 84.00` against a stored total of 84.00 and `vat_amount` 10.96. Q9 is
closed. See the deploy table at the end of this section.

No schema change was required: `claim_lazywait_sync_batch` returns `SETOF orders`,
so the worker already had every money column.

### One consequence worth stating

With the watchdog migration applied, **`20260824100000_moyasar_payment_provider`
is now the only unapplied migration in the repository.** An instruction like
"apply the outstanding migrations" therefore has exactly one possible target, and
that target is the frozen one (§6). Name the file explicitly, always.
*(As of 2026-08-27. Superseded 2026-11-26, F-DOW-01-027: the owner chose Moyasar on
2026-11-11 and §47.2 is the step that applies that file; the freeze text in §6 is
kept as history. The rule to name the file still stands.)*

**D.** ~~Deploy `order-intake`.~~ **DONE 2026-08-27 — version 5**,
`verify_jwt: true` unchanged (matching `config.toml`). The immediate POS sync
kick was gated to pickup, so delivery orders waited for the once-a-minute cron
(measured 17.8-44.6 s, all first-attempt successes). The branch number should now
reach the confirmation screen in a second or two.

**E.** ~~Decide the `received` push copy — still not honest.~~ **DECIDED AND
BUILT 2026-08-27.** The owner chose accuracy over immediacy: *"I prefer the
accurate and little slow option."*

`order-intake` no longer pushes at all. The POS outcome owns the customer's first
message — `pos_confirmed` on success, `pos_retrying` / `pos_confirmation_required`
/ `pos_failed` otherwise — and `pos_confirmed` now fires on **every** success
rather than only after a prior failure.

**Building it uncovered a live gap worth its own line.** Those four messages were
enqueued into `notification_log` as `kind='pos_sync'`, `push-dispatch` had a
complete action to send them, and **nothing connected the two** — no cron, no
trigger, no caller. Zero such rows had ever existed, because no sync had ever
failed and `pos_confirmed` was gated behind a failure. The first real POS failure
would have been met with silence. `lazywait-sync` now drains that queue every
run, and on the happy path within the same invocation `order-intake` triggers, so
the customer hears in a second or two.

**Customer copy corrected in the same change.** `pos_retrying` and
`pos_confirmation_required` used to end "Please do not place another order." /
"فضلاً لا تنشئ طلبًا جديدًا." Intended as *do not duplicate this one*; read as
*do not order from us again*, which is the worst thing to say at the moment
something has gone wrong. Both now say "no need to place it again" alongside what
we are doing about it. **This adds `push-dispatch` to the deploy list.**

**Deployed** 2026-08-27 — `lazywait-sync` v8, `order-intake` v5, `push-dispatch`
v5, in that order. Versions and verification are in the deploy table at the end
of this section; they are not restated here, because restating a status in three
places is what let this document contradict itself in the first place.

The order was not incidental. `lazywait-sync` and `order-intake` are two halves
of one change and deploying either alone was wrong in a different way:
`order-intake` first would have removed the push with nothing yet replacing it,
leaving silence; `lazywait-sync` first sends `pos_confirmed` while the old
`received` still fires, giving two pushes. Noise is the recoverable failure, so
the worker went first and the gap was under a minute.

### The three deploys, 2026-08-27

All on explicit owner approval, in the order below — which was chosen, not
incidental.

| # | Function | Version | verify_jwt | Carries |
| --- | --- | --- | --- | --- |
| 1 | `lazywait-sync` | **8** | false | order totals + the `pos_sync` drain |
| 2 | `order-intake` | **5** | true | the latency fix, and no premature push |
| 3 | `push-dispatch` | **5** | false | the reworded failure messages |

**Why that order.** `lazywait-sync` and `order-intake` are two halves of one
behaviour and deploying either alone is wrong in a different way: `order-intake`
first removes the push with nothing yet replacing it — a window of **silence**;
`lazywait-sync` first sends `pos_confirmed` while the old `received` still fires
— a window of **two pushes**. Noise is the recoverable failure, so the worker
went first. The gap was under a minute.

`push-dispatch` is independent: it only carries wording, and the message that
fires on the happy path (`pos_confirmed`) was not among the strings changed.

**Verification.** `lazywait-sync` was read back from Supabase and hashed against
the merged branch — all five bundle files **byte-identical**
(`index.ts` `a9d277a2f8d0ed6e`, `_shared/lazywait.ts` `d1068f393a1a48e9`, the
three other shared files unchanged). `order-intake` and `push-dispatch` were read
back in full and reviewed, and their platform bundle hashes match between deploy
and read-back; they were not hashed against the repository the way
`lazywait-sync` was, because their read-backs returned inline rather than to a
file. Worth knowing which of the three carries the stronger proof.

`lazywait-sync` v8 has returned 200 on every cron tick since (11:50 onward), so
the new drain boots and runs clean.

### Proven end to end by SM-2026-000065 (ticket #9), 2026-08-27

Four things no deploy could establish were confirmed on one live delivery
order — two of them by the owner reading the printed ticket.

| Claim | Result |
| --- | --- |
| The ticket shows the right total | **Yes.** `Subtotal 84.00 / VAT 10.96 / Total 84.00`, against a stored total of 84.00 and `vat_amount` 10.96 (`84 × 15/115` to the halala). Line items sum to the subtotal, so the ticket is internally consistent. |
| The branch number arrives in a second or two | **8.1 s**, first attempt, zero retries. Placed 18:19:38, at the POS 18:19:46 — **before** the 18:20:00 cron tick, so this was the synchronous kick and not the backstop. |
| Exactly one push, and only once the POS has it | **Yes.** One `pos_sync/pos_confirmed`, `targeted 1 / sent 1 / failed 0`, **3.6 s after** the POS accepted the order. No `order_status/received` row exists. |
| The address prints once, not four times | **Yes.** This order's saved address still has `label` = `description`, so the dedupe was genuinely exercised, and the DELIVER TO line carries it once. |

**The push fix is visible as a sign change**, which is the clearest evidence in
the whole record:

Both columns are measured against `orders.synced_at` — the moment Lazywait
accepted the order. **Enqueued** is `notification_log.created_at`, **sent** is
`updated_at` after the dispatcher finished.

| Order | Push | Enqueued | Sent |
| --- | --- | --- | --- |
| SM-2026-000059 | `order_status/received` | **−39.5 s** | **−38.7 s** |
| SM-2026-000060 | `order_status/received` | **−29.8 s** | **−28.7 s** |
| SM-2026-000061 | `order_status/received` | **−16.2 s** | **−15.5 s** |
| SM-2026-000062 | `order_status/received` | **−42.8 s** | **−42.1 s** |
| SM-2026-000063 | `order_status/received` | **−20.7 s** | **−19.8 s** |
| SM-2026-000064 | `pos_sync/pos_confirmed` | **+0.2 s** | **+5.3 s** |
| SM-2026-000065 | `pos_sync/pos_confirmed` | **+0.2 s** | **+3.6 s** |

The negative numbers are the defect the owner reported: "we sent it to the
kitchen" reaching the customer up to 42.8 seconds *before* the kitchen had
anything. The positive ones are the fix, carrying honest copy.

**Read the enqueued column for the guarantee, not the sent one.** +0.2 s is not
a race won by a fifth of a second. `record_lazywait_sync` writes the
`notification_log` row inside the **same transaction** as the state change, and
for `pos_confirmed` only when the authoritative post-update row — captured via
`RETURNING` — is `synced` with a usable ref. The ordering therefore holds by
construction, and would still hold if Lazywait took five minutes. The sent
figure varies with dispatcher latency and guarantees nothing. Every one of the
seven rows was `targeted 1 / sent 1 / failed 0` on `attempt_count` 1.

**`sent` means Expo accepted the ticket, not that a phone displayed it.**
`push-dispatch` counts `sent` on an Expo ticket returned `ok`, and it performs
no receipt polling — its own comment records that as a follow-up. So the
database cannot distinguish "Expo accepted it" from "the customer saw it", and
nothing here should be read as proof a notification was displayed. What *is*
proved is the ordering and the copy.

**One more limit worth stating: every order placed on 2026-08-27 — all fifteen
of them — belongs to the same customer account, on one device.** (Re-counted
live on 2026-08-31; an earlier revision of this paragraph said "eleven of today's
orders", which was the count at the moment it was written and undated, so it went
stale the same afternoon.) The pipeline is proved end to end; fan-out across a
varied device base is not exercised by any of this.

### A decision recorded rather than taken

Four delivery orders (SM-2026-000032, -000049, -000057, -000058) are parked with
the now-retired `delivery_schema_unconfirmed` reason and are `not_retryable`.
SM-2026-000058 was placed in the 40-second window between the migration landing
and the deploy, so the old worker blocked it. **None was re-driven**: that is a
§5 live write and would create a real kitchen ticket for food nobody is waiting
for. Leaving them parked is the current decision, reversible at any time.

## 23. `latency-probe` — KEPT 2026-09-03 (closed, deliberate)

**Status:** CLOSED by owner decision. No action outstanding. The slug is still
deployed, and that is the decision rather than a deferral of one.

**What it is.** A throwaway diagnostic deployed 2026-08-30 to settle whether the
within-region spread in PostgREST call latency was per-isolate connection setup.
It answered its question — the per-call cost is **bimodal**, roughly 120 ms
against 305 ms measured from IAD, and is **not** per-isolate setup — and that
result, with its warning not to carry the constants onto the order path, lives in
`docs/ORDER_CONFIRMATION_FLOW.md`. Its source left the repository the same day.

**Why keeping it is safe.** Verified live and read-only on **2026-09-03**:

| check | evidence |
| --- | --- |
| live body | `get_edge_function`: v2, `ACTIVE`, `verify_jwt: true`; one `Deno.serve` returning HTTP 410 with a fixed JSON string — **no database call, no secret, no outbound request** |
| database | **58 public base tables** scanned with each whole row cast to text — **zero** rows mention `latency` |
| scheduled callers | 7 `cron.job` rows, none invoke it; no `pg_proc` body names it |
| invocations | **0** in `function_edge_logs` across three consecutive 24-hour windows, 2026-08-31 → 2026-09-03 |
| repository | no `supabase/functions/latency-probe/`, no `supabase/config.toml` stanza; across every ref and the whole object store the only mention was this section on 2026-09-03 (since then GO_LIVE_READINESS.md D8, BACKUP_RECOVERY.md and §37 mention it too, all pointing back here) |

**Why the original argument for deleting no longer applies.** It rested on two
things and both are discharged. The **security** reason is gone: the original
probe drove nine database reads per request for anyone holding the anon key —
`verify_jwt = true` does not make a function private, because the anon JWT ships
inside the mobile app — and replacing the body with the 410 stub removed that
surface completely. The **legibility** reason was the real one, and writing this
section answered it: the orphans found on 2026-08-19 were dangerous because they
appeared *nowhere*, and a slug the repository explains is not that failure.

What is left is cosmetic. As of 2026-09-03 there are **23 deployed functions
against 22 in `supabase/functions/`**, and this slug is the whole difference.

### The one consequence, so nobody rediscovers it

`.github/workflows/function-drift.yml` diffs the deployed set of names against
`supabase/functions/`. It will list `latency-probe` under *"Deployed but NOT in
the repository"* and exit 1. **That is the check working, not a fault.**

It cannot fire unprompted: that workflow lost its schedule on 2026-09-02 and is
`workflow_dispatch` only, and it exits at its first step without
`SUPABASE_ACCESS_TOKEN` — which §15 recommends against creating. If it is ever
armed, expect exactly this one name, read this section, and then either delete the
slug or allowlist it there. What must not happen is that it is treated as an
unexplained orphan and investigated from scratch.

### If you want it gone after all

Supabase dashboard → project `wxfmmnihidsdyemasstf` → **Edge Functions** →
`latency-probe` → **Delete function**. Nothing depends on it.

No agent session can do it — re-verified 2026-09-03 in a fresh container rather
than carried over: the Supabase MCP server exposes only `deploy`/`get`/`list` for
Edge Functions with no delete, the `supabase` CLI is not installed, and no
Supabase credential exists in the environment or on disk. That is now context
rather than a blocker.

## 24. `orders` index cleanup — DONE 2026-09-02 (closed)

**Status:** COMPLETE. No action outstanding.

`20260902120000_orders_index_cleanup` was applied on **2026-09-02 12:37:37 UTC**
on explicit approval naming the target by version, in one MCP `apply_migration`
call. Live version `20260902123737`; history **122 → 123**.

Verified after the apply: `orders` index count **18 → 16** (exactly the two
intended, nothing else), the survivor `orders_lazywait_queue_idx` present and
valid, and — the check that actually matters — the live sync-queue predicate
still plans as `Index Scan using orders_lazywait_queue_idx`. `place_order` and
`compute_order_snapshot` hash identically before and after; Moyasar re-verified
absent; security advisors 0 ERROR. No function deploy was implied or performed.

Kept as one paragraph rather than deleted, because the entry it replaces was a
pending action and a reader arriving from `docs/MIGRATIONS.md` §42 or CLAUDE.md
§8 should find its outcome here rather than a gap. Full record: `MIGRATIONS.md`
§42 and ledger row 78.

---

## 25. `whatsapp-webhook` cannot accept a single Meta delivery report

**Status:** OWNER DECISION — configure it, or accept that delivery status is
never received.

Found on 2026-09-02 while verifying the `whatsapp-webhook` redeploy. An unsigned
`POST` to the function returns **503 `webhook not configured`**, not the 401 the
signature gate would give. The reason:

| provider row | `app_secret` | `webhook_verify_token` |
| --- | --- | --- |
| `whatsapp` (`meta_cloud`) | **absent** | present |

Key presence was read, never a value. The handler fails closed on a missing App
Secret — which is correct, and is why the condition is silent rather than
dangerous — so **every Meta delivery-status callback has been rejected with a 503
for as long as the row has been in this state.**

**This is pre-existing and was not caused by the redeploy.** The 503 branch is
byte-identical in the version that was running before.

**What it costs.** `whatsapp_message_logs` looks healthy at 30 rows, but every one
of those comes from the *send* paths (`whatsapp-send-otp`,
`auth-send-sms-whatsapp`) calling `record_whatsapp_message` directly. Nothing has
ever arrived from the webhook, so there is **no delivery, read or failure status
for any OTP ever sent** — you cannot currently tell whether a customer's login
code was delivered. The reliability fix deployed on 2026-09-02 (checking the RPC
result instead of ignoring it) is correct but unreachable until this is fixed: it
runs only after a valid signature.

### The action

Meta Business Manager → the WhatsApp app → **App Secret**, then set it in
Admin → Integrations → WhatsApp. That is a live secret write, so it is yours.

Then confirm: an unsigned `POST` should return **401 `invalid signature`** rather
than 503, and Meta's delivery reports should begin appearing in
`whatsapp_message_logs` with `message_type = 'status'`.

**Not urgent, and worth saying so.** Login works — the send path is unaffected and
customers receive codes. What is missing is the observability of whether they
did. Weigh it against the go-live checklist rather than treating it as an outage.

**On completion**, per the closeout rule below: delete this section, recording the
verification date and the 401-not-503 readback.

---

## 26. ~~The `ready` push tells delivery customers to come and collect~~ — CLOSED

**Status:** **DEPLOYED 2026-09-03** — `push-dispatch` **v6**, `verify_jwt: false`,
on explicit owner approval. The correction is live: a delivery customer passing
through `ready` is no longer told to come and collect.

### The defect

Delivery went live 2026-08-27. The server-authoritative ladder is
`preparing → ready → out_for_delivery → delivered`, so **every delivery order
passes through `ready`** — and `push-dispatch`'s `ready` body said, in both
languages:

| | before |
| --- | --- |
| en | *Your order is ready for pickup.* |
| ar | *طلبك جاهز للاستلام.* |

A delivery customer was told to come and collect, then contradicted minutes later
by `out_for_delivery` — "On the way 🛵". The in-app status label is neutral in
both languages ("Ready" / «جاهز»), so **the push was the only surface making the
claim.**

### The fix

`order_type` did not reach the copy selection at all — the order read selected
`id, customer_id, status`. It now also selects `order_type`, on the row that was
already being fetched: no extra round trip, and no new authorization surface
(service-role client, RLS already bypassed).

`ready` is the only status whose meaning differs by fulfilment, so it is the only
one that branches. *(True on 2026-09-03 and kept as that day's record. Corrected
2026-11-26, document audit F-DOW-01-020: the current `push-dispatch` also
branches `delivered`, with its own pickup copy `DELIVERED_PICKUP_COPY`
(`supabase/functions/push-dispatch/index.ts`), so `ready` is no longer the only
one.)* Pickup copy is **byte-identical** to what it was — this is
additive, not a rewrite of approved copy. Delivery now reads:

| | after (delivery only) |
| --- | --- |
| en | *Your order is ready and will be on its way shortly.* |
| ar | *طلبك جاهز وسيكون في الطريق إليك قريباً.* |

It deliberately promises no time and does not pre-empt `out_for_delivery`, which
is the message that actually announces departure.

### Why it is derived from the order row

`order-intake` (`index.ts:331-347`) records that the pickup-only assumption had
been written down in **five** separate places before delivery went live, and each
rotted independently. Deriving from `orders.order_type` — not-null,
`enum('delivery','pickup')` — is the version that cannot become a sixth. Reading
it from the request body would additionally let a caller choose which copy a
customer receives.

Pinned by `supabase/functions/_shared/pushReadyCopyWiring.test.ts`, a source-shape
tripwire in the `adminAuthWiring.test.ts` idiom — the handler ends in `Deno.serve`
and `STATUS_COPY` is not exported, so no test can execute this. Mutation-tested:
collapsing the branch, dropping `order_type` from the select, restoring "pickup"
in the delivery body, and quietly rewording the pickup body each fail it.

### The deploy, 2026-09-03

| Function | Version | verify_jwt | Platform bundle hash | Carries |
| --- | --- | --- | --- | --- |
| `push-dispatch` | **6** | false | `8128f6a6a42f2150` | the order-type-aware `ready` copy, and nothing else |

**Verified by read-back and hash, which is the stronger proof the 2026-08-27 table
noted v5 did not have.** All five bundle files were read back from Supabase after
the deploy and hashed against the merged default branch — every one
**byte-identical**:

| File | sha256 (prefix) | Bytes |
| --- | --- | --- |
| `push-dispatch/index.ts` | `e8dce499de93` | 33 883 |
| `_shared/cors.ts` | `5262b16eb01e` | 466 |
| `_shared/adminAuth.ts` | `5422065d9fa3` | 5 703 |
| `_shared/supabaseClient.ts` | `21e9e910f816` | 2 072 |
| `_shared/secrets.ts` | `c6a15f7f566b` | 1 373 |

That check exists because the deploy payload is transcribed inline: a hash match
is what rules out a silent corruption in 34 KB of source. **Before** deploying,
the live v5 `index.ts` was read back the same way and confirmed byte-identical to
the repository's *pre-change* file, so the only delta v5 → v6 is this change.

**Booting, and the JWT gate still off, proven without sending anything.** An
unauthenticated `GET` returns **405** `{"error":"Method not allowed"}` — the
handler's own first branch. A platform **401** would have meant `verify_jwt` had
regressed to `true`, which would break every service-role and admin call on this
function; the 405 proves the module parsed, `Deno.serve` is running, and the gate
is still `false`. The probe returns before `adminClient()`, so it read no data and
sent no push.

**The redeploy carried no drift, and that was checked rather than assumed.** v5
was deployed 2026-08-27; since then exactly one commit touched anything this
function imports (`_shared/adminAuth.ts` and `_shared/supabaseClient.ts`, via
#311) and **both edits are docblock-only — no executable code**.

**No push was sent to verify the new copy.** Nothing here exercised it: the first
delivery order to reach `ready` is what will. That is X5, and this deploy was
sequenced before it deliberately — rehearsing the lifecycle first would have sent
the wrong message to a real person.

### One thing is still open

**The Arabic is engineering-drafted and has not had a native read.** It was
flagged before the deploy and the owner proceeded, so it is a made decision rather
than an oversight — but «طلبك جاهز وسيكون في الطريق إليك قريباً.» is now live to
real customers on the strength of an engineer's draft. Worth ten minutes from a
native speaker; changing it later is another `push-dispatch` deploy, not a code
emergency.

---

## 27. A store reviewer cannot sign in (X1) — MECHANISM DECIDED 2026-09-03

**Status:** decided; **one Auth configuration action is open, and it is yours.**
No code change is required, and none was made — that is the finding, not a
shortcut.

### The problem

Authentication is WhatsApp OTP to a **Saudi mobile only**, enforced twice:
`SaudiPhoneInput` renders a fixed `+966` and sanitises to a 9-digit `5XXXXXXXX`,
and `phone.ts` accepts only `/^5\d{8}$/`. The send button is
`disabled={!isSaudiMobile(national)}`. An App Review tester in Cupertino cannot
type their own number, and cannot receive a WhatsApp code sent to a Saudi one.
Apple guideline **2.1** requires working demo credentials for anything behind a
sign-in wall.

### The decision: a Supabase Auth test-OTP number

Auth supports mapping a phone number to a fixed code. Supabase's own description:
*"When a test phone number requests an OTP, the Auth service skips SMS delivery
and accepts only the mapped code. Other phone numbers continue to use the real
SMS provider."*

That is exactly the shape this problem needs, and it is why no code changes.

### Why it needs no code — traced, not assumed

| Step | Behaviour with a test number |
| --- | --- |
| `sanitizeSaudiNationalInput` / `isSaudiMobile` | A test number in `5XXXXXXXX` form passes; the send button enables |
| `toSaudiE164` | Produces the canonical `+9665XXXXXXXX` both calls must share |
| `requestLoginCode` (`loginAvailability.ts:85`) | A thin try/catch around `signIn` — **no additional gate** |
| `auth.signInWithPhone` → `signInWithOtp` | Auth skips delivery for a test number |
| `auth-send-sms-whatsapp` hook | **Not invoked.** No WhatsApp message, no Meta template cost, and **no `otp_send_reservations` budget consumed** — the rate limiter shipped 2026-09-02 is untouched |
| `auth.verifyPhone` → `verifyOtp({type:'sms'})` | Accepts only the mapped code and returns a real session |
| `handle_new_user` on `auth.users` | Creates the `profiles` row **for a NEW user only** — it is an `after insert` trigger. On an UNUSED number the reviewer lands on a fresh `role = 'customer'` account; on an already-enrolled number they land in **that person's existing account** instead. Step 1 is what keeps this true |

**`phone.ts` deliberately does not narrow to today's operator prefixes** — its
docblock says a stale allow-list would lock out real customers as CITC allocates
new `5X` ranges. `phone.test.ts` already canonicalises on `+966512345678`, a `51`
number, so this breadth is pinned by existing tests rather than assumed.

### The action (yours, §5 — Auth configuration)

1. **Choose a DEDICATED, UNUSED number — and verify it is unused before mapping
   it.** Any `5XXXXXXXX` is accepted by the client, but which one you pick is the
   security decision in this whole section.

   **"A number you control" is not the same as "a number nobody has signed up
   with", and this step said the former until review corrected it (#326).** If the
   number already has an `auth.users` row, `signInWithOtp` signs the reviewer into
   **that existing account**. `on_auth_user_created` is `after insert on
   auth.users`, so it fires only for a NEW user — no fresh profile is created, and
   the reviewer inherits whatever that account already has.

   **This is not hypothetical here.** Measured live 2026-09-03: **4 of 9
   `auth.users` rows already carry a phone number.** A number you personally use is
   *more* likely to be one of them, not less — which is the opposite of what the
   old wording implied.

   Today all four are `role = 'customer'`, so the exposure is that person's **order
   history and saved delivery addresses**, published to App Review as a working
   login. It is not privilege escalation *today* only because no staff or admin
   account has a phone enrolled; if that ever changes, the same mistake reaches the
   admin console.

   **Verify before you map it.** Ask the database whether the number is free — a
   read-only query, and the only way to be sure:

   ```sql
   select count(*) from auth.users
   where regexp_replace(coalesce(phone, ''), '\D', '', 'g') = '9665XXXXXXXX';
   ```

   **Corrected 2026-11-26 (document audit F-DOW-01-001).** This query used to
   compare `phone = '+9665XXXXXXXX'`, with a leading plus. The repository's own
   migration records that GoTrue stores `auth.users.phone` WITHOUT a leading plus
   (`supabase/migrations/20260806120000_erasure_phone_normalization.sql`, lines
   15-23: "0 of 1 `auth.users.phone` values carry a '+'", measured 2026-08-06), so an
   already-enrolled number would not have matched, the count would have been 0, and
   the check would have approved exactly the number it exists to reject. The query
   above strips every non-digit from the stored value and compares digits only
   (write the number in the query as digits, no plus, no spaces), so it holds
   whichever shape the row has.

   **What the result means.** Zero: no `auth.users` row carries this number in any
   shape, so it is safe to use. **Any non-zero result means the number belongs to
   an existing account: pick a different number.** Run the same query once with a
   number you know is enrolled and confirm it returns 1; a check that has never been
   seen to return anything but 0 is not yet a check.

   **Not run live.** Whether hosted Auth really stores the number without the plus
   was not run against Production by this correction. It rests on the 2026-08-06
   measurement in the migration, one row. Confirm the shape with a read-only
   aggregate (the count of `auth.users.phone` values that do and do not start with a
   plus, no phone values read) on the owner's approval; the digits-only query above
   does not depend on the answer. If a reviewer number was already mapped using the
   old plus-prefixed query, re-run the new one for that number.

   Do not "clean up" an existing account to reuse its number — deleting a real
   customer to make room for a test login is a worse outcome than picking another
   number.
2. In the Supabase dashboard, **Authentication → Phone provider → test phone
   numbers**, map that number to a 6-digit code.
3. Sign in once on a device to confirm the pair works **before** submitting.
4. **Remove the entry once review concludes, and verify it is gone** — see below.
   **Superseded 2026-12-29, owner decision: the entry STAYS.** Asked after both
   stores approved 1.1.0, the owner said not to delete it, because more updates
   are coming and the reviewers should use the same details. The exposure
   described below is unchanged while it stays: the number and its code are a
   working login that can place real orders. The removal steps are kept for the
   day the owner retires the number.

### Removal is the control, and this section used to say something else

**This step read "Set an expiry" until 2026-09-03. That was wrong, and wrong in
a way that would have left a live credential enabled indefinitely.** Review
caught it on #326.

`SMS_TEST_OTP_VALID_UNTIL` is a **self-hosting** environment variable. Neither
hosted Auth guide documents a per-entry expiry on test phone numbers, and the
hosted **Email OTP Expiration** setting governs how long a *generated* OTP stays
valid — it does not expire a **mapped fixed code**. So the instruction pointed at
a control that probably is not in your dashboard, and demoted the thing that
actually works to a diary note.

**State the exposure plainly, because it is the reason this matters.** While the
entry exists, that phone number and code are a **permanent, reusable login** to
that account — no SMS, no WhatsApp, no second factor. The pair is also written
into the App Store Connect review notes, so it is not a secret in any meaningful
sense.

**Therefore:**

- **removal is the control.** When review concludes, delete the test-phone entry
  in Authentication → Phone provider;
- **verify it, do not assume it.** Attempt a sign-in with the same number and
  code afterwards and confirm it is refused. A deletion you did not check is a
  belief, not a control;
- **update the review notes** in App Store Connect at the same time, so a later
  submission does not ship a credential that no longer works — or worse, one that
  does;
- if your plan *does* expose a per-entry expiry, set it as well. Belt and braces,
  never the plan.

`docs/RELEASE_CHECKLIST.md` carries this as an actual checkbox — §8 creates the
entry, §11 removes and verifies it — because a step that lives only in prose is
a step that gets skipped.

**Do not put the code in this repository, a commit message, a PR description or a
test.** It is a password-equivalent for that account (§9). The *number* may be
recorded here if you want; the code may not.

### App Store Connect — review notes to paste

> This app serves customers in Saudi Arabia. Sign-in is by one-time code sent over
> WhatsApp to a Saudi mobile number, so a reviewer cannot use their own number.
>
> Please use the demo account below. It signs in with a fixed code and does not
> require WhatsApp or any SMS to be received.
>
> Phone: +966 5X XXX XXXX
> Code: XXXXXX
>
> Enter the phone number on the sign-in screen, tap send, then enter the code.
> Account deletion is available in-app at Profile → Delete account.

That last line is deliberate: it answers guideline **5.1.1(v)** in the same breath,
and the row it points at exists as of 2026-09-03 (X4).

**From the first build that carries guest browsing (added 2026-11-09), add this
line to the notes.** It answers the other half of 5.1.1(v), "let people use it
without a login". Do not add it to a build without that change, where it would be
false:

> The menu can be browsed, and a pickup branch chosen, without signing in. Sign-in
> is requested at checkout, for delivery, and on the Orders and Profile tabs.

### What was rejected, and why

- **App Review notes alone**, with a human relaying each code — reviewers work in
  another time zone and Apple commonly rejects under 2.1 when a code must be
  relayed. It also makes every re-review a manual event.
- **A build-flagged reviewer mode in the app** — a real authentication backdoor in
  production code. The risk is permanent; the benefit lasts one review.

### What this does NOT do

It does not make login work for anyone outside Saudi Arabia, and it is not a
fallback channel. **X7 is untouched**: WhatsApp remains the only real login path,
with no SMS fallback, and its Meta credential still needs checking.

---

## 28. Operations alert email dispatch (X3) — ONE STEP FROM CLOSED (2026-09-07)

**Status:** steps 1, 2 and 3 of four are **DONE**, all on 2026-09-07, each on its
own explicit owner approval.

- **Step 1** — `20260903120000_operations_alert_email_dispatch` applied
  **06:46:38 UTC** (live version `20260907064638`, ledger row 79).
- **Step 2** — `operations-alert-dispatch` deployed as **version 1**,
  **07:18:43 UTC**, `verify_jwt = false` matching `config.toml`.
- **Step 3** — the two Vault secrets created (**08:21:35** and **08:21:44 UTC**),
  then `20260903130000_operations_alert_dispatch_scheduler` applied **08:23:17 UTC**
  (live version `20260907082317`, ledger row 80). The `pg_cron` job
  `operations-alert-dispatch` now exists on `*/5 * * * *`.

**ONE action remains, and it is yours: enable `external_dispatch_enabled`.**
That is the step that actually starts mail.

**Amended 2026-11-11: that action now has two prerequisites**, §46 steps 3 and
4. Set `SMTP_ALLOWED_HOSTS`, then redeploy the dispatcher.
*Superseded 2026-11-26 (document audit F-DOW-01-009): both prerequisites are
DONE. §46 records "all four steps DONE" on 2026-11-18, with
`SMTP_ALLOWED_HOSTS` set and `operations-alert-dispatch` redeployed (v4 to v5);
`CLAUDE.md` records it at v9 since. They are no longer outstanding.*

**Nothing has been enabled and no alert has reached anyone.** The flag is still
false and the outbox still holds its same 136 rows with zero on the `email`
channel.

**The cron job runs every five minutes and does nothing — and that was watched,
not assumed.** The first real tick, run **218621** at **08:25:00 UTC**, finished
`succeeded` in **11 ms**; an HTTP round trip cannot happen that fast. Confirmed
anyway: `net._http_response` holds two rows in that window and both belong to
other schedulers (`lazywait-sync` and `account-delete-process`), so this job made
no outbound request at all. Calling the driver by hand returns `null` for the
same reason — the flag check comes before any Vault read or HTTP call.

So until the flag goes on, `INCIDENT_RESPONSE.md` §1b's named watcher is still
what actually tells you when something breaks.

**Before you flip it, know what happens.** Alerts at severity `critical` (the
default floor) start producing `email` rows; within five minutes the cron job
posts to the deployed function, which claims up to 20 and sends over the
already-configured SMTP credential. Recipients are derived live from admin
profiles — **there is one admin with an email address today**, so that is who
receives them. The measured baseline says this should be quiet: all six alert
states are currently `recovered`, and the only recurring signal self-clears
inside the evaluator's own interval.

This section header said **BUILT INERT 2026-09-03**, then **BASE MIGRATION
APPLIED**; the status said *"nothing has been applied"* and then *"nothing has
been deployed"*. Each is corrected as it happened rather than deleted, so the
sequence stays readable.

### Why

The alert engine has worked since 2026-07-23 and has never once reached a person.
Every row it has produced is `('in_app','recorded')` and stops in the database.
Read live 2026-09-03: six alert states, all `recovered`, and the only critical
incident on record — 2026-08-10, stranded orders plus platform health — was seen
by nobody until somebody opened the console.

`INCIDENT_RESPONSE.md` §1b is the launch-week answer and needs no code. This is
the durable one.

### What was built, and what it removes

v1 did not forget to dispatch; it refused to, in three independent places. This
removes all three **for the email channel only**:

| v1 interlock | v2 |
| --- | --- |
| `operations_alert_outbox_v1_dormancy` — external rows can never leave `blocked`/`cancelled` | replaced by `operations_alert_outbox_v2_dispatch`; `email` gains a lifecycle, **`whatsapp` and `push` keep the v1 prohibition** |
| both producers hard-code channel `'in_app'`, so no external row is ever created | they now also emit ONE `email` row — per event, not per language — gated on the flag, a configurable language and a severity floor |
| the settings RPC raises on any attempt to set `external_dispatch_enabled` | the refusal is lifted; the flag is settable and round-trips |

A fourth guard, the cron activation block in `20260723120000`, checks the v1
constraint **by name**. It lives in `do $$ … end $$;` anonymous blocks that ran
once at apply time and are not stored, so replacing the constraint cannot break
it. Verified before the migration was written rather than assumed.

**The severity floor defaults to `critical`, and that default is measured rather
than guessed.** `lazywait:sync_degraded` has opened and self-recovered inside the
evaluator's own 5-minute interval on all four occasions it has fired. Mailing
every warning would have sent eight emails for four non-events, and an alert
mailbox that cries wolf is worse than no alert mailbox.

**No recipient address is stored**, which was v1's stated property and is kept.
`operations_alerts_dispatch_recipients()` derives the list from admin profiles at
send time, so revoking somebody's admin role stops their alert mail in the same
act. There is **one** admin with an email address today.

### The four actions, in this order — step 1 is DONE

1. ~~**Apply the migration**~~ — **DONE 2026-09-07 06:46:38 UTC**, live version
   `20260907064638`, on explicit owner approval naming the target by version
   ("apply 20260903120000"), via MCP `apply_migration`, one call, that file only.
   Ledger row 79 in `MIGRATIONS.md`.

   **It changed nothing, and that was measured afterwards rather than assumed:**
   `external_dispatch_enabled` is still false, the outbox still holds its same
   **136** rows with **zero** on the `email` channel, and `place_order` /
   `compute_order_snapshot` hash identically before and after. Moyasar was
   re-verified absent immediately after — it sorts ahead of everything, which is
   exactly why the target was named by version. Supabase security advisors:
   **0 ERROR**, and no finding names any of the four new functions.

   **The riskiest part was cleared before sending, not after:** the new CHECK
   constrains `in_app` rows, and adding a CHECK to a populated table fails if any
   row violates it. All 136 live rows were counted through both new predicates
   read-only first — 0 violations. The three replaced function signatures were
   also compared against live first, because `create or replace` fails on a
   changed signature.

2. ~~**Deploy `operations-alert-dispatch`**~~ — **DONE 2026-09-07 07:18:43 UTC**,
   **version 1**, `verify_jwt = false` matching `config.toml`. The bundle is five
   files (the entrypoint plus `_shared/cors|adminAuth|supabaseClient|secrets.ts`),
   taken from the merged default branch at `b3daea4` and read back after
   deploying to confirm they match.

   **It sends nothing, and that was tested rather than asserted.** Three probes,
   none of which writes anything: `GET` → **405** (the module loaded and
   `Deno.serve` is running, so the imports — including the external denomailer —
   resolved); unauthenticated `POST` → **401** (the admin gate refuses); `POST`
   carrying a scheduler header → **500 `signature check failed`**.

   **That third result is the point of deploying before applying
   `20260903130000`.** The signature RPC lives in that migration and does not
   exist yet, so the scheduler branch **fails closed** — it does not fall through
   to the admin gate, and it cannot be talked into running. Doing it the other
   way round would have been worse: applying the scheduler first creates a cron
   job POSTing every five minutes to a function that does not exist.

   Verified after deploying: flag still false, outbox still 136 rows with zero on
   the `email` channel, zero rows `processing`, zero claim tokens, money-path
   hashes unchanged, Moyasar still absent.
3. ~~**Apply the scheduler, and create its two Vault secrets first**~~ — **DONE
   2026-09-07 08:23:17 UTC**, live version `20260907082317`, ledger row 80. The
   `pg_cron` job `operations-alert-dispatch` exists on `*/5 * * * *` and ticks
   harmlessly while the flag is false: `invoke_operations_alert_dispatch()`
   returns `null`, taking the early-return branch before any Vault read or HTTP
   request. How the secrets were created without anyone seeing one is below.
4. **Enable it** — set `external_dispatch_enabled` true. **This is the only step
   left, and the only one that actually sends mail.**

   **Two steps come first, added 2026-11-11 (§46 steps 3 and 4):** set
   `SMTP_ALLOWED_HOSTS` to the relay's name, then redeploy
   `operations-alert-dispatch`. The first is the only rule that refuses a
   relay name pointing into private space. The second matters because the
   only recorded deploy (v1, 2026-09-07) predates the SMTP guard, so the
   running dispatcher may not check the endpoint at all. *Superseded
   2026-11-26: both steps are DONE (§46, status 2026-11-18); the dispatcher was
   v4 before that deploy, not v1, went to v5 then, and is recorded at v9 in
   `CLAUDE.md`. Only the enable step is left.*

   **How:** admin console → **Alerts** tab → **Settings** → the **"External
   dispatch (email)"** checkbox. You must be signed in as an admin **with your
   two-factor step completed** — the RPC behind it requires AAL2, so an admin at
   AAL1 is refused with a two-factor message.

   **Corrected 2026-09-13 — this said "There is no service-role side door, by
   design."** The RPC has none; the *table* does. `operations_alert_settings` has
   RLS enabled with **zero policies**, which leaves it to `service_role`, and
   service role bypasses RLS — so a service-key holder can set the flag with a
   direct `UPDATE`. Nothing about your console path changed, and no agent session
   will take the other one (`CLAUDE.md` §8 states that as a standing rule). But
   the reason to click it yourself is **attribution**, not impossibility: a
   service-role write is indistinguishable in the audit trail from the same write
   by anyone else holding that key.

   **This was briefly impossible, and the note is worth keeping.** Until
   2026-09-07 the console rendered that control **disabled**, labelled
   "(disabled in this version)", under a caption reading *"no external dispatcher
   exists in this version; external delivery cannot be enabled even by admins."*
   Both were true of v1 and false the moment the dispatcher was deployed —
   `20260903120000` removed the settings RPC's refusal and nothing removed the
   front end's, so the backend was ready and the last step was unreachable. A
   test even pinned the disabled state, so the limitation had become
   self-enforcing. Review caught it on #332 and it was fixed on its own PR.

   The lesson generalises: **a test that pins a deliberate limitation has to be
   revisited when the limitation is lifted, or it quietly becomes the
   limitation.**

Order mattered, and it was followed: deploying before applying would have given a
function whose RPCs did not exist, and enabling before deploying would have queued
rows nothing drained. Steps 1, 2 and 3 landed in that order, so the cron job now
points at a function that is already live and whose RPCs already exist. **Only
step 4 is left.**

**Two housekeeping follow-ups the apply surfaced**, neither behavioural and
neither blocking:

- two `comment on function` descriptions set by `20260723090000` survived
  `create or replace` and now understate what the settings RPC permits (they say
  external dispatch "cannot be enabled in this version"). Nothing reads
  `pg_description` — no test, no console, no generator — so this is stale text
  with no consumer;
- the applied file's header calls it a "KNOWN LIMITATION" that
  `operations_alert_settings_safe()` will not return `dispatch_language` and
  `dispatch_min_severity`. That is wrong: the function is
  `select to_jsonb(p) - 'updated_by'`, a whole-row projection, so both columns
  surface already. The admin console's normalizer discards keys it does not
  model, so nothing breaks either way.

### Step 4 in detail — the invocation path

**This step used to be missing entirely, and step 3 claimed to be "the only step
that sends mail".** It was not: a repo-wide search for `operations-alert-dispatch`
found its definition, its `config.toml` entry, its test and these documents —
**no caller**. Enabling the flag filled the outbox and left it full. Review
caught it on #328; migration `20260903130000` closes it.

**DONE 2026-09-07.** The two Vault secrets were created at **08:21:35** and
**08:21:44 UTC**, and `20260903130000_operations_alert_dispatch_scheduler` was
applied at **08:23:17 UTC** (live version `20260907082317`, ledger row 80). `pg_cron` now calls
`invoke_operations_alert_dispatch()` every five minutes — the same cadence as the
evaluator, so an alert cannot sit undelivered longer than it took to notice.

### How the Vault secrets were created, because this section never said

This document listed **what** the two secrets are but never **how** to make one,
even though it had been done twice before (`account_deletion_*`,
`lazywait_sync_project_url`). That gap is why the question had to be asked. The
method, for the next time a scheduler needs one:

| Vault secret | Value |
| --- | --- |
| `operations_alert_dispatch_project_url` | the project's base URL, `https://<ref>.supabase.co`. **Not secret** — it is in every mobile and web client |
| `operations_alert_dispatch_secret` | 32 random bytes, hex. **Generated inside Postgres and seen by nobody** |

```sql
-- Public value, safe to type anywhere.
select vault.create_secret(
  'https://<ref>.supabase.co',
  'operations_alert_dispatch_project_url',
  'Base URL for the operations alert dispatch cron driver.'
);

-- The secret. Generated IN-DATABASE and passed straight into create_secret in
-- the same statement, so it is never selected, never returned and never crosses
-- the wire. Only the row UUID comes back.
select vault.create_secret(
  encode(extensions.gen_random_bytes(32), 'hex'),
  'operations_alert_dispatch_secret',
  'Trigger secret for invoke_operations_alert_dispatch. Never transmitted.'
);
```

**Do it this way rather than generating a value yourself.** A secret you create
by hand exists in at least two places that outlive the act — your terminal
scrollback and whatever you pasted it into. This one exists only inside Vault.
Nothing needs to read it: Postgres signs with it and Postgres verifies it.

**Verify without printing it:**

```sql
select name, length(decrypted_secret)
  from vault.decrypted_secrets
 where name like 'operations_alert_dispatch%';
```

`operations_alert_dispatch_secret` should be **64** characters — 32 bytes as hex.
The names must match exactly; the driver looks them up by name.

(The Dashboard also has a Vault UI under Project Settings if you prefer clicking,
but it cannot generate the value in-database, so you would be back to handling
the plaintext yourself.)

**The secret never leaves Postgres — and the first version of this section said
so while it was false.** The driver put the decrypted secret verbatim in an
`x-alert-dispatch-secret` header, so the Edge Function received the plaintext on
every tick and could log or leak it exactly like the older `lazywait-sync` shape
this was supposed to improve on. Review caught it on #329.

What crosses the boundary now is a **signature**: the driver sends a random
nonce, a UTC timestamp and `HMAC-SHA256(nonce.timestamp)` taken under the Vault
secret, and `verify_operations_alert_dispatch_signature` recomputes it inside
Postgres. The value itself is never transmitted, so it cannot reach an Edge
Function log or request instrumentation, and the function cannot read it out of
Vault either. Stale requests are refused outside a 10-minute window.

**This changes nothing you have to do.** The same two Vault secrets, created the
same way. If you generated `operations_alert_dispatch_secret` already, keep it.

**Applying it before the secrets exist is safe.** The driver checks the master
flag first and returns without touching Vault, so the job ticks and does nothing.
Once enabled, a missing secret **raises** rather than returning quietly — silence
would look exactly like "nothing to send", which is the failure this subsystem
exists to prevent.

**Only after all four steps is X3 actually closed.** Until then
`INCIDENT_RESPONSE.md` §1b — the named human on a fixed schedule — remains the
real answer, and it stays worth keeping afterwards as the fallback for the case
where the dispatcher itself is what breaks.

### How to check it worked, without waiting for an incident

**After step 4 — not before.** `operations_digest_generate` then produces one
digest email per day. It cannot produce one earlier: `20260903120000` gates that
insert on `external_dispatch_enabled`, so while the flag is false the digest
still writes its `in_app` row and nothing else. This paragraph said "after step
3" until the steps were renumbered around the scheduler apply, at which point it
promised a signal that could not arrive.

To force a faster signal once the flag is on, lower `dispatch_min_severity` to
`warning` temporarily — a `lazywait:sync_degraded` warning historically fires
within days — and put it back afterwards.

### On completion

Record the applied version, the deployed function version and the read-back, and
close this section per the rule below.

---

## 29. Native Arabic read of the FOUR corrected legal documents (v2.1) and the loyalty UI copy

**Not blocking anything. It is here because the Arabic in question is now
BINDING, which the rest of the engineering-drafted Arabic is not.**

On 2026-09-08 **four** live documents were corrected in place to version 2.1 —
`offers_loyalty_terms`, `privacy_policy`, `delivery_pickup_policy` and
`allergen_food_notice`. Every correction was made in both languages. Detail and
evidence: [`LEGAL_DOCUMENTS_AUDIT.md`](LEGAL_DOCUMENTS_AUDIT.md), with the
loyalty specifics in [`LOYALTY.md`](LOYALTY.md) §7. The English is plain and
checked against the code. **The Arabic replacements are engineering-drafted and
have not had a native read.**

They were published rather than held back deliberately: leaving the Arabic
stating something false while the English told the truth would have been the
worse of the two options, since the Arabic is what most customers read. The
trade is that the wording may be stiff or subtly off in a document a customer is
bound by.

What is wanted:

- a native Arabic speaker reads the corrected passages in all four live
  documents (Admin → Legal Documents) against the English;
- anything reworded is edited in the admin console, which is an ordinary admin
  write and needs no engineering;
- the same read covers the loyalty UI strings shipped in the five-part series —
  the pickup-only checkout note, the "you'll earn N points" line, the Profile
  expiry notice, and the campaign panel labels. Those are not binding, so they
  are the lower half of this item.

Related and still open: the delivery `ready` push Arabic (§26), which is the
other engineering-drafted string on a live customer path.

---

## 30. ~~OTP retention sweep~~ — APPLIED AND RUN 2026-09-08 (closed)

**Applied 2026-09-08 12:31:16 UTC**, live version `20260908123116`, on explicit
owner approval naming the target by version. Ledger row 81.

Verified after the apply: exactly one cron job with the canonical schedule and
command; the function callable by `service_role` only, not by `anon` or
`authenticated`; the money-path hashes identical; Moyasar still absent.

**CLOSED by running it, not by asserting the schedule.** Applying deleted
nothing, so on separate owner approval the sweep was executed once at
2026-09-08:

```
{"ran": true, "challenges_deleted": 3, "reservations_deleted": 0}
```

The three rows were from 10 and 21 July — two abandoned, one consumed — all
roughly two months past a five-minute expiry. **`otp_challenges` now holds 0
rows and 0 outside the window.** All six OTP functions intact; `profiles` (9),
`orders` (71) and `loyalty_transactions` (111) untouched, so the sweep reached
nothing it should not.

**Stated precisely, because this item was closed once already on weaker
evidence:** the function is proven against real data, the job is registered and
`active`, and pg_cron is demonstrably working (470 successful runs across seven
other jobs in the surrounding two hours). **The sweep's own first scheduled tick
is 2026-09-09 00:40 UTC and has not been observed.** Nothing depends on it — the
data is already inside the window — but it is not the same as having watched it
fire.

**It was briefly marked closed on the strength of the apply alone**, and review
caught that on #342: the completion criteria below had been written two commits
earlier and were not met. Recorded rather than quietly fixed, because it is the
same shape as the errors the legal-document audit was created to find. A cron job
that exists is not a cron job that works — §28 of this file learned that when a
dispatcher shipped with no caller at all.

The section below is kept as the record of why it was needed.

---

**This was the one outstanding inaccuracy in the whole legal set.**

`privacy_policy` says, under HOW LONG WE KEEP IT: *"Verification codes: a short
period, then deleted."* Nothing deletes them on a schedule. `otp_challenges`
holds rows going back to **10 July**, carrying `phone_e164` and `ip_hash`; the
only thing that ever removed them was account deletion.

The wording was deliberately **not** softened to match — the policy states the
right intention, and lowering a retention promise to fit the code is the wrong
direction. The fix is
`supabase/migrations/20260911120000_otp_retention_sweep.sql`, which adds
`purge_expired_otp_records()` and a daily `otp-retention-sweep` cron job at
00:40 UTC.

**What applying it does:** deletes `otp_challenges` rows more than 24 hours past
their own expiry, and `otp_send_reservations` rows older than two days — the
identical rule `otp_reserve_send` already applies per phone, so the login rate
limiter cannot be affected. Both bounds are asserted by the migration's own
verification block and mutation-tested.

**What it does not do:** it touches no order, payment or loyalty data, and
redefines neither money-path function.

Applying it is a §5 action. Name the target by version: `20260911120000`.

### On completion

Record the applied version and the first cron run, and confirm the oldest
remaining `otp_challenges` row is inside the window.

---

## 31. Ship the data export as a FILE, not share text (next native build)

**Not blocking, and the current behaviour is honest rather than broken.**

`export_my_data()` and its Profile screen (A6, PR #343) hand the customer their
data through React Native's core `Share` as message text. That was chosen so the
feature would not be trapped behind a native build: `expo-file-system` and
`expo-sharing` are not installed, and adding either is a new native module.

**The limit is real and review found it.** On Android the share text travels in
an Intent extra across Binder, whose transaction buffer is roughly 1 MB and is
shared with everything else the process is doing. A large export can therefore
fail — sometimes silently — and it fails for exactly the customers with the most
order history, who are the ones most likely to be exercising a data request.

The code refuses above **256 KB** and tells the customer to contact support,
which converts a silent platform failure into an explicit one with a route out.
A realistic export today is tens of kilobytes, so this should bite rarely — but
"rarely" is not "never".

What is wanted, when a native build is being cut anyway (the same build that
ships A6 and B1):

- add `expo-file-system` and `expo-sharing`;
- write the JSON to a cache file named from `exportTitle()` and share the file
  URI instead of the message body;
- delete the 256 KB guard and its tests, or keep them as a fallback for web.

Until then the guard stays, and the readiness row says so rather than implying a
download exists.

---

## 32. CLOSED 2026-09-09 — loyalty terms corrected to v2.2

**Closed by publishing `offers_loyalty_terms` v2.2 at 07:56:15 UTC**, on explicit
owner approval ("update the loyalty terms to v2.2"), effective 9 September 2026,
active, both languages. All three items below are answered:

1. **EARNING — "eligible" is now defined:** *"Points are earned on PICKUP orders
   only. A delivery order does not earn points."*
2. **REDEEMING — the missing caveat is in:** *"Points can be spent on PICKUP
   orders only. They cannot be used on a delivery order."* This was the
   misleading half, not merely the incomplete one.
3. **The advance-notice promise — answered honestly rather than papered over.**
   Notice was **not** given in advance, because the rule went live at the instant
   the migration applied and there was no window in which to give it. The
   customer document does not claim otherwise. Real exposure was nil and
   measured: 5 accounts hold points (5 409 total), all owner test accounts, and
   delivery has been redeemed against **zero** times, ever. If you want
   belt-and-braces, `app_settings.loyalty_pickup_only` turns the rule off with no
   migration, notice can be given, and it can be re-enabled after — say the word.

v2.2 went further than this item asked and also covered per-item exclusion and
campaign multipliers, so those two switches are terms-ready before first use
rather than after. **Expiry is only partly covered — see §33.**

Verification, wording decisions and the byte-exact revert path:
`docs/LOYALTY.md` §7. Method note: `docs/LEGAL_DOCUMENTS_AUDIT.md`.

**The sequencing lesson, kept because it will recur.** `docs/LOYALTY.md` §7 says
*terms first, switch second*. Pickup-only defaults ON, so applying the migration
WAS the change — there was no later toggle to wait for, and the terms therefore
had to be published **before** the apply. They were published after. It cost
nothing here only because there are no real customers yet.

### The original item, kept for its reasoning

**Raised 2026-09-09, the moment `20260907120000_loyalty_pickup_only` was applied.**
Loyalty is pickup-only in Production: a delivery order neither earns points nor
may redeem them. `legal_documents.offers_loyalty_terms` v2.1 (effective
2026-09-08, active) **mentions neither pickup nor delivery.**

The two halves are not equally exposed, and the distinction is the point.

**Earning is covered, narrowly, by a hedge.** The document says *"You earn points
on the value of **eligible orders**"* and *"points are added automatically on
eligible orders"* — and never defines "eligible". That is the hook a channel rule
hangs on, so the sentence is incomplete rather than false.

**Redemption has no such hedge, and is now misleading.** The document says:

> You choose whether to use your points on an order. When you do, your whole
> available balance is applied, up to the value of the order.

No channel caveat. A customer with a balance who reaches checkout on a delivery
order will find they cannot redeem, and the terms told them they could.

**A second clause is worth reading before deciding how to fix it.** Under CHANGES
TO THE PROGRAMME the document promises: *"Where a change reduces the value of
points you already hold, we will announce it in the app in advance and give you a
reasonable period to use them."* Restricting where a balance may be spent is
arguably such a change. It was not announced in advance, because the apply is
what made it true.

**Real exposure is currently nil, and that is why this is a correction rather
than an incident.** Five accounts hold points (5 409 total, largest 1 945), across
71 orders — the owner's own testing. Delivery has been redeemed against **zero**
times, ever. Fixing the wording before real customers arrive costs nothing;
discovering it afterwards would.

**Why it is yours and not mine.** Editing `legal_documents` is a live Production
write under §5, and the wording is a commercial and legal choice — whether to
state the rule plainly, define "eligible", and whether the advance-notice clause
needs honouring — not an engineering one.

**What needs to change, both languages, as v2.2:**

1. EARNING — define eligible: points are earned on **pickup** orders only.
2. REDEEMING — the missing caveat: points may be redeemed on **pickup** orders
   only.
3. Decide whether the advance-notice promise applies, and if so how it is met.

**Updated 2026-09-09 — a SECOND item is now queued behind this same correction.**
`20260909120000_loyalty_expiry` is applied, so points expiry exists as a
mechanism. It is **off**, nothing is scheduled, and applying it expired nothing —
but the terms say nothing about expiry at all, and the same CHANGES TO THE
PROGRAMME clause promising advance notice applies with far more force to a reset
that zeroes a balance than to a channel restriction. **Expiry cannot be switched
on until the terms cover it**, which means v2.2 should settle both questions at
once rather than being revised twice. `docs/LOYALTY.md` §4.

The engineering side is ready: `app_settings.loyalty_pickup_only` turns the rule
off and restores the previous behaviour exactly, with no migration, if you would
rather correct the terms first and re-enable after.

---

## 33. Loyalty terms v2.2 — two follow-ups, one of them blocking expiry

**Opened 2026-09-09, when v2.2 was published.** §32 is closed; these are what it
did *not* settle.

### 33a. The Arabic in v2.2 has not had a native read — NOT blocking

Same caveat as v2.1 and the rest of this series (§26, §29), but **v2.2 carries
more new Arabic than v2.1 did**: an entire new expiry section, a restructured
earning section and five new sentences, all engineering-drafted. It was published
rather than held so that neither language was left stating something misleading
on delivery — the English and Arabic say the same thing, and the risk is phrasing
rather than meaning.

What a reviewer should check, rather than reading it cold:

- **انتهاء صلاحية النقاط** — the new section. It must read as *"points do not
  currently expire, and if we introduce a date we will tell you in advance"*, not
  as an announcement that expiry is coming.
- **طلبات الاستلام فقط** in both the earning and redemption sections — the
  pickup-only rule is the whole point of the version.
- **وقد لا تمنح بعض الأصناف نقاطاً** — "may not", not "do not". Nothing is
  excluded yet and the stronger form would be false.

### 33b. Expiry is still NOT lawful to enable — BLOCKING

v2.2 removed one of three blockers. Publishing the expiry section means the terms
are no longer silent on the mechanism, and it starts the advance-notice clock.
**Two remain, and both are yours:**

1. **Give the advance notice.** The document promises *"we will announce it in
   the app in advance and give you a reasonable period to use them."* Publishing
   the promise is not performing it. A specific date must be announced, with a
   usable window, before the first reset.
2. **The acceptance question — counsel's call.** KSA guidance expects forfeiture
   terms to be accepted through a click-wrap mechanism. `legal_documents` carries
   a `requires_acceptance` flag, but **nothing records that a given customer
   accepted a given version** and nothing gates ordering on it. Building that is
   a schema change plus a checkout-flow change; it is not built, and
   `requires_acceptance` is still `false` on the live row.

Until both are done, leave `loyalty_expiry_enabled` off. The mechanism is applied
and proven inert (`docs/MIGRATIONS.md` ledger row 84); nothing degrades by
waiting.

## 34. ~~Privacy policy map sub-processor~~ — CLOSED 2026-09-16 (both steps done)

**`privacy_policy` v2.3 is live**, both languages, effective 2026-09-16. The
Mapbox line is gone, Google is named, and **Apple is named for the iPhone
reverse-geocode** — a sub-processor no version of this policy had ever disclosed.

The line now reads:

> Google, with Apple on iPhone — the map you use to choose a delivery location.
> Google draws the map and receives the coordinates of the point you pick.
> Turning that point into a street address is done by Google on the web and on
> Android, and by Apple on iPhone.

It follows the list's existing two-party pattern (`Expo, with Apple (APNs) and
Google (FCM) — …`) rather than inventing a shape.

**v2.2 lasted about half an hour and is recorded rather than erased.** *(Corrected
2026-11-26, F-DOW-01-014: "about half an hour" is the figure from before review
corrected this section; the timestamped figure given below is nine minutes, 07:40:34
to 07:49:39 UTC. The row timestamps were not re-read by this correction.)* It said
"the map **and address search** you use", which promised Google received
something customers cannot send it — there is no address search in either
customer channel. It also named only Google, missing Apple. v2.2 was live to the
app and to JavaScript-enabled web readers for that window, so it is a real
version and gets a real successor, not a silent in-place edit. Exactly one line changed in each
language and every other byte was verified identical before and after — the
replacement was dry-run first, with a hash of the rest of the document compared
across the edit.

**The open question this section posed is answered, and the section was wrong
about how.** It said `EXPO_PUBLIC_MAP_PROVIDER` "is not readable from a session".
It is: `eas-cli` is authenticated here, and `eas env:list --environment
production` returns `EXPO_PUBLIC_MAP_PROVIDER=google` with **zero Mapbox
variables** in that environment — so the Mapbox branch has no token and cannot
work even if it were selected. Native and web agree, so **Option A (Google only)**
was correct. *Recorded because the next session should reach for the CLI rather
than treat a hosted environment variable as unknowable.*

### CLOSED by v2.3 — the two wording defects v2.2 carried

**Found immediately after publishing v2.2, by an exhaustive read of the map code
that should have happened before.** Both are fixed in v2.3; they are kept here
because the shape recurs.

1. **"and address search" describes a feature the customer does not have.**
   `places.googleapis.com/v1/places:searchText` is called from exactly one place,
   `src/components/MapSearchBox.tsx:51`, which is the **admin console** — used for
   drawing delivery zones and editing branch addresses. Neither customer channel
   has an address search at all. The line promises Google receives something it
   does not receive from customers.

2. **On iPhone the reverse geocode goes to APPLE, and no version has ever said
   so.** `LocationPickerMap.tsx:188` calls `Location.reverseGeocodeAsync`, which
   is the **OS** geocoder — Apple's CLGeocoder on iOS, Play services on Android.
   Only the web path uses Google's own `Geocoder`
   (`LocationPickerMap.web.tsx:126`). So an iPhone customer's picked coordinate
   reaches Apple, and the policy names only Google.

**This was the same class of error v2.2 was published to fix** — a sub-processor
list that does not match the software — caught one layer down. **The lesson is
about ordering, not about maps: the code read that settles a disclosure belongs
BEFORE the write, not after it.** v2.2 was published on a drafted sentence and a
single decisive environment variable; the full read of the map code came
afterwards and found two things the draft had wrong.

**AN EARLIER VERSION OF THIS PARAGRAPH SAID "no customer has seen either
sentence". THAT WAS FALSE, and review caught it on #386.** Only the
**no-JavaScript snapshot** waits for a rebuild. Every other surface reads the
table live: `src/legal/main.ts` (the `legal_documents` fetch near its line 125, cited by line number as it stood in 2026-09) fetches `legal_documents` on page load, and
`apps/mobile/src/services/api.ts:238` queries the same table from the app. So
**v2.2 was customer-visible for the nine minutes it was the active row**
(07:40:34 → 07:49:39 UTC), to anyone who opened the legal screen in the app or
the legal page in a browser.

**The error is the same conflation this whole section is about** — treating "the
public page" as though it were the only reader, when the rebuild gap makes the
no-JavaScript snapshot the *only* surface that lags. Having just written that
distinction down, the next paragraph immediately forgot it.

**What is actually true.** The exposure was nine minutes, and v2.2 was still
strictly more accurate than the v2.1 it replaced — it named the processor that
receives the delivery pin instead of one that receives nothing. But "not urgent"
was the wrong conclusion to draw, and it was drawn from a false premise: a
known-inaccurate disclosure was live to real readers, not parked in a draft.

**The lesson stands and gets sharper.** The code read that settles a disclosure
belongs BEFORE the write. v2.2 went out on a drafted sentence plus one decisive
environment variable; the full read came afterwards and found two things wrong,
and those two things were briefly live. The rebuild gap limited the blast radius
to one surface, not to none.

**The drafted correction document has two further errors worth fixing before it
is used again:** it cites `apps/mobile/src/lib/googleMaps.ts`, which does not
exist (the real file is `src/lib/googleMaps.ts`, the admin loader), and it says
"both providers are compiled into both artifacts", which is false for the web
artifact — `LocationPickerMap.web.tsx` contains no Mapbox path at all.

**One thing this does NOT change: Option A was right, and was right under every
scenario the evidence permits.** No shipped customer artifact contains a Mapbox
token, so on Android the flag decides whether a map appears, not whether Mapbox
is a processor. Option B would have re-committed the exact defect being fixed.

### CLOSED: the rebuild ran, and the public page now serves v2.3

**This was the part that mattered for the store listings, and it was not a
formality.** Publishing the row corrected the database, the app and every
JavaScript-enabled web reader. It did not correct the **no-JavaScript snapshot**,
which is frozen at the last deploy: B7's prerender plugin is `apply: 'build'` and
bakes the documents into `legal.html` during `vite build`.

Measured on the deployed page immediately after publishing: still
`v2.1 · 2026-09-08`, still `Mapbox — the map you use to choose a delivery
location.`, byte-identical response size. **A store policy checker is exactly a
no-JavaScript reader**, so at that moment nothing had changed from Google's or
Apple's point of view.

**The rebuild ran on 2026-09-16, and it needed no new deployment path.** Merging
to the default branch *is* the Vercel production trigger — established by reading
the checks on the three merges that day, each carrying `Vercel=success`, rather
than by adding a second path, which §13 forbids. Merging #386 therefore both
recorded the publication and rebuilt the site.

**Verified on the artifact a store reads, not on the row.** Re-fetched from
`https://app.spicymeal.com.sa/privacy` with `<script>` stripped: `v2.3 ·
2026-09-16`, **zero occurrences of `Mapbox`** in either language, the
Google-and-Apple sentence present in both, build stamp `Published documents as of
2026-09-16`. The snapshot is served identically at every legal URL, so one fetch
covers them all.

**The general rule, which nobody had written down, survives its own closure:**
editing a `legal_documents` row does not reach a no-JavaScript client until the
site is rebuilt. B7 fixed "the legal page has no content without JavaScript" and
silently replaced it with "the content without JavaScript is whatever was true at
the last deploy". **A legal correction is two steps, not one**, and the second one
is the one a store sees.

### What closing it exposed — the document now contradicts itself about its date

**This was a new, live defect when written, and it is the direct residue of how the two
publications were made safe. Superseded 2026-11-26 (F-DOW-01-013): it is CLOSED —
§39 is "CORRECTED 2026-09-16", opened and closed the same day, and
`GO_LIVE_READINESS.md` A10 is marked corrected.** See `GO_LIVE_READINESS.md` **A10**, and §39 below
for the action.

The row's `effective_date` column is `2026-09-16`, and the page renders
`v2.3 · 2026-09-16`. The **first line of the body**, in both languages, still
reads `Effective date: 8 September 2026` / `تاريخ السريان: ٨ سبتمبر ٢٠٢٦`,
carried over from v2.1. A reader is given two effective dates for one document,
and the earlier one asserts that the Google-and-Apple disclosure took effect a
week before it was written.

**It is the only one of the nine active documents where the two disagree**, which
was measured rather than assumed — all eight others have a body date matching
their column.

**The cause is the safety discipline, which is why it is worth writing down.**
Each publication changed exactly one line and hashed the rest of the document,
masked at that line, to prove nothing else had moved. The body's own date line was
one of the bytes that check was guaranteeing had *not* changed. **The invariant
was right for a wording fix and wrong for a version bump whose date moves.** A
dated document keeps its date in two places and only one of them is a column;
a check that proves "nothing else changed" will defend the stale one.

### The original item, kept for its reasoning

**Opened 2026-09-10** by the go-live re-verification. It is the only live legal
statement found that the software does not match, and the URL it is served at is
the one going into both store listings.

`privacy_policy` v2.1 lists `Mapbox — the map you use to choose a delivery
location` in both languages. The shipped web bundle carries a **Google** Maps key
and **no Mapbox token** (`pk.` absent, `AIza` present), and `googleMaps.ts` uses
Google **Places** for address search. So a named processor receives nothing while
an unnamed one receives the customer's delivery coordinates — wrong in both
directions at once.

**Replacement text for both languages, plus the evidence and its limits, is in
[`docs/legal/PRIVACY_POLICY_MAP_PROCESSOR_CORRECTION.md`](legal/PRIVACY_POLICY_MAP_PROCESSOR_CORRECTION.md).**
Publishing is a §5 live write and stays yours.

**One thing to check first, because it decides which text to publish.** The
evidence proves the **web** channel. Both providers are compiled into both
artifacts, and the native build's `EXPO_PUBLIC_MAP_PROVIDER` is not readable from
a session. Read it in the EAS `production` environment: if it is `google`, publish
Option A; if it is not, publish Option B, which names both.

> **Superseded 2026-09-16.** That variable *was* readable — see the head of this
> section. It is `google`, so Option A was published.

The Arabic is engineering-drafted and carries the same caveat as §29 and §33a.
The English may be published alone if the Arabic must wait — a correct English
disclosure beside an unchanged Arabic one beats leaving both wrong.

### On completion

Bump to v2.2 with the publication date (a sub-processor change is substantive,
not a typo fix), update `docs/GO_LIVE_READINESS.md` A9, and close this item.

> **Done 2026-09-16, and the checklist above was one step short.** v2.3 is
> published, the rebuild has run, the public page is verified, and **A9 is ✅**.
> The step this checklist did not anticipate was the rebuild, which is exactly
> why it is now written at the head of this section. **The step it also did not
> anticipate was the in-body effective date**, which a version bump moves and a
> "nothing else changed" hash defends — that is §39, and it was still open when this was written (it was corrected
> the same day, 2026-09-16).

## 35. Native Arabic read of the corrected iOS location purpose string

**Opened 2026-09-10.** `apps/mobile/locales/ar.json` now carries a new
engineering-drafted Arabic sentence — the iOS permission prompt a customer reads
before granting location. It ships in the next native build.

It is short, it is user-facing at a permission moment, and it has never been read
by a native speaker. Fold it into the same review as §29 and §33a rather than
running a separate pass; the English it mirrors is in
`apps/mobile/app.json` under `ios.infoPlist.NSLocationWhenInUseUsageDescription`.

Not blocking: the previous Arabic was also engineering-drafted, so this is not a
regression — it is one more string on an existing list.

**Widened 2026-11-10 — read these with it, in the same pass:**

- **the location purpose string again**, rewritten to name every use: the
  nearest branches on the pickup tab, the delivery pin, and the checkout warning
  when the pin is far from where the customer is. `ar.json` and the English in
  `app.json`/`en.json` all changed;
- **the notification consent screen** (`apps/mobile/src/i18n/strings.ts`, keys
  `notifConsent*`): a title, two bodies (before the OS prompt, and the one-time
  notice), and four button labels. This is consent copy, so a wrong word here is
  a wrong statement about what the customer agreed to — it is the one item on
  this list worth routing to the PDPL consent review as well;
- **`notifPromosSub`**, the Profile subtitle, which used to say «فقط إذا اشتركت»
  ("only if you opt in") while offers were on by default, and now says they are
  on by default and can be switched off.

**Widened 2026-11-18 — marketing became opt-in (§10), so three of the strings
above were rewritten. Read the NEW text, not the 2026-11-10 one:**

- `notifConsentTitle` — «تحديثات الطلبات» ("Order updates"). It no longer
  mentions offers, because the grant no longer turns them on;
- `notifConsentBody` — «سنُعلمك عندما يكون طلبك قيد التحضير أو جاهزاً أو في
  الطريق إليك. أما العروض فتبقى متوقفة ما لم تفعّلها من الملف الشخصي ثم
  الإشعارات.» ("…Offers are off unless you turn them on in Profile ›
  Notifications.");
- `notifPromosSub` — «عروض من حين لآخر. متوقفة ما لم تفعّلها بنفسك.»
  ("Occasional deals. Off unless you turn them on.").

The notice keeps its 2026-11-10 body, and its title moved to a new key,
`notifConsentNoticeTitle`, carrying the old title text unchanged. This is consent
copy: the point to check is that «متوقفة ما لم تفعّلها» reads as "off unless you
switch them on", not as "paused" or "suspended".

**Widened 2026-11-12 — four console messages and one manual section, same pass.**
These are staff-facing, not customer-facing, so they rank below the consent copy
above. All are engineering-drafted.

- **The menu import's four refusals**, in `MENU_CSV_TEXT` in
  `src/utils/calculations.ts`. An administrator reads them in the Arabic console
  when a spreadsheet is refused:
  - the file was not saved as UTF-8, and to save it as «CSV UTF-8» from Excel;
  - a quotation mark on row N opens a cell and never closes it;
  - row N has more columns than the template's nine;
  - row N's calories value is not a plain whole number.

  The first is the one that matters: it is what an administrator on an Arabic
  Windows computer sees the first time, and it has to name the Excel option in
  the words Arabic Excel uses. «حفظ باسم» and «CSV UTF-8» are the drafted terms.
- **`docs/STAFF_MANUAL.md` §9**, the new Arabic half of "Spreadsheets and times":
  the import steps, the report-export note and the console-times paragraph.

**Widened 2026-11-12 — four order refusals** (`apps/mobile/src/i18n/strings.ts`,
keys `errOrder*`), shown at checkout when the server refuses an order:

- `errOrderPhoneUnverified` — «لتقديم طلب، سجّل الدخول برقم واتساب الخاص بك.»
- `errOrderOpenLimit` — «لديك عدة طلبات قيد التنفيذ. يرجى الانتظار حتى يجهز أحدها قبل تقديم طلب جديد.»
- `errOrderHourlyLimit` — «لقد قدّمت عدة طلبات خلال الساعة الماضية. يرجى المحاولة مرة أخرى بعد قليل.»
- `errOrderQuantityLimit` — «يمكنك طلب 50 قطعة كحد أقصى من الصنف الواحد.» (the number comes from `MAX_LINE_QUANTITY`)

The English for each sits beside it in the same file. «قطعة» ("piece") is the
word to check first: it reads oddly for a drink or a sauce.

**Widened 2026-11-12 — the Moyasar-only change (§47).** All engineering-drafted,
none read by a native speaker. Brand names stay in Latin script.

Customer-facing, in the app (ships with the EAS build in §47.17):

- the payment screen footer (`apps/mobile/src/app/payment/checkout.tsx`):
  «تُدخل بيانات بطاقتك في صفحة Moyasar الآمنة.» — English: *"Your card details
  are entered on Moyasar's secure page."*;
- the web build's payment stub (`apps/mobile/src/components/PaymentWebView.web.tsx`):
  «يمكنك إكمال طلبك عبر الموقع والدفع نقدًا.», replacing a line that called the
  web build a trial version;
- `payBelowMinimum` (`apps/mobile/src/i18n/strings.ts`), shown when points leave
  a total under 1.00 SAR: «يتطلب الدفع الإلكتروني ألا يقل الإجمالي عن 1.00 ريال.
  استخدم نقاطاً أقل، أو ادفع نقداً.» **Superseded 2026-11-14: rewritten on
  branch `fix/checkout-points-preview-20261114` (gap PG-05). Read the new text
  in the 2026-11-14 entry at the end of this section, not this one.**

Admin-facing, in the console (live on merge):

1. «مزوّد الدفع المحفوظ ليس 'moyasar'. احفظ بطاقة الدفع أعلاه لتخزينه.»
2. «انشر دوال الدفع الخاصة بـ Moyasar أولاً.»
3. «دالة payment-test-config على الخادم أقدم من Moyasar. قراءاتها تخص بوابة الدفع
   السابقة فلا تُعرض هنا، واختبار الاتصال فيها لا يختبر Moyasar.»
4. «يفيد الخادم بأن Moyasar غير جاهز (<reason>).»
5. «رمز التحقق من الويب هوك: <code>»
6. «أرسله Moyasar الساعة <t1>. أدخله في Moyasar ← الإعدادات ← Webhooks خلال 30
   دقيقة من وصوله، أي قبل <t2>. لا يرسل Moyasar أي أحداث إلى الويب هوك قبل إدخاله.»
7. «بادئة المفتاح (sk_test_)»
8. «رمز الويب هوك السري (test)»
9. «سُجّلت هذه المحاولة عبر مزوّد دفع لم يعد مستخدماً. تُعرض للاطلاع فقط ولا يمكن
   إعادة التحقق منها.»
10. «إعادة التحقق من الدفع عبر Moyasar»
11. «الدفع الإلكتروني عبر Moyasar. لا يُرسل الطلب الإلكتروني إلى الكاشير حتى يتم
    التحقق من دفعه.»
12. «فعّل Moyasar أولاً، في الوضع المباشر أو التجريبي.» (changed 2026-11-18,
    §60: the console now allows online payment in TEST mode too)
13. «الدفع / Moyasar» — the payment label in Operations Health and Operations
    Alerts. The alert emails the database renders carry it only after
    `20261003120000` is applied (§47.3).

Admin-facing, on the sandbox return page (`payment-admin-test-return`, live after
§47.4): «اكتمل اختبار الدفع» and its two sentences.

Staff-facing, in `docs/STAFF_MANUAL.md` §3 (a document, not the product): the
paragraph that replaced «مزود الدفع النهائي لم يُعتمد بعد…», naming Moyasar and the
duplicate-payment record.

The lines in 1 to 12 are listed in the console sources
(`src/components/admin/MoyasarPaymentPanel.tsx`, `view/orders/PaymentDetails.tsx`,
`SettingsPanel.tsx`); a line wrapped above is one line there.

**Widened 2026-11-12 — one cart line** (`apps/mobile/src/i18n/strings.ts`, key
`cartLineUnavailable`), shown under a cart line whose product, size or option the
menu no longer offers at all. Engineering-drafted; ships with the next EAS build:

- `cartLineUnavailable` — «لم يعد ضمن القائمة. احذفه للمتابعة.» — English: *"No
  longer on the menu. Remove it to continue."*

It is deliberately not the "sold out" wording beside it (`soldOutNow`): a sold-out
item comes back by itself, and this one has been withdrawn. Check that «ضمن
القائمة» reads as "on the menu" rather than "in the list".

**Widened 2026-11-12 — the accessibility pass (R07).** One new visible string and
one new spoken composition, both engineering-drafted:

- **Console sign-in footer**, `authSecuredBy` in `src/components/ops/opsStrings.ts`
  (staff-facing, live on merge): «محمي عبر Supabase Auth · صلاحيات حسب الدور» —
  English: *"Secured by Supabase Auth · role-based access"*. Until now the footer
  was English in both languages.
- **The menu card's spoken name**, heard only with VoiceOver or TalkBack on, for an
  item that opens its options: the product name, a comma, then the price as
  `priceAccessibilityLabel` already speaks it — for example «وجبة برجر, من 14.00
  ريال سعودي». Nothing new is translated; what to check is whether the Latin comma
  and the order read naturally, or whether «،» belongs there
  (`apps/mobile/src/design-system/ui/productCardA11y.ts`).

**Widened 2026-11-14 — the card-payment drafts of 2026-11-13 (§47.15).** This
is customer legal text, so rank it with the consent copy above. Read the Arabic
"Proposed text" of `legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md`,
`legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md`,
`legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md` and
`legal/TERMS_CONDITIONS_CARD_PAYMENTS_DRAFT.md`, and the Arabic strings in
`store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md` (its Open owner decisions, item
12). Each draft lists its points for the reader. All of it must be read before
the publishing session in §47.15: until then, nothing is published in either
language.

**Widened 2026-11-14 — the checkout points fix (gaps PG-05 and PG-31).** Two
customer-facing strings in `apps/mobile/src/i18n/strings.ts`, both
engineering-drafted, on branch `fix/checkout-points-preview-20261114`.
`payBelowMinimum` reaches customers only with the §47.17 build, because the web
build takes no card payment. `loyaltyOrderTooSmall` also appears in the web
checkout at `/app` as soon as the branch is merged, because a merge deploys the
web build (CLAUDE.md §13); if you want it read before anyone sees it, read it
before that merge:

- `payBelowMinimum`, rewritten. Shown when a card payment would be under
  1.00 SAR: «يتطلب الدفع الإلكتروني ألا يقل الإجمالي عن 1.00 ريال. أوقف استبدال
  النقاط في هذا الطلب، أو ادفع نقداً.» — English: *"Online payment needs a total
  of at least 1.00 SAR. Turn off points for this order, or pay in cash."* It
  used to say «استخدم نقاطاً أقل» ("use fewer points"), which the app cannot do.
  «أوقف استبدال النقاط» deliberately reuses «استبدال», the word on the switch
  itself (`useLoyalty`, «استبدال نقاط الولاء»), and matches the payment policy
  draft's own sentence;
- `loyaltyOrderTooSmall`, new. Added after the balance under the points switch,
  when the switch is on and the order is too small for any points to be used:
  «يمكن استخدام النقاط عندما يبلغ الإجمالي قبل خصم النقاط {amount} ريال أو
  أكثر.» — English: *"Points can be used when the total before points is
  {amount} SAR or more."* The app replaces `{amount}` with a figure such as
  10.00. It names the total, not the order, because the server judges the
  minimum after any coupon: with the 15% coupon, an 11.00 order comes to 9.35
  and uses no points. An earlier draft on the same branch said «في الطلبات التي
  تبلغ قيمتها» ("on orders of"), which read wrong beside that 11.00 subtotal.
  Check that «الإجمالي قبل خصم النقاط» reads naturally, and that a screen
  reader reading the switch's name and this note together sounds right.

**Widened 2026-11-17 — fresh points settings at checkout.** One new
customer-facing string in `apps/mobile/src/i18n/strings.ts`, engineering-drafted,
on branch `fix/checkout-loyalty-settings-reread-20261117`. It appears in the web checkout at `/app` as soon as the branch
is merged (CLAUDE.md §13), and in the app with the §47.17 build:

- `loyaltyRedemptionChanged`, new. Shown when an administrator changed the
  points minimum, the point value or loyalty itself while the customer was in
  checkout, so the points discount changed and the order was not placed:
  «تغيّرت شروط استخدام النقاط أثناء إتمام طلبك، فتغيّر خصم النقاط. نقاطك محفوظة —
  راجع الإجمالي الجديد ثم أكّد مرة أخرى.» — English: *"The points rules changed
  while you were checking out, so your points discount has changed. Your points
  are safe — check the new total and confirm again."* The second sentence is the
  one `loyaltyChannelChanged` already uses. Check that «شروط استخدام النقاط»
  reads as the rules for using points and not as the legal terms.

**Widened 2026-11-14 — a cancelled order** (gap PG-03, branch
`fix/cancelled-orders-guard-20261114`; `apps/mobile/src/i18n/strings.ts`, ships
with the §47.17 build). Customer-facing:

- `oc_cancelled` — «تم إلغاء الطلب» — *"Order cancelled"*, the receipt title;
- `oc_cancelled_body` — «تم إلغاء طلبك. تواصل مع الدعم إذا كان ذلك غير متوقع.» —
  *"Your order was cancelled. Contact support if this is unexpected."*;
- `oc_resend_cancelled` — «تم إلغاء هذا الطلب، لذلك لم يُرسل إلى الفرع.» — *"This
  order was cancelled, so it was not sent to the branch."*, shown under Resend
  when the order was cancelled after the receipt opened.

The first two are not new wording: they are the Arabic of the "cancelled" status
push (`push-dispatch` `STATUS_COPY`, in the deployed function), and a test keeps
the two identical, so a correction made here must be made in the push too.
Whether that push copy ever had a native read is not recorded. The third is new
and engineering-drafted. Check «لذلك» reads naturally there.

**Widened 2026-11-14 — "Refunds and payments needing attention" (§55).**
Staff-facing, in the console's Live Orders. All engineering-drafted, none read
by a native speaker. It went live with the merge and shows since
`20261013120000` was applied (2026-11-17). The English sits under the same key in
`src/components/admin/adminLocales.ts`. Read the four instructions first: they
tell a person what to do with a customer's money.

The four instructions:

- `payattn_unconfirmed_do` — «خصم Moyasar المبلغ، لكن الطلب لم يُنشأ أو لم يُعلَّم مدفوعاً. إن ظهر رقم طلب فافتحه واستخدم «إعادة التحقق من الدفع عبر Moyasar». وإن لم يوجد طلب، أو بقي غير مدفوع، فاسترد المبلغ يدوياً من لوحة Moyasar.»
- `payattn_payments_do` — «هذه المدفوعات لم تدفع ثمن أي طلب: دفعة ثانية لعملية دفع واحدة، أو دفعة لا تطابق عملية الدفع. ابحث عن كل منها في لوحة Moyasar برقم الدفعة، وتحقّق منها، ثم استردها يدوياً. لا تسترد أبداً الدفعة المدفوعة للطلب نفسه.»
- `payattn_failed_do` — «توقف الاسترداد التلقائي. ابحث عن الدفعة في لوحة Moyasar برقمها. إذا لم تُسترد بعد، فاستردها يدوياً من هناك.»
- `payattn_retrying_do` — «ستعيد مهمة الاسترداد المحاولة في تشغيلها التالي. يوضح السبب ما أوقف المحاولة الأخيرة. إذا ذكر قائمة عناوين IP المسموح بها أو المفتاح أو عدم استجابة Moyasar، فراجع إعدادات Moyasar والوسيط (البروكسي).»

The card's title, subtitle, error and section titles:

- `payattn_title` — «استردادات ومدفوعات تحتاج متابعة»
- `payattn_sub` — «مبالغ قد تكون مستحقة للعملاء، الأقدم أولاً. الاسترداد اليدوي من لوحة Moyasar لا يُسجَّل هنا: دوّن التاريخ ورقم الدفعة ومن قام به.»
- `payattn_error` — «تعذّر تحميل الاستردادات والمدفوعات التي تحتاج متابعة. حاول مرة أخرى بعد قليل.»
- `payattn_unconfirmed_title` — «مدفوع دون طلب مؤكَّد»
- `payattn_payments_title` — «مدفوعات يجب استردادها»
- `payattn_failed_title` — «استردادات تلقائية توقفت»
- `payattn_retrying_title` — «استردادات قيد إعادة المحاولة»

Row labels:

- `payattn_kind_duplicate` — «خُصم مرتين»
- `payattn_kind_mismatch` — «لا تطابق عملية الدفع»
- `payattn_no_order` — «بلا طلب»
- `payattn_payment_id` — «رقم الدفعة»
- `payattn_attempts` — «المحاولات»
- `payattn_since` — «منذ»
- `payattn_last_try` — «آخر محاولة»
- `payattn_logged_times` — «مرات التسجيل»
- `payattn_more` — «أخرى غير معروضة», shown after a number, as in «+2 أخرى غير معروضة»
- `payattn_test_mode` — «دفعة تجريبية», on a payment made with the test keys

The reasons, one per stored failure code:

- `payattn_reason_provider_no_answer` — «لا استجابة من Moyasar (الشبكة أو الوسيط أو انتهاء المهلة)»
- `payattn_reason_reconcile_unavailable` — «تعذّر سؤال Moyasar عن المحاولة الأخيرة»
- `payattn_reason_key_unavailable` — «لا يوجد مفتاح Moyasar صالح لهذه الدفعة»
- `payattn_reason_ip_not_allowed` — «رفض Moyasar عنواننا (قائمة عناوين IP المسموح بها)»
- `payattn_reason_rate_limited` — «طلب Moyasar إبطاء الطلبات»
- `payattn_reason_not_final` — «لم يُكمل Moyasar الاسترداد بعد»
- `payattn_reason_lease_expired` — «توقفت مهمة الاسترداد في منتصفها؛ راجع Moyasar أولاً»
- `payattn_reason_no_payment_id` — «لا يوجد رقم دفعة مسجّل لهذا الطلب»
- `payattn_reason_old_provider` — «دُفع عبر مزوّد دفع لم يعد مستخدماً»
- `payattn_reason_ambiguous` — «رد Moyasar غير متسق؛ تحقّق منه يدوياً»
- `payattn_reason_not_refundable` — «يفيد Moyasar بأن هذه الدفعة لا يمكن استردادها»
- `payattn_reason_order_not_created` — «تعذّر إنشاء الطلب»
- `payattn_reason_order_not_paid` — «تعذّر تعليم الطلب مدفوعاً»
- `payattn_reason_server_error` — «خطأ في خادم Moyasar»
- `payattn_reason_refused` — «رفض Moyasar الاسترداد»
- `payattn_reason_other` — «أخرى», followed by the raw code in brackets

And one Operations Health line, `STALE_PAYMENT_INITIATIONS` in
`src/components/admin/view/health/healthView.ts`, which now describes money
taken rather than an abandoned checkout (PG-25): «تمت دفعة لدى Moyasar، لكن
طلبها لم يُؤكَّد خلال 30 دقيقة.» — English: *"A payment went through at
Moyasar, but its order was not confirmed within 30 minutes."*

And one Operations Health figure on the payment card, in
`src/components/admin/view/health/HealthSystemCard.tsx`, which counts open
checkouts that no payment was verified on (PG-25, added 2026-11-14):
«عمليات مفتوحة دون تحقق 24س» — English: *"Open unverified 24h"*. It sits beside
the existing «عمليات عالقة 24س» (*"Stale 24h"*), and the two must read as
different things.

Words to check first: «الوسيط (البروكسي)» for the outbound proxy, «قائمة عناوين
IP المسموح بها» for Moyasar's Allowed IPs, and «يُعلَّم مدفوعاً» for "marked
paid".

**Widened 2026-11-14 — one summary line** (`apps/mobile/src/features/profile/dataExport.ts`,
`summaryLine`), shown under *Get a copy of my data* after the customer shares
their copy, and only when the copy carries payment records (§56).
Engineering-drafted; at `/app` once merged, on phones with the next EAS build:

- «3 سجل دفع» — English *"3 payment records"*, appended after the four counts
  already there («… · 1 جهاز · 3 سجل دفع»).

It follows the line's existing pattern of a number before a singular noun
(«2 طلب», «1 عنوان»). Check that «سجل دفع» reads as "payment record" next to
those, and whether a number above 2 wants the plural.

**Widened again 2026-11-14 — two refund reasons inside the copy itself**
(`supabase/migrations/20261014120000_export_my_data_payments.sql`, key
`reason_ar` of each refund). The customer reads them in the file they share.
Engineering-drafted; live since that file was applied on 2026-11-17 (§56):

- «تعذّر إرسال طلبك إلى الفرع، لذلك نعيد إليك المبلغ الذي دفعته.» — English
  *"Your order could not be sent to the branch, so we are returning your
  payment."*: the reason every refund carries today.
- «استرداد المبلغ الذي دفعته.» — English *"A refund of your payment."*: for any
  other reason code, none of which the code writes today.

Check that the first reads as a plain, reassuring statement rather than an
apology for something the customer did, and that «نعيد إليك» does not promise
that the money has already arrived (the refund's `status` says that).

**Added 2026-11-24 (console confirmations, staff-facing).** Three Arabic
confirmations in the staff console are engineering-drafted and need the same
read, in `src/lib/confirmCopy.ts`: the cancel-order confirm (which for a paid
card order now states the automatic full refund and the customer notification),
the product-delete confirm (states that delete is permanent and what goes with
the product) and the category-delete confirm (a category with products cannot be
deleted). Check the cancel text reads as a plain statement of an irreversible
refund, not as a question about whether to refund.

The sign-out failure message (2026-11-24) is on the same list: «تعذّر تسجيل
الخروج» with «تحقق من اتصالك وحاول مرة أخرى.» (English: "Could not sign out" /
"Check your connection and try again."), shown by the customer app's Profile and
delete-account screens and, in both languages at once, by the staff console.

Four more staff-console Arabic strings of the same date are engineering-drafted
and belong on the same read. The legal-documents editor now labels its
acceptance control «يتطلب الموافقة (غير مُفعّل بعد)» with the caption «التطبيق لا
يطلب من العميل الموافقة ولا يسجّلها حالياً، لذلك لا يغيّر هذا الخيار شيئاً.»
(English: "Requires acceptance (not enforced yet)" / "The app does not ask
customers to accept, or record acceptance, yet — this setting changes nothing."),
because nothing reads that column. The product-sales report shows «فئة غير
معروفة» ("Unknown category") for a line whose product or category no longer
exists. The CSV menu import reports a skipped duplicate row as «تم تخطي الصف N:
«…» موجود أصلاً في المنيو ضمن التصنيف «…».» or, for a repeat inside the file,
«… مكرر في هذا الملف ضمن التصنيف «…».» (English: "Row N was skipped: … already
exists on the menu / already appears earlier in this file under …"). The
integration cards' refusal of a stale save is English-only, like the rest of
that screen.

**Added 2026-11-24 (F-X11-001, staff-facing).** The console's new "Held account
deletions" panel (Operations Health tab, administrators only) carries
engineering-drafted Arabic that needs the same read, in
`src/components/admin/AccountDeletionReviewPanel.tsx`: the title «طلبات حذف
الحسابات المعلّقة»; the buttons «إعادة المحاولة» ("Retry") and «إغلاق كفاشل»
("Close as failed"); the three reason explanations («حساب موظف طلب الحذف. لا
يُحذف حساب الموظف عبر هذا المسار.» / «ما زال هناك طلب أو دفعة مفتوحة بعد انتهاء
المهلة.» / «فشلت المعالجة بشكل متكرر.»); and the two confirmations. The one that
matters is the Close confirmation, «إغلاق الطلب … كفاشل؟ سيُرفع قفل الحساب. لا
يُحذف أي شيء، وعلى صاحب الحساب إعادة التحقق من هويته ليطلب الحذف مجدداً.»
(English: "Close request … as failed? This releases the account lock. Nothing is
erased, and the account holder must re-verify to ask again."): check it reads as
"the lock is released and nothing is deleted", not as "the account is deleted".
The panel is live on merge of the console build; it writes only through the
existing `resolve_account_deletion_request` RPC, which needs an administrator at
AAL2. `docs/STAFF_MANUAL.md` §7 has the matching bilingual paragraph.

**Widened 2026-11-24 — the Push tools confirm and the verification-queue card.**
Staff-console copy, engineering-drafted, on the same read. The Push tools
broadcast confirm (`src/components/admin/PushToolsPanel.tsx`) now re-reads the
audience size when it opens and refuses the send while that number is loading or
failed: «جارٍ التحقق من عدد الأجهزة…» ("Checking how many devices this will
reach…"), «تعذّر قراءة عدد الأجهزة المستهدفة، لذلك الإرسال متوقف.» ("Could not
read how many devices this will reach, so sending is blocked.") and the retry
button «إعادة المحاولة» ("Try again"). The Live Orders verification-queue card
(`verify_admin_only` in `src/components/admin/adminLocales.ts`) shows, to anyone
who is not an administrator, «قائمة الطلبات التي تحتاج تحقق من نظام الكاشير
متاحة للمشرفين فقط.» ("The queue of orders needing POS verification is visible to
administrators only."). The Order Integrity summary line about stranded orders is
English-only, like the rest of that panel.

**Widened 2026-11-24 — three more engineering-drafted Arabic strings, one
customer-facing and two on staff tickets.** Read them in the same pass.

- **The pickup `delivered` push title** (`push-dispatch`, `DELIVERED_PICKUP_COPY`):
  «تم الاستلام 🎉» ("Collected"), shown to a customer whose order was a pickup.
  The body below it is «بالعافية عليك! شكراً لطلبك من سبايسي ميل.» since the
  `push-dispatch` deploy of §102, step 3, on 2026-12-28 (the owner chose the
  phrase and named the message «تم الاستلام» himself on 2026-12-28, so this read is
  **done**). A delivery customer keeps «تم التوصيل 🎉». This is live customer
  messaging, so it shipped only with the `push-dispatch` deploy in §64 —
  done as v15, 2026-11-24;
- **`ملاحظة العميل / CUSTOMER NOTE`**, the label in front of a customer's own
  note on the kitchen ticket (`CUSTOMER_NOTE_LABEL`, `_shared/lazywait.ts`).
  Staff read it, not customers; check it reads as "the customer's note" and not
  as an instruction;
- **the `smtp_sender_invalid` sentence** the test-email button shows (English
  only, so nothing to read in Arabic).

**Widened 2026-11-24 — the console shell and the Brand tab (F-X14-001/002,
F-X20-001).** Staff-console copy, engineering-drafted, on the same read. The
frame around the branch and call-centre consoles (header, loaders, load and save
errors) used to be English-only; it now follows the console's language, so these
are what a cashier reads when the network drops
(`src/components/ops/opsStrings.ts`, the `shell*`, `role*` and `appearance*`
keys):

- the loaders «جارٍ التشغيل…» ("Starting…"), «جارٍ تحميل بيانات الفريق…»
  ("Loading staff data…"), «جارٍ تحميل بيانات الفرع…» ("Loading branch data…")
  and «جارٍ تحميل حسابك…» ("Loading your account…");
- the load-error title «تعذّر تحميل بياناتك» ("Couldn't load your data"), the
  save-error title «تعذّر الحفظ» ("Save failed") and the banner's close button
  «إغلاق» ("Dismiss"); the Retry and Sign out buttons reuse the existing
  «إعادة المحاولة» and «تسجيل الخروج»;
- the role badge, which used to print the raw role id: «مسؤول» (admin), «محاسب»
  (accountant), «موظف فرع» (branch operator), «مركز اتصال» (call centre), «عميل»
  (customer);
- the appearance toggle's name «المظهر» ("Appearance"), the hint «اضغط للتغيير.»
  ("Activate to change.") and the three modes «تلقائي» (System), «فاتح» (Light),
  «داكن» (Dark). The one to check is «تلقائي», chosen because the mode follows
  the device setting.

The Settings > Brand tab (`src/components/admin/adminLocales.ts`, keys
`brand_*`) now says that only the two colours and the VAT rate are saved, and
where the removed fields went: «يُحفظ في هذا التبويب اللونان ونسبة الضريبة فقط»
("Only the two colours and the VAT rate are saved on this tab"); the body «كانت
هنا حقول للشعار ووضع الضريبة وأرقام الدعم ونص الخصوصية والشروط لا تحفظ أي شيء،
فأُزيلت. أرقام الدعم في تبويب «التواصل والدعم»، وسياسة الخصوصية والشروط في شاشة
«المستندات القانونية».»; the button «فتح التواصل والدعم» ("Open Support &
Contact"); «جميع الأسعار شاملة الضريبة، وتُحسب ضريبة الإيصال من الإجمالي. لا
يمكن تغيير ذلك من هنا.» ("All prices include VAT. The VAT on a receipt is worked
out from the total, and that cannot be changed here."); and «يُحفظ اللونان ونسبة
الضريبة تلقائياً.» ("Colours and the VAT rate are saved automatically."). Check
that the first reads as "these two things are saved here, nothing else", not as
"these two are the only brand settings that exist".

**Widened 2026-11-25 — console confirmations, the branch-delete prompt and the
dashboard labels (audit Phase 3 line pass).** Staff-console copy,
engineering-drafted, on the same read. They are `window.confirm` texts in
`src/lib/confirmCopy.ts` unless a file is named. The first thing to check in each
is the verb: these ask before an action that is live the moment it is confirmed.

- **Order status select**, every move except Cancel: «نقل الطلب إلى «قيد
  التحضير»؟» (the status name changes: «تم الاستلام», «قيد التحضير», «جاهز»,
  «خرج للتوصيل», «تم التسليم»), then «سيصل العميل إشعار بتحديث حالة الطلب إن كانت
  إشعارات الطلبات مفعّلة لديه، ولا يمكن سحبه بعد إرساله.» and «لا يمكن إرجاع
  الطلب إلى حالة سابقة.»; Delivered adds «حالة «تم التسليم» نهائية: لا يمكن تعديل
  الطلب أو إلغاؤه بعدها.»; an unsettled online payment prefixes «لم يكتمل الدفع
  الإلكتروني لهذا الطلب بعد.»
- **Branch Close, Delivery off, Pickup off, untimed pause**: «إغلاق فرع «…»؟ لن
  يتمكن العملاء من الطلب من هذا الفرع إلى أن يُفتح من جديد.»; «إيقاف التوصيل
  لفرع «…»؟ لن يتمكن العملاء من تقديم طلبات توصيل لهذا الفرع إلى أن يُعاد
  تفعيله.»; the same for «الاستلام»; and «إيقاف التوصيل لفرع «…» بدون مدة؟ لن
  يُستأنف من تلقاء نفسه، ويبقى موقوفاً إلى أن يستأنفه أحد.»
- **Delivery-zone Clear and Save**: «مسح منطقة التوصيل لفرع «…»؟ سيتم رفض كل
  طلبات التوصيل لهذا الفرع إلى أن تُحفظ منطقة جديدة.»; «استبدال منطقة التوصيل
  الحالية لفرع «…»؟ ستُقبل طلبات التوصيل داخل المنطقة الجديدة فقط ابتداءً من
  الآن، ولا يُحتفظ بالمنطقة القديمة.»; and, for a first area, «حفظ منطقة التوصيل
  لفرع «…»؟ ستُقبل طلبات التوصيل داخل هذه المنطقة ابتداءً من الآن.»
- **Loyalty point adjustment**: «إضافة ‏N نقطة إلى …؟» / «خصم ‏N نقطة من …؟»,
  «الرصيد: ‏A ← ‏B.», «بسعر ‏R ريال للنقطة، تعادل هذه النقاط خصماً يصل إلى ‏V ريال
  على طلبات العميل.» and «يسري التعديل فوراً ويُسجَّل كتعديل من المشرف، ولا يمكن
  التراجع عنه إلا بتعديل معاكس.» The ceiling message is «يُسمح بتعديل ‏1,000 نقطة
  كحدٍّ أقصى في كل مرة. نفّذ التعديلات الأكبر على عدة مرات.» The 1,000-point
  ceiling is a console-only limit: at the default 0.10 SAR a point it is about
  SAR 100, and the RPC `adjust_loyalty_points` has no ceiling of its own.
- **Legal documents**: «حفظ التغييرات على «…»؟ سيظهر النص الجديد لكل العملاء فوراً
  بالعربية والإنجليزية، ولا يُحتفظ بالنص السابق.»; «إيقاف «…»؟ سيُزال من التطبيق
  لكل العملاء فوراً. النص محفوظ، وإعادة تفعيله تعيده.»; and the refusal «العنوان
  والمحتوى مطلوبان بالعربية والإنجليزية.»
- **Rewards programme and points expiry** (`SettingsPanel.tsx`): «تفعيل برنامج
  المكافآت؟ سيبدأ العملاء بكسب النقاط على الطلبات المؤهلة ويمكنهم استبدال ما
  لديهم منها.»; «إيقاف برنامج المكافآت؟ سيتوقف كسب النقاط واستبدالها لكل العملاء
  فوراً. لا تتغير الأرصدة الحالية.»; and «تفعيل انتهاء صلاحية النقاط؟ في موعد
  التصفير المحدد ستُصفَّر نقاط جميع العملاء ويُسجَّل ذلك في سجل كل عميل. لا تنتهي
  أي نقاط اليوم، لكن شروط الولاء تَعِد العملاء بإشعار مسبق قبل أي تغيير يقلّل
  قيمة النقاط التي يملكونها. هل تريد المتابعة؟» The last sentence is a claim
  about the live loyalty terms; check it against what the terms actually promise.
- **Integration switches** (Lazywait, Push, WhatsApp): «تفعيل ربط نقطة البيع
  Lazywait؟ ستبدأ الطلبات الجديدة بالانتقال إلى نقطة بيع المطبخ.» / «إيقاف …
  ستتوقف الطلبات الجديدة عن الانتقال إلى نقطة بيع المطبخ إلى أن يُعاد
  تفعيله.»; «تفعيل الإشعارات الفورية؟ ستبدأ رسائل حقيقية بالوصول إلى هواتف
  العملاء: تحديثات الطلبات، والعروض للأجهزة التي وافقت عليها.» / «إيقاف
  الإشعارات الفورية؟ سيتوقف العملاء عن تلقي رسائل حالة الطلب، ولا يمكن إرسال
  البث.»; «تفعيل تكامل واتساب؟ تُرسل رموز التحقق عبره.» / «إيقاف تكامل واتساب؟ لن
  تُرسل رموز التحقق عبره.»; «تفعيل تسجيل دخول العملاء عبر واتساب؟ سيستلم العملاء
  رموز الدخول على واتساب.» / «إيقاف تسجيل دخول العملاء عبر واتساب؟ لن يتمكن
  العملاء من استلام رموز الدخول، وقد لا يتمكنون من تسجيل الدخول.» The Payment card
  has none of these and was not touched.
- **Branch delete prompt** (`src/components/admin/branchDeletion.ts`), now listing
  the fourteen cascading tables and the vault secrets that stay behind: «لا يمكن
  التراجع عن ذلك. سيُحذف معه كل ما يخصه: ساعات العمل، ومناطق التوصيل، وتوفر
  المنتجات والإضافات والأحجام، وتعيينات الموظفين، والحملات والخصومات الخاصة
  بالفرع (مع سجلات استخدامها)، وحملات مضاعفة النقاط الخاصة به، وطلبات التوصيل،
  وورقة مرجع الفرع (الروابط والأرقام والملاحظات وبيانات الدخول)، وسجلات الأحداث:
  أحداث إيقاف التوصيل، وأحداث إغلاق التوفر، وسجل من كشف بيانات دخول محفوظة.
  الأسرار المحفوظة في الخزنة لا تُحذف مع الفرع وتبقى دون جهة ترتبط بها.» Also the
  card button now has an Arabic name, «إغلاق الفرع للصيانة» / «فتح الفرع
  للتشغيل», which both the delete prompt and the "has orders" message quote.
- **Branch editor validation** (`BranchEditModal.tsx`): «إحداثيات الفرع يجب أن
  تكون أرقاماً.», «أدخل خط العرض وخط الطول معاً، أو اتركهما فارغين.», «رسوم
  التوصيل يجب أن تكون رقماً.», «الحد الأدنى للتوصيل يجب أن يكون رقماً.»
- **Dashboard labels**: the revenue tile «إيرادات الطلبات المسلَّمة (منذ
  البداية)» ("Delivered Revenue (All Time)", replacing «إجمالي المبيعات
  اليومية»), the active-orders tile «الطلبات النشطة» (the word «اليوم» is gone),
  the average-ticket caption «شامل الضريبة، ويضم كل الطلبات بما فيها الملغاة وغير
  المدفوعة», and the branch-sales note «تشمل كل الطلبات بما فيها الملغاة وغير
  المدفوعة، لذلك لا تطابق رقم إيرادات الطلبات المسلَّمة.» The branch figures
  and the average ticket still count cancelled and unpaid orders, because
  `admin_order_stats` does; changing that is a migration and an owner action.


**Widened 2026-12-03 — two customer strings from audit item 4 (§72).** Both
engineering-drafted, both in `apps/mobile/src/i18n/strings.ts`:

- `checkoutTotalChanged`, redrafted: «تغيّر إجمالي هذا الطلب بعد تجهيز الدفع
  بالبطاقة. يمكنك الدفع نقداً، أو تعديل الطلب، أو المحاولة بالبطاقة مرة أخرى بعد
  30 دقيقة.» ("The total for this order changed after the card payment was
  prepared. You can pay by cash, change the order, or try the card again in 30
  minutes.");
- `oc_resend_in_progress`, new: «بدأ الفرع بتحضير هذا الطلب، لذلك لم يُرسل مرة
  أخرى.» ("The branch is already preparing this order, so it was not sent
  again.").

**Widened 2026-12-03 — five console confirmations from audit item 7.** All
engineering-drafted, all in `src/lib/confirmCopy.ts` except the last:

- payment gateway switch: «تفعيل بوابة الدفع (Moyasar)؟ يبدأ قبول الدفع بالبطاقة
  حيثما يُعرض الدفع بالبطاقة في التطبيق.» and «إيقاف بوابة الدفع (Moyasar)؟ لن
  يتمكن العملاء من بدء الدفع بالبطاقة أو إتمامه إلى أن تُعاد تفعيلها، حتى لو بقي
  الدفع بالبطاقة معروضاً في التطبيق.»;
- email switch: «تفعيل البريد الإلكتروني؟ يمكن إرسال رسائل تنبيهات التشغيل إلى
  الموظفين، متى كان الإرسال الخارجي مفعّلاً في إعدادات التنبيهات.» and «إيقاف
  البريد الإلكتروني؟ تتوقف رسائل تنبيهات التشغيل إلى الموظفين إلى أن يُعاد
  تفعيله.»;
- pickup-only restriction: «قصر النقاط على طلبات الاستلام؟ من الطلب التالي لن
  تكسب طلبات التوصيل نقاطاً، ولن يتمكن العملاء من استبدال نقاطهم في طلب توصيل.
  لا تتغير الأرصدة الحالية، لكن شروط الولاء تَعِد العملاء بإشعار مسبق قبل أي
  تغيير يقلّل قيمة النقاط التي يملكونها. هل تريد المتابعة؟»;
- saving an inactive legal document: «حفظ التغييرات على «…»؟ هذا المستند غير ظاهر
  في التطبيق، فلن يرى العملاء النص الجديد إلا بعد تفعيله. لا يُحتفظ بالنص
  السابق.»;
- the broadcast confirmation (`PushToolsPanel.tsx`): «إرسال الآن إلى ما يصل إلى
  N جهازًا مفعّلًا للعروض؟ تُستثنى أجهزة العملاء الذين يحذفون حساباتهم، لذا قد
  تُظهر النتيجة عددًا أقل.»

**Widened 2026-12-03 — the email and sign-in-code health cards (audit item 12).**
Console only, in `HealthSystemCard.tsx`: the two descriptions «حالة الإعداد،
وعند تفعيل بريد التنبيهات: المستلمون والرسائل المنتظرة والفاشلة. لا يتم إرسال
رسالة اختبار.» and «حالة الإعداد، ورموز الدخول المرسلة والفاشلة خلال آخر 30
دقيقة. لا يتم إرسال رمز أو رسالة اختبار.», and the labels «رموز مرسلة (30 د)»,
«رموز فاشلة (30 د)», «المستلمون», «رسائل منتظرة», «رسائل فاشلة 24س».

**Widened 2026-12-06 — the order-integrity problem names in alert notices
(audit item 12, `20261212120000`).** Database-rendered, engineering-drafted, in
`operations_alerts_render_event`. Staff-only (alert inbox and alert email), never
shown to a customer: «طلب مدفوع لم يُرسل إلى الفرع» (Paid order not sent to the branch); «طلب مدفوع ما زال بانتظار الدفع» (Paid order still waiting for payment); «دفعة محصّلة دون طلب مدفوع» (Payment taken with no paid order); «مبلغ الدفعة لا يطابق الطلب» (Payment amount does not match the order); «مرجع دفع واحد على أكثر من طلب» (One payment reference on several orders); «الطلب محصّل أكثر من مرة» (Order charged more than once); «تعذّر إيصال طلب مدفوع إلى الفرع» (Paid order could not reach the branch); «أُرسل إلى الفرع دون مرجع من نقطة البيع» (Sent to the branch without a POS reference); «مرجع نقطة بيع على طلب غير مُعلَّم كمُرسل» (POS reference on an order not marked sent); «إعادة الإرسال إلى الفرع متأخرة» (Retry to the branch overdue); «طلب متروك بانتظار الدفع» (Order left waiting for payment); «طلب غير مدفوع لم يُرسل إلى الفرع» (Unpaid order not sent to the branch); «تعذّر إيصال طلب غير مدفوع إلى الفرع» (Unpaid order could not reach the branch); «فشل الاسترداد» (Refund failed); «دفعة ثانية لطلب مدفوع مسبقاً» (Second payment for something already paid); «دفعة مسوّاة لا تطابق أي عملية دفع» (Settled payment matched no checkout); «دفعة محصّلة دون تأكيد الطلب» (Payment taken but the order was not confirmed); «استرداد عالق» (Refund stuck); «استلام الفرع غير مؤكد» (Branch receipt not confirmed). Each sits in the template «تنبيه جديد: سلامة
الطلبات — <الاسم> (الرمز <code>، الخطورة: حرج).»

**Widened 2026-12-16 — Western digits in Arabic copy (audit F-X14-011, owner
decision 2026-12-16).** Digit swaps only: each string keeps its words and swaps
Arabic-Indic digits for Latin ones, so a read is about whether the number still
sits naturally in the sentence. Console unless marked:

- `SettingsPanel.tsx`: «يوم التصفير (1-28)» and the support-hours placeholder
  «يومياً 11:00–23:00»;
- `CouponsPanel.tsx`: «يجب ألا يقل الرمز عن 3 أحرف.», «يجب ألا يزيد الرمز عن 32
  حرفاً.», «النسبة يجب أن تكون بين 1 و100. قاعدة البيانات لا تمنع غير ذلك — 500٪
  صف صالح يجعل كل الطلبات مجانية.» and the label «النسبة (1-100)»;
- `MenuManagementPanel.tsx` and `BannerManagementPanel.tsx`: «حجم الصورة كبير
  جداً (الحد 5 ميجابايت).» (both), «JPG أو PNG أو WebP، بحد أقصى 5 ميجابايت. …»
  and «المقاس المفضّل 1200×450 بكسل • JPG/WebP • أقل من 5 ميجابايت»;
- `LoyaltyCampaignsPanel.tsx`: «المضاعف يجب أن يكون بين 1 و10.» and «المضاعف
  (1-10)»;
- `MoyasarPaymentPanel.tsx`: «دفعة تجريبية بقيمة 1 ريال»;
- `adminLocales.ts`: «السعر شامل ضريبة 15٪»;
- `statsCopy.ts`: «أعلى 5» and «أعلى 8»;
- customer app, `locationDescription.ts`: the placeholder «مثال: المبنى الأزرق،
  المدخل الثاني، شقة 12 — بجانب المسجد»;
- customer app, `deliveryLocationWarning.ts`: the delivery-pin distance, «2.4 كم»
  where it read «٢٫٤ كم» (a Latin decimal point, not the Arabic separator).

The same change groups displayed amounts with a Latin comma in both languages
(«48,200.00», audit F-X14-015); spoken price labels stay ungrouped.

**Counts too, 2026-12-16.** Counts now follow the same rule through one shared
formatter, `formatCount` in `design-system/money.ts` («1,234»): order counts on
the stats and reports cards and tables, coupon uses, push device counts,
loyalty points in the console and in the app (balance, points earned, points
available at checkout) and the loyalty-adjustment limit and confirmation. No
Arabic word changed. CSV exports stay ungrouped. A guard test fails on
`toLocaleString()` or a hand-built `Intl.NumberFormat` anywhere else in console
or app source. The app half reaches customers in the next EAS build.

**Widened 2026-12-22 — a payment still being confirmed** (§88): five
customer-facing strings, `payProcessingTitle`, `payProcessingBody`,
`payConfirmedTitle`, `payConfirmedBody` and `payViewOrder`. The text is in
`PAYMENTS.md` §13. «يرجى عدم الدفع مرة أخرى» is the one that matters most: it is
what stops a second payment.

## 36. ~~Two live promo codes~~ — BOTH DEACTIVATED 2026-09-10 (closed)

> **CLOSED on explicit owner approval ("deactivate both promo codes"), 2026-09-10.**
> Both rows are now `is_active = false`. **Deactivated, not deleted** — the rows
> and their history survive, so the decision is reversible.
>
> **It is proven, not assumed.** `validate_coupon` is `STABLE`, so it was called
> read-only against each code afterwards: both return `valid = false`, discount
> **0**, reason **"Coupon is inactive"**. Checking the flag alone would have
> proved only that a column changed.
>
> **The gate was confirmed BEFORE the write, too.** `validate_coupon` has exactly
> one overload and its body carries `if not c.is_active then` — so the flag is
> load-bearing. Had it not been, setting it would have been theatre.
>
> **Nothing else moved, measured:** 2 coupon rows before and after, `usage_count`
> still **0** on both, **72** orders unchanged with **0** carrying any discount,
> and the money-path pair identical (`place_order` `e54caa33…`,
> `compute_order_snapshot` `ca276a84…`). `validate_coupon` itself is unchanged
> (`01c64516…`) — this was a data change, not a schema or function change, which
> is why it is **not** a migration.
>
> **The codes were guessable, and that is the part worth remembering.** Both were
> ordinary brand-and-number strings of the kind a customer would try on spec —
> seeded on 2026-07-08, the day the project was created, never edited and never
> redeemed. An unbounded discount is bad; an unbounded *guessable* discount is a
> different order of problem. They are recorded here by id prefix (`e367b35f`
> percentage 15%, `e6f1227a` fixed 10 SAR) rather than by code.
>
> **The screen that was missing now exists**, added the same day: **Finance →
> Promo Codes**. Re-enabling, bounding or adding a code is no longer a database
> write. It renders each way a code is unbounded as its own badge, prices a
> draft before it is saved, refuses to delete a redeemed code, and holds a
> percentage to 0-100 — a ceiling the column itself does not have. Detail:
> `docs/DISCOUNTS_CAMPAIGNS.md`.

### The original item, kept for its reasoning

**Opened 2026-09-10.** The sharpest finding of the go-live re-verification, and
the only one that costs money per order rather than a review cycle.

`public.coupons` holds **2 rows, both active**. Verified live:

| Property | Both rows |
| --- | --- |
| `starts_at` / `ends_at` | **null** — never expire |
| `usage_limit` | **null** — no ceiling |
| `min_order_amount` | **0** — no minimum spend |
| `max_discount_amount` | **null** — no cap |
| Shape | one **percentage 15%**, one **fixed 10 SAR** |
| `usage_count` | **0** — nothing redeemed yet |

The customer surface is **unconditional**: `CheckoutScreen.tsx` renders the
"Promo code" section with no gate, so the field is on every checkout on both
channels today. **And there is no admin screen for coupons** — the only admin
file that mentions them is `ReportsPanel.tsx`. Switching them off is a direct
database write, which is why this is yours.

**Nothing has been redeemed, so the exposure is entirely forward-looking.** The
decision is one of:

1. **Deactivate both** — the safe default if they are leftover test data.
2. **Keep them and bound them** — set `ends_at`, `usage_limit` and
   `max_discount_amount` deliberately, so a code cannot be shared publicly and
   drain margin indefinitely.
3. **Keep as-is knowingly** — coherent only if you intend an open, permanent
   discount and have priced it.

I can write the migration for whichever you pick, and can build the admin screen
`coupons` has never had. Applying it is a separate §5 approval.

### On completion

Update `docs/GO_LIVE_READINESS.md` G8 and `docs/DISCOUNTS_CAMPAIGNS.md`, and say
which of the three options was chosen and why.

## 37. One Production hygiene item from the same pass (the other was withdrawn)

**~~`latency-probe` has no source in the repository.~~ WITHDRAWN — see §23,
which already answered this and is the reason this paragraph is kept rather than
deleted.** §23 is a **closed owner decision to KEEP** the slug, taken 2026-09-03
on live evidence: the deployed body returns **HTTP 410 with a fixed JSON string
— no database call, no secret, no outbound request** — and it has **0
invocations**. Re-verified today: **0 cron jobs and 0 database functions**
reference it.

**The mistake is recorded because §23 predicted it in as many words:** *"What
must not happen is that it is treated as an unexplained orphan and investigated
from scratch."* That is precisely what happened — a re-verification pass found
the slug, confirmed the facts, and inferred an outstanding action that had been
closed a week earlier. The facts were verified; the **interpretation** was not,
and the answer was in the same file being edited. **Before recording a finding
against a live artifact, search the decision register for its name.**

**The live admin console offers Moyasar as a selectable payment provider**, with
a full credential form — the deployed `AdminDashboard` chunk ships
`providerOptions:["tap","moyasar"]`. Selecting it is inert today (the migration
is unapplied, no function is deployed), but §6 says choosing the provider is a
deliberate owner action and the console currently presents it as a dropdown.
Worth a guard rather than a redesign.

**Changed 2026-11-11, on the branch `feat/moyasar-only-20261111`:** the card now
offers `['moyasar']` only, and a stored provider other than `moyasar` opens and
saves as `moyasar`. The owner chose Moyasar the same day, so the dropdown
question is settled. The deployed console changes on merge.

## 38. Google Play first release (Android) — the five owner steps

**Status 2026-09-16: the app record exists, one AAB is uploaded to internal
testing, and the declarations are answered. Production is NOT reachable yet, and
the reason is a gate this file never carried — see step 0.**

**This section used to be 461 lines and most of it was reference, not decisions.**
That material now lives in [`PLAY_STORE_SUBMISSION.md`](PLAY_STORE_SUBMISSION.md),
which owns every Play Console answer, the Data Safety table, the artefact
verification, the reviewer path and the listing inventory. What stays here is
what this file is for: the actions that need a Google identity, a payment method
or an owner decision. Read that document first; come back here for the steps.

### Step 0 — the gate, added 2026-09-16

**Read 2026-12-21: the account is now an Organisation account, so this gate
does not apply.** Kept below as the record of why it was here.

**The developer account is personal, so Production cannot be published on
demand.** Google requires a **closed** test with **12 testers opted in for 14
continuous days**, then an application for production access that Google reviews.
**Internal testing does not count**, and internal testing is the only track this
app has. The closed track is inactive, so the clock has not started — the floor
from here is about three weeks.

Accounts created before 13 November 2023 are exempt. **Check the account creation
date first**: if it predates that, this step does not apply and the rest of the
list is the whole job. Detail, and the `eas.json` consequence:
[`PLAY_STORE_SUBMISSION.md`](PLAY_STORE_SUBMISSION.md) §2.

### The five steps, and where they stand

1. **Google Play Console developer account** — **DONE.**
2. **Create the app record** for `sa.com.spicymeal.app` — **DONE.** The package
   name is now permanent, which is what closed C6.
3. **Upload the first AAB by hand, in Play Console** — **DONE**, `v1.0.0`
   versionCode 2, on the internal-testing track. It could not be automated and
   still cannot be for a first release; the reasoning is in
   [`PLAY_STORE_SUBMISSION.md`](PLAY_STORE_SUBMISSION.md) §14.
4. **The Auth test-OTP number** (§27 steps 1-3), pasted into App content → App
   access — **DONE, and the mechanism is now proven rather than assumed.** The
   open question about whether the hosted feature bypasses a custom Send SMS Hook
   is settled: it does. Evidence in
   [`PLAY_STORE_SUBMISSION.md`](PLAY_STORE_SUBMISSION.md) §4a.
5. **Create a Google Cloud service account, grant it Play Developer API access,
   download the JSON key, and upload it to EAS** — **DONE 2026-12-21.** Service
   account `eas-play-submit@spicy-meal.iam.gserviceaccount.com` (Cloud project
   `spicy-meal`, no Cloud roles), invited in Play Console with draft-app and
   release permissions on Spicy Meal only; the owner created the JSON key and
   uploaded it to expo.dev. Uploads now go through the
   `EAS Submit (Android to Google Play)` workflow as a draft production release
   ([`PLAY_STORE_SUBMISSION.md`](PLAY_STORE_SUBMISSION.md), 2026-12-21 notes).
   The record below is kept as it was. **It was OPEN, and MEASURED
   rather than predicted.** On 2026-09-21 a submission of Android versionCode 4
   to the internal track was attempted and refused at the credential step:

   ```
   Looking up credentials configuration for sa.com.spicymeal.app...
   Google Service Account Keys cannot be set up in --non-interactive mode.
       Error: submit command failed.
   ```

   **So `eas submit -p android` cannot run at all today** — not merely "every
   release after the first is attended". The AAB exists and is uploadable by hand
   in Play Console; nothing automated can place it there.

   `eas credentials --platform android`, or a path in `eas.json`. **Do not commit
   the key itself** (§9) — and note that this one genuinely cannot pass through
   an agent session: it is a private key, and the only safe handling is for it to
   go from Google Cloud straight to EAS.

**That prerequisite is now satisfied, and the ordering it warned about was
already reversed.** §34's map-processor correction is published as `privacy_policy`
v2.3 and confirmed on the public no-JavaScript page — the artifact Play
cross-checks the Data Safety form against. The form was completed *before* the
correction rather than after, so for a window the declared precise-location
handling contradicted the published policy; it no longer does, and nothing in the
form needs revisiting. **§39 is a separate, smaller defect in the same document
and does not block the listing.**

**Still open beyond step 5:** the closed test in step 0, the feature graphic, the
descriptions, the app category and the final app name
([`GO_LIVE_READINESS.md`](GO_LIVE_READINESS.md) G4).

### What I can do once step 5 lands

Every release after the first: run the submit, watch the upload, report the Play
processing result. The listing text is already drafted in both languages
([`store/LISTING_COPY.md`](store/LISTING_COPY.md)). **The first upload was
yours**, and the production application will be too.

## 39. ~~Privacy policy — the body's own effective date said 8 September~~ — CORRECTED 2026-09-16

**Opened and closed on 2026-09-16**, by closing §34. One statement, both
languages, on explicit owner approval ("fix the date and merge 387").

**The defect.** `legal_documents.effective_date` for `privacy_policy` was
`2026-09-16` and the page rendered `v2.3 · 2026-09-16`, while the first line of
`content_en` read `Effective date: 8 September 2026` and of `content_ar`
`تاريخ السريان: ٨ سبتمبر ٢٠٢٦`. Two dates, one document, and the earlier one
claimed the Google-and-Apple map disclosure was in force a week before it was
written.

**It was the only one of the nine active documents with this mismatch**, measured
live rather than assumed — the other eight agreed, and all nine agree now.

**Why it existed.** v2.2 and v2.3 were each published by replacing exactly one
line and hashing the rest of the document, masked at that line, to prove nothing
else moved. That invariant is correct for a wording fix. For a version bump whose
effective date moves, it actively protects the stale copy of the date — because
the in-body date line is one of the bytes it certifies as unchanged.

**No version bump.** v2.3's *substance* was correct and already published; this
made the document say what its own metadata had said since publication. Bumping
would have implied a substantive change and made a fourth version in one day.

### What was done, in the order it has to be done

**1. Dry run.** The replacement was computed in a `select`, line 1 was dropped
from both the old and the new text, and the remainder hashed on each side:
identical in both languages (EN `a831b0be…`, AR `e4a7efd5…`). Total length grew by
exactly **one character** per language, which is what one digit added by one
replacement looks like.

**2. The write**, guarded on the exact pre-image hashes so it could not apply to a
row that had moved since the dry run:

```sql
update public.legal_documents
   set content_en = replace(content_en, 'Effective date: 8 September 2026',
                                        'Effective date: 16 September 2026'),
       content_ar = replace(content_ar, 'تاريخ السريان: ٨ سبتمبر ٢٠٢٦',
                                        'تاريخ السريان: ١٦ سبتمبر ٢٠٢٦')
 where document_type = 'privacy_policy' and is_active and version = '2.3'
   and md5(content_en) = 'd513a4d84ebb4d261cce2ae104c814f5'
   and md5(content_ar) = '84bf31e100317414a1a7c5819ab85536';
```

One row. The post-write hashes matched the values pre-computed from the dry run —
EN `d3e760c5dc2823e6115003d23bcc0798` / 4 623 chars, AR
`d2acff9656d3afa072feddb76947d226` / 3 744 — so the stored text is the text that
was reviewed, not something retyped into it.

**3. Nothing else moved, and the evidence is a timestamp rather than a count.**
Only `privacy_policy.updated_at` changed (08:39:10 UTC); the other eight rows
still carry their original stamps, back to 18 August.

**4. THE REBUILD — the step the first draft of this section left out.** Review
caught it on #387, and it was right to: the procedure ended at the write, which is
the exact two-step failure §34 exists to record. The no-JavaScript snapshot is
baked into `legal.html` during `vite build`, so a store's policy checker keeps
serving the old line until the site is rebuilt.

It was proven **before** merging rather than hoped for afterwards: the real
production build was run locally against the live row, and the prerendered
`dist/legal.html` — the exact artifact Vercel serves — carried
`v2.3 · 2026-09-16` / `Effective date: 16 September 2026` /
`تاريخ السريان: ١٦ سبتمبر ٢٠٢٦`, with Mapbox still at zero occurrences. Merging
#387 then ran that same build against Production, and the public page was
re-fetched to confirm it.

**Generalise it rather than just fixing it.** Both rules are now in
[`LEGAL_DOCUMENTS_AUDIT.md`](LEGAL_DOCUMENTS_AUDIT.md) §Method, which is where
somebody editing these documents will actually look:

- a dated document keeps its date in **two** places and only one of them is a
  column — move both, and take the "nothing else changed" hash *around* the date
  line rather than over it;
- publishing is **two steps**, the write and then a rebuild, because the artifact
  a store reads is baked at build time.

---

## 40. Per-size closing — the apply order, the switch, and an Arabic read

Four migrations make it possible for a branch to close **one price tier** —
"Large is out, Regular is not" — instead of taking the whole item off the menu.
Three are server work; the fourth is the switch that decides when cashiers see
the buttons.

**§40 IS NOT COMPLETE, AND AN EARLIER DRAFT OF THIS SECTION SAID IT WAS.**
The four migrations were applied 2026-09-17 and the switch was flipped 2026-09-20
07:47:05 UTC, so the mechanism is live. **What has NOT been demonstrated is the
customer-facing half.**

**Where the evidence actually stands**, from the owner's own report on 2026-09-20
and from the live audit trail:

| surface | status | evidence |
| --- | --- | --- |
| customer app greys the closed size | ✅ | owner, 2026-09-20, on build 25 |
| admin push arrives | ✅ | owner, and 8 `admin_push_outbox` rows, newest 2026-09-20 08:00 |
| branch console headline | ❌ then FIXED, **not re-tested** | reported wrong 2026-09-20; fixed by #408 the same day |
| call-centre board | ❌ then FIXED, **not re-tested** | reported wrong 2026-09-20; fixed by #408 the same day |
| **checkout refuses by name** | **NEVER TESTED** | no evidence of any kind |
| every size closed ⇒ item unorderable | **NEVER TESTED** | no evidence of any kind |

**THE CHECKOUT ROW IS THE ONE THAT MATTERS AND IT IS STILL OPEN.** It is the
entire reason builds 25, 26 and 27 exist. It has been asserted from the code and
never observed.

**HOW THIS SECTION CAME TO CLAIM OTHERWISE IS WORTH MORE THAN THE CORRECTION.**
On 2026-09-21 the owner installed build 27 and said "all works". A draft of this
section read that as covering a six-row test proposed in chat and wrote the whole
table as verified fact. **The live audit trail refutes it: ZERO writes on
2026-09-21** — no `branch_variant_availability` change (newest is 2026-09-20
08:31), no `admin_push_outbox` row (newest 2026-09-20 08:00), no order (newest
2026-09-16). Closing a size writes a row; none was written; so no size was
closed. The most likely referent of "all works" is the category-chip fixes, which
leave no trace at all — and which were the first thing the chat message asked
about.

**The rule, stated because this repository keeps paying for it: a short
affirmation does not inherit the scope of the question that preceded it.** Ask
which surfaces were exercised, or read the trail. An agreement is not a
measurement.

**What is left.** Close a size on build 27 and check the four untested rows. The
two console surfaces need re-testing because they were broken when last observed;
checkout and the all-sizes-closed case have never been observed at all. 40.4 (a
native Arabic read of five console strings) remains optional and blocks nothing.

**THE PRECONDITION IN 40.3 IS NOT DISCHARGED, AND A DRAFT OF THIS SECTION SAID
IT WAS FOR iOS.** The precondition is that **every device that can order** carries
the customer half — not that one does. Review caught the overstatement, and the
live inventory settles it: `push_devices` holds **5 active iOS devices belonging
to 5 distinct customers, last seen 2026-09-16**. Build 25, the first to carry the
customer half, was not produced until 2026-09-20. **So four devices besides the
owner's are on a build that predates it**, and a real closure would give each of
them the generic payment-step error.

One device having the fix is evidence about that device. The precondition is
about the set.

**What would actually discharge it:** confirm each of the five customers is on
build 25 or later, or accept that a closure exposes the others. The device rows
carry no app-version column, so this cannot be read from the database — it needs
either a TestFlight tester-by-tester check or a deliberate decision that the four
dormant accounts do not matter. **Neither has been done.**

**Android is the same shape, one step earlier.** versionCode 4 (`9db239ed`)
carries both the customer half and the chip fixes, but no Android device has ever
registered a push token, so nothing is exposed there today — and that is a fact
about there being no Android users at all, not about readiness.

### 40.1 Apply the four migrations, in order, each named by version — DONE 2026-09-17

Each was its own §5 action, applied on explicit approval in dependency order,
**one call per file, each verified before the next was sent**. Full record:
`docs/MIGRATIONS.md` §48, and ledger rows 97-100.

| order | file | live version | what applying it did |
| --- | --- | --- | --- |
| 1 | `20260923120000_branch_variant_availability` | `20260917122329` | created the table, the two RPCs and the sweeper arm. Closed nothing — the table is still **empty**. |
| 2 | `20260924120000_place_order_variant_availability` | `20260917123545` | **MONEY PATH** — both order functions now refuse a closed tier. Their hashes moved, which was the intended effect; the new pair is `12b6816d…` / `22e2d429…`. |
| 3 | `20260925120000_health_card_variant_coverage` | `20260917124256` | the health card and the overdue-restore alert now know the new table exists. Called live afterwards: `branch_availability` reads `healthy`. |
| 4 | `20260926120000_variant_closing_flag` | `20260917124937` | added `app_settings.variant_closing_enabled`, **defaulting FALSE**. The live value was read back as `false`. |

**Applying all four closed no size and changed nothing a customer sees, and that
was measured rather than assumed:** `branch_variant_availability` held 0 rows,
`variant_closing_enabled` was false, and orders were unchanged at 76. **Those are
the figures AT THE APPLY**; the switch was turned on separately on 2026-09-20 —
see 40.3.

**THE FLAG IS A UI GATE, NOT A SERVER INTERLOCK — an earlier version of this
section said "nobody can write a closure until step 40.3", and that was false.**
Review caught it on #396 and it was verified live rather than argued:
`set_variant_snooze` and `clear_variant_snooze` are granted to `authenticated`
and authorize on `is_admin() or is_branch_operator(branch)` **without consulting
`variant_closing_enabled` at all**. So an admin or branch operator who calls the
RPC directly — outside the console, with their own token — can create a closure
before the build ships, and an old app would then show that generic payment-step
error.

What the flag actually buys is that **the console offers no way to do it**, and
the console is the only client that calls those RPCs. The sequencing therefore
holds for anyone working normally, which is the realistic risk it was written to
manage. It does not hold against a deliberate hand-made call. If you want the
ordering to be a guarantee rather than a convention, the fix is to make the two
RPCs consult the flag — a further migration, not a setting change; say so and it
can be written.

### 40.2 Ship an EAS build carrying the customer half — ✅ BUILT AND SUBMITTED 2026-09-20

**Both binaries are built from `b7868e2`**, the merged head carrying the customer
half: iOS **1.0.0 (25)** and Android **versionCode 3**. iOS was submitted to
TestFlight the same day — the upload completed 07:19:28 and EAS reported ERRORED
anyway. **That is INTERMITTENT, not expected**: builds 26 and 27 both submitted
cleanly, so the tally is 2 of 4 and a future `ERRORED` must be investigated
rather than waved through (`docs/APP_STORE_SUBMISSION.md` §3a, corrected
2026-09-21 — an earlier version of this sentence said "the expected behaviour of
that path", which is exactly the dismissal the correction exists to prevent).
What survives unchanged: an `ERRORED` status does not mean the upload failed, so
read the log before resubmitting.

**Superseded by later builds.** iOS is now on **1.0.0 (27)** (commit `0969b1f8`,
carrying the category-chip fixes as well) and the Android artifact is
**versionCode 4** (commit `9db239ed`, with the SDK patch drift resolved).

The reason the ordering exists, unchanged: the customer app **without** this half
does not know a size can be closed. A closed tier passes every client-side check,
including the pre-submit re-read that exists so a customer never meets a raw
server refusal; `place_order` then refuses, and the app shows a **generic error
at the payment step** on a cart that looked fine. The build greys out a closed
size, blocks the item when every size is closed, and names the reason.

**"Until that build is live with customers" needed a sharper unit, and review
supplied the push on #406.** There are no public customers to roll out to: the
app is **not publicly distributed on either store** — Play is internal testing
only, iOS is TestFlight internal only. Measured live 2026-09-20: **6 distinct
people have ever placed an order, 3 of them in the last 30 days** (40 orders in
30 days, 76 all time). So the real precondition is a checkable list of testers,
not an adoption curve — and it binds **before a branch closes a size for real**,
which is when exposure actually starts, rather than before the flag is flipped.
**Re-measure before relying on this: the moment either store goes to a public
track, the bound stops holding.**

### 40.3 Turn the switch on — ✅ DONE 2026-09-20 07:47:05 UTC

**Flipped on explicit owner approval ("flip the flag"), one statement, one row.**
`app_settings.variant_closing_enabled` is now **true**, so the branch console
shows a **Close** button beside each size and the message *"Closing a single size
is not available yet"* is gone.

```
update public.app_settings set variant_closing_enabled = true where id is true;
```

**The write was verified rather than assumed, before and after.** `id is true`
was confirmed to match **exactly one** row before sending, so the predicate could
not sweep more than intended. After: the flag reads `true`, and **nothing else
moved** — `branch_variant_availability` still **0** rows, orders still **76**,
147 variants (144 active) unchanged, and the money-path pair identical on both
sides (`place_order` `12b6816d256c29b76edf947ae1a7ea77`,
`compute_order_snapshot` `22e2d42935459e7bf93abb2941b56325`).

**The console's read was performed, not merely permitted.** Checking
`has_column_privilege` answers a different question from whether the read
succeeds — the distinction ledger row 96 exists for — so the select was run under
both client roles and both returned `true`: `anon` yes, `authenticated` yes. The
console authenticates, so this is the value it now sees.

**FLIPPING IT EXPOSED NOBODY, and that is a property of there being no closures
rather than of the flag.** With `branch_variant_availability` at 0 rows, no
client behaves differently whatever the flag says. The flag gates the CONSOLE,
not the API. **Exposure begins when a branch actually closes a size** — so the
precondition that still binds is that every device which can order is on build 25
or later BEFORE a size is closed for real, not before this flip. Bound measured
the same day: the app is not publicly distributed on either store, and **6
distinct people have ever ordered, 3 of them in the last 30 days**. Re-measure
before relying on that — it stops holding the moment either store goes to a
public track.

It is reversible: set it back to false and the Close buttons disappear again.

**Server-side enforcement does not depend on it.** The flag hides a control; it
does not soften the rule. A tier closed while the flag was on stays refused by
`place_order`, and stays greyed out in the customer app, after the flag is
switched off.

**Switching it back off is therefore safe, and you do not have to reopen
anything first.** The gate is on CREATING a closure and nothing else: an
existing closed size keeps its `Closed` pill, keeps counting toward the "every
size closed" warning and the tile's **Partly closed** badge, keeps its row in the
closed-sizes card, and keeps its **Reopen** button. An earlier draft of this
section told you to reopen everything before switching off, which was
documentation compensating for a UI defect — review caught it on #395, and the
console was fixed instead.

### 40.4 A native Arabic read — engineering-drafted copy, not reviewed

Five new Arabic strings reached the branch console, the staff manual and (one of them) the customer app without a
native speaker reading them. They are stated here rather than assumed adequate,
the same way `docs/OWNER_ACTIONS.md` §26 records the delivery `ready` push copy.

| where | Arabic |
| --- | --- |
| console, closed-sizes card heading | «الأحجام الموقوفة» |
| console, close dialog title | «إيقاف الحجم مؤقتاً» |
| console, close dialog hint | «سيعود الحجم تلقائياً عند انتهاء المدة.» |
| console, sheet warning | «كل الأحجام موقوفة — لا يمكن للعميل طلب هذا الصنف.» |
| customer app, blocked item | «جميع الأحجام غير متوفرة في هذا الفرع حالياً.» |

`docs/STAFF_MANUAL.md` §4 also gained an Arabic paragraph describing the new
buttons. None of the four console strings is customer-facing money copy, so they are not blocking (the fifth string is shown in the customer app, so read it before relying on that) — but
it is the copy a cashier reads during a rush.

---

## 41. Admin push notifications — the steps that turn it on

You asked on 2026-09-18 to be told on your phone when a branch closes an item, a
size or delivery. The code is written. Behaviour, design and evidence:
`docs/ADMIN_PUSH_NOTIFICATIONS.md`.

**Progress: 41.1-41.6 are ALL DONE (2026-09-20). THE FEATURE IS LIVE AND
DELIVERING.** The owner re-added the Home Screen icon, tapped the bell, and
notifications arrive. Measured the same day: **1 subscription, 7 outbox rows,
all 7 `sent`** — real closure notices delivered to a real phone, not just the
confirmation tap.

**That tap also answered the one thing no probe could reach:** the two halves of
the VAPID key pair MATCH. `assertVapidKeyPair` runs only inside the deployed
function after the caller gate, so every external probe stopped at 401; a
successful delivery is the proof, and it is now in hand.

Only 41.7 (two optional post-checks) and 41.8 (the kill switch, for if you ever
want it off) remain, and neither is required.

**Two caveats carried forward, both recorded in
`docs/ADMIN_PUSH_NOTIFICATIONS.md`:** the deployed function bundle is
functionally identical to commit `38c50f7` but NOT byte-identical (comments
stripped in transport), and the applied migration text likewise had comments
outside function bodies trimmed — though all ten stored function bodies were
verified byte-identical against pre-computed hashes.

**THE STEPS BELOW ARE A RECORD, NOT A TO-DO LIST.** Every one of 41.1-41.6 has
been performed; they are kept because how each was done, and what went wrong on
the way, is worth more than the instruction was. Each was its own §5 action at
the time — approval for one was never approval for the next.

### The order mattered, and this is why — kept as history

**41.6 had to come last**, and the reason survives the feature being finished
because it governs any future re-install. iOS fixes an installed web app's
capabilities at install time, so an icon re-added while the VAPID key was still
missing would have installed an app that *can* receive push but has nothing to
subscribe to — and it would have had to be deleted and re-added again. **If the
icon is ever removed and restored, the bell must be re-enabled afterwards**; the
subscription belongs to the install, not to the account.

### 41.1 Apply `20260927120000_admin_push_subscriptions` — ✅ DONE 2026-09-20

**Applied 05:04:34 UTC on explicit owner approval ("apply 20260927120000"), live
version `20260920050434`, ledger row 101.** History moved 145 → 146. It created
one empty table, one nullable `app_settings` column and three
`is_admin()`-gated RPCs; the money-path pair is unmoved (`12b6816d…` /
`22e2d429…`) and the file asserted that itself.

**Applying it subscribed nobody and could send nothing — measured at the time,
and both figures have since moved:** `admin_push_subscriptions` held 0 rows and
`app_settings.admin_push_vapid_public_key` was NULL, which is exactly what 41.2
and 41.3 then supplied. All three RPCs were called and refused at their gate
(`42501`), `anon` cannot execute any of them and `authenticated` can, and
`push_devices` is untouched at 5 customer rows.

**The first attempt, on 2026-09-19, was REFUSED by the file's own assertion**
(`anon can execute save_admin_push_subscription(…)`), nothing landed, and the
file was corrected in PR #400 before this apply. Detail: `docs/MIGRATIONS.md`
§49.

### 41.2 Generate the VAPID key pair — ✅ DONE 2026-09-20

```
node scripts/generate-vapid-keys.mjs
```

It prints two values and where each goes. **It writes nothing** — not to the
repository, not to the database, not to Supabase.

**The private key goes to exactly one place: the Edge Function secret store.**
Not the repository, not `app_settings`, not a pull request, not a chat message
you would not delete (CLAUDE.md §9). The public key is public by design — it
identifies the sender and cannot sign anything — so it is safe in the database
where every client can read it.

This cannot be done the way the alert-dispatch trigger secret was (§28, generated
inside Postgres so it never crossed the wire). That works because Postgres both
makes the secret and performs the HMAC. Signing a VAPID token is ECDSA on P-256,
which `pgcrypto` cannot do, so the function must hold the key and the key must be
created somewhere. Keeping it to one place is the achievable version.

**HOW IT WAS ACTUALLY DONE, 2026-09-20 — recorded because the command above was
not the method used, and will not be the method next time either.** You have no
terminal, so `node scripts/generate-vapid-keys.mjs` was never runnable for you.
The key pair was generated in the **browser console** of the installed console,
which has the same Web Crypto primitives the script uses:

```js
const p = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'}, true, ['sign','verify']);
const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const pub = b64(await crypto.subtle.exportKey('raw', p.publicKey));
const {d: priv} = await crypto.subtle.exportKey('jwk', p.privateKey);
console.log('ADMIN_PUSH_VAPID_PUBLIC_KEY=' + pub);
console.log('ADMIN_PUSH_VAPID_PRIVATE_KEY=' + priv);
```

It prints the same two lines the script prints, in the same format, and it
writes nothing anywhere. **The private line goes straight from that console into
the Edge Function secret store and nowhere else** — in particular not into this
chat, which is the one place it would be trivially recoverable afterwards. Only
the public half was ever pasted into the conversation, and that is safe by
design.

**The first attempt was discarded rather than used, and that is the part worth
carrying.** An earlier key pair was generated and its public half shared before
the private half had been captured; the private half was then gone. Writing that
public key into `app_settings` would have bound every future subscription to a
key nothing could sign — every send refused 403, with the console showing a
healthy subscription. It was discarded and the pair regenerated. **A VAPID
public key is only usable if you still hold the private half that made it.**

### 41.3 Store the two secrets and the public key — ✅ DONE 2026-09-20

In the Supabase dashboard, **Edge Functions → Secrets**, add both lines the
script printed:

```
ADMIN_PUSH_VAPID_PUBLIC_KEY=…
ADMIN_PUSH_VAPID_PRIVATE_KEY=…
```

Optionally also `ADMIN_PUSH_VAPID_SUBJECT` — a `mailto:` or `https:` contact for
the push service operators. Left unset it is `https://app.spicymeal.com.sa`,
which is valid.

Then the **public** key into the database, which is a live write and therefore
its own action:

```sql
update public.app_settings
   set admin_push_vapid_public_key = '<the public key>'
 where id is true;
```

**The two must match.** The browser binds a subscription to the key it was given,
so if the table advertises one key and the function signs with another, every
send is refused with a 403. The sender checks this itself and answers
`misconfigured` rather than sending — but it is cheaper to paste the same value
twice than to debug it.

### 41.4 Deploy `admin-push-dispatch` — ✅ DONE 2026-09-20

`verify_jwt = false` (it is already in `supabase/config.toml`), because the
service-role path carries no user JWT and the function's own caller check is the
gate — role **and** AAL2 for an admin, exact key match for the service role.

**Deploying it sends nothing.** With no key configured it answers
`not_configured`; with a key and nobody subscribed, `no_subscriptions`.

**Deploy it AFTER 41.1, not before.** It reads `admin_push_subscriptions` and
`app_settings.admin_push_vapid_public_key`, neither of which exists until that
migration applies — so a deploy that lands first answers 500 on every call. It
breaks nothing else (no other function or client touches this path), but it
wastes a round trip and looks like a fault in the code rather than the order.

### 41.5 Apply `20260928120000_admin_push_closure_notifications` — ✅ DONE 2026-09-20

The piece that turns a real branch closure into a notification. It hangs off
`branch_availability_events` and `branch_delivery_events`, which already record
every closure, so **no closure RPC is modified** — nothing about how a branch
takes an item off the menu changes, and the file's own verification fails the
apply if any of the five closure RPCs has gone missing or learned about this
feature.

**Applying it sends nothing and notifies nobody.** It creates one empty queue,
one `app_settings` column and a cron job that finds nothing to do. It also
creates its own HMAC trigger secret, generated inside Postgres so the value
never crosses the wire, and copies the project URL from the alert dispatcher's
Vault secret.

**It implies the deploy in 41.4** — `admin-push-dispatch` gained a queue-drain
mode in the same change. Applying this without that deploy leaves notices
queueing and expiring after two hours; deploying without applying leaves the
function with nothing to claim. Neither breaks anything and neither sends, so
the order between 41.4 and 41.5 does not matter — only that both happen.

Detail: `docs/MIGRATIONS.md` §50.

### 41.6 Delete the Home Screen icon and re-add it — ✅ DONE 2026-09-20, IT WORKS

The console is already on your Home Screen as **تقفيل المنتجات**, and it was added
before any of this existed. iOS will not grant that entry push capability
retroactively. Delete it, open `app.spicymeal.com.sa` in Safari, and add it to
the Home Screen again.

Then open it and tap the bell in the header. You should get **one notification
within a few seconds** confirming notifications are on. If it does not arrive,
one of 41.2-41.4 is incomplete — the subscription itself will still have been
stored, so the control showing "on" is not evidence that sending works.

### 41.7 Two things to check afterwards, and what each tells you

**Did the project URL copy?** The migration copies it from
`operations_alert_dispatch_project_url`. If that secret was ever renamed the
copy silently does not happen, and the driver then holds every notice with the
reason written onto the row:

```sql
select name from vault.secrets where name like 'admin_push_%';
-- expect BOTH admin_push_dispatch_secret and admin_push_dispatch_project_url
```

If the URL is missing, add it. The value is the ordinary project URL, not a
secret in any real sense:

```sql
select vault.create_secret(
  new_secret      => 'https://<project-ref>.supabase.co',
  new_name        => 'admin_push_dispatch_project_url',
  new_description => 'Supabase project URL used by invoke_admin_push_dispatch.'
);
```

**Is anything stuck?** One query answers it:

```sql
select status, count(*), max(last_error)
  from public.admin_push_outbox group by status;
```

`pending` rows carrying a `last_error` about configuration mean the driver is
running and cannot reach the sender. `skipped` means they expired before it
could. An empty table means nothing has been closed since the apply.

### 41.8 If it becomes noisy

```sql
update public.app_settings set admin_push_enabled = false where id is true;
```

That stops the queueing and the sending immediately, without deleting anybody's
subscription or undeploying anything; setting it back to `true` resumes.
Notifications are one per event with no batching, by your decision on
2026-09-18 — if the volume is the problem rather than the feature, batching
belongs in the sender and can be added without touching the triggers.

---

---

## 42. Supabase API keys — move off the legacy `anon` / `service_role` keys before end-2026

**Open, and dated by Supabase rather than by us.** The legacy keys "keep working
until the end of 2026"; deletion is "Late 2026, TBC". The installed customer
app and the admin console carry the legacy `anon` key, and Edge Functions use
the legacy `service_role` key, so doing nothing means the app, the console and
every scheduled job stop working on a date Supabase picks.

The code is ready to move without an outage (`docs/SUPABASE_API_KEYS.md` §2):
it prefers the new keys once they exist and falls back to the legacy ones until
then, and receivers accept both. **The steps, in this order, each a separate
§5 action** — full detail and the verification for each in
`docs/SUPABASE_API_KEYS.md` §3:

1. Merge the functions PR (inert until step 2).
2. Create the publishable and secret keys in the dashboard (additive). Then run
   the read-only signed-out check in `docs/SUPABASE_API_KEYS.md` §4. **Steps 5
   and 6 wait until it passes**, because the app's login screen depends on it.
3. Deploy the receivers: `push-dispatch`, `admin-push-dispatch`,
   `operations-alert-dispatch`, `account-delete-process`.
4. Deploy the senders: `lazywait-sync`, `account-delete-request`,
   `account-delete-scheduler`, `order-intake`, then the rest.
5. After the console PR (#420) and the mobile PR (#421): Vercel env
   (Production and Preview) + gated redeploy. Set **both**
   `VITE_SUPABASE_PUBLISHABLE_KEY` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`;
   the second is what the `/app` web export reads.
   *Steps 3–5 DONE 2026-11-18, each on the owner's word ("deploy the 9
   key-switch functions"; "go ahead with 1 and 2" for the Vercel variables).
   An inventory of all 25 live functions found 16 already on the new-key code,
   including `push-dispatch`, `admin-push-dispatch` and
   `operations-alert-dispatch`. The other 9 were deployed from `5c78d17`,
   receiver first: `account-delete-process` v6, `lazywait-sync` v15,
   `account-delete-scheduler` v5, `order-intake` v16, `lazywait-catalog` v7,
   `lazywait-webhook` v6, `whatsapp-send-otp` v6, `whatsapp-verify-otp` v6 and
   `whatsapp-webhook` v7. Every file read back byte-identical, and each
   `verify_jwt` matches `config.toml`. Both Vercel variables were set for
   Production and Preview, and Production was redeployed from `5c78d17`. The
   live `/app` bundle now carries the publishable key and not the legacy JWT.
   The console carries the publishable key, with the legacy key as its fallback
   until step 9. Versions, hashes and checks: `SUPABASE_API_KEYS.md` §3
   "Progress".*
6. Add the key to `apps/mobile/eas.json` (small PR), then the **December** EAS
   build pair, to every tester.
   *2026-11-18: step 2 done, §4's check passed, and the `eas.json` change is
   merged (#485); see `SUPABASE_API_KEYS.md` §3 "Progress". The build pair was
   started 2026-11-18 (run 44258720558); the owner installed iOS build 29 the
   same day.*
7. Confirm no legacy-key traffic remains.
   *2026-11-18: done. No legacy-key request reached the gateway after 07:46:48
   UTC; the last one was a console window opened before step 5's redeploy.
   Build 29, the console, `/app`, the prerender and every Edge Function used
   the new keys (`SUPABASE_API_KEYS.md` §3).*
8. Verify `online_payment_enabled = false`, then deactivate the legacy keys
   (reversible). **The five frozen payment functions stop working here — owner
   decision 2026-11-09**, acceptable only while online payment is off.
   **Changed 2026-11-11:** this describes the July Tap-era bundles. Five of the
   seven Moyasar-only functions build their clients with `adminClient()` /
   `userClient()`, which prefer the new keys, so the deploy in §47.4 moves them.
   `_shared/paymentSync.ts:25` still reads `SUPABASE_ANON_KEY` directly. Read
   `SUPABASE_API_KEYS.md` §2 before step 8 if online payment is on by then.
   **Corrected 2026-11-18:** the July Tap-era bundles are no longer live. All 7
   payment functions are Moyasar bundles deployed 2026-11-13 (`payment-refund`
   2026-11-17), carry the new-key helper, and are byte-identical to the default
   branch. The one direct legacy-key read that was left in non-test code,
   `_shared/paymentSync.ts:25` (the post-payment kick to `lazywait-sync`, bundled
   into `payment-initiate`, `-verify`, `-webhook` and `-test-config`), is fixed
   in the step 9 cleanup (#487). The live bundles keep the old read until those
   four are redeployed, which is its own approval. It is idle while online
   payment is off. This is a record of what is deployed, not a
   payment decision.
   *2026-11-18: done by the owner in the Supabase dashboard, after
   `online_payment_enabled = false` was read live. It has held: every gateway
   request afterwards succeeded with no 401s, and a cash pickup test order
   (08:36 UTC) reached the POS on its first attempt and sent its
   `pos_confirmed` push (`SUPABASE_API_KEYS.md` §3).*
9. A cleanup PR removes the fallbacks. *2026-11-18: merged as #487
   (`0b7d453`) on the owner's word, after step 8 had held; the redeploys and
   the Vercel removal below remain (`SUPABASE_API_KEYS.md` §5).* **It was merged
   only once all of these held:**
   - step 8 is done and has held;
   - the logs show no legacy-key traffic;
   - `SUPABASE_SECRET_KEYS` / `SUPABASE_PUBLISHABLE_KEYS` are in the Edge
     Function secrets;
   - Vercel Production and Preview carry `VITE_SUPABASE_PUBLISHABLE_KEY`, since
     a production build without it now fails rather than falling back.

   The merge itself ships the web build (CLAUDE.md §13). After it, each of the
   following is a separate action:
   - **Redeploy the 17 non-payment functions** whose bundles change, as listed in
     `SUPABASE_API_KEYS.md` §5, one at a time.
   - **The five payment functions are not part of these redeploys.** Their
     bundles change too, four of them through the `paymentSync.ts` fix below.
     Redeploying them is a separate live payment action, which needs its own
     approval. The live bundles are Moyasar bundles that already prefer the new
     keys (read-only inventory, 2026-11-18), so step 8 does not need them
     redeployed.
   - **Remove `VITE_SUPABASE_ANON_KEY` from Vercel**, Production and Preview. No
     code reads it any more.

   **`_shared/paymentSync.ts` is fixed in this PR.** Its post-payment kick of
   `lazywait-sync` used to send `SUPABASE_ANON_KEY` as `apikey`. It now sends
   the publishable key, as `order-intake` does. The live payment bundles keep
   the old kick until they are redeployed, and after step 8 that kick should be
   treated as refused at the gateway. The cost is at most about a minute of POS
   latency, and only while online payment is on: the next once-a-minute cron run
   picks the order up.

**Rollback:** up to step 8, reactivate the legacy keys; no redeploy needed. After
step 9's redeploys, reactivating them does not help, because those functions no
longer read a legacy key. Restore the new-key secrets, or redeploy the
pre-step-9 bundle (`SUPABASE_API_KEYS.md` §3).

## 43. Privacy policy — device location is used for more than the delivery pin

**Opened 2026-11-10.** `privacy_policy` v2.3 says the device location is used
*"only while you are choosing a delivery point on the map"*. The app also uses
it on the pickup tab, to list the nearest branches, and at checkout, to warn
when the delivery pin is far from the customer. Neither of those sends the
location anywhere, and both are in the app customers already have. So this is a
disclosure gap that applies now, not something the next build introduces.

The exact replacement text in both languages, the evidence, and the publishing
steps are in `docs/legal/PRIVACY_POLICY_LOCATION_USES_CORRECTION.md`. Publishing
means editing a live `legal_documents` row, which is a §5 action: copy-paste in
the admin console, bump to **v2.4**, set the effective date.

**The English can go first.** The Arabic is engineering-drafted and joins §35.
A correct English disclosure beside an unchanged Arabic one is better than both
incomplete.

**Read with the card-payment privacy draft (added 2026-11-14).** The proposed
card-payment publishing plan (§47.15; you decide it) publishes `privacy_policy`
once, in both languages, in one session before §47.18, and carries this
location line in that same version, as a separate replacement: not on its own,
and not English first. The v2.4 and "The English can go first" above were
written on 2026-11-10, before that plan, and the two cannot both hold. Decide
which applies before publishing either
(`legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md`, Open owner decisions, item 1).
Publishing this line first is still possible, and this gap applies today, while
the card session waits on the gaps listed at the top of §47. But then the
card-payment version moves on (2.5 or 3.0), and every anchor and hash in that
draft must be re-checked before its session.

**Done looks like:** this line active in both languages, in v2.4 or in the
card-payment version (above); the public `/privacy` page showing it, checked
with scripts stripped after the rebuild (§34); and this section marked closed
with the date.

## 44. PDPL — what the law requires, read against SDAIA's texts, and what only you or counsel can settle

**Opened 2026-11-10.** Every item below was read against SDAIA's published texts
that day: the PDPL, its Implementing Regulation (IR), the Transfer Regulation and
the Register Rules. The full addresses are in `docs/RECORD_OF_PROCESSING.md`
(Sources). The Arabic texts govern. **None of this is legal advice.** It is what
the texts say, so that counsel's time goes on judgement rather than on finding
the rules.

### For you, now — no counsel needed

1. **Register the controller on SDAIA's National Data Governance Platform.**
   Whether registration is *required* depends on criteria (item 4 below). But
   the breach-notification e-service will not accept a filing without a valid
   registration certificate, so an unregistered controller cannot meet the
   72-hour rule through it (`INCIDENT_RESPONSE.md` §10b).
2. **Name the breach notifier and a deputy** in `INCIDENT_RESPONSE.md` §10b.
3. **Decide three retention periods** (`RECORD_OF_PROCESSING.md`, Findings):
   - sign-in send records (`whatsapp_message_logs`), which today are kept until
     the account is deleted, with no time limit;
   - inactive push device records. Turning notifications off stops sending but
     keeps the token until the account is deleted;
   - the figure behind "the period required by tax and accounting law" for
     orders.

   Each period then needs a small sweep, which is a migration and a §5 apply.

### For counsel

4. **Registration and a data protection officer.**
   - **Registration** (Register Rules Art 2) is required of public entities,
     controllers whose main activity is based on processing personal data,
     controllers of sensitive data, and individuals processing beyond personal
     use.
   - **A DPO** (IR Art 32) is required where core activities involve regular and
     systematic monitoring of data subjects, or are based on sensitive data.
     SDAIA's DPO Rules list "location tracking" as an example of monitoring. The
     app takes a delivery pin per order, and location only while the app is open
     (activity 5 in the record). A free-text allergy note could be health data.
   - Counsel decides whether either applies. SDAIA offers a DPO guiding tool on
     the platform.
5. **A transfer basis for every recipient outside the Kingdom** (PDPL Art 29;
   Transfer Regulation Arts 2–7, as replaced by Resolution 1840, 1 Sep 2024):
   - **No adequacy list has been published**, so Germany has no adequacy finding.
   - The safeguards are SDAIA's standard contractual clauses (v1.0, used
     unedited — an edited copy is "not recognized"), binding common rules, or an
     accreditation certificate.
   - A **risk assessment is required before** a transfer under Art 4.
   - **The open question:** which Art 4(2) case covers *ongoing* cloud hosting
     for a controller that is not part of a multinational group. The "service to
     the data subject" case names only an accreditation certificate, and the
     time-limited case does not fit ongoing hosting.
   - The privacy policy today says only *"we rely on the data protection
     commitments in our contract with that provider"*.
6. **Marketing consent — the most consequential item here.**
   - **What the texts say:**
     - PDPL Art 25 allows advertising to a person's own means of communication
       only with *"the prior consent of the targeted recipient"*, plus a clear
       way to stop;
     - IR Art 11 requires consent to be documented with time and means, and *"a
       separate consent shall be obtained for each Processing purpose"*;
     - IR Arts 28–29 require evidence of consent, and an opt-out as easy as
       opting in.
   - **DECIDED 2026-11-18 — opt-in.** The owner switched marketing push to
     opt-in ("if nothing breaks"): `promosEnabled: false`, offers start only
     from the Profile toggle, and the consent-screen copy says so (§10). It
     reaches customers in the next EAS build. Existing rows with offers on were
     **not** reset — a separate decision. Option (c)'s consent record is still
     open, and so is counsel's read of whether the toggle alone meets IR Art 11's
     "documented with time and means". The analysis below is kept as written.
   - **What the app did when this was written:** offers are opt-out — on when notifications are
     granted (CLAUDE.md §7). #425 now *tells* the customer before the OS prompt,
     but one tap still grants two purposes, order updates and offers, and nothing
     records it.
   - **Against that wording:** an offers channel switched on by default without a
     marketing-specific consent step does not match it. IR 28(1)'s "prior
     interaction" exception has no counterpart in PDPL Art 25 or IR Art 29, and
     both 2025–26 drafts narrow or remove it.
   - **The engineering options, smallest first:**
     - (a) keep opt-out as an accepted risk;
     - (b) put a separate "occasional offers" choice on the consent screen and
       register with the customer's answer;
     - (c) (b) plus the consent ledger proposed in
       `docs/decisions/0002-consent-ledger.md`, which is what "documented" asks
       for.

     Moving to opt-in is the one-line revert CLAUDE.md §7 already records
     (`promosEnabled: false`). Doing it properly is (c).
   - **Any change to who receives offers is a §7 owner decision** (2026-08-20,
     re-confirmed 2026-11-09, changed to opt-in 2026-11-18). This item asked you
     to revisit it with counsel, not assume the answer.
7. **The record of processing.** PDPL Art 31 and IR Art 33 require it to be
   written, kept current, available to SDAIA on request, and kept for five years
   after the processing ends. `docs/RECORD_OF_PROCESSING.md` is the engineering
   draft. Its lawful-basis column is engineering's reading.

### Two drafts to watch, neither of them law at the time of writing

- **SDAIA's October 2026 consultation on the Implementing Regulation** (6 October
  to 5 November 2026, confirmed by Umm Al-Qura) proposes, among other changes:
  - **an express duty to store personal data within the Kingdom** (Art 23);
  - 72-hour breach notice for **every** breach, not only harmful ones;
  - a registration trigger for controllers that transfer data abroad.

  It takes effect 60 days after publication if adopted. The first change would
  make item 5 a migration rather than a contract.
- **The April 2025 draft** carries similar registration triggers. The content of
  both drafts is from published law-firm summaries and SDAIA's consultation page;
  the October draft's own text could not be read.

**Done looks like:** items 1–3 performed, items 4–7 answered by counsel in
writing, with each answer reflected in `RECORD_OF_PROCESSING.md` and
`GO_LIVE_READINESS.md` §A, and this section closed with the date.

## 45. Store deadlines, November 2026 to April 2027 — the console steps

**Opened 2026-11-10.** These are answers you give in Play Console and App Store
Connect; none of them is code. The answers are drafted in the store records, and
each was checked against Google's or Apple's own page on 2026-11-10. (§43 and §44
are the PDPL sections above; this note predates their merge.)

| By | Step | Where the answers are |
| --- | --- | --- |
| **Now** | **Play: declare trader status.** *"Starting in November 2026, you must declare your trader status in Play Console."* | `PLAY_STORE_SUBMISSION.md` §16 |
| **Now** | **App Store Connect: answer DSA trader status.** Apple's upcoming-requirements page records that apps without it are removed from the EU storefront | — |
| **Before the first App Review submission** | **Search the App Store Connect email for `ITMS-91061` and `ITMS-91065`** against builds 24–27. Two SDKs in the app are on Apple's privacy-manifest list | `APP_STORE_SUBMISSION.md` §5 |
| **12 January 2027** (and on any update from 16 November 2026) | **App Store Connect: the two new age-rating descriptors.** Dating and Relationships: No. **Shared Location is your call**, with No recommended | `APP_STORE_SUBMISSION.md` §10 |
| **27 January 2027** (30-day self-extension available) | **Play: the precise-location declaration**, two questions | `PLAY_STORE_SUBMISSION.md` §16 |
| **1 February 2027** | **Play, App bundle explorer: read 16 KB support** on the uploaded bundle. Updates that fail cannot be released after this date | `PLAY_STORE_SUBMISSION.md` §16 |
| **February 2027** | **Play, App bundle explorer: read the DEX size.** The DEX rule applies above 10 MB | `GO_LIVE_READINESS.md` C11 |
| **February 2027, once in production** | **Play, Android vitals → Memory.** The new memory thresholds apply to every app, with no size floor, and are judged on real users' devices | `PLAY_STORE_SUBMISSION.md` §16 |
| **When convenient** | **Decide tablets:** Android 16 shows the app full-width in landscape on screens of 600 dp and wider | `PLAY_STORE_SUBMISSION.md` §13 |
| **When convenient** | **Decide App Store availability.** Limiting it to Saudi Arabia removes Brazil's A16 consequence of answering Shared Location "Yes" | `APP_STORE_SUBMISSION.md` §10 |

**Done looks like:** each step done, with the date written back into the record it
points at, and the matching `GO_LIVE_READINESS.md` row — B8, B10, C9 to C13 —
moved off ⬜.

## 46. Addresses an admin can store — one secret and three redeploys

**Opened 2026-11-11.** Three Edge Functions connect to an address an
administrator stored, and each now checks it more strictly **in the
repository**. `email-test-config` validates the SMTP endpoint (it checked
nothing before) and no longer shows the connection error's text.
`admin-push-dispatch` admits only the four browser push services and no
explicit port. The shared SMTP guard requires a mail port. **None of this runs
until each function is redeployed.** Behaviour and evidence:
`docs/OPERATIONS_ALERTS_DIGEST.md` ("What the SMTP guard cannot see") and
`docs/ADMIN_PUSH_NOTIFICATIONS.md` ("A public hostname was not enough").

Each step is its own §5 action. Approval for one is not approval for the next.

**Status 2026-11-18: all four steps DONE.** Step 2 was done last, below.

- **Step 3:** the owner set `SMTP_ALLOWED_HOSTS` in the dashboard (Edge
  Functions → Secrets), to `mail.spicymeal.com.sa`. An agent cannot read a
  secret's value, so the evidence is step 1's test email, below.
- **Steps 1 and 4,** on the owner's approval naming both ("deploy
  email-test-config and operations-alert-dispatch"), each from the default
  branch at `0dd6a20`:
  - `email-test-config` went v5 → **v6**, `verify_jwt` true.
  - `operations-alert-dispatch` went v4 → **v5**, `verify_jwt` false.
  - Each bundle is 8 files and read back from Supabase byte-identical. The
    dispatcher's read-back was taken independently of the test function's.
  - Live **v4**, not v1, was what ran before, and its five-file bundle had no
    `smtpTarget.ts`. So until this deploy, the dispatcher checked nothing and
    did not read step 3's secret.
- **The deploys sent nothing.** `external_dispatch_enabled` was read false
  first, and neither function was invoked.
- **Step 1's "done looks like" is met:** the owner pressed "Send test email" in
  the console after both deploys, and on 2026-11-18 confirmed that it arrived.
  The relay therefore passes the new guard with `SMTP_ALLOWED_HOSTS` set, which
  is the only evidence available that the secret's value is right.
- **Step 2,** on the owner's approval ("deploy admin-push-dispatch"), from the
  default branch at `0dd6a20`:
  - `admin-push-dispatch` went v2 → **v3**, ACTIVE, `verify_jwt` false (ezbr
    `666eaca5…`).
  - The bundle is 8 files (`index.ts` and `_shared/` `adminAuth`, `adminPush`,
    `apiKeys`, `cors`, `publicHost`, `supabaseClient`, `webPush`), and it read
    back from Supabase byte-identical.
  - **Pre-check, read-only:** 1 subscription, on the list of the four browser
    push services, with no explicit port; 0 queued outbox rows. So the new rule
    could not drop the live subscription, and the deploy had nothing to send.
  - Live **v2** was older than the repository: it accepted any public host and
    had no explicit-port refusal, it checked the service role with a plain
    string compare, and its bundle had no `apiKeys.ts`. v3 carries the
    2026-11-11 endpoint rule and the `isServiceCall` check
    (`docs/SUPABASE_API_KEYS.md`).
  - **Step 2's "done looks like" is met:** after the deploy the owner turned the
    bell off and on in the installed console, and the confirmation notification
    arrived. That proves v3 delivers to the existing subscription.
  - **Customer push is untouched:** `push-dispatch` (`CLAUDE.md` §7) was not
    deployed or changed by this step.

1. **Redeploy `email-test-config`.** The live relay passes the new guard.
   Measured read-only on 2026-11-11, by counts only: the one email-provider row
   is enabled, uses a mail port, and has a host that passes the lexical rules.
   **Done looks like:** the console's "Send test email" to
   your own address arrives. If it shows a code in parentheses instead, the
   sentence before the code says which setting to change.
2. **Redeploy `admin-push-dispatch`.** The live subscription passes the new
   rule, measured the same way: 1 subscription, on the list, no explicit port.
   **Done looks like:** the bell's test notification still arrives on your
   phone. If `docs/SUPABASE_API_KEYS.md` step 3 has not been done yet, one
   deploy of this function covers both changes.
3. **Before alert mail is turned on: set `SMTP_ALLOWED_HOSTS`** as an Edge
   Function secret, to the relay's name, which is `mail.spicymeal.com.sa` today.
   It is the only rule that refuses a public name that resolves into private
   space. Secrets are project-wide, so it pins the test button as well.
   **Done looks like:** "Send test email" still arrives.
4. **Before alert mail is turned on: redeploy `operations-alert-dispatch`.**
   LIVE VERIFY first, in the dashboard, which version runs. The only recorded
   deploy is v1 (2026-09-07 07:18:43 UTC). Its five-file bundle predates the
   SMTP guard, which merged on 2026-09-14, so if v1 is what runs, the
   dispatcher checks nothing and ignores step 3. Redeploying is harmless while
   dispatch is off, because the handler returns `disabled` before it reads the
   endpoint. If `docs/SUPABASE_API_KEYS.md` step 3 is still pending, one deploy
   covers both.
5. Then §28 step 4, which turns alert mail on.

**What this does not touch:** customer push (`push-dispatch`, `CLAUDE.md` §7)
is a different function on a different channel and is unchanged. There is no
migration and no data change.

**Done looks like:** steps 1 to 4 done, with the date of each written here and
in the two documents above.

## 47. Moyasar go-live — the owner steps, in order

**Opened 2026-11-12.** On 2026-11-11 the owner decided that Moyasar is the
payment provider (CLAUDE.md §6). The branch `feat/moyasar-only-20261111` makes
Moyasar the only provider in the code, the tests and the documents. **Merging it
changed nothing a customer can do**: online payment was off, and every payment
function in Production was then still a July Tap-era bundle (deployed since:
47.4). (§46 is the admin-address guards,
#442.)

The runbook behind these steps, with the detail of each, is `PAYMENTS.md`; this
section is the owner's checklist. **Every numbered step below is its own
CLAUDE.md §5 approval**, named when it is due. Approval for one step is not
approval for the next. **None of them had been done on 2026-11-12.** Where a step needs a secret, the value goes into the
console or the Supabase dashboard, never into a chat.

**Newest read, 2026-11-24 (read-only, about 12:15 UTC): `app_settings.online_payment_enabled` is TRUE, the `payment-refund-worker` cron job is ACTIVE, and 19 online orders have `payment_status` paid.** This supersedes "Online Payment is still off", "card payments are still off" and "the refund job is inactive" in the dated progress notes and the before-picture below, which describe 2026-11-11 to 2026-11-13. Of steps 47.10 to 47.19 only 47.16 carries a DONE mark; **how and when the others were done, if they were, is not recorded in this section**, and the store answers that depended on the switch being off are flagged in §65.

**Progress, 2026-11-13, evening: 47.7-47.9 are DONE, and 47.10 is next.** The
owner saved the TEST keys and webhook token (Test connection: "Connection OK"),
registered the TEST webhook and entered its code (the verification event was
recorded at 18:21:57 UTC), and ran the sandbox: an approved card read paid at
1.00 SAR, and the decline card left its invoice `initiated`, which is correct
(47.9 now says why). A read-only check at 22:37 UTC found no order, payment
record or refund changed. **The payment row is enabled, in TEST mode, since
18:17:02 UTC**, because the sandbox refuses a disabled row, so 47.14 is now a
check rather than a switch. Online Payment was still off at that read (on by 2026-11-22, see the newest read above). Evidence: CLAUDE.md §6.

**Read `readiness/20261113-card-payments-gaps.md` before 47.15 and 47.17, not
only before 47.18** (moved here from 47.18 on 2026-11-14). It lists 31 verified
gaps: 12 must be fixed before card payments go live (PG-01 to PG-11 and PG-31),
9 need your decision (PG-12 to PG-17, PG-19, PG-20, PG-30), and 10 are real but
not card blockers. Some of the fixes change the app, so they must be in the
47.17 build, or they need another build and another store review: PG-03 (a
cancelled order still shows Resend), PG-04 (closing the payment page unpaid
blocks that phone's next order, cash included: "Pay another way", or the in-app
disclosure if you accept the lock), PG-05 (the below-1.00 SAR message, which
47.17 would otherwise ship saying "Use fewer points"), PG-20 (an order reference
to quote, if you choose the code fix) and PG-31 (the checkout summary can show
0.00 while the card page asks for the full amount). Others change what the
47.15 documents must say: PG-04, PG-06, PG-12 and PG-13. Each fix is its own
pull request and approval.

**Progress, 2026-11-13 (afternoon; superseded above on what is next and on the
row's state): 47.1-47.6 are DONE. The owner approved 47.2-47.5 together,
each step named, in one multi-select, and 47.6 in a separate answer, then did
47.6 in the dashboard, because the connector cannot delete a function. 47.7 is
next.** Evidence: `MIGRATIONS.md` ledger rows 114-116 and CLAUDE.md
§6. Card payments were still off at that read: the payment row was **disabled** (its last write is
2026-11-11 10:55:54 UTC, before the read below that called it enabled, so that
read was wrong on this point), so 47.14
must turn it back on, and `refund_trigger_secret` is already present on the row
(length 64), so 47.16 generates nothing and only re-enables the job.

**Live state, read-only, 2026-11-11 (the before-picture):**

- `app_settings.online_payment_enabled` is **false** since 10:56 UTC. An admin
  had switched it on that morning with Moyasar in TEST mode; the owner switched
  it off;
- the payment row (`integration_settings`, `provider_type = 'payment'`) is
  provider `moyasar`, **enabled** (wrong when written: the row's last write, which
  disabled it, is 10:55:54 UTC, before this read), mode `test`, with a test
  publishable key.
  Tap's `merchant_id`, `source_id` and `transaction_expiry_minutes` are still in
  its `public_config`;
- `20260824100000` is unapplied, so `begin_payment_attempt`,
  `begin_session_attempt` and `payment_records.provider_checkout_ref` do not
  exist;
- `payment_records` holds only `tap` rows: 6 failed, 3 initiated and expired,
  0 paid. `order_refunds` is empty;
- the `payment-refund-worker` cron job is inactive (on 2026-11-11; switched on 2026-11-19, 47.16). `refund_trigger_secret` is
  not in Vault. **Whether it is in the payment row's `secret_config` is not
  settled here:** `BACKUP_RECOVERY.md` §4.3 lists that key name on the row on
  2026-11-11 (names only), while the Moyasar work's notes say it must be
  generated. 47.16 checks before it writes.

### The order is not a preference

Each step either refuses to run out of order or breaks something if it does.
The apply/deploy order is enforced in three places: the migrations refuse
(`20261003120000` before `20260824100000`, `20261004120000` before
`20261003120000`), the deploy workflow prints the order, and
`deployFunctionsWiring.test.ts` fails if the guidance drops a step.

### 47.1 Merge the pull request

**Done looks like:** the merge commit is on `claude/project-build-ie4b56`.

What a merge does by itself, because the console and `/app` deploy on merge
(`DEPLOY.md` §9):

- the console's Integrations → Payments panel says **"Deploy the Moyasar payment
  functions first."** It hides the July function's key readings, which describe
  Tap's keys, and disables Test connection. That is expected until 47.4;
- Settings → Payment Methods lets Online Payment be switched **on** only while the
  payment row is enabled, names Moyasar and is in live mode. *Corrected
  2026-11-26: since 2026-11-18 the console accepts live OR test mode
  (`src/lib/onlinePaymentGate.ts`, §60); "live mode" was the 2026-11-13
  position.* Switching it off is
  always allowed. **This guards the console control, not the setting:**
  `set_payment_settings` checks `is_admin()` alone, so a direct call can still
  turn it on;
- the web build (`/app`) never offers online payment, whatever the setting says;
- old Tap payment records on an order's receipt are shown read-only, with a note
  that the provider is no longer used.

### 47.2 Apply `20260824100000_moyasar_payment_provider`, by version

**DONE 2026-11-13 17:19:42 UTC**, live `20261113171942` (ledger row 114). All
three done-checks below read as expected.

Its sha256 is
`4c0123c91969ee10bc52b2f5221597bb516fc7fabe7f904d3e8b88215e93ef5e` (274 lines /
14 529 bytes). Re-hash the merged copy before sending (CLAUDE.md §15).

**This file used to be the frozen one.** It is now step 1 of the apply order,
and it still sorts ahead of every outstanding file, so **name it by version and
never apply "whatever is outstanding"** (CLAUDE.md §8).

**Done looks like, read-only:**

```sql
select count(*) from supabase_migrations.schema_migrations
 where name = 'moyasar_payment_provider';                      -- 1
select proname from pg_proc
 where pronamespace = 'public'::regnamespace
   and proname in ('begin_payment_attempt', 'begin_session_attempt');  -- 2 rows
select column_name from information_schema.columns
 where table_schema = 'public' and table_name = 'payment_records'
   and column_name = 'provider_checkout_ref';                  -- 1 row
```

### 47.3 Apply `20261003120000_moyasar_only_payments`, by version

**DONE 2026-11-13 17:26:09 UTC**, live `20261113172609` (ledger row 115). Five
of the seven hashes in `MIGRATIONS.md` §55 read back exactly; the other two were
stale records, corrected there, and the live bodies equal the merged file.

Fingerprint and the expected post-apply hashes: `MIGRATIONS.md` §55. Re-hash the
merged copy first. It refuses to apply before 47.2.

What it changes once applied:

- `begin_session_attempt` gets the loyalty multi-spend guard, so a customer
  cannot pay two live sessions with the same points;
- both attempt functions refuse a total under 1.00 SAR, Moyasar's invoice
  minimum;
- `begin_session_attempt` refuses a checkout session with a line of more than
  50 of one item, before any payment, matching the cash cap;
- `confirm_order_payment` refuses, under the order's row lock, a payment for an
  order another payment has already paid;
- the refund driver runs only for a `moyasar` row, and the refund ledger falls
  back to `moyasar` instead of `tap`;
- the Operations Health payment card's "configured" test follows Moyasar's
  rules, and staff alerts read **Payment / Moyasar** and **الدفع / Moyasar**.

**The money path is untouched**, and the file asserts it: `place_order`
`12b6816d…`, `compute_order_snapshot` `22e2d429…`.

**Done looks like:** one history row named `moyasar_only_payments`, and the
function hashes in `MIGRATIONS.md` §55 read back read-only.

### 47.4 Deploy the seven payment functions, as one set

**DONE 2026-11-13, 17:29:50-17:38:54 UTC**, all seven from `b17ee00`:
`payment-initiate` v9, `-verify` v5, `-webhook` v7, `-return` v9, `-refund` v4,
`-test-config` v6, `-admin-test-return` v1, `verify_jwt` exactly as listed below.
Every bundle was read back from Supabase and is byte-identical to the merged
source (54 files). Probes sent nothing real: unauthenticated calls to the three
JWT functions answer 401 (from the gateway, which proves `verify_jwt`, not the
handler's own gate); `payment-refund` answers 200 "disabled" while the row is
disabled, before any secret check, so repeat that probe after 47.14 and expect
401. `payment-webhook` answers an ordinary event 200 "ignored" now, but checks a
`webhook_verification` event's token even while disabled, by design. The deploy spanned nine
minutes rather than one call; with the row disabled throughout, no payment could
be opened against a mixed set.

`payment-initiate`, `payment-verify`, `payment-webhook`, `payment-return`,
`payment-refund`, `payment-test-config` and `payment-admin-test-return`, together
(`DEPLOY.md` §12). **Only after 47.2 and 47.3.** Without 47.3 the session flow
opens payments with no loyalty multi-spend guard, and only `payment-initiate`'s
own check enforces the 1.00 SAR minimum.

A new payment bundle beside an older one can open a Moyasar invoice that nothing
confirms, so deploy all seven in one run.

**Done looks like, read-only** (Supabase dashboard or `list_edge_functions`):

- all seven show a new version deployed today;
- `verify_jwt` is **false** on `payment-webhook`, `payment-return`,
  `payment-refund` and `payment-admin-test-return`, and **true** on the other
  three, matching `supabase/config.toml`;
- the console's Moyasar panel no longer says "Deploy the Moyasar payment
  functions first."

This deploy also makes `payment-test-config`'s AAL2 admin gate live, which closes
the exception recorded in `GO_LIVE_READINESS.md` D3. Customer checkout stays
refused while the row is in TEST mode: `payment-initiate` answers
`{status:'disabled', reason:'test_mode'}`. *This is the 2026-11-13 position.
Since 2026-11-18 the refusal is conditional: it gives way when the Edge Function
secret `PAYMENT_ALLOW_TEST_CHECKOUT` is exactly `true` and, in the code written
2026-11-22, only for a customer listed in `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS`
(§60; that code is recorded as deployed 2026-11-22 and redeployed 2026-11-24,
`CLAUDE.md` §6; whether either secret is set is not known from the repository).
Corrected 2026-11-26.*

### 47.5 Apply `20261004120000_drop_tap_payment_rpcs`, by version — after 47.4

**DONE 2026-11-13 17:45:00 UTC**, live `20261113174500` (ledger row 116).
`tap_begin_%` functions: 0. The first attempt expired at the connector's
confirmation prompt and landed nothing.

Fingerprint: `MIGRATIONS.md` §56. **Only after 47.4**: the July
`payment-initiate` still calls both functions on its Tap branch. It refuses to
apply before 47.3.

**Done looks like:** `select count(*) from pg_proc where proname like
'tap_begin_%'` returns 0.

### 47.6 Delete the old `tap-admin-test-return` function

**DONE 2026-11-13 by the owner**, in the dashboard (the Supabase connector cannot
delete a function): at 18:01:54 UTC `tap-admin-test-return` answered 404 and
`payment-admin-test-return` 200. Approved 2026-11-13 (the owner's answer "Yes, after the deploy"); nothing in the code calls it (only comments and tests that assert it
is gone).

A deletion is a destructive Production action. Do it only after 47.4, because
the new `payment-test-config` points its sandbox return at
`payment-admin-test-return`.

**Done looks like:** the function list has no `tap-admin-test-return`.

### 47.7 Enter the TEST keys and the TEST webhook token in the console

**DONE 2026-11-13** by the owner: TEST keys and webhook token saved, and Test
connection answered "Connection OK". Re-read 2026-11-14 by name and length
only: `moyasar_test_secret_key` (48) and `moyasar_test_webhook_secret_token`
(34).

Admin → Integrations → Payments (the Moyasar card): the test secret key, the
test publishable key, and a test webhook secret token you choose. The token is
the value you will also type into Moyasar in 47.8.

**Done looks like:** the Moyasar panel's readiness rows read OK for "Key for
mode (test)", "Key prefix (sk_test_)" and "Webhook secret (test)", and **Test
connection** answers "Connection OK".

**A badge that can mislead:** the card's per-field "configured" badge reads the
whole row, and Tap's July keys are still in `secret_config`. So every Moyasar
secret field can read "configured" while empty. Trust the panel's readiness
rows, not the badge.

### 47.8 Register the TEST webhook in Moyasar, then enter its code within 30 minutes

**DONE 2026-11-13** by the owner: the `webhook_verification` event was recorded
at 18:21:57 UTC, and its code was entered in Moyasar. The eight payment events
that followed (18:24-18:58 UTC) show the webhook was verified, because Moyasar
delivers none before.

**Only after 47.4 and 47.7.** The July `payment-webhook` answers Moyasar's
one-time verification event with 200 and records nothing, and Moyasar never
sends it again. Without the token saved, the new function refuses it (401).
Either way the code is lost and a new one must be requested.

1. Moyasar Dashboard → Settings → Webhooks, in test mode. URL:
   `https://wxfmmnihidsdyemasstf.supabase.co/functions/v1/payment-webhook`.
   Secret token: the value from 47.7.
2. Moyasar sends one `webhook_verification` event. The console's Moyasar panel
   shows the six-digit code for 30 minutes, with the time it arrived and the
   deadline.
3. Enter the code in Moyasar within 30 minutes. Five wrong entries lock it.
   Moyasar delivers no event to the webhook before it is verified.

If the code is missed, request a new one in Moyasar.

**Done looks like:** Moyasar shows the webhook as verified.

The code lands in `integration_sync_logs`, which an admin or an accountant,
signed in at AAL2, can read (`is_staff()`). Branch and call-centre staff cannot.
It is short-lived and useful only with access to the Moyasar dashboard.

### 47.9 The sandbox test, from the console

The sandbox is the console's admin test, **not** a customer order. Customer
checkout is refused in TEST mode by design, so a test card can never pay for a
real order. *(The 2026-11-13 position, qualified 2026-11-26: that holds only
while the §60 secret `PAYMENT_ALLOW_TEST_CHECKOUT` is unset.)*

**It needs the payment row ENABLED**, which this list otherwise reaches only at
47.14: with the row disabled, Run answers "Enable Moyasar first." Enable it here,
in TEST mode. That lets no customer pay, because the Online Payment switch stays
off and `payment-initiate` refuses customer checkout in TEST mode (*as of
2026-11-13; since 2026-11-18 only while `PAYMENT_ALLOW_TEST_CHECKOUT` is unset,
§60, and the Online Payment switch has since been turned on, read live
2026-11-24*). (Found
2026-11-13, when the row had been disabled since 2026-11-11.)

1. Moyasar panel → run the sandbox checkout. It opens an isolated **1.00 SAR**
   TEST invoice, linked to no order, in a browser tab.
2. Pay with Moyasar's test cards: mada `4201320111111010`; Visa
   `4111111111111111` (3-D Secure challenge) or `4111114005765430`
   (frictionless); Mastercard `5421080101000000`. For a decline, mada
   `4201320000311101`.
3. Read the result back in the panel.

**Done looks like:** an approved card reads paid, at `1.00 SAR` (until the
2026-11-13 console fix the line read "100 SAR", Moyasar's halalas printed as
riyals; the charge was always 1.00), the decline card leaves its invoice
`initiated`, and no order changed.

**A decline does not read failed.** Check reads the Moyasar **invoice**, and a
declined payment does not close it: the invoice stays `initiated`, still
payable, so a customer can try another card on the same page (`PAYMENTS.md` §2,
"An attempt stays open after a declined card"). The failed payment itself shows
in Moyasar's dashboard, under Payments. Until 2026-11-13 this line said the
decline card reads failed; that was wrong.

**Two things the sandbox page may show:**

- Moyasar's 3-D Secure test page (an "ACS emulator"). For the decline card,
  choose **(Y)**: the check passes, and the test bank then declines the card,
  which is the decline being tested. **(N)** fails earlier, at 3-D Secure.
- "Previous payment is in process": that invoice already has an attempt open,
  and Moyasar allows one at a time. Close the tab and press Run again for a
  fresh invoice.

**The Arabic page cannot be checked here.** The admin test adds no `lang`
(only customer checkout does, from the app's language), so its page is English.
Check Arabic at 47.18, on a phone set to Arabic; `lang=ar` is undocumented
(47.19).

**Done 2026-11-13, 18:17-18:58 UTC.** The approved mada test card read paid; the
decline card, through the 3-D Secure test page with (Y), left its invoice
`initiated`; Moyasar's eight payment events were each logged as
`unknown payment`, as designed for an invoice with no attempt. 82 orders (the
newest from 17:43, before the test), the 9 `tap` payment records and an empty
`order_refunds` were unchanged.

**What this does NOT test:** the app's payment WebView, Apple Pay, or the return
to the app. Apple Pay in Moyasar's sandbox succeeds only for 200.00-300.00 SAR,
and this invoice is 1.00 SAR. Those are covered by 47.18.

### 47.10 Choose the static-IP proxy service

Moyasar refuses live secret-key calls from any address that is not on its
**Allowed IPs** list (Dashboard → Settings → API Keys). Supabase Edge Functions
have no fixed outbound address. The owner chose a static-IP outbound proxy
service on 2026-11-11.

**You need from the service:** its URL (`http://` or `https://`, with
`user:pass@` if it uses credentials) and **every** outbound IP it can use.
Prefer an `https://` proxy URL where the service offers one: the proxy's own
credentials travel in clear to an `http://` proxy. With an `https://` target the
proxy only tunnels, so it never sees the Moyasar key.

**Not yet proven, and it matters:** the code uses `Deno.createHttpClient` with a
proxy. Supabase's documentation does not mention it. The edge-runtime source has
it from 1.69.0 (the code comment says 1.68.0, one release early), and on
2026-11-13 every Edge Function log line of the previous 24 hours, across five
regions, came from runtime **1.77.9**. If the hosted runtime lacked it anyway,
every Moyasar call would be refused with `moyasar_proxy_unsupported` once the
secret is set, TEST included.

**Prove it in TEST during the proxy's free trial, before you pay for the
service, and before touching any Allowed IPs list.** The order
(`integrations/Moyasar_Static_IP_Proxy.md` §3 and §4):

1. Send the two emails in that document's §7, to QuotaGuard and to Moyasar.
   Moyasar's answers to its questions 1 (shared addresses) and 3 (can the TEST
   list go back to "any address") must be in writing before any Allowed IPs
   list is changed. Wait for the replies before step 2: QuotaGuard's answer to
   its question 1 decides the plan, and Moyasar's answer to its question 1
   decides whether shared addresses are acceptable at all.
2. Choose the service and start its trial. The comparison recommends
   QuotaGuard Shield in Frankfurt.
3. Set `MOYASAR_PROXY_URL` (47.11) while Moyasar's TEST list still accepts any
   address, run Test connection in TEST, then the wrong-password check that
   shows the proxy really carried the call.
4. Optional, the last TEST step, and possibly irreversible: restrict the TEST
   list, only once you have decided to keep the service and Moyasar has
   answered question 3.
5. The LIVE list (47.12), only after the written answers to questions 1 and 3.
6. The live keys, the live webhook and Test connection in LIVE (47.13).

### 47.11 Set `MOYASAR_PROXY_URL` as an Edge Function secret

Supabase dashboard → Edge Functions → Secrets. **Never paste it into a chat.**

- `HTTPS_PROXY` does **not** work as a function secret: the runtime reads that
  from the process environment, and function secrets are per-worker values;
- an unusable value (another scheme, a value that does not parse) refuses
  **every** Moyasar call, TEST included, before anything is sent;
- set it after the sandbox test (47.9), so a bad value cannot be mistaken for a
  sandbox failure, and before 47.13. Any later sandbox run goes through the
  proxy too.

**Done looks like:** the secret name is listed (its value cannot be read back);
Test connection in TEST says "Moyasar accepted the test key. Connection OK.";
with one character of the proxy password changed it says "Could not reach
Moyasar"; and with the right value back it says "Connection OK" again. If the
wrong password still gives "Connection OK", the calls are not going through the
proxy: put the right value back, stop and tell engineering. Detail:
`integrations/Moyasar_Static_IP_Proxy.md` §3, step 2.

### 47.12 List the proxy's IPs in Moyasar's Allowed IPs

**Ask Moyasar first.** Once a live list is saved, Moyasar's page says live
"cannot be set back to any IP address": addresses can be changed, but the list
can never be emptied again. So do this only after Moyasar's written answers to
questions 1 and 3 of the email in `integrations/Moyasar_Static_IP_Proxy.md` §7
(shared addresses; whether the TEST list can go back to "any address"; both
also in 47.19).

1. In Moyasar's dashboard, switch to **LIVE** mode first (47.8 left it in test
   mode), then open Settings → API Keys. Moyasar's page says each environment
   has its own Allowed IPs list, under its keys.
2. Add every outbound IP from 47.10 to the list under the **live** keys only.
   Leave the test list as it is, unless you chose the optional TEST step (47.10,
   step 4). Live needs at least one address, and the live key stays hidden
   until one is listed.
3. Saving the live list asks for a 6-digit code. The test list saves at once,
   with no code, so check the heading above the list before you press Save. A
   save that asked for no code changed the test list, which may then stay
   restricted (47.19). If that happens, save nothing more and tell engineering.

**Done looks like:** every outbound IP from 47.10 is on the live list, and the
test list is unchanged (unless you chose the optional TEST step). Proven only
by 47.13.

### 47.13 Switch to live and enter the LIVE keys and webhook

0. **If the testing-phase secret `PAYMENT_ALLOW_TEST_CHECKOUT` is set (§60),
   delete it first, and delete `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` with it**
   (the second secret was added by the 2026-11-22 code; `RELEASE_CHECKLIST.md`
   §0 names both). *Corrected 2026-11-26: this step named only the first.*
1. In the Moyasar card, switch the mode to **live**. The console asks for
   confirmation.
2. Save the live secret key, the live publishable key and a live webhook token.
3. Register the live webhook in Moyasar's live mode, as in 47.8, and enter its
   code within 30 minutes.
4. Run **Test connection** in LIVE mode.

**Done looks like:** "Connection OK". That proves the proxy route (47.11) and the
Allowed IPs list (47.12). A refusal's wording says which route our code took
(through the proxy, or direct because no proxy is set), not which address
Moyasar saw. "Connection OK" means any Moyasar answer other than 401 or 403, so
the small live payment at 47.18 is the firmer proof.

**From step 1 on, TEST mode no longer refuses customer payments.** Only the
Online Payment switch does, and it guards new checkouts and new orders only.
`payment-initiate`'s older order flow reads neither the switch nor the order's
status. Three cancelled online orders from 2026-07-12, all on one account, are
still unpaid (read 2026-11-14). So from step 1, a direct API call signed in as
that account could open a LIVE invoice for one of them, and paying it would mark
that cancelled order paid and queue it for the kitchen. The app never makes that
call: it pays only through checkout sessions. Close it before step 1 (a code fix,
or a live write to those orders, each its own approval), or accept it. Gap PG-27
is the same older path.

**CLOSED 2026-11-14 — the code fix is APPLIED: `20261012120000_cancelled_orders_guard`**
(17:27:37 UTC, live `20261114172737`, `MIGRATIONS.md` ledger row 117).
`begin_payment_attempt` now refuses a cancelled order, so this warning no longer
blocks step 1. The paragraph below is kept as it was written before the apply.

**The code fix is now written: `20261012120000_cancelled_orders_guard`** (branch
`fix/cancelled-orders-guard-20261114`, 2026-11-14, **not applied**).
Once applied, `begin_payment_attempt` refuses a cancelled order, so
`payment-initiate` answers a 400 and opens no invoice, and
`place_customer_order` creates no new online order. It needs no deploy.
Applying it (§54) before step 1 closes this warning. The other choices above
still stand; which one to take, and when, is yours. Until something is done,
the TEST-mode refusal is what keeps the three orders unpayable (*while the §60
secret is unset; superseded by the applied guard above*).

### 47.14 Make sure the payment row is enabled

It is enabled, in TEST mode, since 2026-11-13 18:17:02 UTC, for the sandbox
(47.9); before that it had been disabled since 2026-11-11 10:55:54 UTC. Keep it
enabled: this step is a check that it still is. The console's Online Payment switch opens
only when the row is enabled, names Moyasar and is in live or test mode
(*corrected 2026-11-26; "live mode" was the 2026-11-13 position*). It does not
check that the live keys are saved; 47.13's Test connection is that check.

### 47.15 Update the customer documents, before customers can pay by card

**Read live 2026-12-16 04:52 UTC (read-only, Production): the order this
section was written for has been overtaken.** `app_settings.online_payment_enabled`
is `true`. The four active legal documents are unchanged and say cash only:
`payment_policy` v2.0 (effective 2026-08-18, last updated 2026-08-18 11:37:52
UTC), `cancellation_refund_policy` v2.0 (2026-08-18), `terms_conditions` v2.0
(2026-08-18) and `privacy_policy` v2.3 (effective 2026-09-16, updated
2026-09-16 08:39:10 UTC). None names Moyasar, in either language. So the app
offers card payment while every published policy says it is not available and
names no card processor, and the promise in `payment_policy` v2.0 and
`privacy_policy` v2.3 to name the provider "before the option appears in the
app" has been broken. Re-read the same day, 05:05 UTC, read-only: the payment row is `moyasar`,
enabled, mode **`test`** (last written 2026-11-30 07:17 UTC); 21 online orders
are paid, the newest 2026-11-30 11:35 UTC. So no real card money is being taken:
customer checkout is refused in TEST mode except for the two owner test
accounts. The exposure is the published promise and the option shown, not live
charges.

**Nothing here has been published. Publishing any of the four documents is
your CLAUDE.md §5 action, and each row write is its own approval.** Choose one
of two options [OWNER DECISION]:

- **A. Publish the corrected texts now, as a correction.** Steps 1 to 4 below,
  with step 2's "before 47.18" read as "as soon as you (and counsel, if used)
  approve". Card payment stays on meanwhile, and the live texts stay wrong
  until the session.
- **B. Switch online payment off until the texts are published** (Settings →
  Payment Methods; a §5 action), then steps 1 to 4, then switch it back on
  (47.18 step 1). The documents then come before the option again, at the cost
  of card payment in the interval.

Under either option, the period already passed is a question for counsel:
whether customers who paid by card while the texts said cash only need to be
told anything, and whether the new versions say they correct the old ones.
The drafts were corrected on 2026-12-16 (each opens with a state note):
the cancellation draft now says a cancelled paid order is refunded
automatically, the privacy draft's payment-records line says a paid order's
record is kept with the order, and the store answers draft names the POS as a
recipient of card data. **Do not enter Play "User payment info: shared = No"**
(audit HB3): the POS ticket carries the card scheme, a masked card number and
the approval reference.

**Drafts of all of them were written and fact-checked on 2026-11-13**: the text
in both languages, and the evidence for every change. They are not final yet:
each still carries `[OWNER DECISION …]` markers and placeholders.

- **`privacy_policy`**: name Moyasar as the payment processor
  (`RECORD_OF_PROCESSING.md` activity 15). Draft:
  `legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md`. The §43 location line is a
  separate open correction: settle its timing first (§43);
- **`payment_policy`** and **`cancellation_refund_policy`**: on 2026-09-03 both
  said payment is cash, that no online provider is selected, and that refunds are
  settled in cash at the branch (`GO_LIVE_READINESS.md` G5). Both promise to be
  updated before an online option appears. Drafts:
  `legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md` and
  `legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md`;
- **`terms_conditions`**: v2.0 (2026-08-18) says "Orders are paid in cash at
  pickup or on delivery. See the Payment Policy." (read live 2026-11-13). This
  list missed it until 2026-11-13. Draft:
  `legal/TERMS_CONDITIONS_CARD_PAYMENTS_DRAFT.md`;
- **the store answers** (`store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md`, in its
  order): the App Store "Financial Info" (`APP_STORE_SUBMISSION.md` §4) and Play
  "Payment info" (`PLAY_STORE_SUBMISSION.md` §6) answers once the four documents
  are live and the public legal page is rebuilt, still before 47.18; the listing
  (C-CASH and the new C-CARD, `store/LISTING_COPY.md`), the release notes, the
  TestFlight description and any App Store text saying card payment is available
  only **after** 47.18 has ended with card payment still on and its device checks
  passed; the App Review notes (`APP_STORE_SUBMISSION.md` §11) in the ON or OFF
  variant that matches the switch when the build is submitted.

**Publishing plan (proposed; you decide it).** Every draft recommends it, and
gap PG-08 asks you to approve it:

1. **Before anything is published:** settle every `[OWNER DECISION …]` marker
   and fill every placeholder (`[N]`, `[DAY MONTH YEAR]`), using each draft's
   "Open owner decisions". That includes the version, decided once for the set
   (minor: privacy 2.4 and the other three 2.1, or privacy 2.5 if §43 goes
   first; or 3.0 for all four), and one effective date for all four, written in
   the column and in line 1 of both languages. Read the gaps list first (top of
   §47): PG-04, PG-06, PG-12 and PG-13 change what these documents must say.
   Then get the native Arabic read (§35), and counsel where a draft asks for it.
2. **One owner-approved session, before 47.18** (*2026-12-16: card payment is
   already on; under option A, as soon as you approve; under option B, while it
   is off*)**:** write `privacy_policy`,
   `payment_policy`, `cancellation_refund_policy` and `terms_conditions`
   together, in both languages, with that one version decision and one
   effective date, as the targeted replacements each draft lists (not a re-paste
   of the whole document). Each row write is its own §5 approval, all four in
   that session. Never one alone, and never one language first: any one
   published alone contradicts live documents it does not replace. Decide in the
   same session whether `account_data_deletion`, `offers_loyalty_terms`,
   `contact_support` and `delivery_pickup_policy` change too (gap PG-08). The
   §43 location line goes into the same privacy version, not separately and not
   English first, unless you decide otherwise there.
3. **Then a production rebuild of the web app** (§34: "A legal correction is
   two steps, not one"). The public legal page that Apple, Google and other
   no-JavaScript readers see is built from the documents when the site is
   built, so until then it keeps the cash-only text. Today a merge to the
   default branch is that rebuild (§34; `DEPLOY.md` §9, which says to re-check
   this), for example the pull request that records the publication; that merge
   is its own approval. **Since 2026-12-27 a documents-only merge is skipped**, so
   its commit message must carry the line `Vercel-Build: force` (`DEPLOY.md` §9). Do not add another deploy path. Then have
   `https://app.spicymeal.com.sa/privacy` fetched with `<script>` stripped, as
   §34 did, and check the new version numbers and the "Published documents as
   of" date: one fetch covers every legal URL. Looking at the page normally
   proves nothing, because JavaScript hides that copy, and a build that cannot
   read the documents still succeeds without them.
4. **Then the store answers, in the store draft's order** (last bullet above).

The Arabic of every draft is engineering-drafted. The native read (§35) comes
before the publishing session; until it is done, nothing is published in either
language.

### 47.16 Make sure `refund_trigger_secret` exists, and re-enable the refund job

**DONE 2026-11-19.** The refund job was switched on at 04:47 UTC on the
owner's approval ("do the auto refund"): cron job 6, `payment-refund-worker`,
active, with 0 refunds queued at that moment. The steps below are kept as the
record of how, and as the way to stop it (`active := false`).

**Only after 47.3 and 47.4, and before 47.18.** The secret lives in the payment
row's `secret_config`, not in Vault. Both the refund driver and `payment-refund`
read it there, and no migration creates it.

**First check whether it already exists**, by length, never by value:
`select length(secret_config->>'refund_trigger_secret') from
public.integration_settings where provider_type = 'payment'`. A Tap-era value
would work unchanged, because the driver sends it to `payment-refund` and
`payment-refund` compares it with the same field. If it is null, generate it
**inside Postgres**, so the value is never seen, by the same method as §28:

```sql
update public.integration_settings
   set secret_config = coalesce(secret_config, '{}'::jsonb)
       || jsonb_build_object('refund_trigger_secret',
                             encode(extensions.gen_random_bytes(32), 'hex'))
 where provider_type = 'payment'
   and coalesce(btrim(secret_config->>'refund_trigger_secret'), '') = '';
```

Then the same length check returns 64. Saving the payment card later does not
remove it: the save merges secret fields.

Then re-enable the `payment-refund-worker` cron job (every 5 minutes) and watch
one run. In the Supabase SQL editor (a live write, its own approval):

```sql
select cron.alter_job(job_id := jobid, active := true)
  from cron.job where jobname = 'payment-refund-worker';
```

After 5 minutes, read the last runs:

```sql
select d.status, d.start_time, d.return_message
  from cron.job_run_details d join cron.job j using (jobid)
 where j.jobname = 'payment-refund-worker'
 order by d.start_time desc limit 3;
```

A `succeeded` run proves only that the SQL ran: the driver hands its call to
`payment-refund` to the network and does not wait for the answer. So also check
`payment-refund`'s invocations in the Supabase dashboard (Edge Functions →
`payment-refund`): each run should show 200, not 401 (a wrong secret) or 503 (no
secret). To stop the job again, run the same `alter_job` with `active := false`.

**Done looks like:** `select jobname, active from cron.job where jobname =
'payment-refund-worker'` shows `active = true`, a run succeeds, and
`payment-refund`'s invocation log shows 200 for it.

### 47.17 The EAS build that carries the app half

iOS and Android. It ships Apple Pay in the payment WebView, the new WebView
rules, the 1.00 SAR message, the "refunded" handling, the Moyasar footer, the
guard that makes Place order do nothing while a payment run is in flight, and the removal of
`expo-web-browser`.

**The app-side gap fixes must be in this build** (the gaps list, top of §47):
PG-03, PG-04, PG-05, PG-20 if you choose the code fix, and PG-31. A fix that
misses it needs another build and another store review. PG-05 and PG-31 are
fixed on branch `fix/checkout-points-preview-20261114` (2026-11-14), merged in
#470 (`c430f97`), so any build started from the default branch since carries them. Their device
checks are in `RELEASE_CHECKLIST.md` §7 ("A total under 1.00 SAR" and "Points
on an order under SAR 10.00"). PG-03's app half (a
cancelled order reads "Order cancelled" and offers no Resend) is on branch
`fix/cancelled-orders-guard-20261114`, with its server half (§54).

**Builds already in customers' hands keep their old behaviour.** In LIVE mode
they open Moyasar's page in the system browser, which works but offers no Apple
Pay. They keep a short window in which Place order stays enabled during a "Try
again" payment run.

### 47.18 Turn on online payment, then the small live payment and its refund

**Do not start this step while any must-fix gap (PG-01 to PG-11, PG-31) is
open** (`readiness/20261113-card-payments-gaps.md`, which the top of §47 asks
you to read long before this step). Each is closed as its row says: fixed, or
for PG-04 disclosed instead. PG-07 is closed by its code fix, or by the ticket
check at step 3 below; if that ticket does not show the order as paid, switch
Online Payment off and fix it first. The 9 decisions (PG-12 to PG-17, PG-19,
PG-20, PG-30) are made before this step too.

**Online payment is one global setting.** There is no per-customer switch in the
code, so the live test happens with online payment offered to every customer.
Pick a quiet hour.

1. Settings → Payment Methods → Online Payment **on**. The console allows it only
   after 47.13 and 47.14.
2. On a real iPhone with a card in Wallet, and on a real Android phone, run the
   device checks in `RELEASE_CHECKLIST.md` §7 "Online payment (Moyasar)": the
   Apple Pay sheet appears inside the payment WebView, a 3-D Secure challenge
   card completes, and the app returns to the order.

   **Some of these checks take real money.** Each payment you complete is a
   real charge and, once confirmed, a real order that goes to the branch like
   any other: at least one for the iOS and one for the Android 3-D Secure
   check, and one more if you complete Apple Pay. One of them can be step 3's
   payment. Make them pickup orders at a branch you have warned, and collect
   them. Refund each by hand in the Moyasar dashboard the same day (refunds
   carry Moyasar's fees), and record each by hand, with the date, the order
   number and the Moyasar payment id, because nothing writes a dashboard refund
   back to the order (gap PG-14). The refunded-outcome check in
   `RELEASE_CHECKLIST.md` §7 is different: its payment is refunded before an
   order is confirmed, so it creates no order and needs no second refund.
3. Make one small live payment for a real order, and check that the branch's
   POS ticket shows it as paid (gap PG-07).
4. **One automatic refund, seen end to end.** **Corrected 2026-11-26: this
   step said "cancelling the order does not refund it", which was true until
   `20261018120000` was applied (§61, live `20261119051739`, found applied by a
   live read 2026-11-22). Now cancelling a paid card order DOES enrol one
   automatic refund in full, and staff must NOT also refund it by hand (47.20,
   §61).** What a hand refund beside the worker does is **unproven**: on
   Moyasar's documentation the worker's **first** automatic attempt is refused
   and raises a critical R14 `REFUND_FAILED` incident for a refund that was
   made, and a later attempt records it `succeeded` with no R14 (`PAYMENTS.md`
   §6; corrected 2026-12-10, F-DELTA-22-005). There are two routes to an automatic refund: a
   cancelled paid order (above) and a paid order that never reached the POS
   after the customer's resends. Produce one
   in a way agreed with you beforehand (`PAYMENTS.md` §9 B), and watch it reach
   refunded, both on the order (its refund status) and in Moyasar. If none can
   be produced, or it does not complete, switch Online Payment off and publish
   the refund draft's D7 fallback wording
   (`legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md`) before switching
   on again. Every other test payment is refunded by hand, as in step 2's note:
   a refund made in the dashboard is not written back to the order, which still
   reads paid as far as the code shows.

**Done looks like:** each test order except step 4's reads paid, reaches the
kitchen and shows paid on its ticket; step 4's order, which by design never
reaches the POS, shows its refund as refunded, on the order and in Moyasar; every refund reads
refunded in Moyasar, and the card statement shows it. Moyasar's FAQ gives mada
24 hours to 3 business days and credit cards 7 to 14 business days, weekends not
included.

If anything fails, switch Online Payment off. Switching off is always allowed.
It stops new checkout sessions only: a session opened before the switch can
still be resumed and paid until it expires.

### 47.19 Ask Moyasar support

The Moyasar email in `integrations/Moyasar_Static_IP_Proxy.md` §7 asks every
question below in one message. Send it first (47.10, step 1).

- Is Apple Pay on the hosted invoice supported inside a third-party app's
  WKWebView (`enableApplePay`, no injected scripts)?
- Does `checkout.moyasar.com` honour `lang=ar`?
- Can a 3-D Secure payment still in flight complete after its invoice expires?
- Is an unpaid invoice marked expired exactly at its expiry time, or can it
  still be paid for a while after? It sets how long gap PG-04's lock lasts and
  the duplicate risk in gap PG-02.
- Confirm in writing that every method and card scheme other than mada, Visa,
  Mastercard and Apple Pay (for example SADAD, STC Pay, Samsung Pay and American
  Express) is off for invoices. A SADAD payment cannot be refunded, and on an
  invoice it stays payable for as long as the invoice does (gap PG-11).
- Could the hosted page ever be served from a domain other than `moyasar.com`?
  The server hands the app only `https` on `moyasar.com` or a subdomain, so any
  other domain fails closed.

Added 2026-11-13, from the proxy comparison and the card-payment gaps:

- **Before any Allowed IPs list is changed (47.12, or the optional TEST step in
  47.10):** do you accept Allowed IPs addresses that a proxy service shares with
  its other customers? How do platforms such as Salla meet the list for their
  merchants, and do you recommend a provider? The live list cannot be emptied
  once saved.
- **Also before any Allowed IPs list is changed:** once the TEST list is
  restricted to specific addresses, can it be put back to "any address"?
  Moyasar's page does not say.
- **A gate, not just a question:** which payment methods and card schemes does
  the hosted invoice page offer on our account? Do not publish a method list, and
  do not reach 47.18, until Moyasar confirms in writing that every one other than
  mada, Visa, Mastercard and Apple Pay is off (gap PG-11).
- What prints on a customer's card statement, and can we set it? Our
  `statement descriptor` setting is read but never sent (gap PG-29).
- Must our account hold a balance to cover a refund?
- May we cancel an invoice through the API when a customer leaves the payment
  page? An open invoice blocks that phone's next order, cash included, until it
  expires (gap PG-04).

### 47.20 Decisions the code leaves to you

- ~~**A cancelled paid order is NOT refunded automatically.**~~ **DECIDED
  2026-11-19: "do the auto refund". Superseded once
  `20261018120000_refund_cancelled_paid_orders` is applied (§61): applied, live `20261119051739`, found by a live read on 2026-11-22.** From the
  apply, the cancellation of a paid card order enrols one automatic refund in
  full (reason `order_cancelled`), and **staff must not also refund a cancelled
  order by hand**: Moyasar's documentation says a refund is made only from a
  paid or captured payment and for at most its amount. Whether a hand refund
  would pay the customer twice is **unproven** (untested against Moyasar): on
  that reading the **first** automatic attempt after a hand refund is refused
  and raises a critical R14 `REFUND_FAILED` incident for a refund that was
  made, and from the second attempt the worker reads the payment first and
  records it `succeeded` with no R14 (`PAYMENTS.md` §6; corrected 2026-12-10,
  F-DELTA-22-005).
  *Corrected 2026-11-26: the paragraph that follows is the PRE-apply
  position, kept as the record. The apply is done, so it no longer applies:
  do not refund a cancelled paid order by hand.* The owner's answer on
  2026-11-11 was "automatic via Moyasar". The code enrols an automatic refund in
  one case only: a paid order that never reached the POS after the customer's
  resends (`order_refund_due`, reason `pos_delivery_failed_after_customer_retries`).
  An admin cancelling a paid online order reverses loyalty points and refunds no
  money. Until that changes, refund a cancelled paid order by hand in the Moyasar
  dashboard. Making cancellation refund automatically is a code and migration
  change. Since `20261012120000` was applied (§54, 2026-11-14, ledger row 117),
  the POS-failure rule also skips a cancelled order, so the hand refund cannot be followed by an automatic one
  after failed resends (gap PG-03). A refund enrolled before the cancellation
  still runs: check the order's refund status before refunding by hand.
- **A duplicate payment is recorded, not refunded.** If a customer pays twice for
  one order or checkout session, the second payment is recorded as a `failed`
  `payment_records` row with `failure_code = 'duplicate_payment'` and the message
  *"Duplicate payment: the order was already paid. Refund this payment."*, plus
  one `integration_sync_logs` row with `error = 'duplicate_payment'`. It is never
  reported paid. *Superseded 2026-11-17: since `20261013120000` was applied it
  raises the critical watchdog incident R15 `DUPLICATE_PAYMENT_RECORDED`; before
  then nothing alerted, because the watchdog's `MULTIPLE_SUCCESSFUL_CAPTURES`
  rule counts paid rows only.* Finding and refunding one is `PAYMENTS.md` §10.
  Refunding duplicates automatically is a separate decision.
- **A refund refused by Moyasar's Allowed IPs is retried forever.** It is
  released, not failed, and re-claimed every run until the configuration is
  fixed. There is no attempt cap. *(Superseded 2026-11-18: since
  `20261016120000` was applied (§58) it backs off from 5 minutes to 6 hours and
  is written `failed` at the tenth attempt, raising R14.)*
- **Should `set_payment_settings` itself refuse online payment** unless the row is
  enabled, Moyasar and live? Today only the console refuses. That would be a
  migration.
- **Tap's leftover keys** in `public_config` and `secret_config` can be removed.
  Nothing reads them. Optional.

**Read the residual risks before 47.18.** The changes and their review record
them, and `PAYMENTS.md` §12 owns the list. The two most likely to reach a
customer: builds already in the field leave Place order enabled during a "Try
again" payment run, so a cash order can sit beside a payable invoice; and a
payment that completes late on an expired invoice, after the customer paid a
newer one, becomes a duplicate to refund by hand.

**Done looks like for this section:** every step above marked with its date and
evidence, `GO_LIVE_READINESS.md` G1 and G2 updated, and §2 closed.

## 48. Server input bounds and customer order limits — three numbers, then one apply

**DONE 2026-11-13.** Applied at 16:43:01 UTC with 50 / 5 / 10, on your word
naming it by version (`docs/MIGRATIONS.md` ledger row 111). `app_settings` reads
5 and 10, and the 5 profiles that are not phone-verified are now refused at
checkout. **Left for you:** delete an old banner or product image in the console
once, and confirm it is gone from storage.

**Opened 2026-11-12.** `20261005120000_server_input_bounds.sql` is written,
validated and NOT applied. Detail: `docs/MIGRATIONS.md` §57. Section 46 is #442's
and 47 is the Moyasar go-live.

It makes the database enforce rules the app already had, adds three refusals to
`place_customer_order`, and lets an administrator's image delete actually
delete. **It changes live ordering behaviour.** Three of its numbers are your
decision. Each is a proposal.

| Decision | Proposed | Live fact, read 2026-11-12 | What it changes |
| --- | --- | --- | --- |
| Most of one item on one order line | **50** | largest real line: **7**; 0 lines over 20 | a line above it is refused by the database, and the app's + button stops there |
| Open orders one customer may hold, placed in the last 24 hours | **5** (`app_settings.order_limit_open`) | most orders by one customer in one clock hour: **5**; orders in the last 30 days: **2** | the next order is refused with *"You already have several orders in progress"* until one is delivered or cancelled, or 24 hours pass |
| Orders one customer may place in one hour | **10** (`app_settings.order_limit_per_hour`) | as above | the next order is refused until the hour has passed |

**And one rule that is also your decision: an order needs a verified phone.**
Every WhatsApp sign-in has one. On 2026-11-12, 5 customer profiles did not:
2 email-confirmed accounts (one placed a 26.00 SAR cash pickup order on
2026-09-26, still `received`), 1 with an unconfirmed email, and 2 with neither.
All 5 would be refused. No staff account has a verified phone, and none has ever
ordered.

**Why the open count looks back only 24 hours.** An order's status moves only
when staff move it in the console. The 2026-09-26 order is still `received`.
Without the window, a customer whose old orders were never closed would be
refused for ever.

**What that means for the two limits together.** Only
`admin_set_order_status` writes `orders.status` (checked on the local chain on
2026-11-12: no other function or Edge Function sets it; the POS webhook writes
`lazywait_status`). So for a customer whose orders staff do not advance, the
rule that actually applies is **5 orders in any rolling 24 hours**. The 5th
order blocks the 6th, so the 10-per-hour limit never gets a chance to bind. The
hourly limit only matters when staff deliver or cancel orders quickly. Decide
the two numbers with that in mind: if branches rarely advance orders in the
console, the open limit is the daily cap.

**What is not covered, on purpose.** The online checkout-session path is frozen
under CLAUDE.md §6, which is why the line cap is a guard in the cash wrapper
and not a table CHECK: a CHECK would also bind the frozen snapshot insert,
which runs after a payment is captured. Before online payment is enabled, the
payment change must refuse a line above the cap before any payment is taken;
that belongs on the payment branch. The phone rule and the limits do not cover online orders
either.

### The steps

1. **Decide the three numbers and the phone rule.** Before merge, a different
   number is a change to the pull request, and it is not one line:
   - **the line cap** is in four places that must agree: the guard in
     `place_customer_order`, the file's own assertion 6.7, the refusal
     message, and `MAX_LINE_QUANTITY` in
     `apps/mobile/src/features/cart/quantityLimit.ts`.
     `quantityLimit.test.ts` fails if the migration and the constant disagree,
     and the suite's CASE 1 tests 50 and 51;
   - **the two order limits** are each a column default and assertion 6.6 in
     the migration, plus the suite's CASES 7, 8 and 11, which count to them.

   After apply, the two order limits are an `app_settings` write instead (a live
   write, §5). The line cap is not a setting: changing it after apply needs a
   new migration.
2. **Merge** the pull request. The console change (sign-in only) ships with the
   web deploy that follows the merge, which today happens on every merge
   (CLAUDE.md §13). The app change ships with the next EAS build.
3. **Apply `20261005120000` by name** (§5). Never "the outstanding migrations":
   the frozen Moyasar file sorts first.
4. **Check afterwards**, read-only: `order_limit_open` 5 and
   `order_limit_per_hour` 10; `place_order` `12b6816d…` and
   `compute_order_snapshot` `22e2d429…` unchanged; Moyasar still absent.
5. **Optional, a separate §5 write:** remove the 2 banner images no banner
   references. Before this apply a delete matched nothing; after it, the console
   delete works.

**Done looks like:** the three numbers confirmed in writing here, the apply
recorded as a ledger row in `docs/MIGRATIONS.md`, and §57 marked APPLIED.

## 49. RLS init-plans, the live board and the order-number year — one apply

**DONE 2026-11-13.** Applied at 16:59:39 UTC on your word naming it by version,
and checked as step 2 asks (`docs/MIGRATIONS.md` ledger row 113). Nothing is
left for you here.

**Opened 2026-11-12.** `20261006120000_rls_initplan_live_board_order_year.sql`
is written, validated and NOT applied. Detail: `docs/MIGRATIONS.md` §58.

It makes a customer's My Orders and the staff profiles list fast at volume, and
the console's live board cheap to poll. It also numbers an order placed between
00:00 and 02:59 Riyadh time on 1 January with the new year, not the old one.
**Nobody sees a different row, and the live board shows the same orders.**
There is no number to decide, and nothing to deploy.

### The step

1. **Apply `20261006120000` by name** (§5). Never "the outstanding migrations":
   the Moyasar file `20260824100000` sorts first. It is independent of the
   other outstanding files and can go before or after any of them.
2. **Check afterwards**, read-only: the three policy quals end in
   `OR ( SELECT is_staff() AS is_staff))`, `checkout_sessions_select_own` is
   unchanged, and `place_order` `12b6816d…` and `compute_order_snapshot`
   `22e2d429…` are unchanged.

**Done looks like:** the apply recorded as a ledger row in `docs/MIGRATIONS.md`,
and §58 marked APPLIED.

## 50. Loyalty totals in the console — merge, apply, then merge #456

**DONE 2026-11-13.** #457 merged as `51a652f`; `20261008120000` was applied at
06:38:43 UTC (live version `20261113063843`) and checked as step 2 asks
(`docs/MIGRATIONS.md` ledger row 105); #456 merged as `2974cac`. What is left
of step 3 is the look: open Settings → Loyalty as an admin at AAL2 and confirm
the tiles show numbers and no notice.

**Opened 2026-11-12.** `20261008120000_admin_loyalty_stats.sql` is written,
validated and NOT applied. Detail: `docs/MIGRATIONS.md` §59. *This number may
need renumbering: a parallel pull request also adds an owner-action section.*

Settings → Loyalty used to sum its four tiles in the browser over every
profile, downloaded on every staff sign-in. Past 1 000 customers PostgREST's
row cap made those tiles silently wrong. The tiles now read
`admin_loyalty_stats()`, and the customer ledger is read 50 rows at a time when
the Loyalty section is opened. Who can see the figures does not change: admin
or accountant, at AAL2, as before.

**The ordering matters.** This pull request carries the migration alone, so
merging it changes nothing anyone sees. The console change that reads the new
function is #456, and a merge deploys the console (Vercel's Git integration,
CLAUDE.md §13). If #456 merged first, the four tiles would show "—" until the
apply, a regression from today's numbers. So: **merge this, apply it, and only
then merge #456.**

### The step

1. **Merge this pull request**, then **apply `20261008120000` by name** (§5),
   re-hashing the merged copy first. Never "the outstanding migrations": the
   Moyasar file `20260824100000` sorts first. It is independent of every other
   outstanding file.
2. **Check afterwards**, read-only: one `admin_loyalty_stats()` overload;
   `anon` cannot execute it and `authenticated` can; `place_order`
   `12b6816d…` and `compute_order_snapshot` `22e2d429…` are unchanged.
3. **Then merge #456.** After its deploy, open Settings → Loyalty as an admin
   at AAL2: the tiles show numbers and no notice.

There is no number to decide and no function to deploy.

**Done looks like:** the apply recorded as a ledger row in `docs/MIGRATIONS.md`,
and §59 marked APPLIED.

## 51. Audit trail — one apply, then two deploys, in that order

**DONE 2026-11-13, all three steps.** `20261007120000` applied at 16:46:26 UTC
(ledger row 112), then `push-dispatch` v9 (16:50:07) and `staff-accounts` v5
(16:52:11), each read back byte-identical to the merged source. **Left for
you:** the next manual status change, broadcast and staff password reset will
each write their first audit row; look at them once, signed in at AAL2.

**Opened 2026-11-12.** `20261007120000_audit_trail.sql` is written, validated
and NOT applied. Detail: `docs/MIGRATIONS.md` §60.

It closes checklist gaps S09#1-3. After it:

- every real `orders.status` change writes a row to `order_status_audit`: old
  and new status, who (`auth.uid()`), their role, and `manual` or `automatic`
  (no signed-in caller). The POS webhook's `lazywait_status` updates write
  nothing, because they do not change `status`;
- every broadcast's `notification_log` row records `sent_by` and `content` (the
  four strings sent);
- staff password resets and deletions, and every insert, update and delete on
  `products`, `product_variants`, `coupons`, `categories` and `app_settings`,
  write a row to `admin_action_audit`. Column names are always recorded; values
  only for prices, flags, limits and ordering. No password is ever recorded.

Both tables are append-only (update, delete and truncate are refused for every
role) and readable only by staff (`order_status_audit`) or admins
(`admin_action_audit`). Nothing prunes them. No customer-visible behaviour
changes, and the money path is asserted unchanged.

### The steps, each its own approval (CLAUDE.md §5)

1. **Merge** the pull request. Nothing reaches Production from the merge alone:
   no web or app code reads the new tables yet.
2. **Apply `20261007120000` by name.** Never "the outstanding migrations": the
   Moyasar file `20260824100000` sorts first. Re-hash the merged copy first
   (§15). From this moment status changes and table edits are audited, even
   before either deploy.
3. **Then deploy `push-dispatch`.** Push is live (CLAUDE.md §7). The only change
   is the broadcast's log row; targeting, copy, the admin gate and every
   response are unchanged. Deployed before step 2, a broadcast still sends and
   still answers `ok`: the log write sees PGRST204, writes the old row without
   sender and content, and logs one line. It never turns a sent broadcast into
   an error, because an admin told it failed may send it again, and a broadcast
   cannot be recalled.
4. **Then deploy `staff-accounts`.** Deployed before step 2, a reset or delete
   still succeeds; the audit call gets PGRST202 and the function logs
   `audit row not written`.
5. **Check afterwards**, read-only: both tables exist with RLS on; the latest
   status change in the console appears in `order_status_audit` with your id
   and `manual`; `place_order` `12b6816d…` and `compute_order_snapshot`
   `22e2d429…` unchanged.

**Done looks like:** the apply recorded as a ledger row in `docs/MIGRATIONS.md`
and §60 marked APPLIED, then both deploys recorded with their versions.

## 52. Expo push access token — set, deploy, confirm, then enable Enhanced Security

**Opened 2026-11-12.** Checklist gap S03#1. Expo's "Enhanced Security for Push
Notifications" is off, so an `ExponentPushToken` works as a bearer credential:
anyone holding one can send any text to that customer's phone through Expo's
public API, appearing as Spicy Meal, with no `notification_log` row and no
offers opt-out filter. `push-dispatch` now sends `Authorization: Bearer
<EXPO_ACCESS_TOKEN>` when that secret is set (`push-dispatch/expoHeaders.ts`).
Until it is set, every request is byte-for-byte what it was.

**The order is not optional.** Push is a live customer channel (CLAUDE.md §7).
Enabling Enhanced Security before a deploy that sends the token makes Expo
refuse **every** push from this project, order updates included.

### The steps, each its own approval (CLAUDE.md §5)

1. **Create an Expo access token** for the project (expo.dev → Account
   settings → Access tokens), scoped as narrowly as Expo allows. Never paste it
   into chat or a file in this repository.
2. **Set `EXPO_ACCESS_TOKEN`** as a Supabase Edge Function secret.
3. **Deploy `push-dispatch`** from the default branch. One deploy can carry this
   and §51's broadcast log, once `20261007120000` is applied.
4. **Confirm a real order-status push arrives** on an opted-in test device. If
   it does not, unset the secret: the function then sends exactly what it did
   before.
5. **Only then enable Enhanced Security** in the Expo dashboard, and confirm a
   second order push still arrives.

**Follow-up, now DONE (§53, all five steps, 2026-11-13; this said "now in progress" until 2026-11-26, F-DOW-01-008):** admins at AAL2 could read raw token
values through `push_devices_admin_select` (until §53 dropped that policy), while the console only ever needs
counts. `20261010120000` adds an `is_admin()`-gated count RPC; the console
switch and the policy drop follow it, in that order.

**Status, corrected 2026-11-24 (not closed).** Step 3 is effectively done:
`expoHeaders.ts` and its call are in the 8-file `push-dispatch` bundle that
CLAUDE.md §7 records as deployed from `0dd6a20` (v10, 2026-11-18) and again from
`2c5f7bb` (v15, 2026-11-24), so the function can send the token. **Steps 1, 2, 4
and 5 are recorded nowhere in this repository**, and whether the secret is set
cannot be read from it (the handler never reports it, and a blank token sends
exactly the old request). The section stays open until the owner records them
with dates, or a names-only read of the function's secrets settles step 2.

**Done looks like:** steps 2-5 recorded with dates and the `push-dispatch`
version, and the readiness record's S03 row closed.

## 53. Lazywait monitor and Push Tools counts — two applies, a merge, then one more apply

**DONE 2026-11-13, all five steps.** #461 merged as `d27916d`;
`20261009120000` and `20261010120000` were applied at 09:02 and 09:03 UTC and
checked as step 3 asks (`docs/MIGRATIONS.md` ledger rows 106-107). #462 merged
as `7a79841`, and the console bundle production serves carries that release and
calls both RPCs. `20261011120000` was then applied at 12:54:40 UTC (row 108):
an AAL2 administrator reads 0 `push_devices` rows, and the counts RPC still
returns 5 devices and 2 opted in, equal to a direct count. **Left for you:**
look at Settings → Integrations and Push Tools once, signed in at AAL2.

**Opened 2026-11-13.** Two follow-ups, in one sequence because they reach the
console together:

- **The Lazywait sync monitor stops receiving customer data.** It reads the
  general staff order feed today, so the 200 rows it fetches on each refresh
  carry customer names, phones, addresses and notes it never shows.
  `20261009120000` adds a sync-columns-only feed (`docs/MIGRATIONS.md` §61).
  It also returns the POS deadline, so an expired order no longer shows a Retry
  button.
- **No admin session can read push tokens.** Push Tools needs two counts, and
  gets them through a policy that also exposes every token. `20261010120000`
  adds a count-only function (§62), and a later file drops the policy.

**The ordering matters, and every step is its own approval (CLAUDE.md §5).**
A merge deploys the console (CLAUDE.md §13), so each function must exist before
the console calls it, and the policy must outlive the console's last use of it.

### The steps

1. **Merge the migration pull request.** Merging it changes nothing anyone
   sees.
2. **Apply `20261009120000` and `20261010120000`, each by name**, re-hashing
   the merged copy first. They are independent; either order works. Never "the
   outstanding migrations": `20260824100000` sorts first.
3. **Check afterwards**, read-only: one overload of each; `anon` cannot execute
   either and `authenticated` can; the money-path pair unchanged.
4. **Merge the console pull request.** After it deploys, Settings →
   Integrations shows the sync table and Push Tools shows its two counts.
5. **Apply `20261011120000` (the policy drop that pull request carries) by
   name**, only after step 4's deploy is live. The file itself refuses to apply
   before `20261010120000`. Then confirm Push Tools still shows its
   counts, and that an admin session reading `push_devices` gets zero rows.

There is no number to decide and no function to deploy.

**Done looks like:** all three applies recorded as ledger rows in
`docs/MIGRATIONS.md`, and §61 and §62 marked APPLIED.

## 54. A cancelled order is never resent, sent, refunded automatically or paid — one apply

**Opened 2026-11-14.** Gaps PG-03 and PG-27
(`readiness/20261113-card-payments-gaps.md`), and the §47.13 warning. Branch
`fix/cancelled-orders-guard-20261114`. Nothing about it is a decision: the gaps
list says "Approve" for both.

**What it stops, in one line each.** Resend on a cancelled order (it printed a
ticket); the worker sending a cancelled order that was still queued; an
automatic refund on top of a hand refund; a direct API call creating an unpaid
online order; and an invoice being opened for one of the three cancelled July
online orders once the gateway is live. Detail: `docs/MIGRATIONS.md` §64.

**There is no number to decide and no function to deploy.** `payment-initiate`
already answers the new refusal with a 400 and opens no invoice.

### The steps, each its own approval (CLAUDE.md §5)

1. **Merge the pull request.** The console is not touched. A merge does ship
   the web build `/app` (CLAUDE.md §13), so from then on `/app` shows a
   cancelled order as "Order cancelled" with no Resend. That reads only the
   order's status, so it is right whether or not step 2 has happened. The
   phone apps get it only in the §47.17 build.
**Steps 1-3 DONE 2026-11-14.** Merged as `094a38b` (#471); applied 17:27:37 UTC,
live `20261114172737`, ledger row 117; step 3's checks all held (detail in
`MIGRATIONS.md` §64). What remains is the §47.17 build for the phones' half.

2. **Apply `20261012120000_cancelled_orders_guard` by name.** Recommended
   before §47.13 step 1, which is what closes that section's warning; the
   warning's other choices are still yours (§47.13). Re-hash the merged copy first (`docs/MIGRATIONS.md` §64 has the
   sha256). Never "the outstanding migrations". The file refuses to apply if
   any of the six functions it replaces is not the definition it was written
   against, or if the money-path pair has moved; if it refuses, nothing has
   changed, and the file must be re-derived, not forced.
3. **Check afterwards, read-only:** one overload of each of the six functions;
   `anon` executes none of them; `authenticated` still executes
   `request_customer_pos_resend` and `place_customer_order`; the money-path pair
   unchanged (`12b6816d…` / `22e2d429…`); no order or branch whose name starts
   `VERIFY-20261012120000-` exists (the file's own probe rows, which it rolls
   back).

**Done looks like:** the apply recorded as a ledger row in `docs/MIGRATIONS.md`,
§64 marked APPLIED, the §47.13 warning marked closed, and rows PG-03 and PG-27
of the gaps list marked live for their server half. PG-03's app half is live
only when the §47.17 build is in customers' hands.

## 55. Refunds and payments needing attention — one apply, then one deploy

**Opened 2026-11-14.** The branch `fix/payment-refund-visibility-20261114`
fixes the parts of gaps PG-01, PG-02 and PG-25 that need no decision from you
([the card-payment gaps](readiness/20261113-card-payments-gaps.md)):

- **One stuck refund no longer takes every refund claim.** A refund the job
  could not finish goes to the back of the queue, and the job tries each refund
  at most once per run. Before, one stuck refund was claimed 5 times a run, up
  to 1,440 times a day, and every newer refund waited behind it. **The two
  halves arrive at different steps.** The apply alone (step 2) puts a released
  refund behind the others, so a newer refund is no longer starved. The
  once-per-run limit, and with it the cut from about 1,440 to about 288 Moyasar
  calls a day, comes only with the `payment-refund` deploy (step 4): the job
  deployed today does not pass the list of refunds it has already tried, so
  until step 4 it still claims one stuck refund 5 times a run. Measured on the
  local chain on 2026-11-14 by calling the claim the old job's way after the
  apply.
- **Refund and payment problems reach staff.** A refund that gave up, a
  customer charged twice, a payment that matched nothing, and a payment whose
  order was not confirmed each raise a critical incident. The incident reaches
  the alert inbox, and turns the payment card in Operations Health to failing
  while the payment row is enabled and configured.
  They are also listed on a new Live Orders card, "Refunds and payments needing
  attention", with what to do: refund by hand in Moyasar's dashboard
  ([`PAYMENTS.md`](PAYMENTS.md) §10). The card has no refund button.
- **Abandoned card checkouts no longer read as "payment degraded"** (PG-25).
  **One thing is given up, and it is stated here rather than buried.** A
  customer who pays on Moyasar's page and closes the tab before coming back,
  on a day the webhook also fails to arrive, leaves a payment nobody verified.
  It looks exactly like an abandoned checkout in the database. Before the
  change it made the card read "degraded", among every abandoned checkout;
  after it, it no longer does, and no watchdog rule sees it either. So the
  card keeps a separate figure, "Open unverified 24h", that counts those
  attempts without moving the state. Finding the real payments among them
  needs a sweep that asks Moyasar about each open invoice. That is not built;
  it is listed as open in [`PAYMENTS.md`](PAYMENTS.md) §12.

**Steps 1-4 DONE.** Merged as `d976f8c` (#472) on 2026-11-14. On 2026-11-17:
applied 11:49:24 UTC, live `20261117114924`, ledger row 119; step 3's checks
all held (detail in `MIGRATIONS.md` §65); then `payment-refund` deployed as
version 5 at 12:03:44 UTC, from the default branch at `8aac448`, every bundle
file read back byte-identical. The `payment-refund-worker` cron job is still
inactive, so the deploy sent nothing; turning it on is its own §5 action.
What remains is step 5, and the decisions below.

**The steps, each its own approval (CLAUDE.md §5):**

1. **Merge the pull request.** The console card ships with the merge and hides
   itself until step 2, because its function does not exist yet.
2. **Apply `20261013120000` by name**, after the read-only checks in
   [`MIGRATIONS.md`](MIGRATIONS.md) §65 step 1 and after re-hashing the merged
   copy. Never "the outstanding migrations": other files may be outstanding.
   The Operations Health line for a stale payment keeps its old wording until
   this step: the console switches to "A payment went through at Moyasar…" only
   when the server's snapshot shows the new count.
3. **Check afterwards**, read-only, as §65 step 3 lists.
4. **Deploy `payment-refund`**, only after step 2. Deployed first, the new job
   claims nothing until the apply. Its cron job was inactive when read on
   2026-11-14, so the deploy alone sends nothing. Until this step, a stuck
   refund is still claimed 5 times a run (see above).
5. **Open Live Orders once at AAL2.** With nothing owed the card is absent,
   which is what to expect today: `order_refunds` was empty and no Moyasar
   payment record existed when read on 2026-11-14.

**Done looks like:** §65 marked APPLIED with a ledger row, and the deploy
recorded.

**Your decisions. None of these is made by this change; each is a
recommendation.** *Three were decided on 2026-11-17, all as recommended
except PG-14:* the tries, the wait and the stuck age (§58, a migration only, no
`payment-refund` change after all); D2, by hand; PG-14, automatic, in a change
of its own. Who receives the alerts (PG-10) is still open.

- **How many tries, and the wait between them (PG-01).** Today a refund that
  cannot finish is tried once every run (every 5 minutes) for ever: about 288
  claims a day, each one or two Moyasar requests through the metered proxy.
  *Recommended:* double the wait after each failed try, from 5 minutes up to 6
  hours, and stop after 10 tries. Mark the refund failed with its last reason,
  so it moves to "Automatic refunds that stopped" and raises R14. That is a
  migration and a `payment-refund` change of its own.
- **When a pending refund counts as stuck (PG-01).** The card lists every
  refund already tried once, with its attempts and last reason, but nothing
  raises an incident for a refund that is still being retried. *Recommended:* a
  warning after one hour pending with at least one try, critical after 24 hours.
- **Who receives these alerts outside the console (PG-10).** All four new rules
  are critical, so they would pass the current `dispatch_min_severity`.
  *Recommended:* turn external alert email on before §47.18 and name at least
  two people who can refund in Moyasar's dashboard.
- **Refund duplicates automatically, or by hand (refund draft D2).**
  *Recommended:* by hand from this card until the first real duplicates have
  been seen, then decide.
- **How a hand refund is recorded (PG-14). This one now matters more.** Nothing
  records a refund made in Moyasar's dashboard, so after one the incident stays
  open, the payment card stays failing and the card row stays listed.
  Acknowledging marks it seen and it still counts, by design. Today the only way
  to end one is a database write, itself a §5 action. *Recommended:* the PG-14
  code fix, and a written refund log until then.

## 56. "Get a copy of my data" with payment records — one apply

**Opened 2026-11-14.** Gap PG-26 in `readiness/20261113-card-payments-gaps.md`.
The customer's copy says it holds everything personal to them, and it reads no
payment table. `20261014120000_export_my_data_payments` adds their checkouts,
their payment records (with the card details Moyasar reported for each try) and
their refunds. Detail: `docs/MIGRATIONS.md` §66.

**It is not urgent today, and it should be live before §47.18.** Live on
2026-11-14 the only payment rows are 9 Tap history rows and 7 checkouts, all on
team accounts. From the first live card payment, every customer's copy would
miss their card payments.

**The merge and the apply are each their own approval (CLAUDE.md §5).** The
two checks are read-only. There is no number to decide and no function to
deploy.

### The steps

**Steps 1-4 DONE.** Merged as `de7edbe` (#473) on 2026-11-14. On 2026-11-17:
applied 11:49:22 UTC, live `20261117114922`, ledger row 118. Step 2's
privilege held by construction: the file's check writes `auth.users`, and the
apply landed; step 4's checks all held (16 `auth.users`
and 9 `payment_records` before and after; detail in `MIGRATIONS.md` §66). The
phone's summary line still arrives with the §47.17 EAS build.

1. **Merge the pull request.** Merging changes only the format of the copy
   shared from `/app`, which becomes compact JSON (below). The web app ships on
   merge (CLAUDE.md §13), and its new summary line counts payment records only
   when the server sends them, so it stays silent until step 3.
2. **Before applying, read-only, as the role that will apply the file:**
   `select has_table_privilege('auth.users', 'insert');` must be **true**. The
   file's own check creates two throwaway sign-in identities, and takes them
   back, to prove the export gives a customer only their own rows. No earlier
   file has written `auth.users`, so this has never been measured. If it is
   false, do not apply: report it, and the check is reworked in a new file.
3. **Apply `20261014120000` by name**, after re-hashing the merged copy against
   `docs/MIGRATIONS.md` §66. Never "the outstanding migrations": other gap-fix
   files written the same day may be outstanding beside this one, and each
   needs its own approval.
4. **Check afterwards, read-only:** one `export_my_data` overload, with no
   arguments; `anon` cannot execute it and `authenticated` can; the money-path
   pair unchanged (`12b6816d…` / `22e2d429…`); md5(prosrc) of `export_my_data`
   is `26eba366…`; `auth.users` and `payment_records` hold the same number of
   rows as before step 3.

**What the customer may notice, measured on a local copy on 2026-11-14.** From
the merge, the app shares the copy as compact JSON instead of indented: the
same data, without line breaks. That lets more history fit in one share. Once
the file is applied, each card order also carries its payment record, so a
card customer with more than about **132** orders is asked to contact us for
their copy, where before it was about **199**. A cash customer's limit rises to
about **301**. Those figures are for compact JSON: `/app` from the merge, and
phones from the §47.17 EAS build. Phones on the installed build still share
indented JSON, so until that build reaches them, once the file is applied a card
customer there is asked at about **93** orders. If that ceiling matters, apply
after the build. Method and figures: `docs/MIGRATIONS.md` §66. Live there were
82 orders in all on 2026-11-14 (read-only count), so nobody is near either
figure. If someone reaches one, sending the copy by hand is the answer until
the app can attach a file, which needs a native build.

**Done looks like:** a ledger row in `docs/MIGRATIONS.md`, §66 marked APPLIED,
and PG-26 marked live in the gaps list. The phone's summary line arrives with
the §47.17 EAS build; nothing extra is needed for it.

## 57. A cancelled order is not started at the POS, re-queued by Retry, or told it failed — one apply, one deploy — DONE 2026-11-18

**Opened 2026-11-17.** The three engineering follow-ups §54's change listed and
left (`MIGRATIONS.md` §64). Branch `fix/cancelled-order-followups-20261117`.
Nothing about it is a decision: there is no number to choose, no copy is added
or changed, and no Arabic needs a read.

**What it stops, in one line each.**

- An order cancelled in the seconds after the worker claimed it printing a
  ticket anyway. The last check before the send now parks it as
  `blocked` / `order_cancelled` instead.
- The Lazywait panel's **Retry** putting a cancelled order back in the queue.
  It now refuses with "order_cancelled: This order was cancelled. A cancelled
  order is never sent to the branch.", shown in the panel as it is.
- A cancelled order's customer being pushed "We could not send your order to
  the restaurant" when its POS deadline runs out, or "confirmed" if it was
  cancelled just after it reached the POS. `push-dispatch` now sends none of
  the four POS-outcome messages for a cancelled order.

Detail: `docs/MIGRATIONS.md` §67.

### The steps, each its own approval (CLAUDE.md §5)

**All four steps DONE.** Merged as `0dd6a20` (#478) on 2026-11-17. On
2026-11-18, on the owner's approval naming both ("Apply 20261015120000 and
deploy push-dispatch"): applied 04:51:45 UTC, live `20261118045145`, ledger
row 120, in one call named by version. A first attempt on 2026-11-17 was
interrupted by a container restart; a read-only check found history still at
164 and both pre-images in place, so nothing had landed. Step 3's hashes held:
`begin_lazywait_create_attempt` `365fcc1b…` / 1 854 and
`requeue_lazywait_order` `5b83a99c…` / 2 062, one overload each, money-path
pair unchanged; `anon` executes neither function, `authenticated` only
`requeue_lazywait_order`; no `VERIFY-20261015120000-` fixture survives (detail
in `MIGRATIONS.md` §67). After that, `push-dispatch` was deployed
as version 10 (from 9), `verify_jwt` false, its 8 bundle files from the
default branch at `0dd6a20` read back byte-identical; only
`push-dispatch/index.ts` differs from v9. No smoke request was sent. Nothing is
left for this section.

1. **Merge the pull request.** Nothing reaches a customer: the console code is
   not changed, and the web build `/app` that ships on merge (CLAUDE.md §13)
   has nothing new in it.
2. **Apply `20261015120000_cancelled_order_followups` by name**, after
   re-hashing the merged copy against `docs/MIGRATIONS.md` §67. Never "the
   outstanding migrations": other files may be outstanding beside it, each on
   its own approval. The file refuses to apply if either function it replaces
   is not the definition it was written against, or if the money-path pair has
   moved; if it refuses, nothing has changed, and the file must be re-derived,
   not forced. **No deploy is needed for this step:** `lazywait-sync` is
   unchanged and already treats the gate's new answer as "not ready" (it sends
   nothing and writes nothing).
3. **Check afterwards, read-only:** the post-image hashes in §67; one overload
   of each function; `anon` executes neither and `authenticated` only
   `requeue_lazywait_order`; the money-path pair unchanged (`12b6816d…` /
   `22e2d429…`); no order or branch whose name starts
   `VERIFY-20261015120000-`.
4. **Deploy `push-dispatch`** (live is version 9, byte-identical to the default
   branch before this change). Read the deployed bundle back and compare it
   with the merged file, as for every deploy.

**Steps 2 and 4 are independent, so either order is safe.** The deploy reads
`orders.status`, a column that has always existed, and needs nothing from the
migration. Each closes something the other does not. The apply alone stops the
ticket and the re-queue, and an order the gate parks is never dead-lettered, so
it never gets `pos_failed`. But the gate only sees orders the worker claimed.
An order cancelled while it waits in the queue is skipped by the claims, still
reaches the deadline sweep, and still has `pos_failed` queued for it. Only the
deploy stops that push, and the one for an order cancelled after its event was
queued. Doing both closes all three.

**Done looks like:** a ledger row in `docs/MIGRATIONS.md`, §67 marked APPLIED,
`push-dispatch` recorded at its new version, and the three bullets marked fixed
in `docs/ORDER_CONFIRMATION_FLOW.md` §11, `docs/LAZYWAIT.md` and
`docs/PAYMENTS.md` §12.

## 58. Refund retries back off, stop after 10, and a stuck refund raises an alert — one apply — DONE 2026-11-18

**Opened 2026-11-17.** Your decisions on gap PG-01, D2 and PG-14
([the card-payment gaps](readiness/20261113-card-payments-gaps.md)), the ones
§55 listed as yours:

- **PG-01, built here.** After each unsuccessful try a refund waits 5 minutes,
  then 10, 20, 40, 80, 160, 320, and then 6 hours (doubling from 5 minutes,
  capped at 6 hours). The seventh wait is 320 minutes, 5 h 20, because 160
  doubled is still under the cap; if you meant 6 hours from the seventh wait
  on, say so and it is a one-line change. After the tenth unsuccessful try the
  refund is marked failed with its last reason, so it raises R14 and moves to
  "Automatic refunds that stopped" on the Live Orders card. A refund tried at
  least once and still pending raises a new watchdog rule, R18 `REFUND_STUCK`:
  a warning once it has been open more than 1 hour, a critical once more than
  24 hours. The ten tries take about 23 hours on the 5-minute schedule, so a
  critical R18 normally means the refund job is not running.
- **D2, decided: duplicate payments are refunded by hand** from Moyasar's
  dashboard, from the R15 row on the same card. Nothing to build.
- **PG-14, decided: a refund made in Moyasar's dashboard is to be recorded
  automatically** from Moyasar's `refunded` notification. That is a separate,
  later pull request with its own migration and deploy; it is not in this one.
  Until it lands, keep the written refund log.

`20261016120000_refund_retry_backoff` is a database change only:
`payment-refund` already reports every attempt through the function that now
decides the wait and the cap. **No deploy is implied.** Detail:
[`MIGRATIONS.md`](MIGRATIONS.md) §68; the runbook for a refund the cap stopped:
[`PAYMENTS.md`](PAYMENTS.md) §6.

**All three steps DONE.** Merged as `902cd1a` (#481). On 2026-11-18, on the
owner's approval naming it by version ("Apply 20261016120000"): applied
05:55:54 UTC, live `20261118055554`, ledger row 121, in one call named by
version. Step 2's read-only checks all matched before sending. Comment-only
lines outside the dollar-quoted bodies were stripped for transport size, so the
applied text is not the repository file, but all 8 bodies were proven
byte-identical to the merged file first. Step 3's checks held: every post-image
in `MIGRATIONS.md` §68 matched, one overload each; the column is present;
`refund_retry_delay(7)` is `05:20:00` and `(8)` is `06:00:00`; `anon` and
`authenticated` execute none of the three refund functions; the money-path pair
is unchanged; `order_refunds` and `order_integrity_incidents` still 0, and no
order number was burned by the file's rolled-back probe. Live history
**165 → 166**, nothing outstanding. No deploy was needed. The
`payment-refund-worker` cron job is still **inactive**, so no refund runs until
§47.16. Nothing is left for this section.

**It changes nothing today, measured read-only on 2026-11-17:** `order_refunds`
holds **0** rows and the `payment-refund-worker` cron job is **inactive**. It
decides what happens to the first refund that cannot finish.

**The steps, each its own approval (CLAUDE.md §5):**

1. **Merge the pull request.** The admin console's rule filter offers
   `REFUND_STUCK` from the merge; it matches nothing until step 2.
2. **Apply `20261016120000` by name**, after re-hashing the merged copy against
   [`MIGRATIONS.md`](MIGRATIONS.md) §68 and after the read-only checks listed
   there. Never "the outstanding migrations": once merged it is the only
   unapplied file (read live 2026-11-18), and an instruction that names no
   version is still not an instruction to apply it.
3. **Check afterwards**, read-only, as §68 lists.

**Done looks like:** §68 marked APPLIED with its ledger row filled in, and
PG-01 marked live in the gaps list.

**Not decided here, still yours:** who receives refund alerts outside the
console (PG-10), and turning the refund job on (§47.16).

## 59. Advisor fixes: one RLS policy and 21 covering indexes — one apply — DONE (found applied by a live read 2026-11-22)

**DONE.** `20261017120000_advisor_fixes` is applied (live version `20261118120101`); `MIGRATIONS.md` §69 is marked APPLIED and ledger row 122 is filled in. The apply was not recorded when it happened, so who applied it and how is not recorded; the steps below are kept as the record of the plan, not as open work. **Added 2026-11-26 (document audit F-DOW-01-005):** no owner approval for this apply is recorded in this repository either, and CLAUDE.md §5 makes applying a migration an owner-approval action. Whether it was approved is for the owner to say; this note neither assumes nor invents one. `MIGRATIONS.md` ledger row 122 agrees that it is applied.

**Opened 2026-11-18.** You asked for Supabase's advisors to be run and anything
new fixed. Two findings are fixed in `20261017120000_advisor_fixes`:

- **0003 `auth_rls_initplan` (1):** `checkout_sessions_select_own` asked
  `auth.uid()` and `is_staff()` once per row. It now asks once per query. Who
  can read a checkout session does not change, and the paired suite checks that
  by reading as a customer, another customer and an administrator.
- **0001 `unindexed_foreign_keys` (21):** one small index per foreign key. Most
  matter when an account is deleted, which checks every table that points at
  it.

Left alone on purpose, and why: the **30 "unused" indexes** (nothing is
evidence of unused during testing, with little traffic), the **16 duplicate
permissive policies** (the deliberate public/staff splits), the **17 tables with
no policy** (deliberately closed), `whatsapp_login_enabled()` being callable
before sign-in (the login screen needs it), and **leaked-password protection**,
which needs the paid plan you will move to before production. All **89**
staff and customer functions the security advisor lists were read: **none is
ungated**. Detail: [`MIGRATIONS.md`](MIGRATIONS.md) §69.

**It is a database change only. No deploy is implied.**

**The steps, each its own approval (CLAUDE.md §5):**

1. **Merge the pull request.** Nothing changes in Production on merge.
2. **Apply `20261017120000` by name**, after re-hashing the merged copy against
   [`MIGRATIONS.md`](MIGRATIONS.md) §69 and after the read-only checks listed
   there. Never "the outstanding migrations": once merged it is the only
   unapplied file (read live 2026-11-18), and an instruction that names no
   version is still not an instruction to apply it.
3. **Check afterwards**, read-only, as §69 lists: the policy's new text, the 21
   indexes, the money-path pair, and the performance advisor at 0 for both
   findings.

**Done looks like:** §69 marked APPLIED with ledger row 122 filled in. *Met: see the DONE note under the heading.*

**Not decided here, still yours:** leaked-password protection, after the plan
upgrade (a dashboard setting).

## 60. Pay test orders in the app with Moyasar test cards — the testing-phase switch

**Opened 2026-11-18.** You asked to put the Moyasar TEST keys in the console,
turn online payment on, and pay real test orders in the mobile app with
Moyasar's test cards. Until now that was refused on purpose, twice:
`payment-initiate` refused customer checkout in TEST mode, and the confirmation
refused to mark a TEST payment paid.

Both refusals now give way to one Edge Function secret,
**`PAYMENT_ALLOW_TEST_CHECKOUT`**, and only when it is exactly `true`. Unset, or
anything else, nothing changes. What it does and does not do:
[`PAYMENTS.md`](PAYMENTS.md) §3, "The testing-phase switch".

**It is for the testing phase only. Unset it before card payments go live.**

**Omission corrected 2026-11-26 (document audit F-DOW-01-003): as written
above, the switch has no notion of who is paying.** In the build of 2026-11-18
the secret alone admitted EVERY signed-in customer of the public app, so while
it was set and Online Payment was on, anyone holding Moyasar's published test
cards could pay a real order for nothing, and that order reached a branch POS as
a real kitchen ticket. Turning Online Payment on is also one global setting: it
offers card payment to every customer, not only to your test account (47.18).
The amendment further down narrows the switch to listed customers. That
amendment's "NOT deployed" was true on 2026-11-22 when it was written and is
superseded: `CLAUDE.md` §6 records #513 (merged 2026-11-22, `4791e50`) as
DEPLOYED 2026-11-22 (`payment-initiate` v20, `payment-verify` v16,
`payment-webhook` v18, `payment-test-config` v17, `lazywait-sync` v25) and
redeployed 2026-11-24 from `c1de1f9` (`payment-initiate` v21, `payment-verify`
v17, `payment-webhook` v19, `payment-test-config` v18), so the narrowed
behaviour is the live one. **What is still not known from the repository: whether
`PAYMENT_ALLOW_TEST_CHECKOUT` or `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` is set in
Production, and what the payment row's mode is** (online payment itself was read
as on, 2026-11-24). **The owner should confirm that `PAYMENT_ALLOW_TEST_CHECKOUT`
is unset** (Supabase → Edge Functions → Secrets, names only) unless a deliberate
test is running.

**Which deployed bundles change.** Computed from each function's import closure
(`deno info`): the change is in `payment-initiate/index.ts`,
`_shared/moyasarVerify.ts` and the new `_shared/paymentTestCheckout.ts`, which
reach exactly four functions:

- `payment-initiate`
- `payment-verify`
- `payment-webhook`
- `payment-test-config`

`payment-return`, `payment-refund` and `payment-admin-test-return` are
unchanged. Deploy the four together (or all seven with the workflow's `all`
preset): a new `payment-initiate` beside an old `payment-verify` or
`payment-webhook` would take a test payment that nothing confirms.

**The steps, each its own approval (CLAUDE.md §5):**

1. **Merge the pull request.** Nothing changes in Production on merge.
2. **Set the secret** `PAYMENT_ALLOW_TEST_CHECKOUT` to `true` in Supabase →
   Edge Functions → Secrets. The functions deployed today do not read it, so on
   its own it changes nothing.
3. **Redeploy the four functions above**, from the default branch, with their
   `verify_jwt` from `supabase/config.toml` (`DEPLOY.md` §12).
4. **In the console:** the TEST keys and the TEST webhook token are already
   saved (§47.7, §47.8), and the payment row is enabled in TEST mode. Turn on
   **Online Payment** (Settings → Payment Methods). The console allows that in
   TEST mode since this change (`src/lib/onlinePaymentGate.ts`); with the secret
   unset, a customer would see card payment unavailable at the payment step.
5. **Pay with the test cards in §47.9:** mada `4201320111111010`, Visa
   `4111111111111111` or `4111114005765430`, Mastercard `5421080101000000`, and
   mada `4201320000311101` for a decline.
6. **Before launch: unset the secret** (delete it in Supabase → Edge Functions →
   Secrets), before the switch to live at §47.13. It is also a line in
   [`RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md) and in `PAYMENTS.md` §9 B.

**Every test order is a real order.** It is created paid, goes to the branch
POS as a real kitchen ticket, earns loyalty points on delivery, and counts in
reports. Its payment record carries `mode = 'test'`. Tell the branch before you
test, or use a branch whose POS you can ignore.

**Done looks like:** a test card pays an order in the app, the receipt shows,
the order reads paid, and the function logs show
`"event":"payment_test_mode_allowed"`, once from `payment-initiate` and once
from the confirmation.

**Amended 2026-11-22 — the switch now needs a list of customers too (audit
finding F-EFP-05-001). Written on `fix/payment-initiate-single-invoice-20261122`;
"NOT deployed" was true when written and is superseded: deployed 2026-11-22 and
redeployed 2026-11-24 (see the 2026-11-26 note above and `CLAUDE.md` §6).** As built on 2026-11-18 the switch admitted EVERY signed-in
customer: while it was on, anyone with Moyasar's published test cards could pay
a real order for nothing. With the new code (deployed, see above), a test card is accepted
only when `PAYMENT_ALLOW_TEST_CHECKOUT` is exactly `true` AND the customer who
owns the order is listed in a second Edge Function secret,
**`PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS`**: a comma-separated list of customer
profile ids (UUIDs), normally just your own test accounts. Unset, nobody is
admitted. Detail: [`PAYMENTS.md`](PAYMENTS.md) §3. The same branch also fixes
F-EFP-07-001 (two starts at once could leave a payable invoice no order
matches; `PAYMENTS.md` §2, "One attempt, one invoice") and labels a test payment
`TEST - …` on the POS ticket.

The steps, each its own approval (CLAUDE.md §5; the merge itself is on your
explicit word, and the secret and each deploy are separate approvals):

1. **Merge the pull request.** Nothing changes in Production on merge.
2. **If you are still testing with test cards, set
   `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` first** (Supabase → Edge Functions →
   Secrets) to your test account's profile id. The deployed functions do not
   read it, so on its own it changes nothing. Skip this, and from step 3 test
   cards are refused for everyone, which is the safe failure.
3. **Redeploy five functions together**, from the default branch, with their
   `verify_jwt` from `supabase/config.toml`: `payment-initiate`,
   `payment-verify`, `payment-webhook`, `payment-test-config` (its bundle
   includes `_shared/moyasarVerify.ts`) and `lazywait-sync` (the POS label).
   `payment-return`, `payment-refund` and `payment-admin-test-return` are
   unchanged. A new `payment-initiate` beside an old `payment-webhook` would
   still refuse unlisted customers at the start, but not re-check at
   confirmation, so deploy them together.
4. **Before launch:** delete both secrets, `PAYMENT_ALLOW_TEST_CHECKOUT` and
   `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` (step 6 above, and
   [`RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md)).

**Done looks like:** a test card from a listed account still pays as before,
and the same attempt from any other account answers `{status:'disabled',
reason:'test_mode'}` with nothing opened.

### Switched on 2026-11-30 — both secrets SET, one test order paid

**State now: ON, for two accounts. Delete both secrets before card payments go live.**

**Who did what.** The owner asked for a test checkout. The Supabase connector could not
store Edge Function secrets ("Storing keys is paused … Nothing was stored"), so the owner
set both in Supabase → Edge Functions → Secrets themselves:
`PAYMENT_ALLOW_TEST_CHECKOUT` = `true`, and `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` = two
profile ids: the one admin profile (approved first) and the owner's everyday test account,
a customer profile (approved second, after the first attempt below). The ids are
deliberately not written into this repository (`PAYMENTS.md` §3). Neither secret can be
read back through the tools this repository's agents use; that they hold these values is
**owner-reported**, and the log lines below **prove** that the flag was `true` and the
test account was listed when the order was paid.

**Checked first, read-only:** the payment row is the one enabled Moyasar row in `test`
mode, with a `sk_test_` secret key, a `pk_test_` publishable key and a webhook token;
`online_payment_enabled` is true; the POS (Lazywait) is enabled, so a test order becomes a
real kitchen ticket.

**First attempt, 08:05 UTC — refused, correctly.** Placed from the owner's everyday test
account while only the admin profile was listed. `payment-initiate` logged
`payment_initiate_refused` with `reason: test_mode` twice (the retry), and the app showed
`payUnavailable` («الدفع الإلكتروني غير متاح حالياً»). Nothing was paid; its checkout
session (221.00 SAR, 17 items) expired on its own with no attempt. This is the allow-list
working: an unlisted account cannot pay with a test card even while the flag is on.

**Unrelated outage in the same window, recorded so it is not blamed on this.** From
08:08 UTC Cloudflare took its Saudi locations down (Riyadh under maintenance from
08:08:15, Dammam partial outage from 08:10:14, Jeddah under maintenance from 08:10:44, per
`cloudflarestatus.com`). The phone's last request reached Supabase at 08:08:27; after that
the app and the `/app` web build in Safari sat on loading placeholders, because their
requests to `supabase.co` never arrived, while the same page loaded normally from outside
Saudi Arabia. Supabase reported the project healthy throughout. It had cleared by 10:02.

**The test order, 10:02-10:03 UTC — paid end to end.** **SM-2026-000115**, pickup,
13.00 SAR, test Visa ending 1111:

| UTC | What happened |
| --- | --- |
| 10:02:26 | checkout session opened |
| 10:02:28 | `payment-initiate` logged `payment_test_mode_allowed` (`fn: payment-initiate`) and opened the invoice |
| 10:03:36 | the confirmation logged `payment_test_mode_allowed` again (`fn: confirm`), the second check of the owner |
| 10:03:37 | `payment-webhook` confirmed it: the order was created `paid`, the session `consumed` |
| 10:03:45 | the app's `payment-verify` agreed; the POS kick ran and the order's `lazywait_sync_state` is `synced` |

One payment record, `paid`, `mode = 'test'`, linked to the order and the session; no
duplicate, no failure code. The reconciliation sweep (§67) kept ticking with nothing to
claim, as it should when the webhook confirms within a minute.

**To switch it off:** delete `PAYMENT_ALLOW_TEST_CHECKOUT` (enough on its own: the list
admits nobody without it), and delete `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` with it. Then a
test card is refused for everyone again. Both deletions are on
[`RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md) and in `PAYMENTS.md` §9 B.

## 61. A cancelled paid card order is refunded automatically — one apply — DONE (found applied by a live read 2026-11-22)

**DONE.** `20261018120000_refund_cancelled_paid_orders` is applied (live version `20261119051739`); `MIGRATIONS.md` §70 is marked APPLIED, ledger row 123 is filled in, and §47.20's first bullet is struck through and marked decided. The refund job is active (read live 2026-11-24), so **step 3 is in force: staff do not also refund a cancelled order by hand.** The apply was not recorded when it happened. **Added 2026-11-26 (document audit F-DOW-01-005):** no owner approval for it is recorded in this repository either, and this one is refund behaviour, which CLAUDE.md §5 and §6 reserve for explicit owner approval one action at a time. Whether it was approved is for the owner to say; this note neither assumes nor invents one. `MIGRATIONS.md` ledger row 123 agrees that it is applied. The steps below are the record of the plan.

**Opened 2026-11-19.** Your decision, 2026-11-19: "do the auto refund". A paid
card order that is cancelled is refunded automatically, in full, by the refund
job that was switched on the same morning (§47.16). Until now the database
deliberately skipped cancelled orders, because staff refunded them by hand
(§47.20, gap PG-13). That is in `20261018120000_refund_cancelled_paid_orders`.

What it does: the write that makes an online order cancelled and paid opens one
refund for the captured amount, reason `order_cancelled`, when a paid payment
record exists, the total is above zero and the order has no refund yet. Nothing
cancelled before the apply is refunded: there is no backfill. Cash, unpaid and
comped orders are never sent to Moyasar. Duplicates stay by hand (D2). Detail:
[`MIGRATIONS.md`](MIGRATIONS.md) §70 and [`PAYMENTS.md`](PAYMENTS.md) §6.

**It is a database change only. No deploy is implied:** `payment-refund`
already refunds any queued refund.

**The steps, each its own approval (CLAUDE.md §5):**

1. **Merge the pull request.** Nothing changes in Production on merge.
2. **Apply `20261018120000` by name**, after re-hashing the merged copy against
   [`MIGRATIONS.md`](MIGRATIONS.md) §70 and the read-only checks listed there.
   Never "the outstanding migrations": on merge it sits beside
   `20261017120000` (§59) as recorded on the default branch, and an instruction
   that names no version is not an instruction to apply either.
3. **From the apply, stop refunding cancelled orders by hand.** Before
   refunding anything by hand, look at the order's refund status in the
   console.

**Done looks like:** §70 marked APPLIED with ledger row 123 filled in, and
§47.20's first bullet closed. *Met: see the DONE note under the heading.*

**Not decided here, still yours:** the customer's wording. An order with a
refund in progress reads "we could not send your order because the ordering
service is unavailable. Your payment will be refunded automatically", which is
not true of a cancelled order the branch received. That is an app change and a
build (§47.17).

## 62. Erasure and the kitchen system — ask Lazywait, then decide the wording

**Opened 2026-11-24.** From the privacy audit (cross-cutting item X06), read
against the default branch at `dee0044`. Nothing live was read. **Nothing here
is legal advice, and nothing here edits the live privacy policy.** The policy
is a database row; changing it is an owner action under CLAUDE.md §5, as in §44.

### What the code does

Deleting an account runs two steps: `anonymize_account_data` clears the name,
number, notes and address on the customer's retained orders in **our** database,
then the Auth user is deleted (`supabase/functions/account-delete-process`).
Neither step calls Lazywait. Every order sent to the POS carries the customer's
name, number (local part and country code), delivery address (as its own field
and again in the order note), order note, item notes and, once known, the POS
customer id. Our server also searches Lazywait's customer list by phone number
and stores the matching id on the profile. The POS wrapper in the repository can
delete products, categories and add-ons, and nothing about a customer or an
order, and the vendor reference kept in `docs/integrations/` documents no such
call. **What Lazywait keeps, for how long, and whether it can remove one
customer's details is not known from the repository.**

What the customer is told today: in the app, "Retained records will be
anonymized where reasonably possible"; in the live policy, "Your personal
details on those records are anonymised" (quoted from the v2.3 text in
`docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md`; the live row was not read).
Both are true of our database. Neither says the kitchen system holds a copy.

### 1. Ask Lazywait, in writing — yours to send

Five questions. Record the answers, with the date and who gave them, in
`docs/RECORD_OF_PROCESSING.md` (activity 3, and the recipients table, where
Lazywait is "Unknown" today).

1. How long does Lazywait keep a ticket's customer name, phone number and
   delivery address, and the ticket itself?
2. Does Lazywait create or update a customer record from a ticket or from a
   customer search? If so, what does that record hold, and how long is it kept?
3. Can Lazywait delete or anonymise one customer's details, and their tickets,
   on request? By API call or by support request, and how fast?
4. Where is the data hosted? (`RECORD_OF_PROCESSING.md` lists this as unknown,
   and it matters for the transfer question in §44 item 5.)
5. Is any of it copied elsewhere, for example into the printer's or the
   branch's own logs?

### 2. Then decide the wording — yours, and counsel's if you ask for it

Drafts, so that the decision is a choice and not a blank page. **English only;
the Arabic must be written and read by a native speaker, the same standard as
§26.** Which one applies depends on the answers above. Neither is live.

**In-app deletion screen** (`apps/mobile/src/i18n/strings.ts`, `delBulletAnon`;
a code change and a build, which is a separate request):

- *If Lazywait cannot remove a customer's details or keeps them:* "Retained
  records will be anonymized in our systems where reasonably possible. The
  branch's ordering system may keep the details printed on past orders. Contact
  us to ask about them."
- *If Lazywait confirms it can and we call it on deletion:* the present
  sentence stays true, and the call is a code change in the erasure processor
  that needs its own review and deploy.

**Live policy, the sentence under "How long we keep it"** (a live row; owner
action; the card-payments draft carries the surrounding text):

- *Until Lazywait has answered:* replace "Your personal details on those records
  are anonymised." with "Your personal details on those records are anonymised
  in our own systems. The branch's ordering system, run by another company,
  receives the name, number and address printed on your order; we are asking it
  how long it keeps them." **Use the last clause only after the question has
  been sent.**
- *After the answer:* state the vendor's real period, or its real deletion route.

### 3. Two smaller decisions the same audit raised

- **Checkout attempts.** `checkout_sessions` keeps a copy of the address and
  notes for every online checkout attempt, with no period and no sweep
  (`RECORD_OF_PROCESSING.md` activity 16, finding 8). Decide a period; the sweep
  is a migration and a §5 apply, like the three in §44 item 3.
- **The comp audit reason.** The administrator's typed reason survives erasure
  by design (activity 9, finding 9). Decide whether to blank it on erasure, or
  to tell administrators not to type a customer's name into it.

**Done looks like:** Lazywait's answers recorded in the record of processing
with a date; the in-app and policy wording chosen and, where it changes,
entered by you in the database row and in a build; the two smaller decisions
answered; this section closed with the date.

## 63. Push language follows the app language — an app build, nothing to apply

Audit F-X08-001. `push_devices.lang` was written only by `register_push_device`,
at first-run consent, at a sign-in claim for a token with no row, and when a
Profile notification toggle changed. Switching the app language later only
changed the app, so every push, POS message and broadcast stayed in the language
the device registered under. The app now sends the new language through the
**existing** `register_push_device` whenever the stored language differs from
the app's (`usePushDeviceSync`, `syncDeviceLang`, `deviceLangSyncPrefs`).

**Preferences are not touched, and that is the property to hold.** The RPC has
no language-only form (it upserts both preferences and sets `is_active`), so the
app re-reads the row and passes `order_updates_enabled` and `promos_enabled`
back exactly as stored. It never uses `DEFAULT_DEVICE_PREFS`, and it skips an
inactive row, which a registration would reactivate. Who a broadcast reaches
(CLAUDE.md §7) is unchanged, and **no migration is needed**.

**It reaches customers only in the next EAS build** (§47.17 lists the build).
Until a customer has it, their language stays as registered. There is no server
step and no deploy. After the build, a customer's stored language corrects at
their next launch (the claim finds the row, the mismatch triggers one
registration) or the moment they change the language.

## 64. Push, kitchen-ticket and mail-header fixes of 2026-11-24 — all four functions DEPLOYED

**Status, 2026-11-24 (later).** Steps 1 and 2 below are **DONE**. The pull request merged as #535 (`3d00583`) on the owner's instruction "merge 535", which is recorded as approval of the broadcast-audience change; and **`push-dispatch` was deployed as version 15** (10:56 UTC) on the owner's approval ("deploy push-dispatch") from the default branch at `2c5f7bb`: `verify_jwt` false, ezbr `f7bb6770…c0dc`, all 8 bundle files read back byte-identical to the source (compared with `cmp`), an `OPTIONS` probe returned 200, and no POST was sent. The version before it was 14. **`lazywait-sync` was then deployed as version 27** (11:12 UTC, step 3), `verify_jwt` false, ezbr `fbde0a65…3b5c`, seven of eight bundle files read back byte-identical and one comment in `_shared/lazywait.ts` (lines 496-497) re-wrapped, code identical, not redeployed for a comment. **The mail pair was then deployed too (step 4, below).** **Still open: the printed-ticket check from step 3 and step 5 (the native Arabic read — the pickup title is now live without it).** The text below is the original plan, kept as written.

**Opened 2026-11-24.** Five findings from the full audit (F-X08-002, -003, -004,
F-X10-001, -003) are fixed in code by one pull request. **Nothing is live until
you approve each step**, and none of it needs a migration.

**The decision that is yours first: the broadcast audience (F-X08-003).** Today
a broadcast reaches every device with `promos_enabled` that is active. A customer
who has asked for their account to be deleted keeps that device row, switch and
all, until erasure finishes, and erasure can wait on an open order, a financial
process or manual review. The change drops from a broadcast any customer with an
**in-flight** deletion request (`queued`, `waiting_for_active_order`,
`waiting_for_financial_process`, `processing`, `retry_scheduled`,
`manual_review`). **It can only shrink the audience, never widen it**, and it
refuses the send if the lookup fails rather than falling back to everyone,
because a broadcast cannot be recalled. It is still a change to who a broadcast
reaches, which CLAUDE.md §7 keeps for you: approve it, or ask for it to be taken
out before the merge. Order-status pushes are untouched, so a customer with an
open order still hears about it. The admin console's opt-in count comes from a
database function and may read slightly higher than the real audience while a
request is in flight; fixing that needs a migration and is not part of this.

**What else changes, and when:**

| Function | Change | Customer-visible? |
| --- | --- | --- |
| `push-dispatch` | A queued "Order confirmed" (`pos_confirmed`) older than 30 minutes is closed as `superseded` instead of sent (F-X08-002); the failure and verification messages are still sent however late; a pickup order's `delivered` push now says «Collected» / «تم الاستلام» (F-X08-004); the broadcast audience change above | Yes: live customer messaging |
| `lazywait-sync` | Its push drain counts a dispatch only when push-dispatch answered `ok`, not every HTTP 200, `disabled` included; the customer's own note on a ticket is labelled (F-X10-001) | Kitchen tickets, staff-facing |
| `operations-alert-dispatch`, `email-test-config` | The From name, From email and reply-to are refused if they carry a line break, control character or angle bracket (F-EFN-03-012, F-X10-003) | No: alert mail is off |

**The steps, each its own approval (CLAUDE.md §5):**

1. **DONE 2026-11-24.** **Decide the audience change** above, then merge the pull request. Merging
   deploys nothing.
2. **DONE 2026-11-24 (v15).** **Deploy `push-dispatch`** by name. Do it before `lazywait-sync`: the drain
   change is harmless against the old function, but the stale-event check lives
   in `push-dispatch` and is what makes a flag-off period safe.
3. **DEPLOYED 2026-11-24 (v27); the ticket check below is still to do.** **Deploy `lazywait-sync`.** Look at the next kitchen ticket that carries a
   note: it should read `ملاحظة العميل / CUSTOMER NOTE: …`.
4. **DEPLOYED 2026-11-24, both.** The first attempt to deploy
   `operations-alert-dispatch` was **refused at bundling** (`_shared/smtpTarget.ts:109
   Unterminated regexp literal`), because the deploy tool decodes a backslash-u
   escape in the text it is sent into a real line separator. Nothing was changed
   by it. The class is now written with property escapes (#540, `73f5392`;
   `OPERATIONS_ALERTS_DIGEST.md`), the same 67 characters, and each function was
   then deployed on its own approval, by name, from the default branch at `73f5392`:
   - **`operations-alert-dispatch` v9** (11:36 UTC, v8 before), `verify_jwt` false,
     ezbr `becbd97b…fe8e`; all 8 bundle files read back byte-identical.
   - **`email-test-config` v10** (v9 before), `verify_jwt` true, ezbr
     `ebd2c3a5…fe67` (was `78fc3844…`); all 8 bundle files read back byte-identical
     (`cmp`, and no extra file). The read-back was re-run by me from the saved
     `after.json`, and the live version, `verify_jwt` and ezbr were re-read from
     the function list.
   - **What was not done:** no POST of any kind was sent to either function (a POST
     can run the drain or send mail), only an `OPTIONS` probe, which returned 200
     for `email-test-config`. No flag, setting or secret was read or changed.
     `external_dispatch_enabled` is untouched and is still the owner's to flip.
   - **What this changes in behaviour:** a sender with a line break, control
     character or angle bracket in the From name, From email or reply-to is refused
     (`smtp_sender_invalid`). With the live sender (`from_name` «Spicy Meal», a plain
     `from_email`) nothing changes. Alert mail is still off.
   - **Not claimed:** that the live sender passes the guard end to end. That needs the
     admin's *Send test email* button, which sends a real email and is yours to press.
5. **Have the Arabic read** in §35 (the pickup title is customer-facing).

**One behaviour to know about.** Turning the push master flag off for an
incident now has a bounded cost: a queued "Order confirmed" that waits out more
than 30 minutes is dropped on turning it back on, which is the point (a
customer is not told "Order confirmed" about yesterday's order). Only that one
is closed by age. "Order not confirmed", "Verifying your order" and "Confirming
your order" are claimed against the order's CURRENT sync state, so one whose state
has moved on is superseded by the claim, and one that still holds is sent however
late: the customers an outage hurt most still hear that their order failed
(review finding on this PR).

**Done looks like:** all four functions redeployed with the
versions recorded here; a pickup order marked delivered pushes «Collected»; a
broadcast sent while a test account has an open deletion request reports one
fewer targeted device than the opt-in count.

## 65. Store-form answers that were conditional on card payment being off — re-decide

**Opened 2026-11-24. OWNER DECISION.** Several store answers and listing claims were written as true only while `app_settings.online_payment_enabled` is false. **Read live 2026-11-24 (read-only, about 12:15 UTC) it is `true`, and 19 online orders have `payment_status` paid.** So the condition they depend on now fails. This section flags them; **it does not write the new answers**, because they are yours (and, for Play and App Store, depend on Google's and Apple's definitions on the day).

| Where | Answer or claim that was conditional | Condition |
| --- | --- | --- |
| `PLAY_STORE_SUBMISSION.md` §6, §6b, §9 | Data Safety, Financial info → **Payment info: NO**; Purchase history; App content → Financial features | "True only while online payment is off" |
| `APP_STORE_SUBMISSION.md` privacy labels and its "Card payment through Moyasar" section | Financial Info → **Payment Info: NO**; Purchases → Purchase History ("no payment instrument") | same |
| `store/LISTING_COPY.md` C-CASH | the listing says payment is **cash**, on pickup or delivery | `online_payment_enabled` is false |
| `store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md` | the same rows, and the cash-only release-notes variant | same |

What is known: a submitted listing or label that still says cash only, while card orders are being paid, is the mismatch these conditions existed to prevent. What is **not** known from the repository: whether any of these answers has been entered in Play Console or App Store Connect, which build customers are running, whether the live `privacy_policy`, `payment_policy`, `cancellation_refund_policy` and `terms_conditions` have been edited to name Moyasar (§47.15; `RECORD_OF_PROCESSING.md` item 6 still records that the policy did not; *read live 2026-12-16: none of the four has been edited, all still say cash only, §47.15*), and whether the 19 paid orders include test-card payments under the `PAYMENT_ALLOW_TEST_CHECKOUT` exception (CLAUDE.md §6).

**To close:** decide the answers, enter them, and record the date and the console they were entered in here. Entering them is an owner step; engineering writes nothing live.

## 66. Owner decisions found by the document audit, 2026-11-26

**Opened 2026-11-26.** The Phase 3 document pass of the full audit corrected the wording of
`OWNER_ACTIONS.md`, `GO_LIVE_READINESS.md`, `RELEASE_CHECKLIST.md` and
`RECORD_OF_PROCESSING.md`. It found the items below that no document edit can settle.
**This section lists them and decides none of them.** Each one line, with its
finding id; the live facts quoted are the repository's own newest read (2026-11-24) and
nothing was read live by this pass.

- **Published texts against current state (no single finding id; see §65 and the
  cross-cutting payment findings).** Read live 2026-11-24, card payment is on and 19
  online orders are paid; since 2026-11-19 the POS ticket for a card order carries the
  card scheme, the masked last four digits and the Moyasar approval reference
  (`RECORD_OF_PROCESSING.md` activities 3 and 15), and since 2026-11-22 the payment
  record is kept with its order through account deletion. Whether the live privacy
  policy, payment policy, cancellation and refund policy, terms and the store forms
  say so is not known from the repository (F-DOC-06-001, F-DOW-01-003).
- **`PAYMENT_ALLOW_TEST_CHECKOUT` state.** **Updated 2026-11-30: both secrets are SET
  in Production**, for two of the owner's accounts, and a test order was paid with them
  (§60, "Switched on 2026-11-30"). They must be deleted before card payments go live.
  *The superseded wording, kept for the record: whether the secret (and
  `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS`) is set in Production is not known from the
  repository; the owner should confirm the first is unset.* The narrowed code itself is
  recorded as deployed 2026-11-22 and redeployed 2026-11-24 (`CLAUDE.md` §6)
  (F-DOW-01-002, F-DOW-01-003, F-EFP-05-001).
- **Google API key restriction.** `apps/mobile/google-services.json` carries a Google API
  key. Whether it is restricted to the app's package and the Firebase APIs in Google
  Cloud is not established by anything in the repository; checking it is an owner step
  (F-DOW-01-029).
- **Points-rounding checkout defect.** A total that is not a multiple of 0.10 SAR can
  leave 0.01 to 0.09 SAR after points, and the card path refuses that remainder; the
  card-payment gaps register says such orders settle at once. Reproduced locally, read
  from source, not run live (F-DRF-03-001).
- **A repeated modifier beyond `max_select` on online orders.** The database enforces the
  modifier contract for cash orders only; the online snapshot does not reject a repeated
  id or a selection above the maximum (F-DRF-01-001).
- **Verified-phone rule and order limits do not cover the card path.** Both apply to the
  cash wrapper and not to `begin_checkout_session`, and no go-live gate makes closing
  that a condition of online payment (F-DMG-01-001).
- **`admin_order_stats` migration need.** The console's per-branch sales and
  average-ticket figures count cancelled orders; correcting them needs a migration, an
  owner-approved apply (F-DBM-11-004).
- **Approvals for two applied migrations are not recorded.** `20261017120000` (§59) and
  `20261018120000` (§61) are live, and no owner approval for either is recorded in this
  repository; whether it was given is the owner's to say (F-DOW-01-005).

**To close:** decide each, or record that it is accepted, and write the date here.

## 67. The payment reconciliation sweep (H03) — merged, migration APPLIED, function DEPLOYED, secret SET, job ON

`payment-reconcile` finds a captured Moyasar payment nobody confirmed and confirms it
(inside 3 hours) or flags it (after). What it does and does not do:
`docs/PAYMENTS.md` §12. **All six steps are done** (2026-11-30: #555 merged as `48fb85e`; the migration applied 06:56:09 UTC, live `20261130065609`, job read inactive; the function deployed 07:08:38 UTC as version 1; the secret generated 07:17:10 UTC; the dry run 07:24:45 UTC, which claimed 0 attempts; the job activated 07:36:45 UTC). **The job is ON** and runs every 5 minutes; its first live tick, 07:40:00 UTC, succeeded with 200 and every count at 0. The function answers 401 to a caller without the secret. **The Moyasar fetch and the confirm, flag and close paths have not yet run on a real attempt.**

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | ~~Merge the pull request~~ **done** | your word | the merged tree equals the reviewed head |
| 2 | ~~Apply `20261202120000_payment_reconcile_sweep`, by version, one call~~ **done** | your word naming it | history +1; the claim and the driver exist once each; `anon` and `authenticated` cannot execute either; the job `payment-reconcile-sweep` exists and is **inactive**; the money-path functions hash as before; no row changed |
| 3 | ~~Deploy `payment-reconcile` (`verify_jwt = false`)~~ **done** | your word | the deployed files equal the repository's (**all 12 byte-identical**, read back); an unauthenticated POST answers 401 or 503, never 200 (**503**, `reconcile trigger secret not configured`, with and without a wrong secret; `GET` 405); the cron job still inactive with no run; no row changed |
| 4 | ~~Generate `reconcile_trigger_secret` inside Postgres~~ **done** | your word | `length(secret_config->>'reconcile_trigger_secret')` is 64 and it matches `^[0-9a-f]{64}$`; the value is never read (**both read back**; the statement returned no rows); `refund_trigger_secret` unchanged at 64; an unauthenticated POST now answers **401**, with and without a wrong secret; the cron job still inactive with no run; payment records still 27 |
| 5 | ~~One manual **dry run**~~ **done** | your word | the report (**200, `claimed: 0`, `items: []`**); nothing in `payment_records`, `orders` or `integration_sync_logs` changed (**snapshotted before and after, identical**); the cron job still inactive with no run |
| 6 | ~~Activate the job~~ **done** | your word, after you have read the dry run | the first runs `succeeded` (**07:40:00 UTC: `succeeded`, 200, `dry_run:false`, all counts 0**); nothing changed (**27 payment records, 104 orders, 140 sync-log rows, latest `last_verified_at` unchanged, no flag row**); the refund job untouched; the counts line in the function log still to be read on the first real attempt |

Step 2 must come before step 3: the function calls `claim_payment_reconcile_batch`,
which only the migration creates.

**Step 4, the secret (done 2026-11-30 07:17:10 UTC with exactly this statement).** Check by length first (never by value), then generate it
inside Postgres, the same method as the refund worker's (§28):

```sql
select length(secret_config->>'reconcile_trigger_secret')
  from public.integration_settings where provider_type = 'payment';

update public.integration_settings
   set secret_config = coalesce(secret_config, '{}'::jsonb)
       || jsonb_build_object('reconcile_trigger_secret',
                             encode(extensions.gen_random_bytes(32), 'hex'))
 where provider_type = 'payment'
   and coalesce(btrim(secret_config->>'reconcile_trigger_secret'), '') = '';
```

Saving the payment card in the console later does not remove it: the save merges
secret fields.

**Step 5, the dry run (done 2026-11-30 07:24:45 UTC: it claimed 0 attempts, because the only candidate is an unstamped attempt older than 24 hours, which the claim leaves alone).** The function reads and reports; a body without
`dry_run: false` changes nothing, not even the claim's throttle. It needs the
secret in `x-reconcile-secret`, so run it from a place that can read the row (the
Supabase SQL editor calling `net.http_post`, or a one-off Edge Function call from
a machine you trust), not from anywhere the secret would be typed into a shell
history. The method used, which keeps the secret inside Postgres: a `select net.http_post(url := '…/functions/v1/payment-reconcile', headers := jsonb_build_object('Content-Type', 'application/json', 'x-reconcile-secret', (select secret_config->>'reconcile_trigger_secret' from public.integration_settings where provider_type = 'payment')), body := '{"dry_run": true, "limit": 20}'::jsonb, timeout_milliseconds := 100000)`, which returns only a request id; then `select status_code, content from net._http_response where id = <that id>`. Read `counts` and `items`: for each attempt, its age, whether a payment id
is already on it, and what a live run would do. **Read the `confirm` lines before
step 6**: each is a paid order the sweep would create.

**Step 6, activation (done 2026-11-30 07:36:45 UTC with exactly this statement; check first that the driver can reach the function: the Vault secret `lazywait_sync_project_url` exists and points at this project, one enabled Moyasar row, a 64-character secret).**

```sql
select cron.alter_job(job_id := jobid, active := true)
  from cron.job where jobname = 'payment-reconcile-sweep';
```

To stop it: the same call with `active := false`.

**What you will see afterwards.** A payment found within 3 hours becomes an order as
if the webhook had arrived. A payment found later appears in the console card "Paid,
but no confirmed order" (critical, watchdog R17); open it and use Re-verify on the
receipt to create the order, or refund the payment by hand in Moyasar's dashboard
(`docs/PAYMENTS.md` §10). Nothing refunds automatically.

**Step 7 (optional): prove the catch path on purpose — DEFERRED 2026-11-30 on the
owner's word "skip it for now".** Nothing was changed. Why it exists: as of that day the
sweep had run 40+ times and claimed nothing, because the one real card payment
(SM-2026-000115) was confirmed by the webhook within a minute. So its Moyasar fetch,
`decideReconcile` and the confirm, flag and close paths have **never run on a real
attempt**; the first time will otherwise be a real customer's payment during an outage.
**Recommended once before card payments go live** (`RELEASE_CHECKLIST.md`).

The runbook, kept so it can be run as written (TEST mode only; one small pickup order,
which reaches the kitchen as a real ticket, so warn the branch):

| # | Who | Action |
| --- | --- | --- |
| 1 | agent, read-only | Snapshot: payment records, orders, sweep run count, and that no attempt is claimable (`claim_payment_reconcile_batch`'s rules). Go only if 0. |
| 2 | owner | Moyasar dashboard, **test** mode, Settings → Webhooks: disable the webhook, or stop it receiving `payment_paid` and `payment_captured`. Prefer that over deleting: a re-added webhook may need Moyasar's one-time verification code within 30 minutes (`docs/integrations/Moyasar_API_Reference.md` §6.3; the console shows the code). Note the time. |
| 3 | owner | In the app, as an account listed for test checkout (§60), place one cheap pickup item, pay online with `4111114005765430`. |
| 4 | owner | **Force-quit the app as soon as Moyasar shows success.** If it returns to the receipt, `payment-verify` confirms it and the test proves nothing about the sweep. |
| 5 | owner | Leave the app's checkout and the console's Re-verify alone for about 12 minutes: both would confirm it first. |
| 6 | the sweep | On the first tick after the attempt is 5 minutes old it claims it, reads the invoice, sees it paid inside the 3-hour window, and confirms it: 5-10 minutes after paying. |
| 7 | agent, read-only | Pass when: a `payment_reconcile_run` line with `claimed: 1, confirm: 1`; the attempt `paid` and linked to a new order that is `paid` and POS `synced`; the order created minutes, not seconds, after the payment; no `payment-webhook` or `payment-verify` call for it before that tick; no flag row, no duplicate record. `claimed: 0`, `unreadable` or `flag_late` is a fail to investigate. |
| 8 | owner | Turn the test webhook back on (or re-add it and enter its code). |
| 9 | agent, read-only | Confirm the webhook delivers again. |

If the sweep does not confirm it, the next open of checkout or a console Re-verify
confirms the payment as normal, so no money is left unaccounted for.

**Decisions made on 2026-11-30** (recommended settings, accepted by "build the H03
sweep"): the confirmation window is 3 hours; no new watchdog rule; one pull request.
Each is a constant or a rule you can change in a follow-up.

## 68. Staff two-step sign-in must be confirmed by another administrator (audit H01, item 5)

**Decided 2026-12-01:** admin and accountant require two-step sign-in (TOTP), and the authenticator must be one an administrator vouched for. Branch staff and the call centre stay password-only, as now.

**Why a second administrator has to confirm.** Supabase lets someone signed in with only a password enrol their *first* authenticator. So, for an admin or accountant without one, whoever learned the password first could set up their own authenticator and become a full administrator. After `20261203120000`:
- an admin or accountant has authority only when their one verified authenticator is the one recorded for them (`staff_mfa_pins`), by another administrator or by this migration;
- an extra authenticator on the account removes that authority until it is sorted out. An attacker's enrolment becomes a visible lockout instead of a silent takeover.

**What applying it changes, measured live 2026-12-01 (read-only):**

| Account | Before | After |
| --- | --- | --- |
| The one admin, one verified authenticator | admin | **admin**: the migration pins that authenticator, and refuses to apply if it cannot |
| Branch staff (2) and call centre (1) | password-only | unchanged |
| Any future admin or accountant | full authority after self-enrolling | the role, but **no authority** until another administrator confirms their authenticator |

Edge Functions that check `is_admin()` (for example `push-dispatch`, `payment-test-config`, `whatsapp-test-config`) get the stricter answer with no redeploy, because they ask Postgres.

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request | your word | the merged file hashes as recorded in `docs/MIGRATIONS.md` row 133 |
| 2 | Apply `20261203120000`, named by version | your word: "apply 20261203120000" | **Done 2026-12-02 04:52:54 UTC** (live `20261202045254`). `staff_mfa_pins` holds exactly the one admin, and that admin answers `is_admin()` true at AAL2 (read in a rolled-back transaction). The notice line is not surfaced by the tool. **Still yours:** open the console and change a setting, to confirm end to end |

**Adding an admin or accountant from now on:**
1. Grant the role in Settings › Staff access, as today.
2. The person signs in and sets up an authenticator. The console then shows "Waiting for an administrator to confirm your authenticator".
3. **Another** administrator checks with them directly (in person or by a call you trust), types a reason, and selects **Confirm authenticator** on their row.

The confirming administrator cannot be the same person: nobody can vouch for their own authenticator.

**While you are the only administrator,** step 3 needs a second administrator who does not exist yet. Either promote and confirm a second trusted administrator first, or add the pin by SQL as an owner action, after checking with the person, using the service role:

```sql
insert into public.staff_mfa_pins (user_id, factor_id, pinned_by)
select f.user_id, f.id, null
  from auth.mfa_factors f
 where f.user_id = '<their user id>' and f.status = 'verified' and f.factor_type = 'totp';
```

**If an administrator loses their phone** (break-glass, owner action):
1. In Supabase Auth, remove their old authenticator.
2. They sign in and set up a new one.
3. Another administrator confirms it. If there is no other administrator, insert the pin by SQL as above.

Removing the factor alone does not restore access. That is deliberate: it is exactly what an attacker would do.

**Not decided here:** whether branch staff and the call centre should also require two-step sign-in. You chose password-only for now. It would be a separate change to `is_branch_operator()`, `is_call_center()` and `is_ops_operator()`.

## 69. The POS queue is swept even when the sync worker cannot be reached (audit F-DELTA-07-002, item 2's residual)

**What it fixes.** If the POS integration's trigger secret is ever blank (or the integration row is missing, or the `lazywait_sync_project_url` vault secret is missing), nothing calls `lazywait-sync`, so nothing moved a queued order past its 10-minute deadline. Customers would sit on "sending to the branch" until the configuration was fixed, and then the whole backlog failed at once. After `20261204120000` the once-a-minute database job runs the same stale-order sweep itself whenever it cannot reach the worker. Nothing changes while the integration is configured normally.

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request | your word | the merged file hashes as recorded in `docs/MIGRATIONS.md` row 134 |
| 2 | Apply `20261204120000`, named by version | your word: "apply 20261204120000" — **done 2026-12-02 05:40:24 UTC** (live `20261202054024`; the next tick still invoked the worker, 200) | the driver's body hashes to the derived post-image and calls `lazywait_reap_without_worker()` on exactly four paths; the helper is not client-callable; the next cron tick still invokes the worker (the live trigger secret is set), so nothing is reaped in SQL |

**No deploy.** The worker's change is comments only; the deployed `lazywait-sync` already behaves as described.

**Not exercised live, by design:** the SQL reap itself, which only runs while the integration is misconfigured. Breaking the live configuration to watch it would leave real orders waiting. The local suite covers it.

## 70. Money-path residuals (audit item 10)

**Decided 2026-12-02:** a charged card order whose points balance fell for a reason the reservation does not see keeps its discount, and the shortfall is recorded for staff (`loyalty_redemption_shortfalls`). It is not refused: the payment has already been taken.

**What `20261205120000` changes:**
- a rare database collision while placing an order now raises an error, instead of returning an empty order;
- a card order whose menu item was deleted mid-checkout is still created, with the item's name and price but no menu link. It stops at the POS step for staff, instead of leaving a paid customer with no order;
- a customer who double-submits an order fully covered by points no longer sees a false "card payment still open" error.

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request | your word | the merged file hashes as recorded in `docs/MIGRATIONS.md` row 135 |
| 2 | Apply `20261205120000`, named by version | your word: "apply 20261205120000" — **done 2026-12-02 12:02:17 UTC** (live `20261202120217`; `place_order` now `5555a23d…`, the new baseline) | both bodies at their recorded post-images; **`place_order`'s money-path hash moves to `5555a23d…` (expected)**; `compute_order_snapshot` unchanged; grants `service_role` only |

**No deploy.** **Done:** nothing remains in this section. **Not exercised live:** every changed branch is a failure path (a collision, a deleted item, a race); triggering one in Production means a real order. The local suite covers them.

## 71. Account erasure waits for a card payment that can still arrive (audit F-DBM-04-003)

**What it fixes.** A customer who asked to delete their account while an old card checkout was still open, and then completed that payment, could be charged with no order and no record. The deletion job only waited for checkouts still in their 30-minute window. After this change, it also waits for an expired checkout whose payment can still be captured (up to 24 hours after its payment page closes).

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request | your word | the merged file hashes as recorded in `docs/MIGRATIONS.md` row 136 |
| 2 | Apply `20261206120000`, named by version | your word: "apply 20261206120000" — **done 2026-12-02 12:07:21 UTC** (live `20261202120721`) | `account_capturable_checkout_sessions` exists, `service_role` only, returns 0 for a random id |
| 3 | Deploy `account-delete-process` (**after step 2**) | your word — **done 2026-12-02 12:10:10 UTC** (version 15; read back identical; scheduled runs 200, no errors) | the deployed bundle read back byte-identical to the merged branch; the next scheduled run completes |

Deploying before applying holds every pending deletion until the apply. That fails closed: nothing is erased.

## 72. A card checkout left open no longer locks another account out (audit item 4)

**What it fixes.** The app saved the card checkout it was waiting on under one
key for the whole phone, and checked it before every order, cash included. A
customer who signed in after someone else left a card checkout open on the same
phone could not place any order until the app's data was cleared (audit H07).
The pointer is now one per account. Also in the same change:

- opening the checkout screen no longer reopens an old card payment page by
  itself unless its total is the one on screen (F-DELTA-08-001);
- a card checkout whose total changed says the card can be tried again in 30
  minutes, or paid by cash, instead of "check your details" (F-DELTA-10-003);
- the receipt says why Resend was refused once the branch has started the order
  (H13).

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request | your word | the merged tree equals the reviewed head |
| 2 | Deploy `payment-verify` and `payment-initiate` | your word — **done 2026-12-03**: `payment-verify` version 22 (05:18 UTC) and `payment-initiate` version 26 (05:25 UTC), from `b1c2f4e`, `verify_jwt` on as before; every file sent byte-identical to the merged branch (11 of 11 each, the full import closure) | each bundle read back identical to the merged branch; a not-found answer carries `code: 'session_not_found'`. **Optional for the app to work:** the app accepts the old sentence too, so this step only removes the dependency on English text. No other behaviour changes |
| 3 | The next EAS build carries the app half | your word for the build | the device checks in `docs/RELEASE_CHECKLIST.md` §7 for the shared phone, the screen-entry resume and the Resend refusal |

The two Arabic strings join §35's native-read list. Nothing in the database
changes; no migration.

## 73. A POS send that never connected tells the customer (audit item 6)

**What it fixes.** When the restaurant's POS could not be reached at all (DNS,
refused connection, TLS), or answered 429, the order was parked for a manual
resend, but the customer message the database queued for it was discarded
before sending (F-DELTA-09-001). The customer saw nothing until they opened the
receipt. Migration `20261207120000_pos_failed_matches_unscheduled_failed` lets
that message through. It changes one predicate and nothing else: no table, row
or grant, and the money path is untouched.

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request | your word | the merged tree equals the reviewed head |
| 2 | Apply `20261207120000` | your word, naming the version — **done 2026-12-03 07:35:15 UTC** (live `20261203073515`, history 181 → 182) | history +1; `pos_sync_status_matches` hashes (normalized) to `7e0b8433…`; one overload; `anon`/`authenticated` cannot execute it; money path unmoved (`5555a23d…` / `22e2d429…`). The file checks all of this itself and refuses to apply over an unexpected body |

No deploy and no app build: the worker change is comments only, and the push
copy for `pos_failed` already exists in both languages. Read live before
writing (2026-12-03): 0 orders in the affected state and 0 pending `pos_failed`
messages, so applying changes no one's queue.

## 74. A given-up order returns its points and coupon use (audit item 11, PG-15)

**Your decision, 2026-12-03:** when the system gives up on a paid order (the
branch never received it and the customer's resends are spent), its points and
coupon use come back at that moment. That includes a 0.00 order paid by points,
which gets no refund. Migration `20261208120000_order_give_up_returns` does it,
and also stops staff moving on a given-up order or one whose refund outcome is
unknown (lease expired). Cancelling stays open.

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request | your word | the merged tree equals the reviewed head |
| 2 | Apply `20261208120000` | your word, naming the version — **done 2026-12-03 08:19:32 UTC** (live `20261203081932`, history 182 → 183) | history +1; `orders.give_up_returned_at` exists; trigger `set_orders_refund_give_up_return` bound; post-images `63641b1b…` / `2143a994…`; money path unmoved (`5555a23d…` / `22e2d429…`). The file checks this itself |

No deploy and no app build. The "Your payment will be refunded automatically"
line a customer sees on a 0.00 order is still wrong for that case; fixing it is
an app string for a later build.

## 75. A card checkout reserves a limited coupon's use (audit F-X02-002)

**What it fixes.** A coupon limited to, say, 100 uses could be used more times
by card customers: the card checkout reserved nothing, and the payment adds the
use afterwards without checking the limit. Now an open card checkout holds the
use, a second checkout (card or cash) is refused "Coupon usage limit reached"
while it is held, and the hold is released when the checkout expires unpaid.
No coupon has a limit today, so nothing changes for anyone until one does.

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request | your word | the merged tree equals the reviewed head |
| 2 | Apply `20261209120000` | your word, naming the version — **done 2026-12-03 10:27:37 UTC** (live `20261203102737`, history 183 → 184; `place_order` now `389fede5…`) | history +1; `begin_checkout_session` post-image `efa423dc…`; **`place_order` `389fede5…`, the new money-path baseline**; `compute_order_snapshot` unmoved (`22e2d429…`). The file checks this itself |

No deploy and no app build.

## 76. Stuck orders that need nobody stop alarming (audit item 12)

**What it fixes.** An order the branch made by hand before it reached the POS
stayed a critical alert for ever, kept the Order Integrity card red, and nothing
in the console could end it. Now those orders are ignored automatically, an
administrator can press **Handled by hand** (Settings → Integrations → Lazywait
sync monitor) on any other stuck order and write what was done, and an order
waiting on POS verification raises a warning after 15 minutes. Nothing is stuck
today, so nothing changes until an order is.

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the migration pull request (#584) | your word | the merged tree equals the reviewed head |
| 2 | Apply `20261210120000` | your word, naming the version — **done 2026-12-03 11:16:23 UTC** (live `20261203111623`, history 184 → 185; the 11:18 watchdog run evaluated 19 rules) | history +1; post-images `1f5b6b51…` / `2c169398…` / `426726c4…`; `admin_mark_pos_handled_manually` present, `anon` cannot call it; money path unmoved (`389fede5…` / `22e2d429…`). The file checks this itself |
| 3 | Merge the console pull request (the **Handled by hand** button) | your word, after step 2 | the button appears on stuck orders in the sync monitor |

**The order is the rule, not a preference:** merging deploys the console, so
the button merges only once the function it calls exists. Steps 1 and 2 alone
already stop `order_progressed` orders alarming and turn on R19. No deploy and
no app build.

## 77. Job health, alert mail and sign-in codes report real failures (audit item 12)

**What it fixes.** The alert engine could fail on every run and its card stay
green; alert mail (which is ON in Production) could stop with no recipient, a
stopped dispatcher or failed sends and nothing would say so; and nothing watched
whether sign-in codes were being delivered. After this, each of those shows on
the Operations Health card and raises an alert. Sign-in codes read **failing**
at 5 or more failed codes that are at least half of those sent in 30 minutes
(your 2026-12-03 decision), **degraded** on any failure.

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request (#586) | your word — **done 2026-12-03** (`5c6b996`) | the merged tree equals the reviewed head |
| 2 | Apply `20261211120000` | your word, naming the version — **done 2026-12-06 05:04:24 UTC** (live `20261206050424`, history 185 → 186; 7 jobs healthy, email `healthy`, OTP `idle`) | history +1; post-images `3366078f…` / `3fe2f24c…`; the snapshot lists 7 jobs; OTP card `idle` or `healthy`, email card `healthy` (1 recipient, nothing waiting); money path unmoved. The file checks this itself |

The console figures ship with the merge and read nothing until the apply (the
cards show no delivery figures before it). No deploy and no app build. The new
Arabic card text is listed in §35.

## 78. Each order problem type gets its own alert, named in words (audit item 12)

**What it fixes.** All order-integrity problems shared one alert. While one
critical problem was open (say a failed refund), a different critical problem (a
double charge, a payment with no order) sent nothing: no notice, no email. After
this, each critical problem type has its own alert, so a new type opens a new
alert and notifies, and the notice names it, e.g. "Refund failed" / «فشل
الاسترداد». A second case of a type already open stays silent until the next
reminder, which shows the count (your 2026-12-06 decisions).

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request (#588) | your word — **done 2026-12-09** (`866b627`) | the merged tree equals the reviewed head |
| 2 | Apply `20261212120000` | your word, naming the version — **done 2026-12-09 07:44:17 UTC** (live `20261209074417`, history 186 → 187; no alert moved) | history +1; post-images `745f6cd4…` / `4eeb1253…` / `16c2809c…`; grants and money path unmoved; no alert opens (nothing is open today). The file checks this itself |

No deploy, no console change and no app build. The 19 Arabic problem names are
listed in §35.

## 79. The Retry refusal says what is true of a refund (audit item 12)

**What it fixes.** When a paid order's automatic refund had failed, the
console's Retry refused with "being refunded or has been refunded", which is
not true. It still refuses (your 2026-12-09 decision), and now says the refund
failed and is not confirmed, to check Moyasar and the "Refunds and payments
needing attention" card first, and to mark the order Handled by hand if the
branch makes it anyway. Refunded and in-progress refunds get their own true
sentence.

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request (#590) | your word — **done 2026-12-09** (`73f80c6`) | the merged tree equals the reviewed head |
| 2 | Apply `20261213120000` | your word, naming the version — **done 2026-12-09 08:05:16 UTC** (live `20261209080516`, history 187 → 188) | history +1; post-image `8565e5c9…`; grants and money path unmoved. The file checks this itself |

No deploy, no console change and no app build. English only (a staff console
message).

## 80. A stranger can no longer lock a customer out of sign-in for a day (audit item 13)

**What it fixes.** Anyone who knows a customer's number can request sign-in codes
for it, and our limit is per number. At 10 per day, ten requests locked the
customer out for most of a day. The daily cap is now 120 (5 per hour × 24), so the
worst case is about an hour after the attacker's last burst (your 2026-12-09
decision). The trade is cost: up to 120 paid WhatsApp messages per targeted number
per day. No migration.

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request | your word | **Done 2026-12-09:** #592, merged as `2c21f23` |
| 2 | Deploy `auth-send-sms-whatsapp` | your word | **Done 2026-12-09:** v13 → **v14**, `verify_jwt` false, ezbr `04be4710…`. `GET` 405 and an unsigned `POST` 401 `Invalid signature`, no code sent. Read-back compared by eye, not byte-verified (see below) |
| 3 | Deploy `whatsapp-send-otp` | your word | **Done 2026-12-09:** v13 → **v14**, `verify_jwt` true, ezbr `3acf40fe…`. `OPTIONS` 200, `POST` without a token 401 at the gateway. Read-back by eye |
| 4 | (Optional) Deploy `account-delete-request` and `whatsapp-test-config` | your word, each | **Done 2026-12-09:** `account-delete-request` v13 → **v14** (`verify_jwt` true, ezbr `c55f6847…`, all 8 files byte-identical by script); `whatsapp-test-config` v14 → **v15** (`verify_jwt` true, ezbr `27d39e2f…`, read-back by eye). Same probes, same answers |
| 5 | Read the sign-in code settings from the Supabase dashboard (audit F-X05-004) | you | Authentication → Providers → Phone: OTP length and expiry; Authentication → Rate Limits: SMS and verification limits. Paste them and they are recorded in `WHATSAPP_LOGIN.md` |

No app build. A deploy ships every change to that function's shared files since
its last deploy; the read-back is how that is checked.

**State after steps 1-4 (2026-12-09):** every function that sends a WhatsApp code
passes a daily cap of 120; none still passes 10. All four bundles were sent from
`2c21f23`. Before deploying `account-delete-request`, live v13 was diffed against
the repository: the cap and one comment in `_shared/accountDeletion.ts` were the
only differences. Three read-backs came back inline rather than as a file, so they
were compared by eye and are not byte-verified; each showed `maxPerDay: 120`. No
code was sent by any check. **Only step 5 remains.**

## 81. Administrators' direct edits leave an audit row; the role search shows who is who (audit item 14)

**What it fixes.** An administrator's direct change to an add-on price, a
branch's delivery fee or minimum order, a campaign, a loyalty multiplier, a
legal document, a home banner, a modifier group, a product's add-ons or another
person's profile recorded nobody. Now each writes a row in the admin audit
(values for prices, limits and flags; names only for text and personal data).
And a customer can no longer make their profile look like a staff candidate's
in the role and comp search: each result shows the phone, the sign-in email and
whether it is confirmed, and warns when the profile email is not the sign-in
email.

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | ✅ Merge the pull request (done 2026-12-09, #594 as `402ce46`) | your word | the merged tree equals the reviewed head; the console shows the new identity line (the sign-in part appears after step 2) |
| 2 | ✅ Apply `20261214120000` (done 2026-12-09 11:47:07 UTC, live `20261209114707`) | your word, naming the version | history +1; the file checks itself: one audit trigger on each of fourteen tables, the search post-image `cb12a74b…`, grants and money path unmoved |

**Both steps are done.** Read afterwards: history 189, fourteen audit triggers, the search post-image `cb12a74b…`, grants and money path unmoved, no audit row written by the apply, and the stored statement equal to the merged file (`docs/MIGRATIONS.md` §91). Only the native Arabic read of the identity line remains (§35).

No deploy and no app build. The Arabic on the identity line and warning is
engineering-drafted and has not had a native read (§35).

## 82. Edge Function imports are pinned (audit item 20)

**What it fixes.** 22 of the 25 deployed Edge Functions imported
`supabase-js` as `@2`, so each ran whatever 2.x was current when it was last
deployed, next to the service-role key. Two imported the mail library by URL
with no hash, next to the SMTP password. Now `supabase-js` is pinned to
2.120.0, CI checks every package and URL against a committed lock, and a new
gate refuses a floating import. Detail: `docs/DEPENDENCY_ADVISORIES.md` §9.

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request | your word | the merged tree equals the reviewed head; no live effect |
| 2 | Redeploy the 22 functions | your word, per function or per named group | each read back with `npm:@supabase/supabase-js@2.120.0` in every bundle file that imports it |

**Done so far.**
- ✅ Step 1: merged as #596 (`2786df5`), 2026-12-09.
- ✅ **Sign-in group, 2026-12-09**, on your word "deploy the sign-in group", each
  from the default branch at `2786df5` with `verify_jwt` unchanged:

  | Function | Version | `verify_jwt` | Files | ezbr |
  | --- | --- | --- | --- | --- |
  | `auth-send-sms-whatsapp` | v14 → **v15** | false | 7 | `5d89dafb…ed77` |
  | `whatsapp-send-otp` | v14 → **v15** | true | 7 | `aefc9c61…6479` |
  | `whatsapp-verify-otp` | v13 → **v14** | true | 7 | `e8613790…a638` |
  | `whatsapp-test-config` | v15 → **v16** | true | 8 | `dc501105…ac66` |
  | `whatsapp-webhook` | v14 → **v15** | false | 7 | `3f521dff…bfa1` |

  Each was read back and all 36 bundle files compared with the merged source by
  script: **byte-identical**. Every file that imports `supabase-js` reads
  `npm:@supabase/supabase-js@2.120.0`, and none still reads `@2`. Probes that
  send nothing: `auth-send-sms-whatsapp` answered a GET with its own hook-shaped
  405, and `whatsapp-webhook` answered a GET with no verify token with 403
  `forbidden`. No code was sent and no message was delivered. Before the
  deploy, each live bundle was compared with the merged source by eye: they
  differed only in the import lines, plus, for `whatsapp-verify-otp` (last
  deployed 18 November), the bundled `maxPerDay: 120` change, which it never
  reaches because it calls only `getOtpPepper`. So no behaviour changed beyond
  the `supabase-js` version, and which version the old bundles held is not
  recorded (`DEPENDENCY_ADVISORIES.md` §9).
- ✅ **Staff group, 2026-12-10**, on your word "deploy the staff group", from the
  default branch at `a28265f` (the function code is unchanged since `2786df5`):
  `staff-accounts` v13 → **v14**, `verify_jwt` true (unchanged), 7 files, ezbr
  `b5593f95…2f60`. Before the deploy, v13 was compared with the merged source
  by script: 6 of 7 files byte-identical, and `_shared/supabaseClient.ts`
  differed only in its import line (`@2` against `@2.120.0`). After it, all 7
  files read back **byte-identical** to the source. Probes that send nothing:
  a GET with no token answered 401 at the gateway, and OPTIONS answered 200.
  No account was listed, created, changed or deleted.
- ✅ **POS group, 2026-12-10**, on your word "deploy the POS group", each from
  the default branch at `68ea613` (function code unchanged since `2786df5`)
  with `verify_jwt` unchanged:

  | Function | Version | `verify_jwt` | Files | ezbr |
  | --- | --- | --- | --- | --- |
  | `lazywait-sync` | v31 → **v32** | false | 8 | `3065fc92…17b6` |
  | `lazywait-webhook` | v13 → **v14** | false | 7 | `87912828…dd6f` |
  | `lazywait-catalog` | v14 → **v15** | true | 7 | `f7ef5def…4b23` |

  All 22 bundle files read back **byte-identical** to the merged source, by
  script. Besides `_shared/supabaseClient.ts`, `_shared/secrets.ts` also
  imported `supabase-js` as `@2` in all three; both now read `@2.120.0`.
  What the replaced versions held, compared with the source before the deploy:
  - `lazywait-sync` v31: the code differed only in those two import lines; the
    rest was comment text in `index.ts` and `_shared/lazywait.ts`. No
    behaviour changed beyond the `supabase-js` version. (`CLAUDE.md` §7 records
    v27; v28 to v31 were deployed without a record here.)
  - `lazywait-webhook` v13 and `lazywait-catalog` v14 carried an older
    `_shared/lazywait.ts`, without the never-connected retry classification and
    the customer-note label. The webhook uses only `verifyWebhookSignature` from
    it, so its behaviour did not change; the catalog uses `lazywaitFetch` for
    its menu GETs, so a failed connection is now reported as `connect_failed`.
    Order creation runs only in `lazywait-sync`, which already had both.

  Probes that send nothing: `lazywait-webhook` answered a GET with no
  credentials with its own 405, and `lazywait-catalog` with 401 at the gateway.
  `lazywait-sync` was not called; its scheduled driver kept succeeding after
  the deploy, every call answering 200.
- ✅ **Account deletion group, 2026-12-10**, on your word "deploy the account
  deletion group", each from the default branch at `ea9d9c0` (function code
  unchanged since `2786df5`) with `verify_jwt` unchanged:

  | Function | Version | `verify_jwt` | Files | ezbr |
  | --- | --- | --- | --- | --- |
  | `account-delete-request` | v14 → **v15** | true | 8 | `92e4deea…1025` |
  | `account-delete-process` | v15 → **v16** | false | 5 | `9ee7f9ff…f946` |
  | `account-delete-scheduler` | v12 → **v13** | false | 3 | `e1fc8219…33da` |

  All 16 bundle files read back **byte-identical** to the merged source, by
  script. Before the deploy, each live bundle differed from the source only in
  its `supabase-js` import lines (`supabaseClient.ts`, plus `secrets.ts` and
  `whatsappSend.ts` in `account-delete-request`, and `handler.ts` in the
  scheduler); `account-delete-process/index.ts` also lost a trailing newline.
  No behaviour changed beyond the `supabase-js` version. Probes that send
  nothing: `account-delete-request` answered a GET with no token with 401 at the
  gateway, and `account-delete-scheduler` answered a GET with its own 405.
  `account-delete-process` was not called; the `account-deletion-processor`
  cron job kept succeeding after the deploy. No deletion request was filed or
  processed by these checks.
- ✅ **Push and mail group, 2026-12-10**, on your word "deploy the push and mail
  group", each from the default branch at `483f2dd` (function code unchanged
  since `2786df5`) with `verify_jwt` unchanged:

  | Function | Version | `verify_jwt` | Files | ezbr |
  | --- | --- | --- | --- | --- |
  | `push-dispatch` | v19 → **v20** | false | 8 | `e45f07c1…4ece` |
  | `admin-push-dispatch` | v10 → **v11** | false | 8 | `515cd33f…8348` |
  | `operations-alert-dispatch` | v13 → **v14** | false | 8 | `4602ff50…9c4f` |
  | `email-test-config` | v14 → **v15** | true | 8 | `8f052c78…8970` |

  All 32 bundle files read back **byte-identical** to the merged source, by
  script. Before the deploy, each live bundle differed from the source only in
  its `supabase-js` import lines (`_shared/supabaseClient.ts`, and
  `_shared/secrets.ts` in all but `admin-push-dispatch`); the mail library
  import (`denomailer@1.6.0`) was already the same. So no message, audience,
  recipient or timing changed. Nothing was sent to any of them: probes were
  GETs with no credentials (`push-dispatch`, `admin-push-dispatch` and
  `operations-alert-dispatch` answered their own 405, `email-test-config` 401
  at the gateway). The `admin-push-dispatch`, `operations-alert-dispatch` and
  `lazywait-sync` cron jobs kept succeeding afterwards, every call answering
  200. `CLAUDE.md` §7 records `push-dispatch` v15, `operations-alert-dispatch`
  v9 and `email-test-config` v10; the versions between those and the ones
  replaced here were deployed without a record in these documents.
- ✅ **Payment group, 2026-12-10**, on your §6 payment approval "deploy the
  payment group", then "deploy payment-webhook and payment-test-config" for the
  two held below; each from the default branch at `a33c735` (function code
  unchanged since `2786df5`) with `verify_jwt` unchanged:

  | Function | Version | `verify_jwt` | Files | ezbr |
  | --- | --- | --- | --- | --- |
  | `payment-initiate` | v26 → **v27** | true | 11 | `329e47bb…045c` |
  | `payment-verify` | v22 → **v23** | true | 11 | `699b9d08…c62a` |
  | `payment-webhook` | v25 → **v26** | false | 11 | `46c3afed…adef` |
  | `payment-test-config` | v22 → **v23** | true | 12 | `30d264e1…1f80` |
  | `payment-refund` | v14 → **v15** | false | 8 | `5198ddb3…3459` |
  | `payment-reconcile` | v5 → **v6** | false | 12 | `335f1b86…6946` |

  All 65 bundle files read back **byte-identical** to the merged source, by
  script. Each live bundle was compared with the source first, under a rule to
  stop on any difference other than a `supabase-js` import specifier or comment
  text. Four differed only in those imports. Two were held and deployed only
  on your second word:
  - `payment-webhook` v25: `_shared/moyasarVerify.ts` did not `export`
    `stampPaymentRef` (the source exports it for `payment-reconcile`); no
    behaviour change in this bundle.
  - `payment-test-config` v22: an older `_shared/moyasarVerify.ts`, without the
    `export` and without `siblingInvoiceReadFailure` (audit F-DELTA-07-001: only
    a 404 reads as "no such invoice"; 401, 403, 408 and 429 now retry). This
    function never calls `findAttemptForSiblingInvoice`, the only user of that
    rule, so its behaviour did not change. The live webhook already carried
    the fix before this deploy.

  Nothing was sent to any payment function and Moyasar was not called: probes
  were GETs with no credentials (401 at the gateway for `verify_jwt` true, the
  function's own 405 otherwise). The `payment-refund-worker` and
  `payment-reconcile-sweep` cron jobs kept succeeding afterwards. No payment
  key, secret or setting was touched.

**All 22 functions are redeployed with `supabase-js` pinned to 2.120.0.** Step 2
is complete.

**The 22, grouped as they were last approved:**
- **payment (each a §6 payment approval):** `payment-initiate`,
  `payment-verify`, `payment-webhook`, `payment-test-config`, `payment-refund`,
  `payment-reconcile`;
- **sign-in:** `auth-send-sms-whatsapp`, `whatsapp-send-otp`,
  `whatsapp-verify-otp`, `whatsapp-test-config`, `whatsapp-webhook`;
- **account deletion:** `account-delete-request`, `account-delete-process`,
  `account-delete-scheduler`;
- **POS:** `lazywait-sync`, `lazywait-webhook`, `lazywait-catalog`;
- **push and mail:** `push-dispatch`, `admin-push-dispatch`,
  `operations-alert-dispatch`, `email-test-config`;
- **staff:** `staff-accounts`.

`order-intake`, `payment-return` and `payment-admin-test-return` import neither
library and do not change.

**There is no deadline.** Nothing breaks before step 2: each function keeps the
version it bundled at its last deploy, and picks up the pin at its next one.
Doing them soon closes the gap; doing them with their next ordinary change
costs nothing extra. Every function's code is otherwise unchanged, so a redeploy
changes no behaviour unless the version it last bundled differs from 2.120.0,
which is not recorded anywhere (`DEPENDENCY_ADVISORIES.md` §9).

## 83. Delete the two unused phone-verification functions (2026-12-15)

**What it is.** On 2026-12-15 you decided to remove `whatsapp-send-otp` and
`whatsapp-verify-otp`. Neither had a caller: the Profile card that used them went
in 2026-09, and the admin console's test send calls `whatsapp-test-config`. The
pull request removes their source, their `supabase/config.toml` blocks and their
tests. **It does not delete them from Production**: both stay deployed until you
delete them (last recorded: `whatsapp-send-otp` v15, `whatsapp-verify-otp` v14,
2026-12-09, `verify_jwt` true). Detail: `docs/WHATSAPP_LOGIN.md` §9.

Deleting a deployed function is a §5 action, and the Supabase connector has no
delete, so this is a dashboard step, as `tap-admin-test-return` was (§47.6).

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request | your word | the merged tree has no `supabase/functions/whatsapp-send-otp/` or `whatsapp-verify-otp/`; no live effect |
| 2 | Supabase dashboard → Edge Functions → `whatsapp-send-otp` → Delete; then the same for `whatsapp-verify-otp` | you, in the dashboard | the Edge Functions list shows neither; a `POST` to each `…/functions/v1/<name>` URL answers **404**, while `whatsapp-test-config` and `auth-send-sms-whatsapp` still answer as before (no code sent) |

**Order.** Either order works: nothing in the repository calls either function.
The Profile card that did lost its entry point on 2026-08-13 (`99dc6dd`), so an
app built since then cannot reach them either; whether any installed binary
predates that was not checked. Merging first keeps the repository and Production
out of step for the shortest time.

**What stays.** No migration. `otp_challenges` and its challenge RPCs are still
used by `account-delete-request`. `mark_phone_verified()` has no caller left in
the repository; comp membership still binds at sign-in through
`handle_new_user` and `handle_auth_user_phone_confirmed`. Dropping any of these
is a separate decision.

## 84. The image URL rule refuses what it said it refused (audit F-DELTA-04-002)

**Status: DONE 2026-12-15.** Merged as #624 (`92fc875`) and applied at 10:52:06 UTC on the owner's word "apply 20261215120000" (live `20261215105206`, `docs/MIGRATIONS.md` §92). Nothing is left to do.

**What it fixes.** The database rule for product and banner image URLs let
through a URL with no host before its port (`https://:443/x.png`), a host
starting with a dot, and invisible characters (no-break spaces, zero-width and
right-to-left marks) that a person reading the URL cannot see. Now it refuses
them, whatever the database's locale. Nothing a customer sees changes; an
administrator saving such a URL gets the CHECK's refusal.

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request | your word | the merged tree equals the reviewed head; no live effect |
| 2 | Apply `20261215120000` | your word, naming the version | history +1; the file checks itself: the post-image `2b50266d…` (canonical form, see `docs/MIGRATIONS.md` §92), both image CHECKs re-added and validated, grants and money path unmoved |

**If step 2 refuses** with "existing rows would fail the stricter image URL
rule", nothing was changed: a stored image URL breaks the new rule. The message
gives a count per table, never the value; read those rows read-only, fix or
clear the URL in the console, then apply again.

**Inline apply.** The file writes its character list as `\u` escapes on
purpose. If the transport decodes them, the raw stored hash differs from §92's
and the canonical one does not; the file's own checks use the canonical one.

No deploy and no app build. An image URL with an IPv6 address as its host is
now refused; none is expected.

## 85. Native Arabic read of the staff console's new Arabic (audit item 24, batch B)

**Status: OPEN 2026-12-15. Read before the pull request merges.** Merging
deploys the staff console (CLAUDE.md §13), so every string below reaches
administrators the moment the pull request lands. Merge it only after the read,
or after recording here that the owner chose to merge first.

**What changed.** Screens of the staff console that showed English in the Arabic
console now follow its language (audit F-X14-005, F-X14-006): the staff sign-in
security screen (TOTP), the Order Integrity panel, the Lazywait sync monitor and
the integration cards (labels, buttons, messages, the LIVE-mode question). The
receipt's remaining English labels, the branch editor's ON/OFF chips and two
menu-table words were translated. Four other changes add Arabic: the category
delete confirmation names the points campaigns deleted with it
(F-DELTA-14-002); the menu import refuses an image cell the menu's own rule
would refuse (F-DELTA-04-003, F-DELTA-15-001); the loyalty summary writes its
rate with Latin digits (F-X14-011); and `docs/STAFF_MANUAL.md` describes the
import's image rule in both languages.

Every Arabic string here is engineering-drafted, written in Modern Standard
Arabic reusing the console's existing terms (الكاشير for the POS, المنيو,
التصنيف, الويب هوك). Staff-facing, not customer-facing: none of it is consent
or legal copy. Digits are Latin, as everywhere in the console. Codes shown as
stored (sync states such as `blocked`, rule codes, provider names, field values)
are not translated on purpose.

**How to read.** Tick a row when the Arabic is right. Where it is wrong, write
the correction in the row; the engineer changes the file named in the first
column. Points worth a native eye: «تم الاطلاع» for "acknowledged",
«إخفاء مؤقت» for "suppress", «عولج يدوياً» for "handled by hand", and whether
«مضبوط» reads as "configured".

### Staff sign-in security screen (`src/components/ops/opsStrings.ts`, `OPS_STRINGS.ar`)

| Key / location | English | Draft Arabic | Read |
| --- | --- | --- | --- |
| `mfaTitle` (`opsStrings.ts:56`) | Staff multi-factor authentication | المصادقة متعددة العوامل للموظفين | [ ] |
| `mfaIntro` (`opsStrings.ts:57`) | Admin and accountant access requires a TOTP authenticator and an AAL2 session. | يتطلب دخول المشرف والمحاسب تطبيق مصادقة (TOTP) وجلسة بمستوى AAL2. | [ ] |
| `mfaFailed` (`opsStrings.ts:58`) | MFA action failed | تعذّر إتمام خطوة المصادقة | [ ] |
| `mfaChecking` (`opsStrings.ts:59`) | Checking session assurance… | جارٍ التحقق من مستوى أمان الجلسة… | [ ] |
| `mfaSetupRequiredTitle` (`opsStrings.ts:60`) | Authenticator setup required | يلزم إعداد تطبيق المصادقة | [ ] |
| `mfaSetupRequiredBody` (`opsStrings.ts:61`) | Use an authenticator app such as 1Password, Google Authenticator, Microsoft Authenticator, or another TOTP-compatible app. | استخدم تطبيق مصادقة مثل 1Password أو Google Authenticator أو Microsoft Authenticator، أو أي تطبيق آخر يدعم TOTP. | [ ] |
| `mfaStartingSetup` (`opsStrings.ts:63`) | Starting setup… | جارٍ بدء الإعداد… | [ ] |
| `mfaSetUp` (`opsStrings.ts:64`) | Set up authenticator | إعداد تطبيق المصادقة | [ ] |
| `mfaScanPrompt` (`opsStrings.ts:65`) | Scan this QR code, then enter the current 6-digit code to finish enrollment. | امسح رمز QR هذا، ثم أدخل الرمز الحالي المكوّن من 6 أرقام لإكمال التسجيل. | [ ] |
| `mfaQrAlt` (`opsStrings.ts:66`) | TOTP authenticator QR code | رمز QR لتطبيق المصادقة (TOTP) | [ ] |
| `mfaManualKey` (`opsStrings.ts:67`) | Manual setup key | مفتاح الإعداد اليدوي | [ ] |
| `mfaAwaitTitle` (`opsStrings.ts:68`) | Waiting for an administrator to confirm your authenticator | بانتظار أن يؤكد أحد المشرفين تطبيق المصادقة لديك | [ ] |
| `mfaAwaitBody` (`opsStrings.ts:69`) | Your authenticator works, but admin and accountant access starts only after another administrator confirms it in Integrations › Staff Access. Contact them directly so they can check it is you, then select Check again. | تطبيق المصادقة لديك يعمل، لكن صلاحيات المشرف والمحاسب لا تبدأ إلا بعد أن يؤكده مشرف آخر من «الربط والتكاملات» › «صلاحيات الموظفين». تواصل معه مباشرة ليتأكد أنك صاحب الحساب، ثم اختر «تحقّق مرة أخرى». | [ ] |
| `mfaCheckAgain` (`opsStrings.ts:71`) | Check again | تحقّق مرة أخرى | [ ] |
| `mfaChallengePrompt` (`opsStrings.ts:72`) | Enter the current code from your authenticator app. | أدخل الرمز الحالي من تطبيق المصادقة. | [ ] |
| `mfaCodeLabel` (`opsStrings.ts:73`) | Authenticator code | رمز تطبيق المصادقة | [ ] |
| `mfaVerifying` (`opsStrings.ts:74`) | Verifying… | جارٍ التحقق… | [ ] |
| `mfaFinish` (`opsStrings.ts:75`) | Finish MFA setup | إكمال إعداد المصادقة | [ ] |
| `mfaVerify` (`opsStrings.ts:76`) | Verify and continue | تحقّق ومتابعة | [ ] |
| `mfaLostAccess` (`opsStrings.ts:77`) | Lost access to your authenticator? Sign out and use the organization’s account-recovery process. MFA is not bypassed from this screen. | فقدت الوصول إلى تطبيق المصادقة؟ سجّل الخروج واتبع إجراءات استعادة الحساب المعتمدة لدى المنشأة. لا يمكن تجاوز المصادقة من هذه الشاشة. | [ ] |
| `mfaEnterSixDigits` (`opsStrings.ts:79`) | Enter the 6-digit code from your authenticator app. | أدخل الرمز المكوّن من 6 أرقام من تطبيق المصادقة. | [ ] |
| `mfaNoFactor` (`opsStrings.ts:80`) | No authenticator factor is available. Start MFA setup again. | لا يوجد تطبيق مصادقة مسجَّل. ابدأ إعداد المصادقة من جديد. | [ ] |
| `mfaNoSetupCode` (`opsStrings.ts:81`) | Authenticator enrollment did not return a TOTP setup code. | لم يُرجع تسجيل تطبيق المصادقة رمز إعداد TOTP. | [ ] |
| `mfaNotAal2` (`opsStrings.ts:82`) | MFA verification completed but the session did not reach AAL2. | اكتمل التحقق، لكن الجلسة لم تبلغ مستوى AAL2. | [ ] |

### Order Integrity panel (`src/components/admin/adminLocales.ts`, `ADMIN_LOCALES.ar`)

| Key / location | English | Draft Arabic | Read |
| --- | --- | --- | --- |
| `integ_title` (`adminLocales.ts:351`) | Order Integrity Watchdog | مراقب سلامة الطلبات | [ ] |
| `integ_sub` (`adminLocales.ts`; reworded 2026-12-15, F-WAD-07-017: the v1 claim was dropped) | Observe-only — no automatic remediation. Unresolved incidents raise alerts in the Alerts inbox, which can also send them by email when external alert email is on. | للمراقبة فقط — لا إصلاح تلقائي. ترفع الحوادث غير المحلولة تنبيهات في «صندوق التنبيهات»، الذي قد يرسلها بالبريد أيضاً عند تفعيل البريد الخارجي للتنبيهات. | [ ] |
| `integ_refresh` (`adminLocales.ts:353`) | Refresh | تحديث | [ ] |
| `integ_load_failed` (`adminLocales.ts:354`) | Failed to load order integrity data | تعذّر تحميل بيانات سلامة الطلبات | [ ] |
| `integ_acknowledged_msg` (`adminLocales.ts:355`) | Incident acknowledged | تم تأكيد الاطلاع على الحادثة | [ ] |
| `integ_ack_failed` (`adminLocales.ts:356`) | Acknowledge failed | تعذّر تأكيد الاطلاع | [ ] |
| `integ_reason_required` (`adminLocales.ts:357`) | A suppression reason is required | يلزم ذكر سبب الإخفاء | [ ] |
| `integ_suppressed_msg` (`adminLocales.ts:358`) | Incident suppressed | تم إخفاء الحادثة مؤقتاً | [ ] |
| `integ_suppress_failed` (`adminLocales.ts:359`) | Suppress failed | تعذّر الإخفاء | [ ] |
| `integ_timeline_failed` (`adminLocales.ts:360`) | Failed to load timeline | تعذّر تحميل السجل الزمني | [ ] |
| `integ_affected` (`adminLocales.ts:361`) | Affected branches: | الفروع المتأثرة: | [ ] |
| `integ_footer` (`adminLocales.ts:362`) | Detection only. Investigate and remediate through the existing order / payment / Lazywait tools — this panel never creates, cancels, resends, refunds, or marks orders paid. | للرصد فقط. تحقّق من المشكلة وعالجها من أدوات الطلبات والدفع وLazywait الحالية — هذه اللوحة لا تُنشئ الطلبات ولا تلغيها ولا تعيد إرسالها ولا تسترد مبالغها ولا تعلّمها مدفوعة. | [ ] |
| `integ_severity` (`adminLocales.ts:364`) | Severity | الخطورة | [ ] |
| `integ_all_severities` (`adminLocales.ts:365`) | All severities | كل الدرجات | [ ] |
| `integ_sev_critical` (`adminLocales.ts:366`) | Critical | حرج | [ ] |
| `integ_sev_warning` (`adminLocales.ts:367`) | Warning | تحذير | [ ] |
| `integ_status` (`adminLocales.ts:368`) | Status | الحالة | [ ] |
| `integ_unresolved` (`adminLocales.ts:369`) | Unresolved (active) | غير محلولة (نشطة) | [ ] |
| `integ_all_statuses` (`adminLocales.ts:370`) | All statuses | كل الحالات | [ ] |
| `integ_st_open` (`adminLocales.ts:371`) | Open | قائمة | [ ] |
| `integ_st_acknowledged` (`adminLocales.ts:372`) | Acknowledged | تم الاطلاع | [ ] |
| `integ_st_suppressed` (`adminLocales.ts:373`) | Suppressed | مخفية مؤقتاً | [ ] |
| `integ_st_resolved` (`adminLocales.ts:374`) | Resolved | محلولة | [ ] |
| `integ_rule` (`adminLocales.ts:375`) | Rule | القاعدة | [ ] |
| `integ_all_rules` (`adminLocales.ts:376`) | All rules | كل القواعد | [ ] |
| `integ_overall` (`adminLocales.ts:377`) | Overall State | الحالة العامة | [ ] |
| `integ_cron_active` (`adminLocales.ts:378`) | cron active | الجدولة نشطة | [ ] |
| `integ_cron_inactive` (`adminLocales.ts:379`) | cron inactive | الجدولة متوقفة | [ ] |
| `integ_stranded` (`adminLocales.ts:380`) | stranded orders | طلبات عالقة | [ ] |
| `integ_dead_letter` (`adminLocales.ts:381`) | dead-letter | استُنفدت محاولاتها | [ ] |
| `integ_missing_mapping` (`adminLocales.ts:382`) | missing mapping | ربط ناقص | [ ] |
| `integ_oldest` (`adminLocales.ts:383`) | oldest | الأقدم | [ ] |
| `integ_list_sep` (`adminLocales.ts:384`) | ,  | ،  | [ ] |
| `integ_open_critical` (`adminLocales.ts:385`) | Open Critical | حرجة قائمة | [ ] |
| `integ_open_warning` (`adminLocales.ts:386`) | Open Warning | تحذيرات قائمة | [ ] |
| `integ_ack_short` (`adminLocales.ts:387`) | ack | تم الاطلاع | [ ] |
| `integ_suppressed_short` (`adminLocales.ts:388`) | suppressed | مخفية | [ ] |
| `integ_last_scan` (`adminLocales.ts:389`) | Last Scan | آخر فحص | [ ] |
| `integ_ago` (`adminLocales.ts:390`) | {age} ago | منذ {age} | [ ] |
| `integ_24h` (`adminLocales.ts:391`) | 24h | آخر 24 ساعة | [ ] |
| `integ_col_rule` (`adminLocales.ts:392`) | Rule | القاعدة | [ ] |
| `integ_col_sev` (`adminLocales.ts:393`) | Sev | الخطورة | [ ] |
| `integ_col_status` (`adminLocales.ts:394`) | Status | الحالة | [ ] |
| `integ_col_order` (`adminLocales.ts:395`) | Order | الطلب | [ ] |
| `integ_col_branch` (`adminLocales.ts:396`) | Branch | الفرع | [ ] |
| `integ_col_last_seen` (`adminLocales.ts:397`) | Last seen | آخر رصد | [ ] |
| `integ_col_occ` (`adminLocales.ts:398`) | Occ | التكرار | [ ] |
| `integ_none` (`adminLocales.ts:399`) | No incidents match the current filters. | لا توجد حوادث تطابق عوامل التصفية الحالية. | [ ] |
| `integ_timeline` (`adminLocales.ts:400`) | Timeline | السجل الزمني | [ ] |
| `integ_ack_btn` (`adminLocales.ts:401`) | Ack | تأكيد الاطلاع | [ ] |
| `integ_suppress_btn` (`adminLocales.ts:402`) | Suppress | إخفاء مؤقت | [ ] |
| `integ_reason` (`adminLocales.ts:403`) | Reason | السبب | [ ] |
| `integ_reason_ph` (`adminLocales.ts:404`) | Why is this being hidden? | لماذا تُخفى هذه الحادثة؟ | [ ] |
| `integ_hours` (`adminLocales.ts:405`) | For (hours) | المدة (بالساعات) | [ ] |
| `integ_confirm_suppress` (`adminLocales.ts:406`) | Confirm suppress | تأكيد الإخفاء | [ ] |
| `integ_loading_timeline` (`adminLocales.ts:407`) | Loading timeline… | جارٍ تحميل السجل الزمني… | [ ] |

### Lazywait sync monitor (`adminLocales.ts` and `src/lib/lazywaitRequeue.ts`)

| Key / location | English | Draft Arabic | Read |
| --- | --- | --- | --- |
| `lw_title` (`adminLocales.ts:409`) | Lazywait POS — Sync Monitor | كاشير Lazywait — مراقبة المزامنة | [ ] |
| `lw_sub` (`adminLocales.ts:410`) | Catalog id mapping + per-order sync status & retry | ربط معرّفات الكتالوج، وحالة مزامنة كل طلب وإعادة المحاولة | [ ] |
| `lw_refresh` (`adminLocales.ts:411`) | Refresh | تحديث | [ ] |
| `lw_load_failed` (`adminLocales.ts:412`) | Failed to load Lazywait status | تعذّر تحميل حالة Lazywait | [ ] |
| `lw_requeued` (`adminLocales.ts:413`) | Order re-queued for Lazywait sync | أُعيد الطلب إلى قائمة المزامنة مع Lazywait | [ ] |
| `lw_retry_failed` (`adminLocales.ts:414`) | Retry failed | تعذّرت إعادة المحاولة | [ ] |
| `lw_handled_prompt` (`adminLocales.ts:415`) | Handled by hand / verified in POS. Say what was done (3 to 500 characters). It is kept in the admin audit log, and this order will never be sent to the POS again. | عولج يدوياً / تم التحقق منه في الكاشير. اذكر ما الذي تم (من 3 إلى 500 حرف). يُحفظ ذلك في سجل تدقيق المشرف، ولن يُرسَل هذا الطلب إلى الكاشير مرة أخرى أبداً. | [ ] |
| `lw_already_handled` (`adminLocales.ts:417`) | Already marked handled by hand | سبق تعليمه كمعالَج يدوياً | [ ] |
| `lw_marked_handled` (`adminLocales.ts:418`) | Marked handled by hand. Its alerts clear after the next two watchdog scans. | عُلِّم كمعالَج يدوياً. تزول تنبيهاته بعد الفحصين التاليين للمراقب. | [ ] |
| `lw_mark_failed` (`adminLocales.ts:419`) | Could not mark the order handled | تعذّر تعليم الطلب كمعالَج | [ ] |
| `lw_recent` (`adminLocales.ts:420`) | Recent Order Sync | آخر مزامنات الطلبات | [ ] |
| `lw_none` (`adminLocales.ts:421`) | No orders queued for Lazywait sync yet. | لا توجد طلبات في قائمة المزامنة مع Lazywait بعد. | [ ] |
| `lw_col_order` (`adminLocales.ts:422`) | Order | الطلب | [ ] |
| `lw_col_state` (`adminLocales.ts:423`) | State | الحالة | [ ] |
| `lw_col_ref` (`adminLocales.ts:424`) | POS Ref / # | مرجع الكاشير / الرقم | [ ] |
| `lw_col_attempts` (`adminLocales.ts:425`) | Attempts | المحاولات | [ ] |
| `lw_col_reason` (`adminLocales.ts:426`) | Reason / Error | السبب / الخطأ | [ ] |
| `lw_ok` (`adminLocales.ts:427`) | OK | سليم | [ ] |
| `lw_no_usable_ref` (`adminLocales.ts:428`) | synced without usable POS ref — verify | مُزامَن دون مرجع كاشير صالح — تحقّق منه | [ ] |
| `lw_retry` (`adminLocales.ts:429`) | Retry | إعادة المحاولة | [ ] |
| `lw_handled_btn` (`adminLocales.ts:430`) | Handled by hand | عولج يدوياً | [ ] |
| `lw_footer` (`adminLocales.ts:431`) | Delivery orders sync like pickup. The destination is sent as `delivery_address` and repeated in the ticket note; an order with no usable address is held as `missing_delivery_address`. Blocked = missing mapping or config; dead-letter = exhausted retries. Configure credentials in the Lazywait card above. Handled by hand ends a stuck order's alerts once the branch has it (made by hand, or found in the POS); it never sends the order. | تُزامَن طلبات التوصيل مثل طلبات الاستلام. يُرسَل العنوان في الحقل `delivery_address` ويتكرر في ملاحظة التذكرة، ويُحتجز الطلب الذي ليس له عنوان صالح بالسبب `missing_delivery_address`. الحالة blocked تعني ربطاً أو إعداداً ناقصاً، والحالة dead_letter تعني استنفاد محاولات الإعادة. اضبط بيانات الاعتماد في بطاقة Lazywait أعلاه. «عولج يدوياً» يُنهي تنبيهات الطلب العالق بعد أن يتسلّمه الفرع (أُعدّ يدوياً أو وُجد في الكاشير)، ولا يُرسل الطلب أبداً. | [ ] |
| `requeueEligibilityMessage` `deadline_expired` (`lazywaitRequeue.ts:108`) | Automatic POS retry window has expired. Verify the order manually. | انتهت مهلة إعادة المحاولة التلقائية مع الكاشير. تحقّق من الطلب يدوياً. | [ ] |
| `requeueEligibilityMessage` `confirmation_required` (`lazywaitRequeue.ts:109`) | Needs manual verification; automatic retry is disabled. | يحتاج إلى تحقق يدوي؛ إعادة المحاولة التلقائية معطّلة. | [ ] |
| `requeueEligibilityMessage` `already_synced` (`lazywaitRequeue.ts:110`) | Already has a usable POS reference / synced; never resend. | لديه مرجع كاشير صالح / تمت مزامنته؛ لا تُعد إرساله أبداً. | [ ] |
| `requeueEligibilityMessage` `ref_present_unverified` (`lazywaitRequeue.ts:111`) | An existing POS reference marker requires manual verification; automatic resend is disabled. | يوجد مؤشر لمرجع كاشير سابق يحتاج إلى تحقق يدوي؛ إعادة الإرسال التلقائية معطّلة. | [ ] |
| `requeueEligibilityMessage` `may_have_sent` (`lazywaitRequeue.ts:113`) | Create Order may already have been sent; verify manually. | ربما أُرسل طلب الإنشاء إلى الكاشير مسبقاً؛ تحقّق يدوياً. | [ ] |
| `requeueEligibilityMessage` `attempt_limit_reached` (`lazywaitRequeue.ts:114`) | Maximum POS retry attempts reached. Verify manually. | بلغ الطلب الحد الأقصى لمحاولات الإعادة مع الكاشير. تحقّق يدوياً. | [ ] |
| `requeueEligibilityMessage` `not_retryable` (`lazywaitRequeue.ts:115`) | Not in a safe, retryable state. | الطلب ليس في حالة آمنة لإعادة المحاولة. | [ ] |

### Integration cards (`adminLocales.ts` and `src/components/admin/IntegrationCard.tsx`)

| Key / location | English | Draft Arabic | Read |
| --- | --- | --- | --- |
| `card_provider` (`adminLocales.ts:434`) | Provider | المزوّد | [ ] |
| `card_yes` (`adminLocales.ts:435`) | Yes | نعم | [ ] |
| `card_no` (`adminLocales.ts:436`) | No | لا | [ ] |
| `card_configured` (`adminLocales.ts:437`) | configured | مضبوط | [ ] |
| `card_secret_keep` (`adminLocales.ts:438`) | •••••••• (leave blank to keep) | •••••••• (اتركه فارغاً للإبقاء عليه) | [ ] |
| `card_secret_unset` (`adminLocales.ts:439`) | not set — enter to configure | غير مضبوط — أدخله للضبط | [ ] |
| `card_secrets_note` (`adminLocales.ts:440`) | Secrets are stored server-side and never returned to the browser. Leave blank to keep the saved value. | تُحفظ الأسرار على الخادم ولا تُعاد إلى المتصفح أبداً. اترك الحقل فارغاً للإبقاء على القيمة المحفوظة. | [ ] |
| `card_enable` (`adminLocales.ts:442`) | Enable this integration | تفعيل هذا التكامل | [ ] |
| `card_save` (`adminLocales.ts:443`) | Save | حفظ | [ ] |
| `card_saved` (`adminLocales.ts:444`) | Saved securely | تم الحفظ بأمان | [ ] |
| `card_save_failed` (`adminLocales.ts:445`) | Save failed | تعذّر الحفظ | [ ] |
| `card_enabled` (`adminLocales.ts:446`) | ENABLED | مفعّل | [ ] |
| `card_disabled` (`adminLocales.ts:447`) | DISABLED | معطّل | [ ] |
| `card_live_confirm` (`adminLocales.ts:448`) | Switch Moyasar to LIVE mode? Real customer payments will be processed. Make sure the LIVE secret key and the LIVE webhook secret token are configured. | تحويل Moyasar إلى الوضع المباشر (LIVE)؟ ستُعالَج مدفوعات حقيقية من العملاء. تأكد من ضبط المفتاح السري المباشر ورمز الويب هوك السري المباشر. | [ ] |
| title (`IntegrationCard.tsx:52`) | Payment Gateway | بوابة الدفع | [ ] |
| subtitle (`IntegrationCard.tsx:54`) | Moyasar hosted checkout. It offers the methods enabled on the Moyasar account (mada, Visa/Mastercard, Apple Pay). Secrets server-side only. Set TEST mode first — switching to LIVE asks for confirmation. | دفع Moyasar عبر صفحة الدفع المستضافة. تُعرَض طرق الدفع المفعّلة في حساب Moyasar (مدى، وفيزا/ماستركارد، وApple Pay). الأسرار على الخادم فقط. ابدأ بالوضع التجريبي (TEST)، والتحويل إلى الوضع المباشر (LIVE) يطلب تأكيداً. | [ ] |
| title (`IntegrationCard.tsx:85`) | SMS / OTP Gateway | بوابة الرسائل النصية / رمز التحقق | [ ] |
| subtitle (`IntegrationCard.tsx:87`) | Transactional SMS provider — stored only, not activated yet | مزوّد الرسائل النصية التشغيلية — يُحفظ فقط ولم يُفعَّل بعد | [ ] |
| title (`IntegrationCard.tsx:95`) | Push Notifications | الإشعارات الفورية | [ ] |
| subtitle (`IntegrationCard.tsx:97`) | Expo Push sender (push-dispatch). EAS credentials are configured (iOS APNs + Android FCM V1). Enabling this starts real delivery to opted-in devices on a build that ships the notifications plugin — see docs/OWNER_ACTIONS.md §10 | مُرسِل Expo Push (push-dispatch). بيانات اعتماد EAS مضبوطة (APNs لنظام iOS وFCM V1 لنظام Android). تفعيل هذا يبدأ إرسالاً حقيقياً إلى الأجهزة التي وافقت على الإشعارات، في أي إصدار من التطبيق يتضمن إضافة الإشعارات — انظر docs/OWNER_ACTIONS.md §10 | [ ] |
| title (`IntegrationCard.tsx:108`) | Lazywait POS | كاشير Lazywait | [ ] |
| subtitle (`IntegrationCard.tsx:110`) | POS order sync — server-side only. Secrets never leave the server. | مزامنة الطلبات مع الكاشير — على الخادم فقط. الأسرار لا تغادر الخادم أبداً. | [ ] |
| title (`IntegrationCard.tsx:131`) | Email Server (SMTP) | خادم البريد (SMTP) | [ ] |
| subtitle (`IntegrationCard.tsx:133`) | Transactional email (receipts / notifications) — server-side only. Password never leaves the server. | البريد التشغيلي (الإيصالات / الإشعارات) — على الخادم فقط. كلمة المرور لا تغادر الخادم أبداً. | [ ] |
| title (`IntegrationCard.tsx:151`) | WhatsApp OTP (Meta Cloud API) | التحقق عبر واتساب (Meta Cloud API) | [ ] |
| subtitle (`IntegrationCard.tsx:153`) | Customer login + phone verification via WhatsApp — server-side only. Tokens never leave the server. | تسجيل دخول العملاء والتحقق من الجوال عبر واتساب — على الخادم فقط. الرموز لا تغادر الخادم أبداً. | [ ] |
| `mode` label (`IntegrationCard.tsx:67`) | Mode (test / live) | الوضع (test / live) | [ ] |
| `currency` label (`IntegrationCard.tsx:68`) | Currency | العملة | [ ] |
| `invoice_expiry_minutes` label (`IntegrationCard.tsx:69`) | Invoice expiry (minutes, 5–60) | مدة صلاحية الفاتورة (بالدقائق، 5–60) | [ ] |
| `moyasar_test_publishable_key` label (`IntegrationCard.tsx:70`) | Test Publishable Key (pk_test_…) | المفتاح العام التجريبي (pk_test_…) | [ ] |
| `moyasar_live_publishable_key` label (`IntegrationCard.tsx:71`) | Live Publishable Key (pk_live_…) | المفتاح العام المباشر (pk_live_…) | [ ] |
| `moyasar_test_secret_key` label (`IntegrationCard.tsx:74`) | Test Secret Key (sk_test_…) | المفتاح السري التجريبي (sk_test_…) | [ ] |
| `moyasar_live_secret_key` label (`IntegrationCard.tsx:75`) | Live Secret Key (sk_live_…) | المفتاح السري المباشر (sk_live_…) | [ ] |
| `moyasar_test_webhook_secret_token` label (`IntegrationCard.tsx:79`) | Test Webhook Secret Token | رمز الويب هوك السري التجريبي | [ ] |
| `moyasar_live_webhook_secret_token` label (`IntegrationCard.tsx:80`) | Live Webhook Secret Token | رمز الويب هوك السري المباشر | [ ] |
| `sender_id` label (`IntegrationCard.tsx:90`) | Approved Sender ID | اسم المرسل المعتمد | [ ] |
| `api_key` label (`IntegrationCard.tsx:91`) | API Key | مفتاح API | [ ] |
| `base_url` label (`IntegrationCard.tsx:121`) | API Base URL | عنوان API الأساسي | [ ] |
| `client_id` label (`IntegrationCard.tsx:122`) | Client ID | معرّف العميل (Client ID) | [ ] |
| `api_token` label (`IntegrationCard.tsx:125`) | API Token (lw_live_…) | رمز API (lw_live_…) | [ ] |
| `webhook_secret` label (`IntegrationCard.tsx:126`) | Webhook Secret | سر الويب هوك | [ ] |
| `host` label (`IntegrationCard.tsx:137`) | SMTP Host | خادم SMTP (Host) | [ ] |
| `port` label (`IntegrationCard.tsx:138`) | SMTP Port | منفذ SMTP | [ ] |
| `secure` label (`IntegrationCard.tsx:139`) | Use TLS/SSL | استخدام TLS/SSL | [ ] |
| `username` label (`IntegrationCard.tsx:140`) | SMTP Username | اسم مستخدم SMTP | [ ] |
| `from_email` label (`IntegrationCard.tsx:141`) | From Email | بريد المُرسِل | [ ] |
| `from_name` label (`IntegrationCard.tsx:142`) | From Name | اسم المُرسِل | [ ] |
| `reply_to` label (`IntegrationCard.tsx:143`) | Reply-To Email (optional) | بريد الرد (اختياري) | [ ] |
| `password` label (`IntegrationCard.tsx:146`) | SMTP Password | كلمة مرور SMTP | [ ] |
| `graph_api_version` label (`IntegrationCard.tsx:157`) | Graph API Version | إصدار Graph API | [ ] |
| `phone_number_id` label (`IntegrationCard.tsx:158`) | Phone Number ID | معرّف رقم الهاتف (Phone Number ID) | [ ] |
| `business_account_id` label (`IntegrationCard.tsx:159`) | Business Account ID (optional) | معرّف حساب الأعمال (اختياري) | [ ] |
| `otp_template_name_en` label (`IntegrationCard.tsx:160`) | OTP Template Name (EN) | اسم قالب رمز التحقق (الإنجليزي) | [ ] |
| `otp_template_language_en` label (`IntegrationCard.tsx:161`) | OTP Template Language (EN) | لغة قالب رمز التحقق (الإنجليزي) | [ ] |
| `otp_template_name_ar` label (`IntegrationCard.tsx:162`) | OTP Template Name (AR) | اسم قالب رمز التحقق (العربي) | [ ] |
| `otp_template_language_ar` label (`IntegrationCard.tsx:163`) | OTP Template Language (AR) | لغة قالب رمز التحقق (العربي) | [ ] |
| `otp_template_has_copy_button` label (`IntegrationCard.tsx:164`) | Template has copy-code button | القالب يحتوي زر نسخ الرمز | [ ] |
| `whatsapp_login_enabled` label (`IntegrationCard.tsx:165`) | Enable WhatsApp customer LOGIN (Send SMS Hook) | تفعيل تسجيل دخول العملاء عبر واتساب (Send SMS Hook) | [ ] |
| `otp_default_language` label (`IntegrationCard.tsx:166`) | Login OTP default language (en/ar) | اللغة الافتراضية لرمز الدخول (en/ar) | [ ] |
| `access_token` label (`IntegrationCard.tsx:169`) | Access Token | رمز الوصول (Access Token) | [ ] |
| `app_secret` label (`IntegrationCard.tsx:170`) | App Secret (webhook signature) | سر التطبيق (توقيع الويب هوك) | [ ] |
| `webhook_verify_token` label (`IntegrationCard.tsx:171`) | Webhook Verify Token | رمز التحقق من الويب هوك | [ ] |
| `send_sms_hook_secret` label (`IntegrationCard.tsx:172`) | Send SMS Hook Secret (v1,whsec_…) | سر Send SMS Hook (v1,whsec_…) | [ ] |

### Other console strings

| Key / location | English | Draft Arabic | Read |
| --- | --- | --- | --- |
| `deleteCategoryConfirmMessage`, added sentence (`src/lib/confirmCopy.ts:77`) | Any points campaign for it is deleted too. This cannot be undone. | وسيتم أيضاً حذف أي حملة نقاط مرتبطة بها، ولا يمكن التراجع عن ذلك. | [ ] |
| loyalty summary rate line (`src/lib/loyaltyRulesSummary.ts:77`), digit changed only | Customers earn N point(s) per 1 SAR, … | … نقطة لكل 1 ريال … (was «لكل ١ ريال») | [ ] |
| `MENU_CSV_TEXT.badImage` (`src/utils/calculations.ts:383`) | Row N was skipped: its image cell is not an https image address the menu accepts: "…". Use a full address that starts with https:// and has no spaces, or leave the cell empty. | تم تخطي الصف N: خلية الصورة ليست عنوان صورة https يقبله المنيو: "…". اكتب عنواناً كاملاً يبدأ بـ https:// وبلا مسافات، أو اترك الخلية فارغة. | [ ] |
| `importImageRefusal` (`src/utils/calculations.ts:415`) | Nothing was imported: N product(s) have an image that is not an https image address the menu accepts (names). Correct or empty the image cell, then parse and import the sheet again. | لم يُستورد أي شيء: صورة N من المنتجات ليست عنوان صورة https يقبله المنيو (names). صحّح خلية الصورة أو أفرغها، ثم افحص الجدول واستورده من جديد. | [ ] |
| import refused note (`src/components/admin/MenuManagementPanel.tsx:344`) | Nothing was imported. See the message above. | لم يُستورد أي شيء. انظر الرسالة أعلاه. | [ ] |
| products table heading (`MenuManagementPanel.tsx:449`) | Photo | الصورة | [ ] |
| product with no category (`MenuManagementPanel.tsx:508`) | No Category | بلا تصنيف | [ ] |
| receipt label (`src/components/admin/view/orders/OrderReceiptModal.tsx:194`) | Customer | العميل | [ ] |
| receipt label (`OrderReceiptModal.tsx:197`) | Phone | رقم الجوال | [ ] |
| receipt label (`OrderReceiptModal.tsx:278`) | Subtotal | المجموع الفرعي | [ ] |
| receipt label (`OrderReceiptModal.tsx:284`) | Delivery Fee | رسوم التوصيل | [ ] |
| receipt label (`OrderReceiptModal.tsx:306`) | Grand Total (VAT Inclusive) | الإجمالي (شامل ضريبة القيمة المضافة) | [ ] |
| receipt label (`OrderReceiptModal.tsx:321`) | Payment method | طريقة الدفع | [ ] |
| receipt label (`OrderReceiptModal.tsx:324`) | Payment status | حالة الدفع | [ ] |
| receipt label (`OrderReceiptModal.tsx:332`) | POS sync status | حالة المزامنة مع الكاشير | [ ] |
| receipt label (`OrderReceiptModal.tsx:336`) | Reason | السبب | [ ] |
| branch editor chip (`src/components/admin/BranchEditModal.tsx:252-254`) | Delivery · ON · OFF | التوصيل · مفعّل · معطّل | [ ] |
| branch editor chip (`BranchEditModal.tsx:260-262`) | Pickup · ON · OFF | الاستلام · مفعّل · معطّل | [ ] |
| branch editor chip (`BranchEditModal.tsx:268-270`) | Open · ON · OFF | الفرع · مفتوح · مغلق | [ ] |
| `docs/STAFF_MANUAL.md`, menu import step 5 (Arabic half) | An image is a full address that starts with `https://` … import again. | الصورة عنوان كامل يبدأ بـ `https://` … ثم استورد من جديد. | [ ] |

No deploy beyond the console's own, no migration and no app build. Nothing a
customer sees changes.

## 86. Native Arabic read of the staff console's new Arabic (audit item 24, batch D)

**Status: OPEN 2026-12-15. Read before the pull request merges.** Merging
deploys the staff console (CLAUDE.md §13), so every string below reaches
administrators the moment the pull request lands. Merge it only after the read,
or after recording here that the owner chose to merge first.

**What changed.** The console screens that were still English in the Arabic
console now follow its language (audit F-X14-005, F-X14-006): the Lazywait
catalog mapping under the sync monitor, the payment details in the order
receipt, the menu editor's add/edit product and category forms (with the
categories table and the CSV preview), four CSV import row messages that were
English only, the receipt's order-status choices, two Loyalty labels, and two
screen-reader-only texts. Nothing the screens do changed.

Every Arabic string here is engineering-drafted, written in Modern Standard
Arabic reusing the console's existing terms (الكاشير for the POS, المنيو,
التصنيف, المنتج, مزامنة, محتجز for `blocked`). Staff-facing, not
customer-facing: none of it is consent or legal copy. Digits are Latin, as
everywhere in the console. Names and ids from Lazywait and the menu, match
codes behind the labels, payment statuses and the LIVE/TEST badge are shown as
stored on purpose. `{time}`, `{n}`, `{entity}`, `{name}`, `{id}`,
`{products}`, `{categories}`, `{created}` and `{updated}` are filled in by
the console. `lwm_footer_1` and `lwm_footer_2` are one paragraph read with the
bold button names between them: «**استيراد إلى التطبيق** يجعل Lazywait … أما
الربط الفردي عبر **تأكيد** أدناه فيربط …».

**How to read.** Tick a row when the Arabic is right. Where it is wrong, write
the correction in the row; the engineer changes the file named in the first
column. Points worth a native eye: «سحب» for "pull", «ربط» for "mapping",
«محتجزة» for "blocked", «مجموعات الإضافات» for modifier groups, and
«جاهز (جرس الكاشير)» for "Ready (POS Buzzer)".

### Lazywait catalog mapping (`src/components/admin/adminLocales.ts`, `ADMIN_LOCALES.ar`)

| Key / location | English | Draft Arabic | Read |
| --- | --- | --- | --- |
| `lwm_title` (`adminLocales.ts:497`) | Catalog Mapping | ربط الكتالوج | [ ] |
| `lwm_last_pull` (`adminLocales.ts:498`) | Last pull {time} | آخر سحب {time} | [ ] |
| `lwm_not_pulled` (`adminLocales.ts:499`) | Not pulled yet | لم يُسحب بعد | [ ] |
| `lwm_pull_btn` (`adminLocales.ts:500`) | Pull from Lazywait | سحب من Lazywait | [ ] |
| `lwm_import_btn` (`adminLocales.ts:501`) | Import to App | استيراد إلى التطبيق | [ ] |
| `lwm_load_failed` (`adminLocales.ts:502`) | Failed to load catalog mapping | تعذّر تحميل ربط الكتالوج | [ ] |
| `lwm_pull_error` (`adminLocales.ts:503`) | Catalog pull failed — see endpoint errors below. | تعذّر سحب الكتالوج — راجع أخطاء الواجهات أدناه. | [ ] |
| `lwm_pulled` (`adminLocales.ts:504`) | Pulled Lazywait catalog ({n} records) | تم سحب كتالوج Lazywait ({n} سجل) | [ ] |
| `lwm_pulled_partial` (`adminLocales.ts:505`) | Pulled Lazywait catalog ({n} records, some endpoints failed) | تم سحب كتالوج Lazywait ({n} سجل، وتعذّر بعض الواجهات) | [ ] |
| `lwm_pull_failed` (`adminLocales.ts:506`) | Pull failed | تعذّر السحب | [ ] |
| `lwm_import_confirm` (`adminLocales.ts:507`) | Import the Lazywait catalog into your app menu? Lazywait becomes the menu source: categories & products are created/updated from the latest pull, and any local items NOT in Lazywait are hidden (deactivated, not deleted). Branch delivery settings are kept. Continue? | استيراد كتالوج Lazywait إلى منيو التطبيق؟ يصبح Lazywait مصدر المنيو: تُنشأ التصنيفات والمنتجات أو تُحدَّث من آخر سحب، وتُخفى العناصر المحلية غير الموجودة في Lazywait (تُعطَّل ولا تُحذف). وتبقى إعدادات التوصيل للفروع كما هي. هل تريد المتابعة؟ | [ ] |
| `lwm_imported` (`adminLocales.ts:509`) | Imported from Lazywait — products: {products}; categories: {categories}. | تم الاستيراد من Lazywait — المنتجات: {products}؛ التصنيفات: {categories}. | [ ] |
| `lwm_imported_products` (`adminLocales.ts:510`) | +{created} new / {updated} updated | +{created} جديد / {updated} محدَّث | [ ] |
| `lwm_imported_categories` (`adminLocales.ts:511`) | +{created} / {updated} updated | +{created} / {updated} محدَّث | [ ] |
| `lwm_imported_hidden` (`adminLocales.ts:512`) | / {n} hidden | / {n} مخفي | [ ] |
| `lwm_import_failed` (`adminLocales.ts:513`) | Import failed | تعذّر الاستيراد | [ ] |
| `lwm_confirmed` (`adminLocales.ts:514`) | Mapping confirmed | تم تأكيد الربط | [ ] |
| `lwm_confirm_failed` (`adminLocales.ts:515`) | Confirm failed | تعذّر تأكيد الربط | [ ] |
| `lwm_cleared` (`adminLocales.ts:516`) | Mapping cleared | تم إلغاء الربط | [ ] |
| `lwm_clear_failed` (`adminLocales.ts:517`) | Clear failed | تعذّر إلغاء الربط | [ ] |
| `lwm_ready_secrets` (`adminLocales.ts:518`) | Lazywait secrets configured | أسرار Lazywait مضبوطة | [ ] |
| `lwm_ready_branch` (`adminLocales.ts:519`) | At least one branch mapped | فرع واحد مربوط على الأقل | [ ] |
| `lwm_ready_products` (`adminLocales.ts:520`) | All active products mapped | كل المنتجات النشطة مربوطة | [ ] |
| `lwm_ready_blocked` (`adminLocales.ts:521`) | No orders blocked by missing mapping | لا طلبات محتجزة بسبب ربط ناقص | [ ] |
| `lwm_readiness` (`adminLocales.ts:522`) | Pickup sync readiness | جاهزية مزامنة طلبات الاستلام | [ ] |
| `lwm_ready` (`adminLocales.ts:523`) | READY | جاهز | [ ] |
| `lwm_not_ready` (`adminLocales.ts:524`) | NOT READY | غير جاهز | [ ] |
| `lwm_status` (`adminLocales.ts:525`) | Mapping status | حالة الربط | [ ] |
| `lwm_ent_branch` (`adminLocales.ts:526`) | Branches | الفروع | [ ] |
| `lwm_ent_category` (`adminLocales.ts:527`) | Categories | التصنيفات | [ ] |
| `lwm_ent_product` (`adminLocales.ts:528`) | Products | المنتجات | [ ] |
| `lwm_ent_modifier_group` (`adminLocales.ts:529`) | Groups | مجموعات الإضافات | [ ] |
| `lwm_ent_modifier` (`adminLocales.ts:530`) | Modifiers | الإضافات | [ ] |
| `lwm_blocked_orders` (`adminLocales.ts:531`) | Blocked orders | طلبات محتجزة | [ ] |
| `lwm_loading` (`adminLocales.ts:532`) | Loading… | جارٍ التحميل… | [ ] |
| `lwm_none_pulled` (`adminLocales.ts:533`) | No Lazywait {entity} pulled yet — click “Pull from Lazywait”. | لم تُسحب {entity} من Lazywait بعد — اضغط «سحب من Lazywait». | [ ] |
| `lwm_col_local` (`adminLocales.ts:534`) | Local (EN / AR) | المحلي (إنجليزي / عربي) | [ ] |
| `lwm_col_suggested` (`adminLocales.ts:535`) | Suggested match | المطابقة المقترحة | [ ] |
| `lwm_col_map` (`adminLocales.ts:536`) | Map to Lazywait | الربط مع Lazywait | [ ] |
| `lwm_mapped` (`adminLocales.ts:537`) | mapped: {id} | مربوط: {id} | [ ] |
| `lwm_level_high` (`adminLocales.ts:538`) | high | عالية | [ ] |
| `lwm_level_medium` (`adminLocales.ts:539`) | medium | متوسطة | [ ] |
| `lwm_level_low` (`adminLocales.ts:540`) | low | منخفضة | [ ] |
| `lwm_level_none` (`adminLocales.ts:541`) | none | لا توجد | [ ] |
| `lwm_review` (`adminLocales.ts:542`) | · review | · للمراجعة | [ ] |
| `lwm_no_suggestion` (`adminLocales.ts:543`) | no suggestion | لا يوجد اقتراح | [ ] |
| `lwm_aria_map` (`adminLocales.ts:544`) | Lazywait mapping for {name} | ربط Lazywait لـ {name} | [ ] |
| `lwm_aria_price` (`adminLocales.ts:545`) | Price for {name} | السعر لـ {name} | [ ] |
| `lwm_select` (`adminLocales.ts:546`) | — select — | — اختر — | [ ] |
| `lwm_price_fallback` (`adminLocales.ts:547`) | price | سعر | [ ] |
| `lwm_unnamed` (`adminLocales.ts:548`) | (unnamed) | (بلا اسم) | [ ] |
| `lwm_confirm_btn` (`adminLocales.ts:549`) | Confirm | تأكيد | [ ] |
| `lwm_clear_btn` (`adminLocales.ts:550`) | Clear | إلغاء الربط | [ ] |
| `lwm_footer_1` (`adminLocales.ts:551`) | makes Lazywait the menu source: it creates/updates your categories & products from the latest pull (prices from Lazywait), hides local items not in Lazywait, and keeps branch delivery settings. Individual | يجعل Lazywait مصدر المنيو: ينشئ تصنيفاتك ومنتجاتك أو يحدّثها من آخر سحب (بأسعار Lazywait)، ويُخفي العناصر المحلية غير الموجودة في Lazywait، ويُبقي إعدادات التوصيل للفروع. أما الربط الفردي عبر | [ ] |
| `lwm_footer_2` (`adminLocales.ts:553`) | mappings below only link IDs (they never overwrite local data). A confirmed mapping is used when an order is sent to the POS: the mapped price tier (price_id) and add-ons go in Create Order, and delivery orders go with their address. An add-on with no mapping is not dropped; it is written into the item's kitchen note instead. | أدناه فيربط المعرّفات فقط (ولا يكتب فوق البيانات المحلية أبداً). يُستخدم الربط المؤكَّد عند إرسال الطلب إلى الكاشير: تُرسَل فئة السعر المربوطة (price_id) والإضافات في Create Order، وتُرسَل طلبات التوصيل مع عناوينها. والإضافة غير المربوطة لا تُحذف، بل تُكتب في ملاحظة المطبخ للصنف. | [ ] |

### Payment details in the order receipt (`src/components/admin/view/orders/PaymentDetails.tsx`)

| Key / location | English | Draft Arabic | Read |
| --- | --- | --- | --- |
| row label (`PaymentDetails.tsx:97`) | Payment provider | مزوّد الدفع | [ ] |
| row label (`PaymentDetails.tsx:109`) | Payment ID | رقم الدفعة | [ ] |
| row label (`PaymentDetails.tsx:116`) | Provider status | الحالة لدى المزوّد | [ ] |
| row label (`PaymentDetails.tsx:124`) | Card | البطاقة | [ ] |
| row label (`PaymentDetails.tsx:132`) | Note | ملاحظة | [ ] |

### Menu editor (`src/components/admin/MenuManagementPanel.tsx`)

| Key / location | English | Draft Arabic | Read |
| --- | --- | --- | --- |
| categories table heading (`MenuManagementPanel.tsx:612`) | Category Name (EN) | اسم التصنيف (إنجليزي) | [ ] |
| categories table heading (`MenuManagementPanel.tsx:613`) | Category Name (AR) | اسم التصنيف (عربي) | [ ] |
| CSV file picker hint (`MenuManagementPanel.tsx:694`) | supports raw text sheets | يقبل ملفات النص الخام | [ ] |
| CSV preview heading (`MenuManagementPanel.tsx:741`) | Parsed Name (EN) | الاسم المستخرج (إنجليزي) | [ ] |
| CSV preview heading (`MenuManagementPanel.tsx:742`) | Price | السعر | [ ] |
| CSV preview heading (`MenuManagementPanel.tsx:743`) | Calories | السعرات | [ ] |
| CSV preview unit (`MenuManagementPanel.tsx:759`) | kcal | سعرة | [ ] |
| category form title (`MenuManagementPanel.tsx:784`) | Edit Menu Category | تعديل تصنيف المنيو | [ ] |
| category form title (`MenuManagementPanel.tsx:785`) | Create Menu Category | إنشاء تصنيف في المنيو | [ ] |
| category form field (`MenuManagementPanel.tsx:795`) | Category English Name | اسم التصنيف بالإنجليزية | [ ] |
| category form placeholder (`MenuManagementPanel.tsx:799`) | e.g., Crunchy Sides | مثال: Crunchy Sides | [ ] |
| category form field (`MenuManagementPanel.tsx:802`) | Category Arabic Name | اسم التصنيف بالعربية | [ ] |
| product form title (`MenuManagementPanel.tsx:822`) | Edit Menu Product | تعديل منتج في المنيو | [ ] |
| product form title (`MenuManagementPanel.tsx:823`) | Create Menu Product | إنشاء منتج في المنيو | [ ] |
| product form field (`MenuManagementPanel.tsx:836`) | Description (EN) | الوصف (إنجليزي) | [ ] |
| product form field (`MenuManagementPanel.tsx:842`) | Description (AR) | الوصف (عربي) | [ ] |
| product form field (`MenuManagementPanel.tsx:849`) | Price (SAR) | السعر (ر.س) | [ ] |
| product form category choice (`MenuManagementPanel.tsx:856`) | -- Choose -- | -- اختر -- | [ ] |
| product form field (`MenuManagementPanel.tsx:915`) | Image URL | رابط الصورة | [ ] |

The product form's Calories and Category fields now use the existing
`ADMIN_LOCALES` keys `calories` and `category` (already read Arabic, «السعرات
الحرارية» and «التصنيف»), so they are not listed.

### CSV import row messages (`src/utils/calculations.ts`, `MENU_CSV_TEXT`)

The English is unchanged word for word; these were English in the Arabic console.

| Key / location | English | Draft Arabic | Read |
| --- | --- | --- | --- |
| `empty` (`calculations.ts:386`) | The CSV file is empty or missing headers. | ملف CSV فارغ أو ينقصه صف العناوين. | [ ] |
| `tooFewColumns` (`calculations.ts:390`) | Row N has insufficient columns (expected at least 7 columns). | أعمدة الصف N أقل من المطلوب (7 أعمدة على الأقل). | [ ] |
| `missingFields` (`calculations.ts:394`) | Row N contains missing required fields. | في الصف N حقول مطلوبة فارغة. | [ ] |
| `badPrice` (`calculations.ts:398`) | Row N has an invalid price: "…". | السعر في الصف N غير صالح: "…". | [ ] |

### Other console strings

| Key / location | English | Draft Arabic | Read |
| --- | --- | --- | --- |
| receipt status choice (`src/components/admin/view/orders/OrderReceiptModal.tsx:47`) | Received | تم الاستلام | [ ] |
| receipt status choice (`OrderReceiptModal.tsx:48`) | Preparing | قيد التحضير | [ ] |
| receipt status choice (`OrderReceiptModal.tsx:49`) | Ready (POS Buzzer) | جاهز (جرس الكاشير) | [ ] |
| receipt status choice (`OrderReceiptModal.tsx:50`) | Out for Delivery | خرج للتوصيل | [ ] |
| receipt status choice (`OrderReceiptModal.tsx:51`) | Delivered | تم التسليم | [ ] |
| Loyalty members tile (`src/components/admin/LoyaltyLedgerSection.tsx:195`) | Live Database | قاعدة البيانات المباشرة | [ ] |
| points adjustment box placeholder (`LoyaltyLedgerSection.tsx:335`) | Pts | نقاط | [ ] |
| alerts settings toggle, screen reader only (`src/components/admin/OperationsAlertsPanel.tsx:547`) | external dispatch | الإرسال الخارجي | [ ] |
| banner image, screen reader only (`src/components/admin/BannerManagementPanel.tsx:201`) | banner preview | معاينة البانر | [ ] |

The five status words are the ones `src/lib/confirmCopy.ts` (`STATUS_LABEL`)
already uses in the status-change confirmation, with «جرس الكاشير» added for
the buzzer.

No deploy beyond the console's own, no migration and no app build. Nothing a
customer sees changes.

## 87. Erasure and retention (audit item 22)

**Status: OPEN 2026-12-16.** Written on the owner's decision of 2026-12-16, in
conversation. Nothing live has been read or changed for it.

**Step 3 DONE 2026-12-16 12:38 UTC** on the owner's approval ("Deploy
account-delete-process", decision card): `account-delete-process` **v17** from
the default branch at `f7b0118`, `verify_jwt` false, ezbr `1be48b73…7103`, five
files, read back and compared line by line (not script-hashed); the 12:39 and
12:40 UTC scheduled runs answered 200 on v17. Steps 2 and 4 are done since (2026-12-20); step 5 remains (the email is in the owner's Gmail drafts, not yet sent).

**What it changes.** Five findings from the privacy and store audits
(`docs/readiness/20261119-full-audit-plan/results/REPORT.md`, item 22):

- **F-X19-001, the deletion wait.** An order nobody moved to `delivered` blocked
  the customer's deletion until the 30-day manual review. Now an open order
  stops blocking 48 hours after it was placed; payment still blocks at any age
  (`docs/account-deletion-scheduler.md`). The customer text ("up to 30 days")
  stays true and is unchanged, so no new Arabic.
- **F-X06-003 and F-X06-008, what erasure clears.** It also blanks a free-text
  POS error on the customer's orders and the administrator's typed reason on
  the comp audit rows about them.
- **F-X06-004, checkout attempts.** A daily job clears the note, name, number,
  address and item notes each checkout attempt keeps, 90 days after the
  attempt, once it can no longer take money.
- **F-X15-001, database size.** The `database_jobs` health card reads the
  database size, and a warning alert fires at 80% of a cap you set.
- **F-X06-001 and F-X06-002** are documented, not built: Lazywait keeps its own
  copy (the email below), and an Auth user deleted outside the queue skips the
  anonymisation (never delete a customer from the Supabase dashboard).

| # | Step | Needs | Evidence to read afterwards |
| --- | --- | --- | --- |
| 1 | Merge the pull request | your word | the merged tree equals the reviewed head; no live effect (no console or app change) |
| 2 | Apply `20261216120000` — **DONE 2026-12-20, about 05:32 UTC**: the owner ran the merged file in the Supabase SQL editor (the connector's approval prompt timed out three times). All five stored bodies equal the merged file with CRLF line endings, the job is id 14, active; no row written. The SQL editor writes no history row; on the owner's choice one was added at 05:59 UTC (`20261216120000`, `erasure_and_retention`; 191 rows) | your word, naming the version | history +1; the file checks itself (post-images `493f8a8f…`, `ee153344…`, `d182a29e…`, grants, the job, money path `389fede5…` / `22e2d429…`); `cron.job` has `checkout-personal-data-prune` at `25 1 * * *`; it writes no row (`docs/MIGRATIONS.md` §93) |
| 3 | Deploy `account-delete-process` | your word, naming the function | the read-back bundle equals the merged files; `verify_jwt` unchanged; the next scheduled runs answer 200 with no errors |
| 4 | Set the database size cap to the plan's real disk — **DONE 2026-12-20 by decision, no write**: the owner chose to keep 8 GB (decision card), the Pro plan's per-project disk. Read live 06:05 UTC: `database_size_cap_bytes` 8 589 934 592; database 118 MB, about 1.4% of the cap | your word; a one-row write to `operations_alert_settings.database_size_cap_bytes` | the `database_jobs` card's `database_size_cap_mb` reads the new figure |
| 5 | Send the email below to Lazywait | yours to send | the answer, dated, recorded in `docs/RECORD_OF_PROCESSING.md` activity 3 and §62 |

**Order.** Step 1 first. Steps 2 and 3 are independent: the deploy needs
nothing from the migration and the migration nothing from the deploy, so either
can go first. Step 4 needs step 2 (the column does not exist before it). Step 5
can be done at any time.

**Step 4, the cap.** The default is **8 GB** (8 589 934 592 bytes), which is a
placeholder, not a reading of your plan. Set it to the disk size your Supabase
plan gives this project. The organisation is on Pro since 2026-12-15
(`docs/BACKUP_RECOVERY.md` §2a), whose quota is 8 GB per project, so 8 GB is
right unless the disk has been grown. The setting accepts 100 MB to 64 TB.
Until it is right, the 80% warning fires at the wrong point.

**After step 2, the first clean-up run** (the first 01:25 UTC after the apply)
clears every eligible attempt older than 90 days, up to 5 000 a run. Read its
`cron.job_run_details` row, and `count(*) where personal_data_cleared_at is not
null` on `checkout_sessions`, the next morning.

### The email to Lazywait (draft, English)

> Subject: Customer data retention and deletion in Lazywait
>
> Hello,
>
> We send orders from our app to Lazywait through your API. Each order carries
> the customer's name, phone number, delivery address and order notes, and we
> look customers up by phone number.
>
> When a customer deletes their account with us, we erase their details in our
> own systems. We need to know how the same customer's details are handled in
> Lazywait, so that what we tell customers is accurate. Could you please answer:
>
> 1. How long does Lazywait keep a ticket's customer name, phone number and
>    delivery address, and the ticket itself?
> 2. Does Lazywait create or update a customer record from an order or from a
>    customer search? If so, what does it hold, and for how long?
> 3. Can Lazywait delete or anonymise one customer's details, and their
>    tickets, on our request? By API or by support request, and how quickly?
> 4. Where is this data hosted (country or region)?
> 5. Is any of it copied elsewhere, for example into the printer's or the
>    branch's own logs?
>
> Thank you.

The questions are §62's, unchanged. When the answer arrives, decide the
customer wording there (§62 step 2) and record the answer in
`docs/RECORD_OF_PROCESSING.md` (finding 7).

**Store answers and the deletion page (2026-12-16).** The Play and App Store
deletion answers, a proposed `account_data_deletion` v2.1 and eight gaps against
the store rules are in `docs/store/ACCOUNT_DELETION_RETENTION_STORE_ANSWERS_DRAFT.md`.
Read live that day: step 3 is the one that matters most to customers. The live
processor (v16) blocked on any open order at any age, and all 7 customers who
had ordered had one older than 48 hours, so none of their deletion requests
would have completed without the manual review. Step 3 closed that at 12:38 UTC.

**Not done here, for a separate decision:** a guard against deleting an Auth
user outside the queue (a `before delete` trigger on `public.profiles` that runs
the anonymisation; `docs/account-deletion-scheduler.md`); console copy for the
new size alert (it shows as "database_jobs: DATABASE SIZE NEAR CAP" until then);
adding the clean-up job to the health card's monitored jobs.

## 88. A payment made just before the app was closed (2026-12-22)

**Status: OPEN; step 1 is done, steps 2 and 3 remain.** What it does:
`PAYMENTS.md` §4, "A payment made just before the app was closed". Three steps,
each its own approval; 1 and 2 are safe in either order:

1. ~~**Deploy `payment-verify`**~~ **DONE 2026-12-22 05:53 UTC**, on the owner's
   choice "Deploy payment-verify": version 23 to **24**, from the default branch
   at `ba7b3ed` (#638), `verify_jwt` still true, ezbr `d1f06709…ba4b`. All 11
   bundle files read back byte-identical. It only adds a field to an answer, so
   installed builds behave as before. Probed after the
   deploy: `OPTIONS` answered 200 and an unsigned `POST` 401. **No customer
   request has reached it yet**: the function's logs held no call in the day
   before the deploy, because card payment is off.
2. **Ship the app half** in the next EAS build. A merge puts it on the web build,
   where card payment is never offered.
3. **Try it once with a test card**, on an account allowed to use them (§60),
   while card payment is on: pay, close the app at the bank step, open it again.
   Home should say the payment is being confirmed, then offer the order, and
   the cart should be empty.

**Two things to confirm in the same pass:**

- **the 5-minute wait** before a customer who gave up at the bank step may pay
  again. It is an engineering choice; it can change with a deploy alone;
- **the Arabic** of the five `payProcessing*`, `payConfirmed*` and `payViewOrder`
  strings (`PAYMENTS.md` §13), engineering-drafted, for the §35 native read.

Read live 2026-12-22 (read-only): `online_payment_enabled` is **false**, the
Moyasar row is enabled in `test` mode, and the refund and reconciliation jobs are
active. No captured payment is without its order.

## 89. Lazywait production: line prices without VAT (2026-12-27)

The POS connection moved to Lazywait's production account on 2026-12-27. The
first order there, SM-2026-000120, printed its 1.00 line as 1.15, because the
production POS adds VAT to the line prices it receives (`LAZYWAIT.md`, payload
section). Only Al Jesh is open in the app until this is done.

1. **Done 2026-12-27:** `lazywait-sync` v33 deployed from `a5c0a2c` (#641) on the
   owner's approval; its 8 files read back byte-identical, `verify_jwt` false.
   **Done the same day:** v34 deployed about 06:27 UTC from `dac129f` (#642) on
   the owner's approval, with the registered-name lookup (`LAZYWAIT.md`, *CRM
   matching*); its 9 files read back byte-identical, `verify_jwt` false.
2. **Tested 2026-12-27 at the test branch "###"**, opened for pickup on the owner's
   word (08:10 UTC; close it when the testing ends). SM-2026-000121, a 20.00 item with
   1.00 and 3.00 add-ons, reached Lazywait as 17.39 + 0.87 + 2.61, VAT 3.13, total
   24.00. Its name was the app's, because Lazywait's Customers module was off, so the
   search was refused (`http_403`). The owner turned it on, and SM-2026-000122, three
   minutes later, carried the registered name.
   **"###" has no VAT in Lazywait** (`vat_rate` 0 in its `ORDER_TOTAL_MISMATCH`
   warning, "Non-Taxable" on the receipt), so its till works out the total without VAT.
3. **Place one order at Al Jesh**, whose till does add VAT, and check that the printed
   line prices match the menu.
4. **Done 2026-12-27 08:39:50 UTC:** `lazywait-sync` v35 deployed from `0eddfde` (#647)
   on the owner's approval, so the customer search may take 6 s instead of 4
   (`LAZYWAIT.md`, *CRM matching*); 9 files read back byte-identical, `verify_jwt` false.
5. **Then open the other branches**, each on the owner's word.

## 90. Follow Lazywait's snoozed items in the app (2026-12-27)

What it does and its rules: `LAZYWAIT.md`, *Snoozed items*. **LIVE since 2026-12-27**:
steps 1 to 4 were approved together on one decision card ("Put it live", 06:58 UTC),
which named all four.

| # | Step | State (UTC) |
| --- | --- | --- |
| 1 | Merge #643 | done, `e423e1f` |
| 2 | Apply `20261217120000` | done 06:59:09, live `20261227065909` |
| 3 | Deploy `lazywait-snooze-sync` | done 07:04:04, version 1, `verify_jwt` false; 8 files read back byte-identical; a POST with no secret or a wrong one answers 401 |
| 4 | Switch on the cron job `lazywait-snooze-sync` | done 07:04:25 (job 15); first run 07:06:00 answered 200 and closed nothing |
| 5 | Snooze one item at Al Jesh in Lazywait, with an end time | done by the owner: closed by the 07:12 run with Lazywait's end time; two more closed at 07:14; all three reopened by the 07:16 run after the owner ended the snoozes in Lazywait |
| 6 | Snooze one item with **no** end time and check whether the app follows it | open; you, in Lazywait |

To stop it, switch the job off. Sizes it closed reopen at their own end time.

## 91. Use Lazywait's snooze webhook instead of checking every 2 minutes (2026-12-27)

Why: `LAZYWAIT.md`, *Snoozed items*. The check uses about 44,000 of the plan's 100,000
requests a month. Each step is its own approval (§5), in this order:

| # | Step | Needs |
| --- | --- | --- |
| 1 | Merge the pull request | done, #645 as `6e3e6bd` |
| 2 | Apply `20261218120000` | done 07:44:19 UTC, live `20261227074419`; stored statement equals the merged file |
| 3 | Deploy `lazywait-webhook` | done 07:49:53 UTC, version 15 (14 before), `verify_jwt` false, ezbr `0421875d…321d`; 7 files read back byte-identical; `GET` answers 405 and an unsigned `POST` 401 |
| 4 | In Lazywait, *Modules & Webhooks*, *Snooze & Availability*, **Add Webhook** with the function's address, the four snoozed / unsnoozed events and signature only | done by the owner |
| 5 | Save the webhook's signing secret as **Webhook Secret** in the console (Settings, Integrations, Lazywait). Never in chat. Lazywait shows it once, in a banner at the top of the page | done by the owner, 08:02:41 UTC |
| 6 | Snooze and unsnooze one item, and check that each event arrived | done, all 11 sizes of Coral at Al Jesh |
| 7 | Slow the timer: `check_every` from 2 to 30 minutes | done 08:06:40 UTC, on the owner's card choice "Do both" |
| 8 | Redeploy `lazywait-snooze-sync` with the QR-channel fix (`LAZYWAIT.md`, *Channel*) | done 08:16:03 UTC from `5a20503` (#646), on the same card: version 2, `verify_jwt` false, ezbr `474e0aac…c837`; 8 files read back byte-identical; an unsigned `POST` answers 401 |

The 30-minute check stays on purpose: it catches an event that never arrives.

Steps 1 to 3 were done on 2026-12-27 on the owner's card choice "Put it live" (07:41 UTC),
whose text named all three. **Steps 4 to 6, the same day:** Lazywait's `test.ping` was
accepted at 08:03:49 UTC, so the signature is what the function checks (`X-LazyWait-Signature`,
HMAC-SHA256 hex of the body). `product.unsnoozed` arrived at 08:05:22 and the sizes reopened
at 08:05:24, on the check it started. `product.snoozed` arrived at 08:05:12, but the timer's
own check had closed them at 08:05:06, so that event was accepted and started none (one check
per 15 seconds). **A close started by an event has not been seen yet.**

The address for step 4 is `https://wxfmmnihidsdyemasstf.supabase.co/functions/v1/lazywait-webhook`.

## 92. Open and close branches at their working hours (2026-12-27)

Owner request: "the system shall open/close branches based on their working hours
automatically". Rules: `BRANCH_ONBOARDING.md` §5. Each step is its own approval (§5):

| # | Step | Needs |
| --- | --- | --- |
| 1 | Merge the pull request | done: #648, `aeabbc0` |
| 2 | Apply `20261219120000`. It opens and closes branches as it lands | done 2026-12-27 10:46:45 UTC; no branch needed changing |
| 3 | Check the next opening and closing times | done 2026-12-27: 14:00 and 17:00 openings, 23:30 and 00:30 closings; Safwa closed at 03:00 on 2026-12-28 |
| 4 | Merge the console's new hint under *Working hours* (it says orders are not blocked outside these hours). A merge deploys the console, so it follows step 2 | done: #649, `d681ff7` |

To stop it: `select cron.unschedule('branch-hours-open-close');`. Branches then stay as
they are until somebody opens or closes them.

## Owner-action closeout rule

When an item is completed:

1. update the owning operational document with the verified result;
2. remove or mark the item resolved here;
3. include the verification date and evidence source;
4. avoid leaving "currently" statements that depend on an old dashboard snapshot.

This file is a current decision register, not an incident diary.

---

## 93. Delivery address line on the Lazywait invoice (2026-12-27)

The owner read the printed invoice of a delivery order and asked for the address
line to change. The bilingual label printed out of order, so the line is now Arabic
only: `عنوان التوصيل: <address>` (`docs/LAZYWAIT.md`). The console's order receipt
also stops showing the address twice when its name and description are the same text.

1. **Done 2026-12-27:** #654 merged as `5acbbe0`.
2. **Done 2026-12-27, about 12:27 UTC:** `lazywait-sync` v36 deployed on the owner's
   approval; 9 files read back byte-identical, `verify_jwt` false.
3. **Place one delivery order and read the printed invoice.** Not yet seen on paper.

## 94. App fixes from the pre-announcement error watch (2026-12-27)

Two fixes in the customer app, found in Sentry and the Supabase logs:

- **Android: every navigation button could stop working, and crash the app, after
  Android recreated the app's screen** (Sentry `REACT-NATIVE-S`, two events on
  2026-12-21, build 7). `expo-router` 58.0.30 disconnected its shared `router`
  when the old screen was removed after the new one had started. 58.0.34 and later
  keep the newer one. The app moves to 58.0.35, with `expo-constants` and
  `expo-linking` at the versions it asks for. The cause is read from the library's
  source and the crash's breadcrumbs; it was not reproduced on a phone.
- **Payment methods follow the console while the app is open** (`PAYMENTS.md` §4).

1. **Merge the pull request**: your word. The web build at `/app` updates with it.
2. **EAS build and store release**: your word, separately. Customers get both fixes
   only then.
3. **Check on an Android phone before release:** with *Don't keep activities* on in
   Developer options, leave the app, return, and press **Sign in**.
4. **Native read of one new Arabic line:** «طريقة الدفع هذه لم تعد متاحة. اختر طريقة
   أخرى ثم أكّد مرة أخرى.»

## 95. Show payments taken at the till on the order (2026-12-27)

What it does and its rules: `LAZYWAIT.md`, *Payments taken at the till*. The timer and
the webhook are live.

1. **Done 2026-12-27:** #656 merged as `2dd8bd7`.
2. **Done 2026-12-27, on the owner's card choice naming every step:** `20261220120000`
   applied at 15:05:05 UTC; `push-dispatch` v21, `lazywait-payment-sync` v1 and
   `lazywait-webhook` v16 deployed, `verify_jwt` false on all three, every file read back
   byte-identical; the cron job switched on at 15:16:55 UTC. The first run (15:17) checked
   five orders and marked SM-2026-000124 and SM-2026-000125 paid. The message for 000124
   was sent to one phone; the customer of 000125 has no registered phone. Until
   the webhook is added, a payment shows within about 15 minutes during an order's first
   3 hours.
3. **Done 2026-12-27:** the owner added the *Orders* webhook in Lazywait, `order.paid` only.
4. **Done 2026-12-27 16:26:03 UTC:** its secret saved in our console. Events signed with it
   were refused (401) before that and accepted from 16:26:11 UTC on; those were till
   orders, not app orders, so none was marked paid.
5. **Done 2026-12-27 18:40 UTC:** SM-2026-000126 was the first app order paid through the
   webhook, marked paid here about 3 seconds after the event.
6. **Done 2026-12-27:** the owner read the Arabic message and kept it: «تم استلام الدفع ✅» /
   «تم استلام دفعة طلبك. شكراً لاختيارك سبايسي ميل.»

## 96. Complete a paid order by itself after 45 or 90 minutes (2026-12-27)

Owner decision, in the project chat: a pickup order completes 45 minutes after payment
and a delivery order an hour and a half after it (2026-12-28).
What it does and its rules: `LAZYWAIT.md`, *Completing a paid order*.

1. **Done 2026-12-28:** #659 merged as `8f55376`.
2. **Done 2026-12-28 05:03:36 UTC, on the owner's card choice naming it by version:**
   `20261221120000` applied (live `20261228050336`). No deploy and no app update.
3. **Done:** the job's first run (05:05 UTC) completed SM-2026-000123 to -000126, with no
   message to their customers.

To stop it: `select cron.unschedule('complete-paid-orders');`. Orders then wait for staff
again. No rating, survey or thank-you message follows: the owner rejected that change
(PR #660) on 2026-12-28.

## 98. No snooze checks while every branch is closed (2026-12-28)

Owner request. What it does: `LAZYWAIT.md`, *Snoozed items*.

1. **Done 2026-12-28:** merged.
2. **Done 2026-12-28 04:43:06 UTC:** `20261223120000` applied (live `20261228044306`). No
   deploy and no app update follow.
3. **Done 2026-12-28, checked in the function log:** with every branch closed, no
   `lazywait-snooze-sync` run started, and the first came at 11:55, 5 minutes before the first
   opening. Five earlier runs (07:52, 08:22, 08:52, 09:22, 11:21) fall in the two periods when
   the test branch "###" was open (07:51 to 09:41 and 11:20 to 11:31). Any open branch counts,
   the test branch included.

The saving is requests, not money: about 1,000 a month of the plan's 100,000.

## 99. Browse the menu while every branch is closed (2026-12-28)

Owner report: with no branch open, a customer could not see the menu or use the app.
What changed: `ORDER_CONFIRMATION_FLOW.md`, the order-type gate. App code only: no
migration and no deploy of a function.

1. **Merge the pull request:** your word. The web build at `/app` updates with it.
2. **EAS build and store release:** your word, separately. Phones on version 1.0 keep the
   old behaviour until they update; no server change can remove that pop-up from them.
3. **Native read of the new Arabic:** «جميع الفروع مغلقة الآن» and «جميع الفروع مغلقة الآن.
   تصفّح القائمة، واطلب عند فتح أحد الفروع.»

## 100. App notes for the release after 1.0 (2026-12-28)

Five owner notes on version 1.0, in one pull request. Customers get the app half only in
the next EAS build.

- **My addresses:** two equal buttons on every card; "Make default" moved to the header.
- **Profile:** Snapchat's logo has its black outline; WhatsApp opens a chat with
  the console's support WhatsApp number instead of the broadcast channel; sign-out is a small button and account
  deletion a text link under it. Apple requires deletion to be easy to find, so it stays on
  this screen (`APP_STORE_SUBMISSION.md`). The version line reads the build's own number.
- **Offers are asked about, not assumed** (CLAUDE.md §7). Offers stay off until the
  customer says yes.
- **My Orders:** the third tab is **Completed**, for pickup and delivery alike. The labels
  "Received" and "Delivered" became "We have your order" and "Completed". What moves an
  order there is §96.
- **"A new version is available":** Update, or Later, which is quiet for a day. The app
  reads `https://app.spicymeal.com.sa/app-version.json` (`public/app-version.json`) once per
  launch. **Version 1.0 has no such check**, so its customers are never asked; the message
  works from the next version on.

1. **Merge the pull request:** your word. The web build at `/app` updates with it.
2. **EAS build and store release:** your word, separately. Raise `version` in
   `apps/mobile/app.json` first; the build is refused by the App Store otherwise.
3. **After each store shows the new release,** raise that platform's number in
   `public/app-version.json` and merge it. Never before, or customers are sent to a store
   that still has the old version.
4. **Check on a phone:** the offers question on a new install and on an upgrade from 1.0,
   and both store links.
5. **WhatsApp messages sent to 9200 31495: the owner confirmed on 2026-12-28 that the team has a
   system that receives and answers them.** The owner chose this number for
   the button on 2026-12-28. It is already the live support WhatsApp setting, and it is
   registered on the WhatsApp Business Platform under the Spicy Meal name, so nothing has to
   be saved in the console. The link rule accepted mobiles only; it now accepts a Saudi 9200
   number too (`normalizeSaudiWhatsApp`). **A platform number has no phone behind it:** the
   only app seen subscribed to its events is `SpicyMealWA`, which has a callback address
   that was not readable. It does not appear to be ours: `whatsapp-webhook` logged no call in
   24 hours in which 17 sign-in codes were sent (it would ignore customer messages anyway).
   **Still to check:** after the merge, tap the button on a phone, send a message, and see it
   arrive in that system. The link could not be opened from the build environment.
6. **Native read of the new Arabic** (it joins §35): keys `notifConsent*`, `update*`,
   `status_received` and `status_delivered` in `apps/mobile/src/i18n/strings.ts`.

## 101. Sales from "You might also like" (2026-12-28)

Owner request: how many riyals the cart's suggestion strip brings in. **Orders placed before
the new app version cannot be counted**, because nothing recorded where an item came from.

The console's Reports page has a seventh report, *Sales from "You might also like"*: the
total, the number of orders and items, and each item, by period and branch, with the CSV
export. It counts completed orders at the line price, VAT included, before coupon and points
discounts. An item counts when the customer added it from the strip, directly or through the
product page the strip opened.

1. **Done 2026-12-28:** the database file, #666, merged as `715d456`.
2. **Done 2026-12-28 05:33:46 UTC, on the owner's card choice naming it by version:**
   `20261224120000` applied (live `20261228053346`). No deploy follows.
3. **Done 2026-12-28:** the app and console change, #665, merged as `00b4227` after step 2.
4. **EAS build:** phones start recording with the next app release.
5. **Check:** order an item from the strip in the new version, complete the order, and see it
   in the report.

## 102. Order messages follow Lazywait (2026-12-28)

Owner request. What each message waits for, and the rules: `LAZYWAIT.md`, *Order status from
Lazywait*. The owner chose «بالعافية عليك» in place of the old phrase in the delivered and
collected messages, on a card, the same day.

Steps 1 to 3 were done on one card choice naming all of them.

1. **Done 2026-12-28:** #668 merged as `84e54e6`.
2. **Done 2026-12-28 05:50:35 UTC:** `20261225120000_pos_order_status` applied. It changed no
   order and sent nothing.
3. **Done 2026-12-28:** `push-dispatch` v22 (05:53 UTC, the new phrase),
   `lazywait-payment-sync` v2 (05:57 UTC, the steps are live from here) and
   `lazywait-webhook` v17 (06:01 UTC) deployed, `verify_jwt` false on all three, every file
   read back byte-identical. No order had come in yet, so no step has been seen on a real
   order: that is step 6.
4. **Done 2026-12-28 07:53 UTC, by the owner** (a new *Orders* webhook with the three events and its
   own secret, because Lazywait cannot edit one; the old one deleted). The step was: **In Lazywait,
   *Modules & Webhooks*, *Orders*:** add `order.updated` and `order.completed`
   beside `order.paid`, after step 3. Before it, each till order would leave a log row here. The
   link works without them, up to about 2 minutes later.
5. **Done 2026-12-28 07:48 UTC, by the owner.** The step was: **In Lazywait, *Modules & Webhooks*,
   *Driver App*:** add a webhook with both events and the
   same callback URL as the *Orders* one, authentication "None (signature only)". Then save the
   secret it shows, once, in our console: *Integrations*, *Lazywait*, *Driver App Webhook
   Secret*. Only after step 3. It makes "Delivered" arrive in seconds instead of up to about
   2 minutes.
6. **Check with one pickup and one delivery order.** Mark them ready, and pick up and deliver the
   second in the drivers' app. **Partly seen by 2026-12-31 on real orders:** ready, on the way and
   collected were sent. A delivery marked delivered by the driver has not been seen yet.
7. **Tell the branches and drivers.** A step nobody marks in Lazywait sends no message.

**Two effects to know.** A pickup order paid at the branch completes at
the payment, even when the food is not ready yet, and can no longer be cancelled in the
console. And an order leaves "received" about 30 seconds after it is placed: check the published
cancellation policy, if it still lets customers ask to cancel only while an order is
"Received", against that.

To stop the steps: deploy the previous `lazywait-payment-sync`. Payments keep working.

## 103. Moyasar live: what is done and what is left (2026-12-28)

This continues §47 and replaces its open steps 47.10 to 47.15.

| # | Step | Who | State |
| --- | --- | --- | --- |
| 1 | Live keys saved, payment row in `live` mode and enabled | owner | done 2026-12-28 06:05 UTC; Test connection answered "Connection OK" |
| 2 | Fixed-IP proxy (47.10 to 47.12) | nobody | not bought: the live key was accepted, and the owner reports the account needs no Allowed IPs list. Whether `MOYASAR_PROXY_URL` is set was not read |
| 3 | Live webhook, with its password saved in the console | owner | done; first event accepted 06:09:38 UTC. Replaced at 06:28 UTC by a new webhook with a new password, which accepted a real payment at 06:30:44. The refusals logged that morning came from an older webhook pointing here, not from the live one (`PAYMENTS.md` §1). The owner deleted the old ones at 06:36 UTC; not yet confirmed by a later event |
| 4 | Publish `payment_policy` 2.1, `cancellation_refund_policy` 2.1, `terms_conditions` 2.1 and `privacy_policy` 2.4, both languages, effective 2026-12-28 | Claude, on the owner's choice "Publish as written" | done; each row reads back identical to the approved text, the other five rows unchanged |
| 5 | Rebuild the public legal page: merge this record with the line `Vercel-Build: force` | owner's word | done 2026-12-28 (#672); `/privacy` shows the 28 December 2026 text |
| 6 | Delete `PAYMENT_ALLOW_TEST_CHECKOUT` and `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` in Supabase, Edge Functions, Secrets | owner | done, by the owner's word 06:17 UTC; not readable from here |
| 7 | Turn Online Payment on at a quiet time | owner, in the console | done; read back on at 06:20:27 UTC. On the owner's card choice "Keep it on" (06:36 UTC) it stays on when branches open; the store answers (step 10) follow right after instead of before |
| 8 | One small real payment from the owner's phone: order paid, on the kitchen ticket, one `payment_records` row | owner pays, Claude checks | done: `SM-2026-000127` (06:21 UTC) and `SM-2026-000128` (06:30 UTC), 1 SAR each by mada at the test branch, both paid and synced to Lazywait. How the printed ticket shows the payment was not checked |
| 9 | Cancel that order in the console and see the automatic refund reach Refunded. Do not also refund it by hand | owner cancels, Claude checks | done: both refunded in full on the first attempt, at 06:25:04 and 06:35:03 UTC |
| 10 | App Store and Play payment answers, then the listing's cash-only text | Claude in the owner's browser, on their word | App Store privacy answer published 2026-12-28. Play Data safety and the Play listing text (short line and payment bullet, `store/LISTING_COPY.md`) sent for Google's review the same day; after approval they need a Publish click. Open: that click, and the App Store description, which Apple unlocks only with the next version |

If the refund in step 9 does not finish, turn Online Payment off and use the
fallback wording in decision D7 of
`legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md`.

**How the open wording decisions in the drafts were settled.** The owner read
the final text, in both languages, and approved it:

- Methods: mada, Visa and Mastercard, with Apple Pay and Samsung Pay "where the
  payment page shows them". STC Pay, SADAD and American Express were not seen on
  the account and are not ruled out: look at the payment page in step 8.
- Refunds of card payments go to the card only (D4). A paid pickup order nobody
  collects is not refunded (D5). Contact us if a refund is not finished 2 days
  after it appears (D8). No time limit is promised for refunds made by hand (D3).
- Points spent on an online order shown as "Order not placed" come back
  automatically (D9), which has been true since `20261208120000`.
- Versions are minor ones: 2.1, and 2.4 for the privacy policy (D6).
- The privacy policy says that deleting an account does not delete Moyasar's own
  record. Counsel has not reviewed the retention wording.

## 104. App version 1.1.0: test build, then the stores (2026-12-28)

Owner decision, 2026-12-28, on a card: start the test build today; nothing is sent
for store review until the owner has tried the build on phones and approved it.

**What 1.1.0 holds, all merged:** the menu while every branch is closed (§99), the
Android navigation fix and live payment methods (§94), the release notes of §100,
suggestion sales recording (§101), the support WhatsApp button, the menu spacing,
cart bar, header and launch intro (#653), and the order-confirming and payment
screens (#674, `PAYMENTS.md`).

1. **Version raised to 1.1.0** in `apps/mobile/app.json`: this pull request. Your
   word to merge.
2. **Test build:** started from the Actions tab, *EAS Build (mobile)*, after step 1.
   Each start is its own approval. A `production` iOS build is uploaded to
   TestFlight by the workflow, where internal testers install it; Apple does not
   review an internal TestFlight build. An Android `preview` build is an APK
   installed from its link; it is not the bundle Play receives.
3. **Try it on an iPhone and an Android phone.** The list:
   - Android, with *Don't keep activities* on in Developer options: leave the app,
     return, and press **Sign in** (§94 step 3).
   - A new install and an upgrade over 1.0: the offers question (§100 step 4).
   - The WhatsApp button in Profile: send a message and see it arrive (§100 step 5).
   - With every branch closed: the menu opens (§99).
   - A card payment: the loading picture, the question before leaving the payment
     page, and the order-confirming screen. A real payment is a §5 action.
   - An item from "You might also like", then the console report (§101 step 5).
   - The launch intro after the system splash, in light and dark.
   - **Added 2026-12-28, missing from the first list:** pay by card, close the app
     at the bank step, and open it again (§88 step 3). Home should say the payment
     is being confirmed, then offer the order; the cart is empty and no second
     payment is asked for. Moyasar is live, so this is a real payment and a §5
     action.

   **Tried by the owner on the iOS test build, 2026-12-28 (build 2, `d242c8b`).**
   The list went to him as nine numbered items, and these are his answers: the
   offers question, the profile screen (WhatsApp button, Snapchat logo, small
   sign-out and delete), the addresses buttons and the Completed tab, the card
   payment screens, "You might also like" and the closed-branches item were each
   answered as fine. Item 9 can only be seen while every branch is closed, and he
   did not say he saw it, so read that answer as no objection. He has no Android
   phone and said to count the Android check as fine; **it was not run**, so §94
   step 3 is still untested on a device. The pay-then-close check above was not
   on the list he answered. Three things were wrong, all fixed in the pull
   request that adds this paragraph:
   - **The intro was black in front of a light app.** The intro took the phone's
     setting; the app took the Appearance choice in Profile. It now takes the
     app's theme. The native splash is drawn by the phone before our code runs and
     can only follow the phone, so when the two differ the intro fades from the
     splash's look into its own (`apps/mobile/src/theme/introLook.ts`). That his
     phone is in dark mode with Light chosen in the app is an inference, not
     something read from the phone: his earlier screenshots show the app dark, and
     his video shows a light app behind a dark launch image.
   - **The clock and battery text were white on the light header**, seen in the
     same video; he did not report it. On iOS a native-stack screen answers for
     the status bar itself, and with no style of its own it follows the phone, so
     the `<StatusBar>` in the root layout never reached it. The stack now sets
     `statusBarStyle` from the app's theme. This is read from the library source
     (`react-native-screens` 4.30.1, `RNSScreen.mm`); it cannot be run off a
     phone.
   - **The first tap on a category chip after the menu opened stopped one section
     short** ("Sauces" opened "Sides"); the second tap was right. The list knows
     where a section is only after drawing its rows, and went to an estimate. The
     menu now looks at the section title when the list stops and scrolls again
     until it is in place (`categoryArrivalVerdict` in
     `apps/mobile/src/features/menu/categoryFocus.ts`). Reproduced and fixed in
     the web build.

   **None of the three has been seen on a phone.** They reach phones only with a
   new build, which is the store build of step 5: try the three again on it, with
   the phone in dark mode and Light chosen in the app, and the name question of
   §106.
4. **Arabic still without a native read:** the two closed-branches lines (§99 step
   3) and the keys in §100 step 6, plus `payLeaveTitle`, `payLeaveBody`, `payLeave`,
   `payStatusUnavailable` and `payStatusUnverified`.
5. **Send to the stores:** your word, per store. The App Store description still
   says cash only and can change only with a new version; Play's approved text and
   Data safety form wait unpublished in Play Console (§103 step 10).

   **SENT 2026-12-28, both stores, each on the owner's card choice.** His words
   that day: "انت كمل وارسل التطبيق للنشر اليوم". The store steps were done in his
   own browser, signed in by him.
   - **The builds**, from the default branch at `00bc088` (it holds §104's three
     fixes, the name question of §106, Sentry 8.28.1 and the first-order gift,
     which is off): iOS **1.1.0 (5)**, EAS build `f54ee647`; Android
     **versionCode 9**, EAS build `e43d429e`.
   - **App Store**, sent about 12:33 UTC, status read afterwards: *Waiting for
     Review*. Release is **manual**: approval puts nothing in front of customers
     until the owner releases it. Entered for 1.1.0: the description with the
     card-payment line added and the «نقاط الولاء» section removed, "What's New",
     new review notes (card payment ON, loyalty OFF, the other server switches as
     read that day), build 5. Sign-In Information is unchanged from 1.0.
   - **Google Play:** the three approved changes of §103 step 10 were
     **published** about 12:37 UTC (short and full description with card payment,
     the Data safety payment answer). Then five changes were **sent for review**
     about 12:40 UTC: release 1.1.0 at full rollout with Arabic release notes, the
     full description without the «نقاط الولاء» section, the phone and 7-inch
     screenshots, and Data safety *Name* as **required** (§106). Managed
     publishing is on, so after Google approves, 1.1.0 goes out only on the
     Publish click.
   - **Loyalty was taken out of both store pages, on the owner's two card
     choices that day.** Read live, `app_settings.loyalty_enabled` is **false**
     (an administrator switched it off on 2026-12-27 at 08:35 UTC). The
     description section went from both stores, and the Profile screenshot, which
     shows a points row, went from both (four pictures stay in each; the removed
     ones remain in each store's asset library). If loyalty is switched on again,
     put the section and a picture back with the next update.
   - **Not tried before sending, said to the owner on the card:** build 5 on a
     phone (the three fixes above), the review sign-in on build 5, and the Android
     build on any phone. The pay-then-close check of step 3 was not run either.
   - **While either review runs:** do not change the server switches the review
     notes list, the review sign-in, or the pages a reviewer opens.

   **After the send, 2026-12-28:**
   - **The owner tried build 5** from TestFlight and answered "everything is
     fine" for the three fixes of step 3: the intro, the first category tap, and
     the clock and battery text. An order from an account with no saved name
     (§106) and the pay-then-close check were not part of that answer.
   - **The review sign-in works on the new Android build.** Read from the server:
     the review number signed in at 14:48 UTC from an Android client in the
     United States, during Google's review, and placed one cash pickup order,
     SM-2026-000133 (25 SAR, Al Jesh), which reached the till. Nobody collects a
     reviewer's order; the owner was told so the branch can cancel it. No sign-in
     by that number from an iPhone was seen up to 17:57 UTC.
   - **Google approved, and 1.1.0 was PUBLISHED on Google Play** about 18:53 UTC
     on the owner's card choice ("انشر الحين"): the five changes above, in one
     Publish click in his browser. The Console then read *Active, latest release
     1.1.0* and "App update published". Google says changes usually appear within
     an hour.
   - **App Store: still to be read.** App Store Connect was signed out in the
     owner's browser at 17:59 UTC, so the status after *Waiting for Review* was
     not read. The release there is manual and is the owner's word.
   - **1.1.0 is LIVE on the App Store.** The owner said so on 2026-12-29 at
     04:41 UTC, and Apple's public lookup for the Saudi store, read at 04:44 UTC,
     answers version 1.1.0 with release date 2026-12-28 23:28:39 UTC. The
     description it serves is the one entered for 1.1.0: the card-payment line is
     there and the loyalty section is not. The release was set to manual; who
     pressed Release was not read from here.
   - **Both stores now carry 1.1.0.** The review sign-in stays for the next
     updates (owner decision 2026-12-29, §27).
   - **Next time, the reviewer is told what to order** (owner rule 2026-12-29):
     only a drink, a cookie, ketchup or garlic sauce, because the order reaches a
     branch and is prepared. Text for both stores: `APP_STORE_SUBMISSION.md` §11.
6. **After each store shows 1.1.0,** raise that platform's number in
   `public/app-version.json` (§100 step 3). **Done for both:** Android was
   raised on 2026-12-28 after the Play page showed 1.1.0, and iOS on 2026-12-29
   after the App Store did.

## 105. Free orders reach the branch at once (2026-12-28)

Owner's card choice, 2026-12-28: "Yes, fix both", after two free orders took 21 and
46 seconds to reach the branch.

1. ~~Merge~~ **Done 2026-12-28 (#676).** The wording fix (no "Payment received" on a free
   order) reaches phones with the next app build.
2. ~~Apply `20261226120000_free_order_instant_pos_send`~~ **Done 2026-12-28 10:22 UTC**
   (ledger row 156). No deploy. It works with the app customers have now.
3. ~~Check the next free order placed with card chosen~~ **Done 2026-12-28 10:37 UTC:**
   SM-2026-000131 reached Lazywait in 5.8 seconds.

## 106. The customer's name, asked once at checkout (2026-12-28)

Owner request. A customer with no saved name types one before the first order; it is saved
to the profile and edited there (`ORDER_CONFIRMATION_FLOW.md`, last section). No migration
and no deploy.

1. **Merge the pull request:** your word. The web build at `/app` updates with it.
2. **A new EAS build:** your word. The 1.1.0 test builds started on 2026-12-28 do not hold
   this change.
3. **Google Play, Data safety:** change **Name** from optional to **required** when the
   release that holds this change is sent (`PLAY_STORE_SUBMISSION.md` §6). Everything else
   in that row stays.
4. **App Store: nothing to change.** Apple's privacy label lists Name as collected and
   linked, and has no optional or required answer.
5. **Native read of the new Arabic** (it joins §35): `checkoutPlaceholder`, `checkoutHint`
   and `checkoutAction` in `apps/mobile/src/features/profile/customerName.ts`.

## 107. The "complimentary" line comes off the invoice (2026-12-28)

Owner request, from a printed invoice: remove `*** COMPLIMENTARY / ضيافة ***` when a
comped customer orders. The discount and the 0.00 total stay (`LAZYWAIT.md`, payload
section). The app's own "Complimentary" line at checkout is unchanged.

1. ~~Merge the pull request~~ **Done 2026-12-28** (#680, `b9e146b`).
2. ~~Deploy `lazywait-sync`~~ **Done 2026-12-28 11:09 UTC** from `b9e146b`, on your card
   choice: Supabase reports version 39 (38 before, which these documents call v36),
   `verify_jwt` false, ezbr `b763a913…633e`, all 9 files read back identical to the merged
   code. No migration and no app build.
3. **Look at the next free order's printed invoice:** no such line above the QR code, a
   discount equal to the subtotal, and a total of 0.00. The till lists it as unpaid with
   nothing to collect, as it did before.

## 108. A discount on the first order (2026-12-28, applied and switched off)

Your request: a discount on a customer's first order, once per phone number, no wallet.
The code is merged, applied and switched off. You create the gift code yourself in the
console (your words 2026-12-28). How it works: `DISCOUNTS_CAMPAIGNS.md`, *The first-order
gift*.

**Your decision 2026-12-29: 15%, no minimum, for everyone, also customers who ordered
before.** Each customer gets it once, on the next order. That needed one more database change,
`20261229120000_first_order_gift_for_everyone` (`MIGRATIONS.md` §106): **done 2026-12-29
12:34:48 UTC** on your card choice (#695, `b0d7a83`). The code can be created now.

1. ~~Name the amount and the minimum order.~~ **Decided 2026-12-29:** 15%, no minimum. In
   step 6 choose *Percentage*, value 15, and leave the minimum empty. A cap on the discount in
   riyals is optional.
2. ~~Merge the pull request~~ **Done 2026-12-28** (#684, `00bc088`), on your card choice.
   The console has the *First-order gift* box.
3. ~~Apply `20261227120000_first_order_discount`~~ **Done 2026-12-28 12:06:35 UTC** (live
   `20261228120635`, `MIGRATIONS.md` §104), on the same choice. It offers nothing by itself.
4. **Publish the offer's terms and the privacy line** (the phone number is remembered as a
   hash so the gift is given once), in both languages, after you read them.
5. **Build the app again for both stores.** Version 1.0 and the earlier 1.1.0 builds do not
   apply the gift.
6. **Create the code yourself** in Promo Codes, with *First-order gift* ticked, when the new
   version is in both stores. **It starts at that moment**, for every phone that has the new
   version. Give it an end date or a usage limit if the offer is temporary.
7. **Try it:** an account sees the card on the menu and the discount at checkout, whether or
   not it ordered before; the order after that does not get it.

The app's card still says "first order" for a customer who ordered before. Changing the words
needs an app update.

To stop it: Stop on the code. The Arabic of the new strings joins the native read in §35.

## 109. One delivery map for all branches (2026-12-29)

Your request: one map instead of one per branch. How it works: `BRANCH_ONBOARDING.md`,
*Delivery*. No migration, no function deploy and no app build: the app already sends an
order to the nearest open branch that covers the address.

On your word the same day ("remove all the old ways"), the map is the only place delivery
areas are set: the one-branch drawing screen is gone, and so is the typed list of area names
(branch edit, data import, call centre), which was empty and never decided a delivery.

1. **Merge the pull request.** The console updates by itself. Your saved areas do not change.
2. **Open Admin > Branches > Open the delivery map** and check that every area is where you
   drew it.
3. **Draw the missing areas yourself**, then Save. Customers get them at once.

## 110. The morning email, in plain Arabic (2026-12-29)

Your request: the daily report was gloomy and unclear; keep what matters and say whether you
have to act. You approved the sample on 2026-12-29. How it works:
`OPERATIONS_ALERTS_DIGEST.md`, *The morning email*.

1. ~~Merge the pull request~~ **Done 2026-12-29** (#692, `ec199ee`), on your card choice.
2. ~~Apply `20261228120000_daily_email_data`~~ **Done 2026-12-29 06:11:51 UTC** (live
   `20261229061151`, `MIGRATIONS.md` §105), on the same choice.
3. ~~Deploy `operations-alert-dispatch`~~ **Done 2026-12-29 06:15 UTC**, version 17,
   `verify_jwt` false, all 9 files read back byte-identical. The email of 2026-12-30, about
   8:05 AM, is the first new one.
4. ~~Look at that first email on your phone~~ **Done 2026-12-30.** It was sent at 08:05 Riyadh on
   the first attempt, in the new form, and you received it. You found spelling mistakes in the
   Arabic («انسجلت» should be «اتسجلت»), so every sentence was read again and corrected.
5. **Deploy `operations-alert-dispatch` again** for the corrected words, after the merge.

The alerts sent the moment a problem happens are still the short English text.

## 111. Fix the app without a store build (2026-12-29)

Your request, from the daily report: a way to send a fix to the installed apps without
waiting for the stores. How it works and its limits: `OTA_UPDATES.md`.

1. **Merge the pull request:** your word. Nothing changes on any phone.
2. **It starts with the next store build**, when you want one. Raise the version in
   `app.json` first (1.1.0 is already published), and record here the commit both builds
   were made from.
3. **With that build, add one purpose in both stores' privacy forms:** Device ID, also
   used for Analytics (`OTA_UPDATES.md`, *Privacy*).
4. **Turn on two-step sign-in for the Expo account**, if it is not on: whoever holds the
   account can send an update to customers.
5. **Prove it once** on a test build before the first real use: publish to `preview`, see it
   arrive, roll it back.
6. After that, each fix you want to send is one approval from you.

## 112. Options that start ticked, for each product (2026-12-29)

Your request: some options, such as lettuce and cheese, start ticked and the customer unticks
them, and you choose them for each product in the console.

1. **Merge the database change** (pull request #697): done 2026-12-29.
2. **Apply `20261230120000_product_default_options`:** done 2026-12-30, by you in the Supabase
   SQL editor (`MIGRATIONS.md` §107).
3. **Merge the console and app change** (pull request #698): done 2026-12-30. The console has a
   new tab, Menu > Options.
4. **Choose the options yourself** in Menu > Options, product by product.
5. **Build the app for both stores:** version 1.2.0, §113. Versions 1.0 and 1.1.0 never tick
   anything. After it, a change in the console needs no new version.
6. **Tell the kitchen** before the new version goes out: the ticket lists what the customer
   kept. An order from an old version still arrives with nothing ticked, and that does not mean
   "without lettuce".

## 113. App version 1.2.0, to both stores (2026-12-30)

Your words, 2026-12-30: "راح نسوي اصدار جديد اليوم نرفعه سوي كل شي" (we make a new version
today and upload it, do everything).

**What 1.2.0 holds, beyond 1.1.0:** options that start ticked (§112), app updates without a
store build (§111) and the Snapchat link in Profile. It also carries `node-forge` 1.5.0, a build
tool only.

1. **DONE: raise the version to 1.2.0** in `apps/mobile/app.json` (#699, `f501b5c`).
2. **DONE: build both apps**, from `f501b5cebebb8657c06fb08e17de8835c02434a5`. **That commit is
   the `store_commit`** every later app update for 1.2.0 needs (`OTA_UPDATES.md`).
   - iOS 1.2.0 (6), EAS build `09e0169f-6987-471a-8bed-98f9511501f7`, in TestFlight.
   - Android 1.2.0 (versionCode 10), EAS build `f9ff772b-e3a5-4938-82ca-9242f8cfd66b`.
3. **DONE: privacy forms.** Device ID also used for Analytics, in both stores (§111 step 3).
4. **DONE: reviewer notes.** The test-order text is in both stores (`APP_STORE_SUBMISSION.md`
   §11). Google's field holds 500 characters, so it carries a short form; it also dropped the old
   "Payment is cash only", which was no longer true.
5. **DONE: sent to both stores, 2026-12-30.** You tried the TestFlight build first: "its good /
   go ahead and submit it for review" (05:04 UTC).
   - App Store: submitted 05:09 UTC.
   - Google Play: submitted about 05:22 UTC, full rollout.
   - Read live before sending: card payment, cash and the first-order gift ON, loyalty OFF, and 25
     product option groups with options that start ticked.
   - Until both reviews end, do not change those switches or the reviewer sign-in.
   - **Both stores release 1.2.0 by themselves once it is approved**, on your word that day (card
     "Release automatically", then "also Google"). Apple: *Automatically release this version*.
     Google: managed publishing OFF, so every later approved change also goes live at once.
   - Android was not tried on a phone.
6. **After each store shows 1.2.0,** raise that platform's number in `public/app-version.json`.
   - **Android: live 2026-12-30.** Google approved it within 50 minutes; at 06:09 UTC the
     production track and the public Play page both showed 1.2.0. Raised in the pull request that
     adds this line.
   - **iOS: live 2026-12-30, 14:25 UTC**, read from Apple's public lookup for Saudi Arabia. Raised
     in the pull request that adds this line. Until it merged, iPhone customers on 1.1.0 saw no
     update message, because the number was still 1.1.0.

## 114. The customer's location for the drivers (2026-12-30)

Your request, 2026-12-29: the location the customer picks does not reach the drivers' app. A map
link in the address did not work (your test, 2026-12-30): it showed as text only. Lazywait's own
orders carry the point in a field its description does not mention, so we now send that field. The
printed invoice does not change, and no new app version is needed.

**Done 2027-01-01. Nothing is left for you here.**

1. ☑ **Merged** (#703, `144c64a`) and `lazywait-sync` **deployed** as version 40, 2026-12-30
   19:47 UTC, on your card. All 9 files read back identical; `verify_jwt` is still false.
2. ☑ **First test, 2026-12-31: no home icon.** Lazywait accepted the order but did not save
   `location`. They answered that our request was right and that they would fix their side.
3. ☑ **Second test, 2027-01-01: the home icon and the distance show** in the drivers' app. We
   changed nothing in between.

## 115. The delivery minimum after the discount (2026-12-30)

Your request, 2026-12-30: the delivery minimum is SAR 25, and an order that a discount takes under
25 must not get delivery. Before this, 28.00 less the 15% gift (23.80) was delivered.

**State 2026-12-31:** steps 1 and 2 are done (#704, `974ccac`; applied 03:41:30 UTC). Step 3: you
chose not to send it now. The clear message goes out with the next store version. Once the lockfile
change in #705 is merged, 1.2.0 can no longer receive an update without the store
(`DEPENDENCY_ADVISORIES.md` §4.24).

1. **Merge the pull request** that adds this section. The web version of the app follows it.
2. **Apply `20261231120000_delivery_minimum_after_discount`** (`MIGRATIONS.md` §108). From then on no
   app version can place such an order. Version 1.2.0 shows only its general error message until
   step 3.
3. **Send the update to phones** (`OTA_UPDATES.md`): `store_commit` is
   `f501b5cebebb8657c06fb08e17de8835c02434a5`. Version 1.2.0 then says why, and how much to add,
   before the customer tries to order. It would be the first update sent this way, so try it on a
   test build first. Versions 1.0 and 1.1.0 cannot receive it.

## 116. An order cancelled in Lazywait (2026-12-31)

Your request, 2026-12-31: when the cashier cancels an order in Lazywait, our system must show it.
Before this, the app order stayed open, or completed itself: SM-2026-000150 was cancelled in Lazywait
on 2026-12-30 and shows here as delivered and paid. For an order paid by card you chose "Cancel it
and refund the card". Rules: `LAZYWAIT.md`, *Order status from Lazywait*.

Steps 1 and 2 were done on one card choice naming both.

1. **Done 2026-12-31:** #706 merged as `04353d3`.
2. **Done 2026-12-31 05:09:20 UTC:** `20261231130000_pos_cancel_cancels_order` applied
   (`MIGRATIONS.md` §109). It changed no order. No deploy and no app version was needed.
3. **Check with one cash order:** place it, cancel it in Lazywait, and see it cancelled in our
   console within about 2 minutes, with the "Order cancelled" message on the phone.
4. **Tell the cashiers:** cancelling an app order in Lazywait tells the customer at once and, if it
   was paid by card, returns the money. It cannot be undone.

**What it does not cover.** An order already completed here stays completed. A pickup cash order
completes when it is paid, and a paid order nobody marks completes after 45 minutes (pickup) or 90
(delivery). SM-2026-000150 is not corrected.

## 117. The gift starts again for everyone (2026-12-31)

Your words, 2026-12-31: make sure each person takes the discount once only, not on more than one
order; and from now everybody has it, also those who already used it. Rules:
`DISCOUNTS_CAMPAIGNS.md`, *The first-order gift*.

**Once per person, read live 2026-12-31 05:19 UTC:** 13 orders carried the gift, by 12 customers.
Two of the 13 were cancelled, and no customer has two live gift orders.

Steps 1 and 2 were done on one card choice naming both.

1. **Done 2026-12-31:** #708 merged as `9ebbc3f`.
2. **Done 2026-12-31 05:26:11 UTC:** `20261231140000` applied (`MIGRATIONS.md` §110). From that moment a customer who used the
   gift before 05:17:54 UTC on 2026-12-31 has it once more, and a customer who used it after has
   used it. It deletes the old phone claims. No deploy and no app version.
3. **Try it** with an account that used the gift before: the card is back, the next order gets
   15%, and the order after that does not.

**Still open.** Two card payments of one customer, opened and paid at the same time, can both
carry the gift. To start the gift again another time, ask: it is one database call, on your word.

## 118. Loyalty on, with no points on the gift order (2026-12-31)

Your question, 2026-12-31: can we switch loyalty on now, and leave the first order, the one with the
discount, out of the points? Rules: `LOYALTY.md` §3d and §3e.

1. **Done 2026-12-31:** #710 merged, and `20261231150000_gift_order_earns_no_points` applied at
   05:51 UTC (`MIGRATIONS.md` §111).
2. **Done 2026-12-31:** #711 merged, and `20261231160000_no_points_with_another_discount` applied at
   05:58 UTC (points are never used with another discount: `LOYALTY.md` §3e, `MIGRATIONS.md` §112).
   The note at checkout reaches phones with the next store version; until then such an order is
   refused with the general error, and nothing is charged.
3. **Done 2026-12-31:** offers and loyalty terms v2.3 published at 05:59 UTC, both languages
   (`LOYALTY.md` §7). The plain copy inside the public legal page updates with the next web build.
4. **Switch loyalty on:** Admin, Settings, Loyalty Program. Keep the figures as they are: the
   terms state them (1 point per SAR, 0.05 SAR a point, 100 minimum, pickup only).
5. **Check with two pickup orders** from an account that does not order free: the one with the gift
   shows no points, the next one shows them, and they reach the balance when it is completed.

## 119. A safety lock on the live database (2026-12-31)

Your question, 2026-12-31: the app is live, so what protects it from an accidental change? You chose
to build the database lock first. What it refuses and what it does not: `MIGRATIONS.md` §113.

1. ☑ **Merge the pull request:** #713, done 2026-12-31.
2. ☑ **Apply `20270101120000_live_data_safety_lock`:** done 2027-01-01 by you in the Supabase SQL
   editor, and checked after it (`MIGRATIONS.md` §113). On your card choice the missing history row was
   added the same morning.
3. **Afterwards**, a refused command says `SAFETY LOCK: refused to ...`. If it was intended, run
   `select public.safety_unlock('why');` first, in the same run.

Read the same day, still open and each your decision:

- ☐ **Two-factor on your Supabase login.** The Team page shows it off, and it is the only owner.
- ☐ **Supabase tools in your Claude connector settings:** ask before each change, block pausing the
  project. The repository's guard hook does not see connector calls.
- ☐ **An outside check of the ordering server.** Sentry watches only the console website, and the alert
  emails are sent from Supabase itself.
- ☐ **A practice restore** (`BACKUP_RECOVERY.md` §6).

## 120. Safwa stops taking delivery orders at 02:30 (2026-12-31)

Your request: the last delivery order at Safwa is at 02:30, and pickup goes on until 03:00. What it
does: `MIGRATIONS.md` §114.

1. ☑ **Merge, and apply `20270101130000_safwa_delivery_night_cutoff`**: approved on your card,
   2026-12-31 23:44 Riyadh time; merged as `87ff609` (#718) and applied at 23:57.
2. ☑ **The first night was checked** at 02:31 on 2027-01-01: delivery paused until 11:30, pickup open.
3. **To take a delivery order later than that on one night**, resume delivery for Safwa in the console
   after 02:35.

## 121. The app's own name in Lazywait's reports (2026-12-31)

Your request, 2026-12-31, after Lazywait called you: app orders should stand out in Lazywait's
reports, under the source name `Spicy Meal App`. Today they come as `LWAPI`, mixed with the orders of
Lazywait's own app. Rules: `LAZYWAIT.md`, *Create Order payload*.

1. ☐ **Merge and put live the ERP change first.** The ERP knows our orders by `LWAPI`. Without it, app
   deliveries would leave the "LazyWait app" class in Delivery drivers.
2. ☐ **Merge the pull request** that adds this section. It changes nothing live.
3. ☐ **Deploy `lazywait-sync`,** on your word, while the branches are closed. No app version is needed.
4. ☐ **One pickup and one delivery test order** go straight to Lazywait's test branch `###` after the
   deploy, and must show `Spicy Meal App` as their source. They do not prove that a till prints the
   order or that the drivers' app shows it, so watch the first real orders of the day.
5. **If anything is wrong,** `lazywait-sync` goes back to the version before it.

Orders sent before the change keep `LWAPI`. A report that spans the change shows both names.

## 122. Our order number on the Lazywait ticket, and shorter numbers (2026-12-31)

Your requests, 2026-12-31, after SM-2026-000410 reached the branch as #146 but the customer saw no number.
Rules: `LAZYWAIT.md`, *Create Order payload*, and `MIGRATIONS.md` §115.

1. ☐ **Finish §121 first.** It changes the same function, and this builds on it.
2. ☐ **Merge the pull request.** This changes nothing live.
3. ☐ **Deploy `lazywait-sync`,** on your word, while the branches are closed. Each ticket then carries our
   number. If Lazywait refuses it, the order is sent again without it.
4. ☐ **Place one pickup and one delivery test order** and read them back: our number must be stored.
5. ☐ **Apply `20270103120000_short_order_numbers`**, by version. The next order is `SM-` and the next number.
   Orders already placed keep the long number.
6. ☐ **Apply `20270104120000_link_lost_pos_orders`**, by version, then **deploy `lazywait-payment-sync`,** on
   your word. An order whose answer was lost then finds its own number, usually within a minute or two of
   Lazywait's first event for it. When nothing fits exactly, staff keep today's warning and link it by hand.
7. ☐ Optional, faster: **deploy `lazywait-webhook`** on your word, then add a new Orders webhook in Lazywait that
   includes `order.created`.

## 123. Show closed branches, marked closed (2026-12-31)

A customer wrote on launch day that changing the branch does not work. The change itself works; what
the app did was hide every branch outside its working hours. This shows them, greyed, with "مغلق", and
they still cannot be chosen. Rules: `MIGRATIONS.md` §117.

1. ☑ **Merge the pull request:** #715, done 2027-01-01.
2. ☑ **Apply `20270102120000_show_closed_branches`:** done 2027-01-01 by you in the Supabase SQL editor,
   and checked after it (`MIGRATIONS.md` §117). It reaches every phone the next time the
   app reads the branches, with no store release.
3. ☐ **Check on a phone** between 12:00 and 17:00: Order type, Pickup. Tarout is in the list, marked closed, and
   "###" is not.

**From then on, giving a branch its location makes customers see it**, also while it is closed.

## 124. Fewer order checks in Lazywait (2027-01-01)

Your request, 2027-01-01, after Lazywait's page showed 234 errors and 10,555 of 100,000 requests used. Rules
and numbers: `LAZYWAIT.md`, *How often an order is read*.

1. ☐ **Merge the pull request.** It changes nothing live.
2. ☐ **Apply `20270105120000_fewer_lazywait_checks`**, by version, while the branches are closed. No deploy and
   no app version is needed.
3. ☐ **The next evening,** compare the requests and errors on Lazywait's API page with the day before.
4. ☐ **The first time a driver marks an order picked up** in Lazywait's drivers' app, check that "On the way"
   arrives within a minute. If it does not, Lazywait sends no event for it, and the message can be up to 30
   minutes late.
