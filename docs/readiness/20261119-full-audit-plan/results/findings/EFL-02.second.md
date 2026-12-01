# EFL-02 second read: `supabase/functions/_shared/lazywait.ts`

Second, independent read of package EFL-02 (one file, 1208 lines, blob 30c41047c0e4) at the pinned commit fe53628, every line, lenses PLAN.md 5.1 and 5.4 (POS part). Current tree compared: default-branch tip 50a2241 (auditcur3).

Method: full read in three consecutive ranges; the pure functions were executed from a scratch copy outside the repository (Node 22, type stripping) against probe inputs; the retry schedule, FK paths, `order_items` CHECK and `reap_stale_lazywait_syncs` default were read from a clone of the local migration-chain database (dropped afterwards); local servers were used for one redirect probe. Nothing live was touched. I did not open anything else under `results/`.

No critical or high finding. Eight findings: four low, one low fixed since the pin, three info.

Checked and found sound (no finding): the host allowlist against suffix confusion, userinfo and backslash tricks, IP notations and trailing dot (probe: `https://apiv2.lazywait.com@evil.example/v1` and `https://evil.example\@apiv2.lazywait.com/v1` both refused); `computePosNextAttempt` against `public.pos_next_attempt_at` (attempts 1-6 give 0, 1, 3, 6, 9, 9 minutes in SQL and 0, 1, 3, 6, 9 and final in TS); `STALE_SYNC_TIMEOUT_MINUTES = 10` against the RPC default (`p_timeout_minutes integer DEFAULT 10`); the add-on decomposition `price + sum(addon.price x qty) = unitPrice` (`order_item_modifiers` has no quantity column, so quantity 1 is exact; `order_items.quantity` has `CHECK (quantity > 0)`); `round2` is the identity on every 2-decimal value from 0.00 to 19999.99 (2,000,000 values, 0 failures); `verifyWebhookSignature` is case-insensitive on the hex and fails closed on an empty secret; `posLineName` agrees with `orderLineLabel` (`apps/mobile/src/utils/format.ts:114-122`) except that the server trims the base, which cannot change a stored name.

### F-EFL-02-S001 A customer's order note can reproduce the system's "COMPLIMENTARY" label on the ticket

- Severity: low
- Aspect: Inputs, Data, Truth of comments and names (5.1 items 2, 8)
- Where: `supabase/functions/_shared/lazywait.ts:547` (`COMP_TICKET_LABEL`), `:938-945` (`orderDetails` join), `:666` (`composeItemDetails`); the note reaches it from `supabase/functions/lazywait-sync/index.ts:340`
- Effective: yes (at the pinned commit)
- What is wrong: `order_details` is one string made of the system's comp label, the system's delivery line and the customer's own note (`orders.notes`, up to 280 characters, trimmed only). The comp label is plain text, so a customer who types the same text in the note produces a ticket line that is indistinguishable from the system's. Per-item notes (`order_items.note`, up to 140 characters) reach `details` the same way, after the modifier choices. Nothing strips line breaks or bidi controls. The comment at `:479-484` presents the label as the cashier's signal that nobody is paying.
- Evidence: `lazywait.ts:938-944`: `[input.isComped ? COMP_TICKET_LABEL : null, deliveryAddress ? ... : null, orderNote].filter(Boolean).join(' — ')`. Probe on a scratch copy: `buildCreateOrderPayload({... orderDetails: COMP_TICKET_LABEL, isComped: false, money: {subtotal: 20, total: 20}})` returns `order_details` = `*** COMPLIMENTARY / ضيافة ***` with `total` 20. A note of `x\n<label>` plus U+202E also passes through unchanged. `public.order_note_normalized` (`the order-note length-limit migration (supabase/migrations, 2026-08-19):85-98`) only trims whitespace.
- How to reproduce or confirm: run `buildCreateOrderPayload` on a copy of the file with `isComped: false` and `orderDetails` equal to the exported label; read `payload.order_details`.
- Impact: only the spoofing customer's own order is affected. A cash-on-delivery or pickup order could be labelled as free to a cashier or driver reading quickly. The printed `Total` still shows the real amount, which is why this is low rather than medium.
- Confidence: confirmed for the payload; whether any cashier acts on the label alone is not testable locally.
- Suggested fix: label the customer's text as the customer's (as the current tree does), and strip line breaks and bidi controls from it.
- Live step implied: none for the pinned code; the current-tree change needs a `lazywait-sync` deploy (owner action) if not already made.
- Fixed since the pinned commit: partly. Current tree adds `CUSTOMER_NOTE_LABEL` and labels the note, always at the order level and after modifier choices at item level (`lazywait.ts:581-600`, `:703-705`, `:982-984`). Line breaks and bidi controls are still not stripped there.

