# Findings: WAD-09 (Console: admin panels)

Pinned tree: `fe53628` plus the plan. Current tree: `50a2241` (`auditcur3`). Eleven files read in full, line 1 to last. Of the eleven, ten are byte-identical in the current tree; `adminLocales.ts` differs only by added keys (`verify_admin_only`, five `brand_*` keys, English and Arabic).

No critical or high finding. The authorization boundaries these panels sit on were checked and hold: `admin_set_user_role` (`20260810140000_staff_role_administration.sql:40-110`) gates on `is_admin()` before and after an advisory lock and refuses to demote the last administrator; the `staff-accounts` Edge Function (`supabase/functions/staff-accounts/index.ts:85-97`) gates on `is_admin()` (role and AAL2), allow-lists `branch_staff` and `call_center`, refuses to touch its own caller, and re-asserts the gate before each service-role mutation; `whatsapp-test-config` (`index.ts:31-34`) gates the same way. An accountant never reaches these panels (`IntegrationsPanel.tsx:133` renders only a notice for `isAccountant`).

Local database: the local Postgres server was not running in this session (no socket under `/var/run/postgresql`), so nothing was executed against a database. Items that would have been confirmed on a clone are marked as such.

### F-WAD-09-001 The first dashboard tile is labelled "Today's Gross Sales" but shows all-time delivered revenue

- Severity: medium
- Aspect: Documentation truth, Money and time (lens 7), Internationalisation (X14)
- Where: `src/components/admin/adminLocales.ts:9` (`stats_revenue`), `:122` (Arabic `إجمالي المبيعات اليومية`), `:123` (Arabic `stats_orders` `الطلبات النشطة اليوم`); `src/components/admin/StatsPanel.tsx:80,128-132`; SQL `admin_order_stats` in `supabase/migrations/20260806130000_admin_ranged_orders_and_stats.sql:173-208`
- Effective: yes
- What is wrong: The tile heading says today (English "Today's Gross Sales", Arabic "daily sales total"), but the figure is `stats.delivered_revenue`, which the function computes as `sum(o.total) filter (where o.status = 'delivered')` over the whole `orders` table, with no date predicate. The caption underneath ("From delivered orders") is true; the heading above it is not. The Arabic orders tile says "active orders today" for a count that is not date-bound either. The header comment in `StatsPanel.tsx:33-43` records that two other mislabels were corrected and says the numbers must not claim what they do not compute, but this one was left, and `StatsPanel.test.tsx:180-188` explicitly exempts the tiles from its "says nothing about a period" check ("the KPI tiles above carry their own long-standing ADMIN_LOCALES copy").
- Evidence: `adminLocales.ts:9`: `stats_revenue: 'Today\'s Gross Sales',`. `StatsPanel.tsx:80`: `const totalRevenue = stats?.delivered_revenue ?? 0;`. SQL `20260806130000...sql:188`: `coalesce(sum(o.total) filter (where o.status = 'delivered'), 0) as delivered_revenue` from `public.orders o` with no `where`. Search validated: `grep -rn "Today's Gross\|Gross Sales" src` finds the heading in `adminLocales.ts` and no test that asserts it.
- How to reproduce or confirm: open the Stats tab on a project with delivered orders older than today; the tile equals the all-time delivered total. Locally: `select sum(total) filter (where status='delivered') from orders` against a clone of the chain with fixtures of two different days.
- Impact: an administrator or accountant reads cumulative revenue as today's takings (cash-up, daily target, staff bonus conversations). The error grows every day the product trades, so it is least visible at launch and most wrong later.
- Confidence: confirmed (label and SQL both quoted); the live figure was not read.
- Suggested fix: direction only: either relabel to match the computation (all-time delivered revenue), or add a date window to the aggregate (Riyadh day) and keep the label. Apply the same decision to the Arabic orders tile.
- Live step implied: a relabel is console-only (deploys on merge). A date-windowed aggregate needs a migration, which is an owner-approved apply (CLAUDE.md §5, §8).
- Fixed since the pinned commit: no. Current: `src/components/admin/adminLocales.ts:9`, `:130`, `:131` (`auditcur3`).

