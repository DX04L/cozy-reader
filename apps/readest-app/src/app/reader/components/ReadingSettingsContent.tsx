import React from 'react';
import { MdAdd, MdRemove } from 'react-icons/md';
import { PiGear } from 'react-icons/pi';
import { TbBoxMargin } from 'react-icons/tb';
import { useEnv } from '@/context/EnvContext';
import { useBookData } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useTranslation } from '@/hooks/useTranslation';
import { saveViewSettings } from '@/helpers/settings';
import Slider from '@/components/Slider';
import ScreenBrightnessControl from './ScreenBrightnessControl';
import DisplayControls from './DisplayControls';
import { ChineseFont, ReadingBackground } from './ReadingLook';
const FONT_SIZE_LIMITS = { MIN: 8, MAX: 30 } as const;
const LINE_HEIGHT_LIMITS = { MIN: 0.8, MAX: 2.4 } as const;
const MARGIN_CONSTANTS = { MAX_MARGIN_PX: 88, MAX_GAP_PERCENT: 10, MARGIN_RATIO: 50 } as const;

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
    <div className='flex min-h-11 items-center justify-between'>
      <span className='text-sm'>{label}</span>
      <div role='group' aria-label={label} className='flex items-center gap-1'>
        <button
          type='button'
          className='btn btn-ghost eink-bordered h-11 min-h-11 w-11 rounded-full p-0'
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
          className='btn btn-ghost eink-bordered h-11 min-h-11 w-11 rounded-full p-0'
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

interface ReadingSettingsContentProps {
  bookKey: string;
  active?: boolean;
  onClose?: () => void;
  marginIconSize?: number;
}

/** Identical appearance controls for the desktop popover and the mobile Aa sheet. */
const ReadingSettingsContent: React.FC<ReadingSettingsContentProps> = ({
  bookKey,
  active = true,
  onClose,
  marginIconSize = 20,
}) => {
  const _ = useTranslation();
  const { envConfig } = useEnv();
  const { getView, getViewSettings } = useReaderStore();
  const { setSettingsDialogBookKey, setSettingsDialogOpen, setRequestedPanel } = useSettingsStore();
  const isFixedLayout = !!useBookData(bookKey)?.isFixedLayout;
  const viewSettings = getViewSettings(bookKey);
  if (!viewSettings) return null;

  const openSettings = () => {
    onClose?.();
    setSettingsDialogBookKey(bookKey);
    setRequestedPanel('Theme');
    setSettingsDialogOpen(true);
  };

  const changeMargin = (value: number) => {
    const current = getViewSettings(bookKey);
    if (!current) return;
    const { MAX_MARGIN_PX, MAX_GAP_PERCENT } = MARGIN_CONSTANTS;
    const marginPx = Math.round((value / 100) * MAX_MARGIN_PX);
    const gapPercent = Math.round((value / 100) * MAX_GAP_PERCENT);
    current.marginTopPx = marginPx;
    current.marginBottomPx = marginPx / 2;
    current.marginLeftPx = marginPx / 2;
    current.marginRightPx = marginPx / 2;
    void saveViewSettings(envConfig, bookKey, 'gapPercent', gapPercent, false, false);
    const view = getView(bookKey);
    view?.renderer.setAttribute('margin', `${marginPx}px`);
    view?.renderer.setAttribute('gap', `${gapPercent}%`);
    if (current.scrolled) view?.renderer.setAttribute('flow', 'scrolled');
  };
  const marginValue =
    ((viewSettings.marginTopPx ?? 44) / MARGIN_CONSTANTS.MAX_MARGIN_PX +
      (viewSettings.gapPercent ?? 5) / MARGIN_CONSTANTS.MAX_GAP_PERCENT) *
    MARGIN_CONSTANTS.MARGIN_RATIO;

  return (
    <div className='flex w-full flex-col gap-4'>
      {!isFixedLayout && (
        <Stepper
          label={_('Font Size')}
          value={viewSettings.defaultFontSize}
          step={1}
          min={FONT_SIZE_LIMITS.MIN}
          max={FONT_SIZE_LIMITS.MAX}
          onChange={(value) => void saveViewSettings(envConfig, bookKey, 'defaultFontSize', value)}
        />
      )}
      <ReadingBackground />
      <ChineseFont bookKey={bookKey} />
      {!isFixedLayout && (
        <>
          <Stepper
            label={_('Line Spacing')}
            value={viewSettings.lineHeight}
            step={0.1}
            min={LINE_HEIGHT_LIMITS.MIN}
            max={LINE_HEIGHT_LIMITS.MAX}
            onChange={(value) => void saveViewSettings(envConfig, bookKey, 'lineHeight', value)}
          />
          <div className='flex flex-col gap-2'>
            <span className='text-sm'>{_('Page Margin')}</span>
            <Slider
              label={_('Page Margin')}
              initialValue={marginValue}
              bubbleElement={<TbBoxMargin size={marginIconSize} />}
              minLabel={_('Small')}
              maxLabel={_('Large')}
              step={10}
              onChange={changeMargin}
            />
          </div>
        </>
      )}
      <ScreenBrightnessControl active={active} />
      <DisplayControls bookKey={bookKey} />
      <button
        type='button'
        className='btn btn-ghost text-base-content/70 min-h-11 gap-1.5 self-end px-2 font-normal'
        onClick={openSettings}
      >
        <PiGear size={16} />
        {_('Advanced Settings')}
      </button>
    </div>
  );
};

export default ReadingSettingsContent;
