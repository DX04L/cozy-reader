import React from 'react';
import { useEnv } from '@/context/EnvContext';
import { useBookData } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useTranslation } from '@/hooks/useTranslation';
import SegmentedControl, { type SegmentedControlOption } from '@/components/SegmentedControl';
import { setBookScrolled, setPageTurn } from '../utils/displayActions';
import { getPageTurnStyleOptions, getShownPageTurnStyle } from '../utils/pageTurnStyles';
import { useBookToolProvider } from './bookTools/useBookToolProvider';
import type { BookToolProvider } from './bookTools/registry';

export const DisplayRow: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({
  label,
  hint,
  children,
}) => (
  <div className='flex w-full flex-col gap-1.5'>
    <span className='text-base-content/70 text-xs font-medium'>{label}</span>
    {children}
    {hint && <span className='text-base-content/70 text-xs'>{hint}</span>}
  </div>
);

/** One choice of a display panel, tall enough for a finger. */
export const DisplayChoice = <T extends string>({
  label,
  ...props
}: {
  label: string;
  value: T;
  options: SegmentedControlOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) => (
  <SegmentedControl
    {...props}
    ariaLabel={label}
    fullWidth
    className='bg-base-300/50! [&>button]:min-h-10 [&>button]:px-1.5!'
  />
);

const BookTypeControls: React.FC<{
  bookKey: string;
  useDisplaySections: NonNullable<BookToolProvider['useDisplaySections']>;
}> = ({ bookKey, useDisplaySections }) =>
  useDisplaySections(bookKey).map((section) => (
    <DisplayRow key={section.id} label={section.title}>
      <DisplayChoice
        label={section.title}
        value={section.value}
        options={section.options}
        onChange={section.onSelect}
      />
    </DisplayRow>
  ));

/**
 * How the pages of a book move and are set out: turning or scrolling, the
 * page-turn animation, and what the book's type adds. Shared by the Aa panel
 * on a computer and the font panel on a phone.
 */
const DisplayControls: React.FC<{ bookKey: string }> = ({ bookKey }) => {
  const _ = useTranslation();
  const { envConfig, appService } = useEnv();
  const { getViewSettings } = useReaderStore();
  const viewSettings = getViewSettings(bookKey);
  const provider = useBookToolProvider(bookKey);
  const isFixedLayout = !!useBookData(bookKey)?.isFixedLayout;
  // Fixed layouts choose their flow with the page controls in the reader's menu, and
  // nothing animates their turns on the web.
  if (!viewSettings || isFixedLayout) return null;

  const { scrolled, animated, isEink, pageTurnStyle } = viewSettings;
  const styles = getPageTurnStyleOptions(_, !!appService?.supportsViewTransitionGroup);
  const hint = scrolled
    ? _('Page animations are for turning pages, not scrolling')
    : isEink
      ? _('Page animations are off in E-Ink mode')
      : styles.length === 1
        ? _('This browser can only animate pages this way')
        : undefined;

  return (
    <>
      <DisplayRow label={_('Reading Mode')}>
        <DisplayChoice
          label={_('Reading Mode')}
          value={scrolled ? 'scrolled' : 'paginated'}
          options={[
            { value: 'paginated', label: _('Turn Pages') },
            { value: 'scrolled', label: _('Scroll') },
          ]}
          onChange={(value) => void setBookScrolled(envConfig, bookKey, value === 'scrolled')}
        />
      </DisplayRow>
      <DisplayRow label={_('Paging Animation')} hint={hint}>
        <DisplayChoice
          label={_('Paging Animation')}
          value={animated && !isEink ? getShownPageTurnStyle(pageTurnStyle, styles) : 'none'}
          options={[...styles, { value: 'none', label: _('None') }]}
          disabled={scrolled || isEink}
          onChange={(value) => void setPageTurn(envConfig, bookKey, value)}
        />
      </DisplayRow>
      {provider?.useDisplaySections && (
        <BookTypeControls bookKey={bookKey} useDisplaySections={provider.useDisplaySections} />
      )}
    </>
  );
};

export default DisplayControls;
