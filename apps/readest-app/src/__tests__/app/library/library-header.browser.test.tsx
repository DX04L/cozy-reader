import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, fireEvent } from '@testing-library/react';
import { page } from 'vitest/browser';
import { useState } from 'react';
import { useThemeStore } from '@/store/themeStore';
import { DropdownProvider } from '@/context/DropdownContext';
import MenuItem from '@/components/MenuItem';
import LibraryHeader from '@/app/library/components/LibraryHeader';
import { DEFAULT_BOOK_SEARCH_CONFIG } from '@/services/constants';
import { addLibrarySearchHistory } from '@/app/library/utils/searchHistory';

const platform = vi.hoisted(() => ({ trafficLightVisible: false }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: null }) }));
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string, values?: Record<string, string>) =>
    Object.entries(values ?? {}).reduce(
      (text, [name, value]) => text.replace(`{{${name}}}`, value),
      key,
    ),
}));
vi.mock('@/hooks/useTrafficLight', () => ({
  useTrafficLight: () => ({ isTrafficLightVisible: platform.trafficLightVisible }),
}));
vi.mock('@/hooks/useShortcuts', () => ({ default: () => {} }));
vi.mock('@/app/library/components/SettingsMenu', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <>
      {children}
      <MenuItem label='Settings' />
    </>
  ),
}));
vi.mock('@/app/library/components/ViewMenu', () => ({
  default: () => <MenuItem label='Layout' />,
}));
await import('@/styles/globals.css');
const noop = () => {};
afterEach(() => {
  cleanup();
  platform.trafficLightVisible = false;
  document.documentElement.dir = 'ltr';
  document.documentElement.removeAttribute('data-eink');
  document.documentElement.removeAttribute('data-theme');
  localStorage.clear();
});

const renderHeader = (
  searchQuery = '',
  searchTarget: 'books' | 'text' = 'books',
  onSearchQueryChange: (query: string) => void = noop,
  onToggleSelectMode = noop,
  expandSearch = true,
  includePanel = false,
) => {
  const Header = () => {
    const [query, setQuery] = useState(searchQuery);
    const [panelOpen, setPanelOpen] = useState(false);
    const [importMenuAnchor, setImportMenuAnchor] = useState<HTMLElement | null>(null);
    return (
      <DropdownProvider>
        <div className='relative w-full'>
          <LibraryHeader
            onToggleSidePanel={includePanel ? () => setPanelOpen((open) => !open) : undefined}
            sidePanelOpen={panelOpen}
            isSelectMode={false}
            isSelectAll={false}
            searchQuery={query}
            searchTarget={searchTarget}
            searchConfig={DEFAULT_BOOK_SEARCH_CONFIG}
            onPullLibrary={noop}
            onImport={setImportMenuAnchor}
            importMenuAnchor={importMenuAnchor}
            onToggleSelectMode={onToggleSelectMode}
            onSelectAll={noop}
            onDeselectAll={noop}
            onSearchConfigChange={noop}
            onSearchQueryChange={(next) => {
              setQuery(next);
              onSearchQueryChange(next);
            }}
            onSearchTargetChange={noop}
          />
        </div>
      </DropdownProvider>
    );
  };
  const result = render(<Header />);
  const toggle = result.queryByRole('button', { name: /^Search$/ });
  if (expandSearch && toggle) fireEvent.click(toggle);
  return result;
};

