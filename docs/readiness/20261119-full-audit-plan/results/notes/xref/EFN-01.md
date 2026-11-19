# Cross-references from EFN-01

For EFN-02 (`admin-push-dispatch`, `webPush.ts`, `smtpTarget.ts`,
`email-test-config`):

- `admin-push-dispatch/index.ts:439` feeds queued rows through
  `requestFromQueueRow` with no size check; an oversized notice throws inside
  the send `try` and is counted as a per-device failure (F-EFN-01-002).
- TTL from a direct request is not range-checked in `adminPush.ts`; the only
  clamp is `webPush.ts:397` (0 to 86400). Confirm it stays.
- `email-test-config/index.ts` reads `pub.reply_to` raw into `replyTo` and
  `payload.to` is checked only by `EMAIL_RE`; neither is a connection field
  and `emailTestConfigWiring.test.ts` does not cover them. Check header
  injection in denomailer.
- `admin-push-dispatch` is loadable through `__fixtures__/handlerFakes.ts`
  (probed: service-role queue POST answers `200 not_configured`); the fake
  lacks `.delete()`.

For EFN-03 (`push-dispatch`, `operations-alert-dispatch`):

- `push-dispatch/index.ts:571-615`: the cancelled-order skip reads
  `orders.status` before the claim; the pre-send fence
  (`validate_pos_sync_notification_before_send`) does not re-check it
  (F-EFN-01-006).
- `operations-alert-dispatch/index.ts:249, :268, :279`: three completion writes
  carry the fencing token; the wiring test would not notice one being dropped
  (F-EFN-01-003).

For DBM / X01 (admin push migrations):

- `save_admin_push_subscription` checks only non-empty endpoint, p256dh and
  auth after `is_admin()`, and its upsert on `endpoint` REASSIGNS an existing
  row to the calling admin (body comment, clone). An admin who knows another
  admin's endpoint can take that device over; endpoints are capability URLs.
- `products.name_ar/name_en`, `product_variants.name_*`, `branches.name_*` are
  unbounded `text` (clone), which is what lets closure copy exceed the Web Push
  record (F-EFN-01-002).
- The `claim_admin_push_notifications` signature defaults `p_max_attempts` to 3;
  the handler never passes it.

For CIW / X05 (gates):

- Nothing type-checks `supabase/functions/**/*.test.ts`: `tsconfig.json`
  excludes `supabase/functions`, and `deno check` covers only
  `supabase/functions/*/index.ts` (`production-gates.yml:113`) (F-EFN-01-001).
