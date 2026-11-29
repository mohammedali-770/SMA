# Findings: deno

### F-DYN-deno-001 The Deno handler-test gate executes one handler; 17 of 24 Edge Functions have no test that runs their handler

- Severity: medium
- Aspect: test coverage, authorization gates, CI gates
- Where: `.github/workflows/production-gates.yml:121`; `supabase/functions/account-delete-scheduler/handler_test.ts`
- Effective: yes (this is what the required "Edge Function typecheck (Deno)" job runs)
- What is wrong: The glob `supabase/functions/*/*_test.ts` matches a single file. Across all 24 functions, handler execution exists only for account-delete-scheduler (Deno) and six functions covered by Vitest through an imported handler (lazywait-sync, push-dispatch, payment-initiate, payment-verify, payment-refund, payment-webhook). Seventeen functions are never executed by any test. Six of those have `verify_jwt = false`, so their own check is the only gate on the path: account-delete-process, admin-push-dispatch, auth-send-sms-whatsapp, lazywait-webhook, operations-alert-dispatch, whatsapp-webhook. For these the tests read source text (`*Wiring.test.ts`) or test extracted helpers. whatsapp-send-otp and whatsapp-verify-otp are referenced by no test file.
- Evidence: `deno test --no-lock --node-modules-dir=none --allow-env supabase/functions/*/*_test.ts` runs "10 tests from ./supabase/functions/account-delete-scheduler/handler_test.ts", exit 0. `git ls-files 'supabase/functions/**/*test*'` lists 61 files; only 7 import a `handler.ts` or `index.ts` (grep for `index`/`handler` imports), of which 6 are Vitest files covering lazywait-sync and push-dispatch, plus `_shared/__fixtures__/paymentRuntime.ts:64-67` for the four payment functions. Full matrix in `deno.md`.
- How to reproduce or confirm: from a checkout of 6220ee3, `grep -rln "import('../.*/index.ts')\|paymentRuntime" supabase/functions` and compare with `ls supabase/functions`; run the deno test command above.
- Impact: A regression in a signature gate, admin gate or fail-closed branch of those handlers is caught only if a source-text assertion happens to cover it. A wiring test passes if the text is present, whether or not the handler behaves. This is the shape that `CLAUDE.md` section 6 describes for payment-test-config ("a payment change cannot ride in under an auth fix" is pinned by reading source).
- Confidence: confirmed for the counts; that a behavioural gap results for any one function needs that function's wiring test read (cross audit X09).
- Suggested fix: direction only: extend the `handler_test.ts` pattern (stub `fetch`, no `--allow-net`) to the `verify_jwt = false` gates first.
- Live step implied: none

### F-DYN-deno-002 `_shared/lazywaitApi.ts` is not imported by any Edge Function entrypoint, so the Deno gate never typechecks it

- Severity: info
- Aspect: CI gates, dead code
- Where: `supabase/functions/_shared/lazywaitApi.ts`; `.github/workflows/production-gates.yml:113`
- Effective: yes
- What is wrong: `deno check` starts from `*/index.ts` only, and no index.ts reaches this module. The only other mentions in non-test sources are comments (`_shared/rest.ts:56`, `_shared/lazywait.ts:1155`); two Vitest files import it. `deno info` on all 24 entrypoints reaches 55 modules, and this is the only non-test source module outside that set. Run directly, it typechecks (exit 0), so nothing is broken today.
- Evidence: `deno info --json` union vs `git ls-files` (see `deno.md`, section 3); `deno check .../lazywaitApi.ts` exit 0.
- How to reproduce or confirm: the commands in `deno.md` section 3.
- Impact: A type error introduced in this module would not fail the Deno job. Low, because no function uses it.
- Confidence: confirmed.
- Suggested fix: direction only: either add it to the check list or note it as library-only.
- Live step implied: none
