import { corsHeaders, json } from '../_shared/cors.ts';
import { internalFunctionUrl } from '../_shared/functionRegion.ts';
import { adminClient } from '../_shared/supabaseClient.ts';
import { getProviderConfig } from '../_shared/secrets.ts';
import {
  buildCreateOrderPayload, classifyCreateOrderResult, computePosNextAttempt, lazywaitFetch,
  mapOrderItemRows, MAX_POS_ATTEMPTS, normalizePhone, ORDER_ITEM_SELECT,
  resolveLazywaitBaseUrl, shouldResendCreateOrder, STALE_SYNC_TIMEOUT_MINUTES,
  timingSafeEqual, type LazywaitConfig,
} from '../_shared/lazywait.ts';
import { secretKey, serviceCallHeaders } from '../_shared/apiKeys.ts';
import { posIsPaidFlag, posOrderPayments, posPaidLookupMustDefer, posWarnings } from '../_shared/posPaidFlag.ts';

/**
 * lazywait-sync — server-side POS sync worker (invoked by a schedule/cron, NOT
 * by the app). Claims due orders (FOR UPDATE SKIP LOCKED), pushes each to the
 * confirmed Lazywait Create Order endpoint, and records the outcome via the
 * service-role-only record_lazywait_sync RPC.
 *
 * Source of truth stays Supabase/place_order. A Lazywait failure NEVER affects
 * the local order — it is retried with backoff, blocked (config/mapping), or
 * dead-lettered. PICKUP AND DELIVERY are both synced. Delivery was enabled on
 * 2026-08-27 by migration 20260827120000 (which removed the insert-time block)
 * plus worker v6; SM-2026-000059 was the first delivery order the POS accepted.
 *
 * verify_jwt = false (config.toml): server/scheduled caller. Optionally gated by
 * a shared secret in secret_config.sync_trigger_secret (header x-sync-secret).
 */
Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const admin = adminClient();
  const cfg = await getProviderConfig(admin, 'lazywait');
  // No integration row at all: there is no trigger secret to authenticate the
  // caller with, so this internet-reachable function does no work for it. The
  // queue is NOT left unswept: no caller sends a request in this state, and the
  // pg_cron driver reaps in SQL instead (20261204120000, F-DELTA-07-002).
  if (!cfg) return json({ status: 'disabled', reason: 'lazywait not enabled' }, 200);

  // Shared-secret gate for the scheduled/server trigger — fail CLOSED. Because
  // verify_jwt=false makes this function internet-reachable, we REQUIRE a
  // configured secret and a matching x-sync-secret header; without it we refuse
  // rather than run unauthenticated. Configure secret_config.sync_trigger_secret
  // and send it as the x-sync-secret header (see docs/LAZYWAIT_PILOT.md).
  const triggerSecret = String((cfg.secretConfig as Record<string, unknown>).sync_trigger_secret ?? '');
  if (!triggerSecret) {
    // A disabled integration with no secret answers exactly as it always did.
    // The sweeps below run only for an AUTHENTICATED caller, so with no secret
    // there is no one to authenticate and nothing runs HERE. That is a decision,
    // not a gap (F-DELTA-07-002): with a blank secret no caller invokes this
    // function at all (the pg_cron driver and both kicks skip the call), so
    // sweeping for an unauthenticated caller would open a write path and still
    // sweep nothing. The driver runs reap_stale_lazywait_syncs in SQL on every
    // tick that cannot reach this worker (20261204120000).
    if (!cfg.enabled) return json({ status: 'disabled', reason: 'lazywait not enabled' }, 200);
    return json({ error: 'sync trigger secret not configured' }, 503);
  }
  // Constant-time compare so the shared-secret check is not a timing oracle
  // (same treatment as the webhook HMAC checks). A null header -> '' -> length
  // mismatch -> false -> 401.
  const providedSyncSecret = req.headers.get('x-sync-secret') ?? '';
  if (!timingSafeEqual(providedSyncSecret, triggerSecret)) {
    return json({ error: 'unauthorized' }, 401);
  }

  // TARGETED mode: order-intake passes the id of the order the customer is
  // waiting on, so the kick syncs THAT order and nothing else. Untargeted
  // (cron, and the post-payment handoff in _shared/paymentSync.ts) is unchanged.
  //
  // Why this exists. The kick used to send `{limit: 5}`, which claims up to five
  // orders OLDEST-FIRST and processes them SERIALLY. The customer's order is the
  // NEWEST, so it was handled LAST of whatever the batch picked up — the
  // customer's checkout blocked while four other people's orders were sent to
  // the POS. Measured on SM-2026-000065 the awaited call took 10.747 s against
  // an 11 s abort: 253 ms of headroom, and on SM-2026-000064 the abort appears
  // to have actually fired.
  let limit = 5;
  let targetOrderId: string | null = null;
  try {
    const b = await req.json();
    if (b && typeof b.limit === 'number') limit = b.limit;
    if (b && typeof b.orderId === 'string' && b.orderId) targetOrderId = b.orderId;
  } catch { /* no body */ }
  const targeted = targetOrderId !== null;

  // Work the customer's response does not depend on, moved off the awaited path
  // in targeted mode. `EdgeRuntime.waitUntil` keeps the isolate alive past the
  // Response; the optional call is the same guarded shape used by
  // account-delete-request/index.ts. On a platform without it, or in a local
  // run, this degrades to awaiting — never to skipping.
  const deferred: Promise<unknown>[] = [];
  const runOffPath = async (work: () => Promise<unknown>): Promise<void> => {
    if (!targeted) { await work(); return; }
    const p = work();
    deferred.push(p);
    const rt = (globalThis as { EdgeRuntime?: { waitUntil(x: Promise<unknown>): void } }).EdgeRuntime;
    if (rt?.waitUntil) { try { rt.waitUntil(p); return; } catch { /* fall through to await */ } }
    await p;
  };

  // Reap stale 'syncing' claims. If a previous run crashed/timed-out after a
  // claim flipped a row to 'syncing' but before record_lazywait_sync ran, that
  // row is stuck outside the queue predicate. reap_stale_lazywait_syncs recovers
  // rows already carrying a POS ref to 'synced' (never re-POST — Create Order
  // has no idempotency key) and requeues ref-less rows to 'failed' with backoff
  // (or dead-letters at max attempts). Non-fatal: a reaper hiccup must not stop
  // the sync run.
  //
  // DEFERRED IN TARGETED MODE, NOT SKIPPED — and the difference matters.
  // Skipping it on the kick path would be ~0.9 s cheaper in exactly the same
  // way, but this RPC has only ONE production caller (here), so the worker's two
  // independent drivers — the once-a-minute cron and this kick — are also its
  // only two reaping drivers. They do NOT share a failure mode:
  // `invoke_lazywait_sync_processor()` returns early without invoking anything
  // when the vault secret `lazywait_sync_project_url` is missing, while the kick
  // builds its URL from SUPABASE_URL and is unaffected. Deleting the redundant
  // driver would mean one missing vault secret stops all reaping, and a cash
  // order stuck in 'syncing' with no ref is invisible to the watchdog too (R1
  // and R7 both require payment_status = 'paid'; R10 covers only
  // 'pending'/'failed'). Deferring buys the identical 0.9 s and keeps both
  // drivers alive.
  //
  // Ordering is safe because everything the reaper decides is time-thresholded
  // (STALE_SYNC_TIMEOUT_MINUTES = 10), not event-driven: nothing it would act on
  // can have become stale during this invocation.
  // CRM link refreshes to run AFTER the response, on the targeted path. See the
  // note at the search itself for why this is deferred rather than dropped.
  const crmBackfills: Array<() => Promise<void>> = [];

  let reaped: Record<string, unknown> = {
    recovered_synced: 0, requeued: 0, dead_lettered: 0, confirmation_required: 0, deadline_failed: 0,
  };
  await runOffPath(async () => {
    const { data: reapData, error: reapErr } = await admin.rpc('reap_stale_lazywait_syncs', {
      p_timeout_minutes: STALE_SYNC_TIMEOUT_MINUTES,
      p_max_attempts: MAX_POS_ATTEMPTS,
    });
    if (reapErr) {
      console.error('reap_stale_lazywait_syncs failed (non-fatal):', safeErr(reapErr.message));
      return;
    }
    if (reapData && typeof reapData === 'object') {
      reaped = reapData as Record<string, unknown>;
      const n = Number(reaped.recovered_synced ?? 0) + Number(reaped.requeued ?? 0)
        + Number(reaped.dead_lettered ?? 0) + Number(reaped.confirmation_required ?? 0)
        + Number(reaped.deadline_failed ?? 0);
      if (n > 0) console.log('reaped stale lazywait syncing rows:', JSON.stringify(reaped));
    }
  });

  // The customer-message drain (see dispatchPendingPosSync). Declared here so the
  // early exits below can run it too: the reaper just queued 'pos_failed' rows
  // for whatever it dead-lettered, and a customer should hear that now rather
  // than whenever the integration is next switched on. It forwards committed
  // rows to push-dispatch and never contacts the POS.
  let notified: unknown = { found: 0, dispatched: 0 };
  const drainNotifications = (after?: () => Promise<void>) => runOffPath(async () => {
    notified = await dispatchPendingPosSync(admin);
    if (after) await after();
  });

  // ---- Disabled: sweeps have run, nothing is claimed or sent ----------------
  // F-X09-002. This used to be the FIRST thing the worker did after loading the
  // config, so a switched-off integration returned before the reaper and the
  // deadline sweep and froze every queued order on "sending to the branch" until
  // someone switched it back on — and then dead-lettered the lot in one burst.
  // The reaper and the customer-message drain above are TIME-driven bookkeeping
  // over rows that are already in the queue; they never touch the POS, need no
  // base URL and no credentials, so neither the switch nor a config fault is a
  // reason to skip them. Everything that talks to the POS stays below this line.
  if (!cfg.enabled) {
    await drainNotifications();
    return json({ status: 'disabled', reason: 'lazywait not enabled', reaped, notified }, 200);
  }

  // ---- Base URL: FAIL CLOSED, before anything is claimed or sent -----------
  // A missing/blank base_url used to fall back to DEFAULT_BASE_URL — the
  // PRODUCTION POS — which would have started POSTing live customer orders to a
  // host nobody is watching. There is no fallback now. This runs BEFORE
  // claim_lazywait_sync_batch and before anything is sent, so on a blank config
  // no order is claimed and no HTTP request is attempted. Only the time-driven
  // sweeps above have run (they never touch the POS, and a config typo is no
  // reason to leave an order past its deadline on "sending to the branch");
  // until the config is fixed the queue is not worked. It is deliberately NOT
  // routed through lazywaitFetch: `status: 0` would be classified as a
  // retryable/ambiguous NETWORK error and would either retry forever or mark
  // real orders confirmation_required over a config typo.
  const resolvedBase = resolveLazywaitBaseUrl((cfg.publicConfig as Record<string, unknown>).base_url);
  if (!resolvedBase.ok) {
    console.error('lazywait-sync refusing to run:', resolvedBase.reason);
    await drainNotifications();
    return json({ status: 'blocked', error: resolvedBase.reason, reaped, notified }, 500);
  }

  const lw: LazywaitConfig = {
    baseUrl: resolvedBase.baseUrl,
    clientId: String((cfg.publicConfig as Record<string, unknown>).client_id ?? ''),
    apiToken: String((cfg.secretConfig as Record<string, unknown>).api_token ?? ''),
  };
  if (!lw.clientId || !lw.apiToken) {
    await drainNotifications();
    return json({ error: 'lazywait config missing client_id or api_token', reaped, notified }, 500);
  }

  // Claim (flips to 'syncing').
  //
  // TARGETED: claim_lazywait_sync_one takes the customer's order and only that
  // one, so their checkout never waits behind somebody else's. The two RPCs
  // carry BYTE-IDENTICAL predicates apart from the id filter and the ordering,
  // so this widens nothing: the claim still requires 'pending', a due
  // sync_next_attempt_at and an unexpired deadline, and still uses FOR UPDATE
  // SKIP LOCKED, so a cron tick racing this kick cannot double-claim.
  //
  // DO NOT "restore" a ('pending','failed') filter here. The migration that
  // first created these functions used it, but 20260813143000_manual_only_pos_resend
  // narrowed BOTH to 'pending' alone, deliberately, to close the automatic
  // resend path. The live definitions are the narrow ones.
  const { data: claimed, error: claimErr } = targeted
    ? await admin.rpc('claim_lazywait_sync_one', { p_order_id: targetOrderId })
    : await admin.rpc('claim_lazywait_sync_batch', { p_limit: limit });
  if (claimErr) return json({ error: claimErr.message }, 500);
  const orders = (claimed ?? []) as Array<Record<string, unknown>>;

  const summary = {
    claimed: orders.length, synced: 0, retrying: 0,
    confirmation_required: 0, dead_letter: 0, blocked: 0, skipped: 0,
  };

  // The VAT our prices contain, which the production POS wants taken out of
  // every line (netOfVat). Same default as place_order when it cannot be read.
  let vatPercentage = 15;
  if (orders.length) {
    const { data: settings, error: settingsErr } = await admin
      .from('app_settings').select('vat_percentage').eq('id', true).maybeSingle();
    const stored = (settings as { vat_percentage?: unknown } | null)?.vat_percentage;
    if (settingsErr) console.error('lazywait-sync: vat_percentage read failed, using 15:', safeErr(settingsErr.message));
    else if (stored != null && Number.isFinite(Number(stored))) vatPercentage = Number(stored);
  }

  for (const order of orders) {
    const orderId = String(order.id);
    // Phase marker for THIS attempt: flips true the instant before the request
    // leaves. Read in the catch to tell proven-not-sent from may-have-sent.
    let posAttempted = false;
    try {
      // ---- Duplicate-send guard --------------------------------------------
      // If this order already carries a Lazywait ref, the Create Order already
      // succeeded on a prior run (e.g. the worker crashed after the POS created
      // it but before finalizing, and the reaper hadn't run yet). Create Order
      // has NO idempotency key, so re-POSTing would duplicate the POS ticket.
      // Finalize as 'synced' WITHOUT re-sending.
      if (!shouldResendCreateOrder(order as { lazywait_ref?: string | null })) {
        summary.synced++;
        await admin.rpc('record_lazywait_sync', {
          p_order_id: orderId,
          p_patch: {
            lazywait_sync_state: 'synced',
            sync_last_error: null,
            synced_at: order.synced_at ?? new Date().toISOString(),
          },
          p_log_status: 'skipped',
          p_error: 'already_created_no_resend',
          // If a prior failure was already surfaced, close it with "confirmed".
          // Every success tells the customer, not just one that follows a
          // failure. See the note on dispatchPendingPosSync below.
          p_notify_status: 'pos_confirmed',
        });
        continue;
      }

      // ---- Load branch mapping + items (server-trusted) --------------------
      // The item select carries everything the confirmed Create Order body can
      // use: the bilingual snapshot names, the per-item note, the catalog
      // mappings (item / price / category) and the selected modifiers joined to
      // their `modifiers.lazywait_addon_id`. Before the 2026-08-24 contract this
      // query fetched only name/qty/price/lazywait_item_id, so the add-on and
      // category mappings were unreachable from here at all.
      //
      // Issued CONCURRENTLY, including the profile read below: the three are
      // independent (branch -> branchId, items -> mappedItems, profile -> the
      // CRM fallback) and were costing ~0.69 s serially for no reason. All three
      // run before the pre-send gate, so a rejection still lands on the
      // proven-not-sent path.
      // The fourth read is the captured-payment check behind `is_paid`
      // (posPaidFlag.ts). It runs only for an online order the row says is
      // paid, so a cash order costs nothing extra.
      const [{ data: branch }, { data: items }, profileRow, capturedPaymentRead] = await Promise.all([
        admin.from('branches').select('lazywait_branch_id').eq('id', order.branch_id).maybeSingle(),
        admin.from('order_items').select(ORDER_ITEM_SELECT).eq('order_id', orderId),
        order.customer_id
          ? admin.from('profiles').select('lazywait_customer_id').eq('id', order.customer_id).maybeSingle()
          : Promise.resolve({ data: null }),
        order.payment_method === 'online' && order.payment_status === 'paid'
          ? admin.from('payment_records').select('id, provider_ref, card_scheme, card_last_four, raw, mode')
            .eq('order_id', orderId).eq('status', 'paid')
            .order('confirmed_at', { ascending: false }).limit(1)
          : Promise.resolve({ data: [] as unknown[], error: null }),
      ]);
      // A FAILED payment lookup for a card order the row says is paid does not
      // go out as "unpaid" (audit F-D2-001). Create Order has no idempotency key
      // and the update-online-payment call is gone, so a ticket sent without the
      // flag stays unpaid on the branch's screen for a customer who has paid.
      // The send has not started (no gate, no marker), so the claim is simply
      // released: back to 'pending', due in PAYMENT_LOOKUP_RETRY_MS, no attempt
      // counted, no customer message. The minute cron claims it again inside the
      // same 10-minute deadline; if the read keeps failing, the deadline sweep
      // dead-letters it with the usual pos_failed message, and R1 raises it for a
      // paid order. If this release itself fails the row stays 'syncing' and the
      // stale reaper requeues it (the marker is null), as for the gate errors below.
      if (posPaidLookupMustDefer(
        order as { payment_method?: unknown; payment_status?: unknown },
        Boolean(capturedPaymentRead.error),
      )) {
        summary.skipped++;
        const { error: deferErr } = await admin.rpc('record_lazywait_sync', {
          p_order_id: orderId,
          p_patch: {
            lazywait_sync_state: 'pending',
            sync_next_attempt_at: new Date(Date.now() + PAYMENT_LOOKUP_RETRY_MS).toISOString(),
            sync_last_error: 'payment_lookup_failed',
          },
          p_log_status: 'skipped',
          p_error: 'payment_lookup_deferred',
        });
        console.error(JSON.stringify({
          at: 'lazywait-sync.payment_lookup',
          order_id: orderId,
          outcome: 'deferred',
          sent: false,
          error: safeErr(capturedPaymentRead.error?.message),
          release_failed: Boolean(deferErr),
        }));
        continue;
      }
      const posIsPaid = posIsPaidFlag(order as { payment_method?: unknown; payment_status?: unknown }, {
        rows: Array.isArray(capturedPaymentRead.data) ? capturedPaymentRead.data.length : 0,
        lookupFailed: Boolean(capturedPaymentRead.error),
      });

      // `ORDER_ITEM_SELECT` is a plain string, so supabase-js cannot parse the
      // select at the type level and infers its GenericStringError fallback.
      // The runtime shape is exactly what `mapOrderItemRows` reads, and that
      // mapping is unit-tested against this select in `lazywait.test.ts`.
      const mappedItems = mapOrderItemRows((items ?? []) as unknown as Array<Record<string, unknown>>);

      // ---- CRM customer link (best-effort, never blocks) -------------------
      // Read the stored link first so a CRM outage does not drop `customer_id`
      // from the ticket; a fresh match supersedes it.
      let crmCustomerId: string | null =
        (profileRow?.data as { lazywait_customer_id?: string | null } | null)?.lazywait_customer_id ?? null;
      const phone = normalizePhone(order.customer_phone as string | null);
      const customerId = order.customer_id as string | null;
      if (phone && customerId) {
        // ---- The CRM search is DEFERRED on the kick path, not dropped ------
        //
        // It is the single most expensive thing the customer was waiting for:
        // 3.47 s on SM-2026-000065, 3.68 s on -000064, and after being capped
        // at 1.5 s it spent the ENTIRE cap and still returned nothing on -067.
        // It has never once succeeded — `profiles.lazywait_customer_id` is null
        // for all 10 profiles — so on today's data it is 1.5 s of guaranteed
        // waiting for a value that is guaranteed not to arrive.
        //
        // WHY NOT SIMPLY MOVE IT TO THE CRON PATH. Because the cron never
        // claims anything: the kick now syncs every order the moment it is
        // placed, and every observed tick reports `claimed: 0`. A search that
        // only runs on the cron path would therefore never run at all, and the
        // link would stay null for ever — turning a latency fix into a silent
        // feature removal.
        //
        // Deferring keeps both properties. THIS ticket uses whatever link is
        // already stored (none, today), and the refresh runs after the response
        // so the NEXT order for the same customer can carry `customer_id`. The
        // link is a nice-to-have on the ticket; the customer's order number is
        // not.
        //
        // It also sits before `begin_lazywait_create_attempt`, so every
        // millisecond it burned was deadline budget spent before that gate
        // re-checks `pos_sync_deadline_at`. Taking it off the path is
        // safety-positive as well as faster.
        const refreshCrmLink = async () => {
          try {
            const crm = await lazywaitFetch<Array<{ id?: string }>>(lw, {
              method: 'GET', path: '/crm/customers/search', query: { query: phone },
              timeoutMs: 8000,
            });
            const match = Array.isArray(crm.data) ? crm.data[0] : null;
            if (crm.ok && match?.id) {
              await admin.from('profiles').update({ lazywait_customer_id: match.id }).eq('id', customerId);
            }
          } catch { /* CRM match is optional; ignore */ }
        };

        if (targeted) {
          crmBackfills.push(refreshCrmLink);
        } else {
          // Cron path: nothing is waiting, so keep the original inline search
          // AND let a fresh match supersede the stored link on this ticket.
          try {
            const crm = await lazywaitFetch<Array<{ id?: string }>>(lw, {
              method: 'GET', path: '/crm/customers/search', query: { query: phone },
              timeoutMs: 8000,
            });
            const match = Array.isArray(crm.data) ? crm.data[0] : null;
            if (crm.ok && match?.id) {
              crmCustomerId = String(match.id);
              await admin.from('profiles').update({ lazywait_customer_id: match.id }).eq('id', customerId);
            }
          } catch { /* CRM match is optional; ignore */ }
        }
      }

      // ---- Build the confirmed Create Order payload ------------------------
      // `isPaid` is passed ONLY when the payment is certain (owner, 2026-11-19):
      // an online order the row says is paid AND a captured payment record
      // written by the server after Moyasar confirmed it. The ticket is created
      // paid in the same call, never marked paid afterwards. See posPaidFlag.ts.
      //
      // Order TOTALS are passed as of 2026-08-27 (Q9). That is a different
      // thing from `is_paid`: it tells the branch what the order is worth, not
      // that it has been settled. Every value is a stored snapshot column;
      // the builder takes the VAT out of all but `total` and `tax`.
      const built = buildCreateOrderPayload({
        clientId: lw.clientId,
        branchId: (branch as { lazywait_branch_id?: string } | null)?.lazywait_branch_id ?? null,
        orderType: String(order.order_type),
        customerName: String(order.customer_name ?? 'Guest'),
        items: mappedItems,
        orderDetails: (order.notes as string | null) ?? null,
        // What tells the branch, in words, that this ticket is free. The lines
        // carry undiscounted menu prices, so the label is what explains why
        // nobody is paying; the totals sent below corroborate it with
        // `Total 0.00`. It is a note, not the `is_paid` contract flag — see
        // CreateOrderInput.
        isComped: Boolean(order.is_comped),
        isPaid: posIsPaid,
        customerId: crmCustomerId,
        customerPhone: (order.customer_phone as string | null) ?? null,
        // The destination, for a delivery order. Read from the SNAPSHOT rather
        // than joining `addresses`, because the customer may edit or delete the
        // address after ordering and the ticket must reflect where they asked
        // for it to go. The builder blocks a delivery order whose snapshot
        // yields nothing usable.
        deliveryAddress: (order.address_snapshot as {
          label?: string | null;
          description?: string | null;
          national_short_address?: string | null;
        } | null) ?? null,
        // Straight from the claimed row — `claim_lazywait_sync_batch` returns
        // `SETOF orders`, so these are the authoritative snapshot values and no
        // extra read is needed. Discounts are summed because the contract has
        // ONE `discount` field while we track coupon, loyalty and comp
        // separately; the sum is what came off this order's price.
        money: {
          subtotal: Number(order.subtotal ?? 0),
          discount: Number(order.discount_amount ?? 0)
            + Number(order.loyalty_discount_amount ?? 0)
            + Number(order.comp_discount_amount ?? 0),
          tax: Number(order.vat_amount ?? 0),
          total: Number(order.total ?? 0),
          deliveryFee: Number(order.delivery_fee ?? 0),
        },
        vatPercentage,
      });

      if (!built.ok) {
        summary.blocked++;
        await admin.rpc('record_lazywait_sync', {
          p_order_id: orderId,
          p_patch: { lazywait_sync_state: 'blocked', sync_blocked_reason: built.blockedReason, sync_last_error: built.blockedReason },
          p_log_status: 'skipped',
          p_error: built.blockedReason,
        });
        continue;
      }

      // ---- Fenced pre-send gate (deadline re-check + DURABLE phase marker) --
      // ONE locked service-role RPC, immediately before the POST and AFTER all
      // preparatory work (branch/item load + optional CRM), re-validates the row
      // from authoritative state and — only when the send is allowed — durably
      // commits the phase marker + a unique attempt token in the same statement.
      //   * Finding 1: no Create Order may begin after pos_sync_deadline_at, no
      //     matter how long prep/CRM took (-> 'deadline_expired').
      //   * Finding 2: the marker is DURABLY confirmed (RPC committed) before we
      //     send, so a crash after the POST can never be misread as not-sent.
      // We inspect BOTH data and error; the POST leaves ONLY on 'ready_to_send'.
      const attemptToken = crypto.randomUUID();
      const { data: gate, error: gateErr } = await admin.rpc('begin_lazywait_create_attempt', {
        p_order_id: orderId, p_attempt_token: attemptToken,
      });
      if (gateErr) {
        // The marker was NOT durably confirmed for this attempt -> DO NOT send.
        // Leave the row 'syncing'; the stale reaper is the backstop (marker null
        // -> safe requeue within the deadline; if the RPC actually committed but
        // the reply was lost, marker set -> confirmation_required). Never resend.
        summary.skipped++;
        // No row is written on this path or the not-ready one below, so this line
        // is the attempt's only trace. It carries the order's UUID, and nothing
        // about the customer, so a stuck order can be found in the logs by id.
        console.error(JSON.stringify({
          at: 'lazywait-sync.gate',
          order_id: orderId,
          outcome: 'rpc_error',
          sent: false,
          error: safeErr(gateErr.message),
        }));
        continue;
      }
      const gateStatus = String(gate ?? '');
      let priorFailureGate = (order.first_pos_sync_failure_at as string | null) ?? null;

      // The gate evaluated a freshly LOCKED order row; the claimed `order` object
      // may be stale. For the ref-present branches, read the authoritative
      // first-failure marker so the confirm/verify decision is not based on stale
      // data (do not trust only the claimed object over the gate's newer row).
      if (gateStatus === 'already_synced' || gateStatus === 'ref_present_unverified') {
        const { data: authRow } = await admin
          .from('orders')
          .select('first_pos_sync_failure_at')
          .eq('id', orderId)
          .maybeSingle();
        if (authRow) priorFailureGate = (authRow.first_pos_sync_failure_at as string | null) ?? null;
      }

      if (gateStatus === 'already_synced') {
        // A USABLE ref exists (gate proved it) — Create Order already succeeded.
        // Finalize synced WITHOUT resending; close any prior failure with
        // "confirmed". The producer guard in record_lazywait_sync re-checks
        // synced + usable ref before enqueuing pos_confirmed.
        summary.synced++;
        await admin.rpc('record_lazywait_sync', {
          p_order_id: orderId,
          p_patch: { lazywait_sync_state: 'synced', sync_last_error: null,
            synced_at: order.synced_at ?? new Date().toISOString() },
          p_log_status: 'skipped', p_error: 'already_created_no_resend',
          p_notify_status: 'pos_confirmed',
        });
        continue;
      }
      if (gateStatus === 'ref_present_unverified') {
        // A ref MARKER is stored (or the row is 'synced') but it is NOT usable —
        // Create Order MAY have produced a ticket, so NEVER resend, but we cannot
        // prove confirmation. Route to manual verification: keep the suspicious
        // ref as evidence (omit lazywait_ref from the patch so it is preserved),
        // record confirmation_required, and tell the customer "verifying" — never
        // "confirmed". Not auto-retried (confirmation_required is not claimable).
        summary.confirmation_required++;
        await admin.rpc('record_lazywait_sync', {
          p_order_id: orderId,
          p_patch: {
            lazywait_sync_state: 'confirmation_required',
            first_pos_sync_failure_at: priorFailureGate ?? new Date().toISOString(),
            pos_confirmation_reason: 'missing_ref',
            sync_last_error: 'ref_present_unverified_no_usable_ref',
          },
          p_log_status: 'failed', p_error: 'ref_present_unverified',
          p_notify_status: 'pos_confirmation_required',
        });
        continue;
      }
      if (gateStatus === 'deadline_expired') {
        // Hard 10-minute bound: never POST past the absolute deadline. Final
        // known failure (nothing was sent this attempt).
        summary.dead_letter++;
        await admin.rpc('record_lazywait_sync', {
          p_order_id: orderId,
          p_patch: {
            lazywait_sync_state: 'dead_letter',
            sync_next_attempt_at: null,
            first_pos_sync_failure_at: priorFailureGate ?? new Date().toISOString(),
            sync_last_error: 'pos_sync_deadline_exceeded_before_send',
          },
          p_log_status: 'failed', p_error: 'deadline_expired_pre_send',
          p_notify_status: 'pos_failed',
        });
        continue;
      }
      if (gateStatus !== 'ready_to_send') {
        // 'invalid_state' / 'not_found' / anything unexpected -> DO NOT send.
        // Leave the row for the reaper/next tick; no blind resend, no state churn.
        summary.skipped++;
        console.warn(JSON.stringify({
          at: 'lazywait-sync.gate',
          order_id: orderId,
          outcome: 'not_ready',
          sent: false,
          gate_status: gateStatus,
        }));
        continue;
      }

      // The marker + token are now DURABLY committed. Only from here may the
      // request leave — and if the worker dies past this point, the reaper reads
      // the marker and routes to confirmation_required (never a blind resend).
      posAttempted = true;

      // Defense-in-depth: a final LOCAL clock check the instant before fetch, in
      // case wall-clock crossed the deadline between the RPC and now.
      const deadlineMsGuard = order.pos_sync_deadline_at ? Date.parse(String(order.pos_sync_deadline_at)) : null;
      if (deadlineMsGuard != null && Date.now() >= deadlineMsGuard) {
        summary.dead_letter++;
        await admin.rpc('record_lazywait_sync', {
          p_order_id: orderId,
          p_patch: {
            lazywait_sync_state: 'dead_letter',
            sync_next_attempt_at: null,
            first_pos_sync_failure_at: priorFailureGate ?? new Date().toISOString(),
            sync_last_error: 'pos_sync_deadline_exceeded_local_guard',
          },
          p_log_status: 'failed', p_error: 'deadline_expired_local_guard',
          p_notify_status: 'pos_failed',
        });
        continue;
      }

      // The payment line for a ticket created paid (posOrderPayments). Its
      // shape is not documented, so a 400 with it attached is retried ONCE
      // without it: a 400 is a validation refusal, so no ticket exists yet and
      // re-sending cannot duplicate one. Any other status is handled exactly as
      // before. The order always reaches the kitchen; only the payment line
      // can be lost, and the log says so.
      const orderPayments = posOrderPayments(
        posIsPaid,
        order.total,
        Array.isArray(capturedPaymentRead.data)
          ? (capturedPaymentRead.data[0] as Record<string, unknown> | undefined)
          : undefined,
      );
      if (orderPayments) built.payload.order_payments = orderPayments;
      let orderPaymentsOutcome: string | null = orderPayments ? 'sent' : null;

      let res = await lazywaitFetch<{ success?: boolean; order?: Record<string, unknown>; warnings?: unknown }>(lw, {
        method: 'POST', path: '/pos/orders/create', body: built.payload, timeoutMs: 15000,
      });
      if (orderPayments && res.status === 400) {
        orderPaymentsOutcome = `dropped_after_400: ${safeErr(res.error || res.text).slice(0, 160)}`;
        delete built.payload.order_payments;
        res = await lazywaitFetch<{ success?: boolean; order?: Record<string, unknown>; warnings?: unknown }>(lw, {
          method: 'POST', path: '/pos/orders/create', body: built.payload, timeoutMs: 15000,
        });
      }

      // `neverConnected` is set only when the transport PROVED no connection was
      // established (DNS / refused / TLS handshake), so nothing was written to the
      // POS. That is a safe_retry, handled by the same branch as a 429 below: the
      // order goes to `failed` and the database's known-failure normalizer clears
      // the phase marker, which is what makes it resendable and refundable. Every
      // failure that cannot be proven stays ambiguous -> confirmation_required.
      const outcome = classifyCreateOrderResult({
        status: res.status, data: res.data, error: res.error, neverConnected: res.neverConnected,
      });
      const attempt = Number(order.sync_attempt_count ?? 0) + 1;
      const nowIso = new Date().toISOString();
      const priorFailureAt = (order.first_pos_sync_failure_at as string | null) ?? null;
      // `warnings` is how the POS says it would charge something different from
      // what we sent (e.g. ORDER_TOTAL_MISMATCH with the till's own figures).
      // Kept in the sync log so a price disagreement is visible instead of
      // silently ignored; it carries money figures and codes, never customer
      // data, and is bounded.
      const trimmedResponse = {
        success: res.data?.success ?? res.ok,
        order_ref: outcome.orderRef,
        warnings: posWarnings(res.data?.warnings),
        order_payments: orderPaymentsOutcome,
      };
      const reqMeta = { order_items_count: mappedItems.length, branch_id: built.payload.branch_id };

      // ---- OK: a usable order_ref -> the ONLY path that says "confirmed" ----
      if (outcome.kind === 'ok') {
        const ref = outcome.orderRef as string;
        const lwOrder = (res.data?.order ?? {}) as Record<string, unknown>;
        // Persist the ref first (crash-safe: the reaper recovers a ref-bearing
        // 'syncing' row to 'synced' rather than re-POSTing).
        await admin.from('orders').update({
          lazywait_ref: ref,
          lazywait_order_id: lwOrder.order_id != null ? String(lwOrder.order_id) : null,
          lazywait_order_number: lwOrder.order_number != null ? String(lwOrder.order_number) : null,
          lazywait_status: lwOrder.order_status_id != null ? String(lwOrder.order_status_id) : null,
        }).eq('id', orderId);

        summary.synced++;
        await admin.rpc('record_lazywait_sync', {
          p_order_id: orderId,
          p_patch: {
            lazywait_sync_state: 'synced',
            lazywait_ref: ref,
            lazywait_order_id: lwOrder.order_id != null ? String(lwOrder.order_id) : null,
            lazywait_order_number: lwOrder.order_number != null ? String(lwOrder.order_number) : null,
            lazywait_status: lwOrder.order_status_id != null ? String(lwOrder.order_status_id) : null,
            sync_last_error: null,
            synced_at: nowIso,
          },
          p_log_status: 'success',
          p_request: reqMeta,
          p_response: trimmedResponse,
          p_notify_status: 'pos_confirmed',
        });
        continue;
      }

      // ---- SAFE RETRY: 429, or a connection that never opened (connect_failed).
      // Known NOT created. The worker asks for a retry, but the database parks
      // every `failed` order for a manual resend: the BEFORE trigger from
      // 20260813143000 clears `sync_next_attempt_at` and rewrites this event to
      // `pos_failed`, which 20261207120000 lets the customer actually receive.
      if (outcome.kind === 'safe_retry') {
        const startedMs = order.pos_sync_started_at ? Date.parse(String(order.pos_sync_started_at)) : Date.now();
        const deadlineMs = order.pos_sync_deadline_at ? Date.parse(String(order.pos_sync_deadline_at)) : null;
        const dec = computePosNextAttempt(startedMs, attempt, deadlineMs);
        if (dec.final) {
          summary.dead_letter++;
          await admin.rpc('record_lazywait_sync', {
            p_order_id: orderId,
            p_patch: {
              lazywait_sync_state: 'dead_letter',
              sync_attempt_count: attempt,
              sync_next_attempt_at: null,
              first_pos_sync_failure_at: priorFailureAt ?? nowIso,
              sync_last_error: safeErr(res.error) || outcome.reason,
            },
            p_log_status: 'failed', p_request: reqMeta, p_response: trimmedResponse,
            p_error: outcome.reason, p_notify_status: 'pos_failed',
          });
        } else {
          summary.retrying++;
          await admin.rpc('record_lazywait_sync', {
            p_order_id: orderId,
            p_patch: {
              lazywait_sync_state: 'failed',
              sync_attempt_count: attempt,
              sync_next_attempt_at: new Date(dec.nextAttemptAtMs as number).toISOString(),
              first_pos_sync_failure_at: priorFailureAt ?? nowIso,
              sync_last_error: safeErr(res.error) || outcome.reason,
            },
            p_log_status: 'failed', p_request: reqMeta, p_response: trimmedResponse,
            p_error: outcome.reason,
            // Rewritten to `pos_failed` by the database (see above).
            p_notify_status: 'pos_retrying',
          });
        }
        continue;
      }

      // ---- AMBIGUOUS: may have been created. Never resend -> verify ---------
      if (outcome.kind === 'ambiguous') {
        summary.confirmation_required++;
        await admin.rpc('record_lazywait_sync', {
          p_order_id: orderId,
          p_patch: {
            lazywait_sync_state: 'confirmation_required',
            sync_attempt_count: attempt,
            sync_next_attempt_at: null,
            first_pos_sync_failure_at: priorFailureAt ?? nowIso,
            pos_confirmation_reason: outcome.confirmationReason ?? 'ambiguous_response',
            sync_last_error: `ambiguous_create_order (${outcome.reason})`,
          },
          p_log_status: 'failed', p_request: reqMeta, p_response: trimmedResponse,
          p_error: outcome.reason, p_notify_status: 'pos_confirmation_required',
        });
        continue;
      }

      // ---- TERMINAL: definitively rejected (auth/license/payload) -----------
      summary.blocked++;
      await admin.rpc('record_lazywait_sync', {
        p_order_id: orderId,
        p_patch: {
          lazywait_sync_state: 'blocked',
          sync_blocked_reason: outcome.reason,
          sync_attempt_count: attempt,
          first_pos_sync_failure_at: priorFailureAt ?? nowIso,
          sync_last_error: safeErr(res.error) || outcome.reason,
        },
        p_log_status: 'failed', p_request: reqMeta, p_response: trimmedResponse,
        p_error: outcome.reason, p_notify_status: 'pos_failed',
      });
    } catch (e) {
      // Unexpected error. If the request may already have left (marker set),
      // this is AMBIGUOUS -> confirmation_required (never blind-resend).
      // Otherwise it is proven-not-sent -> safe retry within the same budget.
      const attempt = Number(order.sync_attempt_count ?? 0) + 1;
      const nowIso = new Date().toISOString();
      const priorFailureAt = (order.first_pos_sync_failure_at as string | null) ?? null;
      if (posAttempted) {
        summary.confirmation_required++;
        await admin.rpc('record_lazywait_sync', {
          p_order_id: orderId,
          p_patch: {
            lazywait_sync_state: 'confirmation_required',
            sync_attempt_count: attempt,
            sync_next_attempt_at: null,
            first_pos_sync_failure_at: priorFailureAt ?? nowIso,
            pos_confirmation_reason: 'connection',
            sync_last_error: safeErr(e instanceof Error ? e.message : String(e)),
          },
          p_log_status: 'failed', p_error: 'worker_exception_after_send',
          p_notify_status: 'pos_confirmation_required',
        }).then(() => {}, () => {});
      } else {
        const startedMs = order.pos_sync_started_at ? Date.parse(String(order.pos_sync_started_at)) : Date.now();
        const deadlineMs = order.pos_sync_deadline_at ? Date.parse(String(order.pos_sync_deadline_at)) : null;
        const dec = computePosNextAttempt(startedMs, attempt, deadlineMs);
        if (dec.final) summary.dead_letter++; else summary.retrying++;
        await admin.rpc('record_lazywait_sync', {
          p_order_id: orderId,
          p_patch: {
            lazywait_sync_state: dec.final ? 'dead_letter' : 'failed',
            sync_attempt_count: attempt,
            sync_next_attempt_at: dec.final ? null : new Date(dec.nextAttemptAtMs as number).toISOString(),
            first_pos_sync_failure_at: priorFailureAt ?? nowIso,
            sync_last_error: safeErr(e instanceof Error ? e.message : String(e)),
          },
          p_log_status: 'failed', p_error: 'worker_exception_before_send',
          p_notify_status: dec.final ? 'pos_failed' : 'pos_retrying',
        }).then(() => {}, () => {});
      }
    }
  }

  // Drain the POS-lifecycle notifications this run (and any earlier one) queued.
  // Rows enqueued moments ago by record_lazywait_sync are already committed, so
  // the fast path — order-intake kicks this worker, an order syncs, its
  // 'pos_confirmed' event goes out — still completes inside this invocation.
  //
  // DEFERRED in targeted mode: push delivery cannot change the POS number the
  // customer's checkout is blocked on, yet it was a THIRD of the awaited time
  // (measured 3.36 s on SM-2026-000065, 5.05 s on -000064) and is what pushed
  // that request to within 253 ms of the 11 s abort. The push still goes out
  // moments later, from the same invocation — the customer is simply no longer
  // waiting on it before their receipt renders.
  //
  // Safe because delivery is at-most-once regardless of who drains:
  // claim_pos_sync_notification flips pending -> processing under a fenced
  // claim, so a deferred drain racing the cron's cannot double-send. And if the
  // isolate is torn down before the claim commits, the row is still 'pending'
  // and the next cron tick takes it — delayed, never dropped.
  await drainNotifications(async () => {
    // After the push, because a customer waiting to hear their order reached
    // the kitchen matters more than a CRM link nobody sees.
    for (const backfill of crmBackfills) await backfill();
  });

  return json({ status: 'ok', ...summary, reaped, notified, targeted }, 200);
});

