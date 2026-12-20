import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BIBLE_BOOK_CODES,
  BIBLE_TRANSLATIONS,
  findTranslationOf,
  refFromPosition,
  refToHref,
  type BibleBookData,
} from '@/services/bible/translations';
import { getBookToolProvider } from '@/app/reader/components/bookTools/registry';
import '@/app/reader/components/bookTools/providers';
import { groupVerses } from '@/app/reader/components/bookTools/bible/BibleComparePane';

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

  it.each(
    BIBLE_TRANSLATIONS.filter((t) => t.available).map((t) => t.id),
  )('%s has all 66 books and 1189 chapters with paragraph marks', (id) => {
    let chapters = 0;
    for (const code of BIBLE_BOOK_CODES) {
      const book = load(id, code);
      expect(book.code).toBe(code);
      chapters += book.chapters.length;
      for (const c of book.chapters) expect(c.v[0]![3]).toBe(1);
    }
    expect(chapters).toBe(1189);
    const john3 = load(id, 'JHN').chapters.find((c) => c.n === 3)!;
    expect(john3.v.find((v) => v[0] === 16)?.[2]).toMatch(
      id === 'cuv' ? /神愛世人/ : /God so loved the world/,
    );
  });
});

describe('stepChapter', () => {
  it('moves within a book and across book boundaries', async () => {
    const { stepChapter } = await import('@/services/bible/translations');
    expect(stepChapter({ book: 0, chapter: 1 }, 1)).toEqual({ book: 0, chapter: 2 });
    expect(stepChapter({ book: 0, chapter: 50 }, 1)).toEqual({ book: 1, chapter: 1 });
    expect(stepChapter({ book: 1, chapter: 1 }, -1)).toEqual({ book: 0, chapter: 50 });
    expect(stepChapter({ book: 0, chapter: 1 }, -1)).toBeNull();
    expect(stepChapter({ book: 65, chapter: 22 }, 1)).toBeNull();
  });
});
