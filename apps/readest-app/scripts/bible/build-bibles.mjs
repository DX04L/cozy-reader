#!/usr/bin/env node
// Builds every bundled public-domain Bible translation from its source into
//   1. the normalised translation format (src/services/bible/types.ts),
//      written per book to public/bible/<id>/<BOOK>.json for the compare pane;
//   2. an EPUB 3 with one file per book, chapter anchors #c<ch> and verse
//      anchors #c<ch>v<v>, so every translation shares the same hrefs;
//   3. for 和合本, the reading-plan template (src/data/readingPlans/cuv-bible.json).
//
// Sources (all Public Domain):
//   cuv  scrollmapper/bible_databases formats/json/ChiUn.json (SWORD ChiUn, 1919 和合本)
//   web  seven1m/open-bibles eng-web.usfx.xml (World English Bible, eBible.org USFX)
// 和合本 has no paragraph marks in any public-domain source we found, so its
// paragraph mode borrows the WEB paragraph starts by verse reference (both use
// the KJV versification). That is layout only; no WEB text is copied.
//
// Further public-domain / CC BY translations are built to per-book JSON here;
// build-epubs.mjs then packages that JSON as EPUBs:
//   kjv  seven1m/open-bibles eng-kjv.osis.xml (King James Version, 1769)
//   asv  seven1m/open-bibles eng-asv.zefania.xml (American Standard Version, 1901)
//   bsb  seven1m/open-bibles eng-bsb.usfx.xml (Berean Standard Bible, Public Domain)
//   wlc  scrollmapper/bible_databases WLC.json (Westminster Leningrad Codex, Old Testament)
//   byz  scrollmapper/bible_databases sources/grc/Byz/Byz-osis.json (Byzantine Textform 2013, CC BY-NC-SA 4.0)
//   sblgnt  LogosBible/SBLGNT data/sblgnt/text/*.txt (CC BY 4.0, text only, no apparatus)
//
// Usage:
//   node scripts/bible/build-bibles.mjs --chiun ChiUn.json --web eng-web.usfx.xml \
//     [--kjv f --asv f --bsb f --wlc f --byz f --sblgnt dir] \
//     --cover public/bible/bible-cover.jpg --out public/bible --plan src/data/readingPlans/cuv-bible.json
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HEBREW_RANGES } from '../../src/services/bible/hebrewVersification.ts';
import { BOOKS, EPUBS, label, writeEpub } from './epub.mjs';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, all) => {
    if (cur.startsWith('--')) acc.push([cur.slice(2), all[i + 1]]);
    return acc;
  }, []),
);
for (const k of ['chiun', 'web', 'out', 'plan']) {
  if (!args[k]) {
    console.error('usage: build-bibles.mjs --chiun <ChiUn.json> --web <eng-web.usfx.xml> --out <dir> --plan <plan.json> [--cover <jpg>]');
    process.exit(1);
  }
}

const CODES = new Set(BOOKS.map((b) => b[0]));
const OSIS_BOOKS = new Map(
  ('Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps ' +
    'Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal ' +
    'Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm ' +
    'Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev').split(' ').map((name, i) => [name, BOOKS[i][0]]),
);

// ---------- Sources -> normalised translation ----------
// Translation: { id, books: [{ code, chapters: [{ n, d?, verses: [{ n, last, text, p }] }] }] }

function parseChiUn(file) {
  // The source is word-segmented with spaces. Keep the traditional honorific
  // space before 神 (as a full-width space) and drop the rest.
  const clean = (t) => t.replace(/\s+(?=神)/g, '\u3000').replace(/[ \t]+/g, '').trim();
  const data = JSON.parse(readFileSync(file, 'utf8'));
  if (data.books.length !== 66) throw new Error(`ChiUn: expected 66 books, got ${data.books.length}`);
  return data.books.map((book, bi) => ({
    code: BOOKS[bi][0],
    chapters: book.chapters.map((ch) => {
      const verses = [];
      const src = ch.verses;
      for (let i = 0; i < src.length; i++) {
        const v = src[i];
        if (v.text.trim() === 'a') continue; // merged into the previous verse
        let last = v.verse;
        while (i + 1 + (last - v.verse) < src.length && src[i + 1 + (last - v.verse)].text.trim() === 'a') last++;
        verses.push({ n: v.verse, last, text: clean(v.text), p: false });
      }
      return { n: ch.chapter, verses };
    }),
  }));
}

