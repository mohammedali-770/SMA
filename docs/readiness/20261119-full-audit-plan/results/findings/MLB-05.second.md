# MLB-05 second read: findings

Package MLB-05: `apps/mobile/src/services/api.ts` (788 lines) and `apps/mobile/src/services/catalogVariantAvailability.test.ts` (65 lines). Pinned tree: `fe53628` plus the plan. Current tree compared: `50a2241` (`auditcur3`). Lenses: PLAN 5.1 on every line and 5.5. Independent read: nothing under `results/` was opened except the two files this reader wrote.

The only differences between the pinned and current `api.ts` are two hunks: `auth.signOut` now throws on error, and `checkout.sessionTotal` was added. The test file is identical.

Local execution: a probe of the installed `@supabase/auth-js` 2.110.0 with a failing `fetch` (scratch script, not in the repository) and catalog queries against a clone of `sma_chain_template` (dropped afterwards). Nothing live was touched.

### F-MLB-05-S001 `auth.myProfile` reports "no profile" when the network fails, so the profile cache is treated as authoritatively empty

- Severity: medium
- Aspect: correctness, failure handling, session and storage (5.5)
- Where: `apps/mobile/src/services/api.ts:96-100` (`auth.myProfile`); consumer `apps/mobile/src/store/AuthProvider.tsx:73-77` and `apps/mobile/src/store/profileCache.ts:44-45`
- Effective: yes
- What is wrong: `myProfile` destructures `const { data: { user } } = await supabase.auth.getUser();` and returns `null` when `user` is falsy, ignoring the `error` field. On a network failure `getUser()` does not throw: it returns `{ data: { user: null }, error: AuthRetryableFetchError }`. `myProfile` therefore returns `null` instead of throwing. `AuthProvider.loadProfile` treats a return as success: `// \`null\` here is authoritative (no profile row)`followed by`dispatch({ type: 'fetch_success', userId: uid, profile: row ? mapProfile(row) : null })`. The reducer then replaces the cached profile with `null` (`return event.userId === state.userId ? { userId: state.userId, profile: event.profile } : state;`). The `catch` branch that keeps the last known profile and schedules bounded retries (`dispatch({ type: 'fetch_failure' ... })`, `profileRetryDelayMs`) is never reached for this failure. `profileCache.ts`header states the intended rule: "A TRANSIENT fetch failure never downgrades a signed-in customer to 'Guest' / 0 loyalty points". The`getUser()`path breaks that rule, and`profileCache.test.ts` cannot catch it because it tests the pure reducer only.
- Evidence: `api.ts:97-98`: `const { data: { user } } = await supabase.auth.getUser(); if (!user) return null;`. `AuthProvider.tsx:75-77`: `const row = await auth.myProfile(); ... dispatch({ type: 'fetch_success', userId: uid, profile: row ? mapProfile(row) : null });`. Probe with the installed auth-js 2.110.0, a stored valid session and a `fetch` that rejects with `TypeError('Network request failed')` (React Native's wording): output `getUser -> {"user":null,"errName":"AuthRetryableFetchError","errMsg":"Network request failed"}`. Source: `node_modules/@supabase/auth-js/src/GoTrueClient.ts:3166-3177` (`catch (error) { if (isAuthError(error)) { ... return this._returnResult({ data: { user: null }, error }) } throw error }`).
- How to reproduce or confirm: run a Node script that builds a supabase-js client with in-memory storage holding a non-expired session and `global.fetch` set to a function that throws, then call `await supabase.auth.getUser()`. Observe `data.user === null` and `error.name === 'AuthRetryableFetchError'`. For the app, cold-start the customer app in airplane mode with a persisted session and watch the profile screen: name and loyalty points show as the guest values, and no retry is scheduled. This second step was not executed (no device or simulator), so the app-level symptom is confirmed by reading and by the probe, not by running the app.
- Impact: a signed-in customer who opens the app, or triggers `refreshProfile`, with a poor connection sees the guest name and 0 loyalty points until the next auth event or manual refresh. Any UI that gates the points redemption switch on the cached balance hides it. Charges are unaffected: `place_order` reads the real balance server-side. Also, a successful read of the cached profile that is wiped mid-session defeats the cache's stated purpose.
- Confidence: confirmed for the SDK behaviour and the code path; the visible symptom is likely (not run on a device).
- Suggested fix: have `myProfile` throw when `getUser()` returns an error that is not a session-missing or 401, or read the user id from the already-loaded session (`getSession`) instead of a network round trip; add a test that feeds a `getUser` error through `loadProfile`.
- Live step implied: none (client change; ships in the next EAS build).
- Fixed since the pinned commit: no. Current `apps/mobile/src/services/api.ts:102-106` is unchanged, and `AuthProvider.tsx` and `profileCache.ts` are byte-identical to the pinned copies.

### F-MLB-05-S002 `auth.signOut` discards the SDK's error, so a failed sign-out looks successful while the session stays stored

- Severity: medium
- Aspect: session and storage (5.5), failure handling, data
- Where: `apps/mobile/src/services/api.ts:93-95` (`auth.signOut`); callers `apps/mobile/src/store/AuthProvider.tsx:149-157`, `apps/mobile/src/features/account/DeleteAccountScreen.tsx:145-152`
- Effective: yes (in the pinned tree)
- What is wrong: `async signOut() { await supabase.auth.signOut(); }` ignores the returned `{ error }`. In auth-js 2.110.0 `_signOut` returns the error without removing the local session when the server call fails with anything other than a 401, 403 or 404 (`GoTrueClient.ts:3972-3984`, then `_removeSession()` is only reached on success). `AuthProvider.signOut` then runs `dispatch({ type: 'signed_out' }); setUserId(null); setStatus('signed_out');` unconditionally, so the UI shows the guest state over a session that is still persisted and still valid. Account deletion calls the same path after it has asked for the deletion (`DeleteAccountScreen.finish`: `await signOut(); router.replace('/(auth)/login');`).
- Evidence: `api.ts:93-95` quoted above. Probe: with a stored session and a failing `fetch`, `supabase.auth.signOut()` returned `AuthRetryableFetchError` and the session was still in storage (`signOut error -> AuthRetryableFetchError | session still stored: true`). `DeleteAccountScreen.tsx:150-151`: `await deactivateThisDevice(); await signOut();`, and the comment above it says "safety must not depend on the customer pressing Done".
- How to reproduce or confirm: same probe as S001, calling `signOut()` instead of `getUser()` and checking that the storage key is still present.
- Impact: on a shared phone, the first customer signs out while offline; the screen says signed out, but the next launch restores that customer's session and the second person is inside the first person's account, with their addresses, orders and push registration. After an account-deletion request the session of an account queued for deletion also stays usable until the lock the migration describes takes effect. Needs a failed network call at the moment of sign-out, an ordinary condition for a mobile app.
- Confidence: confirmed (SDK source and probe).
- Suggested fix: throw on `error` and let the UI keep the signed-in state and say so (what the current tree does at the API layer).
- Live step implied: none.
- Fixed since the pinned commit: yes. Current `apps/mobile/src/services/api.ts:98-101`: `const { error } = await supabase.auth.signOut(); if (error) throw new Error(error.message);`. Whether the callers (`AuthProvider.tsx:149`, `ProfileScreen.tsx:90`, `DeleteAccountScreen.tsx:151`) handle the new throw is outside this package; `AuthProvider.signOut` is unchanged and lets it propagate before touching state, which is the correct order.

### F-MLB-05-S003 `variantAvailability` turns every read failure into "no size is closed", and the foreground refresh uses that answer as a confirmed fresh snapshot

- Severity: medium
- Aspect: correctness, failure handling, trust boundary (5.5), tests
- Where: `apps/mobile/src/services/api.ts:181-187` (`catalog.variantAvailability`); consumers `apps/mobile/src/store/CatalogProvider.tsx:253-272` (`refreshAvailability`) and `apps/mobile/src/features/checkout/CheckoutScreen.tsx:736-749`; test `apps/mobile/src/services/catalogVariantAvailability.test.ts:47-50`
- Effective: yes once per-size closing is in use (`app_settings.variant_closing_enabled` and rows in `branch_variant_availability`); inert while the table is empty
- What is wrong: the function swallows every error (`if (error) return [];`) to survive a database that lacks the table at first launch. That is correct for the initial `catalog.all()` load. `refreshAvailability` reuses the same function inside `Promise.all([catalog.availability(), catalog.modifierAvailability(), catalog.variantAvailability(), catalog.branches()])`. The product and modifier reads throw on failure, and the `catch` returns `null`, which the checkout treats as "could not check" (`CheckoutScreen.tsx:~734`: "A failed refresh returns null; in that case say nothing and let the server remain the authority"). The size read cannot take that route: when it alone fails (a 401 after token expiry, a timeout, a 5xx), `varRows` is `[]`, the refresh builds `variants: buildVariantAvailabilityMatrix([])`, then `setVariantAvailability(next.variants)` replaces every known closed size with open, and returns `next` as a successful snapshot. The pre-check `validateCartForBranch(... availabilityLookup(fresh.variants))` then passes a cart containing a closed size. Of the three availability reads, only this one fails open into a "fresh" answer.
- Evidence: `api.ts:181-187`: `const { data, error } = await supabase.from('branch_variant_availability').select(...); if (error) return []; return (data ?? []) as DbBranchVariantAvailability[];`. `CatalogProvider.tsx:256-263` and `:270-272`: `catalog.variantAvailability(),` ... `variants: buildVariantAvailabilityMatrix(varRows),` ... `setVariantAvailability(next.variants);`. The unit test pins the swallow for every error (`'returns [] when the read is refused'`, line 47) and never exercises the refresh path, so nothing would fail if the overwrite were reached.
- How to reproduce or confirm: in a vitest case, mock `catalog.variantAvailability` to resolve `[]` while the other three reads return data, call the provider's `refreshAvailability` after seeding a closed size, and assert the closed size is still closed (it will not be). Not executed here: the provider needs a React Native render harness; this is confirmed by reading and by the shapes of the calls.
- Impact: a customer whose connection briefly drops a single request sees a closed size reappear on the menu, and the checkout pre-check no longer names it. The order is still refused by `place_order` (the code's own comment says the server is authoritative), so the customer meets a refusal at the payment step instead of the named "sold out" message. CLAUDE.md records that a generic error at the payment step is what the app shows for server refusals it does not recognise. No money moves.
- Confidence: confirmed by reading; the transient-failure trigger is realistic but was not observed on a device.
- Suggested fix: swallow only the "table missing" error codes on the initial load, or let the refresh path distinguish "read failed" (return null from `refreshAvailability`, keep the existing matrix) from "read succeeded with no rows".
- Live step implied: none.
- Fixed since the pinned commit: no. Current `api.ts:187-193` and `CatalogProvider.tsx:256-272` are unchanged.

### F-MLB-05-S004 Request and type contracts drift from the wire: `PlaceOrderInput.items` omits `note`, the same shape is declared twice, and `DbOrder` is imported but unused

- Severity: low
- Aspect: truth of types and names, duplicate and dead code, inputs
- Where: `apps/mobile/src/services/api.ts:280` (`items: { product_id: string; quantity: number; variant_id?: string; modifier_ids?: string[] }[]`), `apps/mobile/src/features/cart/cartOrderBody.ts:9-15` (`OrderItemInput`), `apps/mobile/src/store/CartProvider.tsx:21`, `apps/mobile/src/services/api.ts:32` and `:475-484` (`invokePaymentFn` vs `functionErrorText` at `:315-322`)
- Effective: yes (types only; runtime behaviour is correct today)
- What is wrong: the per-line note travels to `order-intake` and `begin_checkout_session` as `note` on each item (`cartOrderBody.ts:30` `...(it.note ? { note: it.note } : {})`; `compute_order_snapshot` reads `v_item ->> 'note'`), but the contract the API layer publishes, `PlaceOrderInput`, does not list it. It is accepted at the call site only because `CheckoutScreen` builds `orderInput` as an untyped local object, so TypeScript runs no excess-property check. A future change that copies listed fields (for example when a mapper is added) drops customer notes without any compiler or test failure. The same item shape exists three times (`api.ts:280`, `OrderItemInput`, `CartValue.toOrderItems`). `invokePaymentFn` re-implements `functionErrorText` with a weaker guard (`if (b?.error) msg = b.error;` instead of a `typeof === 'string'` check), so an object-valued `error` would become the message `[object Object]`. `DbOrder` is imported at `api.ts:32` and appears only in a comment (the method that used it was removed), and the current tree still imports it.
- Evidence: the quoted lines above. Search for the unused import: `grep -n "DbOrder" apps/mobile/src/services/api.ts` returns line 32 (import) and line 327 (inside a `//` comment) only; the search term was checked against a known positive (`DbPushDevice`, which returns import and use sites).
- How to reproduce or confirm: read the files; run `grep -n "DbOrder\b" api.ts`.
- Impact: maintainability and a latent silent-drop risk for item notes, a customer-visible feature (kitchen notes). No runtime defect today.
- Confidence: confirmed
- Suggested fix: import `OrderItemInput` from `cartOrderBody.ts` for `PlaceOrderInput.items`; make `invokePaymentFn` use `functionErrorText`; drop the unused import.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `api.ts:286` (`items:` shape without `note`), `:32` (`DbOrder` import) are unchanged.

### F-MLB-05-S005 Comments that no longer describe the code, on the push and loyalty paths

- Severity: low
- Aspect: truth of comments, notifications (5.5)
- Where: `apps/mobile/src/services/api.ts:697-702`, `:727`, `:233`, `:578`
- Effective: yes (documentation only)
- What is wrong: (a) `:727` `/** Deactivate THIS device's token (sign-out path; works across owners). */`: since `20260919120000_security_audit_db_hardening.sql:171-176` the RPC is scoped (`where expo_push_token = trim(p_token) and customer_id = auth.uid();`), so it no longer works across owners, and sign-out no longer calls it at all (CLAUDE.md section 7 says sign-out leaves the row alone); its callers are the Profile opt-out (`NotificationSettings.tsx:99`) and account deletion (`DeleteAccountScreen.tsx:149`). (b) `:697-702` says registration "happens ONLY after the customer turns a notification toggle on (clear-context permission flow)"; the live flow also registers on first-run consent and at sign-in claim (CLAUDE.md section 7 amendment of 2026-11-10; `usePushDeviceSync`), and marketing is opt-out. A reader who trusts this comment would conclude a customer is registered only after an explicit toggle, which is the premise the old opt-in rule rested on. (c) `:233` "same reason as `readLoyaltyPickupOnly` above": no such function exists; it was replaced by `readLoyaltyRedemption` (`:217`, whose own comment at `:205` says so). (d) `:578` says `refreshAvailability` is "a few lines earlier in the same function"; it is in `CatalogProvider.tsx:225`.
- Evidence: the lines quoted above, and `grep -rn "readLoyaltyPickupOnly" apps/mobile/src` returns `api.ts:206` (history comment), `api.ts:233` and `loyaltySettingsReread.test.ts:279` (a test asserting its absence) and no definition; the search was checked on a known positive, `readLoyaltyExpiry`, which returns its definition at `api.ts:238` and its use at `ProfileScreen.tsx:68`.
- How to reproduce or confirm: read the lines against the migration and call sites cited.
- Impact: low; the push-consent comment is the one that could mislead a reviewer about the opt-out model that CLAUDE.md section 7 records as an accepted store-review exposure.
- Confidence: confirmed
- Suggested fix: update the four comments; state the actual registration paths and owner-scoped deactivation.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `api.ts:753` (deactivate comment), `:239` and `:605` are unchanged.

### F-MLB-05-S006 Three anon-readable availability and link tables are read with `select('*')`, sending operational columns to every device

- Severity: low
- Aspect: data, trust boundary (5.5)
- Where: `apps/mobile/src/services/api.ts:144-154` (`productModifierGroups`, `availability`, `modifierAvailability`); policy text at `:117-121`; `apps/mobile/src/lib/catalogSelect.ts:1-12`
- Effective: yes
- What is wrong: `catalogSelect.ts` states the rule, "The menu was read with `select('*')`, which sent every column of every row to every device, guest or signed in", and the comment at `api.ts:117` says explicit lists are used for the menu tables. Three anon-readable tables are still read with `*`. Measured on a clone of the migration chain: `branch_product_availability` and `branch_modifier_availability` carry `reason_code` (one of `out_of_stock`, `supplier_delay`, `equipment_down`, `quality_hold`, `other`), `source` (`manual` or `lazywait`), `changed_at` and `updated_at`, all of which reach a signed-out device; the declared TypeScript types read only three fields (`types/db.ts:93-94`). `anon` holds table-level SELECT on both tables (`information_schema.role_table_grants`). The sibling read added later, `variantAvailability`, uses an explicit column list, so the inconsistency is within the same section.
- Evidence: `api.ts:153` `await supabase.from('branch_product_availability').select('*')` and `:154`; psql on `audit_mlb_05_s1`: columns `reason_code`, `changed_at`, `source` present, and `branch_product_availability|anon|SELECT`.
- How to reproduce or confirm: build the chain database, `select column_name from information_schema.columns where table_name='branch_product_availability'`, and `\dp` for the anon grant; or call the REST endpoint as anon.
- Impact: low today (kitchen reason codes such as "equipment_down" are visible to anyone, which discloses operational state, not personal data). It matters later: any column added to these tables, such as an `updated_by` staff id (the exact case `catalogSelect.ts` records for `payment_updated_by`), reaches every anonymous device automatically, with no change to the app.
- Confidence: confirmed
- Suggested fix: explicit lists in `catalogSelect.ts` for the three tables, covered by the existing contract test.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `api.ts:151`, `:153`, `:160` still use `select('*')`.

## Checked and found sound (no finding)

- `placeAndSync` passes `branchId`, `orderType`, `items`, `addressId`, `couponCode`, `notes`, `loyaltyPoints`, `idempotencyKey`, `paymentMethod` and `order-intake` reads the same names (`supabase/functions/order-intake/index.ts:314-320`); the idempotency key is the cart's key (`CheckoutScreen.tsx:868`).
- RPC argument names match the live signatures for `begin_checkout_session` (8 args, `p_idempotency_key uuid`), `preview_loyalty_points` (6 args, returns `jsonb` with `loyalty_points_earned` and `loyalty_points_redeemed`), `register_push_device` (5 args), `deactivate_push_device`, `request_customer_pos_resend`, `validate_coupon` (returns a table, so `rows[0]` is right), `export_my_data` and `whatsapp_login_enabled`, checked with `pg_get_function_arguments` on the chain clone.
- `accountDeletion.current` lists exactly the in-flight statuses of the `account_deletion_requests` CHECK (terminal ones `completed` and `failed` excluded).
- `legal.byType` `.maybeSingle()` is safe: `legal_documents_document_type_key` is a unique index.
- `catalogVariantAvailability.test.ts` checks what it claims (error, refusal, null data, one table); its mock shape (`from().select()` resolving a promise) matches the real call chain. Its gap is S003.
