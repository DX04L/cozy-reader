import clsx from 'clsx';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { FaChevronDown, FaSearch } from 'react-icons/fa';
import { MdClose, MdHistory, MdManageSearch } from 'react-icons/md';
import { PiPlus } from 'react-icons/pi';
import { MdOutlineMenu } from 'react-icons/md';
import { IoMdCloseCircle } from 'react-icons/io';
import { useMediaQuery } from 'react-responsive';
import SidePanelIcon from '@/components/SidePanelIcon';

import { useEnv } from '@/context/EnvContext';
import { useThemeStore } from '@/store/themeStore';
import { useTranslation } from '@/hooks/useTranslation';
import type { LibrarySearchConfig, LibrarySearchTarget } from '@/types/book';
import { useLibraryStore } from '@/store/libraryStore';
import { useTrafficLight } from '@/hooks/useTrafficLight';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import useShortcuts from '@/hooks/useShortcuts';
import WindowButtons from '@/components/WindowButtons';
import { getDirFromUILanguage } from '@/utils/rtl';
import Dropdown from '@/components/Dropdown';
import SegmentedControl from '@/components/SegmentedControl';
import BoxedList from '@/components/settings/primitives/BoxedList';
import SettingLabel from '@/components/settings/primitives/SettingLabel';
import {
  addLibrarySearchHistory,
  clearLibrarySearchHistory,
  loadLibrarySearchHistory,
  removeLibrarySearchHistory,
} from '../utils/searchHistory';
import LibraryMenu from './LibraryMenu';
import LibrarySearchOptionsMenu from './LibrarySearchOptionsMenu';

// The search field folds into a magnifier when it would be left with less than this.
const MIN_READER_SEARCH_WIDTH = 280;
// Kept for the book title and the gaps around it before the search field gets any room.
const READER_TITLE_WIDTH = 176;

/** What the reader puts in this header while a book is open on a computer. */
interface ReaderHeaderProps {
  title?: React.ReactNode;
  /** Where the open book's own tools are rendered. */
  toolsSlot: HTMLElement | null;
  setToolsSlot: (slot: HTMLElement | null) => void;
  onGoToLibrary: () => void;
  /** Where the search field looks: the open book, or the library. */
  searchScope: ReaderSearchScope;
  onSearchScopeChange: (scope: ReaderSearchScope) => void;
}

export type ReaderSearchScope = 'book' | 'library';

interface LibraryHeaderProps {
  reader?: ReaderHeaderProps;
  /** Opens the home side panel on narrow screens, where it is hidden. */
  onToggleSidePanel?: () => void;
  sidePanelOpen?: boolean;
  isSelectMode: boolean;
  isSelectAll: boolean;
  onPullLibrary: () => void;
  onImport: (anchor: HTMLElement) => void;
  importMenuAnchor: HTMLElement | null;
  onToggleSelectMode?: () => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  searchQuery: string;
  searchTarget: LibrarySearchTarget;
  searchConfig: LibrarySearchConfig;
  onSearchConfigChange: (config: LibrarySearchConfig) => void;
  onSearchQueryChange: (query: string) => void;
  onSearchQueryApply?: (query: string) => void;
  onSearchTargetChange: (target: LibrarySearchTarget) => void;
}

