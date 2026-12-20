import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BIBLE_BOOK_CODES,
  chapterCount,
  getTranslation,
  stepChapter,
  verseEnd,
  BIBLE_TRANSLATIONS,
  findTranslationOf,
  refFromPosition,
  refToHref,
  type BibleBookData,
} from '@/services/bible/translations';
import { getBookToolProvider } from '@/app/reader/components/bookTools/registry';
import '@/app/reader/components/bookTools/providers';
import { groupVerses } from '@/app/reader/components/bookTools/bible/BibleVerses';
import { mapBibleVerse } from '@/services/bible/versification';
import { visibleBibleLibrary } from '@/services/bible/libraryBible';
import type { Book } from '@/types/book';
import { md5, partialMD5Ranges } from '@/utils/md5';

const section = () => {
  const doc = new DOMParser().parseFromString(
    `<html><body><section><h1 id="h1">約翰福音</h1>
     <h2 id="c3">第 3 章</h2>
     <p class="pg"><span class="v" id="c3v15"><sup>15</sup>叫一切信他的</span><span class="v" id="c3v16"><a id="c3v17"></a><sup>16-17</sup>神愛世人</span></p>
     <h2 id="c4">第 4 章</h2>
     <p class="pg"><span class="v" id="c4v1"><sup>1</sup>主知道</span></p>
     </section></body></html>`,
    'text/html',
  );
  return doc;
};

describe('refFromPosition', () => {
  it('reads the verse the page starts in, from a text node', () => {
    const doc = section();
    const text = doc.getElementById('c3v16')!.lastChild!;
    expect(refFromPosition('OEBPS/text/b43.xhtml', text)).toEqual({
      book: 42,
      chapter: 3,
      verse: 16,
    });
  });

  it('takes the next verse when the page starts on a chapter heading', () => {
    const doc = section();
    expect(refFromPosition('OEBPS/text/b43.xhtml', doc.getElementById('c4')!.firstChild)).toEqual({
      book: 42,
      chapter: 4,
      verse: 1,
    });
  });

  it('takes the first verse after the book title and rejects non-Bible sections', () => {
    const doc = section();
    expect(refFromPosition('text/b01.xhtml', doc.getElementById('h1'))).toEqual({
      book: 0,
      chapter: 3,
      verse: 15,
    });
    expect(refFromPosition('OEBPS/nav.xhtml', null)).toBeNull();
    expect(refFromPosition('OEBPS/text/b01.xhtml', null)).toEqual({
      book: 0,
      chapter: 1,
      verse: 1,
    });
  });

  it('builds hrefs that every translation shares', () => {
    expect(refToHref({ book: 42, chapter: 3, verse: 16 })).toBe('OEBPS/text/b43.xhtml#c3v16');
  });
});

describe('book tool registry', () => {
  it('gives the Bible tools to every bundled translation and to nothing else', () => {
    expect(
      getBookToolProvider({ identifier: 'urn:ai-ebook-reader:cuv-bible-1919-zh-hant' })?.id,
    ).toBe('bible');
    expect(getBookToolProvider({ title: 'World English Bible' })?.id).toBe('bible');
    expect(getBookToolProvider({ identifier: 'urn:isbn:123', title: 'Moby Dick' })).toBeNull();
    expect(findTranslationOf({ title: 'New International Version' })).toBeUndefined();
  });
});

describe('groupVerses', () => {
  const rows: [number, string, string, 0 | 1][] = [
    [1, '1', 'a', 1],
    [2, '2', 'b', 0],
    [3, '3', 'c', 1],
  ];
  it('keeps one verse per row in verse mode', () => {
    expect(groupVerses(rows, false).map((g) => g.length)).toEqual([1, 1, 1]);
  });
  it('joins verses until the next paragraph start in paragraph mode', () => {
    expect(groupVerses(rows, true).map((g) => g.map((r) => r[0]))).toEqual([[1, 2], [3]]);
  });
});

