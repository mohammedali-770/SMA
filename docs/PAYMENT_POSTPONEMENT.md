# Payment & Refund Work — POSTPONED (history)

> **SUPERSEDED 2026-11-11. This document is now history.** The owner decided,
> in conversation: *"our payment is confirmed it will be through moyasar / make
> the required edits and remove unnecessary pices of code for other payment
> gateway and keep moyasar / if you miss any integration information form
> moyasar ask me I can provide"*. Moyasar is the payment provider. The Tap and
> Geidea code was removed on the branch `feat/moyasar-only-20261111`.
>
> **Start at [`PAYMENTS.md`](PAYMENTS.md)** for how payment works now, what is
> live, and the order of the owner steps to go live. Nothing live was changed by
> the decision: every apply, deploy, key, dashboard change, switch to live, the
> refund worker and the EAS build is still a separate owner approval
> ([CLAUDE.md §5 and §6](../CLAUDE.md)).
>
> Everything below is kept as the record of the freeze (2026-07-29 to
> 2026-11-11) and why the code looked the way it did. Where a passage read as a
> current instruction and is now wrong, a dated note says so beside it.

> **Status: POSTPONED (owner decision, 2026-07-29).**
> The payment gateway provider has **not been selected yet**. Until it is,
> nothing in the payment / payment-processing / refund area may be modified,
> deployed, scheduled or tested.
>
> **Nothing was deleted.** All payment code, migrations, database objects and
> deployed Edge Functions remain exactly as they were. The only live change
> made under this decision was **disabling the `payment-refund-worker` cron
> job** so no automated refund processing can start while the area is frozen.

This document was the authoritative record of the postponement, and is history since 2026-11-11 (see the note at the top). It supplemented,
and did not replace, the freeze that `CLAUDE.md` §6 then recorded.

> **UPDATE 2026-08-24 — a SECOND candidate provider now exists in the
> repository.** The owner said "maybe we will go with MOYASAR" and pointed at
> Moyasar's API documentation. A complete, tested, **inert** Moyasar integration
> was built on `claude/moyasar-payment-api-jy3gwb` so the choice can be made
> against real code instead of a brochure. **The postponement below still
> stands**: no provider has been selected, nothing was deployed, no migration was
> applied, no credential exists, and Moyasar is not enabled anywhere. See §9.

> **UPDATE 2026-09-14 — CASH IS THE LAUNCH PAYMENT METHOD, AND THE CUSTOMER
> NOW HAS TO CHOOSE IT.** Owner instruction, in these words: *"let the cash on
> delivery or the cash on branch be the current payment method / remove the
> message that say «الدفع الالكتروني غير متاح حاليا الدفع النقدي مفعل» / and do
> not let the payment method to be auto selected, the user has to select"*.
> Three consequences, all of them **client-side only**. See §11.

---

## 1. The decision

The owner instructed, on 2026-07-29:

- Ignore all payment gateway, payment processing and refund-related work.
- Do **not** modify, deploy, schedule or test any payment/refund functionality.
- Disable the `payment-refund-worker` cron job if it is active.
- Do **not** delete existing payment code or migrations.
- Continue with non-payment work only.
- Keep payment work clearly documented and postponed until the gateway is
  officially selected.

The existing Tap integration is treated as **provisional**. It is still wired
up in Production because live ordering depends on it, but it must not be
treated as the final provider choice, and no further work is to be built on
top of it until the decision is made.

## 2. What is frozen

> **History, 2026-11-11.** Nothing in this table is frozen any more; repository
> work keeping Moyasar the only provider is open ([CLAUDE.md §6](../CLAUDE.md)).
> Several files it names no longer exist: `_shared/tap.ts`, `tapVerify.ts`,
> `tapRefund.ts` and `geidea.ts` were deleted; the admin payment surface is now
> `src/components/admin/MoyasarPaymentPanel.tsx`, `src/lib/moyasarAdminTest.ts`,
> `src/components/admin/view/orders/PaymentDetails.tsx` and the payment slot of
> `IntegrationCard.tsx` — **`TapPaymentPanel.tsx` and `tapAdminTest.ts` were
> deleted**; the app's `TapWebView*.tsx` became `PaymentWebView*.tsx` and
> `features/checkout/paymentFlow*` was deleted; `tap-admin-test-return` became
> `payment-admin-test-return`. `tap-diag-temp` and `tap-return-probe` were
> deleted too (neither exists in `supabase/functions`). The current file list
> is the `payments` rule in [`ownership.json`](ownership.json).

No change of any kind — repository, Production, or configuration — may be made
to:

