// Runs in the Firestore emulator; see README.md. Not part of the app's test suite.
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, test } from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc,
} from 'firebase/firestore';

const rules = readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8').replace(
  "'SUPERUSER_EMAILS'",
  "'owner@example.com'",
);
let env;
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-cozy', firestore: { rules } });
});
after(() => env.cleanup());

const NOW = Math.floor(Date.now() / 1000);
const as = (uid, email = `${uid}@example.com`, token = {}) =>
  env
    .authenticatedContext(uid, {
      email,
      email_verified: true,
      auth_time: NOW,
      firebase: { sign_in_provider: 'google.com' },
      ...token,
    })
    .firestore();
const owner = () => as('owner', 'Owner@example.com');
const profile = (email, extra = {}) => ({
  email, name: 'N', role: 'user', active: true,
  createdAt: serverTimestamp(), lastLoginAt: serverTimestamp(), ...extra,
});
const user = (db, uid) => doc(db, 'users', uid);
const now = () => ({ updatedAt: serverTimestamp() });
const seed = (path, data) =>
  env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), path), data));

beforeEach(async () => {
  await env.clearFirestore();
  await seed('users/owner', profile('owner@example.com', { role: 'superuser' }));
  await seed('users/boss', profile('boss@example.com', { role: 'admin' }));
  await seed('users/boss2', profile('boss2@example.com', { role: 'admin' }));
  await seed('users/ann', profile('ann@example.com'));
});

test('any verified Google account can register itself as an ordinary user', async () => {
  await assertSucceeds(setDoc(user(as('new'), 'new'), profile('new@example.com')));
  await assertFails(setDoc(user(as('x'), 'y'), profile('x@example.com')));
  await assertFails(setDoc(user(as('x'), 'x'), profile('other@example.com')));
  for (const extra of [{ role: 'admin' }, { role: 'superuser' }, { active: false }, { extra: 1 }])
    await assertFails(setDoc(user(as('x'), 'x'), profile('x@example.com', extra)));
  await assertFails(setDoc(user(as('x', 'x@example.com', { email_verified: false }), 'x'), profile('x@example.com')));
  await assertFails(setDoc(
    user(as('x', 'x@example.com', { firebase: { sign_in_provider: 'password' } }), 'x'),
    profile('x@example.com'),
  ));
  await assertFails(setDoc(user(env.unauthenticatedContext().firestore(), 'x'), profile('x@example.com')));
});

test('only a listed Superuser registers as Superuser and reads the marker', async () => {
  await env.clearFirestore();
  await assertSucceeds(getDoc(doc(owner(), 'config/superuser')));
  await assertSucceeds(setDoc(user(owner(), 'owner'), profile('owner@example.com', { role: 'superuser' })));
  await assertFails(getDoc(doc(as('ann'), 'config/superuser')));
  await assertFails(setDoc(doc(owner(), 'config/superuser'), { a: 1 }));
});

test('users see and touch only themselves, and cannot promote or unblock themselves', async () => {
  const ann = as('ann');
  await assertSucceeds(getDoc(user(ann, 'ann')));
  await assertFails(getDoc(user(ann, 'boss')));
  await assertFails(getDocs(collection(ann, 'users')));
  await assertSucceeds(updateDoc(user(ann, 'ann'), { lastLoginAt: serverTimestamp() }));
  await assertFails(updateDoc(user(ann, 'ann'), { role: 'admin', ...now() }));
  await assertFails(updateDoc(user(ann, 'ann'), { name: 'Other', ...now() }));
  await assertFails(deleteDoc(user(ann, 'ann')));
  await seed('users/ann', profile('ann@example.com', { active: false }));
  await assertFails(updateDoc(user(ann, 'ann'), { lastLoginAt: serverTimestamp() }));
  await assertFails(updateDoc(user(ann, 'ann'), { active: true, ...now() }));
});

test('Admins manage ordinary users only', async () => {
  const boss = as('boss');
  await assertSucceeds(getDocs(collection(boss, 'users')));
  await assertSucceeds(updateDoc(user(boss, 'ann'), { active: false, ...now() }));
  await assertSucceeds(updateDoc(user(boss, 'ann'), { forceLogoutAt: serverTimestamp(), ...now() }));
  await assertFails(updateDoc(user(boss, 'ann'), { forceLogoutAt: Timestamp.fromMillis(0), ...now() }));
  await assertFails(updateDoc(user(boss, 'ann'), { role: 'admin', ...now() }));
  await assertFails(updateDoc(user(boss, 'ann'), { email: 'z@example.com', ...now() }));
  await assertFails(updateDoc(user(boss, 'boss2'), { active: false, ...now() }));
  await assertFails(updateDoc(user(boss, 'owner'), { active: false, ...now() }));
  await assertFails(updateDoc(user(boss, 'boss'), { role: 'superuser', ...now() }));
});

test('a Superuser appoints and removes Admins, but nobody blocks a Superuser', async () => {
  await assertSucceeds(updateDoc(user(owner(), 'ann'), { role: 'admin', ...now() }));
  await assertSucceeds(updateDoc(user(owner(), 'boss'), { role: 'user', ...now() }));
  await assertSucceeds(updateDoc(user(owner(), 'owner'), { name: 'Me', ...now() }));
  await assertFails(updateDoc(user(owner(), 'ann'), { role: 'superuser', ...now() }));
  await assertFails(updateDoc(user(owner(), 'owner'), { active: false, ...now() }));
});

test('a blocked or force-logged-out Admin loses access at once', async () => {
  await seed('users/boss', profile('boss@example.com', { role: 'admin', active: false }));
  await assertFails(getDocs(collection(as('boss'), 'users')));
  await seed('users/boss', profile('boss@example.com', {
    role: 'admin', forceLogoutAt: Timestamp.fromMillis((NOW + 5) * 1000),
  }));
  await assertFails(getDocs(collection(as('boss'), 'users')));
  await assertSucceeds(getDocs(collection(as('boss', 'boss@example.com', { auth_time: NOW + 10 }), 'users')));
});

test('closing sign-in stops everyone except a Superuser', async () => {
  const access = (db) => doc(db, 'config/access');
  await assertFails(setDoc(access(as('ann')), { signInOpen: false, ...now() }));
  await assertFails(setDoc(access(as('boss')), { signInOpen: 'no', ...now() }));
  await assertSucceeds(setDoc(access(as('boss')), { signInOpen: false, ...now() }));
  await assertFails(setDoc(user(as('new'), 'new'), profile('new@example.com')));
  await assertFails(updateDoc(user(as('ann'), 'ann'), { lastLoginAt: serverTimestamp() }));
  await assertSucceeds(updateDoc(user(owner(), 'owner'), { lastLoginAt: serverTimestamp() }));
  await assertSucceeds(setDoc(access(owner()), { signInOpen: true, ...now() }));
  await assertSucceeds(setDoc(user(as('new'), 'new'), profile('new@example.com')));
});

test('everything else is closed', async () => {
  await assertFails(getDoc(doc(owner(), 'books/a')));
  await assertFails(setDoc(doc(owner(), 'books/a'), { a: 1 }));
});
