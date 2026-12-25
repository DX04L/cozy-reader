import { useEffect, useState } from 'react';
import {
  isCozyAccountEnabled,
  startCozyLogin,
  currentCozyAccount,
  logoutCozyAccount,
  type CozyAccount,
} from '@/services/cozyAccount';
import BrandLogo from '@/components/BrandLogo';
import { useTranslation } from '@/hooks/useTranslation';
import { useRouter } from 'next/navigation';
import { FcGoogle } from 'react-icons/fc';
import { IoArrowBack } from 'react-icons/io5';

// Private account state is deliberately separate from upstream Supabase.
export default function CozyPrivateAuthPanel() {
  const _ = useTranslation();
  const router = useRouter();
  const enabled = isCozyAccountEnabled();
  const [account, setAccount] = useState<CozyAccount | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const check = () =>
      currentCozyAccount()
        .then((value) => {
          if (active) setAccount(value);
        })
        .catch(() => {
          if (active) setAccount(null);
        });
    void check();
    const timer = setInterval(check, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [enabled]);
  const signIn = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await startCozyLogin('standalone');
    } catch {
      setBusy(false);
      setFailed(true);
    }
  };
  const signOut = async () => {
    setAccount(null);
    try {
      await logoutCozyAccount();
    } catch {
      setFailed(true);
    }
  };
  return (
    <div className='bg-base-100 flex min-h-screen flex-col items-center px-6 pb-12 pt-20'>
      <button
        aria-label={_('Go Back')}
        onClick={() => router.replace('/library')}
        className='btn btn-ghost fixed start-6 top-6 h-8 min-h-8 w-8 p-0'
      >
        <IoArrowBack className='text-base-content rtl:-scale-x-100' />
      </button>
      <div className='flex w-full max-w-sm flex-col items-center gap-6 text-center'>
        <BrandLogo alt='' width={56} height={56} className='eink-bordered rounded-xl' />
        <h1 className='text-xl font-semibold'>{_('Sign in to Cozy Reader')}</h1>
        {account ? (
          <>
            <p role='status'>{_('Signed in to your private Cozy account.')}</p>
            <button type='button' className='btn btn-outline w-full' onClick={signOut}>
              {_('Sign Out')}
            </button>
          </>
        ) : (
          <button
            type='button'
            disabled={!enabled || busy}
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
        {failed && <p role='alert'>{_('Private sign-in failed. Please try again.')}</p>}
      </div>
    </div>
  );
}
