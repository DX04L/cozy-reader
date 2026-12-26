// @vitest-environment node
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { exchangeSiteLogin } from '@/services/cozyEntry';

const SITE = 'https://site.example';
const LF = 'https://linfamily.pages.dev';
const LF_CLAIMS = { iss: 'https://securetoken.google.com/linfamily-31cb6', aud: 'linfamily-31cb6' };
const CONFIG = { apiKey: 'k', authDomain: 'd', projectId: 'cozy-test', appId: 'a' };
const RSA = {
  name: 'RSASSA-PKCS1-v1_5',
  modulusLength: 2048,
  publicExponent: new Uint8Array([1, 0, 1]),
  hash: 'SHA-256',
};
let siteKeys: CryptoKeyPair;
let serverKeys: CryptoKeyPair;
const text = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const payload = (token: string) =>
  JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString());

const siteToken = async (claims: object = {}, key = siteKeys.privateKey) => {
  const now = Math.floor(Date.now() / 1000);
  const content = `${text({ alg: 'RS256', kid: 'k1' })}.${text({
    iss: 'https://securetoken.google.com/site-1',
    aud: 'site-1',
    sub: 'site-uid',
    iat: now,
    exp: now + 3600,
    email: 'Ann@example.com',
    email_verified: true,
    firebase: { sign_in_provider: 'google.com', identities: { 'google.com': ['g-1'] } },
    ...claims,
  })}`;
  const signature = await crypto.subtle.sign(RSA.name, key, Buffer.from(content));
  return `${content}.${Buffer.from(signature).toString('base64url')}`;
};

// The parts of Google's services the exchange calls.
let siteEnabled: boolean;
let accounts: { localId: string; rawId: string; email: string }[];
let entries: Map<string, string>;
let added: Map<string, object>;
const google = async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input);
  const body = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
  if (url.includes('securetoken@system'))
    return Response.json({
      keys: [{ ...(await crypto.subtle.exportKey('jwk', siteKeys.publicKey)), kid: 'k1' }],
    });
  if (new URL(url).hostname === 'oauth2.googleapis.com')
    return Response.json({ access_token: 't' });
  if (url.includes('/trustedSites'))
    return Response.json({
      documents: [
        {
          name: 'x/trustedSites/lf',
          fields: {
            origin: { stringValue: SITE },
            projectId: { stringValue: 'site-1' },
            enabled: { booleanValue: siteEnabled },
          },
        },
        ...[...added].flatMap(([name, fields]) =>
          name.includes('/trustedSites/') ? [{ name, fields }] : [],
        ),
      ],
    });
  if (url.includes('/siteEntries/')) {
    const id = url.split('/').pop()!.split('?')[0]!;
    const issuedAt = entries.get(id);
    return issuedAt
      ? Response.json({ updateTime: 'u', fields: { issuedAt: { integerValue: issuedAt } } })
      : new Response(null, { status: 404 });
  }
  if (url.endsWith('/documents:commit')) {
    if (body.writes.length > 1) {
      const names: string[] = body.writes.map((write: { update: { name: string } }) => {
        expect(write).toMatchObject({ currentDocument: { exists: false } });
        return write.update.name;
      });
      if (names.some((name) => added.has(name))) return new Response('{}', { status: 409 });
      for (const { update } of body.writes) added.set(update.name, update.fields);
      return Response.json({});
    }
    const [{ update, currentDocument }] = body.writes;
    const id = update.name.split('/siteEntries/')[1];
    const met = entries.has(id)
      ? currentDocument.updateTime === 'u'
      : currentDocument.exists === false;
    if (met) entries.set(id, update.fields.issuedAt.integerValue);
    return new Response('{}', { status: met ? 200 : 400 });
  }
  if (url.endsWith(':lookup')) {
    const rawId = body.federatedUserId?.[0].rawId;
    return Response.json({
      users: accounts.filter((item) => item.rawId === rawId || body.email?.includes(item.email)),
    });
  }
  if (url.endsWith(':batchCreate')) {
    const [{ localId, email, providerUserInfo }] = body.users;
    accounts.push({ localId, email, rawId: providerUserInfo[0].rawId });
    return Response.json({});
  }
  throw new Error(`Unexpected request: ${url}`);
};

