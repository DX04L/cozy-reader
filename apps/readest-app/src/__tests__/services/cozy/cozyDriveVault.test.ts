import { beforeEach, afterEach, expect, test, vi } from 'vitest';
import {
  forgetDrive,
  keepableDrives,
  keepDrive,
  listDrives,
  openDrive,
} from '@/services/cozyDriveVault';

const PROJECT = 'cozy-test';
const ORIGIN = 'https://cozy.example';
type Fields = Record<string, { stringValue: string }>;

// The Firestore documents, and what the parts of Google and Microsoft used here answer.
let grants: Map<string, Fields>;
let admitted: number;
let drive: { status: number; email: string };
let refresh: () => Response;
const tokenRequests: URLSearchParams[] = [];
const revoked: string[] = [];

vi.mock('@/services/cozyEntry', () => ({
  cozyServiceAccount: () => ({ project_id: PROJECT }),
  connectAsServer: async () => ({
    request: async (url: string, body?: { writes: [Write] }) => {
      if (!body) {
        const fields = grants.get(url.split('/driveGrants/')[1]!);
        return fields ? Response.json({ fields }) : new Response(null, { status: 404 });
      }
      const [{ update, updateMask }] = body.writes;
      const uid = update.name.split('/driveGrants/')[1]!;
      const fields = { ...grants.get(uid) };
      for (const path of updateMask.fieldPaths) {
        if (update.fields[path]) fields[path] = update.fields[path]!;
        else delete fields[path];
      }
      grants.set(uid, fields);
      return Response.json({});
    },
  }),
}));
type Write = { update: { name: string; fields: Fields }; updateMask: { fieldPaths: string[] } };

const login = (uid: string, email = `${uid}@example.com`) =>
  `x.${btoa(JSON.stringify({ sub: uid, email }))}.x`;
const connect = (uid: string, kind: 'gdrive' | 'onedrive') =>
  keepDrive(login(uid), kind, { code: 'c', verifier: 'v', origin: ORIGIN });

beforeEach(() => {
  grants = new Map();
  admitted = 404;
  drive = { status: 200, email: 'ann@example.com' };
  refresh = () => Response.json({ access_token: 'renewed', expires_in: 3600 });
  tokenRequests.length = 0;
  revoked.length = 0;
  vi.stubEnv('NEXT_PUBLIC_COZY_GOOGLE_CLIENT_ID', 'g-id');
  vi.stubEnv('COZY_GOOGLE_CLIENT_SECRET', 'g-secret');
  vi.stubEnv('NEXT_PUBLIC_MICROSOFT_CLIENT_ID', 'm-id');
  vi.stubEnv('COZY_MICROSOFT_CLIENT_SECRET', 'm-secret');
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (url.includes('/files/drive-access-check')) return new Response(null, { status: admitted });
    if (url.endsWith('/revoke')) {
      revoked.push((init!.body as URLSearchParams).get('token')!);
      return new Response();
    }
    if (url.endsWith('/token')) {
      const form = new URLSearchParams(String(init!.body));
      tokenRequests.push(form);
      if (form.get('grant_type') === 'refresh_token') return refresh();
      return Response.json({ access_token: 'first', refresh_token: 'lasting', expires_in: 3600 });
    }
    if (url.includes('/drive/v3/about'))
      return Response.json({ user: { emailAddress: drive.email } }, { status: drive.status });
    if (new URL(url).hostname === 'graph.microsoft.com')
      return Response.json({ userPrincipalName: 'ann@outlook.com' });
    throw new Error(`Unexpected request: ${url}`);
  });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test('a drive connected once opens in any browser of the account', async () => {
  await connect('ann', 'gdrive');
  const access = await connect('ann', 'onedrive');
  expect(access).toMatchObject({ accessToken: 'first', owner: 'ann@outlook.com' });
  expect(access).not.toHaveProperty('refreshToken');
  expect(Object.fromEntries(tokenRequests[0]!)).toMatchObject({
    code_verifier: 'v',
    client_secret: 'g-secret',
    redirect_uri: `${ORIGIN}/drive-callback`,
  });
  expect(await listDrives(login('ann'))).toEqual({
    active: 'onedrive',
    drives: [
      { kind: 'gdrive', owner: undefined },
      { kind: 'onedrive', owner: 'ann@outlook.com' },
    ],
  });
  expect(await openDrive(login('ann'), 'gdrive')).toMatchObject({ accessToken: 'renewed' });
  expect(tokenRequests.at(-1)!.get('refresh_token')).toBe('lasting');
  expect(await listDrives(login('ben'))).toEqual({ active: null, drives: [] });
});

test('the database alone does not give the access away', async () => {
  await connect('ann', 'onedrive');
  expect(JSON.stringify(grants.get('ann'))).not.toContain('lasting');
  // Copied to another account, or read with another secret, the entry does not open.
  grants.set('ben', grants.get('ann')!);
  await expect(openDrive(login('ben'), 'onedrive')).rejects.toThrow('not_connected');
  vi.stubEnv('COZY_MICROSOFT_CLIENT_SECRET', 'replaced');
  await expect(openDrive(login('ann'), 'onedrive')).rejects.toThrow('not_connected');
  expect(tokenRequests).toHaveLength(1);
});

test('a login that may not use its library gets nothing', async () => {
  await connect('ann', 'gdrive');
  admitted = 403;
  await expect(openDrive(login('ann'), 'gdrive')).rejects.toThrow('signed_out');
  await expect(listDrives(login('ann'))).rejects.toThrow('signed_out');
  await expect(listDrives('nonsense')).rejects.toThrow('signed_out');
  await expect(listDrives(login('../ann'))).rejects.toThrow('signed_out');
});

test.each([
  ['mismatch', { status: 200, email: 'someone@example.com' }],
  ['refused', { status: 403, email: '' }],
])('Google access that cannot be used is given back: %s', async (reason, answer) => {
  drive = answer;
  await expect(connect('ann', 'gdrive')).rejects.toThrow(reason);
  expect(revoked).toEqual(['lasting']);
  expect(grants.size).toBe(0);
});

test('a replaced access is kept, and one the provider ended is dropped', async () => {
  await connect('ann', 'onedrive');
  refresh = () => Response.json({ access_token: 'a', refresh_token: 'next', expires_in: 3600 });
  await openDrive(login('ann'), 'onedrive');
  // Our own secret having expired says nothing about the person's connection.
  refresh = () => Response.json({ error: 'invalid_client' }, { status: 401 });
  await expect(openDrive(login('ann'), 'onedrive')).rejects.toThrow('invalid_client');
  expect(tokenRequests.at(-1)!.get('refresh_token')).toBe('next');
  refresh = () => Response.json({ error: 'invalid_grant' }, { status: 400 });
  await expect(openDrive(login('ann'), 'onedrive')).rejects.toThrow('not_connected');
  expect((await listDrives(login('ann'))).drives).toEqual([]);
});

test('disconnecting ends the access everywhere', async () => {
  await connect('ann', 'gdrive');
  await forgetDrive(login('ann'), 'gdrive');
  expect(revoked).toEqual(['lasting']);
  await expect(openDrive(login('ann'), 'gdrive')).rejects.toThrow('not_connected');
});

test('without its secret a drive is connected per browser as before', () => {
  expect(keepableDrives()).toEqual(['gdrive', 'onedrive']);
  vi.stubEnv('COZY_GOOGLE_CLIENT_SECRET', '');
  expect(keepableDrives()).toEqual(['onedrive']);
});
