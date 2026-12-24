import {
  chapterCount,
  BIBLE_BOOK_CODES,
  getTranslation,
  type BiblePosition,
} from '@/services/bible/translations';

const POSITION_KEY = 'cozy.bible.position';
const TRANSLATION_KEY = 'cozy.bible.translation';

/**
 * The chapter last read in the former standalone Bible view. Positions now live
 * in each translation's book config, so this is read once and removed.
 */
export const takeFormerPosition = (): BiblePosition | null => {
  const saved = localStorage.getItem(POSITION_KEY);
  localStorage.removeItem(POSITION_KEY);
  try {
    const p = JSON.parse(saved ?? '') as BiblePosition;
    if (
      Number.isInteger(p.book) &&
      p.book >= 0 &&
      p.book < BIBLE_BOOK_CODES.length &&
      Number.isInteger(p.chapter) &&
      p.chapter >= 1
    )
      return { book: p.book, chapter: p.chapter };
  } catch {
    // no saved position
  }
  return null;
};

/** The translation the Bible card opens. */
export const readTranslationId = () => {
  const id = localStorage.getItem(TRANSLATION_KEY);
  return id && getTranslation(id)?.available ? id : 'cuv';
};

export const saveTranslationId = (id: string) => localStorage.setItem(TRANSLATION_KEY, id);

/** Whether a translation has the chapter. */
export const hasChapter = (pos: BiblePosition, id: string) =>
  pos.chapter <= chapterCount(pos.book, getTranslation(id));
