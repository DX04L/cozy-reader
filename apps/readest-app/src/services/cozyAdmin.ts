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
  type TrustedSite = {
    id?: string;
    name: string;
    origin: string;
    projectId: string;
    enabled: boolean;
    updatedAt?: { toDate(): Date };
    updatedBy?: string;
  };
  let sites: TrustedSite[] = [];
  const changeSite = async (id: string | undefined, site: TrustedSite | null) => {
    const { db, store } = await cozyFirebase();
    const all = store.collection(db, 'trustedSites');
    const ref = id ? store.doc(all, id) : store.doc(all);
    const at = store.serverTimestamp();
    const by = viewer.email.toLowerCase();
    const batch = store.writeBatch(db);
    if (site) batch.set(ref, { ...site, updatedAt: at, updatedBy: by });
    else batch.delete(ref);
    const change = site ? JSON.stringify(site) : 'deleted';
    batch.set(store.doc(store.collection(db, 'trustedSiteLog')), { site: ref.id, change, at, by });
    await batch.commit();
  };
  // Filled in while the list is empty, to put LF back after deleting it.
  const firstSite = ['LF', 'https://linfamily.pages.dev', 'linfamily-31cb6'];
  const sitesCategory = {
    id: 'sites',
    icon: '🔗',
    title: '跨站登入授權',
    type: 'list',
    desc: '從這些網站打開 Cozy Reader 時，會直接帶入那邊的 Google 登入。LF 預設信任，第一次從 LF 進來時會自動列在這裡；其他網站要在這裡新增。沒有列出或已關閉的網站都會被拒絕；關閉後，從那裡帶進來的登入也會立刻失效。那邊的管理員權限不會帶過來。',
    itemName: '網站',
    toggleKey: 'enabled',
    schema: [
      { key: 'name', label: '名稱', type: 'text', required: true, placeholder: 'LF' },
      {
        key: 'origin',
        label: '網址（只要網域，結尾不加 /）',
        type: 'text',
        required: true,
        placeholder: 'https://linfamily.pages.dev',
      },
      {
        key: 'projectId',
        label: '那個網站的 Firebase 專案 ID',
        type: 'text',
        required: true,
        placeholder: 'linfamily-31cb6',
      },
      { key: 'enabled', label: '允許帶入登入', type: 'switch', def: true },
    ] as Array<{ key: string; def?: string | boolean; [option: string]: unknown }>,
    async load() {
      const { db, store } = await cozyFirebase();
      const { docs } = await store.getDocs(store.collection(db, 'trustedSites'));
      sites = docs.map((doc) => ({ ...(doc.data() as TrustedSite), id: doc.id }));
      firstSite.forEach((value, field) => {
        sitesCategory.schema[field]!.def = sites.length ? '' : value;
      });
      return sites;
    },
    // The switch in the list sends only the id and its new state.
    async save(patch: Partial<TrustedSite>) {
      const saved = sites.find((site) => site.id === patch.id);
      const { name = '', origin = '', projectId = '', enabled = true } = { ...saved, ...patch };
      const address = origin.trim().toLowerCase().replace(/\/+$/, '');
      if (!/^https:\/\/[a-z0-9.-]+$/.test(address))
        throw new Error('網址格式不對，例如 https://linfamily.pages.dev');
      const site = {
        name: name.trim(),
        origin: address,
        projectId: projectId.trim(),
        enabled,
      };
      await changeSite(patch.id, site);
      if (saved) Object.assign(saved, site);
    },
    remove: (id: string) => changeSite(id, null),
    rowTitle: (site: TrustedSite) => site.name,
    rowSub: (site: TrustedSite) =>
      `${site.origin}｜最後修改：${site.updatedBy ?? ''} ${site.updatedAt?.toDate().toLocaleString('zh-TW') ?? ''}`,
  };
  return viewer.role === 'superuser'
    ? [usersCategory, accessCategory, sitesCategory]
    : [usersCategory, accessCategory];
}
