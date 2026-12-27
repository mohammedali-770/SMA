# Lazywait single-branch pickup pilot — runbook

> **HISTORICAL, 2026-08-27.** This runbook records the pickup pilot as it was
> designed and run, when delivery was deliberately blocked at insert. Delivery
> has since gone live (`20260827120000` + `lazywait-sync` v6), so the delivery
> rows below — the enqueue table, checklist item **[C]** "Delivery sync verified
> blocked", and failure drill **3** — describe behaviour that no longer exists
> and are annotated in place. Do not run them as current acceptance criteria; see
> `docs/LAZYWAIT.md` for how delivery behaves now.
>
> **Corrected 2026-11-26 (documentation audit).** The recipes below also
> predate the retry and scheduling changes, and are annotated in place where
> they would mislead: the worker **is** scheduled (a `lazywait-sync` pg_cron job
> exists since `20260720120000`), so §7's `cron.schedule` snippet must not be run;
> there is **no automatic retry** and a 5xx, timeout or dropped connection is
> `confirmation_required`, not `failed`; `supabase db push` is forbidden against
> Production (CLAUDE.md §8); and the GO/NO-GO delivery items are retired. For
> current behaviour read `docs/LAZYWAIT.md`.

A controlled, reversible pilot that syncs **pickup** orders from **one** local
branch (mapped to one Lazywait **test** branch) with **one or two simple
products**. Nothing else is exercised: no delivery, no addons/modifiers, no
`price_id` (pilot-era scope; *corrected 2026-12-10: `price_id` is now sent, see
§3 step 5*), no online-payment update, no cash flow, no loyalty sync. Supabase /
`place_order` stays the source of truth; Lazywait only receives the order.

> **Containment guarantee (read first).** Enabling the integration turns sync on
> for *all* new pickup orders, but the worker can only send an order whose branch
> AND every item are mapped. With just the test branch + its products mapped,
> every other order is **blocked** (`missing_branch_mapping` /
> `missing_item_mapping`) and is **never** sent to the POS. So the "single
> branch" scope is enforced by mapping, not by a per-branch switch. To avoid
> confusing real customers' orders showing as `blocked`, run the pilot on a
> branch that is not taking live orders, or in a staging project.

> **Token safety.** The token used in earlier testing is considered compromised.
> Generate a **fresh** Lazywait API token before the pilot and store it only in
> `integration_settings.secret_config` (server-side). Never commit it, never put
> it in a `VITE_` var, never paste it into the app.

---

## 0. What already exists (no new features needed for the pilot)

| Piece | Name | Notes |
|---|---|---|
| Order creation (SoT) | `place_order` RPC | pickup needs no address; `payment_status='pending'` |
| Enqueue on insert | trigger `set_orders_lazywait_initial_sync` | pickup → `pending` (queued now); delivery → `blocked` (`delivery_schema_unconfirmed`). ~~Delivery half no longer true~~ — since 2026-08-27 delivery also enqueues as `pending`. |
| Catalog pull | Edge fn `lazywait-catalog` | admin-only (`verify_jwt` + `is_admin()`); caches to `lazywait_catalog_items` |
| Mapping RPCs | `set_lazywait_mapping` / `clear_lazywait_mapping` | admin-only; write only id/price-ref columns |
| Readiness | `lazywait_mapping_status()` | staff-only; counts + readiness + `secrets_configured` bool (no token) |
| Sync worker | Edge fn `lazywait-sync` | claims due orders (SKIP LOCKED) → `POST /pos/orders/create` (pickup) → `record_lazywait_sync` |
| Stale recovery | `reap_stale_lazywait_syncs()` | called at the start of every worker run |
| Requeue | `requeue_lazywait_order()` + admin **Retry** button | resets the order to `pending`; does NOT reset the attempt count or the 10-minute deadline, and refuses (`deadline_expired`, `attempt_limit_reached`, `may_have_sent`, `confirmation_required`) rather than resend an order that may be at the POS |
| POS status webhook | Edge fn `lazywait-webhook` | optional for the pilot (push works without it) |
| Admin UI | System → Integrations → **Lazywait POS** card + the **Lazywait POS — Sync Monitor** panel | pull, map, status/readiness, per-order state, Retry |

