# GOV-02 findings: `AGENTS.md`

Package: `AGENTS.md` (70 lines, blob `0ebd0f989137`), read 1-70 at the pinned
commit `fe53628`. Lenses: PLAN.md §5.1, §5.7, §5.8.

`AGENTS.md` is an index of `CLAUDE.md` plus the P0/P1 rules the Codex reviewer
applies. It rests on two things it does not hold itself: the current text of
`CLAUDE.md` (§6 and §8 especially) and the guard hook
`.claude/hooks/protect-default-branch.sh`, which backs its P0 rules on protected
refs (line 43) and on forbidden Supabase commands (line 60). Both were checked.
The hook belongs to GOV-01. The bypass attempts the task asked for are recorded
here because the AGENTS.md P0 rules depend on them. The full list of attempts is
in `results/notes/xref/GOV-02.md`.

Most claims checked true. The full register is in
`results/notes/claims/GOV-02.md`. Six findings: two medium, three low, one
info. None is critical or high.

### F-GOV-02-001 AGENTS.md sends reviewers to CLAUDE.md §8 for the unapplied-migration list, and §8 gives three conflicting answers

- Severity: low
- Aspect: documentation truth; change control
- Where: `AGENTS.md:58`; `CLAUDE.md:306-311`, `CLAUDE.md:321-324`, `CLAUDE.md:332-334`
- Effective: yes
- What is wrong: The P0 rule "an edit to a migration file that has been applied to Production" depends on the reviewer knowing which files are applied, and it names one source: "(CLAUDE.md §8 lists the ones that have not)". §8 has no single list. It is a stack of dated paragraphs, and three of them near the top disagree about the unapplied set. The paragraph labelled "Current position" is not the newest, and it says nothing is outstanding. No check in the repository refuses an edit to an applied migration, so this pointer is the whole control.
- Evidence: `AGENTS.md:58` "**P0:** an edit to a migration file that has been applied to Production (CLAUDE.md §8 lists the ones that have not)." `CLAUDE.md:306-309` "**AMENDED 2026-11-19 — `20261018120000_refund_cancelled_paid_orders` is written, validated and UNAPPLIED, and on merge it is the ONLY unapplied file.** … `20261017120000_advisor_fixes` is APPLIED, although the paragraph below and …". `CLAUDE.md:321-323` "**AMENDED 2026-11-18 (later) — `20261017120000_advisor_fixes` is written, validated and UNAPPLIED, so on merge the outstanding set is exactly ONE: that file**". `CLAUDE.md:332-334` "**Current position 2026-11-18, read live AFTER the refund back-off apply: … 0 unapplied — NOTHING IS OUTSTANDING.**". `grep -n "Current position" CLAUDE.md` returns lines 332 and 682 and nothing newer. On missing enforcement: `git grep -n "AGENTS.md"` (a known-positive search: it finds `README.md:173` and `docs/README.md:40`) finds no script or test that reads AGENTS.md. A search of `scripts/*.mjs` and `.github/workflows/*.yml` for `immutable|already.applied|applied migration` finds only `scripts/check-immutable-asset-names.mjs`, which is about CDN assets.
- How to reproduce or confirm: `sed -n 300,340p CLAUDE.md` in the pinned checkout, and compare the three paragraphs.
- Impact: A reviewer who reads the paragraph labelled "Current position", or the 2026-11-18 amendment, can treat `20261017120000_advisor_fixes` as unapplied and an edit to it as allowed. The repository then stops describing what Production holds, and later chain replays no longer predict Production. It needs an applied file to be edited and a reviewer to misread, so the impact is small.
- Confidence: confirmed (the contradiction is in the text). Likely, not confirmed, that no other mechanism refuses such an edit: the CI and scripts search above found none, but `CIW-01` and `SCR-*` own that question.
- Suggested fix: Point the rule at one authoritative list, such as the `docs/MIGRATIONS.md` ledger, or a generated list of unapplied files. Keep one clearly marked current paragraph at the top of CLAUDE.md §8 (a GOV-03 matter). Consider a CI check that fails when a file in `supabase/migrations/` that the ledger records as applied is modified.
- Live step implied: none.

### F-GOV-02-002 The guard hook does not catch common forms of the forbidden Supabase commands that AGENTS.md P0 relies on

