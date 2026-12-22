// Shared Markup Engine: text-annotation policy, independent of the host renderer.
export const TEXT_MARKER_STYLES = Object.freeze(['highlight', 'underline', 'squiggly']);
export const TEXT_MARKER_COLOR_HEX = Object.freeze({
  red: '#f87171',
  yellow: '#facc15',
  green: '#4ade80',
  blue: '#60a5fa',
  violet: '#a78bfa',
});
export const TEXT_MARKER_EXTRA_COLOR = '#fb923c';
export const TEXT_MARKER_DEFAULT_COLORS = Object.freeze(Object.keys(TEXT_MARKER_COLOR_HEX));
export const TEXT_SELECTION_MENU = Object.freeze({
  maxWidth: 320,
  columns: 2,
  maxRows: 4,
  rowHeight: 44,
  paletteHeight: 90,
  swatchSize: 32,
});

// The extra color is an actual hex rather than a new legacy enum. Keep
// existing preferences and any custom palette entries valid on older hosts.
export function getTextMarkerColors(custom = [], { sixColors = true, selectedColor } = {}) {
  return [
    ...new Set([
      ...TEXT_MARKER_DEFAULT_COLORS,
      ...(sixColors || selectedColor === TEXT_MARKER_EXTRA_COLOR ? [TEXT_MARKER_EXTRA_COLOR] : []),
      ...custom,
    ]),
  ];
}

// Host-specific capabilities can hide unavailable actions, but not rearrange
// the common reading actions. Additional host tools follow the common group.
export function getTextSelectionMenuOrder(configured = [], { readAloud = true, assistant = true } = {}) {
  const common = ['annotate', 'copy'];
  if (readAloud) common.push('tts');
  if (assistant) common.push('assistant');
  common.push('highlight');
  const available = configured.filter(
    (id) => (id !== 'tts' || readAloud) && (id !== 'assistant' || assistant),
  );
  return [...new Set([...common, ...available])];
}

export function getTextSelectionMenuGrid(count) {
  return {
    rows: Math.max(1, Math.min(TEXT_SELECTION_MENU.maxRows, Math.ceil(count / TEXT_SELECTION_MENU.columns))),
    columns: TEXT_SELECTION_MENU.columns,
  };
}

// Anchors are opaque stable host IDs (EPUB CFI, DOM text offsets, etc.).
// Planning is deliberately non-mutating; persistence and rendered overlays
// remain with the host. A missing anchor makes an implicit toggle additive,
// never destructive. Restyling MUST preserve every non-style record field.
export function planTextAnnotationChanges(anchors, existingAnchors, intent = 'toggle') {
  const allMarked = anchors.length > 0 && anchors.every((anchor) => anchor && existingAnchors.has(anchor));
  const seen = new Set();
  const operations = [];
  anchors.forEach((anchor, index) => {
    if (!anchor || seen.has(anchor)) return;
    seen.add(anchor);
    let action = 'create';
    if (existingAnchors.has(anchor)) {
      if (intent === 'restyle') action = 'update';
      else if (intent === 'toggle' && allMarked) action = 'remove';
      else action = 'keep';
    }
    operations.push({ index, anchor, action });
  });
  return operations;
}
