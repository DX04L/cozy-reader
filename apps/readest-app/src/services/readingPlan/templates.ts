import type { PlanTemplate } from './engine';
import cuvBible from '@/data/readingPlans/cuv-bible.json';

interface CompactBookPlan {
  id: string;
  title: string;
  books: { code: string; name: string; href: string; weights: number[] }[];
}

/** Expands a compact per-book template (as built by scripts/bible) into units. */
export const expandCompactTemplate = (data: CompactBookPlan, bookTitle: string): PlanTemplate => ({
  id: data.id,
  title: data.title,
  bookTitle,
  units: data.books.flatMap((book) =>
    book.weights.map((weight, i) => ({
      id: `${book.code}.${i + 1}`,
      group: book.name,
      index: i + 1,
      // Zip-root path, as foliate resolves hrefs against the package files.
      href: `OEBPS/${book.href}#c${i + 1}`,
      weight,
    })),
  ),
});

export const BIBLE_BOOK_TITLE = '和合本聖經';
export const BIBLE_EPUB_URL = '/bible/cuv-bible.epub';
/** Library shelf that holds every Bible translation (和合本 first). */
export const BIBLE_GROUP_NAME = '聖經';
/**
 * Bump when public/bible/cuv-bible.epub changes (cover, text). A library that
 * holds an older copy is migrated once on load: old copies are removed and the
 * current EPUB is imported into the Bible shelf.
 */
export const BIBLE_VERSION = 6;
export const BIBLE_VERSION_KEY = 'cozy.bibleVersion';

export interface BundledBible {
  title: string;
  url: string;
  fileName: string;
  /** Bump when the EPUB changes; libraries swap their copy once. */
  version: number;
  versionKey: string;
}

/** Bible EPUBs seeded into the Bible shelf (see src/services/bible/translations.ts). */
export const BUNDLED_BIBLES: BundledBible[] = [
  {
    title: BIBLE_BOOK_TITLE,
    url: BIBLE_EPUB_URL,
    fileName: 'cuv-bible.epub',
    version: BIBLE_VERSION,
    versionKey: BIBLE_VERSION_KEY,
  },
  {
    title: 'World English Bible',
    url: '/bible/web-bible.epub',
    fileName: 'web-bible.epub',
    version: 1,
    versionKey: 'cozy.bibleVersion.web',
  },
];

let bibleTemplate: PlanTemplate | null = null;
export const getBibleTemplate = (): PlanTemplate => {
  bibleTemplate ??= expandCompactTemplate(cuvBible as CompactBookPlan, BIBLE_BOOK_TITLE);
  return bibleTemplate;
};

export const getPlanTemplate = (id: string): PlanTemplate | null =>
  id === 'cuv-bible' ? getBibleTemplate() : null;

/** 1 to 3 months. */
export const PLAN_DURATIONS = [30, 60, 90] as const;
