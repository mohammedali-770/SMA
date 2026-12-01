# DBM-07 second read: findings

Package DBM-07 is one file, the Operations Health Center migration (version 20260722, time part 100000, written below as `20260722[100000]` so that no run of nine digits appears). Second, independent read, pinned commit fe53628; current tree 50a2241 (the file is byte-identical there: `cmp` reports no difference, blob 93013269cad9).

Independence: I did not open, grep or read any file under `results/`. One command of mine, `ls results/coverage | head -0`, listed that directory with its output discarded, so I saw no names or content. The verifier run at the end printed only problem lines for this package.

What the file is, and what is effective. The file defines two functions. The body of `operations_health_summary()` here (lines 55-813) is superseded: `20260723[090000]_smart_operations_alerts_digest.sql:808-829` redefines it as a thin wrapper over `operations_health_snapshot_internal()`, and the live chain definition (read from `pg_get_functiondef` in the local template) is that wrapper. The four-argument `operations_health_overall_state(text,text,text,text)` (lines 18-53) is still the live object for its signature, but nothing but tests calls it since `20260807[150000]_order_flow_health_card.sql` added the five-argument overload. The superseded body ran against real data for about a day, so it was read in full.

What I checked and found sound, so the absence of findings on these is a statement and not an omission:

- Gate and order: `is_staff()` is tested at line 143 before any read; the live `is_staff()` is `current_app_role() in ('admin','accountant') and jwt_has_aal2()`, so role and AAL2. Grants at lines 815-816 are `from public, anon` and `to authenticated` (the `anon` half is present, which is the project's known trap); effective ACL read from `pg_proc`: anon no, authenticated yes, service_role yes for the summary; helper: anon no, authenticated no, service_role yes. `search_path` is pinned on both. All table references are schema-qualified, so the implicit `pg_temp` search does not matter. The two `execute` strings are constants (no injection).
- Name resolution: because a `plpgsql` body is not name-resolved at creation and every section is wrapped in `exception when others`, a misspelt column would show only as `unavailable`. I applied this exact file over a clone of the chain template, called the summary as staff, and read `safe_error_code` for every card: none was set, all eight cards of the old body resolved, and the jobs array showed the three expected jobs. Column types and NOT NULL status columns were read from `information_schema` (account deletion status, payment status, notification send status are all NOT NULL, so `jsonb_object_agg` cannot be handed a null key). The account-deletion due list uses 5 of the 8 statuses in the live CHECK; the other three are `completed`, `failed` and `manual_review`, and `manual_review` is counted separately. `failed` is set only by an administrator's resolution (`20260810[120000]_account_deletion_manual_review_resolution.sql:115`), so not alerting on it is a decision, not a gap.
- Mirror claims against the runtime: the push gate (`push-dispatch/index.ts:331`, `String(publicConfig.provider ?? providerName ?? '')`) matches line 450 of this file; the SMTP optional-auth claim matches `email-test-config/index.ts:88`; the WhatsApp card's three required keys match `resolveWhatsAppConfig` (`_shared/whatsappSend.ts:111-116`). `integration_settings.provider_type` is UNIQUE, as the comment at line 558 says.
- Fingerprint: the migrations document records sha256 `c86412dd…` and 33 198 bytes for this file (`docs/MIGRATIONS.md:1700` and §16). Recomputed from disk at the pinned commit: sha256 begins `c86412dd413e`, `wc -c` is 33198. Match.
- Money, time, units: none in this file (counts and intervals only; Riyadh time not involved; all comparisons are `timestamptz` against `now()`).
- The file has no verification block and writes no data; it is idempotent (`create or replace`, repeatable revoke and grant). I re-applied it over a chain that already had the later definitions without error.

## Findings

### F-DBM-07-S001 The email card trims with `E'\v'`, which in PostgreSQL is the letter v, so the "whitespace-only" guard is wrong and untested

- Severity: low
- Aspect: Correctness; Inputs; Truth of comments and names; Tests
- Where: `supabase/migrations/20260722[100000]_operations_health_center.sql:362,364-368,524-525` (original, superseded); still live in `supabase/migrations/20261016[120000]_refund_retry_backoff.sql:1761-1762` (the last definition of `operations_health_snapshot_internal()`), function `public.operations_health_snapshot_internal`, email card
- Effective: yes (the copy in the live snapshot; the file under audit supplies the origin of the pattern)
- What is wrong: PostgreSQL has no `\v` escape in an `E''` string; the backslash is dropped and the letter `v` remains (ASCII 118). So `btrim(x, E' \t\n\r\f\v')` strips the letter v from both ends of a value and does not strip a real vertical tab. The comment says the card trims "to mirror" the runtime, which trims with JavaScript `trim()`, and that does remove a vertical tab. The repository already knows this: `20261003[120000]_moyasar_only_payments.sql:131` says "PostgreSQL has no \v escape" and its payment card uses `\u` escapes, and `20261005[120000]_server_input_bounds.sql:333` says the same. The email card was not changed.
- Evidence: line 524-525 `(nullif(btrim(public_config->>'host', E' \t\n\r\f\v'),'') is not null and nullif(btrim(public_config->>'from_email', E' \t\n\r\f\v'),'') is not null)`. Direct check on a clone: `select btrim('vvv', E' \t\n\r\f\v')` returns an empty string; `select btrim('v_abc_v', E' \t\n\r\f\v')` returns `_abc_`; `select ascii(E'\v')` returns 118; `btrim(E'\x0b abc \x0b', E' \t\n\r\f\v')` keeps the vertical tabs. Outcome through the live function on a clone (integration_settings email row enabled, `from_email` valid): host `vvv` gives `configured = false`; host of one vertical tab gives `configured = true`; host `smtp.example.test` gives `configured = true`. The paired suite checks only a three-space host (`supabase/tests/operations_health_center_test.sql:477-484`), while the payment card's cases do include a vertical-tab token (same file, line 341), which is why that card was fixed and this one was not.
- How to reproduce or confirm: clone `sma_chain_template`, `select set_config('test.is_admin','true',false)`, set the email row's `public_config` to `{"host":"vvv","from_email":"ops@example.test"}` and `enabled = true`, then read the `email` element of `operations_health_summary()->'systems'`. Repeat with `E'\x0b'` as host.
- Impact: the console's email card can say "not configured" for a host made only of the letter v and "configured" for a host made only of a vertical tab. Neither is a realistic host name, so real-world effect is nil today; it is a wrong rule kept in two live copies, with a comment that claims parity with JavaScript trimming.
- Confidence: confirmed (executed on the local chain)
- Suggested fix: write the vertical tab as `chr(11)` or `\u000b` like the payment card, and add a vertical-tab and a letter-v case to the email part of the suite.
- Live step implied: a function redefinition migration, applied by the owner; no deploy.
- Fixed since the pinned commit: no. The current tree (50a2241) has the same two lines at `supabase/migrations/20261016[120000]_refund_retry_backoff.sql:1761-1762`, and no later migration redefines the snapshot.

### F-DBM-07-S002 The header says one failing source cannot crash the page; a statement timeout inside any card does

- Severity: low
- Aspect: Failure; Truth of comments and names; Concurrency (load)
- Where: header line 15 (`isolates subsystem failures so one unavailable source cannot crash the page`); the guard blocks at lines 151-171 and 175-283 (superseded body); same structure live in `operations_health_snapshot_internal()` as last defined in `supabase/migrations/20261016[120000]_refund_retry_backoff.sql`; the lookups it protects read `cron.job_run_details`
- Effective: yes (structure carried into the live snapshot; the file's own body is superseded)
- What is wrong: every guard is `exception when others`, and in PL/pgSQL `others` does not match query cancellation (statement timeout) or assert failure. A slow lookup is therefore not isolated to its card: the cancellation leaves the block and the whole summary raises. The cron card is the card at risk, because it runs three lateral "newest row" lookups per job on `cron.job_run_details`, which has only a primary-key index and cannot be given another (stated in `20261001[120000]_prune_operational_run_history.sql:25-30`).
- Evidence: the lookups at lines 215-235 of this file; the guards at 154 and 165 and 263. Experiment on a throwaway clone: with 1,500,000 rows added to `cron.job_run_details` (spread over three job ids, all `succeeded`), the live `operations_health_summary()` takes about 1.8 s; with `set statement_timeout = '150ms'` the same call returns `ERROR: canceling statement due to statement timeout`, with context pointing into the jobs block, not a card marked `unavailable`. The prune migration records the same shape in production: the health snapshot grew from 0.16 s to 13.29 s per evaluator run (weekly average, 2026-07-20 to 2026-11-09) and the console calls it under an 8 s timeout (its lines 25-33).
- How to reproduce or confirm: as above; local only.
- Impact: when the run-log table is large and the staff console's timeout is reached, the Operations Health Center page fails entirely instead of showing a degraded cron card, at the moment staff most need it. The alert evaluator (same snapshot) would record a failed run instead of an alert. The retention job added in `20261001[120000]` removes the cause for now; the design weakness (timeouts are not caught, no per-card budget) remains.
- Confidence: confirmed (mechanism and failure executed); unknown whether the retention job is applied in Production and keeping the table small (needs the read-only live comparison, section 7.2).
- Suggested fix: direction only: keep the table pruned (already done in the repository), and either state the limit in the header or bound the cron lookups so they cannot reach the console timeout.
- Live step implied: none for the documentation change; a function redefinition for any structural change.
- Fixed since the pinned commit: no. The current tree has the same structure; the prune migration is in the pinned tree already, so it does not count as a later fix.

### F-DBM-07-S003 Comments cite a file that no longer exists and line numbers that no longer point at the code

- Severity: low
- Aspect: Truth of comments and names
- Where: this file, lines 352 (`_shared/tap.ts resolveTapConfig`) and 555 (`_shared/whatsappSend.ts:71,62`); the second citation is copied into the live snapshot at `supabase/migrations/20261016[120000]_refund_retry_backoff.sql:1792`
- Effective: no for line 352 (superseded body; the live payment card was rewritten for Moyasar); yes for the 71,62 citation (live copy)
- What is wrong: `supabase/functions/_shared/tap.ts` does not exist at the pinned commit or in the current tree; the only mentions of `resolveTapConfig` left are two tests asserting its absence (`_shared/paymentWiring.test.ts:110`, `_shared/adminAuthWiring.test.ts:265`). The WhatsApp citation points at lines 71 and 62 of `_shared/whatsappSend.ts`; line 62 is blank and line 71 is `ttlMinutes: number;` inside the `ResolvedConfig` interface, and the two calls the comment describes are at lines 98 and 107 (the same in the current tree). The description of what the code does is still correct; only the pointers are stale.
- Evidence: line 352 `-- "configured" mirrors the runtime resolver (_shared/tap.ts resolveTapConfig)`; line 555 `-- (_shared/whatsappSend.ts:71,62), a single .eq('provider_type','whatsapp')`. `ls supabase/functions/_shared | grep -i tap` finds no `tap.ts`; the same grep pattern finds `whatsapp.ts` and `whatsappSend.ts`, so the search can find a known positive. `grep -n "getProviderConfig(admin, 'whatsapp')" supabase/functions/_shared/whatsappSend.ts` returns lines 98 and 107. A related soft point in the same comment block: the resolver reads each key with `str()`, which returns an empty string for a non-string JSON value, while `->>` returns text for a number, so a numeric `phone_number_id` would read as configured in the card and as missing at runtime. I did not find a writer that stores non-strings, so that part is suspected only.
- How to reproduce or confirm: the commands above.
- Impact: a maintainer who follows the citation to verify the "mirror" lands in unrelated code; no runtime effect.
- Confidence: confirmed for the stale citations; suspected for the numeric-value edge.
- Suggested fix: cite function names, not line numbers, and drop the reference to the removed file.
- Live step implied: none for comment-only changes (they ride with the next function redefinition).
- Fixed since the pinned commit: no. Current tree: line 1792 of the same later migration still carries `whatsappSend.ts:71,62`; `tap.ts` is still absent.

### F-DBM-07-S004 The retained four-argument state helper is unused by the live snapshot, and the rollback notes still say the snapshot depends on it

- Severity: info
- Aspect: Dead and duplicate code; Truth of comments and names
- Where: this file lines 18-53 (`public.operations_health_overall_state(text,text,text,text)`); `docs/MIGRATIONS.md:2759-2777` and `docs/OPERATIONS_HEALTH_CENTER_ROLLBACK.md:11-30`
- Effective: yes (the overload exists and is executable by `service_role`)
- What is wrong: since `20260807[150000]_order_flow_health_card.sql` the snapshot calls the five-argument overload (call at `20261016[120000]_refund_retry_backoff.sql:2287-2293`). The four-argument overload is called only by tests (`supabase/tests/operations_health_center_test.sql`, `order_flow_health_card_test.sql:134`). The precedence rule is therefore written twice, and a future change to the five-argument one will not reach the other. The rollback text in the migrations document still says dropping the four-argument function would break the snapshot and the evaluator; today it would not, and the function the snapshot does need (the five-argument one) is not named.
- Evidence: `grep -rn operations_health_overall_state supabase/functions apps scripts supabase/tests` finds the four-argument call sites only in tests; the migration chain search shows every snapshot definition from `20260807[150000]` onward passing five arguments. The overload was kept deliberately (`20260807[150000]:18` and its function comment), so this is an observation about drift risk and a stale document, not a defect.
- How to reproduce or confirm: the two searches above; ACLs from `pg_proc` on the local template show both overloads with `service_role` only.
- Impact: low; only a maintainer following the rollback note, or changing the precedence rule in one overload.
- Confidence: confirmed
- Suggested fix: either keep both and have the four-argument version delegate to the five-argument one with a healthy fifth value, or retire it after the tests move; update the rollback note to name the five-argument function.
- Live step implied: documentation change; a migration only if the overload is retired.
- Fixed since the pinned commit: no. The current tree's documents carry the same text (`docs/MIGRATIONS.md:2759-2760` and `:2835`).
