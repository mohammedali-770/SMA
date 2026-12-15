# Contributing to the documentation

This page is the standard. It covers where a new document goes, how it should read, and what the automation will and will not do for you.

The short version: **documentation ships in the same pull request as the behaviour it describes** ([CLAUDE.md §14](../CLAUDE.md)). Everything below exists to make that practical rather than aspirational.

## Which kind of document are you writing?

Four kinds, distinguished by what the reader is doing when they open it. The distinction is from [Diátaxis](https://diataxis.fr/), and it matters because mixing two kinds in one document is the most common way a good page becomes unusable.

| Kind | The reader is… | Lives in | Examples here |
| --- | --- | --- | --- |
| **Reference** | Looking something up | `docs/reference/` — **generated** | Edge Function inventory, database objects |
| **How-to** | Doing a specific task, often under pressure | `docs/` | [Incident response](INCIDENT_RESPONSE.md), [Rollback](ROLLBACK.md), [Branch onboarding](BRANCH_ONBOARDING.md) |
| **Explanation** | Trying to understand why | `docs/`, `docs/decisions/` | [Architecture](ARCHITECTURE.md), [Payment postponement](PAYMENT_POSTPONEMENT.md) (history to 2026-11-11) |
| **Manual** | Operating the product, not the code | `docs/` | [Staff manual](STAFF_MANUAL.md) |

If you are about to add a "Background" section to a runbook, or a "How to run it" section to an architecture page, you have two documents. Split them and link.

**Do not add a second document that restates a fact an existing one already owns.** Two documents describing the same behaviour will disagree within a month, and the reader has no way to tell which one lost. Update the owner instead.

## Where a new document goes

```
docs/reference/     generated only — never hand-write a file here
docs/decisions/     one file per decision, numbered, never edited after acceptance
docs/integrations/  third-party API contracts
docs/legal/         customer-facing legal text, kept byte-accurate
docs/store/         store listing copy, bilingual, with its claims table
docs/readiness/     dated review evidence; findings are not rewritten (dated corrections allowed, see below)
docs/               everything else: runbooks, manuals, explanations
```

Filenames: `SCREAMING_SNAKE.md` for the established operational set, `kebab-case.md` for newer and narrower documents. Both are in use; match the neighbours rather than renaming existing files.

## House style

This repository's documentation has a specific voice, and it is worth keeping. The rules below are the ones that have actually prevented mistakes.

### Say what is unknown

The most valuable sentence in this documentation set is some version of *"source cannot prove this."* When you do not know, write that you do not know, and say what would settle it.

> Source contains CI checks and a controlled deployment path, but source cannot prove whether Vercel auto-deploy or the gated deploy path is currently active in the dashboard.

Never fill a gap with a guess that reads like a fact. A reader cannot tell them apart, and during an incident they will act on it.

### Date every live claim

Anything about production — a dashboard setting, a deployed version, a row count, a store console state — is true as of a moment, and the moment is part of the fact.

> Current read-only migration snapshot (2026-08-12): 79 repository migration files / 85 live migration-history rows.

Avoid bare "currently". A "currently" with no date becomes a lie silently; a dated claim becomes visibly old, which is the behaviour you want.

### Write for the reader's worst day

How-to documents are read by someone who is tired, on their phone, and being asked when the orders will start flowing again. Lead with the action. Put the explanation after it, or in a different document.

Number steps that must happen in order. Say what "done" looks like after each one. Say explicitly what to do when a step fails — "if this returns nothing, go to §4" beats leaving the reader to infer it.

### Name things the way people say them

A customer manages *notifications*, not `push_devices` rows. An operator looks at the *live orders panel*, not `LiveOrdersPanel.tsx`. Use the product word first and the code identifier in parentheses when both are needed. Reference documents are the exception — there the identifier *is* the subject.

### Be concrete about consequences

"Be careful with this" tells the reader nothing. Say what happens: *"admin broadcasts are immediate and cannot be recalled, and reach every device with `promos_enabled = true`."*

### Do not carry retired facts forward

When something changes, delete the old description rather than layering a correction on top. Specifically, never leave text describing the prototype emulator as current, the mobile app as a WebView wrapper, a retired branch as production, Tap or Geidea as a current payment provider, payment as frozen, or push as dormant. All of those have been true at some point and none of them are now. Moyasar has been the payment provider since the owner's decision of 2026-11-11 (CLAUDE.md §6); describe it as chosen, and do not describe anything live — a key, a deploy, online payment being on — that has not been read live and dated.

**The exception, as practised: dated records.** A document whose job is to record a position at a date — a readiness review under `docs/readiness/`, a dated audit, a ledger — keeps its original text as written, because the record is the point. When it turns out wrong or goes stale, add a dated correction next to the text it corrects (*"Corrected 2026-11-26: …"*), name what it supersedes, and state which reading is current. Do not rewrite the original finding in place. Everywhere else, delete and replace.

### Secrets

Names, never values. It is fine and useful to document that `SUPABASE_SERVICE_ROLE_KEY` exists, where it is configured, and what depends on it. It is never acceptable to include its value, a fragment of it, a JWT, a session cookie, an OTP, or customer personal data — in a document, a code comment, a test fixture, a log line, or a pull-request description ([CLAUDE.md §9](../CLAUDE.md)).

## Templates

### Runbook

```markdown
# <Thing that broke or task to perform>

**When to use this.** <The symptom or trigger, in the words someone would use.>
**Time to complete.** <Rough.>
**You need.** <Access, credentials, approvals — including whether this needs owner approval.>

## Before you start
<Anything that makes the situation worse if skipped.>

## Steps
1. <Action.> — you should see <observable result>.
   - If instead you see <failure>, <what to do>.
2. …

## Verify it worked
<How to be sure, from the outside.>

## If it did not work
<Escalation, and what to capture before escalating.>

## Related
<Links.>
```

### Architecture decision record

See [`decisions/README.md`](decisions/README.md). Copy [`decisions/0000-template.md`](decisions/0000-template.md).

## What the automation does

Four checks run as `npm run docs:check`, and **all four run in CI**.
`.github/workflows/docs.yml` invokes the four scripts individually rather than the
npm script. Until 2026-09-16 the fourth, `check-test-phone-numbers.mjs`, was
reachable only from a developer's own terminal — the same shape as `logo:check`,
which existed while no workflow ran it (CLAUDE.md §11) — and it has run in CI since
that date. Sections 1 to 3 below are three of the four; the fourth is section 4.
Section 5, source readability, is a separate check and is not part of `docs:check`.

### 1. Generated reference must not drift

`scripts/docs-generate.mjs --check` regenerates every file in `docs/reference/` in memory and compares. Any difference fails.

You will hit this when you add a route, an Edge Function, a table, an RPC, an environment variable, an npm script or a workflow job. The fix is always the same:

```sh
npm run docs:generate
git add docs/reference
```

Never hand-edit a file in `docs/reference/`. Your edit will be silently reverted by the next run, and the build stays red until then. If the generated output is wrong, fix the generator — the output is a symptom.

### 2. Owned documents must move with their code

`scripts/docs-check-ownership.mjs` reads [`ownership.json`](ownership.json). Each rule maps source paths to the document that must change alongside them. Touch the code without touching the document and the check fails, telling you which rule fired, why it exists, and which documents satisfy it.

The map is narrow on purpose. [`ownership.json`](ownership.json) is the list, and it is **deliberately not re-enumerated here** — a count in prose beside a list in JSON is exactly the drift this page warns about, and this sentence proved it by saying "ten rules" while there were eighteen. These are the areas where stale documentation has actually cost something. A rule that fires on every change gets routed around on every change.

**Rules are evaluated independently, and that is a tool rather than an accident.** A path matched by two rules must satisfy **both**, while a single rule is satisfied by touching **any** of its listed documents. So the way to force a second document to move with some code is a second, narrow rule pointing at it — not another entry in the first rule's `docs` array, which would weaken the rule instead of strengthening it. `store-listing-copy` overlaps `loyalty` and `payments` for exactly that reason.

**Adding a rule is the correct response to finding a stale document.** Removing one needs a reason in the pull request.

### 3. A recorded file hash must still describe a real file

`scripts/check-recorded-hashes.mjs` takes every sha256 written in `CLAUDE.md` or
any `docs/**.md` and requires it to match some file under `supabase/`, `scripts/`
or `.github/`. A hash that matches nothing fails the check and names the document
and line.

These are not decorative. `CLAUDE.md` records a fingerprint for each unapplied
migration so it can be re-hashed before being applied to Production
([`MIGRATIONS.md` §9-B](MIGRATIONS.md)), and that comparison is only worth
running while the recorded value is current.

One went stale and the mechanism is worth knowing, because it is invisible in
review. `20260910120000_loyalty_multipliers.sql` had its hash recorded from the
pre-review draft; review then found a real defect, the fix changed the file, and
the record was not recomputed. **A squash merge lands the file change and the
now-stale record in the same commit**, so no diff looks inconsistent. The cost is
specific: at apply time the re-hash mismatches, and a stale record is
indistinguishable from a tampered file — the one distinction the fingerprint
exists to make.

Two things about this check differ from the other two, both deliberate:

- **It reads the whole tree, not your diff.** A hash goes stale when the *file*
  moves away from it, which is a change the record's own diff never shows.
- **It does not bind a hash to a filename.** The prose records hashes as table
  cells, inline spans and parenthesised byte counts; a parser tying each to a
  filename would be brittle exactly where it matters. Matching *some* file is
  weaker and sufficient, because a stale hash matches nothing.

If you hit it: recompute the value (`sha256sum <file>`) and update the document
that records it. If a hash is deliberately historical — a "before the change it
was X" note — add it to `HISTORICAL` in the script with a reason. Only 64-hex is
considered, so the money-path `md5(pg_get_functiondef(oid))` fingerprints, which
are live-database values with no file to compare against, are correctly ignored.

#### The exemption, and when to use it

Some changes genuinely do not affect documented behaviour: a rename, a test-only change, a dependency bump, a formatting pass. Record that in a commit message:

```
docs-exempt: payments — renamed a local variable, no behaviour change
```

The reason is required. It lands in history where a reviewer sees it.

What this is not for: deferring documentation you intend to write later. An exemption used that way removes the only signal that the document is now wrong, which is worse than never having had the rule. If the change alters behaviour, write the sentence — it is usually one sentence.

### 4. No test phone numbers outside the allowlist

`scripts/check-test-phone-numbers.mjs` (`npm run phones:check`) requires every Saudi
mobile number anywhere in the tree to be on the explicit allowlist
`scripts/test-phone-allowlist.json`. The repository is public, and a real
customer's number once arrived as a realistic-looking fixture; no pattern can tell
a real number from a fake one, so adding one is a reviewable edit to the allowlist
rather than an invisible paste. Never write a real person's number into a document
or a test.

### 5. Source must stay readable (added 2026-09-02; run by `design-system.yml` via `npm run format:check`, not by `docs:check`)

`scripts/format-check.mjs` runs in `design-system.yml` and enforces exactly two things on a pull request's own diff:

1. **A file added on this branch must be Prettier-clean.** New code is free to be held to the standard; nothing existing is disturbed.
2. **A file changed on this branch must not be machine-compressed** — mean line length at most 100 characters.

Rule 2 is the one that matters. The 2026-09-02 audit found **14 source files committed compressed**: `AccountSettingsScreen.tsx` is one line of 1,968 characters, `ProfileScreen.tsx` is 20 lines holding 7 KB. Every change to one of those diffs as a whole-file rewrite, which defeats review — and the change-control rules in `CLAUDE.md` §15 are built entirely on reading diffs. It happened because the repository had **no formatter at all**: `npm run lint` is `tsc --noEmit`, which has no opinion about layout.

**All 14 are paid down as of 2026-12-15** (the last six in #618): `npm run format:check -- --all` is clean.

**Why not simply "Prettier must pass on changed files"?** That was measured and rejected: **318 of 400** tracked TypeScript files are not currently Prettier-clean, so the gate would attach a several-hundred-line reformat to every one-line bugfix — and there are no rendering tests here to prove a JSX reformat changed nothing.

`npm run format -- <path>` runs Prettier for real on whatever you point it at.

**Paying one of the 14 down, and the squash-merge trap.** Reformatting a file rewrites every line of it, so `git blame` afterwards attributes the whole file to your commit. For the three small files done in the first pass that costs nothing worth avoiding; for `HomeMenuScreen.tsx` (16 KB) or `ProfileScreen.tsx` (7 KB) it would.

`git` solves this with a `.git-blame-ignore-revs` file listing formatting-only revisions, which GitHub reads automatically. **This repository squash-merges** — every pull request lands as a single commit with one parent — so a dedicated formatting commit on a branch is *never* an ancestor of the merged history, and listing it does nothing at all. That was tried, and caught in review on #312; check it yourself with `git merge-base --is-ancestor <sha> origin/claude/project-build-ie4b56`.

A working entry therefore takes **two pull requests**, because a commit cannot name its own future squash SHA:

1. one pull request that changes **nothing but formatting**, merged to some SHA `S`;
2. a follow-up that creates or appends to `.git-blame-ignore-revs` with `S`.

`.git-blame-ignore-revs` exists since 2026-12-15; its first entry is #618's squash, which un-compressed six mobile files. Append to it for the next formatting pull request. Never add an entry for a commit that exists only on a branch.

GitHub's blame view reads the file automatically. Local `git blame` does not until you run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once in your clone.

## Review checklist

Before requesting review on a change that touches behaviour:

- [ ] `npm run docs:check` passes
- [ ] Generated reference regenerated and committed, if the shape of the system changed
- [ ] The owning document says what the behaviour is **now**, not what changed
- [ ] Any live claim carries a date and says how it was verified
- [ ] Anything uncertain is written as uncertain
- [ ] No secret values, no customer data
- [ ] A consequential choice with a rejected alternative has a [decision record](decisions/README.md)
- [ ] No new document restating something an existing one already owns

## Related

- [Documentation hub](README.md) — the map of everything
- [CLAUDE.md](../CLAUDE.md) — mandatory change-control rules; §14 is the documentation rule
- [Decision records](decisions/README.md)
- [Generated reference](reference/README.md)
