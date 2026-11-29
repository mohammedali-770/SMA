# DOC-08 slice 2 findings: `docs/LAZYWAIT.md` lines 1464-1484

Package file: `docs/LAZYWAIT.md` (1484 lines, blob 8a01c0bd7559). Slice read:
1464-1484, in one range, in full. Lines before 1464 were read only to resolve
context (the section heading and the two sample JSON lines at 1445-1457); they
are slice 1's.

Current tree: `auditcur3` at 50a2241. The slice text is byte-identical there at
`docs/LAZYWAIT.md:1609-1629` (checked with `diff`), so every statement below is
still present today.

## What was checked and found true

| Lines     | Claim                                                                                                                           | Checked against                                                                                                                                                                                                                                                                                             | Result                                     |
| --------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| 1464      | `order_id` is the claimed row's UUID, never from the request                                                                    | `supabase/functions/lazywait-sync/index.ts:188-189`: `for (const order of orders) { const orderId = String(order.id);`; the test pins it (`lazywaitGateLogWiring.test.ts`, "the id it logs is the claimed row's")                                                                                           | true                                       |
| 1464-1465 | Nothing about the customer is logged; `error` is the existing `safeErr` text                                                    | `index.ts:410-416` and `:492-498` log only `at`, `order_id`, `outcome`, `sent` and `error` or `gate_status`; `safeErr` at `:825-828` strips `Bearer` tokens and cuts to 500 characters. The gate RPC's own raise text carries no customer data (`the cancelled_order_followups migration (2026-10-15):185`) | true                                       |
| 1468-1470 | Both branches count a skip, move on, call no `record_lazywait_sync`, send nothing                                               | `index.ts:408-417` (`summary.skipped++` then `continue`) and `:490-499`; neither block mentions `record_lazywait_sync` or `lazywaitFetch`                                                                                                                                                                   | true                                       |
| 1471      | `lazywaitGateLogWiring.test.ts` pins the fields and the control flow                                                            | The file asserts the exact field lists, the `error`/`warn` methods, `summary.skipped++;`, a trailing `continue;`, and the absence of `record_lazywait_sync`                                                                                                                                                 | true (but see 003)                         |
| 1477      | OWNER_ACTIONS section 42: receivers before senders                                                                              | `docs/OWNER_ACTIONS.md:3854` heading and steps 3 and 4                                                                                                                                                                                                                                                      | true                                       |
| 1479-1484 | `lazywait-sync` v15 (from v14) from `5c78d17`, on "deploy the 9 key-switch functions", `verify_jwt` false, files byte-identical | `docs/SUPABASE_API_KEYS.md:165`, the "Progress" list and the 9-row table (`lazywait-sync` 14 to 15, `verify_jwt` false); `supabase/config.toml:32-33` `[functions.lazywait-sync] verify_jwt = false`; `git merge-base --is-ancestor 5c78d17 fe53628` succeeds                                               | true as dated; live read-back unverifiable |
| 1480      | `push-dispatch` (v10, the same day)                                                                                             | `CLAUDE.md:154` (current): "`push-dispatch` **v10, deployed 2026-11-18** (from the default branch at `0dd6a20`"; not one of the 9, which is not claimed                                                                                                                                                     | true                                       |
| 1483      | The gate lines are in the deployed code                                                                                         | The gate log lines exist at `5c78d17` (`git show 5c78d17:supabase/functions/lazywait-sync/index.ts`, two `lazywait-sync.gate` hits)                                                                                                                                                                         | true                                       |

Live state (the v15 deploy, byte-identical read-back, 0 in-flight orders) cannot
be verified from the repository and is marked for Phase 7.

## Findings

