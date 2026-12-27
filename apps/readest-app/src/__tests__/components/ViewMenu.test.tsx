// @vitest-environment happy-dom
import { bookDataStoreHooks } from '@/__tests__/helpers/book-data-store-mock';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { eventDispatcher } from '@/utils/event';
import ViewMenu from '@/app/reader/components/ViewMenu';

const mockView = {
  book: { dir: undefined as string | undefined },
  renderer: {
    setAttribute: vi.fn(),
    setStyles: undefined,
  },
};

const mockBookData = {
  isFixedLayout: true,
  book: { format: 'PDF' },
  bookDoc: {
    dir: undefined as string | undefined,
    rendition: { layout: 'pre-paginated' },
    sections: [{ pageSpread: '' }],
  },
};

const currentViewSettings = {
  scrolled: false,
  scrolledDirection: 'vertical',
  webtoonMode: false,
  paragraphMode: { enabled: false },
  zoomLevel: 100,
  contrast: 100,
  zoomMode: 'fit-page',
  spreadMode: 'auto',
  keepCoverSpread: true,
  invertImgColorInDark: false,
  applyThemeToPDF: false,
  vertical: false,
  writingMode: 'auto',
};

const mockRecreateViewer = vi.fn();
const mockSaveViewSettings = vi.fn().mockResolvedValue(undefined);
const mockAppService = {
  appPlatform: 'web',
  hasWindow: false,
  hasAmbientLightSensor: false,
  supportsCanvasContext2DFilter: true,
};

const SYNC_OFF = vi.hoisted(() => ({
  kosync: { enabled: false },
  bookorbit: { enabled: false },
  grimmory: { enabled: false },
  readwise: { enabled: false },
  notion: { enabled: false },
  hardcover: { enabled: false },
}));
const liveConfig: { progress?: number[] } = {};
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock('@/context/EnvContext', () => ({
  useEnv: () => ({
    envConfig: {},
    appService: mockAppService,
  }),
}));
vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: null }),
}));
vi.mock('@/store/themeStore', () => {
  const useThemeStore = () => ({
    themeMode: 'auto',
    isDarkMode: false,
    setThemeMode: vi.fn(),
  });
  useThemeStore.getState = () => ({ isIPhoneDuo: false, duoFold: null });
  return { useThemeStore };
});
vi.mock('@/store/readerStore', () => ({
  useReaderStore: () => ({
    getView: () => mockView,
    getViewSettings: () => currentViewSettings,
    getViewState: () => ({}),
    getProgress: () => null,
    bookKeys: ['book-1'],
    setViewSettings: vi.fn(),
    recreateViewer: mockRecreateViewer,
  }),
}));
vi.mock('@/store/bookDataStore', () => {
  const stubs = () => ({ getConfig: () => liveConfig, getBookData: () => mockBookData });
  return bookDataStoreHooks(Object.assign(stubs, { getState: stubs }));
});
vi.mock('@/store/settingsStore', () => {
  const useSettingsStore = () => ({
    settings: SYNC_OFF,
    setSettingsDialogOpen: vi.fn(),
    setSettingsDialogBookKey: vi.fn(),
  });
  useSettingsStore.getState = () => ({ settings: { alwaysShowStatusBar: false } });
  return { useSettingsStore };
});
vi.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => (key: string) => key,
}));
vi.mock('@/hooks/useResponsiveSize', () => ({
  useResponsiveSize: (n: number) => n,
}));
vi.mock('@/helpers/settings', () => ({
  saveViewSettings: (...args: unknown[]) => mockSaveViewSettings(...args),
}));
vi.mock('@/app/reader/hooks/useBooksManager', () => ({
  default: () => ({ openParallelView: vi.fn() }),
}));
vi.mock('@/services/constants', () => ({
  MAX_ZOOM_LEVEL: 200,
  MIN_ZOOM_LEVEL: 50,
  ZOOM_STEP: 10,
  MAX_CONTRAST: 200,
  MIN_CONTRAST: 50,
  CONTRAST_STEP: 10,
}));
vi.mock('@/utils/style', () => ({ getStyles: vi.fn() }));
vi.mock('@/utils/nav', () => ({ navigateToLogin: vi.fn() }));
vi.mock('@/app/reader/hooks/useCapturedTurn', () => ({ applyPageTurnAttributes: vi.fn() }));
vi.mock('@/utils/config', () => ({ getMaxInlineSize: () => 720 }));
vi.mock('@/utils/window', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/window')>()),
  tauriHandleToggleFullScreen: vi.fn(),
}));

