# Claims checked in DBM-04

| Claim | Where | Verdict |
| --- | --- | --- |
| "Kept in lock-step with place_order (validated by a parity test)" | 20260712160000:100 | Not checked against place_order here; the parity suite (`checkout_preview_parity_test.sql`) belongs to DBT. |
| "Delivery stays 'blocked' as before" | 20260712160000:574 | Stale since 20260827120000 (F-DBM-04-012). |
| Hardening header items 1 and 2 (multi-row update; idempotency collision) | 20260712170000:4-12 | True: item 1 reproduced on the old body and fixed on the new one (F-DBM-04-008). |
| Item 5, loyalty multi-spend guard "serializes concurrent initiations" | 20260712170000:18-20, 253-267 | True for card sessions only; a cash order is not counted (F-DBM-04-002). |
| "a balance spent elsewhere ... can never drive it negative" | 20260712160000:373-375 | True as stated, but it is the mechanism of a free discount (F-DBM-04-002). |
| "promos_enabled default FALSE (promotions are strictly OPT-IN)" | 20260714090000:7 | Column default still false; product model is opt-out since 2026-08-20 (CLAUDE.md §7). |
| "PostgREST cannot actually invoke trigger-returning functions" | 20260714130000:16-17 | Not re-verified (needs PostgREST); grants are revoked either way. |
| "completed orders ... amounts ... RETAINED"; "Never alters monetary/tax/operational values" | 20260715120000:10-15, 304 | False for payment records (F-DBM-04-001). |
| "The deletion processor already WAITS for such an order" | 20260715130000:15-16 | True for `pending_payment` sessions and non-terminal orders; not for `expired` sessions (F-DBM-04-003). |
| "constant-time-style digest comparison" | 20260716160000:39 | Digest equality; timing leaks nothing useful about the secret. Accepted. |
