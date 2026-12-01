# VND-01 findings: vendored third-party bundle

Package file: `public/vendor/mapbox-gl-rtl-text-v0.4.0.js` (1 line, 133 355
bytes, blob `44568f433348`). The package has no code units (`units.tsv` holds
no VND-01 row), so no units file is written.

## Method

Per PLAN.md §2.1 row `vendored`, then the §5.1 lenses.

1. **Provenance by hash.** The registry record for
   `@mapbox/mapbox-gl-rtl-text` lists versions 0.1.0 to 1.0.0. Version 0.4.0
   was published 2026-03-23, has `fileCount` 8 and tarball shasum
   `eb02e379aac1`. The tarball was downloaded from `registry.npmjs.org`. Its
   sha1 is `eb02e379aac1` and its sha512 equals the registry `integrity`
   (`sha512-WNSgEFxXd2a1…`). Its `dist/mapbox-gl-rtl-text.js` has these
   hashes:
   - sha256 `ca7b9d54a01e`, git blob `44568f433348`, from the npm tarball;
   - sha256 `ca7b9d54a01e`, from `cdn.jsdelivr.net/npm/@mapbox/mapbox-gl-rtl-text@0.4.0/dist/mapbox-gl-rtl-text.js`,
     a second source;
   - sha256 `ca7b9d54a01e`, blob `44568f433348`, the vendored file in the
     pinned tree (equal to `ledger.tsv`);
   - sha256 `ca7b9d54a01e`, the vendored file in the current tree (`50a2241`).

   All four are identical. The file is the publisher's, unmodified, so the
   critical-finding branch of §2.1 does not apply.

2. **Reading anyway.** Since the file is small apart from its wasm payload, it
   was read as well. The base64 wasm literal (characters 412 to 130 801) was
   cut out in a scratch copy. The remaining 2 972 characters of JS glue were
   pretty-printed to 178 lines and read in full. The glue decodes the base64
   with `atob` (or `Buffer` under Node), calls `WebAssembly.instantiate` or
   `WebAssembly.compile`, and wraps the ICU exports `ushapeArabic`,
   `bidiProcessText`, `bidiSetLine`, `bidiGetVisualRun` and
   `bidiWriteReverse`. It then calls `self.registerRTLTextPlugin(i)` when that
   exists, and exports through CommonJS, AMD or a global. A scan of the glue
   for `fetch`, `XMLHttpRequest`, `importScripts`, `eval(`, `Function(`,
   `postMessage`, `location`, `document`, `http`, `localStorage`, `cookie` and
   `navigator` found none. The scan was checked on a known positive: `atob`
   and `WebAssembly` are found in the same text. The wasm binary itself was
   not disassembled. Its integrity rests on the hash match in step 1.

3. **Behaviour under the shipped CSP, executed locally.** The plugin was
   served by a scratch Node server with the exact `Content-Security-Policy`
   from `vercel.json:74`. Only `upgrade-insecure-requests` was dropped, since
   the test runs over plain HTTP on 127.0.0.1. The page ran in headless
   Chrome 153 through `playwright-core`. It loaded the plugin in a `blob:`
   worker, the way mapbox-gl 3.25 does: `mapbox-gl.js` sets
   `mapboxgl.workerUrl = URL.createObjectURL(new Blob(...))` and
   `syncRTLPluginState` runs `await import(o)` on the plugin URL. Control
   first, with the same server and no CSP: `worker imported` and
   `worker registered:function:3`. Shaping the four-letter Arabic word for
   "salaam" returns three code units, because lam-alef forms a ligature.
   Then with the CSP the result was `worker imported`, followed by
   `worker rejected:CompileError: WebAssembly.instantiate(): Compiling or
instantiating WebAssembly module violates the following Content Security
policy directive because 'unsafe-eval' is not an allowed source of script`.
   That is F-VND-01-001.

### F-VND-01-001 The shipped CSP blocks the plugin's WebAssembly, so Arabic Mapbox labels are never shaped, contrary to `src/lib/map.ts:43-46`

