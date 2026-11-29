# Cross-references from WAV-05 (console admin views)

## For WAD-01 (`src/components/admin/BranchEditModal.tsx`)

`:193-195` render three `ToggleChip`s without `onLabel`/`offLabel`, so the
Arabic console shows English state words (F-WAV-05-004). Unchanged in
`auditcur3`.

## For the package holding `src/components/admin/StatsPanel.tsx`

- `:18` names `buildBranchSalesRows` as the function that sums per-branch
  sales; the file calls `buildBranchSalesRowsFromTotals` (`:95`) and the
  former has no production caller (F-WAV-05-007).
- `:98` `stats?.branches ?? []` makes every branch read "no sales" while the
  aggregate loads or after it fails (F-WAV-05-006).
- `:86-87` count operational branches on `isActive` alone; see F-WAV-05-002 for
  the two channel flags this ignores.

## For the package holding `src/components/admin/view/branches/WorkingHoursEditor.tsx`

`:84-86` pass `label={label('Open', 'مفتوح')}` and `onLabel={label('OPEN',
'مفتوح')}`, so an open day reads «مفتوح مفتوح» in Arabic. Not verified by
rendering; read only.

## For WOP-01 / WOP-02 (`BranchConsole.tsx`, `CallCentreConsole.tsx`)

`BranchConsole.tsx:528-541` and `CallCentreConsole.tsx:427` close one dialog
and open another in the same handler; with `ModalShell` as it is, focus falls
to `body` when the second closes (F-WAV-05-003, scratch-tested).

## For DBM (`20260806130000_admin_ranged_orders_and_stats.sql`)

`admin_order_stats` per-branch `sales` (`:196-204`) sums every status, while
`delivered_revenue` (`:191`) filters to delivered. The console labels the
first "Sales" (F-WAV-05-001).
