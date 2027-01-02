// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import HomeThemeControls from '@/app/library/components/HomeThemeControls';
import { useSettingsStore } from '@/store/settingsStore';
import { useThemeStore } from '@/store/themeStore';
import type { SystemSettings } from '@/types/settings';

const saveSysSettings = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({
  useRouter: () => ({}),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ envConfig: {}, appService: null }) }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/helpers/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/helpers/settings')>()),
  saveSysSettings,
}));

const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));

beforeEach(() => {
  localStorage.clear();
  useThemeStore.getState().resetThemeScopes();
  useSettingsStore.setState({ settings: {} as SystemSettings });
});
afterEach(cleanup);

it('changes the home page and leaves the reading colours alone', () => {
  render(<HomeThemeControls onOpenMore={vi.fn()} />);
  choose('Dark Mode');
  choose('Sky');

  const { getScopedTheme } = useThemeStore.getState();
  expect(getScopedTheme('library')).toEqual({ themeMode: 'dark', themeColor: 'sky' });
  expect(getScopedTheme('reader')).toEqual({ themeMode: 'auto', themeColor: 'default' });
  expect(screen.getByRole('radio', { name: 'Sky' }).getAttribute('aria-checked')).toBe('true');
});

it('puts a background image on the home page', () => {
  render(<HomeThemeControls onOpenMore={vi.fn()} />);
  expect(screen.getByRole('radio', { name: 'None' }).getAttribute('aria-checked')).toBe('true');
  choose('Leaves');
  expect(saveSysSettings).toHaveBeenCalledWith({}, 'libraryBackgroundTextureId', 'leaves');
});
