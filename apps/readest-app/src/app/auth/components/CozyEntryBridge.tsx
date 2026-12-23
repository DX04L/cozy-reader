'use client';
import { useEffect, useRef } from 'react';
import { isCozyAccountEnabled, startCozyLogin } from '@/services/cozyAccount';

export default function CozyEntryBridge() {
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !isCozyAccountEnabled() || window.location.pathname !== '/library')
      return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('entry') !== 'lf') return;
    started.current = true;
    url.searchParams.delete('entry');
    window.history.replaceState(null, '', url);
    void startCozyLogin('lf').catch(() => window.location.assign('/auth'));
  }, []);
  return null;
}
