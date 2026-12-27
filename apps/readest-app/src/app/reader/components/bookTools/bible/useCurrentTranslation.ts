import { useBookData } from '@/store/bookDataStore';
import { findTranslationOf } from '@/services/bible/translations';

/** The Bible translation an open book is, if it is one. */
export const useCurrentTranslation = (bookKey: string) => {
  const data = useBookData(bookKey);
  return findTranslationOf({
    identifier: data?.bookDoc?.metadata?.identifier ?? data?.book?.metadata?.identifier,
    title: data?.book?.title,
  });
};
