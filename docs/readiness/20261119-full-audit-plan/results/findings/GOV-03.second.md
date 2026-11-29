# GOV-03 second read: CLAUDE.md (agent rules)

Second, independent read of package GOV-03 (`CLAUDE.md`, 2291 lines, blob `4a921b2de807`, verified with `git hash-object` against the ledger). Lenses: PLAN 5.1 on every line, 5.7 for the claims about the guard hook, workflows and rulesets. Pinned tree: `fe53628` plus the plan. Current tree: default-branch tip as of 2026-11-24 (`50a2241`), `CLAUDE.md` 2336 lines.

Method. I read lines 1 to 2291 in seven consecutive ranges. Then I checked the file's checkable claims against the pinned tree: the repository migration file count (162, matches line 311); every cited document section (`docs/OWNER_ACTIONS.md` sections 5, 14, 26, 35, 44, 47, 52, 57-61; `docs/DEPLOY.md` section 9; `docs/MIGRATIONS.md` sections 32-70) and every cited test or script path exist; the `push-dispatch` line citations; `reportFailure.ts:65-71` (still correct); the recorded sha256 prefix, line count and byte count of `20260915…digest_external_delivery_line.sql` (match); the Arabic digest line at `20260723…:2054` (present); `PUSH_CLIENT_ENABLED = true` and `promosEnabled: false` in `notificationPolicy.ts` (match); the required-check context names against the workflow job names (match); the guard registration and its CI assertion; `scripts/check-workflow-pins.mjs` (exists, runs in `change-control.yml`). A scan of the file for secrets (token shapes, private-key headers), email addresses and phone numbers found none; the search patterns were first run against files known to contain such text. The file contains the GitHub account name of the repository at line 2112, which is already public in the repository's own remote.

Independence note. While checking a ledger row I ran a recursive search over `docs/` that also matched files under `results/` (other packages: DOC-12, DOC-14, DMG-01, DLG-04). I saw a few lines of those, and no GOV-03 first-reader output. S003's evidence was gathered before that search and does not rely on it.

Nothing live was read or written. Where a conclusion depends on live state it is marked unknown.

### F-GOV-03-S001 The guard "covers every writing tool", but the matcher lists five local tools and every MCP write tool is outside it

- Severity: medium
- Aspect: Authorization; truth of comments and names; control weaker than documented (CI, hooks, config)
- Where: `CLAUDE.md:2073-2076`, `CLAUDE.md:2116`, `CLAUDE.md:2263`; `.claude/settings.json:5`; `.github/workflows/change-control.yml:79`
- Effective: yes
- What is wrong: Section 11 says CI asserts "that the PreToolUse matcher still covers every writing tool". The matcher is `Bash|Edit|Write|MultiEdit|NotebookEdit`, and the CI loop checks exactly those five names. The same sessions that are bound by this file are given MCP tools that write server-side: GitHub (merge, push, create or update file, delete file), Supabase (apply migration, deploy function, run SQL), Vercel (create deployment, promote, rollback). None of those names contains any of the five alternatives, so the hook is never invoked for them. The hook is described as "defense in depth", and local-checkout protection is what it can offer, but the sentence overclaims. Section 5 actions done through those tools rest on the harness permission prompt and on the instruction text alone. Section 12 records that the ruleset requires zero approving reviews and has no bypass actors, so a pull-request merge through the GitHub tool is allowed by the ruleset once checks pass, and line 2263 records that agent-driven merges are made under the repository owner's account. The file is candid about the equivalent gap for the database (line 1828, the session reaches Postgres as the table owner), but never says the hook stops at the local tools.
- Evidence: `CLAUDE.md:2074-2076` "registered in `.claude/settings.json` and that the PreToolUse matcher still covers every writing tool". `.claude/settings.json:5` `"matcher": "Bash|Edit|Write|MultiEdit|NotebookEdit",`. `change-control.yml:79` `for TOOL in Bash Edit Write MultiEdit NotebookEdit; do`. Regex test run locally (known positives first): `Bash`, `Edit`, `Write`, `MultiEdit`, `NotebookEdit` all match; `mcp__github__merge_pull_request`, `mcp__github__push_files`, `mcp__github__create_or_update_file`, `mcp__github__delete_file`, `mcp__Supabase__apply_migration`, `mcp__Supabase__deploy_edge_function`, `mcp__Supabase__execute_sql`, `mcp__Vercel__create_deployment` and `mcp__Vercel__request_promote` all do not match, by search and by full match.
- How to reproduce or confirm: read the three locations above; run the regex test with `python3 -I`. To settle how the harness applies a matcher to MCP tool names, start a disposable session with an MCP write tool and a deny-all hook on the same matcher (not done here).
- Impact: an agent session, or a prompt-injected one, can attempt a Section 5 action through a connector without the guard ever running. The connectors prompt the owner (line 743 says the Supabase one asks and times out after 230 seconds), so this is a missing second layer and not an open door, but a reader of Section 11 would believe a second layer exists for those tools.
- Confidence: likely (the regex result is confirmed; how the harness matches MCP tool names was not run)
- Suggested fix: state in Section 11 that the hook covers the five local tools only and name the controls for connector writes; consider a second matcher entry for the write-capable MCP tool names, with a denylist for protected-ref writes and an allowlist of tools that are expected.
- Live step implied: none for the wording; a matcher change is a repository change; requiring an approving review in the ruleset is an owner dashboard decision (Section 12).
- Fixed since the pinned commit: no. Current `CLAUDE.md:2120`, `.claude/settings.json:5` unchanged.

