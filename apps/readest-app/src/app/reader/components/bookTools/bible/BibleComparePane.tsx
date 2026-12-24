import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { MdClose } from 'react-icons/md';
import { useTranslation } from '@/hooks/useTranslation';
import { useBookData } from '@/store/bookDataStore';
import { useBookProgressValue } from '@/store/readerProgressStore';
import {
  BIBLE_TRANSLATIONS,
  chapterCount,
  findTranslationOf,
  getTranslation,
  loadBibleBook,
  verseEnd,
  verseNumbers,
  type BibleBookData,
  type BibleChapterData,
  type BibleTranslation,
  type VerseRef,
} from '@/services/bible/translations';
import { mapBibleVerse } from '@/services/bible/versification';
import { useBibleBook } from '@/services/bible/useBibleBook';
import { BibleVerses, bibleTextClass, type VerseRow } from './BibleVerses';
import { useBibleStore } from './bibleStore';
import { verseOfProgress } from './currentVerse';

export { groupVerses } from './BibleVerses';

type Passage = Pick<VerseRef, 'book' | 'chapter'> & { verse?: number };
const translations = BIBLE_TRANSLATIONS.filter((item) => item.available);
type ComparisonBook = { data?: BibleBookData; error?: boolean };

const versesAt = (data: BibleBookData | undefined, refs: VerseRef[]) => {
  const matches = refs.flatMap(({ chapter, verse }) => {
    const row = data?.chapters[chapter - 1]?.v.find(
      (item) => verse >= item[0] && verse <= verseEnd(item),
    );
    return row ? [{ chapter, row }] : [];
  });
  return [...new Map(matches.map((match) => [`${match.chapter}:${match.row[0]}`, match])).values()];
};

export function BibleComparison({
  source,
  position,
  chapter,
  selection,
  onClose,
}: {
  source: BibleTranslation;
  position: Passage;
  chapter: BibleChapterData | undefined;
  selection?: VerseRow[];
  onClose: () => void;
}) {
  const _ = useTranslation();
  const { compare, setCompare, layout } = useBibleStore();
  const [multiple, setMultiple] = useState<string[]>(() => [
    ...new Set([source.id, compare ?? (source.id === 'cuv' ? 'web' : 'cuv')]),
  ]);
  const target = compare && compare !== source.id ? getTranslation(compare) : undefined;
  const selecting = !!selection;
  const { book } = position;
  const [loaded, setLoaded] = useState<{ book: number; texts: Record<string, ComparisonBook> }>();
  useEffect(() => {
    if (!selecting) return;
    let active = true;
    const requested = translations.filter((t) => multiple.includes(t.id) && chapterCount(book, t));
    const remember = (id: string, result: ComparisonBook) => {
      if (active)
        setLoaded((current) => ({
          book,
          texts: { ...(current?.book === book ? current.texts : {}), [id]: result },
        }));
    };
    for (const t of requested) {
      loadBibleBook(t, book).then(
        (data) => remember(t.id, { data }),
        () => remember(t.id, { error: true }),
      );
    }
    return () => {
      active = false;
    };
  }, [book, multiple, selecting]);

  return (
    <aside
      aria-label={_(selection ? 'Compare Selected Verses' : 'Compare Translations')}
      className={clsx(
        'bible-compare-pane bg-base-100 border-base-300 flex min-h-0 min-w-0 flex-col',
        'h-[45%] w-full shrink-0 border-t sm:h-full sm:w-[42%] sm:border-s sm:border-t-0',
      )}
    >
      <div className='border-base-300 flex min-h-11 shrink-0 items-center gap-2 border-b px-3'>
        {selection ? (
          <h2 className='min-w-0 flex-1 text-sm font-semibold'>{_('Compare Selected Verses')}</h2>
        ) : (
          <select
            aria-label={_('Compare With')}
            className='select select-ghost select-sm eink-bordered w-auto max-w-36'
            value={target?.id ?? ''}
            onChange={(event) => setCompare(event.target.value || null)}
          >
            <option value=''>{_('Compare With')}</option>
            {BIBLE_TRANSLATIONS.filter((t) => t.id !== source.id).map((t) => (
              <option key={t.id} value={t.id} disabled={!t.available}>
                {t.abbr}
                {t.available ? '' : ` (${_('Needs a licence')})`}
              </option>
            ))}
          </select>
        )}
        <button
          className='btn btn-ghost btn-sm ms-auto h-8 min-h-8 w-8 p-0'
          aria-label={_('Close')}
          onClick={onClose}
        >
          <MdClose size={18} />
        </button>
      </div>
      {selection ? (
        <>
          <div className='border-base-300 flex shrink-0 flex-wrap gap-x-3 gap-y-2 border-b p-3'>
            {translations.map((t) => (
              <label key={t.id} className='flex items-center gap-1 text-sm'>
                <input
                  type='checkbox'
                  className='checkbox checkbox-xs'
                  checked={multiple.includes(t.id)}
                  onChange={(e) =>
                    setMultiple((ids) =>
                      e.target.checked ? [...ids, t.id] : ids.filter((id) => id !== t.id),
                    )
                  }
                />
                {t.abbr}
              </label>
            ))}
          </div>
          <div className='min-h-0 flex-1 overflow-y-auto p-3'>
            {multiple.length === 0 && <p>{_('Choose translations to compare')}</p>}
            {translations
              .filter((t) => multiple.includes(t.id))
              .map((t) => (
                <section key={t.id} className='border-base-300 mb-4 border-b pb-3'>
                  <h3 className='mb-2 text-sm font-semibold'>{t.abbr}</h3>
                  <SelectedTranslation
                    source={source}
                    target={t}
                    position={position}
                    rows={selection}
                    result={loaded?.book === book ? loaded.texts[t.id] : undefined}
                  />
                </section>
              ))}
          </div>
        </>
      ) : (
        target && (
          <ChapterComparison
            {...{ source, target, position, chapter }}
            paragraphs={layout === 'paragraph'}
          />
        )
      )}
    </aside>
  );
}

