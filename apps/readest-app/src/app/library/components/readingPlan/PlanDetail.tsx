import clsx from 'clsx';
import { useEffect, useRef, useState } from 'react';
import { MdArrowBack, MdCheckCircle, MdPersonAdd, MdRadioButtonUnchecked } from 'react-icons/md';
import { useTranslation } from '@/hooks/useTranslation';
import { useReadingPlanStore } from '@/store/readingPlanStore';
import {
  buildPlanICS,
  chapterLabel,
  chaptersLabel,
  doneKey,
  isDayDone,
  isPortionDone,
  parseLocalDate,
  type MyPlan,
  type PlanDay,
  type Portion,
} from '@/services/readingPlan/engine';
import { getLocale } from '@/utils/misc';
import PlanInviteDialog from './PlanInviteDialog';
import PlanSavingNote from './PlanSavingNote';
import { planLang, shortDate, usePlanDetails } from './usePlan';

export type OpenChapter = (planId: string, portion: Portion, chapter: string) => Promise<void>;

interface PlanDetailProps {
  plan: MyPlan;
  onBack: () => void;
  onOpenChapter: OpenChapter;
}

const downloadText = (filename: string, text: string, type: string) => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const itemsOf = (portions: Portion[]) =>
  portions.flatMap((portion) =>
    portion.chapters.map((chapter): [Portion, string] => [portion, chapter]),
  );

const Tick: React.FC<{
  checked: boolean | 'mixed';
  label: string;
  onClick: () => void;
}> = ({ checked, label, onClick }) => (
  <button
    type='button'
    role='checkbox'
    aria-checked={checked}
    aria-label={label}
    className='focus-visible:ring-base-content/15 flex size-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-hidden focus-visible:ring-2'
    onClick={onClick}
  >
    {checked === true ? (
      <MdCheckCircle aria-hidden='true' size={24} />
    ) : (
      <MdRadioButtonUnchecked
        aria-hidden='true'
        className={checked === 'mixed' ? '' : 'text-base-content/50'}
        size={24}
      />
    )}
  </button>
);

