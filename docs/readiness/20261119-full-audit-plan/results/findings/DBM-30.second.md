# DBM-30 second read: admin push, advisor hardening, guest variants

Second, independent read of package DBM-30 (four migrations, 1,722 lines), pinned tree `fe53628`, current tree `50a2241`. Lenses: PLAN 5.1 on every line, 5.2 for the migrations. I did not read anything under `results/` except my own two files; a directory listing showed that other DBM-30 result files exist, but I did not open them.

Method. Every line of every file was read once, consecutively. Behaviour was exercised on a clone of the local chain database (dropped afterwards): anon and authenticated grants, the three subscription RPCs, both enqueue triggers fired as a role holding no EXECUTE, claim and finalize under expired leases, the expiry and retention driver, the HMAC verifier, and a policy-dependency query across the whole schema. Recorded fingerprints were recomputed from the pinned files: sha256 prefixes `26046da81644`, `e3e265e484fd`, `24ed77fdce59` and `fbd5d5bfdfa6` match `docs/MIGRATIONS.md` (rows 101, 102, 109 and 103), and line and byte counts match (400/18474, 983/45326). No money-path function is defined here, so there is no worked-order arithmetic to record; the money-path hash guards are text constants and were not recomputed, because the local database is at the end of the chain, where the pair has moved.

No critical or high finding. Two medium findings (S001, S002), seven low, three info.

### F-DBM-30-S001 A demoted or removed admin keeps receiving closure notifications and cannot unsubscribe