/**
 * How many queued POS-lifecycle events one run will dispatch. Bounded so a
 * backlog cannot turn a sync tick into an unbounded fan-out; the next tick
 * takes the rest.
 */
const POS_NOTIFY_DRAIN_LIMIT = 20;

/**
 * How long an order whose paid-payment lookup failed waits before it can be
 * claimed again (audit F-D2-001). The cron driver ticks once a minute, so this
 * is "the next tick"; it is far inside the 10-minute POS deadline, which still
 * bounds the retries.
 */
const PAYMENT_LOOKUP_RETRY_MS = 30_000;

/**
 * Send the queued customer messages about what happened at the POS.
 *
 * WHY THIS EXISTS. `record_lazywait_sync` and `reap_stale_lazywait_syncs`
 * enqueue deduplicated `notification_log` rows (kind='pos_sync', send_status
 * 'pending') for the four lifecycle transitions, and `push-dispatch` has a
 * complete `pos_sync` action that renders and sends one. Until 2026-08-27
 * **nothing connected the two**: no cron, no trigger, no caller. Rows would have
 * sat 'pending' for ever.
 *
 * It had never shown, and the reason is worth stating: no sync has ever failed,
 * and `pos_confirmed` used to be gated behind a prior failure — so not one
 * pos_sync row had ever been written. The first genuine POS failure would have
 * been met with silence, exactly when a customer most needs to be told "we are
 * retrying, please do not order again".
 *
 * This worker is the right home. It already runs every minute, it is already the
 * thing that produces most of these events, and `order-intake` already invokes
 * it synchronously on checkout — so the confirmation push rides the same
 * invocation that created it instead of waiting for a tick.
 *
 * SAFETY. This is a pure CONSUMER: it never invents an event, it only forwards
 * rows a producer already committed. `push-dispatch` re-validates every one
 * against the order's CURRENT state (`pos_sync_status_matches`) and marks a
 * stale event 'superseded' rather than sending it, and its fenced claim makes
 * delivery at-most-once under concurrent dispatchers. So a slow or duplicated
 * drain cannot double-send and cannot send something no longer true.
 *
 * Entirely best-effort: a push problem must never affect an order. Every failure
 * is swallowed and the row is simply retried on a later tick.
 */
