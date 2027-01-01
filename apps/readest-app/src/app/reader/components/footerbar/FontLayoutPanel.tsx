import clsx from 'clsx';
import React from 'react';
import { useEnv } from '@/context/EnvContext';
import { useReaderStore } from '@/store/readerStore';
import ReadingSettingsContent from '../ReadingSettingsContent';
import ScreenBrightnessControl from '../ScreenBrightnessControl';

interface FontLayoutPanelProps {
  bookKey: string;
  actionTab: string;
  bottomOffset: string;
  marginIconSize: number;
  forceMobileLayout: boolean;
  // Keeps the panel clear of iPhone Duo's side status strip (#6307).
  insetStyle?: React.CSSProperties;
}

export const FontLayoutPanel: React.FC<FontLayoutPanelProps> = ({
  bookKey,
  actionTab,
  bottomOffset,
  marginIconSize,
  forceMobileLayout,
  insetStyle,
}) => {
  const { appService } = useEnv();
  const { setHoveredBookKey } = useReaderStore();
  const active = actionTab === 'font';
  const classes = clsx(
    'footerbar-font-mobile not-eink:bg-base-200 eink:bg-base-100 absolute flex w-full flex-col items-center px-4 transition-all',
    'eink:border-base-content eink:border-t',
    !forceMobileLayout && 'sm:hidden',
    // The TTS player measures the settled height. Keep it independent of the
    // transform-only animation, and cap the sheet on short/landscape screens.
    'max-h-[calc(100dvh-10rem)] overflow-y-auto pb-4 pt-4',
    active
      ? 'pointer-events-auto translate-y-0 ease-out'
      : 'pointer-events-none invisible translate-y-full overflow-hidden! ease-in',
  );

  return (
    <div
      className={classes}
      style={{
        bottom: appService?.isAndroidApp
          ? `calc(env(safe-area-inset-bottom) + 64px)`
          : bottomOffset,
        ...insetStyle,
      }}
    >
      <ReadingSettingsContent
        bookKey={bookKey}
        brightnessControl={<ScreenBrightnessControl active={active} />}
        onClose={() => setHoveredBookKey('')}
        marginIconSize={marginIconSize}
      />
    </div>
  );
};
