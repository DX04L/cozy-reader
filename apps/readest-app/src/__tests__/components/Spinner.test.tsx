// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import Spinner from '@/components/Spinner';
import { COVER_ID, verseCoverScript } from '@/services/cozyVerseCover';
import { carryVerse, holdVerseCover, withVerse } from '@/services/cozyVerseWait';

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));

const finish = vi.fn();
const wait = Object.assign(
  vi.fn((_: object) => finish),
  {
    count: 28,
    build: (index: number) =>
      Object.assign(document.createElement('div'), { textContent: `verse ${index}` }),
  },
);
const script = () => document.head.querySelector<HTMLScriptElement>('script[src*="verse-wait"]');
const settle = (event: 'load' | 'error') =>
  act(async () => {
    script()?.dispatchEvent(new Event(event)); // Loaded once for all tests.
  });

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_COZY_PRIVATE_MODE', 'true');
  // Keeps the test DOM from fetching the script.
  vi.spyOn(document.head, 'append').mockImplementation((node) => {
    const element = node as HTMLScriptElement;
    Object.defineProperty(element, 'isConnected', { value: false });
    vi.spyOn(document.head, 'querySelector').mockReturnValue(element);
  });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  wait.mockClear();
  finish.mockClear();
  delete window.clcVerseWait;
  sessionStorage.clear();
  localStorage.clear();
  document.getElementById(COVER_ID)?.remove();
});

test('without the shared screen the plain spinner stands in', async () => {
  render(<Spinner loading />);
  expect(screen.queryByRole('status')).toBeNull();
  await settle('error');
  expect(screen.getByRole('status')).toBeTruthy();
});

test('a part of a usable page keeps its own spinner', () => {
  render(<Spinner loading inline />);
  expect(screen.getByRole('status')).toBeTruthy();
  expect(document.head.append).not.toHaveBeenCalled();
});

test('the shared screen is shown until loading ends, or for a while', async () => {
  vi.useFakeTimers();
  sessionStorage.setItem('cozy.verse', `7:${Date.now()}`);
  window.clcVerseWait = wait;
  const view = render(<Spinner loading />);
  expect(script()!.crossOrigin).toBe('anonymous');
  await settle('load');
  // The verse of the page before, at once.
  expect(wait).toHaveBeenCalledWith({ index: 7, delay: 0, timeout: 8000 });
  expect(screen.queryByRole('status')).toBeNull();
  act(() => void vi.advanceTimersByTime(8000));
  expect(screen.getByRole('status')).toBeTruthy();
  view.rerender(<Spinner loading={false} />);
  expect(finish).toHaveBeenCalledOnce();
  expect(screen.queryByRole('status')).toBeNull();
});

const openPage = (address: string) => {
  window.history.replaceState(null, '', address);
  // The same way the page itself runs it.
  new Function(verseCoverScript)();
  return document.getElementById(COVER_ID);
};

test('the pages of one entry show one waiting screen, from their first frame', async () => {
  vi.useFakeTimers();
  expect(openPage('/auth?from=lf')).toBeNull(); // Never been here.
  window.clcVerseWait = wait;
  const first = render(<Spinner loading />);
  await settle('load');
  first.unmount();

  const cover = openPage('/auth?from=lf')!;
  const verse = cover.textContent!.split(' ')[1]!;
  expect(new URL(withVerse('https://site.example/enter/')).searchParams.get('verse')).toBe(verse);
  carryVerse();
  cover.remove();

  wait.mockClear();
  expect(openPage('/library')!.textContent).toBe(`verse ${verse}`);
  const view = render(<Spinner loading />);
  view.rerender(<Spinner loading={false} />);
  // A wait that follows at once goes on with it.
  view.rerender(<Spinner loading />);
  act(() => void vi.advanceTimersByTime(1000));
  expect(document.getElementById(COVER_ID)).toBeTruthy();
  view.rerender(<Spinner loading={false} />);
  act(() => void vi.advanceTimersByTime(1000));
  expect(document.body.textContent).not.toContain('verse');
  expect(wait).not.toHaveBeenCalled();
  // Not part of an entry.
  expect(openPage('/library')).toBeNull();
});

test('the first waiting screen goes away by itself when nothing takes it over', () => {
  vi.useFakeTimers();
  localStorage.setItem(
    'cozy.verse.next',
    JSON.stringify({ index: 1, html: '<div>verse 1</div>', bg: '#ffffff' }),
  );
  expect(openPage('/auth?from=lf')).toBeTruthy();
  vi.advanceTimersByTime(8000);
  expect(document.getElementById(COVER_ID)).toBeNull();
});

test('a visit too quick for a waiting screen still leaves one for the next', async () => {
  window.clcVerseWait = wait;
  expect(holdVerseCover()).toBeUndefined();
  await settle('load');
  expect(wait).not.toHaveBeenCalled();
  expect(openPage('/auth?from=lf')!.textContent).toMatch(/^verse \d+$/);
});
