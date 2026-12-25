import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FcGoogle } from 'react-icons/fc';
import { IoArrowBack } from 'react-icons/io5';
import BrandLogo from '@/components/BrandLogo';
import { useCozyAccount } from '@/hooks/useCozyAccount';
import { useTranslation } from '@/hooks/useTranslation';
import {
  isCozyAccountEnabled,
  signInToCozy,
  signOutOfCozy,
  type CozySignInError,
} from '@/services/cozyAccount';
import { cozyFirebase } from '@/services/cozyFirebase';

// A fixed list, so a crafted sign-in link cannot send anyone to another site.
const RETURN_PAGES = ['/library', '/admin'];
const returnPath = () => {
  const wanted = new URLSearchParams(window.location.search).get('redirect');
  return RETURN_PAGES.find((page) => page === wanted) ?? '/library';
};

// Cozy account state is deliberately separate from upstream Supabase.
export default function CozyPrivateAuthPanel() {
  const _ = useTranslation();
  const router = useRouter();
  const enabled = isCozyAccountEnabled();
  const account = useCozyAccount();
  const [error, setError] = useState<CozySignInError | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    // In-app navigation keeps the previous page's isolation, which breaks the Google popup.
    // Loading this page itself gets the headers that allow it (middleware.ts).
    if (window.crossOriginIsolated) {
      window.location.reload();
      return;
    }
    // Loaded ahead of the click, or browsers block the popup.
    cozyFirebase()
      .then(({ auth }) => auth.authStateReady())
      .then(
        () => setLoaded(true),
        () => setError('failed'),
      );
  }, [enabled]);

  const messages: Record<CozySignInError, string> = {
    cancelled: _('Sign-in was cancelled.'),
    disabled: _('This account has been disabled. Please contact the administrator.'),
    closed: _('Sign-in is currently closed.'),
    failed: _('Sign-in failed. Please try again.'),
  };
  const signIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await signInToCozy();
      // A full load, so the next page is isolated again.
      window.location.assign(returnPath());
    } catch (reason) {
      setError((reason as Error).message as CozySignInError);
      setBusy(false);
    }
  };
  const signOut = () => signOutOfCozy().catch(() => setError('failed'));

  return (
    <div className='bg-base-100 flex min-h-screen flex-col items-center px-6 pb-12 pt-20'>
      <button
        aria-label={_('Go Back')}
        onClick={() => (enabled ? window.location.assign('/library') : router.replace('/library'))}
        className='btn btn-ghost fixed start-6 top-6 h-8 min-h-8 w-8 p-0'
      >
        <IoArrowBack className='text-base-content rtl:-scale-x-100' />
      </button>
      <div className='flex w-full max-w-sm flex-col items-center gap-6 text-center'>
        <BrandLogo alt='' width={56} height={56} className='eink-bordered rounded-xl' />
        <h1 className='text-xl font-semibold'>{_('Sign in to Cozy Reader')}</h1>
        {account && !busy ? (
          <>
            <p role='status' className='break-all'>
              {_('Signed in as {{email}}', { email: account.email })}
            </p>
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
            onClick={signIn}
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
        {error && <p role='alert'>{messages[error]}</p>}
      </div>
    </div>
  );
}
