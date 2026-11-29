# WOP-05 cross-references

- **Shell language (App.tsx, AppHeader and loaders; the shell package).** At the
  pinned commit, `useOpsLang` (`src/components/ops/useOpsLang.ts:60-83`) keeps
  each instance's language in local state, and nothing tells other instances
  about a toggle. The shell around `OpsConsole` (`src/App.tsx:162-182`:
  `AppHeader`, `WriteErrorBanner`, `FullScreenLoader label="Loading branch
  data…"`, `DataErrorPanel`) therefore cannot follow the console's Arabic
  default or a toggle made inside it. The current tree fixes this with
  `OPS_LANG_EVENT` and `useOpsLangFollower`
  (`auditcur3/src/components/ops/useOpsLang.ts:37-45,92-135`, wired at
  `auditcur3/src/App.tsx:42`). Whichever package owns `src/App.tsx` should
  record the pinned-tree defect.
- **`src/lib/documentLang.ts:15-17` (its own package).** The comment says
  "Three callers, one per language source" and then names two, `useOpsLang`
  and `AdminDashboard`. Check the count against the callers.
- **`src/context/AppContext.tsx:744` (its own package).** The admin order feed
  also subscribes with `event: '*'`. F-WOP-05-002 applies to it if
  `order_change_events` prunes by DELETE the same way
  (the 2026-07-24 order-change-events migration, lines 389-394, as cited at `…_ops_change_events.sql:49`).
- **`ops_change_events` RLS (2026-08-20 `…_ops_change_events.sql:29-42`).**
  The console feed depends on `oce_select_ops` admitting `is_staff()`,
  `is_call_center()` and `is_branch_operator(branch_id)`. With `branch_id` null,
  a branch operator receives nothing. Whichever DB package owns that file should
  check which emitters write a null `branch_id` (an `area` kind, for example):
  such events never reach the branch console in real time and appear only
  through the 60 s backstop.
