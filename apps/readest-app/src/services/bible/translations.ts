/**
 * Bible translations Cozy Reader knows about, and the shared translation
 * format they plug into.
 *
 * Bundled texts share per-book JSON. The legacy CUV and WEB EPUBs also
 * provide chapter and verse anchors for existing reader links.
 */

export interface BibleTranslation {
  id: string;
  /** Short label shown in menus. */
  abbr: string;
  name: string;
  lang: string;
  scope?: 'ot' | 'nt';
  direction?: 'rtl';
  /** dc:identifier of the bundled EPUB. */
  identifier?: string;
  /** dc:title of the bundled EPUB, used when a library book lacks an identifier. */
  title?: string;
  epubUrl?: string;
  /** Folder that holds <BOOK>.json files. */
  dataBase?: string;
  available: boolean;
  /** Why an unavailable translation is unavailable. */
  note?: string;
  license: string;
}

/** One chapter: verse rows are [number, label, text, paragraphStart]. */
export interface BibleChapterData {
  n: number;
  /** Psalm title, when the source has one outside the verses. */
  d?: string;
  v: [number, string, string, 0 | 1][];
}

export interface BibleBookData {
  code: string;
  name: string;
  chapters: BibleChapterData[];
}

export const BIBLE_TRANSLATIONS: BibleTranslation[] = [
  {
    id: 'cuv',
    abbr: '和合本',
    name: '和合本聖經 (1919)',
    lang: 'zh-Hant',
    identifier: 'urn:ai-ebook-reader:cuv-bible-1919-zh-hant',
    title: '和合本聖經',
    epubUrl: '/bible/cuv-bible.epub',
    dataBase: '/bible/cuv',
    available: true,
    license: 'Public Domain',
  },
  {
    id: 'web',
    abbr: 'WEB',
    name: 'World English Bible',
    lang: 'en',
    identifier: 'urn:cozy-reader:bible:web',
    title: 'World English Bible',
    epubUrl: '/bible/web-bible.epub',
    dataBase: '/bible/web',
    available: true,
    license: 'Public Domain',
  },
  {
    id: 'kjv',
    abbr: 'KJV',
    name: 'King James Version',
    lang: 'en',
    dataBase: '/bible/kjv',
    available: true,
    license: 'Public Domain (outside the UK)',
  },
  {
    id: 'asv',
    abbr: 'ASV',
    name: 'American Standard Version',
    lang: 'en',
    dataBase: '/bible/asv',
    available: true,
    license: 'Public Domain',
  },
  {
    id: 'bsb',
    abbr: 'BSB',
    name: 'Berean Standard Bible',
    lang: 'en',
    dataBase: '/bible/bsb',
    available: true,
    license: 'Public Domain',
  },
  {
    id: 'wlc',
    abbr: 'WLC',
    name: 'Westminster Leningrad Codex',
    lang: 'he',
    scope: 'ot',
    direction: 'rtl',
    dataBase: '/bible/wlc',
    available: true,
    license: 'Public Domain',
  },
  {
    id: 'byz',
    abbr: 'Byzantine',
    name: 'Byzantine Textform 2013',
    lang: 'grc',
    scope: 'nt',
    dataBase: '/bible/byz',
    available: true,
    license: 'CC BY-NC-SA 4.0',
  },
  {
    id: 'sblgnt',
    abbr: 'SBLGNT',
    name: 'SBL Greek New Testament',
    lang: 'grc',
    scope: 'nt',
    dataBase: '/bible/sblgnt',
    available: true,
    license: 'CC BY 4.0',
  },
  {
    id: 'niv',
    abbr: 'NIV',
    name: 'New International Version',
    lang: 'en',
    available: false,
    note: 'Needs a licence (Biblica / YouVersion Platform)',
    license: '© Biblica',
  },
];

/** OSIS-style book codes in the order of the EPUB files b01..b66. */
export const BIBLE_BOOK_CODES = [
  'GEN',
  'EXO',
  'LEV',
  'NUM',
  'DEU',
  'JOS',
  'JDG',
  'RUT',
  '1SA',
  '2SA',
  '1KI',
  '2KI',
  '1CH',
  '2CH',
  'EZR',
  'NEH',
  'EST',
  'JOB',
  'PSA',
  'PRO',
  'ECC',
  'SNG',
  'ISA',
  'JER',
  'LAM',
  'EZK',
  'DAN',
  'HOS',
  'JOL',
  'AMO',
  'OBA',
  'JON',
  'MIC',
  'NAM',
  'HAB',
  'ZEP',
  'HAG',
  'ZEC',
  'MAL',
  'MAT',
  'MRK',
  'LUK',
  'JHN',
  'ACT',
  'ROM',
  '1CO',
  '2CO',
  'GAL',
  'EPH',
  'PHP',
  'COL',
  '1TH',
  '2TH',
  '1TI',
  '2TI',
  'TIT',
  'PHM',
  'HEB',
  'JAS',
  '1PE',
  '2PE',
  '1JN',
  '2JN',
  '3JN',
  'JUD',
  'REV',
];

