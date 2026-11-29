# DRF-05 cross-references

- Regeneration at pinned fe53628 (git archive into scratch, `node scripts/docs-generate.mjs`): all four files byte-identical to the tree; `--check` prints "Generated documentation is up to date." At the current tip 50a2241 `--check` also passes; the files differ from the pinned ones only by ordinary drift (169 migrations, 323 TS test files, 106 SQL suites).
- Generator source is `scripts/docs-generate.mjs` (audited in its own package). Defects F-DRF-05-001..004 and 006/007 are generator-pattern defects: lines 567 (env), 358-372 (database), 300-306 (privilege).
- The local `sma_chain_template` was built from the CURRENT tip chain (it holds 2 tables and 9 functions the pinned doc cannot know). Comparisons against it are valid only where noted; policy and trigger facts for push_devices, lazywait_catalog_* and validate_new_order_item_modifiers_* were re-confirmed in pinned migration text.
- Needed by later packages: `PAYMENT_ALLOW_TEST_CHECKOUT` and `MOYASAR_PROXY_URL` are Edge Function secrets absent from environment.md; the secrets audit (X07) should list them from code, not from this reference.
- `lazywait_mapping_test.sql` and `lazywait_sync_scheduler_test.sql` are quarantined in `.github/sql-ci/known-failing.txt` yet listed as suites in testing.md.
