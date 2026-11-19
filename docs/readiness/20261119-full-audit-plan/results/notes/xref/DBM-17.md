# Cross-references from DBM-17

- X02 / X03: item notes are bounded only by a trigger on `order_items`, so on
  the card path an over-long note is refused after capture
  (F-DBM-17-001). Any review of `compute_order_snapshot`,
  `begin_checkout_session` or `finalize_checkout_session` should check every
  insert-time constraint on `orders`, `order_items` and
  `order_item_modifiers` against what the snapshot path validates before
  payment; the order note is guarded (`trg_checkout_sessions_note_length`),
  the item note is not.
- EFL (lazywait-sync): `supabase/functions/_shared/lazywait.ts:441` now sends
  `order_items.note` to the POS as the item's `details`; the comment at
  `20260821170000:755-771` says it does not. Item notes carry control and bidi
  characters unfiltered (F-DBM-17-011).
- DBM-19 (`20260826080000`): the effective `import_lazywait_catalog` repeats
  F-DBM-17-002 to F-DBM-17-005; each was reproduced on it.
- EFP: the only callers of `begin_payment_attempt` and `begin_session_attempt`
  pass `p_provider: 'moyasar'` and a resolved mode
  (`supabase/functions/payment-initiate/index.ts:443-444`, `:523-524`).
- DBT: `supabase/tests/order_item_notes_test.sql` asserts textual presence of
  the note in three bodies and the trigger on direct writes; it has no case on
  the session path.
