import { readFileSync } from 'node:fs';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ReaderAssistantPanel from '@/app/reader/components/ReaderAssistantPanel';
import { READER_ASSISTANT_SELECTION } from '@/services/readerAssistant';
import { useSettingsStore } from '@/store/settingsStore';
import { eventDispatcher } from '@/utils/event';

vi.mock('@/context/EnvContext', () => ({ useEnv: () => ({ envConfig: {}, appService: null }) }));
vi.mock('@/hooks/useTranslation', () => ({ useTranslation: () => (s: string) => s }));
vi.mock('@/store/readerProgressStore', () => ({
  getBookProgress: () => ({ sectionLabel: 'Ruth 1' }),
}));
vi.mock('@/services/cozyFirebase', () => ({
  cozyFirebase: async () => ({
    auth: { authStateReady: async () => {}, currentUser: { getIdToken: async () => 'login' } },
  }),
}));
const google = vi.fn();
vi.mock('@/services/translators/providers/google', () => ({
  googleProvider: { translate: (...args: unknown[]) => google(...args) },
}));

let last4: string | null;
let questions: { mode: string; word: string; language?: string }[];
const dialog = () => document.querySelector<HTMLDialogElement>('#explainDlg')!;
const select = (text: string) =>
  act(async () => {
    await eventDispatcher.dispatch(READER_ASSISTANT_SELECTION, { bookKey: 'b', text });
  });

describe('ReaderAssistantPanel', () => {
  beforeEach(() => {
    localStorage.clear();
    last4 = null;
    questions = [];
    google.mockReset().mockResolvedValue(['譯文']);
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
    // The browser would load the vendored engine from public/.
    vi.spyOn(document.head, 'append').mockImplementation((element) => {
      if (element instanceof HTMLScriptElement)
        new Function(readFileSync('public/vendor/pinky-l/assistant.v1.js', 'utf8'))();
      (element as HTMLScriptElement).onload?.(new Event('load'));
    });
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body));
      if (body.action === 'status') return Response.json({ available: true, last4 });
      questions.push(body.question);
      return Response.json({ message: '解釋' });
    });
    render(<ReaderAssistantPanel bookKey='b' bookTitle='Book' />);
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('translates for free without a key, and leads to the key settings', async () => {
    await select(` ${'a'.repeat(400)} `);
    await waitFor(() => expect(dialog().textContent).toContain('譯文'));
    expect(google).toHaveBeenCalledWith(['a'.repeat(320)], 'AUTO', 'zh-TW');
    expect(questions).toEqual([]);
    expect(dialog().textContent).toContain('Book · Ruth 1');

    act(() => screen.getByText('設定我的金鑰').click());
    expect(dialog().open).toBe(false);
    expect(useSettingsStore.getState()).toMatchObject({
      requestedPanel: 'AI',
      isSettingsDialogOpen: true,
    });
  });

  it('translates Chinese into English', async () => {
    await select('起初');
    await waitFor(() => expect(google).toHaveBeenCalledWith(['起初'], 'AUTO', 'en'));
  });

  it('explains with the key as soon as there is one', async () => {
    await select('first');
    await waitFor(() => expect(dialog().textContent).toContain('譯文'));
    last4 = 'abcd';
    await select('hesed');
    await waitFor(() => expect(dialog().textContent).toContain('解釋'));
    await waitFor(() => expect(questions).toMatchObject([{ mode: 'explain', word: 'hesed' }]));
    expect(document.querySelectorAll('#explainDlg')).toHaveLength(1);
    expect(screen.queryByText('設定我的金鑰')).toBeNull();
  });

  it('asks the AI to translate only when Google refuses', async () => {
    last4 = 'abcd';
    google.mockRejectedValue(new Error('429'));
    await select('hesed');
    await waitFor(() => expect(questions).toHaveLength(1));
    await waitFor(() =>
      expect(document.querySelector<HTMLButtonElement>('#translateGo')!.disabled).toBe(false),
    );
    act(() => document.querySelector<HTMLButtonElement>('#translateGo')!.click());
    await waitFor(() =>
      expect(questions[1]).toMatchObject({ mode: 'translate', language: 'zh-TW' }),
    );
  });

  it('sends nothing while sharing is unticked', async () => {
    localStorage.setItem('pinky-l:share-selection', 'off');
    last4 = 'abcd';
    await select('secret');
    await waitFor(() => expect(dialog().textContent).toContain('已停止分享選字'));
    expect(questions).toEqual([]);
    expect(google).not.toHaveBeenCalled();
  });
});
