# Staff Manual — دليل الموظفين

> **Updated 2026-08-12; sections carry their own later dates where they changed (corrected 2026-11-26: Reopen all, the staff-account path, console languages).** For branch staff/managers using the Spicy Meal staff console. English first, then Arabic. The escalation table in section 10 is still blank: the owner supplies the contacts.

## 1. Live Orders — الطلبات المباشرة

**English**

Keep **Live Orders** open during service. Open an order to see the receipt, customer guidance and current POS/sync state. The **Date & Time** column shows when the order was placed, in Riyadh time.

Follow only the status actions the console allows. **Delivered** and **Cancelled** are terminal states; do not choose them casually.

### Always read the customer note

If a customer note is shown, treat it as operationally important. It may include allergy/safety guidance. Do not assume the POS/kitchen ticket carries every note visible in the console—communicate critical guidance to the kitchen/branch process explicitly.

**العربية**

أبقِ شاشة **الطلبات المباشرة** مفتوحة أثناء العمل. افتح الطلب لمراجعة الفاتورة، ملاحظات العميل، وحالة المزامنة مع نقطة البيع. عمود **التاريخ والوقت** يعرض وقت إنشاء الطلب بتوقيت الرياض.

استخدم فقط حالات الطلب التي يسمح بها النظام. حالتا **تم التسليم** و**ملغي** نهائيتان، فلا تختارهما إلا عند التأكد.

### اقرأ ملاحظة العميل دائماً

إذا ظهرت ملاحظة للعميل فقد تحتوي على تعليمات مهمة أو حساسية. لا تفترض أن كل ما يظهر في شاشة الإدارة يصل تلقائياً إلى تذكرة المطبخ؛ انقل التعليمات المهمة للمطبخ بوضوح.

## 2. Order did not reach/print at POS — الطلب لم يصل/يُطبع

**English**

If the order is visible in the console but the branch/POS does not have a ticket:

1. Open the order and check its POS/sync state and external reference.
2. Check **Orders Requiring Verification** / Operations Health as applicable.
3. Do **not** blindly resend an ambiguous order; that can create duplicate POS tickets.
4. Follow the branch's approved manual handling process if one exists.
5. Tell the manager with the customer-safe order reference and time.

Do not assume “the customer has paid.” Check the displayed payment/method state. Cash and online/payment states are different, and refunds are owner-controlled. Online card payment, through Moyasar, was switched off on 2026-11-11; the setting was read as on, and 19 online orders as paid, on 2026-11-24, so a card order that shows as paid is no longer unexpected. A paid card order that is cancelled is refunded automatically by the system; do not also refund it by hand.

**العربية**

إذا ظهر الطلب في شاشة الإدارة ولم تصل تذكرة إلى الفرع/نقطة البيع:

1. افتح الطلب وتحقق من حالة المزامنة والرقم الخارجي للطلب.
2. راجع **الطلبات التي تحتاج تحقق** وحالة النظام عند الحاجة.
3. **لا تعِد إرسال الطلب بشكل عشوائي** إذا كانت النتيجة غير مؤكدة، حتى لا تتكرر تذكرة نقطة البيع.
4. اتبع الإجراء اليدوي المعتمد في الفرع إن وُجد.
5. أبلغ المشرف برقم الطلب الظاهر للعميل ووقت الطلب.

لا تفترض أن العميل دفع. تحقق من طريقة وحالة الدفع الظاهرة؛ الطلب النقدي يختلف عن الدفع الإلكتروني.

## 3. “Money was taken but there is a problem” — "تم خصم مبلغ وهناك مشكلة"

**English**

Do not guess or promise a refund.

1. Ask for the minimum information needed to locate the order (customer phone through the authorized staff workflow, approximate time, customer-safe order reference if available).
2. Find the order/payment record in the approved console view.
3. Escalate any suspected duplicate charge, provider movement with no internal record, or unexpected refund immediately to the manager/owner.
4. Do not retry payment, resend a payment request, or initiate a refund as a diagnostic action.
5. Give the customer a clear next update/contact time after escalation.

The payment provider is Moyasar (owner decision, 2026-11-11). Online payment was switched off on that date and was read as on again on 2026-11-24, so a customer who paid online is possible. Check the order's payment state in the console rather than assuming either way. A paid card order that is cancelled is refunded automatically (the refund job is active), so do not also refund it by hand in the Moyasar dashboard. Financial corrections, refunds included, are owner actions in the Moyasar dashboard. A second payment for an order that was already paid is recorded as a "Duplicate payment" and must be refunded by the owner; it is never shown as paid.

