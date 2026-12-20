# Account & Data Deletion, v2.1 — ready to publish (draft)

**State: PUBLISHED 2026-12-20 about 06:17 UTC** on the owner's approval (decision card "Publish v2.1 today"). The one `account_data_deletion` row (`document_type` is unique, so the row was updated in place, not added) now reads version `2.1`, effective 2026-12-20, active; `md5(content_en)` `226e1028…5207`, `md5(content_ar)` `ecfe698e…d092`, each equal to the text below with the date filled in. **The no-JavaScript copy at /privacy changes only at the next production rebuild** (a merge to the default branch). Before that: Written 2026-12-20 on the owner's decision
(decision card) to publish v2.1 now, without the two lines that wait on others:
the retention period (gap D5, counsel) and what Lazywait does with its copy
(gap D4, the §87 email). Those come in a later v2.2. Gap table and reasons:
`docs/store/ACCOUNT_DELETION_RETENTION_STORE_ANSWERS_DRAFT.md` §3.3 and §4.

Built from the live v2.0 row (`legal_documents`, `account_data_deletion`, id
`0931b58b…`, read 2026-12-20): every unchanged sentence is v2.0's text in both
languages, word for word. Only the sentences below the "Changed" list differ.

**Before publishing (each is the owner's):**

1. ~~A native Arabic read~~ **Done 2026-12-20 by the owner**, who rewrote the
   five changed sentences; his text is used as given. On his note, the line
   "so what remains is not linked to you" was narrowed in both languages: the
   order number and payment reference survive erasure and also sit in
   Lazywait's ticket (with the name and number) and in Moyasar's record, so
   they can re-link a record outside our systems. The added Arabic sentence
   ("ويبقى رقم الطلب…") is engineering-drafted.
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
We keep completed order and payment records (items, amounts, VAT, order numbers and branch, and for a card payment the card network, the last four digits and the payment references) where tax, accounting, fraud prevention or dispute handling requires it, for as long as those rules require. Your name, phone number, delivery address and notes, including notes on items, are removed from those records, so nothing in them identifies you. The order number and the payment reference stay, and they also appear in the copies held by the providers named below.

COPIES HELD BY OTHERS
Each order is sent to the branch's ordering system, provided by Lazywait, with your name, phone number, delivery address and notes, so the branch can prepare and hand over your order. Deleting your account does not delete that copy. Moyasar, our payment provider, keeps its own record of each card payment for the period required of it as a payment provider.

THIS CANNOT BE UNDONE
Deletion is permanent. If you want to use Spicy Meal again afterwards, you start with a new account, with no order history and no points.

CONTACT
info@spicymeal.com.sa — 9200 31495
```

## Arabic (native read by the owner 2026-12-20; the last sentence of WHAT WE KEEP added after it)

```
تاريخ السريان: [تاريخ النشر]

كيف تحذف حسابك
افتح التطبيق وانتقل إلى ملفك الشخصي واختر حذف الحساب. نرسل رمز تحقق لمرة واحدة إلى رقم جوالك المسجّل للتأكد من هويتك، ولا يُقبل الطلب إلا بعد التحقق من هذا الرمز.
ويمكنك أيضاً طلب الحذف بالتواصل مع الدعم من رقم جوالك أو بريدك المسجّل، وسنتحقق من هويتك قبل التنفيذ في جميع الأحوال.

ما الذي يحدث بعد ذلك
يُدرج طلبك في قائمة المعالجة ويُنفَّذ تلقائياً. ويُعلّق طلب حذف الحساب إذا كان لديك طلب شراء قُدّم خلال آخر 48 ساعة ولم يكتمل أو يُلغَ بعد، أو إذا كانت لديك عملية دفع بالبطاقة لم تُسوَّ بعد أو لا يزال من الممكن تحصيل مبلغها. وبعد انتهاء ذلك، نحذف بياناتك الشخصية أو نخفي هويتها ثم نغلق الحساب.
وأثناء تنفيذ طلب الحذف يُبقيك التطبيق في شاشة الحذف ولا يمكنك متابعة استخدام حسابك.
وتكتمل معظم الطلبات خلال دقائق. وتتم معالجة جميع طلبات حذف الحساب واستكمالها خلال 30 يومًا من تاريخ تقديمها. وفي حال وجود طلب شراء أو عملية دفع تحول دون إتمام الحذف، يتولى فريقنا معالجة ذلك واستكمال الحذف خلال المدة المحددة، وسيتواصل معك فريق الدعم عند الحاجة.

ما الذي يُحذف
هوية تسجيل الدخول واسمك ورقم جوالك وبريدك الإلكتروني.
عناوين التوصيل المحفوظة لديك.
رموز الإشعارات الخاصة بك، فتتوقف أجهزتك عن تلقي إشعاراتنا.
رصيد نقاط الولاء وسجلّها. وتُفقد النقاط عند الحذف ولا يمكن استعادتها.
سجلات إتمام عمليات الشراء، بما في ذلك محاولات الدفع التي لم ينتج عنها طلب شراء، وسجلات رموز التحقق لمرة واحدة (OTP) والرسائل المرتبطة بها.

ما الذي نحتفظ به
نحتفظ بسجلات الطلبات المكتملة وعمليات الدفع، بما يشمل الأصناف والمبالغ وضريبة القيمة المضافة وأرقام الطلبات والفروع، بالإضافة إلى شبكة البطاقة وآخر أربعة أرقام منها والأرقام المرجعية لعمليات الدفع بالبطاقة.
ويقتصر الاحتفاظ بهذه السجلات على المدة اللازمة للوفاء بالمتطلبات الضريبية والمحاسبية، ومنع الاحتيال، وتسوية النزاعات.
وتُزال من هذه السجلات بياناتك الشخصية، بما في ذلك اسمك ورقم جوالك وعنوان التوصيل وجميع الملاحظات المرتبطة بالطلبات والأصناف، فلا يبقى فيها ما يدل على هويتك. ويبقى رقم الطلب والرقم المرجعي لعملية الدفع، وهما موجودان أيضًا في النسخ التي تحتفظ بها الجهات المذكورة أدناه.

البيانات المحتفظ بها لدى جهات أخرى
تُرسل بيانات كل طلب إلى نظام إدارة الطلبات المستخدم في الفرع والمقدّم من ليزي ويت (LazyWait)، بما في ذلك اسمك ورقم جوالك وعنوان التوصيل والملاحظات، لتمكين الفرع من تجهيز طلبك وتسليمه.
ولا يترتب على حذف حسابك حذف نسخة بيانات الطلب الموجودة لدى ذلك النظام.
كما تحتفظ ميسر (Moyasar)، مزوّد خدمات الدفع لدينا، بسجلاتها الخاصة بعمليات الدفع بالبطاقة وفقًا للمدد التي تلتزم بها بصفتها مزوّدًا لخدمات الدفع.

لا يمكن التراجع عن الحذف
الحذف نهائي. وإذا رغبت في استخدام سبايسي ميل مرة أخرى، فستبدأ بحساب جديد بلا سجل طلبات وبلا نقاط.

التواصل
info@spicymeal.com.sa — 9200 31495
```