| Area | Includes |
| --- | --- |
| Payment Edge Functions | `payment-initiate`, `payment-verify`, `payment-webhook`, `payment-return`, `payment-test-config`, `payment-refund` |
| Tap diagnostic functions | `tap-admin-test-return`, `tap-diag-temp`, `tap-return-probe` |
| Shared payment helpers | `supabase/functions/_shared/tap.ts`, `supabase/functions/_shared/tapVerify.ts`, `supabase/functions/_shared/tapRefund.ts`, `supabase/functions/_shared/moyasar.ts`, `supabase/functions/_shared/moyasarVerify.ts`, `supabase/functions/_shared/moyasarRefund.ts` |
| Admin payment surface | `src/components/admin/TapPaymentPanel.tsx`, `src/components/admin/MoyasarPaymentPanel.tsx`, `src/lib/tapAdminTest.ts`, `src/lib/moyasarAdminTest.ts`, and the `payment` slot of `src/components/admin/IntegrationCard.tsx` |
| Checkout sessions | `checkout_sessions` table, its RPCs, and the checkout/session functions |
| Refund stack | `order_refunds`, `orders.refund_state` and its timestamp/failure columns, `claim_order_refund`, `finalize_order_refund`, `list_failed_order_refunds`, `order_refund_due`, `enforce_refund_state_transition`, `expire_stale_order_refund_claims`, `invoke_payment_refund_processor` |
| Scheduling | The `payment-refund-worker` cron job (and any new payment/refund schedule) |
| Provider configuration | The `payment`/`tap` row in `integration_settings`, Tap credentials, and the refund trigger secret in Vault |
| Payment business rules | Pricing→capture→settlement→refund policy, idempotency keys, retry policy |
| **Mobile client payment surface** | `apps/mobile/src/app/payment/**` (hosted-checkout and return routes), `TapWebView*.tsx`, `features/checkout/paymentFlow*`, `checkoutHandoff*`, `pendingSession*`, `webviewPolicy*`, `lib/payment.ts` |

Reopening any of the above requires **separate, explicit owner approval**
(`CLAUDE.md` §5 and §6).

### Exception granted 2026-08-24 — the `payment-test-config` admin gate

**One narrow exception has been approved, and it is worth reading precisely so it
is not later cited as broader than it was.** `payment-test-config` authorized its
callers on `profile.role = 'admin'` alone, with no check of the MFA assurance
level. That is the same defect fixed in `staff-accounts`, `email-test-config`,
`whatsapp-test-config` and `push-dispatch` on 2026-08-23; those four were fixed
then and this one was deliberately left, with a test asserting it stayed
unmodified, precisely because this table freezes it.

**Why it was worth an exception rather than waiting for the provider decision.**
This function is not the read-only diagnostics endpoint its name suggests. Its
`verify_order` action reaches `validateAndConfirmTapCharge`, which can mark a
real order paid. It cannot invent a payment — it confirms only on a genuine
CAPTURED charge retrieved from Tap — but an administrator who had never completed
TOTP could still drive payment-state writes on real orders, through the
service-role client, which bypasses RLS. Waiting for the provider decision would
have left that open indefinitely, and the fix touches no provider behaviour.

**What the exception covers:** the authorization gate. The function now calls
`public.is_admin()` (role **and** AAL2) through the caller's own client.

**What it does not cover, and what proves it:** no provider behaviour, charge
construction, verification logic, credential handling or configuration was
changed. The code-only diff — comments stripped — is the import, the caller
client, and the three gate lines. `supabase/functions/_shared/adminAuthWiring.test.ts`
now pins the Tap surface as a freeze tripwire: the four actions, the forced TEST
key, the TEST-mode guard on charge creation, and the `validateAndConfirmTapCharge`
call site. If a payment behaviour changes, that test fails — so the next change
here cannot ride in under an auth fix, which is exactly the failure mode the
mobile row below was added for.

> **History, 2026-11-26.** The Tap code is gone, so the test no longer pins
> Tap: it pins the Moyasar calls that replaced it, and asserts that
> `resolveTapConfig` is absent from `payment-test-config`
> (`supabase/functions/_shared/adminAuthWiring.test.ts`).

**Deployment is NOT covered.** `payment-test-config` remains at the deployed
version it had before this change until a separate §5 approval, so Production
still runs the role-only gate for it.

> **History, 2026-11-26.** That was true on 2026-08-24 and stopped being true
> on 2026-11-13, when the seven payment functions were deployed as one set;
> `OWNER_ACTIONS.md` §47.4 records that deploy as making the AAL2 admin gate
> live, and `GO_LIVE_READINESS.md` D3 records the exception closed on
> 2026-11-13. Live state read since: not known from the repository.

### Deployment was ATTEMPTED on 2026-08-24 and DELIBERATELY ABANDONED

The owner approved the deploy; it was stopped during the pre-deploy check and,
on being shown why, the owner chose to leave the function undeployed. The reason
is worth recording because it is not obvious and it applies to every future
payment deploy.

**Supabase bundles a function's dependencies at deploy time.** What is live for a
function is not "the repository" — it is the repository *as it was on the day
that function was last deployed*. `payment-test-config` was last deployed
**2026-07-10**, so its bundle carries July-era copies of the shared payment
helpers. Redeploying it would replace those with today's, as an unavoidable side
effect of shipping a four-line auth change.

Two of them have gained real logic since:

| helper | deployed bundle (2026-07-10) | repository today |
| --- | --- | --- |
| `_shared/tapVerify.ts` | confirms via `confirm_order_payment` only | adds the **session-first branch**: when `attempt.checkout_session_id` is set it calls `finalize_checkout_session`, which *creates the paid order* from the frozen snapshot |
| `_shared/lazywait.ts` | 6 exports (`lazywaitFetch`, `round2`, `parseRetryAfterMs`, …) | 30+, including `buildCreateOrderPayload`, `classifyCreateOrderResult`, `computePosNextAttempt`, `verifyWebhookSignature`, `POS_DEADLINE_MINUTES` — the whole POS confirmation lifecycle |