**العربية**

لا تخمّن ولا تعد العميل باسترجاع مبلغ.

1. اطلب أقل قدر من المعلومات اللازمة للعثور على الطلب (رقم الجوال عبر الإجراء المصرح، الوقت التقريبي، ورقم الطلب الظاهر للعميل إن وجد).
2. ابحث عن الطلب/حالة الدفع من شاشة الإدارة المخصصة.
3. أي خصم مكرر، مبلغ لدى مزود الدفع بدون سجل داخلي، أو استرجاع غير متوقع يجب تصعيده فوراً للمشرف/المالك.
4. لا تعِد محاولة الدفع ولا تبدأ استرجاعاً كطريقة للتجربة.
5. بعد التصعيد أعطِ العميل موعداً واضحاً للتحديث القادم.

مزود الدفع هو Moyasar (قرار المالك بتاريخ 2026-11-11). كان الدفع الإلكتروني متوقفاً في ذلك التاريخ، وقُرئ الإعداد مفعّلاً بتاريخ 2026-11-24، لذا قد يدفع العميل إلكترونياً. الطلب المدفوع بالبطاقة والملغى يُسترجع تلقائياً، فلا تسترجعه يدوياً أيضاً. التصحيحات المالية، ومنها الاسترجاع، يجريها المالك من لوحة Moyasar. إذا دُفع طلب مدفوع مرة ثانية، يُسجَّل الدفع الثاني «دفعاً مكرراً» ولا يظهر مدفوعاً، ويسترجعه المالك.

## 4. Product unavailable — صنف غير متوفر

**English**

Use the supported Menu/branch-availability control to mark an item unavailable for the correct branch. Do not delete products/categories merely to hide a sold-out item.

Restore availability when the branch can sell it again and verify the correct branch was changed.

Branch staff do this from the **branch console**, which opens automatically on
sign-in. The branch is fixed to the one your account is linked to, so there is
no wrong branch to pick.

**Rearranged 2026-09-16.** The console now has four tabs, and it opens on the
one you use: **Items**. The other three — general information, this branch's
reference sheet, and the delivery-closure request — are reference material you
look up once a shift, and they no longer sit between you and the menu.

The Items tab is laid out like a till. The strip along the top says what is off
right now; below it the menu is a grid of tiles with a photograph where there is
one and a coloured block where there is not, filtered by the search box and the
category chips.

**To close an item, tap its tile.** If the item has one price and no choices
that takes you straight to the close dialog: pick how long and why, confirm. If
it has several sizes or an options group, tapping opens the item's sheet first —
see below.

**One tap puts every closed item back.** When any item is closed the top strip
carries a **Reopen all** button. It asks you to confirm, then reopens every closed
item **at your branch only** — it cannot touch another branch, and it never touches
delivery. **It reopens closed items only, not closed sizes or closed options:**
if only a size or an option is closed there is no Reopen all button, and the
strip says so; reopen those from their own lists below the grid, each with its
own Reopen. Individual items still reopen on their own when their timer runs out.

**There is no Refresh button any more, and nothing is missing.** The screen
watches for changes and updates itself, including after the tablet has been
asleep or the tab has been in the background.

**The item sheet: sizes and options.** Tapping a tiered item — most of the menu —
opens a sheet listing every size with its price, so you can see what you are
about to take off sale. The button at the bottom closes the whole item.

**One size, not the whole item.** When the large is out and the regular is not,
close the size. Each size in the sheet carries its own **Close** button, and it
works exactly like closing an item: a duration, a reason, an automatic reopen.
The item stays on the menu and customers can still order every other size.

If **every** size is closed the item cannot be ordered at all — the app shows it
as out of stock and the server refuses it — so closing the last open size is the
same decision as closing the item. The sheet says so, and the tile is marked
**Partly closed** so the counter never reads as open for something checkout will
refuse. Closed sizes are listed below the grid with their own countdowns and a
one-tap Reopen, the same as closed items and closed options.

> **If you cannot see a Close button next to a size**, per-size closing is not
> switched on yet for this restaurant and the sheet says so. Close the whole
> item instead — that is what the old screen did. The control is turned on once
> every customer's app is a version that understands a closed size; until then,
> closing one would show a customer an unhelpful error at the payment step.
>
> A size that is **already** closed still shows as closed, still counts toward
> "partly closed", and still has its **Reopen** button, whether or not per-size
> closing is switched on. Only the Close button is affected.

