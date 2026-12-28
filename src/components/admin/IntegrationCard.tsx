import React, { useState } from 'react';
import { AlertCircle, KeyRound, ShieldCheck } from 'lucide-react';

import { Button } from '../../design-system/ui/Button';
import { Card } from '../../design-system/ui/Card';
import { Field } from '../../design-system/ui/Field';
import { StatusPill } from '../../design-system/ui/StatusPill';
import { Text } from '../../design-system/ui/Text';
import { useDsFontClass } from '../../design-system/ui/useDsLang';
import { DbIntegrationSetting, IntegrationConflictError, UpsertIntegrationInput } from '../../lib/api';
import { integrationSwitchConfirmMessage } from '../../lib/confirmCopy';
import { initialProviderName } from '../../lib/integrationProvider';
import { ADMIN_LOCALES } from './adminLocales';

const SELECT = [
  'ds-motion min-h-11 w-full rounded-[var(--radius-ds-md)] border border-con-line bg-con-surface px-3',
  'text-[15px] text-con-text transition-colors duration-150',
  'focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50',
].join(' ');

const LABEL = 'text-start text-[13px] font-semibold text-con-text-2';

type FieldType = 'text' | 'bool';
/** `labelAr` is the label shown in the Arabic console (F-X14-005). */
interface PublicField {
  key: string;
  label: string;
  labelAr: string;
  type: FieldType;
  placeholder?: string;
}
interface SecretField { key: string; label: string; labelAr: string; }
export interface ProviderSpec {
  title: string;
  titleAr: string;
  subtitle: string;
  subtitleAr: string;
  providerOptions?: string[];
  publicFields: PublicField[];
  secretFields: SecretField[];
}

/**
 * Field layout per integration slot. `publicFields` are safe to show/persist in
 * public_config; `secretFields` are write-only and go into the server-only
 * secret_config (never read back). No real provider API is called — this is
 * secure configuration storage only.
 */