So the deploy would have pushed **checkout-session finalization and the POS
retry/deadline machinery into Production** under cover of an authorization fix.
That is squarely what §2 of this document freezes, and precisely the pattern the
mobile-row note below was written about. The auth exception above says "no
verification logic was touched" — true of the *diff*, and false of the *deploy*.
Those are different claims and this document should not let them blur.

**The same question applies to the four functions redeployed on 2026-08-23, and
the answer is partly verified and partly not.** Stating it precisely, because an
earlier draft of this paragraph claimed all four were "checked and NOT affected",
which the evidence does not support:

| function | pre-redeploy bundle | status |
| --- | --- | --- |
| `push-dispatch` | **inspected** before the write | `cors.ts`, `supabaseClient.ts`, `secrets.ts` were comment-stripped but structurally identical to the repository. **Verified.** |
| `email-test-config` | **inspected** before the write | same three helpers, same result. **Verified.** |
| `whatsapp-test-config` | **not inspected**, now unrecoverable | its `whatsapp.ts` / `whatsappSend.ts` were never read before being overwritten. |
| `staff-accounts` | **not inspected**, now unrecoverable | deployed 2026-08-23, hours before the redeploy, from the same repository state. |

For `whatsapp-test-config` the best available evidence is indirect but strong:
`whatsapp-send-otp` was deployed the **same day** (2026-07-09), bundles the same
two helpers, has never been redeployed, and was read back — its `whatsapp.ts` and
`whatsappSend.ts` are comment-stripped but structurally identical to today's,
same exports, same rate-limit constants (`maxPerHour: 5, maxPerDay: 10`), same
send path. That makes an unnoticed change to those helpers between the two
same-day deploys very unlikely. It is not the same as having read the artifact,
and it is recorded as inference rather than verification.

For `staff-accounts` the window between its first deploy and its redeploy was a
few hours of the same repository state, so there is no meaningful room for the
bundle to differ — but that too is reasoning, not inspection.

**A deployed bundle cannot be recovered once overwritten.** Supabase exposes only
the current version, so the pre-redeploy artifacts for those two are gone. The
lesson for next time is to read a function's bundle *before* overwriting it,
which is what caught the payment divergence here and what was not done for those
two. The payment helpers remain the only case where a divergence was actually
found.

**Current state (as of 2026-08-24; superseded 2026-11-13, see the note under
"Deployment is NOT covered" above):** `payment-test-config` is fixed in the
repository and still runs the role-only gate in Production. Reopening this needs the freeze lifted, or
an explicit decision to ship the current payment helpers with it — a
payment-behaviour decision, not an authorization one.

**The mobile row is new (2026-08-19), and it was added because the omission had
already cost something.** The freeze table and the `payments` ownership rule both
listed only Edge Functions and database objects, so a change to the app's own
payment surface fired no CI rule and matched nothing in this document. A branch
took a self-declared "scoped exception" to the freeze in `CheckoutScreen.tsx`,
recording an owner instruction that had not been given, and nothing flagged it —
it was caught by reading the commit body. The ownership rule now covers these
paths, so the next one fails CI unless this document changes with it.

**One honest limit.** `CheckoutScreen.tsx` is deliberately **not** in the
`payments` rule: it is the whole order screen, not a payment module, and a rule
that fires on every checkout edit gets exempted on every checkout edit. It is
covered by `order-lifecycle` instead, so a change there still has to update
`docs/ORDER_CONFIRMATION_FLOW.md` — which is where the two payment-specific
catches inside it are described. That is a weaker gate than this one: it demands
documentation, not reconciliation against the freeze. Read the payment catches in
that file as frozen even though the rule pointing at them is not the payments
rule.

## 3. What changed on 2026-07-29

Exactly one live change:

```sql
select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'payment-refund-worker'),
  active := false
);
```

Verified afterwards:

| Check | Result |
| --- | --- |
| `payment-refund-worker` | jobid 6, schedule `*/5 * * * *`, **`active = false`** |
| Job row / schedule / command | **preserved** — disabled, not dropped |
| `invoke_payment_refund_processor()` | still exists, unchanged |
| `expire_stale_order_refund_claims()` | still exists, unchanged |
| `order_refunds`, `claim_order_refund`, `finalize_order_refund` | still exist, unchanged |
| Migration count | 62 live rows, unchanged |
| Orders / enrolled refunds / refund rows | 23 / 0 / 0 — unchanged |

Nothing else was touched: no function was redeployed, no migration was
applied, no secret was rotated or removed, no repository file was edited.

## 4. The five operational crons stay ACTIVE

> **History, 2026-11-26.** The five jobs and ids below are the list of
> 2026-07-29. The migrations in the repository now schedule twelve distinct
> jobs (recomputed from `cron.schedule` calls in `supabase/migrations`),
> `payment-refund-worker` among them, which was switched on 2026-11-19 and read
> active on 2026-11-24 (`PAYMENTS.md` §6).

Disabling the refund worker must not be confused with pausing operations.
These remain active and are **not** part of the payment freeze:

| Job | id | Schedule | Purpose |
| --- | --- | --- | --- |
| `account-deletion-processor` | 1 | `* * * * *` | Store-compliance account deletion |
| `lazywait-sync` | 2 | `* * * * *` | Lazywait POS order sync |
| `order-integrity-watchdog` | 3 | `*/2 * * * *` | Observe-only order integrity monitoring |
| `operations-alerts-evaluator` | 4 | `*/5 * * * *` | Internal operations alerts |
| `operations-digest-generator` | 5 | `0 * * * *` | Internal AR/EN daily digest |

