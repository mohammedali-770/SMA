# Claims checked by WAV-05

| doc:line | claim | checked against | result | evidence |
| --- | --- | --- | --- | --- |
| ModalShell.tsx:28-29 | `[data-focus-guard]` is excluded from the focusable list | selector `:31-35`, grep of `src` | false | F-WAV-05-007 |
| ModalShell.tsx:57 | `dismissable` governs Escape and the scrim | `:141-150`, `:179-183`, `AdminModal.tsx` | false for the scrim (no scrim handler) | F-WAV-05-007 |
| ModalShell.tsx:87-101 | inert is removed before focus is restored | effect order `:105`, `:119`; `ModalShell.test.tsx:216` | true for a single dialog | suite green; chained case fails differently (F-WAV-05-003) |
| ToggleChip.tsx:6-7 | the label always carries the state in words | `:50-52`, callers | true, but in English by default | F-WAV-05-004 |
| ToggleChip.tsx:39-40 | the handler is guarded as well as the attribute | `:41` | true | `onClick={() => { if (!disabled) onToggle(); }}` |
| branchSales.ts:9-12 | per-branch sales span every status, unlike revenue | `admin_order_stats` `:191`, `:196-204` | true; the screen does not say so | F-WAV-05-001 |
| branchSales.ts:19-22 | sales are every order the console currently holds | `StatsPanel.tsx:67`, `admin_order_stats` | false (stale): all orders in the database | F-WAV-05-007 |
| branchSales.ts:29 | these are exactly the two booleans BranchCard toggles | `BranchCard.tsx:174-190`, `:194`, `:276` | false: it toggles four | F-WAV-05-002 |
| statsCopy.ts:16-18 | no closed-branch reason is invented | `statsCopy.ts:46,76` | false: "Closed for maintenance" for every inactive branch | F-WAV-05-002 |
| branchSales.ts:200 | maxSales is never zero | `:202` falls back to 1 | true | `branchSales.test.ts:249-253` |
| branchSales.ts:208-210 | the 2% floor cannot draw a bar for a zero-sales branch | `:213`, `selectBranchView` | true | `barPercent(0, 500)` is 0 |
| branchSales.test.ts:316-319 | the parity test catches the performance change moving a number | `:327-334` | false: it compares two client functions and never reads the SQL | F-WAV-05-007 |
| StatsPanel.tsx:53-57 | `admin_order_stats` definitions match the previous expressions | migration `:188-204` | true by reading; untested | F-WAV-05-007 |
