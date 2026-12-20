import { useEffect, useState } from 'react';
import {
  chapterCount,
  loadBibleBook,
  type BibleBookData,
  type BibleTranslation,
} from './translations';

export const useBibleBook = (translation: BibleTranslation | undefined, book: number) => {
  const key =
    translation?.available && chapterCount(book, translation) ? `${translation.id}:${book}` : null;
  const [result, setResult] = useState<{ key: string; data?: BibleBookData }>();
  useEffect(() => {
    if (!key || !translation) return;
    let active = true;
    loadBibleBook(translation, book).then(
      (data) => {
        if (active) setResult({ key, data });
      },
      () => {
        if (active) setResult({ key });
      },
    );
    return () => {
      active = false;
    };
  }, [key, translation, book]);
  return {
    data: key && result?.key === key ? result.data : undefined,
    error: key !== null && result?.key === key && !result.data,
  };
};