## 5. Live payment state at the time of postponement

Recorded so the state can be compared when the area is reopened.

- **Tap integration row** (`integration_settings`, `payment`/`tap`):
  `enabled = true`, credentials present (3 secret keys / 5 public keys).
  **Deliberately left enabled** — customers place orders through the live
  checkout, and disabling the provider row would break ordering. Postponement
  freezes *work on* payments; it does not switch off the running checkout.
- **Deployed payment Edge Functions** (all left as-is): `payment-initiate` v6,
  `payment-webhook` v4, `payment-return` v6, `payment-verify` v2,
  `payment-test-config` v3, `payment-refund` v1, `tap-admin-test-return` v2,
  `tap-diag-temp` v2, `tap-return-probe` v2.
- **Refund trigger secret**: provisioned in Vault, retained, never printed.
  Without it `payment-refund` returns `503` and processes nothing — a second,
  independent reason no refund can run while the worker is disabled.

  > **Corrected 2026-11-11.** The secret is not read from Vault. Both
  > `payment-refund` and the driver `invoke_payment_refund_processor()` read
  > `refund_trigger_secret` from the payment row's `secret_config`. A read-only
  > check on 2026-11-11 found no such secret in Vault. A names-only read the
  > same day listed the key on the payment row (`BACKUP_RECOVERY.md` §4.3); its
  > value was not read, so whether it is non-blank is unknown (check by length,
  > `OWNER_ACTIONS.md` §47.16). No migration creates it and no console field
  > sets it. See
  > [`PAYMENTS.md`](PAYMENTS.md) §6.
  >
  > **Settled 2026-11-13:** present on the payment row, length 64
  > ([`PAYMENTS.md`](PAYMENTS.md) §1 and §6), so nothing needs generating.
- **Data**: 23 orders, **0 paid**, **0** orders enrolled for refund
  (`refund_state` all `none`), **0** rows in `order_refunds`,
  9 `payment_records`.

Because zero orders are enrolled for refund and zero refund rows exist, the
disabled worker has **no backlog**. Nothing is queued and waiting.

## 6. Retained payment migrations (applied, not to be edited)

All of these are already applied to Production and are **never** to be edited
(`CLAUDE.md` §8, `docs/MIGRATIONS.md` §2). They stay exactly where they are:

| Repository file | Live version |
| --- | --- |
| `20260709140000_payment_methods.sql` | `20260709111046` |
| `20260712120000_tap_payments.sql` | `20260712070033` |
| `20260712160000_checkout_sessions.sql` | `20260712185657` |
| `20260712170000_checkout_sessions_hardening.sql` | `20260713044036` |
| `20260724120000_order_confirmation_state_machine.sql` | `20260729074810` |
| `20260724180000_tap_reference_order_opaque.sql` | `20260729080617` |
| `20260729090000_payment_refund_scheduler.sql` | `20260729112224` |

Any future change is a **new** migration, applied only through the
owner-approved `apply_migration` workflow.

## 7. Open design question to settle BEFORE reopening

This is recorded here because it is the strongest reason the worker must stay
disabled — it is **not** being fixed now, because the payment area is frozen
and the fix depends on which provider is chosen.

`classifyRefundResponse()` in `supabase/functions/_shared/tapRefund.ts`
resolves three outcomes: `succeeded`, `failed`, and `pending`. `pending`
covers everything ambiguous — in-flight, undocumented status, 5xx, timeout,
transport error — and a `pending` outcome **releases the claim so the refund
is retried later**.

That is the right conservative choice for a *manual* process: it never tells a
customer a refund completed when it may not have, and never writes off a
refund that may still succeed. But combined with an automatic every-5-minutes
scheduler it is a **double-refund risk**, because Tap's `reference.merchant`
is a reconciliation reference, **not** a provider-side idempotency key: a
refund that actually succeeded but returned ambiguously would be re-attempted.

`expire_stale_order_refund_claims()` mitigates *stuck leases* (it escalates a
stale `processing` claim to `failed`/`lease_expired` rather than retrying it),
but it does not change the in-function `pending` release path.

### UPDATE 2026-08-19 — Tap answers this, with a 24-hour caveat

Researched from Tap's public documentation (the Tap reference, deleted on
2026-11-11 and kept in git history),
under an explicit owner instruction to investigate Tap. **Not confirmed by Tap and
not tested against a live account.**

Tap **does** provide a true idempotency key: `reference.idempotent` restricts
duplicate transactions on Authorize, Charges **and Refunds** — the same string
returns the first response instead of initiating a second refund. Tap also
documents a refund retrieve endpoint.

Two things follow, and they pull in opposite directions:

1. **The refund path now sends it.** `buildRefundBody` previously sent only
   `reference.merchant`, which is exactly the "reconciliation reference, not an
   idempotency key" this section describes. It now sends `reference.idempotent`
   as well.
2. **The key expires after 24 hours.** A refund retried beyond that window is a
   genuinely new refund as far as Tap is concerned. So the double-refund risk is
   **bounded, not eliminated**, and the every-5-minutes worker could still cross
   that boundary on a long-stuck refund.

**This section therefore stands.** The worker stays disabled. What has changed is
that the remaining work is now specific rather than open-ended: either confirm
`GET /v2/refunds/{id}` can resolve an ambiguous attempt (Q3 in the Tap
reference, deleted 2026-11-11), or make the claim/release path refuse to retry past the idempotency
window and route those refunds to human review instead.

