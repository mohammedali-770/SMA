# CFG-01 cross-references

- **WAD-07 (`src/components/admin/ReportsPanel.tsx`)**: `tsc --strict` flags
  `ReportsPanel.tsx:147-149`, where the product report keys a map on
  `item.productId`, which can be null. Every line of a deleted product lands
  under the key `"null"` with the first such line's name. Confirm with a test
  (F-CFG-01-001).
- **WMO / mobile build packages (`apps/mobile/scripts/export-web.js:17-25`)**:
  the web export falls back to a hardcoded Production Supabase URL and
  publishable key when the variables are absent, so any web export run without
  `apps/mobile/.env.local` targets Production. `.env.example:62-67` documents
  this as intended. Whether a local or CI export can therefore write to
  Production belongs to that package.
- **WLB-08 (`src/lib/vercelConfig.test.ts:195-225`)**: the CSP hash test reads
  only the source `index.html`, not `legal.html` and not the built output
  (F-CFG-01-007).
- **WCO-05 (`src/legal/prerender.ts`)**: escapes every interpolated value
  (`escapeHtml`, `:69-75`); the plugin that calls it is in `vite.config.ts:33-89`
  and has no test of its own (F-CFG-01-008).
- **SCR / E2E (`e2e/serve-dist.mjs`)**: check whether the hermetic e2e server
  applies `vercel.json`'s headers, which is the only place an inline script in
  the Expo export's `dist/app/index.html` would be caught before production.
- **Audit plan itself**: `PLAN.md:45` and `:166` assume Prettier formats and
  checks `.md` files; `.prettierignore:19` excludes them, so the prescribed
  `npx prettier --write` does nothing on results Markdown (F-CFG-01-002).
- **`apps/mobile/src/app/`** ships `dev-fixture.tsx`, `dev-preview.tsx` and
  `dev-sentry.tsx` routes; `vercel.json:13` rewrites every `/app/*` path to the
  Expo shell, so whether those routes are reachable in the production web
  export belongs to the mobile route packages.
