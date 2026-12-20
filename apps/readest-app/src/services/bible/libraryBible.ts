import type { Book } from '@/types/book';
import { BIBLE_BOOK_TITLE, BIBLE_VERSION_KEY } from '@/services/readingPlan/templates';

// Readest file IDs of the previously bundled CUV and WEB EPUBs. A title
// alone cannot distinguish the seeded copies from the user's own books.
const cuvFiles = new Set(['5e39974668710b96dc9fd92748b29016', 'd4370081af48e935bef5579e020f377d']);
const webFile = '24a9d7004d10ab083f00cf3ee94a43dd';
const legacyShelf = '聖經';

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
    if (seededWeb && book.hash === webFile && book.groupName === legacyShelf) return [];
    if (book !== primary)
      return copies.includes(book) && book.groupName === legacyShelf ? [] : [book];
    return [
      {
        ...book,
        title: 'Holy Bible',
        ...(book.groupName === legacyShelf
          ? { group: undefined, groupId: undefined, groupName: undefined }
          : {}),
      },
    ];
  });
};

export const readBibleSeedMarkers = () => ({
  cuv: hasMarker(BIBLE_VERSION_KEY),
  web: hasMarker(`${BIBLE_VERSION_KEY}.web`),
});
