# MCO-02 findings: mobile checkout helpers (guards, handoff, timeline, location warning, pending session)

Package files, all read in full from disk at the pinned tree, each blob
recomputed with `git hash-object` and equal to `ledger.tsv`:
`checkoutGuards.ts` (1-286), `checkoutHandoff.ts` (1-78),
`checkoutHandoff.test.ts` (1-77), `checkoutTimeline.ts` (1-47),
`checkoutTimeline.test.ts` (1-72), `deliveryLocationWarning.ts` (1-109),
`deliveryLocationWarning.test.ts` (1-108), `lastPaymentMethodStore.ts` (1-34),
`loyaltySettingsReread.test.ts` (1-314), `paymentUxWiring.test.ts` (1-101),
`paymentWebViewWiring.test.ts` (1-124), `pendingSession.ts` (1-240),
`pendingSession.test.ts` (1-310), `pendingSessionStore.ts` (1-48),
`pendingSessionStore.test.ts` (1-38), all under
`apps/mobile/src/features/checkout/`.

Method. Lenses §5.1 on every line and §5.5. Callers and counterparts read at
the cited lines: `CheckoutScreen.tsx:300-345` (mount-time recovery),
`:395-500` (coupon, comp, loyalty settings, preview input), `:750-850`
(submission guards and recovery before any order), `:895-1095` (online
payment run, verify, retry, timeline report), `:1344-1350` (dialog wiring);
`view/PaymentStatusDialog.tsx:22`, `:120-140` (which buttons each state
offers); `app/payment/return.tsx:1-110` (deep-link landing);
`app/payment/checkout.tsx:35`, `:60-110`, `:187` (handoff consumers);
`services/api.ts:440-505` (payment function wrappers, `invokePaymentFn`);
`store/AuthProvider.tsx:149-157` and `services/api.ts:93-95` (sign-out);
`lib/payment.ts:94-105`; `lib/geo.ts:53-61` (haversine);
`supabase/functions/payment-verify/index.ts:20-140`, `:174-200`;
`supabase/functions/payment-initiate/index.ts:60-70`, `:499-504`;
`supabase/functions/_shared/moyasar.ts:1125-1175`;
`supabase/functions/_shared/moyasar.test.ts:940-975`;
`supabase/migrations/20260712160000_checkout_sessions.sql:72-76` and
`20261017120000_advisor_fixes.sql:192-195` (session read policy).

Executed locally only:

- `vitest run` on the eight test files of this package: 8 files, 132 tests,
  all pass.
- On a clone of `sma_chain_template` (`audit_mco_02_2`, dropped afterwards):
  a `checkout_sessions` row owned by user A, read as `authenticated` with
  `test.auth_uid` set to user B returns `as B|0`, as user A returns `as A|1`.
  The policy `checkout_sessions_select_own` hides another customer's session,
  which is what makes payment-verify answer 404 for it.
- Every `pay*` message key the server can emit (`payBelowMinimum`,
  `payCancelled`, `payDeclined`, `payExpired`, `payPending`, `paySuccess`,
  `payUnavailable`, `payUnknown`) plus the client's own `payNotCompleted` and
  `payFailed` occurs exactly twice in `i18n/strings.ts` (en and ar).

### F-MCO-02-001 A checkout session the signed-in customer cannot see blocks every order on the device, cash included, with no way out in the app

- Severity: medium
- Aspect: correctness, session and storage, failure, authorization
- Where: `apps/mobile/src/features/checkout/pendingSession.ts:20`
  (`PENDING_SESSION_KEY`), `pendingSession.ts:199-204` and `:222-239`
  (`recoverPendingSession`), `pendingSessionStore.ts:21-31`
  (`savePendingSession`), `pendingSession.test.ts:93-99`; callers
  `CheckoutScreen.tsx:319-326`, `:824-834`, `:921`, `:1344-1346`,
  `view/PaymentStatusDialog.tsx:131-132`, `app/payment/return.tsx:64-65`.
- Effective: yes for this commit (the code every customer build since the
  session flow carries); whether the build in the stores is this exact
  revision is unknown.
