import clsx from 'clsx';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FaCheck } from 'react-icons/fa';
import { MdLibraryAddCheck } from 'react-icons/md';
import { HighlightColor, HighlightStyle } from '@/types/book';
import {
  TEXT_MARKER_STYLES,
  TEXT_MARKER_EXTRA_COLOR,
  getTextMarkerColors,
} from '@/vendor/shared-engines/text-annotation/engine.mjs';
import { useEnv } from '@/context/EnvContext';
import { useThemeStore } from '@/store/themeStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useSettingsStore } from '@/store/settingsStore';
import { useResponsiveSize } from '@/hooks/useResponsiveSize';
import { useDragScroll } from '@/hooks/useDragScroll';
import { saveSysSettings } from '@/helpers/settings';
import { LONG_HOLD_THRESHOLD } from '@/services/constants';
import { getHighlightColorLabel } from '../../utils/annotatorUtil';
import { resolveHighlightHex } from '@/utils/highlightPalette';
import { stubTranslation as _ } from '@/utils/misc';
import { SELECTION_MENU } from './selectionMenu';

// Register strings for the i18next extractor. These keys are translated by the
// component via `useTranslation` below.
const styles = TEXT_MARKER_STYLES;
// The names on the labeled menu's style buttons.
const styleNames: Record<HighlightStyle, string> = {
  highlight: _('Marker'),
  underline: _('Underline'),
  squiggly: _('Wavy'),
};
void [_('highlight'), _('underline'), _('squiggly')];
void [_('red'), _('yellow'), _('green'), _('blue'), _('violet'), _('orange')];

interface HighlightOptionsProps {
  compact?: boolean;
  inline?: boolean;
  isVertical: boolean;
  popupWidth: number;
  popupHeight: number;
  triangleDir: 'up' | 'down' | 'left' | 'right';
  selectedStyle: HighlightStyle;
  selectedColor: HighlightColor;
  globalToggleAvailable?: boolean;
  globalToggleActive?: boolean;
  onToggleGlobal?: () => void;
  onHandleHighlight: (update: boolean) => void;
  onDismiss?: () => void;
}

const OPTIONS_HEIGHT_PIX = 28;
const OPTIONS_PADDING_PIX = 16;
const LABEL_PREVIEW_MS = 2200;

