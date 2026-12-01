# WAD-08 findings: console Settings panel and Staff Access test

Package files: `src/components/admin/SettingsPanel.tsx` (1063 lines, blob d7ec0ba0a6d8,
read 1-1063) and `src/components/admin/StaffAccessPanel.test.tsx` (111 lines, blob
7a7d1e87f0c1, read 1-111). To judge them I also read `src/components/admin/StaffAccessPanel.tsx`
(whole), `src/components/admin/view/NumericCommitField.tsx`, `src/lib/numericField.ts`,
`src/lib/onlinePaymentGate.ts`, `src/lib/supportContact.ts`, `src/lib/payment.ts`,
`src/lib/loyaltyRulesSummary.ts` (head), `src/context/AppContext.tsx:295-345,476-490,1245-1296`,
`src/lib/api.ts:790-800,1095-1120`, `src/lib/mappers.ts:330-375`, and the migrations
`20260707120600_app_settings.sql`, `20260709140000_payment_methods.sql`,
`20260909120000_loyalty_expiry.sql`.

Current tree (`auditcur3`, 50a2241): `SettingsPanel.tsx` is 988 lines. It differs from the
pinned file in three ways only: the eight dead Brand fields were removed (F-X20-001, pull
request 543), status inks moved to `*-ink` classes, and the Brand note now comes from
`adminLocales.ts`. The Payments, Loyalty and Support sections are otherwise unchanged, so
findings 001, 002, 004 to 013 are still present today. `StaffAccessPanel.test.tsx` is
byte-identical (`diff -q` silent).

Method. The two behaviours the findings rest on were executed, not only read: a scratch
jsdom test (kept outside the repository, in the scratchpad) rendered the real
`SettingsPanel` with a mocked context, and a second one rendered the Support tab with a
rejecting `catalog.settings()`. Results are quoted in F-WAD-08-001 and F-WAD-08-002.
The local database cluster was not running, so nothing that needs SQL was executed;
where that matters the finding says so.

### F-WAD-08-001 Loyalty rate, redemption and expiry-date inputs turn a blank into 0 or 1 and persist it, and send out-of-range values the server refuses

