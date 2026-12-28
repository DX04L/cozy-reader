import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FcGoogle } from 'react-icons/fc';
import { IoArrowBack } from 'react-icons/io5';
import BrandLogo from '@/components/BrandLogo';
import Spinner from '@/components/Spinner';
import { isManagedBible } from '@/services/bible/libraryBible';
import { isDemoBook } from '@/services/demoBooks';
import type { Book } from '@/types/book';
import { useEnv } from '@/context/EnvContext';
import { useCozyAccount } from '@/hooks/useCozyAccount';
import { useTranslation } from '@/hooks/useTranslation';
import {
  isCozyAccountEnabled,
  signInToCozy,
  signInToCozyWithToken,
  type CozyAccount,
  type CozySignInError,
} from '@/services/cozyAccount';
import { cozyFirebase } from '@/services/cozyFirebase';
import {
  announceReady,
  handoverPage,
  isFramed,
  isSiteUser,
  takeEntryToken,
} from '@/services/cozyHost';
import { enterProfile, isNewProfile, pageProfileId } from '@/services/cozyProfile';
import { carryVerse, withVerse } from '@/services/cozyVerseWait';
import { bringPlans } from '@/services/readingPlan/planStorage';
import { endCozySession } from '@/services/cozySession';
import { isCozyDriveReady, restoreKeptDrives } from '@/services/sync/providers/cozy/cozyDrive';
import CozyDriveChooser from './CozyDriveChooser';

// A fixed list, so a crafted sign-in link cannot send anyone to another site.
const RETURN_PAGES = ['/library', '/admin'];
const query = (name: string) => new URLSearchParams(window.location.search).get(name);
const isEntry = () => !!(query('entry') || query('from'));
const returnPath = () => RETURN_PAGES.find((page) => page === query('redirect')) ?? '/library';

// Starter books come back by themselves; the Bible counts once it has been read.
const isOwnBook = (book: Book) =>
  !book.deletedAt && !isDemoBook(book) && (!isManagedBible(book) || !!book.progress);

const DRIVE_ASKED = 'cozy.drive-asked.';
/**
 * The books, or first the question where to keep them. Someone coming from a trusted site is asked
 * once per browser: until a drive is connected, books are only on the device they were added to.
 */
const pageAfterSignIn = async (uid: string, switched: boolean) => {
  const asked = DRIVE_ASKED + uid;
  if (!switched && isCozyDriveReady()) return returnPath();
  // The library takes over a kept drive as well, so there is nothing to wait for here.
  if (isEntry() && localStorage.getItem(asked)) return returnPath();
  // Drives connected once stay connected, whichever browser this is.
  if (await restoreKeptDrives(uid).catch(isEntry)) return returnPath();
  localStorage.setItem(asked, '1');
  return `/auth?${new URLSearchParams({ redirect: returnPath() })}`;
};

