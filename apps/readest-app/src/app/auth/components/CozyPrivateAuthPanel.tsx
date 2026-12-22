import BrandLogo from '@/components/BrandLogo';
import { useTranslation } from '@/hooks/useTranslation';
import { useRouter } from 'next/navigation';
import { FcGoogle } from 'react-icons/fc';
import { IoArrowBack } from 'react-icons/io5';

// The isolated pilot has no trusted account service yet. Do not pretend that
// the old Supabase Google login authenticates a Cozy account.
export default function CozyPrivateAuthPanel() {
  const _ = useTranslation();
  const router = useRouter();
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
        <h1 className='text-xl font-semibold'>{_('Sign in to Readest')}</h1>
        <button type='button' disabled className='btn btn-outline w-full'>
          <FcGoogle className='h-5 w-5' aria-hidden='true' />
          {_('Sign in with {{provider}}', { provider: 'Google' })}
        </button>
        <p role='status' className='text-base-content/70 text-sm'>
          {_('Private sign-in is not configured. You can continue reading on this device.')}
        </p>
      </div>
    </div>
  );
}