describe('bundled translation data', () => {
  const load = (id: string, code: string) =>
    JSON.parse(
      readFileSync(join(__dirname, '../../../../public/bible', id, `${code}.json`), 'utf8'),
    ) as BibleBookData;

  it.each([
    ['cuv', 66, 1189, 31034],
    ['web', 66, 1189, 31098],
    ['kjv', 66, 1189, 31102],
    ['asv', 66, 1189, 31102],
    ['bsb', 66, 1189, 31086],
    ['wlc', 39, 929, 23213],
    ['byz', 27, 260, 7953],
    ['sblgnt', 27, 260, 7927],
  ])('%s has its declared canon, chapter numbering, and clean verse rows', (id, books, chapters, verses) => {
    const translation = getTranslation(id)!;
    expect(BIBLE_TRANSLATIONS.filter((t) => t.available)).toContain(translation);
    const totals = { books: 0, chapters: 0, verses: 0 };
    const problems: string[] = [];
    for (const [index, code] of BIBLE_BOOK_CODES.entries()) {
      const count = chapterCount(index, translation);
      if (!count) continue;
      const book = load(id, code);
      expect(book.code).toBe(code);
      expect(book.chapters.map((chapter) => chapter.n)).toEqual(
        Array.from({ length: count }, (_, i) => i + 1),
      );
      totals.books++;
      totals.chapters += book.chapters.length;
      for (const chapter of book.chapters) {
        totals.verses += chapter.v.length;
        if (chapter.v[0]?.[3] !== 1) problems.push(`${code} ${chapter.n}: missing paragraph start`);
        let end = 0;
        for (const row of chapter.v) {
          const [n, label, text, paragraph] = row;
          if (
            n <= end ||
            !/^\d+(?:-\d+)?$/.test(label) ||
            verseEnd(row) < n ||
            !text.trim() ||
            /<[a-z/][^>]*>|&[a-z]+;|�|⸀|⸂|⸃|\bv \d+\b/i.test(text) ||
            (id === 'byz' && /\bOMIT\b/.test(text)) ||
            (paragraph !== 0 && paragraph !== 1)
          ) {
            problems.push(`${code} ${chapter.n}:${label}`);
          }
          end = verseEnd(row);
        }
      }
    }
    expect(problems).toEqual([]);
    expect(totals).toEqual({ books, chapters, verses });
  });
});

describe('stepChapter', () => {
  it('moves within a book and across book boundaries', () => {
    expect(stepChapter({ book: 0, chapter: 1 }, 1)).toEqual({ book: 0, chapter: 2 });
    expect(stepChapter({ book: 0, chapter: 50 }, 1)).toEqual({ book: 1, chapter: 1 });
    expect(stepChapter({ book: 1, chapter: 1 }, -1)).toEqual({ book: 0, chapter: 50 });
    expect(stepChapter({ book: 0, chapter: 1 }, -1)).toBeNull();
    expect(stepChapter({ book: 65, chapter: 22 }, 1)).toBeNull();
  });
});

it('includes KJV Matthew as Matthew after omitting non-canonical OSIS books', () => {
  const data = JSON.parse(
    readFileSync(join(__dirname, '../../../../public/bible/kjv/MAT.json'), 'utf8'),
  ) as BibleBookData;
  expect(data.chapters[0]?.v[0]?.[2]).toMatch(/generation of Jesus Christ/);
});

it('navigates Joel and Malachi using Hebrew chapter counts and stops at the edge of each Testament', () => {
  const wlc = getTranslation('wlc')!;
  const byz = getTranslation('byz')!;
  expect(stepChapter({ book: 28, chapter: 3 }, 1, wlc)).toEqual({ book: 28, chapter: 4 });
  expect(stepChapter({ book: 38, chapter: 3 }, 1, wlc)).toBeNull();
  expect(stepChapter({ book: 39, chapter: 1 }, -1, byz)).toBeNull();
});

it('maps moved chapters, shifted Psalm verses, blended verse numbers and uncertain splits', () => {
  expect(mapBibleVerse({ book: 28, chapter: 2, verse: 28 }, 'cuv', 'wlc')).toEqual([
    { book: 28, chapter: 3, verse: 1 },
  ]);
  expect(mapBibleVerse({ book: 38, chapter: 3, verse: 19 }, 'wlc', 'web')).toEqual([
    { book: 38, chapter: 4, verse: 1 },
  ]);
  expect(mapBibleVerse({ book: 18, chapter: 51, verse: 1 }, 'web', 'wlc')).toEqual([
    { book: 18, chapter: 51, verse: 3 },
  ]);
  expect(mapBibleVerse({ book: 3, chapter: 26, verse: 1 }, 'cuv', 'wlc')).toEqual([]);
  expect(mapBibleVerse({ book: 63, chapter: 1, verse: 15 }, 'cuv', 'kjv')).toEqual([
    { book: 63, chapter: 1, verse: 14 },
  ]);
  expect(mapBibleVerse({ book: 44, chapter: 16, verse: 25 }, 'cuv', 'web')).toEqual([
    { book: 44, chapter: 14, verse: 24 },
  ]);
});

it('shows one managed Bible without altering the library records or hiding a same-title import', () => {
  const bundledHash = (id: string) => {
    const bytes = readFileSync(join(__dirname, '../../../../public/bible', `${id}-bible.epub`));
    const hash = md5.create();
    for (const [start, end] of partialMD5Ranges(bytes.length))
      hash.update(bytes.subarray(start, end));
    return hash.hex();
  };
  const library = [
    {
      hash: bundledHash('cuv'),
      title: '和合本聖經',
      groupName: '聖經',
      progress: [10, 80],
    },
    { hash: bundledHash('web'), title: 'World English Bible', groupName: '聖經' },
    { hash: 'user-import', title: '和合本聖經', groupName: '聖經' },
  ] as Book[];
  const before = structuredClone(library);
  expect(visibleBibleLibrary(library, true, true)).toEqual([
    {
      ...library[0],
      title: 'Holy Bible',
      group: undefined,
      groupId: undefined,
      groupName: undefined,
    },
    library[2],
  ]);
  expect(library).toEqual(before);
  expect(visibleBibleLibrary(library, false, false)).toEqual(library);
});
