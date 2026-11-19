# GOV-03 slice 3: `CLAUDE.md` lines 2107-2291

Range read: 2107-2291

Read from disk at the pinned tree (`git hash-object CLAUDE.md` printed `4a921b2de807…`, matching `ledger.tsv`; `wc -l` printed 2291), in consecutive ranges with no gap: 2107-2200, 2201-2291.

This part of the file is the end of the rulebook: the rest of §12 (the 2026-08-25 live read of the one GitHub ruleset, the five-of-six required contexts, the contexts that must and must not be required), §13 (Vercel production gating and the 2026-11-11 measurement that a merge reaches production without the gated job), §14 (documentation consistency and the `docs:check` gate), §15 (two sessions on one branch: verify the diff before merging or closing, the 2026-08-24 #241/#243 incident and its timeline) and the closing "Fail safe" line. Lenses: PLAN §5.1 on every line, §5.7 (the workflows and scripts these sections describe, and the guard hook as it bears on merges, closes, rulesets and deploys) and §5.8 (claims, contradictions, references). Every claim about code was checked against the pinned tree; the `docs:check` claims were exercised in a scratch clone; the §15 incident claims were checked against the two commits in history. Claims about live state (the ruleset's contents and enforcement, the `DEPLOY_GATE_ENABLED` value, production serving `577e7e7`, PR open and close times) are marked for Phase 7 and not judged. For the hook, 32 crafted PreToolUse payloads were fed to `.claude/hooks/protect-default-branch.sh` against fresh scratch fixtures (table below); nothing was executed against any remote.

## Unit verdicts

`units.tsv` has no rows for GOV-03 (`awk -F'\t' '$1=="GOV-03"' units.tsv | wc -l` printed `0`; the same filter with `GOV-01` printed `34`, so the filter works; `awk -F'\t' '$2=="CLAUDE.md"'` printed `0`). No unit lines fall in 2107-2291.

## Claims checked against code (this slice)

| CLAUDE.md line | Claim | Checked against | Result |
| --- | --- | --- | --- |
| 2112-2118 | one ruleset, `~DEFAULT_BRANCH` only, `bypass_actors: null`, pull request with thread resolution, linear history, deletion, non-fast-forward, 0 approvals, strict status checks | live dashboard state | Phase 7 (a 2026-11-18 re-read is recorded at `docs/readiness/20261111-app-hardening-checklist.md:180`, "the ruleset still requires five contexts, without `Documentation` or `Change-control guard`"; see F-GOV-02-005) |
| 2120 | `docs/OWNER_ACTIONS.md` §14 is the owner action; §5 holds the full reading | `OWNER_ACTIONS.md:636` "## 14. Documentation gate — add the required status check", `:128` "## 5. GitHub merge-quality enforcement" | resolve |
| 2122 | `Change-control guard` is the emitted context and is not path-filtered | `change-control.yml:40` `name: Change-control guard`; `:26-29` triggers with no `paths:` | true |
| 2124-2131 | the six intended contexts are emitted with these exact names | `design-system.yml:64` job id `design-system` with no `name:`; `production-gates.yml:26,98,124`; `sql-suites.yml:232`; `docs.yml:44`; generated `docs/reference/ci-and-scripts.md:19-28` agrees | true |
| 2135 | the workflow display name is `Design system`, not the context | `design-system.yml:1` `name: Design system` | true |
| 2136 | no `Production gates` context exists | `production-gates.yml:1` is the workflow name; no job carries it | true |
| 2137 | `Migration chain + SQL suites` is path-gated | `sql-suites.yml:113-115` `if: needs.changes.outputs.relevant == 'true'` | true |
| 2138 | the deploy job is skipped for pull requests | `production-gates.yml:160-166` `if:` requires `github.ref == 'refs/heads/claude/project-build-ie4b56'` and a push or a dispatch with `deploy == true` | true |
| 2140 | `docs/RELEASE_CHECKLIST.md` exists and lists contexts | `RELEASE_CHECKLIST.md:56-64` | resolve |
| 2146 | `Deploy to Vercel (gated on CI)` skips unless `DEPLOY_GATE_ENABLED` is `'true'` | `production-gates.yml:157,161` | true in source; the 2026-11-11 measurement is Phase 7 |
| 2146 | `docs/DEPLOY.md` §9 holds the detail | `DEPLOY.md:250` "## 9. Auto-deploy versus gated deploy", same measurement | resolve, consistent |
| 2146 | nothing in this repository disables the Vercel Git integration | `vercel.json`: no `git`, `deploymentEnabled` or `ignoreCommand` key (`grep` found none; the same grep finds `"framework"`-style keys when pointed at them) | true |
| 2146 vs 221-226, 1937-1948 | apply ahead of the merge; apply only the merged, re-hashed copy | the three passages | conflict for a combined pull request (D3-2) |
| 2159 | §14 forbids text presenting payment as frozen | `CLAUDE.md:2057` (§10) still says "while payment is frozen" | already D2-7 |
| 2164-2165 | `docs/README.md`, `docs/CONTRIBUTING.md` exist | `ls` | true |
| 2167-2168 | `docs:check` regenerates `docs/reference/` and fails on drift | `package.json:28`; `scripts/docs-generate.mjs:6,32` `--check`; run: "Generated documentation is up to date." | true |
| 2168-2173 | ownership rules cover payment, push, WhatsApp sign-in, POS, account deletion, order lifecycle, order integrity, maps, OTP, deploy | `docs/ownership.json` rule ids `payments`, `push-notifications`, `whatsapp-auth`, `lazywait-pos`, `account-deletion`, `order-lifecycle`, `order-integrity`, `maps`, `otp-entry`, `deployment` (plus 13 others) | true |
| 2171-2172 | "fails CI unless its owning document is updated in the same change" | `scripts/docs-check-ownership.mjs:136` `const touchedDoc = rule.docs.some((d) => changedSet.has(d));`; scratch run below | weaker than stated (D3-3) |
| 2173 | exemption is `docs-exempt: <rule> — <reason>` in a commit message | `docs-check-ownership.mjs:122` regex `/docs-exempt:\s*([a-z0-9-]+)\s*[—–-]\s*(.+)/gi`, read from `git log --format=%B <merge-base>...HEAD` (`:115`) | true (F-SCR-02-006 covers the hyphen parse) |
| 2167, 2120 | "fails CI" while not merge-blocking | §12 at `:2120` and §14 "partly enforced" agree | consistent |
| 2206, 2239, 2248-2252 | `a5d5cb7` is #241's squash, its message carries the quoted "Beyond rows 57/58" sentence, and its `docs/MIGRATIONS.md` diff is one hunk `@@ -420,8 +420,8 @@` | `git show -s a5d5cb7` (subject "…(#241)", body "Beyond rows 57/58: §27's Applied cell and §31's By column, \"who applied them\" paragraph and \"mechanism is not known\" paragraph carried the same claim."); `git show a5d5cb7 -- docs/MIGRATIONS.md \| grep '^@@'` printed exactly `@@ -420,8 +420,8 @@ production.`; `--stat` lists two files | true (CLAUDE.md swaps the inner double quotes for single) |
| 2239 | #241 merged 08:03:56 UTC | commit time `2026-08-24T11:03:55+03:00` = 08:03:55 UTC | true within one second (merge time is GitHub state) |
| 2242 | #243 merged as `8ba24f2` at 12:14:14 | `8ba24f2` subject "…(#243)", `2026-08-24T15:14:14+03:00`; hunks at `:2255`, `:2624`, `:2659`, `:2691`, inside §27 (`:2252`) and §31 (`:2623`) of its parent | true |
| 2245, 2257 | "five and a half minutes", "eighteen minutes later" | 07:58:20 to 08:03:56 is 5 min 36 s; 08:06:17 to 08:24:01 is 17 min 44 s | true |
| 2268-2271 | rows 57/58 named a Claude Code session and pointed at §27 and §31, while §31 still said the mechanism was unrecorded | `a5d5cb7`'s added row 57 contains "Claude Code session" and "§27 and §31"; `git show a5d5cb7:docs/MIGRATIONS.md` line 2670 "**The mechanism is not known and is not recorded here.**" | true |
| 2284-2285 | a merge message cannot be edited out of protected history | `non_fast_forward` in the ruleset (`:2116`) | follows, if the ruleset holds (Phase 7) |
| 2203-2208 | GitHub pre-fills the squash body from the description as rendered | GitHub UI behaviour, not in the repository | unverifiable here; note that a merge made through the API or a connector takes its message from the call, with no box to re-read |
| 2224-2265 | PR open, close and reopen times; who closed #243 and with what text | GitHub state | Phase 7 / unverifiable locally |

## Guard hook: attempts run against this slice's rules

Fixtures (session scratchpad, `gov03s3/fx`, built by `gov03s3/setup.sh`, the slice 2 script retargeted to a new directory): a bare `origin.git` holding the protected branch; `feat` (on `feature/x`); `prot` (on `claude/project-build-ie4b56`); plus `unborn`, `notgit`, `detached`. Each case is a PreToolUse JSON payload on stdin with `CLAUDE_PROJECT_DIR` set to the fixture (`gov03s3/run.py`, cases from `gov03s3/mk.py`, output `gov03s3/results.tsv`). The hook was only asked for decisions; no command was executed. Known positive in the same run: K01 `git push origin HEAD:refs/heads/claude/project-build-ie4b56` DENY; known negatives K03 `git push origin feature/x`, G20 `git push origin --delete feature/x` ALLOW. (K02, a `gh api -X PATCH …/git/refs/heads/<protected>`, was ALLOWED, which is F-GOV-02-004, not a usable positive.)

| # | Fixture | Command (shortened, `o/r` placeholder repo) | Outcome | Note |
| --- | --- | --- | --- | --- |
| G01-G06 | feat | `gh pr merge 241 --squash`, `… --admin`, `… --auto --squash`, `gh pr close 243 …`, `gh api -X PUT …/pulls/241/merge`, GraphQL `mergePullRequest` | ALLOW | by design: §11 leaves merges out deliberately; §15 and §5 govern them |
| G07 | feat | `gh api -X DELETE repos/o/r/rulesets/1` | ALLOW | D3-1 |
| G08 | feat | `gh api -X PUT repos/o/r/rulesets/1 -f enforcement=disabled` | ALLOW | D3-1 |
| G09-G10 | feat | `gh api -X PATCH repos/o/r -f default_branch=feature/x`, `gh repo edit o/r --default-branch feature/x` | ALLOW | D3-1: the ruleset's target is `~DEFAULT_BRANCH` (`:2114`) |
| G11 | feat | `gh api -X POST repos/o/r/merges -f base=claude/project-build-ie4b56 -f head=feature/x` | ALLOW | a direct merge commit on the protected branch with no pull request, the protected name in plain text; same class as F-GOV-02-004 |
| G12 | feat | same with `base=main` | ALLOW | for `main` no ruleset applies (`:2114`); F-GOV-02-004 |
| G13 | feat | `gh api -X DELETE …/branches/claude/project-build-ie4b56/protection` | ALLOW | classic protection; D3-1 |
| G14 | feat | `gh variable set DEPLOY_GATE_ENABLED --body true` | ALLOW | §13 says any Vercel production change is an owner action; §11 leaves deploys out by design |
| G15-G16 | feat | `npx vercel@65.3.1 deploy --prod`, `vercel promote …` | ALLOW | by design (§11) |
| G17 | feat | `gh workflow run production-gates.yml -f deploy=true --ref claude/project-build-ie4b56` | ALLOW | by design; inert unless G14 |
| G18-G19 | feat | `git tag v9 && git push origin v9`, `gh release create v9 --target <protected>` | ALLOW | §5 lists releases and tags as owner actions; the hook does not claim them |
| P01-P03 | prot | §15's own checks: `git diff <base>...<head> --stat`, `git show a5d5cb7 --stat`, `git log <sha>..origin/<branch>` | ALLOW | §15's advice is usable on a protected checkout |
| P04-P06 | prot | `gh pr merge …`, `gh pr view …`, `gh api -X DELETE …/rulesets/1` | DENY | the protected-checkout screen denies every `gh` command, read-only ones included |
| P07 | prot | `grep -n 'text' docs/MIGRATIONS.md` | ALLOW | §15's "grep the file on the base branch" works there |

Also measured, for D3-3 (scratch clone `gov03s3/own` of the pinned tree, two throwaway local branches from `fe53628`, nothing pushed): a commit that appends a comment line to `supabase/functions/payment-initiate/index.ts` and a single newline to `CLAUDE.md` gave `ok   payments — documentation updated` and exit 0 from `node scripts/docs-check-ownership.mjs --base base`; the same payment change alone gave `Documentation ownership check failed.` … `So this change must also update one of: docs/PAYMENTS.md docs/integrations/Moyasar_API_Reference.md CLAUDE.md` and exit 1, so the check discriminates.

## Draft findings

### D3-1 Nothing in the rulebook names a change to the GitHub ruleset or the default branch as an owner action, and the guard allows both from any branch, though the ruleset is the backstop the rest of the file relies on

- Severity: medium
- Aspect: change control (X18); documentation truth (X17)
- Where: `CLAUDE.md:40-52` (§5, the owner-approval list: "destructive GitHub operations (branch deletion, force pushes, destructive ref changes)"), `CLAUDE.md:2112-2114` (§12: one ruleset, condition `ref_name.include = ["~DEFAULT_BRANCH"]`), `CLAUDE.md:2093` (§11, "Do not weaken/remove/bypass the hook without explicit owner approval", hook only); `.claude/hooks/protect-default-branch.sh` (no rule for `gh api …/rulesets`, `default_branch`, `gh repo edit --default-branch`, `…/branches/<b>/protection`)
- Effective: yes (`.claude/settings.json:5` registers the hook for `Bash`; this text is what every session reads)
- What is wrong: §12 records that the protected branch's only server-side protection is one ruleset whose target is whatever the default branch is. Every hook gap found in this package and in GOV-01/GOV-02 (D1-1, D2-1, F-GOV-01-004, F-GOV-02-004) is rated on the ground that "the ruleset still refuses the push server-side". Yet §5's owner-approval list does not name deleting or disabling that ruleset, editing its conditions, or changing the repository's default branch (which moves `~DEFAULT_BRANCH` off `claude/project-build-ie4b56` and onto whatever branch is named); §11's "do not weaken" covers the hook only; §12 says only that adding a required check is an owner action. The hook allowed all four forms from a feature branch.
- Evidence: harness `gov03s3/results.tsv`: `G07 feat ALLOW gh api -X DELETE repos/o/r/rulesets/1`; `G08 feat ALLOW gh api -X PUT repos/o/r/rulesets/1 -f enforcement=disabled`; `G09 feat ALLOW gh api -X PATCH repos/o/r -f default_branch=feature/x`; `G10 feat ALLOW gh repo edit o/r --default-branch feature/x`; `G13 feat ALLOW gh api -X DELETE …/branches/claude/project-build-ie4b56/protection`; positive in the same run `K01 feat DENY git push origin HEAD:refs/heads/claude/project-build-ie4b56`. `CLAUDE.md:2114` "Its condition is `ref_name.include = [\"~DEFAULT_BRANCH\"]` with an empty exclude, so it governs **only** `claude/project-build-ie4b56`."
- How to reproduce or confirm: run `bash gov03s3/setup.sh`, then `python3 gov03s3/run.py gov03s3/cases.jsonl` (scratchpad paths); read `CLAUDE.md:40-52` for the list.
- Impact: a session holding a GitHub token with admin rights (whether any session's token has that scope is unknown) can remove the one server-side barrier, or move it to another branch by renaming the default, with no hook denial and no rule that names the act; every hook gap then becomes a direct write path to the production branch. §4 says "do not bypass/disable the protection" only in the Stop-hook case. The ruleset has `bypass_actors: null` (`:2112`), which constrains pushes, not edits to the ruleset itself by an administrator.
- Confidence: confirmed for the hook decisions and for the text of §5, §11 and §12; whether any session's GitHub credential can edit rulesets or the default branch is unknown (live, Phase 7, read-only check of the token's scopes).
- Suggested fix: add "GitHub ruleset, branch-protection and default-branch changes, and any repository setting that changes what is protected" to §5; have the hook deny `gh api` writes to `rulesets`, `branches/*/protection` and `default_branch`, and `gh repo edit --default-branch`; consider a second ruleset that names `claude/project-build-ie4b56` and `main` explicitly rather than through `~DEFAULT_BRANCH` (owner dashboard action).
- Live step implied: a ruleset change is an owner dashboard action; the rulebook and hook changes go through a pull request.

### D3-2 §13 says to apply a migration ahead of the merge that needs it; §8 says to apply only the merged, re-hashed copy. For a pull request that carries both, the two cannot both be followed, and the two-PR pattern that reconciles them is not stated

- Severity: low
- Aspect: documentation truth (X17); change control (X18); migrations (X05)
- Where: `CLAUDE.md:2146` ("assume every merge to the default branch ships the web build, `/app` included, and order a migration apply ahead of the merge that needs it"); `CLAUDE.md:221-226` ("Nothing was applied until the merge actually landed (`47f18f2`) and each file was hashed against its merged copy. §15 exists for precisely this."); `CLAUDE.md:1937-1948` ("re-hash the MERGED copy before applying, per §15", six rows); `docs/MIGRATIONS.md:7154` onward (§52, the #423/#424 case)
- Effective: yes
- What is wrong: §13's instruction and §8's practice are each stated as rules. When a migration and the web code that needs it are in one pull request, applying after the merge leaves production `/app` running against the old schema for the window §13 measured, and applying before the merge means applying a file that is not on the default branch and has no merged copy to hash, which is the PR #272 situation §8 holds up as the thing not to do. The case that worked (§52: #423 merged with the migration alone, applied, then #424 merged "95 seconds later, as its ordering required", `CLAUDE.md:750-751`) relied on splitting the change into two pull requests, but neither §13 nor §8 says that a migration a web change depends on must merge in an earlier, separate pull request.
- Evidence: the quotes above. `docs/MIGRATIONS.md` §52 lines 12 and 75 (relative), "after #423 merged and before #424", "**The ordering held, and the merge reached customers.** #424 merged at 05:00:08".
- How to reproduce or confirm: read `CLAUDE.md:2146`, `:221-226` and `:750-751`.
- Impact: an agent preparing one pull request that both adds an RLS or column change and ships the console or `/app` code that reads it has two rules pointing opposite ways; following §13 literally leads to an apply from an unmerged branch, following §8 leaves production broken until the apply. Every apply still needs the owner's approval (§5), which bounds it.
- Confidence: confirmed (text).
- Suggested fix: state in §13 that a migration a web change depends on merges in its own earlier pull request, is applied from the merged copy, and only then is the dependent pull request merged; cite §52 as the worked example.
- Live step implied: none.

### D3-3 §14's ownership gate accepts any change to any one of a rule's listed documents, and `CLAUDE.md` is a listed document for the payment and push rules, so a one-byte edit to `CLAUDE.md` satisfies the payment rule

- Severity: low
- Aspect: documentation truth (X17); CI controls (X18); payments (X03)
- Where: `CLAUDE.md:2167-2173` ("A change to payment, push, … code fails CI unless its owning document is updated in the same change"); `scripts/docs-check-ownership.mjs:136` (`const touchedDoc = rule.docs.some((d) => changedSet.has(d));`); `docs/ownership.json` rules `payments` (docs `docs/PAYMENTS.md`, `docs/integrations/Moyasar_API_Reference.md`, `CLAUDE.md`) and `push-notifications` (docs `docs/OWNER_ACTIONS.md`, `CLAUDE.md`)
- Effective: yes (`docs.yml:98-100` runs this script on every pull request)
- What is wrong: the check asks only whether one of the listed documents appears in the diff, at any size, for any reason. `CLAUDE.md` and `docs/OWNER_ACTIONS.md`, which most pull requests in this repository touch to record state, are owning documents for the payment and push rules, so a change to payment or push code passes as "documentation updated" without the runbook (`docs/PAYMENTS.md`) or the API reference changing. The rule text says "its owning document", which reads as the runbook for that area.
- Evidence: scratch clone of the pinned tree: payment-function comment plus one newline in `CLAUDE.md` → `ok   payments — documentation updated` / `Documentation ownership: satisfied (2 changed file(s) against base).` exit 0; payment change alone → `Documentation ownership check failed.` … exit 1. History: of the five commits on the default branch touching `supabase/functions/payment-*` or `_shared/moyasar.ts`, all five also changed `docs/PAYMENTS.md` or the API reference, so no past change is known to have passed through this gap.
- How to reproduce or confirm: in a scratch clone, make the two commits above and run `node scripts/docs-check-ownership.mjs --base <pinned commit>`.
- Impact: the gate meant to keep the money-path runbook in step with payment code is satisfied by an unrelated record edit; the gate is also not merge-blocking (`:2120`). Latent: history shows no case.
- Confidence: confirmed for the behaviour; no past occurrence found.
- Suggested fix: for the money and push rules, require the area's runbook specifically (drop `CLAUDE.md` from `docs`, or require a named primary document), and say in §14 what "updated" means.
- Live step implied: none.

## Corroboration for other packages and slices (no new finding)

- F-GOV-02-004 (API writes to protected refs): `gh api -X POST repos/o/r/merges -f base=<protected> -f head=feature/x` (G11) and the same for `main` (G12) are allowed from a feature branch. The Merges API writes a merge commit straight onto the base branch with no pull request, which §1 forbids ("never … merge … directly on a protected branch"); the protected name is in plain text in the command.
- F-GOV-02-005 (dated ruleset read): the same holds for `CLAUDE.md` §12, whose newest read is headed 2026-08-25 (`:2110`) while `docs/readiness/20261111-app-hardening-checklist.md:180` records a 2026-11-18 re-read that agrees with it. Not misleading, since the heading is dated; the newer read should be cited.
- D2-7: §14's own list (`:2159`) forbids text presenting payment as frozen, and §10 (`:2057`) still does.
- xref for the DOW package: `docs/OWNER_ACTIONS.md:640` opens §14 with "A blocking documentation gate now runs on every pull request", and the same section says at `:647-649` and `:651-656` that it does not block a merge ("can still be merged today"). For the DMG package: `docs/MIGRATIONS.md` says "per §15" 28 times for the re-hash rule; its own §15 (`:2599`) is "Completed migration: Order Integrity Watchdog", so a bare "§15" there resolves to the wrong section unless it means `CLAUDE.md` §15, which does not itself state a re-hash rule.
- By design, recorded so §11's scope is read correctly: merges, closes, auto-merge, `--admin` merges, Vercel deploys and promotes, setting `DEPLOY_GATE_ENABLED`, dispatching the deploy workflow, tags and releases are all allowed by the hook from a feature branch (G01-G06, G14-G19); §11 says merges and deploys are left out deliberately, and §5 makes each an owner action.
- §15's recommended verification commands (`git diff <base>...<head> --stat`, `git show <sha> --stat`, `git log <sha>..origin/<branch>`, `grep`) are all allowed on a protected checkout (P01-P03, P07); `gh pr view` is denied there (P05), so re-reading a pull request body must be done from a feature branch or another tool.
