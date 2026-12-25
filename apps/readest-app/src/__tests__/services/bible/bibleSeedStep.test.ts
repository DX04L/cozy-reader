import { beforeEach, describe, expect, it } from 'vitest';
import type { Book } from '@/types/book';
import { bibleSeedStep } from '@/services/bible/libraryBible';
import { getTranslation } from '@/services/bible/translations';
import { BIBLE_VERSION_KEY } from '@/services/readingPlan/templates';

const cuv = getTranslation('cuv')!;
const bible = (fields: Partial<Book> = {}) => ({ hash: cuv.fileHash, ...fields }) as Book;
const other = { hash: 'other' } as Book;

describe('bibleSeedStep', () => {
  beforeEach(() => localStorage.clear());

  it('adds the Bible to a library that never had it', () => {
    expect(bibleSeedStep([other])).toBe('import');
  });

  it('adds it again when it was lost without being deleted', () => {
    localStorage.setItem(BIBLE_VERSION_KEY, '1');
    expect(bibleSeedStep([other])).toBe('import');
  });

  it('recognises the Bible an account brought from another device', () => {
    expect(bibleSeedStep([bible()])).toBe('mark');
  });

  it('leaves a Bible it already manages alone', () => {
    localStorage.setItem(BIBLE_VERSION_KEY, '1');
    expect(bibleSeedStep([bible()])).toBeNull();
  });

  it('does not bring back a Bible the reader deleted', () => {
    localStorage.setItem(BIBLE_VERSION_KEY, '1');
    expect(bibleSeedStep([bible({ deletedAt: 1 })])).toBeNull();
  });

  it('does not add a second copy beside an edition with the same identifier', () => {
    const older = { hash: 'older', metadata: { identifier: cuv.identifier } } as Book;
    expect(bibleSeedStep([older])).toBeNull();
  });
});
