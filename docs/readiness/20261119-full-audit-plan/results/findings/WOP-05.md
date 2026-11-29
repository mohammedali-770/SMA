# WOP-05 findings: console branch operations (change feed and language hooks)

Package files (pinned commit `fe53628`): `src/components/ops/useOpsChangeFeed.ts`, `src/components/ops/useOpsLang.ts`, `src/components/ops/useOpsLang.test.ts`.

Current tree (`50a2241`, `auditcur3`): `useOpsChangeFeed.ts` is byte-identical (`diff -q` printed nothing). `useOpsLang.ts` and its test differ only by additions: an `OPS_LANG_EVENT` window event dispatched on a chosen toggle, and a read-only `useOpsLangFollower` for the console shell, with four new test cases. That addition fixes the shell-language gap noted in `notes/xref/WOP-05.md`; it changes nothing this package's findings rest on.

Nothing was executed. Both findings are client-side; the local database is not relevant to them. Vitest was not run because it writes a cache under `node_modules`, outside `results/`.

## Summary

| ID  | Severity | Title                                                                        | Effective today |
| --- | -------- | ---------------------------------------------------------------------------- | --------------- |
| 001 | low      | `useOpsChangeFeed` has no test of its own; every caller test mocks or ignores it | yes             |
| 002 | info     | The feed listens to `event: '*'`, so retention DELETEs bump every console    | yes             |

No critical or high finding.

### F-WOP-05-001 `useOpsChangeFeed` has no test of its own

- Severity: low
- Aspect: tests, failure
- Where: `src/components/ops/useOpsChangeFeed.ts:37-118` (`useOpsChangeFeed`); `src/components/ops/CallCentreConsole.test.tsx:35`; `src/components/ops/BranchConsole.test.tsx:334-341`
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/components/ops/useOpsChangeFeed.ts` is identical, and `auditcur3/src/components/ops/CallCentreConsole.test.tsx:35` still mocks it.
- What is wrong: the hook is the only thing that keeps the branch and call-centre boards current. The Refresh button was removed on the strength of it (`BranchConsole.tsx:206-215`). No test exercises any of its rules: the 6 s connect timeout falling back to the 12 s poll, `CHANNEL_ERROR`/`TIMED_OUT`/`CLOSED` switching to polling, `SUBSCRIBED` stopping the fast poll, the 3 s floor in `bump`, the hidden-tab skip, the catch-up on `visibilitychange`, or cleanup of the timers and the channel. Only the serialisation rule was extracted and tested (`opsRefreshQueue.ts:9-10`, `opsRefreshQueue.test.ts`).
- Evidence: `grep -rn "useOpsChangeFeed\|OPS_BUMP_FLOOR_MS\|ops-changes-" src e2e` over test files returns only `CallCentreConsole.test.tsx:35` `vi.mock('./useOpsChangeFeed', () => ({ useOpsChangeFeed: () => 'realtime' }));` and a comment at `BranchConsole.test.tsx:335`. The search finds a known positive (the mock), so it does find references. `BranchConsole.test.tsx` mocks only `AppContext` and `opsApi` (`:12`, `:39`). The real hook therefore mounts there, but the only related test asserts that no Refresh button exists (`:340` `expect(screen.queryByRole('button', { name: /^Refresh$/i })).toBeNull();`), which passes whether or not the feed works.
- How to reproduce or confirm: delete the `startFastPoll()` call at `useOpsChangeFeed.ts:99`, or change `FAST_POLL_MS`, and run the ops test files. No test fails.
- Impact: if a regression stops the fallback, a board whose realtime channel never connects updates only on the 60 s backstop. The call-centre board would still say "polling" or "realtime", and a branch closure or delivery pause made elsewhere would show up to a minute late. That is an operational delay, not lost data.
- Confidence: confirmed (the test files were searched, and the search was checked against a known positive)
- Suggested fix: a fake-timer test with a stub `supabase.channel` that captures the subscribe callback. Assert the mode transitions, the poll cadence, the floor, the hidden-tab skip and the cleanup.
- Live step implied: none

### F-WOP-05-002 The feed subscribes to every event type, so retention DELETEs bump every console

- Severity: info
- Aspect: correctness, data
- Where: `src/components/ops/useOpsChangeFeed.ts:85` (`.on('postgres_changes', { event: '*', ... table: 'ops_change_events' }, ...)`); the 2026-08-20 migration `supabase/migrations/…_ops_change_events.sql:63-65` (`public.emit_ops_change_event`, the prune)
- Effective: yes
- Fixed since the pinned commit: no. `auditcur3/src/components/ops/useOpsChangeFeed.ts:85` is the same line.
- What is wrong: rows are only ever inserted by `emit_ops_change_event`. On every 500th insert the same function deletes everything older than a day: `if v_id % 500 = 0 then delete from public.ops_change_events where created_at < now() - interval '1 day';`. Because the subscription is `event: '*'`, those deletes are delivered too. Supabase documents that RLS is not applied to DELETE events and that the old record carries only the primary key. So every console, whatever its branch, gets one bump per prune and refetches when nothing it shows has changed. The hook's own comment (`:25`) says an event means "something changed, go look".
- Evidence: `useOpsChangeFeed.ts:85` quoted above. The admin feed has the same shape (`src/context/AppContext.tsx:744`, `event: '*'` on `order_change_events`). The old record holds only `id`, a sequence value, so nothing beyond the fact of a prune leaks across branches.
- How to reproduce or confirm: not possible locally, because there is no realtime server. On a disposable Supabase project, subscribe as a branch operator, emit 500 events, and count deliveries with `eventType = 'DELETE'`. Unknown until then. The claim rests on Supabase's documentation of postgres_changes, not on an observation.
- Impact: at most one extra throttled refetch per console per prune. The 3 s floor and the refresh queue absorb a burst of DELETE events.
- Confidence: likely (based on documented Realtime behaviour; observing the DELETE delivery would settle it)
- Suggested fix: subscribe to `event: 'INSERT'` only, here and in the admin feed, if that cost is ever worth removing.
- Live step implied: none (a web merge, which deploys on merge per CLAUDE.md §13)
