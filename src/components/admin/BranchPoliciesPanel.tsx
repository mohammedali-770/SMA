import React, { Suspense, useState } from 'react';
import { Map as MapIcon, Upload } from 'lucide-react';

import { useApp } from '../../context/AppContext';
import { Button } from '../../design-system/ui/Button';
import { Text } from '../../design-system/ui/Text';
import { BranchDataImportPanel } from './BranchDataImportPanel';
import { PauseDeliveryDialog } from '../ops/PauseDeliveryDialog';
import { DeliveryReasonCode, opsApi } from '../../lib/opsApi';
import type { Branch } from '../../types';
import { ADMIN_LOCALES } from './adminLocales';
import { branchDeletionConfirmation, branchDeletionConfirmed } from './branchDeletion';
import { BranchCard } from './view/branches/BranchCard';

// Lazy so the map code and its street data load only when an admin opens the map.
const DeliveryMapEditor = React.lazy(() => import('./DeliveryMapEditor').then(m => ({ default: m.DeliveryMapEditor })));
const BranchEditModal = React.lazy(() => import('./BranchEditModal').then(m => ({ default: m.BranchEditModal })));

/**
 * Branch policies — the board an operator uses to react to the day.
 *
 * Every numeric field and toggle writes THROUGH `updateBranchSettings` on
 * change; there is no Save button on a card and never was. Deliberate: the fee
 * you typed is the fee that applies, which is what a manager wants at 8pm on a
 * Friday.
 *
 * This file owns THE WRITES, THE PERMISSION GATE AND THE DELETE CONFIRMATION.
 * Presentation is in `./view/branches/BranchCard.tsx`.
 */
