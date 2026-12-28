import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { MdCheckCircle } from 'react-icons/md';
import { useTranslation } from '@/hooks/useTranslation';
import { useReadingPlanStore } from '@/store/readingPlanStore';
import { useBookProgressValue } from '@/store/readerProgressStore';
import { buildDays, chapterLabel, doneKey, getPortions } from '@/services/readingPlan/engine';
import { chapterIn, planRef } from '@/services/readingPlan/passage';
import { BIBLE_BOOK_CODES } from '@/services/bible/translations';
import { getLocale } from '@/utils/misc';
import { goToRef, verseOfProgress } from './bookTools/bible/currentVerse';
import { useCurrentTranslation } from './bookTools/bible/useCurrentTranslation';

/**
 * Below a Bible opened from a reading plan: the day's reading, chapter by
 * chapter. It has a row of its own, so it never covers the text.
 */
const PlanReadingBar: React.FC<{ bookKey: string; onBack: () => void }> = ({ bookKey, onBack }) => {
  const _ = useTranslation();
  const params = useSearchParams();
  const planId = params?.get('plan');
  const portionIndex = Number(params?.get('portion'));
  const { plans, init, setChapters } = useReadingPlanStore();
  useEffect(() => init(), [init]);
  const translation = useCurrentTranslation(bookKey)?.id;
  const shown = useBookProgressValue(bookKey, (progress) => {
    const ref = planId && translation ? verseOfProgress(bookKey, progress) : null;
    if (!ref || !translation) return '';
    const { book, chapter } = planRef(ref, translation);
    return `${BIBLE_BOOK_CODES[book]}.${chapter}`;
  });
  const plan = plans.find((p) => p.id === planId);
  const day = useMemo(
    () =>
      plan &&
      buildDays(getPortions(plan.file), plan).find((d) =>
        d.portions.some((p) => p.index === portionIndex),
      ),
    [plan, portionIndex],
  );
  if (!plan || !day || !translation) return null;

  const items = day.portions.flatMap((portion) =>
    portion.chapters.map((chapter) => ({ portion, chapter, key: doneKey(portion, chapter) })),
  );
  const at = items.findIndex((item) => item.chapter === shown && !plan.done[item.key]);
  const unread = items.filter((item) => !plan.done[item.key]);
  const lang = getLocale().startsWith('zh') ? 'zh' : 'en';
  const go = (chapter: string) => {
    const ref = chapterIn(chapter, translation);
    if (ref) goToRef(bookKey, ref);
  };
  const finish = () => {
    const { portion, chapter } = items[at]!;
    const next =
      items.slice(at + 1).find((item) => !plan.done[item.key]) ??
      unread.find((item) => item !== items[at]);
    setChapters(plan.id, [[portion, chapter]], true);
    if (next) go(next.chapter);
  };

  return (
    <div
      role='region'
      aria-label={plan.file.title}
      className='bg-base-100 border-base-300 flex shrink-0 items-center gap-2 border-t px-3 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]'
    >
      <button
        type='button'
        className='flex min-h-11 min-w-0 grow flex-col items-start justify-center text-start'
        onClick={onBack}
        title={_('Back to Plan')}
      >
        <span className='w-full truncate text-sm font-medium'>
          {unread.length ? plan.file.title : _('Day {{day}} complete!', { day: day.number })}
        </span>
        <span className='text-base-content/70 w-full truncate text-xs'>
          {_('Day {{day}}', { day: day.number })} · {items.length - unread.length}/{items.length}
        </span>
      </button>
      {at >= 0 ? (
        <button
          type='button'
          className='btn btn-contrast btn-sm min-h-11 shrink-0'
          onClick={finish}
        >
          <MdCheckCircle aria-hidden='true' size={18} />
          {unread.length > 1 ? _('Done, Next Chapter') : _('Finish Day')}
        </button>
      ) : unread.length ? (
        <button
          type='button'
          className='btn btn-ghost btn-sm eink-bordered min-h-11 shrink-0'
          onClick={() => go(unread[0]!.chapter)}
        >
          {_('Go to {{chapter}}', { chapter: chapterLabel(unread[0]!.chapter, lang) })}
        </button>
      ) : (
        <button
          type='button'
          className='btn btn-contrast btn-sm min-h-11 shrink-0'
          onClick={onBack}
        >
          {_('Back to Plan')}
        </button>
      )}
    </div>
  );
};

export default PlanReadingBar;