### F-EFL-02-S002 `resolveLazywaitBaseUrl` accepts URLs `fetch` cannot use, and the transport turns the resulting exception into "ambiguous"

- Severity: low
- Aspect: Failure, Inputs, Truth of comments and names (5.1 items 2, 4, 8)
- Where: `lazywait.ts:176-213` (`resolveLazywaitBaseUrl`), `:1201-1204` (catch in `lazywaitFetch`), `:317-352` (`classifyCreateOrderResult`, status 0 branch)
- Effective: yes (at the pinned commit)
- What is wrong: the resolver checks protocol, then host, and returns `trimmed` with trailing slashes removed. It never looks at userinfo, query, fragment or port. A value with userinfo passes, then `fetch` throws `TypeError: Request cannot be constructed from a URL that includes credentials`. `lazywaitFetch` catches every exception and returns `status: 0`, which `classifyCreateOrderResult` maps to `ambiguous` and `confirmation_required`. The comment at `:104-110` says that outcome is "exactly what the fail-closed guard exists to prevent". The same catch also swallows a pre-send `TypeError` from an invalid `Authorization` header value (a token containing a character above U+00FF), and `lazywaitFetch`'s own header comment at `:1150-1155` says a throw is "provably not sent" only for the config path it checks.
- Evidence: probes on the scratch copy: `resolveLazywaitBaseUrl('https://user:pw@apiv2.lazywait.com/v1')` gives `{ok: true, baseUrl: 'https://user:pw@apiv2.lazywait.com/v1'}`; `'https://apiv2.lazywait.com/v1?x=1'` and `'https://apiv2.lazywait.com:8443/v1'` also give `ok: true`. `node -e "fetch('https://user:pw@apiv2.lazywait.com/v1/x')"` throws the TypeError above. `fetch(..., {headers: {Authorization: 'Bearer tokĀen'}})` throws a `TypeError` about a ByteString.
- How to reproduce or confirm: run the probes above; then call `lazywaitFetch` with `baseUrl` `https://user:pw@apiv2.lazywait.com/v1` and read the result (`status: 0`, `error` the TypeError text).
- Impact: an administrator who saves a base URL with userinfo (for example pasted from a tool that adds it) causes every new order to land in manual confirmation instead of failing as a visible configuration error. The failure is visible (orders are flagged, staff are alerted) and nothing is lost or duplicated, which keeps this low.
- Confidence: confirmed for the resolver and for `fetch`'s behaviour on Node 22; Deno's `fetch` follows the same specification but was not run (unknown).
- Suggested fix: reject userinfo, query and fragment in the resolver (and decide on port); return a distinct config outcome for a thrown `TypeError` that occurs before a request is written.
- Live step implied: none beyond a `lazywait-sync` deploy for the fix.
- Fixed since the pinned commit: no. Current tree `lazywait.ts:176-250` has no userinfo, query or port check; the new `classifyConnectFailure` (`:1161-1241`) returns null for the credentials `TypeError` (its message matches neither marker), so it still ends as status 0 and ambiguous.

### F-EFL-02-S003 A tiered line whose variant has no `lazywait_price_id` is ticketed with the cheapest tier's price id

