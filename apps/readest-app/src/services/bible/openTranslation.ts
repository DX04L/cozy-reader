import type { Book } from '@/types/book';
import type { EnvConfigType } from '@/services/environment';
import { useLibraryStore } from '@/store/libraryStore';
import { useSettingsStore } from '@/store/settingsStore';
import { BIBLE_VERSION, BIBLE_VERSION_KEY } from '@/services/readingPlan/templates';
import { md5Fingerprint } from '@/utils/md5';
import { CUV_WITHOUT_VERSES, isBundledCuvFile, legacyShelf } from './libraryBible';
import { getTranslation, refToHref, type VerseRef } from './translations';
import { saveTranslationId } from './biblePosition';

const findCopy = (library: Book[], id: string) => {
  const hash = getTranslation(id)?.fileHash;
  const books = library.filter((book) => !book.deletedAt);
  return (
    books.find((book) => book.hash === hash) ??
    // A reader of the first CUV EPUB keeps that book, with its notes.
    (id === 'cuv' ? books.find(isBundledCuvFile) : undefined)
  );
};

const importTranslation = async (envConfig: EnvConfigType, id: string): Promise<Book> => {
  const translation = getTranslation(id);
  if (!translation?.epubUrl) throw new Error(`No EPUB for ${id}`);
  const appService = await envConfig.getAppService();
  const existing = findCopy(useLibraryStore.getState().library, id);
  if (existing && (await appService.isBookAvailable(existing))) return existing;

  const url = `${translation.epubUrl}?v=${translation.fileHash}`;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  const file = new File([await res.blob()], `${id}-bible.epub`, { type: 'application/epub+zip' });
  const { library, updateBooks } = useLibraryStore.getState();
  const book = await appService.importBook(file, [...library]);
  if (!book) throw new Error(`Failed to import ${url}`);
  if (id === 'web') {
    // The shelf and marker by which the library tells this copy from the
    // user's own import of the same file.
    book.groupName = legacyShelf;
    book.groupId = md5Fingerprint(legacyShelf);
    localStorage.setItem(`${BIBLE_VERSION_KEY}.web`, String(BIBLE_VERSION));
  }
  if (id === 'cuv') localStorage.setItem(BIBLE_VERSION_KEY, String(BIBLE_VERSION));
  await updateBooks(envConfig, [book]);
  return book;
};

const pending = new Map<string, Promise<Book>>();

/** The library book of a translation, added on first use. The library must be loaded. */
export const ensureTranslationBook = (envConfig: EnvConfigType, id: string): Promise<Book> => {
  let book = pending.get(id);
  if (!book) {
    book = importTranslation(envConfig, id).finally(() => pending.delete(id));
    pending.set(id, book);
  }
  return book;
};

/** Where a reference is in a translation's EPUB. */
export const hrefInBook = (ref: VerseRef, book?: Book) =>
  ref.verse && book?.hash !== CUV_WITHOUT_VERSES
    ? refToHref(ref)
    : refToHref(ref).replace(/v\d+$/, '');

/**
 * Makes a translation the one the Bible card opens and, given a reference,
 * moves its reading position there. The position is saved as an href, which
 * the reader resolves and replaces with a CFI on the first page shown.
 */
export const prepareTranslation = async (
  envConfig: EnvConfigType,
  id: string,
  ref: VerseRef | null,
): Promise<Book> => {
  const book = await ensureTranslationBook(envConfig, id);
  if (ref) {
    const appService = await envConfig.getAppService();
    const { settings } = useSettingsStore.getState();
    const config = await appService.loadBookConfig(book, settings);
    config.location = hrefInBook(ref, book);
    await appService.saveBookConfig(book, config, settings);
  }
  saveTranslationId(id);
  return book;
};
