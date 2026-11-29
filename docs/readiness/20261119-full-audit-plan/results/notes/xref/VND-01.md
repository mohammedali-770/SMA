# VND-01 cross-references

- **CFG-01 (`vercel.json:74`)**: `script-src` has no `'wasm-unsafe-eval'`.
  Headless Chrome 153 refuses the RTL plugin's WebAssembly compile under this
  exact policy, in the page and in a `blob:` worker. Any other WebAssembly
  the web build might load meets the same refusal. That includes the mapbox-gl
  3.25 optional decoders named in its config (`DRACO_URL`, `MESHOPT_URL`,
  `BUILDING_GEN_URL`), if a style ever triggers them. Details: F-VND-01-001.
- **WLB-04 (`src/lib/map.ts`)**:
  - `:43-46` claims self-hosting keeps the strict CSP working. That is false
    for the wasm half (F-VND-01-001).
  - `:5` says "Mapbox is the default", and `:14` does fall back to `mapbox`.
    But `:39` calls Mapbox the "fallback provider". The two comments
    contradict each other.
  - `:62` passes a no-op callback, so a plugin load error is never visible.
- **WCO-02 (`src/components/mobile/LocationPicker.tsx:5`)**: it imports
  `ensureRtlTextPlugin` and never calls it (`grep -n "ensureRtlTextPlugin("`
  finds no call there; the same grep finds the call at
  `DeliveryZoneModal.tsx:122`). So the branch-location picker, used by
  `src/components/admin/BranchEditModal.tsx:18-19,183`, never shapes Arabic
  labels. The current tree is unchanged.
- **WAD-02 (`src/components/admin/DeliveryZoneModal.tsx:122`)**: the only
  caller of the plugin.
- **Mobile map package (`apps/mobile/src/components/LocationPickerMap.tsx:115-116`)**:
  the Expo app loads `mapbox-gl` 3.7.0 from `api.mapbox.com` in an inline
  HTML document and does not load the RTL plugin at all. Arabic shaping there
  is that package's question.
- **DEP-\* / CIW (dependency gates)**: the vendored bundle is outside
  `package.json`, so `npm audit` and the `Dependency audit (high+)` job never
  cover it. No hash is recorded in the repository (F-VND-01-003).
