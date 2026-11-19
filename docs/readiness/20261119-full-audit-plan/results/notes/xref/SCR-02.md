# SCR-02 cross-references

- The `isMain` guard defect (main module skipped through a symlinked path) is in
  three scripts: `scripts/bundle-forbidden-libs.mjs` (F-SCR-01-001),
  `scripts/check-immutable-asset-names.mjs:67` and
  `scripts/check-workflow-pins.mjs:107` (F-SCR-02-001). Any SCR-03 script with
  the same guard should be checked for it.
- `docs/reference/database.md` is not a reliable RLS index (F-SCR-02-008).
  Cross audits on access (X01) should read `pg_policies` on a chain clone, not
  the reference page.
- `docs/ownership.json` source `supabase/functions/tap-*/**` matches no file
  (Tap removed); the other 22 rules all match at least one tracked file.
- `checkout-preview-parity.sh --check` passes at the pinned tree against
  `sma_chain_template` (digest `096d83735e2f`, 23 carts, card and cash agree).
  The `place_order` / `compute_order_snapshot` md5 pair on the chain is
  `12b6816d256c` / `22e2d4293545`.