- Severity: medium
- Aspect: Correctness; Inputs; Failure; Money and time
- Where: `src/components/admin/SettingsPanel.tsx:652` (`pointsPerRiyal`), `:663` (`minPointsToRedeem`), `:675` (`discountPerPoint`), `:781` (`expiryAnchorMonth`), `:793` (`expiryAnchorDay`), `:804` (`expiryPeriodMonths`); write path `src/context/AppContext.tsx:1270-1273`, `:320-342`
- Effective: yes
- What is wrong: each field calls `updateLoyaltySettings({ x: parseFloat(e.target.value) || 0 })` (or `parseInt(...) || 1`) on every change event. A cleared field becomes a real value, and the debounced writer (`SETTINGS_FLUSH_MS = 600`) persists it as soon as the administrator pauses. This is exactly the defect `src/lib/numericField.ts:4-14` documents for VAT and the branch fee ("`parseFloat('') || 0` is `0`, so CLEARING the field to retype it persists a real value of zero"). VAT was moved to `NumericCommitField`; these six fields were not. The `min`/`max` attributes on the expiry inputs are not enforced by `onChange`, so `31` is sent as `expiryAnchorMonth` and `40` as the day. The server refuses those (`app_settings` CHECK, below), the whole coalesced patch fails, `writeError` is raised, and the screen keeps showing the rejected value because `flushSettings` neither reverts nor re-reads on failure.
- Evidence: `SettingsPanel.tsx:652` `onChange={(e) => updateLoyaltySettings({ pointsPerRiyal: parseFloat(e.target.value) || 0 })}`; `:781` `updateLoyaltySettings({ expiryAnchorMonth: parseInt(e.target.value) || 1 })`. Server bounds: `20260707120600_app_settings.sql:17-19` (`points_per_riyal >= 0`, `discount_per_point >= 0`, `min_points_to_redeem >= 0`, so a blank-to-zero is ACCEPTED) and `20260909120000_loyalty_expiry.sql:103-105` (`anchor_month between 1 and 12 and anchor_day between 1 and 28`, so 31 is refused). Executed (scratch jsdom test against the pinned component, mocked `useApp`): clearing the "Points Earned per Real Spent" input printed `CALLS [[{"pointsPerRiyal":0}]]`; typing 31 into "Reset Month" printed `CALLS2 [[{"pointsPerRiyal":0}],[{"expiryAnchorMonth":31}]]`.
- How to reproduce or confirm: local only. Render `SettingsPanel` with a mocked `useApp` (pattern in `SettingsPanel.payments.test.tsx`), open the Loyalty tab, `fireEvent.change` an input to `''`, and assert the mock `updateLoyaltySettings` was called with 0. In a real console, clear "Points Earned per Real Spent" and wait one second.
- Impact: an administrator who clears a loyalty field to retype it, and is interrupted, silently sets earning to 0 points per riyal, or the point value to 0 SAR, or the redemption floor to 0, for every customer. Loyalty is live in Production (loyalty terms v2.2 published). With expiry on, a cleared "Reset Month" or "Reset Day" writes 1 and the database trigger reschedules the next destructive reset to a new date (`set_loyalty_expiry_next_run`); the panel does show the new "Next reset" date, which is the only guard. An out-of-range entry produces a banner but leaves a rejected number on screen, and the coalesced patch also drops any other field edited in the same 600 ms window.
- Confidence: confirmed (component behaviour executed; server bounds read from the migrations; not executed against a real database because the local cluster was down).
- Suggested fix: direction only: use the existing `NumericCommitField` / `parseNumericCommit` (commit on blur or Enter, reject blank and out-of-range, restore the stored value) for all six; give the expiry anchors integer bounds 1-12 and 1-28 there.
- Live step implied: none. Console deploy only.
- Fixed since the pinned commit: no. Same code at `auditcur3/src/components/admin/SettingsPanel.tsx:577,588,600,706,718,729`.

### F-WAD-08-002 If the Support & Contact settings fail to load, the form is blank but Save stays enabled, and saving wipes all three customer support channels

- Severity: medium
- Aspect: Failure; Data; Correctness
- Where: `src/components/admin/SettingsPanel.tsx:884-889` (blank initial state), `:895-917` (load; the catch at `:910-912` sets only `error`), `:937-960` (save), `:1050-1056` (button `disabled={readOnly || saving}`)
- Effective: yes
- What is wrong: `SupportContactSection` starts with an all-empty form (`support_phone_enabled: false` and so on) and replaces it only when `catalog.settings()` succeeds. On failure it sets an error string and `loading` becomes false, so the empty form is rendered and Save is enabled. `save` sends every field, empty strings as `null` and the three `*_enabled` flags as `false`. One click therefore overwrites the stored phone, WhatsApp and email, their hours and descriptions, with nothing, and hides all three channels in the customer app. The error text sits in a small span beside the button and does not stop the click.
- Evidence: `:884-888` `const empty = { support_phone: '', ... support_phone_enabled: false, support_whatsapp_enabled: false, support_email_enabled: false };`, `:910-911` `} catch (e) { if (active) setError(...)`, `:1052` `disabled={readOnly || saving}`. Executed (scratch jsdom test, `catalog.settings` rejecting with "network down", real `SettingsPanel`): `ERRSHOWN true DISABLED false`, then after clicking Save `WROTE {"support_phone":null,"support_whatsapp":null,"support_email":null,"support_hours_en":null,"support_hours_ar":null,"support_desc_en":null,"support_desc_ar":null,"support_phone_enabled":false,"support_whatsapp_enabled":false,"support_email_enabled":false}`.
- How to reproduce or confirm: the scratch test above; or in a console, block the `app_settings` request, open Support & Contact, press Save.
- Impact: realistic after a flaky connection: the administrator sees an empty form, assumes nothing was ever configured, fills one channel and saves. The other two channels, their hours and the description text are gone and cannot be recovered from the UI (there is no history). The customer app stops showing support contacts until someone re-enters them. Recoverable, but only by someone who still has the old values.
- Confidence: confirmed (executed at the component boundary).
- Suggested fix: direction only: do not render the form or enable Save until the load has succeeded; offer a retry.
- Live step implied: none.
- Fixed since the pinned commit: no. `auditcur3/src/components/admin/SettingsPanel.tsx:835-836` (catch) and `:976-977` (button) are unchanged.

