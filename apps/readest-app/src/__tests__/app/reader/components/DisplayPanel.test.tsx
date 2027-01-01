// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DisplayPanel from '@/app/reader/components/DisplayPanel';
import { FontLayoutPanel } from '@/app/reader/components/footerbar/FontLayoutPanel';
import { NavigationBar } from '@/app/reader/components/footerbar/NavigationBar';
import { useSettingsStore } from '@/store/settingsStore';
import { useBibleStore } from '@/app/reader/components/bookTools/bible/bibleStore';
import { getTranslation } from '@/services/bible/translations';
import { useBookDataStore } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useThemeStore } from '@/store/themeStore';

const saveViewSettings = vi.hoisted(() => vi.fn());
const appService = vi.hoisted(() => ({ supportsViewTransitionGroup: true }));

vi.mock('@/helpers/settings', () => ({ saveViewSettings }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ envConfig: {}, appService }) }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/utils/viewTransition', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/viewTransition')>()),
  detectViewTransitionGroup: () => true,
}));

const renderer = document.createElement('div');
const view = Object.assign(document.createElement('div'), { renderer });
const viewSettings: Record<string, unknown> = {};

const openBook = (bookData: object = {}) => {
  (useReaderStore.setState as unknown as (state: unknown) => void)({
    bookKeys: ['book1'],
    viewStates: { book1: { view, viewSettings } },
  });
  (useBookDataStore.setState as unknown as (state: unknown) => void)({
    booksData: { book1: { id: 'book1', book: { title: 'Book' }, config: {}, ...bookData } },
  });
};

beforeEach(() => {
  Object.assign(viewSettings, {
    scrolled: false,
    animated: true,
    isEink: false,
    pageTurnStyle: 'push',
    defaultFontSize: 16,
    lineHeight: 1.6,
    maxInlineSize: 720,
  });
  saveViewSettings.mockImplementation(async (_env, _key, name: string, value: unknown) => {
    viewSettings[name] = value;
  });
  openBook();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  appService.supportsViewTransitionGroup = true;
  for (const { name } of [...renderer.attributes]) renderer.removeAttribute(name);
  for (const { name } of [...view.attributes]) view.removeAttribute(name);
});

const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));

describe('shared Aa reading settings', () => {
  const renderMobile = () =>
    render(
      <FontLayoutPanel
        bookKey='book1'
        actionTab='font'
        bottomOffset='64px'
        marginIconSize={20}
        forceMobileLayout
      />,
    );

  it.each([
    'regular',
    'Bible',
  ])('provides the same reading themes on mobile for a %s book', (type) => {
    if (type === 'Bible') {
      openBook({ bookDoc: { metadata: { identifier: getTranslation('web')!.identifier } } });
    }
    useThemeStore.getState().setScopedThemeColor('library', 'sky');
    renderMobile();
    choose('Paper');
    expect(useThemeStore.getState().getScopedTheme('reader')).toEqual({
      themeMode: 'light',
      themeColor: 'sepia',
    });
    expect(useThemeStore.getState().libraryThemeColor).toBe('sky');
    expect(screen.getByRole('radio', { name: 'Paper' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('group', { name: 'Font Size' })).toBeTruthy();
  });

  it('exposes a single mobile Aa entry and keeps the other footer actions', () => {
    const onSetActionTab = vi.fn();
    render(
      <NavigationBar
        bookKey='book1'
        actionTab=''
        gridInsets={{ top: 0, right: 0, bottom: 0, left: 0 }}
        forceMobileLayout
        onSetActionTab={onSetActionTab}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Color' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Reading Progress' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Speak' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reading Settings' }));
    expect(onSetActionTab).toHaveBeenCalledWith('font');
  });

  it('opens advanced themes from the desktop Aa panel', () => {
    render(<DisplayPanel bookKey='book1' />);
    fireEvent.click(screen.getByRole('button', { name: 'Advanced Settings' }));
    expect(useSettingsStore.getState().requestedPanel).toBe('Theme');
  });
});

describe('DisplayPanel', () => {
  it('sets the colour a book is read on, and only that', () => {
    useThemeStore.getState().setScopedThemeColor('library', 'sky');
    render(<DisplayPanel bookKey='book1' />);
    const look = () => useThemeStore.getState().getScopedTheme('reader');
    choose('Paper');
    expect(look()).toEqual({ themeMode: 'light', themeColor: 'sepia' });
    expect(screen.getByRole('radio', { name: 'Paper' }).getAttribute('aria-checked')).toBe('true');

    choose('Auto');
    expect(look()).toEqual({ themeMode: 'auto', themeColor: 'sepia' });

    choose('Black');
    expect(look()).toEqual({ themeMode: 'dark', themeColor: 'default' });
    expect(useThemeStore.getState().libraryThemeColor).toBe('sky');
  });

  it('sets the Chinese font of the book', () => {
    render(<DisplayPanel bookKey='book1' />);
    choose('Kai');
    expect(saveViewSettings).toHaveBeenCalledWith({}, 'book1', 'defaultCJKFont', 'LXGW WenKai TC');
  });

  it('steps the font size', () => {
    render(<DisplayPanel bookKey='book1' />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Increase' })[0]!);
    expect(saveViewSettings).toHaveBeenCalledWith({}, 'book1', 'defaultFontSize', 17);
  });

  it('switches between turning pages and scrolling', async () => {
    render(<DisplayPanel bookKey='book1' />);
    choose('Scroll');
    await waitFor(() => expect(renderer.getAttribute('flow')).toBe('scrolled'));
    expect(viewSettings['scrolled']).toBe(true);
  });

  it('draws a flip with the paginator’s curl, marked for the flip styles', async () => {
    render(<DisplayPanel bookKey='book1' />);
    choose('Page Flip');
    await waitFor(() => expect(view.hasAttribute('data-flip-turn')).toBe(true));
    expect(renderer.getAttribute('turn-style')).toBe('curl');

    choose('Page Curl');
    await waitFor(() => expect(view.hasAttribute('data-flip-turn')).toBe(false));
    expect(renderer.getAttribute('turn-style')).toBe('curl');
  });

  it('turns the animation off', async () => {
    renderer.setAttribute('animated', '');
    render(<DisplayPanel bookKey='book1' />);
    choose('None');
    await waitFor(() => expect(renderer.hasAttribute('animated')).toBe(false));
    expect(viewSettings['pageTurnStyle']).toBe('push');
  });

  it('offers only Push where the browser can animate nothing else, and says so', () => {
    appService.supportsViewTransitionGroup = false;
    viewSettings['pageTurnStyle'] = 'curl';
    render(<DisplayPanel bookKey='book1' />);
    expect(screen.queryByRole('radio', { name: 'Page Curl' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Push' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('This browser can only animate pages this way')).toBeTruthy();
  });

  it('says why there is no page animation while scrolling', () => {
    viewSettings['scrolled'] = true;
    render(<DisplayPanel bookKey='book1' />);
    expect(screen.getByRole<HTMLButtonElement>('radio', { name: 'Slide' }).disabled).toBe(true);
    expect(screen.getByText('Page animations are for turning pages, not scrolling')).toBeTruthy();
  });

  it('has the verse layout for a Bible only', () => {
    render(<DisplayPanel bookKey='book1' />);
    expect(screen.queryByRole('radio', { name: 'Paragraphs' })).toBeNull();
    cleanup();

    openBook({ bookDoc: { metadata: { identifier: getTranslation('web')!.identifier } } });
    render(<DisplayPanel bookKey='book1' />);
    choose('Paragraphs');
    expect(useBibleStore.getState().layout).toBe('paragraph');
  });
});
