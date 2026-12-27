import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { page } from 'vitest/browser';
import { useState } from 'react';
import { useThemeStore } from '@/store/themeStore';
import { DropdownProvider } from '@/context/DropdownContext';
import ReaderTopBar from '@/app/reader/components/ReaderTopBar';
import { eventDispatcher } from '@/utils/event';
import { addLibrarySearchHistory } from '@/app/library/utils/searchHistory';

vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: null }) }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/hooks/useTrafficLight', () => ({
  useTrafficLight: () => ({ isTrafficLightVisible: false }),
}));
vi.mock('@/hooks/useShortcuts', () => ({ default: () => {} }));
vi.mock('@/app/library/components/LibraryMenu', () => ({ default: () => null }));
await import('@/styles/globals.css');

const onGoToLibrary = vi.fn();

const Bar = () => {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <DropdownProvider>
      <ReaderTopBar
        bookKey='book-1'
        title={<span>Book title</span>}
        toolsSlot={slot}
        setToolsSlot={setSlot}
        onGoToLibrary={onGoToLibrary}
      />
      <TestTools slot={slot} />
    </DropdownProvider>
  );
};
// Stands in for the reader's HeaderBar, about as wide as its tools.
const TestTools = ({ slot }: { slot: HTMLElement | null }) => {
  if (slot && !slot.firstChild) {
    const tools = document.createElement('div');
    tools.style.width = '440px';
    slot.append(tools);
  }
  return null;
};

const field = () => screen.getByRole('textbox', { hidden: true });
const searchLibrary = () => fireEvent.click(screen.getByRole('radio', { name: 'Library' }));
const magnifier = () => screen.queryByRole('button', { name: 'Search' });

beforeEach(() => {
  useThemeStore.setState({ safeAreaInsets: { top: 0, right: 0, bottom: 0, left: 0 } });
});
afterEach(() => {
  cleanup();
  onGoToLibrary.mockReset();
  localStorage.clear();
  sessionStorage.clear();
});

describe('the library header above an open book', () => {
  it('shows the whole search field when it fits', async () => {
    await page.viewport(1400, 800);
    render(<Bar />);
    expect(field().checkVisibility()).toBe(true);
    expect(magnifier()).toBeNull();
  });

  it('folds the search field into a magnifier, and unfolds it without moving the page', async () => {
    await page.viewport(900, 800);
    const { container } = render(<Bar />);
    await waitFor(() => expect(magnifier()).not.toBeNull());
    expect(field().checkVisibility()).toBe(false);
    const height = container.firstElementChild!.getBoundingClientRect().height;

    fireEvent.click(magnifier()!);
    expect(field().checkVisibility()).toBe(true);
    expect(document.activeElement).toBe(field());
    expect(container.firstElementChild!.getBoundingClientRect().height).toBe(height);

    // A press on the book only shows as the window losing focus to its iframe.
    (document.activeElement as HTMLElement).blur();
    fireEvent(window, new FocusEvent('blur'));
    expect(field().checkVisibility()).toBe(false);
  });

  it('searches in the book unless switched to the library', async () => {
    await page.viewport(1400, 800);
    const onSearch = vi.fn();
    eventDispatcher.on('search-term', onSearch);
    render(<Bar />);
    expect(screen.getByRole('radio', { name: 'This Book' }).getAttribute('aria-checked')).toBe(
      'true',
    );
    fireEvent.change(field(), { target: { value: 'light ' } });
    fireEvent.keyDown(field(), { key: 'Enter' });
    eventDispatcher.off('search-term', onSearch);
    expect(onSearch.mock.calls[0]![0].detail).toEqual({ bookKey: 'book-1', term: 'light' });
    expect(onGoToLibrary).not.toHaveBeenCalled();
  });

  it('searches in the library on Enter, and not for an empty query', async () => {
    await page.viewport(1400, 800);
    render(<Bar />);
    searchLibrary();
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onGoToLibrary).not.toHaveBeenCalled();
    fireEvent.change(field(), { target: { value: 'a&b' } });
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(onGoToLibrary).toHaveBeenCalledWith('q=a%26b');
  });

  it('stays in the book when the search history is cleared', async () => {
    await page.viewport(1400, 800);
    addLibrarySearchHistory('tolkien', 'books');
    render(<Bar />);
    searchLibrary();
    fireEvent.change(field(), { target: { value: 'tol' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear search history' }));
    expect(onGoToLibrary).not.toHaveBeenCalled();
  });

  it('has no import button', async () => {
    await page.viewport(1400, 800);
    render(<Bar />);
    expect(screen.queryByRole('button', { name: 'Import Books' })).toBeNull();
  });
});