function parseUsfx(file) {
  const xml = readFileSync(file, 'utf8');
  const books = [];
  let book = null;
  let chapter = null;
  let verse = null;
  let skip = 0; // inside footnotes / cross references
  let inTitle = false; // <d> psalm title
  let paraPending = false;
  const HEADING = new Set(['mt', 'mt1', 'mt2', 'mt3', 'mte', 'ms', 'ms1', 'mr', 's', 's1', 's2', 'r', 'sp', 'cl', 'd', 'is', 'ip', 'ili', 'imt', 'nb']);
  const re = /<(\/?)([a-zA-Z]+)\b([^>]*?)(\/?)>|([^<]+)/g;
  const norm = (s) => s.replace(/\s+/g, ' ').trim();
  const closeVerse = () => {
    if (verse) verse.text = norm(verse.text);
    verse = null;
  };
  let m;
  while ((m = re.exec(xml))) {
    const [, close, tag, attrs, selfClose, text] = m;
    if (text !== undefined) {
      if (skip) continue;
      const t = text.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
      if (verse) verse.text += t;
      else if (inTitle && chapter) chapter.d = (chapter.d ?? '') + t;
      continue;
    }
    const attr = (name) => (attrs.match(new RegExp(`${name}="([^"]*)"`)) || [])[1];
    if (tag === 'book') {
      if (close) {
        closeVerse();
        book = null;
        chapter = null;
      } else {
        const id = attr('id');
        book = CODES.has(id) ? { code: id, chapters: [] } : null;
        if (book) books.push(book);
      }
      continue;
    }
    if (!book) continue;
    if (tag === 'f' || tag === 'x') {
      if (selfClose) continue;
      skip += close ? -1 : 1;
      continue;
    }
    if (skip) continue;
    switch (tag) {
      case 'c':
        closeVerse();
        chapter = { n: Number(attr('id')), verses: [] };
        book.chapters.push(chapter);
        paraPending = true;
        break;
      case 'v': {
        closeVerse();
        const [a, b] = attr('id').split('-').map(Number);
        verse = { n: a, last: b || a, text: '', p: paraPending };
        paraPending = false;
        chapter.verses.push(verse);
        break;
      }
      case 've':
        closeVerse();
        break;
      case 'd':
        inTitle = !close && !selfClose;
        if (!close && chapter) chapter.d = '';
        break;
      case 'p':
        if (!close && !HEADING.has(attr('sfm') ?? 'p')) paraPending = true;
        break;
      case 'q':
      case 'b':
        if (!close) paraPending = true;
        break;
      default:
        break;
    }
  }
  for (const b of books) for (const c of b.chapters) if (c.d) c.d = norm(c.d);
  if (books.length !== 66) throw new Error(`USFX: expected 66 books, got ${books.length}`);
  return books;
}

