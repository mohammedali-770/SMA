# DLG-03 findings: Saudi apps static egress draft

Package file: `docs/integrations/Saudi_Apps_Static_Egress_20261113.md` (489
lines, blob `aa054fada772`, equal to `ledger.tsv`). The package has no code
units, so the units file holds a header only. The file is byte-identical in the
current default-branch tree (`auditcur3`, `diff -q` printed nothing), so every
finding below is still present there, at the same line.

Method (PLAN.md 5.1 and 5.8): read lines 1-489 in three consecutive ranges;
recomputed every sum in sections 4 and 5 and every count in the review log;
resolved every internal `§` reference and every `Moyasar_Static_IP_Proxy.md`
`§` reference against that file; checked claims about our system against
`docs/PAYMENTS.md`, `docs/OWNER_ACTIONS.md` 47.10 and the code; re-fetched five
external pages on 2026-11-25. Claims are in `results/notes/claims/DLG-03.md`.

What held up: Moyasar's Allowed IPs rules (mandatory live list, no way back to
"any address", older accounts exempt, 401 text), QuotaGuard's Starter and
Production prices, labels, shared-pair statement and plan-change sentence,
Supabase's "Outbound Proxy (Recommended)" and the two other suggestions, Tabby's
8 webhook addresses, and AWS "on track to launch in December 2026". All
arithmetic checks out ($11-$26 against $29 and $59 gives $3-$18 and $33-$48;
Frankfurt $8-$14 gives $15-$21 and $45-$51; 15 + 22 + 8 address counts; the
review log's 2+10+14 and 1+9+4 finding counts). Every internal `§` and `item`
reference lands on the section it names. The CLAUDE.md section 6 payment freeze
was lifted on 2026-11-11 (Moyasar is the provider), so the document needs no
freeze caveat. The file passes `prettier --check`, although `*.md` is in
`.prettierignore`.

### F-DLG-03-001 The latency row says pinning the payment functions to Frankfurt "is a code change"; it has since been done

- Severity: low
- Aspect: documentation accuracy; stale claim
- Where: `docs/integrations/Saudi_Apps_Static_Egress_20261113.md:316` (row "Latency to Moyasar", managed-relay cell). Same text in `docs/integrations/Moyasar_Static_IP_Proxy.md:110-120`.
- Effective: yes
- What is wrong: the cell says "Our functions run in several regions (Mumbai, Zurich and N. Virginia in one day) ... Pinning the payment functions to Frankfurt would remove most of the detour to a Frankfurt relay. It is a code change, and a pinned call is not re-routed if that region has an outage". On 2026-11-18, five days after the draft, the repository pinned function calls to Frankfurt. The row still describes the unpinned state and offers the pin as a future option.
- Evidence: `apps/mobile/src/lib/functionRegion.ts:29` `export const FUNCTION_REGION = 'eu-central-1';` and `:32-34` `regionalFunction()` appends `?forceFunctionRegion=`. `docs/PAYMENTS.md:340-342`: "Calls are now pinned to Frankfurt with Supabase's `forceFunctionRegion` query parameter". `docs/PAYMENTS.md:323-326` records the Mumbai measurement. The pin reaches customers "with the next app build, and with the next web deploy" and function-to-function calls "when those functions are redeployed" (`docs/PAYMENTS.md:344-355`), so the document is now wrong for the code and not yet wrong for every running client. The Moyasar webhook is still unpinned unless its URL carries the parameter (`docs/PAYMENTS.md:353-356`).
- How to reproduce or confirm: `grep -n "forceFunctionRegion" apps/mobile/src/lib/functionRegion.ts docs/PAYMENTS.md`; read `docs/integrations/Saudi_Apps_Static_Egress_20261113.md:316`.
- Impact: an owner weighing a Frankfurt relay against a Saudi one reads that a regional detour is unaddressed and that pinning needs engineering work. It does not change the recommendation (Frankfurt), but it understates how well a Frankfurt relay fits.
- Confidence: confirmed
- Suggested fix: update the cell to say the app and function-to-function calls are pinned (with the rollout caveats in PAYMENTS.md) and only the Moyasar webhook is not; or add a one-line "superseded by PAYMENTS.md" note.
- Live step implied: none (documentation only)
- Fixed since the pinned commit: no. The current tree is byte-identical (`auditcur3/docs/integrations/Saudi_Apps_Static_Egress_20261113.md:316`).

### F-DLG-03-002 Section 1 and 5 state the Keeta and Tabby inference more firmly than the evidence and section 6 allow

- Severity: low
- Aspect: documentation accuracy; evidence strength
- Where: `docs/integrations/Saudi_Apps_Static_Egress_20261113.md:33-38`, `:283-289`, against `:61` and `:390-394`.
- Effective: yes
- What is wrong: three statements.
  1. Line 33-34: "Every address sits in a cloud that company is documented to use (checked by us)". For Keeta the row at line 61 shows the only evidence for Tencent use is one press report ("How much of Keeta runs there is not stated") and the privacy policy names "Frankfurt, Hong Kong" and Saudi Arabia; the 22 addresses are registered in Germany (13), Hong Kong (7) and the US (2). Section 6 item 1 itself says the link "rests on registry and routing records and one press report". "Documented to use" is stronger than that.
  2. Line 35-36: Tabby and Keeta are "where no proxy service we looked at operates". The document names only QuotaGuard (12 AWS regions, line 84) and Fixie (a Heroku US region, line 315); it records no check of whether any service it looked at (the proxy draft also lists scraping-proxy sellers and Vercel Static IPs) can run in Google Dammam or on Tencent. The premise is therefore not shown, and the "suggests ... own cloud network" step depends on it.
  3. The same sentence is repeated in section 5 reason 1 (line 283-287).
     All three carry the "(inferred)" label, which limits the harm, but the supporting premises are asserted rather than evidenced.
- Evidence: line 33-34 "Every address sits in a cloud that company is documented to use (checked by us)"; line 61 "How much of Keeta runs there is not stated"; line 393-394 "rests on registry and routing records and one press report".
- How to reproduce or confirm: read the three passages side by side.
- Impact: the recommendation (QuotaGuard Shield, on upkeep grounds) does not depend on this inference, so the practical effect is a reader over-trusting a claim that "big apps use their own cloud network". Low.
- Confidence: confirmed (the internal tension); likely (that the premise about other proxy services was never checked, since the document records no such check).
- Suggested fix: soften line 33-34 to "sits in a cloud that company is reported to use" for Keeta, and either state which proxy services were checked for those two clouds or drop the clause.
- Live step implied: none
- Fixed since the pinned commit: no (file unchanged in the current tree, same lines).

### F-DLG-03-003 Two companion documents disagree on the own-server price and on what is recommended

- Severity: low
- Aspect: contradiction between documents
- Where: `docs/integrations/Saudi_Apps_Static_Egress_20261113.md:310` and `:477` against `docs/integrations/Moyasar_Static_IP_Proxy.md:45` and `:156`.
- Effective: yes
- What is wrong: (a) The egress document says an own Frankfurt server costs "$4 to $7 a server (DigitalOcean $4 or $6, Lightsail $5 or $7)"; its review log (A-N5, line 477) says "$4 to $8" was unsupported and was changed. The proxy draft, which the egress document says it "goes with", still says "**$4 to $8** per server (DigitalOcean $4, AWS Lightsail $5, AWS EC2 about $8)". The fix was made in one document only. (b) The proxy draft's headline recommendation is "Take QuotaGuard Shield, Starter plan, in Frankfurt, for $29 a month" (line 156). The egress document keeps "the draft's choice, QuotaGuard Shield in Frankfurt" (line 348) but makes the plan conditional ("start the trial on the plan its answer allows. If Starter is not acceptable, budget $59 a month", lines 355-358). The two are compatible only if the reader reaches the proxy draft's section 7 and its question 1; the headline alone says Starter.
- Evidence: egress line 310 "$4 to $7 a server"; proxy draft line 45 "$4 to $8 per server (... AWS EC2 about $8)"; proxy draft line 156 "Take QuotaGuard Shield, Starter plan, in Frankfurt, for $29 a month."
- How to reproduce or confirm: `grep -n '\$4 to \$' docs/integrations/Saudi_Apps_Static_Egress_20261113.md docs/integrations/Moyasar_Static_IP_Proxy.md`.
- Impact: an owner choosing between the options reads two figures for the same thing, and the budget line ($29 against a possible $59) is clearer in one document than the other. Low; the later document (section 7 emails and OWNER_ACTIONS 47.10) does route the decision through QuotaGuard's written answer.
- Confidence: confirmed
- Suggested fix: align the proxy draft's own-server range with the egress document, and add "or Production at $59 if QuotaGuard says Starter is not for live payments" to the proxy draft's headline.
- Live step implied: none
- Fixed since the pinned commit: no. The proxy draft is also unchanged on these lines in the current tree (`auditcur3/docs/integrations/Moyasar_Static_IP_Proxy.md:45`, `:156`).

### F-DLG-03-004 The draft's dated facts have no re-check marker, and one cited page has moved on

- Severity: info
- Aspect: documentation; time-sensitive claims
- Where: `docs/integrations/Saudi_Apps_Static_Egress_20261113.md:104`, `:201-207`, `:209-221`, `:445`.
- Effective: yes
- What is wrong: the document is dated 2026-11-13 and says so, but the owner action that uses it (`docs/OWNER_ACTIONS.md` 47.10) has no "re-read before acting" step for the egress document (the proxy draft's own header tells the reader to re-check prices on the day). Two examples already differ from the text: the Moyasar Allowed IPs page is now stamped "Nov 24, 2026" while the document cites it as "updated 11 November 2026" (line 104; the quoted rules still match), and Azure's Saudi region ("announced for November 2026 ... no launch notice by 13 November", lines 204-207) is a statement that can change in days. AWS "on track to launch in December 2026" (line 201) was re-confirmed on 2026-11-25.
- Evidence: re-fetch of `docs.moyasar.com/guides/dashboard/setting-up-your-ip-whitelist` on 2026-11-25: "You must list at least one address", "live cannot be set back to any IP address", "Last updated: Nov 24, 2026". Re-fetch of the AWS announcement: "on track to launch in December 2026".
- How to reproduce or confirm: fetch the pages named above.
- Impact: none today; the Moyasar rules the decision rests on were re-confirmed unchanged. Recorded so Phase 7 or the owner re-reads the Moyasar page, which governs an irreversible step (the live list cannot be set back), before the live list is saved.
- Confidence: confirmed
- Suggested fix: none required; optionally add "re-read the Moyasar page on the day" next to the 47.12 step.
- Live step implied: none
- Fixed since the pinned commit: no (not a defect in the file).

### F-DLG-03-005 One paragraph is hand-wrapped inconsistently

- Severity: info
- Aspect: documentation quality
- Where: `docs/integrations/Saudi_Apps_Static_Egress_20261113.md:358`
- Effective: yes
- What is wrong: line 358 is 135 characters ("... budget $59 a month. The same page says "Upgrading or downgrading your plan does not change") while the paragraph around it is wrapped near 80 characters. It is residue of a late edit that appended a sentence without re-wrapping. `*.md` is in `.prettierignore`, so no gate catches it.
- Evidence: `awk 'NR>=356 && NR<=360 {print NR": "length}'` prints `356: 56`, `357: 77`, `358: 135`, `359: 77`, `360: 19`.
- How to reproduce or confirm: the awk command above.
- Impact: none beyond diff readability.
- Confidence: confirmed
- Suggested fix: re-wrap the paragraph.
- Live step implied: none
- Fixed since the pinned commit: no.
