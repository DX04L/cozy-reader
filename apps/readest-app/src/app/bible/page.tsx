'use client';

import { Suspense } from 'react';
import { useTheme } from '@/hooks/useTheme';
import BibleView from './components/BibleView';

const BiblePage = () => {
  useTheme({ systemUIVisible: false });
  return (
    <Suspense>
      <BibleView />
    </Suspense>
  );
};

export default BiblePage;
