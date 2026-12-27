/**
 * The order receipt — the only place an operator changes an order's status.
 *
 * PRESENTATION plus one control. The status <select> reports a chosen status
 * upward; every decision about whether that status is reachable
 * (`canTransitionOrder`), whether the caller may make it (accountants are
 * view-only, also enforced by RLS) and whether it needs a payment confirmation
 * first stays in the panel. The options are DISABLED rather than hidden so an
 * operator can see the whole lifecycle and where this order sits in it.
 *
 * The POS section is visibility only. Nothing is synced, resent, resolved or
 * refunded from here, and the two amber notes — delivery schema unconfirmed,
 * branch not mapped — explain WHY an order is not going to the POS, which is
 * the question staff actually ask when a ticket does not print.
 */
import React from 'react';
import { AlertTriangle, MapPin } from 'lucide-react';

import { canTransitionOrder } from '../../../../context/AppContext';
import { Button } from '../../../../design-system/ui/Button';
import { Card } from '../../../../design-system/ui/Card';
import { StatusPill } from '../../../../design-system/ui/StatusPill';
import { Text } from '../../../../design-system/ui/Text';
import { useDsFontClass } from '../../../../design-system/ui/useDsLang';
import { orderDisplayNumber } from '../../../../lib/mappers';
import { mapsUrlFor } from '../../../../lib/maps';
import { paymentDisplayState } from '../../../../lib/payment';
import { orderLineLabel } from '../../../../types';
import type { Branch, Order, OrderStatus } from '../../../../types';
import { getVATBreakdown } from '../../../../utils/calculations';
import { Price } from '../../../Price';
import { ModalShell } from '../shared/ModalShell';
import { DetailRow } from './DetailRow';
import { PaymentDetails } from './PaymentDetails';
import { paymentTone, syncStateOf, syncTone } from './ordersView';
import { cancelOrderConfirmMessage } from '../../../../lib/confirmCopy';

/**
 * The saved address as one line. A customer who types the same text as the
 * address name and its description gets it once, not "X • X".
 */
export function addressLine(label: string | null | undefined, description: string | null | undefined): string {
  const parts = [label, description].map((p) => (p ?? '').trim()).filter(Boolean);
  return parts.filter((p, i) => parts.indexOf(p) === i).join(' • ');
}

// Cancellation is deliberately NOT one of the normal select choices. It has
// financial side effects (loyalty/coupon compensation) and deserves a distinct,
// destructive confirmation instead of being one stray select movement away.
// labelAr reuses the status words of confirmCopy's STATUS_LABEL (F-X14-006).
const STATUS_OPTIONS: Array<{
  value: Exclude<OrderStatus, 'cancelled'>;
  label: string;
  labelAr: string;
}> = [
  { value: 'received', label: 'Received', labelAr: 'تم الاستلام' },
  { value: 'preparing', label: 'Preparing', labelAr: 'قيد التحضير' },
  { value: 'ready', label: 'Ready (POS Buzzer)', labelAr: 'جاهز (جرس الكاشير)' },
  { value: 'out_for_delivery', label: 'Out for Delivery', labelAr: 'خرج للتوصيل' },
  { value: 'delivered', label: 'Delivered', labelAr: 'تم التسليم' },
];

