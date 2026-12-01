# DOC-21 findings: documentation ownership map

Package file: `docs/ownership.json` (343 lines, blob 4afebcc9cd0d, read 1-343).
No code units (`units.tsv` has no DOC-21 row), so no units file is written.

Method. I read the whole file against `scripts/docs-check-ownership.mjs`, the
only reader of the map (`ownership.json` is parsed at `scripts/docs-check-ownership.mjs:85`, and the rule
test is `rule.docs.some((d) => changedSet.has(d))` at line 140). I then:

- copied the checker's `globToRegExp` and ran every `sources` glob of every rule
  against `git ls-files` in the pinned tree (1905 files) and in the current tree
  (1379 files). Every glob matched at least one file, except
  `supabase/functions/tap-*/**`, which the rule's own text says is a tripwire.
  That glob was tested on a synthetic positive
  (`supabase/functions/tap-charge/index.ts` matches, a `payment-x` path does
  not), so "zero matches" is a real result and not a broken pattern;
- checked every `docs` path exists (all 23 rules, both trees: none missing);
- enumerated every Edge Function directory and `_shared` file against the union
  of all globs (matrix in `results/notes/edge-function-matrix/DOC-21.md`);
- ran the real checker, copied into a scratch git repository outside the
  repository, on five synthetic changes (T1 to T5 below);
- checked the factual claims inside the `why` strings that can be checked
  (`results/notes/claims/DOC-21.md`).

Current tree: `/tmp/.../wt/auditcur3` at 50a2241. `docs/ownership.json` there
differs from the pinned file in three places only: a longer `why` and one added
source (`paymentTestCheckout.ts`) on the `payments` rule, and a new
`staff-accounts` rule. Everything else is identical to the pinned file.

### F-DOC-21-001 A rule is satisfied by editing any one of its documents, and four rules list CLAUDE.md or OWNER_ACTIONS.md, the two most-edited documents

- Severity: medium
- Aspect: Documentation truth (X17), change control (X18)
- Where: `docs/ownership.json:47-51` (`payments` docs), `:61-64` (`push-notifications`), `:117-120` (`account-deletion`), `:258-262` (`deployment`); mechanism at `scripts/docs-check-ownership.mjs:140`
- Effective: yes
- What is wrong: the checker passes a rule if ANY listed document changed. `payments` lists `docs/PAYMENTS.md`, `docs/integrations/Moyasar_API_Reference.md` and `CLAUDE.md`; `push-notifications` lists `docs/OWNER_ACTIONS.md` and `CLAUDE.md`; `account-deletion` and `deployment` also list `docs/OWNER_ACTIONS.md`. `CLAUDE.md` and `OWNER_ACTIONS.md` change in about a third and a half of all commits, for reasons unrelated to those areas, so a payment-code or push-dispatch change is satisfied by any unrelated edit to either file. The file knows this and says so for three other rules (`database-migrations` `why`, `ownership.json:209`: "Exactly one doc is listed on purpose ... a second entry here would let the ledger be skipped by editing something else"; the same reasoning at `:219` and `:291`), but the highest-stakes rules were left with the weak shape. The `payments` `why` (`:24`) says a change "has to be reconciled with the payment runbook and the Moyasar API reference in the same pull request", which the mechanism does not enforce.
- Evidence: `docs/ownership.json:47-51`:

  ```
  "docs": [
    "docs/PAYMENTS.md",
    "docs/integrations/Moyasar_API_Reference.md",
    "CLAUDE.md"
  ]
  ```

  `scripts/docs-check-ownership.mjs:140`: `const touchedDoc = rule.docs.some((d) => changedSet.has(d));`.
  Frequency, from `git log --format=%H -n 200 fe53628 -- <file> | wc -l` in the
  pinned worktree (143 commits reachable in total): `CLAUDE.md` 49,
  `docs/OWNER_ACTIONS.md` 70, `docs/ARCHITECTURE.md` 5. Simulation T1: a scratch
  repository with the real map and checker, a change to
  `supabase/functions/payment-verify/index.ts` plus an unrelated one-line edit to
  `CLAUDE.md` printed `ok   payments — documentation updated` and
  `Documentation ownership: satisfied (2 changed file(s))`.

- How to reproduce or confirm: copy `docs/ownership.json` and
  `scripts/docs-check-ownership.mjs` into a new git repository with a base commit
  on `claude/project-build-ie4b56`, branch, edit a file under
  `supabase/functions/payment-verify/` and `CLAUDE.md`, run
  `node scripts/docs-check-ownership.mjs --base claude/project-build-ie4b56`.
  It exits 0.