export const getTranslation = (id: string) => BIBLE_TRANSLATIONS.find((t) => t.id === id);

/** The bundled translation a book is, by its EPUB identifier or title. */
export const findTranslationOf = (meta: { identifier?: string; title?: string | unknown }) =>
  BIBLE_TRANSLATIONS.find(
    (t) =>
      t.available &&
      ((!!meta.identifier && t.identifier === meta.identifier) ||
        (typeof meta.title === 'string' && t.title === meta.title)),
  );

export interface VerseRef {
  /** 0-based book index (b01 = 0). */
  book: number;
  chapter: number;
  verse: number;
}

/** Zip-root href for a reference, which foliate resolves in any translation. */
export const refToHref = (ref: VerseRef) =>
  `OEBPS/text/b${String(ref.book + 1).padStart(2, '0')}.xhtml#c${ref.chapter}v${ref.verse}`;

/**
 * The verse at a reading position: the section href (…/bNN.xhtml) and the
 * node the visible page starts at. Inside a verse it is that verse; on a
 * chapter heading or before the first chapter it is the next verse.
 */
export const refFromPosition = (sectionHref: string, node: Node | null): VerseRef | null => {
  const m = sectionHref.match(/b(\d\d)\.xhtml/);
  if (!m) return null;
  const book = Number(m[1]) - 1;
  if (book < 0 || book >= BIBLE_BOOK_CODES.length) return null;
  const parse = (id: string | null | undefined) => id?.match(/^c(\d+)v(\d+)$/);
  const el: Element | null =
    node && node.nodeType === 1 ? (node as Element) : (node?.parentElement ?? null);
  const verseEl = el?.closest('span.v');
  let hit = parse(verseEl?.id);
  if (!hit && el) {
    // A heading, psalm title or the book title: take the next verse after it.
    const doc = el.ownerDocument;
    const verses = doc.querySelectorAll('span.v');
    for (const v of Array.from(verses)) {
      if (el.compareDocumentPosition(v) & 4 /* FOLLOWING */) {
        hit = parse(v.id);
        break;
      }
    }
  }
  if (!hit) return { book, chapter: 1, verse: 1 };
  return { book, chapter: Number(hit[1]), verse: Number(hit[2]) };
};

const bookCache = new Map<string, Promise<BibleBookData>>();

/** Loads one book of a translation (bundled JSON). */
export const loadBibleBook = (translation: BibleTranslation, book: number) => {
  const code = BIBLE_BOOK_CODES[book];
  if (!translation.dataBase || !code || !chapterCount(book, translation)) {
    return Promise.reject(new Error(`No data for ${translation.id} ${book}`));
  }
  const url = `${translation.dataBase}/${code}.json`;
  let p = bookCache.get(url);
  if (!p) {
    p = fetch(url).then((res) => {
      if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
      return res.json() as Promise<BibleBookData>;
    });
    p.catch(() => bookCache.delete(url));
    bookCache.set(url, p);
  }
  return p;
};

