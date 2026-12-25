import { useEffect } from 'react';
import { LuBookOpenText, LuColumns2 } from 'react-icons/lu';
import { useReaderStore } from '@/store/readerStore';
import { useBookData } from '@/store/bookDataStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useEnv } from '@/context/EnvContext';
import { eventDispatcher } from '@/utils/event';
import { stubTranslation } from '@/utils/misc';
import { hrefInBook, prepareTranslation } from '@/services/bible/openTranslation';
import { mapBibleVerse } from '@/services/bible/versification';
import {
  BIBLE_TRANSLATIONS,
  findTranslationOf,
  getTranslation,
  chapterCount,
  type VerseRef,
} from '@/services/bible/translations';
import type { BookToolProvider, BookToolSection } from '../registry';
import { useBibleStore } from './bibleStore';
import BibleComparePane from './BibleComparePane';
import {
  adjacentChapter,
  getCurrentVerse,
  goToRef,
  PARAGRAPH_CLASS,
  setDestination,
} from './currentVerse';
import { selectedVerses } from './selectedVerses';

const useCurrentTranslation = (bookKey: string) => {
  const data = useBookData(bookKey);
  return findTranslationOf({
    identifier: data?.bookDoc?.metadata?.identifier ?? data?.book?.metadata?.identifier,
    title: data?.book?.title,
  });
};

const useSections = (bookKey: string): BookToolSection[] => {
  const _ = useTranslation();
  const current = useCurrentTranslation(bookKey);
  const { envConfig } = useEnv();
  const { layout, setLayout, compare, setCompare, setPicking } = useBibleStore();
  const position = getCurrentVerse(bookKey);
  const previous = adjacentChapter(bookKey, -1, current);
  const next = adjacentChapter(bookKey, 1, current);

  const switchTo = async (id: string) => {
    if (id === current?.id) return;
    const target = getTranslation(id);
    if (!target?.available) return;
    let ref: VerseRef | null = null;
    if (position && current) {
      const chapters = chapterCount(position.book, target);
      ref = mapBibleVerse(position, current.id, id)[0] ?? {
        ...position,
        chapter: Math.min(position.chapter, chapters),
        verse: 0,
      };
    }
    try {
      await eventDispatcher.dispatch('flush-progress-save', { bookKey });
      const book = await prepareTranslation(envConfig, id, ref);
      if (ref) setDestination(book.hash, ref);
      const open = useReaderStore.getState().bookKeys.some((key) => key.startsWith(book.hash));
      // Already open beside this one: its view is live, so move it there.
      const cfi = open && ref ? hrefInBook(ref, book) : undefined;
      await eventDispatcher.dispatch('open-book-in-reader', { bookHash: book.hash, cfi });
      if (compare === id && current) setCompare(current.id);
    } catch (error) {
      console.error('Failed to switch the Bible translation', error);
      eventDispatcher.dispatch('toast', {
        message: _('Unable to load this translation'),
        type: 'error',
      });
    }
  };

  const optionOf = (t: (typeof BIBLE_TRANSLATIONS)[number]) => ({
    value: t.id,
    label: `${t.abbr} · ${t.name}`,
    disabled: !t.available,
    description: t.available ? undefined : _('Needs a licence'),
  });
  const versionOf = (t: (typeof BIBLE_TRANSLATIONS)[number]) => {
    const option = optionOf(t);
    return option.disabled || !position || chapterCount(position.book, t)
      ? option
      : {
          ...option,
          disabled: true,
          description: _('This book is not available in this translation'),
        };
  };

  return [
    {
      kind: 'action',
      id: 'chapter',
      label: _('Choose a Chapter'),
      onClick: () => setPicking(bookKey),
    },
    ...(previous
      ? [
          {
            kind: 'action' as const,
            id: 'previous',
            label: _('Previous Chapter'),
            onClick: () => goToRef(bookKey, previous),
          },
        ]
      : []),
    ...(next
      ? [
          {
            kind: 'action' as const,
            id: 'next',
            label: _('Next Chapter'),
            onClick: () => goToRef(bookKey, next),
          },
        ]
      : []),
    {
      kind: 'choice',
      id: 'layout',
      title: _('Text Layout'),
      value: layout,
      options: [
        { value: 'verse', label: _('Verse by Verse') },
        { value: 'paragraph', label: _('Paragraphs') },
      ],
      onSelect: (value) => setLayout(value === 'paragraph' ? 'paragraph' : 'verse'),
    },
    {
      kind: 'choice',
      id: 'translation',
      title: _('Bible Version'),
      value: current?.id ?? '',
      options: BIBLE_TRANSLATIONS.map(versionOf),
      onSelect: switchTo,
    },
    {
      kind: 'choice',
      id: 'compare',
      title: _('Compare With'),
      value: compare && compare !== current?.id ? compare : 'off',
      options: [
        { value: 'off', label: _('Off') },
        ...BIBLE_TRANSLATIONS.filter((t) => t.id !== current?.id).map(optionOf),
      ],
      onSelect: (value) => setCompare(value === 'off' ? null : value),
    },
    {
      kind: 'action',
      id: 'licences',
      label: _('Bible translation sources and licences'),
      onClick: () => window.open('/bible/NOTICE.md', '_blank', 'noreferrer'),
    },
  ];
};

/** Applies verse/paragraph mode to every loaded section of the book. */
const useBookEffects = (bookKey: string) => {
  const layout = useBibleStore((s) => s.layout);
  const view = useReaderStore((s) => s.viewStates[bookKey]?.view ?? null);
  useEffect(() => {
    if (!view) return;
    const apply = (doc: Document | null | undefined) =>
      doc?.documentElement?.classList.toggle(PARAGRAPH_CLASS, layout === 'paragraph');
    view.renderer.getContents?.().forEach(({ doc }) => apply(doc));
    const onLoad = (e: Event) => apply((e as CustomEvent).detail?.doc);
    view.addEventListener('load', onLoad);
    return () => view.removeEventListener('load', onLoad);
  }, [view, layout]);
};

export const bibleTools: BookToolProvider = {
  id: 'bible',
  label: 'Bible',
  Icon: LuBookOpenText,
  match: (book) => !!findTranslationOf(book),
  useSections,
  useBookEffects,
  selectionTool: {
    label: stubTranslation('Compare Selected Verses'),
    Icon: LuColumns2,
    prepare: (bookKey, parts) => {
      const sections = useReaderStore.getState().getView(bookKey)?.book.sections;
      const refs = parts.flatMap(({ index, range }) =>
        selectedVerses(sections?.[index]?.id ?? '', range),
      );
      return refs.length ? () => useBibleStore.getState().setSelection({ bookKey, refs }) : null;
    },
  },
  Pane: BibleComparePane,
};
