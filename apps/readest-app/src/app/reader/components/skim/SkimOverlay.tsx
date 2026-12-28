import clsx from 'clsx';
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Insets } from '@/types/misc';
import { useTranslation } from '@/hooks/useTranslation';
import { useBookProgress } from '@/store/readerProgressStore';
import { useReaderStore } from '@/store/readerStore';
import { useSkimStore } from '@/store/skimStore';
import type { SkimStage } from '../../utils/skimStage';

/** The phone's row of buttons at the bottom, which stays up below the pages. */
const BUTTONS_HEIGHT = 64;
const PANEL_HEIGHT = 84;
const SPACE = 14;
const MAX_SCALE = 0.78;
const TAP_SLOP = 10;
const FLICK_SPEED = 0.25; // px/ms
/** How long a flick glides on, by its speed: a hard one covers many pages, a light one one or two. */
const getGlideMs = (speed: number) => 360 + 260 * Math.min(4, Math.abs(speed));
/** How far past the loaded pages a drag must go to bring in the ones beyond. */
const EDGE_PULL = 0.18;

const easeOut = (t: number) => 1 - (1 - t) ** 3;

interface SkimOverlayProps {
  bookKey: string;
  gridInsets: Insets;
}

/**
 * The pages of a book shown small, side by side, to flick through: a swipe
 * moves over several at once, a tap reads on at that page.
 */
const SkimOverlay: React.FC<SkimOverlayProps> = ({ bookKey, gridInsets }) => {
  const active = useSkimStore((s) => s.bookKey === bookKey);
  const stage = useSkimStore((s) => s.stage);
  const jumping = useSkimStore((s) => s.jumping);
  const close = useSkimStore((s) => s.close);
  const hoveredBookKey = useReaderStore((s) => s.hoveredBookKey);
  const bottomBarTab = useReaderStore((s) => s.bottomBarTab);

  // The bars and the small pages come and go together, and a panel of the bar
  // needs the page as it is read: that is what its settings change.
  const wasShown = useRef(false);
  useEffect(() => {
    const shown = hoveredBookKey === bookKey;
    if (active && ((wasShown.current && !shown) || bottomBarTab)) close();
    wasShown.current = shown;
  }, [active, hoveredBookKey, bookKey, bottomBarTab, close]);

  useEffect(() => () => close(), [close]);

  if (!active) return null;
  return (
    <div className='absolute inset-0 z-[5]' data-skim-overlay=''>
      {stage && <SkimPages bookKey={bookKey} gridInsets={gridInsets} stage={stage} />}
      {jumping && (
        <div className='bg-base-300 absolute inset-0'>
          <div
            className='bg-base-100 absolute inset-y-0 inset-x-2 rounded-[14px] shadow-md flex items-center justify-center'
            style={{ transform: `translateY(${jumping.y}px) scale(${jumping.scale})` }}
          >
            <span className='loading loading-dots loading-lg text-base-content/40' />
          </div>
        </div>
      )}
      <SkimPanel bookKey={bookKey} gridInsets={gridInsets} />
    </div>
  );
};

