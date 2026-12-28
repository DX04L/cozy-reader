// The waiting screen shared by all our sites. It is loaded from its one source rather than
// copied, so a change there shows here too. It blocks the page while it is shown.
import { getThemeCode } from '@/utils/style';
import { isCozyPrivateMode } from './cozyPrivacy';
import {
  CARD_KEY,
  CARRY_MS,
  COVER_ID,
  NEXT_CARD_KEY,
  VERSE_KEY,
  VERSE_WAIT_MS,
  type VerseCard,
} from './cozyVerseCover';

type VerseWait = {
  (options: { timeout?: number; delay?: number; index?: number }): () => void;
  build(index: number): HTMLElement;
  count: number;
};
declare global {
  interface Window {
    clcVerseWait?: VerseWait;
  }
}

const SOURCE = 'https://linfamily.pages.dev/dx/verse-wait.js';
/** Long enough for a wait that follows at once to go on with the same screen. */
const COVER_HOLD_MS = 200;
const FADE_MS = 250;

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

const anyVerse = (wait: VerseWait) => Math.floor(Math.random() * wait.count);
const cardOf = (wait: VerseWait, index: number) =>
  JSON.stringify({
    index,
    html: wait.build(index).outerHTML,
    bg: getThemeCode().bg,
  } satisfies VerseCard);

/** Leaves a waiting screen, with another verse, for the first frame of the next visit. */
const prepareNextCard = () =>
  load().then(
    (wait) => localStorage.setItem(NEXT_CARD_KEY, cardOf(wait, anyVerse(wait))),
    () => {},
  );

const takeCarried = () => {
  const [index, at] = (sessionStorage.getItem(VERSE_KEY) ?? '').split(':').map(Number);
  sessionStorage.removeItem(VERSE_KEY);
  return at && Date.now() - at < CARRY_MS ? index! : -1;
};

const cover = () => document.getElementById(COVER_ID);
const readCard = () => JSON.parse(sessionStorage.getItem(CARD_KEY) ?? 'null') as VerseCard | null;
const currentVerse = () => (cover() ? (readCard()?.index ?? -1) : shown);

/** Keeps the waiting screen the same on the next page of ours. */
export const carryVerse = () => {
  const index = currentVerse();
  if (index >= 0) sessionStorage.setItem(VERSE_KEY, `${index}:${Date.now()}`);
};

/** Has a site's page, on the way to our next one, show the same waiting screen. */
export const withVerse = (address: string) => {
  const index = currentVerse();
  if (index < 0) return address;
  const url = new URL(address);
  url.searchParams.set('verse', String(index));
  url.searchParams.set('bg', getThemeCode().bg.replace('#', ''));
  return url.href;
};

let holds = 0;
let leaving: ReturnType<typeof setTimeout> | undefined;
/**
 * Keeps the waiting screen that this page started with (cozyVerseCover.ts) until the returned
 * function is called. Undefined when there is none.
 */
export function holdVerseCover(): (() => void) | undefined {
  const element = cover();
  if (!element) {
    // Pages can pass too quickly for a wait of their own to leave one.
    if (isCozyPrivateMode() && !localStorage.getItem(NEXT_CARD_KEY)) void prepareNextCard();
    return undefined;
  }
  holds += 1;
  clearTimeout(leaving);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    if (holds > 0) return;
    leaving = setTimeout(() => {
      // From here on, a new wait gets a screen of its own.
      element.removeAttribute('id');
      element.dataset['verseLeaving'] = '';
      element.style.pointerEvents = 'none';
      element.style.opacity = '0';
      setTimeout(() => element.remove(), FADE_MS);
      void prepareNextCard();
    }, COVER_HOLD_MS);
  };
}

/** Shows the waiting screen until the returned function is called, for VERSE_WAIT_MS at most. */
export function startVerseWait(onUnavailable: () => void): () => void {
  const release = holdVerseCover();
  if (release) return release;
  let ended = false;
  let finish: (() => void) | undefined;
  load().then(
    (wait) => {
      if (ended) return;
      const carried = takeCarried();
      shown = carried >= 0 ? carried : anyVerse(wait);
      sessionStorage.setItem(CARD_KEY, cardOf(wait, shown));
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
