import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { MdArrowBack } from 'react-icons/md';
import { useTranslation } from '@/hooks/useTranslation';
import { useReadingPlanStore } from '@/store/readingPlanStore';
import {
  addDays,
  buildDays,
  daysBetween,
  getPortions,
  toLocalDate,
  type PlanFile,
} from '@/services/readingPlan/engine';
import { getLocale } from '@/utils/misc';

interface PlanIntroProps {
  file: PlanFile;
  onBack: () => void;
  onStarted: (id: string) => void;
}

// 2023-01-01 was a Sunday.
const weekdayName = (day: number) =>
  new Date(2023, 0, 1 + day).toLocaleDateString(getLocale(), { weekday: 'short' });

/** What a plan holds, and the dates to read it in. */
const PlanIntro: React.FC<PlanIntroProps> = ({ file, onBack, onStarted }) => {
  const _ = useTranslation();
  const startPlan = useReadingPlanStore((s) => s.startPlan);
  const portions = getPortions(file);
  const [startDate, setStartDate] = useState(() => toLocalDate(new Date()));
  const [endDate, setEndDate] = useState(() => addDays(startDate, portions.length - 1));
  const [restDays, setRestDays] = useState<number[]>([]);
  const [remindTime, setRemindTime] = useState('07:00');
  const chapters = portions.reduce((sum, p) => sum + p.chapters.length, 0);
  const valid = endDate >= startDate && daysBetween(startDate, endDate) < 3660;
  const preview = useMemo(() => {
    if (!valid) return null;
    const days = buildDays(portions, { startDate, endDate, restDays });
    const most = Math.max(
      ...days.map((day) => day.portions.reduce((sum, p) => sum + p.chapters.length, 0)),
    );
    return { days: days.length, average: Math.round(chapters / days.length), most };
  }, [chapters, endDate, portions, restDays, startDate, valid]);

  // Moving the start keeps the length of the plan.
  const moveStart = (date: string) => {
    if (valid) setEndDate(addDays(date, daysBetween(startDate, endDate)));
    setStartDate(date);
  };
  const toggleRest = (day: number) =>
    setRestDays((days) => (days.includes(day) ? days.filter((d) => d !== day) : [...days, day]));

  const inputClass = 'input input-bordered eink-bordered min-h-11 w-full';
  return (
    <div className='mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-4 sm:px-6'>
      <div className='flex items-center gap-2'>
        <button
          type='button'
          aria-label={_('Back')}
          className='btn btn-ghost btn-circle min-h-11 min-w-11'
          onClick={onBack}
        >
          <MdArrowBack aria-hidden='true' className='rtl:-scale-x-100' size={22} />
        </button>
        <h1 className='min-w-0 truncate text-2xl font-semibold'>{file.title}</h1>
      </div>
      {file.description && <p className='text-base-content/80'>{file.description}</p>}

      <div className='bg-base-100 eink-bordered flex flex-col gap-4 rounded-xl p-4'>
        <div className='grid grid-cols-1 gap-4 sm:grid-cols-3'>
          <label className='flex flex-col gap-1 text-sm'>
            {_('Start Date')}
            <input
              type='date'
              className={inputClass}
              value={startDate}
              onChange={(e) => e.target.value && moveStart(e.target.value)}
            />
          </label>
          <label className='flex flex-col gap-1 text-sm'>
            {_('End Date')}
            <input
              type='date'
              className={inputClass}
              min={startDate}
              value={endDate}
              onChange={(e) => e.target.value && setEndDate(e.target.value)}
            />
          </label>
          <label className='flex flex-col gap-1 text-sm'>
            {_('Daily Reminder')}
            <input
              type='time'
              className={inputClass}
              value={remindTime}
              onChange={(e) => e.target.value && setRemindTime(e.target.value)}
            />
          </label>
        </div>
        <fieldset>
          <legend className='pb-2 text-sm'>{_('Rest Days')}</legend>
          <div className='grid grid-cols-7 gap-1'>
            {[0, 1, 2, 3, 4, 5, 6].map((day) => (
              <button
                key={day}
                type='button'
                aria-pressed={restDays.includes(day)}
                // One day has to be left for reading.
                disabled={restDays.length === 6 && !restDays.includes(day)}
                className={clsx(
                  'btn btn-sm min-h-11 px-0',
                  restDays.includes(day) ? 'btn-contrast' : 'btn-ghost bg-base-200 eink-bordered',
                )}
                onClick={() => toggleRest(day)}
              >
                {weekdayName(day)}
              </button>
            ))}
          </div>
        </fieldset>
        <p role='status' className='text-base-content/70 text-sm'>
          {preview
            ? _(
                '{{days}} reading days · about {{average}} chapters a day, at most {{most}}',
                preview,
              )
            : _('The end date must be after the start date.')}
        </p>
        <button
          type='button'
          className='btn btn-primary min-h-11'
          disabled={!valid}
          onClick={() => onStarted(startPlan(file, { startDate, endDate, restDays, remindTime }))}
        >
          {_('Start Plan')}
        </button>
      </div>

      <ul className='bg-base-100 eink-bordered divide-base-200 divide-y rounded-xl px-4'>
        {file.sections.map((section, i) => {
          const own = portions.filter((p) => p.section === i);
          return (
            <li key={section.title} className='flex min-h-11 items-center justify-between gap-2'>
              <span className='min-w-0 truncate'>{section.title}</span>
              <span className='text-base-content/70 shrink-0 text-sm'>
                {_('{{readings}} readings · {{chapters}} chapters', {
                  readings: own.length,
                  chapters: own.reduce((sum, p) => sum + p.chapters.length, 0),
                })}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

export default PlanIntro;
