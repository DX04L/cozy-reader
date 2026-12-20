import clsx from 'clsx';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { IoChevronBack, IoChevronForward } from 'react-icons/io5';
import { MdArrowBackIosNew, MdArrowDropDown } from 'react-icons/md';
import { useAppRouter } from '@/hooks/useAppRouter';
import { useTranslation } from '@/hooks/useTranslation';
import { useThemeStore } from '@/store/themeStore';
import { navigateToLibrary } from '@/utils/nav';
import {
  BIBLE_BOOK_CODES,
  BIBLE_BOOK_NAMES,
  BIBLE_TRANSLATIONS,
  getTranslation,
  loadBibleBook,
  stepChapter,
  type BibleBookData,
  type BiblePosition,
} from '@/services/bible/translations';
import { useBibleStore } from '@/app/reader/components/bookTools/bible/bibleStore';
import { groupVerses } from '@/app/reader/components/bookTools/bible/BibleComparePane';
import ChapterPicker from './ChapterPicker';
import { readPosition, readTranslationId, savePosition, saveTranslationId } from './biblePosition';

/**
 * One Bible with every translation inside it: choose a book and chapter,
 * switch translation in place, read verse by verse or in paragraphs.
 */
const BibleView: React.FC = () => {
  const _ = useTranslation();
  const router = useAppRouter();
  const insets = useThemeStore((s) => s.safeAreaInsets);
  const { layout, setLayout } = useBibleStore();

  const [pos, setPos] = useState<BiblePosition | null>(null);
  const [translationId, setTranslationId] = useState('cuv');
  const [data, setData] = useState<BibleBookData | null>(null);
  const [error, setError] = useState(false);
  const [picking, setPicking] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  // localStorage is read after mount (the page is also rendered on the server).
  useEffect(() => {
    setPos(readPosition());
    setTranslationId(readTranslationId());
  }, []);

  const translation = getTranslation(translationId) ?? BIBLE_TRANSLATIONS[0]!;
  const names = BIBLE_BOOK_NAMES[translation.lang.startsWith('zh') ? 'zh' : 'en'];

  useEffect(() => {
    if (!pos) return;
    let cancelled = false;
    setError(false);
    loadBibleBook(translation, pos.book)
      .then((d) => !cancelled && setData(d))
      .catch(() => !cancelled && setError(true));
    return () => {
      cancelled = true;
    };
  }, [translation, pos]);

  const goTo = useCallback((next: BiblePosition | null) => {
    if (!next) return;
    setPos(next);
    savePosition(next);
    scrollRef.current?.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!pos || picking) return;
      if (e.key === 'ArrowRight') goTo(stepChapter(pos, 1));
      if (e.key === 'ArrowLeft') goTo(stepChapter(pos, -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pos, picking, goTo]);

  const chapter =
    pos && data && data.code === BIBLE_BOOK_CODES[pos.book]
      ? data.chapters.find((c) => c.n === pos.chapter)
      : undefined;
  const isEnglish = translation.lang.startsWith('en');
  const chapterTitle = pos
    ? isEnglish || !translation.lang.startsWith('zh')
      ? `${names[pos.book]} ${pos.chapter}`
      : `${names[pos.book]} ${pos.chapter} ${pos.book === 18 ? '篇' : '章'}`
    : '';

  return (
    <div
      className='bg-base-100 text-base-content fixed inset-0 flex flex-col'
      style={{ paddingTop: insets?.top ?? 0, paddingBottom: insets?.bottom ?? 0 }}
    >
      <header className='border-base-300 flex h-12 shrink-0 items-center gap-1 border-b px-2'>
        <button
          className='btn btn-ghost btn-sm h-9 min-h-9 w-9 p-0'
          aria-label={_('Go to Library')}
          title={_('Go to Library')}
          onClick={() => navigateToLibrary(router)}
        >
          <MdArrowBackIosNew size={18} />
        </button>
        <button
          className='btn btn-ghost btn-sm h-9 min-h-9 min-w-0 gap-0 px-2 text-base font-semibold'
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
          onChange={(e) => {
            setTranslationId(e.target.value);
            saveTranslationId(e.target.value);
          }}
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
      </header>

      <div ref={scrollRef} className='min-h-0 flex-1 overflow-y-auto'>
        <article
          lang={translation.lang}
          className='mx-auto max-w-2xl px-5 py-6 text-lg leading-loose sm:px-8'
        >
          <h1 className='mb-4 text-center text-xl font-semibold'>{chapterTitle}</h1>
          {error && (
            <p className='text-base-content/70 text-sm'>{_('Unable to load this translation')}</p>
          )}
          {chapter?.d && <p className='text-base-content/70 mb-3 text-base italic'>{chapter.d}</p>}
          {chapter &&
            groupVerses(chapter.v, layout === 'paragraph').map((group) => (
              <p
                key={group[0]![0]}
                className={clsx(layout === 'paragraph' ? 'mb-4 indent-8' : 'mb-2')}
              >
                {group.map((row) => (
                  <span key={row[0]} id={`v${row[0]}`}>
                    <sup className='text-base-content/50 me-1 text-[0.6em]'>{row[1]}</sup>
                    {row[2]}
                    {layout === 'paragraph' && isEnglish ? ' ' : ''}
                  </span>
                ))}
              </p>
            ))}
          {pos && (
            <nav className='mt-10 flex items-center justify-between gap-4'>
              <button
                className='btn btn-ghost eink-bordered'
                disabled={!stepChapter(pos, -1)}
                onClick={() => goTo(stepChapter(pos, -1))}
              >
                <IoChevronBack /> {_('Previous Chapter')}
              </button>
              <button
                className='btn btn-ghost eink-bordered'
                disabled={!stepChapter(pos, 1)}
                onClick={() => goTo(stepChapter(pos, 1))}
              >
                {_('Next Chapter')} <IoChevronForward />
              </button>
            </nav>
          )}
        </article>
      </div>

      {picking && pos && (
        <ChapterPicker
          names={names}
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
