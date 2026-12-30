/**
 * The morning email, in plain Arabic (owner request 2026-12-29, sample approved
 * the same day).
 *
 * It answers one question first, in the subject and in the coloured box: does
 * the owner have to do anything? Then what to do, yesterday's app orders, and
 * four plain status lines. The data is `operations_daily_email_data`
 * (20261228120000); this module only words and draws it, and has no Deno, SMTP
 * or database import so it can be tested directly.
 *
 * THREE ANSWERS, NOT TWO. When a health card could not be read, or reads
 * unwell with no alert open, the email says it could not confirm. It never
 * turns "not read" into "fine".
 *
 * WHICH PROBLEMS ASK FOR THE OWNER is decided here, per problem, in RULES and
 * ALERTS below. One marked `act: false` clears by itself and is shown as a
 * note under a "nothing to do" headline. A code nobody has worded yet still
 * appears, asking for a person: silence is the wrong default.
 */

export interface DailyEmailIncident {
  rule: string;
  severity: string;
  order_number: string | null;
  branch: string | null;
  total: number | string | null;
}
export interface DailyEmailData {
  digest_date: string;
  opened: number;
  recovered: number;
  sales: {
    completed: number;
    sales: number | string;
    cancelled: number;
    refunded: number | string;
  };
  systems: Array<{ id: string; state: string }>;
  incidents: DailyEmailIncident[];
  alerts: Array<{ subsystem: string; code: string; severity: string }>;
  /** A person silenced an order problem, so its card reads unwell on purpose. */
  silenced: boolean;
}
export interface DailyEmail {
  subject: string;
  html: string;
  text: string;
}

const CONSOLE_URL = 'https://app.spicymeal.com.sa/';

type Area = 'orders' | 'payment' | 'messages' | 'branches' | 'system';
interface Advice {
  area: Area;
  act: boolean;
  title: string;
  why: string;
  steps: string[];
  /** Console tab (`AdminTab`) the button opens. */
  tab: string;
  button: string;
}

const AREAS: Array<{ id: Area; label: string; systems: string[] }> = [
  { id: 'orders', label: 'وصول الطلبات للكاشير', systems: ['lazywait', 'order_flow', 'order_integrity'] },
  { id: 'payment', label: 'الدفع بالبطاقة والاسترجاع', systems: ['payment'] },
  { id: 'messages', label: 'رسائل العملاء ورموز الدخول', systems: ['push', 'otp', 'email'] },
  { id: 'branches', label: 'الفروع والمنيو', systems: ['branch_availability'] },
  // Shown only when something is wrong with it: "background jobs" means nothing
  // to a reader on a day it works.
  { id: 'system', label: 'مهام النظام الداخلية', systems: ['database_jobs', 'account_deletion'] },
];

/** The states a card may read on a day with nothing wrong. */
const QUIET_STATES = new Set(['healthy', 'idle', 'not_monitored']);

const SEND_TO_CLAUDE = 'صوّر هذا الإيميل وأرسله في محادثة المشروع مع Claude عشان نحلها.';

const notAtPos = (title: string): Advice => ({
  area: 'orders',
  act: true,
  title,
  why: 'العميل طلب، والفرع ما عنده خبر.',
  steps: ['اتصل بالفرع وأعطهم الطلب.', 'افتح الربط والتكاملات، وعلى الطلب اضغط "عولج يدوياً".'],
  tab: 'integrations',
  button: 'افتح لوحة التحكم',
});
const payment = (title: string, why: string, steps: string[]): Advice => ({
  area: 'payment',
  act: true,
  title,
  why,
  steps,
  tab: 'orders',
  button: 'افتح الطلبات',
});
const PAYMENTS_CARD = 'افتح الطلبات المباشرة، وشوف بطاقة "استردادات ومدفوعات تحتاج متابعة".';

