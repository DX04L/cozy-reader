// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

type Data = Record<string, unknown>;
const denied = () => Object.assign(new Error('denied'), { code: 'permission-denied' });
const user = {
  uid: 'u1',
  email: 'Reader@Example.com',
  displayName: 'Reader',
  metadata: { lastSignInTime: 'Fri, 25 Dec 2026 01:00:00 GMT' },
};
const auth: { currentUser: typeof user | null } = { currentUser: null };
let docs: Record<string, Data | Error | undefined>;
let authChanged: () => void;

const store = {
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  serverTimestamp: () => 'now',
  getDoc: vi.fn(async (path: string) => {
    const value = docs[path];
    if (value instanceof Error) throw value;
    return { data: () => value };
  }),
  setDoc: vi.fn(async (path: string, data: Data) => {
    docs[path] = data;
  }),
  updateDoc: vi.fn(async () => {}),
};
const setCustomParameters = vi.fn();
const authSdk = {
  GoogleAuthProvider: class {
    setCustomParameters = setCustomParameters;
  },
  signInWithPopup: vi.fn(async () => {
    auth.currentUser = user;
    return { user };
  }),
  signOut: vi.fn(async () => {
    auth.currentUser = null;
  }),
  onAuthStateChanged: (_auth: unknown, listener: () => void) => {
    authChanged = listener;
    listener();
  },
};

vi.mock('@/services/cozyFirebase', () => ({
  cozyFirebaseConfig: () => ({ projectId: 'demo' }),
  cozyFirebase: async () => ({ auth, authSdk, store, db: {} }),
}));

const load = () => import('@/services/cozyAccount');

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  auth.currentUser = null;
  docs = { 'config/superuser': denied() };
});
afterEach(() => vi.useRealTimers());

test('first sign-in always asks which account and creates an ordinary user', async () => {
  const account = await (await load()).signInToCozy();
  expect(setCustomParameters).toHaveBeenCalledWith({ prompt: 'select_account' });
  expect(account).toMatchObject({ uid: 'u1', role: 'user' });
  expect(store.setDoc).toHaveBeenCalledWith('users/u1', {
    email: 'reader@example.com',
    name: 'Reader',
    role: 'user',
    active: true,
    createdAt: 'now',
    lastLoginAt: 'now',
  });
});

test('a login that may read the Superuser marker is created as Superuser', async () => {
  docs['config/superuser'] = undefined;
  expect((await (await load()).signInToCozy()).role).toBe('superuser');
});

test('a later sign-in only moves the timestamp', async () => {
  docs['users/u1'] = { role: 'admin', active: true, name: 'Kept' };
  expect(await (await load()).signInToCozy()).toMatchObject({ role: 'admin', name: 'Kept' });
  expect(store.updateDoc).toHaveBeenCalledWith('users/u1', { lastLoginAt: 'now' });
  expect(store.setDoc).not.toHaveBeenCalled();
});

test('disabled accounts and closed sign-in are signed out again', async () => {
  docs['users/u1'] = { role: 'user', active: false };
  await expect((await load()).signInToCozy()).rejects.toThrow('disabled');
  expect(auth.currentUser).toBeNull();
  docs['users/u1'] = undefined;
  store.setDoc.mockRejectedValueOnce(denied());
  await expect((await load()).signInToCozy()).rejects.toThrow('closed');
  expect(auth.currentUser).toBeNull();
});

test('closing the popup is reported as a cancellation', async () => {
  authSdk.signInWithPopup.mockRejectedValueOnce({ code: 'auth/popup-closed-by-user' });
  await expect((await load()).signInToCozy()).rejects.toThrow('cancelled');
});

test('a saved login is restored, survives being offline, and ends when blocked', async () => {
  auth.currentUser = user;
  docs['users/u1'] = { role: 'admin', active: true };
  const listener = vi.fn();
  (await load()).watchCozyAccount(listener);
  await vi.waitFor(() => expect(listener.mock.lastCall?.[0]).toMatchObject({ role: 'admin' }));

  docs['users/u1'] = new Error('offline');
  authChanged();
  await vi.waitFor(() => expect(listener).toHaveBeenCalledTimes(2));
  expect(listener.mock.lastCall?.[0]).toMatchObject({ role: 'admin' });

  docs['users/u1'] = { role: 'admin', active: false };
  authChanged();
  await vi.waitFor(() => expect(listener.mock.lastCall?.[0]).toBeNull());
  expect(authSdk.signOut).toHaveBeenCalled();
});

test('forced logout ends only logins made before it', async () => {
  const signedInAt = Date.parse(user.metadata.lastSignInTime);
  const { watchCozyAccount } = await load();
  const listener = vi.fn();
  auth.currentUser = user;
  docs['users/u1'] = { active: true, forceLogoutAt: { toMillis: () => signedInAt - 5000 } };
  watchCozyAccount(listener);
  await vi.waitFor(() => expect(listener.mock.lastCall?.[0]).toMatchObject({ uid: 'u1' }));
  docs['users/u1'] = { active: true, forceLogoutAt: { toMillis: () => signedInAt + 5000 } };
  authChanged();
  await vi.waitFor(() => expect(listener.mock.lastCall?.[0]).toBeNull());
});

test('whoever asks after the first answer hears that nobody is signed in', async () => {
  const { watchCozyAccount } = await load();
  const first = vi.fn();
  watchCozyAccount(first);
  expect(first).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(first).toHaveBeenCalledWith(null));
  const later = vi.fn();
  watchCozyAccount(later);
  expect(later).toHaveBeenCalledWith(null);
});
