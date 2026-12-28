// Server only. Keeps the lasting access to an account's own cloud drives, so a drive is connected
// once for every browser. The browser only ever gets access that ends within about an hour.
//
// The access is stored in Firestore `driveGrants/{uid}`, which no rule opens to anyone, encrypted
// with a key made from the provider's client secret. That secret is only in the Worker, and the
// providers refuse the access without it, so a copy of the database alone opens nothing.
import { cozyServiceAccount, connectAsServer } from './cozyEntry';
import { aboutUrl } from './sync/providers/gdrive/driveRest';
import { MICROSOFT_TOKEN_ENDPOINT } from './sync/providers/onedrive/microsoftOAuthConfig';
import { resolveOneDriveAccountLabel } from './sync/providers/onedrive/onedriveAuth';
import {
  requestTokens,
  TokenEndpointError,
  type TokenSet,
} from './sync/providers/oauth/tokenEndpoint';
import { DRIVE_CALLBACK } from './cozyDriveConnect';
import type { CozyDriveKind } from './sync/providers/cozy/cozyDrive';

export type VaultRefusal =
  | 'signed_out'
  | 'not_connected'
  | 'mismatch'
  | 'refused'
  | 'failed'
  | 'unavailable';
/** A refusal the browser is told about; anything else is only 'unavailable' to it. */
export class VaultError extends Error {
  constructor(readonly reason: VaultRefusal) {
    super(reason);
  }
}
const refuse = (reason: VaultRefusal): never => {
  throw new VaultError(reason);
};

const GOOGLE_REVOKE = 'https://oauth2.googleapis.com/revoke';
const providerOf = (kind: CozyDriveKind) =>
  kind === 'gdrive'
    ? {
        tokenEndpoint: 'https://oauth2.googleapis.com/token',
        clientId: process.env['NEXT_PUBLIC_COZY_GOOGLE_CLIENT_ID'],
        clientSecret: process.env['COZY_GOOGLE_CLIENT_SECRET'],
      }
    : {
        tokenEndpoint: MICROSOFT_TOKEN_ENDPOINT,
        clientId: process.env['NEXT_PUBLIC_MICROSOFT_CLIENT_ID'],
        clientSecret: process.env['COZY_MICROSOFT_CLIENT_SECRET'],
      };

/** The drives whose connection this server can keep. The others are connected per browser. */
export const keepableDrives = (): CozyDriveKind[] =>
  cozyServiceAccount()
    ? (['gdrive', 'onedrive'] as const).filter((kind) => {
        const { clientId, clientSecret } = providerOf(kind);
        return clientId && clientSecret;
      })
    : [];

const bytes = (text: string) => new TextEncoder().encode(text);

async function cipherKey(kind: CozyDriveKind) {
  const secret = await crypto.subtle.importKey(
    'raw',
    bytes(providerOf(kind).clientSecret!),
    'HKDF',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: bytes('cozy-drive-v1'), info: bytes(kind) },
    secret,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
/** Bound to its account and drive, so an entry copied to another account does not open. */
const cipher = (uid: string, kind: CozyDriveKind, iv: Uint8Array<ArrayBuffer>) => ({
  name: 'AES-GCM',
  iv,
  additionalData: bytes(`${uid}:${kind}`),
});

export async function seal(uid: string, kind: CozyDriveKind, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    cipher(uid, kind, iv),
    await cipherKey(kind),
    bytes(text),
  );
  return [iv, new Uint8Array(data)].map((part) => btoa(String.fromCharCode(...part))).join('.');
}
export async function unseal(uid: string, kind: CozyDriveKind, sealed: string): Promise<string> {
  const [iv, data] = sealed
    .split('.')
    .map((part) => Uint8Array.from(atob(part), (char) => char.charCodeAt(0)));
  return new TextDecoder().decode(
    await crypto.subtle.decrypt(cipher(uid, kind, iv!), await cipherKey(kind), data!),
  );
}

type Fields = Record<string, { stringValue?: string }>;
type Session = {
  uid: string;
  email: string;
  read(): Promise<Fields>;
  /** Writes the given fields and leaves the others; undefined removes one. */
  write(change: Record<string, string | undefined>): Promise<void>;
};

/** Admits a login that may use its own library right now, and connects as the server. */
export async function admitLogin(idToken: string) {
  const account = cozyServiceAccount() ?? refuse('unavailable');
  let claims: { sub?: string; email?: string } = {};
  try {
    const part = idToken.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/');
    claims = JSON.parse(atob(part));
  } catch {
    refuse('signed_out');
  }
  const uid = claims.sub ?? '';
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(uid)) refuse('signed_out');
  const documents = `https://firestore.googleapis.com/v1/projects/${account.project_id}/databases/(default)/documents`;
  // Firestore checks the token itself, then our rules: it has to be this account's, and the
  // account neither blocked nor logged out by an administrator. The document never exists.
  const check = await fetch(`${documents}/users/${uid}/files/drive-access-check`, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (check.status === 401 || check.status === 403) refuse('signed_out');
  if (check.status !== 404 && !check.ok) refuse('unavailable');

  const { request } = await connectAsServer(account);
  return { uid, email: (claims.email ?? '').toLowerCase(), documents, request };
}