async function dispatchPendingPosSync(
  admin: ReturnType<typeof adminClient>,
): Promise<{ found: number; dispatched: number }> {
  const out = { found: 0, dispatched: 0 };
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = secretKey();
    if (!url || !serviceKey) return out;

    // Oldest first: a customer waiting on a failure message should not be
    // overtaken by a fresher confirmation.
    const { data: pending } = await admin
      .from('notification_log')
      .select('order_id, status')
      .eq('kind', 'pos_sync')
      .eq('send_status', 'pending')
      .order('created_at', { ascending: true })
      .limit(POS_NOTIFY_DRAIN_LIMIT);

    const rows = (pending ?? []) as Array<{ order_id: string | null; status: string | null }>;
    out.found = rows.length;

    for (const row of rows) {
      if (!row.order_id || !row.status) continue;
      try {
        const res = await fetch(internalFunctionUrl(url, 'push-dispatch'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...serviceCallHeaders(serviceKey) },
          body: JSON.stringify({ action: 'pos_sync', orderId: row.order_id, status: row.status }),
          signal: AbortSignal.timeout(8000),
        });
        // push-dispatch answers 200 for "I did not send this" too: `disabled`
        // when the push master flag is off, and `superseded`, `duplicate` or
        // `in_progress` for an event it declined (F-X08-002). Only an `ok`
        // answer is a dispatch. The row itself is untouched here: a disabled
        // answer leaves it 'pending', and push-dispatch closes it as too old if
        // the flag comes back after it has gone stale.
        if (res.ok) {
          const answer = await res.json().catch(() => null) as { status?: string } | null;
          if (answer?.status === 'ok') out.dispatched++;
        }
      } catch { /* transient; the row stays 'pending' for the next tick */ }
    }
  } catch (e) {
    console.error('pos_sync drain failed (non-fatal):', safeErr(e instanceof Error ? e.message : String(e)));
  }
  return out;
}

/** Truncate + strip anything token-shaped from an error string before storing. */
function safeErr(msg: string | null | undefined): string {
  if (!msg) return 'unknown';
  return msg.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***').slice(0, 500);
}
