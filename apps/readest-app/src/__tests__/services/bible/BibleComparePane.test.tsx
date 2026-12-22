import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { BibleComparison } from '@/app/reader/components/bookTools/bible/BibleComparePane';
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
  it('groups Genesis 1:5–10 once per translation, preserves order and allows a third translation', async () => {
    const chapter = bible('cuv', 'GEN').chapters[0]!;
    render(
      <BibleComparison
        source={getTranslation('cuv')!}
        position={{ book: 0, chapter: 1 }}
        chapter={chapter}
        selection={chapter.v.filter((row) => row[0] >= 5 && row[0] <= 10)}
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

  it('reports a verse mapped to no corresponding verse in the target translation', async () => {
    const chapter = bible('kjv', 'ROM').chapters[15]!;
    render(
      <BibleComparison
        source={getTranslation('kjv')!}
        position={{ book: 44, chapter: 16 }}
        chapter={chapter}
        selection={chapter.v.filter((row) => row[0] === 24)}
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
