export const TEXT_MARKER_STYLES: readonly ['highlight', 'underline', 'squiggly'];
export const TEXT_MARKER_COLOR_HEX: Readonly<Record<'red' | 'yellow' | 'green' | 'blue' | 'violet', string>>;
export const TEXT_MARKER_EXTRA_COLOR: '#fb923c';
export const TEXT_MARKER_DEFAULT_COLORS: readonly ['red', 'yellow', 'green', 'blue', 'violet'];
export const TEXT_SELECTION_MENU: Readonly<{
  maxWidth: 320;
  columns: 2;
  maxRows: 4;
  rowHeight: 44;
  paletteHeight: 90;
  swatchSize: 32;
}>;
export function getTextMarkerColors(
  custom?: readonly string[],
  options?: { sixColors?: boolean; selectedColor?: string },
): string[];
export type CommonTextAction = 'annotate' | 'copy' | 'tts' | 'assistant' | 'highlight';
export function getTextSelectionMenuOrder<T extends string>(
  configured?: readonly T[],
  capabilities?: { readAloud?: boolean; assistant?: boolean },
): Array<T | CommonTextAction>;
export function getTextSelectionMenuGrid(count: number): { rows: number; columns: number };
export type TextAnnotationIntent = 'toggle' | 'restyle' | 'ensure';
export type TextAnnotationOperation = { index: number; anchor: string; action: 'create' | 'update' | 'remove' | 'keep' };
export function planTextAnnotationChanges(
  anchors: readonly (string | null | undefined)[],
  existingAnchors: ReadonlySet<string>,
  intent?: TextAnnotationIntent,
): TextAnnotationOperation[];
