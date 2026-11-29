# Cross-references: DOC-20

- `docs/WHATSAPP_LOGIN.md` names `OWNER_ACTIONS.md` sections 5, 25, 28, 35 (via the deletion doc), 48 and 16 (by implication). Section 5 is the wrong target for the test-config redeploy; the real record is section 16 row 6 (F-DOC-20-007). Sections 25 (webhook app secret), 28 (alert dispatch Vault secret) and 48 (server input bounds) resolve correctly.
- `docs/ownership.json` maps WhatsApp code to `WHATSAPP_LOGIN.md` and account-deletion code to `account-deletion-scheduler.md`, so those two are CI-guarded. `docs/ZERO_TAP_SIGN_IN.md` and `docs/lazywait-delivery-open-questions.md` are in no ownership rule (the `lazywait-pos` rule owns `LAZYWAIT.md` and the API reference only), which is how the is_paid wiring on 2026-11-19 reached code without this document being touched (F-DOC-20-001).
- Callers of the dead `serializeCreateOrder` in `_shared/lazywaitApi.ts`: its own test only (F-DOC-20-013), for the Lazywait package owners.
- `supabase/migrations/20260716…_account_deletion_scheduler_runtime.sql:4-7` header repeats the "cron job created separately" claim that `..._job.sql:62` contradicts (F-DOC-20-003).