export const PROVIDER_SPECS: Record<DbIntegrationSetting['provider_type'], ProviderSpec> = {
  payment: {
    title: 'Payment Gateway',
    titleAr: 'بوابة الدفع',
    subtitle: 'Moyasar hosted checkout. It offers the methods enabled on the Moyasar account (mada, Visa/Mastercard, Apple Pay). Secrets server-side only. Set TEST mode first — switching to LIVE asks for confirmation.',
    subtitleAr:
      'دفع Moyasar عبر صفحة الدفع المستضافة. تُعرَض طرق الدفع المفعّلة في حساب Moyasar (مدى، وفيزا/ماستركارد، وApple Pay). الأسرار على الخادم فقط. ابدأ بالوضع التجريبي (TEST)، والتحويل إلى الوضع المباشر (LIVE) يطلب تأكيداً.',
    // Moyasar is the only payment provider (owner decision, 2026-11-11).
    providerOptions: ['moyasar'],
    // Every name below is one resolveMoyasarConfig reads
    // (supabase/functions/_shared/moyasar.ts), and IntegrationCard.test.ts checks
    // that against the server source. They are live data, not labels: the
    // payment row already stores moyasar_test_publishable_key under this name,
    // and secret_config is merged on save, so a renamed field would write a new
    // key beside the old one and leave the server reading the old one. The
    // moyasar_ prefix is also what keeps a leftover credential from an earlier
    // gateway, still in the row, from ever being read as Moyasar's.
    publicFields: [
      { key: 'mode', label: 'Mode (test / live)', labelAr: 'الوضع (test / live)', type: 'text', placeholder: 'test' },
      { key: 'currency', label: 'Currency', labelAr: 'العملة', type: 'text', placeholder: 'SAR' },
      { key: 'invoice_expiry_minutes', label: 'Invoice expiry (minutes, 5–60)', labelAr: 'مدة صلاحية الفاتورة (بالدقائق، 5–60)', type: 'text', placeholder: '30' },
      { key: 'moyasar_test_publishable_key', label: 'Test Publishable Key (pk_test_…)', labelAr: 'المفتاح العام التجريبي (pk_test_…)', type: 'text', placeholder: 'pk_test_…' },
      { key: 'moyasar_live_publishable_key', label: 'Live Publishable Key (pk_live_…)', labelAr: 'المفتاح العام المباشر (pk_live_…)', type: 'text', placeholder: 'pk_live_…' },
    ],
    secretFields: [
      { key: 'moyasar_test_secret_key', label: 'Test Secret Key (sk_test_…)', labelAr: 'المفتاح السري التجريبي (sk_test_…)' },
      { key: 'moyasar_live_secret_key', label: 'Live Secret Key (sk_live_…)', labelAr: 'المفتاح السري المباشر (sk_live_…)' },
      // Moyasar signs nothing: the webhook's only authentication is this
      // shared token echoed in the request body. Without it the webhook
      // cannot be authenticated at all, so the server refuses to act on one.
      { key: 'moyasar_test_webhook_secret_token', label: 'Test Webhook Secret Token', labelAr: 'رمز الويب هوك السري التجريبي' },
      { key: 'moyasar_live_webhook_secret_token', label: 'Live Webhook Secret Token', labelAr: 'رمز الويب هوك السري المباشر' },
    ],
  },
  sms: {
    title: 'SMS / OTP Gateway',
    titleAr: 'بوابة الرسائل النصية / رمز التحقق',
    subtitle: 'Transactional SMS provider — stored only, not activated yet',
    subtitleAr:
      'مزوّد الرسائل النصية التشغيلية — يُحفظ فقط ولم يُفعَّل بعد',
    providerOptions: ['unifonic', 'mobily', 'twilio', 'sandbox'],
    publicFields: [{ key: 'sender_id', label: 'Approved Sender ID', labelAr: 'اسم المرسل المعتمد', type: 'text', placeholder: 'SPICYMEAL' }],
    secretFields: [{ key: 'api_key', label: 'API Key', labelAr: 'مفتاح API' }],
  },
  push: {
    title: 'Push Notifications',
    titleAr: 'الإشعارات الفورية',
    subtitle: 'Expo Push sender (push-dispatch). EAS credentials are configured (iOS APNs + Android FCM V1). Enabling this starts real delivery to opted-in devices on a build that ships the notifications plugin — see docs/OWNER_ACTIONS.md §10',
    subtitleAr:
      'مُرسِل Expo Push (push-dispatch). بيانات اعتماد EAS مضبوطة (APNs لنظام iOS وFCM V1 لنظام Android). تفعيل هذا يبدأ إرسالاً حقيقياً إلى الأجهزة التي وافقت على الإشعارات، في أي إصدار من التطبيق يتضمن إضافة الإشعارات — انظر docs/OWNER_ACTIONS.md §10',
    // Expo is the implemented sender; other options removed until a sender
    // for them exists (a stale 'sandbox' row is normalized to expo by the
    // 20260714090000 migration).
    providerOptions: ['expo'],
    publicFields: [],
    secretFields: [],
  },
  lazywait: {
    title: 'Lazywait POS',
    titleAr: 'كاشير Lazywait',
    subtitle: 'POS order sync — server-side only. Secrets never leave the server.',
    subtitleAr:
      'مزامنة الطلبات مع الكاشير — على الخادم فقط. الأسرار لا تغادر الخادم أبداً.',
    providerOptions: ['lazywait'],
    publicFields: [
      // The production host is the live POS since 2026-12-27 (docs/LAZYWAIT.md,
      // "Which host is live"). The fail-closed guard rejects a blank or malformed
      // URL; it cannot reject a well-formed wrong one, so the suggestion itself
      // has to be right.
      // Pinned by IntegrationCard.test.ts.
      { key: 'base_url', label: 'API Base URL', labelAr: 'عنوان API الأساسي', type: 'text', placeholder: 'https://apiv2.lazywait.com/v1' },
      { key: 'client_id', label: 'Client ID', labelAr: 'معرّف العميل (Client ID)', type: 'text', placeholder: 'vAK1AmUr…' },
    ],
    secretFields: [
      { key: 'api_token', label: 'API Token (lw_live_…)', labelAr: 'رمز API (lw_live_…)' },
      { key: 'webhook_secret', label: 'Webhook Secret', labelAr: 'سر الويب هوك' },
      { key: 'webhook_secret_orders', label: 'Orders Webhook Secret', labelAr: 'سر ويب هوك الطلبات' },
      { key: 'webhook_secret_driver', label: 'Driver App Webhook Secret', labelAr: 'سر ويب هوك تطبيق السواقين' },
    ],
  },
  email: {
    title: 'Email Server (SMTP)',
    titleAr: 'خادم البريد (SMTP)',
    subtitle: 'Transactional email (receipts / notifications) — server-side only. Password never leaves the server.',
    subtitleAr:
      'البريد التشغيلي (الإيصالات / الإشعارات) — على الخادم فقط. كلمة المرور لا تغادر الخادم أبداً.',
    providerOptions: ['smtp'],
    publicFields: [
      { key: 'host', label: 'SMTP Host', labelAr: 'خادم SMTP (Host)', type: 'text', placeholder: 'smtp.example.com' },
      { key: 'port', label: 'SMTP Port', labelAr: 'منفذ SMTP', type: 'text', placeholder: '587' },
      { key: 'secure', label: 'Use TLS/SSL', labelAr: 'استخدام TLS/SSL', type: 'bool' },
      { key: 'username', label: 'SMTP Username', labelAr: 'اسم مستخدم SMTP', type: 'text', placeholder: 'apikey / user@example.com' },
      { key: 'from_email', label: 'From Email', labelAr: 'بريد المُرسِل', type: 'text', placeholder: 'orders@example.com' },
      { key: 'from_name', label: 'From Name', labelAr: 'اسم المُرسِل', type: 'text', placeholder: 'Spicy Meal' },
      { key: 'reply_to', label: 'Reply-To Email (optional)', labelAr: 'بريد الرد (اختياري)', type: 'text', placeholder: 'support@example.com' },
    ],
    secretFields: [
      { key: 'password', label: 'SMTP Password', labelAr: 'كلمة مرور SMTP' },
    ],
  },
  whatsapp: {
    title: 'WhatsApp OTP (Meta Cloud API)',
    titleAr: 'التحقق عبر واتساب (Meta Cloud API)',
    subtitle: 'Customer login + phone verification via WhatsApp — server-side only. Tokens never leave the server.',
    subtitleAr:
      'تسجيل دخول العملاء والتحقق من الجوال عبر واتساب — على الخادم فقط. الرموز لا تغادر الخادم أبداً.',
    providerOptions: ['meta_cloud'],
    publicFields: [
      { key: 'graph_api_version', label: 'Graph API Version', labelAr: 'إصدار Graph API', type: 'text', placeholder: 'v21.0' },
      { key: 'phone_number_id', label: 'Phone Number ID', labelAr: 'معرّف رقم الهاتف (Phone Number ID)', type: 'text', placeholder: '1234567890' },
      { key: 'business_account_id', label: 'Business Account ID (optional)', labelAr: 'معرّف حساب الأعمال (اختياري)', type: 'text', placeholder: 'WABA id' },
      { key: 'otp_template_name_en', label: 'OTP Template Name (EN)', labelAr: 'اسم قالب رمز التحقق (الإنجليزي)', type: 'text', placeholder: 'otp_code_en' },
      { key: 'otp_template_language_en', label: 'OTP Template Language (EN)', labelAr: 'لغة قالب رمز التحقق (الإنجليزي)', type: 'text', placeholder: 'en_US' },
      { key: 'otp_template_name_ar', label: 'OTP Template Name (AR)', labelAr: 'اسم قالب رمز التحقق (العربي)', type: 'text', placeholder: 'otp_code_ar' },
      { key: 'otp_template_language_ar', label: 'OTP Template Language (AR)', labelAr: 'لغة قالب رمز التحقق (العربي)', type: 'text', placeholder: 'ar' },
      { key: 'otp_template_has_copy_button', label: 'Template has copy-code button', labelAr: 'القالب يحتوي زر نسخ الرمز', type: 'bool' },
      { key: 'whatsapp_login_enabled', label: 'Enable WhatsApp customer LOGIN (Send SMS Hook)', labelAr: 'تفعيل تسجيل دخول العملاء عبر واتساب (Send SMS Hook)', type: 'bool' },
      { key: 'otp_default_language', label: 'Login OTP default language (en/ar)', labelAr: 'اللغة الافتراضية لرمز الدخول (en/ar)', type: 'text', placeholder: 'en' },
    ],
    secretFields: [
      { key: 'access_token', label: 'Access Token', labelAr: 'رمز الوصول (Access Token)' },
      { key: 'app_secret', label: 'App Secret (webhook signature)', labelAr: 'سر التطبيق (توقيع الويب هوك)' },
      { key: 'webhook_verify_token', label: 'Webhook Verify Token', labelAr: 'رمز التحقق من الويب هوك' },
      { key: 'send_sms_hook_secret', label: 'Send SMS Hook Secret (v1,whsec_…)', labelAr: 'سر Send SMS Hook (v1,whsec_…)' },
    ],
  },
};

