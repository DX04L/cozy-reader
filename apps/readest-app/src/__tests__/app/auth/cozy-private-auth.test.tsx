// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import CozyPrivateAuthPanel from '@/app/auth/components/CozyPrivateAuthPanel';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('@/components/BrandLogo', () => ({ default: () => null }));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, options?: Record<string, string>) =>
    options ? key.replace('{{provider}}', options['provider'] || '') : key,
}));

const signIn = vi.hoisted(() => ({ enabled: false }));
vi.mock('@/services/cozyAccount', () => ({
  isCozyAccountEnabled: () => signIn.enabled,
  watchCozyAccount: () => () => {},
  signInToCozy: async () => ({}),
  signOutOfCozy: async () => {},
}));
vi.mock('@/services/cozyFirebase', () => ({
  cozyFirebase: async () => ({ auth: { authStateReady: async () => {} } }),
}));

afterEach(() => {
  cleanup();
  signIn.enabled = false;
  vi.restoreAllMocks();
});

test.each([
  ['/admin', '/admin'],
  ['/\t/evil.example', '/library'],
  ['//evil.example', '/library'],
  ['javascript:alert(1)', '/library'],
])('after sign-in, redirect=%j opens %s', async (redirect, expected) => {
  signIn.enabled = true;
  window.history.replaceState(null, '', `/auth?redirect=${encodeURIComponent(redirect)}`);
  const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
  render(<CozyPrivateAuthPanel />);
  const button = screen.getByRole('button', { name: 'Sign in with Google' });
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(button);
  await waitFor(() => expect(assign).toHaveBeenCalledWith(expected));
});

test('only Google is offered; no upstream login or sync toggle is exposed', () => {
  render(<CozyPrivateAuthPanel />);
  const button = screen.getByRole('button', { name: 'Sign in with Google' });
  expect((button as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getAllByRole('button')).toHaveLength(2);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.getByRole('status')).toBeTruthy();
});
