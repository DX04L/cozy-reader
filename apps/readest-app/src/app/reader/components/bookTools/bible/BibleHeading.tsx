import { MdArrowDropDown } from 'react-icons/md';
import { useBookProgressValue } from '@/store/readerProgressStore';
import { useTranslation } from '@/hooks/useTranslation';
import { bibleBookNames } from '@/services/bible/translations';
import { useBibleStore } from './bibleStore';
import { verseOfProgress } from './currentVerse';
import { useCurrentTranslation } from './useCurrentTranslation';

/** The chapter being read, in place of the book's title; opens the chapter picker. */
export default function BibleHeading({ bookKey }: { bookKey: string }) {
  const _ = useTranslation();
  const translation = useCurrentTranslation(bookKey);
  const setPicking = useBibleStore((s) => s.setPicking);
  const chapter = useBookProgressValue(bookKey, (progress) => {
    const ref = verseOfProgress(bookKey, progress);
    return ref && translation ? `${bibleBookNames(translation)[ref.book]} ${ref.chapter}` : '';
  });
  const text = chapter || translation?.name || '';
  return (
    <button
      type='button'
      aria-label={`${_('Choose a Chapter')} - ${text}`}
      aria-haspopup='dialog'
      title={_('Choose a Chapter')}
      className='exclude-title-bar-mousedown touch-target hover:bg-base-300/50 focus-visible:ring-base-content/15 flex h-9 min-w-0 max-w-full items-center rounded-full ps-3 pe-1 text-sm font-semibold focus-visible:outline-hidden focus-visible:ring-2'
      onClick={() => setPicking(bookKey)}
    >
      <span className='truncate'>{text}</span>
      <MdArrowDropDown aria-hidden='true' className='shrink-0' size={20} />
    </button>
  );
}
