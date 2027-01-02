import React, { useEffect, useState } from 'react';
import { useCozyAccount } from '@/hooks/useCozyAccount';
import { useTranslation } from '@/hooks/useTranslation';
import {
  AssistantRequestError,
  forgetAiKey,
  loadAiKeyStatus,
  saveAiKey,
} from '@/services/cozyAssistant';
import type { AiKeyStatus } from '@/services/cozyAssistantTypes';
import { BoxedList, SettingsRow, Tips } from './primitives';

const KEY_PAGE = 'https://aistudio.google.com/apikey';

/** Settings → AI Assistant: the reader's own Gemini key, kept by the server for their account. */
const CozyAiKeyPanel: React.FC = () => {
  const _ = useTranslation();
  const account = useCozyAccount();
  const uid = account?.uid;
  const [status, setStatus] = useState<AiKeyStatus | null>(null);
  const [key, setKey] = useState('');
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const run = async (task: () => Promise<AiKeyStatus>, done: string) => {
    setBusy(true);
    setMessage('');
    try {
      setStatus(await task());
      setKey('');
      setMessage(done);
    } catch (error) {
      setMessage(
        error instanceof AssistantRequestError
          ? error.message
          : _('Something went wrong. Please try again.'),
      );
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!uid) return;
    let current = true;
    loadAiKeyStatus().then(
      (loaded) => current && setStatus(loaded),
      (error) => current && setMessage((error as Error).message),
    );
    return () => {
      current = false;
    };
  }, [uid]);

  if (!account)
    return (
      <div className='my-4 space-y-4'>
        <BoxedList>
          <SettingsRow label={_('Gemini API key')} description={_('Not signed in')}>
            <button
              type='button'
              className='btn btn-sm eink-bordered'
              disabled={account === undefined}
              onClick={() => window.location.assign('/auth')}
            >
              {_('Sign In')}
            </button>
          </SettingsRow>
        </BoxedList>
        <p className='text-base-content/70 ps-4 text-[0.85em]'>
          {_('Sign in first: your key is kept with your account, so every device can use it.')}
        </p>
      </div>
    );

  return (
    <div className='my-4 space-y-5'>
      <BoxedList
        description={_(
          'Translation is free and needs no key. Explanations and questions use your own Gemini key.',
        )}
      >
        <SettingsRow
          label={_('Gemini API key')}
          description={
            status?.last4
              ? _('In use, ending in {{last4}}', { last4: status.last4 })
              : status
                ? _('Not set up')
                : '…'
          }
        >
          {status?.last4 && (
            <button
              type='button'
              className='btn btn-sm eink-bordered'
              disabled={busy}
              onClick={() => run(forgetAiKey, _('The key was deleted.'))}
            >
              {_('Delete')}
            </button>
          )}
        </SettingsRow>
      </BoxedList>

      {status?.available === false ? (
        <p className='ps-4'>{_('This server cannot keep keys yet.')}</p>
      ) : (
        <form
          className='space-y-3 px-4'
          onSubmit={(event) => {
            event.preventDefault();
            void run(
              () => saveAiKey(key.trim(), adult),
              _('The key works and is saved. Select text in a book to try it.'),
            );
          }}
        >
          <ol className='list-decimal space-y-1.5 ps-5 leading-relaxed'>
            <li>
              <a className='link' href={KEY_PAGE} target='_blank' rel='noopener noreferrer'>
                {_('Open the Google AI Studio key page')}
              </a>
              {_(' and sign in with your own Google account.')}
            </li>
            <li>{_('Copy the key in the list. If there is none, press Create API key first.')}</li>
            <li>{_('Paste it here, then press Test and Save.')}</li>
          </ol>
          <input
            type='password'
            autoComplete='off'
            spellCheck={false}
            className='input input-bordered settings-content eink-bordered w-full'
            aria-label={_('Gemini API key')}
            placeholder={status?.last4 ? _('Paste a new key to replace it') : _('Paste the key')}
            value={key}
            onChange={(event) => setKey(event.target.value)}
          />
          <label className='flex cursor-pointer items-start gap-2'>
            <input
              type='checkbox'
              className='checkbox checkbox-sm mt-0.5'
              checked={adult}
              onChange={(event) => setAdult(event.target.checked)}
            />
            <span>{_('I am 18 or older (Google requires this for the Gemini API).')}</span>
          </label>
          <button
            type='submit'
            className='btn btn-contrast btn-sm'
            disabled={busy || !adult || !key.trim()}
          >
            {busy ? _('Testing…') : _('Test and Save')}
          </button>
        </form>
      )}
      <p role='status' className='min-h-6 px-4'>
        {message}
      </p>

      <Tips>
        <li>
          {_(
            'The key is encrypted on the server and never shown again. Never share it: it works like a password.',
          )}
        </li>
        <li>
          {_(
            'With the free tier, Google may use what you send to improve its products, and people may read it. Do not send private text.',
          )}
        </li>
        <li>{_('What you use counts towards your own Google quota.')}</li>
      </Tips>
    </div>
  );
};

export default CozyAiKeyPanel;