- Severity: low
- Aspect: correctness; truth of comments; failure visibility; tests
- Where: `public/vendor/mapbox-gl-rtl-text-v0.4.0.js:1` (inline wasm compiled through `WebAssembly.instantiate` / `WebAssembly.compile`); `vercel.json:74` (`script-src 'self' 'sha256-…' https://maps.googleapis.com`, with no `'wasm-unsafe-eval'`); `src/lib/map.ts:43-47,59-65` (`ensureRtlTextPlugin`). It is called only from `src/components/admin/DeliveryZoneModal.tsx:122`. `src/components/mobile/LocationPicker.tsx:5` imports it but never calls it, and that picker is used only by the admin `BranchEditModal.tsx:18-19,183`.
- Effective: unknown. The bundle and the CSP both ship to Production. Whether the Mapbox path runs depends on `VITE_MAP_PROVIDER` in Vercel, which this audit may not read. `src/lib/map.ts:14` falls back to `mapbox` when the value is unset, and `.env.example:33` recommends `google`.
- What is wrong: Plugin version 0.4.0 is ICU compiled to WebAssembly. Since 0.3.0 the package compiles an inline wasm module at load time. Under CSP Level 3, compiling WebAssembly needs `'wasm-unsafe-eval'` (or `'unsafe-eval'`) in `script-src`. The site's policy has neither. The policy also binds the mapbox-gl `blob:` worker, which inherits the document's CSP. So the module import succeeds and the wasm compile is refused. The plugin's async initialiser rejects, unhandled, and `registerRTLTextPlugin` is never called. mapbox-gl then waits in its parsing state for a registration that never comes. Its `setRTLTextPlugin` callback at `map.ts:62` is a no-op and is not reached by this error, so nobody sees the failure. The comment at `map.ts:43-46` says the plugin is self-hosted "so the strict `script-src 'self'` CSP in vercel.json keeps working". Self-hosting satisfies the script-load half and not the wasm half.
- Evidence: `vercel.json:74`: `"default-src 'self'; script-src 'self' 'sha256-xsnFLkXSUMJKhiwLutY7ZVGuc4mCrO61R/9Q5aNG/Ek=' https://maps.googleapis.com; worker-src 'self' blob:; …"`. `grep -c "wasm-unsafe-eval\|unsafe-eval" vercel.json` gives 0 in both trees. Vendored glue (pretty-printed): `var Q = WebAssembly.instantiate, g = WebAssembly.compile; return B ? Q(A, B) : g(A);`. mapbox-gl 3.25 `dist/mapbox-gl.js`: `async syncRTLPluginState(e,s,i){… try{await import( /* webpackIgnore: true */ /* @vite-ignore */ o),t.eH.isParsed()?i(null,!0):this.rtlPluginParsingListeners.push(i);}`. In the local run, Chrome 153 gave `worker imported` / `worker registered:function:3` without the CSP. With the CSP it gave `worker imported` / `worker rejected:CompileError: WebAssembly.instantiate(): Compiling or instantiating WebAssembly module violates … because 'unsafe-eval' is not an allowed source of script …`. The main-thread `WebAssembly.compile` of an 8-byte empty module was refused the same way.
- How to reproduce or confirm: Serve the vendored file and a page from a local server that sends the `vercel.json:74` policy. Load the file in a `blob:` worker by `import(url)`, with `self.registerRTLTextPlugin` defined to report back, and run it in Chrome. The scratch harness is at `/tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/vnd01test/server_import.mjs`, driven by `drive.mjs` in the same folder. To settle Production, open the delivery location picker with the Mapbox provider over Arabic street labels and read the worker console for the CompileError.
- Impact: When the provider is Mapbox, Arabic place and street labels on the web console's delivery-zone map render as disconnected glyphs in reversed order. Staff draw delivery areas over Riyadh streets on that map. The branch-location picker never loads the plugin, so its labels are unshaped under any CSP; that file belongs to WCO-02 (see the xref note). The customer app is native Expo and does not use this file. There is no data or money impact. The workaround is the Google provider, which `.env.example` already recommends and which shapes Arabic natively.
- Confidence: confirmed for the mechanism (executed in Chrome under the exact policy, with a no-CSP control). Likely for Production. What would settle it is the live `VITE_MAP_PROVIDER` value and one browser check. Firefox and Safari were not run. Both enforce the same CSP Level 3 wasm rule in current releases, but that is not measured here.
- Suggested fix: Add `'wasm-unsafe-eval'` to `script-src`. It permits WebAssembly compilation only, not JS `eval`. Alternatively, drop the plugin if Mapbox is retired as a provider. Correct the `map.ts:43-46` comment either way. A browser test that asserts `getRTLTextPluginStatus()` reaches `loaded` (not `loading` or `parsing`) under the production headers would have caught this. No such test exists: `git grep -i "rtlTextPlugin"` finds only `map.ts` and the two callers.
- Live step implied: Changing `vercel.json` ships with the next web deploy (a merge to the default branch deploys, CLAUDE.md §13). Confirming Production needs the owner to read `VITE_MAP_PROVIDER` in Vercel.
- Fixed since the pinned commit: no. In the current tree `vercel.json:74` still has no `wasm-unsafe-eval`, `src/lib/map.ts:43-47,62` is unchanged, and the vendored file is byte-identical.