// Cozy account state is deliberately separate from upstream Supabase.
export default function CozyPrivateAuthPanel() {
  const _ = useTranslation();
  const router = useRouter();
  const { envConfig } = useEnv();
  const enabled = isCozyAccountEnabled();
  const account = useCozyAccount();
  const [error, setError] = useState<CozySignInError | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // Nothing to decide here yet: a login is on its way in, or the next page is loading.
  const [passing, setPassing] = useState(enabled);
  const [returning, setReturning] = useState(false);
  // Set while asking what to do with the books read here before signing in.
  const [arrival, setArrival] = useState<{ account: CozyAccount; books: number } | null>(null);
  const started = useRef(false);

  // A full load, so the next page shows this account's own data and is isolated again.
  const enter = async (signedIn: CozyAccount, adopt: boolean, leave = false) => {
    setPassing(true);
    const open = () => enterProfile(signedIn.uid, { adopt });
    // A plan joined before signing in belongs to the person signing in now.
    const switched = pageProfileId() || adopt || leave ? open() : bringPlans(open);
    const next = await pageAfterSignIn(signedIn.uid, switched);
    carryVerse();
    window.location.assign(next);
  };
  const arrive = async (open: () => Promise<CozyAccount>) => {
    setBusy(true);
    setError(null);
    try {
      const signedIn = await open();
      let books = 0;
      if (!pageProfileId() && isNewProfile(signedIn.uid)) {
        const library = await (await envConfig.getAppService()).loadLibraryBooks();
        books = library.filter(isOwnBook).length;
      }
      if (books > 0) {
        setArrival({ account: signedIn, books });
        setPassing(false);
      } else enter(signedIn, false);
    } catch (reason) {
      const code = (reason as Error).message as CozySignInError;
      setError(code in messages ? code : 'failed');
      setBusy(false);
      setPassing(false);
    }
  };

  useEffect(() => {
    if (!enabled || started.current) return;
    started.current = true;
    const handover = handoverPage(query('from'));
    if (handover) {
      // The same person is still signed in here: go straight to the books.
      const signedInPage = async () => {
        const { auth } = await cozyFirebase();
        await auth.authStateReady();
        const user = auth.currentUser;
        if (!user || user.uid !== pageProfileId() || !(await isSiteUser(user.email))) return null;
        return pageAfterSignIn(user.uid, false);
      };
      if (!pageProfileId() || !window.location.hash.includes('same=')) {
        window.location.replace(withVerse(handover));
        return;
      }
      signedInPage()
        .catch(() => null)
        .then((page) => {
          if (page) carryVerse();
          window.location.replace(page ?? withVerse(handover));
        });
      return;
    }
    // In-app navigation keeps the previous page's isolation, which breaks the Google popup.
    // Loading this page itself gets the headers that allow it (middleware.ts).
    if (window.crossOriginIsolated) {
      carryVerse();
      window.location.reload();
      return;
    }
    // Loaded ahead of the click, or browsers block the popup.
    cozyFirebase()
      .then(async ({ auth }) => {
        await auth.authStateReady();
        const token = query('entry') === 'ready' ? takeEntryToken() : null;
        if (token) await arrive(() => signInToCozyWithToken(token));
        else {
          // Inside a site's frame we follow that site: without its login, ours ends too.
          if (query('entry') === 'absent' && isFramed() && auth.currentUser) await endCozySession();
          else if (query('entry') && auth.currentUser) return window.location.assign(returnPath());
          setReturning(!!auth.currentUser);
          setPassing(false);
        }
        setLoaded(true);
      })
      .catch(() => {
        setError('failed');
        setPassing(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  const messages: Record<CozySignInError, string> = {
    cancelled: _('Sign-in was cancelled.'),
    disabled: _('This account has been disabled. Please contact the administrator.'),
    closed: _('Sign-in is currently closed.'),
    failed: _('Sign-in failed. Please try again.'),
  };
  // Why a trusted site's login did not get here (api/cozy/entry and the site's own page).
  const entryProblems: Record<string, string> = {
    absent: _('You are not signed in to LinFamily in this browser. Please sign in here.'),
    setup: _('LinFamily is not on the list of trusted sites yet. An administrator can add it.'),
    refused: _('The LinFamily login was not accepted. Please sign in here.'),
  };
  const entryProblem = !account && !error && !busy && entryProblems[query('entry') ?? ''];
  const signOut = async () => {
    try {
      await endCozySession();
      window.location.assign('/auth');
    } catch {
      setError('failed');
    }
  };
  const leave = () =>
    enabled ? window.location.assign(returnPath()) : router.replace(returnPath());

  const waiting = passing || (returning && account === undefined);
  useEffect(() => {
    if (!waiting) announceReady();
  }, [waiting]);

  if (waiting)
    return (
      <div className='bg-base-100 min-h-screen'>
        <Spinner loading />
      </div>
    );
  return (
    <div className='bg-base-100 flex min-h-screen flex-col items-center px-6 pb-12 pt-20'>
      <button
        aria-label={_('Go Back')}
        onClick={leave}
        className='btn btn-ghost fixed start-6 top-6 h-8 min-h-8 w-8 p-0'
      >
        <IoArrowBack className='text-base-content rtl:-scale-x-100' />
      </button>
      <div className='flex w-full max-w-sm flex-col items-center gap-6 text-center'>
        <BrandLogo alt='' width={56} height={56} className='eink-bordered rounded-xl' />
        <h1 className='text-xl font-semibold'>
          {account && !busy ? _('Your account') : _('Sign in to Cozy Reader')}
        </h1>
        {arrival ? (
          <>
            <p>
              {_('This device already has {{count}} book(s). Add them to {{email}}?', {
                count: arrival.books,
                email: arrival.account.email,
              })}
            </p>
            <button
              type='button'
              className='btn btn-outline w-full'
              onClick={() => enter(arrival.account, true)}
            >
              {_('Add them to my account')}
            </button>
            <button
              type='button'
              className='btn btn-outline w-full'
              onClick={() => enter(arrival.account, false, true)}
            >
              {_('Leave them for signed-out use')}
            </button>
          </>
        ) : account && !busy ? (
          <>
            <p role='status' className='break-all'>
              {_('Signed in as {{email}}', { email: account.email })}
            </p>
            {/* Shown once this page holds the account's own data; until then it reloads. */}
            {pageProfileId() === account.uid && loaded && (
              <CozyDriveChooser returnPath={returnPath()} onConnected={leave} />
            )}
            <button type='button' className='btn btn-outline w-full' onClick={leave}>
              {_('Go to Library')}
            </button>
            {account.role !== 'user' && (
              <a className='btn btn-outline w-full' href='/admin'>
                {_('Admin Console')}
              </a>
            )}
            <button type='button' className='btn btn-outline w-full' onClick={signOut}>
              {_('Sign Out')}
            </button>
          </>
        ) : (
          <button
            type='button'
            disabled={!enabled || !loaded || busy}
            className='btn btn-outline w-full'
            onClick={() => arrive(signInToCozy)}
          >
            <FcGoogle className='h-5 w-5' aria-hidden='true' />
            {_('Sign in with {{provider}}', { provider: 'Google' })}
          </button>
        )}
        {!enabled && (
          <p role='status' className='text-base-content/70 text-sm'>
            {_('Private sign-in is not configured. You can continue reading on this device.')}
          </p>
        )}
        {entryProblem && <p role='status'>{entryProblem}</p>}
        {error && <p role='alert'>{messages[error]}</p>}
      </div>
    </div>
  );
}
