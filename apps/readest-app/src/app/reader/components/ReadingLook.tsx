import React from 'react';
import { useEnv } from '@/context/EnvContext';
import { useBookData } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useThemeStore } from '@/store/themeStore';
import { useTranslation } from '@/hooks/useTranslation';
import { saveViewSettings } from '@/helpers/settings';
import { stubTranslation as _s } from '@/utils/misc';
import type { ThemeMode } from '@/styles/themes';
import { DisplayChoice, DisplayRow } from './DisplayControls';

// The page colours a book is read on; every other colour is in Settings.
const READING_COLORS: { id: string; label: string; color: string; mode: ThemeMode }[] = [
  { id: 'white', label: _s('White'), color: 'default', mode: 'light' },
  { id: 'paper', label: _s('Paper'), color: 'sepia', mode: 'light' },
  { id: 'black', label: _s('Black'), color: 'default', mode: 'dark' },
];

// Noto Sans TC is the sans face closest to Microsoft JhengHei that every
// platform can load; Settings has the rest.
const CHINESE_FONTS = [
  { value: 'Noto Sans TC', label: _s('Sans (JhengHei-like)') },
  { value: 'LXGW WenKai TC', label: _s('Kai') },
];

/** The colour behind the text, on its own or following the system. */
export const ReadingBackground: React.FC = () => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { readerThemeMode, readerThemeColor, setScopedThemeMode, setScopedThemeColor } =
    useThemeStore();
  const active = READING_COLORS.find(
    ({ color, mode }) => color === readerThemeColor && mode === readerThemeMode,
  );

  const choose = (id: string) => {
    const picked = READING_COLORS.find((c) => c.id === id);
    if (picked) setScopedThemeColor('reader', picked.color);
    setScopedThemeMode('reader', picked?.mode ?? (id as ThemeMode));
  };

  return (
    <DisplayRow label={_('Reading Background')}>
      <DisplayChoice
        label={_('Reading Background')}
        value={active?.id ?? readerThemeMode}
        options={[
          ...READING_COLORS.map(({ id, label }) => ({ value: id, label: _(label) })),
          { value: 'auto', label: _('Auto') },
          ...(appService?.hasAmbientLightSensor
            ? [{ value: 'ambient', label: _('Ambient Mode') }]
            : []),
        ]}
        onChange={choose}
      />
    </DisplayRow>
  );
};

export const ChineseFont: React.FC<{ bookKey: string }> = ({ bookKey }) => {
  const _ = useTranslation();
  const { envConfig } = useEnv();
  const { getViewSettings } = useReaderStore();
  const viewSettings = getViewSettings(bookKey);
  const isFixedLayout = !!useBookData(bookKey)?.isFixedLayout;
  if (!viewSettings || isFixedLayout) return null;
  return (
    <DisplayRow label={_('Chinese Font')}>
      <DisplayChoice
        label={_('Chinese Font')}
        value={viewSettings.defaultCJKFont}
        options={CHINESE_FONTS.map(({ value, label }) => ({
          value,
          label: <span style={{ fontFamily: `"${value}", sans-serif` }}>{_(label)}</span>,
        }))}
        onChange={(font) => void saveViewSettings(envConfig, bookKey, 'defaultCJKFont', font)}
      />
    </DisplayRow>
  );
};
