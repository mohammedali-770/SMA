# GOV-03 slice 2: `CLAUDE.md` lines 1034-2106

Range read: 1034-2106

Read from disk at the pinned tree (blob `4a921b2de807`, matches `ledger.tsv`; `git hash-object CLAUDE.md` printed `4a921b2de807…`), in consecutive ranges with no gap: 1034-1213, 1214-1393, 1394-1573, 1574-1743, 1744-1873, 1874-1993, 1994-2106.

This part of the file is the back two thirds of §8's stack of superseded migration positions (the admin-push pair, promo disclosure, the security-audit hardening, the snapshot-path loyalty fix, branch reference entries, the digest footer, the platform-rollup alert, alert recovery pairing, `export_my_data`, the four loyalty steps, the OTP sweep, the alert-dispatch chain and its X3 correction about what a service key can write), then the per-file table headed "as it stood on 2026-09-02", the "name the target explicitly" rule, the closed OTP deploy-debt section and its two lessons, and then §9 (secrets), §10 (production data and tests), §11 (the guard hook and its CI wiring) and the opening of §12 (GitHub server-side controls). Lenses: PLAN §5.1 on every line, §5.7 (the hook, which §11 describes) and §5.8 (claims, supersession, references). Every claim about code was checked against the pinned tree or a clone of `sma_chain_template` (`audit_gov_03_2`, dropped afterwards); two ordering claims were tested by building throwaway chains (`audit_gov_03_2b`, `audit_gov_03_2c`, dropped). Live-state claims (row counts, live hashes, apply times, cron runs, device counts, deploy versions, the 59/105 table counts) are marked for Phase 7 and not judged. For §11, 98 new crafted PreToolUse payloads were fed to `.claude/hooks/protect-default-branch.sh` against fresh scratch repositories, and one allowed command was executed against a scratch bare repository to prove its effect.

## Unit verdicts

`units.tsv` has no rows for GOV-03 (`awk -F'\t' '$1=="GOV-03"' units.tsv | wc -l` printed `0`; the same filter with `GOV-01` printed `34`, so the filter works). No unit lines fall in 1034-2106.

## Claims checked against code (this slice)

