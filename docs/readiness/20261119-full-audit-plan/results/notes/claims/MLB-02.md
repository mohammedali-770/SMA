# MLB-02 claims register

| Claim | Where | Verdict |
| --- | --- | --- |
| Both scrubbing layers apply to every outgoing event, transaction and breadcrumb | `apps/mobile/src/lib/observability/sanitize.ts:5-6` | False for native-layer events and native breadcrumbs (F-MLB-02-001) |
| Passing raw provider errors cannot leak PII | `apps/mobile/src/lib/observability/index.ts:15-17` | Overstated: spaced or Arabic-Indic phone numbers, names and notes pass (F-MLB-02-002) |
| The expected list is deliberately conservative; anything not matched is captured | `apps/mobile/src/lib/observability/classify.ts:18-19` | Overstated: single-word patterns drop unrelated faults (F-MLB-02-003) |
| Web DSN constant is pinned equal to the mobile default by a test | `apps/mobile/src/lib/observability/webConfig.ts:16-21` | True (`webConfig.test.ts:9-11`) |
| Web enable switch has the same semantics as mobile | `apps/mobile/src/lib/observability/webConfig.ts:94-98` | True, tested over all 24 input combinations (`webConfig.test.ts:84-97`) |
| `config.ts` must never be imported into the Vite bundle | `apps/mobile/src/lib/observability/webConfig.ts:12-13` | Holds: the Vite caller imports only `webCore.ts`, which does not import `config.ts`; the comment names the module as `../config` (F-MLB-02-005) |
| ExpoRouter integration is removed by configuration, not by accident | `apps/mobile/src/lib/observability/config.ts:57-73`, `docs/SENTRY_OBSERVABILITY.md:30-40` | True: `integrations: withoutDisabledIntegrations` at `index.ts:118`, name matches the installed SDK |
| Native build never loads the web core | `apps/mobile/src/lib/observability/webCore.ts:9-11` | True: `index.ts` does not import `webCore` |
| Same subsystem union as `./index.ts` | `apps/mobile/src/lib/observability/index.web.ts:26` | True today (13 identical members); no test pins it |
| Navigation latch releases on focus, on timeout, and leaves no timer on dispose | `apps/mobile/src/lib/navigationLatch.ts:28-33` | True (tests run, timer mutant killed) |