### F-WAD-08-003 The Brand tab showed eight editable fields that saved nothing, under a permanent green "updated automatically" message

- Severity: medium
- Aspect: Correctness; Truth of comments and names; Data
- Where: `src/components/admin/SettingsPanel.tsx:220-230` (logo URL), `:302-313` ("Prices Include VAT"), `:321-341` (support phone, WhatsApp hotline), `:346-392` (privacy policy and terms, English and Arabic), `:394-399` (the message); persistence map `src/lib/mappers.ts:350-355`
- Effective: yes at the pinned commit (the code that ran); no today (see below)
- What is wrong: `updateBrandSettings` writes local state and queues `brandPatchToDb(updates)`, which maps only `primaryColor`, `secondaryColor` and `vatPercentage`. Edits to the other eight fields lived in React state until the next load and then reverted, with no error. The tab ended with `Brand preferences updated automatically!` in green, shown unconditionally. The privacy policy and terms boxes in particular invited an administrator to publish legal text that went nowhere (the real home is `legal_documents`). The "Prices Include VAT" select offered "No (Exclusive)" although the server derives VAT as inclusive (`place_order` computes `v_total - (v_total / (1 + vat/100))`), and its English/Arabic options hard-code "15%" while the rate is editable.
- Evidence: `mappers.ts:352-354` `if (patch.primaryColor !== undefined) out.primary_color = ...; secondaryColor ...; vatPercentage ...` and no other key; `SettingsPanel.tsx:226` `onChange={(e) => updateBrandSettings({ logoUrl: e.target.value })}`, `:395-398` the unconditional message; `20260924120000_place_order_variant_availability.sql:950` `v_vat := round(v_total - (v_total / (1 + coalesce(v_settings.vat_percentage, 15) / 100.0)), 2);`.
- How to reproduce or confirm: type into "Privacy Policy (EN)", reload the console, observe the text is gone; `grep -n "logo_url\|privacy_policy" src/lib/mappers.ts` finds nothing in `brandPatchToDb`.
- Impact: an administrator believes a privacy policy, terms or support number was published; customers never see it. Already recorded as F-X20-001.
- Confidence: confirmed.
- Suggested fix: direction only: remove or wire; already done in the current tree.
- Live step implied: none.
- Fixed since the pinned commit: yes. `auditcur3/src/components/admin/SettingsPanel.tsx:221-244` replaces the eight fields with a scope note, and `adminLocales.ts` carries `brand_saved_note` ("Colours and the VAT rate are saved automatically."); `SettingsPanel.brand.test.tsx` pins it. The message is still unconditional (shown even after a failed write), which is minor now that it only claims what saves.

### F-WAD-08-004 The Payments tab never says whether the gateway is in TEST mode, although an administrator can switch online payment on in TEST mode and a customer can then pay a real order with a test card

