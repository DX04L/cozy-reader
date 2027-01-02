// The AI assistant in the reader: the shared assistant dialog (public/vendor/pinky-l, never edited
// here) under its own name. Translation is free for everyone; the rest uses the reader's own key.
import { cozyFirebase } from './cozyFirebase';
import { googleProvider } from './translators/providers/google';
import {
  MAX_SHARED_LENGTH,
  type AiKeyStatus,
  type AssistantQuestion,
  type AssistantRefusal,
} from './cozyAssistantTypes';

const ENGINE = '/vendor/pinky-l/assistant.v1';
const API = '/api/cozy/assistant';
const NAME = 'AI 助理';
// On unless the reader unticked it on this device (owner, 2026-12).
const SHARE_SELECTION_KEY = 'pinky-l:share-selection';

const MESSAGES: Record<AssistantRefusal, string> = {
  signed_out: '請先登入 Cozy Reader。',
  not_adult: 'Google 規定滿 18 歲才能使用 Gemini API。',
  bad_request: '這個問題無法送出，請換個方式再試。',
  not_configured: '還沒有可用的 Gemini 金鑰，請到「設定 → AI 助理」設定。',
  key: 'Google 不接受這組金鑰，請到「設定 → AI 助理」檢查或更換。',
  quota: '這組金鑰目前的額度用完了，請稍後再試。翻譯仍可使用。',
  model: 'AI 模型暫時無法使用，請稍後再試。',
  timeout: '等待回答逾時，請再試一次。',
  unavailable: 'AI 暫時無法回答，請再試一次。',
};

/** Its message can be shown to the reader. */
export class AssistantRequestError extends Error {
  constructor(
    readonly reason: AssistantRefusal,
    /** The dialog offers to sign in on 401. */
    readonly status?: number,
  ) {
    super(MESSAGES[reason] ?? MESSAGES.unavailable);
  }
}

async function call<T>(body: object, signal?: AbortSignal, renewLogin?: boolean): Promise<T> {
  const { auth } = await cozyFirebase();
  await auth.authStateReady();
  const token = await auth.currentUser?.getIdToken(renewLogin);
  if (!token) throw new AssistantRequestError('signed_out', 401);
  const response = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
    signal,
  });
  const answer = (await response.json().catch(() => ({}))) as T & { error?: AssistantRefusal };
  if (!response.ok) throw new AssistantRequestError(answer.error ?? 'unavailable', response.status);
  return answer;
}

export const loadAiKeyStatus = () => call<AiKeyStatus>({ action: 'status' });
export const saveAiKey = (key: string, adult: boolean) =>
  call<AiKeyStatus>({ action: 'save', key, adult });
export const forgetAiKey = () => call<AiKeyStatus>({ action: 'forget' });

type Options = { signal: AbortSignal; retry?: boolean };
type Assistant = {
  open: (word: string, fixedAnswer?: string | null, context?: { contextLabel?: string }) => void;
  close: () => void;
  destroy: () => void;
};
type AssistantWindow = Window & {
  PinkyLAssistant?: { mount: (options: object) => Assistant };
};

/**
 * Translates with Google Translate, which costs nothing, and asks the AI only when Google
 * refuses: its free endpoint is unofficial and at times turns a caller away.
 */
async function answer(question: AssistantQuestion, hasKey: boolean, { signal, retry }: Options) {
  if (question.mode === 'translate') {
    try {
      const [message] = await googleProvider.translate(
        [question.word],
        'AUTO',
        question.language ?? 'zh-TW',
      );
      if (message) return { message };
    } catch {}
    if (!hasKey) throw new Error('Google 翻譯暫時沒有回應，請稍後再試。');
  }
  return call<{ message: string }>({ action: 'ask', question }, signal, retry);
}

export const isSelectionShared = () => {
  try {
    return localStorage.getItem(SHARE_SELECTION_KEY) !== 'off';
  } catch {
    return true;
  }
};
const shareSelection = (share: boolean) => {
  try {
    localStorage.setItem(SHARE_SELECTION_KEY, share ? 'on' : 'off');
  } catch {}
};

const load = <T extends HTMLScriptElement | HTMLLinkElement>(element: T) =>
  new Promise<void>((resolve, reject) => {
    element.onload = () => resolve();
    element.onerror = () => {
      element.remove();
      reject(new Error('Assistant not loaded'));
    };
    document.head.append(element);
  });
let engine: Promise<unknown> | null = null;
const loadEngine = () => {
  engine ??= Promise.all([
    load(Object.assign(document.createElement('script'), { src: `${ENGINE}.js` })),
    load(
      Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `${ENGINE}.css` }),
    ),
  ]).catch((error) => {
    engine = null;
    throw error;
  });
  return engine;
};

let mounted: { assistant: Assistant; hasKey: boolean } | null = null;
let openKeySettings = () => {};

function mount(hasKey: boolean): Assistant {
  const assistant = (window as AssistantWindow).PinkyLAssistant!.mount({
    role: '閱讀助手',
    presentation: {
      name: NAME,
      label: NAME,
      explainLabel: '解釋',
      layout: 'side-panel',
      hideAvatar: true,
    },
    aiEnabled: hasKey,
    translationLanguage: 'zh-TW',
    defaultAutoRead: false,
    preferenceKey: 'ai-assistant-auto',
    selectionConsent: {
      get: isSelectionShared,
      set: shareSelection,
      label: `傳送選取的文字（最多 ${MAX_SHARED_LENGTH} 字，不含書名和整本書）。翻譯用 Google 翻譯，解釋用你的 Gemini`,
    },
    request: (question: AssistantQuestion, options: Options) => answer(question, hasKey, options),
    signIn: () => window.location.assign('/auth'),
  });
  if (!hasKey) {
    const setup = document.createElement('div');
    setup.className = 'assistant-setup';
    const text = document.createElement('p');
    text.textContent = '翻譯可以直接用。想要解釋和討論，需要自己的 Gemini 金鑰，可以免費申請。';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = '設定我的金鑰';
    button.onclick = () => {
      assistant.close();
      openKeySettings();
    };
    setup.append(text, button);
    document.querySelector('.pinky-engine dialog')!.append(setup);
  }
  return assistant;
}

/** Opens the assistant, straight on the selected text when there is one. */
export async function openAssistant({
  text = '',
  context,
  onKeySettings,
}: {
  text?: string;
  context?: string;
  onKeySettings: () => void;
}) {
  openKeySettings = onKeySettings;
  const [status] = await Promise.all([
    // Without an answer (signed out, offline) translation still works.
    loadAiKeyStatus().catch(() => null),
    loadEngine(),
  ]);
  const hasKey = !!status?.last4;
  if (mounted?.hasKey !== hasKey) {
    mounted?.assistant.destroy();
    mounted = { assistant: mount(hasKey), hasKey };
  }
  const selection = text.trim().slice(0, MAX_SHARED_LENGTH);
  // Chinese is read in the original, other languages in translation.
  const language = document.querySelector<HTMLSelectElement>('.pinky-engine #translateLang')!;
  language.value = /[\u3400-\u9fff]/.test(selection) ? 'en' : 'zh-TW';
  const welcome = hasKey
    ? '可以直接問我問題，也可以在書裡選取文字後點「AI 助理」，請我解釋或翻譯。'
    : '在書裡選取文字後點「AI 助理」，就能翻譯。';
  mounted!.assistant.open(selection, selection ? null : welcome, { contextLabel: context });
}
