// Configuration of the shared admin UI (public/lf-admin). Wording is Traditional
// Chinese like the shared UI itself. Firestore rules enforce every permission shown here.
import type { DocumentData } from '@firebase/firestore/lite';
import type { CozyAccount } from './cozyAccount';
import { cozyFirebase } from './cozyFirebase';

export type AdminUser = { uid: string; email: string; name: string; role: string; active: boolean };
type UserPatch = Partial<Pick<AdminUser, 'name' | 'role' | 'active'>>;

export function cozyAdminCategories(viewer: CozyAccount) {
  let users: AdminUser[] = [];
  const uidOf = (email: string) => {
    const user = users.find((item) => item.email === email);
    if (!user) throw new Error('找不到這個帳號，請重新整理');
    return user.uid;
  };
  const save = async (email: string, patch: DocumentData) => {
    const { db, store } = await cozyFirebase();
    await store.updateDoc(store.doc(db, 'users', uidOf(email)), {
      ...patch,
      updatedAt: store.serverTimestamp(),
    });
  };
  const usersCategory = {
    id: 'users',
    icon: '👤',
    title: '權限管理',
    type: 'users',
    desc: '任何人用 Google 帳號登入後就會出現在這裡。Admin 可以進後台管理一般使用者；只有 Superuser 可以指定 Admin。',
    superusers: [] as string[],
    roles: [
      { value: 'user', label: '一般使用者', short: '使用者' },
      { value: 'admin', label: 'Admin（可進後台）', short: 'Admin' },
    ],
    async load() {
      const { db, store } = await cozyFirebase();
      const snapshot = await store.getDocs(
        store.query(
          store.collection(db, 'users'),
          store.orderBy('lastLoginAt', 'desc'),
          store.limit(500),
        ),
      );
      users = snapshot.docs.map((doc) => ({
        ...(doc.data() as Omit<AdminUser, 'uid'>),
        uid: doc.id,
      }));
      usersCategory.superusers = users.filter((u) => u.role === 'superuser').map((u) => u.email);
      return users;
    },
    async update(email: string, patch: UserPatch) {
      if (patch.role && viewer.role !== 'superuser') throw new Error('只有 Superuser 可以改權限');
      await save(email, patch);
    },
    async forceLogout(email: string) {
      const { store } = await cozyFirebase();
      await save(email, { forceLogoutAt: store.serverTimestamp() });
    },
  };
  const accessCategory = {
    id: 'access',
    icon: '🔒',
    title: '登入設定',
    type: 'form',
    desc: '控制誰可以登入 Cozy Reader。',
    sections: [
      {
        title: 'Google 登入',
        fields: [
          {
            key: 'signInOpen',
            label: '開放登入',
            hint: '關閉後，除了 Superuser 沒有人能再登入；已經登入的人不受影響。',
            type: 'switch',
            def: true,
          },
        ],
      },
    ],
    async load() {
      const { db, store } = await cozyFirebase();
      const data = (await store.getDoc(store.doc(db, 'config', 'access'))).data();
      return { signInOpen: data?.['signInOpen'] !== false };
    },
    async save(patch: { signInOpen: boolean }) {
      const { db, store } = await cozyFirebase();
      await store.setDoc(store.doc(db, 'config', 'access'), {
        signInOpen: patch.signInOpen,
        updatedAt: store.serverTimestamp(),
      });
    },
  };
  return [usersCategory, accessCategory];
}
