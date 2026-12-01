# WOP-02 findings: console, branch operations (call-centre board, dialogs, tiles)

Package files (12), each read in full from line 1 to its last line:
`CallCentreConsole.tsx` (1-453), `CallCentreConsole.test.tsx` (1-553),
`CloseItemDialog.tsx` (1-100), `DeliveryRequestCard.tsx` (1-106),
`OpsChoiceChips.tsx` (1-70), `OpsConsole.tsx` (1-79),
`PauseDeliveryDialog.tsx` (1-113), `RequestsWaitingCard.tsx` (1-116),
`RequestsWaitingCard.test.tsx` (1-181), `alertSound.ts` (1-40),
`branch/BranchTabs.tsx` (1-83), `branch/ItemTile.tsx` (1-148), all under
`src/components/ops/`.

Read to judge them (not part of this package): `src/lib/opsApi.ts:120-600`,
`src/lib/branchConfigApi.ts:51-110`, `src/components/ops/callCentre.ts:300-606`,
`src/components/ops/branchReference.ts:26-75`, `src/components/ops/branchConsole.ts:73-86`,
`src/components/ops/opsStrings.ts` (keys used here),
`src/components/ops/BranchDetailPanel.tsx` (grep for request and resume lines),
`src/lib/roles.ts:11-42`, and the server side:
`supabase/migrations/20260820120500_branch_delivery_rpcs.sql:20-175`
(`set_branch_delivery_pause`, `clear_branch_delivery_pause`,
`set_delivery_area_disabled`, `clear_delivery_area_disabled`),
`supabase/migrations/20260916120000_branch_delivery_requests.sql:86-357`
(table policy and the three request RPCs),
`20260820120000_branch_delivery_control.sql:135-154`,
`20260923120000_branch_variant_availability.sql:104-115`,
`20260820100500_ops_branch_scoping.sql:19-27,38-44,106-137`.

Authorization result: every write this package's screens can trigger is gated
on the server. Pause, resume, area disable and enable, and answering a request
all require `is_admin() or is_call_center()` inside `SECURITY DEFINER`
functions with `search_path` pinned. `resolve_branch_delivery_request` locks
the row (`for update`), refuses an already-answered row and retires an expired
one without acting on it. No control is hidden in the UI but open in the API
beyond what the role is meant to do. Call-centre and branch accounts work at
AAL1 by recorded owner decision (`OpsConsole.tsx:20-23`, migration
`20260820100500:19-27`); that is a design choice, not a finding here.

Injection: no `dangerouslySetInnerHTML`, `href` or `window.open` in any
package file. The search term was first confirmed on a known positive
(`node_modules/react-dom/cjs/react-dom-server.bun.production.js`, and `href=`
at `BranchReferenceCard.tsx:96`). Branch notes and names render as React text.

Current tree (`auditcur3`, 50a2241): 11 of the 12 package files are
byte-identical to the pinned tree (`diff -q` silent). `branch/ItemTile.tsx`
differs by one colour class at line 141 (`text-sky` to `text-sky-ink`). The
helpers `callCentre.ts`, `branchReference.ts`, `branchConsole.ts`,
`BranchDetailPanel.tsx` and `src/lib/opsApi.ts` are identical. `opsStrings.ts`
only gained new keys. No migration in the current tree adds a sweeper for
`branch_delivery_requests`. So every finding below is still present today.

Method note: nothing was executed. The local Postgres socket was absent
(`psql: error: connection to server on socket "/var/run/postgresql/.s.PGSQL.5432" failed: No such file or directory`),
so server behaviour was established by reading the effective definitions. The
Vitest suites were not run, because Vitest writes a cache outside `results/`.
Confidence is stated per finding.

### F-WOP-02-001 A branch with a waiting or lapsed delivery request is a red tile that says nothing, and a lapsed one stays red with nothing to act on until somebody else touches it

