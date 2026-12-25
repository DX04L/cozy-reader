import { useState } from 'react';
import { RiGoogleLine, RiMicrosoftLine } from 'react-icons/ri';
import { useTranslation } from '@/hooks/useTranslation';
import { connectCozyDrive, type CozyDriveError } from '@/services/cozyAccount';
import { isCozyDriveReady } from '@/services/sync/providers/cozy/cozyDrive';

/** Where the account keeps its book files: a drive of its own. */
export default function CozyDriveChooser({ onConnected }: { onConnected: () => void }) {
  const _ = useTranslation();
  const [ready, setReady] = useState(isCozyDriveReady);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CozyDriveError | null>(null);
  const messages: Record<CozyDriveError, string> = {
    cancelled: _('Google Drive was not connected.'),
    mismatch: _('Please choose the same Google account you signed in with.'),
    refused: _('Google Drive access was not granted. Please tick the Google Drive box.'),
    failed: _('Could not connect Google Drive. Please try again.'),
  };
  const connect = async () => {
    setBusy(true);
    setError(null);
    try {
      await connectCozyDrive();
      setReady(true);
      onConnected();
    } catch (reason) {
      setError((reason as Error).message as CozyDriveError);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className='flex w-full flex-col gap-3' aria-labelledby='cozy-drive-title'>
      <h2 id='cozy-drive-title' className='font-semibold'>
        {_('Where to keep your books')}
      </h2>
      <p className='text-base-content/70 text-sm'>
        {_(
          'Progress and notes sync with your account. Book files and a readable copy of your notes go to your own drive.',
        )}
      </p>
      <button
        type='button'
        className='btn btn-outline w-full justify-between'
        disabled={busy || ready}
        onClick={connect}
      >
        <span className='flex items-center gap-2'>
          <RiGoogleLine className='h-5 w-5' aria-hidden='true' />
          Google Drive
        </span>
        <span>{ready ? _('Connected') : _('Connect')}</span>
      </button>
      <button type='button' className='btn btn-outline w-full justify-between' disabled>
        <span className='flex items-center gap-2'>
          <RiMicrosoftLine className='h-5 w-5' aria-hidden='true' />
          OneDrive
        </span>
        <span>{_('Coming soon')}</span>
      </button>
      {!ready && (
        <p className='text-base-content/70 text-sm'>
          {_(
            'Google allows a web page about one hour at a time. After that, connect again with one tap; anything waiting is sent then.',
          )}
        </p>
      )}
      {error && <p role='alert'>{messages[error]}</p>}
    </section>
  );
}
