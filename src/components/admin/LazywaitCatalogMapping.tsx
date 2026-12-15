import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, Circle, DownloadCloud, Loader2, X } from 'lucide-react';

import {
  catalog, lazywaitCatalog,
  DbBranch, DbCategory, DbProduct, DbModifierGroup, DbModifier,
  DbLazywaitCatalogItem, LazywaitMappingStatus, LazywaitPullResult, LazywaitImportResult,
  LazywaitCatalogEntity, LazywaitMappingEntity, LazywaitPriceRef,
} from '../../lib/api';
import { suggestBestMatch, MatchLevel } from '../../lib/lazywaitMatch';
import { ADMIN_LOCALES, type AdminLocale } from './adminLocales';
import { exactTime } from './view/adminTime';
import { Button } from '../../design-system/ui/Button';
import { Card } from '../../design-system/ui/Card';
import { Notice } from '../../design-system/ui/Notice';
import { StatusPill, type PillTone } from '../../design-system/ui/StatusPill';
import { Text } from '../../design-system/ui/Text';
import { useDsFontClass } from '../../design-system/ui/useDsLang';

/**
 * Admin catalog mapping: pull the Lazywait catalog server-side, review suggested
 * matches (by normalized Arabic/English/Turkish name), and CONFIRM ID mappings
 * onto local records — never overwriting local names/prices, never exposing a
 * secret. Accountants (disabled) can view status but not edit.
 *
 * Restyled, and the footer copy rewritten to what the worker now sends. Every
 * call, argument and confirmation prompt is the one that was here before: `pull()`, `importToApp()`,
 * `setMapping(entity, id, lazywaitId, priceRef)` with its price-selection
 * fallback to `prices[0]`, and `clearMapping(entity, id)`. The Lazywait
 * integration itself is untouched.
 *
 * Copy is in the console's language (F-X14-005), from ADMIN_LOCALES. Names and
 * ids from Lazywait and from the menu are shown as stored.
 */
const ENTITIES: {
  key: LazywaitMappingEntity;
  catalogType: LazywaitCatalogEntity;
  label: keyof AdminLocale;
}[] = [
  { key: 'branch', catalogType: 'branch', label: 'lwm_ent_branch' },
  { key: 'category', catalogType: 'category', label: 'lwm_ent_category' },
  { key: 'product', catalogType: 'item', label: 'lwm_ent_product' },
  { key: 'modifier_group', catalogType: 'addon_group', label: 'lwm_ent_modifier_group' },
  { key: 'modifier', catalogType: 'addon', label: 'lwm_ent_modifier' },
];

const LEVEL_LABEL: Record<MatchLevel, keyof AdminLocale> = {
  high: 'lwm_level_high',
  medium: 'lwm_level_medium',
  low: 'lwm_level_low',
  none: 'lwm_level_none',
};

/**
 * Match confidence → pill tone.
 *
 * `low` and `medium` deliberately share the warning tone: both mean "a human
 * must look at this", and splitting them into two colours invited an operator
 * to treat `medium` as good enough to confirm blind.
 */
const LEVEL_TONE: Record<MatchLevel, PillTone> = {
  high: 'success',
  medium: 'warning',
  low: 'warning',
  none: 'neutral',
};

const SELECT = [
  'ds-motion min-h-9 w-full max-w-[220px] rounded-[var(--radius-ds-md)] border border-con-line',
  'bg-con-surface px-2 text-[13px] text-con-text transition-colors duration-150',
  'focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50',
].join(' ');

const TH = 'py-1 pe-2 text-start';
const TD = 'py-1.5 pe-2 align-top';

interface LocalRow { id: string; nameEn: string; nameAr: string; currentId: string | null; product?: DbProduct }

function catalogLabel(c: DbLazywaitCatalogItem, t: AdminLocale): string {
  return `${c.name_en || c.name_ar || c.name_other || t.lwm_unnamed} — ${c.lazywait_id}`;
}

