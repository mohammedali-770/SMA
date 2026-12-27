# Messages after an order

> **Status: written 2026-12-27, NOT LIVE.** Nothing is applied, deployed or switched on.
> Steps and their state: [Owner actions §97](OWNER_ACTIONS.md).

Ninety minutes after an order is paid, the customer gets one push message. Which one
depends on what they were already sent (owner request, 2026-12-27):

| Message | Arabic | A tap opens |
| --- | --- | --- |
| 1. `rate_app` | كيف تجربتك مع التطبيق؟ ⭐ / قيّم تطبيق سبايسي ميل، رأيك يهمنا. | the App Store or Google Play page |
| 2. `survey` | كيف كان طلبك؟ / ثلاثة أسئلة سريعة تساعدنا نتحسن. | the survey screen |
| 3. `google_review` | بالعافية عليك ❤️ / ولا تنسى تقيمنا على قوقل ماب. | the branch's Google review page |
| 4 and after. `thanks` | بالعافية عليك ❤️ / كيف كان طلبك من فرع …؟ | the app, nothing else |

## Rules

- **The order completing starts it.** A trigger on `orders` queues the message when the
  status becomes `delivered`, whoever moved it. It is due 90 minutes after `paid_at`.
  Paid orders complete by themselves at that time (migration `20261221120000`, a separate
  change); without it, only orders staff mark delivered are followed up.
- **The sequence counts messages sent, not orders.** A customer whose phone was not
  registered starts at message 1 once it is. A branch with no Google link sends message 4
  and message 3 waits for the next order.
- **An old order is left alone.** Nothing is queued for an order paid more than 3 hours before it
  completed, and nothing is sent more than 2 hours after it was due.
- **At most once.** A crash loses a message; it never repeats one.
- **Who receives it:** the customer's active devices with order updates on. Not a customer
  with an account-deletion request in progress.
- **There is no quiet period.** Branches close at 00:30 (Safwa at 03:00), so a late order's
  message arrives after midnight.

## How it is sent

1. The cron job `order-follow-ups` runs `run_order_follow_ups()` every minute. It is
   created **inactive**.
2. For each due row, Postgres stores a random single-use token and posts it with the order
   id to `push-dispatch` (action `order_follow_up`).
3. `push-dispatch` claims the row with that token (`claim_order_follow_up`). The database
   answers which message it is and to whom; nothing else in the request is read. A wrong or
   used token sends nothing, which is why this action needs no shared secret.
4. It sends, then closes the row (`finish_order_follow_up`): `sent`, `no_targets`,
   `failed`, or `pending` when nothing went out and it may try again.

An app build older than this change opens the receipt for messages 1 to 3. So the job is
switched on only after the build that handles the taps is the one customers run.

## The survey

Three questions (food, speed, staff), one tap each: 3 excellent, 2 good, 1 poor. No free
text. One answer per order, only by the customer who placed it, only once completed; the
first answer stands. Averages per branch are on the console's statistics page
(`admin_order_survey_summary()`, staff only). Answers are in the customer's data copy
(`export_my_data()`), and account deletion disconnects them with the order.

## Google review links

`branches.google_review_url`, edited in the console's branch editor. Only a Google address
is accepted, by the console and by a database check. The first 16 were worked out from the
map links on the restaurant's website and **have not been opened yet**.

## The app's own rating window

The system rating dialog (`apps/mobile/src/features/onboarding/firstRun.ts`) used to appear
after any accepted order, before the food was made. It now waits for a `delivered` order,
and does not appear once the customer has tapped message 1.

## Turn it off

```sql
select cron.alter_job((select jobid from cron.job where jobname = 'order-follow-ups'), active => false);
```

Tests: `supabase/tests/order_follow_ups_test.sql`,
`supabase/functions/_shared/pushOrderFollowUp.test.ts`,
`apps/mobile/src/features/notifications/notificationPolicy.test.ts`.
