// OneDrive as a home for a Cozy account's books. Everything is in the app's own folder,
// "Apps/Cozy Reader", the only one it may open.
import { FileSyncError } from '@/services/sync/file/provider';
import {
  exchangeCode,
  refreshAccessToken,
  type TokenSet,
} from '@/services/sync/providers/oauth/tokenEndpoint';
import { contentUrl, itemUrl } from '@/services/sync/providers/onedrive/graphRest';
import { MICROSOFT_TOKEN_ENDPOINT } from '@/services/sync/providers/onedrive/microsoftOAuthConfig';
import {
  createOneDriveProvider,
  type FetchFn,
  type OneDriveAuth,
} from '@/services/sync/providers/onedrive/OneDriveProvider';
import {
  consumeWebOAuthState,
  consumeWebPkceVerifier,
  oneDriveWebRedirectUri,
} from '@/services/sync/providers/onedrive/webAuthCodeFlow';
import type { CozyDrive } from './cozyDrive';

/** Cozy Reader's own Microsoft app; Readest's does not accept this site. */
export const cozyMicrosoftClientId = () =>
  process.env['NEXT_PUBLIC_MICROSOFT_CLIENT_ID'] || undefined;

const plainFetch = (input: string, init?: RequestInit) => fetch(input, init);

/** Finishes the sign-in Microsoft returned from. Throws 'cancelled' when it was declined. */
export const takeOneDriveTokens = async (search: string): Promise<TokenSet> => {
  const expectedState = consumeWebOAuthState();
  const verifier = consumeWebPkceVerifier();
  const params = new URLSearchParams(search);
  const code = params.get('code');
  const clientId = cozyMicrosoftClientId();
  if (!clientId || !expectedState || params.get('state') !== expectedState)
    throw new Error('state mismatch');
  if (params.get('error') === 'access_denied') throw new Error('cancelled');
  if (!code || !verifier) throw new Error(params.get('error') ?? 'missing code');
  return exchangeCode(
    {
      code,
      verifier,
      clientId,
      redirectUri: oneDriveWebRedirectUri(),
      tokenEndpoint: MICROSOFT_TOKEN_ENDPOINT,
    },
    plainFetch,
  );
};

export const renewOneDriveTokens = async (refreshToken: string): Promise<TokenSet> => {
  const clientId = cozyMicrosoftClientId() ?? '';
  const tokens = await refreshAccessToken(
    { refreshToken, clientId, tokenEndpoint: MICROSOFT_TOKEN_ENDPOINT },
    plainFetch,
  );
  return { ...tokens, refreshToken: tokens.refreshToken ?? refreshToken };
};

/** The app folder is already called Cozy Reader; OneDrive refuses some characters in names. */
export const oneDrivePath = (path: string) =>
  path
    .replace(/^\/Cozy Reader(?=\/)/, '')
    .split('/')
    .map((name) =>
      name
        .replace(/["*:<>?\\|]/g, '_')
        .trim()
        .replace(/\.+$/, ''),
    )
    .join('/');

export const createCozyOneDrive = (auth: OneDriveAuth, fetchFn: FetchFn): CozyDrive => {
  const drive = createOneDriveProvider(auth, fetchFn);
  const get = async (url: string) =>
    fetchFn(url, { headers: { Authorization: `Bearer ${await auth.getAccessToken()}` } });

  return {
    async readBinary(path) {
      const target = oneDrivePath(path);
      const found = await get(itemUrl(target));
      if (found.status === 404) return null;
      if (!found.ok) throw new FileSyncError(`OneDrive read ${found.status}`, 'NETWORK');
      // Browsers may not follow the redirect Graph answers an authorized download with, so ask
      // for the address first. Microsoft plans to retire these addresses and send the file
      // itself, hence the second way.
      const address = ((await found.json()) as Record<string, string | undefined>)[
        '@microsoft.graph.downloadUrl'
      ];
      let file = address ? await plainFetch(address).catch(() => null) : null;
      if (!file?.ok) file = await get(contentUrl(target));
      if (!file.ok) throw new FileSyncError(`OneDrive download ${file.status}`, 'NETWORK');
      return file.arrayBuffer();
    },
    writeBinary: (path, body, type) => drive.writeBinary(oneDrivePath(path), body, type),
    deleteDir: (path) => drive.deleteDir(oneDrivePath(path)),
  };
};
