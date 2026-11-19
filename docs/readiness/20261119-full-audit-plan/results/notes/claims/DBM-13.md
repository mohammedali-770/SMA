# Claims checked in DBM-13

| Claim | Where | Verdict |
| --- | --- | --- |
| "Cover exactly the terminal/non-retrying set read by order_integrity_health_summary()" | 20260810113500:16-25 | True: predicate equals the effective WHERE; index-only scan shown by EXPLAIN. |
| "Replace that generic fingerprint with the precise stranded-order condition" | 20260810113500:102-106 | Partly: the generic alert can carry a different cause, which is dropped (F-DBM-13-007). |
| "Deleting a referenced request is restricted so the audit cannot be silently orphaned" | 20260810120000:150 | True, and it does not block erasure: `account_deletion_requests.user_id` is ON DELETE SET NULL, so request rows are never cascaded away. |
| "manual_review_reason is customer-readable … remains the pre-existing server-generated safe reason" | 20260810120000:110-113 | True: the fail branch does not touch it; the note goes only to the admin-only audit table. |
| "This migration preserves application authorization semantics" | 20260810130000:9-10, :25-26 | True: each altered policy keeps its predicate; only `auth.uid()` is wrapped. |
| "A forged cash-order client could therefore create an order the normal UI would never allow" (fixed for cash) | 20260810132000:4-11 | True for cash; the card path still can (F-DBM-13-001). |
| "Same-role calls are idempotent"; "last-admin guard"; "post-lock reauthorization" | 20260810140000:154-155 | True, executed: aal2 admin demoting the only other admin succeeds, demoting the last admin raises 23514, aal1 raises 42501. |
| "only the exact Supabase Auth claim aal2 satisfies staff MFA" | 20260810142000:66-67 | True, executed: `AAL2` and `aal1` false, `aal2` true. |
| "an anonymous caller can never legitimately be staff … remove anon access to role helpers" | 20260810143000:4-11 | True on the final chain: no anon or public policy calls a role helper. |
| "Trigger execution does not require anon/authenticated to hold EXECUTE" | 20260812114500:5-6 | True (PostgreSQL checks EXECUTE on the trigger function at CREATE TRIGGER, not at fire time); the revoke survives later create-or-replace. |
| "A failed order is inert: the scheduled worker cannot claim it again" | 20260813143000:3-5 | True: both claims require `pending`. |
| "`lazywait-sync` does not forward notes today" | 20260819120000:22-23 | No longer true (F-DBM-13-009). |
| "JavaScript's trim() strips all of these, so the two halves agree on every input a customer can type" | 20260819120000:81-84 | True for the seven characters listed; JS counts UTF-16 units, so the client is the stricter side for astral characters. |
| "Read-only production inspection on 2026-08-19 … zero rows exceed 280" | 20260819120000:56-59 | Not verified (no live access). |
| "a profile holding one of these new roles inherits NO privilege from the existing policy surface" | 20260820100000:21-25 | True: `is_admin`/`is_staff` test explicit role lists. |
| "Their intended blast radius is branch availability and branch delivery state — nothing else" | 20260820100500:22-26 | No longer true: `branch_reference_reveal` uses `is_branch_operator` (F-DBM-13-004). |
| "Written exclusively by the trigger on branch_product_availability, so no write path can escape it" | 20260820110000:122-123 | False for DELETE (F-DBM-13-003). |
| "nothing in the chain does `select *` or `%rowtype` against this table" | 20260820110000:37-39 | Not re-verified for later files; the claim is about the chain at the time of writing. |
| Full-text md5 `94cd6fdb63ee…`, `76cad20a77c2…`, `a20a4d2f5547…`; order note `90ac03009e71…` and skel `0262280dd198…` | docs/MIGRATIONS.md §28, §31, row 57 | All recomputed equal on the bases those sections state (detail in the schema-state note). |
