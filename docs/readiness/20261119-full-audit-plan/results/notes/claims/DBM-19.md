# Claims: DBM-19

| Claim | Where | Result |
| --- | --- | --- |
| `import_lazywait_catalog` reproduced verbatim from 20260824120000 apart from a declaration and the call | 20260826080000:281-284 | true, by body diff; pre-image md5 `58d2b732f11c` / 14,387 recomputes |
| Every add-on's `addons_group_id` is null; 0 of 10 non-empty | 20260826080000:37-41 | not verifiable locally (Production data) |
| Only groups some item references are imported; the stray group is skipped by rule | 20260826080000:51-53 | true on the clone (`skipped_unreferenced` counted) |
| Names fall back to the other language, then a literal | 20260826080000:60-63 | true on the clone (null `name_en` took the Arabic name) |
| Price rule identical to products and variants | 20260826080000:65-67 | true for price; visibility is not identical (F-DBM-19-002) |
| `max_selection` first, `multi_max` as alternate spelling | 20260826080000:136-138 | partly: a stated `max_selection = 0` hides a positive `multi_max` (F-DBM-19-003) |
| A second import cannot duplicate what the first created | 20260826080000:73-77 | true on the clone (second run created 0) |
| Not callable directly; `import_lazywait_catalog` checks `is_admin()` | 20260826080000:273-275 | true; clone ACL service_role and owner only |
| Bodies byte-identical to the repository file after apply, `ed5e1023…` 8,109 and `8ccdc8cf…` 14,816 | docs/MIGRATIONS.md:1720 | file side recomputes to both values |
| Comp is automatic, zeroes everything including delivery, no cap | 20260826090000:17-26 | true (worked order Ck) |
| Deactivated, never deleted | 20260826090000:32-33 | false for account deletion: `on delete cascade` at :35, and the erasure function deletes the row explicitly (20260919120000:97) |
| Column grant closes `note` and `added_by` to the customer | 20260826090000:55-67 | true on the clone (`42501` on `note`) |
| `admin_set_comp_member` mirrors `admin_set_user_role` | 20260826090000:137-139 | partly: the mirror takes neither the advisory lock nor the row lock (F-DBM-19-006) |
| Separate comp columns keep `discount_amount` meaning coupon | 20260826090000:121-124 | true; the columns were added without the customer column grant (F-DBM-19-001) |
| Three bodies reproduced verbatim from their current definitions apart from the comp edits; pre-image hashes | 20260826100000:47-52 | true, by body diff and recomputed md5 |
| VAT falls out at 0 with no second rule | 20260826100000:27-28 | true arithmetically; whether a free supply carries no VAT is a tax question (F-DBM-19-005) |
| The delivery minimum still applies to a comp | 20260826100000:41-43 | true (9.99 delivery refused for K) |
| "It has not bitten anyone only because begin_checkout_session refuses ... see the header of this migration" | 20260826100000:645-648 | the header of this file says nothing about `begin_checkout_session`; the text was copied from 20260826060000 (F-DBM-19-006) |
| The online path MUST agree with the cash path | 20260826100000:622-627 | true for tiers and comp; false for option availability and snooze expiry (F-DBM-18-002, F-DBM-19-004) |
| `20260826100000_comp_order_totals.sql` added `orders.is_comped` and `comp_discount_amount` | 20260922120000:14, docs/MIGRATIONS.md:1752 | false: they are added by 20260826090000:125-129 |
