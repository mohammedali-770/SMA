# DRF-02 cross-references

Document: `docs/readiness/20261111-app-hardening-checklist.md`. What it depends
on, and what depends on it, so later packages and the cross-cutting audits can
reuse the checks. Migration versions are shortened to eight digits.

## Outgoing (this record points at)

| Target                                                                                   | What the record needs from it                                | State on the pin                                                                                                            |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `docs/OWNER_ACTIONS.md` sections 3, 6, 7, 11, 14, 15, 28, 35, 42, 44, 46, 47, 48, 49, 52 | the owner step each action names                             | all resolve; section 50 is cited for the audit trail but holds loyalty totals, the audit trail is section 51 (F-DRF-02-002) |
| `docs/MIGRATIONS.md` ledger rows 104-121                                                 | version, apply time, row number for every applied file named | all match; rows 122 and 123 are written after the record's date and unapplied                                               |
| `docs/MIGRATIONS.md` sections 51, 53-58                                                  | "the files named here"                                       | incomplete: sections 59, 60, 63 and 68 also hold named files (F-DRF-02-002)                                                 |
| `docs/CONTRIBUTING.md:30`                                                                | "dated review evidence, immutable"                           | contradicted by the record's edit history (F-DRF-02-001)                                                                    |
| `CLAUDE.md` sections 6, 8, 12, 13                                                        | freeze superseded, ruleset five of six contexts, deploy path | consistent; the size figures it quotes are off by one commit (F-DRF-02-004)                                                 |
| `docs/BACKUP_RECOVERY.md` sections 2, 7 and the restore inventory                        | RPO and RTO, drill record, 12 jobs and 7 Vault entries       | consistent                                                                                                                  |
| `docs/SUPABASE_API_KEYS.md` section 3 ("Progress, 2026-11-18" at line 165)               | key switch-over steps                                        | resolves                                                                                                                    |
| `docs/LAZYWAIT_PILOT.md:64`                                                              | token-rotated checkbox                                       | unchecked, as stated                                                                                                        |

## Incoming (what points at this record)

| Source                                              | Line                        | What it says                                     | Result                                            |
| --------------------------------------------------- | --------------------------- | ------------------------------------------------ | ------------------------------------------------- |
| `docs/README.md`                                    | 127                         | "as it stood on 2026-11-12"                      | stale: the file runs to 2026-11-18 (F-DRF-02-001) |
| `docs/DEPENDENCY_ADVISORIES.md`, `docs/LAZYWAIT.md` | search hit on the file name | not read in this package                         | left to DOC packages                              |
| `results/findings/GOV-02.md`                        | 106                         | quotes `:154` and `:180` for the ruleset re-read | both lines exist and say what is quoted           |
| `results/cross/X17-documentation-truth.md`          | 79                          | quotes `:243` on the unread secrets              | exists and says what is quoted                    |

## Facts a later package can reuse

- The record's per-ID ledger of owner work is the checklist's "Remaining" table
  (`:61-77`); it omits P05 native, the S05 payment-return review and several
  decisions (F-DRF-02-005).
- The record never assessed the Moyasar-only payment set (`:204`, `:242`). Any
  claim in it about webhooks, refunds or payment calls predates the rewrite.
- `src/components/DatabasePlayground.tsx` still ships a prototype panel with a
  connection-string literal (F-DRF-02-003). Candidate for the dead-code audit
  (X20) and for the console packages.
