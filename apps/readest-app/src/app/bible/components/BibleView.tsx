import clsx from 'clsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { IoChevronBack, IoChevronForward } from 'react-icons/io5';
import { MdArrowBackIosNew, MdArrowDropDown } from 'react-icons/md';
import { useAppRouter } from '@/hooks/useAppRouter';
import { useTranslation } from '@/hooks/useTranslation';
import { useThemeStore } from '@/store/themeStore';
import { navigateToLibrary } from '@/utils/nav';
import {
  BIBLE_BOOK_NAMES,
  BIBLE_TRANSLATIONS,
  chapterCount,
  getTranslation,
  stepChapter,
  verseNumbers,
  type BiblePosition,
} from '@/services/bible/translations';
import { useBibleBook } from '@/services/bible/useBibleBook';
import { mapBibleVerse } from '@/services/bible/versification';
import { useBibleStore } from '@/app/reader/components/bookTools/bible/bibleStore';
import { BibleComparison } from '@/app/reader/components/bookTools/bible/BibleComparePane';
import { BibleVerses, type VerseRow } from '@/app/reader/components/bookTools/bible/BibleVerses';
import ChapterPicker from './ChapterPicker';
import { readPosition, readTranslationId, savePosition, saveTranslationId } from './biblePosition';
import { selectedVerseNumbers } from './selectedVerses';

