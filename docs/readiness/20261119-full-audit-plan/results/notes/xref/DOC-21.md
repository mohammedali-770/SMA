# DOC-21 cross-references

For later packages and the cross-cutting audits. All paths are in the pinned
tree unless marked "current".

- **For the audit of `scripts/docs-check-ownership.mjs` (CI scripts package):**
  - the doc test is `rule.docs.some((d) => changedSet.has(d))` at line 140, so a
    rule is satisfied by any one listed document, and a document that was
    deleted counts as changed (`git diff --name-only` lists deletions), which
    was not exercised;
  - the exemption regex at line 122 is `/docs-exempt:\s*([a-z0-9-]+)\s*[—–-]\s*(.+)/gi`
    and is applied to every commit message in the range, so one commit's
    `docs-exempt: <rule-id>` exempts the rule for the whole pull request, and an
    id that names no rule is accepted silently (the map is not consulted);
  - the script has no test (no file under `scripts/` or `.github/` references
    `globToRegExp`); see F-DOC-21-005;
  - when no base ref resolves it prints a message and exits 0 (lines 93-99),
    which is a pass; `docs.yml` uses `fetch-depth: 0` to avoid that.
- **For X17 (documentation truth) and X18 (change control):** F-DOC-21-001 to
  -005 are the map's own weaknesses; `Documentation (generated + ownership)` is
  not a required status check per `CLAUDE.md` §12 (live ruleset, Phase 7).
- **For the Lazywait package (EFL) and X03/X04:** `_shared/posPaidFlag.ts` has no
  owning-document rule (F-DOC-21-003). Its document is `docs/LAZYWAIT.md`
  (`:403`, `:477`).
- **For X01:** `_shared/adminAuth.ts` is the common admin gate of seven Edge
  Functions and is on no ownership rule (F-DOC-21-003); `staff-accounts` was
  unmapped until the current tree (F-DOC-21-002).
- **For the order-integrity package:** two migrations redefine
  `public.order_integrity_watchdog()` without `watchdog` in their file name
  (`20261013120000_payment_refund_visibility.sql:290`,
  `20261016120000_refund_retry_backoff.sql:449`), so the `watchdog-rules` rule
  never matched them (F-DOC-21-004).
- **Rules naming documents:** every `docs` path of every rule exists in both
  trees. Documents that carry an ownership obligation: `PAYMENTS.md`,
  `integrations/Moyasar_API_Reference.md`, `OWNER_ACTIONS.md`, `CLAUDE.md`,
  `ADMIN_PUSH_NOTIFICATIONS.md`, `WHATSAPP_LOGIN.md`, `LAZYWAIT.md`,
  `integrations/Lazywait_API_Reference.md`, `account-deletion-scheduler.md`,
  `DISCOUNTS_CAMPAIGNS.md`, `BRANCH_ONBOARDING.md`, `LOYALTY.md`,
  `ORDER_CONFIRMATION_FLOW.md`, `ORDER_INTEGRITY_WATCHDOG.md`,
  `OPERATIONS_HEALTH_CENTER.md`, `OPERATIONS_ALERTS_DIGEST.md`, `MIGRATIONS.md`,
  `MAPS.md`, `OTP_AUTOFILL.md`, `DEPLOY.md`, `RELEASE_CHECKLIST.md`,
  `SECURITY_REVIEW.md`, `PLAY_STORE_SUBMISSION.md`, `APP_STORE_SUBMISSION.md`,
  `store/LISTING_COPY.md`, `SENTRY_WEB_OBSERVABILITY.md`; current adds
  `ARCHITECTURE.md`. Those packages should check the document still says what
  the rule's `why` says it records.