### F-GOV-03-S002 Section 6 and Section 7 say the refund job is inactive; the same file records it switched on 2026-11-19

- Severity: medium
- Aspect: Truth of comments and names; operator-misleading document; money
- Where: `CLAUDE.md:72`, `CLAUDE.md:89`, `CLAUDE.md:97`, `CLAUDE.md:126`, `CLAUDE.md:347-349`, `CLAUDE.md:396-398` against `CLAUDE.md:314-316`
- Effective: yes (as a document statement at the pinned commit)
- What is wrong: the payments section lists "re-enabling the `payment-refund-worker` cron job" as a pending approval (line 72) and its live-state bullets say "the refund job inactive" (line 89) and "the `payment-refund-worker` cron job is still inactive" (line 97). Line 126 says "Automated refund processing is intended to remain disabled". Further down, in Section 8, the 2026-11-19 amendment says "The refund job (`payment-refund-worker`, cron job 6) was switched on 2026-11-19 04:47 UTC on the owner's approval". Two later Section 8 paragraphs (lines 347-349 and 396-398) still say refunds are off. Section 6 is where a reader looks for payment state, and its newest dated statement is a read made six days before the pin. The only place that states the current state is a migration-count paragraph.
- Evidence: `CLAUDE.md:89` "...`order_refunds` empty; the refund job inactive;". `CLAUDE.md:97` "...the `payment-refund-worker` cron job is still inactive;". `CLAUDE.md:314-316` "The refund job (`payment-refund-worker`, cron job 6) was switched on 2026-11-19 04:47 UTC on the owner's approval, with 0 refunds queued." The cron name and an enabling step are also in `docs/OWNER_ACTIONS.md:4766` and `:4793-4798`.
- How to reproduce or confirm: read the quoted lines. Live confirmation is `select active from cron.job where jobname = 'payment-refund-worker'` (read-only, owner or a live-comparison step; not run here).
- Impact: an operator or agent who believes automated refunds are off may refund a cancelled paid card order by hand (or by the processor dashboard) and receive a second, automatic refund; or may cancel a paid order believing no money moves. The risk grows with the number of paid card orders.
- Confidence: confirmed (the contradiction is in the file); the live job state is unknown to me
- Suggested fix: keep one dated "current payment state" block at the top of Section 6 and mark every older state bullet as history with its date; point Section 8 amendments at it.
- Live step implied: none for the wording; a live read of `cron.job` to date the new block.
- Fixed since the pinned commit: yes. Current `CLAUDE.md:77-79` ("the card-payment switch is on and the refund job is active") and `CLAUDE.md:87-95` (a 2026-11-24 read that supersedes the older state bullets, and says staff must not also refund by hand); the older bullets are relabelled "at that read".

### F-GOV-03-S003 A Production migration was applied without a repository record, and the file cannot say who applied it

