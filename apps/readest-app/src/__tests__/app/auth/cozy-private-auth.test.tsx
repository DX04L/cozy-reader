// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import CozyPrivateAuthPanel from '@/app/auth/components/CozyPrivateAuthPanel';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('@/components/BrandLogo', () => ({ default: () => null }));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, options?: Record<string, string>) =>
    options ? key.replace('{{provider}}', options['provider'] || '') : key,
}));

afterEach(cleanup);

test('only Google is offered; no upstream login or sync toggle is exposed', () => {
  render(<CozyPrivateAuthPanel />);
  const button = screen.getByRole('button', { name: 'Sign in with Google' });
  expect((button as HTMLButtonElement).disabled).toBe(true);
  expect(screen.getAllByRole('button')).toHaveLength(2);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
  expect(screen.getByRole('status')).toBeTruthy();
});
