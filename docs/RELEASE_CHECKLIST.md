# Spicy Meal Release Checklist

> **First written 2026-08-12; amended in place since, each amendment carrying its own date (latest 2026-11-22); corrected 2026-11-26 by the document audit.** The banner used to say only "Updated 2026-08-12", which hid the later amendments. Keep this checklist aligned with the actual workflow files. A stale checklist is a release risk, not documentation trivia.

The web/admin release path and the native mobile release path are related but not identical. A green web build does **not** prove the native app is safe to ship.

## 0. Change-control first

Before release work:

- [ ] Work is on a fresh purpose-specific branch from `origin/claude/project-build-ie4b56`.
- [ ] A PR targets `claude/project-build-ie4b56`.
- [ ] No direct production-branch push/merge is being used.
- [ ] Any action that requires explicit owner approval has that approval in the conversation.
- [ ] **`PAYMENT_ALLOW_TEST_CHECKOUT` must be unset** in the Supabase Edge Function secrets before card payments go live. It lets test cards pay real orders, for the testing phase only (`PAYMENTS.md` §3, `OWNER_ACTIONS.md` §60). *Added 2026-11-18.* Delete **`PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS`** with it: since 2026-11-22 the switch admits only the customers that list names. *Amended 2026-11-22.* **SET as of 2026-11-30**, for two of the owner's accounts, and used for a paid test order (SM-2026-000115; `OWNER_ACTIONS.md` §60): this line is now an open action, not a formality.
- [ ] **Recommended: prove the reconciliation sweep's catch path once** (`OWNER_ACTIONS.md` §67, step 7), while the gateway is still in TEST mode. Deferred by the owner on 2026-11-30: until it is run, the sweep's Moyasar fetch and its confirm, flag and close paths have never run on a real attempt. Not a blocker; skipping it is an owner decision to record here.
- [ ] Payment/refund code keeps Moyasar the only provider, and every live payment action (a payment migration, a payment deploy, a key, a dashboard change, a switch, a live payment or refund) has its own explicit owner approval. *Changed 2026-11-11: this used to require a freeze exception for any payment change. The owner chose Moyasar that day (CLAUDE.md §6); the go-live steps are `OWNER_ACTIONS.md` §47.*
- [ ] Push is LIVE: any change to notification copy, targeting or dispatch behaviour is a change to real customer messaging and was explicitly approved. Marketing is **opt-IN** since the owner decision of 2026-11-18 — `DEFAULT_DEVICE_PREFS` sets `promosEnabled: false`, so granting the OS notification prompt turns on order updates only, and offers start only from the Profile toggle, which is also the opt-out (CLAUDE.md §7; superseding the 2026-08-20 opt-out decision). A build made before that change still registers with offers on. The in-app consent screen asks for orders and offers, or orders only, and only the button that names offers turns them on (2026-12-28); the one-time notice now fires only for a device whose row already has offers on. Changing that copy is a change to what the customer agreed to. The column default `push_devices.promos_enabled` stays FALSE and never decides a live device's targeting.

See `CLAUDE.md`.

## 1. Local/source validation

Run the checks relevant to the change; for a normal application release run the full set:

```bash
nvm use
npm ci
npm --prefix apps/mobile ci

npm run lint
npm test
npm --prefix apps/mobile run typecheck
npm --prefix apps/mobile run lint
npm run design-system:check
npm run build
```

CI also runs three gates that the list above does not cover, and a release prepared from this list alone can still fail them (added 2026-11-26): the browser end-to-end guest journey (`npm run test:e2e`), the Edge Function handler tests (`deno test --no-lock --node-modules-dir=none --allow-env supabase/functions/*/*_test.ts`, as in `.github/workflows/production-gates.yml`), and the documentation gate (`npm run docs:check`, which is not a required merge context, see section 2).

After mobile/native dependency or Expo config changes, also run from `apps/mobile/`:

```bash
npx expo-doctor
npx expo install --check
```

Use clean prebuild/export checks when the change touches native dependency/config compatibility.

For Edge Function changes, run the Deno typecheck used by CI. For database changes, run the SQL/migration harness against disposable local infrastructure only.

## 2. CI checks that must be understood

The repository currently defines these key check-run contexts:

- `design-system`
- `Production build (Vite + Expo web export)`
- `Edge Function typecheck (Deno)`
- `Dependency audit (high+)`
- `SQL suites gate`