/** One entry per `order_integrity_watchdog` rule. Pinned by a test. */
export const RULES: Record<string, Advice> = {
  PAID_ORDER_NOT_SYNCED: notAtPos('طلب مدفوع ما وصل للكاشير'),
  PAID_ORDER_DEAD_LETTER: notAtPos('طلب مدفوع ما وصل للكاشير'),
  UNPAID_ORDER_NOT_SYNCED: notAtPos('طلب ما وصل للكاشير'),
  UNPAID_ORDER_DEAD_LETTER: notAtPos('طلب ما وصل للكاشير'),
  PAID_ORDER_AWAITING_PAYMENT: notAtPos('طلب مدفوع واقف وما راح للكاشير'),
  POS_CONFIRMATION_REQUIRED: {
    ...notAtPos('طلب ما تأكدنا إنه وصل للكاشير'),
    why: 'أرسلنا الطلب وما جانا تأكيد من الكاشير.',
    steps: [
      'اتصل بالفرع واسألهم: هل الطلب عندكم؟ إذا لا، أعطهم إياه.',
      'افتح الربط والتكاملات، وعلى الطلب اضغط "عولج يدوياً".',
    ],
  },
  SYNCED_WITHOUT_USABLE_REFERENCE: {
    ...notAtPos('طلب أرسلناه للكاشير وما جانا رقمه'),
    why: 'النظام أرسل الطلب، بس الكاشير ما رد برقم له.',
    steps: ['اتصل بالفرع وتأكد إن الطلب عندهم.', SEND_TO_CLAUDE],
  },
  REFERENCE_WITH_NON_SYNCED_STATE: {
    ...notAtPos('طلب له رقم عند الكاشير وحالته مو واضحة'),
    why: 'غالباً الطلب عند الفرع، بس النظام مو متأكد.',
    steps: ['اتصل بالفرع وتأكد إن الطلب عندهم.', SEND_TO_CLAUDE],
  },
  OVERDUE_SYNC_RETRY: {
    ...notAtPos('إرسال طلب للكاشير متأخر'),
    act: false,
    why: 'النظام يعيد الإرسال لوحده، وإذا ما نجح يوصلك تنبيه.',
    steps: [],
  },
  ABANDONED_AWAITING_PAYMENT: {
    ...payment('طلب ما اكتمل دفعه', 'العميل ما كمّل الدفع، وما انخصم منه شيء.', []),
    act: false,
  },
  REFUND_FAILED: payment('مبلغ ما رجع للعميل', 'الاسترجاع التلقائي وقف وما كمل.', [
    'افتح حساب ميسر، ودوّر على الدفعة، وتأكد إن المبلغ ما رجع.',
    'إذا ما رجع، رجّعه من ميسر بيدك.',
  ]),
  REFUND_STUCK: payment('استرجاع مبلغ متأخر', 'النظام يحاول من أكثر من يوم وما نجح.', [
    PAYMENTS_CARD,
    SEND_TO_CLAUDE,
  ]),
  DUPLICATE_PAYMENT_RECORDED: payment('عميل دفع مرتين لنفس الطلب', 'الدفعة الثانية ما ترجع لوحدها.', [
    PAYMENTS_CARD,
    'خذ رقم الدفعة منها، ورجّع الدفعة الثانية من حساب ميسر.',
  ]),
  MULTIPLE_SUCCESSFUL_CAPTURES: payment('عميل انخصم منه المبلغ أكثر من مرة', 'فيه أكثر من دفعة على نفس الطلب.', [
    'افتح حساب ميسر وشوف دفعات هذا الطلب.',
    'خلّ دفعة وحدة، ورجّع الزايدة.',
  ]),
  PAYMENT_VERIFICATION_MISMATCH: payment('دفعة ما تطابق أي طلب', 'انخصم مبلغ من عميل وما قدرنا نربطه بطلب.', [
    PAYMENTS_CARD,
    'تأكد منها في حساب ميسر، وبعدها رجّع المبلغ للعميل.',
  ]),
  PAYMENT_CONFIRMATION_FAILED: payment('عميل دفع وطلبه ما تأكد', 'المبلغ انخصم، والطلب ما اتسجل إنه مدفوع.', [
    PAYMENTS_CARD,
    'إذا فيه طلب، افتحه واضغط "إعادة التحقق من الدفع عبر Moyasar". إذا ما فيه طلب، رجّع المبلغ من ميسر.',
  ]),
  CAPTURED_PAYMENT_WITHOUT_ORDER: payment('دفعة بدون طلب', 'المبلغ انخصم وما له طلب مدفوع.', [
    PAYMENTS_CARD,
    SEND_TO_CLAUDE,
  ]),
  PAYMENT_AMOUNT_MISMATCH: payment('مبلغ الدفعة ما يطابق الطلب', 'العميل دفع مبلغ غير مبلغ الطلب.', [
    'قارن مبلغ الطلب بالدفعة في حساب ميسر.',
    SEND_TO_CLAUDE,
  ]),
  DUPLICATE_PROVIDER_REFERENCE: payment('دفعة وحدة على أكثر من طلب', 'نفس الدفعة مربوطة بطلبين.', [
    SEND_TO_CLAUDE,
  ]),
};

