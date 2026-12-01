# WOP-01 findings: console, branch operations

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object` and equal to `ledger.tsv`):
`src/components/ops/BranchConsole.tsx` (1-637),
`src/components/ops/BranchDetailPanel.tsx` (1-311),
`src/components/ops/BranchReferenceCard.tsx` (1-159),
`src/components/ops/BranchConsole.test.tsx` (1-711),
`src/components/ops/BranchReferenceCard.test.tsx` (1-141).

Method. Lenses 5.1 on every line and 5.6. To resolve what the lines call I also
read, without recording them as coverage, `lib/opsApi.ts` (225-345, 480-680),
`ops/branchConsole.ts`, `ops/branchReference.ts`, `ops/branch/ItemsTab.tsx`,
`ops/branch/BranchTabs.tsx`, `ops/useOpsChangeFeed.ts`, the strings in
`ops/opsStrings.ts`, `docs/ARCHITECTURE.md` 275-310 and the migration that
defines `clear_product_snooze` (`20260820110500_branch_availability_rpcs.sql`).
The two test files were NOT executed: running vitest writes a cache and the plan
forbids writes outside `results/`, so test claims below are from reading the
assertions. Nothing live was touched and no database was needed.

Current-tree comparison. `cmp`/`diff` of all five package files between the
pinned tree and the default-branch tip (`auditcur3`) shows them byte-identical,
and so are `opsApi.ts`, `ItemsTab.tsx`, `branchConsole.ts`, `branchReference.ts`,
`CloseItemDialog.tsx`, `PauseDeliveryDialog.tsx`, `DeliveryRequestCard.tsx` and
the migration above. Every finding here is therefore still present today, with
the same line numbers.

Security reading of this package. No `dangerouslySetInnerHTML` anywhere in
`src/components/ops` (search validated: the same grep pattern was first run
against a term known to occur, `joinNames`, and found it). Reference links are
allowlisted to `http:`/`https:` by `safeHref` (`branchReference.ts`), rendered
with `rel="noreferrer noopener"` (`BranchReferenceCard.tsx:98`); `tel:` targets
are built from digits and `+` only. The reveal is called from one place, the
button `onClick` (`BranchReferenceCard.tsx:130-132`). Authorization for every
write is server-side (`set_product_snooze`, `clear_product_snooze`,
`request_branch_delivery_pause`, `cancel_branch_delivery_request`,
`branch_reference_reveal`); this package only calls them with the branch id the
parent passes in, so a tampered client is bounded by the server, which is
outside this package (see `results/notes/xref/WOP-01.md`).

No critical or high findings.

### F-WOP-01-001 A failed refresh leaves the console saying "Everything is available" beside an error banner, and one unrelated read failing blanks all availability

- Severity: medium
- Aspect: failure handling, correctness, truth of UI
- Where: `src/components/ops/BranchConsole.tsx:114-143`, `:380`;
  `src/components/ops/branch/ItemsTab.tsx:149-158`;
  `src/lib/opsApi.ts:325-335` (`branchDeliveryState`), `:490-499`
  (`deliveryRequests`), `:600-631` (`branchReference`)
- Effective: yes
- What is wrong: `refresh()` is one `Promise.all` of seven reads
  (`BranchConsole.tsx:118-128`). If any one of them rejects, no state is
  written (`:129-137` are after the await) and only `error` is set. On the first
  load `rows` is still `[]` and `loading` is set false in `finally` (`:141`), so
  the items strip renders its all-clear branch: `closed.length > 0` false,
  `anySizeBlocked` false, `closedTierCount > 0` false, so `t('closedNoneTitle')`,
  English "Everything is available" (`opsStrings.ts:263`), and every tile reads
  as open. The blocking notice at `:380` is the only counter-signal. Three of the
  seven reads can fail for reasons unrelated to availability: the all-branches
  `branches` select, the delivery-requests read and the reference-sheet read
  (which swallows only 42P01 and PGRST205). On a later failed refresh the old
  rows stay on screen with the old countdowns, which is safer, but the screen
  never says the data is stale. The sibling read `branchVariantAvailability`
  goes the other way: it swallows every error to `[]` (`opsApi.ts:307`, `if (error) return [];`), so a
  refused read shows no closed sizes when sizes are closed. That residual risk is
  stated in the code's own comment; this finding records the combination.
- Evidence: `BranchConsole.tsx:141` `setLoading(false);` in `finally`;
  `ItemsTab.tsx:149-152` `{loading ? t('loading') : closed.length > 0 ? ... :
anySizeBlocked ? ... : closedTierCount > 0 ? ... : t('closedNoneTitle')}`;
  `BranchConsole.test.tsx:125-129` asserts the all-clear text for an empty
  branch, and no test makes `refresh` reject (search `mockRejected` in that file
  finds only `:210` and `:396`, both write paths).
- How to reproduce or confirm: render `BranchConsole` with
  `branchAvailability` resolving a closed row and `branchReference` rejecting
  with a non-42P01 error. Expected by the code reading: the closed row is not
  shown, the strip says "Everything is available", the error notice is shown.
  Not executed (see Method).
- Impact: a cashier at a branch with a transient network or RLS failure on any
  of those reads sees an all-clear and open tiles while items are closed. The
  server still refuses closed items at order time, so no wrong order is
  accepted; the harm is a wrong answer given at the counter or on the phone
  until the next successful refresh (at most 60 seconds by the backstop poll).
- Confidence: confirmed by reading the code path; behaviour not executed.
- Suggested fix: direction only. Keep a `loaded` flag and show neither the
  strip nor the grid as authoritative until one refresh has succeeded; read the
  optional panels independently of the availability read so one cannot blank the
  other.
- Live step implied: none (client change; the console deploys with the web
  build).
- Fixed since the pinned commit: no. Current `BranchConsole.tsx:114-143`,
  `ItemsTab.tsx:149-158` are identical.

### F-WOP-01-002 A branch operator can reopen an item the administration withdrew, one tap at a time or all at once, and the confirm does not say so

- Severity: medium
- Aspect: authorization, destructive-action confirmation, truth of docs
- Where: `src/components/ops/BranchConsole.tsx:299-311` (`reopenAll`),
  `:396-405` (tile tap reopens), `:606-637` (`ConfirmReopenAll`);
  `src/components/ops/branchConsole.ts:377-379` (`reopenAllTargets`);
  server: `supabase/migrations/20260820110500_branch_availability_rpcs.sql:106-138`
  (`clear_product_snooze`); `docs/ARCHITECTURE.md:289-296`
- Effective: yes
- What is wrong: the documentation says an untimed closure is "an admin
  delisting an item through Branch Management" and "The untimed close stays an
  admin control" (`docs/ARCHITECTURE.md:289-296`). The console shows such a row
  as "Closed with no timer" (`opsStrings.ts:301`) and treats it like any other:
  tapping its tile reopens it with no confirmation (`BranchConsole.tsx:403`,
  `void reopen(p.id)`), and Reopen all includes it, because
  `reopenAllTargets(closed)` maps every closed product
  (`branchConsole.ts:377-379`). The server allows it: `clear_product_snooze`
  authorizes `is_admin() or is_branch_operator(p_branch_id)` and updates every
  row with `is_available = false` regardless of `snoozed_until` or origin
  (`...rpcs.sql:116-131`), writing `source = 'manual'`. The confirm body says
  "Every closed item at your branch returns to the menu immediately"
  (`opsStrings.ts:444`) and does not distinguish items the cashier closed from
  items head office withdrew. Whether branch staff may override a delisting is
  an owner decision the repository does not record; the document implies they
  should not be able to create one and is silent on reopening.
- Evidence: the lines quoted above. `BranchConsole.test.tsx:156-166` pins the
  untimed label and `:343-359` pins Reopen all over untimed rows
  (`snoozedUntil: null`), so the behaviour is deliberate in the tests but the
  untimed case is not distinguished in the confirm.
- How to reproduce or confirm: local only. Clone the template database, insert a
  `branch_product_availability` row with `is_available = false`,
  `snoozed_until = null`, call `clear_product_snooze` as a branch operator.
  Not executed here; the function body is quoted from the file.
- Impact: an item deliberately delisted (recall, quality hold, contract) can be
  put back on sale at one branch by a cashier, silently apart from the audit row
  in `branch_availability_events`.
- Confidence: likely. Reading is certain; whether it is a defect depends on an
  owner decision that would settle it: may a branch operator reopen an
  administrator's untimed closure?
- Suggested fix: direction only. Either decide that it is allowed and say so in
  the confirm and the docs, or have the server refuse to clear a closure the
  operator did not create, and have the console list admin closures as
  read-only.
- Live step implied: a server-side fix would be a migration (owner-applied).
- Fixed since the pinned commit: no. Current `BranchConsole.tsx:299-311` and the
  migration are identical; `docs/ARCHITECTURE.md` still carries the same
  sentences at `:289-296`.

### F-WOP-01-003 The "sizes blocked" line joins names with an Arabic comma in English

- Severity: low
- Aspect: bilingual correctness, truth of comments
- Where: `src/components/ops/BranchDetailPanel.tsx:246-251` (the join at `:249`)
  against `:64-66`
- Effective: yes
- What is wrong: the file defines `joinNames`, whose comment says the separator
  must follow the language because an Arabic comma "rendered 'Mild، Hot' to an
  English-speaking operator" (`:64-66`). Two other joins use it (`:145`,
  `:264`). The size-blocked line does not: it hard-codes the Arabic comma.
- Evidence: `BranchDetailPanel.tsx:248-249`
  `{t('sizeBlockedLabel')}: {summary.sizeBlockedProducts.map((b) => (isRTL ?
b.product.nameAr : b.product.nameEn)).join('، ')}`. The sibling test
  that pins the fix covers only the option joins (`CallCentreConsole.test.tsx`
  lines 179 and 288 mention the comma; the size-blocked line is not asserted).
- How to reproduce or confirm: render the panel in English with two products
  whose every size is closed; the line reads "Name A، Name B".
- Impact: cosmetic, but it is the exact defect the same file's comment says was
  fixed.
- Confidence: confirmed (code reading).
- Suggested fix: direction only. Use `joinNames`.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `BranchDetailPanel.tsx:249` is
  identical.

### F-WOP-01-004 An error from the close-item dialog is shown again when the delivery-closure dialog is opened

- Severity: low
- Aspect: failure handling, state
- Where: `src/components/ops/BranchConsole.tsx:94`, `:513`, `:559-571`, `:589`
- Effective: yes
- What is wrong: one `dialogError` state serves both dialogs. The close-item
  paths clear it when they open (`:404`, `:529`, `:534`, `:541`), and Cancel on
  the delivery dialog clears it (`:565`), but Cancel on the close-item dialog
  does not (`:589` `onCancel={() => { if (!busy) setTarget(null); }}`), and the
  button that opens the delivery dialog clears only `requestError`
  (`:513` `onRequest={() => { setRequestError(null); setRequesting(true); }}`).
  After a refused close (for example "Not authorized to change availability",
  `BranchConsole.test.tsx:209-215`), cancelling and then pressing Request
  closure shows that refusal at the top of the delivery dialog
  (`error={dialogError}`, `:564`).
- Evidence: the lines quoted above.
- How to reproduce or confirm: make `snoozeProduct` reject, confirm a closure,
  cancel, open the Delivery tab, press the request button. Not executed.
- Impact: a cashier is told a delivery request failed with an item-availability
  message that does not belong to it.
- Confidence: confirmed (code reading).
- Suggested fix: direction only. Clear it where the dialog opens or on cancel.
- Live step implied: none.
- Fixed since the pinned commit: no (`BranchConsole.tsx:513` identical).

### F-WOP-01-005 Action-driven refreshes are not sequenced with the change-feed refresh

- Severity: low
- Aspect: concurrency
- Where: `src/components/ops/BranchConsole.tsx:114-143`, `:215`, and the
  callers at `:231`, `:243`, `:266`, `:279`, `:308`, `:318`, `:331`
- Effective: yes
- What is wrong: `useOpsChangeFeed` serialises its own refreshes
  (`useOpsChangeFeed.ts` builds a queue with a single trailing run), but every
  write handler calls `refresh()` directly, outside that queue. Two `refresh`
  calls can therefore be in flight, and the one that was started first can
  resolve last and overwrite newer state with an older read. `refresh` has no
  generation check and `branchId` is captured by closure. The window is a few
  hundred milliseconds. Every write also emits a change signal
  (`20260820130000_ops_change_events.sql`, `signal_availability_change`), which
  triggers another refresh within the 3 second floor, so the screen corrects
  itself.
- Evidence: `BranchConsole.tsx:278-279` `await opsApi.reopenProduct(branchId,
productId); await refresh();` versus `:215` `useOpsChangeFeed(refresh, {
channelKey: 'branch' });`.
- How to reproduce or confirm: unknown; needs a controllable async mock. Not
  executed.
- Impact: a just-reopened tile can flash closed for a few seconds.
- Confidence: likely.
- Suggested fix: direction only. Route all refreshes through one queue or drop
  results older than the latest started.
- Live step implied: none.
- Fixed since the pinned commit: no (identical).

### F-WOP-01-006 The expiry re-read is armed once, so "Reopening now" can persist after the 15 second re-read

- Severity: low
- Aspect: truth of comments, time
- Where: `src/components/ops/BranchConsole.tsx:147-159`, `:347-351`
- Effective: yes
- What is wrong: the comment says a re-read shortly after expiry "keeps the
  screen honest instead of leaving a row stuck at 'reopening now'". The effect
  depends on `[expired, refresh]`. `expired` is a boolean that stays true until
  the server flips the row, and `refresh` is stable, so the effect does not
  re-run: the timer fires once at 15 seconds. The sweeper runs once a minute
  (`docs/ARCHITECTURE.md` "Timed item availability"), so if the sweep lands after
  that single re-read the row stays at "Reopening now" until a change event or
  the 12 second fast poll or 60 second backstop. Realtime normally delivers the
  sweep's own signal, which is why this is low.
- Evidence: `BranchConsole.tsx:155-159`
  `useEffect(() => { if (!expired) return; const id = window.setTimeout(() => {
void refresh(); }, 15_000); return () => window.clearTimeout(id); }, [expired,
refresh]);`.
- How to reproduce or confirm: unknown; needs fake timers and a row that stays
  expired across the first re-read. Not executed.
- Impact: a tile reads "Reopening now" for up to about a minute while customers
  still cannot order the item.
- Confidence: likely.
- Suggested fix: direction only. Re-arm per refresh while any row is expired.
- Live step implied: none.
- Fixed since the pinned commit: no (identical).

### F-WOP-01-007 Countdowns, expiry and "awaiting" are computed from the device clock

- Severity: low
- Aspect: time, inputs
- Where: `src/components/ops/BranchConsole.tsx:106-110`, `:150-154`, `:347-351`,
  `:509`; consumed by `branchReference.ts` `isAwaiting` (`Date.parse(req.expiresAt)
  > now`)
- Effective: yes
- What is wrong: `now` is `Date.now()` on the iPad and is compared with
  server-set `snoozed_until` and `expires_at`. A device clock that is wrong by
  minutes shifts every countdown by that amount, marks timers expired early or
  late, and makes a pending delivery request read as not waiting
  (`isAwaiting`), which enables the request button; the server then refuses the
  second request. No server time offset is fetched.
- Evidence: `BranchConsole.tsx:106` `const [now, setNow] = useState(() =>
Date.now());`.
- How to reproduce or confirm: set the device clock ahead; not executed.
- Impact: a cashier reads the wrong "back in" time. Server enforcement is
  unaffected.
- Confidence: likely.
- Suggested fix: direction only. Derive an offset from a server response header
  or a trivial RPC and apply it to `now`.
- Live step implied: none.
- Fixed since the pinned commit: no (identical).

### F-WOP-01-008 The "General" tab is a hard-coded placeholder that claims nothing is saved

- Severity: low
- Aspect: truth of names, dead code
- Where: `src/components/ops/BranchConsole.tsx:490-495`;
  `src/components/ops/branch/BranchTabs.tsx` (`general` entry, label
  `tabGeneral`)
- Effective: yes
- What is wrong: the tab is always offered and, when opened, always renders
  `t('referenceEmptyTitle')` and `t('referenceEmptyBody')` ("Nothing saved yet",
  "An administrator adds the numbers, links and logins you need here.",
  `opsStrings.ts:412-413`) without reading any data. The real reference entries
  are on the next tab (`tab === 'branch'`, `:497-503`). A branch that has
  entries is told on this tab that nothing is saved. No test covers the tab
  (search `tab-general` in `*.test.*` under `ops/` finds nothing; the same search
  for `tab-delivery` finds `BranchConsole.test.tsx:325`, so the term works).
- Evidence: `BranchConsole.tsx:493`
  `<Notice title={t('referenceEmptyTitle')} action={t('referenceEmptyBody')}
