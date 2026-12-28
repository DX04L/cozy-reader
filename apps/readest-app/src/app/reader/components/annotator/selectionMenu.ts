/**
 * Size of the labeled selection menu, in px before `useResponsiveSize`: colors,
 * marker styles, then one tool per line. The popup is placed before it renders,
 * so its height has to be known here.
 */
export const SELECTION_MENU = {
  width: 232,
  padding: 8,
  colorsPerRow: 6,
  swatchSize: 24,
  colorRowHeight: 34,
  styleRowHeight: 38,
  dividerHeight: 9,
  toolRowHeight: 36,
} as const;

export const getSelectionMenuHeight = (toolCount: number, colorCount: number): number => {
  const m = SELECTION_MENU;
  const palette = colorCount
    ? Math.ceil(colorCount / m.colorsPerRow) * m.colorRowHeight + m.styleRowHeight
    : 0;
  const divider = palette && toolCount ? m.dividerHeight : 0;
  // The border is drawn inside the box.
  return 2 * m.padding + 2 + palette + divider + toolCount * m.toolRowHeight;
};
