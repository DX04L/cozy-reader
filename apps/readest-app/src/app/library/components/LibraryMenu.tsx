import React from 'react';
import { PiSelectionAll } from 'react-icons/pi';

import { useTranslation } from '@/hooks/useTranslation';
import Menu from '@/components/Menu';
import MenuItem from '@/components/MenuItem';
import SettingsMenu from './SettingsMenu';
import ViewMenu from './ViewMenu';

interface LibraryMenuProps {
  /** Omitted when there are no shelf books to select, as in full text search. */
  onSelectBooks?: () => void;
  onPullLibrary: (fullRefresh?: boolean, verbose?: boolean) => void;
  setIsDropdownOpen?: (isOpen: boolean) => void;
}

/** The library header's only menu: account, library, reading tools, display and settings. */
const LibraryMenu: React.FC<LibraryMenuProps> = ({
  onSelectBooks,
  onPullLibrary,
  setIsDropdownOpen,
}) => {
  const _ = useTranslation();

  return (
    <Menu
      className='settings-menu dropdown-content no-triangle z-20 mt-2 min-w-64 max-w-[90vw] shadow-2xl'
      onCancel={() => setIsDropdownOpen?.(false)}
    >
      <SettingsMenu onPullLibrary={onPullLibrary} setIsDropdownOpen={setIsDropdownOpen}>
        {onSelectBooks && (
          <MenuItem
            label={_('Select Books')}
            Icon={PiSelectionAll}
            onClick={() => {
              setIsDropdownOpen?.(false);
              onSelectBooks();
            }}
          />
        )}
        <ViewMenu setIsDropdownOpen={setIsDropdownOpen} />
      </SettingsMenu>
    </Menu>
  );
};

export default LibraryMenu;
