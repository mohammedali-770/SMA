# Schema state: DBM-25

Every object the four files create, alter, drop or grant on. "Effective" was
decided by grepping all of `supabase/migrations/*.sql` for later definitions
(`grep -ln "function public.<name>(" supabase/migrations/*.sql`; the same
command finds the known positives 20260723090000 and 20260915120000 for
`operations_digest_build`), then checked on a clone of `sma_chain_template`
(`pg_proc`, `pg_constraint`, `pg_policies`, `pg_class.relacl`).

Money path: none of the four files defines or calls `place_order`,
`compute_order_snapshot`, `insert_order_from_snapshot`, `validate_coupon` or any
loyalty, comp or refund function, so the §5.2 worked orders do not apply.

| Kind | Name | File:line | Effective here? |
| --- | --- | --- | --- |
| function (plpgsql) | `public.operations_alerts_apply_rollup_correlation(jsonb, jsonb)`, immutable, invoker, search_path pinned | 20260914120000:104 | Yes, only definition. prosrc md5 `470bbab286a6`, 2 975 chars (matches MIGRATIONS.md row 88). |
| comment | on the function above | 20260914120000:192 | Yes. |
| revoke / grant | ALL from public, anon, authenticated; EXECUTE to service_role | 20260914120000:195-198 | Yes. Measured ACL: service_role and owner only. |
| function (plpgsql) | `public.operations_alerts_derive(jsonb, jsonb)`, stable, invoker, search_path pinned | 20260914120000:207 | Yes, last of six definitions (20260723090000, 20260723140000, 20260807170000, 20260810113500, 20260820160000, this). prosrc md5 `93d31e14c707`, 2 993 chars (row 88). Calls `operations_alerts_derive_pre_stranded`, whose effective body is 20260925120000. |
| comment / revoke / grant | on `operations_alerts_derive`; service_role only | 20260914120000:292-298 | Yes. Measured. |
| do block | self-verification | 20260914120000:301 | Ran at apply. |
| function (plpgsql) | `public.operations_digest_build(text, timestamptz, timestamptz, date, text, boolean)`, SECURITY DEFINER, stable, search_path pinned | 20260915120000:40 | Yes, last of two (20260723090000). prosrc md5 `96bd50d399c8`, 11 689 chars (row 89). ACL kept from the earlier definition: service_role only. Reads `operations_alert_settings`, `operations_alert_events`, `operations_alert_state`, `operations_health_snapshot_internal()`. |
| do block | self-verification | 20260915120000:319 | Ran at apply. |
| table | `public.branch_delivery_requests` | 20260916120000:41 | Yes. `requested_by` / `resolved_by` FKs changed to on delete set null and `requested_by` made nullable by 20261002120000:39-50 (measured `attnotnull f`); FK indexes added by 20261017120000:207-208. `branch_id` on delete cascade (measured `c`). |
| constraints | `bdr_resolution_coherent`, `bdr_applied_only_when_accepted`, column CHECKs | 20260916120000:46-65 | Yes. |
| comment | on the table | 20260916120000:68 | Yes. |
| unique index | `bdr_one_open_per_branch (branch_id) where status = 'pending'` | 20260916120000:71 | Yes. |
| index | `bdr_branch_recent_idx`, `bdr_pending_idx` | 20260916120000:75, 78 | Yes. |
| RLS / grants | RLS on; revoke all from public, anon, authenticated; grant SELECT to authenticated | 20260916120000:85-87 | Yes. Measured ACL `authenticated=r`, service_role full. |
| policy | `bdr_select_ops` SELECT to authenticated: `is_staff() or is_call_center() or is_branch_operator(branch_id)` | 20260916120000:89-96 | Yes. `is_staff` is admin or accountant with AAL2 (20260810143000:99-100); measured: an accountant reads every branch's requests. |
| constraint | `ops_change_events_kind_check` (`availability`, `delivery`, `area`, `delivery_request`) | 20260916120000:108-112 | Yes; no later file touches it (`grep -ln ops_change_events_kind_check` finds only this file). |
| function (plpgsql) | `public.request_branch_delivery_pause(uuid, integer, text, text)`, SECURITY DEFINER | 20260916120000:117 | Yes, only definition. md5 `20300cd722b3`, 2 902 chars (row 90). Writes `branch_delivery_requests`, calls `emit_ops_change_event`. |
| function (plpgsql) | `public.cancel_branch_delivery_request(uuid)`, SECURITY DEFINER | 20260916120000:204 | Yes. md5 `7694b0a5b1fd`, 992 chars. |
| function (plpgsql) | `public.resolve_branch_delivery_request(uuid, boolean, integer, text)`, SECURITY DEFINER | 20260916120000:251 | Yes. md5 `177c42fbabe7`, 3 359 chars. Calls `set_branch_delivery_pause` (only definition 20260820120500). F-DBM-25-001. |
| revoke / grant | ALL from public, anon; EXECUTE to authenticated, for all three | 20260916120000:351-357 | Yes. Measured ACL: authenticated, service_role, owner. |
| comments | on request and resolve | 20260916120000:359-362 | Yes. |
| do block | self-verification | 20260916120000:370 | Ran at apply. F-DBM-25-003. |
| table | `public.branch_reference_entries` | 20260917120000:47 | Yes. `created_by` FK changed to on delete set null by 20261002120000:52-55; index added 20261017120000:209. `branch_id` cascade. |
| constraint | `bre_value_shape` | 20260917120000:63 | Yes. |
| index | `bre_branch_order_idx` | 20260917120000:73 | Yes. |
| table | `public.branch_reference_reveals` | 20260917120000:79 | Yes. `entry_id` and `branch_id` on delete cascade (measured), F-DBM-25-002; `revealed_by` set null by 20261002120000:57-60. |
| index | `brr_entry_idx`, `brr_branch_idx` | 20260917120000:90-91 | Yes. |
| RLS / grants / policy | entries: RLS on, SELECT to authenticated, policy `bre_select_ops` (same predicate as bdr) | 20260917120000:96-107 | Yes. Measured. |
| RLS / grants / policy | reveals: RLS on, SELECT to authenticated, policy `brr_select_admin` (`is_admin()`) | 20260917120000:111-121 | Yes. |
| function (plpgsql) | `public.branch_reference_reveal(uuid)`, SECURITY DEFINER, volatile | 20260917120000:128 | Yes. md5 `8c239cbc6e90`, 1 825 chars (row 91). Reads `vault.decrypted_secrets`, writes `branch_reference_reveals`. |
| function (plpgsql) | `public.admin_upsert_branch_reference(uuid, text, text, text, text, uuid, integer)`, SECURITY DEFINER | 20260917120000:182 | Yes. md5 `cc08a866a8a8`, 3 495 chars. Calls `vault.create_secret`, `vault.update_secret`. F-DBM-25-005. |
| function (plpgsql) | `public.admin_delete_branch_reference(uuid)`, SECURITY DEFINER | 20260917120000:278 | Yes. md5 `1ffebeb44fce`, 882 chars. Deletes from `vault.secrets`; Production privilege for that is unknown. |
| revoke / grant | ALL from public, anon; EXECUTE to authenticated, for all three | 20260917120000:313-319 | Yes. Measured. |
| comment | on `branch_reference_reveal` | 20260917120000:321 | Yes. |
| do block | self-verification | 20260917120000:327 | Ran at apply. F-DBM-25-003. |

No cron job, no Vault secret created at apply, no `net.http_*` call, no
trigger in any of the four files. No `\u` escapes (`grep -c '\\u'` on each file
returns 0).
