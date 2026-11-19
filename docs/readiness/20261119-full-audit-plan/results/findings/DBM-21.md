# DBM-21 findings

Package: `supabase/migrations/20260828090000_customer_order_state_inflight.sql`,
`20260831120000_watchdog_cash_order_coverage.sql`,
`20260831130000_otp_login_rate_limit.sql`,
`20260902120000_orders_index_cleanup.sql`. All four read in full. Execution was
done on a clone of `sma_chain_template` (`audit_dbm_21_1`), dropped afterwards.

No critical or high finding. None of the four files defines a money-path
function, so the §5.2 worked orders do not apply to this package (recorded in
`results/notes/schema-state/DBM-21.md`).

### F-DBM-21-001 Recorded skel fingerprint for ledger row 75 does not reproduce

- Severity: low
- Aspect: documentation truth, recorded fingerprints
- Where: docs/MIGRATIONS.md:1731 (ledger row 75, `repo skel` column and the "The `=` is earned" sentence); supabase/migrations/20260828090000_customer_order_state_inflight.sql (whole file)
- Effective: yes (the file is the effective definition of `public.customer_order_state`; the defect is in the record about it)
- What is wrong: Row 75 records `repo skel` `5a295c494ffc` and states that "§4's skeleton transform over the merged file gives `5a295c494ffc`". The transform §4 defines (docs/MIGRATIONS.md:1628-1631: remove `--` comments, all whitespace and semicolons, lowercase, MD5, first 12 hex) gives `b3aa4d444af2` for this file. The file has one commit in history (`0abfcdd`), so it has not changed since the record was made.
- Evidence: `sed 's/--.*//' <file> | tr -d '[:space:];' | tr 'A-Z' 'a-z' | md5sum | cut -c1-12` gives `b3aa4d444af2`; a Python implementation of the same transform agrees. The identical command reproduces the recorded skel for the other three files of this package: rows 76 (`c7013f5ba491`), 77 (`5e2d98510696`) and 78 (`fd3072ed0cec`), so the method is right and this one value is not. Variants tried without a match: keeping semicolons (`6676a5480987`), stripping only whole-line comments (`a72f1d96d170`), adding a trailing newline, and every contiguous line range of the file. The recorded sha256 on the same row (`d1126bcfc585`) does recompute.
- How to reproduce or confirm: run the command above from the repository root on the pinned commit for each of the four files and compare with column 4 of rows 75-78.
- Impact: Small. The `=` in the live column, and the sentence claiming it was "checked, not inferred", rest on a value nobody can reproduce, which is the stale-fingerprint pattern CLAUDE.md §8 warns about. A reader re-checking before a replay would get a mismatch and could not tell a mistaken record from a changed file. The file's own sha256 still matches, so no tampering is indicated.
- Confidence: confirmed that the documented transform does not give the recorded value; what the recorded value was computed from is unknown.
- Suggested fix: Recompute the skel for row 75 with the documented transform, record `b3aa4d444af2` along with a note saying the earlier value could not be reproduced, and check whether the live-row comparison (`=`) was made with the same wrong transform.
- Live step implied: none for the fix itself; re-confirming the live `=` would need a read-only Production read of `schema_migrations`.

### F-DBM-21-002 OTP migration header says two deploys are needed; only one was

