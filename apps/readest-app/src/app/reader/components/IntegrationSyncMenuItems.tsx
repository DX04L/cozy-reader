import React from 'react';
import { useBookConfig } from '@/store/bookDataStore';
import { useSettingsStore } from '@/store/settingsStore';
import { useTranslation } from '@/hooks/useTranslation';
import { eventDispatcher } from '@/utils/event';
import MenuItem from '@/components/MenuItem';

interface ReaderMenuItemsProps {
  bookKey: string;
  setIsDropdownOpen?: (isOpen: boolean) => void;
}

/** Push, pull and link entries of the reading services the user has connected. */
const IntegrationSyncMenuItems: React.FC<ReaderMenuItemsProps> = ({
  bookKey,
  setIsDropdownOpen,
}) => {
  const _ = useTranslation();
  const { settings } = useSettingsStore();
  const bookConfig = useBookConfig(bookKey);
  // `provider` addresses one sync backend: KOSync, BookOrbit and Grimmory sync
  // progress through the same hook and would otherwise all answer.
  type ProgressProvider = 'kosync' | 'bookorbit' | 'grimmory';
  const handlePullKOSync = (provider: ProgressProvider) => () => {
    eventDispatcher.dispatch('pull-kosync', { bookKey: bookKey, provider });
    setIsDropdownOpen?.(false);
  };
  const handlePushKOSync = (provider: ProgressProvider) => () => {
    eventDispatcher.dispatch('push-kosync', { bookKey: bookKey, provider });
    setIsDropdownOpen?.(false);
  };
  const handlePushReadwise = () => {
    eventDispatcher.dispatch('readwise-push-all', { bookKey: bookKey });
    setIsDropdownOpen?.(false);
  };
  const handlePushNotion = () => {
    eventDispatcher.dispatch('notion-push-all', { bookKey: bookKey });
    setIsDropdownOpen?.(false);
  };
  const handlePushObsidian = () => {
    eventDispatcher.dispatch('obsidian-push-all', { bookKey: bookKey });
    setIsDropdownOpen?.(false);
  };
  const handlePushHardcoverNotes = () => {
    eventDispatcher.dispatch('hardcover-push-notes', { bookKey: bookKey });
    setIsDropdownOpen?.(false);
  };
  const handlePushHardcoverProgress = () => {
    eventDispatcher.dispatch('hardcover-push-progress', { bookKey: bookKey });
    setIsDropdownOpen?.(false);
  };
  // Hosted by ReaderContent (like the audiobook dialog) so the picker
  // outlives this dropdown.
  const handleLinkHardcoverBook = () => {
    eventDispatcher.dispatch('hardcover-link-book', { bookKey: bookKey });
    setIsDropdownOpen?.(false);
  };
  const hardcoverLink = bookConfig?.hardcover;
  const handlePushPageboundProgress = () => {
    eventDispatcher.dispatch('pagebound-push-progress', { bookKey: bookKey });
    setIsDropdownOpen?.(false);
  };
  const handleLinkPageboundBook = () => {
    eventDispatcher.dispatch('pagebound-link-book', { bookKey: bookKey });
    setIsDropdownOpen?.(false);
  };
  const pageboundLink = bookConfig?.pagebound;
  const pageboundEnabled = !!(settings.pagebound?.enabled && settings.pagebound.refreshToken);
  const obsidianEnabled = !!(settings.obsidian?.enabled && settings.obsidian.folder);
  const bookOrbitProgressSync = settings.bookorbit.enabled && settings.bookorbit.syncProgress;
  const grimmoryProgressSync = settings.grimmory.enabled && settings.grimmory.syncProgress;

  return (
    <>
      {settings.kosync.enabled && (
        <MenuItem label={_('KOReader Sync')} detailsOpen={false} buttonClass='py-2'>
          <ul className='flex flex-col ps-1'>
            <MenuItem label={_('Push Progress')} noIcon onClick={handlePushKOSync('kosync')} />
            <MenuItem label={_('Pull Progress')} noIcon onClick={handlePullKOSync('kosync')} />
          </ul>
        </MenuItem>
      )}
      {bookOrbitProgressSync && (
        <MenuItem label={_('BookOrbit Sync')} detailsOpen={false} buttonClass='py-2'>
          <ul className='flex flex-col ps-1'>
            <MenuItem label={_('Push Progress')} noIcon onClick={handlePushKOSync('bookorbit')} />
            <MenuItem label={_('Pull Progress')} noIcon onClick={handlePullKOSync('bookorbit')} />
          </ul>
        </MenuItem>
      )}
      {grimmoryProgressSync && (
        <MenuItem label={_('Grimmory Sync')} detailsOpen={false} buttonClass='py-2'>
          <ul className='flex flex-col ps-1'>
            <MenuItem label={_('Push Progress')} noIcon onClick={handlePushKOSync('grimmory')} />
            <MenuItem label={_('Pull Progress')} noIcon onClick={handlePullKOSync('grimmory')} />
          </ul>
        </MenuItem>
      )}
      {settings.readwise.enabled && (
        <MenuItem label={_('Readwise Sync')} detailsOpen={false} buttonClass='py-2'>
          <ul className='flex flex-col ps-1'>
            <MenuItem label={_('Push Highlights')} noIcon onClick={handlePushReadwise} />
          </ul>
        </MenuItem>
      )}
      {settings.notion.enabled && settings.notion.accessToken && settings.notion.databaseId && (
        <MenuItem label={_('Notion Sync')} detailsOpen={false} buttonClass='py-2'>
          <ul className='flex flex-col ps-1'>
            <MenuItem label={_('Push Notes')} noIcon onClick={handlePushNotion} />
          </ul>
        </MenuItem>
      )}
      {obsidianEnabled && (
        <MenuItem label={_('Obsidian Sync')} detailsOpen={false} buttonClass='py-2'>
          <ul className='flex flex-col ps-1'>
            <MenuItem label={_('Push Notes')} noIcon onClick={handlePushObsidian} />
          </ul>
        </MenuItem>
      )}
      {settings.hardcover.enabled && (
        <MenuItem label={_('Hardcover Sync')} detailsOpen={false} buttonClass='py-2'>
          <ul className='flex flex-col ps-1'>
            <MenuItem label={_('Push Progress')} noIcon onClick={handlePushHardcoverProgress} />
            <MenuItem label={_('Push Notes')} noIcon onClick={handlePushHardcoverNotes} />
            <MenuItem
              label={_('Link Book')}
              description={hardcoverLink?.title}
              noIcon
              onClick={handleLinkHardcoverBook}
            />
          </ul>
        </MenuItem>
      )}
      {pageboundEnabled && (
        <MenuItem label={_('Pagebound Sync')} detailsOpen={false} buttonClass='py-2'>
          <ul className='flex flex-col ps-1'>
            <MenuItem label={_('Push Progress')} noIcon onClick={handlePushPageboundProgress} />
            <MenuItem
              label={_('Link Book')}
              description={pageboundLink?.title}
              noIcon
              onClick={handleLinkPageboundBook}
            />
          </ul>
        </MenuItem>
      )}
    </>
  );
};

export default IntegrationSyncMenuItems;
