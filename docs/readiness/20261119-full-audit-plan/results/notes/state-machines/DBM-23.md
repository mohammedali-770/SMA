# State machines: DBM-23

## Loyalty expiry schedule (`app_settings.loyalty_expiry_next_run_on`)

Drawn from supabase/migrations/20260909120000_loyalty_expiry.sql:182-217 (trigger)
and 220-297 (driver). Who may move it: an administrator, by updating
`app_settings` (RLS `app_settings_admin_update`, `is_admin()`); the cron job
`loyalty-expiry` (runs as the job owner); `service_role`.

| State                          | Meaning                                       | Transitions                                                                                                                                                                                                 |
| ------------------------------ | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Disabled (`enabled = false`, date null) | No schedule                            | Admin sets `enabled = true` → Scheduled (trigger computes the next anchor date strictly after the UTC `current_date`). Any other update keeps it disabled and forces the date to null.                    |
| Scheduled (date in the future) | Waiting                                       | Admin changes anchor month/day/period, or writes the date directly → Scheduled with a recomputed date (a supplied value is discarded). Admin disables → Disabled. Tick before the date → no change ("not due"). |
| Due (`current_date >= date`)   | A reset is owed (on the day, or a missed day) | Tick → expires every positive balance (one `expire` row each, balance 0) and advances the date in the same transaction → Scheduled. Admin changes anchor or disables first → the owed reset is skipped.      |
| Enabled with null date         | Should not occur (trigger fills it)           | Tick → schedules and stops ("scheduled"), never expires.                                                                                                                                                    |

No state lacks an exit. Ticks serialise on `select ... from app_settings for update`
(line 238); a second tick on the same day sees "not due" (measured). Points held
on open orders at the moment of a reset are outside this machine (F-DBM-23-007).
Dates are UTC dates (F-DBM-23-004).

## Loyalty ledger row types after this package

`earn`, `redeem`, `adjustment`, `expire` (20260909120000:81); later
`earn_pending` (20260918120000:62). `expire` rows carry `order_id` null,
`created_by` null, `points` = minus the balance, `balance_after` 0.