**One option, not the whole item.** If only a choice is out — one sauce, one
add-on — close that option instead of the product. The item stays on the menu
and customers can still order it with anything else in the group. Options live
in the same sheet as the sizes: tap the item, then close the option you mean.
Closing an option works exactly like closing an item: a duration, a reason, an
automatic reopen.

If every option in a *required* group is closed, the product becomes unorderable
on its own — the app shows it as out of stock and the server refuses it — so
closing the last option in a required group is the same decision as closing the
item. Its tile is marked **Partly closed** so the counter never reads as open
for something checkout will refuse.

Options you have closed are listed below the grid with their own countdowns and
a one-tap Reopen, the same as closed items.

**The branch and call-centre consoles are in Arabic unless you change them.** They
always were meant to be; until 2026-09-16 merely opening the sign-in page saved
English as if you had chosen it, so everybody got English. Use the language toggle
if you want English — that choice is remembered on that device. The sign-in screen
itself, the "not a staff account" notices and the administrator console start in
English.

### Pausing delivery

Delivery is paused by the **call centre or an administrator**, not by branch
staff — the branch owns what is sellable, the call centre owns where it can go.
Pausing delivery never affects pickup: the branch keeps trading over the counter.

There are two controls on the branch card and they mean different things. **Pause
delivery for…** takes a duration and a reason and resumes by itself. **Pause
delivery (no timer)** stays off until somebody turns it back on — use it only
when delivery is off until further notice.

A branch with delivery paused simply stops appearing as a delivery option. If
another branch covers the same area the app uses that one instead; only when none
remain does the customer see a message.

### The call-centre board

Call-centre staff see a board of **only the branches that need attention** —
nothing closed means nothing listed, which is the point. A tile turns red when
that branch's delivery is paused, amber when several things are closed.

Opening a tile gives the branch's phone and email, its trading hours, everything
it currently cannot sell with the time each item returns, and the control
call-centre staff may use: pause or resume delivery.

### A branch can now ASK for delivery to be closed

Added 2026-09-13; moved onto its own **Delivery** tab on 2026-09-16. A branch
still cannot close delivery — that has not changed and is not going to. What it
can now do is **send a request**: a duration, a reason, and an optional note. The request appears on the call-centre board, and
an operator **accepts** (which closes delivery, for the requested time or a time
the operator chooses) or **declines** (which changes nothing and records why).

What to know while using it:

- **Filing a request changes nothing.** Delivery keeps running until someone
  accepts. If the branch genuinely cannot deliver, it must keep saying so until
  an operator answers — the request is a message, not an action.
- **One waiting request per branch.** A second one is refused while the first is
  unanswered; withdraw it and send a new one if the situation changed.
- **A request expires after an hour.** An hour-old "no drivers" may no longer be
  true, so an unanswered request retires itself and the operator is told to ask
  the branch for a fresh one rather than acting on stale information.
- **The branch can withdraw** its own waiting request — when the driver turns up,
  withdraw rather than leaving the call centre to act on it.
- **The reason and note travel with it**, and the call centre sees both. "No
  driver — both riders called in sick" is answerable; a bare request is not.

Accepting applies exactly the same pause an operator would have set by hand,
with the same audit trail, because it runs through the same control rather than
a parallel one.

### The branch reference sheet

Added 2026-09-13; moved onto its own **Branch information** tab on 2026-09-16.
It holds the reference material a cashier actually needs at the counter —
telephone numbers, links, free-text notes, and **credentials**. Before this, a
branch account could not see so much as its own branch's telephone number.

**Who can see what.** A branch sees **its own** branch's entries and no other's.
The call centre can read every branch's entries, because it needs branch
reference material while a customer is on the line — but it **cannot reveal any
branch's credentials**. Only the branch itself, or an administrator, can do that.

**Credentials are handled differently from everything else, on purpose.**

- They are **not stored beside the other text.** The value is held in Supabase
  Vault; the reference row holds only a pointer. A copy of the database does not
  hand anyone the passwords.
- They are **shown masked**, and revealed only when you deliberately ask.
- **Every reveal is recorded** — who looked, at which entry, and when. Not the
  value; just the fact. If a credential has to be rotated after somebody leaves,
  that record is how you know what they saw.

Treat a reveal as a deliberate act rather than a glance. Administrators add and
rotate these entries; branches and the call centre never edit them.

