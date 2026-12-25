// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { finishCozyLogin, currentCozyAccount, logoutCozyAccount } from '@/services/cozyAccount';

const state = 's'.repeat(43);
const verifier = 'v'.repeat(43);
const pending = () =>
  sessionStorage.setItem(
    'cozy:auth-pending:v1',
    JSON.stringify({ state, verifier, scope: 'lf', created: Date.now() }),
  );
const network = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_COZY_PRIVATE_MODE', 'true');
  vi.stubEnv('NEXT_PUBLIC_COZY_LF_AUTH_ENABLED', 'true');
  sessionStorage.clear();
  localStorage.clear();
  network.mockReset();
  vi.stubGlobal('fetch', network);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test('reject state mismatch without sending anything', async () => {
  pending();
  await expect(finishCozyLogin('code.part', 'x'.repeat(43))).rejects.toThrow();
  expect(network).not.toHaveBeenCalled();
});
test('redeem only with verifier, store separate scoped session, never upstream token', async () => {
  pending();
  const expiresAt = Date.now() / 1000 + 1200;
  network.mockResolvedValueOnce(
    Response.json({ person: 'person:owner', expiresAt, session: 'opaque.session' }),
  );
  expect(await finishCozyLogin('code.part', state)).toEqual({ person: 'person:owner', expiresAt });
  expect(JSON.parse(String(network.mock.calls[0]?.[1]?.body))).toEqual({
    op: 'redeem',
    code: 'code.part',
    verifier,
  });
  expect(localStorage.getItem('token')).toBeNull();
  expect(localStorage.getItem('user')).toBeNull();
  await expect(finishCozyLogin('code.part', state)).rejects.toThrow();
  network.mockResolvedValueOnce(Response.json({ person: 'person:owner', expiresAt }));
  expect((await currentCozyAccount())?.person).toBe('person:owner');
  network.mockResolvedValueOnce(Response.json({ ok: true }));
  await logoutCozyAccount();
  expect(await currentCozyAccount()).toBeNull();
});
test('any signed-in person is accepted, malformed identities are not', async () => {
  const expiresAt = Date.now() / 1000 + 1200;
  pending();
  network.mockResolvedValueOnce(
    Response.json({ person: 'uid:visitor', expiresAt, session: 'opaque.session' }),
  );
  expect((await finishCozyLogin('code.part', state)).person).toBe('uid:visitor');
  for (const person of ['', 'uid:', 'admin', undefined]) {
    pending();
    network.mockResolvedValueOnce(Response.json({ person, expiresAt, session: 'opaque.session' }));
    await expect(finishCozyLogin('code.part', state)).rejects.toThrow('invalid_session');
  }
});
test('disabled feature never contacts the broker', async () => {
  pending();
  vi.stubEnv('NEXT_PUBLIC_COZY_LF_AUTH_ENABLED', 'false');
  await expect(finishCozyLogin('code.part', state)).rejects.toThrow();
  expect(network).not.toHaveBeenCalled();
});