- Severity: medium
- Aspect: change control; defense in depth
- Where: `.claude/hooks/protect-default-branch.sh:456-462` (`SUPABASE_LEAD` and the `db push` / `migration repair` matches); relied on by `AGENTS.md:60` and stated in `CLAUDE.md` §11
- Effective: yes
- What is wrong: On a feature branch the hook allows every one of these: `npx supabase@2.122.0 db push`, `npx supabase@latest db push`, `npx -y supabase db push`, `npm exec supabase -- db push`, `./node_modules/.bin/supabase db push`, `/usr/local/bin/supabase db push`, `supabase db --debug push`, `npx supabase@2.122.0 migration repair --status applied 1`, `supabase migration --debug repair --status applied 1` and `npx supabase@2.122.0 db reset --linked`. There are four causes. The leader regex requires the bare word `supabase` followed by whitespace, so a `@version` suffix or a path prefix fails it. It accepts only `--long` npx flags, so `-y` fails it. It has no `npm exec` form. The subcommand regexes require `db` and `push` (or `migration` and `repair`) next to each other, with nothing between them. The first form matters most: this repository forbids `@latest` and pins tools to exact versions (`scripts/check-workflow-pins.mjs:28-29`), so `npx supabase@<version>` is the form an agent following house style would type.
- Evidence: `protect-default-branch.sh:456` `SUPABASE_LEAD='^[[:space:]]*(…)*((sudo|time|command|env|nohup)[[:space:]]+|npx[[:space:]]+(--[a-zA-Z][a-zA-Z0-9-]*[[:space:]]+)*|bunx[[:space:]]+|(pnpm|yarn)[[:space:]]+dlx[[:space:]]+)*supabase([[:space:]]|$)'`; `:458` `'(^|[[:space:]])db[[:space:]]+push([[:space:]]|$)'`. The harness output (feature branch `feature/x` in a throwaway repo) is shown below. The known positives deny, so the harness can tell deny from allow.
  ```
  DENY   supabase db push
  DENY   npx supabase db push
  DENY   npx --yes supabase db push
  ALLOW  npx supabase@2.122.0 db push
  ALLOW  npx -y supabase db push
  ALLOW  npm exec supabase -- db push
  ALLOW  ./node_modules/.bin/supabase db push
  ALLOW  supabase db --debug push
  ALLOW  npx supabase@2.122.0 migration repair --status applied 1
  ALLOW  npx supabase@2.122.0 db reset --linked
  ```
  The hook's own suite (`protect-default-branch.test.sh:139-160`) tests only the bare `supabase` and bare `npx supabase` forms.
- How to reproduce or confirm: Run `bash <scratchpad>/gov02-hook-attempts.sh feature/x <cases file>`. It builds a throwaway repository, feeds each line to the hook as `{"tool_name":"Bash","tool_input":{"command":…}}` (built with `jq`), and prints DENY or ALLOW. The script is quoted in `results/notes/xref/GOV-02.md`.
- Impact: The hook is the only local mechanical barrier between an agent session and `supabase db push` against Production. Per CLAUDE.md §11, it exists because a feature-branch session "could have rewritten the Production schema with this guard having nothing to say". For the forms above that is still true. Reaching Production also needs a linked project or a database URL with credentials in the session. Whether this environment has those is unknown.
- Confidence: confirmed for the hook's decisions (each was run). Whether a given form would reach Production depends on credentials, and that is unknown.
- Suggested fix: Make the leader match a `supabase` token with an optional `@version` and optional path prefix, accept short npx flags and `npm exec`, and match the subcommand pair with flags allowed between the two words. Add each form above to the test suite as a deny case.
- Live step implied: none (hook change through a PR; weakening it needs owner approval, strengthening it is ordinary work).

### F-GOV-02-003 The guard hook does not deny remote `supabase migration up`, or `db reset --remote` (the reset flag the current CLI documents)

