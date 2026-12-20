# Account & Data Deletion, v2.1 — ready to publish (draft)

**State: DRAFT, NOT PUBLISHED.** Written 2026-12-20 on the owner's decision
(decision card) to publish v2.1 now, without the two lines that wait on others:
the retention period (gap D5, counsel) and what Lazywait does with its copy
(gap D4, the §87 email). Those come in a later v2.2. Gap table and reasons:
`docs/store/ACCOUNT_DELETION_RETENTION_STORE_ANSWERS_DRAFT.md` §3.3 and §4.

Built from the live v2.0 row (`legal_documents`, `account_data_deletion`, id
`0931b58b…`, read 2026-12-20): every unchanged sentence is v2.0's text in both
languages, word for word. Only the sentences below the "Changed" list differ.

**Before publishing (each is the owner's):**

1. A native Arabic read of the changed Arabic sentences (`OWNER_ACTIONS.md`
   §35). They are engineering-drafted.
2. The effective date: the day it is published.
3. Publishing is a live write to `legal_documents` (§5): a new row, version
   `2.1`, active, `requires_acceptance` false as v2.0, then v2.0 inactive.
4. Rebuild the public legal page if it is generated from the table.

**Changed against v2.0:** the wait (48-hour rule and the payment blockers); the
30-day bound; checkout and payment-attempt records in "deleted"; card details
in "kept"; a new "Copies held by others" section that states the facts only.
"Most requests complete within a few minutes" is unchanged and has been true
since `account-delete-process` v17 (2026-12-16).

**Left out on purpose:** a retention period ("for as long as those rules
require" stands in), and any statement of what Lazywait keeps or deletes.

## English

```
Effective date: [DATE OF PUBLISHING]

HOW TO DELETE YOUR ACCOUNT
Open the app, go to your profile, and choose Delete Account. We send a one-time code to your registered mobile number to confirm it is really you. The request is only accepted after that code is verified.
You can also ask us to delete your account by contacting support from your registered mobile number or email. We will still verify your identity before acting on it.

WHAT HAPPENS NEXT
Your request is queued and processed automatically. It waits while you have an order placed in the last 48 hours that is not yet completed or cancelled, an online payment that has not been settled, or a payment that could still be taken. Once those are cleared, we remove or anonymise your personal data and close the account.
While a deletion request is in progress, the app keeps you on the deletion screen and you cannot continue using your account.
Most requests complete within a few minutes. Every request is completed within 30 days of being made; if an open order or payment is still holding it, our team completes it within that time, and support will contact you if anything is needed from you.

WHAT IS DELETED
Your sign-in identity, your name, your mobile number and your email address.
Your saved delivery addresses.
Your notification tokens, so your devices stop receiving notifications from us.
Your loyalty points balance and history. Points are lost on deletion and cannot be restored.
Your checkout records, including payment attempts that did not become an order, and your verification code and message records.

WHAT WE KEEP
We keep completed order and payment records (items, amounts, VAT, order numbers and branch, and for a card payment the card network, the last four digits and the payment references) where tax, accounting, fraud prevention or dispute handling requires it, for as long as those rules require. Your name, phone number, delivery address and notes, including notes on items, are removed from those records, so what remains is not linked to you.

COPIES HELD BY OTHERS
Each order is sent to the branch's ordering system, provided by Lazywait, with your name, phone number, delivery address and notes, so the branch can prepare and hand over your order. Deleting your account does not delete that copy. Moyasar, our payment provider, keeps its own record of each card payment for the period required of it as a payment provider.

THIS CANNOT BE UNDONE
Deletion is permanent. If you want to use Spicy Meal again afterwards, you start with a new account, with no order history and no points.

CONTACT
info@spicymeal.com.sa — 9200 31495
```

## Arabic (changed sentences need a native read)

```
تاريخ السريان: [تاريخ النشر]

كيف تحذف حسابك
افتح التطبيق وانتقل إلى ملفك الشخصي واختر حذف الحساب. نرسل رمز تحقق لمرة واحدة إلى رقم جوالك المسجّل للتأكد من هويتك، ولا يُقبل الطلب إلا بعد التحقق من هذا الرمز.
ويمكنك أيضاً طلب الحذف بالتواصل مع الدعم من رقم جوالك أو بريدك المسجّل، وسنتحقق من هويتك قبل التنفيذ في جميع الأحوال.

ما الذي يحدث بعد ذلك
يُدرج طلبك في قائمة المعالجة ويُنفَّذ تلقائياً. وينتظر الطلب ما دام لديك طلب قُدِّم خلال آخر ٤٨ ساعة ولم يكتمل أو يُلغَ بعد، أو دفعة إلكترونية لم تُسوَّ، أو دفعة لا يزال من الممكن تحصيلها. وبعد انتهاء ذلك، نحذف بياناتك الشخصية أو نخفي هويتها ثم نغلق الحساب.
وأثناء تنفيذ طلب الحذف يُبقيك التطبيق في شاشة الحذف ولا يمكنك متابعة استخدام حسابك.
وتكتمل معظم الطلبات خلال دقائق. ويكتمل كل طلب خلال ٣٠ يوماً من تقديمه؛ فإذا ظل طلب مفتوح أو دفعة تؤخره، أكمله فريقنا خلال هذه المدة، وسيتواصل معك الدعم إذا احتجنا شيئاً منك.

ما الذي يُحذف
هوية تسجيل الدخول واسمك ورقم جوالك وبريدك الإلكتروني.
عناوين التوصيل المحفوظة لديك.
رموز الإشعارات الخاصة بك، فتتوقف أجهزتك عن تلقي إشعاراتنا.
رصيد نقاط الولاء وسجلّها. وتُفقد النقاط عند الحذف ولا يمكن استعادتها.
سجلات إتمام الشراء الخاصة بك، بما فيها محاولات الدفع التي لم تتحول إلى طلب، وسجلات رموز التحقق ورسائلها.

ما الذي نحتفظ به
نحتفظ بسجلات الطلبات المكتملة وسجلات الدفع، أي الأصناف والمبالغ وضريبة القيمة المضافة وأرقام الطلبات والفرع، وفي الدفع بالبطاقة: شبكة البطاقة وآخر أربعة أرقام منها ومراجع الدفع، عندما يتطلب ذلك النظام الضريبي أو المحاسبي أو متطلبات منع الاحتيال أو معالجة النزاعات، وللمدة التي تتطلبها. ويُزال من تلك السجلات اسمك ورقم جوالك وعنوان التوصيل والملاحظات، بما فيها ملاحظات الأصناف، فلا يبقى ما يربطها بك.

نسخ لدى جهات أخرى
يُرسَل كل طلب إلى نظام الطلبات في الفرع، الذي تقدّمه ليزي ويت، ومعه اسمك ورقم جوالك وعنوان التوصيل والملاحظات، ليتمكن الفرع من تجهيز طلبك وتسليمه. ولا يؤدي حذف حسابك إلى حذف تلك النسخة. وتحتفظ ميسر، مزوّد خدمة الدفع لدينا، بسجلها الخاص لكل دفعة بالبطاقة للمدة المطلوبة منها بصفتها مزوّد خدمة دفع.

لا يمكن التراجع عن الحذف
الحذف نهائي. وإذا رغبت في استخدام سبايسي ميل مرة أخرى، فستبدأ بحساب جديد بلا سجل طلبات وبلا نقاط.

التواصل
info@spicymeal.com.sa — 9200 31495
```
