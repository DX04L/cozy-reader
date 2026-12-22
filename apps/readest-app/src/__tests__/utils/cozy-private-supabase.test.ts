// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const network = vi.fn<typeof fetch>();
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_COZY_PRIVATE_MODE', 'true');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://auth.readest.com');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'old-key');
  vi.stubGlobal('fetch', network);
  network.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test('the legacy client and token-scoped client cannot make requests', async () => {
  const { supabase, createSupabaseClient } = await import('@/utils/supabase');
  const { error } = await supabase.auth.signInWithPassword({
    email: 'test@example.test',
    password: 'test',
  });
  expect(error).toBeTruthy();
  const result = await createSupabaseClient('old-token').from('books').select();
  expect(result.error).toBeTruthy();
  expect(network).not.toHaveBeenCalled();
});