interface Props {
  providerType: DbIntegrationSetting['provider_type'];
  row?: DbIntegrationSetting;
  disabled: boolean; // accountant / non-admin
  onSave: (input: UpsertIntegrationInput) => Promise<DbIntegrationSetting>;
  /**
   * The console's language: the card's labels, its messages and its switch
   * confirmations follow it (F-X14-005). Provider names, field values and
   * placeholders are identifiers and stay as typed.
   */
  isRTL?: boolean;
}

export const IntegrationCard: React.FC<Props> = ({ providerType, row, disabled, onSave, isRTL = false }) => {
  const spec = PROVIDER_SPECS[providerType];
  // The stored row this form was last built from. Its `updated_at` is sent with
  // every save so a form that has fallen behind the row is refused (F-X09-004),
  // and the LIVE-mode confirmation compares against it rather than the prop.
  const [base, setBase] = useState<DbIntegrationSetting | undefined>(row);
  const [enabled, setEnabled] = useState<boolean>(row?.enabled ?? false);
  // Coerce a stale stored provider (e.g. seeded 'sandbox') to a currently-offered
  // option, so a Save persists a usable provider rather than the stale value.
  const [providerName, setProviderName] = useState<string>(() => initialProviderName(row?.provider_name, spec.providerOptions));
  const [pub, setPub] = useState<Record<string, unknown>>(() => ({ ...(row?.public_config ?? {}) }));
  const [secrets, setSecrets] = useState<Record<string, string>>({}); // write-only, cleared after save
  const [hasSecret, setHasSecret] = useState<boolean>(row?.has_secret ?? false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const family = useDsFontClass();
  const t = ADMIN_LOCALES[isRTL ? 'ar' : 'en'];
  const title = isRTL ? spec.titleAr : spec.title;
  const labelOf = (f: { label: string; labelAr: string }) => (isRTL ? f.labelAr : f.label);

  const handleSave = async () => {
    // Explicit confirmation before switching the payment gateway to LIVE (real payments).
    if (providerType === 'payment') {
      const newMode = String((pub.mode as string) ?? '').toLowerCase();
      const oldMode = String(((base?.public_config as Record<string, unknown>)?.mode as string) ?? 'test').toLowerCase();
      if (newMode === 'live' && oldMode !== 'live') {
        const okLive = window.confirm(t.card_live_confirm);
        if (!okLive) return;
      }
    }
    // The POS feed, customer push, WhatsApp sign-in, the payment gateway and
    // alert email are live systems, and a save that flips their switch takes
    // effect at once (audit F-WAD-03-002, F-DELTA-11-001). The payment card
    // also keeps its LIVE-mode prompt above. SMS is left out: nothing on the
    // server reads its row.
    if (
      providerType === 'lazywait' || providerType === 'push' || providerType === 'whatsapp'
      || providerType === 'payment' || providerType === 'email'
    ) {
      const wasEnabled = base?.enabled ?? false;
      const wasLogin = ((base?.public_config as Record<string, unknown> | undefined)?.whatsapp_login_enabled) === true;
      const nowLogin = pub.whatsapp_login_enabled === true;
      const change = {
        enabled: enabled !== wasEnabled ? (enabled ? 'on' : 'off') as 'on' | 'off' : null,
        login: providerType === 'whatsapp' && nowLogin !== wasLogin ? (nowLogin ? 'on' : 'off') as 'on' | 'off' : null,
      };
      if ((change.enabled || change.login) && !window.confirm(integrationSwitchConfirmMessage(providerType, change, isRTL))) return;
    }
    setSaving(true);
    setMsg(null);
    try {
      // Only send secrets the admin actually typed; empty => keep the stored one.
      const typed: Record<string, string> = {};
      for (const [k, v] of Object.entries(secrets) as [string, string][]) {
        if (v.trim() !== '') typed[k] = v;
      }
      const secretConfig = Object.keys(typed).length ? typed : null;
      const saved = await onSave({
        providerType, providerName, enabled, publicConfig: pub, secretConfig,
        expectedUpdatedAt: base?.updated_at ?? null,
      });
      setBase(saved);
      setHasSecret(saved.has_secret);
      setSecrets({}); // clear inputs so secrets stay masked
      setMsg({ ok: true, text: t.card_saved });
    } catch (e) {
      if (e instanceof IntegrationConflictError && e.latest) {
        // Show what is stored now instead of leaving values that are not.
        const latest = e.latest;
        setBase(latest);
        setEnabled(latest.enabled);
        setProviderName(initialProviderName(latest.provider_name, spec.providerOptions));
        setPub({ ...(latest.public_config ?? {}) });
        setHasSecret(latest.has_secret);
      }
      setMsg({ ok: false, text: e instanceof Error ? e.message : t.card_save_failed });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="space-y-4" dir={isRTL ? 'rtl' : 'ltr'}>
      <div className="flex items-start justify-between gap-3 border-b border-con-line pb-3">
        <div className="min-w-0">
          <Text variant="heading" as="h4">{title}</Text>
          <Text variant="caption" tone="tertiary" as="p" className="mt-0.5">
            {isRTL ? spec.subtitleAr : spec.subtitle}
          </Text>
        </div>
        <StatusPill label={enabled ? t.card_enabled : t.card_disabled} tone={enabled ? 'success' : 'neutral'} />
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <label className="flex flex-col gap-2">
          <span className={LABEL}>{t.card_provider}</span>
          <select
            value={providerName}
            disabled={disabled}
            aria-label={isRTL ? `${title} — ${t.card_provider}` : `${title} provider`}
            onChange={(e) => setProviderName(e.target.value)}
            className={`${SELECT} ${family}`}
          >
            {(spec.providerOptions ?? [providerName]).map(o => <option key={o} value={o}>{o}</option>)}
          </select>
        </label>

        {spec.publicFields.map(f => (
          f.type === 'bool' ? (
            <label key={f.key} className="flex flex-col gap-2">
              <span className={LABEL}>{labelOf(f)}</span>
              <select
                value={pub[f.key] ? 'true' : 'false'}
                disabled={disabled}
                aria-label={labelOf(f)}
                onChange={(e) => setPub(p => ({ ...p, [f.key]: e.target.value === 'true' }))}
                className={`${SELECT} ${family}`}
              >
                <option value="true">{t.card_yes}</option>
                <option value="false">{t.card_no}</option>
              </select>
            </label>
          ) : (
            // Mono: every one of these is an identifier, a host, a port or a
            // template name — values an admin copies from a provider console
            // and compares character by character.
            <Field
              key={f.key}
              label={labelOf(f)}
              numeric
              value={(pub[f.key] as string) ?? ''}
              placeholder={f.placeholder}
              disabled={disabled}
              onValueChange={(v) => setPub(p => ({ ...p, [f.key]: v }))}
            />
          )
        ))}
      </div>

      {/* Write-only secrets. These are never read back from the server, so the
          placeholder is the only signal of whether one is already stored. */}
      <div className="grid grid-cols-1 gap-3 rounded-[var(--radius-ds-md)] border border-con-line bg-con-surface-2 p-3 md:grid-cols-2">
        {spec.secretFields.map(f => (
          <div key={f.key} className="space-y-2">
            <span className="flex items-center gap-1">
              <KeyRound className="size-3 shrink-0 text-con-text-2" aria-hidden="true" />
              <Text variant="label" tone="secondary" as="span">{labelOf(f)}</Text>
              {hasSecret && (
                <span className="inline-flex items-center gap-0.5 rounded-full bg-mint-tint px-1.5 py-0.5">
                  <ShieldCheck className="size-2.5 text-mint" aria-hidden="true" />
                  <Text variant="caption" tone="success" as="span">{t.card_configured}</Text>
                </span>
              )}
            </span>
            <input
              type="password"
              autoComplete="new-password"
              value={secrets[f.key] ?? ''}
              disabled={disabled}
              aria-label={labelOf(f)}
              placeholder={hasSecret ? t.card_secret_keep : t.card_secret_unset}
              onChange={(e) => setSecrets(s => ({ ...s, [f.key]: e.target.value }))}
              className="ds-motion min-h-11 w-full rounded-[var(--radius-ds-md)] border border-con-line bg-con-surface px-3 font-ds-num text-[15px] text-con-text transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50"
            />
          </div>
        ))}
        <div className="flex items-start gap-1 md:col-span-2">
          <AlertCircle className="mt-0.5 size-3 shrink-0 text-con-text-3" aria-hidden="true" />
          <Text variant="caption" tone="tertiary" as="p">
            {t.card_secrets_note}
          </Text>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={enabled}
            disabled={disabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="size-4 cursor-pointer accent-ember disabled:opacity-50"
          />
          <Text variant="label" as="span">{t.card_enable}</Text>
        </label>
        <div className="flex items-center gap-2">
          {msg && (
            <Text variant="label" tone={msg.ok ? 'success' : 'danger'} as="span">{msg.text}</Text>
          )}
          <Button
            label={t.card_save}
            onClick={() => { void handleSave(); }}
            disabled={disabled || saving}
            loading={saving}
          />
        </div>
      </div>
    </Card>
  );
};
