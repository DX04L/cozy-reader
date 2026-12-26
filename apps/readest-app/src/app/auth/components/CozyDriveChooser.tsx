import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { RiGoogleLine, RiMicrosoftLine } from 'react-icons/ri';
import { useTranslation } from '@/hooks/useTranslation';
import { connectCozyDrive, currentCozyAccount, type CozyDriveError } from '@/services/cozyAccount';
import {
  beginDriveConnect,
  forgetKeptDrive,
  isCozyDriveKind,
  keepableCozyDrives,
} from '@/services/cozyDriveConnect';
import {
  activeCozyDrive,
  COZY_DRIVES,
  cozyDriveOwner,
  dropGrant,
  isCozyDriveReady,
  isDriveKept,
  type CozyDriveKind,
} from '@/services/sync/providers/cozy/cozyDrive';
import { framingSite } from '@/services/cozyHost';
import { cozyMicrosoftClientId } from '@/services/sync/providers/cozy/cozyOneDrive';
import { beginWebOneDriveRedirect } from '@/services/sync/providers/onedrive/webAuthCodeFlow';

type Problem = { drive: CozyDriveKind; reason: CozyDriveError | 'disconnect' };
const REASONS = ['cancelled', 'mismatch', 'refused'] as const;

const ICONS = { gdrive: RiGoogleLine, onedrive: RiMicrosoftLine };

/** Google and Microsoft return through a page of ours, which reports a problem in the address. */
const returnedProblem = (): Problem | null => {
  const params = new URLSearchParams(window.location.search);
  const drive = params.get('drive');
  if (isCozyDriveKind(drive))
    return { drive, reason: REASONS.find((name) => name === params.get('problem')) ?? 'failed' };
  const reason = params.get('onedrive');
  return reason ? { drive: 'onedrive', reason: reason === 'cancelled' ? reason : 'failed' } : null;
};

/** Where the account keeps its book files: a drive of its own. */
export default function CozyDriveChooser({
  returnPath,
  onConnected,
}: {
  returnPath: string;
  onConnected: () => void;
}) {
  const _ = useTranslation();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(returnedProblem);
  const clientId = cozyMicrosoftClientId();
  const active = activeCozyDrive();
  // The drives the server can keep connected for every browser; undefined until it has answered.
  const [keepable, setKeepable] = useState<CozyDriveKind[]>();
  useEffect(() => {
    keepableCozyDrives().then(setKeepable, () => setKeepable([]));
  }, []);

  const messageOf = ({ drive, reason }: Problem) =>
    ({
      cancelled: _('{{drive}} was not connected.', { drive: COZY_DRIVES[drive] }),
      mismatch: _('Please choose the same Google account you signed in with.'),
      refused: _('Google Drive access was not granted. Please tick the Google Drive box.'),
      failed: _('Could not connect {{drive}}. Please try again.', { drive: COZY_DRIVES[drive] }),
      disconnect: _('Could not disconnect {{drive}}. Please try again.', {
        drive: COZY_DRIVES[drive],
      }),
    })[reason];

  const connect = async (drive: CozyDriveKind) => {
    setBusy(true);
    setProblem(null);
    try {
      // Leaves this page; /drive-callback goes on.
      if (keepable?.includes(drive))
        await beginDriveConnect(drive, {
          returnPath,
          email: currentCozyAccount()?.email ?? '',
          framedBy: framingSite(),
        });
      // Leaves this page; /onedrive-callback goes on.
      if (drive === 'onedrive')
        await beginWebOneDriveRedirect({
          clientId: clientId!,
          returnPath,
          framedBy: framingSite(),
        });
      await connectCozyDrive();
      onConnected();
    } catch (error) {
      const reason = (error as Error).message as CozyDriveError;
      setProblem({ drive, reason: drive === 'onedrive' ? 'failed' : reason });
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async (drive: CozyDriveKind) => {
    setBusy(true);
    setProblem(null);
    try {
      await forgetKeptDrive(drive);
      dropGrant(drive);
    } catch {
      setProblem({ drive, reason: 'disconnect' });
    } finally {
      setBusy(false);
    }
  };

  const statusOf = (drive: CozyDriveKind) => {
    if (drive === 'onedrive' && !clientId) return _('Coming soon');
    if (!isCozyDriveReady(drive)) return _('Connect');
    return drive === active ? _('Connected') : _('Connected, for earlier books');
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
      {(Object.keys(COZY_DRIVES) as CozyDriveKind[]).map((drive) => {
        const Icon = ICONS[drive];
        const isActive = drive === active && isCozyDriveReady(drive);
        const owner = isActive ? cozyDriveOwner(drive) : null;
        return (
          <button
            key={drive}
            type='button'
            className={clsx(
              'btn btn-outline h-auto min-h-12 w-full justify-between',
              // In use, not unavailable.
              isActive && 'disabled:!border-base-content disabled:!text-base-content',
            )}
            disabled={busy || !keepable || isActive || (drive === 'onedrive' && !clientId)}
            onClick={() => connect(drive)}
          >
            <span className='flex min-w-0 items-center gap-2 text-start'>
              <Icon className='h-5 w-5 shrink-0' aria-hidden='true' />
              <span className='min-w-0'>
                {COZY_DRIVES[drive]}
                {owner && <span className='block truncate text-xs font-normal'>{owner}</span>}
              </span>
            </span>
            <span className='shrink-0'>{statusOf(drive)}</span>
          </button>
        );
      })}
      <p className='text-base-content/70 text-sm'>
        {keepable?.length === Object.keys(COZY_DRIVES).length
          ? _(
              'New books go to the drive you connect last; earlier ones stay where they are. You connect once, for every device. Cozy Reader keeps that access encrypted and can open only the files it saved itself.',
            )
          : _(
              'New books go to the drive you connect last; earlier ones stay where they are. Google allows a web page about one hour at a time and Microsoft about a day. After that, connect again; anything waiting is sent then.',
            )}
      </p>
      {(Object.keys(COZY_DRIVES) as CozyDriveKind[]).filter(isDriveKept).map((drive) => (
        <button
          key={drive}
          type='button'
          className='link self-center text-sm'
          disabled={busy}
          onClick={() => disconnect(drive)}
        >
          {_('Disconnect {{drive}}', { drive: COZY_DRIVES[drive] })}
        </button>
      ))}
      {problem && <p role='alert'>{messageOf(problem)}</p>}
    </section>
  );
}
