# Schema state: DBM-22

Every object the three files create, alter, drop or grant on. "Effective" says
whether this file holds the last definition, found by grepping all of
`supabase/migrations/*.sql` (for functions, `grep -ln "function public.<name>("`;
for tables, `alter table public.<name>` and the constraint names). Grants were
measured on a clone of `sma_chain_template` (`pg_proc.proacl`).

## 20260903120000_operations_alert_email_dispatch.sql

| Kind                  | Name                                                                                       | Line     | Effective here?                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------ | -------- | --------------------------------------------------------------------------------------------------------------------- |
| column                | `operations_alert_settings.dispatch_language` text not null default `'en'`                 | 98       | Yes. No later `alter table public.operations_alert_settings` in any migration.                                        |
| column                | `operations_alert_settings.dispatch_min_severity` text not null default `'critical'`       | 99       | Yes.                                                                                                                  |
| check constraint      | `operations_alert_settings_dispatch_language` (`en`,`ar`)                                  | 106-108  | Yes.                                                                                                                  |
| check constraint      | `operations_alert_settings_dispatch_min_severity` (`warning`,`critical`)                   | 113-115  | Yes.                                                                                                                  |
| comment               | on the two settings columns                                                                | 119-122  | Yes.                                                                                                                  |
| column                | `operations_alert_outbox.claim_token` uuid, `claimed_at` timestamptz, `last_error_safe` text | 125-128 | Yes. No later `alter table public.operations_alert_outbox`.                                                           |
| comment               | on `last_error_safe`, `claim_token`                                                        | 130-134  | Yes.                                                                                                                  |
| do block (assert)     | `operations_alert_outbox_status_check` exists                                              | 148-155  | Apply-time only.                                                                                                      |
| check constraint      | `operations_alert_outbox_status_check` dropped and re-added with `processing`              | 157-161  | Yes. Not mentioned in any later migration.                                                                            |
| drop constraint       | `operations_alert_outbox_v1_dormancy` (from 20260723090000:1019)                           | 165-166  | Yes; verified absent on the chain by the file's own block.                                                            |
| check constraint      | `operations_alert_outbox_v2_dispatch`                                                      | 167-175  | Yes.                                                                                                                  |
| index                 | `operations_alert_outbox_email_pending_idx` on (created_at) where email and pending/processing | 178-180 | Yes. Does not cover the claim's `failed` branch (F-DBM-22-005).                                                      |
| function (plpgsql)    | `public.operations_alerts_outbox_for_event(uuid,text,text,text,text)`, INVOKER, search_path pinned | 183 | **No.** Redefined by 20260913120000_alert_recovery_email_pairing.sql. EXECUTE service_role only (20260723090000:1534-1537, measured). |
| function (plpgsql)    | `public.operations_digest_generate(timestamptz)`, DEFINER, search_path pinned              | 268      | **Yes.** Only 20260723090000 and this file. EXECUTE service_role only (20260723090000:2305-2307, measured).           |
| function (plpgsql)    | `public.operations_alert_settings_update(jsonb)`, DEFINER, gate `is_admin()` first         | 442      | **Yes.** EXECUTE authenticated + service_role, anon revoked (20260723090000:2767-2768; measured: anon permission denied, non-admin 42501). |
| function (sql)        | `public.operations_alerts_dispatch_recipients()`, DEFINER, stable                          | 599      | Yes (only definition). Returns admin profile emails; role only, not AAL2.                                             |
| function (plpgsql)    | `public.claim_operations_alert_emails(uuid,int,int,int)`, DEFINER                          | 621      | Yes. `for update skip locked`, lease 10 min, cap 5 (F-DBM-22-001, -002).                                              |
| function (plpgsql)    | `public.finalize_operations_alert_email(uuid,uuid,text,text)`, DEFINER                     | 700      | Yes. Fenced on token and `processing`.                                                                                |
| function (plpgsql)    | `public.release_operations_alert_email(uuid,uuid)`, DEFINER                                | 738      | Yes. Does not give back the attempt (F-DBM-22-002).                                                                   |
| revoke / grant        | EXECUTE on the four new functions: from public, anon, authenticated; to service_role       | 766-773  | Yes (measured: proacl `service_role=X/root,root=X/root`; anon and authenticated permission denied).                  |
| writes (in bodies)    | `operations_alert_outbox` (210, 248, 379, 397, 682, 720, 751), `operations_alert_runs` (290-433), `operations_digest_runs` (358), `operations_alert_settings` (569) | — | As above. |

