import type { HighlightColor } from '@/types/book';
import {
  TEXT_MARKER_COLOR_HEX,
  TEXT_MARKER_EXTRA_COLOR,
} from '@/vendor/shared-engines/text-annotation/engine.mjs';

// The pastels of the LinFamily QT marker (owner, 2026-12), with a violet and an
// orange of the same tone. The shared engine still names the colors.
export const PASTEL_HIGHLIGHT_COLORS: Record<HighlightColor, string> = {
  red: '#f7ae9c',
  yellow: '#f9db82',
  green: '#bde4a2',
  blue: '#ade4ee',
  violet: '#cfbdf2',
};

// The sixth color is saved in notes as this hex, not as a name. Keep it as the
// id, so notes stay valid in older builds, and only draw it in the new tone.
const PASTEL_ORANGE = '#fac48e';

/**
 * Settings save the whole palette, so a reader who never edited a color still
 * has the engine's vivid ones saved, here or on a synced device. Give those the
 * pastel, and leave a color the reader picked alone.
 */
export const upgradeHighlightPalette = (
  saved: Record<HighlightColor, string> | undefined,
): Record<HighlightColor, string> => {
  const former: Record<string, string> = TEXT_MARKER_COLOR_HEX;
  return Object.fromEntries(
    Object.entries(saved ?? {}).map(([name, hex]) => [
      name,
      former[name] === hex?.toLowerCase() ? PASTEL_HIGHLIGHT_COLORS[name]! : hex,
    ]),
  );
};

/** The hex a highlight color is drawn in, `undefined` for an unknown name. */
export const resolveHighlightHex = (
  custom: Record<HighlightColor, string> | undefined,
  color: HighlightColor,
): string | undefined => {
  if (color === TEXT_MARKER_EXTRA_COLOR) return custom?.[color] ?? PASTEL_ORANGE;
  if (color.startsWith('#')) return custom?.[color] ?? color;
  return custom?.[color] ?? PASTEL_HIGHLIGHT_COLORS[color];
};