function ComparisonStatus({
  available,
  error,
  children,
}: {
  available: number;
  error: boolean;
  children: ReactNode;
}) {
  const _ = useTranslation();
  if (!available)
    return <p className='text-sm'>{_('This book is not available in this translation')}</p>;
  if (error) return <p className='text-sm'>{_('Unable to load this translation')}</p>;
  return children;
}

function SelectedTranslation({
  source,
  target,
  position,
  rows,
  result,
}: {
  source: BibleTranslation;
  target: BibleTranslation;
  position: Passage;
  rows: VerseRow[];
  result?: ComparisonBook;
}) {
  const _ = useTranslation();
  const { data, error = false } = result ?? {};
  const mappedGroups = rows.flatMap((row) =>
    verseNumbers(row).map((verse) => mapBibleVerse({ ...position, verse }, source.id, target.id)),
  );
  const refs = mappedGroups.flat();
  const verses = versesAt(data, refs);
  const found = new Set(
    verses.flatMap(({ chapter, row }) => verseNumbers(row).map((verse) => `${chapter}:${verse}`)),
  );
  const missing =
    !!data &&
    (mappedGroups.some((group) => group.length === 0) ||
      refs.some((ref) => !found.has(`${ref.chapter}:${ref.verse}`)));
  return (
    <ComparisonStatus available={chapterCount(position.book, target)} error={error}>
      {verses.map(({ chapter, row }) => (
        <p
          key={`${chapter}:${row[0]}`}
          lang={target.lang}
          dir={target.direction ?? 'ltr'}
          className={bibleTextClass(target)}
        >
          <bdi className='me-2 text-xs'>
            {chapter}:{row[1]}
          </bdi>
          {row[2]}
        </p>
      ))}
      {missing && (
        <p className='text-base-content/70 text-sm'>
          {_('No corresponding verse in this translation')}
        </p>
      )}
    </ComparisonStatus>
  );
}