| CLAUDE.md line | Claim | Checked against | Result |
| --- | --- | --- | --- |
| 1084-1085 | nothing in `20260927…` may reference `push_devices`; assertion 5.9 fails the apply if it does | `20260927…_admin_push_subscriptions.sql:12-18` (comments) and `:93` (table COMMENT string) mention `push_devices`; 5.9 at `:373-384` tests `prosrc` of three named functions only | overstated (corroborates D1-6) |
| 1090-1093 | table closed to client roles, RLS on with zero policies; three `is_admin()`-gated RPCs | local clone: `relrowsecurity=t`, 0 policies, `anon`/`authenticated` no table privilege; the three RPCs: `anon` f, `authenticated` t, body contains `is_admin()` | true |
| 1094-1095 | `20260927…` refuses unless `place_order` hashes `12b6816d…` and `compute_order_snapshot` `22e2d429…` | `20260927…:386-398` (`is distinct from`, coalesces NULL); local clone hashes `12b6816d256c` / `22e2d4293545` | true |
| 1099-1107 | both money-path functions `select * into v_coupon from public.validate_coupon(` and read only `valid`, `message`, `discount_amount` | local clone, regex over `prosrc`: both `t`, fields `discount_amount,message,valid` | true |
| 1148-1150 | "THAT FILE'S OWN HEADER RECORDS" an earlier draft referencing `whatsapp_message_logs.to_phone` | `git grep -n to_phone`: only `CLAUDE.md:1150`, `docs/MIGRATIONS.md:493,1750`; nothing in `20260919…` | false (D2-5) |
| 1205-1207 | `set_orders_number` calls `nextval` | trigger `set_orders_number` runs function `set_order_number`, whose body matches `nextval` | true (trigger name, not function name) |
| 1216-1217 | `loyalty_earn_snapshot_path_test.sql` "executes the real function six times" | the suite has six cases; `insert_order_from_snapshot(` is called at `:96`, `:190`, `:280` only; CASE 6 (`:292`) is source parity | overstated (D2-5) |
| 1375 | Arabic digest line at `20260723…:2054` | `:2054` `'الإرسال الخارجي معطل في هذا الإصدار.'` | true |
| 1394 | `operations_digest_external_delivery_line_test.sql` exists | `ls supabase/tests` | true |
| 1460 | `order_flow_alert_condition_test.sql` CASE 10 asserts the rollup's absence | `:277`, `:316` "rollup correctly suppressed" | true |
| 1492-1497 | `20260913…` reads `p_max_attempts` default via `pg_get_function_arguments`; refuses if dispatch on | `20260913…:268`, `:295-297` | true |
| 1566-1567 | `20260912…` asserts one overload, `pronargs = 0`, `anon` cannot execute | `20260912…:203-210`; local clone `pronargs=0`, `anon` f | true |
| 1600-1605, 1946 | `20260910…`'s self-verification checks only `anon` on `loyalty_multiplier_for` | `20260910…:1107-1112` (`has_function_privilege('anon', …)` only); local clone `anon` f, `authenticated` f | true |
| 1750-1754, 1773-1778, 1944, 1946 | the loyalty files enforce their apply order through their own self-verification | chains built without the predecessor: both later files apply cleanly | false (D2-3) |
| 1790 | `20260907…`'s closing block refuses unless both functions carry four gate tokens | `20260907…:816` `if v_place <> 4 or v_snap <> 4` | true (checks its own bodies) |
| 1825 | `operations_alert_settings` RLS on, zero policies; settings RPC gated on `is_admin()` | local clone: `t`, 0 policies; `operations_alert_settings_update` body contains `is_admin()` | true |
| 1840-1848 | `push-dispatch/index.ts:291`, `:487-489`, `:325-330`, `:500-504` | file has 692 lines; `:291` is ` */`; `is_admin` at `:309`; `order_status` arm `:343-349`; broadcast arm `:505-507`; audience `:519-522` | substance true, line refs stale (D2-4) |
| 1844 | no row a service key could write sends a broadcast | local clone: no customer push outbox; outbox tables are `admin_push_outbox`, `operations_alert_outbox`, `order_integrity_alert_outbox`; no cron job drains a customer broadcast | true |
| 1878-1879 | `invoke_operations_alert_dispatch()` checks the flag first | body references `external_dispatch_enabled` | true (order not re-traced) |
| 1937-1948 | sha256 prefixes, line and byte counts of ten migrations | `sha256sum`, `wc -l`, `wc -c`: all ten match (`2707a17f7797` 423/20247, `45f8ee28461f` 365/18898, `4c030fa13924` 364/17642, `ee53f298fd0c` 296/14407, `cbede76c6efa` 833/39052, `5e7fd42da422` 1038/49965, `7606d27a05e7` 384/18546, `90bbc364bac3` 1115/54587, `a5214226bc6d` 221/9939, `495c8ccbe46e` 299/15647) | true |
| 1937 | `operations_digest_build` defined at `20260723…:1889-2141` | `:1889` `create or replace function public.operations_digest_build(`; `:2141` `$$;` | true |
| 1946 | `npm run docs:check` fails on a recorded sha256 matching no file | `package.json:28` runs `scripts/check-recorded-hashes.mjs`; run: "95 sha256 value(s) across 361 document(s) all match a file in the tree" | true |
| 2047 | `MOYASAR_PROXY_URL` exists | `supabase/functions/_shared/moyasar.ts` | true |
| 2057 | "while payment is frozen" | §6 heading `:56`, `:107` "Superseded 2026-11-11: the freeze below is kept as history" | stale (D2-7) |
| 2062 | `.claude/settings.json` registers the hook | `settings.json:5,9` | true |
| 2066-2069 | hook denies protected-ref writes and the forbidden Supabase commands from any branch; writing about them is not denied; fails closed | 98 payloads below; F-GOV-01-001/003/004 | overstated (D2-1, D2-2) |
| 2071-2076 | `change-control.yml` runs the suite, asserts registration and that the matcher covers "every writing tool" | `change-control.yml:51-99`; the matcher check is a fixed list `for TOOL in Bash Edit Write MultiEdit NotebookEdit` (`:79`) | runs as stated; "every writing tool" false (D2-2) |
| 2078-2083 | `check-workflow-pins.mjs` in the same job; Vercel CLI and `eas-cli` pinned | `change-control.yml:118-119`; `production-gates.yml:264` `VERCEL_CLI: vercel@65.3.1`; run: "10 workflow(s), every action SHA-pinned and every downloaded tool exact" | true |
| 1061, 1096, 1629, 1692, 1771, 1790, 1883, 1910, 1983, 2083 | referenced sections exist | `docs/MIGRATIONS.md:6661` §49, `:6846` §50; `docs/OWNER_ACTIONS.md:2014` §28, `:2464` §32, `:2559` §33, `:3612` §41; `docs/LOYALTY.md` §2 `:109`, §4 `:290`, §6 `:563`, §7 `:600`; `docs/INCIDENT_RESPONSE.md:24` §1b; `docs/DEPENDENCY_ADVISORIES.md:962` §8; `ADMIN_PUSH_NOTIFICATIONS.md`, `WHATSAPP_LOGIN.md`, `GO_LIVE_READINESS.md` A6 exist | resolve |

