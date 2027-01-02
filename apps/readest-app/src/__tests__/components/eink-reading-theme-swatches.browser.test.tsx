/** Test resolved contrast of the shared Aa theme swatches in real CSS. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import tinycolor from 'tinycolor2';
import { ReadingBackground } from '@/app/reader/components/ReadingLook';

await import('@/styles/globals.css');

const theme = vi.hoisted(() => ({
  readerThemeMode: 'light',
  readerThemeColor: 'default',
  setScopedThemeMode: () => {},
  setScopedThemeColor: () => {},
}));

vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (s: string) => s,
}));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({ envConfig: {}, appService: null }),
}));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: (select: (state: unknown) => unknown) =>
    select({ settings: { globalReadSettings: { customThemes: [] } } }),
}));
vi.mock('@/store/themeStore', () => ({
  useThemeStore: () => theme,
}));

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-eink');
  document.documentElement.removeAttribute('data-theme');
});

const measure = (mode: 'light' | 'dark', eink: boolean) => {
  theme.readerThemeMode = mode;
  document.documentElement.setAttribute('data-theme', `default-${mode}`);
  if (eink) document.documentElement.setAttribute('data-eink', 'true');
  render(<ReadingBackground />);
  return ['White', 'Paper', 'Black', 'Auto'].map((name) => {
    const swatch = screen.getByRole('radio', { name }).firstElementChild!;
    const style = getComputedStyle(swatch);
    return {
      name,
      bg: style.backgroundColor,
      contrast: tinycolor.readability(style.backgroundColor, style.color),
    };
  });
};

describe('Aa theme swatches on e-ink', () => {
  it.each(['light', 'dark'] as const)('keeps every swatch readable in %s mode', (mode) => {
    for (const swatch of measure(mode, true)) {
      expect(swatch.contrast, swatch.name).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('previews the dark palette off e-ink', () => {
    expect(measure('light', false).find((swatch) => swatch.name === 'Black')?.bg).toBe(
      'rgb(34, 34, 34)',
    );
  });
  it.each([
    280, 320, 352, 560,
  ])('fits a %ipx panel with 44px touch targets in LTR and RTL', (width) => {
    for (const dir of ['ltr', 'rtl'] as const) {
      const { container } = render(
        <div dir={dir} style={{ width }}>
          <ReadingBackground />
        </div>,
      );
      const group = screen.getByRole('radiogroup', { name: 'Reading Theme' });
      expect(group.scrollWidth).toBeLessThanOrEqual(group.clientWidth);
      for (const button of screen.getAllByRole('radio')) {
        expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
        expect(button.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
      }
      cleanup();
      expect(container.childElementCount).toBe(0);
    }
  });
});