**Two reasons an item cannot be ordered, and they need different answers.** An
item the branch **closed** is their decision — ask them to reopen it. An item
listed as **blocked** was never closed by anyone: every choice in one of its
required groups ran out, so no valid order exists. Telling a branch "you closed
the burger" when they did not wastes the call, so the panel names the cause
first — the group, how many of its options are off, and how many items that
takes off the menu. Only the branch can reopen an option; the call centre cannot.

A time shown as **Earliest return** is worked out from the options' own timers,
not set by anyone. It is the soonest the item *could* come back, so treat it as
an estimate rather than a promise — unlike **Back in**, which is a timer a
person actually set.

A paused branch now also says **when delivery resumes**, on the tile and in the
panel — that is a timer a person set, so it is a fact, not an estimate. A pause
made with the plain admin toggle has no timer and says so; it stays off until
someone turns it back on.

Branches whose only closed options still leave every item orderable are listed
separately below the board, by option name. They are not a problem; that list is
there to answer "can I still get garlic sauce at Jeddah?".

A new closure anywhere raises a notice and, unless muted, a short beep. Muting
silences the sound only — the notice still appears.

Two kinds of closure now exist, and the difference matters:

- A **timed** closure carries a duration and a reason, and reopens by itself when
  the timer expires. This is what branch staff use, and it is why a forgotten
  item no longer stays off the menu all weekend.
- An **untimed** closure — the admin toggle described above — stays closed until
  someone reopens it. Nothing reopens it automatically. Use it for an item that
  is genuinely withdrawn, not for one that is merely sold out tonight.

Every open and close is recorded with who did it, when, why, and whether it was
a person or the timer. Do not work around the control with a direct database
edit: that is the one path the record cannot see.

**If closures stop reopening.** Timed closures are restored by a job that runs
every minute. Operations Health carries a **Branch Availability** card that goes
amber when anything is more than five minutes past its reopening time and red
past thirty. If you see it, reopen the affected items by hand from the branch
console — that always works — and raise it: the restore job needs attention, and
a stranded *delivery* pause is the costly one, because the branch quietly drops
out of the delivery list.

**العربية**

استخدم شاشة المنيو/توفر الفرع لإيقاف الصنف في **الفرع الصحيح**. لا تحذف الصنف أو التصنيف لمجرد أنه غير متوفر مؤقتاً.

أعد تفعيل الصنف عندما يصبح متوفراً وتأكد أنك عدّلت الفرع الصحيح.

**موظفو الفرع** يستخدمون **لوحة الفرع** التي تفتح تلقائياً عند تسجيل الدخول: ابحث
عن الصنف أو تصفّح تصنيفه، اضغط «إيقاف»، اختر المدة والسبب، ثم أكّد. الأصناف
الموقوفة تظهر في أعلى الشاشة مع العدّاد وزر «إتاحة» بضغطة واحدة. الفرع مثبّت على
الفرع المرتبط بحسابك، فلا يوجد فرع خاطئ يمكن اختياره.

**حجم واحد وليس الصنف كله.** إذا نفد الحجم الكبير وبقي العادي، أوقف الحجم وحده.
كل حجم في القائمة له زر **«إيقاف»** خاص به، ويعمل تماماً مثل إيقاف الصنف: مدة
وسبب وعودة تلقائية. يبقى الصنف في المنيو ويستطيع العميل طلب باقي الأحجام.

إذا أوقفت **كل** الأحجام يصبح الصنف غير قابل للطلب: يظهر للعميل «غير متوفر
حالياً» والخادم يرفض الطلب. لذلك إيقاف آخر حجم متاح هو نفسه قرار إيقاف الصنف —
والشاشة تنبّهك، ويُوسم الصنف بـ **«موقوف جزئياً»**. الأحجام الموقوفة تظهر أسفل
الشبكة مع عدّادها وزر «إتاحة» بضغطة واحدة.

> **إذا لم تجد زر «إيقاف» بجانب الحجم** فإن إيقاف حجم بمفرده غير مفعّل بعد في
> هذا المطعم، والشاشة تذكر ذلك. أوقف الصنف بالكامل بدلاً من ذلك. يُفعَّل الزر بعد
> أن يصبح تطبيق كل العملاء بإصدار يفهم الحجم الموقوف؛ قبل ذلك سيظهر للعميل خطأ
> غير مفهوم عند الدفع.
>
> أما الحجم **الموقوف مسبقاً** فيبقى ظاهراً كموقوف، ويبقى زر «إتاحة» الخاص به
> متاحاً، سواء كان إيقاف الحجم المفرد مفعّلاً أو لا. الزر المتأثر هو «إيقاف» فقط.