- Severity: medium
- Aspect: Change control; audit trail; truth of comments and names
- Where: `CLAUDE.md:306-311`, `CLAUDE.md:321-330`; `docs/MIGRATIONS.md:1778-1779` (ledger rows 122 and 123)
- Effective: yes (a live fact recorded by the file itself)
- What is wrong: the 2026-11-19 amendment says a live read at 05:10 UTC found `20261017…_advisor_fixes` APPLIED (latest live version `20261118…`), "although the paragraph below and `docs/MIGRATIONS.md` row 122 still describe it as unapplied". The ledger row 122 at the pin says "NOT APPLIED (read live 2026-11-18: no history row ...)" and the amendment at lines 321-330 was written on 2026-11-18 as "written, validated and UNAPPLIED". So between a 2026-11-18 read and the 2026-11-19 read a Production migration landed with no ledger entry, no amendment, and no named approval. Section 5 lists "applying migrations or writing migration history" as an action that always needs explicit owner approval, and Section 8 says each apply is named by version and recorded. The current tree adds that `20261018…_refund_cancelled_paid_orders` (ledger row 123, "NOT APPLIED" at the pin) was also applied live (version `20261119…`, seven minutes after the 05:10 read) and that "those applies were never recorded, so who applied them is not known". I did not read live; both facts come from the file and its current copy.
- Evidence: `CLAUDE.md:306-311` "Read live 2026-11-19 05:10 UTC: 167 history rows, latest `20261118…`, and `20261017…_advisor_fixes` is APPLIED, although the paragraph below and `docs/MIGRATIONS.md` row 122 still describe it as unapplied." `docs/MIGRATIONS.md:1778` "**NOT APPLIED** (read live 2026-11-18: no history row; ...)". `docs/MIGRATIONS.md:1779` "**NOT APPLIED** (written 2026-11-19; no live read made by this change)". Current-tree `CLAUDE.md:342-343`: "those applies were never recorded, so who applied them is not known".
- How to reproduce or confirm: read-only live step: list `supabase_migrations.schema_migrations` rows for the two versions with their statements and creation time; compare with the Supabase project audit log for the actor; ask the owner whether he applied them. Not run here.
- Impact: a Section 5 action with no recorded approval. If an agent applied it, change control was bypassed once; if the owner applied it in the dashboard, the record is merely late. Either way the file's claim that every apply is recorded does not hold for these two, and "unapplied" statements that future sessions trust (lines 321-330) were false when read.
- Confidence: likely (the live drift is stated by the file itself; the actor is unknown)
- Suggested fix: record the actor and approval for both applies from the Supabase audit log; add a rule that an apply is not complete until its ledger row is written, and add a drift check (repository files against live history) to the live-comparison step.
- Live step implied: a read-only history and audit-log read; no write.
- Fixed since the pinned commit: partly. Current `CLAUDE.md:340-343` records the unrecorded applies and the unknown actor; it does not resolve who or on what approval.

### F-GOV-03-S004 Several state statements in a "must be current" file are stale or contradict a neighbour

- Severity: low
- Aspect: Truth of comments and names; dead and duplicate text
- Where: `CLAUDE.md:148`; `CLAUDE.md:192`; `CLAUDE.md:321-330` against `CLAUDE.md:306-311`; `CLAUDE.md:680`; `CLAUDE.md:262` and `CLAUDE.md:1932`
- Effective: yes
- What is wrong: (a) Line 148 says the `EXPO_ACCESS_TOKEN` header code is "not yet deployed or set". Line 145 records `push-dispatch` v10 deployed 2026-11-18 from `0dd6a20`, and `git log` shows the Expo header change (`36cbdb4`, 2026-11-13) is an ancestor of `0dd6a20` (`git merge-base --is-ancestor` true), so the code half was deployed no later than v10. Whether the secret is set is recorded nowhere. (b) The first sentence under Section 8 is headed "Current read-only migration snapshot (2026-08-22)" and says zero files are unapplied, three months stale and labelled current. (c) Lines 321-330 call `advisor_fixes` unapplied while lines 306-311 say it is applied; the file notes the conflict but leaves both. (d) Line 680 says "the current position at the top of this block", but the block is not ordered by date (the 11-11 and 11-13 positions interleave with later amendments), so no paragraph is reliably "the top". (e) Two partial per-file tables (lines 264-280 and 1934-1954) repeat rows with different detail.
- Evidence: `CLAUDE.md:148` "(added 2026-11-12, checklist S03#1; not yet deployed or set)". `CLAUDE.md:145` "`push-dispatch` **v10, deployed 2026-11-18** (from the default branch at `0dd6a20`...". `CLAUDE.md:192` "Current read-only migration snapshot (2026-08-22): **97 repository migration files / 103 live migration-history rows**". `git log --format='%h %ad' -- supabase/functions/push-dispatch/expoHeaders.ts` returns `36cbdb4 2026-11-13`.
- How to reproduce or confirm: the commands in Evidence, plus reading the quoted lines.
- Impact: a reader cannot tell which statement is current without reading the whole file; the Expo item sits on the sequence "deploy, then enable Enhanced Security, or every customer push stops", so a wrong "not deployed" invites a needless production deploy, though the dangerous direction (enabling Enhanced Security first) is still warned against.
- Confidence: confirmed
- Suggested fix: date-stamp each state bullet; keep a single "current position" paragraph and move the rest to the ledger in `docs/MIGRATIONS.md`.
- Live step implied: none (a names-only read of the function secrets would settle whether the token is set).
- Fixed since the pinned commit: partly. Current `CLAUDE.md:160` says the code half is deployed and the secret's state is unknown; `CLAUDE.md:204-206` relabels the 2026-08-22 snapshot as historical; `CLAUDE.md:320-350` adds newest-first current-position paragraphs; (c), (d) and (e) remain.

