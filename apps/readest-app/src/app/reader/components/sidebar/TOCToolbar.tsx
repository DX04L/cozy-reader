import React from 'react';
import { MdCheck, MdSort } from 'react-icons/md';
import { useEnv } from '@/context/EnvContext';
import { useBookData } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { useTranslation } from '@/hooks/useTranslation';
import { saveViewSettings } from '@/helpers/settings';
import Dropdown from '@/components/Dropdown';
import Menu from '@/components/Menu';
import MenuItem from '@/components/MenuItem';
import { useBookToolProvider } from '../bookTools/useBookToolProvider';

const TOCMenu: React.FC<{
  bookKey: string;
  canSort: boolean;
  menuClassName?: string;
  setIsDropdownOpen?: (isOpen: boolean) => void;
}> = ({ bookKey, canSort, menuClassName, setIsDropdownOpen }) => {
  const _ = useTranslation();
  const { envConfig } = useEnv();
  const { getViewSettings, recreateViewer } = useReaderStore();
  const bookDoc = useBookData(bookKey)?.bookDoc;
  const viewSettings = getViewSettings(bookKey);
  const isSorted = !!viewSettings?.sortedTOC;
  const showThumbnails = viewSettings?.showTOCThumbnails ?? true;

  const toggleSort = async () => {
    setIsDropdownOpen?.(false);
    await saveViewSettings(envConfig, bookKey, 'sortedTOC', !isSorted, true, false);
    recreateViewer(envConfig, bookKey);
  };
  const toggleThumbnails = () => {
    setIsDropdownOpen?.(false);
    void saveViewSettings(envConfig, bookKey, 'showTOCThumbnails', !showThumbnails, true, false);
  };

  return (
    <Menu
      className={`dropdown-content z-20 shadow-2xl ${menuClassName ?? ''}`}
      onCancel={() => setIsDropdownOpen?.(false)}
    >
      {canSort && (
        <MenuItem
          label={_('Sort TOC by Page')}
          Icon={isSorted ? MdCheck : undefined}
          onClick={toggleSort}
        />
      )}
      {bookDoc?.getPageThumbnail && (
        <MenuItem
          label={_('Show Page Thumbnails')}
          Icon={showThumbnails ? MdCheck : undefined}
          onClick={toggleThumbnails}
        />
      )}
    </Menu>
  );
};

/** The table of contents' own options; nothing when the book has none to offer. */
const TOCToolbar: React.FC<{ bookKey: string }> = ({ bookKey }) => {
  const _ = useTranslation();
  const bookDoc = useBookData(bookKey)?.bookDoc;
  const hasFixedContents = !!useBookToolProvider(bookKey)?.hasFixedContents;
  const canSort = !!bookDoc?.toc?.length && !hasFixedContents;
  if (!canSort && !bookDoc?.getPageThumbnail) return null;
  return (
    <div className='flex h-9 shrink-0 items-center justify-end pe-3'>
      <Dropdown
        label={_('Table of Contents Options')}
        className='dropdown-bottom dropdown-end'
        menuClassName='no-triangle mt-1'
        buttonClassName='btn btn-ghost btn-circle h-8 min-h-8 w-8 p-0'
        toggleButton={<MdSort className='fill-base-content' size={18} />}
      >
        <TOCMenu bookKey={bookKey} canSort={canSort} />
      </Dropdown>
    </div>
  );
};

export default TOCToolbar;
