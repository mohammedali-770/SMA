# WAV-01 findings: console admin views (header, sidebar, nav model, live badge, alert bar, numeric field, push bell, time helpers, alert row)

Package files (pinned commit `fe53628`): 14 files under `src/components/admin/view/`, read in full, line 1 to the last (ranges in `results/coverage/WAV-01.tsv`). Every file's on-disk blob matches `ledger.tsv`.

Current tree (`50a2241`, `auditcur3`): 12 of the 14 files are byte-identical to the pinned tree (`cmp -s`). The other two differ only in colour classes from the status-ink fix: `AdminHeader.tsx:77-78` (`text-danger-ds` to `text-danger-ink`, `text-mint` to `text-mint-ink`) and `PushBell.tsx:105` (`text-mint` to `text-mint-ink`). No finding below touches those lines, so every finding is still present today at the same line numbers. The shell lines cited from `src/components/AdminDashboard.tsx` were also re-read in the current tree (reset effect now at `:196-206`, coupons guard at `:344`, bell wiring at `:246-262`).

Execution: nothing in this package is SQL, so no database clone was made. Component behaviour was executed in jsdom (vitest 4.1.12, React 19) from scratch test files kept outside the repository, with `AppContext` mocked in a setup file only because the worktree lacks `apps/mobile` dependencies (`expo/tsconfig.base` unresolved). With that setup the package's own 8 test files in `src/components/admin/view/` pass (103 tests). Nothing under the pinned worktree outside `results/` was edited.

## Summary

| ID  | Severity | Title                                                                                                      | Effective today |
| --- | -------- | ---------------------------------------------------------------------------------------------------------- | --------------- |
| 001 | medium   | Escape in a numeric admin field WRITES the value it claims to abandon (VAT, delivery fee, minimum, ETA)     | yes             |
| 002 | low      | Enter commits twice when the typed text is not in canonical form; the comment says commit is idempotent    | yes             |
| 003 | low      | A server change that lands while the field is focused is never shown; the field keeps the stale value      | yes             |
| 004 | low      | Below `lg` the critical operations-health badge is hidden behind the drawer; health badges have no test    | yes             |
| 005 | low      | Arabic count and age strings ignore grammatical number ("1 طلبات", "قبل 5 يوم"); no native read recorded  | yes             |
| 006 | low      | An accountant opening `#coupons` gets a blank console: the hash parser accepts a tab the role cannot see   | yes             |
| 007 | low      | Alert timeline shows "No events." when the fetch failed                                                     | yes             |
| 008 | low      | Accessibility defects across the package: block content in buttons, conflicting live region, small targets | yes             |
| 009 | info     | Test names and guards that claim more than they check                                                        | yes             |
| 010 | info     | `LiveMode` is widened to `string`, which lets an unknown mode render as amber "Auto-refreshing"            | yes             |
| 011 | low      | The push bell's remedy sentence exists only in `title` and `aria-label`, invisible on the iPhone it targets | yes             |

No critical or high finding.

### F-WAV-01-001 Escape in a numeric admin field writes the value it claims to abandon