- Severity: low
- Aspect: Correctness, Money (5.1 items 1, 7)
- Where: `lazywait.ts:842` (`priceId: variant?.lazywait_price_id ?? product?.lazywait_price_id ?? null`), `:801-806` (`ORDER_ITEM_SELECT`), `:904-906` (mapping check covers only `menuItemId`)
- Effective: yes (at the pinned commit)
- What is wrong: the comment at `:823-825` says `products.lazywait_price_id` names only the cheapest tier, so a Large would be ticketed as a Small without the variant's own id. The fallback at `:842` reproduces exactly that when the variant row has no id. The builder blocks an unmapped item (`missing_item_mapping`) but not an unmapped tier, and `lazywait-sync/index.ts` has no variant guard (grep for `variant` there returns nothing). `docs/LAZYWAIT.md:224` states the variant's id "is what Create Order sends".
- Evidence: probe: `mapOrderItemRows([{name_en: 'Wings', variant_name_en: 'Large', unit_price: 13, quantity: 1, products: {lazywait_item_id: 'i1', lazywait_price_id: 'P_SMALL', categories: null}, product_variants: {lazywait_price_id: null}, order_item_modifiers: []}])` returns `priceId: 'P_SMALL'` and `name: 'Wings — Large'`. The test file pins the fallback only for an untiered product (`lazywait.test.ts:694`) and the variant-wins case (`:714-715`), not "variant present, id null".
- How to reproduce or confirm: run the probe. To learn whether any live variant is unmapped needs a read of `product_variants` in Production, which this audit did not do (unknown).
- Impact: if such a variant exists, the ticket carries the right name and the right price but the cheapest tier's `price_id`; the POS shows the name it is sent, so the kitchen is unlikely to be misled. Low unless the POS uses `price_id` for stock or reporting.
- Confidence: likely (behaviour confirmed; existence of an unmapped live variant unknown).
- Suggested fix: block with a distinct reason, or log a warning, when `variant_id` is set and the variant has no id.
- Live step implied: none.
- Fixed since the pinned commit: no (current `lazywait.ts:881` is unchanged).

### F-EFL-02-S004 The `DEFAULT_BASE_URL` comment names a consumer that no longer exists

- Severity: low
- Aspect: Truth of comments, Dead code (5.1 items 8, 9)
- Where: `lazywait.ts:34-41` and `:43`
- Effective: yes (at the pinned commit)
- What is wrong: the comment says the constant's "one remaining consumer as a `??` default is `paymentSync.ts`", that path being under the payment freeze. `supabase/functions/_shared/paymentSync.ts` contains no `DEFAULT_BASE_URL` and no base-URL handling; since 2026-11-19 it only kicks `lazywait-sync` (`paymentSync.ts:2-24`, `:57-71`). Outside `lazywait.ts` the identifier now appears only in tests and in two comments (`lazywait-sync/index.ts:55`, `lazywaitApi.ts:872`). The exported constant holds the production host and has no production consumer.
- Evidence: `grep -c DEFAULT_BASE_URL supabase/functions/_shared/paymentSync.ts` gives 0; `grep -rn DEFAULT_BASE_URL supabase/functions` excluding tests lists only those comment lines and `lazywait.ts`. Positive control: the same grep finds the constant in `lazywait.ts:43`.
- How to reproduce or confirm: the two greps above.
- Impact: a reader is told a fail-open `??` path still exists in frozen payment code and may avoid or approve changes on that basis. No runtime effect.
- Confidence: confirmed.
- Suggested fix: reword the comment; decide whether to delete the export.
- Live step implied: none.
- Fixed since the pinned commit: no (current `lazywait.ts:37` still names `paymentSync.ts`).

### F-EFL-02-S005 At the pin, a connection that provably never opened is treated as "ambiguous" and sent to manual confirmation

- Severity: low
- Aspect: Failure, Concurrency and idempotency (5.1 items 4, 5)
- Where: `lazywait.ts:334-344` (`classifyCreateOrderResult`, status 0 branch), `:1201-1204`
- Effective: yes (at the pinned commit)
- What is wrong: every status-0 result, including DNS failure and connection refused, where no byte was written, is classified `ambiguous` with `confirmationReason` `timeout` or `connection`. The comment at `:335-336` says the request "may have reached the POS". For a refused or unresolved connection it cannot have. During a POS DNS or connect outage, each order skips the safe retry schedule and needs a human to verify it.
- Evidence: `lazywait.ts:334-344`; probe `classifyCreateOrderResult({status: 0, error: 'getaddrinfo ENOTFOUND'})` is `ambiguous`/`connection`.
- How to reproduce or confirm: run the probe.
- Impact: delayed kitchen tickets and manual work during a provider outage; no duplicate and no silent loss, since orders are flagged.
- Confidence: confirmed.
- Suggested fix: classify provable pre-connect failures as safe retries (what the current tree does).
- Live step implied: a `lazywait-sync` deploy for the current-tree change.
- Fixed since the pinned commit: yes. Current `lazywait.ts:345-353` returns `safe_retry` for `neverConnected`, with the proof in `classifyConnectFailure` (`:1161-1241`) and `:1325-1331`.