const decode = (t) =>
  t
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
const squash = (t) => decode(t.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();

function byzantineVerses(text, n, code, chapter) {
  const main = squash(text.replace(/<seg subType="x-2"[^>]*>[\s\S]*?<\/seg>/g, ''))
    .replace(/\bOMIT:.*?\bOMIT\b/g, '').trim();
  // The source puts these distinct verses in the previous record.
  if (code === 'JHN' && chapter === 8 && n === 9) return main.split(/\s+v 10\s+/);
  if (code === 'ROM' && chapter === 14 && n === 23) return main.split(/\s+\(16:2[5-7]\)\s+/);
  return [main];
}

/** OSIS (KJV): verses between <verse sID/> and <verse eID/>, books in canonical order. */
function parseOsis(file) {
  const xml = readFileSync(file, 'utf8');
  const books = [];
  const byCode = new Map();
  const re = /<verse osisID="([^"]+)"[^>]*sID="[^"]*"[^>]*\/>([\s\S]*?)<verse eID="[^"]*"\s*\/>/g;
  let m;
  let lastEnd = 0;
  while ((m = re.exec(xml))) {
    const [book, ch, v] = m[1].split('.');
    const code = OSIS_BOOKS.get(book);
    if (!code) continue;
    let b = byCode.get(code);
    if (!b) {
      b = { code, chapters: [] };
      byCode.set(code, b);
      books.push(b);
    }
    let c = b.chapters.find((x) => x.n === Number(ch));
    if (!c) b.chapters.push((c = { n: Number(ch), verses: [] }));
    // A <p> opened since the last verse ends makes this verse a paragraph start.
    const gap = xml.slice(lastEnd, m.index);
    c.verses.push({ n: Number(v), last: Number(v), text: squash(m[2]), p: /<p[\s>]/.test(gap) });
    lastEnd = m.index + m[0].length;
  }
  if (books.length !== 66) throw new Error(`OSIS: expected 66 books, got ${books.length}`);
  return books;
}

/** Zefania XML (ASV). */
function parseZefania(file) {
  const xml = readFileSync(file, 'utf8');
  const books = [];
  const re = /<BIBLEBOOK bnumber="(\d+)"[^>]*>|<CHAPTER cnumber="(\d+)"[^>]*>|<VERS vnumber="(\d+)"[^>]*>([\s\S]*?)<\/VERS>/g;
  let m;
  let book = null;
  let chapter = null;
  while ((m = re.exec(xml))) {
    if (m[1]) {
      book = { code: BOOKS[Number(m[1]) - 1][0], chapters: [] };
      books.push(book);
    } else if (m[2]) {
      chapter = { n: Number(m[2]), verses: [] };
      book.chapters.push(chapter);
    } else {
      chapter.verses.push({ n: Number(m[3]), last: Number(m[3]), text: squash(m[4]), p: false });
    }
  }
  if (books.length !== 66) throw new Error(`Zefania: expected 66 books, got ${books.length}`);
  return books;
}

/** scrollmapper JSON, books matched by name -> code (names differ from ours). */
const SCROLLMAPPER_NAMES = {
  'I Samuel': '1SA', 'II Samuel': '2SA', 'I Kings': '1KI', 'II Kings': '2KI', 'I Chronicles': '1CH',
  'II Chronicles': '2CH', 'Song of Solomon': 'SNG', 'Ezekiel': 'EZK', 'Joel': 'JOL', 'Revelation of John': 'REV',
  'Revelation': 'REV', 'Psalms': 'PSA', 'Philippians': 'PHP', 'Philemon': 'PHM', 'Mark': 'MRK',
  'John': 'JHN', 'I John': '1JN', 'II John': '2JN', 'III John': '3JN', 'Jude': 'JUD', 'James': 'JAS',
  'I Peter': '1PE', 'II Peter': '2PE', 'I Corinthians': '1CO', 'II Corinthians': '2CO',
  'I Thessalonians': '1TH', 'II Thessalonians': '2TH', 'I Timothy': '1TI', 'II Timothy': '2TI',
  'Obadiah': 'OBA', 'Nahum': 'NAM', 'Zephaniah': 'ZEP', 'Zechariah': 'ZEC', 'Malachi': 'MAL',
  'Habakkuk': 'HAB', 'Haggai': 'HAG', 'Jonah': 'JON', 'Micah': 'MIC', 'Amos': 'AMO', 'Hosea': 'HOS',
};
function parseScrollmapper(file, { byzantine = false } = {}) {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  const byEnglish = new Map(BOOKS.map((b) => [b[2], b[0]]));
  const books = [];
  for (const book of data.books) {
    const code = SCROLLMAPPER_NAMES[book.name] ?? byEnglish.get(book.name);
    if (!code) throw new Error(`${file}: unknown book name ${book.name}`);
    const chapters = book.chapters.map((ch) => ({
      n: ch.chapter,
      verses: ch.verses
        .filter((v) => v.text.trim() !== '')
        .flatMap((v) => {
          const texts = byzantine
            ? byzantineVerses(v.text, v.verse, code, ch.chapter)
            : [v.text.replace(/\s+/g, ' ').trim()];
          return texts.map((text, i) => ({ n: v.verse + i, last: v.verse + i, text, p: false }));
        }),
    }));
    if (byzantine && chapters.every((c) => c.verses.length === 0)) continue;
    books.push({ code, chapters: chapters.filter((c) => c.verses.length > 0) });
  }
  const order = (b) => BOOKS.findIndex((x) => x[0] === b.code);
  return books.sort((a, b) => order(a) - order(b));
}

