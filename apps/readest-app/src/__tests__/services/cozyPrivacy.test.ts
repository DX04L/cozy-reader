// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { isReadestCloudEnabled } from '@/services/sync/cloudSyncProvider';
import type { SystemSettings } from '@/types/settings';
import { getAccessToken, getSignedInToken, getUserID } from '@/utils/access';
import { getBaseUrl, getNodeBaseUrl } from '@/services/environment';
import { handleAuthCallback } from '@/helpers/auth';

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_COZY_PRIVATE_MODE', 'true');
  localStorage.setItem('token', 'old-token');
  localStorage.setItem('user', '{"id":"old-user"}');
});

afterEach(() => {
  vi.unstubAllEnvs();
  localStorage.clear();
  delete window.__READEST_RUNTIME_CONFIG;
});

test('saved cloud opt-in cannot switch Readest sync back on', () => {
  expect(isReadestCloudEnabled(undefined)).toBe(false);
  expect(isReadestCloudEnabled({ readestCloud: { enabled: true } } as SystemSettings)).toBe(false);
});

test('old upstream credentials and configured API URLs are ignored', async () => {
  window.__READEST_RUNTIME_CONFIG = { apiBaseUrl: 'https://web.readest.com' };
  expect(await getAccessToken()).toBeNull();
  expect(getSignedInToken()).toBeNull();
  expect(await getUserID()).toBeNull();
  expect(getBaseUrl()).toBe('https://pilot-api.invalid');
  expect(getNodeBaseUrl()).toBe('https://pilot-api.invalid');
});

test('legacy OAuth callbacks cannot establish an account', () => {
  const navigate = vi.fn();
  const login = vi.fn();
  handleAuthCallback({ accessToken: 'old', refreshToken: 'old', navigate, login });
  expect(navigate).toHaveBeenCalledWith('/auth');
  expect(login).not.toHaveBeenCalled();
});
