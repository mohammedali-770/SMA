# DOW-01 slice 3 findings: docs/OWNER_ACTIONS.md lines 3011-4566

Package file: `docs/OWNER_ACTIONS.md` (5791 lines, blob dc509ecf7879). Slice 3 of 4, lines 3011-4566, read in full in five consecutive ranges: 3011-3410, 3411-3800, 3801-4185, 4186-4375, 4376-4566. No other lines of the package file were read for audit purposes. Two cross-references were resolved outside the slice: the current tree's line numbers (below) and section 60 of the pinned file (lines 5681-5690, to confirm what the testing-phase switch is); I did not audit those lines.

The slice covers the tail of section 35 (the Arabic copy read), sections 36 to 46 in full, and the opening of section 47 up to the start of the text of step 47.10 (the Moyasar go-live checklist). Current code is the default-branch tip `50a2241` (`wt/auditcur3`, 6167 lines in this file). Between the pinned and current copies, the only differences inside this slice are: seven added Arabic-copy paragraphs in section 35 (current lines 3127-3239), a "Newest read, 2026-11-24" paragraph at current line 4358, three past-tense edits to the 2026-11-13 progress notes (current lines 4368, 4390 and 4412), and one added sentence at current line 4682. Everything else in the slice is byte-identical.

Method. I read each line, then checked every claim that can be checked offline against the pinned tree (`wt/auditplan`) and the current tree:

- every backticked path and Markdown link in the slice resolves (a script over lines 3011-4566; the only misses were bare file names, each of which exists under its full path: `paymentSync.ts`, `smtpTarget.ts`, `deployFunctionsWiring.test.ts`, `CheckoutScreen.tsx`, `ReportsPanel.tsx`);
- the 37 Arabic `payattn_*` strings in section 35 against `src/components/admin/adminLocales.ts` (script: 37 checked, 0 differ), the three `oc_*` strings against `apps/mobile/src/i18n/strings.ts`, the summary-line string against `dataExport.ts:137`, the two refund reasons against `supabase/migrations/*_export_my_data_payments.sql:551-552`, the Operations Health line against `healthView.ts:163-166`, and the five per-size strings of section 40.4 against `opsStrings.ts` and `strings.ts`: all identical;
- the recorded fingerprint of the Moyasar provider migration (section 47.2): `sha256sum` gives `4c0123c91969...`, 274 lines, 14529 bytes, exactly as written;
- `verify_jwt` for all seven payment functions, `email-test-config`, `operations-alert-dispatch` and `admin-push-dispatch` against `supabase/config.toml:22-150` (section 47.4 and section 41.4): all match;
- section 47.3's list of what `moyasar_only_payments` changes against that file (the 1.00 SAR floor at `:271` and `:386`, the 50-per-line cap at `:272`, the money-path hash pair asserted at `:190-202`) and the ordering guards of sections 47.2, 47.3 and 47.5 (`:153-164` and the drop file's `:58-63`): all present;
- section 41: `scripts/generate-vapid-keys.mjs` prints the two lines the section describes; the admin-push migrations create `admin_push_vapid_public_key`, `admin_push_enabled` and the two Vault secrets named in 41.7 (`*_admin_push_closure_notifications.sql:89,741-759`); the function answers `not_configured`, `misconfigured` and `no_subscriptions` as 41.3-41.4 say (`admin-push-dispatch/index.ts:226,233,250,272`); the fallback subject is as stated (`:74`);
- section 46: the four push-service hosts (`_shared/adminPush.ts:261-265`) and `SMTP_ALLOWED_HOSTS` (`_shared/smtpTarget.ts:28,141`);
- section 40.1: the flag does not gate the two RPCs, which authorise on `is_admin() or is_branch_operator(...)` (`*_branch_variant_availability.sql:279,340`); no later migration consults `variant_closing_enabled` (the only other mention is the audit-trail column list), so the statement still holds at the current tip;
- section 44: `whatsapp_message_logs` has no sweep in either tree (only erasure deletes, `*_account_deletion.sql:280` and later), as item 3 says; `INCIDENT_RESPONSE.md` section 10b exists and says what item 1 says; the three location uses of section 43 exist in `OrderTypeSelectScreen.tsx`, `CheckoutScreen.tsx` and `LocationPickerMap.tsx`;
- section 42 and 47.4: 24 function directories are present in the repository, 17 non-payment and 7 payment (the live count of 25 includes the source-less `latency-probe` stub, section 37); the cross-document counts in `docs/SUPABASE_API_KEYS.md` and `docs/readiness/20261113-card-payments-gaps.md` (31 gaps = 12 + 9 + 10) agree with section 47's intro;
- ledger rows and live version stamps in sections 40.1, 41.1 and 47.2 to 47.5 agree with `CLAUDE.md` section 8 (rows 97-101) and `docs/MIGRATIONS.md` rows 97, 100, 101 and 114-116 (the time of day in each version stamp matches the time written next to it).

