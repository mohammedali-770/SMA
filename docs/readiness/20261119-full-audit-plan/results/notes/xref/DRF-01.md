# Cross-references from DRF-01

For X01, X02, X10, X11, X12, X17 and the DBM and EF reviewers.

- **Online orders skip the modifier contract (X02, X10, X11).**
  `assert_order_item_modifier_contract` returns at once unless
  `payment_method = 'cash'` (`20260810132000_order_modifier_contract.sql:53`).
  `compute_order_snapshot` (last defined in `20260924120000_place_order_variant_availability.sql:857-872`)
  checks only that each modifier is active and linked to the product. Executed:
  the same modifier id three times in a `max_select = 1` group is accepted and
  priced three times. Seven migrations added after the pinned commit
  (`20261019120000` to `20261124130000`) do not touch either function. See
  F-DRF-01-001.
- **The modifier-contract suite survives its main mutant (X12).** With both
  `validate_new_order_item_modifiers_*` constraint triggers dropped, the suite
  `supabase/tests/order_modifier_contract_test.sql` exits 0, because its
  trigger-metadata check counts only bad rows among triggers that exist. See
  F-DRF-01-002.
- **`ReportsPanel.csvCell` and `branchImport.FORMULA_LEAD` are two copies of one
  rule (X10, X20).** Both use `/^[=+\-@]/`, neither covers a leading tab or
  carriage return, and `ReportsPanel` has no test for it. See F-DRF-01-003.
- **Server lifecycle is not order-type aware (X04).** `admin_set_order_status`
  (`20260918120000_loyalty_earn_on_settlement.sql:642-650`) allows
  `ready -> out_for_delivery` for any order, so a pickup order can be moved to
  `out_for_delivery`, which is a customer push status. Not a finding of this
  package; noted for the state-machine audit.
- **Cancellation earn reversal is now mostly unreachable (X02).** Since
  `20260918120000` the cancel path reverses only `earn` rows, and `earn` is
  written at delivery, which is terminal. Reachable only for legacy rows.
- **`delivery_schema_unconfirmed` exclusions (X04, X16).** The stranded-order
  health function, `20261013120000` and `20261016120000` all exclude the retired
  reason. Four historical orders are said to carry it (live count: Phase 7).
- **Records that 0002 and OWNER_ACTIONS §44 should agree on (X17, X19).** The
  article cited for "withdrawal as easy as giving consent" differs
  (IR Art 12 versus IR Arts 28-29).
- **Pinned worktree mode bits.** `git status` in the pinned worktree shows 2,152
  tracked files as modified, but for the eight DRF-01 files the difference is the
  file mode only (644 versus 755); `git hash-object` on disk equals the ledger
  blob for every one. Content is not affected.
