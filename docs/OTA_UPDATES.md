# App updates without a store build

How a fix reaches the installed iPhone and Android apps in minutes, without a
store review. Added 2026-12-29 on the owner's request.

**State:** in the source only. It works on phones from the first store build made
after this change. Versions 1.0 and 1.1.0 can never receive an update.

## How it behaves

- The service is Expo Update, through the `expo-updates` library.
- The app checks when it opens, downloads in the background, and uses the update
  **the next time it is opened from closed**. Launch never waits
  (`fallbackToCacheTimeout: 0`), so nothing changes under a customer mid-order.
- An update goes only to installs of the same app version (`runtimeVersion` policy
  `appVersion`). A phone on an older version keeps what it has.
- If an update crashes at launch, the library goes back to the last version that
  worked. That covers a crash at launch only, not a wrong price or a broken button.

| Can be fixed by an update | Needs a store build |
| --- | --- |
| Text, translations, layout, colours, images shown inside the app | Any library added or upgraded |
| Logic errors in the app's own code | Permissions, app icon, launch image, app name |
| | Anything in `app.json`, a new Expo version, a new version number |

Use it for fixes. Apple (guideline 2.5.2) and Google allow this for fixes; a new
feature that changes what the app does goes through the store.

## Approval

**Every publish and every roll-back is the owner's decision, each time**
(`CLAUDE.md` §5). A merge publishes nothing. Merging a fix is not approval to
publish it.

## Publish a fix

1. Merge the fix. Check that everything it needs on the server is already live
   (migrations applied, functions deployed).
2. Read what goes out. **An update carries every app change merged since the store
   build, not only the fix.** `git log --oneline <store commit>..HEAD -- apps/mobile`
   lists it; the run prints the same list.
3. Run **EAS Update** from the Actions tab on the default branch:
   - `store_commit`: the full commit both store builds were made from
     (`OWNER_ACTIONS.md` records it for each release);
   - `channel`: `preview` first. Only a test build made with the `preview` profile
     from that same version receives it.
4. Try it on the test build: open, close, open again. Then get the owner's word and
   run again with `production`.
5. Note the **update group ID** in the run's log. A roll-back needs it.

The run refuses to publish when:

- a native input changed since the store build. This includes any change to
  `package.json`, the lockfile or `app.json`, so after one lands on the default
  branch the next fix needs a store build;
- the store build was made before updates existed;
- a public setting (Supabase, Sentry, maps) is missing, has `secret` visibility, or
  is absent from the exported bundle;
- `production` is chosen from any branch but the default one.

## Roll back

Rolling back past the 2027-01-01 sign-in storage change signs customers out once
(`SECURITY_REVIEW.md` S-1, *Amended 2027-01-01*). Say so when asking for the approval.

Run **EAS Update** with `roll-back` and the group ID. Phones return to the update
before it, or to the store build when there is none. They get it the same way: on
the next check, then the next cold open.

## Cost

Free up to 1,000 people a month who download at least one update. The $19 plan
covers 3,000, then $0.005 each ([pricing](https://expo.dev/pricing), read
2026-12-29). A month without an update counts nobody. Past 1,000 on the free plan
the published limit is a stop, not a charge: expect the rest to stay on the
version they have.

## Known limits

- **Crash reports.** An update has its own code, so Sentry needs its source maps.
  The run uploads them when the repository secret `SENTRY_AUTH_TOKEN` exists;
  whether it does is not readable from the repository. Without it the update still
  works and the run prints a warning.
- **Updates are not signed with our own key.** Expo offers that on its $199 plan.
  Whoever holds `EXPO_TOKEN` or the Expo account can publish to customers, so the
  account needs two-step sign-in.
- **Not proven yet.** The configuration was checked in a generated iOS and Android
  project and in exported bundles. No build has been made with it and no update has
  been published.

## Privacy

The library sends Expo a random installation ID with each check, and the error text
when an update fails to launch. Expo's
[declaration guide](https://docs.expo.dev/eas-update/store-privacy-declarations)
asks for Device ID and Crash Data. Both are already declared; the purpose
**Analytics** must be added to Device ID on both stores with the first build that
holds this (`APP_STORE_SUBMISSION.md` §4, `PLAY_STORE_SUBMISSION.md` §6).