**Small code fixes required before the pilot: NONE.** Two operational facts to
respect (not code changes):
1. ~~**The worker is not scheduled**~~ **Corrected 2026-11-26: it is.** A
   `lazywait-sync` pg_cron job has run every minute since
   `20260720120000_lazywait_sync_scheduler`; its whole command is
   `select public.invoke_lazywait_sync_processor();` (it reads the project URL
   from the Vault secret `lazywait_sync_project_url` and the trigger secret from
   `integration_settings.secret_config` (`sync_trigger_secret`), never from
   Vault, and records each tick in `lazywait_sync_cron_health`). The first-pilot instruction to trigger it by
   hand (§2.4) still works as a manual extra run. Do **not** add a second
   schedule (§7).
2. **Set secrets & read readiness through the Admin UI** (admin JWT). The
   `upsert_integration_settings` / `lazywait_mapping_status` RPCs are
   `is_admin`/`is_staff`-gated and will raise `42501` in a raw SQL editor
   (no `auth.uid()`); §2 gives the direct-SQL alternatives for ops checks.

---

## 1. Pre-pilot checklist

Critical items are marked **[C]** (a NO-GO if failing). Others are strongly
recommended.

- [ ] **[C]** Lazywait API token **rotated** (fresh token; the leaked one is dead).
- [ ] **[C]** Lazywait secrets configured **server-side** (`integration_settings.secret_config.api_token`, `public_config.client_id`, `public_config.base_url`).
- [ ] **[C]** DB migrations applied (incl. `20260708130000`, `20260708140000`, `20260708150000`) — by the owner-approved workflow in `docs/MIGRATIONS.md`, never `supabase db push` (see §2.1).
- [ ] **[C]** `lazywait-sync` function deployed.
- [ ] **[C]** `lazywait-catalog` function deployed.
- [ ] `lazywait-webhook` function deployed (optional; only needed for POS→app status updates).
- [ ] **[C]** Catalog pulled successfully (a `lazywait_catalog_pulls` row with `status='success'` or `partial`).
- [ ] **[C]** Exactly **one** branch mapped (`branches.lazywait_branch_id` set to the Lazywait **test** branch id).
- [ ] **[C]** One or two **active** test products mapped (`products.lazywait_item_id` set); no other products need mapping for the pilot.
- [ ] **[C]** No missing `lazywait_item_id` on the test products you will order.
- [ ] **[C]** Order type used for the test is **pickup**.
- [ ] ~~**[C]** Delivery sync verified **blocked** (a delivery order shows `lazywait_sync_state='blocked'`, reason `delivery_schema_unconfirmed`, and is NOT sent).~~ **Retired 2026-08-27** — delivery is live and this check would now correctly fail.
- [ ] Admin **Lazywait POS — Sync Monitor** visible and loading (branch mapping, readiness, per-order state).
- [ ] **Retry** button visible on a blocked/failed test order and safe to press.
- [ ] Logs visible: `integration_sync_logs` (per-attempt) and Edge Function logs (Supabase dashboard → Functions → Logs).
- [ ] **[C]** Integration **enabled** flipped ON *after* mapping is verified (§3) and *before* the validating test order (§4) — with only the test branch/products mapped, enabling can only send the mapped test order; everything else still blocks.

---

## 2. Exact Supabase deployment commands

Run from the repo root with the Supabase CLI logged in and linked
(`supabase link --project-ref <PROJECT_REF>`).

### 2.1 Database migrations
> **Corrected 2026-11-26.** This section used to say `supabase db push`.
> **`supabase db push` and `supabase migration repair` are PERMANENTLY FORBIDDEN
> against Production** (CLAUDE.md §8), and an instruction that names no file is
> not an instruction to apply anything. (While the Moyasar payment migration was
> unapplied, a bulk apply would have taken it first; it was applied 2026-11-13,
> `MIGRATIONS.md` ledger row 114, so that is history, not a current warning.)
> Every Production migration is applied by version through
> the owner-approved workflow in `docs/MIGRATIONS.md`; the three Lazywait files
> named here were applied long ago. For a LOCAL database only, apply them from
> `supabase/migrations/`; to read what is applied, use the live
> `supabase_migrations.schema_migrations` read described in `docs/MIGRATIONS.md`.


