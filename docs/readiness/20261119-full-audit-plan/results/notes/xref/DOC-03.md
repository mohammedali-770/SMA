# Cross-references from DOC-03

- The generated `docs/reference/environment.md` omits `MOYASAR_PROXY_URL` and `PAYMENT_ALLOW_TEST_CHECKOUT`: the generator matches only a literal `Deno.env.get('NAME')`, and both are read through named constants (`moyasarHttp.ts:47`, `paymentTestCheckout.ts:21,25`). Relevant to the generator package and to F-DOC-03-002.
- `push-dispatch` reads `EXPO_ACCESS_TOKEN` at `index.ts:222` (pinned) and `:271` (current); `BACKUP_RECOVERY.md` says it uses none. See F-DOC-03-001; GOV-03 and EFN-03 recorded related points.
- Branch deletion cascades to audit tables (`branch_delivery_events`, `branch_reference_reveals`) and `staff_branch_assignments`: F-DOC-03-005, relevant to the schema packages.
- The local chain harness stubs `cron` (schedule and unschedule only), so any runbook SQL using `cron.alter_job` cannot be executed locally.
