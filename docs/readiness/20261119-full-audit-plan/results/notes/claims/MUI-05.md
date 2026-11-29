# MUI-05 claims checked

| Where | Claim | Result |
| --- | --- | --- |
| `darkContrastContract.test.ts:13-15` | `ember` as text measures 4.08 worst light, 3.15 worst dark | True: recomputed 4.08 and 3.15 |
| `darkContrastContract.test.ts:24-26` | dark `disabledFg` measures 4.44 | True: 4.44 on `disabledBg` |
| `darkContrastContract.test.ts:30-32`, `:101-102` | Only large-size `ember` text sites survive (three) | False: five sites, one at 11.5px (F-MUI-05-001) |
| `darkContrastContract.test.ts:38` | Same maths as the light contract | True: identical `luminance` body |
| `palette.ts:236-238` | dark `emberText` 5.31 worst; pinned by `contrastContract.test.ts` | Ratio true; pinning file wrong (F-MUI-05-004) |
| `palette.ts:268-269` | dark hues on tints 7.32 / 6.36 / 5.39 | True |
| `paletteBinding.test.ts:4-8` | Guard catches direct light-palette reads in components and module-scope sheets | Partly: misses `.ts`, module-scope maps, aliases (F-MUI-05-002) |
| `react-native-webview.d.ts:10-13` | 14.0.x declares `P = undefined` | True: published 14.0.1 `index.d.ts:8` |
| `react-native-webview.d.ts:21-26` | Expo resolver skips a `.d.ts` alias, bundle uses the real package | Unknown: `@expo/cli` not installed here |
| `makeStyles.ts:8-11` | RN 0.88 types dropped `StyleSheet.NamedStyles` | Unknown: mobile dependencies not installed |
| `db.ts:1-5` | Row shapes match the migrations | True for every column (207 references); unions lag (F-MUI-05-003) |
| `db.ts:232-234` | Fallback projection is the same 24 scalar columns | Count true (24); not the same set as the 27-column type (F-MUI-05-004) |
| `models.ts:100-102` | With variants, `price` is the cheapest tier | True by importer convention (`…_import_lazywait_addon_groups.sql:509`); no trigger enforces it |
| `models.ts:218`, `db.ts:172` | refund_state values | True: matches `orders_refund_state_check` |
| `format.ts:3-4`, `:46-47`, `:124` | Display only; server recomputes | True: body carries no price |
| `format.ts:58-62` | Identity = product id + sorted modifier ids | Incomplete: variant and note too (F-MUI-05-004) |
| `uuid.ts:3-5` | Used only for the place_order key | False: also `begin_checkout_session` (F-MUI-05-004) |
| `orderLineLabel.test.ts:225-227` | Grant in the product-variants migration covers variant names | Not re-measured as `authenticated`; columns exist |
