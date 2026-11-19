# Cross-references: DBM-25

- `public.operations_alerts_derive` (effective here, 20260914120000:207) calls
  `operations_alerts_derive_pre_stranded`, whose effective body is
  20260925120000. Later packages: any new rollup subsystem added to
  `operations_health_overall_state` must also be added to the hard-coded list at
  20260914120000:150-151, or a muted new driver could be hidden behind an
  explained one. As of the pinned tree the effective `overall_state` still takes
  the same five inputs (20261016120000 body: `operations_health_overall_state(v_lazywait_state, v_integrity_state, v_ad_state, v_database_jobs_state, v_of_state)`).
- `public.operations_digest_build` (effective here) is called by
  `operations_digest_generate`; 20260903120000 makes that generator insert an
  `email` outbox row per language when external dispatch is on, which is why the
  new footer "External delivery is enabled (email)" is accurate.
- `resolve_branch_delivery_request` calls `set_branch_delivery_pause`
  (20260820120500, only definition) and so inherits its unconditional overwrite
  of `delivery_closed_until` (F-DBM-25-001). X-audits of the branch console
  should check whether the call-centre view shows the current delivery state
  next to a pending request (not read here).
- The three delivery-request RPCs and three reference RPCs are called only from
  `src/lib/opsApi.ts` (grep over `*.ts`/`*.tsx` excluding node_modules); the
  tables are read there at lines 492, 540 and 602.
- `branch_reference_reveal` reads `vault.decrypted_secrets`, and
  `admin_delete_branch_reference` deletes from `vault.secrets`. Locally these are
  the bootstrap stubs (`.github/sql-ci/bootstrap.sql:497-521`); X01 should confirm
  the Production function owner can delete from `vault.secrets`.
- FKs on all four staff-actor columns are later changed by
  20261002120000_staff_actor_fk_set_null.sql and indexed by
  20261017120000_advisor_fixes.sql; `branch_reference_reveals.entry_id` and
  `branch_id` stay `on delete cascade` (F-DBM-25-002).