async function admit(idToken: string): Promise<Session> {
  const { uid, email, documents, request } = await admitLogin(idToken);
  const name = `${documents.slice(documents.indexOf('projects/'))}/driveGrants/${uid}`;
  return {
    uid,
    email,
    async read() {
      const response = await request(`${documents}/driveGrants/${uid}`);
      if (response.status === 404) return {};
      if (!response.ok) refuse('unavailable');
      return ((await response.json()) as { fields?: Fields }).fields ?? {};
    },
    async write(change) {
      const fields = Object.fromEntries(
        Object.entries(change).flatMap(([key, value]) =>
          value === undefined ? [] : [[key, { stringValue: value }]],
        ),
      );
      const response = await request(`${documents}:commit`, {
        writes: [{ update: { name, fields }, updateMask: { fieldPaths: Object.keys(change) } }],
      });
      if (!response.ok) refuse('unavailable');
    },
  };
}

async function askForTokens(kind: CozyDriveKind, grant: Record<string, string>): Promise<TokenSet> {
  const { tokenEndpoint, clientId, clientSecret } = providerOf(kind);
  if (!clientId || !clientSecret) refuse('unavailable');
  const params = new URLSearchParams({
    ...grant,
    client_id: clientId!,
    client_secret: clientSecret!,
  });
  return requestTokens(tokenEndpoint, params, grant['code'] ? 'exchange' : 'refresh', (url, init) =>
    // This is a server; the shared code's empty Origin header is for the desktop app.
    fetch(url, {
      ...init,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    }),
  );
}

const forgetAtGoogle = (token: string) =>
  fetch(GOOGLE_REVOKE, { method: 'POST', body: new URLSearchParams({ token }) }).catch(() => null);

/** Makes sure Google gave access to its files, and to the drive of the signed-in account. */
async function checkGoogleDrive(accessToken: string, email: string) {
  const response = await fetch(aboutUrl(), { headers: { Authorization: `Bearer ${accessToken}` } });
  // The person can leave the Drive box unticked, and still get a token.
  if (response.status === 403) refuse('refused');
  if (!response.ok) refuse('failed');
  const { user } = (await response.json()) as { user?: { emailAddress?: string } };
  if (user?.emailAddress?.toLowerCase() !== email) refuse('mismatch');
}

export type DriveAccess = { accessToken: string; expiresAt: number; owner?: string };

/** Finishes a connection the person has just allowed, and keeps it. */
export async function keepDrive(
  idToken: string,
  kind: CozyDriveKind,
  { code, verifier, origin }: { code: string; verifier: string; origin: string },
): Promise<DriveAccess> {
  const session = await admit(idToken);
  const tokens = await askForTokens(kind, {
    grant_type: 'authorization_code',
    code,
    code_verifier: verifier,
    redirect_uri: `${origin}${DRIVE_CALLBACK}`,
  });
  const { accessToken, refreshToken, expiresAt } = tokens;
  let owner: string | undefined;
  if (kind === 'gdrive') {
    try {
      await checkGoogleDrive(accessToken, session.email);
    } catch (error) {
      await forgetAtGoogle(refreshToken ?? accessToken);
      throw error;
    }
  } else {
    owner =
      (await resolveOneDriveAccountLabel(accessToken, (url, init) => fetch(url, init)).catch(
        () => null,
      )) ?? undefined;
  }
  if (!refreshToken) return refuse('failed');
  await session.write({
    [kind]: await seal(session.uid, kind, refreshToken),
    [`${kind}Owner`]: owner,
    active: kind,
  });
  return { accessToken, expiresAt, owner };
}

/** Fresh access to a kept drive. */
export async function openDrive(idToken: string, kind: CozyDriveKind): Promise<DriveAccess> {
  const session = await admit(idToken);
  const sealed = (await session.read())[kind]?.stringValue ?? refuse('not_connected');
  const end = async () => {
    await session.write({ [kind]: undefined, [`${kind}Owner`]: undefined });
    return refuse('not_connected');
  };
  // Does not open after the client secret was replaced: connecting again is the way on.
  const refreshToken = await unseal(session.uid, kind, sealed).catch(end);
  let tokens: TokenSet;
  try {
    tokens = await askForTokens(kind, { grant_type: 'refresh_token', refresh_token: refreshToken });
  } catch (error) {
    if (error instanceof TokenEndpointError && error.code === 'invalid_grant') return end();
    throw error;
  }
  // Microsoft replaces it with every use; the earlier one keeps working until it expires.
  if (tokens.refreshToken && tokens.refreshToken !== refreshToken)
    await session.write({ [kind]: await seal(session.uid, kind, tokens.refreshToken) });
  return { accessToken: tokens.accessToken, expiresAt: tokens.expiresAt };
}

export type KeptDrives = {
  active: CozyDriveKind | null;
  drives: { kind: CozyDriveKind; owner?: string }[];
};

export async function listDrives(idToken: string): Promise<KeptDrives> {
  const fields = await (await admit(idToken)).read();
  const drives = keepableDrives()
    .filter((kind) => fields[kind]?.stringValue)
    .map((kind) => ({ kind, owner: fields[`${kind}Owner`]?.stringValue }));
  const last = fields['active']?.stringValue;
  const active = drives.find(({ kind }) => kind === last) ?? drives[0];
  return { active: active?.kind ?? null, drives };
}

/** Ends a connection for every browser. Files in the drive stay. */
export async function forgetDrive(idToken: string, kind: CozyDriveKind): Promise<void> {
  const session = await admit(idToken);
  const sealed = (await session.read())[kind]?.stringValue;
  await session.write({ [kind]: undefined, [`${kind}Owner`]: undefined });
  // Microsoft offers no way to end one app's access; without its copy here it cannot be used.
  if (sealed && kind === 'gdrive')
    await unseal(session.uid, kind, sealed).then(forgetAtGoogle, () => null);
}
