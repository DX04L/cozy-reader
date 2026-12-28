import type { User, UserCredential } from '@firebase/auth';
import { cozyFirebase, cozyFirebaseConfig } from './cozyFirebase';
import { aboutUrl } from './sync/providers/gdrive/driveRest';
import { saveGoogleDriveGrant, type CozyDriveKind } from './sync/providers/cozy/cozyDrive';

export type CozyRole = 'user' | 'admin' | 'superuser';
export type CozyAccount = {
  uid: string;
  email: string;
  name: string;
  role: CozyRole;
  /** The drive this account has connected before, on any device. */
  drive?: CozyDriveKind;
};
export type CozySignInError = 'cancelled' | 'disabled' | 'closed' | 'failed';
export type CozyDriveError = 'cancelled' | 'mismatch' | 'refused' | 'failed';

export const isCozyAccountEnabled = () => cozyFirebaseConfig() !== null;

const CANCELLED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];
const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const RECHECK_MS = 5 * 60 * 1000;
const codeOf = (error: unknown) => (error as { code?: string } | null)?.code ?? '';

const listeners = new Set<(account: CozyAccount | null) => void>();
let current: CozyAccount | null = null;
// False until the first answer, which may be that nobody is signed in.
let known = false;
let signingIn = false;
let started = false;

function publish(account: CozyAccount | null) {
  current = account;
  known = true;
  listeners.forEach((listener) => listener(account));
}

const toAccount = (user: User, data?: Record<string, unknown>): CozyAccount => ({
  uid: user.uid,
  email: user.email ?? '',
  name: String(data?.['name'] || user.displayName || user.email || ''),
  role: (data?.['role'] as CozyRole) ?? 'user',
  drive: data?.['drive'] as CozyDriveKind | undefined,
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
  } catch (error) {
    if (signingIn || auth.currentUser?.uid !== user.uid) return;
    // The trusted site this login came from has been switched off.
    if (codeOf(error) === 'permission-denied') {
      await authSdk.signOut(auth);
      publish(null);
    } else publish(current?.uid === user.uid ? current : toAccount(user));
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

export const currentCozyAccount = () => current;

/** Calls back with the signed-in account as soon as it is known and whenever it changes. */
export function watchCozyAccount(listener: (account: CozyAccount | null) => void) {
  if (!isCozyAccountEnabled()) return () => {};
  listeners.add(listener);
  if (known) listener(current);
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

async function signInWith(
  open: (firebase: Awaited<ReturnType<typeof cozyFirebase>>) => Promise<UserCredential>,
): Promise<CozyAccount> {
  signingIn = true;
  try {
    const firebase = await cozyFirebase();
    const { auth, authSdk } = firebase;
    const { user } = await open(firebase);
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
    if (CANCELLED.includes(code)) reason = 'cancelled';
    else if ((error as Error).message === 'disabled') reason = 'disabled';
    else if (code === 'permission-denied') reason = 'closed';
    else console.warn('Cozy sign-in failed', code || error);
    throw new Error(reason);
  } finally {
    signingIn = false;
  }
}

/** Opens the Google popup. Call from a click, with cozyFirebase() already loaded. */
export async function signInToCozy(): Promise<CozyAccount> {
  return signInWith(({ auth, authSdk }) => {
    const provider = new authSdk.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return authSdk.signInWithPopup(auth, provider);
  });
}

/** Signs in with the one-time token a trusted site's login was exchanged for (cozyEntry). */
export async function signInToCozyWithToken(token: string): Promise<CozyAccount> {
  return signInWith(({ auth, authSdk }) => authSdk.signInWithCustomToken(auth, token));
}

/** Remembers which drive the account uses, so signing in elsewhere can skip that question. */
export async function recordCozyDrive(drive: CozyDriveKind) {
  const { auth, db, store } = await cozyFirebase();
  await auth.authStateReady();
  if (!auth.currentUser) throw new Error('signed out');
  await store.updateDoc(store.doc(db, 'users', auth.currentUser.uid), {
    drive,
    lastLoginAt: store.serverTimestamp(),
  });
  if (current) publish({ ...current, drive });
}

/**
 * Asks Google for access to the files this app creates in the account's own Drive. Call from a
 * click, with cozyFirebase() already loaded. The access lasts about an hour.
 */
export async function connectCozyDrive(): Promise<void> {
  signingIn = true;
  try {
    const { auth, authSdk } = await cozyFirebase();
    const user = auth.currentUser;
    if (!user) throw new Error('signed out');
    const provider = new authSdk.GoogleAuthProvider();
    provider.addScope(DRIVE_FILE_SCOPE);
    provider.setCustomParameters({ login_hint: user.email ?? '' });
    const result = await authSdk.reauthenticateWithPopup(user, provider);
    const token = authSdk.GoogleAuthProvider.credentialFromResult(result)?.accessToken;
    if (!token) throw new Error('no access token');
    // The person can leave the Drive box unticked, and still get a token.
    const check = await fetch(aboutUrl(), { headers: { Authorization: `Bearer ${token}` } });
    if (check.status === 403) {
      console.warn('Google Drive refused access', await check.text());
      throw new Error('refused');
    }
    if (!check.ok) throw new Error(`Google Drive ${check.status}`);
    await recordCozyDrive('gdrive');
    saveGoogleDriveGrant(user.uid, token);
  } catch (error) {
    const code = codeOf(error);
    let reason: CozyDriveError = 'failed';
    if (CANCELLED.includes(code)) reason = 'cancelled';
    else if (code === 'auth/user-mismatch') reason = 'mismatch';
    else if ((error as Error).message === 'refused') reason = 'refused';
    else console.warn('Google Drive connection failed', code || error);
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
