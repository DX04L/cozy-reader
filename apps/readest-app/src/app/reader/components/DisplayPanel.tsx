import React from 'react';
import { MdAdd, MdRemove } from 'react-icons/md';
import { PiGear } from 'react-icons/pi';
import { useEnv } from '@/context/EnvContext';
import { useBookData } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useThemeStore } from '@/store/themeStore';
import { useTranslation } from '@/hooks/useTranslation';
import { saveViewSettings } from '@/helpers/settings';
import type { ThemeMode } from '@/styles/themes';
import Menu from '@/components/Menu';
import DisplayControls, { DisplayChoice, DisplayRow } from './DisplayControls';
import { FONT_SIZE_LIMITS, LINE_HEIGHT_LIMITS } from './footerbar/FontLayoutPanel';

const Stepper: React.FC<{
  label: string;
  value: number;
  step: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}> = ({ label, value, step, min, max, onChange }) => {
  const _ = useTranslation();
  const change = (delta: number) =>
    onChange(Math.min(max, Math.max(min, Number((value + delta).toFixed(1)))));
  return (
    <div className='flex h-10 items-center justify-between'>
      <span className='text-sm'>{label}</span>
      <div role='group' aria-label={label} className='flex items-center gap-1'>
        <button
          type='button'
          className='btn btn-ghost eink-bordered h-9 min-h-9 w-9 rounded-full p-0'
          aria-label={_('Decrease')}
          disabled={value <= min}
          onClick={() => change(-step)}
        >
          <MdRemove size={18} />
        </button>
        <span aria-live='polite' className='w-10 text-center text-sm tabular-nums'>
          {value}
        </span>
        <button
          type='button'
          className='btn btn-ghost eink-bordered h-9 min-h-9 w-9 rounded-full p-0'
          aria-label={_('Increase')}
          disabled={value >= max}
          onClick={() => change(step)}
        >
          <MdAdd size={18} />
        </button>
      </div>
    </div>
  );
};

interface DisplayPanelProps {
  bookKey: string;
  setIsDropdownOpen?: (open: boolean) => void;
}

/** The "Aa" panel: how this book looks, in one place. Everything else is in Settings. */
const DisplayPanel: React.FC<DisplayPanelProps> = ({ bookKey, setIsDropdownOpen }) => {
  const _ = useTranslation();
  const { envConfig, appService } = useEnv();
  const { getViewSettings } = useReaderStore();
  const { setSettingsDialogBookKey, setSettingsDialogOpen, setRequestedPanel } = useSettingsStore();
  const { themeMode, setThemeMode } = useThemeStore();
  const isFixedLayout = !!useBookData(bookKey)?.isFixedLayout;
  const viewSettings = getViewSettings(bookKey);
  if (!viewSettings) return null;

  const themeModes: { value: ThemeMode; label: string }[] = [
    { value: 'light', label: _('Light Mode') },
    { value: 'dark', label: _('Dark Mode') },
    { value: 'auto', label: _('Auto Mode') },
    ...(appService?.hasAmbientLightSensor
      ? [{ value: 'ambient' as const, label: _('Ambient Mode') }]
      : []),
  ];

  const openSettings = () => {
    setIsDropdownOpen?.(false);
    setSettingsDialogBookKey(bookKey);
    setRequestedPanel(isFixedLayout ? 'Layout' : 'Font');
    setSettingsDialogOpen(true);
  };

  return (
    <Menu
      className='display-panel dropdown-content no-triangle bgcolor-base-200 z-20 mt-1.5 w-88 border p-4! shadow-2xl'
      onCancel={() => setIsDropdownOpen?.(false)}
    >
      <div className='flex flex-col gap-4'>
        <DisplayRow label={_('Theme')}>
          <DisplayChoice
            label={_('Theme')}
            value={themeMode}
            options={themeModes}
            onChange={setThemeMode}
          />
        </DisplayRow>
        {!isFixedLayout && (
          <div>
            <Stepper
              label={_('Font Size')}
              value={viewSettings.defaultFontSize}
              step={1}
              min={FONT_SIZE_LIMITS.MIN}
              max={FONT_SIZE_LIMITS.MAX}
              onChange={(value) =>
                void saveViewSettings(envConfig, bookKey, 'defaultFontSize', value)
              }
            />
            <Stepper
              label={_('Line Spacing')}
              value={viewSettings.lineHeight}
              step={0.1}
              min={LINE_HEIGHT_LIMITS.MIN / LINE_HEIGHT_LIMITS.MULTIPLIER}
              max={LINE_HEIGHT_LIMITS.MAX / LINE_HEIGHT_LIMITS.MULTIPLIER}
              onChange={(value) => void saveViewSettings(envConfig, bookKey, 'lineHeight', value)}
            />
          </div>
        )}
        <DisplayControls bookKey={bookKey} />
        <button
          type='button'
          className='btn btn-ghost btn-sm text-base-content/70 h-9 min-h-9 gap-1.5 self-end px-2 font-normal'
          onClick={openSettings}
        >
          <PiGear size={16} />
          {_('More Settings')}
        </button>
      </div>
    </Menu>
  );
};

export default DisplayPanel;