const BibleView = () => {
  const _ = useTranslation();
  const router = useAppRouter();
  const params = useSearchParams();
  const insets = useThemeStore((s) => s.safeAreaInsets);
  const { layout, setLayout, compare, setCompare } = useBibleStore();
  const [pos, setPos] = useState<BiblePosition | null>(null);
  const [translationId, setTranslationId] = useState('cuv');
  const [picking, setPicking] = useState(false);
  const [touched, setTouched] = useState<number[]>([]);
  const [selection, setSelection] = useState<VerseRow[]>();
  const [anchor, setAnchor] = useState(0);
  const initialized = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const passageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const requested = getTranslation(params?.get('translation') ?? '');
    const id = requested?.available ? requested.id : readTranslationId();
    const book = Number(params?.get('book'));
    const chapter = Number(params?.get('chapter'));
    const verse = Number(params?.get('verse'));
    const position =
      Number.isInteger(book) &&
      Number.isInteger(chapter) &&
      chapter > 0 &&
      chapter <= Math.max(chapterCount(book), chapterCount(book, requested))
        ? { book, chapter }
        : readPosition();
    setPos(position);
    setTranslationId(id);
    setAnchor(Number.isInteger(verse) && verse > 0 ? verse : 0);
    savePosition(position);
    saveTranslationId(id);
    if (requested?.available) {
      const url = new URL(window.location.href);
      for (const key of ['translation', 'book', 'chapter', 'verse']) url.searchParams.delete(key);
      window.history.replaceState(null, '', url.href);
    }
  }, [params]);

  const translation = getTranslation(translationId) ?? BIBLE_TRANSLATIONS[0]!;
  const names = BIBLE_BOOK_NAMES[translation.lang.startsWith('zh') ? 'zh' : 'en'];
  const { data, error } = useBibleBook(translation, pos?.book ?? -1);
  const chapter = data?.chapters.find((item) => item.n === pos?.chapter);
  const next = pos ? stepChapter(pos, 1, translation) : null;
  const previous = pos ? stepChapter(pos, -1, translation) : null;
  const chapterTitle = pos ? `${names[pos.book]} ${pos.chapter}` : '';
  const target = compare && compare !== translation.id ? getTranslation(compare) : undefined;

  const clearSelection = useCallback(() => {
    window.getSelection()?.removeAllRanges();
    setTouched([]);
    setSelection(undefined);
  }, []);

  const goTo = useCallback(
    (position: BiblePosition | null, verse = 0) => {
      if (!position) return;
      clearSelection();
      setPos(position);
      setAnchor(verse);
      savePosition(position);
      scrollRef.current?.scrollTo({ top: 0 });
    },
    [clearSelection],
  );

  useEffect(() => {
    if (!anchor || !chapter) return;
    const row = chapter.v.find((item) => verseNumbers(item).includes(anchor));
    const verse = passageRef.current?.querySelector(`[data-verse="${row?.[0]}"]`);
    verse?.scrollIntoView({ block: 'center' });
  }, [anchor, chapter]);

  useEffect(() => {
    const onSelection = () => {
      const range = window.getSelection();
      const article = passageRef.current;
      setTouched(
        range?.rangeCount && article ? selectedVerseNumbers(article, range.getRangeAt(0)) : [],
      );
    };
    document.addEventListener('selectionchange', onSelection);
    return () => document.removeEventListener('selectionchange', onSelection);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (picking) setPicking(false);
        else clearSelection();
      }
      if (
        picking ||
        event.shiftKey ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        (event.target instanceof HTMLElement &&
          event.target.closest('input, select, button, [contenteditable]'))
      )
        return;
      const rtl = document.documentElement.dir === 'rtl';
      if (event.key === 'ArrowRight') goTo(rtl ? previous : next);
      if (event.key === 'ArrowLeft') goTo(rtl ? next : previous);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, previous, picking, goTo, clearSelection]);

  const changeTranslation = (id: string) => {
    if (!pos || id === translationId) return;
    const firstVerse = chapter?.v[0]?.[0] ?? 1;
    const ref = mapBibleVerse({ ...pos, verse: anchor || firstVerse }, translationId, id)[0];
    goTo(ref ?? pos, ref?.verse ?? 0);
    setTranslationId(id);
    saveTranslationId(id);
    if (compare === id) setCompare(translationId);
  };

  return (
    <div
      className='bg-base-100 text-base-content fixed inset-0 flex flex-col'
      style={{ paddingTop: insets?.top ?? 0, paddingBottom: insets?.bottom ?? 0 }}
    >
      <header className='border-base-300 flex shrink-0 flex-wrap items-center gap-1 border-b px-2 py-1'>
        <button
          className='btn btn-ghost btn-sm h-9 min-h-9 w-9 p-0'
          aria-label={_('Go to Library')}
          onClick={() => navigateToLibrary(router)}
        >
          <MdArrowBackIosNew size={18} className='rtl:-scale-x-100' />
        </button>
        <button
          className='btn btn-ghost btn-sm min-w-0 gap-0 px-2 text-base font-semibold'
          onClick={() => setPicking(true)}
          aria-label={_('Choose a Chapter')}
        >
          <span className='truncate'>{chapterTitle}</span>
          <MdArrowDropDown size={20} className='shrink-0' />
        </button>
        <span className='flex-1' />
        <select
          aria-label={_('Bible Version')}
          className='select select-ghost select-sm eink-bordered w-auto max-w-36 shrink-0 font-semibold'
          value={translation.id}
          onChange={(e) => changeTranslation(e.target.value)}
        >
          {BIBLE_TRANSLATIONS.map((t) => (
            <option key={t.id} value={t.id} disabled={!t.available}>
              {t.abbr}
              {t.available ? '' : ` (${_('Needs a licence')})`}
            </option>
          ))}
        </select>
        <div className='join eink-bordered shrink-0' role='group' aria-label={_('Text Layout')}>
          {(['verse', 'paragraph'] as const).map((mode) => (
            <button
              key={mode}
              className={clsx(
                'btn join-item btn-sm h-8 min-h-8 px-2 text-xs font-normal',
                layout === mode ? 'btn-active' : 'btn-ghost',
              )}
              aria-pressed={layout === mode}
              onClick={() => setLayout(mode)}
            >
              {mode === 'verse' ? _('Verses') : _('Paragraph')}
            </button>
          ))}
        </div>
        <button
          className='btn btn-ghost btn-sm eink-bordered text-xs'
          aria-pressed={!!target}
          onClick={() => {
            clearSelection();
            setCompare(target ? null : translation.id === 'cuv' ? 'web' : 'cuv');
          }}
        >
          {_('Compare Translations')}
        </button>
      </header>
      {touched.length > 0 && !selection && chapter && (
        <div
          role='toolbar'
          aria-label={_('Selected text')}
          className='border-base-300 flex shrink-0 items-center gap-2 border-b p-2'
        >
          <button
            className='btn btn-contrast btn-sm'
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              setSelection(chapter.v.filter((row) => touched.includes(row[0])));
              window.getSelection()?.removeAllRanges();
            }}
          >
            {_('Compare Selected Verses')}
          </button>
          <button className='btn btn-ghost btn-sm' onClick={clearSelection}>
            {_('Cancel')}
          </button>
        </div>
      )}

      <div className='flex min-h-0 flex-1 flex-col sm:flex-row'>
        <div ref={scrollRef} className='min-h-0 min-w-0 flex-1 overflow-y-auto'>
          <article className='mx-auto max-w-2xl px-5 py-6 text-lg leading-loose sm:px-8'>
            <h1 className='mb-4 text-center text-xl font-semibold'>{chapterTitle}</h1>
            {pos && !chapterCount(pos.book, translation) && (
              <p>{_('This book is not available in this translation')}</p>
            )}
            {error && <p>{_('Unable to load this translation')}</p>}
            {data && !chapter && <p>{_('No corresponding chapter in this translation')}</p>}
            <div ref={passageRef} onPointerDown={selection ? clearSelection : undefined}>
              {chapter && (
                <BibleVerses
                  chapter={chapter}
                  translation={translation}
                  paragraphs={layout === 'paragraph'}
                />
              )}
            </div>
            <nav className='mt-8 flex flex-wrap items-center justify-between gap-2'>
              <button
                className='btn btn-ghost eink-bordered'
                disabled={!previous}
                onClick={() => goTo(previous)}
              >
                <IoChevronBack className='rtl:-scale-x-100' /> {_('Previous Chapter')}
              </button>
              <button
                className='btn btn-ghost eink-bordered'
                disabled={!next}
                onClick={() => goTo(next)}
              >
                {_('Next Chapter')} <IoChevronForward className='rtl:-scale-x-100' />
              </button>
            </nav>
            <a
              className='link text-base-content/70 mt-6 inline-block text-sm'
              href='/bible/NOTICE.md'
              target='_blank'
              rel='noreferrer'
            >
              {_('Bible translation sources and licences')}
            </a>
          </article>
        </div>
        {pos && (selection || target) && (
          <BibleComparison
            key={selection ? 'verses' : 'chapter'}
            source={translation}
            position={pos}
            chapter={chapter}
            selection={selection}
            onClose={() => (selection ? clearSelection() : setCompare(null))}
          />
        )}
      </div>

      {picking && pos && (
        <ChapterPicker
          names={names}
          translation={translation}
          current={pos}
          onPick={(p) => {
            setPicking(false);
            goTo(p);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
};

export default BibleView;