- Severity: medium
- Aspect: Money and time; Truth of comments and names; Authorization (control weaker than the stakes)
- Where: `src/components/admin/SettingsPanel.tsx:90-95` (gate), `:424-435` ("Live now" chips), `:447-458` (Online toggle); `src/lib/onlinePaymentGate.ts:4-10,24-30`; `supabase/functions/payment-initiate/index.ts:366-372`
- Effective: yes
- What is wrong: `canEnableOnlinePayment` returns true for `live` or `test`. In test mode, whether a customer can pay is decided by an Edge Function secret the console cannot see (`PAYMENT_ALLOW_TEST_CHECKOUT`). With it `'true'`, "a customer may pay a real order with Moyasar TEST keys and test cards" (payment-initiate comment): the order is marked paid and goes to the branch POS for no money. With it unset, online payment is shown to customers and then refused at the payment step. In both cases the Payments tab shows only "Online ON" and the mode is not displayed anywhere on the tab. The warnings the tab shows ("mirroring what the customer will see", `:525`) never mention test mode.
- Evidence: `onlinePaymentGate.ts:5-10` "TEST mode is allowed too ... With that secret unset, payment-initiate still refuses a TEST-mode checkout ... the customer sees the method unavailable at the payment step"; `SettingsPanel.tsx:426-428` the chip text is `Online ON/OFF` only; `payment-initiate/index.ts:368-369` "With PAYMENT_ALLOW_TEST_CHECKOUT exactly 'true', a customer may pay a real order with Moyasar TEST keys and test cards".
- How to reproduce or confirm: render the Payments tab with an `integrationSettings` row `{provider_name:'moyasar', enabled:true, public_config:{mode:'test'}}`; the enable switch is available and no text names the mode. Whether Production is in test mode was not read (Phase 7).
- Impact: the 2026-11-18 testing-phase decision is deliberate, but nothing on the control that can put test-card orders on the kitchen printer, or a broken payment step in front of customers, tells the administrator which of the two they are enabling. Severity is medium because the exposure needs TEST mode plus the secret, and the owner chose it.
- Confidence: likely. The code path is read; the live mode and secret are unknown.
- Suggested fix: direction only: show the gateway mode next to "Online ON" and add a warning line when the mode is `test`.
- Live step implied: none for the console change.
- Fixed since the pinned commit: no. `auditcur3/src/components/admin/SettingsPanel.tsx:91,350-356,376` are the same.

### F-WAD-08-005 Loyalty switches, including points expiry, take effect 600 ms after the select changes, with no confirmation

- Severity: medium
- Aspect: Correctness; Money and time; Failure (destructive and unrecallable actions, §5.6)
- Where: `src/components/admin/SettingsPanel.tsx:685` (loyalty enabled), `:766` (expiry enabled), `:837` (pickup only); `src/context/AppContext.tsx:1252-1273`
- Effective: yes
- What is wrong: each is a `<select onChange>` that calls `updateLoyaltySettings`, which queues a write 600 ms later. There is no confirm step, although the panel's own text says expiry zeroes EVERY customer's points and the loyalty terms treat expiry as notice-bearing. The Payments tab at least has a Save button; Loyalty has none. The expiry copy claims "Turning it on never expires anything today"; that is true (the trigger always schedules a date strictly after today, `20260909120000_loyalty_expiry.sql:179-209`), and the "Next reset" line is shown, but a mis-click on the neighbouring select ("No (points never expire)" / "Yes (periodic reset)") arms a destructive date with one click.
- Evidence: `:766` `onChange={(e) => updateLoyaltySettings({ expiryEnabled: e.target.value === 'true' })}`; `AppContext.tsx:1257-1259` `settingsFlushT.current = setTimeout(flushSettings, SETTINGS_FLUSH_MS);`.
- How to reproduce or confirm: render the Loyalty tab and change the Expiry select; the mock `updateLoyaltySettings` is called immediately.
- Impact: the harm needs two further steps (the date arrives, nobody turns it off), so this is medium rather than high. Setting "Active Rewards Campaign" to No also stops all earning and redemption for every customer with one click.
- Confidence: confirmed (code read); impact on live terms depends on `docs/OWNER_ACTIONS.md` §33, which the owner holds.
- Suggested fix: direction only: a confirmation naming the effect for the enabling of expiry and the disabling of the programme, or an explicit Save.
- Live step implied: none.
- Fixed since the pinned commit: no. `auditcur3/src/components/admin/SettingsPanel.tsx:610,691,762` are unchanged.

