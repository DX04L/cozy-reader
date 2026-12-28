import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { openPinky } from '@/services/pinkyAssistant';

const login = vi.hoisted(() => ({ token: 'login' as string | null }));
vi.mock('@/services/cozyFirebase', () => ({
  cozyFirebase: async () => ({
    auth: {
      authStateReady: async () => {},
      get currentUser() {
        return login.token ? { getIdToken: async () => login.token } : null;
      },
    },
  }),
}));

const google = vi.hoisted(() => vi.fn());
vi.mock('@/services/translators/providers/google', () => ({
  googleProvider: { translate: google },
}));

const ask = vi.fn(async (_url: string, _init: RequestInit) =>
  Response.json({ ok: true, message: '這是解釋' }),
);
const sent = () => ask.mock.calls.map(([, init]) => JSON.parse(String(init.body)));
const $ = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector<T>(`.pinky-engine ${selector}`)!;
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('Pinky-L in the reader', () => {
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    };
    HTMLMediaElement.prototype.play = async () => {};
    HTMLMediaElement.prototype.pause = () => {};
    vi.stubGlobal('fetch', ask);
    // The real vendored engine, run when the page would have loaded it.
    const append = document.head.append.bind(document.head);
    vi.spyOn(document.head, 'append').mockImplementation((node) => {
      append(node as Node);
      if (node instanceof HTMLScriptElement)
        new Function(readFileSync('public/pinky-l/assistant.v1.js', 'utf8'))();
      setTimeout(() => (node as HTMLElement).onload?.(new Event('load')));
    });
  });
  beforeEach(async () => {
    localStorage.clear();
    login.token = 'login';
    ask.mockClear();
    google.mockReset().mockResolvedValue(['奇異恩典']);
  });

  it('explains the selection straight away, with the Cozy Reader login', async () => {
    await openPinky(`  ${'字'.repeat(400)} `);
    await settle();
    expect($<HTMLDialogElement>('dialog').open).toBe(true);
    expect(sent()).toMatchObject([{ word: '字'.repeat(320), mode: 'explain' }]);
    expect(ask.mock.calls[0]![0]).toBe('/api/cozy/pinky');
    expect(ask.mock.calls[0]![1].headers).toMatchObject({ Authorization: 'Bearer login' });
    expect($('#helperThread').textContent).toContain('這是解釋');
    expect($<HTMLInputElement>('.pinky-share input').checked).toBe(true);
  });

  it('translates a foreign passage into Chinese by default', async () => {
    await openPinky('Amazing grace');
    await settle();
    $<HTMLButtonElement>('#translateGo').click();
    await settle();
    expect(google).toHaveBeenCalledWith(['Amazing grace'], 'AUTO', 'zh-TW');
    expect($('#helperThread').textContent).toContain('奇異恩典');
    expect(sent().map(({ mode }) => mode)).toEqual(['explain']);
    // Google turned us away: the AI translates.
    google.mockRejectedValueOnce(new Error('429'));
    $<HTMLButtonElement>('#translateGo').click();
    await settle();
    expect(sent().at(-1)).toMatchObject({ mode: 'translate', language: 'zh' });
    await openPinky('奇異恩典');
    expect($<HTMLSelectElement>('#translateLang').value).toBe('en');
  });

  it('sends nothing once sharing is unticked, until it is ticked again', async () => {
    await openPinky();
    await settle();
    const tick = $<HTMLInputElement>('.pinky-share input');
    tick.click();
    await openPinky('secret');
    await settle();
    expect(ask).not.toHaveBeenCalled();
    expect($('dialog').textContent).not.toContain('secret');
    tick.click();
    await settle();
    expect(sent()).toMatchObject([{ word: 'secret' }]);
  });

  it('asks to sign in without a login', async () => {
    login.token = null;
    await openPinky('word');
    await settle();
    expect(ask).not.toHaveBeenCalled();
    expect($('#explainHint').textContent).toBe('請先登入 Cozy Reader。');
  });
});
