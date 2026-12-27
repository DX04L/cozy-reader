import React, { useState } from 'react';

import type { LibrarySearchConfig, LibrarySearchTarget } from '@/types/book';
import { DEFAULT_BOOK_SEARCH_CONFIG } from '@/services/constants';
import LibraryHeader, { type ReaderSearchScope } from '@/app/library/components/LibraryHeader';
import { searchInBook } from '../utils/searchInBook';

interface ReaderTopBarProps {
  /** The book that a search in the book looks through. */
  bookKey: string;
  title?: React.ReactNode;
  toolsSlot: HTMLElement | null;
  setToolsSlot: (slot: HTMLElement | null) => void;
  /** Closes the books; `libraryParams` is the library view to land on, else the last one. */
  onGoToLibrary: (libraryParams?: string) => void;
}

const noop = () => {};

/**
 * The library's header, kept above an open book on a computer. Its search
 * looks through the book, or leads back to the library when switched to that.
 */
const ReaderTopBar: React.FC<ReaderTopBarProps> = ({
  bookKey,
  title,
  toolsSlot,
  setToolsSlot,
  onGoToLibrary,
}) => {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<ReaderSearchScope>('book');
  const [target, setTarget] = useState<LibrarySearchTarget>('books');
  const [config, setConfig] = useState<LibrarySearchConfig>(DEFAULT_BOOK_SEARCH_CONFIG);

  const search = (term: string) => {
    if (!term.trim()) return;
    if (scope === 'book') {
      searchInBook(bookKey, term.trim());
      return;
    }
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
        reader={{
          title,
          toolsSlot,
          setToolsSlot,
          onGoToLibrary: () => onGoToLibrary(),
          searchScope: scope,
          onSearchScopeChange: setScope,
        }}
        isSelectMode={false}
        isSelectAll={false}
        onPullLibrary={noop}
        onImport={noop}
        importMenuAnchor={null}
        onSelectAll={noop}
        onDeselectAll={noop}
        searchQuery={query}
        searchTarget={target}
        searchConfig={config}
        onSearchConfigChange={setConfig}
        onSearchQueryChange={setQuery}
        onSearchQueryApply={search}
        onSearchTargetChange={setTarget}
      />
    </div>
  );
};

export default ReaderTopBar;