### F-WAD-08-006 The Loyalty and Support sections of `SettingsPanel`, 500 lines that write rates, expiry and customer contact channels, have no test in either tree

- Severity: medium
- Aspect: Tests
- Where: `src/components/admin/SettingsPanel.tsx:634-863` (Loyalty), `:883-1063` (Support); tests that exist: `SettingsPanel.payments.test.tsx` (pinned), `SettingsPanel.brand.test.tsx` (added since)
- Effective: yes
- What is wrong: a search for the Loyalty and Support labels in test files finds only the new Brand test, which mentions "Support & Contact" as link text. No test renders the Loyalty inputs, the expiry controls, `SupportContactSection`'s load, `warn` or `save`. F-WAD-08-001 and F-WAD-08-002 are both reachable with a ten-line test and would have been caught by one.
- Evidence: `grep -rln "Loyalty Program\|Points Earned\|Support & Contact\|Expiry Enabled" src --include=*.test.*` returns only `SettingsPanel.brand.test.tsx` in the current tree and nothing in the pinned tree (the grep first found the known label `Support & Contact` in that Brand test, so the term works). The scratch tests used for this audit show the pattern is cheap.
- How to reproduce or confirm: the grep above.
- Impact: money and customer-visible settings with no regression net, directly behind two defects found here.
- Confidence: confirmed.
- Suggested fix: direction only: tests for blank-to-zero on each field, the failed-load Save, and `warn` for each channel state.
- Live step implied: none.
- Fixed since the pinned commit: partly. The Brand tab (`SettingsPanel.brand.test.tsx`, 102 lines) and Payments (6 tests) are covered; Loyalty and Support are not.

### F-WAD-08-007 "Rules In Force Right Now" is read once and goes stale when a campaign is added or ended on the same tab, and its "unsaved draft" heading reacts to any failed write

- Severity: low
- Aspect: Correctness; Truth of comments and names
- Where: `src/components/admin/SettingsPanel.tsx:32-40` (one-time `loyaltyCampaigns.list()`), `:741` (`<LoyaltyCampaignsPanel isRTL readOnly />`, which takes no callback), `:711-719` (heading on `writeError`); `src/components/admin/LoyaltyCampaignsPanel.tsx:95` (props)
- Effective: yes
- What is wrong: the summary's campaign list is fetched in a mount effect with an empty dependency array. The campaigns panel next to it keeps its own rows and exposes no change callback, so creating, ending or deleting a campaign leaves the "Rules In Force" lines describing the old set until the Settings tab is remounted. The heading switches to "UNSAVED DRAFT" when `writeError` is non-null, but `writeError` is the console's single global write-error slot, so a failed unrelated write (a menu edit made earlier) relabels the loyalty rules as unsaved, and a failed loyalty write keeps showing the typed value as if it were the draft.
- Evidence: `:33-40` `useEffect(() => { ... loyaltyCampaigns.list().then(...) ... }, []);`; `LoyaltyCampaignsPanel.tsx:95` `export function LoyaltyCampaignsPanel({ isRTL, readOnly }: { isRTL: boolean; readOnly: boolean })`.
- How to reproduce or confirm: render both, create a campaign through the mocked API, observe the summary lines do not change.
- Impact: an operator reads "no campaign running" or "double points running" from a block headed "Right Now" that is out of date. Low, because the campaigns table is on the same screen.
- Confidence: confirmed by code read.
- Suggested fix: direction only: lift the list, or pass an `onChanged` callback.
- Live step implied: none.
- Fixed since the pinned commit: no. `auditcur3/src/components/admin/SettingsPanel.tsx:33,653,666` unchanged; `LoyaltyCampaignsPanel.tsx:95` still takes only `isRTL` and `readOnly`.