describe('ViewMenu fullscreen', () => {
  const requestFullscreen = vi.fn();

  const stubFullscreenApi = (enabled: boolean) => {
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: enabled });
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreen,
    });
  };

  beforeEach(() => {
    vi.clearAllMocks();
    requestFullscreen.mockResolvedValue(undefined);
    stubFullscreenApi(true);
  });

  afterEach(() => {
    cleanup();
    mockAppService.appPlatform = 'web';
  });

  it('offers Fullscreen in a web browser and enters it on tap (#6892)', async () => {
    const closeMenu = vi.fn();
    render(<ViewMenu bookKey='book-1' setIsDropdownOpen={closeMenu} />);

    fireEvent.click(screen.getByRole('menuitem', { name: /^Fullscreen/ }));

    await waitFor(() => expect(requestFullscreen).toHaveBeenCalledOnce());
    expect(closeMenu).toHaveBeenCalledWith(false);
  });

  it('hides Fullscreen in browsers without the Fullscreen API', () => {
    stubFullscreenApi(false);
    render(<ViewMenu bookKey='book-1' />);

    expect(screen.queryByRole('menuitem', { name: /^Fullscreen/ })).toBeNull();
  });

  it('hides Fullscreen in native mobile webviews', () => {
    mockAppService.appPlatform = 'tauri';
    render(<ViewMenu bookKey='book-1' />);

    expect(screen.queryByRole('menuitem', { name: /^Fullscreen/ })).toBeNull();
  });
});

describe('ViewMenu right-to-left pages toggle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSaveViewSettings.mockResolvedValue(undefined);
    mockView.book.dir = undefined;
    mockBookData.isFixedLayout = true;
    mockBookData.bookDoc.dir = undefined;
    mockBookData.bookDoc.rendition = { layout: 'pre-paginated' };
    currentViewSettings.writingMode = 'auto';
    currentViewSettings.vertical = false;
  });

  afterEach(() => {
    cleanup();
  });

  it('shows the toggle for fixed-layout books', () => {
    render(<ViewMenu bookKey='book-1' />);
    expect(screen.getByText('Right-to-Left Pages')).toBeTruthy();
  });

  it('hides the toggle for reflowable books', () => {
    mockBookData.isFixedLayout = false;
    mockBookData.bookDoc.rendition = { layout: 'reflowable' };

    render(<ViewMenu bookKey='book-1' />);
    expect(screen.queryByText('Right-to-Left Pages')).toBeNull();
  });

  it('switches an LTR book to RTL page order and recreates the viewer', async () => {
    render(<ViewMenu bookKey='book-1' />);

    fireEvent.click(screen.getByText('Right-to-Left Pages'));

    await waitFor(() => {
      expect(mockSaveViewSettings).toHaveBeenCalledWith(
        expect.anything(),
        'book-1',
        'writingMode',
        'horizontal-rl',
        true,
      );
      expect(mockView.book.dir).toBe('rtl');
      expect(mockRecreateViewer).toHaveBeenCalledWith(expect.anything(), 'book-1');
    });
  });

  it('switches a native RTL book back to LTR page order', async () => {
    mockBookData.bookDoc.dir = 'rtl';
    mockView.book.dir = 'rtl';

    render(<ViewMenu bookKey='book-1' />);

    fireEvent.click(screen.getByText('Right-to-Left Pages'));

    await waitFor(() => {
      expect(mockSaveViewSettings).toHaveBeenCalledWith(
        expect.anything(),
        'book-1',
        'writingMode',
        'horizontal-tb',
        true,
      );
      expect(mockView.book.dir).toBe('ltr');
      expect(mockRecreateViewer).toHaveBeenCalledWith(expect.anything(), 'book-1');
    });
  });
});

