import BrandLogo from '@/components/BrandLogo';

export default function Offline() {
  return (
    <div className='flex min-h-screen flex-col items-center justify-center bg-base-100 text-center'>
      <div className='mb-4'>
        <BrandLogo alt='App Icon' width={100} height={100} className='rounded-lg' />
      </div>

      <h1 className='text-2xl font-bold text-base-content'>Cozy Reader</h1>

      <p className='mt-2 text-base-content/70'>
        It seems you&apos;re offline. Please check your internet connection and try again.
      </p>
    </div>
  );
}
