# DLG-08 cross-references

- The location-uses draft and the map-processor draft both rewrite the same live "Device location" line of `privacy_policy`; the card-payments privacy draft carries a third version. Only one can be published; OWNER_ACTIONS 43 already says to decide first.
- Terms draft TC-1 and TC-4 depend on the refund migration for cancelled paid orders (see F-DLG-08-003); owners of DOW and DMG packages should check whether it is applied live.
- `PAYMENT_ALLOW_TEST_CHECKOUT` (F-DLG-08-004) must be unset before go-live; it is a function secret, so only a Phase 7 check or the owner can confirm.
