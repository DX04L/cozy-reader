// Pinky-L in the reader: LinFamily's own assistant dialog, asked with the Cozy Reader login.
import { cozyFirebase } from './cozyFirebase';
import { googleProvider } from './translators/providers/google';

const ENGINE = '/pinky-l/assistant.v1';
const AVATAR = '/pinky-l/pinky-l.webp';
const API = '/api/cozy/pinky';
export const MAX_SHARED_LENGTH = 320;
// On unless the reader unticked it on this device (owner, 2026-12).
const SHARE_SELECTION_KEY = 'pinky-l:share-selection';
const TITLE = 'Pinky-L 閱讀助手';
const WELCOME =
  '你好！我是 Pinky-L。你可以問我問題，也可以在書裡選取文字後點 Pinky-L，請我解釋或翻譯。';

type Payload = Record<string, unknown>;
type RequestOptions = { signal: AbortSignal; retry?: boolean };
type Assistant = { open: (word: string, fixedAnswer?: string) => void };
type Face = { el: Element; wake: () => void; hold: () => void; talk: () => void };
type PinkyWindow = Window & {
  PinkyLAssistant?: {
    mount: (options: {
      role: string;
      request: (payload: Payload, options: RequestOptions) => Promise<{ message: string }>;
      transcribe: (
        audio: Blob,
        options: { mime: string; signal: AbortSignal },
      ) => Promise<{ message: string }>;
      ttsUrl: (text: string, language: string) => string;
      createFace: () => Face;
      preferenceKey: string;
    }) => Assistant;
  };
};

const ERRORS: Record<string, string> = {
  missing_token: '請先登入 Cozy Reader。',
  invalid_token: '登入已過期，請重新登入 Cozy Reader。',
  email_unverified: '請使用已驗證的 Google 帳號。',
  not_member: '這個帳號不能使用 Pinky-L。',
  daily_limit: '今天的解釋和討論次數用完了，明天可以再問。翻譯仍可使用。',
  rate_limit: '問得有點快，請稍等一分鐘再試。',
};

const loginToken = async (retry?: boolean) => {
  const { auth } = await cozyFirebase();
  await auth.authStateReady();
  return auth.currentUser?.getIdToken(retry);
};

async function ask(payload: Payload, { signal, retry }: RequestOptions) {
  const token = await loginToken(retry).catch(() => undefined);
  if (!token) throw new Error(ERRORS['missing_token']);
  const response = await fetch(API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
    signal,
  });
  const answer = (await response.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    message?: string;
  };
  if (!answer.ok || typeof answer.message !== 'string')
    throw new Error(ERRORS[answer.error ?? ''] ?? 'AI 暫時無法回答，請再試一次。');
  return { message: answer.message };
}

/**
 * Translates with Google Translate, which costs nothing, and asks the AI only when Google
 * refuses: its free endpoint is unofficial and at times turns a caller away.
 */
async function answer(payload: Payload, options: RequestOptions) {
  if (payload['mode'] === 'translate') {
    const language = payload['language'] === 'zh' ? 'zh-TW' : String(payload['language']);
    try {
      const [message] = await googleProvider.translate([String(payload['word'])], 'AUTO', language);
      if (message) return { message };
    } catch {}
  }
  return ask(payload, options);
}

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** The artwork has a blank visor; the eyes are drawn over it, as in onboarding.v1.js. */
const createFace = (): Face => {
  const holder = document.createElement('span');
  holder.innerHTML = `<svg viewBox="0 0 120 106"><image href="${AVATAR}" width="120" height="106" preserveAspectRatio="none"/><ellipse cx="42" cy="64" rx="13" ry="10" fill="#ff3b84"/><ellipse cx="79" cy="64" rx="13" ry="10" fill="#ff3b84"/></svg>`;
  const still = () => {};
  return { el: holder, wake: still, hold: still, talk: still };
};

export const isSelectionShared = () => {
  try {
    return localStorage.getItem(SHARE_SELECTION_KEY) !== 'off';
  } catch {
    return true;
  }
};

const loadEngine = () =>
  Promise.all([
    new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `${ENGINE}.js`;
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        reject(new Error('Pinky-L not loaded'));
      };
      document.head.append(script);
    }),
    new Promise<void>((resolve, reject) => {
      const styles = document.createElement('link');
      styles.rel = 'stylesheet';
      styles.href = `${ENGINE}.css`;
      styles.onload = () => resolve();
      styles.onerror = () => {
        styles.remove();
        reject(new Error('Pinky-L not loaded'));
      };
      document.head.append(styles);
    }),
  ]);

/** The selection the dialog was opened on, whether or not it was shared. */
let selection = '';

async function mount() {
  await loadEngine();
  const assistant = (window as PinkyWindow).PinkyLAssistant!.mount({
    role: '閱讀助手',
    request: answer,
    transcribe: async (audio, { mime, signal }) =>
      ask({ mode: 'transcribe', audio: await toBase64(audio), mime }, { signal }),
    ttsUrl: (q, lang) => `${API}?${new URLSearchParams({ q, lang })}`,
    createFace,
    preferenceKey: 'pinky-l-auto:ebook',
  });
  const dialog = document.querySelector('.pinky-engine dialog')!;
  // Foreign-language books are read in translation, so Chinese comes first.
  const language = dialog.querySelector<HTMLSelectElement>('#translateLang')!;
  language.prepend(new Option('中文', 'zh'));

  const share = document.createElement('label');
  share.className = 'pinky-share';
  const tick = document.createElement('input');
  tick.type = 'checkbox';
  share.append(
    tick,
    `打開時直接傳送選取的文字（最多 ${MAX_SHARED_LENGTH} 字），不會傳送整本書。翻譯使用 Google 翻譯`,
  );
  dialog.append(share);

  const show = () => {
    tick.checked = isSelectionShared();
    const text = tick.checked ? selection : '';
    language.value = /[\u3400-\u9fff]/.test(text) ? 'en' : 'zh';
    if (text) assistant.open(text);
    else assistant.open(TITLE, WELCOME);
  };
  tick.onchange = () => {
    try {
      localStorage.setItem(SHARE_SELECTION_KEY, tick.checked ? 'on' : 'off');
    } catch {}
    // What was sent can't be taken back, so unticking counts from the next time.
    if (tick.checked && selection) show();
  };
  return show;
}

let mounted: ReturnType<typeof mount> | null = null;

/** Opens Pinky-L, straight on the selected text when there is one. */
export async function openPinky(text = '') {
  selection = text.trim().slice(0, MAX_SHARED_LENGTH);
  mounted ??= mount().catch((error) => {
    mounted = null;
    throw error;
  });
  (await mounted)();
}
