/** Post-order survey answers per branch, averages out of 3 (docs/ORDER_FOLLOW_UPS.md). */
import React, { useEffect, useState } from 'react';

import { Card } from '../../../../design-system/ui/Card';
import { formatCount } from '../../../../design-system/generated/money';
import { Text } from '../../../../design-system/ui/Text';
import { isMissingFunctionError, orderSurveys, type OrderSurveySummaryRow } from '../../../../lib/api';
import type { Branch } from '../../../../types';
import type { StatsLang } from './statsCopy';

export function SurveyResultsCard({ branches, lang }: { branches: Branch[]; lang: StatsLang }) {
  const [rows, setRows] = useState<OrderSurveySummaryRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    orderSurveys
      .summary()
      .then((r) => {
        if (alive) setRows(r);
      })
      // Before 20261222120000 is applied there is no survey, so no card either.
      .catch((e) => {
        if (alive && !isMissingFunctionError(e)) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const label = (en: string, ar: string) => (lang === 'ar' ? ar : en);
  if (!rows && !failed) return null;

  const name = (id: string | null) => {
    const b = branches.find((x) => x.id === id);
    return b ? label(b.nameEn, b.nameAr) : label('Deleted branch', 'فرع محذوف');
  };
  const head = [
    label('Branch', 'الفرع'),
    label('Answers', 'الإجابات'),
    label('Food', 'الأكل'),
    label('Speed', 'السرعة'),
    label('Staff', 'تعامل الموظفين'),
  ];

  return (
    <Card>
      <Text variant="heading" as="h3">
        {label('Customer survey', 'استبيان العملاء')}
      </Text>
      <Text variant="caption" tone="tertiary" as="p">
        {label(
          'Average out of 3. Sent after a customer’s second order.',
          'المتوسط من 3. يُرسل بعد ثاني طلب للعميل.',
        )}
      </Text>
      {failed ? (
        <Text variant="caption" tone="danger" as="p" className="mt-3">
          {label('Could not load the survey answers.', 'تعذّر تحميل إجابات الاستبيان.')}
        </Text>
      ) : rows && rows.length > 0 ? (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-con-line">
                {head.map((h) => (
                  <th key={h} scope="col" className="px-3 py-2 text-start">
                    <Text variant="caption" tone="tertiary" as="span">
                      {h}
                    </Text>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.branch_id ?? 'none'} className="border-b border-con-line last:border-0">
                  <td className="px-3 py-2">
                    <Text variant="body" as="span">
                      {name(r.branch_id)}
                    </Text>
                  </td>
                  {[formatCount(r.responses), r.food, r.speed, r.service].map((v, i) => (
                    <td key={head[i + 1]} className="px-3 py-2">
                      <Text variant="body" numeric as="span">
                        {v}
                      </Text>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Text variant="caption" tone="secondary" as="p" className="mt-3">
          {label('No answers yet.', 'لا توجد إجابات بعد.')}
        </Text>
      )}
    </Card>
  );
}