### F-VND-01-002 The vendored bundle ships without the BSD-2-Clause and ICU notices its licence requires

- Severity: low
- Aspect: licensing; data (what is published)
- Where: `public/vendor/mapbox-gl-rtl-text-v0.4.0.js:1`; `public/vendor/` (no licence file)
- Effective: yes. The file is served publicly from `/vendor/` on the web origin.
- What is wrong: The package licence (`LICENSE.md` in the 0.4.0 tarball, `"license": "BSD-2-Clause"`) says: "Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the following disclaimer in the documentation and/or other materials provided with the distribution". It also carries the ICU / Unicode notice for the compiled ICU code. The publisher's minified `dist` file has no header, so copying only that file drops both notices. The repository has no NOTICE or third-party licence file anywhere.
- Evidence: `grep -c -i "copyright\|license\|licence"` on the vendored file gives 0. The same grep on `node_modules/mapbox-gl/dist/mapbox-gl.js` finds `Copyright` (the known positive). `git ls-files | grep -i -E "notice|third.?party|licen[cs]e|attribution"` lists only `.agents/skills/frontend-design/LICENSE.txt` and unrelated `Notice` UI components. `ls public/vendor` shows only the bundle, in both trees.
- How to reproduce or confirm: Run the two greps above. Extract the 0.4.0 tarball and read `package/LICENSE.md`.
- Impact: A licence-compliance gap for a BSD-2 / ICU component redistributed from the site. Legal exposure is small. Store review and procurement checks can ask for it.
- Confidence: confirmed that no notice ships. Whether serving the file counts as "distribution" needing the notice is a legal reading, and is likely.
- Suggested fix: Add the package `LICENSE.md` next to the bundle, as `public/vendor/mapbox-gl-rtl-text-v0.4.0.LICENSE.md`, or add a third-party notices page that covers it.
- Live step implied: none beyond an ordinary merge.
- Fixed since the pinned commit: no (current tree `public/vendor/` holds only the bundle).

### F-VND-01-003 The vendored bundle has no recorded provenance and sits outside every dependency gate

- Severity: info
- Aspect: supply chain; tests; dead and duplicate code
- Where: `public/vendor/mapbox-gl-rtl-text-v0.4.0.js:1`; `src/lib/map.ts:44` (the only record of the source, a comment); `scripts/format-check.mjs:66` (excluded from formatting)
- Effective: yes
- What is wrong: The repository records no hash or integrity value for the bundle. `git grep` for its sha256 prefix `ca7b9d54a01e` or its blob prefix `44568f433348` finds nothing outside the audit plan. No script re-checks it against the registry. Because it is not a `package.json` dependency, `npm audit`, the `Dependency audit (high+)` CI job and any update tool never see it. A silent replacement would pass every gate, and so would a known-vulnerable version. Version 1.0.0 was published 2026-10-05 and nothing would flag the gap. The file arrived in `0abfcdd` (#368, "Bulk import for branch trading hours and delivery areas"). It was the only change of that kind in that commit, so the commit message does not say where the file came from.
- Evidence: Hash comparison in the Method section: today the file is byte-identical to the publisher's. `git log --diff-filter=A -- public/vendor/mapbox-gl-rtl-text-v0.4.0.js` gives `0abfcdd 2026-09-13 Bulk import for branch trading hours and delivery areas (#368)`. The registry `time` gives `1.0.0: 2026-10-05T08:03:28.809Z`. No `.github/dependabot.yml` exists.
- How to reproduce or confirm: Run the git commands above. Fetch the tarball and compare `dist/mapbox-gl-rtl-text.js` by sha256.
- Impact: No present harm, because the file is genuine today. The gap is that a future substitution or an unpatched advisory would go unnoticed.
- Confidence: confirmed
- Suggested fix: Record the sha256 and source URL next to the file, for example in a small manifest. Add a check that compares the two, or install the package from npm and copy it at build time so the lockfile's `integrity` and `npm audit` cover it.
- Live step implied: none
- Fixed since the pinned commit: no (current tree unchanged at these paths).

## What could not be verified

- The wasm module was not disassembled or reviewed instruction by
  instruction. Its trust rests on the byte-identical match with two publisher
  sources.
- The Production value of `VITE_MAP_PROVIDER` (Vercel env) was not read, so
  whether F-VND-01-001 affects live users is unknown.
- F-VND-01-001 was executed in Chrome only. Firefox and Safari were not run.
