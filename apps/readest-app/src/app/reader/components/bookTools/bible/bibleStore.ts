import { create } from 'zustand';
import type { VerseRef } from '@/services/bible/translations';

export type BibleLayout = 'verse' | 'paragraph';

const LAYOUT_KEY = 'cozy.bible.layout';
const COMPARE_KEY = 'cozy.bible.compare';

const read = (key: string) =>
  typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
const write = (key: string, value: string | null) => {
  if (typeof localStorage === 'undefined') return;
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
};

interface BibleState {
  /** Verse mode (one verse per line) or paragraph mode; shared by all translations. */
  layout: BibleLayout;
  /** Translation shown in the compare pane, or null when the pane is closed. */
  compare: string | null;
  /** Verses picked in the text for the compare pane, and the book they are in. */
  selection: { bookKey: string; refs: VerseRef[] } | null;
  /** The book whose chapter picker is open. */
  picking: string | null;
  setLayout: (layout: BibleLayout) => void;
  setCompare: (id: string | null) => void;
  setSelection: (selection: BibleState['selection']) => void;
  setPicking: (bookKey: string | null) => void;
}

export const useBibleStore = create<BibleState>((set) => ({
  layout: read(LAYOUT_KEY) === 'paragraph' ? 'paragraph' : 'verse',
  compare: read(COMPARE_KEY),
  selection: null,
  picking: null,
  setSelection: (selection) => set({ selection }),
  setPicking: (picking) => set({ picking }),
  setLayout: (layout) => {
    write(LAYOUT_KEY, layout);
    set({ layout });
  },
  setCompare: (compare) => {
    write(COMPARE_KEY, compare);
    set({ compare });
  },
}));
