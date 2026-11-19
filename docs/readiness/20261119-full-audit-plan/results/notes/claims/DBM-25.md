# Claims checked: DBM-25

| Claim | Where | Result |
| --- | --- | --- |
| sha256 `3959dcec3257…`, 388 lines / 19 197 bytes for 20260914120000 | docs/MIGRATIONS.md:1744 | Reproduces (`sha256sum`, `wc`). |
| Correlation `470bbab286a6…` (2 975) and wrapper `93d31e14c707…` (2 993) | docs/MIGRATIONS.md:1744 | Reproduce as `md5(prosrc)` on the chain. |
| `_pre_stranded` byte-identical before and after (`19177f263090…`) | docs/MIGRATIONS.md:1744 | Not comparable on the chain: the effective body is 20260925120000 (`662ee646…` basis per MIGRATIONS.md:6275). The file itself does not redefine it (grep). |
| sha256 `2707a17f7797…`, 423 lines / 20 247 bytes for 20260915120000 | CLAUDE.md §8 table; docs/MIGRATIONS.md:1745 | Reproduces. |
| `operations_digest_build` prosrc md5 `96bd50d399c8…`, 11 689 chars | CLAUDE.md §8; docs/MIGRATIONS.md:1745 | Reproduces. |
| "the only migration that has ever defined this function" is 20260723090000 | 20260915120000:26-29 | True at the pinned tree (grep finds only that file and this one). |
| Both replacement phrasings come from `OperationsAlertsPanel.tsx:256-257` | 20260915120000:21-24 | True (`src/components/admin/OperationsAlertsPanel.tsx:256-257`, punctuation differs: the panel has no full stop). |
| sha256 `7fc226e10646…`, 452 lines / 21 079 bytes for 20260916120000 | docs/MIGRATIONS.md:1746 | Reproduces. |
| request `20300cd722b3…` (2 902), cancel `7694b0a5b1fd…` (992), resolve `177c42fbabe7…` (3 359) | docs/MIGRATIONS.md:1746 | Reproduce. |
| `set_branch_delivery_pause` untouched, gate `is_admin() or is_call_center()` | 20260916120000:14-18 | True: only definition is 20260820120500:20-75, gate at 36. |
| `docs/STAFF_MANUAL.md` §133-138 states the phone-the-call-centre remedy | 20260916120000:10 | Stale at the pinned tree (F-DBM-25-004). |
| sha256 `df8c205cbd78…`, 379 lines / 18 297 bytes for 20260917120000 | docs/MIGRATIONS.md:1747 | Reproduces. |
| reveal `8c239cbc6e90…` (1 825), upsert `cc08a866a8a8…` (3 495), delete `1ffebeb44fce…` (882) | docs/MIGRATIONS.md:1747 | Reproduce. |
| "The calls below pass THREE arguments … real Vault takes four" | 20260917120000:28-30 | False for `update_secret` (F-DBM-25-004). CLAUDE.md §8 already records the four/five correction. |
| `vault.decrypted_secrets` unreadable by `authenticated` "measured live" | 20260917120000:13-16 | Not verifiable locally (stub); the file's own check (336-338) asserts it at apply. Unknown here. |
| The reveal log answers "who looked at that credential, and when" | 20260917120000:87-88 | Weaker than stated: deleted with the entry (F-DBM-25-002). |
