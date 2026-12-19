import clsx from 'clsx';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MdClose } from 'react-icons/md';
import { useTranslation } from '@/hooks/useTranslation';
import { useBookData } from '@/store/bookDataStore';
import { useBookProgressValue } from '@/store/readerProgressStore';
import { useThemeStore } from '@/store/themeStore';
import {
  BIBLE_BOOK_CODES,
  BIBLE_TRANSLATIONS,
  findTranslationOf,
  getTranslation,
  loadBibleBook,
  type BibleBookData,
} from '@/services/bible/translations';
import { useBibleStore } from './bibleStore';
import { verseOfProgress } from './currentVerse';

/** Groups a chapter's verse rows into paragraphs (paragraph mode) or one row each. */
export const groupVerses = <T extends [number, string, string, 0 | 1]>(
  rows: T[],
  paragraphs: boolean,
): T[][] => {
  if (!paragraphs) return rows.map((r) => [r]);
  const groups: T[][] = [];
  rows.forEach((row, i) => {
    if (i === 0 || row[3] === 1 || groups.length === 0) groups.push([row]);
    else groups[groups.length - 1]!.push(row);
  });
  return groups;
};

/**
 * The same chapter in another translation, beside the book (below it on
 * phones). It follows the verse at the top of the reader's page.
 */
const BibleComparePane: React.FC<{ bookKey: string }> = ({ bookKey }) => {
  const _ = useTranslation();
  const { compare, layout, setCompare } = useBibleStore();
  const insets = useThemeStore((s) => s.safeAreaInsets);
  const data = useBookData(bookKey);
  const current = findTranslationOf({
    identifier: data?.bookDoc?.metadata?.identifier ?? data?.book?.metadata?.identifier,
    title: data?.book?.title,
  });
  const target = compare && compare !== current?.id ? getTranslation(compare) : undefined;
  const open = !!target?.available;

  // A string, so the pane re-renders only when the verse changes.
  const refKey = useBookProgressValue(open ? bookKey : null, (p) => {
    const ref = verseOfProgress(p);
    return ref ? `${ref.book}:${ref.chapter}:${ref.verse}` : '';
  });
  const [bookIndex, chapter, verse] = (refKey || '0:1:1').split(':').map(Number) as [
    number,
    number,
    number,
  ];

  const [bookData, setBookData] = useState<BibleBookData | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!open || !target) return;
    let cancelled = false;
    setError(false);
    loadBibleBook(target, bookIndex)
      .then((d) => !cancelled && setBookData(d))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [open, target, bookIndex]);

  const chapterData = useMemo(
    () =>
      bookData && bookData.code === BIBLE_BOOK_CODES[bookIndex]
        ? bookData.chapters.find((c) => c.n === chapter)
        : undefined,
    [bookData, bookIndex, chapter],
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = scrollRef.current;
    const el = box?.querySelector<HTMLElement>(`[data-verse="${verse}"]`);
    if (box && el) box.scrollTop = el.offsetTop - 8;
  }, [verse, chapterData]);

  if (!open || !target) return null;

  const others = BIBLE_TRANSLATIONS.filter((t) => t.id !== current?.id);
  const isCurrent = (row: [number, string, string, 0 | 1]) => {
    const [first, label] = row;
    const last = Number(label.split('-')[1] ?? first);
    return verse >= first && verse <= last;
  };

  return (
    <aside
      aria-label={_('Compare Translations')}
      className={clsx(
        'bible-compare-pane bg-base-100 border-base-300 flex flex-col',
        // Phones: below the book. Wider: beside it.
        'h-[45%] w-full shrink-0 border-t',
        'sm:h-full sm:w-[42%] sm:max-w-xl sm:border-s sm:border-t-0',
      )}
      style={{ paddingBottom: insets?.bottom ?? 0 }}
    >
      <div className='border-base-300 flex h-11 shrink-0 items-center gap-2 border-b px-3'>
        <select
          aria-label={_('Compare With')}
          className='select select-ghost select-sm eink-bordered w-28 shrink-0 px-2 text-sm font-semibold'
          value={target.id}
          onChange={(e) => setCompare(e.target.value)}
        >
          {others.map((t) => (
            <option key={t.id} value={t.id} disabled={!t.available}>
              {t.abbr}
              {t.available ? '' : ` (${_('Needs a licence')})`}
            </option>
          ))}
        </select>
        <span className='text-base-content/70 min-w-0 flex-1 truncate text-sm'>
          {chapterData && bookData ? `${bookData.name} ${chapter}` : ''}
        </span>
        <button
          className='btn btn-ghost btn-sm h-8 min-h-8 w-8 p-0'
          aria-label={_('Close')}
          title={_('Close')}
          onClick={() => setCompare(null)}
        >
          <MdClose size={18} />
        </button>
      </div>
      <div
        ref={scrollRef}
        lang={target.lang}
        className='relative min-h-0 flex-1 overflow-y-auto px-4 py-3 text-base leading-relaxed'
      >
        {error && (
          <p className='text-base-content/70 text-sm'>{_('Unable to load this translation')}</p>
        )}
        {chapterData?.d && <p className='mb-2 text-sm italic'>{chapterData.d}</p>}
        {chapterData &&
          groupVerses(chapterData.v, layout === 'paragraph').map((group) => (
            <p
              key={group[0]![0]}
              className={clsx(layout === 'paragraph' ? 'mb-3 indent-6' : 'mb-1.5')}
            >
              {group.map((row) => (
                <span
                  key={row[0]}
                  data-verse={row[0]}
                  className={clsx('rounded-sm', isCurrent(row) && 'bg-base-300')}
                >
                  <sup className='text-base-content/50 me-1 text-[0.65em]'>{row[1]}</sup>
                  {row[2]}
                  {layout === 'paragraph' && target.lang.startsWith('en') ? ' ' : ''}
                </span>
              ))}
            </p>
          ))}
      </div>
    </aside>
  );
};

export default BibleComparePane;