**خيار واحد وليس الصنف كله.** إذا نفد خيار واحد فقط — صلصة أو إضافة — أوقف ذلك
الخيار بدلاً من الصنف. يبقى الصنف في المنيو ويستطيع العميل طلبه بأي خيار آخر في
نفس المجموعة. إيقاف الخيار يعمل تماماً مثل إيقاف الصنف: مدة وسبب وعودة تلقائية.
لعرض الخيارات اضغط على الصنف ثم اختر الخيار من نفس القائمة.

إذا أوقفت **كل** خيارات مجموعة **إلزامية**، يصبح الصنف غير قابل للطلب: يظهر
للعميل «غير متوفر حالياً» ولا يمكن الضغط عليه، والخادم يرفض الطلب. لذلك إيقاف
آخر خيار في مجموعة إلزامية هو نفسه قرار إيقاف الصنف — واللوحة تنبّهك إلى ذلك على
سطر الصنف.

**نوعان من الإيقاف، والفرق مهم:**

- إيقاف **بمدة**: يحمل مدة وسبباً ويعود من تلقاء نفسه عند انتهاء المدة. هذا ما
  يستخدمه موظفو الفرع، ولهذا لم يعد الصنف المنسي يبقى موقوفاً طوال العطلة.
- إيقاف **بدون مدة**: مفتاح المسؤول أعلاه؛ يبقى موقوفاً حتى يعيده شخص ما. لا شيء
  يعيده تلقائياً. استخدمه للصنف المسحوب فعلاً، لا للصنف الذي نفد الليلة فقط.

**إيقاف التوصيل** ليس من صلاحية موظفي الفرع: يقوم به مركز الاتصال أو المسؤول.
إيقاف التوصيل لا يؤثر على الاستلام من الفرع إطلاقاً.

**أسماء مناطق التوصيل** مرجع لمركز الاتصال عند الرد على الهاتف فقط. إيقاف اسم
منطقة **لا يمنع** التطبيق من قبول الطلبات منها — التوصيل يُحدَّد بمنطقة الفرع على
الخريطة. إذا أردت إيقاف التوصيل فعلاً، أوقف التوصيل للفرع.

كل إيقاف وإتاحة مسجَّل: من قام به ومتى ولماذا وهل كان شخصاً أم المؤقّت. لا تلتف
على هذه الشاشات بتعديل مباشر على قاعدة البيانات — هذا هو المسار الوحيد الذي لا
يستطيع السجل رؤيته.

## 5. Close or pause a restaurant branch — إغلاق أو إيقاف الفرع

**English**

Before closing/deactivating:

- check in-flight orders;
- decide whether only delivery or the whole branch must stop;
- use the supported branch controls;
- record who changed the state and expected reopening time.

Do not assume deactivation cancels orders already placed.

The repository historically has not provided a full automatic opening-hours model, so the branch must follow the current approved open/close process until that is explicitly changed.

**العربية**

قبل إغلاق/تعطيل الفرع:

- راجع الطلبات الحالية؛
- حدد هل المطلوب إيقاف التوصيل فقط أم الفرع بالكامل؛
- استخدم أدوات الفرع المخصصة في النظام؛
- سجل من قام بالتغيير ووقت إعادة الافتتاح المتوقع.

تعطيل الفرع لا يعني إلغاء الطلبات التي وصلت بالفعل.

## 6. Operations alerts — تنبيهات العمليات

**English**

Admin → Operations contains internal Operations Health / alert information. Check it at the start of the shift and when orders/POS behavior looks unusual.

Do not assume those internal alerts page a human. Independent external monitoring/contact readiness must be maintained separately by management.

**العربية**

تعرض شاشة **العمليات** حالة النظام والتنبيهات الداخلية. راجعها في بداية الوردية وعند ظهور مشكلة في الطلبات أو نقطة البيع.

لا تفترض أن هذه التنبيهات تتصل تلقائياً بشخص خارج النظام؛ التنبيه الخارجي وجهات الاتصال مسؤولية تشغيلية منفصلة.

## 7. Staff account safety — أمان حساب الموظف

**English**

- Do not share staff/admin logins.
- Complete the required MFA/TOTP step for privileged staff access.
- Do not ask another employee to lend you an admin account.
- Never copy OTPs, passwords or secret provider credentials into tickets/chats.
- If locked out, escalate through the approved access-recovery process; do not bypass role/MFA controls.