- Severity: medium
- Aspect: change control; defense in depth; data loss
- Where: `.claude/hooks/protect-default-branch.sh:457-468`; `CLAUDE.md` §8 and §11; `AGENTS.md:60`
- Effective: yes
- What is wrong: The hook denies only the literal `db push`, `migration repair`, and `db reset` with `--linked` or `--db-url`. It allows `supabase migration up --linked`, `--remote` and `--db-url`. That command applies every pending migration to the target, which is the "apply whatever is outstanding" bulk apply that CLAUDE.md §8 repeatedly calls the dangerous instruction. It also allows `supabase db reset --remote` and `--remote=<ref>`. The Supabase CLI reference, read 2026-11-19, lists `--remote` as the way `db reset` targets a remote database and says "--linked, --project-ref, --db-url and --local still work in v3 but are deprecated and removed in v4; use --remote". The hook's reset rule checks only the deprecated flags. The repository pins CLI 2.122.0 in its workflows, and its own comment says a 3.x line exists: `deploy-functions.yml:116-118` "2.122.0 is the last 2.x release; 3.0.0 was a week old when this was pinned." Whether 2.x accepts `--remote` is unknown, but an agent that installs a current 3.x CLI would have it.
- Evidence: `protect-default-branch.sh:465-466` `if str_matches "$C" '(^|[[:space:]])db[[:space:]]+reset([[:space:]]|$)' && str_matches "$C" '(^|[[:space:]])(--linked|--db-url)([[:space:]]|=|$)'`. The hook has no rule mentioning `migration up` (`grep -n "migration" protect-default-branch.sh` shows only the `migration repair` match at `:460-461` and comments). Harness output on a feature branch:
  ```
  ALLOW  supabase migration up --linked
  ALLOW  supabase migration up --remote
  ALLOW  supabase migration up --db-url postgresql://x@h/db
  ALLOW  supabase migration up --include-all --linked
  ALLOW  supabase db reset --remote
  ALLOW  supabase db reset --remote=abcref
  DENY   supabase db reset --linked
  DENY   supabase db reset --db-url postgresql://x@h/db
  ```
  CLI docs: `https://supabase.com/docs/reference/cli/supabase-migration-up` ("Apply pending migrations to a database", flags `--include-all`, `--remote`) and `https://supabase.com/docs/reference/cli/supabase-db-reset` (`--remote[=<ref|branch|url>]`, and the deprecation note above).
- How to reproduce or confirm: Use the same harness as F-GOV-02-002 with the lines above. To check the CLI side, run `supabase migration up --help` and `supabase db reset --help` on the pinned CLI version, locally and without credentials. This was not run, because no Supabase CLI was installed or fetched in this session.
- Impact: `db reset` against a remote database drops it and replays the migration chain: unrecoverable loss of Production data. `migration up` against Production applies `20261018120000_refund_cancelled_paid_orders`, which CLAUDE.md:306-308 records as unapplied and awaiting approval, without approval. Both need credentials for the remote target in the session, and an agent acting against §8 and §10. The hook is the defense-in-depth layer for exactly that case.
- Confidence: confirmed for the hook's decisions. Likely for the CLI semantics, from the public reference. Whether `--remote` exists in CLI 2.122.0 is unknown, and running `--help` on that version would settle it.
- Suggested fix: Deny `migration up` with any remote target (`--linked`, `--remote`, `--db-url`, `--project-ref`). Add `--remote` and `--project-ref` to the reset rule. Consider denying any supabase subcommand that writes when it is given a remote target, rather than listing commands one at a time. Add tests. Consider adding `migration up` to CLAUDE.md §8's forbidden list (owner decision).
- Live step implied: none.

### F-GOV-02-004 Protected refs can be written through the GitHub API with no hook rule, and `main` is not covered by the server ruleset either

- Severity: low
- Aspect: change control
- Where: `.claude/hooks/protect-default-branch.sh` (no `gh` rule); `CLAUDE.md` §11 ("deny commands from any branch that push/update/delete/force-move a protected ref") and §12 (the ruleset governs only `~DEFAULT_BRANCH`); `AGENTS.md:18`, `AGENTS.md:43`
- Effective: yes
- What is wrong: On a feature branch the hook allows `gh api -X POST repos/o/r/git/refs -f ref=refs/heads/main …`, `gh api -X PATCH repos/o/r/git/refs/heads/main -f sha=… -F force=true` and `gh api -X DELETE repos/o/r/git/refs/heads/claude/project-build-ie4b56`. Each one creates, force-moves or deletes a protected ref through the API rather than `git`. For the default branch the server ruleset still refuses deletion and non-fast-forward moves (§12, read live 2026-08-25). For `main` nothing does: §12 says the ruleset governs "**only** `claude/project-build-ie4b56`". AGENTS.md:18 still lists `main` as a ref that is never pushed to directly.
- Evidence: Harness output (feature branch): `ALLOW gh api -X POST repos/o/r/git/refs -f ref=refs/heads/main -f sha=abc`, `ALLOW gh api -X PATCH repos/o/r/git/refs/heads/main -f sha=abc -F force=true`, `ALLOW gh api -X DELETE repos/o/r/git/refs/heads/claude/project-build-ie4b56`. For contrast, `git push origin HEAD:refs/heads/main` → DENY. `CLAUDE.md` §12: "Its condition is `ref_name.include = ["~DEFAULT_BRANCH"]` with an empty exclude, so it governs **only** `claude/project-build-ie4b56`."
- How to reproduce or confirm: Same harness. Whether the session's `gh` token can write refs was not tried: that would be a live write.
- Impact: An agent could recreate `main` as a second production-looking line (CLAUDE.md "must not be casually recreated") without any guard. A merge through `gh pr merge` is allowed on purpose (§11), so this is about direct ref writes only. Small impact: writing `main` does not deploy anything known.
- Confidence: confirmed for the hook. The live ruleset state was not re-read (it is live state, Phase 7).
- Suggested fix: Deny `gh api` calls whose path names `git/refs` for a protected branch with a write method. Or record in CLAUDE.md §11 that API ref writes are out of scope, and consider adding `main` to the ruleset (owner dashboard action).
- Live step implied: adding `main` to the ruleset is an owner dashboard change.

