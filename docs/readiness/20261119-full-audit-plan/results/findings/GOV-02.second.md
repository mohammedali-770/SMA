# GOV-02 second read: AGENTS.md

Second, independent read of `AGENTS.md` (70 lines, blob 0ebd0f989137), lenses
5.1 (every line) and 5.7. No code units exist for this package.

Independence disclosure: while searching the tree for references to
`AGENTS.md` I ran a `grep -l` that listed file NAMES under `results/` (including
that a first-pass `GOV-02` findings file exists). I did not open any file
there and did not read any content. My findings below come only from the
pinned tree and the current tree.

What I checked: every section citation in the file against the pinned
`CLAUDE.md` (sections 1 to 15 exist), every cross-reference path and anchor,
the scripts and rules named, the one verbatim quote, and the two dated claims
(opt-in marketing, ruleset read). `AGENTS.md` is byte-identical in the current
tree (50a2241).

### F-GOV-02-S001  AGENTS.md carries dated live-state claims and CLAUDE.md anchors with no gate tying it to CLAUDE.md

- Severity: low
- Aspect: truth of comments and names (5.1.8); documentation drift
- Where: AGENTS.md:21 ("marketing is opt-in from the next build (owner decision 2026-11-18)"), AGENTS.md:35 ("not required checks when the ruleset was last read (2026-08-25, §12)"), AGENTS.md:3
- Effective: yes
- What is wrong: The file states that it is an index to `CLAUDE.md` and that any disagreement is "a defect in this file", yet nothing in the repository checks that. No path in `docs/ownership.json`, no script, test or workflow references `AGENTS.md`. Two sentences hold dated live state ("from the next build" is relative and goes stale the day the build ships; the ruleset read is more than three months old at the pinned commit). Line 20 itself says a copy of changing state "would go stale first, so this file does not restate it", then rule 4 restates the push audience model.
- Evidence: `grep -rn AGENTS scripts .github docs/ownership.json package.json .claude src` printed nothing, while the same search for `CLAUDE.md` in `docs/ownership.json` returns 3 hits (known positive). Only prose documents reference `AGENTS.md` (`README.md:192`, `docs/README.md:40`, `docs/README.md:137`). `CLAUDE.md:155` (pinned) is the owning statement for opt-in.
- How to reproduce or confirm: run the greps above from the repository root; edit a section number in `CLAUDE.md` and run `npm run docs:check`: it does not look at `AGENTS.md`.
- Impact: A reviewer that reads only this file can apply a stale rule (for example treating a red `Documentation` check as non-blocking after the owner has made it required, or describing opt-in as pending after it shipped). The effect is advisory text, not an enforced control.
- Confidence: confirmed for the missing coupling; suspected for any current staleness (the live ruleset and the shipped build cannot be read from the repository: unknown).
- Suggested fix: add `AGENTS.md` to an ownership rule that requires it to change with the sections it indexes, or replace the two dated sentences with a pointer to `CLAUDE.md` §7 and §12.
- Live step implied: none for the text; reading the live ruleset is an owner or read-only action.
- Fixed since the pinned commit: no. Current tree: `AGENTS.md:21` and `AGENTS.md:35` unchanged (file identical); `CLAUDE.md` section 12 in the current tree still records only the 2026-08-25 read.

### F-GOV-02-S002  The forbidden-Supabase-command rules omit `supabase db reset` against a linked database

- Severity: low
- Aspect: correctness of an index against its authority (5.1.1, 5.1.8); change control
- Where: AGENTS.md:22 (rule 5), AGENTS.md:60 (Database P0)
- Effective: yes
- What is wrong: Both places name only `supabase db push` and `supabase migration repair` (and "an apply that names no file"). `CLAUDE.md` §11 and the hook also treat `supabase db reset` against a linked or remote database as denied. A review driven by this file would not flag a script or workflow that runs `supabase db reset --linked`, which would drop and replay Production.
- Evidence: `AGENTS.md:60`: "`supabase db push`, `supabase migration repair`, or an apply that names no file, in any script, workflow or instruction (§8)". `CLAUDE.md:2063-2068` (pinned §11): "plus `supabase db reset` against a linked or remote database". `.claude/hooks/protect-default-branch.sh:467`: "supabase db reset against a linked or remote database would drop and replay Production (CLAUDE.md §8, §10)". A search of `.github/workflows/*.yml` for `db push|migration repair|db reset|supabase db` found nothing today, so no workflow currently does it.
- How to reproduce or confirm: `grep -n "db reset" AGENTS.md CLAUDE.md .claude/hooks/protect-default-branch.sh`: no hit in `AGENTS.md`, hits in the other two.
- Impact: A coverage gap in the automated reviewer only. The local hook still blocks an agent session; a hand-written workflow change would not be blocked by the hook and might not be flagged by the reviewer. The nearby P1 "a SQL suite or script that would run against Production" (line 64) partly covers it.
- Confidence: confirmed (text comparison).
- Suggested fix: add `supabase db reset` against a linked or remote database to the P0 and to rule 5, citing §11.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `AGENTS.md:22` and `AGENTS.md:60` unchanged.