Not verifiable offline, left for Phase 7 (all live state): every "read live" figure in sections 36, 40, 41 and 47 (coupon rows, device counts, outbox counts, order counts, deployed versions and byte-identity of deployed bundles, secret lengths, the payment row's state, the Vault secret names); whether the Play service account of section 38 step 5 now exists; the Play and Apple deadlines in section 45 (they are quoted from vendor pages, which I did not fetch); and the legal citations in section 44 (SDAIA article numbers and the consultation dates).

## Findings

### F-DOW-01-S3-001 Section 47 says customer checkout is refused in TEST mode, so a test card can never pay a real order; the code lets a secret switch override that, and the console accepts test mode

- Severity: medium
- Aspect: Documentation truth (X17), payments (X03)
- Where: `docs/OWNER_ACTIONS.md:4322-4323` (47.1), `:4420-4422` (47.4), `:4501-4503` and `:4505-4508` (47.9)
- Effective: yes
- What is wrong: four passages state the TEST-mode refusal as an unconditional property, and one of them uses it as the reason a step is safe. At the pinned commit the refusal is conditional: `payment-initiate` and the confirmation both give way when the Edge Function secret `PAYMENT_ALLOW_TEST_CHECKOUT` is the string `true`, and at that commit the switch admitted every signed-in customer. The console no longer requires live mode either.
- Evidence:
  - `docs/OWNER_ACTIONS.md:4322-4323`: "Settings → Payment Methods lets Online Payment be switched **on** only while the payment row is enabled, names Moyasar and is in live mode."
  - `src/lib/onlinePaymentGate.ts:31-33`: `const mode = String(row.public_config?.mode ?? '').toLowerCase(); return mode === 'live' || mode === 'test';` and `src/components/admin/SettingsPanel.tsx:86` ("in live or test mode"), `:95` (the refusal text a user sees: "Enable Moyasar first, in live or test mode.").
  - `docs/OWNER_ACTIONS.md:4420-4422`: "Customer checkout stays refused while the row is in TEST mode: `payment-initiate` answers `{status:'disabled', reason:'test_mode'}`."
  - `docs/OWNER_ACTIONS.md:4501-4503`: "Customer checkout is refused in TEST mode by design, so a test card can never pay for a real order." Lines 4505-4508: "Enable it here, in TEST mode. That lets no customer pay, because the Online Payment switch stays off and `payment-initiate` refuses customer checkout in TEST mode."
  - `supabase/functions/payment-initiate/index.ts:354-355`: "Both checks give way only to the testing-phase switch PAYMENT_ALLOW_TEST_CHECKOUT"; `:378-379`: `return attemptMode === 'test' && configuredMode === 'test' && allowTestModeCheckout();`. `supabase/functions/_shared/paymentTestCheckout.ts:7-10` (pinned): "Both refusals stay exactly as they are unless the Edge Function secret PAYMENT_ALLOW_TEST_CHECKOUT is the exact string 'true'"; `:24-25`: `return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true';` with no customer condition.
  - The same defect, found from the code side, is `F-EFP-05-001` in `results/findings/EFP-05.md:58`.
- How to reproduce or confirm: `sed -n 4322,4323p docs/OWNER_ACTIONS.md`, then `sed -n 10,34p src/lib/onlinePaymentGate.ts` and `sed -n 374,380p supabase/functions/payment-initiate/index.ts`. Section 60 of the same file (pinned line 5681, current line 5808) documents the switch, so the document contradicts itself.
- Impact: an operator or agent following 47.9 (enable the payment row in TEST mode because "no customer can pay") or reading 47.1 (the console only allows the switch in live mode) is told the opposite of what the code does once the secret is set. The test-card path then lets real food reach a kitchen for no money. The statements were true on 2026-11-13, when they were written, and the 47.9 text carries that date; the defect is that they are phrased as a standing guarantee and were not revisited when the switch was added on 2026-11-18.
- Confidence: confirmed (code and document read side by side). Whether the secret is set today is live state and unknown.
- Suggested fix: add "unless `PAYMENT_ALLOW_TEST_CHECKOUT` is set (section 60)" to each passage, or mark them as the 2026-11-13 position; correct 47.1 to "live or test mode".
- Live step implied: none for the document. Checking and unsetting the secret is a section 5 action and is the code finding's subject.
- Fixed since the pinned commit: partly. The code was narrowed on 2026-11-22 so that the switch also needs a listed customer (`supabase/functions/_shared/paymentTestCheckout.ts:10-22` at `50a2241`; `payment-initiate/index.ts:424`). The document passages are unchanged at the current tip (`docs/OWNER_ACTIONS.md:4436-4437`, `:4535-4537`, `:4616-4618`, `:4620-4623`), and the console still accepts test mode (`SettingsPanel.tsx:87,96`).

### F-DOW-01-S3-002 Progress notes at the head of section 47 say online payment is off, the refund job inactive, and that step 47.10 is next

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:4245`, `:4253`, `:4275`, `:4297`
- Effective: yes
- What is wrong: the lines are dated 2026-11-13 and their wording is present tense: "**Online Payment is still off**" (4253), "Card payments are still off: the payment row is **disabled**" (4275-4276), "the `payment-refund-worker` cron job is inactive" (4297), "47.7-47.9 are DONE, and 47.10 is next" (4245). The section also says "**Every numbered step below is its own CLAUDE.md section 5 approval**" and records nothing about steps 47.10 to 47.19 in the first part of the section. The current copy of the file shows how far the state moved: online payment on, the refund cron job active, 19 online orders paid.
- Evidence: `docs/OWNER_ACTIONS.md:4253`: "check rather than a switch. Online Payment is still off. Evidence: CLAUDE.md §6." The current tip adds at `docs/OWNER_ACTIONS.md:4358`: "**Newest read, 2026-11-24 ...: `app_settings.online_payment_enabled` is TRUE, the `payment-refund-worker` cron job is ACTIVE, and 19 online orders have `payment_status` paid.** This supersedes 'Online Payment is still off' ... Of steps 47.10 to 47.19 only 47.16 carries a DONE mark; how and when the others were done, if they were, is not recorded in this section".
- How to reproduce or confirm: `diff` the slice against the same range in the current tree (three single-line edits and one added paragraph, listed at the top of this file).
- Impact: a reader of the pinned copy who relies on the headline paragraph believes card payments are off and the section 6 freeze position has not moved. The dated notes are history kept on purpose, so this is low, but the note that supersedes them is the only reader of the live state and is absent at the pinned commit.
- Confidence: confirmed for the text; the live state at the pinned date is unknown.
- Suggested fix: give the progress block a single "state as of" line at its head that is rewritten at each step, and keep older notes under a "superseded" heading.
- Live step implied: none
- Fixed since the pinned commit: partly. `docs/OWNER_ACTIONS.md:4358` (new paragraph), `:4368` ("Online Payment was still off at that read"), `:4390`, `:4412` now say so. The heading line "47.7-47.9 are DONE, and 47.10 is next" is unchanged at `:4360`.

### F-DOW-01-S3-003 Section 45 says sections 43 and 44 are "taken by the PDPL work in an open pull request"; both are in this file

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:4120-4121`
- Effective: yes
- What is wrong: the sentence explains why the numbering skips from 42 to 45 when section 45 was written in parallel with the PDPL work. Sections 43 ("Privacy policy — device location", line 3966) and 44 ("PDPL", line 4002) are now immediately above it, so the sentence names an open pull request that has merged and describes a gap that does not exist.
- Evidence: `docs/OWNER_ACTIONS.md:4120-4121`: "(§43 and §44 are taken by the PDPL work in an open pull request.)"; the headings at `:3966` and `:4002`.
- How to reproduce or confirm: `grep -n "taken by the PDPL work\|^## 43\.\|^## 44\." docs/OWNER_ACTIONS.md`.
- Impact: none beyond a stale sentence that suggests unfinished work.
- Confidence: confirmed
- Suggested fix: delete the parenthesis.
- Live step implied: none
- Fixed since the pinned commit: no. Present at `docs/OWNER_ACTIONS.md:4233-4234` at `50a2241`.

### F-DOW-01-S3-004 Section 38 step 5 has a sentence with no verb, and a following paragraph refers to "that prerequisite" which is no longer named

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:3289-3290`, `:3294-3296`
- Effective: yes
- What is wrong: step 5 ends with a bare list of two commands: "`eas credentials --platform android`, or a path in `eas.json`. **Do not commit the key itself**". It no longer says what to do with them (upload the key to EAS) because the section was cut from 461 lines (line 3239 says so) and the clause that carried the verb was removed. Directly after the step list, "**That prerequisite is now satisfied, and the ordering it warned about was already reversed.**" refers to a prerequisite and a warned ordering that the shortened section does not contain; the reader has to guess it means the section 34 privacy-policy correction.
- Evidence: `docs/OWNER_ACTIONS.md:3289`: "`eas credentials --platform android`, or a path in `eas.json`. **Do not commit"; `:3294`: "**That prerequisite is now satisfied, and the ordering it warned about was".
- How to reproduce or confirm: `sed -n 3274,3302p docs/OWNER_ACTIONS.md`.
- Impact: step 5 is the one open step of the Play first-release list and the one that needs the private key, so the instruction should be complete. The consequence is a confused reader, not harm.
- Confidence: confirmed
- Suggested fix: restore "Do this with" before the commands, and either name the prerequisite (the section 34 correction, privacy policy v2.3) or delete the paragraph.
- Live step implied: none
- Fixed since the pinned commit: no. Present at `docs/OWNER_ACTIONS.md:3402` and `:3407` at `50a2241`.

### F-DOW-01-S3-005 Section 40.4 says all five Arabic strings are in the branch console and the staff manual and none is customer-facing; one is in the customer app

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:3594-3596`, `:3604`, `:3607-3608`
- Effective: yes
- What is wrong: line 3594 says the five strings "reached the branch console and the staff manual", and line 3607 says "None of this is customer-facing money copy, so it is not blocking". The fifth row of the table (line 3604) is «جميع الأحجام غير متوفرة في هذا الفرع حالياً.» "customer app, blocked item". It is customer-facing; only the "money copy" qualifier saves the second statement, and the first is wrong about where it lives.
- Evidence: `apps/mobile/src/i18n/strings.ts` contains that string (found by `git grep -F`); it is absent from `src/components/ops/opsStrings.ts`. The other four are in `opsStrings.ts` and the first is also in `docs/STAFF_MANUAL.md`.
- How to reproduce or confirm: `git grep -n -F "جميع الأحجام غير متوفرة في هذا الفرع حالياً." -- src apps docs`.
- Impact: the customer-facing line is the one a native reader should see first, and the section's "it is not blocking" wording lowers its priority.
- Confidence: confirmed
- Suggested fix: say "four console strings and one customer-app string" and keep "not blocking" for the four.
- Live step implied: none
- Fixed since the pinned commit: no. Present at `docs/OWNER_ACTIONS.md:3707` at `50a2241`.

### F-DOW-01-S3-006 Section 42 step 9 says the legacy-key kick in the live payment bundles is "idle while online payment is off"; the current copy of the file records online payment as on

- Severity: low
- Aspect: Documentation truth (X17), payments (X03)
- Where: `docs/OWNER_ACTIONS.md:3914-3922`, `:3953-3959`
- Effective: unknown
- What is wrong: the text says the four live payment bundles (`payment-initiate`, `-verify`, `-webhook`, `-test-config`) still carry the post-payment kick that sends the legacy `SUPABASE_ANON_KEY`, that it "is idle while online payment is off", and that after step 8 it should be treated as refused at the gateway with a cost of "at most about a minute of POS latency". Step 8 was done on 2026-11-18 (line 3924). The current copy of the file records online payment as on by 2026-11-22, so the premise that makes this harmless no longer holds, and the section does not record whether the four functions were redeployed.
- Evidence: `docs/OWNER_ACTIONS.md:3919-3922`: "The live bundles keep the old read until those four are redeployed, which is its own approval. It is idle while online payment is off." The source side is fixed in both trees: `supabase/functions/_shared/paymentSync.ts:29` now only mentions the old read, in a comment, and `:62` uses `publishableKey()`. The current copy says online payment is TRUE at `docs/OWNER_ACTIONS.md:4358`.
- How to reproduce or confirm: read the four deployed bundles' `paymentSync` code (live, Phase 7) and the gateway log for refused kicks after the first paid online order.
- Impact: if the bundles are not redeployed, every online order waits for the once-a-minute worker instead of being started at once. The section's own estimate is one minute, so this is a latency defect, not a loss.
- Confidence: likely (the premise changed; the deployed bundle contents are live state)
- Suggested fix: record the redeploy, or state that the four bundles still carry the old kick and that online payment is on.
- Live step implied: a redeploy of the four payment functions would be a section 5 and section 6 owner action.
- Fixed since the pinned commit: partly. The code fix is in both trees (`paymentSync.ts:29,62`). The document text is unchanged at `docs/OWNER_ACTIONS.md:4034` at `50a2241`; the redeploy state is not recorded.

### F-DOW-01-S3-007 Section 40's "never tested" rows and device inventory are dated 2026-09-20/21 and are not revisited anywhere in the file

- Severity: info
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:3411-3418`, `:3445-3466`
- Effective: unknown
- What is wrong: the status table says checkout refusal by name and the all-sizes-closed case were "NEVER TESTED", and the precondition paragraph says 5 active iOS devices were last seen 2026-09-16 and four of them predate the customer half. Neither statement has a later dated update in the file (the slice is identical to the current tip here), although the file records the owner moving to iOS build 29 on 2026-11-18 (line 3899) and many more builds. It is not clear whether the per-size closing work was ever closed out.
- Evidence: `docs/OWNER_ACTIONS.md:3417-3418`: "**checkout refuses by name** | **NEVER TESTED** | no evidence of any kind". The only dated measurements are 2026-09-20 and 2026-09-21.
- How to reproduce or confirm: live read of `branch_variant_availability` audit trail for any closure after 2026-09-21 (Phase 7).
- Impact: none by itself; a reader cannot tell whether the open items are still open.
- Confidence: suspected
- Suggested fix: add a "state as of" line, or close the section with the date it was last checked.
- Live step implied: none
- Fixed since the pinned commit: no. Present at `docs/OWNER_ACTIONS.md:3530-3531` at `50a2241`.