### 2.2 Edge Functions
> Every Edge Function deploy is an owner-approved action (CLAUDE.md §5);
> follow `docs/DEPLOY.md`.
```bash
supabase functions deploy lazywait-sync lazywait-catalog lazywait-webhook
# (payment-webhook / order-intake unchanged; deploy only if not already live)
```

### 2.3 Secrets / config (server-side; NEVER committed)

**Preferred — Admin UI** (for everything except `sync_trigger_secret`, which the
card **cannot** set: its Lazywait secret fields are `api_token` and
`webhook_secret` only, so the trigger secret is set in SQL, see the merge form
below): sign in as an **admin**, go to System → Integrations → **Lazywait POS**
card, enter:
- `base_url` = `https://apiv2.lazywait.com/v1`  (public) — **the production host is the live POS since 2026-12-27**, see `LAZYWAIT.md` "Which host is live"
- `client_id` = `<CLIENT_ID>`  (public)
- `api_token` = `<ROTATED_API_TOKEN>`  (secret)
- `webhook_secret` = `<WEBHOOK_SECRET>`  (secret; optional for pilot)
- ~~`sync_trigger_secret`~~ — **not a field on the card** (see the lead-in
  above); set it in SQL. It is **REQUIRED**: the `lazywait-sync` worker fails
  closed and returns 503 until it is set, so it is never invocable
  unauthenticated

Leave **Enabled OFF** for now (map first, enable last).

**Alternative — SQL editor (runs as superuser, bypasses the admin-gated RPC):**
> **Corrected 2026-11-26.** The statement below assigns whole objects: it drops
> any other key already in `public_config` or `secret_config`, forces
> `enabled = false` (which switches POS sync **off** on a live system; see §7 for
> what that does to queued orders), and overwrites a stored `webhook_secret`
> with whatever placeholder you leave. To set only the trigger secret on a
> configured row, merge instead and do not touch `enabled`:
> `update public.integration_settings set secret_config = coalesce(secret_config,'{}'::jsonb) || jsonb_build_object('sync_trigger_secret','<SYNC_TRIGGER_SECRET>') where provider_type = 'lazywait';`
> The first-time form follows as written for the pilot.
```sql
update public.integration_settings
   set enabled       = false,   -- flip to true only at GO (§8)
       public_config = jsonb_build_object(
         'base_url','https://apiv2.lazywait.com/v1','client_id','<CLIENT_ID>'),
       secret_config = jsonb_build_object(
         'api_token','<ROTATED_API_TOKEN>',
         'webhook_secret','<WEBHOOK_SECRET>',
         'sync_trigger_secret','<SYNC_TRIGGER_SECRET>')
 where provider_type = 'lazywait';
```
> Do **not** use `select upsert_integration_settings(...)` in the SQL editor — it
> is `is_admin()`-gated and will raise `42501` there (no `auth.uid()`). Use the
> Admin UI or the direct `update` above.

### 2.4 Trigger one manual extra sync run (the worker is also scheduled every minute, §0)
```bash
curl -sS -X POST "https://<PROJECT_REF>.supabase.co/functions/v1/lazywait-sync" \
  -H "Content-Type: application/json" \
  -H "x-sync-secret: <SYNC_TRIGGER_SECRET>" \
  -d '{"limit":5}'
# → {"status":"ok","claimed":N,"synced":N,"retrying":N,"confirmation_required":N,"dead_letter":N,"blocked":N,"skipped":N,"reaped":{...},"notified":...,"targeted":...}
# "status":"disabled" means the integration is not enabled yet (expected pre-GO).
```

> **No Supabase key in either command — corrected 2026-11-09.** Both examples
> used to send `Authorization: Bearer <SUPABASE_ANON_KEY>`. `lazywait-sync` is
> `verify_jwt = false` and authorizes on `x-sync-secret` alone, and the live
> `lazywait-sync` cron job sends no Supabase key at all (measured read-only
> 2026-11-09: none of the 11 `cron.job` commands, none of the 5 `invoke_*`
> wrappers and none of the 7 Vault secrets carries an `Authorization` or
> `apikey`). Embedding the anon key would only have created a call that breaks
> when Supabase retires the legacy keys — `docs/SUPABASE_API_KEYS.md`.