## 20260903130000_operations_alert_dispatch_scheduler.sql

| Kind               | Name                                                                                  | Line    | Effective here?                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------- |
| function (plpgsql) | `public.verify_operations_alert_dispatch_signature(text,text,text)`, DEFINER, volatile | 67      | Yes (only definition). Reads `vault.decrypted_secrets` name `operations_alert_dispatch_secret`.                   |
| comment            | on that function                                                                      | 136-137 | Yes.                                                                                                             |
| drop function      | `public.verify_operations_alert_dispatch_secret(text)` if exists                       | 142     | Yes. Defined in no migration on this branch (`grep` finds only this drop and the assert at 264).                  |
| function (plpgsql) | `public.invoke_operations_alert_dispatch()`, DEFINER                                   | 145     | Yes (only definition). Reads Vault `operations_alert_dispatch_project_url` and `operations_alert_dispatch_secret`; one `net.http_post` (205-215). |
| comment            | on the driver                                                                         | 221-222 | Yes.                                                                                                             |
| revoke / grant     | EXECUTE on both: from public, anon, authenticated; to service_role                    | 224-227 | Yes (measured: anon and authenticated permission denied on both).                                                |
| cron job           | `operations-alert-dispatch`, `*/5 * * * *`, `select public.invoke_operations_alert_dispatch();` | 233-237 | Yes. No later `cron.schedule` or `cron.unschedule` of this name.                                          |
| do block (assert)  | one job, flag false, zero email rows, oracle absent                                   | 240-267 | Apply-time only.                                                                                                 |

Outbound request (§5.2): `net.http_post` to `<vault project url>/functions/v1/operations-alert-dispatch`
with headers nonce, timestamp and HMAC signature (never the secret) and body
`{"source":"pg_cron","scheduled_at":…}`; only cron or a service-role caller can
cause it, and only when the flag is on and an email row is `pending` or
`processing`. The function's reply in `net._http_response` holds counts and, on
SMTP connect failure, a sanitised error string; no recipient address
(supabase/functions/operations-alert-dispatch/index.ts:216, 252, 292-299).

## 20260907120000_loyalty_pickup_only.sql

| Kind               | Name                                                                                  | Line    | Effective here?                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| column             | `app_settings.loyalty_pickup_only` boolean not null default true                      | 58      | Yes. No later alter. Table-level grants, so readable by every role that reads `app_settings`.                                                   |
| comment            | on that column                                                                        | 60-61   | Yes.                                                                                                                                            |
| function (plpgsql) | `public.place_order(uuid,order_type,jsonb,uuid,text,text,int,uuid,text)`, DEFINER     | 64      | **No.** Redefined by 20260908120000, 20260910120000, 20260918120000, 20260924120000 (effective). EXECUTE service_role only (measured).         |
| function (plpgsql) | `public.compute_order_snapshot(uuid,uuid,order_type,jsonb,uuid,text,int)`, DEFINER    | 523     | **No.** Redefined by 20260908120000, 20260910120000, 20260924120000 (effective). EXECUTE service_role only (measured).                        |
| writes (in bodies) | `orders` (400), `order_items` (468), `order_item_modifiers` (483), `coupons.usage_count` (493), `profiles.loyalty_points` (503), `loyalty_transactions` (509, 514) | — | Superseded bodies. |
| do block (assert)  | column present, gate count 4 in each, one overload each, default true                 | 793-833 | Apply-time only (F-DBM-22-008).                                                                                                                  |

## Money path: worked orders and the script

The arithmetic is in results/findings/DBM-22.md ("Worked orders"). Method: on a
clone, in one transaction, lines 64-791 of this file were executed to install
its two bodies, then fixtures were inserted (two customers with 500 points, one
of them an active `comp_members` row, coupon `AUD10` 10 percent, a delivery zone
box around seed branch 1, and an address inside it), then
`compute_order_snapshot` and `place_order` were called for each of four carts
and the totals, ledger rows and coupon usage read back. The same script ran on
the effective chain without the install step. Both transactions were rolled
back.

Money-path fingerprints recomputed from this file's installed bodies:
`place_order` md5(prosrc) `8351e2641b1c`, md5(pg_get_functiondef)
`fab9f299507e`, 20 625 chars; `compute_order_snapshot` `3d042e691ad9`,
`a134547c9387`, 11 811 chars. All match docs/MIGRATIONS.md row 82 and
CLAUDE.md §8.
