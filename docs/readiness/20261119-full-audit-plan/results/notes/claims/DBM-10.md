# Claims checked in DBM-10

| Claim | Where | Verdict |
| ----- | ----- | ------- |
| "The budget (3) is deliberately not disclosed to the customer in any payload" | 20260724120000:68-69, :313-315, :368-369 | False (F-DBM-10-003). |
| "A 'failed' row does not occupy the slot, so an operator-driven retry can open a fresh attempt" | 20260724120000:141-142 | False (F-DBM-10-002). |
| "Fingerprint only; the full provider reference is never exposed" | 20260724120000:761 | True of the RPC; the table itself is staff-readable (F-DBM-10-011). |
| claim_order_refund content hash `727e7909eb24`; finalize md5(prosrc) `522174f64e7a` (1 481 chars), content `0d64407adc77` | 20261013120000:129, 20261016120000:89-92,145,174, docs/MIGRATIONS.md:9771 | Recomputed from this file's bodies: all match. The live condensed hash `83088a16b6bb` was not checked (no live access). |
| "btrim with the default character set removes spaces/tabs/newlines" | 20260724170000:41-42 | False (F-DBM-10-005), already corrected by 20260802120000. |
| "Mirrors DESCRIPTION_MIN_LENGTH in apps/mobile/src/features/order/locationDescription.ts" | 20260724170000:33-34 | True: `DESCRIPTION_MIN_LENGTH = 5` (:20), `DESCRIPTION_MAX_LENGTH = 500` (:23). |
| "Migration 20260724130000 already replaced the Tap charge description with a constant" | 20260724180000:6-7 | False (F-DBM-10-006). |
| Rollback note: the 20260712120000 body "differs only in the reference_order expression" | 20260724180000:153-154 | True: diff shows only `v_ref_ord` (declaration, assignment, use). |
| "Historical rows are not rewritten" | 20260724130000:40-45 | False after apply for unrelated updates; the project corrected it in 20260724190000 (header :3-26). |
| "anon gets nothing at all" on order_change_events | 20260724200000:364 | True for the table; its sequence stays anon-writable (F-DBM-10-009). |
| place_customer_order "does not re-implement or copy any pricing" | 20260724200000:274-278 | True; four worked orders through this body match hand arithmetic. |
| "Deterministic, so behaviour is reproducible in tests" (prune every 500th id) | 20260724200000:389-391 | Mostly: sequence ids burnt by rolled-back writes can skip a multiple of 500, delaying a prune. Not a finding. |
