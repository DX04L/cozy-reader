import { useEffect } from 'react';
import { LuBookOpenText } from 'react-icons/lu';
import { useReaderStore } from '@/store/readerStore';
import { useLibraryStore } from '@/store/libraryStore';
import { useBookData } from '@/store/bookDataStore';
import { useTranslation } from '@/hooks/useTranslation';
import { eventDispatcher } from '@/utils/event';
import {
  BIBLE_TRANSLATIONS,
  findTranslationOf,
  getTranslation,
  refToHref,
} from '@/services/bible/translations';
import type { BookToolProvider, BookToolSection } from '../registry';
import { useBibleStore } from './bibleStore';
import BibleComparePane from './BibleComparePane';
import { PARAGRAPH_CLASS, getCurrentVerse } from './currentVerse';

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
  const { layout, setLayout, compare, setCompare } = useBibleStore();

  const switchTo = (id: string) => {
    if (id === current?.id) return;
    const target = getTranslation(id);
    const book = useLibraryStore
      .getState()
      .library.find(
        (b) =>
          !b.deletedAt &&
          findTranslationOf({ identifier: b.metadata?.identifier, title: b.title })?.id === id,
      );
    if (!target || !book) {
      eventDispatcher.dispatch('toast', {
        type: 'info',
        message: _('This translation is not in your library. Open the library to add it.'),
      });
      return;
    }
    const ref = getCurrentVerse(bookKey);
    eventDispatcher.dispatch('open-book-in-reader', {
      bookHash: book.hash,
      cfi: ref ? refToHref(ref) : undefined,
    });
    // The pane compares against the book being read, never with itself.
    if (compare === id) setCompare(current?.id ?? null);
  };

  const optionOf = (t: (typeof BIBLE_TRANSLATIONS)[number]) => ({
    value: t.id,
    label: `${t.abbr} · ${t.name}`,
    disabled: !t.available,
    description: t.available ? undefined : _('Needs a licence'),
  });

  return [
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
      options: BIBLE_TRANSLATIONS.map(optionOf),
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
  Pane: BibleComparePane,
};
