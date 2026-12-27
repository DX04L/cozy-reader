import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_SYSTEM_SETTINGS } from '@/services/constants';
import { DropdownProvider } from '@/context/DropdownContext';
import { getTranslation } from '@/services/bible/translations';
import { useBookDataStore } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useSidebarStore } from '@/store/sidebarStore';

const saveViewSettings = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock('@/helpers/settings', () => ({ saveViewSettings }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ envConfig: {} }) }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));

// eslint-disable-next-line import/first
import TOCToolbar from '@/app/reader/components/sidebar/TOCToolbar';

const openOptions = () => {
  render(
    <DropdownProvider>
      <TOCToolbar bookKey='book1' />
    </DropdownProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Table of Contents Options' }));
};

const setBook = (bookDoc: object, viewSettings: object) => {
  (useReaderStore.setState as unknown as (state: unknown) => void)({
    bookKeys: ['book1'],
    viewStates: { book1: { viewSettings } },
  });
  (useBookDataStore.setState as unknown as (state: unknown) => void)({
    booksData: { book1: { id: 'book1', book: null, file: null, config: null, bookDoc } },
  });
};

beforeEach(() => {
  (useSettingsStore.setState as unknown as (state: unknown) => void)({
    settings: DEFAULT_SYSTEM_SETTINGS,
  });
  useSidebarStore.setState({ sideBarBookKey: 'book1' });
  saveViewSettings.mockClear();
});

afterEach(() => {
  cleanup();
});

describe('TOCToolbar page thumbnails toggle', () => {
  it('is not offered for books without page thumbnails', () => {
    setBook({}, { showTOCThumbnails: true });
    const { container } = render(<TOCToolbar bookKey='book1' />);
    expect(container.firstChild).toBeNull();
  });

  it('turns page thumbnails off for the current book only', () => {
    setBook({ getPageThumbnail: vi.fn() }, { showTOCThumbnails: true });
    openOptions();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Show Page Thumbnails' }));

    expect(saveViewSettings).toHaveBeenCalledWith(
      {},
      'book1',
      'showTOCThumbnails',
      false,
      true,
      false,
    );
    expect(screen.queryByRole('menuitem')).toBeNull();
  });

  it('turns page thumbnails back on', () => {
    setBook({ getPageThumbnail: vi.fn() }, { showTOCThumbnails: false });
    openOptions();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Show Page Thumbnails' }));

    expect(saveViewSettings).toHaveBeenCalledWith(
      {},
      'book1',
      'showTOCThumbnails',
      true,
      true,
      false,
    );
  });
});

describe('TOCToolbar sorting', () => {
  const toc = [{ id: 1, label: 'Genesis', href: 'gen.xhtml' }];

  it('sorts the contents of an ordinary book by page', () => {
    setBook({ toc, metadata: {} }, { sortedTOC: false });
    openOptions();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Sort TOC by Page' }));
    expect(saveViewSettings).toHaveBeenCalledWith({}, 'book1', 'sortedTOC', true, true, false);
  });

  it('is not offered for a Bible, whose books have a fixed order', () => {
    setBook({ toc, metadata: { identifier: getTranslation('web')!.identifier } }, {});
    const { container } = render(<TOCToolbar bookKey='book1' />);
    expect(container.firstChild).toBeNull();
  });
});
