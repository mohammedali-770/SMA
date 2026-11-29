# WCO-01 claims register

| Claim | Where | Verdict |
| --- | --- | --- |
| Map search hosts are allowed by the CSP | `src/components/MapSearchBox.tsx:24` | true: `vercel.json` connect-src lists `https://places.googleapis.com` and `https://api.mapbox.com` |
| Mapbox query biased "without hard-restricting" | `MapSearchBox.tsx:91-92` | false, likely: `country=sa` restricts (F-WCO-01-003) |
| `coupons_admin_all` is the table's only policy, gated on `is_admin()` | `AdminDashboard.tsx:336-338` | true per `supabase/migrations/2026-07-07-1204 …_coupons.sql:35-38`; no other coupons policy found in migrations |
| Server refuses an order from an account without a verified phone | `AuthScreen.tsx:22-23` | true per `supabase/migrations/2026-10-05-1200 …_server_input_bounds.sql:471-477` |
| "Our team has been notified automatically — no data was lost." | `ObservabilityErrorBoundary.tsx:53` | not guaranteed (F-WCO-01-008) |
| Test "puts the SAMA glyph before the digits" | `Price.contract.test.tsx:77` | does not test position; mutant survived (F-WCO-01-004) |
| Test "captures a render error once" | `ObservabilityErrorBoundary.test.tsx:44` | does not test once; mutant survived (F-WCO-01-004) |
| External email delivery reachable since 2026-09-07 | `AdminDashboard.tsx:356-360` | consistent with `CLAUDE.md` §8 record; not re-verified live |