**العربية**

- لا تشارك حساب الإدارة مع أي شخص.
- أكمل التحقق الإضافي MFA/TOTP المطلوب لحسابات الموظفين المخولة.
- لا تستخدم حساب موظف آخر لتجاوز الصلاحيات.
- لا ترسل رموز التحقق أو كلمات المرور أو أسرار مزودي الخدمة في المحادثات.
- عند فقدان الوصول، صعّد للمسار المعتمد ولا تتجاوز الصلاحيات أو التحقق الإضافي.

### No "Create Account" on the console — لا يوجد «إنشاء حساب» في لوحة التحكم

**English**

The console sign-in screen offers **sign-in only**. Until 2026-11-12 it also had
a **Create Account** tab, and anyone could make an email/password account there.
Nobody needed it: staff accounts are created by an administrator in
**Integrations → Staff Access → Accounts**, and customers sign in to the app with their
WhatsApp number. Such an account also shares the browser session with the
customer web app, so it could place cash orders with no phone number behind them.

- **A new staff member needs an account:** ask an administrator to create it.
  Do not make one yourself. That screen creates branch and call-centre accounts;
  an administrator or accountant role is granted only to an account that already
  exists.
- **A customer says the website asked them to sign in with WhatsApp before
  ordering:** that is expected. An order now needs a verified phone number.

**العربية**

شاشة الدخول إلى لوحة التحكم **للدخول فقط**. حتى 2026-11-12 كان فيها أيضاً تبويب
**إنشاء حساب** يسمح لأي شخص بإنشاء حساب ببريد وكلمة مرور. لم يكن أحد يحتاجه: حسابات
الموظفين ينشئها المسؤول من **الربط والتكاملات ← صلاحيات الموظفين** (قسم الحسابات)، والعملاء يدخلون التطبيق
برقم واتساب. وكان هذا الحساب يشارك جلسة المتصفح مع تطبيق العملاء على الويب، فيستطيع
تقديم طلبات دفع نقدي دون رقم جوال.

- **موظف جديد يحتاج حساباً:** اطلب من المسؤول إنشاءه، ولا تنشئه بنفسك.
- **عميل يقول إن الموقع طلب منه الدخول برقم واتساب قبل الطلب:** هذا متوقع، فالطلب
  يحتاج الآن رقم جوال موثّقاً.

### Signed in with the wrong account — الدخول بحساب غير صحيح

**English**

The console (`app.spicymeal.com.sa`) and the customer web app
(`app.spicymeal.com.sa/app`) share **one sign-in per browser**. If you ever signed
in to the customer app with your phone number, opening the console in that same
browser signs you in as that customer.

- **"This is not a staff account"** — you are signed in as a customer. Press
  **Sign out to use a staff account**, then sign in with your staff email and
  password. Admin accounts will then ask for the authenticator code.
- **"We couldn't load your account"** — your account was found but its
  permissions could not be read. Press **Retry**. If it keeps happening, sign out
  and back in, and report it: this is an error, not a sign you have lost access.

Until 2026-10-08 the console did neither. It sent a customer session straight to
the customer app before the sign-in form could appear, so the dashboard looked
like it was "redirecting to /app" and there was no way back from inside it.

**العربية**

لوحة التحكم (`app.spicymeal.com.sa`) وتطبيق العملاء على الويب
(`app.spicymeal.com.sa/app`) يشتركان في **تسجيل دخول واحد لكل متصفح**. إذا سجّلت
الدخول سابقاً إلى تطبيق العملاء برقم جوالك، فإن فتح لوحة التحكم في المتصفح نفسه
يُدخلك بحساب العميل ذاك.

- **«هذا الحساب ليس حساب عمل»** — أنت داخل بحساب عميل. اضغط **سجّل الخروج للدخول
  بحساب عمل**، ثم ادخل ببريد العمل وكلمة المرور. حسابات الإدارة ستطلب بعدها رمز
  تطبيق المصادقة.
- **«تعذّر تحميل حسابك»** — وُجد حسابك لكن تعذّرت قراءة صلاحياته. اضغط **إعادة
  المحاولة**، وإن تكرّر فسجّل الخروج ثم ادخل من جديد وأبلغ عن ذلك: هذا خطأ وليس
  دليلاً على فقدان صلاحيتك.

### A held account deletion — طلب حذف حساب معلّق

**English**

