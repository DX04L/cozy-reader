// Entering goes through several pages, and each used to bring the waiting screen back after the
// browser had cleared the one before. This paints it with the first frame of the page instead,
// from the copy that cozyVerseWait.ts left, before any other script has loaded.

/** Which verse the page before was showing, and when: `<index>:<time>` (see also api/cozy/entry). */
export const VERSE_KEY = 'cozy.verse';
/** The waiting screen of this tab, and the one prepared for the next visit. */
export const CARD_KEY = 'cozy.verse.card';
export const NEXT_CARD_KEY = 'cozy.verse.next';
export const CARRY_MS = 15_000;
/** A longer wait gives the page back. */
export const VERSE_WAIT_MS = 8000;
export const COVER_ID = 'cozy-verse-cover';

export type VerseCard = { index: number; html: string; bg: string };

// Runs as text in the page, so it can use nothing from outside.
function paintCover(
  verseKey: string,
  cardKey: string,
  nextKey: string,
  id: string,
  carryMs: number,
  waitMs: number,
) {
  try {
    const [index, at] = (sessionStorage.getItem(verseKey) || '').split(':').map(Number);
    const carried = !!at && Date.now() - at < carryMs;
    const entering =
      location.pathname === '/auth' && new URLSearchParams(location.search).has('from');
    if (!carried && !entering) return;
    const saved = carried ? sessionStorage.getItem(cardKey) : localStorage.getItem(nextKey);
    const card = JSON.parse(saved || 'null') as VerseCard | null;
    if (!card || (carried && card.index !== index)) return;
    const template = document.createElement('template');
    template.innerHTML = card.html;
    const cover = template.content.firstElementChild as HTMLElement;
    cover.id = id;
    cover.style.opacity = '1';
    // Solid, so the page being built behind it does not show through.
    cover.style.background = `linear-gradient(rgba(9,10,15,.6),rgba(9,10,15,.6)),${card.bg}`;
    document.body.append(cover);
    sessionStorage.removeItem(verseKey);
    sessionStorage.setItem(cardKey, saved!);
    setTimeout(() => cover.remove(), waitMs);
  } catch {
    // The waiting screen then comes once the page has loaded.
  }
}

const values = [VERSE_KEY, CARD_KEY, NEXT_CARD_KEY, COVER_ID, CARRY_MS, VERSE_WAIT_MS];
export const verseCoverScript = `(${paintCover.toString()})(${values.map((value) => JSON.stringify(value)).join()});`;
