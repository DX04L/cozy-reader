import React, { useState } from 'react';

import type { LibrarySearchConfig, LibrarySearchTarget } from '@/types/book';
import { DEFAULT_BOOK_SEARCH_CONFIG } from '@/services/constants';
import LibraryHeader, { OPEN_IMPORT_MENU_KEY } from '@/app/library/components/LibraryHeader';

interface ReaderTopBarProps {
  title?: React.ReactNode;
  toolsSlot: HTMLElement | null;
  setToolsSlot: (slot: HTMLElement | null) => void;
  /** Closes the books; `libraryParams` is the library view to land on, else the last one. */
  onGoToLibrary: (libraryParams?: string) => void;
}

const noop = () => {};

/**
 * The library's header, kept above an open book on a computer. Searching and
 * importing happen in the library, so both lead back there.
 */
const ReaderTopBar: React.FC<ReaderTopBarProps> = ({
  title,
  toolsSlot,
  setToolsSlot,
  onGoToLibrary,
}) => {
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState<LibrarySearchTarget>('books');
  const [config, setConfig] = useState<LibrarySearchConfig>(DEFAULT_BOOK_SEARCH_CONFIG);

  const searchLibrary = (term: string) => {
    if (!term.trim()) return;
    const params = new URLSearchParams({ q: term });
    if (target === 'text') {
      params.set('search', 'text');
      params.set('mode', config.mode);
      if (config.matchCase) params.set('matchCase', 'true');
      if (config.matchDiacritics) params.set('matchDiacritics', 'true');
      if (config.nearbyWords) params.set('nearby', String(config.nearbyWords));
    }
    onGoToLibrary(params.toString());
  };

  return (
    <div className='bg-base-200 text-base-content eink:border-b eink:border-base-content relative z-[45] w-full shrink-0 select-none'>
      <LibraryHeader
        reader={{ title, toolsSlot, setToolsSlot, onGoToLibrary: () => onGoToLibrary() }}
        isSelectMode={false}
        isSelectAll={false}
        onPullLibrary={noop}
        onImport={() => {
          sessionStorage.setItem(OPEN_IMPORT_MENU_KEY, 'true');
          onGoToLibrary();
        }}
        importMenuAnchor={null}
        onSelectAll={noop}
        onDeselectAll={noop}
        searchQuery={query}
        searchTarget={target}
        searchConfig={config}
        onSearchConfigChange={setConfig}
        onSearchQueryChange={setQuery}
        onSearchQueryApply={searchLibrary}
        onSearchTargetChange={setTarget}
      />
    </div>
  );
};

export default ReaderTopBar;
