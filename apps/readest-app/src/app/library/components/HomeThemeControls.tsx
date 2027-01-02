import clsx from 'clsx';
import React from 'react';
import { PiGear } from 'react-icons/pi';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useThemeStore } from '@/store/themeStore';
import { useSettingsStore } from '@/store/settingsStore';
import { getLibraryViewSettings, saveSysSettings } from '@/helpers/settings';
import { customThemeToTheme, themes, type ThemeMode } from '@/styles/themes';
import { PREDEFINED_TEXTURES } from '@/styles/textures';
import SegmentedControl from '@/components/SegmentedControl';
import LibraryLayoutControls from './LibraryLayoutControls';

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div role='radiogroup' aria-label={label} className='flex flex-col gap-2'>
    <span className='text-base-content/70 text-xs font-medium'>{label}</span>
    {children}
  </div>
);

const swatchClass = (active: boolean, shape: string) =>
  clsx('border', shape, active ? 'border-primary ring-primary ring-2' : 'border-base-content/30');

/** The home page's own look in the library menu. Books keep their reading colours. */
const HomeThemeControls: React.FC<{ onOpenMore: () => void }> = ({ onOpenMore }) => {
  const _ = useTranslation();
  const { envConfig, appService } = useEnv();
  const { settings } = useSettingsStore();
  const { themeMode, themeColor, isDarkMode, setScopedThemeMode, setScopedThemeColor } =
    useThemeStore();
  const customThemes = settings.globalReadSettings?.customThemes ?? [];
  const textureId = getLibraryViewSettings(settings).backgroundTextureId;

  const modes: { value: ThemeMode; label: string }[] = [
    { value: 'light', label: _('Light Mode') },
    { value: 'dark', label: _('Dark Mode') },
    { value: 'auto', label: _('Auto Mode') },
    ...(appService?.hasAmbientLightSensor
      ? [{ value: 'ambient' as const, label: _('Ambient Mode') }]
      : []),
  ];

  return (
    <div className='flex w-60 flex-col gap-4 px-2 py-3'>
      <SegmentedControl
        ariaLabel={_('Theme Mode')}
        value={themeMode}
        options={modes}
        onChange={(mode) => setScopedThemeMode('library', mode)}
        fullWidth
        className='bg-base-300/50! [&>button]:min-h-10 [&>button]:px-1!'
      />
      <LibraryLayoutControls />
      <Row label={_('Color')}>
        <div className='grid grid-cols-6 gap-2'>
          {themes.concat(customThemes.map(customThemeToTheme)).map(({ name, label, colors }) => {
            const palette = isDarkMode ? colors.dark : colors.light;
            return (
              <button
                key={name}
                type='button'
                role='radio'
                aria-checked={themeColor === name}
                aria-label={_(label)}
                title={_(label)}
                onClick={() => setScopedThemeColor('library', name)}
                className={swatchClass(
                  themeColor === name,
                  'flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold',
                )}
                style={{ backgroundColor: palette['base-100'], color: palette['base-content'] }}
              >
                Aa
              </button>
            );
          })}
        </div>
      </Row>
      <Row label={_('Background Image')}>
        <div className='grid grid-cols-3 gap-2'>
          {PREDEFINED_TEXTURES.map(({ id, name, url }) => (
            <button
              key={id}
              type='button'
              role='radio'
              aria-checked={textureId === id}
              aria-label={_(name)}
              title={_(name)}
              onClick={() => void saveSysSettings(envConfig, 'libraryBackgroundTextureId', id)}
              className={swatchClass(
                textureId === id,
                'bg-base-100 h-11 rounded-md bg-cover bg-top text-xs',
              )}
              style={url ? { backgroundImage: `url("${url}")` } : undefined}
            >
              {id === 'none' && _('None')}
            </button>
          ))}
        </div>
      </Row>
      <button
        type='button'
        className='btn btn-ghost btn-sm text-base-content/70 h-9 min-h-9 gap-1.5 self-end px-2 font-normal'
        onClick={onOpenMore}
      >
        <PiGear size={16} />
        {_('More Settings')}
      </button>
    </div>
  );
};

export default HomeThemeControls;
