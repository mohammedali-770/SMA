# WCO-06 cross-references

- **Package owning `src/utils/calculations.ts` (`parseCSVMenu`, pinned `:332-470`)**: the only caller of `readCsv`. It refuses the text only on `unclosedQuoteRow !== null` (`:356`) and does not check for a line break inside any cell, so a quoted field that a later record closes yields one merged record with the second row's price (F-WCO-06-001, executed). The fix direction touches both files.
- **WAD-05 (`src/components/admin/MenuManagementPanel.tsx:690-736`)**: the import preview shows only English name, price and calories plus a count; it is the only place a merged row could be noticed before Commit.
- **Packages owning `src/lib/map.ts` and `src/lib/observability/index.ts`**: they read nine `VITE_*` names that `src/vite-env.d.ts` does not declare, so they are typed `any` and cast at the call site (F-WCO-06-002).