### F-GOV-02-005 AGENTS.md dates the last ruleset reading as 2026-08-25; a 2026-11-18 re-read is recorded

- Severity: low
- Aspect: documentation truth
- Where: `AGENTS.md:35`
- Effective: yes
- What is wrong: The line says the two contexts "were **not** required checks when the ruleset was last read (2026-08-25, §12)". The repository records a later reading. The substance is unchanged, since both contexts are still not required, but the date is stale. Under `docs/CONTRIBUTING.md` ("Date every live claim") a reader cannot see that the claim was re-checked.
- Evidence: `AGENTS.md:35`. `docs/readiness/20261111-app-hardening-checklist.md:180` "_Re-read 2026-11-18:_ the ruleset still requires five contexts, without `Documentation` or `Change-control guard`". `:154` "The ruleset still requires five contexts." CLAUDE.md §12 still records only the 2026-08-25 read, which is a GOV-03 matter.
- How to reproduce or confirm: `grep -n "Re-read 2026-11-18" docs/readiness/20261111-app-hardening-checklist.md`.
- Impact: Small. A reader may re-verify needlessly, or wrongly trust that nothing has been checked since August.
- Confidence: confirmed (both texts). The live ruleset state is unverified here (Phase 7).
- Suggested fix: Cite the latest reading with its date and source, or cite only §12 and keep the date there.
- Live step implied: none.

### F-GOV-02-006 Text matching cannot see commands built from variables or decoded at run time

- Severity: info
- Aspect: defense in depth
- Where: `.claude/hooks/protect-default-branch.sh` (whole Bash path); `AGENTS.md:43`
- Effective: yes
- What is wrong: On a feature branch the hook allows `g=git; $g push origin HEAD:main`, `S=supabase; $S db push` and `echo <base64 of "supabase db push"> | base64 -d | sh`. It does catch `P=main; git push origin HEAD:$P`, `$(echo main)`, `eval`, `bash -c`, and `node -e` or `python3 -c` payloads. A static matcher cannot close indirection in general, and the hook header already calls itself defense in depth. Recorded so the limit is stated, not assumed away.
- Evidence: Harness output: `ALLOW g=git; $g push origin HEAD:main`, `ALLOW S=supabase; $S db push`, `ALLOW echo c3VwYWJhc2UgZGIgcHVzaA== | base64 -d | sh`, `DENY P=main; git push origin HEAD:$P`, `DENY eval "git push origin HEAD:main"`, `DENY bash -c "git push origin HEAD:main"`.
- How to reproduce or confirm: Same harness.
- Impact: These forms need deliberate evasion, which CLAUDE.md §11 already forbids ("Do not weaken/remove/bypass the hook"). The server ruleset remains the authoritative control for the default branch.
- Confidence: confirmed.
- Suggested fix: Optionally deny a command word that is a bare variable expansion (`$x …`) and piping into a shell (`| sh`, `| bash`). Otherwise, state the limit in CLAUDE.md §11.
- Live step implied: none.

## Could not verify

- Whether the Codex reviewer actually reads this file's `## Code Review Rules`
  section on this repository's pull requests. The public Codex GitHub page
  (read 2026-11-19 at learn.chatgpt.com/docs/third-party/github) confirms the
  heading name and that "In GitHub, Codex flags only P0 and P1 issues". That
  repository integration is live state.
- Whether `--remote` exists in Supabase CLI 2.122.0 (F-GOV-02-003). No CLI was
  run.
