# Claims checked in EFN-01

| Claim | Where | Verdict |
| --- | --- | --- |
| `adminPushWiring.test.ts` fails if the admin push handler references `push_devices` or `promos_enabled` | CLAUDE.md §7 | holds: `adminPushWiring.test.ts:57-63`, on comment- and import-stripped source |
| `_shared/pushReadyCopyWiring.test.ts` pins the branch, the widened select and both bodies | CLAUDE.md §7 | holds for the branch (`:54`), the select (`:49`) and both pickup bodies (`:78-79`); the delivery body is pinned only negatively (`:65-71`) |
| `admin-push-dispatch` "imports Deno-only modules, so CI can never execute it" | `adminPush.ts:5-6` | false since #478: loads and runs over `handlerFakes.ts` (F-EFN-01-005) |
| Vitest "cannot load" `push-dispatch` | `pushDispatchTimeoutWiring.test.ts:9-11`, `pushReadyCopyWiring.test.ts:8-10` | false: `pushPosSyncCancelled.test.ts` in this package runs it (F-EFN-01-005) |
| Vitest cannot load `operations-alert-dispatch` / `email-test-config` | `alertDispatchWiring.test.ts:9-10`, `emailTestConfigWiring.test.ts:17-18` | holds: both import denomailer by `https://` URL |
| Both modes "share one send path" | `adminPush.ts:75-77` | partly: they share the send, not the size validation (F-EFN-01-002) |
| "fences every completion write with that same token" | `alertDispatchWiring.test.ts:77` | the handler does; the test does not prove it (F-EFN-01-003) |
| `save_admin_push_subscription` checks only that the endpoint is non-empty | `adminPush.ts:281-283` | holds (clone body: `coalesce(trim(p_endpoint), '') = ''` after `is_admin()`) |
| `public/sw.js` reads every key `buildPayload` emits and no other | `adminPush.ts:193-195` | holds: `sw.js:95-111` reads title, body, url, lang, dir, tag, at |
| The 10 s Expo timeout matches `admin-push-dispatch` | `pushDispatchTimeoutWiring.test.ts:100` | holds: `push-dispatch/index.ts:66`, `admin-push-dispatch/index.ts:77` |