tone="info" />`.
- How to reproduce or confirm: open the General tab on any branch.
- Impact: a cashier is misled about where branch information lives.
- Confidence: confirmed.
- Suggested fix: direction only. Remove the tab or give it content.
- Live step implied: none.
- Fixed since the pinned commit: no (identical).

### F-WOP-01-009 The delivery-request wiring and the failure path of the console have no test, and the test header claims otherwise

- Severity: low
- Aspect: tests, truth of comments
- Where: `src/components/ops/BranchConsole.test.tsx:28-31`, `:35-36`, `:112-113`,
  `:323-332`; `src/components/ops/BranchConsole.tsx:225-249`, `:505-516`,
  `:559-571`
- Effective: yes
- What is wrong: the header comment says the delivery and reference reads are
  mocked "because this suite is about item availability; their own behaviour is
  covered by branchReference.test.ts and BranchReferenceCard.test.tsx". Those
  two cover the pure helpers and the reference card. Nothing covers
  `sendRequest`, `withdrawRequest`, the `PauseDeliveryDialog` wiring or the
  `DeliveryRequestCard`: `requestDeliveryPause` and `cancelDeliveryRequest` are
  defined and given resolved values (`:35-36`, `:112-113`) but no assertion
  names either (search of the file for both names finds only those four lines;
  the same search for `reopenProduct` finds many, so the term works). There is
  no `DeliveryRequestCard` or `PauseDeliveryDialog` test file in `ops/`. The
  only delivery assertion is that the tab renders text (`:323-332`). No test
  makes `refresh` reject, so F-WOP-01-001 is unpinned.
- Evidence: the lines quoted above.
- How to reproduce or confirm: delete the `requestDeliveryPause` call in
  `sendRequest`; no test in this package fails. Not executed.
- Impact: a regression in the request-delivery-closure path ships unseen.
- Confidence: confirmed by search.
- Suggested fix: direction only.
- Live step implied: none.
- Fixed since the pinned commit: no (identical).

### F-WOP-01-010 A test named "in either language" asserts one language

- Severity: low
- Aspect: tests, truth of names
- Where: `src/components/ops/BranchConsole.test.tsx:463-469`
- Effective: yes
- What is wrong: `it('filters the menu by search in either language', ...)`
  types `'cola'` only. The Arabic-name path of the search (in `ItemsTab`) is not
  exercised, and the fixture products give Arabic names identical to the English
  ones (`:53-54` `nameAr: nameEn`), so even a query in Arabic could not tell the
  two fields apart.
- Evidence: `BranchConsole.test.tsx:466` `fireEvent.change(box, { target: {
value: 'cola' } });`.
- How to reproduce or confirm: make the search match `nameEn` only; the test
  still passes. Not executed.
- Impact: bilingual search could regress unseen.
- Confidence: confirmed by reading.
- Suggested fix: direction only. Give the fixture distinct Arabic names and
  search by one.
- Live step implied: none.
- Fixed since the pinned commit: no (identical).

### F-WOP-01-011 A revealed credential stays on screen and in state until someone presses Hide or changes tab

- Severity: low
- Aspect: data, secrets handling
- Where: `src/components/ops/BranchReferenceCard.tsx:36`, `:43-61`, `:126-145`
- Effective: yes
- What is wrong: after a reveal, the plaintext lives in `revealed` and is
  rendered until Hide or until the card unmounts (the console unmounts it when
  the tab changes, `BranchConsole.tsx:497-503`). There is no timeout, no hide on
  `visibilitychange`, and no invalidation when `entries` are refreshed, so a
  credential that an administrator rotates after a reveal stays displayed with
  the old value. The surface is a shared POS iPad. The design is stated in the
  header comment and is deliberate ("Revealed values live in component state and
  are dropped when the screen unmounts"); this finding records the exposure
  window rather than a defect in what the comment claims. Every reveal is
  audited server-side, which bounds accountability, not exposure. An empty
  revealed string would also render as a blank value with a Hide button
  (`displayValue` uses `revealed ?? SECRET_MASK`, so `''` is not masked).
- Evidence: `BranchReferenceCard.tsx:36`
  `const [revealed, setRevealed] = useState<Record<string, string>>({});`.
- How to reproduce or confirm: reveal, leave the screen idle; the value stays.
- Impact: low; staff-only surface behind sign-in.
- Confidence: confirmed (code reading).
- Suggested fix: direction only. Auto-hide after a short interval and on tab
  hide.
- Live step implied: none.
- Fixed since the pinned commit: no (identical).

### F-WOP-01-012 The live-countdown test depends on wall-clock timing

- Severity: info
- Aspect: tests
- Where: `src/components/ops/BranchConsole.test.tsx:131-142`
- Effective: yes
- What is wrong: the row expires 90 seconds after the mock is set, and the test
  asserts the text matches `/^1:(29|30)$/` (`:141`). Render and the first
  `findByText` poll must complete inside about a second, and the tile's clock
  ticks every second; a loaded CI runner can show `1:28` and fail. No fake
  timers are used. It also asserts a countdown exists, not that it decreases.
- Evidence: `BranchConsole.test.tsx:134` `snoozedUntil: new Date(Date.now() +
90_000).toISOString(),`.
- How to reproduce or confirm: not executed; no failure was observed in this
  audit.
- Impact: possible intermittent CI failure.
- Confidence: suspected; a repeated local run would settle it.
- Suggested fix: direction only. Use fake timers.
- Live step implied: none.
- Fixed since the pinned commit: no (identical).
