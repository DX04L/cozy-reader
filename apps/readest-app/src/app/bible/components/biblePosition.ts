import {
  chapterCount,
  BIBLE_BOOK_CODES,
  getTranslation,
  type BiblePosition,
} from '@/services/bible/translations';

const POSITION_KEY = 'cozy.bible.position';
const TRANSLATION_KEY = 'cozy.bible.translation';

export const readPosition = (): BiblePosition => {
  try {
    const p = JSON.parse(localStorage.getItem(POSITION_KEY) ?? '') as BiblePosition;
    if (
      Number.isInteger(p.book) &&
      p.book >= 0 &&
      p.book < BIBLE_BOOK_CODES.length &&
      p.chapter >= 1 &&
      Number.isInteger(p.chapter) &&
      p.chapter <= Math.max(chapterCount(p.book), chapterCount(p.book, getTranslation('wlc')))
    )
      return p;
  } catch {
    // no saved position
  }
  return { book: 0, chapter: 1 };
};

export const savePosition = (p: BiblePosition) =>
  localStorage.setItem(POSITION_KEY, JSON.stringify(p));

export const readTranslationId = () => {
  const id = localStorage.getItem(TRANSLATION_KEY);
  return id && getTranslation(id)?.available ? id : 'cuv';
};

export const saveTranslationId = (id: string) => localStorage.setItem(TRANSLATION_KEY, id);
