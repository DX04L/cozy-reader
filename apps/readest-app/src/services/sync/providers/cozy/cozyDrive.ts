// The signed-in account's own cloud drives, which hold its book files. New files go to the one
// connected last; files already in the other stay there and are read from it.
import { listKeptDrives, openKeptDrive } from '@/services/cozyDriveConnect';
import { pageProfileId } from '@/services/cozyProfile';
import { FileSyncError, type FileSyncProvider } from '@/services/sync/file/provider';
import {
  createGoogleDriveProvider,
  type FetchFn,
} from '@/services/sync/providers/gdrive/GoogleDriveProvider';
import type { TokenSet } from '@/services/sync/providers/oauth/tokenEndpoint';
import { cozyMicrosoftClientId, createCozyOneDrive, renewOneDriveTokens } from './cozyOneDrive';

export const COZY_DRIVES = { gdrive: 'Google Drive', onedrive: 'OneDrive' } as const;
export type CozyDriveKind = keyof typeof COZY_DRIVES;

/** The drives people can use. OneDrive is off while its app ID is not set. */
export const offeredCozyDrives = () =>
  (Object.keys(COZY_DRIVES) as CozyDriveKind[]).filter(
    (kind) => kind !== 'onedrive' || cozyMicrosoftClientId() !== undefined,
  );

const KEY = 'cozy.drive';
const MINUTE_MS = 60 * 1000;
// How long a web page may use a drive that the server does not keep (cozyDriveVault.ts) before the person has to tap Connect again: Google gives
// one hour, Microsoft a day of renewals. Both are cut a little short.
const LIFETIME_MS: Record<CozyDriveKind, number> = {
  gdrive: 55 * MINUTE_MS,
  onedrive: (24 * 60 - 10) * MINUTE_MS,
};

type Grant = {
  accessToken: string;
  /** The drive's account, when it can differ from the signed-in one. */
  owner?: string;
  endsAt: number;
  /** OneDrive only: its access tokens are renewed until the grant ends. */
  tokens?: TokenSet;
  /** Kept by the server, which renews the access; until when this one works. */
  keptUntil?: number;
};
type Grants = { uid: string; active: CozyDriveKind } & Partial<Record<CozyDriveKind, Grant>>;

const readGrants = (): Grants | null => {
  try {
    const grants = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Grants | null;
    return grants?.active && grants.uid === pageProfileId() ? grants : null;
  } catch {
    return null;
  }
};
const saveGrants = (grants: Grants) => localStorage.setItem(KEY, JSON.stringify(grants));

const grantOf = (kind: CozyDriveKind): Grant | null => {
  const grant = offeredCozyDrives().includes(kind) ? readGrants()?.[kind] : null;
  return grant && (grant.keptUntil !== undefined || Date.now() < grant.endsAt) ? grant : null;
};

/** The drive that new files go to, once one has been connected in this browser. */
export const activeCozyDrive = (): CozyDriveKind | null => {
  const grants = readGrants();
  const offered = offeredCozyDrives();
  if (!grants || offered.includes(grants.active)) return grants?.active ?? null;
  return offered.find((kind) => grants[kind]) ?? null;
};

export function isCozyDriveReady(kind = activeCozyDrive()): boolean {
  return kind !== null && grantOf(kind) !== null;
}

const save = (uid: string, kind: CozyDriveKind, grant: Omit<Grant, 'endsAt'>) => {
  const before = readGrants();
  saveGrants({
    ...(before?.uid === uid ? before : {}),
    uid,
    active: kind,
    [kind]: { ...grant, endsAt: Date.now() + LIFETIME_MS[kind] },
  });
};
export const saveGoogleDriveGrant = (uid: string, accessToken: string) =>
  save(uid, 'gdrive', { accessToken });
export const saveOneDriveGrant = (uid: string, tokens: TokenSet, owner?: string) =>
  save(uid, 'onedrive', { accessToken: tokens.accessToken, tokens, owner });

export const saveKeptGrant = (
  uid: string,
  kind: CozyDriveKind,
  { accessToken, expiresAt, owner }: { accessToken: string; expiresAt: number; owner?: string },
) => save(uid, kind, { accessToken, owner, keptUntil: expiresAt });

/** Takes over the drives the server keeps for this account. Tells whether there are any. */
export async function restoreKeptDrives(uid: string): Promise<boolean> {
  const { active, drives } = await listKeptDrives();
  if (!active) return false;
  const saved = readGrants();
  const grants: Grants = { ...(saved?.uid === uid ? saved : {}), uid, active };
  for (const { kind, owner } of drives)
    if (grants[kind]?.keptUntil === undefined)
      grants[kind] = { accessToken: '', owner, endsAt: 0, keptUntil: 0 };
  saveGrants(grants);
  return true;
}

