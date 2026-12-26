// @vitest-environment happy-dom
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import SiteLogout from '@/app/clc-logout/page';

const state = vi.hoisted(() => ({ framed: true, end: vi.fn(async () => {}) }));
vi.mock('@/services/cozyAccount', () => ({ isCozyAccountEnabled: () => true }));
vi.mock('@/services/cozySession', () => ({ endCozySession: state.end }));
vi.mock('@/services/cozyHost', () => ({
  HOST_ORIGINS: ['https://linfamily.pages.dev'],
  isFramed: () => state.framed,
}));

afterEach(() => {
  cleanup();
  state.end.mockClear();
  vi.restoreAllMocks();
});

test('in a trusted site’s frame it signs out and says so', async () => {
  state.framed = true;
  const post = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {});
  render(<SiteLogout />);
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith('cozy-signed-out', 'https://linfamily.pages.dev'),
  );
  expect(state.end).toHaveBeenCalledOnce();
});

test('opened as a link it signs nobody out', () => {
  state.framed = false;
  render(<SiteLogout />);
  expect(state.end).not.toHaveBeenCalled();
});