### F-WAD-08-008 Saving payment settings reports failure when the write landed but the follow-up read failed

- Severity: low
- Aspect: Failure; Correctness
- Where: `src/components/admin/SettingsPanel.tsx:109-123`; `src/context/AppContext.tsx:1279-1291` (`updatePaymentSettings`)
- Effective: yes
- What is wrong: `updatePaymentSettings` calls the `set_payment_settings` RPC and then `catalog.all()` to re-read. If the RPC succeeds and the read throws, the whole function throws, the panel shows the read's error in the red box, and the local "Live now" chips keep the old values, though the server has already changed. The administrator may conclude online payment is still off.
- Evidence: `AppContext.tsx:1283-1290` `await adminApi.setPaymentSettings({...}); const c = await catalog.all(); setPaymentSettings(...)` with no separate handling; `SettingsPanel.tsx:118-119` `catch (e) { setPayError(e instanceof Error ? e.message : String(e)); }`.
- How to reproduce or confirm: mock `catalog.all` to reject after the RPC resolves.
- Impact: wrong status for a live payment switch; the second Save is idempotent, so no data is lost. Low.
- Confidence: likely (code read; not executed).
- Suggested fix: direction only: report "saved, but could not refresh" separately.
- Live step implied: none.
- Fixed since the pinned commit: no. `auditcur3/src/context/AppContext.tsx:1310-1311` and `SettingsPanel.tsx:112-120` are the same.

### F-WAD-08-009 `admin.updateSettings` treats a zero-row update as success, so a Support save or a debounced loyalty edit can show "Saved" without writing

- Severity: low
- Aspect: Failure; Authorization (client trusts a write the server may filter)
- Where: `src/lib/api.ts:1101-1104`; callers `src/components/admin/SettingsPanel.tsx:941-953` (Support save sets `saved`), `src/context/AppContext.tsx:320-342`
- Effective: yes
- What is wrong: the write is `supabase.from('app_settings').update(patch).eq('id', true)` and only `error` is checked. The update policy is `using (is_admin()) with check (is_admin())` (`20260707120600_app_settings.sql:42-46`), and `is_admin()` requires AAL2 since `20260810142000`. When the caller fails that predicate at write time (role removed or demoted in another tab, session lost its assurance level), PostgREST filters the row and returns no error, so the panel shows the green "Saved" while nothing changed. The MFA gate keeps an unauthorised session from reaching the panel at load, so this needs a change mid-session.
- Evidence: `api.ts:1102-1103` `const { error } = await supabase.from('app_settings').update(patch).eq('id', true); if (error) throw new Error(error.message);`.
- How to reproduce or confirm: not executed: the local cluster was down. Needs a database clone, a non-admin JWT and an update with no `.select()`; the expected result is zero rows and no error.
- Impact: a demoted administrator's edit looks saved. Low because the session must lose its admin status between page load and click.
- Confidence: likely; would be settled by one local run as a non-admin role.
- Suggested fix: direction only: request the updated row (`.select()`) and treat an empty result as a failure.
- Live step implied: none.
- Fixed since the pinned commit: no. `auditcur3/src/lib/api.ts:1154-1156` is identical.

### F-WAD-08-010 Comments and copy in `SettingsPanel.tsx` that no longer match the code, plus an unused import and variable

