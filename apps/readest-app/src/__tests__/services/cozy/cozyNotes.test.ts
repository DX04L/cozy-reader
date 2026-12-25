import { BlobReader, TextWriter, ZipReader } from '@zip.js/zip.js';
import { expect, test, vi } from 'vitest';
import {
  notesDocument,
  readableNotes,
  renderNotesHtml,
} from '@/services/sync/providers/cozy/cozyNotes';
import { renderNotesDocx } from '@/services/sync/providers/cozy/notesDocx';

vi.mock('@/i18n/i18n', () => ({ default: { t: (key: string) => key, language: 'zh-TW' } }));
vi.mock('@/store/libraryStore', () => ({ useLibraryStore: {} }));

const note = (id: string, extra: object) => ({
  id,
  type: 'annotation',
  cfi: 'epubcfi(/6/4!/4/2)',
  note: '',
  createdAt: 1,
  updatedAt: 1,
  ...extra,
});
const config = (booknotes: object[]) => JSON.stringify({ schemaVersion: 1, booknotes });

test('lists highlights and notes in reading order, without bookmarks and deleted notes', () => {
  const notes = readableNotes(
    config([
      note('late', { text: 'later', cfi: 'epubcfi(/6/8!/4/2)' }),
      note('early', { text: 'earlier' }),
      note('bookmark', { type: 'bookmark' }),
      note('gone', { text: 'gone', deletedAt: 5 }),
    ]),
  );
  expect(notes.map(({ id }) => id)).toEqual(['early', 'late']);
  expect(readableNotes(null)).toEqual([]);
});

test('text from the book and the reader cannot add markup to the document', () => {
  const [entry] = readableNotes(
    config([note('a', { text: '<img src=x onerror=1>', note: 'a & b\nc' })]),
  );
  const html = renderNotesHtml(
    notesDocument({ hash: 'h1', title: '<b>T</b>', author: '' }, [entry!], 'https://cozy.example'),
  );
  expect(html).not.toContain('<img');
  expect(html).toContain('&lt;b&gt;T&lt;/b&gt;');
  expect(html).toContain('a &amp; b<br>c');
  expect(html).toContain('https://cozy.example/reader/h1?cfi=epubcfi');
});

test('the Word document holds well-formed XML with the notes and their links', async () => {
  const notes = readableNotes(
    config([note('a', { text: 'x < y\u0001 & "z"', note: '第一行\n第二行' })]),
  );
  const document = notesDocument({ hash: 'h1', title: 'T & <T>', author: 'A' }, notes, 'https://c');
  const zip = new ZipReader(new BlobReader(new Blob([await renderNotesDocx(document)])));
  const parts = new Map<string, Document>();
  for (const entry of await zip.getEntries()) {
    if (entry.directory) continue;
    const text = await entry.getData(new TextWriter());
    const parsed = new DOMParser().parseFromString(text, 'application/xml');
    expect(parsed.querySelector('parsererror')).toBeNull();
    parts.set(entry.filename, parsed);
  }
  const text = parts.get('word/document.xml')!.documentElement.textContent!;
  expect(text).toContain('T & <T>');
  expect(text).toContain('x < y & "z"');
  expect(text).toContain('第一行第二行');
  const links = parts.get('word/_rels/document.xml.rels')!.documentElement.firstElementChild!;
  expect(links.getAttribute('Target')).toMatch(/^https:\/\/c\/reader\/h1\?cfi=epubcfi/);
});