### F-EFL-02-S006 The host allowlist is checked once; `fetch` follows redirects and any port is accepted

- Severity: info
- Aspect: Inputs, Authorization (5.1 items 2, 3; 5.4 SSRF)
- Where: `lazywait.ts:208`, `:1170-1184`
- Effective: yes
- What is wrong: `lazywaitFetch` calls `fetch` with the default `redirect: 'follow'`. The allowlist is applied to the configured URL only, so a 3xx from an allowed host moves the request to a host that is not on the list. The comment at `:205-207` lists redirects among the ways a blocklist is evaded, which the allowlist does not itself address.
- Evidence: local probe on Node 22.23: a 307 from one local origin to another was followed, the POST and body were repeated, and the `Authorization` header was absent at the target (`seen: {"auth":null,"method":"POST","url":"/internal"}`). Deno was not run (unknown).
- How to reproduce or confirm: two local `http` servers, one answering 307 with a `location` on the other, and a `fetch` carrying an `Authorization` header.
- Impact: the token is not forwarded cross-origin, and exploiting this needs control of a `lazywait.com` host, so it adds little today. It would matter if `LAZYWAIT_ALLOWED_HOSTS` were widened.
- Confidence: confirmed on Node; likely on Deno.
- Suggested fix: `redirect: 'manual'` or `'error'` on these calls.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-EFL-02-S007 The `LAZYWAIT_ALLOWED_HOSTS` extension branch has no test

- Severity: info
- Aspect: Tests (5.1 item 10)
- Where: `lazywait.ts:239-246`
- Effective: yes
- What is wrong: `isAllowedLazywaitHost` reads `LAZYWAIT_ALLOWED_HOSTS` through `globalThis.Deno.env`. The allowlist tests (`lazywait.test.ts:1237-1290`) cover the default list only. A change that broke the extension (or admitted `com` from a malformed value) would pass every test.
- Evidence: positive control: `grep -c HOST_NOT_ALLOWED lazywait.test.ts` gives 2; `grep -rIl LAZYWAIT_ALLOWED_HOSTS supabase/functions` lists only `lazywait.ts`.
- How to reproduce or confirm: the two greps.
- Impact: none today (the variable is not set as far as the tree shows; Production's value is unknown).
- Confidence: confirmed.
- Suggested fix: add tests that stub `Deno.env` for a listed host, an unlisted host and an empty value.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-EFL-02-S008 The webhook signature covers the body only, and four copies of `timingSafeEqual` exist

- Severity: info
- Aspect: Concurrency and idempotency, Dead and duplicate code (5.1 items 5, 9)
- Where: `lazywait.ts:1049-1071`; duplicates at `supabase/functions/_shared/moyasar.ts:159`, `authHook.ts:58`, `whatsapp.ts:156`
- Effective: yes
- What is wrong: `verifyWebhookSignature` HMACs the message alone, with no timestamp or nonce, so a captured delivery verifies indefinitely. That is the provider's documented scheme (`:1056-1061`), so replay safety depends on the handler (package EFL-05, not judged here). Separately, the same comparison is written four times.
- Evidence: `lazywait.ts:1066-1069`; the `grep -rn "function timingSafeEqual"` output for the three other paths.
- How to reproduce or confirm: the grep; for replay, read `lazywait-webhook/index.ts`.
- Impact: none by itself.
- Confidence: confirmed for the primitive; handler behaviour unknown from this read.
- Suggested fix: share one implementation; confirm the handler is idempotent on repeated deliveries.
- Live step implied: none.
- Fixed since the pinned commit: no.