- Severity: low
- Aspect: Truth of comments and names; Dead and duplicate code
- Where: `src/components/admin/SettingsPanel.tsx:278-288` (VAT comment), `:6` (`Price` import), `:41` (`const t = ADMIN_LOCALES[adminLang]`), `:648` ("Points Earned per Real Spent"), `:68-124` (indentation)
- Effective: yes
- What is wrong: (a) the VAT comment says "receipts recompute tax from the LIVE rate, so that silently re-split the tax on historical receipts too". Production rows persist `vat_amount` at order creation and `OrderReceiptModal.tsx:84-88` states the opposite ("live historical receipts never depend on the current VAT setting once vatAmount is present"). The fallback to the live rate applies only to objects with no stored amount. (b) `Price` is imported and never used (the only other `Price` occurrence in the file is a label string). (c) At the pinned commit `t` was assigned from `ADMIN_LOCALES` and never read, while every string in the file is an inline `isRTL ? ... : ...` ternary. (d) "per Real Spent" should read "per Riyal". (e) Lines 68-124 are indented 12 spaces, left over from an earlier wrapper. (f) `'+9665XXXXXXXX'.replace('XXXXXXXX', '51234567')` at line 970 builds a placeholder that the next line writes out literally anyway.
- Evidence: `OrderReceiptModal.tsx:84-88` quoted above; `SettingsPanel.tsx:6` `import { Price } from '../Price';` with `grep -n "Price" ...` returning only `:6` and the label at `:303`.
- How to reproduce or confirm: the grep above.
- Impact: small: a misleading comment on a tax control, and dead imports.
- Confidence: confirmed.
- Suggested fix: direction only: correct the comment, drop the import.
- Live step implied: none.
- Fixed since the pinned commit: partly. `t` is now used (`:221-244`, `:320`), but `Price` is still imported unused (`auditcur3/.../SettingsPanel.tsx:7`) and the VAT comment remains (`:296-300`).

### F-WAD-08-011 Form labels are not associated with their controls, and the Support inputs have no accessible name

- Severity: low
- Aspect: Correctness (accessibility, X14)
- Where: `src/components/admin/SettingsPanel.tsx:222,233,253,290,648,659,670,682,761,775,787,799,832` (`<label>` with no `htmlFor`, control not nested), `:995,1024,1030,1036,1042` (a `<span>` used as the label), `:1006-1014,1025-1045` (inputs with a placeholder only), `:141-199` (sub-tab buttons)
- Effective: yes
- What is wrong: most `<label className="block ...">` elements sit beside, not around, their inputs and have no `htmlFor`/`id`, so a screen reader announces an unnamed control. The Support channel and hours inputs are not even labelled: the visible text is a `<span>` and the only name is the placeholder. The five sub-tab buttons do not expose a tab role or selected state.
- Evidence: `:1006-1014` `<input type="text" dir="ltr" value={row.value} disabled={readOnly} placeholder={row.placeholder} .../>` with no `aria-label` and a `<span>` label at `:995`.
- How to reproduce or confirm: `getByLabelText('Points Earned per Real Spent')` fails against the pinned component; the scratch tests had to locate inputs via `parentElement`.
- Impact: a screen-reader user cannot tell the loyalty or support fields apart. Low.
- Confidence: confirmed.
- Suggested fix: direction only: `htmlFor`/`id` pairs or wrapping labels, `aria-label` on the Support inputs, tab roles.
- Live step implied: none.
- Fixed since the pinned commit: no, for these sections (`auditcur3/.../SettingsPanel.tsx:573-607,808+`).

### F-WAD-08-012 The brand colour text boxes persist partial or invalid values

- Severity: low
- Aspect: Inputs; Data
- Where: `src/components/admin/SettingsPanel.tsx:242-248` and `:262-268`; `src/context/AppContext.tsx:790-801`
- Effective: yes
- What is wrong: the hex text input calls `updateBrandSettings({ primaryColor: e.target.value })` per keystroke. The local theme code guards itself (`CSS.supports('color', value)` before `setProperty`), but the debounced write sends whatever was typed, such as `#42`, and `app_settings.primary_color` is `text` with no CHECK (`20260707120600_app_settings.sql:11-12`). The colour picker next to it is the only valid-by-construction path.
- Evidence: `AppContext.tsx:794-798` `if (typeof CSS !== 'undefined' && CSS.supports('color', value)) { root.style.setProperty(token, value); } else { root.style.removeProperty(token); }`.
- How to reproduce or confirm: type three characters and pause for one second; the write is queued with the partial value.
- Impact: a nonsense colour stored in the public settings row, which the mobile app also selects (`catalogSelect.ts:120`). Consumers ignore it as far as read, so impact is small.
- Confidence: confirmed that it is written; consumer behaviour of the mobile app not traced.
- Suggested fix: direction only: validate on commit.
- Live step implied: none.
- Fixed since the pinned commit: no (`auditcur3/.../SettingsPanel.tsx:262-293`).

