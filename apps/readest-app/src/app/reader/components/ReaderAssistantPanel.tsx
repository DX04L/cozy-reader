import { useEffect } from 'react';
import Script from 'next/script';
import { LuSparkles } from 'react-icons/lu';
import Button from '@/components/Button';
import { useTranslation } from '@/hooks/useTranslation';
import { openPinky } from '@/services/pinkyAssistant';
import { eventDispatcher } from '@/utils/event';
import {
  READER_ASSISTANT_SELECTION,
  type ReaderAssistantSelection,
} from '@/services/readerAssistant';

type PinkyIntro = {
  show: (options: {
    app: string;
    version: string;
    role: string;
    description: string;
    avatarUrl?: string;
  }) => boolean;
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

export default function ReaderAssistantPanel({ bookKey }: { bookKey: string }) {
  const _ = useTranslation();
  const open = (text?: string) =>
    openPinky(text).catch(() =>
      eventDispatcher.dispatch('toast', {
        type: 'error',
        message: _('Pinky-L could not be opened. Check your connection and try again.'),
      }),
    );

  useEffect(() => {
    const onSelection = ({ detail }: CustomEvent<ReaderAssistantSelection>) => {
      if (detail.bookKey === bookKey) void open(detail.text);
    };
    eventDispatcher.on(READER_ASSISTANT_SELECTION, onSelection);
    return () => eventDispatcher.off(READER_ASSISTANT_SELECTION, onSelection);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookKey]);

  return (
    <>
      <Script src='/pinky-l/onboarding.v1.js' strategy='afterInteractive' onReady={showIntro} />
      <Button
        icon={<LuSparkles size={18} />}
        label='Pinky-L 閱讀助手'
        onClick={() => void open()}
      />
    </>
  );
}
