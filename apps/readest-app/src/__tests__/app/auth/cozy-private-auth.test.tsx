// @vitest-environment happy-dom
import { createHash } from 'node:crypto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import CozyPrivateAuthPanel from '@/app/auth/components/CozyPrivateAuthPanel';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('@/components/BrandLogo', () => ({ default: () => null }));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, options?: Record<string, string>) =>
    options ? key.replace('{{provider}}', options['provider'] || '') : key,
}));

const signIn = vi.hoisted(() => ({
  enabled: false,
  drive: undefined as string | undefined,
  books: [] as object[],
  currentUser: null as object | null,
  framed: false,
  kept: false,
  signOut: vi.fn(async () => {}),
  withToken: vi.fn(async (_: string) => ({
    uid: 'ann',
    email: 'ann@example.com',
    drive: 'gdrive',
  })),
}));
const profile = vi.hoisted(() => ({
  enterProfile: vi.fn(() => true),
  isNewProfile: () => true,
  pageProfileId: vi.fn(() => ''),
}));
vi.mock('@/services/cozyProfile', () => profile);
vi.mock('@/services/sync/providers/cozy/cozyDrive', () => ({
  isCozyDriveReady: () => false,
  restoreKeptDrives: async () => signIn.kept,
  clearCozyDriveGrants: () => {},
}));
vi.mock('@/app/auth/components/CozyDriveChooser', () => ({ default: () => null }));
vi.mock('@/context/EnvContext', () => {
  const envConfig = { getAppService: async () => ({ loadLibraryBooks: async () => signIn.books }) };
  return { useEnv: () => ({ envConfig }) };
});
vi.mock('@/services/cozyAccount', () => ({
  isCozyAccountEnabled: () => signIn.enabled,
  watchCozyAccount: () => () => {},
  signInToCozy: async () => ({ uid: 'ann', email: 'ann@example.com', drive: signIn.drive }),
  signInToCozyWithToken: signIn.withToken,
  signOutOfCozy: signIn.signOut,
}));
vi.mock('@/services/cozyHost', async (original) => ({
  ...(await original<typeof import('@/services/cozyHost')>()),
  isFramed: () => signIn.framed,
}));
vi.mock('@/services/cozyFirebase', () => ({
  cozyFirebase: async () => ({
    auth: {
      authStateReady: async () => {},
      get currentUser() {
        return signIn.currentUser;
      },
    },
  }),
}));

afterEach(() => {
  cleanup();
  signIn.enabled = false;
  signIn.drive = undefined;
  signIn.books = [];
  signIn.currentUser = null;
  signIn.framed = false;
  signIn.kept = false;
  localStorage.clear();
  signIn.signOut.mockClear();
  profile.enterProfile.mockClear();
  vi.restoreAllMocks();
});

test.each([
  ['/admin', '/admin'],
  ['/\t/evil.example', '/library'],
  ['//evil.example', '/library'],
  ['javascript:alert(1)', '/library'],
])('after sign-in, redirect=%j leads to %s', async (redirect, expected) => {
  signIn.enabled = true;
  window.history.replaceState(null, '', `/auth?redirect=${encodeURIComponent(redirect)}`);
  const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
  render(<CozyPrivateAuthPanel />);
  const button = await screen.findByRole('button', { name: 'Sign in with Google' });
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(button);
  await waitFor(() =>
    expect(assign).toHaveBeenCalledWith(`/auth?redirect=${encodeURIComponent(expected)}`),
  );
  expect(profile.enterProfile).toHaveBeenCalledWith('ann', { adopt: false });
});

