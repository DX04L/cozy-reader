import React from 'react';
import Menu from '@/components/Menu';
import ReadingSettingsContent from './ReadingSettingsContent';

interface DisplayPanelProps {
  bookKey: string;
  setIsDropdownOpen?: (open: boolean) => void;
}

/** Desktop Aa popover; mobile mounts the same content in its footer. */
const DisplayPanel: React.FC<DisplayPanelProps> = ({ bookKey, setIsDropdownOpen }) => (
  <Menu
    className='display-panel dropdown-content no-triangle bgcolor-base-200 z-20 mt-1.5 w-88 max-w-[calc(100vw-32px)] border p-4! shadow-2xl'
    onCancel={() => setIsDropdownOpen?.(false)}
  >
    <ReadingSettingsContent bookKey={bookKey} onClose={() => setIsDropdownOpen?.(false)} />
  </Menu>
);

export default DisplayPanel;