**A related defect was found and fixed in the same pass.** The CHARGE payload had
`idempotent` at the top level, where Tap's schema does not define it, so charge
idempotency had never been active at all — a retried `payment-initiate` could
have created a second charge. Nothing was affected in practice because online
payment has never been enabled. See the Tap reference §2 (deleted
2026-11-11).

**Before any automated refund processing is re-enabled**, the chosen provider
must supply either a true idempotency key on the refund endpoint, or a
reliable refund-status lookup that can resolve an ambiguous attempt before a
retry. If neither exists, ambiguous refunds must route to human review instead
of being retried automatically.

### UPDATE 2026-08-24 — Moyasar answers this the OTHER way, and better

Researched from Moyasar's public documentation
(`docs/integrations/Moyasar_API_Reference.md` §4). **Not confirmed by Moyasar and
not tested against a live account.**

Moyasar takes the two halves of the requirement above and swaps which one it
satisfies.

1. **It has no refund idempotency key at all.** `given_id` is documented for
   `POST /v1/payments` only; no idempotency parameter is documented on
   `POST /v1/payments/{id}/refund` — nor on `POST /v1/invoices`, which is the
   call our checkout actually makes. On that axis Moyasar is **worse than Tap**,
   which at least offers a 24-hour `reference.idempotent` on refunds.
2. **It has the reliable status lookup that Tap only maybe had.**
   `GET /v1/payments/{id}` returns `status`, the cumulative `refunded` amount in
   minor units, and `refunded_at`. Those three fields answer "did my ambiguous
   attempt actually land?" precisely, which is exactly the second option this
   section demands.

`resolveRefundFromPayment()` in `supabase/functions/_shared/moyasarRefund.ts`
implements that resolution, and `payment-refund` runs it **before any retry**
rather than re-POSTing blind. A refund whose timestamp is set but whose amount
does not reconcile resolves to `refund_ambiguous_needs_review` and is parked for
a person — never retried, because a retry is the one action that could send the
money twice.
A lookup that answers 2xx with a body that is not that payment (empty, not JSON,
an error object, another payment) is treated as *unknown*, not as "nothing
refunded": `reconcileFromLookupBody()` returns `null` and the worker releases the
row untouched (audit finding H02, fixed 2026-11-29).

The missing invoice idempotency is handled the same way, one step earlier: the
initiate path never retries a failed invoice create. It looks the invoice up by
the per-attempt reference in its metadata and adopts the existing one, and if
that lookup fails it creates nothing at all.

**This section still stands and the worker stays disabled.** What has changed is
that for Moyasar the §7 blocker is now a *code review* rather than an open
question about the API. Re-enabling the worker remains a separate, explicit owner
action under §5, and would additionally need the provider to be chosen, the
account to exist, and the behaviour to be proven in the sandbox.

### Committed but DORMANT — the Tap card interop plugin (2026-08-19)

> **History, 2026-11-11. The plugin was deleted.** `withTapCardInterop.js` and
> its test were removed with the rest of the Tap code. The activation step
> below no longer applies; do not recreate the plugin. The app now uses no
> card SDK: Moyasar's hosted page runs in the in-app WebView
> ([`PAYMENTS.md`](PAYMENTS.md) §5).

`apps/mobile/plugins/withTapCardInterop.js` exists and is unit-tested, and is
**deliberately not listed in `app.json` → plugins**. It therefore runs on no
build and changes no binary. `card-react-native` is not a dependency, online
payment is disabled, and the agreement is not signed.

It is committed dormant on purpose: the finding it encodes is easy to lose and
expensive to rediscover. `card-react-native` ships a legacy paper view manager
with no `codegenConfig`, so under the mandatory New Architecture on RN 0.86 it
renders on Android (interop is on by default) but **fails silently on iOS**,
where `RCTLegacyViewManagerInteropComponentView` matches a hardcoded allowlist
that no third-party component is in. The library's own error message blames the
build, so the cause is not where anyone would look. Full detail was in the
Tap reference §4.1, deleted on 2026-11-11 and kept in git history.

**To activate**, once the SDK is installed and the freeze is lifted, add
`"./plugins/withTapCardInterop"` to the plugins array. That is a payment change
and needs its own owner approval.

**Still unproven:** that the card fields render once registered, and that Tap's
Android SDK does not collide with Expo SDK 57. Both need an EAS build on a real
device — neither can be settled from source.

## 8. Resume checklist (when the gateway is officially selected)

> **Superseded 2026-11-11.** The gateway is selected. The current, ordered list
> of owner steps is [`PAYMENTS.md`](PAYMENTS.md) §7, and the go-live checks are
> §9 there. The list below is kept as written.

Each item requires its own explicit owner approval — none of it is authorized
by this document.

1. Record the selected provider and supersede this document. Two candidates now
   have working code: Tap (§5, already wired to Production) and Moyasar (§9).
   §9.4 is the comparison to decide from.
2. Decide the migration path for the provisional Tap integration (keep,
   replace, or run both during a transition).
3. Resolve §7: confirm provider idempotency / status-lookup guarantees, and
   rework `classifyRefundResponse()` and the claim/release path accordingly.
