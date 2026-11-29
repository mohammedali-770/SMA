# WLB-08 claims checked

| Claim | Where | Verdict |
| --- | --- | --- |
| Vite reports a failed lazy chunk as `vite:preloadError` with the error on `event.payload`, and cancelling makes the import resolve to `undefined` | `staleAssetRecovery.ts:8-10,27-30` | True for Vite 6.4.5: `handlePreloadError` sets `e.payload = err`, throws unless `defaultPrevented`, and wraps `baseModule()`. |
| A missing chunk's 404 carries the immutable header | `staleAssetRecovery.ts:13-16` | True by the source: the `/assets/(.*)` header rule has no status condition. The compiled route order was not verified (no `vercel build`). |
| A reload revalidates `index.html` | `staleAssetRecovery.ts:19-20` | True as far as the tree shows: no `Cache-Control` rule for `/` or `/index.html`, and `public/sw.js` has no fetch handler. |
| `main.tsx` installs the listener before the first render | `staleAssetRecovery.test.ts:170-176` | True: `src/main.tsx:30` before `:32`. |
| A Vercel production build refuses a missing URL or key | `supabase.ts:19`, `supabaseKey.ts:44-47` | True: `vite.config.ts:96-97`. |
| Every request goes to a placeholder host when env is unset | `supabase.ts:16-18` | Partly false: a blank (set but empty) URL throws at import (F-WLB-08-002). |
| The web and mobile `supportContact.ts` are code-identical and enforced | `supportContact.ts:8-10` | True: `diff` shows only header-comment hunks; `mirrorParity.test.ts:65-67` lists the pair. |
| The duplicate test ran "114 assertions" | `supportContact.ts:12-13` | False: 54 `expect` calls; 114 is the line count (F-WLB-08-003). |
| The admin panel uses these validators to warn when a value would be hidden | `supportContact.ts:5-6` | Partly true: phone, WhatsApp and email only, not hours or description (F-WLB-08-001). |
| Links are built from a vetted email | `supportContact.ts:16-19` | Overstated: the scheme is fixed, but a query part is admitted (F-WLB-08-005). |
| The thresholds match `docs/DEPLOY.md` | `webBudget.test.ts:120-125` | True: `docs/DEPLOY.md:57-59` (1040, 1900, 150 KB). |
| The app registers eight start-up fonts | `webBudget.test.ts:49-58` | True: `startupFontNames` on `fonts.ts` returns eight names. |
| `index.html`'s inline script hash is listed in the CSP | `vercelConfig.test.ts:195-225` | True: recomputed hash starts `xsnFLkXSUMJK`, as in `vercel.json:74`. |
