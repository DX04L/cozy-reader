import React from 'react';
import { MdCheck } from 'react-icons/md';
import { useBookConfig, useBookData } from '@/store/bookDataStore';
import { useLibraryStore } from '@/store/libraryStore';
import { useParallelViewStore } from '@/store/parallelViewStore';
import { useReaderStore } from '@/store/readerStore';
import { useSidebarStore } from '@/store/sidebarStore';
import { useTranslation } from '@/hooks/useTranslation';
import { eventDispatcher } from '@/utils/event';
import { canPairAudiobook } from '@/utils/audiobook';
import { setProofreadRulesVisibility } from '@/app/reader/components/ProofreadRules';
import MenuItem from '@/components/MenuItem';
import useBooksManager from '../hooks/useBooksManager';

interface ReadingToolsMenuProps {
  bookKey: string;
  /** The web has no button of its own for drawing. */
  showDraw?: boolean;
  setIsDropdownOpen?: (isOpen: boolean) => void;
}

/** The less common ways to read, one level down in the reader's ⋮ menu. */
const ReadingToolsMenu: React.FC<ReadingToolsMenuProps> = ({
  bookKey,
  showDraw,
  setIsDropdownOpen,
}) => {
  const _ = useTranslation();
  const { bookKeys, getProgress, getViewSettings, getViewState } = useReaderStore();
  const { getVisibleLibrary } = useLibraryStore();
  const { openParallelView } = useBooksManager();
  const { parallelViews, setParallel, unsetParallel } = useParallelViewStore();
  const bookData = useBookData(bookKey);
  const bookConfig = useBookConfig(bookKey);
  const viewSettings = getViewSettings(bookKey);
  const isFixedLayout = !!bookData?.isFixedLayout;

  const run =
    (event: string, detail: object = {}) =>
    () => {
      setIsDropdownOpen?.(false);
      void eventDispatcher.dispatch(event, { bookKey, ...detail });
    };
  const handleParallelView = (id: string) => {
    openParallelView(id);
    setIsDropdownOpen?.(false);
  };
  // Keep the books on the sections they are on now (#4991).
  const handleSetParallel = () => {
    const sections: Record<string, number> = {};
    for (const key of bookKeys) {
      const section = getProgress(key)?.section?.current;
      if (section !== undefined) sections[key] = section;
    }
    setParallel(bookKeys, sections);
    setIsDropdownOpen?.(false);
  };
  const handleUnsetParallel = () => {
    unsetParallel(bookKeys);
    setIsDropdownOpen?.(false);
  };
  const showProofreadRulesWindow = () => {
    // The window shows the rules of the book the sidebar is on.
    useSidebarStore.getState().setSideBarBookKey(bookKey);
    setProofreadRulesVisibility(true);
    setIsDropdownOpen?.(false);
  };

  return (
    <MenuItem label={_('Reading Tools')}>
      <ul className='flex flex-col ps-1'>
        <MenuItem
          label={_('Auto Scroll')}
          shortcut='Shift+A'
          Icon={getViewState(bookKey)?.autoScrollEnabled ? MdCheck : undefined}
          onClick={run('autoscroll-toggle')}
          // Paginated reflowable pages are wiped in (#7575).
          disabled={!viewSettings?.scrolled && isFixedLayout}
        />
        {!isFixedLayout && (
          <MenuItem
            label={_('Paragraph Mode')}
            shortcut='Shift+P'
            Icon={viewSettings?.paragraphMode?.enabled ? MdCheck : undefined}
            onClick={run('toggle-paragraph-mode')}
          />
        )}
        {/* A PDF's text layer reads like any book's text (#8182). */}
        {(!isFixedLayout || bookData?.book?.format === 'PDF') && (
          <MenuItem
            label={_('Speed Reading Mode')}
            shortcut='Shift+V'
            onClick={run('rsvp-start')}
          />
        )}
        {showDraw && (
          <MenuItem
            label={_('Instant {{action}}', { action: _('Draw') })}
            onClick={run('handwriting', { action: 'toggle' })}
          />
        )}
        <MenuItem
          label={_('Parallel Read')}
          buttonClass={bookKeys.length > 1 ? 'lg:tooltip lg:tooltip-bottom' : ''}
          tooltip={parallelViews.length > 0 ? _('Disable') : _('Enable')}
          Icon={parallelViews.length > 0 && bookKeys.length > 1 ? MdCheck : undefined}
        >
          <ul className='max-h-60 overflow-y-auto'>
            {getVisibleLibrary()
              .filter((book) => !!book.downloadedAt)
              .slice(0, 20)
              .map((book) => (
                <MenuItem
                  key={book.hash}
                  Icon={
                    <img
                      src={book.coverImageUrl!}
                      alt={book.title}
                      width={56}
                      height={80}
                      className='aspect-auto max-h-8 max-w-4 rounded-xs shadow-md'
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = 'none';
                      }}
                    />
                  }
                  label={book.title}
                  labelClass='max-w-36'
                  onClick={() => handleParallelView(book.hash)}
                />
              ))}
          </ul>
        </MenuItem>
        {bookKeys.length > 1 &&
          (parallelViews.length > 0 ? (
            <MenuItem label={_('Exit Parallel Sync')} onClick={handleUnsetParallel} />
          ) : (
            <MenuItem label={_('Enter Parallel Sync')} onClick={handleSetParallel} />
          ))}
        <MenuItem label={_('Proofread')} onClick={showProofreadRulesWindow} />
        {canPairAudiobook(bookData) && (
          <MenuItem
            label={bookConfig?.audiobook ? _('Manage Audiobook') : _('Pair Audiobook')}
            onClick={run('manage-audiobook')}
          />
        )}
      </ul>
    </MenuItem>
  );
};

export default ReadingToolsMenu;