### F-GOV-02-S003  Payment review rules defer to section 6 and therefore no longer fire, though card payment is live in the current tree

- Severity: low
- Aspect: control weaker than it reads; review coverage of a money path
- Where: AGENTS.md:51 (Payments P0), AGENTS.md:20 (rule 3)
- Effective: yes
- What is wrong: The P0 fires only "when CLAUDE.md §6 as it stands on the base branch does not allow it". Pinned §6 (owner decision 2026-11-11) lifts the freeze for repository work that keeps Moyasar the only provider, so almost any payment, refund-worker or reconciliation change is "allowed" and draws no P0 or P1. Push, by contrast, has a standing P1 on every change to `push-dispatch` regardless of state (line 53). The current tree's §6 records card payment switched on and the automatic refund job active (read 2026-11-24), so these are now live money paths with no standing reviewer flag.
- Evidence: `AGENTS.md:51` "...when CLAUDE.md §6 as it stands on the base branch does not allow it."; `CLAUDE.md:56` (pinned): "## 6. Payments — Moyasar is the provider (owner decision, 2026-11-11)" and "The freeze recorded below no longer applies to repository work that keeps Moyasar the only provider". Current tree `CLAUDE.md` §6 paragraph "Live state, read-only 2026-11-24" states `online_payment_enabled` is TRUE and `payment-refund-worker` ACTIVE.
- How to reproduce or confirm: read the P0 text against pinned §6; compare with line 53 (push P1, unconditional).
- Impact: A pull request changing amounts, idempotency keys or the refund retry policy would not be flagged by the reviewer rules in this file. Merge still needs the owner (CLAUDE.md §5) and live actions still need their own approval, so this is review coverage, not a bypass.
- Confidence: likely (this is a design judgement; whether the owner wants a standing flag is a decision).
- Suggested fix: add an unconditional P1 (as for push) for changes to payment amounts, idempotency, retry and refund scheduling, independent of what §6 allows.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `AGENTS.md:51` unchanged.

### F-GOV-02-S004  One Code Review rule has no CLAUDE.md owner, against the file's claim that each rule cites the section that owns it

- Severity: info
- Aspect: truth of comments and names (5.1.8)
- Where: AGENTS.md:3, AGENTS.md:61
- Effective: yes
- What is wrong: Line 3 says each rule in the two rules sections "cites the section that owns it". The P1 on renaming or removing an RPC parameter cites only `docs/MIGRATIONS.md` §9 (A-note). `CLAUDE.md` contains no such rule. It is a reviewer-only rule, which line 3's framing ("a short index to it") does not allow for.
- Evidence: `AGENTS.md:61` cites `docs/MIGRATIONS.md` §9, A-note; `grep -n -i "PGRST202" CLAUDE.md` finds nothing; the A-note exists at `docs/MIGRATIONS.md:2279`. Every other rule cites a CLAUDE.md section number.
- How to reproduce or confirm: the grep above; the rule text itself is accurate against the A-note and `apps/mobile/src/services/rpcContractParity.test.ts` exists.
- Impact: none beyond a small inaccuracy in the file's own description.
- Confidence: confirmed.
- Suggested fix: say that this rule is owned by `docs/MIGRATIONS.md` §9, or add it to CLAUDE.md.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree line 61 unchanged.

## Checked and found correct (no finding)

- All section citations (§1 to §15) exist in pinned `CLAUDE.md`; §14 text matches line 69; §10 matches lines 24 and 64.
- Line 33's quote ("A check that cannot fail is worse than no check, because it is counted as evidence") is at `CLAUDE.md:1387-1388`, inside §8; `docs/MIGRATIONS.md` §26 (line 3859) does record a mutation-testing run.
- Line 21 opt-in claim matches `CLAUDE.md:155` and `apps/mobile/src/features/notifications/notificationPolicy.ts:107` (`promosEnabled: false`); the file is also the same in the current tree.
- "Both test suites" of the hook (line 44): two exist and both run in `.github/workflows/change-control.yml` (lines 99, 110). `scripts/check-workflow-pins.mjs` exists and runs there (line 119).
- `docs/ownership.json` has a `payments` rule (line 23); the `docs-exempt:` syntax matches `scripts/docs-check-ownership.mjs:122`; `docs:generate` and `docs:check` exist in `package.json:27-28`; the CI job is named `Documentation (generated + ownership)` (`docs.yml:44`).
- Line 63 (revoke from public without anon): `CLAUDE.md:844` records exactly this failure.
- `/app` rewrite exists in `vercel.json:9-13`; every linked path and the README `#quality-gates` anchor exist.
- Unknown: "Codex flags only P0 and P1 findings on GitHub" (line 39) describes an external tool setting; nothing in the repository configures it, so I cannot verify it.
- Section 5.7 other items (workflows, hook branches, scripts, configs) do not apply to this file; the reviewer rule that depends on them (workflow pins, hook tests) was cross-checked as above.