const SkimPages: React.FC<SkimOverlayProps & { stage: SkimStage }> = ({
  bookKey,
  gridInsets,
  stage,
}) => {
  const _ = useTranslation();
  const pinch = useSkimStore((s) => s.pinch);
  const close = useSkimStore((s) => s.close);
  const jump = useSkimStore((s) => s.jump);
  const { getView, getViewSettings, setHoveredBookKey } = useReaderStore();
  const rootRef = useRef<HTMLDivElement>(null);
  const restRef = useRef({ scale: MAX_SCALE, y: 0 });
  const frameRef = useRef(0);
  const zoomRef = useRef(0);
  const commitRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const still = !!getViewSettings(bookKey)?.isEink;

  const animate = useCallback(
    (
      frame: React.RefObject<number>,
      ms: number,
      step: (progress: number) => void,
      done?: () => void,
    ) => {
      cancelAnimationFrame(frame.current);
      if (still) {
        step(1);
        done?.();
        return;
      }
      const start = performance.now();
      const run = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - start) / ms));
        step(easeOut(t));
        if (t < 1) frame.current = requestAnimationFrame(run);
        else done?.();
      };
      frame.current = requestAnimationFrame(run);
    },
    [still],
  );

  const zoomTo = useCallback(
    (scale: number, y: number, done?: () => void) => {
      const { scale: from, y: fromY } = stage.position;
      animate(
        zoomRef,
        220,
        (t) => stage.resize({ scale: from + (scale - from) * t, y: fromY + (y - fromY) * t }),
        done,
      );
    },
    [animate, stage],
  );

  useLayoutEffect(() => {
    const cell = rootRef.current!.closest<HTMLElement>('[id^="gridcell-"]')!;
    const box = cell.getBoundingClientRect();
    const header = cell.querySelector('.header-bar')?.getBoundingClientRect();
    const top = Math.max(0, (header?.bottom ?? box.top) - box.top) + SPACE;
    const bottom = box.height - gridInsets.bottom * 0.33 - BUTTONS_HEIGHT - PANEL_HEIGHT - SPACE;
    const scale = Math.max(0.4, Math.min(MAX_SCALE, (bottom - top) / box.height));
    restRef.current = { scale, y: (top + bottom) / 2 - box.height / 2 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  // Follows the fingers, then comes to rest when they lift.
  useLayoutEffect(() => {
    const rest = restRef.current;
    if (pinch === null) {
      zoomTo(rest.scale, rest.y);
      return;
    }
    cancelAnimationFrame(zoomRef.current);
    const scale = Math.max(rest.scale, Math.min(1, pinch));
    stage.resize({ scale, y: (rest.y * (1 - scale)) / (1 - rest.scale) });
  }, [pinch, stage, zoomTo]);

  const leave = useCallback(() => {
    clearTimeout(commitRef.current);
    cancelAnimationFrame(frameRef.current);
    stage.moveTo(Math.round(stage.page));
    zoomTo(1, 0, () => {
      close();
      setHoveredBookKey(null);
    });
  }, [close, setHoveredBookKey, stage, zoomTo]);

  useEffect(
    () => () => {
      clearTimeout(commitRef.current);
      cancelAnimationFrame(frameRef.current);
      cancelAnimationFrame(zoomRef.current);
    },
    [],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      leave();
    };
    window.addEventListener('resize', close);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('resize', close);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [close, leave]);

  const slideTo = (page: number) => {
    const from = stage.page;
    const ms = Math.min(900, 260 + 90 * Math.abs(page - from));
    animate(
      frameRef,
      ms,
      (t) => stage.moveTo(from + (page - from) * t),
      () => {
        clearTimeout(commitRef.current);
        commitRef.current = setTimeout(() => stage.commit(), 120);
      },
    );
  };

  const drag = useRef<{
    id: number;
    x: number;
    y: number;
    page: number;
    moved: boolean;
    caught: boolean;
    samples: { x: number; t: number }[];
  } | null>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const spread = useRef(0);

  const fingerDistance = () => {
    const [a, b] = [...fingers.current.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 2) {
      drag.current = null;
      spread.current = fingerDistance();
      return;
    }
    clearTimeout(commitRef.current);
    cancelAnimationFrame(frameRef.current);
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      page: stage.page,
      moved: false,
      caught: Math.abs(stage.page - Math.round(stage.page)) > 0.02,
      samples: [{ x: e.clientX, t: e.timeStamp }],
    };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!fingers.current.has(e.pointerId)) return;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 2) {
      if (spread.current && fingerDistance() - spread.current > 24) {
        spread.current = 0;
        leave();
      }
      return;
    }
    const current = drag.current;
    if (!current || current.id !== e.pointerId) return;
    const dx = e.clientX - current.x;
    if (!current.moved && Math.hypot(dx, e.clientY - current.y) < TAP_SLOP) return;
    current.moved = true;
    current.samples.push({ x: e.clientX, t: e.timeStamp });
    current.samples = current.samples.filter((s) => e.timeStamp - s.t < 100);
    const page = current.page - (dx / stage.pageWidth) * stage.direction;
    const last = stage.pageCount - 1;
    // Past the loaded pages the strip follows the finger only part of the way.
    stage.moveTo(page < 0 ? page * 0.4 : page > last ? last + (page - last) * 0.4 : page);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    fingers.current.delete(e.pointerId);
    const current = drag.current;
    if (!current || current.id !== e.pointerId) return;
    drag.current = null;
    if (!current.moved && !current.caught && e.type === 'pointerup') {
      const box = e.currentTarget.getBoundingClientRect();
      const away = Math.round((e.clientX - box.left - box.width / 2) / stage.pageWidth);
      const page = Math.round(stage.page) + away * stage.direction;
      if (page >= 0 && page < stage.pageCount) stage.moveTo(page);
      leave();
      return;
    }
    const last = stage.pageCount - 1;
    const renderer = getView(bookKey)?.renderer;
    const beyond = stage.page < -EDGE_PULL ? -1 : stage.page > last + EDGE_PULL ? 1 : 0;
    if (beyond && renderer && !(beyond < 0 ? renderer.atStart : renderer.atEnd)) {
      stage.moveTo(beyond < 0 ? 0 : last);
      void jump(() => (beyond < 0 ? renderer.prev() : renderer.next()));
      return;
    }
    const first = current.samples[0]!;
    const elapsed = e.timeStamp - first.t;
    const speed = elapsed > 0 ? (e.clientX - first.x) / elapsed : 0;
    const moved = stage.page - current.page;
    let target = Math.round(stage.page);
    if (Math.abs(speed) > FLICK_SPEED) {
      const glide = -((speed * getGlideMs(speed)) / stage.pageWidth) * stage.direction;
      target = Math.round(stage.page + glide);
      // However short, a flick goes at least one page on.
      const from = Math.round(current.page);
      if (target === from && Math.sign(glide) === Math.sign(moved)) target += Math.sign(glide);
    }
    slideTo(Math.max(0, Math.min(last, target)));
  };

  return (
    <div
      ref={rootRef}
      role='button'
      tabIndex={0}
      aria-label={_('Back to Reading')}
      className='absolute inset-0 touch-none outline-hidden'
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') leave();
      }}
    />
  );
};

