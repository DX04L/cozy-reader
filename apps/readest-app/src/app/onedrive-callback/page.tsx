'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Spinner from '@/components/Spinner';
import { useEnv } from '@/context/EnvContext';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { eventDispatcher } from '@/utils/event';
import { resolveOneDriveAccountLabel } from '@/services/sync/providers/onedrive/onedriveAuth';
import { getMicrosoftClientId } from '@/services/sync/providers/onedrive/buildOneDriveProvider';
import {
  consumeReturnPath,
  consumeWebOAuthState,
  consumeWebPkceVerifier,
  exchangeWebAuthCode,
  oneDriveWebRedirectUri,
  saveWebOneDriveToken,
} from '@/services/sync/providers/onedrive/webAuthCodeFlow';
import { recordCozyDrive } from '@/services/cozyAccount';
import { framePageForState } from '@/services/cozyHost';
import { isCozyPrivateMode } from '@/services/cozyPrivacy';
import { pageProfileId } from '@/services/cozyProfile';
import { isCozyDriveReady, saveOneDriveGrant } from '@/services/sync/providers/cozy/cozyDrive';
import { takeOneDriveTokens } from '@/services/sync/providers/cozy/cozyOneDrive';
import { persistCloudProviderEnabled } from '@/components/settings/integrations/cloudSync';

/** Cozy Reader: keeps the books of the signed-in account in the OneDrive just chosen. */
const connectCozyOneDrive = async () => {
  const framePage = framePageForState(new URLSearchParams(window.location.search).get('state'));
  if (framePage) return window.location.replace(framePage);
  const returnPath = consumeReturnPath();
  try {
    const uid = pageProfileId();
    const tokens = await takeOneDriveTokens(window.location.search);
    if (!uid) throw new Error('signed out');
    const owner = await resolveOneDriveAccountLabel(tokens.accessToken, (url, init) =>
      fetch(url, init),
    ).catch(() => null);
    await recordCozyDrive('onedrive');
    saveOneDriveGrant(uid, tokens, owner ?? undefined);
    window.location.replace(returnPath);
  } catch (error) {
    // This page was loaded again after it had done its work, such as by reloading the framing site.
    if ((error as Error).message === 'state mismatch' && isCozyDriveReady('onedrive'))
      return window.location.replace('/library');
    console.warn('[cozy] OneDrive connection failed', error);
    const problem = (error as Error).message === 'cancelled' ? 'cancelled' : 'failed';
    window.location.replace(
      `/auth?${new URLSearchParams({ redirect: returnPath, onedrive: problem })}`,
    );
  }
};

/**
 * OAuth return route for the web OneDrive connect (full-page auth-code + PKCE
 * flow). Microsoft redirects here with the authorization code in the URL
 * query string (not the `#` fragment, unlike gdrive's implicit flow); we
 * validate the CSRF state, exchange the code for tokens, store them, switch
 * OneDrive on, then route back to where the user started. See
 * `onedrive/webAuthCodeFlow.ts`.
 */
export default function OneDriveCallback() {
  const router = useRouter();
  const _ = useTranslation();
  const { envConfig } = useEnv();
  const setSettings = useSettingsStore((s) => s.setSettings);

  const cozyStarted = useRef(false);

  useEffect(() => {
    if (isCozyPrivateMode()) {
      // The code in the address works once.
      if (!cozyStarted.current) void connectCozyOneDrive();
      cozyStarted.current = true;
      return;
    }
    let cancelled = false;
    (async () => {
      const returnPath = consumeReturnPath();
      const expectedState = consumeWebOAuthState();
      const verifier = consumeWebPkceVerifier();
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const returnedState = params.get('state');
      const oauthError = params.get('error');
      try {
        if (oauthError) throw new Error(oauthError);
        if (!expectedState || returnedState !== expectedState) {
          throw new Error('state mismatch');
        }
        if (!code || !verifier) throw new Error('missing code or verifier');

        const clientId = getMicrosoftClientId();
        if (!clientId) throw new Error('OneDrive is not configured for the web build');

        const fetchFn = globalThis.fetch.bind(globalThis);
        const tokens = await exchangeWebAuthCode({
          clientId,
          code,
          verifier,
          redirectUri: oneDriveWebRedirectUri(),
          fetchFn,
        });

        saveWebOneDriveToken(tokens);

        const accountLabel = await resolveOneDriveAccountLabel(tokens.accessToken, fetchFn).catch(
          () => null,
        );

        // Switch OneDrive on and stamp the account label; every other
        // provider is left untouched (#5062). persistCloudProviderEnabled
        // loads via appService when the settings store isn't hydrated on
        // this route, persists, hydrates the store, and broadcasts to other
        // windows.
        await persistCloudProviderEnabled(envConfig, 'onedrive', true, (s) => ({
          ...s,
          onedrive: {
            ...s.onedrive,
            accountLabel: accountLabel ?? s.onedrive?.accountLabel,
          },
        }));
        eventDispatcher.dispatch('toast', { type: 'info', message: _('Connected') });
      } catch (e) {
        console.warn('[onedrive] web callback failed', e);
        eventDispatcher.dispatch('toast', { type: 'error', message: _('Failed to connect') });
      } finally {
        if (!cancelled) router.replace(returnPath);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [envConfig, router, setSettings, _]);

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center'>
      <Spinner loading />
    </div>
  );
}
