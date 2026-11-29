# Claims about the vendored RTL bundle, checked by VND-01

| Claim (where) | Checked against | Result |
| --- | --- | --- |
| `src/lib/map.ts:44` the file is "vendored from @mapbox/mapbox-gl-rtl-text@0.4.0" | npm tarball 0.4.0 (integrity matches the registry) and jsDelivr: `dist/mapbox-gl-rtl-text.js` sha256 `ca7b9d54a01e` equals the vendored file | True, byte-identical |
| `src/lib/map.ts:45-46` self-hosting means "the strict `script-src 'self'` CSP in vercel.json keeps working" | Headless Chrome 153 under the `vercel.json:74` policy, with a no-CSP control | **False.** The script loads, then the wasm compile is refused and the plugin never registers (F-VND-01-001) |
| `src/lib/map.ts:58-59` "plugin failures are swallowed (labels just fall back to unshaped text rather than breaking the map)" | The plugin's async initialiser rejects unhandled inside the worker; mapbox-gl waits in `parsing` | True that the map keeps working. The failure is invisible, not reported |
| `scripts/format-check.mjs:66` the file is a "vendored third-party minified bundle" | Hash match above | True |
