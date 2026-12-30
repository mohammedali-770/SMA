import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { ADMIN_NAV } from '../../../src/components/admin/view/adminNav.ts';
import {
  ALERTS,
  RULES,
  encodeSubject,
  mimeParts,
  renderDailyEmail,
  type DailyEmailData,
} from './dailyEmail.ts';

const SYSTEMS = [
  'account_deletion',
  'branch_availability',
  'database_jobs',
  'email',
  'lazywait',
  'order_flow',
  'order_integrity',
  'otp',
  'payment',
  'push',
];
const quiet = (over: Partial<DailyEmailData> = {}): DailyEmailData => ({
  digest_date: '2026-12-28',
  opened: 0,
  recovered: 0,
  sales: { completed: 4, sales: '166.00', cancelled: 6, refunded: 2 },
  systems: SYSTEMS.map((id) => ({ id, state: id === 'payment' ? 'not_monitored' : 'healthy' })),
  incidents: [],
  alerts: [],
  silenced: false,
  ...over,
});
const incident = (rule: string, order: string | null = 'SM-2026-000001', severity = 'critical') => ({
  rule,
  severity,
  order_number: order,
  branch: 'فرع التجربة',
  total: 48,
});
const withState = (id: string, state: string) =>
  quiet().systems.map((s) => (s.id === id ? { id, state } : s));

describe('the headline answers whether the owner has to act', () => {
  it('says nothing is needed on a quiet day, with the day and the figures', () => {
    const m = renderDailyEmail(quiet());
    expect(m.subject).toBe('✅ ما عليك شيء اليوم');
    for (const part of ['الاثنين 28 ديسمبر', '166 ريال', 'طلبات مكتملة: 4', 'طلبات ملغاة: 6', '2 ريال'])
      expect(m.text).toContain(part);
    expect(m.text).not.toContain('وش تسوي');
    // The owner's own correction, 2026-12-30.
    expect(m.text).toContain('ما اتسجلت أي مشكلة أمس');
    expect(m.html).not.toContain('<a ');
    expect(m.html).not.toContain('مهام النظام');
  });

  it('names the one thing needed, the order, the steps and a button', () => {
    const m = renderDailyEmail(quiet({ incidents: [incident('UNPAID_ORDER_NOT_SYNCED')] }));
    expect(m.subject).toBe('🔴 مطلوب منك شيء واحد: طلب ما وصل للكاشير');
    expect(m.text).toContain('SM-2026-000001، فرع التجربة، 48 ريال');
    expect(m.text).toContain('وصول الطلبات للكاشير: فيه مشكلة');
    expect(m.html).toContain('href="https://app.spicymeal.com.sa/#integrations"');
  });

  it('counts problems, not orders, and lists at most five orders each', () => {
    const orders = [1, 2, 3, 4, 5, 6, 7].map((n) => incident('PAID_ORDER_NOT_SYNCED', `SM-${n}`));
    const m = renderDailyEmail(quiet({ incidents: [...orders, incident('REFUND_FAILED', 'SM-8')] }));
    expect(m.subject).toContain('مطلوب منك شيئين');
    expect(m.html).toContain('و2 غيرها');
  });

  it('keeps a problem that clears by itself as a note under a green headline', () => {
    const m = renderDailyEmail(
      quiet({ alerts: [{ subsystem: 'push', code: 'failed_deliveries', severity: 'warning' }] }),
    );
    expect(m.subject).toBe('✅ ما عليك شيء اليوم');
    expect(m.text).toContain('بعض الإشعارات ما وصلت');
    expect(m.text).toContain('رسائل العملاء ورموز الدخول: نتابعه');
  });

  it('asks for the owner about a refund only once it is a day old', () => {
    const at = (severity: string) =>
      renderDailyEmail(quiet({ incidents: [incident('REFUND_STUCK', 'SM-1', severity)] })).subject;
    expect(at('warning')).toContain('✅');
    expect(at('critical')).toContain('🔴');
  });

  it('says yesterday had a problem that ended', () => {
    expect(renderDailyEmail(quiet({ opened: 1, recovered: 1 })).text).toContain('صارت مشكلة أمس وانحلت');
  });

  it('never calls an unread or unwell check fine', () => {
    for (const systems of [[], withState('lazywait', 'unavailable'), withState('payment', 'failing')]) {
      const m = renderDailyEmail(quiet({ systems }));
      expect(m.subject).toContain('ما قدرنا نتأكد');
      expect(m.text).toContain('ما تأكدنا');
    }
  });

  it('does not read a card explained by a listed or silenced problem as unknown', () => {
    const systems = withState('order_integrity', 'failing');
    expect(renderDailyEmail(quiet({ systems, silenced: true })).subject).toContain('✅');
    const m = renderDailyEmail(quiet({ systems, incidents: [incident('REFUND_FAILED')] }));
    expect(m.text).toContain('وصول الطلبات للكاشير: تمام');
    expect(m.text).toContain('الدفع بالبطاقة والاسترجاع: فيه مشكلة');
  });

  it('still asks for a person about a code nobody has worded', () => {
    expect(renderDailyEmail(quiet({ incidents: [incident('NEW_RULE')] })).subject).toContain('🔴');
    expect(
      renderDailyEmail(quiet({ alerts: [{ subsystem: 'new', code: 'x', severity: 'warning' }] })).subject,
    ).toContain('🔴');
  });

  it('escapes stored text', () => {
    const bad = { ...incident('REFUND_FAILED'), branch: '<img src=x>' };
    expect(renderDailyEmail(quiet({ incidents: [bad] })).html).not.toContain('<img src=x>');
  });
});