`Migration chain + SQL suites` is the heavy SQL job and is path-gated; **do not use it as the always-required context.** `SQL suites gate` reports on every PR and represents the SQL decision.

Before relying on GitHub to block a bad merge, verify the current ruleset in GitHub Settings actually requires the intended contexts. Repository source cannot prove dashboard settings. See `OWNER_ACTIONS.md` §5.

**Verified live 2026-08-25.** The five contexts listed above are required by the
`Protect default branch` ruleset, which is active with no bypass actors and
applies only to the default branch. **`Documentation (generated + ownership)` is
NOT among them**, so a pull request failing `npm run docs:check` can still be
merged — treat that gate as advisory until it is added (`OWNER_ACTIONS.md` §14, evidence in §5).
The ruleset also sets `strict_required_status_checks_policy: true`, so a branch
must be up to date with the base before merging; expect a second pull request
merged straight after a first to need a branch update first.

- [ ] Every check relevant to this PR is green or deliberately not required by the documented gate logic.
- [ ] No failure is being dismissed as “probably unrelated” without evidence.
- [ ] `Production build (Vite + Expo web export)` is green for web-facing changes. Pull requests get no Vercel preview since 2026-12-27 (`DEPLOY.md` §9).
- [ ] Review conversations are resolved.

## 3. Database changes

If the release contains a migration:

- [ ] Read `docs/MIGRATIONS.md` **and** `docs/OWNER_ACTIONS.md` §12.
- [ ] Confirm the current live migration state read-only before deciding what is unapplied.
- [ ] Never infer application status from filename timestamp alone.
- [ ] Migration is forward-only and added as a new file.
- [ ] No historical migration was edited/renamed.
- [ ] SQL suite passes.
- [ ] Frontend/database rollout order is safe if clients can observe both schema versions.
- [ ] Separate explicit owner approval exists for live application.
- [ ] Apply only through the approved production migration workflow.

Never run `supabase db push` or `supabase migration repair` against production.

## 4. Edge Function changes

- [ ] Function typecheck passes.
- [ ] Authentication model (`verify_jwt`, signature/service secret, role check) still matches the caller.
- [ ] No provider/service-role secret can reach a client/log.
- [ ] Deployment is separately approved by the owner.
- [ ] Deploy only by the path the owner approves for that function. The `deploy-functions` workflow needs the repository secret `SUPABASE_ACCESS_TOKEN`, which `OWNER_ACTIONS.md` §15 records as never created, so as far as the record shows it has never deployed anything (`DEPLOY.md` §12); a deploy by hand (Supabase dashboard or CLI) must use the `verify_jwt` values in `DEPLOY.md` §12. Do not copy old direct deploy commands from historical docs. *Corrected 2026-11-26: this line used to say "the controlled deployment workflow is used".*

The seven payment functions deploy only together, and only after `20260824100000` and then `20261003120000` are applied (`DEPLOY.md` §12, `OWNER_ACTIONS.md` §47.4). The workflow takes each function's `verify_jwt` from `supabase/config.toml`; a deploy by hand must match it. *Changed 2026-11-11: this used to say the payment functions were frozen.*

## 5. Web/admin release verification

After the production deployment, verify the deployed result—not only the merge commit:

- [ ] Production deployment points at the expected commit.
- [ ] Site root loads.
- [ ] `/app` loads the Expo customer web app.
- [ ] Security headers remain present (CSP/HSTS/frame policy as defined by current config).
- [ ] Signed-in customer path uses the real Supabase-backed catalog rather than a dev/fixture path.
- [ ] Staff/admin authentication works.
- [ ] Live Orders loads without a new error.
- [ ] Operations Health shows no new release-caused failure.
- [ ] Sentry receives/associates errors with the intended environment/release when tested through the approved observability procedure.

Do not use “HTTP 200 at `/`” as proof that the deployment is current; the SPA catch-all can return 200 for invalid paths. Use the commit/deployment checks in `docs/DEPLOY.md`.

## 6. Customer order smoke test

When an end-to-end order test is approved:

- [ ] Use the approved non-payment test path unless payment testing was separately authorized.
- [ ] Order-type gate behaves correctly.
- [ ] Correct branch/catalog context is used.
- [ ] Cart/modifier validation is correct.
- [ ] Order reaches the expected admin/POS lifecycle.
- [ ] Customer-visible order reference is safe/external (`#…` where applicable), not an internal SMA row identifier.
- [ ] No unexpected stranded/confirmation-required state is introduced.

Payment/refund behaviour is not part of ordinary smoke testing. A live online payment or refund is its own owner approval; the planned one is `OWNER_ACTIONS.md` §47.18. *Changed 2026-11-11: this used to cite the payment freeze.*

## 7. Native preview / Build 5 gate

Before native store submission, a real device must exercise the native bundle.

- [ ] Owner explicitly approved starting the EAS build.
- [ ] EAS build uses the intended profile/environment.
- [ ] **iOS, since the 2026-12-21 account move:** the four App Store Connect
      repository secrets (`ASC_API_KEY_P8`, `ASC_KEY_ID`, `ASC_ISSUER_ID`,
      `APPLE_TEAM_ID`) name the NEW team, and `eas.json` `ascAppId` is
      `6836319823`. With the key present, `eas-build.yml` lets EAS create or
      repair the iOS certificate and profile (`APP_STORE_SUBMISSION.md` §0).
- [ ] **For a production build, the EAS preflight passed.** Since 2026-11-12 the
      `eas-build.yml` preflight asks the EAS `production` environment, by name
      only, whether it holds `SENTRY_AUTH_TOKEN` (`eas env:list production
      --format short`, project and account scope), because that is what the
      cloud build reads. It used to test a GitHub secret of the same name, which
      the build never reads. A pass proves the variable exists, not that the
      token is valid: the source-map item below still decides.
- [ ] Build installs on a physical device.
- [ ] Cold launch succeeds.
- [ ] WhatsApp/Supabase login succeeds.
- [ ] Arabic/English + RTL works.
- [ ] System/Light/Dark appearance works without unreadable frozen-light colors.
- [ ] Pickup/Delivery gate works.
- [ ] Menu, product, cart and checkout screens render correctly.
- [ ] Map/location and saved-address flows work.
- [ ] **Permissions arrive in context, on a fresh install.** After sign-in there is no OS location prompt and no OS notification prompt on their own. Choose an order type; back on Home, the notification consent screen asks **What should we notify you about?** **My orders only** brings up the OS prompt, and Profile › Notifications then shows **Order updates on and Offers & promotions OFF**; on another fresh install **My orders and offers** leaves both on. Turning offers on there sticks across a sign-out and sign-in. **Not now** brings up nothing. Location is asked on the pickup tab and at "Use my location", and nowhere else.
- [ ] **Android 12 or older** (an emulator is enough), fresh install: **no OS prompt** is raised — there is none on that version — and instead of the consent screen the app asks once **Would you like our offers?** Answer **No, thanks**: it does not come back on the next launch. An upgrade from 1.0 with notifications on asks the same once. Profile › Notifications shows order updates on and offers **off**. (Since offers became opt-in on 2026-11-18 the notice fires only for a row that already has offers on; to see it, switch offers on, sign out, and sign in on the same device with a second account that has never seen the text and already holds an offers-on row — or skip it, it is unchanged code.) **Then place an order and confirm a status notification is actually displayed.** `push-dispatch` sends on channel `default`, and Android shows nothing for a channel that does not exist; the channel is created at launch, not behind Allow, precisely because this version never shows the consent prompt.
- [ ] Orders/history/receipt/profile/delete-account screens work.
- [ ] **The update message** (since 2026-12-28): `version` in `apps/mobile/app.json` was raised for this build, and the Profile footer shows it. After EACH store shows the release, raise that platform's number in `public/app-version.json` and merge it, never before; an older install then offers **Update**, which opens the right store page, and **Later**, which is quiet for a day.
- [ ] **Back never shows a screen twice** — added 2026-11-11. Choose an order type, change it once, then press Back on Home: Android leaves the app rather than showing Home again. Sign in from the Orders tab: you land on Orders, and Back does not show the tabs a second time. Place an order and leave the receipt with **Back to menu**: Back from Home does not show an empty cart. Each of these used to stack another copy of the tabs, and on a phone each copy ran the consent flow too, so check that the consent screen appears **once**.
- [ ] No native dependency/framework launch crash occurs.
- [ ] Sentry/native source-map path is verified for production builds.

