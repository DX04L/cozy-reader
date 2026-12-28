import { hasChapter } from '@/services/bible/biblePosition';
import { mapBibleVerse } from '@/services/bible/versification';
import type { VerseRef } from '@/services/bible/translations';
import { chapterRef } from './engine';

/** Plans number chapters as the Chinese Union Version does. */
const PLAN_NUMBERING = 'cuv';

/** Where a plan's chapter starts in a translation; null when the translation lacks it. */
export const chapterIn = (chapter: string, translation: string): VerseRef | null => {
  const ref = chapterRef(chapter);
  const [start] = mapBibleVerse({ ...ref, verse: 1 }, PLAN_NUMBERING, translation);
  if (!start || !hasChapter(start, translation)) return null;
  // Verse 0 is the chapter's heading.
  return start.verse === 1 || start.chapter === ref.chapter ? { ...start, verse: 0 } : start;
};

/** The plan's own reference for a place in a translation. */
export const planRef = (ref: VerseRef, translation: string): VerseRef =>
  mapBibleVerse(ref, translation, PLAN_NUMBERING)[0] ?? ref;
