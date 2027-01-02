import { useCallback, useEffect } from 'react';
import { LuSparkles } from 'react-icons/lu';
import Button from '@/components/Button';
import { useTranslation } from '@/hooks/useTranslation';
import { getBookProgress } from '@/store/readerProgressStore';
import { useSettingsStore } from '@/store/settingsStore';
import { eventDispatcher } from '@/utils/event';
import { openAssistant } from '@/services/cozyAssistant';
import {
  READER_ASSISTANT_SELECTION,
  type ReaderAssistantSelection,
} from '@/services/readerAssistant';

/** The AI assistant's header button; the selection menu opens the same assistant. */
export default function ReaderAssistantPanel({
  bookKey,
  bookTitle,
}: {
  bookKey: string;
  bookTitle: string;
}) {
  const _ = useTranslation();
  const open = useCallback(
    (text?: string) => {
      const { setSettingsDialogBookKey, setRequestedPanel, setSettingsDialogOpen } =
        useSettingsStore.getState();
      const context = [bookTitle, getBookProgress(bookKey)?.sectionLabel]
        .filter(Boolean)
        .join(' · ');
      openAssistant({
        text,
        context,
        onKeySettings: () => {
          setSettingsDialogBookKey(bookKey);
          setRequestedPanel('AI');
          setSettingsDialogOpen(true);
        },
      }).catch(() =>
        eventDispatcher.dispatch('toast', {
          type: 'error',
          message: _('The AI assistant could not be opened. Please try again.'),
        }),
      );
    },
    [_, bookKey, bookTitle],
  );

  useEffect(() => {
    const onSelection = ({ detail }: CustomEvent<ReaderAssistantSelection>) => {
      if (detail.bookKey === bookKey) open(detail.text);
    };
    eventDispatcher.on(READER_ASSISTANT_SELECTION, onSelection);
    return () => eventDispatcher.off(READER_ASSISTANT_SELECTION, onSelection);
  }, [bookKey, open]);

  return (
    <Button icon={<LuSparkles size={18} />} label={_('AI Assistant')} onClick={() => open()} />
  );
}
