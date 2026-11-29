# WAV-03 claims checked

| Claim | Where | Verdict |
| --- | --- | --- |
| "TypeScript now forces this map to be updated before the frontend can compile" protects against a new backend card | `HealthSystemCard.tsx:32-38` | Overstated: only for the client's own union; server payload is cast (F-WAV-03-003) |
| "`healthView.test.ts` now pins the set" of branch-availability metrics | `HealthSystemCard.tsx:171-172` | False: the pin is in `HealthSystemCard.test.tsx` (F-WAV-03-005) |
| Card covers "item, size, option and delivery closures" | `HealthSystemCard.tsx:99` | Partly: no delivery-pause counter rendered (F-WAV-03-005) |
| Cancel is kept out of the select because it is one stray movement away from a financial effect | `OrderReceiptModal.tsx:37-39` | True of cancel; equally true of `delivered`, which is in the select (F-WAV-03-001) |
| Accountant view-only "also enforced by RLS" | `OrderReceiptModal.tsx:6-7` | Wrong mechanism: `is_admin()` in a definer RPC (F-WAV-03-010) |
| Delivery sync "blocked pending Lazywait delivery payload confirmation" | `OrderReceiptModal.tsx:347` | Stale per CLAUDE.md §8 (F-WAV-03-010) |
| `RULE_CODES` "MUST MATCH" the watchdog rules | `integrityView.ts:116-125` | True at the pinned tree: 18 for 18 |
| Codes are extracted from the guard, so a mismatched guard cannot pass | `integrityRuleParity.test.ts:23-26` | Overstated: regex matches any `v_rules->>'X'` (F-WAV-03-012) |
| Triage controls hidden because the RPCs are `is_admin()`-gated | `IntegrityTable.tsx:9-12` | True (20260721170000 ack and suppress) |
| Every integrity field comes from staff-gated no-PII projections | `OrderIntegrityPanel.tsx:21-23` | True for the timeline: admin-only free text is nulled for non-admins |
