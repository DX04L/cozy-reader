import clsx from 'clsx';
import { useEffect, useMemo, useState } from 'react';
import { PiTrash } from 'react-icons/pi';
import { Book } from '@/types/book';
import { useLibraryStore } from '@/store/libraryStore';
import { useTranslation } from '@/hooks/useTranslation';
import { getTrashExpiresAt, isBookInTrash } from '@/utils/book';
import Dialog from '@/components/Dialog';

const DAY_MS = 24 * 60 * 60 * 1000;

export const setRecentlyDeletedDialogVisible = (visible: boolean) => {
  const dialog = document.getElementById('recently_deleted_window');
  if (dialog) {
    dialog.dispatchEvent(new CustomEvent('setDialogVisibility', { detail: { visible } }));
  }
};

interface RecentlyDeletedWindowProps {
  onRestore: (book: Book) => Promise<boolean>;
  onDeleteForever: (book: Book) => Promise<boolean>;
}

/**
 * Cozy Reader's "Recently Deleted": books deleted in the last 30 days, each
 * of which can be put back on the shelf or removed for good.
 */
export const RecentlyDeletedWindow = ({
  onRestore,
  onDeleteForever,
}: RecentlyDeletedWindowProps) => {
  const _ = useTranslation();
  const library = useLibraryStore((state) => state.library);
  const [isOpen, setIsOpen] = useState(false);
  const [busyHash, setBusyHash] = useState<string | null>(null);
  const [confirmHash, setConfirmHash] = useState<string | null>(null);

  useEffect(() => {
    const el = document.getElementById('recently_deleted_window');
    const handle = (event: Event) => {
      const visible = (event as CustomEvent).detail.visible;
      setIsOpen(visible);
      if (!visible) setConfirmHash(null);
    };
    el?.addEventListener('setDialogVisibility', handle);
    return () => el?.removeEventListener('setDialogVisibility', handle);
  }, []);

  const books = useMemo(
    () => library.filter(isBookInTrash).sort((a, b) => (b.trashedAt ?? 0) - (a.trashedAt ?? 0)),
    [library],
  );

  const run = async (book: Book, action: (book: Book) => Promise<boolean>) => {
    setBusyHash(book.hash);
    try {
      await action(book);
    } finally {
      setBusyHash(null);
      setConfirmHash(null);
    }
  };

  const daysLeft = (book: Book) =>
    Math.max(1, Math.ceil((getTrashExpiresAt(book) - Date.now()) / DAY_MS));

  const btn = clsx(
    'eink-bordered flex h-9 shrink-0 items-center justify-center rounded-lg px-3 text-sm font-medium',
    'hover:bg-base-200 transition-colors disabled:opacity-40',
  );

  return (
    <Dialog
      id='recently_deleted_window'
      isOpen={isOpen}
      title={_('Recently Deleted')}
      onClose={() => {
        setIsOpen(false);
        setConfirmHash(null);
      }}
      boxClassName='sm:!w-[520px] sm:!max-w-screen-sm sm:h-auto'
    >
      {isOpen && (
        <div className='flex flex-col gap-3 px-2 pb-4'>
          <p className='text-base-content/70 text-sm'>
            {_('Deleted books are kept here for 30 days, then removed permanently.')}
          </p>
          {books.length === 0 ? (
            <div className='text-base-content/60 flex flex-col items-center gap-2 py-10 text-sm'>
              <PiTrash className='h-8 w-8' />
              {_('No recently deleted books')}
            </div>
          ) : (
            <ul className='flex flex-col divide-y divide-base-300'>
              {books.map((book) => {
                const busy = busyHash === book.hash;
                const confirming = confirmHash === book.hash;
                return (
                  <li key={book.hash} className='flex items-center gap-3 py-2'>
                    <div className='min-w-0 flex-1'>
                      <div className='truncate text-sm font-medium'>{book.title}</div>
                      <div className='text-base-content/60 truncate text-xs'>
                        {[book.author, _('{{count}} days left', { count: daysLeft(book) })]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                    <button
                      className={btn}
                      disabled={!!busyHash}
                      onClick={() => run(book, onRestore)}
                    >
                      {_('Restore')}
                    </button>
                    <button
                      className={clsx(btn, confirming && 'text-error')}
                      disabled={!!busyHash}
                      onClick={() =>
                        confirming ? run(book, onDeleteForever) : setConfirmHash(book.hash)
                      }
                    >
                      {busy && confirming
                        ? '…'
                        : confirming
                          ? _('Confirm Delete')
                          : _('Delete Permanently')}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </Dialog>
  );
};
