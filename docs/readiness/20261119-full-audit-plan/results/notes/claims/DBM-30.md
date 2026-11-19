# Claims checked: DBM-30

All executed on a clone of `sma_chain_template` inside rolled-back
transactions.

| Claim | Where | Result |
| --- | --- | --- |
| A trigger function's EXECUTE is checked at CREATE TRIGGER, never when it fires | `20260929_120000:28-36` | true: a role with INSERT on both audit tables and no EXECUTE on either function fired both triggers and three rows were queued |
| `revoke ... from public` does not remove anon's direct grant | `20260927_120000:219-233` | consistent: clone `pg_default_acl` for functions is `{anon=X,authenticated=X,service_role=X}` |
| Anon could not read `product_variants` before, can read active tiers now | `20260930_120000:3-35` | after: true (anon sees 1 active, 0 inactive of the probe tiers); before: not re-run here, the paired suite's CASE 1 documents it |
| Of the SELECT policies admitting anon, only this one called a function anon cannot execute | `20260930_120000:25-27` | at chain end, paired suite CASE 5 passes (every anon-admitted table reads without error) |
| Applying sends nothing; the driver no-ops on an empty queue | `20260928_120000:51-57` | true on the clone: driver returned NULL with no pending rows |
| Incomplete Vault is recorded, not raised | `20260928_120000:671-693` | true; the catalog comment at `:717-718` says the opposite (F-DBM-30-004) |
| A malformed timestamp is a denial, not an exception | `20260928_120000:578-579` | false for `infinity` (F-DBM-30-003); true for `garbage` |
| Verifier accepts a correct signature and rejects empty input | `20260928_120000:551-604` | true: good signature `t`, empty nonce `f` (no committed test does this; F-DBM-30-002) |
| Three attempts then terminal `failed` | `20260928_120000:501-516` | true |
| File sha256 values in `docs/MIGRATIONS.md` rows 101, 102, 103, 109 | `docs/MIGRATIONS.md:1757-1765` | all four recompute (`26046da81644`, `e3e265e484fd`, `24ed77fdce59`, `fbd5d5bfdfa6`) |
| Thirteen body md5s and lengths in rows 101-102 | same | all thirteen recompute on the md5(prosrc) basis |
