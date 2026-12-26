// Server only. Turns the Google login of a site trusted in Firestore `trustedSites` into a
// login of Cozy Reader's own Firebase project. The site proves who the person is; roles and
// blocking stay Cozy Reader's own.
import { cozyFirebaseConfig } from './cozyFirebase';

type ServiceAccount = { project_id: string; client_email: string; private_key: string };
type Json = Record<string, unknown>;
type SiteClaims = {
  iss: string;
  aud: string;
  sub: string;
  exp: number;
  iat: number;
  email: string;
  email_verified: boolean;
  name?: string;
  firebase: { sign_in_provider: string; identities: Record<string, string[]> };
};

const KEYS =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const IDENTITY = 'https://identitytoolkit.googleapis.com';
const CUSTOM_TOKEN_AUDIENCE =
  'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit';
const SCOPES =
  'https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/datastore';
const RS256 = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' };
/** The site asks Google for a new token just before sending it. */
const MAX_AGE_S = 5 * 60;
const CLOCK_SKEW_S = 60;

const refuse = (reason: string): never => {
  throw new Error(reason);
};
const nowS = () => Math.floor(Date.now() / 1000);
const encode = (value: string) => new TextEncoder().encode(value);
const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const fromBase64 = (text: string) =>
  Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));

export const cozyServiceAccount = (): ServiceAccount | null => {
  try {
    const account = JSON.parse(
      process.env['COZY_FIREBASE_SERVICE_ACCOUNT'] || 'null',
    ) as ServiceAccount | null;
    return account?.client_email &&
      account.private_key &&
      account.project_id === cozyFirebaseConfig()?.projectId
      ? account
      : null;
  } catch {
    return null;
  }
};

async function sign(account: ServiceAccount, claims: Json): Promise<string> {
  const pem = account.private_key.replace(/-----[^-]+-----|\s/g, '');
  const key = await crypto.subtle.importKey('pkcs8', fromBase64(pem), RS256, false, ['sign']);
  const content = [{ alg: 'RS256', typ: 'JWT' }, claims]
    .map((part) => toBase64Url(encode(JSON.stringify(part))))
    .join('.');
  const signature = await crypto.subtle.sign(RS256.name, key, encode(content));
  return `${content}.${toBase64Url(new Uint8Array(signature))}`;
}

export async function verifySiteToken(token: string, projectId: string): Promise<SiteClaims> {
  const parts = token.split('.');
  if (token.length > 8192 || parts.length !== 3) refuse('token_format');
  const [header, claims] = parts
    .slice(0, 2)
    .map((part) => JSON.parse(new TextDecoder().decode(fromBase64(part)))) as [
    { alg: string; kid: string },
    SiteClaims,
  ];
  const now = nowS();
  if (
    header.alg !== 'RS256' ||
    claims.iss !== `https://securetoken.google.com/${projectId}` ||
    claims.aud !== projectId ||
    !claims.sub ||
    !(claims.exp > now) ||
    !(claims.iat <= now + CLOCK_SKEW_S && claims.iat > now - MAX_AGE_S) ||
    claims.email_verified !== true ||
    !claims.email ||
    claims.firebase?.sign_in_provider !== 'google.com' ||
    !claims.firebase.identities?.['google.com']?.[0]
  )
    refuse('token_claims');
  const response = await fetch(KEYS);
  if (!response.ok) refuse('keys_unavailable');
  const { keys } = (await response.json()) as { keys: (JsonWebKey & { kid: string })[] };
  const jwk = keys.find((item) => item.kid === header.kid) ?? refuse('token_key');
  const key = await crypto.subtle.importKey('jwk', jwk, RS256, false, ['verify']);
  const signature = fromBase64(parts[2]!);
  if (!(await crypto.subtle.verify(RS256.name, key, signature, encode(`${parts[0]}.${parts[1]}`))))
    refuse('token_signature');
  return claims;
}

export async function connectAsServer(account: ServiceAccount) {
  const now = nowS();
  const assertion = await sign(account, {
    iss: account.client_email,
    scope: SCOPES,
    aud: TOKEN_ENDPOINT,
    iat: now,
    exp: now + 600,
  });
  const grant = await fetch(TOKEN_ENDPOINT, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!grant.ok) refuse('service_account_refused');
  const { access_token: accessToken } = (await grant.json()) as { access_token: string };
  const request = (url: string, body?: Json) =>
    fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  const documents = `https://firestore.googleapis.com/v1/projects/${account.project_id}/databases/(default)/documents`;
  const accounts = `${IDENTITY}/v1/projects/${account.project_id}/accounts`;
  return { request, documents, accounts };
}
type Connection = Awaited<ReturnType<typeof connectAsServer>>;
type StoredDocument = {
  name: string;
  updateTime: string;
  fields: Record<string, { stringValue?: string; booleanValue?: boolean; integerValue?: string }>;
};

/** The owner's own site, trusted without anyone adding it. Every other site is refused until a
 * Superuser adds it. */
const OWN_SITE = {
  id: 'lf',
  name: 'LF',
  origin: 'https://linfamily.pages.dev',
  projectId: 'linfamily-31cb6',
};