- Severity: low
- Aspect: truth of comments
- Where: supabase/migrations/20260831130000_otp_login_rate_limit.sql:69-71
- Effective: yes (comment in the file that holds the effective `otp_begin_send`, `otp_reserve_send` and `otp_release_send`)
- What is wrong: Lines 69-71 read "APPLYING THIS IS A §5 OWNER ACTION, and it now implies TWO function deploys — `auth-send-sms-whatsapp` and `whatsapp-send-otp`. Apply this FIRST: both functions call RPCs defined here." `whatsapp-send-otp` calls `otp_begin_send` through `sendOtpViaWhatsApp` (supabase/functions/_shared/whatsappSend.ts:150-151) with an unchanged 13-argument signature, so the new body takes effect without a redeploy. Only `auth-send-sms-whatsapp` calls a new RPC (`otp_reserve_send`, supabase/functions/auth-send-sms-whatsapp/index.ts:117). CLAUDE.md §8 "CLOSED 2026-09-02", lesson 2, records that the header was wrong and that review caught it on PR #303. The file still says two.
- Evidence: the quoted lines; the grep of callers above; the `otp_begin_send` signature at lines 173-178 is the same as 20260710140000_whatsapp_otp.sql:156-161 (diffed).
- How to reproduce or confirm: `grep -rn "otp_begin_send\|otp_reserve_send" supabase/functions --include=*.ts | grep -v test`.
- Impact: An operator replaying this file, or copying its pattern, would make an unnecessary Production deploy (a §5 action). No runtime effect.
- Confidence: confirmed.
- Suggested fix: None to the applied file, since editing an applied migration changes its fingerprint. Make sure docs/WHATSAPP_LOGIN.md and the ledger row state one deploy (CLAUDE.md does), and note in the ledger that the header is known to be wrong.
- Live step implied: none.

### F-DBM-21-003 OTP send limits are per number only, with no per-IP or global ceiling

