import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PiSun } from 'react-icons/pi';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { useDeviceControlStore } from '@/store/deviceStore';
import { saveSysSettings } from '@/helpers/settings';
import { debounce } from '@/utils/debounce';
import Slider from '@/components/Slider';

const SCREEN_BRIGHTNESS_LIMITS = {
  MIN: 0,
  MAX: 100,
  DEFAULT: 50,
} as const;

const ScreenBrightnessControl: React.FC<{ active: boolean }> = ({ active }) => {
  const _ = useTranslation();
  const { envConfig, appService } = useEnv();
  const { settings } = useSettingsStore();
  const { getScreenBrightness, setScreenBrightness } = useDeviceControlStore();
  const [screenBrightnessValue, setScreenBrightnessValue] = useState(
    settings.screenBrightness >= 0 ? settings.screenBrightness : SCREEN_BRIGHTNESS_LIMITS.DEFAULT,
  );

  useEffect(() => {
    if (!appService?.isMobileApp) return;
    if (!active || !appService.hasScreenBrightness) return;

    getScreenBrightness().then((brightness) => {
      if (brightness >= 0.0 && brightness <= 1.0) {
        const screenBrightness = Math.round(brightness * 100);
        setScreenBrightnessValue(screenBrightness);
      }
    });
  }, [active, appService, getScreenBrightness]);

  const debouncedSetScreenBrightness = useMemo(
    () =>
      debounce(async (value: number) => {
        if (!settings.autoScreenBrightness) {
          saveSysSettings(envConfig, 'screenBrightness', value);
        }
        await setScreenBrightness(value / 100, settings.autoScreenBrightness);
      }, 100),
    [envConfig, setScreenBrightness, settings.autoScreenBrightness],
  );

  const handleScreenBrightnessChange = useCallback(
    async (value: number) => {
      if (!appService?.isMobileApp) return;

      setScreenBrightnessValue(value);
      debouncedSetScreenBrightness(value);
    },
    [appService, debouncedSetScreenBrightness],
  );

  if (!appService?.hasScreenBrightness) return null;

  return (
    <div className='flex w-full flex-col gap-2'>
      <span className='text-sm'>{_('Screen Brightness')}</span>
      <Slider
        label={_('Screen Brightness')}
        initialValue={screenBrightnessValue}
        bubbleLabel={`${screenBrightnessValue}`}
        minIcon={<PiSun size={16} />}
        maxIcon={<PiSun size={24} />}
        onChange={handleScreenBrightnessChange}
        min={SCREEN_BRIGHTNESS_LIMITS.MIN}
        max={SCREEN_BRIGHTNESS_LIMITS.MAX}
        valueToPosition={(value: number, min: number, max: number): number => {
          if (value <= min) return 0;
          if (value >= max) return 100;
          // Use exponential mapping: position = 100 * ((value/max)^0.5)
          const normalized = value / max;
          const position = Math.pow(normalized, 0.5) * 100;
          return position;
        }}
        positionToValue={(position: number, min: number, max: number): number => {
          if (position <= 0) return min;
          if (position >= 100) return max;
          // Inverse of the above: value = max * (position/100)^2
          const normalized = position / 100;
          const value = Math.pow(normalized, 2) * max;
          return Math.max(min, Math.min(max, value));
        }}
      />
    </div>
  );
};

export default ScreenBrightnessControl;