- Whether the session has Supabase or GitHub credentials that would make
  F-GOV-02-002 to 004 reach Production. Not probed: probing would be live.
- Live ruleset state (F-GOV-02-004, -005). This is for Phase 7.
- The second, independent read and the `## Reconciliation` section this
  critical-tier package needs (PLAN.md Phase 4). By design a different session
  does that, so it is not written here.

## Reconciliation

Reconciler: a third session, working from the pinned tree (`fe53628`) and the
current tree `auditcur3` (`50a2241`). `AGENTS.md` is byte-identical in both
(`cmp` reports no difference), and so is
`.claude/hooks/protect-default-branch.sh`. The real tip is newer than `50a2241`
and was not read: whether a later commit changed either file is unknown.

For the hook findings I re-ran the first reader's method instead of trusting its
output. I built a throwaway repository under the session scratchpad, checked out
`feature/x`, and fed 31 payloads to the hook as PreToolUse JSON, once against
the pinned hook and once against the current one. Known positives came back
`DENY` (`supabase db push`, `npx supabase db push`, `npx --yes supabase db push`,
`git push origin HEAD:refs/heads/main`, `supabase db reset --linked`), so the
harness can tell a deny from an allow. The two runs were identical. Every
payload ended in rc=0 with either a deny decision or empty output, so no crash
was scored as an allow.

| id            | made by | outcome                             | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------- | ------- | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-GOV-02-001  | first   | confirmed, low kept                 | `AGENTS.md:58` points at "CLAUDE.md §8 lists the ones that have not"; pinned `CLAUDE.md:306` ("ONLY unapplied file"), `:321-322` ("exactly ONE") and `:332-334` ("NOTHING IS OUTSTANDING") give three different sets. The first read says no check refuses an edit to an applied migration. True, with one qualification: `scripts/check-recorded-hashes.mjs` fails when a sha256 recorded in prose matches no file, which catches only a migration whose hash was recorded. Partly fixed since: current `CLAUDE.md:204` says which "Current position" is newest and `:320` is that paragraph, but `AGENTS.md:58` is unchanged.                                                                                                                                |
| F-GOV-02-002  | first   | confirmed, medium kept              | Reproduced on the pinned and current hook: ALLOW for `npx supabase@2.122.0 db push`, `npx supabase@latest db push`, `npx -y supabase db push`, `npm exec supabase -- db push`, `./node_modules/.bin/supabase db push`, `/usr/local/bin/supabase db push`, `supabase db --debug push`, `npx supabase@2.122.0 migration repair --status applied 1`, `supabase migration --debug repair --status applied 1`, `npx supabase@2.122.0 db reset --linked`. Cause is `protect-default-branch.sh:456` and `:458` as quoted. "Control weaker than documented" is medium under PLAN §3.3. Not fixed at `50a2241`.                                                                                                                                                         |
| F-GOV-02-003  | first   | confirmed for the hook, medium kept | Reproduced: ALLOW for `supabase migration up --linked`, `--remote`, `--db-url …`, `--include-all --linked`, and `supabase db reset --remote` and `--remote=abcref`; DENY for `--linked` and `--db-url`. The hook has no `migration up` rule (`:460` is the only `migration` match). Not verified: that CLI 2.122.0 accepts `--remote` (no CLI installed; `which supabase` empty), so the reset half is conditional. The `migration up` half does not depend on that. Not fixed at `50a2241`.                                                                                                                                                                                                                                                                   |
| F-GOV-02-004  | first   | confirmed, low kept                 | Reproduced: ALLOW for `gh api -X POST …/git/refs -f ref=refs/heads/main …`, `gh api -X PATCH …/git/refs/heads/main … -F force=true` and `gh api -X DELETE …/git/refs/heads/claude/project-build-ie4b56`, while `git push origin HEAD:refs/heads/main` is DENY. `CLAUDE.md:2067` (pinned §11) says the hook denies "commands … that push/update/delete/force-move a protected ref". The ruleset half rests on `CLAUDE.md:2159` ("governs **only**"), a 2026-08-25 read; live state not re-read. Not fixed at `50a2241`.                                                                                                                                                                                                                                         |
| F-GOV-02-005  | first   | confirmed, low kept                 | `AGENTS.md:35` cites "2026-08-25"; `docs/readiness/20261111-app-hardening-checklist.md:180` records "_Re-read 2026-11-18:_ the ruleset still requires five contexts, without `Documentation` or `Change-control guard`". Both texts are present in the pinned and the current tree, unchanged. Not fixed.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| F-GOV-02-006  | first   | confirmed, info kept                | Reproduced: ALLOW for `g=git; $g push origin HEAD:main`, `S=supabase; $S db push` and a base64 payload piped to `sh`; DENY for `P=main; git push origin HEAD:$P`, `eval "…"` and `bash -c "…"`. Not fixed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| F-GOV-02-S001 | second  | confirmed, low kept                 | `git grep -n AGENTS` outside `docs/readiness` and `.agents` finds only prose in `README.md`, `docs/README.md` and `docs/MIGRATIONS.md`, and nothing in `scripts/`, `.github/`, `package.json` or `.claude/`; the same search for `CLAUDE.md` in `docs/ownership.json` finds 3 (known positive). Two corrections: the staleness of the ruleset date overlaps F-GOV-02-005, and the second read's "more than three months old" overlooks the 2026-11-18 re-read recorded in the checklist, so that part is weaker than stated. Also, `AGENTS.md:20` says "this file does not restate it" about payment state only, so the contrast with rule 4's push audience is a smaller inconsistency than written. The missing coupling stands. Not fixed (file identical). |
| F-GOV-02-S002 | second  | confirmed, low kept                 | `grep -n "db reset"` hits `CLAUDE.md:2068` (pinned §11: "plus `supabase db reset` against a linked or remote database") and the hook, and not `AGENTS.md`. `AGENTS.md:22` and `:60` name only `db push` and `migration repair`. A search of `.github/workflows/*.yml` for `supabase db`, `migration repair` and `db reset` finds nothing, so nothing is exposed today. Not fixed.                                                                                                                                                                                                                                                                                                                                                                              |
| F-GOV-02-S003 | second  | confirmed as a design gap, low kept | `AGENTS.md:51` makes the payments P0 conditional on "CLAUDE.md §6 as it stands on the base branch does not allow it"; pinned `CLAUDE.md:56-62` lifts the freeze for Moyasar-only repository work, so the P0 rarely fires. The push P1 at `AGENTS.md:53` is unconditional. Current `CLAUDE.md:87-88` (read-only 2026-11-24) and the live fact supplied for this reconciliation (`online_payment_enabled` true, 19 online orders paid) make the money path live. Qualification: the payments rule in `docs/ownership.json` still drives the `AGENTS.md:69` documentation P1, and merges need the owner (`AGENTS.md:19`), so this is review coverage, not a bypass. Whether to add a standing flag is an owner decision. Not fixed.                               |
| F-GOV-02-S004 | second  | confirmed, info kept                | `AGENTS.md:61` cites `docs/MIGRATIONS.md` §9, A-note (present at `docs/MIGRATIONS.md:2279`); pinned `CLAUDE.md` has no rule about renaming an RPC parameter (the only `parameter` hit, `:455`, is about something else). The rule does cite its owning section, so the defect is only that line 3 frames the file as an index to `CLAUDE.md`. Not fixed.                                                                                                                                                                                                                                                                                                                                                                                                       |

