// @vitest-environment happy-dom
import { beforeEach, expect, test, vi } from 'vitest';

/** A new page load: the module reads the active profile once. */
const load = async () => {
  vi.resetModules();
  return import('@/services/cozyProfile');
};

beforeEach(() => localStorage.clear());

test('signed-out data keeps the names it had before accounts existed', async () => {
  const profile = await load();
  expect(profile.pageProfileId()).toBe('');
  expect(profile.profileStorageName('AppFileSystem')).toBe('AppFileSystem');
});

test('each account gets its own stores and settings, and finds them again', async () => {
  localStorage.setItem('fontSize', 'guest');
  localStorage.setItem('i18nextLng', 'zh-TW');
  expect((await load()).enterProfile('ann')).toBe(true);
  let page = await load();
  expect(page.profileStorageName('AppFileSystem')).toBe('AppFileSystem~ann');
  expect(localStorage.getItem('fontSize')).toBeNull();
  expect(localStorage.getItem('i18nextLng')).toBe('zh-TW');
  localStorage.setItem('fontSize', 'ann');

  page.enterProfile('ben');
  page = await load();
  expect(page.profileStorageName('AppFileSystem')).toBe('AppFileSystem~ben');
  expect(localStorage.getItem('fontSize')).toBeNull();

  page.enterProfile('ann');
  expect(localStorage.getItem('fontSize')).toBe('ann');
  page.enterProfile('');
  page = await load();
  expect(localStorage.getItem('fontSize')).toBe('guest');
  expect(page.profileStorageName('AppFileSystem')).toBe('AppFileSystem');
});

test('adopting moves the signed-out library to the account, once', async () => {
  localStorage.setItem('fontSize', 'mine');
  let page = await load();
  expect(page.isNewProfile('ann')).toBe(true);
  page.enterProfile('ann', { adopt: true });
  page = await load();
  expect(page.pageProfileId()).toBe('ann');
  expect(page.profileStorageName('AppFileSystem')).toBe('AppFileSystem');
  expect(localStorage.getItem('fontSize')).toBe('mine');
  expect(page.isNewProfile('ann')).toBe(false);

  page.enterProfile('');
  page = await load();
  expect(page.profileStorageName('AppFileSystem')).toMatch(/^AppFileSystem~guest-/);
  page.enterProfile('ben', { adopt: true });
  page = await load();
  page.enterProfile('ann', { adopt: true });
  expect((await load()).profileStorageName('AppFileSystem')).toBe('AppFileSystem');
});

test('entering the active profile again changes nothing', async () => {
  (await load()).enterProfile('ann');
  expect((await load()).enterProfile('ann')).toBe(false);
});