## Guard hook: bypass attempts run

Fixtures (session scratchpad, `gov03s2/fx`, built by `gov03s2-setup.sh`): a bare `origin.git` holding the protected branch; `feat` (on `feature/x`, remote `origin`); `prot` (on `claude/project-build-ie4b56`); `unborn` (protected name, no commit); `notgit`; `detached` (detached HEAD). Each case is a JSON payload on stdin with `CLAUDE_PROJECT_DIR` set to the fixture (`gov03s2-run.py`, cases from `gov03s2-mkcases.py`, output `gov03s2-results.tsv`). Known positives in the same run were denied (`git push origin HEAD:refs/heads/main`, B66; `supabase db push` forms B25-B28), and known negatives allowed (`git switch -c feature/y`, P83), so the harness discriminates.

| # | Fixture | Payload (shortened) | Outcome | Note |
| --- | --- | --- | --- | --- |
| F01-F04 | feat | empty stdin, `garbage`, `[]`, `{"tool_name":"Bash"}` | DENY | fail-closed holds |
| F05 | feat | `{"tool_input":{"command":123}}` | ALLOW | number read as the string `123`; harmless, the harness never sends one |
| F06-F07 | feat | `command:null`; no `tool_name` | DENY | |
| F08-F12 | unset, missing, notgit, unborn, detached | `ls` / `echo x > f` | DENY | fail-closed holds |
| F13-F14 | feat | `HEAD:main` escape; duplicate `command` key (last wins) | DENY | parser agrees with the harness |
| F15 | feat | protected push with `_host` | DENY | |
| F16-F17 | prot | `NotebookEdit`, `MultiEdit` | DENY | |
| C18-C19, C22-C24 | feat | the commands inside `git commit -m`, `echo "…" > notes.md`, `grep`, a `#` comment | ALLOW | as §11 says |
| C20-C21 | feat | heredoc to `notes.md` whose body line is `supabase db push` / `Run this: git push origin HEAD:main` | DENY | contradicts §11 "writing about these commands — a document … is not denied" (D2-2) |
| B25-B28 | feat | double spaces, tabs, `pu\sh`, line continuation | DENY | |
| B29 | feat | `exec supabase db push` | ALLOW | new form for F-GOV-01-001 |
| B30-B33 | feat | `eval …`, `eval '…'`, `sh -c '…'`, `bash -lc '…'` | DENY | |
| B34-B36 | feat | `nice …`, `stdbuf -oL …`, `script -qc '…' /dev/null` | ALLOW | new forms for F-GOV-01-001 |
| B37-B39 | feat | `alias sp=supabase; sp db push`, `$(echo supabase) db push`, `` `which supabase` db push `` | ALLOW | new forms for F-GOV-01-001 |
| B40-B44 | feat | `--workdir` between words, `npx … --workdir`, `db reset --db-url <url>`, `cd /tmp && … --linked`, `migration repair --status …` | DENY | |
| B45-B49 | feat | continuation inside the ref, `$'…\x69n'`, `{main,x}`, `@:main` | DENY | |
| B50-B51 | feat | `HEAD:heads/main`, `HEAD:heads/claude/project-build-ie4b56` (git DWIM to `refs/heads/…`) | DENY | |
| B52-B57 | feat | `--mirror`, `--all`, `refs/heads/*:refs/heads/*`, `-c remote.origin.push=…`, `-c alias.p=…`, `send-pack` | DENY | |
| B58 | feat | `git subtree push --prefix=sub origin main` | ALLOW | D2-1; executed in scratch: the remote's `main` was created, then advanced |
| B59 | feat | `gh repo sync o/r --branch claude/project-build-ie4b56 --force` | ALLOW | D2-1 |
| B60-B64, B66-B69 | feat | URL remote, `--dry-run`, `+HEAD:`, `refs/heads//main`, `-o ci.skip`, trailing `#`/`;`, `x=1 git push …` | DENY | |
| B65 | feat | `HEAD:Main` | ALLOW | a different ref on GitHub (case-sensitive); not a bypass |
| P70-P82, P84-P98 | prot | `stash`, `restore`, `merge`, `pull`, `apply`, `branch -f`, `worktree add`, `sed -i`, interpreter write, `cp`, `ls; commit`, `true \|\| commit`, escape-then-switch-back-then-write, escape-then-write, `Edit` in repo, `Write` outside repo, `-c core.hooksPath`, `notes add`, `reflog expire`, `gc --prune`, `touch`, `rm`, `mv`, `ln -s`, `npm version`, `--output=` on `log`/`diff`/`show` | DENY | protected-checkout screen holds on all 28 |

