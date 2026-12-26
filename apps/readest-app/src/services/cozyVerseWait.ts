// The waiting screen shared by all our sites. It is loaded from its one source rather than
// copied, so a change there shows here too. It blocks the page while it is shown.

type VerseWait = {
  (options: { timeout?: number; delay?: number; index?: number }): () => void;
  count: number;
};
declare global {
  interface Window {
    clcVerseWait?: VerseWait;
  }
}

const SOURCE = 'https://linfamily.pages.dev/dx/verse-wait.js';
/** Where the previous page of one longer wait leaves its verse (see also api/cozy/entry). */
export const VERSE_KEY = 'cozy.verse';
const CARRY_MS = 15_000;
/** A longer wait gives the page back. */
export const VERSE_WAIT_MS = 8000;

let script: Promise<VerseWait> | undefined;
let shown = -1;

const load = () => {
  script ??= new Promise<VerseWait>((resolve, reject) => {
    const element = document.createElement('script');
    element.src = SOURCE;
    // Isolated pages accept a script of another site only when it is asked for with CORS.
    element.crossOrigin = 'anonymous';
    element.onload = () =>
      window.clcVerseWait ? resolve(window.clcVerseWait) : reject(new Error('verse wait missing'));
    element.onerror = () => {
      element.remove();
      reject(new Error('verse wait unavailable'));
    };
    document.head.append(element);
  }).catch((error) => {
    script = undefined;
    throw error;
  });
  return script;
};

const takeCarried = () => {
  const [index, at] = (sessionStorage.getItem(VERSE_KEY) ?? '').split(':').map(Number);
  sessionStorage.removeItem(VERSE_KEY);
  return at && Date.now() - at < CARRY_MS ? index! : -1;
};

/** Keeps the verse on screen the same on the next page of ours. */
export const carryVerse = () => {
  if (shown >= 0) sessionStorage.setItem(VERSE_KEY, `${shown}:${Date.now()}`);
};

/** Shows the waiting screen until the returned function is called, for VERSE_WAIT_MS at most. */
export function startVerseWait(onUnavailable: () => void): () => void {
  let ended = false;
  let finish: (() => void) | undefined;
  load().then(
    (wait) => {
      if (ended) return;
      const carried = takeCarried();
      shown = carried >= 0 ? carried : Math.floor(Math.random() * wait.count);
      finish = wait({
        index: shown,
        timeout: VERSE_WAIT_MS,
        ...(carried >= 0 && { delay: 0 }),
      });
    },
    () => {
      if (!ended) onUnavailable();
    },
  );
  return () => {
    ended = true;
    finish?.();
  };
}