- Impact: the CI gate meant to force the payment runbook, the push runbook, the
  deletion runbook and the deploy runbook to follow their code cannot do so for
  any change that also touches CLAUDE.md or OWNER_ACTIONS.md. This is the same
  defect class the file already names, left in the areas where stale prose costs
  most. It is also unenforced at the merge gate: `Documentation (generated +
ownership)` is not a required status check (`CLAUDE.md` §12), so the gap sits
  behind a second gap.
- Confidence: confirmed (mechanism read and run on a scratch copy).
- Suggested fix: direction only. List one owning runbook per rule, and give
  `CLAUDE.md` / `OWNER_ACTIONS.md` their own narrow rules, or require that a rule
  with several documents be satisfied by a named primary one.
- Live step implied: none. A change to `docs/ownership.json` is an ordinary
  pull request. Making the check required is a GitHub ruleset change, an owner
  action (`CLAUDE.md` §12).
- Fixed since the pinned commit: no. Current `docs/ownership.json:51`
  (`"CLAUDE.md"` in `payments`), `:63-64` (`push-notifications`), `:120`
  (`account-deletion`), `:262` (`deployment`) are unchanged.

### F-DOC-21-002 At the pinned commit two sensitive code areas fired no rule: the `staff-accounts` function and `_shared/paymentTestCheckout.ts`

- Severity: medium
- Aspect: Documentation truth (X17), access control (X01), payments (X03)
- Where: `docs/ownership.json` (absent at the pinned commit; the 23 rules at `:22-341` contain no source glob that matches either path). Files: `supabase/functions/staff-accounts/{index,guards,audit}.ts` and `supabase/functions/_shared/paymentTestCheckout.ts`.
- Effective: no in the current tree, yes at the pinned commit
- What is wrong: `staff-accounts` creates auth users, assigns `branch_staff` and `call_center`, pins a branch, resets passwords and deletes accounts through the service-role client. `paymentTestCheckout.ts` decides who may complete a card payment with TEST keys. The map's own preamble says it covers "the areas where a silent behaviour change has actually caused an operational problem before" (`:7-8`) and the `payments` `why` lists, in detail, the helpers whose changes must reach the runbook, but neither path was reachable by any glob.
- Evidence: pinned-tree enumeration (`results/notes/edge-function-matrix/DOC-21.md`): `staff-accounts 0/5` files covered; `_shared/paymentTestCheckout.ts` in the uncovered list. Current tree: the added rule reads `docs/ownership.json:344-350` (`"id": "staff-accounts"`, `"sources": ["supabase/functions/staff-accounts/**"]`, `"docs": ["docs/ARCHITECTURE.md"]`), and `:33` adds `"supabase/functions/_shared/paymentTestCheckout.ts"` to `payments`. The new `why` itself records "before 2026-11-24 it fired no rule and had no owning document".
- How to reproduce or confirm: run the glob enumeration in the notes file against `git ls-files` of the pinned tree.
- Impact: until 2026-11-24 an edit to who may be given staff access, or to who may run test-card checkout, could merge with no documentation obligation.
- Confidence: confirmed.
- Suggested fix: already made. Direction for the future: when a new Edge Function directory or `_shared` module is added, a test should fail if no rule matches it and it is not on an explicit exemption list (see F-DOC-21-003).
- Live step implied: none.
- Fixed since the pinned commit: yes (current `docs/ownership.json:33` and `:344-350`). One residue: the new `staff-accounts` rule lists only `docs/ARCHITECTURE.md`, a whole architecture document that changed in 5 of 143 recent commits; the section the rule means is "Staff account provisioning" (`docs/ARCHITECTURE.md:196` in the current tree), and the checker cannot tell which section changed.

### F-DOC-21-003 Money- and access-deciding shared modules are still unmapped: `_shared/posPaidFlag.ts`, `adminAuth.ts` and `secrets.ts`

