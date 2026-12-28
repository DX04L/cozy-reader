// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { HIGHLIGHT_COLOR_HEX } from '@/services/constants';
import { resolveHighlightHex, upgradeHighlightPalette } from '@/utils/highlightPalette';
import { TEXT_MARKER_COLOR_HEX } from '@/vendor/shared-engines/text-annotation/engine.mjs';

describe('highlight palette', () => {
  it('turns a saved copy of the vivid defaults into the pastels', () => {
    expect(upgradeHighlightPalette({ ...TEXT_MARKER_COLOR_HEX })).toEqual(HIGHLIGHT_COLOR_HEX);
  });

  it('keeps the colors the reader picked, and is safe to run again', () => {
    const saved = { ...TEXT_MARKER_COLOR_HEX, red: '#123456' };
    const once = upgradeHighlightPalette(saved);
    expect(once).toEqual({ ...HIGHLIGHT_COLOR_HEX, red: '#123456' });
    expect(upgradeHighlightPalette(once)).toEqual(once);
    expect(upgradeHighlightPalette(undefined)).toEqual({});
  });

  it('draws notes saved with the orange hex in the pastel orange', () => {
    expect(resolveHighlightHex({}, '#fb923c')).toBe('#fac48e');
    expect(resolveHighlightHex({}, '#abcdef')).toBe('#abcdef');
    expect(resolveHighlightHex({}, 'yellow')).toBe('#f9db82');
    expect(resolveHighlightHex({ yellow: '#111111' }, 'yellow')).toBe('#111111');
    expect(resolveHighlightHex({}, 'unknown')).toBeUndefined();
  });
});
