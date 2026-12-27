import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { getBookToolProvider } from '@/app/reader/components/bookTools/registry';
import '@/app/reader/components/bookTools/providers';
import { useBibleStore } from '@/app/reader/components/bookTools/bible/bibleStore';
import { getTranslation } from '@/services/bible/translations';
import { useBookDataStore } from '@/store/bookDataStore';

const progress = vi.hoisted(() => ({ current: null as object | null }));

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/store/readerProgressStore', () => ({
  useBookProgressValue: (_key: string, select: (value: unknown) => unknown) =>
    select(progress.current),
}));

afterEach(() => {
  cleanup();
  progress.current = null;
  useBibleStore.setState({ picking: null });
});

const open = (id: string) => {
  const translation = getTranslation(id)!;
  (useBookDataStore.setState as unknown as (state: unknown) => void)({
    booksData: {
      book1: {
        id: 'book1',
        book: { title: translation.name },
        bookDoc: { metadata: { identifier: translation.identifier } },
      },
    },
  });
  const Heading = getBookToolProvider({
    identifier: translation.identifier,
    title: translation.name,
  })!.Heading!;
  render(<Heading bookKey='book1' />);
  return translation;
};

describe('BibleHeading', () => {
  it.each([
    ['web', 'Exodus 3'],
    ['cuv', '出埃及記 3'],
  ])('names the chapter being read in the language of %s and opens the picker', (id, chapter) => {
    document.body.innerHTML = '<p><span class="v" id="c3v1">1</span></p>';
    const startContainer = document.querySelector('span.v')!;
    progress.current = { sectionHref: 'b02.xhtml', range: { startContainer } };
    open(id);
    fireEvent.click(screen.getByRole('button', { name: `Choose a Chapter - ${chapter}` }));
    expect(useBibleStore.getState().picking).toBe('book1');
  });

  it('shows the translation until the place is known', () => {
    const { name } = open('web');
    expect(screen.getByText(name)).toBeTruthy();
  });
});