/** Fills `{name}` placeholders in a locale string. */
function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (all, key: string) =>
    key in values ? String(values[key]) : all);
}

export const LazywaitCatalogMapping: React.FC<{ disabled: boolean; lang?: 'en' | 'ar' }> = ({
  disabled,
  lang = 'en',
}) => {
  const t = ADMIN_LOCALES[lang];
  const [branches, setBranches] = useState<DbBranch[]>([]);
  const [categories, setCategories] = useState<DbCategory[]>([]);
  const [products, setProducts] = useState<DbProduct[]>([]);
  const [groups, setGroups] = useState<DbModifierGroup[]>([]);
  const [modifiers, setModifiers] = useState<DbModifier[]>([]);
  const [items, setItems] = useState<DbLazywaitCatalogItem[]>([]);
  const [status, setStatus] = useState<LazywaitMappingStatus | null>(null);

  const [tab, setTab] = useState<LazywaitMappingEntity>('branch');
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [chosenPrice, setChosenPrice] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [pulling, setPulling] = useState(false);
  const [importing, setImporting] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [pull, setPull] = useState<LazywaitPullResult | null>(null);

  const family = useDsFontClass();

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [b, c, p, g, m, it, st] = await Promise.all([
        catalog.branches(), catalog.categories(), catalog.products(),
        catalog.modifierGroups(), catalog.modifiers(),
        lazywaitCatalog.items(), lazywaitCatalog.status(),
      ]);
      setBranches(b); setCategories(c); setProducts(p); setGroups(g); setModifiers(m);
      setItems(it); setStatus(st);
    } catch (e) {
      setError(e instanceof Error ? e.message : t.lwm_load_failed);
    } finally {
      setLoading(false);
    }
  }, [t]);
  useEffect(() => { load(); }, [load]);

  const runPull = async () => {
    setPulling(true); setError(null); setMsg(null); setPull(null);
    try {
      const res = await lazywaitCatalog.pull();
      setPull(res);
      const total = Object.values(res.counts).reduce((a, n) => a + n, 0);
      if (res.status === 'error') setError(t.lwm_pull_error);
      else setMsg(fill(res.status === 'partial' ? t.lwm_pulled_partial : t.lwm_pulled, { n: total }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.lwm_pull_failed);
    } finally {
      setPulling(false);
    }
  };

  const runImport = async () => {
    if (!window.confirm(t.lwm_import_confirm)) return;
    setImporting(true); setError(null); setMsg(null);
    try {
      const r: LazywaitImportResult = await lazywaitCatalog.importToApp();
      const hidden = (n: number) => (n ? fill(t.lwm_imported_hidden, { n }) : '');
      setMsg(fill(t.lwm_imported, {
        products: fill(t.lwm_imported_products, { created: r.products.created, updated: r.products.updated }) + hidden(r.products.deactivated),
        categories: fill(t.lwm_imported_categories, {
          created: r.categories.created, updated: r.categories.updated,
        }) + hidden(r.categories.deactivated),
      }));
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.lwm_import_failed);
    } finally {
      setImporting(false);
    }
  };

  const candidatesByType = useMemo(() => {
    const map: Record<string, DbLazywaitCatalogItem[]> = {};
    for (const it of items) (map[it.entity_type] ??= []).push(it);
    return map;
  }, [items]);

  const localRows = (entity: LazywaitMappingEntity): LocalRow[] => {
    switch (entity) {
      case 'branch': return branches.map((b) => ({ id: b.id, nameEn: b.name_en, nameAr: b.name_ar, currentId: b.lazywait_branch_id ?? null }));
      case 'category': return categories.map((c) => ({ id: c.id, nameEn: c.name_en, nameAr: c.name_ar, currentId: c.lazywait_category_id ?? null }));
      case 'product': return products.map((p) => ({ id: p.id, nameEn: p.name_en, nameAr: p.name_ar, currentId: p.lazywait_item_id ?? null, product: p }));
      case 'modifier_group': return groups.map((g) => ({ id: g.id, nameEn: g.name_en, nameAr: g.name_ar, currentId: g.lazywait_group_id ?? null }));
      case 'modifier': return modifiers.map((m) => ({ id: m.id, nameEn: m.name_en, nameAr: m.name_ar, currentId: m.lazywait_addon_id ?? null }));
    }
  };

  const confirm = async (entity: LazywaitMappingEntity, row: LocalRow, lwId: string, cands: DbLazywaitCatalogItem[]) => {
    if (!lwId) return;
    setBusy(row.id); setError(null); setMsg(null);
    try {
      let priceRef: LazywaitPriceRef | null = null;
      if (entity === 'product') {
        const cand = cands.find((c) => c.lazywait_id === lwId);
        const prices = cand?.prices ?? [];
        if (prices.length) {
          const pick = chosenPrice[row.id];
          priceRef = prices.find((pr) => pr.price_id === pick) ?? prices[0];
        }
      }
      await lazywaitCatalog.setMapping(entity, row.id, lwId, priceRef);
      setMsg(t.lwm_confirmed);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.lwm_confirm_failed);
    } finally {
      setBusy(null);
    }
  };

  const clear = async (entity: LazywaitMappingEntity, row: LocalRow) => {
    setBusy(row.id); setError(null); setMsg(null);
    try {
      await lazywaitCatalog.clearMapping(entity, row.id);
      setMsg(t.lwm_cleared);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : t.lwm_clear_failed);
    } finally {
      setBusy(null);
    }
  };

  const active = ENTITIES.find((e) => e.key === tab)!;
  const cands = candidatesByType[active.catalogType] ?? [];
  const rows = localRows(tab);

  const readinessItems = status ? [
    { ok: status.readiness.secrets, label: t.lwm_ready_secrets },
    { ok: status.readiness.branch_mapped, label: t.lwm_ready_branch },
    { ok: status.readiness.active_products_mapped, label: t.lwm_ready_products },
    { ok: status.readiness.no_blocked_orders, label: t.lwm_ready_blocked },
  ] : [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <Text variant="label" tone="secondary" as="p">{t.lwm_title}</Text>
          <Text variant="caption" tone="tertiary" numeric as="p" className="mt-0.5">
            {status?.last_pull_at
              ? fill(t.lwm_last_pull, { time: exactTime(status.last_pull_at, lang) })
              : t.lwm_not_pulled}
          </Text>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            label={t.lwm_pull_btn}
            onClick={() => { void runPull(); }}
            disabled={disabled || pulling || importing || loading}
            loading={pulling}
            variant="secondary"
            leading={<DownloadCloud className="size-3.5" aria-hidden="true" />}
          />
          {/* Import is the destructive one — it rewrites the app menu from
              Lazywait and hides local items — so it carries the primary weight
              and its own typed confirmation. */}
          <Button
            label={t.lwm_import_btn}
            onClick={() => { void runImport(); }}
            disabled={disabled || importing || pulling || loading || items.length === 0}
            loading={importing}
            leading={<Check className="size-3.5" aria-hidden="true" />}
          />
        </div>
      </div>

      {error && <Notice title={error} tone="blocking" />}
      {msg && <Notice title={msg} tone="success" />}
      {pull && pull.errors.length > 0 && (
        <div className="space-y-0.5 rounded-[var(--radius-ds-md)] border border-warn-line bg-warn-tint p-2">
          {pull.errors.map((e, i) => (
            <Text key={i} variant="caption" tone="warning" as="p">⚠ {e.endpoint}: {e.message}</Text>
          ))}
        </div>
      )}

      {status && (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          <Card className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Text variant="caption" tone="secondary" as="span">{t.lwm_readiness}</Text>
              <StatusPill
                label={status.readiness.ready ? t.lwm_ready : t.lwm_not_ready}
                tone={status.readiness.ready ? 'success' : 'warning'}
              />
            </div>
            {readinessItems.map((r, i) => (
              <div key={i} className="flex items-center gap-1.5">
                {r.ok
                  ? <CheckCircle2 className="size-3 shrink-0 text-mint" aria-hidden="true" />
                  : <Circle className="size-3 shrink-0 text-con-text-3" aria-hidden="true" />}
                <Text variant="caption" tone="secondary" as="span">{r.label}</Text>
              </div>
            ))}
          </Card>

          <Card className="space-y-1.5">
            <Text variant="caption" tone="secondary" as="p">{t.lwm_status}</Text>
            <div className="grid grid-cols-2 gap-x-3 gap-y-1">
              <SummaryRow label={t.lwm_ent_branch} c={status.branches} />
              <SummaryRow label={t.lwm_ent_category} c={status.categories} />
              <SummaryRow label={t.lwm_ent_product} c={status.products} />
              <SummaryRow label={t.lwm_ent_modifier_group} c={status.modifier_groups} />
              <SummaryRow label={t.lwm_ent_modifier} c={status.modifiers} />
              <div className="flex justify-between gap-2">
                <Text variant="caption" tone="secondary" as="span">{t.lwm_blocked_orders}</Text>
                <Text variant="caption" tone={status.blocked_orders ? 'danger' : 'success'} numeric as="span">
                  {status.blocked_orders}
                </Text>
              </div>
            </div>
          </Card>
        </div>
      )}

      <div className="flex flex-wrap gap-1">
        {ENTITIES.map((e) => {
          const c = status?.[e.key === 'modifier_group' ? 'modifier_groups' : (e.key === 'branch' ? 'branches' : e.key === 'category' ? 'categories' : e.key === 'product' ? 'products' : 'modifiers')];
          return (
            <button
              key={e.key}
              type="button"
              onClick={() => setTab(e.key)}
              aria-pressed={tab === e.key}
              className={[
                'ds-motion inline-flex min-h-9 items-center rounded-full px-2.5',
                'transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2',
                tab === e.key ? 'bg-ember' : 'bg-con-surface-2 hover:bg-con-surface',
              ].join(' ')}
            >
              <Text variant="caption" tone={tab === e.key ? 'onEmber' : 'secondary'} as="span">
                {t[e.label]}{c ? ` ${c.mapped}/${c.total}` : ''}
              </Text>
            </button>
          );
        })}
      </div>

      {loading ? (
        <Text variant="caption" tone="tertiary" as="p" className="flex items-center gap-1.5">
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> {t.lwm_loading}
        </Text>
      ) : cands.length === 0 ? (
        <Text variant="caption" tone="tertiary" as="p">
          {fill(t.lwm_none_pulled, {
            entity: lang === 'en' ? t[active.label].toLowerCase() : t[active.label],
          })}
        </Text>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-con-line">
                {[t.lwm_col_local, t.lwm_col_suggested, t.lwm_col_map, ''].map((h, i) => (
                  <th key={h || `sp-${i}`} className={TH}>
                    <Text variant="caption" tone="tertiary" as="span">{h}</Text>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const suggestion = suggestBestMatch<DbLazywaitCatalogItem>(row, cands);
                const selectedId = chosen[row.id] ?? row.currentId ?? suggestion?.candidate.lazywait_id ?? '';
                const selectedCand = cands.find((c) => c.lazywait_id === selectedId);
                const prices = (tab === 'product' && selectedCand?.prices) || [];
                return (
                  <tr key={row.id} className="border-t border-con-line">
                    <td className={TD}>
                      <Text variant="caption" as="p">{row.nameEn || '—'}</Text>
                      <Text variant="caption" tone="tertiary" as="p" dir="rtl">{row.nameAr || '—'}</Text>
                      {row.currentId && (
                        <span className="mt-0.5 inline-flex items-center gap-1">
                          <Check className="size-2.5 text-mint" aria-hidden="true" />
                          <Text variant="caption" tone="success" numeric as="span">
                            {fill(t.lwm_mapped, { id: row.currentId })}
                          </Text>
                        </span>
                      )}
                    </td>

                    <td className={TD}>
                      {suggestion ? (
                        <div>
                          <Text variant="caption" tone="secondary" as="p">{catalogLabel(suggestion.candidate, t)}</Text>
                          <StatusPill
                            className="mt-0.5"
                            label={`${t[LEVEL_LABEL[suggestion.level]]}${suggestion.requiresConfirmation ? t.lwm_review : ''}`}
                            tone={LEVEL_TONE[suggestion.level]}
                          />
                        </div>
                      ) : (
                        <Text variant="caption" tone="tertiary" as="span">{t.lwm_no_suggestion}</Text>
                      )}
                    </td>

                    <td className={`${TD} space-y-1`}>
                      <select
                        value={selectedId}
                        disabled={disabled}
                        aria-label={fill(t.lwm_aria_map, { name: row.nameEn || row.id })}
                        onChange={(e) => setChosen((m) => ({ ...m, [row.id]: e.target.value }))}
                        className={`${SELECT} ${family}`}
                      >
                        <option value="">{t.lwm_select}</option>
                        {cands.map((c) => <option key={c.id} value={c.lazywait_id}>{catalogLabel(c, t)}</option>)}
                      </select>
                      {tab === 'product' && prices.length > 1 && (
                        <select
                          value={chosenPrice[row.id] ?? prices[0].price_id ?? ''}
                          disabled={disabled}
                          aria-label={fill(t.lwm_aria_price, { name: row.nameEn || row.id })}
                          onChange={(e) => setChosenPrice((m) => ({ ...m, [row.id]: e.target.value }))}
                          className={`${SELECT} ${family}`}
                        >
                          {prices.map((pr, i) => (
                            <option key={i} value={pr.price_id ?? ''}>
                              {(pr.name || t.lwm_price_fallback)}{pr.price_with_vat != null ? ` — ${pr.price_with_vat}` : ''}{pr.price_id ? ` (${pr.price_id})` : ''}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>

                    <td className={`${TD} whitespace-nowrap text-end`}>
                      <span className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => { void confirm(tab, row, selectedId, cands); }}
                          disabled={disabled || !selectedId || busy === row.id}
                          className="ds-motion inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-ds-sm)] bg-ember px-2.5 transition-opacity duration-150 hover:opacity-90 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2"
                        >
                          {busy === row.id
                            ? <Loader2 className="size-3 animate-spin text-on-ember" aria-hidden="true" />
                            : <Check className="size-3 text-on-ember" aria-hidden="true" />}
                          <Text variant="caption" tone="onEmber" as="span">{t.lwm_confirm_btn}</Text>
                        </button>
                        {row.currentId && (
                          <button
                            type="button"
                            onClick={() => { void clear(tab, row); }}
                            disabled={disabled || busy === row.id}
                            className="ds-motion inline-flex min-h-8 items-center gap-1 rounded-[var(--radius-ds-sm)] px-2 transition-colors duration-150 hover:bg-danger-tint disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2"
                          >
                            <X className="size-3 text-danger-ds" aria-hidden="true" />
                            <Text variant="caption" tone="danger" as="span">{t.lwm_clear_btn}</Text>
                          </button>
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Text variant="caption" tone="tertiary" as="p">
        <b>{t.lwm_import_btn}</b>{t.lwm_footer_1}<b>{t.lwm_confirm_btn}</b>{t.lwm_footer_2}
      </Text>
    </div>
  );
};

const SummaryRow: React.FC<{ label: string; c: { mapped: number; total: number } }> = ({ label, c }) => (
  <div className="flex justify-between gap-2">
    <Text variant="caption" tone="secondary" as="span">{label}</Text>
    <Text variant="caption" tone={c.total > 0 && c.mapped === c.total ? 'success' : 'secondary'} numeric as="span">
      {c.mapped}/{c.total}
    </Text>
  </div>
);
