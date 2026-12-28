'use client';
import { useEffect } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useCozyAccount } from '@/hooks/useCozyAccount';
import { usePlanSync } from '@/hooks/usePlanSync';
import { enterProfile, onProfileSwitchedElsewhere, pageProfileId } from '@/services/cozyProfile';
import { persistCloudProviderEnabled } from '@/services/sync/cloudSyncActivation';
import { catchUpCozyDrive } from '@/services/sync/providers/cozy/CozyProvider';
import { isCozyDriveReady, restoreKeptDrives } from '@/services/sync/providers/cozy/cozyDrive';
import { useTranslation } from '@/hooks/useTranslation';
import { useLibraryStore } from '@/store/libraryStore';
import { useSettingsStore } from '@/store/settingsStore';
import { eventDispatcher } from '@/utils/event';

const REMINDED = 'cozy-drive-reminded';

const reopen = () => {
  // A book of the other account cannot be reopened.
  if (window.location.pathname.startsWith('/reader')) window.location.assign('/library');
  else window.location.reload();
};

/** Shows the signed-in account's own data, and turns its cloud sync on. */
export default function CozyAccountBridge() {
  const _ = useTranslation();
  const { envConfig } = useEnv();
  const account = useCozyAccount();
  const settingsLoaded = useSettingsStore((state) => !!state.settings?.version);
  const syncEnabled = useSettingsStore((state) => !!state.settings?.cozy?.enabled);
  const uid = account?.uid ?? '';
  const booksWaiting = useLibraryStore(
    (state) =>
      state.library.filter((book) => !book.deletedAt && book.downloadedAt && !book.uploadedAt)
        .length,
  );

  usePlanSync(uid && uid === pageProfileId() ? uid : '');

  useEffect(() => onProfileSwitchedElsewhere(reopen), []);

  useEffect(() => {
    // The sign-in page switches by itself, after asking about books already on this device.
    if (account === undefined || window.location.pathname === '/auth') return;
    if (enterProfile(uid)) reopen();
  }, [account, uid]);

  useEffect(() => {
    if (!uid || uid !== pageProfileId() || !settingsLoaded || syncEnabled) return;
    void persistCloudProviderEnabled(envConfig, 'cozy', true);
  }, [uid, settingsLoaded, syncEnabled, envConfig]);

  useEffect(() => {
    if (!uid || uid !== pageProfileId()) return;
    // Connected in another browser since the last visit here.
    const restored = isCozyDriveReady() ? Promise.resolve(true) : restoreKeptDrives(uid);
    restored
      .then(catchUpCozyDrive)
      .catch((error) => console.warn('[cozy] drive catch-up failed', error));
  }, [uid]);

  useEffect(() => {
    if (!uid || uid !== pageProfileId() || booksWaiting === 0) return;
    if (window.location.pathname !== '/library' || isCozyDriveReady()) return;
    if (sessionStorage.getItem(REMINDED) === uid) return;
    sessionStorage.setItem(REMINDED, uid);
    void eventDispatcher.dispatch('toast', {
      type: 'info',
      timeout: 6000,
      message: _(
        '{{count}} book(s) will be saved once you connect your cloud drive in your account.',
        {
          count: booksWaiting,
        },
      ),
    });
  }, [uid, booksWaiting, _]);

  return null;
}
