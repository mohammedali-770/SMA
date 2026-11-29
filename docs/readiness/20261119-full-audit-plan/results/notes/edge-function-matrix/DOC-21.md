# DOC-21: ownership-rule coverage of Edge Function directories

Method: the checker's `globToRegExp` (copied from
`scripts/docs-check-ownership.mjs`) applied to `git ls-files supabase/functions`
in each tree; a file is covered if any rule's source glob matches it. Positive
control: 28 of the 83 files under `_shared` match, for example `moyasar.ts` and
`webPush.ts`, so the matcher works. Counts are files covered / files in the
directory (tests included).

Pinned tree (fe53628): every function directory is fully covered except
`staff-accounts` (0/5) and `_shared` (28/83). Covered directories: account-delete-process 1/1,
account-delete-request 1/1, account-delete-scheduler 3/3, admin-push-dispatch 1/1,
auth-send-sms-whatsapp 1/1, email-test-config 1/1, lazywait-catalog 1/1,
lazywait-sync 1/1, lazywait-webhook 1/1, operations-alert-dispatch 1/1,
order-intake 1/1, payment-admin-test-return 1/1, payment-initiate 1/1,
payment-refund 1/1, payment-return 3/3, payment-test-config 1/1,
payment-verify 1/1, payment-webhook 1/1, push-dispatch 5/5,
whatsapp-send-otp 1/1, whatsapp-test-config 1/1, whatsapp-verify-otp 1/1,
whatsapp-webhook 1/1.

Uncovered non-test, non-fixture `_shared` modules, pinned tree: `adminAuth.ts`,
`apiKeys.ts`, `cors.ts`, `functionRegion.ts`, `paymentTestCheckout.ts`,
`posPaidFlag.ts`, `secrets.ts`, `supabaseClient.ts`, `syncLog.ts`.
Current tree (50a2241): the same list without `paymentTestCheckout.ts`, and
`staff-accounts` is covered by the added rule.

Not a coverage gap: `supabase/functions/tap-*/**` matches no file in either tree,
by design (the rule keeps it as a tripwire; a synthetic `tap-charge/index.ts`
path matches the glob).

Findings from this matrix: F-DOC-21-002 (fixed), F-DOC-21-003 (open).