PR #200 completed source retention; this physical-device validation remains a separate gate.

### Saved card checkout, one per account — added 2026-12-03 (audit item 4, `OWNER_ACTIONS.md` §72)

The first two need online payment switched on in live mode, so they belong to
the same small live payment as the section below; the third does not.

- [ ] **Shared phone.** Account A starts a card payment, leaves the payment page
      without paying, and signs out. Account B signs in on the same phone and
      places a cash order: it goes through, with no "Try again" loop and no
      payment page for A's checkout. A signs back in and opens checkout: A's
      checkout is still found (resumed, or its receipt if it was paid).
- [ ] **Screen-entry resume compares the total.** Start a pickup card payment,
      leave the page without paying, switch the order to delivery, open checkout
      again: no payment page opens by itself. Place Order shows a message rather
      than the pickup total.
- [ ] **Resend refused once the branch has started.** On an order the POS did
      not receive, have the branch move it to preparing, then press Resend on a
      receipt loaded before that: it says the branch is already preparing the
      order, in both languages.

### Online payment (Moyasar) — added 2026-11-12

Run these on the first build that carries the Moyasar-only app half, and again
on any build that changes checkout, the payment screen or `react-native-webview`.
**They need online payment switched on and Moyasar in live mode**, because
customer checkout is refused in TEST mode. So they are part of the small live
payment in `OWNER_ACTIONS.md` §47.18, which is its own owner approval. Real
devices only; the console's sandbox test does not open the app.

- [ ] **Apple Pay sheet, iPhone with a card in Wallet.** Choose online payment,
      reach Moyasar's page inside the app, and pick Apple Pay. The Apple Pay sheet
      must open inside the payment screen. Moyasar does not document Apple Pay on
      its hosted page inside an app's WebView, so this is the only proof.
- [ ] **3-D Secure challenge, on iOS and on Android.** Pay with a card that asks
      for a bank challenge. The bank's page opens inside the payment screen, the
      challenge completes, and the app continues. The payment screen allows any
      `https` page and blocks every other scheme.
- [ ] **Return to the app.** After paying, the payment screen closes by itself and
      the app shows the order. It closes on our own return address only.
- [ ] **Close and come back.** Close the payment screen before paying, then return
      to checkout. The app asks the server about the saved session instead of
      starting a second payment. Pressing Place order does nothing while a
      payment run is in flight.
- [ ] **Expired and refunded outcomes.** An abandoned payment that expires shows
      the expired message, and a payment refunded before the order was confirmed
      shows the failed state with "We could not confirm the payment. Please contact
      support if an amount was deducted." In both cases
      the app lets the customer start again, cash included. Neither must leave the
      app refusing every order.
- [ ] **A total under 1.00 SAR.** Points are all or nothing, so choose a pickup
      order worth a little more than your points: with 150 points (worth
      15.00), an order of 15.50 leaves 0.50 to pay, and the summary shows 0.50.
      Choose online payment. The app shows "Online payment needs a total of at
      least 1.00 SAR. Turn off points for this order, or pay in cash." and opens
      no payment page. Check the Arabic too: «أوقف استبدال النقاط في هذا الطلب،
      أو ادفع نقداً». Released builds show "Online payment is unavailable
      right now." here instead (`PAYMENTS.md` §4). The message was written on
      2026-11-12 for the §47.17 build and said "Use fewer points", which the
      app cannot do, until 2026-11-14 (gap PG-05).
- [ ] **Points on an order under SAR 10.00 (gap PG-31).** With a balance of 100
      points or more, switch points on for a pickup order under SAR 10.00. The
      summary shows the full amount and no points line, and the line under the
      switch adds "Points can be used when the total before points is 10.00
      SAR or more." With VoiceOver or TalkBack on, the switch reads that note
      too. Choose
      online payment: Moyasar's page asks for the same full amount. Close it
      without paying; until PG-04 is fixed, that phone then cannot place
      another order until the invoice expires (the live setting was 30 minutes
      on 2026-11-13). Builds before
      2026-11-14 showed 0.00 in the summary here, while the server used no
      points and charged the full amount.
