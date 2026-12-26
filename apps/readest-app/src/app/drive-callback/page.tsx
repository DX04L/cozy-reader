'use client';
import { useEffect, useRef } from 'react';
import Spinner from '@/components/Spinner';
import { recordCozyDrive } from '@/services/cozyAccount';
import { type DriveConnectError, finishDriveConnect } from '@/services/cozyDriveConnect';
import { framePageForState } from '@/services/cozyHost';
import { pageProfileId } from '@/services/cozyProfile';
import { isCozyDriveReady, saveKeptGrant } from '@/services/sync/providers/cozy/cozyDrive';

const finish = async () => {
  const framePage = framePageForState(new URLSearchParams(window.location.search).get('state'));
  if (framePage) return window.location.replace(framePage);
  try {
    const { kind, returnPath, access } = await finishDriveConnect(window.location.search);
    saveKeptGrant(pageProfileId(), kind, access);
    // Only a note of which drive the account uses; the connection itself is kept already.
    await recordCozyDrive(kind).catch((error) => console.warn('[cozy] drive not noted', error));
    window.location.replace(returnPath);
  } catch (error) {
    const { message, kind, returnPath = '/library' } = error as DriveConnectError;
    // This page was loaded again after it had done its work, such as by reloading the framing site.
    if (message === 'state' && isCozyDriveReady()) return window.location.replace('/library');
    console.warn('[cozy] drive connection failed', message);
    const problem = new URLSearchParams({ redirect: returnPath });
    if (kind) {
      problem.set('drive', kind);
      problem.set('problem', message);
    }
    window.location.replace(`/auth?${problem}`);
  }
};

/** Where Google and Microsoft return to after a drive was connected for every browser. */
export default function DriveCallback() {
  const started = useRef(false);
  useEffect(() => {
    // The code in the address works once.
    if (!started.current) void finish();
    started.current = true;
  }, []);
  return <Spinner loading />;
}