- Severity: medium
- Aspect: Documentation truth (X17), payments (X03), POS (X04)
- Where: no rule matches these paths in either tree: `supabase/functions/_shared/posPaidFlag.ts`, `_shared/adminAuth.ts`, `_shared/secrets.ts` (also `apiKeys.ts`, `supabaseClient.ts`, `cors.ts`, `syncLog.ts`, `functionRegion.ts`, which are plumbing). Nearest rules: `lazywait-pos` (`docs/ownership.json:98-103`, which lists `supabase/functions/_shared/lazywait*.ts` and misses this file by name) and `payments` (`:25-46`).
- Effective: yes
- What is wrong: `posPaidFlag.ts` decides whether a POS ticket is created as PAID (`is_paid: true`) and what card line the kitchen and receipt show. Its own comment records an owner decision ("a card order is sent to Lazywait as paid at the moment its ticket is created ... only when the payment is certain", `supabase/functions/_shared/posPaidFlag.ts:30-34`). `docs/LAZYWAIT.md` describes it (`:403`, `:477`). Its name does not start with `lazywait` and it is not a Moyasar file, so a change to the "paid" rule fires nothing. `adminAuth.ts` is the single admin gate for seven Edge Functions (`staff-accounts`, `whatsapp-test-config`, `email-test-config`, `push-dispatch`, `admin-push-dispatch`, `operations-alert-dispatch`, `payment-test-config`), and `secrets.ts` reads provider secret configuration. A change to either alters which callers reach service-role code and no document is required to move.
- Evidence: `node` enumeration over `git ls-files supabase/functions/_shared`, positive control passing (28 of 83 `_shared` files are covered, for example `moyasar.ts`, `webPush.ts`): the uncovered non-test, non-fixture list in the pinned tree is `adminAuth.ts, apiKeys.ts, cors.ts, functionRegion.ts, paymentTestCheckout.ts, posPaidFlag.ts, secrets.ts, supabaseClient.ts, syncLog.ts`; in the current tree it is the same minus `paymentTestCheckout.ts`. Simulation T2 (real checker, scratch repo): a change to `supabase/functions/_shared/posPaidFlag.ts` alone printed `Documentation ownership: satisfied (1 changed file(s))`.
- How to reproduce or confirm: as F-DOC-21-001, change only `_shared/posPaidFlag.ts`.
- Impact: the rule for what the POS shows as paid, and the admin gate, can change with no documentation, in the area the file exists to protect. No wrong behaviour is claimed today; this is a missing guard rail.
- Confidence: confirmed (mapping), the importance of each module is a judgement.
- Suggested fix: direction only. Add `_shared/posPaidFlag.ts` to `lazywait-pos` (or `payments`) and `_shared/adminAuth.ts` to a rule whose document records the AAL2 requirement; add a test that fails when a new `supabase/functions/**` path matches no rule and is not on an explicit allow-list.
- Live step implied: none.
- Fixed since the pinned commit: no (current tree: the same eight modules uncovered, `posPaidFlag.ts` and `adminAuth.ts` among them).

### F-DOC-21-004 The `watchdog-rules` rule matches on a file name, and two migrations that redefine the watchdog function do not carry that name

- Severity: medium
- Aspect: Documentation truth (X17), observability (X16)
- Where: `docs/ownership.json:221-223` (`"supabase/migrations/*watchdog*.sql"`); the unmatched migrations are `supabase/migrations/20261013120000_payment_refund_visibility.sql:290` and `supabase/migrations/20261016120000_refund_retry_backoff.sql:449`, both `create or replace function public.order_integrity_watchdog()`
- Effective: yes
- What is wrong: the rule exists because "the watchdog's rule set ... lives in a migration" and its document carries the rule table an operator reads (`:219`). It identifies those migrations by the word `watchdog` in the file name. Five migrations define `order_integrity_watchdog`; three have the word in the name (`20260721170000_order_integrity_watchdog`, `20260827130000_watchdog_delivery_coverage`, `20260831120000_watchdog_cash_order_coverage`), two do not, and those two added rules R14 to R18 (refunds, duplicate payments, payment confirmation failures; `docs/ORDER_INTEGRITY_WATCHDOG.md:67-70`, `:93-97`). For them only the generic `database-migrations` rule applies, which `MIGRATIONS.md` satisfies. The document was in fact updated, so no stale text results today; the gate simply would not have required it.
- Evidence: `ls supabase/migrations | grep -ci watchdog` gives 3; `grep -n -i "create or replace function[^;(]*watchdog" supabase/migrations/*.sql` (positive control: it finds the three named files) also returns the two unnamed ones, at the lines above. Simulation T3 (real checker, scratch repo): a change to a migration named `20261016120000_refund_retry_backoff.sql` plus `docs/MIGRATIONS.md` printed `ok   database-migrations — documentation updated` and satisfied; the `watchdog-rules` rule did not fire.
- How to reproduce or confirm: as T3, or run the grep above.
- Impact: a future migration that adds or removes a watchdog rule under a name without the word `watchdog` leaves the rule table in `ORDER_INTEGRITY_WATCHDOG.md`, which operators read to know "would we find out if an order never reached the kitchen", free to go stale.
- Confidence: confirmed.
- Suggested fix: direction only. Key the rule on content rather than name, or make `database-migrations` list both documents only if its single-document property can be kept some other way (the checker has no content matching today), or add the two names and accept a manual list.
- Live step implied: none.
- Fixed since the pinned commit: no (current `docs/ownership.json:222`, same glob; the two migrations are unchanged).

### F-DOC-21-005 The map does not protect itself: removing a rule, or the checker or its workflow, needs no documentation and is caught by nothing

