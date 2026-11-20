# MCA-03 state machines

## Category chip focus (`apps/mobile/src/features/menu/categoryFocus.ts`)

State: `{ activeCatId: string | null, awaitingSettle: boolean }`, initial
`{ null, false }`.

| Event | awaitingSettle false | awaitingSettle true |
| --- | --- | --- |
| `tap(c)` | `{ c, true }` | `{ c, true }` |
| `spy(c)` | `{ c, false }` (same object if unchanged) | unchanged |
| `rescroll` | `{ id, true }` if `id` not null, else unchanged | unchanged |
| `drag` | unchanged | `{ id, false }` |
| `settled` | unchanged | `{ id, false }` |

Dispatch sites (`HomeMenuScreen.tsx`): `spy` from `onViewableItemsChanged`
(`:130-134`); `tap` from `scrollToCategory` (`:187-201`), which also starts a
700 ms settle timer; `rescroll` from `onScrollToIndexFailed` (`:203-238`),
whose re-issued scroll restarts that timer; `drag` from `dragBegan`
(`:178-186`); `settled` from `settleNow` (`:166-172`), suppressed while a
re-issue is pending. Every transition is covered by `categoryFocus.test.ts`
except `rescroll` while already held (returns the same values in a new
object; harmless).
