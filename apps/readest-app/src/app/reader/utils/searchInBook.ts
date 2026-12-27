import { useBookDataStore } from '@/store/bookDataStore';
import { eventDispatcher } from '@/utils/event';

/** Opens the sidebar's search of the book's text, with `term` when there is one. */
export const searchInBook = (bookKey: string, term: string | null = null) => {
  const { getConfig, setConfig } = useBookDataStore.getState();
  const current = getConfig(bookKey)?.viewSettings;
  // On the annotations tab the search looks through the annotations instead.
  if (current?.sideBarTab === 'annotations') {
    setConfig(bookKey, { viewSettings: { ...current, sideBarTab: 'toc' } });
  }
  void eventDispatcher.dispatch('search-term', { bookKey, term });
};