beforeAll(async () => {
  siteKeys = await crypto.subtle.generateKey(RSA, true, ['sign', 'verify']);
  serverKeys = await crypto.subtle.generateKey(RSA, true, ['sign', 'verify']);
});
beforeEach(async () => {
  siteEnabled = true;
  accounts = [];
  entries = new Map();
  added = new Map();
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', serverKeys.privateKey);
  vi.stubEnv('NEXT_PUBLIC_COZY_PRIVATE_MODE', 'true');
  vi.stubEnv('NEXT_PUBLIC_COZY_FIREBASE_CONFIG', JSON.stringify(CONFIG));
  vi.stubEnv(
    'COZY_FIREBASE_SERVICE_ACCOUNT',
    JSON.stringify({
      project_id: 'cozy-test',
      client_email: 'server@cozy-test',
      private_key: `-----BEGIN PRIVATE KEY-----\n${Buffer.from(pkcs8).toString('base64')}\n-----END PRIVATE KEY-----\n`,
    }),
  );
  vi.stubGlobal('fetch', vi.fn(google));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test('a trusted login becomes the account of that Google user, created once', async () => {
  const first = payload(await exchangeSiteLogin(SITE, await siteToken()));
  expect(first).toMatchObject({ iss: 'server@cozy-test', claims: { site: 'lf' } });
  expect(accounts).toEqual([{ localId: first.uid, email: 'ann@example.com', rawId: 'g-1' }]);
  const later = await siteToken({ iat: Math.floor(Date.now() / 1000) + 1 });
  expect(payload(await exchangeSiteLogin(SITE, later)).uid).toBe(first.uid);
  expect(accounts).toHaveLength(1);
});

test('a login works once', async () => {
  const token = await siteToken();
  await exchangeSiteLogin(SITE, token);
  await expect(exchangeSiteLogin(SITE, token)).rejects.toThrow('token_used');
});

test('unknown and switched-off sites are refused', async () => {
  await expect(exchangeSiteLogin('https://other.example', await siteToken())).rejects.toThrow(
    'site_not_trusted',
  );
  await expect(exchangeSiteLogin('null', await siteToken())).rejects.toThrow('site_not_trusted');
  siteEnabled = false;
  await expect(exchangeSiteLogin(SITE, await siteToken())).rejects.toThrow('site_not_trusted');
});

test('LF is trusted without being added, until a Superuser switches it off or deletes it', async () => {
  const iat = Math.floor(Date.now() / 1000);
  const enter = async (later: number) =>
    exchangeSiteLogin(LF, await siteToken({ ...LF_CLAIMS, iat: iat + later }));
  expect(payload(await enter(0))).toMatchObject({ claims: { site: 'lf' } });
  await enter(1);
  const root = 'projects/cozy-test/databases/(default)/documents';
  const site = `${root}/trustedSites/lf`;
  expect([...added.keys()]).toEqual([site, `${root}/trustedSiteLog/default-lf`]);
  added.set(site, { ...added.get(site), enabled: { booleanValue: false } });
  await expect(enter(2)).rejects.toThrow('site_not_trusted');
  added.delete(site);
  await expect(enter(3)).rejects.toThrow('site_not_trusted');
});

test.each([
  ['another project', { aud: 'site-2' }],
  ['another issuer', { iss: 'https://securetoken.google.com/site-2' }],
  ['expired', { exp: 1 }],
  ['issued too long ago', { iat: Math.floor(Date.now() / 1000) - 600 }],
  ['an unverified address', { email_verified: false }],
  [
    'a password login',
    { firebase: { sign_in_provider: 'password', identities: { 'google.com': ['g-1'] } } },
  ],
])('refuses a token for %s', async (_, claims) => {
  await expect(exchangeSiteLogin(SITE, await siteToken(claims))).rejects.toThrow('token_claims');
  expect(accounts).toEqual([]);
});

test('refuses a forged signature', async () => {
  await expect(exchangeSiteLogin(SITE, await siteToken({}, serverKeys.privateKey))).rejects.toThrow(
    'token_signature',
  );
});

test('an address that belongs to another Google user is not taken over', async () => {
  accounts = [{ localId: 'old', email: 'ann@example.com', rawId: 'g-other' }];
  await expect(exchangeSiteLogin(SITE, await siteToken())).rejects.toThrow('email_taken');
});

test('without the server key nothing is accepted', async () => {
  vi.stubEnv('COZY_FIREBASE_SERVICE_ACCOUNT', '');
  await expect(exchangeSiteLogin(SITE, await siteToken())).rejects.toThrow('not_configured');
});