4. Re-review `payment-refund` end to end against the chosen provider.
5. Re-test in a non-production context — never against live customer orders.
6. Re-enable the worker only after 3–5 pass:
   ```sql
   select cron.alter_job(
     job_id := (select jobid from cron.job where jobname = 'payment-refund-worker'),
     active := true
   );
   ```
7. Verify the first scheduled runs against a zero backlog before any real
   refund is allowed to flow.
8. Update `docs/MIGRATIONS.md`, `PROJECT_STATUS.md` and `CLAUDE.md` §6.

## 9. Moyasar — the second candidate (2026-08-24)

> **Updated 2026-11-11: Moyasar is chosen.** It is the only provider, and the
> integration described here was extended and changed on
> `feat/moyasar-only-20261111`. Read [`PAYMENTS.md`](PAYMENTS.md) for what it
> does now. The cross-provider material in §9.4 to §9.6 describes a two-gateway
> codebase that no longer exists. "Four things keep it inert" in §9.1 was true
> on 2026-08-24; on 2026-11-11 the payment row named `moyasar` with a test key
> saved, and what kept it inert was the unapplied migration and the July
> deployed bundles (`PAYMENTS.md` §1). **Updated 2026-11-26:** that too ended on
> 2026-11-13, when the migrations were applied and the seven functions deployed;
> read live 2026-11-24, `online_payment_enabled` is `true` (`PAYMENTS.md` §1).
> The "four things" at the end of this section are history.

**Status: BUILT, INERT, NOT CHOSEN.** The owner said "maybe we will go with
MOYASAR" and supplied `https://docs.moyasar.com/api/api-introduction`. That is an
instruction to build the integration, not a decision to adopt the provider, so
what exists is a complete implementation that does nothing until somebody
deliberately turns it on.

### 9.1 What was added, and what it cannot do

| Added | |
| --- | --- |
| `supabase/functions/_shared/moyasar.ts` | Amounts, config resolution, invoice payload, status maps, webhook token check, verification binding, sanitizers |
| `supabase/functions/_shared/moyasarVerify.ts` | Invoice + payment retrieval, validate-and-confirm, invoice reconciliation |
| `supabase/functions/_shared/moyasarRefund.ts` | Refund body, response classification, resolve-before-retry |
| `supabase/migrations/20260824100000_moyasar_payment_provider.sql` | `payment_records.provider_checkout_ref`, provider-generic `begin_payment_attempt` / `begin_session_attempt` |
| `src/components/admin/MoyasarPaymentPanel.tsx`, `src/lib/moyasarAdminTest.ts` | Admin readiness + sandbox test |
| `supabase/tests/moyasar_begin_attempt_test.sql` | Ten cases against a fresh 98-migration database (as of 2026-08-24; the file now has 13 numbered cases and covers `20261003120000` too): the double-charge guard, provider scoping, expiry, fail-closed preconditions, service-role-only grants |
| `docs/integrations/Moyasar_API_Reference.md` | The researched API reference |
| Moyasar branches in `payment-initiate`, `payment-verify`, `payment-webhook`, `payment-refund`, `payment-test-config` | Dispatch only |

**Nothing about this is live, and four independent things keep it that way:**

1. `integration_settings.provider_name` is not `'moyasar'`, so every payment
   function falls through its Moyasar branch without entering it.
2. No Moyasar credential exists — not in the repository, not in
   `integration_settings`, not in Vault.
3. **No Edge Function was deployed** and **the migration was not applied**, so
   `begin_payment_attempt` does not exist in Production. Even a fully configured
   provider row would fail at the first RPC.
4. `resolveMoyasarConfig()` fails closed on a missing key, a key whose prefix
   does not match its slot, or a missing webhook secret.

Turning any of that around is an owner action under `CLAUDE.md` §5.

**No Tap code path was changed.** The Tap functions, the Tap migrations and
`tap_begin_payment_attempt` / `tap_begin_session_attempt` are untouched; the new
generic RPCs sit beside them and nothing was migrated onto them.

### 9.2 The three differences that shaped the implementation

These are not stylistic. Each one is a place where copying the Tap approach would
have been wrong.

**Cardholder data may not reach our backend.** Moyasar states that sending it
"will result in canceling the agreement … in addition to the immediate
termination of the service". So `POST /v1/payments` with a card source is not an
option, and the integration uses the **hosted Invoice** instead. The card never
touches our infrastructure.

**Amounts are minor units.** Moyasar wants halalas (`100` = 1.00 SAR); Tap wants
major units (`1` = 1.00 SAR). Getting this wrong is a 100× charge. The conversion
lives in one tested function and is never inlined.

**The webhook has no signature.** Tap HMACs the charge fields; Moyasar sends a
`secret_token` in the body, which proves the sender knows a secret but is not
bound to the payload. The webhook is therefore treated as a nudge — it decides
whether we look, never what we conclude — and confirmation always comes from a
server-to-server fetch bound on `payment.invoice_id`. A forged webhook that
guessed the token confirms nothing.

### 9.3 Two ids, and why the refund stack needed no change

Tap issues one id: a charge, created up front and refunded later. Moyasar issues
two: an **invoice** id, known when the attempt opens and owning the hosted URL,
and a **payment** id, which exists only once the customer pays and which is what
`POST /v1/payments/{id}/refund` takes.

