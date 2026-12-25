// Keeps what each account stores in this browser apart. An account's files, databases and
// localStorage belong to its profile; '' is the profile used while signed out.

const PROFILES = 'cozy.profiles';
const STASH = 'cozy.stash.';
// Belongs to the browser, not to a person.
const SHARED = /^(cozy\.|firebase:|i18nextLng$)/;

type Profiles = { active: string; stores: Record<string, string> };

const read = (): Profiles => {
  try {
    const saved = JSON.parse(localStorage.getItem(PROFILES) ?? 'null') as Profiles | null;
    if (saved?.stores) return saved;
  } catch {
    // Signed-out profile below.
  }
  return { active: '', stores: { '': '' } };
};

const hasStorage = typeof localStorage !== 'undefined';
// Fixed for the life of the page, so a late save cannot land in the next profile.
const pageProfile = hasStorage ? read() : { active: '', stores: { '': '' } };
const pageStore = pageProfile.stores[pageProfile.active] ?? pageProfile.active;

/** The name of a database or folder for the profile this page was loaded with. */
export const profileStorageName = (name: string) => (pageStore ? `${name}~${pageStore}` : name);

/** Whether this account has never been used in this browser. */
export const isNewProfile = (uid: string) => !(uid in read().stores);

/**
 * Makes `uid` the active profile; reload the page when this returns true. With `adopt`, the
 * account takes over what was stored while signed out, and signed-out use starts empty.
 */
export function enterProfile(uid: string, { adopt = false } = {}): boolean {
  const profiles = read();
  if (profiles.active === uid) return false;
  if (adopt && profiles.active === '' && !(uid in profiles.stores)) {
    profiles.stores[uid] = profiles.stores[''] ?? '';
    profiles.stores[''] = `guest-${Date.now()}`;
  } else {
    profiles.stores[uid] ??= uid;
    const mine = Object.keys(localStorage).filter((key) => !SHARED.test(key));
    // Written first: if it does not fit, nothing has changed yet.
    localStorage.setItem(
      STASH + profiles.active,
      JSON.stringify(Object.fromEntries(mine.map((key) => [key, localStorage.getItem(key)]))),
    );
    mine.forEach((key) => localStorage.removeItem(key));
    const stash = JSON.parse(localStorage.getItem(STASH + uid) ?? '{}') as Record<string, string>;
    localStorage.removeItem(STASH + uid);
    Object.entries(stash).forEach(([key, value]) => localStorage.setItem(key, value));
  }
  profiles.active = uid;
  localStorage.setItem(PROFILES, JSON.stringify(profiles));
  return true;
}

/** Calls back when another tab switches the profile. */
export function onProfileSwitchedElsewhere(callback: () => void) {
  const listener = (event: StorageEvent) => {
    if (event.key === PROFILES && read().active !== pageProfile.active) callback();
  };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

/** The account this page's data belongs to, or '' while signed out. */
export const pageProfileId = () => pageProfile.active;
