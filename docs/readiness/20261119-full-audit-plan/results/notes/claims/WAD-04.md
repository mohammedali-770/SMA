# Claims made in WAD-04's files, and what they were checked against

| Claim (where) | Checked against | Result |
| --- | --- | --- |
| "Three independent narrowings" (`LoyaltyCampaignsPanel.tsx:278-283`) | `loyalty_multipliers_one_scope`, executed on a clone | False for product plus category (SQLSTATE 23514) (F-WAD-04-006) |
| A scope whose target was deleted falls back to "(deleted)" (`LoyaltyCampaignsPanel.tsx:55-59`) | `on delete cascade` on all three foreign keys (`20260910120000_loyalty_multipliers.sql:84-86`) | The campaign is deleted with its target; the marker appears only before the catalog loads |
| A stopped campaign "stays visible next to the orders it affected" (`LoyaltyCampaignsPanel.tsx:15-17`) | No table references `loyalty_multipliers`; earn rows carry a fixed reason | No link to orders exists (F-WAD-04-007) |
| Deactivate is the primary action, delete the exception (`LoyaltyCampaignsPanel.tsx:15`) | Delete sits beside Stop with a confirm only | Weak; no audit trigger on the table |
| The multiplier "cannot reduce earning: the column CHECK refuses anything outside 1..10" (`LoyaltyCampaignsPanel.tsx:5-7`) | `check (multiplier >= 1 and multiplier <= 10)`, executed | True; `numeric(4,2)` also rounds 1.333333 to 1.33 silently |
| "Paging by name then id: Show more neither repeats nor skips a row" (`LoyaltyLedgerSection.tsx:11-12`) | `.range()` offset paging | True only for a static table (F-WAD-04-014) |
| Tiles read `admin_loyalty_stats()` and are "constant-size" (`LoyaltyLedgerSection.tsx:9`) | `20261008120000_admin_loyalty_stats.sql:46-50` | True: two aggregates over profiles with role customer |
| Tile "Deducted Points Discount Value" / "مستقطعة من قيمة الفواتير المكتملة" (`LoyaltyLedgerSection.tsx:191-197`) | `loyaltyStats.ts:21-24` | False: it is outstanding points times the rate (F-WAD-04-009) |
| "Accountants read; only admins adjust" (`LoyaltyLedgerSection.tsx:40`) | `SettingsPanel.tsx:71`; `adjust_loyalty_points` calls `is_admin()` | True, UI and server |
| "Accountants are view-only" (`LegalDocumentsPanel.tsx:18`) | Inputs disabled; Save hidden; `legal_documents_admin_update` is `is_admin()` | True, UI and server |
| "Save stays disabled until the draft actually differs" (`LegalDocumentsPanel.tsx:22-24`) | `dirty` at `:91`, rendered test | True; it does not stop a blank draft from being saved (F-WAD-04-002) |
| "Accountant is view-only (also enforced by RLS server-side)" (`LiveOrdersPanel.tsx:100`) | `admin_set_order_status` gating is X01's; the UI guard was killed by mutant M1 | UI side confirmed; server side is X01's result |
| "Memoized: this ran on EVERY render" (`LiveOrdersPanel.tsx:121-123`) | `useMemo` at `:124-128` | True |
| The panel owns no subscription or timer (`LiveOrdersPanel.tsx:23-33`) | No `setInterval`, `subscribe` or `useEffect` in the file | True; the two cards own the 60 s reads |
| Opens on outstanding work, `all` one click away (`LiveOrdersPanel.tsx:44-47`) | `DEFAULT_ORDER_FILTER = 'active'` (`ordersView.ts:52`), test `:282-293` | True |
| "A UI that appears to work and then silently fails server-side is worse" (`LiveOrdersPanel.test.tsx:10-13`) | The receipt copy behaviour (F-WAD-04-003) | The principle is honoured for accountants and broken for a concurrent change |
