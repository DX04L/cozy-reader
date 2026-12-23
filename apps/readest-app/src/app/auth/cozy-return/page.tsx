'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from '@/hooks/useTranslation';
import { finishCozyLogin } from '@/services/cozyAccount';

export default function CozyReturn() {
  const router = useRouter();
  const _ = useTranslation();
  const once = useRef(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const params = new URLSearchParams(window.location.hash.slice(1));
    window.history.replaceState(null, '', window.location.pathname);
    void finishCozyLogin(params.get('code') || '', params.get('state') || '')
      .then(() => router.replace('/library'))
      .catch(() => setFailed(true));
  }, [router]);
  return (
    <div className='flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center'>
      <p role='status'>
        {failed ? _('Private sign-in failed. Please try again.') : _('Signing in…')}
      </p>
      {failed && (
        <button className='btn' onClick={() => router.replace('/auth')}>
          {_('Go Back')}
        </button>
      )}
    </div>
  );
}