### F-GOV-03-S005 Section 10 still says "while payment is frozen"

- Severity: low
- Aspect: Truth of comments and names
- Where: `CLAUDE.md:2057` against `CLAUDE.md:56-65`
- Effective: yes
- What is wrong: Section 6 was rewritten on 2026-11-11: the freeze no longer applies to repository work that keeps Moyasar the only provider. Section 10 still reads "Do not use a live online payment/refund as a routine smoke test while payment is frozen." Read literally, with the freeze lifted, the bullet no longer forbids a routine live smoke test. Section 5 still requires approval for "any live payment or refund", so the net control is intact, but the one line that names the rule for tests points to a state that no longer exists. Section 14 was updated in the same rewrite (line 2159), which shows this line was missed.
- Evidence: `CLAUDE.md:2057` "- Do not use a live online payment/refund as a routine smoke test while payment is frozen." `CLAUDE.md:2159` "Tap or Geidea as a current payment provider, or payment as frozen (Moyasar is the provider since 2026-11-11, §6);".
- How to reproduce or confirm: read the two lines.
- Impact: a session asked to "smoke test checkout" could cite the lifted freeze to justify a live payment; Section 5 should still stop it.
- Confidence: confirmed
- Suggested fix: say "Do not use a live online payment or refund as a routine smoke test; any live payment or refund needs approval (Section 5)".
- Live step implied: none.
- Fixed since the pinned commit: no. Current `CLAUDE.md:2102` is unchanged.

### F-GOV-03-S006 Source line citations in the Section 8 "X3" paragraph no longer point at the code they describe

- Severity: low
- Aspect: Truth of comments and names
- Where: `CLAUDE.md:1840-1848`
- Effective: yes
- What is wrong: the paragraph cites `supabase/functions/push-dispatch/index.ts:291` (the `is_admin()` gate), `:487-489` (the broadcast arm), `:325-330` (the order_status arm with its service-role branch) and `:500-504` (the audience filter). The semantic claims are still true. At the pin the lines are 292 and 309 (`callingAdmin` and the `is_admin` call), 505-506 (broadcast arm), 343-347 (order_status arm, `isServiceRoleCall`) and 520-522 (`.eq('promos_enabled', true)`), so every citation is off by 1 to 22 lines. The file elsewhere warns that quoted evidence must be recomputed from the artifact.
- Evidence: `grep -n "callingAdmin\|isServiceRoleCall\|action === 'broadcast'\|promos_enabled" supabase/functions/push-dispatch/index.ts` at the pin gives 292, 309, 343-347, 505-506, 522. Positive control: the same grep finds `promos_enabled` in the header comment at line 27.
- How to reproduce or confirm: the grep above.
- Impact: a reader following a citation lands on unrelated code; the claim that the broadcast arm has no service-role branch still holds (`index.ts:505-520`).
- Confidence: confirmed
- Suggested fix: cite function and branch names rather than line numbers, or pin a commit.
- Live step implied: none.
- Fixed since the pinned commit: no. Current lines (341, 358, 559-560, 392-396, 576) differ again and `CLAUDE.md:1885-1893` still cites the old numbers.