/** Puts the own site on the list once. The log entry marks that this was done, so a site that a
 * Superuser deletes stays deleted. */
async function addOwnSite({ request, documents }: Connection) {
  const { id, name, origin, projectId } = OWN_SITE;
  const root = documents.slice(documents.indexOf('projects/'));
  const at = { timestampValue: new Date().toISOString() };
  const by = { stringValue: 'default' };
  const site = {
    name: { stringValue: name },
    origin: { stringValue: origin },
    projectId: { stringValue: projectId },
    enabled: { booleanValue: true },
    updatedAt: at,
    updatedBy: by,
  };
  const change = JSON.stringify({ name, origin, projectId, enabled: true });
  const log = { site: { stringValue: id }, change: { stringValue: change }, at, by };
  // Both or neither: a refused commit means it was done before.
  await request(`${documents}:commit`, {
    writes: [
      { path: `trustedSites/${id}`, fields: site },
      { path: `trustedSiteLog/default-${id}`, fields: log },
    ].map(({ path, fields }) => ({
      update: { name: `${root}/${path}`, fields },
      currentDocument: { exists: false },
    })),
  });
}

async function listSites({ request, documents }: Connection) {
  const response = await request(`${documents}/trustedSites?pageSize=100`);
  if (!response.ok) refuse('sites_unavailable');
  const { documents: sites = [] } = (await response.json()) as { documents?: StoredDocument[] };
  return sites;
}

async function findTrustedSite(connection: Connection, origin: string) {
  const isOrigin = ({ fields }: StoredDocument) => fields['origin']?.stringValue === origin;
  let sites = await listSites(connection);
  if (origin === OWN_SITE.origin && !sites.some(isOrigin)) {
    await addOwnSite(connection);
    sites = await listSites(connection);
  }
  const site = sites.find(
    (item) => isOrigin(item) && item.fields['enabled']?.booleanValue === true,
  );
  const projectId = site?.fields['projectId']?.stringValue;
  if (!site || !projectId) return refuse('site_not_trusted');
  return { id: site.name.split('/').pop()!, projectId };
}

/** Accepts only a token newer than the last one this person used from this site. */
async function rememberUse({ request, documents }: Connection, id: string, issuedAt: number) {
  const url = `${documents}/siteEntries/${encodeURIComponent(id)}`;
  const response = await request(url);
  if (!response.ok && response.status !== 404) refuse('entries_unavailable');
  const last = response.ok ? ((await response.json()) as StoredDocument) : null;
  if (last && Number(last.fields['issuedAt']?.integerValue) >= issuedAt) refuse('token_used');
  const name = `${documents.slice(documents.indexOf('projects/'))}/siteEntries/${id}`;
  const saved = await request(`${documents}:commit`, {
    writes: [
      {
        update: {
          name,
          fields: { issuedAt: { integerValue: String(issuedAt) } },
        },
        currentDocument: last ? { updateTime: last.updateTime } : { exists: false },
      },
    ],
  });
  if (!saved.ok) refuse('token_used');
}

/** The account a direct Google sign-in would use, created when there is none yet. */
async function findOrCreateUser({ request, accounts }: Connection, claims: SiteClaims) {
  const rawId = claims.firebase.identities['google.com']![0]!;
  const email = claims.email.toLowerCase();
  const lookup = async (body: Json) => {
    const response = await request(`${accounts}:lookup`, body);
    if (!response.ok) refuse('accounts_unavailable');
    const { users = [] } = (await response.json()) as { users?: { localId: string }[] };
    return users[0]?.localId;
  };
  const existing = await lookup({ federatedUserId: [{ providerId: 'google.com', rawId }] });
  if (existing) return existing;
  // The same address on another Google account is another person.
  if (await lookup({ email: [email] })) refuse('email_taken');
  const localId = crypto.randomUUID().replace(/-/g, '');
  const displayName = claims.name ?? '';
  const response = await request(`${accounts}:batchCreate`, {
    users: [
      {
        localId,
        email,
        emailVerified: true,
        displayName,
        providerUserInfo: [{ providerId: 'google.com', rawId, email, displayName }],
      },
    ],
  });
  const { error } = (await response.json()) as { error?: unknown[] };
  if (!response.ok || (Array.isArray(error) && error.length > 0)) refuse('account_not_created');
  return localId;
}

/** Returns a Firebase custom token for the person `token` belongs to, or throws the reason. */
export async function exchangeSiteLogin(origin: string, token: string): Promise<string> {
  const account = cozyServiceAccount() ?? refuse('not_configured');
  const connection = await connectAsServer(account);
  const site = await findTrustedSite(connection, origin);
  const claims = await verifySiteToken(token, site.projectId);
  await rememberUse(connection, `${site.id}_${claims.sub}`, claims.iat);
  const uid = await findOrCreateUser(connection, claims);
  const now = nowS();
  return sign(account, {
    iss: account.client_email,
    sub: account.client_email,
    aud: CUSTOM_TOKEN_AUDIENCE,
    iat: now,
    exp: now + 300,
    uid,
    claims: { site: site.id },
  });
}
