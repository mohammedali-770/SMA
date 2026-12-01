# X12 to X20 summary, 2026-11-24

Nine read-only cross audits against the default branch at `73f5392`. Nothing was run against Production. Each notes file carries its own enumeration and its "Not covered" list; this page ranks the findings and records what I re-checked myself.

No findings.

## Counts by audit

| Audit                      | Notes                      | Highest severity | Findings |
| -------------------------- | -------------------------- | ---------------- | -------- |
| X12 tests                  | X12-tests.md               | high (2)         | 10       |
| X13 dependencies           | X13-dependencies.md        | medium           | 5        |
| X14 i18n and accessibility | X14-i18n-accessibility.md  | medium           | 16       |
| X15 performance and cost   | X15-performance.md         | medium           | 9        |
| X16 observability          | X16-observability.md       | medium           | 7        |
| X17 documentation truth    | X17-documentation-truth.md | medium           | 7        |
| X18 change control and CI  | X18-change-control-ci.md   | medium           | 6        |
| X19 store and legal        | X19-store-legal.md         | medium           | 4        |
| X20 dead code and drift    | X20-dead-code.md           | medium           | 5        |

No audit found a critical finding.

## Re-checked by me against the current code

| Finding                                   | Result                                                                                                                                         |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| F-X13-001 floating supabase-js import     | Confirmed: 21 of 24 functions reach `npm:@supabase/supabase-js@2`; CI runs `deno check` and `deno test` with `--no-lock`.                      |
| F-X19-001 deletion text                   | Confirmed for the code path: 30-day constant, `manual_review` after it, `delivered` set only through `admin_set_order_status`. Volume unknown. |
| F-X12-002 payment binding untested        | Code structure matches (`allMatch` at moyasarVerify.ts:338-348). Mutant result trusted from the agent, not re-run.                             |
| F-X12-003 push-dispatch gate untested     | Code structure matches (`if (!decision.allowed)` at index.ts:364). Mutant result trusted from the agent, not re-run.                           |
| F-X20-001 Brand tab saves nothing         | Confirmed: `brandPatchToDb` returns `{}` for 8 fields and a test pins it.                                                                      |
| F-X16-001 order_progressed parked forever | Code located (20261022_120000_pos_resend_refund_guards.sql:292); not yet traced to the alert rule.                                             |

## Proposed order of work (none started)

1. Tests only, no product change: F-X12-003 (push-dispatch gate cases), then F-X12-002 (payment binding cases, which need your OK because they sit in the payment freeze).
2. Docs corrections, one PR: F-X17-003, -004, -005, -006, -007, F-X16-005, F-X20-003, plus CLAUDE.md line 150. F-X17-001 and -002 need a live read of the switches first.
3. Console fixes: F-X20-001 (hide or back the dead Brand fields), F-X14-001, -002, -004.
4. Needs your decision first: F-X19-001 (deletion promise: change the text or change the behaviour), F-X18-002 (CODEOWNERS and required reviews are dashboard state), F-X13-001 (lock the function imports; changes every deploy).
