// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  activeCozyDrive,
  clearCozyDriveGrants,
  cozyDriveToken,
  createCozyDrive,
  isCozyDriveReady,
  saveGoogleDriveGrant,
  saveOneDriveGrant,
} from '@/services/sync/providers/cozy/cozyDrive';
import { oneDrivePath } from '@/services/sync/providers/cozy/cozyOneDrive';

const profile = vi.hoisted(() => ({ uid: 'ann' }));
vi.mock('@/services/cozyProfile', () => ({ pageProfileId: () => profile.uid }));

const HOUR = 3_600_000;
const tokens = () => ({
  accessToken: 'first',
  refreshToken: 'renew-1',
  expiresAt: Date.now() + HOUR,
});
const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv('NEXT_PUBLIC_MICROSOFT_CLIENT_ID', 'cozy-app');
  vi.stubGlobal('fetch', fetchMock);
  fetchMock.mockReset();
  clearCozyDriveGrants();
  profile.uid = 'ann';
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test('the drive connected last gets new files, and both stay readable', () => {
  saveGoogleDriveGrant('ann', 'google');
  saveOneDriveGrant('ann', tokens());
  expect(activeCozyDrive()).toBe('onedrive');
  expect(isCozyDriveReady('gdrive')).toBe(true);
  expect(isCozyDriveReady('onedrive')).toBe(true);
});

test('another account in the same browser cannot use the drive', async () => {
  saveOneDriveGrant('ann', tokens());
  profile.uid = 'ben';
  expect(isCozyDriveReady()).toBe(false);
  await expect(cozyDriveToken('onedrive')).rejects.toMatchObject({ code: 'NETWORK' });
});

test('OneDrive access is renewed once for simultaneous requests, until a day has passed', async () => {
  saveOneDriveGrant('ann', tokens());
  vi.advanceTimersByTime(2 * HOUR);
  fetchMock.mockImplementation(async () =>
    Response.json({ access_token: 'second', refresh_token: 'renew-2', expires_in: 3600 }),
  );
  expect(await Promise.all([cozyDriveToken('onedrive'), cozyDriveToken('onedrive')])).toEqual([
    'second',
    'second',
  ]);
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(String(fetchMock.mock.calls[0]![1]!.body)).toContain('client_id=cozy-app');
  vi.advanceTimersByTime(22 * HOUR);
  expect(isCozyDriveReady('onedrive')).toBe(false);
});

test('a failed renewal ends the connection only when Microsoft refuses it', async () => {
  saveOneDriveGrant('ann', tokens());
  vi.advanceTimersByTime(2 * HOUR);
  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await expect(cozyDriveToken('onedrive')).rejects.toMatchObject({ code: 'NETWORK' });
  expect(isCozyDriveReady('onedrive')).toBe(true);
  fetchMock.mockResolvedValueOnce(Response.json({ error: 'invalid_grant' }, { status: 400 }));
  await expect(cozyDriveToken('onedrive')).rejects.toMatchObject({ code: 'NETWORK' });
  expect(isCozyDriveReady('onedrive')).toBe(false);
});

test('a book is read from the address Graph gives, without sending the access token there', async () => {
  saveOneDriveGrant('ann', tokens());
  fetchMock.mockImplementation(async (url) =>
    url.startsWith('https://graph.microsoft.com')
      ? Response.json({ '@microsoft.graph.downloadUrl': 'https://files.example/one' })
      : new Response('book'),
  );
  const body = await createCozyDrive('onedrive').readBinary('/Cozy Reader/Books/A [1]/A.epub');
  expect(new TextDecoder().decode(body!)).toBe('book');
  expect(fetchMock.mock.calls[1]).toEqual(['https://files.example/one', undefined]);
});

test('a book is still read when that address is missing or refused', async () => {
  saveOneDriveGrant('ann', tokens());
  for (const address of [undefined, 'https://files.example/one']) {
    fetchMock.mockImplementation(async (url) => {
      if (url.startsWith('https://files.example')) return new Response(null, { status: 401 });
      if (url.endsWith(':/content')) return new Response('book');
      return Response.json({ '@microsoft.graph.downloadUrl': address });
    });
    const body = await createCozyDrive('onedrive').readBinary('/Cozy Reader/Books/A [1]/A.epub');
    expect(new TextDecoder().decode(body!)).toBe('book');
  }
  expect(isCozyDriveReady('onedrive')).toBe(true);
});

test('names OneDrive refuses are changed, inside the app folder', () => {
  expect(oneDrivePath('/Cozy Reader/Books/Why? Part 1: "A" [01]/Why? Part 1.epub')).toBe(
    '/Books/Why_ Part 1_ _A_ [01]/Why_ Part 1.epub',
  );
  expect(oneDrivePath('/Cozy Reader/Notes/End... ')).toBe('/Notes/End');
});
