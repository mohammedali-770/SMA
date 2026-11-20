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