### F-WAD-09-002 Branch sales, average ticket and "active orders" count cancelled and never-paid orders, so the tiles do not reconcile with each other

- Severity: medium
- Aspect: Money and time (lens 7), Correctness (lens 1)
- Where: `supabase/migrations/20260806130000_admin_ranged_orders_and_stats.sql:184-208` (`admin_order_stats`); `src/components/admin/StatsPanel.tsx:83-85,94-102,138-143,148`; `src/components/admin/view/stats/branchSales.ts:5-9`
- Effective: yes
- What is wrong: `total_amount` is `sum(o.total)` over every row of `orders`, and each branch's `sales` is `sum(o.total)` grouped by branch, with no filter on `status` or `payment_status`. So the "Average Ticket Value" tile (`total_amount / total_orders`) and the ranked "Branch sales" bars include cancelled orders and orders whose payment never completed (`orders.payment_status` defaults to `'pending'`, `20260707120500_orders.sql:29`, and `status` defaults to `'received'`, `:21`). "Total Active Orders" counts `status not in ('delivered','cancelled')`, so an unpaid online order stays "Active" until somebody cancels it. The revenue tile alone uses delivered orders, so the revenue tile and the sum of the branch bars are different numbers by design. `branchSales.ts:5-9` documents this in a code comment; nothing on screen says so (`BranchSalesSection.tsx:139` renders the heading "Branch sales" with no qualifier, and `grep -n "cancel\|unpaid\|paid" view/stats/*.tsx` finds none outside tests).
- Evidence: SQL `:186-190`: `count(*) as total_orders, coalesce(sum(o.total), 0) as total_amount, ... count(*) filter (where o.status not in ('delivered','cancelled')) as active_orders from public.orders o`; per branch `:193-200`: `coalesce(sum(o.total), 0) as sales ... group by o.branch_id`. Function comment `:218-219`: "including total_amount spanning every status".
- How to reproduce or confirm: on a local clone insert one delivered order for 100 and one cancelled order for 100 in a branch; the branch bar and the average ticket both read 200 / 100, the revenue tile reads 100.
- Impact: branch ranking and average ticket are overstated by cancelled and abandoned orders; the owner compares branches on a figure that includes refused or unpaid food. The "Active" count is inflated by unpaid online orders (online payment is frozen today, so the effect is small now and returns when it is enabled).
- Confidence: confirmed for the computation; likely for the unpaid-order population (depends on how many unpaid rows exist in Production, which was not read).
- Suggested fix: direction only: aggregate on a defined settled population (not cancelled; paid or cash) and show the same definition on every tile, or label each figure with what it spans.
- Live step implied: SQL change needs an owner-approved migration apply (CLAUDE.md §5, §8); console copy alone does not.
- Fixed since the pinned commit: no. Current: `src/components/admin/StatsPanel.tsx:83-102` (unchanged), and the only migrations defining the function are still `20260806130000` and the loyalty-stats file that merely cites it.

### F-WAD-09-003 The branch-deletion confirmation names two cascades; the database removes at least a dozen kinds of dependent rows