export function OrderReceiptModal({
  order,
  branches,
  isRTL,
  adminLang,
  isAccountant,
  vatPercentage,
  methodLabelText,
  paymentBadgeText,
  paymentWarning,
  phoneLabel,
  onStatusChange,
  onClose,
}: {
  order: Order;
  branches: Branch[];
  isRTL: boolean;
  adminLang: 'en' | 'ar';
  isAccountant: boolean;
  vatPercentage: number;
  methodLabelText: (o: Order) => string;
  paymentBadgeText: (o: Order) => string;
  paymentWarning: (o: Order) => string | null;
  phoneLabel: (phone: string | undefined) => string;
  onStatusChange: (id: string, status: OrderStatus) => void;
  onClose: () => void;
}) {
  const family = useDsFontClass();
  const d = orderDisplayNumber(order);
  const warning = paymentWarning(order);
  const paymentState = paymentDisplayState(order);
  const sync = syncStateOf(order);
  const branchMapped = !!branches.find((b) => b.id === order.branchId)?.lazywaitBranchId;
  const hasPhone = !!(order.customerPhone && order.customerPhone.trim());
  // null when the stored coordinates are unusable, which is what suppresses the
  // link rather than rendering one that points nowhere useful.
  const mapsUrl = order.address ? mapsUrlFor(order.address.lat, order.address.lng) : null;
  // Production rows persist vat_amount at order creation. The fallback keeps old
  // demo/test objects readable, but live historical receipts never depend on the
  // current VAT setting once vatAmount is present.
  const vatAmount = order.vatAmount ?? getVATBreakdown(order.total, vatPercentage).vatAmount;

  const cancelOrder = () => {
    if (isAccountant || !canTransitionOrder(order.status, 'cancelled')) return;
    const confirmed = window.confirm(cancelOrderConfirmMessage(order, isRTL));
    if (confirmed) onStatusChange(order.id, 'cancelled');
  };

  return (
    // Shares ModalShell with AdminModal for the focus trap, Escape, focus
    // restoration and page-inert behaviour, but keeps its own two-line header:
    // the title here is an order number plus a POS reference, not a string.
    <ModalShell
      label={isRTL ? 'تفاصيل الطلب' : 'Order receipt'}
      isRTL={isRTL}
      onClose={onClose}
      className="print-area w-full max-w-md overflow-hidden rounded-[var(--radius-ds-lg)] border border-con-line bg-con-surface"
    >
      <>
        <div className="flex items-center justify-between gap-2 border-b border-con-line px-5 py-4">
          <div className="min-w-0">
            <Text variant="caption" tone="tertiary" as="p">
              {isRTL ? 'تعديل حالة الكاشير الموحدة' : 'Live POS Status Controller'}
            </Text>
            <Text variant="heading" tone="ember" numeric as="p">
              {d.primary}
              {d.secondary && (
                <Text variant="caption" tone="tertiary" numeric as="span" className="ms-1">
                  · {d.secondary}
                </Text>
              )}
            </Text>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isRTL ? 'إغلاق' : 'Close'}
            className="print-hide ds-motion inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-con-line bg-con-surface-2 transition-colors duration-150 hover:bg-con-surface focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            <Text variant="label" tone="secondary" as="span">✕</Text>
          </button>
        </div>

        <div className="max-h-[480px] space-y-4 overflow-y-auto p-5">
          {warning && (
            <div
              className={[
                'flex items-center gap-2 rounded-[var(--radius-ds-md)] border-s-4 px-3 py-2.5',
                paymentState === 'cash_required'
                  ? 'bg-info-tint border-s-sky'
                  : 'bg-warn-tint border-s-warn',
              ].join(' ')}
            >
              <AlertTriangle
                className={`size-4 shrink-0 ${paymentState === 'cash_required' ? 'text-sky' : 'text-amber-ink'}`}
                aria-hidden="true"
              />
              <Text
                variant="label"
                tone={paymentState === 'cash_required' ? 'info' : 'warning'}
                as="p"
              >
                {warning}
              </Text>
            </div>
          )}

          <div className="space-y-2 rounded-[var(--radius-ds-md)] border border-con-line bg-con-surface-2 p-3">
            <Text variant="caption" tone="tertiary" as="p">
              {isRTL ? 'تعديل حالة الطلب الحالية:' : 'SET REALTIME ORDER STATUS:'}
            </Text>
            <Text variant="label" as="p" className="print-only">
              {order.status === 'cancelled'
                ? (isRTL ? 'ملغي' : 'Cancelled')
                : (() => {
                  const o = STATUS_OPTIONS.find((s) => s.value === order.status);
                  return o ? (isRTL ? o.labelAr : o.label) : order.status;
                })()}
            </Text>
            <select
              disabled={isAccountant || order.status === 'cancelled'}
              value={order.status}
              onChange={(e) => onStatusChange(order.id, e.target.value as OrderStatus)}
              aria-label={isRTL ? 'حالة الطلب' : 'Order status'}
              className={`print-hide ds-motion min-h-11 w-full rounded-[var(--radius-ds-md)] border border-con-line bg-con-surface px-3 text-[15px] text-con-text transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 ${family}`}
            >
              {order.status === 'cancelled' && <option value="cancelled">{isRTL ? 'ملغي' : 'Cancelled'}</option>}
              {STATUS_OPTIONS.map((o) => (
                <option
                  key={o.value}
                  value={o.value}
                  disabled={!canTransitionOrder(order.status, o.value)}
                >
                  {isRTL ? o.labelAr : o.label}
                </option>
              ))}
            </select>
            {!isAccountant && canTransitionOrder(order.status, 'cancelled') && (
              <Button
                label={isRTL ? 'إلغاء الطلب' : 'Cancel order'}
                onClick={cancelOrder}
                variant="danger"
                className="print-hide w-full"
              />
            )}
          </div>

          <div className="space-y-2 rounded-[var(--radius-ds-md)] border border-con-line bg-con-surface-2 p-3">
            <DetailRow label={isRTL ? 'العميل' : 'Customer'}>
              <Text variant="label" as="span">{order.customerName}</Text>
            </DetailRow>
            <DetailRow label={isRTL ? 'رقم الجوال' : 'Phone'}>
              <Text variant="label" tone={hasPhone ? 'primary' : 'warning'} numeric={hasPhone} as="span">
                {phoneLabel(order.customerPhone)}
              </Text>
            </DetailRow>
            {order.address && (
              <div className="border-t border-con-line pt-2">
                <Text variant="caption" tone="tertiary" as="p">
                  {isRTL ? 'العنوان الوطني المختصر:' : 'Delivery Short Address:'}
                </Text>
                <Text variant="label" as="p" className="mt-1">
                  {addressLine(order.address.label, order.address.description)}
                </Text>
                <Text variant="label" tone="ember" numeric as="p">
                  {order.address.nationalShortAddress}
                </Text>
                {mapsUrl && (
                  <a
                    href={mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex min-h-9 items-center gap-1 text-ember underline"
                  >
                    <MapPin className="size-4 shrink-0" aria-hidden="true" />
                    <Text variant="label" tone="ember" as="span">
                      {isRTL ? 'افتح في الخرائط' : 'Open in Maps'}
                    </Text>
                  </a>
                )}
              </div>
            )}
          </div>

          {order.notes && (
            <Card tone="warning" className="px-3 py-2">
              <Text variant="caption" tone="tertiary" as="p">
                {isRTL ? 'ملاحظة العميل:' : 'Customer note:'}
              </Text>
              <Text variant="label" as="p" className="mt-0.5 whitespace-pre-wrap break-words">
                {order.notes}
              </Text>
            </Card>
          )}

          <div className="space-y-2">
            <Text variant="caption" tone="tertiary" as="p">
              {isRTL ? ':الأصناف المطلوبة' : 'Ordered Items:'}
            </Text>
            {order.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-[var(--radius-ds-md)] border border-con-line bg-con-surface px-3 py-2"
              >
                <div className="min-w-0">
                  <Text variant="label" as="p">
                    <span className="num">{item.quantity}x</span>{' '}
                    {orderLineLabel(item, isRTL)}
                  </Text>
                  {item.selectedModifiers.length > 0 && (
                    <Text variant="caption" tone="tertiary" as="p" className="mt-0.5">
                      + {item.selectedModifiers.map((m) => (isRTL ? m.nameAr : m.nameEn)).join(', ')}
                    </Text>
                  )}
                  {/* The customer's instruction for this line. Deliberately NOT
                      tone="tertiary" like the modifiers: a modifier is what they
                      ordered, this is something the kitchen has to DO, and it
                      must not read as more of the same grey list. */}
                  {item.note && (
                    <Text variant="caption" tone="danger" as="p" className="mt-0.5">
                      {item.note}
                    </Text>
                  )}
                </div>
                <Text variant="label" as="span">
                  <Price amount={item.price * item.quantity} lang={adminLang} />
                </Text>
              </div>
            ))}
          </div>

          <div className="space-y-1 border-t border-con-line pt-3">
            <DetailRow label={isRTL ? 'المجموع الفرعي' : 'Subtotal'}>
              <Text variant="body" tone="secondary" as="span">
                <Price amount={order.subtotal} lang={adminLang} />
              </Text>
            </DetailRow>
            {order.deliveryFee > 0 && (
              <DetailRow label={isRTL ? 'رسوم التوصيل' : 'Delivery Fee'}>
                <Text variant="body" tone="secondary" as="span">
                  <Price amount={order.deliveryFee} prefix="+" lang={adminLang} />
                </Text>
              </DetailRow>
            )}
            {(order.discountAmount ?? 0) > 0 && (
              <DetailRow label={isRTL ? 'خصم القسيمة' : 'Coupon Discount'}>
                <Text variant="body" tone="success" as="span">
                  <Price amount={order.discountAmount ?? 0} prefix="−" lang={adminLang} />
                </Text>
              </DetailRow>
            )}
            {(order.loyaltyDiscountAmount ?? 0) > 0 && (
              <DetailRow label={isRTL ? 'خصم نقاط الولاء' : 'Loyalty Discount'}>
                <Text variant="body" tone="info" as="span">
                  <Price amount={order.loyaltyDiscountAmount ?? 0} prefix="−" lang={adminLang} />
                </Text>
              </DetailRow>
            )}
            <div className="flex items-center justify-between gap-2 border-t border-con-line pt-1">
              <Text variant="label" as="span">
                {isRTL ? 'الإجمالي (شامل ضريبة القيمة المضافة)' : 'Grand Total (VAT Inclusive)'}
              </Text>
              <Text variant="title" as="span"><Price amount={order.total} lang={adminLang} /></Text>
            </div>
          </div>

          <div className="rounded-[var(--radius-ds-md)] bg-con-surface-2 p-3">
            <DetailRow label={isRTL ? 'مكوّن ضريبة القيمة المضافة وقت إنشاء الطلب' : 'VAT component recorded at order time'}>
              <Text variant="caption" tone="secondary" as="span">
                <Price amount={vatAmount} lang={adminLang} />
              </Text>
            </DetailRow>
          </div>

          <div className="space-y-2 rounded-[var(--radius-ds-md)] bg-con-surface-2 p-3">
            <DetailRow label={isRTL ? 'طريقة الدفع' : 'Payment method'}>
              <Text variant="label" tone="secondary" as="span">{methodLabelText(order)}</Text>
            </DetailRow>
            <DetailRow label={isRTL ? 'حالة الدفع' : 'Payment status'}>
              <StatusPill label={paymentBadgeText(order)} tone={paymentTone(paymentState)} />
            </DetailRow>
          </div>

          <PaymentDetails order={order} isAccountant={isAccountant} isRTL={isRTL} />

          <div className="space-y-2 rounded-[var(--radius-ds-md)] bg-con-surface-2 p-3">
            <DetailRow label={isRTL ? 'حالة المزامنة مع الكاشير' : 'POS sync status'}>
              <StatusPill label={sync} tone={syncTone(sync)} />
            </DetailRow>
            {order.syncBlockedReason && (
              <DetailRow label={isRTL ? 'السبب' : 'Reason'}>
                <Text variant="label" tone="danger" as="span">{order.syncBlockedReason}</Text>
              </DetailRow>
            )}
            {order.syncBlockedReason === 'delivery_schema_unconfirmed' && (
              <div className="flex items-start gap-1.5 border-t border-con-line pt-2">
                <AlertTriangle className="mt-0.5 size-3 shrink-0 text-amber-ink" aria-hidden="true" />
                <Text variant="caption" tone="warning" as="span">
                  {isRTL
                    ? 'مزامنة طلبات التوصيل مع Lazywait موقوفة بانتظار تأكيد صيغة طلب التوصيل من Lazywait.'
                    : 'Delivery Lazywait sync is blocked pending Lazywait delivery payload confirmation.'}
                </Text>
              </div>
            )}
            {!branchMapped && (
              <div className="flex items-start gap-1.5 border-t border-con-line pt-2">
                <AlertTriangle className="mt-0.5 size-3 shrink-0 text-amber-ink" aria-hidden="true" />
                <Text variant="caption" tone="warning" as="span">
                  {isRTL
                    ? 'غير مؤهل لمزامنة Lazywait: الفرع غير مربوط.'
                    : 'Not eligible for Lazywait sync: branch is not mapped.'}
                </Text>
              </div>
            )}
          </div>
        </div>
      </>
    </ModalShell>
  );
}
