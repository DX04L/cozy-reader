import { HEBREW_RANGES } from './hebrewVersification';
import { BIBLE_BOOK_CODES, type VerseRef } from './translations';

type ChapterVerse = Pick<VerseRef, 'chapter' | 'verse'>;
const key = (code: string, chapter: number, verse: number) => `${code}:${chapter}:${verse}`;
const toHebrew = new Map<string, ChapterVerse[]>();
const fromHebrew = new Map<string, ChapterVerse[]>();

const add = (map: Map<string, ChapterVerse[]>, id: string, ref: ChapterVerse) => {
  const existing = map.get(id);
  if (existing) existing.push(ref);
  else map.set(id, [ref]);
};

for (const [code, chapter, start, end, hebrewChapter, hebrewStart] of HEBREW_RANGES) {
  for (let verse = start; verse <= end; verse++) {
    const hebrewVerse = hebrewStart + verse - start;
    add(toHebrew, key(code, chapter, verse), { chapter: hebrewChapter, verse: hebrewVerse });
    add(fromHebrew, key(code, hebrewChapter, hebrewVerse), { chapter, verse });
  }
}

// These split verses aren't specified as whole-verse mappings by SIL.
const uncertain = new Set([
  'NUM:25:19',
  'NUM:26:1',
  '1KI:18:33',
  '1KI:18:34',
  '1CH:12:4',
  '1KI:22:43',
]);

const mapHebrew = (ref: VerseRef, from: string, to: string): VerseRef[] => {
  const { book, chapter, verse } = ref;
  const code = BIBLE_BOOK_CODES[book];
  if (!code) return [];
  if ((from === 'wlc') === (to === 'wlc')) return [ref];
  const id = key(code, chapter, verse);
  if (uncertain.has(id)) return [];
  const forward = to === 'wlc' ? toHebrew : fromHebrew;
  const backward = to === 'wlc' ? fromHebrew : toHebrew;
  const moved = forward.get(id);
  if (moved) return moved.map((r) => ({ book, ...r }));
  // A destination taken by a different source address cannot also be an identity mapping.
  return backward.has(id) ? [] : [ref];
};

// Addresses below are checked against the bundled editions. Each group
// describes one passage as it is numbered in the listed translations.
const englishAliases: {
  code: string;
  standard: number[][];
  editions: Record<string, number[][]>;
}[] = [
  {
    code: '3JN',
    standard: [[1, 14]],
    editions: {
      cuv: [
        [1, 14],
        [1, 15],
      ],
      sblgnt: [
        [1, 14],
        [1, 15],
      ],
    },
  },
  {
    code: '2CO',
    standard: [
      [13, 12],
      [13, 13],
    ],
    editions: { sblgnt: [[13, 12]] },
  },
  { code: '2CO', standard: [[13, 14]], editions: { sblgnt: [[13, 13]] } },
  {
    code: 'ACT',
    standard: [
      [19, 40],
      [19, 41],
    ],
    editions: { sblgnt: [[19, 40]] },
  },
  {
    code: 'ROM',
    standard: [[16, 23]],
    editions: {
      cuv: [
        [16, 23],
        [16, 24],
      ],
    },
  },
  { code: 'ROM', standard: [[16, 24]], editions: { cuv: [] } },
  ...[25, 26, 27].map((verse) => ({
    code: 'ROM',
    standard: [[16, verse]],
    editions: { web: [[14, verse - 1]], byz: [[14, verse - 1]] },
  })),
  {
    code: 'REV',
    standard: [[13, 1]],
    editions: {
      cuv: [
        [12, 18],
        [13, 1],
      ],
      sblgnt: [
        [12, 18],
        [13, 1],
      ],
    },
  },
];

export const mapBibleVerse = (ref: VerseRef, from: string, to: string): VerseRef[] => {
  if (from === to) return [ref];
  if (from === 'wlc' || to === 'wlc') return mapHebrew(ref, from, to);
  const { book, chapter, verse } = ref;
  const code = BIBLE_BOOK_CODES[book];
  for (const alias of englishAliases) {
    if (alias.code !== code) continue;
    const source = alias.editions[from] ?? alias.standard;
    const target = alias.editions[to] ?? alias.standard;
    if (source.some(([c, v]) => c === chapter && v === verse)) {
      if (JSON.stringify(source) === JSON.stringify(target)) return [ref];
      return target.map(([c, v]) => ({ book, chapter: c!, verse: v! }));
    }
  }
  return [ref];
};