export const BranchPoliciesPanel: React.FC = () => {
  const {
    branches, products, updateBranchSettings, deleteBranch, isProductAvailableInBranch, toggleProductAvailability,
    currentUser, adminLang, deliveryZones, saveBranchDeliveryZone, clearBranchDeliveryZone,
  } = useApp();
  const isAccountant = currentUser.role === 'accountant';
  const t = ADMIN_LOCALES[adminLang];
  const isRTL = adminLang === 'ar';
  // One map for every branch's delivery areas. A branch card opens it on that
  // branch; the button above the cards opens it on all of them.
  const [deliveryMap, setDeliveryMap] = useState<{ branchId: string | null } | null>(null);
  const [editBranchId, setEditBranchId] = useState<string | null>(null);
  const [deletingBranchId, setDeletingBranchId] = useState<string | null>(null);
  // The timed pause needs a promise, a busy flag and somewhere to put a server
  // refusal. `updateBranchSettings` has none of those — it is fire-and-forget
  // into a dashboard-wide banner — so this control owns its own state here in
  // the panel, alongside the zone and edit modals.
  const [pauseBranchId, setPauseBranchId] = useState<string | null>(null);
  const [pausing, setPausing] = useState(false);
  const [pauseError, setPauseError] = useState<string | null>(null);
  // A sub-tab rather than a section below the grid: forty branch cards is a long
  // scroll, and an import nobody finds is an import nobody uses. Same shape as
  // MenuManagementPanel's CSV tab, for the same reason.
  const [subTab, setSubTab] = useState<'branches' | 'import'>('branches');

  const zoneForBranch = (branchId: string) => deliveryZones.find(z => z.branchId === branchId && z.isActive);
  const editBranch = branches.find(b => b.id === editBranchId) ?? null;
  const pauseBranch = branches.find(b => b.id === pauseBranchId) ?? null;

  const handlePauseDelivery = async (minutes: number, reason: DeliveryReasonCode, note: string) => {
    if (!pauseBranchId) return;
    setPausing(true); setPauseError(null);
    try {
      await opsApi.pauseDelivery({ branchId: pauseBranchId, minutes, reasonCode: reason, note });
      setPauseBranchId(null);
      // The branch row now carries the pause; re-read it the same way every
      // other write in this panel does.
      updateBranchSettings(pauseBranchId, { deliveryTemporarilyClosed: true });
    } catch (e) {
      setPauseError(e instanceof Error ? e.message : String(e));
    } finally {
      setPausing(false);
    }
  };

  const handleSaveBranch = async (patch: Partial<Branch>) => {
    if (editBranchId) await updateBranchSettings(editBranchId, patch);
  };

  const handleDeleteBranch = async (branch: Branch) => {
    if (isAccountant || deletingBranchId) return;
    // Type-to-confirm: the admin must type the branch name (either language) for
    // this irreversible, cascade-removing delete. Cancelled/empty/mismatched
    // input aborts. The friendly FK guard (orders/sessions) lives server-side in
    // api.deleteBranch + AppContext.
    const typed = window.prompt(branchDeletionConfirmation(branch, isRTL));
    if (!branchDeletionConfirmed(branch, typed)) return;

    setDeletingBranchId(branch.id);
    try {
      await deleteBranch(branch.id);
      if (editBranchId === branch.id) setEditBranchId(null);
    } catch {
      // AppContext surfaces the server/RLS error in the dashboard write banner.
    } finally {
      setDeletingBranchId(null);
    }
  };

  const tabButton = (id: typeof subTab, label: string, icon?: React.ReactNode) => (
    <button
      type="button"
      onClick={() => setSubTab(id)}
      aria-current={subTab === id ? 'page' : undefined}
      className={[
        'ds-motion inline-flex min-h-11 items-center gap-1.5 border-b-2 px-4',
        'transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2',
        subTab === id ? 'border-ember' : 'border-transparent hover:bg-con-surface-2',
      ].join(' ')}
    >
      {icon}
      <Text variant="label" tone={subTab === id ? 'ember' : 'secondary'} as="span">{label}</Text>
    </button>
  );

  return (
    <div className="space-y-4">
      <div className="flex border-b border-con-line">
        {tabButton('branches', t.branch_tab)}
        {tabButton(
          'import',
          isRTL ? 'استيراد بيانات الفروع' : 'Data import',
          <Upload className="size-3.5" aria-hidden="true" />,
        )}
      </div>

      {subTab === 'import' ? (
        <BranchDataImportPanel
          branches={branches.map((b) => ({ id: b.id, nameEn: b.nameEn, nameAr: b.nameAr }))}
          lang={adminLang}
          disabled={isAccountant}
        />
      ) : null}

      {subTab === 'branches' ? (
      <>
      <Button
        label={isRTL ? 'افتح خريطة التوصيل لكل الفروع' : 'Open the delivery map for all branches'}
        leading={<MapIcon className="size-4" aria-hidden="true" />}
        onClick={() => setDeliveryMap({ branchId: null })}
      />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {branches.map((branch) => (
          <BranchCard
            key={branch.id}
            branch={branch}
            products={products}
            adminLang={adminLang}
            isAccountant={isAccountant}
            deleting={deletingBranchId === branch.id}
            hasZone={Boolean(zoneForBranch(branch.id))}
            isProductAvailableInBranch={isProductAvailableInBranch}
            onUpdate={(patch) => updateBranchSettings(branch.id, patch)}
            onToggleProduct={(productId) => toggleProductAvailability(productId, branch.id)}
            onEdit={() => setEditBranchId(branch.id)}
            onOpenZone={() => setDeliveryMap({ branchId: branch.id })}
            onPauseDelivery={() => { setPauseError(null); setPauseBranchId(branch.id); }}
            onDelete={() => { void handleDeleteBranch(branch); }}
          />
        ))}
      </div>
      </>
      ) : null}

      {pauseBranch && (
        <PauseDeliveryDialog
          branchName={isRTL ? pauseBranch.nameAr : pauseBranch.nameEn}
          lang={adminLang}
          busy={pausing}
          error={pauseError}
          onCancel={() => { if (!pausing) setPauseBranchId(null); }}
          onConfirm={(m, r, n) => { void handlePauseDelivery(m, r, n); }}
        />
      )}

      {deliveryMap && (
        <Suspense fallback={null}>
          <DeliveryMapEditor
            branches={branches}
            zones={deliveryZones}
            focusBranchId={deliveryMap.branchId}
            disabled={isAccountant}
            isRTL={isRTL}
            onClose={() => setDeliveryMap(null)}
            onSave={saveBranchDeliveryZone}
            onClear={clearBranchDeliveryZone}
          />
        </Suspense>
      )}

      {editBranch && (
        <Suspense fallback={null}>
          <BranchEditModal
            branch={editBranch}
            disabled={isAccountant}
            isRTL={isRTL}
            onClose={() => setEditBranchId(null)}
            onSave={handleSaveBranch}
          />
        </Suspense>
      )}
    </div>
  );
};
