import type { PageTurnStyle } from '@/types/book';
import { isTauriAppPlatform } from '@/services/environment';

/**
 * The page-turn animations this device can draw. The layered ones need an
 * engine with full View Transitions support or the Tauri captured turn;
 * engines like iOS 18 WebKit crash on them, so there only Push is offered
 * (readest#555).
 */
export const getPageTurnStyleOptions = (
  _: (key: string) => string,
  supportsLayeredTurns: boolean,
): { value: PageTurnStyle; label: string }[] => [
  { value: 'push', label: _('Push') },
  ...(supportsLayeredTurns || isTauriAppPlatform()
    ? [
        { value: 'slide' as const, label: _('Slide') },
        { value: 'curl' as const, label: _('Page Curl') },
        { value: 'flip' as const, label: _('Page Flip') },
      ]
    : []),
];

/** The style shown as chosen: one synced from another device may not run here. */
export const getShownPageTurnStyle = (
  style: PageTurnStyle | undefined,
  options: { value: PageTurnStyle }[],
): PageTurnStyle => options.find((option) => option.value === style)?.value ?? 'push';
