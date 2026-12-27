import React from 'react';
import { MdArrowDropDown } from 'react-icons/md';
import MenuItem from '@/components/MenuItem';
import Menu from '@/components/Menu';
import Dropdown from '@/components/Dropdown';
import { useTranslation } from '@/hooks/useTranslation';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import type { BookToolProvider } from './registry';
import { useBookToolProvider } from './useBookToolProvider';

interface BookToolMenuProps {
  bookKey: string;
  provider: BookToolProvider;
  setIsDropdownOpen?: (open: boolean) => void;
}

const BookToolMenu: React.FC<BookToolMenuProps> = ({ bookKey, provider, setIsDropdownOpen }) => {
  const sections = provider.useSections(bookKey);
  return (
    <Menu
      className='dropdown-content no-triangle z-20 mt-1.5 w-64 border bgcolor-base-200 shadow-2xl'
      onCancel={() => setIsDropdownOpen?.(false)}
    >
      {sections.map((section, i) => (
        <React.Fragment key={section.id}>
          {i > 0 && !(section.kind === 'action' && sections[i - 1]!.kind === 'action') && (
            <hr aria-hidden='true' className='border-base-300 my-1' />
          )}
          {section.kind === 'choice' ? (
            <>
              <div className='text-base-content/60 px-4 pb-1 pt-2 text-xs font-semibold'>
                {section.title}
              </div>
              {section.options.map((option) => (
                <MenuItem
                  key={option.value}
                  label={option.label}
                  description={option.description}
                  disabled={option.disabled}
                  toggled={section.value === option.value}
                  transient
                  setIsDropdownOpen={setIsDropdownOpen}
                  onClick={() => section.onSelect(option.value)}
                />
              ))}
            </>
          ) : (
            <MenuItem
              label={section.label}
              toggled={section.toggled}
              transient
              setIsDropdownOpen={setIsDropdownOpen}
              onClick={section.onClick}
            />
          )}
        </React.Fragment>
      ))}
    </Menu>
  );
};

const BookToolButton: React.FC<{ bookKey: string; provider: BookToolProvider }> = ({
  bookKey,
  provider,
}) => {
  const _ = useTranslation();
  const iconSize = useResponsiveSize(16);
  const text = provider.useMenuText?.(bookKey);
  const { Icon } = provider;
  if (!text) {
    return (
      <span className='flex items-center gap-1 px-1 text-sm'>
        <Icon size={iconSize} />
        <span className='hidden whitespace-nowrap sm:inline'>{_(provider.label)}</span>
      </span>
    );
  }
  return (
    <span className='bg-base-300/60 eink-bordered flex h-7 items-center gap-0.5 whitespace-nowrap rounded-full ps-3 pe-1.5 text-sm font-medium'>
      {text}
      <MdArrowDropDown aria-hidden='true' size={18} />
    </span>
  );
};

/** Runs the provider's per-book effects; mounted with the header. */
const BookToolEffects: React.FC<{ bookKey: string; provider: BookToolProvider }> = ({
  bookKey,
  provider,
}) => {
  provider.useBookEffects?.(bookKey);
  return null;
};

/**
 * The book type's own menu in the reader header. Renders nothing for books
 * whose type registered no tools.
 */
const BookToolbar: React.FC<{
  bookKey: string;
  onToggle?: (isOpen: boolean) => void;
}> = ({ bookKey, onToggle }) => {
  const _ = useTranslation();
  const provider = useBookToolProvider(bookKey);
  if (!provider) return null;
  return (
    <>
      <BookToolEffects bookKey={bookKey} provider={provider} />
      <Dropdown
        label={_(provider.label)}
        className='exclude-title-bar-mousedown dropdown-bottom dropdown-start'
        buttonClassName='btn btn-ghost h-8 min-h-8 gap-1 rounded-full px-1'
        toggleButton={<BookToolButton bookKey={bookKey} provider={provider} />}
        onToggle={onToggle}
      >
        <BookToolMenu bookKey={bookKey} provider={provider} />
      </Dropdown>
    </>
  );
};

export default BookToolbar;