- [ ] **A failed settings read does not stop checkout (added 2026-11-17).**
      Turn the network off, open checkout and switch points on: the summary
      still shows the points discount it showed before. Turn the network back
      on and place a cash pickup order: it goes through with the points the
      summary showed. Checkout re-reads the points settings when it opens, when
      the switch is turned on and at Place order; a read that fails must keep
      the values already on screen and must not block. The other half, an
      administrator changing `min_points_to_redeem` or `discount_per_point`
      while checkout is open, shows "The points rules changed while you were
      checking out…" and places nothing. Checking it on a device means changing
      a live setting every customer uses, which is a §5 owner action; it is
      covered by `loyaltySettingsReread.test.ts` instead.
- [ ] **Arabic.** The payment screen footer and Moyasar's own page read in Arabic
      when the app is in Arabic.
- [ ] **The web build offers no online option.** Open `/app` in a browser with
      online payment on. Checkout offers cash only.
- [ ] **A cancelled order shows Cancelled and no Resend** (gap PG-03, added
      2026-11-14). No live order is needed: in a development build open
      `/dev-fixture?fixture=receipt-cancelled` and `?fixture=orders`, in English
      and in Arabic. The receipt shows **Order cancelled** / «تم إلغاء الطلب»
      with no Resend button and no branch number; the cancelled card in the list
      shows the Cancelled pill only. The three refund scenes
      (`receipt-refund-pending`, `receipt-refunded`, `receipt-refund-failed`) are
      cancelled orders too, and still show their refund status. On a real
      device after `20261012120000` is applied, an order that an administrator
      cancels shows the same.

### Screen readers — added 2026-11-12

The accessibility pass (R07) was measured on the web export, where axe and the
browser's accessibility tree can see it. VoiceOver and TalkBack can only be
checked on a device. Run once per platform, with the screen reader on, in English
and then Arabic.

- [ ] **Sign-in errors are spoken.** Enter a code that is wrong, wait for the
      message, and listen. TalkBack reads it through its live region. VoiceOver is
      told directly (`AccessibilityInfo.announceForAccessibility`), because iOS
      honours neither the alert role nor a live region. Do NOT send a code to a
      real customer's number for this; use the owner's own test number.
- [ ] **The two policy links are links.** Swipe to Terms & Conditions and to the
      Privacy Policy: each is announced as a link, and a double-tap opens it.
- [ ] **A menu card that opens options says its price.** Swipe to such a card: one
      element, read as the name and then the price ("from …" when the sizes
      differ), with the "opens item options" hint. "Choose" is no longer a
      separate stop. Tapping the visible Choose button still opens the item.
- [ ] **Chosen options are announced as chosen.** On a product with sizes and
      options, the selected size is "selected" or "checked" and the others are
      not, and the state follows a tap. Same for the Pickup and Delivery tabs, the
      chosen pickup branch, the loyalty switch, the delete-account checkbox and a
      saved address. These now use `aria-*` props instead of
      `accessibilityState`; the announcement should be unchanged from before.
- [ ] **Screens have headings.** With the heading rotor (VoiceOver) or heading
      navigation (TalkBack), move by heading on Profile, the cart, checkout, a
      receipt and the delete-account screen: the screen title, then each section
      title, is reached; no row, button or chevron is. On the web export the
      screen title is the page's `h1` and section titles are `h2` (audit
      F-X14-003, 2026-12-15).
- [ ] **Row chevrons are silent and point the right way.** In Arabic, Account &
      privacy's two rows show `‹`, like every other row; with the screen reader
      on, no row's name ends with a chevron's character name (F-X14-009).
- [ ] **Status pills and red text are readable** in light and dark appearance:
      Open/Closed, Pickup, order statuses, Required, the cart's Remove. The inks
      changed colour (`mintInk`, `skyInk`, `dangerInk`, `emberText`); the
      contrast is pinned by the two contrast contracts, so this is a look, not a
      measurement.

### First build on Expo SDK 58 — added 2026-11-10

The upgrade changes the native toolchain and turns on R8 for Android release
builds. Before that build reaches testers, also check:

- [ ] The EAS log's environment step names the SDK 58 image: Xcode 27.1 on iOS,
      which is also what Apple requires for uploads from April 2027.
- [ ] **Android, release build:** it launches, and sign-in, the menu, the delivery
      map, checkout and a notification tap all work. R8 removes code reached only
      by reflection, and that fails only at runtime.