/** Book names by language, in BIBLE_BOOK_CODES order. */
export const BIBLE_BOOK_NAMES: Record<'zh' | 'en', string[]> = {
  zh: [
    '創世記',
    '出埃及記',
    '利未記',
    '民數記',
    '申命記',
    '約書亞記',
    '士師記',
    '路得記',
    '撒母耳記上',
    '撒母耳記下',
    '列王紀上',
    '列王紀下',
    '歷代志上',
    '歷代志下',
    '以斯拉記',
    '尼希米記',
    '以斯帖記',
    '約伯記',
    '詩篇',
    '箴言',
    '傳道書',
    '雅歌',
    '以賽亞書',
    '耶利米書',
    '耶利米哀歌',
    '以西結書',
    '但以理書',
    '何西阿書',
    '約珥書',
    '阿摩司書',
    '俄巴底亞書',
    '約拿書',
    '彌迦書',
    '那鴻書',
    '哈巴谷書',
    '西番雅書',
    '哈該書',
    '撒迦利亞書',
    '瑪拉基書',
    '馬太福音',
    '馬可福音',
    '路加福音',
    '約翰福音',
    '使徒行傳',
    '羅馬書',
    '哥林多前書',
    '哥林多後書',
    '加拉太書',
    '以弗所書',
    '腓立比書',
    '歌羅西書',
    '帖撒羅尼迦前書',
    '帖撒羅尼迦後書',
    '提摩太前書',
    '提摩太後書',
    '提多書',
    '腓利門書',
    '希伯來書',
    '雅各書',
    '彼得前書',
    '彼得後書',
    '約翰一書',
    '約翰二書',
    '約翰三書',
    '猶大書',
    '啟示錄',
  ],
  en: [
    'Genesis',
    'Exodus',
    'Leviticus',
    'Numbers',
    'Deuteronomy',
    'Joshua',
    'Judges',
    'Ruth',
    '1 Samuel',
    '2 Samuel',
    '1 Kings',
    '2 Kings',
    '1 Chronicles',
    '2 Chronicles',
    'Ezra',
    'Nehemiah',
    'Esther',
    'Job',
    'Psalms',
    'Proverbs',
    'Ecclesiastes',
    'Song of Songs',
    'Isaiah',
    'Jeremiah',
    'Lamentations',
    'Ezekiel',
    'Daniel',
    'Hosea',
    'Joel',
    'Amos',
    'Obadiah',
    'Jonah',
    'Micah',
    'Nahum',
    'Habakkuk',
    'Zephaniah',
    'Haggai',
    'Zechariah',
    'Malachi',
    'Matthew',
    'Mark',
    'Luke',
    'John',
    'Acts',
    'Romans',
    '1 Corinthians',
    '2 Corinthians',
    'Galatians',
    'Ephesians',
    'Philippians',
    'Colossians',
    '1 Thessalonians',
    '2 Thessalonians',
    '1 Timothy',
    '2 Timothy',
    'Titus',
    'Philemon',
    'Hebrews',
    'James',
    '1 Peter',
    '2 Peter',
    '1 John',
    '2 John',
    '3 John',
    'Jude',
    'Revelation',
  ],
};

/** Chapters per book in the English versification. */
export const BIBLE_CHAPTER_COUNTS = [
  50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 10, 42, 150, 31, 12, 8, 66, 52, 5,
  48, 12, 14, 3, 9, 1, 4, 7, 3, 3, 3, 2, 14, 4, 28, 16, 24, 21, 28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6,
  4, 3, 1, 13, 5, 5, 3, 5, 1, 1, 1, 22,
];

/** 0-based index of the first New Testament book (Matthew). */
export const BIBLE_NT_START = 39;

export interface BiblePosition {
  book: number;
  chapter: number;
}

/** Returns zero for books outside the translation's scope. */
export const chapterCount = (book: number, translation?: BibleTranslation) => {
  const count = BIBLE_CHAPTER_COUNTS[book] ?? 0;
  if (translation?.scope === 'ot' && book >= BIBLE_NT_START) return 0;
  if (translation?.scope === 'nt' && book < BIBLE_NT_START) return 0;
  if (translation?.id === 'wlc') {
    if (BIBLE_BOOK_CODES[book] === 'JOL') return 4;
    if (BIBLE_BOOK_CODES[book] === 'MAL') return 3;
  }
  return count;
};

/** The chapter after (+1) or before (-1) a position, across available books. */
export const stepChapter = (
  pos: BiblePosition,
  delta: 1 | -1,
  translation?: BibleTranslation,
): BiblePosition | null => {
  const chapter = pos.chapter + delta;
  const count = chapterCount(pos.book, translation);
  if (!count) return null;
  if (chapter >= 1 && chapter <= count) return { book: pos.book, chapter };
  const book = pos.book + delta;
  const adjacentCount = chapterCount(book, translation);
  return adjacentCount ? { book, chapter: delta === 1 ? 1 : adjacentCount } : null;
};

export const verseEnd = ([first, label]: BibleChapterData['v'][number]) =>
  Number(label.split('-')[1] ?? first);

export const verseNumbers = (row: BibleChapterData['v'][number]) =>
  Array.from({ length: verseEnd(row) - row[0] + 1 }, (_, i) => row[0] + i);

export const bibleReaderHref = (translation: string, ref: VerseRef | null) => {
  const query = new URLSearchParams({ translation });
  if (ref) {
    query.set('book', String(ref.book));
    query.set('chapter', String(ref.chapter));
    query.set('verse', String(ref.verse));
  }
  return `/bible?${query}`;
};
