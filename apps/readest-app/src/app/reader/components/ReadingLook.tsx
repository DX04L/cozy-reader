import clsx from 'clsx';
import React from 'react';
import { TbSunMoon } from 'react-icons/tb';
import { MdOutlineSensors } from 'react-icons/md';
import { useEnv } from '@/context/EnvContext';
import { useBookData } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useThemeStore } from '@/store/themeStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useTranslation } from '@/hooks/useTranslation';
import { saveViewSettings } from '@/helpers/settings';
import { stubTranslation as _s } from '@/utils/misc';
import { customThemeToTheme, themes, type ThemeMode } from '@/styles/themes';
import { DisplayChoice, DisplayRow } from './DisplayControls';

// The page colours a book is read on; every other colour is in Settings.
const READING_COLORS: { id: string; label: string; color: string; mode: 'light' | 'dark' }[] = [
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
  const customThemes = useSettingsStore((state) => state.settings.globalReadSettings?.customThemes);
  const palettes = themes.concat((customThemes ?? []).map(customThemeToTheme));
  const activePreset = READING_COLORS.find(
    ({ color, mode }) => color === readerThemeColor && mode === readerThemeMode,
  );
  const active = activePreset?.id ?? readerThemeMode;
  const currentPalette = palettes.find((theme) => theme.name === readerThemeColor);
  const showCurrent = !activePreset && readerThemeColor !== 'default';
  const choose = (id: string) => {
    const picked = READING_COLORS.find((c) => c.id === id);
    if (picked) setScopedThemeColor('reader', picked.color);
    setScopedThemeMode('reader', picked?.mode ?? (id as ThemeMode));
  };

  const options = [
    ...READING_COLORS.map(({ id, label, color, mode }) => ({
      id,
      label: _(label),
      palette: themes.find((theme) => theme.name === color)!.colors[mode],
      icon: <span className='text-lg font-semibold'>Aa</span>,
    })),
    { id: 'auto', label: _('Auto'), palette: undefined, icon: <TbSunMoon size={24} /> },
    ...(appService?.hasAmbientLightSensor
      ? [
          {
            id: 'ambient',
            label: _('Ambient Mode'),
            palette: undefined,
            icon: <MdOutlineSensors size={24} />,
          },
        ]
      : []),
  ];

  return (
    <div className='flex w-full flex-col gap-2'>
      <div className='flex flex-wrap items-center justify-between gap-1'>
        <span className='text-sm font-medium'>{_('Reading Theme')}</span>
        {showCurrent && currentPalette && (
          <span className='text-base-content/70 text-xs'>{_(currentPalette.label)}</span>
        )}
      </div>
      <div role='radiogroup' aria-label={_('Reading Theme')} className='grid grid-cols-4 gap-2'>
        {options.map(({ id, label, palette, icon }) => (
          <button
            key={id}
            type='button'
            role='radio'
            aria-label={label}
            aria-checked={active === id}
            onClick={() => choose(id)}
            className={clsx(
              'flex min-w-0 flex-col items-center gap-1 rounded-lg border-2 p-1 text-xs focus-visible:outline-2 focus-visible:outline-offset-1',
              active === id ? 'border-base-content font-semibold' : 'border-transparent',
            )}
          >
            <span
              className='eink-bordered eink:text-base-content! bg-base-300/50 border-base-content/20 flex h-11 w-full items-center justify-center rounded-md border'
              style={
                palette
                  ? { backgroundColor: palette['base-100'], color: palette['base-content'] }
                  : undefined
              }
            >
              {icon}
            </span>
            <span className='max-w-full text-center leading-tight break-words'>{label}</span>
          </button>
        ))}
      </div>
    </div>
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
