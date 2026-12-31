# Google Play listing copy — the text, and what each claim depends on

The published listing text, kept byte-accurate here, in the same shape as
[`../legal/OFFERS_LOYALTY_TERMS_DRAFT.md`](../legal/OFFERS_LOYALTY_TERMS_DRAFT.md)
keeps the loyalty terms. The submission procedure is
[`../PLAY_STORE_SUBMISSION.md`](../PLAY_STORE_SUBMISSION.md); this file is the
text and nothing else.

> **Status: drafted 2026-09-16, NOT yet entered in Play Console.**
>
> **Flagged 2026-11-26: do not paste the "Payment" lines (full descriptions, both languages, and the release notes) while online payment is on.** The file's own reading (below) is that card payment is on, and read live 2026-11-24 `app_settings.online_payment_enabled` is `true`, so C-CASH is false. The text blocks are unchanged and are the owner's to rewrite; other claims the text makes that no longer match the app are listed, per sentence, in [`../legal/DRAFTS_STATE_REVIEW_20261126.md`](../legal/DRAFTS_STATE_REVIEW_20261126.md).
>
> **2026-12-28: the text on Google Play is not the text below.** Play holds a
> shorter, Arabic-only listing (861 characters before this change), read from the
> console that day. Two changes to it were sent for review on the owner's word,
> after they read the Arabic; nothing else in it changed:
>
> - short description: «اطلب وجبتك من سبايسي ميل: استلام أو توصيل، وادفع نقدًا أو بالبطاقة.»
>   (it ended «ودفع نقدي عند الاستلام.»);
> - a second bullet under «الدفع»: «أو إلكترونيًا داخل التطبيق ببطاقة مدى أو Visa أو Mastercard، عبر صفحة Moyasar الآمنة.»
>
> If card payment is switched off again, take both out. Read the console before
> pasting anything from this file over it.
>
> **Later on 2026-12-28:** those two changes were approved and **published**. On
> the owner's card choice a further change was sent for review with app version
> 1.1.0: the «نقاط الولاء» section (heading and two lines) is removed from the
> full description, and the Profile screenshot, which shows a points row, is
> removed from the phone and 7-inch sets. Loyalty is switched off
> (`app_settings.loyalty_enabled` read `false` that day), so C-PICKUP and
> C-REDEEM make no claim in the text sent. Put the section back if loyalty is
> switched on again (`OWNER_ACTIONS.md` §104 step 5). **That change was
> approved and published the same day, about 18:53 UTC**, so the text on Google
> Play is now the text below without the «نقاط الولاء» section.
>
> **The Arabic is engineering-drafted and has not had a native read.** The default
> listing language is Arabic, so it is the version most customers see. Read it
> before pasting.
>
> **Do not answer the "what must be true" column of the claims table from this
> file.** Re-read each value live at the moment of publication. The whole failure
> mode this table exists to prevent is a sentence that was true on the day it was
> drafted.

---

## The claims this copy makes, and what must be true for each

Every load-bearing sentence below is coupled to a live behaviour. A change to that
behaviour makes the published listing false, and a false factual claim in a store
listing is a policy matter rather than a typo — Play cross-checks the listing
against the Data Safety form and the privacy policy it links.