describe('ViewMenu gapless scrolling (#7219)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    currentViewSettings.scrolled = true;
    currentViewSettings.scrolledDirection = 'horizontal';
    currentViewSettings.webtoonMode = false;
    currentViewSettings.zoomLevel = 100;
    mockBookData.isFixedLayout = true;
  });

  afterEach(() => {
    cleanup();
    currentViewSettings.scrolled = false;
    currentViewSettings.scrolledDirection = 'vertical';
    currentViewSettings.webtoonMode = false;
  });

  it('removes the page gap without changing horizontal scrolling', () => {
    render(<ViewMenu bookKey='book-1' />);

    fireEvent.click(screen.getByText('Webtoon Mode'));

    expect(mockView.renderer.setAttribute).toHaveBeenCalledWith('scroll-gap', '0');
    expect(currentViewSettings.scrolledDirection).toBe('horizontal');
    expect(currentViewSettings.webtoonMode).toBe(true);
  });

  it('keeps pages gapless when switching from vertical to horizontal scrolling', () => {
    currentViewSettings.scrolledDirection = 'vertical';
    currentViewSettings.webtoonMode = true;
    render(<ViewMenu bookKey='book-1' />);

    fireEvent.click(screen.getByTitle('Horizontal Scrolling'));

    expect(currentViewSettings.scrolledDirection).toBe('horizontal');
    expect(currentViewSettings.webtoonMode).toBe(true);
    expect(mockView.renderer.setAttribute).not.toHaveBeenCalledWith('scroll-gap', '4');
  });

  it('still enters vertical scrolling when enabled from paginated reading', () => {
    currentViewSettings.scrolled = false;
    render(<ViewMenu bookKey='book-1' />);

    fireEvent.click(screen.getByText('Webtoon Mode'));

    expect(currentViewSettings.scrolled).toBe(true);
    expect(currentViewSettings.scrolledDirection).toBe('vertical');
    expect(mockView.renderer.setAttribute).toHaveBeenCalledWith('scroll-gap', '0');
  });
});

describe('ViewMenu layout', () => {
  beforeEach(() => {
    currentViewSettings.scrolled = false;
    currentViewSettings.scrolledDirection = 'vertical';
    currentViewSettings.spreadMode = 'auto';
    currentViewSettings.keepCoverSpread = true;
    mockBookData.isFixedLayout = true;
    mockBookData.book.format = 'PDF';
    mockBookData.bookDoc.rendition = { layout: 'pre-paginated' };
  });

  afterEach(() => {
    cleanup();
  });

  it('drops Paragraph and Speed Reading modes for fixed-layout books', () => {
    mockBookData.book.format = 'CBZ';
    render(<ViewMenu bookKey='book-1' />);
    expect(screen.queryByText('Paragraph Mode')).toBeNull();
    expect(screen.queryByText('Speed Reading Mode')).toBeNull();
  });

  it('keeps Speed Reading for a PDF, read in its pages (#8182)', () => {
    render(<ViewMenu bookKey='book-1' />);
    expect(screen.queryByText('Paragraph Mode')).toBeNull();
    expect(screen.getByText('Speed Reading Mode')).toBeTruthy();
  });

  it('keeps Paragraph and Speed Reading modes for reflowable books', () => {
    mockBookData.isFixedLayout = false;
    mockBookData.bookDoc.rendition = { layout: 'reflowable' };
    render(<ViewMenu bookKey='book-1' />);
    expect(screen.getByText('Paragraph Mode')).toBeTruthy();
    expect(screen.getByText('Speed Reading Mode')).toBeTruthy();
  });

  it.each([
    'Vertical Scrolling',
    'Horizontal Scrolling',
  ])('disables Separate Cover Page in %s mode (#7129)', (layout) => {
    render(<ViewMenu bookKey='book-1' />);

    fireEvent.click(screen.getByTitle(layout));

    const separateCoverButton = screen.getByText('Separate Cover Page').closest('button');
    expect(separateCoverButton?.disabled).toBe(true);
  });

  it('lists what the reader does with a book, reading tools folded away', () => {
    mockBookData.isFixedLayout = false;
    mockBookData.bookDoc.rendition = { layout: 'reflowable' };
    render(<ViewMenu bookKey='book-1' showWebTools />);
    const folded = document.querySelector('details')!;
    expect(folded.open).toBe(false);
    expect(
      Array.from(folded.querySelectorAll('[role="menuitem"]'), (el) => el.textContent),
    ).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Auto Scroll'),
        expect.stringContaining('Paragraph Mode'),
        expect.stringContaining('Speed Reading Mode'),
        'Instant {{action}}',
        'Proofread',
      ]),
    );
    const own = screen
      .getAllByRole('menuitem')
      .filter((el) => !folded.contains(el))
      .map((el) => el.textContent);
    expect(own).toEqual(
      ['Fullscreen', 'Share Book', 'About This Book', 'Sign in to Sync', 'Settings'].map((label) =>
        expect.stringContaining(label),
      ),
    );
  });

  // These are in the Aa panel or the library's menu, or were never of use here.
  it.each([
    'Scrolled Mode',
    'Auto Mode',
    'Reading Statistics',
    'Vocabulary',
    'Account',
    'Reload Page',
    'About Cozy Reader',
  ])('no longer has %s', (label) => {
    mockBookData.isFixedLayout = false;
    render(<ViewMenu bookKey='book-1' showWebTools />);
    expect(screen.queryByText(label)).toBeNull();
  });

  it('keeps the page controls of a PDF together at the top', () => {
    render(<ViewMenu bookKey='book-1' />);
    const labels = screen.getAllByRole('menuitem').map((el) => el.textContent);
    expect(labels.slice(0, 5)).toEqual([
      'Separate Cover Page',
      'Right-to-Left Pages',
      'Lock Horizontal Panning',
      'Apply Theme Colors',
      'Webtoon Mode',
    ]);
  });
});