### 2.5 SQL/RPC checks (ops — direct table reads, no admin JWT needed)
```sql
-- mappings in place?
select id, name_en, lazywait_branch_id from public.branches where lazywait_branch_id is not null;
select id, name_en, is_active, lazywait_item_id, lazywait_price_id
  from public.products where is_active order by name_en;

-- catalog pull happened?
select status, counts, created_at from public.lazywait_catalog_pulls order by created_at desc limit 3;
select entity_type, count(*) from public.lazywait_catalog_items group by 1;

-- per-order sync state (the pilot's main dashboard)
select order_number, order_type, lazywait_sync_state, lazywait_ref, lazywait_order_number,
       sync_attempt_count, sync_blocked_reason, sync_last_error, synced_at
  from public.orders where lazywait_sync_state <> 'skipped' order by created_at desc limit 20;

-- attempt log
select order_id, direction, status, error, created_at
  from public.integration_sync_logs where provider='lazywait' order by created_at desc limit 20;
```
> `lazywait_mapping_status()` (readiness) is `is_staff`-gated — view it in the
> Admin **Lazywait POS — Sync Monitor**, not the raw SQL editor.

---

## 3. Exact Admin steps

Do these as a signed-in **admin** (accountants can view but every write is blocked).

1. Open **System → Integrations**.
2. In the **Lazywait POS** card, confirm `base_url` + `client_id` are set and the
   secret shows *configured* (never the value). (Keep **Enabled OFF** for now.)
3. In **Lazywait POS — Sync Monitor → Catalog Mapping**, click **Pull from Lazywait**.
   Confirm "Last pull …" updates and any endpoint errors are shown (should be none).
4. **Map the branch:** on the **Branches** tab, find your local test branch, pick
   the matching Lazywait branch (suggestion is pre-highlighted; confidence shown),
   click **Confirm**. The row shows `mapped: <lazywait_branch_id>`.
5. **Map 1–2 products:** on the **Products** tab, for each test product select the
   matching Lazywait item and **Confirm**. (If the item has multiple prices, pick
   the price variant — *corrected 2026-11-26: the chosen tier's `price_id` IS sent
   in Create Order; it selects the POS price line, so pick it deliberately*.)
6. **Verify mapping status:** the summary shows Branches `1/…`, Products `≥1/…`,
   and **Blocked orders `0`** (before any test order).
