// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import Spinner from '@/components/Spinner';

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));

const finish = vi.fn();
const wait = Object.assign(
  vi.fn((_: object) => finish),
  { count: 28 },
);
const script = () => document.head.querySelector<HTMLScriptElement>('script[src*="verse-wait"]');
const settle = (event: 'load' | 'error') =>
  act(async () => {
    script()!.dispatchEvent(new Event(event));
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
