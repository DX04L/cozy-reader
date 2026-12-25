import { expect, test, vi } from 'vitest';
import { readableNotes, renderNotesDocument } from '@/services/sync/providers/cozy/cozyNotes';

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
  const html = renderNotesDocument(
    { hash: 'h1', title: '<b>T</b>', author: '' },
    [entry!],
    'https://cozy.example',
  );
  expect(html).not.toContain('<img');
  expect(html).toContain('&lt;b&gt;T&lt;/b&gt;');
  expect(html).toContain('a &amp; b<br>c');
  expect(html).toContain('https://cozy.example/reader/h1?cfi=epubcfi');
});
