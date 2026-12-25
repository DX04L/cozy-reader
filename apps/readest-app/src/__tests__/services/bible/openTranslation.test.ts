import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLibraryStore } from '@/store/libraryStore';
import { ensureTranslationBook, prepareTranslation } from '@/services/bible/openTranslation';
import { readTranslationId, takeFormerPosition } from '@/services/bible/biblePosition';
import { CUV_WITHOUT_VERSES } from '@/services/bible/libraryBible';
import { getTranslation } from '@/services/bible/translations';
import type { EnvConfigType } from '@/services/environment';
import type { Book, BookConfig } from '@/types/book';

const kjv = getTranslation('kjv')!;
const configs = new Map<string, Partial<BookConfig>>();
const appService = {
  isBookAvailable: vi.fn(async () => true),
  importBook: vi.fn(async (file: File) => ({ hash: `imported-${file.name}` }) as Book),
  saveLibraryBooks: vi.fn(async () => {}),
  loadBookConfig: vi.fn(async (book: Book) => ({ ...configs.get(book.hash) })),
  saveBookConfig: vi.fn(async (book: Book, config: BookConfig) => {
    configs.set(book.hash, config);
  }),
};
const envConfig = { getAppService: async () => appService } as unknown as EnvConfigType;
const setLibrary = (books: Partial<Book>[]) =>
  useLibraryStore.getState().setLibrary(books as Book[]);

beforeEach(() => {
  localStorage.clear();
  configs.clear();
  vi.clearAllMocks();
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async () => new Response(readFileSync(join(__dirname, '../../../../public/bible/NOTICE.md'))),
    ),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe('ensureTranslationBook', () => {
  it('imports a translation once and keeps the rest of the library', async () => {
    setLibrary([{ hash: 'novel' }]);
    const [a, b] = await Promise.all([
      ensureTranslationBook(envConfig, 'kjv'),
      ensureTranslationBook(envConfig, 'kjv'),
    ]);
    expect(a).toBe(b);
    expect(appService.importBook).toHaveBeenCalledTimes(1);
    expect(useLibraryStore.getState().library.map((book) => book.hash)).toEqual([
      'novel',
      'imported-kjv-bible.epub',
    ]);
  });

  it('reuses a copy in the library, including a CUV from before verse anchors', async () => {
    setLibrary([{ hash: kjv.fileHash }, { hash: CUV_WITHOUT_VERSES }]);
    expect((await ensureTranslationBook(envConfig, 'kjv')).hash).toBe(kjv.fileHash);
    expect((await ensureTranslationBook(envConfig, 'cuv')).hash).toBe(CUV_WITHOUT_VERSES);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('adds a deleted translation again', async () => {
    setLibrary([{ hash: kjv.fileHash, deletedAt: 1 }]);
    await ensureTranslationBook(envConfig, 'kjv');
    expect(appService.importBook).toHaveBeenCalledTimes(1);
  });
});

describe('prepareTranslation', () => {
  it('moves only the reading position and keeps the notes', async () => {
    setLibrary([{ hash: kjv.fileHash }]);
    const booknotes = [{ id: 'note' }] as BookConfig['booknotes'];
    configs.set(kjv.fileHash!, { location: 'epubcfi(/6/4)', booknotes });
    await prepareTranslation(envConfig, 'kjv', { book: 42, chapter: 3, verse: 16 });
    expect(configs.get(kjv.fileHash!)).toEqual({
      location: 'OEBPS/text/b43.xhtml#c3v16',
      booknotes,
    });
    expect(readTranslationId()).toBe('kjv');
  });

  it('leaves the saved position alone without a reference, and the choice on failure', async () => {
    setLibrary([{ hash: kjv.fileHash }]);
    await prepareTranslation(envConfig, 'kjv', null);
    expect(appService.saveBookConfig).not.toHaveBeenCalled();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('', { status: 503 })),
    );
    await expect(prepareTranslation(envConfig, 'asv', null)).rejects.toThrow('503');
    expect(readTranslationId()).toBe('kjv');
  });
});

it('takes the former Bible view position once', () => {
  localStorage.setItem('cozy.bible.position', '{"book":42,"chapter":3}');
  expect(takeFormerPosition()).toEqual({ book: 42, chapter: 3 });
  expect(takeFormerPosition()).toBeNull();
});