const PlanDetail: React.FC<PlanDetailProps> = ({ plan, onBack, onOpenChapter }) => {
  const _ = useTranslation();
  const { setChapters, removePlan, catchUp } = useReadingPlanStore();
  const { portions, days, status, today } = usePlanDetails(plan);
  const lang = planLang();
  const [picked, setPicked] = useState<number | null>(null);
  const [opening, setOpening] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Until a day is picked: today's or the first unfinished one, else the last.
  const next = status.next >= 0 ? status.next : days.length - 1;
  const dayIndex = Math.min(picked ?? next, days.length - 1);
  const day = days[dayIndex]!;
  const items = itemsOf(day.portions);
  const isDone = ([portion, chapter]: [Portion, string]) =>
    Boolean(plan.done[doneKey(portion, chapter)]);
  const dayDone = isDayDone(plan, day);
  const firstUnread = items.find((item) => !isDone(item)) ?? items[0]!;

  // Finishing the shown day keeps it in view instead of jumping to the next.
  const check = (list: [Portion, string][], done: boolean) => {
    setPicked(dayIndex);
    setChapters(plan.id, list, done);
  };

  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = strip.current;
    const item = box?.querySelector<HTMLElement>('[aria-current="date"]');
    if (box && item) box.scrollLeft = item.offsetLeft - (box.clientWidth - item.clientWidth) / 2;
  }, [dayIndex, plan.catchUp]);

  const open = async ([portion, chapter]: [Portion, string]) => {
    if (opening) return;
    setOpening(true);
    try {
      await onOpenChapter(plan.id, portion, chapter);
    } finally {
      setOpening(false);
    }
  };

  const statusText = status.finished
    ? _('Plan complete. Well done!')
    : today < plan.startDate
      ? _('Starts on {{date}}', { date: plan.startDate })
      : status.daysBehind
        ? _('{{count}} days behind', { count: status.daysBehind })
        : _('On track');

  const dayTitle = (d: PlanDay) =>
    chaptersLabel(
      d.portions.flatMap((p) => p.chapters),
      lang,
    );
  const portionDates = new Map(
    days.flatMap((d) => d.portions.map((p): [number, string] => [p.index, d.date])),
  );

  return (
    <div className='mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 py-4 sm:px-6'>
      <div className='flex items-center gap-2'>
        <button
          type='button'
          aria-label={_('Back')}
          className='btn btn-ghost btn-circle min-h-11 min-w-11'
          onClick={onBack}
        >
          <MdArrowBack aria-hidden='true' className='rtl:-scale-x-100' size={22} />
        </button>
        <h1 className='min-w-0 grow truncate text-2xl font-semibold'>
          {plan.event?.name ?? plan.file.title}
        </h1>
        <button
          type='button'
          className='btn btn-ghost btn-sm bg-base-100 eink-bordered min-h-11 shrink-0'
          onClick={() => setInviting(true)}
        >
          <MdPersonAdd aria-hidden='true' size={18} />
          {_('Invite')}
        </button>
      </div>
      {inviting && <PlanInviteDialog plan={plan} onClose={() => setInviting(false)} />}
      <progress
        aria-label={_('Progress')}
        className='progress h-1.5 w-full'
        value={status.chaptersDone}
        max={status.chapters}
      />
      <div className='flex min-h-11 flex-wrap items-center justify-between gap-2 text-sm'>
        <span>
          {statusText} ·{' '}
          {_('{{done}} / {{total}} readings', {
            done: status.portionsDone,
            total: portions.length,
          })}{' '}
          · {status.percent}%
        </span>
        {status.daysBehind > 0 && (
          <button
            type='button'
            className='btn btn-ghost btn-sm bg-base-100 eink-bordered min-h-11'
            title={_('Spreads what is still unread over the days that are left')}
            onClick={() => {
              catchUp(plan.id);
              setPicked(null);
            }}
          >
            {_('Catch Me Up')}
          </button>
        )}
      </div>

      <div ref={strip} className='relative flex gap-2 overflow-x-auto pb-2'>
        {days.map((d, i) => {
          const date = parseLocalDate(d.date);
          return (
            <button
              key={d.date}
              type='button'
              aria-current={i === dayIndex ? 'date' : undefined}
              aria-label={`${_('Day {{day}}', { day: d.number })}, ${d.date}${isDayDone(plan, d) ? `, ${_('Done')}` : ''}`}
              className={clsx(
                'btn eink-bordered h-auto min-h-16 w-16 shrink-0 flex-col gap-0.5 px-0',
                i === dayIndex ? 'btn-contrast' : 'btn-ghost bg-base-100',
              )}
              onClick={() => setPicked(i)}
            >
              <span className='text-xs font-normal'>
                {d.date === today
                  ? _('Today')
                  : date.toLocaleDateString(getLocale(), { weekday: 'short' })}
              </span>
              <span className='flex items-center gap-0.5'>
                {shortDate(d.date)}
                {isDayDone(plan, d) && <MdCheckCircle aria-hidden='true' size={14} />}
              </span>
            </button>
          );
        })}
      </div>

      <section className='bg-base-100 eink-bordered flex flex-col gap-2 rounded-xl p-4'>
        <div className='text-base-content/70 text-sm'>
          {_('Day {{day}} of {{total}}', { day: day.number, total: days.length })}
        </div>
        <h2 className='text-xl font-semibold'>{dayTitle(day)}</h2>
        <div className='flex flex-wrap gap-2 pt-2'>
          <button
            type='button'
            className='btn btn-primary min-h-11 grow sm:grow-0'
            disabled={opening}
            onClick={() => open(firstUnread)}
          >
            {_('Start Reading')}
          </button>
          <button
            type='button'
            className='btn btn-ghost bg-base-200 eink-bordered min-h-11 grow sm:grow-0'
            onClick={() => check(items, !dayDone)}
          >
            {dayDone ? _('Mark Day as Unread') : _('Mark Day as Read')}
          </button>
        </div>
        <ul className='-mx-2 grid grid-cols-2 sm:grid-cols-3'>
          {items.map((item) => {
            const label = chapterLabel(item[1], lang);
            const done = isDone(item);
            return (
              <li key={doneKey(...item)} className='flex items-center'>
                <Tick checked={done} label={label} onClick={() => check([item], !done)} />
                <button
                  type='button'
                  className={clsx(
                    'min-h-11 min-w-0 grow truncate text-start hover:underline',
                    done && 'text-base-content/60',
                  )}
                  onClick={() => open(item)}
                >
                  {label}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <h2 className='pt-2 text-lg font-semibold'>{_('Full Schedule')}</h2>
      <div className='gap-6 sm:columns-2 lg:columns-3'>
        {plan.file.sections.map((section, i) => {
          const rows = portions.filter((p) => p.section === i);
          return (
            <section key={section.title} className='mb-4'>
              {plan.file.sections.length > 1 && (
                <h3 className='bg-base-200 eink-bordered rounded-sm px-2 py-1 text-center text-sm font-semibold'>
                  {section.title}
                </h3>
              )}
              <ul>
                {rows.map((portion) => {
                  const label = chaptersLabel(portion.chapters, lang);
                  const done = isPortionDone(plan, portion);
                  const some = portion.chapters.some((c) => plan.done[doneKey(portion, c)]);
                  const date = portionDates.get(portion.index)!;
                  return (
                    <li key={portion.index} className='flex break-inside-avoid items-center'>
                      <Tick
                        checked={done || (some && 'mixed')}
                        label={`${shortDate(date)} ${label}`}
                        onClick={() => check(itemsOf([portion]), !done)}
                      />
                      <button
                        type='button'
                        className='flex min-h-11 min-w-0 grow items-center gap-2 text-start text-sm hover:underline'
                        onClick={(e) => {
                          setPicked(days.findIndex((d) => d.date === date));
                          e.currentTarget.closest('.overflow-y-auto')?.scrollTo({ top: 0 });
                        }}
                      >
                        <span className='text-base-content/70 w-9 shrink-0'>{shortDate(date)}</span>
                        <span className={clsx('min-w-0', done && 'text-base-content/60')}>
                          {label}
                          {some && !done && (
                            <span className='text-base-content/70'>
                              {' '}
                              {
                                portion.chapters.filter((c) => plan.done[doneKey(portion, c)])
                                  .length
                              }
                              /{portion.chapters.length}
                            </span>
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      <PlanSavingNote />
      <div className='flex flex-wrap gap-2'>
        <button
          type='button'
          className='btn btn-ghost btn-sm eink-bordered min-h-11'
          title={_('Adds a daily reminder at {{time}} to Apple or Google Calendar', {
            time: plan.remindTime,
          })}
          onClick={() =>
            downloadText(
              'reading-plan.ics',
              buildPlanICS(
                plan,
                days,
                {
                  summary: (d) =>
                    `${plan.file.title} ${_('Day {{day}}', { day: d.number })}: ${dayTitle(d)}`,
                },
                window.location.origin,
              ),
              'text/calendar',
            )
          }
        >
          {_('Add Reminders to Calendar (.ics)')}
        </button>
        <button
          type='button'
          className={clsx('btn btn-sm min-h-11', confirmDelete ? 'btn-error' : 'btn-ghost')}
          onClick={() => (confirmDelete ? removePlan(plan.id) : setConfirmDelete(true))}
          onBlur={() => setConfirmDelete(false)}
        >
          {confirmDelete ? _('Tap again to delete plan and progress') : _('Delete Plan')}
        </button>
      </div>
    </div>
  );
};

export default PlanDetail;