- What is wrong: the saved in-flight checkout session lives under one
  device-wide key, `'sm.pendingCheckoutSession'` (`pendingSession.ts:20`), not
  per account, and nothing removes it at sign-out (`AuthProvider.tsx:149-157`
  calls `auth.signOut()` only; no `removeItem`/`clear` of it exists outside
  `features/checkout`). Recovery treats every thrown verify error as transient
  ("`res = null; // transient — keep the session for a later retry`",
  `pendingSession.ts:203`), and `invokePaymentFn` throws on any non-2xx
  (`services/api.ts:477-481`). A session that is not the signed-in
  customer's is answered `404 'Checkout session not found'` by payment-verify
  (`payment-verify/index.ts:108`, because the read goes through the
  customer's RLS, `checkout_sessions_select_own`, `customer_id = auth.uid()`)
  and the same 404 by payment-initiate (`payment-initiate/index.ts:69`). So:
  verify throws, the session is kept, `abandon` (when the cart keys differ)
  throws the same 404, and recovery returns `resume`. The checkout screen
  then runs the payment for that foreign session (`CheckoutScreen.tsx:325`,
  `:834`), payment-initiate throws, and the dialog shows state `error`,
  whose only primary action is Try again → `runOnlinePayment(payFlow.sessionId)`
  (`PaymentStatusDialog.tsx:131-132`, `CheckoutScreen.tsx:1346`) — the same
  404 again. Cash is not an escape: recovery runs "before creating ANY new
  order, cash included" (`CheckoutScreen.tsx:819-834`), and "Pay in cash
  instead" is offered only on terminal states. Nothing in the app ever
  clears the key in this state; only a server answer of
  failed/cancelled/expired would, and the server never gives one for a
  session it will not show.
- Evidence: two realistic ways in. (1) Shared phone, which `CLAUDE.md` §7
  treats as a real case: account A begins a card payment (saved at
  `CheckoutScreen.tsx:921`), signs out with it unresolved; account B signs in
  on the same phone and can place no order at all. The session's later expiry
  does not help, because B's verify answers 404, not `expired`.
  (2) A link: `app/payment/return.tsx:64-65` persists any strict-UUID
  `session` from `spicymeal://payment/return?session=<uuid>` (`app.json:9`,
  `"scheme": "spicymeal"`) — "`if (sid) await savePendingSession(sid, Date.now());`"
  — so a link opened from a message or web page plants a session id nobody
  owns, with the same lock-out; it also overwrites a genuine saved session
  in the one slot. The unit test pins the lock-out shape rather than
  catching it: "`TRANSIENT verify failure -> resume, key kept`"
  (`pendingSession.test.ts:93-99`) throws a generic `Error('network')`, and
  no test distinguishes a 404. The server's own comment names this exact
  failure class for another cause: "once it expired, refusing every order on
  the device, cash included" (`supabase/functions/_shared/moyasar.ts:1131-1132`).
  Local RLS check: as user B, `select count(*) from public.checkout_sessions
where id = <A's session>` returns 0; as A, 1.
- How to reproduce or confirm: unit level, call `recoverPendingSession` with
  `verify` and `abandon` both rejecting `new Error('Checkout session not found')`
  and observe `{ kind: 'resume' }`. On a device against a local stack, open
  `spicymeal://payment/return?session=<any well-formed UUID>`,
  then try to place a cash order.
- Impact: a customer on a shared or previously used phone, or one who taps a
  crafted link, cannot place any order (card or cash) until they clear the
  app's data or reinstall, or the original account signs back in on that
  phone. No money moves and no data crosses accounts; it is a silent lock-out
  with a generic payment-failed message.
- Confidence: likely. Every step is read from the code and the RLS outcome
  was executed locally; the end-to-end path was not run on a device. A device
  or simulator run of the reproduction above would settle it.
- Suggested fix: key the saved session by user id (as
  `lastPaymentMethodStore.ts:16` already does) and clear it at sign-out; treat
  a definite "not found / not yours" answer (404) as terminal for the local
  record while keeping network and 5xx errors transient; have
  `payment/return` persist a session only after a verify for the current
  user succeeds.
- Live step implied: none for the fix itself; it reaches customers only with
  the next EAS build (owner action, §5).

### F-MCO-02-002 The client's terminal-status set still carries 'refunded', which payment-verify never sends; two copies of one rule with no test tying them

- Severity: low
- Aspect: dead and duplicate code, truth of comments
- Where: `apps/mobile/src/features/checkout/pendingSession.ts:78-90`
  (`TERMINAL_STATUSES`), `:122-149` (`describeVerifyResult`, the
  `res.status === 'refunded' ? 'payUnknown'` branch), `pendingSession.test.ts:108-113`,
  `:126-135`; server `supabase/functions/_shared/moyasar.ts:1128-1144`.
- Effective: yes (client code); the branch is unreachable against the
  current server.
- What is wrong: the client says "'refunded' means the money already came
  back" and clears on it (`pendingSession.ts:81-82`, `:90`). The server says
  "'refunded' IS NEVER SENT" and maps it to `'failed'`
  (`moyasar.ts:1128`, `:1137-1140`), with its own
  `SESSION_TERMINAL_STATUSES = new Set(['failed', 'cancelled', 'expired'])`
  (`:1144`). The two sets differ, the client comment "the screen and recovery
  cannot disagree" (`pendingSession.ts:87-88`) is about client-internal
  agreement only, and the tests on each side (`pendingSession.test.ts:187-195`,
  `moyasar.test.ts:953`) check their own copy. The client's refunded tests
  exercise a path the server cannot produce.
- Evidence: the quoted lines above; `grep -n "'refunded'"` in
  `payment-verify/index.ts` finds only the comment at `:374` ("Never
  'refunded' (verifyAnswerStatus)").
- How to reproduce or confirm: read both sets; run
  `vitest run apps/mobile/src/features/checkout/pendingSession.test.ts`
  (passes on the unreachable branch).
- Impact: none today (the extra member is the safe direction). The risk is
  a future reader trusting the client comment as a description of server
  behaviour, or the sets drifting in the unsafe direction unnoticed.
- Confidence: confirmed.
- Suggested fix: state in the client comment that the server folds refunded
  into failed, or share one exported constant and assert it from both test
  suites.
- Live step implied: none.

### F-MCO-02-003 The source-wiring tests claim comments are removed, but `strip()` keeps trailing line comments

- Severity: info
- Aspect: tests, truth of comments
- Where: `apps/mobile/src/features/checkout/paymentUxWiring.test.ts:9-14`,
  `paymentWebViewWiring.test.ts:6-16`
- Effective: yes (test code)
- What is wrong: both headers say prose "can neither satisfy nor trip a
  check", but `strip` is `/\/\*[\s\S]*?\*\//g` plus `/^\s*\/\/.*$/gm`, which
  removes only block comments and whole-line `//` comments; a `code(); // note`
  trailing comment survives and could satisfy a `toContain` or trip a
  `not.toMatch`.
- Evidence: the search `grep -cE "[;,)}{] *//"` finds 13 trailing comments in
  `pendingSession.ts` (known positive) and 0 in `CheckoutScreen.tsx` and
  `app/payment/checkout.tsx`, the two files these tests read. So the gap is
  latent today.
- How to reproduce or confirm: add `foo(); // setTimedOut(false)` inside
  `reload` in a scratch copy and observe the check at
  `paymentUxWiring.test.ts:68-69` passing on the comment.
- Impact: none today; a future trailing comment could make a wiring test pass
  or fail on prose.
- Confidence: confirmed (the regex), and that no current line is affected.
- Suggested fix: strip trailing comments too (outside string literals), or
  narrow the header claim.
- Live step implied: none.

### F-MCO-02-004 `formatDistanceKm` shows "10.0 km" for 9.95 to 9.99 km, against its comment

- Severity: info
- Aspect: correctness, truth of comments, bilingual
- Where: `apps/mobile/src/features/checkout/deliveryLocationWarning.ts:78-89`,
  `deliveryLocationWarning.test.ts:74-77`
- Effective: yes
- What is wrong: the comment says "One decimal below 10km, whole numbers
  above", but the branch tests the unrounded value (`km < 10 ? km.toFixed(1)`),
  so 9.95 to 9.999 renders "10.0 km" / "١٠٫٠ كم". The test pins it:
  "`expect(formatDistanceKm(9.99, 'en')).toBe('10.0 km');`" (`:76`).
- Evidence: the quoted lines.
- How to reproduce or confirm: `formatDistanceKm(9.97, 'en')`.
- Impact: cosmetic, in an advisory warning only.
- Confidence: confirmed.
- Suggested fix: decide on the rounded value, or accept and reword the
  comment.
- Live step implied: none.

### F-MCO-02-005 The per-account payment-choice store has no test of its own, and its keys outlive sign-out and account deletion

- Severity: info
- Aspect: tests, data, session and storage
- Where: `apps/mobile/src/features/checkout/lastPaymentMethodStore.ts:14-33`
- Effective: yes
- What is wrong: no test imports `lastPaymentMethodStore` (search for
  `lastPaymentMethodKey|loadLastPaymentMethod` in `*.test.ts*` finds nothing;
  the same search finds the source and its call sites at
  `CheckoutScreen.tsx:60`, `:230`, `:872`). Coverage is indirect:
  `lib/payment.test.ts:85-88` (`parseRememberedMethod`) and the call-site
  string checks at `paymentUxWiring.test.ts:80-84`. The key embeds the user
  id (`spicymeal.lastPaymentMethod.<userId>`) and nothing removes it at
  sign-out or account deletion (no `removeItem` of it anywhere in `src`). By
  design a second account cannot read the first one's choice (it reads its
  own key), so this is retention, not exposure.
- Evidence: the quoted lines and the searches above.
- How to reproduce or confirm: sign in, place an order, delete the account,
  inspect AsyncStorage keys.
- Impact: a deleted account's user id stays in a key name on the device;
  the stored value is only `'online'` or `'cash'`.
- Confidence: confirmed.
- Suggested fix: a small unit test for key isolation and fail-soft reads;
  remove the key on account deletion.
- Live step implied: none.

## Checked and clean

- `decideQuantityChange`, `resolveBlockReason`: the order matches the comment
  (empty cart before minimum; `no-payment` outage before
  `no-payment-selected`); the caller passes a ref-backed guard
  (`CheckoutScreen.tsx:680`). Unit tests live in `checkoutGuards.test.ts`
  (another package).
- `appliedCouponSurvives`: exact comparison as documented; the "Coupon
  rejected: %" raise it relies on exists in the current `place_order`
  definitions (`20260924120000_place_order_variant_availability.sql`).
- `decideCompChange`, `decideLoyaltyChannelChange`,
  `decideLoyaltyRedemptionChange`, `effectiveLoyaltyRedemption`,
  `withLoyaltyRedemption`: every losing direction blocks, a null read never
  blocks, and `previewInput.loyaltyPoints` is the same `redeemingPoints` that
  is submitted (`CheckoutScreen.tsx:482`, `:493`, `:867`), so the recompute
  compares what will actually be sent. The fallback withholds
  (`Infinity`, `0`, off, pickup-only).
- `checkoutHandoff`: the payable invoice URL is held only in module memory,
  the route carries the session id only (`CheckoutScreen.tsx` push, pinned at
  `paymentWebViewWiring.test.ts:35-39`), settle is once-only and
  session-scoped, supersede resolves the old awaiter.
- `checkoutTimeline`: durations and an outcome word only; the report site is
  pinned not to name session, order, amount, total, phone or profile.
- `deliveryLocationWarning`: advisory only, silent on every uncertain input,
  haversine distance (`lib/geo.ts:53-61`), both languages present,
  Arabic-Indic digits and separator.

## Reconciliation

Reconciled against the pinned tree (`auditplan`) and the current tree
(`auditcur3`, 50a2241). Every row below was checked by opening the code, not by
accepting either reader's quotation. Nothing was refuted, so no line was added
under a first-read finding.

| id                       | made by | outcome                                                                              | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------ | ------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-MCO-02-001 / -S001     | both    | confirmed; severity differs (first medium, second high), upgraded to high, see below | Chain verified: `pendingSession.ts:199-204` catch sets `res = null`; `payment-verify/index.ts:108` and `payment-initiate/index.ts:69` answer 404 `Checkout session not found`; `api.ts:475-481` throws; `PaymentStatusDialog.tsx:131-132` offers only Try again for `error`; `return.tsx:65` saves any UUID unconditionally; `AuthProvider.tsx:149-157` clears nothing. Fixed since the pinned commit: partly (below).                                                                                                                                                           |
| F-MCO-02-002             | first   | confirmed                                                                            | `pendingSession.ts:90` set includes `'refunded'`; `moyasar.ts:1128` says `'refunded' IS NEVER SENT`, `:1144` set is failed, cancelled, expired; `payment-verify/index.ts:374` is the only `refunded` hit. Current `pendingSession.ts:119` unchanged.                                                                                                                                                                                                                                                                                                                             |
| F-MCO-02-003             | first   | confirmed                                                                            | `strip` at `paymentUxWiring.test.ts:14` and `paymentWebViewWiring.test.ts:16` removes block and whole-line comments only; run on `foo(); // setTimedOut(false)` it keeps the trailing comment. Latent: 0 trailing comments in `CheckoutScreen.tsx` and `app/payment/checkout.tsx` at both trees, 13 in `pendingSession.ts` (known positive).                                                                                                                                                                                                                                     |
| F-MCO-02-004             | first   | confirmed                                                                            | `deliveryLocationWarning.ts:83` `km < 10 ? km.toFixed(1)` tests the unrounded value, and `deliveryLocationWarning.test.ts:76` pins `9.99` to `'10.0 km'` against the comment at `:78-81`. Lines 30-110 and the test file are identical in the current tree. (Exact lower bound is about 9.95, not 9.95 inclusive: `(9.95).toFixed(1)` is `9.9` in JS.)                                                                                                                                                                                                                           |
| F-MCO-02-005 / -S005 (2) | both    | confirmed                                                                            | No test imports `lastPaymentMethodStore` (only the store and `CheckoutScreen.tsx` reference it); key is `spicymeal.lastPaymentMethod.<userId>` (`:16`); the only `removeItem` calls outside tests are the pending-session store and the session-storage libraries. Current tree identical.                                                                                                                                                                                                                                                                                       |
| F-MCO-02-S002            | second  | confirmed, low                                                                       | `CheckoutScreen.tsx:371-376` stores the result tagged with the pre-await subtotal; the only guard is the effect at `:400-402` keyed on `[cart.subtotal]`, which already ran while `couponResult` was null (`appliedCouponSurvives(null, …)` returns false, so it sets null and stops). `checkingCoupon` only feeds the coupon UI (`:1186`), so the stepper is not blocked. `couponDiscount` (`:483`) then feeds the preview. Current `:373-377`, `:401-403` unchanged: still present.                                                                                            |
| F-MCO-02-S003            | second  | confirmed, low (keep)                                                                | Comment at `deliveryLocationWarning.ts:84` says the Arabic-Indic digits match the rest of the AR UI; `design-system/generated/money.ts:26-30` and `:56` say prices are always Latin digits, `formatSAR.test.ts:22` expects `17.00 ر.س`, and `OrderTypeSelectScreen.tsx:263` prints `dist.toFixed(1)` with `كم`. The reader's cited path `design-system/money.ts:49` does not exist; the real one is `design-system/generated/money.ts:68`. The substance holds. `rg` for the Arabic digit string finds only this file (plus a `toAsciiDigits` test). Current `:84-86` unchanged. |
| F-MCO-02-S004            | second  | confirmed, info                                                                      | `deliveryLocationWarning.ts:35-36` says "Below this the reading is not trustworthy" while `:69` suppresses when `accuracyM > MIN_TRUSTED_ACCURACY_M`; the test at `:38-41` follows the code. Haversine of the test's `PIN` to `FAR` recomputed as 15.28 km, not the "~13 km" in the test comment. Current unchanged.                                                                                                                                                                                                                                                             |
| F-MCO-02-S005 (1)        | second  | confirmed, info                                                                      | `paymentWebViewWiring.test.ts:62` matches only `res\.status === '(failed\|cancelled\|expired\|refunded)'`, so another variable name, `!==` or a `switch` passes it; the shape does match the known positive `res.status === 'paid'` at `CheckoutScreen.tsx:1014`. Current tree has the same test text.                                                                                                                                                                                                                                                                           |

**Severity disagreement on F-MCO-02-001 / -S001, revised at reconciliation to
high.** Both readers trace the same defect and agree on cause, reach and
impact: a pointer the signed-in customer cannot see is resumed for ever, and
the customer cannot place any order, cash included, until app data is cleared.
They differ only on the rating (first medium, second high). My first pass here
rated it medium and relied on online payment being frozen; that premise was
stale. The coordinator's read-only live facts of 2026-11-24 are
`online_payment_enabled` TRUE, the refund worker cron active and 19 online
orders paid, so the shared-phone route (a card session saved, then sign-out) is
reachable today as well as the link route. Reassessed without the freeze: the
rating is **high**, so the first read's medium is **upgraded** to high and
F-MCO-02-S001's high is confirmed; F-MCO-02-S001 stands as the same finding as
F-MCO-02-001, not as a second one. Reasons: (1) a single tap on a forged
`spicymeal://payment/return?session=<uuid>` link (`return.tsx:65` saves any
well-formed id unconditionally) plants the pointer, so a third party with no
account can trigger it; (2) the effect is that no order of any kind reaches the
kitchen from that phone, which §3.3 counts at high ("an order silently not
reaching the kitchen"), and the dialog shows a generic payment-failed message
with no in-app way out, so it is close to silent for a customer who chose cash;
(3) the only workaround, clearing app data or reinstalling, is not discoverable.
What keeps it from critical: no money moves and no data crosses accounts. The
second read's extra claim that an overwritten pointer "can orphan a genuine
payment" is still not established, because `payment-webhook/index.ts:23-24`
finalizes through `finalize_checkout_session` without the client pointer
(whether the webhook is registered with the provider is unknown to me, and the
live facts given do not say). The rating applies to the pinned commit and to any
installed build that carries it. **Fixed since the pinned commit: partly.** The current tree drops the
pointer on exactly the server sentence (`pendingSession.ts:212-215`, `:260-266`,
pinned by `pendingSessionPointerWiring.test.ts:19-21`) and the return link no
longer replaces a different pending session (`app/payment/return.tsx:69-72`,
both citing audit findings F-TA5-001 and F-TA5-002). Still open in the current
tree: the key is device-wide (`pendingSession.ts:20`) and nothing clears it at
sign-out (`AuthProvider.tsx:149-155`), so a pointer left by a previous account
stays until the server answers 404 for the next one, at which point recovery
now drops it; the residual risk in the current tree is therefore low. The
first-read finding did
not carry a "Fixed since" line; this paragraph supplies it.

**Findings the first read lacked.** Three of the second read's findings stand
under their own ids: F-MCO-02-S002 (coupon result stored after a cart change),
F-MCO-02-S003 (Arabic digits against a comment that says they match the rest of
the UI), and F-MCO-02-S004 (accuracy constant described the wrong way round,
and a wrong distance in a test comment). F-MCO-02-S005 part 1 (a regex tied to
a variable name) also stands; its part 2 duplicates F-MCO-02-005. The first
read's F-MCO-02-002, -003 and -004 were not made by the second read and all
three hold.

**What the disagreements say about the package.** The two reads agree on the
one finding that matters and on the shape of the package, which is small, mostly
pure functions with tests, and carries its real risk at the edge where stored
device state meets a server answer. The first read missed the one logic defect
in the guards (S002, found because the second read followed `applyCoupon` into
the screen instead of stopping at the pure helper) and the stale-comment class
(S003, S004). The second read missed the dead `'refunded'` duplicate (002), the
trailing-comment hole in `strip()` (003) and the rounding edge in
`formatDistanceKm` (004), which are the findings that need a test run or a
second file open. Each reader's blind spot was the other's catch, so neither
read alone was complete. No finding in this package touches the money path,
and the single behavioural defect on the payment path is already fixed in the
current tree.