So `provider_ref` keeps holding the thing that gets confirmed and refunded (the
payment), exactly as it does for a Tap charge, and the new
`provider_checkout_ref` column holds the invoice. Because
`order_refunds.charge_ref` is populated from `provider_ref`, the entire refund
stack — `claim_order_refund`, `finalize_order_refund`, the partial unique index,
`order_refund_due` — receives a refundable Moyasar payment id with **no change to
any existing RPC**.

### 9.4 Tap versus Moyasar, on the axes that decide it

| | Tap | Moyasar |
| --- | --- | --- |
| Card data on our server | Hosted checkout — no | Prohibited by contract; hosted invoice — no |
| Amount units | major | **minor (halalas)** |
| Webhook authentication | HMAC over charge fields | **shared token in the body, no signature** |
| Checkout idempotency | `reference.idempotent`, 24h | **none documented** → reconcile-before-create |
| Refund idempotency | `reference.idempotent`, 24h | **none documented** |
| Refund status lookup | assumed, unproven (§7 Q3) | **`refunded` + `refunded_at` on the payment** |
| Key/mode confusion detectable | no (opaque keys) | **yes (`sk_test_` / `sk_live_`)** |
| Declined card HTTP code | non-2xx | **201** — status field, not the code, decides |
| Currently wired to Production | yes (provisional) | no |
| Agreement signed | **no** | **no** |

Neither column is a recommendation. The honest summary: Moyasar's webhook
authentication and idempotency story are weaker and had to be compensated for in
our code; its refund-status lookup and self-describing keys are stronger and let
us build two controls Tap could not support.

### 9.5 This work makes the deploy-bundle hazard BIGGER

§2's "Deployment was ATTEMPTED on 2026-08-24 and DELIBERATELY ABANDONED" records
that Supabase bundles a function's dependencies at deploy time, so redeploying
`payment-test-config` would have shipped today's `_shared/tapVerify.ts` (with the
session-first `finalize_checkout_session` branch) and today's `_shared/lazywait.ts`
(the whole POS retry/deadline machinery) into Production under cover of a
four-line auth fix.

**Adding Moyasar widens that blast radius, and the arithmetic should be explicit
before anyone reconsiders the deploy.** `payment-test-config` now also imports
`_shared/moyasar.ts`, `_shared/moyasarVerify.ts` and — transitively through the
refund worker's shared types — the Moyasar refund helpers. So after this change
the set of code a `payment-test-config` deploy would push live is:

| bundled dependency | what shipping it would mean |
| --- | --- |
| `_shared/tapVerify.ts` | checkout-session finalization, as §2 already records |
| `_shared/lazywait.ts` | the POS confirmation lifecycle, as §2 already records |
| `_shared/moyasar.ts`, `moyasarVerify.ts` | **new** — an entire second payment provider's helpers |

None of it activates on its own: `provider_name` is not `moyasar`, no credential
exists, and the RPCs the Moyasar path calls are not in Production because
`20260824100000` is unapplied. The point is not that it would run — it is that
"deploying this function is an authorization change" is now even less true than
it was when §2 was written, and the next person to weigh that deploy should be
reading this table rather than re-deriving it.

Nothing here changes the answer §2 reached. The function stays undeployed.

### 9.6 What automated review caught, and what it changed

An automated reviewer raised four P1 findings on the first push. Each was checked
against the code rather than accepted; **two were real**, one described a bug that
had already been fixed, and one described a pre-existing shape rather than a new
defect. Verifying them then surfaced four more, all of the same family. They are
recorded because the family is the interesting part.

**Every one was a variant of "the code asked the settings page instead of the
row".** A refund POSTed to whichever gateway is configured now rather than the one
that took the money; a key mode read from the settings rather than from the
attempt; verification and webhooks routed by configuration rather than by the
attempt or the event. With one provider those are the same question. With two
they are not, and the gap between them is where a customer gets charged twice or
never refunded.

The rule the code now follows: **the configured provider decides only what a NEW
payment uses. Everything touching money that already exists follows the row.**
`docs/integrations/Moyasar_API_Reference.md` §10a records the consequences in
full, including the cross-provider checkout guard and why credential field names
are namespaced.

Two limits worth stating plainly. Three of the eight verification agents died on
a session limit before finishing, so the sweep is **not** exhaustive — the
auth/secrets and money-units lenses did not complete. And an attempt belonging to
a de-configured gateway still cannot be verified; that is reported honestly
rather than fixed, because draining in-flight attempts before switching provider
is an operational requirement no code change removes.

### 9.7 What is NOT established

- That Moyasar is the provider. **The decision is open.**
- That any of it works. Nothing has been run against a Moyasar account, sandbox
  or live. No account exists.
- The seven open questions in `docs/integrations/Moyasar_API_Reference.md` §11 —
  including which spelling of the failure webhook event is actually sent, and
  whether a metadata list filter fails loudly or silently.
- Anything about fees, settlement or onboarding.

---

## 10. Related documents

| Doc | Owns |
| --- | --- |
| `docs/PAYMENTS.md` | **Current** payment runbook (Moyasar), from 2026-11-11 |
| `CLAUDE.md` §5, §6 | The approval rules; §6 records the 2026-11-11 decision and keeps the freeze as history |
| `docs/MIGRATIONS.md` | Migration ledger and the only approved Production schema workflow |
| `docs/ORDER_CONFIRMATION_FLOW.md` | Order confirmation lifecycle and refund enrolment rules |
| `docs/integrations/Moyasar_API_Reference.md` | The researched Moyasar API contract and its open questions |
| `PROJECT_STATUS.md` | Overall project state and onboarding |

