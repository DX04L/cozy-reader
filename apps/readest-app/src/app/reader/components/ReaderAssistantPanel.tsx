import { useEffect, useId, useRef, useState } from 'react';
import Script from 'next/script';
import { LuSparkles } from 'react-icons/lu';
import Button from '@/components/Button';
import { useTranslation } from '@/hooks/useTranslation';
import { getBookProgress } from '@/store/readerProgressStore';
import { eventDispatcher } from '@/utils/event';
import {
  READER_ASSISTANT_SELECTION,
  type ReaderAssistantContext,
  type ReaderAssistantSelection,
} from '@/services/readerAssistant';

const PINKY_ORIGIN = 'https://linfamily.pages.dev';
const PINKY_URL = PINKY_ORIGIN + '/pinky/';
// Old origin kept until the previous Worker is deleted in the Cloudflare dashboard.
const PILOT_ORIGINS = [
  'https://cozy-reader.darren710404.workers.dev',
  'https://aiebook.darren710404.workers.dev',
  'https://ai-ebook-reader-pilot.darren710404.workers.dev',
];
const MAX_SHARED_LENGTH = 320;
// On unless the reader unticked it on this device (owner, 2026-12).
const SHARE_SELECTION_KEY = 'pinky-l:share-selection';
const readShareSelection = () => {
  try {
    return localStorage.getItem(SHARE_SELECTION_KEY) !== 'off';
  } catch {
    return true;
  }
};

type PinkyIntro = {
  show: (options: {
    app: string;
    version: string;
    role: string;
    description: string;
    avatarUrl?: string;
  }) => boolean;
};

