'use client';
import { useEffect } from 'react';
import { isCozyAccountEnabled } from '@/services/cozyAccount';
import { HOST_ORIGINS, isFramed } from '@/services/cozyHost';
import { endCozySession } from '@/services/cozySession';

/**
 * A trusted site loads this in a hidden frame when its person signs out there (OIDC front-channel
 * logout). Only our copy inside that site is reached: browsers keep it apart from the direct one.
 */
export default function SiteLogout() {
  useEffect(() => {
    // Opened directly, this must not sign anyone out: any link could lead here.
    if (!isFramed() || !isCozyAccountEnabled()) return;
    endCozySession().then(
      () => HOST_ORIGINS.forEach((origin) => window.parent.postMessage('cozy-signed-out', origin)),
      (error) => console.warn('Cozy sign-out failed', error),
    );
  }, []);
  return null;
}
