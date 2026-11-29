# WCO-02 claims register

| Claim | Where | Checked against | Verdict |
| --- | --- | --- | --- |
| Price "symbol always to the LEFT in both RTL and LTR (dir=ltr + isolate)" | `src/components/Price.tsx:2-3` | `:41-49`: span `dir="ltr"`, `unicodeBidi: 'isolate'`, symbol before value | True |
| Price formatting comes from the shared money module, so the console and mobile "cannot drift" | `Price.tsx:7-10` | `:14` imports `design-system/generated/money`; `formatSAR` uses the same `formatAmount` (`src/utils/calculations.ts:70-72`) | True for digits. Drift is prevented by the generator check, not by this file |
| Arabic users hear «ريال سعودي» when `lang` is passed | `Price.tsx:26-31` | Headless Chrome ARIA snapshot: label not exposed on a generic span | False in practice (F-WCO-02-002) |
| Riyal SVG uses the official path data VERBATIM | `src/components/SaudiRiyalSymbol.tsx:2-3` | md5 of both paths equal to `assets/saudi-riyal-symbol.svg`; viewBox equal | True |
| `height: 1em` | `SaudiRiyalSymbol.tsx:4` | `:18` `height: '0.92em'` | False (F-WCO-02-007) |
| MFA gate "is the explanation, not the boundary"; RLS and admin RPCs refuse AAL1 | `src/components/StaffMfaGate.tsx:92-96` | `admin_set_order_status` gates on `is_admin()` (`20260918120000…:618-620`); the AAL2 meaning of `is_admin()` is X01's subject | True for the RPC read here |
| "A verified factor is never removed by this screen" | `StaffMfaGate.tsx:144-145` | `:148` filters `status !== 'verified'` before `unenroll` | True |
| "MFA is not bypassed from this screen" | `StaffMfaGate.tsx:308` | No skip path in the component; upstream Auth refuses AAL1 enrolment when a verified factor exists | True (hosted Auth version not verified) |
| LocationPicker is a "Customer delivery-location picker (web)" | `src/components/mobile/LocationPicker.tsx:17-18` | Only caller is `admin/BranchEditModal.tsx:18-19`; `:65` itself says "the admin" | False (F-WCO-02-001) |
| "When the map token is absent it renders a setup hint" | `LocationPicker.tsx:20-22` | True when the active provider is unconfigured (`:123-130`). With Google configured and no Mapbox token, Mapbox is still constructed and throws | Partly false (F-WCO-02-001) |
| Server table "Mirror[s] src/context/AppContext.tsx ORDER_STATUS_TRANSITIONS" | `20260918120000_loyalty_earn_on_settlement.sql:640` | `AppContext.tsx:256-263` side by side | True today; not tested (F-WCO-02-006) |
| trimOrderWindow "NEVER evicts an unsettled order" | `src/context/AppContext.test.ts:88` | `AppContext.tsx:77-85` keeps every non-delivered, non-cancelled row | True |