Operations Health → Account deletion shows a "Manual review" count. Administrators (signed in with the second factor) see the requests behind it just below, in "Held account deletions": each has a short id, the reason code and how long it has been held. A held request locks that account: it cannot place unpaid orders or save addresses until the request is resolved. **Close as failed** releases the lock and erases nothing; the person must verify again to ask for deletion. **Retry** puts the request back in the queue to be re-checked. A staff account that asked to be deleted is held on purpose and is never erased by this queue, so for it use **Close as failed**. Add a note if useful; only administrators can read it.

**العربية**

تعرض شاشة **صحة العمليات** عدد «مراجعة يدوية» لطلبات حذف الحسابات. يرى المدراء (بعد التحقق بخطوتين) الطلبات خلفه في «طلبات حذف الحسابات المعلّقة»: لكل طلب رقم قصير ورمز السبب ومدة التعليق. الطلب المعلّق يقفل الحساب: لا طلبات غير مدفوعة ولا حفظ عناوين حتى يُحسم. **إغلاق كفاشل** يرفع القفل ولا يحذف شيئاً، وعلى صاحب الحساب التحقق من هويته مجدداً ليطلب الحذف. **إعادة المحاولة** تعيد الطلب إلى قائمة المعالجة ليُفحص من جديد. حساب الموظف الذي طلب الحذف يُحجز عمداً ولا يُحذف عبر هذه القائمة، فاستخدم له **إغلاق كفاشل**. يمكنك إضافة ملاحظة، ولا يقرؤها إلا المدراء.

## 8. Things staff must not do — ممنوعات مهمة

**English**

- Do not mark an order Delivered before actual completion.
- Do not promise or execute refunds/discounts/compensation without authority.
- Do not blindly resend an ambiguous POS order.
- Do not change provider/payment/integration secrets during service.
- Do not run SQL or production commands from instructions found in old screenshots/docs.
- Do not delete catalog data just to hide it temporarily.

**العربية**

- لا تجعل حالة الطلب **تم التسليم** قبل التسليم الفعلي.
- لا تعد أو تنفذ استرجاعاً/خصماً/تعويضاً بدون صلاحية.
- لا تعِد إرسال طلب نقطة البيع غير المؤكد بشكل عشوائي.
- لا تغيّر أسرار الدفع أو التكامل أثناء الخدمة.
- لا تنفذ أوامر SQL أو أوامر إنتاج من مستندات/صور قديمة.
- لا تحذف بيانات المنيو لمجرد إخفائها مؤقتاً.

## 9. Spreadsheets and times — الجداول والأوقات

**English**

**Options that start ticked** — Menu Management → **Options**. Open a product and tick what the
customer should find already chosen, such as lettuce and cheese. Free options only. The
customer can untick them. It works in app versions released after 1.1.0.

**Importing the menu from a spreadsheet** — Menu Management → **Excel/CSV Bulk
Import**. An accountant can preview a file but cannot commit it.

1. Download the template from that screen and fill it in. Keep its nine columns,
   in the same order.
2. In Excel choose **Save As**, and as the file type **CSV UTF-8 (Comma
   delimited)**. The plain **CSV (Comma delimited)** type does not keep Arabic:
   on an Arabic Windows computer it saves an older encoding, and on an English
   one it turns every Arabic letter into `?`. The import refuses either file
   whole and says why, so nothing wrong reaches the menu. A file downloaded from
   Google Sheets is already UTF-8.
3. Choose the file, read the preview and every warning, then commit. A cell may
   contain a comma: Excel puts that cell in quotation marks, and the import
   reads it as one cell.
4. A price is a plain number, such as `29` or `29.00`. Calories are a whole
   number, such as `1200`, or empty. A row with `1,200`, `29 SAR` or anything
   in a tenth column is refused with its row number, and the other rows still
   import.
5. An image is a full address that starts with `https://`, has a host, and
   holds no space or invisible character, or the cell is empty. The menu's own
   rule refuses anything else, so the import skips such a row with its row
   number before it creates anything, including the row's category. If an
   address still reaches the commit step and fails that rule, nothing in the
   file is imported and the console says so; correct or empty the cell and
   import again.

**Report exports** — Financial Reports → **Export Active Audit CSV**. The file
opens in Excel with Arabic names readable, because it starts with a UTF-8
byte-order mark. A script that reads these files should open them as
`utf-8-sig`.

