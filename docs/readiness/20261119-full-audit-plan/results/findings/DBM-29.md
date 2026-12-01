# Findings: DBM-29

Package files: `supabase/migrations/20260925120000_health_card_variant_coverage.sql`
(1735 lines) and `supabase/migrations/20260926120000_variant_closing_flag.sql`
(135 lines). Migration versions in prose are written `YYYYMMDD_HHMMSS` to keep
digit runs short.

No critical or high findings. Neither file touches a money-path function, so
the §5.2 worked orders do not apply (recorded in
`notes/schema-state/DBM-29.md`).

### F-DBM-29-001 Both headers claim no closed-tier row can be written until the console shows the control; the RPC writes one with the flag off

- Severity: low
- Aspect: truth of comments and names; authorization
- Where: `supabase/migrations/20260926120000_variant_closing_flag.sql:25-29`; `supabase/migrations/20260925120000_health_card_variant_coverage.sql:73-76`; `set_variant_snooze` at `supabase/migrations/20260923120000_branch_variant_availability.sql:262-328`
- Effective: yes
- What is wrong: The flag header says that while `variant_closing_enabled` is false "no closed-tier row can be written, which means the refusal is unreachable, which means no customer on any build can meet it". The health-card header says "nothing can write to it until the operator controls ship with the customer build". Both are false. `set_variant_snooze` is granted to `authenticated` (20260923_120000:360) and checks only `is_admin() or is_branch_operator(p_branch_id)` (:279). It never reads the flag. The flag hides a console control; it does not stop the write. The column comment at 20260926_120000:53 is accurate ("this hides the control"). CLAUDE.md §8 records the same correction ("IT GATES THE CONSOLE, NOT THE API"). The migration headers were never amended, and they cannot be once applied.
- Evidence: 20260926_120000:26-28 `The operator controls are hidden while this flag is false, which means no closed-tier row can be written, which means the refusal is unreachable`. 20260925_120000:75 `nothing can write to it until the operator controls ship with the customer build`. On clone `audit_dbm_29_1` (chain template, now dropped), with `test.is_admin` true and `set local role authenticated`, the output was `flag|f`, then `select public.set_variant_snooze(<branch>, <variant>, 30, 'out_of_stock', null)` returned `rpc|t`, and `select count(*) from branch_variant_availability where is_available = false` returned `rows_closed|1`.
- How to reproduce or confirm: clone `sma_chain_template`, insert an active `product_variants` row, set `test.is_admin` to true, call `set_variant_snooze` as `authenticated` with the flag false, then count closed rows. Delete the clone afterwards.
- Impact: Small today, because docs/APP_STORE_SUBMISSION.md:48 records the flag as TRUE since 2026-09-20. While the flag was false, an admin or branch operator calling the RPC directly could close a tier. A customer on an older build would then get a generic error at the payment step. A reader who trusts the migration header could repeat the wrong belief.
- Confidence: confirmed (the write was performed on a clone)
- Suggested fix: Leave applied migrations as they are. Record the correction where operators read it (CLAUDE.md §8 already does). If the flag has to bind, check it inside `set_variant_snooze` in a new migration.
- Live step implied: none for a doc-only correction; a server-side gate would be a new migration apply (§5)

### F-DBM-29-002 Two checks in the health-card migration can pass without proving what their messages claim

- Severity: info
- Aspect: the migration as a file; tests
- Where: `supabase/migrations/20260925120000_health_card_variant_coverage.sql:97-107` (ordering guard), `:1683-1696` (assertion 8), `:1670-1675` (assertion 6)
- Effective: no (they run once, at apply)
- What is wrong: (a) The ordering guard accepts 20260924_120000 as applied if the `prosrc` of `place_order` or `compute_order_snapshot` is `like '%branch_variant_availability%'`. A comment can satisfy that, which is the pattern this file criticises at :1604-1607. (b) Assertion 8 says "a money-path function was touched by this migration", but it only tests whether those bodies contain the text `closed_sizes`. That token is never put there, so the check cannot detect a change to the money path. This file is in fact safe because it contains no `create ... function public.place_order` or `compute_order_snapshot`, which was confirmed by reading every line. (c) Assertion 6 pins earlier work only by variable names (`v_of_state`, `v_ad_due_count`), which a regressed body could keep. The other assertions are statement-shaped, and assertion 10 calls the function, which gives real evidence.
- Evidence: :100 `and p.prosrc like '%branch_variant_availability%'`; :1693 `and p.prosrc like '%closed_sizes%'`; :1695 `raise exception 'a money-path function was touched by this migration'`. In practice the guard is not fooled: 20260924_120000's own header says that before it, neither money-path function mentions the table. The diff of this file's bodies against 20260820_160000 shows no hunk was lost (+23/+1, 0 removed).
- How to reproduce or confirm: read the lines cited; diff `sed -n 111,1181p` of 20260820_160000 against `sed -n 113,1206p` of this file.
- Impact: none today; a weak precedent for later files that copy the pattern.
- Confidence: confirmed
- Suggested fix: For money-path protection, assert the `md5(pg_get_functiondef)` pair, as later files do. For ordering guards, anchor on a statement.
- Live step implied: none

### F-DBM-29-003 The flag migration cannot be re-applied once the flag has been turned on

