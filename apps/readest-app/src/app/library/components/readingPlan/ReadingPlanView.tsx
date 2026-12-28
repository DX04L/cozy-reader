import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { MdChevronRight } from 'react-icons/md';
import { useTranslation } from '@/hooks/useTranslation';
import { useReadingPlanStore } from '@/store/readingPlanStore';
import { PLAN_CATALOG } from '@/services/readingPlan/catalog';
import {
  chaptersLabel,
  getPlanStatus,
  getPortions,
  type MyPlan,
  type PlanFile,
} from '@/services/readingPlan/engine';
import PlanDetail, { type OpenChapter } from './PlanDetail';
import PlanIntro from './PlanIntro';
import { planLang, usePlanDetails, usePlans } from './usePlan';

type Tab = 'mine' | 'find' | 'completed';

const cardClass =
  'bg-base-100 eink-bordered hover:bg-base-200 focus-visible:ring-base-content/15 flex w-full items-center gap-3 rounded-xl p-4 text-start transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2';

const PlanCard: React.FC<{ plan: MyPlan; onClick: () => void }> = ({ plan, onClick }) => {
  const _ = useTranslation();
  const { days, status } = usePlanDetails(plan);
  const next = days[status.next];
  return (
    <button type='button' className={cardClass} onClick={onClick}>
      <span className='flex min-w-0 grow flex-col gap-1'>
        <span className='flex items-baseline justify-between gap-2'>
          <span className='truncate font-medium'>{plan.event?.name ?? plan.file.title}</span>
          <span className='text-base-content/70 shrink-0 text-sm'>{status.percent}%</span>
        </span>
        <progress
          aria-label={_('Progress')}
          className='progress h-1.5 w-full'
          value={status.chaptersDone}
          max={status.chapters}
        />
        <span className='text-base-content/70 truncate text-sm'>
          {next
            ? `${_('Day {{day}}', { day: next.number })} · ${chaptersLabel(
                next.portions.flatMap((portion) => portion.chapters),
                planLang(),
              )}`
            : _('Plan complete. Well done!')}
        </span>
      </span>
      <MdChevronRight aria-hidden='true' className='shrink-0 rtl:-scale-x-100' size={20} />
    </button>
  );
};

const ReadingPlanView: React.FC<{ onOpenChapter: OpenChapter }> = ({ onOpenChapter }) => {
  const _ = useTranslation();
  const { plans, loaded } = usePlans();
  const { returnTo, setReturnTo } = useReadingPlanStore();
  const [tab, setTab] = useState<Tab | null>(null);
  const [openId, setOpenId] = useState<string | null>(returnTo);
  const [intro, setIntro] = useState<PlanFile | null>(null);
  useEffect(() => setReturnTo(null), [setReturnTo]);

  if (!loaded) return null;
  const openPlan = plans.find((plan) => plan.id === openId);
  if (openPlan)
    return (
      <PlanDetail
        key={openPlan.id}
        plan={openPlan}
        onBack={() => setOpenId(null)}
        onOpenChapter={onOpenChapter}
      />
    );
  if (intro)
    return (
      <PlanIntro
        file={intro}
        onBack={() => setIntro(null)}
        onStarted={(id) => {
          setIntro(null);
          setTab('mine');
          setOpenId(id);
        }}
      />
    );

  const isFinished = (plan: MyPlan) => getPlanStatus(plan, [], '').finished;
  const mine = plans.filter((plan) => !isFinished(plan));
  const completed = plans.filter(isFinished);
  // Someone without a plan starts where plans are found.
  const shown = tab ?? (mine.length ? 'mine' : 'find');
  const tabs: [Tab, string][] = [
    ['mine', _('My Plans')],
    ['find', _('Find Plans')],
    ['completed', _('Completed')],
  ];
  const list = shown === 'mine' ? mine : completed;

  return (
    <div className='mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-4 sm:px-6'>
      <h1 className='text-2xl font-semibold'>{_('Reading Plans')}</h1>
      <div role='tablist' className='flex gap-2'>
        {tabs.map(([id, label]) => (
          <button
            key={id}
            type='button'
            role='tab'
            aria-selected={shown === id}
            className={clsx(
              'btn btn-sm min-h-11 rounded-full',
              shown === id ? 'btn-contrast' : 'btn-ghost eink-bordered',
            )}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {shown === 'find' ? (
        PLAN_CATALOG.map((file) => (
          <button key={file.id} type='button' className={cardClass} onClick={() => setIntro(file)}>
            <span className='flex min-w-0 grow flex-col gap-1'>
              <span className='font-medium'>{file.title}</span>
              <span className='text-base-content/70 text-sm'>{file.description}</span>
              <span className='text-base-content/70 text-sm'>
                {_('{{count}} readings', { count: getPortions(file).length })}
              </span>
            </span>
            <MdChevronRight aria-hidden='true' className='shrink-0 rtl:-scale-x-100' size={20} />
          </button>
        ))
      ) : list.length ? (
        list.map((plan) => (
          <PlanCard key={plan.id} plan={plan} onClick={() => setOpenId(plan.id)} />
        ))
      ) : (
        <p className='text-base-content/70 py-8 text-center'>
          {shown === 'mine' ? _('You have no plans in progress.') : _('No completed plans yet.')}
        </p>
      )}
    </div>
  );
};

export default ReadingPlanView;