- [ ] A notification tap that cold-starts the app opens the right screen, on both
      platforms. Expo Router 58 throws if the imperative router is used before its
      first render. The bridge cannot reach that point by its timing, but this is
      where it would show.
- [ ] iOS sign-out returns to the sign-in screen, and a relaunch stays signed out.
      `expo-secure-store` 58 now rejects a delete the keychain refuses.
- [ ] The delivery map loads in its WebView (react-native-webview 14) and the pin
      moves.
- [ ] **Android phone with its system language set to Arabic**, in BOTH in-app
      languages: every screen must look exactly as it does on an English-language
      phone. React Native 0.88 mirrors natively from the system language, and the
      app mirrors itself, so a missing lock flips everything twice.
      `plugins/withAndroidRtlLock.js` pins native layout left-to-right. Check the
      phone field and OTP boxes (digit 1 on the left), the order-type modal, menu
      chips, the banner carousel, the cart's suggestion rail, the tab bar, the
      loyalty toggle and the address screens. Look at checkout and the payment
      screens too, without paying. Nothing here can be caught off a device.
- [ ] **iOS, the same check, as a question rather than a regression.** Every iOS
      build, SDK 57 included, ships an Arabic localisation (`ar.lproj`), and on an
      iPhone set to Arabic React Native's iOS check likely reports right-to-left,
      so iOS may ALREADY be mirrored twice there. This build does not change it.
      Compare an Arabic-language iPhone with an English one on the current
      TestFlight build. If they differ, the fix is the iOS counterpart of the
      Android lock, as its own change, because it changes shipped behaviour.
- [ ] **`/app` across a deploy:** keep it open in a phone browser while a
      production deploy lands, then open a screen not visited yet. It must open.
      Routes ship as one bundle (`asyncRoutes: false` in `app.json`), because
      Expo Router 58's lazy route chunks cannot be fetched by a tab opened before
      the deploy.
