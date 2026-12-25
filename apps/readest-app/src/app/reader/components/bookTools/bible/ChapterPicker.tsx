import clsx from 'clsx';
import React, { useState } from 'react';
import { MdClose } from 'react-icons/md';
import { useThemeStore } from '@/store/themeStore';
import { useTranslation } from '@/hooks/useTranslation';
import {
  chapterCount,
  type BibleTranslation,
  BIBLE_NT_START,
  type BiblePosition,
} from '@/services/bible/translations';

interface ChapterPickerProps {
  names: string[];
  translation: BibleTranslation;
  current: BiblePosition;
  onPick: (pos: BiblePosition) => void;
  onClose: () => void;
}

/** Books (Old / New Testament), then the chapters of the chosen book. */
const ChapterPicker: React.FC<ChapterPickerProps> = ({
  names,
  translation,
  current,
  onPick,
  onClose,
}) => {
  const _ = useTranslation();
  const insets = useThemeStore((state) => state.safeAreaInsets);
  const [book, setBook] = useState<number | null>(null);

  const bookButton = (i: number) => (
    <button
      key={i}
      className={clsx(
        'eink-bordered rounded-lg px-2 py-2 text-start text-sm disabled:opacity-40',
        i === current.book ? 'bg-base-300 font-semibold' : 'hover:bg-base-200',
      )}
      disabled={!chapterCount(i, translation)}
      onClick={() => setBook(i)}
    >
      {names[i]}
    </button>
  );

  return (
    <div
      role='dialog'
      aria-label={_('Choose a Chapter')}
      className='bg-base-100 fixed inset-0 z-50 flex flex-col'
      style={{ paddingTop: insets?.top ?? 0, paddingBottom: insets?.bottom ?? 0 }}
    >
      <div className='border-base-300 flex h-12 shrink-0 items-center gap-2 border-b px-3'>
        {book !== null && (
          <button className='btn btn-ghost btn-sm' onClick={() => setBook(null)}>
            {_('Bible Books')}
          </button>
        )}
        <span className='flex-1 truncate text-base font-semibold'>
          {book === null ? _('Choose a Book') : names[book]}
        </span>
        <button
          className='btn btn-ghost btn-sm h-9 min-h-9 w-9 p-0'
          aria-label={_('Close')}
          onClick={onClose}
        >
          <MdClose size={20} />
        </button>
      </div>
      <div className='min-h-0 flex-1 overflow-y-auto p-3'>
        {book === null ? (
          <>
            <h3 className='text-base-content/60 mb-2 text-xs font-semibold'>
              {_('Old Testament')}
            </h3>
            <div className='mb-4 grid grid-cols-3 gap-2 sm:grid-cols-5'>
              {names.slice(0, BIBLE_NT_START).map((_n, i) => bookButton(i))}
            </div>
            <h3 className='text-base-content/60 mb-2 text-xs font-semibold'>
              {_('New Testament')}
            </h3>
            <div className='grid grid-cols-3 gap-2 sm:grid-cols-5'>
              {names.slice(BIBLE_NT_START).map((_n, i) => bookButton(i + BIBLE_NT_START))}
            </div>
          </>
        ) : (
          <div className='grid grid-cols-5 gap-2 sm:grid-cols-10'>
            {Array.from({ length: chapterCount(book, translation) }, (_n, i) => i + 1).map((ch) => (
              <button
                key={ch}
                className={clsx(
                  'eink-bordered aspect-square rounded-lg text-sm',
                  book === current.book && ch === current.chapter
                    ? 'bg-base-300 font-semibold'
                    : 'hover:bg-base-200',
                )}
                onClick={() => onPick({ book, chapter: ch })}
              >
                {ch}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChapterPicker;
