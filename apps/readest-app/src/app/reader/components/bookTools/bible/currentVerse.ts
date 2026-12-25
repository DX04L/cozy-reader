import { useBookDataStore } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { getBookProgress } from '@/store/readerProgressStore';
import { hrefInBook } from '@/services/bible/openTranslation';
import {
  refFromPosition,
  stepChapter,
  type BibleTranslation,
  type VerseRef,
} from '@/services/bible/translations';
import type { BookProgress } from '@/types/book';

/** Class on each section's <html> that the Bible EPUB styles as paragraph mode. */
export const PARAGRAPH_CLASS = 'cozy-bible-paragraph';

/** Whether a verse, or a chapter's heading when `verse` is 0, is on the visible page. */
const isShown = (progress: BookProgress, ref: VerseRef) => {
  const href = hrefInBook(ref);
  const [file, id] = href.split('#');
  const el = progress.range?.startContainer.ownerDocument?.getElementById(id!);
  return !!el && !!progress.sectionHref?.startsWith(file!) && progress.range!.intersectsNode(el);
};

// The place each book was last sent to, by book hash. A chapter often starts
// partway down a page, whose first verse then belongs to the chapter before.
const destinations = new Map<string, VerseRef>();
const hashOf = (bookKey: string) => bookKey.split('-')[0]!;

export const setDestination = (bookKeyOrHash: string, ref: VerseRef) =>
  destinations.set(hashOf(bookKeyOrHash), ref);

/** The verse being read: where the reader was sent while that shows, else the page's first. */
export const verseOfProgress = (
  bookKey: string,
  progress: BookProgress | null,
): VerseRef | null => {
  if (!progress?.sectionHref) return null;
  const sent = destinations.get(hashOf(bookKey));
  if (sent && isShown(progress, sent)) return { ...sent, verse: sent.verse || 1 };
  return refFromPosition(progress.sectionHref, progress.range?.startContainer ?? null);
};

export const getCurrentVerse = (bookKey: string): VerseRef | null =>
  verseOfProgress(bookKey, getBookProgress(bookKey));

/** The start of the previous chapter, or of the next one that isn't on the page yet. */
export const adjacentChapter = (
  bookKey: string,
  delta: 1 | -1,
  translation?: BibleTranslation,
): VerseRef | null => {
  const progress = getBookProgress(bookKey);
  const current = verseOfProgress(bookKey, progress);
  let position = current && stepChapter(current, delta, translation);
  while (delta === 1 && position && isShown(progress!, { ...position, verse: 0 }))
    position = stepChapter(position, delta, translation);
  return position && { ...position, verse: 0 };
};

/** Moves an open Bible to a verse, or to a chapter's start when `verse` is 0. */
export const goToRef = (bookKey: string, ref: VerseRef) => {
  const book = useBookDataStore.getState().getBookData(bookKey)?.book;
  if (!book) return;
  setDestination(bookKey, ref);
  useReaderStore.getState().getView(bookKey)?.goTo(hrefInBook(ref, book));
};
