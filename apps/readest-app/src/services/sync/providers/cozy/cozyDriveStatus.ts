import type { TranslationFunc } from '@/hooks/useTranslation';
import { activeCozyDrive, COZY_DRIVES, isCozyDriveReady } from './cozyDrive';

/** One line on whether the account's book files can be saved now. */
export const cozyDriveStatus = (_: TranslationFunc) => {
  const kind = activeCozyDrive();
  return kind && isCozyDriveReady(kind)
    ? _('{{drive}} connected', { drive: COZY_DRIVES[kind] })
    : _('Cloud drive not connected');
};