describe('library search history layout', () => {
  for (const width of [320, 390, 768, 1200]) {
    for (const dir of ['ltr', 'rtl']) {
      for (const eink of [false, true]) {
        it(`fits the search field at ${width}px in ${dir}, e-ink ${eink}`, async () => {
          await page.viewport(width, 900);
          document.documentElement.dir = dir;
          document.documentElement.dataset['eink'] = String(eink);
          document.documentElement.dataset['theme'] = eink ? 'light' : 'dark';
          const longTerm = 'A very long search query for a whole series of books '.repeat(4).trim();
          addLibrarySearchHistory(longTerm, 'books');
          addLibrarySearchHistory('Dune', 'books');
          const { getByRole, getByText } = renderHeader();
          const input = getByRole('textbox');
          fireEvent.focus(input);
          const history = getByRole('region', { name: 'Search history' });
          const bounds = history.getBoundingClientRect();
          const inputBounds = input.getBoundingClientRect();
          expect(bounds.left).toBeCloseTo(inputBounds.left, 0);
          expect(bounds.right).toBeCloseTo(inputBounds.right, 0);
          expect(bounds.top).toBeGreaterThanOrEqual(inputBounds.bottom);
          expect(bounds.left).toBeGreaterThanOrEqual(0);
          expect(bounds.right).toBeLessThanOrEqual(width);
          const remove = getByRole('button', { name: `Remove ${longTerm} from search history` });
          expect(remove.getBoundingClientRect().width).toBeGreaterThanOrEqual(44);
          expect(remove.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
          const label = getByText(longTerm);
          expect(label.scrollWidth).toBeGreaterThan(label.clientWidth);
          const card = history.querySelector('.eink-bordered')!;
          if (eink) {
            expect(getComputedStyle(card).borderTopWidth).toBe('1px');
            expect(getComputedStyle(card).borderTopColor).toBe(getComputedStyle(card).color);
          }
          fireEvent.click(remove);
          expect(getByRole('button', { name: 'Dune' })).toBeTruthy();
        });
      }
    }
  }
});

describe('library search actions', () => {
  for (const width of [390, 1200]) {
    it(`keeps native window button clearance and the start padding at ${width}px in RTL`, async () => {
      await page.viewport(width, 900);
      document.documentElement.dir = 'rtl';
      const start = getComputedStyle(renderHeader().container.querySelector('.titlebar')!);
      const startPadding = start.paddingRight;
      cleanup();
      platform.trafficLightVisible = true;
      const header = getComputedStyle(renderHeader().container.querySelector('.titlebar')!);
      expect(header.paddingLeft).toBe('64px');
      // The traffic lights take the left (end) side; the right (start) side
      // keeps the padding it has without them.
      expect(header.paddingRight).toBe(startPadding);
    });
  }
  for (const width of [320, 360]) {
    for (const dir of ['ltr', 'rtl']) {
      it(`keeps narrow search actions reachable at ${width}px in ${dir}`, async () => {
        await page.viewport(width, 900);
        document.documentElement.dir = dir;
        const clear = vi.fn();
        const select = vi.fn();
        const { queryByRole, getByRole } = renderHeader('Dune', 'books', clear, select);
        expect(queryByRole('button', { name: 'Import Books' })).toBeTruthy();
        const clearBounds = getByRole('button', { name: 'Clear Search' }).getBoundingClientRect();
        const menuBounds = getByRole('button', { name: 'Menu' }).getBoundingClientRect();
        expect(clearBounds.top).toBeGreaterThanOrEqual(menuBounds.bottom);
        await page.getByRole('button', { name: 'Menu', exact: true }).click();
        await page.getByRole('menuitem', { name: 'Select Books' }).click();
        expect(select).toHaveBeenCalledOnce();
        expect(queryByRole('menuitem', { name: 'Select Books' })).toBeNull();
        await page.getByRole('button', { name: 'Search', exact: true }).click();
        await page.getByRole('button', { name: 'Clear Search' }).click();
        expect(clear).toHaveBeenCalledWith('');
        await page.getByRole('button', { name: 'Import Books' }).click();
        expect(getByRole('button', { name: 'Import Books' }).getAttribute('aria-expanded')).toBe(
          'true',
        );
      });
    }
  }
  for (const width of [320, 390, 768, 1200]) {
    for (const dir of ['ltr', 'rtl']) {
      for (const target of ['books', 'text'] as const) {
        it(`keeps ${target} query text clear of actions at ${width}px in ${dir}`, async () => {
          await page.viewport(width, 900);
          document.documentElement.dir = dir;
          const { getByRole } = renderHeader('A long book title to search for', target);
          const input = getByRole('textbox');
          const bounds = input.getBoundingClientRect();
          const style = getComputedStyle(input);
          const textLeft = bounds.left + Number.parseFloat(style.paddingLeft);
          const textRight = bounds.right - Number.parseFloat(style.paddingRight);
          const clear = getByRole('button', { name: 'Clear Search' }).getBoundingClientRect();
          if (dir === 'ltr') expect(textRight).toBeLessThanOrEqual(clear.left - 4);
          else expect(textLeft).toBeGreaterThanOrEqual(clear.right + 4);
          expect(textRight - textLeft).toBeGreaterThanOrEqual(width === 320 ? 48 : 24);
          expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
        });
      }
    }
  }
});

it.each([
  320, 390, 627,
])('shows one row of search, import, sidebar and menu at %ipx', async (width) => {
  await page.viewport(width, 900);
  for (const dir of ['ltr', 'rtl']) {
    document.documentElement.dir = dir;
    const { container, getByText } = renderHeader('', 'books', noop, noop, false, true);
    const buttons = [...container.querySelectorAll<HTMLElement>('.titlebar button')].filter(
      (button) => button.getClientRects().length > 0,
    );
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      'Search',
      'Import Books',
      'Toggle Sidebar',
      'Menu',
    ]);
    const brand = getByText('Cozy Reader').getBoundingClientRect();
    const bounds = buttons.map((button) => button.getBoundingClientRect());
    for (const [index, box] of bounds.entries()) {
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.top).toBe(bounds[0]!.top);
      const previous = bounds[index - 1] ?? brand;
      if (dir === 'ltr') expect(box.left).toBeGreaterThanOrEqual(previous.right);
      else expect(box.right).toBeLessThanOrEqual(previous.left);
    }
    expect(container.querySelector('.titlebar')!.getBoundingClientRect().height).toBeLessThan(60);
    cleanup();
  }
});

