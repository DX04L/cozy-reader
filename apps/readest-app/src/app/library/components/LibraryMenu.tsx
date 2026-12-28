import React from 'react';
import { PiSelectionAll, PiSquaresFour } from 'react-icons/pi';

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
        <MenuItem label={_('Display Options')} Icon={PiSquaresFour}>
          <div className='ms-0 flex flex-col ps-4 before:hidden'>
            <ViewMenu setIsDropdownOpen={setIsDropdownOpen} />
          </div>
        </MenuItem>
      </SettingsMenu>
    </Menu>
  );
};

export default LibraryMenu;
