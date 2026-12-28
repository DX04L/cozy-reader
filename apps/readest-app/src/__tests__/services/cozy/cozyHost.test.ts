// @vitest-environment happy-dom
import { createHash } from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import {
  announceReady,
  framePageForState,
  framingSite,
  handoverPage,
  isSiteUser,
} from '@/services/cozyHost';
import { beginWebOneDriveRedirect } from '@/services/sync/providers/onedrive/webAuthCodeFlow';

const frameIn = (top: unknown) => vi.stubGlobal('top', top);

afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

test('the framing site is known only inside a frame it opened', () => {
  handoverPage('lf');
  expect(framingSite()).toBeNull();
  frameIn({});
  expect(framingSite()).toBeNull();
  expect(handoverPage('constructor')).toBeUndefined();
  expect(handoverPage('lf')).toBe('https://linfamily.pages.dev/cozy-auth/');
  expect(framingSite()).toBe('lf');
});

test('from a frame, Microsoft opens in the whole window and its answer returns to the frame', async () => {
  const location = { href: '' };
  frameIn({ location });
  void beginWebOneDriveRedirect({ clientId: 'app', returnPath: '/library', framedBy: 'lf' });
  await vi.waitFor(() => expect(location.href).not.toBe(''));
  const state = new URL(location.href).searchParams.get('state')!;
  vi.unstubAllGlobals();

  window.history.replaceState(null, '', `/onedrive-callback?code=c&state=${state}`);
  const page = new URL(framePageForState(state)!);
  expect(page.origin + page.pathname).toBe('https://linfamily.pages.dev/open.html');
  expect(page.searchParams.get('u')).toBe(window.location.href);
  frameIn({});
  expect(framePageForState(state)).toBeNull();
});

test.each([null, 'plain-state', 'x.https://evil.example'])('state %j stays here', (state) => {
  expect(framePageForState(state)).toBeNull();
});

test('the site vouches for its user by a digest of the address', async () => {
  const digest = createHash('sha256').update('cozy-reader:ann@example.com').digest('hex');
  window.history.replaceState(null, '', `/auth?from=lf#same=${digest}`);
  expect(await isSiteUser('Ann@example.com')).toBe(true);
  expect(await isSiteUser('ben@example.com')).toBe(false);
  expect(await isSiteUser(null)).toBe(false);
  window.history.replaceState(null, '', '/auth?from=lf');
  expect(await isSiteUser('ann@example.com')).toBe(false);
});

test('the framing site hears that we are ready once our own waiting screen is gone', async () => {
  const postMessage = vi.fn();
  vi.stubGlobal('parent', { postMessage });
  announceReady();
  expect(postMessage).not.toHaveBeenCalled();
  frameIn({});
  const screen = document.createElement('div');
  screen.id = 'clc-sso-busy';
  document.body.append(screen);
  announceReady();
  expect(postMessage).not.toHaveBeenCalled();
  screen.remove();
  await vi.waitFor(() =>
    expect(postMessage).toHaveBeenCalledWith('cozy-ready', 'https://linfamily.pages.dev'),
  );
});
