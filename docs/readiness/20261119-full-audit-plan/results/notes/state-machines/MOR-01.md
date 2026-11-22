# Order-context selection (client), from MOR-01

States of the in-memory order context (`store/OrderContextProvider.tsx`,
`features/order/orderContext.ts`):

| From | Event | To | Who |
| --- | --- | --- | --- |
| none | launch on a tab route, catalog loaded, no valid context | launch chooser shown (`app/(tabs)/_layout.tsx:56-58,74`) | app |
| chooser | Pickup | `/select?type=pickup` | customer or guest |
| chooser | Delivery, signed in | `/select?type=delivery` | customer |
| chooser | Delivery, guest | login, then `/select?type=delivery` (`returnPath.ts:70`) | guest |
| `/select` | open pickup branch tapped, cart valid | pickup context, dismiss to tabs | customer or guest |
| `/select` | saved address in a zone, valid description, cart valid | delivery context | customer |
| `/select` | saved address with invalid description | new-address mode (a new row will be inserted, F-MOR-01-001) | customer |
| `/select` | new pin, valid guidance, in a zone, cart valid | insert address, then delivery context | customer |
| `/select` | cart conflict | conflict sheet: remove and continue (removes first, F-MOR-01-002), review cart, cancel | customer |
| delivery context | user id changes (incl. sign-out) | none | app |
| pickup context | user id changes | unchanged | app |
| any context | catalog makes it invalid (branch inactive, toggles, zone) | `valid = false`, chooser on next tab visit | admin data change |

No persistence; every cold start begins at none. `/select` has no exit on
Android back while the context is invalid (`OrderTypeSelectScreen.tsx:86-95`).
