# BIN-01 findings: binary assets

Package files: the 28 binary assets listed under `## BIN-01` in `PACKAGES.md`
(23 PNG, 5 JPEG). Blobs recomputed with `git hash-object` on disk and equal to
`ledger.tsv` for all 28. The package has no code units (`units.tsv` holds no
BIN-01 row), so no units file is written.

Method, per PLAN.md §2.1 row `binary` and the §5.1 lenses:

- **Opened every file.** All 21 distinct images were viewed. The three
  smallest (two favicons and `icon-192`) were viewed side by side in a scratch
  montage. Byte-identical duplicates were matched by blob and sha256 rather
  than viewed twice.
- **Type and dimensions** were read with `file` and ImageMagick `identify`.
  Alpha was read with `convert -alpha extract`.
- **Metadata.** A scratch script walked every PNG chunk and every JPEG marker.
  Each PNG has only IHDR, IDAT and IEND, with no bytes after IEND. Each JPEG has
  only APP0 JFIF, DQT, SOF2, DHT and SOS, ending at EOI. So there is no EXIF,
  GPS, author, comment, text chunk, thumbnail or appended payload. The detector
  was first checked on known positives: a scratch PNG carrying a `tEXt` comment
  and a scratch JPEG carrying a `COM` segment. It reported both.
- **Content.** The five source captures and five store screenshots were read
  for customer data and secrets. They show the owner's own account, per
  `docs/PLAY_STORE_SUBMISSION.md:909`. Visible content: display name "User", a
  loyalty balance, a saved-address count, order tickets #1/#2/#3 with dates,
  totals and one branch name. No phone number, address, email, token, key or
  other person's data is visible. The iOS status bar in the captures shows only
  the clock, a location arrow, signal and battery, and the build script crops
  it out.
- **Rebuilds.** All four script checks were run in the worktree, which was left
  unmodified (`git status` clean for these paths afterwards). `logo:check`,
  `play-icon:check`, `play-feature-graphic:check` and `play-screenshots:check`
  all exited 0. Each check was then shown able to fail in a scratch copy:
  - a substituted logo mark made `logo:check` exit 1;
  - a one-pixel change to the Play icon made `play-icon:check` exit 1;
  - a one-pixel change to the feature graphic made `play-feature-graphic:check`
    exit 1;
  - a raw capture dropped in as `phone-1` made `play-screenshots:check` exit 1.
- **Screenshot rebuild.** `play-screenshots:check` checks only shape, so the
  screenshots were also rebuilt with `scripts/build-play-screenshots.mjs`. The
  rebuild used the repository's `playwright` and `/usr/bin/google-chrome`, in a
  scratch copy. All five outputs are sha256-identical to the committed files.
  That proves the only content edit is the documented banner splice on
  `phone-5`.
- **Safe zones,** measured as the furthest non-white ink pixel from the centre:
  - `apps/mobile/assets/adaptive-icon.png`: ink reaches 60.6% of the half-edge,
    inside Android's 66/108 safe circle (61.1%). The margin is thin but holds.
  - `public/icon-maskable-512.png`: ink reaches 50.6%, inside the 80% maskable
    safe zone.
- **Duplicates.** `apps/mobile/assets/{adaptive-icon,favicon,icon,splash}.png`
  are byte-identical to the same names under `assets/`.
  `public/logo.png` is byte-identical to both `icon.png` copies (the master).
  `public/logo-mark.png` is byte-identical to `apps/mobile/assets/logo-mark.png`
  (450 px). `assets/logo-mark.png` differs on purpose: it is 885 px, per
  `scripts/build-logo-mark.mjs:45-53`.

No critical or high findings. No secret and no personal data in any asset.

### F-BIN-01-001 Four committed image files are referenced by nothing in the tree

- Severity: low
- Aspect: dead and duplicate code, repository hygiene
- Where: `assets/adaptive-icon.png`, `assets/favicon.png`, `assets/splash.png`, `apps/mobile/assets/splash.png`
- Effective: no (nothing loads them; that is the defect)
- What is wrong: three files under the root `assets/` and one under `apps/mobile/assets/` are referenced by no tracked file. Together they are about 958 KB.
  - The root copies are byte-identical to the mobile copies: blobs `ce4f1c98b27d`, `98dd4f5fab32` and `5e64549e5e4d`.
  - The only app config is `apps/mobile/app.json`, which resolves `./assets/…` relative to `apps/mobile/`.
  - The splash plugin uses `./assets/adaptive-icon.png` (`apps/mobile/app.json:76`), not `splash.png`.
  - Two other root-`assets/` files are live, which makes the dead ones look live too: `assets/icon.png` and `assets/logo-mark.png` are inputs to `build-play-icon.mjs:36` and `build-play-feature-graphic.mjs:49`.
- Evidence:
  - `git grep -n "splash\.png"` (excluding the audit directory) returns nothing. The same search form for `adaptive-icon\.png` returns `apps/mobile/app.json:2` and `docs/PLAY_STORE_SUBMISSION.md:1`, so the search is shown to work.
  - A search for root-relative `assets/` references outside `apps/mobile` finds only `docs/ownership.json:293` (`assets/store/**`) and the four store scripts. None of them names `adaptive-icon`, `favicon` or `splash`.
  - `git ls-files` lists only `apps/mobile/app.json`, `apps/mobile/app.config.js` and `apps/mobile/eas.json` as Expo config. `app.config.js` contains no `splash`, `icon` or `asset` string.
  - History, as context only: commit `d4bfdec` is in this clone but is not an ancestor of the pinned tree. It ("delete the shadow app config") removed a root `app.json` whose splash `image` was `./assets/splash.png`. Commit `012956a` replaced the mobile splash image with the adaptive icon.
