/** "A new version is available": update now, or later. Never forces anyone. */
import React from 'react';

import { useI18n } from '../../i18n/I18nProvider';
import { ConfirmDialog } from '../checkout/view/Dialog';
import type { UpdateOffer } from './useUpdateOffer';

export function UpdateModal({ offer }: { offer: UpdateOffer }) {
  const { t } = useI18n();
  return (
    <ConfirmDialog
      visible
      title={t('updateTitle')}
      message={t('updateBody')}
      confirmLabel={t('updateNow')}
      cancelLabel={t('updateLater')}
      onConfirm={offer.update}
      onCancel={offer.later}
    />
  );
}