- Severity: medium
- Aspect: correctness, money (live delivery fee and VAT), tests, truth of comments
- Where: `src/components/admin/view/NumericCommitField.tsx:85` (`onBlur`), `:88-94` (Escape branch), `:54-69` (`commit`); test `src/components/admin/view/NumericCommitField.test.tsx:86-92`; call sites `src/components/admin/SettingsPanel.tsx:291-299` (VAT percentage), `src/components/admin/view/branches/BranchCard.tsx:148-169` (delivery fee, delivery minimum, ETA)
- Effective: yes
- Fixed since the pinned commit: no (`auditcur3` `NumericCommitField.tsx` byte-identical; call sites now `SettingsPanel.tsx:305` and `BranchCard.tsx:148,155,162`)
- What is wrong: the Escape branch resets `draft` with `setDraft(restored)` and sets `settled.current = restored`, then calls `blur()`. The blur fires synchronously, inside the same event, so React runs the `onBlur` handler from the render that is still committed, whose `draft` is the typed value. `commit()` then sees `draft !== settled.current` (typed text against the restored text), parses the typed value, and calls `onCommit` with it. The field then shows the old value while the typed value has been written.
- Evidence: `:85` `onBlur={() => { focused.current = false; commit(); }}`; `:88-93` `if (e.key === 'Escape') { const restored = numericFieldDisplay(value); setDraft(restored); settled.current = restored; setRejected(false); (e.target as HTMLInputElement).blur(); }`; `:55` `if (draft === settled.current) return;`. Scratch probe (jsdom): render with `value={25}`, `input.focus()`, change to `999`, keyDown Escape. Output: `ESC calls [[999]] value 25`. The same probe without `focus()` (the repository test's shape) prints `ESC-unfocused calls []`: jsdom does not fire blur on an element that never had focus, so `NumericCommitField.test.tsx:86-92` passes while the defect is present, and cannot fail on it. Server side, nothing bounds the value from above: `supabase/migrations/20260707…_catalog.sql:17-18` `delivery_fee numeric(10,2) not null default 0 check (delivery_fee >= 0)`, and writes pass the `_admin_write` policy (`:122-126`, `is_admin()`).
- How to reproduce or confirm: in a jsdom test, render `<NumericCommitField label="Fee" value={25} onCommit={spy} />`, focus the input, change it to `999`, press Escape; `spy` is called with `999`. In a browser: on the Branches tab, click into a delivery fee, type a wrong value, press Escape; the card reverts on screen and then shows the typed fee once the write and refresh land.
- Impact: an administrator who mistypes a delivery fee, minimum order or VAT rate and presses Escape to cancel (the documented way to cancel, `:88` comment block and test name "Escape abandons the edit without writing") stores the mistyped value on the live branch or brand settings. Customers then see and pay that fee at checkout until someone notices. VAT is capped at 100 by `max`; fee and minimum have no upper bound in the client or the database.
- Confidence: confirmed in jsdom with React 19; the mechanism (a nested synchronous blur reads the committed closure) is standard React behaviour, so a real browser is expected to match, but it was not run in a browser.
- Suggested fix: direction only: on Escape, mark the edit abandoned in a ref that `commit` checks (or compare against a ref holding the live draft rather than the closure value), and add a test that focuses the input before pressing Escape and Enter.
- Live step implied: none beyond the ordinary console deploy on merge (`CLAUDE.md` §13).

### F-WAV-01-002 Enter commits twice when the typed text is not in canonical form

- Severity: low
- Aspect: idempotency, truth of comments, tests
- Where: `src/components/admin/view/NumericCommitField.tsx:35-42` (comment), `:66-68`, `:87`; test `NumericCommitField.test.tsx:39-44`
- Effective: yes
- Fixed since the pinned commit: no (byte-identical)
- What is wrong: after a successful commit, `settled.current` is set to the canonical display (`String(30.5)` is `30.5`) while the stale `draft` in the blur handler is the typed text (`30.50`). Enter calls `commit()` and then `blur()`; the blur handler compares `30.50` with `30.5`, finds them different, and commits again. The parent's `value` has not changed yet, so `result.value !== current` and `onCommit` runs a second time. The comment says comparing against the resolved draft "makes commit idempotent", and that "a double write of a delivery fee is exactly what this component exists to prevent".
- Evidence: `:66` `settled.current = numericFieldDisplay(result.value);`; `:87` `if (e.key === 'Enter') { e.preventDefault(); commit(); (e.target as HTMLInputElement).blur(); }`. Scratch probe, focused input, `30.50` then Enter: `ENTER-noncanon calls [[30.5],[30.5]]`; with `30`: `ENTER-canon calls [[30]]`. The repository's Enter test (`:39-44`) uses canonical `30`, never focuses the input, and asserts `toHaveBeenCalledWith`, not a call count.
- How to reproduce or confirm: the probe above (focus, change to `30.50`, keyDown Enter, count calls).
- Impact: two identical writes of the same value (`025`, `2.50`, `1e1` and similar spellings). The value stored is correct; the cost is a duplicate update and refresh, and the guarantee stated in the comment is not true.
- Confidence: confirmed in jsdom.
- Suggested fix: direction only: compare by parsed value rather than display string, or guard the blur that Enter itself triggers.
- Live step implied: none.

### F-WAV-01-003 A server change that lands while the field is focused is never shown

- Severity: low
- Aspect: correctness, concurrency
- Where: `src/components/admin/view/NumericCommitField.tsx:46-52`, `:55`, `:85`
- Effective: yes
- Fixed since the pinned commit: no (byte-identical)
- What is wrong: the resync effect skips while focused (deliberately, to protect typing), but nothing resyncs on blur. If the stored value changes while the operator has the field focused without editing, blur takes the `draft === settled.current` early return and the field keeps showing the old value until the stored value changes again.
- Evidence: `:47` `if (!focused.current) {`; `:55` `if (draft === settled.current) return; // nothing new to resolve`. Scratch probe: render `value={25}`, focus, rerender `value={30}`, blur. Output: `STALE shown 25 stored 30 calls []`.
- How to reproduce or confirm: the probe above.
- Impact: with two administrators, or a realtime refresh, one of them reads a delivery fee or VAT rate that is no longer stored. A later edit still writes what they type, so the stored value is not damaged by this alone.
- Confidence: confirmed in jsdom.
- Suggested fix: direction only: on blur with no edit, resync the draft from the current `value`.
- Live step implied: none.

### F-WAV-01-004 Below `lg` the critical operations-health badge is hidden behind the drawer

- Severity: low
- Aspect: failure visibility, truth of comments, tests
- Where: `src/components/admin/view/AdminSidebar.tsx:405-439` (compact trigger), compared with `:221-229` and `:434-438`; test `src/components/admin/view/AdminSidebar.test.tsx:24-41`
- Effective: yes
- Fixed since the pinned commit: no (both files byte-identical)
- What is wrong: the compact trigger shown on phones and tablets carries the Live Orders count (`:434-438`) but not the health badge. A critical or warning operations state is therefore invisible until the drawer is opened, though the component's own rule is that "collapsing a group must never hide the fact that something inside it needs attention" (`:225-226`) and the shell passes `healthAlert` precisely so an operator on another tab learns of trouble (`AdminDashboard.tsx:136-139`, comment on the probe payload). The test `setup` has no `healthAlert` parameter, so neither the health badge, `healthBadgeCopy` severity selection, nor this gap is exercised by any test.
- Evidence: `:434` `{liveOrderCount > 0 ? (` ... `<CountBadge count={liveOrderCount} srLabel={copy.live(liveOrderCount)} onEmber={false} />` and no `healthAlert` reference between `:405` and `:439`; `grep -n healthAlert AdminSidebar.test.tsx` returns nothing, while the same grep on `AdminSidebar.tsx` returns 14 lines (known positive).
- How to reproduce or confirm: render `<AdminSidebar ... healthAlert={{ state: 'failing', severity: 'critical', count: 2 }} />`; only the hidden-below-`lg` column contains the danger badge; the trigger row (`.lg:hidden`) does not.
- Impact: an operator running the console on a tablet at a branch is not told that the platform is failing unless they open the menu. Watching a critical state is the badge's purpose.
- Confidence: confirmed by reading; the render was not executed for this case.
- Suggested fix: direction only: render the health badge on the compact trigger as the live count is, and add tests for both severities.
- Live step implied: none.

### F-WAV-01-005 Arabic count and age strings ignore grammatical number

- Severity: low
- Aspect: bilingual, accessibility
- Where: `src/components/admin/view/AdminSidebar.tsx:54-56`; `src/components/admin/view/adminTime.ts:33-36`
- Effective: yes
- Fixed since the pinned commit: no (byte-identical)
- What is wrong: the English strings choose singular or plural (`:48-50`); the Arabic ones use one plural form for every count, so a screen reader announces "1 طلبات مباشرة" and "1 تنبيهات تشغيلية حرجة". `relativeAge` renders `قبل ${n} يوم` for every number of days. Arabic has distinct forms for 1, 2, 3-10 and 11 and above.
- Evidence: `:54` `live: (n: number) => \`${n} طلبات مباشرة\``; `:55` `health: (n: number) => \`${n} تنبيهات تشغيلية حرجة\``; `adminTime.ts:36` `` `قبل ${Math.floor(seconds / 86400)} يوم` ``. The test at `AdminSidebar.test.tsx:258-261` checks only `4`.
- How to reproduce or confirm: render the sidebar with `lang="ar"` and `liveOrderCount={1}` and read the sr-only text.
- Impact: grammatically wrong Arabic in screen-reader labels and timestamps on the staff console. No behavioural effect.
- Confidence: likely; the strings are as quoted, and the correct forms need a native speaker's read, which no document records for these strings.
- Suggested fix: direction only: use `Intl.PluralRules('ar')` or explicit forms, and have a native speaker review.
- Live step implied: none.

### F-WAV-01-006 An accountant opening `#coupons` gets a blank console

- Severity: low
- Aspect: authorization (UI), correctness
- Where: `src/components/admin/view/adminNav.ts:245-249` (`parseTabFromHash`); shell `src/components/AdminDashboard.tsx:66-68`, `:83-93`, `:196-206`, `:343` (pinned; `:344` current)
- Effective: yes
- Fixed since the pinned commit: no (`adminNav.ts` byte-identical; the current shell reset effect at `:196-206` still covers only health, alerts and integrity)
- What is wrong: `parseTabFromHash` accepts every tab in `ADMIN_NAV`, including `coupons`, which the shell hides from an accountant (`visibility.coupons: !isAccountant`, `:300`). The shell seeds the active tab from the hash and follows `hashchange`; its reset effect returns a gated tab to Stats only for the three capability gates, not for `coupons`. The panel render is guarded (`activeTab === 'coupons' && !isAccountant`), so an accountant with `#coupons` (a bookmark from an admin, a shared link) sees an empty viewport and a sidebar with no current item; the compact trigger reads "Menu".
- Evidence: `adminNav.ts:248` `return KNOWN_TABS.has(raw) ? (raw as AdminTab) : null;`; `AdminDashboard.tsx:197-205` three `if (activeTab === 'health' | 'alerts' | 'integrity' ...) setActiveTab('stats')` blocks and none for coupons. Server side the data stays closed: `coupons_admin_all` is the only policy and requires `is_admin()` (as stated at `adminNav.ts:79-86`); this finding is about the blank screen, not exposure.
- How to reproduce or confirm: sign in as an accountant on a local build and open `/#coupons`.
- Impact: a confusing blank screen for one role. No data is shown or written.
- Confidence: confirmed by reading both files; not executed.
- Suggested fix: direction only: have the shell treat a tab that `visibleNav` excludes as unknown, for every gate including role gates.
- Live step implied: none. The shell file belongs to WCO-01, which should cross-check.

### F-WAV-01-007 Alert timeline shows "No events." when the fetch failed

- Severity: low
- Aspect: failure visibility
- Where: `src/components/admin/view/alerts/AlertRow.tsx:8-11`, `:38-39`, `:90-93`
- Effective: yes
- Fixed since the pinned commit: no (byte-identical)
- What is wrong: the component cannot tell an empty timeline from a failed fetch, because the panel caches `[]` for both, and renders both as "No events." / «لا توجد أحداث.». The header records this as deliberate (to avoid an endless spinner), but the chosen rendering is an all-clear for a failure.
- Evidence: `:8-11` "`[]` means fetched-and-empty OR fetch-failed. The panel deliberately caches `[]` on failure so a broken timeline renders "No events""; `:90-93` `events.length === 0 ? ( ... {isAr ? 'لا توجد أحداث.' : 'No events.'}`.
- How to reproduce or confirm: make the panel's events fetch reject and expand a row.
- Impact: during an incident, an operator reading an alert whose timeline did not load is told it has no events, and may conclude it never notified anyone.
- Confidence: confirmed by reading; the panel side (OperationsAlertsPanel) belongs to another package.
- Suggested fix: direction only: pass a distinct failed state and render a "could not load" line.
- Live step implied: none.

### F-WAV-01-008 Accessibility defects across the package

- Severity: low
- Aspect: accessibility
- Where: `src/components/admin/view/alerts/AlertRow.tsx:46-77`; `src/components/admin/view/NewOrderAlertBar.tsx:33-34`, `:47`, `:55`; `src/components/admin/view/AdminSidebar.tsx:465`; `src/components/admin/view/AdminHeader.tsx:70-72`; `src/components/admin/view/PushBell.tsx:78-85`
- Effective: yes
- Fixed since the pinned commit: no (the two changed files changed only colour classes)
- What is wrong: (a) `AlertRow` puts a `<div>` and a `<p>` (`Text as="p"`) inside a `<button>`; a button allows only phrasing content, so this markup is invalid. (b) `NewOrderAlertBar` sets `role="status"` (an implicit polite live region) together with `aria-live="assertive"`, which conflict. (c) Replay and dismiss are `min-h-8` (32 px) and the drawer's close button is `size-9` (36 px), below the 44 px used everywhere else in these files (`min-h-11`, `size-11`). (d) The sound toggle combines `aria-pressed={soundMuted}` with a label that itself flips between two state sentences (`'POS audio mute is active'` / `'Realtime POS sound is enabled'`, `adminLocales.ts:14-15`), so the state is announced twice in different words. (e) `PushBell`'s static chip is a plain `<span>` with `aria-label` and `aria-disabled`; a name on an element with no role is not reliably exposed by screen readers, so the remedy may be silent (see also F-WAV-01-011).
- Evidence: the lines cited; for (c) `NewOrderAlertBar.tsx:47` `className="ds-motion min-h-8 ...` and `AdminSidebar.tsx:465` `'ds-motion flex size-9 items-center justify-center ...'`.
- How to reproduce or confirm: run an HTML validator or axe over a rendered console with an alert expanded and a new-order bar shown.
- Impact: screen-reader and touch users of the staff console, at a kitchen screen or tablet.
- Confidence: confirmed by reading; no automated accessibility run was made.
- Suggested fix: direction only: spans inside the row button; drop one of the two live-region signals; 44 px targets; a constant label for the toggle; give the chip `role="img"` or visible text.
- Live step implied: none.

### F-WAV-01-009 Test names and guards that claim more than they check

- Severity: info
- Aspect: tests
- Where: `src/components/admin/view/AdminSidebar.test.tsx:173-180`, `:233-242`; `src/components/admin/view/adminTime.test.ts:59-95`; `src/components/admin/view/adminNav.test.ts:171-176`
- Effective: yes
- Fixed since the pinned commit: no (all byte-identical)
- What is wrong: (a) "will not collapse the group you are standing in back shut" asserts that it DOES collapse (`expect(...).toBe('false')`); the name says the opposite. (b) "points every aria-controls at exactly one element" skips every collapsed header (`if (el.getAttribute('aria-expanded') !== 'true') continue;`), and those headers point `aria-controls` at an id that is not rendered (`AdminSidebar.tsx:280-281` renders the panel only when expanded). (c) The "no console screen formats a time in the device locale" guard scans only `src/components/admin/` and `src/components/ops/`; console shell files in `src/components/` (for example `AdminDashboard.tsx`) are outside it. A grep of the same pattern over `src/components/*.tsx` finds nothing today (the pattern was first tested on the known positive `src/utils/calculations.ts:83`), so the gap is inert. (d) `adminNav.test.ts:171-176` says "The shell resets the active tab to Overview" and then tests `settings`.
- Evidence: as quoted.
- How to reproduce or confirm: read the cited lines.
- Impact: none today; misleading names weaken the suites as documentation.
- Confidence: confirmed.
- Suggested fix: direction only: rename (a) and (d); in (b) also assert collapsed headers either omit `aria-controls` or point at a rendered element; widen the roots in (c).
- Live step implied: none.

### F-WAV-01-010 `LiveMode` is widened to `string`

- Severity: info
- Aspect: correctness (types)
- Where: `src/components/admin/view/LiveModeBadge.tsx:22`, `:34-39`
- Effective: yes
- Fixed since the pinned commit: no (byte-identical)
- What is wrong: `export type LiveMode = 'realtime' | 'polling' | 'off' | string;` reduces to `string`, so the compiler accepts any mode, and any value other than `'off'` and `'realtime'` renders the amber "Auto-refreshing" pill. The only producer is typed strictly (`src/context/AppContext.tsx:223`, `:377`), so no wrong value reaches it today. Separately, `'off'` renders nothing, so a staff session whose live subscription and poll are both down looks the same as one where the badge does not apply.
- Evidence: as quoted.
- How to reproduce or confirm: pass `mode="error"`; it renders "Auto-refreshing".
- Impact: none today.
- Confidence: confirmed.
- Suggested fix: direction only: drop `| string`.
- Live step implied: none.

### F-WAV-01-011 The push bell's remedy sentence is invisible on the iPhone it targets

- Severity: low
- Aspect: failure visibility, accessibility, truth of comments
- Where: `src/components/admin/view/PushBell.tsx:4-10`, `:74-88`, `:35-36`; shell `src/components/AdminDashboard.tsx:245-265` (pinned; `:246-262` current)
- Effective: yes
- Fixed since the pinned commit: no (only `:105` changed, a colour class)
- What is wrong: the header promises that non-actionable states render "a static, non-interactive chip carrying the sentence that says what to actually do", and names "someone on an iPhone in Safari" as the case. The sentence is carried only in `title` and `aria-label`. A `title` tooltip never shows on a touch screen, so on the iPhone the admin sees a grey crossed-out bell and no text. The same applies to failures: any `error` is reduced to the `failed` label, again only in `title`, and the shell renders no other text for `adminPush.error`.
- Evidence: `:78-85` `<span className=... title={label} aria-label={label} aria-disabled="true" data-testid="push-bell-static" data-state={state}>` with only a `BellOff` icon inside; `adminLocales.ts:58-59` holds the remedy text (`'Add this console to your Home Screen to receive alerts'`); `grep -n "adminPush.error" AdminDashboard.tsx` returns only the prop pass at `:250`.
- How to reproduce or confirm: open the console as an admin in iOS Safari (not installed to the Home Screen) and tap the bell.
- Impact: an administrator who wants branch-closure alerts on their phone is not told how to get them, which the component exists to say.
- Confidence: likely; the markup is as quoted and touch browsers do not show `title`, but no device was used.
- Suggested fix: direction only: show the sentence as visible text (popover or caption) for the non-actionable and failed states.
- Live step implied: none.
