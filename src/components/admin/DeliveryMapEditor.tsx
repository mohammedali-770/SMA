import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, PenLine, Save, Trash2, Undo2, X } from 'lucide-react';

import { Button } from '../../design-system/ui/Button';
import { Notice } from '../../design-system/ui/Notice';
import { StatusPill } from '../../design-system/ui/StatusPill';
import { Text } from '../../design-system/ui/Text';
import { useDsFontClass } from '../../design-system/ui/useDsLang';
import { deliveryMapConfirmMessage } from '../../lib/confirmCopy';
import {
  areaCenter,
  areaKm2,
  areasFromZones,
  branchColor,
  branchGeometry,
  changedBranchIds,
  coverage,
  deliveringAreas,
  hasLocation,
  joinOverlaps,
  newAreaId,
  nextAreaAt,
  nextPinCrosses,
  NOT_DELIVERING_COLOR,
  ringCrossesItself,
  toPin,
  whoServes,
  type CoverReason,
  type DeliveryArea,
} from '../../lib/deliveryMap';
import { distanceKm, type GeoJSONGeometry, type GeoPoint } from '../../lib/geo';
import type { LngLat } from '../../lib/googleMaps';
import { mapConfig } from '../../lib/map';
import type { Branch, DeliveryZone } from '../../types';
import { MapSearchBox } from '../MapSearchBox';
import { DeliveryMapCanvas, type MapBranch, type MapFocus } from './view/branches/DeliveryMapCanvas';
import { ModalShell } from './view/shared/ModalShell';
import { ToggleChip } from './view/shared/ToggleChip';

interface DeliveryMapEditorProps {
  branches: Branch[];
  zones: DeliveryZone[];
  /** Open on this branch and offer it first for a new area; null opens on all. */
  focusBranchId: string | null;
  /** Accountant: everything can be seen and tried, nothing can be changed. */
  disabled: boolean;
  isRTL: boolean;
  onClose: () => void;
  onSave: (branchId: string, geojson: GeoJSONGeometry, name?: string | null) => Promise<void>;
  onClear: (branchId: string) => Promise<void>;
}

/** Two taps closer than this are one (a double-click), not two pins. */
const SAME_PIN_KM = 0.003;
/** 0.001 square km is about the size of a building, so a slip rather than an area. */
const MIN_AREA_KM2 = 0.001;

const ROW =
  'ds-motion flex min-h-11 w-full items-center gap-2 px-3 py-2 text-start transition-colors duration-150 ' +
  'hover:bg-con-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2';

/**
 * Every branch's delivery areas on one map.
 *
 * Tapping the map drops pins joined in order; closing the shape makes an area,
 * and the area is then given to a branch. Overlaps are allowed on purpose: the
 * app sends the order to the nearest open branch that covers the address.
 *
 * Nothing is live until Save, which writes ONLY the branches whose areas
 * changed, one call each (the RPC takes one branch). A branch that fails stays
 * unsaved on screen and is named, while the ones already written are not sent
 * again.
 */
