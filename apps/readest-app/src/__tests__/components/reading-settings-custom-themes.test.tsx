// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ReadingBackground } from '@/app/reader/components/ReadingLook';
import ThemeColorSelector from '@/components/settings/theme/ThemeColorSelector';
import { customThemeToTheme, themes } from '@/styles/themes';
import type { CustomTheme } from '@/styles/themes';

const paper: CustomTheme = {
  name: 'a1b2c3',
  label: 'Paper',
  colors: {
    light: { bg: '#f4ecd8', fg: '#3b3024', primary: '#8a5a2b' },
    dark: { bg: '#1e1b16', fg: '#d8cbb0', primary: '#c08a4a' },
  },
};

const theme = vi.hoisted(() => ({
  readerThemeMode: 'light',
  readerThemeColor: 'default',
  setScopedThemeMode: vi.fn(),
  setScopedThemeColor: vi.fn(),
}));

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string) => key,
}));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {}, appService: null }),
}));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: (select: (state: unknown) => unknown) =>
    select({ settings: { globalReadSettings: { customThemes: [paper] } } }),
}));
vi.mock('@/store/themeStore', () => ({
  useThemeStore: () => theme,
}));

describe('custom themes in the unified reading settings', () => {
  afterEach(() => {
    cleanup();
    theme.readerThemeColor = 'default';
    theme.setScopedThemeColor.mockClear();
    theme.setScopedThemeMode.mockClear();
  });

  it('keeps the current custom theme visible without adding another quick preset', () => {
    theme.readerThemeColor = 'a1b2c3';
    render(<ReadingBackground />);
    expect(screen.getByText('Paper', { selector: 'div > span' })).toBeTruthy();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(theme.setScopedThemeColor).not.toHaveBeenCalled();
  });

  it('still lists, paints and selects the custom theme in advanced settings', () => {
    const onChange = vi.fn();
    render(
      <ThemeColorSelector
        themes={themes.concat(customThemeToTheme(paper))}
        themeColor='default'
        isDarkMode={false}
        onThemeColorChange={onChange}
        onCreateTheme={vi.fn()}
        onEditTheme={vi.fn()}
      />,
    );
    const custom = screen.getByText('Paper').closest('button')!;
    expect(custom.style.backgroundColor).toBe('#f4ecd8');
    fireEvent.click(custom);
    expect(onChange).toHaveBeenCalledWith('a1b2c3');
  });

  it('switches to a preset only when selected explicitly', () => {
    theme.readerThemeColor = 'a1b2c3';
    render(<ReadingBackground />);
    fireEvent.click(screen.getByRole('radio', { name: 'Black' }));
    expect(theme.setScopedThemeColor).toHaveBeenCalledWith('reader', 'default');
    expect(theme.setScopedThemeMode).toHaveBeenCalledWith('reader', 'dark');
  });
});
