# DBM-08 claims checked in `20260723090000_smart_operations_alerts_digest.sql`

| Claim (file:line) | Verdict | Evidence |
| --- | --- | --- |
| The snapshot core is the old `operations_health_summary` body "verbatim" (33-37) | true | diff against `20260722100000_operations_health_center.sql:55-813`: only the name and the four-line `is_staff()` gate differ |
| The staff RPC's contract is "preserved exactly" (9-13) | true | on a chain clone: `prosecdef=t`, `provolatile=s`, `search_path=public`, ACL authenticated and service_role only |
| OTP resolver mirror comment cites `_shared/whatsappSend.ts:71,62` (536) | true in behaviour, stale line numbers | the calls are at `:98` and `:107` (F-DBM-08-007) |
| Manual-review backlog "can persist while the processor itself is healthy" (1263-1264) | false | the snapshot marks account deletion `degraded` whenever manual review is non-zero (`:318`), so both alerts open (F-DBM-08-003) |
| The preview is structurally incapable of writing (2312-2313) | true for the direct call chain | preview, build and the snapshot core are `provolatile=s` |
| `operations_alert_settings_safe` is `immutable` (2367) | false | output depends on the session `TimeZone` (F-DBM-08-010) |
| No external delivery exists in this version; the settings RPC hard-rejects dispatch (2309, 2770, 2054, 2110, 2678-2685, 2751) | true when written, superseded | `20260903120000` removed the refusal and added email; the two catalog comments still say otherwise (F-DBM-08-008); the footer lines are superseded by `20260915120000` |
