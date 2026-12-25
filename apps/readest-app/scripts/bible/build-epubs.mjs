#!/usr/bin/env node
// Packages the per-book JSON in public/bible/<id> as public/bible/<id>-bible.epub.
//
// cuv and web are skipped unless named: their published EPUBs are the books
// readers already have annotations in, and a new file would be a new book.
//
// Usage: node scripts/bible/build-epubs.mjs [--out <dir>] [id...]
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOOKS, EPUBS, writeEpub } from './epub.mjs';

const data = join(dirname(fileURLToPath(import.meta.url)), '../../public/bible');
const ids = process.argv.slice(2);
const at = ids.indexOf('--out');
const out = at < 0 ? data : ids.splice(at, 2)[1];
const published = ['cuv', 'web'];

for (const t of EPUBS) {
  if (ids.length ? !ids.includes(t.id) : published.includes(t.id)) continue;
  const books = BOOKS.map(([code]) => join(data, t.id, `${code}.json`))
    .filter((file) => existsSync(file))
    .map((file) => {
      const book = JSON.parse(readFileSync(file, 'utf8'));
      return {
        code: book.code,
        chapters: book.chapters.map((c) => ({
          n: c.n,
          d: c.d,
          verses: c.v.map(([n, label, text, p]) => ({
            n,
            last: Number(label.split('-')[1] ?? n),
            text,
            p: p === 1,
          })),
        })),
      };
    });
  writeEpub(t, books, out, join(data, 'bible-cover.jpg'));
  console.log(`${t.epubName}: ${books.length} books`);
}