- Severity: medium
- Aspect: Authorization, access-control lifecycle, Data
- Where: `supabase/migrations/20260927120000_admin_push_subscriptions.sql:67` (`admin_id ... on delete cascade` is the only cleanup), `:161-178` (`delete_admin_push_subscription` gates on `is_admin()`), `supabase/functions/admin-push-dispatch/index.ts:255-257` (sender reads every subscription row); objects `public.admin_push_subscriptions`, `public.delete_admin_push_subscription`
- Effective: yes
- What is wrong: A subscription row is tied to a profile only by a foreign key that cascades on profile deletion. Changing a profile's role (`admin_set_user_role`) does not touch the row. The sender selects `id, endpoint, p256dh, auth, lang, failure_count` from the table with no join to `profiles` and no role filter, so a former administrator's browser keeps receiving every branch closure notice (branch, item and size names, durations). The person cannot remove the subscription themselves, because `delete_admin_push_subscription` raises 42501 for anyone who is no longer `is_admin()`.
- Evidence: The delete RPC begins `if not public.is_admin() then raise exception 'Only admins may manage closure notifications'` (lines 168-171). On the local chain I subscribed as an admin, set `profiles.role` to customer, and read the table: one row remained; the delete RPC then raised `Only admins may manage closure notifications`. `admin_set_user_role` has no mention of `admin_push` in its body (`prosrc ~* 'admin_push'` is false, while the same query form finds the three RPCs' names in their own bodies, as the known positive). The sender query is `index.ts:255-257`; the only `profiles` read in that file is the caller check at `:174`.
- How to reproduce or confirm: Clone the chain database, insert an auth user and an admin profile, call `save_admin_push_subscription` under `set local role authenticated` with `test.auth_uid` and `test.is_admin` set, update the profile role to customer, select from `admin_push_subscriptions`, then call `delete_admin_push_subscription` again as that user.
- Impact: Operational information about branches and menu items continues to reach a person who has lost admin access, until their push service returns 404 or 410 (often never, for an active browser). Not customer data. The header's targeting statement ("every administrator who turned the bell on") is true only at subscription time.
- Confidence: confirmed (database half executed locally; sender half read from source at both trees). What would settle the sender half end to end: a local run of the Edge function against a demoted subscriber, which I did not do.
- Suggested fix: Direction only: join the subscription read to current admin status, or delete a person's subscriptions when their role leaves admin, and let a user delete their own row regardless of role.
- Live step implied: migration apply, and an Edge Function deploy if the sender is changed (both owner approvals under CLAUDE.md section 5).
- Fixed since the pinned commit: no. The four migration files are byte-identical in the current tree (blob ids match), no later migration in the current tree mentions `admin_push_subscriptions` (grep count 0 in the audit-trail, push-device-counts and advisor-fixes files, which are the only later files naming other admin-push objects), and `index.ts:255-257` is unchanged.

### F-DBM-30-S002 The scheduler signature verifier, the only gate on a `verify_jwt = false` function, has no database test

- Severity: medium
- Aspect: Tests, Authorization
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:551-604` (`public.verify_admin_push_dispatch_signature`); `supabase/config.toml:149-150` (`verify_jwt = false`); `supabase/tests/admin_push_closure_notifications_test.sql` (no reference)
- Effective: yes
- What is wrong: The verifier decides whether an unauthenticated HTTP request may drain the queue and send web push to every subscribed admin. A search for its name across `supabase`, `src`, `e2e` and `.github` finds only the migration, the Edge handler, and `adminPushWiring.test.ts:279`, which asserts the text `rpc('verify_admin_push_dispatch_signature'` appears in the handler. No suite calls the function: not the valid signature, wrong signature, stale timestamp, missing Vault secret, or malformed timestamp cases. The migration's own block (10.x) checks only that the secret exists.
- Evidence: `grep -rln verify_admin_push_dispatch_signature supabase src e2e .github` returns three files, none of them a SQL suite. Known positive for the search: the same command with `claim_admin_push_notifications` finds the suite at lines 494, 509, 553. I ran the function locally: a correct signature returns true; `deadbeef`, an uppercase-hex copy of the right signature, and an 11-minute-old timestamp return false; an authenticated session gets `permission denied`. Those behaviours hold, but nothing keeps them holding. The one input I tried that does not return false is S003.
- How to reproduce or confirm: Run the search above; then call the function on a clone with a Vault secret.
- Impact: A regression in the verifier (a changed concatenation, a dropped freshness bound, a comparison edit) would ship unnoticed and either lock the scheduler out or open the drain endpoint. Reaching it requires editing a later migration, so likelihood is low, but this is the access path that has no other check.
- Confidence: confirmed
- Suggested fix: Add a paired SQL case for the verifier covering valid, tampered, stale, future, malformed and unconfigured-secret inputs.
- Live step implied: none
- Fixed since the pinned commit: no. `ls supabase/tests` in the current tree still has two `admin_push` suites and neither references the function.

### F-DBM-30-S003 The verifier raises on `infinity` timestamps although its comment says malformed input is a denial

- Severity: low
- Aspect: Correctness, Inputs, Truth of comments
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:578-587`
- Effective: yes
- What is wrong: The comment says "A malformed timestamp is a denial, not an exception: this is reachable from an unauthenticated path and must not turn attacker input into a 500." Only the cast is inside the exception block. `p_timestamp = 'infinity'` (or `-infinity`) casts successfully, then `now() - v_when` on the next statements raises `cannot subtract infinite timestamps`.
- Evidence: Local call `verify_admin_push_dispatch_signature('abc','infinity','x')` returned `ERROR: cannot subtract infinite timestamps` with context `line 23 at IF`; `'notatime'` returned false as designed.
- How to reproduce or confirm: As above on a clone.
- Impact: Small. The Edge handler maps any RPC error to HTTP 401 (`index.ts:158`), so the caller sees the same answer as a bad signature. The cost is an error row in the database log per probe and a comment that overstates the guarantee. The sibling alert-dispatch verifier is described as identical in shape, so it may share the pattern; not examined here.
- Confidence: confirmed
- Suggested fix: Move the freshness test inside the guarded block, or reject non-finite timestamps explicitly.
- Live step implied: migration apply (a function body redefinition).
- Fixed since the pinned commit: no. No later migration redefines the function.

### F-DBM-30-S004 Closure notifications about the same item at two branches share a tag, so the second replaces the first in the tray

- Severity: low
- Aspect: Correctness, Truth of comments, Tests
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:238` (`'variant:' || p_variant_id::text`), `:253` (`'product:' || p_product_id::text`), `:117-119` (comment); `public/sw.js:110` (`renotify` when a tag is present); `supabase/tests/admin_push_closure_notifications_test.sql:177,213` (pin the tag shape)
- Effective: yes
- What is wrong: Every admin receives every branch's closures, and the title carries the branch name, but the tag for an item or size closure is only the product or variant id. A product closed at branch A and then at branch B within the tray's lifetime gets the same tag, so the browser replaces A's notice with B's. The delivery tag does include the branch (`:290`), which shows the intent was per-subject collapsing. The comment says only different sizes of one product are kept apart.
- Evidence: Local run: closing one product at two branches produced outbox rows 1 and 2 with titles `Item closed — Riyadh - Olaya` and `Item closed — Jeddah - Corniche` and the identical tag `product:` followed by the same product id. The paired suite asserts the tag equals `'product:' || product_id` (line 177), so a fix would break that assertion on purpose.
- How to reproduce or confirm: Fire the availability trigger for the same product at two branches on a clone and compare `tag`.
- Impact: An admin who has not opened the first notice sees only the later branch; renotify still alerts them to the second. Minor information loss.
- Confidence: confirmed for the database side; the tray replacement is standard Notification `tag` behaviour and `sw.js:110` sets `renotify`. Not observed in a browser.
- Suggested fix: Include the branch id in the item and size tags, and update the pinned test.
- Live step implied: migration apply (function redefinition); no deploy.
- Fixed since the pinned commit: no. No later migration redefines `admin_push_availability_copy`.

### F-DBM-30-S005 `save_admin_push_subscription` accepts any endpoint string, any key length, and reassigns a row to whoever names it

- Severity: low
- Aspect: Inputs, Authorization, Truth of comments
- Where: `supabase/migrations/20260927120000_admin_push_subscriptions.sql:132-137` (non-empty check only), `:139-157` (upsert and reassign), `:174-176` (delete matches untrimmed)
- Effective: yes
- What is wrong: The RPC checks only that three strings are non-blank. It accepts `http://` endpoints and 100,000-character key values, and has no cap on rows per admin. On conflict it hands the existing row to the caller and overwrites the keys; the comment justifies this as "an endpoint belongs to whoever most recently proved they hold it", but nothing is proved: knowing the string is enough. The save stores `trim(p_endpoint)` while the delete compares the raw argument, so an endpoint with surrounding whitespace saved by one call cannot be deleted by the same string.
- Evidence: Local runs as an AAL2-equivalent admin: saving `http://not-https` with two 100,000-character keys succeeded; a second admin saving the first admin's endpoint with different keys produced one row owned by the second admin carrying the replaced keys. The Edge sender's own comment confirms the gap: "`save_admin_push_subscription` checks only that the endpoint is non-empty" (`_shared/adminPush.ts`, `refusePushEndpoint` doc comment), and it compensates with a host allowlist.
- How to reproduce or confirm: See the test script described above; all three calls are single RPC invocations on a clone.
- Impact: Admin-only and AAL2-gated. The sender's allowlist, HTTPS and no-redirect rules contain the outbound-request risk, so the practical risks are row bloat and one admin silently breaking another's subscription (requires knowing the other's endpoint, which no RPC returns). Defence in depth is missing at the write boundary.
- Confidence: confirmed
- Suggested fix: Validate scheme and a length ceiling in the RPC, cap rows per admin, and decide whether takeover by endpoint is intended.
- Live step implied: migration apply.
- Fixed since the pinned commit: no (the file is unchanged; the sender-side guard exists in both trees).

### F-DBM-30-S006 Comments and headers that state more than the code does

- Severity: low
- Aspect: Truth of comments, Failure
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:717-718` (function comment on `invoke_admin_push_dispatch`), `:15-17` (header), `:838-840` (10.5 comment); `supabase/migrations/20260927120000_admin_push_subscriptions.sql:5-8`
- Effective: yes
- What is wrong: (1) The catalog comment on `invoke_admin_push_dispatch` says it "raises if Vault is incomplete once there is work". The body at `:671-693` deliberately does the opposite: records `last_error`, raises only a warning, and returns null, and its own comment explains why. (2) The header says "the verification block at the end asserts their bodies did not move" for the closure RPCs; block 10.5 only checks that the five functions exist and that their text does not contain `admin_push`, which any unrelated edit satisfies. (3) The subscriptions header says it creates "two columns' worth of configuration"; that file adds one column (`admin_push_vapid_public_key`).
- Evidence: Quoted lines above. Local run with Vault incomplete: `select public.invoke_admin_push_dispatch()` returned null with `WARNING: admin push dispatch Vault configuration is incomplete; 5 notification(s) held`, no exception.
- How to reproduce or confirm: Read the lines; run the driver on a clone whose Vault lacks the project URL secret.
- Impact: An operator reading `\df+` or the header is told that a misconfigured dispatcher fails loudly in cron history; it does not. A failure surfaces only as a held-row `last_error` and a log warning.
- Confidence: confirmed
- Suggested fix: Correct the comment text and the header sentences.
- Live step implied: a catalog comment change is a migration apply; header text alone is not live.
- Fixed since the pinned commit: no.

### F-DBM-30-S007 Queue states: `skipped` is not terminal, and an exhausted lease strands a row as `processing`

- Severity: low
- Aspect: Concurrency and idempotency, Failure, State machine
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:637-641` (expiry does not clear `claim_token`), `:498-525` (finalize fences on the token only), `:443-452` (claim), `:658-661`
- Effective: yes
- What is wrong: (a) Expiry sets `status = 'skipped'` but leaves `claim_token`. If the dispatcher that held the claim then finalizes, the fence passes and the row moves from `skipped` back to `sent` or, on a failure with attempts left, to `pending`. A terminal status is revived. (b) A dispatcher that dies during its third attempt leaves `status = 'processing'` with `attempt_count = 3`; the claim query requires `attempt_count < p_max_attempts`, so the lease is never reclaimed, no failure is recorded, and the row ends two hours later as `skipped` with `last_error = 'expired before dispatch'`, although it was dispatched.
- Evidence: Local run (c): a row 3 hours old with a live claim was set to `skipped` by `invoke_admin_push_dispatch()`; `finalize_admin_push_notification(..., 'failed', 'late')` with the original token returned true and left the row `pending`. Local run (b): a `processing` row with `attempt_count = 3` and a ten-minute-old lease was not returned by `claim_admin_push_notifications` and stayed `processing`.
- How to reproduce or confirm: As above on a clone, with rows set up by direct update.
- Impact: Small. A revived row is claimed again only before the next tick re-expires it, and the lost-notice case on a crashed final attempt has the same outcome as any lost push. The cost is misleading status and error text for whoever investigates.
- Confidence: confirmed
- Suggested fix: Clear the claim token on expiry, and let finalize act only on rows still `processing`; record a terminal failure when an exhausted lease expires.
- Live step implied: migration apply.
- Fixed since the pinned commit: no.

### F-DBM-30-S008 The `admin_push_enabled` kill switch is enforced by the cron driver and the triggers, not by the claim or the Edge drain

- Severity: info
- Aspect: Authorization, Truth of comments
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:91-92` (column comment), `:651-654` (driver), `supabase/functions/admin-push-dispatch/index.ts` (no reference to the flag)
- Effective: yes
- What is wrong: The column comment says switching it off "stops queued rows being sent". That holds for the scheduled path only. `claim_admin_push_notifications` does not read the flag and no source under `supabase/functions` or `src` mentions `admin_push_enabled` (search found nothing; the same search for `admin_push_subscriptions` in that tree finds the handler, so the search method works). A service-role call in queue mode, or a replay of a captured scheduler signature inside its ten-minute window (the nonce is not recorded), drains and sends regardless.
- Evidence: Greps described above; `index.ts:198-199` shows queue mode is open to the scheduler and service-role callers.
- How to reproduce or confirm: Set the flag false, queue a row, call the Edge function in queue mode with the service key on a local stack. Not run.
- Impact: Negligible in normal operation; rows expire after two hours.
- Confidence: likely (handler not executed)
- Suggested fix: Read the flag in the claim RPC, or state the scope in the comment.
- Live step implied: none for a comment; migration apply for a code change.
- Fixed since the pinned commit: no.

### F-DBM-30-S009 Several self-verification assertions can be satisfied without the property they name

- Severity: low
- Aspect: Tests, Correctness (PLAN 3.2: a check a comment can satisfy)
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:853-860` (10.5), `:885-887` (10.6); `supabase/migrations/20260927120000_admin_push_subscriptions.sql:344-346` (5.6)
- Effective: yes (these run at apply time and on every chain replay)
- What is wrong: 10.6 passes if the trigger source contains the text `exception when others` anywhere, including a comment, so a body that lost its guard but kept the phrase in a comment still applies. 5.6 passes if `is_admin()` appears anywhere in the source, including a comment or a branch that never runs, and does not check that the gate comes before any read or write. 10.5 does not compare the closure RPC bodies with anything (see S006). The other assertions in these files check outcomes through `has_function_privilege`, `pg_policies` and executed counts and are sound.
- Evidence: `position('is_admin()' in v_src) = 0` (line 344) and `v_src not like '%exception when others%'` (line 885) are plain substring tests on `prosrc`. A literal check: `select 'begin -- exception when others' like '%exception when others%'` is true.
- How to reproduce or confirm: Replace the guard in a copy of the trigger with a comment of the same words and run the 10.6 predicate.
- Impact: The assertions would not catch the regression they describe. The paired suite fires the real triggers (case 1-5), which does cover the guard behaviour; the apply-time block is the weaker layer.
- Confidence: confirmed (reading plus the literal check)
- Suggested fix: Strip comments before text checks, or test behaviour (fire the trigger with a forced failure).
- Live step implied: none (the migrations are already applied; a fix would be in a new file or the suite).
- Fixed since the pinned commit: no.

### F-DBM-30-S010 Foreign key `admin_push_outbox.branch_id` has no index in its own migration

- Severity: info
- Aspect: Data (PLAN 5.2: missing indexes on foreign keys)
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:106`, `:140-146`
- Effective: no
- What is wrong: `branch_id ... references public.branches(id) on delete set null` has no covering index; the two partial indexes lead with `status` and `created_at`.
- Evidence: The clone's `pg_indexes` for the table lists `admin_push_outbox_branch_id_idx`, created by `supabase/migrations/20261017120000_advisor_fixes.sql:201`, which is inside the pinned tree.
- How to reproduce or confirm: `select indexdef from pg_indexes where tablename = 'admin_push_outbox'` on the chain database.
- Impact: None today; a later migration closed it. Recorded so the file is not re-reported.
- Confidence: confirmed
- Suggested fix: None needed.
- Live step implied: none
- Fixed since the pinned commit: yes, already before it, at `20261017120000_advisor_fixes.sql:201` (same line in the current tree).

### F-DBM-30-S011 Notification copy: a zero-minute closure reads "until further notice", and an extension is announced as a new closure

- Severity: info
- Aspect: Correctness, Inputs
- Where: `supabase/migrations/20260928120000_admin_push_closure_notifications.sql:172-173` and `:190` (`p_minutes <= 0` treated as indefinite)
- Effective: yes
- What is wrong: The source event stores `duration_minutes` as `greatest(0, ceil(...))` for a closure with an end time, and null for none. The copy maps both null and 0 to "until further notice". A window shortened to now or the past yields a closure notice saying the item is closed indefinitely. Separately, `emit_branch_availability_event` logs an extend or shorten as another `closed` event, so the admin gets a fresh "was closed for N minutes" notice for an item already closed.
- Evidence: Local run: after moving `snoozed_until` to one minute in the past, outbox row 4 read `"Spicy Double Beef" was closed until further notice.` An extension to 90 minutes produced a second "was closed for 90 minutes" row.
- How to reproduce or confirm: Update `branch_product_availability.snoozed_until` on a clone as an admin, then read `admin_push_outbox`.
- Impact: Cosmetic. Whether the console's RPCs can set a past end time is unknown to me (not read: out of this package), so reachability by ordinary use is unverified.
- Confidence: confirmed for the function behaviour; reachability unknown
- Suggested fix: Treat only null as indefinite; decide whether re-windowing should notify.
- Live step implied: migration apply.
- Fixed since the pinned commit: no.

## Files read with no finding

`supabase/migrations/20260929120000_db_advisor_hardening.sql` and `supabase/migrations/20260930120000_product_variants_guest_read.sql` are clean. Checked against the effective database: both duration helpers carry a pinned `search_path` (`proconfig` shows `search_path=public`); neither enqueue trigger function is executable by `anon` or `authenticated`, and the triggers still fire when the closing role has no EXECUTE on them (my own runs of the closure scenario as the `authenticated` role queued rows after this migration's revoke, which is the claim the header says is proven elsewhere); no table in `public` grants TRUNCATE, TRIGGER or REFERENCES to a client role at the end of the chain; the three `product_variants` policies are exactly the set the migration asserts, `anon` reads the table under the role, and a dependency query over every policy that admits `anon` (16 SELECT-capable policies on this chain, the header says 17 at the time) finds none that calls a function `anon` cannot execute (known positive for the query: it finds `is_staff` in three staff policies when asked).

## What I could not verify

The money-path hash constants (`12b6816d...` and `22e2d429...`) at the point each migration ran: the local database is at the end of the chain, where those functions have moved, so I could not recompute them. The Edge function and the service worker were read only where needed to size findings S001, S004 and S008; they were not executed. Production state was not read, by rule.