### F-WAD-08-013 Unsaved Support text is discarded without warning when the sub-tab changes

- Severity: info
- Aspect: Failure
- Where: `src/components/admin/SettingsPanel.tsx:866-868` (conditional mount), `:889-893` (state local to `SupportContactSection`)
- Effective: yes
- What is wrong: `SupportContactSection` holds its draft in its own state and is unmounted when another sub-tab is selected. Payment draft state lives in the parent and survives a sub-tab switch, so the two behave differently inside one screen. Neither survives leaving the Settings tab.
- Evidence: `:866` `{settingsSubTab === 'support' && (<SupportContactSection ... />)}`.
- How to reproduce or confirm: type into a Support field, select another sub-tab, return; the field is back to the stored value.
- Impact: lost typing only.
- Confidence: confirmed by code read.
- Suggested fix: direction only: keep the draft in the parent or warn.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-WAD-08-014 The Staff Access test never declines the confirmation, leaves a real client call unmocked, and could not be executed here

- Severity: low
- Aspect: Tests
- Where: `src/components/admin/StaffAccessPanel.test.tsx:73-89` (confirmation), `:13` (only `staffAccessApi` mocked), whole file
- Effective: yes
- What is wrong: (a) the test named "applies an audited role change only after confirmation" stubs `window.confirm` to `true` and never runs the `false` case, so nothing asserts that declining prevents `staffAccess.setRole` (`StaffAccessPanel.tsx:108-111` is the only guard). (b) `StaffAccessPanel` renders `StaffAccountsSection`, which calls `staffAccounts.list()` on mount (`StaffAccountsSection.tsx:66,74`) through the real Supabase client (`staffAccountsApi.ts:34`, `supabase.functions.invoke('staff-accounts')`); the test mocks `staffAccessApi` only. With the client's fallback URL it fails quietly, but a developer with `VITE_SUPABASE_URL` set to a real project fires an unauthenticated request per render, and nothing asserts the section's state. (c) Neither the self-role guard (`StaffAccessPanel.tsx:96-99`) nor the `opsManaged` read-only row is tested; the first test checks only that two controls are disabled. (d) The five tests exercise `enter at least 2 characters`, the reason rule and the Riyadh timestamp; the Riyadh test is valid (the TZ switch matters only for a non-UTC runner, and an old device-zone formatter would still print `21:30` on UTC CI).
- Evidence: `StaffAccessPanel.test.tsx:74` `vi.spyOn(window, 'confirm').mockReturnValue(true);`; `StaffAccountsSection.tsx:66` `setAccounts(await staffAccounts.list());`. Execution: `npx vitest run src/components/admin/StaffAccessPanel.test.tsx` fails at collection here with `Cannot find module 'expo/tsconfig.base/tsconfig.json'` (the module graph reaches `apps/mobile/src/lib/observability/webCore.ts`, whose package has no installed `expo`), so none of the five tests ran; the Payments test, run the same way, passed 12 of 12. That is an environment gap (mobile dependencies not installed), recorded as unknown, not a repository defect.
- How to reproduce or confirm: add the `false` case; mock `staffAccountsApi`.
- Impact: a regression that skips the confirmation would pass. Low, because the role RPC is separately gated server-side.
- Confidence: confirmed for (a) to (c); the test's pass state is unknown here.
- Suggested fix: direction only: add the declined case; mock the second API.
- Live step implied: none.
- Fixed since the pinned commit: no. The test file is byte-identical in the current tree.
