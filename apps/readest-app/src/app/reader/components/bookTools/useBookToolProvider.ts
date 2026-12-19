import { useBookData } from '@/store/bookDataStore';
import { getBookToolProvider } from './registry';
import './providers';

/** The book-tool provider for an open book, or null when its type has none. */
export const useBookToolProvider = (bookKey: string | null) => {
  const data = useBookData(bookKey);
  const identifier = data?.bookDoc?.metadata?.identifier ?? data?.book?.metadata?.identifier;
  const title = data?.book?.title;
  if (!data) return null;
  return getBookToolProvider({ identifier, title });
};
