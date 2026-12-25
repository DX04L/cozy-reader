// The signed-in account's own cloud drive, which holds its book files. Google Drive is the
// only kind so far; OneDrive would add a kind here and a button in CozyDriveChooser.
import { pageProfileId } from '@/services/cozyProfile';
import { FileSyncError, type FileSyncProvider } from '@/services/sync/file/provider';
import {
  createGoogleDriveProvider,
  type FetchFn,
} from '@/services/sync/providers/gdrive/GoogleDriveProvider';

export type CozyDriveKind = 'gdrive';

const KEY = 'cozy.drive';
// Google grants an hour; browsers get no way to renew it without asking again.
const LIFETIME_MS = 55 * 60 * 1000;

type Grant = { uid: string; kind: CozyDriveKind; token: string; expiresAt: number };

export const saveCozyDriveGrant = (uid: string, kind: CozyDriveKind, token: string) =>
  localStorage.setItem(
    KEY,
    JSON.stringify({ uid, kind, token, expiresAt: Date.now() + LIFETIME_MS } satisfies Grant),
  );

export const clearCozyDriveGrant = () => localStorage.removeItem(KEY);

const readGrant = (): Grant | null => {
  try {
    const grant = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Grant | null;
    return grant && grant.uid === pageProfileId() && Date.now() < grant.expiresAt ? grant : null;
  } catch {
    return null;
  }
};

export const isCozyDriveReady = () => readGrant() !== null;

/** Cozy's cloud keeps syncing progress and notes while the drive for its files waits. */
export const canSendBookFiles = (backend: string) => backend !== 'cozy' || isCozyDriveReady();

const NOT_CONNECTED = 'Google Drive is not connected';

export const cozyDriveToken = async (): Promise<string> => {
  const grant = readGrant();
  // Not AUTH_FAILED: that code would also stop the progress and notes sync.
  if (!grant) throw new FileSyncError(NOT_CONNECTED, 'NETWORK');
  return grant.token;
};

export const cozyDriveFetch: FetchFn = async (input, init) => {
  const response = await fetch(input, init);
  if (response.status === 401) clearCozyDriveGrant();
  return response;
};

const keepSyncing = async <T>(action: () => Promise<T>): Promise<T> => {
  try {
    return await action();
  } catch (error) {
    if (error instanceof FileSyncError && error.code === 'AUTH_FAILED')
      throw new FileSyncError(error.message, 'NETWORK', error.status);
    throw error;
  }
};

export type CozyDrive = Pick<FileSyncProvider, 'readBinary' | 'writeBinary' | 'deleteDir'>;

export const createCozyDrive = (): CozyDrive => {
  const drive = createGoogleDriveProvider({ getAccessToken: cozyDriveToken }, cozyDriveFetch);
  return {
    readBinary: (path) => keepSyncing(() => drive.readBinary(path)),
    writeBinary: (path, body, type) => keepSyncing(() => drive.writeBinary(path, body, type)),
    deleteDir: (path) => keepSyncing(() => drive.deleteDir(path)),
  };
};