**Times in the console** are Riyadh time with Latin digits, in both languages
and on any computer: a full time reads `2026-11-12 00:30:05`, a date
`2026-11-12`. This covers the audit lists, hover times, the live badge, the
POS-verification card, banner dates and the promo-code and campaign lists. The
date-and-time fields you type into, such as a promo code's expiry, still use
your computer's own clock. Outside Saudi Arabia, convert to your local time
before you type.

**العربية**

**استيراد المنيو من جدول بيانات** — إدارة المنيو ← **رفع منيو بملف Excel/CSV**.
يستطيع المحاسب معاينة الملف لكنه لا يستطيع اعتماد رفعه.

1. حمّل النموذج من تلك الشاشة واملأه، وحافظ على أعمدته التسعة بالترتيب نفسه.
2. في Excel اختر **حفظ باسم** ثم نوع الملف **CSV UTF-8**. نوع **CSV** العادي لا
   يحفظ العربية: على جهاز Windows عربي يحفظها بترميز قديم، وعلى جهاز إنجليزي
   يحوّل كل حرف عربي إلى `?`. يرفض الاستيراد الملف في الحالتين كاملاً ويوضّح
   السبب، فلا يصل شيء خاطئ إلى المنيو. الملف المنزَّل من Google Sheets محفوظ
   بترميز UTF-8 أصلاً.
3. اختر الملف وراجع المعاينة وكل التنبيهات، ثم اعتمد الرفع. يمكن أن تحتوي الخلية
   على فاصلة: يضع Excel تلك الخلية بين علامتي اقتباس، ويقرؤها الاستيراد خلية
   واحدة.
4. السعر رقم مجرد مثل `29` أو `29.00`. والسعرات الحرارية رقم صحيح مثل `1200` أو
   خلية فارغة. الصف الذي فيه `1,200` أو `29 SAR` أو أي قيمة في عمود عاشر يُرفض
   مع ذكر رقمه، وتُستورد بقية الصفوف.
5. الصورة عنوان كامل يبدأ بـ `https://` وفيه اسم خادم، ولا يحتوي مسافة ولا حرفاً
   غير مرئي، أو خلية فارغة. قاعدة المنيو نفسها ترفض ما عدا ذلك، فيتخطى الاستيراد
   مثل هذا الصف مع ذكر رقمه قبل أن يُنشئ أي شيء، حتى تصنيفه. وإن وصل عنوان كهذا
   إلى خطوة الاعتماد، لا يُستورد شيء من الملف وتوضّح لوحة الإدارة ذلك؛ صحّح الخلية
   أو أفرغها ثم استورد من جديد.

**تصدير التقارير** — التقارير والتحليلات المالية ← **تصدير التقرير كـ Excel/CSV**.
يُفتح الملف في Excel والأسماء العربية مقروءة، لأنه يبدأ بعلامة ترتيب البايت
الخاصة بترميز UTF-8. البرنامج الذي يقرأ هذه الملفات آلياً يجب أن يفتحها بترميز
`utf-8-sig`.

**الأوقات في لوحة التحكم** بتوقيت الرياض وبأرقام لاتينية، في اللغتين وعلى أي جهاز:
الوقت الكامل يظهر هكذا `2026-11-12 00:30:05`، والتاريخ هكذا `2026-11-12`. يشمل
ذلك سجلات التدقيق، والوقت الذي يظهر عند تمرير المؤشر، وشارة التحديث المباشر،
وبطاقة الطلبات التي تحتاج تحققاً، وتواريخ البانرات، وقوائم رموز الخصم والحملات.
أما حقول التاريخ والوقت التي تكتب فيها، مثل تاريخ انتهاء رمز الخصم، فما زالت تتبع
ساعة جهازك. إذا كنت خارج المملكة فحوّل الوقت إلى توقيتك المحلي قبل الكتابة.

## 10. Escalation contacts — جهات التصعيد

Fill this in with real operational contacts before printing/distributing the manual.

| Situation | Primary | Backup |
| --- | --- | --- |
| Order/POS issue | ☐ | ☐ |
| Money/payment concern | Manager/Owner ☐ | ☐ |
| Staff access/MFA issue | ☐ | ☐ |
| Console/site unavailable | ☐ | ☐ |
| Safety/allergy concern | Manager immediately ☐ | ☐ |

## Related docs

- `BRANCH_ONBOARDING.md`
- `INCIDENT_RESPONSE.md`
- `ORDER_CONFIRMATION_FLOW.md`
- `PAYMENT_POSTPONEMENT.md`