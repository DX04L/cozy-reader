import React from 'react';
import { useSidebarStore } from '@/store/sidebarStore';
import { useReaderStore } from '@/store/readerStore';
import { useBookToolProvider } from './useBookToolProvider';

/** The pane of the focused book's type, beside the books. */
const BookToolPane: React.FC = () => {
  const sideBarBookKey = useSidebarStore((s) => s.sideBarBookKey);
  const bookKeys = useReaderStore((s) => s.bookKeys);
  const bookKey =
    sideBarBookKey && bookKeys.includes(sideBarBookKey) ? sideBarBookKey : bookKeys[0];
  const provider = useBookToolProvider(bookKey ?? null);
  if (!bookKey || !provider?.Pane) return null;
  const { Pane } = provider;
  return <Pane bookKey={bookKey} />;
};

export default BookToolPane;
