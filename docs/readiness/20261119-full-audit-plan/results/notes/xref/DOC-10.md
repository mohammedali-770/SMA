# Cross-references from DOC-10

- `docs/LOYALTY.md:602` and `:676-680` contradict `20260918120000` and `20260921120000`. Same defect as `F-DLG-05-001` (the draft's copy of live terms v2.2) and PG-22 in `docs/readiness/20261113-card-payments-gaps.md`. Anyone fixing the terms should fix `LOYALTY.md` in the same change.
- `LocationPickerMap.web.tsx` has no `gm_authFailure` hook and no Sentry report, unlike the native file (F-DOC-10-005). Relevant to any package auditing observability coverage.
- The Maps JS `Geocoder` call at `LocationPickerMap.web.tsx:128` depends on the Geocoding API being allowed on the live key (F-DOC-10-004): a Phase 7 dashboard check, not a repository one.
- `docs/ownership.json` rule `maps` omits the web picker and `app.json`; no rule covers `docs/NODE_VERSION.md` (F-DOC-10-007).