test.each([
  ['Add them to my account', true],
  ['Leave them for signed-out use', false],
])('books read before signing in are offered to the account: %s', async (choice, adopt) => {
  signIn.enabled = true;
  signIn.books = [{ hash: 'a' }, { hash: 'b', deletedAt: 1 }];
  window.history.replaceState(null, '', '/auth');
  vi.spyOn(window.location, 'assign').mockImplementation(() => {});
  render(<CozyPrivateAuthPanel />);
  const button = await screen.findByRole('button', { name: 'Sign in with Google' });
  await waitFor(() => expect((button as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(button);
  const answer = await screen.findByRole('button', { name: choice });
  expect(profile.enterProfile).not.toHaveBeenCalled();
  fireEvent.click(answer);
  await waitFor(() => expect(profile.enterProfile).toHaveBeenCalledWith('ann', { adopt }));
});

test('with a drive kept by the server, sign-in goes straight to the library', async () => {
  signIn.enabled = true;
  signIn.kept = true;
  window.history.replaceState(null, '', '/auth');
  const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
  render(<CozyPrivateAuthPanel />);
  fireEvent.click(await screen.findByRole('button', { name: 'Sign in with Google' }));
  await waitFor(() => expect(assign).toHaveBeenCalledWith('/library'));
});

test('someone coming from a trusted site is asked where to keep books once per browser', async () => {
  signIn.enabled = true;
  const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
  for (const page of ['/auth?redirect=%2Flibrary', '/library']) {
    window.history.replaceState(null, '', '/auth?entry=ready');
    sessionStorage.setItem('cozy.entry', 'one-time');
    render(<CozyPrivateAuthPanel />);
    await waitFor(() => expect(assign).toHaveBeenLastCalledWith(page));
    cleanup();
  }
});

test('a login handed over by a trusted site opens the library without a click', async () => {
  signIn.enabled = true;
  signIn.kept = true;
  window.history.replaceState(null, '', '/auth?entry=ready');
  sessionStorage.setItem('cozy.entry', 'one-time');
  const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
  render(<CozyPrivateAuthPanel />);
  await waitFor(() => expect(assign).toHaveBeenCalledWith('/library'));
  expect(signIn.withToken).toHaveBeenCalledWith('one-time');
  expect(sessionStorage.getItem('cozy.entry')).toBeNull();
});

test('a trusted site that is not set up yet is explained, with Google still offered', async () => {
  signIn.enabled = true;
  window.history.replaceState(null, '', '/auth?entry=setup');
  render(<CozyPrivateAuthPanel />);
  expect(await screen.findByText(/list of trusted sites/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeTruthy();
});

test.each([
  ['absent', true, true],
  ['absent', false, false],
  ['refused', true, false],
])('entry=%s, framed: %s, ends the login kept here: %s', async (entry, framed, ends) => {
  signIn.enabled = true;
  signIn.framed = framed;
  signIn.currentUser = { uid: 'ann' };
  signIn.signOut.mockImplementation(async () => {
    signIn.currentUser = null;
  });
  window.history.replaceState(null, '', `/auth?entry=${entry}`);
  const assign = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
  render(<CozyPrivateAuthPanel />);
  if (ends) await screen.findByRole('button', { name: 'Sign in with Google' });
  else await waitFor(() => expect(assign).toHaveBeenCalledWith('/library'));
  expect(signIn.signOut).toHaveBeenCalledTimes(ends ? 1 : 0);
});

test.each([
  ['lf', 'https://linfamily.pages.dev/cozy-auth/'],
  ['https://evil.example', undefined],
])('from=%s fetches the login from %s', async (from, page) => {
  signIn.enabled = true;
  window.history.replaceState(null, '', `/auth?from=${encodeURIComponent(from)}`);
  const replace = vi.spyOn(window.location, 'replace').mockImplementation(() => {});
  render(<CozyPrivateAuthPanel />);
  if (page) expect(replace).toHaveBeenCalledWith(page);
  else expect(replace).not.toHaveBeenCalled();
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

test.each([
  ['the same person', 'ann@example.com', 'ann', '/library'],
  ['someone else', 'ben@example.com', 'ann', 'https://linfamily.pages.dev/cozy-auth/'],
  ['books of another account', 'ann@example.com', 'ben', 'https://linfamily.pages.dev/cozy-auth/'],
])('coming from LF, %s: %s with books of %s goes to %s', async (_, email, books, expected) => {
  signIn.enabled = true;
  signIn.kept = true;
  signIn.currentUser = { uid: 'ann', email: 'ann@example.com' };
  profile.pageProfileId.mockReturnValue(books);
  const same = createHash('sha256').update(`cozy-reader:${email}`).digest('hex');
  window.history.replaceState(null, '', `/auth?from=lf#same=${same}`);
  const replace = vi.spyOn(window.location, 'replace').mockImplementation(() => {});
  render(<CozyPrivateAuthPanel />);
  await waitFor(() => expect(replace).toHaveBeenCalledWith(expected));
  profile.pageProfileId.mockReturnValue('');
});