- Severity: info
- Aspect: the migration as a file
- Where: `supabase/migrations/20260926120000_variant_closing_flag.sql:88-94`
- Effective: no (runs once, at apply)
- What is wrong: Assertion 2 raises if the singleton row reads true. `add column if not exists` makes the DDL idempotent, but the file as a whole is idempotent only while the flag is false. The docs record the flag as true in Production since 2026-09-20, so a replay of this file against Production data would abort.
- Evidence: :92-93 `if v_live then raise exception 'applying this migration turned per-size closing ON; it must default OFF';`. On clone `audit_dbm_29_2`: a plain re-apply passed (`NOTICE: column ... already exists, skipping`). Running `update public.app_settings set variant_closing_enabled=true` and then re-applying, inside a rolled-back transaction, raised that exception.
- How to reproduce or confirm: as above on a clone of `sma_chain_template`.
- Impact: none in normal operation, because a migration is never re-applied to live data and a rebuild starts from the default. It matters only to a recovery procedure that replays the chain over restored data.
- Confidence: confirmed
- Suggested fix: none needed; note it for recovery runbooks.
- Live step implied: none

## Reconciliation

Reconciled by a third reader who opened both migrations and the later code. Both files are byte-identical at the current tip (`cmp` against `auditcur3`, 50a2241), so every finding below is still present there. No first-read finding was refuted.

| id                          | made by                             | outcome                          | one-line evidence                                                                                                                                                                                                                                                                                             |
| --------------------------- | ----------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-29-001 / F-DBM-29-S001 | both                                | confirmed (low in both)          | `20260926120000_variant_closing_flag.sql:25-27` says the hidden control means "no closed-tier row can be written"; `20260923120000_branch_variant_availability.sql:279` gates `set_variant_snooze` on `is_admin() or is_branch_operator(...)` only, `:360` grants it to `authenticated`, and no migration or Edge Function reads the flag (the only other hit is the audit-trigger column list, `20261007120000_audit_trail.sql:386`). The first read executed the write on a clone, the second read the gate. Not fixed at the current tip. |
| F-DBM-29-002 / F-DBM-29-S002 | both (overlapping, not identical)   | upgraded, info to low            | Same weak checks: ordering guard `:100` matches `like '%branch_variant_availability%'`, assertion 8 tests the token `closed_sizes` (`:1693`) that no money-path body would contain, assertion 6 pins `v_ad_due_count` (`:1670-1675`), which `grep` places in `20260722100000_operations_health_center.sql`, not in the `20260723140000` automation-cron work its message names (`v_automation_jobs_state` is the variable, unpinned). The second read adds assertion 7, which counts the bare token `branch_availability:health` in `v_arm` (`:1679`), so a comment can hold it, and it showed two mutants applying cleanly. The first read's own header cites `:1604-1607` as the rule these assertions break. Severity changed here: the first read said info, the second low; I take low because the block is the file's only proof that nothing earlier was lost and the header promises statement-shaped checks, though nothing is wrong at run time. |
| F-DBM-29-003                | first only                          | confirmed (info)                 | `20260926120000_variant_closing_flag.sql:92-93` `if v_live then raise exception 'applying this migration turned per-size closing ON; it must default OFF';`. A replay over data with the flag true aborts. `docs/APP_STORE_SUBMISSION.md:48` records the flag TRUE since 2026-09-20. Not a defect in normal operation. |
| F-DBM-29-S003               | second only                         | confirmed (info)                 | `20260925120000_health_card_variant_coverage.sql:846-851` counts `closed_sizes` with `filter (where v.snoozed_until is not null)` and sends untimed rows to `v_ba_untimed`; the idle test `:908-912` lists `v_ba_closed_sizes = 0` but not `v_ba_untimed`. The header `:31-33` ("tiers closed and no sweep recorded is `healthy`") is true only for timed closures. `untimed_closures` is rendered nowhere in `src` (a search for `closed_sizes` in the same tree finds `HealthSystemCard.tsx:180`, so the search works). This matches the pre-image rule at `20260820160000` `:102` ("`untimed_closures` is reported but never drives state"), so it is a wording overclaim and a small under-report, not a regression. Still present at `auditcur3` `20261016120000_refund_retry_backoff.sql:1952-1956`. |

Counts: both 2, first only 1, second only 1, refuted 0.

**Findings the first read lacked.** F-DBM-29-S003 (untimed closures read zero in the "Closed sizes" counter) stands under its own id. The extra points inside F-DBM-29-S002 (the mislabelled assertion 6, the comment-satisfiable assertion 7, the unreachable first half of assertion 8) also stand under F-DBM-29-S002; the first read's F-DBM-29-002 covered assertions 8, 6 and the ordering guard only.

**What the disagreements say about the package.** Neither file defines a money-path function and nothing is broken at run time; both readers agreed on that and on the one real defect, the false "unreachable" claim, which both of them severity-rated low. The disagreements are all in the quality of the migration's own verification: the first read stopped at calling those checks weak, while the second proved it by mutation, which is why the severity of that finding moves up. The first read found a replay limit the second did not look for, and the second found a counting gap the first did not drive the card through. The package's real risk is a precedent: the health snapshot has been re-emitted three times since (`20261003`, `20261013`, `20261016`), and its token-shaped checks give those copies no protection.
