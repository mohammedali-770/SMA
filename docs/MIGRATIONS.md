# Supabase Migrations — Authoritative History Ledger & Production Workflow

> **This document is the single source of truth for the relationship between
> the repository's `supabase/migrations/` files and the production project's
> `supabase_migrations.schema_migrations` history, and for the ONLY approved
> way to apply migrations to production.** It must be updated after every
> approved live migration application.

---

## 1. Purpose and production status

> **Current position, derived 2026-11-26 at default-branch tip `7b101e0` — read
> this block first; every dated banner below it is history.**
>
> - **Repository files:** `ls supabase/migrations/*.sql | wc -l` gives **170**
>   (169 when this block was derived; `20261201120000` and `20261202120000` were
>   both written and applied 2026-11-30).
> - **Amended 2026-12-02 (latest): Unapplied files: NONE.** `20261204120000_lazywait_reap_when_worker_unreachable`
>   was **applied 2026-12-02 05:40:24 UTC** (live `20261202054024`, ledger row 134,
>   §81). 173 repository files / 179 live history rows, reconciled by name: 170
>   applied by exact name, 1 under a longer name (row 15), 2 superseded (rows 8-9).
>   The bullets below are earlier positions.
> - **Amended 2026-12-02: Unapplied files: NONE.** `20261203120000_staff_mfa_pinned_factor`
>   was **applied 2026-12-02 04:52:54 UTC** (live `20261202045254`, ledger row 133,
>   §80). 172 repository files / 178 live history rows, reconciled by name: 169
>   applied by exact name, 1 under a longer name (row 15), 2 superseded (rows 8-9).
>   The bullets below are earlier positions.
> - **Unapplied files: NONE.** `20261202120000_payment_reconcile_sweep` was
>   **applied 2026-11-30 06:56:09 UTC** (live `20261130065609`, ledger row 132,
>   §79); it was inert when applied (the sweep's claim, driver and an **inactive** cron job); **the job was activated later the same day, 07:36:45 UTC**, and is now on.
>   `20261201120000_checkout_lookup_captured_attempt` was **applied 2026-11-30
>   06:21:14 UTC** (live `20261130062114`, ledger row 131, §78). **No file is
>   frozen.** `20260824100000_moyasar_payment_provider`
>   was the one deliberately unapplied file for most of this record; it was
>   **applied 2026-11-13 17:19:42 UTC** (live `20261113171942`, ledger row 114),
>   and the banner of that night is the record. Do not read the older banners'
>   "Moyasar, unapplied on purpose" as a present fact.
> - **Live history count:** not restated here, because it cannot be derived from
>   the repository. `CLAUDE.md` §8 ("Current position 2026-11-30 (latest)")
>   records **177** live history rows and **0 unapplied**; cite that paragraph
>   with its date, and re-read `supabase_migrations.schema_migrations` before
>   relying on it.
> - **The target-by-version rule has not changed.** A bulk apply takes the
>   lowest-sorting unapplied file first — while Moyasar was unapplied that was
>   the frozen payment file, `20260824100000` sorting ahead of everything — so
>   an instruction that does not name a file is not an instruction to apply
>   anything. **Name the target by version, one call per file.**
> - **How to read what follows.** The banners from "Updated 2026-11-22" down
>   to the end of this section's banner stack state the outstanding set as it
>   was on their own dates (SIX, NINE, TWO, ONE, NOTHING, and so on). They are
>   kept, each is history, and none of them is the current position. They are
>   newest-first with exceptions (the 2026-11-11 and 2026-11-12 banners sit
>   near the top, out of date order).
> - **Which "§" is meant.** Inside the banners, a bare "§5", "§6" or "§15"
>   that is about owner approvals, the payment freeze or "re-hash the MERGED
>   copy before applying" means **`CLAUDE.md`** §5, §6 or §15 (and this file's
>   own §9-B.7 for the re-hash rule); in this file §5 is the ledger, §6 is "Why
>   `db push` is unsafe" and §15 is the Order Integrity Watchdog migration.
>   Banner phrases such as "the note below" or "above" were true when written
>   and are not now, because later banners were inserted around them.

**As of 2026-08-22 class E is empty again: every repository migration is applied
to Production.**

> **Superseded — read this before quoting the paragraph above.** That sentence
> was true on 2026-08-22 and is not true now, though it is close again. As of
> 2026-08-26 exactly one repository file is unapplied:
> `20260824100000_moyasar_payment_provider.sql`, held deliberately under the §6
> payment freeze. Everything else is applied, including the three tier
> migrations of 2026-08-26, the add-on importer applied the same day, and the
> three comped-customer migrations applied that afternoon. The counts in this
> section are a dated snapshot and are kept as one; the current position is in
> CLAUDE.md §8 (as of 2026-08-26: **107 repository files / 112 live rows**), and the row-level
> detail in §5 rows 59–67 with §32, §33, §34 and §35. **Corrected 2026-11-26:**
> the figure in parentheses is the 2026-08-26 position, not a pointer to what
> `CLAUDE.md` §8 says now; the current position is the block at the top of this
> section.

> **Updated 2026-11-22 — FIVE AUDIT-FIX MIGRATIONS ARE APPLIED, and NOTHING IS
> OUTSTANDING. This note supersedes every banner below that calls any of these
> files written or unapplied.** On the owner's approval naming each by version,
> in this order, one call each: `20261022120000` (06:49:37 UTC, live
> `20261122064937`, row 128, §75), `20261019120000` (07:06:59, live
> `20261122070659`, row 125, §72), `20261020120000` (07:15:47, live
> `20261122071547`, row 127, §74), `20261021120000` (07:18:17, live
> `20261122071817`, row 124, §71) and `20261023120000` (07:23:01, live
> `20261122072301`, row 126, §73). Live history **168 → 173**. Reconciled by
> name against the default branch at `a56b3f8`: 167 repository files = 164
> exact-name matches + 1 applied under a longer name (row 15,
> `order_idempotency_and_place_order`) + 2 superseded (rows 8-9) + **0
> unapplied**. The same reconciliation found rows **122** (`advisor_fixes`, live
> `20261118120101`) and **123** (`refund_cancelled_paid_orders`, live
> `20261119051739`) APPLIED although this ledger said NOT APPLIED; both applies
> were never recorded here, so who applied them is not known, and both were
> measured. **The money-path pair moved once, by intent:** `place_order`
> `12b6816d…` → **`7078c7ddc36eb5eb0f7b0fc86b26dc8d`**; `compute_order_snapshot`
> unchanged at `22e2d429…`. The new `place_order` hash is the baseline.
> **Applied is not delivered:** the app halves (checkout key and total check,
> the refusal copy and its Arabic) reach customers only with the next EAS
> build, and #513's payment functions are merged but not deployed.

> **Updated 2026-11-30 (latest) — `20261202120000_payment_reconcile_sweep` is APPLIED, and NOTHING IS OUTSTANDING, and its cron job was switched on later the same day (07:36:45 UTC).** Live `20261130065609` at 06:56:09 UTC, on the owner's approval ("apply 20261202120000", named by version), one call, after #555 merged as `48fb85e` (row 132, §79). Live history **176 → 177**; 171 repository files = 168 exact-name matches + 1 applied under a longer name (row 15) + 2 superseded (rows 8-9) + **0 unapplied**. It added `claim_payment_reconcile_batch` and `invoke_payment_reconcile_processor` (both `service_role` only) and the cron job `payment-reconcile-sweep`, **inactive**; no existing function moved (`place_order` `7078c7dd…`, `compute_order_snapshot` `22e2d429…`, `insert_order_from_snapshot` `da9e57fe…`, `begin_checkout_session` `f8634751…`) and no row was written (27 payment records, 104 orders, 27 sessions). **The sweep does nothing yet:** `payment-reconcile` was deployed later that day (07:08:38 UTC, version 1) and its `reconcile_trigger_secret` was generated at 07:17:10 UTC (64 hex characters, never read), so it refuses a caller without the secret with 401; one manual dry run (07:24:45 UTC) claimed 0 attempts and changed nothing; the owner then activated the cron job at 07:36:45 UTC, and its first live tick (07:40:00 UTC) returned 200 with every count at 0 (`docs/OWNER_ACTIONS.md` §67). *Superseded wording, kept for the record: the earlier banner called this file written and awaiting approval, with ONE unapplied.*

> **Superseded — updated 2026-11-30 (later still) — `20261202120000_payment_reconcile_sweep` is WRITTEN and awaiting approval: ONE file is outstanding, and it is inert.** Audit H03 / F-X09-001: a captured Moyasar payment nobody confirmed (no webhook, no verify, no Re-verify) reads like an abandoned checkout, and since `20261201120000` it also holds its cart's checkout key. The file adds `claim_payment_reconcile_batch` (the attempts the sweep examines; `service_role` only; a dry run reads and writes nothing), `invoke_payment_reconcile_processor` (the pg_cron driver; fails closed without `reconcile_trigger_secret`) and the cron job `payment-reconcile-sweep`, created **INACTIVE** (ledger row 132, §79). 171 repository files / 176 live history rows / **1 unapplied**. **Name the target by version.** It redefines no existing function (`place_order` `7078c7dd…`, `compute_order_snapshot` `22e2d429…`, `insert_order_from_snapshot`, `begin_checkout_session`, `finalize_checkout_session` and `invoke_payment_refund_processor` are asserted unmoved), writes no row, adds no table, column or index. Applying it implies no deploy and turns nothing on; the function (`payment-reconcile`), its secret and the job's activation are three further owner approvals (`docs/OWNER_ACTIONS.md` §67).

> **Updated 2026-11-30 (later) — `20261201120000_checkout_lookup_captured_attempt` is APPLIED, and NOTHING IS OUTSTANDING.** Live `20261130062114` at 06:21:14 UTC, on the owner's approval ("apply 20261201120000", named by version), one call (row 131, §78). Live history **175 → 176**; 170 repository files = 167 exact-name matches + 1 applied under a longer name (row 15) + 2 superseded (rows 8-9) + **0 unapplied**. It redefined `begin_checkout_session` only (`6bbcfb65…` → `f8634751…`); the money-path trio is unchanged (`place_order` `7078c7dd…`, `compute_order_snapshot` `22e2d429…`, `insert_order_from_snapshot` `da9e57fe…`) and no row was written (104 orders, 27 checkout sessions, both as before). No deploy follows from it. *Superseded wording, kept for the record: the same day's earlier banner called the file written and awaiting approval, with 175 live rows and ONE unapplied.*

> **Superseded — updated 2026-11-30 — `20261201120000_checkout_lookup_captured_attempt` is WRITTEN and awaiting approval: ONE file is outstanding, and it is not Moyasar.** Audit finding F-DELTA-04-001 (medium): `begin_checkout_session` stopped seeing a session once its attempt's window lapsed, even when the attempt already carried a captured payment, so the same cart key opened a second session and a second invoice (reproduced on the local chain: two orders, two paid payments for one cart). The file adds one disjunct, `or pr.provider_ref is not null`, to the `'initiated'` arm of that lookup (ledger row 131, §78). 170 repository files / 175 live history rows / **1 unapplied**. **Name the target by version**; it redefines `begin_checkout_session` only (post-image `f8634751…`, pre-image `6bbcfb65…`), and the money-path pair does not move (`place_order` `7078c7dd…`, `compute_order_snapshot` `22e2d429…`). Applying it changes no row.

> **Updated 2026-11-24 (later) — `20261124130000_catalog_image_url_checks` is APPLIED, and NOTHING IS STILL OUTSTANDING.** Live `20261124102105` at 10:21:05 UTC, on the owner's approval ("apply 20261124130000", named by version), one call (row 130, §77). Live history **174 → 175**; 169 repository files = 166 exact-name matches + 1 applied under a longer name (row 15) + 2 superseded (rows 8-9) + **0 unapplied**. The money-path pair is unchanged (`place_order` `7078c7dd…`, `compute_order_snapshot` `22e2d429…`); no row was written.

> **Updated 2026-11-24 — `20261024120000_cash_order_input_match_expired_session_lookup` is APPLIED, and NOTHING IS STILL OUTSTANDING.** Live `20261124061110` at 06:11:10 UTC, on the owner's approval naming it by version, one call (row 129, §76). Live history **173 → 174**; 168 repository files = 165 exact-name matches + 1 applied under a longer name (row 15) + 2 superseded (rows 8-9) + **0 unapplied**. The money-path pair is unchanged (`place_order` `7078c7dd…`, `compute_order_snapshot` `22e2d429…`); the two checkout functions it replaced moved, as intended.

> **Updated 2026-11-11, the Moyasar-only change — two Moyasar-only files are
> written, validated and NOT applied: `20261003120000_moyasar_only_payments`
> (§55) and `20261004120000_drop_tap_payment_rpcs` (§56).** On merge the
> outstanding set is SIX: `20260824100000`, `20260929120000` (§51),
> `20261002120000` (§54, #436, merged 2026-11-12), `20261005120000` (§57,
> #445, merged 2026-11-12) and these two.
> `20261001120000` (§53) is not among them: it was applied at 12:30:50 UTC the
> same day. **The Moyasar files have a required order:** `20260824100000`, then
> `20261003120000`, then the Moyasar-only `payment-initiate` deploy, then
> `20261004120000`, each on its own approval. The second refuses to apply
> before the first, and the fourth before the second. `20260824100000` still
> sorts ahead of everything. **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): SIX was the outstanding count on 2026-11-11 only. All six files are applied today, Moyasar's `20260824100000` included (ledger rows 114-116 and the 2026-11-13 banners below); the current position is the block at the top of this section.*

> **Updated 2026-11-12 (later) — `20261007120000_audit_trail` is written,
> validated and NOT applied (§60).** On merge it joins the unapplied set, which
> is the eight listed in the note below, so NINE. It adds
> append-only audit tables for order status changes and admin edits, and the
> sender and content of a broadcast; it changes no customer-visible behaviour
> and the money path is self-asserted. Apply it BEFORE deploying
> `push-dispatch` and `staff-accounts`. Moyasar still sorts first. **Name the
> target by version.**
>
> *Superseded history (note added 2026-11-26): NINE was the outstanding count on 2026-11-12 only. Every file this banner counts is applied today (`20261007120000` is §60, ledger row 112); the current position is the block at the top of this section.*

> **Updated 2026-11-13 (late night) — the Moyasar go-live chain is APPLIED, and
> NOTHING is outstanding.** On the owner's approval naming each by version:
> `20260824100000` (17:19:42 UTC, live `20261113171942`, ledger row 114),
> `20261003120000` (17:26:09, live `20261113172609`, row 115, §55) and, after the
> seven payment functions were deployed and read back byte-identical,
> `20261004120000` (17:45:00, live `20261113174500`, row 116, §56). Live history
> **158 → 161**. Reconciled by name: 155 files = 153 applied + 2 superseded
> (rows 8-9) + **0 unapplied**. Money-path pair unchanged throughout. **Card
> payments are still OFF**: the payment row is disabled and
> `online_payment_enabled` is false; the rest of the go-live is
> `docs/OWNER_ACTIONS.md` §47.6 onwards.

> **Updated 2026-11-22 (catalogue delete guard) — `20261021120000_catalog_delete_open_checkout_guard`
> is written, validated and NOT applied (§71, ledger row 124).** Audit finding
> F-X03-001: a product, size or option hard-deleted while a customer is paying
> for it left the captured payment with no order. New trigger functions on three
> catalogue tables; no existing function redefined, no row, no deploy. No live
> read was made by this change, so this banner does not restate the outstanding
> count. `20261021120000` sorts after every other file, and an older unapplied
> file still sorts ahead of it. **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): `20261021120000` is APPLIED (2026-11-22, ledger row 124, §71), not "written ... NOT applied".*

> **Updated 2026-11-22 (loyalty points reservation) — `20261019120000_loyalty_points_reservation`
> is written, validated and NOT applied (§72, ledger row 125).** Four high audit
> findings: points held by an open card checkout could be spent twice, and a
> cancellation could refund points never debited. **A MONEY-PATH CHANGE:**
> `place_order` moves to `7078c7dd…`. No live read was made by this change, so
> it states no outstanding count. No deploy implied. **Name the target by
> version.**
>
> *Superseded history (note added 2026-11-26): `20261019120000` is APPLIED (2026-11-22, ledger row 125, §72), not "written ... NOT applied".*

> **Updated 2026-11-19 (refund on cancel) — `20261018120000_refund_cancelled_paid_orders`
> is written, validated and NOT applied (§70, ledger row 123).** The owner's
> decision of 2026-11-19, "do the auto refund": a paid card order that is
> cancelled is refunded automatically, in full. **Read live 2026-11-19 05:10
> UTC: 167 history rows, latest `20261118120101`, and `20261017120000_advisor_fixes`
> IS applied** (by name), although ledger row 122 and §69 on the default branch
> still say otherwise; that record is not this change's to rewrite. So on merge
> the outstanding set is exactly ONE, this file: 162 files = 159 applied + 2
> superseded (rows 8-9) + 1 unapplied. ONE is the dangerous shape: "apply the
> outstanding migration" has a plausible referent. Two function bodies, no
> row, no deploy; money path asserted by the file. **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): rows 122 and 123 and §§69-70 have since been corrected to APPLIED, so "still say otherwise" above is no longer true, and the "exactly ONE" outstanding file, `20261018120000`, was itself applied on 2026-11-19 (ledger row 123, §70).*

> **Updated 2026-11-18 (advisor fixes) — `20261017120000_advisor_fixes` is
> written, validated and NOT applied (§69, ledger row 122).** On merge it is the
> ONLY unapplied file: 161 files = 158 applied + 2 superseded (rows 8-9) + 1
> unapplied, against 166 live history rows (read live 2026-11-18, latest
> `20261118055554`, reconciled by name). One policy wrapped and 21 covering
> indexes; no function, no data, no deploy; money path asserted by the file.
> **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): `20261017120000` is APPLIED (live `20261118120101`, ledger row 122, §69), not "written ... NOT applied".*

> **Updated 2026-11-18 (refund back-off apply) — `20261016120000_refund_retry_backoff`
> is APPLIED, and NOTHING is outstanding.** On the owner's approval naming it
> by version ("Apply 20261016120000"): applied at 05:55:54 UTC, live
> `20261118055554`, ledger row 121, §68, in one call named by version. Comment-only
> lines outside the dollar-quoted bodies were stripped for transport (row 119's
> kind), and every stored body equals §68's post-image. Live history
> **165 → 166**. Reconciled by name against the default branch at `902cd1a`:
> 160 files = 158 applied + 2 superseded (rows 8-9) + **0 unapplied**.
> Money-path pair unchanged. No deploy implied; the `payment-refund-worker`
> cron job is still inactive, so automated refunds remain off. **Name the
> target by version.** The notes below are kept as they were written.

> **Updated 2026-11-18 (later; superseded the same day: APPLIED, ledger row
> 121) — `20261016120000_refund_retry_backoff` is
> written, validated and NOT applied (§68, ledger row 121).** On merge it is the
> ONLY unapplied file: 160 files = 157 applied + 2 superseded (rows 8-9) + 1
> unapplied, against 165 live history rows (read live 2026-11-18, latest
> `20261118045145`). Database only; no deploy implied; money path asserted by
> the file. **Name the target by version.**

> **Updated 2026-11-18 — `20261015120000_cancelled_order_followups` is
> APPLIED, `push-dispatch` is deployed as version 10, and NOTHING is
> outstanding.** On the owner's approval naming both ("Apply 20261015120000 and
> deploy push-dispatch"): the file was applied at 04:51:45 UTC, live
> `20261118045145`, ledger row 120, §67, in one call named by version, after a
> first attempt on 2026-11-17 was interrupted by a container restart and was
> proven to have landed nothing. `push-dispatch` went from version 9 to 10, with
> its 8 bundle files read back byte-identical. Live history **164 → 165**.
> Reconciled by name against the default branch at `0dd6a20`: 159 files = 157
> applied + 2 superseded (rows 8-9) + **0 unapplied**. Money-path pair
> unchanged. **Name the target by version.** The notes below are kept as they
> were written.

> **Updated 2026-11-17 (superseded 2026-11-18: APPLIED, ledger row 120) —
> `20261015120000_cancelled_order_followups` is written,
> validated and NOT applied (§67).** On merge it is outstanding beside any other
> file merged unapplied since the read below: read the count live. It replaces
> two function bodies, so that an order cancelled after the worker claimed it is
> parked instead of sent (`begin_lazywait_create_attempt`) and the admin Retry
> refuses a cancelled order (`requeue_lazywait_order`). No signature, table or
> row; no deploy implied; the money path is self-asserted. Its third half is a
> `push-dispatch` change, deployed on its own approval in either order
> (`docs/OWNER_ACTIONS.md` §57). **Name the target by version.**
>
> **Updated 2026-11-17 — `20261014120000` and `20261013120000` are APPLIED,
> and NOTHING is outstanding.** On the owner's approval naming each by version,
> one call each: `20261014120000_export_my_data_payments` (11:49:22 UTC, live
> `20261117114922`, ledger row 118, §66), then
> `20261013120000_payment_refund_visibility` (11:49:24, live `20261117114924`,
> row 119, §65). `payment-refund` was then deployed as version 5, after the
> second apply was verified. Live history **162 → 164**. Reconciled by name
> against the default branch at `8aac448`: 158 files = 156 applied + 2
> superseded (rows 8-9) + **0 unapplied**. Money-path pair unchanged. The
> refund worker's cron job is still inactive. **Name the target by version.**
> The notes below are kept as they were written.

> **Updated 2026-11-14 (evening) — `20261012120000_cancelled_orders_guard` is
> APPLIED** (17:27:37 UTC, live `20261114172737`, ledger row 117, §64), on the
> owner's approval naming it by version. Live history **161 → 162**. Reconciled
> by name against the default branch at `de7edbe`: 158 files = 154 applied + 2
> superseded (rows 8-9) + **2 unapplied**, `20261013120000` (§65) and
> `20261014120000` (§66), each awaiting its own approval. **Name the target by
> version.** The note below is kept as it was written before the apply.

> **Updated 2026-11-14 — `20261012120000_cancelled_orders_guard` is written,
> validated and NOT applied (§64).** On merge it is outstanding, with any other
> file merged unapplied since the read above. It replaces six function bodies so
> that a cancelled order is never resent, claimed for the POS, enrolled for an
> automatic refund or invoiced, and `place_customer_order` places no online
> order. No deploy is implied; the money path is self-asserted. Applying it
> before `docs/OWNER_ACTIONS.md` §47.13 step 1 is recommended; §47.13 lists the
> owner's other two choices. **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-11-14 — `20261013120000_payment_refund_visibility` is written,
> validated and NOT applied (§65).** On merge it is outstanding. Other gap-fix
> branches written the same day may add files of their own, so read the count
> live rather than from here. It changes the refund claim order and adds four
> watchdog rules, a console feed and the PG-25 filter; it sends, refunds and
> writes nothing, and the money path is self-asserted. Apply it BEFORE deploying
> `payment-refund`. **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-11-13 (night) — `20261006120000` is APPLIED** (16:59:39 UTC,
> live `20261113165939`, ledger row 113, §58), on the owner's approval naming it
> by version. Live history **157 → 158**. **The outstanding set is THREE, and
> all three are the Moyasar go-live chain:** `20260824100000`, `20261003120000`
> (§55) and `20261004120000` (§56), in that order, each with its own approval
> and the payment deploy between the second and third (`docs/OWNER_ACTIONS.md`
> §47). **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-11-13 (evening) — two more files are APPLIED:
> `20261005120000` (16:43:01 UTC, live `20261113164301`, ledger row 111, §57)
> and `20261007120000` (16:46:26, live `20261113164626`, row 112, §60)**, each on
> the owner's approval naming it by version, one call each, each verified before
> the next. Live history **155 → 157**. `push-dispatch` v9 and `staff-accounts` v5
> were deployed afterwards (§60's deploy order). **The outstanding set is FOUR:**
> `20260824100000`, `20261003120000` (§55), `20261004120000` (§56) and
> `20261006120000` (§58). Moyasar's `20260824100000` still sorts first. **Name
> the target by version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-11-13 (afternoon) — three more files are APPLIED:
> `20261011120000` (12:54:40 UTC, live `20261113125440`, ledger row 108, §63),
> `20260929120000` (12:57:02, live `20261113125702`, row 109, §51) and
> `20261002120000` (12:58:10, live `20261113125810`, row 110, §54)**, each on
> the owner's approval naming it by version, one call each, each verified before
> the next. Live history **152 → 155**. **The outstanding set is SIX:**
> `20260824100000`, `20261003120000` (§55), `20261004120000` (§56),
> `20261005120000` (§57), `20261006120000` (§58) and `20261007120000` (§60).
> `20261005120000` was attempted three times the same afternoon and landed
> nothing: one timed out at the connector's confirmation question, two were
> refused by the connector ("Service Unavailable") before reaching the database,
> and the connector then dropped out of the session. A read through PostgREST
> settled each outcome (`app_settings.order_limit_open` still `42703`). Moyasar's
> `20260824100000` still sorts first. **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-11-13 (applied) — `20261009120000` and `20261010120000` are
> APPLIED** (09:02:36 and 09:03:20 UTC, live versions `20261113090236` and
> `20261113090320`, ledger rows 106 and 107, §61 and §62), on the owner's
> explicit approval of the two files the preceding message named by version.
> Live history **150 → 152**. The outstanding set on the default branch is
> back to the **EIGHT** of the 2026-11-13 position below.
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-11-13 (latest) — `20261011120000_drop_push_devices_admin_select`
> is written, validated and NOT applied (§63).** On merge the outstanding set is
> **NINE**: the eight above and this file (`20261009120000` and
> `20261010120000` were applied before this merged). It drops one policy so no
> administrator session can read a push token. It refuses to apply before
> `20261010120000`, and must be applied only after the console change that
> carries it has deployed (`docs/OWNER_ACTIONS.md` §53). Moyasar's
> `20260824100000` still sorts first. **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-11-13 (later) — two more files are written, validated and NOT
> applied: `20261009120000_admin_lazywait_sync_monitor` (§61) and
> `20261010120000_customer_push_device_counts` (§62).** On merge the outstanding
> set was **TEN**: the eight in the note below and these two. *Both are now
> applied; see the note above.* Each adds one
> read-only, staff- or admin-gated function and changes nothing else; the money
> path is self-asserted. They are independent of each other and of every other
> outstanding file. The console change that calls them merges only after both
> are applied (`docs/OWNER_ACTIONS.md` §53). Moyasar's `20260824100000` still
> sorts first. **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-11-13 — `20261008120000_admin_loyalty_stats` is APPLIED**
> (06:38:43 UTC, live version `20261113063843`, ledger row 105, §59), on the
> owner's explicit approval naming it by version. Live history **149 → 150**.
> **The outstanding set is EIGHT:** `20260824100000`, `20260929120000` (§51),
> `20261002120000` (§54), `20261003120000` (§55), `20261004120000` (§56),
> `20261005120000` (§57), `20261006120000` (§58) and `20261007120000` (§60).
> Moyasar's `20260824100000` still sorts first. **Name the target by version.**
> #456, the console half that reads the function, merged afterwards as `2974cac`.
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-11-12 (latest) — `20261008120000_admin_loyalty_stats` is
> written, validated and NOT applied, so on merge the outstanding set is
> EIGHT:** the seven below and this file (§59). It adds one `is_staff()`-gated
> read-only function for the console's Loyalty tiles and changes nothing else.
> The money path is self-asserted unchanged. **This pull request carries the
> migration alone**, so merging it changes nothing anyone sees. The console
> change that reads it (#456) merges only AFTER this file is applied, because a
> merge deploys the console (CLAUDE.md §13, AGENTS.md change control). Moyasar's `20260824100000` still sorts first. **Name the target by
> version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-11-12 (later) — `20261006120000_rls_initplan_live_board_order_year`
> is written, validated and NOT applied, so on merge the outstanding set is
> SEVEN:** `20260824100000`, `20260929120000` (§51), `20261002120000` (§54),
> `20261003120000` (§55), `20261004120000` (§56), `20261005120000` (§57) and
> this file (§58). It makes three RLS policies call `is_staff()` once per
> statement, gives the console's live board one id set, and numbers an order
> with the Riyadh year. It changes no visible row. The money path is
> self-asserted unchanged. Moyasar still sorts first. **Name the target by
> version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-11-12 — `20261005120000_server_input_bounds` is written,
> validated and NOT applied.** On merge it joins the unapplied set. It changes
> live ordering behaviour: `place_customer_order` refuses a caller with no
> verified phone or over the open-order and hourly limits, and five input
> bounds land with it (§57). Its three numbers are owner decisions. Moyasar
> still sorts first. **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-11-11 (later still) — `20261002120000_staff_actor_fk_set_null`
> is written, validated and NOT applied, so on merge the count is THREE:**
> Moyasar (frozen, §6), `20260929120000` (§51) and this file (§54).
> `20261001120000` (§53) is not among them: it was applied at 12:30:50 UTC the
> same day. This file lets a staff account that filed, resolved or revealed
> something be deleted. The two unfrozen files are independent; apply each on
> its own approval. Moyasar still sorts first. **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Superseded on the count by the note above:** with #436 merged the outstanding set is THREE. The record below of the prune apply stays true for its date.
>
> **Updated 2026-11-11 (afternoon) — `20261001120000_prune_operational_run_history`
> is APPLIED, and the count is back to TWO.** 12:30:50 UTC on explicit owner
> approval naming the target by version; live version `20261111123050`, history
> **148 → 149**, ledger row 104, detail §53. It added one function and one daily
> job, and deleted nothing at apply time. Its first run, 01:10 UTC on
> 2026-11-12, succeeded and removed what it should; the measurement is in §53.
> Outstanding: `20260824100000_moyasar_payment_provider.sql`
> (frozen under §6) and `20260929120000_db_advisor_hardening.sql` (written,
> validated, awaiting approval, §51). Moyasar still sorts first. **Name the
> target by version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-11-11 (later) — `20261001120000_prune_operational_run_history`
> is written, validated and NOT applied, so on merge the count is THREE:**
> Moyasar (frozen, §6), `20260929120000` (§51) and this file (§53). It keeps the
> Free-plan database under the 500 MB read-only cap by pruning pg_cron's run log
> and two monitor ledgers. The two unfrozen files are independent; apply each on
> its own approval. Moyasar still sorts first. **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-11-11 — `20260930120000_product_variants_guest_read` is
> APPLIED, and the count is TWO.** 04:58:33 UTC on explicit owner approval
> naming the target by version; live version `20261111045833`, history
> **147 → 148**, ledger row 103, detail §52. It changed one table's read
> policies and nothing else: a signed-out read of the menu's price tiers now
> returns the 144 active tiers instead of HTTP 401. Outstanding:
> `20260824100000_moyasar_payment_provider.sql` (frozen under §6) and
> `20260929120000_db_advisor_hardening.sql` (written, validated, awaiting
> approval, §51). Moyasar still sorts first. **Name the target by version.**
>
> **The entries below stop at 2026-09-16.** They were not kept up to date
> through the applies of 2026-09-17 and 2026-09-20 (ledger rows 97–102), so the
> latest of them understates what is applied. Read the current position from
> `CLAUDE.md` §8 and the ledger, not from the newest entry here.
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-09-13 (later) — `20260916120000_branch_delivery_requests` is
> APPLIED.** 12:40:39 UTC on explicit owner approval naming the target by
> version; live version `20260913124039`, history **134 → 135**, ledger row 90.
> It closed nothing: the table was created empty and **0 of 40** branches have
> delivery closed. The money path is unchanged and the 2026-08-20 delivery
> boundary was verified not to have moved.
>
> **The count is now TWO:** `20260824100000_moyasar_payment_provider.sql`
> (frozen under §6) and `20260917120000_branch_reference_entries.sql` (merged,
> validated, awaiting approval). Moyasar still sorts ahead of everything.
> **Name the target by version.**

> **Updated 2026-09-16 (later still) — `20260925120000_health_card_variant_coverage`
> is written, validated and NOT applied. The count is now FOUR**, and the whole
> per-tier set is written: `20260923120000` (the table, inert),
> `20260924120000` (the money path) and `20260925120000` (the Operations Health
> coverage), plus Moyasar, frozen under §6 and still sorting ahead of all three.
> **Apply in that order, each on its own approval, each named by its own
> version.** Every one of them refuses to land out of order, and both halves of
> the third file's guard were proven by building a database that fails exactly
> one of them. Detail: §46.
>
> **The third file closes a blind spot rather than adding a feature.**
> `operations_health_snapshot_internal` enumerates the availability tables by
> name in three places, so a tier whose restore timer ran out and was never
> honoured read **`idle`** — not even `healthy` — with no alert at all. Measured
> on the same data before and after: `idle` / 0 overdue / no alert, against
> `degraded` / 1 overdue / `restores_overdue`.
>
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Superseded, kept because the count is the point: the count was THREE** when
> `20260924120000_place_order_variant_availability` was written. Outstanding:
> `20260824100000_moyasar_payment_provider.sql` (frozen under §6),
> `20260923120000_branch_variant_availability` and this one. Moyasar still sorts
> ahead of everything, so "apply the outstanding migrations" would take the
> frozen payment file FIRST — **name the target by version.**
>
> **This is the MONEY-PATH half, and the two have a DEPENDENCY ORDER that is not
> optional.** Apply `20260923120000` first, then `20260924120000`, each on its
> own approval, each named by its own version. Each refuses to land out of
> order: the first asserts neither money-path function mentions the new table,
> the second asserts the table, both RPCs and the sweeper arm already exist.
>
> **It redefines `place_order` and `compute_order_snapshot`, so the money-path
> hash pair WILL move.** That is the intended effect of the work, not an
> anomaly — record the new pair deliberately at apply time. Detail: §45.
>
> **Superseded, kept because the count is the point: `20260923120000` written,
> the count TWO.** It is the first of three files that give a branch the ability
> to close a single PRICE TIER. That one is inert: it creates an empty table,
> its RPCs and a sweeper arm, and deliberately does **not** touch the order
> path. Detail: §44.

> **Updated 2026-09-14 — `20260918120000_loyalty_earn_on_settlement` is written,
> validated and NOT applied. The count is now THREE.** Outstanding: Moyasar
> (frozen), `20260917120000` and this one. Moyasar still sorts ahead of
> everything — **name the target by version**.
>
> **Corrected while merging.** This block was written when `20260916120000` was
> still outstanding and said FOUR, listing it. It was applied on 2026-09-13
> (ledger row 90, recorded immediately above), so that figure was stale before
> this ever merged — §15's stale-picture problem in its mildest form, and worth
> fixing at the merge rather than carrying a wrong number into the file whose
> entire job is to hold the right one.
>
> Security audit finding 1.1. `place_order` credited earned points to the
> spendable balance at order CREATION, on an order inserted with
> `payment_status = 'pending'`. The cancellation reversal can only claw back
> points STILL IN THE BALANCE and logs a *shortfall* when it cannot — so the
> attack was: place a large cash order, never collect it, spend the points
> immediately, let it be cancelled. The reversal recovers nothing. Measured
> before writing: **65 of 65** orders that ever earned did so while unpaid, all
> 8 654 points.
>
> Earning is now `earn_pending` at creation, promoted to a real `earn` on
> DELIVERY. Redemption still debits at creation. Cancellation reverses what was
> actually CREDITED (the ledger) rather than what the order PROMISED
> (`orders.loyalty_points_earned`).
>
> **REVIEW FOUND THE FIX INCOMPLETE, AND THE CORRECTION IS THE POINT OF THIS
> ROW.** The first version promoted ANY delivered order. It justified that with
> "an online order that was never paid never reaches `delivered`" — which is
> false: `LiveOrdersPanel` deliberately lets staff advance an unpaid ONLINE order
> past a `window.confirm()` (a warning, not a block), and this RPC read neither
> payment field. So an unpaid online order could be marked delivered and mint
> spendable points — the very defect this file exists to close, moved rather than
> removed — and `delivered` is terminal, so the cancellation reversal can never
> run. **Not theoretical: all three online orders in Production are `pending`,
> and no online order has ever been paid.** Online now additionally requires
> `payment_status = 'paid'`; cash keeps delivery-as-settlement. #372.
>
> **`is distinct from 'online'`, not `= 'cash'`** — the column is nullable with
> no default and one legacy order carries NULL, which must keep behaving like
> cash rather than be silently denied.
>
> **Paying after delivery is too late**, and that is asserted rather than
> glossed: `admin_set_order_status` returns early on an unchanged status, so
> there is no second `delivered` transition to carry the promotion. Accepted —
> promoting from the payment path would mean editing code frozen under §6.
>
> **A NEW SUITE, because the behaviour had none of its own.** The change was
> covered only by edits to neighbouring suites, which is how the online case got
> through authoring. `loyalty_earn_on_settlement_test.sql` now covers it in 8
> cases, and **writing it found two further things by running rather than by
> reasoning**: the original idempotence case was VACUOUS (the early return fires
> before the promotion, so it proved the wrong guard — the promotion's own
> `not exists ... type = 'earn'` is now asserted at source level instead), and
> the paid-after-delivery consequence above. Mutation-tested three ways, all
> three killed by BOTH the migration's own block and the suite: dropping the
> gate (CASE 4), gating online out entirely (CASE 5), and `= 'cash'` (CASE 6).
>
> sha256 `19a2fb4978c5488e235653275200188260d6dfe98f99d791500d2470e0a7b38a`,
> 906 lines / 43355 bytes — re-hash the MERGED copy before applying, per §15.
> **CORRECTED 2026-09-14 — this sentence said "It redefines BOTH money-path
> functions", and that was WRONG.** In this file "both money-path functions"
> means `place_order` and `compute_order_snapshot`. This migration redefines
> `place_order` and **`admin_set_order_status`**. `compute_order_snapshot` is
> untouched, and the live read after the apply proves it: its
> `md5(pg_get_functiondef)` is still `ca276a84424e403a98d34860817f815c`, the
> value row 85 recorded. Only `place_order` moved
> (`e54caa33…` → `bfd3f1f423e61c850ab6101e37431799`).
>
> **The wrong word covered a real gap, which is why it is corrected rather than
> tidied.** There are TWO functions that create an order and move a loyalty
> balance — `place_order` and `insert_order_from_snapshot` — and this migration
> touched only the first. The second still credited spendable points at
> creation and still wrote a real `earn` row. `20260921120000` closes that; the
> full reasoning is in its own block below. Nothing minted points through the
> gap (the snapshot path is `service_role`-only, its online arm needs a verified
> payment and online payment is off, and its zero-total arm is comped customers
> who earn 0), but it would have the moment online payment was enabled.
>
> Derived from `20260910120000` (place_order) and `20260810100000`
> (admin_set_order_status) by anchored substitution, each anchor asserted to
> match exactly once; nothing retyped. **No deploy implied** — both signatures
> unchanged. Applying it credits nobody and rewrites no existing row.
>
> Cold chain: 132 migrations, 73 suites, 71 passed, 2 quarantined, **0 new
> failures**. Mutation-tested two ways, both killed — reintroducing the
> credit-at-creation is caught by the migration's own block; removing the
> promotion is caught by the paired test's POSITIVE assertion (added precisely
> so the suite cannot pass against a change that broke earning altogether).
>
> **The harness caught a design error in the verification block itself.** Its
> first draft required the ledger to be NON-EMPTY before claiming rows were
> preserved — true in Production, false on a fresh database — so it encoded an
> environment assumption as an invariant and failed the chain immediately. A
> migration must apply to both. What is actually guaranteed needs no count:
> neither statement touches a row, and `add constraint` validates every existing
> row as it runs.
>
> **A stale-base trap was avoided by checking.** The repository's latest
> definition of `admin_set_order_status` does NOT hash-match live — live carries
> the same logic with **0 comment lines** (103 vs 124). Functionally identical,
> comments stripped. `place_order` matched live exactly. Deriving without
> checking would have been deriving from a picture rather than the artifact.
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-09-14 — `20260919120000_security_audit_db_hardening` is written,
> validated and NOT applied. The count is now FOUR.** Outstanding: Moyasar
> (frozen), `20260917120000`, `20260918120000` and this one. Moyasar still sorts
> ahead of everything — **name the target by version**.
>
> Five independent hardening items from the 2026-09-13 audit, sharing a migration
> because each is small and none interacts with another.
>
> 1. **Erasure left the per-item note behind** (finding 2.5).
>    `anonymize_account_data` nulled `orders.customer_name/phone/notes/
>    address_snapshot` but never `order_items.note` — customer free text that in
>    practice carries an address or a phone. The customer was told in writing it
>    had been removed.
> 2. **`deactivate_push_device` silenced ANY device by token alone** (2.8). Now
>    scoped to the caller's own row. `register_push_device` keeps its documented
>    shared-handset reassignment — that asymmetry is deliberate: silencing has no
>    legitimate cross-customer flow, reassignment does.
> 3. **Eleven tables carried redundant `anon` INSERT/UPDATE/DELETE grants.** RLS
>    denied them all (no policy matches anon, and RLS default-denies), so this was
>    never exploitable; removed so one careless future policy cannot become an
>    anonymous write. `anon` KEEPS select — the signed-out menu needs it.
> 4. **Two functions with a mutable `search_path`** pinned. Neither is
>    `SECURITY DEFINER`, so this is hygiene, not escalation — done so the real
>    findings are not buried under a known-benign advisor warning.
> 5. **The Promo Codes panel could not load** (2.7) — `couponsApi` selected
>    `orders.coupon_code`, which `authenticated` cannot read.
>
> sha256 `4c030fa139248766c60bd7a6828656166a36e208e32a475a0566749f19ff5d1e`,
> 364 lines / 17642 bytes — re-hash the MERGED copy before applying, per §15.
> **Money path untouched. No deploy implied** (unchanged signatures).
>
> **TWO OF MY OWN MISTAKES WERE CAUGHT BY THE HARNESS AND ARE RECORDED BECAUSE
> THEY GENERALISE.**
>
> **(a) I retyped a function instead of deriving it.** The header claimed
> "derived by anchored substitution"; it was not — `anonymize_account_data` was
> reconstructed by hand and referenced `whatsapp_message_logs.to_phone`, a column
> that does not exist (it is `phone_e164`). Three suites failed instantly. The
> body is now genuinely derived from `20260827110000` by substitution, with every
> pre-existing cleanup asserted present. **A claim of derivation in a header is
> not derivation.**
>
> **(b) My first fix for 2.7 widened a customer-facing contract.** It granted
> `select (coupon_code) on orders to authenticated`, which fixed the admin panel
> and simultaneously let every CUSTOMER read it. `order_read_contracts_test`
> CASE 1 pins the exact column set and failed with "customer may read UNEXPECTED
> columns: {coupon_code}". `orders` exposes a deliberate allowlist with
> customer_id / customer_name / customer_phone held outside it, and an admin
> convenience is no reason to widen it. The read moved behind
> `admin_coupon_usage_counts()`, admin-gated, computing the aggregate in the
> database. **An admin feature is not a reason to relax a customer boundary.**
>
> Cold chain: 132 migrations, 73 suites, 71 passed, 2 quarantined, **0 new
> failures**.
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-09-14 — `20260920120000_promo_disclosure_hardening` is written,
> validated and NOT applied. The count is now FIVE.** Outstanding: Moyasar
> (frozen), `20260917120000`, `20260918120000`, `20260919120000` and this one.
> Moyasar still sorts ahead of everything — **name the target by version**, and
> note that a five-file outstanding set makes an unnamed target worse rather
> than safer: four of the five are ordinary and one breaks the §6 freeze.
>
> Finding 2.9 of the 2026-09-14 audit: the two promo RPCs describe a promotion
> the caller cannot use.
>
> `validate_coupon` and `compute_campaign_discount` are both `SECURITY DEFINER`
> and both granted to `authenticated`. The coupon RPC returned the coupon's TYPE
> and VALUE on **every** refusal, including 'Coupon is not active yet' — so a
> code prepared for a campaign that has not launched was readable, terms and all,
> by any signed-in customer who guessed its name. The campaign RPC was worse,
> because it **contradicted a control that already existed**: the RLS policy on
> `campaigns` deliberately hides coded, inactive, future and expired rows from a
> customer, and this definer function handed back `name_en`, `name_ar`, `type`,
> `code` and the row id for exactly those rows. The RPC undid the policy.
>
> Codes are guessable by design — the two that have existed in Production are
> `SPICY15` and `RIYADH10` — and nothing rate-limits either RPC, so the namespace
> is enumerable and every probe came back with the terms of whatever it found.
>
> **What changes.** Not found, switched off and not yet started now return one
> identical answer, because those three states belong to a code that has never
> been handed to a customer. Expired and exhausted keep their own messages **on
> purpose**: such a code WAS published, its existence is not a secret, and a
> customer holding one deserves to be told which it is. The descriptive fields
> are returned only when the answer is `valid` — one rule rather than a judgement
> per branch, so it can be verified by counting references instead of by reading.
> A campaign refusal echoes the code the CALLER SUPPLIED, never the row's, so a
> campaign addressed by id cannot have its secret promo code read back.
>
> **Money path untouched, and that was measured rather than assumed**: live
> `place_order` and `compute_order_snapshot` read only `valid`, `message` and
> `discount_amount` from `validate_coupon` — checked against `prosrc` before the
> file was written. **No deploy implied** (unchanged signatures, so existing
> callers bind to the new bodies). **Client impact: none** — both `api.ts` files
> type the coupon result as `{ valid, code, discount_amount, message }` and never
> read `type` or `value`.
>
> **Derived, not retyped.** Both bodies are extracted by `$$` span from the only
> migrations that have ever defined them (`20260707120400_coupons.sql`,
> `20260728120000_discounts_campaigns.sql`) and transformed by anchored
> substitution, each anchor asserted to occur an exact number of times. Each
> pre-image was hashed against the LIVE body first — `51d3805e52ddf0bda03cce4b980db4bf`
> and `4d8a5cf3ff954653baf1ae51847c4b9c`, **both identical** — so the derivation
> starts from what Production actually runs. A diff of old body against new shows
> only the intended regions.
>
> sha256 `45f8ee28461f3dbe490109e9657efff630bf5df8b67cc315b66c53a7281fa966`,
> 365 lines / 18898 bytes — re-hash the MERGED copy before applying, per §15.
>
> **THE MIGRATION'S OWN CHECK CANNOT PROVE THE CAMPAIGN HALF, AND SAYS SO.**
> `compute_campaign_discount` gates on `auth.uid()`, which is null inside a
> migration, so the file reaches that gate and no further. The coupon half IS
> proven behaviourally: fixtures are written inside a sub-transaction, the
> function is CALLED, and the sub-transaction is then aborted and **the rollback
> verified** rather than assumed. Every campaign refusal branch is proven in
> `supabase/tests/promo_disclosure_test.sql` as a real `authenticated` caller.
>
> **The property under test is an INDISTINGUISHABILITY, not a message**, so the
> suite compares each hidden state against the not-found answer field by field
> rather than against a literal — a future edit to one branch cannot then drift
> away from the others unnoticed.
>
> **A MUTANT SURVIVED THE FIRST SUITE, AND THE GAP GENERALISES.** Echoing
> `c.code` from the branch-mismatch refusal passed every case, because `code` was
> asserted null only on the merged not-found branch. Every CASE 5 refusal is
> addressed by id, so `code` is now asserted null on all of them: a caller who
> supplied an id never supplied a code, and handing back the row's own secret
> code is the same disclosure by a different door. **Test the property on every
> path that can express it, not only on the one the fix touched.**
>
> Five mutants, all killed: the coupon merge and the campaign merge (each killed
> by the migration's own block AND the suite), the coupon terms, the campaign
> descriptors, and the code echo (suite only — the source-level check cannot see
> it, which is stated rather than glossed).
>
> Cold chain: 132 migrations, 74 suites, 72 passed, 2 quarantined, **0 new
> failures**.
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-09-14 (latest) — `20260920120000_promo_disclosure_hardening`
> is APPLIED. THE COUNT IS ONE, AND THAT IS THE DANGEROUS SHAPE.** The only
> unapplied repository file is `20260824100000_moyasar_payment_provider.sql`,
> frozen under §6. "Apply the outstanding migrations" now reads like a no-op and
> is in fact the one instruction that would break the payment freeze, because
> **there is no other file it could mean**. The guard that catches a bulk apply
> when a second, legitimate file is outstanding has run out of second files
> again. **Name the target by version.**
>
> Live read after all three applies: **135 repository files / 140 live history
> rows**, latest live version `20260914105232`; ledger rows 93, 94 and 95.
>
> **`20260920120000` is the one where "money path untouched" needed PROVING,
> because both money-path functions CALL `validate_coupon`.** They bind the whole
> row (`select * into v_coupon from public.validate_coupon(...)`), so the return
> signature is load-bearing. A regex over both live bodies enumerated every
> `v_coupon.<field>` reference: exactly `valid`, `message`, `discount_amount` in
> each, and **neither reads `type` nor `value`** — the two fields this migration
> nulls on refusal. The signature is unchanged after the apply, so the `select *`
> binding still resolves, and `place_order` / `compute_order_snapshot` hash
> identically.
>
> **THE SECURITY PROPERTY WAS PROVEN LIVE AGAINST THE REAL CODES.**
> `validate_coupon` is `stable`, so it was called read-only. Production holds
> exactly two coupons — `SPICY15` and `RIYADH10`, **both switched off, both never
> used** — which is precisely the "exists but disabled" case. All three of
> `SPICY15`, `RIYADH10` and a never-created code now return **byte-identical**
> answers: `valid=false`, `type=null`, `value=null`, `message='Coupon not
> found'`. **When a function is `stable`, prove its behaviour by calling it on
> real data** — better evidence than any fixture the migration writes and throws
> away.
>
> **A REAL CUSTOMER-VISIBLE COPY CHANGE, said rather than buried:** a customer
> typing `SPICY15` was told *"Coupon is inactive"* and is now told *"Coupon not
> found"*. Both refuse; the new one stops confirming that an unlaunched code
> exists.
>
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Superseded — `20260919120000_security_audit_db_hardening`
> is APPLIED too. The count is TWO.** Outstanding: Moyasar (frozen under §6) and
> `20260920120000_promo_disclosure_hardening`. **TWO is the shape that restores
> the *appearance* of an innocent referent without making a bulk apply any
> safer** — `20260824100000` still sorts ahead of everything, so "apply the
> outstanding migrations" would take the frozen payment file FIRST. **Name the
> target by version.**
>
> Live read after both applies: **135 repository files / 139 live history rows**,
> latest live version `20260914104107`; ledger rows 93 and 94.
>
> **`20260919120000` changed no data**, measured: the erasure function was
> REDEFINED, not run, so the 2 `order_items` rows carrying a note still carry it;
> 4 push devices still active; 72 orders; 2 addresses. Grants moved exactly as
> intended — `anon` write grants on the eleven catalog tables **33 → 0** with
> SELECT untouched on all 9 menu tables, and pinned `search_path` **0 → 2**. The
> customer column contract did **not** move: `authenticated` still cannot select
> `orders.coupon_code`, which is the regression review caught in that file's
> first version.
>
> **ITS ONE REAL RISK WAS NAME RESOLUTION ON THE ACCOUNT-DELETION PATH**, and
> that file's own header records an earlier draft referencing a column that does
> not exist. So it was checked three ways rather than assumed: an identifier-set
> diff named exactly the new references, `information_schema` confirmed both
> `order_items` columns, and the new statement was **run live as a read-only
> SELECT with the identical predicate** against a nonexistent customer — 0 rows,
> nothing written. The function itself cannot be called: it erases real customer
> data. The other two WERE called and refused at their gates (`42501`, `P0001`).
>
> **Superseded — `20260921120000_loyalty_earn_snapshot_path`
> is APPLIED. The count is THREE.**
>
> Live read after that apply: **135 repository files / 138 live history rows**,
> latest live version `20260914103208`, applied 10:32:08 UTC on explicit owner
> approval naming the target by version; ledger row 93.
>
> **BOTH ORDER-CREATION PATHS NOW DEFER EARNING**, which is what audit finding
> 1.1 actually required and what `20260918120000` was recorded as having
> achieved. `insert_order_from_snapshot` was confirmed to still carry the defect
> in its LIVE body immediately before the apply — `%v_bal_start - v_redeemed +
> v_earned%` and `%, 'earn', v_earned,%` both matched — so this was real work,
> not a no-op.
>
> **Applying it changed nothing measurable:** 111 ledger rows, 65 `earn`, 0
> `earn_pending`, 5 409 points across 5 customers, 72 orders — identical before
> and after. The money-path pair is unchanged (`bfd3f1f4…` / `ca276a84…`), since
> this redefines neither of those two functions. Body byte-identical at
> `0a3dcc0c6c6ee61642a439b128d630de` / 5 555 chars, against a hash pre-computed
> from the merged file.
>
> **IT WAS NOT CALLED LIVE. THE FIRST VERSION OF THIS PARAGRAPH JUSTIFIED THAT
> WITH A FALSE CLAIM, AND THE CORRECTION IS WORTH MORE THAN THE ORIGINAL.** It
> said that because `public.orders` carries 12 non-internal triggers including
> POS-sync enrolment, "even an aborted transaction would enrol food nobody
> ordered". **That is wrong.** Review caught it on #378, and the premise was then
> measured rather than argued: of those 12 triggers, **11 are fully
> transactional** — BEFORE ROW triggers that mutate `NEW`, and two AFTER ROW
> triggers (`emit_order_change_event`, `open_order_refund_record`) that insert
> ordinary rows. All of it rolls back, and the sync worker reads **committed**
> rows, so nothing would ever have been enrolled. The claim also contradicted
> this ledger's own precedent: row 87 used exactly that aborted-transaction
> probe, and `20260920120000` (row 95) ships one.
>
> **Exactly one residue would survive an abort**, and it is the only honest
> reason to hesitate: `set_orders_number` calls `nextval`, and a sequence advance
> is not transactional. A probe would therefore burn one order number and leave a
> gap in the `SM-2026-…` series. Small, real, and nothing like "enrolling food
> nobody ordered".
>
> **So the record now says what was actually done and what it does and does not
> prove.** The identifier sets of the old and new bodies are **identical in both
> directions**, zero added and zero removed — which establishes that **no name
> can fail to resolve**, and that is all it establishes. **It is NOT true that
> the only changes are three string literals**, and the first version of this row
> said so; review caught that too. The migration also removes `+ v_earned` from
> the profile balance update and `- v_earned` from the redemption row's
> `balance_after`. Those are **arithmetic edits, central to the behaviour**, and
> an identifier-set comparison cannot exclude an operator or type error in them.
>
> **What actually covers the arithmetic is the local harness, not the diff.**
> `loyalty_earn_snapshot_path_test.sql` executes the real function six times and
> asserts these exact figures — the balance not moving at creation, and the
> redeem row's `balance_after` being 400 after redeeming 100 of 500 — and two of
> the four killed mutants target precisely these two edits (restore the credit,
> restore the `balance_after` subtraction).
>
> **The generalisable rule, narrowed to what it can carry:** an identifier-set
> diff is strong evidence about **name resolution** across every path, and is
> worth doing when a body is derived from a running one. It is **not** evidence
> about changed expressions. Where those matter and a rollback-safe probe is
> available, run the probe — this row did not, and says so.

> **Superseded — `20260917120000` and `20260918120000` are
> APPLIED, and `20260921120000_loyalty_earn_snapshot_path` is written and NOT
> applied. The count is FOUR.** Outstanding: Moyasar (frozen under §6),
> `20260919120000`, `20260920120000` and this new one. Moyasar still sorts ahead
> of everything — **name the target by version**.
>
> Live read after both applies: **135 repository files / 137 live history rows**,
> latest live version `20260914071044`. Ledger rows 91 and 92 record the two
> applies in full.
>
> **THIS FILE EXISTS BECAUSE `20260918120000` FIXED ONE OF TWO CREATION PATHS,
> AND THIS LEDGER SAID IT HAD FIXED BOTH.** The block above now carries the
> correction; the short version is that "both money-path functions" means
> `place_order` and `compute_order_snapshot`, while that migration actually
> redefined `place_order` and `admin_set_order_status`. The function it did not
> touch is the one that matters here:
>
> | Function | Creates an order | Moves the loyalty balance | Fixed by |
> | --- | --- | --- | --- |
> | `place_order` | yes | yes | `20260918120000` |
> | `insert_order_from_snapshot` | yes | yes | **this file** |
>
> Until now the second still ran the exact line the audit finding is about —
> `set loyalty_points = greatest(0, v_bal_start - v_redeemed + v_earned)` — and
> wrote a real, spendable `'earn'` row at CREATION. Verified live rather than
> read off the repository: its `prosrc` is `da8c457bade050e0a0280a88061d0304`,
> 4 911 chars, byte-identical to `20260826100000_comp_order_totals.sql`, which is
> the only current definition.
>
> **NOTHING MINTS POINTS THROUGH IT TODAY, and that is stated as a bound rather
> than a dismissal.** The function is `service_role`-only and reachable only from
> `begin_checkout_session` / `complete_checkout_session`. Its ONLINE arm needs a
> verified payment and online payment is disabled under §6 — measured: 3 online
> orders, all `pending`, none ever paid. Its other arm is the ZERO-TOTAL path for
> comped customers, and a comped order earns 0, so it writes no ledger row at
> all. The defect returns the moment online payment is enabled, which is a live
> goal rather than a hypothetical.
>
> **WHAT THE GAP ACTUALLY COST is the lesson, not the code.** The property
> "unpaid orders cannot mint spendable points" was asserted after
> `20260918120000`, on evidence that covered one function. Every test exercised
> the path that had been fixed. A grep for the *defect* rather than for the
> *function* would have found it in one command. **When a finding is about a
> BEHAVIOUR, enumerate every implementation of that behaviour before declaring
> it closed.**
>
> **Money path: `place_order` and `compute_order_snapshot` are untouched by this
> file.** It redefines exactly one function, and that function is neither of
> them. No deploy implied — the signature is unchanged, so existing callers bind
> to the new body.
>
> **Derived, not retyped.** The body is extracted by `$$` span from
> `20260826100000_comp_order_totals.sql` (pre-image hashed against the LIVE body
> first — identical) and transformed by three anchored substitutions, each
> asserted to match exactly once: the credit line, the `redeem` row's
> `balance_after` (which subtracted an earn that is no longer in the balance, so
> keeping it would now under-report the customer's own history), and the ledger
> type.
>
> **IT REFUSES TO APPLY OUT OF ORDER, and each refusal was tested rather than
> reasoned.** A leading block asserts all three halves of `20260918120000`: the
> widened CHECK admits `earn_pending`, `place_order` defers earning, and
> `admin_set_order_status` has a promotion path. Each was exercised by building a
> database that fails exactly one of them — narrowing the CHECK back, re-applying
> `20260910120000` over `place_order`, re-applying `20260810100000` over
> `admin_set_order_status` — and all three refused with their own message.
>
> **A source-level parity case, deliberately.** `loyalty_earn_snapshot_path_test.sql`
> CASE 6 asserts the property of BOTH creation paths in one place, so the next
> divergence fails a test rather than waiting to be read out of a diff. That is
> the concrete repair for what went wrong here.
>
> sha256 `ee53f298fd0cc34e7759720767065ff67e19af5f19683810387f90bdfa1c0577`,
> 296 lines / 14407 bytes — re-hash the MERGED copy before applying, per §15.
>
> Cold chain: 135 migrations, 76 suites, 74 passed, 2 quarantined, **0 new
> failures**. Mutation-tested four ways, all four killed by BOTH the migration's
> own block and the suite: restoring the credit, writing `'earn'` again,
> restoring the `balance_after` subtraction, and dropping the redemption debit.

> **Updated 2026-09-13 — the count is THREE, and TWO of the three are not
> frozen.** Outstanding: `20260824100000_moyasar_payment_provider.sql` (frozen
> under §6, unapplied on purpose), `20260916120000_branch_delivery_requests.sql`
> and `20260917120000_branch_reference_entries.sql`. The two new files are
> ordinary, unfrozen work — which restores the *appearance* of an innocent
> referent without making a bulk apply any safer: `20260824100000` still sorts
> ahead of everything, so "apply the outstanding migrations" would sweep the
> frozen payment file in first. **Name the target by version.**
>
> The two are INDEPENDENT of each other — neither redefines a function the
> other defines, and neither touches the money path — so they may be applied in
> either order, each on its own approval.
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-09-13 — `20260917120000_branch_reference_entries.sql` is
> written, validated and NOT applied.** It gives a cashier a branch reference
> sheet — links, numbers, notes and **credentials** — where today a branch_staff
> account cannot see so much as its own branch's telephone number.
>
> **The credential decision is the point of this file.** Owner decision
> 2026-09-13: secret values live in **Supabase Vault**, are shown masked,
> revealed only on an explicit action, and **every reveal is audited**. A
> plaintext column with RLS was considered and rejected. `vault.decrypted_secrets`
> is readable by `postgres` and `service_role` and by **nobody else** —
> `authenticated` holds no privilege on it at all (measured live) — so the only
> door is the definer RPC, which is where branch scoping and the audit row sit.
> The entry table stores a vault id, never a value.
>
> **The asymmetry is deliberate and is the part to review:** the call centre can
> READ every branch's entry rows (it needs branch reference material on a call)
> but can reveal **no** branch's credentials. A console watching forty branches
> is the wrong place to be able to read forty passwords.
>
> sha256 `df8c205cbd78c4f43be7b59088f9f0128c38ce43cd7f23eeb557377fc7db26e6`,
> 379 lines / 18 297 bytes — **re-hash the merged copy before applying** (§9-B.7).
> New objects only; money path untouched; **no deploy implied**; both tables are
> created empty, which its own block asserts.
>
> **WHAT THE LOCAL SUITE PROVES, AND WHAT IT DOES NOT.** The harness stubs Vault
> without encryption (`.github/sql-ci/harness.sql` when this was written; the
> stubs moved to `.github/sql-ci/bootstrap.sql` on 2026-09-19), so the 15 cases prove
> wiring, authorization, branch scoping and the audit row — and say **nothing**
> about cryptography, which is Vault's and is exercised only in Production. A
> passing local run is not evidence that a secret was encrypted.
>
> **An authoring failure worth recording: I added a second `vault.create_secret`
> stub to `bootstrap.sql` without checking whether one already existed.** It
> did, in `harness.sql` (it has since moved to `bootstrap.sql`). The result was an ambiguous overload that broke an
> unrelated suite (`operations_alert_email_dispatch_test`) as collateral. The
> addition was reverted; the existing stub was exactly the right shape. **Look
> for the helper before writing it — a duplicate is worse than an absence,
> because it breaks things that were working.** The calls pass THREE arguments:
> the harness takes three, real Vault takes four with the fourth defaulted, so
> one call form reaches both. A four-argument call would compile locally and
> fail in Production.
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-09-13 — `20260916120000_branch_delivery_requests.sql`.**
> `20260916120000_branch_delivery_requests.sql` is **written, validated and NOT
> applied**. It lets a BRANCH ask the CALL CENTRE to close delivery and lets the
> call centre accept or decline — request only. It does **not** move the
> 2026-08-20 delivery boundary: `set_branch_delivery_pause` is untouched, its
> gate is still `is_admin() or is_call_center()`, and the accept path calls that
> RPC rather than writing `branches` itself, so the pause keeps one
> implementation, one validation and one audit trail.
>
> sha256 `7fc226e10646369c841ec2d1ff6c76f0bd2f54b970e5a4119141e475ac066ba6`,
> 452 lines / 21079 bytes — **re-hash the merged copy before applying** (§9-B.7).
> New objects only; money path untouched; **no deploy implied**. Applying it
> creates an EMPTY table and closes nothing, which its own block asserts.
>
> **A raise rolls back the write that preceded it, and that shaped the design.**
> The first version of `resolve_branch_delivery_request` retired an expired
> request and then raised — so the retirement was rolled back and the row stayed
> `pending` forever, meeting the next operator as the same dead request. Caught
> by CASE 14 of the paired suite, which asserts the row is actually retired
> rather than that an error was thrown. Expiry now RETURNS a result. **A
> plpgsql function cannot both persist a write and raise; if a state transition
> must survive, it cannot be announced with an exception.**
>
> **MUTATION TESTING FOUND A TEST THAT PASSED FOR THE WRONG REASON.** Widening
> `resolve`'s gate to admit a branch operator did NOT fail the suite: the branch
> still got `42501`, because the accept path calls `set_branch_delivery_pause`,
> which refuses them anyway. That defence-in-depth is real and is a direct
> consequence of reusing the pause RPC instead of forking it — the branch is
> blocked at BOTH layers — but it meant the self-approval case proved less than
> it appeared to. CASE 19 now pins every gate at source level. **When a mutant
> survives, ask whether the test was measuring what its name claims.**
>
> Coverage: `branch_delivery_requests_test.sql`, 19 cases weighted toward what
> must NOT happen — filing changes no delivery state, a branch still cannot
> pause delivery, the call centre cannot file, a branch cannot file or withdraw
> for another branch, a customer can neither file nor read. Cold: 130
> migrations, 72 suites, 70 passed, 2 quarantined, 0 new failures.

> **Updated 2026-09-13 (final) — `20260915120000` is APPLIED, and the count is
> back to ONE: Moyasar, frozen on purpose.** Applied 05:46:10 UTC on explicit
> owner approval naming the target by version; live version `20260913054610`,
> history **133 → 134**, ledger row 89. The merged copy was re-hashed and
> matched; the stored body is byte-identical; the money-path pair is unchanged.
> **Applying it changed nothing, and the proof is a timestamp rather than a
> count:** `operations_alert_settings.updated_at` is still 2026-07-22
> 16:55:57.003975+00, so the migration performed no write whatsoever. 272 outbox
> rows (0 email), 108 stored digests, all unchanged — it rewrites no digest
> already written, only what future renders say. Called live afterwards in both
> languages: `External delivery is disabled.` / `الإرسال الخارجي معطل.`, with the
> retracted sentence unreachable in either.
>
> **A one-byte hash discrepancy was a measurement error, not a transcription
> slip — the third of its kind here, and the first at the OPENING delimiter.**
> `prosrc` includes the newline immediately after `as $$`; the extraction had
> started past it. Row 81 recorded the basis trap, row 88 the closing delimiter.
> **Check the span before reporting a mismatch.**

> **Superseded 2026-09-13 — kept because the count is the point: the count was
> TWO, and the second file was not frozen.**
> `20260915120000_digest_external_delivery_line.sql` was **written,
> validated and NOT applied**. It redefines `operations_digest_build` so the
> line closing every digest is derived from `external_dispatch_enabled` rather
> than asserting, unconditionally and in both languages, that external delivery
> is disabled "in this version" — a claim that becomes false the moment the flag
> is turned on, inside an artifact that is stored and read afterwards.
>
> sha256 `2707a17f7797e498fcf46c88ea310ed1b953ba3e400120867e493b3901be1576`,
> 423 lines / 20 247 bytes — **re-hash the merged copy before applying** (§9-B.7).
> Money path untouched, nothing sent, **no deploy implied** (unchanged signature,
> so callers bind to the new body — row 77's lesson). Applying it changes no
> stored digest; with the flag false the new footer makes the same claim as
> before, minus the version clause. Validated on the local chain harness at
> **129 migrations / 71 suites / 69 passed / 2 quarantined / 0 new failures**,
> and mutation-tested five ways.
>
> **This restores the *appearance* of an innocent referent without making a bulk
> apply any safer.** `20260824100000` still sorts ahead of everything, so "apply
> the outstanding migrations" takes the frozen payment file first. Name the
> target by version.
>
> **Three authoring failures are recorded here because they generalise beyond
> this file.** (1) The note that motivated it claimed the Arabic digest had no
> equivalent line; it does, and always did — the claim came from searching the
> live body for a **guessed** Arabic phrase and reading the null result as
> absence. **A negative search proves nothing until the term is validated on a
> known positive.** (2) The migration's first verification block read
> `->> 'body'` when the key is `rendered_body`, got NULL, and **passed** — because
> `NULL <> 'x'` is NULL rather than true, so every assertion was skipped. Use
> `is distinct from`, and fail explicitly on NULL. (3) Mutation testing then
> showed it still passing when the *enabled* branch was corrupted, because the
> live flag is false so that branch never runs — **proving the current state is
> not proving both**. Both branches are now asserted at source level, and both
> states exercised in the paired suite, which can mutate the flag because it
> rolls back. The migration itself performs no write, since one would bump
> `operations_alert_settings.updated_at` on a change meant to move nothing.

> **Updated 2026-09-09 (final) — `20260914120000` is APPLIED, and the count is
> back to ONE: Moyasar, frozen on purpose.**
> **128 repository files / 133 live history rows**, latest live version
> `20260909121702`; ledger row 88. Applied on explicit owner approval naming the
> target by version, one call.
>
> **Nothing moved:** outbox still 156 rows with 0 on `email`, dispatch still
> false, money-path pair unchanged, and `_pre_stranded` byte-identical.
> **Behaviour verified live** — the wrapper is pure over its arguments, so all
> four cases (including both #354 review findings) were exercised read-only
> against the live definition.
>
> **The count is the dangerous shape again.** One file left means "apply the
> outstanding migrations" reads like a no-op and is the one instruction that
> would break the §6 freeze. **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Superseded — TWO unapplied:
> `20260914120000_platform_rollup_suppression` is written and awaiting approval.**
> **128 repository files / 132 live history rows.** Not frozen, not urgent, and
> not Moyasar — but `20260824100000` still sorts ahead of everything, so
> **name the target by version**.
>
> **What it fixes, measured before it was written.** `platform:health` fires on
> `overall_state`, which is derived from five subsystems including `order_flow`
> — so one failing subsystem opened TWO critical alerts on the same tick. Live
> over the previous seven days: two incidents, four critical opens, both
> fingerprints opening and recovering at exactly the same second, with the rollup
> carrying `{"overall_state": "failing"}` and nothing else.
>
> The rollup is now withheld only when a rollup subsystem is already alerting at
> **critical**, and carries `driver_subsystems` attribution when it does fire.
> **A muted subsystem emits nothing, so the rollup still fires for it** — the
> predicate reads emitted conditions rather than raw states precisely so that
> muting one card cannot silence both.
>
> **No money path, nothing sent, no deploy implied.** It changes what is alerted,
> not what is measured. sha256 `3959dcec3257ca2207b5fa217b10ba326d12c523031aaf30275c5ba2bbc7c793`,
> 388 lines / 19 197 bytes — re-hash the MERGED copy before applying, per §15.
> Validated cold at 128 migrations / 70 suites / 68 passed / 2 quarantined / 0 new
> failures, and mutation-tested five ways, all killed. Detail:
> `docs/OPERATIONS_ALERTS_DIGEST.md`.

> **Updated 2026-09-09 (later still) — `20260913120000` is APPLIED, and the count
> is back to ONE: Moyasar, frozen on purpose.**
> **127 repository files / 132 live history rows**, latest live version
> `20260909102949`; ledger row 87. Applied on explicit owner approval naming the
> target by version, one call.
>
> **It sent nothing and changed nothing**, measured: the outbox still holds its
> same 156 rows with zero on the `email` channel, `external_dispatch_enabled` is
> still false, and the money-path pair is unchanged.
>
> **The count is the dangerous shape again.** With one file left, "apply the
> outstanding migrations" reads like a no-op and is the one instruction that
> would break the §6 payment freeze. **Name the target by version.**
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Superseded — TWO unapplied, and the new one is an
> ALERTING correctness fix rather than a feature.**
> `20260913120000_alert_recovery_email_pairing.sql` joins the list: **127
> repository files / 131 live history rows.** Written and awaiting approval; not
> frozen, not urgent, and it is not Moyasar.
>
> **The count going 1 → 2 restores the appearance of an innocent referent
> without making a bulk apply safer.** `20260824100000` still sorts ahead of
> everything, so "apply the outstanding migrations" would sweep the frozen
> payment file in first. **Name the target by version.**
>
> **What it fixes, measured before it was written.** Checking what enabling
> `external_dispatch_enabled` would actually send showed that of the 12 emails
> the previous seven days would have produced, **four were
> `lazywait:sync_degraded` recoveries whose openings were never mailed** — the
> severity floor suppresses the `warning` opening while the `recovered` switch
> admits its `info` recovery, so a responder is told an incident cleared that
> they were never told had started. A `recovered` event now emits an email only
> if the same episode (`alert_id`) already emitted one.
>
> It is the missing half of a guard already in the evaluator, which suppresses
> recoveries on `last_notified_at` — a channel-agnostic field the in-app inbox
> sets, so a warning that never mailed still satisfies it.
>
> **Applying it would send nothing and change no money path.**
> `external_dispatch_enabled` is false, so the branch it guards is unreachable,
> and the file's own verification refuses to land if that flag is true. No deploy
> implied. sha256 `495c8ccbe46ebb7476195b8d1faa2f88846ac62a435e5c44cd44e48f2b146bd5`,
> 299 lines / 15 647 bytes — re-hash the MERGED copy before applying, per §15.
> Validated cold at 127 migrations / 69 suites / 67 passed / 2 quarantined / 0 new
> failures, and mutation-tested five ways: four killed, **one survivor documented
> rather than hidden** (the self-exclusion is insurance against a caller that does
> not exist). Detail: `docs/OPERATIONS_ALERTS_DIGEST.md`.

> **Updated 2026-09-09 — FIVE migrations applied in one morning, and exactly
> ONE repository file is now unapplied: Moyasar.**
> **126 repository files / 131 live history rows**, latest live version
> `20260909073209`. Each was applied on its own explicit owner approval, each
> naming its target by version, one MCP `apply_migration` call per file — the four
> loyalty steps in their required order (`20260907120000` → `20260908120000` →
> `20260910120000`, with `20260909120000` independent of that chain), then
> `20260912120000_export_my_data`. Ledger rows **82–86**.
>
> **The loyalty series is complete and the money-path pair moved three times**, as
> each step's row predicted: it now stands at `place_order`
> `e54caa332404755b733590a673d12c27` / `compute_order_snapshot`
> `ca276a84424e403a98d34860817f815c`. The next row to move it will be doing
> something new. `20260912120000` does **not** move it, which is the right outcome
> for a read-only portability endpoint.
>
> **The count is back to the dangerous shape CLAUDE.md §8 describes.** With one
> file left, "apply the outstanding migrations" reads like a no-op and is the one
> instruction that would break the §6 payment freeze — there is no other file it
> could mean. Name the target by version; that is what makes the count irrelevant.
>
> **Nothing here is delivered by its apply alone.** The "You'll earn N points"
> line and the *Get a copy of my data* screen are both merged and wired and both
> reach customers only in the next EAS build (X2). Enabling loyalty expiry needs
> corrected terms first (`docs/OWNER_ACTIONS.md` §32) and is not lawful yet.
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-09-08 (later) — SIX unapplied again, and the newest one closes a
> LAUNCH-GATE gap rather than a documentation one.**
> `20260912120000_export_my_data.sql` joins the list: PDPL access and
> portability. **126 repository files / 126 live history rows.**
>
> `docs/GO_LIVE_READINESS.md` A6 recorded that deletion and correction exist
> while **access and portability have no implementation** — confirmed live before
> writing it (zero `public` functions matching `%export%`, `%portab%` or
> `%my_data%`). The function takes **no argument** and reads `auth.uid()`; that is
> the security model rather than a convenience, because a portability endpoint
> accepting a customer id is an enumeration oracle for every customer's name,
> phone, addresses and order history. It redefines nothing, touches no money
> path, and is `authenticated`-only. No deploy implied; the mobile screen that
> calls it ships with the next build.
>
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Superseded, kept because the count is the point:**
>
> **Updated 2026-09-08 — SIX unapplied, and the newest one is the only file
> whose ABSENCE makes a live customer document false.**
> `20260911120000_otp_retention_sweep.sql` joins the list: a daily job that
> deletes expired OTP records. **125 repository files / 125 live history rows.**
>
> The Privacy Policy says verification codes are kept "a short period, then
> deleted". Nothing did that — `otp_challenges` held rows from 10 July carrying
> `phone_e164` and `ip_hash`, and only account deletion ever removed them. The
> policy wording was deliberately NOT softened to match the code, because
> lowering a retention promise to fit the implementation is the wrong direction;
> this migration is the fix instead. Until it is applied, that sentence is false.
>
> **Independent of every other outstanding file.** It redefines neither
> money-path function, so their hashes are untouched, and it can be applied at
> any point relative to the loyalty sequence. It touches no order, payment or
> loyalty data.
>
> Its two bounds are the safety-critical part and are asserted by its own
> verification block: challenges go 24 hours past their own expiry, and
> reservations at two days — the identical rule `otp_reserve_send` already
> applies per phone, which is what makes it impossible for the sweep to change
> the login rate limiter's behaviour. Both were mutation-tested. Detail:
> [`LEGAL_DOCUMENTS_AUDIT.md`](LEGAL_DOCUMENTS_AUDIT.md).
>
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Superseded, kept because the count is the point:**
>
> **Updated 2026-09-07 (last of the series) — FIVE unapplied repository files,
> and the apply ORDER now matters for three of them.**
> `20260910120000_loyalty_multipliers.sql` joins the list: points-earning
> campaigns, written and awaiting owner approval. **124 repository files / 125
> live history rows.**
>
> **`20260907120000` → `20260908120000` → `20260910120000`, in that order, each
> on its own approval, each named by version.** Each derives both money-path
> function bodies from the one before it, and each asserts the previous step's
> marker is present before it will land — so a wrong order fails loudly instead
> of quietly installing functions that are missing a rule. `20260909120000`
> (expiry) redefines neither function and can go at any point in the sequence.
>
> **Three of the four redefine `place_order` and `compute_order_snapshot`**, so
> the money-path hashes change three times across the series. Record them at each
> apply rather than reading a change as an anomaly. Only expiry leaves them alone.
>
> **Applying the multiplier file changes nothing**: the table is created EMPTY,
> and an empty table resolves to a multiplier of 1 for every line — which its own
> verification asserts. Nothing earns differently until an administrator creates
> a campaign. Behaviour and the clamp-ordering trap it avoids:
> [`LOYALTY.md`](LOYALTY.md) §5.
>
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Superseded, kept because the count is the point:**
>
> **Updated 2026-09-07 (later again) — FOUR unapplied repository files, and the
> newest one is the first in this series that can DESTROY customer value.**
> `20260909120000_loyalty_expiry.sql` joins the list: points expiry on a fixed
> calendar reset, written and awaiting owner approval. **123 repository files /
> 125 live history rows.**
>
> **It is independent of the two below it.** It redefines neither money-path
> function, so `place_order` and `compute_order_snapshot` hash identically across
> it and it can be applied before, between or after them. It is listed here
> anyway, because "independent" is exactly the property that makes a file easy to
> apply without reading it.
>
> **Applying it changes nothing, and the file proves that rather than promising
> it.** Expiry defaults off, no reset is scheduled, and its own verification
> block asserts both against the live settings row before it will land. What it
> installs is the *mechanism*: four administrator-set columns plus a
> system-owned `loyalty_expiry_next_run_on`, the ledger type CHECK widened to
> admit `expire`, `run_loyalty_expiry()`, and a daily `pg_cron` job that returns
> immediately while the flag is off.
>
> **Enabling it is a separate decision, and it is not merely a §5 action — it
> needs updated customer terms first.** Every earlier step in this series only
> narrowed *future* earning; this one takes points a customer already holds and
> sets them to zero. The live `offers_loyalty_terms` document does not describe
> expiry at all. Behaviour, the five guarantees and the mutation that found a gap
> in its own tests: [`LOYALTY.md`](LOYALTY.md) §4.
>
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Superseded, kept because the shape of the warning is the point:**
>
> **Updated 2026-09-07 (later still) — THREE unapplied repository files, and
> the two new ones have a DEPENDENCY ORDER that is not optional.**
> `20260908120000_loyalty_item_exclusion.sql` joins the list: per-item loyalty
> exclusion, written and awaiting owner approval. **122 repository files / 125
> live history rows.**
>
> **Apply `20260907120000` first, then `20260908120000`, each on its own
> approval, each named by version.** The second derives both money-path function
> bodies from the first, so applying it alone would install functions without the
> pickup-only channel gate. It refuses to let that happen: its self-verification
> asserts `v_loyalty_channel_ok` appears four times in each function before it
> will land, so the order is enforced by the file rather than by whoever is
> reading this.
>
> It redefines `place_order` and `compute_order_snapshot` **a second time**, so
> the money-path hashes change twice across the pair. Record both, rather than
> comparing the end state against the pre-`20260907120000` pair and reporting a
> surprise.
>
> Applying it **excludes nothing on its own**: `products.earns_loyalty_points`
> defaults `true`, so every product keeps earning until an administrator turns
> one off. What does change on apply is the earning *base* — from the payable
> total to the eligible lines, with coupon and redemption shared pro-rata. That
> is a real behaviour change on a live money path even with no product excluded:
> the delivery fee stops earning. With pickup-only on it is a no-op, since an
> earning order has no fee. Detail and the comp trap it closes:
> [`LOYALTY.md`](LOYALTY.md) §3.
>
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Superseded, kept because the reasoning is the point:**
>
> **Updated 2026-09-07 (later the same day) — there are TWO unapplied
> repository files again, and the new one is NOT frozen.** It is
> `20260907120000_loyalty_pickup_only.sql`: loyalty becomes pickup-only, written
> and awaiting owner approval. **121 repository files / 125 live history rows.**
>
> Read that as a change of shape, not only of arithmetic. While exactly one file
> was outstanding, *"apply the outstanding migrations"* could only have meant
> Moyasar, and the warning below said so. Now the same sentence has a plausible
> innocent referent again — and a bulk apply would still sweep Moyasar in,
> because `20260824100000` sorts ahead of everything. **Name the target by
> version.** That is what makes the count irrelevant either way.
>
> **This one touches the money path, which the recent applies did not.** It
> redefines `place_order` and `compute_order_snapshot`, so their hashes
> (`8bd7183832108abb25bcca6942dccd70` / `f955b748b698a1704533f4aaffb835cb`) — the
> pair every ledger row since 2026-08-27 has recorded as *unchanged* — **will
> change**. That is the point of the work, not a surprise, but it retires a
> signal that has been used as a safety check: record the new hashes deliberately
> at apply time rather than reporting a mismatch as an anomaly.
>
> It carries its own interlock. Its closing `DO` block counts
> `v_loyalty_channel_ok` in each function's `prosrc` and **raises unless both
> carry four references**, so a gate that reached only one of the twin pricing
> functions cannot apply at all. Behaviour, evidence and the admin control:
> [`LOYALTY.md`](LOYALTY.md) §2.
>
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

> **Updated 2026-09-07 — `20260903120000_operations_alert_email_dispatch.sql` is
> APPLIED.** Live version `20260907064638`, applied 06:46:38 UTC on explicit owner
> approval naming the target by version; ledger row 79. It changed no behaviour,
> and that was measured rather than assumed: `external_dispatch_enabled` is still
> false, the outbox still holds its same 136 rows with **zero** on the `email`
> channel, and `place_order` / `compute_order_snapshot` hash identically before
> and after. Moyasar was re-verified absent immediately afterwards.
>
> **Superseded the same day: `20260903130000_operations_alert_dispatch_scheduler.sql`
> is ALSO APPLIED** — live version `20260907082317`, 08:23:17 UTC, ledger row 80.
> **Exactly ONE repository file was unapplied at that moment, and it was
> Moyasar** — superseded hours later by `20260907120000_loyalty_pickup_only`, per
> the block at the top of this section. Kept because the reasoning outlives the
> count.
>
> That returned this repository to the state the warning further down describes,
> and it is worth re-reading rather than skimming: with one file left, *"apply the
> outstanding migrations"* reads like a no-op and is in fact the single
> instruction that would break the §6 payment freeze, because there is no other
> file it could mean.
>
> **X3 is one step from closed.** Steps 1-3 are done — the base migration applied
> 06:46:38, `operations-alert-dispatch` deployed as version 1 at 07:18:43, and the
> scheduler applied 08:23:17 with its two Vault secrets created first. **Only
> enabling `external_dispatch_enabled` remains**, and that is the step that
> actually starts mail. Until it happens, `INCIDENT_RESPONSE.md` §1b's named
> watcher is still the real answer.
>
> **The cron job is live and does nothing**, which was measured rather than
> assumed: `invoke_operations_alert_dispatch()` returns `null` while the flag is
> false, taking the early-return branch before any Vault read or HTTP request.
>
> **SUPERSEDED 2026-09-07 — the block below was written while this file was still
> unapplied.** It is kept because it explains why the file exists at all, which
> the status line above does not.
>
> **Updated 2026-09-03 — there are now TWO unapplied repository files, and only
> one of them is frozen.** The second is
> `20260903120000_operations_alert_email_dispatch.sql`: operations alerts v2,
> written and awaiting owner approval rather than held under a freeze. It exists
> because the alert engine has never reached a human — every row it has produced
> is `('in_app','recorded')` and stops in the database (X3 in
> `GO_LIVE_READINESS.md`).
>
> It removes, for the **email channel only**, the three interlocks v1 used to
> make external delivery impossible: the `operations_alert_outbox_v1_dormancy`
> CHECK, the producers' hard-coded `'in_app'` channel, and the settings RPC's
> outright refusal to set `external_dispatch_enabled`. `whatsapp` and `push`
> remain structurally blocked by the replacement constraint. The v1 constraint's
> own comment anticipated exactly this migration.
>
> **Applying it changes no behaviour.** The flag stays false, every producer gate
> is `and external_dispatch_enabled`, and the file ends in a self-verification
> block that raises if the flag moved or if a single `email` row exists. Sending
> additionally requires deploying `operations-alert-dispatch` AND applying
> `20260903130000_operations_alert_dispatch_scheduler.sql`, which supplies the
> pg_cron invocation path the first version lacked entirely — review caught on
> #328 that nothing called the function, so enabling the flag queued mail rather
> than sending it. That scheduler also needs two Vault secrets. **THREE
> repository files are now unapplied**, and only Moyasar is frozen; it sorts
> ahead of both, so a bulk apply still takes the payment file first. Apply,
> deploy, apply-the-scheduler and enable are four separate §5 decisions.
>
> **Since 08:23:17 UTC on 2026-09-07 there is only ONE unapplied file:**
> `20260824100000_moyasar_payment_provider.sql`, frozen under §6. The
> "never apply them together" rule that stood here through several pairings has
> therefore run out of second files — and that makes the situation MORE dangerous,
> not less. A bulk apply no longer sweeps the payment file in alongside something
> legitimate; it applies the payment file and nothing else. Name the target by
> version, as every apply since 2026-08-26 has done.
>
> *Superseded history (note added 2026-11-26): the outstanding set this banner states was true on its own date only. Every file it names is applied today; the current position is the block at the top of this section.*

Two files were applied on 2026-08-22 with explicit owner approval, via the MCP
`apply_migration` workflow, one call per file. Full evidence — pre-live gate,
drift check, verification, advisors and rollback — is in
`docs/MIGRATION_APPLICATION_20260822.md`.

| Repository file | Applied version | Result |
| --- | --- | --- |
| `20260819120000_order_note_length_limit` | `20260822123620` | applied |
| `20260821170000_order_item_notes` | `20260822123940` | applied |

The first was a **dependency the second could not run without**:
`order_item_notes` calls `public.order_note_normalized`, which did not exist in
Production because `20260819120000` had never been applied. The first of those
calls sits in `order_item_note_is_acceptable`, a `language sql` function, and
PostgreSQL validates a SQL-language body at `create function` time under the
default `check_function_bodies = on` — so applying only the second would have
aborted there, in the apply output. The plpgsql write paths after it would have
been accepted, since plpgsql defers resolution to runtime, but the migration
never reaches them.

**Snapshot as of 2026-08-22 only, kept as history. The current position is the
block at the top of this section.**

- Repository migration files (default branch `claude/project-build-ie4b56`): **97**
- Live `schema_migrations` rows: **103**
- Unapplied repository files: **0**
- Latest live version: **`20260822123940`**
  (`order_item_notes`; repository version `20260821170000`)

The 97 / 103 difference is the long-standing **history** divergence, not a
*schema* divergence. It has held at **6** since the 2026-08-12 reconciliation
(79 files / 85 rows) — see `docs/MIGRATION_RECONCILIATION_20260812.md`, and §28
for the 2026-08-21 application. The class-by-class algebra in §4 was last
recomputed from live data on 2026-08-07 and is **not** extended here by
arithmetic alone.

That divergence was **2** when §4 was last recomputed from live data on
2026-08-07, at 68 files / 70 rows: **five** live-only F-class rows carry no
repository file, and **three** H-class repository files (`place_order`,
`loyalty`, `order_idempotency`) were superseded by later consolidated
migrations. `68 files − 3 H-class + 5 F-class = 70 rows`. §4 carries that full
class-by-class algebra, reconciling both sides exactly **as of that date**;
§5 maps a subset of the rows.

> **One of those five F-class rows was discovered during the 2026-08-07 pre-live
> gate and had never been recorded here:** version `20260806045142`, name `noop`, whose
> entire content is `select 1;`. It is a connectivity probe, not a schema change
> — it creates, alters and drops nothing, and the schema is identical with or
> without it. It is documented rather than removed, because deleting a live
> history row is a destructive write needing its own approval and would buy
> nothing. Its presence is why the live count read 66 rather than the 65 this
> ledger previously asserted. Recomputing §4 while chasing it also turned up two
> further miscounts this document had carried for a long time — H was 2 and is
> 3, F was 3 and is 5. Both are recorded in §4.

> **Version alignment was deliberately NOT performed** (run-book Step 3, §9-D).
> `apply_migration` stamped apply-time versions that differ from the repository
> filenames, so the three applied on 2026-08-05 are class **B**, which is what
> most of the ledger already looks like. Aligning them is a separate live
> history write needing its own explicit owner approval.

### The 2026-08-05 application

The three files unapplied before the 2026-08-07 wave — two from PR #142, one
from PR #146 — were applied on 2026-08-05, the same way.

| Repository file | Applied version | Result |
| --- | --- | --- |
| `20260801120000_address_single_default` | `20260805061621` | applied |
| `20260801120100_checkout_session_address_fk_set_null` | `20260805061912` | applied |
| `20260802120000_address_description_trim_all_whitespace` | `20260805061955` | applied |

Pre-live gate (§9-B), recorded before applying:

| Check | Value |
| --- | --- |
| FK `checkout_sessions_address_id_fkey` | `confdeltype='a'` (NO ACTION) — not yet applied |
| `confupdtype` / `confmatchtype` / deferrable | `a` / `s` / false — to be preserved verbatim |
| `checkout_sessions.address_id` NOT NULL | false — the DROP NOT NULL branch does not run |
| Customers holding >1 default address | **0** — migration 1's normalisation UPDATE touched no rows |
| Sessions / snapshot fingerprint | 6 / `0bffc7257feb7ff29731ec6ac35247fd` |
| Sessions the new guard would block | **0** |
| Ledger before | 62 rows, latest `20260729112238` |

Verification (§9-E), after applying:

- **Snapshot fingerprint unchanged: `0bffc7257feb7ff29731ec6ac35247fd`.** This is
  the check that matters — no checkout session row was read for update, written
  or re-priced.
- FK now `confdeltype='n'` (SET NULL) with `confupdtype='a'`, `confmatchtype='s'`,
  not deferrable, same constraint name, still referencing `addresses(id)` — every
  property other than ON DELETE reproduced verbatim.
- `enforce_single_default_address()`, `guard_address_delete_live_checkout()`,
  triggers `trg_addresses_single_default` and `trg_addresses_guard_live_checkout`,
  and indexes `addresses_one_default_per_customer` and
  `checkout_sessions_address_idx` all present.
- Customers with multiple defaults: 0.
- `address_description_is_usable` behaviour re-checked in Production, including
  the assertion that had never run:
  `address_description_is_usable(E'\t\n  \t')` is now **false**. Narrowing
  confirmed — real AR/EN landmarks and the 5- and 500-character boundaries are
  still accepted, 501 still rejected.
- Advisors: **zero ERROR** on both Security and Performance. The only lint naming
  a new object is INFO `unused_index` on `checkout_sessions_address_idx`, which
  is expected for an index created to support a delete path that has not yet run.

**Run-book Step 0 was satisfied by CI, not by the local harness it describes.**
Since PR #145 the `SQL suites` workflow replays the entire migration chain onto a
throwaway PostGIS Postgres and runs all 26 suites against a fresh clone. All
three suites for these migrations (`address_single_default_test.sql`,
`checkout_session_address_fk_test.sql`, `require_address_description_test.sql`)
are present, none is quarantined in `.github/sql-ci/known-failing.txt`, and that
job is green on the merged head. That is a stronger gate than the manual
procedure the run-book was written against, because it runs on every push.

**Still outstanding: the application smoke test** (run-book Step 4.5). Adding two
addresses and promoting one, and the three delete cases, must be exercised in the
mobile app as a real customer. That needs a device and a signed-in account and had
**not** been done *(as of 2026-08-05; whether it has been done since is not known
from the repository, and no other document tracks it — owner to confirm, noted
2026-11-26)*.

### Ten migrations were applied on 2026-07-29

Eight of them closed a **Production incident**: the deployed frontend was
calling RPCs that did not exist in the database, because the repository had run
eight migrations ahead of Production. The visible symptom was a single
PostgREST `PGRST202` error
(`Could not find the function public.admin_list_orders_with_items(p_limit) in
the schema cache`), but the cause was the whole eight-migration gap. Full
detail — including the per-wave verification and the data-drift evidence — is in
**§20**.

All ten are class **B** (same reviewed content; `apply_migration` stamps a
generated apply-time version that differs from the repository filename):

| Repository file | Live version | Applied |
| --- | --- | --- |
| `20260724130000_loyalty_reason_no_order_number` | `20260729073748` | Wave A |
| `20260724190000_loyalty_reason_history_safe` | `20260729073815` | Wave A |
| `20260728120000_discounts_campaigns` | `20260729073932` | Wave A |
| `20260723140000_operations_automation_cron_health` | `20260729074316` | Wave A |
| `20260724120000_order_confirmation_state_machine` | `20260729074810` | Wave B |
| `20260724200000_order_read_contracts` | `20260729074932` | Wave B |
| `20260724170000_require_address_description` | `20260729075631` | Wave B |
| `20260724180000_tap_reference_order_opaque` | `20260729080617` | Wave B |
| `20260729090000_payment_refund_scheduler` | `20260729112224` | Wave C |
| `20260729091000_caller_can_read_order_anon_revoke` | `20260729112238` | Wave C |

**The refund worker scheduled by `payment_refund_scheduler` is DISABLED** *(as of
2026-07-29; superseded — it was switched on 2026-11-19 and read active live on
2026-11-24, see the note under §21's heading)*. The
cron job `payment-refund-worker` (jobid 6, `*/5 * * * *`) was set
`active = false` on 2026-07-29 when the owner postponed all payment work
pending gateway selection. The job row, its schedule and every refund object
were **retained, not dropped** — see **§21** and `docs/PAYMENT_POSTPONEMENT.md`.

### Earlier applications (all owner-approved, all class B)

The 2026-07-20…22 wave, itemized in §5 (rows 39–46) and detailed in §13–§16:

- `20260720120000_lazywait_sync_scheduler` → live **`20260720075244`** (§13)
- `20260721120000_lazywait_confirmation_lifecycle` → live **`20260721082325`** (PR #69)
- `20260721130000_lazywait_synced_ref_guard` → live **`20260721084330`** (PR #70)
- `20260721150000_lazywait_sync_health_summary` → live **`20260721113811`** (PR #71; §14)
- `20260721170000_order_integrity_watchdog` → live **`20260722053151`** (PR #73; §15)
- `20260722100000_operations_health_center` → live **`20260722113923`** (PR #75, squash `91c11b7`; §16)
- `20260723090000_smart_operations_alerts_digest` → live **`20260722143014`**
- `20260723120000_activate_operations_alerts_digest_cron` → live **`20260722165557`**

The **five account-deletion migrations** (live `20260715120000`,
`20260715130000`, `20260716160000`, `20260716170000`, `20260716180000`;
repository files of the same names) are applied and live. They are itemized in §4 ("A is 8, not 3") and have no
row in §5 (see its heading). *Corrected 2026-11-26: earlier text here called
them "not yet itemized/classified in §4/§5" and counted them in "the 64 / 65
totals above"; §4 itemizes them, and no 64 / 65 total exists above this
paragraph.*

### Schema alignment

*Dated 2026-07-14: the paragraph below records the catalog verification of that
date and is not a statement of today's position; see the block at the top of
this section.*

The production schema is **functionally aligned with the repository in full**:
every repository migration is applied and verified, based on catalog/object-state
verification (tables, columns, functions and exact signatures,
SECURITY DEFINER/INVOKER state, pinned `search_path`, grants, RLS policies,
triggers, indexes, storage bucket and policies, realtime publication
membership). The 2026-07-14 trigger-function grant hardening is applied and
verified (§10). **Historical version identifiers and several migration
boundaries still differ** between the repository and production — a *history*
divergence only; the mapping is in §5, which is a subset (see its heading).

## 2. Non-negotiable safety rules

1. **NEVER run `supabase db push` against the production project** while this
   historical divergence exists.
2. **NEVER run `supabase migration repair`** merely to align filenames or
   version numbers.
3. **NEVER rename or rewrite historical repository migrations.**
4. **NEVER edit production `supabase_migrations.schema_migrations` without
   separate, explicit owner approval** (each single-row alignment write is its
   own approval — see §9-D).
5. **NEVER assume a migration is unapplied based only on filename/version.**
   Versions in production are apply-time stamps, not repository filenames.
6. Always consult **this ledger plus live object verification** before
   reasoning about what is or is not applied.
7. Migrations must be **reviewed (including Codex review) and merged** before
   any live application.
8. **Each live migration application requires separate explicit owner
   approval.** Merge approval is not apply approval.

## 3. Evidence and confidence terminology

Claims in this document are labelled: **CONFIRMED** (directly verified),
**STRONGLY SUPPORTED** (consistent, multi-source evidence; not directly
witnessed), **POSSIBLE** (plausible, incomplete evidence), **UNKNOWN**.

The following live facts are **CONFIRMED** (read-only inspection of
`supabase_migrations.schema_migrations`, 2026-07-14, post-Stage-4):

- 39 migration rows exist;
- all 39 store their SQL as **one statements-array entry** (a single blob);
- all 39 share the **same `created_by` value** (the owner's account);
- all 39 have **NULL `idempotency_key`**;
- all 39 have **no rollback entries**;
- earliest version is **`20260708062345`**; latest is **`20260714130000`**;
- `trigger_function_execute_hardening` exists exactly once; the generated
  version `20260714153905` no longer exists;
- table shape: `version` (PK), `statements text[]`, `name`, `created_by`,
  `idempotency_key` (UNIQUE), `rollback text[]`.

Provenance of historical rows: the claim that all historical migrations were
executed through the Supabase **MCP `apply_migration`** tool is
**STRONGLY SUPPORTED** (the single-statement-blob + `created_by` +
timestamp-version recording pattern matches that tool exactly, and does not
match CLI `db push`, which splits statements; the Dashboard SQL editor writes
no history rows at all) — but execution logs do not independently prove the
mechanism for each historical row. The three 2026-07-14 applications
(`support_contact`, `push_notifications`,
`trigger_function_execute_hardening`) are **CONFIRMED** first-hand MCP
`apply_migration` runs, including the observed behavior that the tool stamps
an apply-time version (e.g. `support_contact` was first recorded as
`20260714111153` before its approved single-row alignment to
`20260714070000`). For `trigger_function_execute_hardening` the following is
**CONFIRMED** first-hand: it was applied via `apply_migration` on
2026-07-14; the generated version was `20260714153905`; a separately
approved, exactly-one-row version alignment changed it to `20260714130000`;
**only the version column changed** during that alignment (all non-version
fields byte-identical before/after, fingerprint-verified).

## 4. Classification summary

**Recomputed from live data on 2026-08-07 and, as of THAT date, covering ALL 68 repository
files and ALL 70 live rows. This is a dated snapshot, not the current position: on 2026-11-24 the default branch holds 169 repository files, and the current counts are in `CLAUDE.md` §8.** Previous revisions of this table were scoped to a
56-file subset and, separately, undercounted two classes. Method: match by
`name`, then compare the repository filename version against the live `version`,
and the repository file's `skel` fingerprint against the live row's.

| primary classification | count |
|---|---|
| A. `EXACT_MATCH` (version + name + content) | **8** |
| B. `SAME_CONTENT_DIFFERENT_VERSION` | **54** |
| C. `SAME_NAME_DIFFERENT_CONTENT` | **3** |
| D. `SAME_VERSION_DIFFERENT_CONTENT` (version collision) | **0** |
| E. `REPOSITORY_ONLY_UNAPPLIED` | **0** |
| F. `LIVE_ONLY_MISSING_FROM_REPOSITORY` | **5** |
| H. `SUPERSEDED` (repository side) | **3** |

**Both sides reconcile exactly, with no residue:**

```
repository:  A 8 + B 54 + C 3 + H 3 = 68 files
live      :  A 8 + B 54 + C 3 + F 5 = 70 rows
```

Three movements since this table was recomputed, all on 2026-08-07:

- **B 52 → 53**, when `20260807150000_order_flow_health_card` was applied as
  live `20260807152347` (§25).
- **E 0 → 1**, when `20260807170000_order_flow_alert_condition` merged without
  being applied (§26).
- **E 1 → 0 and B 53 → 54**, when that file was applied as live
  `20260807172027`. The file total stayed at **68** and the row total rose to
  **70**, exactly as §26 predicted before the apply — which is the check that
  the counts were right in both states.

A, C, D, F and H are unmoved.

**Two corrections to numbers this ledger had carried for a long time**, both
found by recomputing rather than by re-reading:

- **H was 2, is 3.** The repository-only files are `place_order`, `loyalty` and
  — previously unlisted — `order_idempotency`. All three were superseded by
  consolidations applied live.
- **F was 3, is 5.** The live-only rows are
  `order_idempotency_and_place_order` (the consolidation of two of the H files),
  `checkout_sessions_fix_payment_status_cast`, `checkout_sessions_zero_total`,
  `harden_trigger_functions`, and `noop` (§1).

**A is 8, not 3.** The five account-deletion migrations
(`account_deletion`, `account_deletion_lock`, and the three
`account_deletion_scheduler_*`) were applied from their repository filenames, so
their live versions equal their repository versions — verified against
`schema_migrations` on 2026-08-07. Earlier revisions listed them as "applied and
live but not yet itemized"; they are itemized now. The other three are
`support_contact`, `push_notifications` and
`trigger_function_execute_hardening`.

**C is unchanged at 3** — `checkout_sessions`, `homepage_banners`,
`loyalty_audit` — the same three names the original audit identified,
independently reconfirmed by fingerprint.

Classifications can overlap semantically in the detailed mapping (e.g. a
live-only row whose content was later consolidated into a repository file is
both "live-only" and "superseded-by-consolidation"); **each ledger entry below
carries exactly one primary classification**, with overlaps explained in its
notes.

> **Superseded scope note.** Revisions of this document before 2026-08-07
> carried a note here restricting the table to the 56 repository / 57 live rows
> itemized in §5 (rows 1–56), with the five account-deletion migrations
> described as "applied and live but not yet itemized". That scoping is gone:
> the table above covers every file and every row, and §5's row-by-row mapping
> is now a *subset* of it rather than its definition. §5 has not been re-derived
> — its class algebra stands as written; only its row list and the arithmetic
> over it have moved, to **64/65** with the addition of rows 62 to 64 — so
> treat §4 as authoritative for counts and §5 as the detailed mapping of the
> rows it covers.
>
> *Corrected 2026-11-26: "64/65" and "rows 62 to 64" described the 2026-08-06
> and 2026-08-07 additions; the table was renumbered afterwards, and rows 62 to
> 64 are now three 2026-08-26 files. §4 is a dated 2026-08-07 snapshot and is
> not authoritative for today's counts; take those from the block at the top of
> §1.*
>
> **Class E is empty again as of 2026-08-07.** It held the two rows added
> 2026-08-06 — `20260806120000_erasure_phone_normalization` (§22) and
> `20260806130000_admin_ranged_orders_and_stats` (§23) — applied that day with
> explicit owner approval and now class **B** (§24); then
> `20260807150000_order_flow_health_card` (§25); then
> `20260807170000_order_flow_alert_condition` (§26). All four are class **B**. The
> operations-automation cron-health migration
> `20260723140000_operations_automation_cron_health` — the last remaining
> class-E row, recorded as repository-only in every earlier revision of this
> document — was applied to Production on **2026-07-29** → live
> **`20260729074316`**, reclassifying it to **B** (§5 row 47, §17, §20).
> Likewise the order confirmation state machine (§18) and the two
> loyalty-reason migrations (§19) are applied, not pending. **Class B is the
> normal steady state of this repository**, because `apply_migration` always
> stamps a generated apply-time version (§12).

Fingerprints: `skel` = MD5 (first 12 hex) of the SQL after removing `--`
comments, all whitespace and semicolons, lowercased — computed with identical
transforms on the repository file and on the live row's joined statements, so
equality means content equivalence regardless of formatting or statement
splitting. `=` in the live column means *identical to the repository
fingerprint on that row*.

**The `repo skel` column drifted from that definition at row 93, and it is
recorded here rather than silently corrected.** Rows 85-92 carry `n/a`, and
rows 93 onward carry the **first 12 hex of the file's sha256** — the fingerprint
§9-B.7 requires be re-hashed from the merged copy before an apply — not the
comment-and-whitespace-stripped MD5 defined above. Both are honest fingerprints
of the same file and neither is wrong, but they are not interchangeable: the
skel is deliberately insensitive to formatting and comments, and the sha256 is
deliberately not. Rows 97-100 follow the current convention so the column stays
internally consistent with its neighbours. Verified by recomputing both hashes
for every row from 85 to 100 against the repository file, not by reading.

**Recomputed 2026-11-24, every `repo skel` cell against its file.** Of the 86 cells that hold a 12-hex fingerprint, 44 hold the skeleton MD5 and 39 hold the file's sha256 prefix, and those 83 reproduce exactly. **The other three did not, and are corrected here rather than left:** rows 75, 79 and 80 had recorded `5a295c494ffc`, `d3ea9fce042f` and `3109efb9c96a`, which match neither the skeleton nor the sha256 of their files. *Corrected 2026-11-26: "and how they were computed is not recoverable" is false for rows 79 and 80. `d3ea9fce042f` and `3109efb9c96a` are the sha256 prefixes of `20260903120000_operations_alert_email_dispatch.sql` and `20260903130000_operations_alert_dispatch_scheduler.sql` after stripping `--` comments, collapsing whitespace and trimming, which is the transform those two rows' notes spell out; both reproduce today. Only row 75's old value, `5a295c494ffc`, was not reproduced.* They now hold the recomputed skeleton, `b3aa4d444af2`, `f6fc27eb01a4` and `f6bdec587ec8` (sha256 prefixes `d1126bcfc585`, `87030c05fcc6`, `c5dbc10e78fe`, which the three rows' notes already quoted correctly). No migration file changed: this is the record, not the artifact.

## 5. Migration ledger — rows 1 to 130, a subset (39 of the 169 repository files have no row)

**Retitled 2026-11-24.** This heading said "Complete authoritative migration ledger", and the table is not complete: counted from the repository, 39 of the 169 files have no row — the five account-deletion migrations from `20260715120000_account_deletion`, `20260801120000` to `20260813143000` (20 files), `20260820100000` to `20260820160000` (13 files) and `20260822090000_branch_availability_retention`. The note below the table already calls it a subset. Use it for the rows it holds, and list `supabase/migrations` for the files.

State result key: ✔ = live object state verified against the current catalog.
Replay risk = risk that mis-tooling (e.g. `db push`) would re-run it against
production.

| # | repo version | repo name | repo skel | live version | live name | live skel | class | state | confidence | action | replay risk | notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | 20260707120000 | extensions_enums_helpers | `01a3c9ac0bcd` | 20260708062345 | extensions_enums_helpers | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 2 | 20260707120100 | profiles | `4dc9d2ad19fc` | 20260708062402 | profiles | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 3 | 20260707120200 | catalog | `acd08850cca1` | 20260708062427 | catalog | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 4 | 20260707120300 | addresses | `64c077d4657d` | 20260708062440 | addresses | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 5 | 20260707120400 | coupons | `e13b80a53a31` | 20260708062503 | coupons | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 6 | 20260707120500 | orders | `73feb7b2d8b9` | 20260708062528 | orders | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 7 | 20260707120600 | app_settings | `fa291a8ee930` | 20260708062543 | app_settings | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 8 | 20260707120700 | place_order | `7058bd13c211` | — | — | — | **H** | ✔ | STRONGLY SUPPORTED | none | high if `db push` | original `place_order`; no live row matches this exact content. Final function state reached production via later exactly-matched migrations (`order_idempotency_and_place_order`, `sec_coupon_usage_race`, `payment_methods`, `place_order_delivery_zone`). Current live `place_order(9 args)` verified |
| 9 | 20260707120800 | loyalty | `f2f4ee1bbbfa` | — | — | — | **H** | ✔ | STRONGLY SUPPORTED | none | high if `db push` | early loyalty logic; content superseded. Loyalty objects verified live (see #10) |
| 10 | 20260707120900 | loyalty_audit | `91c01c701245` | 20260708062643 | loyalty_audit | `69c618090b0b` | **C** | ✔ | STRONGLY SUPPORTED | none | high if `db push` | live row is an earlier, smaller edition (orders loyalty columns, `loyalty_transactions` + indexes + RLS, `adjust_loyalty_points(uuid,int,text)` with admin `42501` guard — all verified live). The repository file gained 2 later edits (git: 3 commits) whose effects reached production through subsequently matched migrations |
| 11 | 20260707121000 | integration_settings | `19a5efeb35a0` | 20260708062704 | integration_settings | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 12 | 20260707121100 | realtime_orders | `20ad6abf51b4` | 20260708062725 | realtime_orders | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 13 | 20260707121200 | perf_indexes | `ca6c3c095d24` | 20260708062734 | perf_indexes | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 14 | 20260707121300 | payments_and_sync | `1db8e3d07cf3` | 20260708062802 | payments_and_sync | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 15 | 20260707121400 | order_idempotency | `cea1fcd356d9` | 20260708062851 | order_idempotency_and_place_order | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical; live name is a longer descriptive variant of the same file |
| — | — | — | — | 20260708063206 | harden_trigger_functions | `e66d3f5bc9e5` | **F** | ✔ | CONFIRMED (content read) | none | n/a (live-only) | live-only early hardening: pins `search_path` and revokes client EXECUTE on `set_updated_at`, `set_order_number`, `handle_new_user`. Effects verified live; repository superseded it with the broader `sec_trigger_search_path` |
| 16 | 20260708130000 | lazywait_integration | `8e64b42ebad9` | 20260709063858 | lazywait_integration | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 17 | 20260708140000 | lazywait_stale_reap | `3c593d8609e2` | 20260709063925 | lazywait_stale_reap | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 18 | 20260708150000 | lazywait_catalog_mapping | `2ef5934d7d7d` | 20260709064007 | lazywait_catalog_mapping | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 19 | 20260708160000 | sec_coupon_usage_race | `c6a0d4a1ed84` | 20260709064101 | sec_coupon_usage_race | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 20 | 20260709120000 | sec_trigger_search_path | `c71a95910669` | 20260709064120 | sec_trigger_search_path | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 21 | 20260709130000 | import_lazywait_catalog | `101b0d01f74b` | 20260709072709 | import_lazywait_catalog | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 22 | 20260709140000 | payment_methods | `ee630dfd7d28` | 20260709111046 | payment_methods | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical. **Payment area — frozen (§21)** |
| 23 | 20260710120000 | delivery_zones | `eab12cc0f3c1` | 20260709115813 | delivery_zones | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 24 | 20260710120100 | place_order_delivery_zone | `e63a1bfcba14` | 20260709151718 | place_order_delivery_zone | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical; recreates `place_order` (current live definition) |
| 25 | 20260710140000 | whatsapp_otp | `5b681f22d61f` | 20260709165615 | whatsapp_otp | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 26 | 20260710150000 | whatsapp_login | `86e2d67e4b6c` | 20260709174957 | whatsapp_login | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 27 | 20260710150100 | whatsapp_login_status_rpc | `ba23f23e2c9e` | 20260709175311 | whatsapp_login_status_rpc | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 28 | 20260710160000 | fix_whatsapp_login_review | `393db5b25757` | 20260709191229 | fix_whatsapp_login_review | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 29 | 20260710170000 | email_integration | `2994d9e5e98c` | 20260709203911 | email_integration | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 30 | 20260710180000 | lazywait_sync_one | `cf7f3fc5e851` | 20260710082112 | lazywait_sync_one | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 31 | 20260712120000 | tap_payments | `2f3d84f9b4b4` | 20260712070033 | tap_payments | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical. **Payment area — frozen (§21)** |
| 32 | 20260712130000 | homepage_banners | `a4070f36bcfc` | 20260712121739 | homepage_banners | `16fe7e5659ff` | **C** | ✔ | POSSIBLE (draft-vs-commit variance) | none | high if `db push` | live row was applied from a marginally different draft (one policy/phrasing delta). Final live state verified: 5 table policies + 4 `banner-images` storage policies + public bucket + trigger |
| 33 | 20260712140000 | legal_documents | `0930fee9750d` | 20260712123717 | legal_documents | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical |
| 34 | 20260712160000 | checkout_sessions | `4295c6e9ca6d` | 20260712185657 | checkout_sessions | `d3e294e05a77` | **C** | ✔ | STRONGLY SUPPORTED | none | high if `db push` | repository file is a pre-commit **consolidation** of the live base apply plus the two live-only fix applies below (repository file contains the payment_status-cast fix markers). Checkout flow verified live incl. zero-total settlement. **Payment area — frozen (§21)** |
| — | — | — | — | 20260712191643 | checkout_sessions_fix_payment_status_cast | `8639b171467f` | **F** | ✔ | STRONGLY SUPPORTED | none | n/a (live-only) | live-only fix; content folded into the repository's consolidated `checkout_sessions.sql` (also semantically SUPERSEDED-by-consolidation) |
| — | — | — | — | 20260712192526 | checkout_sessions_zero_total | `a62f0bfd577e` | **F** | ✔ | STRONGLY SUPPORTED | none | n/a (live-only) | live-only fix; content folded into the repository's consolidated `checkout_sessions.sql` (also semantically SUPERSEDED-by-consolidation) |
| 35 | 20260712170000 | checkout_sessions_hardening | `9f1d8844c9a7` | 20260713044036 | checkout_sessions_hardening | = | B | ✔ | CONFIRMED | none | high if `db push` | content-identical. **Payment area — frozen (§21)** |
| 36 | 20260714070000 | support_contact | `f02603422918` | 20260714070000 | support_contact | = | **A** | ✔ | CONFIRMED | none | none (aligned) | applied 2026-07-14 via MCP `apply_migration`; version aligned to the repository filename by an approved single-row history write |
| 37 | 20260714090000 | push_notifications | `d686d8f6e428` | 20260714090000 | push_notifications | = | **A** | ✔ | CONFIRMED | none | none (aligned) | applied 2026-07-14 via MCP `apply_migration`; version aligned as above |
| 38 | 20260714130000 | trigger_function_execute_hardening | `dbd86ce8831e` | 20260714130000 | trigger_function_execute_hardening | = | **A** | ✔ verified live | CONFIRMED | none | none (aligned) | applied via `apply_migration` on 2026-07-14; originally recorded under generated version `20260714153905`, then separately aligned to `20260714130000` by an approved exact-one-row version update. Removed PUBLIC/anon/authenticated EXECUTE from the three trigger-only functions; the pre-existing explicit `service_role=X` ACL entry remained — it originates from Supabase's platform **default function privileges** applied at creation (CONFIRMED in `pg_default_acl`: postgres-owned functions default-grant EXECUTE to anon/authenticated/service_role), NOT from any live-only grant, so it is not production drift and reproduces identically in any environment built from these repository migrations; function bodies and trigger definitions unchanged |
| 39 | 20260720120000 | lazywait_sync_scheduler | `26b85de4256e` | 20260720075244 | lazywait_sync_scheduler | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Lazywait POS sync pg_cron driver + durable run ledger.** Owner-approved; applied **2026-07-20** via MCP `apply_migration` (exact merged content from PR #67, squash `c6579e6…`); generated apply-time live version `20260720075244` — **not** version-aligned (repository filename version `20260720120000` differs; no §9-D write performed). Verified live objects: `public.lazywait_sync_requests`, `public.lazywait_sync_cron_health`, `public.invoke_lazywait_sync_processor()`, cron job `lazywait-sync` (jobid 2, `* * * * *`, active). No payment/order-intake/worker/payload/delivery/POS change. Full detail in §13 |
| 40 | 20260721120000 | lazywait_confirmation_lifecycle | — | 20260721082325 | lazywait_confirmation_lifecycle | = | B | ✔ verified live (`list_migrations` + live lifecycle objects in service) | CONFIRMED | none | high if `db push` | **Customer-visible POS confirmation lifecycle** (PR #69). Owner-approved; applied 2026-07-21 via MCP `apply_migration`; generated live version differs from the repository filename (class B, no §9-D alignment). No payment/cron/Vault change |
| 41 | 20260721130000 | lazywait_synced_ref_guard | — | 20260721084330 | lazywait_synced_ref_guard | = | B | ✔ verified live (`list_migrations`; version recorded in the migration file header) | CONFIRMED | none | high if `db push` | **Producer-side synced/usable-ref invariant guard** (PR #70). Owner-approved; applied 2026-07-21; redefines `record_lazywait_sync` only. No payment/cron/Vault change |
| 42 | 20260721150000 | lazywait_sync_health_summary | `0f4de301255c` | 20260721113811 | lazywait_sync_health_summary | = | B | ✔ verified live (function properties, grants, live output) | CONFIRMED | none | high if `db push` | **Service-role-only aggregate health summary for the lazywait-sync scheduler** (PR #71, squash `4c3d0bd…`). Owner-approved; applied **2026-07-21** via MCP `apply_migration` with the exact merged file content; observability-only (one new SECURITY DEFINER function; read-only over the ledger, `cron.job`, orders sync state). Full detail in §14 |
| 43 | 20260721170000 | order_integrity_watchdog | — | 20260722053151 | order_integrity_watchdog | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Observe-only order-integrity watchdog** (PR #73, squash `411c7c9`). Owner-approved; applied **2026-07-22** via MCP `apply_migration` with the exact merged content; generated live version differs from the repository filename (class B, no §9-D alignment). Observe-only cron `order-integrity-watchdog` (`*/2`) active; alert outbox populated but unsent. Full detail in §15 |
| 44 | 20260722100000 | operations_health_center | — | 20260722113923 | operations_health_center | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Read-only Operations Health Center** (PR #75, squash `91c11b7`; applied content SHA-256 `c86412dd…`, 33 198 bytes). Owner-approved; applied **2026-07-22** via MCP `apply_migration` with the exact merged content; generated live version differs from the repository filename (class B). Two read-only functions only — the `operations_health_summary()` RPC is staff-gated (`is_staff()`), the `operations_health_overall_state()` helper is `service_role`-only; no tables/cron/triggers. Full detail in §16 |
| 45 | 20260723090000 | smart_operations_alerts_digest | — | 20260722143014 | smart_operations_alerts_digest | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Smart Operations Alerts & Daily Digest engine.** Owner-approved; applied **2026-07-22** via MCP `apply_migration`; class B (generated live version differs from the repository filename). External dispatch remains disabled |
| 46 | 20260723120000 | activate_operations_alerts_digest_cron | — | 20260722165557 | activate_operations_alerts_digest_cron | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Activation of the alerts/digest crons.** Owner-approved; applied **2026-07-22** via MCP `apply_migration`; class B. Created internal crons `operations-alerts-evaluator` (`*/5`) and `operations-digest-generator` (hourly); external dispatch disabled |
| 47 | 20260723140000 | operations_automation_cron_health | — | 20260729074316 | operations_automation_cron_health | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Per-cadence staleness for the two internal-automation crons** on the ops-health scheduled-jobs card (merged `06c9bb0`, PR #85). **Reclassified E → B**: owner-approved and applied **2026-07-29** (Wave A, §20). Two `create or replace function` statements only; no tables/cron/triggers/grants. Full detail in §17 |
| 48 | 20260724130000 | loyalty_reason_no_order_number | — | 20260729073748 | loyalty_reason_no_order_number | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Stops the internal `SM-…` order number reaching the customer-readable `loyalty_transactions.reason`** (Issue #94). Applied 2026-07-29 (Wave A, §20). Adds a predicate, a safe-reason function, a normalizing trigger and a NOT VALID CHECK; `place_order` untouched. Full detail in §19 |
| 49 | 20260724190000 | loyalty_reason_history_safe | — | 20260729073815 | loyalty_reason_history_safe | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | Companion to row 48 — makes the historical loyalty reasons safe on read without rewriting them. Applied 2026-07-29 (Wave A, §20) |
| 50 | 20260728120000 | discounts_campaigns | — | 20260729073932 | discounts_campaigns | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Discounts & campaigns schema.** Applied 2026-07-29 (Wave A, §20). See `docs/DISCOUNTS_CAMPAIGNS.md` for the open business questions that still gate wiring it into `place_order` |
| 51 | 20260724120000 | order_confirmation_state_machine | — | 20260729074810 | order_confirmation_state_machine | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Customer-visible order confirmation state machine + refund enrolment** (Issue #94). Applied 2026-07-29 (Wave B, §20). Creates `order_refunds`, the `orders.refund_state` lifecycle columns, the transition-guard trigger, and the token-fenced `claim_order_refund`/`finalize_order_refund` worker RPCs. **Refund processing is NOT running** — the worker cron is disabled (§21). Full detail in §18 |
| 52 | 20260724200000 | order_read_contracts | — | 20260729074932 | order_read_contracts | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Order read contracts** — the admin/staff order-read RPCs the deployed frontend requires, including `admin_list_orders_with_items`. Applied 2026-07-29 (Wave B, §20); this is the migration whose absence produced the `PGRST202` incident symptom |
| 53 | 20260724170000 | require_address_description | — | 20260729075631 | require_address_description | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | Requires a delivery-address description. Applied 2026-07-29 (Wave B, §20) |
| 54 | 20260724180000 | tap_reference_order_opaque | — | 20260729080617 | tap_reference_order_opaque | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | Makes the provider-facing order reference opaque. Applied 2026-07-29 (Wave B, §20). **Payment area — frozen (§21)** |
| 55 | 20260729090000 | payment_refund_scheduler | — | 20260729112224 | payment_refund_scheduler | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Refund worker scheduler + stale-claim reaper** (PR #112, squash `e36fff1`). Applied 2026-07-29 (Wave C, §20). Adds `expire_stale_order_refund_claims()` and `invoke_payment_refund_processor()` and schedules cron `payment-refund-worker` (jobid 6, `*/5 * * * *`). **That cron was set `active = false` the same day** when the owner postponed payment work; the job row and all objects are retained (§21) |
| 56 | 20260729091000 | caller_can_read_order_anon_revoke | — | 20260729112238 | caller_can_read_order_anon_revoke | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Security hardening (not payment-specific)** — revokes `anon` EXECUTE on `public.caller_can_read_order(uuid)` while `authenticated` retains it, with a DO-block assertion. Closes the Supabase Security Advisor `anon_security_definer_function_executable` finding for that function. Shipped alongside row 55 in PR #112; applied 2026-07-29 (Wave C, §20). Latest live version until the 2026-08-05 application |
| 57 | 20260819120000 | order_note_length_limit | — | 20260822123620 | order_note_length_limit | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Server-side 280-character bound on the customer order note** (PR #222, `aff65ce`; 182 lines). Applied **2026-08-22 12:36:20 UTC** with explicit owner approval; generated live version differs from the repository filename (class B, no §9-D alignment). Adds `order_note_normalized`, `order_note_is_acceptable`, `enforce_order_note` and the `orders` / `checkout_sessions` triggers; no existing row exceeded the bound, so nothing was rejected or rewritten. Executable SQL identical to the file (`skel` `0262280dd19823dcf85ab2b8b125d10b` both sides; *noted 2026-11-26: §4's skeleton of the repository file recomputes to `822b757e2d37…`, and this value does not reproduce from the file under any transform tried, so the "both sides" comparison is not verifiable from the repository*) but the stored text is condensed, 182 → 86 lines — a §9-C1 deviation, §31. Applied by a **Claude Code session** (`session_01VXmTcJDSWXVD9qm7irPbpV`), which applied this and row 58 one after the other via MCP `apply_migration` — one call per file, in dependency order, each followed by read-only verification — on the owner's explicit in-conversation approval. **Corrected 2026-08-24:** this row previously credited the **repository owner** directly, sourced to an owner statement of 2026-08-23; the owner authorised and drove both applications but did not issue the calls, and the mechanism is no longer unrecorded. Detail in §27 and §31 |
| 58 | 20260821170000 | order_item_notes | — | 20260822123940 | order_item_notes | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Per-item order notes** (PR #231, `0eeb66d`; 833 lines). Applied **2026-08-22 12:39:40 UTC**, immediately after row 57, which it **depends on**: it calls `public.order_note_normalized` in five places — `order_item_note_is_acceptable`, `enforce_order_item_note`, `place_order`, `compute_order_snapshot` and `insert_order_from_snapshot`. The first of them, `order_item_note_is_acceptable`, is `language sql` — PostgreSQL validates such a body at `create function` time (`check_function_bodies` on by default) — so applying this one alone would have aborted there, loudly, in the apply output. An earlier revision of this row and of §1 claimed it would have succeeded silently and broken order placement; that was wrong and was corrected in PR #233 after review. Class B, no §9-D alignment. It re-emits four functions; all four matched their repository last-definers before the apply, so nothing live was silently reverted — PR #229's `branch_modifier_availability` guard in `place_order` confirmed present before *and* after. Executable SQL identical to the file (`skel` `89e6adeef95a6ff70b73a6298c672103` both sides; *noted 2026-11-26: §4's skeleton of the repository file recomputes to `2d6cddccd85e…`, and this value does not reproduce from the file under any transform tried, so the "both sides" comparison is not verifiable from the repository*), stored text condensed 833 → 721 lines — §9-C1 deviation, §31. Applied by the same **Claude Code session** as row 57, immediately after it, one after the other — see row 57, including the 2026-08-24 attribution correction. Detail in §31. |
| 59 | 20260824120000 | product_variants | — | 20260825061046 | product_variants | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **`product_variants` — the Lazywait price tier made first-class** (PR #256, `b36e7d8`; 572 lines). Applied **2026-08-25 06:10:46 UTC** on explicit owner approval, via MCP `apply_migration`. Adds `public.product_variants` (12 columns, RLS enabled, 2 policies, 3 indexes), `order_items.variant_id` + `variant_name_en` + `variant_name_ar` with a customer SELECT grant to `authenticated`, and four columns on `lazywait_catalog_items`. Redefines `set_lazywait_mapping`, `clear_lazywait_mapping` and `import_lazywait_catalog`. **Version NOT aligned** — live carries the apply-time stamp `20260825061046`, not the repository filename; realignment is a separate §9-D owner action and has not been performed. Fidelity proven rather than assumed: every function body applied was hashed against the merged file and matched byte-for-byte (`import_lazywait_catalog` md5 `58d2b732f11c17d442350b393db3928c`, 14 387 chars; `set_lazywait_mapping` `951093a076e2e95fb477808eea6e8a6f`; `clear_lazywait_mapping` `4dd0dc0c46a4db8b2c4cabc11199f05c`). File-level fidelity confirmed too: repo and live `skel` are **identical** (`5de875f4a2306f0de46adc23d6180520`, 13 927 normalised chars both sides), so the `live skel` column is `=` and the class-B version difference is the only deviation. Security advisors after the apply: **zero** naming `product_variants`. Detail in §32 |
| 60 | 20260824130000 | place_order_variants | — | 20260825061502 | place_order_variants | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Carry the chosen tier through every order-writing path** (PR #256, `b36e7d8`; 798 lines). Applied **2026-08-25 06:15:02 UTC**, immediately after row 59, which it **depends on**: every redefined body references `public.product_variants`, so applying this one first would have failed on an unknown relation. Redefines exactly four functions — `place_order`, `compute_order_snapshot`, `insert_order_from_snapshot`, `admin_list_orders_with_items`. `begin_checkout_session` is deliberately NOT redefined: it delegates item work to `compute_order_snapshot` and never touches a line. **Version NOT aligned** — live carries `20260825061502` (§9-D, separate approval). All four bodies hashed against the merged file and byte-identical: `place_order` md5 `dcd117de2c3a0f63c048bfa47a96587a` (15 287 chars), `compute_order_snapshot` `a37ee893140629b3636271089df3f576`, `insert_order_from_snapshot` `60b753bc57ef4d20ef529fc42b3ead79`, `admin_list_orders_with_items` `4d2b5d10d9d8124ca8891eb4a39f4d37`. Repo and live `skel` are **identical** (`bbe1a916bc9a227f3211eed57364d497`, 22 947 normalised chars both sides), so `live skel` is `=`. No payment, coupon, loyalty or VAT arithmetic changed — the tier edits are the only difference from row 58's definitions. Detail in §32 |
| 61 | 20260826050000 | place_order_variant_fallback | — | 20260826044204 | place_order_variant_fallback | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **INCIDENT FIX — ordering was impossible for ~22 hours** (PR #263). Applied **2026-08-26 04:42:04 UTC** on explicit owner approval, via MCP `apply_migration`, after CI including `Migration chain + SQL suites` went green. Row 60 made `place_order` refuse any cart line naming no `variant_id` for a product with active tiers; **all 55 active products have one**, and the client that sends `variant_id` shipped in the *same commit*, so no build in a customer's hands could satisfy it. From 2026-08-25 06:15:02 UTC to 2026-08-26 04:42:04 UTC **no order could be placed, for any product** — three attempts logged as 400s from `place_customer_order` with no order row written. This file replaces the refusal with a fallback to the cheapest active tier, applied in **both** passes of the function; fixing only the pricing pass would have stored `variant_id` null and left the POS ticket without a `price_id`. It cannot mis-charge: all **55 of 55** active products have cheapest-tier price equal to `products.price`, which is what a pre-tier client displays. Re-emits `place_order` verbatim from row 60 apart from those two blocks — generated from that file rather than retyped, diffed at generation: 3 hunks, 9 lines removed. Fidelity proven after applying: live body **byte-identical** to the file (`080be48e558798e0c393936d486fc738`, 16 915 chars), one overload, zero executable raises of the refusal, two executable fallback selects. **Version NOT aligned** — live carries `20260826044204` (§9-D, separate approval). Verified by the first order after the fix, `SM-2026-000051`: three lines, each recording its tier and a real `lazywait_price_id`, each charged exactly the card price, synced to the POS on the first attempt. Detail in §33 |
| 62 | 20260826060000 | compute_order_snapshot_variant_fallback | — | 20260826065046 | compute_order_snapshot_variant_fallback | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-08-26 06:50:46 UTC — the online half of row 61.** Row 60 put the same tier refusal into `place_order` *and* `compute_order_snapshot`. Row 61 replaced it in `place_order` only, so for roughly two hours on 2026-08-26 the two order paths disagreed about a cart that named no tier: the cash path fell back to the cheapest active tier, the online path still raised `Please choose an option for a product in your cart`. This file carried the identical fallback across, and **the paths have agreed since it was applied**. **It never caused an outage and could not have**: `begin_checkout_session` is the function's only caller, and it raises `Online payment is not available` on `app_settings.online_payment_enabled` — verified `false` — three lines *before* it calls the snapshot; `compute_order_snapshot` is itself revoked from `anon` and `authenticated`, so there was no direct route either. It was latent, and would have become live the day that flag is switched on — the day a provider is chosen and attention is elsewhere, which is why it was fixed first. **Not a payment change** — no charge construction, verification, webhook, return, provider setting or money field — so §6 never froze it, and it was applied as an ordinary §5 action on explicit owner approval. Generated from row 60's file rather than retyped, whose `compute_order_snapshot` body was confirmed byte-identical to live first (`a37ee893140629b3636271089df3f576`, 8 631 chars); diffed at generation: **2 hunks, 5 executable lines removed** (the `elsif exists` test and its `raise`), the surrounding `if`/`end if` untouched. `create or replace` keeps the signature, so the ACL survives — verified after the apply as `postgres=X | service_role=X`, still revoked from `anon` and `authenticated`. Applied on explicit owner approval via MCP `apply_migration`, after PR #263 merged. **Fidelity proven after applying:** live body byte-identical to the repository file (`f99ed9f7c3bb427f304353f318195c52`, 10 229 chars), one overload, **zero** executable raises of the refusal and **exactly one** cheapest-tier select. `security definer` and `search_path=public` unchanged; `place_order` confirmed untouched by this call. **Version NOT aligned** — live carries the apply-time stamp `20260826065046`, not the repository filename (§9-D, separate approval). Detail in §34 |
| 63 | 20260826070000 | place_order_single_tier_resolution | — | 20260826065228 | place_order_single_tier_resolution | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-08-26 06:52:28 UTC — removes a two-pass window in `place_order`.** Raised by review on PR #263 and confirmed real. The function walks the cart twice: pass 1 validates and prices, pass 2 writes `order_items` once the `orders` row exists. Pass 2 re-queried the product, the tier (including row 61's cheapest-tier fallback) and each modifier, on the assumption that the same rules give the same answer. Under READ COMMITTED they need not — every statement takes its own snapshot — so a catalog write committed between the passes (`import_lazywait_catalog` is exactly one) could leave `orders.subtotal` / `vat_amount` / `total` priced from pass 1 while `order_items`, the receipt and the POS ticket's `price_id` came from pass 2. Narrow (it needs a commit inside one order transaction, and the tier half only opens for a line naming no `variant_id`) but a money bug that fails silently. Pass 1 now records product id and names, quantity, the final unit price **including** modifiers, the normalised note, the tier id and names, and the modifier list with prices; pass 2 writes from that and **issues no query**. Mirrors what `compute_order_snapshot` has always done. Locking was rejected: `for share` blocks an update of the chosen tier but not the insert of a cheaper one, and buys a lock-ordering hazard with the importer. Two intentional side effects: `order_items` is inserted once with its final `unit_price` and `line_total` instead of inserted at base price with `line_total` 0 and updated later — safe because the only BEFORE trigger validates `note` and both modifier-contract triggers are AFTER INSERT `DEFERRABLE INITIALLY DEFERRED`; and pass 2's unguarded modifier lookup is gone, which could previously abort the whole order on a `name_en` not-null violation if a modifier went inactive mid-transaction. **No refusal or validation rule changed** — `raise exception` count 23 → 23 — and no money arithmetic changed. Generated from row 61's file, whose body was confirmed byte-identical to live first (`080be48e558798e0c393936d486fc738`, 16 915 chars). Applied on explicit owner approval via MCP `apply_migration`, immediately after row 62, with zero orders placed in the preceding 15 minutes and nothing in the POS sync queue. **Fidelity proven after applying:** live body byte-identical to the repository file (`8bcc3354ac572a56dfe4c0c612bff890`, 17 937 chars), one overload; the cheapest-tier select, the product lookup and the modifier lookup each appear **exactly once**; the write pass reads `jsonb_array_elements(v_lines)`; **zero** `update public.order_items` statements remain. **Executable** `raise exception` count is **23 before and 23 after** — the raw text count is 24 on both sides because one occurrence sits inside a comment, which is the kind of thing that has produced a false alarm in this repository before. ACL, `security definer` and `search_path` unchanged. Security advisors after both applies: **82 lints, zero naming `place_order` or `compute_order_snapshot`** — both are revoked from `authenticated`, so the SECURITY DEFINER advisor does not reach them; every lint is pre-existing and unrelated. **Version NOT aligned** — live carries `20260826065228` (§9-D, separate approval). Detail in §34 |
| 64 | 20260826080000 | import_lazywait_addon_groups | — | 20260826080319 | import_lazywait_addon_groups | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-08-26 08:03:19 UTC — Lazywait add-on groups become app options** (PR #266). Before it, `import_lazywait_catalog` wrote categories, products, variants and branches and mentioned modifiers **nowhere**, so `product_modifier_groups` held **zero** rows in Production and no product offered an option of any kind. Adds two partial unique indexes, `import_lazywait_addon_groups()`, and a redefinition of `import_lazywait_catalog` that calls it **last** — the helper links groups to products through `products.lazywait_item_id`, so it must run after that pull's products exist. **Two facts from the 2026-08-26 pull drive the design and both fail silently if assumed the other way:** membership is readable only from the group (every add-on's `addons_group_id` is null, 0 of 10 non-empty), and one add-on may sit in several groups while `modifiers.group_id` is `NOT NULL` — hence one modifier row per (group, add-on) pair and `lazywait_addon_id` deliberately **not** unique. **CI caught a real defect in the first revision:** the detach step sat inside a loop that only visits groups an item still references, so a group dropped by its last item would have stayed attached to the product forever — customers still asked to choose from a group Lazywait no longer offered and, since these groups can be required, still blocked from ordering. Fixed before merge; the detach now runs once after the loop over every Lazywait-owned group, guarded to skip entirely when the cache holds no items so a partial pull can never strip the menu. **Fidelity proven after applying:** both bodies byte-identical to the repository file (`ed5e10237e45a9824d830b850eb07595`, 8 109 chars; `8ccdc8cf823061ac5e635f8c92477344`, 14 816 chars), both indexes present, helper ACL `execute` to `service_role` only. **Verified by running the import:** `modifier_groups` 1 → 2, `modifiers` 3 → 13, links **0 → 1**; مشروب الوجبة imported at min 1 / max 1 / required with ten options, the unreferenced "Test" group skipped, the hand-made group untouched, zero duplicates, and the menu unmoved at 55/61 products and 144/147 tiers. **Version NOT aligned** — live carries `20260826080319` (§9-D, separate approval). Detail: `docs/LAZYWAIT.md` |
| 65 | 20260826090000 | comp_members | — | 20260826114717 | comp_members | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-08-26 11:47:17 UTC — the comped-customer membership** (PR #269, squash `fa0faf8`). The owner asked for a 100% discount for a named group; nothing in the project could express it — `coupons` has no per-customer targeting, `campaigns` is applied but dormant and has no eligibility column, and `profiles` carries no group or tier. Adds `public.comp_members` (6 columns, RLS enabled, one own-row SELECT policy, one partial index) and `public.comp_member_audit` (mirroring `role_change_audit` down to the `on delete set null` FKs, so account deletion still works without erasing the money trail), three admin RPCs gated on `public.is_admin()` — role **and** AAL2 — and two `orders` columns, `is_comped` and `comp_discount_amount`. **Safe in isolation and verified so:** the table starts empty, and all **44** existing orders were confirmed unchanged after the apply (0 comped, 0 carrying a comp amount). **The customer read is COLUMN-scoped, not row-scoped** — `grant select (profile_id, is_active)` — because RLS filters rows and the own-row policy alone would have handed the customer `note`, which holds the administrator's private reason written *about* them, and `added_by`. That was a Codex review finding on the PR, confirmed real and fixed before merge; `comp_members_test.sql` case 10 asserts both columns raise `42501`. Zero client INSERT/UPDATE/DELETE grants: `admin_set_comp_member` is the only door. **Version NOT aligned** — live carries the apply-time stamp `20260826114717` (§9-D, separate approval). Detail in §35 |
| 66 | 20260826100000 | comp_order_totals | — | 20260826115025 | comp_order_totals | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-08-26 11:50:25 UTC, immediately after row 65, which it depends on** — every redefined body reads `public.comp_members`, so applying this first would have failed on an unknown relation. Redefines exactly three functions: `place_order`, `compute_order_snapshot` and `insert_order_from_snapshot`. **All three, deliberately** — the cart is priced in three places and this repository has twice shipped a rule applied to one path and not its twin (rows 61/62 are that same defect, two hours apart). A comp skips the coupon block (otherwise a limited code's `usage_count` burns on an order that was free anyway), skips loyalty redemption, and zeroes the total **before** VAT is derived from it, so VAT falls out at 0.00 with no second rule to keep in step. **`payment_status` becomes `'paid'` with `paid_at` set, and that is load-bearing rather than tidy:** `set_lazywait_initial_sync` parks a non-paid ONLINE order at `awaiting_payment` and `begin_payment_attempt` refuses a total of 0, so a comped order left `'pending'` would never reach the kitchen and could never be paid — stranded permanently. `paid_at` is stamped because watchdog rule R1 `PAID_ORDER_NOT_SYNCED` requires it non-null, so a null would put comped orders in a blind spot. **What did NOT change:** the branch delivery minimum (judged on `subtotal`, which a comp does not touch), `subtotal` as the real goods value, and `discount_amount` still meaning *coupon* so the admin coupon report is not corrupted. Generated from rows 61/62/60's files rather than retyped, after confirming each matched live byte-for-byte at generation time (`8bcc3354…` 17 937, `f99ed9f7…` 10 229, `60b753bc…` 4 617). **Fidelity proven after applying:** all three live bodies byte-identical to the merged file — `place_order` `b3d00f382d44c522a12fe5bf58d6c20b` (20 186 chars), `compute_order_snapshot` `e98d309a9b3a82701c485c79cc6d7cb5` (11 372), `insert_order_from_snapshot` `da8c457bade050e0a0280a88061d0304` (4 911). **Version NOT aligned** — live carries `20260826115025` (§9-D). Detail in §35 |
| 67 | 20260826110000 | checkout_zero_total_idempotency | — | 20260826115122 | checkout_zero_total_idempotency | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-08-26 11:51:22 UTC — closes a PRE-EXISTING defect before comped customers made it reachable.** `begin_checkout_session` settles a zero-total cart inside a single call: it inserts the session, creates the order and flips the session to `'consumed'`. Its retry lookup required `status = 'pending_payment'` and it passed `p_idempotency_key = null` to `insert_order_from_snapshot`, so a retried call with the same cart key matched nothing at either level and produced **a second session and a second free order**. A flaky mobile network is enough — precisely the scenario order idempotency was added for in 20260707121400. **It had not bitten** because online payment is disabled and that check sits above the snapshot, and because a zero total was otherwise only reachable by fully covering a cart with points and a coupon; comped customers make the branch ordinary. Fixed in two independent layers: the reuse lookup now also matches a session that already produced an order (the sequential retry), and the key is carried onto the order so `orders_idempotency_idx` refuses a duplicate (the concurrent retry), with the loser returning the winner's session and dropping its own so one key still means one session. **Two limits recorded rather than glossed:** a client sending no idempotency key still has no protection (the mobile cart always sends one), and the concurrent branch is **not covered by the SQL suite** — reaching it needs the loser's first lookup before the winner commits and its recovery lookup after, an ordering one psql connection cannot produce. A case for it was written, observed to pass *without* exercising the delete, and removed; the gap is stated in the migration itself. The sequential retry IS covered, and was confirmed to **fail** against the pre-fix definition. **Fidelity proven after applying:** live body byte-identical to the merged file (`1cc3338fa22994e7483a90d8b3f64e49`, 6 408 chars). **Version NOT aligned** — live carries `20260826115122` (§9-D). |
| 68 | 20260827090000 | admin_search_phone_normalization | — | 20260827063613 | admin_search_phone_normalization | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-08-27 06:36:13 UTC — the admin customer search stops depending on how a phone number happens to be stored** (PR #272, squash `47f18f2`). Found from the Comped Customers panel on its first live use: an admin searched `+966555000667` and got "No matching customers". `admin_search_role_candidates` matched `phone_number ilike '%'||query||'%'` — a raw substring over a column that is **not stored in one shape**. Live data held **four `9665…` and one `+9665…`**, because `profiles.phone_number` is written raw from `auth.users.phone`. So typing `+966555…` matched 1 of 5 customers, `0555…` matched **0 of 5**, and bare digits matched 5 of 5. **The failure mode is what made it worth a migration:** a customer who exists and one who does not both render as "No matching customers", so the operator cannot tell them apart — and on this particular panel the wrong conclusion is "that person has no account". Now normalizes **both sides** through `normalize_ksa_e164`, the same function and the same both-sides treatment 20260806120000 already applies to erasure for this exact drift; a complete number matches **exactly** (no false positives — `…667` must not also return `…668`), a partial matches forgivingly with each prefix strip length-guarded so a short query cannot reduce to `''` and match everyone. Storage is deliberately **not** rewritten: normalizing existing values would be a bulk write to live customer PII to fix a read path, and would leave every future writer free to reintroduce the drift. The same function backs the staff-role candidate picker, so that trap closed too. **Verified live after applying** by replaying the predicate against a real stored `9665…` row: all five typed shapes (`+9665…`, `9665…`, `009665…`, `05…`, `5…`) resolve to the same customer. Body `9d476656ccdf422ba23ff80ef4173008` (3 028 chars). Covered by `admin_search_phone_normalization_test.sql`, 6 cases, **observed failing at case 2 against the pre-fix definition**. **Version NOT aligned** (§9-D). Detail in §36 |
| 69 | 20260827100000 | comp_members_by_phone | — | 20260827063746 | comp_members_by_phone | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-08-27 06:37:46 UTC — a comp can be attached to a PHONE NUMBER before that person has an account.** Owner's requirement: *"when the number of someone in comped customers enters the app, they should see the prices as 0."* Row 65 keyed membership on `profile_id`, which is backwards for how the decision is made — the owner knows the NUMBER, usually before that person has opened the app. Adds `comp_members.phone_e164` (canonical `+9665XXXXXXXX` by check constraint), makes `profile_id` **nullable**, moves the PK to a surrogate `id` because neither natural key is present on every row (5 of 10 live profiles carry no phone at all), adds two partial unique indexes and `comp_member_audit.target_phone`. **THE MONEY PATH IS NOT REDEFINED** — `place_order`, `compute_order_snapshot` and `insert_order_from_snapshot` are untouched, and both hashes were confirmed **unchanged across the apply** (`8bd7183832108abb25bcca6942dccd70`, `f955b748b698a1704533f4aaffb835cb`). That is the design, not an omission: a pending row has `profile_id` NULL and never matches the pricing lookup, which is correct because an unclaimed number has no account and cannot place an order. All **18** pre-existing cases in `comp_members_test.sql` pass unchanged, which is the evidence for the claim rather than an assertion about it. **The binding happens at the moment ownership is proven, and there are THREE such paths, not two** — the third was missed in the first commit and found in review: `handle_new_user`, `handle_auth_user_phone_confirmed`, and `mark_phone_verified`, which backs `whatsapp-verify-otp` and never touches Supabase Auth at all. Without a claim there a customer comped by number who verified that way would have been **charged in full forever**. Safe to claim there because `mark_phone_verified` is EXECUTE-able by `service_role` **alone** (verified live: `authenticated` false, `anon` false) and its only caller checks the requested number against `auth.users.phone` before consuming a matching OTP; case 22 asserts that grant so a future loosening fails the test rather than opening a hole quietly. **A second review finding, also real:** `admin_set_comp_member` resolved an account from an **unconfirmed** `auth.users.phone`, which is set at OTP *request* time — now requires `phone_confirmed_at`, or `profiles.phone_verified` on the fallback; an unresolved number stays PENDING and binds later. **Applying comped nobody:** `comp_members` still 1 row / **0 active** / 0 pending afterwards, the single existing row backfilled to canonical `+9665…`, audit still 2 rows, both comped orders unchanged at `total` 0.00. **A transcription slip during the apply was caught and corrected** — see §36. Bodies: `admin_set_comp_member` `55009930c7bfdac7d4e79864b83dcdff` (5 579), `claim_comp_membership` `2df644c097dc7fb2c4fbd3136573605b` (1 144), `handle_new_user` `3737461bfd0fcfb6e92766c04aba0175` (796), `handle_auth_user_phone_confirmed` `526ad4d149754e2eb5a9691ffd6ce458` (663), `mark_phone_verified` `fc71ade769b833fcad02a5fe5c907d4f` (478), `admin_list_comp_members` `0ae53f5ad305936a016fc287a3545ede` (866), `admin_list_comp_member_audit` `5184b90dc10e0a90f6d9d4718f3f166a` (878). **Version NOT aligned** (§9-D). Detail in §36 |
| 70 | 20260827110000 | comp_erasure | — | 20260827064044 | comp_erasure | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-08-27 06:40:44 UTC, after row 69 which it depends on** — it reads `comp_member_audit.target_phone`, a column row 69 adds, so applying it first fails on an undefined column. Row 69 created a new place a customer's phone number is written, and **two of those places carry no FK back to the user**, so nothing in the existing deletion path would have removed them: an UNCLAIMED `comp_members` row holds `phone_e164` with `profile_id` NULL, so the `on delete cascade` that removes a claimed row never fires for it; and `comp_member_audit.target_phone` sits on the permanent trail whose `target_user_id` is deliberately `on delete set null` so "who was made free, and why" outlives the account — a raw phone number surviving there defeats exactly that intent, being the one field that re-identifies a customer who asked to be forgotten. `anonymize_account_data` now deletes the claimed membership by FK (which also matters for the anonymize-without-delete path, where a comp outliving its account would silently re-apply if the number were re-registered), deletes an unclaimed row by normalized value, and **nulls the number out of the audit while keeping the row**. Two new counts in the summary, `comp_memberships_deleted` and `comp_audit_phones_cleared`. Everything else is the live body carried over verbatim — the orders/addresses/devices/sessions/loyalty/OTP/WhatsApp work, the `auth.users`-then-profile phone precedence, and the `phone_purge_attempted` wording. Body `37e0162ca97f4bf5ff8ca3ab31ffd5c8` (4 282 chars). Covered by `comp_members_test.sql` case 20. **Version NOT aligned** (§9-D). |
| 71 | 20260827120000 | lazywait_delivery_sync | — | 20260827082634 | lazywait_delivery_sync | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-08-27 08:26:34 UTC** on explicit owner approval, via MCP `apply_migration`. Opens the POS gate for delivery orders. Redefines four functions: `set_lazywait_initial_sync` (drops the branch that parked EVERY delivery order at `blocked`/`delivery_schema_unconfirmed` on INSERT — the reason SM-2026-000057 died with `sync_attempt_count = 0` while the customer was pushed "we sent it to the kitchen"); `lazywait_requeue_eligibility` (6-arg dropped, 7-arg created with `p_blocked_reason text default null`, refusing the now-retired `delivery_schema_unconfirmed` so three stale legacy rows — one 1 month 2 days old, all with `pos_sync_deadline_at` NULL — could not be swept into Retry); `requeue_lazywait_order` (passes the reason through); and `confirm_order_payment` (drops `order_type = 'pickup'` from both release clauses, which was a THIRD instance of the same filter and would have kept paid online deliveries out of the queue even with the trigger open). **The money path was verified, not assumed**: `place_order` (`8bd71838…`) and `compute_order_snapshot` (`f955b748…`) hash identically before and after. Moyasar re-verified absent (0 functions, 0 rows, `provider_name` still `tap`, disabled). Paired with the `lazywait-sync` **v6** deploy the same day — the two are halves of one change: the migration alone admits a delivery order to a queue whose worker still refuses it, which is exactly what stranded SM-2026-000058 in the 40-second gap. Proven live by **SM-2026-000059**: POS ticket #3 at 10:15 UTC, 42 s end-to-end, first attempt, `success: true`. Covered by `lazywait_delivery_sync_test.sql` (8 cases; case 1 and case 6 verified failing against the pre-fix bodies). **Version NOT aligned** (§9-D). |
| 72 | 20260827130000 | watchdog_delivery_coverage | — | 20260827104053 | 20260827130000_watchdog_delivery_coverage | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-08-27 10:40:53 UTC** on explicit owner approval, via MCP `apply_migration`, immediately after PR #275 merged as `c4b46c1` and the file was hashed against its merged copy (`0298a4d9294f299b`, 24 857 bytes — identical). Redefines ONE function, `order_integrity_watchdog`, removing `and o.order_type = 'pickup'` from rules **R1 PAID_ORDER_NOT_SYNCED** and **R7 PAID_ORDER_DEAD_LETTER**. Both filters were correct while delivery was gated at insert and became a monitoring blind spot the moment row 71 let `confirm_order_payment` release paid deliveries into the sync queue — a paid delivery order could fail or dead-letter with no critical incident raised at all. **The body was extracted mechanically** from `20260721170000` with two `sed` substitutions rather than retyped; `diff` showed exactly two changed lines across 438. That method was chosen deliberately: hand-retyping a body is how comment drift reached four `pg_proc` entries during the comp application (§35). **Verified after apply**: pickup filters in the function 2 → **0**; R1's `sync_blocked_reason <> 'delivery_schema_unconfirmed'` exclusion deliberately retained; **nine distinctive in-body comment sentences all probed present**, so no comment drift; `place_order` (`8bd71838…`) and `compute_order_snapshot` (`f955b748…`) hash **unchanged**; Moyasar still absent (0 functions, 0 history rows). **Proven running**: cron run 26076 at 10:42:00 UTC, `success`, 11 rules evaluated, 68 ms, 0 incidents, no error code — the first tick after the apply. Covered by `order_integrity_watchdog_test.sql` (4 new cases; the suite fails at `DELIVERY R1 FAILED` when the migration is removed). **Version NOT aligned** (§9-D). |
| 73 | 20260827140000 | product_images_bucket | `7975fabde4b5` | 20260827195223 | product_images_bucket | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-08-27 19:52:23 UTC** on explicit owner approval ("apply the two migrations"), via MCP `apply_migration`, one call, immediately after PR #281 merged as `1837ca6`, with the file hashed against its merged copy first (`606d06ed9466f091`). **WAS A GAP ROW UNTIL 2026-09-02; now closed from a recovered record.** The provenance above was never lost — it was written on the day of the apply in **PR #282**, which was still open six days later while this row said the detail was unknown. That pull request is the source for the approval, the UTC time, the mechanism and the merged commit. Two independent corroborations were required before adopting any of it: the repository file's sha256 prefix computed today is `606d06ed9466f091`, **identical to the hash #282 recorded**, and the live version stamp `20260827195223` matches the claimed 19:52:23 apply time to the second. **The `=` and the class are MEASURED here, not adopted from #282**, which is the distinction that matters: #282's hashes compare a repository file to a repository file and say nothing about live content. §4's skeleton transform was run on both sides today — `7975fabde4b5` over the repository file and `7975fabde4b5` over the live row's joined statements (1 statement, 3 370 stored chars). That is what earns `=` and class B; without it these columns would have stayed `?`. **Storage only; NO table change.** Creates the public `product-images` bucket (5 MB; `image/jpeg,image/png,image/webp`) and three `storage.objects` policies — insert/update/delete — each gated on `public.is_admin()`, i.e. role **and** AAL2. A deliberate near-copy of `20260712130000_homepage_banners.sql`'s storage half: a separate bucket rather than a folder inside `banner-images`, so a cleanup that empties banners can never delete the menu's photography. **Why it was needed:** Lazywait cannot supply product photos — `GET /menu/products/items` carries a `photo` key on 77 of 95 cached items and every value is null — so all 55 active products sat at `image_url` NULL with no way to fill it. **Verified live 2026-09-02** (the post-apply verification #282 recorded, re-run rather than quoted): bucket present, `public`, limit 5 242 880, MIME list exactly as intended; **3** product-image policies; the **3** `banner_images_*` policies **intact**. **No longer dormant.** #282 recorded the bucket as holding zero objects with no product carrying an image. Live today: **1 object in the bucket and 1 product with an image** — the feature has been used since. **Version NOT aligned** (§9-D). |
| 74 | 20260827150000 | menu_display_order | `bcf06b0084a1` | 20260827195309 | menu_display_order | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-08-27 19:53:09 UTC**, 46 seconds after row 73, on the same explicit owner approval and by the same mechanism, with the file hashed against its merged copy first (`d89df6be3b2f2409`). **WAS A GAP ROW UNTIL 2026-09-02**, closed from **PR #282** on the same corroborated basis as row 73: the repository file's sha256 prefix computed today is `d89df6be3b2f2409`, matching #282's recorded hash, and the live stamp `20260827195309` matches the claimed time to the second. **The `=` and class B are measured, not adopted** — §4's transform gives `bcf06b0084a1` over the repository file and `bcf06b0084a1` over the live row's joined statements (1 statement, 7 505 stored chars). **NO table change**: adds `reorder_categories(uuid[])` and `reorder_products(uuid, uuid[])` — the missing WRITE side of two `sort_order` columns already honoured on the READ side. Measured before that apply: 5 active categories over 3 distinct `sort_order` values, and **55 active products sharing ONE value**, so item order within a category was whatever Postgres returned for a tied sort — unstable between queries. **The property that makes it safe:** each function writes the whole ordering in ONE statement from an array whose *position* is the rank (`with ordinality`), so a gap or duplicate rank is not a producible failure mode and no client-computed integer is trusted. `reorder_products` additionally takes `FOR UPDATE` on the category before counting and demands the **complete** membership — checking only that every id belongs to the category would let a product moved in concurrently keep a colliding inherited rank. `reorder_categories` deliberately allows a partial list (a new category defaults to 0 and sorts to the front, visible and one click from correct), and the migration records that asymmetry so it does not read as an oversight. **Verified live 2026-09-02:** both functions present, **both `SECURITY DEFINER`**, both gating on `is_admin()`. Covered by `menu_display_order_test.sql` (11 cases; the admin-gate case was proven to fail against an ungated copy). **Version NOT aligned** (§9-D). |
| 75 | 20260828090000 | customer_order_state_inflight | `b3aa4d444af2` | 20260828182228 | customer_order_state_inflight | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-08-28 18:22:28 UTC** on explicit owner approval ("apply the migration", given immediately after the session named this file and stated that applying it needed separate approval), via MCP `apply_migration`, one call, target named explicitly. Merged first as PR #287 squash `32a6f42`; the file was hashed from the **default branch** before sending (`d1126bcfc585fbf4fe3292b9b036bcd64d3b214f2621a1c7839833fe44af1922`) and confirmed identical to the branch copy CI had tested. Redefines **one** function, `public.customer_order_state`, with two corrections: the in-flight test `when p_sync_state = 'syncing' then 'sending_to_branch'` moves **ahead of** the phase-marker test, and the stale auto-retry arm (`p_sync_state = 'failed' and p_next_attempt_at > now()`) is deleted. **Why:** `pos_create_attempted_at` is stamped immediately before the Create Order POST leaves, so `syncing` + marker is the normal in-flight window of *every* order; the marker-first ordering therefore classified healthy orders as ambiguous. The TypeScript mirror was fixed in PR #286 (`d763d79`) after a customer was shown "we could not verify whether the branch received this order" for **SM-2026-000070** — synced as ticket #2 in 7.30 s, `sync_attempt_count 0`. The auto-retry arm predates the manual-resend-only policy — `20260813143000_manual_only_pos_resend.sql`, merged as `f7515e5` (PR #205) on 2026-08-13, which introduced the migration and the matching TypeScript change in the **same commit** while leaving this SQL clause behind. **That migration has no row in this ledger**, which stops at row 56 for 2026-07-29 and is an acknowledged subset (see the reconciliation note below the table) — cite the file, not a row number; SQL and TypeScript had disagreed on it for **15 days** with both suites green. **The `=` is earned rather than assumed:** §4's skeleton transform over the merged file gave `5a295c494ffc` *(corrected 2026-11-26: it does not — the skeleton of the merged file is `b3aa4d444af2`, which the cell now holds, and the sha256 prefix is `d1126bcfc585`)*, and over the exact statement text sent to `apply_migration` it gives `5a295c494ffc` — identical, because the file's entire 54-line header is `--` comments, which that transform strips. Content equivalence therefore holds by construction and was checked, not inferred. **Pure function replacement:** identical signature (`p_next_attempt_at` is retained as a parameter precisely so `CREATE OR REPLACE` replaces rather than adding an overload — confirmed after apply, overload count **1**), identical volatility (`stable`), `search_path` and grants; **no table is read or written**. **Verified after applying, behaviourally rather than only textually** — the five cases were executed against the live function: `syncing`+marker → `sending_to_branch` (was `verifying_with_branch`, THE fix); `failed`+future `sync_next_attempt_at` → `branch_failed_retry_available` (was `sending_to_branch`); and unchanged: `syncing`+ref → `verifying_with_branch`, marker-outlived-send → `verifying_with_branch`, `synced`+usable ref → `confirmed_by_branch`. All five now match the TypeScript mirror. The auto-retry arm is absent from the **CASE body** (`position('p_next_attempt_at' in <case body>) = 0`); an earlier probe that searched the full `pg_get_functiondef` reported it still present and was **wrong**, because that string includes the parameter list — the corrected measurement is the one recorded here. **The duplicate-ticket guard was confirmed intact, which is the safety-critical property:** `customer_manual_pos_resend_eligibility` hashes **unchanged** (`98a197ab4687350794ed5bf44c720a5a`) and still returns `may_have_sent` for an in-flight order, so a resend cannot be issued for an order whose POST is in flight — Create Order has no idempotency key. `request_customer_pos_resend` also hashes unchanged (`2c1f9d731fa54ec2d20a39be47844ec2`); it branches on the eligibility predicate, never on this function. **Money path unchanged:** `place_order` `8bd7183832108abb25bcca6942dccd70` and `compute_order_snapshot` `f955b748b698a1704533f4aaffb835cb`, identical before and after. **Moyasar re-verified absent** immediately after: 0 `%moyasar%` functions, 0 history rows, `provider_name` still `tap`, still disabled. **No order was touched:** 60 orders, 0 in flight at apply time, newest `updated_at` `15:45:12 UTC` — hours before the apply. Live history **119 → 120**. Covered by `order_confirmation_state_machine_test.sql` (in-flight, marker-outlived and syncing-with-ref cases added) and by the parity tripwire `apps/mobile/src/features/orders/orderConfirmationSqlParity.test.ts`, which runs in the always-run vitest suite because `sql-suites.yml` gates its `suites` job on `supabase/(migrations|tests)` and so cannot catch a TypeScript-only drift. **Version NOT aligned** — live carries the apply-time stamp `20260828182228` (§9-D). Superseded as latest live version by row 76 on 2026-09-01. |
| 76 | 20260831120000 | watchdog_cash_order_coverage | `c7013f5ba491` | 20260901115457 | 20260831120000_watchdog_cash_order_coverage | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-01 11:54:57 UTC** on explicit owner approval ("apply 20260831120000" — the file named by the owner, in a message answering a report that named it and stated that applying it was a separate §5 action), via MCP `apply_migration`, **one call, target named explicitly**. That last point is not ceremony here: at apply time **two** repository files were outstanding, not one, and the other is the frozen Moyasar file — see the §6 note below and the correction to CLAUDE.md §8 that shipped with this row. Merged first as PR #300 squash `14da59f`, on the default branch at `44a27cf`; the file was hashed **from the merged default branch** immediately before sending (`5c607ea282a6418e631d6de6b54545fe58462f42b7f8b3cdda8fd8fdda10f4ea`, 553 lines / 29 639 bytes) and confirmed identical to the copy that CI and the local harness had tested. **Redefines exactly one function**, `public.order_integrity_watchdog`, adding two rules and changing nothing else: **R12 `UNPAID_ORDER_NOT_SYNCED`** (critical) and **R13 `UNPAID_ORDER_DEAD_LETTER`** (critical). A `diff` of this function body against row 72's shows **54 lines added and zero removed** *(corrected 2026-11-26: measured on the two function bodies, 438 and 503 lines, the diff is 66 lines added and 1 removed; the removed line is a comment, "this v1 stays at the approved 11-rule scope", which the new file edits to say the scope is now 13, so no executable line was removed)*, so every pre-existing rule is byte-identical in executable code and no existing incident can change fingerprint, shape or severity. **Why:** R1 and R7 — the two rules that answer *"the order exists and the kitchen never got it"* — both require `payment_status = 'paid'`, and R1 additionally a non-null `paid_at`. Live, only **2 of 65** orders have ever been `paid`, and both are comped zero-total orders that synced normally. So those critical rules had essentially no population to match, and an unpaid order stuck in `syncing`, `blocked` or `dead_letter` raised nothing at any severity. That is not theoretical: SM-2026-000057 died silently, and SM-2026-000027/-000028/-000029 sat `blocked` for roughly 18 days until a human cancelled them by hand. **The scope is deliberately narrower than "cash is uncovered", and this is the design rather than an oversight:** R10 `OVERDUE_SYNC_RETRY` carries **no** payment filter, so unpaid orders in `pending`/`failed` were already covered by it at warning severity. R12 therefore takes only `('syncing','blocked')` — the states R10 excludes and R1 cannot reach — so nothing double-reports under two rule codes. Whether a stuck `pending` order deserves critical rather than warning is a severity **policy** question and was left to the owner rather than changed quietly. **The `=` is earned rather than assumed:** §4's skeleton transform gives `c7013f5ba491` over the merged repository file, `c7013f5ba491` over the exact statement text sent to `apply_migration`, and `c7013f5ba491` over the live row's joined statements (1 statement, 29 607 stored chars) — three-way identical, so content equivalence was measured on both sides rather than inferred from a successful apply. **Measured BEFORE applying, against Production read-only, and re-measured on the morning of the apply rather than reused from the day the file was written:** R12 with the `delivery_schema_unconfirmed` exclusion → **0** rows; R12 **without** it → **4** rows, exactly the four deliberately parked `not_retryable` delivery orders (SM-2026-000032, -000049, -000057, -000058); R13 → **0** rows. So the apply was predicted to raise **no incident**, and the exclusion is load-bearing rather than decorative — without it the first tick would have opened four critical incidents for food nobody is waiting for. **Verified after applying, from `pg_get_functiondef` rather than from the file:** overload count still **1** (no accidental second signature); **13** distinct rule guards in the live body once `--` comments are stripped, including both new codes. The raw grep reports 14 — the extra is the literal `'CODE'` inside the migration's own explanatory header comment, not a rule; comment-stripping is what distinguishes them, and the same stripping is what the parity test uses. **Money path unchanged:** `place_order` `8bd7183832108abb25bcca6942dccd70` and `compute_order_snapshot` `f955b748b698a1704533f4aaffb835cb`, identical before and after. **Moyasar re-verified absent** immediately after: 0 `%moyasar%` functions, 0 history rows, `provider_name` still `tap`. **No order was touched** — 0 orders in flight and 0 open incidents at apply time. Live history **120 → 121**. **Proven running, not merely defined**, which is the check a successful apply does not give you: cron run **29713** at 11:56:00 UTC — the first tick after the apply — `success`, **13** rules evaluated (up from 11 on run 29712 at 11:54:00), 0 incidents detected, 0 opened, 39 ms, no error code. Covered by `order_integrity_watchdog_test.sql` and by the parity tripwire `src/components/admin/view/integrity/integrityRuleParity.test.ts`, which asserts **set equality** between the admin filter's `RULE_CODES` and the rules in the latest migration defining the function — added because review, not a test, caught the dropdown falling behind. **One inaccuracy is carried in the applied file's header comment and is recorded here rather than edited away:** it says *"63 of 65 orders are `payment_method='cash'`"*, attributing the count to the wrong column. Live: `payment_status='pending'` is **63**; `payment_method='cash'` is **61**; and both `paid` orders are themselves cash-method comped orders, so cash does **not** imply pending. The file was left byte-identical because it is applied and its skeleton fingerprint is the evidence above; `docs/ORDER_INTEGRITY_WATCHDOG.md` carries the correction. **The rules are unaffected** — they key on `payment_status is distinct from 'paid'` and never on `payment_method`, which is the right predicate for exactly the reason the wrong column obscured. **Version NOT aligned** — live carries the apply-time stamp `20260901115457` (§9-D). Superseded as latest live version by row 77 the same day. |
| 77 | 20260831130000 | otp_login_rate_limit | `5e2d98510696` | 20260901124615 | 20260831130000_otp_login_rate_limit | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-01 12:46:15 UTC** on explicit owner approval ("apply 20260831130000" — the target named by version, leaving nothing to infer), via MCP `apply_migration`, **one call, target named explicitly**. Merged in PR #301 as `44a27cf`; the file was hashed from the **default branch** before sending (`e0d313c89cae67f0110646117cabc91486941c3761c458d2d7c64d871b0fe15a`, 231 lines / 11 363 bytes) and confirmed identical to the copy CI and the local harness had tested. **What it creates:** `public.otp_send_reservations` (5 columns, RLS enabled, **no policy by design**, `otp_send_reservations_phone_idx`), plus `otp_reserve_send(text,text,int,int,int)` and `otp_release_send(uuid)`. **What it redefines:** `otp_begin_send`, whose limits now come from the shared reservation table instead of `otp_challenges`. **Why:** `auth-send-sms-whatsapp` — the Supabase Auth Send SMS Hook, the path every real customer login takes — called `deliverOtpTemplate` directly, the raw sender, with no cooldown, hourly or daily cap in our code. Every attempt is a billable Meta authentication-template message. The protected sender could not simply be reused, because it also writes an `otp_challenges` row and on the login path Supabase Auth is the sole OTP authority, so reusing it would mint a second code the customer never receives. **Why a reservation and not a check, which is the whole design:** an earlier revision counted `whatsapp_message_logs`, written AFTER the Meta POST returns, so a simultaneous burst all read the same pre-send history, all saw room, and all sent — the limit bounded nothing. Review raised this as a P1 and was right. The budget is now consumed BEFORE the send under `pg_advisory_xact_lock(hashtext(phone))`, which serialises callers for the same number only. **Both reserving functions were probed live after the apply and carry that lock**; `otp_release_send` deliberately does not, being id-scoped and idempotent. **The `=` is earned rather than assumed:** §4's skeleton transform gives `5e2d98510696` over the merged repository file and `5e2d98510696` over the live row's joined statements (1 statement, 11 336 stored chars). **Pure replacement, not an overload:** `otp_begin_send` keeps a byte-identical 13-argument signature, verified against `20260710140000_whatsapp_otp.sql` before the apply and confirmed after — overload count **1**, body md5 `68475c1de0c9097a03fa921d4f7c3f1c` → `7d7625fe4894d37b73b8c719049c145f`. `otp_reserve_send` and `otp_release_send` are 1 overload each. **Exposure verified, which matters because the table holds customer phone numbers and any read of it reveals who was recently sent a code:** `anon` and `authenticated` have **no** select or insert on the table and **no** execute on any of the three functions; `service_role` has execute on all three; RLS is on with **0** policies (deny-by-default, as the migration intends); `otp_reserve_send` is SECURITY DEFINER with `search_path=public` pinned. Supabase security advisors afterwards: **0 ERROR**, and the only finding naming any new object is the expected *"RLS enabled, but no policies exist"*. **Money path untouched and verified rather than assumed:** `place_order` `8bd7183832108abb25bcca6942dccd70` and `compute_order_snapshot` `f955b748b698a1704533f4aaffb835cb`, identical before and after. **Moyasar re-verified absent**: 0 `%moyasar%` functions, 0 history rows. Live history **121 → 122**. **Applied into a quiet system:** 0 rows in `otp_challenges` in the preceding 2 days, so the one-time reset of per-phone limits at apply time throttled or freed nobody, and the reservation table starts empty (**0 rows** after apply). **FULLY LIVE AS OF 2026-09-02.** The login half needed one deploy and got it: `auth-send-sms-whatsapp` shipped as **version 2** on 2026-09-02 on explicit owner approval, `verify_jwt` preserved at `false`. Every real customer login now reserves against the shared budget before the Meta send (60 s cooldown, 5/hour, 10/day). Verified without sending an OTP: the function boots (`GET` → hook-shaped 405), the signature gate holds (unsigned `POST` → 401, at step 2 before any reservation), and the smoke test consumed nothing — `otp_send_reservations` still 0 rows. For a day between apply and deploy the login path stayed unprotected, which is the row's own caution: an applied migration is not a delivered feature. **The VERIFICATION half went live with the apply, and needs no deploy at all.** `otp_begin_send` was replaced body-only under a byte-identical signature, so the already-deployed `whatsapp-send-otp` binding resolves to the new body: from 12:46:15 UTC its limits come from `otp_send_reservations` under the per-phone lock, and a verification send consumes budget the login path will see. Verified three ways — PR #301's diff touches no file in that function's bundle (`_shared/whatsappSend.ts` and `whatsapp-send-otp/` are absent from it); the **deployed bundle read live (v2)** carries the unchanged 13-argument `admin.rpc('otp_begin_send', …)` call; and the overload count stayed **1**, so the signature did not fork. Return shape and reason strings are unchanged, so the handler's branching is unaffected. **CORRECTION, recorded rather than edited away:** the applied file's own header says the apply *"implies TWO function deploys"*, and PR #301 put the same sentence into `docs/WHATSAPP_LOGIN.md`. It implies **one**. A function body changing server-side does not require redeploying its caller; redeploying `whatsapp-send-otp` would have been a production write that changed nothing. Review caught this on PR #303. The migration file is left byte-identical because its skeleton fingerprint is the evidence above; `docs/WHATSAPP_LOGIN.md` carries the correction. Covered by `supabase/tests/otp_login_rate_limit_test.sql` (9 properties, including the shared budget in **both** directions and a genuine second session over dblink for the concurrency case — removing the advisory lock makes it fail with `NOT_SERIALISED`). Behaviour was proven on the disposable local cluster, **not** against Production: exercising it live would mean writing reservation rows, which the apply approval does not cover (§10). **Version NOT aligned** — live carries the apply-time stamp `20260901124615` (§9-D). **Was the latest live version until 2026-09-02**, when row 78 superseded it |
| 78 | 20260902120000 | orders_index_cleanup | `fd3072ed0cec` | 20260902123737 | 20260902120000_orders_index_cleanup | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-02 12:37:37 UTC** on explicit owner approval ("apply 20260902120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Merged in PR #313 as `fc3d76a`; the file was hashed from the **default branch** before sending (sha256 `34211d128b21d80294fa03077a7779e2ca1db0ddb65d35e32bf9613965c299ee`, 90 lines / 4 999 bytes) and confirmed identical to the copy CI replayed. **What it does:** two `drop index if exists` statements and nothing else — 88 of the 90 lines are the header. `orders_lazywait_deadline_queue_idx` was a byte-identical DUPLICATE of `orders_lazywait_queue_idx` (same column, same predicate, different name, so `create index if not exists` could not dedupe them); `orders_sync_queue_idx` was DEAD, its `where sync_status` predicate being the only such filter anywhere in the repository. **Verified after the apply:** both gone, the survivor present and `indisvalid`, and `orders` index count **18 → 16** — exactly two, nothing else. **The decisive check is a plan, not a count:** the live queue predicate (`lazywait_sync_state in ('pending','failed') and sync_next_attempt_at <= now()`) still plans as `Index Scan using orders_lazywait_queue_idx`, so every query the dropped duplicate used to split traffic with is still served, with the same plan. **Money path untouched and measured rather than assumed:** `place_order` `8bd7183832108abb25bcca6942dccd70` and `compute_order_snapshot` `f955b748b698a1704533f4aaffb835cb` (`md5(pg_get_functiondef)`), identical before and after, and identical to the figures recorded on 2026-08-27. **Moyasar re-verified absent:** 0 `%moyasar%` functions, 0 history rows. Supabase security advisors afterwards: **0 ERROR**, and no finding names either dropped index. No row was read or written; `orders` still holds 66 rows. **Version NOT aligned** — live carries the apply-time stamp `20260902123737` (§9-D). Live history **122 → 123**. **Current latest live version** |
| 79 | 20260903120000 | operations_alert_email_dispatch | `f6fc27eb01a4` | 20260907064638 | operations_alert_email_dispatch | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-07 06:46:38 UTC** on explicit owner approval ("apply 20260903120000" — the target named by version, leaving nothing to infer), via MCP `apply_migration`, **one call, target named explicitly**. At apply time **three** repository files were outstanding, and one of them is the frozen Moyasar file, which sorts ahead of both — so a bulk apply would have taken the payment file first. Naming the version is what made the count irrelevant. Merged first in PR #328 as squash `5d39c64`; the file was hashed **from the merged default branch** immediately before sending (sha256 `87030c05fcc6be474e417fb2ab8f26b7700dd3526c66fd077e5a6e404dee4a45`, 805 lines / 37 166 bytes) and confirmed byte-identical to the copy CI and the local harness had tested. **What it does:** operations alerts v2, the email dispatch path for X3. Adds `dispatch_language` and `dispatch_min_severity` to the settings singleton; adds `claim_token`, `claimed_at` and `last_error_safe` to the outbox; widens the status vocabulary with `processing`; replaces the `operations_alert_outbox_v1_dormancy` CHECK with `operations_alert_outbox_v2_dispatch`; redefines three functions (the two producers and the settings RPC) and creates four (`operations_alerts_dispatch_recipients`, `claim_operations_alert_emails`, `finalize_operations_alert_email`, `release_operations_alert_email`); adds one partial index on the claim path. **Why:** the alert engine has run since 2026-07-23 and had never reached a human. All 136 outbox rows are `('in_app','recorded')` and stop in the database; the one critical incident on record (2026-08-10, stranded orders + platform health) was seen by nobody until somebody opened the console. **It widens ONE channel.** `whatsapp` and `push` keep the v1 prohibition under the v2 CHECK, which was read back from `pg_constraint` after the apply rather than assumed. **The `=` is earned rather than assumed, and the transform is written down here because §4 names it without defining it:** *(corrected 2026-11-26: §4 does define `repo skel`, as a different transform — the md5 skeleton — and the cell above now holds that value; the transform written here is a sha256 over comment-stripped, whitespace-collapsed text)* strip `--` comments, collapse all whitespace runs to a single space, trim, sha256, first 12 hex. That gives `d3ea9fce042f` over the merged repository file and `d3ea9fce042f` over the live row's joined statements (1 statement, 37 156 stored chars) — identical, so content equivalence was measured on both sides rather than inferred from a successful apply. **The riskiest statement was proven safe against real data BEFORE sending, not after:** the v2 CHECK constrains `in_app` rows to `status in ('recorded','cancelled') and blocked_reason is null`, and adding a CHECK to a populated table fails if any row violates it. All **136** live rows were counted through both new predicates read-only first — **0** would violate `operations_alert_outbox_v2_dispatch` and **0** the widened status check. They are uniformly `in_app`/`recorded`/null-reason. **The second abort risk was also cleared first:** `create or replace function` fails if a replaced function's signature or return type changed, so all three were compared against live `pg_get_function_identity_arguments` and `pg_get_function_result` before the apply — `operations_alerts_outbox_for_event(uuid,text,text,text,text) returns integer` (not SECURITY DEFINER), `operations_digest_generate(timestamptz) returns jsonb` and `operations_alert_settings_update(jsonb) returns jsonb` (both SECURITY DEFINER) — all three matching the file exactly. Confirmed after: **7** function names, **7** overloads, so nothing forked into a second signature. **Independently audited before the write.** Nineteen agents across six dimensions (money path, preconditions vs. measured live state, inertness, atomicity, self-verification, privilege/RLS) raised **13** findings; every one was refuted under adversarial verification, leaving **zero** standing. The money-path dimension returned nothing at all. The two that reproduced but did not matter are recorded rather than dropped: two `comment on function` descriptions from `20260723090000` survive `create or replace` and now understate what the settings RPC permits (nothing reads `pg_description` — grep returns no consumer outside migrations), and the file's own header calls it a "KNOWN LIMITATION" that `operations_alert_settings_safe()` will not return the two new columns, which is wrong: that function is `select to_jsonb(p) - 'updated_by'`, a whole-row projection, so they surface immediately. Neither changes behaviour; both are follow-up housekeeping. **Inertness verified after the apply, not merely claimed:** `external_dispatch_enabled` still **false**; outbox still **136** rows with **0** on the `email` channel; both producers carry the `coalesce(..., false)` flag gate in their live bodies; the v1 refusal string is **absent** from the live settings RPC and the persistence step now writes the variable rather than a hard-coded false; and the claim predicate admits `'failed'` (the bounded-retry fix review caught on #328). Settings defaults landed as `en` / `critical`. **Exposure verified, which matters because the recipients function returns administrator email addresses:** `anon` and `authenticated` have **no** execute on any of the four new functions; `service_role` has execute on all four. Supabase security advisors afterwards: **0 ERROR**, and **no finding names any of the four**. **Money path untouched and measured rather than assumed:** `place_order` `8bd7183832108abb25bcca6942dccd70` and `compute_order_snapshot` `f955b748b698a1704533f4aaffb835cb` (`md5(pg_get_functiondef)`), identical before and after and identical to the figures carried since 2026-08-27. **Moyasar re-verified absent immediately after:** 0 `%moyasar%` functions, 0 history rows, `provider_name` still `tap`, still disabled. No order was read or written; `orders` still holds 71 rows. Live history **123 → 124**. Covered by `supabase/tests/operations_alert_email_dispatch_test.sql`, whose sections were run against a real PostgreSQL 16 + PostGIS from a cold template (120 migrations, 62 suites, 60 passed, 2 pre-existing quarantined, 0 new failures). **Applied is not delivered, which is row 77's lesson and applies here too:** this was **step 1 of four** at the time of the apply. Nothing reaches a mailbox until `operations-alert-dispatch` is deployed, `20260903130000` is applied with its two Vault secrets, and the flag is enabled. **UPDATE, same day: step 2 is done** — `operations-alert-dispatch` deployed as version 1 at 07:18:43 UTC on its own separate approval, `verify_jwt = false`, five bundle files read back and matching the merged branch. It is inert and that was probed, not assumed: `GET` 405, unauthenticated `POST` 401, and a scheduler-header `POST` **fails closed at 500** because the signature RPC ships in the still-unapplied `20260903130000` — which is precisely why the deploy goes first, since applying the scheduler first would point a five-minute cron job at a function that does not exist. **Two §5 actions remain.** Until then `docs/INCIDENT_RESPONSE.md` §1b's named watcher remains the actual answer to X3. **One consequence for the CI harness, already documented in the applied file's own header:** replaying `20260723120000_activate_operations_alerts_digest_cron` against a database where this has applied raises `activation blocked: outbox dormancy constraint ... is missing`, because that migration checks the v1 constraint by name. The harness's idempotency pass is report-only and five migrations already fail it for their own reasons, so this is a tolerated property of the chain rather than a new defect. Production is unaffected — those are anonymous `do $$ ... end $$;` blocks that ran once and are not stored. **Version NOT aligned** — live carries the apply-time stamp `20260907064638` (§9-D). **Current latest live version** |
| 80 | 20260903130000 | operations_alert_dispatch_scheduler | `f6bdec587ec8` | 20260907082317 | operations_alert_dispatch_scheduler | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-07 08:23:17 UTC** on explicit owner approval, via MCP `apply_migration`, **one call, target named explicitly**. Merged in PR #329 as squash `640d8d3`; the file was hashed **from the merged default branch** immediately before sending (sha256 `c5dbc10e78fe005cf218766d34ad8d4606977f2b32fd4e465315705ff223623a`, 267 lines / 12 367 bytes) and confirmed identical to the copy CI and the local harness had tested. **What it adds:** the invocation path X3 lacked. `verify_operations_alert_dispatch_signature(text,text,text)`, `invoke_operations_alert_dispatch()`, and a `pg_cron` job `operations-alert-dispatch` on `*/5 * * * *` — the evaluator's own cadence, so an alert cannot sit undelivered longer than it took to notice. **Why it is a separate file from row 79:** the dispatcher shipped with **no caller at all**, which review caught on #328. Enabling the flag filled the outbox and left it full while the documentation claimed enabling was the only step that sent mail. **The `=` is earned rather than assumed**, by the transform row 79 wrote down (strip `--` comments, collapse whitespace, trim, sha256, first 12 hex): `3109efb9c96a` over the merged repository file and `3109efb9c96a` over the live row's joined statements (1 statement, 12 364 stored chars). *(Added 2026-11-26: `3109efb9c96a` is that comment-stripped sha256, reproduced again today from the merged file; it is not the value in this row's fingerprint cell, which holds the skeleton `f6bdec587ec8` under the column's own definition, per the recompute note under §4.)* **THE TWO VAULT SECRETS WERE CREATED FIRST, AND THE TRIGGER SECRET WAS NEVER EXPOSED TO ANYBODY.** This is the part worth copying next time. `operations_alert_dispatch_project_url` holds the project base URL, which is not secret — it is in every client. `operations_alert_dispatch_secret` was generated **inside Postgres** and passed straight into `vault.create_secret` in the same statement: `encode(extensions.gen_random_bytes(32), 'hex')`. The value was never selected, never returned, and never crossed the wire, so it does not exist in the owner's terminal, in an agent transcript, or in this public repository — only the row UUID came back. It was verified by **length** (64 hex characters) rather than by reading it. That is the whole point of the HMAC design #329 forced: Postgres signs with it and Postgres verifies it, so no human or process outside the database ever needs the value. **Preconditions were checked against live state before sending, not after:** 0 existing `operations-alert-dispatch` cron jobs, 0 `verify_operations_alert_dispatch_signature`, 0 `invoke_operations_alert_dispatch` (all three fresh creates rather than replacements); `pg_net` and `pg_cron` both present; flag false and 0 `email` outbox rows, so all four of the file's own self-verification assertions were predicted to pass. The file has **zero** money-path or payment contact — grep for `place_order|compute_order_snapshot|payment|refund|moyasar|charge` across all 267 lines returns nothing. **Verified after applying:** exactly **one** cron job, schedule `*/5 * * * *`, `active`, command exactly `select public.invoke_operations_alert_dispatch();` — and the command matched against `http|bearer|secret|key|://` returns **false**, so no URL or credential sits in the schedule, which is the entire reason the driver reads Vault instead of the job carrying its own configuration. `verify_operations_alert_dispatch_secret` — the plaintext oracle the file drops — confirmed **absent**. **Inertness proven BEHAVIOURALLY, and then proven again by the scheduler itself:** `select public.invoke_operations_alert_dispatch();` returns **null**, the early-return branch taken before any Vault read or `net.http_post`. A successful apply would not have shown that; calling the function does. Better still, **the first real cron tick was observed** — run **218621** at **08:25:00 UTC**, `succeeded`, **11 ms**. Eleven milliseconds is by itself decisive: an HTTP round trip cannot happen in that time. It was confirmed anyway rather than argued: `net._http_response` holds exactly **two** rows in that window and neither is ours — one is `lazywait-sync` (`{"status":"ok","claimed":0,"synced":0,…}`) and the other `account-delete-process` (`{"ok":true,"processed":0,…}`), both of which run on their own schedules. So the job is scheduled, running, and making no outbound request at all. **Money path untouched and measured:** `place_order` `8bd7183832108abb25bcca6942dccd70` and `compute_order_snapshot` `f955b748b698a1704533f4aaffb835cb`, identical before and after. **Moyasar re-verified absent:** 0 `%moyasar%` functions, 0 history rows. Outbox unchanged at 136 rows with 0 on `email`; the flag is still false. Live history **124 → 125**. **This leaves EXACTLY ONE unapplied repository file, and it is Moyasar.** The "never apply the two together" rule that guarded several pairings has run out of second files, which makes a bulk apply MORE dangerous rather than less: it would now apply the frozen payment file and nothing else. **X3 is one step from closed** — only `external_dispatch_enabled` remains, and that is the step that actually starts mail. **Version NOT aligned** — live carries the apply-time stamp `20260907082317` (§9-D). *(A dangling "Current latest live version" fragment that ended this row was removed 2026-11-26.)* |
| 81 | 20260911120000 | otp_retention_sweep | n/a | 20260908123116 | otp_retention_sweep | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-08 12:31:16 UTC** on explicit owner approval ("apply 20260911120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. **The merge was verified BEFORE the apply, because the instruction arrived while PR #341 was still open and CI still running.** That is §15's worked example repeating itself: nothing was sent until #341 merged as squash `81f4a72`, and the file was then hashed **from the merged default branch** (sha256 `fad9b47c0f7eec94a8f644b1c5d4b76ee09027a0576624fdb0bb3ec5f47a66cd`, 138 lines / 6 561 bytes) and confirmed byte-identical to the reviewed branch copy. **Why it exists:** the live Privacy Policy said "Verification codes: a short period, then deleted" and nothing performed it. `otp_challenges` retained every row it had written — oldest **2026-07-10** — carrying `phone_e164` and `ip_hash`; the only deleter was `anonymize_account_data`, on account deletion. Found by reading the whole live document against the code (`docs/LEGAL_DOCUMENTS_AUDIT.md`). **The wording was deliberately not softened to match the code**, because lowering a retention promise to fit the implementation is the wrong direction. **What it adds:** `purge_expired_otp_records()` and a `pg_cron` job `otp-retention-sweep` on `40 0 * * *` (03:40 Riyadh, after the loyalty expiry job at 00:20). **The two bounds are the safety-critical part**, since an over-eager sweep breaks login two ways: challenges go 24 h past their own expiry (every reader selects by id or `expires_at > now()`, so an expired row can never become a successful verification), and reservations at two days — **identical to the rule `otp_reserve_send` already applies per phone**, which is what makes it impossible to change the rate limiter's behaviour. Both are asserted by the file's own closing `DO` block and were mutation-tested locally, each mutant dying on the count assertion for its own table. It also closes a quieter gap: the existing reservation purge only ever ran **for the phone currently asking**, so a number that requested a code once and never returned kept its row forever. **Preconditions checked live before sending:** 0 existing `otp-retention-sweep` jobs and 0 `purge_expired_otp_records` functions, so both were fresh creates rather than replacements. **Verified after applying:** exactly one cron job, `otp-retention-sweep | 40 0 * * * | select public.purge_expired_otp_records();`; ACL `postgres=X | service_role=X`, so **`anon` and `authenticated` cannot call it**; `otp_challenges` still **3** rows, because applying schedules the sweep and does not run it. **Money path untouched and measured rather than assumed:** `place_order` `8bd7183832108abb25bcca6942dccd70` and `compute_order_snapshot` `f955b748b698a1704533f4aaffb835cb` (`md5(pg_get_functiondef)`), identical before and after and identical to the pair carried since 2026-08-27. **A hashing trap worth recording:** the first pre-apply read used `md5(prosrc)` and produced `b3d00f38…` / `e98d309a…`, which look like a money-path change and are not — this ledger records `md5(pg_get_functiondef(oid))`. Same functions, different basis. Check the basis before reporting an anomaly. **Moyasar re-verified absent immediately after:** 0 `%moyasar%` functions, 0 history rows. Live history **125 → 126**. Covered by `supabase/tests/otp_retention_sweep_test.sql` (7 cases, weighted toward what the sweep must NOT delete), run cold at 125 migrations / 67 suites / 65 passed / 0 new failures. **No deploy implied** — nothing outside the database calls it. **Five repository files remain unapplied:** Moyasar (frozen) and the four loyalty files. **Version NOT aligned** — live carries the apply-time stamp `20260908123116` (§9-D). *(A dangling "Current latest live version" fragment that ended this row was removed 2026-11-26.)* |
| 82 | 20260907120000 | loyalty_pickup_only | n/a | 20260909055016 | loyalty_pickup_only | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-09 05:50:16 UTC** on explicit owner approval ("apply 20260907120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Loyalty v2 step 1: while `app_settings.loyalty_pickup_only` is on, a delivery order neither earns nor may redeem. **§9-B.7 was exercised for the first time** — the merged file was re-hashed from the default branch at `07a444c` (sha256 `cbede76c6efae91d3d5981d984b7d0f1189abbc57359dcba4b960a685e28b9ac`, 833 lines / 39 052 bytes) and matched the recorded value; `scripts/check-recorded-hashes.mjs` agreed the whole record set was current. **THE MONEY-PATH HASHES CHANGED, AND THAT IS THE INTENDED EFFECT, NOT AN ANOMALY.** The pair carried unchanged in every row since 2026-08-27 is retired here: `place_order` `8bd7183832108abb25bcca6942dccd70` → **`fab9f299507e68d0f368cc6acc35c198`**, `compute_order_snapshot` `f955b748b698a1704533f4aaffb835cb` → **`a134547c938734538bbb4420fd63378f`** (`md5(pg_get_functiondef)`). Steps 2 and 4 will each move them again. **Body fidelity was PROVEN rather than assumed, and here that mattered more than usual**: the MCP tool takes the SQL inline, so the file could not be streamed and a transcription error would have been silent. Both bodies were extracted from the repository file by `$$` span and hashed against live `prosrc`: `place_order` `8351e2641b1cb45ab5dcbc52d8c8194f` (20 625 chars) and `compute_order_snapshot` `3d042e691ad933b121552dde146ce06d` (11 811 chars), **byte-identical on both sides**. **Preconditions checked live before sending:** the column absent, the gate absent from both functions, exactly one overload of each. The file's own closing `DO` block then asserted the column exists, defaults **true**, that `v_loyalty_channel_ok` appears exactly **4 times in each** body — the mirror-parity guard, so it cannot land in only one — and that neither function forked into a second overload. **Grants survived the redefinition, verified not assumed:** `place_order` and `compute_order_snapshot` are both still `postgres=X | service_role=X` — **`compute_order_snapshot` is NOT exposed to `authenticated`**, which is what keeps another customer's name, phone and address snapshot unreadable — and `place_customer_order` keeps its `authenticated` grant. Security advisors after the apply carry **no new finding**, and neither money-path function appears in the authenticated-executable list. **Behaviour verified live on the PICKUP half only, deliberately.** A 74.00 pickup cart previews 74 points earned; requesting 500 redeems 500 for a 50.00 discount, total 24.00, earning 24 on the reduced total. The DELIVERY half was proven on the local harness instead — `loyalty_pickup_only_test.sql` case 3 **places a real delivery order** and asserts 0 earned, 0 redeemed, 0 discount, no `loyalty_awarded_at` stamp, the balance unmoved and no ledger row — because doing that in Production would mean a real kitchen ticket. Cold run: 126 migrations, 68 suites, 66 passed, 2 quarantined, 0 new failures. **A TEST TRAP WORTH MORE THAN THE RESULT.** The first live both-channel check returned 0 points on *both* channels and looked like proof the gate worked. It was worthless: the customer picked was **comped**, and a comp zeroes `v_total` before the earning line, so `floor(0 × rate)` is 0 whatever the gate does. A passing assertion that would pass with the feature removed is not evidence. Re-run against a non-comped customer. **Nothing existing moved, measured after:** 71 orders with **0** touched in the hour, 111 loyalty ledger rows with **0** new, 5 409 points across 5 customers identical to the pre-apply read, and `loyalty_enabled`, `points_per_riyal`, `discount_per_point` and `min_points_to_redeem` all unchanged. **Moyasar re-verified absent immediately after:** 0 `%moyasar%` functions, 0 history rows. Live history **126 → 127**. **No deploy implied** — the clients read the setting through `app_settings`, which they already select in full. **Version NOT aligned** — live carries the apply-time stamp `20260909055016` (§9-D, separate approval). **A LIVE CUSTOMER DOCUMENT IS NOW BEHIND THE CODE, and it is an owner action rather than an oversight to fix quietly.** `legal_documents.offers_loyalty_terms` v2.1 mentions neither pickup nor delivery. Earning survives on a hedge — it promises points on "eligible orders" and never defines eligible — but **redemption does not**: "You choose whether to use your points on an order" carries no channel caveat and is now misleading on delivery. See `docs/OWNER_ACTIONS.md` §32. **Five repository files remain unapplied:** Moyasar (frozen), the three later loyalty files (`20260908120000`, `20260909120000`, `20260910120000`) and `20260912120000_export_my_data` |
| 83 | 20260908120000 | loyalty_item_exclusion | n/a | 20260909062000 | loyalty_item_exclusion | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-09 06:20:00 UTC** on explicit owner approval ("apply 20260908120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Loyalty v2 step 2: per-item exclusion (`products.earns_loyalty_points`), earning moved from the payable total to an eligible line base with pro-rata discount sharing, plus `preview_loyalty_points`. Merged file re-hashed from `7243db1` (sha256 `5e7fd42da4226d3b65e3db6c75c1675b704e65ded315d20905ce8f096af01ac2`, 1 038 lines / 49 965 bytes) — matched. **THE ORDER PRECONDITION WAS CHECKED BEFORE SENDING, not merely enforced by the file.** Step 1's `v_loyalty_channel_ok` was confirmed present in both live bodies first; the migration's own check (c) then asserts it survived at exactly 4 occurrences each, which is a regression guard on the previous step given this file rewrites the same two bodies. **The money-path hashes moved a SECOND time**, as step 1's row said they would: `place_order` `fab9f299507e68d0f368cc6acc35c198` → **`ed2ced01871eb08403130b4eaba1bc16`**, `compute_order_snapshot` `a134547c938734538bbb4420fd63378f` → **`6c667b4b83016c54461ee9a3cb051988`**. Step 4 moves them once more. **Fidelity proven on THREE bodies this time**, by the method step 1 established for an inline apply: each extracted from the repository file by `$$` span and hashed against live `prosrc` — `place_order` `5ea2f60ec87472f532f54a3e43f77d73` (22 727 chars), `compute_order_snapshot` `adfbf151b178d24ed2e05e1cc90a06bb` (13 913), `preview_loyalty_points` `bc9f91350c2604b2b809f3b45f20bd99` (852) — **all byte-identical**. **Applying excluded NOTHING**, which is the design: the column defaults `true` and **0 of 61** products carry `false`. No existing order changed — 71 orders with **0** touched, 111 ledger rows with **0** new, 5 409 points across 5 customers unchanged, and `loyalty_enabled` / `loyalty_pickup_only` both still on. **THIS ROW ADDS A NEW CUSTOMER-REACHABLE SECURITY SURFACE, and that is what most deserved checking.** `preview_loyalty_points` is `SECURITY DEFINER` and granted to `authenticated` — the same shape as the campaign-enumeration oracle review caught in step 4's file. It is safe for three reasons, each verified rather than assumed: it takes the customer from `auth.uid()` and has **no id parameter to forge**; it returns a **four-field allowlist built key-by-key**, so a future snapshot field must be opted IN rather than leaked; and the function it wraps stayed shut. Measured after the apply: `preview_loyalty_points` anon **NO** / authenticated **YES**; `compute_order_snapshot` anon **NO** / authenticated **NO**; `place_order` authenticated **NO**. The count of `SECURITY DEFINER` functions reachable by `authenticated` went **71 → 72**, exactly the one intended, and the anon-reachable set is unchanged at exactly one (`whatsapp_login_enabled`, pre-existing). The file's own check (f) refuses to pass if the wrapper were ever made to work by opening `compute_order_snapshot` instead. **The auth guard was proven live**: called over the service-role connection, where `auth.uid()` is null, it raises `28000` as intended. **No earning regression, and the equivalence was checked rather than eyeballed.** The same pickup cart returns the same figures as before the apply — 74.00 earning 74, and redeeming 500 giving a 50.00 discount, 24.00 payable, 24 earned. Identical numbers by a different route: the old rule was `floor(24.00 × 1)`; the new one is `74.00 − round(50.00 × 74/74) = 24.00`, clamped to `v_total`, then floored. Agreement here is what "nothing is excluded yet" should look like. **The exclusion behaviour itself was proven on the LOCAL harness**, because switching a product off is a live write nobody approved: `loyalty_item_exclusion_test.sql`, 8 cases — the excluded line is charged for and earns nothing, excluded items remain **spendable-on**, the coupon is split pro-rata rather than dumped on one side, a free order earns nothing *and no longer does so by accident*, preview matches the order and carries no personal data, the courier fee earns nothing, and a catalog re-import leaves the exclusion alone. Cold run: 126 migrations, 68 suites, 66 passed, 2 quarantined, 0 new failures. **APPLIED IS NOT DELIVERED, and this row is the clean example.** The client half is already merged and wired — `services/api.ts` calls the RPC, `CheckoutScreen` fetches it, `TotalsCard` renders "You'll earn N points" — but it reaches customers only in the next **EAS build (X2)**. Until then the RPC is live and nothing in a customer's hands calls it. Contrast row 82, where the apply *was* the whole change. **Moyasar re-verified absent:** 0 `%moyasar%` functions, 0 history rows. Live history **127 → 128**. **Version NOT aligned** — live carries `20260909062000` (§9-D, separate approval). **Four repository files remain unapplied:** Moyasar (frozen), `20260909120000_loyalty_expiry`, `20260910120000_loyalty_multipliers` and `20260912120000_export_my_data` |
| 84 | 20260909120000 | loyalty_expiry | n/a | 20260909065334 | loyalty_expiry | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-09 06:53:34 UTC** on explicit owner approval ("apply 20260909120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Loyalty v2 step 3: points expiry on a fixed calendar reset. sha256 `7606d27a05e77ac887c47dc833bf0fd03a373664ac300cd989fe59f49c1fbedd`, 384 lines / 18 546 bytes — **recorded here for the first time**, because CLAUDE.md carried no fingerprint for this file, so §9-B.7 had nothing to compare against and the hash is now the record rather than a check of one. **THE FIRST MIGRATION IN THIS SERIES THAT CAN DESTROY CUSTOMER VALUE**, and the only one whose safety rests on what it does *not* do. Steps 1 and 2 changed how points are EARNED; `run_loyalty_expiry()` takes points a customer already holds and sets them to zero. **Applying it expired nothing, measured rather than asserted:** 5 409 points across 5 customers unchanged, 111 ledger rows, and **0** rows of type `expire`. `loyalty_expiry_enabled` is **false** and `loyalty_expiry_next_run_on` is **null** — which the file's own check (c) asserts against the LIVE row, on the stated grounds that "defaults false in a DDL statement is not the same as false on the live row". **ROW 79'S CONSTRAINT LESSON WAS APPLIED, and this is the second worked example.** The migration drops and re-adds `loyalty_transactions_type_check` to admit `expire`, and a CHECK re-added to a populated table fails on any violating row. All **111** existing rows were counted through the new predicate read-only *before* sending: **0 violations**, distinct types `adjustment, earn, redeem`, all admitted by the widened list. A successful apply would not have distinguished "the data fits" from "we were lucky". **THE MONEY-PATH HASHES ARE UNCHANGED, and that is the point of this row.** `place_order` `ed2ced01871eb08403130b4eaba1bc16` and `compute_order_snapshot` `6c667b4b83016c54461ee9a3cb051988` are identical before and after — this is the one loyalty step that redefines neither, so the pair that moved at rows 82 and 83 holds still here and moves once more at step 4. **Fidelity on three bodies** by the inline-apply method rows 82-83 established: `loyalty_next_expiry_on` `6e50b5603a76fab7fbea44855e8e5a26` (1 049 chars), `set_loyalty_expiry_next_run` `d337cf9ee2d39eb549058e99d4497b81` (1 316), `run_loyalty_expiry` `473da6651bda5db9679c56576573dccc` (3 111) — **all byte-identical**. **The cron job is live and does nothing, WATCHED rather than assumed** — the same standard row 80 set. `loyalty-expiry` at `20 0 * * *` (03:20 Riyadh, after the kitchen closes) brings the job count 9 → 10, is `active`, and is callable by neither `anon` nor `authenticated`. Its next real tick is tomorrow, so the driver was invoked directly instead — provably safe, since the row had just been read as disabled and the function returns on that branch before it reads a single profile. It returned `{"ran": false, "reason": "disabled"}`, and **nothing moved afterwards**: still 5 409 points, 111 ledger rows, 0 `expire` rows, `next_run_on` still null. **The retroactivity guarantee was proven on today's date, not just in the file's own assertions.** From **2026-09-09**, a 1-January annual anchor resolves to **2027-01-01** and a monthly one to **2026-10-01** — both **strictly in the future**. That is what stops enabling expiry in September with a January anchor from wiping every balance on the spot. The trigger `set_app_settings_loyalty_expiry_next_run` is present, and it is what owns the date: review found on #337 that the first version left the STEADY STATE open — while expiry was already enabled, writing a past date directly satisfied no recompute condition and the next nightly tick would have zeroed every positive balance. Case 3d pins it. **Coverage is 13 cases** (`loyalty_expiry_test.sql`), weighted toward what must NOT happen: a past anchor schedules forward rather than firing, disable/re-enable cannot resurrect a past due date, the scheduler-owned date cannot be written directly, the trigger and driver converge on the same date, a missed day is caught up rather than skipped, and only the scheduler reaches the driver. Cold run: 126 migrations, 68 suites, 66 passed, 2 quarantined, 0 new failures. **ENABLING IT IS A SEPARATE DECISION AND IS NOT LAWFUL YET.** The mechanism exists; the terms do not. `offers_loyalty_terms` says a change reducing the value of points already held will be announced in advance with a reasonable period to use them — and it is already behind on the pickup-only rule (`OWNER_ACTIONS.md` §32). Expiry is the second item queued behind that same correction. **Moyasar re-verified absent:** 0 `%moyasar%` functions. Live history **128 → 129**. **No deploy implied.** **Version NOT aligned** — live carries `20260909065334` (§9-D). **Three repository files remain unapplied:** Moyasar (frozen), `20260910120000_loyalty_multipliers` and `20260912120000_export_my_data` |
| 85 | 20260910120000 | loyalty_multipliers | n/a | 20260909071429 | loyalty_multipliers | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-09 07:14:29 UTC** on explicit owner approval ("apply 20260910120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Loyalty v2 step 4, and the LAST of the series: points-earning campaigns (x2, +50%) in a new `loyalty_multipliers` table. **§9-B.7 PAID FOR ITSELF HERE, and this row is the reason that step exists.** The recorded fingerprint `90bbc364bac3ed5824561d8ad7fe66defd400074555c7be75121036338649487` (1 115 lines / 54 587 bytes) matched the merged file exactly — but it only matched because **PR #345 corrected it three hours earlier**. Until then CLAUDE.md carried `4a5a174d…` from the pre-review draft, so this apply would have produced a mismatch at the worst possible moment: on a money-path file, with no way to tell a stale record from a tampered one. The guard that fix installed (`scripts/check-recorded-hashes.mjs`) confirmed the whole record set current beforehand. **Both order preconditions were checked live before sending**, not left to the file: step 1's `v_loyalty_channel_ok` and step 2's `v_earn_base` were each confirmed present in both bodies. The file's own block (b) then re-asserts them after the rewrite, which is the point — this migration rewrites the same two functions a third time, so their earlier guarantees are exactly what a careless rewrite loses. **The money-path hashes moved a THIRD and final time:** `place_order` `ed2ced01871eb08403130b4eaba1bc16` → **`e54caa332404755b733590a673d12c27`**, `compute_order_snapshot` `6c667b4b83016c54461ee9a3cb051988` → **`ca276a84424e403a98d34860817f815c`**. The loyalty series is complete; the next row to move this pair will be doing something new. **Fidelity on three bodies, and this was the largest inline apply yet** — `place_order` alone is 24 212 characters. Each extracted from the repository file by delimiter span and hashed against live `prosrc`: `d2889fc85f2e50d145910a507fd67655` (24 212), `52490fe4d9b692c4b8631a28977c3d73` (15 398), and the resolver `0ab63807031788a16c4d8ad72c7bb907` (1 073) — **all byte-identical**. Note the resolver is `language sql`, so its body ends at `$$;` rather than `end $$;`; the extraction has to know that. **NOTHING IS LIVE, and the arithmetic proves it rather than the row count alone.** The table is created EMPTY (0 rows), `loyalty_multiplier_for(null,null,null,now())` returns exactly **1**, and the same pickup cart returns figures **identical to step 2** — 74.00 earning 74, and redeeming 500 giving 24.00 payable earning 24. That identity is the file's own stated most-important property: with no campaign the weighted sum equals the eligible sum, the ratio is 1, and earning is arithmetically unchanged. **THE ENUMERATION ORACLE IS CLOSED, and I verified the half the file does not.** `loyalty_multiplier_for` is `SECURITY DEFINER` and takes `p_at`, so granting it to `authenticated` would let a customer probe "what is the multiplier on this product next month" and enumerate targeted and not-yet-started campaigns the table's `is_staff()` policy hides — the defect review caught on #338. The DDL revokes from `public, anon, authenticated` and grants to `service_role` alone, and the live ACL is `postgres=X | service_role=X`. **But the migration's own check (e) asserts only that `anon` cannot call it**, not `authenticated` — which is the role the oracle actually involved. The DDL is right and suite case 11b covers it, so nothing is wrong; the file's self-verification is simply weaker than the fix it protects. Both roles were therefore checked live here: **anon NO, authenticated NO**. The generalisable point: a self-verification block should assert the exact regression its own history records, not a neighbouring one. **Nothing existing moved:** 71 orders, 111 ledger rows, 5 409 points across 5 customers, all unchanged. One overload of each pricing function. **Moyasar re-verified absent.** Live history **129 → 130**. **No deploy implied — and that is step 2 paying off.** The "You'll earn N points" line is computed by `preview_loyalty_points` through `compute_order_snapshot`, so it shows the campaign figure automatically; had the client been given its own copy of the earning rule, this step would have needed a fourth mirror. Coverage: `loyalty_multipliers_test.sql`, 12 cases including a x2 campaign that legitimately out-earns the order total (the clamp-ordering property), specificity resolution, window and branch gating, and the channel gate and comp still winning over any campaign. Cold run: 126 migrations, 68 suites, 66 passed, 0 new failures. **Version NOT aligned** — live carries `20260909071429` (§9-D). **Two repository files remain unapplied:** Moyasar (frozen) and `20260912120000_export_my_data` |
| 86 | 20260912120000 | export_my_data | n/a | 20260909073209 | export_my_data | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-09 07:32:09 UTC** on explicit owner approval ("apply 20260912120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. PDPL access and portability: `export_my_data()` returns the calling customer's own personal data as JSON. sha256 `a5214226bc6d6dbef022d8fe55fc3d1f6876e1281bc42f54d498468ab342bf3d`, 221 lines / 9 939 bytes — **recorded here for the first time**, as on row 84: CLAUDE.md carried no fingerprint for this file, so §9-B.7 had nothing to compare against and this hash is the record rather than a check of one. **THE MONEY-PATH HASHES ARE UNCHANGED, and after four consecutive rows that is worth stating plainly:** `place_order` `e54caa332404755b733590a673d12c27` and `compute_order_snapshot` `ca276a84424e403a98d34860817f815c`, identical before and after. Row 85 predicted that the next row to move this pair would be doing something new; this one does not move it, which is the correct outcome for a read-only portability endpoint. **Fidelity on one body**, by the inline-apply method rows 82–85 established: extracted from the repository file by `$$` span and hashed against live `prosrc` — `0edc9f733aa5756df86ee3a2505bc717`, 4 973 chars, **byte-identical**. **APPLYING IT PROVED NOTHING ABOUT WHETHER IT WORKS, AND THAT IS THE LESSON OF THIS ROW.** A `plpgsql` body is **not name-resolved at creation** — a wrong column reference applies cleanly and fails at the first call. This function reads **65 distinct columns across SEVEN tables** — `profiles`, `addresses`, `orders`, `order_items`, `order_item_modifiers`, `loyalty_transactions`, `push_devices` — so a single renamed column would have shipped a portability endpoint that raises for every customer who ever presses the button, and the apply output would have looked identical. All **65 are present in live `information_schema`, 0 missing**, and the function was then **called** afterwards — which resolves every name at execution and is the stronger of the two checks. **This row first recorded "38 columns across six tables"; review corrected it on #350 and the correction is left visible.** Both figures were wrong, the property they were cited for still holds, and that is luck rather than diligence: **a count quoted as evidence must be recomputed from the artifact rather than carried forward from a working note** — §9-B.7's stale fingerprint in a different costume, in a record whose entire purpose is to describe the file accurately. Contrast the `language sql` case in row 58, where PostgreSQL validates the body at creation and the same mistake aborts loudly. **Called live, and the assertions were written to be falsifiable.** `auth.uid()` reads `request.jwt.claim.sub`, which is settable transaction-locally, so the function was invoked as a real customer inside a read-only transaction. It returns the **7** intended top-level keys; it returned **1** order out of **71** in the table and that order is one the customer actually owns; **1** loyalty row, also theirs; 0 saved addresses; 1 notification device. **The scoping assertion is the one that had to be able to fail** — "1 of 71" is evidence, "it returned some orders" is not. **The withheld set was asserted by absence, not by reading the header:** the JSON contains no `expo_push_token`, no `idempotency_key`, no `sync_*`/`pos_*`/`lazywait_*` operational state and no `refund_*` field. **None of the customer's data was printed** while checking any of this (§9) — every assertion is a count, a boolean or a key name. **The anonymous path was proven to refuse rather than to return an empty document**, which is the failure mode a `SECURITY DEFINER` function invites: with no `auth.uid()` it would otherwise run as owner with a null filter and look successful. Called with the claim cleared, it raises **`42501`**, `export_my_data requires an authenticated session`. **The boundary was measured, by row 83's rule.** ACL is `postgres=X | authenticated=X | service_role=X` — anon **NO**, authenticated **YES**. `SECURITY DEFINER` functions reachable by `authenticated` moved **72 → 73**, exactly the one intended, and `compute_order_snapshot` is still reachable by **neither** `anon` nor `authenticated`. Shape verified live: exactly **1** overload, **`pronargs = 0`**, `stable`, `security definer`, `search_path=public`. **Zero arguments IS the security model**, and the file's own block asserts it rather than trusting it: an overload taking a customer id would turn a portability endpoint into an enumeration oracle for every customer's name, phone, address history and order history. **Its self-verification is the strongest in this series** — it asserts one overload, zero arguments, and that `anon` cannot execute. Compare row 85, whose file checks only the `anon` half of a defect that involved `authenticated`. **APPLIED IS NOT DELIVERED**, as on row 83. The client half is merged and wired — `services/api.ts`, `dataExport.ts`, Profile → Account & privacy → *Get a copy of my data* — but it reaches customers only in the next **EAS build (X2)**. `docs/GO_LIVE_READINESS.md` A6 is **not closed by this apply**. **Moyasar re-verified absent immediately after:** 0 `%moyasar%` functions, 0 history rows, `provider_name` still `tap`, still disabled. Live history **130 → 131**. **No deploy implied** — the RPC is called by the mobile client through PostgREST, which resolves the new function without a redeploy. **Version NOT aligned** — live carries the apply-time stamp `20260909073209` (§9-D). **EXACTLY ONE repository file now remains unapplied, and it is Moyasar.** That is the shape CLAUDE.md §8 warns about: with a single file left, "apply the outstanding migrations" reads like a no-op and is the one instruction that would break the §6 freeze. Name the target by version. |
| 87 | 20260913120000 | alert_recovery_email_pairing | n/a | 20260909102949 | alert_recovery_email_pairing | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-09 10:29:49 UTC** on explicit owner approval ("apply 20260913120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Redefines `operations_alerts_outbox_for_event` so a `recovered` event emits an EMAIL row only if the same episode (`alert_id`) already emitted one. §9-B.7: the merged copy was re-hashed from the default branch at `e08f0fc` (sha256 `495c8ccbe46ebb7476195b8d1faa2f88846ac62a435e5c44cd44e48f2b146bd5`, 299 lines / 15 647 bytes) and matched the recorded value; `scripts/check-recorded-hashes.mjs` agreed the whole record set was current. **THE MONEY PATH IS UNTOUCHED:** `place_order` `e54caa332404755b733590a673d12c27` and `compute_order_snapshot` `ca276a84424e403a98d34860817f815c`, identical before and after. **Fidelity on one body**, by the inline-apply method rows 82-86 established: extracted from the merged file by `$$` span and hashed against live `prosrc` — `7ca79c947a0906266a418fdc5fc2c88b`, 7 218 chars, **byte-identical**, replacing `1fd900808f589736ee3a9b825c97e59f` (3 250 chars). One overload before and after; ACL still `postgres=X | service_role=X`, so neither `anon` nor `authenticated` can reach it. **ALL THREE OF THE FILE'S OWN ASSERTIONS WERE CHECKED LIVE BEFORE SENDING, not left to the apply to discover** — the flag false, the producer present at one overload, and `claim_operations_alert_emails` still declaring `p_max_attempts integer DEFAULT 5`. That last one is the mirrored constant the predicate depends on, and it is the reason this file can assert rather than hope: raising the cap in the claim function alone would silently stop pairing recoveries for openings the dispatcher is still retrying. **APPLYING IT SENT NOTHING AND CHANGED NOTHING, measured rather than asserted:** the outbox still holds its same **156** rows with **zero** on the `email` channel, `external_dispatch_enabled` is still false, and the file's own final assertion refuses to land if that flag is true. **Moyasar re-verified absent immediately after:** 0 `%moyasar%` functions, 0 history rows, `provider_name` still `tap`. Live history **131 → 132**. **ROW 86'S LESSON WAS APPLIED, AND IT IS THE WHOLE POINT OF THIS ROW'S VERIFICATION.** A `plpgsql` body is not name-resolved at creation, so a clean apply proves only that the text was stored. Two things were therefore done afterwards. **First**, the new episode sub-query was run **verbatim and read-only against real data** — 14 real `recovered` events probed, **0 would pair and 14 would not**, which is exactly right because the outbox holds no email rows at all: every historical recovery is correctly suppressed under the new rule. **Second**, the function itself was **called**, inside a transaction deliberately aborted by a `RAISE` so nothing persisted: a synthetic episode's opening and recovery both returned **2** rows (the bilingual `in_app` pair), **0** email rows on either — correct, since dispatch is off — and the recovery kept its `in_app` pair, which is the half this migration deliberately does not touch. Rollback was then verified rather than trusted: outbox back at 156, and **0** probe rows in `operations_alert_state`, `operations_alert_events` or the outbox. **The pairing behaviour itself could NOT be proven in Production, and saying so is the honest reading.** With `external_dispatch_enabled` false the email branch is unreachable, so paired and unpaired recoveries are indistinguishable live — which is precisely why the migration is safe to apply now. That behaviour is proven on the LOCAL harness instead: `alert_recovery_email_pairing_test.sql`, 10 cases weighted toward what must NOT happen, cold at 127 migrations / 69 suites / 67 passed / 2 quarantined / 0 new failures, and mutation-tested nine ways across two rounds with **eight killed**. The survivor is documented rather than hidden (the self-exclusion is insurance against a caller that does not exist). **Two failures of the authoring session are recorded because they generalise.** The fingerprint-scoped mutant SURVIVED the first suite — the episode-leak case ran before any email existed on that fingerprint, so it could not fail; an assertion that cannot fail is not a test, which is row 82's trap in a new costume. And the first mutation run was reported wrong: the manual chain was dying on a missing `auth` schema from a skipped `bootstrap.sql`, not on the mutants. **Review found a P1 and the fix is not what it proposed** — requiring `status = 'sent'` would drop the ordinary case, since the evaluator and dispatcher share a 5-minute cadence; mutated to that rule the suite dies on case 2b. **No deploy implied** — the evaluator calls this function through an unchanged signature, so the existing binding resolves to the new body (row 77's lesson). **Version NOT aligned** — live carries the apply-time stamp `20260909102949` (§9-D). **EXACTLY ONE repository file now remains unapplied, and it is Moyasar** — the dangerous shape again: name the target by version. |
| 88 | 20260914120000 | platform_rollup_suppression | n/a | 20260909121702 | platform_rollup_suppression | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-09 12:17:02 UTC** on explicit owner approval ("apply 20260914120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Stops `platform:health` duplicating the subsystem that caused it. §9-B.7: the merged copy was re-hashed from `823d1b8` (sha256 `3959dcec3257ca2207b5fa217b10ba326d12c523031aaf30275c5ba2bbc7c793`, 388 lines / 19 197 bytes) and matched. **MONEY PATH UNTOUCHED:** `place_order` `e54caa332404755b733590a673d12c27` / `compute_order_snapshot` `ca276a84424e403a98d34860817f815c`, identical before and after. **Nothing moved:** outbox still **156** rows, **0** on `email`, `external_dispatch_enabled` still false, and **0 open alerts** at apply time, so no alert identity could churn. **`operations_alerts_derive_pre_stranded` is BYTE-IDENTICAL before and after** (`19177f263090d96500a571a4bf6a1dd4`) — this migration deliberately does not touch it, and that is asserted rather than assumed. Both new bodies verified byte-identical against the merged file: the helper `470bbab286a6503ec1a853113ca67079` (2 975 chars) and the wrapper `93d31e14c707856000c128edd7e32229` (2 993). Both `service_role`-only; one overload of the wrapper. **A HASHING TRAP, AND IT IS THE SECOND OF ITS KIND IN THIS LEDGER.** The pre-computed expectations were each exactly ONE BYTE short, which reads exactly like a transcription error on an inline apply — the one thing the check exists to catch. It was not: `prosrc` includes the newline **before** the closing `$$`, and the extraction span had cut at `'\n$$;'` rather than `'$$;'`, excluding it. Re-hashing with that byte included matched both bodies exactly. Row 81 recorded the `md5(prosrc)` vs `md5(pg_get_functiondef)` basis trap; this is the same lesson at the boundary rather than the basis. **Check the span before reporting a mismatch.** **THE BEHAVIOUR IS FULLY PROVABLE IN PRODUCTION, and that is the contrast with row 87.** `operations_alerts_derive` is `stable` and pure over its arguments, so it was called live, read-only, with four synthetic snapshots: (A) `order_flow` failing alone → only `order_flow:health`, rollup **suppressed**; (B) the #354 P1 case, a MUTED `lazywait=configuration_error` beside an unmuted `order_flow=failing` → rollup **survives** and names `lazywait` in `driver_subsystems`; (C) the #354 P2 case, `open_warning_count=1` with `stranded_order_count=3` → the wrapper's critical `order_integrity:stranded_orders` appears and the rollup is **suppressed**; (D) two failing drivers with one muted → rollup **survives**, naming both. Row 87's behaviour could not be checked live because dispatch is off; this one needs no such caveat. **REVIEW FOUND TWO DEFECTS IN THE FIRST DRAFT AND BOTH GENERALISE (#354).** **P1** — `overall_state` ranks `configuration_error` above `failing`, so suppressing on *any* rollup critical let an alert about a DIFFERENT state silence a muted higher-precedence driver, leaving it reported by nothing at all. The predicate is now stated over the subsystems whose state EQUALS `overall_state`, and requires **every** driver explained, not any. **P2** — the decision ran inside `_pre_stranded`, but the wrapper appends a critical AFTER it returns and the `order_integrity` arm is an if/ELSIF that emits only a warning when incidents exist, so the duplicate came straight back. The correlation now runs in the wrapper on **all five** return paths, which the file asserts by refusing to land if a bare `return v_out;` survives or the count is not exactly 5. **Correlate an aggregate with the specific thing that drove it, and judge a set only once the set is complete.** Coverage: `platform_rollup_suppression_test.sql`, **14 cases** *(noted 2026-11-26: no way of counting the suite gives 14 — it has 11 numbered cases, 13 calls to `operations_alerts_derive` and 21 `raise exception 'case …'` assertions; the figure is carried unchanged because it was recorded at apply time, and `docs/OPERATIONS_ALERTS_DIGEST.md` repeats it)*, calling the **wrapper** rather than the internal builder — testing the builder would have passed while the function the evaluator calls still emitted the duplicate. Mutation-tested five ways, all killed, including both findings reintroduced deliberately. Cold: 128 migrations, 70 suites, 68 passed, 2 quarantined, 0 new failures. **Moyasar re-verified absent:** 0 functions, `provider_name` still `tap`. Live history **132 → 133**. **No deploy implied** — the evaluator calls the wrapper through an unchanged signature (row 77's lesson). **Version NOT aligned** — live carries `20260909121702` (§9-D). **EXACTLY ONE repository file now remains unapplied, and it is Moyasar.** |
| 89 | 20260915120000 | digest_external_delivery_line | n/a | 20260913054610 | digest_external_delivery_line | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-13 05:46:10 UTC** on explicit owner approval ("apply 20260915120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Redefines `operations_digest_build` so the line closing every digest is derived from `external_dispatch_enabled` instead of asserting, unconditionally and in both languages, that external delivery is disabled "in this version" — a claim that becomes false the instant the flag is turned on, inside an artifact that is **stored** and read afterwards. §9-B.7: the merged copy was re-hashed from the default branch at `7d160bb` (sha256 `2707a17f7797e498fcf46c88ea310ed1b953ba3e400120867e493b3901be1576`, 423 lines / 20 247 bytes) and matched the value recorded in CLAUDE.md §8 before anything was sent. **MONEY PATH UNTOUCHED:** `place_order` `e54caa332404755b733590a673d12c27` and `compute_order_snapshot` `ca276a84424e403a98d34860817f815c`, identical before and after. **Fidelity on one body:** live `prosrc` md5 `96bd50d399c8f47a0a50bb62f050ceae`, 11 689 chars, **byte-identical** to the merged file, replacing `6d49a73fd5076b88a408e62703d6de13` (10 999 chars). One overload before and after; still reachable by neither `anon` nor `authenticated` (0 client grants). **A HASHING TRAP, AND IT IS THE THIRD OF ITS KIND IN THIS LEDGER — this time at the OPENING delimiter.** The pre-computed expectation came out exactly ONE BYTE short (11 688 vs 11 689), which reads exactly like the transcription slip an inline apply exists to catch. It was not: `prosrc` includes the newline **immediately after** `as $$`, and the extraction had started at `'as $$\n'` rather than `'as $$'`. Row 81 recorded the `md5(prosrc)` vs `md5(pg_get_functiondef)` **basis** trap; row 88 recorded the same lesson at the **closing** delimiter; this is the opening one. **Check the span before reporting a mismatch** — all three times the file was fine and the measurement was not. **APPLYING IT CHANGED NOTHING, and the strongest evidence is a timestamp rather than a count.** `operations_alert_settings.updated_at` is still **2026-07-22 16:55:57.003975+00**, unmoved — which proves the migration performed no write at all. That is by design: the file deliberately does **not** flip the flag to exercise both branches, because doing so would bump that column on a change meant to move nothing, so the both-states proof lives in the paired suite, which rolls back. `external_dispatch_enabled` still **false**; outbox still **272** rows with **0** on `email`; **108** stored digests unchanged — applying it rewrites no digest already written, only what future renders say. **IT RUNS, AND THAT WAS CHECKED INDEPENDENTLY OF THE FILE'S OWN BLOCK.** A `plpgsql` body is not name-resolved at creation, so the function was **called** live, read-only, in both languages: EN final line `External delivery is disabled.`, AR final line `الإرسال الخارجي معطل.`, and the retracted sentence unreachable in both rendered outputs. With the flag false that is the same claim the old footer made, minus the false version clause. **THREE AUTHORING FAILURES ARE RECORDED ON THIS ROW BECAUSE THEY GENERALISE FAR PAST THIS FILE.** **(1) A negative search is not evidence of absence.** The note that motivated the work — merged in `db614a9` — claimed the Arabic digest had no equivalent line. It does, and always did (`20260723090000…:2054`). The claim came from querying the live body for a **guessed** Arabic phrase, getting nothing, and reading that as absence; the term was never validated against a case it should have matched. Both languages were affected, and the fix covers both. **(2) A verification block passed while proving nothing.** Its first draft read `->> 'body'`; the key is `rendered_body`, so it got NULL — and `NULL <> 'x'` is NULL rather than true, so **every** assertion was skipped and the block reported success. It now reads the right key, uses `is distinct from`, and fails explicitly when `rendered_body` is NULL. **A check that cannot fail is worse than no check, because it is counted as evidence** — row 82's trap in a third costume. **(3) Proving the current state is not proving both.** Mutation testing then showed it *still* passing when the **enabled** branch was corrupted, because the live flag is false so that branch never executes. Both branches are now asserted at source level, and both states exercised in the paired suite. Its own block asserts one overload; **five** `v_external_on` references enumerated by site (an earlier draft asserted four and the apply failed on it — the exception handler was forgotten; left at five **with the list**, not loosened); both retracted literals absent; all four replacement literals present; then it calls the function in both languages. **No new Arabic copy was drafted** — both replacement phrasings are lifted from copy already shipping in the admin console (`OperationsAlertsPanel.tsx:256-257`). **Derived, not retyped:** extracted from `20260723090000_smart_operations_alerts_digest.sql` lines 1889-2141 under four anchored substitutions, each asserted to match exactly once; a diff of old body against new shows only those four regions, 253 → 271 lines. Coverage: `operations_digest_external_delivery_line_test.sql`, two flag states × two languages, plus a stored-mode render asserting the footer is the **last** line rather than merely present. Cold: 129 migrations, 71 suites, 69 passed, 2 quarantined, 0 new failures. Mutation-tested five ways — all five killed by the migration's check, four of five by the suite (the fifth mutates the checker itself). **Moyasar re-verified absent immediately after:** 0 `%moyasar%` functions, 0 history rows. Live history **133 → 134**. **No deploy implied** — the signature is unchanged, so `operations_digest_generate` and `operations_digest_preview` bind to the new body (row 77's lesson). **Version NOT aligned** — live carries the apply-time stamp `20260913054610` (§9-D). **EXACTLY ONE repository file now remains unapplied, and it is Moyasar** — the dangerous shape again: name the target by version. |
| 90 | 20260916120000 | branch_delivery_requests | n/a | 20260913124039 | branch_delivery_requests | = | A | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-13 12:40:39 UTC** on explicit owner approval ("apply 20260916120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Lets a BRANCH ask the CALL CENTRE to close delivery, and lets the call centre accept or decline — request only. §9-B.7: the merged copy was re-hashed from the default branch at `0abfcdd` (sha256 `7fc226e10646369c841ec2d1ff6c76f0bd2f54b970e5a4119141e475ac066ba6`, 452 lines / 21 079 bytes) and matched the recorded value before anything was sent. **MONEY PATH UNTOUCHED:** `place_order` `e54caa332404755b733590a673d12c27` and `compute_order_snapshot` `ca276a84424e403a98d34860817f815c`, identical before and after — this is a NEW-OBJECTS-ONLY migration and redefines nothing that existed. **THE PRE-APPLY MONEY-PATH READ RETURNED NULL AND WAS NOT RECORDED AS “UNCHANGED”.** The first baseline query addressed `place_order` through a guessed `to_regprocedure` signature; the signature was wrong, so `md5(pg_get_functiondef(…))` came back **null** — and a null compared against the ledger value would have looked like a clean check while proving nothing. It was re-read by joining `pg_proc` and matching on name, which cannot silently miss. **Row 89's lesson in a new costume: a check that cannot fail is worse than no check, and NULL is how it usually cannot fail.** **Fidelity on three bodies**, by the inline-apply method rows 82-89 established — extracted from the merged file by `$$` span and hashed against live `prosrc`, all three **byte-identical**: `request_branch_delivery_pause` `20300cd722b30d48cdea1666b68de67a` (2 902 chars), `cancel_branch_delivery_request` `7694b0a5b1fd80e69c18cd7c3fcd73f0` (992), `resolve_branch_delivery_request` `177c42fbabe7fac06910014e02a7ecd4` (3 359). The span was taken with both delimiter newlines included from the start, per rows 88 and 89, and **no discrepancy arose** — the first apply in this ledger where the hashing trap was avoided rather than diagnosed. One overload each; all three `security definer` with `search_path=public`; `authenticated` may execute and **`anon` may not**. **APPLYING IT CLOSED NOTHING, measured rather than asserted:** the request table was created **empty** (0 rows), **0 of 40** branches have `delivery_temporarily_closed` set, 72 orders and 40 branches unchanged, and **0** `ops_change_events` rows of the new `delivery_request` kind exist. The `ops_change_events` kind CHECK went from 3 values to 4, keeping all three originals — widening a CHECK cannot invalidate an existing row. RLS is enabled with **exactly one policy, a SELECT**, and **zero** write policies, so the three definer RPCs are the only write path. **THE 2026-08-20 DELIVERY BOUNDARY DID NOT MOVE, and that is asserted as properties rather than assumed:** live `set_branch_delivery_pause` still contains `is_call_center()` and still contains **no** reference to `is_branch_operator`, and a scan of every `public` function finds **zero** that write `branches.delivery_temporarily_closed` while mentioning `is_branch_operator`. **IT RUNS, AND THAT WAS CHECKED INDEPENDENTLY OF THE FILE'S OWN BLOCK — but only as far as Production honestly allows.** A `plpgsql` body is not name-resolved at creation (row 86), so all three were **called** live and their outcomes read back as VALUES, not notices. `cancel_branch_delivery_request` runs its `select … for update` **before** its authorization check, so a random id resolved the table and every column it names and raised `P0002 :: Request not found` — genuine name-resolution evidence, writing nothing. The other two gate first, so as a service-role connection (`auth.uid()` null, `is_admin()` false) they are proven **only as far as their gate**: `42501 :: Not authorized to request a delivery closure for this branch` and `42501 :: Only the call centre may answer a delivery request`. Saying so is the honest reading — driving the deeper path live would file a real request against a real branch, and accepting one would close delivery to real customers. **0 rows in the table after the probes.** **A FIRST PROBE ATTEMPT PROVED NOTHING AND WAS DISCARDED RATHER THAN COUNTED.** It was a `DO` block reporting through `raise notice`; the MCP SQL tool surfaces no notices, so it returned an empty result that is indistinguishable from every branch having silently taken the `UNEXPECTED` path. Rewritten to return the observed `SQLSTATE` and message as a row. **If an assertion's outcome is not a value you can read, it is not evidence.** **THE ONE DEEPER RISK WAS CHECKED BY SIGNATURE INSTEAD.** `resolve`'s accept path calls `set_branch_delivery_pause(uuid, integer, text, text)` returning `jsonb` and `emit_ops_change_event(uuid, text)` returning `void`; a mismatch there would raise the first time a real operator accepted a real request — the worst possible moment, and outside what the gate probe reaches. All six helpers the new bodies call (`is_admin`, `is_call_center`, `is_branch_operator`, `is_staff`, plus those two) exist live with exactly the identity arguments and return types the bodies assume, and `branches.delivery_temporarily_closed` — the only column outside the new table that `request` reads — is present. **An observation, recorded rather than changed:** `cancel_branch_delivery_request` takes its row lock and reads the row **before** checking authorization, so an unauthorized caller can distinguish “not found” from “not authorized”. The table is already SELECT-readable by staff, call centre and the owning branch, so this leaks nothing those roles cannot read — but the ordering is worth knowing and would be worth reversing if the read surface ever narrows. **Moyasar re-verified absent immediately after:** 0 `%moyasar%` functions, 0 history rows. Live history **134 → 135**. **No deploy implied** — new objects only, no existing signature changed. **Version NOT aligned** — live carries the apply-time stamp `20260913124039` (§9-D). **TWO repository files now remain unapplied: Moyasar (frozen on purpose) and `20260917120000_branch_reference_entries`.** Moyasar still sorts ahead of everything, so name the target by version. |
| 91 | 20260917120000 | branch_reference_entries | n/a | 20260914070238 | branch_reference_entries | = | A | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-14 07:02:38 UTC** on explicit owner approval ("apply 20260917120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Gives a cashier a branch reference sheet — links, numbers, notes and **credentials** — where a `branch_staff` account previously could not see its own branch's telephone number. Merged in PR #365 as squash `d65d9ea`; §9-B.7: the merged copy was re-hashed from the default branch (sha256 `df8c205cbd78c4f43be7b59088f9f0128c38ce43cd7f23eeb557377fc7db26e6`, 379 lines / 18 297 bytes) and matched the recorded value before anything was sent. **MONEY PATH UNTOUCHED:** `place_order` `e54caa332404755b733590a673d12c27` and `compute_order_snapshot` `ca276a84424e403a98d34860817f815c`, identical before and after — new objects only, nothing existing redefined. **THE VAULT SIGNATURES WERE READ BEFORE THE FILE WAS SENT, NOT ASSUMED FROM THE HEADER — and the header was wrong.** It described `vault.update_secret` as taking four arguments; live it takes **five, four of them defaulted**. The call site passes named arguments so it binds either way, but the discrepancy was resolved against `pg_get_function_arguments` rather than left as a plausible-looking claim. **Row 86's lesson applied: a clean apply proves the text was stored, not that it runs.** All three new `plpgsql` bodies were **called** live afterwards and their outcomes read back as VALUES rather than notices (row 90's rule): `branch_reference_reveal` on a random id raised `P0002 :: Reference entry not found`, which resolves the table and every column the body names before any gate; the two admin RPCs gate first and so are proven as far as their gate, `42501` each, as a service-role connection where `is_admin()` is false. Saying so is the honest reading. **Fidelity on three bodies**, extracted by `$$` span from the merged file and hashed against live `prosrc`, all three **byte-identical**: `branch_reference_reveal` `8c239cbc6e909f117e5c99763c4b318e` (1 825 chars), `admin_upsert_branch_reference` `cc08a866a8a8513c0ff6f18606edb607` (3 495), `admin_delete_branch_reference` `1ffebeb44fce6fc6b35f32522f962e64` (882). **APPLYING IT REVEALED AND STORED NOTHING, measured:** `branch_reference_entries` and `branch_reference_reveals` were both created **empty** (0 rows, re-read again while writing this row). **THE CREDENTIAL BOUNDARY WAS MEASURED, NOT REASONED:** `vault.decrypted_secrets` is unreadable by `authenticated` and by `anon`, so the only route to a secret value is `branch_reference_reveal`, which is `security definer`, gated on `is_admin() or is_branch_operator(branch)` — **the call centre is deliberately outside that gate**, may read the entry rows for every branch, and may reveal none — and writes a `branch_reference_reveals` audit row on every successful reveal. Both tables have RLS enabled and are revoked from `public, anon, authenticated`; `anon` may execute none of the three functions. **Moyasar re-verified absent immediately after:** 0 `%moyasar%` functions, 0 history rows. Live history **135 → 136**. **No deploy implied** — new objects only. **Version NOT aligned** — live carries the apply-time stamp `20260914070238` (§9-D). |
| 92 | 20260918120000 | loyalty_earn_on_settlement | n/a | 20260914071044 | loyalty_earn_on_settlement | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-14 07:10:44 UTC** on explicit owner approval ("apply 20260918120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Security audit finding 1.1: loyalty points stop being spendable at order CREATION. `place_order` now records `earn_pending`, and `admin_set_order_status` promotes it to a real `earn` on DELIVERY — for a cash order, or an online order already marked paid. Merged in PR #372 as squash `5d2cb83`; the merged copy was re-hashed (sha256 `19a2fb4978c5488e235653275200188260d6dfe98f99d791500d2470e0a7b38a`, 906 lines / 43 355 bytes) and matched before sending. **THE MONEY-PATH PAIR MOVED, BUT ONLY HALF OF IT, AND THE OTHER HALF IS THE STORY OF ROW 93.** `place_order` `e54caa332404755b733590a673d12c27` → **`bfd3f1f423e61c850ab6101e37431799`**; `compute_order_snapshot` **UNCHANGED** at `ca276a84424e403a98d34860817f815c`. This file's own header, and the status block that announced it, both said it redefined "BOTH money-path functions". It does not: it redefines `place_order` and **`admin_set_order_status`**. The correction is recorded at the status block rather than silently fixed, because the wrong word covered a real gap — **`insert_order_from_snapshot`, the OTHER function that creates an order and moves a loyalty balance, was never touched and still credited spendable points at creation.** `20260921120000` closes it. **THE PRE-IMAGE DID NOT MATCH THE REPOSITORY, AND THAT WAS CHECKED RATHER THAN ASSUMED.** Live `admin_set_order_status` carries the same logic as `20260810100000` with **every comment stripped** (103 lines vs 124), so the two hash differently while being functionally identical. Both were normalized by removing comment lines and hashed again — `dc5ef031…` on both sides — before the derivation was trusted. Deriving without that check would have been deriving from a picture rather than the artifact (§15). **Fidelity on two bodies**, extracted by `$$` span from the merged file and hashed against live `prosrc`, both **byte-identical** — `place_order` `1c854febfa239dc93ee594e704fa18f1` (24 827 chars), `admin_set_order_status` `4d8b428ae290f00eb1155b3617f48c81` (8 326). **APPLYING IT CREDITED NOBODY AND DESTROYED NOTHING, measured rather than asserted:** **5 409** points across **5** customers unchanged, **111** ledger rows unchanged, **0** rows of the new `earn_pending` type created (an order has to be placed for one to exist), and no existing row rewritten — retroactively voiding the 8 654 points already granted would take points real accounts hold. The `loyalty_transactions` type CHECK went from four values to five, keeping all four originals; widening a CHECK cannot invalidate an existing row, and all 111 were validated by `add constraint` as it ran. **THE ONLINE GATE IS THE REVIEW CORRECTION AND IT IS WHY THIS ROW MATTERS.** The first version promoted ANY delivered order, justified by "an unpaid online order never reaches `delivered`" — false, because `LiveOrdersPanel` lets staff advance one past a `window.confirm()`, a warning rather than a block. Verified live at apply time and again while writing this row: **3 online orders, all `pending`, 0 ever paid.** #372. **Moyasar re-verified absent immediately after:** 0 `%moyasar%` functions, 0 history rows. Live history **136 → 137**. **No deploy implied** — both signatures unchanged, so existing callers bind to the new bodies. **Version NOT aligned** — live carries the apply-time stamp `20260914071044` (§9-D). |
| 93 | 20260921120000 | loyalty_earn_snapshot_path | `ee53f298fd0c` | 20260914103208 | loyalty_earn_snapshot_path | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-14 10:32:08 UTC** on explicit owner approval ("apply 20260921120000" — the target named by version, leaving nothing to infer), via MCP `apply_migration`, **one call, target named explicitly**. Extends `20260918120000`'s rule to the SECOND order-creation path: `insert_order_from_snapshot` now records `earn_pending` at creation instead of crediting the spendable balance and writing a real `earn` row. Merged in PR #376 as squash `00f0458`; §9-B.7: the merged copy was re-hashed from the default branch and matched the recorded value exactly (sha256 `ee53f298fd0cc34e7759720767065ff67e19af5f19683810387f90bdfa1c0577`, 296 lines / 14 407 bytes) before anything was sent. **MONEY PATH UNTOUCHED:** `place_order` `bfd3f1f423e61c850ab6101e37431799` and `compute_order_snapshot` `ca276a84424e403a98d34860817f815c`, identical before and after — this migration redefines exactly ONE function and it is neither of them. **THE THREE ORDER PRECONDITIONS WERE VERIFIED LIVE BEFORE SENDING, not merely left to the file's own guard** (row 83's method): the `loyalty_transactions` type CHECK admits `earn_pending`, live `place_order` carries `, 'earn_pending', v_points_earned,`, and live `admin_set_order_status` carries `type = 'earn_pending'`. **THE DEFECT WAS CONFIRMED STILL PRESENT IN THE LIVE BODY IMMEDIATELY BEFORE THE APPLY**, so this was not a no-op dressed as one: `prosrc` matched `%v_bal_start - v_redeemed + v_earned%` **and** `%, 'earn', v_earned,%`, and hashed `da8c457bade050e0a0280a88061d0304` / 4 911 chars — byte-identical to `20260826100000_comp_order_totals.sql`, the pre-image the derivation started from. **Body fidelity: byte-identical**, `0a3dcc0c6c6ee61642a439b128d630de` / 5 555 chars, matching a hash **pre-computed from the merged file before the apply** rather than read back and rationalised afterwards. **No hashing trap arose** — the span was taken with both delimiter newlines included from the start (rows 88, 89), the second apply in this ledger to avoid it rather than diagnose it. **APPLYING IT CHANGED NOTHING, measured rather than asserted:** 111 ledger rows, **65** `earn`, **0** `earn_pending`, **5 409** points across **5** customers, **72** orders — every figure identical before and after. Nothing existing was rewritten, and nothing new was created, because a row appears here only when an order is placed through the checkout-session path. **IT IS NOT CALLED LIVE, AND THAT IS STATED RATHER THAN GLOSSED.** Row 86 established that a `plpgsql` body is not name-resolved at creation, so a clean apply proves only that the text was stored. This function INSERTS A REAL ORDER: `public.orders` carries **12 non-internal triggers** on that path — `set_orders_number`, `set_orders_lazywait_initial_sync`, `set_pos_sync_deadline`, `emit_orders_change_event`, `open_orders_refund_record` among them — so calling it would burn an `SM-2026-…` sequence number (`nextval` is not transactional). *Corrected 2026-11-26: this sentence used to say that even a call inside a transaction aborted by a `RAISE` fires POS-sync enrolment and change-event emission for food nobody ordered; the status block for `20260921120000`, above, retracts that — 11 of the 12 triggers are transactional, so an abort enrols nothing, and the sequence gap is the one residue.* **The name-resolution risk is instead excluded structurally, which is stronger than a single call would have been:** the identifier sets of the old and new bodies are **identical in both directions — zero identifiers added, zero removed** (comments and string literals stripped, qualified names included). Every table, column, function and variable the new body references was already referenced by the body Production has been executing. The differences are `'earn'` → `'earn_pending'` and the reason text, **and also** the removal of `+ v_earned` from the profile balance update and `- v_earned` from the redemption row's `balance_after` (*corrected 2026-11-26: this said "The only differences are three string literals", which the status block for `20260921120000`, above, retracts; an identifier-set diff proves name resolution only, and those arithmetic edits are covered by the paired suite*). The one literal that reaches a constrained column, `'earn_pending'` into `loyalty_transactions.type`, was checked against the live CHECK **before** the apply. Full execution proof exists on the local chain harness, where `loyalty_earn_snapshot_path_test.sql` drives the real function six times. **Containment unchanged and re-measured:** one overload; `anon` **cannot** execute, `authenticated` **cannot**, `service_role` can — the property the whole design rests on, since this function takes a caller-supplied `p_customer` and has no `auth.uid()` check of its own. **Moyasar re-verified absent immediately after:** 0 `%moyasar%` functions, 0 history rows, `integration_settings` still `tap` and still disabled; `app_settings` still online **false** / cash **true**. Live history **137 → 138**. **No deploy implied** — the signature is unchanged, so existing callers bind to the new body (row 77's lesson). **Version NOT aligned** — live carries the apply-time stamp `20260914103208` (§9-D). **THREE repository files remain unapplied: Moyasar (frozen on purpose), `20260919120000_security_audit_db_hardening` and `20260920120000_promo_disclosure_hardening`.** Moyasar still sorts ahead of everything, so name the target by version. |
| 94 | 20260919120000 | security_audit_db_hardening | `4c030fa13924` | 20260914104107 | security_audit_db_hardening | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-14 10:41:07 UTC** on explicit owner approval ("apply 20260919120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Five independent items from the 2026-09-13 audit. Merged in PR #373 as squash `87b785e`; §9-B.7: the merged copy was re-hashed from the default branch and matched the recorded value exactly (sha256 `4c030fa139248766c60bd7a6828656166a36e208e32a475a0566749f19ff5d1e`, 364 lines / 17 642 bytes). **MONEY PATH UNTOUCHED:** `place_order` `bfd3f1f423e61c850ab6101e37431799`, `compute_order_snapshot` `ca276a84424e403a98d34860817f815c`, identical before and after — neither is read nor redefined here. **Fidelity on three bodies**, each against a hash **pre-computed from the merged file before sending**, all three byte-identical: `anonymize_account_data` `c44b5c79be74a548bc756d0d9789ce22` (4 504 chars), `deactivate_push_device` `1836af394523e92de49f3d8273b9eb71` (450), `admin_coupon_usage_counts` `dcc0e74f83fec0ec46fe8ca261e6f20f` (459). **`register_push_device` is BYTE-IDENTICAL before and after** (`e6d370b56521959ba20ad6c80543571a`, 1 310 chars) — the deliberate asymmetry survived: silencing is now owner-scoped, reassignment is not, because a shared handset changing hands is a real flow and silencing another customer's device is not. **THE PRE-IMAGE MATCHED LIVE EXACTLY BEFORE THE DERIVATION WAS TRUSTED:** live `anonymize_account_data` hashed `4ea045732529d4cd242a4191e15e8af5` / 4 105 chars, identical to the body extracted from `20260827110000_comp_erasure.sql`. **THE ONE REAL RISK HERE WAS NAME RESOLUTION ON THE ACCOUNT-DELETION PATH, and it was checked rather than assumed — twice.** This file's own header records that an earlier draft referenced `whatsapp_message_logs.to_phone`, a column that does not exist. So: an identifier-set diff of old vs new erasure body named **exactly** the new references (`public.order_items`, `oi.note`, `oi.order_id`, `o.id`, `o.customer_id`), `information_schema` confirmed both `order_items` columns present, and then **the new statement itself was run live as a read-only SELECT with the identical predicate** against a nonexistent customer id — 0 rows, nothing written. A `plpgsql` body is not name-resolved at creation, and this function erases real customer data, so it cannot simply be called. **The other two WERE called**, and their outcomes read back as VALUES rather than notices (row 90): `admin_coupon_usage_counts()` refused this non-admin connection with **`42501 :: Only admins may read coupon usage`**, and `deactivate_push_device` refused with **`P0001 :: not authenticated`** before touching any row. The coupon RPC's inner aggregate was additionally run verbatim read-only and returns `{}` — **no order in Production carries a coupon code**, so the Promo Codes panel will render an empty map, correctly. **APPLYING IT CHANGED NO DATA, measured:** the erasure function was REDEFINED, not run — the **2** `order_items` rows carrying a note still carry it, 4 push devices still active, 72 orders, 2 addresses, all unchanged. **Grants moved exactly as intended:** `anon` INSERT/UPDATE/DELETE on the eleven catalog tables went **33 → 0**, while `anon` SELECT is untouched at **9** tables — the signed-out menu still reads. Revoking those could not break push registration, verified first: both `register_push_device` and `deactivate_push_device` are `SECURITY DEFINER` and **neither is executable by `anon`**, so a table-level grant was never on that path. Mutable `search_path` functions **0 → 2** pinned. **THE CUSTOMER COLUMN CONTRACT DID NOT MOVE, which is the regression review caught in this file's first version:** `authenticated` still **cannot** select `orders.coupon_code` (nor `customer_name`, `customer_phone`, `customer_id`). The admin aggregate is reachable by `authenticated` and **not** by `anon`, and is gated on `is_admin()` — role **and** AAL2. **Moyasar re-verified absent:** 0 `%moyasar%` functions. Live history **138 → 139**. **No deploy implied** — two bodies changed under unchanged signatures, one function is new. **Version NOT aligned** — live carries the apply-time stamp `20260914104107` (§9-D). **TWO repository files remain unapplied: Moyasar (frozen on purpose) and `20260920120000_promo_disclosure_hardening`.** |
| 95 | 20260920120000 | promo_disclosure_hardening | `45f8ee28461f` | 20260914105232 | promo_disclosure_hardening | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-14 10:52:32 UTC** on explicit owner approval ("apply 20260920120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Audit finding 2.9: `validate_coupon` and `compute_campaign_discount` described a promotion the caller cannot use. Merged in PR #375 as squash `d6eb639`; §9-B.7: the merged copy was re-hashed and matched `45f8ee28461f3dbe490109e9657efff630bf5df8b67cc315b66c53a7281fa966` exactly (365 lines / 18 898 bytes). **MONEY PATH UNTOUCHED:** `place_order` `bfd3f1f423e61c850ab6101e37431799`, `compute_order_snapshot` `ca276a84424e403a98d34860817f815c`, identical before and after — and this is the apply where that needed proving rather than asserting, because **both money-path functions CALL `validate_coupon`**. **THE CONSUMPTION CONTRACT WAS MEASURED, NOT TAKEN FROM THE HEADER.** Both call it as `select * into v_coupon from public.validate_coupon(...)`, binding the whole row — so the RETURN SIGNATURE is load-bearing. A regex over both live bodies enumerated every `v_coupon.<field>` reference and found exactly **`discount_amount`, `message`, `valid`** in each, and **neither reads `type` nor `value`** — the two fields this migration nulls on refusal. The signature is unchanged after the apply (`TABLE(valid boolean, code text, type coupon_type, value numeric, discount_amount numeric, message text)`), so the `select *` binding still resolves. **Both pre-images matched live BEFORE the derivation was trusted:** `validate_coupon` `51d3805e52ddf0bda03cce4b980db4bf` / 1 764 chars and `compute_campaign_discount` `4d8a5cf3ff954653baf1ae51847c4b9c` / 4 411 chars, each identical to the body extracted from the only migration that has ever defined it. **Fidelity on both bodies**, against hashes **pre-computed from the merged file before sending**, both byte-identical: `validate_coupon` `0e9c1d0f364ff93a58f062d664e83ce9` (2 196 chars), `compute_campaign_discount` `ae56104124a9670c238febe5d9502e0d` (4 670). **THE SECURITY PROPERTY WAS PROVEN LIVE AGAINST THE REAL CODES, which is better evidence than the migration's own fixture probe.** `validate_coupon` is `stable`, so it was simply called read-only. Production holds exactly two coupons, **`SPICY15` and `RIYADH10`, both `is_active = false`, both `usage_count = 0`** — so both are precisely the "exists but switched off" case the change is about. All three of `SPICY15`, `RIYADH10` and a code that has never existed now return **byte-identical** answers: `valid=false`, `type=null`, `value=null`, `discount_amount=0`, `message='Coupon not found'`. Lowercase input normalises to the same answer; an empty string still answers `'No code supplied'`. The `code` field echoes the caller's own normalised input, which is not a disclosure. **THIS IS A REAL, CUSTOMER-VISIBLE COPY CHANGE, and it is stated rather than buried:** a customer typing `SPICY15` today was told *"Coupon is inactive"* and is now told *"Coupon not found"*. Both are refusals; the new one simply stops confirming that an unlaunched code exists. **The migration's own fixture probe rolled back, verified independently:** 0 rows matching `ZZPROMO%` survive in `coupons`. `compute_campaign_discount` could only be driven as far as its `auth.uid()` gate from a migration, and that limitation is recorded in the file itself rather than glossed; its refusal branches are covered by `supabase/tests/promo_disclosure_test.sql`. **Grants preserved exactly:** `anon` **cannot** execute either function, `authenticated` can — the boundary the whole design rests on, re-measured after the apply. **Data untouched:** 2 coupons, 0 campaigns, 72 orders. Moyasar re-verified absent. Live history **139 → 140**. **No deploy implied** — both signatures unchanged, and both clients type the coupon result without `type` or `value`. **Version NOT aligned** — live carries the apply-time stamp `20260914105232` (§9-D). **ONE repository file now remains unapplied: `20260824100000_moyasar_payment_provider.sql`, frozen under §6. THAT IS THE DANGEROUS SHAPE** — "apply the outstanding migrations" now reads like a no-op and is the one instruction that would break the payment freeze, because there is no other file it could mean. |
| 96 | 20260922120000 | orders_comp_columns_customer_grant | `05878e9c1944` | 20260916114130 | orders_comp_columns_customer_grant | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-16 11:41:30 UTC** on explicit owner approval ("apply 20260922120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. **IT FIXED A LIVE CUSTOMER-FACING OUTAGE**: every "My Orders" list and every post-order receipt had been failing since 2026-08-26 on every channel whose client was built after that date, because `authenticated` holds COLUMN-LEVEL select grants on `public.orders` and `20260826100000_comp_order_totals.sql` added `is_comped` and `comp_discount_amount` without granting them, while #269 added both to the client read contract the same day — and PostgREST refuses the WHOLE query when one column is unreadable. Merged in PR #391 as squash `ad52d22`; §9-B.7: the merged copy was re-hashed from the default branch and matched exactly (sha256 `05878e9c194490a414ce93801241a4b0a301292267bf44983c865ddedb303988`, 125 lines / 6 004 bytes) before anything was sent. **THE DEFECT WAS CONFIRMED STILL PRESENT IN THE LIVE GRANT IMMEDIATELY BEFORE THE APPLY**, so this was not a no-op dressed as one: `authenticated` could select neither comp column and held **25** select grants on `orders`. **MONEY PATH UNTOUCHED:** `place_order` `bfd3f1f423e61c850ab6101e37431799`, `compute_order_snapshot` `ca276a84424e403a98d34860817f815c`, identical before and after — this migration redefines no function at all. **Grants moved exactly as intended: 25 → 27**, the two comp columns and nothing else. **EVERY BOUNDARY HELD, re-measured after the apply:** `anon` still refused on both columns; `authenticated` still refused `coupon_code`, `customer_phone` and `order_number`; **no table-wide SELECT** for `authenticated` (the privilege whose absence is what makes the column allowlist meaningful); RLS still enabled on `orders`, so a column grant cannot bypass `orders_select_own_or_staff`. **ROW 86'S LESSON APPLIED — a clean apply proves the text was stored, not that the query runs.** The **exact 27-column list the client sends** (`CUSTOMER_ORDER_SELECT`) was executed as `authenticated` and **succeeds**; so do the nested `order_items` and `order_item_modifiers` embeds. Both leak checks ran in the SAME probe and still refuse — `coupon_code` as `authenticated` → **42501**, `is_comped` as `anon` → **42501** — with outcomes read back as VALUES rather than notices (row 90). **APPLYING IT CHANGED NO DATA:** 73 orders, 5 comped, 12 profiles, identical before and after. **§15 WAS HONOURED RATHER THAN ASSUMED:** the apply instruction arrived while #391 was still open and blocked on an unresolved review thread, and nothing was sent until the merge actually landed and the file was confirmed present on the default branch. **A CONVENTION DEVIATION WAS TESTED RATHER THAN GAMBLED ON:** this file carries explicit `begin;`/`commit;`, which no previously-applied migration here does, so the nested-transaction behaviour was probed harmlessly first — both execute cleanly — allowing the **exact merged bytes** to be sent without editing them for transport, which is what keeps the applied text equal to the repository text. **Moyasar re-verified absent:** 0 `%moyasar%` functions, 0 history rows. Live history **140 → 141**. **No deploy implied** — no function was redefined, and the fix reaches every channel (web and both binaries) the moment it applies. **Version NOT aligned** — live carries the apply-time stamp `20260916114130` (§9-D). **ONE repository file remains unapplied: `20260824100000_moyasar_payment_provider.sql`, frozen under §6. THAT IS THE DANGEROUS SHAPE** — name the target by version. |
| 97 | 20260923120000 | branch_variant_availability | `a3440839b78c` | 20260917122329 | branch_variant_availability | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-17 12:23:29 UTC** on explicit owner approval ("apply 20260923120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Per-branch price-tier availability: the `branch_variant_availability` table, `set_variant_snooze` / `clear_variant_snooze`, the audit-event emitter, and the sweeper arm that reopens a tier whose restore timer has run out. §9-B.7: the merged copy was re-hashed from the default branch (sha256 `a3440839b78c34fb4e309a32c4da842e2e3615d8fdc6dfc21789279ddca8d967`, 622 lines / 27 922 bytes) and matched the recorded value before anything was sent. **MONEY PATH UNTOUCHED AT THIS STEP** — `place_order` `bfd3f1f423e61c850ab6101e37431799` and `compute_order_snapshot` `ca276a84424e403a98d34860817f815c`, identical before and after; row 98 is the one that moves them. **APPLYING IT CLOSED NOTHING:** the table was created EMPTY and still holds 0 rows, and 76 orders, 61 products, 147 variants (144 active), 40 branches, 3 product closures, 0 option closures, 10 audit events and 10 cron jobs are all unchanged. **All six function bodies byte-identical** against hashes pre-computed from the merged file: `normalize_variant_availability` `317e2bdd…`, `emit_variant_availability_event` `5c45017e…`, `signal_variant_availability_change` `dd7f73e7…`, `set_variant_snooze` `4fbd4518…`, `clear_variant_snooze` `c14ba219…`, `branch_availability_sweep` `0872a568…`. Grants as designed: `anon` SELECT only, `authenticated` SELECT/INSERT/UPDATE/DELETE with RLS deciding; 12/12 audit columns present, 5/5 helper signatures resolve. **Both RPCs were CALLED** (row 86's lesson) and refused at their gate — `42501 :: Not authorized to change availability for this branch` — with the outcome read back as a VALUE rather than a notice. **That proves them only as far as the gate, and it is stated rather than glossed:** driving deeper would close a real tier at a real branch. **The redefined sweeper has since RUN in Production** — 2 scheduled runs after the apply, both `success`, 0 variants reopened, 45 ms slowest — which is execution evidence the apply itself could not give. **The 14-day retention prune survived the sweeper's redefinition, corroborated arithmetically rather than by reading:** `branch_availability_runs` holds exactly 20 160 rows = 14 days × 1440 minutes. Moyasar re-verified absent (0 functions, 0 history rows). |
| 98 | 20260924120000 | place_order_variant_availability | `53c433d9cf82` | 20260917123545 | place_order_variant_availability | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-17 12:35:45 UTC** on explicit owner approval ("do the required migrations", given against a list naming each file by version), via MCP `apply_migration`, **one call, target named explicitly**. **THIS IS THE MONEY-PATH STEP**: `place_order` and `compute_order_snapshot` now refuse a closed price tier, so the server is the authority and no client can talk its way past it. §9-B.7: merged copy re-hashed (sha256 `53c433d9cf82687e9f592630f44f17bc30663cae86cd99d5feb96e02c9ba2f48`, 1 110 lines / 55 033 bytes) and matched before sending. **THE PRE-IMAGES WERE PROVEN AGAINST LIVE BEFORE THE DERIVATION WAS TRUSTED** (rows 92 and 95's lesson): the file derives both bodies from the running ones, so the pre-image was reconstructed by removing the 1 461-character guard block and hashed against live — `place_order` `1c854febfa239dc93ee594e704fa18f1` / 24 827 chars and `compute_order_snapshot` `52490fe4d9b692c4b8631a28977c3d73` / 15 398 chars, **both matching exactly**, which bounds the change to precisely the intended region. Both resulting bodies **byte-identical** to the merged file: `place_order` `33468a7638e052d37970db54b4b1ec79` / 26 288 chars, `compute_order_snapshot` `ca2c2a1c3a24809d16c45eb95aaa9aa1` / 16 859 chars. **THE MONEY-PATH LEDGER PAIR MOVED, AND THAT IS THE INTENDED EFFECT OF THE WORK RATHER THAN AN ANOMALY** — record the new pair: `place_order` `bfd3f1f423e61c850ab6101e37431799` → **`12b6816d256c29b76edf947ae1a7ea77`**, `compute_order_snapshot` `ca276a84424e403a98d34860817f815c` → **`22e2d42935459e7bf93abb2941b56325`**. **APPLYING IT REFUSED NOTHING:** `branch_variant_availability` is empty, so no tier is closed and the new guard cannot fire; orders unchanged at 76. **NOT CALLED live** — `place_order` writes a real order and `orders` carries 12 triggers including POS-sync enrolment, so a probe would create a kitchen ticket and burn an `SM-2026-…` sequence number (the correction in the status block for `20260921120000`, above, which row 93 now also quotes). The paths are proven on the local chain harness instead. Moyasar re-verified absent. |
| 99 | 20260925120000 | health_card_variant_coverage | `65dabf4f5096` | 20260917124256 | health_card_variant_coverage | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-17 12:42:56 UTC** on explicit owner approval, via MCP `apply_migration`, **one call, target named explicitly**. **A MONITOR THAT ENUMERATES ITS SUBJECTS BY NAME IS CORRECT UNTIL A SUBJECT IS ADDED, AND THEN SILENTLY WRONG** — `operations_health_snapshot_internal` named the availability tables in three places, so a tier whose restore timer ran out and was never honoured would have read `idle`, the fail-quiet warm-up, with no alert at all. Same defect class as row 72. §9-B.7: merged copy re-hashed (sha256 `65dabf4f5096b985b2c0130589e39eabfcce54e1cf364d348fbc2850f5a7ca3a`, 1 735 lines / 82 365 bytes) and matched before sending. Both pre-images verified against live first, each with exactly one overload (cardinality checked BEFORE the body was read): `operations_health_snapshot_internal` `3f2f145ca1283e5ff8040a0b2b01ce81` / 46 688 chars, `operations_alerts_derive_pre_stranded` `19177f263090d96500a571a4bf6a1dd4` / 18 002 chars. Both new bodies **byte-identical** to hashes pre-computed from the merged file: `10265270ab70597cadc5e84134384051` / 47 919 chars and `dabd46192e37eaa69c5cfd2a765f6cbf` / 18 094 chars. **New ledger-basis pair for these two functions:** `operations_health_snapshot_internal` `aefe82538f13bc2d6fbf04d3f620506b` → **`47c7553a3acaf437f6d0dd30d8a760c6`**, `operations_alerts_derive_pre_stranded` `662ee646ea4ea9e89ff64203bcb542ee` → **`bc00fff87658de5f6d5321c6745744d9`**. **A HASH THAT LOOKED LIKE A MISMATCH WAS A MISREAD OF THE FILE'S OWN HEADER, WHICH IS WORTH RECORDING BECAUSE THE PREVIOUS THREE TRAPS OF THIS SHAPE WERE MEASUREMENT ERRORS AND THIS ONE IS NOT.** The header lists `aefe8253…` / `662ee646…` under "Ledger basis … which WILL move on apply" — those are the **pre-apply** values, not predictions of the post-apply ones, and reading them as predictions makes a correct apply look wrong. It was settled by reconstruction rather than by argument: both bodies were extracted from `20260820160000` and from the merged file, combined with the live prologue, and hashed — reproducing `662ee646…` / `aefe8253…` for the pre-images and `bc00fff8…` / `47c7553a…` for the posts, with `pg_get_functiondef` lengths 18 296 and 48 102 matching live exactly. **Read a header's hashes for WHICH SIDE OF THE APPLY they describe before calling a mismatch.** **MONEY PATH UNCHANGED** at `12b6816d…` / `22e2d429…`. **It was CALLED afterwards, independently of its own verification block** (row 86's lesson, and the specific reason mutation 12 exists): the `branch_availability` system reads **`healthy`** with `closed_sizes: 0`, `overdue_restores: 0` and **`safe_error_code: null`** — so the availability block's `exception when others` did not fire, which is the quiet failure a source-level assertion cannot see, because a `plpgsql` body is not name-resolved at creation. The sweeper then ran at 12:48 UTC and succeeded against the new definition. Moyasar re-verified absent. |
| 100 | 20260926120000 | variant_closing_flag | `01a4c9ac95cf` | 20260917124937 | variant_closing_flag | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-17 12:49:37 UTC** on explicit owner approval, via MCP `apply_migration`, **one call, target named explicitly**. Adds `app_settings.variant_closing_enabled`, defaulting FALSE, which hides the branch console's per-size controls. It exists because the console deploys on merge while the customer app reaches a customer only in the next EAS build, and a build that does not understand a closed tier shows a **generic error at the payment step** — `failureMessage` returns a translated KEY rather than the server's sentence. §9-B.7: merged copy re-hashed (sha256 `01a4c9ac95cf5b88dc3c70738feb2c02e15b3dc56fbb127fdc271d9f51d585f0`, 135 lines / 7 622 bytes) and matched before sending. **APPLYING IT CHANGED NOTHING, WHICH IS THE WHOLE POINT** — contrast row 82, where the default was TRUE and applying the migration WAS the behaviour change. Live value **false**, column NOT NULL, default `false`, `app_settings` 34 → 35 columns, still 1 row; money path unchanged at `12b6816d…` / `22e2d429…`; **0 functions anywhere in `public` mention the flag**, so server-side refusal stays unconditional; orders 76; `branch_variant_availability` still 0 rows. **THE COLUMN-GRANT TRAP WAS CHECKED BY OUTCOME, NOT BY PREDICATE, BECAUSE THAT IS THE DISTINCTION ROW 96 TURNED ON.** `orders.is_comped` broke every My Orders list for three weeks because a new column landed on a table whose client grants are COLUMN-scoped. `app_settings` grants are TABLE-level — measured live before the apply in `information_schema.table_privileges` (SELECT for `anon` and `authenticated`, UPDATE for `authenticated`) — so a new column is covered automatically. Afterwards, rather than trusting `has_column_privilege`, the client-shaped read was actually performed under both roles: `set local role anon; select * from public.app_settings` **returns its row** instead of raising, and `anon` reads the new column directly as `false`; same under `authenticated`. **APPLIED IS NOT ENABLED.** Turning the flag on is a separate §5 decision that must follow the EAS build carrying the customer half — `docs/OWNER_ACTIONS.md` §40. Moyasar re-verified absent. |
| 101 | 20260927120000 | admin_push_subscriptions | `26046da81644` | 20260920050434 | admin_push_subscriptions | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-20 05:04:34 UTC** on explicit owner approval ("apply 20260927120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Step 2 of the admin closure-notification work: `admin_push_subscriptions`, the nullable `app_settings.admin_push_vapid_public_key` column, and three `is_admin()`-gated RPCs. §9-B.7: the merged copy was re-hashed from the default branch (sha256 `26046da81644271606438f814e18f56fe8bf02f9f25a318f4df926b0774e2b73`, 400 lines / 18 474 bytes) and matched the recorded value before anything was sent. **THIS IS THE SECOND ATTEMPT, AND THE FIRST ONE FAILING IS THE MOST USEFUL THING IN THIS ROW.** On 2026-09-19 the same file — then `9861df21…` / 365 lines — was approved, hashed correctly, had every live precondition verified, and was **REFUSED BY ITS OWN ASSERTION 5.5**: `anon can execute save_admin_push_subscription(text,text,text,text,text), which must never be true`. Nothing landed (the apply is transactional; history stayed at 145 / `20260917124937`, verified immediately afterwards rather than assumed). The cause: `revoke all on function … from public` does **not** remove `anon`'s grant, because this project's `pg_default_acl` grants EXECUTE on new functions in `public` to `anon`, `authenticated` and `service_role` **directly**. 85 of the 89 `revoke all on function` statements in this tree already said `public, anon`; these three were the outlier, and `20260729091000_caller_can_read_order_anon_revoke` exists solely because the identical mistake was made once before. Corrected in PR #400 as squash `182f670`. **A HARNESS THAT IS STRICTER THAN PRODUCTION IS NOT THE SAFE DIRECTION.** `.github/sql-ci/bootstrap.sql` modelled default privileges for TABLES only, so on the local chain `from public` and `from public, anon` were indistinguishable and every CI check was green on a file that could not apply. It now models functions and sequences too, read live from `pg_default_acl` — proven rather than asserted: with the original `from public` restored the chain fails at file 141 with the exact Production message, and was green before the change. Widening it required correcting 8 of the 13 `"svc"` expectations in `operations_alerts_digest_test.sql`, which had never described Production (measured live: all 13 are `svc=true`) and passed only because the harness was stricter. **THE GRANT FIX WAS VERIFIED ON BOTH HALVES, because removing `authenticated` as well would apply cleanly and ship a feature that cannot work:** all three RPCs now read `anon` **NO**, `authenticated` **YES**, `service_role` **YES**. **MONEY PATH UNTOUCHED** — `place_order` `12b6816d256c29b76edf947ae1a7ea77` and `compute_order_snapshot` `22e2d42935459e7bf93abb2941b56325`, identical before and after, each with exactly one overload (cardinality checked BEFORE the body was read); the file itself refuses to apply unless both still hash those values. **All three bodies byte-identical** against hashes pre-computed from the merged file: `save_admin_push_subscription` `7484f213f168257d40d773a1d1134836` / 1 376 chars, `delete_admin_push_subscription` `9240758de77959fc3e73955bb244e5ec` / 343, `admin_push_state` `37ae19fdb910ac8e804faf98b00e6b44` / 910. **APPLYING IT SUBSCRIBED NOBODY:** `admin_push_subscriptions` 0 rows, the VAPID column present and **NULL**, so no key pair exists and even a subscribed admin could not be sent to; `admin_push_outbox` absent, which is correct — it belongs to `20260928120000`. **The table is CLOSED, re-measured as an outcome rather than trusted to the `revoke`:** RLS enabled, **zero** policies, **zero** privileges for `anon` or `authenticated`. **ROW 86’S LESSON APPLIED — a clean apply proves storage, not execution.** All three were **called** and their outcomes read back as VALUES rather than notices (row 90): `42501 :: Only admins may subscribe to closure notifications`, `42501 :: Only admins may manage closure notifications`, `42501 :: Only admins may read closure notification state`. The probe ran inside a transaction aborted by a `RAISE` and the table was confirmed still empty afterwards. That proves them only as far as their gate, which is stated rather than glossed — driving deeper needs an admin session at AAL2. **THE TWO PUSH CHANNELS STAYED APART, measured on both sides:** `push_devices` unchanged at 5 rows / 5 active, and **0** functions mentioning `admin_push` reference `push_devices` — the property assertion 5.9 exists to enforce. Moyasar re-verified absent (0 functions, 0 history rows, `provider_name` still `tap`, still disabled). Live history **145 → 146**. **No deploy implied.** **Version NOT aligned** — live carries the apply-time stamp `20260920050434` (§9-D). **TWO repository files remain unapplied: `20260824100000_moyasar_payment_provider.sql`, frozen under §6, and `20260928120000_admin_push_closure_notifications.sql`, written and awaiting approval. Moyasar still sorts ahead of everything, so a bulk apply takes the frozen payment file FIRST — name the target by version.** |
| 102 | 20260928120000 | admin_push_closure_notifications | `e3e265e484fd` | 20260920061858 | admin_push_closure_notifications | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-09-20 06:18:58 UTC** on explicit owner approval ("apply 20260928120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Step 4 and the LAST of the admin closure-notification work: `app_settings.admin_push_enabled`, the `admin_push_outbox` queue, two bilingual copy composers, an enqueue trigger on each of the two closure audit tables, claim/finalize RPCs, an HMAC signature verifier, a pg_cron driver and its job. §9-B.7: the merged copy was re-hashed from the default branch (sha256 `e3e265e484fd50d0cee51fa45dcd07692ce9a33db53171a0c3504e38fb962068`, 983 lines / 45 326 bytes) and matched the recorded value before anything was sent. **APPLYING IT QUEUED NOTHING AND SENT NOTHING:** `admin_push_outbox` 0 rows, `admin_push_subscriptions` 0, `push_devices` unchanged at 5 customer rows, orders unchanged at 76, `admin_push_enabled` true. **MONEY PATH UNTOUCHED** — `place_order` `12b6816d256c29b76edf947ae1a7ea77` and `compute_order_snapshot` `22e2d42935459e7bf93abb2941b56325`, identical before and after, and the file REFUSES TO APPLY unless both still hash those values, with cardinality asserted first and `is distinct from` used so a NULL cannot pass as a clean check (row 90). Moyasar re-verified absent. **A 45 KB HAND-TRANSCRIPTION, CHECKED THE ONLY WAY THAT COULD HAVE CAUGHT IT.** `apply_migration` takes SQL inline, and this file carries Arabic notification copy where one wrong character would be invisible in the apply output — every other signal (the apply result, all ten self-verification assertions, the cron ticks) would have looked identical. So **all ten function bodies were hashed against values PRE-COMPUTED from the merged file before sending**, and all ten came back byte-identical with one overload each: `admin_push_duration_ar` `8e9fc83c…` / 294, `admin_push_duration_en` `6929584d…` / 187, `admin_push_availability_copy` `64866289…` / 1 953, `admin_push_delivery_copy` `918cccf9…` / 596, `admin_push_enqueue_availability` `cacce9f3…` / 1 403, `admin_push_enqueue_delivery` `b38c09f0…` / 1 164, `claim_admin_push_notifications` `6c31c22d…` / 1 614, `finalize_admin_push_notification` `a68b2df8…` / 1 753, `verify_admin_push_dispatch_signature` `5e188b6e…` / 1 407, `invoke_admin_push_dispatch` `84dca6f7…` / 4 362. **What that does NOT cover is stated rather than glossed:** comments OUTSIDE function bodies were trimmed for transport, so the applied text is not byte-identical to the repository file even though every stored body is. Cosmetic, since `prosrc` is what executes, but the same class of deviation recorded for the `admin-push-dispatch` bundle. **ROW 86’S LESSON APPLIED — and here the driver proved itself twice over.** `invoke_admin_push_dispatch()` was CALLED and returned **NULL**, the empty-queue gate taken before any Vault read or HTTP request, with the outbox confirmed still empty afterwards. Better than that, it is RUNNING: cron job 11 (`* * * * *`, active, jobs 10 → 11) had ticked twice within two minutes, both `succeeded`, in **15 ms** and **5 ms**. **BOTH VAULT SECRETS EXIST.** `admin_push_dispatch_secret` was generated by `gen_random_bytes` inside the apply transaction and written straight to Vault, so it never crossed the wire — the §28 method, performed by the migration rather than by hand. `admin_push_dispatch_project_url` was COPIED from `operations_alert_dispatch_project_url`, whose presence was verified BEFORE the apply rather than discovered after, so `docs/OWNER_ACTIONS.md` §41.7’s "did the project URL copy?" check is already answered and the driver will not hold notices for an incomplete Vault. **THE TWO PUSH CHANNELS STAYED APART, enforced rather than intended:** assertion 10.8 fails the apply if any `%admin_push%` function references `push_devices` or `promos_enabled`, and it uses `%admin_push%` rather than a prefix match precisely so the `claim_`/`finalize_`/`invoke_` functions are not exempted — the claim RPC being the natural place for a later "also notify the customer". **NO CLOSURE PATH WAS TOUCHED:** assertion 10.5 enumerates the five closure RPCs and fails if any is missing or mentions `admin_push`. **DEPLOY IMPLIED: one, and it was already done** — `admin-push-dispatch` v1 shipped 2026-09-20 with the queue-drain mode (ledger note in `docs/ADMIN_PUSH_NOTIFICATIONS.md`), so the queue has a worker from the moment this applied. Live history **146 → 147**. **Version NOT aligned** — live carries the apply-time stamp `20260920061858` (§9-D). **THE OUTSTANDING SET IS BACK TO ONE: `20260824100000_moyasar_payment_provider.sql`, frozen under §6. THAT IS THE DANGEROUS SHAPE** — "apply the outstanding migrations" now has exactly one referent and it is the frozen payment file. Name the target by version. |
| 103 | 20260930120000 | product_variants_guest_read | `fbd5d5bfdfa6` | 20261111045833 | product_variants_guest_read | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-11 04:58:33 UTC** on explicit owner approval (the owner chose "Apply 20260930120000 first", an option that named the target by version and stated it covered that one file, not `20260929120000` and not Moyasar; after two timeouts, "retry the apply"), via MCP `apply_migration`, **one call landed, target named explicitly**. The database half of guest browsing (App Store 5.1.1(v)). It split `product_variants_select_public` — `(is_active OR is_staff())` for anon and authenticated, which refused every signed-out read with 401 because anon cannot execute `is_staff()` — into `product_variants_select_active_public` (`is_active`, anon and authenticated) and `product_variants_select_inactive_staff` (`(NOT is_active) AND is_staff()`, authenticated only). §9-B.7: the merged copy was re-hashed from the default branch (sha256 `fbd5d5bfdfa6be2c99cbfa00d17cce58c5b75e458c0e87ffc3dfed4f7b80d2cd`, 107 lines / 5 317 bytes) before anything was sent and matched. **THE SQL SENT IS THAT FILE BYTE FOR BYTE**, as the session recorded the call — no transport trimming, unlike row 102. **TWO EARLIER ATTEMPTS LANDED NOTHING, verified rather than assumed:** 2026-11-10 16:23 and 2026-11-11 04:37 UTC each timed out after 230 s with the connector's confirmation question unanswered, and a read-only check after each found 147 rows and the legacy policy in place. The third landed in 14 s with the owner watching, and exactly one history row carries the name. **APPLYING IT CHANGED WHAT A GUEST CAN READ AND NOTHING ELSE:** exactly the three intended policies (admin write unchanged); 147 tiers / 144 active before and after; `place_order` `12b6816d…` and `compute_order_snapshot` `22e2d429…` unchanged with one overload each, which the file also asserts before landing; Moyasar absent (0 rows, 0 functions; provider `tap`, disabled); `20260929120000` still unapplied. **THE OUTCOME, measured on the client's path and as the role:** signed out through PostgREST, a ranged count returned `206` with `content-range: 0-0/144` (401 the day before) and inactive tiers returned `[]`; in SQL, `set local role anon` read back `current_user = anon`, 144 visible, 0 inactive. **#424 merged 95 s later (05:00:08 UTC), as its ordering required**, and production `/app` then opened on the order-type chooser for a signed-out visitor with every catalogue read 200. **The gated deploy job was SKIPPED on that merge**, because `DEPLOY_GATE_ENABLED` is not `'true'`; the merge reached production by a path outside this repository's workflows (`docs/DEPLOY.md` §9). No deploy implied. Live history **147 → 148**. **Version NOT aligned** — live carries the apply-time stamp `20261111045833` (§9-D). **THE OUTSTANDING SET IS TWO: Moyasar (frozen, §6) and `20260929120000` (written, awaiting approval). Two is the shape that looks safe and is not** — `20260824100000` still sorts first. Name the target by version. |
| 104 | 20261001120000 | prune_operational_run_history | `da99296b2e7d` | 20261111123050 | prune_operational_run_history | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-11 12:30:50 UTC** on explicit owner approval ("apply 20261001120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Adds `prune_operational_run_history(p_batch integer default 200000)` and the daily job `operational-history-prune` (`10 1 * * *`), which keep pg_cron's run log to 14 days and the two monitor ledgers to 30, plus every row a health reader picks, so the Free-plan database stays under the 500 MB read-only cap. §9-B.7: the merged copy was re-hashed from the default branch (sha256 `da99296b2e7dc8d1c3fa41fce069cb24434918b619eaad5ac4049c1589152f63`, 289 lines / 13 908 bytes) before anything was sent and matched. **THE TEXT THAT LANDED IS THE FILE, PROVEN FROM THE LIVE SIDE — a stronger check than row 103's**, which could only say what the session sent. `supabase_migrations.schema_migrations.statements` holds the SQL the call ran; its single element hashes md5 `c95300da88be698cc6348bffeca6cfe0` over 13 906 characters, which is the md5 of the merged file (13 908 bytes, two `§` of two bytes each). Row 103's stored text was checked against its own file first (`7e653d1b…`, 5 308 characters), which is what showed the column keeps the whole text. The body also matched a hash pre-computed from the file: `prosrc` `43547fcf95681594edc13f4615b84013`, 4 307 characters, one overload. **CLOSED TO CLIENTS, measured as an outcome:** `anon` **NO**, `authenticated` **NO**, `service_role` **YES**; ACL `{postgres=X/postgres,service_role=X/postgres}`, so no `PUBLIC` grant survives. `SECURITY DEFINER`, `search_path = public, pg_temp`, owner `postgres`. Job 12, active, as `postgres`; jobs **11 → 12**. **APPLYING IT DELETED NOTHING.** The file's self-check runs the prune once with a batch of one row inside a subtransaction it rolls back; afterwards each table's oldest row was still present (`cron.job_run_details` run 1, 2026-07-16 17:33 UTC) and every count had only grown, at the normal rate, over the four minutes between reads: 661 548 → 661 568, 34 887 → 34 888, 80 848 → 80 850. Orders 81 before and after. **MONEY PATH UNTOUCHED** — `place_order` `12b6816d…` and `compute_order_snapshot` `22e2d429…`, one overload each, identical before and after; the file also asserts both. Moyasar absent (0 functions, 0 history rows); `20260929120000` still unapplied. **APPLIED IS NOT YET EFFECTIVE:** nothing is pruned before the first run, 01:10 UTC on 2026-11-12. Backlog at the apply: 562 420 run-log rows past 14 days, 59 248 watchdog runs and 25 527 alert runs past 30. At most 200 000 rows leave each table per night, so the two ledgers clear on the first night and the run log on the third. The database is 208 MB; it stops growing once the backlog is gone and does not shrink unless the optional `VACUUM FULL` (§53 step 3) is run. **First run, measured 2026-11-12:** `succeeded` in 14.55 s at 01:10 UTC; run log 661 568 → 465 386 rows, both ledgers cut to 30 days, every job's newest run and newest success kept, alerts evaluator 12.45 s → 7.98 s on average (§53). **Third night, measured 2026-11-14:** all three runs `succeeded` (14.55, 10.46, 8.64 s); run log 99 561 rows, the backlog gone; ledgers at 30 days; every job's newest run and success kept; evaluator 5.32 s on average; database 210 MB, `cron.job_run_details` 125 MB until the optional `VACUUM FULL` (§53 step 3). No deploy implied. Live history **148 → 149**. **Version NOT aligned** — live carries the apply-time stamp `20261111123050` (§9-D). **THE OUTSTANDING SET IS TWO: Moyasar (frozen, §6) and `20260929120000` (written, awaiting approval). Two is the shape that looks safe and is not** — `20260824100000` still sorts first. Name the target by version. |
| 105 | 20261008120000 | admin_loyalty_stats | `97cef0ec765c` | 20261113063843 | admin_loyalty_stats | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-13 06:38:43 UTC** on explicit owner approval ("apply 20261008120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Adds `admin_loyalty_stats()`, an `is_staff()`-gated read-only function returning `{member_count, points_total}` over profiles with role `customer`, for the console's Settings → Loyalty tiles (finding P04#2). §9-B.7: the merged copy was re-hashed from the default branch at `36cbdb4` (sha256 `97cef0ec765cae6d004ba5f7518851d721aff655a2ce1d64383178a8f48c8007`, 176 lines / 8 400 bytes) before anything was sent and matched. **Pre-checks, read-only:** 149 history rows, no row or function named `admin_loyalty_stats`, `is_staff()` one overload, `profiles.role` and `profiles.loyalty_points` present, Moyasar absent. **THE TEXT THAT LANDED IS THE FILE, PROVEN FROM THE LIVE SIDE:** the row's single `statements` element hashes md5 `f85db7a5f18194026ec61ff6ff9d4550` over 8 381 characters, which is the merged file without its final newline. The body also matched a hash pre-computed from the file before sending: `prosrc` `ecfbc513a8b3e7d9d5804e186e0fd158`, 406 characters, one overload. **Grants measured as outcomes:** `anon` **NO**, `authenticated` **YES**, `service_role` **YES**. A separate call as `authenticated` with no identity raised `42501 :: Only staff may read loyalty stats`, read back as the error value. **Writes nothing and widens nothing:** no table, policy or existing function changed; the figures are visible only to callers `profiles_select_own_or_staff` already lets read every profile. **MONEY PATH UNTOUCHED** — `place_order` `12b6816d…` and `compute_order_snapshot` `22e2d429…`, one overload each, identical before and after; the file also asserts both. Moyasar absent (0 functions, 0 history rows). No deploy implied. Live history **149 → 150**. **Version NOT aligned** — live carries the apply-time stamp `20261113063843` (§9-D). Reconciled by name against the default branch: 152 files = 142 applied + 2 superseded (rows 8-9) + 8 unapplied. **THE OUTSTANDING SET IS EIGHT** (`20260824100000`, `20260929120000`, `20261002120000`, `20261003120000`, `20261004120000`, `20261005120000`, `20261006120000`, `20261007120000`). `20260824100000` still sorts first. Name the target by version. |
| 106 | 20261009120000 | admin_lazywait_sync_monitor | `c4d789b31171` | 20261113090236 | admin_lazywait_sync_monitor | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-13 09:02:36 UTC** on explicit owner approval ("Apply them", answering a message that named exactly `20261009120000` and `20261010120000` by version), via MCP `apply_migration`, **one call for this file**. Adds `admin_lazywait_sync_monitor(p_limit)`, `is_staff()`-gated: the newest orders needing a POS sync, twelve sync columns, no customer field, plus `pos_sync_deadline_at`. sha256 `c4d789b3117181d0bbe3a38627270114a6c8112daf87f2616eccc5f5d18c3fcb`, 208 lines / 10 176 bytes. §9-B.7: the merged copy was re-hashed from the default branch at `d27916d` before anything was sent and matched. **Pre-checks, read-only:** 150 history rows, no row or function under either name, Moyasar absent, the money-path pair `12b6816d…` / `22e2d429…`, no `%admin_push%` function touching the customer push channel, `push_devices_admin_select` present. **The text that landed is the file, proven from the live side:** `statements` hashes md5 `1b00c120668ddd37fb697775d36f29b3` over 10 171 characters, the merged file without its final newline; `prosrc` `798937b02f4537132765449281d57b67`, 814 characters, one overload, both computed from the file before sending. **Grants as outcomes:** `anon` NO, `authenticated` YES; a separate call as `authenticated` with no identity raised `42501 :: Only staff may read the Lazywait sync monitor`. **Writes nothing:** 81 orders unchanged. **MONEY PATH UNTOUCHED.** Moyasar absent. No deploy implied; the console half is #462. Live history **150 → 151**. **Version NOT aligned** (§9-D). |
| 107 | 20261010120000 | customer_push_device_counts | `938826a1082b` | 20261113090320 | customer_push_device_counts | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-13 09:03:20 UTC**, the second file of the same approval, **one call for this file**, sent after row 106 was verified. Adds `customer_push_device_counts()`, `is_admin()`-gated: active devices and active devices with offers on; no row, no token. sha256 `938826a1082bcec77913eb737373ed929ce22a3c961029913cdfbff161fdbbfe`, 190 lines / 9 159 bytes. **Stored text proven from the live side:** `statements` md5 `d1f77ede13822dd7703c53be2687cd1d` over 9 152 characters; `prosrc` `03cd847775676db32160732cd5152cc1`, 444 characters, one overload, both pre-computed. **Grants as outcomes:** `anon` NO, `authenticated` YES; a call as `authenticated` with no identity raised `42501 :: Only admins may read push device counts`. **Writes nothing and changes no audience:** 5 push devices unchanged, `push_devices_admin_select` still present (dropped later by `20261011120000`, after #462 deploys). **MONEY PATH UNTOUCHED.** Moyasar absent. No deploy implied. Live history **151 → 152**. **Version NOT aligned** (§9-D). **THE OUTSTANDING SET IS EIGHT** again (`20260824100000`, `20260929120000`, `20261002120000`, `20261003120000`, `20261004120000`, `20261005120000`, `20261006120000`, `20261007120000`). Name the target by version. |
| 108 | 20261011120000 | drop_push_devices_admin_select | `866f24b1c546` | 20261113125440 | drop_push_devices_admin_select | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-13 12:54:40 UTC** on explicit owner approval ("apply 20261011120000" — the target named by version), via MCP `apply_migration`, **one call landed, target named explicitly**. Drops `push_devices_admin_select`, so no administrator session can read a customer's Expo push token; Push Tools reads its two counts through `customer_push_device_counts()` (row 107). §9-B.7: the merged copy was re-hashed from the default branch at `7a79841` (sha256 `866f24b1c54613a2d847e0cbbe696a8851fe4747540322886646f35e6b2d85fe`, 121 lines / 6 014 bytes) and matched. **§53's ordering held, verified rather than assumed:** the console bundle production serves carries release `7a79841` (#462's merge) and calls both new RPCs. **SEVEN EARLIER ATTEMPTS LANDED NOTHING:** each timed out after 230 s with the connector's confirmation question unanswered, and a read-only check after each found 152 rows and the policy present. **Pre-checks, read-only:** 152 rows, the policy present, `customer_push_device_counts` one overload, money-path pair `12b6816d…` / `22e2d429…`, Moyasar 0 rows. **The text that landed is the file, proven from the live side:** `statements` hashes md5 `3810ae2cd9db30a6c0a7c3b5d6d7d539` over 6 010 characters, computed from the merged file before sending. **THE OUTCOME, measured as the role:** inside a transaction, as `authenticated` with an AAL2 administrator's claims (`is_admin()` true), `push_devices` returned **0** rows while `customer_push_device_counts()` returned `{active_devices: 5, promo_opt_ins: 2}`, equal to a direct count. Only `push_devices_select_own` remains; RLS on. **Writes nothing:** 5 devices, 5 active, 2 with offers on, unchanged. **MONEY PATH UNTOUCHED.** Moyasar absent. No deploy implied. Live history **152 → 153**. **Version NOT aligned** (§9-D). |
| 109 | 20260929120000 | db_advisor_hardening | `24ed77fdce59` | 20261113125702 | db_advisor_hardening | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-13 12:57:02 UTC** on explicit owner approval (the owner chose "Apply 20260929120000", an option naming the file by version), via MCP `apply_migration`, **one call, target named explicitly**. Pins `search_path` on the two admin-push duration helpers, revokes client EXECUTE on the two closure-notification trigger functions, revokes TRUNCATE, TRIGGER and REFERENCES from `anon` and `authenticated` on eleven tables, and scopes `push_devices_select_own` to `authenticated`. §9-B.7: the merged copy was re-hashed (sha256 `24ed77fdce599d45c9507d0bfc864122d54b1411a0fb7b145d9c9b4a33664cf8`, 232 lines / 13 093 bytes) and matched. **Pre-checks, read-only, because the file's assertion (4) covers the WHOLE schema:** exactly the eleven tables it names held client TRUNCATE/TRIGGER/REFERENCES and no other; all four functions one overload each; both triggers enabled; the policy on `{public}`. **The text that landed is the file:** `statements` hashes md5 `eb1da1278915f7dbda7e8a1895c32bb7` over 13 067 characters, the merged file without its final newline (13 092 bytes; the difference is multi-byte characters). **Outcomes:** client TRUNCATE/TRIGGER/REFERENCES grants in `public` **0**; `anon` and `authenticated` cannot execute either trigger function; the policy is `{authenticated}`. **A guest can still read the menu, measured through PostgREST:** `products`, `product_variants`, `categories` and `modifiers` returned `206` and `branches` `200`; `push_devices` returned `[]` to `anon`. **The advisor counts §51 predicts (0011 → 0, 0028 → 1, 0029 → 85) were NOT re-read**: the connector failed before that read was made. **MONEY PATH UNTOUCHED** — the file also asserts it. Moyasar absent. No deploy implied. Live history **153 → 154**. **Version NOT aligned** (§9-D). |
| 110 | 20261002120000 | staff_actor_fk_set_null | `2fb83cfd710b` | 20261113125810 | staff_actor_fk_set_null | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-13 12:58:10 UTC** on explicit owner approval (the owner chose "Apply 20261002120000", naming it by version), via MCP `apply_migration`, **one call, target named explicitly**. Changes four actor foreign keys into `profiles` to `ON DELETE SET NULL` and drops NOT NULL on `branch_delivery_requests.requested_by`, so a staff account with history can be deleted (finding D01#1). §9-B.7: the merged copy was re-hashed (sha256 `2fb83cfd710bf6b38418f0648a8d3d375bb86f460617b6f9f080fbc76fbe5577`, 120 lines / 6 370 bytes) and matched. **Pre-check, read-only, because the file asserts that NO key in `public` blocks deleting a profile:** exactly the four keys it changes were NO ACTION, and no other. **The text that landed is the file:** `statements` hashes md5 `5ccebe79c50bba9494deeb3028ce4e47`, computed from the merged file before sending. **Outcomes:** blocking keys into `profiles` or `auth.users` **0**; `requested_by` nullable. **Writes nothing:** 1 delivery request and 0 reference entries, unchanged. **What is NOT yet shown:** the closing evidence D01 asks for, a console staff **Delete** of an account with history succeeding. **MONEY PATH UNTOUCHED.** Moyasar absent. No deploy implied. Live history **154 → 155**. **Version NOT aligned** (§9-D). Reconciled by name against the default branch: 155 files = 147 applied + 2 superseded (rows 8-9) + 6 unapplied. **THE OUTSTANDING SET IS SIX** (`20260824100000`, `20261003120000`, `20261004120000`, `20261005120000`, `20261006120000`, `20261007120000`). `20260824100000` still sorts first. Name the target by version. |
| 111 | 20261005120000 | server_input_bounds | `1879deaee3bf` | 20261113164301 | server_input_bounds | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-13 16:43:01 UTC** on explicit owner approval ("apply 20261005120000" — the target named by version; the three numbers 50 / 5 / 10 chosen by the owner earlier), via MCP `apply_migration`, **one call landed, target named explicitly**. Bounds a cash order line at 50, adds the verified-phone rule and the 5-open / 10-per-hour limits to `place_customer_order`, adds the profile and address bound triggers, fixes the landmark trim ("villa"), and lets an admin's image delete take effect. §9-B.7: the merged copy was re-hashed (sha256 `1879deaee3bf962245bf7b7b5f37ba07670097d5ab120e9f585d8fe392a4f8f7`, 38 126 bytes) and matched. **The pre-image was checked before a function customers order through was replaced:** live `place_customer_order` was `20260724200000`'s body with one three-line comment trimmed (`prosrc` `7a991706…`, 1 690 characters, reproduced exactly from the file), and `handle_new_user` was byte-identical to `20260827100000` (`78660feb…`). **FOUR EARLIER ATTEMPTS LANDED NOTHING** (one timed out at the connector's confirmation prompt; three were refused by the connector before reaching the database; each settled through PostgREST). **ONE TRANSPORT DEVIATION, measured and harmless:** the file's 14 `\uXXXX` regex escapes (the bidi set) reached the database as the literal characters they name. Five of seven bodies are byte-identical (`place_customer_order` `bf7af92d…` / 4 612, `enforce_profile_text_bounds` `2d4fcdde…`, `enforce_address_bounds` `28bff414…`, `address_description_is_usable` `c03a5fed…`, `profile_name_normalized` `a8c02440…`); `handle_new_user` (`72bea552…` / 910) and `profile_name_has_control_chars` (`245a4e2f…` / 78) and the stored statement (`8eae45f5…` / 38 035 characters) equal the merged file with exactly those escapes decoded, and nothing else. In a PostgreSQL regex the escape and the character are the same character, and that was measured rather than argued: all 12 bidi characters refused, 0 of 8 neighbours refused, an Arabic name accepted, and **0 mismatches** between the live functions and the file's escaped patterns over every probe character. **Outcomes:** `app_settings` reads 5 / 10; both admin delete-scoped storage SELECT policies present; `address_description_is_usable('villa')` true; `anon` cannot execute `place_customer_order`, `authenticated` can. **It changed live ordering:** the 5 customer profiles that are not phone-verified are now refused at checkout; 81 orders unchanged. **MONEY PATH UNTOUCHED** (also asserted by the file). Moyasar absent. No deploy implied. Live history **155 → 156**. **Version NOT aligned** (§9-D). |
| 112 | 20261007120000 | audit_trail | `3da6dbe786b7` | 20261113164626 | audit_trail | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-13 16:46:26 UTC** on explicit owner approval (the owner chose "Audit trail: apply 20261007120000, then deploy push-dispatch and staff-accounts", naming the file by version), via MCP `apply_migration`, **one call, target named explicitly**. Adds `order_status_audit` (every real status change, its actor and source), `notification_log.sent_by` / `.content` (who sent a broadcast and what it said) and `admin_action_audit` (staff password resets and deletions, and edits to products, variants, coupons, categories and settings), both tables append-only. §9-B.7: the merged copy was re-hashed (sha256 `3da6dbe786b7910a493935b1418130477ffd61e5c03b531f576cdba0e1d532f8`, 36 823 bytes) and matched; it carries no `\u` escape, so row 111's transport deviation could not occur. **Pre-checks:** both tables and all four functions absent, `notification_log` holding exactly its one admin-read policy, all five audited tables present, and the two `order_limit_*` columns its `app_settings` allowlist names present (row 111 first). **The text that landed is the file:** `statements` md5 `12b20aad3394bc4c407dcbc1a0f9deba` over 36 820 characters, and all four bodies byte-identical (`audit_order_status_change` `157d9d1a…`, `record_admin_action` `9b3fba64…`, `audit_admin_table_change` `042131b2…`, `audit_rows_are_append_only` `1c0758fa…`), each computed from the merged file before sending. **The file's probe fired every function on temporary tables and rolled back**: 0 rows in either audit table afterwards. **Outcomes:** `record_admin_action` executable by `service_role` only; `anon` cannot read either audit table; 6 audit triggers attached; both `notification_log` columns present (69 rows unchanged). **MONEY PATH UNTOUCHED** (also asserted). Moyasar absent. **DEPLOYS IMPLIED, DONE IN ORDER the same afternoon:** `push-dispatch` v8 → **v9** (16:50:07 UTC, `verify_jwt` false) and `staff-accounts` v4 → **v5** (16:52:11, `verify_jwt` true), each bundle read back from Supabase and byte-identical to the merged source (8 and 7 files), each probed without sending anything (`GET` 405; unauthenticated calls 401). Live history **156 → 157**. **Version NOT aligned** (§9-D). Reconciled by name against the default branch: 155 files = 149 applied + 2 superseded (rows 8-9) + 4 unapplied. **THE OUTSTANDING SET IS FOUR** (`20260824100000`, `20261003120000`, `20261004120000`, `20261006120000`). `20260824100000` still sorts first. Name the target by version. |
| 113 | 20261006120000 | rls_initplan_live_board_order_year | `489d7529bcb2` | 20261113165939 | rls_initplan_live_board_order_year | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-13 16:59:39 UTC** on explicit owner approval ("apply 20261006120000" — the target named by version), via MCP `apply_migration`, **one call, target named explicitly**. Rewrites three own-or-staff SELECT policies so `is_staff()` runs once per statement, gives the console's live board one UNION id set instead of a top-level OR, and numbers orders by the Riyadh year (findings P01#2, P01#3, R06#5). §9-B.7: the merged copy was re-hashed (sha256 `489d7529bcb213b18d64609fd2bbb4bc217b44c274cc8cce1aacc369f53c6c0a`, 565 lines / 29 606 bytes) and matched; it carries no `\u` escape (row 111). **Every precondition the file enforces was read live first:** the three quals in their old form, `admin_list_orders_with_items` and `set_order_number` normalizing to their pre-images (`cb8e6faf…`, `1af36649…`), `Asia/Riyadh` known, `order_number_seq` and the `set_orders_number` trigger present, and the session not staff, so the file's own 42501 check would hold. **The text that landed is the file:** `statements` md5 `a1951fa2ccf2a63960c8e5c1c8ab82db` over 29 599 characters, and both bodies equal the hashes the file itself carries (`7f2f3803…`, `ed203eeb…`). The three quals now end `OR ( SELECT is_staff() AS is_staff))`; `checkout_sessions_select_own` is unchanged; the file asserted every other policy byte-identical. **Nobody sees a different row, measured as the role:** the customer with the most orders saw exactly their own 60 and one profile; an AAL2 administrator saw all 81; the live board returned 81 at `p_limit` 500 and unbounded. The year probe ran on temporary tables with `nextval` replaced, so no order number was used: the newest order is still `SM-2026-000091`. **MONEY PATH UNTOUCHED** (also asserted). Moyasar absent. No deploy implied. Live history **157 → 158**. **Version NOT aligned** (§9-D). Reconciled by name against the default branch: 155 files = 150 applied + 2 superseded (rows 8-9) + 3 unapplied. **THE OUTSTANDING SET IS THREE, ALL THE MOYASAR CHAIN** (`20260824100000`, `20261003120000`, `20261004120000`). Name the target by version. |
| 114 | 20260824100000 | moyasar_payment_provider | `4c0123c91969` | 20261113171942 | moyasar_payment_provider | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-13 17:19:42 UTC** on explicit owner approval (the owner ticked "Apply 20260824100000" in one multi-select that named each of §47.2-47.5), via MCP `apply_migration`, **one call, target named explicitly**. Step 1 of the Moyasar go-live (`OWNER_ACTIONS.md` §47.2): adds `payment_records.provider_checkout_ref` with its partial index, and the provider-generic `begin_payment_attempt` / `begin_session_attempt`. §9-B.7: the merged copy was re-hashed (sha256 `4c0123c91969ee10bc52b2f5221597bb516fc7fabe7f904d3e8b88215e93ef5e`, 274 lines / 14 529 bytes) and matched; it carries no `\u` escape. **Pre-checks, read-only:** history 158, no `moyasar` history row, neither RPC nor the column present, 2 `tap_begin_*` functions, 81 orders, 9 `payment_records`. **The text that landed is the file:** `statements` md5 `c9d35cda7b14fed86cc07d0a7ddfba91` (14 501 characters), computed from the merged file before sending. **Outcomes:** both RPCs `SECURITY DEFINER`, executable by `service_role` only (`anon` and `authenticated` NO); column and index present; 9 `payment_records` and 81 orders unchanged. **MONEY PATH UNTOUCHED.** Live history **158 → 159**. **Version NOT aligned** (§9-D). |
| 115 | 20261003120000 | moyasar_only_payments | `c0fe06f4a45f` | 20261113172609 | moyasar_only_payments | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-13 17:26:09 UTC** on explicit owner approval ("Apply 20261003120000", named by version, in the same multi-select), via MCP `apply_migration`, **one call, target named explicitly**. §47.3, detail in §55. §9-B.7: the merged copy was re-hashed (sha256 `c0fe06f4a45fda3fb67c0b5515c46d137d9c6c6acba983ea4b84e50bd594453f`, 2 299 lines / 112 061 bytes) and matched. **Pre-images read live first:** the three recorded exact pairs (`invoke_payment_refund_processor` `52a3faab…`/`9e31bb04…`, `operations_health_snapshot_internal` `10265270…`/`47c7553a…`, `operations_alerts_render_event` `605c1ada…`/`85d67661…`), `open_order_refund_record` normalized `6925d1a4…`, and `confirm_order_payment` normalized `6a0ae6eb…`, the value its own pre-check requires; no later migration in the tree redefines any of the seven. **The file's own blocks all passed**, including the snapshot CALL (payment card `disabled`) and both rendered labels. **ONE TRANSPORT DEVIATION, measured and harmless (row 111's kind):** of the file's 50 `\uXXXX` escapes, the 40 at or above U+0020 reached the database as the characters they name; the 10 control-character escapes (U+0009-U+000D) arrived as written. The stored statement (`c286b88ed7a96aad40505ab6fa262ce0`, 111 549 characters) and all seven bodies equal the merged file with exactly those escapes decoded and nothing else, each hash reproduced from the file. In an `E''` literal an escape and its character are the same string, and that was measured: the trim set the live snapshot holds is **exactly the 25 intended code points**, in order. The file's own trim-set assertion compared like with like and passed. **Two expected hashes recorded in §55 were stale, and the record, not the database, was wrong:** `begin_session_attempt` `c856cdd3…` (4 509) is the body WITHOUT the 50-item line cap, which #446 added after the table was written; the file's body and the live one are `49fd86c5…` (4 862). `operations_health_snapshot_internal` `1e300b3d…` (49 281) is the escapes-as-written body; live is `2545639f…` (49 181), the same text decoded. The other five match §55 exactly, on both `md5(prosrc)` and `md5(pg_get_functiondef)`. **MONEY PATH UNTOUCHED** (asserted three times by the file). Writes nothing: 9 `payment_records`, 81 orders. Live history **159 → 160**. **Version NOT aligned** (§9-D). |
| 116 | 20261004120000 | drop_tap_payment_rpcs | `c95d950a7a1c` | 20261113174500 | drop_tap_payment_rpcs | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-13 17:45:00 UTC** on explicit owner approval ("Apply 20261004120000", named by version, in the same multi-select), via MCP `apply_migration`, after §47.4. §56. §9-B.7: the merged copy was re-hashed (sha256 `c95d950a7a1cd18401a5c94fc2aba459adfb33a5ebeddbae447b423e42a168ce`, 159 lines / 7 873 bytes) and matched; no `\u` escape. **The deploy came first, and was proven before this was sent:** all seven payment functions deployed 17:29:50-17:38:54 UTC from the default branch at `b17ee00` (`payment-initiate` v9, `-verify` v5, `-webhook` v7, `-return` v9, `-refund` v4, `-test-config` v6, `-admin-test-return` v1; `verify_jwt` as `supabase/config.toml`), every bundle read back from Supabase and byte-identical, 54 files in all, re-checked independently per function; none names a `tap_begin_` function. **THE FIRST ATTEMPT LANDED NOTHING:** the connector's confirmation prompt for a `DROP` expired after two minutes; a read then found history 160 and both functions present. The second landed. **The text that landed is the file:** `statements` md5 `590d76f18f646c33343623658587810a` (7 870 characters). **Outcomes:** `tap_begin_%` functions **0**; both replacements present and `service_role` only; 9 `tap` history rows kept. **MONEY PATH UNTOUCHED** (asserted). Live history **160 → 161**. **Version NOT aligned** (§9-D). Reconciled by name against the default branch: 155 files = 153 applied + 2 superseded (rows 8-9) + **0 unapplied. NOTHING IS OUTSTANDING.** |
| 117 | 20261012120000 | cancelled_orders_guard | `77e4e3a7386a` | 20261114172737 | cancelled_orders_guard | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-14 17:27:37 UTC** on explicit owner approval ("Apply 20261012120000", named by version), via MCP `apply_migration`, **one call, target named explicitly**. §64. §9-B.7: the merged copy was re-hashed (sha256 `77e4e3a7386af77fecf3a7ef206501a76f80c056e4b41b07c77a60c74e40eba7`, 842 lines / 47 152 bytes) and matched; no `\u` escape. All six pre-images matched live before sending; all six stored bodies are byte-identical to hashes pre-computed from the merged file. **Outcomes:** anon executes none of the six; authenticated keeps the resend and `place_customer_order`; no probe row survived. **MONEY PATH UNTOUCHED** (asserted, and re-read). Live history **161 → 162**. **Version NOT aligned** (§9-D). Reconciled by name against the default branch at `de7edbe`: 158 files = 154 applied + 2 superseded (rows 8-9) + **2 unapplied** (`20261013120000`, `20261014120000`). |
| 118 | 20261014120000 | export_my_data_payments | `3eb020d2837a` | 20261117114922 | export_my_data_payments | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-17 11:49:22 UTC** on explicit owner approval ("Apply 20261014120000", named by version), via MCP `apply_migration`, **one call, target named explicitly**. §66, `OWNER_ACTIONS.md` §56. §9-B.7: the merged copy (sha256 `3eb020d2837a48ec4655de5d86d1947345aa024329e1a94b671bd3ab52bb8a8d`, 920 lines / 49 240 bytes) carries no `\u` escape. **The text that landed is the file:** the stored statement is byte-identical to it (md5 `e02c4d2a2bf463afcd4ee48233a9b69d`, 49 240 bytes, equal to `md5sum` of the merged file). **Outcomes:** one `export_my_data` overload, 0 arguments; md5(prosrc) `26eba36676bac42a4c8d7cda09bc6424`, 15 861 characters (md5(pg_get_functiondef) `35981a7c…`); `anon` cannot execute it, `authenticated` can. The file's self-check writes two throwaway `auth.users` rows and aborts them: 16 `auth.users` and 9 `payment_records` before and after. **MONEY PATH UNTOUCHED** (`12b6816d…` / `22e2d429…`, re-read). Live history **162 → 163**. **Version NOT aligned** (§9-D). |
| 119 | 20261013120000 | payment_refund_visibility | `cb2c8d704610` | 20261117114924 | payment_refund_visibility | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-17 11:49:24 UTC** on explicit owner approval ("Apply 20261013120000", named by version), via MCP `apply_migration`, **one call, target named explicitly**, after row 118 was verified. §65, `OWNER_ACTIONS.md` §55. §9-B.7: the merged copy is sha256 `cb2c8d704610d5d4e925562568028ea965c014b320bac69f3f3e0202305bdeb3`, 2 832 lines / 149 646 bytes. **ONE TRANSPORT DEVIATION, the same caveat as row 102:** comment-only lines OUTSIDE function bodies were stripped for transport, so 131 170 bytes were sent and the applied TEXT is not the repository file. The stored statement is 131 107 bytes (md5 `cfbe6fd6d87338301ec4b67154cff764`): exactly the 63 bytes saved by the 20 `\u` escapes at or above U+0020 arriving decoded (row 115's kind; the five control-character escapes arrived as written). **Every stored function body matches the merged file's**, the snapshot in its decoded form. **Outcomes, md5(prosrc) / length:** `claim_order_refund(text, uuid[])` `999471eed604d690da4e61675b89a02e` / 2 151, `service_role` only; `order_integrity_watchdog` `fb4fc4e2bdcee6ec46ced01029269cb0` / 34 998; `operations_health_snapshot_internal` `3847b5f3e18713bb0b322cacf9ce46ab` / 50 621 (the stored form §65 predicts); `list_payments_needing_attention` `9f4ceb05a05dba19169454d7c5dfff91` / 222, `anon` NO, `authenticated` YES; `payments_needing_attention_internal` `6dd733ccc74ef5f7f8888aa817fe7a95` / 4 744, `service_role` only. All equal §65's post-image table. `integration_sync_logs_moyasar_unconfirmed_idx` present; `to_regprocedure('public.claim_order_refund(text)')` is null. 0 open incidents, 0 `order_refunds`, 82 orders. **MONEY PATH UNTOUCHED** (`12b6816d…` / `22e2d429…`). Live history **163 → 164**. **Version NOT aligned** (§9-D). **`payment-refund` was then deployed** on its own approval, after this row was verified: version 4 → **5** at 12:03:44 UTC, ACTIVE, `verify_jwt` false as `supabase/config.toml`, ezbr_sha256 `1aad3d00…` → `380ce300…`; its 8 bundle files, from the default branch at `8aac448`, read back from Supabase byte-identical. The `payment-refund-worker` cron job (`*/5 * * * *`) is still **inactive**, so automated refunds remain off. Reconciled by name against the default branch at `8aac448`: 158 files = 156 applied + 2 superseded (rows 8-9) + **0 unapplied. NOTHING IS OUTSTANDING.** |
| 120 | 20261015120000 | cancelled_order_followups | `133245864b0a` | 20261118045145 | cancelled_order_followups | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-18 04:51:45 UTC** on explicit owner approval ("Apply 20261015120000 and deploy push-dispatch", naming the file by version), via MCP `apply_migration`, **one call, target named explicitly**. §67, `OWNER_ACTIONS.md` §57. §9-B.7: the merged copy (merged in #478 as `0dd6a20`; sha256 `133245864b0a80edeedc3e7d272cb2ccaf42ebcab838367ee2585d268000185b`, 521 lines / 29 041 bytes) was sent verbatim. It carries no `\u` escape, and there was no transport deviation. **THE FIRST ATTEMPT, ON 2026-11-17, LANDED NOTHING:** it was interrupted by a container restart. A read-only check afterwards found history still at 164 and both pre-images in place (`begin_lazywait_create_attempt` `c67adf40dece53accd70637f07fd5ae3` / 1 235, `requeue_lazywait_order` `45d8e8a0d08a1d4f75d4dba84c744452` / 1 869). The second call landed. **Outcomes, md5(prosrc) / length, equal to the hashes pre-computed from the merged file before sending:** `begin_lazywait_create_attempt` `365fcc1b8d82a95eac196076740bd957` / 1 854; `requeue_lazywait_order` `5b83a99cb110ec14bb99deb2c839e0fc` / 2 062; one overload each. **Grants, read afterwards:** `anon` executes neither; `authenticated` executes only `requeue_lazywait_order`; `service_role` executes `begin_lazywait_create_attempt`. **Rolled-back fixtures:** 0 branches (`name_en`) and 0 orders (`order_number`) starting `VERIFY-20261015120000-` survive. 0 orders were in a `syncing`, `pending` or `retrying` sync state at the time; 82 orders in all. **MONEY PATH UNTOUCHED** (`12b6816d…` / `22e2d429…`). Live history **164 → 165**. **Version NOT aligned** (§9-D). **`push-dispatch` was deployed** after this row was verified, the same day under the same approval: version 9 → **10**, ACTIVE, `verify_jwt` false as `supabase/config.toml`, ezbr_sha256 `ba959385…`. Its 8 bundle files, from the default branch at `0dd6a20`, read back from Supabase byte-identical, and only `push-dispatch/index.ts` differs from v9. A `pos_sync` event for a cancelled order is now closed `superseded` and sends none of the four POS-outcome pushes. No smoke request was sent. Reconciled by name against the default branch at `0dd6a20`: 159 files = 157 applied + 2 superseded (rows 8-9) + **0 unapplied. NOTHING IS OUTSTANDING.** |
| 121 | 20261016120000 | refund_retry_backoff | `96a17fd96dd7` | 20261118055554 | refund_retry_backoff | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-18 05:55:54 UTC** on explicit owner approval ("Apply 20261016120000", named by version), via MCP `apply_migration`, **one call, target named explicitly**; it returned `{"success":true}`. §68, `OWNER_ACTIONS.md` §58. Gap PG-01, the owner's numbers: refund back-off (5 minutes doubling, capped at 6 hours), failed after 10 attempts with the last reason, and watchdog rule R18 `REFUND_STUCK` (warning over 1 hour, critical over 24 hours). §9-B.7: the merged copy (merged in #481 as `902cd1a`) is sha256 `96a17fd96dd75f87dd0a49443417575ad80b25abc0957f09e37d2d9c9d4a8663`, 2 718 lines / 140 815 bytes. **ONE TRANSPORT DEVIATION, the same kind as row 119:** comment-only lines OUTSIDE dollar-quoted bodies were stripped for transport size, so 125 880 bytes were sent and the applied TEXT is not the repository file. All 8 dollar-quoted bodies were proven byte-identical to the merged file's before sending, so **every stored function body matches the merged file's**, the snapshot in its transport form. **Pre-checks, read live just before sending, all matching §68 step 1:** claim content hash `e20c906d9a4d39cdb585bafe0460b0c3`, finalize content hash `0d64407adc77188b7f4f2767e41df945`, watchdog `fb4fc4e2bdcee6ec46ced01029269cb0`, snapshot `3847b5f3e18713bb0b322cacf9ce46ab`; `refund_retry_delay` and `order_refunds.next_attempt_at` absent; 0 `order_refunds`, 0 incidents, `payment-refund-worker` inactive. **Outcomes, md5(prosrc) / length, all equal to §68's post-image table:** `claim_order_refund(text, uuid[])` `a97954d897596a3c052888e8ef9689d5` / 2 627; `finalize_order_refund` `0605d1dae897c0752b5d47c6f385e97e` / 3 184; `refund_retry_delay` `4d49c1987b096639c57bf76a1bbec900` / 140; `order_integrity_watchdog` `93de2aaacc8d94b8638ada91841bc27b` / 38 612; `operations_health_snapshot_internal` (transport form) `0f8f08f9d128536b61f908f885c66d7c` / 50 778; one overload each. `order_refunds.next_attempt_at` is `timestamp with time zone`. `refund_retry_delay` (1) `00:05:00`, (7) `05:20:00`, (8) `06:00:00`, (12) `06:00:00`. `anon` and `authenticated` execute none of the three refund functions. **The file's rolled-back probe left nothing:** `order_refunds` 0, `order_integrity_incidents` 0, 82 orders, 40 branches, and `order_number_seq` last_value 92, equal to the newest order `SM-2026-000092`, so no order number was burned. **MONEY PATH UNTOUCHED** (`12b6816d…` / `22e2d429…`, re-read). Live history **165 → 166**. **Version NOT aligned** (§9-D). No deploy implied. The `payment-refund-worker` cron job is still **inactive**, so automated refunds remain off. Reconciled by name against the default branch at `902cd1a`: 160 files = 158 applied + 2 superseded (rows 8-9) + **0 unapplied. NOTHING IS OUTSTANDING.** |
| 122 | 20261017120000 | advisor_fixes | `f7880fc0b55a` | 20261118120101 | advisor_fixes | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied (live version `20261118120101`); found applied by a live read on 2026-11-22. The apply was not recorded in this ledger when it happened, so who applied it and how is not recorded here.** Measured read-only 2026-11-22: all 21 covering indexes exist, and `checkout_sessions_select_own` reads `((customer_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff() AS is_staff))`, the init-plan form. §69. The description below is the original, kept as written. **WRITTEN 2026-11-18, UNAPPLIED.** §69. The owner's advisor run of 2026-11-18: `checkout_sessions_select_own` wraps `auth.uid()` and `is_staff()` in scalar SELECTs (0003, 1 → 0), and 21 covering btree indexes, one per unindexed foreign key (0001, 21 → 0). No index dropped, no policy merged, no function redefined, no row written, no grant changed. No deploy implied. **MONEY PATH UNTOUCHED** (asserted). Replace this row when the file is applied. |
| 123 | 20261018120000 | refund_cancelled_paid_orders | `63e2ad30e1b0` | 20261119051739 | refund_cancelled_paid_orders | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied (live version `20261119051739`); found applied by a live read on 2026-11-22. The apply was not recorded in this ledger when it happened, so who applied it and how is not recorded here.** Measured read-only 2026-11-22: `set_order_refund_enrollment` carries both markers this file writes (`new.status <> 'cancelled'` and `pr.status = 'paid'`, `md5(prosrc)` `ae3484c4…`), and `20261022120000`'s own precondition on it held when that file was applied. §70. The state of the refund worker's cron job was NOT re-read. The description below is the original, kept as written. **WRITTEN 2026-11-19, UNAPPLIED.** §70. The owner's decision of 2026-11-19, "do the auto refund" (gap PG-13): `set_order_refund_enrollment` gains a branch that enrols a refund when an UPDATE makes an online order cancelled and paid, with a paid `payment_records` row, `total > 0` and `refund_state = 'none'`; `open_order_refund_record` records reason `order_cancelled` for it. Transition-only: no backfill. `order_refund_due` unchanged (asserted). No row written, no grant changed. No deploy implied. **MONEY PATH UNTOUCHED** (asserted). Replace this row when the file is applied. |
| 124 | 20261021120000 | catalog_delete_open_checkout_guard | `92501c99ac08` | 20261122071817 | catalog_delete_open_checkout_guard | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-22 07:18:17 UTC** on explicit owner approval ("apply 20261021120000", named by version), via MCP `apply_migration`, **one call**; it returned `{"success":true}`. History **171 → 172**. §71. Merged in #512 as `fbcd574`. The SQL sent is the whole merged file (sha256 `92501c99…`, 414 lines / 22 586 bytes), comments included. **Before, read live:** none of the three functions or three triggers existed; 0 unsettled payment attempts inside the 24-hour grace. **After, read live:** all three stored bodies equal hashes pre-computed from the merged file (`checkout_session_may_still_capture` `dfe0b86b…` / 693, `checkout_snapshot_references_catalog` `0d736e3c…` / 912, `guard_catalog_delete_open_checkout` `f5d5bb70…` / 2 235), one overload each; `trg_products_guard_open_checkout`, `trg_product_variants_guard_open_checkout` and `trg_modifiers_guard_open_checkout` exist and are enabled; no client role can execute any of the three; 61 products, 147 sizes, 13 options, 104 orders and 27 sessions unchanged; the other checkout functions and the money-path pair unchanged. The file's own block **called** the matcher and the window on synthetic data. No delete is blocked today, because no payment is in flight. Original description follows. **WRITTEN 2026-11-22, UNAPPLIED.** §71. Audit finding F-X03-001 (confirmed, high): hard-deleting a product, size or option while a customer is paying for it made `finalize_checkout_session` fail on an order-line FK after capture, leaving a payment with no order. New objects only: two helpers and one BEFORE DELETE OR UPDATE OF id trigger function, bound on `products`, `product_variants` and `modifiers`, refusing with 55006 while a session that names the row can still be paid. No existing function redefined (`finalize_checkout_session`, `insert_order_from_snapshot`, `compute_order_snapshot` and `place_order` asserted unmoved, against pre-images read by the file itself). No row written, no grant changed on an existing object. No deploy implied. **MONEY PATH UNTOUCHED** (asserted). Replace this row when the file is applied. |
| 125 | 20261019120000 | loyalty_points_reservation | `62d2d1c04498` | 20261122070659 | loyalty_points_reservation | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-22 07:06:59 UTC** on explicit owner approval ("apply 20261019120000", named by version), via MCP `apply_migration`, **one call**; it returned `{"success":true}`. History **169 → 170**. §72. Merged in #517 as `bdf52fd`. The SQL sent is the whole merged file (sha256 `62d2d1c0…`, 1 454 lines / 75 215 bytes), comments included. **THIS ONE MOVED THE MONEY PATH, by intent:** `place_order` `12b6816d…` → **`7078c7ddc36eb5eb0f7b0fc86b26dc8d`** (27 419 chars); `compute_order_snapshot` unchanged at `22e2d429…`. **Before, read live:** all four replaced bodies were exactly the pre-images (`place_order` `12b6816d…`, `begin_session_attempt` `41e42029…`, `insert_order_from_snapshot` `c53c64b7…`, `admin_set_order_status` `cfe7e4d6…`); the helper and the table did not exist; **0 of 104 orders disagreed with their ledger** (so a cancellation refunds what the ledger recorded); 5 409 points. **After, read live:** every stored body equals the post-image the ledger pre-computed (`place_order` `7078c7dd…`, `begin_session_attempt` `b71a3bf6…`, `insert_order_from_snapshot` `da9e57fe…`, `admin_set_order_status` `26275408…`, new `loyalty_points_reserved` `8d4bb5ea…`), one overload each; `loyalty_redemption_shortfalls` exists, empty, RLS on with one admin-read policy, append-only triggers, anon cannot read it and no client role can write it; 5 409 points, 104 orders and 4 redeem rows unchanged. **No customer is affected today:** 2 customers had an open card checkout and none held points. **TREAT `7078c7dd…` AS THE BASELINE from here; the earlier pair is no longer current.** Text outside the stored bodies cannot be verified after the fact. Original description follows. **WRITTEN 2026-11-22, UNAPPLIED.** §72. Audit findings F-DBM-04-002, F-DBM-18-001, F-DBM-27-001, F-DBM-32-001: points held by an open card checkout are reserved (`loyalty_points_reserved`, honoured by `place_order`, `begin_session_attempt` and the zero-total arm of `insert_order_from_snapshot`); a snapshot order records the points actually debited and any shortfall goes to the new append-only `loyalty_redemption_shortfalls`; cancellation refunds from the `redeem` ledger rows, netted. No row written. Re-applies cleanly. No deploy implied. **MONEY-PATH CHANGE:** `place_order` `12b6816d…` → `7078c7dd…`; `compute_order_snapshot` unchanged. Replace this row when the file is applied. |
| 126 | 20261023120000 | payment_records_retention_and_limits | `2dca585b3a8a` | 20261122072301 | payment_records_retention_and_limits | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-22 07:23:01 UTC** on explicit owner approval ("apply 20261023120000", named by version), via MCP `apply_migration`, **one call**; it returned `{"success":true}`. History **172 → 173**. §73. Merged in #514 as `ec44ea6`. The SQL sent is the whole merged file (sha256 `2dca585b…`, 666 lines / 36 204 bytes), comments included. **Before, read live:** `anonymize_account_data` (`c44b5c79…` / 4 504) and `set_order_number` (`ed203eeb…` / 256) exactly the pre-images, one overload each; `payment_records_checkout_session_id_fkey` was `ON DELETE CASCADE`; `payment_records_owner_ck` as expected; 0 paid card orders without a payment record (3 zero-total online orders, by design); 27 payment records, 27 sessions, 0 sessions with an over-long item note, `order_number_seq` at 114. **After, read live:** all four stored bodies equal hashes pre-computed from the merged file (`anonymize_account_data` `9f639ec0…` / 5 701, `set_order_number` `45a4521e…` / 323, `checkout_session_drop_attempt_records` `1734cb4e…` / 127, `enforce_checkout_session_item_notes` `17c270d0…` / 458), one overload each; the FK is `ON DELETE SET NULL`, validated, with `payment_records_owner_ck` and `payment_records_order_id_fkey` unchanged; both new triggers enabled on `checkout_sessions` beside the three it already had; no client role can execute the new functions or `anonymize_account_data`; 27 / 27 / 104 rows and `order_number_seq` 114 unchanged (the apply drew no order number); `set_orders_number` still enabled on `orders`; the money-path pair and the other checkout functions unchanged. 8 payment records have no order (abandoned attempts): they are still deleted with their session, as before. Text outside the stored bodies cannot be verified after the fact. Original description follows. **WRITTEN 2026-11-22, UNAPPLIED.** §73. Three audit findings: F-DBM-04-001 (`payment_records.checkout_session_id` becomes `ON DELETE SET NULL`, a BEFORE DELETE trigger on `checkout_sessions` removes only order-less attempt records, and `anonymize_account_data` detaches and counts the records of retained orders, so a paid card order keeps its payment record through both erasure routes); F-DBM-02-001 (`set_order_number` pads to six digits and no longer truncates past 999 999); F-DBM-17-001 (`trg_checkout_sessions_item_note_length` refuses an item note over 140 characters when the session is created, before payment). Redefines `anonymize_account_data` and `set_order_number` only, each guarded by its pre-image. No existing row changed. No deploy implied. **MONEY PATH UNTOUCHED** (measured on the chain; not hard-coded in the file). Replace this row when the file is applied. |
| 127 | 20261020120000 | checkout_session_input_match | `4df49c5593d2` | 20261122071547 | checkout_session_input_match | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-22 07:15:47 UTC** on explicit owner approval ("apply 20261020120000", named by version), via MCP `apply_migration`, **one call**; it returned `{"success":true}`. History **170 → 171**. §74. Merged in #515 as `a56b3f8`. The SQL sent is the whole merged file (sha256 `4df49c55…`, 477 lines / 25 520 bytes), comments included. **Before, read live:** `begin_checkout_session` exactly the pre-image (`md5(prosrc)` `1cc3338f…` / 6 408, `pg_get_functiondef` `11931d25…`), one overload, the column absent, **0 live pending checkout sessions**. **After, read live:** the stored body equals the post-image pre-computed from the merged file (`bb7292aa…` / 9 228, `5e274a8d…`); `checkout_sessions.input_fingerprint` is `text`, nullable, and no existing row has a value (27 sessions, none fingerprinted); SECURITY DEFINER with `search_path=public`; anon cannot execute it, authenticated can; `begin_session_attempt`, `insert_order_from_snapshot`, `finalize_checkout_session`, `place_order` and `compute_order_snapshot` hash as they did before this file. **The file's header said online payment was off in Production; the live read showed `app_settings.online_payment_enabled` = `true`.** That made no difference here (nothing live to match), and `docs/PAYMENTS.md` §1 is updated with the finding. The app half still ships only with the next EAS build. Text outside the stored body cannot be verified after the fact. Original description follows. **WRITTEN 2026-11-22, UNAPPLIED.** §74. Audit F-X02-001 (high): `begin_checkout_session` reused a live or settled session for the same key whatever the call asked for, so a changed order type, branch, address, coupon, points or notes was invoiced at the OLD total and produced the OLD order. Adds `checkout_sessions.input_fingerprint`; the lookup reuses only on a matching fingerprint, retires a `pending_payment` session whose attempts are all dead to `expired` and prices a new one, and otherwise raises `checkout_session_mismatch: payment_open` / `order_placed` (P0001). An unknown branch is refused before the lookup. Redefines `begin_checkout_session` only. No row written, grants re-stated unchanged. No deploy implied; the app half ships in an EAS build. **MONEY PATH UNTOUCHED** (`place_order`, `compute_order_snapshot`, `insert_order_from_snapshot`, `finalize_checkout_session`, `begin_session_attempt` asserted unmoved against pre-images read by the file). Replace this row when the file is applied. |
| 128 | 20261022120000 | pos_resend_refund_guards | `21229514999b` | 20261122064937 | pos_resend_refund_guards | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-22 06:49:37 UTC** on explicit owner approval ("apply 20261022120000", named by version), via MCP `apply_migration`, **one call**; it returned `{"success":true}`. History **168 → 169**. §75. Merged in #516 as `a7a7e10`. The SQL sent is the whole merged file (sha256 `21229514999b…`, 890 lines / 49 914 bytes), comments included. **Before, read live:** the four prerequisites present by name (`20261114172737`, `20261118045145`, `20261118055554`, `20261119051739`), all five pre-images exact (the four replaced bodies and `set_order_refund_enrollment`'s markers), one `claim_order_refund`, no guard function or trigger, money-path pair `12b6816d…` / `22e2d429…`. **After, read live:** all five stored bodies equal hashes pre-computed from the merged file BEFORE sending (`begin_lazywait_create_attempt` `73b44b2c…` / 3 144, `claim_order_refund` `782e584c…` / 1 731, `guard_order_progress_refund` `6f1511e5…` / 1 039, `request_customer_pos_resend` `6a1bc2be…` / 4 212, `requeue_lazywait_order` `3cf675f3…` / 2 627), one overload each; `set_orders_refund_progress_guard` enabled; anon cannot execute any, authenticated only the two client RPCs; the file's rolled-back probe left 0 orders and 0 branches; money-path pair unchanged. **No refund was pending or processing on any order** at the time, so nothing was held back. Text outside the stored bodies cannot be verified after the fact. Original description follows. **WRITTEN 2026-11-22, UNAPPLIED.** §75. Audit findings F-X04-001, F-X03-002, F-X04-002 (high, confirmed). `begin_lazywait_create_attempt` refuses and parks an order with any refund lifecycle (`refund_started`) or one already ready, out for delivery or delivered (`order_progressed`); `request_customer_pos_resend` refuses an order whose status left `received` (`order_in_progress`); `requeue_lazywait_order` refuses any refund lifecycle and any status but `received`; `claim_order_refund` takes a refund only while its order is `received` or `cancelled`; new BEFORE trigger `set_orders_refund_progress_guard` undoes the POS-failure enrolment on a progressed order and refuses any status change but cancelling while a refund is pending, processing or refunded. No signature, no row written, no grant widened. No deploy implied. **MONEY PATH UNTOUCHED** (asserted). Replace this row when the file is applied. |
| 129 | 20261024120000 | cash_order_input_match_expired_session_lookup | `27b7e98e878b` | 20261124061110 | cash_order_input_match_expired_session_lookup | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-24 06:11:10 UTC** on explicit owner approval ("apply 20261024120000", named by version), via MCP `apply_migration`, **one call**; it returned `{"success":true}`. History **173 → 174**. §76. Merged in #528 as `860418f`, tree identical to the reviewed head `f123f1b`. The SQL sent is the whole merged file (sha256 `27b7e98e…`, 1 097 lines / 62 268 bytes), comments included. **Before, read live:** history 173, latest `20261122072301`, no row of this name; one overload each of `begin_checkout_session` (`5e274a8d…`) and `place_customer_order` (`971aa034…`), both EXACTLY the pre-images the file expects, which settles the live `place_customer_order` pre-image the PR could not read; no `checkout_input_fingerprint`, no `order_input_fingerprints`; money-path `place_order` `7078c7dd…` / `compute_order_snapshot` `22e2d429…`. **After, read live:** `begin_checkout_session` `6bbcfb65…`, `place_customer_order` `4a0a4acc…` and `checkout_input_fingerprint` `f3639416…`, each equal to the value measured on the local chain and recorded in the PR; `place_order`, `compute_order_snapshot` and `insert_order_from_snapshot` (`da9e57fe…`) unchanged; one overload each; the helper executable by `service_role` only; `anon` cannot execute either replaced function and `authenticated` can; `order_input_fingerprints` has RLS on, no policy, no `anon`/`authenticated` privilege, and 0 rows; 104 orders, unchanged; the payment row is still `moyasar`, enabled. The file's own verification block (reverse-edit hashes, 25 statement clauses, both functions called through to their refusals, the six unmoved hashes) ran in the same call and passed. Text outside the stored bodies (the header comments) cannot be verified after the fact. Nothing is left to deliver: no function, app or deploy change goes with it, and every installed build already maps both refusal sentences. Original description follows. **WRITTEN 2026-11-24, UNAPPLIED.** §76. Audit F-D1-001 and F-D1-003 (both medium). F-D1-001: a cash retry under the same idempotency key with DIFFERENT inputs was answered with the old order; `place_customer_order` now compares a stored fingerprint (`order_input_fingerprints`, new, closed to clients) and refuses with `checkout_session_mismatch: order_placed`, replaying only an identical retry or an order that has no fingerprint. F-D1-003: `begin_checkout_session` skipped an EXPIRED session whose attempt could still be paid, so the same inputs opened a second invoice; its lookup now finds such a session and raises `checkout_session_mismatch: payment_open`. New function `checkout_input_fingerprint` (the 20261020 expression, shared by cash and card). Redefines `begin_checkout_session` and `place_customer_order` only; **MONEY PATH UNTOUCHED** (`place_order` `7078c7dd…`, `compute_order_snapshot` `22e2d429…`, `insert_order_from_snapshot`, `finalize_checkout_session`, `begin_session_attempt` asserted unmoved). No row written, no deploy implied. |
| 130 | 20261124130000 | catalog_image_url_checks | `eee2bdf06fae` | 20261124102105 | catalog_image_url_checks | = | B | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-24 10:21:05 UTC** on explicit owner approval ("apply 20261124130000", named by version), via MCP `apply_migration`, **one call**; it returned `{"success":true}`. History **174 → 175**. §77. Merged in #536 as `780e5bc`, tree identical to the reviewed head `d891f3e`; the merged file was re-hashed before sending (sha256 `eee2bdf0…`, 658 lines / 34 340 bytes). **The SQL sent** is the file's statements and function bodies verbatim with the header comments outside the bodies trimmed for transport, so the applied text is not byte-identical to the repository file even though both stored bodies are. **Before, read live:** history 174, latest `20261124061110`, no row of this name; `import_lazywait_catalog` one overload, md5(prosrc) `8ccdc8cf…` / 14 816 characters, the add-on-aware body carrying the OLD overwrite literal and not the new one, which is exactly the pre-image the file expects; no `is_https_image_url`, none of the three constraints; **zero offending rows in all three guards** (products 61, banners 2, counted with the file's own predicates); money-path `place_order` `7078c7dd…` / `compute_order_snapshot` `22e2d429…`; 104 orders. **After, read live:** the stored bodies hash to the values computed from the merged file BEFORE sending, not read back and rationalised: helper `bd60fcad…` / 168 characters and importer `fdd36473…` / 15 593 characters; all three constraints exist and `convalidated` is true; the importer is closed to `anon` and open to `authenticated`, unchanged; the helper is executable by `anon`, `authenticated` and `service_role`, as the file intends; the helper returns true for `https://example.test/a.jpg` and false for `javascript:alert(1)`; the money-path pair is unmoved; **no row was written**: 104 orders, 61 products (55 active), 2 banners, all as before. The file's own verification block (section 5: the helper called on 18 refused and 6 accepted values, the constraints read back with their validation state, the importer body at both edit sites, the grants, the money-path check) ran in the same call and passed. **Not exercised:** the importer was not run and no rejected value was written, either of which would be a live write; the paired suite did both on the local chain. Text outside the stored bodies (the header comments) cannot be verified after the fact. **Still to deliver:** nothing server-side. The app half (`bannerRoute.ts`) ships in the next EAS build and degrades safely before it. Original description follows. **WRITTEN 2026-11-24, UNAPPLIED.** §77. Audit finding F-X10-002 (low). Adds `public.is_https_image_url(text)` and validated CHECKs on `products.image_url` (NULL, `''` or https), `homepage_banners.image_url` (https) and `homepage_banners.action_value` (at most 200 characters; a UUID when `action_type = 'product'`), and redefines `import_lazywait_catalog` so a POS `photo` fills an EMPTY image only and a non-https photo is ignored. **The apply refuses (counts only, nothing changed) if any existing row would fail the constraints.** No row written, no grant widened. No deploy implied; the app half (`bannerRoute.ts`) ships in an EAS build and degrades safely before it. **MONEY PATH UNTOUCHED** (asserted by the file). |
| 131 | 20261201120000 | checkout_lookup_captured_attempt | `bbd558feb2ce` | 20261130062114 | checkout_lookup_captured_attempt | = | **B** | ✔ verified live | CONFIRMED | none | high if `db push` | **Applied 2026-11-30 06:21:14 UTC** on explicit owner approval ("apply 20261201120000", named by version), via MCP `apply_migration`, **one call**; it returned `{"success":true}`. History **175 → 176**. §78. Merged in #553 as `b884f7b`; the merged file was re-hashed before sending (sha256 `bbd558fe…`, 520 lines / 29 994 bytes). **Before, read live:** history 175, latest `20261124102105`, no row of this name; `begin_checkout_session` one overload, `pg_get_functiondef` `6bbcfb65…` and `md5(prosrc)` `ea2b09b6…`, exactly the pre-image the file expects; money-path `place_order` `7078c7dd…` / `compute_order_snapshot` `22e2d429…` / `insert_order_from_snapshot` `da9e57fe…`; 104 orders, 27 checkout sessions, **0 captured-and-unfinalised attempts**, the Moyasar payment row unchanged. **After, read live:** `begin_checkout_session` one overload, `pg_get_functiondef` `f8634751d50d84219efe690287f21413`, `md5(prosrc)` `4ed524bebbd4b5221811a3958e77bbb5`, 12 491 characters, each equal to the value measured on the local chain by applying this same file BEFORE sending, not read back and rationalised; `anon` cannot execute it and `authenticated` can; the other six functions the file asserts unmoved read back as `begin_session_attempt` `b71a3bf6…`, `checkout_input_fingerprint` `f3639416…`, `checkout_session_may_still_capture` `29321dc9…`, `finalize_checkout_session` `61500394…`, `loyalty_points_reserved` `8d4bb5ea…`, and `place_customer_order` `4a0a4acc…`, with the money-path three above making the nine, and the file's own verification block asserted all nine against pre-images read inside the same transaction; **no row was written** (104 orders, 27 sessions, as before); zero `%moyasar%` functions, unchanged. That block (the new rule as a statement not a comment, the one edit reversed to the pre-image's normalised hash `517105236ae4b4983eaf468a784855b7`, the function called with an unknown branch and a fresh key, the nine unmoved functions) ran in the same call and passed. **Not exercised live:** the new refusal itself, which needs a captured-and-unfinalised attempt that does not exist in Production (0 read before); the paired suite exercised it on the local chain. Text outside the stored body (the header comments) cannot be read back. **Still to deliver:** nothing: no function deploy and no app change follow from it. Original description follows. **WRITTEN 2026-11-30.** §78. Audit F-DELTA-04-001 (medium). `begin_checkout_session`'s lookup of an EXPIRED session found only an attempt that could still be paid by its own window; an `initiated` attempt that already carried a `provider_ref` (a payment Moyasar has captured and `finalize_checkout_session` has not yet turned into an order) stopped holding the key when that window lapsed, so the same key and inputs opened a second session and a second invoice. The lookup's `initiated` arm is now `window not over OR provider_ref is not null`, the rule `loyalty_points_reserved` (20261019120000) already applies. A retry is refused with `checkout_session_mismatch: payment_open` until finalize runs, then handed the consumed session. Redefines `begin_checkout_session` ONLY, derived from the 20261024120000 body by one anchored statement edit (fidelity asserted by hash). Nine functions asserted unmoved, **money path untouched**. No row written, no grant moved, no deploy implied. sha256 `bbd558fe…`, 520 lines / 29 994 bytes: re-hash the MERGED copy before applying. |
| 132 | 20261202120000 | payment_reconcile_sweep | `cce4f4745f9d` | 20261130065609 | payment_reconcile_sweep | = | **B** | ✔ verified live | CONFIRMED (the gap is documented, PAYMENTS.md §12) | none | high if `db push` | **Applied 2026-11-30 06:56:09 UTC** on explicit owner approval ("apply 20261202120000", named by version), via MCP `apply_migration`, **one call**; it returned `{"success":true}`. History **176 → 177**. §79. Merged in #555 as `48fb85e`, tree identical to the reviewed head `47f1ed0`, every required check green and Codex clean; the merged file was re-hashed BEFORE sending (sha256 `cce4f474…`, 415 lines / 21 073 bytes, equal to the recorded value). **Before, read live:** history 176, latest `20261130062114`, no row of this name; neither function and no cron job of these names; both extensions installed; 27 payment records, 104 orders, 27 checkout sessions; money path `place_order` `7078c7dd…` / `compute_order_snapshot` `22e2d429…` / `insert_order_from_snapshot` `da9e57fe…`, `begin_checkout_session` `f8634751…`, `finalize_checkout_session` `61500394…`, `invoke_payment_refund_processor` `2920cd9b…`; the refund job active. **After, read live:** one overload of each function, both definer; `anon` and `authenticated` cannot execute either, `service_role` can; the stored bodies equal hashes computed from the merged file (`claim_payment_reconcile_batch` `md5(prosrc)` `7bb4b9f5…` / 2 796 characters, `invoke_payment_reconcile_processor` `8ea32f83…` / 2 227), computed from the file and compared with the live read, not read back and rationalised; the job exists once, `*/5 * * * *`, the bare call, **`active = false`**; the six functions the file asserts unmoved hash as before; **no row was written** (27 / 104 / 27); the refund job is still active and untouched; `reconcile_trigger_secret` does not exist; no sync-log row in the 15 minutes after. The file's own verification block (the job inactive on its schedule and command, one overload and grants per function, every selection rule as a statement, both functions CALLED as a read-only dry run, the six unmoved hashes) ran in the same call and passed. **Not exercised live:** a live (non-dry) claim, which writes `last_verified_at`, and the driver, which would POST; the paired suite covered both on the local chain. Text outside the stored bodies (the header comments) cannot be read back. **Still to deliver:** `payment-reconcile` was deployed later the same day (07:08:38 UTC, version 1, byte-identical read-back), and its secret was then generated (07:17:10 UTC), and a manual dry run then claimed 0 attempts and changed nothing (07:24:45 UTC), and the owner then activated the cron job (07:36:45 UTC), whose first live tick (07:40:00 UTC) returned 200 with every count at 0, so nothing remains to approve; what remains is the first real attempt (`docs/OWNER_ACTIONS.md` §67). Original description follows. **WRITTEN 2026-11-30.** §79. Audit H03 / F-X09-001. The database half of `payment-reconcile`, the sweep for a captured Moyasar payment nobody confirmed. Adds `claim_payment_reconcile_batch(integer, text, boolean)` (the attempts the sweep examines: Moyasar, `initiated`, with an invoice, not a recorded duplicate, in the gateway's current mode, older than 5 minutes, either stamped or under 24 hours old, not looked at within 5 minutes or 1 hour once over 3 hours old; stamped first; capped at 20; a dry run, the default, reads and writes nothing; otherwise `FOR UPDATE SKIP LOCKED` and `last_verified_at` is touched), `invoke_payment_reconcile_processor()` (the pg_cron driver, shaped like the refund driver: fails closed unless one enabled Moyasar payment row, a non-blank `reconcile_trigger_secret` and the project URL exist; sends `dry_run:false`) and the cron job `payment-reconcile-sweep` every 5 minutes, created **INACTIVE**. Both functions are `service_role` only (`from public, anon, authenticated`). Redefines NO existing function; six are asserted unmoved (`place_order`, `compute_order_snapshot`, `insert_order_from_snapshot`, `begin_checkout_session`, `finalize_checkout_session`, `invoke_payment_refund_processor`), **money path untouched**. No row written, no table, column or index. sha256 `cce4f4745f9d17e16e7c9ac44d717a7ef431b9d58be419157b9aa8cb9a8e4a14`, 415 lines / 21 073 bytes: re-hash the MERGED copy before applying. Self-verifying: the job exists once, on its schedule and bare command, and is inactive; one overload, definer and grants per function; every selection rule present as a statement (comments stripped); both functions CALLED (a dry run, read-only); the six unmoved hashes. Validated on the local chain (171 migrations; 108 suites run, 105 passed, 2 quarantined, and `server_input_bounds_test.sql`, which fails only when psql runs as root and passes as the `postgres` user) and by `supabase/tests/payment_reconcile_sweep_test.sql` (7 cases), with 15 SQL and 18 TypeScript mutants all killed. **Applying it deploys and activates nothing**: the function, its secret and the job's activation are separate approvals (`docs/OWNER_ACTIONS.md` §67). |
| 133 | 20261203120000 | staff_mfa_pinned_factor | `5ac600670324` | 20261202045254 | staff_mfa_pinned_factor | = | **B** | ✔ verified live | CONFIRMED | none | high if `db push` | **APPLIED 2026-12-02 04:52:54 UTC** (live `20261202045254`) on the owner's word "apply 20261203120000", one call, the merged file sent unchanged (sha256 re-hashed first). Afterwards: one pin, for the one admin; one `migrated` audit row; that admin answers `is_admin()`/`is_staff()` true at AAL2; money path unmoved. Written 2026-12-01. §80. Audit H01 / item 5: admin and accountant authority needs the TOTP factor another administrator confirmed (`staff_mfa_pins`); `is_admin()`/`is_staff()` gain `staff_factor_pinned()`; adds `admin_pin_staff_factor`, `staff_mfa_status`, a demotion trigger, and two keys on `admin_list_staff` rows. Pins every admin/accountant holding exactly one verified TOTP factor at apply (live 2026-12-01: the one admin) and refuses to apply if such an account is left unpinned. Branch staff and call centre unchanged; money path untouched. sha256 `5ac6006703243b6b7a6fdc8c953185dfc676b246212bd5c5c35f474739e4bb17`, 395 lines / 16 546 bytes. Steps and break-glass: `docs/OWNER_ACTIONS.md` §68. |
| 134 | 20261204120000 | lazywait_reap_when_worker_unreachable | `adf8a4d7b6a3` | 20261202054024 | lazywait_reap_when_worker_unreachable | = | **B** | ✔ verified live | CONFIRMED | none | high if `db push` | **APPLIED 2026-12-02 05:40:24 UTC** (live `20261202054024`) on the owner's word "apply 20261204120000", one call, the merged file (`0e52a36`) sent unchanged after re-hashing. Afterwards the driver hashed to the post-image `11943483…`, the helper was closed to `anon`/`authenticated` and open to `service_role`, the driver's grants and the money path were unmoved, and the first tick after the apply (05:41 UTC) still invoked the worker, which answered 200. Written 2026-12-02. §81. Audit F-DELTA-07-002 (item 2's residual): with no integration row, duplicate rows, a blank `sync_trigger_secret` or a missing `lazywait_sync_project_url` vault secret, nothing calls `lazywait-sync`, so nothing reaped the POS queue. Adds `lazywait_reap_without_worker()` (runs `reap_stale_lazywait_syncs(10, 5)`, the worker's constants, failure contained; `service_role` only) and redefines `invoke_lazywait_sync_processor()` to call it on exactly those four preflight paths, derived from 20260720120000 by four anchored insertions (pre- and post-image asserted by `md5(prosrc)`: `265d4eec…` → `11943483…`). Nothing changes while the integration is configured. Money path untouched; no table, column, client grant or row; no deploy (worker change is comments only). sha256 `adf8a4d7b6a3e9952ccbbcf5afdf902b31d164c9677bd872260c086c37d8fb34`, 285 lines / 14 418 bytes. Steps: `docs/OWNER_ACTIONS.md` §69. |

Reconciliation check: the rows above detail **134 repository rows, 132 of which
carry a live version** (**recomputed 2026-12-02 from the table itself**, when row 134 was marked applied; 134 / 131 earlier the same day, when it was added unapplied; 133 / 131 earlier the same day, when row 133 was marked applied; row 133 had been added unapplied on 2026-12-01 without this figure moving, so 133 / 130 was never written down; before that it was 132 / 130, recomputed 2026-11-30; the figure
below that superseded was 132 / 129 while row 132 was written and unapplied, and 131 / 129 after row 131 was applied, before that 130 / 128, recomputed 2026-11-24 when row 130 was marked applied, and before that 122 / 119, recomputed 2026-11-18 when row 122 was added unapplied;
it read 121 / 119 when row 121 was marked applied, 121 / 118 when row 121 was
added unapplied, 120 / 118 after row 120, 119 / 117 after rows 118-119, and
116 / 114 before that) — rows 8 and 9 are the two without one, and both are class **H**
(superseded). *The superseded 2026-11-18 text added a third, row 122, as "written and not applied"; row 122 carries live version `20261118120101` (found applied by a live read on 2026-11-22), so it is class **B**.* **Counted from the table itself, so it is reproducible:** every data
row between the header and this paragraph, split on whether column 2 and column
5 hold a 14-digit version.

**CORRECTED 2026-09-20, and the correction is worth more than the number.** This
line read **88 repository / 89 live** from 2026-09-09 (#355, the commit that
added row 88) until row 101 was added — **stale by thirteen rows**, twelve of
them predating the change that finally moved it. Review flagged it on #401 and
proposed 89/90, which assumed the figure had been right at row 88 and needed a
+1; it had not been, and it did not. Measured against `c0f9c33`, the table then
held 88 data rows with **86** live versions, so *"88 repository"* was a plain row
count and *"89 live"* matched nothing in the table and has no recorded
derivation. It is therefore **replaced rather than incremented**, by a figure
whose derivation is stated above so the next reader can recompute it instead of
carrying it forward. That is §9-B.7's rule about recorded numbers — recompute
from the artifact, never adopt from a working note — applied to this file's own
summary line.

Rows **89–130** are not described in the narrative below, which stops at 88.
Each is recorded in its own row and in the section it names; the live totals for
the whole repository are in `CLAUDE.md` §8, not here.

That is a **subset**, not the whole picture — rows 1–56 stop at 2026-07-29 and
omit the five account-deletion migrations, the three applied 2026-08-05, the
four applied 2026-08-07, everything applied between 2026-08-10 and 2026-08-21
(§28), `branch_availability_retention` (§30), and the `noop` probe. Rows 57–88
are appended out of that sequence: 57–58 because §1 now turns on them, 59–61
because they were the most recent applications at the time (2026-08-25 and
2026-08-26, §32 and §33), 62–63 because they are the applications of
2026-08-26 06:50 and 06:52 UTC — both were listed here as NOT APPLIED for a few
hours between the merge of PR #263 and the owner approving their application,
and that state is gone — 64 because it is the add-on importer of the same
morning, 65–67 because they are the comped-customer application of
2026-08-26 11:47–11:51 UTC (§35), and 68–70 because they are the comp-by-phone
application of 2026-08-27 06:36–06:40 UTC (§36). Rows 65–67 were likewise listed
as NOT APPLIED between the merge of PR #269 and the owner approving them, and
rows 68–70 between the merge of PR #272 and the owner approving those.

Rows **71–72** continue the same pattern and are the deliveries-to-POS work of
2026-08-27: 71 is `lazywait_delivery_sync`, applied 08:26:34 UTC (§37), which
opened the POS gate for delivery orders; 72 is `watchdog_delivery_coverage`,
applied 10:40:53 UTC (§38), which closed the monitoring blind spot the first one
created. Each was listed here as NOT APPLIED between the merge of its pull
request (#274 and #275 respectively) and the owner approving the application.

Row **76** is the same pattern again, one apply later:
`watchdog_cash_order_coverage`, applied 2026-09-01 11:54:57 UTC, which closed the
remaining half of the same monitoring gap — row 72 made the paid rules see
delivery orders, and this one covers the UNPAID population those rules exclude,
which is every real customer order. It was listed as NOT APPLIED between the
merge of PR #300 (11:04:53 UTC) and the owner approving its application 50
minutes later. Class B, so it adds one repository entry and one live entry, which
is the movement from 75/76 to **76/77**.

Row **77** is `otp_login_rate_limit`, applied 2026-09-01 12:46:15 UTC, an hour
after row 76 and on its own separate approval. It was the first row here whose
feature was **applied but only half live**: the verification path picked up the
shared budget at the moment of the apply, because `otp_begin_send` was replaced
body-only under an unchanged signature, while `auth-send-sms-whatsapp` had not
been deployed, so the login path it exists to protect stayed unrate-limited. That
gap closed on 2026-09-02 when that function shipped as version 2. Class B, so the
totals moved to **77/78** at the time — see row 78 for where they stand now.

Row **78** is `orders_index_cleanup`, applied 2026-09-02 12:37:37 UTC, and it is
the first row here that **implies no deploy at all**: it drops two indexes and
redefines nothing, so there is no code to ship behind it and no half-live state to
track. Class B again, so the totals moved to **78/79** in an early-count pair that the reconciliation check retracts (nothing above carries it).

It is also the first row whose safety rests on a **query plan** rather than a
count. Dropping `orders_lazywait_deadline_queue_idx` is only safe if
`orders_lazywait_queue_idx` still serves what it served; the index count falling
18 → 16 cannot show that, and an `EXPLAIN` of the live queue predicate — still
`Index Scan using orders_lazywait_queue_idx` — can. Recorded because the same
question will arise the next time an index looks redundant: measure what the
planner does, not how many objects remain.

Row **79** is `operations_alert_email_dispatch`, applied 2026-09-07 06:46:38 UTC,
and it is the first row here whose feature is **applied but not yet reachable at
all** — a further step on from row 77's half-live state. Row 77 was applied and
partly working; this one is applied and, by design, does nothing. Three separate
owner actions stand between it and a single email: deploying
`operations-alert-dispatch`, applying `20260903130000` with its two Vault
secrets, and enabling `external_dispatch_enabled`. Class B, so the totals moved to
**79/80** in an early-count pair that the reconciliation check retracts (nothing above carries it).

Row 79 is also the first row whose safety rested on **checking existing rows
against a constraint before adding it**. That migration replaces the outbox
dormancy CHECK, and a CHECK added to a populated table fails on any violating row
— so all 136 live rows were counted through both new predicates read-only
*before* sending, returning zero violations. A successful apply would not have
distinguished "the data fits" from "we were lucky"; the pre-count does. The same
question arises whenever a constraint lands on a table that already holds data.

Row **80** is `operations_alert_dispatch_scheduler`, applied the same day at
08:23:17 UTC, and it completes what row 79 started: row 79 built a dispatcher
nothing called, and this one calls it. It touches no constraint at all — the
CHECK evidence above belongs to row 79, and this sentence exists because
inserting row 80 above that paragraph once made it read as though it did. Class B
again, so the totals moved to **80/81** in an early-count pair that the reconciliation check retracts (nothing above carries it).

It is the first row here whose prerequisite was **a secret that nobody was
allowed to see**, and the method generalises. The trigger secret was generated
inside Postgres and passed straight into `vault.create_secret` in one statement,
so it never entered a terminal, a transcript or this repository; it was then
verified by length rather than by reading. Any future scheduler needing a shared
secret should be created exactly this way. The alternative — a human generating a
value and pasting it somewhere — puts the secret in at least two places that
outlive the act.

It is also the first row to leave **exactly one** unapplied file behind, and that
file is the frozen payment migration. Read the §1 warning about what "apply the
outstanding migrations" now means before acting on any unnamed instruction.

Row **81** is `otp_retention_sweep`, applied 2026-09-08 12:31:16 UTC, and it is
the first row here whose apply **did not by itself make the thing it exists for
true**. The Privacy Policy promised verification codes are deleted after a short
period; applying the migration *schedules* the sweep, and the first run is the
next tick — `otp_challenges` still held its three July rows immediately
afterwards. The policy sentence became true when the sweep was executed once on
separate approval the same day. Review caught the item being closed on the apply
alone (#342), which is why the distinction is spelled out. Class B, so the totals
moved to **81/82** in an early-count pair that the reconciliation check retracts (nothing above carries it).

Row **82** is `loyalty_pickup_only`, applied 2026-09-09 05:50:16 UTC, and it
inverts row 81's lesson: here **applying it WAS the behaviour change**, with no
second step at all. `app_settings.loyalty_pickup_only` defaults TRUE, so delivery
orders stopped earning points and stopped being redeemable against at the moment
the migration landed. A row that needs a follow-up action and a row that needs
none look identical in this table; the difference is the default on the setting
it ships, and it is worth reading before approving rather than after. Class B, so
the totals moved to **82/83** in an early-count pair that the reconciliation check retracts (nothing above carries it).

It is the first row since 2026-08-27 to **change the money-path hashes**, which
retires a signal every row between had recorded as unchanged: `place_order`
`8bd7183832108abb25bcca6942dccd70` → `fab9f299507e68d0f368cc6acc35c198` and
`compute_order_snapshot` `f955b748b698a1704533f4aaffb835cb` →
`a134547c938734538bbb4420fd63378f`. Steps 2 and 4 of the loyalty series move them
again. Record the new pair at each apply rather than treating a change as a
fault.

It is also the first row whose fidelity check had to defend against a risk this
ledger has not carried before: **the MCP tool takes SQL inline**, so the reviewed
file could not be streamed and a transcription slip would have been silent — no
error, no failed assertion, just a subtly different function in Production. The
answer is cheap and should be repeated for any large inline apply: extract each
function body from the repository file by `$$` span, hash it, and compare against
live `prosrc`. Both matched byte-for-byte. A successful apply proves the SQL was
valid, not that it was the SQL you reviewed.

And it is the first row to leave a **live customer document behind the code**.
`offers_loyalty_terms` v2.1 describes neither channel, and its redemption
sentence is now misleading on delivery *(closed the same day: v2.2 was
published 2026-09-09 07:56:15 UTC, stating pickup-only for both earning and
redeeming; `OWNER_ACTIONS.md` §32 is headed CLOSED — noted 2026-11-26)*. That is recorded as an owner action
(`OWNER_ACTIONS.md` §32) rather than fixed in passing, because editing
`legal_documents` is a §5 live write and the wording is a commercial choice. The
generalisable question: when a migration changes what a customer is entitled to,
ask which live document already told them otherwise.

Row **83** is `loyalty_item_exclusion`, applied 2026-09-09 06:20:00 UTC, step 2 of
the same series and the second of the three hash movements row 82 predicted
(`ed2ced01…` / `6c667b4b…`). Class B, so the totals moved to **83/84** in an early-count pair that the reconciliation check retracts (nothing above carries it). The
inline-apply fidelity method row 82 established was re-run here on **three**
bodies rather than two — the two money-path functions plus the new preview RPC —
and all three matched byte-for-byte.

It is the first row here to **add a customer-reachable `SECURITY DEFINER`
function**, and that is the part that needed checking rather than the money path.
`preview_loyalty_points` is granted to `authenticated` — the same shape as the
campaign-enumeration oracle review caught in step 4's file, where a helper
granted to signed-in users handed back through the front door what a table policy
was hiding. Three properties make this one safe, and all three were measured
after the apply rather than assumed: the customer comes from `auth.uid()` so
**there is no id parameter to forge**; the return is a **four-field allowlist
built key-by-key**, so a field added to the snapshot later must be opted IN
rather than leaked by default; and the wrapped function stayed shut —
`compute_order_snapshot` is still reachable by neither `anon` nor
`authenticated`. The count of definer functions reachable by `authenticated`
moved **71 → 72**, exactly the one intended.

The generalisable rule: **when a migration opens a new path to a closed function,
verify the closed function is still closed.** The migration's own check (f) does
exactly this, and it exists because a wrapper that "works" by opening what it
wraps passes every other test while destroying the boundary it was written to
preserve.

Row 83 is also the clean example of **applied is not delivered**, the lesson row
81 taught from the other direction. Row 82's apply *was* the whole change. This
one is not: the client half is merged and wired, but the "You'll earn N points"
line reaches customers only in the next EAS build. The RPC is live and nothing in
a customer's hands calls it yet.

Row **84** is `loyalty_expiry`, applied 2026-09-09 06:53:34 UTC, and it breaks the
pattern of the two before it in the way that matters: **it redefines neither
money-path function**, so the pair that moved at rows 82 and 83 holds still here
and moves once more at step 4. Class B, so the totals moved to **84/85** in an early-count pair that the reconciliation check retracts (nothing above carries it).

It is the first row here whose subject **can destroy customer value**.
`run_loyalty_expiry()` takes points a customer already holds and sets them to
zero. Everything that makes applying it safe is a property of what it does *not*
do, so each was measured rather than read: expiry is **false** and the schedule
**null** on the live row (the file's own check (c) asserts this against the live
row rather than trusting the DDL default), 5 409 points across 5 customers are
unchanged, and there are **0** rows of type `expire`.

**Row 79's constraint lesson has now been applied twice, and this is the cleaner
example.** The migration drops and re-adds the ledger's type CHECK to admit
`expire`; a CHECK re-added to a populated table fails on any violating row. All
111 existing rows were counted through the new predicate read-only before
sending — 0 violations. A successful apply cannot distinguish "the data fits"
from "we were lucky"; only the pre-count can.

**The inert cron job was watched rather than assumed, by the standard row 80
set** — but the method had to differ, and the difference generalises. Row 80
could watch a real tick because its job runs every few minutes; this one runs
once a day at 00:20 UTC, so waiting was not available. The driver was invoked
directly instead, which is safe **only because the disabled branch returns before
it reads a single profile row** and the row had just been read as disabled. It
returned `{"ran": false, "reason": "disabled"}` and nothing moved. When a
schedule is too slow to observe, call the thing it calls — after proving the
call is inert.

**The retroactivity guarantee was checked against today's calendar, not only the
file's assertions.** From 2026-09-09 a January anchor resolves to 2027-01-01 and
a monthly one to 2026-10-01, both strictly future. That property is what stops
enabling expiry in September from wiping every balance on the spot, and it is
owned by a trigger — which review had to fix once (#337) because the first
version left the steady state open: with expiry already on, writing a past date
directly satisfied no recompute condition and the next tick would have zeroed
everybody.

**Applying it did not make it lawful to enable.** The mechanism exists; the terms
do not. `offers_loyalty_terms` promises advance notice before a change that
reduces the value of points already held, and it is already behind on
pickup-only *(that correction was made the same day by v2.2 — see row 82's
note; as of 2026-09-09 expiry was not terms-ready, because publishing the
mechanism started the advance-notice clock but gave no notice, and whether that
has since changed is not known from the repository)*. Expiry is the second item queued behind that one correction
(`OWNER_ACTIONS.md` §32).

Row **85** is `loyalty_multipliers`, applied 2026-09-09 07:14:29 UTC, and it
**completes the loyalty series**. Class B, so the totals moved to **85/86** in an early-count pair that the reconciliation check retracts (nothing above carries it).
It is the third and final movement of the money-path pair, which now stands at
`e54caa332404755b733590a673d12c27` / `ca276a84424e403a98d34860817f815c` — the
next row to move it will be doing something new.

**This row is the one that justifies §9-B.7 existing at all.** Its recorded
fingerprint matched the merged file — but only because PR #345 had corrected that
fingerprint three hours earlier. Until then CLAUDE.md carried the pre-review
draft's hash, so this apply would have produced a mismatch on a **money-path
file**, with no way to tell a stale record from a tampered one. The step that
looks like ceremony on a file nobody has touched is the step that pays on the
file somebody has.

**It closes the enumeration oracle — and the file's own check does not verify the
half that matters.** `loyalty_multiplier_for` takes `p_at`, so granting it to
`authenticated` would let a customer ask what the multiplier will be next month
and enumerate campaigns the table's `is_staff()` policy hides. The DDL revokes
from `authenticated` correctly. But the migration's self-verification asserts
only that **`anon`** cannot call it — a role that could not reach it anyway —
while saying nothing about `authenticated`, which is the exact role the #338
defect involved. Both were checked live here (anon NO, authenticated NO) and the
suite covers it, so nothing is wrong. The lesson is about the shape of a guard:
**a self-verification block should assert the exact regression its own history
records, not a neighbouring one.** A check that tests the easier case reads as
protection and is not.

**"Nothing is live" was proven arithmetically, not by the row count.** An empty
table is necessary but not sufficient — what matters is that the resolver returns
exactly 1 and the ratio therefore cancels. The same pickup cart returns figures
**identical to step 2**, which is the property the file names as its most
important and the one a reader should check first when a later change touches
this arithmetic.

Row **86** is `export_my_data`, applied 2026-09-09 07:32:09 UTC, and it is the
first row since 78 whose subject is neither loyalty nor operations. Class B, so
the totals moved to **86/87** in an early-count pair that the reconciliation check retracts (nothing above carries it). **It does not move the money-path pair** —
`e54caa332404755b733590a673d12c27` / `ca276a84424e403a98d34860817f815c` stand
where row 85 left them, which is what a read-only portability endpoint should do.

**The lesson of this row is that a successful apply is not evidence the function
runs.** A `plpgsql` body is not name-resolved at creation time: a wrong column
reference applies cleanly and fails at the first call. This function reads 65
distinct columns across seven tables (*corrected 2026-11-26 from "38", which row 86 itself retracts*), so one renamed column would have shipped a data-rights
endpoint that raises for every customer who presses the button — with an apply
output indistinguishable from a good one. All 65 are present in live
`information_schema` (0 missing) and the function was **called** afterwards,
which resolves every name at execution and is the stronger check of the two.
Row 58's `language sql` case is the useful contrast: there PostgreSQL validates
the body at creation and the same mistake aborts loudly in the apply output.

**The scoping assertion was written so that it could fail.** "It returned some
orders" would pass on a function with no filter at all. What was recorded is
**1 of 71** — one order returned, out of seventy-one in the table, and that one
owned by the calling customer. The same shape applies to the loyalty ledger. An
assertion that cannot distinguish the feature from its absence is the trap row 82
paid for, and the fix is the same both times: choose the assertion by asking what
result would refute it.

**The refusal path matters more here than the success path.** A `SECURITY
DEFINER` function called with no `auth.uid()` does not fail — it runs as owner
with a null filter and returns an empty document that looks like a successful
export of nothing. The explicit `42501` raise is what makes an anonymous call an
error rather than a plausible-looking answer, and it was proven live rather than
read out of the file.

**Zero arguments is the whole security model, and the file asserts it.** An
overload taking a customer id would make this an enumeration oracle for every
customer's name, phone, address history and order history — the same reasoning
that keeps `compute_order_snapshot` service-role-only and made
`preview_loyalty_points` a wrapper. Notably, this file's self-verification is the
strongest of the series: one overload, `pronargs = 0`, and `anon` cannot execute.
Row 85's file checks only the `anon` half of a defect that involved
`authenticated`; this one asserts the exact property its design rests on.

**Applied is not delivered**, again. The client half is merged and wired, but the
screen ships with the next EAS build. `GO_LIVE_READINESS.md` A6 stays ⚠️.

Row **87** is `alert_recovery_email_pairing`, applied 2026-09-09 10:29:49 UTC.
Class B, so the totals moved to **87/88** in an early-count pair that the reconciliation check retracts (nothing above carries it). It does not move the money-path
pair, and it sends nothing: `external_dispatch_enabled` is false, so the branch
it guards is unreachable and the file's own final assertion refuses to land if
that flag is true.

**Row 86's lesson is what shaped this row's verification, and it produced a
distinction worth keeping.** A clean apply proves the text was stored, not that
the function runs. So the new episode sub-query was run **verbatim and read-only
against real data** — 14 historical `recovered` events probed, 0 pairing and 14
not, which is exactly right when the outbox holds no email rows — and then the
function was **called**, inside a transaction aborted by a `RAISE` so nothing
persisted. Both calls returned the bilingual `in_app` pair and no email row, and
the rollback was verified rather than trusted: 0 probe rows anywhere afterwards.

**What could NOT be proven in Production is stated rather than glossed.** With
dispatch off, a paired and an unpaired recovery are indistinguishable live —
which is precisely why applying this now is safe. The pairing behaviour is proven
on the local harness instead, by 10 cases and nine mutants across two rounds.

**The mirrored constant is the part to copy.** The predicate's `attempt_count >= 5`
is only correct while `claim_operations_alert_emails` defaults `p_max_attempts` to
5, which the dispatcher relies on by not passing the argument. Rather than comment
that coupling, the file reads the default out of `pg_get_function_arguments` and
refuses to apply if it has drifted — and that assertion was checked live *before*
sending, not left for the apply to discover. When a constant has to be duplicated,
assert the duplication.

Row **88** is `platform_rollup_suppression`, applied 2026-09-09 12:17:02 UTC.
Class B, so the totals moved to **88/89** in an early-count pair that the reconciliation check retracts (nothing above carries it). It does not move the money-path
pair, `_pre_stranded` is byte-identical before and after, and nothing moved —
outbox still 156 rows, 0 on `email`, dispatch still false, and **0 open alerts**
at apply time so no identity could churn.

**Its behaviour IS provable in Production, which row 87's was not, and the
difference is worth naming.** `operations_alerts_derive` is `stable` and pure
over its arguments, so four synthetic snapshots were passed to it live and
read-only — the ordinary duplicate, both #354 review cases, and the two-driver
mute — and all four behaved as designed. Row 87's guard sat behind a disabled
flag and could only be proven on the harness. When a function's behaviour is a
function of its arguments alone, prove it against the live definition; that is
strictly better evidence than a local chain.

**A hashing trap, and it is the second of its kind here.** Both pre-computed body
hashes came out exactly ONE BYTE short, which reads exactly like the transcription
error an inline apply is checked for. It was not: `prosrc` includes the newline
*before* the closing `$$`, and the extraction had cut at `'\n$$;'` rather than
`'$$;'`. Row 81 recorded the `md5(prosrc)` versus `md5(pg_get_functiondef)` basis
trap; this is the same lesson moved from the basis to the boundary. **Check the
span before reporting a mismatch.**

**Two review findings shaped the final design and both generalise.** Suppressing
on *any* rollup critical let an alert about a different state silence a muted
higher-precedence driver — so the predicate is now stated over the subsystems
whose state equals `overall_state`, and requires *every* driver explained. And
the decision originally ran before the wrapper appended a critical condition, so
the duplicate returned; it now runs in the wrapper on all five return paths.
Together: **correlate an aggregate with the specific thing that drove it, and
judge a set only once the set is complete.**

Rows **73–75** were all written on 2026-08-28, and only one of them was written
by the session that performed the application. **73 and 74 began as GAP ROWS and
were CLOSED on 2026-09-02** — and how they were closed is the part worth reading.

They were written from a live read alone, recording that the two migrations were
applied and under which versions, with approval, timing, mechanism and
verification left blank because that session did not hold them. The detail was
never actually lost: it had been written on the day of the apply in **PR #282**,
which sat open and unmerged for six days while this table said it was unknown.
Nobody had to reconstruct anything — somebody had to look at the open pull
requests. That is the §15 lesson arriving from the other direction: a stale
picture of what exists is as costly as a stale picture of a branch.

**The recovered claims were corroborated before being adopted, not trusted.** For
each file the repository sha256 prefix computed on 2026-09-02 matches the hash
#282 recorded, and the live version stamp matches its claimed apply time to the
second. **The fingerprint columns were measured independently rather than
imported**, because #282's hashes compare a repository file to a repository file
and prove nothing about live content — §4's transform was run on both sides, and
only because it matched did `repo skel` / `live skel` / `class` move from `?` to
`=`/`B`. Had it not matched, those columns would have stayed `?` with the
provenance still filled in.

**75** is
`customer_order_state_inflight`, applied 2026-08-28 18:22:28 UTC (§39), and it
follows the same not-applied-for-a-while pattern as its predecessors — but
briefly: PR #287 merged at **18:17:34 UTC** and the application landed
**4 minutes 54 seconds later**, so the two-unapplied-file state that CLAUDE.md §8
warns about existed on the default branch for under five minutes.

> **Fingerprint normalisation, stated once.** The `=` on rows 59–60 was computed
> with §4's documented transform and verified equal on both sides. The absolute
> md5 values quoted on those two rows are **not** comparable with the ones quoted
> on rows 57–58, which were produced under a different normalisation by an
> earlier session. Equality against the row's own repository file is what the
> column encodes, and that is what was checked; do not diff the strings across
> rows.

**§4 is authoritative for the class algebra**, and reconciled the full set
exactly **as of 2026-08-07**: `A 8 + B 54 + C 3 + H 3 = 68` repository files,
`A 8 + B 54 + C 3 + F 5 = 70` live rows. It has not been recomputed from live
data since; §1's own paragraph carries a 2026-08-22 snapshot (97 files / 103 rows),
superseded by the note directly beneath it, which gave **107 files / 112 rows**
as of 2026-08-26 (not the current totals; see the block at the top of §1). The rows
between 2026-07-29 and 2026-08-22 have deliberately **not** been re-derived —
doing so is a mechanical expansion with no new information, and the counts it
would produce are already stated in §1 and §4.

**There is no repository-only/UNAPPLIED file** (class E is empty — *as of
2026-08-22 when this was written; it is true again at 2026-11-26, but only
because rows 122 and 123 are now class B, and no row of the table below is
class E*). The live-only F-class rows carry no repository file. This is a history divergence, not drift.

## 6. Why `db push` is unsafe

Currently **eight** repository versions match live migration-history versions:
the three aligned July-14 migrations (`20260714070000`, `20260714090000`,
`20260714130000`) and the five account-deletion migrations (`20260715120000`,
`20260715130000`, `20260716160000`, `20260716170000`, `20260716180000`), whose
repository filenames were applied under matching version stamps. The Supabase
CLI compares by **version**, so it would still consider the remaining
**60 repository files** (68 − 8) unapplied and attempt to replay them against
production — even though **every one of them is in fact already applied**.
Eight shared versions do **not** make `db push` any safer; the permanent
production prohibition stands, because 60 repository versions still do not
match live history, content boundaries differ for consolidated/split
migrations, and replaying historical migrations against a live database remains
unsafe regardless.

> The count grows with every migration applied through `apply_migration`, since
> each one stamps a fresh apply-time version. It was 53 against 61 files, then
> 58 against 66; it is now **60 against 68**. `db push` gets *more* dangerous
> over time, not less.
>
> *Dated 2026-08-07: "68" is that day's file count. The repository holds 169
> migration files at 2026-11-26, so the same arithmetic would give 161 (169 − 8)
> if the eight shared versions are still the only aligned ones, which has not
> been re-derived. The conclusion is unchanged.*

Risks:

- **historical replay** of the entire schema against a live database;
- **seed/data re-execution** (integration seeds, settings rows);
- **DO-block re-execution** (assertion/normalization blocks);
- **partial failure** mid-batch, leaving a half-applied, half-recorded state;
- **duplicate or misleading history rows** (53 junk records even on success);
- **incorrect skip/replay behavior around consolidated migrations** — the
  repository's `checkout_sessions.sql` and the loyalty-era files do not map
  1:1 onto live rows, so no version-based comparison can treat them correctly;
- **re-running the refund scheduler migration would abort at its own guard**:
  `20260729090000_payment_refund_scheduler.sql` raises when a cron job named
  `payment-refund-worker` already exists, and the job row exists on Production
  (§21 records that it was disabled, not removed). The apply is one
  transaction, so nothing changes, but the abort lands mid-batch (see the
  partial-failure bullet above). *Corrected 2026-11-26: this bullet used to
  say the replay would re-create and re-activate the job.*

## 7. Why `migration repair` is not recommended

- Content **boundaries differ** for the loyalty-era files and the
  checkout-sessions trio: there is no truthful version mapping for a
  consolidated or split history — repair would create **false equivalence**.
- Version repair cannot fix the three `SAME_NAME_DIFFERENT_CONTENT` drifts.
- There is **no production schema defect** requiring repair; the schema is
  functionally aligned.
- Repair therefore offers **no functional benefit** today, while adding real
  risk of a future `db push` replaying or skipping the wrong migrations.

## 8. Approved strategy

- **Strategy C (adopted):** this authoritative mapping ledger, with both
  historical timelines preserved untouched.
- **Strategy D (adopted):** individually owner-approved live migrations via
  MCP `apply_migration`, per the workflow in §9.
- **Strategy E (optional, future):** create NEW environments (e.g. staging)
  from the repository migrations on an empty database, keeping production
  history preserved separately (§11).
- **Strategy A (rejected for production):** repairing live history versions to
  repository filenames — see §7.
- **Strategy B (rejected for production):** renaming/rewriting repository
  migration files to match live versions — rewrites reviewed git history and
  still cannot express the differing content boundaries.

## 9. Approved future production migration workflow

**A. Repository preparation**
1. Create ONE migration file with a stable repository version/name.
2. Review it in a PR; run tests/static validation.
3. Obtain a Codex review on the final head.
4. Merge only after explicit owner approval.

**A-note — a migration must keep the argument names clients send.** PostgREST
resolves `supabase.rpc('fn', { … })` by the function name AND the argument
names. Renaming or dropping a parameter of a function a client calls, or adding
one with no DEFAULT, therefore breaks that call with `PGRST202`. On the customer
app that break outlives the fix: an installed iOS or Android build keeps the
call shapes it was built with, because there are no over-the-air updates, until
a new store build reaches each customer.

Until 2026-11-11 nothing caught it for the RPCs clients actually call. Most SQL
suites call these functions positionally (`manual_only_pos_resend_test.sql`
passes a bare uuid), so a rename replays and passes: the 2026-11-11 reliability
assessment renamed `request_customer_pos_resend`'s `p_order_id` to `p_id` and
that suite still exited 0. The one exception is `compute_campaign_discount`.
`discounts_campaigns_test.sql` and `promo_disclosure_test.sql` call it by name,
so renaming any of its parameters already failed the SQL suites; its only client
call, `src/lib/campaigns.ts`, is not wired into any surface.

Now `apps/mobile/src/services/rpcContractParity.test.ts` replays this directory
in filename order (overloads, function drops and renames included) and fails CI
unless every `supabase.rpc` call in `apps/mobile/src` and `src` is accepted by
exactly one live definition. It refuses, rather than skips, what it cannot
follow: a call it cannot read; function DDL in a DO block, a function body or a
string it may EXECUTE, when that DDL mentions a called function; and any DROP …
CASCADE of a table, view, type, domain, schema, extension or language, or DROP
OWNED, because each can remove a function without naming it. In a review
experiment on a local PG16 replay (2026-11-12, never Production), a rebuild of
`push_devices` ending in `drop table … cascade` applied cleanly and took
`register_push_device` with the table's rowtype, while the test still counted
it live and passed. Write such a drop without CASCADE and drop the dependent
functions by name, so that Postgres refuses rather than removes.

**It compares source with source.** A rename made on both sides passes it and
still breaks every installed build, which keeps sending the old name. Keep the
old name accepted, as a parameter with a DEFAULT, until no supported build
sends it.

**A-note — CI now applies a change's migrations to a database that holds rows,
and reports what they did (report-only since 2026-11-12).** Every other SQL stage
replays the chain onto an EMPTY database, so no backfill had ever met a row in
CI: with `20260801120000`'s normalization mutated to demote every default
address, the whole run stayed green. `.github/sql-ci/existing-data.sh`, called
from `run.sh`, builds the schema from the migrations that predate the change,
writes a small production-shaped fixture through the real RPCs
(`.github/sql-ci/existing-data.sql`), applies the change's files one transaction
each, asserts a handful of invariants (no NOT VALID constraint added, no
business row lost, one default address kept, balance equals ledger, one `earn`
per order, an order can still be placed and settled) and prints a fingerprint
diff of every table whose existing rows changed. That mutant now fails it.
**It does not replace step B below**: synthetic rows prove only the shapes they
contain, and Production holds shapes this fixture does not. It is report-only
until it has run clean on real pull requests; making it blocking is one line
(`SQL_CI_EXISTING_DATA_BLOCKING: '1'` in `sql-suites.yml`) and an owner decision.

**A-note — the idempotence replay runs on a throwaway clone, not on the database the
suites use (changed 2026-11-22).** `run.sh` used to re-apply the whole chain onto
the template database in place and then clone that template for every suite. A
replay re-runs every older file, and an older file whose pre-image check no longer
matches a body a LATER migration moved refuses and rolls back, so the suites ran
against a mixed state in which some functions held older bodies: a state no
Production database has. It surfaced when a migration moved `claim_order_refund`:
the replay of `20261016120000` then refused, the watchdog function stayed at an
older body, the watchdog matrix and six refund and POS suites failed, and
`order_refund_claim_liveness_test.sql` blocked on a row lock (the older claim body
does not skip locked rows) until the 20-minute job limit. The replay now runs on a
clone of the freshly built chain (`sma_chain_replay`), is still REPORT ONLY, and
the clone is dropped before `harness.sql` and the seed go onto the template.
Measured on the same chain with and without the change: with it, 100 suites pass,
2 are quarantined and 0 fail; without it, the liveness suite stalled past nine
minutes before it was stopped. The consequence for migration authors: a file no
longer has to keep every EARLIER file's replay working for its own suites to be
meaningful, though a file should still re-run cleanly where it can (§72 is an example). The replay-state guards already in `20261013120000` and
`20261016120000` are harmless and stay as they are.

**B. Pre-live gate** (all read-only)
1. Verify the repository base commit.
2. Verify the current live migration count and latest version.
3. Verify the expected live object state (the migration's preconditions).
4. Capture rollback SQL for every change the migration makes. It is valid only
   against the schema it was captured from: before it is ever run, re-derive it
   and check its callers in the live function bodies (`ROLLBACK.md` §5). Two
   documented rollbacks are marked UNSAFE (§25, §27); *corrected 2026-11-26:
   those are not the only ones.* The rollbacks recorded in §17, §18, §19, §22
   and §23 carry the same defect and are each now marked as valid only against
   the schema of their apply date. A recorded rollback is never a safe thing to
   run; re-derive it.
5. Verify the migration has not already been applied **semantically** (object
   state, not just history rows).
6. Record before-state fingerprints for everything the migration touches.
7. **Re-hash the MERGED file, and check the recorded value against it.** The
   fingerprint written when a migration was drafted is not evidence about the
   file that will be applied; only the merged copy is.

**B-note — a recorded fingerprint can go stale silently, and once did.**
`20260910120000_loyalty_multipliers.sql` had its sha256 recorded in CLAUDE.md
from the pre-review draft (`4a5a174d…`, 1 099 lines). Review then found a
campaign-enumeration oracle — `loyalty_multiplier_for` was granted to
`authenticated`, and because it takes `p_at` a customer could probe it to
enumerate targeted and not-yet-started campaigns that the table's `is_staff()`
select policy hides. The 16-line fix landed; the recorded hash did not move. A
**squash merge puts the file change and the now-stale record in the same
commit**, so no diff looks inconsistent and no reviewer sees a mismatch. It
survived from 2026-09-08 to 2026-09-09.

The file was always correct — it carried the fix. What was damaged was the
control: at apply time the re-hash would mismatch, and a stale record cannot be
told apart from a tampered file, which is the single distinction the fingerprint
exists to make. An alarm that cannot be explained is worse than no alarm,
because the tempting response is to "correct" the record.

`scripts/check-recorded-hashes.mjs` now fails CI on any sha256 recorded in
`CLAUDE.md` or `docs/**.md` that matches no file in the tree, and runs in the
`Documentation (generated + ownership)` job. It is deliberately format-agnostic
— the prose records hashes as table cells, inline spans and parenthesised byte
counts, and a parser binding each hash to a filename would be brittle exactly
where it matters — so it asserts only that every recorded hash matches *some*
file. That is weaker than a per-file binding and sufficient, because a stale
hash matches nothing. It checks the whole tree rather than the diff, since a
hash goes stale when the **file** moves away from it, a change the record's own
diff never shows.

**C. Apply**
1. Apply **exactly the reviewed migration content** using MCP
   `apply_migration` — nothing added, nothing removed.
2. No `db push`. No batch replay. No unrelated SQL in the same operation.

**D. Version alignment** (separate, explicitly approved live history write)
1. `apply_migration` stamps an apply-time version (CONFIRMED behavior).
2. Updating that generated version to the repository filename version is a
   **separate live history write requiring its own explicit owner approval**.
3. It must affect **exactly one row**; the target repository version must not
   already exist in `schema_migrations` (the column is the primary key).
4. Identify the row by **name + generated version + SQL fingerprint together**
   — never by name alone.
5. Abort if more or fewer than one row matches.
6. Never perform broad migration-history repair under this step.

**E. Verification**
1. Verify the exact object/grant/policy changes the migration promised —
   nothing more, nothing less.
2. Verify the `schema_migrations` row and its SQL fingerprint.
3. Verify migration count and latest version.
4. Run the relevant Security/Performance Advisors.
5. Run application smoke tests.
6. Update this ledger (§5) and document the final state.
7. **Verify writes in a separate statement.** A data-modifying CTE is not
   visible to sibling SELECTs in the same statement; reading back in the same
   statement can report a successful write as absent (§20).

## 10. Completed migration: trigger-function EXECUTE hardening (Stage 4)

`supabase/migrations/20260714130000_trigger_function_execute_hardening.sql`

- **Status: merged, applied to production, version-aligned, verified —
  COMPLETE.**
- **Application date:** 2026-07-14.
- **Application method:** MCP `apply_migration` (exact merged file content;
  Stage 4A) — **not** `db push`.
- **Generated version:** `20260714153905` (apply-time stamp).
- **Version alignment:** a separately approved, exactly-one-row version
  update changed the recorded version to the final aligned version
  **`20260714130000`** (Stage 4B); only the version column changed.
- **Migration count after completion:** **39**.
- **Effect (verified):** PUBLIC/anon/authenticated EXECUTE removed from
  `public.handle_auth_user_phone_confirmed()`,
  `public.set_lazywait_initial_sync()` and
  `public.stamp_payment_record_ts()`; the explicit `service_role` EXECUTE
  entry remained. **Provenance of that entry (CONFIRMED, not drift):**
  Supabase's platform default function privileges (`pg_default_acl`) grant
  EXECUTE on every postgres-owned function to anon/authenticated/
  service_role at creation time — the hardening migration revoked the
  first two plus PUBLIC, and the platform-default service_role entry
  remains. No repository or live-only `GRANT` statement is involved, and
  any environment created from these repository migrations on a Supabase
  project reproduces the identical end-state. Function bodies, owners,
  SECURITY DEFINER/INVOKER state, `search_path` and all three trigger
  definitions unchanged; Security Advisor trigger-function findings
  cleared; business tables and push state untouched.

## 11. New environment guidance

- Production history must **not** be copied or "repaired" simply to create a
  new environment.
- A new staging environment should be created by applying the repository
  migrations, in order, to an **empty database**.
- The resulting schema and any test data must be verified independently
  (advisors + application test suite) before use.
- Production and new-environment migration histories **may legitimately
  differ**; each environment gets its own ledger section if tracked here.
- A new environment built this way **will** schedule `payment-refund-worker`
  as active, because the scheduler migration schedules it. While the payment
  postponement (§21) stands, disable that job immediately after building the
  environment. *Superseded 2026-11-26: the postponement no longer stands (see
  the note under §21's heading), so this is not a standing instruction.
  Whether a rebuilt environment should run the refund worker is an owner
  decision the repository does not record; what still holds is that a rebuild
  schedules the job as active, so check its state after building one.*

## 12. Historical audit reference

- Original audit date: **2026-07-14**
- Audited production project: **`wxfmmnihidsdyemasstf`**
- Originally audited repository base:
  **`a058e2b436774c323f50320a2a32b44b8dc5ccfe`**
- **Ledger update (Stage 4):** Stage 4A application completed **2026-07-14**;
  Stage 4B version alignment completed **2026-07-14**; repository base used
  for the live operation:
  **`efb92aaf68c0e3331de7cda51903539a85835df6`**; current documented live
  migration count: **39**; current documented latest version:
  **`20260714130000`**.
- **Ledger update (2026-07-20):** the Lazywait POS sync scheduler
  (repository `20260720120000` → live `20260720075244`) was owner-approved,
  applied via MCP `apply_migration`, and verified — see §13. Documented live
  migration count at that point: **45**; latest live version:
  **`20260720075244`**. Repository base (default branch) for the live
  operation: **`c6579e6414106abb6940ea4a19e789fec9754c04`**.
- **Ledger update (2026-07-29):** ten migrations applied in three waves
  (§20) — eight of them closing a Production incident caused by the database
  running eight migrations behind the deployed frontend. Live migration count
  after the wave: **62**; latest live version: **`20260729112238`**; repository
  files on the default branch: **61**; unapplied files: **0**. Default-branch
  head for the final wave: **`e36fff1`** (PR #112 squash). This revision of the
  document also corrects §1, §4, §5, §6, §17, §18 and §19, which had continued
  to describe migrations as pending or repository-only after they were applied.
  The five account-deletion migrations remain to be itemized in §4/§5
  (documentation gap; see §1). *(Superseded: §4 itemizes them, "A is 8, not 3";
  §5 still has no row for them — noted 2026-11-26.)*
- This ledger records the state as of the **2026-07-29** update *(and has been
  extended by dated entries since; its current position is the block at the top
  of §1, not this sentence — noted 2026-11-26)*. It **must be
  updated after every approved live migration application** (new §5 row +
  fingerprints recorded), and re-validated if any tooling other than the §9
  workflow ever touches `schema_migrations`.
- **Expected classification of a newly applied migration.** **Class B**
  (`SAME_CONTENT_DIFFERENT_VERSION`) is the normal, expected result immediately
  after `apply_migration`, because the tool stamps a **generated apply-time
  version** that differs from the repository filename version — this is exactly
  what happened for all ten 2026-07-29 applications and for the Lazywait
  scheduler before them (repo `20260720120000` → live `20260720075244`, §5 row
  39 / §13). **Class A** (`EXACT_MATCH`) applies **only** when the live version
  already exactly equals the repository version, or after a **separate,
  explicitly owner-approved §9-D version-alignment** write changes the live
  version to match. Applying a migration **never** requires, implies, or
  pressures maintainers to perform a version-alignment write; version alignment
  is optional, separate, and needs its own explicit owner approval. **No
  version-alignment action is authorized by this documentation PR** *(the PR of
  2026-07-29 that wrote this bullet; the rule is that no document authorizes
  one, and a version alignment needs its own explicit owner approval)*.

## 13. Completed migration: Lazywait POS sync scheduler (2026-07-20)

`supabase/migrations/20260720120000_lazywait_sync_scheduler.sql`

- **Status: merged (PR #67, squash `c6579e6414106abb6940ea4a19e789fec9754c04`),
  owner-approved, applied to production, verified — COMPLETE.**
- **Application date:** 2026-07-20.
- **Application method:** MCP `apply_migration` (exact merged file content) —
  **not** `db push`, **not** `migration repair`.
- **Repository version:** `20260720120000`. **Generated live version:**
  `20260720075244` (apply-time stamp). **Not** version-aligned — no §9-D
  history write was performed, so the repository and live versions
  intentionally differ (classification **B**, `SAME_CONTENT_DIFFERENT_VERSION`).
- **Owner approval:** explicit owner approval for this activation was given in
  the working conversation (create the Vault URL entry + apply the migration),
  per §2 rule 8. Merge approval (PR #67) and apply approval were separate.
- **Live migration count after completion:** **45**.
- **Verified objects (post-apply, read-only):**
  - `public.lazywait_sync_requests` — durable per-tick run ledger; RLS enabled;
    all client grants revoked; service-role-only; no secret/customer/order-data
    columns.
  - `public.lazywait_sync_cron_health` — durable health view; service-role-only;
    exposes no secret/headers/response body/customer data.
  - `public.invoke_lazywait_sync_processor()` — `SECURITY DEFINER`, pinned
    `search_path`, service-role-only `EXECUTE` (no PUBLIC/anon/authenticated).
  - cron job **`lazywait-sync`** — jobid 2, schedule `* * * * *`, active; the
    stored command is only `select public.invoke_lazywait_sync_processor();`
    (no secret, token, Authorization header, or project URL). Exactly one such
    scheduler exists; the pre-existing `account-deletion-processor` cron
    (jobid 1) is unchanged.
- **Live health verification:** across **five-plus consecutive one-minute
  ticks** the driver reconciled to `success_2xx` / **HTTP 200** (Edge Function
  `lazywait-sync` `POST | 200`), with **no** `auth_failed` / `preflight_failed`
  / `driver_error` / `rate_limited` / `server_error_5xx` / `timeout` /
  `transport_error` / unexpected `expired_unknown`, and **no** duplicate cron
  executions.
- **Vault:** contains only the **non-secret** project URL
  `lazywait_sync_project_url` (created exactly once; value
  `https://wxfmmnihidsdyemasstf.supabase.co`). The Lazywait
  `sync_trigger_secret` is **not** stored in Vault — it remains sourced live
  from `integration_settings.secret_config` and is passed byte-for-byte.
- **Backlog / data safety:** the eligible sync backlog was **0 before and
  after**; **no** new/duplicate Lazywait/POS ticket was created; **no** real
  test order or payment was created.
- **Scope (unchanged):** no change to payment verification, order intake, the
  `lazywait-sync` worker, the Lazywait Create Order payload mapping, delivery
  behaviour, or POS logic; no Edge Function deployed or edited; no unrelated
  cron modified; no audit/business log deleted.
- **Config invariants (verified in the applied function):** every-minute
  schedule; bounded `{"limit":5}` batch; 140 000 ms pg_net timeout; 15-minute
  `expired_unknown` threshold; 14-day ledger retention on every path; trigger
  secret from `integration_settings`; project URL from Vault; no second
  scheduler.
- **Follow-up (documentation debt):** the five account-deletion migrations
  applied after Stage 4 (§1) are not yet itemized in §4/§5 and should be
  reconciled in a separate documentation PR.

---

## 14. Completed migration: Lazywait sync health summary (2026-07-21)

`supabase/migrations/20260721150000_lazywait_sync_health_summary.sql`

- **Status: merged (PR #71, squash `4c3d0bdcb419659aaefae21510fcc84e318cfea0`,
  PR head `213197aceed785a2fa766c48b8872fd801a4e973`), owner-approved, and
  APPLIED to production on 2026-07-21** via MCP `apply_migration` with the exact
  merged file content (sha256 `0f4de301255c0005f7345ee2a1f63bbbba07ac408b235400b7f58ccaa47dc829`).
- **Live version:** generated apply-time `20260721113811`
  (`lazywait_sync_health_summary`) — class **B** vs the repository filename
  version `20260721150000`; **no** §9-D version-alignment write performed.
- **Scope — observability only.** One new function
  `public.lazywait_sync_health_summary()` (SECURITY DEFINER, `search_path=public`,
  STABLE, EXECUTE revoked from PUBLIC/anon/authenticated, granted to
  service_role only). Read-only over `lazywait_sync_requests`, `cron.job` and
  the orders sync-state columns. **No change** to
  `invoke_lazywait_sync_processor`, the cron schedule/frequency, the
  lazywait-sync worker, payment, order intake, the Lazywait payload mapping,
  POS logic, Vault, secrets, integration settings, orders, or customer data.
- **Pre-live gate (recorded before apply):** scheduler migration live
  (`20260720075244`); cron job `lazywait-sync` jobid 2, `* * * * *`, active;
  `lazywait_sync_requests` present (1 664 rows); target function absent;
  zero name/version collisions; 47 live rows before apply → 48 after.
- **Post-apply verification:** function exists with the exact expected
  properties and grants (anon/authenticated denied, service_role allowed);
  live output contains exactly the 15 documented keys and no secret/header/
  body/customer data.
- **Initial health reading (11:38:34 UTC, same minute as apply):**
  `overall_state = healthy`, `cron_active = true`, latest tick 11:38:00,
  latest observed response HTTP 200 (11:37:01, age 93 s), streaks 0/0,
  due orders 0/0.
- **Steady-state reading (11:41:21 UTC, after three further one-minute ticks):**
  `overall_state = healthy`, `cron_active = true`, latest tick 11:41:00,
  latest observed response HTTP 200 (11:40:00, age 80 s),
  `consecutive_http_401 = 0`, `consecutive_5xx_or_timeout = 0`,
  `due_pending_failed_orders = 0`, `due_without_success_since = 0`.
  (The `latest_failure` field shows a historical 502 from 08:13 UTC — pre-apply
  history surfaced for operator context; it does not affect the streaks or the
  state.)
- **Operator usage:** the service role calls
  `select public.lazywait_sync_health_summary();` — state rules and the
  3-minute tick / 5-minute success staleness thresholds are documented in the
  migration header. An HTTP 2xx proves the worker invocation completed, not
  that every due order synced; per-order outcomes stay in `orders` /
  `integration_sync_logs`.

## 15. Completed migration: Order Integrity Watchdog (2026-07-22)

**Observe-only, shadow-mode monitoring.** Owner-approved application of the merged
Order Integrity Watchdog migration to Production.

- **Repository file:** `supabase/migrations/20260721170000_order_integrity_watchdog.sql`
- **Merged commit:** `411c7c9d82392dc7e7aaa6f74d942294361a5b47` (PR #73, squash of
  `feature/order-integrity-watchdog`; clean Codex review on `1cdd787`).
- **Applied repository content SHA-256:**
  `8f8392bc6b818177cddfc983772f3337155f61d5977245435c05fe833e8c0e89` (53991 bytes),
  read directly from the merged default branch.
- **Generated live version:** **`20260722053151`** (name `order_integrity_watchdog`).
  Class **B** (same content; apply-time version differs from the repository
  filename version `20260721170000`).
- **Method:** MCP `apply_migration` (single call, byte-exact merged content, no
  edits). No `db push`, no `migration repair`, no SQL-editor/untracked DDL.

**Pre-live gate (all passed):** default-branch SHA `411c7c9`; migration present at
that commit; latest live version was `20260721113811`; Production had zero
`order-integrity-watchdog` cron jobs / zero watchdog tables / zero
`public.order_integrity_*` functions / no watchdog migration row; existing jobs
`account-deletion-processor` (jobid 1) and `lazywait-sync` (jobid 2) active;
dependencies `orders`, `payment_records`, `checkout_sessions`, `profiles`,
`is_staff()`, `is_admin()`, `lazywait_pos_ref_is_usable(text)`, `pg_cron` all
present; no name/cron collision. Safe pre-apply baseline (counts only): 17 orders
all pickup, all `pending` payment (0 paid); sync states synced=13,
awaiting_payment=3, skipped=1; payment_records 6 failed + 3 initiated (0 paid);
all 11 supported-rule predicates 0.

**Objects created (isolated, additive):** 4 tables
(`order_integrity_config`/`_runs`/`_incidents`/`_alert_outbox`), all with RLS
enabled and no `anon`/`authenticated` direct grants; 7 functions, all
`SECURITY DEFINER` with `search_path=public` — `order_integrity_watchdog()` and
`order_integrity_health_summary()` **service-role-only**, and
`order_integrity_admin_summary`/`list_incidents`/`incident_timeline` (is_staff
gated) + `acknowledge`/`suppress` (is_admin gated) granted to `authenticated`;
config seeded with exactly one valid row for `rule_enabled` (object),
`abandoned_awaiting_payment_since` (timestamp), `excluded_order_ids` (array).

**Cron verification:** exactly one job `order-integrity-watchdog` (jobid 3),
schedule `*/2 * * * *`, command `select public.order_integrity_watchdog();`,
`active = true`, no secret/token/URL in `cron.job`. No existing job was changed;
the every-minute `account-deletion-processor` and `lazywait-sync` cadences are
unchanged.

**Shadow-mode observation (read-only):**
- Initial `order_integrity_health_summary()` (05:32 UTC, after the first
  scheduled run): `healthy`, cron active, `rules_evaluated=11`, 0 incidents.
- After 6 scheduled runs (through 05:42 UTC): **6 runs, all `success`**, 0
  non-benign failures, `rules_evaluated=11` each; `overall_state = healthy`,
  `watchdog_cron_active = true`, `open_critical_count = 0`, `open_warning_count = 0`,
  `acknowledged_count = 0`, `suppressed_count = 0`, `latest_incident = null`,
  `incidents_opened_last_24h = 0`, `incidents_resolved_last_24h = 0`.
- **Incidents:** 0 total, 0 unresolved.

**Observe-only safety (verified):** after 6 runs, `orders` = 17 and
`payment_records` = 9 (unchanged from baseline), `lazywait_sync_state`
distribution unchanged (synced=13, awaiting_payment=3, skipped=1), all
`payment_status` still `pending`. Writes occurred only in the four watchdog
tables. The watchdog created/cancelled no order, touched no payment or POS/Lazywait
state, called no external provider, and sent no notification.

**Alert dispatch remains DISABLED.** The `order_integrity_alert_outbox` is
populated only (0 rows so far; 0 `sent`); no sender exists. Enabling alert
dispatch, provider-side reconciliation, and any automatic remediation are
separate future deliverables, each requiring its own explicit owner approval.

**UI activation:** the capability-gated **Order Integrity** admin tab reveals now
that `order_integrity_admin_summary` is live and granted to `authenticated`
(it stayed hidden while the RPC was absent); triage controls render for admins
only, accountants/staff are read-only, and customers have no access.

## 16. Applied migration: Operations Health Center (Production rollout, class B)

**Read-only observability. MERGED and APPLIED to Production on 2026-07-22
(class B).** This entry records the migration that shipped with PR #75. It was
squash-merged, then applied to the Production project `wxfmmnihidsdyemasstf` via
the owner-approved MCP `apply_migration` workflow, and now has live
`schema_migrations` row `20260722113923`.

- **Repository file:** `supabase/migrations/20260722100000_operations_health_center.sql`
- **Applied content SHA-256:**
  `c86412dd413e26ce8d4db8fa43b79173781a9c98226dcb65a9f64f9d04ac2602` (33 198 bytes
  — the merged file on `claude/project-build-ie4b56`). *(The `0b231cdc2a07…`/26 578-byte
  hash previously recorded here was a stale pre-merge PR draft revision, corrected in
  this reconciliation.)*
- **PR:** #75 (`feature/operations-health-center`) — squash-merged `91c11b7`.
- **Live version:** **`20260722113923`** (name `operations_health_center`) —
  class **B** (`SAME_CONTENT_DIFFERENT_VERSION`: same reviewed content; the
  apply-time generated version differs from the repository filename version
  `20260722100000`). Applied **2026-07-22** via MCP `apply_migration` with the
  exact merged file content — never `db push` or `migration repair`. Rollback was
  not required.

**Ledger order.** Filename version `20260722100000` sorts **after** its two runtime
dependencies `20260721150000_lazywait_sync_health_summary` (live `20260721113811`)
and `20260721170000_order_integrity_watchdog` (live `20260722053151`), but **before**
the later migrations that build on it —
`20260723090000_smart_operations_alerts_digest`,
`20260723120000_activate_operations_alerts_digest_cron` and
`20260723140000_operations_automation_cron_health`. A clean rebuild therefore applies
it **after both source functions exist** (not last); the alerts/digest engine that
depends on `operations_health_overall_state()` applies afterwards — see the
dependency-ordering note under **Rollback**.

**Purpose.** Adds a read-only Operations Health Center aggregate for the Admin
Dashboard — its client-facing RPC `operations_health_summary()` is staff-gated
(`is_staff()`), while its internal `operations_health_overall_state()` helper is
`service_role`-only and never client-callable (see **Objects created** below). It
composes the existing authoritative
`lazywait_sync_health_summary()` and `order_integrity_health_summary()` outputs
with safe database/cron aggregates for account deletion, payments, push, email and
OTP, so staff can see what needs attention without touching secrets, provider
payloads or customer data.

**Objects created (additive; no tables/cron/triggers).** Two functions only:
- `public.operations_health_overall_state(text,text,text,text)` — IMMUTABLE SQL,
  `search_path=public`; EXECUTE revoked from PUBLIC/anon/authenticated, granted to
  `service_role` only (not client-callable). Deterministic precedence
  `configuration_error > failing > degraded (degraded|unavailable) > healthy` over
  the four critical monitored subsystems.
- `public.operations_health_summary()` — `SECURITY DEFINER`, STABLE,
  `search_path=public`; `is_staff()` gate raising `42501` for non-staff; EXECUTE
  revoked from PUBLIC/anon, granted to `authenticated`. Each subsystem is wrapped
  in its own `BEGIN/EXCEPTION` so one unavailable source degrades only its own card
  and returns a `safe_error_code` (SQLSTATE) instead of crashing the page. It reads
  `secret_config` only to derive a boolean and never returns it; it returns no PII,
  secrets, raw provider payloads, tokens or cron commands.

**Dependencies (must exist at apply time).** `is_staff()`;
`lazywait_sync_health_summary()` and `order_integrity_health_summary()` (invoked
dynamically, so a missing source fails only its card); tables `integration_settings`,
`account_deletion_requests`, `payment_records`, `push_devices`, `notification_log`,
`order_integrity_incidents`; `cron.job` and `cron.job_run_details`. All are present
in Production today.

**Validation performed (repository / throwaway PG16 harness, not Production).**
Full migration chain applies clean from an empty database with the ops-health
migration last; idempotent re-apply is clean; the SQL suite
`supabase/tests/operations_health_center_test.sql` passes all cases (object/security
contract, overall-state matrix, staff gate, safe-shape/no-PII, truthful
optional-integration states, missing-optional-config isolation, read-only
guarantee). Frontend gates pass: `tsc --noEmit`, vitest, `vite build`, mobile web
build, mobile `tsc`.

**Production application (completed 2026-07-22).** Applied via the §9 workflow:
owner-approved merge first (PR #75, squash `91c11b7`), then a separate owner-approved
apply. The pre-live gate recorded the then-current latest live version and confirmed
both source health functions and all dependency tables existed with no
`operations_health_*` name collision; applied via MCP `apply_migration` with the exact
merged content → live `20260722113923`. **Post-apply verification (CONFIRMED):** both
functions exist with the expected SECURITY DEFINER/IMMUTABLE properties and pinned
`search_path`; grants are correct (anon/public denied; `authenticated` allowed on the
summary; the state helper service-role-only); `operations_health_summary()` returns
only the safe documented keys; the owner's manual Admin-UI smoke test passed. **No
provider calls, messages, cron-schedule changes, Edge Function deploys, payment
operations, or Production data changes occurred** during the application.

**Rollback.** The feature is isolated and read-only, but rollback is **no longer a
plain function drop**. The later Smart Operations Alerts & Daily Digest engine
(`20260723090000_smart_operations_alerts_digest`, applied 2026-07-22) redefined
`operations_health_snapshot_internal()` to call
`operations_health_overall_state(text,text,text,text)` (see that migration's line
`v_overall_state := public.operations_health_overall_state(…)`), and the two
internal automation crons `operations-alerts-evaluator` (`*/5`) and
`operations-digest-generator` (hourly) consume that snapshot. Dropping the Health
Center functions in isolation would therefore **break the snapshot and make the
five-minute evaluator record failures**, not merely remove the Health Center card.
A safe rollback must proceed **in dependency order** within owner-approved
migration(s): (1) unschedule/disable the two automation crons (and any alerts/digest
consumers) so nothing reads the snapshot mid-change; (2) restore or replace
`operations_health_snapshot_internal()` / `operations_alerts_derive()` so they no
longer reference `operations_health_overall_state()`, **or** remove those dependents
in the same step; (3) disable the Health Center UI wiring; (4) only then drop the two
Health Center functions
(`drop function if exists public.operations_health_summary();` and
`drop function if exists public.operations_health_overall_state(text,text,text,text);`).
At its original 2026-07-22 apply time — before the alerts/digest engine existed — the
drop was dependency-free; that is no longer true. Dropping the functions still cannot
affect orders, payments, customer data, integrations or provider state (the migration
creates no tables, triggers or jobs), but it **will** break the alerts/digest
automation crons unless they are handled first. Full detail in
`docs/OPERATIONS_HEALTH_CENTER_ROLLBACK.md`.

**Known limitations.** Observability only — no action can create/cancel/resend an
order, initialize/confirm/refund a payment, change Lazywait/POS state, enable an
integration, rotate/expose a secret, send Push/Email/SMS/WhatsApp/OTP, change a cron
schedule, or acknowledge/suppress/resolve an incident. There is **no external
provider availability probe** in v1, so optional integrations (payment, push, email,
OTP) are reported from database/configuration evidence only and are never marked
`healthy` from `enabled/configured` alone — their normal state is `not_monitored`.
The scheduled-jobs card observed exactly three allowlisted application jobs in v1;
the two internal automation crons were added by the cron-health migration (§17),
applied 2026-07-29. Only an external provider availability probe remains a separate
future deliverable requiring its own explicit owner approval.

## 17. Applied migration: Operations automation cron health (applied 2026-07-29, class B)

**Read-only observability. MERGED and APPLIED to Production on 2026-07-29
(class B).** This entry was recorded as *merged but UNAPPLIED* from 2026-07-23
until 2026-07-29; it is now applied and has live `schema_migrations` row
`20260729074316`.

- **Repository file:** `supabase/migrations/20260723140000_operations_automation_cron_health.sql`
- **PR:** Issue #79 follow-up — merged to `claude/project-build-ie4b56` (commit
  `06c9bb0`, PR #85).
- **Live version:** **`20260729074316`** (name
  `operations_automation_cron_health`) — class **B** (same reviewed content; the
  apply-time generated version differs from the repository filename version
  `20260723140000`). Applied via MCP `apply_migration` with the exact merged file
  content in **Wave A** of the 2026-07-29 remediation (§20) — never `db push` or
  `migration repair`. No §9-D version-alignment write was performed.

**Purpose.** Extends the Operations Health scheduled-jobs card to also monitor the
two INTERNAL automation crons delivered by the alerts/digest engine —
`operations-alerts-evaluator` (`*/5`) and `operations-digest-generator` (hourly) —
with per-cadence staleness windows (evaluator 15 min; hourly digest 130 min) so a
healthy-but-idle sparse job is never mislabelled failing. They are monitored as
NON-CRITICAL jobs, so the platform-critical `database_jobs` rollup (and therefore
overall Operations Health state) is unchanged; a stuck automation cron surfaces as
a WARNING attention item and a truthful `automation_state`.

**Objects changed (additive; no tables/cron/triggers/grants).** Two
`create or replace function` statements only, both idempotent and preserving the
exact prior security contract (`operations_health_snapshot_internal`: SECURITY DEFINER / STABLE / `search_path=public`; `operations_alerts_derive`: STABLE, SECURITY INVOKER, `search_path=public` — corrected 2026-11-24, this line said both were SECURITY DEFINER; grants unchanged):
- `public.operations_health_snapshot_internal()` — the single authoritative health
  core: 5-job allowlist, per-cadence windows, critical-only overall rollup, new
  `automation_state` + `OPERATIONS_AUTOMATION_JOBS_*` warning attention.
- `public.operations_alerts_derive(jsonb, jsonb)` — per-job alert severity now
  follows the job's `critical` flag (the three critical crons stay critical; the
  two automation crons become warning). No other derivation changes.

**Dependencies (present at apply time).** The alerts/digest engine migration
(`operations_health_snapshot_internal`, `operations_alerts_derive`,
`operations_alerts_safe_bool`, `operations_alerts_sanitize_evidence`) and the
activation migration that schedules the two automation crons.

**Note on the job allowlist.** The card monitors a 5-job allowlist. The
`payment-refund-worker` cron created later that day (§5 row 55) is **not** in that
allowlist, so disabling it (§21) does not register as a health regression — which
is correct, but means the Operations Health card is **not** the place to confirm
the refund worker's state. Query `cron.job` directly.

*Dated 2026-07-29 (note added 2026-11-26): the allowlist now holds six jobs, not
five — `branch-availability-sweep` was added by
`20260820150000_sweeper_operations_health` — and the refund worker is no longer
disabled (see the note under §21's heading). The refund worker is still not in
the allowlist, so the advice to query `cron.job` directly still holds.*

**Validation performed (repository / throwaway PG16 harness, not Production).**
`supabase/tests/operations_automation_cron_health_test.sql` (allowlist shape,
per-cadence boundaries, non-critical isolation of overall state, degraded/no-success
automation, critical-cron regression, derive severity-by-critical-flag, safe
projection) plus the updated `operations_health_center_test.sql` (5-job shape) and
`operations_alerts_digest_test.sql` (automation crons pinned healthy) suites.
Frontend gates: `tsc --noEmit`, vitest, `vite build`, mobile web build, mobile `tsc`.

**Rollback.** The feature is isolated and read-only. Re-apply the prior definitions
of the two functions from `20260723090000_smart_operations_alerts_digest.sql` in a
separate owner-approved follow-up migration (never an edit of an applied file).

*Valid only against the schema of 2026-07-29, and UNSAFE today (note added
2026-11-26; `docs/ROLLBACK.md` §5): both functions have been redefined since —
`operations_health_snapshot_internal` by six later migrations (see §25's
rollback note) and `operations_alerts_derive` by five (`20260807170000`,
`20260810113500`, `20260820160000`, `20260914120000`, `20260925120000`).
Re-applying the July bodies silently removes every later change. Derive from
the current bodies instead.*

---

## 18. Applied migration: Order confirmation state machine + refund enrolment (applied 2026-07-29, class B)

**Status: APPLIED to Production on 2026-07-29** (Wave B, §20) → live
`schema_migrations` row **`20260729074810`**, class **B**. This entry was
recorded as *repository-only / UNAPPLIED* from 2026-07-24 until 2026-07-29.

- Repository migration: `20260724120000_order_confirmation_state_machine.sql`
- Issue: **#94** (customer-visible "Order placed" + "Not confirmed" contradiction;
  internal `SM-…` order number exposed to customers)
- Owner approval on record: an explicit, scoped unfreeze of the payment /
  payment-verification / webhook / checkout-session / Lazywait-submission /
  retry / order-state / idempotency / automatic-refund areas for this issue,
  granted in-conversation on 2026-07-24, notwithstanding the CLAUDE.md §6 freeze.
  The Production apply on 2026-07-29 was separately approved as part of the
  incident remediation (§20).

> **Superseded by the payment postponement.** As of 2026-07-29 the owner has
> postponed all payment/refund work pending gateway selection (§21). The objects
> below remain live and intact, but **no automated refund processing runs** — the
> `payment-refund-worker` cron is `active = false`, and zero orders are enrolled.
>
> *Dated 2026-07-29 (note added 2026-11-26): the postponement ended on
> 2026-11-11 and the worker was switched on 2026-11-19; it was read active live
> on 2026-11-24 (see the note under §21's heading). "No automated refund
> processing runs" is no longer true.*

### What it adds (all additive; no applied migration is edited)

| Object | Kind | Purpose |
|---|---|---|
| `orders.pos_customer_retry_count` / `…_last_at` | columns | SERVER-counted manual resends |
| `orders.refund_state` + `refund_required_at` / `refund_completed_at` / `refund_failure_code` | columns | refund lifecycle, guarded by an explicit transition trigger |
| `order_refunds` | table | append-only refund attempt ledger; RLS staff-read-only |
| `pos_confirmation_channel_active()` | function | does this order have a branch-confirmation step at all? |
| `customer_order_state()` | function | THE authority mapping columns → one customer-visible state |
| ~~`customer_pos_resend_eligibility()`~~ | function | pure proven-not-sent + budget predicate. **SUPERSEDED 2026-08-13** by `customer_manual_pos_resend_eligibility()` (8 args) in `20260813143000_manual_only_pos_resend.sql:104`, which is what the redefined `request_customer_pos_resend` calls. The 9-argument version still exists live and is still granted to `authenticated`, but nothing in production reaches it — only `order_confirmation_state_machine_test.sql:198-231` keeps it exercised. It is a pure predicate over its arguments, reads no rows and leaks nothing, so this is drift rather than exposure. Recorded by the 2026-09-02 audit, which found this table still naming it as the live predicate |
| `request_customer_pos_resend()` | RPC (authenticated) | owner-scoped, row-locked, server-counted resend |
| `order_refund_due()` + 2 triggers | predicate + triggers | automatic, path-independent refund enrollment |
| `enforce_refund_state_transition()` | trigger | rejects invalid/out-of-order refund transitions |
| `claim_order_refund()` / `finalize_order_refund()` | RPCs (service_role) | token-fenced, idempotent refund worker |
| `list_failed_order_refunds()` | RPC (admin) | manual-review feed; fingerprinted charge refs only |

`payment_status` is an enum of only `('pending','paid')` and is **not** extended —
the refund lifecycle lives in a separate `refund_state` column, avoiding an
`ALTER TYPE … ADD VALUE` in the migration path.

### Safety properties encoded in the migration

- **Never refund an order Lazywait accepted.** `order_refund_due()` requires a
  paid order with NO stored POS reference, NO may-have-been-sent phase marker, in
  a proven-not-sent terminal state (`dead_letter`/`blocked`), with the manual
  budget spent. Ambiguous orders (`confirmation_required`, or any stored ref
  marker) are excluded and continue to the existing human-verification feed.
- **Never refund twice.** A deterministic per-order idempotency key plus a partial
  unique index allowing at most one `pending|processing|succeeded` refund per order.
- **Never resend into a duplicate POS ticket.** Lazywait Create Order has no
  idempotency key, so the customer resend fires only from proven-not-sent state.
- **No false-success resends.** `request_customer_pos_resend()` extends
  `pos_sync_deadline_at` in the same locked statement that re-queues the row, so
  the deadline-bounded claim RPCs actually pick it up.
- **The retry budget is never disclosed.** The RPC returns only
  `{ outcome, state }` — no reason code, no counter, no limit.

### Delivery-channel note (forward compatibility)

**Superseded 2026-08-27 — delivery is live.** Delivery orders *were* held at
`blocked` / `delivery_schema_unconfirmed` while the Lazywait delivery Create
Order schema was unconfirmed; `20260827120000` removed that insert-time block and
delivery orders now enqueue exactly like pickup. The design note below is kept
because the reasoning still explains why participation is expressed in terms of
sync state rather than order type — which is precisely what let delivery switch
on without touching the confirmation channel. Gating them on Lazywait
acceptance would mark every delivery order permanently unconfirmed and refund all
of them. Participation is therefore decided by `pos_confirmation_channel_active()`,
expressed in terms of the SYNC STATE rather than the order type: when Lazywait
publishes the delivery API and `set_lazywait_initial_sync` begins enqueuing
delivery to `pending` like pickup, delivery becomes gate-active automatically with
no change to this migration.

### Pre-apply validation (repository harness, 2026-07-24)

**Executed against a disposable local PostgreSQL 16.9 + PostGIS 3.6.2
cluster (127.0.0.1:5433, loopback-only, destroyed afterwards).** `pg_cron` and
`pg_net` were installed as inert SHIMS: schedules are recorded but never run, and
`net.http_post`/`http_get` perform no network I/O — so no payment, Lazywait,
email, push, SMS or OTP call was possible during validation. The refund worker
was never scheduled or invoked.

| Check | Result |
|---|---|
| Full 53-migration chain from an EMPTY database | **53 / 53 applied**, 0 errors, 0 warnings |
| Notices across the whole chain | 110, **all** routine `… does not exist, skipping` / `… already exists, skipping` |
| SQL suites (`supabase/tests/*.sql`) | **18 / 18 passed** |
| SQL ↔ TypeScript state parity | **0 mismatches over 3,456 input combinations** |
| `order_confirmation_state_machine_test.sql` | PASS — `DERIVATION OK; ELIGIBILITY OK; RESEND OK; ENROLLMENT OK; WORKER OK; SECURITY OK` |
| Apply onto a production-schema stand-in (52 prior migrations + representative data) | applied clean |
| Retroactive refunds against existing orders | **0** — no historical order is enrolled |
| Idempotent re-apply (3× on a populated database) | clean; no duplicated triggers/objects |
| Mid-migration failure INSIDE a transaction | fully rolled back — 0 columns, 0 tables, 0 functions left |
| Mid-migration failure in autocommit | leaves partial state; a re-run of the corrected file converges (verified) |
| Frontend gates | `tsc --noEmit` (root + mobile), vitest **764**, `vite build`, mobile web build |

Pre-existing rows derive correct customer states after the migration
(`confirmed_by_branch`, `sending_to_branch`, `branch_failed_retry_available`,
`verifying_with_branch`, `accepted_no_pos_channel`, `payment_pending`), and a
paid, dead-lettered, proven-not-sent historical order is offered its three manual
resends rather than being refunded on sight.

### Post-apply state (2026-07-29)

Confirmed after the Wave B application and again after the payment postponement:
**0** orders enrolled for refund (every `refund_state` is `none`), **0** rows in
`order_refunds`, **0** paid orders, 23 orders total. The migration enrolled no
historical order, exactly as the harness predicted.

### The refund worker is NOT running

*As of 2026-07-29; superseded. The cron job was switched on 2026-11-19 and read
active live on 2026-11-24 (note added 2026-11-26; see §21's note).*

- The migration itself **creates no cron job**. Scheduling arrived separately in
  `20260729090000_payment_refund_scheduler` (§5 row 55).
- That scheduler's cron `payment-refund-worker` is **`active = false`** (§21).
- Enrollment alone only marks `orders.refund_state = 'pending'` and opens an
  `order_refunds` ledger row; nothing drains that queue while the worker is
  disabled.
- `payment-refund` additionally returns `503` without its trigger secret — a
  second, independent stop.
- **Re-enabling refund processing requires explicit owner approval** and is
  blocked by the payment postponement (§21). *(Superseded: the postponement
  ended on 2026-11-11 and the owner-approved switch-on followed on 2026-11-19.)*

### Rollback

The feature is additive and isolated. Rollback is a separate owner-approved
follow-up migration dropping the new triggers, functions and `order_refunds`
table (never an edit of an applied file); the added `orders` columns are
nullable/defaulted and may be left in place. Disable the `payment-refund-worker`
cron first if it has been re-enabled.

*Valid only against the schema of 2026-07-29 (note added 2026-11-26;
`docs/ROLLBACK.md` §5): later migrations redefine and call these objects —
`order_refund_due` is redefined by `20261012120000` and `20261018120000`, and
twelve migration files mention `order_refunds` — and the refund worker has been
re-enabled (see the note under §21's heading). Dropping them now would break
those callers without a dependency error. Re-derive before any rollback.*

---

## 19. Applied migrations: loyalty reason without the internal order number (applied 2026-07-29, class B)

**Status: APPLIED to Production on 2026-07-29** (Wave A, §20). This entry was
recorded as *repository-only / UNAPPLIED* from 2026-07-24 until 2026-07-29.

- `20260724130000_loyalty_reason_no_order_number.sql` → live **`20260729073748`**
- `20260724190000_loyalty_reason_history_safe.sql` → live **`20260729073815`**
- Issue: **#94** (internal `SM-…` identifier must not reach a customer surface)
- Companion to §18.

### What it closes

`place_order` (latest definition `20260710120100`) and
`insert_order_from_snapshot` (latest `20260712170000`) write
`'Earned on order ' || orders.order_number` into
`public.loyalty_transactions.reason`. That table is customer-readable
(`grant select … to authenticated` from `20260707120900`, RLS
`profile_id = auth.uid() or is_staff()`), so any signed-in customer could read
their own `SM-…` id via `GET /rest/v1/loyalty_transactions?select=reason`. The
mobile app never queries the table — the exposure was PostgREST auto-exposure.

### What it adds (additive; no applied migration is edited)

| Object | Kind | Purpose |
|---|---|---|
| `text_has_internal_order_number(text)` | function | matches the generated VALUE SHAPE `SM-<4>-<6+>` |
| `loyalty_safe_reason(type, order_id, reason)` | function | neutral text for order-linked rows; redaction for free text |
| `set_loyalty_safe_reason()` + trigger | trigger | normalizes on INSERT **and** UPDATE, writer-independently |
| `loyalty_transactions_reason_no_order_number` | CHECK (**NOT VALID**) | forward-only backstop; history neither validated nor rejected |

**`place_order` is NOT redefined.** It is a ~200-line pricing authority; the fix
lives on the destination column so no pricing, award-timing or idempotency logic
is touched. Loyalty amounts, balances and `order_id` linkage are unchanged.

### Historical rows

**Deliberately not rewritten.** Verified on the production stand-in and again
after the live apply: a pre-existing row containing `SM-…` is still present and
unmodified. The companion migration `loyalty_reason_history_safe` makes the
history safe on read without rewriting it. Any further remediation is a separate,
explicitly owner-approved Production data action — the exact statements are in
`docs/ORDER_CONFIRMATION_FLOW.md` §10a.

### Pre-apply validation (repository harness, 2026-07-24)

Same disposable PostgreSQL 16.9 + PostGIS 3.6.2 harness as §18 (pg_cron/pg_net
inert shims; no scheduled job ran; no outbound HTTP possible).

| Check | Result |
|---|---|
| Full **54**-migration chain from an EMPTY database | **54 / 54 applied**, 0 errors, 0 warnings |
| SQL suites | **19 / 19 passed** |
| `loyalty_reason_no_order_number_test.sql` | PASS — PREDICATE · NORMALIZE · PLACE_ORDER AWARD · REDACT · CUSTOMER PROJECTION · ACCESS/CONSTRAINT · CUSTOMER SCAN · SECURITY CONTRACT |
| Real `place_order` run | loyalty awarded **exactly once**; idempotency key honoured; totals and points unchanged |
| End-to-end customer session (role `authenticated`, RLS on) | loyalty reason = "Points earned from an order"; `payment_records`, `integration_sync_logs`, `order_refunds` all **0 rows visible** |
| Apply onto production stand-in + 3× idempotent re-apply | clean |
| Historical `SM-…` loyalty row after apply | **still present, unmodified** |
| Mid-migration failure inside a transaction | fully rolled back (0 functions, 0 triggers, 0 constraints) |
| Mid-migration failure in autocommit | partial, then converges on re-run |
| SECURITY DEFINER / `search_path` contract | `place_order` + `insert_order_from_snapshot` unchanged |

### Post-apply verification (2026-07-29)

The loyalty fingerprint over `loyalty_transactions` was **byte-identical before
and after** the Wave A application (`9877ab3b…`) — the migrations changed no
historical loyalty row, exactly as designed.

### Rollback

Additive and isolated. A separate owner-approved follow-up migration drops the
trigger, the constraint and the three functions (never an edit of an applied
file).

*Valid only against the schema of 2026-07-29 (note added 2026-11-26;
`docs/ROLLBACK.md` §5): PostgreSQL records no dependency for a call made inside
a function body, so a drop succeeds while a later function still calls the
dropped one. `place_order` and `insert_order_from_snapshot` have been redefined
many times since (§27, §31, §32 and later). Re-derive before any rollback.*

---

## 20. The 2026-07-29 application wave (incident remediation + follow-ups)

**Ten migrations applied, in three waves, all owner-approved, all class B.**

### The incident

The Admin Dashboard failed with a PostgREST `PGRST202`:

```
Could not find the function public.admin_list_orders_with_items(p_limit)
in the schema cache
```

The missing RPC was only the visible symptom. The real cause: **the deployed
frontend was running eight migrations ahead of the Production database.** Eight
merged, reviewed migrations had never been applied, so the frontend was calling
RPCs, columns and contracts that did not exist live. Repairing the one named RPC
would have left the other seven gaps in place.

This is exactly the failure mode §2 rule 5 warns about — *never assume a
migration is unapplied (or applied) based only on filename/version*. It is also
why §1 of this document now leads with the applied/unapplied count rather than
burying it.

### Wave A — independent, non-blocking migrations

Applied first because nothing else depended on them:

| Repository file | Live version |
| --- | --- |
| `20260724130000_loyalty_reason_no_order_number` | `20260729073748` |
| `20260724190000_loyalty_reason_history_safe` | `20260729073815` |
| `20260728120000_discounts_campaigns` | `20260729073932` |
| `20260723140000_operations_automation_cron_health` | `20260729074316` |

### Wave B — the order-contract chain

Applied in dependency order. `order_read_contracts` is the migration that
supplies `admin_list_orders_with_items` and the rest of the admin/staff
order-read surface:

| Repository file | Live version |
| --- | --- |
| `20260724120000_order_confirmation_state_machine` | `20260729074810` |
| `20260724200000_order_read_contracts` | `20260729074932` |
| `20260724170000_require_address_description` | `20260729075631` |
| `20260724180000_tap_reference_order_opaque` | `20260729080617` |

**Mobile-ordering outage window.** `order_read_contracts` changes the order-read
contract that the deployed `order-intake` Edge Function relies on. The
replacement `order-intake` payload was staged **before** the migration was
applied and the function was redeployed (v4) **immediately after**, closing the
window rather than leaving customer ordering broken between the two steps.

### Wave C — refund scheduler + grant hardening

Merged as PR #112 (squash `e36fff1`) and applied the same day:

| Repository file | Live version |
| --- | --- |
| `20260729090000_payment_refund_scheduler` | `20260729112224` |
| `20260729091000_caller_can_read_order_anon_revoke` | `20260729112238` |

**The scheduler's cron was disabled hours later** when the owner postponed all
payment work (§21). The migration remains applied and its objects intact.

### Verification and data safety

Each migration was verified individually after its apply (object existence,
signatures, SECURITY DEFINER state, pinned `search_path`, grants, RLS, triggers,
indexes). Across the whole wave:

| Evidence | Result |
| --- | --- |
| Live `schema_migrations` rows | 52 → **62** |
| Repository files unapplied afterwards | **0** |
| Orders | **23**, unchanged |
| Loyalty fingerprint over `loyalty_transactions` | `9877ab3b…` — **byte-identical** before and after |
| Addresses | 1, untouched |
| Orders enrolled for refund | **0** |
| `order_refunds` rows | **0** |
| In-flight payment rows | 3, **byte-identical** before and after |

**One verification note worth recording**, because it produced a false negative
mid-wave: a data-modifying CTE is **not visible to sibling SELECTs in the same
statement**. A verification query that wrote and then read back in one statement
reported the write as absent. Re-querying in a **fresh statement** confirmed the
write had in fact succeeded. Always verify a write in a separate statement
(§9-E rule 7).

**A second note:** `admin_*` RPCs correctly raise `42501` when called through the
service role, because `is_staff()` returns FALSE in a service-role context. That
is the staff gate working, **not** a defect — do not "fix" it, and do not use a
service-role call to prove an admin RPC is broken.

---

## 21. Payment & refund work — POSTPONED (2026-07-29)

> **Superseded 2026-11-11 (note added 2026-11-26) — this section is a dated
> record of 2026-07-29, not a standing rule.** The owner decided on 2026-11-11
> that Moyasar is the payment provider (`CLAUDE.md` §6), and
> `docs/PAYMENT_POSTPONEMENT.md` now opens "SUPERSEDED 2026-11-11. This
> document is now history." Payment migrations have since been created and
> applied (§§55, 56, 64, 65, 66, 68 and 70; ledger rows 114-123), so "No
> payment migration may be created, edited or applied" is no longer true. The
> refund job this section disabled was switched on 2026-11-19 04:47 UTC
> (`docs/PAYMENTS.md` §6) and was read active live on 2026-11-24 (`CLAUDE.md`
> §6, which also records `online_payment_enabled` true that day). For how
> payment works now, read `docs/PAYMENTS.md`. Everything below is kept as
> written.

The owner has postponed all payment, payment-processing and refund work until a
payment gateway provider is officially selected. **The authoritative record is
`docs/PAYMENT_POSTPONEMENT.md`**; this section states only what the postponement
means for migrations.

- **No payment migration may be created, edited or applied** while the
  postponement stands. That includes anything touching `checkout_sessions`, Tap
  configuration, `payment_records`, the `order_refunds` stack, or the refund
  worker's scheduling.
- **Nothing was deleted.** Every payment/refund migration listed in §5 (rows 22,
  31, 34, 35, 54, 55) remains applied and intact, and the repository files remain
  in `supabase/migrations/`.
- **The only live change** was disabling the cron job created by
  `20260729090000_payment_refund_scheduler`:

  ```sql
  select cron.alter_job(
    job_id := (select jobid from cron.job where jobname = 'payment-refund-worker'),
    active := false
  );
  ```

  The job row, its `*/5 * * * *` schedule and its command are **retained**. Only
  `active` changed.
- **This was deliberately not done by a migration**: the postponement is a
  reversible operational state, not a schema change. Re-enabling it is a one-line
  `cron.alter_job` call requiring explicit owner approval — not a new migration.
- **Consequence for rebuilds (§11):** applying the repository chain to a fresh
  database **will** schedule `payment-refund-worker` as active, because the
  migration schedules it. Disable it immediately after building any new
  environment while the postponement stands.
- **Consequence for `db push` (§6):** replaying the chain against Production
  would re-create and re-activate the worker. One more reason the prohibition is
  permanent. *Corrected 2026-11-26: the replay would in fact abort at the
  scheduler migration's guard, which raises while a `payment-refund-worker` job
  exists (see §6's last bullet); the prohibition stands for the other reasons
  given there.*

The five operational crons — `account-deletion-processor`, `lazywait-sync`,
`order-integrity-watchdog`, `operations-alerts-evaluator`,
`operations-digest-generator` — are **unaffected and remain active**.

---

## 22. Applied migration: erasure phone normalization (applied 2026-08-07, class B)

`supabase/migrations/20260806120000_erasure_phone_normalization.sql` was applied
to Production on **2026-08-07** with explicit owner approval → live version
**`20260807140050`**, class **B**. Content fingerprint `skel = 8759892535b7`,
verified identical to the repository file. The application record, pre-live gate
and verification are in §24.

### What it fixes

`anonymize_account_data` read the customer's phone from
`public.profiles.phone_number` and compared it raw against `phone_e164`:

```sql
select phone_number into v_phone from public.profiles where id = p_user_id;
delete from public.otp_challenges       where phone_e164 = v_phone;
delete from public.whatsapp_message_logs where phone_e164 = v_phone;
```

Those columns are not in the same format. `profiles.phone_number` is copied
verbatim from `auth.users.phone` by `handle_new_user` and
`handle_auth_user_phone_confirmed`, and GoTrue stores that value **without** a
leading `+`. `phone_e164` is written by `normalizeSaudiPhoneE164` in
`supabase/functions/_shared/whatsapp.ts`, which always emits `+966…`. So for any
profile whose phone came from the auth trigger, both deletes matched zero rows.

The summary then reported `'phone_purged', (v_phone is not null and btrim(v_phone) <> '')`
— true whenever a phone *string* existed, not when anything was deleted. That
value is written into `account_deletion_requests.retention_summary`, so the
compliance record asserted a purge that had not occurred.

### Production measurement (2026-08-06, shape only)

Read with a format-only query — counts of values matching `'+%'`, no phone
values selected:

| Column | Rows carrying a leading `+` |
| --- | --- |
| `auth.users.phone` | 0 of 1 |
| `otp_challenges.phone_e164` | 3 of 3 |
| `profiles.phone_number` | mixed — 1 of 2 |

Of the 2 profiles holding a phone, **1** matched an OTP row under the old raw
comparison and **2** match after normalization. Half the affected profiles would
have kept their OTP and WhatsApp records through an erasure.

### What the migration changes

1. Adds `public.normalize_ksa_e164(text)` — a SQL mirror of
   `normalizeSaudiPhoneE164`, returning `+9665XXXXXXXX` or `null`. Execute is
   granted to `service_role` only.
2. `anonymize_account_data` now sources the phone from `auth.users.phone`
   (authoritative, not customer-writable), falls back to the profile only if
   that is absent, and normalizes **both sides** of each delete predicate.
3. `phone_purged` is replaced by `phone_purge_attempted`. The two row counts the
   function already returned (`otp_challenges_purged`, `whatsapp_logs_purged`)
   are the honest record. No consumer of `phone_purged` exists anywhere in the
   repository, so the rename breaks nothing.
4. `revoke update (phone_number) on public.profiles from authenticated` — the
   grant from `20260707120100:82` let a customer point the value the erasure
   keys on at another customer's number. Neither app writes it directly.

### Safety

- Strictly additive plus one narrowing revoke. No table, column or constraint is
  altered; no existing row is modified.
- `create or replace function` preserves name, signature, volatility and
  `search_path`, so the account-deletion worker keeps calling it unchanged, and
  no applied migration is edited.
- Idempotent — re-running is a no-op.
- The behavioural change deletes **more** rows during an erasure, never fewer.

### Pre-apply validation (repository harness, 2026-08-06)

Docker was unavailable and PostGIS is not installed locally, so the full chain
could not be replayed. Validated instead against a local PostgreSQL 16 cluster
with the minimum schema stubbed:

- migration applied cleanly (exit 0);
- `supabase/tests/erasure_phone_normalization_test.sql` — 6 cases plus 12
  normalizer assertions — reported `ALL CASES PASSED`;
- the original `anonymize_account_data` body was then restored and the same
  suite re-run, which **failed** with
  `FAIL(1): otp_challenges survived erasure for a plus-less profile phone (1 left)`,
  confirming the suite actually pins the defect rather than passing vacuously.

Both scratch databases were dropped and the cluster stopped afterwards. The
suite also runs unconditionally in the `SQL suites` workflow, which replays the
whole chain on `postgis/postgis:16-3.4`.

### Applied

Done 2026-08-07 per §9 — pre-live gate, one `apply_migration` call, verification.
See §24.

### Rollback

```sql
grant update (phone_number) on public.profiles to authenticated;
```

…and restore the previous `anonymize_account_data` body from
`20260715120000_account_deletion.sql:228-295`. Doing so reinstates the silent
skip and the false `phone_purged` claim, so prefer fixing forward.

*UNSAFE as written (note added 2026-11-26; `docs/ROLLBACK.md` §5):
`anonymize_account_data` has been redefined three times since this migration —
by `20260827110000_comp_erasure`, `20260919120000_security_audit_db_hardening`
and `20261023120000_payment_records_retention_and_limits` — so restoring the
July body silently removes comped-customer erasure, item-note erasure and
payment-record handling. Derive from the newest definition.*

---

## 23. Applied migration: bounded admin order reads (applied 2026-08-07, class B)

`supabase/migrations/20260806130000_admin_ranged_orders_and_stats.sql` was
applied to Production on **2026-08-07** with explicit owner approval → live
version **`20260807140206`**, class **B**. Content fingerprint
`skel = a92bb07e58c7`, verified identical to the repository file. The application
record, pre-live gate and verification are in §24.

### Why it exists

`AppContext.refreshOrders()` called `admin_list_orders_with_items(null)` — the
UNBOUNDED arm — on every staff sign-in and after every status advance. That
returns every order in the system with every line item and every modifier as one
jsonb blob.

It was unbounded because it had to be. Three console surfaces read the whole
in-memory list: `ReportsPanel` filtered it by date range, `StatsPanel` summed it
for the four dashboard tiles and the per-branch chart, and `LiveOrdersPanel`
rendered it. Capping the fetch alone would have silently truncated the financial
reports, which is worse than being slow, so the two halves had to move together.

At ~300 orders/day the blob passes 100 MB inside a year, re-fetched on every
sign-in. That is a scheduled outage, not a slow page.

A PostgREST range filter was not an option: staff hold no direct privilege on
`public.orders` (`20260724200000`), so every staff read goes through a SECURITY
DEFINER RPC and the range has to be a function parameter. Hence a migration.

### What it adds

1. **`admin_list_orders_for_range(p_from, p_to, p_branch, p_max_rows)`** — the
   report feed for a half-open `[p_from, p_to)` window, optionally one branch.
   Returns an envelope `{row_count, max_rows, limit_exceeded, orders}`.
   - **Half-open** so the caller passes day boundaries without a 23:59:59.999
     fencepost. An order on the upper bound belongs to the next window, counted
     once rather than twice or never.
   - **Refuses rather than truncates.** Above the ceiling it returns NO rows and
     sets `limit_exceeded`, with the true `row_count` so the console can say how
     far over the range is. A truncated financial report is a wrong VAT figure
     that looks right.
   - `p_max_rows` can only LOWER the ceiling (`least` against a hard 10000), so a
     caller cannot restore the unbounded fetch. It exists so the refusal branch
     is testable without seeding ten thousand rows.
   - **Leaner projection than the live feed**: no customer name, phone or id, no
     notes, no address snapshot, no item modifiers. The reports read none of
     them, so running a financial report no longer pulls customer PII into a
     browser at all.
2. **`admin_order_stats()`** — the four dashboard tiles and the per-branch chart,
   aggregated server-side. Constant-size payload. The definitions match the
   previous in-memory expressions exactly, **including `total_amount` spanning
   cancelled orders**, because that is what the average-ticket tile has always
   divided by. Changing it would have moved a dashboard number under cover of a
   performance change.
3. **`admin_list_orders_with_items(p_limit)` is replaced** so its bounded arm is
   **status-aware**: the `p_limit` most recent orders **plus every unsettled
   order, however old**. Same name, signature, volatility, security and
   `search_path`; `20260724200000` is not edited, this supersedes it.

   This closes a hole that bounding the console fetch would otherwise have
   opened. The original returns the `p_limit` most recent orders by
   `created_at`, so once more than `p_limit` newer orders existed, an order stuck
   in `received`, `preparing`, `ready` or `out_for_delivery` was not fetched at
   all — it vanished from the Live Orders board, and neither the search box nor
   the "show older" control could recover it, because the row was never in the
   browser. Work still owed to a customer would silently stop being visible to
   the kitchen. Raised by automated review on PR #167 and confirmed against the
   code before fixing.

   The unsettled arm is deliberately **uncapped**: capping it would reintroduce
   the same silent drop one level down, and an unsettled backlog large enough to
   matter is an operational emergency the board should be showing. `p_limit is
   null` keeps the original unbounded behaviour exactly, so this is a widening —
   every caller sees a superset of what it saw before, never less.

   The client-side trim in `pollRecentOrders` is status-aware for the same
   reason (`trimOrderWindow`): those old unsettled rows sort to the tail of a
   newest-first list, so a plain `slice(0, limit)` would have discarded exactly
   the rows the server went out of its way to include.

Both are `is_staff()`-gated internally, `stable`, `security definer`, with a
pinned `search_path` — the same contract as `admin_list_orders_with_items`.

### Safety

- Purely additive. No table, column, constraint, policy or existing function is
  altered. `admin_list_orders_with_items` is untouched and still serves the live
  board.
- Read-only: both functions are `stable` and contain no write.
- Idempotent — `create or replace` only.

### Pre-apply validation (repository harness, 2026-08-06)

Docker was unavailable and PostGIS is not installed locally, so the full chain
could not be replayed. Validated against a local PostgreSQL 16 cluster with the
minimum schema stubbed:

- migration applied cleanly (exit 0);
- `supabase/tests/admin_ranged_orders_and_stats_test.sql` — 9 cases — reported
  `ALL CASES PASSED`;
- four deliberately broken variants were then applied to clones and the same
  suite re-run, to prove it is not passing vacuously:

  | Mutation | Caught by |
  | --- | --- |
  | `created_at <= p_to` (closed interval) | `FAIL(2): row_count is 4, expected 3 — the interval is not half-open` |
  | refusal replaced by `limit v_max_rows` (silent truncation) | `FAIL(4): 3 rows against a ceiling of 2 did not set limit_exceeded` |
  | `customer_name`/`customer_phone`/`notes` added to the projection | `FAIL(6): the report projection exposes customer_name` |
  | live feed reverted to the chronological-only window | `FAIL(9): limit 1 returned 1 orders, expected 2 (newest + the unsettled one)` |

All scratch databases were dropped and the cluster stopped afterwards. The suite
also runs unconditionally in the `SQL suites` workflow, which replays the whole
chain on `postgis/postgis:16-3.4`.

### The console half was live on merge; the server half followed ~20 minutes later

**Resolved 2026-08-07.** Recorded because the window was real and will recur on
any future PR that pairs a client change with an unapplied migration. Between
the merge of PR #167 and the apply, **both new RPCs 404'd** for the console:

- `ReportsPanel` renders its "Could not load orders for this range" card;
- `StatsPanel` renders "Could not load order statistics" and its tiles read zero.

Live Orders was unaffected — it uses the existing bounded feed. So the reports
and the dashboard tiles were DOWN between merge and apply, visibly and with a
stated reason rather than silently wrong, which is the behaviour the client half
was built to have. **The lesson for next time: approve the apply alongside the
merge, or hold the merge until the apply is approved.**

### Applied

Done 2026-08-07 per §9 — pre-live gate, one `apply_migration` call, verification.
See §24.

### Rollback

```sql
drop function if exists public.admin_list_orders_for_range(timestamptz, timestamptz, uuid, integer);
drop function if exists public.admin_order_stats();
```

…and restore `admin_list_orders_with_items` from `20260724200000:179-232`. Note
that doing so reinstates the hidden-outstanding-order problem whenever a caller
passes a limit, so prefer fixing forward.

*UNSAFE as written (note added 2026-11-26; `docs/ROLLBACK.md` §5):
`admin_list_orders_with_items` was redefined after this migration by
`20260821170000_order_item_notes`, `20260824130000_place_order_variants` and
`20261006120000_rls_initplan_live_board_order_year`, so restoring the
`20260724200000` body silently removes their changes.*

The two added functions are additive and unreferenced by anything else in the
schema. The console would have to be reverted in the same step, since it is
their only caller.

---

## 24. The 2026-08-07 application (§22 + §23)

Both remaining class-E migrations were applied to Production on **2026-08-07**
with explicit owner approval ("apply both migrations"), following §9: pre-live
gate (§9-B), one `apply_migration` call per file in filename order, then
verification (§9-E). No `db push`, no batch replay, no unrelated SQL.

> ### ⚠️ Deviation from §9-C1 — recorded, not approved in advance
>
> **§9-C1 requires applying "exactly the reviewed migration content — nothing
> added, nothing removed." That was met for §22 and NOT met for §23.**
>
> The §23 `apply_migration` call replaced roughly 60 lines of reviewed header
> comment with a condensed header pointing at the repository file and at §23.
> The executable SQL is identical — see the fingerprint note below — but a
> matching `skel` fingerprint demonstrates *semantic* equivalence, which is a
> weaker claim than §9-C1 makes. **This section must not be read as full §9
> compliance.**
>
> **Provenance:** the condensation was the applying agent's own editorial choice
> while composing the call. It was **not** requested by the owner, **not**
> raised as an exception beforehand, and **not** separately approved. The owner
> approved *applying the two migrations*, not altering their text.
>
> **Consequence:** the live `schema_migrations` row for
> `admin_ranged_orders_and_stats` no longer carries the rationale the repository
> file carries. Anyone auditing from the database alone gets the SQL without the
> "why". The repository file remains the complete record, and §23 above restates
> the reasoning in full, so nothing is lost — but it is lost *from the live
> row*, and that is the deviation.
>
> **Rule for next time:** paste the migration file verbatim. If it is too long
> for one call, that is a reason to split the migration, not to edit its text on
> the way in. Raised by automated review on PR #168.

| Repository file | Live version | skel (repo = live) | Class |
| --- | --- | --- | --- |
| `20260806120000_erasure_phone_normalization` | `20260807140050` | `8759892535b7` | B |
| `20260806130000_admin_ranged_orders_and_stats` | `20260807140206` | `a92bb07e58c7` | B |

Repository files were confirmed byte-identical to the merged default branch
(`29cfb3a`) by SHA-256 before applying.

> **What the fingerprint does and does not prove.** `skel` strips `--` comments,
> whitespace and semicolons before hashing, so repo `a92bb07e58c7` = live
> `a92bb07e58c7` proves the **executable SQL is identical** — no statement was
> added, removed or altered. It says nothing about the comment text, which is
> exactly where §23 deviates. The fingerprint is therefore evidence that the
> deviation is *harmless to the schema*, not evidence that §9-C1 was satisfied.

### Pre-live gate (§9-B), recorded before applying

| Check | Value |
| --- | --- |
| Repository base | `29cfb3a` (default branch, post-#167) |
| Live rows before | **66**, latest `20260806045142` (`noop`) |
| `normalize_ksa_e164` exists | **false** — not already applied |
| `anonymize_account_data` body | md5 `9252ceb2e42ca3d7830bd3166af56cb2`, returns `phone_purged` |
| `authenticated` UPDATE on `profiles.phone_number` | **true** — the grant to be revoked |
| `admin_list_orders_for_range` exists | **false** |
| `admin_order_stats` exists | **false** |
| `admin_list_orders_with_items` body | md5 `3e89a4565e2082905a5b3c16b5751d91`, **not** status-aware |
| Row counts | orders 24 · order_items 27 · profiles 5 · otp_challenges 3 · whatsapp_logs 17 · deletion_requests 1 · branches 23 |
| `public` function count / digest | 121 / `042db5c27f0521d21d222ceb49ae3440` |
| `profiles` column-grant digest | `8248af3b497675a1a86d7d685aeffa48` |

Rollback SQL for both is in each migration file's trailing `Rollback` block.

### Verification (§9-E), after applying

**Objects — exactly the three promised additions, nothing else.**
`public` function count **121 → 124**: `normalize_ksa_e164`,
`admin_list_orders_for_range`, `admin_order_stats`. `anonymize_account_data` and
`admin_list_orders_with_items` were replaced in place, same signatures.

**Data — untouched.** Both migrations are DDL-only, and every row count is
identical before and after: orders 24 · order_items 27 · profiles 5 ·
otp_challenges 3 · whatsapp_logs 17 · deletion_requests 1 · branches 23.

**The `phone_purged` → `phone_purge_attempted` rename is real.** A naive
substring test reported the old name still present; the precise test shows it
appears **once, in an explanatory comment line**, and is not a returned key:

```
returns_old_key       false
returns_new_key       true
lines_mentioning_old  "-- Was `phone_purged`, which reported true whenever a phone STRING existed"
```

**The revoke is exactly one privilege.** `authenticated` retains `SELECT` on
`profiles.phone_number` (the app displays it) and `UPDATE` on `full_name` and
`email`; it has **lost** `UPDATE` on `phone_number`. `anon` holds no column
privilege on `profiles` at all. Grant digest `8248af3b…` → `7e673440…`,
accounted for entirely by that one revoke.

**The normalizer behaves as its suite proved.** `966555000001`, `+966555000001`
and `0555000001` all → `+966555000001`; `+14155550100` and `''` → `null`.
Execute is `service_role` only — `anon` and `authenticated` both denied.

**The staff gate fires.** With no staff identity, `admin_order_stats`,
`admin_list_orders_for_range` and `admin_list_orders_with_items` all raise
`42501`.

**The status-aware window measurably changes what the board sees.** Against live
data, replicating the new predicate at `p_limit = 1`: the old chronological
window returns **1** order, the new one returns **21** — 20 orders the old
window would have dropped, every one of them `received`. At the console's actual
`ORDERS_POLL_LIMIT` of 500 the practical difference is currently nil (24 orders
total), but the mechanism is confirmed on real rows rather than only in the
suite.

> **Operational observation, not a migration finding:** 21 of 24 Production
> orders sit in `received`. Whether that is seeded/test data or a real backlog is
> outside this ledger's scope, but it is exactly what the order-flow health card
> is meant to surface, and it is worth resolving before launch.

**Advisors (§9-E4).** 66 security advisories: 53 `WARN`, 13 `INFO`, **0
`ERROR`**. Three name objects from this change, all
`authenticated_security_definer_function_executable` — the deliberate,
pre-existing pattern this repository uses for staff RPCs (46 instances):
`SECURITY DEFINER` granted to `authenticated`, with `is_staff()` enforced inside
the function body. `admin_list_orders_with_items` already carried this warning
before the change; the two genuinely new ones are `admin_list_orders_for_range`
and `admin_order_stats`. **Neither `normalize_ksa_e164` nor
`anonymize_account_data` appears at all**, because both are `service_role`-only.
No new `anon`-executable function was introduced — all six in that category
pre-date this change.

**History (§9-E2/E3).** Live rows **66 → 68**; latest version
`20260807140206`. Version alignment (§9-D) was **deliberately not performed** —
it is a separate live history write needing its own explicit owner approval, and
class **B** is this repository's normal steady state.

### Still outstanding

Applying these fixed the *schema*. Two things they do not do:

- **Historical `retention_summary` rows are not corrected.** Any
  `account_deletion_requests` row written before 2026-08-07 still carries the
  old `phone_purged` claim, and where that claim was false the underlying
  `otp_challenges` / `whatsapp_message_logs` rows may still exist. Re-running
  erasure for affected users would purge them — that is a **data** change and
  needs its own owner approval and its own ledger entry.
- **The Reports/dashboard outage window closed** the moment §23 applied; no
  further action needed there.

## 25. Applied migration: order-flow health card (applied 2026-08-07, class B)

| | |
| --- | --- |
| Repository file | `20260807150000_order_flow_health_card.sql` (1062 lines) |
| Live version | `20260807152347`, name `order_flow_health_card` |
| Class | **B** (`SAME_CONTENT_DIFFERENT_VERSION`) |
| skel (repo = live) | `f4df8ad27e85` |
| From | PR #169, corrected by PR #170 (`ff1eff0`) before applying |
| Approval | explicit owner instruction, "merge it once green and apply the migration" |

### What it adds

`operations_health_snapshot_internal` had eight cards and every one watched a
**subsystem** — POS sync, the deletion cron, payment-record consistency,
scheduled jobs. None watched the thing those subsystems exist to produce. So the
console could not see its worst realistic outage: checkout breaks, orders go to
zero, and every card stays green because no subsystem is broken.

Two objects:

1. `operations_health_overall_state(text,text,text,text,text)` — a five-argument
   **overload**. The four-argument function is untouched and still resolves for
   every existing caller; arity disambiguates.
2. An `order_flow` card in the snapshot, in the **critical** set alongside
   `lazywait` / `order_integrity` / `account_deletion` / `database_jobs`.

The card compares orders in the last 60 minutes against the **same rolling
60-minute window shifted back whole weeks**, over the previous 8 weeks. Whole-week
offsets preserve weekday and time of day for free, and Saudi Arabia has no
daylight saving, so the card performs no timezone conversion and no clock-hour
bucketing at all. A week with no orders in that window is not counted as a
sample, so the mean is over weeks that actually traded.

It fails quiet by design: no open branch, fewer than 3 comparable weeks, or a
baseline below 1 all report `idle`, never `failing`.
`operations_health_overall_state` has no `idle` arm, so `idle` falls through to
`healthy` and a warming-up baseline cannot flip the platform red.

### §9-C1 was met this time

**The `apply_migration` call carried the repository file verbatim** — the
deviation recorded in §24 was not repeated. This is provable rather than
asserted, and by a stronger test than §24's:

| Fingerprint | Repository file | Live `schema_migrations` row |
| --- | --- | --- |
| `skel` | `f4df8ad27e85` | `f4df8ad27e85` |
| raw md5 | `be18c54752657305e88554cc7448b539` | — |
| raw md5, trailing newline stripped | `c3b6060a729e914f13867a7ad77ee4cd` | `c3b6060a729e914f13867a7ad77ee4cd` |

`skel` proves the executable SQL is identical. The **raw** md5 match proves the
stored text is byte-for-byte identical to the merged file, comments and all —
the only difference being the file's final newline, which the platform trims.
Nothing was condensed, reworded or dropped on the way in.

### A defect fixed before applying, not after (PR #170)

While transcribing the file for the apply, the `comment on function` statement
at its foot was found still describing the card's **first draft**: "a trailing
same-weekday-same-hour baseline over the previous 8 weeks (Riyadh local)".
Review had already replaced that design. Commit `03cdae5` corrected the file
header and the in-body comment and missed this third copy.

That copy is the one that is **executed**. It lands in `pg_description` and is
what an operator sees from `\df+`, with no code beside it to contradict it.
Applying the file as merged would have written into Production a description
saying the card buckets by weekday and clock hour in Riyadh local time, when it
does neither — sending anyone debugging a surprising `degraded` reading to look
for hour boundaries that do not exist.

It was fixed in PR #170 and merged **before** the apply, so the repository and
the live database agree from the first write rather than after a correction.
The fix moved both fingerprints (`skel` `905c8df44c72` → `f4df8ad27e85`), which
is expected: the text sits inside an executed statement, not in a `--` comment.

### Pre-live gate (§9-B), recorded before applying

| Check | Value |
| --- | --- |
| Repository base | `ff1eff0` (default branch, post-#170) |
| Live rows before | **68**, latest `20260807140206` |
| `operations_health_overall_state` overloads | **1** — the 4-arg only |
| 5-arg overload | **absent** |
| Snapshot contains `order_flow` | **false** |
| Snapshot source md5 | `9cdd8f41532e1c37ca4319b16de519d4` |
| Cards / `overall_state` | 8 / `healthy`, 0 critical, 0 warning |
| `public` function count | **124** |
| Row counts | orders 24 · branches 23 · open branches 4 |

Recoverability was established before the call rather than assumed: the file
contains **zero write statements**, uses `create or replace` throughout, and
wraps the new block in its own `begin … exception when others`, so a bad
transcription would have been re-appliable rather than destructive.

> **A gate check that was wrong, and how it was caught.** The first overload
> query tested `pg_get_function_identity_arguments(oid) = 'text, text, text,
> text'` and returned **0** for both arities — reported as "both absent", which
> would have been alarming. That function includes *parameter names*, so the
> equality could never match. Re-running by argument list showed the 4-arg
> overload present exactly as expected. Recorded because a gate check that
> silently under-reports is worse than no check.

### Verification (§9-E), after applying

**The card exists and reads correctly.**

| | |
| --- | --- |
| Cards | 8 → **9**; `order_flow` present |
| `critical_systems` | gained `order_flow`, kept all four pre-existing members |
| `order_flow` state | **`idle`** |
| `baseline_ready` / `baseline_samples` | `false` / `0` (minimum 3) |
| `open_branches` / `orders_in_window` | 4 / 0 |
| `safe_error_code` | **null** — the exception arm was not taken |

**`idle` here is the designed answer, not a null result.** Four branches are
open and zero orders arrived in the last hour, which is exactly the shape of the
outage this card exists to catch — but `baseline_samples` is **0** against a
required **3** (24 orders exist in total), so the card correctly declines to
call it. It will start producing signal once real volume exists. Reporting
`failing` today would have been the wrong answer, loudly.

**`idle` is inert, as promised.** `overall_state` is still `healthy`, with 0
critical and 0 warning attention items and an empty `attention` array — the new
card changed no existing number.

**Both overloads are present and correct.**

| nargs | volatility | secdef | `search_path` | ACL |
| --- | --- | --- | --- | --- |
| 4 | immutable | false | `public` | `postgres=X`, `service_role=X` |
| 5 | immutable | false | `public` | `postgres=X`, `service_role=X` |

The 4-arg behaviour is unchanged (`healthy`/`failing`/`degraded` on the same
inputs as before). The 5-arg resolves `idle → healthy`, `failing → failing`,
`degraded → degraded`, `configuration_error → configuration_error`. Neither is
executable by `anon` or `authenticated`.

**Objects — exactly one addition.** `public` function count **124 → 125**, the
five-argument overload. `operations_health_snapshot_internal` was replaced in
place, same signature, same `security definer`, same `service_role`-only grant.

**Data — untouched.** The migration is DDL-only and every count is identical
before and after: orders 24 · branches 23 · open branches 4.

**The stored description is now correct** — `obj_description` returns the
corrected text describing the rolling shifted-week baseline, with no mention of
weekday-hour bucketing or Riyadh local time.

**Advisors (§9-E4).** 66 security lints (46 + 6 `WARN`
`*_security_definer_function_executable`, 1 `WARN`
`auth_leaked_password_protection`, 13 `INFO`) and 79 performance lints — **0
`ERROR` in either**. Exactly one names an `operations_health*` object:
`operations_health_summary()`, the staff-facing wrapper that is deliberately
`authenticated`-callable with `is_staff()` enforced in its body. It pre-dates
this change. `operations_health_snapshot_internal` does not appear, because it
is `service_role`-only, and neither does the new overload. **No advisory is
attributable to this apply.**

**History (§9-E2/E3).** Live rows **68 → 69**; latest version
`20260807152347`. Version alignment (§9-D) was **deliberately not performed** —
a separate live history write needing its own explicit owner approval, and class
**B** is this repository's normal steady state.

### Still outstanding

- **~~The `orders:flow` fingerprint is missing~~ — CLOSED 2026-08-07 by
  `20260807170000_order_flow_alert_condition` (§26), applied as live
  `20260807172027`.** The description below is retained because it is what the
  running system looked like between §25 and §26, and because the reasoning that
  first got it wrong is worth keeping visible. The alert engine derives its own
  fingerprints independently of the snapshot, so an `order_flow` card reading
  `failing` or `degraded` produced **no alert row at all**.

  An earlier revision of this bullet said the function's "only consumer — the
  external alert dispatcher — is dormant by design". **That was wrong**, and it
  understated the gap. `operations_alerts_derive` is called by
  `operations_alerts_evaluate`
  (`20260723090000_smart_operations_alerts_digest.sql:1614`), which the **active**
  `operations-alerts-evaluator` cron runs every five minutes and which writes
  rows into `public.operations_alert_state` — the internal alerts inbox in the
  admin dashboard. That path is live today. External dispatch is a separate,
  later stage and is the part that is disabled by design; its being off does not
  make the omission harmless.

  So the console gets the *card* but not the *alert*: `order_flow` will show
  `failing` in the Operations Health Center and in the sidebar badge, while the
  alerts inbox stays silent. Wiring it up means re-emitting a second ~275-line
  function and is deferred deliberately — but it is deferred work with a real
  consequence, not a no-op. Raised by automated review on PR #171.

  Confirmed against Production on 2026-08-07, not inferred from the source:

  | Check | Value |
  | --- | --- |
  | `operations-alerts-evaluator` | **active**, `*/5 * * * *`, `select public.operations_alerts_evaluate();` |
  | Its last three runs | all `succeeded`, most recent `15:30:00Z` |
  | `operations_alert_state` | 2 rows, 0 open — the table is live and has been written |
  | Live `operations_alerts_derive` mentions `order_flow` | **false** |
  | Live fingerprint prefixes | `account_deletion`, `database_jobs`, `lazywait`, `order_integrity`, `payment`, `platform`, `push` — **no `orders`** |
- **§5 was not re-derived.** Consistent with §24, the row-by-row mapping in §5
  keeps its own totals; §4 is authoritative for counts.
- **The card needs 3 comparable weeks, not 8.** `v_of_min_samples` is **3**;
  the `generate_series(1, 8)` is the lookback *horizon*, not the requirement. A
  sample is a weekly-offset window that contained at least one order, so the
  card can begin firing once the same hour-of-week has traded on 3 of the
  previous 8 occurrences — roughly three weeks after orders start flowing at
  that hour, not eight.

  An earlier revision of this bullet said "roughly 8 weeks of order history",
  which overstated the warm-up by about five weeks and would have given
  operators the wrong expectation for when to start trusting the card. Also
  raised by automated review on PR #171.

  What remains true either way: with 24 orders in total and `baseline_samples`
  at 0, the console does not yet have the coverage this migration was written to
  provide. The mechanism is in place; the data is not.

### Rollback: the footer is SUPERSEDED and UNSAFE (2026-11-11)

The file's footer says to re-apply the `operations_health_snapshot_internal` body
from `20260723140000_operations_automation_cron_health.sql:59-863`, then drop the
five-argument `operations_health_overall_state`. **Do not follow it.** Six later
migrations redefined that function, each deriving its body from the one before
(*corrected 2026-11-26: this said "Three"; the last three bullets below were
missing*):

- `20260820150000_sweeper_operations_health` puts `branch-availability-sweep` on the
  jobs board;
- `20260820160000_branch_availability_health_card` adds the branch-availability
  card;
- `20260925120000_health_card_variant_coverage` extends that card to per-size
  closures;
- `20261003120000_moyasar_only_payments`, `20261013120000_payment_refund_visibility`
  and `20261016120000_refund_retry_backoff` each redefine it again for the
  payment-configuration and refund cards.

The July body predates all three, so re-applying it removes them along with the
order-flow card, and says nothing. Measured on a disposable copy of the full chain
on 2026-11-11: the snapshot listed 10 cards before and 8 after, with `order_flow`
and `branch_availability` gone and no error raised. The July body never mentions
`branch-availability-sweep`; the current one names it four times.

The second step on its own is worse. The current body calls the five-argument
overload, PostgreSQL records no dependency for that call, so the DROP succeeds and
the next `operations_health_snapshot_internal()` raises. That breaks its three
callers: `operations_alerts_evaluate` (the five-minute alerts evaluator),
`operations_digest_build` and `operations_health_summary` (the console's Operations
Health Center).

To remove the order-flow card today, derive a corrective migration from the current
body, the way that file was derived from its predecessor, and check its
dependents per `ROLLBACK.md` §5. *Corrected 2026-11-26: this named
`20260925120000` as the current body; it is not. The newest definition is the
last file listed by `grep -li 'create or replace function public.operations_health_snapshot_internal' supabase/migrations/*.sql`
(`20261016120000_refund_retry_backoff` at 2026-11-26); re-run the search rather
than trusting a file name, which goes stale.* The footer stays as written: applied
files are never edited.

## 26. Applied migration: order-flow alert condition (applied 2026-08-07, class B)

| | |
| --- | --- |
| Repository file | `20260807170000_order_flow_alert_condition.sql` (504 lines) |
| Live version | `20260807172027`, name `order_flow_alert_condition` |
| Class | **B** (`SAME_CONTENT_DIFFERENT_VERSION`) |
| skel (repo = live) | `0156c74bbf8d` |
| From | PR #172 (`07f25eb`) |
| Closes | the §25 "still outstanding" gap |
| Approval | explicit owner instruction, "merge it once green and apply the migration" |

> **The count prediction was recorded before the apply and held exactly.** While
> this file was merged-but-unapplied, §1, §4 and §6 said so immediately rather
> than at apply time — "unapplied" is a fact about the repository, not the
> database, and deferring it would have left the ledger asserting "zero
> unapplied" while an unapplied file sat in the tree.
>
> §26 then predicted that applying it would move E to 0 and B to 54, hold the
> file total at 68, and raise the row total to 70. That is what happened:
> `8+54+3+3 = 68 files`, `8+54+3+5 = 70 rows`. Reconciling in *both* states is
> the check that the counts were right in each.

### What it does

§25 recorded that `operations_alerts_derive` had no arm for `order_flow`, so the
card could read `failing` in the Operations Health Center and light the sidebar
badge while the alerts inbox stayed silent. This adds the missing arm.

| Card state | `condition_code` | severity |
| --- | --- | --- |
| `failing` | `flow_stopped` | **critical** |
| `degraded` | `flow_below_baseline` | warning |
| `unavailable` | `unavailable` | warning |
| `idle`, `healthy` | *nothing at all* | — |

**`idle` producing nothing is the point.** It is the card's fail-quiet state — no
branch open, or fewer than its minimum comparable weeks of history. Alerting on
it would fire every night after closing time and right through the warm-up,
which is precisely how a monitor teaches people to mute it.

**One fingerprint, `order_flow:health`, across all three alertable states.** This
function's stated contract is that a fingerprint is a stable condition
*identity*, so a shortfall that worsens into a full stop **escalates the same
alert** rather than recovering one identity and opening another. Per-state
fingerprints would shred the incident's timeline exactly when someone is reading
it.

The mute override (`system_rule_overrides.order_flow.muted`) works for free: the
arm sits inside the generic per-card guard at the top of the loop.

> **Naming — this is NOT `orders:flow`.** §25 and earlier notes used that
> shorthand. It does not match the convention every other fingerprint in this
> function follows, which is `<snapshot card id>:<condition>` — `lazywait:sync_health`,
> `payment:configuration`, `account_deletion:manual_review_backlog`. The card id
> is `order_flow`, and the alert row's `subsystem` must equal it so the inbox
> filter and the mute override agree. Hence `order_flow:health`. The shorthand
> was never a requirement, only my own loose phrasing carried forward.

### It also teaches the bilingual renderer the subsystem's name

Raised by automated review on PR #172, and a real defect in the first draft.

`operations_alerts_evaluate` calls `operations_alerts_outbox_for_event` on every
open / escalate / downgrade / reminder / recover — **unconditionally** — and that
enqueues a rendered AR and EN row into `public.operations_alert_outbox`.
`operations_alerts_render_event` maps the subsystem id to a human name with a
`case` that falls back to the raw id.

With no `order_flow` arm, the first real incident would have persisted an Arabic
row reading:

```
[حرج] order_flow — تنبيه جديد
```

A bare English identifier dropped into Arabic text, in an Arabic-first product.
Adding the label to `alertsView.ts` does not help — this rendering happens in the
database, before any client sees it. The migration now re-emits
`operations_alerts_render_event` with one line added per language arm, and the
labels match the frontend map exactly so the inbox and the outbox call the
subsystem the same thing.

### How both bodies were produced

Between them the two functions are ~350 lines and had to be re-emitted whole.
Neither was **hand-transcribed** — that is exactly the failure mode §24 recorded
and §25 was written to avoid. Each body was extracted programmatically, the
addition inserted at a fixed anchor, and the result diffed against the original:

| Function | Source | Diff |
| --- | --- | --- |
| `operations_alerts_derive` | `20260723140000:881-1160` | 0 removed · **36 added** · one hunk |
| `operations_alerts_render_event` | `20260723090000:1413-1483` | 0 removed · **2 added** · one per language |

**Both are pure insertions.** No pre-existing line changed in either, so no other
subsystem's conditions or rendered text could have shifted.

### Verification

Ten of the twelve cases in `supabase/tests/order_flow_alert_condition_test.sql`
were executed locally against a scratch PostgreSQL 16 database carrying the real
`operations_alerts_sanitize_evidence` / `safe_int` / `safe_bool` helpers. Case 9
(derive over the real snapshot) and case 12 (end-to-end through
`operations_alert_outbox`) need the full schema and run in CI.

**Every case was mutation-tested**, because a suite that cannot fail proves
nothing:

| Mutation | Result |
| --- | --- |
| `idle` added to the alerting states | fails `FAIL(1)` |
| severity hard-coded to `critical` | fails `FAIL(4)` |
| the arm disabled (`if false`) | fails `FAIL(3)` |
| a `customer_id` leaked into evidence | fails `FAIL(8)` |
| per-state fingerprints | fails `FAIL(3)` |
| **`degraded` alone given its own fingerprint** | fails `FAIL(6)` |
| the Arabic `order_flow` label removed | fails `FAIL(11)` with `[حرج] order_flow` |
| the English `order_flow` label removed | fails `FAIL(11)` with `[CRITICAL] order_flow` |

The last row exists because the blunt per-state mutation tripped case 3 first,
which left case 6 — the escalation-identity property, the whole reason for a
single fingerprint — **unproven**. A narrower mutation that keeps cases 3 and 4
passing was written specifically to exercise it, and it fails there as intended.

Frontend: `order_flow` gained EN/AR labels and a filter entry in
`alertsView.ts`; without them the inbox would attribute its alerts to the raw id
`order_flow` and the filter dropdown could not isolate the one card that watches
the business outcome. That test was mutation-checked too — deleting the label
makes it fail with `expected 'order_flow' to be 'Order Flow'`.

Full local run before pushing: `tsc --noEmit` clean, 1705 unit tests pass across
111 files, design-system sync and hygiene clean.

### Pre-live gate (§9-B), recorded before applying

| Check | Value |
| --- | --- |
| Live rows before | **69**, latest `20260807152347` |
| `operations_alerts_derive` contains `order_flow` | **false** |
| `derive` source md5 | `ea011fe74126d958ca68ada4fd3e835e` |
| `render_event` source md5 | `9623c15ffa75d98a89543ad25d9b6312` |
| **AR render, before** | **`[حرج] order_flow — تنبيه جديد`** |
| **EN render, before** | **`[CRITICAL] order_flow — Alert opened`** |
| `public` functions | **125** |
| `operations_alert_state` | 2 rows, 0 open |
| `operations_alert_outbox` | **42 rows** |
| `order_flow` card | `idle` |

Two things in that table are worth keeping. The AR/EN "before" values are the
defect measured on Production rather than argued from source — the raw id really
was what the renderer produced. And 42 outbox rows is the evidence that this path
writes rows in the ordinary course of business, which is what made §25's
"dormant" description wrong.

The file carries **zero write statements** and is `create or replace` throughout,
so a bad transcription would have been re-appliable rather than destructive.

### Verification (§9-E), after applying

**The transcription was verbatim, and provably so** — the same test §25 used:

| Fingerprint | Repository file | Live row |
| --- | --- | --- |
| `skel` | `0156c74bbf8d` | `0156c74bbf8d` |
| raw md5, trailing newline stripped | `21755be882e3cbc855df102f0d6c07d0` | `21755be882e3cbc855df102f0d6c07d0` |

**The prediction recorded before the apply held.** The card is `idle`, so the
arm had to stay silent:

| Check | Before | After |
| --- | --- | --- |
| `order_flow` card | `idle` | `idle` |
| `derive` `order_flow` conditions | — | **0** |
| `derive` conditions, all subsystems | — | 0 |
| `operations_alert_state` | 2 rows / 0 open | **2 / 0** |
| `order_flow` rows in `operations_alert_state` | — | **0** |
| `operations_alert_outbox` | 42 | **42** |
| `public` functions | 125 | **125** |
| orders | 24 | 24 |
| live rows | 69 | **70** |

The function count is unchanged **because both objects were replaced, not added**
— which is itself the check that nothing extra was created.

**The rendering defect is fixed on Production**, measured the same way it was
measured before:

| | Before | After |
| --- | --- | --- |
| AR | `[حرج] order_flow — تنبيه جديد` | **`[حرج] تدفق الطلبات — تنبيه جديد`** |
| EN | `[CRITICAL] order_flow — Alert opened` | **`[CRITICAL] Order Flow — Alert opened`** |
| Another subsystem | — | `[حرج] مزامنة Lazywait` — unchanged |
| Unknown subsystem | — | `[WARNING] brand_new_thing` — fallback intact |

**The arm behaves as specified**, exercised against synthetic snapshots on the
live function: a `failing` card yields `order_flow:health / critical /
flow_stopped`, and an `idle` card yields nothing at all.

**Contracts preserved.** `derive` is still `stable`, `render_event` still
`immutable`, neither is `security definer`, both carry `search_path=public`, and
both ACLs remain `{postgres=X, service_role=X}` — no `anon`, no `authenticated`.

**Advisors.** 66 security lints, the **same count as before the apply**, with
**0 `ERROR`** and **zero** naming `operations_alerts_derive`,
`operations_alerts_render_event` or `order_flow`. Nothing is attributable to
this apply.

**Version alignment (§9-D) was deliberately not performed** — a separate live
history write needing its own approval, and class **B** is this repository's
normal steady state.

### What this does and does not deliver

The alert path is now armed end to end: a `failing` order-flow card will raise
`order_flow:health` at critical severity, the evaluator will persist it to the
in-dashboard inbox within five minutes, and the outbox rows will name the
subsystem correctly in both languages.

**It has not fired, and on today's data it cannot — proven rather than inferred.**

An earlier revision of this paragraph argued that from the single
`baseline_samples = 0` reading taken at the verification instant. That reasoning
was not sound, and automated review on PR #173 was right to challenge it:
`operations_health_snapshot_internal` recomputes the sample count for whatever
window it is called in, so one observation says nothing about the other 167 hours
of the week. The conclusion happened to survive; the argument did not.

The actual check. An order at time `o` covers weekly-offset sample `w` for every
evaluation instant `t` in `[o + w weeks, o + w weeks + 60min)`, so the sample
count can only reach a maximum at some `t = o + w weeks`. Evaluating all 24 × 8
such candidates against Production's orders:

| | |
| --- | --- |
| Orders | **24**, spanning **24.47 days** (2026-07-08 → 2026-08-01), 4 ISO weeks |
| **Maximum `baseline_samples` at ANY evaluation instant** | **2** |
| Candidate instants reaching the required 3 | **0** |

So there is no hour of the week at which this card could currently leave `idle`.
That is a fact about the present data, not a permanent property: it changes the
moment the same hour-of-week trades in 3 of the previous 8 weeks.

This closes the gap in the **mechanism**. The **coverage** still depends on order
volume that does not exist yet. §25's closing note applies unchanged.

> Two things surfaced while checking this, neither part of this migration and
> both worth someone's attention:
>
> * **~~The newest order is 2026-08-01, an operational signal~~ — that reading
>   was WRONG, corrected 2026-08-07.** It looked at the newest timestamp without
>   the denominator. The full picture: 24 orders all time, **2 distinct
>   customers**, 5 profiles, 6 checkout sessions, **every order still
>   `payment_status = 'pending'`** and **none ever `delivered`**. There was never
>   an order flow to stop, so the quiet period is not a regression — this is
>   pre-launch test traffic. The real finding is the stronger one: **the order
>   lifecycle has never completed once in production.** *(Corrected 2026-11-26: this
>   used to point at a `PROJECT_STATUS.md` heading, "Production reality check",
>   which does not exist in that file; the figures above are the 2026-08-07
>   reading and nothing here is current.)*
> * **`open_branches` counts `branches.is_active`**, a configuration flag rather
>   than a trading-hours state. Checked against the live schema on 2026-08-07:
>   `public.branches` has `is_active`, `delivery_enabled`, `pickup_enabled` and
>   `delivery_temporarily_closed` — and **no opening-hours data of any kind**
>   *(true on 2026-08-07; superseded 2026-08-20, when
>   `20260820…_branch_delivery_control` created `branch_working_hours` — see §28.
>   The card still counts `is_active` and does not read that table)*.
>   So the card cannot know trading hours, and its "no branch open → idle" arm
>   fires only if every branch is deactivated, which is a config action rather
>   than a nightly event.
>
>   The card is nonetheless **not** wrong to be quiet at night. The protection
>   comes from the **minimum-sample arm, `baseline_samples < 3`**: at 04:00 the
>   historical 04:00 windows are equally empty, the `where c > 0` filter drops
>   them all, and the sample count is 0.
>
>   **A first attempt at this correction named the `baseline < 1` arm instead,
>   and that was also wrong** — caught in review on PR #176. That arm is
>   *unreachable*. The same `where c > 0` filter means every counted sample is
>   at least 1, so a non-empty baseline always averages >= 1; and an empty one is
>   already caught by the sample-count arm above it. An exhaustive search over
>   all 65,536 combinations of the eight weekly window counts reaches it zero
>   times. It is harmless dead code, but it should not be described as a guard.
>
>   Correcting the in-body comment would mean re-emitting a 1000-line function,
>   which is not worth it for a comment — recorded here and in the card's test
>   suite, where someone reasoning about the arms will look.


## 27. Applied migration: order-note length limit (applied 2026-08-22)

| | |
| --- | --- |
| Repository file | `20260819120000_order_note_length_limit.sql` (**182** lines) |
| Live version | `20260822123620` |
| Applied | 2026-08-22 12:36:20 UTC, **by a Claude Code session** (`session_01VXmTcJDSWXVD9qm7irPbpV`) via MCP `apply_migration`, on explicit owner approval — corrected 2026-08-24, see §31 |
| From | PR for `feat/order-note-length-limit` (`aff65ce`, #222) |
| Evidence | executable SQL identical to the repository file; the stored text is condensed — see §31 |

> The line count above read **145** until 2026-08-22 and was wrong on the day it
> was written: the file has 182 lines and has only ever had one commit. Corrected
> rather than quietly dropped, because §29 exists for exactly this — a count with
> no stated method is the thing that makes a record irreproducible.

**What it does.** Adds `public.order_note_normalized(text)`,
`public.order_note_is_acceptable(text)` and `public.enforce_order_note()`, plus
one `before insert or update of notes` trigger on `public.orders` and one on
`public.checkout_sessions`. An order note
may be NULL or at most 280 characters after trimming; the stored value is
trimmed, and a whitespace-only note becomes NULL.

**Why it exists.** `orders.notes` has been unbounded since `20260707120500`:32.
`place_customer_order` is granted to `authenticated`, so the UI limit was never
a control — a signed-in customer can call the RPC directly. Full rationale,
including why a trigger rather than a CHECK constraint and why
`checkout_sessions` is guarded too, is in `docs/ORDER_CONFIRMATION_FLOW.md`
§10c.

**Pre-apply evidence, read-only Production inspection 2026-08-19** (permitted by
CLAUDE.md §10; it authorizes no write):

| | |
| --- | --- |
| `orders` rows | 32 |
| rows with a non-empty note | 2 |
| longest existing note | **2 characters** |
| rows over 280 characters | **0** |
| `checkout_sessions` rows | 6 |
| sessions carrying any note | **0** |

So nothing in Production becomes unupdatable by this rule, and no unconsumed
checkout session carries a note that could strand a captured payment at
finalize. Re-verify both counts immediately before applying — these are dated
facts, not standing ones.

**Chain evidence.** Replayed on a disposable PostgreSQL 16 + PostGIS 3.4 cluster
on 2026-08-19 using `.github/sql-ci/run.sh`: **82 migrations applied cleanly from
empty**, and **41/44 SQL suites passed with 0 new failures** (the 3 quarantine
entries in `.github/sql-ci/known-failing.txt` are unchanged). The paired suite
`supabase/tests/order_note_length_test.sql` was additionally mutation-checked
twice — dropping both triggers makes it fail at CASE 2, and re-introducing the
`E''` escape set described in `docs/ORDER_CONFIRMATION_FLOW.md` §10c makes it
fail at CASE 1 — so its green run means the guard is present and correct rather
than merely that the file executed.

**Rollback: SUPERSEDED 2026-11-11, and UNSAFE to follow.** This paragraph used to
say "drop the two triggers and the three functions; the commands are in the
migration footer". Do not run that footer. Since `20260821170000_order_item_notes`
(§31), five later functions call `public.order_note_normalized(text)`:
`place_order` and `compute_order_snapshot` (last defined in `20260924120000` *as
this note was written; `20261019120000_loyalty_points_reservation` has since
redefined `place_order` and `insert_order_from_snapshot` and still calls the
function, so find the newest definition with a search rather than trusting a
file name — corrected 2026-11-26*), `insert_order_from_snapshot` (last defined in
`20260921120000`, same caveat), and
`enforce_order_item_note` (the trigger function behind every `order_items`
insert) with `order_item_note_is_acceptable` (both in `20260821170000`).
PostgreSQL records no dependency for a call made inside a function body, so every
DROP in the footer succeeds and the next order fails. Measured on a disposable copy
of the full chain on 2026-11-11: no `pg_depend` row referenced the function, all
five DROPs succeeded, and the next call raised `function
public.order_note_normalized(text) does not exist`.

What stays true is that the migration modified no row and changed no column type,
and that the rule is strictly narrowing: every value accepted after it was accepted
before. What no longer holds is the footer. As of 2026-11-11 nothing outside the
footer depends on the two triggers, `enforce_order_note()` or
`order_note_is_acceptable(text)`, so a rollback of the rule would drop those four
and keep `order_note_normalized`. Re-check that per `ROLLBACK.md` §5 before relying
on it, because the next migration to call any of them makes it false. The footer
stays as written: applied files are never edited.

---

## 28. Branch operations — APPLIED 2026-08-21 (thirteen migrations)

Thirteen migrations implementing the branch-operations feature (timed
item/option availability, delivery control, the two operations consoles, and the
health/alert surfaces) were applied to Production on **2026-08-21** with explicit
owner approval ("apply the migrations if safe", then "fix it first then apply all
thirteen", then "Apply all 13 now"), following §9: pre-live gate (§9-B), one
`apply_migration` call per file in filename order, then verification (§9-E). No
`db push`, no batch replay, no unrelated SQL.

They shipped as PR #229, squash-merged to `claude/project-build-ie4b56` as
`49fcf88`. Repository files were confirmed identical to that merged base by
`git diff` before applying.

### §9-C1 was met in full — unlike §24

Every one of the thirteen `apply_migration` calls carried the repository file's
**complete** text, header comments included. That is verifiable from the database
alone: `md5(array_to_string(statements, E'\n'))` on each live
`supabase_migrations.schema_migrations` row equals the md5 of the repository file
with its single trailing newline stripped (the MCP tool stores the whole
migration as one statement, and strips that newline).

This is the check §24 could not make. A `skel` fingerprint proves the executable
SQL matches; a full-text md5 proves **nothing at all differs**, which is what
§9-C1 actually requires. Use this method for future applications.

| # | Repository file | Live version | md5 (repo = live) |
| --- | --- | --- | --- |
| 1 | `20260820100000_ops_roles_enum` | `20260821200452` | `94cd6fdb63ee9617ab267c859d421f11` |
| 2 | `20260820100500_ops_branch_scoping` | `20260821200622` | `76cad20a77c22ce03e926a70406ead27` |
| 3 | `20260820110000_branch_availability_snooze` | `20260821200742` | `a20a4d2f55471dda84fa48c3838e7717` |
| 4 | `20260820110500_branch_availability_rpcs` | `20260821200822` | `b4f5c72352ca8eb4cafc9e8354b3fd59` |
| 5 | `20260820111000_branch_availability_sweeper` | `20260821200916` | `529130becdd3d1f0a6a021f0b4b35dc6` |
| 6 | `20260820120000_branch_delivery_control` | `20260821201035` | `a7417abee68823bb193f0f0830db22ac` |
| 7 | `20260820120500_branch_delivery_rpcs` | `20260821201133` | `eef40d46fcbcf0e3bd6d2804dd165b0c` |
| 8 | `20260820121000_sweeper_delivery_resume` | `20260821201208` | `21359679d8608195c7eb5089e4c71380` |
| 9 | `20260820130000_ops_change_events` | `20260821201250` | `98c9fa1fdfdf789b557db590e467cb66` |
| 10 | `20260820140000_branch_modifier_availability` | `20260821201409` | `b0d38148ccb30941e9f9e3b426ad03b4` |
| 11 | `20260820140500_place_order_modifier_availability` | `20260821201535` | `38b08403a9f875e11baf576a2b564b26` |
| 12 | `20260820150000_sweeper_operations_health` | `20260821201911` | `1e214e37781cb8bfb5941fa5b46dc616` |
| 13 | `20260820160000_branch_availability_health_card` | `20260821202429` | `655d75ca9189b5da71e5af2cce051547` |

**Live migration-history rows: 87 → 100.** The thirteen live versions are dated
`20260821`, not `20260820`: the MCP tool stamps its own timestamp, so live
versions are ordered by *application* time and will never match repository
filename prefixes. That is the same repo/live version skew §12 already records —
it is not drift, and nothing should be "repaired" to make the two sets look
alike (CLAUDE.md §8).

### Two of the thirteen do more than define objects

- **#1 is irreversible.** `ALTER TYPE public.user_role ADD VALUE` twice.
  PostgreSQL cannot drop an enum value. It was inert on application — zero
  profiles hold either role — but a rollback cannot take it back. It is alone in
  its own file because a new enum value cannot be *used* in the transaction that
  adds it.
- **#5 schedules a pg_cron job** and **#9 changes what Realtime broadcasts.**
  `branch-availability-sweep` began running one minute after application;
  `supabase_realtime` went from one published table to two
  (`order_change_events`, `ops_change_events`). Both were named in the approval.

`#8`, `#12` and `#13` deliberately re-emit function bodies **without**
re-scheduling the cron job and without widening any grant. *(Corrected
2026-11-26: this said "or re-granting anything"; each ends its function with
`revoke all … from public, anon, authenticated` and `grant execute … to
service_role`, restating the existing ACL, and #13 does so for three
functions.)*

### Verification (§9-E), after applying

**The order path.** `place_order` is the one order-path change (its 8th
revision). Its ACL was captured before and after and is unchanged —
`{postgres=X/postgres,service_role=X/postgres}`, with **no** `authenticated`
grant, so the `20260724200000` hardening that wraps it in `place_customer_order`
survived. Still exactly one overload; both new guards present. A line diff
of the function definition (`create or replace function public.place_order(`
through the matching `end $$`) against the revision it replaces reports
**18 lines added and none removed** — 305 lines to 323 — grouped into three
insertions: the lazy-expiry comment (4 lines), the
`bpa.snoozed_until > now()` clause (1 line), and the
`branch_modifier_availability` check (13 lines). Hunk *grouping* depends on the
extraction bounds, so the reproducible figure is the line count, not the number
of hunks.

**Operations Health.** 9 → **10 cards**, the new one `branch_availability`,
state `healthy`. `critical_systems` is unchanged at five, `overall_state`
`healthy`, `expected_jobs` 5 → 6, and all six allowlisted cron jobs read
`healthy`. `operations_alerts_derive` emits **zero** conditions against the live
snapshot, so nothing spurious opened.

**No branch identity in the payload.** A `::text` scan of the whole snapshot
against every live branch's `name_en`, `name_ar` and `id` returns **0** matches
on all three.

**The sweeper.** 17 runs in the first 25 minutes, 17 `success`, 0 `failed`, and
0 non-`succeeded` pg_cron run rows.

**Exposure.** The new ops tables all have RLS on with `authenticated:SELECT`
only and no `anon` grant: `staff_branch_assignments`,
`branch_availability_events`, `branch_delivery_events`, `branch_delivery_areas`,
`ops_change_events`. `branch_working_hours` is `anon:SELECT` by design (public
trading hours). `branch_availability_runs` has RLS on with **no policy and no
client grant** — fail-closed, matching the 13 pre-existing internal ledgers
(`operations_alert_runs`, `order_integrity_runs`, `lazywait_sync_requests`, …)
that the platform advisor lists the same way.

**Advisors.** 19 of 82 findings name objects this work created: one
`rls_enabled_no_policy` (the ledger above, deliberate) and 18
`authenticated_security_definer_function_executable` — the house pattern of a
`SECURITY DEFINER` RPC granted to `authenticated` and authorized in its own body.
48 further instances of that warning pre-date this work. **No new finding class
was introduced.**

### A later migration re-emits `place_order` again

`20260821170000_order_item_notes.sql` (#231, merged after this application and
**not** applied to Production at that time — *superseded: applied
2026-08-22, §31, ledger row 58*) is the 9th revision of `place_order`. It was
written on top of the 8th, so it carries both additions this work made — the
`branch_modifier_availability` check and the `bpa.snoozed_until > now()` lazy
expiry. Applying it will not silently revert the modifier guard.

That is worth stating because the reverse is the easy mistake: a re-emission
built from an older file would drop the guard without any test noticing, since
the guard's own suite exercises the RPCs rather than this specific function
body. Confirm the same before applying any future `place_order` revision.

### Still gated after this application

Applying the schema did **not** make the feature reachable. It stays dark until
an account holding `branch_staff` or `call_center` exists, and none does — see
[`OWNER_ACTIONS.md`](OWNER_ACTIONS.md) §16 for the three actions that remained
*(its heading now reads "four actions taken, two still gated")*.


**Do not recompute the §4 classification counts from this list.** Those are a
dated full-fingerprint snapshot (CLAUDE.md §8); adding rows here does not extend
them, and arithmetic is not evidence.

### One trap worth recording

`20260810113500` **renamed** the alert-engine's per-card function to
`operations_alerts_derive_pre_stranded` and made `operations_alerts_derive` a
thin wrapper that appends the independent `order_integrity:stranded_orders`
critical condition. While writing `20260820160000` the new arm was first added
by re-emitting the *wrapper's* name, which silently deleted that stranded-order
alert — a critical condition whose entire purpose is that a warning cannot mask
it. The migration-chain suite caught it. New per-card arms go in the **renamed**
function; `supabase/tests/branch_availability_health_card_test.sql` case H now
asserts the wrapper survives.

The general rule: before re-emitting any function, confirm which migration holds
its **current** definition — `grep -ln 'create or replace function public.<name>'
supabase/migrations/*.sql | sort | tail -1` — rather than the one you happen to
remember.

---

## 29. Repo/live divergence in `place_order` — comments only, resolved 2026-08-21

Recorded so nobody repeats the investigation. Applying §28 required proving the
live `place_order` matched the repository revision the new one was built from.
**It did not**, and the first look at that is alarming enough to stop a release.

### What was found

**Name the two artifacts precisely — the whole point of this section is that it
must be reproducible.** They are:

1. the repository file
   `supabase/migrations/20260710120100_place_order_delivery_zone.sql`, **336
   lines** (335 plus the trailing newline the applier strips);
2. the SQL actually applied to Production — the single statement stored on live
   version `20260709151718`, the last history row to define `place_order` before
   §28 — **304 lines**.

The live function body matched that row exactly, so the *repository file* had
been edited after it was applied, not the database after it was written.

Compare them by per-line md5 (the line text never has to leave the database) and
diff the hash sequences with `difflib.SequenceMatcher`. That yields **seven
hunks, every one a deletion — no insertion and no replacement anywhere**:
**32 repo lines absent from the applied text, 0 applied lines absent from the
repo**, similarity 0.95.

| Repo line(s) | Content | Where |
| --- | --- | --- |
| 1, 3–26 | the file-header comment block (24 comment lines and one blank) | above the function |
| 74 | `-- payment method` | in the declare block |
| 97–99 | the three-line "Resolve + validate the payment method against admin settings" block | in the body |
| 143 | `-- Coordinates come from the map picker; required for a delivery order.` | in the body |
| 147 | `-- The branch must have a configured active delivery zone...` | in the body |
| 154 | `-- ...and the customer point must fall inside it (GiST-indexed, boundary-inclusive).` | in the body |

Twenty-five of the 32 are the header block, which sits *outside* the function
definition; the remaining **seven are in-body comments**. Measuring only the
function region therefore reports 7 lines across 5 hunks, and measuring the
whole file reports 32 across 7 — the same finding at two scopes. State which
scope you mean; an unqualified line count is what made this record
irreproducible in the first place, and PR #232 review caught exactly that.

**Zero behavioural difference.** No statement, guard, clause or literal differed
at either scope.

### Why it happened, and why it is worth a section

The same class of thing §24 records in the other direction. There, the applying
agent condensed a header on the way *in*, so the live row lost rationale the file
kept. Here, comments were added to the file *after* application, so the file
gained rationale the live row never had. Both leave the repository and the
database describing the same schema in different words, and both are invisible
until someone tries to prove equality.

A `skel` fingerprint would have called these two identical and moved on. That is
the right answer for "is the schema the same" and the wrong answer for "is this
file what ran" — which is the question §9-C1 asks.

### Current state

Resolved as a side-effect of §28. Migration 11 re-emits `place_order` from the
repository file, so the **live function now carries all seven comment lines**
(verified with `pg_get_functiondef`), and live version `20260821201535` is a
history row whose text is byte-identical to its repository file.

What remains, permanently: the historical row `20260709151718` still holds the
283-line text that actually ran in July 2026 *(sic: §29's own definition above
gives this same row as 304 lines; the two figures are not reconciled, and the
repository cannot say which is the stored line count — noted 2026-11-26)*. That is correct — it is a record of
what happened, not a copy of the file, and it must not be rewritten. Anyone
diffing that row against
`20260710120100_place_order_delivery_zone.sql` will find the seven comment lines
missing, and this section is the explanation.

### The rule

Do not edit a migration file after it has been applied — not even a comment. If
the rationale needs improving, put it in a follow-up migration's header or in
this document, where it can be read without implying that the edited text is
what ran.

---

## 30. Applied migration: branch-availability ledger retention (applied 2026-08-22)

`supabase/migrations/20260822090000_branch_availability_retention.sql`, live
version `20260822115505`, applied 2026-08-22 11:55:05 UTC with explicit owner
approval. Full-text md5-identical to the repository file — see §31.

### Why

`branch_availability_runs` takes one row per minute and §28 put it live with no
retention at all. Measured in Production the day after: ~245 bytes/row, so
~1,440 rows/day, ~526,000 rows and ~130 MB a year, growing without bound.

The house already answers this. `lazywait_sync_requests` is the other
once-per-minute run ledger and `20260720120000:150-159` prunes it to 14 days on
every tick — Production held **exactly 20,160** of those rows when this was
written, which is 14 × 1,440. This migration gives the availability ledger the
same window and the same steady state.

Nothing about the feature's behaviour changes. The `branch_availability` health
card reads only the newest run and the newest success, both index-served, so it
was never at risk from ledger size; this is housekeeping, not a fix.

### What it does, and deliberately does not

| | |
| --- | --- |
| Prunes | `branch_availability_runs`, rows older than 14 days |
| Never prunes | `branch_availability_events` — the append-only audit of who closed what. A business record whose retention nobody has decided; deleting from it needs its own owner decision. |
| Re-schedules the cron job | **No.** `branch-availability-sweep` keeps the exact name, schedule and command `20260820111000` asserts. |
| Adds an index | **No.** `bar_started_idx` on `(started_at desc)` already serves the range delete. |
| Adds a column | `rows_pruned` on the ledger, so each tick records what it removed |

### Two deliberate divergences from the lazywait precedent

**The prune is separately guarded.** lazywait's is not. Here it gets its own
`begin ... exception when others`, because an unguarded prune that threw would
abort the whole transaction and nothing would reopen that tick — a 30-minute
closure becoming indefinite because a DELETE hit a lock timeout. Restores are
customer-facing; retention is housekeeping, and housekeeping must never cost
that. The price is that a persistently failing prune is silent, so `rows_pruned`
makes it inspectable: nothing alerts on it, and a table growing while it stays 0
is the signal.

**It sits inside the advisory lock**, not before it, so two runs never contend
on the same delete — serialising this function is what the lock is for. The only
path that skips retention is `overlap_skipped`, which happens only when another
run holds the lock and is itself pruning.

It is in the OUTER block, above the sweep's own `begin ... exception`, because
that handler is a savepoint: a prune inside it is rolled back whenever the sweep
fails, and a database whose sweeps are all failing is precisely the one that
must keep pruning.

### Verification

`supabase/tests/branch_availability_retention_test.sql`, run against a fresh
97-migration database: 50/52 suites pass, 0 new failures, chain replays clean.

Mutation-checked, and the first attempt was **not** good enough — recorded
because the lesson generalises. A text-position assertion ("the delete appears
before the reopen work") passed against a mutant that moved the prune *inside*
the sweep's exception block, since that is still textually above the reopen. The
property is behavioural, so the test is now behavioural: force the sweep to fail
with a temporary trigger and assert the old rows are gone anyway.

| Mutant | Caught by |
| --- | --- |
| retention removed entirely | case 1 |
| window widened to 400 days | case 1 |
| prune moved inside the sweep's exception block | case 5b (behavioural) |
| prune also deletes from `branch_availability_events` | case 4 |

---

## 31. The 2026-08-22 application (§30 + §27 + order item notes)

Three migrations reached Production on 2026-08-22, taking live history from
**100 to 103 rows**. They were applied in two separate acts by two different
sessions, and the difference between them is the point of this section.

| # | Repository file | Live version | Applied (UTC) | By |
| --- | --- | --- | --- | --- |
| 1 | `20260822090000_branch_availability_retention` (204 lines) | `20260822115505` | 11:55:05 | this session, on explicit owner approval |
| 2 | `20260819120000_order_note_length_limit` (182 lines) | `20260822123620` | 12:36:20 | a **Claude Code session** (`session_01VXmTcJDSWXVD9qm7irPbpV`), via MCP `apply_migration`, on explicit owner approval |
| 3 | `20260821170000_order_item_notes` (833 lines) | `20260822123940` | 12:39:40 | a **Claude Code session** (`session_01VXmTcJDSWXVD9qm7irPbpV`), via MCP `apply_migration`, on explicit owner approval |

Order matters and was respected: #3 calls `order_note_normalized` five times
(six mentions, one in a comment; *corrected 2026-11-26 from "seven times"*), so
it depends on #2. Filename order gives the right sequence.

### The evidence, and where it differs

| # | repo md5 (full text) | applied md5 | full text | executable SQL (`skel`) |
| --- | --- | --- | --- | --- |
| 1 | `9e225cf8247940059ff982473b6b5a37` | `9e225cf8247940059ff982473b6b5a37` | **identical** | — |
| 2 | `90ac03009e71ae9b6e9f5aa73875b56c` | `3982d6167ff005c5aa23f252930eae8d` | differs | `0262280dd19823dcf85ab2b8b125d10b` both sides |
| 3 | `d5a7c98d65641aee808f0f9a76d055a4` | `6cc898dd6b17d432dd08b2c0d6b5a7e5` | differs | `89e6adeef95a6ff70b73a6298c672103` both sides |

Migration 1 met §9-C1 in full: the `apply_migration` call carried the file's
complete text, so the live row is md5-identical to the file.

**Migrations 2 and 3 did not.** Their stored text is condensed — 182 lines → 86,
and 833 → 721, so roughly **200 comment lines were stripped on the way in**. The
executable SQL is untouched: strip `--` lines and blank lines from both sides,
normalise whitespace, and the fingerprints match exactly, to the character.

That is the same deviation §24 records, in the same direction, four migrations
later — and §28 wrote down the full-text md5 method two days earlier precisely to
prevent it. Recording it rather than smoothing it over, because the consequence
is specific: the live rows for #2 and #3 carry the SQL without the rationale the
files carry, and anyone diffing file against row will find a mismatch that looks
alarming and is not. §29 exists to defuse exactly that confusion; this section
extends it to two more versions.

**Who applied them — corrected 2026-08-24.** A **Claude Code session**,
`session_01VXmTcJDSWXVD9qm7irPbpV`, via two MCP `apply_migration` calls made on the
owner's explicit in-conversation approval. **This paragraph previously said the
owner applied them directly, working against Production rather than through an
agent session. That was wrong.** It rested on a statement the owner made on
2026-08-23, after this section first went in reading "outside this session". The
owner authorised and drove both applications — that much is true, and is what the
statement is best read as describing — but did not issue the calls.

`schema_migrations` still cannot answer "who": it records what ran and when,
never who ran it, and a ledger that cannot answer "who" is still only half a
record. What answers it is the applying session's transcript, which the ledger
cannot see but which does exist — `apply_migration` for
`order_note_length_limit`, read-only verification, `apply_migration` for
`order_item_notes`, read-only verification — producing exactly versions
`20260822123620` and `20260822123940` and moving live history 101 → 102 → 103,
which leaves no room for a second actor. Both the "outside this session"
placeholder and the incorrect owner attribution are recorded here rather than
pretended away.

**The mechanism, now recorded.** MCP `apply_migration` via the Supabase MCP
server, one call per file, in dependency order, each call followed by read-only
verification. This paragraph previously read "the mechanism is not known and is
not recorded here", which followed from the actor being wrong: with the owner
believed to be working directly against Production, nothing established how the
calls were submitted. Identifying the applying session supplies it.

What is still **not** established is why the stored headers were trimmed;
`schema_migrations` stores what ran and when, never how it was composed. An
earlier draft of this section asserted a console-paste explanation for that. It
was invented, it was removed on review, and it is mentioned so the remaining
absence reads as a known gap rather than an oversight — and so this correction is
not mistaken for licence to fill the rest of it by inference.

**What the correction costs this section.** The paragraph that stood here argued
that §24's condensation was "the applying **agent's** own editorial choice while
composing the call" whereas this one was the **owner** applying directly, and
concluded that two different *kinds* of actor had produced the same deviation —
offering that as the whole basis for the rule below being addressed to humans and
agents alike. With the actor corrected, that basis is gone: both known instances
were produced by an agent session composing an `apply_migration` call. The rule
below is still addressed to humans and agents alike, because nothing about it
depends on who has tripped it so far and narrowing it to agents would be a fix
aimed at the evidence rather than at the failure. But it is now supported by one
kind of actor, twice, and that is written down so a future reader does not
rediscover the "two kinds of actor" claim and take it as established.

**The `skel` fingerprint proves the schema is right and nothing more.** It says
no statement was added, removed or altered. It says nothing about the comment
text, which is where these two differ. It is evidence the deviation is harmless,
not evidence that §9-C1 was satisfied.

### Verification after all three

The order path was the exposure: #3 re-emits `place_order`,
`compute_order_snapshot` and `insert_order_from_snapshot`, and #3 was applied by
an actor other than the author of the revision it replaced. Checked directly
against the live catalog afterwards:

- `place_order` ACL still `{postgres, service_role}` — **no `authenticated`
  grant**, so the `20260724200000` hardening that wraps it in
  `place_customer_order` survived a third-party re-emission;
- still exactly **one** `place_order` overload;
- the modifier-availability guard and the `bpa.snoozed_until > now()` lazy
  expiry from §28 are **both still present** — a re-emission built from an older
  file would have dropped them silently, and no test would have caught it;
- the note plumbing is present in all three functions;
- `branch_availability_sweep` still carries its advisory-lock guard, 0 failed
  runs, 7 cron jobs, `overall_state` healthy.

The three re-emissions in #3 are pure note plumbing — `place_order` +3/−2,
`compute_order_snapshot` +1/−0, `insert_order_from_snapshot` +3/−2 — and touch no
payment logic, which is why they sit outside the CLAUDE.md §6 freeze despite
`compute_order_snapshot` being the online-checkout twin.

### Retention is live but will read zero until 2026-09-04

Migration 1's prune deletes ledger rows older than 14 days. The ledger's oldest
row dates from 2026-08-21 20:10, so **nothing is beyond the window yet** and
`rows_pruned` correctly reads 0 on every tick until roughly 2026-09-04. A zero
there is the window working, not retention failing. The signal for a broken
prune is the table growing *past* that date while `rows_pruned` stays 0.

### The rule, restated because it has now been missed twice

Paste the migration file verbatim. If it is too long for one call, that is a
reason to split the migration, not to edit its text on the way in. Verify with a
full-text md5 of the live `schema_migrations` row against the file with its
single trailing newline stripped — not a `skel` fingerprint, which cannot see
this class of drift at all.

## 32. The 2026-08-25 application (product variants + order-path tiers)

Applied on explicit owner approval in conversation, following §9 end to end. Two
files, in dependency order, one MCP `apply_migration` call each, each followed by
read-only verification. **No `db push`, no batch replay, no unrelated SQL.**

| | Repo file | Live version | Applied (UTC) |
| --- | --- | --- | --- |
| 1 | `20260824120000_product_variants.sql` | `20260825061046` | 2026-08-25 06:10:46 |
| 2 | `20260824130000_place_order_variants.sql` | `20260825061502` | 2026-08-25 06:15:02 |

Live migration history: **103 → 105**. Ledger rows 59–60.

### Pre-live gate (§9-B), recorded before applying

- Live state matched CLAUDE.md §8 exactly: 103 rows, latest `20260822123940`.
- Neither target version nor target name present in `schema_migrations`;
  `to_regclass('public.product_variants')` was NULL and `order_items` carried
  none of the three variant columns — so neither file was applied, by history
  **or** semantically (§9-B5).
- Before-state fingerprints captured for all seven functions the two files
  touch (§9-B6).
- Rollback source (§9-B4): the prior definitions of all four order-writing
  functions are in `20260821170000_order_item_notes.sql`. **The first file is
  not purely additive**, and an earlier revision of this bullet wrongly said it
  was — row 59's own notes contradicted it in the same document. Alongside the
  DDL it redefines `set_lazywait_mapping`, `clear_lazywait_mapping` and
  `import_lazywait_catalog` (lines 151 / 208 / 272), whose prior definitions
  live in `20260708150000_lazywait_catalog_mapping.sql` and
  `20260709130000_import_lazywait_catalog.sql`. A revert therefore needs
  `drop table public.product_variants cascade`, the three
  `alter table ... drop column`, **and** those three RPCs restored from those
  two files. All three are `plpgsql`, so their bodies are opaque strings to the
  dependency tracker: `cascade` does **not** drop them. Dropping the table and
  the four `lazywait_catalog_items` columns without restoring them would leave
  three live RPCs that still parse, still exist, and fail at runtime — a
  rollback that breaks catalog mapping and import instead of undoing them.
  Corrected 2026-08-25 after review.

### Fidelity was proven, not assumed

MCP `apply_migration` takes the SQL as a parameter, so ~1 370 lines had to be
transcribed. A transcription slip inside `place_order` would not show up in any
object-level check, so **every applied function body was hashed against the
merged file afterwards**, and all seven matched byte-for-byte:

| Function | chars | md5 (live == file) |
| --- | --- | --- |
| `place_order` | 15 287 | `dcd117de2c3a0f63c048bfa47a96587a` |
| `compute_order_snapshot` | 8 631 | `a37ee893140629b3636271089df3f576` |
| `insert_order_from_snapshot` | 4 617 | `60b753bc57ef4d20ef529fc42b3ead79` |
| `admin_list_orders_with_items` | 2 454 | `4d2b5d10d9d8124ca8891eb4a39f4d37` |
| `import_lazywait_catalog` | 14 387 | `58d2b732f11c17d442350b393db3928c` |
| `set_lazywait_mapping` | 1 718 | `951093a076e2e95fb477808eea6e8a6f` |
| `clear_lazywait_mapping` | 1 036 | `4dd0dc0c46a4db8b2c4cabc11199f05c` |

**A normalisation trap worth recording**, because it produced a false alarm on
the first check: comparing `length(prosrc)` (Postgres counts **characters**)
against `len(body.encode('utf-8'))` (bytes) disagrees for any body containing
non-ASCII — `import_lazywait_catalog` embeds the Arabic literal `غير مصنّف`.
The md5s were identical throughout. Compare characters to characters.

### Verification (§9-E)

- **Objects, exactly as promised and nothing more:** `product_variants` with 12
  columns, RLS enabled, 2 policies, 3 indexes; `order_items` +3 columns with
  `select (variant_id, variant_name_en, variant_name_ar)` granted to
  `authenticated`; `lazywait_catalog_items` +4 columns.
- **Advisors:** 82 total, all pre-existing classes (66
  `authenticated_security_definer_function_executable`, 14
  `rls_enabled_no_policy`, 1 `anon_security_definer_function_executable`, 1
  `auth_leaked_password_protection`). **Zero** name `product_variants` — the new
  table is not flagged for missing RLS or a missing policy.
- **The frozen Moyasar migration was not swept in.** Checked explicitly, because
  `20260824100000` sorts ahead of both applied files: zero history rows, zero
  `%moyasar%` functions, zero `moyasar` provider rows, `provider_type='payment'`
  still `tap` and still `enabled = false`.
- **`orders` untouched** at 40 rows.

### Version alignment is NOT done (§9-D)

`apply_migration` stamps an apply-time version. Live history therefore carries
`20260825061046` and `20260825061502`, not the repository filenames. Aligning
them is a **separate live history write requiring its own explicit owner
approval**, and it has not been requested or performed. The repo filename
versions are absent from `schema_migrations` **by design** — that is not drift
and must not be "repaired".

### The catalog import that followed, and the bridge it needed

With the migrations applied, `import_lazywait_catalog()` was run on owner
approval. **The first run produced 61 products and 0 active ones** — the
original empty-menu bug one layer up.

The cause: this migration fixes the SQL **importer**, but the **parser** is
TypeScript inside the `lazywait-catalog` Edge Function, which has not been
redeployed. `lazywait_catalog_items.prices` therefore still held what the OLD
parser wrote — `price_excl_vat` null on all 147 rows, `price_with_vat` on only
the 21 dashboard-authored ones — so the importer read 0 and correctly marked 126
tiers unorderable.

The money was present in the cache all along, under `raw`, where the old parser
never looked. `lazywait_catalog_items.prices` was therefore **rebuilt from
`raw`** using the fixed parser's own rule (`price` → `price_excl_vat`), verified
by dry run first: 147/147 rows gained a net price, 147/147 carried a `price_id`,
and 147/147 gave a whole number at × 1.15. The import was then re-run.

**That backfill was a bridge, not the fix — and the bridge is now closed.**
`lazywait-catalog` was redeployed the same day on owner approval (version 3,
`verify_jwt` unchanged at `true`), so the deployed parser writes
`price_excl_vat` itself and the next pull rewrites that column with the same
values instead of nulling it. The deployed bundle was read back and verified
**byte-identical to the default branch across all six files** — the entrypoint
plus its five `_shared/` dependencies — by SHA-256, not by eye. The backfill is
recorded here so a future reader does not mistake a hand-written SQL rebuild for
parser output, and so the one pull that ran between the import and the redeploy
is accounted for.

Result, verified: **55 of 61 products active, 144 of 147 tiers active**, five
categories, prices 1.00–74.00 SAR, zero active products priced 0, zero active
products without a `lazywait_price_id`, every active tier a whole-riyal figure.
Coral imported with all **11** tiers and a "from" price of 20.00. The POS-only
records stayed out of the customer menu — `Extra Bread`, `Ranch Sauce`, the
`Change to Wedgez` upgrade and the `Offers` category — and `Macaroni Béchamel`
landed inactive as the orphan-category case the migration names by example.

### How the admin gate was satisfied — stated plainly

`import_lazywait_catalog()` is gated on `public.is_admin()`, which is
`current_app_role() = 'admin'` **and** `jwt_has_aal2()`. The session held
`postgres` credentials and no JWT, so the call was made after setting
`request.jwt.claims` to a **real admin who holds a verified TOTP factor**
(the sole administrator account; its profile id was printed in full here until
2026-11-26 and is deliberately no longer recorded) with `aal: aal2`.

The entitlement is genuine; the session assertion is synthesised. This bypassed
the AAL2 requirement added on 2026-08-23, on the owner's explicit instruction,
and is recorded as such rather than glossed. The designed path — an admin
clicking Import in the console under their own TOTP session — remains the
correct one for routine use.

### Side effect: 16 branches created

None of the 16 Lazywait branches in the cache matched a local
`branches.lazywait_branch_id`, so the importer inserted all 16, taking the local
branch table from 25 to 41. They are created **inactive** by design and cannot
affect ordering until an admin sets their delivery configuration. It also means
branch mapping has never been done. See `docs/OWNER_ACTIONS.md`.

## 33. The 2026-08-26 ordering outage and the cheapest-tier fallback

**~22 hours during which no order could be placed, from any device, for any
product.** 2026-08-25 06:15:02 UTC to 2026-08-26 04:42:04 UTC.

### What happened

`20260824130000_place_order_variants` (row 60) added this to `place_order`:

```sql
elsif exists (select 1 from public.product_variants pv
              where pv.product_id = v_product.id and pv.is_active) then
  raise exception 'Please choose an option for a product in your cart';
```

The reasoning was sound in isolation — picking a tier for the customer would
charge a price they never saw. Two facts made it an outage:

| | |
| --- | --- |
| active products carrying at least one active tier | **55 of 55** |
| active products with no tier (unaffected) | **0** |
| commit adding the client's `variant_id` | `b36e7d8` — **the same commit as the requirement** |

The server began demanding a field no shipped build had any concept of. It was
found only because the owner attempted a test order and reported a generic
error; the customer-facing symptom was `حدث خطأ ما` with nothing else.

### Why nothing caught it

- **Neither half is wrong on its own.** The migration is correct, the client is
  correct, and they were reviewed and merged together. The defect is purely one
  of *deploy order* — the schema half was applied while the client half sat
  unshipped, and nothing models that gap.
- **The SQL suite asserted the refusal**, so CI was green on a function that
  could not serve any real client.
- **`CLAUDE.md` §8 warns about exactly this trap in the other direction** —
  (*corrected 2026-11-26: this said "§8", which in this file is "Approved
  strategy" and has no such warning*) redeploying
  `lazywait-sync` before `…120000` was applied. That direction was checked
  before the deploy; this one was not.

### Diagnosis trail

Recorded because the absence of signals is the lesson. `postgres_logs` showed
**zero** `ERROR`-severity rows for the window; the failure was visible only in
`edge_logs` as `POST | 400 | .../rpc/place_customer_order`, three times, with no
order row written and no response body captured anywhere. A `raise exception`
inside a `security definer` function reached the client as a bare 400.

### The fix

`20260826050000_place_order_variant_fallback` replaces the refusal with a
fallback to the **cheapest active tier**, applied in **both** passes of
`place_order`. Applying it only to the pricing pass would charge correctly but
store `variant_id` null, leaving the POS ticket without a `price_id` and the
receipt without a tier name; the suite now asserts the recorded tier for that
reason, and a second case pins the `sort_order` tie-break against the client's
`cheapestVariant`.

**It cannot mis-charge.** `products.price` is maintained by the importer as the
cheapest tier and is exactly what a pre-tier client displays — verified against
Production, **55 of 55** active products have `cheapest active tier price ==
products.price`, none differing.

**It is not temporary.** An updated client always names a tier and never reaches
the fallback. It exists so a stale install degrades to the old single-price
behaviour rather than being unable to order, which matters for weeks after any
release. The picker (PR #261) and this fallback are complementary.

### Verification after applying

| check | result |
| --- | --- |
| live `place_order` vs the file | **byte-identical** — `080be48e558798e0c393936d486fc738`, 16 915 chars |
| executable raises of the refusal | **0** (one comment mentions it) |
| executable fallback selects | **2** — both passes |
| overloads | 1 |
| live history rows | 105 → **106** |

Then end-to-end on the first real order, `SM-2026-000051`: three lines, each
recording its tier (`Spicy Small`, `Small`, `Small`) with a real
`lazywait_price_id`, each charged exactly the price its card showed, order
`synced` to the POS on the first attempt with POS number `#1`.

### What this should change

Applying a migration that adds a **client contract** — a field the client must
now send — is not the same class of change as one that adds a column. Before
applying one, establish that a client which satisfies it is actually in users'
hands, or that the server tolerates one that does not. Tolerance is usually
cheaper and always safer.


## 34. The online path's half of the same fallback (rows 62-63, applied 2026-08-26)

§33 records an outage caused by a tier requirement that no shipped client could
satisfy, and the migration that ended it. This section records the part of that
fix which was **missed at the time**, and a second defect review found while
fixing it. Both were applied on 2026-08-26 — see the closing subsection for
what was checked. The narrative below is kept in the tense of the problem,
because the reasoning is the useful part; the state is: **fixed and live**.

### The gap

Row 60 (`20260824130000_place_order_variants`) added the same eight-line refusal
to **two** functions, because both write an order line and both must price it
the same way:

```sql
elsif exists (select 1 from public.product_variants pv
              where pv.product_id = v_product.id and pv.is_active) then
  raise exception 'Please choose an option for a product in your cart';
end if;
```

| function | path | before row 62 | now |
| --- | --- | --- | --- |
| `place_order` | cash / pickup | fallback to the cheapest active tier (row 61) | unchanged, plus row 63 |
| `compute_order_snapshot` | online, via `begin_checkout_session` | **still raised** | fallback (row 62) |

Row 61 fixed the first and left the second. For about two hours on 2026-08-26
the two order paths disagreed about the same cart: a stale install could pay
cash for a product whose tier it could not name, and could not pay online for
it. Row 62 closed that.

### Why it never hurt anyone, stated precisely

Not "because payment is frozen" — that is the reason nobody ever *exercised* it,
not the reason it could not fire. The mechanism is narrower and worth writing down,
because it is the thing that will stop being true:

- `begin_checkout_session` **does** carry `execute` for `authenticated`, so a
  customer's own token can call it. It is not walled off by grants.
- It reads `app_settings` and raises `Online payment is not available` when
  `online_payment_enabled` is false — **three lines before** it calls
  `compute_order_snapshot`. That flag is `false`.
- `compute_order_snapshot` itself is revoked from `anon` and `authenticated`
  (`20260712160000_checkout_sessions.sql`); only `service_role` may call it, so
  there is no route around `begin_checkout_session`.
- The payment provider row is `tap`, `enabled = false`; the newest
  `checkout_sessions` row is from **2026-07-19**.

All verified read-only on 2026-08-26.

So: it was latent, not live. What stood between the defect and a live outage was
**one boolean**. It would have fired the day `online_payment_enabled` is switched
on — the same day a provider is finally selected, when every eye is on the
provider and none on tier resolution. That was the argument for applying it
before then rather than after, and it is why row 62 was applied the same day it
was written.

### Why this is not frozen under §6

The freeze covers payment initiation, verification, webhooks, returns, provider
settings and credentials, and "checkout-session behavior **when the change is
payment-specific**". This change is not. It alters which `product_variants` row
a cart line resolves to when the client named none, and nothing else: no charge
construction, no verification, no webhook, no return, no provider setting, no
money field, no VAT, coupon or loyalty arithmetic. It makes the online path
agree with a rule already live on the cash path.

It was therefore applied as an ordinary §5 action on explicit owner approval, not as a §6 exception. See "Both were applied on 2026-08-26" below.

### How the file was produced

Generated from `20260824130000_place_order_variants.sql` rather than retyped —
the same method as row 61, for the same reason: ~360 lines of that function have
nothing to do with tiers and must not drift.

Before generating, that file's `compute_order_snapshot` body was hashed against
the live definition and matched exactly — md5 `a37ee893140629b3636271089df3f576`,
8 631 characters, both sides. So the file is a faithful base, not a hopeful one.

Diffed at generation: **2 hunks**, one comment and one code. Five executable
lines removed — the `elsif exists (…)` test and its `raise` — replaced by an
`else` branch holding the identical `order by price asc, sort_order asc, id asc
limit 1` select that row 61 put into both passes of `place_order`. The
surrounding `if` / `end if` are untouched, so the control flow cannot have been
restructured by accident.

`create or replace` preserves the signature and therefore the ACL: `execute` to
`service_role`, revoked from `public`, `anon` and `authenticated`.

### One asymmetry with `place_order`, deliberately

`place_order` resolves each line **twice** — once to price it, once to insert it
— which is why row 61 had to put the fallback in both passes. `compute_order_snapshot`
resolves each line **once** and carries the tier inside the snapshot, which
`insert_order_from_snapshot` later writes verbatim. There is no second pass here
to disagree with the first, and none was added.

That also means this function was never exposed to a defect `place_order` did
have. That defect is now fixed too, by row 63 — the section below is kept in
full because the reasoning is the useful part.

### Row 63 — `place_order` resolves each line once (applied 2026-08-26)

Both of `place_order`'s loops iterate `jsonb_array_elements(p_items)`
independently, and under READ COMMITTED each `select` takes its own snapshot.
Identical `order by price asc, sort_order asc, id asc` therefore does **not**
make them agree. If a transaction commits a price change, an `is_active` flip,
or a cheaper tier for a product in the cart between the two loops, pass 1 prices
from one row and pass 2 stores another: `orders.subtotal` / `vat_amount` /
`total` disagree with `order_items.unit_price`, and the POS ticket carries the
second tier's `lazywait_price_id`. `import_lazywait_catalog` is exactly such a
transaction.

The window opens only for a line naming **no** `variant_id` — a line naming one
is looked up by primary key in both passes, so those can only diverge on
`is_active`, and pass 2 would then store `variant_id` null rather than a
different tier. Today only pre-picker installs reach the fallback at all.

Locking is the wrong tool: `for share` on the chosen row blocks an `update` but
not the `insert` of a cheaper tier, so it closes half the window and buys a
lock-ordering hazard with `import_lazywait_catalog`. The fix is to stop
resolving twice — mirroring what `compute_order_snapshot` already does:

```sql
-- declare
v_tiers jsonb := '[]'::jsonb;
v_idx   int   := 0;

-- pass 1, immediately after the tier is resolved
v_tiers := v_tiers || jsonb_build_object(
  'id', v_variant.id, 'name_en', v_variant.name_en,
  'name_ar', v_variant.name_ar, 'price', v_variant.price);

-- pass 2, replacing the whole re-resolution block
v_tier  := v_tiers -> v_idx;
v_idx   := v_idx + 1;
```

Pass 2 then reads the tier from `v_tier` and issues no query, which makes the
passes atomic by construction rather than by coincidence. `jsonb` preserves
`numeric` exactly, so no rounding is introduced, and both loops already walk
`p_items` in array order, so positional indexing is safe.

It is a **separate migration**, `20260826070000_place_order_single_tier_resolution.sql`,
rather than an edit to row 61. Row 61 was an incident fix that is already applied
and serving live orders; folding a refactor of a live pricing path into it would
have made the thing that ended an outage harder to reason about and impossible to
revert independently.

The implemented patch went further than the sketch above, and deliberately. The
sketch carried only the tier. But pass 2 re-queried the **product** and every
**modifier** as well, and an `import_lazywait_catalog` run changes product prices
and names in the same transaction it changes tiers — so carrying only the tier
would have left the identical window open on two of the three, while letting the
migration claim atomicity it did not have. Pass 1 therefore records the whole
line and pass 2 issues no query at all.

Two intentional side effects of that, neither a pricing change:

- **`order_items` is inserted once, final.** The old code inserted the base price
  with `line_total` 0 and updated both a few statements later, because it only
  learned the modifier total after the insert. Now it knows before. This is safe
  to collapse: the only `BEFORE` trigger on the table validates `note`, and both
  modifier-contract triggers are `AFTER INSERT` and `DEFERRABLE INITIALLY
  DEFERRED`, so they fire at commit and never observe the intermediate row.
- **Pass 2's unguarded modifier lookup is gone.** It had no `if not found`, so a
  modifier deactivated between the passes would have inserted a row of nulls into
  `order_item_modifiers` — where `name_en`, `name_ar` and `price` are `not null`,
  so the whole order transaction would have aborted. Loud rather than silent, but
  a failure mode that no longer exists.

Nothing else moved: `raise exception` count is 23 before and after, so no
refusal, validation or availability rule changed, and `v_subtotal` is still
summed in pass 1 from the same `v_unit_price` pass 2 used to recompute.

A race cannot be reproduced inside one transaction, so `place_order_variants_test.sql`
§9 pins the property that removes it instead: the pricing pass records its
decisions, the write pass iterates that record, and the cheapest-tier resolution,
the product lookup and the modifier lookup each appear **exactly once** in
`place_order`'s body — a second occurrence means the write pass is resolving
independently again. It also pins that `compute_order_snapshot` still resolves
once, and checks behaviourally that collapsing the insert-and-update left
`unit_price`, `line_total`, the modifier row and the order subtotal unchanged.

Raised on PR #263 by review, answered there, and fixed there.

### Both were applied on 2026-08-26, and what was checked

On explicit owner approval, after PR #263 merged, via MCP `apply_migration` —
one call per file, `…060000` then `…070000`, each followed by read-only
verification. Live history moved **106 → 108**.

Pre-flight, before either call:

| check | result |
| --- | --- |
| live `compute_order_snapshot` body | `a37ee893…`, 8 631 chars — exactly what `…060000` was generated from |
| live `place_order` body | `080be48e…`, 16 915 chars — exactly what `…070000` was generated from |
| orders placed in the previous 15 minutes | 0 |
| orders in the POS sync queue | 0 |
| `%moyasar%` rows in live history | 0 |

The first two matter most: they prove nothing had drifted underneath the
generated files between authoring and applying, so neither call silently
reverted someone else's change.

After each call, the live body was hashed against the repository file and
matched byte-for-byte — `f99ed9f7c3bb427f304353f318195c52` (10 229 chars) and
`8bcc3354ac572a56dfe4c0c612bff890` (17 937 chars). Both functions kept one
overload, `security definer`, `search_path=public`, and their ACL: `execute` to
`service_role` only, still revoked from `anon` and `authenticated`.

The structural properties the migrations exist to create were then re-checked
against the live text rather than the file: **zero** executable refusal lines in
`compute_order_snapshot` and **exactly one** cheapest-tier select; in
`place_order`, the cheapest-tier select, the product lookup and the modifier
lookup each appearing **exactly once**, the write pass reading
`jsonb_array_elements(v_lines)`, and **zero** remaining `update
public.order_items` statements.

One number needed care. The raw count of `raise exception` in `place_order` is
**24**, not the 23 quoted while the file was being written. Both are right: 23
are executable and one sits inside a comment quoting the refusal this work
removed. The line-level count confirms **23 executable before and 23 after**, so
no validation rule moved. This repository has produced a false alarm on exactly
this pattern before — a `grep -c` matching commentary — which is why the check
is recorded here in the form that distinguishes them.

Security advisors after both applies: 82 lints, **zero** naming either function.
That is not luck — the `SECURITY DEFINER` advisor only flags functions the
`authenticated` role can execute, and both of these are revoked from it. Every
lint is pre-existing and unrelated; there are no ERROR-level entries.

**Neither is version-aligned**, and that is not a defect: `apply_migration`
stamps an apply-time version, so live history carries `20260826065046` and
`20260826065228` rather than the repository filenames. Realigning them is a
separate live-history write with its own approval (§9-D). Do not "repair" it.

The Moyasar file was **not** touched: `apply_migration` runs only the SQL it is
given, each call named its target, and live history still holds zero `%moyasar%`
rows. It is now the **only** unapplied repository file, which makes "apply the
outstanding migrations" more dangerous than it was, not less — it now reads like
a no-op and is in fact the one instruction that would break the §6 freeze.

### Verification status

*As written before the apply (note added 2026-11-26): the "could not be run" and
"nothing was applied" statements below describe the author's container at
authoring time. CI ran the suites, and the owner-approved applies recorded
above followed; both are the record of what happened.*

The SQL suites are the gate and they run in CI (`Migration chain + SQL suites`,
path-gated, which a migration change triggers). `place_order_variants_test.sql`
§8 previously asserted that the snapshot path **refuses** a tiered product with
no tier; that assertion is inverted here to require the fallback, to check the
recorded tier id and name, and to check that the tier survives
`insert_order_from_snapshot` onto the order row. A separate case pins that a
tier belonging to a *different* product is still refused — the fallback replaces
the "no tier named" branch only, never the validation one.

They could not be run in the authoring container: it has `psql` but no
PostgreSQL server reachable, no PostGIS, and no Docker daemon to start the
`postgis/postgis:16-3.4` image CI uses. Nothing was applied to Production to
validate it either — a rolled-back DDL transaction against Production is still a
write, and no approval covers one here.

---

## 35. The comped-customer application (rows 65-67, applied 2026-08-26)

Three files, applied in filename order on the owner's explicit in-conversation
approval, one MCP `apply_migration` call per file, each followed by read-only
verification before the next was sent.

| | Repository file | Live version | Applied (UTC) |
| --- | --- | --- | --- |
| 65 | `20260826090000_comp_members.sql` | `20260826114717` | 11:47:17 |
| 66 | `20260826100000_comp_order_totals.sql` | `20260826115025` | 11:50:25 |
| 67 | `20260826110000_checkout_zero_total_idempotency.sql` | `20260826115122` | 11:51:22 |

Live history moved **109 → 112**. (Superseded 2026-08-27: three further files
took it to **115** — §36.)

### Order was mandatory, not stylistic

Row 66 redefines three functions that all read `public.comp_members`. Applying
it before row 65 fails on an unknown relation — loudly, so it would not have
corrupted anything, but it would have left the money path half-changed. Row 67
is independent of both and was applied last only because filename order says so.

### The trap that was NOT stepped on

`20260824100000_moyasar_payment_provider.sql` remains **unapplied and frozen**
under §6, and it sorts **ahead of all three** of these files. "Apply the
outstanding migrations" would therefore have applied Moyasar first. Each target
was named explicitly instead, one call per file. Verified after all three:
**zero** `%moyasar%` functions, **zero** `%moyasar%` history rows,
`integration_settings.provider_name` still `tap` and still disabled.

### Fidelity: proven, not assumed

Every function body was hashed against the merged repository file after
applying. All four are **byte-identical** — the same standard rows 61-64 were
held to.

| Function | md5 | chars |
| --- | --- | --- |
| `place_order` | `b3d00f382d44c522a12fe5bf58d6c20b` | 20 186 |
| `compute_order_snapshot` | `e98d309a9b3a82701c485c79cc6d7cb5` | 11 372 |
| `insert_order_from_snapshot` | `da8c457bade050e0a0280a88061d0304` | 4 911 |
| `begin_checkout_session` | `1cc3338fa22994e7483a90d8b3f64e49` | 6 408 |

This matters more here than usual: the three pricing bodies were **generated**
from their predecessors rather than retyped, and the generation was itself
verified against live hashes beforehand (`8bcc3354…`, `f99ed9f7…`,
`60b753bc…`). Both ends of that chain are now recorded.

### Nothing was charged differently

Before and after, read-only:

- `orders`: **44** rows, **0** comped, **0** carrying a comp amount;
- `comp_members`: **0** rows. Nobody is comped until an administrator adds
  somebody through **Finance → Comped Customers**;
- `comp_member_audit`: **0** rows.

The feature is applied and **dormant**. That is the honest state: applying these
migrations did not give anybody free food, it made it possible to.

### Advisors after the apply

**Zero ERROR-level findings.** The three new RPCs each draw the generic
`authenticated_security_definer_function_executable` WARN, which is the house
pattern — they sit alongside fifteen pre-existing `admin_*` functions with the
identical lint, all `SECURITY DEFINER`, all granted to `authenticated`, all
gating internally on `is_admin()`. Nothing names `is_comped` or
`comp_discount_amount`.

### What the SQL suite does and does not cover

`supabase/tests/comp_members_test.sql` is the **first suite in this repository
that places a zero-total order** — 18 cases, run by CI and reproduced locally
against the real `.github/sql-ci/run.sh` harness (107 migrations applied
cleanly, 55/57 suites passing, 2 pre-existing quarantines, 0 new failures).

Two things are worth stating plainly rather than leaving to be inferred:

- the zero-total retry case was confirmed to **FAIL** against the pre-fix
  `begin_checkout_session`, so it tests something real;
- the **concurrent** recovery branch of row 67 is **not covered**, and cannot be
  from one connection. A case for it was written, seen to pass without
  exercising the code, and deleted. The gap is recorded in the migration body.

A defect was caught by that harness before it could reach Production: `case …
end` yields `text`, and the bare literal it replaced was an untyped literal
Postgres coerced to the enum, so the `orders` insert needed an explicit
`::public.payment_status` cast. It would have failed at apply time.

### Still outstanding after this application

Two owner actions remain before the feature is fully visible:

1. **the app build** — `CUSTOMER_ORDER_SELECT` now names `is_comped` and
   `comp_discount_amount`. Those columns exist as of row 65, so the build is
   safe to ship *now*; shipping it *before* row 65 would have made order history
   fail entirely, because PostgREST rejects the whole select when one column is
   missing; **superseded, see §43 (corrected 2026-11-26): "exists" was not the
   test.** `authenticated` holds column-level SELECT grants on `orders`, and
   this migration granted neither new column, so PostgREST refused the whole
   select with a permission error once a build carrying it ran, and every order
   list and receipt failed for about three weeks until row 96 granted them. The
   test is "exists **and is granted to `authenticated`**";
2. **the `lazywait-sync` redeploy** — comped tickets are unlabelled at the
   branch until it happens. Order-independent: the worker reads orders through
   `claim_lazywait_sync_batch`, which returns `setof public.orders`, so a
   missing column yields `undefined` rather than a failed select.

---

## 36. Comped customers by phone number — APPLIED 2026-08-27 (rows 68-70)

Three files, added after the owner's requirement of 2026-08-27: *"when the
number of someone in comped customers enters the app, they should see the prices
as 0."*

**All three applied on 2026-08-27**, on the owner's explicit in-conversation
approval, one MCP `apply_migration` call per file, each named explicitly and
each followed by read-only verification before the next was sent. Live history
moved **112 → 115**.

| | Repository file | Live version | Applied (UTC) |
| --- | --- | --- | --- |
| 68 | `20260827090000_admin_search_phone_normalization.sql` | `20260827063613` | 06:36:13 |
| 69 | `20260827100000_comp_members_by_phone.sql` | `20260827063746` | 06:37:46 |
| 70 | `20260827110000_comp_erasure.sql` | `20260827064044` | 06:40:44 |

**The merge was verified before anything was applied, and it had not happened.**
The owner said "merged it, apply the three migrations"; the GitHub API reported
`state: open, merged: false` and `git ls-tree` on the default branch showed none
of the three files present. Applying then would have put schema into Production
that was absent from the default branch. The owner merged (`47f18f2`), the
branch was re-fetched, and each file was hashed against its merged copy —
`18958be51618e252`, `59a534d72224990d`, `ab22ecc4807cb6ad` — before being sent.
*(Added 2026-11-26: the first two files were edited afterwards, in a comment
only, by commit `e43dfe8` (#370, 2026-09-14), so those two fingerprints describe
the files as applied, not as they stand. Current sha256 prefixes: `3c20c8182964cb12`,
`c3e17be5afe43ab8` and, unchanged, `ab22ecc4807cb6ad`.)*
This is §15 doing exactly what it exists for.

| Order | File | What it changes |
| --- | --- | --- |
| 1 | `20260827090000_admin_search_phone_normalization.sql` | `admin_search_role_candidates` — normalizes phone on both sides through `normalize_ksa_e164` |
| 2 | `20260827100000_comp_members_by_phone.sql` | `comp_members.phone_e164`, nullable `profile_id`, surrogate PK, `claim_comp_membership`, **three** ownership-proving hooks (`handle_new_user`, `handle_auth_user_phone_confirmed`, `mark_phone_verified`), three admin RPCs *(corrected 2026-11-26 from "four"; the file defines `admin_set_comp_member`, `admin_list_comp_members` and `admin_list_comp_member_audit`)*, `comp_member_audit.target_phone` |
| 3 | `20260827110000_comp_erasure.sql` | `anonymize_account_data` — deletes the membership and scrubs the number from the audit |

**The order is load-bearing between 2 and 3 only.** `…110000` references
`comp_member_audit.target_phone`, which `…100000` adds; applying it first fails
on an undefined column. `…090000` is independent — it touches a different
function entirely — and is listed first only because it is the smaller review.

**These do NOT touch the money path.** `place_order`, `compute_order_snapshot`
and `insert_order_from_snapshot` are not redefined by any of the three. The comp
is still resolved by `comp_members.profile_id`, exactly as §35 left it; a
phone-only row simply has `profile_id` NULL and never matches until Auth
confirms the number. All 18 pre-existing cases in `comp_members_test.sql` pass
unchanged against the new schema, which is the evidence for that claim.

**A bulk apply is more dangerous than before, not less.** These three are the
first non-frozen unapplied files since 2026-08-24, so an instruction like "apply
the outstanding migrations" now reads as mostly-legitimate — and
`20260824100000_moyasar_payment_provider` sorts ahead of all three. Name every
target explicitly, one call per file, and verify Moyasar's continued absence
afterwards (zero `%moyasar%` functions, zero history rows, `provider_name` still
`tap`).

**Two P1 review findings were fixed in the same pull request**, both about the
WhatsApp OTP path that does not go through Supabase Auth: `mark_phone_verified`
now claims a pending comp (without it a customer verifying that way is charged
in full forever), and `admin_set_comp_member` binds an account only from a
**confirmed** Auth phone or a **verified** profile phone, since
`auth.users.phone` is set at OTP *request* time. Cases 21-22 pin both.

### A fidelity slip during the apply, and its correction

Worth recording because the check is what caught it, not luck.

`apply_migration` takes the SQL as a tool parameter, so the file is transcribed
rather than uploaded. On the first send of `…100000` the DDL and every statement
were correct, but several **comments inside function bodies** were abbreviated
in transcription. Comments between `$$ … $$` are stored in `pg_proc`, so four
bodies — `claim_comp_membership`, `handle_new_user`,
`handle_auth_user_phone_confirmed` and `admin_set_comp_member` — no longer
matched the repository file. Behaviour was identical; the text was not.

It was found by probing live definitions for distinctive sentences from the file
(`it claims below, when the OTP lands`, `the more specific record anyway`,
`was_active <> now_active`, `Nothing is lost by being strict`) — all returned
false. The seven function definitions were then re-sent verbatim from the merged
file with `execute_sql`, and all markers returned true.

**No second history row was written for the correction, deliberately.** The
statements involved are `create or replace function`, `drop function if exists`,
`revoke` and `grant` — every one idempotent, with no `alter table`, no index and
no data write in the re-sent section. A corrective migration would have added a
live history row with no repository file behind it, which is the drift this
document exists to prevent, pointing the other way. `20260827100000` already
describes the intended state exactly; the correction made live match it.

The lesson generalises: **a byte-identity check is not ceremony.** This is the
second time this session it has caught a transcription difference that no test
would have failed on — the first was a 3-byte difference on a `lazywait-sync`
deploy.

**Validation performed before the pull request** (local, not Production):
the full chain replays clean onto an empty PostGIS database at **110 migrations**
via `.github/sql-ci/run.sh`; **58 suites run, 56 pass, 2 quarantined, 0 new
failures** — 58 files in `supabase/tests/`, 2 of them in `known-failing.txt`;
`comp_members_test.sql` extended 18 → 27 cases and
`admin_search_phone_normalization_test.sql` added with 6. The search suite was
re-run against the *pre-fix* function definition and fails at case 2, which is
what makes it a test rather than a description.

---

## 37. Delivery orders reach the POS — APPLIED 2026-08-27 (row 71)

One file, `20260827120000_lazywait_delivery_sync.sql`, applied on the owner's
explicit in-conversation approval via MCP `apply_migration` with the target named
explicitly. Live history moved **115 → 116**, live version `20260827082634`.

The owner's framing was direct: *"I want you to focus on solving why my delivery
orders not reaching pos"*, after placing SM-2026-000057 and watching the app push
"we sent it to the kitchen" for an order the kitchen never received.

### Four gates, not one

The first attempt at this fix started in the Edge Function and would have fixed
nothing. `docs/LAZYWAIT.md` revealed the real block was a BEFORE INSERT trigger.
In total:

| # | Gate | Where | Fixed by |
| --- | --- | --- | --- |
| 1 | Parks every delivery order at `blocked` on INSERT | `set_lazywait_initial_sync` | this migration |
| 2 | Refuses `orderType !== 'pickup'` before building | `buildCreateOrderPayload` | worker v6 |
| 3 | Refuses to release a **paid** delivery order into the queue | `confirm_order_payment` | this migration |
| 4 | Refuses delivery outright in Retry | `lazywait_requeue_eligibility` | this migration |

Gate 3 was found in review, not by design: the same `order_type = 'pickup'`
filter appeared a third time, and the test written for it inserted an
already-paid row, so it proved nothing. After that a grep of **every** function
established the true extent — four functions contain the filter;
`compute_order_snapshot` and `place_order` use it correctly for delivery-fee
pricing, and `order_integrity_watchdog` is the remaining gap (§38).

### The migration and the deploy are halves of one change

Applying the migration alone admits a delivery order to a queue whose worker
still refuses it, and the newly-applied Retry guard then refuses that reason
**permanently**. That window was 40 seconds wide and it caught a real order:
**SM-2026-000058**, placed at 08:27:14 against a migration applied at 08:26:34,
blocked by worker v5 and left `not_retryable` with its deadline expired at
08:37:14. Nothing about it is otherwise wrong — address usable, branch mapped,
two items, all mapped. It simply missed the worker.

`lazywait-sync` was deployed as **version 6** at 08:40 UTC, `verify_jwt: false`
unchanged, all five bundle files hashed back from Supabase and byte-identical to
the merged default branch.

### Verified rather than assumed

- **Money path unchanged**: `place_order` (`8bd71838…`) and
  `compute_order_snapshot` (`f955b748…`) hash identically before and after.
- **Moyasar still absent** (CLAUDE.md §6): zero `%moyasar%` functions, zero
  history rows, `provider_name` still `tap`, still disabled.
- **The three legacy blocked rows were untouched** by the apply.
- **It works**: SM-2026-000059 reached the POS as ticket **#3** at 10:15:07 UTC,
  **42 seconds** after being placed — first attempt, no retries, `success: true`,
  `order_ref e5d6bf08…`, `order_status_id new-order`. That answers Q1: Lazywait
  accepts `order_type: "delivery"`.

**Q8 was closed the same day, by looking at printed paper — and the answer was
the unwelcome one.** The POS does **not** render `delivery_address`. Ticket #3
shows `Order Type: Delivery` but carries no address row at all; the destination
reached the kitchen only through the duplicated `order_details` note. Had the
builder trusted the confirmed contract field alone, that ticket would have
reached the kitchen with no destination on it. The duplication is therefore
permanent, not provisional.

**Q9 followed on ticket #9** (SM-2026-000065, 2026-08-27): order totals are sent
and they print — `Subtotal 84.00 / VAT 10.96 / Total 84.00`.

### Four parked delivery orders

SM-2026-000032 (Jul 24), -000049 (Aug 21), -000057 and -000058 all carry
`delivery_schema_unconfirmed` and are `not_retryable`. The reason is now
**retired** — neither the trigger nor worker v6 can emit it — so the guard parks
exactly these four and nothing reachable. Re-driving any of them is a §5 live
write and would create a real kitchen ticket for food nobody is waiting for.

## 38. Watchdog delivery coverage — APPLIED 2026-08-27 (row 72)

Enabling delivery opened a monitoring blind spot in the same motion. Two
**critical** watchdog rules still filtered `o.order_type = 'pickup'`:

| Rule | What it misses |
| --- | --- |
| R1 `PAID_ORDER_NOT_SYNCED` | a paid delivery order stuck unsynced for >5 minutes raised **no** critical incident |
| R7 `PAID_ORDER_DEAD_LETTER` | a paid delivery order that exhausted its retry budget raised **no** critical incident |

Correct while delivery was gated; a blind spot the moment
`confirm_order_payment` began releasing paid deliveries into the queue.

`20260827130000_watchdog_delivery_coverage.sql` removes those two filters and
changes nothing else. The function body was **extracted mechanically** from
`20260721170000` rather than retyped — `diff` shows exactly two changed lines
across 438 — because a hand-retyped body is how comment drift got into four
`pg_proc` entries during the comp application (§35).

**Deliberately NOT changed.** R1 still carries
`sync_blocked_reason <> 'delivery_schema_unconfirmed'`, and the stranded-orders
health card (`20260810113000`) still excludes the same reason. That reason is
retired, so the exclusion hides no reachable failure — it hides exactly the four
parked legacy rows, which would otherwise be a permanent false alarm.

### Applied

On the owner's explicit approval, applied 2026-08-27 at 10:40:53 UTC via MCP
`apply_migration` with the target named explicitly. Live history **116 → 117**,
live version `20260827104053`.

The merge was verified before anything was sent — PR #275 merged as `c4b46c1`,
the file was confirmed present on the default branch and hashed against the
local copy (`0298a4d9294f299b`, identical) — which is §15 doing what it exists
for, and the same check that stopped a premature apply on 2026-08-27 morning.

Verified afterwards, read-only:

| Check | Result |
| --- | --- |
| pickup filters in `order_integrity_watchdog` | 2 → **0** |
| R1's `delivery_schema_unconfirmed` exclusion | still present (intended) |
| nine distinctive in-body comment sentences | **all present** — no drift |
| `place_order` hash | `8bd71838…` **unchanged** |
| `compute_order_snapshot` hash | `f955b748…` **unchanged** |
| Moyasar (§6) | 0 functions, 0 history rows |
| first cron tick after apply (run 26076, 10:42 UTC) | `success`, 11 rules, 68 ms, 0 incidents |

The comment probe is not ceremony. Comments between `$…$` are stored in
`pg_proc`, so a retyped body drifts silently and no test fails; §35 records four
function bodies that did exactly that. Extracting mechanically and then probing
the result is the pair of habits that prevents it.

**Moyasar is now the only unapplied file in the repository** — see CLAUDE.md §8
for why that makes it more dangerous, not less. (That was briefly untrue on
2026-08-28, for the 4 minutes 54 seconds between PR #287 merging and
`customer_order_state_inflight` being applied — §39.)

## 39. The in-flight state-machine correction — APPLIED 2026-08-28 (row 75)

`public.customer_order_state` is the documented server authority for what a
customer is told about their order, and
`apps/mobile/src/features/orders/orderConfirmation.ts` is its mirror. They had
drifted, twice, and nothing in the repository could have noticed.

**The visible failure.** SM-2026-000070 was synced as POS ticket **#2** in
**7.30 s**, `sync_attempt_count 0`, `first_pos_sync_failure_at` NULL,
`pos_confirmation_reason` NULL — the database never held
`confirmation_required` for it. Its customer was nonetheless shown *"تعذر التحقق
مما إذا كان الفرع قد استلم هذا الطلب"* — we could not verify whether the branch
received this order — **and a `pos_confirmed` push at the same time**.

The cause is clause order. `pos_create_attempted_at` is stamped by
`begin_lazywait_create_attempt` immediately **before** the Create Order POST
leaves, so `syncing` + marker is the normal in-flight window of *every* order,
not an anomaly. Testing the marker before the in-flight state therefore
classified healthy orders as ambiguous. It only became reachable when
`order-intake`'s `SYNC_TIMEOUT_MS` was cut from 11 s to 5 s, making checkout
return mid-send; at 11 s a 7.30 s order had already reached `synced`. *(Added
2026-11-26: the cut was reverted because it shipped without its client half; the
constant is `11_000` in `order-intake/index.ts` and stays there until a build
carrying both client changes is out. Production is at 11 s, not 5 s.)*

**The second divergence, older and quieter.** For `failed` with a future
`sync_next_attempt_at`, the SQL returned `sending_to_branch` — a leftover
auto-retry arm — while the TypeScript returned `branch_failed_retry_available`.
The TypeScript was right: `20260813143000_manual_only_pos_resend.sql`, merged as
`f7515e5` (PR #205) on 2026-08-13, removed automatic retries and changed the
TypeScript in the **same commit** while leaving the SQL clause behind. That
disagreement stood for **15 days** with both test suites green.

**Why neither suite caught either.** The migration's own header claimed *"both
sides are unit-tested against the same case table so they cannot drift"*. There
was no shared case table — two hand-maintained lists in different CI jobs. And
`sql-suites.yml` gates its `suites` job on a path regex covering
`supabase/(migrations|tests)`, so a TypeScript-only diff runs the workflow,
reports green, and executes **no SQL assertions at all**.

`20260828090000_customer_order_state_inflight.sql` corrects both clauses. It is a
pure function replacement: identical signature — `p_next_attempt_at` is retained
as a parameter precisely so `CREATE OR REPLACE` replaces rather than adding an
overload — identical volatility, `search_path` and grants, and **no table is read
or written**.

**Verified behaviourally, by executing the function rather than reading it:**

| Input | Before | After | TypeScript |
| --- | --- | --- | --- |
| `syncing` + marker | `verifying_with_branch` | **`sending_to_branch`** | matches |
| `failed` + future `sync_next_attempt_at` | `sending_to_branch` | **`branch_failed_retry_available`** | matches |
| `syncing` + ref | `verifying_with_branch` | unchanged | matches |
| marker outlived the send | `verifying_with_branch` | unchanged | matches |
| `synced` + usable ref | `confirmed_by_branch` | unchanged | matches |

**The duplicate-ticket guard was confirmed intact**, which is the property that
actually matters: `customer_manual_pos_resend_eligibility` hashes **unchanged**
(`98a197ab4687350794ed5bf44c720a5a`) and still returns `may_have_sent` for an
in-flight order, and `request_customer_pos_resend` hashes unchanged
(`2c1f9d731fa54ec2d20a39be47844ec2`). Its marker-first ordering is **correct for
its purpose** and must never be "aligned" with the state function — Create Order
has no idempotency key, so a resend during an in-flight POST duplicates a live
kitchen ticket. Money path unchanged: `place_order` `8bd71838…`,
`compute_order_snapshot` `f955b748…`. No order row touched.

**Two measurement errors, recorded because they nearly produced a false
"verified".** The pre-apply baseline probe compared the marker's position against
a needle (`p_sync_state='syncing'`) that could not exist in the *old* body, so
`position()` returned 0 and the comparison inverted the answer. The post-apply
probe for the deleted auto-retry arm searched the whole `pg_get_functiondef` for
`p_next_attempt_at` and reported it still present — that string includes the
parameter list. Scoped to the CASE body the arm is absent, and the overload count
is 1. A probe that answers the wrong question is how a false verification gets
written down.

**The enforcement that was missing.**
`apps/mobile/src/features/orders/orderConfirmationSqlParity.test.ts` now runs in
the always-run vitest suite, resolves the latest migration defining each
function, and pins the complete ordered clause sequence of both
`customer_order_state` and `customer_manual_pos_resend_eligibility`. It took
three revisions — sampling four clauses let five mutations through, and the
replacement had two more holes found in review — and is mutation-tested against
13 cases, 11 of which must go red and 2 of which must stay green. The green ones
matter: a tripwire that fails on a reformat gets deleted.

## 40. Cash-order watchdog coverage — APPLIED 2026-09-01 (row 76); WRITTEN, NOT APPLIED on 2026-08-31

> **Retitled 2026-11-26.** This section was written on 2026-08-31 and its
> status was never updated: ledger row 76 records
> `20260831120000_watchdog_cash_order_coverage` applied 2026-09-01 11:54:57 UTC
> (live `20260901115457`). The text below is kept as written on 2026-08-31.

`20260831120000_watchdog_cash_order_coverage.sql`. **Not applied. Applying it is a
separate §5 owner action and the target must be named explicitly** — see the
warning in CLAUDE.md §8 about "apply the outstanding migrations", which would
otherwise mean the frozen Moyasar file.

**What it fixes.** R1 `PAID_ORDER_NOT_SYNCED` and R7 `PAID_ORDER_DEAD_LETTER` are
the rules that answer *"the order exists and the kitchen never got it"*. Both
require `payment_status = 'paid'`. Read live on 2026-08-31: **63 of 65 orders are
`payment_method='cash'`** *(wrong column; corrected in row 76: `payment_status =
'pending'` is 63, `payment_method = 'cash'` is 61, and both paid orders are
cash-method comped orders, so cash does not imply pending)*, therefore `payment_status='pending'` with `paid_at`
NULL for their whole life; the only two `paid` orders are comped, total 0.00, and
already synced. So on a cash-only launch those rules had no population to match —
and SM-2026-000057 died silently while SM-2026-000027/-000028/-000029 sat
`blocked` for ~18 days raising nothing.

**Scope follows the measured gap, not the headline.** R10 `OVERDUE_SYNC_RETRY`
carries **no** payment filter, so cash orders in `pending`/`failed` were already
covered at warning severity. The genuinely uncovered states are `syncing`,
`blocked` and `dead_letter`. R12 takes the first two, R13 the third, and nothing
more — widening further would double-report against R10.

**Additive by construction.** Every pre-existing rule is byte-identical: diffing
the redefined function against `20260827130000`'s gives **54 lines added, zero
removed or altered**. New rule codes default to enabled through the existing
`coalesce((v_rules->>'CODE'),'true') <> 'false'` pattern, so no
`order_integrity_config` row is required.

**Pre-apply measurement, read-only against Production:**

| predicate | rows that would fire today |
| --- | --- |
| R12 with the `delivery_schema_unconfirmed` exclusion | **0** |
| R12 without it | **4** — exactly the deliberately parked delivery orders |
| R13 | **0** |

So applying it raises no incident today, and the exclusion is load-bearing rather
than decorative.

**Tested rather than asserted.** The full SQL harness was run locally against a
disposable PostgreSQL 16 cluster — 116 migrations replayed onto an empty
database, **58/60 suites passing, 0 new failures** (2 pre-existing quarantined).
`order_integrity_watchdog_test.sql` gains fixtures for both rules and three
disjointness assertions (R1↔R12, R7↔R13, R10↔R12).

Mutation-tested, each confirmed red then reverted:

| mutation | caught |
| --- | --- |
| drop the `delivery_schema_unconfirmed` exclusion | yes |
| widen R12 to `pending`/`failed` (double-reports with R10) | yes — **only after** a test gap was found and closed |
| drop the `payment_status is distinct from 'paid'` gate | yes |

The middle row is worth keeping: the first run of that mutation **passed**,
because the R10 fixture was younger than R12's 15-minute threshold and so could
not overlap. The fixture was aged and an explicit R10↔R12 disjointness assertion
added; only then did the mutation fail. A mutation that passes is the test's
problem, not the mutation's.

**Ownership gap closed in the same change.** `docs/ownership.json` had **no rule
covering `supabase/migrations/**` at all** — which is precisely how the
delivery-sync and watchdog migrations changed live behaviour without their owning
documents moving. Two rules were added: `database-migrations` →
`docs/MIGRATIONS.md`, and `watchdog-rules` → `docs/ORDER_INTEGRITY_WATCHDOG.md`.
Each lists exactly **one** document on purpose: `scripts/docs-check-ownership.mjs`
satisfies a rule when **any** listed doc is touched, so a second entry would let
the ledger be skipped by editing something else.

## 41. Login-path OTP rate limit — APPLIED 2026-09-01 (row 77); WRITTEN, NOT APPLIED on 2026-08-31

> **Retitled 2026-11-26.** Ledger row 77 records
> `20260831130000_otp_login_rate_limit` applied 2026-09-01 12:46:15 UTC (live
> `20260901124615`), with `auth-send-sms-whatsapp` deployed as version 2 on
> 2026-09-02. The paragraph below is kept as written on 2026-08-31, **including
> a claim that row 77 retracts: it implied one function deploy, not two.**
> `otp_begin_send` was replaced body-only under an unchanged signature, so the
> already-deployed `whatsapp-send-otp` bound to the new body without a redeploy,
> and redeploying it would have changed nothing; see row 77 and
> `docs/WHATSAPP_LOGIN.md`.

`20260831130000_otp_login_rate_limit.sql`. **Not applied.** It now implies **two**
separate function deploys as well — `auth-send-sms-whatsapp` and
`whatsapp-send-otp`, because `otp_begin_send` changed. Apply the migration
**first**: both functions call RPCs it defines.

Adds `otp_send_reservations` plus `otp_reserve_send` / `otp_release_send`, and
redefines `otp_begin_send` so both senders share one budget.

**Redesigned after review.** The first version counted `whatsapp_message_logs`,
which is written *after* delivery — so a concurrent burst all read the same empty
history and all passed, and the limiter bound nothing precisely when it mattered.
It is now a reservation taken under `pg_advisory_xact_lock(hashtext(phone))`, with
a release path so a failed delivery does not burn a customer's quota. Full
reasoning: `docs/WHATSAPP_LOGIN.md` §7.2.

Tested on a disposable PostgreSQL 16 cluster: 116 migrations replayed onto an
empty database, **59/61 suites passing, 0 new failures**. Mutation-tested, each
red then reverted — removing the advisory lock (fails `NOT_SERIALISED`),
`otp_begin_send` no longer reserving (breaks the shared budget), and release
ignoring its id.

**A harness gap closed alongside it.** Five suites read `test.dblink_conninfo` and
nothing ever set it, so every concurrency suite in this repository has been
**skipping in CI since it was written** — reporting the same green as a pass.
`.github/sql-ci/run.sh` now supplies each suite a conninfo for its own clone. All
five run; all five pass.

---

## 42. `orders` index cleanup — APPLIED 2026-09-02 (row 78)

`20260902120000_orders_index_cleanup.sql`. **APPLIED 2026-09-02 12:37:37 UTC**,
live version `20260902123737`, on explicit owner approval naming the target by
version. Two `drop index if exists` statements and nothing else. Found by the
2026-09-02 dead-code audit; both claims were verified against Production
**read-only** before the file was written, and again after the apply.

### What it drops, and why each is safe

**`orders_lazywait_deadline_queue_idx` — an exact duplicate.** Live
`pg_get_indexdef` for it and for `orders_lazywait_queue_idx` are identical apart
from the name:

```
ON public.orders USING btree (sync_next_attempt_at)
WHERE (lazywait_sync_state = ANY (ARRAY['pending'::text, 'failed'::text]))
```

The second (`20260721120000_lazywait_confirmation_lifecycle.sql:1126`) was added
intending a *deadline-bounded* queue — its comment says "the claim predicate now
also filters on the deadline" — but the predicate written was the one already
present from `20260708130000_lazywait_integration.sql:93`. `create index if not
exists` cannot dedupe across different names, so it silently became a second
copy, and neither was ever dropped.

**The live scan counts are the proof, not a statistic.** Both are in use —
**45,808** and **34,622** scans — which is exactly what two interchangeable
indexes look like: the planner picks one arbitrarily and the traffic splits.
Because the definitions are identical, every query served by the dropped one is
served by the survivor with the same plan. Neither is unique or primary and
neither backs a constraint (`pg_constraint.conindid` → null for both). The
**older** name survives: `docs/LAZYWAIT.md` names it, and it has the higher count.

The cost being removed is on every write. `orders` takes an insert per customer
order and a sync-state update on every worker attempt, retry and requeue, and
each of those maintains both copies.

**`orders_sync_queue_idx` — dead.** `20260707121200_perf_indexes.sql:31`,
predicate `where sync_status in ('not_synced','failed')`. **The only
`where sync_status` anywhere in the repository is that index's own predicate.**
`sync_status` is still written and still projected
(`apps/mobile/src/lib/orderSelect.ts`), but nothing filters on it — the live queue
predicate has been `lazywait_sync_state` since `20260708130000`. Live `idx_scan`
is 0.

### A caution, because this section could otherwise be misread

Six **other** indexes on `orders` also show `idx_scan = 0`:
`orders_address_id_idx`, `orders_comped_idx`, `orders_lazywait_order_id_idx`,
`orders_lazywait_ref_idx`, `orders_refund_active_idx`, `orders_status_created_idx`.

**They are not dead.** `orders` holds 66 rows, and on a table that small the
planner prefers a sequential scan whatever indexes exist. Each has a real query
behind it in source and will start being used as the table grows. Zero scans
proves nothing on its own. The two indexes here are proven redundant by
**source** — an identical definition, and a column no query filters on — with the
statistics merely agreeing.

### Scope

Indexes only. No table, function, policy, grant, trigger or enum. `place_order`
and `compute_order_snapshot` are not redefined, so **the money path is untouched
by construction rather than by assertion**. No row is read or written, and
`if exists` makes it re-runnable.

`drop index` rather than `drop index concurrently` is deliberate: `concurrently`
cannot run inside a transaction block and every migration here is applied
transactionally. At 66 rows and 16 kB per index the ACCESS EXCLUSIVE lock is
sub-millisecond.

### The apply, and what it proved

One MCP `apply_migration` call, target named explicitly, on the approval
*"apply 20260902120000"* — the version, leaving nothing to infer. The merged file
was hashed from the default branch before sending
(sha256 `34211d12…`) and matched the copy CI had replayed.

| check | before | after |
| --- | --- | --- |
| `orders` index count | 18 | **16** |
| `orders_lazywait_deadline_queue_idx` | present | **gone** |
| `orders_sync_queue_idx` | present | **gone** |
| `orders_lazywait_queue_idx` (survivor) | present | present, `indisvalid` |
| `place_order` `md5(pg_get_functiondef)` | `8bd71838…` | `8bd71838…` |
| `compute_order_snapshot` | `f955b748…` | `f955b748…` |
| `%moyasar%` functions / history rows | 0 / 0 | 0 / 0 |
| live history rows | 122 | **123** |
| `orders` rows | 66 | 66 |

**The decisive check is a query plan, not a count.** An index count falling by two
shows the right number of things were dropped, not that the survivor covers what
they covered. The live queue predicate still plans as:

```
Limit
  ->  Index Scan using orders_lazywait_queue_idx on orders
        Index Cond: (sync_next_attempt_at <= now())
```

so every query the duplicate used to split traffic with is still served by an
index scan, with the same plan.

Security advisors afterwards: **0 ERROR**, and no finding names either dropped
index. **Version NOT aligned** — live carries the apply-time stamp
`20260902123737` (§9-D); do not "repair" that.

**No function deploy was implied or performed** — no code names either index.

---

## 43. Customer order comp columns — APPLIED 2026-09-16 (row 96)

`20260922120000_orders_comp_columns_customer_grant.sql`. **APPLIED 2026-09-16
11:41:30 UTC**, live version `20260916114130`, on explicit owner approval naming
the target by version ("apply 20260922120000"), via MCP `apply_migration`, **one
call**. One `grant select` statement plus a verification block. **It fixed a LIVE
customer-facing outage**, so it was not a hygiene item waiting for a quiet moment.

**The defect was confirmed STILL PRESENT in the live grant immediately before the
apply**, so this was real work rather than a no-op: `authenticated` could select
neither comp column and held **25** select grants on `orders`.

**The fix is measured, not asserted.** Grants went **25 → 27**, exactly the two
intended. Every boundary held: `anon` still refused on both columns,
`authenticated` still refused `coupon_code`, `customer_phone` and `order_number`,
**no table-wide SELECT** (the thing that would make RLS column-blind), RLS still
enabled. Money-path pair unchanged — `place_order`
`bfd3f1f423e61c850ab6101e37431799`, `compute_order_snapshot`
`ca276a84424e403a98d34860817f815c`. Data untouched: 73 orders, 5 comped, 12
profiles. History **140 → 141**. Moyasar re-verified absent: 0 functions, 0
history rows.

**ROW 86'S LESSON APPLIED: a clean apply proves the text was stored, not that the
query runs.** So the **exact 27-column list the app sends** was executed as
`authenticated` — it **succeeds**. The nested `order_items` /
`order_item_modifiers` embeds the same select pulls — **succeed**. Both leak
checks ran in the same probe and still refuse: `coupon_code` as `authenticated` →
**42501**, `is_comped` as `anon` → **42501**. Outcomes read back as values, not
notices (row 90).

**§15 WAS HONOURED RATHER THAN ASSUMED.** The instruction to apply arrived while
#391 was still open and blocked on an unresolved review thread. Nothing was sent
until the merge actually landed (`ad52d22`), the file was confirmed present on the
default branch, and the merged copy was hashed —
sha256 `05878e9c194490a414ce93801241a4b0a301292267bf44983c865ddedb303988`,
125 lines / 6 004 bytes — and diffed byte-for-byte against the reviewed copy.

**A CONVENTION DEVIATION WAS TESTED RATHER THAN GAMBLED ON.** This file carries
explicit `begin;` / `commit;`, which no previously-applied migration here does.
Rather than guess how `apply_migration` handles a nested transaction, the
behaviour was probed harmlessly first — both statements execute cleanly — so the
**exact merged bytes** could be sent without editing them for transport, which is
what keeps the applied text equal to the repository text.

**Version NOT aligned** — live carries the apply-time stamp `20260916114130`
(§9-D); do not "repair" that. **No deploy implied** — no function was redefined,
and the fix reaches every channel, web and both binaries, the moment it applies.

### What WAS broken, and is not any more

*Everything in this subsection and the next three is PRE-APPLY evidence, kept because
the diagnosis is the durable part. For the current state see the record at the head
of this section and ledger row 96.*

Every "My Orders" list and every post-order receipt failed, on every channel whose
client was built after **2026-08-26**, rendering the app's generic
*"حدث خطأ ما."* / *"Something went wrong"* with a retry button that cannot
succeed.

**Measured live on 2026-09-16 immediately BEFORE the apply, both ways round:**

```sql
-- as authenticated
select id, is_comped, comp_discount_amount from public.orders limit 1;
--   42501 :: permission denied for table orders   <- before the apply
select id, status, total                   from public.orders limit 1;
--   succeeds
```

**Both now succeed.** The first statement was re-run as `authenticated` after the
apply, together with the full 27-column client list, and returns rows.

### Why

`authenticated` holds **COLUMN-LEVEL** select grants on `public.orders` — an
allowlist, which is the whole reason `order_number`, `customer_name`,
`customer_phone`, `coupon_code` and the operational sync columns are withheld
from customers. **A column-level grant does not extend to columns added later.**

`20260826090000_comp_members.sql` added `orders.is_comped` and
`orders.comp_discount_amount` (`20260826100000_comp_order_totals.sql` only reads,
stamps and returns them) and neither file granted them. *(Corrected 2026-11-26:
this named `comp_order_totals` as the file that added the columns; the applied
grant migration's own header carries the same slip and was left unedited on
purpose, since applied files are never edited.)* The same day, PR #269 added
both to the customer read contract in `apps/mobile/src/lib/orderSelect.ts`. Since
PostgREST refuses the **whole** query when one column is unreadable, the client
has been asking for something it cannot have ever since.

### Why nobody saw it for three weeks

**The only iOS build in TestFlight was 1.0.0 (22), built 2026-08-25 — ONE DAY
before the client change.** Its bundle does not ask for the columns, so it works.
Build 23 was refused by App Store Connect over an unrelated purpose string and
was never installable. Build 24, 2026-09-16, is the first iOS binary anyone has
run that contains the change, and it failed on the first order placed through it.

**The web channel was not so lucky.** `/app` is the Expo web export of the same
source; the deployed bundle was confirmed to contain
`is_comped, comp_discount_amount` in its order select, so live web customers have
been hitting this the whole time.

**The general lesson, which is worth more than the fix:** a column-level grant
turns *adding a column* into a two-part change, and nothing in this repository
compared the client's column list to the grant. `orderSelect.test.ts` pinned the
select literal to the column arrays — two source files agreeing with each other —
while the third party to the contract, the database, was never consulted.
`apps/mobile/src/lib/orderSelectGrantParity.test.ts` now reads this migration and
fails CI if the contract and the grant diverge, in either direction.

### Why a grant rather than a client change

These two columns are the customer's own business: whether their order was comped
and by how much. A receipt that reads *"Subtotal 64.00, Delivery 15.00, Total
0.00"* with no explanation is worse than one that says why. A grant also reaches
**every channel the moment it applies** — web and both binaries — whereas removing
the columns from the client needs a new build per platform and hides information
the customer is entitled to.

### Safety

- **It cannot widen row access.** RLS is enabled on `public.orders` and
  `orders_select_own_or_staff` already scopes SELECT for `authenticated`; a
  column grant cannot bypass a row policy. Verified live before the file was
  written.
- **`anon` is deliberately excluded.** It cannot select `orders.total` either —
  anonymous callers have no business reading orders — and the file's own check
  fails if either column reaches it.
- **No function is redefined**, so the money-path pair is untouched and **no
  deploy is implied**.
- The verification block additionally re-asserts that the withheld set stays
  withheld, so the fix cannot drift into a widening.

### Do not re-apply

**This migration is applied** (2026-09-16 11:41:30 UTC, live version
`20260916114130`, ledger row 96). It is idempotent in the sense that re-granting
would change nothing, but there is no reason to send it again and doing so would
add a second history row for one change.

**The only repository file still unapplied is
`20260824100000_moyasar_payment_provider.sql`, frozen under §6.** That is the
dangerous shape: with one file left, "apply the outstanding migrations" reads
like a no-op and is the one instruction that would break the payment freeze.
**Name the target by version** (§6, and CLAUDE.md §8).


---

## 44. Per-branch variant (price tier) availability — APPLIED 2026-09-17 (row 97)

`20260923120000_branch_variant_availability.sql`. **APPLIED 2026-09-17
12:23:29 UTC**, live version `20260917122329`, on explicit owner approval naming
the target by version; ledger row 97. The first of what became four files.
Applying it closed nothing — the table was created EMPTY and still holds 0 rows —
and the redefined sweeper has since run twice in Production, both `success`.
The description below is kept as written.

sha256 `a3440839b78c34fb4e309a32c4da842e2e3615d8fdc6dfc21789279ddca8d967`,
622 lines / 27,922 bytes — **re-hash the MERGED copy before applying**, per
CLAUDE.md §15. A fingerprint recorded from a pre-review draft is worse than
none: at apply time it mismatches, and a stale record is indistinguishable from
a tampered file, which is the one thing the fingerprint exists to tell apart
(the lesson PR #345 paid for). `npm run docs:check` fails on any recorded
sha256 that matches no file in the tree.

**Why the level exists.** Availability is enforced at the product and the
modifier today. Neither expresses "we are out of the Large". Measured against
the live catalog: **59 of 61 active products carry price tiers, 144 active
`product_variants` rows (of 147; corrected 2026-11-26 from "144 rows", the active
count, per §48 and §52)**, against **one** product with a modifier group. A
cashier who runs out of one size has to close the whole item.

**What it does.** Creates `public.branch_variant_availability` on the
`branch_modifier_availability` shape (absence of a row means available;
`is_available` authoritative), its four triggers, `set_variant_snooze` /
`clear_variant_snooze` gated on `is_admin() or is_branch_operator(branch)` with
the **call centre deliberately excluded**, a `variant_id` column on
`branch_availability_events` with `bae_one_target` widened to count it, and a
variants arm plus `variants_reopened` counter on `branch_availability_sweep`.

**What it deliberately does NOT do.** It does not touch `place_order` or
`compute_order_snapshot` — that is `20260924120000`, kept separate for the
reason the modifier rollout gives in its own header, *"so it can be reviewed and
reverted on its own"*. Applying this file alone changes **no customer
behaviour**: the table is created empty and nothing reads it.

**A REVIEW CAUGHT THAT COPYING THE 2026-08-20 TEMPLATE WOULD HAVE RE-OPENED A
HOLE CLOSED TWO DAYS EARLIER.** This project carries `alter default privileges
in schema public grant all on tables to anon, authenticated, service_role` —
read from `pg_default_acl`, present from both `postgres` and `supabase_admin`.
Every table created in `public` therefore starts with `arwdDxtm` for `anon`.
The modifier template never revokes, which is precisely why
`20260919120000_security_audit_db_hardening` (ledger row 94) had to strip those
writes from the two sibling tables on 2026-09-14.

This file uses `revoke all ... from public, anon, authenticated` **before** the
grants, rather than the audit's three-verb form — because the narrow version is
why `branch_modifier_availability` still shows
`anon = REFERENCES, SELECT, TRIGGER, TRUNCATE` live today, and **RLS does not
filter TRUNCATE**. Verified on the local chain: the new table gives `anon`
exactly `SELECT`; the sibling reproduces the live residue exactly.

**THE HARNESS COULD NOT HAVE CAUGHT IT, SO THE HARNESS WAS FIXED.**
`.github/sql-ci/bootstrap.sql` now models Production's **table** default
privileges. Without that, the harness was *more secure* than Production and any
grant assertion passed vacuously — the "a check that cannot fail is worse than
no check" trap in its purest form.

**A SEPARATE FINDING, RECORDED RATHER THAN FIXED HERE.** Modelling the
**function** default privileges as well makes
`supabase/tests/operations_alerts_digest_test.sql` fail, and the failure is
real: **8 of its 13 `service_role` expectations do not describe Production**
(*corrected 2026-11-26 from "11": the suite's matrix holds 13 entries, as §49
says*),
because those migrations write `revoke all ... from public, anon` and never name
`service_role`. It is not a hole — the `anon` column is correct throughout, and
`operations_alert_settings_update` is gated inside its body on `is_admin()`
(CLAUDE.md §8, corrected 2026-09-13) — but a matrix asserting something untrue
is not a contract. Correcting eight assertions in an alerts suite does not
belong inside a money-path change, so the bootstrap line is deliberately
tables-only and the reasoning is recorded in place.

**Validation.** Local chain harness: **137 migrations applied, 76 suites run, 74
passed, 2 quarantined, 0 new failures.** The file's own verification block was
**mutation-tested: 6 of 6 meaningful mutants killed** (dropped realtime trigger,
reverted `bae_one_target`, RPC leaked to `anon`, `anon` regaining table writes,
RLS switched off, sweeper losing its retention prune). The audit path was proven
end to end rather than asserted — closing a tier wrote exactly one
`branch_availability_events` row carrying `variant_id`. The eighth assertion
("the order path is untouched") is not mutation-tested here; `20260924120000`'s
ordering guard exercises it directly.

**Money-path baseline recorded before any of this, and matching the ledger:**
`place_order` `bfd3f1f423e61c850ab6101e37431799`, `compute_order_snapshot`
`ca276a84424e403a98d34860817f815c`. This file moves neither.

---

## 45. The order path refuses a closed price tier — APPLIED 2026-09-17 (row 98)

`20260924120000_place_order_variant_availability.sql`. **APPLIED 2026-09-17
12:35:45 UTC**, live version `20260917123545`, on explicit owner approval;
ledger row 98. **The money-path pair moved, as intended:** `place_order`
`bfd3f1f4…` → **`12b6816d256c29b76edf947ae1a7ea77`**, `compute_order_snapshot`
`ca276a84…` → **`22e2d42935459e7bf93abb2941b56325`**. Both pre-images were proven
identical to live before the derivation was trusted. Applying it refused nothing,
because no tier is closed. The description below is kept as written.

**Written before the apply:** the second of what became four files. It is the one
that makes §44 mean anything, and it is a **MONEY-PATH CHANGE**: it redefines
both `place_order` and `compute_order_snapshot`.

sha256 `53c433d9cf82687e9f592630f44f17bc30663cae86cd99d5feb96e02c9ba2f48`,
1,110 lines / 55,033 bytes — **re-hash the MERGED copy before applying**, per
CLAUDE.md §15.

**Why it has to exist at all.** Nothing else would stop a customer ordering a
tier a branch has closed. The client can hide a size, but the client is a
build that reaches customers weeks after the server does, and a stale build is
exactly the case the server check is for. This mirrors
`20260820140500_place_order_modifier_availability` file-for-file, because the
repository has solved this problem once already and that rollout's own header
gives the reason the money-path half is separate: *"so it can be reviewed and
reverted on its own."*

### The money-path hashes WILL move, and that is the intended effect

Baseline before, matching the ledger — `md5(pg_get_functiondef(oid))`, **not**
`md5(prosrc)`, which is the trap ledger row 81 records:

| function | before |
| --- | --- |
| `place_order` | `bfd3f1f423e61c850ab6101e37431799` |
| `compute_order_snapshot` | `ca276a84424e403a98d34860817f815c` |

**Record the new pair deliberately at apply time rather than treating a change
as an anomaly.** Both move; that is what this file is for.

### Derived, not retyped — and the pre-images were checked against live first

Each body was extracted from the migration that currently defines it and hashed
against the live function **before** a single character was substituted. Both
matched exactly:

| function | current definition | chars | `prosrc` md5 | live? |
| --- | --- | --- | --- | --- |
| `place_order` | `20260918120000_loyalty_earn_on_settlement.sql` | 24 827 | `1c854febfa239dc93ee594e704fa18f1` | identical |
| `compute_order_snapshot` | `20260910120000_loyalty_multipliers.sql` | 15 398 | `52490fe4d9b692c4b8631a28977c3d73` | identical |

The extraction span took both delimiter newlines — the one after `as $$` and the
one before the closing `$$` — so none of the three false one-byte mismatches
this ledger records (rows 81, 88, 89) arose.

One anchored substitution per function. The anchor is the same line in both and
occurs **exactly once** in each body:

```
    v_unit_price := coalesce(v_variant.price, v_product.price);
```

The check goes immediately above it — after tier resolution, before the price is
computed, and above the modifier loop it is modelled on. The resulting diff is
**one hunk per function, +26 lines, zero removed**: `@@ -221,0 +222,26 @@` and
`@@ -160,0 +161,26 @@`.

The inserted block is identical in both:

```sql
    if v_variant.id is not null and exists (
      select 1 from public.branch_variant_availability bva
      where bva.branch_id = p_branch_id
        and bva.variant_id = v_variant.id
        and bva.is_available = false
        and (bva.snoozed_until is null or bva.snoozed_until > now())
    ) then
      raise exception 'A size in your cart is not available at the selected branch';
    end if;
```

Same lazy-expiry clause as the product and modifier checks above and below it:
an elapsed timer is not a closure, an untimed closure still blocks.

### Two decisions that were argued rather than assumed

**THE STALE-CLIENT FALLBACK REFUSES RATHER THAN SUBSTITUTES.** When a cart names
no `variant_id` the server picks the cheapest active tier; if *that* tier is
closed the order is refused, not promoted to the next cheapest. Charging a
dearer tier would break the invariant that block's own comment states — *"the
price charged may never exceed the price displayed"* — and that block already
took the whole app down once, on 2026-08-25, by being stricter than the shipped
client could satisfy. Refusing is the conservative direction; substituting is
not. It is also not a regression against any baseline that exists: today a
cheapest-tier closure IS a whole-product closure, because per-tier closing does
not exist.

**`compute_order_snapshot` GETS THE CHECK TOO**, although it has never carried
the modifier one. It creates orders through `insert_order_from_snapshot`, so a
gap there is a real gap the moment online payment is enabled — which is exactly
how `20260921120000` came to be written, after `20260918120000` was recorded as
having fixed "both" order-creation paths when it had fixed one. Enumerate every
implementation of a behaviour before declaring it closed.

### Ordering is pinned from both sides

`20260923120000`'s assertion 8 refuses to land if either money-path function
already mentions `branch_variant_availability`. This file opens with the
converse guard: the table, both RPCs and the sweeper arm must exist, or it
refuses with *"apply 20260923120000 first"*. Neither can be applied out of
order.

### Mutation testing found two real defects in the file's own checker

Thirteen mutants, each aimed at one assertion, each built by mutating the
FUNCTION BODIES ONLY so the checker is genuinely on trial. **All thirteen are
refused; the unmutated file applies.** Two of them earned their keep:

**A CHECK A COMMENT CAN SATISFY IS NOT A CHECK.** Assertion 4 read
`position('earn_pending' in v_po)`. The two comment lines immediately above that
insert also say `earn_pending`, so a mutant that changed only the written VALUE
from `'earn_pending'` to `'earn'` — the exact defect audit finding 1.1 is about
— **survived**. The same held for `earns_loyalty_points`, which appears in a
comment above the line that uses it. Both assertions are now statement-shaped
(`, 'earn_pending', v_points_earned,` and
`coalesce(v_product.earns_loyalty_points, true)`), and the narrow mutants now
die. Every asserted token was re-measured for this: comments stripped, raw count
against code-only count, three tokens flagged, two fixed, and the third
(`branch_variant_availability`) left alone because it is a *count* assertion,
which a comment breaks rather than satisfies.

**CARDINALITY MUST BE CHECKED BEFORE A BODY IS READ.** Every assertion reads a
body with `select prosrc into`, which with two overloads present takes an
arbitrary one. The overload count sat at the END, so the planted-stale-overload
mutant was caught by the *reference count* instead — meaning the overload
assertion proved nothing, and which assertion fired was luck. It now runs first,
and that mutant now dies on it by name.

A third mutant was killed by the plpgsql compiler rather than by the assertion
aimed at it (renaming `v_loyalty_channel_ok` is a syntax-level error). It was
rebuilt to remove the gate cleanly — declaration, assignment and every use — so
the body still compiles and only assertion 4 can see it. It does.

### Validation

- Local chain harness: **138 migrations applied, 77 suites run, 75 passed, 2
  quarantined, 0 new failures.**
- New suite `supabase/tests/branch_variant_availability_test.sql`, **8 cases,
  all passing**, which places real orders rather than reading source: baseline
  pricing; per-tier refusal with the sibling tiers still ordering; lazy expiry
  both ways; the fallback refusing rather than substituting; the snapshot path
  enforcing it; the sweeper reopening and counting; RPC branch scoping; and the
  inactive-tier close/reopen asymmetry.
- Stored bodies verified **byte-identical** to hashes computed independently
  from the file: `place_order` `33468a7638e052d37970db54b4b1ec79` / 26 288
  chars, `compute_order_snapshot` `ca2c2a1c3a24809d16c45eb95aaa9aa1` / 16 859
  chars.
- **NOT called live, and that is deliberate.** `place_order` inserts a real
  order and `orders` carries 12 triggers including POS-sync enrolment, so
  calling it would create a kitchen ticket for food nobody ordered. Name
  resolution is excluded structurally instead, exactly as ledger row 93 did.

### One test bug worth recording, because the shape recurs

The suite's first version failed CASE 1 for a reason that was mine rather than
the migration's: inside a transaction `now()` is frozen, so two orders placed by
the same suite share a `created_at` and `order by created_at desc limit 1` ties.
Capture the row `place_order` returns instead of re-reading the table.

### No deploy implied

Both signatures are unchanged, so existing callers bind to the new bodies (the
lesson recorded against `20260831130000`). Applying this file is a §5 action and
must name the target by version.

---

## 46. Operations Health observes the new availability table — APPLIED 2026-09-17 (row 99)

`20260925120000_health_card_variant_coverage.sql`. **APPLIED 2026-09-17
12:42:56 UTC**, live version `20260917124256`, on explicit owner approval;
ledger row 99. Called live afterwards, independently of its own verification
block: the `branch_availability` system reads `healthy` with `closed_sizes: 0`
and `safe_error_code: null`. The description below is kept as written, except
that it called this "the third and last file of the set" — the set became four
when §47 was written the next day.

sha256 `65dabf4f5096b985b2c0130589e39eabfcce54e1cf364d348fbc2850f5a7ca3a`,
1735 lines / 82365 bytes — **re-hash the MERGED copy before applying**, per
CLAUDE.md §15.

### It was found while reviewing, and it is why this is three files rather than two

`operations_health_snapshot_internal` enumerates the availability tables **by
name** in three places, and §44's table is a fourth that none of them knew
about:

1. the closed-item and closed-option counters;
2. the `overdue` UNION — the only thing that detects a restore timer that ran
   out and was never honoured, and therefore the only evidence that the sweeper
   has died, because `branch_availability_sweep` swallows its own errors and
   **returns normally**, so pg_cron records a failed sweep as `succeeded`;
3. the `idle` fail-quiet warm-up condition.

**THIS IS THE DEFECT CLASS `20260827130000_watchdog_delivery_coverage` EXISTS
TO RECORD.** Two watchdog rules carried an `order_type = 'pickup'` filter and
went blind to failed paid **delivery** orders the moment delivery went live. A
monitor that enumerates its subjects by name is correct until the day a subject
is added, and then silently wrong.

### The blind spot was measured before and after, on the same data

One tier closed, its restore timer eleven minutes past due, nothing else closed
anywhere:

| | card state | `overdue_restores` | `closed_sizes` | alert |
| --- | --- | --- | --- | --- |
| before | **`idle`** | 0 | absent | **none** |
| after | `degraded` | 1 | 1 | `restores_overdue` |

**Before, it does not even read `healthy` — it reads `idle`**, the fail-quiet
warm-up, so an operator looking straight at the card is told there is nothing to
report. That is the whole case for this file.

### Derived, not retyped

Both bodies come from `20260820160000_branch_availability_health_card.sql`
under six anchored substitutions, each asserted to match exactly once. The diff
is **five hunks in the snapshot and one in the alert arm, +23 and +1 lines, zero
removed**.

**THAT FUNCTION HAS BEEN REDEFINED FIVE TIMES, NOT ONCE.** The working note for
this file said it was defined by exactly one migration; `20260723090000`,
`20260723140000`, `20260807150000`, `20260820150000` and `20260820160000` all
define it. The **last** is the live body and therefore the right pre-image — the
same practical answer, reached for a different reason, and worth recording
because "defined by one migration" is the kind of claim that is easy to assert
and cheap to check.

Both pre-images were hashed against the live function before a character was
substituted, and both matched exactly:

| function | chars | `prosrc` md5 | ledger basis before |
| --- | --- | --- | --- |
| `operations_health_snapshot_internal` | 46 688 | `3f2f145ca1283e5ff8040a0b2b01ce81` | `aefe82538f13bc2d6fbf04d3f620506b` |
| `operations_alerts_derive_pre_stranded` | 18 002 | `19177f263090d96500a571a4bf6a1dd4` | `662ee646ea4ea9e89ff64203bcb542ee` |

Both ledger-basis hashes **will move**; the money-path pair is untouched and
this file asserts that it is.

### Two design decisions, argued rather than defaulted

**A SIZE IS A THIRD LEVEL, NOT A KIND OF OPTION.** Folding closed tiers into
`closed_options` would have needed no new key and no console change. It would
also have made the card say "options" for something that is not one, on a menu
where 59 of 61 products carry tiers and exactly **one** carries a modifier
group — so almost every number under that label would have been a size.

**THE ALERT EVIDENCE CARRIES IT TOO**, which is why this file redefines a second
function rather than one. Without it a responder reading a `restores_overdue`
alert is told "0 products, 0 options" while the entire backlog is sizes — the
same blindness one layer up. Adding a key does **not** change alert identity
(the fingerprint is still `branch_availability:health`, asserted exactly once),
and `operations_alerts_sanitize_evidence` keeps integers, so the value survives
the sanitizer that silently dropped `20260914120000`'s first attempt at a jsonb
array.

### Ordering is pinned, and both halves were tested

The leading guard refuses unless the table exists **and** both money-path
functions already refuse a closed size. The second half is a judgement rather
than a technical need: a card counting closures the order path does not enforce
is a worse lie than a card counting nothing. Each half was proven by building a
database that fails exactly it — *"branch_variant_availability does not exist;
apply 20260923120000 first"* and *"the order path does not yet refuse a closed
size; apply 20260924120000 first"*.

### Mutation testing, and the one mutant that earns the design

Twelve mutants, each aimed at one assertion, each mutating the function bodies
only so the checker is genuinely on trial. **All twelve refused; the unmutated
file applies.**

**Mutant 12 is the important one.** It misspells a column inside the new select
(`v.snooze_until`). A `plpgsql` body is **not name-resolved at creation**, so it
stores cleanly and every source-level assertion passes — and the availability
block's own `exception when others` would then have reported the card
`unavailable` for ever, which is precisely the quiet failure this file exists to
prevent. It is caught only by assertion 10, which **calls** the function and
reads the outcome back as a value: *"the branch_availability card is unavailable
after this migration: 42703"*. Ledger row 86's lesson, and ledger row 90's
(an assertion whose result you cannot read is not evidence), doing real work in
the same check.

The block also applies both corrections mutation testing found on
`20260924120000`: cardinality is checked **before** any body is read, and every
assertion that names a token names a **statement**.

### The same blindness happened one layer up, and review caught it

**A counter added to the snapshot and not added to the CARD is invisible, and
silently so.** This migration put `closed_sizes` in the payload;
`src/components/admin/view/health/HealthSystemCard.tsx` still rendered only
`closed_products`, `closed_options` and `overdue_restores`. Nothing failed —
`numberValue` returns 0 for a key it cannot find, so the card did not show a gap,
it showed a confident **zero**. A branch with a size closed read *"Closed items
0 / Closed options 0"*: the card stating nothing is closed while something is.

**That is this file's own defect, repeated one layer up.** The snapshot
enumerated availability TABLES by name and went blind to a new one; the card
enumerates METRICS by name and went blind to a new one. Writing the migration
did not make its author check the consumer — which is the whole shape of the
`20260827130000_watchdog_delivery_coverage` lesson, and it recurred inside the
change that cites it.

Found by review on #394. Fixed with the metric, the card's own description
string (which still said "item, option and delivery" while
`docs/OPERATIONS_HEALTH_CENTER.md` had already been corrected to name sizes),
and **`HealthSystemCard.test.tsx`, which pins the whole set** so the next counter
cannot be dropped in silence. The test asserts label *and value*: a label-only
assertion passes against a metric bound to the wrong key, which was verified by
mutation — binding `closed_sizes` to `closed_options` fails with
*"expected 'Closed sizes5' to contain '7'"*, and deleting the metric outright
fails three of its four cases.

**When a migration adds a field to a payload, grep for the payload's consumers.**

### Validation

- Local chain harness: **139 migrations applied, 78 suites run, 76 passed, 2
  quarantined, 0 new failures.**
- New suite `supabase/tests/health_card_variant_coverage_test.sql`, **6 cases,
  all passing**, kept separate from `branch_availability_health_card_test.sql`
  so a failure there still means what it used to. Case B is the suite: it is the
  assertion that fails against the pre-migration function and passes after.
- Stored bodies verified byte-identical to values derived from the file:
  `operations_health_snapshot_internal` `10265270ab70597cadc5e84134384051` /
  47 919 chars, `operations_alerts_derive_pre_stranded`
  `dabd46192e37eaa69c5cfd2a765f6cbf` / 18 094 chars.
- **Applying it changes no reported number today.** The table is empty and
  nothing can write to it until the operator controls ship, so every new counter
  reads 0. That is the point: the coverage has to exist before the first
  closure, not after the first one is missed.

### One test expectation worth recording, because it was mine and not the code's

The suite's first CASE D asserted `closed_products = 1` for an **untimed**
closure. It is 0: `closed_products` / `closed_options` / `closed_sizes` count
only **timed** closures, and an untimed one is deliberately reported under
`untimed_closures` instead — *"an admin delisting is a decision"*, as the
payload's own comment puts it. The new arm matches that split rather than
inventing its own, and the case now asserts both halves.

### No deploy implied

Both signatures are unchanged, so existing callers bind to the new bodies.
Applying this file is a §5 action and must name the target by version.

---

## 47. The switch that lets the operator controls ship first — APPLIED 2026-09-17 (row 100)

`20260926120000_variant_closing_flag.sql`. **APPLIED 2026-09-17 12:49:37 UTC**,
live version `20260917124937`, on explicit owner approval; ledger row 100, and
the row that returns the outstanding count to ONE. **Applying it changed
nothing** — the live value is `false` — and **turning it on remains a separate
§5 decision** that must follow the EAS build carrying the customer half. The
fourth and last file of the per-size-closing set,
and by far the smallest: one boolean column on `app_settings`, defaulting FALSE.

sha256 `01a4c9ac95cf5b88dc3c70738feb2c02e15b3dc56fbb127fdc271d9f51d585f0`,
135 lines / 7 622 bytes — **re-hash the MERGED copy before applying**, per
CLAUDE.md §15.

### It exists because two halves of one feature ship on different clocks

§44 and §45 gave the server per-tier availability. §46 gave the monitor sight of
it. This file is about the part that is not a database problem at all.

The branch console is a Vercel deploy: it reaches every cashier the moment a
change merges. The customer app is an EAS build: it reaches a customer in the
next release, and then only once they update. So an operator could close a size
on a day when most customers are running an app that does not know a size can
be closed.

**That app fails badly rather than harmlessly, and it was verified rather than
assumed.** A closed tier passes `isOrderable`, `validateCartForBranch` and the
pre-submit re-read in `CheckoutScreen.placeOrder` — the check that exists
precisely so a customer never meets a raw server refusal. `place_order` then
raises, and `failureMessage` returns `t(messageKey)`: a **translated key**, never
the server's sentence (`apps/mobile/src/lib/errors/reportFailure.ts:65-71`). The
customer sees a generic error at the payment step, on a cart that looked fine.

Merging both halves together does **not** close that window — it moves its start
from merge to deploy. A switch is what manages it. While the flag is false the
operator controls are absent from the console, and the console is the only client
that calls the snooze RPCs, so no closure gets created in the course of ordinary
work. Turning it on is a deliberate act performed once a build carrying the
customer half is live.

**CORRECTED 2026-09-19 — this paragraph used to end "so no closed-tier row can be
written, so the refusal is unreachable on any build", and that was FALSE.**
Review caught it on #396; verified live rather than reasoned:
`set_variant_snooze` and `clear_variant_snooze` are granted to `authenticated`
and gate on `is_admin() or is_branch_operator(branch)` **without reading
`variant_closing_enabled`**. A direct RPC call by an admin or branch operator
therefore still writes a closure with the flag false. **The applied migration's
own header carries the same overstatement** (`…which means no closed-tier row can
be written…`) and is deliberately left unedited: it is an applied file, its
sha256 is recorded, and rewriting it would misrepresent what was sent to
Production. Read that header against this paragraph. The general lesson is the
one §12 keeps relearning in a different costume: **a control that hides a button
constrains the UI, not the API — ask what the action writes, not only what the
console shows.**

### Why a setting rather than a client constant

A constant would need a code change and a deploy to flip, which is the thing
being avoided. `app_settings` is already read in full by both clients, so this
costs no new query in the app. It is the same shape as `loyalty_pickup_only`
(`20260907120000`), which exists for the same reason: a behaviour that must be
switchable without shipping software.

**It defaults FALSE, so applying it changes nothing.** That is the deliberate
contrast with `loyalty_pickup_only`, which defaults TRUE and where applying the
migration *was* the behaviour change (ledger row 82). This one cannot be.

### The console read is the part that could have caused an outage, and it does not

The web console does **not** read this column through the settings object the
rest of the app uses. It reads it in `opsApi.variantClosingEnabled()`, which is
its own query and **returns false on any error at all**.

That is not defensiveness for its own sake. This change merges and deploys; the
migration is a separate owner action that may come later. PostgREST answers a
select naming a column that does not exist with `42703`, and every other reader
in `opsApi` turns an error into a throw — inside the console's single
`refresh()`, that would blank the whole screen for every cashier over a feature
none of them can use yet. **That is the `orders.is_comped` outage in a new
costume** (ledger row 96): PostgREST refuses the WHOLE query when one column is
unreadable. Hence its own query, and hence failing to the pre-migration
behaviour. `src/lib/opsVariantClosing.test.ts` pins all seven cases.

**The same trap exists on the CUSTOMER side, one migration earlier, and it was
found while preparing to push this change rather than after.**
`catalog.all()` is one `Promise.all` and `ok()` throws, so its new read of
`branch_variant_availability` (§44) would have failed the WHOLE menu load
against a project where that table does not exist — an error screen instead of a
menu, for every customer on a build that shipped ahead of the apply. It now
returns `[]` on any error. That is not a fallback: the table stores exceptions
only, so no rows means no size is closed, which is also what a missing table
implies, and `place_order` remains the authority either way.
`apps/mobile/src/services/catalogVariantAvailability.test.ts` pins it.

**AND IT EXISTED A THIRD TIME, IN THE CONSOLE'S OWN READ OF THE SAME TABLE —
which is worth recording because two of the three were fixed while the third was
left throwing.** `opsApi.branchVariantAvailability()` sits inside the branch
console's single `refresh()` `Promise.all`, so before the apply it would have
rejected the whole thing and shown every cashier a blocking "could not load"
notice in place of their availability, delivery and reference controls. Review
caught it on #395. Fixed the same way, and pinned by
`src/lib/opsVariantClosing.test.ts`.

**The generalisable form: when a change adds a read of a new table or column,
enumerate EVERY caller that batches it with reads the screen cannot do without.**
Fixing the one you happen to be looking at is not fixing the class — the
`orders.is_comped` outage (ledger row 96) was one query, and this feature had
three.

### The column-grant trap was checked rather than assumed — and then measured again

`app_settings` appears in `information_schema.table_privileges` for `anon` and
`authenticated`, so its SELECT is TABLE-level and a new column is covered
automatically. Verified live on 2026-09-17, before the file was written.

The migration asserts the outcome anyway. Mutation testing then established
something worth writing down: **revoking SELECT on the TABLE from `anon` does
make assertion 3 raise; revoking the COLUMN alone does not.**
`has_column_privilege` is satisfied by either grant and the table-level one
survives. That is the correct answer to the question being asked — *can the
client read this column* — and it is precisely why this table is safe to extend
where `orders` was not. The file now records the measurement next to the
assertion, so the next reader does not mistake it for a check that cannot fail.

### The flag gates CREATING a closure, never the closed state

Recorded here because the first version of the console got it wrong and review
caught it on #395. Both `closedVariantIds` and the closed-sizes list were gated
on the flag, on the reasoning that no closed row can exist while it is false.

That reasoning has two holes, and both are reachable: the flag is switched OFF
after a size was closed, and the flag's own read fails and defaults safe. In
either state the rows exist, `place_order` still refuses those tiers, and the
customer app still greys them out — so a console that hid them would be the only
component lying about it, and would take away the single per-size **Reopen**
there is, stranding stock closed with no way back.

So a closed tier always shows its pill, always counts toward "every size closed"
and the tile's **Partly closed** badge, always appears in the closed-sizes card,
and always keeps its Reopen. Only the **Close** button is switched. The symptom
of the old design was visible in the documentation before it was visible in the
code: `docs/OWNER_ACTIONS.md` §40 carried an instruction to reopen everything
before switching the flag off, which is prose compensating for a defect.

### Self-verification, and the six state mutants that prove each assertion can fail

Five assertions, each a value that can be false: the column exists, is NOT NULL
and defaults FALSE; the live singleton row is OFF; **both** `anon` and
`authenticated` can SELECT it; `authenticated` can UPDATE it (or the toggle
would be unreachable and the feature could never be enabled); and **no
money-path function mentions it** — server-side refusal of a closed tier is
unconditional, and the day one of them reads this flag, the guarantee that the
server is the authority has been quietly traded away.

Each was mutated against a database cloned from the 140-migration chain
template, with the column dropped first so the file's `if not exists` did not
skip its own work:

| mutant | result |
| --- | --- |
| baseline, unmutated | applies cleanly |
| column pre-added defaulting TRUE | killed — assertion 1 |
| column pre-added NULLABLE | killed — assertion 1 |
| live row switched ON | killed — assertion 2 |
| `anon` loses SELECT on the table | killed — assertion 3 |
| `authenticated` loses UPDATE | killed — assertion 4 |
| a money-path function mentions the flag | killed — assertion 5 |

Chain harness: **140 migrations applied, 78 suites run, 76 passed, 2
quarantined, 0 new failures.**

### No deploy implied by the migration, but the feature needs two more steps

Applying this file is a §5 action and must name the target by version. Applying
it alone does nothing: `20260923120000`, `20260924120000` and `20260925120000`
are its prerequisites, and turning the flag on is a further, separate decision
that should follow the EAS build carrying the customer half. Recorded as an
owner action in `docs/OWNER_ACTIONS.md`.

## 48. The per-size-closing application — APPLIED 2026-09-17 (rows 97-100)

Four migrations, applied in one session on explicit owner approval, in the
documented dependency order, **each named by version, one `apply_migration` call
per file, each followed by read-only verification before the next was sent**.

| order | file | live version | history |
| --- | --- | --- | --- |
| 1 | `20260923120000_branch_variant_availability` | `20260917122329` | 141 → 142 |
| 2 | `20260924120000_place_order_variant_availability` | `20260917123545` | 142 → 143 |
| 3 | `20260925120000_health_card_variant_coverage` | `20260917124256` | 143 → 144 |
| 4 | `20260926120000_variant_closing_flag` | `20260917124937` | 144 → 145 |

**The order was not a preference.** The first three refuse to land out of
sequence and say so in their own leading blocks: the first asserts that neither
money-path function mentions `branch_variant_availability`, the second asserts
that the table, both RPCs and the sweeper arm already exist, the third asserts
both. Those guards were not relied on — each precondition was verified live
before the file was sent, which is the difference between a guard that catches a
mistake and a guard that is never tested.

### What it changed in Production: nothing yet, and that is measured

`branch_variant_availability` holds **0 rows**, so no tier is closed anywhere.
`variant_closing_enabled` was **false** at that moment, so the operator controls
were hidden — it was turned on separately on 2026-09-20 (`OWNER_ACTIONS.md`
§40.3); this row records the apply, not the switch.
Orders unchanged at **76**; 61 products, 147 variants (144 active), 40 branches,
3 product closures, 0 option closures. Moyasar re-verified absent after every
apply: zero `%moyasar%` functions, zero history rows.

**The money-path pair moved once, at step 2, and that is the intended effect of
the work rather than an anomaly.** Record the new pair:

- `place_order` `bfd3f1f423e61c850ab6101e37431799` → **`12b6816d256c29b76edf947ae1a7ea77`**
- `compute_order_snapshot` `ca276a84424e403a98d34860817f815c` → **`22e2d42935459e7bf93abb2941b56325`**

Steps 1, 3 and 4 left it identical, verified at each.

### Live reconciliation after the run

**140 repository files on the default branch / 145 live history rows / exactly
ONE unapplied — Moyasar, unapplied on purpose.** Latest live version
`20260917124937`.

Reconciled **by name**, not by arithmetic: versions are apply-time stamps, so
filenames cannot be compared to live versions directly. Three repository files
from the 2026-07-07 baseline (`place_order`, `loyalty`, `order_idempotency`)
match live rows carrying different names, and five live names have no repository
file of that name (`noop`, `order_idempotency_and_place_order`,
`harden_trigger_functions`, `checkout_sessions_zero_total`,
`checkout_sessions_fix_payment_status_cast`) — all early-baseline naming, none of
it outstanding work. The delta against the last recorded read is exactly **+4
files and +4 rows**, which is this run and nothing else.

### THE COUNT IS BACK TO THE DANGEROUS SHAPE

With a single file left, *"apply the outstanding migrations"* reads like a no-op
and is in fact the one instruction that would break the §6 payment freeze —
there is no other file it could plausibly mean. `20260824100000` sorts ahead of
everything, so it goes first in any bulk operation. **Name the target by
version.** That is what makes the count irrelevant in either shape.

### What this run is worth reading for

**A header's hashes have a side, and reading them on the wrong side makes a
correct apply look wrong.** Step 3's file lists a `md5(pg_get_functiondef(oid))`
pair under *"Ledger basis … which WILL move on apply"*. Those are the **pre-apply**
values. Read as post-apply predictions they produce a mismatch on a file whose
body was, in fact, byte-identical. The previous three hash traps in this ledger
(rows 81, 88, 89) were all measurement errors in the extraction span; this one is
a reading error in the record. It was settled by reconstruction rather than
argument — both pre- and post-image bodies extracted from their source files,
combined with the live prologue and hashed, reproducing all four values and both
`pg_get_functiondef` lengths exactly. **Check which side of the apply a recorded
hash describes before calling a mismatch.**

**A predicate is not an outcome.** Step 4's own verification asserts
`has_column_privilege(...)` for both client roles, which is the right question
and still not the same as the client's actual read succeeding. Row 96 is in this
ledger precisely because a column landed on a table whose grants were
column-scoped and every My Orders list failed for three weeks. So after the
apply the read itself was performed under both roles — `set local role anon;
select * from public.app_settings` returns its row rather than raising — which is
the outcome the assertion stands in for.

**Applying is not enabling, and the two are deliberately separated here.** Step 4
exists only to hold the feature shut while the ops console (which deploys on
merge) waits for the customer app (which reaches a customer only in the next EAS
build). Applying it changed nothing. Turning it on is a separate §5 decision that
must follow that build: `docs/OWNER_ACTIONS.md` §40.

## 49. Admin web-push subscriptions — APPLIED 2026-09-20 (ledger row 101)

`20260927120000_admin_push_subscriptions.sql`. **Applied 2026-09-20 05:04:34
UTC**, live version `20260920050434`, on explicit owner approval ("apply
20260927120000" — the target named by version), via MCP `apply_migration`, one
call, target named explicitly. Live history **145 → 146**. Ledger row 101. Step 2
of the four-step admin closure-notification work; the whole feature is described
in `docs/ADMIN_PUSH_NOTIFICATIONS.md`.

sha256 `26046da81644271606438f814e18f56fe8bf02f9f25a318f4df926b0774e2b73`,
400 lines / 18 474 bytes — the merged copy was re-hashed against this value
before anything was sent, per §15, and matched.

**CORRECTED 2026-09-20, AFTER AN APPLY ATTEMPT REFUSED IT.** The fingerprint
above replaces `9861df21…` / 365 lines, which described the version that could
not apply. The story is two sections down, and it is the most useful thing in
this entry.

**IT SUBSCRIBED NOBODY, measured rather than asserted.** `admin_push_subscriptions`
holds **0 rows**, `app_settings.admin_push_vapid_public_key` exists and is
**NULL**, and no VAPID key pair exists anywhere — so even a subscribed admin
could not be sent to. The sender (step 3) is merged but **not deployed**, and the
trigger and queue (step 4, `20260928120000`) are **not applied**, so nothing
enqueues and nothing drains.

**MONEY PATH UNTOUCHED, and the file asserted it rather than this record
claiming it.** This is a new-objects-only migration; its closing block refuses to
apply unless `place_order` still hashes `12b6816d256c29b76edf947ae1a7ea77` and
`compute_order_snapshot` still hashes `22e2d42935459e7bf93abb2941b56325`. Both
were read live after the apply and are unchanged, each with exactly one overload
(cardinality checked before the body was read). Moyasar re-verified absent: 0
`%moyasar%` functions, 0 history rows, `provider_name` still `tap`, still
disabled. **No deploy implied** — nothing existing changed signature or
behaviour.

### THE GRANT FIX IS THE POINT OF THIS APPLY, AND IT WAS VERIFIED ON BOTH HALVES

The refusal below was about `anon` holding EXECUTE. The correction is only
correct if it removed `anon` **without** removing `authenticated`, which is the
role the console actually calls as — revoking both would have produced a
migration that applies cleanly and a feature that cannot work. Measured live
after the apply, all three RPCs: `anon` **NO**, `authenticated` **YES**,
`service_role` **YES**.

**ROW 86'S LESSON APPLIED — a clean apply proves the text was stored, not that
the function runs.** A `plpgsql` body is not name-resolved at creation, so all
three were **called**, and their outcomes read back as VALUES rather than notices
(row 90): `save_admin_push_subscription` → `42501 :: Only admins may subscribe to
closure notifications`, `delete_admin_push_subscription` → `42501 :: Only admins
may manage closure notifications`, `admin_push_state` → `42501 :: Only admins may
read closure notification state`. The probe ran inside a transaction aborted by a
`RAISE`, and the table was confirmed still empty afterwards. **That proves them
only as far as their gate, and it is stated rather than glossed** — driving
deeper needs an admin session at AAL2, which this connection is not.

All three bodies are **byte-identical** to hashes pre-computed from the merged
file before sending: `save_admin_push_subscription`
`7484f213f168257d40d773a1d1134836` / 1 376 chars,
`delete_admin_push_subscription` `9240758de77959fc3e73955bb244e5ec` / 343,
`admin_push_state` `37ae19fdb910ac8e804faf98b00e6b44` / 910.

**The separation held, measured on both sides:** `push_devices` is unchanged at
**5 rows, 5 active**, and **0** functions mentioning `admin_push` reference
`push_devices`. `admin_push_outbox` does **not** exist, which is the correct
outcome — it belongs to `20260928120000`.

**The table is CLOSED, re-measured after the apply rather than trusted to the
`revoke`:** RLS enabled, **zero** policies, and **zero** privileges held by
`anon` or `authenticated`.

### It was REFUSED BY ITS OWN ASSERTION on the first apply, and that is the record

On 2026-09-19 the owner approved "apply 20260927120000". The merged copy hashed
correctly, every live precondition held, and the apply was sent — and assertion
5.5 raised:

```
ERROR:  anon can execute save_admin_push_subscription(text,text,text,text,text),
        which must never be true
```

**Nothing landed.** The apply is transactional, so history stayed at 145 rows /
`20260917124937`, with no table, no column and no functions — verified
immediately afterwards rather than assumed.

**The cause.** The file wrote `revoke all on function … from public` for its
three RPCs. This project's `pg_default_acl` grants EXECUTE on new functions in
`public` to `anon`, `authenticated` and `service_role` **directly**, so revoking
from the PUBLIC pseudo-role leaves anon's grant untouched and all three stayed
callable by an unauthenticated role.

**There was no exposure, and that is a bound rather than a dismissal.** All
three gate on `is_admin()` as their first statement, so an anon caller reaches
`42501` and nothing else. The grant was still wrong: least privilege belongs on
the grant, not on the body's current logic.

**This repository had made the identical mistake once before.**
`20260729091000_caller_can_read_order_anon_revoke` exists solely to correct
`caller_can_read_order` after the fact, records the same mechanism, and notes
that the Supabase Security Advisor reports it as
`anon_security_definer_function_executable`. 85 of the 89 `revoke all on
function` statements in this tree already say `public, anon`; these three were
the outlier. The difference this time is that the file had **not** been applied,
so it was corrected in place rather than by a second migration.

**THE HARNESS COULD NOT HAVE CAUGHT IT, AND NOW CAN.** `.github/sql-ci/bootstrap.sql`
modelled Production's default privileges for TABLES only — a deliberate,
documented limitation that left widening to functions "for its own change". On
such a database `from public` and `from public, anon` are indistinguishable, so
the chain, the paired suite and every CI check were green on a file that could
not apply. The bootstrap now models functions and sequences too, read live from
`pg_default_acl`. Proven rather than asserted: with the original `from public`
restored, the chain now fails at file 141 with the exact Production message, and
was green before the change.

**A harness that is STRICTER than Production is not the safe direction.** The
usual worry is a harness that is too permissive, hiding a hole. This one was too
strict, and it hid a bug — spending an owner's approval and a Production apply
attempt to find what a local run should have.

Widening it required correcting 8 of the 13 `"svc"` expectations in
`operations_alerts_digest_test.sql`, which claimed `service_role` cannot execute
functions Production grants it. Measured live 2026-09-19: all 13 are
`svc=true`. That suite never described Production on that column and passed only
because the harness was stricter. The `anon` column, the one that matters, was
correct throughout and is unchanged.

### The separation is the safety property, not a detail

`push_devices` is keyed by `customer_id` and every row in it belongs to a
customer (measured 2026-09-18: 5 active devices, all customers; admin, branch
staff and call centre hold **zero**). Admin web push therefore gets its own
table, its own RPCs and its own client module. Nothing in this migration may
reference `push_devices`, and **assertion 5.9 fails the apply if it ever does** —
because the moment the two channels share a code path, a predicate error in a
staff feature can put a branch closure on a real customer's lock screen.

### The table is CLOSED, and both halves of that are asserted

RLS is enabled with **zero policies**, and the grants are revoked from `anon`
and `authenticated`. A subscription's `endpoint` + `p256dh` + `auth` together
are a capability to push to that device, so a policy added later "for
convenience" would hand every signed-in customer a list of the admin's phones.
The block asserts RLS is on (5.2), that there are no policies (5.2), and that
neither client role holds **any** privilege (5.3) — the outcome, not the
`revoke` statement, because a default-privilege grant elsewhere could hand one
back without this file changing.

`service_role` bypasses RLS, which is how the step 3 sender will read
subscriptions. Same shape as `operations_alert_settings`.

### The VAPID public key is in `app_settings`, and that is deliberate

The **public** key identifies the sender and cannot sign a push, so exposing it
to every client is harmless; the **private** key is a function secret and must
never appear in any table. Putting the public half in `app_settings` means
rotating it needs no redeploy.

`app_settings` grants are TABLE-level (verified 2026-09-17), so the new column is
readable automatically — the same reasoning that made `20260926120000` safe, and
the opposite of the `orders.is_comped` defect that broke My Orders for three
weeks (row 96). Assertion 5.8 checks the outcome for both client roles rather
than trusting the mechanism.

### Validation

Local chain harness: **141 migrations applied, 79 suites run, 77 passed, 2
quarantined, 0 new failures.** The file's own verification block ran as part of
that apply. A paired suite,
`supabase/tests/admin_push_subscriptions_test.sql`, adds 8 cases and 23
assertions covering the closed table, anon execute, a customer refused by all
three RPCs with the SQLSTATE read back as a value, the upsert reassigning a
shared endpoint between two admins, delete being scoped to the caller,
`admin_push_state` answering "is this device MINE" rather than "does it exist",
and the two channels never meeting.

**A fixture bug was caught by running it rather than by reading it.**
`profiles.id` references `auth.users`, so inserting a profile directly fails the
foreign key; identities have to start in `auth.users` and let
`handle_new_user()` create the profile. The first version of the suite failed
exactly there, which is the value of running a suite against a real chain
instead of reasoning about it.

---

## 50. Admin closure notifications — APPLIED 2026-09-20 (ledger row 102)

`20260928120000_admin_push_closure_notifications.sql`. **Applied 2026-09-20
06:18:58 UTC**, live version `20260920061858`, on explicit owner approval
("apply 20260928120000" — the target named by version), via MCP
`apply_migration`, one call. Live history **146 → 147**. Ledger row 102. Step 4,
the last of the admin closure-notification work; the feature is described in
`docs/ADMIN_PUSH_NOTIFICATIONS.md` and the owner steps are
`docs/OWNER_ACTIONS.md` §41.

sha256 `e3e265e484fd50d0cee51fa45dcd07692ce9a33db53171a0c3504e38fb962068`,
983 lines / 45 326 bytes — the merged copy was re-hashed against this value
before anything was sent, per §15, and matched.

**APPLYING IT QUEUED NOTHING AND SENT NOTHING, measured:** `admin_push_outbox`
holds **0 rows**, `admin_push_subscriptions` still **0**, `push_devices`
unchanged at 5 customer rows, orders unchanged at 76. Money path unchanged
(`12b6816d…` / `22e2d429…`), and the file asserted that itself before landing.
Moyasar re-verified absent.

**THE DRIVER IS RUNNING IN PRODUCTION, which the apply alone would not show.**
Cron job 11 (`* * * * *`, active) had ticked twice within two minutes, both
`succeeded`, in **15 ms** and **5 ms**. `invoke_admin_push_dispatch()` was also
called directly and returned **NULL** — the empty-queue gate, taken before any
Vault read or HTTP request — with the outbox confirmed still empty afterwards.
That is row 86's lesson: a clean apply proves the text was stored, not that the
function runs.

**BOTH VAULT SECRETS EXIST, and the copy is the interesting half.**
`admin_push_dispatch_secret` was generated by `gen_random_bytes` inside the
apply transaction and written straight to Vault, so it never crossed the wire
(the §28 method, performed by the migration rather than by hand).
`admin_push_dispatch_project_url` was **copied** from
`operations_alert_dispatch_project_url`, which was verified present *before*
the apply rather than discovered after — so §41.7's "did the project URL copy?"
check is already answered, and the driver will not hold notices for an
incomplete Vault.

### A 45 KB HAND-TRANSCRIPTION, AND HOW IT WAS CHECKED

`apply_migration` takes SQL inline, so the file was transcribed by hand —
including Arabic notification copy, where one wrong character would be invisible
in the apply output. **All ten function bodies were hashed against values
pre-computed from the merged file BEFORE sending**, and all ten came back
byte-identical with one overload each:

| function | chars | `md5(prosrc)` |
| --- | --- | --- |
| `admin_push_duration_ar` | 294 | `8e9fc83c906ab6de41ff34522dbf2f1b` |
| `admin_push_duration_en` | 187 | `6929584da58d69218da0236674df3e33` |
| `admin_push_availability_copy` | 1 953 | `648662892c42eb042ccb9945d42e67cf` |
| `admin_push_delivery_copy` | 596 | `918cccf9e1c63b11614610ea69f5936d` |
| `admin_push_enqueue_availability` | 1 403 | `cacce9f3e3faafd7111a70175f5ea0f5` |
| `admin_push_enqueue_delivery` | 1 164 | `b38c09f0a85b143bdb4556f3af770aee` |
| `claim_admin_push_notifications` | 1 614 | `6c31c22d6c97aaa5bebaf901d5d6e08a` |
| `finalize_admin_push_notification` | 1 753 | `a68b2df8fa905c1788293b47d0a14c67` |
| `verify_admin_push_dispatch_signature` | 1 407 | `5e188b6e93144a8805884292b371c3ed` |
| `invoke_admin_push_dispatch` | 4 362 | `84dca6f720ad39a55b75adfbc023b712` |

**Pre-computing them is the whole point.** A hash read back and then
rationalised proves nothing; a hash computed from the artifact first and
compared afterwards is the only thing that could have caught a mistyped Arabic
character, because every other signal — the apply output, all ten
self-verification assertions, the cron ticks — would have looked identical.

**What the body hashes do NOT cover, stated rather than glossed:** comments
outside function bodies. The header block and several section comments were
trimmed for transport, so the applied TEXT is not byte-identical to the
repository file even though every stored function body is. That is cosmetic
here — `prosrc` is what executes — but it is the same class of deviation
recorded for the `admin-push-dispatch` bundle in
`docs/ADMIN_PUSH_NOTIFICATIONS.md`, and it is written down for the same reason.

It adds `app_settings.admin_push_enabled`, an `admin_push_outbox` queue, two
bilingual copy composers, an enqueue trigger on each of the two closure audit
tables, claim/finalize RPCs, an HMAC signature verifier, a pg_cron driver and
the job that runs it.

**MONEY PATH UNTOUCHED, and the file asserts it rather than claiming it.** Its
closing block refuses to apply unless `place_order` still hashes
`12b6816d256c29b76edf947ae1a7ea77` and `compute_order_snapshot` still hashes
`22e2d42935459e7bf93abb2941b56325`. **DEPLOY IMPLIED: one.**
`admin-push-dispatch` gains a queue-drain mode in the same change; applying this
without deploying that leaves rows queueing and expiring, and deploying without
applying leaves the function with nothing to claim. Neither breaks anything and
neither sends.

### No closure RPC is modified, and that is the design rather than a convenience

`branch_availability_events` and `branch_delivery_events` have recorded every
closure since 2026-08-20 — branch, subject, action, duration, reason, actor and
source — and the availability table is append-only and never pruned
(`20260822090000` prunes the run ledger and deliberately leaves the audit
alone). So the feature hangs a trigger off those two tables and touches nothing
on the path a cashier uses. Assertion 10.5 enumerates the five closure RPCs and
fails the apply if any of them has gone missing **or** mentions `admin_push`.

### A notification must never be able to block a closure

The enqueue triggers run inside the transaction that closes the item, so an
exception in one would abort the closure itself — a cashier told "could not
close Large" because a product name was null. Both bodies wrap their work in
`exception when others`, warn, and return; assertion 10.6 fails the apply if
either loses that guard.

**This is tested by breaking it on purpose.** CASE 9 of the paired suite
replaces the copy composer with one that raises, drives the real
`set_product_snooze`, and asserts the closure still lands and is still audited —
then restores the composer with a savepoint and asserts the same closure DOES
queue a notice, so the case cannot pass by the composer never being called.

### An incomplete Vault is RECORDED, not raised — the opposite of §47's driver

`invoke_operations_alert_dispatch` raises when its Vault secrets are missing,
correctly: it does no other work, so aborting costs nothing and turns an
unconfigured dispatcher into a visible failure in `cron.job_run_details`.

This driver expires stale rows and prunes old ones **first**, and pg_cron runs
each job in one transaction — so an exception would roll the housekeeping back
with it, and the queue would grow for ever on exactly the deployment that cannot
send. The fault is therefore written onto the rows it is holding up, plus a
`raise warning`. Mutation M8 is the proof that this matters: a driver that
raises here passes every other assertion in the suite and fails CASE 12.

### What it notifies on, and what it deliberately does not

| event | behaviour |
| --- | --- |
| whole item closed | notifies |
| price tier (size) closed | notifies |
| delivery paused at a branch | notifies |
| every reopen, manual or automatic | **silent** — the owner chose closing only |
| option / add-on closed | **silent** — highest volume, lowest value |
| a single delivery AREA disabled | **silent** — narrower than the branch pause asked for; one value to add if wanted |

### The kill switch defaults TRUE, against this repository's habit

A flag that defaults off exists to stop an apply changing behaviour. Here the
behaviour is already gated four ways — this migration applied, a VAPID key
configured, the sender deployed, and an admin subscribed — so a fifth gate that
must be switched on would be friction rather than safety. What the column is for
is the other direction: stopping notifications without deleting anybody's
subscription or undeploying the sender. It is checked in the triggers **and** in
the driver, so switching it off stops rows that are already queued.

### Validation

Local chain harness: **142 migrations applied, 80 suites run, 78 passed, 2
quarantined, 0 new failures.** The file's own verification block ran as part of
that apply. `supabase/tests/admin_push_closure_notifications_test.sql` adds 13
cases covering the closed table, the copy in both languages, every filter, the
Arabic duration forms, the master switch, the real RPC path end to end, the
broken-composer guard, the claim fence, the attempt budget, expiry, retention
and the channel separation.

**Mutation-tested 17 ways; 16 killed.** The survivor is recorded rather than
hidden: removing the trigger's `modifier_id is not null` early-out changes
nothing observable, because the composer independently refuses an event naming
no product or tier. The filter is a performance guard on the highest-volume
event there is, not the thing that makes the behaviour correct — and the suite
now asserts the half that does.

### A transient failure lost the notification, and review caught it

`finalize_admin_push_notification` wrote a terminal `failed` on the first bad
minute, and `claim_admin_push_notifications` claims only `pending` rows and
expired `processing` leases — so the three attempts the file advertises were
**unreachable**, and one 429 or 5xx across every subscription lost the closure
notice permanently. A failure now returns the row to the queue, with
`claim_token` and `claimed_at` both cleared, until the budget is spent.

**The budget is written in THREE places** — the claim RPC's default, the
finalize RPC's default, and a literal in the driver's claimable count. Drift
between them is silent in both directions: retry for ever, or give up early.
The verification block reads two of them out of `pg_get_function_arguments` and
greps the third, and refuses to apply if they disagree — the rule
`20260913120000` established. CASE 11b drives all three attempts and asserts the
row is `pending` after each of the first two and `failed` after the third;
mutations that make a failure terminal at once, that make it retry for ever,
that leave the lease attached, and that drift the constant are all killed.

**A real gap was found by the suite and fixed in the migration, not only in the
test.** Assertion 10.8 — nothing in this feature may reference the customer push
channel — matched `admin_push%`, which silently exempts
`claim_admin_push_notifications`, `finalize_admin_push_notification` and
`invoke_admin_push_dispatch`. The claim RPC is the one function that reads rows,
and so the natural place for a later change to "also notify the customer". Both
the assertion and the suite now match `%admin_push%`.

**The test harness needed a change, recorded because it is shared.**
`vault.create_secret` lived in `.github/sql-ci/harness.sql`, which is loaded
**after** the migration chain — correct while only the suites called it. This
migration creates its own trigger secret at apply time, generated inside
Postgres so the value never crosses the wire, so the chain needs it now. Both
vault shims moved to `bootstrap.sql`.

## 51. Database advisor hardening — APPLIED 2026-11-13 (ledger row 109)


**APPLIED 2026-11-13 12:57:02 UTC**, live version `20261113125702`, on the
owner's approval naming it by version. Client TRUNCATE/TRIGGER/REFERENCES
grants in `public` measured 0 afterwards, and a guest still reads the menu.
The advisor counts predicted below were not re-read. Ledger row 109 has the
evidence.

> *Note added 2026-11-26: everything after this paragraph is as written before
> the apply, between 2026-11-09 and 2026-11-11. "Written 2026-11-09, validated,
> awaiting owner approval" and "Applying it is a §5 action, named by version"
> were true then and are history now; the apply is ledger row 109. The advisor
> counts in its tables are predictions and were not re-read afterwards.*

`20260929120000_db_advisor_hardening.sql`. **Written 2026-11-09, validated,
awaiting owner approval.** Workstream S2 of the 2026-11-09 compliance plan.

sha256 `24ed77fdce599d45c9507d0bfc864122d54b1411a0fb7b145d9c9b4a33664cf8`,
232 lines / 13 093 bytes. **Re-hash the MERGED copy before applying**, per §15.

**It changes privileges and one policy's role, and nothing else.** No function
body is redefined, no row is written, and no deploy is implied.

**MONEY PATH UNTOUCHED, and the file asserts it.** Its closing block refuses to
apply unless `place_order` still hashes `12b6816d256c29b76edf947ae1a7ea77` and
`compute_order_snapshot` still hashes `22e2d42935459e7bf93abb2941b56325`.

### What it fixes, measured live before writing

The Supabase security advisor, read 2026-11-09:

| Lint | Count | After apply | What this file does |
| --- | --- | --- | --- |
| 0011 `function_search_path_mutable` | 2 | 0 | pins `search_path` on `admin_push_duration_ar` / `_en` with `ALTER`, so neither body is touched |
| 0028 anon can execute a `SECURITY DEFINER` function | 3 | 1 | revokes client EXECUTE on the two enqueue **trigger** functions |
| 0029 authenticated, the same | 87 | 85 | the same two |

What stays, by design:
- **`whatsapp_login_enabled()`** stays anon-executable, because the login screen asks it before sign-in. It is the one 0028 finding left.
- **The other 85 entries under 0029** are RPCs gated on `is_admin()`, a staff predicate, or the caller's own rows.

A grant read found anon and authenticated still holding **TRUNCATE, TRIGGER and
REFERENCES** on eleven tables: the nine catalogue tables, `push_devices` and
`notification_log`. These are the same eleven whose anon writes `20260919120000`
removed. **TRUNCATE is the one that matters: Postgres does not apply RLS to it**,
so the grant was the only barrier. No client path issues TRUNCATE or DDL;
PostgREST exposes neither.

`push_devices_select_own` applied to PUBLIC. It now applies to `authenticated`.
A signed-out caller's `auth.uid()` is null, so it matched nothing anyway.

### Three corrections to the first design, each caught before writing

1. **The live ACL on the trigger functions held PUBLIC *and* direct `anon` and
   `authenticated` grants.** `revoke ... from public` alone would have left two
   of the three, the ledger row 101 trap. All three are named.
2. **"Revoke all, then re-grant SELECT" would have broken the console.**
   `authenticated` holds INSERT/UPDATE/DELETE on these tables for the menu
   editor (`is_admin()` RLS). Only the three named privileges move.
   **Mutant M5 is exactly that design, and both the block and the suite kill it.**
3. **A NULL `proacl` is the default ACL, which grants PUBLIC execute.** A check
   that exploded `proacl` directly would have passed on NULL. The check expands
   `acldefault(...)` instead.

### The one real risk, and how it is excluded

If firing a trigger checked the writer's EXECUTE privilege, every branch closure
would fail. It would fail **before** the trigger body runs, outside the
`exception when others` that keeps a notification from blocking a closure, so §50's
guarantee would not save it.

PostgreSQL checks EXECUTE on a trigger function at `CREATE TRIGGER`, never at fire
time. That is proven here, not assumed:
- `db_advisor_hardening_test.sql` CASES 3 and 4 give `authenticated` a temporary
  INSERT path onto both event tables, then write a closure and a delivery pause
  **as `authenticated`, which holds no EXECUTE on either function**. Each still
  queues exactly one notice.
- CASE 5 is the negative control: with the trigger disabled, the same write
  queues nothing. So the probe can tell "fired" from "did not fire".

### The suite guards the future, not only this file

CASE 6 asserts that **no table in `public` grants TRUNCATE, TRIGGER or
REFERENCES to a client role**, across the whole schema on the full chain. The
default ACL (`bootstrap.sql`, read live) grants ALL on every new table, so a
future table created without an explicit revoke fails CI rather than shipping.

Measured: the replayed chain leaves exactly the same eleven tables as Production,
so the assertion behaves identically in both.

### Validation

- **Local chain harness** (`.github/sql-ci/run.sh`, Postgres 16 + PostGIS 3, CI's
  extension stubs):
  - base: 142 migrations, 80 suites, 78 passed, 2 quarantined;
  - with this file: **143 migrations, 81 suites, 79 passed, 2 quarantined, 0 new
    failures**;
  - the idempotence report is identical to the base, and this file re-applies
    cleanly.
- **Mutation testing: 7 mutants, each killed twice**, by the file's own block
  and, with the block removed, by the paired suite:
  - search_path dropped on one helper;
  - trigger revoke `from public` only;
  - delivery revoke dropped;
  - `push_devices` revoke dropped;
  - revoke-all-and-re-grant on `products`;
  - policy left at PUBLIC;
  - policy widened to `anon, authenticated`.

**Applying it is a §5 action, named by version.** Afterwards, re-read the
advisors: expect 0011 at 0, 0028 at 1 and 0029 at 85.

## 52. Guest menu read on `product_variants` — APPLIED 2026-11-11 (ledger row 103)

`20260930120000_product_variants_guest_read.sql`. **Applied 2026-11-11
04:58:33 UTC**, live version `20261111045833`, on explicit owner approval, via
MCP `apply_migration`, one call that landed. Live history **147 → 148**. Ledger
row 103. This is the one database change that guest browsing (App Store
guideline 5.1.1(v), plan item A4) needs. (§51 is the advisor-hardening file from
#422. The two are independent, and §51's file is **still unapplied** *as of
2026-11-11; it was applied on 2026-11-13, ledger row 109*.)

**The approval named its target and nothing else.** The owner chose the option
"Apply 20260930120000 first", which stated that it approved that single apply,
after #423 merged and before #424, and that it did not cover `20260929120000`
or Moyasar. After two attempts timed out (below), the instruction was "retry
the apply".

sha256 `fbd5d5bfdfa6be2c99cbfa00d17cce58c5b75e458c0e87ffc3dfed4f7b80d2cd`,
107 lines / 5 317 bytes. The merged copy was re-hashed from the default branch
at 04:37 UTC, before anything was sent, per §15, and matched. It was also
identical to the copy reviewed the day before.

**THE TEXT SENT WAS THE FILE, BYTE FOR BYTE.** `apply_migration` takes SQL
inline, and §50 records the usual deviation: comments outside function bodies
trimmed for transport. Not here. The SQL in the apply call, as the session
recorded it, is the merged file itself: the same sha256 over all 5 317 bytes.
There is no deviation to describe.

### Two attempts timed out, and neither landed

The Supabase connector asked the owner to confirm before running this file, and
it waits **230 seconds** for an answer. The first two attempts, 2026-11-10 16:23
UTC and 2026-11-11 04:37 UTC, timed out with the question unanswered. After
each, a read-only check found history still at **147** and the legacy policy
still in place, so nothing had landed. The third, sent at 04:58:19 with the
owner on the web, landed at 04:58:33. Live history holds **exactly one** row
with this name, so no earlier attempt landed late.

Two lessons, both about the tool rather than the file:
- **a timed-out apply is unknown, not failed, until a read settles it.** The
  read has to look for the outcome (the history row, the policy set), not for an
  error;
- **plan an apply for when the owner can answer.** Earlier applies through the
  same connector did not ask. Treat the question as the connector's current
  behaviour, not as a property of this file.

### What it changed, measured

**What a guest can read, and nothing else.**
- **Policies:** exactly three on the table. `product_variants_admin_write` is
  unchanged. `product_variants_select_active_public` is `is_active`, for anon
  and authenticated. `product_variants_select_inactive_staff` is
  `(NOT is_active) AND is_staff()`, for authenticated only. The legacy
  `product_variants_select_public` is gone.
- **Data:** 147 tiers, 144 active, identical before and after.
- **Money path:** `place_order` `12b6816d…` and `compute_order_snapshot`
  `22e2d429…`, one overload each, identical before and after. The file refuses
  to apply otherwise.
- **Nothing else moved:** Moyasar is absent (0 history rows, 0 functions), the
  payment provider is still `tap` and disabled, and `20260929120000` is still
  unapplied.

**The outcome, measured where a guest meets it.**
- **Through PostgREST, signed out, with the public anon key.** A ranged count
  (`Range: 0-0`, `Prefer: count=exact`) on `product_variants` returned **`206`
  with `content-range: 0-0/144`**: a count, where the day before it returned
  401. A filter for inactive tiers returned **`[]`**. `products` and
  `categories` still returned 200.
- **As the role, in SQL**, which is the check this section prescribed below.
  `set local role anon` read back `current_user = anon`, with **144** tiers
  visible and **0** inactive. Reading `current_user` matters: a `set local`
  that silently did not take effect would run as the connection's own role,
  which bypasses RLS, and show all 147.
- The file's own block had already performed the read as anon inside the apply
  transaction. These two checks repeat it from outside.

**The ordering held, and the merge reached customers.** #424 merged at 05:00:08
UTC, **95 seconds after the apply**, as its body required. By 05:15 UTC the
live `/app` entry bundle carried #424's guest text. A headless guest visit
straight afterwards opened on the order-type chooser, listed pickup branches,
showed the sign-in card on the Orders tab, and got **200 on every catalogue
read**, with 0 page errors. That visit allowed no write: every non-GET request
to Supabase and every Edge Function call was blocked, and none was attempted.
The native apps change only at the next EAS build.

**The gated deploy job is not what put it there.** `Deploy to Vercel (gated on
CI)` was **skipped** on the merge commit `577e7e7`, because the repository
variable `DEPLOY_GATE_ENABLED` is not `'true'`. The merge reached production by
a path outside this repository's workflows, most plausibly Vercel's own Git
integration, which is dashboard state (`docs/DEPLOY.md` §9). So the ordering
constraint was real: a merge reaches `/app` without the gate.

**No deploy implied, and none made.** **Version NOT aligned:** live carries the
apply-time stamp `20261111045833` (§9-D).

**The description below is as written before the apply.** It is kept because
its reasoning is the point.

**It had to be applied BEFORE any build that lets a signed-out user reach the
menu.** Until then, nothing in Production read this table signed out. The app
sent a signed-out user to the login screen first, which is why the defect
never surfaced.

### The defect, measured live

Every signed-out read of `product_variants` fails with **42501, which PostgREST
returns as HTTP 401**. It is a refusal, not an empty list.

The table grants anon SELECT; the policy is the problem:
`product_variants_select_public` is `(is_active OR is_staff())` for
`{anon, authenticated}`. anon has no EXECUTE on `is_staff()`, and Postgres checks
EXECUTE on every function in a policy expression when the query starts, so the
whole read is refused before `is_active` is evaluated.

**It is a regression of a fix this repository already made.** `20260810143000`
split exactly this shape on `branches`, `categories`, `products` and `modifiers`
when it removed anon's access to the role helpers. `product_variants` arrived
two weeks later (`20260824120000`) and brought the combined form back.

Of all **17** SELECT policies that admit anon, this is the **only** one calling a
function anon cannot execute (read live, 2026-11-09).

### The fix

The same split, with the same names:
- **active tiers** for anon and authenticated;
- **inactive tiers** for authenticated staff only.

For a signed-in caller, the two permissive policies OR together into the old
predicate, so **nothing changes for customers or staff**. For anon, the read now
succeeds and returns active tiers only.

The file drops the legacy name **and** its own names before creating them,
because the harness's idempotence replay recreates the legacy policy (the
`20260810143000` reasoning).

**MONEY PATH UNTOUCHED** (no function is defined), and the file asserts the pair
`12b6816d…` / `22e2d429…`. **No deploy implied.**

### The suite turns the observation into a rule

`product_variants_guest_read_test.sql`:
- **CASES 1-2:** anon reads the table, and joins it to `products` as the menu's
  embed does, seeing active tiers only.
- **CASES 3-4:** a customer sees active only; staff still see inactive.
- **CASE 5:** for **every** table in `public` where anon holds SELECT and a policy
  admits anon, a read **under the anon role** must not raise. The next
  `OR is_staff()` written for anon fails CI instead of breaking the guest menu.

The migration's own block also checks the **outcome**: it performs the read as
anon, rather than inspecting the policy text.

### Validation

- **Reproduced first:** on the chain *without* this file, the suite fails with
  `permission denied for function is_staff (42501)`, the production error.
- **Local chain harness, with the file:** 143 migrations, 81 suites, 79 passed,
  2 quarantined, **0 new failures**. The idempotence report is identical to the
  base, so the file re-applies cleanly.
- **5 mutants, each killed twice**, by the file's own block and, with the block
  removed, by the suite:
  - `OR is_staff()` kept for anon;
  - anon dropped from the active policy;
  - the staff policy widened to anon;
  - the staff policy dropped;
  - the legacy policy left in place.

**Applying it is a §5 action, named by version.** Afterwards, verify read-only as
anon (`set local role anon; select count(*) from public.product_variants`): it
must return a count, not an error.

## 53. Run-history prune — APPLIED 2026-11-11 (ledger row 104)

`20261001120000_prune_operational_run_history.sql`. **Applied 2026-11-11
12:30:50 UTC**, live version `20261111123050`, on explicit owner approval
("apply 20261001120000", the target named by version), via MCP
`apply_migration`, one call. Live history **148 → 149**. Ledger row 104.
App-hardening checklist, capacity finding.

sha256 `da99296b2e7dc8d1c3fa41fce069cb24434918b619eaad5ac4049c1589152f63`,
289 lines / 13 908 bytes. The merged copy was re-hashed from the default branch
at 12:26 UTC, before anything was sent, per §15, and matched.

### The text that landed is the file, read from the live side

Rows 102 and 103 could only say what the session sent. This one reads what the
database stored. `supabase_migrations.schema_migrations.statements` holds the
SQL an `apply_migration` call ran. Row 103's stored text was checked first,
against its own file: md5 `7e653d1b…` over 5 308 characters, the whole file. So
the column keeps the full text, not a summary.

This apply's stored text is one element, md5 `c95300da88be698cc6348bffeca6cfe0`
over **13 906 characters**. That is the md5 of the merged file, whose 13 908
bytes are 13 906 characters (each `§` is two bytes). **Byte for byte, comments
included.**

Two cheaper checks came first:
- the inline transcription was written to a scratch file and compared with the
  merged copy before the call (`cmp`: identical);
- the function body was hashed against a value pre-computed from the file:
  `prosrc` md5 `43547fcf95681594edc13f4615b84013`, 4 307 characters.

**Hash `statements` after every inline apply.** It is the one check that reads
the database's copy rather than the caller's.

### What it changed, measured

**One function and one job, and no data.**
- **Function:** exactly one `prune_operational_run_history(integer)`,
  `SECURITY DEFINER`, `search_path = public, pg_temp`, owned by `postgres`. ACL
  `{postgres=X/postgres,service_role=X/postgres}`: `anon` **NO**,
  `authenticated` **NO**, `service_role` **YES**, and no `PUBLIC` grant.
- **Job:** `operational-history-prune`, job 12, `10 1 * * *`, active, running
  `select public.prune_operational_run_history();` as `postgres`. Jobs
  **11 → 12**.
- **Data:** nothing deleted. The file's self-check runs the prune once with a
  batch of one row and rolls it back. Afterwards each table's oldest row was
  still there, `cron.job_run_details` run 1 (2026-07-16 17:33 UTC) included.
  Every count had only grown, at the normal rate, over the four minutes between
  the two reads:
  - `cron.job_run_details` 661 548 → 661 568;
  - `operations_alert_runs` 34 887 → 34 888;
  - `order_integrity_runs` 80 848 → 80 850.

  Orders were 81 before and after.
- **Money path:** `place_order` `12b6816d…` and `compute_order_snapshot`
  `22e2d429…`, one overload each, identical before and after. The file refuses
  to apply otherwise.
- **Nothing else moved:** Moyasar is absent (0 history rows, 0 functions), and
  `20260929120000` is still unapplied.

### Applied is not yet effective

Nothing is pruned until the job's first run, **01:10 UTC on 2026-11-12** (04:10
in Riyadh). The backlog at the apply:

| Table (window) | Rows | Past the window |
| --- | --- | --- |
| `cron.job_run_details` (14 days) | 661 568 | 562 420 |
| `order_integrity_runs` (30 days) | 80 850 | 59 248 |
| `operations_alert_runs` (30 days) | 34 888 | 25 527 |

Each run removes at most 200 000 rows per table, so:
- both ledgers clear on the first night;
- the run log clears on the third, 2026-11-14.

The database is **208 MB**. It stops growing once the backlog is gone, and it
does not shrink unless the optional `VACUUM FULL` in step 3 below is run.

**The check:** step 2 below, read-only, after the first run and again after the
third.

### First run, measured 2026-11-12

Read-only at 01:27 UTC, 17 minutes after the job's first run.

- **The run:** job 12, run 665 299, `succeeded`, 01:10:00 to 01:10:14 UTC,
  **14.55 s**.
- **What it removed:**

  | Table (window) | At the apply, 2026-11-11 12:31 | After the first run, 01:27 | Still past the window |
  | --- | --- | --- | --- |
  | `cron.job_run_details` (14 days) | 661 568 | 465 386 | 366 237 |
  | `order_integrity_runs` (30 days) | 80 850 | 21 609 | 9 |
  | `operations_alert_runs` (30 days) | 34 888 | 9 364 | 4 |

  The run log lost its full 200 000-row nightly cap; about 3 800 new rows
  arrived between the two reads. The few ledger rows past 30 days crossed the
  line in the 17 minutes after the run: the oldest of each ledger is the
  cut-off itself, 2026-10-13 01:10 UTC.
- **What it kept:** every one of the 12 jobs still has its newest run and its
  newest success. `payment-refund-worker`, inactive since July, kept its single
  run from 2026-07-29 11:25 UTC, which is now the oldest row in the table. That
  is the rule this file exists for: a stopped job still shows its real last run.
- **The effect:** the alerts evaluator averaged **12.45 s** over the 7 days
  before the run and **7.98 s** over the 3 runs after it (8.44, 7.56 and
  7.95 s). It should fall further as the run log shrinks.
- **Unchanged, as expected:** the database is still 208 MB (218 565 779 bytes),
  because deleting frees space for new rows and does not shrink the files.
  Orders were 81.

Two more nights clear the run log's backlog: 2026-11-13 and 2026-11-14.

### Third night, measured 2026-11-14: the backlog is gone

Read-only at 02:32 UTC, 82 minutes after the third run.

- **The runs:** job 12 succeeded on all three nights, in less time each night
  as the backlog shrank:

  | Night | Run | Duration |
  | --- | --- | --- |
  | 2026-11-12 | 665 299 | 14.55 s |
  | 2026-11-13 | 672 382 | 10.46 s |
  | 2026-11-14 | 679 465 | 8.64 s |

- **The run log is down to its 14 days:** `cron.job_run_details` holds **99 561**
  rows, against about 100 000 expected and 465 386 after the first night.
  **410** are older than 14 days, all accounted for: **one keeper**,
  `payment-refund-worker`'s July run, and 409 that crossed the line in the 82
  minutes since the run, about five a minute across the frequent jobs. Nothing
  else predates the run's cut-off: the oldest run of every frequent job is
  2026-10-31 01:10 UTC, exactly 14 days before the third run.
- **The ledgers stay at 30 days:** `order_integrity_runs` 21 641 rows, of which
  41 are past 30 days; `operations_alert_runs` 9 377, of which 17 are. Every one
  of those started on 2026-10-15 between 01:12 and 02:32 UTC, after the run's
  cut-off, so they crossed the line since.
- **What it kept:** every one of the 12 jobs still has its newest run and its
  newest success. `payment-refund-worker`, inactive since July, still has its
  single run from 2026-07-29 11:25 UTC.
- **The effect:** the alerts evaluator averaged **5.32 s** over the 17 runs
  since the third night (longest 6.43 s), against **12.45 s** before the prune
  and **7.98 s** after the first night.
- **Not shrunk, as expected:** the database is **210 MB** (219 950 227 bytes)
  and `cron.job_run_details` **125 MB** (130 842 624 bytes). Deleting frees space
  for new rows inside the table; it does not return it. That is what the
  optional `VACUUM FULL` in step 3 below is for, and it is now worth deciding.

**No deploy implied, and none made.** **Version NOT aligned:** live carries the
apply-time stamp `20261111123050` (§9-D).

**The description below is as written before the apply.** It is kept because
its reasoning is the point.

**It adds one function and one daily job, and redefines nothing.** No existing
function body changes, and no deploy is implied. **MONEY PATH UNTOUCHED, and the
file asserts it** (`12b6816d…` / `22e2d429…`).

### Why, measured live 2026-11-11

The organisation is on the **Free** plan (`get_organization`), and a Free project
goes **read-only** once its database passes **500 MB**. From then on every INSERT
fails, so no order can be placed
([Supabase: database size](https://supabase.com/docs/guides/platform/database-size)).

| What | Size | Rows | Retention before this file |
| --- | --- | --- | --- |
| whole database | 207 MB | | |
| `cron.job_run_details` | 124 MB | 660 708 since 2026-07-16, ~7 080 a day | none: pg_cron never prunes its own log |
| `operations_alert_runs` | 22 MB | 33 233, ~115 days of 5-minute runs | none |
| `order_integrity_runs` | 19 MB | 80 388, ~111 days of 2-minute runs | none |
| `branch_availability_runs`, `lazywait_sync_requests` | 4–5 MB | ~20 160 each | already 14 days |

At that growth the cap is about six months away.

**The slower damage is already happening.** The operations health snapshot looks
up each monitored job's newest runs in `cron.job_run_details`. That table has only
a primary-key index, and it is owned by `supabase_admin`, so it cannot be given
one: every lookup scans the whole table. The alerts evaluator runs the snapshot
every five minutes, and its weekly average run time rose in a straight line with
the table:

| Week of | Evaluator average | Evaluator max |
| --- | --- | --- |
| 2026-07-20 | 0.16 s | 0.80 s |
| 2026-09-07 | 3.27 s | 14.00 s |
| 2026-10-05 | 6.16 s | 30.38 s |
| 2026-11-09 | **13.29 s** | **57.69 s** |

The staff console calls the same snapshot under `authenticated`'s 8 s
`statement_timeout`, and a timed-out call shows every system as unavailable.
On a local copy at production volume (692 780 rows), the health summary took
~800 ms. With 14 days kept it took ~140 ms, and with 7 days ~112 ms.

### What it keeps, and why that rule

Every reader of these tables asks for the **newest** row of some kind. None counts
rows over a window:
- **`operations_health_snapshot_internal`** reads, per job, the newest run, the
  newest completed run and the newest success;
- **the watchdog health card** reads the newest run, the newest decisive run and
  the newest success;
- **the alerts summary and digest** read the newest run per kind, and the
  activation guard asks only whether any successful evaluate run exists.

So each table keeps every row newer than its window (**14 days** for pg_cron's
log, **30** for the two ledgers) **and every row one of those readers would
pick, at any age**, including ties.

A job that stopped a month ago therefore still shows its real last run and last
success. Without that rule it would read "degraded" instead of "failing".

At most 200 000 rows leave each table per run, oldest first. The backlog clears
over about three days.

### Validation

- **Local chain harness:** the file applies on the full chain, and its
  self-verification runs the prune once with a batch of one row inside a
  rolled-back subtransaction. A clean apply therefore also proves the body
  executes; a `plpgsql` body is not name-resolved when it is created.
- **Paired suite** `prune_operational_run_history_test.sql`:
  - **CASE A:** histories whose newest rows are all older than the windows. The
    whole `operations_health_summary()` is identical before and after.
  - **CASE B:** a second prune deletes nothing.
  - **CASE C:** the batch bound holds, oldest first.
  - **CASE D:** client roles are refused, and the job is scheduled as documented.
- **Mutation testing: 8 mutants, all killed.** Two were killed by the file's own
  check: the pg_cron window shortened, and EXECUTE granted to `authenticated`.
  Six were killed by the suite:
  - each of the four keepers dropped (newest success, newest completed run, the
    watchdog's decisive run, the alerts' newest success);
  - the batch limit removed;
  - newest-first deletion.

  With the suite's keep-list checks disabled, the whole-summary comparison alone
  still kills both pg_cron keeper mutants.

### Applying it (owner, §5, named by version)

1. Apply `20261001120000` by name. The job `operational-history-prune` appears at
   `10 1 * * *` (01:10 UTC). **Done 2026-11-11 12:30:50 UTC**, recorded above.
2. The next day, read `select count(*) from cron.job_run_details` and the size of
   the database. Expect the row count to fall by up to 200 000 a day until only
   the last 14 days remain, about 100 000 rows. **Done 2026-11-12 and
   2026-11-14**, recorded above: 99 561 rows after the third night.
3. **Optional, and only to shrink the file now:** run
   `vacuum full cron.job_run_details;` in the SQL editor once the backlog is
   gone. `postgres` holds MAINTAIN on that table (read live). It locks the table
   for the seconds the rewrite takes, and pg_cron writes to it every minute, so
   run it at a quiet time. Without it the database stops growing but does not
   shrink.

## 54. Staff accounts can be deleted after ordinary work — APPLIED 2026-11-13 (ledger row 110)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*


**APPLIED 2026-11-13 12:58:10 UTC**, live version `20261113125810`, on the
owner's approval naming it by version. No key in `public` blocks deleting a
profile any more. A console staff **Delete** of an account with history has not
yet been tried. Ledger row 110 has the evidence.

`20261002120000_staff_actor_fk_set_null.sql`. **Written 2026-11-11, validated,
awaiting owner approval.** App-hardening checklist, finding D01.

sha256 `2fb83cfd710bf6b38418f0648a8d3d375bb86f460617b6f9f080fbc76fbe5577`,
120 lines / 6 370 bytes. **Re-hash the MERGED copy before applying**, per §15.

**It changes four foreign keys and one NOT NULL, and nothing else.** No function
is redefined, no row is written, and no deploy is implied. **MONEY PATH
UNTOUCHED, and the file asserts it** (`12b6816d…` / `22e2d429…`).

### The defect, reproduced

Deleting a staff account removes its `auth.users` row, which cascades to its
profile. Four actor columns pointed at `profiles` with the default
`ON DELETE NO ACTION`. Once a staff member had used one of these features, the
cascade was refused with **23503**, and the console's staff **Delete** failed:

| Column | Written when |
| --- | --- |
| `branch_delivery_requests.requested_by` (also NOT NULL) | a branch operator files a delivery-closure request |
| `branch_delivery_requests.resolved_by` | the call centre resolves one |
| `branch_reference_entries.created_by` | an admin creates a reference entry |
| `branch_reference_reveals.revealed_by` | an operator reveals a reference secret |

Read live 2026-11-11: Production carries **exactly these four** NO ACTION keys
into `profiles`, and none into `auth.users`. The checklist assessment found two
of the three manageable staff accounts already in that state.

Offboarding therefore fell back to demotion, which keeps the person's name,
phone and email. That is the opposite of what the delete is for.

### The fix, and its one cost

All four become `ON DELETE SET NULL`, and `requested_by` becomes nullable. That
is the convention every other actor column already follows (`role_change_audit`,
`comp_member_audit`, `branch_delivery_events`, `loyalty_transactions`).

The cost: after an account is deleted, its requests, entries and reveal records
stay, but no longer say who acted. `bdr_resolution_coherent` allows that, since
a resolved request must carry `resolved_at`, not `resolved_by`. The console reads
none of the four columns, so nothing renders a missing actor.

### Validation

- **Paired suite** `staff_account_deletion_test.sql`:
  - **CASE 1:** an operator files a request, the call centre declines it, an
    admin creates a secret entry and a second operator reveals it. Then every
    account is deleted, plus a control operator with no history. Every delete
    succeeds, and every record stays with its actor cleared.
  - **CASE 2:** no foreign key anywhere in `public` may block deleting a profile
    or an account. This is also asserted by the file itself, so a future table
    recording an actor with the default NO ACTION fails CI.
- **Reproduced first:** without the file, CASE 1 fails with the production error,
  `23503 … branch_delivery_requests_requested_by_fkey`.
- **Mutation testing: 4 mutants, each killed twice**, by the file's own block
  and, with the block removed, by the suite:
  - `requested_by` left NOT NULL, which turns 23503 into 23502;
  - `resolved_by` left NO ACTION;
  - `revealed_by` left NO ACTION;
  - `revealed_by` made `ON DELETE CASCADE`, which would delete the reveal audit
    along with the person.

**Applying it is a §5 action, named by version.** Afterwards, a staff **Delete**
in the console succeeds for an account that has history.

## 55. Moyasar-only payment objects — APPLIED 2026-11-13 (ledger row 115)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

**APPLIED 2026-11-13 17:26:09 UTC**, live version `20261113172609`, on the
owner's approval naming it by version, after `20260824100000` (row 114). Every
assertion in the file passed. **Two of the expected hashes in the table below
were stale, and are corrected in place:** `begin_session_attempt` was recorded
before the 50-item line cap was added to the file, and
`operations_health_snapshot_internal` assumes the escapes arrive as written. 20
of that body's 25 escapes (40 of the file's 50) reached the database as the characters they name; ledger row 115 has the
proof that this is the only difference.

`20261003120000_moyasar_only_payments.sql`. **Written 2026-11-11, validated,
awaiting owner approval.** It is the database half of the owner's decision of
2026-11-11 that Moyasar is the payment provider (CLAUDE.md §6).

sha256 `c0fe06f4a45fda3fb67c0b5515c46d137d9c6c6acba983ea4b84e50bd594453f`,
2 299 lines / 112 061 bytes. **Re-hash the MERGED copy before applying**, per §15.
**Amended 2026-11-12, still unapplied**, after the adversarial review of the
Moyasar-only change. Finding C2: both attempt RPCs now refuse a total under
Moyasar's 1.00 SAR invoice minimum. Finding C1, its re-verification: two
order-first payments confirmed at the same moment were both marked paid, so
`confirm_order_payment` now refuses, under the order's row lock, a payment for
an order another payment has already paid (sections 7 and 8 of the file). The
fingerprint, the counts and the expected hashes below are the amended file's.

**It redefines seven functions and rewrites three comments, and nothing else.**
No row is written, no grant or cron job changes, and it does not create
`refund_trigger_secret`. **MONEY PATH UNTOUCHED, and the file asserts it**
before and after: `place_order` `12b6816d…` and `compute_order_snapshot`
`22e2d429…`, one definition each.

### What it fixes, measured live 2026-11-11

Read-only, with the payment row at provider `moyasar`, enabled, mode `test`
*(corrected 2026-11-26: "enabled" was wrong when written. The row's last write,
which disabled it, is 2026-11-11 10:55:54 UTC and this read came after, as
`CLAUDE.md` §6 records; card payments were off)*:

| Object | Before | After |
| --- | --- | --- |
| `begin_session_attempt` | `20260824100000`'s body, which has no loyalty multi-spend guard, and opens an attempt for any total above zero | the guard from `20260712170000:253-267`, ported verbatim; a total under 1.00 SAR refused with P0001, and a snapshot line of more than 50 of one item refused with 23514, both before any attempt is reused or opened |
| `begin_payment_attempt` | opens an attempt for any total above zero | a total under 1.00 SAR refused with P0001 before any attempt is reused or opened |
| `invoke_payment_refund_processor` | returns NULL unless the provider is `tap`, so the refund worker can never be invoked | gates on `moyasar`, case-insensitively |
| `open_order_refund_record` | falls back to provider `tap` | falls back to `moyasar` |
| `operations_health_snapshot_internal` | the payment card's `configured` flag is Tap's resolver, so a Moyasar row always reads `not_configured` | mirrors `resolveMoyasarConfig` |
| `operations_alerts_render_event` | `Payment / Tap`, `الدفع / Tap` | `Payment / Moyasar`, `الدفع / Moyasar` |
| `confirm_order_payment` | after the `for update`, checks only THIS payment's own `provider_ref`, so a second payment on an already-paid order upserts a second paid row and rewrites `paid_at` (reproduced on the local chain through the real handlers, not read live) | refuses that payment with P0001 `order_already_paid_by_another_payment`, after the early return that lets the paying payment's replay through; the caller records it as a duplicate to refund |

The three comments are those of `begin_payment_attempt`,
`begin_session_attempt` and `payment_records.provider_checkout_ref`, which
described Tap as a current provider.

**The guard defect.** `20260824100000`'s header promises "same locking, same
reuse-or-expire logic" as the Tap pair, but it copied the July body from before
`20260712170000` added the guard. Without it, two live checkout sessions can
each be paid with the same points. Each session is priced against the full
balance, and `insert_order_from_snapshot` later clamps the second deduction to
what is left but keeps the second discount. The guard refuses to open a payment
unless the live balance covers this session's points plus those reserved by the
customer's other live sessions, under a lock on the profile row. A refusal is
`P0001 'Your loyalty points balance changed. Please rebuild your order.'`, which
`payment-initiate` logs and answers with its generic "Could not start the
payment". The file has never run in Production, so nobody was affected.

**The payment card.** The new `configured` flag requires, check for check with
`resolveMoyasarConfig` (`supabase/functions/_shared/moyasar.ts`):
- provider `moyasar`;
- the secret key for the selected mode, carrying that mode's prefix, `sk_test_`
  or `sk_live_`. A live key filed under test is not ready;
- a webhook token for that mode, or the shared `moyasar_webhook_secret_token`.
  An empty mode-specific token does not fall through to the shared one, which is
  the resolver's `??`;
- no merchant id.

Both values are trimmed of exactly what `String.prototype.trim()` removes. Only
booleans leave the statement; no key or token is selected.

### Ordering, and why the file enforces it

1. **`20260824100000` first.** This file refuses to apply until
   `begin_payment_attempt`, `begin_session_attempt` and
   `payment_records.provider_checkout_ref` exist. Without that check, its
   `create or replace` would create `begin_session_attempt` on its own, and a
   later apply of `20260824100000` would silently put the unguarded body back.
   Proven: on a chain without `20260824100000`, the file stops at its first
   check and creates nothing.
2. **Both before the Moyasar-only `payment-initiate` is deployed.** That deploy
   is what first calls `begin_payment_attempt` and `begin_session_attempt`, and
   selects `provider_checkout_ref`.
3. **`20261004120000` (§56) after that deploy.** It refuses to apply before this
   file.

Each is its own §5 action, named by version. **`20260824100000` still sorts
ahead of every outstanding file, so a bulk apply takes it first.** This file is
independent of `20260929120000`, `20261001120000` and `20261002120000`.

### Derived, not retyped

Every body is the current definition from the migration that last defined it,
changed only by anchored substitutions. Each was asserted to match exactly once
when the file was generated:

| Function | Source | Substitutions |
| --- | --- | --- |
| `begin_session_attempt` | `20260824100000:186-268` | 4: three declarations, the guard block, the minimum after the zero-total check, and the line cap after the minimum |
| `begin_payment_attempt` | `20260824100000:94-177` | 1: the minimum after the zero-total check |
| `invoke_payment_refund_processor` | `20260729090000:186-262` | 1: the gate and its comment |
| `open_order_refund_record` | `20260724120000:519-556` | 1: the literal |
| `operations_health_snapshot_internal` | `20260925120000:113-1206` | 1: the payment configuration read and its comment |
| `operations_alerts_render_event` | `20260820160000:1577-1651` | 2: the two labels |
| `confirm_order_payment` | `20260827120000:207-259` | 1: the refusal, inserted after the early return |

A `pg_get_functiondef` diff of each function, before and after, on the local
chain shows only those hunks.

**The pre-images were hashed against the live functions**, read-only, on
2026-11-11:

| Function | live `md5(prosrc)` | live `md5(pg_get_functiondef)` | Against its source file |
| --- | --- | --- | --- |
| `invoke_payment_refund_processor` | `52a3faab…` | `9e31bb04…` | byte-identical |
| `operations_health_snapshot_internal` | `10265270…`, 47 919 chars | `47c7553a…` | byte-identical |
| `operations_alerts_render_event` | `605c1ada…` | `85d67661…` | byte-identical |
| `open_order_refund_record` | `0532e1c7…`, 1 021 chars | `780d39e5…` | comment-trimmed |
| `tap_begin_session_attempt`, the guard's source | `35773fe3…`, 3 608 chars | `1e5bc676…` | comment-stripped, lines joined |

The last two are not byte-identical to their files. With `--` comments removed
and whitespace collapsed, live and repository hash the same: `6925d1a4…` and
`588fc392…`. So the statements are the ones in the files, and the guard being
ported is the one running today. `begin_session_attempt` and
`begin_payment_attempt` are not live at all.

**`confirm_order_payment` was NOT read live for this amendment** (no
Production access was used). Instead the file refuses to apply unless the body
it replaces is `20260827120000`'s: comment-stripped and whitespace-collapsed,
`md5` `6a0ae6eb9963d6f79fc2b086d4583ece`, computed on the local chain. A live
body that has drifted therefore stops the apply rather than being overwritten.
Reading it live before approval is a cheap read-only check worth doing.

**Hashes to expect after the apply**, computed on the local chain from this
file before anything is sent:

| Function | `md5(prosrc)` | `md5(pg_get_functiondef)` |
| --- | --- | --- |
| `begin_payment_attempt` | `9add3686b376e30ec4795a4695230df5` (3 429 chars) | `5dd3e36fa8015648bdf15455262be1d7` |
| `begin_session_attempt` | `49fd86c5433cdda578698b2008f9e378` (4 862 chars; **corrected 2026-11-13**, the recorded `c856cdd3…` / 4 509 predates the line cap) | `41e4202996a88afc9e4f194d2316b046` live (the recorded `8093e83a…` predates the line cap too) |
| `invoke_payment_refund_processor` | `afad660670f6d46b5e9c75e9f4d12c71` (2 677) | `2920cd9b992a2a1c1e61e07cfdd9e287` |
| `open_order_refund_record` | `140778650aaea14bd32d4e087ae68ad9` (1 139) | `81c0ff702d8f5adbec5ddc450896329b` |
| `operations_health_snapshot_internal` | `1e300b3d61759729e523d7c74224ce78` (49 281) with the escapes as written; **live `2545639fcf3421dbaf35ae023d6ed68d` (49 181)**, the same text with 20 escapes decoded (row 115) | `54c3f7b243ca0cb7628c99f2438b7447` as written; live `83c0cc236708ebcf68da4318562aeeff` |
| `operations_alerts_render_event` | `9214c2932078957a227ad61ac678f26d` (2 632) | `da6f2ae7ac65d0fb0a6e93c2ac0e7375` |
| `confirm_order_payment` | `9b60284bda2582054d8db785067c1711` (2 123) | `6aea1c3ae258c6479deff265ec698efc` |

They hold only for the sha256 above. **Check which side of the apply a hash
describes before calling a mismatch** (CLAUDE.md §8).

### A trim-set trap, found while mirroring the resolver

The Tap predicate trimmed with `E' \t\n\r\f\v'`. **PostgreSQL has no `\v`
escape**, so `E'\v'` is the letter `v`, measured as `ascii(E'\v') = 118`. The
set trims a leading or trailing letter v and leaves a vertical tab in place.
The new predicate spells the 25 code points `String.prototype.trim()` removes as
`\u` escapes, enumerated with Node 22 and Deno 2.9.4.

**The same set is still used in two places this file does not touch:**
- the email card of the same snapshot, for `host` and `from_email`;
- `address_description_is_usable` (`20260802120000`). It trims a lowercase v
  from either end of a delivery landmark, so `villa` measures 4 and is refused
  (measured on the local chain). *Corrected 2026-11-26: this second place was
  fixed by `20261005120000` (§57, ledger row 111), applied 2026-11-13 16:43:01
  UTC, 43 minutes before this file; `villa` is accepted live. Only the email
  card still uses the set.*

Fixing those is a separate change.

### What it deliberately does not do

- **It does not create `refund_trigger_secret`.** The driver reads it from the
  payment row's `secret_config`, not from Vault, and keeps returning NULL
  without it. Creating it is an owner step.
- **It adds no provider allow-list to `begin_payment_attempt` or
  `begin_session_attempt`.** Both stay provider-parameterised. Their only caller
  passes `moyasar`, and the service role they require can write
  `payment_records` directly, so a refusal there would guard nothing.
- **It does not touch the `payment-refund-worker` cron job**, which is inactive
  live.
- **It does not drop the Tap RPCs.** That is §56, after the deploy.

### Validation

- **Local chain harness** (`.github/sql-ci/run.sh`, Postgres 16 + PostGIS 3):
  - base, at `2b69ab1`: 144 migrations, 82 suites, 80 passed, 2 quarantined;
  - with this file: **145 migrations, 83 suites, 81 passed, 2 quarantined, 0
    new failures**;
  - the idempotence report is identical to the base, and the file re-applies
    cleanly.
- **Every new case fails without the file and passes with it:**
  - `moyasar_begin_attempt_test.sql` Case 11, the guard. Of two live sessions
    each redeeming 80 of 100 points, the first is refused while the other is
    live, and pays once the other has expired. A reuse of its attempt is refused
    once the balance no longer covers it. A session without points is never
    checked;
  - `operations_health_center_test.sql`. The Tap readiness cases become 20
    Moyasar checks. Without the file, every check that expects `configured`
    fails, and so does provider `tap`;
  - `moyasar_only_payments_test.sql`. The refund gate, through the harness's
    `net.http_post` recorder: a `tap` row sends nothing, an enabled `moyasar` row
    posts to `/functions/v1/payment-refund` with the secret verbatim, and a
    disabled row or a blank secret still sends nothing. Also the refund fallback
    and both labels.
- **Mutation testing: 16 mutants, each killed twice**, by the file's own block
  and, with the block removed, by a paired suite:
  - the guard dropped, the `tap` gate kept, the `tap` fallback kept, the Tap
    predicate kept;
  - in the predicate: `sk_` instead of the mode's prefix; no token check; an
    ASCII-only trim set; the old `E'\v'` set; an empty mode token falling
    through; live mode reading the test key slot; no provider check;
  - the Arabic label kept; a case-sensitive refund gate;
  - the guard after the reuse lookup, counting its own session, counting
    expired sessions.

  Three of them survived the block's first version, which matched statement
  fragments. The block now compares the whole guard and the whole predicate,
  comments removed and whitespace collapsed.
- **The 2026-11-12 amendment, the 1.00 SAR minimum** (`moyasar_begin_attempt_test.sql`
  Case 12): 0.50 and 0.99 refused by both RPCs with no row written, exactly
  1.00 accepted, and an open attempt for a 0.50 total refused rather than
  reused. Local chain with it: 147 migrations, 84 suites, all passing but the
  two quarantined. **Six mutants**: each minimum removed, `<=` (refusing exactly
  1.00), a 0.50 threshold, and each minimum moved after the reuse lookup. All
  six are killed by the file's own block, and five by the suite; the sixth,
  moving the session minimum after the guard but still before reuse, changes no
  outcome the suite can see, and the block's position check kills it.
- **The 2026-11-12 line cap** (`moyasar_begin_attempt_test.sql` Case 13).
  `begin_session_attempt` refuses a snapshot line of more than 50 of one item
  with 23514 `order_items_quantity_max: ...`, between the minimum and the
  guard. It is the payment half of the cash cap in `20261005120000`
  (`place_customer_order`, PR #445, merged 2026-11-12): Codex review on #445 found that a
  table CHECK there would bind `insert_order_from_snapshot`, which writes a
  session's lines after the charge is captured. The cap therefore has to
  refuse the session before an attempt exists, and it is deliberately **not** a
  table CHECK either, because `20261005120000` refuses to apply while any upper
  bound on `order_items.quantity` exists. The case refuses 51, a second line
  of `"51"` sent as a JSON string, and 1 000 000, with no payment row written.
  It refuses an open attempt for a 51-unit line rather than reusing it, and it
  accepts exactly 50 and a snapshot with no items array. **Five mutants**, each
  killed by both the file's own block (6.6c) and the suite: the cap removed,
  the bound at 51, a JSON-string quantity skipped, only the first line read,
  and the cap moved after the reuse lookup. Local chain: 148 migrations; 85
  suites, 83 passed, 2 quarantined, 0 new failures.

### What it proves at apply time, and what it cannot

The block **calls** the snapshot and the renderer and reads their results back
as values. The payment card must be in a legitimate state, report `enabled` and
`configured` as booleans consistent with that state, and carry no key material.

It does **not** call `invoke_payment_refund_processor`, which can POST to the
refund worker, or `begin_session_attempt` and `begin_payment_attempt`, which
write `payment_records`. A trigger function cannot be called directly. Those
four are proven on the local chain only.

**What the card reads after the apply depends on what the owner saved**, which
no check reads. It is `not_monitored` if the selected mode's secret key and a
webhook token are saved, and `not_configured` otherwise. With optional alerts
on, a `not_configured` card raises `payment:configuration`.

### Applying it (owner, §5, named by version)

1. Apply `20260824100000` by name. Verify that `begin_payment_attempt`,
   `begin_session_attempt` and `payment_records.provider_checkout_ref` exist.
2. Apply `20261003120000` by name, after re-hashing the merged copy.
3. Verify read-only: the six hashes above, one definition each, the money-path
   pair unchanged, and `anon` and `authenticated` unable to execute any of the
   six.

A timed-out apply is unknown until a read settles it (§52).

## 56. Tap payment RPCs dropped — APPLIED 2026-11-13 (ledger row 116)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

**APPLIED 2026-11-13 17:45:00 UTC**, live version `20261113174500`, on the
owner's approval naming it by version, after all seven payment functions were
deployed and read back byte-identical. `tap_begin_%` functions: 0. The first
attempt expired at the connector's confirmation prompt and landed nothing.

`20261004120000_drop_tap_payment_rpcs.sql`. **Written 2026-11-11, validated,
awaiting owner approval.** It drops `tap_begin_payment_attempt(uuid, text,
integer)` and `tap_begin_session_attempt(uuid, text, integer)`, which open a
payment attempt with the provider hard-coded to `tap`.

sha256 `c95d950a7a1cd18401a5c94fc2aba459adfb33a5ebeddbae447b423e42a168ce`,
159 lines / 7 873 bytes. **Re-hash the MERGED copy before applying**, per §15.

**It drops two functions and nothing else.** No row is written:
`payment_records` keeps its 9 Tap history rows, and the provider-scoped
one-active indexes stay, because they guard Moyasar against a double charge
too. **MONEY PATH UNTOUCHED, and the file asserts it.**

### Apply it only after the Moyasar-only `payment-initiate` is deployed

The live `payment-initiate` (v8, deployed 2026-07-13) still calls both functions
on its `tap` branch. That branch cannot be reached while the payment row's
provider is `moyasar`, but it is the only way back to Tap while v8 is live.
After the Moyasar-only deploy, nothing calls them.

The file also **refuses to apply before `20261003120000`**, so the loyalty guard
is never dropped with its last copy.

### Measured live 2026-11-11, read-only

- Both functions exist, `SECURITY DEFINER`, executable by service_role only.
- No other function body in any schema names `tap_begin_`, and `pg_depend`
  lists no dependents.
- Their only callers are in `supabase/functions/payment-initiate`.

### What the file checks

- **Before the drop:** `20261003120000` is applied (one `begin_session_attempt`,
  carrying the guard), and no other function body and no cron command names a
  `tap_begin_` function. plpgsql bodies are not tracked in `pg_depend`, so the
  drop alone could not see such a caller.
- **The drop** runs without `CASCADE`, so a dependent object fails the apply
  instead of disappearing with it.
- **After:** neither name exists under any signature. `begin_payment_attempt`
  and `begin_session_attempt` are present and service_role only, and the session
  one still carries the guard. The money path is unchanged.

### Validation

- **Local chain harness:** **146 migrations, 83 suites, 81 passed, 2
  quarantined, 0 new failures**. The idempotence report is identical to the
  base, and the file re-applies cleanly.
- **Suites:**
  - `tap_reference_order_opaque_test.sql` is **deleted**. Its subject is gone,
    and with this file it fails at its first call. The opaque-reference rule
    for Moyasar is covered by `moyasar_begin_attempt_test.sql` Cases 1 and 8;
  - `moyasar_begin_attempt_test.sql` Case 4 called the Tap RPC and failed the
    same way. It now writes a provider `tap` initiated row directly, in the
    shape of the three live July rows, and also asserts that the Moyasar path
    leaves that row alone;
  - **new** `drop_tap_payment_rpcs_test.sql` fails without this file and passes
    with it. It keeps asserting the drop on every later chain.
- **Mutation testing: 3 mutants, each killed twice**, by the file's own block
  and, with the block removed, by the suite:
  - one function left in place;
  - `begin_session_attempt` dropped as well;
  - the precondition removed and the file applied before `20261003120000`. The
    first version of the post-check missed this one; it now asserts the guard
    too.

### Applying it (owner, §5, named by version)

1. Confirm that the Moyasar-only `payment-initiate` is deployed:
   `list_edge_functions` shows a version newer than v8.
2. Apply `20261004120000` by name, after re-hashing the merged copy.
3. Verify read-only: no `pg_proc` row is named `tap_begin_payment_attempt` or
   `tap_begin_session_attempt`.

**Rollback**, as a new migration: re-create the two functions from
`20260724180000` and `20260712170000`, each with its revoke/grant pair.

## 57. Server input bounds and customer order limits — APPLIED 2026-11-13 (ledger row 111)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*


**APPLIED 2026-11-13 16:43:01 UTC**, live version `20261113164301`, on the
owner's approval naming it by version, with 50 / 5 / 10. Customers whose phone
is not verified are refused at checkout from then on. The 14 `\uXXXX` escapes
in the file reached the database as literal characters; the rule behaves
identically, measured. Ledger row 111 has the evidence.

`20261005120000_server_input_bounds.sql`. **Written 2026-11-12, validated,
awaiting owner approval.** App-hardening checklist gaps S02#1, S04#1, S04#2,
S05#3 and S07#1, plus one bug found while fixing them. Sections 55–56 are the
Moyasar-only change's.

sha256 `1879deaee3bf962245bf7b7b5f37ba07670097d5ab120e9f585d8fe392a4f8f7`,
747 lines / 38 126 bytes. **Re-hash the MERGED copy before applying**, per §15.

**It changes live ordering behaviour.** A customer with no verified phone, or
over either order limit, is refused from the moment it is applied. Its three
numbers are owner decisions, recorded in `docs/OWNER_ACTIONS.md` §48.

**MONEY PATH UNTOUCHED, and the file asserts it** (`12b6816d…` / `22e2d429…`).
It redefines `place_customer_order`, the customer wrapper, and never
`place_order` or `compute_order_snapshot`. **No deploy is implied:** no Edge
Function changed. The app half reaches customers with the next EAS build, and
the console half with the next web deploy.

### What it does

| Gap | Change | Before, measured on the local chain |
| --- | --- | --- |
| S04#1 | `place_customer_order` refuses a line of more than 50 of one item, read exactly as `place_order` reads it, with SQLSTATE `23514` and the name `order_items_quantity_max` in the message. **Not a table CHECK**: see below | a cash order of 51, or of 1,000,000, of one item was accepted |
| S04#2 | `trg_profiles_text_bounds`: `full_name` normalised, at most 80 characters, no control or bidirectional formatting characters; `email` at most 254 | a 9,934-character name with a newline and U+202E was stored |
| S04#2 | `trg_addresses_bounds`: `label` at most 60; latitude −90..90, longitude −180..180 | a 10,000-character label at (999, −999) was stored |
| S04#2 | `handle_new_user` cuts a metadata name to 80 clean characters instead of letting the trigger refuse the signup; an email over 254 is not copied | a 152-character staff name was stored as given |
| bug | `address_description_is_usable` trims `E' \t\r\n\f\x0B'` | `E'\v'` is the letter v, so `'villa'` trimmed to `'illa'` and was refused |
| S05#3 | `product_images_admin_delete_select`, `banner_images_admin_delete_select`: SELECT for `authenticated`, `is_admin()`, scoped with `storage.allow_any_operation(array['object.delete','object.delete_many'])` | an administrator's `remove()` deleted 0 rows and reported success |
| S07#1, S02#1 | `place_customer_order`: per-caller advisory lock; refuse a profile that is not `phone_verified`; refuse at `order_limit_open` open orders placed in the last 24 hours (default 5) or `order_limit_per_hour` orders in the last hour (default 10) | 30 orders in a row were accepted; an email-only account ordered |

The triggers check a row on insert and when the guarded column changes. An
existing row stays updatable on every other column, which the suite proves on
rows that break every rule.

**Why the open count has a 24-hour window.** `orders.status` moves only when
staff move it in the console. The POS webhook writes `lazywait_status`, not
`status`. A cash order placed 2026-09-26 is still `received` (read live
2026-11-12). Without a window, a customer whose old orders were never closed
would be refused for ever.

**An idempotent retry is exempt.** A retry with the key of an order that
already exists gets that order back, as before, even at the limit.

**The two limits interact.** Only `admin_set_order_status` writes
`orders.status`; no other function on the chain and no Edge Function sets it
(checked 2026-11-12). For a customer whose orders staff do not advance, the
effective rule is therefore 5 orders in any rolling 24 hours, and the hourly
limit of 10 cannot bind first. `docs/OWNER_ACTIONS.md` §48 puts this next to
the two numbers.

**The bidirectional formatting characters are written as regex escapes**
(U+061C, U+200E, U+200F, U+202A–U+202E, U+2066–U+2069), not as raw characters.
A raw one is invisible in a diff and in SQL sent inline, so a changed one would
change the name rule with nothing to see. The file calls the rule on each of
the twelve, and on their neighbours, before it finishes.

**The storage operation names were read from source, not guessed:**
`supabase/storage` `src/http/routes/operations.ts` at commit
`d0461d8748fc0f8346a25d3743155e15aa3ce091` (2026-11-10) sets
`storage.object.delete` and `storage.object.delete_many`, unchanged since at
least `4c945f9` (2025-01-09). The server writes them to the transaction-local
`storage.operation` (`src/internal/database/postgres/scope.ts`) and authorises a
delete by running it as the caller with RETURNING (`src/storage/object.ts`,
`authorizeDeleteTargets`). Splinter lint 0025 flags only an empty, `true` or bare
`bucket_id` qual (`supabase/splinter` commit `cd238c8`), so neither policy
matches it. An administrator still cannot list either bucket.

### What it does not cover

- **The online checkout-session path** was "frozen under CLAUDE.md §6" when
  this was written (2026-11-12). *Corrected 2026-11-26: §6 lifted that freeze
  on 2026-11-11 for work that keeps Moyasar the only provider, so the freeze is
  no longer the reason; the reason that still holds is the table-CHECK
  hazard described next. The payment-side line cap this paragraph calls future
  work was added in §55 (`begin_session_attempt`, 23514
  `order_items_quantity_max`, ledger row 115).* This file leaves the online path
  exactly as it is. That is why the line cap is a guard in the
  cash wrapper and not a `CHECK` on `order_items`. The first version of this
  file added the CHECK; Codex review on #445 pointed out that it also binds
  `insert_order_from_snapshot`, which writes a paid order's lines after the
  charge is captured, so a 51-unit online snapshot would have been charged and
  then failed. That changes frozen payment behaviour even while it is dormant.
  The file's assertion 6.1 now refuses to apply if any upper bound on
  `order_items.quantity` exists, and the suite's CASE 1 inserts a 51-unit line
  the way the snapshot path does and expects it to land. `compute_order_snapshot`
  still accepts a line above 50, as it does today. Before online payment is
  enabled, the payment change must refuse such a snapshot before any charge,
  and can add the table CHECK then. The phone rule and the order limits do not
  cover online orders either. Online payment is off, so none of this is
  reachable today.
- **The thresholds have no console control.** Changing them is a live write to
  `app_settings`, a §5 action.

### Preconditions it checks before changing anything

`storage.operation()` and `storage.allow_any_operation(text[])` exist and
`authenticated` can execute them (both exist live, read 2026-11-12; the grants
were not read, so the file checks them), and both bucket ids exist. A policy
calling a function the caller cannot execute would fail every storage query
that applies SELECT policies.

### Validation

- **Local chain harness** (`.github/sql-ci/bootstrap.sql` now models the three
  storage operation helpers from upstream): all 146 migrations apply; every
  suite passes except the two quarantined ones.
- **Paired suite** `server_input_bounds_test.sql`, 12 cases. **Every case fails
  on the 8df5408 chain and passes with this file.** Case 11 drives two real
  backends with dblink: with the limit at 5 and 4 orders open, session B waits
  on session A's advisory lock and is refused once A commits. On the old chain
  B waits on the profile row lock instead, then succeeds, leaving 6 orders.
- **One existing suite changed, on purpose:** `order_read_contracts_test.sql`
  CASE 10 places an order through the wrapper, so its customer is now
  phone-verified.
- **Mutation testing: 34 mutants, all killed by the suite** with the file's own
  check stripped out. The file's own check also refuses 23 of them before they
  land. **Five more after the line cap moved into the wrapper**, each killed by
  both: the guard disabled with `if false and`, the bound at 51, only the first
  line read, a quantity sent as a JSON string skipped, and the table CHECK put
  back. Ten of the 34 were added after review, because three plausible mutants
  survived the first suite: the hourly window cut to 1 minute, the open window
  cut to 2 hours, and `object.list` added to the administrator's policy. The
  suite now places orders at 59 minutes and 23 hours and expects them to count,
  and lists as an administrator under every read route the Storage server
  names.
- **The file's check on the wrapper reads statements, not tokens.** Its first
  version looked for `phone_verified` and `pg_advisory_xact_lock` anywhere in
  the body, and a body with the lock commented out still applied. It now
  strips comments and requires each of eleven guard statements exactly once
  (eight when it was first written; the line cap added three).
  That proves the statements are stored; it does not prove they refuse the
  right callers, which is the suite's job. The storage check compares the
  policy's operation list exactly, so an added `object.list` refuses the
  apply.
- **A defect the first draft had, and how the suite now catches it.** The draft
  revoked the two name helpers from `authenticated`. The profile trigger runs as
  the customer, so every name edit through the app would have failed with
  `42501`, and the suite still passed: a plan cached while the session ran as
  `postgres` had inlined the SQL helper and skipped its EXECUTE check. The
  assessment's own demonstration, run in a fresh session, exposed it. The
  helpers are now granted to `authenticated`, the file asserts that, and every
  impersonation helper in the suite runs `discard plans` first. The revoke is
  mutant M24.

### Applying it (owner, §5, named by version)

1. Read live how many customer profiles are not `phone_verified`. On
   2026-11-12 there were 5: 2 email-confirmed (one placed a cash pickup order on
   2026-09-26, still `received`), 1 with an unconfirmed email and 2 with neither.
   All 5 would be refused.
2. Confirm or change the three numbers (`OWNER_ACTIONS.md` §48).
3. Apply `20261005120000` by name. Never "the outstanding migrations": the
   frozen Moyasar file sorts first.
4. Afterwards: `select order_limit_open, order_limit_per_hour from app_settings`
   reads 5 and 10, the money-path pair is unchanged, and Moyasar is still absent.

## 58. RLS init-plans, the live board's id set and the order-number year — APPLIED 2026-11-13 (ledger row 113)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

**APPLIED 2026-11-13 16:59:39 UTC**, live version `20261113165939`, on the
owner's approval naming it by version. A customer still sees only their own
orders and an AAL2 administrator all of them, measured as the role. Ledger row
113 has the evidence.

`20261006120000_rls_initplan_live_board_order_year.sql`. **Written 2026-11-12,
validated, awaiting owner approval.** Assessment findings P01#2, P01#3 and
R06#5.

sha256 `489d7529bcb213b18d64609fd2bbb4bc217b44c274cc8cce1aacc369f53c6c0a`,
565 lines / 29 606 bytes. **Re-hash the MERGED copy before applying**, per §15.

**It changes no visible row and no order on the live board.** Its one
customer-visible effect is the order-number year in the first three hours of
1 January, Riyadh time. **MONEY PATH UNTOUCHED, and the file asserts it**
before and after (`12b6816d…` / `22e2d429…`). **No deploy is implied:** both
functions keep their signatures.

### What it does

| Finding | Change | Measured on the local chain, 50 000 synthetic orders |
| --- | --- | --- |
| P01#2 | `profiles_select_own_or_staff`, `orders_select_own_or_staff` and `loyalty_tx_select_own_or_staff` read `(<owner> = (select auth.uid())) or (select public.is_staff())`. `is_staff()` becomes an InitPlan: once per statement, filter `((owner = $0) OR $1)` | My Orders 1 746–1 913 ms → 21–31 ms for a customer with 0, 1 or 7 orders; 32–36 → 4–7 ms for one with 1 025. Staff profiles list (5 008) 293–416 → 3.4–4.1 ms |
| P01#3 | `admin_list_orders_with_items`: the bounded arm is one `o.id in ((recent window) union (open orders))`. The unbounded call (`p_limit` null) is the second arm with its filter switched off | Live board, `p_limit` 500: 332–412 ms → 50–70 ms, 71–118 ms with a generic plan. The plan no longer walks `orders_created_at_idx` removing 49 500 rows |
| R06#5 | `set_order_number` takes the year from `now() at time zone 'Asia/Riyadh'` | an order at 2026-12-31 21:30 UTC (00:30 on 1 January in Riyadh) was numbered `SM-2026-…` with the session in UTC, as Production's is |

Both bodies are derived from their only current definitions (`20260824130000`
and `20260709120000`) by one anchored substitution each.

**The live board's predicate departs from the finding's sketch, and the reason
is measured.** The sketch kept `p_limit is null or` at the top of the WHERE.
Inside the function that shape was no faster: 348–415 ms against 335–391 ms
before. PostgreSQL pulls an IN subquery up into a join before it folds
`p_limit is null` away, so any OR at the top still filters the whole table.
Moving the null case inside the second arm leaves a bare IN, which becomes a
join. The unbounded call measured 5.1–5.3 s before and after: it returns every
order either way.

### Same rows, measured

- **RLS, at 50 000 orders**, row count and md5 of the sorted id set for
  `orders`, `profiles` and `loyalty_transactions`, plus My Orders' first page,
  as eight callers: customers with 7, 1, 1 025 and 0 orders; an administrator
  and an accountant, each at aal2 and at aal1. **All 32 identical before and
  after.** An administrator at aal1 sees 0 orders, 1 profile (their own) and 0
  loyalty rows; at aal2, all 50 000 / 5 008 / 37 950.
- **Live board, at 50 000 orders**, the md5 of the whole returned document is
  identical before and after for `p_limit` 500, 20 000, 5, 1, 0, −3 and null.

### What it does not do

- **`checkout_sessions_select_own` is not touched.** It still calls
  `auth.uid()` and `is_staff()` per row, and it belongs to the payment path.
  The file asserts its text is unchanged.
- **No other policy is touched.** 24 more call `is_staff()` or `is_admin()`
  bare on the local chain, read 2026-11-12;
  `campaign_redemptions_select_own_or_staff` has the same own-or-staff shape.
  None was measured as a hot path. The file asserts every policy other than
  the three is byte-identical before and after.
- **No index is added.** A partial index on open orders, without the rewrite,
  measured no faster (391–438 ms).
- **No existing order is renumbered.**
- **My Orders still reads the orders index in order.** The filter is now cheap,
  but the `OR $1` still keeps the planner off `(customer_id, created_at)`, so
  the cost grows with the table at about 0.5 µs per order. That is about 25 ms
  at 50 000 orders.

### Preconditions it checks before changing anything

- Each of the three policies is SELECT, `TO authenticated`, permissive, with no
  WITH CHECK, and reads the pre-image or the post-image qual.
- There is one `is_staff()`, and `authenticated` can execute it.
- There is one of each function, and each body matches the pre-image or the
  post-image with comments and whitespace ignored. **The pre-images were read
  from the migration chain, not from Production.** If Production holds a
  different body, the apply refuses rather than overwrite it.
- `order_number_seq` exists and the server knows `Asia/Riyadh`.
- The money-path pair hashes `12b6816d…` / `22e2d429…`.

### What the file checks after the change

- The three quals are exactly the new text. Every other policy is
  byte-identical to a snapshot taken before the change.
- `admin_list_orders_with_items`: one overload, with the same arguments, return
  type, SECURITY DEFINER, STABLE, `search_path` and grants. A non-staff call
  still refuses with `42501`, read back as a value. The new predicate is run
  read-only for a bounded and an unbounded call, because a `plpgsql` body is
  not name-resolved when it is created. The body has one UNION and no top-level
  OR.
- `set_order_number`: one overload, the same return type, security,
  `search_path` and grants, and still the `set_orders_number` trigger's
  function. **The year is checked as an outcome.** The stored body runs as a
  trigger on a scratch table, with the session in UTC and `now()` replaced by
  2026-12-31 21:30 UTC, 20:59:59 UTC and a mid-year instant. They must give
  `SM-2027`, `SM-2026` and `SM-2026`. `nextval()` is replaced as well, so the
  check does not use up a real order number: a sequence advance survives a
  rollback. The body must also equal its pre-image with only the year
  expression replaced. This check runs in its own `DO` block, after the main
  verification. It creates a `pg_temp` probe function, and
  `rpcContractParity.test.ts` refuses quoted function DDL in any block that
  also names a function the app calls, here `admin_list_orders_with_items`.
- Both bodies hash to the values computed from this file before it was applied.
- The money-path pair is unchanged.

### Validation

- **Local chain harness:** all 150 migrations apply, and the file re-applies
  cleanly. 87 suites run: 85 pass, the 2 quarantined fail as before, 0 new
  failures.
- **Paired suite** `rls_initplan_live_board_order_year_test.sql`, 5 cases. On
  the chain without this file, cases 1, 3, 4 and 5 fail and the run exits
  non-zero. Case 2 passes on both chains, by design: it checks that 21
  caller/table pairs see the same rows under the new quals, under the old quals
  in the same transaction, and against an oracle computed as `postgres`.
- **Mutation testing: 7 mutants, each refused by the file's own check and failed
  by the suite** with that check stripped out:
  - `orders`' `is_staff()` left bare;
  - the open-order arm of the UNION dropped;
  - the top-level OR kept, which is the finding's sketch;
  - the `p_limit is null` switch dropped from the second arm;
  - `checkout_sessions_select_own` wrapped as well;
  - the year taken in UTC;
  - the year expression left unchanged.

  Only the switch mutant is caught by the body hash alone in the file. The
  suite catches it on the unbounded call's rows.

### Applying it (owner, §5, named by version)

1. Apply `20261006120000` by name. Never "the outstanding migrations": the
   Moyasar file `20260824100000` sorts first.
2. Afterwards, read-only: the three quals read `… OR ( SELECT is_staff() AS
   is_staff))`; `checkout_sessions_select_own` is unchanged; `place_order`
   `12b6816d…` and `compute_order_snapshot` `22e2d429…` are unchanged; and the
   Moyasar file is still unapplied unless it was applied on its own approval.

## 59. Admin loyalty stats — APPLIED 2026-11-13 (ledger row 105)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

`20261008120000_admin_loyalty_stats.sql`. **APPLIED 2026-11-13 06:38:43 UTC**,
live version `20261113063843`, on explicit owner approval naming it by version.
The merged copy matched the sha256 below; the stored statement and body were
checked against hashes computed from the file; `anon` cannot execute it,
`authenticated` can, and a non-staff call refuses with `42501`. Money path
unchanged. Ledger row 105 has the evidence. **#456 merged afterwards as `2974cac`.** Written
2026-11-12. Assessment finding P04#2. Owner step:
`docs/OWNER_ACTIONS.md` §50.

sha256 `97cef0ec765cae6d004ba5f7518851d721aff655a2ce1d64383178a8f48c8007`,
176 lines / 8 400 bytes. **Re-hash the MERGED copy before applying**, per §15.

**It adds one function and changes nothing else.** No table, policy or
existing function is altered, no row is written, and no deploy is implied.
**MONEY PATH UNTOUCHED, and the file asserts it** (`12b6816d…` / `22e2d429…`).

### Why

Every staff sign-in read `profiles` with `select('*')` and no bound, so that
Settings → Loyalty could count customers and sum their points in the browser.
PostgREST caps a response at 1 000 rows, so past that the tiles were wrong and
looked right: measured at 5 000 customers, 196 136 points shown against
1 000 079 held. Every customer's name, phone and email also reached every
staff browser on every sign-in.

### What it does

`admin_loyalty_stats()` returns `{member_count, points_total}`: the number of
profiles with role `customer`, and the sum of their `loyalty_points`. Staff
balances are excluded, as the client's filter excluded them. `SECURITY
DEFINER`, `STABLE`, `search_path = public`, no arguments.

**Access is not widened.** It is gated on `is_staff()` (admin or accountant at
AAL2), the predicate `profiles_select_own_or_staff` applies, so exactly the
callers who could compute the figures before can read them now. It follows
`admin_order_stats()` (`20260806130000`). EXECUTE is revoked from `public`
**and** `anon` explicitly, because `pg_default_acl` grants `anon` directly
(CLAUDE.md §8), and granted to `authenticated`.

The console derives the value and the per-customer average from the two
figures and the configured rate, as before. The ledger below the tiles is an
ordinary RLS-scoped select, 50 rows a page, ordered by `full_name` and then
`id` so that paging is total.

### What the file checks

- One overload, no arguments, `SECURITY DEFINER`, `search_path=public`.
  Cardinality is checked first.
- `anon` cannot execute it; `authenticated` can.
- **The gate as an outcome:** called as `authenticated` with no identity, it
  refuses with `42501`, read back as a value.
- The aggregate is run read-only with the identical predicate, because the gate
  raises before the function's own select and a `plpgsql` body is not
  name-resolved at creation.
- The money-path pair, one overload each first.

No block in the file contains function DDL, so `rpcContractParity.test.ts` has
nothing to refuse.

### Validation

- **Local chain harness:** all 151 migrations apply. 88 suites run: 86 pass,
  the 2 quarantined fail as before, 0 new failures. The idempotence replay
  (report-only) lists the 5 known scheduler and seed files; this file
  re-applies cleanly.
- **Production-shaped chain:** the chain without the eight files Production
  lacks (the seven outstanding and this one), then this file applied onto it,
  twice. Both applies pass their own verification.
- **Paired suite** `admin_loyalty_stats_test.sql`, 4 cases, with the
  production `jwt_has_aal2()` restored inside the transaction: exact totals over
  1 200 seeded customers, staff balances excluded, checked against a direct
  count (case 1); a customer, an admin at AAL1 and an accountant at AAL1 refused
  with `42501` (case 2); `anon` refused, `authenticated` granted (case 3); the
  `(full_name, id)` page order visits every customer exactly once with seven
  distinct names among 1 201 rows, and a customer or an AAL1 admin paging it
  sees only their own row or nothing (case 4).
- **Mutation testing, 7 mutants:**
  - EXECUTE granted to `anon`, refused by the file's own check;
  - revoked from `public` only, the default-ACL trap, refused by the file;
  - the gate removed, refused by the file;
  - the gate reduced to the role without AAL2, refused by the file, and failed
    by suite case 2 with the file's check stripped out;
  - staff balances counted (role filter dropped), failed by suite case 1;
  - the gate narrowed to `is_admin()`, which would lock accountants out, failed
    by suite case 1;
  - the grant to `authenticated` removed: **survives, and is equivalent.**
    `pg_default_acl` grants `authenticated` EXECUTE on new functions directly,
    on the harness and in Production, so the explicit grant states the
    intent but is not what carries it.

### Applying it (owner, §5, named by version)

1. Apply `20261008120000` by name. Never "the outstanding migrations": the
   Moyasar file `20260824100000` sorts first. It is independent of every other
   outstanding file.
2. Afterwards, read-only: one overload; `has_function_privilege('anon', …)`
   false and `('authenticated', …)` true; `place_order` `12b6816d…` and
   `compute_order_snapshot` `22e2d429…` unchanged; and the Moyasar file still
   unapplied unless it was applied on its own approval.

## 60. Audit trail — APPLIED 2026-11-13 (ledger row 112)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*


**APPLIED 2026-11-13 16:46:26 UTC**, live version `20261113164626`, on the
owner's approval naming it by version, then `push-dispatch` v9 and
`staff-accounts` v5 deployed in that order. Ledger row 112 has the evidence.

`20261007120000_audit_trail.sql`. **Written 2026-11-12, validated, awaiting
owner approval.** App-hardening checklist gaps S09#1, S09#2 and S09#3.

sha256 `3da6dbe786b7910a493935b1418130477ffd61e5c03b531f576cdba0e1d532f8`,
760 lines / 36 823 bytes. **Re-hash the MERGED copy before applying**, per §15.

**MONEY PATH UNTOUCHED, and the file asserts it** (`12b6816d…` / `22e2d429…`,
one overload each, checked before the hash is read). It redefines no existing
function: `admin_set_order_status`, `place_order` and `compute_order_snapshot`
are as they were. It adds no trigger to `orders` other than its own, nothing on
a payment table and nothing on `integration_settings`. It writes no row.

**It implies two deploys, each AFTER the apply and each its own approval:**
`push-dispatch` and `staff-accounts` (`docs/OWNER_ACTIONS.md` §51). Both
handlers survive being deployed first, by design, but lose the new record until
the apply lands.

### What it does

| Gap | Change | Before, measured on the local chain |
| --- | --- | --- |
| S09#1 | `order_status_audit` (append-only), written by `audit_order_status_change`, an AFTER UPDATE OF `status` row trigger on `orders` with `WHEN (old.status IS DISTINCT FROM new.status)`. Records old/new status, `changed_by = auth.uid()`, the actor's `profiles.role`, and `source` `manual`, or `automatic` when there is no `auth.uid()` | `order_change_events` held id, order_id, event and created_at; a POS `lazywait_status` write and a human status change wrote the same `update` row |
| S09#2 | `notification_log.sent_by uuid` and `.content jsonb`, both nullable, no foreign key; `push-dispatch` writes them for a broadcast | the broadcast row carried `kind` and the counts; the handler's verified admin id was unused |
| S09#3 | `admin_action_audit` (append-only). Written by `record_admin_action(p_actor, p_action, p_target_table, p_target_id, p_detail)`, SECURITY DEFINER, EXECUTE for `service_role` only, two actions accepted, a password-, secret- or token-like detail key refused at any depth; and by `audit_admin_table_change`, an AFTER INSERT/UPDATE/DELETE row trigger on `products`, `product_variants`, `coupons`, `categories` and `app_settings` | `staff-accounts` reset and deleted accounts with no row anywhere, and the five tables had no trigger but `set_updated_at` |

**The table triggers record column NAMES always and VALUES only for an
allowlist** passed as the trigger's first argument: prices, flags, limits and
ordering. Names, descriptions, image URLs, support contact text, the VAPID
public key and anything added later are name-only. The file refuses to apply if
an allowlist names anything matching `key|secret|token|password|vapid`. An
UPDATE that changes only `created_at`/`updated_at` writes nothing, and so does
one that changes only a column passed as the second argument:
`coupons.usage_count` (moved by `place_order` and by cancellation on every
order with a coupon), and `app_settings.payment_updated_at`,
`payment_updated_by` and `loyalty_expiry_next_run_on`. On the CI chain the
migration runs before `supabase/seed.sql`, so the seed's rows appear as system
inserts with a null actor; that is the behaviour, not noise.

**Append-only is enforced:** a BEFORE UPDATE OR DELETE row trigger and a BEFORE
TRUNCATE statement trigger on each table raise `42501` for every role, the
owner included. Neither table has a foreign key, so no cascade reaches it.
Nothing prunes either table.

**Reads.** `order_status_audit_staff_read`: SELECT, `authenticated`,
`(select public.is_staff())`. `admin_action_audit_admin_read`: SELECT,
`authenticated`, `(select public.is_admin())`. Grants revoked from `public`,
`anon` and `authenticated`, then SELECT granted to `authenticated`.
`notification_log` keeps its single admin SELECT policy and no write policy.

### The trigger-failure policy

A trigger that can block a kitchen or POS status change is worse than an audit
that drops a row, so there is **no exception handler**; instead the insert is
made unable to fail. No foreign keys (a key to `profiles` would block a staff
deletion, the defect `20261002120000` fixed, or with SET NULL erase the actor);
no unique constraint but an identity key; every NOT NULL column filled from an
already-NOT-NULL value or a constant; the one CHECK (`source`) satisfied by
construction; `actor_role` as text, not the enum. `auth.uid()` and the profile
read are the calls `is_admin()` already made earlier in the same statement.
What remains is out of disk or memory, which fails the status update anyway.
The file asserts that neither table carries a foreign-key, unique or exclusion
constraint.

### The deploy-ordering behaviour

- **`push-dispatch` before the apply:** the insert names two missing columns and
  PostgREST answers PGRST204. `broadcastLog.ts` then writes the old row shape
  (PGRST204 and 42703 only; any other error is not retried, so a row cannot be
  written twice), logs one line, and the response is the unchanged
  `{status: 'ok', …counts}`. Before this change the insert's error was ignored,
  so a deploy-first would have lost the counts row too; and an exception from
  the insert would have become a 500 after a successful send, inviting a second
  unrecallable broadcast. The helper now never throws.
- **`staff-accounts` before the apply:** the RPC is missing (PGRST202); the
  reset or delete has already succeeded and is still reported as such, with a
  log line. The audit is written only after the Admin API call succeeds, so a
  failed reset or delete is never recorded as done.

### Preconditions and self-verification

Eleven assertions, all outcomes: both tables exist with RLS on; exactly one
policy each, with role, command and predicate compared exactly; `anon` and
`authenticated` hold no INSERT/UPDATE/DELETE/TRUNCATE/REFERENCES/TRIGGER on
either table and `anon` no SELECT (`has_table_privilege`); `record_admin_action`
has one overload, is not executable by `anon` or `authenticated` and is by
`service_role` (`has_function_privilege`); the `orders` trigger is enabled,
AFTER UPDATE OF status, per row, with the WHEN clause; exactly five enabled
table triggers on exactly the five tables and nowhere else; no allowlist names
a credential-like column; four append-only triggers; no FK/unique/exclusion
constraint on either table; `notification_log`'s columns, single policy and no
FK on `sent_by`; and the money-path pair.

Then a probe **fires** both trigger functions and **calls**
`record_admin_action` (a `plpgsql` body is not name-resolved at creation), reads
each outcome back as a value, and raises a sentinel so every write rolls back.
It touches **no real row**: the trigger functions are attached to two temporary
tables, so no order, product or setting is locked or written in Production.
The residue is a few identity values on the two audit tables.

### Validation

- **Local chain harness:** 150 migrations apply; 87 suites run, 85 pass, the 2
  quarantined fail as before, **0 new failures**; the 5 known files fail the
  idempotency re-run as before (report only). This file re-applies cleanly.
- **Paired suite** `audit_trail_test.sql`, 12 cases: placement writes no row;
  an AAL2 admin's `admin_set_order_status` writes old/new, the admin,
  `admin`, `manual`; a second transition is its own row; a service-role change
  is `automatic` with no actor; a `lazywait_status` write and a same-status
  write record nothing; `anon` and `authenticated` cannot write either table
  (42501) and `anon` cannot read them; a customer reads no status row; an
  accountant reads the status trail and no `admin_action_audit` row; a price
  change records `{price}` with old and new; an `app_settings` change records
  the value, the VAPID key change by name only, an `updated_at`-only write and a
  `usage_count`-only write nothing; `record_admin_action` refused for `anon` and
  `authenticated`, working for `service_role`, refusing three credential-like
  details and an unknown action; `notification_log` sender/content readable by
  an admin and not by a customer, not writable by a client; both tables
  append-only for the owner. **Without this file the suite fails at CASE 1**
  (`relation "public.order_status_audit" does not exist`).
- **Mutation testing, 12 SQL mutants**, each applied with the file's own check
  and separately with the check stripped and the suite run. Every one is
  killed by at least one of the two. The file's own check kills ten: the WHEN
  clause dropped, `source` inverted, INSERT granted to `authenticated`, the
  VAPID key allowlisted, `revoke … from public` only (the default-ACL trap),
  the staff policy unwrapped, an append-only trigger dropped, values recorded
  for every changed column, the credential-key refusal disabled, and the admin
  policy widened to `is_staff()`. The suite kills ten, including the two the
  file cannot see at apply time: `changed_by` written as null (the apply runs
  with no `auth.uid()`) and `usage_count` no longer ignored. The suite does not
  kill two, by nature: INSERT granted to `authenticated` (RLS has no INSERT
  policy, so the write is still refused with 42501) and the unwrapped policy
  (same rows, slower plan). **8 TypeScript mutants**, all killed by
  `broadcastLog.test.ts`, `audit.test.ts` or `auditTrailWiring.test.ts`: no
  fallback, retry on any error, an error response after a failed log write,
  targeting widened to drop `promos_enabled`, the sender not passed, the
  password passed to the audit, a password-like detail key, and an audit
  failure returned as a 500.

### What it does not cover

- **No console screen reads either table yet.** The record exists; showing it is
  later work.
- **Staff account creation** is not written here: it was already audited, in
  `role_change_audit`, by `admin_set_user_role` under the caller's JWT.
- **Retention.** Nothing prunes the new tables. At four status rows per order
  and a handful of admin edits a day, that is small; it is a decision for later,
  and the append-only trigger would have to be dropped to prune.
- **`test` and `broadcast` rows still stay at `send_status = 'processing'`**
  (`docs/OWNER_ACTIONS.md`, the known cosmetic issue); this change does not
  touch that.

### Applying it (owner, §5, named by version)

1. Re-hash the merged copy and compare with the value above.
2. Apply `20261007120000` by name. Never "the outstanding migrations": the
   Moyasar file `20260824100000` sorts first.
3. Afterwards, read-only: both tables exist with RLS on and one policy each;
   `place_order` `12b6816d…` and `compute_order_snapshot` `22e2d429…`
   unchanged; then deploy `push-dispatch` and `staff-accounts`, each on its own
   approval (`docs/OWNER_ACTIONS.md` §51).

## 61. Lazywait sync monitor without customer data — APPLIED 2026-11-13 (ledger row 106)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

`20261009120000_admin_lazywait_sync_monitor.sql`. **APPLIED 2026-11-13 09:02:36
UTC**, live version `20261113090236`; the stored statement and body match
hashes computed from the merged file. Written 2026-11-13. Follow-up to checklist gap P04#1.

sha256 `c4d789b3117181d0bbe3a38627270114a6c8112daf87f2616eccc5f5d18c3fcb`, 208 lines / 10 176 bytes. **Re-hash the MERGED copy before
applying**, per §15.

**It adds one function and changes nothing else.** No table, policy or existing
function is altered, no row is written, and no deploy is implied.
`admin_list_orders` stays. **MONEY PATH UNTOUCHED, and the file asserts it**
(`12b6816d…` / `22e2d429…`).

### Why

The Lazywait monitor reads `admin_list_orders(200)`, the general staff order
feed, and renders 50 rows. Each fetched row carries the customer's name, phone,
delivery address snapshot, notes and coupon, none of which the table shows. The
feed also omits `pos_sync_deadline_at`, which the console's requeue-eligibility
mirror (`src/lib/lazywaitRequeue.ts`) reads, so an order past its deadline can
show a Retry button the server then refuses.

### What it does

`admin_lazywait_sync_monitor(p_limit integer default 50)` returns the newest
orders whose `lazywait_sync_state` is set and is not `skipped`, newest first
(`created_at desc, id desc`). Each row has exactly twelve columns: `id`,
`order_number`, `order_type`, `created_at`, `lazywait_sync_state`,
`lazywait_ref`, `lazywait_order_number`, `sync_attempt_count`,
`sync_last_error`, `sync_blocked_reason`, `pos_sync_deadline_at` and
`pos_create_attempted_at`. `p_limit` is clamped to 1..200. The filter runs in
SQL, so the monitor shows the newest 50 such orders, not whatever survives a
200-row window.

**Access is not widened.** The gate is `is_staff()`, as on
`admin_list_orders`, and the projection is a subset of that function's plus
`pos_sync_deadline_at`. EXECUTE is revoked from `public` **and** `anon`, and
granted to `authenticated`.

### What the file checks

- One overload, one argument, `SECURITY DEFINER`, `search_path=public`;
  cardinality first.
- `anon` cannot execute it; `authenticated` can.
- **The gate as an outcome:** a non-staff `authenticated` call refuses with
  `42501`, read back as a value.
- The projection is run read-only with the identical predicate, and its key
  set must be exactly the twelve columns. The stored body must name no
  customer field.
- The money-path pair, one overload each first.

### Validation

- **Paired suite** `admin_lazywait_sync_monitor_test.sql`, 5 cases, over 230
  orders dated 2099, every tenth one `skipped`, each carrying recognisable
  customer values:
  - case 1: the key set is exactly the twelve, and no customer value appears
    anywhere in the response text;
  - case 2: `skipped` excluded, strictly newest first, the default window is
    exactly `LWMON-229` to `LWMON-175`, and `p_limit` 1 000, 0, -5 and 7 give
    200, 1, 1 and 7;
  - case 3: `pos_sync_deadline_at` is in the row;
  - case 4: admin and accountant at AAL2 allowed; customer, admin at AAL1 and
    accountant at AAL1 refused with `42501`;
  - case 5: `anon` refused, `authenticated` granted.
- **Fail-before:** the suite fails without the migration.
- **Mutation testing:** 8 mutants, all killed. The suite fails on every one. The file's own block refuses three at apply: EXECUTE left to `anon` (revoked from `public` only), `customer_name` added to the projection, and the gate removed. The other five apply and are failed by the suite: the `skipped` filter dropped, the gate narrowed to `is_admin()` (which would lock accountants out), the clamp removed, oldest-first order, and `pos_sync_deadline_at` dropped.

### Applying it (owner, §5, named by version)

1. Apply `20261009120000` by name. Never "the outstanding migrations": the
   Moyasar file `20260824100000` sorts first. It is independent of every other
   outstanding file.
2. Afterwards, read-only: one overload; `anon` false and `authenticated` true;
   the money-path pair unchanged.
3. **Then** the console change that calls it can merge (`docs/OWNER_ACTIONS.md`
   §53).

## 62. Customer push device counts for Push Tools — APPLIED 2026-11-13 (ledger row 107)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

`20261010120000_customer_push_device_counts.sql`. **APPLIED 2026-11-13 09:03:20
UTC**, live version `20261113090320`; the stored statement and body match
hashes computed from the merged file. Written 2026-11-13. Follow-up to checklist gap S03#1
(`docs/OWNER_ACTIONS.md` §52's optional follow-up).

sha256 `938826a1082bcec77913eb737373ed929ce22a3c961029913cdfbff161fdbbfe`, 190 lines / 9 159 bytes. **Re-hash the MERGED copy before
applying**, per §15.

**It adds one function and changes nothing else.** No policy is dropped here.
**MONEY PATH UNTOUCHED, and the file asserts it.** Nothing about who a
broadcast reaches changes (CLAUDE.md §7).

### Why

Push Tools counts devices with two `head` selects on `push_devices`. They work
only because `push_devices_admin_select` (`is_admin()`) lets an administrator
read every row of that table, Expo push tokens included. The console never
downloads a row, but the policy lets any administrator session read every
token. Until Expo's Enhanced Security is on (`docs/OWNER_ACTIONS.md` §52), a
token is a bearer credential.

### What it does

`customer_push_device_counts()` returns `{active_devices, promo_opt_ins}`:
`is_active`, and `is_active and promos_enabled`, the audience `push-dispatch`
selects for a broadcast. No row and no token. The gate is `is_admin()`, the
policy's own predicate. EXECUTE is revoked from `public` **and** `anon`, and
granted to `authenticated`.

**The name is deliberate.** It counts the customer Expo channel, so it is not
`admin_push_…`. That prefix belongs to the staff console's web-push feature,
whose checks (`20260928120000` and `admin_push_closure_notifications_test.sql`
case 13) fail if any `%admin_push%` function references `push_devices`
(CLAUDE.md §7). The first draft used that name, and the local suite chain
caught it. The file repeats that check.

**It is the first of two steps.** The console switches to it in a later pull
request, which also carries a migration dropping `push_devices_admin_select`.
That drop is applied after the console deploys, so Push Tools never shows zero
devices in between.

### What the file checks

- One overload, no arguments, `SECURITY DEFINER`, `search_path=public`;
  cardinality first.
- `anon` cannot execute it; `authenticated` can.
- **The gate as an outcome:** a non-admin call refuses with `42501`.
- The aggregate is run read-only with the identical predicate, and the stored
  body names no token.
- The money-path pair, one overload each first.

### Validation

- **Paired suite** `customer_push_device_counts_test.sql`, 4 cases, over 14 seeded
  devices (7 active with offers on, 4 active with offers off, 3 inactive with
  offers on):
  - case 1: active +11 and opt-ins +7, and both equal a direct count;
  - case 2: exactly two keys, and no token in the response text;
  - case 3: admin at AAL1, accountant and customer refused with `42501`;
  - case 4: `anon` refused, `authenticated` granted.
- **Fail-before:** the suite fails without the migration.
- **Mutation testing:** 6 mutants, all killed. The suite fails on every one. The file's own block refuses three at apply: EXECUTE left to `anon`, the gate removed, and a token list added to the response. The other three apply and are failed by the suite: the opt-in count ignoring `is_active`, the active count ignoring `is_active`, and the gate widened to `is_staff()` (which would let accountants in).

### Applying it (owner, §5, named by version)

1. Apply `20261010120000` by name, never as part of "the outstanding
   migrations". It is independent of `20261009120000`.
2. Afterwards, read-only: one overload; `anon` false and `authenticated` true;
   the money-path pair unchanged.
3. **Then** the console change can merge, and after it deploys, the policy-drop
   migration it carries is applied (`docs/OWNER_ACTIONS.md` §53).

## 63. `push_devices_admin_select` dropped — APPLIED 2026-11-13 (ledger row 108)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*


**APPLIED 2026-11-13 12:54:40 UTC**, live version `20261113125440`, on the
owner's approval naming it by version, after #462's console was confirmed
live. An AAL2 administrator now reads 0 `push_devices` rows, and Push Tools'
counts still match a direct count. Ledger row 108 has the evidence.

`20261011120000_drop_push_devices_admin_select.sql`. **Written 2026-11-13,
validated, awaiting owner approval.** The second step of §62.

sha256 `866f24b1c54613a2d847e0cbbe696a8851fe4747540322886646f35e6b2d85fe`, 121 lines / 6 014 bytes. **Re-hash the MERGED copy before
applying**, per §15.

**It drops one policy and changes nothing else.** After it, an administrator
session reads no `push_devices` row, a customer still reads their own through
`push_devices_select_own`, and `push-dispatch` still reads every row with the
service role, which bypasses RLS. Who a push or broadcast reaches does not
change (CLAUDE.md §7). **MONEY PATH UNTOUCHED, and the file asserts it.**

### Ordering, half enforced

- **Enforced:** the file refuses to apply unless `customer_push_device_counts()`
  exists, because the console reads its counts there.
- **Not enforceable, so the approver holds it:** apply it only after the console
  change that stops counting through this policy has deployed. Applied earlier,
  Push Tools shows zero devices beside the broadcast button until that deploy.
  No SQL can see a deploy.

### What the file checks

- The policy is gone.
- Every SELECT-capable policy left on `push_devices` is keyed to `customer_id`
  and names no staff predicate.
- `push_devices_select_own` is still there, and RLS is still on.
- The money-path pair, one overload each first.

### Validation

- **Paired suite** `drop_push_devices_admin_select_test.sql`, 4 cases:
  - case 1: an administrator at AAL2 reading `push_devices` sees no row
    (without the migration it sees every row, so the suite fails);
  - case 2: each customer reads exactly their own row;
  - case 3: `customer_push_device_counts()` still returns counts equal to a
    direct count;
  - case 4: no staff-keyed SELECT policy remains.
- **Mutation testing:** 5 mutants, all killed, each twice: refused at apply by the file's own block, and failed by the suite with the block stripped. They are the drop omitted, a staff-keyed replacement policy, an open `using (true)` policy, `push_devices_select_own` dropped too, and RLS disabled. Separately, applying the file onto a chain without `20261010120000` is refused by its precondition and leaves the policy in place.

### Applying it (owner, §5, named by version)

1. Only after `20261010120000` is applied **and** the console change that
   carries this file has deployed.
2. Apply `20261011120000` by name. Never "the outstanding migrations".
3. Afterwards, read-only: the policy is absent; Push Tools still shows its two
   counts. Rollback is the one-line `create policy` at the foot of the file.

## 64. A cancelled order is never resent, sent, refunded automatically or paid — APPLIED 2026-11-14 (ledger row 117)

> **Partly superseded 2026-11-19 (note added 2026-11-26): "refunded
> automatically" is no longer true.** §70 (`20261018120000`, ledger row 123)
> enrols a paid card order for an automatic refund when it is cancelled, on the
> owner's decision of 2026-11-19 ("do the auto refund"), and §70 records that it
> changed this section's suite case (CASE 13) on purpose. The claim and
> enrolment guards this section describes stand; its title and its PG-13
> paragraph, which leaves the refund question to the owner, are history.

**Applied 2026-11-14 17:27:37 UTC**, live version `20261114172737`, ledger row 117, on the owner's approval ("Apply
20261012120000", named by version), via MCP `apply_migration`, one call. What
was checked, in order:

- **Before:** the merged copy re-hashed to the sha256 below; each of the six
  replaced functions read live, one overload each, `md5(prosrc)` equal to the
  pre-image in the file's header; money-path pair `12b6816d…` / `22e2d429…`;
  history 161, this file absent. The six new body hashes were computed from the
  merged file BEFORE sending.
- **The text that landed is the file:** all six stored bodies are
  byte-identical to those pre-computed hashes:
  `request_customer_pos_resend` `c4a21ddb…` (3 637),
  `claim_lazywait_sync_batch` `89c595a9…` (657),
  `claim_lazywait_sync_one` `e1d380c5…` (566),
  `set_order_refund_enrollment` `9a4933ea…` (615),
  `place_customer_order` `dc7d0f14…` (5 697),
  `begin_payment_attempt` `17dc1860…` (3 538).
- **After:** one overload of each; `anon` executes none; `authenticated` keeps
  `request_customer_pos_resend` and `place_customer_order` only; money-path pair
  unchanged; no `VERIFY-20261012120000-` order or branch survived the file's
  probe; orders 82 (6 cancelled), payment records 9, refunds 0, as before.
  History **161 → 162**. **Version NOT aligned** (§9-D).

The text below is kept as it was written before the apply.


`20261012120000_cancelled_orders_guard.sql`. **Written 2026-11-14 on branch
`fix/cancelled-orders-guard-20261114`, validated, awaiting owner approval.** No
ledger row yet: rows are added at apply time. Gaps PG-03 and PG-27
(`docs/readiness/20261113-card-payments-gaps.md`) and the
`docs/OWNER_ACTIONS.md` §47.13 warning.

sha256 `77e4e3a7386af77fecf3a7ef206501a76f80c056e4b41b07c77a60c74e40eba7`, 842 lines / 47 152 bytes. **Re-hash the MERGED copy before
applying**, per §15. The file has no `\u` escape, so an inline apply cannot
decode one.

**It replaces six function bodies and nothing else.** No signature, table,
column or row changes, and one grant narrows (below). **MONEY PATH UNTOUCHED, and
the file asserts it** before and after (`12b6816d…` / `22e2d429…`). **No deploy
implied**: `payment-initiate` already answers the new refusal with a 400.

### Why

Measured on the default branch at `52a3976`, where all six functions hash as
they do live (read 2026-11-14, `md5(prosrc)` and `md5(pg_get_functiondef)`
both):

- **PG-03.** Nothing on the way to the kitchen read `orders.status`, and
  cancelling does not touch the sync state. A cancelled order could be resent
  by its customer, claimed by the worker, and after three failed resends
  enrolled for an automatic refund on top of the hand refund staff had made.
- **PG-27.** `place_customer_order`, executable by every signed-in customer,
  passed `online` to `place_order`, which created an unpaid online order. The
  app never sends one.
- **§47.13.** `begin_payment_attempt` refused only paid, non-online and
  under-1.00 orders, so once the gateway is LIVE a direct call could open an
  invoice for one of the three cancelled July online orders.

### What it does

| Function | Change |
| --- | --- |
| `request_customer_pos_resend` | Refuses a cancelled order after the lock and the ownership test: `{outcome:'unavailable', reason:'order_cancelled', message, state}`, logged `resend_rejected_order_cancelled`. The ownership test becomes `is distinct from`, so an order with no customer (after an account deletion) is "not found" to every caller instead of passing for any |
| `claim_lazywait_sync_batch`, `claim_lazywait_sync_one` | One added line each: `status <> 'cancelled'`. The two predicates stay identical apart from the id filter and the ordering |
| `set_order_refund_enrollment` | `new.status <> 'cancelled' and order_refund_due(...)`. `order_refund_due` itself is unchanged; it takes no status and this trigger is its only caller. EXECUTE revoked from PUBLIC, anon and authenticated: a trigger function cannot be called directly, and a trigger fires without the writer holding EXECUTE (measured on PG16) |
| `place_customer_order` | Refuses `online` before any lock or write, normalised as `place_order` normalises it; and refuses an order that `place_order` resolved to online from the default, after the call (the order rolls back; the SM- number it drew does not). P0001, hint `online_orders_use_checkout` |
| `begin_payment_attempt` | Refuses a cancelled order (P0001 `Order is cancelled`) before the reuse lookup, so no attempt is opened or handed back |

**Pre-images, asserted by the file before it changes anything** (`md5(prosrc)`;
each must be this or the file's own version):
`request_customer_pos_resend` `5ffad2102d6f05f79c088bd67edf376f`,
`claim_lazywait_sync_batch` `6109cbe2f43dcbdcb09f0e562710f239`,
`claim_lazywait_sync_one` `f150563fe92cd9b477638b82bb06fb8f`,
`set_order_refund_enrollment` `3494b28d166b5bde64923f6d6fc0be14`,
`place_customer_order` `bf7af92d35cc2c79e7ffb0e0718e2a4b`,
`begin_payment_attempt` `9add3686b376e30ec4795a4695230df5`. Each matched the
2026-11-14 live read on the local chain before a body was derived from it. A
diff of every stored body against its pre-image shows only the changes in the
table.

**What it deliberately does not touch.** `customer_order_state`,
`customer_manual_pos_resend_eligibility` and `order_refund_due` (their clause
sequences are pinned by `orderConfirmationSqlParity.test.ts`);
`confirm_order_payment` (a captured payment is never refused);
`requeue_lazywait_order`, the admin Retry, whose live hash was not part of the
read (**fixed by §67, LIVE since `20261015120000` was applied on 2026-11-18,
ledger row 120**); `begin_session_attempt`; and PG-13, the
owner's decision on refunding a cancelled paid order.

**What it does not close.** An order cancelled **after** the worker has claimed
it is still sent. The claim moves it to `syncing`, and the pre-send gate
`begin_lazywait_create_attempt` does not read `status`; measured on the local
chain with this file applied, a claimed-then-cancelled order got
`ready_to_send`. The window is the seconds between claim and POST. A check
there is left for the admin-Retry follow-up, because that function's live hash
was not part of the 2026-11-14 read (`docs/LAZYWAIT.md`,
`docs/ORDER_CONFIRMATION_FLOW.md` §11). **Fixed by §67,
with the "could not send" push for a cancelled order, and LIVE since
2026-11-18: `20261015120000` applied (ledger row 120) and `push-dispatch`
deployed as version 10.**

### What the file checks

All inside a sub-transaction that a final raise aborts, then the rollback is
proven (no probe order, branch, attempt or refund left). Probe orders carry
explicit order numbers, so no SM- number is drawn.

- **The claims, as outcomes:** `claim_lazywait_sync_one` takes no cancelled
  order and still takes a received, an out-for-delivery and a delivered one;
  `claim_lazywait_sync_batch(1)` takes a `ready` probe, where without the
  filter it would take the cancelled one, which sorts first. So a filter
  narrowed to the early statuses (`received`, `preparing`) is refused too.
- **The refund trigger, as an outcome:** a cancelled paid order and paid
  orders in `received`, `ready` and `delivered`, all driven into the refund-due
  shape; every one but the cancelled one is enrolled, with one refund record.
- **`begin_payment_attempt`, as outcomes:** a cancelled order with no attempt,
  and one with a live attempt, both answer `P0001 Order is cancelled`; a
  received unpaid online order still opens one.
- **`place_customer_order`:** `online`, ` Online ` and `ONLINE` are refused with
  the hint; `cash` and no method reach `place_order`'s own sign-in refusal.
- **`request_customer_pos_resend`** is called only as far as its sign-in gate,
  because the rest needs a signed-in customer, and building one would mean
  writing to `auth.users` in Production. Its new statements are checked in the
  comment-stripped body, in position: after the row lock **and after the
  ownership test**, and before the eligibility check, so a customer who does not
  own the order still gets "not found" and no log row. (Until review on
  2026-11-14 the position was compared against the lock only, so moving the
  refusal ahead of the ownership test applied cleanly; it is now refused.) The
  same holds for `place_customer_order`'s backstop. Both are proven by the
  paired suite. That is said rather than glossed.
- **Grants:** `anon` executes none of the six (nor `order_refund_due`);
  `authenticated` keeps `request_customer_pos_resend` and
  `place_customer_order`; `service_role` keeps the claims and
  `begin_payment_attempt`.
- The money-path pair, one overload each first.

### Validation

- **Paired suite** `cancelled_orders_guard_test.sql`, 15 cases. **Fail-before:**
  on the chain at `52a3976`, cases 1, 3-9, 11, 13 and 14 fail and the honest
  cases 2, 10, 12 and 15 pass. With the file, all 15 pass.
  - guard: a cancelled order's resend is refused with its reason and message
    and nothing moves (1); an ownerless order is not found (3); a cancelled
    order with a refund keeps the refund as its state (4); neither claim takes a
    cancelled order, and each still takes an order in every other status (5,
    6); no path enrols a cancelled order, while an eligible paid order is still
    enrolled in every other status: the third failed
    resend, the deadline sweep, a direct write, a later edit (7); `online` in
    three spellings is refused and draws no SM- number (8); a method-less call
    that resolves to online is refused (9); a cancelled order gets no new or
    reused attempt (11); the gap's own story end to end, an administrator's
    cancellation then three resends (13); grants and the money path (14);
  - honest: an eligible received order is re-queued (2); cash and a cash
    default still place (10); `begin_payment_attempt` still serves an unpaid
    online order and `begin_session_attempt` is unaffected (12); a customer who
    does not own a cancelled order gets "not found" and writes no log row (15).
- **`payment-initiate`, in the vitest fakes.** `paymentFakes.ts` now models the
  new refusal, and `paymentInitiateGuards.test.ts` checks that a cancelled
  order gets a 400 with no attempt and no invoice, while the same order not
  cancelled still gets both. The first case fails with the fake as it was at
  `52a3976`.
- **Full private chain** (copy of `.github/sql-ci`, databases prefixed `gca_`):
  156 migrations applied, 93 suites, 91 passed, 2 quarantined
  (`lazywait_mapping`, `lazywait_sync_scheduler`), 0 new failures. The file
  re-applies cleanly. Existing-data stage: applied onto existing rows, no row
  changed, smoke passed.
- **Mutation testing:** 18 mutants, all killed by the suite with the file's own
  block stripped; 17 also refused at apply by that block. Four were added after
  review on 2026-11-14, because the first version of both the file and the
  suite let them through: the cancelled refusal moved ahead of the ownership
  test, both claims narrowed to `received`/`preparing`, the batch claim alone
  narrowed the same way, and the refund trigger narrowed to `received`. The
  other fourteen are the resend
  refusal removed, refusing `delivered` instead, the ownership test made
  NULL-unsafe again, each claim's filter removed, the batch filter on the wrong
  column (`lazywait_status`), the refund status test removed, `and` turned into
  `or`, the refund trigger's grant left to `anon`, the `online` pre-check
  removed, the pre-check not normalised, the attempt check removed, and the
  attempt check moved after the reuse lookup. The survivor at apply is the
  backstop removed: it needs a signed-in caller, so only suite case 9 sees it.

### Applying it (owner, §5, named by version)

1. Merge first (`docs/OWNER_ACTIONS.md` §54). Applying it **before**
   `docs/OWNER_ACTIONS.md` §47.13 step 1 is recommended: it closes that
   section's warning. Until something closes it, the TEST-mode refusal is what
   keeps the three cancelled July online orders unpayable. The warning's other
   choices are still the owner's.
2. Apply `20261012120000` by name, re-hashing the merged copy first. Never "the
   outstanding migrations". If the pre-image check refuses, nothing changed: a
   function moved since 2026-11-14, so re-derive the file, do not force it.
3. Afterwards, read-only: one overload of each of the six; `anon` false on all
   six; `authenticated` true on `request_customer_pos_resend` and
   `place_customer_order`; the money-path pair unchanged; no
   `VERIFY-20261012120000-` order or branch.

## 65. Refund and payment problems reach staff — APPLIED 2026-11-17 (ledger row 119)

**Applied 2026-11-17 11:49:24 UTC**, live version `20261117114924`, ledger row
119, on the owner's approval ("Apply 20261013120000", named by version), via
MCP `apply_migration`, one call, after `20261014120000` (row 118) was verified.
`payment-refund` was deployed afterwards, as step 5 below requires.

- **Transport, the same caveat as row 102:** the file is 149 646 bytes, and
  comment-only lines OUTSIDE function bodies were stripped for transport
  (131 170 bytes sent). The stored statement is 131 107 bytes, which is the sent
  text with the 20 `\u` escapes at or above U+0020 decoded (63 bytes), as this
  section predicts. So the applied TEXT differs from the repository file, while
  every stored function body matches the merged file's.
- **After:** every post-image in the table below matched on md5(prosrc) and
  length, the snapshot in its stored (decoded) form `3847b5f3…` / 50 621.
  `claim_order_refund(text, uuid[])` and `payments_needing_attention_internal`
  are `service_role` only; `list_payments_needing_attention` is `anon` false,
  `authenticated` true. `integration_sync_logs_moyasar_unconfirmed_idx` is
  present, and the one-argument `claim_order_refund(text)` is gone. 0 open
  incidents, 0 `order_refunds`, 82 orders. Money-path pair unchanged. History
  **163 → 164**. **Version NOT aligned** (§9-D).
- **Then the deploy (step 5), on its own approval:** `payment-refund` version
  4 → **5** at 12:03:44 UTC, ACTIVE, `verify_jwt` false (as
  `supabase/config.toml`), ezbr_sha256 `1aad3d00…` →
  `380ce300…`. The 8
  bundle files (`payment-refund/index.ts` and `_shared/apiKeys.ts`, `cors.ts`,
  `moyasar.ts`, `moyasarHttp.ts`, `moyasarRefund.ts`, `secrets.ts`,
  `supabaseClient.ts`), from the default branch at `8aac448`, were read back
  from Supabase byte-identical. Live `claim_order_refund` then had exactly one
  signature (`p_claim_token text, p_exclude_refund_ids uuid[]`).
- **Automated refunds are still OFF:** the `payment-refund-worker` cron job
  (`*/5 * * * *`) is inactive, and 0 `order_refunds` exist. Turning it on is a
  separate §5 action.

The text below is kept as it was written before the apply.

`20261013120000_payment_refund_visibility.sql`. **Written 2026-11-14 on the
branch `fix/payment-refund-visibility-20261114`, validated on a local chain,
awaiting owner approval.** No ledger row: nothing is applied. It covers gaps
PG-01 (the visibility and fairness parts), PG-02 (the alert and list parts) and
PG-25 in [the card-payment gaps](readiness/20261113-card-payments-gaps.md).

sha256 `cb2c8d704610d5d4e925562568028ea965c014b320bac69f3f3e0202305bdeb3`, 2 832 lines / 149 646 bytes. **Re-hash the MERGED copy before
applying**, per §15.

**What it changes.**

- `claim_order_refund` gains `p_exclude_refund_ids uuid[] default '{}'`. It
  takes the least recently touched pending refund first (`updated_at`, then
  `created_at`, then `id`) and skips the ids it is given. The one-argument
  version is dropped in the same transaction. A refund just released goes to
  the back of the queue. `payment-refund`, changed in the same pull request,
  passes the ids it has already claimed in the run, so it tries a refund at
  most once per run.
- `order_integrity_watchdog` gains four critical rules: R14 `REFUND_FAILED`,
  R15 `DUPLICATE_PAYMENT_RECORDED`, R16 `PAYMENT_VERIFICATION_MISMATCH` and R17
  `PAYMENT_CONFIRMATION_FAILED` (`ORDER_INTEGRITY_WATCHDOG.md` §3). R1-R13 are
  byte-identical.
- `operations_health_snapshot_internal`: the payment card counts a stale
  attempt only when a payment settled on it (`provider_ref` set), which is
  PG-25, and counts the four new rules among its payment incidents. It also
  reports the old count's remainder, `open_unverified_24h` (the same window,
  on attempts with no `provider_ref`), **without** letting it move the state.
  That keeps one real case readable that the new filter would otherwise hide:
  a payment Moyasar captured whose webhook never arrived and whose customer
  never came back, which nothing verified and so nothing stamped. Added
  2026-11-14 after review; `PAYMENTS.md` §12 lists the sweep that would tell
  such a payment from an abandoned checkout as open. The other nine cards are
  byte-identical.
- New: `list_payments_needing_attention(p_limit)`, the console card's feed. It
  checks `is_admin()` (role and AAL2) before it reads anything. `authenticated`
  may call it and `anon` may not. It wraps
  `payments_needing_attention_internal(p_limit)`, which only `service_role` may
  call.
- New: the partial index `integration_sync_logs_moyasar_unconfirmed_idx`, so
  R17 reads only failed Moyasar confirmation rows.

**What it does not change.** It sends, refunds, retries, caps and marks
nothing. The apply writes no row: its probe rolls back, and the rollback is
checked. Who receives alerts does not change (gap PG-10). No attempt cap,
back-off or "stuck after" age is added; those are the owner's numbers (PG-01).
**MONEY PATH UNTOUCHED, and the file asserts it:** `place_order`
`12b6816d256c29b76edf947ae1a7ea77` and `compute_order_snapshot`
`22e2d42935459e7bf93abb2941b56325`.

### Ordering, not enforceable, so the approver holds it

1. Apply this file.
2. Then deploy `payment-refund`. The new worker passes `p_exclude_refund_ids`,
   which only this file defines. Deployed first, its first claim is refused and
   each run processes nothing until the apply. The worker deployed today keeps
   working after the apply, because the parameter has a default; it gets the
   new queue order at once, but not the once-per-run rule.

The console card ships with the merge (CLAUDE.md §13). Until step 1 its RPC does
not exist (PGRST202), and the card hides itself and stops asking until Live
Orders is opened again (it is rendered for the admin role only, so other staff
never send the request). The Operations Health line for
a stale payment does **not** change on merge. It reads "A payment went through
at Moyasar, but its order was not confirmed within 30 minutes." only when the
payment card's snapshot carries `open_unverified_24h`, which only this file's
body emits (`staleCountsSettledOnly` in `healthView.ts`). Until step 1 it keeps
the old wording, which matches the old count.

### Pre-images, and the one that is not proven

- `order_integrity_watchdog`: md5(prosrc) `a05add09270f96881199d4e3da0f94c8`,
  equal to the live value read 2026-11-14.
- `operations_health_snapshot_internal`: live md5(prosrc)
  `2545639fcf3421dbaf35ae023d6ed68d` (49 181 characters, read 2026-11-14) is
  the repository body with its `\u` escapes at or above U+0020 decoded (ledger
  row 115). The guard accepts that and the as-written
  `1e300b3d61759729e523d7c74224ce78`.
- `claim_order_refund(text)`: **NOT proven.** Live md5(prosrc) is
  `13d67fdde079b9eaaa61dd0a0ebaffd3`, 1 279 characters (read 2026-11-14); the
  repository body is `a2c334b2…`, 1 586. Ledger row 51 records the 2026-07-29
  apply as content-equivalent, with the stored text condensed. That was not
  re-proven here, so the guard compares CONTENT: comments, whitespace and
  semicolons removed, lower-cased, against `727e7909eb24142d42083b583be98bc5`.
  Whether the live body passes is not known until it is read. Step 1 of the
  apply below reads it. If it differs, the file refuses and nothing changes.

### Post-image hashes, measured on the local chain

| Function | md5(prosrc) | Length | md5(pg_get_functiondef) |
| --- | --- | --- | --- |
| `claim_order_refund(text, uuid[])` | `999471eed604d690da4e61675b89a02e` | 2 151 | `eae9b2f4af51614481a4fee743750f55` |
| `order_integrity_watchdog()` | `fb4fc4e2bdcee6ec46ced01029269cb0` | 34 998 | `7361cfde246c3d63119bed84e52f64a1` |
| `operations_health_snapshot_internal()`, as written | `2ad226c3754ba03ff9f6f4986a99db65` | 50 721 | `205f312bfb83759e90c1fb752ee19403` |
| `operations_health_snapshot_internal()`, as the transport stores it | `3847b5f3e18713bb0b322cacf9ce46ab` | 50 621 | not measured |
| `list_payments_needing_attention(integer)` | `9f4ceb05a05dba19169454d7c5dfff91` | 222 | `4f2944226c9680e331bec2123e1de297` |
| `payments_needing_attention_internal(integer)` | `6dd733ccc74ef5f7f8888aa817fe7a95` | 4 744 | `f11f50a6402c6786f72e7a4624df9a20` |

The snapshot carries 25 `\u` escapes. Expect the 20 at or above U+0020 to
arrive decoded and the five control characters (U+0009 to U+000D) as written,
as on row 115. The decoded hash above was reproduced from the stored body with
exactly that decoding. The same decoding, run on the base chain's stored body,
gives the live value `2545639f…` above, which is what makes it trustworthy.
The snapshot's hashes changed on 2026-11-14 when `open_unverified_24h` was
added; the earlier pair, `ccf08e21…` / `c13838a6…`, is retired and the file no
longer accepts it. The other four bodies carry no escape.

### What the file checks

- **Before anything:** each replaced body is one of its known pre-images (or
  this file's own post-image, so a re-apply is accepted), and the two new names
  are free.
- **Structure:** one overload of each function; the claim's new parameter has a
  default; the grants; and, in each body with its `--` comments stripped, the
  queue order, the exclusion, the NULL removal, the four rules at critical, the
  payment card's rule list, the PG-25 predicate and the feed's gate before any
  read. As `authenticated` with no admin claim, the feed raises 42501.
- **The money-path pair**, one overload each first.
- **Outcomes**, on fixtures written inside a sub-transaction that a sentinel
  aborts, with the rollback then checked:
  - the least recently touched refund is claimed first, a refund just released
    goes behind one that waited, an excluded id is never claimed, and a NULL in
    the list hides nothing;
  - each rule fires on its event and stays silent on its nearest healthy row,
    including a failed refund that a newer one replaced;
  - no raw payment id reaches `order_integrity_incidents`;
  - the payment card counts exactly the open critical incidents of its nine
    rule codes, and `operations_alerts_derive` raises the critical
    `order_integrity:incidents` condition;
  - PG-25: of two attempts open for 40 minutes, both past their invoice expiry,
    only the settled one is counted, and the other is reported in
    `open_unverified_24h`; the source never compares that count, so it cannot
    move a state;
  - the feed returns the right rows, with exactly its columns.

What survives the abort: the `order_change_events` and `order_integrity_runs`
id sequences each advance. Every probe order has an explicit number, so no
`SM-` number is used up. The probe takes the watchdog's advisory lock and
waits for it, so a scan already running is waited for, not overlapped.

### Validation

- **Local chain**, a private copy of `.github/sql-ci/run.sh` on Postgres 16:
  156 migrations applied; this file re-applies cleanly on the replay; 93 suites,
  91 passed, 2 quarantined (`lazywait_mapping`, `lazywait_sync_scheduler`),
  **0 new failures**; the existing-data stage held.
- **Paired suite** `payment_refund_visibility_test.sql`, 9 cases. Every case
  fails on `52a3976` and passes on this branch, each run on its own:
  - case 1: a refund just released goes behind one that waited (before: it is
    claimed again);
  - case 2: one stuck refund is claimed once per run, and a NULL in the list
    hides nothing;
  - case 3: an honest refund is claimed, refunded and leaves nothing listed;
  - case 4: R14 fires on a failed refund and ends after a successful retry;
    the feed lists failed and retried refunds (before: no incident);
  - case 5: R15, R16 and R17 fire, stay silent beside their healthy rows, are
    counted by the payment card, and end when settled (before: no incident);
  - case 6: the real evaluator opens the critical `order_integrity:incidents`
    and `payment:health` alerts;
  - case 7: an abandoned checkout no longer reads degraded but is reported in
    `open_unverified_24h`, inside the same window; a settled payment whose
    confirmation stalled still reads degraded (before: degraded, 1);
  - case 8: only an admin at AAL2 reads the feed; its limit clamps items and
    never totals;
  - case 9: grants and the money-path pair.
- **Two existing suites changed on purpose:** `order_integrity_watchdog_test.sql`
  (17 rules evaluated, was 13) and `order_confirmation_state_machine_test.sql`
  (the claim's new signature).
- **Mutation testing:** 13 SQL mutants, all killed, each twice: refused at apply
  by the file's own verification, and failed by the paired suite with the
  verification stripped. They are: the old created_at order, the exclusion
  ignored, a NULL kept in the list, R14 reporting a refund a newer one
  replaced, the feed without its gate, R15 at warning, R17 reporting a payment
  a later verify confirmed, the payment card not counting R15, the PG-25 filter
  removed, the other PG-25 option (ignore attempts past their invoice
  expiry), and three on `open_unverified_24h` (counting stamped attempts
  instead, moving the state to degraded, and dropping it from the card). The
  unmutated file passes both. Re-run in full on 2026-11-14 after the review
  changes, against the new hashes.

### Applying it (owner, §5, named by version)

1. Read-only first. Each must match, or stop and read the live body:
   ```sql
   select md5(lower(regexp_replace(regexp_replace(prosrc, '--[^\n]*', '', 'g'),
                                   '[[:space:];]+', '', 'g')))
     from pg_proc where oid = 'public.claim_order_refund(text)'::regprocedure;
   -- 727e7909eb24142d42083b583be98bc5
   select md5(prosrc) from pg_proc where oid = 'public.order_integrity_watchdog()'::regprocedure;
   -- a05add09270f96881199d4e3da0f94c8
   select md5(prosrc) from pg_proc
    where oid = 'public.operations_health_snapshot_internal()'::regprocedure;
   -- 2545639fcf3421dbaf35ae023d6ed68d
   ```
2. Apply `20261013120000` by name. Never "the outstanding migrations".
3. Afterwards, read-only: the post-image hashes above (the snapshot's in its
   stored form); the money-path pair unchanged;
   `to_regprocedure('public.claim_order_refund(text)')` is null.
4. Expect no R14-R16 incident on live data: `order_refunds` was empty and no
   Moyasar payment record existed when read on 2026-11-14. R17 reads
   `integration_sync_logs`, which was not read. An R17 incident names a
   Moyasar payment whose order was not confirmed; check it in Moyasar's
   dashboard. The console card marks one made with the test keys "Test
   payment".
5. Then, as its own §5 approval, deploy `payment-refund`. Its cron job was
   inactive when read on 2026-11-14, so the deploy alone sends nothing.
   **Between steps 2 and 5 the old job still claims one stuck refund 5 times a
   run**, measured on the local chain by calling the claim with the token
   alone after the apply. The apply alone stops a stuck refund starving the
   others; the once-per-run limit and the call saving arrive with this deploy.

Rollback is the notes at the foot of the file.

## 66. Payment records in "Get a copy of my data" — APPLIED 2026-11-17 (ledger row 118)

**Applied 2026-11-17 11:49:22 UTC**, live version `20261117114922`, ledger row
118, on the owner's approval ("Apply 20261014120000", named by version), via
MCP `apply_migration`, one call.

- **The text that landed is the file:** the stored statement hashes to the
  merged file's own md5, `e02c4d2a2bf463afcd4ee48233a9b69d` (49 240 bytes). The
  file has no `\u` escape.
- **After:** one `export_my_data` overload, 0 arguments; md5(prosrc)
  `26eba36676bac42a4c8d7cda09bc6424`, 15 861 characters, as step 4 below
  expects; `anon` cannot execute it and `authenticated` can. The file's
  `auth.users` probe left nothing behind: 16 `auth.users` and 9
  `payment_records`, as before. Money-path pair unchanged. History
  **162 → 163**. **Version NOT aligned** (§9-D).

The text below is kept as it was written before the apply.

`20261014120000_export_my_data_payments.sql`. **Written 2026-11-14 on branch
`fix/export-my-data-payments-20261114`, validated, awaiting owner approval.**
Gap PG-26 in `docs/readiness/20261113-card-payments-gaps.md`. Revised the same
day after review (below, "What review changed").

sha256 `3eb020d2837a48ec4655de5d86d1947345aa024329e1a94b671bd3ab52bb8a8d`,
920 lines / 49 240 bytes. **Re-hash the MERGED copy before applying**, per §15.

**It redefines `export_my_data()` and nothing else.** No data, no deploy: the
app calls the function by name with no arguments, so the existing call binds to
the new body. **MONEY PATH UNTOUCHED, and the file asserts it** (`12b6816d…` /
`22e2d429…`).

### Why

The copy tells the customer it holds "Everything Spicy Meal holds about you
that is personal to you", and it reads no payment table: not `payment_records`,
`checkout_sessions` or `order_refunds`. Measured 2026-11-14 on the local chain
at `52a3976`, whose `export_my_data` reproduces the live hashes from the live
facts read that morning (md5(prosrc) `0edc9f73…`, 4 973 characters;
md5(pg_get_functiondef) `d44bad48…`). Once card payment is on, every customer's
copy would miss their card payments, the card details we keep, each declined
try and each refund. Live that day the gap touches only team accounts: 9 Tap
history rows and 7 checkouts; 0 Moyasar records and 0 refunds.

### What it does

The copy gains three lists, and every key it had keeps its value:

- `checkouts`: each online checkout, finished or not. Each gives its id, times,
  status, order type, payment method and, if it became one of the customer's
  orders, that order's number. **A checkout that did not become an order also
  gives** its totals, its note, the coupon code as priced, the address as it
  was and its lines, read out of the priced snapshot: for an abandoned checkout
  that is the only record of what was in it. For one that became an order those
  were copied into the order, which `orders` already lists.
- `payments`: each payment record, with Moyasar's payment and invoice ids, the
  card that paid, the outcome in words (`note`, which is how a duplicate charge
  reads), and `tries`: for each try the stored response holds, the method, card
  network, last four, issuing bank and country, the bank's answer and the
  authorisation and reference numbers;
- `refunds`: each refund of one of the customer's orders, with the payment the
  money went back to, and its reason **in words, in English and Arabic**
  (`reason`, `reason_ar`). The stored reason is our code for how the
  point-of-sale retries ended.

**Derived, not retyped.** The new body is the live one with one insertion of
216 lines after `notification_devices`; a `diff` of the two function statements
shows nothing removed (`130a131,346`). Top-level keys go from 7 to 10. The new
body is md5(prosrc) `26eba36676bac42a4c8d7cda09bc6424`, 15 861 characters, and
md5(pg_get_functiondef) `35981a7c975874d4ca87ad37fd5277d3` on the chain; the
first was pre-computed from the file and matched.

**A payment record is returned only when every link it has points at the
caller.** A record links to an order, a checkout, or both, and has no customer
column. One that touches another customer through either link is never
returned. **An order whose customer deleted their account** keeps its row with
`customer_id` NULL (`orders_customer_id_fkey` is `ON DELETE SET NULL`), and an
order-first payment record or a refund stays on it. Every test is an equality
with the caller, which NULL never meets, so such a record reaches nobody.

**Records are found from the caller's own orders and checkouts, through their
indexes.** Measured on a local copy with 200 000 orders, checkouts and payment
records (10 per customer): the payments lookup runs as index scans on
`orders_customer_created_idx`, `checkout_sessions_customer_idx`,
`payment_records_order_idx`, `payment_records_session_idx` and the primary
keys, 0.7 ms. A whole export took 3 to 8 ms, against 314 to 339 ms for this
file's first version, which scanned every payment record. Refunds join through
`orders`; `order_refunds` has no plain index on `order_id` (only the partial
unique one), which is fine while it holds few rows.

**Left out, each with its reason in the file's header:** the payment-page link
(a capability, not data about the customer); our per-attempt lookup key and our
id-derived reference; our failure codes and the refund worker's error text
(which can name our own configuration); the refund reason's code (its words
are in); the raw provider response, with Moyasar's fee and its amounts in
halalas; the checkout's raw coupon text as typed (the priced code is in); the
address row's id and the customer's own id inside a checkout's address; the
snapshot's other internal ids; and every idempotency key, claim token and retry
count. **One older key is left as it was:** an order's `delivered_to` still
carries its address row id and the customer's own id. It existed before this
file and is kept byte-identical; both ids are the customer's own.

### Share size, measured

The app shares the copy as text and refuses one over 256 KB
(`SHARE_TEXT_LIMIT_BYTES`), because Android can drop large share text. Each
card order now carries a payment record of about 800 bytes. Method, 2026-11-14:
on a local copy of the chain, 80 two-line pickup card orders for one customer,
built through `begin_checkout_session` (as the customer),
`begin_session_attempt` and `finalize_checkout_session` (with a stored response
shaped by `sanitizeMoyasarPayment`); the old body, this file's first version and
this file exported side by side; bytes counted with Node's `JSON.stringify`.

| Copy | Bytes per card order | Card orders that fit |
| --- | --- | --- |
| Before this file, shared indented (no payment data) | about 1 316 | about 199 |
| This file's first version, shared indented | about 3 634 | about 72 |
| This file's first version, shared compact | about 2 466 | about 106 |
| **This file, shared compact (this change)** | **about 1 980** | **about 132** |
| This file, shared indented (phones on the installed build, until the §47.17 EAS build) | about 2 817 | about 93 |
| A cash order, shared compact (this change) | about 868 | about 301 |

So **a card customer with more than about 132 orders is told to contact us,
where before it was about 199**; a cash customer's ceiling rises from about 199
to about 301. The app shares compact JSON from this change on
(`exportShareText`, `apps/mobile/src/features/profile/dataExport.ts`); that
ships at `/app` on merge and on phones with the next EAS build. Until that
build reaches them, phones still share indented JSON, so once this file is
applied a card customer on the installed build is told to contact us at about
93 orders; apply after the build if that ceiling matters. The real fix,
a file attachment, still needs a native build. Real orders vary (add-ons,
delivery addresses, several tries), so read these as estimates.

### What the file checks

- One overload, cardinality first; no arguments; `SECURITY DEFINER`; `STABLE`;
  `search_path=public`.
- The grants as outcomes: no default ACL, no PUBLIC, `anon` no; `authenticated`
  and `service_role` yes.
- `anon` refused with `42501 permission denied for function export_my_data`, and
  a signed-in caller with no subject refused by the function's own guard, both
  read back as SQLSTATE and text.
- The money-path pair, one overload each first.
- **A fixture probe that is rolled back.** Two throwaway customers (two
  `auth.users` rows, their profiles by trigger, a checkout and a payment record
  each) inside a sub-transaction it aborts. Each gets exactly their own rows,
  nothing of the other's, the exact key set at every level, the issuer read out
  of the stored response, the priced coupon code rather than the typed text, an
  address without its ids, and none of the planted values of a left-out column.
  It creates no order, because an order advances the order-number sequence,
  which no rollback returns. Afterwards it proves the rows are gone and the role
  and caller identity are what they were.
- **It never runs `reset role`.** Every role change sits inside a sub-transaction
  that ends by raising, so the abort restores it.

### Validation

- **Paired suite** `supabase/tests/export_my_data_test.sql`, cases 8 to 16 added
  to the seven it had, over two customers with three tables of rows each, a
  third with none, and a fourth whose account is really deleted:
  - 8: Alice gets exactly her 3 payment records, 3 checkouts and 1 refund,
    counted from the rows by the same rule and matched by id; Bob the same from
    his side; nothing of the other's by content;
  - 9: a record linked to Alice's checkout and Bob's order reaches neither;
  - 10: the exact key set of every object, and none of 24 planted values of the
    columns left out;
  - 11: the card that paid, a paid try, two declined tries on an expired invoice,
    and a Tap charge, field by field;
  - 12: an abandoned checkout's lines, which add up to its subtotal;
  - 13: no payments gives three empty lists, and every older key keeps its
    shape. Cases 3a and 3b, the anonymous refusals, run against the new body;
  - 14: Dave places a card order, gets a refund, and deletes his account
    (`auth.users` row deleted, so his profile and checkouts go and his order
    keeps `customer_id` NULL); his payment record and refund reach none of
    Alice, Bob or Carol;
  - 15: a checkout that became her order gives its references only; one linked
    to Bob's order gives no order number; the coupon is the priced code, never
    the typed text; the address has no ids;
  - 16: a refund's reason in words, in both languages, and the code nowhere.
- **Fail-before:** the extended suite against the chain built from `52a3976`
  stops at `FAIL 8: <NULL> payment records exported, 3 are hers`; against this
  file's first version it stops at `FAIL 16` (the reason was our code).
- **Full private chain:** the final run's figures were not copied into this
  section when it was written and are not recorded in the repository (*noted
  2026-11-26; the section says only "see the pull request for the final run"*).
  The file re-applies cleanly.
- **Mutation testing, 14 mutants, all killed by the suite; 5 also refused by
  the file's own block** (the raw payload exported, the typed coupon exported,
  the address ids kept, EXECUTE granted to `anon`, the null-subject guard
  removed). **Nine apply cleanly and only the suite catches them,** because each
  needs an order, a refund or a Tap record and the probe creates none: payments
  or refunds of a deleted customer's order leaking, the checkout's order number
  without its owner check, the invoice id falling back to the page link, the
  Tap card brand read instead of its scheme, the refund reason exported as our
  code or without Arabic, completed checkouts left untrimmed, and "any link"
  instead of "every link".

### What review changed (2026-11-14)

The first version (sha256 `b19521e5…`, 815 lines) was reviewed before merge.
Measured findings, each fixed here: the share limit was reached at about 72
card orders instead of about 199; no test pinned a deleted customer's records;
the header said the raw coupon text and the address ids were left out while the
export carried both; a refund's reason exported our point-of-sale retry code,
which the copy's own `about` text says is not included; and the payments lookup
scanned every payment record (about 316 ms on 200 000 records).

### Applying it (owner, §5, named by version)

1. Merge first. Re-hash the merged copy against the sha256 above.
2. **Read-only, as the applying role:**
   `select has_table_privilege('auth.users', 'insert');` must be true. This is
   the first file whose check writes `auth.users`, so it has never been
   measured. If it is false, do not apply. The file would refuse anyway, and
   nothing would land.
3. Apply `20261014120000` by name. Never "the outstanding migrations".
4. Afterwards, read-only: one overload with no arguments; `anon` false and
   `authenticated` true; the money-path pair unchanged; md5(prosrc) of
   `export_my_data` is `26eba366…`; `auth.users` and `payment_records` hold the
   same number of rows as before step 3. Steps: `docs/OWNER_ACTIONS.md` §56.
5. Rollback is a new file that re-applies the function statement and the two
   grant statements of `20260912120000`.

## 67. A cancelled order is not started at the POS or re-queued by Retry — APPLIED 2026-11-18 (ledger row 120)

**Applied 2026-11-18 04:51:45 UTC**, live version `20261118045145`, ledger row
120, on the owner's approval ("Apply 20261015120000 and deploy push-dispatch",
naming the file by version), via MCP `apply_migration`, one call. Merged in
#478 as `0dd6a20`.

- **A first attempt, on 2026-11-17, landed nothing.** It was interrupted by a
  container restart. A read-only check afterwards found history still at 164
  and both pre-images in place (`c67adf40…` / 1 235 and `45d8e8a0…` / 1 869,
  step 2 below), so the file was sent again, and the second call landed.
- **The text that landed is the file:** the merged copy, sha256
  `133245864b0a…`, 521 lines / 29 041 bytes, sent verbatim. It has no `\u`
  escape, and there was no transport deviation.
- **After:** `begin_lazywait_create_attempt` `365fcc1b8d82a95eac196076740bd957`
  / 1 854 and `requeue_lazywait_order` `5b83a99cb110ec14bb99deb2c839e0fc` /
  2 062, md5(prosrc) / length, each equal to the post-image pre-computed from
  the merged file before sending; one overload each. 0 orders were in a
  `syncing`, `pending` or `retrying` sync state at the time, 82 orders in all.
  Money-path pair unchanged (`12b6816d…` / `22e2d429…`). History
  **164 → 165**. **Version NOT aligned** (§9-D).
- **Step 4's remaining checks, read afterwards:** `anon` executes neither
  function; `authenticated` executes only `requeue_lazywait_order`;
  `service_role` executes `begin_lazywait_create_attempt`. No branch
  (`name_en`) or order (`order_number`) starting `VERIFY-20261015120000-`
  survives, so the file's fixtures rolled back.
- **The deploy (step 5), after the apply was verified, under the same approval:** `push-dispatch`
  version 9 → **10** on 2026-11-18, ACTIVE, `verify_jwt` false (as
  `supabase/config.toml`), ezbr_sha256 `ba959385…`. The 8 bundle files, from
  the default branch at `0dd6a20`, were read back from Supabase byte-identical;
  only `push-dispatch/index.ts` differs from v9. A `pos_sync` event for a
  cancelled order is now closed `superseded` and sends none of the four
  POS-outcome pushes. No smoke request was sent.
- Reconciled by name against the default branch at `0dd6a20`: 159 files = 157
  applied + 2 superseded (rows 8-9) + **0 unapplied**.

The text below is kept as it was written before the apply.

`20261015120000_cancelled_order_followups.sql`. **Written 2026-11-17 on branch
`fix/cancelled-order-followups-20261117`, validated on a local chain, awaiting
owner approval.** No ledger row: nothing is applied. It closes the two
database follow-ups §64 listed and left. The third, the "could not send" push,
is a `push-dispatch` change in the same pull request (below).

sha256 `133245864b0a80edeedc3e7d272cb2ccaf42ebcab838367ee2585d268000185b`, 521 lines / 29 041 bytes. **Re-hash the MERGED copy before
applying**, per §15. The file has no `\u` escape. Its only non-ASCII
characters are in comments outside the two function bodies.

**It replaces two function bodies and nothing else.** No signature, table,
column, grant or row changes. **MONEY PATH UNTOUCHED, and the file asserts it**
before and after (`12b6816d…` / `22e2d429…`). **No deploy is implied.**

### What was wrong

- **An order cancelled after the worker claimed it was still sent.** The claim
  moves the order to `syncing`. The worker then loads its items, builds the
  ticket and, on the cron path, searches the CRM, which takes seconds. The last
  check before the POST, `begin_lazywait_create_attempt`, read the ref, the sync
  state, the attempt marker and the deadline, never `status`. An order claimed
  while `received` and then cancelled got `ready_to_send`, and the ticket printed.
- **The admin Retry re-queued a cancelled order.** `requeue_lazywait_order`
  asks `lazywait_requeue_eligibility`, which takes no status. Since §64 the
  claims skip it, so it sat `pending` until the deadline sweep dead-lettered it
  and queued `pos_failed`.
- **That push**, "We could not send your order to the restaurant", went to a
  customer whose order had been cancelled, because `push-dispatch` checks the
  event against the sync state (`pos_sync_status_matches`), never `status`.

### What changes

| Function | Change |
| --- | --- |
| `begin_lazywait_create_attempt` | A cancelled order is answered `order_cancelled` and parked in the same locked statement: `blocked`, `sync_blocked_reason = 'order_cancelled'`, `sync_last_error = 'order_cancelled_before_send'`, `sync_next_attempt_at` null, one `skipped` sync-log row, no notification |
| `requeue_lazywait_order` | Refuses a cancelled order with P0001 `order_cancelled: This order was cancelled. A cancelled order is never sent to the branch.`, after the admin gate and the lock, before the eligibility predicate |

**Where the gate's refusal sits is the design.** It sits exactly where an
attempt would start: after the ref check, the `syncing` check and the
attempt-marker check, and before the two deadline checks. Each neighbour was
measured:

- a cancelled order with a POS ref still answers `already_synced` or
  `ref_present_unverified`, which is the truth about the POS;
- a cancelled order the worker does not hold (not `syncing`) is `invalid_state`
  and untouched;
- a cancelled order whose send phase another attempt owns (marker set, another
  token) is `invalid_state` and untouched. Parking it would take the row from
  under a request that may be in flight, and hide it from the verification feed;
- a cancelled order past its deadline is `order_cancelled`, not
  `deadline_expired`, so no `pos_failed` is queued for it.

**The worker is unchanged.** `lazywait-sync` acts on five gate answers and
treats any other as "not ready": it logs one JSON line naming the order and the
answer, counts the order `skipped`, sends nothing and writes nothing. The gate
has already parked the row, so nothing is left `syncing`, and the stale reaper
never touches `blocked`. `_shared/lazywaitCancelledGate.test.ts` drives the
real handler to prove it, with a control case that does POST.

**`push-dispatch`, the third half.** Its `pos_sync` action now skips an order
whose `status` is `cancelled`, for all four POS-outcome statuses (`pos_failed`,
`pos_retrying`, `pos_confirmation_required`, `pos_confirmed`), after the claim,
and closes the event as `superseded` under its own claim token. The row must
end terminal: `lazywait-sync` drains `pending` rows oldest first, 20 a run, so
a row left `pending` would be re-sent every minute and, with enough of them,
hold back newer messages. The order read gains `status`, a column `orders` has
always had, so **the function deploys independently of this file, in either
order**. Nothing else about dispatch, targeting or copy changed. **Only the
deploy covers an order cancelled while it waits in the queue:** the claims skip
it (§64), so the gate never sees it, and the deadline sweep still dead-letters
it and queues `pos_failed`. This file leaves that sweep alone on purpose: the
order's sync state is harmless there (the watchdog rules exclude cancelled
orders), and the message is the only thing wrong with it.
`_shared/pushPosSyncCancelled.test.ts` drives the real handler.

**What it does not change.** `lazywait_requeue_eligibility` and its client
mirror (`src/lib/lazywaitRequeue.ts`), the claims, the reaper,
`record_lazywait_sync`, `pos_sync_status_matches` and every notification RPC.
It writes no existing row: an order already parked, dead-lettered or failed is
left as it is. A cancelled order whose attempt began under the SAME token still
answers `ready_to_send`; the worker calls the gate once and never retries it, so
a cancellation cannot reach that branch between claim and POST. The console's
Retry button is still offered for a parked cancelled order, because the monitor
feed does not carry `status`. The server refuses it and the panel shows the
sentence above (`LazywaitPanel.test.tsx`).

### Pre-images and post-images

Pre-images, `md5(prosrc)`, asserted by the file before it changes anything
(each must be one of these or the file's own version):

| Function | Pre-image | Source |
| --- | --- | --- |
| `begin_lazywait_create_attempt` | `c67adf40dece53accd70637f07fd5ae3` (1 235) | live, read 2026-11-17 |
| `begin_lazywait_create_attempt` | `b8b8e3b9583c42021750182dd54a6bf9` (2 387) | `20260721120000` as the chain replays it |
| `requeue_lazywait_order` | `45d8e8a0d08a1d4f75d4dba84c744452` (1 869) | live and `20260827120000`, identical |

**`begin_lazywait_create_attempt` has two because the live body is the
repository body with its whole-line comments removed.** Dropping every line
whose first non-blank characters are `--` from `20260721120000`'s body gives
1 235 chars and `c67adf40…` exactly, which is how the derivation basis was
proven rather than assumed (the same shape as `admin_set_order_status`, ledger
row 92). The new bodies carry **no** comment line inside their dollar quotes,
so an apply that trims comments for transport stores the same text, and each
post-image below is one value either way.

Post-images, computed from the file text between the dollar quotes and
measured on the local chain:

| Function | md5(prosrc) | Length | md5(pg_get_functiondef), local |
| --- | --- | --- | --- |
| `begin_lazywait_create_attempt` | `365fcc1b8d82a95eac196076740bd957` | 1 854 | `5e3151f105c01d173054e19691122101` |
| `requeue_lazywait_order` | `5b83a99cb110ec14bb99deb2c839e0fc` | 2 062 | `6dcc1d10c1c40a31f84b867875694f4f` |

### What the file checks

- **Before anything:** one overload of each money-path function, and the pair
  `12b6816d…` / `22e2d429…`; one overload of each replaced function, and its
  pre-image or this file's marker.
- **Outcomes**, on probe orders written inside a sub-transaction that a final
  raise aborts, then the rollback is proven (no probe order, branch, sync-log
  or notification row left). Probe orders carry explicit order numbers, so no
  `SM-` number is drawn. A cancelled pickup order inside its deadline is
  answered `order_cancelled` and parked, with one skipped log row and no
  notification; a cancelled DELIVERY order past its deadline is
  `order_cancelled`, and a received one past it `deadline_expired`; a cancelled
  order another attempt holds is `invalid_state` and untouched; one with a POS
  ref is `already_synced`; and an order in each of `received`, `preparing`,
  `ready`, `out_for_delivery` and `delivered` is `ready_to_send` with the
  marker stamped.
- **What it cannot drive:** `requeue_lazywait_order` past its admin gate,
  because `is_admin()` needs an administrator's AAL2 session and building one
  would mean writing to `auth.users` in Production. It is called as far as the
  gate (42501), and its new statement is checked in the comment-stripped body:
  present, after the gate and the lock, before the eligibility predicate and
  the update. Its outcomes are proven by the paired suite.
- **Grants** and the money-path pair again, after.

### Validation

- **Local chain**, a private copy of `.github/sql-ci/run.sh` on Postgres 16:
  159 migrations applied; this file re-applies cleanly on the replay (the
  five files the replay reports were reported before this change too); 96
  suites, 94 passed, 2 quarantined (`lazywait_mapping`,
  `lazywait_sync_scheduler`), **0 new failures**; the existing-data stage
  held, with no existing row changed.
- **Paired suite** `cancelled_order_followups_test.sql`, 10 cases. The guard
  cases 1, 3, 5, 6 and 9 fail on `708e5fd` and pass on this branch; the honest
  cases 2, 4, 7, 8 and 10 pass on both. Case 9 is the story end to end: the
  worker claims an order, an administrator cancels it, the gate parks it, and
  the reaper and the Retry leave it alone.
- **Vitest:** `pushPosSyncCancelled.test.ts` (28 tests) fails 5 on
  `push-dispatch` v9 and passes on this branch; its 20 honest cases send every
  POS status for every other order status. `lazywaitCancelledGate.test.ts`
  (2) and the new `LazywaitPanel.test.tsx` case pass before and after, by
  design: they pin that the worker and the console need no change.
- **Mutation testing:** 14 SQL mutants, every one refused at apply by the
  file's own block (in one transaction, as Production applies it): the gate
  refusal removed, moved ahead of the ref check, moved ahead of the marker
  check, moved after the deadline checks, narrowed to pickup, widened to
  delivered, refusing without parking, parking and queuing `pos_failed`; the
  Retry refusal removed, moved ahead of the admin gate, moved after the
  eligibility check, narrowed to `failed`, widened to delivered; and the
  rollback raise dropped. Every function mutant is also failed by the paired
  suite. 11 TypeScript mutants, all killed: the skip removed, `status` not
  selected, the skip before the claim (row left pending), the event closed as
  pending, the skip narrowed to `pos_failed`, widened to delivered, the
  claim-token fence dropped; the worker writing a dead letter or sending on
  `order_cancelled`; the panel showing a generic error or a success. Every
  mutated file was restored and sha256-compared. The guards were exercised
  too: the live comment-stripped pre-image applies, a one-character drift is
  refused (and applies once that guard is removed), and a moved `place_order`
  is refused before and again after.

### Applying it (owner, §5, named by version)

1. Merge first. Re-hash the merged copy against the sha256 above.
2. Read-only, before:
   ```sql
   select md5(prosrc), length(prosrc) from pg_proc
    where oid = 'public.begin_lazywait_create_attempt(uuid, text)'::regprocedure;
   -- c67adf40dece53accd70637f07fd5ae3  1235
   select md5(prosrc), length(prosrc) from pg_proc
    where oid = 'public.requeue_lazywait_order(uuid)'::regprocedure;
   -- 45d8e8a0d08a1d4f75d4dba84c744452  1869
   ```
3. Apply `20261015120000` by name. Never "the outstanding migrations".
4. Afterwards, read-only: the post-image `md5(prosrc)` values above; one
   overload of each; `anon` executes neither, `authenticated` executes only
   `requeue_lazywait_order`; the money-path pair unchanged; no order or branch
   whose name starts `VERIFY-20261015120000-`.
5. Separately, on its own approval, deploy `push-dispatch` (§57). Either order
   is safe.

Rollback is a new file that re-applies the `begin_lazywait_create_attempt`
statement of `20260721120000` and the `requeue_lazywait_order` statement of
`20260827120000`, with their grants. Steps: `docs/OWNER_ACTIONS.md` §57.

## 68. Refund retries back off, stop after 10, and a stuck refund raises an alert — APPLIED 2026-11-18 (ledger row 121)

**Applied 2026-11-18 05:55:54 UTC**, live version `20261118055554`, ledger row
121, on the owner's approval ("Apply 20261016120000", named by version), via
MCP `apply_migration`, one call, which returned `{"success":true}`. Merged in
#481 as `902cd1a`.

- **Transport, the same kind as row 119:** the merged file is 140 815 bytes
  (sha256 `96a17fd96dd7…`), and comment-only lines OUTSIDE dollar-quoted
  bodies were stripped for transport size (125 880 bytes sent). All 8
  dollar-quoted bodies were proven byte-identical to the merged file's before
  sending. So the applied TEXT differs from the repository file, while every
  stored body matches the merged file's.
- **Before, read live just before sending:** all four step 1 values matched
  (claim content `e20c906d…`, finalize content `0d64407a…`, watchdog
  `fb4fc4e2…`, snapshot `3847b5f3…`); `refund_retry_delay` and
  `order_refunds.next_attempt_at` absent; money-path pair `12b6816d…` /
  `22e2d429…`; 0 `order_refunds`, 0 incidents, `payment-refund-worker`
  inactive.
- **After:** every post-image in the table below matched on md5(prosrc) and
  length, the snapshot in its transport form (`0f8f08f9…` / 50 778); one
  overload each. `order_refunds.next_attempt_at` is
  `timestamp with time zone`. `refund_retry_delay` (1) `00:05:00`, (7)
  `05:20:00`, (8) `06:00:00`, (12) `06:00:00`. `anon` and `authenticated`
  execute none of the three refund functions. Money-path pair unchanged.
  History **165 → 166**. **Version NOT aligned** (§9-D).
- **The file's rolled-back probe left nothing:** `order_refunds` 0,
  `order_integrity_incidents` 0, 82 orders, 40 branches, and
  `order_number_seq` last_value 92, equal to the newest order
  `SM-2026-000092`, so no order number was burned.
- **No deploy is implied, and automated refunds are still OFF:** the
  `payment-refund-worker` cron job is inactive. Turning it on is a separate §5
  action (`OWNER_ACTIONS.md` §47.16).
- Reconciled by name against the default branch at `902cd1a`: 160 files = 158
  applied + 2 superseded (rows 8-9) + **0 unapplied**.

The text below is kept as it was written before the apply.

`20261016120000_refund_retry_backoff.sql`. **Written 2026-11-17 on branch
`fix/refund-retry-backoff-20261117`, validated on a local chain, awaiting owner
approval.** It implements the owner's decisions of 2026-11-17 on gap PG-01 in
[the card-payment gaps](readiness/20261113-card-payments-gaps.md). Section
number 68 follows §67, `20261015120000`, applied 2026-11-18 (ledger row 120).

sha256 `96a17fd96dd75f87dd0a49443417575ad80b25abc0957f09e37d2d9c9d4a8663`, 2 718 lines / 140 815 bytes.
**Re-hash the MERGED copy before applying**, per §15. It carries the same
**25** `\u` escapes as `20261013120000` (20 at or above U+0020 and five control
characters; *corrected 2026-11-26 from "six", per §65's count*), all inside the
health snapshot's payment configuration read (see the post-image table).

**What it changes, database only.**

- `order_refunds.next_attempt_at` (timestamptz, NULL = due now).
- `refund_retry_delay(integer)`, new, `service_role` only: 5 minutes ×
  2^(attempts − 1), capped at 6 hours. After attempts 1 to 9: 5, 10, 20, 40,
  80, 160, 320, 360 and 360 minutes. The seventh is 320 minutes because 160
  doubled is still under the cap.
- `finalize_order_refund`: a release as `pending` stamps
  `next_attempt_at = now() + refund_retry_delay(attempt_count)`; the release of
  a refund claimed for the tenth time is written `failed` instead, with the
  release's failure code (or `retry_limit_reached`) and "Automatic refund
  stopped after 10 attempts. Last reason: …", and the order's `refund_state`
  becomes `failed`. Succeeded and failed outcomes are unchanged except that
  they clear `next_attempt_at`.
- `claim_order_refund`: takes only due refunds, in the candidate scan and again
  under the lock.
- `order_integrity_watchdog`: R18 `REFUND_STUCK` (`ORDER_INTEGRITY_WATCHDOG.md`
  §3) — a refund `pending` with at least one attempt, warning when opened more
  than 1 hour ago, critical when more than 24 hours. The incident update now
  copies the detection's severity (one line; a no-op for R1-R17, whose severity
  is fixed by rule code), and an incident whose `opened` alert was written at
  warning gets one `escalated` outbox row when it turns critical.
- `operations_health_snapshot_internal`: the payment card's incident list gains
  `REFUND_STUCK`; it counts critical incidents only.

**No deploy is implied.** `payment-refund` calls both functions with the same
arguments as before. The admin console's rule filter (`integrityView.ts`)
offers `REFUND_STUCK` from the merge and matches nothing until the apply.

**MONEY PATH UNTOUCHED, and the file asserts it**, one overload each first:
`place_order` `12b6816d256c29b76edf947ae1a7ea77`, `compute_order_snapshot`
`22e2d42935459e7bf93abb2941b56325` (`md5(pg_get_functiondef)`).

### Pre-images, read live 2026-11-17 (read-only)

The hashes handed over for this work were `md5(prosrc)`, not
`md5(pg_get_functiondef)`; both were read, and the guard uses each prior
file's own basis.

| Function | Live md5(prosrc) | Guard compares |
| --- | --- | --- |
| `claim_order_refund(text, uuid[])` | `999471eed604d690da4e61675b89a02e` (2 151) | content hash `e20c906d9a4d39cdb585bafe0460b0c3` (the 20261013120000 body) |
| `finalize_order_refund(...)` | `83088a16b6bbe06bc9768a879d9f3c9e` (1 368, condensed) | content hash `0d64407adc77188b7f4f2767e41df945` (the 20260724120000 body; equal live) |
| `order_integrity_watchdog()` | `fb4fc4e2bdcee6ec46ced01029269cb0` (34 998) | md5(prosrc), same value |
| `operations_health_snapshot_internal()` | `3847b5f3e18713bb0b322cacf9ce46ab` (50 621) | md5(prosrc), that value or the as-written `2ad226c3754ba03ff9f6f4986a99db65` |

The generator that derived this file reproduced all four from the repository
files before trusting its substitutions, the decoded snapshot hash included.
Live also read 2026-11-17: `order_refunds` 0 rows, no `next_attempt_at`
column, no `refund_retry_delay`, `payment-refund-worker` inactive,
`order-integrity-watchdog` active every 2 minutes.

**Re-read 2026-11-18, after `20261015120000` was applied:** all four pre-images
unchanged, money-path pair unchanged, `order_refunds` 0 rows, the worker still
inactive, no history row for this file. `20261015120000` replaces
`begin_lazywait_create_attempt` and `requeue_lazywait_order` only, and nothing
this file guards; the file reads no migration history.

**The chain-replay state.** On a whole-chain replay (the SQL CI idempotence
step) `20260724120000` re-creates `claim_order_refund(text)`, and
`20261013120000` then refuses at its own guard, because it does not know this
file's claim body, before writing anything. That leaves the watchdog, the
snapshot and `finalize_order_refund` at their `20260831120000`,
`20261003120000` and `20260724120000` bodies. The guard recognises that state
by the one-argument claim holding its `20260724120000` body, which cannot
exist where `20261013120000` has applied, and only then also accepts those two
older bodies (`a05add09…`, `1e300b3d…`). Every function here is re-emitted
whole, so applying from that state leaves exactly this file's post-image; the
one-argument claim is dropped first. Without that, the CI suites would run
against the mixed state: measured, `order_confirmation_state_machine_test.sql`
failed on an ambiguous `claim_order_refund(text)`. `20261013120000` is still
reported "not idempotent" by that step, which is report only.

### Post-image hashes, measured on the local chain

| Function | md5(prosrc) | Length | md5(pg_get_functiondef) |
| --- | --- | --- | --- |
| `claim_order_refund(text, uuid[])` | `a97954d897596a3c052888e8ef9689d5` | 2 627 | `e40710890ba78262a35e7b9718f53d69` |
| `finalize_order_refund(uuid, text, text, text, text, text)` | `0605d1dae897c0752b5d47c6f385e97e` | 3 184 | `6f6dcad0a2f5e2e00d30534f371ca579` |
| `refund_retry_delay(integer)` | `4d49c1987b096639c57bf76a1bbec900` | 140 | `b2e16b1ce3e88404b08c68c368556b61` |
| `order_integrity_watchdog()` | `93de2aaacc8d94b8638ada91841bc27b` | 38 612 | `c32dcbef7e34e03dcb8cf84e411225a1` |
| `operations_health_snapshot_internal()`, as written | `a7d35d65657b1d32431ce1513b7f5239` | 50 878 | `f05b56e7a72e96788549db50531bef11` |
| `operations_health_snapshot_internal()`, as the transport stores it | `0f8f08f9d128536b61f908f885c66d7c` | 50 778 | not measured |

Content hashes the guard accepts on a re-apply: claim
`73b8c4e3a095324840078d953cd2a5ff`, finalize
`1524d484d6781027018514dda263ad70`.

### What the file checks

- **Before anything:** each replaced body is a known pre-image, this file's
  own post-image, or the chain-replay state above; the new name is free.
- **Structure:** the column's type; one overload of each function; the grants
  (`service_role` only for the three refund functions); the whole schedule
  read from `refund_retry_delay` as values, 1 to 12 and both clamps; the due
  filter present exactly twice in the claim; the cap and the back-off in
  finalize; 18 guarded rules, R18's guard, the severity line and the escalated
  insert in the watchdog; `REFUND_STUCK` in the payment card's list. Token
  checks run on bodies with `--` comments stripped.
- **The money-path pair**, one overload each first.
- **Outcomes**, on fixtures written inside a sub-transaction that a sentinel
  aborts, with the rollback then checked: ten claim-and-release rounds through
  the real functions (each release backs off by exactly `refund_retry_delay`,
  a refund not yet due is not claimed, the tenth is `failed` with the last
  reason and the order `failed`); R14 then reports it; R18 silent at exactly
  1 hour, with no attempt and while processing, a warning at 61 minutes,
  23 h 59 and exactly 24 hours, critical at 24 h 01; the warning incident
  turns critical in place with exactly one escalated alert; the payment card
  counts the critical R18. Real pending refunds are passed to every claim as
  exclusions.

### Validation

- **Local chain**, a private copy of `.github/sql-ci/run.sh` on Postgres 16:
  160 migrations applied (re-run 2026-11-18 on the default branch at
  `12e137c`, `20261015120000` included); this file re-applies on the replay; 97 suites, 95 passed, 2
  quarantined (`lazywait_mapping`, `lazywait_sync_scheduler`), **0 new
  failures**; the existing-data stage applied this file onto existing rows and
  every check held.
- **Paired suite** `refund_retry_backoff_test.sql`, 9 cases: the schedule; the
  waits the worker's releases write and nothing claimed early; due refunds
  only, oldest touched first, and 50 refunds backing off do not hide a due one;
  the cap, its reason, the order state and R14; success, definite failure and
  the token fence unchanged; R18's thresholds and the payment card; escalation
  in place; R18 giving way to R14; grants and the money path. It fails on the
  base chain.
- **Existing suites changed on purpose:** `order_integrity_watchdog_test.sql`
  (18 rules evaluated, was 17) and `payment_refund_visibility_test.sql`, whose
  cases release a refund and claim it again in the same transaction to test
  queue order; they now treat the wait as over (`prv_due`). The console's
  `integrityRuleParity.test.ts` expects 18.
- **Mutation testing:** 25 mutants over the schedule (base, ratio, cap,
  exponent), the back-off (none, off by one), the cap (9, 11, stays pending,
  reason lost, order state), the due filter (scan, re-check, strict), both
  thresholds (moved, inclusive, never critical), zero attempts, processing, the
  frozen severity, no escalation, the payment card, and a change to the money
  path. **25 of 25 refused at apply by the file's own checks; 24 of 25 failed
  by the paired suite with both check blocks stripped.** The one the suite
  cannot see is the re-check filter alone, which needs a release between the
  scan and the lock; the file's check counts both filters.

### Applying it (owner, §5, named by version)

1. Read-only first. Each must match, or stop and read the live body:
   ```sql
   select md5(lower(regexp_replace(regexp_replace(prosrc, '--[^\n]*', '', 'g'),
                                   '[[:space:];]+', '', 'g')))
     from pg_proc where oid = 'public.claim_order_refund(text, uuid[])'::regprocedure;
   -- e20c906d9a4d39cdb585bafe0460b0c3
   select md5(lower(regexp_replace(regexp_replace(prosrc, '--[^\n]*', '', 'g'),
                                   '[[:space:];]+', '', 'g')))
     from pg_proc where oid = 'public.finalize_order_refund(uuid, text, text, text, text, text)'::regprocedure;
   -- 0d64407adc77188b7f4f2767e41df945
   select md5(prosrc) from pg_proc where oid = 'public.order_integrity_watchdog()'::regprocedure;
   -- fb4fc4e2bdcee6ec46ced01029269cb0
   select md5(prosrc) from pg_proc where oid = 'public.operations_health_snapshot_internal()'::regprocedure;
   -- 3847b5f3e18713bb0b322cacf9ce46ab
   ```
2. Apply `20261016120000` by name. Never "the outstanding migrations".
3. Afterwards, read-only: the post-image hashes above (the snapshot's in its
   transport form); the column present; `refund_retry_delay(7)` is
   `05:20:00` and `(8)` is `06:00:00`; `anon` and `authenticated` cannot
   execute any of the three refund functions; the money-path pair unchanged;
   `order_refunds` and `order_integrity_incidents` row counts as before.
4. Rollback: the file's closing comment. A refund the cap has already written
   `failed` stays failed.

Steps: `docs/OWNER_ACTIONS.md` §58.

## 69. Advisor fixes: one RLS init-plan and 21 covering indexes — APPLIED (found live 2026-11-22; ledger row 122)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

**Applied; live version `20261118120101`. Found by a live read on 2026-11-22; the apply was not recorded here when it happened.** All 21 indexes exist and the policy uses the init-plan form (ledger row 122). The sections below are the original write-up and its apply steps, kept as written.

`20261017120000_advisor_fixes.sql`. **Written 2026-11-18 on branch
`db/advisor-fixes-20261118`, validated on a local chain, awaiting owner
approval.** The owner asked for Supabase's advisors to be run and anything new
fixed. Section number 69 follows §68, `20261016120000`, applied 2026-11-18
(ledger row 121).

sha256 `f7880fc0b55ac3011e4741ded6cb065208566fefaf65289897333b59deaf3656`, 382 lines / 24 484 bytes.
**Re-hash the MERGED copy before applying**, per §15. It carries no `\u`
escape and no dollar-quoted function body, so there is nothing to transport
differently.

### What the advisors reported, read live 2026-11-18 (11:04 UTC)

| Lint | Level | Count | Here |
| --- | --- | --- | --- |
| 0003 `auth_rls_initplan` | WARN | 1 | **fixed** (section 1 of the file) |
| 0001 `unindexed_foreign_keys` | INFO | 21 | **fixed** (section 2) |
| 0005 `unused_index` | INFO | 30 | not changed |
| 0006 `multiple_permissive_policies` | WARN | 16 | not changed |
| 0028 `anon_security_definer_function_executable` | WARN | 1 | not changed (deliberate) |
| 0029 `authenticated_security_definer_function_executable` | WARN | 89 | not changed; all 89 read and classified below |
| `auth_leaked_password_protection` | WARN | 1 | not a migration: needs a paid plan |
| 0008 `rls_enabled_no_policy` | INFO | 17 | not changed (deliberately closed tables) |

Expected after apply: 0003 **1 → 0** and 0001 **21 → 0**. Every other count is
unchanged.

### What it changes

- **`checkout_sessions_select_own`** read `((customer_id = auth.uid()) OR
  is_staff())`, live and on the local chain, so both calls ran once per row. It
  now reads `((customer_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff()
  AS is_staff))`. Each scalar SELECT is an InitPlan, run once per statement.
  `is_staff()` is wrapped as well as `auth.uid()`, for the reason §58 gave: a
  SECURITY DEFINER SQL function is never inlined, so a bare call costs a call
  per row. Both are STABLE and depend only on the caller's JWT and profile, so
  neither can differ between rows of one statement. `ALTER POLICY ... USING`,
  so the name, `SELECT`, `TO authenticated`, `PERMISSIVE` and the absent
  `WITH CHECK` all stay, and all five are asserted. §58 left this policy alone
  because it belonged to the then-frozen payment path; CLAUDE.md §6 no longer
  freezes repository work that keeps Moyasar the only provider, and this changes
  no payment behaviour.
- **21 covering btree indexes**, one per foreign key the advisor reported,
  named `<table>_<column>_idx`. Eleven are on `*_by` columns referencing
  `profiles(id)` or `auth.users(id)`; account deletion removes those rows, and
  each delete checks every referencing table, which without an index is a scan.
  Plain `create index if not exists`, not `concurrently`: a migration runs in a
  transaction, and the tables are small. **Row counts, read live 2026-11-18:**
  `branch_availability_events` 26, `checkout_sessions` 7, `integration_settings`
  6, `branch_delivery_events` 4, `comp_members` 2, `staff_branch_assignments` 2,
  `app_settings` 1, `branch_delivery_requests` 1, and 0 in `admin_push_outbox`,
  `branch_reference_entries`, `branch_reference_reveals`, `loyalty_multipliers`,
  `order_integrity_incidents` and `order_refunds`. None of the 21 names existed.

### What it does not do

- **It drops no index.** The 30 `unused_index` findings are not evidence: the
  project is in a testing phase with little traffic, so an index nobody has used
  yet says nothing about whether it will be needed.
- **It merges none of the 16 `multiple_permissive_policies` findings.** They are
  the deliberate public/staff splits — active rows for everyone, inactive rows
  for staff. Merging them changes who can read what; §52 records why
  `product_variants` was split.
- **It touches no other policy**, asserted by hashing every other policy before
  and after, and **changes no existing index**, asserted the same way.
- It redefines no function, writes no row and changes no grant. **No deploy
  implied.** **MONEY PATH UNTOUCHED**, asserted before and after:
  `place_order` `12b6816d256c29b76edf947ae1a7ea77`, `compute_order_snapshot`
  `22e2d42935459e7bf93abb2941b56325` (`md5(pg_get_functiondef(oid))`).
- **A finding the advisor does not make, recorded and left alone.** On the
  local chain nine foreign keys are covered only by a PARTIAL index (for
  example `order_refunds_order_id_fkey` by `order_refunds_one_active_uq`,
  `checkout_sessions_address_id_fkey` by `checkout_sessions_address_idx`). The
  advisor counts a partial index as covering, and the file's schema-wide check
  follows the advisor's rule. Whether any of the nine needs a full index for
  deletes is a separate question for a change of its own.

### The security advisor, read rather than assumed

- **0029, 89 SECURITY DEFINER functions executable by `authenticated`.** §51
  recorded 85; the four added since are `admin_loyalty_stats`,
  `admin_lazywait_sync_monitor`, `customer_push_device_counts` and
  `list_payments_needing_attention`, all gated. Every one of the 89 was read
  live with `pg_get_functiondef`, read-only, 2026-11-18:

  | Class | Count | Members |
  | --- | --- | --- |
  | Gated, `is_admin()` first statement | 40 | the `admin_*` writers and lists, `adjust_loyalty_points`, `import_lazywait_catalog`, the Lazywait mapping writers, the delivery-zone and delivery-area editors, `reorder_*`, `requeue_lazywait_order`, `resolve_account_deletion_request`, the payment, integration and alert-settings writers, `list_failed_order_refunds`, `list_integration_settings`, `list_payments_needing_attention`, `list_pos_confirmation_required`, `customer_push_device_counts`, the admin-push subscription RPCs, `order_integrity_acknowledge_incident` / `_suppress_incident` |
  | Gated, `is_staff()` first statement | 17 | `admin_list_orders*`, `admin_order_stats`, `admin_loyalty_stats`, `admin_lazywait_sync_monitor`, `lazywait_mapping_status`, the `operations_*` readers, the `order_integrity_*` readers |
  | Gated, `is_admin() or is_branch_operator(branch)` | 9 | the six snooze set/clear RPCs, `request_branch_delivery_pause`, `cancel_branch_delivery_request`, `branch_reference_reveal` (the last two read the row first, to learn its branch, and raise `P0002` for an unknown id) |
  | Gated, `is_admin() or is_call_center()` | 5 | `set_/clear_branch_delivery_pause`, `set_/clear_delivery_area_disabled`, `resolve_branch_delivery_request` |
  | Customer-scoped by `auth.uid()` | 10 | `begin_checkout_session`, `place_customer_order` (and the `place_order` it calls raises `28000` without a user), `preview_loyalty_points`, `compute_campaign_discount`, `export_my_data`, `register_push_device`, `deactivate_push_device`, `request_customer_pos_resend`, `caller_can_read_order`, `current_staff_branch_id` |
  | Deliberately public predicates | 8 | `is_admin`, `is_staff`, `is_call_center`, `is_branch_operator`, `is_ops_operator`, `whatsapp_login_enabled`, `point_in_active_delivery_zone` (active zones are already public through `bdz_select_active_public`), `validate_coupon` (checkout's coupon check; since `20260920120000_promo_disclosure_hardening` (ledger row 95) an inactive code answers exactly like one that never existed) |
  | **UNGATED** | **0** | — |

- **0028, 1 anon-executable definer: `whatsapp_login_enabled()`.** Deliberate:
  the login screen asks it before anybody is signed in (§51).
- **`auth_leaked_password_protection`** needs a paid plan. The owner will
  upgrade before production; it is a dashboard setting, not a migration.
- **0008, 17 tables with RLS on and no policy.** Deliberately closed to every
  client role; they are reached through the service role or through gated RPCs.

### Validation

- Local chain harness (`.github/sql-ci/run.sh`, Postgres 16 + PostGIS),
  2026-11-18: **161 migrations applied; 98 suites run, 96 passed, 2
  quarantined, 0 new failures**; the existing-data stage applied this file onto
  existing rows with every check held and no existing row changed. The base
  chain, run the same way first, gave 160 / 97 / 95 / 2 / 0. The six
  idempotence report-only entries are the same six before and after. The file
  re-applies as a no-op.
- Paired suite `supabase/tests/advisor_fixes_test.sql`, 5 cases: the policy's
  shape; no policy in `public` calling `auth.uid()` per row; all 21 named
  covering indexes; **who can read a checkout session, by execution as the real
  `authenticated` role** (owner sees their own, another customer none, an
  administrator at aal2 all, at aal1 none — identical on the base chain); and
  the money path. **On the base chain it fails at CASE 1.**
- `rls_initplan_live_board_order_year_test.sql` CASE 1 pinned this policy's
  bare text incidentally (its purpose was that §58 did not touch it). It now
  follows this file, with a comment saying why, rather than becoming an argument
  against the change.
- **Mutation checks.** Three mutants, all refused at apply by the file's own
  block: one index dropped (`comp_members_added_by_idx`), the policy reverted to
  the bare form, and the policy with `is_staff()` alone left bare. The paired
  suite was run against the first two and failed on both; it was not run
  against the third.

### Applying it (owner, §5, named by version)

1. Read-only first. Each must hold, or stop:
   ```sql
   select qual from pg_policies
    where schemaname = 'public' and tablename = 'checkout_sessions'
      and policyname = 'checkout_sessions_select_own';
   -- ((customer_id = auth.uid()) OR is_staff())
   select md5(pg_get_functiondef('public.place_order'::regproc)),
          md5(pg_get_functiondef('public.compute_order_snapshot'::regproc));
   -- 12b6816d256c29b76edf947ae1a7ea77 | 22e2d42935459e7bf93abb2941b56325
   ```
2. Apply `20261017120000` by name. Never "the outstanding migrations".
3. Afterwards, read-only: the policy reads the wrapped form above; the 21
   indexes exist; the money-path pair is unchanged; the performance advisor
   shows 0003 at 0 and 0001 at 0.
4. Rollback, if ever wanted: `alter policy checkout_sessions_select_own on
   public.checkout_sessions using ((customer_id = auth.uid()) or
   public.is_staff());` and `drop index` of the 21 names. Neither loses data.

Steps: `docs/OWNER_ACTIONS.md` §59.

## 70. A cancelled paid card order is refunded automatically — APPLIED (found live 2026-11-22; ledger row 123)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

**Applied; live version `20261119051739`. Found by a live read on 2026-11-22; the apply was not recorded here when it happened.** The enrolment function carries the markers this file writes (ledger row 123). The state of the refund worker's cron job was not re-read. The sections below are the original write-up and its apply steps, kept as written.

`20261018120000_refund_cancelled_paid_orders.sql`. **Written 2026-11-19 on
branch `feat/refund-cancelled-paid-20261119`, validated on a local chain,
awaiting owner approval.** The owner's decision of 2026-11-19, in
conversation: "do the auto refund" (gap PG-13, `OWNER_ACTIONS.md` §47.20 and
§61). Section number 70 follows §69, `20261017120000`, written 2026-11-18 and
unapplied as recorded on the default branch. Version `20261017120000` was
taken, so this file is `20261018120000`; it sorts after every file on the
default branch at `db6aa8f`.

sha256 `63e2ad30e1b0335155afc5a663f007fee84144f603a0c2e8cdb800da22d4eb87`, 529 lines / 31 366 bytes.
**Re-hash the MERGED copy before applying**, per §15. It carries no `\u`
escape, and its two new function bodies carry no comment line, so an apply
that trims comments for transport stores exactly the repository bodies.

### What it changes

- **`set_order_refund_enrollment`** (BEFORE INSERT OR UPDATE on `orders`)
  keeps its 20261012120000 branch exactly, and gains an `elsif` that sets
  `refund_state = 'pending'` and `refund_required_at` when all hold: the write
  is an UPDATE; the new row is `cancelled` and `paid` and the old row was not
  both; `payment_method = 'online'`; `coalesce(total, 0) > 0`;
  `refund_state = 'none'` (the column is NOT NULL, default `'none'`); and a
  `payment_records` row for the order has status `paid`. That covers an
  administrator cancelling a paid card order, and a captured payment confirmed
  onto an order already cancelled (`confirm_order_payment` writes its `paid`
  payment row before it updates the order).
- **`open_order_refund_record`** (AFTER) records reason `order_cancelled` for
  a cancelled order and `pos_delivery_failed_after_customer_retries`
  otherwise. Payment row chosen, amount (the captured payment's, so in full),
  idempotency key `refund_<order id hex>`, SECURITY DEFINER, `search_path` and
  grants are unchanged. `order_refunds.reason` has no CHECK.

### What it does not do

- **No backfill.** An INSERT of an order already cancelled, and any later write
  to an order already cancelled and paid, enrol nothing. An order cancelled
  before the apply is never refunded by this file.
- **`order_refund_due` is unchanged**, and the file proves it by reading
  `md5(prosrc)` and `md5(pg_get_functiondef)` before and comparing after.
- An order already refunding (the POS-failure path), refunded or failed keeps
  its one refund and its reason when cancelled.
- Duplicate payments stay by hand (D2). Dashboard refunds are still not
  recorded (PG-14). The worker, the claim, the back-off, R14 and R18 are
  unchanged; a cancellation refund is an ordinary `order_refunds` row to them.
- No row written, no grant changed, no trigger re-bound. **No deploy
  implied.** **MONEY PATH UNTOUCHED**, asserted before and after:
  `place_order` `12b6816d256c29b76edf947ae1a7ea77`, `compute_order_snapshot`
  `22e2d42935459e7bf93abb2941b56325` (`md5(pg_get_functiondef(oid))`).
- The customer's copy for an order with a refund in progress is unchanged
  ("we could not send your order …"), which is not true of a cancelled order
  the branch received. That is an app change (`PAYMENTS.md` §6).

### Pre-images and post-images, measured on the local chain

| Function | Pre-image `md5(prosrc)` | Content hash (comments and whitespace removed) | Post-image `md5(prosrc)` | Post-image `md5(pg_get_functiondef)` |
| --- | --- | --- | --- | --- |
| `set_order_refund_enrollment` | `9a4933ea83d69149b7f823ea6f412f66` (615), the §64 body, live byte-identical at that apply | `ad171355ac20a33fbf1e8823f36c51ec` | `ae3484c4ee1cea8fdc1bb6e5c4bda58f` (971) | `7aaea8e780fcd73ee3ec31c29dfb028e` |
| `open_order_refund_record` | `140778650aaea14bd32d4e087ae68ad9` (1 139), the §55 body | `f360a345632a726828394619365ae2f4` | `4629460bd7b642a8727b21bb30b87a63` (927) | `54851dafd4822c03029249b77a35fc76` |
| `order_refund_due` (not replaced) | `da53a4aaf041ac91036eaacfc8d58863` (378) on the chain | — | unchanged | `b4c54ea9611d3430aac6057ab7d3e0e0` on the chain |

The pre-image guard accepts the exact hash, the content hash (a live body
trimmed of comments) or this file's own body (a re-apply). The post-image is
shorter than the pre-image for `open_order_refund_record` because its comment
lines moved out of the body. **Check which side of the apply a hash describes
before calling a mismatch** (CLAUDE.md §8).

### What the file checks

Outcomes first, in a sub-transaction aborted by a final `raise`, with explicit
order numbers so no `SM-` number is drawn: a paid card order cancelled
(one row, reason `order_cancelled`, amount 10.00, the payment's
`provider_ref`, the deterministic key), cash, unpaid, comped, no paid payment
row, already refunded, inserted cancelled and paid, a later write to each, a
POS-failure refund then cancelled (one row, original reason), and a payment
captured after the cancellation (enrolled). The rollback is proven. Then the
comment-stripped text (eight statement-shaped clauses; with the new branch cut
out the body hashes as the pre-image; with the old literal put back
`open_order_refund_record` does too), SECURITY DEFINER and `search_path`, both
triggers still bound, grants (anon and authenticated execute neither function,
service_role keeps `open_order_refund_record`, and neither client role can
UPDATE `orders`, which is what lets an invoker-rights trigger read
`payment_records`), `order_refund_due` and the money path.

### Validation

- Local chain harness (`.github/sql-ci/run.sh`, Postgres 16 + PostGIS),
  2026-11-19: **162 migrations applied; 99 suites run, 97 passed, 2
  quarantined, 0 new failures**. The base chain, run the same way first, gave
  161 / 98 / 96 / 2 / 0. The six idempotence report-only entries are the same
  six before and after. The file re-applies as a no-op. The existing-data
  stage applied it onto seeded rows with no existing row changed.
- Paired suite `supabase/tests/refund_cancelled_paid_orders_test.sql`, 11
  cases, cancelling through `admin_set_order_status` as an administrator and
  capturing through `confirm_order_payment`. **On the base chain CASES 1, 2 and
  10 fail** (the guard cases); the eight honest cases pass on both.
- `cancelled_orders_guard_test.sql` CASE 13 pinned "a cancelled order is
  refunded by hand, never automatically". It was changed deliberately, with a
  comment citing the owner's decision: its fixture now carries a captured
  payment, and it asserts exactly one `order_cancelled` refund and that the
  POS-failure rule adds no second one. CASE 7's fixtures are inserted already
  cancelled, which the new rule never enrols; it gained a comment and its
  assertions are unchanged.
- **Mutation checks**, eight mutants, each applied onto a chain that holds
  this file and then run against both suites:

  | Mutant | Migration's own block | Paired suite |
  | --- | --- | --- |
  | transition check dropped | killed (inserted-cancelled probe enrolled) | killed (CASE 9) |
  | `payment_method = 'online'` dropped | killed (cash probe) | killed (CASE 3) |
  | paid `payment_records` EXISTS dropped | killed (no-record probe) | killed (CASE 6) |
  | `refund_state = 'none'` dropped | killed (already-refunded probe) | killed (CASE 7) |
  | reason reverted to the old literal | killed | killed (CASES 1, 10; guard suite CASE 13) |
  | cancellation branch removed | killed | killed (CASES 1, 2, 10; guard suite CASE 13) |
  | `total > 0` dropped | killed (comped probe) | killed (CASE 5) |
  | `tg_op = 'UPDATE'` dropped | killed (text check only) | **survived** |

  The `tg_op` mutant survives every outcome test because on INSERT `old` is
  NULL, which already makes the transition test NULL, and the payment row
  cannot exist before the order. The clause is kept as the stated intent and
  pinned by the text check.

### Applying it (owner, §5, named by version)

1. Read-only first. Each must hold, or stop:
   ```sql
   select p.proname, md5(p.prosrc), length(p.prosrc)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('set_order_refund_enrollment', 'open_order_refund_record', 'order_refund_due');
   -- set_order_refund_enrollment 9a4933ea… (615), open_order_refund_record 14077865… (1 139)
   select md5(pg_get_functiondef('public.place_order'::regproc)),
          md5(pg_get_functiondef('public.compute_order_snapshot'::regproc));
   -- 12b6816d256c29b76edf947ae1a7ea77 | 22e2d42935459e7bf93abb2941b56325
   select count(*) from public.orders
    where status = 'cancelled' and payment_status = 'paid' and payment_method = 'online'
      and refund_state = 'none';
   -- how many cancelled paid card orders this file will NOT refund (no backfill)
   ```
2. Apply `20261018120000` by name. Never "the outstanding migrations".
3. Afterwards, read-only: both post-image hashes above; `order_refund_due`
   unchanged; the money-path pair unchanged; no `VERIFY-20261018120000-` order
   or branch survived; `order_refunds` unchanged in count.
4. Rollback, if ever wanted: re-create the two pre-image bodies (section 3 of
   `20261012120000` and section 3 of `20261003120000`). Neither loses data; a
   refund already enrolled keeps running.

Steps: `docs/OWNER_ACTIONS.md` §61.

## 71. A menu item cannot be hard-deleted while a customer is paying for it — APPLIED 2026-11-22 (ledger row 124)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

**Applied 2026-11-22 07:18:17 UTC, live version `20261122071817`, on the owner's approval ("apply 20261021120000"), one call.** Every stored body matched the hash pre-computed from the merged file; the three triggers are enabled; nothing else moved (ledger row 124). The sections below are the original write-up and its apply steps, kept as written.

`20261021120000_catalog_delete_open_checkout_guard.sql`. **Written 2026-11-22
on branch `fix/catalog-delete-open-checkout-20261122`, validated on a local
chain, awaiting owner approval.** The owner's instruction of 2026-11-22, "pause
the audit and fix the high findings first": audit finding **F-X03-001**
(`docs/readiness/20261119-full-audit-plan/results/cross/X03-payments-refunds.md`,
verdict confirmed, high). Section and row numbers follow §70 / row 123 on the
default branch at `fe53628`; a sibling fix written the same day may need them
renumbered at merge.

sha256 `92501c99ac089f780f2151a910fdc13c49ab0fe3049cc97f7714b05781489f39`, 414 lines / 22 586 bytes.
**Re-hash the MERGED copy before applying**, per §15. It carries no `\u`
escape.

### The defect

A card checkout freezes the cart in `checkout_sessions.snapshot` and creates
the order only after Moyasar has captured the money:
`finalize_checkout_session` → `insert_order_from_snapshot` inserts
`items[].product_id`, `items[].variant_id` and `items[].modifiers[].modifier_id`
into `order_items` / `order_item_modifiers`, each a live FK. Those FKs are
`ON DELETE SET NULL`, which lets an administrator delete a row old orders name,
but does not let a later INSERT name a row that is gone. Deleting the product
(its sizes go by CASCADE), one size, or one option — or a whole option group,
which cascades to its options — in that window made finalize fail with 23503.
finalize has no exception handler and accepts an `expired` session on purpose,
so every retry failed the same way: money captured, no order, and no refund path
(`order_refunds.order_id` is NOT NULL). Reproduced on a clone of the chain at
`fe53628` with the verdict's script: product, size-only and option-only deletes
each gave `23503` on `order_items_product_id_fkey`, `order_items_variant_id_fkey`
and `order_item_modifiers_modifier_id_fkey`; a control and `is_active = false`
both finalized.

Reachable only once card payments are on in LIVE mode
(`app_settings.online_payment_enabled`), as `docs/PAYMENTS.md` §1 records they
are not.

### What it changes

New objects only:

- `checkout_snapshot_references_catalog(snapshot, table, id)` — immutable; does
  the snapshot name this row in the exact key `insert_order_from_snapshot`
  inserts? Lax jsonpath, so a malformed snapshot is no match rather than an
  error.
- `checkout_session_may_still_capture(session)` — SECURITY DEFINER, stable.
  True when `order_id IS NULL AND status IN ('pending_payment','expired')` (what
  finalize accepts) **and** either the session is `pending_payment` inside
  `expires_at`, or it has a `payment_records` attempt in `initiated`,
  `authorized` or `failed` whose invoice window
  (`coalesce(expires_at, created_at + 60 min)`) closed less than **24 hours**
  ago.
- `guard_catalog_delete_open_checkout()` — SECURITY DEFINER trigger function,
  bound `BEFORE DELETE OR UPDATE OF id ... FOR EACH ROW` on `products`,
  `product_variants` and `modifiers`. Raises **55006** with a message that is
  itself the instruction: *"This product cannot be deleted while a customer is
  paying for an order that contains it. Deactivate the product instead …"*.
  The console shows only `error.message` (`src/lib/api.ts` `wrapDelete` →
  `WriteErrorBanner`), so the instruction is in the message, not the hint.

**Why 24 hours and why `failed` counts.** `payment-verify` says an expired
attempt keeps its invoice and a payment made on it in time can settle late, and
`begin_session_attempt` marks an expired attempt `failed` locally without asking
Moyasar. So neither an attempt's expiry nor a local `failed` proves the money
was not taken. The grace bounds the cost: a delete waits at most a day after an
abandoned checkout.

**Why there is no role exemption**, unlike the address guard: a cascaded delete
(option group → options, product → sizes) runs as the table owner, so a
`current_user <> 'authenticated'` exemption would let a group delete through.
No server-side path deletes these rows (no function body in `public`, no Edge
Function). A support delete waits for the checkout like the console.

### What it does not do

- **No existing function is redefined.** The file reads `pg_get_functiondef`
  hashes of `finalize_checkout_session`, `insert_order_from_snapshot`,
  `compute_order_snapshot` and `place_order` before it runs and asserts them
  unmoved after, without hard-coding any value. No row written, no deploy.
- `categories` needs no guard: `products_category_id_fkey` is RESTRICT, and the
  file asserts that. Join and availability tables carry no order-line FK.
- `is_active = false` and every other UPDATE except of `id` are unaffected.
- TRUNCATE fires no row trigger (it fails on the order-line FKs without
  CASCADE). A session priced in the same instant as the delete is not locked
  against; closing that needs a lock inside `begin_checkout_session`, which this
  file does not redefine.
- **A separate defect found while testing, not fixed here:** a product whose
  size has ever been **ordered** cannot be hard-deleted at all, before or after
  this file. The product's `SET NULL` rewrites the order line while the cascaded
  size delete has not yet nulled `variant_id`, and the rewrite fails on
  `order_items_variant_id_fkey`. Deleting the size first works. It refuses
  rather than corrupts, so it costs an administrator a confusing error, not
  money.

### What the file checks

Exactly one of each new function; the three triggers bound, enabled, BEFORE,
ROW, `DELETE OR UPDATE OF id`; **every** FK from `order_items` and
`order_item_modifiers` points at a guarded table (so a new order-line FK fails
the apply); `products_category_id_fkey` still RESTRICT; SECURITY DEFINER and a
pinned `search_path`; neither `anon` nor `authenticated` can execute any of the
three. Then it **calls** both helpers without writing: the matcher on synthetic
snapshots (product, size and option found; a foreign id, a wrong key and a
non-array `items` not found), and the window on in-memory session rows (open →
true; lapsed with no attempt, already ordered, consumed → false). Last, the four
pre-image hashes.

### Validation

- Clone of the chain at `fe53628`, 2026-11-22: the file applies cleanly and its
  block passes. The verdict's reproduction afterwards: control and
  deactivation finalize; product, size-only and option-only deletes are refused
  with 55006 and the message above.
- Paired suite `supabase/tests/catalog_delete_open_checkout_guard_test.sql`, 11
  cases, deletes run as `authenticated` with the admin claim (PostgREST's
  shape): product refused and the payment then finalizes into a full order;
  size and option refused; option group → options and product → sizes cascades
  refused by the child trigger; an open session with no attempt yet; a lapsed
  attempt inside the grace, `initiated` and locally `failed`, refused and still
  finalizable; past the grace, lapsed with no attempt, cancelled, refunded and
  consumed allowed (consumed keeps history with ids SET NULL); deactivating
  product, size and option allowed and still finalizes; `UPDATE OF id` refused;
  an unrelated product deletable; `service_role` and owner refused; the message
  alone carries the instruction. **On the base chain CASE 1 fails.**
- All 100 suites on a clone with the file: 97 passed, 2 quarantined
  (`known-failing.txt`), and `server_input_bounds_test` failed at its dblink
  step on peer authentication, identically on the base chain (this sandbox's
  socket auth, not the change).
- **Mutation checks**, twelve mutants with the verification block removed, each
  run against the suite; the block's own verdict on the same mutant alongside:

  | Mutant | Paired suite | Migration's own block |
  | --- | --- | --- |
  | `modifiers` trigger dropped | killed (CASE 2b) | killed |
  | `product_variants` trigger dropped | killed (CASE 2a) | killed |
  | session window inverted | killed (CASE 4) | killed |
  | `failed` attempts not counted | killed (CASE 5b) | passes |
  | grace unbounded | killed (CASE 5c) | passes |
  | grace zero | killed (CASE 5a) | passes |
  | session state filters dropped | killed (CASE 6b) | killed |
  | `current_user` role exemption added | killed (CASE 1) | passes |
  | UPDATE never guarded | killed (CASE 8) | passes |
  | option matcher reads the wrong key | killed (CASE 2b) | killed |
  | raise made unreachable | killed (CASE 1) | passes |
  | cascades exempted (`pg_trigger_depth() > 1`) | killed (CASE 3a) | passes |

  Every mutant is killed by the suite. The block does not write, so the
  behaviour that needs real sessions and attempts is the suite's to prove.

### Applying it (owner, §5, named by version)

1. Read-only first:
   ```sql
   select count(*) from supabase_migrations.schema_migrations where name = 'catalog_delete_open_checkout_guard';
   -- 0
   select count(*) from pg_trigger where tgname like 'trg_%_guard_open_checkout';
   -- 0
   ```
2. Apply `20261021120000` by name. Never "the outstanding migrations".
3. Afterwards, read-only: the three triggers exist and are enabled, and no
   row changed. No probe delete is needed: the file's own block calls both
   helpers, and the paired suite proves the refusal on the local chain.
4. Rollback, if ever wanted: drop the three triggers and the three functions.
   Nothing else depends on them.
## 72. Loyalty points held by an open card checkout are reserved — APPLIED 2026-11-22 (ledger row 125)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

**Applied 2026-11-22 07:06:59 UTC, live version `20261122070659`, on the owner's approval ("apply 20261019120000"), one call. `place_order` moved to `7078c7ddc36eb5eb0f7b0fc86b26dc8d` by intent; `compute_order_snapshot` did not.** Every stored body matched the post-image; 0 orders disagreed with their ledger before it; no customer holds reserved points today (ledger row 125). The sections below are the original write-up and its apply steps, kept as written.

`20261019120000_loyalty_points_reservation.sql`. **Written 2026-11-22 on
branch `fix/loyalty-points-reservation-20261122`, validated on a local chain,
awaiting owner approval.** The owner's instruction of 2026-11-22, "pause the
audit and fix the high findings first", for four high findings of the
2026-11-19 audit (`docs/readiness/20261119-full-audit-plan`): F-DBM-04-002,
F-DBM-18-001, F-DBM-27-001 and F-DBM-32-001. No live read was made by this
change.

sha256 `62d2d1c04498c69aac13a468462c147e65dde4c6ead659b8e524739596e2bda0`, 1 454 lines / 75 215 bytes.
**Re-hash the MERGED copy before applying**, per §15. It carries no `\u`
escape.

**A MONEY-PATH CHANGE.** It redefines `place_order`, so that function's hash
moves, which is the intended effect. `compute_order_snapshot`,
`begin_checkout_session` and `finalize_checkout_session` are not touched.

### What was wrong, reproduced on the chain at `fe53628` first

One customer, 100 points, 0.10 SAR a point, card payments on:

- **Cash during a card checkout (F-DBM-04-002, F-DBM-18-001).** A card session
  redeeming 100 points opened its attempt; a cash order then redeemed the same
  100 (`place_order` never looked at checkout sessions); the card payment was
  finalized. Both orders got a 10.00 SAR discount; one `redeem -100` row.
  `insert_order_from_snapshot` inserted the order with the snapshot's
  redemption and only then clamped the debit to the balance.
- **Card after card (F-DBM-32-001).** `begin_session_attempt`'s guard counted
  another session only while it was `pending_payment` inside its 30-minute
  window. With the first session's window over but its attempt (and the Moyasar
  invoice bounded by it) still live for up to 60 minutes, a second session's
  attempt opened, and both were paid: two discounts, one debit.
- **Cancelling mints (F-DBM-27-001).** When the clamp reached 0, the order row
  kept the snapshot's `loyalty_points_redeemed` (the correcting `update` ran
  only `if v_redeemed > 0`), no `redeem` row existed, and
  `admin_set_order_status` refunded the column: cancelling gave the customer
  100 points that had never been taken.
- **A fourth path, found while writing this.** A points-covered (zero-total)
  checkout is settled inside `begin_checkout_session` by
  `insert_order_from_snapshot` and consulted nothing either: 600 points spent
  while a card session held 300 of an 800 balance.

### What it changes

- **`public.loyalty_points_reserved(customer, exclude_session)`**, new,
  `service_role`-only. The points of every checkout session of that customer
  whose payment can still be captured: unconsumed (`order_id` null), in a
  status `finalize_checkout_session` accepts (`pending_payment`, `expired`),
  total above zero, and either `pending_payment` inside its window, or holding
  an attempt that is `initiated` with `expires_at` in the future (or null), or
  `initiated` with a stamped `provider_ref` (the confirm path stamps it only on
  a paid, binding-valid payment, so this is a capture whose finalize has not
  landed), or `authorized`.
- **`place_order`** refuses a redemption larger than balance minus reserved:
  P0001, hint `loyalty_points_reserved`, "Some of your loyalty points are held
  by a card payment that is still open. Order without points, or try again after
  that payment finishes." With nothing reserved it is never reached: the
  redemption was already clamped to the balance.
- **`begin_session_attempt`**'s guard sums `loyalty_points_reserved` for the
  customer's OTHER sessions. Its message is unchanged.
- **`insert_order_from_snapshot`** locks the profile and settles the redemption
  BEFORE inserting the order, and writes the order with the points actually
  debited. With nothing charged (the zero-total arm) it refuses as
  `place_order` does. With a charge it never refuses, because the payment was
  captured; when the live balance no longer covers the snapshot it debits what
  is there and records the difference in **`public.loyalty_redemption_shortfalls`**
  (new: append-only, one row per order, admin-readable under RLS, no client
  write privilege). The discount and total stay as charged.
- **`admin_set_order_status`**: a cancellation refunds what the order's
  `redeem` ledger rows took, net of any earlier
  `Cancelled order redemption refund:` adjustment for that order, mirroring the
  earn reversal. `orders.loyalty_points_redeemed` is no longer read.

**Why the shortfall is not an `order_integrity_incidents` row.** The watchdog's
clean pass resolves every active incident it did not detect itself after two
scans, so a row written from here would be auto-resolved before its warning
alert became eligible. A watchdog rule over the new table is the right
follow-up, and it means redefining `order_integrity_watchdog`, which this
change does not do.

### What it does not do

- No row written, no backfill, no grant widened. An order cancelled before the
  apply is unaffected.
- `begin_payment_attempt` is unchanged: it pays for an existing order whose
  points `place_order` already debited.
- Cash-only behaviour, pickup-only, per-item exclusion, multipliers, comp
  members and the `earn_pending` flow are unchanged; the earn side of every
  function is untouched, and their suites pass unchanged.
- **No deploy implied.** Every signature is unchanged. No Edge Function and no
  provider behaviour is touched (CLAUDE.md §6).
- **What the customer sees.** A cash order or a points-covered checkout
  refused for held points shows `errOrderPointsReserved` (EN and AR, new in this
  branch; the Arabic is engineering-drafted and needs a native read) once the
  next EAS build ships; until then, the generic "Something went wrong." A second
  card attempt refused by `begin_session_attempt` reaches the app as
  payment-initiate's "Could not start the payment. Please try again.", shown as
  `payFailed`, as it did before this change.

### Pre-images and post-images, measured on the local chain

`md5(pg_get_functiondef(oid))` (the basis this ledger records) and
`md5(prosrc)` with its length. Every pre-image body was confirmed
byte-identical to its last migration file before the derivation was trusted.

| Function | Pre-image `pg_get_functiondef` | Pre-image `prosrc` | Post-image `pg_get_functiondef` | Post-image `prosrc` |
| --- | --- | --- | --- | --- |
| `place_order` (from `20260924120000`) | `12b6816d256c29b76edf947ae1a7ea77` | `33468a7638e052d37970db54b4b1ec79` (26 288) | **`7078c7ddc36eb5eb0f7b0fc86b26dc8d`** | `ea2b65d4cf47dad464d46b1cd9735c6e` (27 419) |
| `begin_session_attempt` (from `20261003120000`) | `41e4202996a88afc9e4f194d2316b046` | `49fd86c5433cdda578698b2008f9e378` (4 862) | `b71a3bf65e02393ce46a6320055665c3` | `06f672e44418685fd96c56c6d22fc301` (5 062) |
| `insert_order_from_snapshot` (from `20260921120000`) | `c53c64b7ab9e6971a9b01d8776936942` | `0a3dcc0c6c6ee61642a439b128d630de` (5 555) | `da9e57fe5da7ed0d5fc9895a4fb118de` | `326aa5848ea7c30ca91a1157661c4920` (8 251) |
| `admin_set_order_status` (from `20260918120000`) | `cfe7e4d69e00917e90a0e16c114d98da` | `4d8b428ae290f00eb1155b3617f48c81` (8 326) | `262754081c4ce44e765f0ecdce95c517` | `4aafbe86601229cbf41708bb600f11f0` (9 410) |
| `loyalty_points_reserved` (new) | — | — | `8d4bb5ea4c38c0f832974cd5c2b8cabc` | `ae1379da4a636847c4f2d90c540a233e` (794) |
| `compute_order_snapshot` (not replaced) | `22e2d42935459e7bf93abb2941b56325` | — | unchanged | — |

**The money-path pair becomes `7078c7dd…` / `22e2d429…`.** Six suites pinned
`place_order` at `12b6816d…` (`advisor_fixes`, `cancelled_order_followups`,
`cancelled_orders_guard`, `payment_refund_visibility`,
`refund_cancelled_paid_orders`, `refund_retry_backoff`); their pins move to the
new value in this branch. A sibling change that also redefines `place_order`
moves it again, and the pins with it.

### What the file checks

Cardinality first (one overload of each), then SECURITY DEFINER and
`search_path` on the four redefined functions, client reach (anon none;
authenticated only `admin_set_order_status`; service_role all), the new table's
RLS, single policy and closed client writes, a call of the helper (0 for a
customer with no sessions), and statement-shaped assertions on the
comment-stripped bodies: the reservation consulted and refused in `place_order`
with the channel gate still at four references; the guard reading the helper
and the window-only sum gone; the profile locked before the order insert, the
post-insert correction gone, the shortfall recorded and the zero-total arm
honouring the reservation; the refund read from the ledger and netted, the
column never read, the `earn_pending` promotion intact. No money-path hash is
asserted, because a sibling change may move it.

### Validation

- Paired suite `supabase/tests/loyalty_points_reservation_test.sql`, 10 cases:
  own hold never blocks own attempt or finalize; cash refused during an open
  session and an open attempt, with the unreserved remainder spendable; a
  second card attempt and a cash order refused after the first session's window
  ends while its attempt lives; the hold kept while stamped or authorized and
  released when expired, failed or cancelled; the zero-total checkout refused
  while points are held and unchanged when not; a partial and a full shortfall
  recorded with the charged money unchanged and cancellation refunding exactly
  the debit (0 for the full case); the shortfall table append-only and
  admin-only; the refund read from the ledger, netted and idempotent; the plain
  clamp and the minimum unchanged. **On the base chain it fails at CASE 1** (the
  helper does not exist); the behavioural before/after is the reproduction above.
- **It re-applies cleanly, and that was measured, after the first version
  did not.** The SQL CI replays the whole chain once more before the suites
  (the report-only idempotence step), so every earlier file puts its own body
  back: `20260924120000` alone returns `place_order` to `12b6816d…`. The first
  push of this file stopped on that replay at its `create table`
  (`relation "loyalty_redemption_shortfalls" already exists`), leaving every
  earlier body in place, and the six suites pinned to `7078c7dd…` failed on
  PR #517. The table is now `create table if not exists`, and the policy and
  both triggers are dropped `if exists` before they are created; the functions
  were already `create or replace`, and the file carries no pre-image check.
  Applied twice on a clone, the five functions' `pg_get_functiondef` hashes and
  ACLs, the table's ACL and RLS flag, its policy, triggers and constraints were
  identical after each apply. In a private copy of the CI sequence (bootstrap,
  the chain, the chain replayed, harness, seed) `place_order` ends at
  `7078c7dd…`, this file is absent from the idempotence report, and the only
  entries are the six earlier files that refuse a replay on the base chain too.
- Every suite in `supabase/tests/` against that CI-style build, 2026-11-22:
  **100 run, 98 passed, 2 quarantined**; the same result on clones of the
  chain without the replay. The detail of the clone run:
- Every suite in `supabase/tests/`, each on its own clone of the chain with
  this file applied, 2026-11-22: **100 run, 98 passed, 2 failed, both
  quarantined in `known-failing.txt`** (`lazywait_mapping_test`,
  `lazywait_sync_scheduler_test`). `order_cancellation_integrity_test.sql`
  needed its fixtures to carry the `redeem` ledger row `place_order` always
  writes, exactly as 2026-09-14 added the `earn` row for the same reason; its
  assertions are unchanged. `moyasar_begin_attempt_test.sql` CASE 11 passes
  unchanged.
- **Mutation checks**, eleven mutants, each applied with and without the
  file's own block and run against the paired suite: reservation check dropped
  from `place_order`; the helper's attempt arm dropped (the F-DBM-32-001
  shape), its stamped-reference arm, its authorized arm, its window bound
  moved; the clamp removed; the zero-total arm's reservation dropped; the
  shortfall not recorded; the refund read from the column again; the earlier
  refund not netted; `begin_session_attempt` not excluding its own session.
  **The paired suite killed all eleven.** The file's own block also refused
  four of them at apply (zero-total arm, column refund, netting, own-session
  exclusion); the others are behavioural and only a call can see them.

## 73. Payment records survive erasure; order numbers grow; item notes bounded before payment — APPLIED 2026-11-22 (ledger row 126)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

**Applied 2026-11-22 07:23:01 UTC, live version `20261122072301`, on the owner's approval ("apply 20261023120000"), one call.** The foreign key is `ON DELETE SET NULL`, validated; every stored body matched the hash pre-computed from the merged file; no row and no order number moved (ledger row 126). The sections below are the original write-up and its apply steps, kept as written.

_Renumbered from §71 / ledger row 124 when #512 merged first and took those numbers. Comments inside this file\'s migration and suite that say "MIGRATIONS.md §71" mean this section._

`20261023120000_payment_records_retention_and_limits.sql`. **Written
2026-11-22 on branch `fix/payment-records-retention-limits-20261122`,
validated on a local chain, awaiting owner approval.** The owner asked on
2026-11-22: "pause the audit and fix the high findings first". It fixes three
findings of the 2026-11-19 full audit, each confirmed by an independent
re-check. Section number 73 and row 126 follow §70 on the default branch at
`fe53628`; sibling fix branches written the same day may claim the same
numbers, and whichever merges second renumbers.

sha256 `2dca585b3a8aa1beb3cd57ae5c752b4b8c55f037c5611e0879a56e40715aaf0c`, 666 lines / 36 204 bytes.
**Re-hash the MERGED copy before applying**, per §15. It carries no `\u`
escape. Two redefined bodies carry comment lines (`anonymize_account_data`
already did); the file's pre-image and post-image checks compare a
comment-and-whitespace-stripped content hash as well as the exact one, so an
apply that trims comments for transport still verifies.

### What it changes

1. **F-DBM-04-001 (high): erasure no longer deletes the payment records of
   card orders.** `finalize_checkout_session` links the paid record to both the
   order and its session, and `payment_records.checkout_session_id` was
   `ON DELETE CASCADE`. So `anonymize_account_data` (which deletes the
   customer's sessions) and deleting the Auth user (`auth.users` → `profiles` →
   `checkout_sessions` → `payment_records`) both deleted the record while the
   order stayed paid. Gap PG-06 (`readiness/20261113-card-payments-gaps.md`),
   and `RECORD_OF_PROCESSING.md` activity 15, which states the intended rule.
   - The FK becomes `ON DELETE SET NULL`; name, column, referenced key,
     `ON UPDATE NO ACTION`, `MATCH SIMPLE` and not-deferrable are kept.
   - `payment_records_owner_ck` (`order_id is not null or checkout_session_id
     is not null`) is **not** changed. A record with an `order_id` passes with
     the session link nulled. A record with neither would fail it, so SET NULL
     alone would make deleting a session with an abandoned attempt RAISE and
     block both erasure routes. `trg_checkout_sessions_drop_attempt_records`
     (BEFORE DELETE, row, new SECURITY DEFINER function
     `checkout_session_drop_attempt_records`) therefore deletes the session's
     **order-less** records first: exactly the rows the cascade deleted
     before. Being a trigger on the session table, it covers the cascaded
     delete as well as the explicit one.
   - `anonymize_account_data` detaches the records of retained orders before
     deleting the sessions and reports `payment_records_detached`. Three
     anchored substitutions on the 20260919120000 body; every existing cleanup
     kept.
   - The surviving rows are not rewritten. They hold amount, currency, status,
     Moyasar ids, card scheme, last four, issuer and the authorisation and
     reference codes (`sanitizeMoyasarPayment`), no name, number or address,
     which is what activity 15 says is kept with the order.
2. **F-DBM-02-001 (high): order numbers no longer wrap.** `lpad(..., 6, '0')`
   truncated, so 1 000 000 to 1 000 009 all produced `SM-YYYY-100000`, and
   `place_order`'s unique-violation handler turned the collision into an
   all-NULL row. The pad is now `greatest(6, length(v))`: every value below
   1 000 000 gives the same string as before, and the number grows to seven
   digits and beyond. The Riyadh year expression from `20261006120000` is kept.
3. **F-DBM-17-001 (medium): an over-long item note is refused before
   payment.** The 140-character bound existed only on `order_items`, which the
   card path writes in finalize, after the capture.
   `trg_checkout_sessions_item_note_length` (BEFORE INSERT OR UPDATE OF
   `snapshot`) walks `snapshot->'items'` with `order_item_note_is_acceptable`
   and raises `Item note is too long` (P0001), the `order_items` message. It
   mirrors `trg_checkout_sessions_note_length` (`20260819120000`). An UPDATE
   that leaves the snapshot unchanged passes, so no historical session becomes
   unupdatable.

### What it does not do

- **Records with no order are still deleted with their session**, as before.
  That includes an `initiated` attempt whose invoice may still be payable
  (F-DBM-04-003, the deletion processor's blocker check, an Edge Function
  change) and a payment Moyasar captured that never became an order (a
  finalize that failed, or a session-only duplicate). What should happen to
  those is PG-06's second question and needs an owner decision.
- **`place_order` is not redefined.** Its `exception when unique_violation`
  handler still catches any unique violation and returns an all-NULL row when
  no existing order is found. Narrowing it to the idempotency index is a
  follow-up for the change that owns `place_order`.
- `compute_order_snapshot`, `begin_checkout_session`,
  `finalize_checkout_session` and `insert_order_from_snapshot` are not
  redefined. **MONEY PATH UNTOUCHED**, measured on the chain before and after:
  `place_order` `12b6816d256c29b76edf947ae1a7ea77`, `compute_order_snapshot`
  `22e2d42935459e7bf93abb2941b56325` (`md5(pg_get_functiondef(oid))`). The file
  does not hard-code them, because a sibling change may move them.
- No existing row is changed. No grant changes (`anonymize_account_data` is
  re-stated service_role only; `set_order_number`'s ACL is asserted unchanged).
  **No deploy implied.**

### Pre-images and post-images, measured on the local chain

| Function | Pre-image `md5(prosrc)` | Pre-image content hash | Post-image `md5(prosrc)` | Post-image content hash | Post-image `md5(pg_get_functiondef)` |
| --- | --- | --- | --- | --- | --- |
| `anonymize_account_data` | `c44b5c79be74a548bc756d0d9789ce22` (4 504) | `dd05bddec4a66a659cd22ccd9bcdeb0e` | `9f639ec0b09e5936549a29a5ccc58c28` (5 701) | `629070db1d6585eefd8ea1b84c0e6713` | `39a32120f311e837c40f4e0d6c7f365a` |
| `set_order_number` | `ed203eebfde6c1a5026e39c625e1dc80` (256) | `fde9ae12224a86dacb0f601eb8549179` | `45a4521e26bb8540c93b2bccb6750555` (323) | `0df037abaddf7fcace5951b3650d102e` | `36dc39287a6c265b8a139e6005d1622c` |
| `checkout_session_drop_attempt_records` (new) | — | — | `1734cb4ec748a4b5bb3f32dc83af9df9` (127) | — | `3d4a4349b7345c8e250518fa13386c1e` |
| `enforce_checkout_session_item_notes` (new) | — | — | `17c270d0c13bebb9adcae0c5eb5d43c0` (458) | — | `bda1aec0305198f9f3b214da7f907218` |

The content hash is `md5` of the body with `--` comments and all whitespace
removed. The pre-image guard accepts the exact hash, the content hash, or the
post-image content hash (a re-apply). The pre-image `anonymize_account_data`
hash is the one PG-06 read live on 2026-11-13 (`c44b5c79…`).

### What the file checks

The FK (one, SET NULL, other properties kept), `payment_records_owner_ck`
unchanged, `payment_records_order_id_fkey` unchanged; both triggers bound with
the right timing and events; both new functions closed to `anon` and
`authenticated`; comment-stripped statement-shaped checks on all four bodies
(the detach precedes the session delete, erasure deletes no payment record,
every earlier cleanup is present, no fixed width of 6 remains); both
post-image content hashes; `set_order_number`'s ACL and trigger unchanged; the
detach predicate run read-only against a customer id that cannot exist; and
both new trigger functions **called** on a temporary table of the shape they
read (140 accepted, 141 refused P0001 on insert and on update, the delete
trigger driven through a real DELETE). `set_order_number` is not called,
because calling it draws an order number.

### Validation

- Applied to a clone of the chain at `fe53628` and re-applied as a no-op. The
  existing-data stage (`existing-data.sh`, this file only) applied it onto
  seeded rows: every invariant held, **no existing row changed**.
- **Before, on the base chain:** two customers each paid one card order; erasing
  one by `anonymize_account_data` and the other by deleting the Auth user left
  **0 of 2** paid records while both orders stayed paid. With the sequence at
  999 998, `place_order` returned `SM-2026-999999`, `SM-2026-100000`, then
  all-NULL rows. `begin_checkout_session` accepted a 141-character item note and
  `finalize_checkout_session` then raised `Item note is too long`.
  **After:** 2 of 2 records kept; `SM-2026-1000000`, `-1000001`, `-1000002`;
  the session is refused at creation.
- Paired suite `supabase/tests/payment_records_retention_and_limits_test.sql`,
  13 cases. Run one case at a time on the base chain, A1, A2, A3, B2, B3, C2 and
  C4 fail; A5, B1 and C1 (behaviour that must not change) pass on both.
- All 100 suites against the migrated chain: 98 pass, the 2 quarantined
  (`lazywait_mapping_test.sql`, `lazywait_sync_scheduler_test.sql`) fail as
  before. (`server_input_bounds_test.sql` builds its dblink conninfo from
  `current_user`, so in this sandbox it passes only when run as `postgres`; it
  passes on both chains that way.)
- **Mutation checks**, nine mutants, each applied onto the chain and run
  against the file's own block and, with that block removed, the paired suite:

  | Mutant | Migration's own block | Paired suite |
  | --- | --- | --- |
  | FK back to CASCADE | killed | killed (A1; A2, A3 behaviourally) |
  | attempt-record trigger not created | killed | killed (A1; without A1, A2 raises `payment_records_owner_ck`) |
  | attempt trigger deletes every record of the session | killed | killed (A3) |
  | fixed pad of 6 restored | killed | killed (B2) |
  | pad widened to 7 | killed | killed (B1) |
  | note predicate inverted | killed | killed (fixture refused) |
  | note guard skips every UPDATE | killed | killed (C4) |
  | erasure detach removed | killed | killed (A2) |
  | note trigger not created | killed | killed (A1; without A1, C2) |

### Applying it (owner, §5, named by version)

1. Read-only first. Each must hold, or stop:
   ```sql
   select p.proname, md5(pg_get_functiondef(p.oid))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('place_order', 'begin_session_attempt',
                        'insert_order_from_snapshot', 'admin_set_order_status');
   -- the four pre-images above (a sibling money-path apply moves place_order:
   -- re-derive this file from that body first, never apply over it)
   select count(*) from public.orders o
    where coalesce(o.loyalty_points_redeemed, 0) > 0 and o.status <> 'cancelled'
      and coalesce((select -sum(t.points) from public.loyalty_transactions t
                     where t.order_id = o.id and t.type = 'redeem'), 0)
          <> o.loyalty_points_redeemed;
   -- orders whose column and ledger disagree: after the apply, cancelling one
   -- refunds the LEDGER figure. Review any it finds before applying.
   select count(*) from public.checkout_sessions
    where order_id is null and status in ('pending_payment', 'expired');
   -- open sessions whose points become held the moment this lands
   ```
2. Apply `20261019120000` by name. Never "the outstanding migrations".
3. Afterwards, read-only: the post-image hashes above, `compute_order_snapshot`
   unchanged, `loyalty_redemption_shortfalls` empty, and
   `select public.loyalty_points_reserved(gen_random_uuid())` returns 0.
4. Rollback, if ever wanted: re-create the four pre-image bodies from the files
   named above, then drop `loyalty_points_reserved` and
   `loyalty_redemption_shortfalls` (read the table first: a row in it is a
   finding to keep).
   select p.proname, md5(p.prosrc), length(p.prosrc)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('anonymize_account_data', 'set_order_number');
   -- anonymize_account_data c44b5c79… (4 504), set_order_number ed203eeb… (256),
   -- or the content hashes above for a body stored without comments
   select pg_get_constraintdef(oid) from pg_constraint
    where conname in ('payment_records_checkout_session_id_fkey', 'payment_records_owner_ck');
   select last_value from public.order_number_seq;
   -- was a paid card order's payment record already lost?
   select count(*) filter (where o.total > 0) as paid_card_orders_without_record,
          count(*) filter (where o.total = 0) as zero_total_online_orders
     from public.orders o
    where o.payment_status = 'paid' and o.payment_method = 'online'
      and not exists (select 1 from public.payment_records pr where pr.order_id = o.id);
   ```
   A zero-total online order (a comped customer through the card checkout) is
   created paid with no payment record by design, so only the first count is a
   lost record. A non-zero first count needs reading row by row (and Moyasar's
   own record) before anyone concludes a record was lost.
2. Apply `20261023120000` by name. Never "the outstanding migrations".
3. Afterwards, read-only: the post-image hashes above; the FK reads
   `ON DELETE SET NULL`; both triggers on `checkout_sessions`; the money-path
   pair unchanged; `payment_records` count unchanged.
4. Rollback, if ever wanted: re-add the FK `ON DELETE CASCADE`, drop the two
   triggers and their functions, and re-create the two pre-image bodies
   (section 1 of `20260919120000` and section 3 of `20261006120000`). Nothing
   is lost by rolling back, but erasure then deletes card payment records
   again.

## 74. A card checkout session is reused only for the inputs it was priced on — APPLIED 2026-11-22 (ledger row 127)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

**Applied 2026-11-22 07:15:47 UTC, live version `20261122071547`, on the owner's approval ("apply 20261020120000"), one call.** The stored body matched the post-image pre-computed from the merged file; the new column is nullable and empty; nothing else moved (ledger row 127). **The app half still ships only with the next EAS build.** The sections below are the original write-up and its apply steps, kept as written.

_Renumbered from §71 / ledger row 124 when #512 merged first and took those numbers. Comments inside this file\'s migration and suite that say "MIGRATIONS.md §71" mean this section._

`20261020120000_checkout_session_input_match.sql`. **Written 2026-11-22 on
branch `fix/checkout-session-input-match-20261122`, validated on a local chain,
awaiting owner approval.** Audit finding F-X02-001 (high, verdict confirmed),
fixed on the owner's instruction of 2026-11-22 to fix the high findings first.
Section 74 and row 127 follow §70 / row 123 on the default branch at
`fe53628`; sibling fix branches were written the same day and may need these
numbers moved at merge.

sha256 `4df49c5593d20b6fd8f2dcbc5410b373b6d7c8ff7b26d51f484a05d1abff101b`, 477 lines / 25 520 bytes.
**Re-hash the MERGED copy before applying**, per §15. It carries no `\u`
escape. The new body keeps the comment lines the 20260826110000 body had, so an
apply that trims comments for transport stores a different `prosrc` from the
repository's; compare by the post-image below only for an untrimmed apply.

### What it changes

- **`checkout_sessions.input_fingerprint`** (text, nullable): sha256 over the
  branch, order type, items, address, coupon, notes and points of the call,
  with a version tag. Rows written before the file have NULL and match nothing.
- **`begin_checkout_session`**, derived from `20260826110000` (live chain body
  byte-identical to that file). An unknown or NULL branch is refused before
  the lookup, with `compute_order_snapshot`'s sentence. The lookup locks the
  row and reuses it only when the fingerprint matches. Otherwise a settled
  session raises `checkout_session_mismatch: order_placed`; a
  `pending_payment` session whose every attempt is dead is set to `expired`
  and a new session is priced under the same key; any other raises
  `checkout_session_mismatch: payment_open`. Both are P0001 with a DETAIL.
  **Dead** means `failed` with `invoice_canceled`, or `failed` with no invoice
  and no charge reference. An expired invoice is not dead: a slow 3-D Secure
  payment can still settle on it. `expired`, never `cancelled`, because
  `finalize_checkout_session` still accepts an expired session, so money that
  did settle still becomes an order; `guard_address_delete_live_checkout`
  treats `expired` like `pending_payment` for the same reason.
- Grants re-stated as `20260712170000` left them: `from public, anon`, execute
  to `authenticated`.

### What it does not do

- No other function is redefined. `begin_session_attempt`, `place_order`,
  `insert_order_from_snapshot`, `finalize_checkout_session` and
  `compute_order_snapshot` are read into a session setting at the top of the
  file and asserted unmoved at the end (`md5(pg_get_functiondef)`). On the
  local chain the money-path pair is `12b6816d256c29b76edf947ae1a7ea77` /
  `22e2d42935459e7bf93abb2941b56325` before and after.
- No row written, no Edge Function changed. **No deploy implied.**
- It cannot fix an installed build's **resume** path: that build reopens a
  saved checkout without calling `begin_checkout_session`. The app half
  (`PAYMENTS.md` §4, "A checkout whose order details changed") does, and ships
  in an EAS build.

### Pre-image and post-image, measured on the local chain

| | `md5(prosrc)` (length) | `md5(pg_get_functiondef)` |
| --- | --- | --- |
| pre-image (`20260826110000`) | `1cc3338fa22994e7483a90d8b3f64e49` (6 408) | `11931d256328894ba4e935f1bb800f5d` |
| post-image | `bb7292aa64d8ac6d7c3a11b30a477b30` (9 228) | `5e274a8d2e8be25af9343f41b80df177` |

### What the file checks

Exactly one overload; SECURITY DEFINER and `search_path=public`; the column;
21 statement-shaped clauses read from the comment-stripped body (every
fingerprint field, the comparison, the lock, both refusals in order, the
attempt guard and both halves of the dead predicate, the retirement as
`expired`, the branch check, the payment gate and the zero-total call); exactly
two `return v_existing`; no `'cancelled'` literal; `anon` cannot and
`authenticated` can execute. It then **calls** the function twice as a caller
who owns nothing: an unknown branch must answer P0001 *The selected branch is
not available*, and an existing branch with a fresh key must stop at the
payment gate or at pricing rather than on an unresolved name. Neither writes a
row. Last, the five pre-images.

### Validation

- Reproduction (before / after), on clones of the local chain at `fe53628`:
  same key, pickup 64.00 then delivery + address + `SEEDFIX10` returned the
  **same** pickup session at 64.00, and an unknown branch also returned it;
  after the file the second call returns a new delivery session at 69.00
  (fee 15.00, discount 10.00), the first is `expired`, and the unknown branch
  is refused.
- Paired suite `supabase/tests/checkout_session_input_match_test.sql`, 10
  cases, as `authenticated` with the attempt and finalize steps as
  `service_role`: identical retry; each of the seven inputs changed alone; the
  verdict's end-to-end run (cancelled invoice, then delivery is invoiced and
  finalized as a delivery order with the coupon); seven attempt shapes that
  must refuse; two dead attempts that must not; the retired session refuses a
  new attempt, releases its points and still finalizes a late capture; settled
  returned or refused; unknown and NULL branch, also over an open attempt and
  with payment off; a NULL-fingerprint row; per-customer keys and grants. It
  fails on the base chain.
- Related suites on a chain with the file, each also on the base chain, all
  pass on both: `account_deletion_lock`, `advisor_fixes`,
  `cancelled_orders_guard`, `checkout_preview_parity`,
  `checkout_session_address_fk`, `comp_members`, `export_my_data`,
  `loyalty_earn_snapshot_path`, `moyasar_begin_attempt`, `order_note_length`,
  `rls_initplan_live_board_order_year`. All 100 suites on the migrated chain:
  97 pass, the 2 quarantined fail as listed, and `server_input_bounds` fails
  only at its dblink case for want of a second connection in this sandbox,
  identically on the base chain. The file re-applies as a no-op.
- **Mutation checks**, eight mutants of the function, each applied without the
  verification block and run against the suite, then applied whole:

  | Mutant | Paired suite | File's own block |
  | --- | --- | --- |
  | reuse whatever the fingerprint | killed (CASE 2) | killed |
  | attempt guard removed | killed (CASE 4) | killed |
  | any `failed` attempt counts as dead | killed (CASE 4) | killed |
  | retired as `cancelled` | killed (CASE 2) | killed |
  | branch check removed | killed (CASE 8) | killed |
  | notes left out of the fingerprint | killed (CASE 2) | killed |
  | settled session not refused | killed (CASE 7) | killed |
  | cancelled invoice not counted as dead | killed (CASE 3) | killed |

### Applying it (owner, §5, named by version)

1. Read-only first. Each must hold, or stop:
   ```sql
   select p.proname, md5(pg_get_functiondef(p.oid))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('place_order', 'begin_session_attempt',
                        'insert_order_from_snapshot', 'admin_set_order_status');
   -- the four pre-images above (a sibling money-path apply moves place_order:
   -- re-derive this file from that body first, never apply over it)
   select count(*) from public.orders o
    where coalesce(o.loyalty_points_redeemed, 0) > 0 and o.status <> 'cancelled'
      and coalesce((select -sum(t.points) from public.loyalty_transactions t
                     where t.order_id = o.id and t.type = 'redeem'), 0)
          <> o.loyalty_points_redeemed;
   -- orders whose column and ledger disagree: after the apply, cancelling one
   -- refunds the LEDGER figure. Review any it finds before applying.
   select count(*) from public.checkout_sessions
    where order_id is null and status in ('pending_payment', 'expired');
   -- open sessions whose points become held the moment this lands
   ```
2. Apply `20261019120000` by name. Never "the outstanding migrations".
3. Afterwards, read-only: the post-image hashes above, `compute_order_snapshot`
   unchanged, `loyalty_redemption_shortfalls` empty, and
   `select public.loyalty_points_reserved(gen_random_uuid())` returns 0.
4. Rollback, if ever wanted: re-create the four pre-image bodies from the files
   named above, then drop `loyalty_points_reserved` and
   `loyalty_redemption_shortfalls` (read the table first: a row in it is a
   finding to keep).
   select md5(prosrc), length(prosrc) from pg_proc where proname = 'begin_checkout_session';
   -- 1cc3338fa22994e7483a90d8b3f64e49 (6 408), or that body trimmed of comments
   select count(*) from public.checkout_sessions
    where status = 'pending_payment' and expires_at > now();
   -- live sessions; each will match nothing after the apply (NULL fingerprint)
   select online_payment_enabled from public.app_settings where id = true;
   ```
2. Apply `20261020120000` by name, never "the outstanding migrations".
3. Afterwards, read-only: the post-image above (untrimmed apply), the column
   present, `has_function_privilege('anon', …)` false, the money-path pair
   unchanged, `checkout_sessions` unchanged in count.
4. The app half reaches customers only in the next EAS build. Either may go
   first (`PAYMENTS.md` §4).
5. Rollback, if ever wanted: re-create the `20260826110000` body. The column
   can stay; nothing else reads it.

## 75. The POS and refunds stop contradicting each other — APPLIED 2026-11-22 (ledger row 128)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

**Applied 2026-11-22 06:49:37 UTC, live version `20261122064937`, on the owner's approval ("apply 20261022120000"), one call.** All five stored bodies matched the hashes pre-computed from the merged file; the guard trigger is enabled; no refund was pending on any order, so nothing was held back (ledger row 128). The sections below are the original write-up and its apply steps, kept as written.

_Renumbered from §71 / ledger row 124 when #512 merged first and took those numbers. Comments inside this file\'s migration and suite that say "MIGRATIONS.md §71" mean this section._

`20261022120000_pos_resend_refund_guards.sql`. **Written 2026-11-22 on branch
`fix/pos-resend-refund-guards-20261122`, validated on a local chain, awaiting
owner approval.** The owner's instruction of 2026-11-22, "pause the audit and
fix the high findings first". It fixes three high findings of the 2026-11-19
audit, each confirmed by an independent re-check: **F-X04-001** (a Resend or
admin Retry after a POS 4xx sends a second kitchen ticket for an order staff
have already moved on), **F-X03-002** (an admin Retry sends an order to the
kitchen after its refund was enrolled or paid out) and **F-X04-002** (the
POS-failure refund is enrolled whatever the order's progress, staff can
deliver an order whose refund is pending, and the worker is then handed it).
Version `20261022120000` sorts after every file on the default branch at
`fe53628`. **Section and ledger numbers 71 / 124 are the next free ones at
`fe53628`; other fixes written the same day may claim them too, so renumber at
merge if they collide.**

sha256 `21229514999b952483e0b124109f927b6279b9005194816d712adba109bf01bd`, 890 lines / 49 914 bytes.
**Re-hash the MERGED copy before applying**, per §15. It carries no `\u`
escape, and none of its five new bodies carries a whole-line comment, so an
apply that trims comments for transport stores exactly the repository bodies.

**F-X04-002 is reachable today wherever card payment takes real orders:** the
refund job has been on since 2026-11-19 (`PAYMENTS.md` §6), so a paid card
order that the branch fulfils by hand during a POS failure is refunded in full
on the job's next run.

### It depends on four earlier files, and refuses to apply without them

`requeue_lazywait_order` and `begin_lazywait_create_attempt` are derived from
`20261015120000` (§67), `claim_order_refund` from `20261016120000`,
`request_customer_pos_resend` from `20261012120000` (§64), and the new
trigger runs after the enrolment rule of `20261018120000` (§70). **Apply those
first, each by version.** The precondition block reads each replaced body's
`md5(prosrc)` and refuses unless it is the body this file was derived from (or
that body with its whole-line comments removed, or this file's own on a
re-apply), and it refuses unless `set_order_refund_enrollment` is the
`20261018120000` body.

### What it changes

- **`begin_lazywait_create_attempt`**, the last check before the Create Order
  POST, refuses two more shapes at the place and in the way it refuses a
  cancelled order (§67): parked `blocked` in the same locked statement, one
  `skipped` sync-log row, no notification, no marker.
  - any refund lifecycle (`pending`, `processing`, `refunded`, `failed`):
    answer `refund_started`, reason `refund_started`, last error
    `refund_started_before_send`;
  - status `ready`, `out_for_delivery` or `delivered`: answer
    `order_progressed`, reason `order_progressed`, last error
    `order_progressed_before_send`.

  `preparing` is still sent, on purpose: an unpaid card order an administrator
  advanced reaches its first send only when the payment lands, and that first
  ticket is the one the kitchen and the POS books need. **`lazywait-sync` is
  unchanged** and treats both answers as "not ready";
  `_shared/lazywaitCancelledGate.test.ts` now drives the real handler with each.
- **`request_customer_pos_resend`**: an otherwise eligible order whose status
  has left `received` gets outcome `unavailable`, reason `order_in_progress`,
  message "The branch already has this order, so it was not sent again.", one
  `skipped` log row (`resend_rejected_order_in_progress`) and nothing else. The
  check sits after the eligibility refusal, so every existing refusal keeps its
  answer; a refund was already refused there (`refund_in_progress`).
- **`requeue_lazywait_order`** (the admin Retry), after the eligibility refusal
  and before the update: P0001 `refund_in_progress: …` for any refund
  lifecycle, then P0001 `order_in_progress: This order is already <status>. …`
  for any status but `received`. The console shows a refused Retry's message as
  it is (`LazywaitPanel.test.tsx` pins both).
- **`claim_order_refund`** takes a refund only while its order is `received` or
  `cancelled`, in the candidate scan and again under the lock. Those are the
  two statuses a refund is opened in, and with the trigger below the only two
  an order with a live refund can reach, so for every refund this file lets
  exist the filter changes nothing. It stops a refund **already** open on a
  fulfilled order from being paid out; such a refund stays `pending`, untouched,
  for a person to resolve.
- **New trigger `set_orders_refund_progress_guard`** (BEFORE INSERT OR UPDATE
  on `orders`, function `guard_order_progress_refund()`, invoker rights,
  EXECUTE revoked from `public`, `anon` and `authenticated`). Its name sorts
  after `set_orders_refund_enrollment`, so it sees that trigger's decision. On
  UPDATE:
  - when the row arrives `pending` from `none`, its status is neither
    `received` nor `cancelled`, and `order_refund_due(...)` holds, it puts
    `refund_state` and `refund_required_at` back. `open_order_refund_record` is
    an AFTER trigger, so no refund row is written;
  - any status change other than to `cancelled` while `refund_state` is
    `pending`, `processing` or `refunded` raises P0001
    `refund_in_progress: This order's payment is being refunded to the
    customer, so it cannot be moved to <status>. Cancel the order instead.`
    `admin_set_order_status` updates the row, so the console's "Save failed"
    banner shows that sentence and the console rolls the row back
    (`AppContext.updateOrderStatus`). No console code changed.

### Why these status sets

From the order state machine (audit record X04 §1): `received → preparing |
cancelled`, `preparing → ready | cancelled`, `ready → out_for_delivery |
delivered | cancelled`, `out_for_delivery → delivered | cancelled`;
`delivered` and `cancelled` are terminal. `admin_set_order_status` is the only
writer of `status`, so every move off `received` other than cancelling is a
person saying the branch is fulfilling the order.

- **Resend and Retry refuse every status but `received`.** They only ever act
  after a failure, and a failed order that staff have moved on is one the
  branch is making by hand.
- **The POS-failure refund is enrolled only while `received`.** Nothing paid is
  stranded by that: every progressed status except `delivered` can still be
  cancelled, and cancelling a paid card order opens the cancellation refund
  (§70; the paired suite's CASE 6 proves it for a `preparing` order). A
  delivered order is never refunded automatically: the customer has the food.
- **A live or completed refund blocks every forward move, not only
  `delivered`.** With the enrolment rule above, such a refund exists only on a
  received order, so a forward move would start the kitchen on food whose
  money is going back. Cancelling stays open, and is the exit. **`failed` does
  not block:** `finalize_order_refund` writes it only for a refund the worker
  has stopped (`order_refunds` `failed` is terminal and nothing re-arms it), so
  no money moves after a delivery, and the claim filter would stop one that was
  re-armed by hand.

### What it does not do

- It does not redefine `admin_set_order_status` (another change owns it),
  `set_order_refund_enrollment`, `order_refund_due`, the eligibility helpers,
  `lazywait_requeue_eligibility` or its console mirror, either claim,
  `place_order`, `insert_order_from_snapshot` or `open_order_refund_record`.
  `set_order_refund_enrollment` would be the more direct place for the
  enrolment rule (`new.status <> 'cancelled'` becoming `= 'received'`); it was
  outside this change's remit, so the rule sits in a trigger that runs after it.
- **Cash orders** are unaffected: no refund rule applies to them, and the gate,
  Resend and Retry act on them exactly as before while `received`.
- No row written. A refund already pending on a progressed order stays pending
  (count them before applying with the query below; how many exist depends on
  whether card payment has taken real orders, which this change did not read).
- **The customer receipt still offers Resend** on an order refused here: the
  app derives its state from the POS columns, which do not change. The tap is
  now answered `unavailable` with reason `order_in_progress`, the screen
  refreshes and nothing is sent. Telling the customer why is an app change with
  new EN/AR copy and an EAS build, not part of this file.
- No deploy implied. **MONEY PATH UNTOUCHED**: neither `place_order` nor
  `compute_order_snapshot` is redefined, and the file asserts that neither body
  changed during its run (not against a fixed hash, since another change may
  move them).

### Pre-images and post-images, measured on the local chain at `fe53628`

| Function | Pre-image `md5(prosrc)` | Same, whole-line comments removed | Post-image `md5(prosrc)` | Post-image `md5(pg_get_functiondef)` |
| --- | --- | --- | --- | --- |
| `request_customer_pos_resend` | `c4a21ddb872b79098d369f8d5cb39934` (3 637) | `2051aafdde9384c05b07d0f6d44675ca` (3 405) | `6a1bc2bec2f98c0180d508c36b65f016` (4 212) | `9522304dccaacafba7260eeb8a37eb2b` |
| `begin_lazywait_create_attempt` | `365fcc1b8d82a95eac196076740bd957` (1 854) | same, no comment lines | `73b44b2c590aedcf546f0bac7af3061e` (3 144) | `b957746d5d9149409e68ac99a6e193b3` |
| `requeue_lazywait_order` | `5b83a99cb110ec14bb99deb2c839e0fc` (2 062) | same, no comment lines | `3cf675f31f078369b46cc064a41c6e58` (2 627) | `daa087971b0bf0ca30847d25cead423d` |
| `claim_order_refund` | `a97954d897596a3c052888e8ef9689d5` (2 627) | `df42bb949390fec8aa1a0631dca5071d` (1 409) | `782e584cc08d59ddfd621204d35b507f` (1 731) | `ef8da735db43a2dbe84192437a8d5905` |
| `guard_order_progress_refund` (new) | — | — | `6f1511e51a489522f060c2401eaec35d` (1 039) | `bfde962b8c4050d7a56b23baf3fab17f` |

### What the file checks

Outcomes first, in a sub-transaction aborted by a final `raise`, with explicit
order numbers so no `SM-` number is drawn: the gate in each of the five
non-cancelled statuses and with a refund pending (answers, park shape, one log
row each, no notification); a paid card order failing at the POS with the
budget spent while `received` (enrolled, one refund row) and while `ready`
(not enrolled, no row); a forward move with a refund pending, a delivery with a
refund pending and a forward move of a refunded order (each P0001
`refund_in_progress`), and cancelling one (allowed); `claim_order_refund` with
**every other refund excluded, so no real refund is touched**, handing out the
received order's refund and not the delivered one's; the Retry and Resend as
far as their gates (42501, 28000). The rollback is proven. Then the
comment-stripped text of the Resend, the Retry and the claim (each refusal
between the eligibility refusal and the update; the claim filter present
twice), the trigger (enabled, row-level, BEFORE, after the enrolment), grants,
and the money path.

### Validation

- Local chain at `fe53628` (`sma_chain_template`), each suite on its own clone
  with this file applied: **100 suites, 97 passed**. The three that did not:
  `lazywait_mapping_test` and `lazywait_sync_scheduler_test` (quarantined in
  `known-failing.txt`) and `server_input_bounds_test`, whose dblink case could
  not authenticate in this environment and fails identically without this file.
  The file applies, re-applies as a no-op, and applies inside one transaction;
  with an older `requeue_lazywait_order` its precondition refuses.
- Paired suite `supabase/tests/pos_resend_refund_guards_test.sql`, 10 cases,
  driven through `place_customer_order`, the worker's claim, gate and
  `record_lazywait_sync`, `admin_set_order_status`, the Resend, the Retry and
  the refund claim and finalize, every trigger on. **On the base chain CASES 1,
  2, 4, 5, 6, 7, 8 and 10 fail** (the guard cases); CASES 3 and 9 (a failed
  received cash order is still resent and retried; a cash order end to end)
  pass on both.
- **Four existing assertions pinned the behaviour the findings call defects,
  and were changed deliberately**, each with a comment citing this file:
  `cancelled_orders_guard_test.sql` CASE 2 (a Resend accepted in every
  non-cancelled status) and CASE 7's last loop (the POS-failure refund enrolled
  in every non-cancelled status); `cancelled_order_followups_test.sql` CASE 2
  (the gate sending in every non-cancelled status) and CASE 7 (the Retry
  re-queuing in every non-cancelled status). Each now pins the new rule.
- **Mutation checks**, thirteen mutants, each applied once with the file's own
  block and once without it (to test the suite alone):

  | Mutant | File's own block | Paired suite |
  | --- | --- | --- |
  | gate: `order_progressed` refusal removed | killed | killed (CASE 5) |
  | gate: `refund_started` refusal removed | killed | killed (CASE 5) |
  | gate: progressed set narrowed to `delivered` | killed | killed (CASE 5) |
  | Resend: `order_in_progress` refusal removed | killed (text) | killed (CASE 1) |
  | Retry: refund check removed | killed (text) | killed (CASE 4) |
  | Retry: status check inverted | killed (text) | killed (CASE 2) |
  | claim: status filter removed (scan and lock) | killed | killed (CASE 8) |
  | claim: `delivered` admitted | killed | killed (CASE 8) |
  | trigger: enrolment undo removed | killed | killed (CASE 6) |
  | trigger: undo only for `delivered` | killed | killed (CASE 6) |
  | trigger: `refunded` no longer blocks | killed | killed (CASE 7) |
  | trigger: cancelling also blocked | killed | killed (CASE 6) |
  | claim: scan filter removed, lock re-check kept | killed (text) | **survived** |

  The last mutant survives every outcome test because the re-check under the
  lock already refuses the candidate and the scan moves on. The scan filter is
  kept so the 50-candidate window is not filled by refunds that can never be
  claimed, and is pinned by the text check.

### Applying it (owner, §5, named by version)

1. Read-only first. Each must hold, or stop:
   ```sql
   select p.proname, md5(pg_get_functiondef(p.oid))
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('place_order', 'begin_session_attempt',
                        'insert_order_from_snapshot', 'admin_set_order_status');
   -- the four pre-images above (a sibling money-path apply moves place_order:
   -- re-derive this file from that body first, never apply over it)
   select count(*) from public.orders o
    where coalesce(o.loyalty_points_redeemed, 0) > 0 and o.status <> 'cancelled'
      and coalesce((select -sum(t.points) from public.loyalty_transactions t
                     where t.order_id = o.id and t.type = 'redeem'), 0)
          <> o.loyalty_points_redeemed;
   -- orders whose column and ledger disagree: after the apply, cancelling one
   -- refunds the LEDGER figure. Review any it finds before applying.
   select count(*) from public.checkout_sessions
    where order_id is null and status in ('pending_payment', 'expired');
   -- open sessions whose points become held the moment this lands
   ```
2. Apply `20261019120000` by name. Never "the outstanding migrations".
3. Afterwards, read-only: the post-image hashes above, `compute_order_snapshot`
   unchanged, `loyalty_redemption_shortfalls` empty, and
   `select public.loyalty_points_reserved(gen_random_uuid())` returns 0.
4. Rollback, if ever wanted: re-create the four pre-image bodies from the files
   named above, then drop `loyalty_points_reserved` and
   `loyalty_redemption_shortfalls` (read the table first: a row in it is a
   finding to keep).
   select p.proname, md5(p.prosrc), length(p.prosrc)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('request_customer_pos_resend', 'begin_lazywait_create_attempt',
                        'requeue_lazywait_order', 'claim_order_refund');
   -- one of the pre-image values in the table above, for each
   select count(*) from supabase_migrations.schema_migrations
    where name in ('cancelled_orders_guard', 'cancelled_order_followups',
                   'refund_retry_backoff', 'refund_cancelled_paid_orders');
   -- 4: every dependency applied
   select o.status, o.refund_state, count(*) from public.orders o
    where o.status not in ('received', 'cancelled') and o.refund_state <> 'none'
    group by 1, 2;
   -- refunds already open on an order the branch went on with; this file
   -- leaves them pending and the worker stops taking them
   ```
2. Apply `20261022120000` by name. Never "the outstanding migrations".
3. Afterwards, read-only: the post-image hashes above; the trigger
   `set_orders_refund_progress_guard` present and enabled; the money-path pair
   unchanged; no `VERIFY-20261022120000-` order or branch survived;
   `order_refunds` unchanged in count.
4. Rollback, if ever wanted: drop the trigger and its function, and re-create
   the four pre-image bodies (sections 1 and 2 of `20261015120000`, section 1
   of `20261012120000`, section 2 of `20261016120000`). No data is lost.

## 76. A cash retry is answered only for its own inputs; a card retry waits for an open payment — APPLIED 2026-11-24 (ledger row 129)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

**Applied 2026-11-24 06:11:10 UTC, live version `20261124061110`, on the owner's approval ("apply 20261024120000"), one call.** Merged first in #528 as `860418f` (tree identical to the reviewed head `f123f1b`); the apply waited for the merge, because the instruction arrived while the required checks were still running. The merged file was re-hashed (`27b7e98e…`, 62 268 bytes) and the live pre-images read before anything was sent: `begin_checkout_session` `5e274a8d…` and `place_customer_order` `971aa034…`, both exactly what the file expects. Afterwards the three stored bodies hash to `6bbcfb65…`, `4a0a4acc…` and `f3639416…` (the local-chain values below), the money-path functions are unmoved (`place_order` `7078c7dd…`, `compute_order_snapshot` `22e2d429…`, `insert_order_from_snapshot` `da9e57fe…`), the new table is closed to client roles and empty, and orders (104) and the Moyasar payment row are unchanged. Live history **173 → 174**. No function, app or deploy change follows from it. Full record: ledger row 129. The rest of this section is the pre-apply description, kept as written.

`20261024120000_cash_order_input_match_expired_session_lookup.sql`. **(Pre-apply description.) Written
2026-11-24 on branch `fix/checkout-idempotency-and-expired-session-20261124`,
validated on a local chain, awaiting owner approval.** Audit findings F-D1-001
(cash) and F-D1-003 (card), both medium, from the 2026-11-19 audit's tier B
slice D1. Section 76 and row 129 follow §75 / row 128 on the default branch at
`c1de1f9`; sibling fix branches were written the same day and may need these
numbers moved at merge.

sha256 `27b7e98e878ba57fd6358d1fc9beff86a720959664e4102a42bbb1d433e8377a`, 1 097 lines / 62 268 bytes.
**Re-hash the MERGED copy before applying**, per §15.

### What it changes

- **`checkout_input_fingerprint(...)`**, new, STABLE, executable by
  `service_role` only. The expression 20261020 wrote inline in
  `begin_checkout_session`, moved into one function; the file asserts it equals
  that expression on two probes, so every stored session fingerprint still
  matches, and that each of the seven inputs moves it.
- **`order_input_fingerprints(order_id, fingerprint, created_at)`**, new. One row
  per order `place_customer_order` creates under a key. A side table rather than
  an `orders` column, so no UPDATE fires `orders`' twelve triggers. RLS on, no
  policy, every client privilege revoked, `ON DELETE CASCADE`.
- **`place_customer_order`** (cash). After the per-customer advisory lock it
  already takes, it reads the order holding the key. Same fingerprint: falls
  through and `place_order` replays it (no second ticket, no second redemption).
  Different fingerprint: `checkout_session_mismatch: order_placed` (P0001) with
  the card path's DETAIL and HINT, a sentence every installed build already
  translates (`checkoutAlreadyPlaced`). No fingerprint row (an order placed
  before this file): replayed as before. A new order is stamped in the same
  transaction; a replayed order never is. `place_order` is not redefined: the
  only caller is this wrapper (`place_order` is `service_role`-only, and
  `order-intake` calls the wrapper as the customer).
- **`begin_checkout_session`** (card). Fingerprint via the shared function. The
  lookup now also finds an `expired`, unconsumed session that has an `initiated`
  attempt inside its own `expires_at`, or an `authorized` one. For the SAME
  inputs it raises `checkout_session_mismatch: payment_open` (an expired session
  is never handed back: `begin_session_attempt` would refuse it); for DIFFERENT
  inputs the existing payment_open rule applies. The scenario is real in code: a
  session lives 30 minutes, an attempt opened inside it up to 60 more, and
  `finalize_checkout_session` accepts `expired`; online payment is on in
  Production (ledger row 127). A failed, cancelled or lapsed attempt holds
  nothing, and the 24-hour grace of `checkout_session_may_still_capture` is NOT
  extended to a customer's retry, so the longest a retry waits is the attempt's
  own window, and abandoning the payment ends it at once.

### What it does not do

- `place_order`, `compute_order_snapshot`, `insert_order_from_snapshot`,
  `finalize_checkout_session`, `begin_session_attempt` and
  `checkout_session_may_still_capture` are read into a session setting at the
  top and asserted unmoved at the end (`md5(pg_get_functiondef)`; on the local
  chain `place_order` `7078c7ddc36eb5eb0f7b0fc86b26dc8d`, `compute_order_snapshot`
  `22e2d42935459e7bf93abb2941b56325`, `insert_order_from_snapshot`
  `da9e57fe5da7ed0d5fc9895a4fb118de`).
- **THE TWO HASHES THAT MOVE:** `begin_checkout_session`
  `5e274a8d2e8be25af9343f41b80df177` -> `6bbcfb658a8573c9bc59e4258738f412`;
  `place_customer_order` `971aa034eaffae72a38c030134aa4615` ->
  `4a0a4acce1357f59b0490acd39b7247e`. Record the live values at apply time.
- Late settlement after an attempt's window, and orders placed before the file
  (no fingerprint), behave as before. No Edge Function, no app code, no deploy.
  `checkoutEarlierPaymentOpen` still says "for different order details", slightly
  off for the same-inputs case.

### Pre-image and post-image, measured on the local chain

| | `md5(prosrc)` | `md5(pg_get_functiondef)` |
| --- | --- | --- |
| `begin_checkout_session` pre (`20261020120000`) | `bb7292aa64d8ac6d7c3a11b30a477b30` | `5e274a8d2e8be25af9343f41b80df177` |
| `begin_checkout_session` post | `ea2b09b6ae8596608b1361171615819b` | `6bbcfb658a8573c9bc59e4258738f412` |
| `place_customer_order` pre (`20261012120000`) | `dc7d0f140c6d987ed46cb6cf0c9fdc59` | `971aa034eaffae72a38c030134aa4615` |
| `place_customer_order` post | `df9738542b901dd4438529019136012e` | `4a0a4acce1357f59b0490acd39b7247e` |
| `checkout_input_fingerprint` | `457454b2b8d2b21314658197e83bda75` | `f3639416f00cad0a518d258fd58537c2` |

The live `begin_checkout_session` pre-image (`bb7292aa…`, `5e274a8d…`) is the one
ledger row 127 recorded live; the live `place_customer_order` must be read before
the apply and compared with the row above. The file refuses to apply over any
other body.

### What the file checks

Cardinality, SECURITY DEFINER, `search_path` and grants of both functions; the
helper's parity with the 20261020 expression and its sensitivity to each input;
the table (RLS on, no policy, no client privilege, cascade); 25 statement-shaped
clauses read from the comment-stripped bodies, including the order of the
compare (after the lock, before the limits) and of the stamp (after
`place_order`, before the projection); and, for each replaced body, that
**reversing this file's edits and normalising comments and whitespace gives the
pre-image's normalised hash** — which is the proof that every other statement is
byte-identical to what ran before. Then both functions are CALLED (unknown
branch; a fresh key through the widened lookup; the wrapper through its new
read as far as the phone rule), and the six unmoved hashes are compared.

### Validated

Local chain of 168 migration files (this one included): applies cleanly and re-applies cleanly. Paired suite
`supabase/tests/cash_order_input_match_test.sql`, 11 cases; against the pre-fix
bodies cases 1, 2, 3, 7, 8 and 9 fail and 4, 10 and 11 (preservation) pass. Eight
mutants of the installed functions, all killed by the suite; four mutants of the
file, all killed by the file's own verification, two of them (an unrelated
changed comparison in each function) only by the reverse-edit hash.

### To apply

1. Re-hash the merged file; read live `place_customer_order` and
   `begin_checkout_session` and compare with the table above.
2. Apply `20261024120000` **by name**, one call. Never "the outstanding
   migrations": name the target by version (CLAUDE.md §8).
3. Read back: both stored bodies, the helper, the table (RLS on, no policy), the
   six unmoved hashes, and that the Moyasar objects and the payment row
   (provider `moyasar`) are unchanged.

## 77. Image and banner-action values are checked at the database; the POS import never replaces an image — APPLIED 2026-11-24 (ledger row 130)

> *Note added 2026-11-26: the status lines and "Applying it" steps below ("written, validated, awaiting owner approval", "still unapplied", "frozen") are as written before the apply and are history; the apply is recorded in the ledger row named in the heading. The position today is the block at the top of §1.*

**Applied 2026-11-24 10:21:05 UTC, live version `20261124102105`, on the owner's approval ("apply 20261124130000"), one call.** Merged first in #536 as `780e5bc` (tree identical to the reviewed head `d891f3e`). The merged file was re-hashed (`eee2bdf0…`, 658 lines / 34 340 bytes) and the live state read before anything was sent: the importer was exactly the pre-image the file expects (`8ccdc8cf…` / 14 816 characters, old overwrite literal present, new one absent), the helper and the three constraints did not exist, and **all three offender counts were zero** (61 products, 2 banners), so the file's own guard had nothing to refuse. Afterwards the stored bodies hash to the values computed from the merged file before sending (helper `bd60fcad…`, importer `fdd36473…`), the three constraints are validated, the grants are as the file states, the money-path pair is unmoved, and no row changed (104 orders, 61 products, 2 banners). Live history **174 → 175**. The SQL sent omitted the header comments outside the function bodies, so those cannot be verified after the fact. No function deploy follows; the app half ships in the next EAS build. Full record: ledger row 130. The rest of this section is the pre-apply description, kept as written.

`20261124130000_catalog_image_url_checks.sql`. **(Pre-apply description.) Written 2026-11-24 on branch
`fix/catalog-image-url-checks-20261124`, validated on a local chain, awaiting
owner approval.** Audit finding F-X10-002 (low), from the cross-cutting input
handling review.

sha256 `eee2bdf06faeca50334d48bd34565cf7187801c25d6d7d3ebe44e75ed5b185fd`, 658 lines / 34,340 bytes.
**Re-hash the MERGED copy before applying**, per §15.

### What the finding said, and what the current code showed

- *`products` and `categories` `image_url`:* **`categories` has no image column**
  (not in `20260707120200_catalog.sql`, and no later migration adds one). Only
  `products.image_url` and `homepage_banners.image_url` exist, so only those are
  constrained.
- *The POS import overwrites an administrator's upload:* **confirmed**, and still
  live in the newest definition (`20260826080000`): `image_url =
  coalesce(nullif(raw->>'photo',''), image_url)` prefers the POS value.
- *The banner tap builds a route from the stored string:* **confirmed**
  (`BannerCarousel.tsx`); fixed in the app, not here.

### What it changes

- **`public.is_https_image_url(text)`**, new, IMMUTABLE, `search_path` pinned
  empty: an https URL of 9 to 2048 characters with a non-empty host, no userinfo,
  no whitespace or control character, no backslash in the host. NULL and `''` are
  false.
- **Three CHECK constraints**, added validated: `products_image_url_safe`
  (NULL, `''` or the helper; the console writes `''` for "no image"),
  `homepage_banners_image_url_safe` (the helper), and
  `homepage_banners_action_value_safe` (NULL, or at most 200 characters, and a
  UUID when `action_type = 'product'`). Hosts are NOT allow-listed: a pasted
  external URL stays legal.
- **`import_lazywait_catalog`** (derived from the `20260826080000` body, two
  statement edits asserted to match once): the POS `photo` fills an image only
  while it is empty (NULL or `''`) and only when the helper accepts it; a new
  product takes a valid photo or none. **Trade-off:** nothing records where an
  image came from, so the rule that is always safe is "never replace"; a later
  photo change in the POS does not reach a product that already has an image.
  Measured 2026-08-27, every cached `photo` was null, so no live row changes.

### Why the constraints are validated, and the apply counts first

The author had no Production read. A NOT VALID constraint is enforced on every
later INSERT and UPDATE of a row (any column) without having looked at the rows
already there, so a legacy row holding a rejected value would make EVERY update
of it fail, including the importer's own deactivation pass, which would abort the
whole import. So section 2 of the file counts the offending rows first and
**raises if there are any**, naming a COUNT per table and no value; the apply is
transactional, so nothing changes. Only then are the constraints added, as a scan
of two small tables. If the owner prefers NOT VALID plus a later `validate
constraint`, add `not valid` to the three statements; the guard stays.

### What does not change

No row is written. No money-path function is touched (the file asserts neither
`place_order` nor `compute_order_snapshot` mentions its objects). Signature,
grants and admin gate of `import_lazywait_catalog` are unchanged. A local
Supabase stack's `http://127.0.0.1` storage URLs are refused by design.

### Delivery

No function deploy. The mobile half, `features/menu/bannerRoute.ts`, makes a
banner tappable only when `action_type = 'product'` and `action_value` is a UUID,
and ships in the next EAS build; before it, behaviour is unchanged and the
database check already stops a bad value being stored.

### Validated

Local chain of 169 migration files (this one included): applies cleanly and
re-applies cleanly; the existing-data stage reports no NOT VALID constraint and no
row changed. Paired suite `supabase/tests/catalog_image_url_checks_test.sql`;
eight mutants (importer prefers the POS photo again, importer insert stores the
raw photo, importer update skips the https test, helper accepts `http`, helper
drops the length cap, the UUID rule dropped from `action_value`, the products
check made `true`, the banner image check weakened), all killed. The file's own
verification (section 5) calls the helper on 18 refused and 6 accepted values and
reads the constraints, the importer body and the grants back.

### To apply (done 2026-11-24, see above)

1. Re-hash the merged file.
2. Apply `20261124130000` **by name**, one call. Never "the outstanding
   migrations": name the target by version (CLAUDE.md §8). If the guard refuses,
   read the named table read-only, fix the rows, and apply again.
3. Read back: the three constraints (`convalidated`), the importer body, the
   money-path hashes unchanged, and the Moyasar objects and payment row unchanged.

## 78. A captured payment holds its checkout key until it is finalized — APPLIED 2026-11-30 (ledger row 131)

`20261201120000_checkout_lookup_captured_attempt.sql`. Audit finding
F-DELTA-04-001 (medium). **Applied 2026-11-30 06:21:14 UTC, live version
`20261130062114`, on the owner's approval naming it by version.** Written the
same day; the section below describes the defect and the change as they were
written, and "To apply" records what was done.

### The defect

`begin_checkout_session` finds the session a retry belongs to. Since
`20261024120000` it also finds an EXPIRED session, but only while one of its
attempts can still be paid: `authorized`, or `initiated` inside
`coalesce(expires_at, created_at + 60 minutes)`. `moyasarVerify.ts` stamps
`provider_ref` onto the attempt BEFORE it calls `finalize_checkout_session`, and
answers `pending` (`finalize_unknown`) when finalize fails, so Moyasar
redelivers. That row is `initiated` with a `provider_ref`: the money is
captured and nothing has become an order. When its window passes the lookup no
longer sees the session, the same key and inputs open a second session and a
second invoice, and a customer who pays both is charged twice and two tickets
reach the kitchen (the audit reproduced `sessions for key = 2`, then orders = 2
and paid payments = 2).

### The change

One disjunct in one statement: the `initiated` arm is
`window not over OR pr.provider_ref is not null`. It is the rule
`loyalty_points_reserved` already applies to the same row. The retry is then
refused with `checkout_session_mismatch: payment_open` (the sentence every
installed build already maps) until finalize consumes the session, after which
it is handed that consumed session as before. A failed or lapsed attempt that
carries NO payment still holds nothing, and a `failed` attempt that carries a
payment id (a recorded duplicate, a decline) still holds nothing.

**Not a shared predicate, deliberately.** The audit suggested one predicate for
this lookup, `loyalty_points_reserved` and `checkout_session_may_still_capture`.
They answer different questions (a retry's key, held points, a catalogue delete
with a 24-hour grace), and redefining the other two for no behavioural gain would
move two more functions at the money path's edge. The drift risk is closed by a
test instead: the suite asserts that `loyalty_points_reserved` and the lookup
agree on every row.

**A residual, stated.** A captured payment that is never finalized keeps its cart
key blocked, so that customer sees the existing "an earlier payment is open"
message on every retry of that cart. That is the safe side (they have paid), and
the ways out already exist (webhook redelivery, the app's payment-verify
resolve-first step, the console's re-verify). A job that finalizes a stuck
captured payment on its own does not exist (audit H03) and is separate work.

### Pre- and post-images

| Function | md5(`pg_get_functiondef`) |
| --- | --- |
| `begin_checkout_session`, before (live per row 129) | `6bbcfb658a8573c9bc59e4258738f412` |
| `begin_checkout_session`, after (local chain) | `f8634751d50d84219efe690287f21413` |
| `place_order`, `compute_order_snapshot`, `insert_order_from_snapshot` (unmoved) | `7078c7dd…`, `22e2d429…`, `da9e57fe…` |

The nine unmoved functions (those three plus `finalize_checkout_session`,
`begin_session_attempt`, `checkout_session_may_still_capture`,
`loyalty_points_reserved`, `place_customer_order`, `checkout_input_fingerprint`)
are read before anything runs and compared after; the file refuses to land if any
moved. The new body, with its one statement edit reversed and comments and
whitespace normalised, hashes to the pre-image's normalised md5
(`517105236ae4b4983eaf468a784855b7`).

### Validated

Local chain of 170 migration files: applies cleanly and re-applies cleanly. Paired
suite `supabase/tests/checkout_captured_attempt_lookup_test.sql`, six cases: the
captured payment holds the key (same inputs, different inputs), the property end
to end (the late payment is finalized, one order and one paid payment, the retry
is handed the consumed session), agreement with `loyalty_points_reserved` on four
row shapes, the rows that must not change, and the key staying per customer.
Case 1 fails against the pre-fix body. Mutants: the rule removed, inverted,
placed outside the `initiated` arm (holds a failed attempt's payment id), made
`true`, and the `authorized` arm dropped; each is killed by the suite AND by the
file's own verification block.

### To apply (done 2026-11-30, see above)

1. Re-hash the merged file; read live that `begin_checkout_session` is one
   overload hashing `6bbcfb65…` and that the nine unmoved functions match.
2. Apply `20261201120000` **by name**, one call. Never "the outstanding
   migrations": name the target by version (CLAUDE.md §8).
3. Read back: `begin_checkout_session` hashes `f8634751…`, the money-path trio is
   unmoved, `anon` cannot execute it and `authenticated` can, orders unchanged.

No function deploy and no app change follow from it.

### Result, read live after the apply

History 175 → 176 (latest `20261130062114`, one row of this name).
`begin_checkout_session`: one overload, `pg_get_functiondef`
`f8634751d50d84219efe690287f21413`, `md5(prosrc)`
`4ed524bebbd4b5221811a3958e77bbb5`, 12 491 characters, equal to the values
computed by applying the same file on the local chain before sending. `anon`
cannot execute it, `authenticated` can. The money-path trio is unchanged, and
the file's own block asserted all nine unmoved functions inside the apply
transaction. 104 orders and 27 checkout sessions, as before: nothing was
written. The new refusal could not be exercised in Production (no
captured-and-unfinalised attempt exists there), so that behaviour rests on the
paired suite.

**The residual stands.** A captured payment that is never finalized keeps its
cart key blocked. Nothing in the repository finalises a stuck captured payment
on its own (audit H03).

## 79. The reconciliation sweep's database half — APPLIED 2026-11-30 (ledger row 132)

`20261202120000_payment_reconcile_sweep.sql`. Audit H03 / F-X09-001. **Applied
2026-11-30 06:56:09 UTC, live version `20261130065609`, on the owner's approval naming
it by version.** Written the same day; the text below describes it as it was written
and "To apply" records what was done. The design and the whole function are in
`docs/PAYMENTS.md` §12 ("Reconciliation sweep"); this section records the migration.

### What it adds

| Object | What |
| --- | --- |
| `claim_payment_reconcile_batch(p_limit, p_mode, p_dry_run)` | The attempts the sweep examines, stamped first then oldest first, at most 20. `p_dry_run` (the default) reads and writes nothing; otherwise it takes the rows with `FOR UPDATE SKIP LOCKED` and touches `last_verified_at`, which is the throttle. `service_role` only |
| `invoke_payment_reconcile_processor()` | The pg_cron driver. Fails closed (returns NULL, sends nothing) unless there is one enabled Moyasar payment row, a non-blank `reconcile_trigger_secret` in its `secret_config` and the project URL in Vault. Sends the secret verbatim in `x-reconcile-secret` with `dry_run:false`. `service_role` only |
| cron job `payment-reconcile-sweep` | `*/5 * * * *`, the bare call, created **inactive** with `cron.alter_job(..., active => false)` and asserted inactive. Turning it on is the owner's step |

### What it does not do

It redefines no existing function, adds no table, column or index (`payment_records`
has 27 rows, read 2026-11-30; an unused index is advisor noise), writes no row, moves no
grant on an existing object, and refunds nothing. Six functions are read before
anything runs and compared after: `place_order`, `compute_order_snapshot`,
`insert_order_from_snapshot`, `begin_checkout_session`, `finalize_checkout_session`
and `invoke_payment_refund_processor`. The money path is untouched.

### Verified

Local chain of 171 migration files applies cleanly; the replay refuses on this file
by design (it will not create a second cron job), like the refund and lazywait
schedulers. Paired suite `supabase/tests/payment_reconcile_sweep_test.sql`, seven
cases: which attempts the claim returns (stamped first; fresh, never-looked-at,
over-a-day-unstamped, duplicate, paid, other-mode, no-invoice and closed attempts are
not), that a dry run writes nothing, the throttle on both claim paths, the live
claim's mode filter and stamped-first when the limit bites, the ceiling of 20, who may
call it (`anon` and `authenticated` are refused on both functions), the driver's
fail-closed cases and exact request, and the inactive job. **15 mutants, each killed**
by the migration's own verification block or the suite. The function half is driven
over fakes in `paymentReconcileSweep.test.ts` (27 cases) with 18 mutants killed.

`server_input_bounds_test.sql` fails on this sandbox when psql runs as `root`
(`dblink` peer authentication) and passes as the `postgres` user; it is unrelated.

### To apply (done 2026-11-30, see above)

1. Re-hash the merged file (sha256 `cce4f4745f9d17e16e7c9ac44d717a7ef431b9d58be419157b9aa8cb9a8e4a14`). Read live: no function and no cron job of
   these names; history count and latest version; the money-path hashes.
2. Apply `20261202120000` **by name**, one call. Never "the outstanding migrations".
3. Read back: one overload and `service_role`-only on each function; the job exists
   once and `active` is false; the six hashes unchanged; no row changed; **the job is
   still inactive**.

Applying it deploys and activates nothing. The rest is `docs/OWNER_ACTIONS.md` §67.

### Result, read live after the apply

History 176 → 177 (latest `20261130065609`, one row of this name). One overload of
each function, both `SECURITY DEFINER`; `anon` and `authenticated` cannot execute
either and `service_role` can. The stored bodies equal hashes computed from the merged
file (`claim_payment_reconcile_batch` `7bb4b9f524652d1aa813fca8debaee7e` / 2 796
characters; `invoke_payment_reconcile_processor` `8ea32f83a34e6f7fcaafb7ad44bd5db2` /
2 227). The job `payment-reconcile-sweep` exists once, `*/5 * * * *`, the bare call,
`active = false`. `place_order` `7078c7dd…`, `compute_order_snapshot` `22e2d429…`,
`insert_order_from_snapshot` `da9e57fe…`, `begin_checkout_session` `f8634751…`,
`finalize_checkout_session` `61500394…` and `invoke_payment_refund_processor`
`2920cd9b…` are as before. No row was written (27 payment records, 104 orders, 27
checkout sessions); the refund job is still active; `reconcile_trigger_secret` did not
exist at the apply (it was generated later, 07:17:10 UTC).

**What is and is not live.** The database half is applied and inert. The function was
deployed afterwards (2026-11-30 07:08:38 UTC, version 1, bundle read back
byte-identical), and the secret was set later that morning (07:17:10 UTC), so it refuses
a caller without it with 401. One manual dry run (07:24:45 UTC) called it read-only and
claimed 0 attempts, because the only candidate is an unstamped attempt older than 24
hours, which the claim skips by design. The live reads above did not exercise a live claim or the driver
(a live claim writes `last_verified_at`; the driver would POST); the paired suite did,
on the local chain.

**Activated 2026-11-30 07:36:45 UTC** (the owner's word "activate the reconcile cron
job"): the job reads active. Its first live tick, 07:40:00 UTC, `succeeded`, and the
driver's request answered **200** with `dry_run: false` and every count at 0: nothing
was claimed, because the only candidate is an unstamped attempt older than 24 hours.
Nothing changed (27 payment records, 104 orders, 140 sync-log rows, the latest
`last_verified_at` unchanged, no flag row). The first live claim of a real attempt is
still to come, and with it the first run of the Moyasar fetch and the confirm, flag
and close paths.

## 80. Staff authority needs the authenticator another administrator confirmed — APPLIED 2026-12-02 (ledger row 133)

`20261203120000_staff_mfa_pinned_factor`. Audit H01 / F-X05-002, item 5. Owner decision 2026-12-01: "require TOTP for admin and accountant".

### The defect

`is_admin()` and `is_staff()` were `role AND aal2`. AAL2 goes to whoever completes a TOTP challenge, and Supabase Auth lets a password-only (AAL1) session enrol a first factor. So the first person to sign in to an admin or accountant account without a factor chose its authenticator, and with it full authority.

### The change

- **`staff_mfa_pins`** records, per admin or accountant, the one TOTP factor an administrator confirmed. **`staff_mfa_pin_audit`** records each confirmation and clearing. Both have RLS on and are closed to client roles. `staff_mfa_pins.pinned_by` has a covering index, which `20261017120000_advisor_fixes` requires of every foreign key in `public`.
- **`staff_factor_pinned_for(uuid)`** (definer, not client-callable) is true when the user is pinned, the pinned factor is still verified TOTP, and **no other verified factor** exists on the account. **`staff_factor_pinned()`** applies it to the caller.
- **`is_admin()` and `is_staff()`** each gain `and public.staff_factor_pinned()`.
- **`admin_pin_staff_factor(uuid, text)`** lets a confirmed admin at AAL2 confirm a colleague. It refuses:
  - the caller themselves;
  - a target who is not an admin or accountant;
  - a target that does not hold exactly one verified TOTP factor;
  - a reason under 3 or over 500 characters.
- **`staff_mfa_status()`** answers, for the caller only, which role they hold, whether they are pinned, and how many verified factors they have. The console uses it.
- **`admin_list_staff()`** keeps the same signature and gate, and adds `mfa_confirmed` and `verified_factors` to each row.
- **A trigger on `profiles`** clears the pin when the role leaves admin or accountant.
- **At apply,** every admin or accountant holding exactly one verified TOTP factor is pinned, recorded as `migrated`.
- **Unchanged:** `is_branch_operator()`, `is_call_center()`, `is_ops_operator()`, and the money path; `place_order` and `compute_order_snapshot` are not redefined.

### Fingerprint

sha256 `5ac6006703243b6b7a6fdc8c953185dfc676b246212bd5c5c35f474739e4bb17`, 395 lines / 16 546 bytes. Re-hash the MERGED copy before applying.

### Validated

- **Paired suite:** `supabase/tests/staff_mfa_pinned_factor_test.sql`, 39 checks against the real predicate. It covers:
  - the H01 self-enrolment;
  - an attacker adding a second factor;
  - every refusal of the confirm RPC;
  - the demotion trigger;
  - the status RPC;
  - the closed tables.

  13 mutants, all killed.
- **The apply step, on a production-shaped copy:** the admin holding one factor was pinned, while an admin with none and an accountant with two were reported, not pinned. A mutant that skips the pinning is refused by the file's own guard.
- **Harness:** `.github/sql-ci/bootstrap.sql` now models `auth.mfa_factors` with the live columns and enums. `harness.sql` stands `staff_factor_pinned()` in with a `test.factor_pinned` switch that defaults to true, so existing suites see no change. The existing-data smoke (`.github/sql-ci/existing-data.sh`) gives its settling admin one verified TOTP factor and a pin once `staff_mfa_pins` exists, so it settles orders as a confirmed admin rather than through an override. **Corrected 2026-12-02:** that left the stage's fixture loader (`.github/sql-ci/existing-data.sql`) unfixed. Once `20261203120000` was part of the schema "before" a later change, the loader's own admin calls were refused and the report-only stage failed for every later migration PR (first seen on #570's branch). The loader now gives its admin one verified factor and its pin when the pin table exists, and the smoke adds one only when the admin is not already pinned. A second factor would remove the admin's authority.

### Read live before writing (2026-12-01, read-only)

- **Admin:** one account, `b05de808…`, with one verified TOTP factor.
- **Accountants:** none.
- **Branch staff and call centre:** two branch staff and one call-centre account, none with a factor. Their gates do not require AAL2, which is unchanged.

### Applied 2026-12-02

- **Approval:** the owner's word "apply 20261203120000", given after #567 merged as `f6247cc`.
- **Before sending (read-only):** history 177 rows, latest `20261130065609`; no row under this name; `staff_mfa_pins` absent. Still one admin (`b05de808…`) with exactly one verified TOTP factor and no other verified factor; no accountants. The live `is_admin()`/`is_staff()` were `role AND jwt_has_aal2()`, as the file expects, and `admin_list_staff()` had the same signature and gate. The merged copy hashed `5ac60067…`, as recorded above.
- **The apply:** one `apply_migration` call, the merged file sent unchanged. Live version **`20261202045254`**; history **177 → 178**.
- **Read back afterwards:**
  - `staff_mfa_pins` holds one row, for `b05de808…`, with `pinned_by` null (pinned by the migration); `staff_mfa_pin_audit` holds one `migrated` row for the same account.
  - Both `is_admin()` and `is_staff()` carry `staff_factor_pinned()`; none of `is_branch_operator()`, `is_call_center()` or `is_ops_operator()` does.
  - **The admin keeps authority, measured rather than inferred.** Inside a transaction that was rolled back, impersonating that admin at AAL2 as `authenticated`: `is_admin()` true, `is_staff()` true, `staff_mfa_status()` reports `pinned: true` with one verified factor, and `admin_list_staff()` returns one row with `mfa_confirmed: true`.
  - Grants: `authenticated` cannot read `staff_mfa_pins`; `anon` cannot call `staff_mfa_status()`; `authenticated` can call `admin_pin_staff_factor()` (it refuses anyone who is not a confirmed admin).
  - **Money path unmoved:** `place_order` `7078c7dd…` and `compute_order_snapshot` `22e2d429…`, identical before and after.
- **Not observed:** the file's `raise notice` line (`1 of 1 administrator(s) pinned`). The tool does not surface notices; the pin row and the admin's own `is_admin()` answer are the evidence instead. The owner opening the console and changing a setting is the remaining end-to-end check.
- **No deploy followed.** Edge Functions ask Postgres, and the console half shipped with the #567 merge.
- Steps and the break-glass procedure: `docs/OWNER_ACTIONS.md` §68.

## 81. The cron driver reaps the POS queue when it cannot reach the worker — APPLIED 2026-12-02 (ledger row 134)

`20261204120000_lazywait_reap_when_worker_unreachable`. Audit F-DELTA-07-002 (low), item 2's residual.

### The defect

`reap_stale_lazywait_syncs` is also the POS deadline sweep, and its only production caller is the `lazywait-sync` worker. With no integration row, duplicate rows, a blank `sync_trigger_secret`, or a missing `lazywait_sync_project_url` vault secret, **nothing calls the worker**:

- `invoke_lazywait_sync_processor()` records `preflight_failed` and returns before its HTTP request;
- order-intake's kick and the post-payment handoff (`_shared/paymentSync.ts`) skip the call when the secret is blank.

So every queued order waited on "sending to the branch" with no deadline, and the backlog was dead-lettered in one burst on the next good run.

### Why the worker is not the place to fix it

The finding pointed at the worker's early 503. Sweeping there for an unauthenticated caller would open a write path on an internet-reachable function (`verify_jwt = false`), and still sweep nothing, because nobody calls it in that state. The worker's early answers are kept; its comments now say why.

### The change

- **`lazywait_reap_without_worker()`** runs `reap_stale_lazywait_syncs(10, 5)`, the worker's `STALE_SYNC_TIMEOUT_MINUTES` and `MAX_POS_ATTEMPTS`. A failure is caught inside it and returned as `{"error": <sqlstate>}`. `service_role` only.
- **`invoke_lazywait_sync_processor()`** calls it before each of its four preflight `return null;` statements, and nowhere else. Derived from the 20260720120000 body (which is the live body, `md5(prosrc)` `265d4eec…`) by four anchored insertions; post-image `11943483…`, both asserted.
- **Unchanged:** the path that invokes the worker (the worker reaps there, as before), every grant on the driver, the money path.
- **Not done:** sending the customer messages the reaper queues. That is the worker's drain, so while the worker is unreachable the order's state is visible in the app at once and its push follows on the next good run.

### Fingerprint

sha256 `adf8a4d7b6a3e9952ccbbcf5afdf902b31d164c9677bd872260c086c37d8fb34`, 285 lines / 14 418 bytes. Re-hash the MERGED copy before applying.

### Validated

- **Paired suite:** `supabase/tests/lazywait_reap_without_worker_test.sql`, six cases:
  - blank secret, missing project URL and no row each reap: a past-deadline order is dead-lettered with its `pos_failed` message queued, and a stale proven-not-sent claim is requeued;
  - a healthy configuration invokes the worker and does not reap in SQL;
  - a failing reaper is contained and the tick is still recorded;
  - the helper is not client-callable.
- **Mutants:** eight, each killed by both the file's own verification block and the suite. They cover no reap at all, a missing reap on each of the three exercised paths, a reap on the success path, an uncontained helper, a client grant and a wrong attempts constant.
- **Re-runnable:** applied twice in a row onto a copy of the full chain.
- **TypeScript:** `lazywaitReapWithoutWorkerWiring.test.ts` pins the constants against `lazywait.ts`; a mutant changing `MAX_POS_ATTEMPTS` is caught. `lazywaitSweepsWiring.test.ts` now pins the worker's no-secret answers as a decision.

### Read live before writing (2026-12-02, read-only)

- `invoke_lazywait_sync_processor()`: `md5(prosrc)` `265d4eec…`, 6 475 characters, equal to the 20260720120000 body; `EXECUTE` held by `postgres` and `service_role` only.
- `reap_stale_lazywait_syncs(integer, integer)`: present, returns `jsonb`, definer.
- The `lazywait-sync` cron job is active.

### Applied 2026-12-02

- **Approval:** the owner's word "apply 20261204120000", after #570 merged as `0e52a36`.
- **Before (read-only):** history 178 rows, latest `20261202045254`, nothing under this name; the driver at the pre-image `265d4eec…`; the reaper present; `lazywait_reap_without_worker()` absent; one integration row, enabled, trigger secret set; the cron job active; **0 orders** in `pending`, `syncing` or `failed`. The merged copy hashed `adf8a4d7…`, as recorded.
- **Sent:** one `apply_migration` call, the merged file unchanged. Live version **`20261202054024`**; history **178 → 179**.
- **After (read-only):**
  - the driver hashes to the post-image `11943483…`, and the reaper is unchanged (`ef2c0c43…`);
  - the helper cannot be executed by `anon` or `authenticated`, and can by `service_role`; the driver is still `postgres` and `service_role` only;
  - money path unmoved: `place_order` `7078c7dd…`, `compute_order_snapshot` `22e2d429…`;
  - **the first tick after the apply** (05:41:00 UTC, run `194269`) invoked the worker, and pg_net recorded a 200, not timed out. With the secret set, the SQL reap correctly did not run.
- **Not exercised live, by design:** the SQL reap itself. It runs only while the integration is misconfigured, and breaking the live configuration to watch it would leave real orders waiting. The local suite covers it.
- **No deploy followed.** The worker's change is comments only.
