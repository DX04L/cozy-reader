import type { EnvConfigType } from '@/services/environment';
import type { PageTurnStyle } from '@/types/book';
import { useBookDataStore } from '@/store/bookDataStore';
import { useReaderStore } from '@/store/readerStore';
import { saveViewSettings } from '@/helpers/settings';
import { getStyles } from '@/utils/style';
import { getCurrentRendererLayout } from '@/hooks/useDuoPose';
import { applyPageTurnAttributes } from '../hooks/useCapturedTurn';

const refreshTurnAttributes = (bookKey: string) => {
  const { getView, getViewSettings } = useReaderStore.getState();
  const view = getView(bookKey);
  const viewSettings = getViewSettings(bookKey);
  const isFixedLayout = !!useBookDataStore.getState().getBookData(bookKey)?.isFixedLayout;
  if (view && viewSettings) applyPageTurnAttributes(view, viewSettings, isFixedLayout);
};

/** Switches one reflowable book between turning pages and scrolling. */
export const setBookScrolled = async (
  envConfig: EnvConfigType,
  bookKey: string,
  scrolled: boolean,
) => {
  const { getView, getViewSettings } = useReaderStore.getState();
  const saved = saveViewSettings(envConfig, bookKey, 'scrolled', scrolled, true, false);
  const renderer = getView(bookKey)?.renderer;
  const viewSettings = getViewSettings(bookKey);
  if (renderer && viewSettings) {
    renderer.setAttribute('flow', scrolled ? 'scrolled' : 'paginated');
    renderer.setAttribute(
      'max-inline-size',
      `${getCurrentRendererLayout(viewSettings).maxInlineSize}px`,
    );
    renderer.setStyles?.(getStyles(viewSettings));
  }
  // `scrolled` decides which engine owns a swipe, so the turn attributes follow it.
  refreshTurnAttributes(bookKey);
  await saved;
};

/** Sets the page-turn animation, or none. */
export const setPageTurn = async (
  envConfig: EnvConfigType,
  bookKey: string,
  style: PageTurnStyle | 'none',
) => {
  const { getView, getViewSettings } = useReaderStore.getState();
  const animated = style !== 'none';
  await saveViewSettings(envConfig, bookKey, 'animated', animated, false, false);
  if (animated) await saveViewSettings(envConfig, bookKey, 'pageTurnStyle', style, false, false);
  const isEink = !!getViewSettings(bookKey)?.isEink;
  getView(bookKey)?.renderer.toggleAttribute('animated', animated && !isEink);
  refreshTurnAttributes(bookKey);
};