The Tap API reference that this table once listed was deleted on 2026-11-11 and
is kept in git history.

---

## 11. Cash is the launch method, and it is chosen, not assumed (2026-09-14)

Owner instruction, 2026-09-14. Three changes, all in the **customer-facing
client**. No provider was selected, no gateway touched, no Edge Function
deployed, no migration written, no money-path function redefined. §1 and §2
stand exactly as written.

### 11.1 What the customer sees now

| Before | Now |
| --- | --- |
| The cash option arrives **preselected** | Nothing is selected; the customer taps to choose |
| A warning under the options: *"Online payment is currently unavailable. Cash payment is enabled."* / «الدفع الإلكتروني غير متاح حالياً. الدفع النقدي مفعّل.» | No such message. The picker offers what the shop takes and says nothing else |
| *"Pay in cash when you receive your order."* for both fulfilments | Delivery: *"Pay the driver in cash when your order arrives."* Pickup: *"Pay in cash at the branch when you collect your order."* |
| Place Order blocked with *"No payment method is available"* when nothing was chosen | Blocked with *"Choose a payment method"* — a different problem, said differently |

### 11.2 Why the outage notice had to go

It was not merely redundant, it was **wrong about what the business is**. The
sentence framed cash as a fallback for a gateway that was down — and there is no
gateway to be down. It advertised a way to pay that the customer cannot use, and
it presented the ordinary, intended way to pay as a degraded mode. A shop that
takes cash says so by taking cash.

### 11.3 Why nothing is preselected

Paying in cash is an errand: having the money at the door, or having it at the
counter. A preselected radio makes that commitment on the customer's behalf and
lets them discover it at the door. The picker now starts empty and the Place
Order button stays dead, with its own message, until they choose.

> **Updated 2026-11-19 (owner decision; `PAYMENTS.md` §4, "A returning
> customer's last method").** The app now preselects a returning customer's
> **own** last choice, and only when it was **online**
> (`rememberedPreselection` in `apps/mobile/src/lib/payment.ts`). Cash is still
> never preselected, so the reason above stands, and the helper still cannot
> invent a method: it returns the customer's earlier pick or nothing. The
> "starts empty" statements in §11.1 and here describe a first-time customer.

This also removes a quiet asymmetry that only worked while exactly one method
was enabled. With both enabled, the preselection was the **administrator's**
default rather than the customer's choice, and most people would never have
noticed which one they were agreeing to.

### 11.4 What did NOT change, and this is the part to read before editing

- **`place_order` is untouched.** It still resolves
  `app_settings.default_payment_method` when a caller submits no method at all,
  then falls through to the first enabled one. That is a server-side floor for a
  method-less submission, living in the money path; it is not a UI preselection
  and this change could not have altered it without a migration.
- **The customer app never relies on that floor** — it will not submit until a
  method is chosen, so every order it places carries an explicit method.
- **The admin "Default Method" control still exists** and still writes that
  column. Its caption was corrected: it used to say *"Preselected in checkout"*,
  which stopped being true. It now says it is not preselected for the customer
  and is used only if an order arrives with no method specified.
- **`payment_outage_mode` is untouched.** It remains a staff-facing label in the
  admin console; it never drove the customer notice that was removed.
- **The admin console's own banner stays.** *"Online is off and cash is on —
  operations continue on cash; orders go to POS as unpaid"* is written for the
  owner, is true, and is exactly the sort of thing staff need. Only the
  **customer-facing** apology was removed.

### 11.5 Where the rule now lives

In `src/lib/payment.ts` and its mirror `apps/mobile/src/lib/payment.ts`, and
nowhere else. `resolveDefaultMethod` and `onlineUnavailableCashOn` were
**deleted** rather than left unused: a helper that can manufacture a payment
method out of settings is exactly what would reintroduce this, and the next
author reaching for one would have found it sitting there looking supported.

> **Updated 2026-11-11.** In the app (`apps/mobile/src/lib/payment.ts`),
> `availableMethods`, `checkoutBlocked` and `clearIfUnavailable` now also take
> the platform, and online payment is never offered on `web`
> ([`PAYMENTS.md`](PAYMENTS.md) §3). The console's `src/lib/payment.ts` is
> unchanged, so the two copies now differ on purpose. The guarantee below is
> unchanged.

What replaced it is `clearIfUnavailable(settings, chosen)`, whose signature is
the guarantee — it returns the caller's own pick or `null`, so it can take a
choice away and can never invent one. `src/lib/payment.test.ts` asserts both
halves, including the case that looks most reasonable and is most wrong: when
the chosen method is switched off while the other is enabled, the customer is
NOT slid onto the other one.

### 11.6 Is this covered by the §2 freeze?

No, and the reasoning is recorded rather than assumed. §2 freezes payment
initiation, verification, webhooks, returns, provider configuration and
credentials, refund behaviour, and payment business rules. This change touches
none of them: no charge is created, verified or refunded; no provider code runs;
no total, fee or reconciliation figure moves; the server's own method resolution
is byte-for-byte unchanged. What changed is which radio button starts filled and
what sentence sits under it.

It is also a **direct owner instruction in the active conversation**, which is
what §6 of `CLAUDE.md` requires for anything in this neighbourhood. Both things
are true; either alone would have been enough to record.