const unknownOrder: Advice = {
  area: 'orders',
  act: true,
  title: 'مشكلة في طلب',
  why: 'النظام لقى مشكلة في طلب.',
  steps: ['افتح سلامة الطلبات وشوف التفاصيل.', SEND_TO_CLAUDE],
  tab: 'integrity',
  button: 'افتح التفاصيل',
};

const alert = (area: Area, title: string, why: string, steps = [SEND_TO_CLAUDE]): Advice => ({
  area,
  act: true,
  title,
  why,
  steps,
  tab: 'alerts',
  button: 'افتح التنبيهات',
});
const note = (a: Advice): Advice => ({ ...a, act: false, steps: [] });

/** One entry per alert subsystem (`operations_alerts_derive`). Pinned by a test. */
export const ALERTS: Record<string, { critical: Advice; warning: Advice }> = (() => {
  const both = (critical: Advice, warning: Advice = note(critical)) => ({ critical, warning });
  return {
    lazywait: both(
      alert('orders', 'الربط مع الكاشير فيه عطل', 'الطلبات ممكن ما توصل للفروع.', [
        'اتصل بالفروع وتأكد إن الطلبات توصلهم.',
        SEND_TO_CLAUDE,
      ]),
      note(alert('orders', 'الربط مع الكاشير أبطأ من العادة', 'النظام يعيد المحاولة لوحده.')),
    ),
    order_flow: both(
      alert('orders', 'الطلبات وقفت على غير العادة', 'ما جانا أي طلب في وقت العادة يجينا فيه طلبات.', [
        'افتح التطبيق وجرّب تسوي طلب.',
        'إذا ما نجح، صوّر الشاشة وأرسلها في محادثة المشروع مع Claude.',
      ]),
      note(alert('orders', 'الطلبات أقل من العادة', 'ممكن يكون يوم هادي، ونتابعه.')),
    ),
    order_integrity: both(alert('orders', 'متابعة الطلبات فيها عطل', 'ممكن طلب يعلق وما ندري عنه.')),
    payment: both(
      alert('payment', 'مشكلة في الدفع بالبطاقة', 'فيه دفعات تحتاج مراجعة.', [PAYMENTS_CARD, SEND_TO_CLAUDE]),
      note(alert('payment', 'ملاحظة على الدفع بالبطاقة', 'فيه دفعات ما اكتملت أو الدفع مقفل، ونتابعها.')),
    ),
    push: both(
      alert('messages', 'إشعارات العملاء فيها عطل', 'ممكن العملاء ما توصلهم إشعارات.'),
      note(alert('messages', 'بعض الإشعارات ما وصلت', 'الطلبات ما تأثرت.')),
    ),
    otp: both(
      alert('messages', 'رموز الدخول ما توصل للعملاء', 'العميل الجديد ما يقدر يدخل التطبيق.'),
      note(alert('messages', 'بعض رموز الدخول ما وصلت', 'العميل يقدر يطلب رمز جديد.')),
    ),
    email: both(
      alert('messages', 'إيميلات التنبيهات فيها عطل', 'ممكن ما يوصلك تنبيه لو صارت مشكلة.'),
      note(alert('messages', 'بعض إيميلات التنبيهات تأخرت', 'النظام يعيد إرسالها لوحده.')),
    ),
    branch_availability: both(
      alert('branches', 'أصناف مقفلة وما رجعت تفتح', 'خلص وقت الإيقاف والأصناف للحين مقفلة على العميل.', [
        'خلّ الفرع يفتح الأصناف من شاشته.',
        SEND_TO_CLAUDE,
      ]),
      note(alert('branches', 'رجوع بعض الأصناف متأخر', 'النظام يرجعها لوحده.')),
    ),
    database_jobs: both(
      alert('system', 'مهمة داخلية في النظام وقفت', 'ما يلاحظها العميل على طول، بس تحتاج إصلاح.'),
    ),
    account_deletion: both(
      alert('system', 'طلبات حذف الحسابات واقفة', 'فيه عميل طلب حذف حسابه وما اكتمل، وله مدة نظامية.'),
      alert('system', 'طلب حذف حساب يحتاج مراجعة', 'فيه عميل طلب حذف حسابه وما اكتمل.'),
    ),
    platform: both(alert('system', 'النظام فيه مشكلة عامة', 'النظام يقول إن فيه خلل، بدون تحديد السبب.')),
  };
})();
// The database filling up is a warning that nothing but a person resolves.
const DATABASE_SIZE = alert('system', 'مساحة قاعدة البيانات قربت تخلص', 'إذا امتلأت يتوقف استقبال الطلبات.');
const unknownAlert = alert('system', 'تنبيه يحتاج مراجعة', 'النظام فتح تنبيه.');