export const DeliveryMapEditor: React.FC<DeliveryMapEditorProps> = ({
  branches,
  zones,
  focusBranchId,
  disabled,
  isRTL,
  onClose,
  onSave,
  onClear,
}) => {
  const family = useDsFontClass();
  const [saved, setSaved] = useState<DeliveryArea[]>(() => areasFromZones(zones));
  const [areas, setAreas] = useState<DeliveryArea[]>(saved);
  const [history, setHistory] = useState<DeliveryArea[][]>([]);
  const [draft, setDraft] = useState<LngLat[] | null>(null);
  /** A closed area waiting for its branch. Not in `areas`, so it cannot be saved unowned. */
  const [pending, setPending] = useState<DeliveryArea | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedPin, setSelectedPin] = useState<{ ring: number; pin: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const [customer, setCustomer] = useState<GeoPoint | null>(null);
  const [showUncovered, setShowUncovered] = useState(true);
  const [tab, setTab] = useState<'branches' | 'uncovered'>('branches');
  const [hint, setHint] = useState<string | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);
  const [failures, setFailures] = useState<string[]>([]);
  const [justSaved, setJustSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const canUseMap = mapConfig.isConfigured && mapConfig.provider === 'google';
  const nameOf = (b: Branch) => (isRTL ? b.nameAr : b.nameEn);
  const pointOf = (b: Branch): GeoPoint => ({ lat: b.latitude, lng: b.longitude });

  // --- what is on the map ----------------------------------------------------
  const placed = useMemo(() => branches.filter(hasLocation), [branches]);
  // Delivering branches take the colours first: they are the ones with live areas,
  // so they are the ones that must not share one. The rest are grey, as on the map.
  const colorOf = useMemo(() => {
    const delivering = branches.filter((b) => b.deliveryEnabled ?? true);
    return new Map(
      branches.map((b) => {
        const i = delivering.indexOf(b);
        return [b.id, i < 0 ? NOT_DELIVERING_COLOR : branchColor(i)];
      }),
    );
  }, [branches]);
  const mapBranches = useMemo(
    (): MapBranch[] =>
      placed.map((b) => ({
        id: b.id,
        name: isRTL ? b.nameAr : b.nameEn,
        color: colorOf.get(b.id)!,
        lat: b.latitude,
        lng: b.longitude,
        delivers: b.deliveryEnabled ?? true,
        open: b.isActive && !b.deliveryTemporarilyClosed,
      })),
    [placed, colorOf, isRTL],
  );
  const shown = useMemo(() => (pending ? [...areas, pending] : areas), [areas, pending]);
  const working = useMemo(() => deliveringAreas(shown, branches), [shown, branches]);
  const covered = useMemo(() => coverage(working), [working]);
  const changed = useMemo(() => changedBranchIds(saved, areas), [saved, areas]);
  const selected = areas.find((a) => a.id === selectedId) ?? null;
  const answer = useMemo(
    () => (customer ? whoServes(customer, branches, areas) : null),
    [customer, branches, areas],
  );
  const serving = answer?.find((a) => a.reason === 'serves');
  const servingBranch = branches.find((b) => b.id === serving?.branchId);
  const customerOnMap = useMemo(
    () =>
      customer
        ? {
            point: customer,
            branch: servingBranch ? { lat: servingBranch.latitude, lng: servingBranch.longitude } : null,
          }
        : null,
    [customer, servingBranch],
  );
  const selectedPinAt =
    selected && selectedPin ? (selected.rings[selectedPin.ring]?.[selectedPin.pin] ?? null) : null;

  const pointsFor = (ids: string[]): GeoPoint[] => [
    ...branches.filter((b) => ids.includes(b.id) && hasLocation(b)).map(pointOf),
    ...areas
      .filter((a) => a.branchId && ids.includes(a.branchId))
      .flatMap((a) => a.rings[0].map(([lng, lat]) => ({ lng, lat }))),
  ];
  const [focus, setFocus] = useState<MapFocus>(() => {
    const points = pointsFor(focusBranchId ? [focusBranchId] : branches.map((b) => b.id));
    return { points: points.length > 0 ? points : [mapConfig.defaultCenter] };
  });

  // --- changing areas ----------------------------------------------------------
  const change = (next: DeliveryArea[]) => {
    setHistory((h) => [...h, areas]);
    setAreas(next);
    setHint(null);
    setJustSaved(false);
  };
  const undo = () => {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory(history.slice(0, -1));
    setAreas(previous);
    setSelectedPin(null);
    setHint(null);
    setJustSaved(false);
  };
  /** Back to plain looking: no drawing, no selection, no customer. */
  const settle = () => {
    setDraft(null);
    setPending(null);
    setSelectedId(null);
    setSelectedPin(null);
    setAsking(false);
    setCustomer(null);
    setHint(null);
  };
  const startDrawing = () => {
    settle();
    setDraft([]);
  };

  const dropLastPin = useCallback(() => {
    setDraft((d) => (d ? d.slice(0, -1) : d));
    setHint(null);
  }, []);

  const closeDraft = () => {
    if (!draft || draft.length < 3) return;
    if (ringCrossesItself(draft)) {
      setHint(
        isRTL
          ? 'خط الإغلاق يقطع خطاً آخر. احذف آخر نقطة وجرّب مكاناً ثانياً.'
          : 'The closing line cuts another line. Delete the last pin and try another place.',
      );
      return;
    }
    if (areaKm2([draft]) < MIN_AREA_KM2) {
      setHint(
        isRTL ? 'المنطقة صغيرة جداً. أضف نقاطاً أبعد.' : 'This area is too small. Add pins further apart.',
      );
      return;
    }
    const area: DeliveryArea = { id: newAreaId(), branchId: null, rings: [draft] };
    const nearest = byDistance(areaCenter(area))[0];
    const wanted = branches.find((b) => b.id === focusBranchId);
    setPending({ ...area, branchId: (wanted ?? nearest)?.id ?? null });
    setDraft(null);
    setHint(null);
  };

  /** Branches that deliver first, then the nearest: the order to offer them in. */
  function byDistance(point: GeoPoint): Branch[] {
    const off = (b: Branch) => ((b.deliveryEnabled ?? true) ? 0 : 1);
    return [...placed].sort(
      (a, b) => off(a) - off(b) || distanceKm(point, pointOf(a)) - distanceKm(point, pointOf(b)),
    );
  }

  const handleTap = (point: GeoPoint) => {
    if (busy) return;
    if (draft) {
      const last = draft[draft.length - 1];
      if (last && distanceKm(point, { lng: last[0], lat: last[1] }) < SAME_PIN_KM) return;
      const pin = toPin(point);
      if (nextPinCrosses(draft, pin)) {
        setHint(
          isRTL
            ? 'هذا الخط يقطع خطاً آخر. اختر مكاناً ثانياً.'
            : 'That line cuts another line. Choose another place.',
        );
        return;
      }
      setDraft([...draft, pin]);
      setHint(null);
      return;
    }
    if (asking) {
      setCustomer(point);
      return;
    }
    if (pending) return; // choose its branch first
    setSelectedId(nextAreaAt(areas, point, selectedId)?.id ?? null);
    setSelectedPin(null);
    setHint(null);
  };

  const handleReshape = (areaId: string, rings: LngLat[][]): boolean => {
    const before = areas.find((a) => a.id === areaId);
    if (!before || disabled || busy) return false;
    // A saved border may already cut itself; only a NEW cut is refused, or such
    // an area could never be repaired.
    if (rings.some((r, i) => ringCrossesItself(r) && !ringCrossesItself(before.rings[i] ?? []))) {
      setHint(
        isRTL
          ? 'رجّعنا النقطة، لأن الحد صار يقطع نفسه.'
          : 'The pin was put back, because the border cut itself.',
      );
      return false;
    }
    change(areas.map((a) => (a.id === areaId ? { ...a, rings } : a)));
    setSelectedPin(null);
    return true;
  };

  const deletePin = () => {
    if (!selected || !selectedPin) return;
    const ring = selected.rings[selectedPin.ring].filter((_, i) => i !== selectedPin.pin);
    if (ring.length < 3) return;
    handleReshape(
      selected.id,
      selected.rings.map((r, i) => (i === selectedPin.ring ? ring : r)),
    );
    setSelectedPin(null);
  };

  const give = (area: DeliveryArea, branchId: string, others: DeliveryArea[]) => {
    try {
      const next = joinOverlaps([...others, { ...area, branchId }], branchId);
      change(next);
      setPending(null);
      const center = areaCenter(area);
      setSelectedId(
        next.find((a) => a.id === area.id)?.id ??
          nextAreaAt(
            next.filter((a) => a.branchId === branchId),
            center,
            null,
          )?.id ??
          null,
      );
      setSelectedPin(null);
    } catch {
      setHint(
        isRTL
          ? 'تعذّر دمج هذه المنطقة مع منطقة أخرى لنفس الفرع. عدّل حدودها وجرّب.'
          : 'This area could not be joined with another one of the same branch. Adjust its border and try again.',
      );
    }
  };

  // --- keyboard: the drawing keys, only while drawing ----------------------------
  const keys = useRef({ closeDraft, dropLastPin });
  keys.current = { closeDraft, dropLastPin };
  const drawing = draft !== null;
  useEffect(() => {
    if (!drawing) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('input, select, textarea, button')) return;
      if (e.key === 'Backspace') {
        e.preventDefault();
        keys.current.dropLastPin();
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        keys.current.closeDraft();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawing]);

  // A closed browser tab loses the drawing just as surely as the ✕ does.
  const dirty = changed.length > 0;
  useEffect(() => {
    if (!dirty) return;
    const onLeave = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', onLeave);
    return () => window.removeEventListener('beforeunload', onLeave);
  }, [dirty]);

  /** Escape and the ✕. Escape first leaves what you are doing, then the map. */
  const handleClose = () => {
    if (busy) return;
    if (draft || pending || asking || selectedId) {
      settle();
      return;
    }
    leave();
  };
  const leave = () => {
    if (busy) return;
    if (
      dirty &&
      !window.confirm(
        isRTL ? 'عندك تعديلات ما انحفظت. تخرج بدون حفظ؟' : 'You have unsaved changes. Leave without saving?',
      )
    )
      return;
    onClose();
  };

  // --- saving ----------------------------------------------------------------
  const handleSave = async () => {
    setFailures([]);
    setJustSaved(false);
    let next = areas;
    try {
      // An area dragged over another of the same branch joins here (see joinOverlaps).
      for (const id of changed) next = joinOverlaps(next, id);
    } catch {
      setHint(
        isRTL
          ? 'تعذّر دمج منطقتين متداخلتين لنفس الفرع. عدّل حدودهما ثم احفظ.'
          : 'Two overlapping areas of one branch could not be joined. Adjust their borders, then save.',
      );
      return;
    }
    const label = (id: string) => {
      const b = branches.find((x) => x.id === id);
      return b ? nameOf(b) : id;
    };
    const emptied = changed.filter((id) => !branchGeometry(next, id));
    if (
      !window.confirm(
        deliveryMapConfirmMessage(
          changed.filter((id) => !emptied.includes(id)).map(label),
          emptied.map(label),
          isRTL,
        ),
      )
    )
      return;

    setBusy(true);
    settle();
    setAreas(next);
    let nowSaved = saved;
    const failed: string[] = [];
    for (const id of changed) {
      try {
        const geometry = branchGeometry(next, id);
        if (geometry)
          await onSave(id, geometry, zones.find((z) => z.branchId === id && z.isActive)?.name ?? null);
        else await onClear(id);
        nowSaved = [...nowSaved.filter((a) => a.branchId !== id), ...next.filter((a) => a.branchId === id)];
      } catch (e) {
        failed.push(`${label(id)}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    setSaved(nowSaved);
    setHistory([]);
    setFailures(failed);
    setJustSaved(failed.length === 0);
    setBusy(false);
  };

  // --- words -----------------------------------------------------------------
  const kmText = (km: number) =>
    km < 1 ? `${Math.round(km * 100) * 10} ${isRTL ? 'م' : 'm'}` : `${km.toFixed(1)} ${isRTL ? 'كم' : 'km'}`;
  const sizeText = (area: DeliveryArea) => `${areaKm2(area.rings).toFixed(1)} ${isRTL ? 'كم²' : 'km²'}`;
  const countText = (n: number) => {
    if (!isRTL) return n === 0 ? 'No area' : n === 1 ? '1 area' : `${n} areas`;
    return n === 0
      ? 'بدون منطقة'
      : n === 1
        ? 'منطقة واحدة'
        : n === 2
          ? 'منطقتان'
          : n <= 10
            ? `${n} مناطق`
            : `${n} منطقة`;
  };
  const REASON: Record<CoverReason, string> = isRTL
    ? {
        serves: 'يستلم الطلب',
        farther: 'أبعد',
        closed: 'مغلق الآن',
        paused: 'التوصيل متوقف مؤقتاً',
        delivery_off: 'التوصيل مغلق',
      }
    : {
        serves: 'Gets the order',
        farther: 'Farther',
        closed: 'Closed now',
        paused: 'Delivery paused',
        delivery_off: 'Delivery is off',
      };

  const dot = (color: string) => (
    <span className="size-3 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
  );
  const heading = (text: string) => (
    <Text variant="heading" as="h3">
      {text}
    </Text>
  );

  // --- the side panel: one thing at a time ---------------------------------------
  let panel: React.ReactNode;
  if (draft) {
    panel = (
      <div className="space-y-3 p-4">
        {heading(isRTL ? 'ارسم المنطقة' : 'Draw the area')}
        <Text variant="body" tone="secondary">
          {draft.length < 3
            ? isRTL
              ? 'اضغط على الخريطة. كل ضغطة تضيف نقطة وتتصل بالنقطة التي قبلها.'
              : 'Tap the map. Every tap adds a pin joined to the one before it.'
            : isRTL
              ? 'أضف نقاطاً أكثر، أو اضغط على أول نقطة لإغلاق المنطقة.'
              : 'Add more pins, or tap the first pin to close the area.'}
        </Text>
        <Text variant="label" tone="secondary">
          {isRTL ? `النقاط: ${draft.length}` : `Pins: ${draft.length}`}
        </Text>
        <div className="flex flex-col gap-2">
          <Button
            label={isRTL ? 'أغلق المنطقة' : 'Close the area'}
            disabled={draft.length < 3}
            onClick={closeDraft}
          />
          <Button
            variant="secondary"
            label={isRTL ? 'احذف آخر نقطة' : 'Delete last pin'}
            disabled={draft.length === 0}
            onClick={dropLastPin}
          />
          <Button variant="ghost" label={isRTL ? 'إلغاء الرسم' : 'Cancel drawing'} onClick={settle} />
        </div>
      </div>
    );
  } else if (pending) {
    const center = areaCenter(pending);
    panel = (
      <div className="space-y-3 p-4">
        {heading(isRTL ? 'هذه المنطقة لأي فرع؟' : 'Which branch is this area for?')}
        <Text variant="body" tone="secondary">
          {sizeText(pending)}
        </Text>
        <fieldset className="overflow-hidden rounded-[var(--radius-ds-md)] border border-con-line">
          <legend className="sr-only">{isRTL ? 'الفرع' : 'Branch'}</legend>
          {byDistance(center).map((b) => (
            <label
              key={b.id}
              className={`${ROW} cursor-pointer border-b border-con-line last:border-b-0 has-checked:bg-con-surface-2`}
            >
              <input
                type="radio"
                name="area-branch"
                checked={pending.branchId === b.id}
                onChange={() => setPending({ ...pending, branchId: b.id })}
              />
              {dot(colorOf.get(b.id)!)}
              <Text variant="label" as="span" className="min-w-0 flex-1">
                {nameOf(b)}
              </Text>
              <Text variant="caption" tone="tertiary" as="span">
                {(b.deliveryEnabled ?? true) ? kmText(distanceKm(center, pointOf(b))) : REASON.delivery_off}
              </Text>
            </label>
          ))}
        </fieldset>
        <div className="flex flex-col gap-2">
          <Button
            label={isRTL ? 'اربط المنطقة بالفرع' : 'Give the area to this branch'}
            disabled={!pending.branchId}
            onClick={() => {
              if (pending.branchId) give(pending, pending.branchId, areas);
            }}
          />
          <Button
            variant="ghost"
            label={isRTL ? 'احذف هذا الرسم' : 'Discard this drawing'}
            onClick={settle}
          />
        </div>
      </div>
    );
  } else if (asking) {
    panel = (
      <div className="space-y-3 p-4">
        {heading(
          !answer
            ? isRTL
              ? 'اضغط على موقع العميل'
              : 'Tap the customer’s location'
            : servingBranch
              ? isRTL
                ? `الطلب يذهب إلى ${nameOf(servingBranch)}`
                : `The order goes to ${nameOf(servingBranch)}`
              : answer.length > 0
                ? isRTL
                  ? 'لا يوجد فرع يوصّل هنا الآن'
                  : 'No branch delivers here right now'
                : isRTL
                  ? 'هذا الموقع بدون توصيل'
                  : 'No delivery at this location',
        )}
        <Text variant="body" tone="secondary">
          {isRTL
            ? 'إذا غطّى الموقع أكثر من فرع، يستلم الطلب أقرب فرع مفتوح.'
            : 'When several branches cover a location, the nearest open one gets the order.'}
        </Text>
        {answer && answer.length > 0 && (
          <ul className="overflow-hidden rounded-[var(--radius-ds-md)] border border-con-line">
            {answer.map((row) => {
              const b = branches.find((x) => x.id === row.branchId)!;
              return (
                <li
                  key={row.branchId}
                  className="flex min-h-11 items-center gap-2 border-b border-con-line px-3 py-2 last:border-b-0"
                >
                  {dot(colorOf.get(b.id)!)}
                  <span className="min-w-0 flex-1">
                    <Text variant="label" as="span">
                      {nameOf(b)}
                    </Text>{' '}
                    <Text variant="caption" tone="tertiary" as="span">
                      {kmText(row.km)}
                    </Text>
                  </span>
                  <StatusPill
                    label={REASON[row.reason]}
                    tone={row.reason === 'serves' ? 'success' : 'neutral'}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex flex-col gap-2">
          {answer?.length === 0 && !disabled && (
            <Button label={isRTL ? 'ارسم منطقة هنا' : 'Draw an area here'} onClick={startDrawing} />
          )}
          <Button variant="secondary" label={isRTL ? 'إنهاء التجربة' : 'Finish trying'} onClick={settle} />
        </div>
      </div>
    );
  } else if (selected) {
    const owner = branches.find((b) => b.id === selected.branchId);
    const pinRemovable = selectedPin !== null && selected.rings[selectedPin.ring].length > 3;
    panel = (
      <div className="space-y-3 p-4">
        {heading(isRTL ? `منطقة ${owner ? nameOf(owner) : ''}` : `${owner ? nameOf(owner) : ''} area`)}
        <Text variant="body" tone="secondary">
          {sizeText(selected)}
        </Text>
        {!disabled && (
          <>
            <Text variant="body" tone="secondary">
              {isRTL
                ? 'اسحب أي نقطة لتعديل الحد، أو اسحب نقطة صغيرة بين نقطتين لإضافة نقطة.'
                : 'Drag any pin to move the border, or drag a small point between two pins to add one.'}
            </Text>
            <div>
              <label htmlFor="delivery-area-branch">
                <Text variant="label" tone="secondary" as="span">
                  {isRTL ? 'الفرع' : 'Branch'}
                </Text>
              </label>
              <select
                id="delivery-area-branch"
                value={selected.branchId ?? ''}
                onChange={(e) =>
                  give(
                    selected,
                    e.target.value,
                    areas.filter((a) => a.id !== selected.id),
                  )
                }
                className={`${family} mt-1 min-h-11 w-full rounded-[var(--radius-ds-md)] border border-con-line bg-con-surface px-2 text-[15px] text-con-text focus-visible:outline-2 focus-visible:outline-offset-2`}
              >
                {!placed.some((b) => b.id === selected.branchId) && owner && (
                  <option value={owner.id}>{nameOf(owner)}</option>
                )}
                {byDistance(areaCenter(selected)).map((b) => (
                  <option key={b.id} value={b.id}>
                    {(b.deliveryEnabled ?? true) ? nameOf(b) : `${nameOf(b)} (${REASON.delivery_off})`}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
        <div className="flex flex-col gap-2">
          {!disabled && (
            <>
              <Button
                variant="secondary"
                disabled={!pinRemovable}
                onClick={deletePin}
                label={
                  selectedPin
                    ? isRTL
                      ? 'احذف النقطة المحددة'
                      : 'Delete the chosen pin'
                    : isRTL
                      ? 'لحذف نقطة، اضغط عليها'
                      : 'To delete a pin, tap it'
                }
              />
              <Button
                variant="danger"
                leading={<Trash2 className="size-4" aria-hidden="true" />}
                label={isRTL ? 'احذف المنطقة' : 'Delete the area'}
                onClick={() => {
                  change(areas.filter((a) => a.id !== selected.id));
                  setSelectedId(null);
                  setSelectedPin(null);
                }}
              />
            </>
          )}
          <Button variant="ghost" label={isRTL ? 'رجوع للفروع' : 'Back to branches'} onClick={settle} />
        </div>
      </div>
    );
  } else {
    const tabButton = (id: typeof tab, label: string) => (
      <button
        type="button"
        onClick={() => setTab(id)}
        aria-pressed={tab === id}
        className={[
          'ds-motion min-h-11 flex-1 border-b-2 px-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2',
          tab === id ? 'border-ember' : 'border-transparent hover:bg-con-surface-2',
        ].join(' ')}
      >
        <Text variant="label" tone={tab === id ? 'ember' : 'secondary'} as="span">
          {label}
        </Text>
      </button>
    );
    const order = [...placed].sort(
      (a, b) =>
        Number(b.deliveryEnabled ?? true) - Number(a.deliveryEnabled ?? true) ||
        nameOf(a).localeCompare(nameOf(b), isRTL ? 'ar' : 'en'),
    );
    panel = (
      <>
        <div className="space-y-2 p-4">
          <div className="flex items-baseline justify-between gap-2">
            <Text variant="label" as="span">
              {isRTL ? 'الشوارع السكنية المغطاة' : 'Residential streets covered'}
            </Text>
            <Text variant="title" as="span" numeric>{`${covered.percent}%`}</Text>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-con-surface-2" aria-hidden="true">
            <div className="h-full rounded-full bg-mint" style={{ width: `${covered.percent}%` }} />
          </div>
          <Text variant="caption" tone="tertiary">
            {isRTL
              ? 'تقدير حول الفروع من بيانات © OpenStreetMap وOverture Maps'
              : 'Estimate around the branches, from © OpenStreetMap and Overture Maps data'}
          </Text>
        </div>
        <div className="flex border-b border-con-line">
          {tabButton('branches', isRTL ? 'الفروع' : 'Branches')}
          {tabButton(
            'uncovered',
            isRTL
              ? `أحياء بدون توصيل (${covered.uncovered.length})`
              : `No delivery (${covered.uncovered.length})`,
          )}
        </div>
        <ul>
          {tab === 'branches'
            ? order.map((b) => {
                const delivers = b.deliveryEnabled ?? true;
                const open = b.isActive && !b.deliveryTemporarilyClosed;
                return (
                  <li key={b.id} className="border-b border-con-line">
                    <button
                      type="button"
                      className={ROW}
                      onClick={() => setFocus({ points: pointsFor([b.id]) })}
                    >
                      {dot(colorOf.get(b.id)!)}
                      <span className="min-w-0 flex-1">
                        <Text variant="label" as="span" className="block">
                          {nameOf(b)}
                        </Text>
                        <Text variant="caption" tone="tertiary" as="span">
                          {countText(areas.filter((a) => a.branchId === b.id).length)}
                        </Text>
                      </span>
                      <StatusPill
                        label={
                          !delivers
                            ? REASON.delivery_off
                            : open
                              ? isRTL
                                ? 'مفتوح'
                                : 'Open'
                              : b.isActive
                                ? REASON.paused
                                : REASON.closed
                        }
                        tone={delivers && open ? 'success' : 'neutral'}
                      />
                    </button>
                  </li>
                );
              })
            : covered.uncovered.map((hood) => (
                <li key={`${hood.name}-${hood.lng}`} className="border-b border-con-line">
                  <button
                    type="button"
                    className={ROW}
                    onClick={() => {
                      setShowUncovered(true);
                      setFocus({ points: [hood], zoom: 14 });
                    }}
                  >
                    <span className="min-w-0 flex-1">
                      <Text variant="label" as="span" className="block">
                        {hood.name}
                      </Text>
                      <Text variant="caption" tone="tertiary" as="span">
                        {hood.share > 0.97
                          ? isRTL
                            ? 'كله بدون توصيل'
                            : 'No delivery at all'
                          : isRTL
                            ? `${Math.round(hood.share * 100)}% منه بدون توصيل`
                            : `${Math.round(hood.share * 100)}% without delivery`}
                      </Text>
                    </span>
                    <MapPin className="size-4 shrink-0 text-danger-ds" aria-hidden="true" />
                  </button>
                </li>
              ))}
          {tab === 'uncovered' && covered.uncovered.length === 0 && (
            <li className="p-4">
              <Text variant="body" tone="secondary">
                {isRTL
                  ? 'كل الأحياء حول الفروع مغطاة.'
                  : 'Every neighbourhood around the branches is covered.'}
              </Text>
            </li>
          )}
        </ul>
      </>
    );
  }

  const title = isRTL ? 'خريطة التوصيل' : 'Delivery map';
  return (
    <ModalShell
      label={title}
      isRTL={isRTL}
      onClose={handleClose}
      className="flex size-full flex-col overflow-hidden rounded-[var(--radius-ds-lg)] border border-con-line bg-con-surface"
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-con-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <Text variant="title" as="h2">
            {title}
          </Text>
          <Text variant="caption" tone="tertiary">
            {disabled
              ? isRTL
                ? 'العرض فقط'
                : 'View only'
              : dirty
                ? isRTL
                  ? 'التعديلات لا تصل للعملاء إلا بعد الحفظ'
                  : 'Changes reach customers only after you save'
                : isRTL
                  ? 'كل مناطق الفروع في خريطة واحدة'
                  : 'Every branch’s areas on one map'}
          </Text>
        </div>
        {!disabled && canUseMap && (
          <div className="order-last flex w-full gap-2 sm:order-none sm:w-auto">
            <Button
              className="flex-1 whitespace-nowrap sm:flex-none"
              variant="ghost"
              label={isRTL ? 'تراجع' : 'Undo'}
              onClick={undo}
              disabled={history.length === 0 || busy || drawing || pending !== null}
              leading={<Undo2 className="size-4" aria-hidden="true" />}
            />
            <Button
              className="flex-1 whitespace-nowrap sm:flex-none"
              label={
                dirty
                  ? isRTL
                    ? `حفظ (${changed.length})`
                    : `Save (${changed.length})`
                  : isRTL
                    ? 'حفظ'
                    : 'Save'
              }
              disabled={!dirty || drawing || pending !== null}
              loading={busy}
              leading={<Save className="size-4" aria-hidden="true" />}
              onClick={() => {
                void handleSave();
              }}
            />
          </div>
        )}
        <button
          type="button"
          onClick={leave}
          aria-label={isRTL ? 'إغلاق' : 'Close'}
          className="ds-motion inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-con-line bg-con-surface-2 transition-colors duration-150 hover:bg-con-surface focus-visible:outline-2 focus-visible:outline-offset-2"
        >
          <X className="size-4 text-con-text-2" aria-hidden="true" />
        </button>
      </div>

      {failures.length > 0 && (
        <Notice
          className="shrink-0 rounded-none"
          title={isRTL ? 'لم تُحفظ مناطق بعض الفروع' : 'Some branches were not saved'}
          action={`${failures.join(isRTL ? '، ' : ', ')}. ${isRTL ? 'رسمك موجود، اضغط حفظ مرة ثانية.' : 'Your drawing is still here. Press Save again.'}`}
        />
      )}
      {justSaved && (
        <Notice
          className="shrink-0 rounded-none"
          tone="success"
          title={isRTL ? 'تم الحفظ. المناطق الجديدة تعمل الآن.' : 'Saved. The new areas are live.'}
        />
      )}

      {!canUseMap || mapError ? (
        <div className="p-4">
          <Notice
            tone="warning"
            title={mapError ?? (isRTL ? 'إعداد الخريطة مطلوب' : 'Map setup required')}
            action={
              mapError
                ? null
                : isRTL
                  ? 'هذه الخريطة تحتاج مفتاح Google Maps في إعدادات الموقع.'
                  : 'This map needs a Google Maps key in the site’s settings.'
            }
          />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row-reverse lg:overflow-hidden">
          <div className="flex min-w-0 shrink-0 flex-col lg:min-h-0 lg:flex-1">
            {/* On a phone the toolbar steps aside while an area is drawn, so the map and its controls fit. */}
            <div
              className={`${drawing || pending ? 'hidden lg:flex' : 'flex'} shrink-0 flex-wrap items-center gap-2 border-b border-con-line px-3 py-2`}
            >
              {!disabled && (
                <Button
                  className="flex-1 whitespace-nowrap max-sm:px-2 sm:flex-none"
                  variant={drawing ? 'primary' : 'secondary'}
                  disabled={busy || pending !== null}
                  leading={<PenLine className="size-4" aria-hidden="true" />}
                  label={isRTL ? 'ارسم منطقة' : 'Draw an area'}
                  onClick={() => {
                    if (!drawing) startDrawing();
                  }}
                />
              )}
              <Button
                className="flex-1 whitespace-nowrap max-sm:px-2 sm:flex-none"
                variant={asking ? 'primary' : 'secondary'}
                disabled={busy || drawing || pending !== null}
                leading={<MapPin className="size-4" aria-hidden="true" />}
                label={isRTL ? 'جرّب موقع عميل' : 'Try a customer'}
                onClick={() => {
                  settle();
                  setAsking(!asking);
                }}
              />
              <div className="shrink-0">
                <ToggleChip
                  className="min-h-11 px-3"
                  on={showUncovered}
                  onToggle={() => setShowUncovered(!showUncovered)}
                  label={isRTL ? 'غير المغطى:' : 'Uncovered:'}
                  onLabel={isRTL ? 'ظاهر' : 'shown'}
                  offLabel={isRTL ? 'مخفي' : 'hidden'}
                />
              </div>
              <div className="min-w-40 flex-1">
                <MapSearchBox
                  isRTL={isRTL}
                  onSelect={(lng, lat) => setFocus({ points: [{ lng, lat }], zoom: 15 })}
                />
              </div>
            </div>
            {hint && <Notice className="shrink-0 rounded-none" tone="warning" title={hint} />}
            <div className="h-[45vh] lg:h-auto lg:min-h-0 lg:flex-1">
              <DeliveryMapCanvas
                isRTL={isRTL}
                branches={mapBranches}
                areas={shown}
                selectedId={pending?.id ?? selectedId}
                editable={!disabled && !busy && !pending && !asking}
                selectedPin={selectedPinAt}
                draft={draft}
                asking={asking}
                customer={customerOnMap}
                coveredBy={showUncovered ? working : null}
                focus={focus}
                onTap={handleTap}
                onCloseDraft={closeDraft}
                onReshape={handleReshape}
                onPinTap={(_, ring, pin) => {
                  if (!disabled) setSelectedPin({ ring, pin });
                }}
                onError={setMapError}
              />
            </div>
          </div>
          <aside className="border-t border-con-line lg:min-h-0 lg:w-80 lg:shrink-0 lg:overflow-y-auto lg:border-e lg:border-t-0">
            {panel}
          </aside>
        </div>
      )}
    </ModalShell>
  );
};
