'use client';

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import BrandLogo from '@/components/BrandLogo';
import { usePlans, weekdayName } from '@/app/library/components/readingPlan/usePlan';
import { useAppRouter } from '@/hooks/useAppRouter';
import { useTheme } from '@/hooks/useTheme';
import { useTranslation } from '@/hooks/useTranslation';
import { buildDays, getPortions, toLocalDate } from '@/services/readingPlan/engine';
import { isPlanPeriod, parseInvite } from '@/services/readingPlan/invite';
import { useReadingPlanStore } from '@/store/readingPlanStore';
import { navigateToLibrary } from '@/utils/nav';

/** Where an invitation link opens: one tap makes the plan, with the event's dates. */
const JoinPlan = () => {
  const _ = useTranslation();
  const router = useAppRouter();
  const params = useSearchParams();
  const { plans, loaded } = usePlans();
  const { startPlan, setReturnTo } = useReadingPlanStore();
  const invite = useMemo(() => params && parseInvite(params), [params]);
  const [chosen, setChosen] = useState<string | null>(null);
  useTheme({ systemUIVisible: false });
  if (!loaded) return null;

  const openPlan = (id: string) => {
    setReturnTo(id);
    navigateToLibrary(router);
  };

  const content = () => {
    if (!invite)
      return (
        <>
          <p role='alert'>{_('This invitation link is incomplete. Ask for it again.')}</p>
          <button className='btn btn-contrast min-h-11' onClick={() => navigateToLibrary(router)}>
            {_('Go to Library')}
          </button>
        </>
      );
    const { event, file } = invite;
    const joined = plans.find((plan) => plan.event?.id === event.id);
    const today = toLocalDate(new Date());
    // Someone who joins late reads the same plan in the days that are left.
    const late = today > event.startDate && today <= event.endDate;
    const startDate = chosen ?? (late ? today : event.startDate);
    const valid = isPlanPeriod(startDate, event.endDate);
    const dates = { startDate, endDate: event.endDate, restDays: event.restDays };
    const portions = getPortions(file);
    const chapters = portions.reduce((sum, p) => sum + p.chapters.length, 0);
    const days = valid ? buildDays(portions, dates).length : 0;
    return (
      <>
        <div className='flex flex-col gap-1'>
          {event.host && (
            <p className='text-base-content/70 text-sm'>
              {_('{{name}} invites you to read together', { name: event.host })}
            </p>
          )}
          <h1 className='text-2xl font-semibold wrap-anywhere'>{event.name}</h1>
          <p className='text-base-content/80'>{file.description}</p>
        </div>
        <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm'>
          <dt className='text-base-content/70'>{_('Event Dates')}</dt>
          <dd>
            {event.startDate} – {event.endDate}
          </dd>
          {event.restDays.length > 0 && (
            <>
              <dt className='text-base-content/70'>{_('No Reading On')}</dt>
              <dd>{event.restDays.map(weekdayName).join(' ')}</dd>
            </>
          )}
        </dl>
        {joined ? (
          <>
            <p role='status'>{_('You have already joined.')}</p>
            <button className='btn btn-primary min-h-11' onClick={() => openPlan(joined.id)}>
              {_('Open My Plan')}
            </button>
          </>
        ) : (
          <>
            <label className='flex flex-col gap-1 text-sm'>
              {_('I Start On')}
              <input
                type='date'
                className='input input-bordered eink-bordered min-h-11 w-full'
                max={event.endDate}
                value={startDate}
                onChange={(e) => e.target.value && setChosen(e.target.value)}
              />
              <span role='status' className='text-base-content/70'>
                {valid
                  ? _('You can start early. About {{average}} chapters a day.', {
                      average: Math.round(chapters / days),
                    })
                  : _('The end date must be after the start date.')}
              </span>
            </label>
            <button
              className='btn btn-primary min-h-11'
              disabled={!valid}
              onClick={() => openPlan(startPlan(file, { ...dates, remindTime: '07:00' }, event))}
            >
              {_('Join')}
            </button>
            <p className='text-base-content/70 text-sm'>
              {_('Your check marks stay in this browser. Nobody else sees them.')}
            </p>
          </>
        )}
      </>
    );
  };

  return (
    <div className='bg-base-200 text-base-content fixed inset-0 overflow-y-auto'>
      <main className='mx-auto flex min-h-full w-full max-w-md flex-col justify-center gap-4 p-4'>
        <BrandLogo alt='Cozy Reader' width={48} height={48} className='self-center' />
        <div className='bg-base-100 eink-bordered flex flex-col gap-5 rounded-xl p-6'>
          {content()}
        </div>
      </main>
    </div>
  );
};

export default JoinPlan;