7. **Verify sync readiness:** the readiness card shows ✓ for *≥1 branch mapped*,
   *active products mapped*, *no blocked orders*. *Secrets configured* turns green
   only once **Enabled** is ON — so once mapping looks right, flip **Enabled ON**
   in the Lazywait POS card. With only the test branch/products mapped this is
   safe (unmapped orders still block). *Corrected 2026-11-26: the card reads
   **READY** only when **every** active product is mapped ("All active products
   mapped", `lazywait_mapping_status()`); with one or two of the whole menu
   mapped it stays **NOT READY**, which is expected for this pilot and does not
   stop the worker, which does not read the card.* You can run the §4 test order
   once the other checks are green.

---

## 4. Exact customer app test steps

Use the web app (or Expo build) as a **customer**. Before starting, confirm the
integration is **Enabled ON** (§3.7) — required for the worker to process, and
safe because only the mapped test branch/products can be sent.

1. **Sign in** as a customer (create a test customer if needed).
2. **Select the mapped branch** (the one you mapped in §3.4).
3. Choose **Pickup** as the order type.
4. **Add a mapped product** to the cart (one of the §3.5 items), quantity 1–2.
5. **Place the order.** `place_order` creates it locally (`payment_status='pending'`).
6. **Verify the local receipt** shows the order number, branch, pickup, item, total.
7. **Admin → Live Orders:** the order appears with status `received`.
8. **Admin → Lazywait POS — Sync Monitor → Recent Order Sync:** the order shows
   `pending` (queued). **Trigger a sync run** (§2.4) — or wait for the schedule.
9. Refresh: state should become **`synced`** with a **POS ref / #** shown.
10. **Verify in the Lazywait POS:** the order appears at the test branch as a
    pickup ticket with the correct item(s), quantity, and server-trusted price.

> The test order is intentionally **unpaid** (no gateway, no cash). The order is
> still transmitted to the POS at creation; the online-payment update call is
> **not** triggered (it only fires after a verified online payment — Moyasar
> since 2026-11-11, Geidea when this was written — which the pilot doesn't use).

---

## 5. Expected successful result

- Local order created by `place_order` (`status='received'`, `payment_status='pending'`).
- Order enqueued: `lazywait_sync_state='pending'`, `sync_next_attempt_at≈now()`.
- Worker processes it on the next run.
- `lazywait_ref` (POS `order_ref`) saved on the order.
- `lazywait_order_number` saved (e.g. `#1`).
- `lazywait_sync_state='synced'` (and legacy `sync_status='synced'`).
- `synced_at` set; `sync_last_error` null; `sync_attempt_count` unchanged/low.
- `integration_sync_logs` has a `direction='push'`, `status='success'` row for the order.
- The order is visible in the **Lazywait POS** at the test branch (pickup).

Quick confirm:
```sql
select order_number, lazywait_sync_state, lazywait_ref, lazywait_order_number, synced_at
  from public.orders order by created_at desc limit 1;
select status, error from public.integration_sync_logs
  where provider='lazywait' order by created_at desc limit 1;   -- expect status='success'
```

---

## 6. Failure cases to verify (all should fail *safely*)

| # | Induce | Expected safe behavior |
|---|---|---|
| 1 | **Missing branch mapping** — clear the branch mapping, place a pickup order | `lazywait_sync_state='blocked'`, `sync_blocked_reason='missing_branch_mapping'`; **not** sent; a `skipped` sync log; local order unaffected |
| 2 | **Missing product mapping** — order a product with no `lazywait_item_id` | `blocked`, `sync_blocked_reason='missing_item_mapping'`; not sent |
| 3 | ~~**Delivery order** — place a delivery order~~ | ~~`blocked`, `delivery_schema_unconfirmed` at insert; never sent~~ **Retired 2026-08-27** — a delivery order now syncs and creates a real POS ticket. |
| 4 | **Auth failure** — set an invalid `api_token`, trigger a run | order → `blocked` (`auth_invalid_key`), no retry storm; fix token + **Retry** (*corrected 2026-11-26: Retry works only inside the order's 10-minute window from first becoming `pending`; after that `requeue_lazywait_order` refuses with `deadline_expired` and the order must be checked at the POS instead*) |
| 5 | ~~**Retryable network/5xx** — (e.g. wrong `base_url` host, or Lazywait 5xx)~~ | ~~order → `failed`, `sync_attempt_count++`, `sync_next_attempt_at=now()+backoff`; auto-retries; after 8 attempts → `dead_letter`~~ **Corrected 2026-11-26 — none of that happens.** A 5xx, a timeout or a dropped connection is *ambiguous* (the POS may hold the order) and the order goes to `confirmation_required`, never auto-resent, with the customer told "verifying"; verify at the POS. Only HTTP 429, or a connection that provably never opened (DNS, refused, TLS), is a `safe_retry`: state `failed`, at most 5 attempts (`MAX_POS_ATTEMPTS`) inside the 10-minute deadline — and a database trigger clears `sync_next_attempt_at` for `failed`, so **nothing claims it again**; it waits for the customer's Resend or an admin Retry. A `base_url` host outside the allow-list (`lazywait.com` and its subdomains, plus `LAZYWAIT_ALLOWED_HOSTS`), or a malformed URL, returns 500 before anything is claimed; a mistyped host *on* `lazywait.com` passes the allow-list, fails at DNS, and is the `safe_retry` / `connect_failed` case above (`failed`). |
| 6 | **Stale `syncing` reaper** — set a test order to `syncing` with an old `updated_at` (SQL below), trigger a run | a row *with* a `lazywait_ref` → recovered to `synced` (never re-sent); ref-less **with** `pos_create_attempted_at` set → `confirmation_required` (never re-sent); ref-less with that marker null → `failed` (requeued) or `dead_letter`. *(Corrected 2026-11-26: the old text listed only the last case, and the induce SQL below leaves the marker null.)* A `recovered_*` / `stale_syncing_*` `integration_sync_logs` row is written |

Reaper induce (throwaway/staging only):
```sql
update public.orders
   set lazywait_sync_state='syncing', updated_at = now() - interval '30 minutes'
 where id = '<TEST_ORDER_ID>';       -- then trigger §2.4; watch it recover
```

---

## 7. Rollback / safety plan

- **Disable sync temporarily (fastest kill switch):** Admin UI → Lazywait POS
  card → toggle **Enabled OFF** (or `update integration_settings set enabled=false
  where provider_type='lazywait';`). The worker then returns `{"status":"disabled"}`
  and sends nothing. New orders still queue as `pending` but are never transmitted.
  **Corrected 2026-11-26 — this is not harmless or freely reversible.** Each
  order gets a 10-minute deadline when it first becomes `pending`, and since
  2026-11-24 the worker runs the stale-sync sweep even while the integration is
  off (`docs/LAZYWAIT.md` "The sweeps run when the integration is off or
  misconfigured"). An order still `pending` at its deadline therefore becomes
  `dead_letter` and the customer is sent a "we could not send your order"
  message, even though nothing was ever attempted. Orders placed during a
  switch-off are not delivered to the kitchen when you switch back on; they
  need the customer's Resend or an admin hand-off. Weigh that before pressing
  the switch on a branch taking real orders.
- **Stop the worker entirely:** ~~simply stop triggering it~~ **corrected
  2026-11-26** — the `lazywait-sync` cron job runs every minute and
  `order-intake` kicks the worker per order, so "stop triggering it" does not stop
  anything. Disable the integration (above); to also stop the schedule,
  `select cron.unschedule('lazywait-sync');`, which is an owner-approved
  production change and also stops the stale-order sweep.
- **Requeue a stuck/blocked order:** Admin **Retry** button, or
  `select public.requeue_lazywait_order('<ORDER_ID>');` (admin). It refuses once
  the order's 10-minute deadline has passed, at 5 attempts, and for any order
  that may already be at the POS (corrected 2026-11-26).
  **The raw-SQL recipe below is retired (2026-11-26): do not run it.** It skips
  those guards and the cancelled-order, refund and order-progress checks, and
  the order it revives past its deadline is swept straight to `dead_letter` with
  a customer message. Kept as the record of what the pilot offered:
  ```sql
  update public.orders set lazywait_sync_state='pending', sync_attempt_count=0,
    sync_next_attempt_at=now(), sync_last_error=null, sync_blocked_reason=null
    where id='<ORDER_ID>';
  ```
- **Force an order off the queue (dead-letter it):**
  ```sql
  update public.orders set lazywait_sync_state='dead_letter', sync_next_attempt_at=null
    where id='<ORDER_ID>';
  ```
- **Clear an incorrect mapping:** Admin **Clear** button, or
  `select public.clear_lazywait_mapping('product','<PRODUCT_ID>');` (admin), or
  `update public.products set lazywait_item_id=null, lazywait_price_id=null, lazywait_price_ref=null where id='<PRODUCT_ID>';`
- **Avoid duplicate POS orders:** rely on the built-in guards and **do not
  manually re-POST**. The worker (a) never re-sends an order that already has a
  `lazywait_ref`, (b) persists the ref immediately on POST success, (c) blocks an
  ambiguous 2xx (`created_without_ref` / `unexpected_response`) instead of
  retrying, and (d) the reaper recovers a stale `syncing`-with-ref to `synced`.
  *(Corrected 2026-11-26: (c) is `confirmation_required`, not `blocked`. An
  ambiguous 2xx (`created_without_ref` / `unexpected_response`) is recorded as
  `confirmation_required` with `pos_confirmation_reason` set, and the order
  appears in `list_pos_confirmation_required`, not under blocked orders.)*
  For such an order **check the POS first** — if the ticket exists, do not
  resend; the admin Retry refuses it anyway. There is no supported way to mark
  it synced by hand: `record_lazywait_sync` turns a `synced` request without a
  usable ref into `confirmation_required`.
- **Scheduling — DO NOT RUN (corrected 2026-11-26).** The worker is already
  scheduled (§0): a `lazywait-sync` cron job exists, installed by
  `20260720120000_lazywait_sync_scheduler` with the command
  `select public.invoke_lazywait_sync_processor();`. `cron.schedule` with the same
  name **replaces** that job, so the snippet below would swap the Vault-backed
  driver for one that writes the trigger secret in plain text into `cron.job`
  and loses the per-tick health ledger (`lazywait_sync_requests`,
  `lazywait_sync_cron_health`). Kept as the record of the original pilot text:
  ```sql
  select cron.schedule('lazywait-sync','* * * * *', $$
    select net.http_post(
      url := 'https://<PROJECT_REF>.supabase.co/functions/v1/lazywait-sync',
      headers := jsonb_build_object('Content-Type','application/json',
                                    'x-sync-secret','<SYNC_TRIGGER_SECRET>'),
      body := jsonb_build_object('limit',5)) $$);
  ```

---

## 8. Final GO / NO-GO

This is the decision — after running the §4 validating order and the §6 failure
cases with **Enabled ON** — on whether to **continue the pilot** (keep placing
controlled pickup orders, then plan widening) or **halt** (flip Enabled OFF).

**GO — continue the pilot — only if ALL of these pass:**
- [ ] **[C]** Token rotated; secrets stored server-side only (never in app/repo).
- [ ] **[C]** Migrations applied; `lazywait-sync` + `lazywait-catalog` deployed.
- [ ] **[C]** Catalog pulled; exactly one branch mapped to the Lazywait **test** branch.
- [ ] **[C]** 1–2 active test products mapped; no missing `lazywait_item_id` on them.
- [ ] **[C]** A pickup test order reaches `lazywait_sync_state='synced'` with a
      `lazywait_ref` **and** appears in the Lazywait POS.
- [ ] ~~**[C]** A delivery order is `blocked` and never sent.~~ **Retired 2026-08-27** — delivery syncs; this check would now correctly fail.
- [ ] **[C]** Missing-mapping cases `block` (never send); auth failure `blocks`
      safely; ~~a retryable error retries with backoff~~ *(corrected 2026-11-26:
      a 429 is a bounded safe retry that waits for a manual Resend or Retry; an
      ambiguous failure goes to `confirmation_required` and is never resent
      automatically)*.
- [ ] **[C]** Rollback verified: toggling **Enabled OFF** stops all sending.

**NO-GO — do not enable / halt the pilot — if ANY of these:**
- Any token appears in the app bundle, repo, logs, or a client response.
- A pickup order **duplicates** in the POS, or an order syncs from an **unmapped**
  branch/product.
- ~~A **delivery** order is transmitted to the POS.~~ *(Retired 2026-08-27: delivery is transmitted by design.)*
- A stuck `syncing` order is not recovered by the reaper.
- The worker cannot be stopped (Enabled OFF still sends), or you cannot requeue/
  clear a mapping.
- Local order state, pricing, VAT, coupon, or loyalty is altered by anything
  Lazywait-related (Supabase must remain the source of truth).

**Corrected 2026-11-24: this paragraph described the pilot as written, and most of it is no longer true.** Delivery orders (`order_type` and `delivery_address`) go to the POS since 2026-08-27, add-ons since 2026-08-26, and `price_id` is sent, as are `customer_cell`/`customer_id` per the contract of 2026-08-24; `is_paid` and `order_payments` are sent since 2026-11-19, but only for a card order whose captured payment is verified server-side. The current list of what is still not sent is `LAZYWAIT.md` "Still intentionally NOT sent". The mapping screen's caption was corrected to say the same. As written for the pilot, the list was: delivery, addons/
modifiers, `price_id`, `customer_id`/`customer_cell`, online-payment update
(unless a real online payment — Moyasar since 2026-11-11 — is verified server-side, which the pilot excludes).

---

## 9. After a successful pilot (next, not now)
Map the remaining active products for the pilot branch, run a few more pickup
orders, then widen branch-by-branch — re-checking readiness (`blocked_orders=0`,
all active products mapped) at each step. ~~Only then revisit addons/`price_id`/
delivery once Lazywait confirms those schemas.~~ *(Superseded: add-ons, `price_id`
and delivery are live; see `docs/LAZYWAIT.md`.)*
