# EFN-03 cross-references

- **EFL (`lazywait-sync/index.ts:795-830`)**: the `pos_sync` drain aborts its
  call to `push-dispatch` after 8 s (`AbortSignal.timeout(8000)`), while
  `push-dispatch` allows each Expo chunk 10 s. Whether the edge runtime keeps
  running the abandoned request, and therefore whether a slow send still
  finalizes, belongs to that package.
- **WAD (`src/lib/api.ts:983-996`, `src/context/AppContext.tsx:266-267`)**: the
  console's `setStatus` is the only caller of `push-dispatch` `order_status`,
  fire-and-forget. Check whether the console can write the same status an order
  already has, which is the only way the `received` push is reachable
  (F-EFN-03-006). The comment at `api.ts:989-992` says "a repeated call never
  double-sends", which F-EFN-03-004 contradicts.
- **GOV-03 (CLAUDE.md §7)**: two claims there are wrong at this tree: that
  `order-intake` and `lazywait-webhook` use the service-role path of
  `push-dispatch` (F-EFN-03-003), and that `received` is reached by "a real
  transition made by a human" (F-EFN-03-006).
- **EFN-02 (`_shared/smtpTarget.ts:106-107`)**: `from_email` and `from_name`
  are only trimmed; control characters pass (F-EFN-03-012).
- **DBM (migration `20260903120000_operations_alert_email_dispatch.sql` and
  the producers of `operations_alert_outbox`)**: `subject_safe` is written
  into a raw `Subject:` line by denomailer (`client/basic/client.ts:99`).
  Confirm the producer strips CR/LF from it.
- **X-audit on alerting**: F-EFN-03-001 and F-EFN-03-002 together mean an SMTP
  outage of roughly 25 minutes permanently drops queued alert mail; whether the
  in-app inbox or a health monitor would surface that is a cross-cutting
  question.
