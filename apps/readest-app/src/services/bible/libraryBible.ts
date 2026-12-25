import type { Book } from '@/types/book';
import { BIBLE_TRANSLATIONS, getTranslation } from './translations';
import { BIBLE_BOOK_TITLE, BIBLE_VERSION_KEY } from '@/services/readingPlan/templates';

/** The first bundled CUV EPUB, which has no verse anchors. */
export const CUV_WITHOUT_VERSES = 'd4370081af48e935bef5579e020f377d';
// Library hashes of the bundled EPUBs. A title alone cannot distinguish the
// seeded copies from the user's own books.
const cuvFiles = new Set([getTranslation('cuv')!.fileHash, CUV_WITHOUT_VERSES]);
const webFile = getTranslation('web')!.fileHash;
/** Files only the Bible itself adds: the reader opens them from the one Bible card. */
const translationFiles = new Set(
  BIBLE_TRANSLATIONS.flatMap((t) =>
    t.fileHash && !['cuv', 'web'].includes(t.id) ? t.fileHash : [],
  ),
);
export const legacyShelf = '聖經';
const displayTitle = 'Holy Bible';

export const isBundledCuvFile = (book: Book) => cuvFiles.has(book.hash);

const hasMarker = (key: string) =>
  typeof window !== 'undefined' && localStorage.getItem(key) !== null;

export const isManagedBible = (book: Book) =>
  hasMarker(BIBLE_VERSION_KEY) && isBundledCuvFile(book);

export const visibleBibleLibrary = (
  books: Book[],
  seededCuv: boolean,
  seededWeb: boolean,
): Book[] => {
  const copies = books.filter(
    (book) =>
      !book.deletedAt &&
      seededCuv &&
      isBundledCuvFile(book) &&
      (book.groupName === legacyShelf || book.title === BIBLE_BOOK_TITLE),
  );
  const primary = copies.reduce<Book | undefined>(
    (newest, book) => (!newest || (book.createdAt ?? 0) > (newest.createdAt ?? 0) ? book : newest),
    undefined,
  );
  return books.flatMap((book) => {
    if (book.deletedAt) return [book];
    if (translationFiles.has(book.hash)) return [];
    if (seededWeb && book.hash === webFile && book.groupName === legacyShelf) return [];
    if (book !== primary)
      return copies.includes(book) && book.groupName === legacyShelf ? [] : [book];
    return [
      {
        ...book,
        title: displayTitle,
        ...(book.groupName === legacyShelf
          ? { group: undefined, groupId: undefined, groupName: undefined }
          : {}),
      },
    ];
  });
};

/**
 * Puts edits made on the displayed books back into the stored library: books
 * the shelf hides stay, and the Bible card's display title isn't stored.
 */
export const mergeDisplayedLibrary = (stored: Book[], displayed: Book[]): Book[] => {
  const edited = new Map(displayed.map((book) => [book.hash, book]));
  const merged = stored.map((book) => {
    const edit = edited.get(book.hash);
    edited.delete(book.hash);
    if (!edit) return book;
    return isBundledCuvFile(book) && edit.title === displayTitle
      ? { ...edit, title: book.title }
      : edit;
  });
  return [...merged, ...edited.values()];
};

/**
 * What the shelf needs for its Bible card: 'import' when this library never had the Bible,
 * 'mark' when it came with the account from another device. A removed copy stays in the library
 * as a deleted record, so it does not come back.
 */
export const bibleSeedStep = (books: Book[]): 'import' | 'mark' | null => {
  const identifier = getTranslation('cuv')?.identifier;
  if (books.some((book) => isBundledCuvFile(book) && !book.deletedAt))
    return hasMarker(BIBLE_VERSION_KEY) ? null : 'mark';
  return books.some(
    (book) => isBundledCuvFile(book) || (identifier && book.metadata?.identifier === identifier),
  )
    ? null
    : 'import';
};

export const readBibleSeedMarkers = () => ({
  cuv: hasMarker(BIBLE_VERSION_KEY),
  web: hasMarker(`${BIBLE_VERSION_KEY}.web`),
});