/** Where the page in the middle is in the book, and a slider to go elsewhere. */
const SkimPanel: React.FC<SkimOverlayProps> = ({ bookKey, gridInsets }) => {
  const _ = useTranslation();
  const jump = useSkimStore((s) => s.jump);
  const { getView, getViewSettings } = useReaderStore();
  const progress = useBookProgress(bookKey);
  // Where the slider is dragged to, until the book is there.
  const [target, setTarget] = useState<number | null>(null);

  // Where the pages have been flicked to, until the reading position follows.
  const [passing, setPassing] = useState<number | null>(null);
  const stage = useSkimStore((s) => s.stage);
  useEffect(() => stage?.subscribe(() => setPassing(stage.fraction)), [stage]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPassing(null);
  }, [progress, stage]);

  const total = progress?.pageinfo.total ?? 0;
  const read = (progress?.pageinfo.current ?? 0) + 1;
  const current = passing === null ? read : Math.min(total, Math.floor(passing * total) + 1);
  const page = target === null ? current : Math.max(1, Math.round(target * total));

  const goToTarget = async () => {
    if (target === null) return;
    await jump(() =>
      getView(bookKey)?.goTo({ fraction: Math.min(target, 0.9999) }, { step: 'slider' }),
    );
    setTarget(null);
  };

  return (
    <div
      className={clsx(
        'not-eink:bg-base-200 eink:bg-base-100 eink:border-base-content eink:border-t',
        'text-base-content absolute inset-x-0 flex flex-col justify-center gap-2 px-6',
      )}
      style={{ bottom: gridInsets.bottom * 0.33 + BUTTONS_HEIGHT, height: PANEL_HEIGHT }}
    >
      <div className='flex items-baseline justify-between gap-4 text-sm'>
        <span className='truncate'>
          {target === null && passing === null ? progress?.sectionLabel : ''}
        </span>
        {total > 0 && (
          <span className='text-base-content/70 shrink-0 tabular-nums'>
            {page} / {total}
          </span>
        )}
      </div>
      <input
        type='range'
        dir={getViewSettings(bookKey)?.rtl ? 'rtl' : 'ltr'}
        min={0}
        max={1}
        step='any'
        value={target ?? (total ? current / total : 0)}
        aria-label={_('Reading Progress')}
        aria-valuetext={`${page} / ${total}`}
        className='accent-primary h-6 w-full'
        onChange={(e) => setTarget(Number(e.target.value))}
        onPointerUp={goToTarget}
        onKeyUp={goToTarget}
      />
    </div>
  );
};

export default SkimOverlay;
