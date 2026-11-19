# Schema state: DBM-16

Every object `20260820160000_branch_availability_health_card.sql` creates,
alters or grants on. Effective was decided by grepping all of
`supabase/migrations/` for `function public.<name>(`; this file's own
definition was found first, as the known positive. ACLs and `prosrc` were read
on `audit_dbm_16_2`, a clone of `sma_chain_template` with this file applied on
top. The clone was dropped afterwards. The file creates no table, column,
policy, trigger, index or cron job.

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function | `public.operations_health_snapshot_internal()`, plpgsql, `stable`, SECURITY DEFINER, `search_path=public`; adds the `branch_availability` card | 111 | no; later definitions in `20260925120000`, `20261003120000`, `20261013120000`, `20261016120000` (effective) |
| revoke | all on the snapshot from public, anon, authenticated | 1183 | yes (re-issued identically by later files); clone ACL service_role and owner only |
| grant | execute on the snapshot to service_role | 1185 | yes |
| comment | on the snapshot | 1188 | no (later files re-emit it) |
| function | `public.operations_alerts_derive_pre_stranded(jsonb,jsonb)`, plpgsql, `stable`, invoker, `search_path=public`; adds the `branch_availability` arm | 1199 | no; effective in `20260925120000` |
| revoke | all on derive_pre_stranded from public, anon, authenticated | 1559 | yes |
| grant | execute on derive_pre_stranded to service_role | 1561 | yes |
| comment | on derive_pre_stranded | 1564 | superseded by `20260925120000` if it re-comments; not material |
| comment | on `public.operations_alerts_derive(jsonb,jsonb)` (body untouched) | 1569 | the wrapper is redefined in `20260914120000`; its comment there governs |
| function | `public.operations_alerts_render_event(text,text,text,text,text)`, plpgsql, `immutable`, invoker, `search_path=public`; adds two labels | 1577 | no; effective in `20261003120000` |
| revoke | all on render_event from public, anon, authenticated | 1653 | yes |
| grant | execute on render_event to service_role | 1655 | yes |

Reads (not writes) by the new snapshot block: `branch_product_availability`,
`branch_modifier_availability`, `branches`, `branch_delivery_areas`,
`branch_availability_runs` (lines 822-894). All column names resolve: the
snapshot was called on the clone and the card returned `idle` with no
`safe_error_code`.

Pre-images, by diff: snapshot from `20260820150000_sweeper_operations_health.sql`
(135 lines inserted, 0 removed); derive from the `operations_alerts_derive`
body in `20260807170000_order_flow_alert_condition.sql`, renamed in place by
`20260810113500` (40 lines inserted, signature renamed); render from
`20260807170000` (2 lines inserted).

Fingerprints after applying this file on the clone: `md5(prosrc)` snapshot
`3f2f145ca128` (46,688 chars), derive `19177f263090` (18,002 chars), render
`605c1ada5816` (2,624 chars). The first two match `docs/MIGRATIONS.md:6266-6267`.
File md5 without trailing newline `655d75ca9189`, matching
`docs/MIGRATIONS.md:4265`.

## Money path

No money-path function (`place_order`, `compute_order_snapshot`,
`insert_order_from_snapshot`, `place_customer_order`, `validate_coupon`,
loyalty, comp, refunds) is defined or altered in this file, so the three
worked orders of PLAN.md §5.2 do not apply. The payment card block
(lines 480-565) only counts `payment_records` and `order_integrity_incidents`
and is unchanged from its pre-image.