export const clearCozyDriveGrants = () => localStorage.removeItem(KEY);

export const dropGrant = (kind: CozyDriveKind) => {
  const grants = readGrants();
  if (grants) saveGrants({ ...grants, [kind]: undefined });
};

/** Cozy's cloud keeps syncing progress and notes while the drive for its files waits. */
export const canSendBookFiles = (backend: string) => backend !== 'cozy' || isCozyDriveReady();

export const isDriveKept = (kind: CozyDriveKind) => grantOf(kind)?.keptUntil !== undefined;

/** The account of a connected OneDrive, which can be any Microsoft account. */
export const cozyDriveOwner = (kind: CozyDriveKind) => grantOf(kind)?.owner ?? null;

// Not AUTH_FAILED: that code would also stop the progress and notes sync.
const notConnected = (kind: CozyDriveKind) =>
  new FileSyncError(`${COZY_DRIVES[kind]} is not connected`, 'NETWORK');

const renewing: Partial<Record<CozyDriveKind, Promise<string>>> = {};
const renewKept = async (kind: CozyDriveKind) => {
  try {
    const { accessToken, expiresAt } = await openKeptDrive(kind);
    const grants = readGrants();
    const grant = grants?.[kind];
    // Signed out, or disconnected, while waiting.
    if (grants && grant?.keptUntil !== undefined)
      saveGrants({ ...grants, [kind]: { ...grant, accessToken, keptUntil: expiresAt } });
    return accessToken;
  } catch (error) {
    // The person or the provider ended the access. Anything else may work the next time.
    if ((error as Error).message !== 'not_connected')
      throw new FileSyncError((error as Error).message, 'NETWORK');
    dropGrant(kind);
    throw notConnected(kind);
  }
};
const renew = async (grant: Grant) => {
  const refreshToken = grant.tokens?.refreshToken;
  try {
    if (!refreshToken) throw notConnected('onedrive');
    const tokens = await renewOneDriveTokens(refreshToken);
    const grants = readGrants();
    // Signed out, or connected again, while waiting.
    if (grants?.onedrive?.endsAt === grant.endsAt)
      saveGrants({
        ...grants,
        onedrive: { ...grant, accessToken: tokens.accessToken, tokens },
      });
    return tokens.accessToken;
  } catch (error) {
    // 4xx: Microsoft ended the access. Anything else may work the next time.
    const { status = 0 } = error as { status?: number };
    if (status < 400 || status >= 500 || status === 429)
      throw new FileSyncError((error as Error).message, 'NETWORK');
    dropGrant('onedrive');
    throw notConnected('onedrive');
  }
};

export const cozyDriveToken = async (kind: CozyDriveKind): Promise<string> => {
  const grant = grantOf(kind);
  if (!grant) throw notConnected(kind);
  const kept = grant.keptUntil !== undefined;
  const until = grant.keptUntil ?? grant.tokens?.expiresAt;
  if (until === undefined || Date.now() < until) return grant.accessToken;
  renewing[kind] ??= (kept ? renewKept(kind) : renew(grant)).finally(() => {
    delete renewing[kind];
  });
  return renewing[kind];
};

/** Forgets the drive when it no longer accepts the access it gave. */
export const cozyDriveFetch =
  (kind: CozyDriveKind): FetchFn =>
  async (input, init) => {
    const response = await fetch(input, init);
    if (response.status === 401) {
      const grants = readGrants();
      const grant = grants?.[kind];
      // The server can get new access, or finds out that the connection has ended.
      if (grants && grant?.keptUntil !== undefined)
        saveGrants({ ...grants, [kind]: { ...grant, keptUntil: 0 } });
      else dropGrant(kind);
    }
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

export const createCozyDrive = (kind: CozyDriveKind): CozyDrive => {
  const auth = { getAccessToken: () => cozyDriveToken(kind) };
  const fetchFn = cozyDriveFetch(kind);
  const drive =
    kind === 'onedrive'
      ? createCozyOneDrive(auth, fetchFn)
      : createGoogleDriveProvider(auth, fetchFn);
  return {
    readBinary: (path) => keepSyncing(() => drive.readBinary(path)),
    writeBinary: (path, body, type) => keepSyncing(() => drive.writeBinary(path, body, type)),
    deleteDir: (path) => keepSyncing(() => drive.deleteDir(path)),
  };
};
