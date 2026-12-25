// Cozy Reader's own Firebase project. Separate from the upstream Supabase account, whose
// clients stay disabled (cozyPrivacy.ts).
import type { FirebaseOptions } from '@firebase/app';
import { isCozyPrivateMode } from './cozyPrivacy';

// The web config identifies the project; it is public by design. cozy-firebase/firestore.rules
// is what protects the data.
export function cozyFirebaseConfig(): FirebaseOptions | null {
  if (!isCozyPrivateMode()) return null;
  try {
    const config = JSON.parse(process.env['NEXT_PUBLIC_COZY_FIREBASE_CONFIG'] || 'null');
    return config?.apiKey && config.authDomain && config.projectId && config.appId ? config : null;
  } catch {
    return null;
  }
}

async function connect() {
  const config = cozyFirebaseConfig();
  if (!config) throw new Error('not_configured');
  const [{ initializeApp }, auth, store] = await Promise.all([
    import('@firebase/app'),
    import('@firebase/auth'),
    import('@firebase/firestore/lite'),
  ]);
  const app = initializeApp(config, 'cozy');
  return {
    auth: auth.initializeAuth(app, {
      persistence: [auth.indexedDBLocalPersistence, auth.browserLocalPersistence],
      // The resolver loads a cross-origin frame, which isolated pages block. Only the sign-in
      // page is not isolated (middleware.ts). Given here, Safari and phones prepare the popup
      // before the click; otherwise they block it.
      popupRedirectResolver: window.crossOriginIsolated
        ? undefined
        : auth.browserPopupRedirectResolver,
    }),
    db: store.getFirestore(app),
    authSdk: auth,
    store,
  };
}

let connection: ReturnType<typeof connect> | null = null;
export function cozyFirebase() {
  connection ??= connect().catch((error) => {
    connection = null;
    throw error;
  });
  return connection;
}
