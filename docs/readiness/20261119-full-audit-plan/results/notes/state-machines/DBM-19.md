# State machines: DBM-19

- **Payment status at order creation (comp).** `place_order` now writes one of
  two values: `paid` with `paid_at = now()` for a comped customer, `pending`
  with `paid_at` null for everyone else (20260826100000:404, :411). A comped
  order therefore enters the payment state machine already settled, with no
  `payment_records` row and no provider. Downstream consequences checked:
  `set_lazywait_initial_sync` sends it to the POS (`lazywait_sync_state`
  `pending` measured on the clone); `order_refund_due`
  (20260724120000) requires `total > 0`, and the cancellation enrolment added
  by 20261018120000:211 requires `total > 0` and a `paid` `payment_records`
  row, so cancelling a comped order enrols no refund.
- **Snapshot path.** `insert_order_from_snapshot` takes `payment_status` from
  its service-role caller (20260826100000:811) and copies `is_comped` and
  `comp_discount_amount` from the snapshot (:823-824); it does not re-read
  `comp_members`.
- **Comp membership.** States: absent, active, inactive. Transitions only
  through `admin_set_comp_member` (admin, AAL2): absent/inactive → active,
  active → inactive; a no-op raises (20260826090000:179-185). Every transition
  writes one `comp_member_audit` row in the same transaction. The superseded
  3-argument version takes no lock, so two concurrent activations can both
  pass the `v_was` check (F-DBM-19-006); the effective 4-argument version
  (20260827100000) fails the second caller on `comp_members_profile_uidx`
  instead, measured on the clone (one audit row).
- **Catalog option state.** `modifiers.is_active` is set from the add-on's
  `active` flag on every import and set false when the add-on leaves the
  group (20260826080000:189, :208-213); links are created per item reference
  and removed when no item references the group (:218-225, :246-261). Group
  rows are never deactivated or deleted. Lazywait's group-level `active` and
  `show_online` and the add-on's `show_online` are never read (F-DBM-19-002).