describe('every problem the server can raise is worded', () => {
  const dir = new URL('../../migrations/', import.meta.url);
  const latest = (fn: string) =>
    readdirSync(dir)
      .sort()
      .map((f) => readFileSync(new URL(f, dir), 'utf8'))
      .filter((s) => s.includes(`create or replace function public.${fn}(`))
      .at(-1)!;

  it('covers the watchdog rules', () => {
    const rules = new Set(
      [...latest('order_integrity_watchdog').matchAll(/v_rules->>'([A-Z_]+)'/g)].map((m) => m[1]),
    );
    expect(rules.size).toBeGreaterThanOrEqual(19);
    expect(Object.keys(RULES).sort()).toEqual([...rules].sort());
  });

  it('covers the health cards, and every button opens a real console tab', () => {
    expect(Object.keys(ALERTS).sort()).toEqual([...SYSTEMS, 'platform'].sort());
    const tabs = ADMIN_NAV.map((n) => n.tab as string);
    const advice = [
      ...Object.values(RULES),
      ...Object.values(ALERTS).flatMap((a) => [a.critical, a.warning]),
    ];
    for (const a of advice) {
      expect(tabs).toContain(a.tab);
      expect(a.steps.length > 0).toBe(a.act);
    }
  });
});

describe('Arabic survives the mail headers and body', () => {
  it('encodes the subject as short words that decode back', () => {
    const subject = '🔴 مطلوب منك شيء واحد: طلب مدفوع واقف وما راح للكاشير وغيره';
    const out = encodeSubject(subject);
    expect(out).toMatch(/^ =\?UTF-8\?B\?/);
    expect(out).not.toMatch(/[\r\n]|[^\x20-\x7e]/);
    const words = out.trim().split(' ');
    for (const w of words) expect(w.length).toBeLessThanOrEqual(75);
    expect(words.map((w) => Buffer.from(w.slice(10, -2), 'base64').toString('utf8')).join('')).toBe(subject);
  });

  it('sends plain text first, then HTML, both in base64 lines', () => {
    const mail = renderDailyEmail(quiet());
    const [text, html] = mimeParts(mail);
    expect([text.mimeType, html.mimeType]).toEqual([
      'text/plain; charset="utf-8"',
      'text/html; charset="utf-8"',
    ]);
    expect(Buffer.from(html.content, 'base64').toString('utf8')).toBe(mail.html);
    for (const line of html.content.split('\r\n')) expect(line.length).toBeLessThanOrEqual(76);
  });
});
