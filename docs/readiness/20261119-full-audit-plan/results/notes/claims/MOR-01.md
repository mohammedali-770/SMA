# Claims checked in MOR-01

| Claim | Where | Verdict | Evidence |
| --- | --- | --- | --- |
| Server re-validates branch and delivery zone, so a spoofed context cannot create an out-of-zone order | `orderContext.ts:8-10` | true | live-chain `place_order` body, branch checks at its lines 119-154 |
| `isBranchOpen` mirrors `CatalogProvider.branchIsOpen` exactly | `orderContext.ts:30` | true | `CatalogProvider.tsx:342` `Boolean(branch?.isActive)` |
| Resolution rule matches the checkout pre-check and the server | `orderContext.ts:51-55` | true | `lib/geo` `deliveryEligibleBranches`; `place_order` lines 125-144 |
| A change in branch hours cannot leave a silently invalid context | `orderContext.ts:66-67` | false | no hours model (`CatalogProvider.tsx:339`), F-MOR-01-004 |
| The gate fires only once the persisted context is hydrated | `orderContext.ts:93,99` | stale | context is session-only, `ready = true` (`OrderContextProvider.tsx:1,21`), F-MOR-01-004 |
| A delivery context is dropped on user change, pickup survives | `orderContext.ts:147-166` | true | provider `:27-33`; tests `:146-163` |
| Branch-switch check mirrors HomeMenuScreen's filter exactly | `cartValidation.ts:8-9` | false | menu uses `isOrderable` (`HomeMenuScreen.tsx:122`), F-MOR-01-004 |
| Missing availability entry means on sale, like the database | `cartValidation.ts:75-78` | true | `CatalogProvider.tsx:307-319` same `?? true` |
| Backend mirrors the description rule (`20260724…`) | `locationDescription.ts:15-16` | true, with a counting difference | `address_description_is_usable`, last redefined in `20261005…`; code points vs UTF-16 (F-MOR-01-003) |
| 500 is the column width of `addresses.description` | `locationDescription.ts:22` | false | column is `text` (F-MOR-01-004) |
| Lazywait order note acceptance is still open question Q5 | `orderNote.ts:21-24` | stale | `docs/lazywait-delivery-open-questions.md:80-83` ANSWERED (F-MOR-01-004) |
| Item note bound mirrors `order_item_note_is_acceptable` | `orderNote.ts:37-39` | true | function returns `char_length(...) <= 140` |
| The server normalizes the note identically | `orderNote.ts:83` | partly false | whitespace sets differ (F-MOR-01-003) |
| JS length counts characters as `char_length` does | `orderNote.test.ts:48-49` | true for BMP text only | F-MOR-01-003 |
| `dismissTo` fixed duplicated tabs layouts (measured 2026-11-11) | `OrderTypeSelectScreen.tsx:97-102` | not verifiable from source | the code uses `dismissTo` at `:89,:103`; the production measurement is a recorded claim |
| Guest delivery needs an account because `addressBook.create` needs a session | `OrderTypeSelectScreen.tsx:272-274` | true | `api.addresses.create` calls `requireCustomerId(user?.id)` (`services/api.ts:622-624`) |