- Severity: medium
- Aspect: Correctness; Failure; Truth of comments; Tests
- Where: `src/components/ops/CallCentreConsole.tsx:176` (raw `pendingRequests` into the board), `:294-385` (tile body), `:196-205` (toast); `src/components/ops/callCentre.ts:321-326` (requests grouped with no expiry filter), `:380-385`, `:406`, `:539-542` (request makes a branch critical); `src/components/ops/RequestsWaitingCard.tsx:51-52` (card filters by expiry); `src/lib/opsApi.ts:538-546` (`status = 'pending'` only); `supabase/migrations/20260916120000_branch_delivery_requests.sql:170-177`, `:304-313` (rows retired only when touched)
- Effective: yes
- What is wrong: the board summary and the requests card disagree about which requests are live. `pendingDeliveryRequests` returns every row with `status = 'pending'`. The server retires a lapsed row only when the same branch files a new request or someone calls `resolve`. No job sweeps them, and the TTL is 60 minutes (`c_ttl_minutes constant integer := 60`, migration line 130). `buildClosureSummaries` groups these rows with no expiry check (`for (const req of input.pendingRequests ?? [])`) and keeps the branch on the board for any of them (`&& pendingRequests.length === 0) continue;`). `severityBand` then returns `'critical'` (`if (summary.pendingRequests.length > 0) return 'critical';`). The card drops the same row (`const live = requests.filter((r) => isAwaiting(r, now));`). So a request that lapsed unanswered leaves the branch on the board as a red tile, ranked first. The card above offers nothing to answer, and the tile body has no line for requests. Its counts are all zero, and the time line falls through every branch to `if (!first) return null;` (line 377). `BranchDetailPanel.tsx` never reads `pendingRequests`; a grep for `pendingRequests|requests` in it finds nothing. The "Every branch is running normally" state (line 286, `summaries.length === 0`) cannot appear while such a row exists. The same blank red tile appears for a live request, because the tile has no request line either. And when a request arrives, the toast says `New closure: <branch>` (line 203, `newClosure` is 'New closure'), although nothing has closed.
- Evidence: the quoted lines. TTL: `c_ttl_minutes constant integer := 60;      -- an unanswered request dies after an hour`. The only `set status = 'expired'` statements for this table are in `request_branch_delivery_pause` (line 174, own branch only) and `resolve_branch_delivery_request` (line 306). A repository-wide grep for `set status = 'expired'` returns these two plus the unrelated `checkout_sessions` statements, which also proves the search term works. `CallCentreConsole.test.tsx:112` mocks `pendingDeliveryRequests` as `[]` for every case, so nothing tests a request on the board.
- How to reproduce or confirm: on a local database, as a branch operator, call `request_branch_delivery_pause`. Then set that row's `expires_at` to the past. As the call centre, load the board: the branch shows as a red tile at the top with no text under its name, the requests card is absent, and the branch panel says nothing about a request. In a component test, mock `pendingDeliveryRequests` with one row whose `expiresAt` is in the past and assert the board is not all-clear.
- Impact: when a branch's request lapses unanswered (for example, a quiet shift), the call-centre wall shows that branch as the most urgent item, with no reason and no action, for as long as the branch sends nothing new. That can be indefinite. The operator learns to ignore the red band, which is exactly what this board's design is meant to prevent. And a lapsed request also blocks the all-clear for every other branch.
- Confidence: confirmed by code trace across the client and the effective SQL; not executed (no local database).
- Suggested fix: direction: filter requests with `isAwaiting` before they reach `buildClosureSummaries`, or retire lapsed rows with a scheduled sweep. Give the tile a request line ("Delivery request waiting, expires in N m"). Use a request-specific toast.
- Live step implied: a console deploy for the client fix; a migration apply if a sweep is chosen.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/ops/CallCentreConsole.tsx:176`, `auditcur3/src/components/ops/callCentre.ts:321-326`, `:539-542` (files identical).

### F-WOP-02-002 After a failed refresh, the option strip, the request queue and an open branch panel keep showing the last good data beside the error

- Severity: low
- Aspect: Failure; Truth of comments
- Where: `src/components/ops/CallCentreConsole.tsx:142-144` (catch keeps previous state), `:265-273` (requests card), `:394-414` (option-only strip), `:416-434` (open panel), against the comments at `:117-119` and `:282-284`
- Effective: yes
- What is wrong: a failed `Promise.all` sets `error` and leaves every state slice at its last successful value. The main grid is hidden while `error` is set (`) : error ? ( ... null`). But three surfaces are not gated on `error`. The "Branches with closed options only" card renders from stale `modAvailability`. `RequestsWaitingCard` renders stale `pendingRequests`, with live Accept and Decline buttons. An open `BranchDetailPanel` keeps the stale summary. The file's own comment says "A partial board is worse than an error here: an operator cannot tell 'no options closed' from 'the option read failed', and would tell a customer the item is fine".
- Evidence: `:143` `setError(e instanceof Error ? e.message : String(e));` with no reset of the other slices; `:394` `{optionOnly.length > 0 ? (` has no `error` condition; `:265` `<RequestsWaitingCard requests={pendingRequests}` has no `error` condition.
- How to reproduce or confirm: in the existing suite, let the first load return a closed optional option, make the second `allModifierAvailability` reject, press Refresh, and assert the option strip disappears. Today it stays.
- Impact: an operator who sees the error banner may still quote the stale option list ("garlic sauce is off at Jeddah") as current. Answering a stale request is safe, because the server refuses an answered or expired row. Small impact.
- Confidence: confirmed by code trace.
- Suggested fix: direction: gate the strip and the panel on `!error`, or clear the slices on failure, and label the requests card as possibly stale.
- Live step implied: none (console deploy only).
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/ops/CallCentreConsole.tsx:142-144`, `:394` (file identical).

### F-WOP-02-003 Refreshes from the change feed, the Refresh button and each action are not sequenced, so an older response can overwrite a newer one

- Severity: low
- Aspect: Concurrency and idempotency
- Where: `src/components/ops/CallCentreConsole.tsx:115-147` (`refresh`), `:107`, `:230` (action-driven refresh), `:151` (feed-driven refresh), `:258` (button)
- Effective: yes
- What is wrong: `refresh` has no request counter and no abort. It applies whatever resolves, in resolve order. After a pause, `act` awaits `refresh()`, and the change feed fires its own `refresh` for the same server event. If the earlier-started read resolves later, the board shows the pre-pause state until the next event or poll. The Refresh button is disabled only while `loading || busy`, and `loading` is false after the first load, so a manual press can also overlap a feed refresh. This is the same defect as `F-WOP-01-005` in the branch console.
- Evidence: `:120` `const [avail, ...] = await Promise.all([` then unconditional `setAvailability(avail);` and the rest at `:134-139`.
- How to reproduce or confirm: in a test, make the first `branchDeliveryState` call resolve after a second call started later, and assert the board shows the second result.
- Impact: a transient wrong board for a few seconds, corrected by the next refresh. Low.
- Confidence: likely (timing-dependent; trace certain).
- Suggested fix: direction: a monotonically increasing sequence number per call, ignoring results older than the newest applied.
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/ops/CallCentreConsole.tsx:115-147`.

### F-WOP-02-004 A failed pause, resume, area change or item close is titled "Could not load data", and on the board the same error is shown twice

- Severity: low
- Aspect: Correctness; Failure
- Where: `src/components/ops/CallCentreConsole.tsx:277`, `:423`, `:441`; `src/components/ops/PauseDeliveryDialog.tsx:77`; `src/components/ops/CloseItemDialog.tsx:64`; string `src/components/ops/opsStrings.ts:258` (`loadFailed: 'Could not load data'`) and `:32` (Arabic)
- Effective: yes
- What is wrong: action failures use the load-failure title. `act` stores the RPC error in `actionError`. The page renders `<Notice title={t('loadFailed')} action={actionError} ...>` (line 277) and also passes the same `actionError` to the open panel (`error={actionError}`, line 423) or the pause dialog (line 441). Those render it again under the same `loadFailed` title (`PauseDeliveryDialog.tsx:77`). So a refused pause reads "Could not load data" twice, once behind the modal.
- Evidence: the quoted lines.
- How to reproduce or confirm: make `pauseDelivery` reject in the existing suite and count notices titled "Could not load data".
- Impact: the operator is told a read failed when a write failed, so they may retry a refresh instead of the action, or assume the pause took effect. Low.
- Confidence: confirmed by code trace.
- Suggested fix: direction: an action-failure title ("Could not save the change"), shown once, in the surface that owns the action.
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/ops/CallCentreConsole.tsx:277`, `auditcur3/src/components/ops/PauseDeliveryDialog.tsx:77`, `auditcur3/src/components/ops/CloseItemDialog.tsx:64`; the string is now at `auditcur3/src/components/ops/opsStrings.ts:277`.

### F-WOP-02-005 When several branches worsen in one refresh, the toast names only the first and the rest are not mentioned

- Severity: low
- Aspect: Correctness; Failure
- Where: `src/components/ops/CallCentreConsole.tsx:200-204`
- Effective: yes
- What is wrong: `newlyClosedBranchIds` returns every branch that worsened, and the effect uses only `fresh[0]`: `const first = summaries.find((s) => s.branch.id === fresh[0]);` and `setToast(\`${t('newClosure')}: ${...first.branch.nameEn}\`)`. A second toast in the same 6-second window replaces the first (`:207-211`). The comment above says comparing per branch exists so that "one branch recovering cannot mask another failing", but one branch failing does mask another failing, as far as the toast is concerned.
- Evidence: the quoted lines.
- How to reproduce or confirm: refresh from an all-clear board to two closed branches and read the toast.
- Impact: the tiles still show both branches, so the information is on screen; only the alert under-reports. Low.
- Confidence: confirmed by code trace.
- Suggested fix: direction: name all fresh branches, or "Riyadh and 2 more".
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/ops/CallCentreConsole.tsx:200-204`.

### F-WOP-02-006 The call centre lifts an untimed delivery closure with one tap, with no confirmation and nothing to say it was not a timed pause

- Severity: low
- Aspect: Destructive-action confirmation; Authorization (intended scope)
- Where: `src/components/ops/CallCentreConsole.tsx:426` (`onResumeDelivery={() => { void act(() => opsApi.resumeDelivery(openSummary.branch.id)); }}`); `src/components/ops/BranchDetailPanel.tsx:100`, `:109`; `src/components/ops/PauseDeliveryDialog.tsx:24-26`; `supabase/migrations/20260820120500_branch_delivery_rpcs.sql:77-99` (`clear_branch_delivery_pause`)
- Effective: yes
- What is wrong: the pause dialog describes the untimed closure as "the separate admin toggle on the branch card, which is a different decision with a different meaning ('off until further notice' rather than 'off for an hour')". The board shows it as "Paused with no timer". The panel's Resume button calls `resumeDelivery` at once, with no confirmation. The server clears any closure for `is_admin() or is_call_center()`, whether it was timed or not (`set delivery_temporarily_closed = false where id = p_branch_id and delivery_temporarily_closed`). So an off-until-further-notice decision taken by head office is reversed by one tap on a shared call-centre machine. The tap is effective immediately for customers. This is the delivery-side analogue of `F-WOP-01-002`. Whether the call centre may lift an admin's untimed closure is an owner decision the repository does not record.
- Evidence: the quoted lines.
- How to reproduce or confirm: in the existing suite, the case "resumes delivery from the panel" (`CallCentreConsole.test.tsx:386-396`) uses an untimed pause (`deliveryTemporarilyClosed: true`, no `deliveryClosedUntil`). One click calls `resumeDelivery('b1')`.
- Impact: delivery reopens at a branch head office had closed indefinitely, for example for a staffing or legal reason, and customers start ordering delivery there. It is reversible by an admin. Low, pending the owner's intent.
- Confidence: confirmed by code trace; the intended policy is unknown.
- Suggested fix: direction: confirm before resuming an untimed closure and say it was set by an administrator, or restrict untimed clears to `is_admin()`.
- Live step implied: an owner decision; a migration apply if the server rule changes.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/ops/CallCentreConsole.tsx:426` (file identical).

### F-WOP-02-007 An answer error or "request expired" message stays on the board until the next answer, and keeps the requests card on screen with an empty queue

- Severity: low
- Aspect: Failure; Correctness
- Where: `src/components/ops/CallCentreConsole.tsx:103`, `:106`, `:109`; `src/components/ops/RequestsWaitingCard.tsx:52`, `:69`
- Effective: yes
- What is wrong: `requestError` is cleared only at the start of the next `answerRequest` (`setRequestError(null)`, line 103). The card renders whenever there is an error, even with an empty queue (`if (live.length === 0 && !error) return null;`). So after one expired or refused answer, the board shows "Requests waiting" with "The request could not be answered" or "That request expired before it was answered". It shows this for the rest of the shift, or until another request is answered. The message also lingers when the request it describes is long gone, for example after the branch sent a fresh request.
- Evidence: the quoted lines; `RequestsWaitingCard.test.tsx:165-180` pins that the error survives an empty queue, but nothing bounds it.
- How to reproduce or confirm: answer a request whose `resolveDeliveryRequest` returns `{ status: 'expired' }`, then wait; the card never goes away.
- Impact: a permanent amber or red card on a board whose design is to show only what is wrong. Low.
- Confidence: confirmed by code trace.
- Suggested fix: direction: clear the message on the next successful refresh, or after a timeout like the toast.
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/ops/RequestsWaitingCard.tsx:52`.

### F-WOP-02-008 The branch's delivery-request card can show a days-old "accepted" or "declined" answer as if it were the latest

- Severity: low
- Aspect: Correctness; Truth of comments
- Where: `src/components/ops/DeliveryRequestCard.tsx:40`, `:82-87`; `src/components/ops/branchReference.ts:38-52` (`lastAnswered`); `src/lib/opsApi.ts:489-498` (newest five, any status)
- Effective: yes
- What is wrong: when nothing is waiting, the card shows `lastAnswered(requests, now)`: `requests.find((r) => r.status === 'accepted' || r.status === 'declined')`. Requests come newest first, five at most, with no age bound. If the newest request expired or was withdrawn, `find` skips it and returns an older answered one. The card then shows "Your request was declined" with that old resolution note, from any time in the past, as if it answered the last request. The helper's comment says it reports "an answered request the cashier has probably not seen yet", which nothing in the code enforces.
- Evidence: the quoted lines.
- How to reproduce or confirm: seed one declined request from yesterday and one expired request from today for a branch; the card shows the declined notice.
- Impact: a cashier may believe their latest request was declined and why, when it actually lapsed unanswered, so they do not re-send it. Low.
- Confidence: confirmed by code trace.
- Suggested fix: direction: report only the newest request's outcome, or bound `lastAnswered` by age and say "expired" when the newest one did.
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/ops/DeliveryRequestCard.tsx:40` and `auditcur3/src/components/ops/branchReference.ts:46-52` (files identical).

### F-WOP-02-009 The console shell's comment says the call centre gets a placeholder; it gets the full cross-branch board

- Severity: low
- Aspect: Truth of comments
- Where: `src/components/ops/OpsConsole.tsx:25-26` against `:68-69`
- Effective: yes
- What is wrong: "The call-centre board is a later phase; that role currently gets a scoped placeholder rather than a branch console it has no branch for." The render is `{isCallCentre ? (<CallCentreConsole i18n={i18n} />)`, the full board with pause, resume, area and request controls.
- Evidence: the quoted lines.
- How to reproduce or confirm: read the file.
- Impact: a reviewer judging the AAL1 exemption at lines 20-23 from this header would underestimate what the call-centre role can do from this shell. Low.
- Confidence: confirmed.
- Suggested fix: direction: describe the board and its write controls.
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/ops/OpsConsole.tsx:25-26`.

### F-WOP-02-010 Tile counts read "1 items unavailable", "1 sizes closed", "1 areas disabled", and four tests pin the wrong plural

- Severity: low
- Aspect: Correctness; Tests
- Where: `src/components/ops/CallCentreConsole.tsx:321`, `:326`, `:337`, `:342`; strings `src/components/ops/opsStrings.ts:355-357`, `:307` (and Arabic `:102-104`, `:121`); tests `src/components/ops/CallCentreConsole.test.tsx:164`, `:260-261`, `:500`, `:541`
- Effective: yes
- What is wrong: every count is rendered as `{n} {t('...Count')}` with a single plural string, so a count of one reads "1 items blocked". The Arabic strings are plural forms too. The tests assert the ungrammatical text (`/1 items blocked/i`, `/1 sizes closed/i`, `/1 items unavailable/i`), so a fix would fail them. `ItemTile.tsx` already has a singular key (`sizesCountOne`), so the pattern exists in this directory.
- Evidence: the quoted lines.
- How to reproduce or confirm: run the existing suite; the cases pass with the plural text.
- Impact: cosmetic, on a wall display read at a glance. Low.
- Confidence: confirmed.
- Suggested fix: direction: singular and plural keys (Arabic needs dual and plural forms) and update the four tests.
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/ops/CallCentreConsole.tsx:321`; strings now at `auditcur3/src/components/ops/opsStrings.ts:393`.

### F-WOP-02-011 The item tile has a dead singular branch, a chevron that does not mirror in Arabic, and an image-failure flag that never resets

- Severity: low
- Aspect: Dead code; Correctness (RTL)
- Where: `src/components/ops/branch/ItemTile.tsx:140-144`, `:58-59`
- Effective: yes
- What is wrong: (a) the size line is rendered only when `tiers.length > 1`, but inside it chooses `tiers.length === 1 ? 'sizesCountOne' : 'sizesCount'`, so the singular branch can never run. (b) The line ends with a literal `›`, which points into the text in an Arabic layout. (c) `imageFailed` is set once by `onError` and never reset, so if the product's `imageUrl` is corrected while the console is open, the tile keeps the fallback block until remount.
- Evidence: `:140` `{tiers.length > 1 ? (`, `:142` ``{`${tiers.length} ${t(tiers.length === 1 ? 'sizesCountOne' : 'sizesCount')} ›`}``, `:58` `const [imageFailed, setImageFailed] = useState(false);`.
- How to reproduce or confirm: read the file; for (b), render the grid in Arabic.
- Impact: cosmetic. Low.
- Confidence: confirmed by code trace.
- Suggested fix: direction: drop the dead ternary, use a direction-aware chevron, and key the failure flag on `imageUrl`.
- Live step implied: none.
- Fixed since the pinned commit: no. `auditcur3/src/components/ops/branch/ItemTile.tsx:140-144` changed only the colour class; the three points are unchanged.

### F-WOP-02-012 The branch tab bar is described as roving tabs but has no arrow-key handling, no roving tabindex and no tab panels

- Severity: low
- Aspect: Accessibility; Truth of comments
- Where: `src/components/ops/branch/BranchTabs.tsx:29-31`, `:45-59`
- Effective: yes
- What is wrong: the comment says "`role=\"tablist\"` with roving `aria-selected`". Each tab is a plain button in the tab order, with no `tabIndex` management, no `onKeyDown` and no `aria-controls`. No element in `src/components/ops` has `role="tabpanel"`: a grep for `tabpanel` there finds nothing, and the same grep finds `role="tablist"` in this file. Screen-reader users are told they are in a tablist that does not behave like one.
- Evidence: the quoted lines and the grep.
- How to reproduce or confirm: focus the tab bar and press the arrow keys; nothing moves.
- Impact: minor accessibility defect on staff hardware. Low.
- Confidence: confirmed by code trace.
- Suggested fix: direction: implement the WAI-ARIA tabs pattern, or drop the tab roles and use pressed buttons.
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/ops/branch/BranchTabs.tsx:45-59`.

### F-WOP-02-013 Each alert beep creates a new AudioContext that is closed only from `onended`, which a blocked (suspended) context never reaches

- Severity: low
- Aspect: Failure; Resource use
- Where: `src/components/ops/alertSound.ts:23`, `:34-36`
- Effective: yes
- What is wrong: `const ctx = new Ctor();` is created per call, and the only `close()` is in `osc.onended`. A browser that has not seen a user gesture creates the context in the `suspended` state, so the oscillator never plays, `onended` never fires, and the context is never closed. A call-centre board left open on a wall without interaction accumulates one open context per alert. Browsers bound or warn on the number of live audio contexts.
- Evidence: the quoted lines; the file header says autoplay is blocked "until the user has interacted with the page".
- How to reproduce or confirm: open the board in Chrome without clicking, trigger alerts, and watch `chrome://media-internals` for growing audio contexts. Not executed.
- Impact: memory and audio-resource growth on a long-lived kiosk tab. Low.
- Confidence: suspected (browser behaviour not tested here).
- Suggested fix: direction: one shared context, resumed on the first user gesture, or close the context when it is not `running`.
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/ops/alertSound.ts:23-36`.

### F-WOP-02-014 The request path, the request card and the shell have no test, and the "tier read unavailable" case cannot fail on the path it is named for

- Severity: low
- Aspect: Tests
- Where: `src/components/ops/CallCentreConsole.test.tsx:112`, `:544-551`; untested: `src/components/ops/CallCentreConsole.tsx:102-113` (`answerRequest`), `src/components/ops/DeliveryRequestCard.tsx` (whole file), `src/components/ops/OpsConsole.tsx` (whole file), `src/components/ops/alertSound.ts`
- Effective: yes
- What is wrong: (a) The case "survives the tier read being unavailable" sets `ops.allVariantAvailability.mockResolvedValue([])`, the same value `beforeEach` already sets (line 104). It never exercises the missing-relation branch in `opsApi.allVariantAvailability` (`if (isMissingRelation(error)) return [];`), so it is a duplicate of the all-clear case. (b) `pendingDeliveryRequests` is `[]` in every case and `resolveDeliveryRequest` is never asserted. Nothing tests that Accept and Decline reach the RPC, the `expired` message, or a request on the board (which is how `F-WOP-02-001` went unseen). (c) A grep of every `*.test.ts*` under `src` for `DeliveryRequestCard`, `OpsConsole`, `playAlertBeep` and the card's strings finds only the beep mock in this suite. `BranchConsole.test.tsx` covers `ItemTile` and `BranchTabs` indirectly through `tile-` and `tab-` test ids (28 matches for `tile-`). It does not cover the request card (`F-WOP-01-009`).
- Evidence: the quoted lines and greps.
- How to reproduce or confirm: delete `answerRequest`'s body and run the suite; it stays green.
- Impact: regressions on the request flow, the one place this board asks an operator to decide, would ship unnoticed. Low.
- Confidence: confirmed by reading; the suite was not run.
- Suggested fix: direction: a case per request outcome (accepted, declined, expired, refused); a board case with a pending and a lapsed request; a real missing-relation case at the `opsApi` layer.
- Live step implied: none.
- Fixed since the pinned commit: no. Both test files are identical in `auditcur3`.
