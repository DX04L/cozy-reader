// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import {
  activeCozyDrive,
  clearCozyDriveGrants,
  cozyDriveFetch,
  cozyDriveOwner,
  cozyDriveToken,
  createCozyDrive,
  isCozyDriveReady,
  restoreKeptDrives,
  saveGoogleDriveGrant,
  saveKeptGrant,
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

test('without its app ID, OneDrive is off and Google Drive gets new files', async () => {
  saveOneDriveGrant('ann', tokens());
  vi.stubEnv('NEXT_PUBLIC_MICROSOFT_CLIENT_ID', '');
  expect(activeCozyDrive()).toBeNull();
  expect(isCozyDriveReady()).toBe(false);
  await expect(cozyDriveToken('onedrive')).rejects.toMatchObject({ code: 'NETWORK' });
  saveGoogleDriveGrant('ann', 'google');
  vi.stubEnv('NEXT_PUBLIC_MICROSOFT_CLIENT_ID', 'cozy-app');
  saveOneDriveGrant('ann', tokens());
  vi.stubEnv('NEXT_PUBLIC_MICROSOFT_CLIENT_ID', '');
  expect(activeCozyDrive()).toBe('gdrive');
  expect(isCozyDriveReady()).toBe(true);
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
    new URL(url).host === 'graph.microsoft.com'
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
      if (new URL(url).host === 'files.example') return new Response(null, { status: 401 });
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

const vault = vi.hoisted(() => ({ list: vi.fn(), open: vi.fn() }));
vi.mock('@/services/cozyDriveConnect', () => ({
  listKeptDrives: vault.list,
  openKeptDrive: vault.open,
}));

test('a drive the server keeps is ready in a new browser, and stays so', async () => {
  vault.list.mockResolvedValue({
    active: 'onedrive',
    drives: [{ kind: 'gdrive' }, { kind: 'onedrive', owner: 'ann@outlook.com' }],
  });
  expect(await restoreKeptDrives('ann')).toBe(true);
  expect(activeCozyDrive()).toBe('onedrive');
  expect(cozyDriveOwner('onedrive')).toBe('ann@outlook.com');
  // Files saved before are recorded without an owner for Google Drive.
  expect(cozyDriveOwner('gdrive')).toBeNull();

  vault.open.mockImplementation(async (kind) => ({
    accessToken: `for-${kind}`,
    expiresAt: Date.now() + HOUR,
  }));
  expect(
    await Promise.all([
      cozyDriveToken('gdrive'),
      cozyDriveToken('onedrive'),
      cozyDriveToken('onedrive'),
    ]),
  ).toEqual(['for-gdrive', 'for-onedrive', 'for-onedrive']);
  expect(vault.open).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(60 * 24 * HOUR);
  expect(isCozyDriveReady('gdrive')).toBe(true);
  await cozyDriveToken('gdrive');
  expect(vault.open).toHaveBeenCalledTimes(3);
});

test('a kept drive is given up only when its connection has ended', async () => {
  saveKeptGrant('ann', 'gdrive', { accessToken: 'old', expiresAt: Date.now() + HOUR });
  fetchMock.mockResolvedValue(new Response(null, { status: 401 }));
  await cozyDriveFetch('gdrive')('https://www.googleapis.com/x', {});
  vault.open.mockReset().mockRejectedValueOnce(new Error('unavailable'));
  await expect(cozyDriveToken('gdrive')).rejects.toMatchObject({ code: 'NETWORK' });
  expect(isCozyDriveReady('gdrive')).toBe(true);
  vault.open.mockRejectedValueOnce(new Error('not_connected'));
  await expect(cozyDriveToken('gdrive')).rejects.toMatchObject({ code: 'NETWORK' });
  expect(isCozyDriveReady('gdrive')).toBe(false);
});