interface Problem extends Advice {
  orders: string[];
}

const num = (v: number | string | null | undefined): number => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const count = (v: number | string): string => num(v).toLocaleString('en-US');
const riyals = (v: number | string): string =>
  `${num(v).toLocaleString('en-US', { maximumFractionDigits: 2 })} ريال`;

function orderLine(i: DailyEmailIncident): string | null {
  if (!i.order_number) return null;
  return [
    i.order_number,
    i.branch ? `فرع ${i.branch.replace(/^\s*فرع\s+/, '')}` : null,
    i.total === null ? null : riyals(i.total),
  ]
    .filter(Boolean)
    .join('، ');
}

function problems(d: DailyEmailData): Problem[] {
  const byTitle = new Map<string, Problem>();
  const add = (a: Advice, order: string | null) => {
    const seen = byTitle.get(a.title);
    if (!seen) byTitle.set(a.title, { ...a, orders: order ? [order] : [] });
    else if (order && !seen.orders.includes(order)) seen.orders.push(order);
  };
  for (const i of d.incidents) {
    const a = RULES[i.rule] ?? unknownOrder;
    // A refund younger than a day is still being retried by the worker.
    if (i.rule === 'REFUND_STUCK' && i.severity !== 'critical') {
      add({ ...a, act: false, why: 'النظام يعيد المحاولة لوحده.', steps: [] }, orderLine(i));
    } else add(a, orderLine(i));
  }
  for (const s of d.alerts) {
    if (s.code === 'database_size_near_cap') add(DATABASE_SIZE, null);
    else if (s.subsystem === 'order_integrity' && s.code.startsWith('stranded')) add(unknownOrder, null);
    else {
      const a = ALERTS[s.subsystem];
      add(a ? (s.severity === 'critical' ? a.critical : a.warning) : unknownAlert, null);
    }
  }
  const all = [...byTitle.values()];
  return [...all.filter((p) => p.act), ...all.filter((p) => !p.act)];
}

function needed(n: number): string {
  if (n === 1) return 'مطلوب منك شيء واحد';
  if (n === 2) return 'مطلوب منك شيئين';
  return `مطلوب منك ${n} ${n <= 10 ? 'أشياء' : 'شيء'}`;
}

function dayName(iso: string): string {
  // Written out rather than taken from Intl: 'ar-SA' formats a Hijri date.
  const at = new Date(`${iso}T00:00:00Z`);
  const days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  const months = [
    'يناير',
    'فبراير',
    'مارس',
    'أبريل',
    'مايو',
    'يونيو',
    'يوليو',
    'أغسطس',
    'سبتمبر',
    'أكتوبر',
    'نوفمبر',
    'ديسمبر',
  ];
  return `${days[at.getUTCDay()]} ${at.getUTCDate()} ${months[at.getUTCMonth()]}`;
}

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** An order number is Latin: isolate it, or its dashes reorder in Arabic text. */
const orderHtml = (s: string): string =>
  esc(s).replace(/^[A-Z0-9-]+/, (m) => `<span dir="ltr" style="unicode-bidi:isolate">${m}</span>`);

// The design system's tokens (src/design-system/generated/tokens.ts); the green
// is a darker mint, so white text on it passes contrast.
const INK = '#241436';
const INK_2 = '#6E6280';
const LINE = '#F0E3D4';
const GREEN = '#0B6B36';
const RED = '#AE0F20';
const AMBER = '#8A5600';
const FONT = "-apple-system,'SF Arabic','Segoe UI',Tahoma,Arial,sans-serif";
const MAX_ORDERS = 5;