function ChapterComparison({
  source,
  target,
  position,
  chapter,
  paragraphs,
}: {
  source: BibleTranslation;
  target: BibleTranslation;
  position: Passage;
  chapter: BibleChapterData | undefined;
  paragraphs: boolean;
}) {
  const _ = useTranslation();
  const { data, error } = useBibleBook(target, position.book);
  const scrollRef = useRef<HTMLDivElement>(null);
  const { book, chapter: chapterNumber, verse } = position;
  const chapters = useMemo(() => {
    if (!data) return [];
    if (source.id !== 'wlc' && target.id !== 'wlc' && !['ROM', 'REV'].includes(data.code)) {
      return data.chapters.filter((entry) => entry.n === chapterNumber);
    }
    if (!chapter) return [];
    const refs = chapter.v.flatMap((row) =>
      verseNumbers(row).flatMap((n) =>
        mapBibleVerse({ book, chapter: chapterNumber, verse: n }, source.id, target.id),
      ),
    );
    const byChapter = new Map<number, Set<number>>();
    for (const ref of refs) {
      const numbers = byChapter.get(ref.chapter) ?? new Set<number>();
      numbers.add(ref.verse);
      byChapter.set(ref.chapter, numbers);
    }
    return data.chapters.flatMap((entry) => {
      const numbers = byChapter.get(entry.n);
      if (!numbers) return [];
      const v = entry.v.filter((row) => verseNumbers(row).some((n) => numbers.has(n)));
      return v.length ? [{ ...entry, d: v[0] === entry.v[0] ? entry.d : undefined, v }] : [];
    });
  }, [book, chapterNumber, chapter, data, source.id, target.id]);

  const highlighted =
    verse === undefined
      ? undefined
      : mapBibleVerse({ book, chapter: chapterNumber, verse }, source.id, target.id).flatMap(
          (ref) => {
            const row = chapters
              .find((item) => item.n === ref.chapter)
              ?.v.find((item) => verseNumbers(item).includes(ref.verse));
            return row ? [{ chapter: ref.chapter, verse: row[0] }] : [];
          },
        )[0];
  const activeChapter = highlighted?.chapter;
  const activeVerse = highlighted?.verse;
  useEffect(() => {
    const box = scrollRef.current;
    const active = box?.querySelector<HTMLElement>(
      `[data-chapter="${activeChapter}"] [data-verse="${activeVerse}"]`,
    );
    if (box) box.scrollTop = active ? active.offsetTop - 8 : 0;
  }, [chapters, activeChapter, activeVerse]);

  return (
    <div
      ref={scrollRef}
      className='relative min-h-0 flex-1 overflow-y-auto px-4 py-3 text-base leading-loose'
    >
      <ComparisonStatus available={chapterCount(book, target)} error={error}>
        {data && chapter && !chapters.length && (
          <p>{_('No corresponding chapter in this translation')}</p>
        )}
        {chapters.map((item) => (
          <section key={item.n} data-chapter={item.n}>
            <h2 className='mb-2 text-sm font-semibold'>
              {data?.name} {item.n}
            </h2>
            <BibleVerses
              chapter={item}
              translation={target}
              highlighted={item.n === activeChapter ? activeVerse : undefined}
              paragraphs={paragraphs}
            />
          </section>
        ))}
      </ComparisonStatus>
    </div>
  );
}

/** Adapter for EPUB reading positions, which still use the reader's toolbar. */
export default function BibleComparePane({ bookKey }: { bookKey: string }) {
  const { compare, setCompare } = useBibleStore();
  const data = useBookData(bookKey);
  const source = findTranslationOf({
    identifier: data?.bookDoc?.metadata?.identifier ?? data?.book?.metadata?.identifier,
    title: data?.book?.title,
  });
  const target = compare && compare !== source?.id ? getTranslation(compare) : undefined;
  const refKey = useBookProgressValue(target?.available ? bookKey : null, (progress) => {
    const ref = verseOfProgress(progress);
    return ref ? `${ref.book}:${ref.chapter}:${ref.verse}` : '';
  });
  const [book = 0, chapter = 1, verse = 1] = (refKey || '0:1:1').split(':').map(Number);
  const sourceBook = useBibleBook(target?.available ? source : undefined, book);
  if (!source || !target?.available) return null;
  return (
    <BibleComparison
      source={source}
      position={{ book, chapter, verse }}
      chapter={sourceBook.data?.chapters.find((entry) => entry.n === chapter)}
      onClose={() => setCompare(null)}
    />
  );
}
