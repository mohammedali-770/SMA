# Spicy Meal documentation

Spicy Meal is First Taste Trading Company's ordering platform: a customer app for iOS, Android and web, a staff and admin console, and a Supabase backend that connects them to the branch point-of-sale.

This is the entry point to everything written about it. If you are looking for something specific, use [find it by task](#find-it-by-task). If you are new, read [Architecture](ARCHITECTURE.md) and then the runbook for whatever you are about to touch.

## How this documentation stays true

Documentation rots. This set is built so that the parts most likely to rot cannot, and the rest is forced to keep up. Every document belongs to exactly one of three layers, and the layer determines who maintains it and what happens when it falls behind.

| Layer | What it is | Kept true by |
| --- | --- | --- |
| **Generated** | Inventories: routes, Edge Functions, database objects, tests, environment variables, CI gates | A generator rewrites them from source. `npm run docs:check` fails CI if they drift. |
| **Owned** | Runbooks, integration contracts, operational decisions | [`ownership.json`](ownership.json) maps source paths to the document that must change with them. CI fails a change that touches owned code without touching its document. |
| **Curated** | Architecture, manuals, decision records | Human judgement, review, and the rule in [CLAUDE.md §14](../CLAUDE.md) that documentation changes ship in the same pull request as the behaviour they describe. |

The practical consequence: **adding a route, an Edge Function, a table or an environment variable turns CI red until you regenerate.** Changing payments, push, WhatsApp sign-in, the POS integration, account deletion, the order lifecycle, maps or a deploy path turns CI red until you update the owning document. That is deliberate. See [Contributing to the documentation](CONTRIBUTING.md).

```sh
npm run docs:generate   # rewrite the generated reference
npm run docs:check      # what CI runs: drift + ownership + recorded-hash freshness + the test-phone-number allowlist
```

> **A standing warning about live state.** Nothing in this repository can prove what production currently holds. Source describes source. Dashboard settings, deployed function versions, Supabase configuration and store console state all change independently of Git. Where a document states a live fact it carries the date it was verified and how. Treat an undated live claim as unverified, and check it read-only rather than assuming — or writing.

## Find it by task

### I am changing something

| I want to… | Start with |
| --- | --- |
| Understand how the pieces fit together | [Architecture](ARCHITECTURE.md) |
| Find the code behind a screen or panel | [Application surface](reference/app-surface.md) |
| Know what an Edge Function does and how it deploys | [Edge Functions](reference/edge-functions.md) |
| Find a table, RPC or policy | [Database objects](reference/database.md) |
| See whether something is already tested | [Test inventory](reference/testing.md) |
| Know which environment variables exist and which are public | [Environment variables](reference/environment.md) |
| Know which CI check is which | [CI gates and scripts](reference/ci-and-scripts.md) |
| Write or change a migration | [Migration workflow](MIGRATIONS.md), whose ledger records every apply · the current position is [CLAUDE.md §8](../CLAUDE.md) (re-derive the counts, do not quote them) · [the 2026-08-12 snapshot](MIGRATION_RECONCILIATION_20260812.md) is historical |
| Follow the repository's change-control rules | [CLAUDE.md](../CLAUDE.md) · [AGENTS.md](../AGENTS.md), the rules an automated reviewer applies |
| Add or change documentation | [Contributing to the documentation](CONTRIBUTING.md) |

### I am operating the system

| I want to… | Start with |
| --- | --- |
| Run a shift on the admin console | [Staff manual](STAFF_MANUAL.md) |
| Handle an incident | [Incident response](INCIDENT_RESPONSE.md) |
| Undo something that shipped | [Rollback](ROLLBACK.md) |
| Understand an alert I have been paged about | [Operations alerts digest](OPERATIONS_ALERTS_DIGEST.md) · [Health center](OPERATIONS_HEALTH_CENTER.md) |
| Investigate a stranded or missing order | [Order integrity watchdog](ORDER_INTEGRITY_WATCHDOG.md) · [Order confirmation flow](ORDER_CONFIRMATION_FLOW.md) |
| Run or change the loyalty programme | [Loyalty](LOYALTY.md) |
| Handle an online payment, a duplicate payment or a refund | [Payments](PAYMENTS.md) |
| Bring a new restaurant branch online | [Branch onboarding](BRANCH_ONBOARDING.md) |
| Remove a restaurant branch | [Branch deletion](BRANCH_DELETION.md) |
| Restore data | [Backup and recovery](BACKUP_RECOVERY.md) |
| See what needs a decision from the owner | [Owner actions](OWNER_ACTIONS.md) |
| Judge whether the product can launch at all | [Go-live readiness](GO_LIVE_READINESS.md) |
| Know what must be fixed or decided before card payments go live | [Card-payment gaps](readiness/20261113-card-payments-gaps.md): 31 verified product, code and configuration gaps, 12 to fix and 9 to decide, read before [Owner actions §47.15 and §47.17](OWNER_ACTIONS.md) |

### I am releasing

| I want to… | Start with |
| --- | --- |
| Ship a release | [Release checklist](RELEASE_CHECKLIST.md) |
| Understand how deployment works | [Deploy](DEPLOY.md) |
| Build for a store or TestFlight | [Mobile guide](../README_MOBILE.md) |
| Submit to Google Play, or look up a Play declaration | [Play store submission](PLAY_STORE_SUBMISSION.md) |
| Submit to TestFlight or the App Store, or look up an Apple declaration | [App Store submission](APP_STORE_SUBMISSION.md) |
| Write or change store listing copy | [Listing copy](store/LISTING_COPY.md) |
| Check dependency advisories | [Dependency advisories](DEPENDENCY_ADVISORIES.md) |
| Move off the legacy Supabase API keys (end-2026) | [Supabase API keys](SUPABASE_API_KEYS.md) |
| Know the Node version | [Node version](NODE_VERSION.md) |
| Follow branch policy | [Git branches](GIT_BRANCHES.md) |

### I am working on an integration

| Integration | Document |
| --- | --- |
| Lazywait POS | [Lazywait](LAZYWAIT.md) · [API reference](integrations/Lazywait_API_Reference.md) · [pilot](LAZYWAIT_PILOT.md) · [open questions](lazywait-delivery-open-questions.md) |
| WhatsApp sign-in and OTP | [WhatsApp login](WHATSAPP_LOGIN.md) · [OTP autofill findings](OTP_AUTOFILL.md) · [Zero-Tap sign-in restoration — proposed design](ZERO_TAP_SIGN_IN.md) |
| Push notifications (customer app, Expo) | [Owner actions §10](OWNER_ACTIONS.md) · [CLAUDE.md §7](../CLAUDE.md) |
| Messages after an order (rating, survey, Google Maps) | [Messages after an order](ORDER_FOLLOW_UPS.md) |
| Push notifications (staff console web push, a separate channel that never reaches a customer) | [Admin push notifications](ADMIN_PUSH_NOTIFICATIONS.md) |
| Payments (Moyasar) | [Payments](PAYMENTS.md) — the runbook, read this first · [API reference](integrations/Moyasar_API_Reference.md) · [static-IP proxy comparison](integrations/Moyasar_Static_IP_Proxy.md) · [how Saudi apps get fixed addresses](integrations/Saudi_Apps_Static_Egress_20261113.md) · [card-payment gaps](readiness/20261113-card-payments-gaps.md) · [Faster card payment: Apple Pay and saved cards — proposed design](FASTER_CARD_PAYMENT.md) |
| Maps | [Maps](MAPS.md) |
| Sentry | [Mobile](SENTRY_OBSERVABILITY.md) · [Web and admin](SENTRY_WEB_OBSERVABILITY.md) |
| Account deletion | [Deletion scheduler](account-deletion-scheduler.md) |
| Email | [Owner actions](OWNER_ACTIONS.md) |
| Personal data processing (the PDPL record of processing) | [Record of processing](RECORD_OF_PROCESSING.md) |

### I want to know why something is the way it is

| | |
| --- | --- |
| [Decision records](decisions/README.md) | Why a choice was made, what was rejected, and what it costs |
| [Discounts and campaigns](DISCOUNTS_CAMPAIGNS.md) | The schema, and the business questions still open |
| [Loyalty](LOYALTY.md) | How points are earned and spent, the four rules that shape it, and the corrected customer terms |
| [Legal documents audit](LEGAL_DOCUMENTS_AUDIT.md) | Every live legal document read against the code: what was false, what was corrected, and what was verified accurate |
| [Offers & loyalty terms draft](legal/OFFERS_LOYALTY_TERMS_DRAFT.md) | The published v2.2 text (reproduced), the reasoning that fed it, and the acceptance and expiry analysis. Sections 1 to 4 and 6 are partly superseded: see the banner and [the 2026-11-26 state review](legal/DRAFTS_STATE_REVIEW_20261126.md) |
| Card-payment document drafts: [privacy](legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md) · [payment](legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md) · [cancellation and refund](legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md) · [terms](legal/TERMS_CONDITIONS_CARD_PAYMENTS_DRAFT.md) · [store answers](store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md) | The exact text to publish before customers can pay by card, with the evidence for each change ([Owner actions §47.15](OWNER_ACTIONS.md)). Read [the 2026-11-26 state review](legal/DRAFTS_STATE_REVIEW_20261126.md) first: it lists, per draft, the customer-facing sentences that no longer match the code or the live state. Nothing in it has been published |
| Privacy-policy correction drafts: [location uses](legal/PRIVACY_POLICY_LOCATION_USES_CORRECTION.md) · [map processor, closed](legal/PRIVACY_POLICY_MAP_PROCESSOR_CORRECTION.md) | Drafts for [Owner actions §43 and §34](OWNER_ACTIONS.md); the second is historical because `privacy_policy` v2.3 is live |
| [Security review](SECURITY_REVIEW.md) | Security posture and findings |
| [Security policy](../SECURITY.md) | How to report a vulnerability |

## Reference

Generated from source on every run. Do not edit by hand — see [`reference/`](reference/README.md).

- [Application surface](reference/app-surface.md)
- [Edge Functions](reference/edge-functions.md)
- [Database objects](reference/database.md)
- [Test inventory](reference/testing.md)
- [Environment variables](reference/environment.md)
- [CI gates and scripts](reference/ci-and-scripts.md)

## Historical evidence

Useful as provenance. **Not** current-state authority, and not a work queue.

| Document | What it is |
| --- | --- |
| [Migration reconciliation, 12 Aug 2026](MIGRATION_RECONCILIATION_20260812.md) | A dated read-only production migration snapshot (79 repository files, 85 live rows). Historical: the current position is in [CLAUDE.md §8](../CLAUDE.md) and the [ledger](MIGRATIONS.md) |
| [Migration application, 22 Aug 2026](MIGRATION_APPLICATION_20260822.md) | The record of the two 2026-08-22 applications |
| [Lazywait create-order latency, 27 Aug 2026](integrations/Lazywait_Create_Order_Latency_20260827.md) | A support ticket for Lazywait with four timestamped measurements of the POS create-order call |
| [Payment postponement](PAYMENT_POSTPONEMENT.md) | The payment freeze, 2026-07-29 to 2026-11-11, and why the code looked as it did. Superseded by [Payments](PAYMENTS.md) |
| [Migrations ledger](MIGRATIONS.md) | Historical workflow and provenance record; its classification counts are a dated Aug 7 snapshot |
| [Address delete runbook](MIGRATION_RUNBOOK_20260801_ADDRESS_DELETE.md) | A specific migration, start to finish |
| [Branch feature retention audit](BRANCH_FEATURE_RETENTION_AUDIT.md) | Evidence gathered before historical Git branches were deleted |
| [Button and field inventory](BUTTON_FIELD_INVENTORY.md) | Design-system migration inventory |
| [Health center baseline](OPERATIONS_HEALTH_CENTER_BASELINE.md) · [rollback](OPERATIONS_HEALTH_CENTER_ROLLBACK.md) | Point-in-time operational evidence |
| [Readiness reviews](readiness/) | Dated pull-request review evidence |
| [Full audit, 19–29 Nov 2026](readiness/20261119-full-audit-plan/results/REPORT.md) | Read-only audit of the whole repository: about 2,700 findings, no critical, 26 high issues, and a 25-item fix order. **Open items as of 1 Dec: [status](readiness/20261119-full-audit-plan/results/STATUS-20261201.md).** Plan: [PLAN.md](readiness/20261119-full-audit-plan/PLAN.md) |
| [App-hardening checklist, 11–18 Nov 2026](readiness/20261111-app-hardening-checklist.md) | Evidence table for all 43 checklist IDs and the prioritized action list. Created 2026-11-11 and amended in place through 2026-11-18, so its layers carry their own dates |
| [Development visual review](DEV_VISUAL_REVIEW.md) | Fixture-based review workflow |

## Where things live

```
README.md              project overview and local setup
README_MOBILE.md       Expo, EAS and mobile builds
PROJECT_STATUS.md      engineering and release status
CLAUDE.md              mandatory change-control rules
AGENTS.md              the rules an automated reviewer applies, indexed to CLAUDE.md
SECURITY.md            vulnerability reporting

docs/
  README.md            this page
  CONTRIBUTING.md      how to write and maintain documentation
  ownership.json       source path → owning document map, enforced in CI
  reference/           GENERATED — regenerate, never edit
  decisions/           architecture decision records
  integrations/        third-party API references
  legal/               customer-facing legal text, kept byte-accurate
  store/               store listing copy, bilingual, with its claims table
  readiness/           dated review evidence
  *.md                 runbooks, integration contracts, operational guides
```