const HighlightOptions: React.FC<HighlightOptionsProps> = ({
  compact = false,
  inline = false,
  isVertical,
  popupWidth,
  popupHeight,
  triangleDir,
  selectedStyle: _selectedStyle,
  selectedColor: _selectedColor,
  globalToggleAvailable = false,
  globalToggleActive = false,
  onToggleGlobal,
  onHandleHighlight,
  onDismiss,
}) => {
  const _ = useTranslation();
  const { envConfig } = useEnv();
  const { settings } = useSettingsStore();
  const { isDarkMode } = useThemeStore();
  const globalReadSettings = settings.globalReadSettings;
  const isEink = settings.globalViewSettings.isEink;
  const isColorEink = settings.globalViewSettings.isColorEink;
  const isBwEink = isEink && !isColorEink;
  const einkBgColor = isDarkMode ? '#000000' : '#ffffff';
  const einkFgColor = isDarkMode ? '#ffffff' : '#000000';
  const customColors = globalReadSettings.customHighlightColors;
  const userColors = globalReadSettings.userHighlightColors ?? [];
  const allColors = getTextMarkerColors(
    userColors.map((c) => c.hex),
    {
      sixColors: inline,
      selectedColor: _selectedColor,
    },
  );
  const [selectedStyle, setSelectedStyle] = useState<HighlightStyle>(_selectedStyle);
  const [selectedColor, setSelectedColor] = useState<HighlightColor>(_selectedColor);
  useEffect(() => {
    setSelectedStyle(_selectedStyle);
    setSelectedColor(_selectedColor);
  }, [_selectedStyle, _selectedColor]);
  const [previewColor, setPreviewColor] = useState<HighlightColor | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressTapRef = useRef(false);
  const colorStripRef = useRef<HTMLDivElement | null>(null);
  const optionsGap = useResponsiveSize(compact ? 4 : 8);
  const size6 = useResponsiveSize(6);
  const size8 = useResponsiveSize(8);
  const size10 = useResponsiveSize(10);
  const size16 = useResponsiveSize(16);
  const size30 = useResponsiveSize(30);
  // Keep four colors visible for compact toolbars and five for larger toolbars.
  const minColors = compact ? 4 : 5;
  const colorStripMinLength = minColors * size16 + (minColors - 1) * size6 + 2 * size8 + 2;
  const highlightOptionsHeightPx = useResponsiveSize(OPTIONS_HEIGHT_PIX);
  const highlightOptionsPaddingPx = useResponsiveSize(OPTIONS_PADDING_PIX);
  const swatchSize = useResponsiveSize(SELECTION_MENU.swatchSize);
  const colorRowHeight = useResponsiveSize(SELECTION_MENU.colorRowHeight);
  const styleRowHeight = useResponsiveSize(SELECTION_MENU.styleRowHeight);
  const optionsRef = useRef<HTMLDivElement>(null);
  const preferBefore = triangleDir === 'up' || triangleDir === 'left';
  const [placeBefore, setPlaceBefore] = useState(preferBefore);
  const optionsOffset = highlightOptionsHeightPx + highlightOptionsPaddingPx;

  useLayoutEffect(() => {
    if (inline) return;
    const popup = optionsRef.current?.offsetParent;
    const frame = popup instanceof HTMLElement ? popup.offsetParent : null;
    if (!popup || !frame) return;
    const updatePlacement = () => {
      const rect = popup.getBoundingClientRect();
      const bounds = frame.getBoundingClientRect();
      const before = isVertical
        ? rect.left - Math.max(0, bounds.left)
        : rect.top - Math.max(0, bounds.top);
      const after = isVertical
        ? Math.min(window.innerWidth, bounds.right) - rect.right
        : Math.min(window.innerHeight, bounds.bottom) - rect.bottom;
      // The toolbar is clamped separately. Keep its floating style/color row
      // inside the book cell too, even when the selection fills the page.
      setPlaceBefore(
        preferBefore
          ? before >= optionsOffset || before >= after
          : after < optionsOffset && before > after,
      );
    };
    updatePlacement();
    // Popup adjusts its position after measuring its height; selection drags
    // and scrolling also move it without resizing the options themselves.
    const observer = new MutationObserver(updatePlacement);
    observer.observe(popup, { attributes: true, attributeFilter: ['style'] });
    const resizeObserver = new ResizeObserver(updatePlacement);
    resizeObserver.observe(frame);
    window.addEventListener('resize', updatePlacement);
    return () => {
      observer.disconnect();
      resizeObserver.disconnect();
      window.removeEventListener('resize', updatePlacement);
    };
  }, [inline, isVertical, preferBefore, optionsOffset]);

  const {
    isDragging: isDraggingColorStrip,
    pointerHandlers: stripPointerHandlers,
    shouldSuppressClick: shouldSuppressStripClick,
  } = useDragScroll(colorStripRef, { enabled: !isVertical });

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const clearPreviewTimer = () => {
    if (previewTimerRef.current) {
      clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
  };

  /**
   * Translate a color's label. Order of preference:
   *   1. user-set label (custom string, shown verbatim)
   *   2. translated default name (only for the 5 predefined colors)
   *   3. the color value itself (hex fallback)
   */
  const resolveHighlightLabel = (color: HighlightColor): string => {
    const userLabel = getHighlightColorLabel(settings, color);
    if (userLabel) return userLabel;
    if (color === TEXT_MARKER_EXTRA_COLOR) return _('orange');
    if (!color.startsWith('#')) return _(color);
    return color;
  };

  const showHighlightLabelPreview = (color: HighlightColor) => {
    setPreviewColor(color);
    clearPreviewTimer();
    previewTimerRef.current = setTimeout(() => setPreviewColor(null), LABEL_PREVIEW_MS);
  };

  const handleColorPointerDown = (
    event: React.PointerEvent<HTMLButtonElement>,
    color: HighlightColor,
  ) => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') {
      return;
    }
    clearLongPressTimer();
    suppressTapRef.current = false;
    longPressTimerRef.current = setTimeout(() => {
      suppressTapRef.current = true;
      showHighlightLabelPreview(color);
    }, LONG_HOLD_THRESHOLD);
  };

  const handleColorPointerEnd = () => {
    clearLongPressTimer();
  };

  const handleColorClick = (color: HighlightColor) => {
    if (shouldSuppressStripClick()) return;
    if (suppressTapRef.current) {
      suppressTapRef.current = false;
      return;
    }
    handleSelectColor(color);
  };

  useEffect(() => {
    return () => {
      clearLongPressTimer();
      clearPreviewTimer();
    };
  }, []);

  /**
   * The color a style would be drawn in, resolved to a hex the same way the
   * color strip resolves its dots. The selected style's live color lives in
   * local state -- the store lags a tick behind the tap -- so read that first
   * and fall back to the style's stored binding.
   */
  const resolveStyleColor = (style: HighlightStyle): string => {
    const color =
      selectedStyle === style ? selectedColor : globalReadSettings.highlightStyles[style];
    return resolveHighlightHex(customColors, color) || color;
  };

  const handleSelectStyle = (style: HighlightStyle) => {
    const newGlobalReadSettings = { ...globalReadSettings, highlightStyle: style };
    saveSysSettings(envConfig, 'globalReadSettings', newGlobalReadSettings);
    setSelectedStyle(style);
    setSelectedColor(globalReadSettings.highlightStyles[style]);
    onHandleHighlight(true);
  };

  const handleSelectColor = (color: HighlightColor) => {
    const newGlobalReadSettings = {
      ...globalReadSettings,
      highlightStyle: selectedStyle,
      highlightStyles: { ...globalReadSettings.highlightStyles, [selectedStyle]: color },
    };
    saveSysSettings(envConfig, 'globalReadSettings', newGlobalReadSettings);
    setSelectedColor(color);
    onHandleHighlight(true);
    onDismiss?.();
  };

  const globalToggle = globalToggleAvailable && (
    <button
      type='button'
      aria-label={_('Apply to every occurrence in the book')}
      aria-pressed={globalToggleActive}
      title={_('Apply to every occurrence in the book')}
      onClick={() => onToggleGlobal?.()}
      className={clsx(
        'not-eink:border-base-content/20 eink-bordered not-eink:shadow-xs flex shrink-0 items-center justify-center rounded-full border p-0 transition-colors',
        'bg-base-300 theme-dark:bg-base-100',
        // E-ink flattens the icon ink, so the active state inverts the chip.
        globalToggleActive
          ? 'not-eink:text-primary eink-contrast'
          : 'not-eink:text-base-content/80 hover:not-eink:text-base-content',
      )}
      style={{ width: size30, height: size30 }}
    >
      <MdLibraryAddCheck size={size16} />
    </button>
  );

  // The labeled menu's own layout: the colors on a grid of their own, so none of
  // them scrolls out of sight, over the three styles by name.
  if (inline) {
    // Yellow first, like the QT marker.
    const menuColors = ['yellow', ...allColors.filter((color) => color !== 'yellow')];
    return (
      <div ref={optionsRef} className='highlight-options shrink-0'>
        <div
          className='grid px-1'
          style={{ gridTemplateColumns: `repeat(${SELECTION_MENU.colorsPerRow}, minmax(0, 1fr))` }}
        >
          {menuColors
            .filter((color) => !isBwEink || selectedColor === color)
            .map((color) => {
              const label = resolveHighlightLabel(color);
              const selected = selectedColor === color;
              return (
                <button
                  key={color}
                  type='button'
                  aria-label={_('Select {{color}} color', { color: label })}
                  aria-pressed={selected}
                  title={label}
                  onClick={() => handleColorClick(color)}
                  onPointerDown={(event) => handleColorPointerDown(event, color)}
                  onPointerUp={handleColorPointerEnd}
                  onPointerLeave={handleColorPointerEnd}
                  onPointerCancel={handleColorPointerEnd}
                  className='relative flex items-center justify-center'
                  style={{ height: colorRowHeight }}
                >
                  {previewColor === color && (
                    <span
                      className='eink-bordered pointer-events-none absolute -top-5 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-gray-800 px-2 py-0.5 text-[10px] text-white'
                      style={{ maxWidth: 120 }}
                    >
                      {label}
                    </span>
                  )}
                  <span
                    className='flex items-center justify-center rounded-full border border-black/10'
                    style={{
                      width: swatchSize,
                      height: swatchSize,
                      backgroundColor: isBwEink
                        ? einkFgColor
                        : resolveHighlightHex(customColors, color) || color,
                      // Every pastel is light, in dark themes too.
                      color: isBwEink ? einkBgColor : '#1f2937',
                    }}
                  >
                    {selected && <FaCheck size={size10} />}
                  </span>
                </button>
              );
            })}
        </div>
        <div className='flex items-center gap-1 px-1' style={{ height: styleRowHeight }}>
          {styles.map((style) => (
            <button
              key={style}
              type='button'
              aria-label={_('Select {{style}} style', { style: _(style) })}
              aria-pressed={selectedStyle === style}
              onClick={() => handleSelectStyle(style)}
              className={clsx(
                'flex h-[82%] min-w-0 flex-1 items-center justify-center rounded-lg border text-[13px]',
                selectedStyle === style ? 'border-current' : 'border-transparent',
              )}
            >
              <span
                className={clsx(
                  'truncate leading-normal',
                  style === 'highlight' ? 'rounded-xs px-1' : 'pb-1',
                )}
                style={
                  style === 'highlight'
                    ? {
                        backgroundColor: isBwEink ? einkFgColor : resolveStyleColor(style),
                        color: isBwEink ? einkBgColor : '#1f2937',
                      }
                    : {
                        textDecorationLine: 'underline',
                        textDecorationStyle: style === 'squiggly' ? 'wavy' : 'solid',
                        textDecorationThickness: '2px',
                        textUnderlineOffset: '3px',
                        textDecorationColor: isBwEink ? einkFgColor : resolveStyleColor(style),
                      }
                }
              >
                {_(styleNames[style])}
              </span>
            </button>
          ))}
          {globalToggle}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={optionsRef}
      className={clsx(
        'highlight-options flex items-center justify-between',
        'absolute',
        isVertical ? 'flex-col' : 'flex-row',
      )}
      // The strip and its padding, beside the toolbar: past all of its rows
      // when the tools wrap (#8013).
      style={{
        gap: optionsGap,
        width: `${isVertical ? optionsOffset : popupWidth}px`,
        height: `${isVertical ? popupHeight : optionsOffset}px`,
        ...(isVertical
          ? { left: `${placeBefore ? -optionsOffset : popupWidth}px` }
          : { top: `${placeBefore ? -optionsOffset : popupHeight}px` }),
      }}
    >
      <div
        className={clsx('flex shrink-0', isVertical ? 'flex-col' : 'flex-row')}
        style={{ gap: optionsGap, ...(isVertical ? { width: size30 } : { height: size30 }) }}
      >
        {styles.map((style) => (
          <button
            key={style}
            aria-label={_('Select {{style}} style', { style: _(style) })}
            onClick={() => handleSelectStyle(style)}
            className={clsx(
              'eink-bordered not-eink:shadow-xs flex items-center justify-center rounded-full p-0',
              'bg-base-300 theme-dark:bg-base-100',
              selectedStyle === style
                ? 'border-current border-2'
                : 'not-eink:border-base-content/20 border',
            )}
            style={{ width: size30, height: size30, minHeight: size30 }}
          >
            <div
              style={{
                width: size16,
                height: size16,
                // The marker swatch is a block of the highlighter color, so its
                // glyph needs a fixed dark ink -- base-content would be white on
                // a light marker in dark themes. The highlight palette is all
                // light tones, so dark ink stays legible on every color. B&W
                // e-ink has no color to show.
                ...(style === 'highlight' && {
                  backgroundColor: isBwEink ? einkFgColor : resolveStyleColor(style),
                  color: isBwEink ? einkBgColor : '#1f2937',
                }),
                // Only the rule carries the color, like the overlayer, which
                // strokes the line in the annotation color over untouched text.
                ...((style === 'underline' || style === 'squiggly') && {
                  textDecoration: 'underline',
                  textDecorationThickness: '2px',
                  textUnderlineOffset: style === 'squiggly' ? '2px' : '2px',
                  textDecorationColor: isBwEink ? einkFgColor : resolveStyleColor(style),
                }),
                ...(style === 'squiggly' && { textDecorationStyle: 'wavy' }),
              }}
              className={clsx(
                'decoration-inherit rounded-xs p-0 leading-none',
                // The marker glyph always sets its own ink above, so it must
                // stay off `text-base-content`: the e-ink rule for that class
                // flattens the color with `!important`, which outranks the
                // inline style and painted the "A" base-content on a
                // base-content chip -- a solid black square (#5667). The rules
                // carry no inline ink and do want the flattening.
                style !== 'highlight' && 'text-base-content',
                style === 'highlight' ? 'flex items-center justify-center' : 'text-center',
                style === 'underline' || style === 'squiggly' ? 'sm:-mt-0.5' : '',
              )}
            >
              {style === 'highlight' ? (
                // text-box trims the em box to cap height / baseline so the
                // flex centering centers the glyph ink, not the em box (which
                // has empty descender space below a capital A).
                <span style={{ textBox: 'trim-both cap alphabetic' }}>A</span>
              ) : (
                'A'
              )}
            </div>
          </button>
        ))}
      </div>

      {globalToggle}

      <div
        ref={colorStripRef}
        {...stripPointerHandlers}
        className={clsx(
          'not-eink:border-base-content/20 eink-bordered not-eink:shadow-xs flex items-center rounded-3xl border',
          'bg-base-300 theme-dark:bg-base-100',
          isVertical ? 'flex-col overflow-y-auto' : 'flex-row overflow-x-auto',
          !isVertical && 'cursor-grab',
          !isVertical && isDraggingColorStrip && 'cursor-grabbing',
        )}
        style={{
          gap: size6,
          ...(isVertical
            ? {
                width: size30,
                minHeight: isBwEink ? undefined : colorStripMinLength,
                paddingBlock: size8,
              }
            : {
                height: size30,
                minWidth: isBwEink ? undefined : colorStripMinLength,
                paddingInline: size8,
              }),
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
          WebkitUserSelect: isDraggingColorStrip ? 'none' : undefined,
          userSelect: isDraggingColorStrip ? 'none' : undefined,
        }}
      >
        {allColors
          .filter((c) => (isBwEink ? selectedColor === c : true))
          .map((color) => {
            const label = resolveHighlightLabel(color);
            const swatchColor = resolveHighlightHex(customColors, color) || color;
            return (
              <div key={color} className='relative flex shrink-0 items-center justify-center'>
                {previewColor === color && (
                  <div
                    className='eink-bordered pointer-events-none absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-gray-800 px-2 py-0.5 text-[10px] text-white'
                    style={{ maxWidth: 120 }}
                  >
                    {label}
                  </div>
                )}
                <button
                  aria-label={_('Select {{color}} color', { color: label })}
                  title={label}
                  onClick={() => handleColorClick(color)}
                  onPointerDown={(event) => handleColorPointerDown(event, color)}
                  onPointerUp={handleColorPointerEnd}
                  onPointerLeave={handleColorPointerEnd}
                  onPointerCancel={handleColorPointerEnd}
                  style={{
                    width: size16,
                    height: size16,
                    backgroundColor: isBwEink ? einkFgColor : swatchColor,
                  }}
                  className='flex items-center justify-center rounded-full p-0'
                >
                  {selectedColor === color && (
                    <FaCheck
                      size={size10}
                      // Same reason as the marker glyph: on B&W e-ink the dot
                      // is a base-content disc, so the check sets its own
                      // contrasting ink and must not be flattened back.
                      className={clsx(!isBwEink && 'text-base-content')}
                      style={isBwEink ? { color: einkBgColor } : undefined}
                    />
                  )}
                </button>
              </div>
            );
          })}
      </div>
    </div>
  );
};

export default HighlightOptions;
