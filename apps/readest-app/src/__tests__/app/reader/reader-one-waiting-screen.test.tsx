// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  libraryLoaded: false,
  finish: vi.fn(),
  start: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ back: vi.fn() }) }));
vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ appService: null }) }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (key: string) => key }));
vi.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ onUpdateInsets: vi.fn() }) }));
vi.mock('@/hooks/useLibrary', () => ({ useLibrary: () => ({ libraryLoaded: h.libraryLoaded }) }));
vi.mock('@/hooks/useScreenWakeLock', () => ({ useScreenWakeLock: vi.fn() }));
vi.mock('@/app/reader/hooks/useScreenBrightness', () => ({ useScreenBrightness: vi.fn() }));
vi.mock('@/hooks/useTransferQueue', () => ({ useTransferQueue: vi.fn() }));
vi.mock('@/hooks/useReplicaPull', () => ({ useReplicaPull: vi.fn() }));
vi.mock('@/store/settingsStore', () => ({
  useSettingsStore: () => ({ settings: { globalReadSettings: {} } }),
}));
vi.mock('@/styles/fonts', () => ({ mountAdditionalFonts: vi.fn() }));
vi.mock('@/utils/open', () => ({ interceptWindowOpen: vi.fn() }));
vi.mock('@/utils/time', () => ({ initDayjs: vi.fn() }));
vi.mock('@/components/AboutWindow', () => ({ AboutWindow: () => null }));
vi.mock('@/components/stats/ReadingStatsDialog', () => ({ default: () => null }));
vi.mock('@/components/vocabulary/VocabularyDialog', () => ({ VocabularyDialog: () => null }));
vi.mock('@/components/KeyboardShortcutsHelp', () => ({ KeyboardShortcutsHelp: () => null }));
vi.mock('@/components/UpdaterWindow', () => ({ UpdaterWindow: () => null }));
vi.mock('@/components/Toast', () => ({ Toast: () => null }));
vi.mock('@/app/reader/components/ProofreadRules', () => ({ ProofreadRulesManager: () => null }));
vi.mock('@/app/reader/components/ReaderContent', () => ({ default: () => null }));
vi.mock('@/services/cozyPrivacy', async (original) => ({
  ...(await original<object>()),
  isCozyPrivateMode: () => true,
}));
vi.mock('@/services/cozyVerseWait', () => ({ VERSE_WAIT_MS: 8000, startVerseWait: h.start }));

import Reader from '@/app/reader/components/Reader';
import { useReaderStore } from '@/store/readerStore';

type ViewStates = ReturnType<typeof useReaderStore.getState>['viewStates'];
const setBook = (state: object | null) =>
  act(() =>
    useReaderStore.setState({
      bookKeys: ['book-1'],
      viewStates: (state ? { 'book-1': state } : {}) as ViewStates,
    }),
  );

afterEach(() => {
  cleanup();
  h.libraryLoaded = false;
  vi.clearAllMocks();
});

it('one waiting screen lasts from entering the reader to the first page', () => {
  h.start.mockReturnValue(h.finish);
  const view = render(<Reader />);
  expect(h.start).toHaveBeenCalledOnce();

  // The library is loaded; the book's file, then its view, are still loading.
  setBook({ loading: true, inited: false, error: null });
  h.libraryLoaded = true;
  view.rerender(<Reader />);
  setBook({ loading: false, inited: false, error: null, viewSettings: {} });
  expect(h.start).toHaveBeenCalledOnce();
  expect(h.finish).not.toHaveBeenCalled();

  setBook({ loading: false, inited: true, error: null, viewSettings: {} });
  expect(h.finish).toHaveBeenCalledOnce();

  // Closing the book clears its view before the library shows: nothing to wait for.
  setBook(null);
  expect(h.start).toHaveBeenCalledOnce();
});

it('a book that cannot be opened ends the wait', () => {
  h.start.mockReturnValue(h.finish);
  h.libraryLoaded = true;
  setBook({ loading: true, inited: false, error: null });
  render(<Reader />);
  expect(h.start).toHaveBeenCalledOnce();
  setBook({ loading: false, inited: false, error: 'Failed to load book.' });
  expect(h.finish).toHaveBeenCalledOnce();
});