function table(rows: Array<[string, string, string?]>): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows
    .map(([k, v, color], i) => {
      const line = i === rows.length - 1 ? '' : `border-bottom:1px solid ${LINE};`;
      return (
        `<tr><td align="right" style="padding:13px 0;font-size:16px;color:${INK};${line}">${esc(k)}</td>` +
        `<td align="left" style="padding:13px 0;font-size:16px;font-weight:600;white-space:nowrap;color:${color ?? INK};${line}">${esc(v)}</td></tr>`
      );
    })
    .join('')}</table>`;
}

function card(p: Problem): string {
  const color = p.act ? RED : LINE;
  const orders = p.orders.slice(0, MAX_ORDERS).map((o) => `<div>${orderHtml(o)}</div>`);
  if (p.orders.length > MAX_ORDERS) orders.push(`<div>و${p.orders.length - MAX_ORDERS} غيرها</div>`);
  const steps = p.steps
    .map(
      (s, i) =>
        `<tr><td valign="top" style="padding:4px 0 0 10px;font-size:16px;line-height:1.7;font-weight:700;color:${INK}">${i + 1}</td>` +
        `<td style="padding-top:4px;font-size:16px;line-height:1.7;color:${INK}">${esc(s)}</td></tr>`,
    )
    .join('');
  return (
    `<div style="background:#FFFFFF;border:2px solid ${color};border-radius:18px;padding:18px;margin-top:14px">` +
    `<div style="font-size:19px;font-weight:700;color:${INK}">${esc(p.title)}</div>` +
    `<div style="font-size:16px;line-height:1.7;color:${INK_2};padding-top:4px">${esc(p.why)}</div>` +
    (orders.length
      ? `<div style="font-size:16px;line-height:1.8;font-weight:600;color:${INK};padding-top:8px">${orders.join('')}</div>`
      : '') +
    (p.act
      ? `<div style="font-size:16px;font-weight:700;color:${INK};padding-top:14px">وش تسوي؟</div>` +
        `<table role="presentation" cellpadding="0" cellspacing="0" border="0">${steps}</table>` +
        `<a href="${CONSOLE_URL}#${p.tab}" style="display:block;background:${RED};color:#FFFFFF;text-align:center;text-decoration:none;font-size:17px;font-weight:700;border-radius:12px;padding:13px;margin-top:16px">${esc(p.button)}</a>`
      : '') +
    '</div>'
  );
}

export function renderDailyEmail(d: DailyEmailData): DailyEmail {
  const all = problems(d);
  const act = all.filter((p) => p.act);
  const notes = all.filter((p) => !p.act);

  let unsure = false;
  const state: Array<[string, string, string?]> = [];
  for (const area of AREAS) {
    const mine = all.filter((p) => p.area === area.id);
    const unread = area.systems.some((id) => {
      // This card covers payment rules too, so when a listed or a silenced
      // problem already explains it, it is not a second unknown.
      if (id === 'order_integrity' && (d.silenced || d.incidents.length > 0)) return false;
      return !QUIET_STATES.has(d.systems.find((s) => s.id === id)?.state ?? 'missing');
    });
    if (mine.some((p) => p.act)) state.push([area.label, 'فيه مشكلة', RED]);
    else if (mine.length) state.push([area.label, 'نتابعه', AMBER]);
    else if (unread) {
      unsure = true;
      state.push([area.label, 'ما تأكدنا', AMBER]);
    } else if (area.id !== 'system') state.push([area.label, 'تمام', GREEN]);
  }

  let title: string;
  let sub: string;
  let color: string;
  let subject: string;
  if (act.length) {
    title = needed(act.length);
    sub = act.length === 1 ? act[0].title : 'التفاصيل والخطوات تحت.';
    color = RED;
    subject = `🔴 ${title}: ${act[0].title}${act.length > 1 ? ' وغيره' : ''}`;
  } else if (unsure) {
    title = 'ما قدرنا نتأكد من كل شيء';
    sub =
      'ما فيه مشكلة مسجلة، بس بعض الفحوص ما اكتملت. إذا تكرر هذا بكرة، صوّر الإيميل وأرسله في محادثة المشروع مع Claude.';
    color = AMBER;
    subject = `🟠 ${title}`;
  } else {
    title = 'ما عليك شيء اليوم';
    sub = notes.length
      ? 'التطبيق شغال، وفيه ملاحظة للعلم فقط.'
      : d.opened > 0
        ? 'صارت مشكلة أمس وانحلت، والتطبيق شغال الآن.'
        : 'التطبيق شغال، وما اتسجلت أي مشكلة أمس.';
    color = GREEN;
    subject = `✅ ${title}`;
  }

  const day = `تقرير يوم ${dayName(d.digest_date)}`;
  const sales: Array<[string, string]> = [
    ['طلبات مكتملة', count(d.sales.completed)],
    ['المبيعات', riyals(d.sales.sales)],
    ['طلبات ملغاة', count(d.sales.cancelled)],
    ['مبالغ رجعت للعملاء', riyals(d.sales.refunded)],
  ];
  const foot = 'لو صارت مشكلة كبيرة خلال اليوم، يوصلك إيميل وقتها بدون ما تنتظر هذا التقرير.';
  const heading = (t: string) =>
    `<div style="font-size:15px;font-weight:600;color:${INK_2};padding:26px 0 2px">${t}</div>`;

  // `color-scheme: light only` keeps a phone in dark mode from inverting it.
  const html =
    `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">` +
    `<style>:root{color-scheme:light only}</style><title>${esc(title)}</title></head>` +
    `<body dir="rtl" style="margin:0;padding:0;background:#FFF7EF">` +
    `<div dir="rtl" style="max-width:480px;margin:0 auto;padding:22px 18px 30px;text-align:right;font-family:${FONT};color:${INK};background:#FFF7EF">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>` +
    `<td width="46"><img src="${CONSOLE_URL}logo-mark.png" width="46" height="46" alt="" style="display:block"></td>` +
    `<td style="padding-right:12px"><div style="font-size:16px;font-weight:700;color:${INK}">سبايسي ميل</div>` +
    `<div style="font-size:14px;color:${INK_2}">${day}</div></td></tr></table>` +
    `<div style="margin-top:16px;border-radius:18px;padding:22px 20px;background:${color};color:#FFFFFF">` +
    `<div style="font-size:26px;font-weight:700;line-height:1.35">${esc(title)}</div>` +
    `<div style="font-size:16px;line-height:1.65;padding-top:6px">${esc(sub)}</div></div>` +
    act.map(card).join('') +
    heading('طلبات التطبيق أمس') +
    table(sales) +
    heading('حالة التطبيق') +
    table(state) +
    notes.map(card).join('') +
    `<div style="font-size:14px;line-height:1.7;color:${INK_2};padding-top:22px">${foot}</div>` +
    `</div></body></html>`;

  const cardText = (p: Problem) =>
    [
      p.title,
      p.why,
      ...p.orders,
      ...p.steps.map((s, i) => `${i + 1}. ${s}`),
      p.act ? `${CONSOLE_URL}#${p.tab}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  const text = [
    `${title}\n${sub}\n${day}`,
    ...act.map(cardText),
    ['طلبات التطبيق أمس', ...sales.map(([k, v]) => `${k}: ${v}`)].join('\n'),
    ['حالة التطبيق', ...state.map(([k, v]) => `${k}: ${v}`)].join('\n'),
    ...notes.map(cardText),
    foot,
  ].join('\n\n');

  return { subject, html, text };
}

const bytesToBase64 = (bytes: Uint8Array): string => {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};

/**
 * An Arabic subject as RFC 2047 words, which denomailer 1.6.0 cannot make: its
 * encoder breaks a long subject with `=\r\n`, a body rule that is not allowed in
 * a header, so the rest of an Arabic subject would land outside it. Each word
 * holds whole characters and stays within 75. The leading space matters:
 * denomailer re-encodes a subject that STARTS with `=?`, and mail readers drop
 * the space.
 */
export function encodeSubject(subject: string): string {
  const enc = new TextEncoder();
  const words: string[] = [];
  let chunk = '';
  for (const ch of subject.replace(/[\r\n]+/g, ' ')) {
    if (enc.encode(chunk + ch).length > 45) {
      words.push(chunk);
      chunk = '';
    }
    chunk += ch;
  }
  if (chunk) words.push(chunk);
  return words.map((w) => ` =?UTF-8?B?${bytesToBase64(enc.encode(w))}?=`).join('');
}

/** Both bodies in base64, so no line of Arabic depends on denomailer's own wrapping. */
export function mimeParts(mail: DailyEmail) {
  const part = (mimeType: string, body: string) => ({
    mimeType: `${mimeType}; charset="utf-8"`,
    content: (bytesToBase64(new TextEncoder().encode(body)).match(/.{1,76}/g) ?? []).join('\r\n'),
    transferEncoding: 'base64',
  });
  // Plain first: a reader shows the LAST part it understands.
  return [part('text/plain', mail.text), part('text/html', mail.html)];
}
