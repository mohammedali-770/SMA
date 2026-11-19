# State machines: DBM-25

## Branch delivery request (`branch_delivery_requests.status`)

Drawn from supabase/migrations/20260916120000_branch_delivery_requests.sql:41-66
(table), 117-199 (request), 204-240 (cancel), 251-346 (resolve). No client role
can write the table (no write policy, no write grant); every transition goes
through one of the three SECURITY DEFINER RPCs or the service role.

| State | Meaning | Transitions |
| --- | --- | --- |
| (none) | No open request for the branch | Branch operator of that branch, or admin, calls request → pending. Refused if delivery is already closed, if a pending row exists (unique partial index, `23505`), or on bad bounds. |
| pending | Waiting for the call centre; `expires_at = requested_at + 60 min` | Call centre or admin resolve(accept) → accepted (pause applied through `set_branch_delivery_pause`). Resolve(decline) → declined. Branch operator or admin cancel → cancelled. Resolve after `expires_at` → expired (returned, not raised). The same branch filing again after `expires_at` → expired, then a new pending row. |
| accepted | Pause applied; `applied_minutes` set | Terminal. |
| declined | Refused by the call centre | Terminal. |
| cancelled | Withdrawn by the branch | Terminal. |
| expired | Timed out | Terminal. |

Every non-terminal transition takes `for update` on the row (cancel 221,
resolve 285); two call-centre operators answering at once serialise and the
second gets `22023`. A pending row past `expires_at` is not retired until
someone touches it (no sweeper, by design, header 23-29); clients receive
`expires_at` and must treat it as dead (src/lib/opsApi.ts:494, 507).

The accept transition does not re-check the branch's delivery state and
overwrites an untimed or longer closure (F-DBM-25-001).

## Branch delivery pause (`branches.delivery_temporarily_closed`, `delivery_closed_until`)

Only the edge this package adds: resolve(accept) moves the branch to
"closed, timed, until now + minutes" from any prior state, including
"closed, untimed" (admin toggle) and "closed, timed, later". The sweeper
(effective body in 20260923120000) then resumes it when the timer passes.
