// Sites that hand their login over to Cozy Reader and can show it in a frame of their own page.
import { COVER_ID } from './cozyVerseCover';

/** Where api/cozy/entry leaves the login for /auth, which takes it once. */
export const ENTRY_TOKEN_KEY = 'cozy.entry';
const HOST_KEY = 'cozy.host';

type Host = {
  origin: string;
  /** Fetches the site's login and posts it to api/cozy/entry. */
  handover: string;
  /** The site's page that shows an address of ours in its frame. */
  frame: (address: string) => string;
};
// Fixed, so a crafted link cannot send anyone to another site.
const HOSTS = new Map<string, Host>([
  [
    'lf',
    {
      origin: 'https://linfamily.pages.dev',
      handover: 'https://linfamily.pages.dev/cozy-auth/',
      frame: (address) =>
        `https://linfamily.pages.dev/open.html?${new URLSearchParams({ u: address, n: 'Cozy Reader', layout: 'app' })}`,
    },
  ],
]);

export const isFramed = () => window.self !== window.top;

/** Sites that may load /clc-logout in a hidden frame to pass their logout on. */
export const HOST_ORIGINS = [...HOSTS.values()].map(({ origin }) => origin);

// Our own waiting screens (cozyVerseWait.ts) stay a moment after the wait has ended.
const WAITING_SCREENS = `#clc-sso-busy, #${COVER_ID}, [data-verse-leaving]`;
/**
 * Tells the site around us that there is something to use. It covers our frame with its waiting
 * screen until then, because a frame goes blank between our pages.
 */
export const announceReady = () => {
  if (!isFramed()) return;
  if (document.querySelector(WAITING_SCREENS)) setTimeout(announceReady, 50);
  else HOST_ORIGINS.forEach((origin) => window.parent.postMessage('cozy-ready', origin));
};

/** The page to fetch the login from when we were opened with ?from=<site>. */
export const handoverPage = (from: string | null): string | undefined => {
  const host = HOSTS.get(from ?? '');
  if (host && isFramed()) sessionStorage.setItem(HOST_KEY, from!);
  return host?.handover;
};

/**
 * Whether `user` is the person the site says is signed in there. The site adds a digest of the
 * address (`#same=`) to the link that opens us. It never signs anyone in: it only saves fetching a
 * login that this browser already has. A fragment is not sent to any server.
 */
export const isSiteUser = async (email: string | null | undefined): Promise<boolean> => {
  const same = new URLSearchParams(window.location.hash.slice(1)).get('same');
  if (!same || !email) return false;
  const text = new TextEncoder().encode(`cozy-reader:${email.toLowerCase()}`);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', text));
  return same === Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

export const takeEntryToken = (): string | null => {
  const token = sessionStorage.getItem(ENTRY_TOKEN_KEY);
  sessionStorage.removeItem(ENTRY_TOKEN_KEY);
  return token;
};

/** The site whose frame we are in, to be remembered in an OAuth `state`. */
export const framingSite = (): string | null => {
  const name = isFramed() ? sessionStorage.getItem(HOST_KEY) : null;
  return name && HOSTS.has(name) ? name : null;
};

/**
 * Microsoft refuses to be framed, so its sign-in takes over the whole window and comes back
 * outside the frame. The sign-in was started, and can only be finished, inside it.
 */
export const framePageForState = (state: string | null): string | null => {
  const host = isFramed() ? undefined : HOSTS.get(state?.split('.')[1] ?? '');
  return host?.frame(window.location.href) ?? null;
};
