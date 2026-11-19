# Cross-references from EFN-02

- `_shared/adminPush.ts:320` (EFN-01) says "None of the four push
  services", but `DEFAULT_PUSH_SERVICE_HOSTS` (`:260-266`) has five. The same
  miscount is in `admin-push-dispatch/index.ts:85` (F-EFN-02-005).
- `verify_admin_push_dispatch_signature`
  (`…_admin_push_closure_notifications.sql:551-603`, DBM) records
  no nonce and signs only `nonce.timestamp`. The comment at `:546` says
  `verify_operations_alert_dispatch_signature` (`…_operations_alert_dispatch_scheduler.sql`) has the same
  shape. EFN-03 and the DBM packages should check whether a replayed header set
  there lets a caller drive a body-selected action (F-EFN-02-001).
- `admin-push-dispatch` accepts `mode: 'direct'` from the `scheduler` caller,
  while the pg_cron driver (`…_admin_push_closure_notifications.sql:709`) only ever sends
  `mode: 'queue'`. EFN-01 owns `mayDrainQueue` and `scopeFor`
  (`adminPush.ts:35-61`).
- `public/sw.js:56-59` keeps a notification click on the same origin and away
  from `/app`. That is the only bound on the `url` field `parseNotificationRequest`
  accepts unvalidated (`adminPush.ts:170`). The web/PWA package should confirm
  it.
- `email-test-config` passes `from_name`, `from_email` and `reply_to` from
  `integration_settings.public_config` to denomailer unescaped
  (`email-test-config/index.ts:79`, `:92-94`). So does
  `operations-alert-dispatch` through `parseSmtpTarget` (EFN-03 to confirm). The
  console form that writes those fields is in a WLB/W* package.
