# Claims: DBM-18

Claims made in the four files' headers and comments, and what checking them
found.

| Claim | Where | Result |
| --- | --- | --- |
| The four bodies are copied verbatim from 20260821170000 with only tier edits | 20260824130000:21-24 | true, by diff of each body |
| 20260821170000 last defined all four functions | 20260824130000:13-16 | true, by grep of all migrations |
| `begin_checkout_session` delegates item work and needs no change | 20260824130000:18-19 | true; it only calls `compute_order_snapshot` and merges `notes` |
| The online path "MUST agree with the cash path" | 20260824130000:517-519, 20260826060000:159-164 | true for tiers; false for availability (F-DBM-18-002) |
| No shipped build could satisfy the tier requirement; ordering was impossible from 2026-08-25 06:15 UTC | 20260826050000:4-14 | not verifiable locally (Production logs); consistent with the live version `20260825061502` in `docs/MIGRATIONS.md:1716` and `docs/MIGRATIONS.md:4672` |
| Only the two fallback blocks change | 20260826050000:18-20 | true, by diff |
| `products.price` is kept as the cheapest tier by the importer | 20260826050000:216-219 and two copies | true for `import_lazywait_catalog`; not maintained on direct admin edits |
| Ties break by `sort_order` then `id`, mirroring the client's `cheapestVariant` | 20260826050000:220-221 | partly; the client keeps the first of equal prices in fetch order (see xref note) |
| `compute_order_snapshot` is revoked from anon and authenticated; ACL survives | 20260826060000:24, :45-47 | true on the clone |
| Body confirmed byte-identical to live, `a37ee893…`, 8,631 chars | 20260826060000:41-43 | the file-derived value recomputes to the same hash and length; the live side is not re-checkable locally |
| Body confirmed byte-identical to live, `080be48e…`, 16,915 chars | 20260826070000:52-55 | same as above |
| The only BEFORE trigger on `order_items` validates `note`; the modifier-contract triggers are AFTER INSERT, deferred | 20260826070000:38-43 | true on the clone (current state) |
| No refusal, validation, availability rule or arithmetic changed | 20260826070000:47-50 | true, by diff and by identical worked-order results |
| Locking would close only half the window | 20260826070000:32-34, :408-411 | reasoning is sound: `for share` on a tier row does not block inserting a cheaper tier |
| "Post-payment: never raise on the coupon" | 20260824130000:698-699 | true; the increment has no `usage_limit` guard on this path |
