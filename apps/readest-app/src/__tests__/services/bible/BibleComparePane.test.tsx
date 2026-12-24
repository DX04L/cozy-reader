import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { SelectionComparison } from '@/app/reader/components/bookTools/bible/BibleComparePane';
import { useBibleStore } from '@/app/reader/components/bookTools/bible/bibleStore';
import { getTranslation, type BibleBookData } from '@/services/bible/translations';

vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/store/bookDataStore', () => ({ useBookData: () => null }));
vi.mock('@/store/readerProgressStore', () => ({ useBookProgressValue: () => '' }));
const bible = (id: string, book: string): BibleBookData =>
  JSON.parse(readFileSync(`public/bible/${id}/${book}.json`, 'utf8'));

beforeEach(() => {
  useBibleStore.setState({ compare: null, layout: 'verse' });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const [, id, code] = url.match(/\/bible\/([^/]+)\/([^/]+)\.json$/)!;
      return { ok: true, json: async () => bible(id!, code!) };
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('selected Bible passage comparison', () => {
  const verses = (book: number, chapter: number, from: number, to: number) =>
    Array.from({ length: to - from + 1 }, (_, i) => ({ book, chapter, verse: from + i }));

  it('groups Genesis 1:5–10 once per translation, preserves order and allows a third translation', async () => {
    render(
      <SelectionComparison
        source={getTranslation('cuv')!}
        selection={verses(0, 1, 5, 10)}
        onClose={vi.fn()}
      />,
    );
    const kjv = getTranslation('kjv')!;
    fireEvent.click(screen.getByRole('checkbox', { name: kjv.abbr }));
    for (const id of ['cuv', 'web', 'kjv']) {
      const heading = await screen.findByRole('heading', { name: getTranslation(id)!.abbr });
      const block = heading.closest('section')!;
      await within(block).findByText('1:10');
      expect(Array.from(block.querySelectorAll('bdi'), (el) => el.textContent)).toEqual([
        '1:5',
        '1:6',
        '1:7',
        '1:8',
        '1:9',
        '1:10',
      ]);
      expect(screen.getAllByRole('heading', { name: getTranslation(id)!.abbr })).toHaveLength(1);
    }
    fireEvent.click(screen.getByRole('checkbox', { name: kjv.abbr }));
    expect(screen.queryByRole('heading', { name: kjv.abbr })).toBeNull();
  });

  it('keeps a selection that crosses a chapter and a book in order', async () => {
    render(
      <SelectionComparison
        source={getTranslation('cuv')!}
        selection={[...verses(0, 49, 33, 33), ...verses(0, 50, 1, 1), ...verses(1, 1, 1, 1)]}
        onClose={vi.fn()}
      />,
    );
    const web = await screen.findByRole('heading', { name: 'WEB' });
    const block = web.closest('section')!;
    await within(block).findByText('1:1');
    expect(Array.from(block.querySelectorAll('h4, bdi'), (el) => el.textContent)).toEqual([
      'Genesis',
      '49:33',
      '50:1',
      'Exodus',
      '1:1',
    ]);
  });

  it('reports a verse mapped to no corresponding verse in the target translation', async () => {
    render(
      <SelectionComparison
        source={getTranslation('kjv')!}
        selection={verses(44, 16, 24, 24)}
        onClose={vi.fn()}
      />,
    );
    const cuv = getTranslation('cuv')!;
    const heading = await screen.findByRole('heading', { name: cuv.abbr });
    await within(heading.closest('section')!).findByText(
      'No corresponding verse in this translation',
    );
  });
});
