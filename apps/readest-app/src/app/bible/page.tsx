'use client';

import { useEffect, useRef, useState } from 'react';
import { useEnv } from '@/context/EnvContext';
import { useAppRouter } from '@/hooks/useAppRouter';
import { useLibrary } from '@/hooks/useLibrary';
import { useTheme } from '@/hooks/useTheme';
import { useTranslation } from '@/hooks/useTranslation';
import { hasChapter, readTranslationId, takeFormerPosition } from '@/services/bible/biblePosition';
import { prepareTranslation } from '@/services/bible/openTranslation';
import { navigateToLibrary, navigateToReader } from '@/utils/nav';
import Spinner from '@/components/Spinner';

/** Opens the Bible in the reader, at the translation and place last read. */
const BiblePage = () => {
  const _ = useTranslation();
  const router = useAppRouter();
  const { envConfig } = useEnv();
  const { libraryLoaded } = useLibrary();
  const [failed, setFailed] = useState(false);
  const opening = useRef(false);
  useTheme({ systemUIVisible: false });

  useEffect(() => {
    if (!libraryLoaded || failed || opening.current) return;
    opening.current = true;
    const id = readTranslationId();
    const former = takeFormerPosition();
    const ref = former && hasChapter(former, id) ? { ...former, verse: 0 } : null;
    prepareTranslation(envConfig, id, ref)
      .then((book) => navigateToReader(router, [book.hash], undefined, { replace: true }))
      .catch((error) => {
        console.error('Failed to open the Bible', error);
        opening.current = false;
        setFailed(true);
      });
  }, [envConfig, failed, libraryLoaded, router]);

  return (
    <div className='bg-base-100 text-base-content fixed inset-0 flex flex-col items-center justify-center gap-4 p-6'>
      {failed ? (
        <>
          <p role='alert'>{_('Unable to load this translation')}</p>
          <div className='flex gap-2'>
            <button className='btn btn-contrast btn-sm' onClick={() => setFailed(false)}>
              {_('Retry')}
            </button>
            <button
              className='btn btn-ghost btn-sm eink-bordered'
              onClick={() => navigateToLibrary(router)}
            >
              {_('Go to Library')}
            </button>
          </div>
        </>
      ) : (
        <Spinner loading />
      )}
    </div>
  );
};

export default BiblePage;
