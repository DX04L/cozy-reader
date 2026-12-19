import { getBookProgress } from '@/store/readerProgressStore';
import { refFromPosition, type VerseRef } from '@/services/bible/translations';
import type { BookProgress } from '@/types/book';

/** Class on each section's <html> that the Bible EPUB styles as paragraph mode. */
export const PARAGRAPH_CLASS = 'cozy-bible-paragraph';

export const verseOfProgress = (progress: BookProgress | null): VerseRef | null =>
  progress?.sectionHref
    ? refFromPosition(progress.sectionHref, progress.range?.startContainer ?? null)
    : null;

/** The verse at the top of the page the reader is on. */
export const getCurrentVerse = (bookKey: string): VerseRef | null =>
  verseOfProgress(getBookProgress(bookKey));
