import { describe, expect, it } from 'vitest';
import { Book } from '@/types/book';
import {
  TRASH_RETENTION_MS,
  isBookInTrash,
  isTrashExpired,
  markBookDeleted,
  moveBookToTrash,
  restoreBookFromTrash,
} from '@/utils/book';

const makeBook = (overrides: Partial<Book> = {}): Book =>
  ({
    hash: 'abc',
    format: 'EPUB',
    title: 'Book',
    author: 'Author',
    createdAt: 1,
    updatedAt: 1000,
    downloadedAt: 500,
    uploadedAt: 600,
    ...overrides,
  }) as Book;

describe('Recently Deleted trash', () => {
  it('hides the book but keeps its file and cloud copy', () => {
    const book = makeBook();
    moveBookToTrash(book, 2000);
    expect(book.deletedAt).toBe(2000);
    expect(isBookInTrash(book)).toBe(true);
    expect(book.downloadedAt).toBe(500);
    expect(book.uploadedAt).toBe(600);
    expect(book.fileSyncDeletionRequestedAt).toBeNull();
    expect(book.updatedAt).toBe(2000);
  });

  it('restores the book with a newer updatedAt so the sync merge keeps it', () => {
    const book = makeBook();
    moveBookToTrash(book, 2000);
    restoreBookFromTrash(book, 2000);
    expect(book.deletedAt).toBeNull();
    expect(isBookInTrash(book)).toBe(false);
    expect(book.updatedAt).toBeGreaterThan(2000);
  });

  it('expires only after 30 days', () => {
    const book = makeBook();
    moveBookToTrash(book, 2000);
    expect(isTrashExpired(book, 2000 + TRASH_RETENTION_MS - 1)).toBe(false);
    expect(isTrashExpired(book, 2000 + TRASH_RETENTION_MS)).toBe(true);
  });

  it('does not count a permanent delete or a re-imported book as in the trash', () => {
    const deleted = makeBook();
    moveBookToTrash(deleted, 2000);
    deleted.trashedAt = null;
    markBookDeleted(deleted, 3000, false);
    expect(isBookInTrash(deleted)).toBe(false);

    const reimported = makeBook();
    moveBookToTrash(reimported, 2000);
    reimported.deletedAt = null;
    expect(isBookInTrash(reimported)).toBe(false);
    expect(isTrashExpired(reimported, 2000 + TRASH_RETENTION_MS)).toBe(false);
  });
});
