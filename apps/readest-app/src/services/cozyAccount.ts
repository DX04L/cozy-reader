// Separate from the upstream Supabase AuthContext. A Cozy session never
// populates legacy localStorage user/token or upstream sync clients.
import { isCozyPrivateMode } from './cozyPrivacy';

const LF = 'https://linfamily.pages.dev';
const PENDING = 'cozy:auth-pending:v1';
const SESSION = 'cozy:session:v1';
const KEY = /^[A-Za-z0-9_-]{43}$/;
export const isCozyAccountEnabled = () =>
  isCozyPrivateMode() && process.env['NEXT_PUBLIC_COZY_LF_AUTH_ENABLED'] === 'true';

type Scope = 'lf' | 'standalone';
// 'person:owner' for the shared owner identity, 'uid:<Firebase UID>' for everyone else.
export type CozyAccount = { person: string; expiresAt: number };
const PERSON = /^(person:owner|uid:[^\s/]{1,128})$/;
type Stored = CozyAccount & { session: string; scope: Scope };

const random = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const sha256 = async (value: string) =>
  btoa(
    String.fromCharCode(
      ...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))),
    ),
  )
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

async function call(body: Record<string, unknown>) {
  if (!isCozyAccountEnabled()) throw new Error('not_configured');
  const r = await fetch(LF + '/api/cozy/auth', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    // Remove only stale/revoked sessions, not local reading data.
    if ((r.status === 401 || r.status === 403) && body['op'] === 'session')
      sessionStorage.removeItem(SESSION);
    throw new Error('cozy_auth_unavailable');
  }
  return r.json();
}

export async function startCozyLogin(scope: Scope) {
  if (!isCozyAccountEnabled()) throw new Error('not_configured');
  const verifier = random(),
    state = random();
  sessionStorage.setItem(PENDING, JSON.stringify({ verifier, state, scope, created: Date.now() }));
  const challenge = await sha256(verifier);
  const query = new URLSearchParams({ challenge, state, entry: scope });
  window.location.assign(LF + '/cozy-auth/?' + query);
}

function account(value: unknown): value is CozyAccount {
  const x = value as CozyAccount | undefined;
  return (
    typeof x?.person === 'string' &&
    PERSON.test(x.person) &&
    Number.isFinite(x.expiresAt) &&
    x.expiresAt > Date.now() / 1000
  );
}

export async function finishCozyLogin(code: string, state: string): Promise<CozyAccount> {
  const raw = sessionStorage.getItem(PENDING);
  sessionStorage.removeItem(PENDING);
  const p = raw ? JSON.parse(raw) : null;
  if (
    !p ||
    !KEY.test(state) ||
    p.state !== state ||
    !KEY.test(p.verifier) ||
    !['lf', 'standalone'].includes(p.scope) ||
    Date.now() - p.created > 600000 ||
    !/^[\w-]+\.[\w-]+$/.test(code) ||
    code.length > 16000
  )
    throw new Error('invalid_handoff');
  const x = await call({ op: 'redeem', code, verifier: p.verifier });
  if (!account(x) || typeof (x as Stored).session !== 'string') throw new Error('invalid_session');
  const stored: Stored = {
    person: x.person,
    expiresAt: x.expiresAt,
    session: (x as Stored).session,
    scope: p.scope,
  };
  sessionStorage.setItem(SESSION, JSON.stringify(stored));
  return { person: stored.person, expiresAt: stored.expiresAt };
}

function storedAccount(): Stored | null {
  try {
    const x = JSON.parse(sessionStorage.getItem(SESSION) || 'null');
    return account(x) && typeof (x as Stored).session === 'string' ? (x as Stored) : null;
  } catch {
    return null;
  }
}

export async function currentCozyAccount(): Promise<CozyAccount | null> {
  const stored = storedAccount();
  if (!stored || !isCozyAccountEnabled()) return null;
  const x = await call({ op: 'session', session: stored.session });
  if (!account(x)) throw new Error('invalid_session');
  return { person: x.person, expiresAt: x.expiresAt };
}

export async function logoutCozyAccount() {
  const stored = storedAccount();
  sessionStorage.removeItem(SESSION);
  sessionStorage.removeItem(PENDING);
  if (stored) await call({ op: 'logout', session: stored.session });
}
