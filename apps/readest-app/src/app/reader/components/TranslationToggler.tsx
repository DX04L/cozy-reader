import { RiTranslate2 } from 'react-icons/ri';

import { useTranslation } from '@/hooks/useTranslation';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import Button from '@/components/Button';
import { useTranslationToggle } from '../hooks/useTranslationToggle';

const TranslationToggler = ({ bookKey }: { bookKey: string }) => {
  const _ = useTranslation();
  const iconSize20 = useResponsiveSize(20);
  const {
    enabled: translationEnabled,
    available: translationAvailable,
    offered,
    toggle,
  } = useTranslationToggle(bookKey);

  // A greyed-out button the reader can't use only crowds the header (#8044).
  if (!offered) return null;

  return (
    <Button
      icon={
        <RiTranslate2
          className={translationEnabled ? 'text-blue-500' : 'text-base-content'}
          size={iconSize20}
        />
      }
      aria-label={_('Toggle Translation')}
      onClick={toggle}
      label={
        translationAvailable
          ? translationEnabled
            ? _('Disable Translation')
            : _('Enable Translation')
          : _('Translation Disabled')
      }
    ></Button>
  );
};

export default TranslationToggler;
