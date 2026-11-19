# Claims checked by GOV-01

Claims about the guard hook, from `CLAUDE.md` §11 and the hook's own comments,
checked against the code at the pinned tree and by running the hook.

| doc:line | claim | checked against | result | evidence |
| --- | --- | --- | --- | --- |
| CLAUDE.md §11 | the hook denies edit/write/state-changing commands while a protected branch is checked out | hook `:793-1036`, runs on a protected scratch repo | false in part | `git ls-remote --up=…`, `git grep --open=…`, `sort -uo`, `git checkout <path>` allowed (F-GOV-01-006) |
| CLAUDE.md §11 | denies commands from any branch that push/update/delete/force-move a protected ref | hook `:423-596`, runs on a feature scratch repo | false in part | xargs, `rebase -x`, pipe or here-string into bash allowed (F-GOV-01-004) |
| CLAUDE.md §11 | denies, from any branch, `supabase db push`, `supabase migration repair`, and `db reset` against a linked or remote database | hook `:456-469` | false in part | `npx -y supabase db push`, `db reset --remote`, `migration up --remote` allowed (F-GOV-01-001, F-GOV-01-002) |
| CLAUDE.md §11 | fails closed on malformed input, unknown branch state, unverifiable root | hook `:74-208`, both suites | true for script inputs; false at harness level | 30 s timeout without `onFailure: "block"`; 40,000 chars take 41.8 s in UTF-8 (F-GOV-01-003) |
| CLAUDE.md §11 | those intentions are tested, and the tests run in CI | both test files, `change-control.yml:99,110` | true that CI runs them; false that the intentions are tested | most rules have no case (F-GOV-01-007) |
| CLAUDE.md §11 | CI asserts the hook is registered and the matcher covers every writing tool | `change-control.yml:51-84` | true | matcher split on `\|` and each of five tools matched as a whole line |
| hook `:53-54` | deny reasons are built only from fixed strings | all 81 `deny "` lines | true | only `${WORKFLOW_HINT}`, and protected-name-only `${CURRENT_BRANCH}`/`${TB}` |
| hook `:632-633` | NORMALIZED is still used by the alias check | `grep -n NORMALIZED` | false | never read; alias check uses `SANITIZED` (F-GOV-01-009) |
| hook `:896` | checkout with pathspecs is denied because it can overwrite files | run `git checkout f.txt` | false | single pathspec allowed and restores the file (F-GOV-01-006) |
| test-protect `:14-16` | CI runs this suite with GUARD_TEST_STRICT=1 | `change-control.yml:110` | true | `run: GUARD_TEST_STRICT=1 bash .claude/hooks/test-protect-default-branch.sh` |
| test-protect `:95-98` | the guard invokes only git, grep, sed, tr, cat (plus a parser) | hook source | true | other command names appear only inside strings and regexes |
| CLAUDE.md §12 | the ruleset governs only the default branch, not `main` | not re-read live | unverifiable here | live GitHub state; marked for Phase 7 |