- Severity: low
- Aspect: authorization and abuse limits, cost
- Where: supabase/migrations/20260831130000_otp_login_rate_limit.sql:98-147 (`public.otp_reserve_send`), :173-228 (`public.otp_begin_send`), header :11-16
- Effective: yes (no later definition; `grep -ln "function public.otp_reserve_send(\|function public.otp_begin_send(" supabase/migrations/*.sql` lists only 20260710140000 and this file)
- What is wrong: The header names three missing controls on the login path: "no per-phone cooldown, no per-IP cap and no daily ceiling in our code. The only throttle is Supabase Auth's own project-wide SMS limit, which is dashboard state and NOT verifiable from here. Every attempt is a BILLABLE Meta authentication-template message." The migration adds only per-phone controls: every count is `where phone_e164 = p_phone`. `p_ip_hash` is stored on `otp_challenges` but never used to limit, and nothing limits sends across numbers. One caller can therefore trigger up to `max_per_day` (default 10) billable sends for each of any number of distinct Saudi numbers. Across numbers the only bound is still the unverified Supabase Auth limit the header describes.
- Evidence: lines 123-139 and 194-210 filter on `phone_e164 = p_phone` only; `grep -rln ip_hash supabase/migrations supabase/functions` finds it only as a stored column (20260710140000, this file's insert at :221-224, the retention sweep, and `whatsappSend.ts`). docs/WHATSAPP_LOGIN.md:339-344 repeats the threat statement and nowhere states the cross-number residual.
- How to reproduce or confirm: on a clone, call `otp_reserve_send` for 20 distinct synthetic numbers in a loop; every call returns `allowed = true`.
- Impact: Billing abuse (SMS-pumping style) of the Meta authentication template, limited only by Supabase Auth's project-wide SMS limit, whose value is dashboard state. No customer data is exposed.
- Confidence: likely. The per-number scope is confirmed from the code. Whether the Supabase Auth limit is tight enough to make this negligible is unknown and can only be settled from the Auth dashboard.
- Suggested fix: Read the Supabase Auth SMS rate limit and record it. Consider a per-IP-hash or global hourly ceiling in `otp_reserve_send`, and state the cross-number residual in docs/WHATSAPP_LOGIN.md either way.
- Live step implied: a read of Auth configuration (owner); any limiter change is a migration apply plus possibly an `auth-send-sms-whatsapp` deploy (§5).

### F-DBM-21-004 R12/R13 raise a permanent critical incident for an unpaid order completed outside the POS

- Severity: low
- Aspect: correctness, alerting noise, failure visibility
- Where: supabase/migrations/20260831120000_watchdog_cash_order_coverage.sql:397-403 (R12) and :420-423 (R13), `public.order_integrity_watchdog`; the same predicate is carried into 20261013120000_payment_refund_visibility.sql:627-672 and 20261016120000_refund_retry_backoff.sql:786-831 (effective)
- Effective: no for this file's definition (superseded by 20261016120000); yes for the behaviour, which was measured on the full chain and is therefore the effective definition's
- What is wrong: R12 and R13 exclude an order only when `o.status <> 'cancelled'` fails. A cash order that never reached the POS (`blocked` with, for example, `missing_item_mapping`, or `dead_letter`) and that staff fulfil by hand and advance to `delivered` still matches. Nothing on the status path changes `lazywait_sync_state`: `admin_set_order_status` mentions neither `lazywait_sync_state` nor `sync_blocked_reason`, and of the 13 triggers on `orders`, those that do are about sync and refund rather than status. So the incident stays open and critical forever. Its only exits are cancelling a delivered order or adding a time-limited entry to `order_integrity_config.excluded_order_ids`. The header (:19-20) describes the motivating orders as ones "a human cancelled by hand", which does not cover the fulfilled-by-hand case.
- Evidence: on clone `audit_dbm_21_1` (full chain, so the effective definition), inside a rolled-back transaction: inserted an order with `status = 'delivered'`, `payment_status = 'pending'`, `lazywait_sync_state = 'blocked'`, `sync_blocked_reason = 'missing_item_mapping'`, `created_at = now() - 3 days`, then `select public.order_integrity_watchdog()`. Run status `success`, and the incident `UNPAID_ORDER_NOT_SYNCED | critical | open` was created for it. `enum_range(null::public.order_status)` = `{received,preparing,ready,out_for_delivery,delivered,cancelled}`.
- How to reproduce or confirm: as above, on a fresh clone of `sma_chain_template`.
- Impact: A critical incident that can never auto-resolve, and its outbox `opened` alert after two detections, for an order the customer has already received. Repeated, this trains operators to ignore criticals from this rule. R1 and R7 have the same shape for paid orders, which predates this file.
- Confidence: confirmed for the behaviour. How often staff complete a blocked order by hand rather than cancelling it is unknown.
- Suggested fix: Exclude terminal fulfilment (`status = 'delivered'`), or give such incidents an explicit acknowledge-and-close path, for R12/R13 and their paid twins R1/R7, as an owner policy decision.
- Live step implied: a migration redefining `order_integrity_watchdog` (§5 apply).

### F-DBM-21-005 OTP advisory-lock key is not namespaced

- Severity: info
- Aspect: concurrency
- Where: supabase/migrations/20260831130000_otp_login_rate_limit.sql:115 and :189 (`pg_advisory_xact_lock(hashtext(p_phone)::bigint)`)
- Effective: yes
- What is wrong: Every other advisory-lock user in the chain either namespaces its key (`hashtext('spicymeal:place-customer-order:' || v_uid::text)`, `hashtext('spicymeal:staff-role-admin-count')`) or uses a fixed numeric constant (the watchdog's `c_lock_key`, 20260831120000:57). The OTP lock hashes the bare phone string into the same int4-valued key space. A collision would make the watchdog's `pg_try_advisory_xact_lock` record an `overlap_skipped` run, or make a place-order call wait a few milliseconds behind an OTP transaction.
- Evidence: `grep -rhn "pg_advisory\|pg_try_advisory" supabase/migrations/*.sql` lists the namespaced and constant keys. This file's two calls are the only un-namespaced dynamic keys.
- How to reproduce or confirm: by inspection; a collision cannot practically be forced.
- Impact: negligible (probability about one in 4 billion per pair; effect is a skipped run or a short wait).
- Confidence: confirmed as a convention deviation; the impact is theoretical.
- Suggested fix: Prefix the key (`hashtext('spicymeal:otp:' || p_phone)`) the next time these functions are redefined. Both must change together so they keep serialising against each other.
- Live step implied: none on its own.

## Not verified

- Production facts quoted in headers: the 45,808 / 34,622 scan counts and the
  six zero-scan indexes (20260902120000), the "63 of 65 cash orders" and the
  "R12 matches 0 rows, 4 without the exclusion" measurements (20260831120000).
  These are read-only Production facts, outside this audit's local-only scope.
- The value of Supabase Auth's project-wide SMS limit (F-DBM-21-003), which is
  dashboard state.
- The second read required for the critical tier (Phase 4) has not been done.
  `verify-coverage.mjs` reports the missing `DBM-21.second.*` files and the
  missing `## Reconciliation` section for that reason only.