- [ ] **Sentry and R8 (decided 2026-11-18: mapping upload on):** on the first
      Android production build after that date, the build log shows
      `uploadSentryProguardMappingsRelease` running and the mapping uploaded,
      Sentry's `react-native` project lists the ProGuard mapping under Debug
      Files, and an approved native test event shows real class names
      (`SENTRY_OBSERVABILITY.md`, "Verify it on the first Android production
      build"). A `sentry-android … was resolved` version warning in the log is a
      failure. Builds shipped before it stay obfuscated.

### Customer-app resilience — added 2026-11-12

Four fixes that only a device, or the web build, can show working:

- [ ] **A stalled read ends in Retry.** With the network throttled to nothing
      (or `/rest/v1/products` held open), the order-type screen and the menu
      show their error and a **Retry** button within about 20 seconds, instead
      of a spinner for ever. Retry with the network back loads the menu. Order
      placement and payment calls are not timed.
- [ ] **Prices follow the menu.** Put an item in the cart, change its price in
      the console, then background and foreground the app (or go back to the
      menu): the cart line and subtotal show the new price. Relaunching with a
      saved cart does the same. Deactivate the item instead and the cart line
      says it is no longer on the menu; checkout refuses it by name. **Checkout
      itself does not re-quote** a price that changes while it is open; that is
      an open owner decision.
- [ ] **A double press navigates once.** Double-tap (on the web build,
      double-click) Sign in, then "Not now", the branch "Change" row, a
      product's "Choose" and the cart bar. Each opens one screen, and one Back
      returns to where it started. A one-tap "Add" still adds on every tap.
- [ ] **The back chevron works on a direct load.** Open `/app/cart` (or a
      product or legal page) directly in a browser, or refresh it, and press the
      header's back chevron: it goes to the menu.

## 8. App Store and Play submission

**Store *policy* readiness is a separate, one-time gate:
[`GO_LIVE_READINESS.md`](GO_LIVE_READINESS.md)** covers Apple's guidelines, Google
Play's requirements and Saudi PDPL, with each item traced to its source standard.
Work that gate before the first submission; the list below is the per-release
re-check.

Re-check these live immediately before submission; do not copy old audit status forward:

- [ ] Public Privacy Policy URL works without login.
- [ ] Terms/refund/delete-account/support pages reflect shipped product behavior.
- [ ] In-app account deletion and public policy are consistent.
- [ ] Reviewer login/test instructions work and do not expose production secrets.
- [ ] **Both stores' reviewer instructions say what to order:** one pickup order,
      cash, and only a drink, a cookie, ketchup or garlic sauce, because the order
      reaches a branch and is prepared (owner rule 2026-12-29; text in
      `APP_STORE_SUBMISSION.md` §11).
- [ ] **Create the App Review test-phone entry.** First verify the number is UNUSED — `select count(*) from auth.users where regexp_replace(coalesce(phone, ''), '\D', '', 'g') = '9665XXXXXXXX';` (digits only, no plus; GoTrue stores the number without one, so the old plus-prefixed form could not match an enrolled number) must return **0**; any non-zero result means the number is already a customer's, so pick another. Run it once for a number you know is enrolled and confirm it returns 1. Whether hosted Auth stores the number without a plus was not run live; confirm with a read-only query on the owner's approval. A number already enrolled signs the reviewer into that person's existing account (orders, saved addresses), because the profile trigger only fires for new users. Then map the fixed code and confirm it signs in. It is a permanent reusable login until removed, so §11 removes it — do not skip that. Detail: `OWNER_ACTIONS.md` §27.
- [ ] Store metadata, screenshots, support contact and category information are current.
- [ ] iOS bundle identifier / Android package match production config.
- [ ] Version/build numbers and signing credentials are correct.
- [ ] Encryption/privacy declarations match the actual app.
- [ ] Required native device validation is complete.

**Each store holds its own copy of the reviewer credentials**, so §11's removal step
has to update both, not just App Store Connect. Play in particular keeps them on the
app record and reuses them for every future review.

### App Store / TestFlight only

This section had no iOS-specific item either — the bundle identifier was the only
Apple line on the page — until 2026-09-16, when App Store Connect **refused the
upload** of a build that had passed every gate above. The answers behind these
boxes are in [`APP_STORE_SUBMISSION.md`](APP_STORE_SUBMISSION.md).

- [ ] **Purpose strings survive the resolved config AND the binary.**
      `apps/mobile/src/components/iosPurposeStrings.test.ts` guards the config
      side. The binary side only proves itself at upload: error **90683**
      (`EAS_UPLOAD_TO_ASC_MISSING_PURPOSE_STRING`) means a **linked** framework
      references a protected API and Apple wants the string whether the app calls
      it or not. **Adding an Expo module can introduce this without any code
      change of yours.**
- [ ] **`npx expo install --check`** immediately before the build. The SDK patch
      drift has recurred twice, most recently four days after being recorded
      closed.
- [ ] **Internal or external?** Internal (≤100 App Store Connect users) needs
      **no Beta App Review**. External (≤10,000) needs review on the group's
      first build, which pulls in the reviewer sign-in below.
- [ ] **Test information** — beta app description, what to test, feedback email.
      Required for both tiers. **Do not put a personal address in the feedback
      field**; every tester sees it.
- [ ] **App Privacy answers** still match what the app collects. Re-check after
      any change to analytics, location, push targeting or a third-party SDK,
      and keep them consistent with Play's Data Safety form — the two are the
      same facts and both stores cross-check them against the privacy policy.
- [ ] **Export compliance** — `ios.config.usesNonExemptEncryption` still matches
      reality. It is `false` today; adding cryptography changes the answer.
- [ ] **Reviewer credentials on the App Store Connect record**, and remember §11
      removes the Auth test-phone entry afterwards — **each store keeps its own
      copy**, so removal has to update both.
- [ ] **If an EAS submission reports failure, do not retry before reading the
      log.** `ERRORED` does not mean the upload failed — on 2026-09-16 Apple
      returned a 500 on the *status poll* after the binary had already been
      delivered, and the resubmit was refused with "build number has already been
      used". If the log contains `File upload ... completed!`, go and look at App
      Store Connect instead.
- [ ] **Finding the log at all**: the CLI prints only "Something went wrong",
      `submission.error` is often null and `submission.logFiles` often empty. The
      URL lives at `submissions.byId(…) { jobRun { logFileUrls } }` and the
      structured error at `jobRun { errors { … } }` — check both, because a given
      failure may produce one without the other. **The log is Brotli-compressed
      with nothing declaring it**; decompress with
      `zlib.brotliDecompressSync`, then filter the JSON lines on `level >= 40`.

### Google Play only

This section was titled "App Store / Play submission" and contained **no Play-specific
item at all** until 2026-09-16 — the Android package identifier was the only Android
line on the page. The answers behind these boxes are in
[`PLAY_STORE_SUBMISSION.md`](PLAY_STORE_SUBMISSION.md).

- [ ] **Closed-testing gate** (does not apply today: read 2026-12-21, the Play
      account is an Organisation account), if the developer account is personal and was created on
      or after 13 November 2023: **12 testers opted in, day N of 14**, and production
      access applied for. **Internal testing does not count.** This is calendar time, so
      check it before planning a date, not after (`GO_LIVE_READINESS.md` C8).
- [ ] **Track and release status** in `apps/mobile/eas.json` match the track you
      actually intend. `internal` does not advance the closed-testing clock, and a
      `draft` release is not distributed to testers at all. Since 2026-12-21 it is
      `production` / `draft`: the upload creates a draft production release and
      the owner sends it for review in Play Console.
- [ ] **Upload with the `EAS Submit (Android to Google Play)` workflow**, giving it
      the finished EAS build's ID. It uses the Google service account key stored on
      expo.dev and never builds.
- [ ] **Release notes in both languages**, ≤500 characters each, from
      [`store/LISTING_COPY.md`](store/LISTING_COPY.md).
- [ ] **Data Safety form** still matches what the app collects — re-check after any
      change to analytics, location, push targeting or a third-party SDK.
- [ ] **Content rating questionnaire** still describes the app. Adding user-to-user
      content, or anything age-restricted to the menu, changes the answers.
- [ ] **App content → App access** still carries working reviewer credentials.
- [ ] **The listing copy's claims table** re-read against live settings — points are
      still pickup-only, payment is still cash (claim C-CASH becomes false the day
      online payment is switched on), prices still include VAT. A claim that
      was true when drafted is the failure mode that table exists to prevent.
- [ ] **Screenshots still show the shipped build.** They are one build behind as of
      2026-09-16, and they can be replaced without a new release.
- [ ] **Staged rollout percentage** chosen deliberately.

If legal wording is incomplete, do not invent it in an engineering release. Separate factual product corrections from counsel-required language.

## 9. Production settings that source cannot prove

Before a major release, re-verify as appropriate:

- [ ] Vercel production branch/deploy behavior.
- [ ] Whether Vercel auto-deploy or the gated deploy path is actually active.
- [ ] GitHub required status checks/ruleset.
- [ ] Supabase backup/PITR status.
- [ ] `payment-refund-worker` is in its expected state: inactive until `OWNER_ACTIONS.md` §47.16, active after it.
- [ ] External monitoring/incident contacts are operational if the release depends on them.

Record changed dashboard facts in the owning doc; do not leave them as chat-only knowledge.

## 10. Go / no-go

Do not release when:

- a required gate is red/unexplained;
- database/client rollout order is unsafe;
- a native dependency change has not been proven on a device;
- payment/refund code describes or calls a provider other than Moyasar, or a live payment action happened without its own approval;
- production deployment cannot be tied to the intended commit;
- no one is available to observe/mitigate the release.

**Owner/sign-off:** ☐ approved / ☐ no-go

## 11. After release

- [ ] Verify the deployed commit/build one more time.
- [ ] Watch Sentry and Operations Health for the agreed observation period.
- [ ] Confirm expected order/operational signals continue.
- [ ] Record any release-specific manual configuration change.
- [ ] **Do not remove the review number after a release** (owner decision 2026-12-29: it stays for later updates, `OWNER_ACTIONS.md` §27). The next item applies only if the owner decides to retire it.
- [ ] **Remove the App Review test-phone entry** (Authentication → Phone provider), then **verify** it by attempting a sign-in with the same number and code and confirming it is refused. While it exists it is a permanent reusable login to that account, and the pair is printed in the App Store Connect review notes. **Update BOTH stores' copies at the same time** — Play keeps the credentials on the app record and reuses them for every future review, so removing the Auth entry without updating Play means the *next* Play update is reviewed against a login that no longer works. Detail: `OWNER_ACTIONS.md` §27 and `PLAY_STORE_SUBMISSION.md` §4.
- [ ] If mitigation is required, use `docs/ROLLBACK.md` / `docs/INCIDENT_RESPONSE.md` and prioritize safety over diagnosis.