const LibraryHeader: React.FC<LibraryHeaderProps> = ({
  reader,
  onToggleSidePanel,
  sidePanelOpen = false,
  isSelectMode,
  isSelectAll,
  onPullLibrary,
  onImport,
  importMenuAnchor,
  onToggleSelectMode,
  onSelectAll,
  onDeselectAll,
  searchQuery,
  searchTarget,
  searchConfig,
  onSearchConfigChange,
  onSearchQueryChange,
  onSearchQueryApply = onSearchQueryChange,
  onSearchTargetChange,
}) => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { systemUIVisible, statusBarHeight, isDarkMode } = useThemeStore();
  const { currentBookshelf } = useLibraryStore();

  const headerRef = useRef<HTMLDivElement>(null);
  const { isTrafficLightVisible } = useTrafficLight(headerRef);
  const iconSize18 = useResponsiveSize(18);
  const { safeAreaInsets: insets, isIPhoneDuo } = useThemeStore();
  const isRtl = getDirFromUILanguage() === 'rtl';

  useShortcuts({
    onToggleSelectMode,
  });

  const narrow = useMediaQuery({ maxWidth: 767 });
  const compact = narrow && !reader;
  const [readerSearchFolded, setReaderSearchFolded] = useState(false);
  const folded = compact || (!!reader && readerSearchFolded);
  const brandRef = useRef<HTMLDivElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchToggleRef = useRef<HTMLButtonElement>(null);
  const sidePanelToggleRef = useRef<HTMLButtonElement>(null);
  const panelWasOpen = useRef(sidePanelOpen);
  useEffect(() => {
    if (compact && panelWasOpen.current && !sidePanelOpen) {
      sidePanelToggleRef.current?.focus();
    }
    panelWasOpen.current = sidePanelOpen;
  }, [compact, sidePanelOpen]);
  const searchRowId = useId();
  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);
  const historyId = useId();
  const importButtonId = useId();
  const [historyOpen, setHistoryOpen] = useState(false);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);
  const matchingHistory = searchHistory.filter((term) =>
    term.toLocaleLowerCase().includes(searchQuery.trim().toLocaleLowerCase()),
  );
  const searchesBook = reader?.searchScope === 'book';
  // The book keeps a search history of its own, in the sidebar.
  const showHistory = historyOpen && !searchesBook && matchingHistory.length > 0;

  const openHistory = () => {
    setSearchHistory(loadLibrarySearchHistory(searchTarget));
    setHistoryOpen(true);
  };

  useEffect(() => {
    setHistoryOpen(false);
  }, [searchTarget]);

  useEffect(() => {
    if (!historyOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !searchRef.current?.contains(event.target)) {
        setHistoryOpen(false);
      }
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [historyOpen]);

  useEffect(() => {
    if (!folded || !searchOpen) return;
    searchInputRef.current?.focus();
    const dismiss = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !searchRef.current?.contains(event.target) &&
        !searchToggleRef.current?.contains(event.target)
      ) {
        setSearchOpen(false);
        setHistoryOpen(false);
      }
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      setSearchOpen(false);
      setHistoryOpen(false);
      searchToggleRef.current?.focus();
    };
    // A press on the book lands in its iframe: only the focus leaving shows here.
    const onWindowBlur = () => {
      if (searchRef.current?.contains(document.activeElement)) return;
      setSearchOpen(false);
      setHistoryOpen(false);
    };
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', onEscape);
    return () => {
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', onEscape);
    };
  }, [folded, searchOpen]);

  const toolsSlot = reader?.toolsSlot;
  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header || !toolsSlot) return;
    const measure = () => {
      const brandWidth = brandRef.current?.offsetWidth ?? 0;
      const room = header.clientWidth - brandWidth - toolsSlot.offsetWidth - READER_TITLE_WIDTH;
      setReaderSearchFolded(room < MIN_READER_SEARCH_WIDTH);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    observer.observe(toolsSlot);
    return () => observer.disconnect();
  }, [toolsSlot]);

  const applySearch = (query: string) => {
    if (searchTarget === 'books' && !searchesBook) addLibrarySearchHistory(query, searchTarget);
    searchInputRef.current?.focus();
    setHistoryOpen(false);
    onSearchQueryApply(query);
  };

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    openHistory();
    onSearchQueryChange(e.target.value);
  };

  const windowButtonVisible = appService?.hasWindowBar && !isTrafficLightVisible;
  const currentBooksCount = currentBookshelf.length;

  const importButton = (
    <button
      type='button'
      id={importButtonId}
      aria-label={_('Import Books')}
      aria-haspopup='menu'
      aria-expanded={importMenuAnchor?.id === importButtonId}
      title={_('Import Books')}
      className={clsx(
        'exclude-title-bar-mousedown touch-target flex h-6 min-h-6 w-6 shrink-0 items-center justify-center rounded-full p-0 bg-transparent! focus-visible:ring-base-content/15 focus-visible:outline-hidden focus-visible:ring-2',
        compact ? 'h-11 min-h-11 w-11' : searchQuery && 'max-[361px]:hidden',
      )}
      onClick={(event) => onImport(event.currentTarget)}
    >
      <PiPlus role='none' className='m-0.5 h-5 w-5' />
    </button>
  );

  if (!insets) return null;

  const searchToggle = (
    <button
      ref={searchToggleRef}
      type='button'
      aria-label={_('Search')}
      title={_('Search')}
      aria-expanded={searchOpen}
      aria-controls={searchRowId}
      onClick={() => {
        if (searchOpen) setHistoryOpen(false);
        setSearchOpen((open) => !open);
      }}
      className={clsx(
        'exclude-title-bar-mousedown btn btn-ghost h-11 min-h-11 w-11 shrink-0 p-0',
        compact && 'ms-auto',
      )}
    >
      <FaSearch size={18} />
    </button>
  );

  const brand = (
    <>
      <img
        src={isDarkMode ? '/icon-dark.svg' : '/icon.svg'}
        alt=''
        className='h-7 w-7 shrink-0 md:h-10 md:w-10'
      />
      <span className='whitespace-nowrap text-sm font-semibold md:text-[22px]'>Cozy Reader</span>
    </>
  );

  return (
    <div
      ref={headerRef}
      className={clsx(
        compact
          ? 'titlebar z-10 flex w-full flex-wrap items-center gap-y-1 px-1 py-1'
          : 'titlebar z-10 flex h-[52px] w-full items-center py-2 ps-0 pe-4 sm:h-[44px] sm:ps-2 md:h-[76px]',
        !compact && (windowButtonVisible ? 'sm:pe-4' : 'sm:pe-6'),
        // The macOS traffic lights stay on the physical left in an RTL UI too.
        isTrafficLightVisible && 'pl-16!',
      )}
      style={{
        marginTop: appService?.hasSafeAreaInset
          ? `max(${insets.top}px, ${systemUIVisible ? statusBarHeight : 0}px)`
          : '0px',
        // Keep the trailing buttons clear of iPhone Duo's side status strip /
        // camera cutout (#6307); bases match ps-0 / pe-4, and the trailing
        // side is the left one in an RTL UI. Only with a side inset, so
        // responsive sm:ps-2 / sm:pe-6 keep applying otherwise.
        ...(isIPhoneDuo && (insets.left || insets.right)
          ? isRtl
            ? { paddingLeft: `${insets.left + 16}px`, paddingRight: `${insets.right}px` }
            : { paddingLeft: `${insets.left}px`, paddingRight: `${insets.right + 16}px` }
          : {}),
      }}
    >
      <div
        ref={brandRef}
        className={clsx(
          'flex shrink-0 items-center',
          compact ? 'ms-1 gap-1.5' : 'ms-2 gap-2 md:w-[184px] md:gap-3',
        )}
      >
        {reader ? (
          <button
            type='button'
            title={_('Go to Library')}
            aria-label={_('Go to Library')}
            className='focus-visible:ring-base-content/15 flex items-center gap-2 rounded-lg focus-visible:outline-hidden focus-visible:ring-2 md:gap-3'
            onClick={reader.onGoToLibrary}
          >
            {brand}
          </button>
        ) : (
          brand
        )}
      </div>
      {compact && searchToggle}
      <div
        className={
          compact
            ? 'contents'
            : reader
              ? clsx(
                  'relative flex h-full w-full min-w-0 items-center gap-x-1 md:gap-x-3',
                  folded && 'md:ps-2',
                )
              : 'flex w-full min-w-0 items-center justify-between space-x-6 max-[361px]:space-x-2 sm:space-x-12'
        }
      >
        {reader && folded && searchToggle}
        <div
          ref={searchRef}
          id={searchRowId}
          className={clsx(
            'exclude-title-bar-mousedown relative w-full items-center',
            compact ? 'order-last px-2 pb-1' : 'ps-4',
            // Unfolded over the title and tools, so the page below does not move.
            reader && (folded ? 'bg-base-200 absolute! inset-0 z-30' : 'min-w-0 flex-1'),
            folded && !searchOpen ? 'hidden' : 'flex',
          )}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setHistoryOpen(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && historyOpen) {
              event.preventDefault();
              event.stopPropagation();
              searchInputRef.current?.focus();
              setHistoryOpen(false);
            }
          }}
        >
          <div className='relative flex h-9 w-full items-center sm:h-7 md:h-12'>
            {/* The icon doubles as the mode indicator and toggle: magnifier
                for book search, full-text glyph for content search. */}
            <div className='absolute inset-y-0 start-0 z-10 flex items-center'>
              {searchesBook ? (
                <span className='text-base-content/55 ms-1.5 flex w-8 justify-center md:ms-3 md:w-9'>
                  <FaSearch className='h-3.5 w-3.5 md:h-[18px] md:w-[18px]' />
                </span>
              ) : (
                <button
                  type='button'
                  aria-pressed={searchTarget === 'text'}
                  aria-label={searchTarget === 'text' ? _('Full Text Search') : _('Search Books')}
                  title={searchTarget === 'text' ? _('Full Text Search') : _('Search Books')}
                  className={clsx(
                    'text-base-content/55 hover:text-base-content',
                    'not-eink:transition-colors ms-1.5 flex h-7 min-h-7 items-center justify-center',
                    'touch-target w-8 rounded-full bg-transparent duration-150 md:ms-3 md:h-9 md:w-9',
                    'focus-visible:ring-base-content/15 focus-visible:outline-hidden focus-visible:ring-2',
                  )}
                  onClick={() => onSearchTargetChange(searchTarget === 'text' ? 'books' : 'text')}
                >
                  {searchTarget === 'text' ? (
                    <MdManageSearch className='h-5 w-5 -translate-y-[1px]' />
                  ) : (
                    <FaSearch className='h-3.5 w-3.5 md:h-[18px] md:w-[18px]' />
                  )}
                </button>
              )}
            </div>
            <input
              ref={searchInputRef}
              type='text'
              value={searchQuery}
              autoComplete='off'
              aria-label={
                searchesBook
                  ? _('Search in Book')
                  : searchTarget === 'text'
                    ? _('Full Text Search')
                    : _('Search Books')
              }
              aria-controls={showHistory ? historyId : undefined}
              onFocus={openHistory}
              onClick={openHistory}
              onKeyDown={(event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === 'Enter') {
                  event.preventDefault();
                  applySearch(searchQuery);
                } else if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  if (showHistory) {
                    historyRef.current
                      ?.querySelector<HTMLButtonElement>('[data-history-term]')
                      ?.focus();
                  } else {
                    openHistory();
                  }
                }
              }}
              placeholder={
                searchesBook
                  ? _('Search in Book')
                  : searchTarget === 'text'
                    ? _('Search contents in {{count}} Book(s)...', { count: currentBooksCount })
                    : currentBooksCount > 1
                      ? _('Search in {{count}} Book(s)...', {
                          count: currentBooksCount,
                        })
                      : _('Search Books...')
              }
              onChange={handleSearchChange}
              spellCheck='false'
              className={clsx(
                'window-drag-input search-input input h-9 w-full rounded-full ps-10 sm:h-7 md:h-12 md:ps-14',
                reader
                  ? searchTarget === 'text' && !searchesBook
                    ? 'pe-52'
                    : 'pe-44'
                  : searchTarget === 'text'
                    ? 'pe-20'
                    : compact
                      ? 'pe-10'
                      : searchQuery
                        ? 'pe-28'
                        : 'pe-20',
                'bg-base-300/45 border-0',
                'font-sans text-sm font-light md:text-base',
                'placeholder:text-base-content/50 truncate',
                'focus:outline-hidden focus:ring-0',
              )}
            />
            {searchTarget === 'text' && !searchesBook && (
              <div
                className={clsx(
                  'not-eink:bg-base-300/70 not-eink:hover:bg-base-300 not-eink:transition-colors',
                  'absolute end-0 flex h-full w-9 items-center justify-center rounded-e-full duration-150',
                )}
              >
                <Dropdown
                  label={_('Search Options')}
                  className='dropdown-bottom dropdown-end'
                  menuClassName='no-triangle mt-1'
                  buttonClassName={clsx(
                    'btn btn-ghost h-full min-h-0 w-9 rounded-none rounded-e-full p-0',
                    'bg-transparent! hover:bg-transparent!',
                  )}
                  toggleButton={
                    <FaChevronDown role='none' className='text-base-content/50 h-3 w-3' />
                  }
                >
                  <LibrarySearchOptionsMenu
                    config={searchConfig}
                    onConfigChange={onSearchConfigChange}
                  />
                </Dropdown>
              </div>
            )}
          </div>
          <div
            className={clsx(
              'text-base-content/50 absolute flex items-center gap-1',
              reader
                ? searchTarget === 'text' && !searchesBook
                  ? 'end-11'
                  : 'end-2'
                : searchTarget === 'text'
                  ? 'end-14'
                  : compact
                    ? 'end-5'
                    : 'end-7',
            )}
          >
            {searchQuery && (
              <button
                type='button'
                onClick={() => onSearchQueryChange('')}
                className='text-base-content/40 hover:text-base-content/60 pe-1'
                aria-label={_('Clear Search')}
              >
                <IoMdCloseCircle className='h-4 w-4' />
              </button>
            )}
            {reader && (
              <SegmentedControl<ReaderSearchScope>
                ariaLabel={_('Search In')}
                className='rounded-full! bg-base-300/70! [&>button]:rounded-full! [&>button]:whitespace-nowrap'
                options={[
                  { value: 'book', label: _('This Book') },
                  { value: 'library', label: _('Library') },
                ]}
                value={reader.searchScope}
                onChange={(scope) => {
                  reader.onSearchScopeChange(scope);
                  searchInputRef.current?.focus();
                }}
              />
            )}
            {!compact && !reader && searchTarget !== 'text' && (
              <>
                <span
                  className={clsx(
                    'bg-base-content/50 mx-2 h-4 w-[0.5px]',
                    searchQuery && 'max-[361px]:hidden',
                  )}
                ></span>
                {importButton}
              </>
            )}
          </div>
          {showHistory && (
            <div
              ref={historyRef}
              id={historyId}
              role='region'
              aria-label={_('Search history')}
              className={clsx(
                'settings-content absolute top-full z-20 mt-2',
                compact ? 'start-2 end-2' : 'start-4 end-0',
              )}
            >
              <BoxedList cardClassName='rounded-lg' innerClassName='ps-0!'>
                <div className='flex min-h-11 items-center justify-between gap-2 px-3'>
                  <SettingLabel>{_('Search history')}</SettingLabel>
                  <button
                    type='button'
                    aria-label={_('Clear search history')}
                    className='focus-visible:ring-base-content/15 min-h-11 shrink-0 rounded-md px-2 text-[0.85em] focus-visible:outline-hidden focus-visible:ring-2'
                    onClick={() => {
                      if (searchTarget === 'books' && !reader) onSearchQueryApply(searchQuery);
                      clearLibrarySearchHistory(searchTarget);
                      setSearchHistory([]);
                      searchInputRef.current?.focus();
                    }}
                  >
                    {_('Clear All')}
                  </button>
                </div>
                <ul className='max-h-[min(20rem,50dvh)] overflow-y-auto py-1'>
                  {matchingHistory.map((term) => (
                    <li key={term} className='flex min-h-11 items-center gap-1 px-1'>
                      <button
                        type='button'
                        data-history-term
                        className='hover:bg-base-200 focus-visible:ring-base-content/15 flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md px-3 text-start transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2'
                        onClick={() => applySearch(term)}
                      >
                        <MdHistory
                          aria-hidden='true'
                          className='text-base-content/60 h-5 w-5 shrink-0'
                        />
                        <span className='truncate' dir='auto'>
                          {term}
                        </span>
                      </button>
                      <button
                        type='button'
                        aria-label={_('Remove {{term}} from search history', { term })}
                        title={_('Remove from history')}
                        className='btn btn-ghost btn-circle h-11 min-h-11 w-11 shrink-0 p-0 focus-visible:ring-base-content/15 focus-visible:outline-hidden focus-visible:ring-2'
                        onClick={() => {
                          if (searchTarget === 'books' && !reader) onSearchQueryApply(searchQuery);
                          removeLibrarySearchHistory(term, searchTarget);
                          setSearchHistory(loadLibrarySearchHistory(searchTarget));
                          searchInputRef.current?.focus();
                        }}
                      >
                        <MdClose aria-hidden='true' className='h-4 w-4' />
                      </button>
                    </li>
                  ))}
                </ul>
                {searchTarget === 'books' && (
                  <p className='text-base-content/65 px-3 py-2 text-[0.85em]'>
                    {_('Search by field:')}{' '}
                    <code dir='ltr'>author:tolkien or tag:"science fiction"</code>
                  </p>
                )}
              </BoxedList>
            </div>
          )}
        </div>
        {compact && searchTarget !== 'text' && (
          <div className='exclude-title-bar-mousedown flex shrink-0 items-center'>
            {importButton}
          </div>
        )}
        {compact && onToggleSidePanel && (
          <button
            type='button'
            ref={sidePanelToggleRef}
            aria-label={_('Toggle Sidebar')}
            title={_('Toggle Sidebar')}
            aria-expanded={sidePanelOpen}
            aria-controls='library-home-panel'
            onClick={onToggleSidePanel}
            className='exclude-title-bar-mousedown btn btn-ghost h-11 min-h-11 w-11 shrink-0 p-0'
          >
            <SidePanelIcon side={isRtl ? 'right' : 'left'} />
          </button>
        )}
        {reader ? (
          <>
            {reader.title && (
              <div
                className={clsx(
                  'min-w-0 shrink-[999] max-md:hidden',
                  folded ? 'flex-1' : 'max-w-40',
                )}
              >
                {reader.title}
              </div>
            )}
            <div ref={reader.setToolsSlot} className='ms-auto flex min-w-0 items-center' />
          </>
        ) : isSelectMode ? (
          <div
            className={clsx(
              'flex h-full items-center',
              'w-max-[72px] w-min-[72px] sm:w-max-[80px] sm:w-min-[80px]',
            )}
          >
            <button
              onClick={isSelectAll ? onDeselectAll : onSelectAll}
              className='btn btn-ghost text-base-content/85 h-8 min-h-8 w-[72px] p-0 sm:w-[80px]'
              aria-label={isSelectAll ? _('Deselect') : _('Select All')}
            >
              <span className='font-sans text-base font-normal sm:text-sm whitespace-nowrap truncate'>
                {isSelectAll ? _('Deselect') : _('Select All')}
              </span>
            </button>
            {/* Mounted without buttons so the header still drags the window (#6917). */}
            {appService?.hasWindowBar && (
              <WindowButtons
                headerRef={headerRef}
                showMinimize={false}
                showMaximize={false}
                showClose={false}
              />
            )}
          </div>
        ) : (
          <div
            className={clsx(
              'flex items-center',
              compact ? 'shrink-0' : 'h-full gap-x-2 sm:gap-x-4',
            )}
          >
            <Dropdown
              label={_('Menu')}
              className='exclude-title-bar-mousedown dropdown-bottom dropdown-end'
              buttonClassName={
                compact
                  ? 'btn btn-ghost h-11 min-h-11 w-11 p-0'
                  : 'btn btn-ghost h-8 min-h-8 w-8 p-0'
              }
              toggleButton={<MdOutlineMenu role='none' size={iconSize18} />}
            >
              <LibraryMenu
                onSelectBooks={searchTarget === 'text' ? undefined : onToggleSelectMode}
                onPullLibrary={onPullLibrary}
              />
            </Dropdown>
            {appService?.hasWindowBar && (
              <WindowButtons
                headerRef={headerRef}
                showMinimize={windowButtonVisible}
                showMaximize={windowButtonVisible}
                showClose={windowButtonVisible}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default LibraryHeader;
