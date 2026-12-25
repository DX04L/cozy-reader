import type { User } from '@firebase/auth';
import { cozyFirebase, cozyFirebaseConfig } from './cozyFirebase';

export type CozyRole = 'user' | 'admin' | 'superuser';
export type CozyAccount = { uid: string; email: string; name: string; role: CozyRole };
export type CozySignInError = 'cancelled' | 'disabled' | 'closed' | 'failed';

export const isCozyAccountEnabled = () => cozyFirebaseConfig() !== null;

const RECHECK_MS = 5 * 60 * 1000;
const codeOf = (error: unknown) => (error as { code?: string } | null)?.code ?? '';

const listeners = new Set<(account: CozyAccount | null) => void>();
let current: CozyAccount | null = null;
let signingIn = false;
let started = false;

function publish(account: CozyAccount | null) {
  current = account;
  listeners.forEach((listener) => listener(account));
}

const toAccount = (user: User, data?: Record<string, unknown>): CozyAccount => ({
  uid: user.uid,
  email: user.email ?? '',
  name: String(data?.['name'] || user.displayName || user.email || ''),
  role: (data?.['role'] as CozyRole) ?? 'user',
});

const isEnded = (user: User, data: Record<string, unknown>) => {
  const forced = data['forceLogoutAt'] as { toMillis(): number } | undefined;
  const signedInAt = Date.parse(user.metadata.lastSignInTime ?? '');
  // lastSignInTime has whole seconds, so allow for the part that was cut off.
  return data['active'] !== true || (!!forced && signedInAt + 1000 <= forced.toMillis());
};

// Applies a block or forced logout made in the admin page. A network failure keeps the
// account, so reading offline does not sign anyone out.
async function refresh() {
  const { auth, authSdk, db, store } = await cozyFirebase();
  const user = auth.currentUser;
  if (signingIn) return;
  if (!user) return publish(null);
  try {
    const snapshot = await store.getDoc(store.doc(db, 'users', user.uid));
    if (signingIn || auth.currentUser?.uid !== user.uid) return;
    const data = snapshot.data();
    if (!data || isEnded(user, data)) {
      await authSdk.signOut(auth);
      return publish(null);
    }
    publish(toAccount(user, data));
  } catch {
    if (!signingIn && auth.currentUser?.uid === user.uid)
      publish(current?.uid === user.uid ? current : toAccount(user));
  }
}

function start() {
  if (started) return;
  started = true;
  void cozyFirebase()
    .then(({ auth, authSdk }) => {
      authSdk.onAuthStateChanged(auth, () => void refresh());
      setInterval(() => {
        if (document.visibilityState === 'visible') void refresh();
      }, RECHECK_MS);
    })
    .catch(() => {
      started = false;
    });
}

/** Calls back with the signed-in account now and whenever it changes. */
export function watchCozyAccount(listener: (account: CozyAccount | null) => void) {
  if (!isCozyAccountEnabled()) return () => {};
  listeners.add(listener);
  if (current) listener(current);
  start();
  return () => {
    listeners.delete(listener);
  };
}

async function recordSignIn(user: User): Promise<CozyAccount> {
  const { db, store } = await cozyFirebase();
  const ref = store.doc(db, 'users', user.uid);
  const now = store.serverTimestamp();
  const data = (await store.getDoc(ref)).data();
  if (data && data['active'] !== true) throw new Error('disabled');
  if (data) {
    await store.updateDoc(ref, { lastLoginAt: now });
    return toAccount(user, data);
  }
  const isSuperuser = await store.getDoc(store.doc(db, 'config', 'superuser')).then(
    () => true,
    (error) => {
      if (codeOf(error) === 'permission-denied') return false;
      throw error;
    },
  );
  const profile = {
    email: (user.email ?? '').toLowerCase(),
    name: (user.displayName ?? '').slice(0, 100),
    role: isSuperuser ? 'superuser' : 'user',
    active: true,
  };
  await store.setDoc(ref, { ...profile, createdAt: now, lastLoginAt: now });
  return toAccount(user, profile);
}

/** Opens the Google popup. Call from a click, with cozyFirebase() already loaded. */
export async function signInToCozy(): Promise<CozyAccount> {
  signingIn = true;
  try {
    const { auth, authSdk } = await cozyFirebase();
    const provider = new authSdk.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const { user } = await authSdk.signInWithPopup(auth, provider);
    try {
      const account = await recordSignIn(user);
      publish(account);
      return account;
    } catch (error) {
      await authSdk.signOut(auth);
      publish(null);
      throw error;
    }
  } catch (error) {
    const code = codeOf(error);
    let reason: CozySignInError = 'failed';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request')
      reason = 'cancelled';
    else if ((error as Error).message === 'disabled') reason = 'disabled';
    else if (code === 'permission-denied') reason = 'closed';
    else console.warn('Cozy sign-in failed', code || error);
    throw new Error(reason);
  } finally {
    signingIn = false;
  }
}

export async function signOutOfCozy() {
  const { auth, authSdk } = await cozyFirebase();
  await authSdk.signOut(auth);
  publish(null);
}
