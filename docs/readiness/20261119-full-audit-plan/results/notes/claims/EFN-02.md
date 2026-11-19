# Claims checked in EFN-02

| Claim | Where | Verdict |
| --- | --- | --- |
| `alertDispatchWiring` pins the absence of `allowUnsecure` | `smtpTarget.ts:40-42` | false: the pins are in `smtpTarget.test.ts:316` and `emailTestConfigWiring.test.ts:126` (F-EFN-02-004) |
| "the four browser push services in `DEFAULT_PUSH_SERVICE_HOSTS`" | `admin-push-dispatch/index.ts:85` | false: five (F-EFN-02-005) |
| "A refusal is terminal for the row" | `admin-push-dispatch/index.ts:308-309` | false: the row is retried and never pruned (F-EFN-02-002) |
| The scheduler "proves itself with an HMAC" | `admin-push-dispatch/index.ts:41-45` | partly true: it proves the secret was used within ±600 s, not that this request came from the scheduler (F-EFN-02-001) |
| Nothing here touches `push_devices` | `admin-push-dispatch/index.ts:31-38` | true: every `.from` and `.rpc` call checked |
| `vitest.config.ts` runs `supabase/functions/**/*.test.ts` in Node | `webPush.ts:13-17` | true (`vitest.config.ts:15`) |
| The suite matches the RFC 8291 §5 ciphertext byte for byte | `webPush.ts:19-25` | true: test `webPush.test.ts:65-73` passes locally |
| Before 2026-11-11 the test button returned up to 300 characters of the error | `email-test-config/index.ts:7-14` | not checkable at the pinned tree (history); the current code returns no error text, which is pinned by `emailTestConfigWiring.test.ts:99-121` |
| Admin gate is role AND AAL2 | `email-test-config/index.ts:45-53`; `admin-push-dispatch/index.ts:177-183` | true (`adminAuth.ts:98-129`) |
| `email-test-config` header: "ADMIN-only (verify_jwt=true + is_admin check)" | `email-test-config/index.ts:1` | true (`config.toml:76-77`) |
