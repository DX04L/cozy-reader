import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import MenuItem from '@/components/MenuItem';
import SegmentedControl from '@/components/SegmentedControl';
import NumberInput from '@/components/settings/NumberInput';
import { useEnv } from '@/context/EnvContext';
import { saveSysSettings } from '@/helpers/settings';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import type { LibraryLayoutType } from '@/types/settings';
import { navigateToLibrary } from '@/utils/nav';

/** How the home page lays out books: list, grid or masonry, and the number of columns. */
const LibraryLayoutControls: React.FC = () => {
  const _ = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { envConfig } = useEnv();
  const { settings } = useSettingsStore();

  const viewMode = (searchParams?.get('view') || settings.libraryViewMode) as LibraryLayoutType;
  const autoColumns = settings.libraryAutoColumns;
  const columns = settings.libraryColumns;

  const viewOptions: { label: string; value: LibraryLayoutType }[] = [
    { label: _('List'), value: 'list' },
    { label: _('Grid'), value: 'grid' },
    { label: _('Masonry'), value: 'masonry' },
  ];

  const handleSetViewMode = async (value: LibraryLayoutType) => {
    await saveSysSettings(envConfig, 'libraryViewMode', value);

    const params = new URLSearchParams(window.location.search);
    params.set('view', value);
    navigateToLibrary(router, `${params.toString()}`);
  };

  const handleToggleAutoColumns = async () => {
    const newValue = !settings.libraryAutoColumns;
    await saveSysSettings(envConfig, 'libraryAutoColumns', newValue);
  };

  const handleSetColumns = async (value: number) => {
    await saveSysSettings(envConfig, 'libraryColumns', value);
    await saveSysSettings(envConfig, 'libraryAutoColumns', false);
  };

  return (
    <div className='flex flex-col gap-2'>
      <span className='text-base-content/70 text-xs font-medium'>{_('Layout')}</span>
      <SegmentedControl
        ariaLabel={_('Layout')}
        value={viewMode}
        options={viewOptions}
        onChange={handleSetViewMode}
        fullWidth
        className='bg-base-300/50! [&>button]:min-h-10 [&>button]:px-1!'
      />
      <MenuItem
        label={_('Auto Columns')}
        labelClass='text-nowrap!'
        buttonClass='min-h-10 py-2!'
        toggled={autoColumns}
        disabled={viewMode === 'list'}
        siblings={
          <NumberInput
            className='h-10! p-0! pe-1! ps-0!'
            inputClassName={`p-0! text-center text-base sm:text-sm w-10! h-6! pe-0! ${autoColumns ? 'opacity-50' : ''}`}
            label={''}
            value={columns}
            disabled={viewMode === 'list'}
            onChange={handleSetColumns}
            min={window.innerWidth < 640 ? 1 : window.innerWidth < 1024 ? 2 : 3}
            max={window.innerWidth < 640 ? 4 : window.innerWidth < 1024 ? 6 : 12}
          />
        }
        onClick={() => handleToggleAutoColumns()}
      />
    </div>
  );
};

export default LibraryLayoutControls;