| ID | Appears in | The claim | What must be true | Decided by |
| --- | --- | --- | --- | --- |
| **C-PICKUP** | short ar/en · full ar/en · release notes | points are earned on **pickup** orders | `app_settings.loyalty_pickup_only` is true | `place_order` / `compute_order_snapshot`; [`../LOYALTY.md`](../LOYALTY.md) §2 |
| **C-CASH** | full ar/en · release notes | payment is **cash**, on pickup or delivery | `app_settings.online_payment_enabled` is false. **Flagged 2026-11-24: read live, it is `true`, so this claim's condition now fails; whether and how the listing text changes is the owner's decision (`OWNER_ACTIONS.md` §65), not decided here.** **2026-12-28: card payment is live and stays on (`OWNER_ACTIONS.md` §103), and the next app build preselects it when the console default is Online, so the cash-only lines must change; replacement text is in `CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md` §1.** *Changed 2026-11-11: this column said "no payment provider is selected; the freeze holds". The owner chose Moyasar that day, so only the switch keeps this claim true* | CLAUDE.md §6 · PR #377 · [`../OWNER_ACTIONS.md`](../OWNER_ACTIONS.md) §47 |
| **C-VAT** | full ar/en | displayed prices **include VAT** | prices are VAT-inclusive as rendered | `previewTotals.ts` · `TotalsCard.tsx` |
| **C-REDEEM** | full ar/en · release notes | points are redeemed **as a discount at checkout** | checkout offers the points switch on pickup, and the server uses points once at least `min_points_to_redeem` whole points fit the order (100 at 0.05 since 2026-12-31, so SAR 5.00 or more before points), and the order has no other discount (`20261231160000`) | `place_order` / `compute_order_snapshot`; `previewTotals.ts`; [`../LOYALTY.md`](../LOYALTY.md) §1 |
| **C-DELIVERY** | short ar/en · full ar/en | delivery is offered | delivery orders reach the POS | [`../LAZYWAIT.md`](../LAZYWAIT.md); live since 2026-08-27 |
| **C-EXPORT** | full ar/en | you can request a copy of your data | the export screen ships in the installed build | `export_my_data()` is applied; the build you ship must contain the export screen (`GO_LIVE_READINESS.md` A6 records it in iOS 1.0.0 (27), 2026-09-21; check the build you ship) |
| **C-NOPROMO** | *(absent by design)* | **no promo-code claim is made** | campaigns have no customer-facing UI | [`../DISCOUNTS_CAMPAIGNS.md`](../DISCOUNTS_CAMPAIGNS.md) · `GO_LIVE_READINESS.md` G6 |
| **C-NOBRANCH** | *(absent by design)* | **no branch count is stated** | the marketing site says 16; Production has **1 active** of 40 | live `branches` |

*2026-12-15: `src/lib/loyaltyRulesSummary.ts` changed only the digit form of
its Arabic rate line («لكل 1 ريال» instead of «لكل ١ ريال», audit F-X14-011).
That text is the staff console's summary, not listing text, and the rate it
reports did not change, so no claim above moves.*

**C-CASH becomes false the day online payment is switched on.** On 2026-11-11 the
owner chose Moyasar as the payment provider, and on the branch
`feat/moyasar-only-20261111` the app can take a card through Moyasar's page. The
switch was off on 2026-11-11 (read-only), so the copy below was still true then and was
**not changed here**. *(That is a 2026-11-11 reading and is superseded by the next paragraph.)* Before online payment is switched on
(`OWNER_ACTIONS.md` §47.15 and §47.18), rewrite the "Payment" lines in both
languages and in the release notes, and publish the new listing.

**Read live 2026-11-19 04:22 UTC: `online_payment_enabled` is TRUE**, for
testing, so C-CASH is false today. Nothing is published from this file yet, so
no customer reads a false claim. **Before any store submission**, either switch
online payment off or rewrite the "Payment" lines above, in both languages and
in the release notes. The 2026-11-19 checkout change (a remembered card choice,
"Pay in cash instead" after a failed card payment) adds no new claim: it
changes neither which methods exist nor how prices are shown.

**C-REDEEM was added on 2026-11-14 and the copy is not changed.** The sentence
is true: points come off at checkout on any pickup order large enough for the
minimum. It was recorded when the checkout summary was corrected to show the
server's points figure (gap PG-31). Builds before that fix can show a points
discount on an order too small for the minimum, which the server then does not
give. The fix reaches customers with the `OWNER_ACTIONS.md` §47.17 build. If
the minimum or the point value changes, re-read the "What must be true" column.

**C-EXPORT is the one to watch before publishing.** `export_my_data()` is applied
in Production, and `docs/GO_LIVE_READINESS.md` A6 records the *Get a copy of my
data* screen as already in the binaries (iOS 1.0.0 (27), 2026-09-21; corrected
2026-11-26: this paragraph used to say it needed the next EAS build). If the build
you ship does not carry it, delete that bullet rather than shipping a listing that
promises a screen the app does not have.

**The two absent claims are deliberate and are recorded so nobody "improves" the
copy by adding them.** A promo-code line would advertise a feature with no UI; a
branch count would be quoted back at you.

---

## App name

Play's App name field, maximum 30 characters, separate from `app.json`.

```
سبايسي ميل
```

```
Spicy Meal
```

---

## Short description — maximum 80 characters

```ar
اطلب من سبايسي ميل: استلام من الفرع أو توصيل، مع نقاط ولاء على الاستلام.
```
*72 characters.*

```en
Order from Spicy Meal: branch pickup or delivery, with points on every pickup.
```
*78 characters.*

---

## Full description — maximum 4000 characters