// The details once opened from the sidebar's book card. The reader holds the
// Book taken when it was opened, whose page count is the last session's, or
// missing on a first read (#5516).
describe('ViewMenu About This Book', () => {
  afterEach(() => {
    cleanup();
    liveConfig.progress = undefined;
  });

  it.each([
    ['the live page count', [42, 317]],
    ['the book as it is before the view reports one', undefined],
  ])('shows %s', (_label, progress) => {
    liveConfig.progress = progress;
    const show = vi.fn(() => true);
    eventDispatcher.onSync('show-book-details', show);
    render(<ViewMenu bookKey='book-1' />);
    fireEvent.click(screen.getByRole('menuitem', { name: 'About This Book' }));
    eventDispatcher.offSync('show-book-details', show);
    expect((show.mock.calls as unknown as [CustomEvent][])[0]![0].detail).toEqual(
      progress ? { ...mockBookData.book, progress } : mockBookData.book,
    );
  });
});

// #7575: in paginated mode Auto Scroll wipes each page in, down horizontal
// lines and across vertical ones. Fixed-layout books keep it scrolled-only.
describe('ViewMenu Auto Scroll in paginated mode (#7575)', () => {
  // A disabled MenuItem drops its menuitem role, so find it by its label.
  const autoScrollItem = () => screen.getByText('Auto Scroll').closest('button')!;

  beforeEach(() => {
    vi.clearAllMocks();
    currentViewSettings.scrolled = false;
    currentViewSettings.vertical = false;
    mockBookData.isFixedLayout = false;
    mockBookData.bookDoc.rendition = { layout: 'reflowable' };
  });

  afterEach(() => {
    cleanup();
    currentViewSettings.vertical = false;
    mockBookData.isFixedLayout = true;
    mockBookData.bookDoc.rendition = { layout: 'pre-paginated' };
  });

  it('offers Auto Scroll for a paginated horizontal book', () => {
    render(<ViewMenu bookKey='book-1' />);
    expect(autoScrollItem().disabled).toBe(false);
  });

  it('offers Auto Scroll for a paginated vertical book', () => {
    currentViewSettings.vertical = true;
    render(<ViewMenu bookKey='book-1' />);
    expect(autoScrollItem().disabled).toBe(false);
  });

  it('keeps Auto Scroll scrolled-only for fixed-layout books', () => {
    mockBookData.isFixedLayout = true;
    render(<ViewMenu bookKey='book-1' />);
    expect(autoScrollItem().disabled).toBe(true);
  });
});