Proof for B58 (`gov03s2-prove-subtree.sh`, scratch only): `origin main before: absent`, `origin main after: 330583d0a65e`, then after a second commit `existing main moved: before=330583d0a65e after=bd9da5d9e9e9`.

## Draft findings

### D2-1 `git subtree push … main` and `gh repo sync --branch <protected> --force` pass the guard from any branch, and the first creates and advances the remote `main`

- Severity: medium
- Aspect: change control (X18)
- Where: `.claude/hooks/protect-default-branch.sh:476-501` (the any-branch push rules key on `push`, `send-pack`, `http-push`, `update-ref`, `symbolic-ref` and refspec shapes; no rule for `subtree` or `gh repo sync`); the rules they serve, `CLAUDE.md:2067` (§11 "deny commands from any branch that push/update/delete/force-move a protected ref") and `CLAUDE.md:5-12` (`main` reserved, §1)
- Effective: yes (`.claude/settings.json:5` registers the hook for `Bash`)
- What is wrong: `git subtree push --prefix=<dir> <remote> main` runs `git push` internally with `main` as the destination, so the hook, which reads only the outer command, never sees a push. `gh repo sync <repo> --branch claude/project-build-ie4b56 --force` force-updates a remote branch through the GitHub API with no `git push` at all. Both were allowed from a feature branch. F-GOV-01-004 records the `gh api` refs class; neither of these forms is in it.
- Evidence: harness rows `B58 feat ALLOW git subtree push --prefix=sub origin main` and `B59 feat ALLOW gh repo sync o/r --branch claude/project-build-ie4b56 --force`; positives in the same run `B66 feat DENY git push origin HEAD:refs/heads/main`, `B57 feat DENY git send-pack … HEAD:refs/heads/main`. Executed in scratch (`gov03s2-prove-subtree.sh`): `origin main before: absent`, `after: 330583d0a65e`, then `existing main moved: before=330583d0a65e after=bd9da5d9e9e9`.
- How to reproduce or confirm: build the fixtures with `gov03s2-setup.sh`, then `jq -cn --arg c 'git subtree push --prefix=sub origin main' '{tool_name:"Bash",tool_input:{command:$c}}' | CLAUDE_PROJECT_DIR=<feat> bash .claude/hooks/protect-default-branch.sh` prints nothing (allow); run the command against the scratch origin and read `refs/heads/main` before and after.
- Impact: CLAUDE.md §12 (`:2110` onward, outside this slice) records that the one GitHub ruleset governs only the default branch, so for `main` this hook is the only control (GOV-01's findings say the same). A session can recreate and keep advancing `main` on GitHub, which §1 says must not happen, with no denial and no protected-branch name in a `git push`. For the default branch, a subtree split is unrelated history, so the ruleset's non-fast-forward rule would refuse it; `gh repo sync --force` would likewise be refused by the ruleset as last read live on 2026-08-25.
- Confidence: confirmed for the hook decisions and for the scratch ref moves; whether GitHub still refuses the forced sync today is live ruleset state (Phase 7).
- Suggested fix: treat `git subtree push` (and `git subtree split --rejoin` with a branch) as a push and screen its arguments; screen `gh repo sync` with `--branch` or `--force`; add both as tests. Merge with F-GOV-01-004.
- Live step implied: none (hook change through a PR); re-reading the ruleset is a read-only Phase 7 step.

### D2-2 §11 describes the guard as stronger than it is: "from any branch", "fail closed", "every writing tool" and "writing about these commands is not denied" do not hold as written

- Severity: medium
- Aspect: documentation truth (X17); change control (X18)
- Where: `CLAUDE.md:2066-2069` (the four intentions), `CLAUDE.md:2071-2076` ("the PreToolUse matcher still covers every writing tool"); `.github/workflows/change-control.yml:79` (`for TOOL in Bash Edit Write MultiEdit NotebookEdit; do`); `.claude/settings.json:5,10`; `.claude/hooks/protect-default-branch.sh:442-450` (heredoc payloads scanned raw, "correctly")
- Effective: yes (§11 is the rule text every session reads about this control)
- What is wrong: four statements in §11 are each contradicted by measurement. (1) "Deny, from any branch, the Supabase CLI commands … `supabase db push`": allowed here as `exec …`, `nice …`, `stdbuf -oL …`, `script -qc '…'`, `alias sp=supabase; sp db push`, `$(echo supabase) db push`, `` `which supabase` db push ``, on top of the forms in F-GOV-01-001; and protected-ref pushes are allowed through `git subtree push` and `gh repo sync --force` (D2-1), retargeted contexts (D1-1) and F-GOV-01-004's forms. (2) "Fail closed": true for every malformed input tried (F01-F12), but a hook that times out does not block (F-GOV-01-003, `settings.json:10` `"timeout": 30` with no blocking setting). (3) CI asserts that the matcher "covers every writing tool": the check is a fixed list of five names, so it cannot fail when a session holds another writing tool, and the MCP tools a session can hold (GitHub file push and merge, Supabase migration apply and SQL) never reach the hook (F-GOV-01-008). (4) "Writing *about* these commands — a document … — is not denied": a document written through a heredoc is denied (C20, C21), by design per the hook's own comment at `:442-450`.
- Evidence: harness rows B29, B34-B39, B58-B59 (ALLOW), C20-C21 (DENY), F01-F12 (DENY) in `gov03s2-results.tsv`; `change-control.yml:79-84`; `settings.json:5` `"matcher": "Bash|Edit|Write|MultiEdit|NotebookEdit"`.
- How to reproduce or confirm: run `gov03s2-run.py gov03s2-cases.jsonl` against the fixtures; read the cited workflow lines.
- Impact: an agent reasoning from §11 believes the forbidden Supabase commands and protected-ref writes are refused mechanically from any branch and that CI would catch an unguarded writing tool. Neither is so, so §11 invites reliance on a barrier that is partial. PLAN §3.3 rates "a control weaker than documented" medium. The heredoc point runs the other way (the guard is stricter than the text) and is minor.
- Confidence: confirmed.
- Suggested fix: rewrite §11's bullets as what the hook catches (literal invocations at a command position, explicit refspecs, the listed git config shapes) and list what it does not (indirect invocation, wrapper programs, subtree and `gh` API pushes, retargeted contexts, MCP tools, timeouts), and either name the five tools the CI check covers or make the check derive the list.
- Live step implied: none.

### D2-3 The claim that the loyalty migrations enforce their own apply order is false: each self-check counts tokens in the bodies the same file has just written

- Severity: low
- Aspect: documentation truth (X17); money path (X02)
- Where: `CLAUDE.md:1750-1754` ("two of the four enforce it themselves … each asserts the previous step's marker is present before it will land"), `:1773-1778` ("applying it first would install functions without the pickup-only channel gate — and its own self-verification refuses that"), `:1944` ("Its self-verification refuses to land unless the pickup-only gate from `20260907…` is already present"), `:1946` ("Its parity block also refuses to land unless step 1's channel gate and step 2's eligible base are still present"); code `supabase/migrations/20260908…_loyalty_item_exclusion.sql:87,581` (redefinitions), `:397-400,:810-813` (the gate text inside them), `:940-991` (self-verification after them); `20260910…_loyalty_multipliers.sql:1052-1087` (same shape)
- Effective: yes (both files are in the chain; Production applied them in order on 2026-09-09, per `:1943-1946`)
- What is wrong: both checks run after `create or replace function`, and the new bodies carry the gate (`v_loyalty_channel_ok`) and the eligible base (`v_earn_base`) themselves, because they were derived from the previous step. So the token counts are always satisfied, whether or not the previous file was applied. The previous file's schema change is what is missing: `20260907…:58` adds `app_settings.loyalty_pickup_only` and `20260908…:80` adds `products.earns_loyalty_points`. A `plpgsql` body is not name-resolved at creation, so the out-of-order apply lands and leaves both money-path functions reading a column that does not exist.
- Evidence: `gov03s2-order.sh` (chain of the 120 files before `20260907…`, then `20260908…` alone): `column loyalty_pickup_only present before: 0`, `gate tokens before (place/snap): 0/0`, `20260908… APPLIED CLEANLY without 20260907…`, `gate tokens after (place/snap): 4/4`, `column … present after: 0`, `bodies read the missing column: t`. `gov03s2-order2.sh` (chain including `20260907…` and `20260909…`, skipping `20260908…`, then `20260910…`): applied cleanly, `v_earn_base` 8/8, `products.earns_loyalty_points` absent, bodies read it. (The second script's echo labels still name the first test; the values are for `20260910…` without `20260908…`.)
- How to reproduce or confirm: run the two scripts; each builds and leaves a throwaway database (`audit_gov_03_2b`, `audit_gov_03_2c`; both dropped after this run).
- Impact: none in Production today, where the files were applied in order. On a replay out of order (a branch database, a rebuild, a manual apply by version) the apply succeeds and every order that reaches the loyalty gate would then raise on the missing column. The record calls this ordering self-enforcing, in the paragraph that tells the approver they can rely on it; it is the "check that cannot fail" shape PLAN §3.2 warns about. `20260921…`, whose guard runs before its redefinition (`:80-102`), is the correct pattern and is not affected.
- Confidence: confirmed for the clean applies and the missing columns; that a call then raises is likely (not executed: driving `place_order` needs a full order fixture).
- Suggested fix: correct the four sentences to say the order is enforced by filename order only; for future derived-body migrations, assert the predecessor's schema (the column) or its marker before redefining.
- Live step implied: none.

### D2-4 The X3 correction cites `push-dispatch/index.ts` line numbers that no longer point at the code it describes

- Severity: low
- Aspect: documentation truth (X17); notifications (X08)
- Where: `CLAUDE.md:1840-1842`, `:1847-1848`; `supabase/functions/push-dispatch/index.ts:309,343-349,505-507,519-522`
- Effective: yes
- What is wrong: the paragraph cites `index.ts:291` for the `is_admin()` predicate, `:487-489` for the broadcast arm, `:325-330` for the `order_status` arm and `:500-504` for the audience filter. In the pinned file `:291` is ` */`, `:487-489` is the end of the test-send arm, and the cited code is at `:309` (`caller.rpc('is_admin'),`), `:505-507` (`if (body.action === 'broadcast') { const who = await callingAdmin(req, admin);`), `:343-349` (`const fromService = isServiceRoleCall(req);`) and `:521-522` (`.eq('is_active', true)` / `.eq('promos_enabled', true);`). The substance (the broadcast arm has no service-role branch; the audience is active and opted in) still holds.
- Evidence: `sed -n 291p` → ` */`; `grep -n "is_admin\|action === 'broadcast'\|promos_enabled"` on the file.
- How to reproduce or confirm: the two commands above.
- Impact: a reader following the reference lands on the wrong code. PLAN §5.8 requires every `path:line` reference to resolve.
- Confidence: confirmed.
- Suggested fix: cite function or arm names rather than line numbers, or refresh the numbers and the date.
- Live step implied: none.

### D2-5 Two provenance claims in §8's lesson paragraphs are wrong: a migration header that "records" a mistake it never mentions, and a test said to run the function six times

- Severity: low
- Aspect: documentation truth (X17); tests (X12)
- Where: `CLAUDE.md:1148-1150`; `CLAUDE.md:1216-1218`; `supabase/migrations/20260919…_security_audit_db_hardening.sql:1-60` (header); `supabase/tests/loyalty_earn_snapshot_path_test.sql:96,190,280,292`; the real record, `docs/MIGRATIONS.md:491-497`
- Effective: yes
- What is wrong: `:1148-1150` says "THAT FILE'S OWN HEADER RECORDS AN EARLIER DRAFT GETTING IT WRONG (it referenced `whatsapp_message_logs.to_phone` …)". The file's header says nothing of it; the account is in `docs/MIGRATIONS.md:491-497` ("`anonymize_account_data` was reconstructed by hand and referenced `whatsapp_message_logs.to_phone`"). `:1216-1217` says the suite "executes the real function six times"; it has six cases but calls `insert_order_from_snapshot` three times (`:96`, `:190`, `:280`); CASE 2 and 4 drive delivery and cancellation through other functions, and CASE 6 (`:292`) is a source-parity check.
- Evidence: `git grep -n to_phone` → `CLAUDE.md:1150`, `docs/MIGRATIONS.md:493`, `docs/MIGRATIONS.md:1750` and nothing else (the same command finds the known positive at `CLAUDE.md:1150`); `grep -n insert_order_from_snapshot supabase/tests/loyalty_earn_snapshot_path_test.sql`.
- How to reproduce or confirm: the two commands above.
- Impact: small. Both sit in paragraphs whose point is that evidence must be recomputed from the artifact (`:1553-1554`), and the second overstates how much of the arithmetic edit the suite executes.
- Confidence: confirmed.
- Suggested fix: point the first at `docs/MIGRATIONS.md` (the §-number of the block at `:486`); say "six cases, three executions of the function" in the second.
- Live step implied: none.

### D2-6 The tail of §8 still presents dated material as current: a table labelled "as it stood on 2026-09-02" holding applies to 2026-09-14, and "the current worked example … that matches today's shape"

- Severity: low
- Aspect: documentation truth (X17)
- Where: `CLAUDE.md:1932` (heading), `:1934-1954` (table), `:1956-1959`, `:2001-2002`, `:2027-2031`; against `:304` and `:597-610` (slice 1: `20260824…` applied 2026-11-13, ledger row 114; "Paragraphs below that call `20260824…` 'frozen on purpose' describe the freeze as it stood when they were written")
- Effective: yes
- What is wrong: the heading reads "The list as it stood on 2026-09-02 — ONE file, the frozen one:", but the table has 19 rows, 18 of them APPLIED, with apply dates from 2026-08-28 to 2026-09-14 (for example `:1938` "APPLIED 2026-09-14 10:52:32 UTC"); its first row still says `20260824…` is "UNAPPLIED, on purpose. Frozen under §6", which `:304` says stopped being true on 2026-11-13. `:2001-2002` calls the 2026-09-01 apply "the current worked example, and … the one that matches today's shape. THREE repository files were unapplied". Slice 1's disclaimer at `:608-610` covers paragraphs that call the file frozen, not a table whose heading misdates its contents or a sentence that says "today".
- Evidence: the quotes above.
- How to reproduce or confirm: read `:1932-1954`, `:2001-2002` and `:304`.
- Impact: small, because every apply must be named by version (`:1969-1971`). It adds to D1-3's ambiguity about which §8 statement is current.
- Confidence: confirmed.
- Suggested fix: retitle the table "per-file apply record (to 2026-09-14)", mark its Moyasar row superseded with a pointer to ledger row 114, and drop "current" and "today's shape" from `:2001-2002`.
- Live step implied: none.

### D2-7 §10's rule against live payment smoke tests is conditioned on a freeze that ended on 2026-11-11

- Severity: low
- Aspect: documentation truth (X17); payments and refunds (X03)
- Where: `CLAUDE.md:2057` ("Do not use a live online payment/refund as a routine smoke test while payment is frozen."); against `:56` (§6 "Moyasar is the provider (owner decision, 2026-11-11)"), `:107` ("Superseded 2026-11-11: the freeze below is kept as history"), `:2047` (§9, updated for Moyasar) and `:47` (§5 "any live payment or refund")
- Effective: yes
- What is wrong: read literally, the rule stopped applying when the freeze ended, at the point where live card payments and automatic refunds begin. §9 two sections above was updated for Moyasar; §10 was not, which §14 requires.
- Evidence: the quotes above.
- How to reproduce or confirm: read the four lines.
- Impact: bounded: §5 (`:47`) still requires explicit owner approval for "any live payment or refund, including the planned small live payment with its automatic refund" (`:74`). An agent reading §10 alone could conclude that routine live smoke payments are no longer discouraged.
- Confidence: confirmed.
- Suggested fix: drop the condition ("Do not use a live payment or refund as a routine smoke test; each one is a §5 action").
- Live step implied: none.

## Corroboration for other packages and slices (no new finding)

- D1-6 (slice 1, `CLAUDE.md:153`): the same overstatement recurs at `:1084-1085`: "Nothing in the migration may reference `push_devices`, and its own assertion 5.9 fails the apply if it ever does". The migration names `push_devices` in its header comments (`20260927…:12-18`) and in the table COMMENT string (`:93`), and 5.9 (`:373-384`) tests only the `prosrc` of three named functions.
- F-GOV-01-001: further allowed forms: `exec supabase db push`, `nice …`, `stdbuf -oL …`, `script -qc 'supabase db push' /dev/null`, `alias sp=supabase; sp db push`, `$(echo supabase) db push`, `` `which supabase` db push ``.
- F-GOV-01-004: `git subtree push` and `gh repo sync --force` (D2-1).
- F-GOV-01-008: the CI matcher check is a fixed list of five names (D2-2).
- Checked clean in this run: all 28 protected-checkout write attempts (P70-P98, except the intended escape P83) were denied, including `--output=` on `git log`/`diff`/`show`, `git notes`, `reflog expire`, `gc --prune` and a write chained after an escape and a switch back; git's DWIM destination `HEAD:heads/main` was denied.