### F-DOC-08-S2-001 The paragraph says the base-URL allowlist deploy "is not recorded here"; the same document records it 80 lines earlier, and the paragraph's own last sentence says it is live

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/LAZYWAIT.md:1475-1476` against `docs/LAZYWAIT.md:1389-1394` and `:1479-1484`
- Effective: yes (same text at `auditcur3/docs/LAZYWAIT.md:1620-1621`, and the contradicted text at `:1534`)
- What is wrong: lines 1473-1477 are written in the present tense of 2026-11-11 and were never revised when the deploy happened. They say the redeploy "also ships ... the 2026-09-14 base-URL allowlist, whose deploy is not recorded here". The section "The POS base URL is allowlisted" in the same file says "Deployed 2026-11-18, two months after the merge ... `lazywait-sync` v15 and `lazywait-catalog` v7, every file byte-identical", and lines 1479-1484 say the allowlist is "now the running code".
- Evidence: `docs/LAZYWAIT.md:1475-1476`: "2026-11-09 key handling above, and the 2026-09-14 base-URL allowlist, whose / deploy is not recorded here." Against `docs/LAZYWAIT.md:1389`: "**Deployed 2026-11-18, two months after the merge.**" and `docs/SUPABASE_API_KEYS.md` (Steps 3-4 list): "`lazywait-sync` and `lazywait-catalog` now carry #371's POS base-URL allowlist".
- How to reproduce or confirm: `grep -n "deploy is not recorded here\|Deployed 2026-11-18" docs/LAZYWAIT.md`; both hit, in one file. I first confirmed the search finds a known positive (both strings return a line).
- Impact: a reader sees two opposite statements of one fact in one document. Low, because the last paragraph of the section resolves it for a careful reader.
- Confidence: confirmed
- Suggested fix: drop or date the "not recorded here" clause now that the "Live since" paragraph follows it.
- Live step implied: none
- Fixed since the pinned commit: no (identical at current `:1620-1621`)

### F-DOC-08-S2-002 "The 2026-11-09 key handling above ... [is] now the running code" is false for the step-9 half of the section above it

- Severity: low
- Aspect: Documentation truth (X17), deployment state
- Where: `docs/LAZYWAIT.md:1475` and `:1483-1484`, against `docs/LAZYWAIT.md:1420-1424` (the "Step 9 cleanup" paragraph of "Supabase API keys in the POS path (2026-11-09)")
- Effective: yes (same text at `auditcur3/docs/LAZYWAIT.md:1620` and `:1626-1629`; the step-9 paragraph is in the current tree too)
- What is wrong: the section "above" has two halves. The 2026-11-09 half describes a fallback to legacy keys. The "Step 9 cleanup (2026-11-18, merged only after step 8 held)" half says "Both calls now use only the new keys". Lines 1483-1484 then say the 2026-11-09 key handling is "now the running code". The deployed `lazywait-sync` v15 was built from `5c78d17`, and the step-9 change (#487, `0b7d453`) merged after it. `_shared/apiKeys.ts`, which `lazywait-sync` imports (`index.ts:11`), differs between the two commits, so v15 still carries the legacy fallback the step-9 half says is gone.
- Evidence: `git merge-base --is-ancestor 5c78d17 0b7d453` succeeds. `git diff 5c78d17 0b7d453 --stat -- supabase/functions/_shared/apiKeys.ts` shows 112 lines changed; the new header reads "the opaque `sb_publishable_...` / `sb_secret_...` keys, and nothing else", where the old one described "THE FALLBACK IS THE POINT". `docs/SUPABASE_API_KEYS.md:165` ("Progress"): step 9's code change "Still to do, each its own approval: the 17 non-payment redeploys".
- How to reproduce or confirm: the two `git` commands above, read-only, in the worktree.
- Impact: a responder reading "now the running code" may believe the live worker rejects legacy keys. Low: the fallback is the safe direction, and legacy keys were deactivated on 2026-11-18.
- Confidence: confirmed for what v15 contained; unknown whether a later deploy has since carried step 9 (see 003)
- Suggested fix: say which half of the section v15 carries, or move the step-9 paragraph under its own deploy record.
- Live step implied: none for the text; any redeploy is a separate section 5 action
- Fixed since the pinned commit: no

### F-DOC-08-S2-003 "Live since 2026-11-18 ... now the running code" has no pointer to later deploys; the function has been redeployed since, and the source moved before the pinned commit

- Severity: low
- Aspect: Documentation truth (X17), live state (Phase 7)
- Where: `docs/LAZYWAIT.md:1479-1484`
- Effective: yes (identical at current `:1624-1629`; the document still ends at this paragraph)
- What is wrong: the paragraph is a dated record, which is fine, but "now the running code" is a present-tense claim and nothing after it says that the running version moved on. At the pinned commit `lazywait-sync/index.ts` already differed from the `5c78d17` bundle (`git diff --stat 5c78d17 fe53628 -- supabase/functions/lazywait-sync`: 58 insertions, 9 deletions, from #503-#510 among others) and the document records no deploy after v15. In the current tree `CLAUDE.md:156` records "`lazywait-sync` v27, deployed 2026-11-24 11:12 UTC ... from the default branch at `70b72d5`", and `index.ts` has grown by a further 127 insertions and 33 deletions since the pinned commit.
- Evidence: `docs/LAZYWAIT.md:1483-1484`: "So the gate lines above, the 2026-11-09 key handling and the base-URL allowlist are now the running code." Search for a later deploy record in the pinned tree: `grep -rn "lazywait-sync.\{0,12\}v1[5-9]" docs CLAUDE.md` finds only v15 (the regex was first confirmed on v15, which it returns). Current tree: `auditcur3/CLAUDE.md:156` as quoted.
- How to reproduce or confirm: the grep above, and `git diff --stat fe53628 50a2241 -- supabase/functions/lazywait-sync`.
- Impact: low. The gate-log lines are unchanged and still live, so the operational advice (search logs by order UUID) holds. What is lost is any way to tell from this document which source the running function matches.
- Confidence: confirmed that the document records nothing after v15 and that the source moved; the live version is unknown from here (v27 is `CLAUDE.md`'s claim, not measured)
- Suggested fix: either point to where deploys are recorded (`CLAUDE.md` section 8 or `docs/OWNER_ACTIONS.md`) or date the sentence "as of 2026-11-18".
- Live step implied: none
- Fixed since the pinned commit: no for this file; partly elsewhere (`CLAUDE.md:156` records the later deploy)

## Observations that are not findings

- `lazywaitGateLogWiring.test.ts` (lines 3-5 of its header) says "the handler imports Deno-only modules, so Vitest cannot execute it", while `lazywaitCancelledGate.test.ts` in the same directory runs the real handler through `__fixtures__/handlerFakes.ts`. The header comment is stale. That is a code-comment finding for the package that owns the test, not for this document; the doc's wording at 1471 ("pins the fields and the control flow") is accurate for a source-text test. The "same stub run showed it: identical RPC sequence before and after" claim (1469-1470) is a one-time measurement and cannot be re-checked.
- Cross-reference to slice 1, not audited here: the sentence just before this slice ("Neither calls `record_lazywait_sync`, so no `integration_sync_logs` row exists for that attempt") sits beside the earlier statement that the gate writes "one `skipped` sync-log row" for `order_cancelled`. `the cancelled_order_followups migration (2026-10-15):387` asserts exactly one such row. Slice 1's reader should settle which table each statement means.
