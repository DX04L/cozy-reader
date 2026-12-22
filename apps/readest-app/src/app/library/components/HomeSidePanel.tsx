import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { MdOutlineCollectionsBookmark, MdOutlineDoneAll, MdOutlineEventNote } from 'react-icons/md';
import { Book } from '@/types/book';
import { useTranslation } from '@/hooks/useTranslation';
import BookCover from '@/components/BookCover';
import BookContextMenuPopup, { type BookContextMenuItem } from './BookContextMenuPopup';

export type HomeView = 'books' | 'plan' | 'finished';

interface HomeSidePanelProps {
  books: Book[];
  view: HomeView;
  activeShelf: string | null;
  planBadge?: string | null;
  onSelectView: (view: HomeView) => void;
  onSelectShelf: (shelf: string) => void;
  onOpenBook: (book: Book) => void;
  onShowDetails?: (book: Book) => void;
  className?: string;
}

const NavItem: React.FC<{
  icon: React.ReactNode;
  label: string;
  trailing?: React.ReactNode;
  active?: boolean;
  onClick: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
}> = ({ icon, label, trailing, active, onClick, onContextMenu }) => (
  <button
    type='button'
    onClick={onClick}
    onContextMenu={onContextMenu}
    aria-current={active ? 'page' : undefined}
    className={clsx(
      'flex min-h-11 w-full items-center gap-4 rounded-e-full py-1.5 pe-4 ps-6 text-start text-sm',
      active
        ? 'bg-primary/15 text-primary eink-bordered font-medium'
        : 'text-base-content/85 hover:bg-base-300/60',
    )}
  >
    <span className='flex w-6 shrink-0 justify-center text-xl'>{icon}</span>
    <span className='min-w-0 grow truncate'>{label}</span>
    {trailing != null && <span className='shrink-0 text-xs opacity-80'>{trailing}</span>}
  </button>
);

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className='text-base-content/70 px-6 pb-1 pt-5 text-sm font-medium'>{children}</div>
);

const Thumb: React.FC<{ book?: Book }> = ({ book }) =>
  book ? (
    <span className='block h-8 w-6 overflow-hidden rounded-sm shadow-sm'>
      <BookCover mode='grid' book={book} />
    </span>
  ) : (
    <span className='bg-base-300 block h-8 w-6 rounded-sm' />
  );

const percentOf = (book: Book) =>
  book.progress && book.progress[1] > 0
    ? Math.round((book.progress[0] / book.progress[1]) * 100)
    : null;

const HomeSidePanel: React.FC<HomeSidePanelProps> = ({
  books,
  view,
  activeShelf,
  planBadge,
  onSelectView,
  onSelectShelf,
  onOpenBook,
  onShowDetails,
  className,
}) => {
  const _ = useTranslation();

  // Desktop right-click menus (Play Books / Material convention): the same
  // in-app popup the bookshelf uses, so keyboard and pointer behave alike.
  const [menu, setMenu] = useState<{ x: number; y: number; items: BookContextMenuItem[] } | null>(
    null,
  );
  const menuFor = (items: BookContextMenuItem[]) => (e: React.MouseEvent) => {
    e.preventDefault();
    setMenu({ x: e.clientX, y: e.clientY, items });
  };

  const liveBooks = useMemo(() => books.filter((b) => !b.deletedAt), [books]);
  const finishedCount = useMemo(
    () => liveBooks.filter((b) => b.readingStatus === 'finished').length,
    [liveBooks],
  );
  const recent = useMemo(
    () =>
      liveBooks
        .filter((b) => b.progress && b.readingStatus !== 'finished')
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .slice(0, 4),
    [liveBooks],
  );
  const shelves = useMemo(() => {
    const map = new Map<string, Book[]>();
    for (const book of liveBooks) {
      const top = book.groupName?.split('/')[0]?.trim();
      if (top) map.set(top, [...(map.get(top) ?? []), book]);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [liveBooks]);

  return (
    <nav
      id='library-home-panel'
      aria-label={_('Home')}
      className={clsx('flex h-full w-64 shrink-0 flex-col overflow-y-auto pb-4 pt-2', className)}
    >
      <NavItem
        icon={<MdOutlineCollectionsBookmark />}
        label={_('Books')}
        trailing={liveBooks.length}
        active={view === 'books' && !activeShelf}
        onClick={() => onSelectView('books')}
        onContextMenu={menuFor([{ text: _('Open'), action: () => onSelectView('books') }])}
      />
      <NavItem
        icon={<MdOutlineEventNote />}
        label={_('Reading Plans')}
        trailing={planBadge}
        active={view === 'plan'}
        onClick={() => onSelectView('plan')}
        onContextMenu={menuFor([{ text: _('Open'), action: () => onSelectView('plan') }])}
      />
      <NavItem
        icon={<MdOutlineDoneAll />}
        label={_('Finished')}
        trailing={finishedCount}
        active={view === 'finished'}
        onClick={() => onSelectView('finished')}
        onContextMenu={menuFor([{ text: _('Open'), action: () => onSelectView('finished') }])}
      />

      {recent.length > 0 && (
        <>
          <SectionLabel>{_('Continue Reading')}</SectionLabel>
          {recent.map((book) => (
            <NavItem
              key={book.hash}
              icon={<Thumb book={book} />}
              label={book.title}
              trailing={percentOf(book) != null ? `${percentOf(book)}%` : null}
              onClick={() => onOpenBook(book)}
              onContextMenu={menuFor([
                { text: _('Open'), action: () => onOpenBook(book) },
                ...(onShowDetails
                  ? [{ text: _('Show Book Details'), action: () => onShowDetails(book) }]
                  : []),
              ])}
            />
          ))}
        </>
      )}

      <SectionLabel>{_('Shelves')}</SectionLabel>
      {shelves.length > 0 ? (
        shelves.map(([name, shelfBooks]) => (
          <NavItem
            key={name}
            icon={<Thumb book={shelfBooks[0]} />}
            label={name}
            trailing={shelfBooks.length}
            active={view === 'books' && activeShelf === name}
            onClick={() => onSelectShelf(name)}
            onContextMenu={menuFor([{ text: _('Open Shelf'), action: () => onSelectShelf(name) }])}
          />
        ))
      ) : (
        <p className='text-base-content/60 px-6 py-1 text-xs'>
          {_('Group books into shelves from a book’s menu.')}
        </p>
      )}

      {menu && (
        <BookContextMenuPopup
          position={{ x: menu.x, y: menu.y }}
          items={menu.items}
          onClose={() => setMenu(null)}
        />
      )}
    </nav>
  );
};

export default HomeSidePanel;
