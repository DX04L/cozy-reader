import { useEffect, useRef, useState } from 'react';
import BrandLogo from '@/components/BrandLogo';
import { invoke } from '@tauri-apps/api/core';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { checkForAppUpdates, checkAppReleaseNotes } from '@/helpers/updater';
import { CHECK_UPDATE_TIMEOUT_MS, UPDATE_ERROR_DISPLAY_MS } from '@/services/constants';
import { isTauriAppPlatform } from '@/services/environment';
import { parseWebViewInfo } from '@/utils/ua';
import { getAppVersion } from '@/utils/version';
import { writeTextToClipboard } from '@/utils/clipboard';
import { eventDispatcher } from '@/utils/event';
import Dialog from './Dialog';
import Link from './Link';

export const setAboutDialogVisible = (visible: boolean) => {
  const dialog = document.getElementById('about_window');
  if (dialog) {
    const event = new CustomEvent('setDialogVisibility', {
      detail: { visible },
    });
    dialog.dispatchEvent(event);
  }
};

type UpdateStatus = 'checking' | 'updating' | 'updated' | 'error';

export const AboutWindow = () => {
  const _ = useTranslation();
  const { appService } = useEnv();
  const { settings } = useSettingsStore();
  const [updateStatus, setUpdateStatus] = useState<UpdateStatus | null>(null);
  const [browserInfo, setBrowserInfo] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  // Closing the dialog abandons a running check: only the latest check may
  // change the status.
  const checkIdRef = useRef(0);

  useEffect(() => {
    setBrowserInfo(parseWebViewInfo(appService));

    // The User-Agent is reduced to a stub on Windows WebView2, so ask the
    // Rust side for the runtime's real version and upgrade the label when it
    // answers. The component mounts with the library/reader pages, so this
    // fires on page mount rather than when the dialog opens; the UA-derived
    // label is on screen meanwhile, so nothing blocks on it.
    let cancelled = false;
    if (isTauriAppPlatform()) {
      invoke<{ engine: string; version: string } | null>('get_webview_version')
        .then((info) => {
          if (info && !cancelled) setBrowserInfo(`${info.engine} ${info.version}`);
        })
        .catch((error) => {
          if (!cancelled) {
            console.warn('[AboutWindow] get_webview_version failed:', error);
          }
        });
    }

    const handleCustomEvent = (event: CustomEvent) => {
      setIsOpen(event.detail.visible);
    };

    const el = document.getElementById('about_window');
    if (el) {
      el.addEventListener('setDialogVisibility', handleCustomEvent as EventListener);
    }

    return () => {
      cancelled = true;
      if (el) {
        el.removeEventListener('setDialogVisibility', handleCustomEvent as EventListener);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCheckUpdate = async () => {
    const checkId = ++checkIdRef.current;
    setUpdateStatus('checking');
    // The manifest requests have no read timeout, so bound the wait here.
    let deadline: ReturnType<typeof setTimeout> | undefined;
    try {
      const hasUpdate = await Promise.race([
        checkForAppUpdates(_, false, settings.updateChannel),
        new Promise<never>((_resolve, reject) => {
          deadline = setTimeout(
            () => reject(new Error('Update check timed out')),
            CHECK_UPDATE_TIMEOUT_MS,
          );
        }),
      ]);
      if (checkId !== checkIdRef.current) return;
      if (hasUpdate) {
        handleClose();
      } else {
        setUpdateStatus('updated');
      }
    } catch (error) {
      if (checkId !== checkIdRef.current) return;
      console.info('Error checking for updates:', error);
      setUpdateStatus('error');
    } finally {
      clearTimeout(deadline);
    }
  };

  const handleShowRecentUpdates = async () => {
    const hasNotes = await checkAppReleaseNotes(false);
    if (hasNotes) {
      handleClose();
    } else {
      setUpdateStatus('error');
    }
  };

  // The status line holds one line: show the error, then bring the button
  // back so the check can be retried without reopening the dialog.
  useEffect(() => {
    if (updateStatus !== 'error') return;
    const timer = setTimeout(() => setUpdateStatus(null), UPDATE_ERROR_DISPLAY_MS);
    return () => clearTimeout(timer);
  }, [updateStatus]);

  const handleClose = () => {
    checkIdRef.current++;
    setIsOpen(false);
    setUpdateStatus(null);
  };

  const versionInfo = `${_('Version {{version}}', { version: getAppVersion() })} (${browserInfo})`;

  // Mobile users can't select the version string to paste it into a bug
  // report (#5285), so tapping the label copies it. The label itself stays
  // localized; the copied string is locale-neutral and names the app first.
  const handleCopyVersion = async () => {
    const copied = await writeTextToClipboard(`Cozy Reader ${getAppVersion()} (${browserInfo})`);
    if (!copied) return;
    eventDispatcher.dispatch('toast', {
      type: 'info',
      message: _('Copied to clipboard'),
      className: 'whitespace-nowrap',
      timeout: 2000,
    });
  };

  return (
    <Dialog
      id='about_window'
      isOpen={isOpen}
      title={_('About Cozy Reader')}
      onClose={handleClose}
      boxClassName='sm:w-[480px]! sm:max-w-(--breakpoint-sm)! sm:h-auto'
    >
      {isOpen && (
        <div className='about-content flex flex-col items-center justify-center gap-4 pb-10 sm:pb-0'>
          <div className='flex flex-1 flex-col items-center justify-end gap-2 px-8 py-2'>
            <div className='mb-2 mt-6'>
              <BrandLogo alt='Cozy Reader' className='h-20 w-20' width={64} height={64} />
            </div>
            <div className='flex select-text flex-col items-center'>
              <h2 className='text-2xl font-bold'>Cozy Reader</h2>
              <button
                type='button'
                title={_('Copy')}
                className='text-neutral-content text-center text-sm'
                onClick={handleCopyVersion}
              >
                {versionInfo}
              </button>
            </div>
            {isTauriAppPlatform() && (
              <div className='my-1 h-5'>
                {!updateStatus && (
                  <button
                    className='btn btn-sm btn-primary cursor-pointer p-1 text-xs'
                    onClick={appService?.hasUpdater ? handleCheckUpdate : handleShowRecentUpdates}
                  >
                    {_('Check Update')}
                  </button>
                )}
                {updateStatus === 'updated' && (
                  <p className='text-neutral-content mt-2 text-xs'>
                    {_('Already the latest version')}
                  </p>
                )}
                {updateStatus === 'checking' && (
                  <p className='text-neutral-content mt-2 text-xs'>
                    {_('Checking for updates...')}
                  </p>
                )}
                {updateStatus === 'error' && (
                  <p className='text-error mt-2 text-xs'>{_('Error checking for updates')}</p>
                )}
              </div>
            )}
          </div>

          <details className='border-base-300 w-full border-t px-4 pt-3 text-center text-sm'>
            <summary className='text-primary cursor-pointer py-2 font-medium'>
              {_('Open-source license and source code')}
            </summary>
            <div className='text-base-content/80 mx-auto mt-2 flex max-w-md flex-col gap-2 text-xs'>
              <p>© 2026 Bilingify LLC. All rights reserved.</p>
              <p>{_('Modified from Readest by the Cozy Reader project (2026-12-21).')}</p>
              <p>
                {_(
                  'This software is provided without warranty. You may use, modify and redistribute it under the AGPL-3.0 license.',
                )}
              </p>
              <p className='flex flex-wrap justify-center gap-4'>
                <Link
                  href='https://www.gnu.org/licenses/agpl-3.0.html'
                  className='text-primary underline'
                >
                  AGPL-3.0
                </Link>
                <Link
                  href={
                    process.env['NEXT_PUBLIC_SOURCE_URL'] ?? 'https://github.com/DX04L/cozy-reader'
                  }
                  className='text-primary underline'
                >
                  {_('Source code')}
                </Link>
              </p>
            </div>
          </details>
        </div>
      )}
    </Dialog>
  );
};
