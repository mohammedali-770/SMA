# WAV-03 state machines

Order status as offered by the receipt (`OrderReceiptModal.tsx:40-46`, `:168-193`), from `ORDER_STATUS_TRANSITIONS` (`AppContext.tsx:256-263`), which matches the server's `admin_set_order_status` case table (20260918120000):

| from | offered in select | cancel button | prompt |
| --- | --- | --- | --- |
| received | preparing | yes | cancel only; unpaid-online prompt in `LiveOrdersPanel` |
| preparing | ready | yes | as above |
| ready | out_for_delivery, delivered (any order type) | yes | as above; `delivered` is terminal with no prompt (F-WAV-03-001) |
| out_for_delivery | delivered | yes | as above |
| delivered | none | no | select still enabled, all other options disabled |
| cancelled | none | no | select disabled |

Integrity incident triage (`orderIntegrityTriage.ts`, server 20260721170000): `open` offers Ack and Suppress; `acknowledged` offers Suppress; `suppressed` and `resolved` offer nothing. Suppression has no maximum duration (F-WAV-03-007).