it.each([
  390, 627, 1200,
])('opens one menu on screen and dismisses it on an outside tap at %ipx', async (width) => {
  await page.viewport(width, 900);
  const { container, getByRole, queryByRole } = renderHeader();
  const toggle = getByRole('button', { name: 'Menu' });
  fireEvent.click(toggle);
  for (const name of ['Select Books', 'Layout', 'Settings']) {
    expect(getByRole('menuitem', { name })).toBeTruthy();
  }
  const menu = container.querySelector('.settings-menu')!.getBoundingClientRect();
  expect(menu.top).toBeGreaterThanOrEqual(toggle.getBoundingClientRect().bottom);
  expect(menu.right).toBeLessThanOrEqual(width);
  expect(menu.left).toBeGreaterThanOrEqual(0);
  const overlay = container.querySelector('.overlay') as HTMLElement;
  expect(document.elementFromPoint(16, 880)).toBe(overlay);
  fireEvent.click(overlay);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(queryByRole('menuitem', { name: 'Settings' })).toBeNull();
});

it('leaves book selection out of the menu during full text search', async () => {
  await page.viewport(390, 900);
  const { getByRole, queryByRole } = renderHeader('Dune', 'text');
  fireEvent.click(getByRole('button', { name: 'Menu' }));
  expect(getByRole('menuitem', { name: 'Settings' })).toBeTruthy();
  expect(queryByRole('menuitem', { name: 'Select Books' })).toBeNull();
});

it('shows the Cozy Reader wordmark and swaps the logo with the active theme', async () => {
  await page.viewport(1200, 900);
  const previous = useThemeStore.getState().isDarkMode;
  try {
    act(() => useThemeStore.setState({ isDarkMode: false }));
    const { container, getByText } = renderHeader();
    expect(getByText('Cozy Reader').getBoundingClientRect().width).toBeGreaterThan(0);
    expect(container.querySelector('.titlebar')?.getBoundingClientRect().height).toBe(76);
    const logo = container.querySelector('img[src="/icon.svg"]');
    expect(logo?.getBoundingClientRect().width).toBe(40);
    expect(container.querySelector('.search-input')?.getBoundingClientRect().height).toBe(48);
    expect(container.querySelector('img[src="/icon.svg"]')).toBeTruthy();
    act(() => useThemeStore.setState({ isDarkMode: true }));
    expect(container.querySelector('img[src="/icon-dark.svg"]')).toBeTruthy();
    expect(container.querySelector('img[src="/icon.svg"]')).toBeNull();
  } finally {
    cleanup();
    useThemeStore.setState({ isDarkMode: previous });
  }
});

it.each([320, 390, 627])('keeps brand first and expands search below at %ipx', async (width) => {
  await page.viewport(width, 900);
  const { container, getByRole, getByText, queryByRole } = renderHeader(
    '',
    'books',
    noop,
    noop,
    false,
    true,
  );
  const logo = container.querySelector('.titlebar img')!;
  const name = getByText('Cozy Reader');
  expect(logo.getBoundingClientRect().width).toBeGreaterThan(0);
  expect(name.getBoundingClientRect().left).toBeGreaterThanOrEqual(
    logo.getBoundingClientRect().right,
  );
  const toggle = getByRole('button', { name: /^Search$/ });
  expect(queryByRole('textbox')).toBeNull();
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const input = getByRole('textbox');
  expect(input.getBoundingClientRect().top).toBeGreaterThanOrEqual(
    toggle.getBoundingClientRect().bottom,
  );
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: 'Dune' } });
  fireEvent.pointerDown(document.body);
  expect(queryByRole('textbox')).toBeNull();
  fireEvent.click(toggle);
  expect(getByRole('textbox')).toHaveValue('Dune');
  fireEvent.keyDown(getByRole('textbox'), { key: 'Escape' });
  expect(queryByRole('textbox')).toBeNull();
  expect(document.activeElement).toBe(toggle);
  const panel = getByRole('button', { name: 'Toggle Sidebar' });
  expect(panel.querySelector('path')?.getAttribute('d')).toBe('M9 5v14');
  const before = panel.getBoundingClientRect();
  fireEvent.click(panel);
  expect(panel.getAttribute('aria-expanded')).toBe('true');
  expect(panel.getBoundingClientRect().x).toBe(before.x);
  fireEvent.click(panel);
  expect(panel.getAttribute('aria-expanded')).toBe('false');
  expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
});