```ar
سبايسي ميل — دجاج مقرمش وسندويتشات ووجبات، من 1997.

اطلب من المنيو مباشرة من جوالك، واستلم من الفرع أو اطلب التوصيل إلى عنوانك.

الطلب
• تصفّح المنيو حسب الأقسام: وجبات، ساندويتش، أطباق جانبية، مشروبات وصوصات
• اختر الحجم أو النوع وأضف ملاحظتك على كل صنف
• أضف ملاحظة للمطبخ على الطلب كامل
• أسعار شاملة ضريبة القيمة المضافة، بدون مفاجآت عند الدفع

الاستلام والتوصيل
• استلام من الفرع، أو توصيل إلى أحد عناوينك المحفوظة
• حدّد عنوانك على الخريطة واحفظه للطلبات القادمة
• التطبيق يوضح حالة الفرع قبل أن تبدأ الطلب

متابعة الطلب
• إشعار فوري عند كل تغيّر في حالة طلبك: قيد التحضير، جاهز، في الطريق، تم التوصيل
• صفحة طلباتي تحفظ كل طلباتك السابقة مع الفاتورة التفصيلية

نقاط الولاء
• اجمع نقاطًا على طلبات الاستلام من الفرع
• استبدل نقاطك خصمًا مباشرًا عند إتمام الطلب
• رصيدك ظاهر دائمًا في ملفك الشخصي

تسجيل الدخول
• برقم جوالك عبر واتساب، برمز تحقق — بدون كلمة مرور تُنسى

الدفع
• نقدًا عند الاستلام من الفرع أو عند التوصيل

اللغة والمظهر
• التطبيق بالعربية والإنجليزية، ويدعم الوضع الفاتح والداكن

خصوصيتك
• تستطيع طلب نسخة من بياناتك أو حذف حسابك من داخل التطبيق
• سياسة الخصوصية والشروط متاحة في التطبيق وعلى https://app.spicymeal.com.sa/privacy

للتواصل: info@spicymeal.com.sa
```
*1183 characters.*

```en
Spicy Meal — crispy chicken, sandwiches and meals, since 1997.

Order straight from your phone and collect at the branch, or have it delivered to your door.

Ordering
• Browse the menu by section: meals, sandwiches, sides, drinks and sauces
• Choose a size or variant and add a note to any item
• Add a kitchen note for the whole order
• Prices include VAT — no surprises at checkout

Pickup and delivery
• Collect at the branch, or deliver to one of your saved addresses
• Drop a pin on the map and save the address for next time
• The app shows whether the branch is open before you start

Order tracking
• An instant notification at every status change: preparing, ready, on the way, delivered
• My Orders keeps every past order with its itemised invoice

Loyalty points
• Earn points on branch pickup orders
• Redeem them as a direct discount at checkout
• Your balance is always visible in your profile

Signing in
• With your mobile number over WhatsApp and a verification code — no password to forget

Payment
• Cash on pickup at the branch, or cash on delivery

Language and appearance
• Arabic and English, with light and dark themes

Your privacy
• Request a copy of your data, or delete your account, from inside the app
• Privacy policy and terms are in the app and at https://app.spicymeal.com.sa/privacy

Contact: info@spicymeal.com.sa
```
*1349 characters.*

---

## Release notes — maximum 500 characters per language

For the first release, `v1.0.0` versionCode 2. *(Dated 2026-09-16: Android versionCode 3 and 4 have been built since, `OWNER_ACTIONS.md`. Record which build these notes describe, and re-check every line, the payment line included, against the build actually submitted.)*

```ar
الإصدار الأول من تطبيق سبايسي ميل.

• تصفّح المنيو واطلب استلامًا من الفرع أو توصيلًا إلى عنوانك
• تسجيل الدخول برقم جوالك عبر واتساب — بدون كلمة مرور
• تابع حالة طلبك خطوة بخطوة مع إشعارات فورية
• اجمع نقاط الولاء على طلبات الاستلام واستبدلها عند الدفع
• احفظ عناوينك وراجع فواتير طلباتك السابقة
• التطبيق بالعربية والإنجليزية

الدفع نقدًا عند الاستلام أو التوصيل.
```
*365 characters.*

```en
The first release of the Spicy Meal app.

• Browse the menu and order for branch pickup or delivery
• Sign in with your mobile number over WhatsApp — no password
• Follow your order step by step with instant notifications
• Earn loyalty points on pickup orders and redeem them at checkout
• Save your addresses and review past order invoices
• Available in Arabic and English

Pay cash on pickup or on delivery.
```
*411 characters.*

---

## What was deliberately not reused

`metadata.json` describes the monorepo and `index.html`'s title advertises the
POS — neither is customer-facing. The marketing site claims sixteen branches
where Production has one active. None of that text appears above, and none of it
should be pasted into the Console.