/** SBLGNT text files: "John 1:1<TAB>text" per verse, one file per book. */
const SBLGNT_FILES = {
  MAT: 'Matt', MRK: 'Mark', LUK: 'Luke', JHN: 'John', ACT: 'Acts', ROM: 'Rom', '1CO': '1Cor', '2CO': '2Cor',
  GAL: 'Gal', EPH: 'Eph', PHP: 'Phil', COL: 'Col', '1TH': '1Thess', '2TH': '2Thess', '1TI': '1Tim',
  '2TI': '2Tim', TIT: 'Titus', PHM: 'Phlm', HEB: 'Heb', JAS: 'Jas', '1PE': '1Pet', '2PE': '2Pet',
  '1JN': '1John', '2JN': '2John', '3JN': '3John', JUD: 'Jude', REV: 'Rev',
};
function parseSblgnt(dir) {
  const books = [];
  for (const [code, file] of Object.entries(SBLGNT_FILES)) {
    const chapters = [];
    for (const line of readFileSync(join(dir, `${file}.txt`), 'utf8').split('\n')) {
      const m = line.match(/^.+? (\d+):(\d+)\t(.*)$/);
      if (!m) continue; // the title line
      let c = chapters.find((x) => x.n === Number(m[1]));
      if (!c) chapters.push((c = { n: Number(m[1]), verses: [] }));
      c.verses.push({ n: Number(m[2]), last: Number(m[2]), text: m[3].replace(/[⸀⸁⸂⸃⸄⸅⸆⸇⸉⸊⸋]/g, '').replace(/\s+/g, ' ').trim(), p: false });
    }
    books.push({ code, chapters });
  }
  return books;
}

/** Copy paragraph starts by mapped references, leaving the text intact. */
function borrowParagraphs(to, from, hebrew = false) {
  const starts = new Set();
  for (const book of from) {
    for (const chapter of book.chapters) {
      for (const verse of chapter.verses) {
        if (!verse.p) continue;
        for (let n = verse.n; n <= verse.last; n++) {
          const ranges = hebrew ? HEBREW_RANGES.filter(([code, from, start, end]) =>
            code === book.code && from === chapter.n && start <= n && n <= end,
          ) : [];
          if (ranges.length) {
            for (const [, , start, , toChapter, targetStart] of ranges) {
              starts.add(`${book.code}.${toChapter}.${targetStart + n - start}`);
            }
          } else {
            const moved = hebrew && HEBREW_RANGES.some(([code, , start, end, toChapter, targetStart]) =>
              code === book.code && toChapter === chapter.n &&
              targetStart <= n && n <= targetStart + end - start,
            );
            if (!moved) starts.add(`${book.code}.${chapter.n}.${n}`);
          }
        }
      }
    }
  }
  for (const b of to)
    for (const c of b.chapters)
      c.verses.forEach((v, i) => {
        v.p = i === 0 || starts.has(`${b.code}.${c.n}.${v.n}`);
      });
}