- Severity: medium
- Aspect: Destructive actions (§5.6), Truth of comments (lens 8), Data (lens 6)
- Where: `src/components/admin/branchDeletion.ts:13-24` (copy), `src/lib/branchDeletion.ts:1-10` (the stale model it was written from), `src/components/admin/BranchPoliciesPanel.tsx:87-88` (caller); cascading foreign keys listed below
- Effective: yes
- What is wrong: the prompt says the delete "also deletes its delivery area and all product-availability settings" and then asks the admin to type the name. The branch row is referenced `on delete cascade` by many more tables, added after that copy was written. Quoted from the migration files:
  - `20260820100500_ops_branch_scoping.sql:40` `staff_branch_assignments.branch_id ... on delete cascade` (every operator pinned to the branch is silently left with a `branch_staff` role and no branch; the same repo's own comment says such an account "can sign in and see nothing", `staffAccounts.ts:44-45`)
  - `20260728120000_discounts_campaigns.sql:52` `campaigns.branch_id ... on delete cascade` (a discount campaign scoped to the branch is deleted)
  - `20260910120000_loyalty_multipliers.sql:87` `loyalty_multipliers.branch_id ... on delete cascade` (a branch-scoped points campaign is deleted, live or scheduled)
  - `20260917120000_branch_reference_entries.sql:49,82` (the cashier reference sheet and its reveal audit rows; see F-WAD-09-005)
  - `20260820110000_branch_availability_snooze.sql:80`, `20260820120000_branch_delivery_control.sql:63,85,101`, `20260820140000_branch_modifier_availability.sql:23`, `20260916120000_branch_delivery_requests.sql:43`, `20260923120000_branch_variant_availability.sql:52` (closure, delivery-control, modifier and size availability rows and the delivery-request history)
    The client-side guard model in `src/lib/branchDeletion.ts:1-10` states the same two-table picture ("CASCADES a branch's delivery zone ... and its product-availability rows"). Only `orders` (`on delete restrict`, `20260707120500_orders.sql:18`) and `checkout_sessions` (no action, `20260712160000_checkout_sessions.sql:35`) block the delete; neither is mentioned beyond "existing orders".
- Evidence: the migration lines above; `branchDeletion.ts:20-21`: `'This also deletes its delivery area and all product-availability settings, and cannot be undone. '`. `branchDeletion.test.ts:20-32` pins exactly that two-item text, so a test passes while the copy is incomplete.
- How to reproduce or confirm: on a local clone, `select conrelid::regclass, confdeltype from pg_constraint where confrelid='public.branches'::regclass and contype='f'` and count `'c'` rows. Not executed (no local database was running); the list above is read from the migration sources and is a floor, not a count.
- Impact: an administrator who deletes a branch that has never taken an order (the case the guard allows) loses operator pinning, branch-scoped campaigns and the branch reference sheet without being told. The type-the-name step is meant to guarantee an informed decision; it does not state the real effect. Consequence is data loss that cannot be undone from the console.
- Confidence: confirmed from source; the live schema was not read (a later migration could in principle alter an FK, the current tree has the same 17 `references public.branches` lines).
- Suggested fix: direction only: derive the cascade list from the live foreign keys (or an RPC that returns per-table counts) and show the counts in the prompt, or make "deactivate" the only console path and keep delete as an operator task.
- Live step implied: none for copy (console deploys on merge); a server-side count RPC would be a migration apply.
- Fixed since the pinned commit: no. Current: `src/components/admin/branchDeletion.ts:20-21` and `src/components/admin/BranchPoliciesPanel.tsx:87` (identical).

### F-WAD-09-004 The deletion prompt tells the admin to use a «إغلاق الفرع» / "Close Branch" toggle that is labelled "Close Branch Maintenance", in English only

- Severity: low
- Aspect: Internationalisation (X14), Truth of comments and names (lens 8)
- Where: `src/components/admin/branchDeletion.ts:18,22`; `src/components/admin/view/branches/BranchCard.tsx:281`; `src/lib/branchDeletion.ts:76-82`
- Effective: yes
- What is wrong: the Arabic prompt says to deactivate via the button «إغلاق الفرع», and the English one via the "Close Branch" toggle. The control the admin actually sees is `{branch.isActive ? 'Close Branch Maintenance' : 'Open Branch Operational'}`, a hard-coded English string with no Arabic branch even when the console is in Arabic. A Arabic-reading administrator is directed to a button that does not exist under that name.
- Evidence: `BranchCard.tsx:281`: `{branch.isActive ? 'Close Branch Maintenance' : 'Open Branch Operational'}`. Search validated on a known positive (the prompt copy is found): `grep -rn "إغلاق الفرع" src supabase --include=*.ts --include=*.tsx` returns only `branchDeletion.ts:18`, `branchDeletion.test.ts:40`, `src/lib/branchDeletion.ts:80` and `src/lib/branchDeletion.test.ts:63`, all prompt copy or tests, and no UI label. The English control string at `BranchCard.tsx:281` is found by `grep -rn "Close Branch" src`.
- How to reproduce or confirm: open Branches in Arabic; read the card toggle and the delete prompt.
- Impact: the safe alternative the prompt recommends is hard to find for the Arabic reader; low because the toggle is visible on the same card.
- Confidence: confirmed.
- Suggested fix: direction only: give the toggle a bilingual label and make the prompt quote that label.
- Live step implied: none (console deploy on merge).
- Fixed since the pinned commit: no. Current: `src/components/admin/view/branches/BranchCard.tsx:281` (unchanged in `auditcur3`).

### F-WAD-09-005 Deleting a branch cascades away the rows that reference Vault secrets but leaves the secrets themselves behind

- Severity: low
- Aspect: Data (lens 6), Secrets (X07), Queues and cleanup
- Where: `supabase/migrations/20260917120000_branch_reference_entries.sql:49` (`branch_id ... on delete cascade`), `:61-63` (`secret_id` column, `bre_value_shape`), `:296-306` (the delete RPC's explicit Vault cleanup); reached from `src/components/admin/BranchPoliciesPanel.tsx:87-95` via `deleteBranch`
- Effective: yes
- What is wrong: `branch_reference_entries` rows of `kind = 'secret'` hold only a `secret_id` pointing at `vault.secrets`. The dedicated delete RPC removes the Vault row too, with the comment "leaving it would accumulate unreferenced secrets that nothing can read and nobody can account for" (`:302-303`). Deleting the parent branch removes the entries through the foreign-key cascade, which runs no such cleanup: no trigger on `branch_reference_entries` or `branches` deletes from Vault (no trigger in `20260917120000_branch_reference_entries.sql`, and no `delete` trigger on `public.branches` in any migration). The branch credentials (the migration header says these are shared passwords for cashier tools) stay encrypted in `vault.secrets` with no row that can reveal or remove them.
- Evidence: RPC `:304-306`: `delete from vault.secrets where id = v_entry.secret_id;` only inside the RPC; table definition `:49`: `branch_id uuid not null references public.branches(id) on delete cascade`. Search method: the triggers that exist on `public.branches` were listed (`before insert or update` and `after insert or update` in `20260820120000_branch_delivery_control.sql:193,260`; `after update` in `20260820130000_ops_change_events.sql:109`), so the search does find triggers on this table; none of them is a delete trigger, and `grep -n "trigger" 20260917120000_branch_reference_entries.sql` returns nothing.
- How to reproduce or confirm: on a local clone with the harness Vault: create a branch and a secret reference entry, delete the branch, and count `vault.secrets` rows named `branch_ref:%`. Not executed here (no local database was running).
- Impact: credentials of a deleted branch remain stored indefinitely and uncounted; they are readable only by roles that can read the Vault (service role or database owner), so exposure is low, but it is a retention and hygiene gap for a store the file says must be accounted for.
- Confidence: likely (static; the runtime orphaning was not executed).
- Suggested fix: direction only: a `before delete` trigger or an explicit cleanup in the branch-delete path, plus a periodic orphan check on `vault.secrets` names `branch_ref:%`.
- Live step implied: a migration apply (CLAUDE.md §5, §8).
- Fixed since the pinned commit: no. Current: the same migration and `BranchPoliciesPanel.tsx:87-95` in `auditcur3`; no later migration references `branch_reference_entries` deletion.

### F-WAD-09-006 Password reset uses `window.prompt`, which shows the new password in clear text

- Severity: low
- Aspect: Data (lens 6), Inputs (lens 2)
- Where: `src/components/admin/StaffAccountsSection.tsx:107-121`; server `supabase/functions/staff-accounts/guards.ts:20,32-34`
- Effective: yes
- What is wrong: the reset flow asks for the replacement password with `window.prompt(...)`, a native dialog that does not mask what is typed. The create form, by contrast, uses `<input type="password">` (`:188-196`). The only password rule on either side is length at least 12 (`MIN_PASSWORD = 12`, `isAcceptablePassword`); there is no complexity or breached-password check in this code, and the administrator chooses and therefore knows the shop-floor operator's password. Nothing in the UI or function forces a change at first sign-in (not verifiable here: that is a Supabase Auth setting, `unknown`).
- Evidence: `StaffAccountsSection.tsx:108`: `const next = window.prompt(isRTL ? ... : \`New password for ${account.email} (at least ${MIN_OPS_PASSWORD} characters)\`);`; `guards.ts:33`: `return typeof password === 'string' && password.length >= MIN_PASSWORD;`.
- How to reproduce or confirm: click "Password" on an operator row; the typed characters are visible. The server's `staff-accounts` handler never logs or echoes the password (`index.ts:36-37`, `:224`).
- Impact: shoulder-surfing and screen-share exposure of a credential for a branch login at the moment it is set; operator passwords known to the issuing admin are a shared-secret weakness. Low because the accounts are scoped to one branch and the server limits what they can do.
- Confidence: confirmed for the prompt; the Auth-side password policy is unknown.
- Suggested fix: direction only: an in-page modal with a masked field; consider a generated one-time password and forced change on first login.
- Live step implied: none for the modal; an Auth setting change is an owner action (CLAUDE.md §5).
- Fixed since the pinned commit: no. Current: `src/components/admin/StaffAccountsSection.tsx:108` (identical).

### F-WAD-09-007 A staff member found by search is rendered twice, with identical control labels

- Severity: low
- Aspect: Correctness (lens 1), Accessibility (X14)
- Where: `src/components/admin/StaffAccessPanel.tsx:128-129,211,228`
- Effective: yes
- What is wrong: after a search, `results` rows whose role is not `customer` are rendered inside the "Current Staff" card (`results.filter((r) => r.role !== 'customer').map(roleEditor)`, line 211) and again inside the "Find an Existing Account" card (`results.map(roleEditor)`, line 228). `currentStaff` excludes `resultIds` (line 129), so a found staff member appears once in the first card (as a result row) and once in the second; the same editor (same `aria-label`s `"<name> role"`, `"<name> reason"`) is mounted in two places with independent focus. Each row's edit state is shared (state is keyed by `user.id`), so typing a reason in one copy fills the other.
- Evidence: `StaffAccessPanel.tsx:211`: `{results.filter((r) => r.role !== 'customer').map(roleEditor)}{currentStaff.map(roleEditor)}`; `:228`: `{results.map(roleEditor)}`.
- How to reproduce or confirm: search for an existing admin's name; the row appears in both cards. A render test with a search result of role `accountant` would show two elements matching the same label.
- Impact: confusing and, for screen-reader users, ambiguous (two identical labelled controls); no data effect.
- Confidence: confirmed from source; not executed.
- Suggested fix: direction only: render a result once.
- Live step implied: none.
- Fixed since the pinned commit: no. Current: `src/components/admin/StaffAccessPanel.tsx:211,228` (identical).

### F-WAD-09-008 WhatsApp readiness indicators do not match what the sender actually requires

- Severity: low
- Aspect: Truth of comments and names (lens 8), Correctness (lens 1)
- Where: `src/components/admin/WhatsAppOtpPanel.tsx:101-112`; `supabase/functions/whatsapp-test-config/index.ts:55-71`; `supabase/functions/_shared/whatsappSend.ts:83-90,104-118`
- Effective: yes
- What is wrong: the panel shows eight indicators, each "Yes"/"No". `resolveWhatsAppConfig` needs only the provider enabled, a phone-number id, an access token and the template for the chosen language; it defaults the Graph version (`str(pub.graph_api_version) || 'v21.0'`) and creates and stores the OTP pepper itself when none exists (`resolvePepper`). Yet "Graph version" and "OTP hashing secret" are shown as "No" (not configured) when absent, although sending works without them. "Webhook verify token" and "App secret" matter only to the webhook function, not to sending. `business_account_id_set` is returned by the function and not shown. There is no single "ready to send" verdict, so an administrator has to know which "No" rows matter.
- Evidence: `whatsappSend.ts:118`: `graphVersion: str(pub.graph_api_version) || 'v21.0',`; `:88` `const generated = randomSalt(32);` followed by a persisting `update` in `resolvePepper`; panel `:110-111`: `ok={Boolean(status.graph_api_version)}`.
- How to reproduce or confirm: read the three files; with a project that has a phone-number id, token and templates but no explicit Graph version, the panel shows a "No" while a test send succeeds.
- Impact: an administrator may chase non-blocking "No" rows or, conversely, assume a screen of mostly "Yes" means login works, when the `Login enabled` and hook-secret rows are the ones that govern customer sign-in. Low, informational.
- Confidence: confirmed for the mismatch; live values unknown.
- Suggested fix: direction only: compute and show a readiness verdict from the same predicate the sender uses.
- Live step implied: none for the console; the function change would be a deploy (CLAUDE.md §5).
- Fixed since the pinned commit: no. Current: `WhatsAppOtpPanel.tsx:101-112` identical.

### F-WAD-09-009 Several operator-facing messages stay in English or in raw codes when the console is in Arabic

- Severity: low
- Aspect: Internationalisation (X14)
- Where: `src/components/admin/StaffAccessPanel.tsx:108-110,141,250`; `src/components/admin/WhatsAppOtpPanel.tsx:48,50,98,147-149`; server messages passed through at `StaffAccessPanel.tsx:61,86,122`, `StaffAccountsSection.tsx:68,101,123,141`
- Effective: yes
- What is wrong: the role-change confirmation interpolates raw role codes into Arabic text (`تغيير صلاحية ${displayName(user)} من ${user.role} إلى ${role}؟`, so the admin reads "from customer to admin" inside an Arabic sentence); the role pill is `user.role.toUpperCase()` and the audit table prints `{a.old_role} → {a.new_role}` (English codes). The WhatsApp test result falls back to `'Sent.'` / `'Failed.'` and shows the server's English messages (`'Test code sent.'`, `'Rate limit reached — try again shortly.'`) unchanged. Every error is shown as the server's English string. Arabic strings elsewhere in these files are present for static labels; this is about dynamic text only. Arabic that needs a native read: none of the Arabic literals in these eleven files was reviewed by a native speaker (all are engineering-written; none was marked as reviewed in the repository for these files).
- Evidence: `StaffAccessPanel.tsx:108-110`; `WhatsAppOtpPanel.tsx:48`: `text: res.message || (res.ok ? 'Sent.' : 'Failed.')`.
- How to reproduce or confirm: switch the console to Arabic and change a role, or send a test code.
- Impact: minor friction and mixed-direction text in a destructive confirmation (Latin role codes embedded in an Arabic sentence; the bidi rendering was not tested).
- Confidence: confirmed from source.
- Suggested fix: direction only: a role-name map for both languages and server error codes mapped to localized copy.
- Live step implied: none.
- Fixed since the pinned commit: no. Current: identical lines in `auditcur3`.

### F-WAD-09-010 The stats aggregate is a full-table scan re-run on every order refresh while the Stats tab is open

- Severity: low
- Aspect: Performance and cost (X15), Concurrency (lens 5)
- Where: `src/components/admin/StatsPanel.tsx:63-78`; `src/context/AppContext.tsx:428,452,729,735` (where `ordersLastUpdated` is stamped); SQL `20260806130000_admin_ranged_orders_and_stats.sql:184-200`
- Effective: yes
- What is wrong: `useEffect(..., [ordersLastUpdated])` calls `admin_order_stats()` each time the orders list is refreshed. A refresh happens on every realtime order event (debounced), every 60 s as the slow backstop, and every 12 s when realtime is not connected. The function runs two aggregates over all of `orders` (a total pass and a per-branch group-by) with no cache, so cost per call grows with total order count, once per open console on that tab. At today's order volume this is negligible; it is unbounded growth with no retention horizon.
- Evidence: `StatsPanel.tsx:65-78` (effect keyed on `ordersLastUpdated`); `AppContext.tsx:735`: `slowPoll = setInterval(() => { if (!document.hidden) void doRefresh(); }, 60000);`; SQL `:186-200` selects from `public.orders o` without a predicate. Query plan was not run (no local database).
- How to reproduce or confirm: on a local clone with a large synthetic `orders` table, `explain analyze select public.admin_order_stats()`.
- Impact: database load that scales with history and with the number of open consoles; becomes relevant after a year of orders.
- Confidence: likely; not measured.
- Suggested fix: direction only: refresh the aggregate on a slower timer or on demand, or maintain a rollup.
- Live step implied: a rollup would be a migration apply.
- Fixed since the pinned commit: no. Current: `StatsPanel.tsx:65-78` identical.

### F-WAD-09-011 Test gaps and checks that cannot fail in the stats, deletion and accounts suites

- Severity: low
- Aspect: Tests (lens 10), Tests (X12)
- Where: `src/components/admin/StatsPanel.test.tsx:323-332,70-85`; `src/components/admin/branchDeletion.test.ts:20-32`; `src/components/admin/staffAccounts.test.ts:25-28`; `src/components/admin/staffAccounts.ts:18-19`
- Effective: yes
- What is wrong:
  1. `StatsPanel.test.tsx:323-332` ("agrees with the KPI it hangs off") says open plus temporarily-unavailable branches must be the 11 the tile counts, but asserts only that the availability panel holds 12 list items (`expect(counts).toBe(12)`, all branches across all three groups) and that the text `11 / 12` exists somewhere. A bug that moved an active branch into the Closed group keeps 12 items and passes. The assertion cannot fail for the property named.
  2. No test asserts the revenue tile, the average-ticket tile or the active-orders figure in this file (`grep -rln "Today's Gross Sales\|Average Ticket Value\|VAT-inclusive average\|From delivered orders" src e2e` finds only the component and the locale file). `ReportsPanel.test.tsx:299-312` covers the active-orders count only. The average (`Number((total_amount / total_orders).toFixed(2))`, `StatsPanel.tsx:83-85`) and the zero-order guard are unasserted, as is the refetch on `ordersLastUpdated` and the cancel-on-change guard.
  3. `statsFrom` (`StatsPanel.test.tsx:70-85`) re-implements the SQL aggregate in the test, so the suite proves the panel against a copy of the definition, not against `admin_order_stats`; drift in the SQL cannot fail it.
  4. `branchDeletion.test.ts:20-32` pins the two-item cascade sentence and the "Close Branch" wording that F-WAD-09-003 and F-WAD-09-004 show to be incomplete or non-existent, so the test locks in the defect.
  5. `staffAccounts.ts:18` says `MIN_OPS_PASSWORD` "Mirrors MIN_PASSWORD in supabase/functions/staff-accounts/guards.ts"; the client tests use the symbol (`staffAccounts.test.ts:10,26`), never the number 12, while the server test pins `toBe(12)` (`guards.test.ts:50`). No test compares the two, so a one-sided change goes unnoticed until the server rejects.
- Evidence: the quoted lines; the search was validated by finding the heading strings in `StatsPanel.tsx` and `adminLocales.ts`.
- How to reproduce or confirm: for item 1, mutate `BranchAvailabilityPanel` (outside this package) to place an active branch under Closed; the test still passes. Not executed (no local test run in this audit step).
- Impact: regressions in headline figures and in the destructive-action copy would reach the console without a failing test.
- Confidence: confirmed for items 2-5; item 1 likely (reasoned from the assertion, not mutated).
- Suggested fix: direction only: assert the group membership counts, add tile-figure tests, and a parity test for the password minimum.
- Live step implied: none.
- Fixed since the pinned commit: no. Current: all five locations identical in `auditcur3`.

### F-WAD-09-012 Staff-account password resets and deletions are audited but cannot be seen anywhere in the console

- Severity: info
- Aspect: Observability and operations (X16), Documentation truth
- Where: `src/components/admin/StaffAccessPanel.tsx:187-189,237-260`; `supabase/functions/staff-accounts/index.ts:219-223,235-239`; `supabase/migrations/20261007120000_audit_trail.sql:69-106`
- Effective: yes
- What is wrong: the Staff Access screen advertises "a mandatory audit trail" and shows a "Role Change Audit" table fed by `admin_list_role_change_audit`. Creating an operator account is covered by `role_change_audit`, but resetting a password and deleting an account write to `admin_action_audit` (via `record_admin_action`), and no console view reads that table (`grep -rn "admin_action_audit" src` finds nothing). The records exist for an incident; they are not discoverable by the people the screen addresses.
- Evidence: `index.ts:221`: `staffAuditArgs('staff_password_reset', user.id, targetId, String(target.role))`; `grep -rn "admin_action_audit" src --include=*.ts --include=*.tsx` returns no matches while the same grep over `supabase/migrations` finds the table.
- How to reproduce or confirm: reset a test operator's password; the audit table on the screen shows no row.
- Impact: none today; an operator account taken over or removed leaves no trail visible on the screen that claims one.
- Confidence: confirmed.
- Suggested fix: direction only: extend the audit table with these action kinds or caption it accurately.
- Live step implied: none.
- Fixed since the pinned commit: no. Current: same.

### F-WAD-09-013 Smaller observations in the copy and helpers

- Severity: info
- Aspect: Truth of comments and names (lens 8), Dead and duplicate code (lens 9)
- Where: `src/components/admin/adminLocales.ts:8,121`; `src/components/admin/staffAccounts.ts:60-70`; `src/components/admin/adminLocales.ts:81`; `src/components/admin/WhatsAppOtpPanel.tsx:54-62,23`
- Effective: yes
- What is wrong: (a) `role_accountant_warning` differs in meaning between languages: English says database writes and POS state changes are disabled; Arabic says editing prices, the menu and order status controls are disabled. Only one can be accurate for an accountant. (b) `branchesWithoutOperator` lists every branch without an operator, including inactive (closed) ones, so the "no operator account" warning can name branches that are shut. (c) `payattn_retrying_do` tells the operator "The refund job will try these again on its next run"; that holds only if the refund scheduler is enabled, which is live state and was not read (`unknown`; CLAUDE.md §6 says automated refund processing is intended to stay disabled during the payment freeze, and a scheduler migration exists: `20260729090000_payment_refund_scheduler.sql:274`). (d) `Indicator` is declared as a component inside `WhatsAppOtpPanel`'s render (`:54`), so React remounts all eight rows on every render; harmless at this size. (e) The `disabled` prop of `WhatsAppOtpPanel` is passed `isAccountant`, but accountants never see the panel (`IntegrationsPanel.tsx:133`), so the prop is vestigial. (f) `loyaltyCampaignState.test.ts` checks `campaignState` against the browser clock while the SQL resolver uses server time: near a boundary the "Live/Ended" badge can disagree by the clock skew of the operator's device; the test is sound for the logic it names (`starts_at <= p_at` and `ends_at >= p_at` match `20260910120000_loyalty_multipliers.sql:162-163`).
- Evidence: `adminLocales.ts:8` vs `:121`; `staffAccounts.ts:64-69`.
- How to reproduce or confirm: read the quoted lines.
- Impact: none to low.
- Confidence: confirmed for (a), (b), (d), (e), (f); unknown for (c) pending a live read.
- Suggested fix: direction only: align the two strings with the real accountant permissions; filter inactive branches or label them.
- Live step implied: none.
- Fixed since the pinned commit: no. Current: same lines (the current `adminLocales.ts` only adds keys).
