import clsx from 'clsx';
import React, { useEffect, useState } from 'react';
import { useThemeStore } from '@/store/themeStore';
import { useTranslation } from '@/hooks/useTranslation';
import { isCozyPrivateMode } from '@/services/cozyPrivacy';
import { VERSE_WAIT_MS } from '@/services/cozyVerseCover';
import { startVerseWait } from '@/services/cozyVerseWait';

const Spinner: React.FC<{
  loading: boolean;
  className?: string;
  /** Part of a page that stays usable, so the shared waiting screen must not cover it. */
  inline?: boolean;
}> = ({ loading, className, inline = false }) => {
  const _ = useTranslation();
  const { safeAreaInsets } = useThemeStore();
  const shared = loading && !inline && isCozyPrivateMode();
  // The plain spinner stands in when the shared screen cannot load or has given the page back.
  const [plain, setPlain] = useState(false);

  useEffect(() => {
    if (!shared) return;
    setPlain(false);
    const timer = setTimeout(() => setPlain(true), VERSE_WAIT_MS);
    const finish = startVerseWait(() => setPlain(true));
    return () => {
      clearTimeout(timer);
      finish();
    };
  }, [shared]);

  if (!loading || (shared && !plain)) return null;

  return (
    <div
      className={clsx('absolute left-1/2 top-4 -translate-x-1/2 transform text-center')}
      style={{
        paddingTop: `${(safeAreaInsets?.top || 0) + 64}px`,
      }}
      role='status'
    >
      <span
        className={clsx('loading loading-lg not-eink:loading-dots eink:loading-spinner', className)}
      ></span>
      <span className='sr-only'>{_('Loading...')}</span>
    </div>
  );
};

export default Spinner;