### F-GOV-03-S007 The rules file is 81 percent migration journal, repeats itself, and says so

- Severity: low
- Aspect: Dead and duplicate text; usability of a mandatory document
- Where: `CLAUDE.md:186-2037` (Section 8)
- Effective: yes
- What is wrong: Section 8 spans 1852 of 2291 lines (80.8 percent) and is mostly dated apply records and superseded counts that already live in `docs/MIGRATIONS.md`. The phrase "Name the target by version" appears 29 times, and six paragraphs open "THE COUNT IS BACK TO THE DANGEROUS SHAPE" or a close variant. The file is loaded into every session (PLAN section 0 item 5 estimates about 50,000 tokens), so the few rules that matter most (Section 5, the forbidden commands at line 188, "name the target by version") are diluted by history. The file admits the drift problem itself: line 1018-1022 records that its figure "went stale on 2026-09-16 and this file did not notice", and S002 to S004 show it happened again.
- Evidence: `grep -c "Name the target by version\|name the target by version" CLAUDE.md` returns 29; `grep -n "^## " CLAUDE.md` shows Section 8 from line 186 and Section 9 from line 2038.
- How to reproduce or confirm: the two commands above.
- Impact: slower and less reliable reading by every agent session; each new apply adds another paragraph and another chance of a contradiction.
- Confidence: confirmed
- Suggested fix: keep the rules and one current-position paragraph in `CLAUDE.md` and move the journal to `docs/MIGRATIONS.md`; the remaining lessons can become a short checklist.
- Live step implied: none.
- Fixed since the pinned commit: partly. Current `CLAUDE.md:204` adds a pointer to the newest paragraph, but the file grew to 2336 lines.

### F-GOV-03-S008 The documented test-card exception is a global switch with no code tie to the online-payment switch

- Severity: medium
- Aspect: Money; authorization; control weaker than it reads
- Where: `CLAUDE.md:80`; `supabase/functions/_shared/paymentTestCheckout.ts:21-29`; `supabase/functions/payment-initiate/index.ts:379`, `:441`, `:521`; `supabase/functions/_shared/moyasarVerify.ts:46`
- Effective: unknown (depends on whether the Edge Function secret is set in Production, which I cannot read)
- What is wrong: Section 6 says customer checkout is refused in TEST mode, with one exception: when `PAYMENT_ALLOW_TEST_CHECKOUT` is exactly `true`, a customer can pay a real order with test cards and the order is confirmed. In the pinned code the exception is a single environment read with no customer scope and no check of `app_settings.online_payment_enabled`. The only guard is the sentence "it must be unset before card payments go live". If online payment is turned on while the secret is still set, every customer can place a kitchen-bound, confirmed order paid with a test card. The current file shows online payment on since 2026-11-22 and says "Whether any of them were test-card payments ... was not read" for 19 paid online orders.
- Evidence: `paymentTestCheckout.ts:23-29` `export function allowTestModeCheckout(): boolean { try { return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true'; } catch { return false; } }`. `payment-initiate/index.ts:441` `if (m.mode !== 'live' && !allowTestModeCheckout()) return refuseTestModeCheckout('order', 'configured');`. `CLAUDE.md:80` "...and it **must be unset before card payments go live**".
- How to reproduce or confirm: local only: run `payment-initiate` tests with the env var set and a TEST-mode row; read-only live step: names-only list of Edge Function secrets, and a count of paid online orders whose provider mode was test (aggregate only). Neither run here; cross-reference X03.
- Impact: free food, confirmed and sent to the kitchen, if the secret outlives the test phase; the loss is bounded by orders placed with test cards.
- Confidence: suspected (the code path is confirmed; the live secret state is not)
- Suggested fix: make the exception fail closed in code when `online_payment_enabled` is true or when the order's owner is not on an allow-list, and record the secret's removal as a go-live gate with an owner sign-off.
- Live step implied: a names-only read of secrets, and an owner decision on removing the secret; a code change would need a redeploy of the payment functions (Section 5).
- Fixed since the pinned commit: partly. Current `CLAUDE.md:80` records a narrowing in #513 (merged 2026-11-22, deployed the same day): the order's owner must also be listed in `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS`, fails closed when unset; the coupling to `online_payment_enabled` is not described. I did not read the current function source.
