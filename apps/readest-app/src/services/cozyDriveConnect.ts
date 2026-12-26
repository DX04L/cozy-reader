// The browser's side of connecting a cloud drive once for all browsers (cozyDriveVault.ts).
import type { DriveAccess, KeptDrives } from './cozyDriveVault';
import { cozyFirebase } from './cozyFirebase';
import type { CozyDriveKind } from './sync/providers/cozy/cozyDrive';
import { buildAuthUrl, createPkcePair } from './sync/providers/oauth/pkce';
import {
  MICROSOFT_AUTH_ENDPOINT,
  ONEDRIVE_SCOPE,
} from './sync/providers/onedrive/microsoftOAuthConfig';

export const isCozyDriveKind = (value: unknown): value is CozyDriveKind =>
  value === 'gdrive' || value === 'onedrive';

/** Where Google and Microsoft return to. Registered with both. */
export const DRIVE_CALLBACK = '/drive-callback';
const PENDING = 'cozy.drive-connect';
type Pending = { kind: CozyDriveKind; state: string; verifier: string; returnPath: string };

async function ask<T>(action: string, details: object = {}): Promise<T> {
  const { auth } = await cozyFirebase();
  await auth.authStateReady();
  if (!auth.currentUser) throw new Error('signed_out');
  const response = await fetch('/api/cozy/drive', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await auth.currentUser.getIdToken()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ action, ...details }),
    signal: AbortSignal.timeout(20_000),
  });
  const answer = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(answer.error ?? 'unavailable');
  return answer;
}

export const keepableCozyDrives = async (): Promise<CozyDriveKind[]> => {
  const response = await fetch('/api/cozy/drive');
  if (!response.ok) return [];
  return ((await response.json()) as { keepable: CozyDriveKind[] }).keepable;
};
export const listKeptDrives = () => ask<KeptDrives>('list');
export const openKeptDrive = (kind: CozyDriveKind) => ask<DriveAccess>('open', { kind });
export const forgetKeptDrive = (kind: CozyDriveKind) => ask<object>('forget', { kind });

/**
 * Goes to Google or Microsoft in the whole window: neither may be shown in a frame. Comes back
 * to DRIVE_CALLBACK, in `framedBy`'s frame again when it started there. Never resolves.
 */
export async function beginDriveConnect(
  kind: CozyDriveKind,
  { returnPath, email, framedBy }: { returnPath: string; email: string; framedBy: string | null },
): Promise<never> {
  const { verifier, challenge } = await createPkcePair();
  const state = crypto.randomUUID() + (framedBy ? `.${framedBy}` : '');
  const pending: Pending = { kind, state, verifier, returnPath };
  sessionStorage.setItem(PENDING, JSON.stringify(pending));
  const google = kind === 'gdrive';
  const url = buildAuthUrl({
    // Written out: the build fills in only names it can read.
    clientId: (google
      ? process.env['NEXT_PUBLIC_COZY_GOOGLE_CLIENT_ID']
      : process.env['NEXT_PUBLIC_MICROSOFT_CLIENT_ID'])!,
    redirectUri: `${window.location.origin}${DRIVE_CALLBACK}`,
    scope: google ? 'https://www.googleapis.com/auth/drive.file' : ONEDRIVE_SCOPE,
    challenge,
    state,
    authEndpoint: google ? 'https://accounts.google.com/o/oauth2/v2/auth' : MICROSOFT_AUTH_ENDPOINT,
    // Google gives lasting access only when asked for consent again.
    extraParams: google
      ? { access_type: 'offline', prompt: 'consent', login_hint: email }
      : { prompt: 'select_account' },
  });
  // Another site's window lets us set its address, but not call assign().
  if (framedBy) window.top!.location.href = url;
  else window.location.assign(url);
  return new Promise<never>(() => {});
}

export type DriveReturn = { kind: CozyDriveKind; returnPath: string; access: DriveAccess };
/** Where to go on after a return that brought no connection. */
export class DriveConnectError extends Error {
  constructor(
    reason: string,
    readonly kind?: CozyDriveKind,
    readonly returnPath = '/library',
  ) {
    super(reason);
  }
}

/** Finishes what beginDriveConnect started. The code in the address works once. */
export async function finishDriveConnect(search: string): Promise<DriveReturn> {
  const pending = JSON.parse(sessionStorage.getItem(PENDING) ?? 'null') as Pending | null;
  sessionStorage.removeItem(PENDING);
  const params = new URLSearchParams(search);
  if (!pending || params.get('state') !== pending.state) throw new DriveConnectError('state');
  const { kind, verifier, returnPath } = pending;
  try {
    if (params.get('error') === 'access_denied') throw new Error('cancelled');
    const code = params.get('code');
    if (!code) throw new Error(params.get('error') ?? 'failed');
    return { kind, returnPath, access: await ask<DriveAccess>('keep', { kind, code, verifier }) };
  } catch (error) {
    throw new DriveConnectError((error as Error).message, kind, returnPath);
  }
}
