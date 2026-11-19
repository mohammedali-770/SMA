# Claims checked: DBM-15

| Claim | Where | Result |
| --- | --- | --- |
| The body is the 20260807150000 body verbatim plus the stated additions, "16 lines added, 5 changed" | `20260820150000:34-38` | Content true; count wording off (11 added + 5 changed = 16 inserted diff lines). F-DBM-15-006 |
| Nothing but the function is touched; no cron job is scheduled or altered | `:39-40` | True: the file holds one `create or replace`, one revoke, one grant, one comment |
| Severity follows the job's `critical` flag; fingerprint `database_jobs:job_health:<job>` | `:44-49` | True: `20260925120000:1534-1576`; executed, warning `terminal_failure` for the sweeper |
| `database_jobs` named in both language arms of `operations_alerts_render_event` | `:48-49` | True: `20260807170000:437,465` |
| Sweeper non-critical never touches `database_jobs.state` or overall state | `:23-29` | True: executed, sweeper failing or unscheduled leaves `database_jobs` healthy |
| A dead sweeper is visible as a warning | `:11-14`, `:996` | Only cron-level death; a failing sweep reads healthy. F-DBM-15-002 (fixed by 20260820160000) |
| Rollback: re-apply the 20260807150000 body | `:998-1003` | Stale: today it also removes later cards. F-DBM-15-005 |
| OTP send path reads `_shared/whatsappSend.ts:71,62` | `:604-606` | True at `0abfcdd`; at the pinned commit the calls are at `:98` and `:107` (file moved, comment not editable) |
| `provider_type` is UNIQUE | `:609` | True: `20260707121000:19` |
| Payment `configured` mirrors `resolveTapConfig`, trimmed the same way | `:403-406` | Narrower trim set than JS `trim()`; superseded. F-DBM-15-007 |
| `docs/MIGRATIONS.md:4264` md5 `1e214e37781c` (file with trailing newline stripped) | docs | Recomputed: matches |
| `docs/MIGRATIONS.md:3834` "puts branch-availability-sweep on the jobs board" | docs | True |