- Severity: low
- Aspect: Change control (X18)
- Where: `docs/ownership.json:10-11` ("Removing one needs a reason recorded in the pull request"); no rule source matches `docs/ownership.json`, `scripts/docs-check-ownership.mjs` or `.github/workflows/docs.yml`; no `.github/CODEOWNERS` exists; no test file references the checker
- Effective: yes
- What is wrong: the only control on deleting a rule is a sentence in a JSON comment. The `deployment` rule covers three files, none of which is the docs workflow. The checker itself has no test, so a change to `globToRegExp` or to the some-document test also goes unchecked. A pull request can drop the `payments` rule and change payment code in the same commit and pass.
- Evidence: `ls .github` lists `sql-ci` and `workflows` only; `grep -rln "docs-check-ownership\|globToRegExp"` over `.github scripts` finds the script, `docs.yml` and `scripts/format-check.mjs`, no test. Simulation T5 (real checker, scratch repo): the `payments` rule removed from the map plus a change to `supabase/functions/payment-verify/index.ts` printed `Documentation ownership: satisfied (2 changed file(s))`, exit status 0. T4: deleting `docs/ownership.json` outright is not silent (the script throws `ENOENT`), so only weakening, not removal, passes.
- How to reproduce or confirm: as T5.
- Impact: a mistaken or hurried edit can switch off a documentation guard with no review prompt beyond the human reviewer. Low, because review is also required to merge and the check itself is not a required status check (`CLAUDE.md` §12).
- Confidence: confirmed.
- Suggested fix: direction only. Give the map, the script and `docs.yml` their own rule pointing at `docs/CONTRIBUTING.md`, test the checker's glob and exemption logic, and consider a CODEOWNERS entry.
- Live step implied: none.
- Fixed since the pinned commit: no (current tree has no rule over the map or the script).

### F-DOC-21-006 Cosmetic and over-broad entries in the map

- Severity: low
- Aspect: Quality, dead and duplicate code (X20)
- Where: `docs/ownership.json:41` (indentation), `:170-173` (`loyalty` sources)
- Effective: yes
- What is wrong: (a) line 41, `    "apps/mobile/src/features/checkout/checkoutHandoff*.ts",`, is indented by four spaces where every neighbour has eight, the trace of a hand edit; JSON is unaffected. (b) The `loyalty` rule lists `src/components/admin/MenuManagementPanel.tsx` (890 lines), `src/components/admin/SettingsPanel.tsx` (1063 lines), `src/lib/mappers.ts` (452) and `apps/mobile/src/lib/mappers.ts` (445). Any edit to those general files, however unrelated to loyalty, demands an edit to `docs/LOYALTY.md` or a `docs-exempt` line. The preamble says "A rule that fires on everything gets bypassed on everything" (checker header, `scripts/docs-check-ownership.mjs:15-16`). Normalising the exemption for these files weakens the most money-relevant rule, because the same `docs-exempt` line applies to the whole rule, not to a file (`scripts/docs-check-ownership.mjs:122`, `:135`).
- Evidence: `sed -n 40,42p docs/ownership.json | cat -A` shows the four-space line between two eight-space lines; `wc -l` counts above.
- How to reproduce or confirm: the two commands above.
- Impact: noise; a possible habit of exempting the loyalty rule.
- Confidence: confirmed for (a); likely for (b), because how often unrelated edits trigger it needs the pull-request history.
- Suggested fix: direction only. Normalise the indent; consider narrowing the loyalty sources to the loyalty-specific sections or splitting the panels.
- Live step implied: none.
- Fixed since the pinned commit: no (current `docs/ownership.json:41` and `:171-174` are unchanged).

## Summary

| ID           | Severity | Title                                                    | Present today |
| ------------ | -------- | -------------------------------------------------------- | ------------- |
| F-DOC-21-001 | medium   | OR semantics, CLAUDE.md / OWNER_ACTIONS.md satisfy rules | yes           |
| F-DOC-21-002 | medium   | staff-accounts and paymentTestCheckout.ts unmapped       | no (fixed)    |
| F-DOC-21-003 | medium   | posPaidFlag.ts, adminAuth.ts, secrets.ts unmapped        | yes           |
| F-DOC-21-004 | medium   | watchdog-rules glob misses two watchdog-redefining files | yes           |
| F-DOC-21-005 | low      | the map, checker and workflow are unprotected            | yes           |
| F-DOC-21-006 | low      | stray indentation, over-broad loyalty sources            | yes           |

No critical or high findings.

## Could not verify

- Whether `Documentation (generated + ownership)` is a required status check
  today: live GitHub ruleset state, Phase 7 (`CLAUDE.md` §12 records it as not
  required on 2026-08-25).
- How often the broad `loyalty` sources fire on unrelated edits: needs the
  pull-request history, which this read-only local audit does not have.
- The checker's behaviour on a shallow clone, and the `docs-exempt` regex, belong
  to the package that audits `scripts/docs-check-ownership.mjs`; noted in
  `results/notes/xref/DOC-21.md`.