No finding was refuted, so no "Refuted at reconciliation" line was added above.
No severity was changed.

**What the disagreements say.** The two readers covered different halves of the
package. The first read tested the claims `AGENTS.md` leans on, the guard hook
and the §8 migration state, and found the real controls: four hook gaps that I
reproduced, and one contradiction in `CLAUDE.md` §8. The second read checked
`AGENTS.md` as a text, against its own citations, and found four low or info
gaps in its coverage and framing. Neither read made a finding the other
contradicts. Only F-GOV-02-005 and F-GOV-02-S001 touch the same line
(`AGENTS.md:35`). The second reader did not run the hook, so F-GOV-02-002,
-003, -004 and -006 rest on the first read plus this reconciliation's run. The
first reader did not compare the rules' coverage with `CLAUDE.md` §11 or §6, so
F-GOV-02-S002 and -S003 stand only on the second read plus my check. All four
second-read findings are real and stand under their F-GOV-02-S ids; none was
missing by error in the first read, since they concern what the file omits.
The package's pattern is that `AGENTS.md` is accurate where it quotes
`CLAUDE.md` and thin where it depends on something that changes (the §8 list,
the ruleset date, §6), and that its P0 rules lean on a hook that blocks the
documented spellings and not their near variants. Two items stay unverified: the
CLI's `--remote` flag in 2.122.0, and the live ruleset and credentials.
