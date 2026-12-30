import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

import { useApp } from '../../context/AppContext';
import { Card } from '../../design-system/ui/Card';
import { Text } from '../../design-system/ui/Text';
import { Price } from '../Price';
import type { ModifierGroup, Product } from '../../types';

/**
 * Which options start ticked in the app, chosen for each product.
 *
 * Free options only: a ticked priced option would be a charge the customer did
 * not choose. The app applies the same rule, so an option that gains a price in
 * Lazywait stops starting ticked by itself.
 */
export const DefaultOptionsSection: React.FC = () => {
  const { modifierGroups, products, categories, currentUser, adminLang, setDefaultOptions } = useApp();
  const isRTL = adminLang === 'ar';
  const readOnly = currentUser.role === 'accountant';
  const [saving, setSaving] = useState(false);
  const nameOf = (x: { nameEn: string; nameAr: string }) => (isRTL ? x.nameAr : x.nameEn);

  /** The ids in force for one group: chosen, still in the group, and free. */
  const chosen = (p: Product, g: ModifierGroup) =>
    g.modifiers.filter((m) => m.price === 0 && p.defaultModifierIds?.includes(m.id));

  const rank = new Map(categories.map((c) => [c.id, c.sortOrder ?? 0]));
  const rows = products
    .filter((p) => p.isActive)
    .map((p) => ({
      product: p,
      // A group with nothing free in it has nothing to choose here.
      groups: modifierGroups.filter(
        (g) => p.modifierGroupIds.includes(g.id) && g.modifiers.some((m) => m.price === 0),
      ),
    }))
    .filter((r) => r.groups.length > 0)
    .sort(
      (a, b) =>
        (rank.get(a.product.categoryId) ?? 0) - (rank.get(b.product.categoryId) ?? 0) ||
        (a.product.sortOrder ?? 0) - (b.product.sortOrder ?? 0),
    );

  const toggle = async (p: Product, g: ModifierGroup, id: string) => {
    if (saving) return;
    const now = chosen(p, g).map((m) => m.id);
    const next = now.includes(id)
      ? now.filter((x) => x !== id)
      : // One choice only: the new one replaces the old one, as in the app.
        g.maxSelection === 1
        ? [id]
        : [...now, id];
    setSaving(true);
    try {
      await setDefaultOptions(p.id, g.id, next);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <Text variant="heading" as="h3">
          {isRTL ? 'الخيارات المفعّلة تلقائيًا' : 'Options that start ticked'}
        </Text>
        <Text variant="body" tone="secondary" as="p">
          {isRTL
            ? 'افتح الصنف واختر ما يظهر مفعّلًا للزبون. يقدر الزبون يلغيه. للخيارات المجانية فقط.'
            : 'Open a product and choose what is already ticked for the customer, who can untick it. Free options only.'}
        </Text>
      </div>

      {rows.length === 0 ? (
        <Text variant="body" tone="secondary" as="p">
          {isRTL ? 'لا توجد أصناف لها خيارات مجانية.' : 'No product has free options.'}
        </Text>
      ) : (
        <Card flush className="max-w-xl overflow-hidden">
          {rows.map(({ product, groups }) => {
            const on = groups.flatMap((g) => chosen(product, g));
            return (
              <details key={product.id} className="group border-t border-con-line first:border-t-0">
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 px-4 py-2 hover:bg-con-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2">
                  <Text variant="label" as="span">
                    {nameOf(product)}
                  </Text>
                  <Text
                    variant="caption"
                    tone={on.length > 0 ? 'secondary' : 'tertiary'}
                    as="span"
                    className="flex-1 text-end"
                  >
                    {on.length > 0
                      ? on.map(nameOf).join(isRTL ? '، ' : ', ')
                      : isRTL
                        ? 'لا شيء مفعّل'
                        : 'Nothing ticked'}
                  </Text>
                  <ChevronDown
                    className="ds-motion size-4 text-con-text-2 transition-transform duration-150 group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                {groups.map((g) => {
                  const ids = chosen(product, g).map((m) => m.id);
                  // A group that allows N choices cannot start with more than N.
                  const full = g.maxSelection > 1 && ids.length >= g.maxSelection;
                  return (
                    <fieldset key={g.id} className="border-t border-con-line px-4 py-2">
                      <legend className="sr-only">{nameOf(g)}</legend>
                      <Text variant="caption" tone="tertiary" as="p">
                        {nameOf(g)}
                      </Text>
                      {g.modifiers.map((m) => {
                        const paid = m.price > 0;
                        const checked = ids.includes(m.id);
                        return (
                          <label key={m.id} className="flex min-h-11 items-center gap-3">
                            <input
                              type="checkbox"
                              className="size-4 accent-ember"
                              checked={checked}
                              disabled={readOnly || saving || paid || (full && !checked)}
                              onChange={() => {
                                void toggle(product, g, m.id);
                              }}
                            />
                            <Text
                              variant="body"
                              tone={paid ? 'tertiary' : 'primary'}
                              as="span"
                              className="flex-1"
                            >
                              {nameOf(m)}
                            </Text>
                            {paid && (
                              <Text variant="caption" tone="tertiary" as="span">
                                <Price amount={m.price} lang={adminLang} />
                              </Text>
                            )}
                          </label>
                        );
                      })}
                    </fieldset>
                  );
                })}
              </details>
            );
          })}
        </Card>
      )}
    </div>
  );
};
