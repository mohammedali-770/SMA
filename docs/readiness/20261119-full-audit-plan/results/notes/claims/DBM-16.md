# Claims: DBM-16

| Claim | Where | Verdict | Evidence |
| --- | --- | --- | --- |
| All three diffs are a pure insertion; no pre-existing line changed | 20260820160000:23-27 | true for logic; the derive signature line changed with the rename | diffs against 20260820150000 and 20260807170000 |
| Snapshot: 123 lines added | 20260820160000:29-30 | false, 135 | diff hunks 102a103,122 / 679a700,785 / 802a909,930 / 892a1021,1027 (F-DBM-16-001) |
| Derive: 39 lines added, zero removed | 20260820160000:31-32 | false, 40 added plus signature | diff 1c1,4 and 191a195,234 (F-DBM-16-001) |
| Render: 2 lines added | 20260820160000:44-46 | true | diff 25a26, 53a55 |
| The sweeper returns normally on failure (20260820140000:363-370) | 20260820160000:8-10 | true | 20260820140000:364-370 is the exception handler that writes `failed` and falls through to `return` |
| Grants are byte-identical to 20260810113500:39-42 | 20260820160000:1196-1198 | true | 20260810113500:39-42 revoke from public, anon, authenticated, grant to service_role |
| Untimed closures are reported but never drive state | 20260820160000:102-103 | partly false | an untimed delivery pause moves the card from idle to healthy and is not reported as untimed (F-DBM-16-003) |
| Failing means more than 30 minutes overdue | 20260820160000:51,70 | approximately; fires at 31 whole minutes | probe P3/P4 (F-DBM-16-005) |
| Mute works for free through the generic per-card guard | 20260820160000:80-81 | true | guard at :1257; settings RPC accepts any object key; paired suite case MUTE passes |
| No table, column, constraint, policy, grant or cron job is altered | 20260820160000:89-90 | true | the only grants are re-issued identical function grants |
| Counts only, no branch identity | 20260820160000:97-101 | true | paired suite case COUNTS ONLY passes |
| md5 of the file equals the live statement md5 | docs/MIGRATIONS.md:4265 | true on the stated basis | `head -c -1 <file> \| md5sum` gives 655d75ca9189 |
