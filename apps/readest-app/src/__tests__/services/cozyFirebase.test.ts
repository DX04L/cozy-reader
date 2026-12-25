import { afterEach, expect, test, vi } from 'vitest';
import { cozyFirebaseConfig } from '@/services/cozyFirebase';

const config = { apiKey: 'k', authDomain: 'd', projectId: 'p', appId: 'a' };
afterEach(() => vi.unstubAllEnvs());

test('sign-in needs private mode and a complete config', () => {
  vi.stubEnv('NEXT_PUBLIC_COZY_FIREBASE_CONFIG', JSON.stringify(config));
  vi.stubEnv('NEXT_PUBLIC_COZY_PRIVATE_MODE', 'false');
  expect(cozyFirebaseConfig()).toBeNull();
  vi.stubEnv('NEXT_PUBLIC_COZY_PRIVATE_MODE', 'true');
  expect(cozyFirebaseConfig()).toEqual(config);
  for (const broken of ['', '{', JSON.stringify({ ...config, appId: '' })]) {
    vi.stubEnv('NEXT_PUBLIC_COZY_FIREBASE_CONFIG', broken);
    expect(cozyFirebaseConfig()).toBeNull();
  }
});
