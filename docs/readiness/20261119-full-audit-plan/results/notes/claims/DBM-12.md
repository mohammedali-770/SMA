# Claims checked: DBM-12

| Claim | Where | Verdict |
| --- | --- | --- |
| "when history says the hour is normally quiet anyway, the card reports `idle`" | 20260807150000:39-41, :776-777 | false: the arm is unreachable (F-DBM-12-001) |
| "a warming-up baseline cannot flip the platform red" | 20260807150000:41-42 | true for fewer than 3 samples; false once 3 sparse samples exist |
| snapshot body is the 20260723140000 body plus insertions | 20260807150000:56-61 | not re-diffed in this package (that body belongs to an earlier package); the inserted order-flow block, the trailing comma and `critical_systems` gaining `order_flow` were read |
| "The four-argument overload … is retained unchanged for existing callers" | 20260807150000:16-19, :114-115 | stale: no effective caller remains (F-DBM-12-006) |
| derive and render diffs were pure insertions, "no other subsystem's conditions … change" | 20260807170000:18-27, :55-57 | true line by line; in effect platform:health was duplicated (F-DBM-12-005) |
| "Labels match `src/components/admin/view/alerts/alertsView.ts` exactly" | 20260807170000:404-406 | not checked here (console package) |
| cancellation is row-lock idempotent | 20260810100000:11-14, :38-44 | true: the repeated call in worked cancellation 3 had no effect |
| "Mirror src/context/AppContext.tsx ORDER_STATUS_TRANSITIONS" | 20260810100000:56 | true; the two are identical |
| used coupons can be deactivated but not renamed or deleted | 20260810100500:10-13 | true (executed) |
| "Returns aggregate stranded counts/oldest timestamp only; no customer PII" | 20260810113000:159-160, :172 | true for the stranded fields; `latest_incident` carries `order_id` and `branch_id` (UUIDs, service_role only) |