- How to reproduce or confirm: from the worktree root, run `git grep -n "splash\.png" -- . ':!docs/readiness/20261119-full-audit-plan'` (empty), then `git grep -nE "assets/(adaptive-icon|favicon)\.png" -- . ':!apps/mobile' ':!docs/readiness/20261119-full-audit-plan'` (empty).
- Impact: no runtime effect. A maintainer who updates the brand art may edit a root copy and see no change, or keep two copies in sync for nothing. The files add about 958 KB to every clone.
- Confidence: confirmed for references in tracked files. Something outside the repository, such as a local EAS profile or a manual upload, could still use them. That is unknown, and nothing in the tree points to it.
- Suggested fix: delete the four files, or state in a README which root `assets/` files are script inputs and which are not.
- Live step implied: none.

### F-BIN-01-002 The Play checkout screenshot shows a checkout without the payment-method section the shipped app renders

- Severity: low
- Aspect: truth of claims (store listing), customer-facing accuracy
- Where: `assets/store/screenshots/phone-5-checkout.png` (and its source `assets/store/screenshots/source/capture-5.jpg`); shipped UI at `apps/mobile/src/features/checkout/CheckoutScreen.tsx:1126-1139`
- Effective: yes (this is the committed listing asset)
- What is wrong: the store screenshot runs from the discount-code field to the totals, the place-order button and the policy line, with no payment-method section. The checkout at the pinned commit always renders `<Section title={t('paymentMethodTitle')}><PaymentMethodPicker …/>`. That is either the method options, none preselected, or a blocking notice when none is available (`view/PaymentMethodPicker.tsx:1-22`). The capture also predates removal of the "online payment unavailable" banner. The build script splices that banner out (`scripts/build-play-screenshots.mjs:39-51`), which makes the image more accurate but cannot add the missing picker.
- Evidence:
  - The viewed screenshot contains no payment-method heading or options.
  - `CheckoutScreen.tsx:1126-1127`: `<Section title={t('paymentMethodTitle')}>` / `<PaymentMethodPicker`.
  - The repository already records the gap. `docs/PLAY_STORE_SUBMISSION.md:943-948`: "THEY ARE ONE BUILD BEHIND … the shipped checkout carries a selector these captures predate … the checkout screenshot is not what a customer will see today".
- How to reproduce or confirm: open `phone-5-checkout.png` and compare it with a local render of the checkout screen, or read `CheckoutScreen.tsx:1126-1139`.
- Impact: listing viewers see a checkout flow that differs from the app. Play asks screenshots to depict the app accurately. The difference is small and cannot cost a customer money, so this is low.
- Confidence: confirmed that the image lacks the section and the code renders it. Whether Play would act on it is unknown.
- Suggested fix: re-capture the checkout (and, while there, the other four) from a current Android build, place the captures in `source/`, and re-run the build script.
- Live step implied: replacing screenshots in the Play Console is an owner action. Screenshots can change without a new release (`docs/PLAY_STORE_SUBMISSION.md:946-947`).

### F-BIN-01-003 Six derived icon files have no committed generator or check, unlike the logo mark and the store assets

- Severity: info
- Aspect: dead and duplicate code (unguarded copies of one artwork), tests
- Where: `public/favicon.png`, `public/icon-192.png`, `public/icon-512.png`, `public/icon-maskable-512.png`; also the mobile-only derivations `apps/mobile/assets/favicon.png` and `apps/mobile/assets/adaptive-icon.png`
- Effective: yes
- What is wrong: `docs/ADMIN_PUSH_NOTIFICATIONS.md:105` says the three PWA icons are "Generated from `public/logo.png`", but no script in the tree generates or checks them. The logo mark, the Play icon, the feature graphic and the screenshots each have a script and a CI check. These icons are a second, unguarded set of renderings of the same master. A master change will not reach them, and nothing will say so.
- Evidence: `git grep -n "icon-maskable\|icon-192" -- scripts docs/ADMIN_PUSH_NOTIFICATIONS.md` matches only the documentation line. `package.json:17-24` defines `logo:*`, `play-icon:*`, `play-feature-graphic:*` and `play-screenshots:*` scripts and nothing for these icons. Viewed today, all six show the same chef-rooster artwork as `public/logo.png`, at the sizes their declarations require (`public/manifest.webmanifest:14-16`, `index.html:6`, `apps/mobile/app.json:34,46`).
- How to reproduce or confirm: run the `git grep` above. Then list `scripts/` and confirm no file writes `public/icon-*.png` or `favicon.png`.
- Impact: none today, since the icons match the master. The risk is future drift after a brand change.
- Confidence: confirmed (absence shown with a search that finds the known documentation positive).
- Suggested fix: add these to `build-logo-mark.mjs`'s targets or a sibling script with a `--check` mode. Otherwise reword the documentation to "derived by hand from".
- Live step implied: none.