// ---------- Normalised translation -> outputs ----------

/** public/bible/<id>/<BOOK>.json: { code, name, chapters: [{ n, d?, v: [[n, label, text, paragraphStart]] }] } */
function writeBookJson(t, books, outDir) {
  const dir = join(outDir, t.id);
  mkdirSync(dir, { recursive: true });
  for (const book of books) {
    const meta = BOOKS.find((b) => b[0] === book.code);
    const json = {
      code: book.code,
      name: t.bookName(meta),
      chapters: book.chapters.map((c) => ({
        n: c.n,
        ...(c.d ? { d: c.d } : {}),
        v: c.verses
          .filter((v) => v.text)
          .map((v, i) => [v.n, label(v), v.text, i === 0 || v.p ? 1 : 0]),
      })),
    };
    writeFileSync(join(dir, `${book.code}.json`), JSON.stringify(json));
  }
}

function writePlan(books, file) {
  const plan = { id: 'cuv-bible', title: '和合本聖經', version: 1, books: [] };
  books.forEach((book, bi) => {
    const [code, name] = BOOKS[bi];
    plan.books.push({
      code,
      name,
      href: `text/b${String(bi + 1).padStart(2, '0')}.xhtml`,
      unit: code === 'PSA' ? '篇' : '章',
      weights: book.chapters.map((c) => c.verses.reduce((s, v) => s + v.text.length, 0)),
    });
  });
  writeFileSync(file, `${JSON.stringify(plan, null, 2)}\n`);
}

const cuv = parseChiUn(args.chiun);
const web = parseUsfx(args.web);
web.forEach((b, i) => {
  if (b.code !== BOOKS[i][0]) throw new Error(`WEB book order: ${b.code} at ${i}`);
});
borrowParagraphs(cuv, web);
const chapters = cuv.reduce((s, b) => s + b.chapters.length, 0);
if (chapters !== 1189) throw new Error(`expected 1189 chapters, got ${chapters}`);

const sources = { cuv, web };
for (const t of EPUBS.filter((e) => sources[e.id])) {
  writeEpub(t, sources[t.id], args.out, args.cover);
  writeBookJson(t, sources[t.id], args.out);
}

// Translations packaged from their JSON by build-epubs.mjs. English names for the originals and English versions.
const english = { bookName: (b) => b[2] };
const extra = [
  ['kjv', args.kjv, () => parseOsis(args.kjv), true],
  ['asv', args.asv, () => parseZefania(args.asv), true],
  ['bsb', args.bsb, () => parseUsfx(args.bsb), false],
  ['wlc', args.wlc, () => parseScrollmapper(args.wlc), true],
  ['byz', args.byz, () => parseScrollmapper(args.byz, { byzantine: true }), true],
  ['sblgnt', args.sblgnt, () => parseSblgnt(args.sblgnt), true],
];
for (const [id, src, parse, borrow] of extra) {
  if (!src) continue;
  const books = parse();
  if (borrow) borrowParagraphs(books, web, id === 'wlc');
  for (const book of books) for (const chapter of book.chapters) chapter.verses[0].p = true;
  sources[id] = books;
  writeBookJson({ id, ...english }, books, args.out);
}

for (const [id, books] of Object.entries(sources)) {
  const verses = books.reduce((s, b) => s + b.chapters.reduce((x, c) => x + c.verses.length, 0), 0);
  const paras = books.reduce((s, b) => s + b.chapters.reduce((x, c) => x + c.verses.filter((v) => v.p).length, 0), 0);
  console.log(`${id}: books=${books.length} chapters=${books.reduce((s, b) => s + b.chapters.length, 0)} verses=${verses} paragraphs=${paras}`);
}
writePlan(cuv, args.plan);
