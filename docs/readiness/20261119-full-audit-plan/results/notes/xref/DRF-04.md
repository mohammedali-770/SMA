# Cross-references from DRF-04 (card-payments reviews and generated reference)

What these seven files point at, and what a later package should confirm from the other side. Targets were resolved at `04eb351`, at the pin `fe53628` and at the tip `50a2241`.

| From | Target | Resolves | For |
| --- | --- | --- | --- |
| `privacy_policy.review.md:16-32` | `anonymize_account_data` and the payment_records foreign keys | yes; defect real at the pin | F-DBM-04-001 (fixed at the tip by the 20261023 payment_records_retention_and_limits migration; whether applied in Production is unknown) |
| `store_answers.review.md:82` | `begin_checkout_session` has no phone-verified or order-limit check | yes; true at the pin and at the tip | PG-17 in `results/cross/X03-payments-refunds.md`; the DBM package that owns the 20260826 and 20261020 definitions |
| `privacy_policy.review.md:60-62` | `paymentSync.ts` update-online-payment call | removed at the pin; helper `lazywaitApi.ts:642` remains | F-DOC-14-008, X03 PG-09 |
| `proxy_comparison_pricing.review.md:116` | runtime 1.68.0 against 1.69.0, `moyasarHttp.ts:24` | the comment still says 1.68.0 | F-DLG-02-006, F-DOC-14-010 |
| `payment_policy.review.md:33-41` | saved payment session, `pendingSession.ts`, `CheckoutScreen.tsx` | yes; `abandon` exists but only for a changed cart | PG-04 in X03; the mobile checkout package |
| `payment_policy.review.md:26-32` | `compute_order_snapshot` loyalty cap | yes, 20260924 place_order_variant_availability migration lines 460-463 | the DBM package for that file, F-DRF-04-002 |
| `docs/reference/README.md:26` | `package.json` script `docs:check`, `scripts/docs-generate.mjs:696` | yes | the SCR package that audits the generator (F-DRF-04-003) |
| `docs/reference/app-surface.md:19-23` | `apps/mobile/src/app` route files and `returnPath.ts:29-34` | yes | the mobile routing package (F-DRF-04-005) |
| `docs/reference/ci-and-scripts.md:17-28` | `.github/workflows/*.yml` | yes, ten of ten | the CIW package |
| `docs/reference/*.md` (all three) | `scripts/docs-generate.mjs --check` | passes at the pin and the tip; fails when a generated file is edited (seeded and reverted in a scratch export) | the SCR package: the generator is where F-DRF-04-004 and F-DRF-04-005 are fixed |