export default function ReaderAssistantPanel({
  bookKey,
  bookTitle,
}: {
  bookKey: string;
  bookTitle: string;
}) {
  const _ = useTranslation();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [context, setContext] = useState<ReaderAssistantContext | null>(null);
  // What the open panel hands to Pinky-L; null while it isn't loaded.
  const [sharedText, setSharedText] = useState<string | null>(null);
  const [shareSelection, setShareSelection] = useState(readShareSelection);
  const frame = useRef<HTMLIFrameElement>(null);
  const sent = useRef(false);
  const frameReady = useRef(false);
  // Pinky-L only accepts being embedded by these origins; elsewhere the panel
  // links to it instead.
  const openPanel = (selection = '') => {
    if (PILOT_ORIGINS.includes(window.location.origin)) {
      sent.current = false;
      setSharedText(readShareSelection() ? selection.trim().slice(0, MAX_SHARED_LENGTH) : '');
    }
    if (!dialog.current?.open) dialog.current?.showModal();
  };
  const changeShareSelection = (share: boolean) => {
    setShareSelection(share);
    try {
      localStorage.setItem(SHARE_SELECTION_KEY, share ? 'on' : 'off');
    } catch {}
    // Nothing can be taken back once sent, so unticking counts from the next time.
    if (!share || sharedText !== '' || !context?.selection) return;
    sent.current = false;
    setSharedText(context.selection.trim().slice(0, MAX_SHARED_LENGTH));
  };
  const showIntro = () => {
    (window as Window & { PinkyLIntro?: PinkyIntro }).PinkyLIntro?.show({
      app: 'ebook-reader',
      version: '20261228-1',
      role: '閱讀助手',
      avatarUrl: '/pinky-l/pinky-l.webp',
      description:
        '在閱讀頁反白詞語或句子，選 Pinky-L，就能解釋、翻譯、追問和語音朗讀。選取的文字（最多 320 字）會直接傳給 Pinky-L，不想分享時可在面板裡取消勾選。',
    });
  };
  const sendSelection = () => {
    if (sharedText === null || sent.current || !frame.current?.contentWindow) return;
    sent.current = true;
    frame.current.contentWindow.postMessage(
      { type: 'pinky-l-selection', text: sharedText },
      PINKY_ORIGIN,
    );
  };
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (
        event.origin !== PINKY_ORIGIN ||
        event.source !== frame.current?.contentWindow ||
        event.data?.type !== 'pinky-l-ready'
      )
        return;
      frameReady.current = true;
      sendSelection();
    };
    window.addEventListener('message', receive);
    if (frameReady.current) sendSelection();
    return () => window.removeEventListener('message', receive);
    // The selection, unless sharing is unticked, is the only transmitted value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedText]);

  useEffect(() => {
    const onSelection = ({ detail }: CustomEvent<ReaderAssistantSelection>) => {
      if (detail.bookKey !== bookKey) return;
      const progress = getBookProgress(bookKey);
      setContext({
        version: 1,
        source: 'ebook',
        documentId: bookKey,
        title: bookTitle,
        chapter: progress?.sectionLabel,
        location: detail.location ?? progress?.location,
        selection: detail.text,
      });
      openPanel(detail.text);
    };
    eventDispatcher.on(READER_ASSISTANT_SELECTION, onSelection);
    return () => eventDispatcher.off(READER_ASSISTANT_SELECTION, onSelection);
  }, [bookKey, bookTitle]);

  return (
    <>
      <Script src='/pinky-l/onboarding.v1.js' strategy='afterInteractive' onReady={showIntro} />
      <Button
        icon={<LuSparkles size={18} />}
        label='Pinky-L 閱讀助手'
        onClick={() => openPanel()}
      />
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className='eink-bordered bg-base-100 text-base-content fixed inset-y-0 start-auto end-0 m-0 h-dvh max-h-dvh w-full max-w-sm overflow-y-auto border-s p-6 backdrop:bg-black/25'
        onClose={() => {
          setContext(null);
          setSharedText(null);
          sent.current = false;
          frameReady.current = false;
        }}
      >
        <div className='mb-4 flex items-center justify-between gap-4'>
          <h2 id={titleId} className='text-lg font-semibold'>
            Pinky-L 閱讀助手
          </h2>
          <form method='dialog'>
            <button className='btn btn-ghost'>{_('Close')}</button>
          </form>
        </div>
        <p className='mb-3 font-medium'>{bookTitle}</p>
        {context?.chapter && <p className='mb-2 text-sm'>{context.chapter}</p>}
        {context?.selection && (
          <blockquote
            dir='auto'
            className='border-base-300 mb-4 whitespace-pre-wrap border-s-2 ps-3'
          >
            {context.selection}
          </blockquote>
        )}
        {context?.selection && (
          <label className='mb-3 flex cursor-pointer items-start gap-2 text-sm'>
            <input
              type='checkbox'
              className='checkbox checkbox-sm mt-0.5'
              checked={shareSelection}
              onChange={(event) => changeShareSelection(event.target.checked)}
            />
            <span>
              把選取的文字傳給 LinFamily 的 Pinky-L（最多 320
              字）。書名、章節、閱讀進度和整本書不會傳送。
            </span>
          </label>
        )}
        {sharedText === null ? (
          <a
            className='btn btn-primary w-full'
            href={PINKY_URL}
            target='_blank'
            rel='noopener noreferrer'
          >
            開啟 Pinky-L
          </a>
        ) : (
          <iframe
            ref={frame}
            title='Pinky-L 閱讀助手'
            src={PINKY_URL}
            allow='microphone'
            referrerPolicy='origin'
            onLoad={() => {
              frameReady.current = true;
              sendSelection();
            }}
            className='h-[65dvh] min-h-80 w-full rounded-lg border'
          />
        )}
        <p className='mt-3 text-xs'>
          如果內嵌登入受瀏覽器限制，可{' '}
          <a className='link' href={PINKY_URL} target='_blank' rel='noopener noreferrer'>
            另開 Pinky-L
          </a>
          （不會帶入選字）。
        </p>
      </dialog>
    </>
  );
}
